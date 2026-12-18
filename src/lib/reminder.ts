import { supabase } from "./supabase";
import { formatRs, monthLabel, type Bill, type Customer } from "./bills";
import { normalizePhone } from "./phone";
import { SITE_URL } from "./site";
import type { Business } from "./business";

/** Where the public bill pages live. */
export { SITE_URL };

export function billLink(token: string) {
    return `${SITE_URL}/b/${token}`;
}

export const DEFAULT_REMINDER =
    "Assalam o Alaikum! {name} ki {month} ki fee {amount} abhi baqi hai.\nBill aur payment details: {link}  – {business}";

export const PLACEHOLDERS = ["{name}", "{amount}", "{month}", "{link}", "{business}"] as const;

export type ReminderVars = { name: string; amount: string; month: string; link: string; business: string };

export function fillTemplate(template: string, vars: ReminderVars) {
    return template.replace(/\{(name|amount|month|link|business)\}/g, (_, key: keyof ReminderVars) => vars[key]);
}

export function reminderMessage(business: Pick<Business, "name" | "reminder_text">, customer: Pick<Customer, "name">, bill: Pick<Bill, "amount" | "month" | "token">) {
    return fillTemplate(business.reminder_text?.trim() || DEFAULT_REMINDER, {
        name: customer.name,
        amount: formatRs(bill.amount),
        month: monthLabel(bill.month, { month: "long" }),
        link: billLink(bill.token),
        business: business.name,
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
