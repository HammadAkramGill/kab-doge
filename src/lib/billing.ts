import { supabase } from "./supabase";
import { addMonths, monthStart, type Bill, type Breakdown, type Customer, type Extra } from "./bills";
import { ADVANCE_DAYS, billingCycle, readVacations, typeConfig, unitLabel, type BusinessSettings } from "./business-types";
import { billPayments } from "./payments";
import type { Plan } from "./plans";

/** Billing per business type. Pure parts first (easy to reason about), then the Supabase parts. */

const pad = (n: number) => String(n).padStart(2, "0");
/** Local date as "YYYY-MM-DD". */
export function isoDay(d: Date) {
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function parseDay(iso: string) {
    const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
    return new Date(y, m - 1, d);
}
export function addDays(iso: string, n: number) {
    const d = parseDay(iso);
    d.setDate(d.getDate() + n);
    return isoDay(d);
}
/** Last day of the month "YYYY-MM-01". */
export function monthEnd(month: string) {
    return addDays(addMonths(month, 1), -1);
}
/** The same day n months later, kept inside short months: 31 Jan + 1 → 28 Feb. */
function addMonthsToDay(iso: string, n: number) {
    const d = parseDay(iso);
    const target = new Date(d.getFullYear(), d.getMonth() + n, 1);
    const last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
    target.setDate(Math.min(d.getDate(), last));
    return isoDay(target);
}

/** What a new bill should hold; null = no bill for this month. */
export type BillPlan = { month: string; amount: number; breakdown: Breakdown; period_end: string | null; discount?: number };

const extrasTotal = (x: Extra[] | null | undefined) => (x ?? []).reduce((n, e) => n + (Number(e.amount) || 0), 0);

type Ctx = { type: string | null | undefined; settings: BusinessSettings | null | undefined; dueDay: number; plans: Plan[]; today: Date };

function planOf(c: Customer, plans: Plan[]) {
    return c.plan_id ? plans.find((p) => p.id === c.plan_id) : undefined;
}
function addonsTotal(c: Customer) {
    return (c.details?.addons ?? []).reduce((s, a) => s + (a.price || 0), 0);
}

/**
 * Tuition and vans: how a month's fee changes with school breaks. Days are counted by the calendar:
 * "none" charges only for school days (fee × school days / days in the month), "half" counts vacation
 * days at 50%, "full" ignores breaks. Rounded to the nearest Rs 10. Null = the month is all vacation
 * and vacation days aren't charged, so there's no bill.
 */
export function vacationFee(base: number, month: string, settings: BusinessSettings | null | undefined, c?: Pick<Customer, "details"> | null) {
    const { breaks, charge } = readVacations(settings);
    if (charge === "full" || c?.details?.vacation_full === true || !breaks.length) return { amount: base };
    const last = monthEnd(month);
    const total = Number(last.slice(8, 10));
    let off = 0;
    const byName = new Map<string, number>();
    for (let day = month; day <= last; day = addDays(day, 1)) {
        const hit = breaks.find((v) => v.start <= day && day <= v.end);
        if (!hit) continue;
        off++;
        byName.set(hit.name, (byName.get(hit.name) ?? 0) + 1);
    }
    if (!off) return { amount: base };
    const school = total - off;
    if (charge === "none" && school === 0) return null;
    const share = charge === "none" ? school / total : (school + off / 2) / total;
    const amount = Math.round((base * share) / 10) * 10;
    // the break that takes most of the month names it
    const name = [...byName.entries()].sort((x, y) => y[1] - x[1])[0][0];
    return { amount, vacation: { school_days: school, vacation_days: off, vacation_charge: charge, vacation_name: name, vacation_fee: amount } };
}

/** Monthly fee (tuition, van, other), less vacation days where the business has breaks. */
function monthlyBill(c: Customer, month: string, ctx: Ctx): BillPlan | null {
    const base = c.monthly_fee;
    if (!typeConfig(ctx.type).vacations) return { month, amount: base, breakdown: { base }, period_end: null };
    const fee = vacationFee(base, month, ctx.settings, c);
    if (!fee) return null;
    return { month, amount: fee.amount, breakdown: { base, ...(fee.vacation ?? {}) }, period_end: null };
}

/**
 * Gym: one bill when the membership runs out (paid_until in or before this month, or never paid),
 * for the plan's months starting the day after paid_until (or today for someone who's been away).
 */
function periodBill(c: Customer, month: string, ctx: Ctx): BillPlan | null {
    const plan = planOf(c, ctx.plans);
    if (!plan) return null;
    const today = isoDay(ctx.today);
    if (c.paid_until && c.paid_until > monthEnd(month)) return null;
    let start = c.paid_until ? addDays(c.paid_until, 1) : today;
    if (start < month) start = today; // gone for a while: the new period starts now
    const end = addDays(addMonthsToDay(start, plan.period_months), -1);
    const base = plan.price + addonsTotal(c);
    return {
        month,
        amount: base,
        breakdown: { base, plan: plan.name, period_months: plan.period_months, start, due_on: start, prev_paid_until: c.paid_until ?? null },
        period_end: end,
    };
}

/**
 * ISP, paid in advance. Each bill pays for one period and is due on its first day. With a fixed
 * cycle the period runs from day D of the bill's month to the day before day D next month (D = 1:
 * the calendar month); with each subscriber's own date it starts the day after paid_until.
 * Either way the bill is made ADVANCE_DAYS before the period starts.
 */
export function fixedPeriod(month: string, day: number) {
    const start = `${month.slice(0, 8)}${pad(day)}`;
    return { start, end: addDays(addMonthsToDay(start, 1), -1) };
}

/** Fixed cycle: the months to bill now – the period running today if it's unpaid, and the next one once it's 5 days away. */
export function advanceMonths(c: Customer, today: Date, settings?: BusinessSettings | null) {
    const { day } = billingCycle(settings);
    const now = monthStart(today);
    // the month whose period today falls in: before day D, that's still last month's
    const running = today.getDate() >= day ? now : addMonths(now, -1);
    const next = addMonths(running, 1);
    const owes = (m: string) => !c.paid_until || c.paid_until < fixedPeriod(m, day).end;
    const out: string[] = [];
    if (owes(running)) out.push(running);
    if (isoDay(today) >= addDays(fixedPeriod(next, day).start, -ADVANCE_DAYS) && owes(next)) out.push(next);
    return out;
}

/**
 * Each subscriber's own date: the next period starts the day after paid_until, and its bill is made
 * 5 days before paid_until. Someone new starts on their connection date (if it's this month) or today;
 * someone long expired starts again today. Null while nothing is due yet.
 */
export function anniversaryStart(c: Customer, today: Date) {
    const t = isoDay(today);
    const thisMonth = monthStart(today);
    if (c.paid_until) {
        if (addDays(c.paid_until, -ADVANCE_DAYS) > t) return null;
        const start = addDays(c.paid_until, 1);
        return start < thisMonth ? t : start;
    }
    const joined = typeof c.details?.connection_date === "string" ? c.details.connection_date : null;
    return joined && joined >= thisMonth && joined <= t ? joined : t;
}

function advanceBill(c: Customer, month: string, ctx: Ctx): BillPlan | null {
    const plan = planOf(c, ctx.plans);
    if (!plan) return null;
    const { cycle, day } = billingCycle(ctx.settings);
    let start: string;
    let end: string;
    if (cycle === "anniversary") {
        const s = anniversaryStart(c, ctx.today);
        if (!s || monthStart(parseDay(s)) !== month) return null;
        start = s;
        end = addDays(addMonthsToDay(s, 1), -1);
    } else {
        ({ start, end } = fixedPeriod(month, day));
        if (c.paid_until && c.paid_until >= end) return null;
    }
    const base = plan.price + addonsTotal(c);
    return {
        month,
        amount: base,
        breakdown: { base, plan: plan.name, period_months: 1, start, due_on: start, prev_paid_until: c.paid_until ?? null },
        period_end: end,
    };
}

/** Milk: Σ over the month's days of (that day's logged quantity, else the usual daily quantity) × rate. */
export function khata(c: Customer, month: string, ctx: Ctx, logged: Map<string, number>): BillPlan | null {
    const rate = c.rate ?? ctx.settings?.milk_rate ?? 0;
    const today = isoDay(ctx.today);
    const last = monthEnd(month);
    // from the day they were added (or billing starts), up to today while the month runs
    const joined = c.created_at ? isoDay(new Date(c.created_at)) : month;
    let day = joined > month ? joined : month;
    if (c.bill_from && c.bill_from > day) day = c.bill_from;
    const until = today < last ? today : last;
    let qty = 0;
    let days = 0;
    let skipped = 0;
    for (; day <= until; day = addDays(day, 1)) {
        const q = logged.has(day) ? logged.get(day)! : (c.daily_qty ?? 0);
        if (q > 0) days++;
        else skipped++;
        qty += q;
    }
    const final = today > last;
    return {
        month,
        amount: Math.round(qty * rate),
        breakdown: {
            qty_total: Math.round(qty * 100) / 100,
            unit: unitLabel(ctx.settings),
            rate,
            days,
            skipped_days: skipped,
            final,
            // paid after the month ends
            due_on: `${addMonths(month, 1).slice(0, 8)}${pad(Math.min(ctx.dueDay, 28))}`,
        },
        period_end: null,
    };
}

/** The bill a customer should get for `month`, by the business's type, less their monthly discount. */
export function planBill(c: Customer, month: string, ctx: Ctx, logged = new Map<string, number>()): BillPlan | null {
    const p = typeBill(c, month, ctx, logged);
    const off = p ? Math.min(Math.max(0, Math.round(c.discount ?? 0)), p.amount) : 0;
    return p && off ? { ...p, amount: p.amount - off, discount: off } : p;
}

function typeBill(c: Customer, month: string, ctx: Ctx, logged: Map<string, number>): BillPlan | null {
    if (c.bill_from && c.bill_from > month) return null;
    switch (typeConfig(ctx.type).billing) {
        case "period":
            return periodBill(c, month, ctx);
        case "advance":
            return advanceBill(c, month, ctx);
        case "khata":
            return khata(c, month, ctx, logged);
        default:
            return monthlyBill(c, month, ctx);
    }
}

/** "Expires in 3 days", "Expires today", "Expired 5 days ago" from paid_until. */
export function expiryText(paidUntil: string | null | undefined, today: Date = new Date()) {
    if (!paidUntil) return null;
    const days = Math.round((parseDay(paidUntil).getTime() - parseDay(isoDay(today)).getTime()) / 86400000);
    if (days > 1) return { soon: days <= 7, expired: false, text: `Expires in ${days} days` };
    if (days === 1) return { soon: true, expired: false, text: "Expires tomorrow" };
    if (days === 0) return { soon: true, expired: false, text: "Expires today" };
    return { soon: false, expired: true, text: days === -1 ? "Expired yesterday" : `Expired ${-days} days ago` };
}

/* ---------- Supabase ---------- */

type Biz = { id: string; type?: string | null; settings?: BusinessSettings | null; due_day?: number | null };

/**
 * Makes the bills that are due now for every active customer: this month's fee, a gym renewal,
 * ISP months in advance, or the milk khata (whose amount keeps up with the month's deliveries).
 */
export async function ensureBills(business: Biz, today: Date = new Date()) {
    const t = typeConfig(business.type);
    const month = monthStart(today);
    const [{ data: customers, error }, plansRes] = await Promise.all([
        supabase.from("customers").select("*").eq("business_id", business.id).eq("active", true),
        t.plans ? supabase.from("plans").select("*").eq("business_id", business.id) : Promise.resolve({ data: [], error: null }),
    ]);
    if (error) throw error;
    const list = (customers ?? []) as Customer[];
    if (!list.length) return;
    const ctx: Ctx = { type: business.type, settings: business.settings, dueDay: business.due_day ?? 5, plans: (plansRes.data ?? []) as Plan[], today };

    if (t.billing === "khata") return syncKhata(business, list, ctx);

    // gym, and ISP on each subscriber's own date: no new bill while an earlier one is still unpaid
    const anniversary = t.billing === "advance" && billingCycle(business.settings).cycle === "anniversary";
    const oneAtATime = t.billing === "period" || anniversary;
    let open = new Set<string>();
    if (oneAtATime) {
        const { data } = await supabase.from("bills").select("customer_id, breakdown").eq("business_id", business.id).eq("status", "pending");
        // an imported opening balance is old money, not a renewal: it doesn't hold the next one back
        open = new Set(((data ?? []) as { customer_id: string; breakdown: Breakdown | null }[]).filter((b) => !b.breakdown?.opening_balance).map((b) => b.customer_id));
    }

    const rows: Record<string, unknown>[] = [];
    for (const c of list) {
        if (oneAtATime && open.has(c.id)) continue;
        const start = anniversary ? anniversaryStart(c, today) : null;
        const months = anniversary ? (start ? [monthStart(parseDay(start))] : []) : t.billing === "advance" ? advanceMonths(c, today, business.settings) : [month];
        let credit = c.credit ?? 0;
        let first = c.details?.first_charges?.length ? c.details.first_charges : null;
        for (const m of months) {
            let p = planBill(c, m, ctx);
            if (!p) continue;
            if (first) p = withExtras(p, first);
            const row = withCredit(p, credit);
            credit -= row.breakdown.credit_used ?? 0;
            rows.push({ business_id: business.id, customer_id: c.id, period_end: p.period_end, discount: p.discount ?? 0, ...(first ? { extras: first } : {}), ...row });
            first = null;
        }
    }
    if (!rows.length) return;
    // ignoreDuplicates: only rows actually made come back, so advance is used once even with two tabs open
    const { data: made, error: upsertError } = await supabase
        .from("bills")
        .upsert(rows, { onConflict: "customer_id,month", ignoreDuplicates: true })
        .select("customer_id, breakdown");
    if (upsertError) throw upsertError;
    const madeFor = (made ?? []) as { customer_id: string; breakdown: Breakdown | null }[];
    await Promise.all([spendCredit(list, madeFor), clearFirstCharges(list, madeFor)]);
}

/** One-time charges (installation, admission) go on top of the first bill. */
function withExtras(p: BillPlan, extras: Extra[]): BillPlan {
    return { ...p, amount: p.amount + extrasTotal(extras) };
}

/** Once the first bill carries them, the waiting charges are dropped from the customer. */
async function clearFirstCharges(list: Customer[], made: { customer_id: string }[]) {
    const ids = new Set(made.map((b) => b.customer_id));
    await Promise.all(
        list
            .filter((c) => ids.has(c.id) && c.details?.first_charges?.length)
            .map((c) => {
                const details = { ...c.details };
                delete details.first_charges;
                return supabase.from("customers").update({ details }).eq("id", c.id);
            }),
    );
}

/**
 * A new bill uses the customer's advance first: the amount goes down by what's used and the
 * breakdown says so ("Advance used −Rs 500"). Fully covered bills are paid straight away.
 */
function withCredit(p: Pick<BillPlan, "month" | "amount" | "breakdown">, credit: number, alreadyPaid = 0) {
    // only what's still owed comes off the advance, not what was part paid already
    const used = Math.max(0, Math.min(credit, p.amount - alreadyPaid));
    const amount = p.amount - used;
    const breakdown: Breakdown = used ? { ...p.breakdown, credit_used: used } : p.breakdown;
    const paid = used > 0 && amount <= alreadyPaid ? { status: "paid" as const, paid_at: new Date().toISOString(), paid_via: "advance" } : {};
    return { month: p.month, amount, breakdown, ...paid };
}

/** Takes the advance used by newly made bills off each customer's credit (a minus adds to it). */
async function spendCredit(list: Customer[], made: { customer_id: string; breakdown: Breakdown | null }[]) {
    const used = new Map<string, number>();
    for (const b of made) if (b.breakdown?.credit_used) used.set(b.customer_id, (used.get(b.customer_id) ?? 0) + b.breakdown.credit_used);
    await Promise.all(
        [...used].map(([id, n]) => {
            const c = list.find((x) => x.id === id);
            return supabase.from("customers").update({ credit: Math.max(0, (c?.credit ?? 0) - n) }).eq("id", id);
        }),
    );
}

/** Every row of a query: Supabase returns at most 1,000 at a time. */
async function allRows<T>(page: (from: number, to: number) => PromiseLike<{ data: unknown; error: unknown }>) {
    const rows: T[] = [];
    for (;;) {
        const { data, error } = await page(rows.length, rows.length + 999);
        if (error) throw error;
        const got = (data ?? []) as T[];
        rows.push(...got);
        if (got.length < 1000) return rows;
    }
}

type KhataBill = Pick<Bill, "id" | "customer_id" | "month" | "amount" | "status" | "breakdown" | "extras" | "paid_amount" | "paid_at" | "paid_via">;

/**
 * Khatas marked paid mid-month by an earlier version stopped counting there. They open again, with
 * the money on them, and anything that went from them to the customer's advance is put back.
 */
async function reopenKhatas(bills: KhataBill[], list: Customer[]) {
    const rows = await billPayments(bills.map((b) => b.id));
    for (const b of bills) {
        const c = list.find((x) => x.id === b.customer_id);
        if (!c) continue;
        const counted = b.paid_amount || b.amount;
        const total = rows.filter((p) => p.bill_id === b.id && !p.reversed_at).reduce((n, p) => n + Number(p.amount), 0);
        const back = Math.min(Math.max(0, total - counted), c.credit ?? 0);
        const patch = { status: "pending" as const, paid_amount: counted + back, paid_at: b.paid_at ?? new Date().toISOString() };
        const { data } = await supabase.from("bills").update(patch).eq("id", b.id).eq("status", "paid").select("id");
        if (!data?.length) continue; // another tab did it
        Object.assign(b, patch);
        if (!back) continue;
        c.credit = (c.credit ?? 0) - back;
        await supabase.from("customers").update({ credit: c.credit }).eq("id", c.id);
    }
}

/**
 * Milk: make this month's khata, bring the running one up to date (also after it's been paid part
 * way through the month), and finish any earlier ones: what was paid comes off the final amount,
 * the rest is a normal due bill, and money left over becomes advance.
 */
async function syncKhata(business: Biz, list: Customer[], ctx: Ctx) {
    const month = monthStart(ctx.today);
    const bills = await allRows<KhataBill>((from, to) =>
        supabase
            .from("bills")
            .select("id, customer_id, month, amount, status, breakdown, extras, paid_amount, paid_at, paid_via")
            .eq("business_id", business.id)
            .gte("month", addMonths(month, -5))
            .lte("month", month)
            .order("id")
            .range(from, to),
    );
    const stopped = bills.filter((b) => b.status === "paid" && b.month >= addMonths(month, -1) && b.breakdown?.final === false && !b.breakdown.opening_balance);
    if (stopped.length) await reopenKhatas(stopped, list);
    // earlier khatas that were never totalled (the app wasn't opened after the month ended)
    const unfinished = bills.filter((b) => b.month < month && b.status !== "paid" && b.breakdown?.final === false).map((b) => b.month);
    const months = [...new Set([...unfinished, month])].sort();
    const dels = await allRows<{ customer_id: string; day: string; qty: number }>((from, to) =>
        supabase.from("deliveries").select("customer_id, day, qty").eq("business_id", business.id).gte("day", months[0]).lte("day", monthEnd(month)).order("id").range(from, to),
    );
    const logged = new Map<string, Map<string, number>>();
    for (const d of dels) {
        if (!logged.has(d.customer_id)) logged.set(d.customer_id, new Map());
        logged.get(d.customer_id)!.set(d.day, Number(d.qty));
    }
    const existing = new Map(bills.map((b) => [`${b.customer_id}:${b.month}`, b]));

    const inserts: Record<string, unknown>[] = [];
    const updates: PromiseLike<unknown>[] = [];
    const settled: { customer_id: string; breakdown: Breakdown | null }[] = [];
    for (const c of list) {
        // the advance left for this customer's next khata, if two are finished at once
        let credit = c.credit ?? 0;
        for (const m of months) {
            const have = existing.get(`${c.id}:${m}`);
            if (m !== month && !have) continue; // earlier months only get finished, not started late
            const planned = planBill(c, m, ctx, logged.get(c.id));
            if (!planned) continue;
            if (!have) {
                const first = c.details?.first_charges?.length ? c.details.first_charges : null;
                const p = first ? withExtras(planned, first) : planned;
                inserts.push({ business_id: business.id, customer_id: c.id, month: m, amount: p.amount, breakdown: p.breakdown, discount: p.discount ?? 0, ...(first ? { extras: first } : {}) });
                continue;
            }
            // charges added to the bill stay on top of the milk
            const p = withExtras(planned, have.extras ?? []);
            // a paid or finished khata stays as it is, and so does an imported opening balance
            if (have.status === "paid" || have.breakdown?.final || have.breakdown?.opening_balance) continue;
            const paid = have.paid_amount ?? 0;
            if (p.breakdown.final && (credit > 0 || paid > 0)) {
                // the month's total is known: what they paid counts, then the advance comes off the rest
                const row = withCredit(p, credit, paid);
                const over = Math.max(0, paid - row.amount);
                const used = (row.breakdown.credit_used ?? 0) - over;
                credit -= used;
                const covered = paid > 0 && paid >= row.amount && !row.breakdown.credit_used;
                const patch = {
                    amount: row.amount,
                    breakdown: row.breakdown,
                    discount: p.discount ?? 0,
                    ...("status" in row ? { status: row.status, paid_at: row.paid_at, paid_via: row.paid_via } : {}),
                    ...(covered ? { status: "paid", paid_at: have.paid_at ?? new Date().toISOString(), paid_via: have.paid_via, paid_amount: row.amount } : {}),
                };
                updates.push(
                    supabase
                        .from("bills")
                        .update(patch)
                        .eq("id", have.id)
                        .eq("status", "pending")
                        .select("id")
                        // the advance only moves if the bill really changed
                        .then(({ data }) => {
                            if (data?.length && used) settled.push({ customer_id: c.id, breakdown: { credit_used: used } });
                        }),
                );
                continue;
            }
            if (have.amount !== p.amount || JSON.stringify(have.breakdown) !== JSON.stringify(p.breakdown))
                updates.push(supabase.from("bills").update({ amount: p.amount, breakdown: p.breakdown, discount: p.discount ?? 0 }).eq("id", have.id));
        }
    }
    if (inserts.length) {
        const { data: made, error } = await supabase.from("bills").upsert(inserts, { onConflict: "customer_id,month", ignoreDuplicates: true }).select("customer_id");
        if (error) throw error;
        await clearFirstCharges(list, (made ?? []) as { customer_id: string }[]);
    }
    await Promise.all(updates);
    await spendCredit(list, settled);
}

/** Re-works one milk customer's khata for a month after a delivery changed (unless it's paid or final). */
export async function refreshKhata(business: Biz, c: Customer, month: string) {
    const ctx: Ctx = { type: business.type, settings: business.settings, dueDay: business.due_day ?? 5, plans: [], today: new Date() };
    const [{ data: dels }, { data: bill }] = await Promise.all([
        supabase.from("deliveries").select("day, qty").eq("customer_id", c.id).gte("day", month).lte("day", monthEnd(month)),
        supabase.from("bills").select("id, status, breakdown, extras").eq("customer_id", c.id).eq("month", month).maybeSingle(),
    ]);
    const logged = new Map(((dels ?? []) as { day: string; qty: number }[]).map((d) => [d.day, Number(d.qty)]));
    const planned = planBill(c, month, ctx, logged);
    const p = planned && bill ? withExtras(planned, (bill.extras as Extra[] | null) ?? []) : planned;
    const bd = bill?.breakdown as Breakdown | null | undefined;
    if (!p || !bill || bill.status === "paid" || bd?.final || bd?.opening_balance) return p;
    await supabase.from("bills").update({ amount: p.amount, breakdown: p.breakdown, discount: p.discount ?? 0 }).eq("id", bill.id);
    return p;
}

/**
 * Gym and ISP: paying a bill moves paid_until to the end of its period; taking the payment back
 * moves it back to where it was. Returns the customer's new paid_until (undefined = no change).
 */
export async function syncPaidUntil(bill: Pick<Bill, "period_end" | "breakdown">, customer: Pick<Customer, "id" | "paid_until">, nowPaid: boolean) {
    if (!bill.period_end) return undefined;
    let next: string | null | undefined;
    if (nowPaid) {
        if (!customer.paid_until || customer.paid_until < bill.period_end) next = bill.period_end;
    } else if (customer.paid_until === bill.period_end) {
        next = bill.breakdown?.prev_paid_until ?? null;
    }
    if (next === undefined) return undefined;
    const { error } = await supabase.from("customers").update({ paid_until: next }).eq("id", customer.id);
    if (error) return undefined;
    return next;
}
