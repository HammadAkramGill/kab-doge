"use client";
import { formatRs, monthLabel } from "@/lib/bills";
import { useStretch } from "@/lib/motion";
import { useHandedOff } from "./Handoff";

export type MonthBar = { month: string; total: number; collected: number };

/** One month: a dashed outline as tall as what was billed, filled as far as what came in. The bright copies fade in when it's picked. */
function Bar({ outline, fill, on, delay }: { outline: number; fill: number; on: boolean; delay: number }) {
    const outlineHeight = `${outline}%`;
    const fillHeight = `calc((${outline}% - 3px) * ${fill})`;
    const frame = useStretch<HTMLSpanElement>(outlineHeight);
    const inside = useStretch<HTMLSpanElement>(fillHeight);
    const lit = `absolute inset-0 transition-opacity duration-500 ease-ios ${on ? "opacity-100" : "opacity-0"}`;
    return (
        <>
            <span ref={frame} className="absolute inset-x-0 bottom-0 origin-bottom" style={{ height: outlineHeight }}>
                <span className="absolute inset-0 rounded-[10px] border-[1.5px] border-dashed border-[#333331]" />
                <span className={`${lit} rounded-[10px] border-[1.5px] border-dashed border-[#5A5A57]`} />
            </span>
            <span ref={inside} className="grow-bar absolute inset-x-[1.5px] bottom-[1.5px] rounded-[8.5px] overflow-hidden bg-[#4ADE80]/30" style={{ height: fillHeight, animationDelay: `${delay}ms` }}>
                <span className={`${lit} bg-[#4ADE80]`} />
            </span>
        </>
    );
}

/** Home's six months. Tap one to pick it: the light column slides over and the bar brightens. */
export default function MonthChart({ series, month, onPick, waiting, empty }: { series: MonthBar[]; month: string; onPick: (m: string) => void; waiting: boolean; empty: boolean }) {
    const top = Math.max(1, ...series.map((s) => s.total));
    const gone = useHandedOff(!waiting);
    const at = series.findIndex((s) => s.month === month);
    return (
        <div
            className="relative isolate mt-4 h-[92px] lg:h-auto lg:min-h-[180px] lg:flex-1 flex gap-2"
            role="img"
            aria-label={waiting ? "Loading" : `Collected per month: ${series.map((s) => `${monthLabel(s.month, { month: "short" })} ${formatRs(s.collected)} of ${formatRs(s.total)}`).join(", ")}`}
        >
            {/* behind the picked month: as wide as a column (six, 8px apart) */}
            <span
                aria-hidden
                className={`absolute -z-10 -inset-y-1 left-0 w-[calc((100%-40px)/6)] transition-[transform,opacity] duration-500 ease-ios ${at < 0 ? "opacity-0" : ""}`}
                style={{ transform: `translateX(calc(${Math.max(at, 0)} * (100% + 8px)))` }}
            >
                <span className="absolute inset-y-0 -inset-x-1 rounded-[13px] bg-white/[.07]" />
            </span>
            {series.map((s, i) => {
                const on = s.month === month;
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
                                    <Bar
                                        outline={Math.max(empty ? 35 : (s.total / top) * 100, 8)}
                                        fill={s.total ? Math.min(1, s.collected / s.total) : 0}
                                        on={on}
                                        delay={100 + i * 70}
                                    />
                                </span>
                            )}
                        </span>
                        <span className="relative text-[11px] font-semibold text-[#8A8A86]">
                            {monthLabel(s.month, { month: "short" })}
                            <span aria-hidden className={`absolute inset-0 text-white transition-opacity duration-500 ease-ios ${on ? "opacity-100" : "opacity-0"}`}>
                                {monthLabel(s.month, { month: "short" })}
                            </span>
                        </span>
                    </button>
                );
            })}
        </div>
    );
}
