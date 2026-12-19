"use client";
import { Plus, X } from "lucide-react";
import { MONTH_NAMES, type BusinessSettings, type PlanPreset, type TypeConfig } from "@/lib/business-types";

export const inputCls = "h-12 w-full rounded-[16px] bg-mist px-4 text-base outline-none ring-ink/80 focus:ring-2 placeholder:text-muted";
const chip = (on: boolean) =>
    `press h-10 px-4 rounded-full text-[14px] font-semibold cursor-pointer transition-colors duration-300 ease-ios ${on ? "bg-ink text-white" : "bg-mist text-ink"}`;

/** Whole rupees from a text field: "3,000" → 3000, "" → 0 */
export function rupees(v: string) {
    const n = parseInt(v.replace(/[^\d]/g, ""), 10);
    return Number.isFinite(n) ? n : 0;
}

/** Plan rows the owner can edit before they're saved: name, price, months. */
export function PlanPresetsEditor({ t, plans, onChange }: { t: TypeConfig; plans: PlanPreset[]; onChange: (p: PlanPreset[]) => void }) {
    const set = (i: number, patch: Partial<PlanPreset>) => onChange(plans.map((p, j) => (j === i ? { ...p, ...patch } : p)));
    const isp = t.key === "isp";
    return (
        <div className="flex flex-col gap-2">
            {plans.map((p, i) => (
                <div key={i} className="rounded-[20px] bg-mist p-3 grid grid-cols-[1fr_auto] gap-2">
                    <input aria-label={`${t.plans?.one} name`} value={p.name} onChange={(e) => set(i, { name: e.target.value })} className={`${inputCls} bg-white`} />
                    <button
                        type="button"
                        aria-label={`Remove ${p.name || t.plans?.one}`}
                        onClick={() => onChange(plans.filter((_, j) => j !== i))}
                        className="press size-12 rounded-full bg-white flex items-center justify-center cursor-pointer"
                    >
                        <X size={18} strokeWidth={2} />
                    </button>
                    <div className="col-span-2 grid grid-cols-2 gap-2">
                        <label className="flex items-center gap-2 h-12 rounded-[16px] bg-white px-4">
                            <span className="text-[14px] text-muted">Rs</span>
                            <input
                                aria-label={`${p.name} price`}
                                inputMode="numeric"
                                value={p.price ? p.price.toLocaleString("en-US") : ""}
                                onChange={(e) => set(i, { price: rupees(e.target.value) })}
                                className="w-full bg-transparent outline-none text-base tabular-nums"
                            />
                        </label>
                        {isp ? (
                            <label className="flex items-center gap-2 h-12 rounded-[16px] bg-white px-4">
                                <input
                                    aria-label={`${p.name} speed`}
                                    inputMode="numeric"
                                    value={String(p.meta?.speed_mbps ?? "")}
                                    onChange={(e) => set(i, { meta: { ...p.meta, speed_mbps: rupees(e.target.value) || undefined } })}
                                    className="w-full bg-transparent outline-none text-base tabular-nums"
                                />
                                <span className="text-[14px] text-muted">Mbps</span>
                            </label>
                        ) : (
                            <select
                                aria-label={`${p.name} length`}
                                value={p.period_months}
                                onChange={(e) => set(i, { period_months: +e.target.value })}
                                className="h-12 rounded-[16px] bg-white px-3 text-base outline-none cursor-pointer"
                            >
                                {[1, 2, 3, 6, 12].map((m) => (
                                    <option key={m} value={m}>
                                        {m === 12 ? "1 year" : m === 1 ? "1 month" : `${m} months`}
                                    </option>
                                ))}
                            </select>
                        )}
                    </div>
                </div>
            ))}
            <button
                type="button"
                onClick={() => onChange([...plans, { name: "", price: 0, period_months: 1, meta: {} }])}
                className="press h-11 rounded-full border border-dashed border-line text-[15px] font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
                <Plus size={17} strokeWidth={2} /> Add {t.plans?.one.toLowerCase()}
            </button>
        </div>
    );
}

/** Milk: unit, the usual rate, and when deliveries go out. */
export function MilkSettings({ value, onChange }: { value: BusinessSettings; onChange: (s: BusinessSettings) => void }) {
    const unit = value.unit ?? "litre";
    return (
        <div className="flex flex-col gap-4">
            <div>
                <p className="text-sm font-semibold">Sold by</p>
                <div className="mt-2 flex gap-2">
                    {(["litre", "kg"] as const).map((u) => (
                        <button key={u} type="button" aria-pressed={unit === u} onClick={() => onChange({ ...value, unit: u })} className={chip(unit === u)}>
                            {u === "litre" ? "Litre" : "Kg"}
                        </button>
                    ))}
                </div>
            </div>
            <label className="block">
                <span className="text-sm font-semibold">Rate per {unit === "kg" ? "kg" : "litre"}</span>
                <span className="mt-1.5 flex items-center gap-2 h-12 rounded-[16px] bg-mist px-4">
                    <span className="text-[14px] text-muted">Rs</span>
                    <input
                        inputMode="numeric"
                        value={value.milk_rate ? String(value.milk_rate) : ""}
                        onChange={(e) => onChange({ ...value, milk_rate: rupees(e.target.value) })}
                        className="w-full bg-transparent outline-none text-base tabular-nums"
                    />
                </span>
            </label>
            <div>
                <p className="text-sm font-semibold">Deliveries</p>
                <div className="mt-2 flex gap-2">
                    {(["morning", "evening", "both"] as const).map((d) => (
                        <button key={d} type="button" aria-pressed={(value.delivery ?? "morning") === d} onClick={() => onChange({ ...value, delivery: d })} className={chip((value.delivery ?? "morning") === d)}>
                            {d[0].toUpperCase() + d.slice(1)}
                        </button>
                    ))}
                </div>
            </div>
        </div>
    );
}

/** School van: months with no or half fee. */
export function VacationSettings({ value, onChange }: { value: BusinessSettings; onChange: (s: BusinessSettings) => void }) {
    const v = value.vacations ?? { months: [6, 7], mode: "none" as const };
    const toggle = (m: number) => onChange({ ...value, vacations: { ...v, months: v.months.includes(m) ? v.months.filter((x) => x !== m) : [...v.months, m].sort((a, b) => a - b) } });
    return (
        <div className="flex flex-col gap-4">
            <div>
                <p className="text-sm font-semibold">Vacation months</p>
                <div className="mt-2 grid grid-cols-4 gap-2">
                    {MONTH_NAMES.map((name, i) => (
                        <button key={name} type="button" aria-pressed={v.months.includes(i + 1)} aria-label={name} onClick={() => toggle(i + 1)} className={`${chip(v.months.includes(i + 1))} px-0`}>
                            {name.slice(0, 3)}
                        </button>
                    ))}
                </div>
            </div>
            <div>
                <p className="text-sm font-semibold">In vacation months</p>
                <div className="mt-2 flex gap-2">
                    {(["none", "half"] as const).map((m) => (
                        <button key={m} type="button" aria-pressed={v.mode === m} onClick={() => onChange({ ...value, vacations: { ...v, mode: m } })} className={chip(v.mode === m)}>
                            {m === "none" ? "No fee" : "Half fee"}
                        </button>
                    ))}
                </div>
            </div>
        </div>
    );
}

/** Tuition: an optional admission fee added to a new student's first bill. */
export function AdmissionSettings({ value, onChange }: { value: BusinessSettings; onChange: (s: BusinessSettings) => void }) {
    return (
        <label className="block">
            <span className="text-sm font-semibold">
                Admission fee <span className="font-normal text-muted">· optional</span>
            </span>
            <span className="mt-1.5 flex items-center gap-2 h-12 rounded-[16px] bg-mist px-4">
                <span className="text-[14px] text-muted">Rs</span>
                <input
                    inputMode="numeric"
                    placeholder="0"
                    value={value.admission_fee ? String(value.admission_fee) : ""}
                    onChange={(e) => onChange({ ...value, admission_fee: rupees(e.target.value) || undefined })}
                    className="w-full bg-transparent outline-none text-base tabular-nums placeholder:text-muted"
                />
            </span>
            <span className="mt-1.5 block text-[13px] text-muted">Added to a new student&apos;s first bill. You can change it for each student.</span>
        </label>
    );
}

/** The defaults a new business of this type starts with. */
export function defaultSettings(t: TypeConfig): BusinessSettings {
    if (t.key === "milk") return { unit: "litre", milk_rate: 220, delivery: "morning" };
    if (t.key === "school_van") return { vacations: { months: [6, 7], mode: "none" } };
    if (t.key === "gym") return { grace_days: 3 };
    if (t.key === "isp") return { grace_days: 3, billing_cycle: "fixed", billing_day: 1 };
    return {};
}
