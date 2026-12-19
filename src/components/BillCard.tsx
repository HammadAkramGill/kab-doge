"use client";
import { Check, Copy, Hourglass, QrCode } from "lucide-react";
import StatusPill from "./StatusPill";
import { billBadge, billDueDate, formatRs, hasOpenClaim, initials, paidViaLabel, shortDate, timeAgo } from "@/lib/bills";
import { copyableNumber, displayNumber, kindInfo } from "@/lib/methods";
import { copyText } from "@/lib/share";
import type { Breakdown, Extra } from "@/lib/bills";
import { billFacts, billTitle, moneyLines, paidUpLines, partLine } from "@/lib/bill-lines";

export type BillMethod = { kind: string; title: string | null; number: string | null; is_default: boolean; qr_url: string | null };

/** One bill as a parent sees it. Same shape for the public page and the owner's preview. */
export type BillView = {
    business: { name: string; whatsapp: string | null; due_day: number; show_qr: boolean; is_demo?: boolean };
    customerName: string;
    month: string;
    amount: number;
    status: "pending" | "paid";
    paidAt: string | null;
    paidVia: string | null;
    /** when the bill was made: a new customer gets 7 days before it's late */
    createdAt: string | null;
    /** the parent's "I've paid" (claim_payment), and the owner's "Not received" */
    claimedAt: string | null;
    claimVia: string | null;
    claimRejectedAt: string | null;
    methods: BillMethod[];
    /** businesses.type, for the wording and details below */
    type?: string | null;
    /** gym plan or ISP package, and when it runs to */
    planName?: string | null;
    paidUntil?: string | null;
    /** the customer's details that are safe to show (class, route, connection id…) */
    details?: Record<string, unknown> | null;
    breakdown?: Breakdown | null;
    periodEnd?: string | null;
    paidAmount?: number | null;
    discount?: number | null;
    extras?: Extra[] | null;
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

/**
 * Business, customer, month, amount, status, and (if unpaid) how to pay. While the parent's payment
 * is being checked, a calm "sent for checking" card takes how to pay's place; `claimExtra` goes in it.
 */
export default function BillCard({ view, onCopied, claimExtra, justConfirmed }: { view: BillView; onCopied?: (ok: boolean) => void; claimExtra?: React.ReactNode; /** the owner confirmed it while the page was open */ justConfirmed?: boolean }) {
    const asBill = {
        status: view.status,
        month: view.month,
        created_at: view.createdAt,
        claimed_at: view.claimedAt,
        claim_rejected_at: view.claimRejectedAt,
        paid_at: view.paidAt,
        breakdown: view.breakdown,
        period_end: view.periodEnd,
    };
    const facts = billFacts(view);
    const money = moneyLines(view);
    const part = partLine(view);
    // milk, paid before the month is over
    const soFar = paidUpLines(view);
    const checking = hasOpenClaim(asBill);
    const rejected = view.status !== "paid" && !checking && !!view.claimRejectedAt;
    const badge = billBadge(asBill, view.business.due_day);
    const dueDate = shortDate(billDueDate(asBill, view.business.due_day));
    const methods = sortedMethods(view.methods).filter((x) => x.kind !== "qr");
    const qr = billQr(view);

    return (
        <article className="rounded-[30px] bg-white border border-line lg:shadow-[0_24px_50px_-30px_rgba(0,0,0,.35)] print:shadow-none overflow-hidden">
            <div className="p-5 lg:p-6">
                {/* the business is the brand on its own bills */}
                <div className="flex items-center gap-3">
                    <span className="size-11 shrink-0 rounded-full bg-ink text-white text-[15px] font-bold flex items-center justify-center" aria-hidden>
                        {initials(view.business.name)}
                    </span>
                    <span className="text-[20px] leading-tight font-bold tracking-tight break-words min-w-0">{view.business.name}</span>
                    {view.business.is_demo && <span className="ml-auto shrink-0 h-6 px-2.5 rounded-full bg-sky text-ink text-[12px] font-bold inline-flex items-center">Demo bill</span>}
                </div>

                <p className="mt-6 text-[14px] font-semibold text-muted">{billTitle(view)}</p>
                <h1 className="mt-0.5 text-[24px] leading-tight font-bold tracking-tight break-words">{view.customerName}</h1>
                {facts.map((f) => (
                    <p key={f} className="text-[14px] text-muted">
                        {f}
                    </p>
                ))}
                <div className="mt-3 flex items-end justify-between gap-3">
                    <p className="text-[44px] leading-none font-bold tracking-[-2px] tabular-nums">{formatRs(view.amount)}</p>
                    <StatusPill kind={badge.kind} label={badge.label} className="mb-1.5" />
                </div>

                {money.length > 0 && (
                    <dl className="mt-4 rounded-[18px] bg-mist/60 px-4 py-2 text-[14px]">
                        {money.map((m) => (
                            <div key={m.label} className="flex justify-between gap-3 py-1">
                                <dt className="text-muted">{m.label}</dt>
                                <dd className="font-semibold tabular-nums">{m.amount}</dd>
                            </div>
                        ))}
                    </dl>
                )}
                {part && <p className="mt-3 text-[15px] font-semibold text-due tabular-nums">{part}</p>}

                {view.status === "paid" ? (
                    <div className="mt-5 rounded-[22px] bg-mint p-4 flex items-center gap-3">
                        <span className={`size-11 shrink-0 rounded-full bg-paid text-white flex items-center justify-center ${justConfirmed ? "tick-pop" : ""}`}>
                            <Check size={22} strokeWidth={2.6} className="relative z-10" />
                        </span>
                        <p className="text-[15px] font-semibold text-paid" role={justConfirmed ? "status" : undefined}>
                            {justConfirmed && <span className="block">Payment confirmed by {view.business.name}</span>}
                            <span className={justConfirmed ? "block text-[13px] font-medium" : ""}>
                                Paid{view.paidAt ? ` on ${day(view.paidAt)}` : ""}
                                {view.paidVia ? ` via ${paidViaLabel(view.paidVia)}` : ""}
                            </span>
                        </p>
                    </div>
                ) : soFar && !checking ? (
                    <div className="mt-5 rounded-[22px] bg-mint p-4 flex items-center gap-3">
                        <span className={`size-11 shrink-0 rounded-full bg-paid text-white flex items-center justify-center ${justConfirmed ? "tick-pop" : ""}`}>
                            <Check size={22} strokeWidth={2.6} className="relative z-10" />
                        </span>
                        <p className="min-w-0 text-[15px] font-semibold text-paid tabular-nums" role={justConfirmed ? "status" : undefined}>
                            {justConfirmed && <span className="block">Payment confirmed by {view.business.name}</span>}
                            <span className="block">
                                {soFar.paid}
                                {view.paidVia ? ` via ${paidViaLabel(view.paidVia)}` : ""}
                            </span>
                            <span className="block mt-0.5 text-[13px] font-medium text-ink/60">
                                {soFar.added ? `${soFar.added}. ` : ""}
                                {soFar.final}.
                            </span>
                        </p>
                    </div>
                ) : (
                    badge.kind === "late" && <p className="mt-2 text-[14px] font-medium text-late">Was due on {dueDate}</p>
                )}

                {checking && (
                    <div className="mt-5 rounded-[22px] bg-sky p-4">
                        <div className="flex items-start gap-3">
                            <span className="size-11 shrink-0 rounded-full bg-white flex items-center justify-center">
                                <Hourglass size={19} strokeWidth={2} />
                            </span>
                            <span className="min-w-0">
                                <span className="block text-[15px] font-semibold">
                                    Payment sent for checking. {view.business.name} will confirm it soon.
                                </span>
                                <span className="block mt-1 text-[13px] text-ink/60">
                                    Sent {timeAgo(view.claimedAt!)}
                                    {view.claimVia ? ` via ${paidViaLabel(view.claimVia)}` : ""}
                                </span>
                            </span>
                        </div>
                        {claimExtra}
                    </div>
                )}

                {rejected && (
                    <p role="alert" className="mt-5 rounded-[22px] bg-coral p-4 text-[15px] font-medium text-late">
                        {view.business.name} couldn&apos;t find your payment. Please check and try again, or call them.
                    </p>
                )}
            </div>

            {view.status !== "paid" && !checking && (!soFar || soFar.added) && (methods.length > 0 || qr) && (
                <div className="border-t border-line p-5 lg:p-6">
                    <h2 className="text-[17px] font-bold">How to pay</h2>

                    {qr && (
                        <div className="mt-3 rounded-[24px] bg-mist p-4 flex flex-col items-center">
                            {/* eslint-disable-next-line @next/next/no-img-element -- owner-uploaded image from storage */}
                            <img src={qr} alt={`Payment QR for ${view.business.name}`} className="w-full max-w-[260px] aspect-square object-contain p-2 rounded-[16px] bg-white" />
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
                                            <span className="selectable block mt-0.5 text-[17px] font-bold tabular-nums break-words">{shown}</span>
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
