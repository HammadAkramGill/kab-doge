"use client";

import Link from "next/link";
import { Upload } from "lucide-react";
import Section from "./Section";
import TemplateButtons from "@/components/TemplateButtons";
import { useType } from "@/lib/useType";
import { usePlans } from "@/lib/plans";
import { templateCsv, templateRows } from "@/lib/import";

/** Bring a list in: import from Excel or CSV, or download the template for this business type. */
export default function DataSection() {
    const t = useType();
    const { plans } = usePlans();
    const people = t.people.toLowerCase();
    return (
        <Section id="data" title="Data" subtitle={`Bring in your ${people} from a register, Excel or Google Sheets.`}>
            <div className="mt-5 flex flex-col gap-4">
                <Link href="/customers/import" className="press h-12 w-fit px-5 rounded-full bg-ink text-white text-[15px] font-semibold flex items-center gap-2">
                    <Upload size={17} strokeWidth={2.1} aria-hidden /> Import {people}
                </Link>
                <div>
                    <p className="text-[13px] font-semibold text-muted">Download template</p>
                    <TemplateButtons
                        people={people}
                        rows={() => templateRows(t, plans ?? [])}
                        csv={() => templateCsv(t, plans ?? [])}
                        small
                        className="mt-2 [&>button:last-child]:bg-mist"
                    />
                </div>
            </div>
        </Section>
    );
}
