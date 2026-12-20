"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import BackButton from "@/components/BackButton";
import Logo from "@/components/Logo";
import Splash from "@/components/Splash";
import { LegalLinks } from "@/components/LegalLinks";
import { typeConfig, type TypeKey } from "@/lib/business-types";
import { DEMO_TYPES, DEMO_WORD } from "@/lib/demo-types";
import { Dots } from "@/components/Busy";

const TONE: Record<string, string> = { tuition: "bg-sky", gym: "bg-coral", school_van: "bg-butter", milk: "bg-mint", isp: "bg-mist" };

export default function DemoPage() {
    const [making, setMaking] = useState<TypeKey | null>(null);
    const [error, setError] = useState("");
    // someone signed in with a real account: trying the demo signs them out here first
    const [real, setReal] = useState<string | null>(null);
    const started = useRef(false);

    useEffect(() => {
        // a card tapped before the page was ready
        const early = DEMO_TYPES.find((d) => d.type === window.__kdTap);
        if (early) {
             
            pick(early.type);
            return;
        }
        // what makes a demo is only fetched once the page is up, so it's there by the time a card is tapped
        import("@/lib/demo").then((m) => m.realAccount()).then(setReal, () => {});
        import("@/lib/demo-seed").catch(() => {});
        // once, on arrival
         
    }, []);

    async function pick(type: TypeKey) {
        window.__kdTap = null;
        if (started.current) return;
        started.current = true;
        setMaking(type);
        setError("");
        const err = await import("@/lib/demo").then((m) => m.startDemo(type)).catch(() => "failed" as const);
        if (!err) {
            // a full load, so the server sees the new session straight away
            // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- the proxy has to see the new cookie
            window.location.assign("/home");
            return;
        }
        started.current = false;
        setMaking(null);
        setError(err === "disabled" ? "The demo isn't switched on right now. Please try again later." : "Couldn't set up the demo. Check your internet and try again.");
    }

    if (making) return <Splash cover message={`Setting up your demo ${DEMO_WORD[making]}…`} />;

    return (
        <main className="min-h-dvh w-full max-w-md lg:max-w-4xl mx-auto flex flex-col px-5 pt-[calc(env(safe-area-inset-top)+16px)] pb-[max(env(safe-area-inset-bottom),40px)] lg:justify-center lg:py-12">
            <div className="flex items-center gap-2 sm:gap-3">
                <BackButton parent="/" />
                <Link href="/" aria-label="Kab Doge? home" className="in press size-13 rounded-full bg-mist flex items-center justify-center">
                    <Logo />
                </Link>
            </div>
            <h1 className="in mt-8 text-[34px] lg:text-[44px] leading-[1.05] font-bold tracking-[-1.6px]" style={{ animationDelay: "20ms" }}>
                Try Kab Doge? as…
            </h1>
            <p className="in mt-3 max-w-xl text-[17px] leading-relaxed text-muted" style={{ animationDelay: "30ms" }}>
                Pick a business. You get your own copy with sample customers and bills. No sign-up, and nothing you do here reaches anyone.
            </p>
            {real !== null && (
                <p className="in mt-3 text-[15px] font-medium" style={{ animationDelay: "40ms" }}>
                    You&apos;re signed in{real ? ` as ${real}` : ""}. Trying the demo signs you out here; your account isn&apos;t changed.
                </p>
            )}

            <ul className="mt-8 grid grid-cols-1 lg:grid-cols-6 gap-3">
                {DEMO_TYPES.map((d, i) => {
                    const t = typeConfig(d.type);
                    return (
                        <li key={d.type} className={`in lg:col-span-2 ${i === 3 ? "lg:col-start-2" : ""}`} style={{ animationDelay: `${50 + i * 20}ms` }}>
                            <button
                                type="button"
                                data-tap={d.type}
                                suppressHydrationWarning
                                onClick={() => pick(d.type)}
                                className={`well press w-full h-full min-h-[104px] lg:min-h-[176px] rounded-[26px] ${TONE[d.type]} p-5 flex lg:flex-col items-center lg:items-start gap-4 text-left cursor-pointer`}
                            >
                                <span className="size-13 shrink-0 rounded-[18px] bg-white flex items-center justify-center">
                                    <t.Icon size={24} strokeWidth={1.9} />
                                </span>
                                <span className="flex-1 min-w-0">
                                    <span className="block text-[20px] font-bold tracking-[-.4px]">{d.title}</span>
                                    <span className="block mt-0.5 text-[15px] text-ink/70">{d.line}</span>
                                </span>
                                <span aria-hidden className="relative size-10 shrink-0 rounded-full bg-ink text-white flex items-center justify-center lg:self-end">
                                    <span className="tap-label">
                                        <ArrowRight size={18} strokeWidth={2} />
                                    </span>
                                    <span className="tap-dots">
                                        <Dots />
                                    </span>
                                </span>
                            </button>
                        </li>
                    );
                })}
            </ul>

            {error && (
                <p role="alert" className="mt-4 text-sm font-medium text-late">
                    {error}
                </p>
            )}
            <p className="in mt-6 text-[14px] text-muted" style={{ animationDelay: "140ms" }}>
                Your demo is private and removed after 24 hours. Ready for the real thing?{" "}
                <Link href="/login?mode=signup" className="font-semibold text-ink underline underline-offset-[3px]">
                    Create an account
                </Link>
            </p>
            <LegalLinks className="mt-8 text-center lg:text-left" />
        </main>
    );
}
