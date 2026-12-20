"use client";
import { useState } from "react";
import Section, { SaveBar, field } from "./Section";
import { supabase } from "@/lib/supabase";
import { useBusiness, type Business } from "@/lib/business";
import { businessTypes, typeConfig } from "@/lib/business-types";
import { pickSettings } from "@/lib/settings";
import BillingQuestions, { BILLING_KEYS, dueDayFor } from "@/components/BillingQuestions";
import { formatPhone, normalizePhone } from "@/lib/phone";

function initial(b: Business) {
    // the billing answers live in settings: cycle, billing day, grace days
    return { name: b.name, type: b.type ?? "", whatsapp: formatPhone(b.whatsapp), dueDay: b.due_day, billing: pickSettings(b.settings, BILLING_KEYS) };
}

export default function BusinessSection({ business, toast }: { business: Business; toast: (m: string) => void }) {
    const { refresh } = useBusiness();
    const [saved, setSaved] = useState(() => initial(business));
    const [form, setForm] = useState(saved);
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);
    const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));

    const t = typeConfig(form.type || "other");
    const dirty =
        form.name !== saved.name || form.type !== saved.type || form.whatsapp !== saved.whatsapp || form.dueDay !== saved.dueDay || JSON.stringify(form.billing) !== JSON.stringify(saved.billing);

    async function save(e: React.FormEvent) {
        e.preventDefault();
        if (busy) return;
        setError("");
        if (!form.name.trim()) return setError("Add your business name.");
        if (!form.type) return setError("Pick what kind of business it is.");
        const phone = normalizePhone(form.whatsapp);
        if (!phone) return setError("Enter a mobile number like 0300 1234567.");

        setBusy(true);
        try {
            const { error } = await supabase
                .from("businesses")
                .update({
                    name: form.name.trim(),
                    type: form.type,
                    whatsapp: phone,
                    due_day: dueDayFor(t, form.dueDay, form.billing),
                    settings: { ...(business.settings ?? {}), ...form.billing },
                })
                .eq("id", business.id);
            if (error) return setError("Couldn't save. Try again.");
            const next = { ...form, name: form.name.trim(), whatsapp: formatPhone(phone), dueDay: dueDayFor(t, form.dueDay, form.billing) };
            setSaved(next);
            setForm(next);
            await refresh();
            toast("Saved");
        } catch {
            setError("Can't reach the server. Check your internet.");
        } finally {
            setBusy(false);
        }
    }

    return (
        <Section id="business" title="Business" subtitle="Shown on every bill and reminder.">
            <form onSubmit={save} noValidate className="flex flex-col gap-5">
                <label className="flex flex-col gap-1.5">
                    <span className="text-sm font-semibold">Business name</span>
                    <input value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="Ali Tuition Academy" autoComplete="organization" className={field} />
                </label>

                <fieldset>
                    <legend className="text-sm font-semibold mb-2">Type</legend>
                    <div className="flex flex-wrap gap-2">
                        {businessTypes.map((t) => {
                            const on = form.type === t.value;
                            return (
                                <button
                                    key={t.value}
                                    type="button"
                                    aria-pressed={on}
                                    onClick={() => set("type", t.value)}
                                    className={`press h-11 px-4 rounded-full text-[15px] font-semibold cursor-pointer transition-colors duration-200 ease-ios ${on ? "bg-ink text-white" : "bg-mist text-ink"}`}
                                >
                                    {t.label}
                                </button>
                            );
                        })}
                    </div>
                </fieldset>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    <label className="flex flex-col gap-1.5">
                        <span className="text-sm font-semibold">WhatsApp number</span>
                        <input
                            type="tel"
                            inputMode="tel"
                            autoComplete="tel"
                            value={form.whatsapp}
                            onChange={(e) => set("whatsapp", e.target.value)}
                            placeholder="03xx xxxxxxx"
                            className={`${field} tabular-nums`}
                        />
                    </label>

                    {form.type && (
                        <BillingQuestions size="settings" t={t} dueDay={form.dueDay} settings={form.billing} onChange={(d, st) => setForm((f) => ({ ...f, dueDay: d, billing: pickSettings(st, BILLING_KEYS) }))} />
                    )}
                </div>

                {error && <p role="alert" className="-mt-1 text-sm font-medium text-late">{error}</p>}
                {dirty && (
                    <SaveBar
                        busy={busy}
                        onCancel={() => {
                            setForm(saved);
                            setError("");
                        }}
                    />
                )}
            </form>
        </Section>
    );
}
