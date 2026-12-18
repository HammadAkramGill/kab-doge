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

/**
 * Writes one activity row, right after an action succeeded. Never throws: the action itself
 * already happened, and a missing log line must not undo it or show an error.
 */
export async function logActivity(
    kind: Exclude<ActivityKind, "claimed">,
    { bill, customer, meta }: { bill?: Pick<Bill, "id" | "amount"> | null; customer: Pick<Customer, "id" | "name" | "business_id" | "monthly_fee">; meta?: Record<string, unknown> },
) {
    const deleted = kind === "customer_deleted";
    try {
        const { error } = await supabase.from("activity").insert({
            business_id: customer.business_id,
            // a deleted customer's rows are gone, so don't point at them
            bill_id: deleted ? null : (bill?.id ?? null),
            customer_id: deleted ? null : customer.id,
            kind,
            title: customer.name,
            amount: bill?.amount ?? customer.monthly_fee ?? null,
            meta: meta ?? {},
        });
        if (!error) window.dispatchEvent(new Event(ACTIVITY_EVENT));
    } catch {
        // best effort
    }
}
