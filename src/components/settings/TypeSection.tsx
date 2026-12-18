"use client";
import { useState } from "react";
import { ArrowDown, ArrowUp, Minus, Pencil, Plus } from "lucide-react";
import Section, { SaveBar } from "./Section";
import { AdmissionSettings, MilkSettings, PlanPresetsEditor, VacationSettings } from "../TypeSetup";
import { supabase } from "@/lib/supabase";
import { pickSettings, saveSettings } from "@/lib/settings";
import { useBusiness, type Business } from "@/lib/business";
import { typeConfig, type BusinessSettings, type PlanPreset, type TypeConfig } from "@/lib/business-types";
import { periodLabel, usePlans, type Plan } from "@/lib/plans";
import { formatRs } from "@/lib/bills";

/** The section's title and anchor for the Settings side list, or null for types without one. */
export function typeSectionLabel(type: string | null) {
    const t = typeConfig(type);
    if (t.plans) return t.plans.many;
    const labels: Record<string, string> = { milk: "Milk rate", vacations: "Vacations", admission: "Admission fee" };
    return (t.extra && labels[t.extra]) || null;
}

/** Gym plans / ISP packages: edit, add, reorder, switch off. */
function PlansManager({ business, t, toast }: { business: Business; t: TypeConfig; toast: (m: string) => void }) {
    const { plans, error, reload, setPlans } = usePlans();
    const [editing, setEditing] = useState<string | "new" | null>(null);
    const [draft, setDraft] = useState<PlanPreset>({ name: "", price: 0, period_months: 1, meta: {} });
    const [busy, setBusy] = useState(false);
    const [formError, setFormError] = useState("");
    const one = t.plans!.one.toLowerCase();

    function edit(p: Plan | null) {
        setFormError("");
        setEditing(p ? p.id : "new");
        setDraft(p ? { name: p.name, price: p.price, period_months: p.period_months, meta: { ...p.meta } } : { name: "", price: 0, period_months: 1, meta: {} });
    }

    async function save(e: React.FormEvent) {
        e.preventDefault();
        if (busy) return;
        if (!draft.name.trim() || draft.price <= 0) return setFormError(`Give the ${one} a name and a price.`);
        setBusy(true);
        const row = { name: draft.name.trim(), price: draft.price, period_months: draft.period_months, meta: draft.meta ?? {} };
        const { error } =
            editing === "new"
                ? await supabase.from("plans").insert({ ...row, business_id: business.id, sort: (plans?.length ?? 0) })
                : await supabase.from("plans").update(row).eq("id", editing!);
        setBusy(false);
        if (error) return setFormError("Couldn't save. Try again.");
        setEditing(null);
        await reload();
        toast("Saved");
    }

    async function toggle(p: Plan) {
        setPlans((ps) => ps?.map((x) => (x.id === p.id ? { ...x, active: !p.active } : x)) ?? null);
        const { error } = await supabase.from("plans").update({ active: !p.active }).eq("id", p.id);
        if (error) {
            toast("Couldn't save. Try again.");
            reload();
        }
    }

    async function move(i: number, by: -1 | 1) {
        if (!plans) return;
        const next = [...plans];
        const [p] = next.splice(i, 1);
        next.splice(i + by, 0, p);
        setPlans(next.map((x, k) => ({ ...x, sort: k })));
        const results = await Promise.all(next.map((x, k) => (x.sort === k ? null : supabase.from("plans").update({ sort: k }).eq("id", x.id))));
        if (results.some((r) => r?.error)) {
            toast("Couldn't save the order. Try again.");
            reload();
        }
    }

    const form = (
        <form onSubmit={save} className="in rounded-[22px] border border-line p-3" style={{ animationDuration: ".4s" }}>
            <PlanPresetsEditor t={t} plans={[draft]} onChange={(ps) => (ps[0] ? setDraft(ps[0]) : setEditing(null))} />
            {formError && <p role="alert" className="mt-2 text-sm font-medium text-late">{formError}</p>}
            <SaveBar busy={busy} onCancel={() => setEditing(null)} label={editing === "new" ? `Add ${one}` : "Save"} />
        </form>
    );

    if (error) return <p role="alert" className="text-[15px] font-medium text-late">{error}</p>;
    if (!plans) return <div className="pulse h-24 rounded-[22px] bg-mist" aria-hidden />;

    return (
        <div className="flex flex-col gap-2">
            {plans.length === 0 && editing !== "new" && <p className="text-[15px] text-muted">No {t.plans!.many.toLowerCase()} yet.</p>}
            {plans.map((p, i) =>
                editing === p.id ? (
                    <div key={p.id}>{form}</div>
                ) : (
                    <div key={p.id} className={`rounded-[22px] bg-mist p-3 pl-4 flex items-center gap-2 ${p.active ? "" : "opacity-60"}`}>
                        <div className="flex-1 min-w-0">
                            <p className="text-[16px] font-semibold truncate">
                                {p.name}
                                {!p.active && <span className="ml-2 text-[13px] font-semibold text-muted">Off</span>}
                            </p>
                            <p className="text-[14px] text-muted tabular-nums">
                                {formatRs(p.price)} / {periodLabel(p.period_months)}
                            </p>
                        </div>
                        <button type="button" aria-label={`Move ${p.name} up`} disabled={i === 0} onClick={() => move(i, -1)} className="press size-10 rounded-full bg-white flex items-center justify-center cursor-pointer disabled:opacity-30 disabled:cursor-default">
                            <ArrowUp size={16} strokeWidth={2} />
                        </button>
                        <button type="button" aria-label={`Move ${p.name} down`} disabled={i === plans.length - 1} onClick={() => move(i, 1)} className="press size-10 rounded-full bg-white flex items-center justify-center cursor-pointer disabled:opacity-30 disabled:cursor-default">
                            <ArrowDown size={16} strokeWidth={2} />
                        </button>
                        <button type="button" aria-label={`Edit ${p.name}`} onClick={() => edit(p)} className="press size-10 rounded-full bg-white flex items-center justify-center cursor-pointer">
                            <Pencil size={15} strokeWidth={2} />
                        </button>
                        <button
                            type="button"
                            role="switch"
                            aria-checked={p.active}
                            aria-label={`${p.name} can be picked`}
                            onClick={() => toggle(p)}
                            className={`relative h-7 w-12 shrink-0 rounded-full transition-colors duration-300 ease-ios cursor-pointer ${p.active ? "bg-paid" : "bg-[#D6D6D2]"}`}
                        >
                            <span className={`absolute top-1 left-1 size-5 rounded-full bg-white transition-transform duration-300 ease-ios ${p.active ? "translate-x-5" : ""}`} />
                        </button>
                    </div>
                ),
            )}
            {editing === "new" ? (
                form
            ) : (
                <button
                    type="button"
                    onClick={() => edit(null)}
                    className="press h-11 rounded-full border border-dashed border-line text-[15px] font-semibold flex items-center justify-center gap-2 cursor-pointer"
                >
                    <Plus size={17} strokeWidth={2} /> Add {one}
                </button>
            )}
            <p className="text-[13px] text-muted">Switched-off {t.plans!.many.toLowerCase()} stay on existing {t.people.toLowerCase()} but can&apos;t be picked for new ones.</p>
        </div>
    );
}

const TYPE_KEYS = ["unit", "milk_rate", "delivery", "vacations", "admission_fee"] as const;

/** Milk rate, vacations or admission fee: stored in businesses.settings. */
function SettingsEditor({ business, t, toast }: { business: Business; t: TypeConfig; toast: (m: string) => void }) {
    const { refresh } = useBusiness();
    // only this section's keys: collectors and grace days are saved elsewhere
    const saved: BusinessSettings = pickSettings(business.settings, TYPE_KEYS);
    const [value, setValue] = useState<BusinessSettings>(saved);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const changed = JSON.stringify(value) !== JSON.stringify(saved);

    async function save(e: React.FormEvent) {
        e.preventDefault();
        if (busy) return;
        if (t.key === "milk" && !value.milk_rate) return setError("Add your rate.");
        setBusy(true);
        setError("");
        const error = await saveSettings(business.id, pickSettings(value, TYPE_KEYS));
        setBusy(false);
        if (error) return setError("Couldn't save. Try again.");
        await refresh();
        toast("Saved");
    }

    return (
        <form onSubmit={save}>
            {t.extra === "milk" && <MilkSettings value={value} onChange={setValue} />}
            {t.extra === "vacations" && <VacationSettings value={value} onChange={setValue} />}
            {t.extra === "admission" && <AdmissionSettings value={value} onChange={setValue} />}
            {t.extra === "milk" && <p className="mt-3 text-[13px] text-muted">A new rate is used from this month&apos;s bill. Each household can also have its own rate.</p>}
            {error && <p role="alert" className="mt-3 text-sm font-medium text-late">{error}</p>}
            {changed && <SaveBar busy={busy} onCancel={() => setValue(saved)} />}
        </form>
    );
}

/** Gym and ISP: how many days after expiry before someone shows as Suspended. */
function GraceDays({ business, t, toast }: { business: Business; t: TypeConfig; toast: (m: string) => void }) {
    const { refresh } = useBusiness();
    const saved = business.settings?.grace_days ?? 3;
    const [days, setDays] = useState(saved);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");

    async function save(e: React.FormEvent) {
        e.preventDefault();
        if (busy) return;
        setBusy(true);
        setError("");
        const err = await saveSettings(business.id, { grace_days: days });
        setBusy(false);
        if (err) return setError("Couldn't save. Try again.");
        await refresh();
        toast("Saved");
    }

    return (
        <form onSubmit={save} className="mt-6 pt-6 border-t border-line">
            <div className="flex flex-col lg:flex-row lg:items-center gap-3 lg:gap-6">
                <div className="flex-1">
                    <p id="grace-label" className="text-sm font-semibold">Grace days after expiry</p>
                    <p className="mt-0.5 text-[13px] text-muted">
                        {days === 0 ? "Suspended as soon as it expires" : `Shown as Expired for ${days} ${days === 1 ? "day" : "days"}, then Suspended`}. Only inside Kab Doge: your {t.key === "isp" ? "router" : "gym"} isn&apos;t touched.
                    </p>
                </div>
                <div className="h-13 lg:w-[220px] rounded-[16px] bg-mist px-1.5 flex items-center justify-between" role="group" aria-labelledby="grace-label">
                    <button type="button" aria-label="Fewer days" disabled={days <= 0} onClick={() => setDays((d) => Math.max(0, d - 1))} className="press size-10 rounded-full bg-white flex items-center justify-center cursor-pointer disabled:opacity-35 disabled:cursor-default">
                        <Minus size={18} strokeWidth={2} />
                    </button>
                    <span className="text-base font-semibold tabular-nums" aria-live="polite">
                        {days} <span className="font-normal text-muted">{days === 1 ? "day" : "days"}</span>
                    </span>
                    <button type="button" aria-label="More days" disabled={days >= 30} onClick={() => setDays((d) => Math.min(30, d + 1))} className="press size-10 rounded-full bg-white flex items-center justify-center cursor-pointer disabled:opacity-35 disabled:cursor-default">
                        <Plus size={18} strokeWidth={2} />
                    </button>
                </div>
            </div>
            {error && <p role="alert" className="mt-3 text-sm font-medium text-late">{error}</p>}
            {days !== saved && <SaveBar busy={busy} onCancel={() => setDays(saved)} />}
        </form>
    );
}

export default function TypeSection({ business, toast }: { business: Business; toast: (m: string) => void }) {
    const t = typeConfig(business.type);
    const title = typeSectionLabel(business.type);
    if (!title) return null;
    const subtitle = t.plans
        ? `What ${t.people.toLowerCase()} pay for. Picked when you add a ${t.person.toLowerCase()}.`
        : t.extra === "milk"
          ? "Used for every household's monthly hisaab."
          : t.extra === "vacations"
            ? "Months with no fee, or half the fee."
            : "For new students.";
    return (
        <Section id="type" title={title} subtitle={subtitle}>
            {t.plans ? <PlansManager business={business} t={t} toast={toast} /> : <SettingsEditor business={business} t={t} toast={toast} />}
            {(t.billing === "period" || t.billing === "advance") && <GraceDays business={business} t={t} toast={toast} />}
        </Section>
    );
}
