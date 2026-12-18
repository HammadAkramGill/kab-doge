"use client";
import { useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import Section, { SaveBar } from "./Section";
import { supabase } from "@/lib/supabase";
import { useBusiness, type Business } from "@/lib/business";
import { monthLabel, monthStart } from "@/lib/bills-format";
import { billLink, fillTemplate, placeholdersFor } from "@/lib/reminder";
import { defaultReminder, typeConfig } from "@/lib/business-types";

export default function ReminderSection({ business, toast }: { business: Business; toast: (m: string) => void }) {
    const { refresh } = useBusiness();
    const DEFAULT_REMINDER = defaultReminder(business.type);
    const PLACEHOLDERS = placeholdersFor(business.type);
    const t = typeConfig(business.type);
    const [saved, setSaved] = useState(() => business.reminder_text?.trim() || DEFAULT_REMINDER);
    const [text, setText] = useState(saved);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [month] = useState(() => monthLabel(monthStart(), { month: "long" }));
    const box = useRef<HTMLTextAreaElement>(null);

    const preview = fillTemplate(text, {
        name: t.namePlaceholder,
        amount: "Rs 3,000",
        month,
        link: billLink("a1b2c3d4e5"),
        business: business.name,
        package: t.planPresets[1]?.name ?? "",
        date: "31 Jan",
    });

    /** Puts the placeholder where the cursor is, or at the end if the box isn't focused. */
    function insert(token: string) {
        const el = box.current;
        const focused = !!el && document.activeElement === el;
        const start = focused ? el.selectionStart : text.length;
        const end = focused ? el.selectionEnd : text.length;
        const next = text.slice(0, start) + token + text.slice(end);
        setText(next);
        requestAnimationFrame(() => {
            el?.focus();
            el?.setSelectionRange(start + token.length, start + token.length);
        });
    }

    async function save(e: React.FormEvent) {
        e.preventDefault();
        if (busy) return;
        setError("");
        if (!text.trim()) return setError("Write a message, or reset to the default.");
        setBusy(true);
        try {
            // the default is stored as null, so a better default later reaches everyone who never changed it
            const value = text.trim() === DEFAULT_REMINDER ? null : text.trim();
            const { error } = await supabase.from("businesses").update({ reminder_text: value }).eq("id", business.id);
            if (error) return setError("Couldn't save. Try again.");
            setSaved(text.trim());
            setText(text.trim());
            await refresh();
            toast("Saved");
        } catch {
            setError("Can't reach the server. Check your internet.");
        } finally {
            setBusy(false);
        }
    }

    return (
        <Section id="reminders" title="Reminder message" subtitle="What customers get on WhatsApp when you remind them.">
            <form onSubmit={save} noValidate>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    <div className="flex flex-col gap-2">
                        <label htmlFor="reminder-text" className="text-sm font-semibold">Message</label>
                        <textarea
                            id="reminder-text"
                            ref={box}
                            value={text}
                            onChange={(e) => setText(e.target.value)}
                            rows={6}
                            className="w-full min-h-[168px] rounded-[18px] bg-mist px-4 py-3 text-[15px] leading-relaxed outline-none ring-ink/80 focus:ring-2 resize-y"
                        />
                        <div className="flex flex-wrap gap-1.5" aria-label="Insert a placeholder">
                            {PLACEHOLDERS.map((p) => (
                                <button
                                    key={p}
                                    type="button"
                                    onClick={() => insert(p)}
                                    className="press h-8 px-3 rounded-full border border-line text-[13px] font-semibold font-mono cursor-pointer"
                                >
                                    {p}
                                </button>
                            ))}
                        </div>
                        {text.trim() !== DEFAULT_REMINDER && (
                            <button
                                type="button"
                                onClick={() => setText(DEFAULT_REMINDER)}
                                className="press self-start mt-1 h-9 -ml-1 px-2 rounded-full text-[14px] font-semibold text-muted flex items-center gap-1.5 cursor-pointer"
                            >
                                <RotateCcw size={15} strokeWidth={2} /> Reset to default
                            </button>
                        )}
                    </div>

                    <div className="flex flex-col gap-2">
                        <span className="text-sm font-semibold">Preview</span>
                        <div className="flex-1 rounded-[22px] bg-[#EFEAE2] p-3.5 flex flex-col justify-end min-h-[168px]">
                            <div className="ml-auto max-w-[92%] rounded-[16px] rounded-tr-[4px] bg-[#D9FDD3] px-3.5 py-2.5 text-[15px] leading-snug whitespace-pre-wrap break-words shadow-[0_1px_0_rgba(0,0,0,.08)]">
                                {preview || <span className="text-muted">Empty message</span>}
                                <span className="block mt-1 text-right text-[11px] text-ink/60">10:24</span>
                            </div>
                        </div>
                    </div>
                </div>

                {error && <p role="alert" className="mt-3 text-sm font-medium text-late">{error}</p>}
                {text !== saved && (
                    <SaveBar
                        busy={busy}
                        onCancel={() => {
                            setText(saved);
                            setError("");
                        }}
                    />
                )}
            </form>
        </Section>
    );
}
