"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "./supabase";
import { useBusiness } from "./business";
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
                    .lte("month", current),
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
    }, [load]);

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

    const actions = useBillActions(patchBill);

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
export function useBillActions(patchBill: (id: string, patch: Partial<Bill>) => void) {
    // the last change saved to each bill, so a failed Undo can show that state again
    const lastSaved = useRef(new Map<string, Partial<Bill>>());

    const change = useCallback(
        async (bill: Bill, patch: Partial<Bill>, rollback: Partial<Bill> = billState(bill)) => {
            patchBill(bill.id, patch);
            try {
                await saveBill(bill.id, patch);
                lastSaved.current.set(bill.id, patch);
                return true;
            } catch {
                patchBill(bill.id, rollback);
                return false;
            }
        },
        [patchBill],
    );

    return {
        /** the owner's own Mark paid (clears any claim) */
        markPaid: useCallback((bill: Bill, via: string) => change(bill, paidPatch(via)), [change]),
        /** Undo: the bill exactly as it was before (pass the bill from before the change) */
        restore: useCallback((before: Bill) => change(before, billState(before), lastSaved.current.get(before.id) ?? {}), [change]),
        /** Reverse payment: unpaid again */
        reversePaid: useCallback((bill: Bill) => change(bill, reversePatch()), [change]),
        /** Confirm the parent's claim: paid when and how they said */
        confirmClaim: useCallback((bill: Bill) => change(bill, confirmClaimPatch(bill)), [change]),
        /** "Not received" */
        rejectClaim: useCallback((bill: Bill) => change(bill, rejectClaimPatch()), [change]),
    };
}
