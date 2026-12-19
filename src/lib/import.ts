import { draftFrom, draftToPatch, type CustomerPatch, type Draft } from "@/components/CustomerFields";
import { parseCsv, toCsv } from "./csv";
import type { BusinessSettings, FieldDef, TypeConfig } from "./business-types";
import type { Plan } from "./plans";

/** One column of the import template. */
type Column = { key: string; header: string; example: string; field?: FieldDef };

/** The template's columns for a business type, in order. */
export function columnsFor(t: TypeConfig, plans: Plan[]): Column[] {
    const plan = plans.find((p) => p.active) ?? plans[0];
    const cols: Column[] = [
        { key: "name", header: "Name", example: t.namePlaceholder },
        { key: "phone", header: "Phone", example: "0300 1234567" },
    ];
    if (t.plans) cols.push({ key: "plan", header: t.plans.one, example: plan?.name ?? "" });
    if (t.billing === "monthly") cols.push({ key: "fee", header: `Monthly ${t.charge}`, example: "3000" });
    if (t.billing === "khata") cols.push({ key: "daily_qty", header: "Daily quantity", example: "2" }, { key: "rate", header: "Rate", example: "" });
    for (const f of t.fields) {
        const example = f.key === "addons" ? "Locker:500; Cardio" : f.kind === "multi" ? (f.options ?? []).slice(0, 2).join("; ") : f.kind === "date" ? "2026-03-01" : f.kind === "time" ? "17:00" : f.kind === "choice" ? (f.options?.[0] ?? "") : (f.placeholder ?? "");
        cols.push({ key: f.key, header: f.label, example, field: f });
    }
    if (t.billing === "period" || t.billing === "advance") cols.push({ key: "paid_until", header: "Paid until", example: "2026-12-31" });
    cols.push(
        { key: "discount", header: "Monthly discount", example: "" },
        { key: "opening_balance", header: "Opening balance", example: "1500" },
        { key: "note", header: "Note", example: "" },
    );
    return cols;
}

/** The template's header row and one example row. */
export function templateRows(t: TypeConfig, plans: Plan[]) {
    const cols = columnsFor(t, plans);
    return [cols.map((c) => c.header), cols.map((c) => c.example)];
}

/** A filled-in example template as CSV, ready to download. */
export function templateCsv(t: TypeConfig, plans: Plan[]) {
    return toCsv(templateRows(t, plans));
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Other names people give a column (compared after norm, so "Parent_Name" = "parent name" = "parentname"). */
const ALIASES: Record<string, string[]> = {
    name: ["student", "studentname", "member", "membername", "household", "householdname", "subscriber", "subscribername", "customer", "customername", "fullname"],
    phone: ["whatsapp", "whatsappnumber", "whatsappno", "mobile", "mobileno", "mobilenumber", "phonenumber", "phoneno", "cell", "contact", "number"],
    plan: ["plan", "package", "membership", "packagename", "planname"],
    fee: ["fee", "fees", "monthlyfee", "monthlyfees", "monthlybill", "amount"],
    daily_qty: ["dailyqty", "dailyquantity", "qty", "quantity", "litres", "liters", "litre", "liter", "kg"],
    rate: ["rate", "price", "perlitre", "perliter"],
    connection_id: ["username", "pppoe", "pppoeusername", "userid", "connection", "connectionid"],
    opening_balance: ["balance", "openingbalance", "previousbalance", "oldbalance", "arrears", "baqaya"],
    discount: ["discount", "monthlydiscount"],
    paid_until: ["paiduntil", "validuntil", "expiry", "expirydate", "expires"],
    note: ["note", "notes", "remarks", "comment", "comments"],
    parent: ["parent", "parentname", "father", "fathername", "guardian", "guardianname"],
    grade: ["class", "grade", "classgrade"],
    batch: ["batch", "batchtime", "timing", "time"],
    join_date: ["joindate", "joined", "joinedon", "joiningdate"],
    onu: ["onu", "onuserial", "routerserial", "serial", "serialno"],
    connection_date: ["connectiondate", "connectedon", "installdate", "installationdate"],
};

/** Does a header from the file mean this template column? */
function matches(c: Column, header: string) {
    const h = norm(header);
    return !!h && (h === norm(c.header) || h === norm(c.key) || (ALIASES[c.key] ?? []).includes(h));
}

/** "2026-03-01", "1/3/2026", "01-03-2026" → "2026-03-01" (day first, as in Pakistan). */
function isoDate(v: string) {
    const s = v.trim();
    let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    const ok = (y: number, mo: number, d: number) => {
        const dt = new Date(y, mo - 1, d);
        return dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === d ? `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}` : null;
    };
    if (m) return ok(+m[1], +m[2], +m[3]);
    m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
    return m ? ok(+m[3], +m[2], +m[1]) : null;
}

/** "17:00", "5 pm", "5:30pm" → "17:00" */
function hhmm(v: string) {
    const m = v.trim().toLowerCase().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/);
    if (!m) return null;
    let h = +m[1];
    const min = m[2] ? +m[2] : 0;
    if (m[3] === "pm" && h < 12) h += 12;
    if (m[3] === "am" && h === 12) h = 0;
    return h < 24 && min < 60 ? `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}` : null;
}

const rupees = (v: string) => {
    const s = v.replace(/rs\.?|,|\s/gi, "");
    return s === "" ? 0 : /^\d+$/.test(s) ? Number(s) : NaN;
};

export type ImportRow = {
    /** line in the file (the header is line 1) */
    line: number;
    name: string;
    phone: string;
    /** plan, fee or daily quantity, for the preview */
    summary: string;
    opening: number;
    error?: string;
    patch?: CustomerPatch;
};

export type ImportResult = { rows: ImportRow[]; unknownColumns: string[]; error?: string };

/** Reads an uploaded file (CSV text, or rows already read from Excel) and checks every row the same way the Add form does. */
export function readImport(input: string | string[][], t: TypeConfig, plans: Plan[], settings?: BusinessSettings | null): ImportResult {
    const table = typeof input === "string" ? parseCsv(input) : input;
    if (table.length < 2) return { rows: [], unknownColumns: [], error: "The file has no rows under the header. Fill in the template and try again." };
    const cols = columnsFor(t, plans);
    const header = table[0];
    // a column matches by its header, its short key or a common alias, in any case, spaces or punctuation
    const index = new Map<string, number>();
    const unknownColumns: string[] = [];
    header.forEach((h, i) => {
        const c = cols.find((c) => !index.has(c.key) && matches(c, h));
        if (c && !index.has(c.key)) index.set(c.key, i);
        else if (h.trim()) unknownColumns.push(h.trim());
    });
    if (!index.has("name")) return { rows: [], unknownColumns, error: "There's no Name column. Start from the template so the columns match." };
    if (table.length - 1 > 1000) return { rows: [], unknownColumns, error: "That's more than 1,000 rows. Split the file and import it in parts." };

    const byPlan = new Map(plans.map((p) => [norm(p.name), p]));
    const rows = table.slice(1).map((cells, r): ImportRow => {
        const get = (key: string) => (index.has(key) ? (cells[index.get(key)!] ?? "").trim() : "");
        const row: ImportRow = { line: r + 2, name: get("name"), phone: get("phone"), summary: "", opening: 0 };
        const fail = (error: string) => ({ ...row, error });

        const draft: Draft = { ...draftFrom(), name: get("name"), phone: get("phone"), note: get("note") };
        if (t.plans) {
            const raw = get("plan");
            const plan = byPlan.get(norm(raw));
            if (!raw) return fail(`Add the ${t.plans.one.toLowerCase()}.`);
            if (!plan) return fail(`No ${t.plans.one.toLowerCase()} called "${raw}". Use one from Settings.`);
            draft.planId = plan.id;
            row.summary = plan.name;
        }
        if (t.billing === "monthly") {
            const fee = rupees(get("fee"));
            if (!(fee > 0)) return fail(`Add the monthly ${t.charge} in rupees.`);
            draft.fee = String(fee);
        }
        if (t.billing === "khata") {
            draft.dailyQty = get("daily_qty").replace(/[^\d.]/g, "");
            const rate = rupees(get("rate"));
            if (Number.isNaN(rate)) return fail("The rate should be a number, or empty for your usual rate.");
            draft.rate = rate ? String(rate) : "";
        }
        for (const f of t.fields) {
            const v = get(f.key);
            if (!v) continue;
            if (f.key === "addons") {
                const list = v.split(/[;|]/).map((s) => s.trim()).filter(Boolean);
                const addons = list.map((s) => {
                    const [n, p] = s.split(":");
                    return { name: n.trim(), price: p ? rupees(p) : 0 };
                });
                if (addons.some((a) => Number.isNaN(a.price))) return fail("Write add-ons like Locker:500; Cardio.");
                draft.addons = addons;
            } else if (f.kind === "multi") {
                draft.details[f.key] = v.split(/[;|]/).map((s) => s.trim()).filter(Boolean);
            } else if (f.kind === "choice") {
                const opt = f.options?.find((o) => norm(o) === norm(v));
                if (!opt) return fail(`${f.label} should be ${f.options?.join(" or ")}.`);
                draft.details[f.key] = opt;
            } else if (f.kind === "date") {
                const d = isoDate(v);
                if (!d) return fail(`${f.label}: write the date like 2026-03-01.`);
                draft.details[f.key] = d;
            } else if (f.kind === "time") {
                const h = hhmm(v);
                if (!h) return fail(`${f.label}: write the time like 17:00 or 5 pm.`);
                draft.details[f.key] = h;
            } else draft.details[f.key] = v;
        }
        if (t.billing === "period" || t.billing === "advance") {
            const v = get("paid_until");
            if (v) {
                const d = isoDate(v);
                if (!d) return fail("Paid until: write the date like 2026-12-31.");
                draft.paidUntil = d;
            }
        }
        const discount = rupees(get("discount"));
        if (Number.isNaN(discount)) return fail("The discount should be a number in rupees.");
        draft.discount = discount ? String(discount) : "";
        const opening = rupees(get("opening_balance"));
        if (Number.isNaN(opening) || opening > 10_000_000) return fail("The opening balance should be a number in rupees.");
        row.opening = opening;

        const checked = draftToPatch(t, draft, plans, settings);
        if ("error" in checked) return fail(checked.error);
        if (t.billing === "monthly") row.summary = `Rs ${checked.patch.monthly_fee.toLocaleString("en-US")}`;
        if (t.billing === "khata") row.summary = `${checked.patch.daily_qty} a day`;
        return { ...row, name: checked.patch.name, patch: checked.patch };
    });

    // the same phone twice in one file is almost always a copy-paste slip
    const seen = new Map<string, number>();
    for (const r of rows) {
        const p = r.patch?.phone;
        if (!p) continue;
        if (seen.has(p) && t.key !== "tuition" && t.key !== "school_van") r.error = `Same phone as line ${seen.get(p)}.`;
        else seen.set(p, r.line);
    }
    return { rows, unknownColumns };
}
