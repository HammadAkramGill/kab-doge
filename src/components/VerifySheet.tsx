"use client";
import { useState } from "react";
import { Check } from "lucide-react";
import Sheet from "./Sheet";
import ClaimCard from "./ClaimCard";
import StatusPill from "./StatusPill";
import { formatRs, initials, monthLabel, type Bill, type Customer } from "@/lib/bills";

export type VerifyItem = { bill: Bill; customer: Customer };

type Props = {
    items: VerifyItem[];
    /** the live bill, so the card follows changes made while the sheet is open */
    billById: (id: string) => Bill | undefined;
    onConfirm: (bill: Bill) => Promise<boolean>;
    onReject: (bill: Bill) => Promise<boolean>;
    onClose: () => void;
    /** the claim to show first */
    start?: number;
};

/** Parents' "I've paid" claims, one at a time: Confirm paid or Not received, then the next. */
export default function VerifySheet({ items: initial, billById, onConfirm, onReject, onClose, start = 0 }: Props) {
    // fixed for the whole run, so answering one doesn't reshuffle the rest
    const [items] = useState(initial);
    const [index, setIndex] = useState(start);
    const [answered, setAnswered] = useState(0);
    const done = index >= items.length;
    const item = done ? null : items[index];
    const bill = item ? (billById(item.bill.id) ?? item.bill) : null;

    async function answer(fn: (b: Bill) => Promise<boolean>, b: Bill) {
        const ok = await fn(b);
        if (ok) {
            setAnswered((n) => n + 1);
            setIndex((i) => i + 1);
        }
        return ok;
    }

    return (
        <Sheet title="Verify payments" subtitle={done ? "Done" : `${index + 1} of ${items.length}`} onClose={onClose}>
            {(close) =>
                done || !item || !bill ? (
                    <div className="py-8 flex flex-col items-center text-center">
                        <span className="size-16 rounded-full bg-mint text-paid flex items-center justify-center">
                            <Check size={30} strokeWidth={2.4} />
                        </span>
                        <p className="mt-4 text-[22px] font-bold tracking-tight">{answered === items.length ? "All checked" : "That's all for now"}</p>
                        <p className="mt-1 text-[15px] text-muted">
                            {answered} {answered === 1 ? "payment" : "payments"} answered
                            {answered < items.length ? `, ${items.length - answered} skipped` : ""}. Customers see it on their bill.
                        </p>
                        <button type="button" onClick={close} className="press mt-6 h-13 px-8 rounded-full bg-ink text-white text-[15px] font-semibold cursor-pointer">
                            Done
                        </button>
                    </div>
                ) : (
                    <div key={bill.id} className="pop">
                        {/* progress */}
                        <div className="flex gap-1" aria-hidden>
                            {items.map((it, i) => (
                                <span key={it.bill.id} className={`h-1 flex-1 rounded-full transition-colors duration-200 ease-ios ${i <= index ? "bg-ink" : "bg-mist"}`} />
                            ))}
                        </div>

                        <div className="mt-5 flex items-center gap-3">
                            <span className="size-12 shrink-0 rounded-full bg-sky flex items-center justify-center text-[14px] font-semibold">{initials(item.customer.name)}</span>
                            <span className="flex-1 min-w-0">
                                <span className="block text-[17px] font-bold truncate">{item.customer.name}</span>
                                <span className="block text-[14px] text-muted">{monthLabel(bill.month, { month: "long", year: "numeric" })} fee</span>
                            </span>
                            <span className="text-right">
                                <span className="block text-[19px] font-bold tabular-nums">{formatRs(bill.amount)}</span>
                                <StatusPill kind="verify" className="mt-0.5" />
                            </span>
                        </div>

                        <div className="mt-4">
                            <ClaimCard bill={bill} customerName={item.customer.name} onConfirm={(b) => answer(onConfirm, b)} onReject={(b) => answer(onReject, b)} />
                        </div>

                        {items.length > 1 && (
                            <button
                                type="button"
                                onClick={() => setIndex((i) => i + 1)}
                                className="press mt-3 mx-auto h-10 px-4 rounded-full text-[14px] font-semibold text-muted flex items-center cursor-pointer"
                            >
                                Skip for now
                            </button>
                        )}
                    </div>
                )
            }
        </Sheet>
    );
}
