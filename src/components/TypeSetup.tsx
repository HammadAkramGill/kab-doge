"use client";
import { Plus, X } from "lucide-react";
import { defaultVacations, readVacations, type BusinessSettings, type PlanPreset, type TypeConfig, type Vacation } from "@/lib/business-types";

export const inputCls = "h-12 w-full rounded-[16px] bg-mist px-4 text-base outline-none ring-ink/80 focus:ring-2 placeholder:text-muted";
const chip = (on: boolean) =>
    `press h-10 px-4 rounded-full text-[14px] font-semibold cursor-pointer transition-colors duration-250 ease-ios ${on ? "bg-ink text-white" : "bg-mist text-ink"}`;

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

const fmtDay = (iso: string) => new Date(iso + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short" });
const daysBetween = (a: string, b: string) => Math.round((new Date(b + "T00:00:00").getTime() - new Date(a + "T00:00:00").getTime()) / 86400000) + 1;

/** What's wrong with the breaks, if anything (checked before saving). */
export function vacationError(s: BusinessSettings) {
    if (!Array.isArray(s.vacations)) return null;
    for (const v of s.vacations) {
        if (!v.name.trim()) return "Give each break a name, like Summer vacation.";
        if (!v.start || !v.end) return `Pick the first and last day of ${v.name.trim()}.`;
        if (v.end < v.start) return `${v.name.trim()} should end after it starts.`;
    }
    return null;
}

const CHARGES = [
    { value: "none", label: "No fee", note: "Only school days in the month are charged." },
    { value: "half", label: "Half fee", note: "Vacation days count at half." },
    { value: "full", label: "Full fee", note: "Vacations don't change the bill." },
] as const;

/** Tuition and vans: school breaks with exact dates, and how vacation days are charged. */
export function VacationSettings({ value, onChange }: { value: BusinessSettings; onChange: (s: BusinessSettings) => void }) {
    const { charge } = readVacations(value);
    // the raw list, so a break still being filled in (no dates yet) stays on screen
    const breaks = Array.isArray(value.vacations) ? value.vacations : readVacations(value).breaks;
    // the editor always writes the new shape (an old { months } setting is converted on the first change)
    const setBreaks = (next: Vacation[]) => onChange({ ...value, vacations: next, vacation_charge: charge });
    const set = (i: number, patch: Partial<Vacation>) => setBreaks(breaks.map((v, j) => (j === i ? { ...v, ...patch } : v)));
    const dateCls = `${inputCls} bg-white tabular-nums`;
    return (
        <div className="flex flex-col gap-5">
            <div className="flex flex-col gap-2">
                <p className="text-sm font-semibold">Breaks</p>
                {breaks.length === 0 && <p className="text-[14px] text-muted">No breaks yet. Add summer or winter vacations so their days are charged the way you choose below.</p>}
                {breaks.map((v, i) => {
                    const ok = v.start && v.end && v.end >= v.start;
                    return (
                        <div key={i} className="rounded-[20px] bg-mist p-3 flex flex-col gap-2">
                            <div className="grid grid-cols-[1fr_auto] gap-2">
                                <input aria-label="Break name" placeholder="Summer vacation" value={v.name} onChange={(e) => set(i, { name: e.target.value })} className={`${inputCls} bg-white`} />
                                <button
                                    type="button"
                                    aria-label={`Remove ${v.name || "break"}`}
                                    onClick={() => setBreaks(breaks.filter((_, j) => j !== i))}
                                    className="press size-12 rounded-full bg-white flex items-center justify-center cursor-pointer"
                                >
                                    <X size={18} strokeWidth={2} />
                                </button>
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                                <label className="flex flex-col gap-1">
                                    <span className="px-1 text-[12px] font-semibold text-muted">From</span>
                                    <input type="date" value={v.start} onChange={(e) => set(i, { start: e.target.value })} className={dateCls} />
                                </label>
                                <label className="flex flex-col gap-1">
                                    <span className="px-1 text-[12px] font-semibold text-muted">To</span>
                                    <input type="date" value={v.end} min={v.start || undefined} onChange={(e) => set(i, { end: e.target.value })} className={dateCls} />
                                </label>
                            </div>
                            {ok && (
                                <p className="px-1 text-[13px] text-muted tabular-nums">
                                    {fmtDay(v.start)} – {fmtDay(v.end)} · {daysBetween(v.start, v.end)} days
                                </p>
                            )}
                        </div>
                    );
                })}
                <button
                    type="button"
                    onClick={() => setBreaks([...breaks, { name: breaks.length ? "" : "Summer vacation", start: "", end: "" }])}
                    className="press h-12 rounded-[16px] border border-dashed border-line text-[15px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                    <Plus size={17} strokeWidth={2} /> Add a break
                </button>
            </div>
            <fieldset>
                <legend className="text-sm font-semibold">How vacation days are charged</legend>
                <div className="mt-2 grid grid-cols-3 gap-2">
                    {CHARGES.map((c) => (
                        <button
                            key={c.value}
                            type="button"
                            aria-pressed={charge === c.value}
                            onClick={() => onChange({ ...value, vacations: breaks, vacation_charge: c.value })}
                            className={`${chip(charge === c.value)} px-2`}
                        >
                            {c.label}
                        </button>
                    ))}
                </div>
                <p className="mt-2 text-[13px] text-muted">{CHARGES.find((c) => c.value === charge)?.note} A month that&apos;s all vacation with no fee gets no bill.</p>
            </fieldset>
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
    if (t.vacations) return defaultVacations(t);
    if (t.key === "gym") return { grace_days: 3 };
    if (t.key === "isp") return { grace_days: 3, billing_cycle: "fixed", billing_day: 1 };
    return {};
}
