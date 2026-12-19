"use client";
import { useState } from "react";
import { RotateCcw, Shuffle } from "lucide-react";
import Splash from "./Splash";
import { useBusiness } from "@/lib/business";
import { typeConfig } from "@/lib/business-types";
import { endDemo, startDemo } from "@/lib/demo";
import { DEMO_WORD } from "@/lib/demo-types";

/** On every app screen of a demo: what this is, and the ways out. */
export default function DemoBanner() {
    const { business } = useBusiness();
    const [leaving, setLeaving] = useState<string | null>(null);
    const [error, setError] = useState("");
    if (!business?.is_demo) return null;
    const type = typeConfig(business.type).key;

    // each one ends with a full page load, so the server sees the new (or no) session
    const go = (to: string) => window.location.assign(to);
    async function reset() {
        setLeaving(`Setting up your demo ${DEMO_WORD[type]} again…`);
        const err = await startDemo(type);
        if (err) {
            setLeaving(null);
            setError(err === "disabled" ? "The demo is switched off right now." : "Couldn't reset. Try again.");
            return;
        }
        go("/home");
    }
    async function leave(to: string, message: string) {
        setLeaving(message);
        await endDemo();
        go(to);
    }

    if (leaving) return <Splash cover message={leaving} />;

    const btn = "press h-9 px-3.5 rounded-full text-[13px] font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap";
    return (
        <div role="region" aria-label="Demo" className="demo-bar bg-sky pt-[env(safe-area-inset-top)]">
            <div className="mx-auto w-full max-w-md lg:max-w-5xl px-5 py-2.5 flex flex-col lg:flex-row lg:items-center gap-2 lg:gap-4">
                <p className="text-[13px] lg:text-[14px] leading-snug font-medium">
                    You&apos;re trying a demo – your changes are private and reset in 24 hours.
                    {error && <span className="ml-1 text-late">{error}</span>}
                </p>
                <div className="flex gap-1.5 lg:ml-auto">
                    <button type="button" onClick={reset} className={`${btn} bg-white`}>
                        <RotateCcw size={14} strokeWidth={2.2} />
                        <span>
                            Reset<span className="hidden sm:inline"> demo</span>
                        </span>
                    </button>
                    <button type="button" onClick={() => leave("/demo", "Leaving the demo…")} className={`${btn} bg-white`}>
                        <Shuffle size={14} strokeWidth={2.2} />
                        <span>
                            Switch<span className="hidden sm:inline"> demo</span> type
                        </span>
                    </button>
                    <button type="button" onClick={() => leave("/login?mode=signup", "Leaving the demo…")} className={`${btn} bg-ink text-white`}>
                        <span>
                            Create<span className="hidden sm:inline"> my own</span> account
                        </span>
                    </button>
                </div>
            </div>
        </div>
    );
}
