"use client";

import Fade from "./Fade";
import { formatRs } from "@/lib/bills";
import type { Money } from "@/lib/useMonthPayments";

/** Each collector's total for the month, "You" first. Shown once there are collectors (or their payments). */
export default function CollectedBy({ month, money, collectors }: { month: string; money: Money[] | null; collectors: string[] }) {
    // another month's payments are on their way: the same tiles, without figures, so nothing below jumps
    if (!money && !collectors.length) return null;
    const totals = new Map<string, { sum: number; n: number }>([["You", { sum: 0, n: 0 }]]);
    for (const c of collectors) totals.set(c, { sum: 0, n: 0 });
    for (const m of money ?? []) {
        const who = m.by ?? "You";
        const t = totals.get(who) ?? { sum: 0, n: 0 };
        totals.set(who, { sum: t.sum + m.amount, n: t.n + 1 });
    }
    if (totals.size < 2) return null;
    const list = [...totals].sort((a, b) => (a[0] === "You" ? -1 : b[0] === "You" ? 1 : b[1].sum - a[1].sum));
    const top = Math.max(1, ...list.map(([, t]) => t.sum));

    return (
        <section aria-label="Collected by" className="in mt-4 rounded-[22px] lg:rounded-[26px] border border-line p-4 lg:p-5" style={{ animationDelay: "140ms" }}>
            <h2 className="text-[13px] lg:text-[14px] font-semibold text-muted">Collected by</h2>
            <ul className="no-scrollbar -mx-4 px-4 lg:mx-0 lg:px-0 mt-2 flex gap-2 overflow-x-auto">
                {list.map(([who, t]) => (
                    <li key={who} className="shrink-0 min-w-[132px] lg:min-w-[168px] rounded-[18px] bg-mist px-3.5 py-3">
                        <p className="text-[14px] font-semibold truncate">{who}</p>
                        <Fade k={money ? `${month}:${t.sum}:${t.n}:${top}` : "waiting"} as="div">
                        {!money ? (
                            <span className="pulse mt-1.5 mb-1 block h-12 w-20 rounded-[12px] bg-ink/5" />
                        ) : (
                        <>
                        <p className="mt-0.5 text-[17px] lg:text-[20px] font-bold tracking-tight tabular-nums">{formatRs(t.sum)}</p>
                        <span className="mt-2 block h-1.5 rounded-full bg-white overflow-hidden" aria-hidden>
                            <span className="block h-full rounded-full bg-ink" style={{ width: `${Math.round((t.sum / top) * 100)}%` }} />
                        </span>
                        <p className="mt-1.5 text-[12px] text-muted tabular-nums">
                            {t.n} {t.n === 1 ? "payment" : "payments"}
                        </p>
                        </>
                        )}
                        </Fade>
                    </li>
                ))}
            </ul>
        </section>
    );
}
