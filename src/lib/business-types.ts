import { Bus, Dumbbell, GraduationCap, Milk, Store, Wifi, type LucideIcon } from "lucide-react";

/** businesses.type values */
export type TypeKey = "tuition" | "gym" | "school_van" | "milk" | "isp" | "other";

/**
 * How bills are made:
 * - monthly: one bill a month for the fee (tuition, van, other)
 * - period: a bill when the membership runs out, for the plan's months (gym)
 * - advance: paid before the period starts; the bill is made 5 days ahead (ISP, see billingCycle)
 * - khata: the month's deliveries × rate (milk)
 */
export type BillingMode = "monthly" | "period" | "advance" | "khata";

/** One extra field on a customer, stored in customers.details[key] unless `column` says otherwise. */
export type FieldDef = {
    key: string;
    label: string;
    kind: "text" | "time" | "date" | "choice" | "multi";
    options?: string[];
    placeholder?: string;
    /** shown on the parent's bill page and image (no addresses or serial numbers) */
    public?: boolean;
    /** shown under the name in lists */
    list?: boolean;
    optional?: boolean;
};

export type PlanPreset = { name: string; price: number; period_months: number; meta?: Record<string, unknown> };

export type TypeConfig = {
    key: TypeKey;
    label: string;
    Icon: LucideIcon;
    /** "Student", "Member", "Household"… */
    person: string;
    people: string;
    /** "fee" or "bill": "Monthly fee", "Fee for December" */
    charge: "fee" | "bill";
    billing: BillingMode;
    /** gym and ISP pick a plan; the word for it */
    plans: { one: string; many: string } | null;
    planPresets: PlanPreset[];
    /** placeholder for the name field */
    namePlaceholder: string;
    fields: FieldDef[];
    /** which extra setup step and Settings section the type gets */
    extra: "plans" | "milk" | "admission" | null;
    /** a one-time charge that can go on a new customer's first bill */
    firstCharge?: string;
    /**
     * The billing question setup and Settings ask:
     * - due: "Fees due on" a day of the month
     * - milk: the khata goes out on the 1st, "due by" a day
     * - grace: no due day; grace days after a membership ends (gym)
     * - cycle: same date for everyone or each subscriber's own date, plus grace days (ISP)
     */
    due: "due" | "milk" | "grace" | "cycle";
    /** tuition and vans: school breaks with exact dates change the monthly fee */
    vacations?: boolean;
};


const types: Record<TypeKey, TypeConfig> = {
    tuition: {
        key: "tuition",
        firstCharge: "Admission fee",
        label: "Tuition",
        Icon: GraduationCap,
        person: "Student",
        people: "Students",
        charge: "fee",
        billing: "monthly",
        due: "due",
        vacations: true,
        plans: null,
        planPresets: [],
        namePlaceholder: "Ayesha Khan",
        fields: [
            { key: "parent", label: "Parent's name", kind: "text", placeholder: "Imran Khan", optional: true },
            { key: "grade", label: "Class", kind: "text", placeholder: "Class 7", public: true, list: true, optional: true },
            { key: "subjects", label: "Subjects", kind: "multi", options: ["Maths", "English", "Science", "Physics", "Chemistry", "Biology", "Urdu", "Computer"], public: true, list: true, optional: true },
            { key: "batch", label: "Batch time", kind: "time", public: true, optional: true },
        ],
        extra: "admission",
    },
    gym: {
        key: "gym",
        label: "Gym",
        Icon: Dumbbell,
        person: "Member",
        people: "Members",
        charge: "fee",
        billing: "period",
        due: "grace",
        plans: { one: "Plan", many: "Plans" },
        planPresets: [
            { name: "Monthly", price: 3000, period_months: 1 },
            { name: "Quarterly", price: 8000, period_months: 3 },
            { name: "Annual", price: 30000, period_months: 12 },
        ],
        namePlaceholder: "Bilal Ahmed",
        fields: [
            { key: "join_date", label: "Joined on", kind: "date", optional: true },
            { key: "addons", label: "Add-ons", kind: "multi", options: ["Personal training", "Cardio", "Locker"], optional: true },
        ],
        extra: "plans",
    },
    school_van: {
        key: "school_van",
        label: "School van",
        Icon: Bus,
        person: "Student",
        people: "Students",
        charge: "fee",
        billing: "monthly",
        due: "due",
        vacations: true,
        plans: null,
        planPresets: [],
        namePlaceholder: "Hamza Ali",
        fields: [
            { key: "parent", label: "Parent's name", kind: "text", placeholder: "Ali Raza", optional: true },
            { key: "school", label: "School", kind: "text", placeholder: "Beaconhouse, Gulberg", public: true, list: true, optional: true },
            { key: "route", label: "Route / area", kind: "text", placeholder: "Model Town", public: true, list: true, optional: true },
            { key: "pickup_point", label: "Pickup point", kind: "text", placeholder: "Gate 2, Street 14", optional: true },
            { key: "pickup_time", label: "Pickup time", kind: "time", optional: true },
            { key: "shift", label: "Shift", kind: "choice", options: ["Morning", "Afternoon"], public: true, optional: true },
            { key: "trip", label: "Trip", kind: "choice", options: ["Two-way", "One-way"], public: true, optional: true },
        ],
        extra: null,
    },
    milk: {
        key: "milk",
        label: "Milk",
        Icon: Milk,
        person: "Household",
        people: "Households",
        charge: "bill",
        billing: "khata",
        due: "milk",
        plans: null,
        planPresets: [],
        namePlaceholder: "Khan house",
        fields: [
            { key: "address", label: "Address / street", kind: "text", placeholder: "House 12, Street 4", list: true, optional: true },
            { key: "delivery", label: "Delivery", kind: "choice", options: ["Morning", "Evening", "Both"], optional: true },
        ],
        extra: "milk",
    },
    isp: {
        key: "isp",
        firstCharge: "Installation charges",
        label: "Internet (ISP)",
        Icon: Wifi,
        person: "Subscriber",
        people: "Subscribers",
        charge: "bill",
        billing: "advance",
        due: "cycle",
        plans: { one: "Package", many: "Packages" },
        planPresets: [
            { name: "6 Mbps", price: 1500, period_months: 1, meta: { speed_mbps: 6 } },
            { name: "10 Mbps", price: 2000, period_months: 1, meta: { speed_mbps: 10 } },
            { name: "20 Mbps", price: 2500, period_months: 1, meta: { speed_mbps: 20 } },
            { name: "50 Mbps", price: 3500, period_months: 1, meta: { speed_mbps: 50 } },
        ],
        namePlaceholder: "Usman Tariq",
        fields: [
            { key: "connection_id", label: "Connection ID / PPPoE username", kind: "text", placeholder: "usman.gulberg", public: true, list: true },
            { key: "area", label: "Area / sector", kind: "text", placeholder: "Sector G-11", list: true, optional: true },
            { key: "address", label: "House address", kind: "text", placeholder: "House 21, Street 7", optional: true },
            { key: "onu", label: "ONU / router serial", kind: "text", placeholder: "ZTEG1234ABCD", optional: true },
            { key: "connection_date", label: "Connected on", kind: "date", optional: true },
        ],
        extra: "plans",
    },
    other: {
        key: "other",
        label: "Other",
        Icon: Store,
        person: "Customer",
        people: "Customers",
        charge: "fee",
        billing: "monthly",
        due: "due",
        plans: null,
        planPresets: [],
        namePlaceholder: "Ayesha Khan",
        fields: [],
        extra: null,
    },
};

/** In the order the setup chips show them. */
export const businessTypes = (["tuition", "gym", "school_van", "milk", "isp", "other"] as TypeKey[]).map((k) => ({ value: k, label: types[k].label }));

/** The config for a business's type; unknown or empty → Other. */
export function typeConfig(type: string | null | undefined): TypeConfig {
    return types[(type ?? "other") as TypeKey] ?? types.other;
}

/** "student" / "students" for a count: 1 student, 12 students */
export function peopleCount(t: TypeConfig, n: number) {
    return `${n} ${(n === 1 ? t.person : t.people).toLowerCase()}`;
}

/** 1 → "1st", 22 → "22nd" */
export function ordinal(n: number) {
    const s = n % 100 >= 11 && n % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th";
    return `${n}${s}`;
}

export const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** businesses.settings, typed. Everything optional; read with the helpers below. */
export type BusinessSettings = {
    unit?: "litre" | "kg";
    milk_rate?: number;
    delivery?: "morning" | "evening" | "both";
    /** tuition and vans: school breaks (older businesses may still have { months, mode }; see readVacations) */
    vacations?: Vacation[] | LegacyVacations;
    /** how vacation days are charged: not at all, at half, or in full */
    vacation_charge?: VacationCharge;
    admission_fee?: number;
    collectors?: string[];
    /** gym and ISP: days after expiry before someone shows as Suspended */
    grace_days?: number;
    /** ISP: one billing date for everyone, or each subscriber's own date */
    billing_cycle?: "fixed" | "anniversary";
    /** ISP with a fixed cycle: the day of the month each period starts (kept in due_day too) */
    billing_day?: number;
    /** the business's own WhatsApp wording, by purpose (see templates.ts) */
    templates?: Partial<Record<"due" | "late" | "expiry" | "receipt" | "welcome" | "rejected", string>>;
    /** language of the default messages */
    template_lang?: "ur" | "en";
};

export function unitLabel(s: BusinessSettings | null | undefined, short = true) {
    const kg = s?.unit === "kg";
    return short ? (kg ? "kg" : "L") : kg ? "kg" : "litre";
}

/** ISP bills are made this many days before the period they pay for starts. */
export const ADVANCE_DAYS = 5;

/** The ISP billing cycle, with defaults: the 1st, the same for everyone. */
export function billingCycle(s: BusinessSettings | null | undefined) {
    const day = Math.min(28, Math.max(1, Math.round(s?.billing_day ?? 1)));
    return { cycle: s?.billing_cycle === "anniversary" ? ("anniversary" as const) : ("fixed" as const), day };
}

/** A new business's due day: milk khatas are due a week into the next month, others on the 5th. */
export function defaultDueDay(t: TypeConfig) {
    return t.due === "milk" ? 7 : 5;
}

/** A school break: "Summer vacation", 21 Jun – 14 Aug ("YYYY-MM-DD", both days included). */
export type Vacation = { name: string; start: string; end: string };
export type VacationCharge = "none" | "half" | "full";
/** The first version: whole months each year, with no fee or half the fee. */
type LegacyVacations = { months: number[]; mode: "none" | "half" };

const pad2 = (n: number) => String(n).padStart(2, "0");
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/**
 * The business's breaks and how they're charged. Old whole-month settings become date ranges:
 * each run of months is one break in the year it next comes round (this year, or next year once
 * it's over), e.g. June + July → "Summer vacation" 1 Jun – 31 Jul.
 */
export function readVacations(s: BusinessSettings | null | undefined, today: Date = new Date()): { breaks: Vacation[]; charge: VacationCharge; legacy: boolean } {
    const v = s?.vacations;
    if (Array.isArray(v)) return { breaks: v.filter((b) => b && b.start && b.end), charge: s?.vacation_charge ?? "none", legacy: false };
    if (!v || !Array.isArray(v.months)) return { breaks: [], charge: s?.vacation_charge ?? "none", legacy: false };
    const months = [...new Set(v.months)].filter((m) => m >= 1 && m <= 12).sort((a, b) => a - b);
    const runs: number[][] = [];
    for (const m of months) {
        const last = runs[runs.length - 1];
        if (last && last[last.length - 1] === m - 1) last.push(m);
        else runs.push([m]);
    }
    const todayIso = `${today.getFullYear()}-${pad2(today.getMonth() + 1)}-${pad2(today.getDate())}`;
    const breaks = runs.map((run) => {
        const from = run[0];
        const to = run[run.length - 1];
        const at = (y: number) => ({
            start: `${y}-${pad2(from)}-01`,
            end: `${y}-${pad2(to)}-${pad2(new Date(y, to, 0).getDate())}`,
        });
        let range = at(today.getFullYear());
        if (range.end < todayIso) range = at(today.getFullYear() + 1);
        const name = run.includes(6) || run.includes(7) ? "Summer vacation" : run.includes(12) || run.includes(1) ? "Winter break" : `${MONTHS[from - 1]} break`;
        return { name, ...range };
    });
    return { breaks, charge: v.mode, legacy: true };
}

/** A new business's breaks: summer for vans (no fee, as before); tuitions add their own. */
export function defaultVacations(t: TypeConfig, today: Date = new Date()): Pick<BusinessSettings, "vacations" | "vacation_charge"> {
    if (!t.vacations) return {};
    if (t.key !== "school_van") return { vacations: [], vacation_charge: "none" };
    // the next summer that hasn't ended yet
    const y = today.getMonth() > 6 ? today.getFullYear() + 1 : today.getFullYear();
    return { vacations: [{ name: "Summer vacation", start: `${y}-06-01`, end: `${y}-07-31` }], vacation_charge: "none" };
}
