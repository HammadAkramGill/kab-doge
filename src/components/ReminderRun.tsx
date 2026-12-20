"use client";
import BillLinkQR from "./BillLinkQR";
import { useRef, useState } from "react";
import { Check, MessageCircle, PhoneOff } from "lucide-react";
import Sheet from "./Sheet";
import StatusPill from "./StatusPill";
import { billBadge, billStatus, formatRs, initials, monthLabel, type Bill, type Customer } from "@/lib/bills";
import { kindStyle } from "@/lib/status";
import { markReminded, waMessageLink } from "@/lib/reminder";
import { reminderFor } from "@/lib/templates";
import { logActivity } from "@/lib/activity";
import type { Business } from "@/lib/business";

/** taps this close together (ms) are one double tap */
const DOUBLE_TAP = 600;

export type ReminderItem = { bill: Bill; customer: Customer };

type Props = {
    items: ReminderItem[];
    business: Business;
    title?: string;
    onClose: () => void;
    /** reminded_at was saved for this bill */
    onReminded: (billId: string, at: string) => void;
};

/** Walks through unpaid customers one at a time: preview the WhatsApp message, Send or Skip. */
export default function ReminderRun({ items, business, title = "Send reminders", onClose, onReminded }: Props) {
    // fixed for the whole run, so marking one as reminded doesn't reshuffle the list
    const [queue] = useState(() => items.filter((i) => waMessageLink(i.customer.phone, "")));
    const [noPhone] = useState(() => items.filter((i) => !waMessageLink(i.customer.phone, "")));
    const [index, setIndex] = useState(0);
    const [sent, setSent] = useState(0);
    const [saveFailed, setSaveFailed] = useState(0);

    const item = queue[index];
    const done = index >= queue.length;
    const message = item ? reminderFor(business, item.customer, item.bill) : "";

    // the next person appears under the same button, so the rest of a double tap must not send to or skip them
    const lastSent = useRef<string | null>(null);
    const lastTap = useRef(-Infinity);
    function isRepeat(e: React.MouseEvent) {
        const repeat = e.timeStamp - lastTap.current < DOUBLE_TAP;
        if (repeat) lastTap.current = e.timeStamp;
        return repeat;
    }

    function send(e: React.MouseEvent) {
        if (isRepeat(e) || !item || lastSent.current === item.bill.id) return;
        lastTap.current = e.timeStamp;
        lastSent.current = item.bill.id;
        const url = waMessageLink(item.customer.phone, message);
        if (!url) return;
        // open straight from the tap, so the browser doesn't block it
        window.open(url, "_blank", "noopener,noreferrer");
        const { bill, customer } = item;
        const billId = bill.id;
        markReminded(billId)
            .then((at) => {
                onReminded(billId, at);
                logActivity("reminded", { bill, customer });
            })
            .catch(() => setSaveFailed((n) => n + 1));
        setSent((n) => n + 1);
        setIndex((i) => i + 1);
    }

    return (
        <Sheet title={title} lg="dialog" onClose={onClose}>
            {(close) => (
                <div className="flex flex-col">
                    {items.length === 0 ? (
                        <div className="py-8 text-center">
                            <span className="mx-auto size-16 rounded-full bg-mint text-paid flex items-center justify-center">
                                <Check size={28} strokeWidth={2.2} />
                            </span>
                            <p className="mt-4 text-[17px] font-semibold">No one to remind</p>
                            <p className="mt-1 text-[15px] text-muted">Every bill here is paid.</p>
                        </div>
                    ) : done ? (
                        <div className="py-6 text-center">
                            <span className="pop mx-auto size-20 rounded-full bg-mint text-paid flex items-center justify-center">
                                <Check size={34} strokeWidth={2.2} />
                            </span>
                            <p className="mt-5 text-[28px] font-bold tracking-[-1px] tabular-nums">
                                {sent} {sent === 1 ? "reminder" : "reminders"} sent
                            </p>
                            {index > sent && <p className="mt-1 text-[15px] text-muted tabular-nums">{index - sent} skipped</p>}
                            {noPhone.length > 0 && (
                                <p className="mt-1 text-[15px] text-muted">
                                    No phone number: {noPhone.map((i) => i.customer.name).join(", ")}
                                </p>
                            )}
                            {saveFailed > 0 && (
                                <p role="alert" className="mt-2 text-[14px] font-medium text-late">
                                    {saveFailed} couldn&apos;t be marked as reminded. Check your internet.
                                </p>
                            )}
                            <button onClick={close} className="press mt-7 h-14 w-full rounded-full bg-ink text-white text-base font-semibold cursor-pointer">
                                Done
                            </button>
                        </div>
                    ) : (
                        <>
                            {/* progress */}
                            <div className="flex items-center gap-3">
                                <span className="text-[14px] font-semibold tabular-nums" aria-live="polite">
                                    {index + 1} of {queue.length}
                                </span>
                                <span className="flex-1 h-1.5 rounded-full bg-mist overflow-hidden">
                                    <span
                                        className="block h-full rounded-full bg-[#34C76F] transition-transform duration-500 ease-ios"
                                        style={{ transform: `translateX(${((index + 1) / queue.length) * 100 - 100}%)` }}
                                    />
                                </span>
                            </div>

                            {noPhone.length > 0 && index === 0 && (
                                <p className="mt-3 rounded-[16px] bg-mist px-3.5 py-2.5 text-[13px] text-muted flex items-center gap-2">
                                    <PhoneOff size={15} strokeWidth={1.9} className="shrink-0" />
                                    <span>
                                        Skipping {noPhone.length} without a phone number: {noPhone.map((i) => i.customer.name).join(", ")}
                                    </span>
                                </p>
                            )}

                            {queue.length === 0 ? null : (
                                <div key={item.bill.id} className="pop">
                                    <div className="mt-5 flex items-center gap-3">
                                        <span className={`size-12 shrink-0 rounded-full ${kindStyle[billStatus(item.bill, business.due_day)].bg} flex items-center justify-center text-[14px] font-semibold`}>
                                            {initials(item.customer.name)}
                                        </span>
                                        <span className="flex-1 min-w-0">
                                            <span className="block text-[18px] font-bold truncate">{item.customer.name}</span>
                                            <span className="block text-[14px] text-muted">{monthLabel(item.bill.month, { month: "long", year: "numeric" })}</span>
                                        </span>
                                        <span className="flex flex-col items-end gap-1">
                                            <span className="text-[18px] font-bold tabular-nums">{formatRs(item.bill.amount)}</span>
                                            <StatusPill {...billBadge(item.bill, business.due_day)} />
                                        </span>
                                    </div>

                                    {/* WhatsApp-style preview */}
                                    <div className="mt-4 rounded-[22px] bg-[#EFEAE2] p-3.5">
                                        <div className="ml-auto max-w-[92%] rounded-[16px] rounded-tr-[4px] bg-[#D9FDD3] px-3.5 py-2.5 text-[15px] leading-snug whitespace-pre-wrap break-words shadow-[0_1px_0_rgba(0,0,0,.08)]">
                                            {message}
                                        </div>
                                    </div>
                                    {business.is_demo && <div className="mt-3"><BillLinkQR token={item.bill.token} /></div>}
                                </div>
                            )}

                            <button
                                onClick={send}
                                className="press mt-5 h-14 w-full rounded-full bg-[#188846] text-white text-base font-semibold flex items-center justify-center gap-2 cursor-pointer"
                            >
                                <MessageCircle size={19} strokeWidth={2} /> Send on WhatsApp
                            </button>
                            <button onClick={(e) => !isRepeat(e) && setIndex((i) => i + 1)} className="press mt-2 h-12 w-full rounded-full text-[15px] font-semibold text-muted cursor-pointer">
                                Skip
                            </button>
                        </>
                    )}
                </div>
            )}
        </Sheet>
    );
}
