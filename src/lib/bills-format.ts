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
    return new Date(y, m - 1, 1).toLocaleDateString("en-US", opts);
}

/** 3000 → "Rs 3,000" */
export function formatRs(n: number) {
    return `Rs ${Math.round(n).toLocaleString("en-US")}`;
}

/**
 * When a bill is due: the later of day `dueDay` of its month and 7 days after the bill was made,
 * so a customer added on the 20th isn't late the next morning. Midnight at the start of that day.
 */
export function billDueDate(bill: { month: string; created_at?: string | null }, dueDay: number) {
    const [y, m] = bill.month.split("-").map(Number);
    let due = new Date(y, m - 1, dueDay);
    if (bill.created_at) {
        const made = new Date(bill.created_at);
        const grace = new Date(made.getFullYear(), made.getMonth(), made.getDate() + 7);
        if (grace > due) due = grace;
    }
    return due;
}

/** "25 Dec" */
export function shortDate(d: Date | string) {
    return new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}
