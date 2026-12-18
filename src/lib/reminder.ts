import { supabase } from "./supabase";
import { formatRs, monthLabel, type Bill, type Customer } from "./bills";
import { normalizePhone } from "./phone";
import { SITE_URL } from "./site";
import type { Business } from "./business";
import { defaultReminder, typeConfig } from "./business-types";

/** Where the public bill pages live. */
export { SITE_URL };

export function billLink(token: string) {
    return `${SITE_URL}/b/${token}`;
}

/** The placeholders a business can use: {package} and {date} only where there are plans. */
export function placeholdersFor(type: string | null | undefined) {
    const base = ["{name}", "{amount}", "{month}", "{link}", "{business}"];
    return typeConfig(type).plans ? [...base, "{package}", "{date}"] : base;
}

export type ReminderVars = { name: string; amount: string; month: string; link: string; business: string; package?: string; date?: string };

export function fillTemplate(template: string, vars: ReminderVars) {
    return template.replace(/\{(name|amount|month|link|business|package|date)\}/g, (all, key: keyof ReminderVars) => vars[key] ?? all);
}

/** "31 Jan" */
export function shortDay(iso: string) {
    return new Date(`${iso.slice(0, 10)}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export function reminderMessage(
    business: Pick<Business, "name" | "reminder_text" | "type">,
    customer: Pick<Customer, "name"> & { paid_until?: string | null },
    bill: Pick<Bill, "amount" | "month" | "token"> & { paid_amount?: number | null; breakdown?: Bill["breakdown"]; period_end?: string | null },
) {
    const until = customer.paid_until ?? bill.period_end ?? null;
    const left = Math.max(0, bill.amount - (bill.paid_amount ?? 0));
    return fillTemplate(business.reminder_text?.trim() || defaultReminder(business.type), {
        name: customer.name,
        amount: formatRs(left || bill.amount),
        month: monthLabel(bill.month, { month: "long" }),
        link: billLink(bill.token),
        business: business.name,
        package: bill.breakdown?.plan ?? "",
        date: until ? shortDay(until) : monthLabel(bill.month, { month: "long" }),
    });
}

/** wa.me link that opens a chat with the message typed in, or null without a valid number. */
export function waMessageLink(phone: string | null, text: string) {
    const d = phone && normalizePhone(phone);
    return d ? `https://wa.me/92${d.slice(1)}?text=${encodeURIComponent(text)}` : null;
}

export async function markReminded(billId: string) {
    const reminded_at = new Date().toISOString();
    const { error } = await supabase.from("bills").update({ reminded_at }).eq("id", billId);
    if (error) throw error;
    return reminded_at;
}
