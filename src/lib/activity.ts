import { supabase } from "./supabase";
import type { Bill, Customer } from "./bills";

/** One row in "activity": what happened, to whom, for how much. "claimed" rows come from claim_payment(). */
export type ActivityKind =
    | "claimed"
    | "paid"
    | "verified"
    | "rejected"
    | "reminded"
    | "reversed"
    | "customer_added"
    | "customer_edited"
    | "customer_stopped"
    | "customer_deleted";

export type Activity = {
    id: string;
    business_id: string;
    bill_id: string | null;
    customer_id: string | null;
    kind: ActivityKind;
    /** the customer's name when it happened */
    title: string;
    amount: number | null;
    meta: Record<string, unknown> | null;
    read_at: string | null;
    created_at: string;
};

/** Fired after the owner's own actions, so the bell and Just now refresh even before realtime arrives. */
export const ACTIVITY_EVENT = "kd:activity";

// one log line per action: a second call for the same event while the first is saving, or within
// 10 seconds of it, is a double click or a second tab, not a new event
const DEDUPE_MS = 10_000;
const inFlight = new Set<string>();
const recent = new Map<string, number>();

/**
 * Writes one activity row, right after an action succeeded. Never throws: the action itself
 * already happened, and a missing log line must not undo it or show an error.
 */
export async function logActivity(
    kind: Exclude<ActivityKind, "claimed">,
    { bill, customer, meta }: { bill?: Pick<Bill, "id" | "amount"> | null; customer: Pick<Customer, "id" | "name" | "business_id" | "monthly_fee">; meta?: Record<string, unknown> },
) {
    const deleted = kind === "customer_deleted";
    const key = `${kind}:${bill?.id ?? customer.id}`;
    const last = recent.get(key);
    if (inFlight.has(key) || (last && Date.now() - last < DEDUPE_MS)) return;
    inFlight.add(key);
    try {
        // the same event from another tab or device a moment ago
        if (bill?.id && !deleted) {
            const since = new Date(Date.now() - DEDUPE_MS).toISOString();
            const { data } = await supabase.from("activity").select("id").eq("kind", kind).eq("bill_id", bill.id).gte("created_at", since).limit(1);
            if (data?.length) return;
        }
        const { error } = await supabase.from("activity").insert({
            business_id: customer.business_id,
            // a deleted customer's rows are gone, so don't point at them
            bill_id: deleted ? null : (bill?.id ?? null),
            customer_id: deleted ? null : customer.id,
            kind,
            title: customer.name,
            amount: kind.startsWith("customer_") ? null : (bill?.amount ?? customer.monthly_fee ?? null),
            meta: meta ?? {},
        });
        if (!error) {
            recent.set(key, Date.now());
            window.dispatchEvent(new Event(ACTIVITY_EVENT));
        }
    } catch {
        // best effort
    } finally {
        inFlight.delete(key);
    }
}
