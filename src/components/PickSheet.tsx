"use client";
import { useMemo, useState } from "react";
import { ChevronLeft, Search } from "lucide-react";
import CollectForm from "./CollectForm";
import Sheet from "./Sheet";
import PersonRow from "./PersonRow";
import StatusPill from "./StatusPill";
import { addedSince, billBadge, formatRs, monthLabel, type Bill, type Customer } from "@/lib/bills";
import { leftToPay } from "@/lib/payments";
import { useGradual } from "@/lib/useGradual";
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
    onPay?: (bill: Bill, via: string, opts?: { amount?: number; collectedBy?: string | null }) => Promise<void>;
    /** share: tell the page what happened, for a toast */
    onShared?: (result: "copied" | "failed") => void;
};

/** Search + list of customers. Mark paid: pick one, then the method. Share: pick one to share their bill link. */
export default function PickSheet({ mode, items, business, onClose, onPay, onShared }: Props) {
    const [query, setQuery] = useState("");
    const [picked, setPicked] = useState<PickItem | null>(null);

    const visible = useMemo(() => {
        const q = query.trim().toLowerCase();
        const digits = q.replace(/\D/g, "");
        return items.filter(
            ({ customer: c }) => !q || c.name.toLowerCase().includes(q) || (digits.length > 0 && (c.phone ?? "").includes(digits)),
        );
    }, [items, query]);

    const shown = useGradual(visible.length);

    async function share(item: PickItem) {
        const month = monthLabel(item.bill.month, { month: "long" });
        const result = await shareOrCopy({
            title: `Fee bill – ${business.name}`,
            text: `Assalam o Alaikum! ${item.customer.name} ki ${month} ki fee ${addedSince(item.bill) ?? formatRs(leftToPay(item.bill) || item.bill.amount)}. Bill aur payment details:`,
            url: billLink(item.bill.token),
        });
        if (result === "copied" || result === "failed") onShared?.(result);
    }

    const title = mode === "pay" ? "Collect" : "Share a bill";
    const subtitle = mode === "pay" ? "Who paid you?" : "Send a customer their bill link";

    return (
        <Sheet title={title} subtitle={subtitle} onClose={onClose}>
            {(close) =>
                picked ? (
                    <div className="pop">
                        <button onClick={() => setPicked(null)} className="press -ml-1 h-9 pr-3 rounded-full text-[14px] font-semibold text-muted flex items-center gap-1 cursor-pointer">
                            <ChevronLeft size={18} /> Everyone
                        </button>
                        <div className="mt-2 rounded-[26px] border border-line p-5">
                            <div className="flex items-center justify-between gap-3">
                                <span className="text-[17px] font-bold truncate">{picked.customer.name}</span>
                                <StatusPill {...billBadge(picked.bill, business.due_day)} />
                            </div>
                            <p className="mt-0.5 text-[14px] text-muted">{monthLabel(picked.bill.month, { month: "long", year: "numeric" })}</p>
                            <p className="mt-2 text-[36px] leading-none font-bold tracking-[-1.6px] tabular-nums">{formatRs(picked.bill.amount)}</p>
                            {addedSince(picked.bill) && <p className="mt-2 text-[14px] text-muted tabular-nums">{addedSince(picked.bill)}</p>}
                            <div className="mt-5">
                                <CollectForm
                                    bill={picked.bill}
                                    tone="mist"
                                    collectors={business.settings?.collectors ?? []}
                                    onCollect={async ({ amount, via, collectedBy }) => {
                                        await onPay?.(picked.bill, via, { amount, collectedBy });
                                        close();
                                    }}
                                />
                            </div>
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
                                    className="h-12 w-full rounded-full bg-mist pl-11 pr-4 text-base outline-none ring-ink/80 focus:ring-2 placeholder:text-muted"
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
                                {visible.slice(0, shown).map((it, i) => (
                                    <div key={it.bill.id} className="list-row -mx-3 px-3">
                                    <PersonRow
                                        first={i === 0}
                                        name={it.customer.name}
                                        {...billBadge(it.bill, business.due_day)}
                                        sub={addedSince(it.bill) ?? it.customer.note ?? undefined}
                                        amount={formatRs(it.bill.amount)}
                                        onClick={() => (mode === "pay" ? setPicked(it) : share(it))}
                                    />
                                    </div>
                                ))}
                            </div>
                        )}
                    </>
                )
            }
        </Sheet>
    );
}
