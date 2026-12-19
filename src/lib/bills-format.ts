import { dateText, grouped } from "./intl";
import { kindStyle, type Kind } from "./status";
/** Pure date and money helpers. No Supabase here, so server components can use them. */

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
    return dateText(new Date(y, m - 1, 1), opts, "en-US");
}

/** 3000 → "Rs 3,000" */
export function formatRs(n: number) {
    return `Rs ${grouped(Math.round(n))}`;
}

/**
 * When a bill is due: the later of day `dueDay` of its month and 7 days after the bill was made,
 * so a customer added on the 20th isn't late the next morning. Midnight at the start of that day.
 */
export function billDueDate(bill: { month: string; created_at?: string | null; breakdown?: { due_on?: string } | null }, dueDay: number) {
    const [y, m] = bill.month.split("-").map(Number);
    const on = bill.breakdown?.due_on?.split("-").map(Number);
    let due = on ? new Date(on[0], on[1] - 1, on[2]) : new Date(y, m - 1, dueDay);
    if (bill.created_at) {
        const made = new Date(bill.created_at);
        const grace = new Date(made.getFullYear(), made.getMonth(), made.getDate() + 7);
        if (grace > due) due = grace;
    }
    return due;
}

/** "25 Dec" */
export function shortDate(d: Date | string) {
    return dateText(new Date(d), { day: "numeric", month: "short" });
}

export const payMethods = [
    { value: "cash", label: "Cash" },
    { value: "easypaisa", label: "Easypaisa" },
    { value: "jazzcash", label: "JazzCash" },
    { value: "bank", label: "Bank" },
] as const;

export function paidViaLabel(v: string | null) {
    if (v === "advance") return "Advance";
    return payMethods.find((m) => m.value === v)?.label ?? v ?? "";
}

type StatusInput = { status: "pending" | "paid"; month: string } & {
    created_at?: string | null;
    breakdown?: { due_on?: string; final?: boolean } | null;
    paid_at?: string | null;
    /** gym and ISP bills cover a period; late ones read "Expired" */
    period_end?: string | null;
    /** part paid: "Rs 1,000 left" */
    amount?: number;
    paid_amount?: number | null;
    claimed_at?: string | null;
    claim_rejected_at?: string | null;
};

/**
 * Milk: the month's khata is still running, so its amount can change. It's final from the 1st of
 * the next month.
 */
export function khataRunning(bill: { month: string; breakdown?: { final?: boolean } | null }, today: Date = new Date()) {
    return bill.breakdown?.final === false && monthStart(today) <= bill.month;
}

type Khata = Pick<StatusInput, "status" | "month" | "breakdown" | "paid_at">;

/**
 * A running khata that was paid in full on `paid_at`. It stays "pending" so deliveries keep adding
 * to it, but until the 1st it reads "Paid so far", not due.
 */
export function paidUp(bill: Khata, today: Date = new Date()) {
    return bill.status === "pending" && !!bill.paid_at && khataRunning(bill, today);
}

/** Paid, or a running khata that's paid so far: nothing to chase. */
export function isSettled(bill: Khata, today: Date = new Date()) {
    return bill.status === "paid" || paidUp(bill, today);
}

/** "Rs 440 added since 15 Dec": deliveries after a running khata was last paid in full. Null if there's nothing new. */
export function addedSince(bill: Khata & { amount: number; paid_amount?: number | null }, today: Date = new Date()) {
    const added = bill.amount - (bill.paid_amount ?? 0);
    return paidUp(bill, today) && added > 0 ? `${formatRs(added)} added since ${shortDate(bill.paid_at!)}` : null;
}

/** A pending bill the parent says they've paid, waiting for the owner. */
export function hasOpenClaim(bill: Pick<StatusInput, "status" | "claimed_at" | "claim_rejected_at">) {
    return bill.status === "pending" && !!bill.claimed_at && !bill.claim_rejected_at;
}

/**
 * Paid; Verify while the parent's claim is open; otherwise for a pending bill:
 * late once today is past its due date (see billDueDate), else due. A running khata that's paid so far
 * counts as paid; once it's final, what's left is a normal due bill (paid_at is still set), not a part payment.
 */
export function billStatus(bill: StatusInput, dueDay: number, today: Date = new Date()): Kind {
    if (bill.status === "paid") return "paid";
    if (hasOpenClaim(bill)) return "verify";
    if (paidUp(bill, today)) return "paid";
    if ((bill.paid_amount ?? 0) > 0 && !bill.paid_at) return "partial";
    const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    return todayStart > billDueDate(bill, dueDay) ? "late" : "due";
}

/** Status plus the pill's text: "Paid", "Late", or "Due 25 Dec". */
export function billBadge(bill: StatusInput, dueDay: number, today: Date = new Date()) {
    const kind = billStatus(bill, dueDay, today);
    const label =
        kind === "due"
            ? `Due ${shortDate(billDueDate(bill, dueDay))}`
            : kind === "partial" && bill.amount != null
              ? `${formatRs(bill.amount - (bill.paid_amount ?? 0))} left`
              : kind === "late" && bill.period_end
                ? "Expired"
                : kind === "paid" && bill.status !== "paid"
                  ? "Paid so far"
                  : kindStyle[kind].label;
    return { kind, label };
}
