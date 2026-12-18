"use client";

import { useState } from "react";
import { Plus, X } from "lucide-react";
import { useBusiness, type Business } from "@/lib/business";
import { saveSettings } from "@/lib/settings";
import Section, { field } from "./Section";

/** People who collect money for the business (recovery agents): picked under "Collected by" when collecting. */
export default function CollectingSection({ business, toast }: { business: Business; toast: (m: string) => void }) {
    const { refresh } = useBusiness();
    const collectors = business.settings?.collectors ?? [];
    const [name, setName] = useState("");
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);

    async function save(next: string[], done: string) {
        setBusy(true);
        setError("");
        const err = await saveSettings(business.id, { collectors: next });
        setBusy(false);
        if (err) {
            setError("Couldn't save. Try again.");
            return false;
        }
        await refresh();
        toast(done);
        return true;
    }

    async function add(e: React.FormEvent) {
        e.preventDefault();
        if (busy) return;
        const clean = name.trim().replace(/\s+/g, " ").slice(0, 30);
        if (!clean) return setError("Type a name.");
        if (clean.toLowerCase() === "you" || collectors.some((c) => c.toLowerCase() === clean.toLowerCase())) return setError(`${clean} is already on the list.`);
        if (collectors.length >= 20) return setError("That's the most for now: 20 people.");
        if (await save([...collectors, clean], `${clean} added`)) setName("");
    }

    return (
        <Section id="collecting" title="Who collects" subtitle="People who take money for you, like a recovery agent. You pick them when you collect.">
            {collectors.length > 0 ? (
                <ul className="flex flex-wrap gap-2">
                    {collectors.map((c) => (
                        <li key={c} className="h-10 pl-4 pr-1 rounded-full bg-mist flex items-center gap-1 text-[15px] font-semibold">
                            {c}
                            <button
                                type="button"
                                disabled={busy}
                                aria-label={`Remove ${c}`}
                                onClick={() => save(collectors.filter((x) => x !== c), `${c} removed`)}
                                className="press size-8 rounded-full flex items-center justify-center text-muted cursor-pointer disabled:cursor-default"
                            >
                                <X size={16} strokeWidth={2} />
                            </button>
                        </li>
                    ))}
                </ul>
            ) : (
                <p className="text-[15px] text-muted">Just you for now. Add someone and &ldquo;Collected by&rdquo; shows up when you collect.</p>
            )}

            <form onSubmit={add} noValidate className="mt-4 flex gap-2">
                <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Name, like Imran"
                    aria-label="Collector's name"
                    autoComplete="off"
                    className={`${field} flex-1 min-w-0`}
                />
                <button type="submit" disabled={busy} className="press h-13 shrink-0 pl-4 pr-5 rounded-full bg-ink text-white text-[15px] font-semibold flex items-center gap-1.5 cursor-pointer disabled:cursor-default">
                    <Plus size={17} strokeWidth={2.2} /> Add
                </button>
            </form>
            {error && (
                <p role="alert" className="mt-3 text-sm font-medium text-late">
                    {error}
                </p>
            )}
            <p className="mt-3 text-[13px] text-muted">Removing someone keeps their name on payments they already collected.</p>
        </Section>
    );
}
