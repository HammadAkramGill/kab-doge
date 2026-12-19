"use client";
import { useEffect, useRef, useState } from "react";
import { MessageCircle, Phone, X } from "lucide-react";
import { supabase } from "@/lib/supabase";
import StatusPill from "./StatusPill";
import Sheet from "./Sheet";
import ReverseConfirm from "./ReverseConfirm";
import ClaimCard from "./ClaimCard";
import { logActivity } from "@/lib/activity";
import { useFocusTrap } from "@/lib/useFocusTrap";
import StartBillingChoice, { billFrom, type StartChoice } from "./StartBillingChoice";
import { avatarTone } from "@/lib/status";
import { formatPhone, telLink, waLink } from "@/lib/phone";
import { useBusiness } from "@/lib/business";
import { useType } from "@/lib/useType";
import { usePlans, type Plan } from "@/lib/plans";
import { detailLine, detailRows, isSuspended } from "@/lib/customer-info";
import type { BusinessSettings, TypeConfig } from "@/lib/business-types";
import KhataCalendar from "./KhataCalendar";
import CollectForm from "./CollectForm";
import { billPayments, paidSoFar, type Payment } from "@/lib/payments";
import { waMessageLink } from "@/lib/reminder";
import { messageFor } from "@/lib/templates";
import CustomerFields, { draftFrom, draftToPatch, type Draft } from "./CustomerFields";
import {
    addMonths,
    deleteCustomer,
    billBadge,
    hasOpenClaim,
    formatRs,
    initials,
    monthLabel,
    monthStart,
    paidViaLabel,
    type Bill,
    type Customer,
} from "@/lib/bills";
import Busy from "@/components/Busy";

type Props = {
    customer: Customer;
    /** this month's bill, kept live by the list */
    bill?: Bill;
    dueDay: number;
    onClose: () => void;
    onMarkPaid: (bill: Bill, via: string, opts?: { amount?: number; collectedBy?: string | null }) => Promise<void>;
    onSaved: (customer: Customer, billAmount?: number) => void;
    onStopped: (customerId: string) => void;
    /** bills were added or removed (start month changed): reload the page's data */
    onReload?: () => void;
    /** the customer and their bills are gone */
    onDeleted: (customerId: string) => void;
    /** takes back a payment marked by mistake; resolves true once it's unpaid again */
    onReverse: (bill: Bill, payment?: Payment) => Promise<boolean>;
    /** the parent's "I've paid": Confirm paid / Not received (resolve true once saved) */
    onConfirmClaim: (bill: Bill) => Promise<boolean>;
    onRejectClaim: (bill: Bill) => Promise<boolean>;
};


function shortDate(iso: string) {
    return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export default function CustomerSheet({ customer, bill, dueDay, onClose, onMarkPaid, onSaved, onStopped, onReload, onDeleted, onReverse, onConfirmClaim, onRejectClaim }: Props) {
    const t = useType();
    const { plans } = usePlans();
    const business = useBusiness().business;
    const settings = business?.settings;
    const line = detailLine(t, customer, plans, settings);
    const facts = detailRows(t, customer, plans, settings);
    const [deleting, setDeleting] = useState(false);
    const [reversing, setReversing] = useState<{ bill: Bill; payment?: Payment } | null>(null);
    const [shown, setShown] = useState(false);
    const [dragY, setDragY] = useState(0);
    const [dragging, setDragging] = useState(false);
    const dragStart = useRef<number | null>(null);
    const box = useRef<HTMLDivElement>(null);
    useFocusTrap(box);
    const [history, setHistory] = useState<Bill[] | null>(null);
    const [mode, setMode] = useState<"view" | "edit" | "stop">("view");
    const month = monthStart();
    const periodType = t.billing === "period" || t.billing === "advance";
    const suspended = isSuspended(t, customer, settings);
    const badge = suspended ? { kind: "suspended" as const, label: "Suspended" } : bill ? billBadge(bill, dueDay) : undefined;
    const kind = badge?.kind;
    const [standingBusy, setStandingBusy] = useState(false);

    /** Suspend or reconnect by hand (only inside Kab Doge). */
    async function setSuspended(next: boolean) {
        if (standingBusy) return;
        setStandingBusy(true);
        const { error } = await supabase.from("customers").update({ suspended: next }).eq("id", customer.id);
        setStandingBusy(false);
        if (error) return;
        const updated = { ...customer, suspended: next };
        onSaved(updated);
        logActivity("customer_edited", { customer: updated, meta: { suspended: next } });
    }

    // slide in on mount
    useEffect(() => {
        const raf = requestAnimationFrame(() => setShown(true));
        return () => cancelAnimationFrame(raf);
    }, []);

    function close() {
        setShown(false);
        setTimeout(onClose, 450);
    }

    // Escape closes; the page behind doesn't scroll while open
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
        window.addEventListener("keydown", onKey);
        const prev = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        return () => {
            window.removeEventListener("keydown", onKey);
            document.body.style.overflow = prev;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // every payment on those bills (part payments, and ones taken back)
    const [payments, setPayments] = useState<Payment[]>([]);
    const [tick, setTick] = useState(0);
    const paidKey = `${bill?.status}:${bill?.paid_amount}`;
    useEffect(() => {
        if (!history?.length) return;
        let live = true;
        billPayments(history.map((h) => h.id))
            .then((ps) => live && setPayments(ps))
            .catch(() => {});
        return () => {
            live = false;
        };
    }, [history, paidKey, tick]);

    // last 6 months, newest first
    useEffect(() => {
        let live = true; // the sheet is keyed by customer, so history starts as null for each one
        supabase
            .from("bills")
            .select("*")
            .eq("customer_id", customer.id)
            .gte("month", addMonths(month, -5))
            .lte("month", month)
            .order("month", { ascending: false })
            .then(({ data }) => live && setHistory((data as Bill[]) ?? []));
        return () => {
            live = false;
        };
    }, [customer.id, month, tick]);

    // this month's row follows the live bill (mark paid / undo)
    const rows = (history ?? []).map((h) => (bill && h.id === bill.id ? bill : h));
    // WhatsApp receipt for one payment; none without a number
    const receiptHref = (h: Bill, paid: number) => (business ? waMessageLink(customer.phone, messageFor(business, "receipt", customer, h, { paid })) : null);

    async function reverse(b: Bill, payment?: Payment) {
        const ok = await onReverse(b, payment);
        // older months live only in this sheet's history: load them again
        if (ok) setTick((n) => n + 1);
        return ok;
    }

    // drag the handle down to close (phone)
    function onPointerDown(e: React.PointerEvent) {
        dragStart.current = e.clientY;
        setDragging(true);
        (e.target as HTMLElement).setPointerCapture(e.pointerId);
    }
    function onPointerMove(e: React.PointerEvent) {
        if (dragStart.current === null) return;
        setDragY(Math.max(0, e.clientY - dragStart.current));
    }
    function onPointerUp() {
        if (dragStart.current === null) return;
        dragStart.current = null;
        setDragging(false);
        if (dragY > 110) close();
        setDragY(0);
    }

    const tel = telLink(customer.phone);
    const wa = waLink(customer.phone);

    return (
        <>
            <div
                aria-hidden
                onClick={close}
                className={`fixed inset-0 z-[60] bg-black/30 transition-opacity duration-500 ease-ios ${shown ? "opacity-100" : "opacity-0"}`}
            />
            <div
                ref={box}
                role="dialog"
                aria-modal="true"
                aria-labelledby="sheet-name"
                tabIndex={-1}
                className={`outline-none fixed z-[60] inset-x-0 bottom-0 max-h-[90dvh] lg:inset-x-auto lg:right-0 lg:top-0 lg:max-h-none lg:w-[420px] flex flex-col rounded-t-[30px] lg:rounded-none lg:rounded-l-[30px] bg-white shadow-[0_-20px_50px_-20px_rgba(0,0,0,.35)] ${dragging ? "" : "transition-[translate] duration-500 ease-ios"} ${shown ? "translate-y-0 lg:translate-x-0" : "translate-y-full lg:translate-y-0 lg:translate-x-full"}`}
                style={dragY ? { transform: `translateY(${dragY}px)` } : undefined}
            >
                {/* handle (phone) */}
                <div
                    className="lg:hidden h-7 shrink-0 flex justify-center pt-2.5 touch-none cursor-grab"
                    onPointerDown={onPointerDown}
                    onPointerMove={onPointerMove}
                    onPointerUp={onPointerUp}
                    onPointerCancel={onPointerUp}
                >
                    <span className="w-10 h-1.5 rounded-full bg-line" />
                </div>

                <div className="overflow-y-auto overscroll-contain px-5 lg:px-7 pb-[max(env(safe-area-inset-bottom),24px)] lg:pt-7">
                    <div className="flex items-start gap-4">
                        <span className={`size-16 shrink-0 rounded-full ${kind ? avatarTone(kind) : "bg-mist"} flex items-center justify-center text-lg font-semibold`}>
                            {initials(customer.name)}
                        </span>
                        <div className="flex-1 min-w-0 pt-1">
                            <h2 id="sheet-name" className="text-[24px] leading-tight font-bold tracking-tight break-words">{customer.name}</h2>
                            {line && <p className="mt-0.5 text-[15px] text-muted">{line}</p>}
                        </div>
                        <button onClick={close} aria-label="Close" className="press size-10 shrink-0 rounded-full bg-mist flex items-center justify-center cursor-pointer">
                            <X size={19} strokeWidth={1.9} />
                        </button>
                    </div>

                    {mode === "edit" ? (
                        <EditForm
                            customer={customer}
                            bill={bill}
                            month={month}
                            t={t}
                            plans={plans}
                            settings={settings}
                            // the start month can change until they've paid something
                            canChangeStart={history !== null && !history.some((h) => h.status === "paid")}
                            onBillsChanged={() => onReload?.()}
                            onCancel={() => setMode("view")}
                            onSaved={(c, amount) => {
                                onSaved(c, amount);
                                setMode("view");
                            }}
                        />
                    ) : (
                        <>
                            {/* phone */}
                            <div className="mt-5 flex items-center gap-2">
                                {customer.phone ? (
                                    <>
                                        <span className="flex-1 text-[15px] font-semibold tabular-nums">{formatPhone(customer.phone)}</span>
                                        {tel && (
                                            <a href={tel} className="press h-11 px-4 rounded-full bg-mist text-[14px] font-semibold flex items-center gap-2">
                                                <Phone size={17} strokeWidth={1.9} /> Call
                                            </a>
                                        )}
                                        {wa && (
                                            <a href={wa} target="_blank" rel="noopener noreferrer" className="press h-11 px-4 rounded-full bg-mint text-paid text-[14px] font-semibold flex items-center gap-2">
                                                <MessageCircle size={17} strokeWidth={1.9} /> WhatsApp
                                            </a>
                                        )}
                                    </>
                                ) : (
                                    <button onClick={() => setMode("edit")} className="text-[15px] text-muted cursor-pointer">
                                        No phone number · <span className="font-semibold text-ink underline underline-offset-[3px]">Add one</span>
                                    </button>
                                )}
                            </div>

                            {facts.length > 0 && (
                                <dl className="mt-5 rounded-[22px] bg-mist/60 px-4 py-1 divide-y divide-line">
                                    {facts.map((row) => (
                                        <div key={row.label} className="flex items-baseline justify-between gap-4 py-2.5">
                                            <dt className="text-[14px] text-muted shrink-0">{row.label}</dt>
                                            <dd className="text-[15px] font-medium text-right break-words min-w-0">{row.value}</dd>
                                        </div>
                                    ))}
                                </dl>
                            )}

                            {t.billing === "khata" && business && <KhataCalendar business={business} customer={customer} onChanged={() => onReload?.()} />}

                            {/* this month */}
                            <section className="mt-5 rounded-[26px] border border-line p-5">
                                <div className="flex items-center justify-between">
                                    <span className="text-sm font-semibold text-muted">{monthLabel(month, { month: "long", year: "numeric" })}</span>
                                    {badge && <StatusPill kind={badge.kind} label={badge.label} />}
                                </div>
                                {bill ? (
                                    <>
                                        <p className="mt-2 text-[36px] leading-none font-bold tracking-[-1.6px] tabular-nums">{formatRs(bill.amount)}</p>
                                        {bill.status === "paid" ? (
                                            <p className="mt-3 text-[15px] text-muted">
                                                Paid{bill.paid_via ? ` via ${paidViaLabel(bill.paid_via)}` : ""}
                                                {bill.paid_at ? ` · ${shortDate(bill.paid_at)}` : ""}
                                            </p>
                                        ) : hasOpenClaim(bill) ? (
                                            <div className="mt-4 -mx-2 -mb-2">
                                                <ClaimCard bill={bill} onConfirm={onConfirmClaim} onReject={onRejectClaim} customerName={customer.name} />
                                            </div>
                                        ) : (
                                            <>
                                                {paidSoFar(bill) > 0 && <p className="mt-2 text-[15px] text-muted tabular-nums">Paid {formatRs(paidSoFar(bill))} so far</p>}
                                                <div className="mt-4">
                                                    <CollectForm
                                                        key={`${bill.id}:${bill.paid_amount ?? 0}`}
                                                        bill={bill}
                                                        tone="mist"
                                                        collectors={business?.settings?.collectors ?? []}
                                                        onCollect={({ amount, via, collectedBy }) => onMarkPaid(bill, via, { amount, collectedBy })}
                                                    />
                                                </div>
                                            </>
                                        )}
                                    </>
                                ) : (
                                    <p className="mt-2 text-[15px] text-muted">No bill this month.</p>
                                )}
                            </section>

                            {/* history */}
                            <section className="mt-6">
                                <h3 className="text-[15px] font-bold">History</h3>
                                {history === null ? (
                                    <div className="mt-2 flex flex-col gap-2">
                                        {[0, 1, 2].map((i) => (
                                            <div key={i} className="pulse h-12 rounded-2xl bg-mist" />
                                        ))}
                                    </div>
                                ) : rows.length === 0 ? (
                                    <p className="mt-2 text-[15px] text-muted">No bills yet.</p>
                                ) : (
                                    <ul className="mt-1">
                                        {rows.map((h, i) => (
                                            <li key={h.id} className={`py-3 ${i ? "border-t border-line" : ""}`}>
                                                <div className="flex items-center gap-3">
                                                    <span className="w-[76px] shrink-0 text-[15px] font-semibold">{monthLabel(h.month)}</span>
                                                    <span className="flex-1 text-[13px] text-muted truncate">{h.status === "paid" && !payments.some((p) => p.bill_id === h.id) ? paidViaLabel(h.paid_via) : ""}</span>
                                                    <StatusPill {...billBadge(h, dueDay)} />
                                                    <span className="w-[76px] text-right text-[15px] font-semibold tabular-nums">{formatRs(h.amount)}</span>
                                                </div>
                                                {payments
                                                    .filter((p) => p.bill_id === h.id)
                                                    .map((p) => (
                                                        <div key={p.id} className="ml-[88px] mt-1 flex items-start gap-2 text-[13px] leading-[18px]">
                                                            <span className={`flex-1 min-w-0 pt-[7px] ${p.reversed_at ? "text-muted line-through" : "text-ink/80"}`}>
                                                                <span className="font-semibold tabular-nums">{formatRs(p.amount)}</span>
                                                                {` · ${[paidViaLabel(p.via), shortDate(p.created_at), p.collected_by ? `by ${p.collected_by}` : ""].filter(Boolean).join(" · ")}`}
                                                            </span>
                                                            {p.reversed_at ? (
                                                                <span className="pt-[7px] text-muted">Taken back</span>
                                                            ) : (
                                                                <>
                                                                    <ReceiptLink href={receiptHref(h, p.amount)} />
                                                                    <button type="button" onClick={() => setReversing({ bill: h, payment: p })} className="press h-8 font-semibold text-late cursor-pointer">
                                                                        Reverse
                                                                    </button>
                                                                </>
                                                            )}
                                                        </div>
                                                    ))}
                                                {h.status === "paid" && !payments.some((p) => p.bill_id === h.id) && (
                                                    <div className="ml-[88px] mt-0.5 -mb-1 flex items-center gap-4 text-[13px]">
                                                        <button type="button" onClick={() => setReversing({ bill: h })} className="press h-8 font-semibold text-late cursor-pointer">
                                                            Reverse payment
                                                        </button>
                                                        <ReceiptLink href={receiptHref(h, h.amount)} />
                                                    </div>
                                                )}
                                            </li>
                                        ))}
                                    </ul>
                                )}
                            </section>

                            {/* gym, ISP: suspend / reconnect */}
                            {periodType && (
                                <div className={`mt-6 rounded-[22px] p-4 flex items-center gap-3 ${suspended ? "bg-ink text-white" : "bg-mist"}`}>
                                    <p className="flex-1 text-[14px] leading-snug">
                                        {customer.suspended ? (
                                            <>
                                                <span className="font-semibold">Suspended by you.</span> <span className="opacity-70">Reconnect when they&apos;re back.</span>
                                            </>
                                        ) : suspended ? (
                                            <>
                                                <span className="font-semibold">Suspended.</span>{" "}
                                                <span className="opacity-70">Expired more than {settings?.grace_days ?? 3} days ago. Collect to make them active again.</span>
                                            </>
                                        ) : (
                                            <span className="text-muted">Suspend shows them as Suspended here. Nothing is switched off.</span>
                                        )}
                                    </p>
                                    {(customer.suspended || !suspended) && (
                                        <button
                                            type="button"
                                            disabled={standingBusy}
                                            onClick={() => setSuspended(!customer.suspended)}
                                            className={`press shrink-0 h-10 px-4 rounded-full text-[14px] font-semibold cursor-pointer disabled:cursor-default ${customer.suspended ? "bg-white text-ink" : "bg-ink text-white"}`}
                                        >
                                            {standingBusy ? <Busy>Saving</Busy> : customer.suspended ? "Reconnect" : "Suspend"}
                                        </button>
                                    )}
                                </div>
                            )}

                            {/* edit / stop */}
                            {mode === "stop" ? (
                                <StopConfirm customer={customer} onCancel={() => setMode("view")} onStopped={() => onStopped(customer.id)} />
                            ) : (
                                <div className="mt-6 flex gap-2">
                                    <button
                                        onClick={() => setMode("edit")}
                                        className="press flex-1 h-12 rounded-full bg-mist text-[15px] font-semibold cursor-pointer"
                                    >
                                        Edit
                                    </button>
                                    <button
                                        onClick={() => setMode("stop")}
                                        className="press flex-1 h-12 rounded-full border border-line text-[15px] font-semibold text-late cursor-pointer"
                                    >
                                        Stop billing
                                    </button>
                                </div>
                            )}
                            <button
                                onClick={() => setDeleting(true)}
                                className="press mt-3 mx-auto h-10 px-4 rounded-full text-[14px] font-semibold text-late flex items-center cursor-pointer"
                            >
                                Delete customer
                            </button>
                        </>
                    )}
                </div>
            </div>
            {reversing && (
                <ReverseConfirm
                    bill={reversing.bill}
                    amount={reversing.payment?.amount}
                    customerName={customer.name}
                    onCancel={() => setReversing(null)}
                    onReverse={(b) => reverse(b, reversing.payment)}
                />
            )}
            {deleting && <DeleteConfirm customer={customer} onCancel={() => setDeleting(false)} onDeleted={() => onDeleted(customer.id)} />}
        </>
    );
}

function DeleteConfirm({ customer, onCancel, onDeleted }: { customer: Customer; onCancel: () => void; onDeleted: () => void }) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");

    async function remove(close: () => void) {
        if (busy) return;
        setBusy(true);
        setError("");
        try {
            const result = await deleteCustomer(customer.id);
            if (result === "ok") {
                logActivity("customer_deleted", { customer });
                close();
                setTimeout(onDeleted, 460);
            } else if (result === "denied") setError("Your database doesn't allow deleting yet, so nothing was deleted.");
            else setError("Couldn't delete. Check your internet and try again.");
        } catch {
            setError("Can't reach the server. Check your internet.");
        } finally {
            setBusy(false);
        }
    }

    return (
        <Sheet title={`Delete ${customer.name}?`} lg="dialog" onClose={onCancel}>
            {(close) => (
                <div role="alertdialog" aria-label={`Delete ${customer.name}?`}>
                    <p className="text-[16px]">This removes the customer and all their bills. This can&apos;t be undone.</p>
                    <p className="mt-3 rounded-[18px] bg-mist px-4 py-3 text-[14px] text-muted">
                        Want to keep their history? Use <span className="font-semibold text-ink">Stop billing</span> instead.
                    </p>
                    {error && <p role="alert" className="mt-3 text-sm font-medium text-late">{error}</p>}
                    <div className="mt-5 grid grid-cols-2 gap-2">
                        <button type="button" onClick={close} className="press h-13 rounded-full bg-mist text-[15px] font-semibold cursor-pointer">
                            Cancel
                        </button>
                        <button
                            type="button"
                            onClick={() => remove(close)}
                            disabled={busy}
                            className="press h-13 rounded-full bg-late text-white text-[15px] font-semibold cursor-pointer disabled:cursor-default"
                        >
                            {busy ? <Busy>Deleting</Busy> : "Delete"}
                        </button>
                    </div>
                </div>
            )}
        </Sheet>
    );
}

function EditForm({
    customer,
    bill,
    month,
    canChangeStart,
    onBillsChanged,
    onCancel,
    onSaved,
    t,
    plans,
    settings,
}: {
    customer: Customer;
    bill?: Bill;
    month: string;
    t: TypeConfig;
    plans: Plan[] | null;
    settings?: BusinessSettings | null;
    canChangeStart: boolean;
    onBillsChanged: () => void;
    onCancel: () => void;
    onSaved: (c: Customer, billAmount?: number) => void;
}) {
    const startedAs: StartChoice = customer.bill_from && customer.bill_from > month ? "next" : "this";
    const [start, setStart] = useState<StartChoice>(startedAs);
    const [draft, setDraft] = useState<Draft>(() => draftFrom(customer));
    const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);

    async function save(e: React.FormEvent) {
        e.preventDefault();
        if (busy) return;
        setError("");
        const checked = draftToPatch(t, draft, plans, settings);
        if ("error" in checked) return setError(checked.error);
        const amount = checked.patch.monthly_fee;

        setBusy(true);
        try {
            const startChanged = canChangeStart && start !== startedAs;
            const patch = {
                ...checked.patch,
                bill_from: startChanged ? billFrom(start, month) : customer.bill_from,
            };
            const { error } = await supabase.from("customers").update(patch).eq("id", customer.id);
            if (error) return setError("Couldn't save. Try again.");
            logActivity("customer_edited", { customer: { ...customer, ...patch } });

            if (startChanged) {
                if (start === "next" && bill && bill.status !== "paid") {
                    // billing starts next month: this month's unpaid bill goes
                    const { data: gone, error: delError } = await supabase.from("bills").delete().eq("id", bill.id).select("id");
                    if (delError || !gone?.length) {
                        onBillsChanged();
                        return setError("Saved, but this month's bill couldn't be removed. Deleting bills may not be allowed yet.");
                    }
                } else if (start === "this" && !bill) {
                    await supabase
                        .from("bills")
                        .upsert(
                            { business_id: customer.business_id, customer_id: customer.id, month, amount },
                            { onConflict: "customer_id,month", ignoreDuplicates: true },
                        );
                }
                onBillsChanged();
                onSaved({ ...customer, ...patch });
                return;
            }
            // a new fee also changes this month's bill, if it isn't paid yet (plans and khatas are worked out when billed)
            // only the plain fee part changes: charges added to the bill and advance used stay as they are
            let billAmount: number | undefined;
            const discount = checked.patch.discount;
            const oldPart = (bill?.breakdown?.base ?? customer.monthly_fee) - (bill?.discount ?? 0);
            const next = bill ? bill.amount - oldPart + (amount - discount) : 0;
            if (t.billing === "monthly" && bill && bill.status !== "paid" && !(bill.paid_amount && bill.paid_amount > 0) && !bill.breakdown?.vacation && !bill.breakdown?.vacation_days && bill.amount !== next && next > 0) {
                const { error: billError } = await supabase
                    .from("bills")
                    .update({ amount: next, discount, breakdown: { ...(bill.breakdown ?? {}), base: amount } })
                    .eq("id", bill.id);
                if (!billError) billAmount = next;
            }
            onSaved({ ...customer, ...patch }, billAmount);
        } catch {
            setError("Can't reach the server. Check your internet.");
        } finally {
            setBusy(false);
        }
    }

    return (
        <form onSubmit={save} noValidate className="mt-6 flex flex-col gap-4">
            <CustomerFields t={t} draft={draft} set={set} plans={plans} settings={settings} />
            {canChangeStart && <StartBillingChoice value={start} onChange={setStart} month={month} />}
            {error && <p role="alert" className="text-sm font-medium text-late">{error}</p>}
            <div className="mt-1 flex gap-2">
                <button type="button" onClick={onCancel} className="press flex-1 h-12 rounded-full bg-mist text-[15px] font-semibold cursor-pointer">
                    Cancel
                </button>
                <button type="submit" disabled={busy} className="press flex-1 h-12 rounded-full bg-ink text-white text-[15px] font-semibold cursor-pointer disabled:cursor-default">
                    {busy ? <Busy>Saving</Busy> : "Save"}
                </button>
            </div>
        </form>
    );
}

function StopConfirm({ customer, onCancel, onStopped }: { customer: Customer; onCancel: () => void; onStopped: () => void }) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const first = customer.name.trim().split(/\s+/)[0];

    async function stop() {
        if (busy) return;
        setBusy(true);
        setError("");
        try {
            const { error } = await supabase.from("customers").update({ active: false }).eq("id", customer.id);
            if (error) return setError("Couldn't stop billing. Try again.");
            logActivity("customer_stopped", { customer });
            onStopped();
        } catch {
            setError("Can't reach the server. Check your internet.");
        } finally {
            setBusy(false);
        }
    }

    return (
        <div className="mt-6 rounded-[22px] bg-coral p-4" role="alertdialog" aria-label={`Stop billing ${customer.name}?`}>
            <p className="text-[15px] font-semibold">Stop billing {first}?</p>
            <p className="mt-1 text-[14px] text-ink/70">No new bills from next month. Their past bills stay as they are.</p>
            {error && <p role="alert" className="mt-2 text-sm font-medium text-late">{error}</p>}
            <div className="mt-3 flex gap-2">
                <button onClick={onCancel} className="press flex-1 h-11 rounded-full bg-white text-[15px] font-semibold cursor-pointer">
                    Keep billing
                </button>
                <button onClick={stop} disabled={busy} className="press flex-1 h-11 rounded-full bg-late text-white text-[15px] font-semibold cursor-pointer disabled:cursor-default">
                    {busy ? <Busy>Stopping</Busy> : "Stop billing"}
                </button>
            </div>
        </div>
    );
}

/** "Receipt": opens WhatsApp with the receipt typed in. */
function ReceiptLink({ href }: { href: string | null }) {
    if (!href) return null;
    return (
        <a href={href} target="_blank" rel="noopener noreferrer" aria-label="Send receipt on WhatsApp" className="press h-8 inline-flex items-center gap-1 font-semibold text-paid">
            <MessageCircle size={14} strokeWidth={2.4} aria-hidden />
            Receipt
        </a>
    );
}
