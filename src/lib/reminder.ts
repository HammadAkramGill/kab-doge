import { supabase } from "./supabase";
import { normalizePhone } from "./phone";
import { SITE_URL } from "./site";

/** Where the public bill pages live. */
export { SITE_URL };

export function billLink(token: string) {
    return `${SITE_URL}/b/${token}`;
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
