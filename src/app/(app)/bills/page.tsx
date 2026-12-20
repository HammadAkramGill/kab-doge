"use client";
import { memo, useCallback, useDeferredValue, useEffect, useMemo, useState } from "react";
import { Link2, MessageCircle, Search } from "lucide-react";
import CollectionsReport from "@/components/CollectionsReport";
import { usePlans } from "@/lib/plans";
import CollectedBy from "@/components/CollectedBy";
import { useMonthPayments } from "@/lib/useMonthPayments";
import BillPreviewSheet from "@/components/BillPreviewSheet";
import type { BillMethod } from "@/components/BillCard";
import MonthSwitcher from "@/components/MonthSwitcher";
import StatusPill from "@/components/StatusPill";
import ReminderRun, { type ReminderItem } from "@/components/ReminderRun";
import Toast from "@/components/Toast";
import { supabase } from "@/lib/supabase";
import Amount from "@/components/Amount";
import Fade from "@/components/Fade";
import Handoff from "@/components/Handoff";
import { useFadeOn } from "@/lib/motion";
import { useBills } from "@/lib/useBills";
import { useEntrance } from "@/lib/useEntrance";
import { useStored } from "@/lib/useStored";
import { leftToPay, paidSoFar, type Payment } from "@/lib/payments";
import { useType } from "@/lib/useType";
import { useGradual } from "@/lib/useGradual";
import { useWide } from "@/lib/useWide";
import { useToast } from "@/lib/useToast";
import { collectedText, receiptAction, rejectedAction } from "@/lib/wa-actions";
import { avatarTone, kindStyle, type Kind } from "@/lib/status";
import { withStanding } from "@/lib/customer-info";
import { billLink } from "@/lib/reminder";
import { copyText } from "@/lib/share";
import { addedSince, billBadge, formatRs, isSettled, hasOpenClaim, initials, paidViaLabel, timeAgo, type Bill, type Customer } from "@/lib/bills";

type Filter = "all" | Kind;
type Row = { bill: Bill; customer: Customer; kind: Kind; label: string };

const NO_METHODS: BillMethod[] = [];

const filters: { value: Filter; label: string }[] = [
    { value: "all", label: "All" },
    { value: "verify", label: "Verify" },
    { value: "paid", label: "Paid" },
    { value: "partial", label: "Partial" },
    { value: "due", label: "Due" },
    { value: "late", label: "Late" },
    { value: "suspended", label: "Suspended" },
];

/** "Paid via Cash · 3 Dec", "Says paid · Easypaisa · 15 min ago" or "Reminded 2 days ago" */
function note(bill: Bill, now: Date) {
    if (hasOpenClaim(bill)) return ["Says paid", paidViaLabel(bill.claim_via), timeAgo(bill.claimed_at!, now)].filter(Boolean).join(" · ");
    const added = addedSince(bill, now);
    if (added) return added;
    if (isSettled(bill, now))
        return [bill.paid_via && `Paid via ${paidViaLabel(bill.paid_via)}`, bill.paid_at && timeAgo(bill.paid_at, now)].filter(Boolean).join(" · ") || "Paid";
    return bill.reminded_at ? `Reminded ${timeAgo(bill.reminded_at, now)}` : "Not reminded yet";
}

type PhoneRowProps = { r: Row; i: number; now: Date; onOpen: (billId: string) => void };

/** One bill on the phone. Rendered again only when the bill, its customer or its status changed. */
const PhoneRow = memo(
    function PhoneRow({ r, i, now, onOpen }: PhoneRowProps) {
        return (
            <li className={`list-row ${i < 8 ? "in" : ""}`} style={i < 8 ? { animationDelay: `${140 + i * 60}ms` } : undefined}>
                <button
                    type="button"
                    onClick={() => onOpen(r.bill.id)}
                    className="press well w-full rounded-[22px] border border-line p-4 flex items-center gap-3 text-left cursor-pointer"
                >
                    <span className={`size-11 shrink-0 rounded-full ${avatarTone(r.kind)} flex items-center justify-center text-[13px] font-semibold`}>
                        {initials(r.customer.name)}
                    </span>
                    <span className="flex-1 min-w-0">
                        <span className="block text-base font-semibold truncate">{r.customer.name}</span>
                        <span className="block text-[13px] text-muted truncate">{note(r.bill, now)}</span>
                    </span>
                    <span className="flex flex-col items-end gap-1.5">
                        <span className="text-[15px] font-bold tabular-nums whitespace-nowrap">{formatRs(r.bill.amount)}</span>
                        <StatusPill kind={r.kind} label={r.label} />
                    </span>
                </button>
            </li>
        );
    },
    (a, b) => a.r.bill === b.r.bill && a.r.customer === b.r.customer && a.r.kind === b.r.kind && a.r.label === b.r.label && a.i === b.i && a.now === b.now && a.onOpen === b.onOpen,
);

const PhoneList = memo(function PhoneList({ rows, now, onOpen }: { rows: Row[]; now: Date; onOpen: (billId: string) => void }) {
    const shown = useGradual(rows.length);
    return (
        <ul className="mt-4 flex flex-col gap-2.5">
            {rows.slice(0, shown).map((r, i) => (
                <PhoneRow key={r.bill.id} r={r} i={i} now={now} onOpen={onOpen} />
            ))}
        </ul>
    );
});

export default function BillsPage() {
    const t = useType();
    const { plans } = usePlans();
    const plansType = t.billing === "period" || t.billing === "advance";
    const { business, current, customerById, bills, error, loading, waiting, reload, patchBill, markPaid, restore, reversePaid, confirmClaim, rejectClaim, setExtras, collected } = useBills();
    const still = useEntrance("bills", !waiting);
    const [month, setMonth] = useState(current);
    const [filter, setFilter] = useState<Filter>("all");
    const [query, setQuery] = useState("");
    // typing stays quick: the list catches up a moment later
    const search = useDeferredValue(query);
    const wide = useWide();
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [run, setRun] = useState<{ title: string; items: ReminderItem[] } | null>(null);
    const [methods, setMethods] = useStored<BillMethod[]>("bill-methods", NO_METHODS);
    const [now] = useState(() => new Date());
    const { toast, show, clear } = useToast();
    const dueDay = business?.due_day ?? 5;

    // payment methods, for the bill preview
    useEffect(() => {
        if (!business) return;
        let live = true;
        supabase
            .from("payment_methods")
            .select("kind, title, number, is_default, qr_url")
            .eq("business_id", business.id)
            .order("is_default", { ascending: false })
            .order("created_at")
            .then(({ data }) => live && data && setMethods(data as BillMethod[]));
        return () => {
            live = false;
        };
    }, [business, setMethods]);

    const list = useFadeOn<HTMLDivElement>(month);

    const rows: Row[] = useMemo(
        () =>
            bills
                .filter((b) => b.month === month)
                .flatMap((bill) => {
                    const customer = customerById.get(bill.customer_id);
                    if (!customer) return [];
                    // a paid bill stays Paid; an unpaid one shows Suspended when the customer is
                    const badge = billBadge(bill, dueDay, now);
                    return [{ bill, customer, ...(isSettled(bill, now) ? badge : withStanding(badge, t, customer, business?.settings)) }];
                })
                .sort((a, b) => a.customer.name.localeCompare(b.customer.name)),
        [bills, month, customerById, dueDay, now, t, business?.settings],
    );

    const summary = useMemo(() => {
        // sums are money still to come, except Paid: everything collected, part payments included
        const s: Record<Kind, { n: number; sum: number }> = { paid: { n: 0, sum: 0 }, verify: { n: 0, sum: 0 }, partial: { n: 0, sum: 0 }, due: { n: 0, sum: 0 }, late: { n: 0, sum: 0 }, suspended: { n: 0, sum: 0 } };
        let partPaid = 0;
        // milk khatas that are "Paid so far" but have had more milk since
        const added = { n: 0, sum: 0 };
        for (const r of rows) {
            s[r.kind].n++;
            s[r.kind].sum += r.kind === "paid" ? paidSoFar(r.bill) : leftToPay(r.bill);
            if (r.kind !== "paid") partPaid += paidSoFar(r.bill);
            else if (leftToPay(r.bill) > 0) {
                added.n++;
                added.sum += leftToPay(r.bill);
            }
        }
        return { ...s, collected: s.paid.sum + partPaid, pending: { n: s.due.n + s.verify.n + s.partial.n + added.n, sum: s.due.sum + s.verify.sum + s.partial.sum + added.sum }, overdue: { n: s.late.n + s.suspended.n, sum: s.late.sum + s.suspended.sum } };
    }, [rows]);

    const monthBills = useMemo(() => rows.map((r) => r.bill), [rows]);
    const money = useMonthPayments(monthBills, month);
    const customerOf = useCallback((b: Bill) => customerById.get(b.customer_id), [customerById]);

    const visible = useMemo(() => {
        const q = search.trim().toLowerCase();
        const digits = q.replace(/\D/g, "");
        return rows.filter((r) => {
            if (filter !== "all" && r.kind !== filter) return false;
            if (!q) return true;
            return r.customer.name.toLowerCase().includes(q) || (digits.length > 0 && (r.customer.phone ?? "").includes(digits));
        });
    }, [rows, filter, search]);

    // reminders skip parents whose payment is waiting to be checked
    const unpaid = rows.filter((r) => r.kind !== "paid" && r.kind !== "verify");

    async function onMarkPaid(bill: Bill, via: string, opts?: { amount?: number; collectedBy?: string | null }) {
        if (await markPaid(bill, via, opts)) {
            show(
                collectedText(bill, opts?.amount),
                {
                    label: "Undo",
                    onClick: async () => {
                        if (!(await restore(bill))) show("Couldn't undo. Try again.");
                    },
                },
                receiptAction(business, customerById.get(bill.customer_id), bill, opts?.amount ?? leftToPay(bill)),
            );
        } else show("Couldn't save the payment. Try again.");
    }

    async function onConfirmClaim(bill: Bill) {
        const ok = await confirmClaim(bill);
        if (ok)
            show(
                "Confirmed paid",
                {
                    label: "Undo",
                    onClick: async () => {
                        if (!(await restore(bill))) show("Couldn't undo. Try again.");
                    },
                },
                receiptAction(business, customerById.get(bill.customer_id), bill, collected(bill)),
            );
        else show("Couldn't confirm. Try again.");
        return ok;
    }

    async function onRejectClaim(bill: Bill) {
        const ok = await rejectClaim(bill);
        if (ok) show("Marked not received", rejectedAction(business, customerById.get(bill.customer_id), bill));
        else show("Couldn't save. Try again.");
        return ok;
    }

    async function onReverse(bill: Bill, payment?: Payment) {
        const ok = await reversePaid(bill, payment);
        if (ok) show("Payment reversed");
        return ok;
    }

    async function copyLink(bill: Bill) {
        show((await copyText(billLink(bill.token))) ? "Link copied" : "Couldn't copy the link");
    }

    const selected = rows.find((r) => r.bill.id === selectedId);

    return (
        <main data-still={still} className="px-5 pt-[calc(var(--sat)+16px)] lg:pt-10">
            <header className="in flex items-center gap-x-3 gap-y-2 flex-wrap">
                <h1 className="text-[34px] lg:text-[40px] font-bold tracking-[-1.6px]">Bills</h1>
                <div className="order-3 basis-full lg:order-none lg:basis-auto">
                    <MonthSwitcher month={month} onChange={setMonth} />
                </div>
                <button
                    type="button"
                    onClick={() => setRun({ title: "Remind all unpaid", items: unpaid.map(({ bill, customer }) => ({ bill, customer })) })}
                    disabled={!business || loading}
                    className="press order-2 lg:order-none ml-auto h-11 px-5 rounded-full bg-ink text-white text-[14px] font-semibold flex items-center gap-2 cursor-pointer disabled:opacity-40 disabled:cursor-default"
                >
                    <MessageCircle size={17} strokeWidth={2} />
                    Remind all unpaid
                </button>
            </header>

            {error && (
                <div className="mt-6 flex flex-col items-start gap-3">
                    <p role="alert" className="text-[15px] font-medium text-late">{error}</p>
                    <button onClick={reload} className="press h-11 px-5 rounded-full bg-ink text-white text-[15px] font-semibold cursor-pointer">
                        Try again
                    </button>
                </div>
            )}

            {/* summary strip */}
            <div className="in mt-4 grid grid-cols-3 gap-2 lg:gap-4" style={{ animationDelay: "70ms" }}>
                {(
                    [
                        { key: "paid", label: "Collected", bg: "bg-mint", text: "text-paid" },
                        { key: "due", label: "Pending", bg: "bg-butter", text: "text-due" }, // due + to verify + part paid + milk added since
                        { key: "late", label: plansType ? "Expired" : "Late", bg: "bg-coral", text: "text-late" },
                    ] as const
                ).map((t) => (
                    <button
                        key={t.key}
                        type="button"
                        aria-pressed={filter === t.key}
                        onClick={() => setFilter((f) => (f === t.key ? "all" : t.key))}
                        className={`press well rounded-[22px] lg:rounded-[26px] ${t.bg} p-3.5 lg:p-5 text-left cursor-pointer`}
                    >
                        <span className={`block text-[12px] lg:text-[14px] font-semibold ${t.text}`}>{t.label}</span>
                        <Handoff
                            as="span"
                            ready={!waiting}
                            skeleton={
                                <>
                                    <span className="pulse mt-1.5 block h-5 lg:h-8 w-16 lg:w-28 rounded-full bg-white/70" />
                                    <span className="pulse mt-1.5 block h-3.5 lg:h-4 w-10 lg:w-14 rounded-full bg-white/70" />
                                </>
                            }
                        >
                                <span className="mt-0.5 block text-[17px] lg:text-[26px] font-bold tracking-tight tabular-nums truncate"><Amount value={t.key === "paid" ? summary.collected : t.key === "due" ? summary.pending.sum : summary.overdue.sum} /></span>
                                <Fade k={`${t.key === "due" ? `${summary.pending.n}:${summary.verify.n}` : t.key === "late" ? summary.overdue.n : summary[t.key].n}`} className="text-[12px] lg:text-[14px] text-ink/60 tabular-nums whitespace-nowrap">
                                    {(n => `${n} ${n === 1 ? "bill" : "bills"}`)(t.key === "due" ? summary.pending.n : t.key === "late" ? summary.overdue.n : summary[t.key].n)}
                                    {t.key === "due" && summary.verify.n > 0 && <span className="hidden sm:inline"> · {summary.verify.n} to verify</span>}
                                </Fade>
                        </Handoff>
                    </button>
                ))}
            </div>

            {!loading && <CollectedBy month={month} money={money} collectors={business?.settings?.collectors ?? []} />}

            {/* chips + search */}
            <div className="in mt-4 flex flex-col lg:flex-row-reverse lg:items-center gap-3" style={{ animationDelay: "140ms" }}>
                <label className="relative lg:ml-auto lg:w-[220px] xl:w-[260px] shrink-0">
                    <span className="sr-only">Search bills</span>
                    <Search size={18} strokeWidth={1.9} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted pointer-events-none" />
                    <input
                        type="search"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder="Search name or phone"
                        className="h-12 w-full rounded-full bg-mist pl-11 pr-4 text-base outline-none ring-ink/80 focus:ring-2 placeholder:text-muted"
                    />
                </label>
                <div className="no-scrollbar -mx-5 px-5 lg:mx-0 lg:px-0 flex gap-2 overflow-x-auto" role="group" aria-label="Filter by status">
                    {filters.map((f) => {
                        const on = filter === f.value;
                        // Partial only shows up once someone has paid part
                        // Partial, Verify and Suspended only show up when there's something in them
                    if ((f.value === "partial" || f.value === "verify" || f.value === "suspended") && filter !== f.value && !summary[f.value].n) return null;
                    if (f.value === "suspended" && !plansType) return null;
                        const n = f.value === "all" ? rows.length : summary[f.value].n;
                        const tone = on ? (f.value === "all" ? "bg-ink text-white border-ink" : `${kindStyle[f.value].bg} ${kindStyle[f.value].text} border-transparent`) : "bg-white text-ink border-line";
                        return (
                            <button
                                key={f.value}
                                type="button"
                                aria-pressed={on}
                                onClick={() => setFilter(f.value)}
                                className={`press h-10 shrink-0 px-4 rounded-full border text-[14px] font-semibold flex items-center gap-1.5 cursor-pointer transition-colors duration-200 ease-ios ${tone}`}
                            >
                                {f.value === "late" && plansType ? "Expired" : f.label}
                                {waiting ? <span aria-hidden className="pulse h-3.5 w-4 rounded-full bg-ink/10" /> : <span className={`reveal tabular-nums ${on ? "opacity-70" : "text-muted"}`}><Fade k={`${n}`}>{n}</Fade></span>}
                            </button>
                        );
                    })}
                </div>
            </div>

            <Handoff
                ready={!loading}
                stagger
                skeleton={
                    <div className="mt-4 lg:mt-5 flex flex-col gap-2.5">
                        {[0, 1, 2, 3].map((i) => (
                            <div key={i} className="pulse h-[78px] rounded-[22px] bg-mist" style={{ animationDelay: `${i * 120}ms` }} />
                        ))}
                    </div>
                }
            >
            <div ref={list}>
            {!error && rows.length === 0 && (
                <p className="mt-12 text-center text-[15px] text-muted">No bills for this month. Add customers and their bills are made for you.</p>
            )}
            {rows.length > 0 && visible.length === 0 && (
                <p className="mt-12 text-center text-[15px] text-muted">No bills match. Try another name or filter.</p>
            )}

            {/* phone: cards */}
            {!wide && <PhoneList rows={visible} now={now} onOpen={setSelectedId} />}

            {/* laptop: table */}
            {wide && visible.length > 0 && (
                <div className="in mt-5 rounded-[28px] border border-line p-2" style={{ animationDelay: "210ms" }}>
                    <table className="w-full text-left border-separate border-spacing-0">
                        <thead>
                            <tr className="text-[13px] text-muted">
                                <th className="font-semibold h-10 pl-4">Customer</th>
                                <th className="font-semibold text-right pr-8">Amount</th>
                                <th className="font-semibold">Status</th>
                                <th className="font-semibold">Paid via / Reminded</th>
                                <th><span className="sr-only">Actions</span></th>
                            </tr>
                        </thead>
                        <tbody>
                            {visible.map((r) => {
                                // a parent's claim is answered in the preview, not with a cash Mark paid
                                const unpaidRow = r.kind !== "paid" && r.kind !== "verify";
                                const cell = "border-t border-line group-first:border-transparent";
                                return (
                                    <tr
                                        key={r.bill.id}
                                        tabIndex={0}
                                        onClick={() => setSelectedId(r.bill.id)}
                                        onKeyDown={(e) => e.key === "Enter" && setSelectedId(r.bill.id)}
                                        className="row group cursor-pointer outline-none focus-visible:bg-mist"
                                    >
                                        <td className={`h-[64px] pl-4 rounded-l-2xl ${cell}`}>
                                            <span className="flex items-center gap-3 min-w-0">
                                                <span className={`size-9 shrink-0 rounded-full ${avatarTone(r.kind)} flex items-center justify-center text-[12px] font-semibold`}>
                                                    {initials(r.customer.name)}
                                                </span>
                                                <span className="min-w-0">
                                                    <span className="block text-[15px] font-semibold truncate max-w-[220px]">{r.customer.name}</span>
                                                    {r.customer.note && <span className="block text-[13px] text-muted truncate max-w-[220px]">{r.customer.note}</span>}
                                                </span>
                                            </span>
                                        </td>
                                        <td className={`${cell} text-[15px] font-semibold tabular-nums text-right pr-8 whitespace-nowrap`}>{formatRs(r.bill.amount)}</td>
                                        <td className={cell}><StatusPill kind={r.kind} label={r.label} /></td>
                                        <td className={`${cell} text-[14px] text-muted whitespace-nowrap`}>{note(r.bill, now)}</td>
                                        <td className={`pr-3 rounded-r-2xl ${cell}`}>
                                            <span className="flex justify-end gap-1.5">
                                                {r.kind === "verify" && (
                                                    <button
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            setSelectedId(r.bill.id);
                                                        }}
                                                        className="press h-9 px-3.5 rounded-full bg-sky text-[13px] font-semibold whitespace-nowrap cursor-pointer"
                                                    >
                                                        Review
                                                    </button>
                                                )}
                                                {unpaidRow && (
                                                    <button
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            setRun({ title: "Send reminder", items: [{ bill: r.bill, customer: r.customer }] });
                                                        }}
                                                        className="press h-9 px-3.5 rounded-full bg-mist text-[13px] font-semibold whitespace-nowrap cursor-pointer"
                                                    >
                                                        Remind
                                                    </button>
                                                )}
                                                {unpaidRow && (
                                                    <button
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            onMarkPaid(r.bill, "cash");
                                                        }}
                                                        className="press h-9 px-3.5 rounded-full bg-ink text-white text-[13px] font-semibold whitespace-nowrap cursor-pointer"
                                                    >
                                                        Mark paid
                                                    </button>
                                                )}
                                                <button
                                                    type="button"
                                                    aria-label={`Copy ${r.customer.name}'s bill link`}
                                                    title="Copy link"
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        copyLink(r.bill);
                                                    }}
                                                    className="press size-9 rounded-full border border-line flex items-center justify-center cursor-pointer"
                                                >
                                                    <Link2 size={16} strokeWidth={1.9} />
                                                </button>
                                            </span>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            )}

            </div>
            </Handoff>

            {!loading && rows.length > 0 && <CollectionsReport month={month} bills={monthBills} customerOf={customerOf} money={money} t={t} plans={plans} />}

            {selected && business && (
                <BillPreviewSheet
                    key={selected.bill.id}
                    bill={selected.bill}
                    customer={selected.customer}
                    business={business}
                    methods={methods}
                    onClose={() => setSelectedId(null)}
                    onMarkPaid={onMarkPaid}
                    onReminded={(id, at) => patchBill(id, { reminded_at: at })}
                    onReverse={onReverse}
                    onConfirmClaim={onConfirmClaim}
                    onRejectClaim={onRejectClaim}
                    onSetExtras={setExtras}
                    toast={(m) => show(m)}
                />
            )}

            {run && business && (
                <ReminderRun
                    title={run.title}
                    items={run.items}
                    business={business}
                    onClose={() => setRun(null)}
                    onReminded={(id, at) => patchBill(id, { reminded_at: at })}
                />
            )}

            <Toast toast={toast} onDone={clear} />
        </main>
    );
}
