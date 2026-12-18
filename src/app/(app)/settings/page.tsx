"use client";
import { useEffect, useRef, useState } from "react";
import BusinessSection from "@/components/settings/BusinessSection";
import ReminderSection from "@/components/settings/ReminderSection";
import PaymentsSection from "@/components/settings/PaymentsSection";
import AccountSection from "@/components/settings/AccountSection";
import TypeSection, { typeSectionLabel } from "@/components/settings/TypeSection";
import { LegalLinks, MadeBy } from "@/components/LegalLinks";
import Toast from "@/components/Toast";
import { useBusiness } from "@/lib/business";
import { useToast } from "@/lib/useToast";

function sectionsFor(type: string | null) {
    const typeLabel = typeSectionLabel(type);
    return [
        { id: "business", label: "Business" },
        ...(typeLabel ? [{ id: "type", label: typeLabel }] : []),
        { id: "payments", label: "Where customers pay" },
        { id: "reminders", label: "Reminder message" },
        { id: "account", label: "Account" },
    ];
}

export default function SettingsPage() {
    const { user, business } = useBusiness();
    const { toast, show, clear } = useToast();
    const sections = sectionsFor(business?.type ?? null);
    const [active, setActive] = useState("business");

    // while a clicked section scrolls into view, the scroll listener leaves the highlight alone
    const jumping = useRef<string | null>(null);

    // highlight the section in view (laptop side list)
    useEffect(() => {
        const update = () => {
            if (jumping.current) return;
            const els = [...document.querySelectorAll<HTMLElement>("[data-section]")];
            if (!els.length) return;
            const root = document.documentElement;
            // at the bottom the last sections can't reach the top, so the last one wins
            if (window.innerHeight + window.scrollY >= root.scrollHeight - 4) return setActive(els[els.length - 1].id);
            // otherwise: the last section whose top has passed a third of the way down
            const line = window.innerHeight / 3;
            const current = els.filter((el) => el.getBoundingClientRect().top <= line).pop() ?? els[0];
            setActive(current.id);
        };
        update();
        window.addEventListener("scroll", update, { passive: true });
        window.addEventListener("resize", update);
        return () => {
            window.removeEventListener("scroll", update);
            window.removeEventListener("resize", update);
        };
    }, [business?.id]);

    function jumpTo(e: React.MouseEvent, id: string) {
        const el = document.getElementById(id);
        if (!el) return;
        e.preventDefault();
        setActive(id);
        jumping.current = id;
        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
        history.replaceState(null, "", `#${id}`);
        // hand the highlight back to scrolling once the page stops moving
        let timer = window.setTimeout(done, 1200);
        function done() {
            window.clearTimeout(timer);
            window.removeEventListener("scrollend", done);
            jumping.current = null;
        }
        window.addEventListener("scrollend", done, { once: true });
        if (reduce) timer = window.setTimeout(done, 50);
    }

    if (!business) return null;

    return (
        <main className="px-5 pt-[calc(env(safe-area-inset-top)+16px)] lg:pt-10">
            <header className="in">
                <h1 className="text-[34px] lg:text-[40px] font-bold tracking-[-1.6px]">Settings</h1>
                <p className="text-[15px] text-muted truncate">{business.name}</p>
            </header>

            <div className="mt-6 lg:mt-8 grid grid-cols-1 lg:grid-cols-[200px_minmax(0,1fr)] lg:gap-10 items-start">
                <nav aria-label="Settings sections" className="hidden lg:flex sticky top-10 flex-col gap-1">
                    {sections.map((s) => (
                        <a
                            key={s.id}
                            href={`#${s.id}`}
                            onClick={(e) => jumpTo(e, s.id)}
                            aria-current={active === s.id ? "true" : undefined}
                            className={`side-link relative isolate h-11 px-4 rounded-full text-[15px] font-semibold flex items-center transition-colors duration-300 ease-ios ${active === s.id ? "bg-ink text-white" : "text-muted hover:text-ink"}`}
                        >
                            {active !== s.id && <span aria-hidden className="side-hover absolute inset-0 -z-10 rounded-full bg-mist" />}
                            {s.label}
                        </a>
                    ))}
                </nav>

                <div className="in flex flex-col gap-4 lg:gap-6 min-w-0" style={{ animationDelay: "60ms" }}>
                    <BusinessSection business={business} toast={show} />
                    <TypeSection key={business.type ?? ""} business={business} toast={show} />
                    <PaymentsSection business={business} toast={show} />
                    <ReminderSection business={business} toast={show} />
                    <AccountSection email={user?.email} />
                    <footer className="py-2 flex flex-col items-center gap-1 text-center">
                        <MadeBy />
                        <LegalLinks />
                        <p className="text-[13px] text-muted">Kab Doge? v1 · built for Banao Express</p>
                    </footer>
                </div>
            </div>

            <Toast toast={toast} onDone={clear} />
        </main>
    );
}
