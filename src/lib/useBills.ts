"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { putStored, readStored } from "./store";
import { useStored } from "./useStored";
import { supabase } from "./supabase";
import { useBusiness, type Business } from "./business";
import { logActivity } from "./activity";
import { BILLS_EVENT, useLive } from "./live";
import { syncPaidUntil } from "./billing";
import { billPayments, leftToPay, owedAtClaim, paidSoFar, rebill, recordPayment, reversePaymentRow, type Payment } from "./payments";
import {
    addMonths,
    billState,
    CLAIM_CLEARED,
    ensureMonthBills,
    khataRunning,
    monthStart,
    rejectClaimPatch,
    reversePatch,
    saveBill,
    type Bill,
    type Customer,
    type Extra,
} from "./bills";

const MONTHS = 6;
const NO_BILLS: Bill[] = [];

// changes made on screen, and how many are being saved: what a refresh read before them is out of date
let edits = 0;
let saving = 0;
const refreshing = new Map<string, { business: Business; again: boolean; job: Promise<void> }>();

async function fetchBills(business: Business) {
    const current = monthStart();
    await ensureMonthBills(business);
    const [c, b] = await Promise.all([
        // stopped customers too, so their old bills still have a name
        supabase.from("customers").select("*").eq("business_id", business.id).order("name"),
        supabase
            .from("bills")
            .select("*")
            .eq("business_id", business.id)
            .gte("month", addMonths(current, -(MONTHS - 1)))
            // ISP bills for next month are made a few days early
            .lte("month", addMonths(current, 1)),
    ]);
    if (c.error) throw c.error;
    if (b.error) throw b.error;
    return { customers: c.data as Customer[], bills: b.data as Bill[] };
}

/**
 * Loads the customers and bills every page shares. Asked again while it's loading, it loads once more, so whatever
 * was just saved is in. It never puts an older answer over a change the owner made meanwhile: it asks again instead.
 */
export function refreshBills(business: Business): Promise<void> {
    const busy = refreshing.get(business.id);
    if (busy) {
        busy.business = business;
        busy.again = true;
        return busy.job;
    }
    const mine = { business, again: false, job: Promise.resolve() };
    mine.job = (async () => {
        try {
            do {
                mine.again = false;
                while (saving) await new Promise((r) => setTimeout(r, 80));
                const before = edits;
                const got = await fetchBills(mine.business);
                if (edits !== before || saving) {
                    mine.again = true;
                    continue;
                }
                putStored(business.id, "customers", got.customers);
                putStored(business.id, "bills", got.bills);
            } while (mine.again);
        } finally {
            refreshing.delete(business.id);
        }
    })();
    refreshing.set(business.id, mine);
    return mine.job;
}

/** A change made on a page with its own list (To verify): Home, Customers and Bills show it too. */
export function patchStoredBill(businessId: string, id: string, patch: Partial<Bill>) {
    edits++;
    const bills = readStored<Bill[]>(businessId, "bills");
    if (bills) putStored(businessId, "bills", bills.map((b) => (b.id === id ? { ...b, ...patch } : b)));
}

export function patchStoredCustomer(c: Customer) {
    edits++;
    const customers = readStored<Customer[] | null>(c.business_id, "customers");
    if (customers) putStored(c.business_id, "customers", customers.map((x) => (x.id === c.id ? c : x)));
}

/**
 * Bills of the last six months (this one included) and every customer of the business, for Home, Customers and
 * Bills: one copy for all three, shown at once when a page opens again and refreshed behind it. Makes this month's
 * bills first. Changes are applied here straight away and rolled back if the server says no.
 */
export function useBills() {
    const { business } = useBusiness();
    const current = monthStart();
    const [customers, setCustomers] = useStored<Customer[] | null>("customers", null);
    const [bills, setBills] = useStored<Bill[]>("bills", NO_BILLS);
    const [error, setError] = useState("");
    const { version } = useLive();

    const load = useCallback(async () => {
        if (!business) return;
        try {
            await refreshBills(business);
            setError("");
        } catch {
            setError("Couldn't load your bills. Check your internet and try again.");
        }
    }, [business]);

    /** Try again: back to the loading shapes meanwhile */
    const reload = useCallback(() => {
        setError("");
        return load();
    }, [load]);

    useEffect(() => {
        // fetch on mount; load only sets state after the network calls return
        // eslint-disable-next-line react-hooks/set-state-in-effect
        load();
    }, [load, version]);

    const customerById = useMemo(() => new Map((customers ?? []).map((c) => [c.id, c])), [customers]);

    const patchBill = useCallback((id: string, patch: Partial<Bill>) => {
        edits++;
        setBills((bs) => bs.map((b) => (b.id === id ? { ...b, ...patch } : b)));
    }, [setBills]);

    const patchCustomer = useCallback((c: Customer) => {
        edits++;
        setCustomers((cs) => cs && cs.map((x) => (x.id === c.id ? c : x)));
    }, [setCustomers]);

    /** Drops a deleted customer and their bills. */
    const removeCustomer = useCallback((id: string) => {
        edits++;
        setCustomers((cs) => cs && cs.filter((c) => c.id !== id));
        setBills((bs) => bs.filter((b) => b.customer_id !== id));
    }, [setBills, setCustomers]);

    const actions = useBillActions(patchBill, (b) => customerById.get(b.customer_id), patchCustomer);

    return {
        business,
        current,
        customers,
        customerById,
        bills,
        error,
        loading: customers === null && !error,
        /** nothing to show yet: numbers stay grey shapes, also when loading failed */
        waiting: customers === null,
        reload,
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
    const once = useCallback((key: string, work: () => Promise<boolean>) => {
        const busy = running.current.get(key);
        if (busy) return busy;
        saving++;
        const job = work().finally(() => {
            saving--;
            running.current.delete(key);
        });
        running.current.set(key, job);
        return job;
    }, []);

    /** a change that goes in the activity log once saved */
    const logged = useCallback(
        (bill: Bill, patch: Partial<Bill>, kind: Parameters<typeof logActivity>[0], meta?: Record<string, unknown>) =>
            once(`${kind}:${bill.id}`, async () => {
                const ok = await change(bill, patch);
                const customer = customerOf(bill);
                if (ok && customer) await logActivity(kind, { bill, customer, meta });
                return ok;
            }),
        [change, customerOf, once],
    );

    // the payment each bill's last Collect or Confirm made, so Undo takes back exactly that one
    const lastPayment = useRef(new Map<string, Payment>());

    const setCredit = useCallback(
        (bill: Bill, credit: number | undefined) => {
            const c = customerOf(bill);
            if (c && credit !== undefined) patchCustomer?.({ ...c, credit });
        },
        [customerOf, patchCustomer],
    );

    /** Money in: records a payment, then saves the bill (paid, or part paid) and logs it. */
    const collect = useCallback(
        (bill: Bill, kind: "paid" | "verified", via: string | null, opts: { amount?: number; collectedBy?: string | null; paidAt?: string | null; keepClaim?: boolean } = {}) =>
            once(`${kind}:${bill.id}`, async () => {
                const customer = customerOf(bill);
                if (!customer) return false;
                // a running khata may have grown since the parent said they paid
                const owed = kind === "verified" ? await owedAtClaim(bill).catch(() => bill.amount) : bill.amount;
                const due = owed - paidSoFar(bill);
                const amount = opts.amount ?? (due > 0 ? due : leftToPay(bill));
                if (!(amount > 0)) return false;
                let rec: Awaited<ReturnType<typeof recordPayment>>;
                try {
                    rec = await recordPayment(bill, customer, amount, via, opts.collectedBy ?? null, owed);
                } catch {
                    return false;
                }
                // a running milk khata stays open: deliveries keep adding to it until the 1st
                const running = khataRunning(bill);
                const patch: Partial<Bill> = rec.full
                    ? { status: running ? "pending" : "paid", paid_at: opts.paidAt ?? new Date().toISOString(), paid_via: via, paid_amount: rec.paidAmount }
                    : { paid_amount: rec.paidAmount, ...(running ? {} : { paid_at: null, paid_via: null }) };
                if (!opts.keepClaim || running) Object.assign(patch, CLAIM_CLEARED);
                const ok = await change(bill, patch);
                if (!ok) {
                    await rec.undoInsert();
                    return false;
                }
                lastPayment.current.set(bill.id, rec.payment);
                setCredit(bill, rec.credit);
                await logActivity(kind, {
                    bill: { id: bill.id, amount },
                    customer,
                    meta: { via, ...(rec.full ? {} : { left: bill.amount - rec.paidAmount }), ...(opts.collectedBy ? { collected_by: opts.collectedBy } : {}) },
                });
                return true;
            }),
        [change, customerOf, once, setCredit],
    );

    /** Takes back one payment (the latest, if none is named); bills paid before payments existed go back whole. */
    const takeBack = useCallback(
        async (bill: Bill, payment?: Pick<Payment, "id" | "bill_id" | "amount" | "via"> | null, log = true) => {
            const customer = customerOf(bill);
            if (!customer) return false;
            let row = payment ?? null;
            if (!row) {
                try {
                    row = (await billPayments([bill.id])).filter((p) => !p.reversed_at).pop() ?? null;
                } catch {
                    return false;
                }
            }
            if (!row) {
                // paid before payments existed: the whole bill goes back
                const ok = await change(bill, reversePatch());
                if (ok && log) await logActivity("reversed", { bill, customer, meta: { via: bill.paid_via } });
                return ok;
            }
            let r: Awaited<ReturnType<typeof reversePaymentRow>>;
            try {
                r = await reversePaymentRow(row, bill, customer);
            } catch {
                return false;
            }
            const patch: Partial<Bill> =
                r.full && !khataRunning(bill)
                    ? { paid_amount: r.paidAmount }
                    : { ...reversePatch(), paid_amount: r.paidAmount, ...(r.paidUpBy ? { paid_at: r.paidUpBy.created_at, paid_via: r.paidUpBy.via } : {}) };
            const ok = await change(bill, patch);
            setCredit(bill, r.credit);
            if (ok && log) await logActivity("reversed", { bill: { id: bill.id, amount: row.amount }, customer, meta: { via: row.via } });
            return ok;
        },
        [change, customerOf, setCredit],
    );

    /** One-time charges on a bill (installation, late fee…): the total, what's paid and the advance follow. */
    const setExtras = useCallback(
        (bill: Bill, extras: Extra[]) =>
            once(`extras:${bill.id}`, async () => {
                const customer = customerOf(bill);
                if (!customer) return false;
                const sum = (x: Extra[] | null | undefined) => (x ?? []).reduce((n, e) => n + e.amount, 0);
                const amount = bill.amount - sum(bill.extras) + sum(extras);
                if (amount < 0) return false;
                let r: Awaited<ReturnType<typeof rebill>>;
                try {
                    r = await rebill(bill, customer, amount);
                } catch {
                    return false;
                }
                const patch: Partial<Bill> = { extras, amount, paid_amount: r.paidAmount };
                if (r.full && bill.status !== "paid" && !khataRunning(bill)) Object.assign(patch, { status: "paid", paid_at: new Date().toISOString(), paid_via: bill.paid_via ?? "advance" });
                if (!r.full && bill.status === "paid") Object.assign(patch, { status: "pending", paid_at: null, paid_via: null });
                const ok = await change(bill, patch, { ...billState(bill), amount: bill.amount, extras: bill.extras ?? null });
                setCredit(bill, r.credit);
                return ok;
            }),
        [change, customerOf, once, setCredit],
    );

    return {
        setExtras,
        /** what the last Collect or Confirm on this bill took (pass the bill as it was before) */
        collected: useCallback((bill: Bill) => lastPayment.current.get(bill.id)?.amount ?? leftToPay(bill), []),
        /** the owner's Collect: the whole amount left unless `amount` says otherwise (clears any claim) */
        markPaid: useCallback(
            (bill: Bill, via: string, opts?: { amount?: number; collectedBy?: string | null }) => collect(bill, "paid", via, opts),
            [collect],
        ),
        /** Undo of Collect or Confirm: takes back that payment and puts the bill exactly as it was; not logged */
        restore: useCallback(
            (before: Bill) =>
                once(`undo:${before.id}`, async () => {
                    const pay = lastPayment.current.get(before.id);
                    if (pay) {
                        const customer = customerOf(before);
                        if (!customer) return false;
                        try {
                            const r = await reversePaymentRow(pay, before, customer);
                            setCredit(before, r.credit);
                        } catch {
                            return false;
                        }
                        lastPayment.current.delete(before.id);
                    }
                    return change(before, billState(before), lastSaved.current.get(before.id) ?? {});
                }),
            [change, customerOf, once, setCredit],
        ),
        /** Reverse payment: one payment row (the latest by default) */
        reversePaid: useCallback((bill: Bill, payment?: Payment) => once(`reversed:${payment?.id ?? bill.id}`, () => takeBack(bill, payment)), [once, takeBack]),
        /** Confirm the parent's claim: paid when and how they said */
        confirmClaim: useCallback(
            (bill: Bill) => collect(bill, "verified", bill.claim_via, { paidAt: bill.claimed_at, keepClaim: true }),
            [collect],
        ),
        /** "Not received" */
        rejectClaim: useCallback((bill: Bill) => logged(bill, rejectClaimPatch(), "rejected", { via: bill.claim_via }), [logged]),
    };
}
