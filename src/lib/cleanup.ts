import { supabase } from "./supabase";
import type { Business } from "./business";

const KEY = "kd:proofs-cleanup";
const DAYS_30 = 30 * 86400000;

/**
 * Payment screenshots go 30 days after the claim was checked (supabase/cleanup_proofs.sql).
 * pg_cron normally does this every night; the owner app also runs it once a day, in case
 * pg_cron isn't available. Quietly does nothing if the SQL hasn't been run yet.
 */
export async function cleanupOldProofs(business: Business) {
    const today = new Date().toISOString().slice(0, 10);
    try {
        if (localStorage.getItem(KEY) === today) return;
        localStorage.setItem(KEY, today);
    } catch {
        // private mode: just run it
    }

    const { data, error } = await supabase.rpc("cleanup_old_proofs");
    if (error || (typeof data === "number" && data >= 0)) return;

    // storage refused a direct delete: remove this business's due screenshots through the storage API
    const { data: due, error: dueError } = await supabase
        .from("bills")
        .select("id, claim_proof")
        .eq("business_id", business.id)
        .not("claim_proof", "is", null)
        .lt("claim_checked_at", new Date(Date.now() - DAYS_30).toISOString())
        .limit(200);
    if (dueError || !due?.length) return;
    const { data: removed, error: rmError } = await supabase.storage.from("proofs").remove(due.map((b) => b.claim_proof as string));
    if (rmError || !removed) return;
    const gone = new Set(removed.map((f) => f.name));
    const ids = due.filter((b) => gone.has(b.claim_proof as string)).map((b) => b.id);
    if (ids.length) await supabase.from("bills").update({ claim_proof: null }).in("id", ids);
}
