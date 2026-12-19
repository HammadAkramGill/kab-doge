import { dateText } from "./intl";
import type { BillView } from "@/components/BillCard";
import { addedSince, addMonths, formatRs, monthLabel, paidUp, shortDate } from "./bills-format";
import { typeConfig } from "./business-types";

/** What a bill says beyond the amount, by business type. Shared by the bill page, its image and the owner's preview. */

const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : Array.isArray(v) ? v.filter((x) => typeof x === "string").join(", ") : "");
const day = (iso: string) => dateText(new Date(iso.slice(0, 10) + "T00:00:00"), { day: "numeric", month: "short", year: "numeric" });
const short = (iso: string) => dateText(new Date(iso.slice(0, 10) + "T00:00:00"), { day: "numeric", month: "short" });
const qty = (n: number) => String(Math.round(n * 100) / 100);
/** "17:00" → "5:00 pm" */
const clock = (hhmm: string) => {
    const [h, m] = hhmm.split(":").map(Number);
    return Number.isFinite(h) ? `${((h + 11) % 12) + 1}:${String(m || 0).padStart(2, "0")} ${h < 12 ? "am" : "pm"}` : hhmm;
};

/** "Fee for December 2026", "Internet for January 2027", "Milk for December 2026", "Quarterly membership". */
export function billTitle(v: BillView) {
    const month = monthLabel(v.month, { month: "long", year: "numeric" });
    switch (typeConfig(v.type).key) {
        case "gym":
            return v.planName ? `${v.planName} membership` : "Membership";
        case "isp":
            return `Internet for ${month}`;
        case "milk":
            return `Milk for ${month}`;
        case "school_van":
            return `Van fee for ${month}`;
        default:
            return `Fee for ${month}`;
    }
}

/** Tuition and vans: "Summer vacation – reduced fee" and "June: 20 school days + 10 vacation days (no fee) = Rs 4,000". */
function vacationLines(v: BillView): string[] {
    const b = v.breakdown ?? {};
    if (b.vacation === "half") return ["Half fee for the vacation month"];
    if (!b.vacation_days) return [];
    const days = (n: number, what: string) => `${n} ${what} ${n === 1 ? "day" : "days"}`;
    const how = b.vacation_charge === "half" ? "half fee" : "no fee";
    const month = monthLabel(v.month, { month: "long" });
    return [
        b.vacation_name ? `${b.vacation_name} – reduced ${typeConfig(v.type).charge}` : "",
        `${month}: ${days(b.school_days ?? 0, "school")} + ${days(b.vacation_days, "vacation")} (${how}) = ${formatRs(b.vacation_fee ?? 0).replace(" ", "\u00a0")}`,
    ];
}

/** Short lines under the name: class and subjects, route, package and connection id, the milk sum. */
export function billFacts(v: BillView): string[] {
    const d = v.details ?? {};
    const b = v.breakdown ?? {};
    const join = (...xs: string[]) => xs.filter(Boolean).join(" · ");
    const out: string[] = [];
    switch (typeConfig(v.type).key) {
        case "tuition":
            out.push(join(text(d.grade), text(d.subjects)), text(d.batch) && `Batch ${clock(text(d.batch))}`, ...vacationLines(v));
            break;
        case "school_van":
            out.push(join(text(d.route) && `Route: ${text(d.route)}`, text(d.school)), join(text(d.shift), text(d.trip)));
            out.push(...vacationLines(v));
            break;
        case "gym": {
            const start = b.start;
            const end = v.periodEnd;
            if (start && end) out.push(`${short(start)} – ${day(end)}`);
            const valid = v.status === "paid" ? end : v.paidUntil;
            if (valid) out.push(`${v.status === "paid" ? "Valid until" : "Paid until"} ${day(valid)}`);
            break;
        }
        case "isp":
            out.push(join(v.planName ?? "", text(d.connection_id) && `ID ${text(d.connection_id)}`));
            if (v.periodEnd) out.push(`${v.status === "paid" ? "Valid until" : "Covers until"} ${day(v.periodEnd)}`);
            break;
        case "milk":
            if (b.qty_total != null && b.rate != null) {
                const skipped = b.skipped_days ? ` · ${b.skipped_days} ${b.skipped_days === 1 ? "day" : "days"} skipped` : "";
                out.push(`${qty(b.qty_total)} ${b.unit ?? "L"} × Rs ${b.rate.toLocaleString("en-US")}${skipped}`);
                if (b.final === false) out.push("Running total so far this month");
            }
            break;
    }
    return out.filter(Boolean);
}

/** Lines that add up to the total when there's more than the plain fee: extras, discount, advance used. */
export function moneyLines(v: BillView): { label: string; amount: string }[] {
    const b = v.breakdown ?? {};
    const extras = v.extras ?? [];
    const discount = v.discount ?? 0;
    const credit = b.credit_used ?? 0;
    const opening = b.opening_balance ?? 0;
    if (!extras.length && !discount && !credit && !opening) return [];
    const lines: { label: string; amount: string }[] = [];
    // the plain fee is whatever is left once the other lines are taken out, so the lines always add up
    const fee = v.amount + discount + credit - opening - extras.reduce((n, x) => n + x.amount, 0);
    if (fee > 0) lines.push({ label: typeConfig(v.type).charge === "bill" ? "Bill" : "Fee", amount: formatRs(fee) });
    if (opening) lines.push({ label: "Opening balance", amount: formatRs(opening) });
    for (const x of extras) lines.push({ label: x.label, amount: formatRs(x.amount) });
    if (discount) lines.push({ label: "Discount", amount: `−${formatRs(discount)}` });
    if (credit) lines.push({ label: "Advance used", amount: `−${formatRs(credit)}` });
    return lines;
}

/**
 * Milk, until the 1st: what's been paid on a running khata and what came after. Null when it isn't
 * one that's paid so far. Shared by the bill page, its image and the owner's preview.
 */
export function paidUpLines(v: BillView) {
    const bill = { status: v.status, month: v.month, breakdown: v.breakdown, paid_at: v.paidAt, paid_amount: v.paidAmount, amount: v.amount };
    if (!paidUp(bill)) return null;
    return {
        paid: `Paid ${formatRs(v.paidAmount ?? 0)} so far`,
        added: addedSince(bill),
        final: `The final bill comes on ${shortDate(addMonths(v.month, 1) + "T00:00:00")}`,
    };
}

/** Part paid: "Paid Rs 1,000 · Rs 1,000 left"; null when nothing or everything is paid. */
export function partLine(v: BillView) {
    const paid = v.paidAmount ?? 0;
    if (v.status === "paid" || paid <= 0 || paid >= v.amount || paidUpLines(v)) return null;
    return `Paid ${formatRs(paid)} · ${formatRs(v.amount - paid)} left`;
}
