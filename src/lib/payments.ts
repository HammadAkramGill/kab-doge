import { supabase } from "./supabase";
import type { Bill, Customer } from "./bills";

/**
 * Money in (table payments). A bill can be paid in parts: each collection is one row, the bill's
 * paid_amount is the sum of rows that aren't reversed (never more than the bill), and anything
 * over the bill goes to the customer's advance (customers.credit), which new bills use first.
 */
export type Payment = {
    id: string;
    business_id: string;
    bill_id: string;
    customer_id: string;
    amount: number;
    via: string | null;
    collected_by: string | null;
    note: string | null;
    reversed_at: string | null;
    created_at: string;
};

/** Paid so far. Bills marked paid before payments existed count as fully paid. */
export function paidSoFar(b: Pick<Bill, "status" | "amount" | "paid_amount">) {
    if (b.paid_amount != null && b.paid_amount > 0) return Math.min(b.paid_amount, b.amount);
    return b.status === "paid" ? b.amount : 0;
}

/** What's still to pay. */
export function leftToPay(b: Pick<Bill, "status" | "amount" | "paid_amount">) {
    return b.status === "paid" ? 0 : Math.max(0, b.amount - paidSoFar(b));
}

async function liveTotal(billId: string) {
    const { data, error } = await supabase.from("payments").select("amount").eq("bill_id", billId).is("reversed_at", null);
    if (error) throw error;
    return ((data ?? []) as { amount: number }[]).reduce((s, p) => s + Number(p.amount), 0);
}

export async function billPayments(billIds: string[]) {
    if (!billIds.length) return [] as Payment[];
    const { data, error } = await supabase.from("payments").select("*").in("bill_id", billIds).order("created_at");
    if (error) throw error;
    return (data ?? []) as Payment[];
}

/** The bill's paid state for a payments total. */
function stateFor(bill: Pick<Bill, "amount">, total: number) {
    const applied = Math.min(total, bill.amount);
    return { paid_amount: applied, full: total >= bill.amount, overflow: Math.max(0, total - bill.amount) };
}

async function addCredit(customer: Pick<Customer, "id" | "credit">, delta: number) {
    if (!delta) return customer.credit ?? 0;
    const next = Math.max(0, (customer.credit ?? 0) + delta);
    const { error } = await supabase.from("customers").update({ credit: next }).eq("id", customer.id);
    if (error) throw error;
    return next;
}

/**
 * Records a collection and works out what the bill and the customer's advance become.
 * Returns the new payment, the bill fields to save, and the customer's new credit (if it changed).
 * The caller saves the bill; if that fails, call undoInsert().
 */
export async function recordPayment(
    bill: Pick<Bill, "id" | "business_id" | "customer_id" | "amount" | "status" | "paid_amount">,
    customer: Pick<Customer, "id" | "credit">,
    amount: number,
    via: string | null,
    collectedBy: string | null,
) {
    // a bill marked paid before payments existed: its money is already counted
    const before = (await liveTotal(bill.id)) || (bill.status === "paid" ? bill.amount : 0);
    const left = Math.max(0, bill.amount - before);
    const toAdvance = Math.max(0, amount - left);
    const { data, error } = await supabase
        .from("payments")
        .insert({
            business_id: bill.business_id,
            bill_id: bill.id,
            customer_id: bill.customer_id,
            amount,
            via,
            collected_by: collectedBy,
            note: toAdvance ? `Rs ${toAdvance.toLocaleString("en-US")} kept as advance` : null,
        })
        .select()
        .single();
    if (error || !data) throw error ?? new Error("Not saved");
    const total = before + amount;
    const s = stateFor(bill, total);
    const oldOverflow = Math.max(0, before - bill.amount);
    let credit: number | undefined;
    if (s.overflow !== oldOverflow) credit = await addCredit(customer, s.overflow - oldOverflow);
    return {
        payment: data as Payment,
        paidAmount: s.paid_amount,
        full: s.full,
        credit,
        undoInsert: () => supabase.from("payments").delete().eq("id", (data as Payment).id),
    };
}

/** Takes one payment back: the bill's paid amount, status and the customer's advance follow. */
export async function reversePaymentRow(payment: Pick<Payment, "id" | "bill_id">, bill: Pick<Bill, "amount">, customer: Pick<Customer, "id" | "credit">) {
    const before = await liveTotal(payment.bill_id);
    const { data, error } = await supabase.from("payments").update({ reversed_at: new Date().toISOString() }).eq("id", payment.id).is("reversed_at", null).select("id");
    if (error) throw error;
    if (!data?.length) throw new Error("Already taken back");
    const after = await liveTotal(payment.bill_id);
    const s = stateFor(bill, after);
    const delta = s.overflow - Math.max(0, before - bill.amount);
    const credit = delta ? await addCredit(customer, delta) : undefined;
    return { paidAmount: s.paid_amount, full: s.full, credit };
}

/**
 * A bill's total changed (a charge added or taken off): works out what's paid against the new total.
 * Money over the new total goes to the customer's advance; a smaller overpay comes back out of it.
 */
export async function rebill(
    bill: Pick<Bill, "id" | "amount" | "status" | "paid_amount">,
    customer: Pick<Customer, "id" | "credit">,
    newAmount: number,
) {
    // bills marked paid before payments existed have no rows: what they paid is the old total
    const total = (await liveTotal(bill.id)) || paidSoFar(bill);
    const before = stateFor(bill, total);
    const after = stateFor({ amount: newAmount }, total);
    const delta = after.overflow - before.overflow;
    const credit = delta ? await addCredit(customer, delta) : undefined;
    return { paidAmount: after.paid_amount, full: total > 0 && after.full, credit };
}
