"use client";

import { useEffect, useMemo } from "react";
import { useStored } from "./useStored";
import { billPayments, paidSoFar, type Payment } from "./payments";
import type { Bill } from "./bills";

/** One collection in a month's report: a payment row, or a bill paid before payments existed. */
export type Money = { bill: Bill; amount: number; via: string | null; by: string | null; at: string | null };

/**
 * Everything collected against these bills: their payments that aren't taken back, plus bills
 * marked paid before payments existed (counted as collected by you, in full). Null until they're in.
 * `name` says which bills these are ("today", a month), so each set is remembered on its own.
 */
export function useMonthPayments(bills: Bill[], name: string) {
    const ids = useMemo(() => bills.map((b) => b.id), [bills]);
    // fetch again whenever what's paid changes
    const key = useMemo(() => bills.map((b) => `${b.id}:${b.status}:${b.paid_amount ?? 0}`).join(","), [bills]);
    const [rows, setRows] = useStored<Payment[] | null>(`payments:${name}`, null);

    useEffect(() => {
        let live = true;
        if (!ids.length) return;
        billPayments(ids)
            .then((payments) => live && setRows(payments))
            .catch(() => live && setRows((r) => r ?? []));
        return () => {
            live = false;
        };
    }, [ids, key, setRows]);

    return useMemo(() => {
        if (!ids.length) return [] as Money[];
        if (!rows) return null;
        const byId = new Map(bills.map((b) => [b.id, b]));
        const out: Money[] = [];
        const withRows = new Set<string>();
        for (const p of rows) {
            withRows.add(p.bill_id);
            const bill = byId.get(p.bill_id);
            if (bill && !p.reversed_at) out.push({ bill, amount: p.amount, via: p.via, by: p.collected_by, at: p.created_at });
        }
        for (const b of bills) if (!withRows.has(b.id) && paidSoFar(b) > 0) out.push({ bill: b, amount: paidSoFar(b), via: b.paid_via, by: null, at: b.paid_at });
        return out;
    }, [ids, rows, bills]);
}
