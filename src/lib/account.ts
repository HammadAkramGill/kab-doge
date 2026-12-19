import { supabase } from "./supabase";
import { monthLabel, paidUp, paidViaLabel, type Bill, type Customer } from "./bills";
import { SITE_URL } from "./site";
import type { Business } from "./business";

/** Every row of a table for this business, 1000 at a time (Supabase's page limit). */
async function all<T>(table: "customers" | "bills", businessId: string, order: string): Promise<T[]> {
    const out: T[] = [];
    for (let from = 0; ; from += 1000) {
        const { data, error } = await supabase.from(table).select("*").eq("business_id", businessId).order(order).range(from, from + 999);
        if (error) throw error;
        out.push(...(data as T[]));
        if (data.length < 1000) return out;
    }
}

function csv(rows: (string | number | boolean | null | undefined)[][]) {
    const cell = (v: string | number | boolean | null | undefined) => {
        const s = v == null ? "" : String(v);
        return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    // the BOM makes Excel read Urdu names and "·" correctly
    return "\uFEFF" + rows.map((r) => r.map(cell).join(",")).join("\r\n");
}

function download(name: string, text: string) {
    const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: name });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const today = () => new Date().toISOString().slice(0, 10);

/** customers.csv: everyone, stopped customers too. */
export async function downloadCustomers(business: Business) {
    const cs = await all<Customer>("customers", business.id, "name");
    download(
        `kab-doge-customers-${today()}.csv`,
        csv([
            ["Name", "Phone", "Note", "Monthly fee (Rs)", "Billing", "Bill from", "Added"],
            ...cs.map((c) => [c.name, c.phone, c.note, c.monthly_fee, c.active ? "Active" : "Stopped", c.bill_from, c.created_at.slice(0, 10)]),
        ]),
    );
    return cs.length;
}

/** bills.csv: every bill, newest month first, with the customer's name. */
export async function downloadBills(business: Business) {
    const [cs, bs] = await Promise.all([all<Customer>("customers", business.id, "name"), all<Bill>("bills", business.id, "month")]);
    const name = new Map(cs.map((c) => [c.id, c.name]));
    bs.sort((a, b) => b.month.localeCompare(a.month) || (name.get(a.customer_id) ?? "").localeCompare(name.get(b.customer_id) ?? ""));
    download(
        `kab-doge-bills-${today()}.csv`,
        csv([
            ["Month", "Customer", "Amount (Rs)", "Status", "Paid on", "Paid via", "Reminded on", "Bill link"],
            ...bs.map((b) => [
                monthLabel(b.month, { month: "long", year: "numeric" }),
                name.get(b.customer_id) ?? "",
                b.amount,
                b.status === "paid" ? "Paid" : paidUp(b) ? "Paid so far" : "Unpaid",
                b.paid_at?.slice(0, 10),
                paidViaLabel(b.paid_via),
                b.reminded_at?.slice(0, 10),
                `${SITE_URL}/b/${b.token}`,
            ]),
        ]),
    );
    return bs.length;
}

/** Removes every file in one storage folder. */
async function emptyFolder(bucket: "qr" | "proofs", folder: string) {
    const { data, error } = await supabase.storage.from(bucket).list(folder, { limit: 1000 });
    if (error) throw error;
    const paths = (data ?? []).filter((f) => f.id).map((f) => `${folder}/${f.name}`);
    if (!paths.length) return;
    const { error: rmError } = await supabase.storage.from(bucket).remove(paths);
    if (rmError) throw rmError;
}

export type DeleteResult = "ok" | "not-ready" | "failed";

/**
 * Deletes the account: first the files in storage (QR images, payment screenshots), then
 * delete_my_user() removes activity, bills, payment methods, customers, the business and the
 * sign-in in one go. Checks first that delete_my_user exists, so nothing is touched if it doesn't.
 */
export async function deleteAccount(business: Business): Promise<DeleteResult> {
    const check = await supabase.rpc("delete_my_user", { dry_run: true });
    if (check.error) return "not-ready";

    try {
        // screenshots live in a folder per bill token
        const tokens: string[] = [];
        for (let from = 0; ; from += 1000) {
            const { data, error } = await supabase
                .from("bills")
                .select("token")
                .eq("business_id", business.id)
                // an open claim, or a closed one whose screenshot hasn't been cleaned up yet
                .or("claimed_at.not.is.null,claim_proof.not.is.null")
                .range(from, from + 999);
            if (error) throw error;
            tokens.push(...data.map((b) => b.token as string));
            if (data.length < 1000) break;
        }
        await emptyFolder("qr", business.id);
        for (let i = 0; i < tokens.length; i += 8) await Promise.all(tokens.slice(i, i + 8).map((t) => emptyFolder("proofs", t)));
    } catch {
        return "failed";
    }

    const { error } = await supabase.rpc("delete_my_user", { dry_run: false });
    if (error) return "failed";
    // the user is gone; just clear this browser's session
    await supabase.auth.signOut({ scope: "local" }).catch(() => {});
    return "ok";
}
