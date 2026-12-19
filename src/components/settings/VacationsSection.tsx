"use client";
import { useEffect, useRef, useState } from "react";
import Section, { SaveBar } from "./Section";
import { VacationSettings, vacationError } from "../TypeSetup";
import { useBusiness, type Business } from "@/lib/business";
import { readVacations, typeConfig, type BusinessSettings } from "@/lib/business-types";
import { saveSettings } from "@/lib/settings";


function current(b: Business): BusinessSettings {
    const { breaks, charge } = readVacations(b.settings);
    return { vacations: breaks, vacation_charge: charge };
}

/** Tuition and vans: school breaks with exact dates, and how their days are charged. */
export default function VacationsSection({ business, toast }: { business: Business; toast: (m: string) => void }) {
    const { refresh } = useBusiness();
    const saved = current(business);
    const [value, setValue] = useState<BusinessSettings>(saved);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const changed = JSON.stringify(value) !== JSON.stringify(saved);

    // an older whole-month setting is saved once as date ranges, then never read in the old shape again
    const migrated = useRef(false);
    useEffect(() => {
        if (migrated.current || !readVacations(business.settings).legacy) return;
        migrated.current = true;
        saveSettings(business.id, current(business)).then((err) => {
            if (!err) refresh();
        });
    }, [business, refresh]);

    async function save(e: React.FormEvent) {
        e.preventDefault();
        if (busy) return;
        const problem = vacationError(value);
        if (problem) return setError(problem);
        setBusy(true);
        setError("");
        const sorted = { ...value, vacations: [...((value.vacations as { start: string }[]) ?? [])].sort((a, b) => a.start.localeCompare(b.start)) } as BusinessSettings;
        const err = await saveSettings(business.id, { vacations: sorted.vacations, vacation_charge: sorted.vacation_charge });
        setBusy(false);
        if (err) return setError("Couldn't save. Try again.");
        await refresh();
        setValue(sorted);
        toast("Saved");
    }

    if (!typeConfig(business.type).vacations) return null;
    return (
        <Section id="vacations" title="Vacations" subtitle={`School breaks change the ${typeConfig(business.type).charge} for the days they cover. Used from the next bill.`}>
            <form onSubmit={save}>
                <VacationSettings value={value} onChange={setValue} />
                {error && <p role="alert" className="mt-3 text-sm font-medium text-late">{error}</p>}
                {changed && (
                    <SaveBar
                        busy={busy}
                        onCancel={() => {
                            setValue(saved);
                            setError("");
                        }}
                    />
                )}
            </form>
        </Section>
    );
}

