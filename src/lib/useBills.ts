"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "./supabase";
import { useBusiness } from "./business";
import { addMonths, ensureMonthBills, markBillPaid, markBillPending, monthStart, reverseBillPayment, type Bill, type Customer } from "./bills";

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

    /** Marks paid now. Resolves false (and puts it back) if it couldn't be saved. */
    const markPaid = useCallback(
        async (bill: Bill, via: string) => {
            const before = { status: bill.status, paid_at: bill.paid_at, paid_via: bill.paid_via };
            patchBill(bill.id, { status: "paid", paid_at: new Date().toISOString(), paid_via: via });
            try {
                await markBillPaid(bill.id, via);
                return true;
            } catch {
                patchBill(bill.id, before);
                return false;
            }
        },
        [patchBill],
    );

    const markPending = useCallback(
        async (bill: Bill) => {
            const before = { status: bill.status, paid_at: bill.paid_at, paid_via: bill.paid_via };
            patchBill(bill.id, { status: "pending", paid_at: null, paid_via: null });
            try {
                await markBillPending(bill.id);
                return true;
            } catch {
                patchBill(bill.id, before);
                return false;
            }
        },
        [patchBill],
    );

    /** Reverse payment: unpaid again, straight away. Resolves false (and puts it back) if it couldn't be saved. */
    const reversePaid = useCallback(
        async (bill: Bill) => {
            const before = { status: bill.status, paid_at: bill.paid_at, paid_via: bill.paid_via, reversed_at: bill.reversed_at };
            patchBill(bill.id, { status: "pending", paid_at: null, paid_via: null, reversed_at: new Date().toISOString() });
            try {
                await reverseBillPayment(bill.id);
                return true;
            } catch {
                patchBill(bill.id, before);
                return false;
            }
        },
        [patchBill],
    );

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
        markPaid,
        markPending,
        reversePaid,
    };
}
