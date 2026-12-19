"use client";
import { useState } from "react";
import type { Customer, CustomerDetails } from "@/lib/bills";
import { formatRs } from "@/lib/bills";
import { readVacations, unitLabel, type BusinessSettings, type FieldDef, type TypeConfig } from "@/lib/business-types";
import { formatPhone, normalizePhone } from "@/lib/phone";
import { periodLabel, type Plan } from "@/lib/plans";
import { phoneLabel, qty } from "@/lib/customer-info";

export const fieldCls = "h-14 w-full rounded-[18px] bg-mist px-4 text-base outline-none ring-ink/80 focus:ring-2 placeholder:text-muted";
const chip = (on: boolean) =>
    `press h-11 px-4 rounded-full text-[15px] font-semibold whitespace-nowrap cursor-pointer transition-colors duration-250 ease-ios ${on ? "bg-ink text-white" : "bg-mist text-ink"}`;
const quickFees = [1500, 2000, 3000, 5000];

type Addon = { name: string; price: number };

/** Everything the Add and Edit forms hold, as text while typing. */
export type Draft = {
    name: string;
    phone: string;
    note: string;
    fee: string;
    planId: string | null;
    addons: Addon[];
    paidUntil: string;
    dailyQty: string;
    rate: string;
    discount: string;
    /** one-time charge on the first bill (installation, admission); only when adding */
    firstCharge: string;
    /** tuition and vans: full fee even in vacations */
    vacationFull: boolean;
    details: Record<string, string | string[]>;
};

export function draftFrom(c?: Customer): Draft {
    const details: Record<string, string | string[]> = {};
    for (const [k, v] of Object.entries(c?.details ?? {})) if (k !== "addons" && k !== "first_charges" && (typeof v === "string" || Array.isArray(v))) details[k] = v as string | string[];
    return {
        name: c?.name ?? "",
        phone: c?.phone ? formatPhone(c.phone) : "",
        note: c?.note ?? "",
        fee: c ? String(c.monthly_fee) : "",
        planId: c?.plan_id ?? null,
        addons: c?.details?.addons ?? [],
        paidUntil: c?.paid_until ?? "",
        dailyQty: c?.daily_qty != null ? qty(c.daily_qty) : "",
        rate: c?.rate != null ? String(c.rate) : "",
        discount: c?.discount ? String(c.discount) : "",
        firstCharge: "",
        vacationFull: c?.details?.vacation_full === true,
        details,
    };
}

export type CustomerPatch = Pick<Customer, "name" | "phone" | "note" | "monthly_fee"> & {
    plan_id: string | null;
    details: CustomerDetails;
    paid_until: string | null;
    daily_qty: number | null;
    rate: number | null;
    discount: number;
};

/** The usual bill: the fee, the plan plus add-ons, or a 30-day month of milk. */
export function draftAmount(t: TypeConfig, d: Draft, plans: Plan[] | null, settings?: BusinessSettings | null) {
    if (t.plans) {
        const plan = plans?.find((p) => p.id === d.planId);
        if (!plan) return NaN;
        return plan.price + d.addons.reduce((s, a) => s + (a.price || 0), 0);
    }
    if (t.billing === "khata") {
        const q = Number(d.dailyQty);
        const r = d.rate ? Number(d.rate) : settings?.milk_rate ?? 0;
        return q > 0 && r > 0 ? Math.round(q * r * 30) : NaN;
    }
    return d.fee ? Number(d.fee) : NaN;
}

/** Checks the draft; returns an error to show, or the row to save. */
export function draftToPatch(t: TypeConfig, d: Draft, plans: Plan[] | null, settings?: BusinessSettings | null): { error: string } | { patch: CustomerPatch } {
    const who = t.person.toLowerCase();
    if (!d.name.trim()) return { error: `Add the ${who}'s name.` };
    const phone = d.phone.trim() ? normalizePhone(d.phone) : null;
    if (d.phone.trim() && !phone) return { error: "Enter a mobile number like 0300 1234567, or leave it empty." };
    if (t.plans && !plans?.some((p) => p.id === d.planId)) return { error: `Pick a ${t.plans.one.toLowerCase()}.` };
    if (t.billing === "khata") {
        const q = Number(d.dailyQty);
        if (!(q > 0) || q > 100) return { error: `Enter how much milk a day, like 2 ${unitLabel(settings)}.` };
        if (d.rate && !(Number(d.rate) > 0)) return { error: "Enter the rate, or leave it empty for your usual rate." };
    }
    for (const f of t.fields) {
        const v = d.details[f.key];
        if (!f.optional && f.key !== "addons" && (!v || (typeof v === "string" && !v.trim()))) return { error: `Add the ${f.label.toLowerCase()}.` };
    }
    const amount = draftAmount(t, d, plans, settings);
    if (!Number.isInteger(amount) || amount <= 0) return { error: t.billing === "monthly" ? `Pick or type the monthly ${t.charge}.` : "Check the amount." };
    if (amount > 1_000_000) return { error: "That amount looks too big. Check it." };
    const discount = d.discount ? Number(d.discount) : 0;
    if (!Number.isInteger(discount) || discount < 0) return { error: "Enter the discount in whole rupees, or leave it empty." };
    if (discount >= amount) return { error: `The discount should be less than the ${t.charge}.` };
    const firstCharge = d.firstCharge ? Number(d.firstCharge) : 0;
    if (!Number.isInteger(firstCharge) || firstCharge < 0 || firstCharge > 1_000_000) return { error: "Check the one-time charge." };

    const details: CustomerDetails = {};
    for (const [k, v] of Object.entries(d.details)) {
        const clean = typeof v === "string" ? v.trim() : v;
        if (clean && clean.length) details[k] = clean;
    }
    if (d.addons.length) details.addons = d.addons;
    if (firstCharge && t.firstCharge) details.first_charges = [{ label: t.firstCharge, amount: firstCharge }];
    if (t.vacations && d.vacationFull) details.vacation_full = true;
    return {
        patch: {
            name: d.name.trim(),
            phone,
            note: d.note.trim() || null,
            monthly_fee: amount,
            plan_id: t.plans ? d.planId : null,
            details,
            paid_until: (t.billing === "period" || t.billing === "advance") && d.paidUntil ? d.paidUntil : null,
            daily_qty: t.billing === "khata" ? Number(d.dailyQty) : null,
            rate: t.billing === "khata" && d.rate ? Number(d.rate) : null,
            discount,
        },
    };
}

function Label({ children, hint }: { children: React.ReactNode; hint?: string }) {
    return (
        <span className="text-sm font-semibold">
            {children}
            {hint && <span className="font-normal text-muted"> · {hint}</span>}
        </span>
    );
}

function RsInput({ value, onChange, placeholder, label }: { value: string; onChange: (v: string) => void; placeholder?: string; label: string }) {
    return (
        <span className="relative block">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-base font-semibold text-muted pointer-events-none">Rs</span>
            <input
                aria-label={label}
                inputMode="numeric"
                value={value}
                onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 7))}
                placeholder={placeholder}
                className={`${fieldCls} pl-11 tabular-nums`}
            />
        </span>
    );
}

function TypeField({ f, value, onChange }: { f: FieldDef; value: string | string[] | undefined; onChange: (v: string | string[]) => void }) {
    if (f.kind === "choice" || f.kind === "multi") {
        const list = Array.isArray(value) ? value : value ? [value] : [];
        return (
            <fieldset className="flex flex-col gap-2">
                <legend className="mb-2">
                    <Label hint={f.optional ? "optional" : undefined}>{f.label}</Label>
                </legend>
                <div className="flex flex-wrap gap-2">
                    {f.options!.map((o) => {
                        const on = list.includes(o);
                        return (
                            <button
                                key={o}
                                type="button"
                                aria-pressed={on}
                                onClick={() => {
                                    if (f.kind === "choice") onChange(on ? "" : o);
                                    else onChange(on ? list.filter((x) => x !== o) : [...list, o]);
                                }}
                                className={chip(on)}
                            >
                                {o}
                            </button>
                        );
                    })}
                </div>
            </fieldset>
        );
    }
    return (
        <label className="flex flex-col gap-1.5">
            <Label hint={f.optional ? "optional" : undefined}>{f.label}</Label>
            <input
                type={f.kind === "text" ? "text" : f.kind}
                value={typeof value === "string" ? value : ""}
                onChange={(e) => onChange(e.target.value)}
                placeholder={f.placeholder}
                autoComplete="off"
                className={fieldCls}
            />
        </label>
    );
}

/** Gym add-ons: chips, and a price for each one that's on. */
function Addons({ f, value, onChange }: { f: FieldDef; value: Addon[]; onChange: (v: Addon[]) => void }) {
    return (
        <fieldset className="flex flex-col gap-2">
            <legend className="mb-2">
                <Label hint="optional, each can carry a price">{f.label}</Label>
            </legend>
            <div className="flex flex-wrap gap-2">
                {f.options!.map((o) => {
                    const on = value.some((a) => a.name === o);
                    return (
                        <button
                            key={o}
                            type="button"
                            aria-pressed={on}
                            onClick={() => onChange(on ? value.filter((a) => a.name !== o) : [...value, { name: o, price: 0 }])}
                            className={chip(on)}
                        >
                            {o}
                        </button>
                    );
                })}
            </div>
            {value.map((a) => (
                <div key={a.name} className="flex items-center gap-3">
                    <span className="w-36 shrink-0 text-[15px] font-medium">{a.name}</span>
                    <RsInput
                        label={`${a.name} price`}
                        value={a.price ? String(a.price) : ""}
                        placeholder="0"
                        onChange={(v) => onChange(value.map((x) => (x.name === a.name ? { ...x, price: Number(v) || 0 } : x)))}
                    />
                </div>
            ))}
        </fieldset>
    );
}

/** The type's fields: name, phone, plan or fee or milk, details, note. */
export default function CustomerFields({
    t,
    draft,
    set,
    plans,
    settings,
    quickChips,
    firstCharge,
}: {
    t: TypeConfig;
    draft: Draft;
    set: (patch: Partial<Draft>) => void;
    plans: Plan[] | null;
    settings?: BusinessSettings | null;
    /** the Add form offers Rs 1,500 / 2,000… chips */
    quickChips?: boolean;
    /** show the type's one-time charge field (adding only) */
    firstCharge?: boolean;
}) {
    const [feeChip, setFeeChip] = useState<number | null>(null);
    const setDetail = (k: string, v: string | string[]) => set({ details: { ...draft.details, [k]: v } });
    const choosable = (plans ?? []).filter((p) => p.active || p.id === draft.planId);
    const unit = unitLabel(settings);

    return (
        <>
            <label className="flex flex-col gap-1.5">
                <Label>{t.key === "other" ? "Name" : `${t.person}'s name`}</Label>
                <input value={draft.name} onChange={(e) => set({ name: e.target.value })} placeholder={t.namePlaceholder} autoComplete="off" className={fieldCls} />
            </label>

            <label className="flex flex-col gap-1.5">
                <Label hint="for reminders">{phoneLabel(t)}</Label>
                <input
                    type="tel"
                    inputMode="tel"
                    value={draft.phone}
                    onChange={(e) => set({ phone: e.target.value })}
                    placeholder="03xx xxxxxxx"
                    autoComplete="off"
                    className={`${fieldCls} tabular-nums`}
                />
            </label>

            {t.plans && (
                <fieldset className="flex flex-col gap-2">
                    <legend className="mb-2">
                        <Label>{t.plans.one}</Label>
                    </legend>
                    {plans === null ? (
                        <div className="pulse h-11 rounded-full bg-mist" />
                    ) : choosable.length === 0 ? (
                        <p className="text-[15px] text-muted">Add a {t.plans.one.toLowerCase()} in Settings first.</p>
                    ) : (
                        <div className="flex flex-wrap gap-2">
                            {choosable.map((p) => {
                                const on = draft.planId === p.id;
                                return (
                                    <button key={p.id} type="button" aria-pressed={on} onClick={() => set({ planId: p.id })} className={`${chip(on)} h-auto py-2 flex flex-col items-start leading-tight`}>
                                        <span>{p.name}</span>
                                        <span className={`text-[12px] font-medium tabular-nums ${on ? "text-white/70" : "text-muted"}`}>
                                            {formatRs(p.price)} / {periodLabel(p.period_months)}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </fieldset>
            )}

            {t.billing === "khata" && (
                <div className="grid grid-cols-2 gap-3">
                    <label className="flex flex-col gap-1.5">
                        <Label>Daily</Label>
                        <span className="relative block">
                            <input
                                inputMode="decimal"
                                value={draft.dailyQty}
                                onChange={(e) => set({ dailyQty: e.target.value.replace(/[^\d.]/g, "").slice(0, 5) })}
                                placeholder="2"
                                className={`${fieldCls} pr-12 tabular-nums`}
                            />
                            <span className="absolute right-4 top-1/2 -translate-y-1/2 text-base font-semibold text-muted pointer-events-none">{unit}</span>
                        </span>
                    </label>
                    <label className="flex flex-col gap-1.5">
                        <Label>Rate per {unitLabel(settings, false)}</Label>
                        <RsInput label="Rate" value={draft.rate} onChange={(v) => set({ rate: v })} placeholder={String(settings?.milk_rate ?? "")} />
                    </label>
                </div>
            )}

            {t.billing === "monthly" && (
                <fieldset className="flex flex-col gap-2">
                    <legend className="text-sm font-semibold mb-2">Monthly {t.charge}</legend>
                    {quickChips && (
                        <div className="grid grid-cols-4 gap-2">
                            {quickFees.map((v) => {
                                const on = feeChip === v && draft.fee === String(v);
                                return (
                                    <button
                                        key={v}
                                        type="button"
                                        aria-pressed={on}
                                        onClick={() => {
                                            setFeeChip(v);
                                            set({ fee: String(v) });
                                        }}
                                        className={`press h-12 rounded-full text-[15px] font-semibold tabular-nums whitespace-nowrap cursor-pointer transition-colors duration-250 ease-ios ${on ? "bg-ink text-white" : "bg-mist text-ink"}`}
                                    >
                                        {v === quickFees[0] ? formatRs(v) : v.toLocaleString("en-US")}
                                    </button>
                                );
                            })}
                        </div>
                    )}
                    <RsInput
                        label={quickChips ? "Other amount" : `Monthly ${t.charge}`}
                        value={quickChips && feeChip !== null && draft.fee === String(feeChip) ? "" : draft.fee}
                        onChange={(v) => {
                            setFeeChip(null);
                            set({ fee: v });
                        }}
                        placeholder={quickChips ? "Other amount" : undefined}
                    />
                </fieldset>
            )}

            {t.fields.map((f) =>
                f.key === "addons" ? (
                    <Addons key={f.key} f={f} value={draft.addons} onChange={(addons) => set({ addons })} />
                ) : (
                    <TypeField key={f.key} f={f} value={draft.details[f.key]} onChange={(v) => setDetail(f.key, v)} />
                ),
            )}

            {(t.billing === "period" || t.billing === "advance") && (
                <label className="flex flex-col gap-1.5">
                    <Label hint="leave empty to bill now">Paid until</Label>
                    <input type="date" value={draft.paidUntil} onChange={(e) => set({ paidUntil: e.target.value })} className={`${fieldCls} tabular-nums`} />
                </label>
            )}

            <div className={`grid gap-6 sm:gap-3 ${firstCharge && t.firstCharge ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1"}`}>
                {firstCharge && t.firstCharge && (
                    <label className="flex flex-col gap-1.5">
                        <Label hint="first bill">{t.firstCharge}</Label>
                        <RsInput label={t.firstCharge} value={draft.firstCharge} onChange={(v) => set({ firstCharge: v })} placeholder="0" />
                    </label>
                )}
                <label className="flex flex-col gap-1.5">
                    <Label hint={firstCharge && t.firstCharge ? "optional" : `optional · off every ${t.charge}`}>Monthly discount</Label>
                    <RsInput label="Monthly discount" value={draft.discount} onChange={(v) => set({ discount: v })} placeholder="0" />
                </label>
            </div>

            {t.vacations && (draft.vacationFull || (readVacations(settings).breaks.length > 0 && readVacations(settings).charge !== "full")) && (
                <button
                    type="button"
                    role="switch"
                    aria-checked={draft.vacationFull}
                    onClick={() => set({ vacationFull: !draft.vacationFull })}
                    className="press -my-1 flex items-center justify-between gap-4 rounded-[18px] bg-mist px-4 py-3 text-left cursor-pointer"
                >
                    <span>
                        <span className="block text-[15px] font-semibold">Charge full fee in vacations</span>
                        <span className="block text-[13px] text-muted">For example, a {t.key === "school_van" ? "child who still uses the van for summer camp" : "student who keeps coming in the break"}.</span>
                    </span>
                    <span className={`relative shrink-0 w-12 h-7 rounded-full transition-colors duration-250 ease-ios ${draft.vacationFull ? "bg-paid" : "bg-[#D6D6D2]"}`}>
                        <span className={`absolute top-1 left-1 size-5 rounded-full bg-white shadow transition-transform duration-250 ease-ios ${draft.vacationFull ? "translate-x-5" : ""}`} />
                    </span>
                </button>
            )}

            <label className="flex flex-col gap-1.5">
                <Label hint="optional">Note</Label>
                <input value={draft.note} onChange={(e) => set({ note: e.target.value })} placeholder="Anything to remember" autoComplete="off" className={fieldCls} />
            </label>
        </>
    );
}
