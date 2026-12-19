import { supabase } from "./supabase";
import { normalizePhone } from "./phone";
import { SITE_URL } from "./site";

/** Where the public bill pages live. */
export { SITE_URL };

export function billLink(token: string) {
    return `${SITE_URL}/b/${token}`;
}

// in a demo the numbers are fake: WhatsApp opens with the message and lets you pick any chat
let demoLinks = false;
/** Set by the business provider when the signed-in business is a demo. */
export function setDemoLinks(on: boolean) {
    demoLinks = on;
}

/**
 * wa.me link that opens a chat with the message typed in, or null without a valid number.
 * In a demo (or when `demo` is passed) the link has no number, so any chat can be picked.
 */
export function waMessageLink(phone: string | null, text: string, demo = false) {
    const d = phone && normalizePhone(phone);
    if (!d) return null;
    return demoLinks || demo ? `https://wa.me/?text=${encodeURIComponent(text)}` : `https://wa.me/92${d.slice(1)}?text=${encodeURIComponent(text)}`;
}

export async function markReminded(billId: string) {
    const reminded_at = new Date().toISOString();
    const { error } = await supabase.from("bills").update({ reminded_at }).eq("id", billId);
    if (error) throw error;
    return reminded_at;
}
