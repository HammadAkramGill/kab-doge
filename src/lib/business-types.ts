import { Bus, Dumbbell, GraduationCap, Milk, Store, Wifi, type LucideIcon } from "lucide-react";

/** businesses.type values */
export type TypeKey = "tuition" | "gym" | "school_van" | "milk" | "isp" | "other";

/**
 * How bills are made:
 * - monthly: one bill a month for the fee (tuition, van, other)
 * - period: a bill when the membership runs out, for the plan's months (gym)
 * - advance: next month's bill on the 25th, paid before the month starts (ISP)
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
    extra: "plans" | "milk" | "vacations" | "admission" | null;
    /** WhatsApp reminder; placeholders as in reminder.ts */
    reminder: string;
    /** a one-time charge that can go on a new customer's first bill */
    firstCharge?: string;
};

const SHARED_REMINDER = "Assalam o Alaikum! {name} ki {month} ki {charge} {amount} abhi baqi hai.\nBill aur payment details: {link}  – {business}";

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
        reminder: SHARED_REMINDER,
    },
    gym: {
        key: "gym",
        label: "Gym",
        Icon: Dumbbell,
        person: "Member",
        people: "Members",
        charge: "fee",
        billing: "period",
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
        reminder: "Assalam o Alaikum! {name}, aap ki {package} membership {date} ko khatam ho rahi hai.\nFee {amount}: {link}  – {business}",
    },
    school_van: {
        key: "school_van",
        label: "School van",
        Icon: Bus,
        person: "Student",
        people: "Students",
        charge: "fee",
        billing: "monthly",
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
        extra: "vacations",
        reminder: SHARED_REMINDER,
    },
    milk: {
        key: "milk",
        label: "Milk",
        Icon: Milk,
        person: "Household",
        people: "Households",
        charge: "bill",
        billing: "khata",
        plans: null,
        planPresets: [],
        namePlaceholder: "Khan house",
        fields: [
            { key: "address", label: "Address / street", kind: "text", placeholder: "House 12, Street 4", list: true, optional: true },
            { key: "delivery", label: "Delivery", kind: "choice", options: ["Morning", "Evening", "Both"], optional: true },
        ],
        extra: "milk",
        reminder: "Assalam o Alaikum! {name} ka {month} ka doodh ka bill {amount} hai.\nHisaab aur payment: {link}  – {business}",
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
        reminder: "Assalam o Alaikum! Aap ka {package} internet {date} ko expire ho raha hai.\nBill {amount}: {link}  – {business}",
    },
    other: {
        key: "other",
        label: "Other",
        Icon: Store,
        person: "Customer",
        people: "Customers",
        charge: "fee",
        billing: "monthly",
        plans: null,
        planPresets: [],
        namePlaceholder: "Ayesha Khan",
        fields: [],
        extra: null,
        reminder: SHARED_REMINDER,
    },
};

/** In the order the setup chips show them. */
export const businessTypes = (["tuition", "gym", "school_van", "milk", "isp", "other"] as TypeKey[]).map((k) => ({ value: k, label: types[k].label }));

/** The config for a business's type; unknown or empty → Other. */
export function typeConfig(type: string | null | undefined): TypeConfig {
    return types[(type ?? "other") as TypeKey] ?? types.other;
}

/** The default reminder for a type, with {charge} filled in. */
export function defaultReminder(type: string | null | undefined) {
    const t = typeConfig(type);
    return t.reminder.replace("{charge}", t.charge);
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
    /** school van: months (1–12) without a full fee */
    vacations?: { months: number[]; mode: "none" | "half" };
    admission_fee?: number;
    collectors?: string[];
    grace_days?: number;
};

export function unitLabel(s: BusinessSettings | null | undefined, short = true) {
    const kg = s?.unit === "kg";
    return short ? (kg ? "kg" : "L") : kg ? "kg" : "litre";
}
