import { supabase } from "./supabase";
import { PAID_UP } from "./payments";
import { addMonths, monthStart } from "./bills";
import { defaultDueDay, typeConfig, type BusinessSettings, type TypeKey } from "./business-types";
import { defaultSettings } from "@/components/TypeSetup";

/**
 * A believable business to try the app with, made through the normal owner inserts (so RLS and
 * the app's own rules apply). Everything is relative to today: 6 months of history, this month
 * about 60% paid, 3 late, a few due, and one parent's claim waiting in To verify.
 * All phone numbers are fake (0300 0000001…), and so are the payment details.
 */

const BUSINESS_NAME: Record<string, string> = {
    tuition: "Noor Tuition Academy",
    gym: "Iron Fit Gym",
    school_van: "Safe Ride School Vans",
    milk: "Fresh Doodh Dairy",
    isp: "GulNet Internet",
};

const STUDENTS = ["Ayesha Khan", "Hamza Ali", "Fatima Noor", "Usman Tariq", "Zainab Iqbal", "Ali Raza", "Hira Aslam", "Bilal Ahmed", "Maryam Shah", "Saad Malik", "Anaya Malik", "Ibrahim Qureshi", "Eman Javed", "Rayyan Butt", "Mahnoor Siddiqui", "Areeb Hassan", "Inaya Farooq"];
const ADULTS = ["Kamran Akhtar", "Sana Rafiq", "Faisal Mehmood", "Adeel Hussain", "Nida Farooq", "Omar Sheikh", "Shoaib Anwar", "Rabia Yousaf", "Danish Iqbal", "Hassan Mirza", "Ayesha Siddiqa", "Junaid Khan", "Mehwish Ali", "Talha Rehman", "Zara Haider", "Waqas Butt", "Saima Naveed"];
const PARENTS = ["Imran Khan", "Asif Ali", "Nadia Noor", "Tariq Mehmood", "Shahid Iqbal", "Ahmed Raza", "Rubina Aslam", "Naveed Ahmed", "Farhan Shah", "Khalid Malik", "Sobia Malik", "Javed Qureshi", "Uzma Javed", "Kashif Butt", "Rehana Siddiqui", "Zahid Hassan", "Amna Farooq"];

const N = 17;
/** This month: who has paid, who is late, who is still within their due date, and the one claim. */
type Kind = "paid" | "late" | "due" | "verify";
const CURRENT: Kind[] = ["paid", "late", "paid", "due", "paid", "paid", "late", "paid", "verify", "paid", "due", "paid", "late", "paid", "due", "paid", "paid"];
const VIA = ["easypaisa", "cash", "jazzcash", "easypaisa", "bank", "cash", "easypaisa", "jazzcash"];
/** Gym members paid ahead on a longer plan (all "paid" in CURRENT, so the late and due ones stay monthly). */
const QUARTERLY = [11, 13];
const YEARLY = [15, 16];

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const day = (isoDay: string, hour = 10) => {
    const [y, m, d] = isoDay.split("-").map(Number);
    return new Date(y, m - 1, d, hour, (y * 7 + m * 13 + d * 3) % 60);
};
const plusDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, d.getHours(), d.getMinutes());
const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
const daysIn = (month: string) => new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate();
/** The same day n months later, kept inside short months. */
function shiftMonths(isoDay: string, n: number) {
    const d = day(isoDay);
    const t = new Date(d.getFullYear(), d.getMonth() + n, 1);
    t.setDate(Math.min(d.getDate(), new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate()));
    return iso(t);
}
const endOf = (start: string, months: number) => iso(plusDays(day(shiftMonths(start, months)), -1));
/** Never later than now: a payment "today" can't be in the future. */
const notAfterNow = (d: Date) => (d.getTime() > Date.now() ? new Date(Date.now() - 20 * 60_000) : d);

type BillBase = { customer_id: string; month: string; amount: number; [k: string]: unknown };
type BillRow = BillBase & { status: "paid" | "pending" };
type PayRow = { key: string; amount: number; via: string; collected_by: string | null; created_at: string; reversed_at?: string | null };

export type SeedResult = { businessId: string };

/** Creates the demo business for the signed-in (anonymous) user and fills it. */
export async function seedDemo(type: TypeKey): Promise<SeedResult> {
    const t = typeConfig(type);
    const today = new Date();
    const thisMonth = monthStart(today);
    const origin = typeof window !== "undefined" ? window.location.origin : "https://kabdoge.vercel.app";

    const settings: BusinessSettings = { ...defaultSettings(t), collectors: ["Asad"] };
    const { data: biz, error } = await supabase
        .from("businesses")
        .insert({ name: BUSINESS_NAME[type], type, whatsapp: "03000000000", due_day: defaultDueDay(t), settings, show_qr: true, is_demo: true, demo_created_at: new Date().toISOString() })
        .select("*")
        .single();
    if (error || !biz) throw error ?? new Error("no business");
    const bid = biz.id as string;

    // plans and payment methods
    let plans: { id: string; name: string; price: number; period_months: number }[] = [];
    if (t.plans) {
        const { data, error: e } = await supabase
            .from("plans")
            .insert(t.planPresets.map((p, i) => ({ business_id: bid, name: p.name, price: p.price, period_months: p.period_months, meta: p.meta ?? {}, sort: i, active: true })))
            .select("id, name, price, period_months, sort");
        if (e) throw e;
        plans = (data ?? []).sort((a, b) => a.sort - b.sort);
    }
    const { error: mErr } = await supabase.from("payment_methods").insert([
        { business_id: bid, kind: "easypaisa", title: "Easypaisa", number: "03000000000", is_default: true, qr_url: `${origin}/demo/qr.png` },
        { business_id: bid, kind: "bank", title: "Demo Bank", number: "PK00DEMO0000000000004417", is_default: false, qr_url: null },
        { business_id: bid, kind: "cash", title: "Cash at the front desk", number: null, is_default: false, qr_url: null },
    ]);
    if (mErr) throw mErr;

    // customers
    const joined = ago(60 * 24 * 220);
    const people = type === "tuition" || type === "school_van" ? STUDENTS : ADULTS;
    const custRows = people.slice(0, N).map((name, i) => {
        const base = { business_id: bid, name, phone: `0300${String(i + 1).padStart(7, "0")}`, active: true, created_at: joined };
        switch (type) {
            case "tuition": {
                const grade = 5 + (i % 6);
                return { ...base, monthly_fee: [2500, 2500, 3000, 3000, 3500, 4000][grade - 5], note: null, details: { parent: PARENTS[i], grade: `Class ${grade}`, subjects: [["Maths", "Physics"], ["English"], ["Maths", "English"], ["Maths", "Chemistry", "Physics"]][i % 4], batch: i % 2 ? "17:30" : "16:00" } };
            }
            case "school_van": {
                const a = i % 2 === 0;
                return { ...base, monthly_fee: a ? 4500 : 5000, note: null, details: { parent: PARENTS[i], school: a ? "Model High School" : "Garden Public School", route: a ? "Model Town" : "Johar Town", pickup_point: `Street ${3 + i}, gate ${1 + (i % 3)}`, pickup_time: `07:${pad(5 + (i % 5) * 5)}`, shift: "Morning", trip: i % 5 === 4 ? "One-way" : "Two-way" } };
            }
            case "milk": {
                const qty = [1, 2, 1.5, 2, 3, 1, 2, 1.5][i % 8];
                return { ...base, monthly_fee: 0, note: null, daily_qty: qty, details: { address: `House ${10 + i * 3}, Street ${1 + (i % 6)}, Block ${"ABCD"[i % 4]}`, delivery: i % 4 === 3 ? "Evening" : "Morning" } };
            }
            case "gym": {
                // most pay monthly; a few quarterly or yearly
                const plan = QUARTERLY.includes(i) ? plans[1] : YEARLY.includes(i) ? plans[2] : plans[0];
                const addons = i === 1 || i === 6 ? [{ name: "Personal training", price: 2000 }] : i === 4 ? [{ name: "Locker", price: 500 }] : [];
                return { ...base, monthly_fee: plan.price, plan_id: plan.id, note: null, details: { join_date: iso(plusDays(today, -200 - i * 9)), ...(addons.length ? { addons } : {}) } };
            }
            case "isp": {
                const plan = plans[[1, 0, 1, 2, 1, 0, 1, 1, 2, 0, 1, 1, 2, 1, 0, 1, 1][i]] ?? plans[0];
                return { ...base, monthly_fee: plan.price, plan_id: plan.id, note: null, details: { connection_id: `gul-${101 + i}`, area: ["Sector G-11", "Sector F-10", "Sector I-8"][i % 3], address: `House ${20 + i}, Street ${2 + (i % 7)}`, connection_date: iso(plusDays(today, -210 - i * 4)) } };
            }
            default:
                return { ...base, monthly_fee: 3000, note: null };
        }
    });
    const { data: custs, error: cErr } = await supabase.from("customers").insert(custRows).select("id, name, monthly_fee, daily_qty, plan_id, details");
    if (cErr || !custs) throw cErr ?? new Error("no customers");
    const byName = new Map(custs.map((c) => [c.name as string, c]));
    const cs = custRows.map((r) => byName.get(r.name)!);

    const bills: BillRow[] = [];
    const pays: PayRow[] = [];
    /** milk: this month's days that differ from usual */
    const dels: Record<string, unknown>[] = [];
    const key = (cid: string, month: string) => `${cid}|${month}`;
    const via = (i: number, k: number) => VIA[(i + k) % VIA.length];
    const collector = (i: number, k: number) => ((i + k) % 5 === 0 ? "Asad" : null);
    /** A paid bill, with its payment row. */
    const paid = (i: number, k: number, row: BillBase, paidAt: Date) => {
        const at = notAfterNow(paidAt).toISOString();
        bills.push({ ...row, status: "paid", paid_at: at, paid_via: via(i, k), paid_amount: row.amount });
        pays.push({ key: key(row.customer_id, row.month), amount: row.amount, via: via(i, k), collected_by: collector(i, k), created_at: at });
    };
    const claimNote = type === "tuition" || type === "school_van" ? "Paid from my husband's Easypaisa" : "Sent from Easypaisa, please check";
    const claim = { claimed_at: ago(14), claim_via: "easypaisa", claim_proof: "/demo/payment-screenshot.png", claim_note: claimNote };

    if (t.billing === "monthly" || t.billing === "advance") {
        // tuition, vans, other and internet (the 1st, same for everyone): one bill a month
        for (let i = 0; i < N; i++) {
            const c = cs[i];
            const fee = type === "isp" ? plans.find((p) => p.id === c.plan_id)!.price : (c.monthly_fee as number);
            for (let k = 5; k >= 0; k--) {
                const month = addMonths(thisMonth, -k);
                const period = type === "isp" ? { period_end: endOf(month, 1), breakdown: { base: fee, plan: plans.find((p) => p.id === c.plan_id)!.name, period_months: 1, start: month, due_on: month } } : { breakdown: { base: fee } as Record<string, unknown> };
                const row = { business_id: bid, customer_id: c.id, month, amount: fee, created_at: day(type === "isp" ? iso(plusDays(day(month), -5)) : month, 8).toISOString(), ...period };
                if (k > 0) {
                    if (i === 3 && k === 1) {
                        // part paid last month
                        bills.push({ ...row, status: "pending", paid_amount: Math.round(fee / 2), reminded_at: ago(60 * 24 * 6) });
                        pays.push({ key: key(c.id, month), amount: Math.round(fee / 2), via: "cash", collected_by: "Asad", created_at: day(month, 11).toISOString() });
                    } else if (i === 7 && k === 2) {
                        // a payment marked by mistake and reversed, then paid properly
                        paid(i, k, row, plusDays(day(month), 6));
                        pays.push({ key: key(c.id, month), amount: fee, via: "cash", collected_by: null, created_at: day(iso(plusDays(day(month), 3))).toISOString(), reversed_at: day(iso(plusDays(day(month), 4))).toISOString() });
                    } else paid(i, k, row, plusDays(day(month), 1 + ((i * 3 + k) % 9)));
                    continue;
                }
                // this month
                const kind = CURRENT[i];
                const due = (n: number) => ({ ...row.breakdown, due_on: iso(plusDays(today, n)) });
                if (kind === "paid") paid(i, k, row, plusDays(today, -((i * 2) % Math.max(1, today.getDate() - 1))));
                // made two weeks ago, so the week a new bill gets before it can be late is over
                else if (kind === "late") bills.push({ ...row, status: "pending", breakdown: type === "isp" ? row.breakdown : due(-4 - (i % 5)), reminded_at: ago(60 * (20 + i * 3)), ...(type === "isp" ? {} : { created_at: ago(60 * 24 * 14) }) });
                else if (kind === "due")
                    bills.push(
                        type === "isp"
                            ? // internet: new subscribers, connected this week
                              { ...row, status: "pending", created_at: ago(60 * 24 * 2) }
                            : { ...row, status: "pending", breakdown: due(2 + (i % 5)), created_at: ago(60 * 24) },
                    );
                else bills.push({ ...row, status: "pending", breakdown: type === "isp" ? row.breakdown : due(3), ...claim });
            }
        }
        if (type === "isp") {
            // paid up to the end of the last paid month
            await Promise.all(
                cs.map((c, i) =>
                    supabase
                        .from("customers")
                        .update({ paid_until: CURRENT[i] === "paid" ? endOf(thisMonth, 1) : iso(plusDays(day(thisMonth), -1)), ...(CURRENT[i] === "due" ? { created_at: ago(60 * 24 * 2), details: { ...(c.details as object), connection_date: iso(plusDays(today, -2)) } } : {}) })
                        .eq("id", c.id),
                ),
            );
        }
    } else if (t.billing === "period") {
        // gym: monthly members renew on their own date; a few quarterly and yearly members are paid ahead
        const untils: { id: string; paid_until: string }[] = [];
        for (let i = 0; i < N; i++) {
            const c = cs[i];
            const plan = plans.find((p) => p.id === c.plan_id)!;
            const addons = ((c.details as { addons?: { price: number }[] })?.addons ?? []).reduce((n, a) => n + a.price, 0);
            const price = plan.price + addons;
            const mk = (start: string, months: number, prev: string | null) => ({
                business_id: bid,
                customer_id: c.id,
                month: start.slice(0, 8) + "01",
                amount: price,
                period_end: endOf(start, months),
                created_at: day(iso(plusDays(day(start), -3)), 8).toISOString(),
                breakdown: { base: price, plan: plan.name, period_months: months, start, due_on: start, prev_paid_until: prev },
            });
            if (QUARTERLY.includes(i) || YEARLY.includes(i)) {
                // quarterly / yearly: paid a while ago, still active
                const start = iso(plusDays(today, QUARTERLY.includes(i) ? -40 - i : -100 - i * 3));
                paid(i, 0, mk(start, plan.period_months, iso(plusDays(day(start), -1))), plusDays(day(start), 1));
                if (QUARTERLY.includes(i)) paid(i, 1, mk(shiftMonths(start, -3), 3, null), plusDays(day(shiftMonths(start, -3)), 2));
                untils.push({ id: c.id as string, paid_until: endOf(start, plan.period_months) });
                continue;
            }
            const kind = CURRENT[i];
            const curStart = iso(plusDays(today, kind === "due" ? 2 + (i % 3) : kind === "late" ? -5 - (i % 4) : -1 - ((i * 2) % 12)));
            for (let k = 5; k >= 1; k--) {
                const start = shiftMonths(curStart, -k);
                const row = mk(start, 1, k === 5 ? null : endOf(shiftMonths(curStart, -k - 1), 1));
                if (i === 7 && k === 2) {
                    paid(i, k, row, plusDays(day(start), 2));
                    pays.push({ key: key(c.id, row.month), amount: price, via: "cash", collected_by: null, created_at: day(start).toISOString(), reversed_at: plusDays(day(start), 1).toISOString() });
                } else paid(i, k, row, plusDays(day(start), (i + k) % 3));
            }
            const prev = iso(plusDays(day(curStart), -1));
            const row = mk(curStart, 1, prev);
            if (kind === "paid") {
                paid(i, 0, row, plusDays(day(curStart), 0));
                untils.push({ id: c.id as string, paid_until: row.period_end });
            } else {
                bills.push({ ...row, status: "pending", ...(kind === "late" ? { reminded_at: ago(60 * (22 + i)) } : {}), ...(kind === "verify" ? claim : {}), ...(kind === "due" ? { created_at: ago(60 * 5) } : {}) });
                // one member has paid part of their renewal
                if (i === 3) {
                    const last = bills[bills.length - 1];
                    last.paid_amount = 1500;
                    pays.push({ key: key(c.id, row.month), amount: 1500, via: "cash", collected_by: "Asad", created_at: ago(60 * 3) });
                }
                untils.push({ id: c.id as string, paid_until: prev });
            }
        }
        await Promise.all(untils.map((u) => supabase.from("customers").update({ paid_until: u.paid_until }).eq("id", u.id)));
    } else {
        // milk: finished khatas for the last 5 months (last month partly unpaid), this month's comes from deliveries
        const rate = settings.milk_rate ?? 220;
        for (let i = 0; i < N; i++) {
            const c = cs[i];
            const qty = Number(c.daily_qty);
            for (let k = 5; k >= 1; k--) {
                const month = addMonths(thisMonth, -k);
                const skipped = (i + k) % 4;
                const days = daysIn(month) - skipped;
                const total = Math.round(qty * days * 100) / 100;
                const row = {
                    business_id: bid,
                    customer_id: c.id,
                    month,
                    amount: Math.round(total * rate),
                    created_at: day(month, 8).toISOString(),
                    breakdown: { qty_total: total, unit: "L", rate, days, skipped_days: skipped, final: true, due_on: `${addMonths(month, 1).slice(0, 8)}${pad(defaultDueDay(t))}` },
                };
                const kind = k === 1 ? CURRENT[i] : "paid";
                if (k === 1 && i === 5) {
                    bills.push({ ...row, status: "pending", paid_amount: 2000 });
                    pays.push({ key: key(c.id, month), amount: 2000, via: "cash", collected_by: "Asad", created_at: plusDays(today, -3).toISOString() });
                } else if (i === 7 && k === 2) {
                    paid(i, k, row, day(`${addMonths(month, 1).slice(0, 8)}04`));
                    pays.push({ key: key(c.id, month), amount: row.amount, via: "cash", collected_by: null, created_at: day(`${addMonths(month, 1).slice(0, 8)}02`).toISOString(), reversed_at: day(`${addMonths(month, 1).slice(0, 8)}03`).toISOString() });
                } else if (kind === "paid" || kind === "due") paid(i, k, row, plusDays(day(addMonths(month, 1)), 1 + ((i + k) % 6)));
                else if (kind === "late") bills.push({ ...row, status: "pending", reminded_at: ago(60 * (20 + i * 2)) });
                else bills.push({ ...row, status: "pending", ...claim });
            }
        }
        // this month's deliveries: a few skipped and extra days
        for (let i = 0; i < N; i++)
            for (let d = 1; d <= today.getDate(); d++) {
                const h = (i * 7 + d * 3) % 17;
                if (h === 0) dels.push({ business_id: bid, customer_id: cs[i].id, day: `${thisMonth.slice(0, 8)}${pad(d)}`, qty: 0 });
                else if (h === 5) dels.push({ business_id: bid, customer_id: cs[i].id, day: `${thisMonth.slice(0, 8)}${pad(d)}`, qty: Number(cs[i].daily_qty) + 1 });
            }
        if (dels.length) {
            const { error: dErr } = await supabase.from("deliveries").insert(dels);
            if (dErr) throw dErr;
        }
    }

    // bills, then their payments
    const { data: made, error: bErr } = await supabase.from("bills").insert(bills).select("id, customer_id, month, amount, status, paid_at, paid_via, reminded_at, claimed_at");
    if (bErr || !made) throw bErr ?? new Error("no bills");
    const billId = new Map(made.map((b) => [key(b.customer_id as string, b.month as string), b.id as string]));
    const payRows = pays.map((p) => {
        const [customer_id] = p.key.split("|");
        return { business_id: bid, bill_id: billId.get(p.key), customer_id, amount: p.amount, via: p.via, collected_by: p.collected_by, note: null, reversed_at: p.reversed_at ?? null, created_at: p.created_at };
    });
    const { error: pErr } = await supabase.from("payments").insert(payRows);
    if (pErr) throw pErr;

    // milk: make this month's running khata, then mark the ones who pay as they go
    type Paid = { id: unknown; customer_id: unknown; amount: unknown; paid_at: unknown; paid_via: unknown };
    const recentPaid: Paid[] = made.filter((b) => b.paid_at);
    if (t.billing === "khata") {
        const { ensureBills } = await import("./billing");
        await ensureBills({ id: bid, type, settings, due_day: defaultDueDay(t) });
        const { data: running } = await supabase.from("bills").select("id, customer_id, amount").eq("business_id", bid).eq("month", thisMonth);
        const weekly = new Set(cs.filter((_, i) => i % 3 === 0).map((c) => c.id as string));
        const toPay = (running ?? []).filter((b) => weekly.has(b.customer_id as string) && (b.amount as number) > 0);
        await Promise.all(
            toPay.map(async (b, n) => {
                // every other one paid two days ago, so their khata has grown since ("Rs 440 added since 15 Dec")
                const back = n % 2 === 0 && today.getDate() > 4 ? 2 : 0;
                const c = cs.find((x) => x.id === b.customer_id)!;
                let since = 0;
                for (let d = today.getDate() - back + 1; d <= today.getDate(); d++)
                    since += Number(dels.find((x) => x.customer_id === c.id && x.day === `${thisMonth.slice(0, 8)}${pad(d)}`)?.qty ?? c.daily_qty);
                const amount = (b.amount as number) - Math.round(since * (settings.milk_rate ?? 220));
                if (amount <= 0) return;
                const at = back ? ago(60 * 24 * back) : ago(60 * (3 + n * 9));
                await supabase.from("bills").update({ paid_at: at, paid_via: "cash", paid_amount: amount }).eq("id", b.id);
                await supabase.from("payments").insert({ business_id: bid, bill_id: b.id, customer_id: b.customer_id, amount, via: "cash", collected_by: "Asad", note: PAID_UP, created_at: at });
                recentPaid.push({ ...b, amount, paid_at: at, paid_via: "cash" });
            }),
        );
    }

    // the last few days, for the bell and Just now
    const name = new Map(cs.map((c) => [c.id as string, c.name as string]));
    const recent = recentPaid
        .filter((b) => b.paid_at && Date.now() - new Date(b.paid_at as string).getTime() < 4 * 86_400_000)
        .sort((a, b) => String(b.paid_at).localeCompare(String(a.paid_at)))
        .slice(0, 5);
    const activity: Record<string, unknown>[] = [];
    const act = (kind: string, b: { id: unknown; customer_id: unknown; amount: unknown }, at: string, meta: Record<string, unknown> = {}, unread = false) =>
        activity.push({ business_id: bid, bill_id: b.id, customer_id: b.customer_id, kind, title: name.get(b.customer_id as string), amount: b.amount, meta, created_at: at, read_at: unread ? null : at });
    const claimed = made.find((b) => b.claimed_at);
    if (claimed) act("claimed", claimed, claimed.claimed_at as string, { via: "easypaisa" }, true);
    recent.forEach((b, n) => act(n === 2 ? "verified" : "paid", b, b.paid_at as string, { via: b.paid_via }, n < 2));
    made.filter((b) => b.reminded_at && b.status === "pending").slice(0, 3).forEach((b) => act("reminded", b, b.reminded_at as string));
    const newest = cs[CURRENT.lastIndexOf("due")];
    activity.push({ business_id: bid, bill_id: null, customer_id: newest.id, kind: "customer_added", title: newest.name, amount: null, meta: {}, created_at: ago(60 * 24 * 2 + 30), read_at: ago(60 * 24 * 2) });
    const { error: aErr } = await supabase.from("activity").insert(activity);
    if (aErr) throw aErr;

    return { businessId: bid };
}
