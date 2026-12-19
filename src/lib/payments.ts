import { supabase } from "./supabase";
import type { Bill, Customer } from "./bills";
import { khataRunning } from "./bills-format";

/**
 * Money in (table payments). A bill can be paid in parts: each collection is one row, the bill's
 * paid_amount is the sum of rows that aren't reversed (never more than the bill), and anything
 * over the bill goes to the customer's advance (customers.credit), which new bills use first.
 *
 * A milk khata that's still running is different: its amount keeps growing, so money over it stays
 * on the bill for the next deliveries, and only what's left over on the 1st becomes advance.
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

/** The note on a payment that covered a running khata to that day: Reverse uses it to find when it was last paid up. */
export const PAID_UP = "Paid up to this day";

type Totalled = Pick<Bill, "amount" | "month" | "breakdown">;

/** The bill's paid state for a payments total. */
function stateFor(bill: Totalled, total: number) {
    if (khataRunning(bill)) return { paid_amount: total, full: total >= bill.amount, overflow: 0 };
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
 * The caller saves the bill; if that fails, call undoInsert(). `owed` is the bill's total when they
 * paid, if it has grown since.
 */
export async function recordPayment(
    bill: Pick<Bill, "id" | "business_id" | "customer_id" | "month" | "amount" | "status" | "paid_amount" | "breakdown">,
    customer: Pick<Customer, "id" | "credit">,
    amount: number,
    via: string | null,
    collectedBy: string | null,
    owed = bill.amount,
) {
    // a bill marked paid before payments existed: its money is already counted
    const before = (await liveTotal(bill.id)) || paidSoFar(bill);
    const left = Math.max(0, bill.amount - before);
    const running = khataRunning(bill);
    const toAdvance = running ? 0 : Math.max(0, amount - left);
    const coversAll = running && before + amount >= owed;
    const { data, error } = await supabase
        .from("payments")
        .insert({
            business_id: bill.business_id,
            bill_id: bill.id,
            customer_id: bill.customer_id,
            amount,
            via,
            collected_by: collectedBy,
            note: coversAll ? PAID_UP : toAdvance ? `Rs ${toAdvance.toLocaleString("en-US")} kept as advance` : null,
        })
        .select()
        .single();
    if (error || !data) throw error ?? new Error("Not saved");
    const total = before + amount;
    const s = stateFor(bill, total);
    const oldOverflow = stateFor(bill, before).overflow;
    let credit: number | undefined;
    if (s.overflow !== oldOverflow) credit = await addCredit(customer, s.overflow - oldOverflow);
    return {
        payment: data as Payment,
        paidAmount: s.paid_amount,
        full: running ? coversAll : s.full,
        credit,
        undoInsert: () => supabase.from("payments").delete().eq("id", (data as Payment).id),
    };
}

/**
 * Takes one payment back: the bill's paid amount, status and the customer's advance follow.
 * For a milk khata, `paidUpBy` is the payment that last covered it in full, if one still does.
 */
export async function reversePaymentRow(payment: Pick<Payment, "id" | "bill_id">, bill: Totalled, customer: Pick<Customer, "id" | "credit">) {
    const before = await liveTotal(payment.bill_id);
    const { data, error } = await supabase.from("payments").update({ reversed_at: new Date().toISOString() }).eq("id", payment.id).is("reversed_at", null).select("id");
    if (error) throw error;
    if (!data?.length) throw new Error("Already taken back");
    const kept = (await billPayments([payment.bill_id])).filter((p) => !p.reversed_at);
    const after = kept.reduce((n, p) => n + Number(p.amount), 0);
    const s = stateFor(bill, after);
    const delta = s.overflow - stateFor(bill, before).overflow;
    const credit = delta ? await addCredit(customer, delta) : undefined;
    // while the khata runs, its last payment in full still stands; once final, only if nothing came after it
    const covered = kept.filter((p) => p.note === PAID_UP).pop();
    const paidUpBy = covered && (khataRunning(bill) || covered === kept[kept.length - 1]) ? covered : null;
    return { paidAmount: s.paid_amount, full: s.full, credit, paidUpBy };
}

/**
 * A bill's total changed (a charge added or taken off): works out what's paid against the new total.
 * Money over the new total goes to the customer's advance; a smaller overpay comes back out of it.
 */
export async function rebill(
    bill: Pick<Bill, "id" | "month" | "amount" | "status" | "paid_amount" | "breakdown">,
    customer: Pick<Customer, "id" | "credit">,
    newAmount: number,
) {
    // bills marked paid before payments existed have no rows: what they paid is the old total
    const total = (await liveTotal(bill.id)) || paidSoFar(bill);
    const before = stateFor(bill, total);
    const after = stateFor({ ...bill, amount: newAmount }, total);
    const delta = after.overflow - before.overflow;
    const credit = delta ? await addCredit(customer, delta) : undefined;
    return { paidAmount: after.paid_amount, full: total > 0 && after.full, credit };
}

/**
 * The bill's total when the parent sent "I've paid": a running khata may have grown since, and their
 * payment only covers it up to then. Falls back to today's total.
 */
export async function owedAtClaim(bill: Pick<Bill, "id" | "amount" | "month" | "breakdown">) {
    if (!khataRunning(bill)) return bill.amount;
    const { data } = await supabase.from("activity").select("amount").eq("bill_id", bill.id).eq("kind", "claimed").order("created_at", { ascending: false }).limit(1);
    const then = Number((data as { amount: number | null }[] | null)?.[0]?.amount ?? 0);
    return then > 0 ? Math.min(then, bill.amount) : bill.amount;
}
