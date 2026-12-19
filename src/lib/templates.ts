import { dateText } from "./intl";
import { addedSince, billDueDate, billStatus, formatRs, monthLabel, monthStart, shortDate, type Bill, type Customer } from "./bills";
import { typeConfig, unitLabel, type BusinessSettings, type TypeKey } from "./business-types";
import { expiryText } from "./billing";
import { milkRate, qty as qtyText } from "./customer-info";
import { leftToPay, paidSoFar } from "./payments";
import { billLink } from "./reminder";

/**
 * WhatsApp messages per purpose. A business's own wording lives in businesses.settings.templates;
 * anything it hasn't changed comes from the defaults below for its type, in Roman Urdu or English.
 */
export type Purpose = "due" | "late" | "expiry" | "receipt" | "welcome" | "rejected";
export type Lang = "ur" | "en";

export const purposeLabel: Record<Purpose, { label: string; hint: string }> = {
    due: { label: "Due", hint: "Reminder before or on the due date" },
    late: { label: "Late", hint: "When the bill is overdue: firmer, still polite" },
    expiry: { label: "Expiring", hint: "A few days before the plan or connection runs out" },
    receipt: { label: "Receipt", hint: "After you collect or confirm a payment" },
    welcome: { label: "Welcome", hint: "After you add someone new" },
    rejected: { label: "Not received", hint: "When a parent says they paid but the money isn't there" },
};

type Set = Partial<Record<Purpose, string>>;

const UR: Record<TypeKey, Set> = {
    tuition: {
        due: "Assalam o Alaikum! {student} ki {month} ki fee {amount} {due_date} tak jama karwa dein. Bill aur payment details: {link} – {business}",
        late: "Assalam o Alaikum! {student} ki {month} ki fee {amount} abhi tak baqi hai. Meharbani karke jald jama karwa dein: {link} – {business}",
        receipt: "Shukriya! {student} ki {month} ki fee {paid_amount} wasool ho gayi. Raseed: {link} – {business}",
        welcome: "Assalam o Alaikum! {student} ko {business} mein khushamdeed. Har mahine ki fee {amount} hai. Bill isi number par milega. – {business}",
        rejected: "Assalam o Alaikum! {student} ki fee ki payment hamein abhi nahi mili. Meharbani karke dobara check kar lein: {link} – {business}",
    },
    gym: {
        due: "Assalam o Alaikum {name}! Aap ki {plan} membership ki fee {amount} hai. Pay karein: {link} – {business}",
        expiry: "{name}, aap ki {plan} membership {valid_until} ko khatam ho rahi hai. Renew karein aur workout jari rakhein: {link} – {business}",
        late: "{name}, aap ki membership expire ho chuki hai. {amount} jama karwa ke renew kar lein: {link} – {business}",
        receipt: "Shukriya {name}! {paid_amount} wasool. Aap ki membership {valid_until} tak active hai. – {business}",
        welcome: "Welcome to {business}, {name}! Aap ka {plan} plan {valid_until} tak hai. – {business}",
        rejected: "{name}, aap ki payment hamein nahi mili. Dobara check kar lein: {link} – {business}",
    },
    milk: {
        due: "Assalam o Alaikum! {month} ka doodh ka hisaab: {qty} {unit} × Rs {rate} = {amount}. Bill: {link} – {business}",
        late: "Assalam o Alaikum! {month} ke doodh ke {amount} abhi baqi hain. Meharbani karke jald ada kar dein: {link} – {business}",
        receipt: "Shukriya! {month} ke doodh ke {paid_amount} wasool ho gaye. – {business}",
        welcome: "Assalam o Alaikum! {business} se rozana {qty} {unit} doodh shuru. Rate Rs {rate} per {unit}. Hisaab har mahine yahan milega. – {business}",
        rejected: "Assalam o Alaikum! Doodh ke paise hamein abhi nahi mile. Dobara check kar lein: {link} – {business}",
    },
    school_van: {
        due: "Assalam o Alaikum! {student} ki {month} ki van fee {amount} {due_date} tak ada kar dein. Details: {link} – {business}",
        late: "Assalam o Alaikum! {student} ki {month} ki van fee {amount} abhi baqi hai. Meharbani karke jald ada kar dein: {link} – {business}",
        receipt: "Shukriya! {student} ki {month} ki van fee {paid_amount} wasool ho gayi. – {business}",
        welcome: "Assalam o Alaikum! {student} ki van service shuru. Route: {route}. Mahana fee {amount}. – {business}",
        rejected: "Assalam o Alaikum! Van fee ki payment hamein nahi mili. Dobara check kar lein: {link} – {business}",
    },
    isp: {
        due: "Assalam o Alaikum {name}! Aap ke {package} internet ka bill {amount} hai (ID {connection_id}). Pay karein: {link} – {business}",
        expiry: "{name}, aap ka {package} internet {valid_until} ko expire ho raha hai. Service band hone se pehle {amount} pay kar dein: {link} – {business}",
        late: "{name}, aap ka internet expire ho chuka hai. {amount} pay karke dobara chalu karwayein: {link} – {business}",
        receipt: "Shukriya {name}! {paid_amount} wasool. Aap ka internet {valid_until} tak chalu hai. – {business}",
        welcome: "{business} mein khushamdeed {name}! Aap ka {package} connection (ID {connection_id}) chalu ho gaya. – {business}",
        rejected: "{name}, aap ki payment hamein nahi mili. Dobara check kar lein: {link} – {business}",
    },
    other: {
        due: "Assalam o Alaikum {name}! Aap ki {month} ki payment {amount} {due_date} tak jama karwa dein. Bill aur payment details: {link} – {business}",
        late: "Assalam o Alaikum {name}! Aap ki {month} ki payment {amount} abhi tak baqi hai. Meharbani karke jald jama karwa dein: {link} – {business}",
        receipt: "Shukriya {name}! {month} ki payment {paid_amount} wasool ho gayi. Raseed: {link} – {business}",
        welcome: "Assalam o Alaikum {name}! {business} mein khushamdeed. Har mahine {amount} hai. Bill isi number par milega. – {business}",
        rejected: "Assalam o Alaikum {name}! Aap ki payment hamein abhi nahi mili. Meharbani karke dobara check kar lein: {link} – {business}",
    },
};

const EN: Record<TypeKey, Set> = {
    tuition: {
        due: "Hello! {student}'s {month} fee of {amount} is due by {due_date}. Bill and payment details: {link} – {business}",
        late: "Hello! {student}'s {month} fee of {amount} is still unpaid. Please pay it soon: {link} – {business}",
        receipt: "Thank you! We received {paid_amount} for {student}'s {month} fee. Receipt: {link} – {business}",
        welcome: "Hello! Welcome to {business}, {student}. The monthly fee is {amount}. Bills will come to this number. – {business}",
        rejected: "Hello! We haven't received the payment for {student}'s fee yet. Please check again: {link} – {business}",
    },
    gym: {
        due: "Hi {name}! Your {plan} membership fee is {amount}. Pay here: {link} – {business}",
        expiry: "{name}, your {plan} membership ends on {valid_until}. Renew and keep training: {link} – {business}",
        late: "{name}, your membership has expired. Pay {amount} to renew: {link} – {business}",
        receipt: "Thank you {name}! Received {paid_amount}. Your membership is active until {valid_until}. – {business}",
        welcome: "Welcome to {business}, {name}! Your {plan} plan runs until {valid_until}. – {business}",
        rejected: "{name}, we didn't receive your payment. Please check again: {link} – {business}",
    },
    milk: {
        due: "Hello! Milk for {month}: {qty} {unit} × Rs {rate} = {amount}. Bill: {link} – {business}",
        late: "Hello! {amount} for {month}'s milk is still unpaid. Please pay it soon: {link} – {business}",
        receipt: "Thank you! Received {paid_amount} for {month}'s milk. – {business}",
        welcome: "Hello! Your daily {qty} {unit} of milk from {business} starts now. Rate Rs {rate} per {unit}. You'll get the hisaab here every month. – {business}",
        rejected: "Hello! We haven't received the milk payment yet. Please check again: {link} – {business}",
    },
    school_van: {
        due: "Hello! {student}'s {month} van fee of {amount} is due by {due_date}. Details: {link} – {business}",
        late: "Hello! {student}'s {month} van fee of {amount} is still unpaid. Please pay it soon: {link} – {business}",
        receipt: "Thank you! Received {paid_amount} for {student}'s {month} van fee. – {business}",
        welcome: "Hello! {student}'s van service starts now. Route: {route}. Monthly fee {amount}. – {business}",
        rejected: "Hello! We haven't received the van fee payment. Please check again: {link} – {business}",
    },
    isp: {
        due: "Hi {name}! Your {package} internet bill is {amount} (ID {connection_id}). Pay here: {link} – {business}",
        expiry: "{name}, your {package} internet expires on {valid_until}. Pay {amount} before the service stops: {link} – {business}",
        late: "{name}, your internet has expired. Pay {amount} to get it back on: {link} – {business}",
        receipt: "Thank you {name}! Received {paid_amount}. Your internet is on until {valid_until}. – {business}",
        welcome: "Welcome to {business}, {name}! Your {package} connection (ID {connection_id}) is on. – {business}",
        rejected: "{name}, we didn't receive your payment. Please check again: {link} – {business}",
    },
    other: {
        due: "Hello {name}! Your {month} payment of {amount} is due by {due_date}. Bill and payment details: {link} – {business}",
        late: "Hello {name}! Your {month} payment of {amount} is still unpaid. Please pay it soon: {link} – {business}",
        receipt: "Thank you {name}! We received {paid_amount} for {month}. Receipt: {link} – {business}",
        welcome: "Hello {name}! Welcome to {business}. It's {amount} a month. Bills will come to this number. – {business}",
        rejected: "Hello {name}! We haven't received your payment yet. Please check again: {link} – {business}",
    },
};

/** The purposes a type uses: Expiring only where there are plans that run out. */
export function purposesFor(type: string | null | undefined): Purpose[] {
    const t = typeConfig(type);
    const plans = t.billing === "period" || t.billing === "advance";
    return plans ? ["due", "expiry", "late", "receipt", "welcome", "rejected"] : ["due", "late", "receipt", "welcome", "rejected"];
}

/** Placeholders that mean something for the type. */
export function placeholdersFor(type: string | null | undefined): string[] {
    const key = typeConfig(type).key;
    const common = ["name", "amount", "month", "link", "business", "due_date", "paid_amount", "left"];
    const extra: Record<TypeKey, string[]> = {
        tuition: ["student", "class"],
        school_van: ["student", "route"],
        gym: ["plan", "valid_until"],
        milk: ["qty", "unit", "rate", "days"],
        isp: ["package", "connection_id", "valid_until"],
        other: [],
    };
    return [...common, ...extra[key]].map((p) => `{${p}}`);
}

export function defaultTemplate(type: string | null | undefined, purpose: Purpose, lang: Lang = "ur") {
    const key = typeConfig(type).key;
    const set = lang === "en" ? EN : UR;
    return set[key][purpose] ?? set.other[purpose] ?? "";
}

type Biz = { name: string; type?: string | null; due_day?: number | null; settings?: BusinessSettings | null; reminder_text?: string | null };

/** The business's wording for a purpose, else the default (an old reminder_text still counts as Due until it's moved). */
export function templateFor(business: Biz, purpose: Purpose) {
    const own = business.settings?.templates?.[purpose]?.trim();
    if (own) return own;
    if (purpose === "due" && business.reminder_text?.trim()) return business.reminder_text.trim();
    return defaultTemplate(business.type, purpose, business.settings?.template_lang ?? "ur");
}

/**
 * Fills {placeholders}. Anything unknown or empty is left out cleanly, along with what only made
 * sense around it ("(ID )", a dangling "Route: .").
 */
export function fill(template: string, vars: Record<string, string | undefined>) {
    return template
        .replace(/\{([a-z_]+)\}/g, (_, k: string) => vars[k]?.trim() ?? "")
        .replace(/\(\s*(ID|Rs)?\s*\)/g, "")
        .replace(/\b(Route|ID):\s*[.,]\s*/g, "")
        .replace(/Rs\s+(?=[×=.,]|per\b)/g, "")
        .replace(/[ \t]{2,}/g, " ")
        .replace(/ +([.,!?])/g, "$1")
        .replace(/^ +| +$/gm, "")
        .trim();
}

type BillLike = Pick<Bill, "amount" | "month" | "token" | "status"> & Partial<Pick<Bill, "paid_at" | "paid_amount" | "breakdown" | "period_end" | "created_at">>;
type CustomerLike = Pick<Customer, "name"> & Partial<Pick<Customer, "details" | "paid_until" | "daily_qty" | "rate" | "monthly_fee" | "plan_id">>;

const day = (iso: string | null | undefined) => (iso ? dateText(new Date(`${iso.slice(0, 10)}T00:00:00`), { day: "numeric", month: "short" }) : "");

/** paid: what was just collected; amount: the regular fee in place of the bill's (welcome); validUntil: in place of paid_until. */
type MessageOpts = { paid?: number; planName?: string | null; amount?: number; validUntil?: string | null };

/** Everything a message can say about one customer and (if there is one) a bill. */
export function messageVars(
    business: Biz,
    customer: CustomerLike,
    bill?: BillLike | null,
    opts: MessageOpts = {},
) {
    const paid = opts.paid ?? (bill ? paidSoFar({ status: bill.status, amount: bill.amount, paid_amount: bill.paid_amount ?? null }) : 0);
    const left = bill ? Math.max(0, bill.amount - (bill.status === "paid" ? bill.amount : (bill.paid_amount ?? 0))) : 0;
    const bd = bill?.breakdown ?? {};
    const detail = (k: string) => {
        const v = customer.details?.[k];
        return typeof v === "string" ? v : Array.isArray(v) && typeof v[0] === "string" ? (v as string[]).join(", ") : "";
    };
    // a paid bill has moved paid_until to its end; before that, the current paid_until
    const validUntil = bill?.status === "paid" && bill.period_end ? bill.period_end : (customer.paid_until ?? bill?.period_end ?? null);
    const amount = opts.amount ?? (bill ? left || bill.amount : (customer.monthly_fee ?? 0));
    const month = bill?.month ?? monthStart();
    // a running khata that's paid so far: "Rs 440 added since 15 Dec"
    const added = bill && !opts.amount ? addedSince(bill) : null;
    return {
        name: customer.name,
        student: customer.name,
        class: detail("grade"),
        route: detail("route"),
        // a month with a school break says why the amount is lower
        amount: added ?? (amount ? `${formatRs(amount)}${!opts.amount && bd.vacation_days && bd.vacation_name ? ` (${bd.vacation_name} – reduced fee)` : ""}` : ""),
        paid_amount: paid ? formatRs(paid) : "",
        left: bill && left ? formatRs(left) : "",
        month: monthLabel(month, { month: "long" }),
        link: bill ? billLink(bill.token) : "",
        business: business.name,
        due_date: bill ? shortDate(billDueDate(bill, business.due_day ?? 5)) : "",
        plan: bd.plan ?? opts.planName ?? "",
        package: bd.plan ?? opts.planName ?? "",
        valid_until: day(opts.validUntil ?? validUntil),
        // older reminder texts used {date}
        date: day(validUntil) || (bill ? shortDate(billDueDate(bill, business.due_day ?? 5)) : ""),
        qty: bd.qty_total != null ? qtyText(bd.qty_total) : customer.daily_qty ? qtyText(customer.daily_qty) : "",
        unit: bd.unit ?? unitLabel(business.settings),
        rate: String(bd.rate ?? milkRate({ rate: customer.rate ?? null }, business.settings)),
        days: bd.days != null ? String(bd.days) : "",
        connection_id: detail("connection_id"),
    };
}

/** Which reminder a bill gets: Late when overdue (or expired), Expiring a few days before a plan runs out, else Due. */
export function reminderPurpose(business: Biz, customer: CustomerLike, kind: string): Purpose {
    if (kind === "late" || kind === "suspended") return "late";
    const t = typeConfig(business.type);
    if ((t.billing === "period" || t.billing === "advance") && customer.paid_until) {
        const e = expiryText(customer.paid_until);
        if (e?.expired) return "late";
        if (e?.soon) return "expiry";
    }
    return "due";
}

/** The reminder for a bill: Due, Late or Expiring, picked from its status. */
export function reminderFor(business: Biz, customer: CustomerLike, bill: BillLike) {
    const kind = billStatus({ ...bill, breakdown: bill.breakdown ?? null }, business.due_day ?? 5);
    return messageFor(business, reminderPurpose(business, customer, kind), customer, bill);
}

/** The finished message for a purpose. */
export function messageFor(business: Biz, purpose: Purpose, customer: CustomerLike, bill?: BillLike | null, opts?: MessageOpts) {
    const template = templateFor(business, purpose);
    const vars = messageVars(business, customer, bill, opts);
    // "37 L × Rs 220 = …": the sum has to be the milk itself; what's left after payments, advance or discount follows it
    const bd = bill?.breakdown;
    if (bill && bd?.qty_total != null && bd.rate != null && /\{rate\}\s*=\s*\{amount\}/.test(template)) {
        const milk = Math.round(bd.qty_total * bd.rate);
        const left = leftToPay({ status: bill.status, amount: bill.amount, paid_amount: bill.paid_amount ?? null });
        const added = addedSince({ ...bill, paid_at: bill.paid_at ?? null });
        vars.amount = added ? `${formatRs(milk)} (${added})` : left && left !== milk ? `${formatRs(milk)} (${formatRs(left)} to pay)` : formatRs(milk);
    }
    return fill(template, vars);
}

/** The receipt after collecting `collected` on a bill (it may now be fully paid). */
export function receiptFor(business: Biz, customer: CustomerLike, bill: BillLike, collected: number) {
    const before = paidSoFar({ status: bill.status, amount: bill.amount, paid_amount: bill.paid_amount ?? null });
    const full = before + collected >= bill.amount;
    const after = { ...bill, status: full ? ("paid" as const) : bill.status, paid_amount: Math.min(bill.amount, before + collected) };
    return messageFor(business, "receipt", customer, after, { paid: collected });
}

/** The welcome for a new customer: their regular fee (not a first bill with joining charges) and, for plans, how long the first one runs. */
export function welcomeFor(business: Biz, customer: CustomerLike, firstBill: BillLike | null, fee: number, planName?: string | null) {
    return messageFor(business, "welcome", customer, firstBill, { amount: fee, planName, validUntil: firstBill?.period_end ?? null });
}
