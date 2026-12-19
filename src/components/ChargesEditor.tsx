"use client";

import { useState } from "react";
import { Plus, X } from "lucide-react";
import { formatRs, type Extra } from "@/lib/bills";
import Busy from "@/components/Busy";

const presets = ["Late fee", "Installation", "Admission fee", "Books", "Exam fee"];

/**
 * One-time charges on a bill (late fee, installation…): each one is added to the total and shown
 * as its own line to the customer. Taking one off lowers the total again.
 */
export default function ChargesEditor({ extras, onChange }: { extras: Extra[]; onChange: (extras: Extra[]) => Promise<boolean> }) {
    const [open, setOpen] = useState(false);
    const [label, setLabel] = useState("");
    const [amount, setAmount] = useState("");
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);

    async function save(next: Extra[]) {
        setBusy(true);
        setError("");
        try {
            const ok = await onChange(next);
            if (!ok) setError("Couldn't save. Try again.");
            return ok;
        } finally {
            setBusy(false);
        }
    }

    async function add(e: React.FormEvent) {
        e.preventDefault();
        if (busy) return;
        const n = Number(amount);
        if (!label.trim()) return setError("Name the charge, like Late fee.");
        if (!Number.isInteger(n) || n <= 0 || n > 1_000_000) return setError("Enter the amount in whole rupees.");
        if (await save([...extras, { label: label.trim().slice(0, 40), amount: n }])) {
            setLabel("");
            setAmount("");
            setOpen(false);
        }
    }

    return (
        <div className="mt-4 rounded-[26px] border border-line p-4">
            <div className="flex items-center justify-between gap-3">
                <p className="text-[13px] font-semibold text-muted">One-time charges</p>
                {!open && (
                    <button
                        type="button"
                        onClick={() => setOpen(true)}
                        className="press h-9 pl-3 pr-3.5 rounded-full bg-mist text-[14px] font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                        <Plus size={16} strokeWidth={2.2} /> Add charge
                    </button>
                )}
            </div>

            {extras.length > 0 && (
                <ul className="mt-2">
                    {extras.map((x, i) => (
                        <li key={`${x.label}-${i}`} className="flex items-center gap-2 h-10 text-[15px]">
                            <span className="flex-1 min-w-0 truncate">{x.label}</span>
                            <span className="font-semibold tabular-nums">{formatRs(x.amount)}</span>
                            <button
                                type="button"
                                disabled={busy}
                                aria-label={`Remove ${x.label}`}
                                onClick={() => save(extras.filter((_, j) => j !== i))}
                                className="press size-8 rounded-full flex items-center justify-center text-muted cursor-pointer disabled:cursor-default"
                            >
                                <X size={16} strokeWidth={2} />
                            </button>
                        </li>
                    ))}
                </ul>
            )}
            {!extras.length && !open && <p className="mt-1 text-[14px] text-muted">Add a late fee, installation or admission fee to this bill.</p>}

            {open && (
                <form onSubmit={add} noValidate className="in mt-3 flex flex-col gap-2.5" style={{ animationDuration: ".35s" }}>
                    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Common charges">
                        {presets.map((p) => (
                            <button
                                key={p}
                                type="button"
                                aria-pressed={label === p}
                                onClick={() => setLabel(p)}
                                className={`press h-9 px-3.5 rounded-full text-[13px] font-semibold cursor-pointer transition-colors duration-300 ease-ios ${label === p ? "bg-ink text-white" : "bg-mist text-ink"}`}
                            >
                                {p}
                            </button>
                        ))}
                    </div>
                    <div className="grid grid-cols-[minmax(0,1fr)_116px] gap-2">
                        <input
                            value={label}
                            onChange={(e) => setLabel(e.target.value)}
                            placeholder="What for"
                            aria-label="What the charge is for"
                            autoComplete="off"
                            className="h-12 w-full min-w-0 rounded-full bg-mist px-4 text-[15px] outline-none placeholder:text-muted"
                        />
                        <span className="relative block">
                            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-[15px] font-semibold text-muted pointer-events-none">Rs</span>
                            <input
                                inputMode="numeric"
                                value={amount}
                                onChange={(e) => setAmount(e.target.value.replace(/\D/g, "").slice(0, 7))}
                                placeholder="500"
                                aria-label="Amount"
                                className="h-12 w-full rounded-full bg-mist pl-11 pr-4 text-[15px] font-semibold tabular-nums outline-none placeholder:text-muted placeholder:font-normal"
                            />
                        </span>
                    </div>
                    {error && <p className="text-[14px] text-late">{error}</p>}
                    <div className="grid grid-cols-2 gap-2">
                        <button
                            type="button"
                            onClick={() => {
                                setOpen(false);
                                setError("");
                            }}
                            className="press h-11 rounded-full border border-line text-[15px] font-semibold cursor-pointer"
                        >
                            Cancel
                        </button>
                        <button type="submit" disabled={busy} className="press h-11 rounded-full bg-ink text-white text-[15px] font-semibold cursor-pointer disabled:cursor-default">
                            {busy ? <Busy>Adding</Busy> : "Add to bill"}
                        </button>
                    </div>
                </form>
            )}
            {!open && error && <p className="mt-1 text-[14px] text-late">{error}</p>}
        </div>
    );
}
