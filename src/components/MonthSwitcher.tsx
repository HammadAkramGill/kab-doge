"use client";
import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { monthLabel, recentMonths } from "@/lib/bills";

/** "December 2026 ⌄" pill with a small menu of the last 6 months. */
export default function MonthSwitcher({ month, onChange, tone = "light" }: { month: string; onChange: (m: string) => void; tone?: "light" | "dark" }) {
    const [open, setOpen] = useState(false);
    const box = useRef<HTMLDivElement>(null);
    const months = recentMonths(6);

    // click outside or Escape closes
    useEffect(() => {
        if (!open) return;
        const onDown = (e: PointerEvent) => box.current && !box.current.contains(e.target as Node) && setOpen(false);
        const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
        document.addEventListener("pointerdown", onDown);
        document.addEventListener("keydown", onKey);
        return () => {
            document.removeEventListener("pointerdown", onDown);
            document.removeEventListener("keydown", onKey);
        };
    }, [open]);

    const button =
        tone === "dark"
            ? "bg-white/10 hover:bg-white/15 text-white"
            : "bg-mist hover:bg-[#EAEAE7] text-ink";

    return (
        <div ref={box} className="relative">
            <button
                type="button"
                aria-haspopup="menu"
                aria-expanded={open}
                onClick={() => setOpen((o) => !o)}
                className={`press h-8 px-3 rounded-full ${button} transition-colors duration-250 text-[13px] font-semibold flex items-center gap-1 whitespace-nowrap cursor-pointer`}
            >
                {monthLabel(month, { month: "long", year: "numeric" })}
                <ChevronDown size={14} className={`transition-transform duration-250 ease-ios ${open ? "rotate-180" : ""}`} />
            </button>
            {open && (
                <div
                    role="menu"
                    className="in absolute z-40 left-0 top-10 w-[200px] rounded-[20px] bg-white text-ink p-1.5 shadow-[0_4px_12px_rgba(0,0,0,.16)] lg:shadow-[0_20px_40px_-12px_rgba(0,0,0,.35)] ring-1 ring-black/5"
                   
                >
                    {months.map((m) => {
                        const on = m === month;
                        return (
                            <button
                                key={m}
                                type="button"
                                role="menuitemradio"
                                aria-checked={on}
                                onClick={() => {
                                    onChange(m);
                                    setOpen(false);
                                }}
                                className={`row w-full h-10 px-3 rounded-[14px] flex items-center justify-between text-[14px] cursor-pointer ${on ? "font-bold bg-mist" : "font-medium"}`}
                            >
                                {monthLabel(m, { month: "long", year: "numeric" })}
                                {on && <Check size={16} strokeWidth={2.2} />}
                            </button>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
