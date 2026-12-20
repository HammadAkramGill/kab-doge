"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import Section, { SaveBar } from "./Section";
import { supabase } from "@/lib/supabase";
import { useBusiness, type Business } from "@/lib/business";
import { monthStart, type Bill, type Customer } from "@/lib/bills";
import { saveSettings } from "@/lib/settings";
import { typeConfig } from "@/lib/business-types";
import { defaultTemplate, fill, messageVars, placeholdersFor, purposeLabel, purposesFor, templateFor, type Lang, type Purpose } from "@/lib/templates";

type Texts = Partial<Record<Purpose, string>>;

/** Settings › Messages: the WhatsApp wording for each purpose, with a live preview. */
export default function MessagesSection({ business, toast }: { business: Business; toast: (m: string) => void }) {
    const { refresh } = useBusiness();
    const t = typeConfig(business.type);
    const purposes = purposesFor(business.type);
    const placeholders = placeholdersFor(business.type);
    const [saved, setSaved] = useState<{ texts: Texts; lang: Lang }>(() => ({
        texts: Object.fromEntries(purposes.map((p) => [p, templateFor(business, p)])) as Texts,
        lang: business.settings?.template_lang ?? "ur",
    }));
    const [texts, setTexts] = useState<Texts>(saved.texts);
    const [lang, setLang] = useState<Lang>(saved.lang);
    const [purpose, setPurpose] = useState<Purpose>("due");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [sample, setSample] = useState<{ customer: Customer; bill: Bill | null } | null>(null);
    const box = useRef<HTMLTextAreaElement>(null);
    // the sample runs out in 5 days, so Expiring and Receipt have a date to show
    const [soon] = useState(() => new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10));

    // an old single reminder moves to Due once, then reminder_text is no longer used
    const migrated = useRef(false);
    useEffect(() => {
        const old = business.reminder_text?.trim();
        if (migrated.current || !old) return;
        migrated.current = true;
        (async () => {
            const templates = { ...(business.settings?.templates ?? {}) };
            if (!templates.due) templates.due = old;
            if (await saveSettings(business.id, { templates })) return;
            await supabase.from("businesses").update({ reminder_text: null }).eq("id", business.id);
            await refresh();
        })();
    }, [business, refresh]);

    // the preview uses a real customer and their latest bill when there is one
    useEffect(() => {
        let live = true;
        (async () => {
            const { data: c } = await supabase.from("customers").select("*").eq("business_id", business.id).eq("active", true).order("created_at", { ascending: false }).limit(1).maybeSingle();
            if (!c || !live) return;
            const { data: b } = await supabase.from("bills").select("*").eq("customer_id", c.id).order("month", { ascending: false }).limit(1).maybeSingle();
            if (live) setSample({ customer: c as Customer, bill: (b as Bill | null) ?? null });
        })();
        return () => {
            live = false;
        };
    }, [business.id]);

    const text = texts[purpose] ?? "";
    const def = defaultTemplate(business.type, purpose, lang);
    const preview = useMemo(() => {
        const plans = t.billing === "period" || t.billing === "advance";
        const customer = sample?.customer ?? ({ name: t.namePlaceholder, monthly_fee: 3000, details: { grade: "Class 7", route: "Model Town", connection_id: "usman.g11" }, daily_qty: 2, paid_until: plans ? soon : null } as unknown as Customer);
        const bill = sample?.bill ?? ({ amount: 3000, month: monthStart(), token: "a1b2c3d4e5", status: "pending", breakdown: t.plans ? { plan: t.planPresets[1]?.name ?? t.planPresets[0]?.name } : null, period_end: plans ? soon : null } as unknown as Bill);
        const vars = messageVars(business, customer, purpose === "welcome" && !sample?.bill ? null : bill, { paid: purpose === "receipt" ? bill.amount : undefined, planName: t.planPresets[0]?.name });
        return fill(text, vars);
    }, [sample, text, purpose, business, t, soon]);

    function insert(token: string) {
        const el = box.current;
        const focused = !!el && document.activeElement === el;
        const start = focused ? el.selectionStart : text.length;
        const end = focused ? el.selectionEnd : text.length;
        setTexts((x) => ({ ...x, [purpose]: text.slice(0, start) + token + text.slice(end) }));
        requestAnimationFrame(() => {
            el?.focus();
            el?.setSelectionRange(start + token.length, start + token.length);
        });
    }

    /** Defaults switch language; anything the owner wrote stays as it is. */
    function switchLang(next: Lang) {
        if (next === lang) return;
        setTexts((x) => Object.fromEntries(purposes.map((p) => [p, x[p]?.trim() === defaultTemplate(business.type, p, lang) ? defaultTemplate(business.type, p, next) : x[p]])) as Texts);
        setLang(next);
    }

    const dirty = lang !== saved.lang || purposes.some((p) => (texts[p] ?? "") !== (saved.texts[p] ?? ""));

    async function save(e: React.FormEvent) {
        e.preventDefault();
        if (busy) return;
        const empty = purposes.find((p) => !texts[p]?.trim());
        if (empty) {
            setPurpose(empty);
            return setError(`Write the ${purposeLabel[empty].label} message, or reset it to the default.`);
        }
        setBusy(true);
        setError("");
        // only what differs from the default is stored, so better defaults later reach everyone else
        const templates: Texts = {};
        for (const p of purposes) if (texts[p]!.trim() !== defaultTemplate(business.type, p, lang)) templates[p] = texts[p]!.trim();
        const err = await saveSettings(business.id, { templates, template_lang: lang });
        setBusy(false);
        if (err) return setError("Couldn't save. Try again.");
        const clean = Object.fromEntries(purposes.map((p) => [p, texts[p]!.trim()])) as Texts;
        setTexts(clean);
        setSaved({ texts: clean, lang });
        await refresh();
        toast("Saved");
    }

    return (
        <Section id="messages" title="Messages" subtitle="What customers get on WhatsApp. Each message has its own wording.">
            <form onSubmit={save} noValidate>
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="no-scrollbar -mx-5 px-5 lg:mx-0 lg:px-0 flex gap-1.5 overflow-x-auto" role="tablist" aria-label="Message">
                        {purposes.map((p) => {
                            const on = p === purpose;
                            const changed = (texts[p] ?? "").trim() !== defaultTemplate(business.type, p, lang);
                            return (
                                <button
                                    key={p}
                                    type="button"
                                    role="tab"
                                    aria-selected={on}
                                    onClick={() => setPurpose(p)}
                                    className={`press h-10 shrink-0 px-4 rounded-full text-[14px] font-semibold flex items-center gap-1.5 cursor-pointer transition-colors duration-200 ease-ios ${on ? "bg-ink text-white" : "bg-mist text-ink"}`}
                                >
                                    {purposeLabel[p].label}
                                    {changed && <span className={`size-1.5 rounded-full ${on ? "bg-white" : "bg-ink/50"}`} aria-label="changed" />}
                                </button>
                            );
                        })}
                    </div>
                    <div className="h-9 p-0.5 rounded-full bg-mist flex text-[13px] font-semibold" role="group" aria-label="Language of the default messages">
                        {(["ur", "en"] as const).map((l) => (
                            <button
                                key={l}
                                type="button"
                                aria-pressed={lang === l}
                                onClick={() => switchLang(l)}
                                className={`press h-8 px-3 rounded-full cursor-pointer transition-colors duration-200 ease-ios ${lang === l ? "bg-white shadow-[0_1px_2px_rgba(0,0,0,.08)]" : "text-muted"}`}
                            >
                                {l === "ur" ? "Roman Urdu" : "English"}
                            </button>
                        ))}
                    </div>
                </div>
                <p className="mt-3 text-[14px] text-muted">{purposeLabel[purpose].hint}.</p>

                <div className="mt-4 grid grid-cols-1 lg:grid-cols-2 gap-5">
                    <div className="flex flex-col gap-2">
                        <label htmlFor="message-text" className="text-sm font-semibold">
                            Message
                        </label>
                        <textarea
                            id="message-text"
                            ref={box}
                            value={text}
                            onChange={(e) => setTexts((x) => ({ ...x, [purpose]: e.target.value }))}
                            rows={6}
                            className="w-full min-h-[168px] rounded-[18px] bg-mist px-4 py-3 text-[15px] leading-relaxed outline-none ring-ink/80 focus:ring-2 resize-y"
                        />
                        <div className="flex flex-wrap gap-1.5" aria-label="Insert a placeholder">
                            {placeholders.map((p) => (
                                <button key={p} type="button" onClick={() => insert(p)} className="press h-8 px-3 rounded-full border border-line text-[13px] font-semibold font-mono cursor-pointer">
                                    {p}
                                </button>
                            ))}
                        </div>
                        {text.trim() !== def && (
                            <button
                                type="button"
                                onClick={() => setTexts((x) => ({ ...x, [purpose]: def }))}
                                className="press self-start mt-1 h-9 -ml-1 px-2 rounded-full text-[14px] font-semibold text-muted flex items-center gap-1.5 cursor-pointer"
                            >
                                <RotateCcw size={15} strokeWidth={2} /> Reset to default
                            </button>
                        )}
                    </div>

                    <div className="flex flex-col gap-2">
                        <span className="text-sm font-semibold">
                            Preview{sample && <span className="font-normal text-muted"> · for {sample.customer.name}</span>}
                        </span>
                        <div className="flex-1 rounded-[22px] bg-[#EFEAE2] p-3.5 flex flex-col justify-end min-h-[168px]">
                            <div className="ml-auto max-w-[92%] rounded-[16px] rounded-tr-[4px] bg-[#D9FDD3] px-3.5 py-2.5 text-[15px] leading-snug whitespace-pre-wrap break-words shadow-[0_1px_0_rgba(0,0,0,.08)]">
                                {preview || <span className="text-muted">Empty message</span>}
                                <span className="block mt-1 text-right text-[11px] text-ink/60">10:24</span>
                            </div>
                        </div>
                    </div>
                </div>

                {error && (
                    <p role="alert" className="mt-3 text-sm font-medium text-late">
                        {error}
                    </p>
                )}
                {dirty && (
                    <SaveBar
                        busy={busy}
                        onCancel={() => {
                            setTexts(saved.texts);
                            setLang(saved.lang);
                            setError("");
                        }}
                    />
                )}
            </form>
        </Section>
    );
}
