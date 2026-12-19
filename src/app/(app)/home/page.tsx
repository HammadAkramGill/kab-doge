"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { TriangleAlert, Clock, Check, Plus, MessageCircle, Link2, Route, type LucideIcon } from "lucide-react";
import Logo from "@/components/Logo";
import BellButton from "@/components/BellButton";
import CustomerSheet from "@/components/CustomerSheet";
import MonthSwitcher from "@/components/MonthSwitcher";
import PersonRow from "@/components/PersonRow";
import PickSheet from "@/components/PickSheet";
import ReminderRun, { type ReminderItem } from "@/components/ReminderRun";
import Toast from "@/components/Toast";
import { useBills } from "@/lib/useBills";
import { leftToPay, paidSoFar, type Payment } from "@/lib/payments";
import { useMonthPayments } from "@/lib/useMonthPayments";
import { useLive } from "@/lib/live";
import { useType } from "@/lib/useType";
import type { Activity } from "@/lib/activity";
import { eventLook } from "@/lib/activity-view";
import { expiryText } from "@/lib/billing";
import { useToast } from "@/lib/useToast";
import { collectedText, receiptAction, rejectedAction } from "@/lib/wa-actions";
import { type Kind } from "@/lib/status";
import { billStatus, formatRs, hasOpenClaim, initials, isSettled, isToday, monthLabel, paidViaLabel, recentMonths, timeAgo, type Bill, type Customer } from "@/lib/bills";

function Dot({ color, text }: { color: string; text: string }) {
    return (
        <span className="flex items-center gap-1.5">
            <span className="size-2 rounded-[3px]" style={{ background: color }} />
            {text}
        </span>
    );
}

/** 90000 → "Rs 90k", 2500 → "Rs 2.5k" */
function shortRs(n: number) {
    if (n < 1000) return formatRs(n);
    return `Rs ${Number((n / 1000).toFixed(1)).toLocaleString("en-US")}k`;
}

/** The line under the name in Just now: how and when. */
function justNowSub(a: Activity, now: Date) {
    const via = paidViaLabel(typeof a.meta?.via === "string" ? a.meta.via : null);
    const when = timeAgo(a.created_at, now);
    const what: Record<Activity["kind"], string> = {
        claimed: "Says paid",
        paid: "",
        verified: "",
        rejected: "Payment not found",
        reversed: "Payment taken back",
        reminded: "Reminder sent",
        customer_added: "",
        customer_edited: "Details changed",
        customer_stopped: "Billing stopped",
        customer_deleted: "",
    };
    return [what[a.kind], a.kind === "paid" || a.kind === "verified" || a.kind === "claimed" ? via : "", when].filter(Boolean).join(" · ");
}

export default function HomePage() {
    const { business, current, customers, customerById, bills, error, loading, reload, patchBill, patchCustomer, removeCustomer, markPaid, restore, reversePaid, confirmClaim, rejectClaim, collected } = useBills(6);
    const [month, setMonth] = useState(current);
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [run, setRun] = useState<{ title: string; items: ReminderItem[] } | null>(null);
    const [pick, setPick] = useState<"pay" | "share" | null>(null);
    const [now] = useState(() => new Date());
    const { toast, show, clear } = useToast();
    const dueDay = business?.due_day ?? 5;

    const view = useMemo(() => {
        const inMonth = bills.filter((b) => b.month === month);
        const total = inMonth.reduce((s, b) => s + b.amount, 0);
        // part payments count as collected too
        const collected = inMonth.reduce((s, b) => s + paidSoFar(b), 0);
        const by = (k: Kind) => inMonth.filter((b) => billStatus(b, dueDay, now) === k);
        const late = by("late");
        const due = by("due");
        const verify = by("verify");
        const series = recentMonths(6)
            .reverse()
            .map((m) => {
                const mb = bills.filter((b) => b.month === m);
                return {
                    month: m,
                    total: mb.reduce((s, b) => s + b.amount, 0),
                    collected: mb.reduce((s, b) => s + paidSoFar(b), 0),
                };
            });
        return {
            total,
            collected,
            paidCount: by("paid").length,
            late,
            due,
            verify,
            series,
            maxTotal: Math.max(1, ...series.map((s) => s.total)),
        };
    }, [bills, month, dueDay, now]);

    const { latest } = useLive();
    const t = useType();
    // gym and ISP: memberships and connections that run out in the next 7 days
    const plansType = t.billing === "period" || t.billing === "advance";
    const expiring = useMemo(
        () => (plansType ? (customers ?? []).filter((c) => c.active && expiryText(c.paid_until, now)?.soon) : []),
        [plansType, customers, now],
    );
    // "Paid today" across every loaded month
    const paidToday = useMemo(
        () => bills.filter((b) => isSettled(b, now) && isToday(b.paid_at, now)).sort((a, b) => b.paid_at!.localeCompare(a.paid_at!)),
        [bills, now],
    );
    const todayMoney = useMonthPayments(paidToday);
    // parents' "I've paid", oldest first: checked in the order they came in
    const claims = useMemo(() => bills.filter(hasOpenClaim).sort((a, b) => a.claimed_at!.localeCompare(b.claimed_at!)), [bills]);
    const activity = useMemo(() => (latest ?? []).slice(0, 5), [latest]);

    /** this month's bills with their customer, unpaid first by status (late, then due) */
    const withCustomer = (bs: Bill[]) =>
        bs.flatMap((bill) => {
            const customer = customerById.get(bill.customer_id);
            return customer ? [{ bill, customer }] : [];
        });
    const monthItems = useMemo(
        () => withCustomer(bills.filter((b) => b.month === month)).sort((a, b) => a.customer.name.localeCompare(b.customer.name)),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [bills, month, customerById],
    );
    // a milk khata that's paid so far can be paid again once something is added
    const unpaidItems = monthItems.filter((i) => !isSettled(i.bill, now) || leftToPay(i.bill) > 0);
    // no reminders to parents whose payment is waiting to be checked
    const remindItems = unpaidItems.filter((i) => !hasOpenClaim(i.bill) && !isSettled(i.bill, now));
    const claimItems = withCustomer(claims);

    const activeCount = (customers ?? []).filter((c) => c.active).length;
    // nothing to collect yet: no active customers and no bills this month (a stopped customer's paid bill still counts)
    const empty = customers !== null && activeCount === 0 && view.total === 0;
    const pct = view.total ? Math.round((view.collected / view.total) * 100) : 0;
    const toGo = Math.max(0, view.total - view.collected);
    // what came in today, not what those bills add up to
    const inToday = (todayMoney ?? []).filter((m) => isToday(m.at, now)).reduce((s, m) => s + m.amount, 0) || paidToday.reduce((s, b) => s + paidSoFar(b), 0);
    const owed = (bs: Bill[]) => bs.reduce((s, b) => s + leftToPay(b), 0);

    // the sheet shows this month's bill for the customer
    const selected = selectedId ? customerById.get(selectedId) : undefined;
    const selectedBill = selectedId ? bills.find((b) => b.customer_id === selectedId && b.month === current) : undefined;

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

    function onSaved(c: Customer, billAmount?: number) {
        patchCustomer(c);
        if (selectedBill && billAmount !== undefined) patchBill(selectedBill.id, { amount: billAmount });
        show("Saved");
    }

    function onStopped(id: string) {
        const c = customerById.get(id);
        if (c) patchCustomer({ ...c, active: false });
        setSelectedId(null);
        show(c ? `Stopped billing ${c.name.split(" ")[0]}` : "Stopped billing");
    }

    type Need = { key: string; bg: string; Icon: LucideIcon; color: string; title: string; sub: string; cta: string; onClick?: () => void; href?: string };
    const needs: Need[] = [
        {
            key: "late",
            bg: "bg-coral",
            Icon: TriangleAlert,
            color: "text-late",
            title: `${view.late.length} ${plansType ? "expired" : "late"}`,
            sub: view.late.length ? `${formatRs(owed(view.late))} overdue` : "Nothing overdue",
            cta: "Remind all",
            onClick: () => setRun({ title: "Remind late", items: withCustomer(view.late) }),
        },
        {
            key: "due",
            bg: "bg-butter",
            Icon: Clock,
            color: "text-due",
            ...(plansType
                ? {
                      title: `${expiring.length} expiring this week`,
                      sub: expiring.length ? `${formatRs(expiring.reduce((n, c) => n + c.monthly_fee, 0))} in renewals` : "No one runs out this week",
                  }
                : {
                      title: `${view.due.length} due this week`,
                      sub: view.due.length ? `${formatRs(owed(view.due))} coming` : "Nothing waiting",
                  }),
            cta: "View list",
            href: "/customers?filter=due",
        },
        {
            key: "paid",
            bg: "bg-mint",
            Icon: Check,
            color: "text-paid",
            title: `${paidToday.length} paid today`,
            sub: paidToday.length ? `+ ${formatRs(inToday)}` : "No payments yet",
            cta: "See who",
            href: "/customers?filter=paid",
        },
    ];

    const actions: { bg: string; Icon: LucideIcon; label: string; href?: string; onClick?: () => void }[] = [
        { bg: "bg-sky", Icon: Plus, label: "Add", href: "/customers/new" },
        { bg: "bg-mist", Icon: MessageCircle, label: "Remind", onClick: () => setRun({ title: "Send reminders", items: remindItems }) },
        { bg: "bg-mint", Icon: Check, label: "Mark paid", onClick: () => setPick("pay") },
        // milk: today's deliveries matter more than sharing a link
        t.billing === "khata" ? { bg: "bg-butter", Icon: Route, label: "Round", href: "/round" } : { bg: "bg-butter", Icon: Link2, label: "Share", onClick: () => setPick("share") },
    ];

    return (
        <main className="pt-[calc(var(--sat)+16px)] lg:pt-10">
            <header className="in px-5 flex items-center gap-3 relative z-30">
                <span className="lg:hidden size-13 rounded-full bg-mist flex items-center justify-center"><Logo /></span>
                <div className="flex-1 min-w-0">
                    <p className="text-sm text-muted">Salam,</p>
                    <p className="text-[19px] lg:text-3xl font-bold tracking-tight truncate">{business?.name}</p>
                </div>
                <BellButton />
            </header>

            {/* parents say they've paid: check before anything else */}
            {claimItems.length > 0 && (
                <div className="in mx-5 mt-4 rounded-[24px] bg-sky p-3.5 pl-4 flex items-center gap-3" style={{ animationDelay: "10ms" }}>
                    <span className="flex -space-x-2 shrink-0" aria-hidden>
                        {claimItems.slice(0, 3).map(({ bill, customer }, i) => (
                            <span key={bill.id} style={{ zIndex: 3 - i }} className="relative size-9 rounded-full bg-white ring-2 ring-sky flex items-center justify-center text-[12px] font-semibold">
                                {initials(customer.name)}
                            </span>
                        ))}
                    </span>
                    <p className="flex-1 min-w-0 text-[15px] font-semibold leading-tight whitespace-nowrap">
                        {claimItems.length} {claimItems.length === 1 ? "payment" : "payments"} to verify
                        <span className="block text-[13px] font-normal text-ink/60 truncate">
                            {claimItems.map((c) => c.customer.name.split(" ")[0]).join(", ")} {claimItems.length === 1 ? "says they've" : "say they've"} paid
                        </span>
                    </p>
                    <Link href="/verify" className="press shrink-0 h-11 px-4 lg:px-5 rounded-full bg-ink text-white text-[15px] font-semibold flex items-center">
                        Review
                    </Link>
                </div>
            )}

            {error && (
                <div className="mx-5 mt-4 rounded-[22px] bg-coral p-4 flex items-center gap-3">
                    <p role="alert" className="flex-1 text-[15px] font-medium text-late">{error}</p>
                    <button onClick={reload} className="press h-10 px-4 rounded-full bg-ink text-white text-[14px] font-semibold cursor-pointer">Try again</button>
                </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 lg:gap-x-6 lg:gap-y-6 lg:px-5 lg:mt-6">
                {/* Hero card: top on mobile, left column on laptop */}
                <section
                    className="in relative z-20 mx-5 mt-4 lg:m-0 lg:col-start-1 lg:row-start-1 lg:row-span-2 rounded-[30px] bg-ink text-white p-5 lg:p-7 shadow-[0_6px_12px_-8px_rgba(0,0,0,.4)] lg:shadow-[0_24px_44px_-24px_rgba(0,0,0,.55)] flex flex-col"
                    style={{ animationDelay: "30ms" }}
                >
                    <div className="flex justify-between items-center gap-2">
                        <MonthSwitcher month={month} onChange={setMonth} tone="dark" />
                        <span className={`h-8 px-3 rounded-full text-[13px] font-bold flex items-center tabular-nums whitespace-nowrap ${pct > 0 ? "bg-[#4ADE80] text-ink" : "bg-white/10 text-[#A3A3A0]"}`}>
                            {pct}% in
                        </span>
                    </div>

                    {loading ? (
                        <div className="mt-3.5" role="status" aria-label="Loading">
                            <div className="pulse h-[46px] lg:h-[56px] w-[220px] rounded-2xl bg-white/10" />
                            <div className="pulse mt-2 h-5 w-[240px] rounded-full bg-white/10" />
                        </div>
                    ) : (
                        <>
                            <p className="mt-3.5 text-[clamp(40px,9vw,46px)] lg:text-[56px] font-bold tracking-[-2.4px] leading-none tabular-nums whitespace-nowrap">
                                {formatRs(view.collected)}
                            </p>
                            {empty ? (
                                <div className="mt-2 flex items-center justify-between gap-3">
                                    <p className="text-[15px] text-[#A3A3A0]">Add {t.people.toLowerCase()} to start collecting</p>
                                    <Link href="/customers/new" className="press shrink-0 h-9 px-4 rounded-full bg-white text-ink text-[14px] font-semibold flex items-center gap-1.5">
                                        <Plus size={16} strokeWidth={2.2} /> Add customer
                                    </Link>
                                </div>
                            ) : (
                                <p className="mt-1.5 text-[15px] text-[#A3A3A0] tabular-nums">
                                    collected of {formatRs(view.total)} ·{" "}
                                    <span className="text-[#4ADE80] font-semibold whitespace-nowrap">{toGo ? `${formatRs(toGo)} to go` : "all in"}</span>
                                </p>
                            )}
                        </>
                    )}

                    <div className="mt-4 h-[92px] lg:h-auto lg:min-h-[180px] lg:flex-1 flex gap-2" role="img" aria-label={`Collected per month: ${view.series.map((s) => `${monthLabel(s.month, { month: "short" })} ${formatRs(s.collected)} of ${formatRs(s.total)}`).join(", ")}`}>
                        {view.series.map((s, i) => {
                            const on = s.month === month;
                            // outline = that month's total, fill = what was really paid
                            const target = empty || loading ? 0.35 : s.total / view.maxTotal;
                            const fill = s.total ? Math.min(1, s.collected / s.total) : 0;
                            return (
                                <button
                                    key={s.month}
                                    type="button"
                                    tabIndex={-1}
                                    aria-hidden
                                    onClick={() => setMonth(s.month)}
                                    className="flex-1 flex flex-col items-center gap-1.5 cursor-pointer"
                                >
                                    <div className="flex-1 w-full flex items-end">
                                        <div
                                            className={`w-full flex items-end rounded-[10px] border-[1.5px] border-dashed ${on ? "border-[#5A5A57]" : "border-[#333331]"}`}
                                            style={{ height: `${Math.max(target * 100, 8)}%` }}
                                        >
                                            <div
                                                className={`grow-bar w-full rounded-[8.5px] ${on ? "bg-[#4ADE80]" : "bg-[#4ADE80]/30"}`}
                                                style={{ height: `${fill * 100}%`, animationDelay: `${80 + i * 20}ms` }}
                                            />
                                        </div>
                                    </div>
                                    <span className={`text-[11px] font-semibold ${on ? "text-white" : "text-[#8A8A86]"}`}>{monthLabel(s.month, { month: "short" })}</span>
                                </button>
                            );
                        })}
                    </div>
                    <div className="mt-2.5 flex gap-x-2.5 lg:gap-x-3 text-xs text-[#A3A3A0] whitespace-nowrap tabular-nums">
                        <Dot color="#4ADE80" text={`${view.paidCount} paid`} />
                        {view.verify.length > 0 && <Dot color="#8EC5F0" text={`${view.verify.length} verify`} />}
                        <Dot color="#E5B83B" text={`${view.due.length} due`} />
                        <Dot color="#E4572E" text={`${view.late.length} late`} />
                        {/* tight on a phone once "verify" joins the legend */}
                        <span className="ml-auto">
                            <span className={view.verify.length ? "hidden lg:inline" : ""}>- - </span>
                            {shortRs(view.total)}
                            <span className={view.verify.length ? "hidden lg:inline" : ""}> target</span>
                        </span>
                    </div>
                </section>

                {/* Needs you today: swipe on mobile, 3 columns across the bottom on laptop */}
                <section className="lg:col-span-2 lg:row-start-3">
                    <div className="in mx-5 lg:mx-0 mt-5 lg:mt-0 mb-2.5 flex justify-between items-baseline" style={{ animationDelay: "100ms" }}>
                        <h2 className="text-xl font-bold tracking-tight">Needs you today</h2>
                        <span className="text-sm text-muted lg:hidden">Swipe</span>
                    </div>
                    <div className="no-scrollbar flex lg:grid lg:grid-cols-3 gap-2.5 lg:gap-4 overflow-x-auto lg:overflow-visible snap-x snap-mandatory px-5 lg:px-0 scroll-px-5">
                        {needs.map(({ key, bg, Icon, color, title, sub, cta, href, onClick }, i) => {
                            const cls = `in press well snap-start shrink-0 w-[196px] lg:w-auto h-[136px] lg:h-[150px] rounded-[26px] ${bg} p-4 lg:p-5 flex flex-col justify-between text-left cursor-pointer`;
                            const body = (
                                <>
                                <span className="flex justify-between items-center">
                                    <span className={`size-10 rounded-full bg-white flex items-center justify-center ${color}`}><Icon size={19} strokeWidth={1.9} /></span>
                                    <span className="text-[13px] font-semibold underline underline-offset-[3px]">{cta}</span>
                                </span>
                                <span>
                                    <span className="block text-xl font-bold tracking-tight tabular-nums">{title}</span>
                                    <span className="block text-sm text-muted tabular-nums">{sub}</span>
                                </span>
                                </>
                            );
                            const style = { animationDelay: `${100 + i * 20}ms` };
                            return href ? (
                                <Link key={key} href={href} className={cls} style={style}>{body}</Link>
                            ) : (
                                <button key={key} type="button" disabled={loading} onClick={onClick} className={cls} style={style}>{body}</button>
                            );
                        })}
                    </div>
                </section>

                {/* Quick actions: right column on laptop */}
                <div className="mx-5 mt-5 lg:m-0 lg:col-start-2 lg:row-start-1 grid grid-cols-4 lg:gap-3 lg:rounded-[28px] lg:bg-white lg:border lg:border-line lg:p-5 lg:content-center">
                    {actions.map(({ bg, Icon, label, href, onClick }, i) => {
                        const cls = "in press flex flex-col items-center gap-2 text-[13px] font-semibold cursor-pointer";
                        const style = { animationDelay: `${120 + i * 15}ms` };
                        const body = (
                            <>
                                <span className={`well size-[62px] rounded-[22px] ${bg} flex items-center justify-center`}>
                                    <Icon size={22} strokeWidth={1.8} />
                                </span>
                                {label}
                            </>
                        );
                        return href ? (
                            <Link key={label} href={href} className={cls} style={style}>{body}</Link>
                        ) : (
                            // not before the bills are in: they'd say everyone has paid
                            <button key={label} type="button" disabled={loading} onClick={onClick} className={cls} style={style}>{body}</button>
                        );
                    })}
                </div>

                {/* Just now: right column on laptop */}
                <section className="in mx-5 mt-5 lg:m-0 lg:col-start-2 lg:row-start-2 lg:rounded-[28px] lg:border lg:border-line lg:p-5" style={{ animationDelay: "210ms" }}>
                    <h2 className="text-[15px] font-bold">Just now</h2>
                    {loading || latest === null ? (
                        <div className="mt-2 flex flex-col gap-2">
                            {[0, 1, 2].map((i) => (
                                <div key={i} className="pulse h-12 rounded-2xl bg-mist" style={{ animationDelay: `${i * 120}ms` }} />
                            ))}
                        </div>
                    ) : activity.length === 0 ? (
                        <p className="mt-2 py-3 text-[15px] text-muted">Payments and reminders will show up here.</p>
                    ) : (
                        <div className="mt-0.5">
                            {activity.map((a, i) => {
                                const customer = a.customer_id ? customerById.get(a.customer_id) : undefined;
                                return (
                                    <PersonRow
                                        key={a.id}
                                        first={i === 0}
                                        name={a.title}
                                        event={eventLook(a)}
                                        sub={justNowSub(a, now)}
                                        // a stopped or deleted customer has no sheet to open
                                        onClick={customer?.active ? () => setSelectedId(customer.id) : undefined}
                                    />
                                );
                            })}
                        </div>
                    )}
                </section>
            </div>

            {selected && (
                <CustomerSheet
                    key={selected.id}
                    customer={selected}
                    bill={selectedBill}
                    dueDay={dueDay}
                    onClose={() => setSelectedId(null)}
                    onMarkPaid={onMarkPaid}
                    onSaved={onSaved}
                    onStopped={onStopped}
                    onReload={reload}
                    onReverse={onReverse}
                    onConfirmClaim={onConfirmClaim}
                    onRejectClaim={onRejectClaim}
                    onDeleted={(id) => {
                        setSelectedId(null);
                        removeCustomer(id);
                        show("Customer deleted");
                    }}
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

            {pick && business && (
                <PickSheet
                    mode={pick}
                    items={pick === "pay" ? unpaidItems : monthItems}
                    business={business}
                    onClose={() => setPick(null)}
                    onPay={onMarkPaid}
                    onShared={(r) => show(r === "copied" ? "Link copied" : "Couldn't copy the link")}
                />
            )}

            <Toast toast={toast} onDone={clear} />
        </main>
    );
}
