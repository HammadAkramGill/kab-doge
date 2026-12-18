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
import { kindStyle } from "@/lib/status";
import { formatPhone, normalizePhone, telLink, waLink } from "@/lib/phone";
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
    payMethods,
    type Bill,
    type Customer,
} from "@/lib/bills";

type Props = {
    customer: Customer;
    /** this month's bill, kept live by the list */
    bill?: Bill;
    dueDay: number;
    onClose: () => void;
    onMarkPaid: (bill: Bill, via: string) => Promise<void>;
    onSaved: (customer: Customer, billAmount?: number) => void;
    onStopped: (customerId: string) => void;
    /** bills were added or removed (start month changed): reload the page's data */
    onReload?: () => void;
    /** the customer and their bills are gone */
    onDeleted: (customerId: string) => void;
    /** takes back a payment marked by mistake; resolves true once it's unpaid again */
    onReverse: (bill: Bill) => Promise<boolean>;
    /** the parent's "I've paid": Confirm paid / Not received (resolve true once saved) */
    onConfirmClaim: (bill: Bill) => Promise<boolean>;
    onRejectClaim: (bill: Bill) => Promise<boolean>;
};

const field = "h-12 w-full rounded-[16px] bg-mist px-4 text-base outline-none ring-ink/80 focus:ring-2 placeholder:text-muted";

function shortDate(iso: string) {
    return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export default function CustomerSheet({ customer, bill, dueDay, onClose, onMarkPaid, onSaved, onStopped, onReload, onDeleted, onReverse, onConfirmClaim, onRejectClaim }: Props) {
    const [deleting, setDeleting] = useState(false);
    const [reversing, setReversing] = useState<Bill | null>(null);
    const [shown, setShown] = useState(false);
    const [dragY, setDragY] = useState(0);
    const [dragging, setDragging] = useState(false);
    const dragStart = useRef<number | null>(null);
    const box = useRef<HTMLDivElement>(null);
    useFocusTrap(box);
    const [history, setHistory] = useState<Bill[] | null>(null);
    const [via, setVia] = useState<string>("cash");
    const [paying, setPaying] = useState(false);
    const [mode, setMode] = useState<"view" | "edit" | "stop">("view");
    const month = monthStart();
    const badge = bill ? billBadge(bill, dueDay) : undefined;
    const kind = badge?.kind;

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
    }, [customer.id, month]);

    // this month's row follows the live bill (mark paid / undo)
    const rows = (history ?? []).map((h) => (bill && h.id === bill.id ? bill : h));

    async function reverse(b: Bill) {
        const ok = await onReverse(b);
        // older months live only in this sheet's history; this month's row follows the page's bill
        if (ok) setHistory((hs) => hs && hs.map((h) => (h.id === b.id ? { ...h, status: "pending", paid_at: null, paid_via: null, reversed_at: new Date().toISOString() } : h)));
        return ok;
    }

    async function pay() {
        if (!bill || paying) return;
        setPaying(true);
        try {
            await onMarkPaid(bill, via);
        } finally {
            setPaying(false);
        }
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
                        <span className={`size-16 shrink-0 rounded-full ${kind ? kindStyle[kind].bg : "bg-mist"} flex items-center justify-center text-lg font-semibold`}>
                            {initials(customer.name)}
                        </span>
                        <div className="flex-1 min-w-0 pt-1">
                            <h2 id="sheet-name" className="text-[24px] leading-tight font-bold tracking-tight break-words">{customer.name}</h2>
                            {customer.note && <p className="mt-0.5 text-[15px] text-muted">{customer.note}</p>}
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
                                                <div className="mt-5 grid grid-cols-4 gap-1.5" role="group" aria-label="Paid with">
                                                    {payMethods.map((m) => {
                                                        const on = via === m.value;
                                                        return (
                                                            <button
                                                                key={m.value}
                                                                type="button"
                                                                aria-pressed={on}
                                                                onClick={() => setVia(m.value)}
                                                                className={`press h-10 rounded-full text-[13px] font-semibold cursor-pointer transition-colors duration-300 ease-ios ${on ? "bg-ink text-white" : "bg-mist text-ink"}`}
                                                            >
                                                                {m.label}
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={pay}
                                                    disabled={paying}
                                                    className="press mt-3 h-14 w-full rounded-full bg-ink text-white text-base font-semibold cursor-pointer disabled:cursor-default"
                                                >
                                                    {paying ? "…" : "Mark as paid"}
                                                </button>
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
                                                    <span className="flex-1 text-[13px] text-muted truncate">{h.status === "paid" ? paidViaLabel(h.paid_via) : ""}</span>
                                                    <StatusPill {...billBadge(h, dueDay)} />
                                                    <span className="w-[76px] text-right text-[15px] font-semibold tabular-nums">{formatRs(h.amount)}</span>
                                                </div>
                                                {h.status === "paid" && (
                                                    <button
                                                        type="button"
                                                        onClick={() => setReversing(h)}
                                                        className="press ml-[88px] mt-0.5 -mb-1 h-8 text-[13px] font-semibold text-late cursor-pointer"
                                                    >
                                                        Reverse payment
                                                    </button>
                                                )}
                                            </li>
                                        ))}
                                    </ul>
                                )}
                            </section>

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
            {reversing && <ReverseConfirm bill={reversing} customerName={customer.name} onCancel={() => setReversing(null)} onReverse={reverse} />}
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
                            {busy ? "…" : "Delete"}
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
}: {
    customer: Customer;
    bill?: Bill;
    month: string;
    canChangeStart: boolean;
    onBillsChanged: () => void;
    onCancel: () => void;
    onSaved: (c: Customer, billAmount?: number) => void;
}) {
    const startedAs: StartChoice = customer.bill_from && customer.bill_from > month ? "next" : "this";
    const [start, setStart] = useState<StartChoice>(startedAs);
    const [name, setName] = useState(customer.name);
    const [phone, setPhone] = useState(customer.phone ? formatPhone(customer.phone) : "");
    const [note, setNote] = useState(customer.note ?? "");
    const [fee, setFee] = useState(String(customer.monthly_fee));
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);

    async function save(e: React.FormEvent) {
        e.preventDefault();
        if (busy) return;
        setError("");
        const amount = Number(fee);
        if (!name.trim()) return setError("Add the customer's name.");
        if (!Number.isInteger(amount) || amount <= 0) return setError("Enter the monthly fee.");
        const cleanPhone = phone.trim() ? normalizePhone(phone) : null;
        if (phone.trim() && !cleanPhone) return setError("Enter a mobile number like 0300 1234567, or leave it empty.");

        setBusy(true);
        try {
            const startChanged = canChangeStart && start !== startedAs;
            const patch = {
                name: name.trim(),
                phone: cleanPhone,
                note: note.trim() || null,
                monthly_fee: amount,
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
            // a new fee also changes this month's bill, if it isn't paid yet
            let billAmount: number | undefined;
            if (bill && bill.status !== "paid" && bill.amount !== amount) {
                const { error: billError } = await supabase.from("bills").update({ amount }).eq("id", bill.id);
                if (!billError) billAmount = amount;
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
            <label className="flex flex-col gap-1.5">
                <span className="text-sm font-semibold">Name</span>
                <input value={name} onChange={(e) => setName(e.target.value)} className={field} />
            </label>
            <label className="flex flex-col gap-1.5">
                <span className="text-sm font-semibold">Phone</span>
                <input type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="03xx xxxxxxx" className={`${field} tabular-nums`} />
            </label>
            <label className="flex flex-col gap-1.5">
                <span className="text-sm font-semibold">Note</span>
                <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Class 7 · Maths" className={field} />
            </label>
            <label className="flex flex-col gap-1.5">
                <span className="text-sm font-semibold">Monthly fee</span>
                <span className="relative">
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-base font-semibold text-muted pointer-events-none">Rs</span>
                    <input
                        inputMode="numeric"
                        value={fee}
                        onChange={(e) => setFee(e.target.value.replace(/\D/g, "").slice(0, 7))}
                        className={`${field} pl-11 tabular-nums`}
                    />
                </span>
            </label>
            {canChangeStart && <StartBillingChoice value={start} onChange={setStart} month={month} />}
            {error && <p role="alert" className="text-sm font-medium text-late">{error}</p>}
            <div className="mt-1 flex gap-2">
                <button type="button" onClick={onCancel} className="press flex-1 h-12 rounded-full bg-mist text-[15px] font-semibold cursor-pointer">
                    Cancel
                </button>
                <button type="submit" disabled={busy} className="press flex-1 h-12 rounded-full bg-ink text-white text-[15px] font-semibold cursor-pointer disabled:cursor-default">
                    {busy ? "…" : "Save"}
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
                    {busy ? "…" : "Stop billing"}
                </button>
            </div>
        </div>
    );
}
