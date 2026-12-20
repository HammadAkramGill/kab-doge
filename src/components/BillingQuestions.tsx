"use client";
import { useId } from "react";
import { Minus, Plus } from "lucide-react";
import { ADVANCE_DAYS, billingCycle, ordinal, type BusinessSettings, type TypeConfig } from "@/lib/business-types";

type Size = "setup" | "settings";

/** A − value + control for a day of the month or a number of days. */
function Stepper({ label, value, min, max, onChange, show, note, size }: { label: string; value: number; min: number; max: number; onChange: (n: number) => void; show: (n: number) => React.ReactNode; note?: string; size: Size }) {
    const id = useId();
    const box = size === "setup" ? "h-14 rounded-[18px] px-2" : "h-13 rounded-[16px] px-1.5";
    const btn = "press size-10 rounded-full bg-white flex items-center justify-center cursor-pointer disabled:opacity-35 disabled:cursor-default";
    return (
        <div className="flex flex-col gap-1.5">
            <span id={id} className="text-sm font-semibold">{label}</span>
            <div className={`${box} bg-mist flex items-center justify-between`} role="group" aria-labelledby={id}>
                <button type="button" aria-label="Less" disabled={value <= min} onClick={() => onChange(Math.max(min, value - 1))} className={btn}>
                    <Minus size={18} strokeWidth={2} />
                </button>
                <span className="text-base font-semibold tabular-nums" aria-live="polite">{show(value)}</span>
                <button type="button" aria-label="More" disabled={value >= max} onClick={() => onChange(Math.min(max, value + 1))} className={btn}>
                    <Plus size={18} strokeWidth={2} />
                </button>
            </div>
            {note && <span className="text-[13px] text-muted">{note}</span>}
        </div>
    );
}

const days = (n: number) => (
    <>
        {n} <span className="font-normal text-muted">{n === 1 ? "day" : "days"}</span>
    </>
);

/** The settings keys these questions write. */
export const BILLING_KEYS = ["billing_cycle", "billing_day", "grace_days"] as const;

/** due_day to save: an ISP on a fixed cycle keeps it in step with the billing day. */
export function dueDayFor(t: TypeConfig, dueDay: number, settings: BusinessSettings) {
    const c = billingCycle(settings);
    return t.due === "cycle" && c.cycle === "fixed" ? c.day : dueDay;
}

/**
 * The billing question for the business's type, as grid children (a single column in setup, two
 * columns in Settings): a due day for tuition and vans, the khata's due day for milk, grace days for
 * gyms, and the billing cycle plus grace days for internet.
 */
export default function BillingQuestions({ t, dueDay, settings, onChange, size }: { t: TypeConfig; dueDay: number; settings: BusinessSettings; onChange: (dueDay: number, settings: BusinessSettings) => void; size: Size }) {
    const grace = settings.grace_days ?? 3;
    const setGrace = (n: number) => onChange(dueDay, { ...settings, grace_days: n });

    if (t.due === "grace")
        return <Stepper size={size} label="Grace days after a membership ends" value={grace} min={0} max={15} onChange={setGrace} show={days} note="Members renew on their own date." />;

    if (t.due === "cycle") {
        const { cycle, day } = billingCycle(settings);
        const pick = (c: "fixed" | "anniversary") => onChange(dueDay, { ...settings, billing_cycle: c, billing_day: day });
        const opt = (on: boolean) =>
            `press min-h-13 rounded-[16px] px-3.5 py-2 text-left text-[14px] leading-tight font-semibold cursor-pointer transition-colors duration-200 ease-ios ${on ? "bg-ink text-white" : "bg-mist text-ink"}`;
        return (
            <>
                <fieldset className="flex flex-col gap-1.5">
                    <legend className="text-sm font-semibold mb-1.5">Billing cycle</legend>
                    <div className="grid grid-cols-2 gap-2">
                        <button type="button" aria-pressed={cycle === "fixed"} onClick={() => pick("fixed")} className={opt(cycle === "fixed")}>
                            Same date for everyone
                        </button>
                        <button type="button" aria-pressed={cycle === "anniversary"} onClick={() => pick("anniversary")} className={opt(cycle === "anniversary")}>
                            Each subscriber&apos;s own date
                        </button>
                    </div>
                    <span className="text-[13px] text-muted">
                        {cycle === "fixed"
                            ? `Next month's bills are made ${ADVANCE_DAYS} days before the ${ordinal(day)}.`
                            : `Renews on the day they were connected. Each bill is made ${ADVANCE_DAYS} days before it runs out.`}
                    </span>
                </fieldset>
                {cycle === "fixed" && (
                    <Stepper
                        size={size}
                        label="Everyone renews on"
                        value={day}
                        min={1}
                        max={28}
                        onChange={(n) => onChange(n, { ...settings, billing_cycle: "fixed", billing_day: n })}
                        show={(n) => (
                            <>
                                {ordinal(n)} <span className="font-normal text-muted">of the month</span>
                            </>
                        )}
                    />
                )}
                <Stepper size={size} label="Grace days before suspension" value={grace} min={0} max={15} onChange={setGrace} show={days} note="Shown as Expired first, then Suspended. Your router isn't touched." />
            </>
        );
    }

    const milk = t.due === "milk";
    return (
        <Stepper
            size={size}
            label={milk ? "Bill goes out on the 1st, due by" : "Fees due on"}
            value={dueDay}
            min={1}
            max={28}
            onChange={(n) => onChange(n, settings)}
            show={(n) => (
                <>
                    {ordinal(n)} <span className="font-normal text-muted">{size === "setup" && !milk ? "of every month" : "of the month"}</span>
                </>
            )}
            note={milk ? "Each month's khata is totalled on the 1st. Money paid before then counts towards it." : undefined}
        />
    );
}
