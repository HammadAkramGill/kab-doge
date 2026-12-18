import { supabase } from "./supabase";
import type { BusinessSettings } from "./business-types";

/**
 * Saves some keys of businesses.settings, keeping the rest as they are in the database
 * (Settings has more than one section writing to it).
 */
export async function saveSettings(businessId: string, patch: Partial<BusinessSettings>) {
    const { data, error: readError } = await supabase.from("businesses").select("settings").eq("id", businessId).single();
    if (readError) return readError;
    const settings = { ...((data?.settings as BusinessSettings | null) ?? {}), ...patch };
    const { error } = await supabase.from("businesses").update({ settings }).eq("id", businessId);
    return error;
}

/** Just these keys of the settings (for a section that only edits some of them). */
export function pickSettings<K extends keyof BusinessSettings>(s: BusinessSettings | null | undefined, keys: readonly K[]) {
    const out: Partial<BusinessSettings> = {};
    for (const k of keys) if (s?.[k] !== undefined) out[k] = s[k];
    return out as Pick<BusinessSettings, K>;
}
