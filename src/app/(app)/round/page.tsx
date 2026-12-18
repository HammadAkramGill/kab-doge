"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Check, ChevronLeft, Minus, Plus } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useBusiness } from "@/lib/business";
import { useType } from "@/lib/useType";
import { initials, type Customer } from "@/lib/bills";
import { isoDay } from "@/lib/billing";
import { dayDeliveries, setDelivery } from "@/lib/deliveries";
import { unitLabel } from "@/lib/business-types";
import { qty as fmt } from "@/lib/customer-info";

/** Milk: today's households, ticked off one by one. Each tap saves that day's delivery. */
export default function RoundPage() {
    const { business } = useBusiness();
    const t = useType();
    const [customers, setCustomers] = useState<Customer[] | null>(null);
    const [today, setToday] = useState<Map<string, number>>(new Map());
    const [error, setError] = useState("");
    const [saving, setSaving] = useState<Set<string>>(new Set());
    const [day] = useState(() => isoDay(new Date()));
    const unit = unitLabel(business?.settings);

    const load = useCallback(async () => {
        if (!business) return;
        try {
            const [c, d] = await Promise.all([
                supabase.from("customers").select("*").eq("business_id", business.id).eq("active", true).order("name"),
                dayDeliveries(business.id, day),
            ]);
            if (c.error) throw c.error;
            setCustomers(c.data as Customer[]);
            setToday(d);
            setError("");
        } catch {
            setError("Couldn't load today's round. Check your internet and try again.");
        }
    }, [business, day]);

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- state is set after the fetch returns
        load();
    }, [load]);

    // households whose billing has started
    const list = useMemo(() => (customers ?? []).filter((c) => !c.bill_from || c.bill_from <= day.slice(0, 7) + "-01"), [customers, day]);
    const done = list.filter((c) => today.has(c.id)).length;
    const litres = list.reduce((s, c) => s + (today.get(c.id) ?? 0), 0);

    async function mark(c: Customer, q: number) {
        if (!business || saving.has(c.id)) return;
        const before = today.get(c.id);
        setToday((m) => new Map(m).set(c.id, q));
        setSaving((s) => new Set(s).add(c.id));
        try {
            await setDelivery(business, c, day, q);
        } catch {
            setToday((m) => {
                const n = new Map(m);
                if (before === undefined) n.delete(c.id);
                else n.set(c.id, before);
                return n;
            });
            setError(`Couldn't save ${c.name}. Try again.`);
        } finally {
            setSaving((s) => {
                const n = new Set(s);
                n.delete(c.id);
                return n;
            });
        }
    }

    if (business && t.billing !== "khata") {
        return (
            <main className="px-5 pt-[calc(env(safe-area-inset-top)+16px)] lg:pt-10">
                <p className="text-[15px] text-muted">Today&apos;s round is for milk deliveries.</p>
            </main>
        );
    }

    const dateLabel = new Date(day + "T00:00:00").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });

    return (
        <main className="px-5 pt-[calc(env(safe-area-inset-top)+16px)] lg:pt-10 lg:max-w-3xl">
            <header className="in flex items-center gap-3">
                <Link href="/home" aria-label="Back to home" className="press size-11 rounded-full bg-mist flex items-center justify-center lg:hidden">
                    <ChevronLeft size={22} strokeWidth={1.9} />
                </Link>
                <div className="min-w-0">
                    <h1 className="text-[28px] lg:text-[40px] font-bold tracking-[-1.2px] lg:tracking-[-1.6px]">Today&apos;s round</h1>
                    <p className="text-[15px] text-muted">{dateLabel}</p>
                </div>
            </header>

            {customers && list.length > 0 && (
                <div className="in mt-5 rounded-[24px] bg-butter px-5 py-4 flex items-center justify-between" style={{ animationDelay: "60ms" }}>
                    <div>
                        <p className="text-[22px] font-bold tabular-nums tracking-tight">
                            {done} of {list.length}
                        </p>
                        <p className="text-[13px] text-due font-medium">households done</p>
                    </div>
                    <div className="text-right">
                        <p className="text-[22px] font-bold tabular-nums tracking-tight">
                            {fmt(litres)} {unit}
                        </p>
                        <p className="text-[13px] text-due font-medium">delivered</p>
                    </div>
                </div>
            )}

            {error && (
                <p role="alert" className="mt-4 text-[15px] font-medium text-late">
                    {error}
                </p>
            )}

            {customers === null && !error && (
                <div className="mt-6 flex flex-col gap-3" role="status" aria-label="Loading">
                    {[0, 1, 2, 3].map((i) => (
                        <div key={i} className="pulse h-20 rounded-[22px] bg-mist" />
                    ))}
                </div>
            )}

            {customers && list.length === 0 && (
                <div className="mt-10 text-center">
                    <p className="text-[17px] font-semibold">No households yet</p>
                    <Link href="/customers/new" className="press mt-4 inline-flex h-12 px-6 rounded-full bg-ink text-white text-[15px] font-semibold items-center">
                        Add household
                    </Link>
                </div>
            )}

            <ul className="mt-5 flex flex-col gap-2 pb-6">
                {list.map((c, i) => {
                    const usual = c.daily_qty ?? 0;
                    const q = today.get(c.id);
                    const state = q === undefined ? "todo" : q === 0 ? "skipped" : q > usual ? "extra" : "delivered";
                    const tone = state === "skipped" ? "bg-coral" : state === "todo" ? "bg-white border border-line" : "bg-mint";
                    const where = [typeof c.details?.address === "string" ? c.details.address : "", typeof c.details?.delivery === "string" ? c.details.delivery : ""].filter(Boolean).join(" · ");
                    return (
                        <li key={c.id} className={`in rounded-[22px] ${tone} p-3 pl-4 flex flex-col sm:flex-row sm:items-center gap-3 transition-colors duration-300 ease-ios`} style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}>
                            <div className="flex items-center gap-3 flex-1 min-w-0">
                                <span className="size-10 shrink-0 rounded-full bg-white/70 flex items-center justify-center text-[13px] font-semibold">{initials(c.name)}</span>
                                <span className="min-w-0">
                                    <span className="block text-base font-semibold truncate">{c.name}</span>
                                    <span className="block text-[13px] text-muted truncate">
                                        {state === "todo"
                                            ? `${fmt(usual)} ${unit}${where ? ` · ${where}` : ""}`
                                            : state === "skipped"
                                              ? "Skipped today"
                                              : `${fmt(q!)} ${unit} delivered${state === "extra" ? " · extra" : ""}`}
                                    </span>
                                </span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                                {state === "todo" ? (
                                    <>
                                        <button type="button" onClick={() => mark(c, 0)} className="press h-11 px-4 rounded-full bg-mist text-[14px] font-semibold cursor-pointer">
                                            Skipped
                                        </button>
                                        <button type="button" onClick={() => mark(c, usual + 0.5)} className="press h-11 px-4 rounded-full bg-mist text-[14px] font-semibold cursor-pointer">
                                            Extra
                                        </button>
                                        <button type="button" onClick={() => mark(c, usual)} className="press h-11 px-4 rounded-full bg-ink text-white text-[14px] font-semibold flex items-center gap-1.5 cursor-pointer">
                                            <Check size={16} strokeWidth={2.4} /> Delivered
                                        </button>
                                    </>
                                ) : (
                                    <>
                                        <button
                                            type="button"
                                            aria-label={`Half ${unit} less for ${c.name}`}
                                            disabled={!q}
                                            onClick={() => mark(c, Math.max(0, (q ?? 0) - 0.5))}
                                            className="press size-11 rounded-full bg-white/70 flex items-center justify-center cursor-pointer disabled:opacity-40"
                                        >
                                            <Minus size={17} />
                                        </button>
                                        <span className="w-14 text-center text-[17px] font-bold tabular-nums">{fmt(q ?? 0)}</span>
                                        <button
                                            type="button"
                                            aria-label={`Half ${unit} more for ${c.name}`}
                                            onClick={() => mark(c, (q ?? 0) + 0.5)}
                                            className="press size-11 rounded-full bg-white/70 flex items-center justify-center cursor-pointer"
                                        >
                                            <Plus size={17} />
                                        </button>
                                    </>
                                )}
                            </div>
                        </li>
                    );
                })}
            </ul>
        </main>
    );
}
