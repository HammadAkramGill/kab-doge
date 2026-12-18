"use client";
import { Check, Copy, QrCode } from "lucide-react";
import Logo from "./Logo";
import { billStatus, formatRs, monthLabel, paidViaLabel } from "@/lib/bills";
import { kindStyle, pill } from "@/lib/status";
import { copyableNumber, displayNumber, kindInfo } from "@/lib/methods";
import { copyText } from "@/lib/share";

export type BillMethod = { kind: string; title: string | null; number: string | null; is_default: boolean; qr_url: string | null };

/** One bill as a parent sees it. Same shape for the public page and the owner's preview. */
export type BillView = {
    business: { name: string; whatsapp: string | null; due_day: number; show_qr: boolean };
    customerName: string;
    month: string;
    amount: number;
    status: "pending" | "paid";
    paidAt: string | null;
    paidVia: string | null;
    methods: BillMethod[];
};

export function sortedMethods(methods: BillMethod[]) {
    return [...methods].sort((a, b) => Number(b.is_default) - Number(a.is_default));
}

/** The QR to show on the bill: the default method's, else any. */
export function billQr(view: BillView) {
    if (!view.business.show_qr) return null;
    return sortedMethods(view.methods).find((m) => m.qr_url)?.qr_url ?? null;
}

function day(iso: string) {
    return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

/** Business, customer, month, amount, status, and (if unpaid) how to pay. */
export default function BillCard({ view, onCopied }: { view: BillView; onCopied?: (ok: boolean) => void }) {
    const kind = billStatus({ status: view.status, month: view.month }, view.business.due_day);
    const k = kindStyle[kind];
    const [y, m] = view.month.split("-").map(Number);
    const dueDate = new Date(y, m - 1, view.business.due_day).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
    const methods = sortedMethods(view.methods).filter((x) => x.kind !== "qr");
    const qr = billQr(view);

    return (
        <article className="rounded-[30px] bg-white border border-line shadow-[0_24px_50px_-30px_rgba(0,0,0,.35)] print:shadow-none overflow-hidden">
            <div className="p-5 lg:p-6">
                <div className="flex items-center gap-2.5">
                    <span className="size-9 shrink-0 rounded-full bg-mist flex items-center justify-center">
                        <Logo size={20} />
                    </span>
                    <span className="text-[15px] font-bold truncate">{view.business.name}</span>
                </div>

                <p className="mt-6 text-[14px] font-semibold text-muted">Fee for {monthLabel(view.month, { month: "long", year: "numeric" })}</p>
                <h1 className="mt-0.5 text-[24px] leading-tight font-bold tracking-tight break-words">{view.customerName}</h1>
                <div className="mt-3 flex items-end justify-between gap-3">
                    <p className="text-[44px] leading-none font-bold tracking-[-2px] tabular-nums">{formatRs(view.amount)}</p>
                    <span className={`${pill} ${k.bg} ${k.text} mb-1.5`}>{k.label}</span>
                </div>

                {view.status === "paid" ? (
                    <div className="mt-5 rounded-[22px] bg-mint p-4 flex items-center gap-3">
                        <span className="size-11 shrink-0 rounded-full bg-paid text-white flex items-center justify-center">
                            <Check size={22} strokeWidth={2.6} />
                        </span>
                        <p className="text-[15px] font-semibold text-paid">
                            Paid{view.paidAt ? ` on ${day(view.paidAt)}` : ""}
                            {view.paidVia ? ` via ${paidViaLabel(view.paidVia)}` : ""}
                        </p>
                    </div>
                ) : (
                    <p className={`mt-2 text-[14px] font-medium ${kind === "late" ? "text-late" : "text-muted"}`}>
                        {kind === "late" ? `Was due on ${dueDate}` : `Please pay by ${dueDate}`}
                    </p>
                )}
            </div>

            {view.status !== "paid" && (methods.length > 0 || qr) && (
                <div className="border-t border-line p-5 lg:p-6">
                    <h2 className="text-[17px] font-bold">How to pay</h2>

                    {qr && (
                        <div className="mt-3 rounded-[24px] bg-mist p-4 flex flex-col items-center">
                            {/* eslint-disable-next-line @next/next/no-img-element -- owner-uploaded image from storage */}
                            <img src={qr} alt="Payment QR code" className="w-full max-w-[260px] aspect-square object-contain rounded-[16px] bg-white" />
                            <p className="mt-3 text-[14px] font-semibold flex items-center gap-1.5">
                                <QrCode size={16} strokeWidth={2} /> Scan to pay
                            </p>
                        </div>
                    )}

                    <ul className="mt-3 flex flex-col gap-2">
                        {methods.map((x, i) => {
                            const info = kindInfo(x.kind);
                            const shown = displayNumber(x.kind, x.number);
                            return (
                                <li key={i} className={`rounded-[22px] ${info.tile} p-4 flex items-center gap-3`}>
                                    <span className="flex-1 min-w-0">
                                        <span className="block text-[13px] font-semibold text-ink/60">
                                            {info.label}
                                            {x.title && x.title !== info.label ? ` · ${x.title}` : ""}
                                        </span>
                                        {shown ? (
                                            <span className="block mt-0.5 text-[17px] font-bold tabular-nums break-words">{shown}</span>
                                        ) : (
                                            <span className="block mt-0.5 text-[15px] font-semibold">{x.kind === "cash" ? "Pay in person" : "Ask for details"}</span>
                                        )}
                                    </span>
                                    {x.number && (
                                        <button
                                            type="button"
                                            onClick={async () => onCopied?.(await copyText(copyableNumber(x.kind, x.number!)))}
                                            className="press print:hidden shrink-0 h-10 px-4 rounded-full bg-white text-[14px] font-semibold flex items-center gap-1.5 cursor-pointer"
                                        >
                                            <Copy size={15} strokeWidth={2} /> Copy
                                        </button>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                </div>
            )}
        </article>
    );
}
