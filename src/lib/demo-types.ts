import type { TypeKey } from "./business-types";

/** The demos to pick from. On their own here, so /demo opens without loading everything that makes one. */
export const DEMO_TYPES: { type: TypeKey; title: string; line: string }[] = [
    { type: "tuition", title: "Tuition", line: "Students, fees and reminders" },
    { type: "gym", title: "Gym", line: "Memberships, plans and expiry" },
    { type: "school_van", title: "School van", line: "Routes and monthly van fees" },
    { type: "milk", title: "Milk", line: "Daily khata for households" },
    { type: "isp", title: "Internet", line: "Packages, expiry and advance bills" },
];

/** What the loader says while a demo is made: "Setting up your demo gym…" */
export const DEMO_WORD: Record<string, string> = {
    tuition: "tuition centre",
    gym: "gym",
    school_van: "van service",
    milk: "dairy",
    isp: "internet business",
    other: "business",
};
