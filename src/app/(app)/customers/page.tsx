"use client";
import { memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, Search, Upload } from "lucide-react";
import CustomerSheet from "@/components/CustomerSheet";
import StatusPill from "@/components/StatusPill";
import Toast, { type ToastData } from "@/components/Toast";
import { useBusiness } from "@/lib/business";
import { useType } from "@/lib/useType";
import { useGradual } from "@/lib/useGradual";
import { useWide } from "@/lib/useWide";
import { usePlans } from "@/lib/plans";
import { detailLine, isSuspended } from "@/lib/customer-info";
import { leftToPay, type Payment } from "@/lib/payments";
import { supabase } from "@/lib/supabase";
import { useBillActions } from "@/lib/useBills";
import { collectedText, receiptAction, rejectedAction } from "@/lib/wa-actions";
import { formatPhone } from "@/lib/phone";
import { avatarTone, kindStyle, pill, type Kind } from "@/lib/status";
import {
    addMonths,
    addedSince,
    billBadge,
    billStatus,
    ensureMonthBills,
    formatRs,
    initials,
    monthLabel,
    monthStart,
    type Bill,
    type Customer,
} from "@/lib/bills";

type Filter = "all" | Kind;

type Row = {
    c: Customer;
    bill?: Bill;
    kind?: Kind;
    /** pill text, e.g. "Due 25 Dec" */
    label?: string;
    /** the 4 months before this one, oldest first */
    past: { month: string; bill?: Bill }[];
};

const filters: { value: Filter; label: string }[] = [
    { value: "all", label: "All" },
    { value: "verify", label: "Verify" },
    { value: "paid", label: "Paid" },
    { value: "partial", label: "Partial" },
    { value: "due", label: "Due" },
    { value: "late", label: "Late" },
    { value: "suspended", label: "Suspended" },
];

// stronger than the pastel pills, so the small dots read on white
const dotColor: Record<Kind | "none", string> = {
    paid: "bg-[#34C76F]",
    verify: "bg-[#5AA9E6]",
    partial: "bg-[#E5B83B]",
    due: "bg-[#E5B83B]",
    late: "bg-[#E4572E]",
    suspended: "bg-ink",
    none: "bg-[#E8E8E4]",
};

function MonthDots({ past, dueDay }: { past: Row["past"]; dueDay: number }) {
    const dots = past.map(({ month, bill }) => ({ month, kind: bill ? billStatus(bill, dueDay) : ("none" as const) }));
    const label = dots
        .map(({ month, kind }) => `${monthLabel(month, { month: "short" })} ${kind === "none" ? "no bill" : kindStyle[kind].label.toLowerCase()}`)
        .join(", ");
    return (
        <span className="flex gap-1" role="img" aria-label={`Last 4 months: ${label}`} title={label}>
            {dots.map(({ month, kind }) => (
                <span key={month} className={`size-2.5 rounded-full ${dotColor[kind]}`} />
            ))}
        </span>
    );
}

/** This month's pill, or "Starts Jan" for someone whose billing begins later. */
function RowPill({ r, month }: { r: Row; month: string }) {
    if (r.kind) return <StatusPill kind={r.kind} label={r.label} />;
    if (r.c.bill_from && r.c.bill_from > month)
        return <span className={`${pill} bg-mist text-muted`}>Starts {monthLabel(r.c.bill_from, { month: "short" })}</span>;
    return null;
}

function Avatar({ name, kind, size = "size-11" }: { name: string; kind?: Kind; size?: string }) {
    return (
        <span className={`${size} shrink-0 rounded-full ${kind ? avatarTone(kind) : "bg-mist"} flex items-center justify-center text-[13px] font-semibold`}>
            {initials(name)}
        </span>
    );
}

type PhoneRowProps = {
    r: Row;
    i: number;
    line: string;
    amount: number;
    month: string;
    dueDay: number;
    /** just added: lit up for a moment */
    fresh: boolean;
    onOpen: (customerId: string) => void;
};

/** One customer on the phone. Rendered again only when something shown on it changed. */
const PhoneRow = memo(
    function PhoneRow({ r, i, line, amount, month, dueDay, fresh, onOpen }: PhoneRowProps) {
        return (
            <li className={`list-row -mx-3 px-3 ${i < 8 ? "in" : ""}`} style={i < 8 ? { animationDelay: `${i * 10}ms` } : undefined}>
                <button
                    type="button"
                    onClick={() => onOpen(r.c.id)}
                    className={`row press relative isolate w-[calc(100%+24px)] -mx-3 px-3 rounded-2xl flex items-center gap-3 py-3 text-left cursor-pointer ${i ? "border-t border-line" : ""}`}
                >
                    {fresh && <span aria-hidden className="flash" />}
                    <Avatar name={r.c.name} kind={r.kind} />
                    <span className="flex-1 min-w-0">
                        <span className="flex items-center gap-2 min-w-0">
                            <span className="text-base font-semibold truncate">{r.c.name}</span>
                            <RowPill r={r} month={month} />
                        </span>
                        {line && <span className="block text-[13px] text-muted truncate">{line}</span>}
                    </span>
                    <span className="flex flex-col items-end gap-1.5">
                        <span className="text-[15px] font-bold tabular-nums whitespace-nowrap">{formatRs(amount)}</span>
                        <MonthDots past={r.past} dueDay={dueDay} />
                    </span>
                </button>
            </li>
        );
    },
    (a, b) =>
        a.r.c === b.r.c &&
        a.r.kind === b.r.kind &&
        a.r.label === b.r.label &&
        a.r.past.every((p, n) => p.bill === b.r.past[n].bill && p.month === b.r.past[n].month) &&
        a.i === b.i &&
        a.line === b.line &&
        a.amount === b.amount &&
        a.month === b.month &&
        a.dueDay === b.dueDay &&
        a.fresh === b.fresh &&
        a.onOpen === b.onOpen,
);

const PhoneList = memo(function PhoneList({
    rows,
    highlight,
    lineOf,
    amountOf,
    ...rest
}: { rows: Row[]; highlight: string | null; lineOf: (c: Customer) => string; amountOf: (r: Row) => number } & Pick<PhoneRowProps, "month" | "dueDay" | "onOpen">) {
    const shown = useGradual(rows.length);
    return (
        <ul className="mt-3">
            {rows.slice(0, shown).map((r, i) => (
                <PhoneRow key={r.c.id} r={r} i={i} line={(r.bill && addedSince(r.bill)) || lineOf(r.c)} amount={amountOf(r)} fresh={highlight === r.c.id} {...rest} />
            ))}
        </ul>
    );
});

function EmptyState() {
    const t = useType();
    const tiles = ["bg-sky", "bg-mint", "bg-butter", "bg-coral", "bg-ink", "bg-mist"];
    return (
        <div className="in mt-14 lg:mt-20 flex flex-col items-center text-center">
            <div className="grid grid-cols-3 gap-2.5 -rotate-6" aria-hidden>
                {tiles.map((t, i) => (
                    <span
                        key={t}
                        className={`in size-16 rounded-[20px] ${t} flex items-center justify-center ${i === 1 ? "translate-y-3" : ""} ${i === 4 ? "-translate-y-3" : ""}`}
                        style={{ animationDelay: `${30 + i * 20}ms` }}
                    >
                        {t === "bg-ink" && <Plus size={26} strokeWidth={2} className="text-white" />}
                    </span>
                ))}
            </div>
            <h2 className="mt-12 text-2xl font-bold tracking-tight">No {t.people.toLowerCase()} yet</h2>
            <p className="mt-2 max-w-[300px] text-[15px] text-muted">Add the people who pay you every month. Their bill for this month is made for you.</p>
            <Link
                href="/customers/new"
                className="press mt-7 h-14 px-8 rounded-full bg-ink text-white text-base font-semibold flex items-center gap-2"
            >
                <Plus size={18} strokeWidth={2.2} /> Add your first {t.person.toLowerCase()}
            </Link>
            <Link href="/customers/import" className="press mt-3 h-14 px-8 rounded-full bg-mist text-base font-semibold flex items-center gap-2">
                <Upload size={18} strokeWidth={2.1} aria-hidden /> Import from Excel or CSV
            </Link>
        </div>
    );
}

export default function CustomersPage() {
    const router = useRouter();
    const { business } = useBusiness();
    const t = useType();
    const { plans } = usePlans();
    const settings = business?.settings;
    const lineOf = useCallback((c: Customer) => detailLine(t, c, plans, settings), [t, plans, settings]);
    const khata = t.billing === "khata";
    /** the regular fee; milk has none, so this month's running khata */
    const amountOf = useCallback((r: Row) => (khata ? (r.bill?.amount ?? 0) : r.c.monthly_fee), [khata]);
    const wide = useWide();
    const [customers, setCustomers] = useState<Customer[] | null>(null);
    const [bills, setBills] = useState<Bill[]>([]);
    const [error, setError] = useState("");
    const [query, setQuery] = useState("");
    // typing stays quick: the list catches up a moment later
    const search = useDeferredValue(query);
    const [filter, setFilter] = useState<Filter>("all");
    const [highlight, setHighlight] = useState<string | null>(null);
    const [toast, setToast] = useState<ToastData | null>(null);
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const toastCount = useRef(0);
    const month = monthStart();
    const dueDay = business?.due_day ?? 5;

    const load = useCallback(async () => {
        if (!business) return;
        try {
            await ensureMonthBills(business);
            const [c, b] = await Promise.all([
                supabase.from("customers").select("*").eq("business_id", business.id).eq("active", true).order("name"),
                supabase.from("bills").select("*").eq("business_id", business.id).gte("month", addMonths(month, -4)).lte("month", addMonths(month, 1)),
            ]);
            if (c.error) throw c.error;
            if (b.error) throw b.error;
            setError("");
            setCustomers(c.data as Customer[]);
            setBills(b.data as Bill[]);
        } catch {
            setError("Couldn't load this list. Check your internet and try again.");
        }
    }, [business, month]);

    useEffect(() => {
        // fetch on mount; load only sets state after the network calls return
        // eslint-disable-next-line react-hooks/set-state-in-effect
        load();
    }, [load]);

    // /customers?filter=late (from Home) preselects a chip
    useEffect(() => {
        const f = new URLSearchParams(window.location.search).get("filter");
        if (f !== "paid" && f !== "verify" && f !== "due" && f !== "late") return;
        const raf = requestAnimationFrame(() => setFilter(f));
        return () => cancelAnimationFrame(raf);
    }, []);

    // /customers?open=<id> (from a notification): open that customer's sheet once the list is in
    useEffect(() => {
        const id = new URLSearchParams(window.location.search).get("open");
        if (!id) return;
        router.replace("/customers", { scroll: false });
        const raf = requestAnimationFrame(() => setSelectedId(id));
        return () => cancelAnimationFrame(raf);
    }, [router]);

    // /customers?imported=42 after an import
    useEffect(() => {
        const n = Number(new URLSearchParams(window.location.search).get("imported"));
        if (!n) return;
        router.replace("/customers", { scroll: false });
        const raf = requestAnimationFrame(() => showToast(`${n} ${n === 1 ? t.person.toLowerCase() : t.people.toLowerCase()} imported`));
        return () => cancelAnimationFrame(raf);
        // once, on arrival
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [router]);

    // /customers?added=<id> after saving a new customer: highlight that row for a moment
    useEffect(() => {
        const id = new URLSearchParams(window.location.search).get("added");
        if (!id) return;
        router.replace("/customers", { scroll: false });
        const on = requestAnimationFrame(() => setHighlight(id));
        const off = setTimeout(() => setHighlight(null), 2600);
        return () => {
            cancelAnimationFrame(on);
            clearTimeout(off);
        };
    }, [router]);

    const rows: Row[] = useMemo(() => {
        const byCustomer = new Map<string, Map<string, Bill>>();
        for (const b of bills) {
            if (!byCustomer.has(b.customer_id)) byCustomer.set(b.customer_id, new Map());
            byCustomer.get(b.customer_id)!.set(b.month, b);
        }
        const pastMonths = [4, 3, 2, 1].map((n) => addMonths(month, -n));
        return (customers ?? []).map((c) => {
            const mine = byCustomer.get(c.id);
            // gym: the open renewal may be from an earlier month; ISP: the oldest unpaid month first
            const open = t.billing === "period" || t.billing === "advance" ? [...(mine?.values() ?? [])].filter((b) => b.status !== "paid").sort((a, b) => a.month.localeCompare(b.month))[0] : undefined;
            const bill = open ?? mine?.get(month);
            const badge = isSuspended(t, c, business?.settings) ? { kind: "suspended" as const, label: "Suspended" } : bill ? billBadge(bill, dueDay) : undefined;
            return {
                c,
                bill,
                kind: badge?.kind,
                label: badge?.label,
                past: pastMonths.map((m) => ({ month: m, bill: mine?.get(m) })),
            };
        });
    }, [customers, bills, month, dueDay, t, business?.settings]);

    const counts = useMemo(() => {
        const n: Record<Filter, number> = { all: rows.length, paid: 0, verify: 0, partial: 0, due: 0, late: 0, suspended: 0 };
        for (const r of rows) if (r.kind) n[r.kind]++;
        return n;
    }, [rows]);

    const visible = useMemo(() => {
        const q = search.trim().toLowerCase();
        const qDigits = q.replace(/\D/g, "");
        return rows.filter((r) => {
            if (filter !== "all" && r.kind !== filter) return false;
            if (!q) return true;
            if (r.c.name.toLowerCase().includes(q)) return true;
            if (lineOf(r.c).toLowerCase().includes(q)) return true;
            return qDigits.length > 0 && (r.c.phone ?? "").replace(/\D/g, "").includes(qDigits);
        });
    }, [rows, filter, search, lineOf]);

    function showToast(message: string, action?: ToastData["action"], extra?: ToastData["extra"]) {
        toastCount.current += 1;
        setToast({ id: toastCount.current, message, action, extra });
    }

    const patchBill = useCallback((id: string, patch: Partial<Bill>) => {
        setBills((bs) => bs.map((b) => (b.id === id ? { ...b, ...patch } : b)));
    }, []);
    const actions = useBillActions(
        patchBill,
        (b) => customers?.find((c) => c.id === b.customer_id),
        (c) => setCustomers((cs) => (cs ?? []).map((x) => (x.id === c.id ? c : x))),
    );

    async function undo(bill: Bill) {
        if (!(await actions.restore(bill))) showToast("Couldn't undo. Try again.");
    }

    async function markPaid(bill: Bill, via = "cash", opts?: { amount?: number; collectedBy?: string | null }) {
        if (await actions.markPaid(bill, via, opts)) showToast(collectedText(bill, opts?.amount), { label: "Undo", onClick: () => undo(bill) }, receiptAction(business, customers?.find((c) => c.id === bill.customer_id), bill, opts?.amount ?? leftToPay(bill)));
        else showToast("Couldn't save the payment. Try again.");
    }

    async function reversePaid(bill: Bill, payment?: Payment) {
        const ok = await actions.reversePaid(bill, payment);
        if (ok) showToast("Payment reversed");
        return ok;
    }

    async function onConfirmClaim(bill: Bill) {
        const ok = await actions.confirmClaim(bill);
        if (ok) showToast("Confirmed paid", { label: "Undo", onClick: () => undo(bill) }, receiptAction(business, customers?.find((c) => c.id === bill.customer_id), bill, actions.collected(bill)));
        else showToast("Couldn't confirm. Try again.");
        return ok;
    }

    async function onRejectClaim(bill: Bill) {
        const ok = await actions.rejectClaim(bill);
        if (ok) showToast("Marked not received", rejectedAction(business, customers?.find((c) => c.id === bill.customer_id), bill));
        else showToast("Couldn't save. Try again.");
        return ok;
    }

    function onSaved(c: Customer, billAmount?: number) {
        setCustomers((cs) => (cs ?? []).map((x) => (x.id === c.id ? c : x)));
        const bill = rows.find((r) => r.c.id === c.id)?.bill;
        if (bill && billAmount !== undefined) patchBill(bill.id, { amount: billAmount });
        showToast("Saved");
    }

    function onStopped(id: string) {
        const name = customers?.find((c) => c.id === id)?.name;
        setSelectedId(null);
        setCustomers((cs) => (cs ?? []).filter((c) => c.id !== id));
        showToast(name ? `Stopped billing ${name.split(" ")[0]}` : "Stopped billing");
    }

    function onDeleted(id: string) {
        setSelectedId(null);
        setCustomers((cs) => (cs ?? []).filter((c) => c.id !== id));
        setBills((bs) => bs.filter((b) => b.customer_id !== id));
        showToast("Customer deleted");
    }

    const selected = rows.find((r) => r.c.id === selectedId);
    const loading = customers === null && !error;
    const empty = customers !== null && customers.length === 0;

    return (
        <main className="px-5 pt-[calc(var(--sat)+16px)] lg:pt-10">
            <header className="in flex items-baseline gap-2 lg:gap-3">
                {/* "Households" and "Subscribers" are long: smaller on phones, so both buttons fit (the count is on the All chip too) */}
                <h1 className={`${t.people.length > 8 ? "text-[27px]" : "text-[34px] max-[380px]:text-[27px]"} lg:text-[40px] font-bold tracking-[-1.6px]`}>{t.people}</h1>
                {customers && customers.length > 0 && (
                    <span className="max-[420px]:hidden text-[17px] font-semibold text-muted tabular-nums">{customers.length}</span>
                )}
                <div className="self-center ml-auto flex items-center gap-1.5 lg:gap-2">
                    <Link href="/customers/import" className="press h-10 pl-3 pr-3.5 lg:pl-3.5 lg:pr-4 rounded-full border border-line text-[14px] font-semibold flex items-center gap-1.5">
                        <Upload size={16} strokeWidth={2.1} aria-hidden /> Import
                    </Link>
                    <Link href="/customers/new" aria-label={`Add ${t.person.toLowerCase()}`} className="press h-10 pl-2.5 pr-3.5 lg:pl-3 lg:pr-4 rounded-full bg-ink text-white text-[14px] font-semibold flex items-center gap-1.5">
                        <Plus size={17} strokeWidth={2.2} aria-hidden /> Add
                    </Link>
                </div>
            </header>

            {error && (
                <div className="mt-6 flex flex-col items-start gap-3">
                    <p role="alert" className="text-[15px] font-medium text-late">{error}</p>
                    <button onClick={() => { setError(""); load(); }} className="press h-11 px-5 rounded-full bg-ink text-white text-[15px] font-semibold cursor-pointer">
                        Try again
                    </button>
                </div>
            )}

            {loading && (
                <div className="mt-6 flex flex-col gap-3" aria-label="Loading customers" role="status">
                    {[0, 1, 2, 3, 4].map((i) => (
                        <div key={i} className="pulse h-16 rounded-[22px] bg-mist" style={{ animationDelay: `${i * 120}ms` }} />
                    ))}
                </div>
            )}

            {empty && <EmptyState />}

            {customers && customers.length > 0 && (
                <>
                    <div className="in mt-4 flex flex-col lg:flex-row-reverse lg:items-center gap-3" style={{ animationDelay: "20ms" }}>
                        <label className="relative lg:ml-auto lg:w-[220px] xl:w-[260px] shrink-0">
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
                        <div className="no-scrollbar -mx-5 px-5 lg:mx-0 lg:px-0 flex gap-2 overflow-x-auto" role="group" aria-label="Filter by this month's status">
                            {filters.map((f) => {
                                const on = filter === f.value;
                                // Partial only shows up once someone has paid part
                                // Partial, Verify and Suspended only show up when there's something in them
                                if ((f.value === "partial" || f.value === "verify" || f.value === "suspended") && filter !== f.value && !counts[f.value]) return null;
                                // Suspended is for gyms and ISPs
                                if (f.value === "suspended" && t.billing !== "period" && t.billing !== "advance") return null;
                                const tone = on ? (f.value === "all" ? "bg-ink text-white border-ink" : `${kindStyle[f.value].bg} ${kindStyle[f.value].text} border-transparent`) : "bg-white text-ink border-line";
                                return (
                                    <button
                                        key={f.value}
                                        type="button"
                                        aria-pressed={on}
                                        onClick={() => setFilter(f.value)}
                                        className={`press h-10 shrink-0 px-4 rounded-full border text-[14px] font-semibold flex items-center gap-1.5 cursor-pointer transition-colors duration-250 ease-ios ${tone}`}
                                    >
                                        {f.value === "late" && (t.billing === "period" || t.billing === "advance") ? "Expired" : f.label}
                                        <span className={`tabular-nums ${on ? "opacity-70" : "text-muted"}`}>{counts[f.value]}</span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {visible.length === 0 && (
                        <p className="mt-10 text-center text-[15px] text-muted">No one matches. Try another name or filter.</p>
                    )}

                    {/* phone: list */}
                    {!wide && <PhoneList rows={visible} highlight={highlight} lineOf={lineOf} amountOf={amountOf} month={month} dueDay={dueDay} onOpen={setSelectedId} />}

                    {/* laptop: table */}
                    {wide && visible.length > 0 && (
                        <div className="in mt-5 rounded-[28px] border border-line p-2" style={{ animationDelay: "40ms" }}>
                            <table className="w-full text-left border-separate border-spacing-0">
                                <thead>
                                    <tr className="text-[13px] text-muted">
                                        <th className="font-semibold h-10 pl-4">Name</th>
                                        <th className="font-semibold">{t.key === "other" ? "Note" : "Details"}</th>
                                        <th className="font-semibold">Phone</th>
                                        <th className="font-semibold text-right pr-6">{khata ? "Bill so far" : t.charge === "fee" ? "Fee" : "Bill"}</th>
                                        <th className="font-semibold">This month</th>
                                        <th className="font-semibold">Last 4 months</th>
                                        <th className="w-[120px]"><span className="sr-only">Actions</span></th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {visible.map((r) => {
                                        const unpaid = r.bill && r.bill.status !== "paid" && r.kind !== "paid";
                                        const added = r.bill && addedSince(r.bill);
                                        return (
                                            <tr
                                                key={r.c.id}
                                                tabIndex={0}
                                                onClick={() => setSelectedId(r.c.id)}
                                                onKeyDown={(e) => e.key === "Enter" && setSelectedId(r.c.id)}
                                                className={`row group cursor-pointer outline-none focus-visible:bg-mist ${highlight === r.c.id ? "bg-mint" : ""}`}
                                            >
                                                <td className="h-[64px] pl-4 rounded-l-2xl border-t border-line group-first:border-transparent">
                                                    <span className="flex items-center gap-3 min-w-0">
                                                        <Avatar name={r.c.name} kind={r.kind} size="size-9" />
                                                        <span className="text-[15px] font-semibold truncate max-w-[200px]">{r.c.name}</span>
                                                    </span>
                                                </td>
                                                <td className="border-t border-line group-first:border-transparent text-[14px] text-muted">
                                                    <span className="block truncate max-w-[220px]">{lineOf(r.c) || "—"}</span>
                                                    {added && <span className="block text-[13px] tabular-nums">{added}</span>}
                                                </td>
                                                <td className="border-t border-line group-first:border-transparent text-[14px] text-muted tabular-nums whitespace-nowrap">{formatPhone(r.c.phone) || "—"}</td>
                                                <td className="border-t border-line group-first:border-transparent text-[15px] font-semibold tabular-nums text-right pr-6 whitespace-nowrap">{formatRs(amountOf(r))}</td>
                                                <td className="border-t border-line group-first:border-transparent pr-3"><RowPill r={r} month={month} /></td>
                                                <td className="border-t border-line group-first:border-transparent"><MonthDots past={r.past} dueDay={dueDay} /></td>
                                                <td className="pr-3 rounded-r-2xl border-t border-line group-first:border-transparent text-right">
                                                    {unpaid && (
                                                        <button
                                                            type="button"
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                markPaid(r.bill!);
                                                            }}
                                                            className="press h-9 px-4 rounded-full bg-ink text-white text-[13px] font-semibold whitespace-nowrap cursor-pointer"
                                                        >
                                                            Mark paid
                                                        </button>
                                                    )}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </>
            )}

            {selected && (
                <CustomerSheet
                    key={selected.c.id}
                    customer={selected.c}
                    bill={selected.bill}
                    dueDay={dueDay}
                    onClose={() => setSelectedId(null)}
                    onMarkPaid={markPaid}
                    onSaved={onSaved}
                    onStopped={onStopped}
                    onReload={load}
                    onReverse={reversePaid}
                    onConfirmClaim={onConfirmClaim}
                    onRejectClaim={onRejectClaim}
                    onDeleted={onDeleted}
                />
            )}

            <Toast toast={toast} onDone={() => setToast(null)} />
        </main>
    );
}
