import { addMonths, monthLabel, monthStart } from "@/lib/bills-format";

export type StartChoice = "this" | "next";

/** customers.bill_from for the choice: the first day of this month or of next month. */
export function billFrom(choice: StartChoice, today: string = monthStart()) {
    return choice === "this" ? today : addMonths(today, 1);
}

/** "Start billing": This month / Next month pills, with the month names. */
export default function StartBillingChoice({ value, onChange, month }: { value: StartChoice; onChange: (v: StartChoice) => void; month: string }) {
    const options: { value: StartChoice; label: string; sub: string }[] = [
        { value: "this", label: "This month", sub: monthLabel(month, { month: "long" }) },
        { value: "next", label: "Next month", sub: monthLabel(addMonths(month, 1), { month: "long" }) },
    ];
    return (
        <fieldset>
            <legend className="text-sm font-semibold mb-2">Start billing</legend>
            <div className="grid grid-cols-2 gap-2">
                {options.map((o) => {
                    const on = value === o.value;
                    return (
                        <button
                            key={o.value}
                            type="button"
                            aria-pressed={on}
                            onClick={() => onChange(o.value)}
                            className={`press h-14 rounded-full flex flex-col items-center justify-center leading-tight cursor-pointer transition-colors duration-300 ease-ios ${on ? "bg-ink text-white" : "bg-mist text-ink"}`}
                        >
                            <span className="text-[15px] font-semibold">{o.label}</span>
                            <span className={`text-[12px] ${on ? "text-white/70" : "text-muted"}`}>{o.sub}</span>
                        </button>
                    );
                })}
            </div>
            {value === "next" && <p className="mt-2 text-[13px] text-muted">No bill for {options[0].sub}. The first one is made on 1 {options[1].sub}.</p>}
        </fieldset>
    );
}
