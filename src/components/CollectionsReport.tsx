"use client";

import { memo, useMemo, useState } from "react";
import { Download } from "lucide-react";
import { formatRs, monthLabel, paidViaLabel, type Bill, type Customer } from "@/lib/bills";
import { downloadCsv, toCsv } from "@/lib/csv";
import type { TypeConfig } from "@/lib/business-types";
import type { Plan } from "@/lib/plans";
import type { Money } from "@/lib/useMonthPayments";

type View = "method" | "area" | "plan";

/** The month in numbers: billed vs collected, and where the money came from. */
export default memo(function CollectionsReport({
    month,
    bills,
    customerOf,
    money,
    t,
    plans,
}: {
    month: string;
    bills: Bill[];
    customerOf: (b: Bill) => Customer | undefined;
    money: Money[] | null;
    t: TypeConfig;
    plans: Plan[] | null;
}) {
    const areaKey = t.key === "isp" ? "area" : t.key === "school_van" ? "route" : null;
    const views: { value: View; label: string }[] = [
        { value: "method", label: "By method" },
        ...(areaKey ? [{ value: "area" as const, label: t.key === "isp" ? "By area" : "By route" }] : []),
        ...(t.plans ? [{ value: "plan" as const, label: `By ${t.plans.one.toLowerCase()}` }] : []),
    ];
    const [view, setView] = useState<View>("method");

    const billed = bills.reduce((s, b) => s + b.amount, 0);
    const collected = (money ?? []).reduce((s, m) => s + m.amount, 0);
    const share = billed ? Math.min(100, Math.round((collected / billed) * 100)) : 0;

    const planName = useMemo(() => new Map((plans ?? []).map((p) => [p.id, p.name])), [plans]);
    const groupOf = (m: Money) => {
        const c = customerOf(m.bill);
        if (view === "method") return paidViaLabel(m.via) || "Other";
        if (view === "area") {
            const v = areaKey ? c?.details?.[areaKey] : undefined;
            return typeof v === "string" && v.trim() ? v.trim() : "No area";
        }
        return (c?.plan_id && planName.get(c.plan_id)) || m.bill.breakdown?.plan || "No plan";
    };
    const groups = new Map<string, number>();
    for (const m of money ?? []) groups.set(groupOf(m), (groups.get(groupOf(m)) ?? 0) + m.amount);
    const list = [...groups].sort((a, b) => b[1] - a[1]);
    const top = Math.max(1, ...list.map(([, v]) => v));

    function exportCsv() {
        const rows: (string | number)[][] = [["Customer", "Bill month", "Bill total", "Collected", "Method", "Collected by", ...(areaKey ? [t.key === "isp" ? "Area" : "Route"] : []), ...(t.plans ? [t.plans.one] : [])]];
        for (const m of money ?? []) {
            const c = customerOf(m.bill);
            const area = areaKey ? c?.details?.[areaKey] : undefined;
            rows.push([
                c?.name ?? "",
                monthLabel(m.bill.month, { month: "long", year: "numeric" }),
                m.bill.amount,
                m.amount,
                paidViaLabel(m.via),
                m.by ?? "You",
                ...(areaKey ? [typeof area === "string" ? area : ""] : []),
                ...(t.plans ? [(c?.plan_id && planName.get(c.plan_id)) || ""] : []),
            ]);
        }
        rows.push([], ["Billed", "", billed], ["Collected", "", collected], ["Left", "", Math.max(0, billed - collected)]);
        downloadCsv(`kab-doge-collections-${month.slice(0, 7)}.csv`, toCsv(rows));
    }

    return (
        <section aria-labelledby="report-title" className="mt-8 rounded-[26px] lg:rounded-[30px] border border-line p-5 lg:p-7">
            <div className="flex items-start justify-between gap-3">
                <div>
                    <h2 id="report-title" className="text-[18px] lg:text-[20px] font-bold tracking-tight">{monthLabel(month, { month: "long" })} in numbers</h2>
                    <p className="mt-0.5 text-[14px] text-muted">Collected against this month&apos;s bills</p>
                </div>
                <button
                    type="button"
                    onClick={exportCsv}
                    disabled={!money}
                    className="press shrink-0 h-10 pl-3.5 pr-4 rounded-full border border-line text-[14px] font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-default"
                >
                    <Download size={16} strokeWidth={2} /> Export CSV
                </button>
            </div>

            <div className="mt-5 grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] gap-5 lg:gap-8">
                {/* billed vs collected */}
                <div className="rounded-[22px] bg-mist p-4 lg:p-5">
                    <div className="flex items-baseline justify-between gap-2">
                        <span className="text-[14px] font-semibold text-muted">Billed vs collected</span>
                        <span className="text-[14px] font-bold tabular-nums">{share}%</span>
                    </div>
                    <span className="mt-3 block h-3 rounded-full bg-white overflow-hidden" aria-hidden>
                        <span className="block h-full rounded-full bg-[#34C76F] transition-transform duration-500 ease-ios" style={{ transform: `translateX(${share - 100}%)` }} />
                    </span>
                    <dl className="mt-4 grid grid-cols-3 gap-2 text-[13px]">
                        <div>
                            <dt className="text-muted">Billed</dt>
                            <dd className="mt-0.5 text-[16px] lg:text-[18px] font-bold tabular-nums">{formatRs(billed)}</dd>
                        </div>
                        <div>
                            <dt className="text-muted">Collected</dt>
                            <dd className="mt-0.5 text-[16px] lg:text-[18px] font-bold tabular-nums text-paid">{formatRs(collected)}</dd>
                        </div>
                        <div>
                            <dt className="text-muted">Left</dt>
                            <dd className="mt-0.5 text-[16px] lg:text-[18px] font-bold tabular-nums">{formatRs(Math.max(0, billed - collected))}</dd>
                        </div>
                    </dl>
                </div>

                {/* where it came from */}
                <div>
                    {views.length > 1 && (
                        <div className="flex gap-1.5 flex-wrap" role="group" aria-label="Group collections">
                            {views.map((v) => (
                                <button
                                    key={v.value}
                                    type="button"
                                    aria-pressed={view === v.value}
                                    onClick={() => setView(v.value)}
                                    className={`press h-9 px-3.5 rounded-full text-[13px] font-semibold cursor-pointer transition-colors duration-200 ease-ios ${view === v.value ? "bg-ink text-white" : "bg-mist text-ink"}`}
                                >
                                    {v.label}
                                </button>
                            ))}
                        </div>
                    )}
                    {money === null ? (
                        <div className="pulse mt-3 h-24 rounded-[18px] bg-mist" />
                    ) : list.length === 0 ? (
                        <p className="mt-3 text-[15px] text-muted">Nothing collected yet this month.</p>
                    ) : (
                        <ul className="mt-3 flex flex-col gap-2.5">
                            {list.map(([label, sum]) => (
                                <li key={label}>
                                    <div className="flex items-baseline justify-between gap-3 text-[14px]">
                                        <span className="font-semibold truncate">{label}</span>
                                        <span className="tabular-nums font-semibold">
                                            {formatRs(sum)} <span className="text-muted font-normal">· {collected ? Math.round((sum / collected) * 100) : 0}%</span>
                                        </span>
                                    </div>
                                    <span className="mt-1 block h-2 rounded-full bg-mist overflow-hidden" aria-hidden>
                                        <span className="block h-full rounded-full bg-ink transition-transform duration-500 ease-ios" style={{ transform: `translateX(${Math.round((sum / top) * 100) - 100}%)` }} />
                                    </span>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            </div>
        </section>
    );
});
