import { dateText } from "./intl";
import { supabase } from "./supabase";
import type { Business } from "./business";
import { addedSince, addMonths, billBadge, billDueDate, billStatus, formatRs, hasOpenClaim, isSettled, khataRunning, monthLabel, monthStart, paidUp, paidViaLabel, payMethods, shortDate } from "./bills-format";

export { addedSince, addMonths, billBadge, billDueDate, billStatus, formatRs, hasOpenClaim, isSettled, khataRunning, monthLabel, monthStart, paidUp, paidViaLabel, payMethods, shortDate };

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
    /** gym, ISP: the plan or package */
    plan_id?: string | null;
    /** the type's extra fields (business-types.ts) */
    details?: CustomerDetails | null;
    /** gym, ISP: paid up to and including this day */
    paid_until?: string | null;
    /** milk: usual daily quantity and price per unit (null = the business rate) */
    daily_qty?: number | null;
    rate?: number | null;
    /** rupees off every new bill */
    discount?: number | null;
    /** advance paid; new bills use it first */
    credit?: number | null;
    /** gym, ISP: suspended by hand */
    suspended?: boolean | null;
};

export type CustomerDetails = Record<string, string | string[] | boolean | { name: string; price: number }[] | { label: string; amount: number }[] | undefined> & {
    addons?: { name: string; price: number }[];
    /** one-time charges (installation, admission) waiting for the customer's first bill */
    first_charges?: { label: string; amount: number }[];
    /** tuition and vans: charge the full fee even in vacations (e.g. summer camp transport) */
    vacation_full?: boolean;
};

/** How a bill's total was made (bills.breakdown). */
export type Breakdown = {
    base?: number;
    plan?: string;
    period_months?: number;
    credit_used?: number;
    /** first version: a whole vacation month at half the fee */
    vacation?: "half";
    /** a month with school breaks: days in each and how the break was charged */
    school_days?: number;
    vacation_days?: number;
    vacation_charge?: "none" | "half";
    vacation_name?: string;
    /** the fee for the month after the break, before discount and charges */
    vacation_fee?: number;
    opening_balance?: number;
    /** milk */
    qty_total?: number;
    unit?: string;
    rate?: number;
    days?: number;
    skipped_days?: number;
    /** milk: false while the month is still running */
    final?: boolean;
    /** gym, ISP: first day this bill pays for; paid_until before it (put back on Reverse) */
    start?: string;
    prev_paid_until?: string | null;
    /** when it's due, if not day due_day of its month ("YYYY-MM-DD") */
    due_on?: string;
};

export type Extra = { label: string; amount: number };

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
    /** when the claim was confirmed, rejected or settled; set by a trigger (cleanup_proofs.sql) */
    claim_checked_at?: string | null;
    /** gym, ISP: the last day this bill pays for */
    period_end?: string | null;
    breakdown?: Breakdown | null;
    /** sum of payments that aren't reversed */
    paid_amount?: number | null;
    discount?: number | null;
    extras?: Extra[] | null;
    token: string;
    created_at: string;
};

/** Makes the bills that are due now for every active customer, by the business's type (billing.ts). */
export async function ensureMonthBills(business: Pick<Business, "id" | "type" | "settings" | "due_day">) {
    const { ensureBills } = await import("./billing");
    return ensureBills(business);
}

/** The parent's claim, emptied: the owner's own Mark paid (and Reverse) settle the bill without it. */
/**
 * Closes a claim (Mark paid, Reverse payment). The screenshot path stays, so the
 * daily clean-up can still find the file and delete it 30 days later.
 */
export const CLAIM_CLEARED = {
    claimed_at: null,
    claim_via: null,
    claim_ref: null,
    claim_note: null,
    claim_rejected_at: null,
} satisfies Partial<Bill>;

/** Everything about a bill that Mark paid, Confirm, Not received and Reverse change: what Undo puts back. */
export function billState(b: Bill): Partial<Bill> {
    return {
        status: b.status,
        paid_amount: b.paid_amount ?? null,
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
    return dateText(then, { day: "numeric", month: "short" });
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
