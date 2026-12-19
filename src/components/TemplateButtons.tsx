"use client";
import { useState } from "react";
import { Download } from "lucide-react";
import Busy from "./Busy";
import { downloadCsv } from "@/lib/csv";
import { downloadXlsx } from "@/lib/sheet";

/** "Excel template" and "CSV template" downloads, with the right columns for the business type. */
export default function TemplateButtons({ people, rows, csv, className = "", small = false }: { people: string; rows: () => string[][]; csv: () => string; className?: string; small?: boolean }) {
    const size = small ? "h-11 px-3 text-[14px] justify-center" : "h-12 px-5 text-[15px]";
    const [busy, setBusy] = useState(false);
    const name = `kab-doge-${people.replace(/\s+/g, "-")}-template`;
    return (
        <div className={`${small ? "grid grid-cols-2 max-w-[340px]" : "flex flex-wrap"} gap-2 ${className}`}>
            <button
                type="button"
                disabled={busy}
                onClick={async () => {
                    setBusy(true);
                    try {
                        await downloadXlsx(`${name}.xlsx`, rows(), "Import");
                    } finally {
                        setBusy(false);
                    }
                }}
                className={`press ${size} rounded-full bg-ink text-white font-semibold flex items-center gap-2 cursor-pointer disabled:cursor-default`}
            >
                <Download size={17} strokeWidth={2} aria-hidden /> {busy ? <Busy>Preparing</Busy> : small ? "Excel" : "Excel template"}
            </button>
            <button
                type="button"
                onClick={() => downloadCsv(`${name}.csv`, csv())}
                className={`press ${size} rounded-full bg-white text-ink font-semibold flex items-center gap-2 cursor-pointer`}
            >
                <Download size={17} strokeWidth={2} aria-hidden /> {small ? "CSV" : "CSV template"}
            </button>
        </div>
    );
}
