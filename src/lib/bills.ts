import { supabase } from "./supabase";
import type { Business } from "./business";
import type { Kind } from "./status";

export type Customer = {
    id: string;
    business_id: string;
    name: string;
    phone: string | null;
    note: string | null;
    monthly_fee: number;
    active: boolean;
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

const pad = (n: number) => String(n).padStart(2, "0");

/** First day of the date's month, in local time: "YYYY-MM-01". */
export function monthStart(date: Date = new Date()) {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-01`;
}

/** "YYYY-MM-01" moved by n months (n may be negative). */
export function addMonths(month: string, n: number) {
    const [y, m] = month.split("-").map(Number);
    return monthStart(new Date(y, m - 1 + n, 1));
}

/** "Dec 2026" */
export function monthLabel(month: string, opts: Intl.DateTimeFormatOptions = { month: "short", year: "numeric" }) {
    const [y, m] = month.split("-").map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString("en-US", opts);
}

/** Paid, or for a pending bill: late once today is past day `dueDay` of the bill's month, otherwise due. */
export function billStatus(bill: Pick<Bill, "status" | "month">, dueDay: number, today: Date = new Date()): Kind {
    if (bill.status === "paid") return "paid";
    const [y, m] = bill.month.split("-").map(Number);
    const lastOnTimeDay = new Date(y, m - 1, dueDay); // midnight at the start of the due day
    const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    return todayStart > lastOnTimeDay ? "late" : "due";
}

/** 3000 → "Rs 3,000" */
export function formatRs(n: number) {
    return `Rs ${Math.round(n).toLocaleString("en-US")}`;
}

/** Creates this month's pending bill for every active customer who doesn't have one yet. */
export async function ensureMonthBills(business: Pick<Business, "id">) {
    const month = monthStart();
    const { data: customers, error } = await supabase
        .from("customers")
        .select("id, monthly_fee")
        .eq("business_id", business.id)
        .eq("active", true);
    if (error) throw error;
    if (!customers?.length) return;

    const rows = customers.map((c: { id: string; monthly_fee: number }) => ({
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

export async function markBillPaid(billId: string, via: string) {
    const patch = { status: "paid" as const, paid_at: new Date().toISOString(), paid_via: via };
    const { error } = await supabase.from("bills").update(patch).eq("id", billId);
    if (error) throw error;
    return patch;
}

export async function markBillPending(billId: string) {
    const patch = { status: "pending" as const, paid_at: null, paid_via: null };
    const { error } = await supabase.from("bills").update(patch).eq("id", billId);
    if (error) throw error;
    return patch;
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
