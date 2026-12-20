"use client";
import { formatRs, monthLabel } from "@/lib/bills";
import { useHandedOff } from "./Handoff";

export type MonthBar = { month: string; total: number; collected: number };

/** Home's six months: the dashed outline is what was billed, the green fill what came in. Tap one to pick it. */
export default function MonthChart({ series, month, onPick, waiting, empty }: { series: MonthBar[]; month: string; onPick: (m: string) => void; waiting: boolean; empty: boolean }) {
    const top = Math.max(1, ...series.map((s) => s.total));
    const gone = useHandedOff(!waiting);
    return (
        <div
            className="mt-4 h-[92px] lg:h-auto lg:min-h-[180px] lg:flex-1 flex gap-2"
            role="img"
            aria-label={waiting ? "Loading" : `Collected per month: ${series.map((s) => `${monthLabel(s.month, { month: "short" })} ${formatRs(s.collected)} of ${formatRs(s.total)}`).join(", ")}`}
        >
            {series.map((s, i) => {
                const on = s.month === month;
                // outline = that month's total, fill = what was really paid
                const outline = Math.max(empty ? 35 : (s.total / top) * 100, 8);
                const fill = s.total ? Math.min(1, s.collected / s.total) : 0;
                return (
                    <button key={s.month} type="button" tabIndex={-1} aria-hidden onClick={() => onPick(s.month)} className="flex-1 flex flex-col items-center gap-1.5 cursor-pointer">
                        <span className="relative flex-1 w-full">
                            {!gone && (
                                <span className={`absolute inset-0 ${waiting ? "" : "shapes-out"}`}>
                                    <span className="pulse absolute inset-x-0 bottom-0 h-[35%] rounded-[10px] bg-white/10" style={{ animationDelay: `${i * 120}ms` }} />
                                </span>
                            )}
                            {!waiting && (
                                <span className={`absolute inset-0 ${gone ? "" : "reveal"}`}>
                                    <span className={`absolute inset-x-0 bottom-0 rounded-[10px] border-[1.5px] border-dashed ${on ? "border-[#5A5A57]" : "border-[#333331]"}`} style={{ height: `${outline}%` }} />
                                    <span
                                        className={`grow-bar absolute inset-x-[1.5px] bottom-[1.5px] rounded-[8.5px] ${on ? "bg-[#4ADE80]" : "bg-[#4ADE80]/30"}`}
                                        style={{ height: `calc((${outline}% - 3px) * ${fill})`, animationDelay: `${100 + i * 70}ms` }}
                                    />
                                </span>
                            )}
                        </span>
                        <span className={`text-[11px] font-semibold ${on ? "text-white" : "text-[#8A8A86]"}`}>{monthLabel(s.month, { month: "short" })}</span>
                    </button>
                );
            })}
        </div>
    );
}
