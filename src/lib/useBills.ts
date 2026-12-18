"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "./supabase";
import { useBusiness } from "./business";
import { logActivity } from "./activity";
import { BILLS_EVENT, useLive } from "./live";
import { syncPaidUntil } from "./billing";
import {
    addMonths,
    billState,
    confirmClaimPatch,
    ensureMonthBills,
    monthStart,
    paidPatch,
    rejectClaimPatch,
    reversePatch,
    saveBill,
    type Bill,
    type Customer,
} from "./bills";

/**
 * Bills of the last `months` months (this month included) and every customer of the business,
 * for Home and Bills. Makes this month's bills first. Changes are applied here straight away
 * and rolled back if the server says no.
 */
export function useBills(months = 6) {
    const { business } = useBusiness();
    const current = monthStart();
    const [customers, setCustomers] = useState<Customer[] | null>(null);
    const [bills, setBills] = useState<Bill[]>([]);
    const [error, setError] = useState("");
    const { version } = useLive();

    const load = useCallback(async () => {
        if (!business) return;
        try {
            await ensureMonthBills(business);
            const [c, b] = await Promise.all([
                // stopped customers too, so their old bills still have a name
                supabase.from("customers").select("*").eq("business_id", business.id).order("name"),
                supabase
                    .from("bills")
                    .select("*")
                    .eq("business_id", business.id)
                    .gte("month", addMonths(current, -(months - 1)))
                    // ISP bills for next month are made from the 25th
                    .lte("month", addMonths(current, 1)),
            ]);
            if (c.error) throw c.error;
            if (b.error) throw b.error;
            setError("");
            setCustomers(c.data as Customer[]);
            setBills(b.data as Bill[]);
        } catch {
            setError("Couldn't load your bills. Check your internet and try again.");
        }
    }, [business, current, months]);

    useEffect(() => {
        // fetch on mount; load only sets state after the network calls return
        // eslint-disable-next-line react-hooks/set-state-in-effect
        load();
    }, [load, version]);

    const customerById = useMemo(() => new Map((customers ?? []).map((c) => [c.id, c])), [customers]);

    const patchBill = useCallback((id: string, patch: Partial<Bill>) => {
        setBills((bs) => bs.map((b) => (b.id === id ? { ...b, ...patch } : b)));
    }, []);

    const patchCustomer = useCallback((c: Customer) => {
        setCustomers((cs) => (cs ?? []).map((x) => (x.id === c.id ? c : x)));
    }, []);

    /** Drops a deleted customer and their bills. */
    const removeCustomer = useCallback((id: string) => {
        setCustomers((cs) => (cs ?? []).filter((c) => c.id !== id));
        setBills((bs) => bs.filter((b) => b.customer_id !== id));
    }, []);

    const actions = useBillActions(patchBill, (b) => customerById.get(b.customer_id), patchCustomer);

    return {
        business,
        current,
        customers,
        customerById,
        bills,
        error,
        loading: customers === null && !error,
        reload: load,
        patchBill,
        patchCustomer,
        removeCustomer,
        ...actions,
    };
}

/**
 * What the owner can do to a bill, for any page that keeps its own list of bills: each change shows
 * straight away and is put back if it couldn't be saved. Each resolves true once saved.
 */
export function useBillActions(
    patchBill: (id: string, patch: Partial<Bill>) => void,
    customerOf: (bill: Bill) => Customer | undefined,
    /** a customer's paid_until moved (gym, ISP) */
    patchCustomer?: (c: Customer) => void,
) {
    // the last change saved to each bill, so a failed Undo can show that state again
    const lastSaved = useRef(new Map<string, Partial<Bill>>());

    const change = useCallback(
        async (bill: Bill, patch: Partial<Bill>, rollback: Partial<Bill> = billState(bill)) => {
            patchBill(bill.id, patch);
            try {
                await saveBill(bill.id, patch);
                lastSaved.current.set(bill.id, patch);
                // gym and ISP: paying moves the membership on, taking it back moves it back
                const customer = customerOf(bill);
                if (customer && patch.status && patch.status !== bill.status) {
                    const next = await syncPaidUntil(bill, customer, patch.status === "paid");
                    if (next !== undefined) patchCustomer?.({ ...customer, paid_until: next });
                }
                window.dispatchEvent(new Event(BILLS_EVENT));
                return true;
            } catch {
                patchBill(bill.id, rollback);
                return false;
            }
        },
        [patchBill, customerOf, patchCustomer],
    );

    // a second tap on the same action while the first is saving gets the first one's result
    const running = useRef(new Map<string, Promise<boolean>>());

    /** a change that goes in the activity log once saved */
    const logged = useCallback(
        (bill: Bill, patch: Partial<Bill>, kind: Parameters<typeof logActivity>[0], meta?: Record<string, unknown>) => {
            const key = `${kind}:${bill.id}`;
            const busy = running.current.get(key);
            if (busy) return busy;
            const job = (async () => {
                const ok = await change(bill, patch);
                const customer = customerOf(bill);
                if (ok && customer) await logActivity(kind, { bill, customer, meta });
                return ok;
            })().finally(() => running.current.delete(key));
            running.current.set(key, job);
            return job;
        },
        [change, customerOf],
    );

    return {
        /** the owner's own Mark paid (clears any claim) */
        markPaid: useCallback((bill: Bill, via: string) => logged(bill, paidPatch(via), "paid", { via }), [logged]),
        /** Undo: the bill exactly as it was before (pass the bill from before the change); not logged */
        restore: useCallback((before: Bill) => change(before, billState(before), lastSaved.current.get(before.id) ?? {}), [change]),
        /** Reverse payment: unpaid again */
        reversePaid: useCallback((bill: Bill) => logged(bill, reversePatch(), "reversed", { via: bill.paid_via }), [logged]),
        /** Confirm the parent's claim: paid when and how they said */
        confirmClaim: useCallback((bill: Bill) => logged(bill, confirmClaimPatch(bill), "verified", { via: bill.claim_via }), [logged]),
        /** "Not received" */
        rejectClaim: useCallback((bill: Bill) => logged(bill, rejectClaimPatch(), "rejected", { via: bill.claim_via }), [logged]),
    };
}
