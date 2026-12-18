"use client";
import { useMemo, useState } from "react";
import { ChevronLeft, Search } from "lucide-react";
import Sheet from "./Sheet";
import PersonRow from "./PersonRow";
import { billStatus, formatRs, monthLabel, payMethods, type Bill, type Customer } from "@/lib/bills";
import { kindStyle, pill } from "@/lib/status";
import { billLink } from "@/lib/reminder";
import { shareOrCopy } from "@/lib/share";
import type { Business } from "@/lib/business";

export type PickItem = { bill: Bill; customer: Customer };

type Props = {
    mode: "pay" | "share";
    items: PickItem[];
    business: Business;
    onClose: () => void;
    /** pay: mark the bill paid (the page shows the toast with Undo) */
    onPay?: (bill: Bill, via: string) => Promise<void>;
    /** share: tell the page what happened, for a toast */
    onShared?: (result: "copied" | "failed") => void;
};

/** Search + list of customers. Mark paid: pick one, then the method. Share: pick one to share their bill link. */
export default function PickSheet({ mode, items, business, onClose, onPay, onShared }: Props) {
    const [query, setQuery] = useState("");
    const [picked, setPicked] = useState<PickItem | null>(null);
    const [via, setVia] = useState("cash");
    const [busy, setBusy] = useState(false);

    const visible = useMemo(() => {
        const q = query.trim().toLowerCase();
        const digits = q.replace(/\D/g, "");
        return items.filter(
            ({ customer: c }) => !q || c.name.toLowerCase().includes(q) || (digits.length > 0 && (c.phone ?? "").includes(digits)),
        );
    }, [items, query]);

    async function share(item: PickItem) {
        const month = monthLabel(item.bill.month, { month: "long" });
        const result = await shareOrCopy({
            title: `Fee bill – ${business.name}`,
            text: `Assalam o Alaikum! ${item.customer.name} ki ${month} ki fee ${formatRs(item.bill.amount)}. Bill aur payment details:`,
            url: billLink(item.bill.token),
        });
        if (result === "copied" || result === "failed") onShared?.(result);
    }

    const title = mode === "pay" ? "Mark paid" : "Share a bill";
    const subtitle = mode === "pay" ? "Who paid you?" : "Send a customer their bill link";

    return (
        <Sheet title={title} subtitle={subtitle} onClose={onClose}>
            {(close) =>
                picked ? (
                    <div className="in" style={{ animationDuration: ".4s" }}>
                        <button onClick={() => setPicked(null)} className="press -ml-1 h-9 pr-3 rounded-full text-[14px] font-semibold text-muted flex items-center gap-1 cursor-pointer">
                            <ChevronLeft size={18} /> Everyone
                        </button>
                        <div className="mt-2 rounded-[26px] border border-line p-5">
                            <div className="flex items-center justify-between gap-3">
                                <span className="text-[17px] font-bold truncate">{picked.customer.name}</span>
                                {(() => {
                                    const k = kindStyle[billStatus(picked.bill, business.due_day)];
                                    return <span className={`${pill} ${k.bg} ${k.text}`}>{k.label}</span>;
                                })()}
                            </div>
                            <p className="mt-0.5 text-[14px] text-muted">{monthLabel(picked.bill.month, { month: "long", year: "numeric" })}</p>
                            <p className="mt-2 text-[36px] leading-none font-bold tracking-[-1.6px] tabular-nums">{formatRs(picked.bill.amount)}</p>
                            <div className="mt-5 grid grid-cols-4 gap-1.5" role="group" aria-label="Paid with">
                                {payMethods.map((m) => (
                                    <button
                                        key={m.value}
                                        type="button"
                                        aria-pressed={via === m.value}
                                        onClick={() => setVia(m.value)}
                                        className={`press h-10 rounded-full text-[13px] font-semibold cursor-pointer transition-colors duration-300 ease-ios ${via === m.value ? "bg-ink text-white" : "bg-mist text-ink"}`}
                                    >
                                        {m.label}
                                    </button>
                                ))}
                            </div>
                            <button
                                type="button"
                                disabled={busy}
                                onClick={async () => {
                                    setBusy(true);
                                    try {
                                        await onPay?.(picked.bill, via);
                                    } finally {
                                        setBusy(false);
                                    }
                                    close();
                                }}
                                className="press mt-3 h-14 w-full rounded-full bg-ink text-white text-base font-semibold cursor-pointer disabled:cursor-default"
                            >
                                {busy ? "…" : "Mark as paid"}
                            </button>
                        </div>
                    </div>
                ) : (
                    <>
                        {items.length > 5 && (
                            <label className="relative block">
                                <span className="sr-only">Search customers</span>
                                <Search size={18} strokeWidth={1.9} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted pointer-events-none" />
                                <input
                                    type="search"
                                    value={query}
                                    onChange={(e) => setQuery(e.target.value)}
                                    placeholder="Search name or phone"
                                    className="h-12 w-full rounded-full bg-mist pl-11 pr-4 text-base outline-none ring-ink/80 focus:ring-2 placeholder:text-[#A3A3A0]"
                                />
                            </label>
                        )}
                        {items.length === 0 ? (
                            <p className="py-8 text-center text-[15px] text-muted">
                                {mode === "pay" ? "Everyone has paid this month." : "No bills this month yet."}
                            </p>
                        ) : visible.length === 0 ? (
                            <p className="py-8 text-center text-[15px] text-muted">No one matches.</p>
                        ) : (
                            <div className="mt-2">
                                {visible.map((it, i) => (
                                    <PersonRow
                                        key={it.bill.id}
                                        first={i === 0}
                                        name={it.customer.name}
                                        kind={billStatus(it.bill, business.due_day)}
                                        sub={it.customer.note ?? undefined}
                                        amount={formatRs(it.bill.amount)}
                                        onClick={() => (mode === "pay" ? setPicked(it) : share(it))}
                                    />
                                ))}
                            </div>
                        )}
                    </>
                )
            }
        </Sheet>
    );
}
