"use client";
import { useState } from "react";
import { formatRs, khataRunning, payMethods, type Bill } from "@/lib/bills";
import { leftToPay } from "@/lib/payments";
import Busy from "@/components/Busy";

export type CollectInput = { amount: number; via: string; collectedBy: string | null };

/**
 * Collect: the amount (what's left, unless they paid a part or extra), how, and who took it.
 * One tap on the button still collects everything that's left in cash.
 */
export default function CollectForm({
    bill,
    collectors = [],
    onCollect,
    tone = "white",
}: {
    bill: Pick<Bill, "status" | "month" | "amount" | "paid_amount" | "breakdown">;
    /** businesses.settings.collectors: the chip row shows only when there are some */
    collectors?: string[];
    onCollect: (input: CollectInput) => Promise<void>;
    /** chip background: white on grey cards, grey on white */
    tone?: "white" | "mist";
}) {
    const left = leftToPay(bill);
    const [text, setText] = useState(String(left));
    const [via, setVia] = useState("cash");
    const [by, setBy] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const amount = Number(text);
    const valid = Number.isInteger(amount) && amount > 0 && amount <= 10_000_000;
    const chipOff = tone === "white" ? "bg-white text-ink" : "bg-mist text-ink";
    const chip = (on: boolean) => `press h-10 px-3 rounded-full text-[13px] font-semibold cursor-pointer transition-colors duration-250 ease-ios ${on ? "bg-ink text-white" : chipOff}`;

    async function submit(e: React.FormEvent) {
        e.preventDefault();
        if (!valid || busy) return;
        setBusy(true);
        try {
            await onCollect({ amount, via, collectedBy: by });
        } finally {
            setBusy(false);
        }
    }

    return (
        <form onSubmit={submit} className="flex flex-col gap-2.5">
            <label className="relative block">
                <span className="sr-only">Amount</span>
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-base font-semibold text-muted pointer-events-none">Rs</span>
                <input
                    inputMode="numeric"
                    value={text}
                    onChange={(e) => setText(e.target.value.replace(/\D/g, "").slice(0, 8))}
                    className={`h-12 w-full rounded-full ${tone === "white" ? "bg-white" : "bg-mist"} pl-11 pr-24 text-[17px] font-semibold tabular-nums outline-none focus:ring-2 ring-ink/80`}
                />
                {amount !== left && (
                    <button
                        type="button"
                        onClick={() => setText(String(left))}
                        className="press absolute right-1.5 top-1/2 -translate-y-1/2 h-9 px-3 rounded-full bg-ink/5 text-[13px] font-semibold cursor-pointer"
                    >
                        All {formatRs(left)}
                    </button>
                )}
            </label>
            {valid && amount < left && <p className="-mt-1 text-[13px] font-medium text-due tabular-nums">Part payment · {formatRs(left - amount)} still left</p>}
            {valid && amount > left && <p className="-mt-1 text-[13px] font-medium text-paid tabular-nums">{formatRs(amount - left)} {khataRunning(bill) ? "extra, for their next deliveries" : "goes to their advance for next bills"}</p>}

            <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="Paid with">
                {payMethods.map((m) => (
                    <button key={m.value} type="button" aria-pressed={via === m.value} onClick={() => setVia(m.value)} className={chip(via === m.value)}>
                        {m.label}
                    </button>
                ))}
            </div>

            {collectors.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Collected by">
                    <span className="text-[13px] font-semibold text-muted mr-1">Collected by</span>
                    {[null, ...collectors].map((name) => (
                        <button key={name ?? "you"} type="button" aria-pressed={by === name} onClick={() => setBy(name)} className={chip(by === name)}>
                            {name ?? "You"}
                        </button>
                    ))}
                </div>
            )}

            <button type="submit" disabled={!valid || busy} className="press h-13 w-full rounded-full bg-ink text-white text-base font-semibold tabular-nums cursor-pointer disabled:cursor-default disabled:opacity-60">
                {busy ? <Busy>Collecting</Busy> : valid ? `Collect ${formatRs(amount)}` : "Collect"}
            </button>
        </form>
    );
}
