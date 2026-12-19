import { dateText } from "./intl";
import type { Customer } from "./bills";
import { typeConfig, unitLabel, type BusinessSettings, type FieldDef, type TypeConfig } from "./business-types";
import type { Kind } from "./status";
import type { Plan } from "./plans";
import { expiryText } from "./billing";

/** "2", "1.5", "0.5" — quantities without trailing zeros */
export function qty(n: number) {
    return String(Math.round(n * 100) / 100);
}

/** "12 Mar 2026" */
export function dayLabel(iso: string) {
    return dateText(new Date(iso + (iso.length === 10 ? "T00:00:00" : "")), { day: "numeric", month: "short", year: "numeric" });
}

/** "7:30 am" from "07:30" */
export function timeLabel(hhmm: string) {
    const [h, m] = hhmm.split(":").map(Number);
    if (!Number.isFinite(h)) return hhmm;
    return `${((h + 11) % 12) + 1}:${String(m || 0).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
}

function fieldValue(f: FieldDef, v: unknown): string | null {
    if (v == null || v === "") return null;
    if (Array.isArray(v)) {
        const names = v.map((x) => (typeof x === "string" ? x : (x as { name: string }).name)).filter(Boolean);
        return names.length ? names.join(", ") : null;
    }
    if (typeof v !== "string") return null;
    if (f.kind === "time") return timeLabel(v);
    if (f.kind === "date") return dayLabel(v);
    return v;
}

/** The milk rate for this household: their own, or the business's. */
export function milkRate(c: Pick<Customer, "rate">, settings: BusinessSettings | null | undefined) {
    return c.rate ?? settings?.milk_rate ?? 0;
}

/** Short line under the name in lists: "Monthly · Class 7 · Maths, English". */
export function detailLine(t: TypeConfig, c: Customer, plans: Plan[] | null, settings?: BusinessSettings | null) {
    const parts: string[] = [];
    const plan = c.plan_id ? plans?.find((p) => p.id === c.plan_id) : null;
    if (t.billing === "period" || t.billing === "advance") {
        const ex = expiryText(c.paid_until);
        if (ex) parts.push(ex.text);
    }
    if (plan) parts.push(plan.name);
    if (t.billing === "khata" && c.daily_qty) parts.push(`${qty(c.daily_qty)} ${unitLabel(settings)} a day`);
    for (const f of t.fields) {
        if (!f.list) continue;
        const v = fieldValue(f, c.details?.[f.key]);
        if (v) parts.push(v);
    }
    if (c.note) parts.push(c.note);
    return parts.join(" · ");
}

/** Every filled detail, for the customer sheet. */
export function detailRows(t: TypeConfig, c: Customer, plans: Plan[] | null, settings?: BusinessSettings | null) {
    const rows: { label: string; value: string }[] = [];
    const plan = c.plan_id ? plans?.find((p) => p.id === c.plan_id) : null;
    if (t.plans && plan) rows.push({ label: t.plans.one, value: plan.name });
    if (t.billing === "khata") {
        if (c.daily_qty) rows.push({ label: "Daily", value: `${qty(c.daily_qty)} ${unitLabel(settings, false)}${c.daily_qty === 1 ? "" : "s"}`.replace("kgs", "kg") });
        rows.push({ label: "Rate", value: `Rs ${milkRate(c, settings).toLocaleString("en-US")} per ${unitLabel(settings, false)}` });
    }
    for (const f of t.fields) {
        if (f.key === "addons") {
            const list = c.details?.addons;
            if (list?.length) rows.push({ label: f.label, value: list.map((a) => (a.price ? `${a.name} (Rs ${a.price.toLocaleString("en-US")})` : a.name)).join(", ") });
            continue;
        }
        const v = fieldValue(f, c.details?.[f.key]);
        if (v) rows.push({ label: f.label, value: v });
    }
    if (c.paid_until && (t.billing === "period" || t.billing === "advance"))
        rows.push({ label: "Paid until", value: `${dayLabel(c.paid_until)} · ${expiryText(c.paid_until)!.text.toLowerCase()}` });
    if (c.discount) rows.push({ label: "Monthly discount", value: `Rs ${c.discount.toLocaleString("en-US")} off` });
    for (const x of c.details?.first_charges ?? []) rows.push({ label: x.label, value: `Rs ${x.amount.toLocaleString("en-US")} · on the first ${t.charge}` });
    if (c.credit) rows.push({ label: "Advance", value: `Rs ${c.credit.toLocaleString("en-US")} · used on the next ${t.charge}` });
    return rows;
}

/**
 * Gym and ISP: suspended by hand, or expired for longer than the grace days (default 3).
 * This is only how Kab Doge shows them; nothing is switched off anywhere.
 */
export function isSuspended(t: TypeConfig, c: Pick<Customer, "suspended" | "paid_until" | "active">, settings?: BusinessSettings | null, today: Date = new Date()) {
    if (t.billing !== "period" && t.billing !== "advance") return false;
    if (c.suspended) return true;
    if (!c.paid_until || c.active === false) return false;
    const end = new Date(`${c.paid_until}T00:00:00`);
    const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const daysOver = Math.round((start.getTime() - end.getTime()) / 86400000);
    return daysOver > (settings?.grace_days ?? 3);
}

/** A bill's badge, or Suspended when the customer is. */
export function withStanding<B extends { kind: Kind; label: string }>(badge: B, t: TypeConfig, c: Customer, settings?: BusinessSettings | null): B | { kind: Kind; label: string } {
    return isSuspended(t, c, settings) ? { kind: "suspended", label: "Suspended" } : badge;
}

/** Fields the parent or customer may see on their bill (no addresses or serial numbers). */
export function publicDetails(type: string | null | undefined, details: Customer["details"]) {
    const t = typeConfig(type);
    const out: { label: string; value: string }[] = [];
    for (const f of t.fields) {
        if (!f.public) continue;
        const v = fieldValue(f, details?.[f.key]);
        if (v) out.push({ label: f.label.replace(" / PPPoE username", ""), value: v });
    }
    return out;
}

/** Parent's number for tuition and van, the customer's own otherwise. */
export function phoneLabel(t: TypeConfig) {
    return t.key === "tuition" || t.key === "school_van" ? "Parent's WhatsApp" : "WhatsApp number";
}
