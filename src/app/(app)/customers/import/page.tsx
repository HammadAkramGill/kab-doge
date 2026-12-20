"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, FileUp, RotateCcw } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useBusiness } from "@/lib/business";
import { useType } from "@/lib/useType";
import { usePlans } from "@/lib/plans";
import { refreshBills } from "@/lib/useBills";
import { useEntrance } from "@/lib/useEntrance";
import { addMonths, formatRs, monthStart } from "@/lib/bills";
import { SHEET_ACCEPT, isSheetFile, readTable } from "@/lib/sheet";
import { columnsFor, readImport, templateCsv, templateRows, type ImportResult } from "@/lib/import";
import Busy from "@/components/Busy";
import { formatPhone } from "@/lib/phone";
import TemplateButtons from "@/components/TemplateButtons";

export default function ImportCustomersPage() {
    const router = useRouter();
    const { business } = useBusiness();
    const t = useType();
    const { plans } = usePlans();
    const still = useEntrance("import");
    const file = useRef<HTMLInputElement>(null);
    const [fileName, setFileName] = useState("");
    const [result, setResult] = useState<ImportResult | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [progress, setProgress] = useState("");
    const [reading, setReading] = useState(false);

    const people = t.people.toLowerCase();
    const cols = useMemo(() => columnsFor(t, plans ?? []), [t, plans]);
    const ready = result?.rows.filter((r) => r.patch && !r.error) ?? [];
    const bad = result?.rows.filter((r) => r.error) ?? [];

    async function pick(f: File | undefined) {
        if (!f) return;
        setError("");
        if (t.plans && plans === null) return setError(`Still loading your ${t.plans.many.toLowerCase()}. Try again in a moment.`);
        if (f.size > 2 * 1024 * 1024) return setError("That file is over 2 MB. Split it and import in parts.");
        if (!isSheetFile(f)) return setError("Pick an Excel (.xlsx, .xls) or CSV file.");
        setReading(true);
        try {
            const table = await readTable(f);
            setFileName(f.name);
            setResult(readImport(table, t, plans ?? [], business?.settings));
        } catch {
            setError("Couldn't read that file. Save it again as .xlsx or CSV and try again.");
        } finally {
            setReading(false);
        }
    }

    async function importAll() {
        if (!business || busy || !ready.length) return;
        setBusy(true);
        setError("");
        try {
            // in groups, so a big file doesn't time out
            const made: { id: string; opening: number }[] = [];
            for (let i = 0; i < ready.length; i += 100) {
                const part = ready.slice(i, i + 100);
                setProgress(`Saving ${Math.min(i + part.length, ready.length)} of ${ready.length}`);
                const { data, error } = await supabase
                    .from("customers")
                    .insert(part.map((r) => ({ ...r.patch, business_id: business.id })))
                    .select("id");
                if (error || !data || data.length !== part.length) throw new Error("not saved");
                data.forEach((d: { id: string }, j) => made.push({ id: d.id, opening: part[j].opening }));
            }
            // money owed from before Kab Doge: one unpaid bill for last month, "Opening balance"
            const openings = made.filter((m) => m.opening > 0);
            if (openings.length) {
                setProgress("Adding opening balances");
                const month = addMonths(monthStart(), -1);
                const { error } = await supabase.from("bills").upsert(
                    openings.map((m) => ({ business_id: business.id, customer_id: m.id, month, amount: m.opening, breakdown: { opening_balance: m.opening } })),
                    { onConflict: "customer_id,month", ignoreDuplicates: true },
                );
                if (error) setError("Imported, but the opening balances couldn't be added.");
            }
            setProgress("Making this month's bills");
            await refreshBills(business).catch(() => {});
            router.replace(`/customers?imported=${made.length}`);
        } catch {
            setError(`Couldn't import. Nothing after the last saved group was added. Check your internet and try again.`);
        } finally {
            setBusy(false);
            setProgress("");
        }
    }

    function reset() {
        setResult(null);
        setFileName("");
        setError("");
        if (file.current) file.current.value = "";
    }

    return (
        <main data-still={still} className="px-5 pt-[calc(var(--sat)+16px)] lg:pt-10 pb-10">
            <header className="in flex items-center gap-3">
                <Link href="/customers" aria-label={`Back to ${people}`} className="press size-11 rounded-full bg-mist flex items-center justify-center">
                    <ChevronLeft size={22} strokeWidth={1.9} />
                </Link>
                <h1 className="text-[28px] lg:text-[34px] font-bold tracking-[-1.2px]">Import {people}</h1>
            </header>

            {!result && (
                <div className="in mt-7 grid gap-4 lg:grid-cols-2 lg:gap-6 max-w-4xl" style={{ animationDelay: "70ms" }}>
                    <section className="rounded-[28px] bg-sky p-5 lg:p-7">
                        <p className="text-[13px] font-semibold text-ink/60">Step 1</p>
                        <h2 className="mt-1 text-[20px] font-bold tracking-tight">Get the template</h2>
                        <p className="mt-1 text-[15px] text-ink/70">Fill it in Excel or Google Sheets, one {t.person.toLowerCase()} a line. Your own sheet works too if the columns are close.</p>
                        <TemplateButtons people={people} rows={() => templateRows(t, plans ?? [])} csv={() => templateCsv(t, plans ?? [])} className="mt-5" />
                        <p className="mt-5 text-[13px] font-semibold text-ink/60">Columns</p>
                        <ul className="mt-2 flex flex-wrap gap-1.5">
                            {cols.map((c) => (
                                <li key={c.key} className={`h-7 px-2.5 rounded-full text-[12px] font-semibold flex items-center ${c.key === "name" ? "bg-ink text-white" : "bg-white/70"}`}>
                                    {c.header}
                                </li>
                            ))}
                        </ul>
                        <p className="mt-3 text-[13px] text-ink/60">
                            Opening balance is money they owed before: it becomes an unpaid bill for last month. Leave any column empty if you don&apos;t have it.
                        </p>
                    </section>

                    <section className="rounded-[28px] border border-line p-5 lg:p-7 flex flex-col">
                        <p className="text-[13px] font-semibold text-muted">Step 2</p>
                        <h2 className="mt-1 text-[20px] font-bold tracking-tight">Upload your file</h2>
                        <label className="press mt-4 flex-1 min-h-[180px] rounded-[22px] border-2 border-dashed border-line bg-mist/50 flex flex-col items-center justify-center gap-2 text-center px-6 cursor-pointer">
                            <span className="size-12 rounded-full bg-white flex items-center justify-center">
                                <FileUp size={22} strokeWidth={1.9} />
                            </span>
                            <span className="text-[16px] font-semibold">{reading ? <Busy>Reading</Busy> : "Choose an Excel or CSV file"}</span>
                            <span className="text-[13px] text-muted">.xlsx, .xls or .csv · You&apos;ll see every line before anything is saved</span>
                            <input ref={file} type="file" accept={SHEET_ACCEPT} className="sr-only" onChange={(e) => pick(e.target.files?.[0])} />
                        </label>
                        {error && (
                            <p role="alert" className="mt-3 text-sm font-medium text-late">
                                {error}
                            </p>
                        )}
                    </section>
                </div>
            )}

            {result && (
                <div className="pop mt-6 max-w-5xl">
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="h-9 px-3.5 rounded-full bg-mist text-[14px] font-semibold flex items-center max-w-full truncate">{fileName}</span>
                        <span className="h-9 px-3.5 rounded-full bg-mint text-paid text-[14px] font-bold flex items-center tabular-nums">{ready.length} ready</span>
                        {bad.length > 0 && <span className="h-9 px-3.5 rounded-full bg-coral text-late text-[14px] font-bold flex items-center tabular-nums">{bad.length} to fix</span>}
                        <button type="button" onClick={reset} className="press h-9 px-3.5 rounded-full text-[14px] font-semibold text-muted flex items-center gap-1.5 cursor-pointer">
                            <RotateCcw size={15} strokeWidth={2} /> Another file
                        </button>
                    </div>

                    {result.error && <p role="alert" className="mt-4 text-[15px] font-medium text-late">{result.error}</p>}
                    {result.unknownColumns.length > 0 && (
                        <p className="mt-3 text-[13px] text-muted">Skipped columns we don&apos;t use: {result.unknownColumns.join(", ")}.</p>
                    )}
                    {bad.length > 0 && (
                        <p className="mt-3 text-[14px] text-ink/70">Lines in red are left out. Fix them in your file and import it again, or import the rest now.</p>
                    )}

                    {result.rows.length > 0 && (
                        <div className="mt-4 rounded-[26px] border border-line overflow-hidden">
                            <div className="hidden lg:grid grid-cols-[56px_1.3fr_1fr_1fr_1fr_1.6fr] gap-3 px-5 h-11 items-center text-[13px] font-semibold text-muted border-b border-line">
                                <span>Line</span>
                                <span>Name</span>
                                <span>Phone</span>
                                <span>{t.plans ? t.plans.one : t.billing === "khata" ? "Daily" : `Monthly ${t.charge}`}</span>
                                <span>Opening</span>
                                <span>Check</span>
                            </div>
                            <ul className="max-h-[60vh] overflow-y-auto">
                                {result.rows.map((r) => (
                                    <li
                                        key={r.line}
                                        className={`px-4 lg:px-5 py-3 border-t border-line first:border-t-0 lg:grid lg:grid-cols-[56px_1.3fr_1fr_1fr_1fr_1.6fr] lg:gap-3 lg:items-center text-[14px] ${r.error ? "bg-coral/45" : ""}`}
                                    >
                                        <span className="hidden lg:block text-muted tabular-nums">{r.line}</span>
                                        <span className="font-semibold truncate block">
                                            <span className="lg:hidden text-muted font-normal tabular-nums">{r.line} · </span>
                                            {r.name || <span className="text-muted font-normal">No name</span>}
                                        </span>
                                        <span className="text-muted tabular-nums truncate hidden lg:block">{r.phone ? formatPhone(r.phone) : "—"}</span>
                                        <span className="tabular-nums truncate hidden lg:block">{r.summary || "—"}</span>
                                        <span className="tabular-nums hidden lg:block">{r.opening ? formatRs(r.opening) : "—"}</span>
                                        <span className={`block mt-0.5 lg:mt-0 text-[13px] lg:text-[14px] ${r.error ? "text-late font-semibold" : "text-paid font-semibold"}`}>
                                            {r.error ?? (
                                                <>
                                                    Ready
                                                    <span className="lg:hidden font-normal text-muted">
                                                        {[r.phone && formatPhone(r.phone), r.summary, r.opening ? `${formatRs(r.opening)} owed` : ""].filter(Boolean).map((s) => ` · ${s}`)}
                                                    </span>
                                                </>
                                            )}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}

                    {error && (
                        <p role="alert" className="mt-4 text-sm font-medium text-late">
                            {error}
                        </p>
                    )}
                    <div className="sticky bottom-[calc(env(safe-area-inset-bottom)+108px)] lg:bottom-6 mt-5 flex">
                        <button
                            type="button"
                            disabled={busy || !ready.length}
                            onClick={importAll}
                            className="press h-14 w-full lg:w-auto lg:px-10 rounded-full bg-ink text-white text-base font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-default lg:shadow-[0_10px_30px_-12px_rgba(0,0,0,.45)]"
                        >
                            {busy ? <Busy>{progress || "Importing"}</Busy> : ready.length ? `Import ${ready.length} ${ready.length === 1 ? t.person.toLowerCase() : people}` : "Nothing to import"}
                        </button>
                    </div>
                </div>
            )}
        </main>
    );
}

