import { supabase } from "./supabase";
import type { Business } from "./business";
import { kindStyle, type Kind } from "./status";
import { addMonths, billDueDate, formatRs, monthLabel, monthStart, shortDate } from "./bills-format";

export { addMonths, billDueDate, formatRs, monthLabel, monthStart, shortDate };

export type Customer = {
    id: string;
    business_id: string;
    name: string;
    phone: string | null;
    note: string | null;
    monthly_fee: number;
    active: boolean;
    /** first month to bill ("YYYY-MM-01"); null = every month */
    bill_from: string | null;
    created_at: string;
};

export type Bill = {
    id: string;
    business_id: string;
    customer_id: string;
    month: string; // "YYYY-MM-01"
    amount: number;
    status: "pending" | "paid";
    paid_at: string | null;
    paid_via: string | null;
    reminded_at: string | null;
    /** when a payment was last taken back (Reverse payment) */
    reversed_at: string | null;
    /** the parent said "I've paid" (claim_payment): when, how, transaction id, note, screenshot path in "proofs" */
    claimed_at: string | null;
    claim_via: string | null;
    claim_ref: string | null;
    claim_note: string | null;
    claim_proof: string | null;
    /** the owner answered "Not received" to the latest claim */
    claim_rejected_at: string | null;
    token: string;
    created_at: string;
};

export const payMethods = [
    { value: "cash", label: "Cash" },
    { value: "easypaisa", label: "Easypaisa" },
    { value: "jazzcash", label: "JazzCash" },
    { value: "bank", label: "Bank" },
] as const;

export function paidViaLabel(v: string | null) {
    return payMethods.find((m) => m.value === v)?.label ?? v ?? "";
}

type StatusInput = Pick<Bill, "status" | "month"> & {
    created_at?: string | null;
    claimed_at?: string | null;
    claim_rejected_at?: string | null;
};

/** A pending bill the parent says they've paid, waiting for the owner. */
export function hasOpenClaim(bill: Pick<StatusInput, "status" | "claimed_at" | "claim_rejected_at">) {
    return bill.status === "pending" && !!bill.claimed_at && !bill.claim_rejected_at;
}

/**
 * Paid; Verify while the parent's claim is open; otherwise for a pending bill:
 * late once today is past its due date (see billDueDate), else due.
 */
export function billStatus(bill: StatusInput, dueDay: number, today: Date = new Date()): Kind {
    if (bill.status === "paid") return "paid";
    if (hasOpenClaim(bill)) return "verify";
    const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    return todayStart > billDueDate(bill, dueDay) ? "late" : "due";
}

/** Status plus the pill's text: "Paid", "Late", or "Due 25 Dec". */
export function billBadge(bill: StatusInput, dueDay: number, today: Date = new Date()) {
    const kind = billStatus(bill, dueDay, today);
    const label = kind === "due" ? `Due ${shortDate(billDueDate(bill, dueDay))}` : kindStyle[kind].label;
    return { kind, label };
}

/** Creates this month's pending bill for every active customer who doesn't have one yet. */
export async function ensureMonthBills(business: Pick<Business, "id">) {
    const month = monthStart();
    const { data: customers, error } = await supabase
        .from("customers")
        .select("id, monthly_fee, bill_from")
        .eq("business_id", business.id)
        .eq("active", true);
    if (error) throw error;
    // only customers whose billing has started ("YYYY-MM-01" strings compare in date order)
    const due = (customers ?? []).filter((c: { bill_from: string | null }) => !c.bill_from || c.bill_from <= month);
    if (!due.length) return;

    const rows = due.map((c: { id: string; monthly_fee: number }) => ({
        business_id: business.id,
        customer_id: c.id,
        month,
        amount: c.monthly_fee,
    }));
    const { error: upsertError } = await supabase
        .from("bills")
        .upsert(rows, { onConflict: "customer_id,month", ignoreDuplicates: true });
    if (upsertError) throw upsertError;
}

/** The parent's claim, emptied: the owner's own Mark paid (and Reverse) settle the bill without it. */
export const CLAIM_CLEARED = {
    claimed_at: null,
    claim_via: null,
    claim_ref: null,
    claim_note: null,
    claim_proof: null,
    claim_rejected_at: null,
} satisfies Partial<Bill>;

/** Everything about a bill that Mark paid, Confirm, Not received and Reverse change: what Undo puts back. */
export function billState(b: Bill): Partial<Bill> {
    return {
        status: b.status,
        paid_at: b.paid_at,
        paid_via: b.paid_via,
        reversed_at: b.reversed_at,
        claimed_at: b.claimed_at,
        claim_via: b.claim_via,
        claim_ref: b.claim_ref,
        claim_note: b.claim_note,
        claim_proof: b.claim_proof,
        claim_rejected_at: b.claim_rejected_at,
    };
}

/** Saves a change to one bill. Throws if it wasn't saved, including when the database's rules let nothing change. */
export async function saveBill(billId: string, patch: Partial<Bill>) {
    const { data, error } = await supabase.from("bills").update(patch).eq("id", billId).select("id");
    if (error) throw error;
    if (!data?.length) throw new Error("Nothing was changed");
    return patch;
}

/** The owner's own Mark paid: paid now, and any open claim is cleared. */
export function paidPatch(via: string): Partial<Bill> {
    return { status: "paid", paid_at: new Date().toISOString(), paid_via: via, ...CLAIM_CLEARED };
}

/** Confirm a parent's claim: paid when they said, the way they said. The claim stays as a record. */
export function confirmClaimPatch(bill: Bill): Partial<Bill> {
    return { status: "paid", paid_at: bill.claimed_at ?? new Date().toISOString(), paid_via: bill.claim_via };
}

/** "Not received": the parent sees it and can try again. */
export function rejectClaimPatch(): Partial<Bill> {
    return { claim_rejected_at: new Date().toISOString() };
}

export async function markBillPaid(billId: string, via: string) {
    return saveBill(billId, paidPatch(via));
}

export async function markBillPending(billId: string) {
    const patch = { status: "pending" as const, paid_at: null, paid_via: null };
    const { error } = await supabase.from("bills").update(patch).eq("id", billId);
    if (error) throw error;
    return patch;
}

/**
 * Takes back a payment marked by mistake: the bill is unpaid again and reversed_at records when.
 * Throws if it couldn't be saved, including when the database's rules let nothing change.
 */
export async function reverseBillPayment(billId: string) {
    return saveBill(billId, reversePatch());
}

/** Unpaid again, and no claim left over to show as Verify. */
export function reversePatch(): Partial<Bill> {
    return { status: "pending", paid_at: null, paid_via: null, reversed_at: new Date().toISOString(), ...CLAIM_CLEARED };
}

export function initials(name: string) {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "?";
}

export type PaymentMethod = {
    id: string;
    business_id: string;
    kind: string; // easypaisa | jazzcash | bank | cash
    title: string | null;
    number: string | null;
    is_default: boolean;
    qr_url: string | null;
    created_at: string;
};

/** "just now", "2 min ago", "3 h ago", "yesterday", "4 days ago", then "3 Dec" */
export function timeAgo(iso: string, now: Date = new Date()) {
    const then = new Date(iso);
    const mins = Math.floor((now.getTime() - then.getTime()) / 60000);
    if (mins < 1) return "just now";
    if (mins < 60) return `${mins} min ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours} h ago`;
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const days = Math.ceil((startOfToday - then.getTime()) / 86400000);
    if (days <= 1) return "yesterday";
    if (days < 7) return `${days} days ago`;
    return then.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export function isToday(iso: string | null, now: Date = new Date()) {
    if (!iso) return false;
    const d = new Date(iso);
    return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
}

/** The last n months, newest first: ["2026-12-01", "2026-11-01", …] */
export function recentMonths(n = 6, from: string = monthStart()) {
    return Array.from({ length: n }, (_, i) => addMonths(from, -i));
}

/**
 * Deletes a customer and all their bills: bills first, then the customer (no reliance on cascade).
 * If the customer can't be deleted, their bills are put back, so nothing is half-deleted.
 * "denied" = the database's rules (RLS) don't allow the delete: see supabase/delete_policies.sql.
 */
export async function deleteCustomer(customerId: string): Promise<"ok" | "denied" | "failed"> {
    const denied = (e: { code?: string; message?: string } | null) => !!e && (e.code === "42501" || /permission|policy/i.test(e.message ?? ""));

    const { data: saved, error: readError } = await supabase.from("bills").select("*").eq("customer_id", customerId);
    if (readError) return "failed";

    const { data: gone, error: billsError } = await supabase.from("bills").delete().eq("customer_id", customerId).select("id");
    if (billsError) return denied(billsError) ? "denied" : "failed";
    // RLS without a delete policy doesn't error, it just deletes nothing
    if ((gone?.length ?? 0) < (saved?.length ?? 0)) return "denied";

    const { data: removed, error: customerError } = await supabase.from("customers").delete().eq("id", customerId).select("id");
    if (customerError || !removed?.length) {
        if (saved?.length) await supabase.from("bills").insert(saved);
        return !customerError || denied(customerError) ? "denied" : "failed";
    }
    return "ok";
}
