"use client";
import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Sheet from "./Sheet";
import { addMonths, formatRs, monthLabel, monthStart, type Customer } from "@/lib/bills";
import { isoDay, monthEnd } from "@/lib/billing";
import { monthDeliveries, setDelivery } from "@/lib/deliveries";
import { unitLabel } from "@/lib/business-types";
import { qty as fmt, milkRate } from "@/lib/customer-info";
import type { Business } from "@/lib/business";

const weekdays = ["M", "T", "W", "T", "F", "S", "S"];

/**
 * Milk khata: the month as a grid, each day with what was delivered. Days without an entry count as
 * the usual quantity (shown faint). Tap a day to change it; the month's bill follows.
 */
export default function KhataCalendar({ business, customer, onChanged }: { business: Business; customer: Customer; onChanged?: () => void }) {
    const [month, setMonth] = useState(() => monthStart());
    const [logged, setLogged] = useState<Map<string, number> | null>(null);
    const [error, setError] = useState("");
    const [editing, setEditing] = useState<string | null>(null);
    const today = isoDay(new Date());
    const usual = customer.daily_qty ?? 0;
    const unit = unitLabel(business.settings);
    const rate = milkRate(customer, business.settings);

    const load = useCallback(async () => {
        try {
            setLogged(await monthDeliveries(customer.id, month));
            setError("");
        } catch {
            setError("Couldn't load deliveries. Check your internet.");
        }
    }, [customer.id, month]);

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- state is set after the fetch returns
        load();
    }, [load]);

    // the grid: blanks before the 1st (weeks start on Monday), then every day of the month
    const first = new Date(month + "T00:00:00");
    const lead = (first.getDay() + 6) % 7;
    const count = Number(monthEnd(month).slice(8, 10));
    // the same first day the bill uses: when they were added, or when billing starts if that's later
    const added = customer.created_at ? isoDay(new Date(customer.created_at)) : month;
    const joined = customer.bill_from && customer.bill_from > added ? customer.bill_from : added;
    const days = Array.from({ length: count }, (_, i) => `${month.slice(0, 8)}${String(i + 1).padStart(2, "0")}`);
    const counted = days.filter((d) => d <= today && d >= joined);
    const total = counted.reduce((s, d) => s + (logged?.get(d) ?? usual), 0);

    function go(by: number) {
        setLogged(null);
        setMonth((m) => addMonths(m, by));
    }

    async function save(day: string, q: number) {
        const before = logged;
        setLogged((m) => new Map(m ?? []).set(day, q));
        try {
            await setDelivery(business, customer, day, q);
            onChanged?.();
        } catch {
            setLogged(before);
            setError("Couldn't save that day. Try again.");
        }
    }

    return (
        <section className="mt-5 rounded-[26px] border border-line p-4">
            <div className="flex items-center justify-between">
                <button type="button" aria-label="Previous month" onClick={() => go(-1)} className="press size-9 rounded-full bg-mist flex items-center justify-center cursor-pointer">
                    <ChevronLeft size={18} />
                </button>
                <div className="text-center">
                    <p className="text-[15px] font-semibold">Khata · {monthLabel(month, { month: "long", year: "numeric" })}</p>
                    <p className="text-[13px] text-muted tabular-nums">
                        {/* no total until the skipped and extra days are in: it would be the wrong one */}
                        {logged ? (
                            <>
                                {fmt(total)} {unit} × Rs {rate.toLocaleString("en-US")} = <span className="font-semibold text-ink">{formatRs(Math.round(total * rate))}</span>
                                {month === monthStart() ? " so far" : ""}
                            </>
                        ) : (
                            "Adding up…"
                        )}
                    </p>
                </div>
                <button
                    type="button"
                    aria-label="Next month"
                    disabled={month >= monthStart()}
                    onClick={() => go(1)}
                    className="press size-9 rounded-full bg-mist flex items-center justify-center cursor-pointer disabled:opacity-30 disabled:cursor-default"
                >
                    <ChevronRight size={18} />
                </button>
            </div>

            <div className="mt-3 grid grid-cols-7 gap-1 text-center" role="grid" aria-label="Deliveries this month">
                {weekdays.map((w, i) => (
                    <span key={i} aria-hidden className="text-[11px] font-semibold text-muted pb-1">
                        {w}
                    </span>
                ))}
                {Array.from({ length: lead }, (_, i) => (
                    <span key={`b${i}`} />
                ))}
                {days.map((d) => {
                    const future = d > today;
                    const before = d < joined;
                    const has = logged?.has(d);
                    const q = has ? logged!.get(d)! : usual;
                    const off = !future && !before && q === 0;
                    const extra = !future && has && q > usual;
                    return (
                        <button
                            key={d}
                            type="button"
                            disabled={future || before || !logged}
                            onClick={() => setEditing(d)}
                            aria-label={`${Number(d.slice(8))} ${monthLabel(month, { month: "long" })}: ${future || before ? "no entry" : `${fmt(q)} ${unit}`}`}
                            className={`press h-12 rounded-[12px] flex flex-col items-center justify-center leading-none cursor-pointer disabled:cursor-default ${
                                d === today ? "ring-2 ring-ink" : ""
                            } ${future || before ? "text-muted/50" : off ? "bg-coral text-late" : extra ? "bg-mint text-paid" : has ? "bg-mist" : "bg-mist/50"}`}
                        >
                            <span className="text-[11px] font-medium">{Number(d.slice(8))}</span>
                            {!future && !before && <span className={`mt-1 text-[13px] font-bold tabular-nums ${has || off ? "" : "text-ink/40"}`}>{off ? "–" : fmt(q)}</span>}
                        </button>
                    );
                })}
            </div>
            <p className="mt-2 text-[12px] text-muted">
                Faint = usual {fmt(usual)} {unit}. Tap a day to change it.
            </p>
            {error && <p role="alert" className="mt-2 text-sm font-medium text-late">{error}</p>}

            {editing && (
                <DayEditor
                    day={editing}
                    current={logged?.get(editing) ?? usual}
                    usual={usual}
                    unit={unit}
                    onSave={(q) => save(editing, q)}
                    onClose={() => setEditing(null)}
                />
            )}
        </section>
    );
}

function DayEditor({ day, current, usual, unit, onSave, onClose }: { day: string; current: number; usual: number; unit: string; onSave: (q: number) => void; onClose: () => void }) {
    const [custom, setCustom] = useState("");
    const half = 0.5;
    const options = [
        { label: "None", q: 0 },
        { label: `½ ${unit}`, q: half },
        { label: `Usual · ${fmt(usual)}`, q: usual },
        { label: `+½ · ${fmt(usual + half)}`, q: usual + half },
    ];
    const label = new Date(day + "T00:00:00").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
    return (
        <Sheet title={label} subtitle={`Now ${fmt(current)} ${unit}`} lg="dialog" onClose={onClose}>
            {(close) => (
                <div className="flex flex-col gap-3">
                    <div className="grid grid-cols-2 gap-2">
                        {options.map((o) => (
                            <button
                                key={o.label}
                                type="button"
                                aria-pressed={o.q === current}
                                onClick={() => {
                                    onSave(o.q);
                                    close();
                                }}
                                className={`press h-12 rounded-full text-[15px] font-semibold tabular-nums cursor-pointer ${o.q === current ? "bg-ink text-white" : "bg-mist"}`}
                            >
                                {o.label}
                            </button>
                        ))}
                    </div>
                    <form
                        className="flex gap-2"
                        onSubmit={(e) => {
                            e.preventDefault();
                            const q = Number(custom);
                            if (!(q >= 0 && q <= 100)) return;
                            onSave(Math.round(q * 100) / 100);
                            close();
                        }}
                    >
                        <input
                            inputMode="decimal"
                            aria-label={`Other amount in ${unit}`}
                            value={custom}
                            onChange={(e) => setCustom(e.target.value.replace(/[^\d.]/g, "").slice(0, 5))}
                            placeholder={`Other (${unit})`}
                            className="h-12 flex-1 min-w-0 rounded-full bg-mist px-4 text-base tabular-nums outline-none focus:ring-2 ring-ink/80 placeholder:text-muted"
                        />
                        <button type="submit" disabled={!custom} className="press h-12 px-6 rounded-full bg-ink text-white text-[15px] font-semibold cursor-pointer disabled:opacity-40">
                            Save
                        </button>
                    </form>
                </div>
            )}
        </Sheet>
    );
}
