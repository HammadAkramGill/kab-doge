"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import BusinessSection from "@/components/settings/BusinessSection";
import MessagesSection from "@/components/settings/MessagesSection";
import CollectingSection from "@/components/settings/CollectingSection";
import PaymentsSection from "@/components/settings/PaymentsSection";
import AccountSection from "@/components/settings/AccountSection";
import DataSection from "@/components/settings/DataSection";
import TypeSection, { typeSectionLabel } from "@/components/settings/TypeSection";
import VacationsSection from "@/components/settings/VacationsSection";
import { typeConfig } from "@/lib/business-types";
import { LegalLinks, MadeBy } from "@/components/LegalLinks";
import Toast from "@/components/Toast";
import { useBusiness } from "@/lib/business";
import { useEntrance } from "@/lib/useEntrance";
import { useToast } from "@/lib/useToast";
import { useWide } from "@/lib/useWide";

function sectionsFor(type: string | null) {
    const typeLabel = typeSectionLabel(type);
    return [
        { id: "business", label: "Business" },
        ...(typeLabel ? [{ id: "type", label: typeLabel }] : []),
        ...(typeConfig(type).vacations ? [{ id: "vacations", label: "Vacations" }] : []),
        { id: "payments", label: "Where customers pay" },
        { id: "collecting", label: "Who collects" },
        { id: "messages", label: "Messages" },
        { id: "data", label: "Data" },
        { id: "account", label: "Account" },
    ];
}

export default function SettingsPage() {
    const { user, business } = useBusiness();
    const { toast, show, clear } = useToast();
    const still = useEntrance("settings");
    const sections = sectionsFor(business?.type ?? null);
    const [active, setActive] = useState("business");

    // while a clicked section scrolls into view, the scroll listener leaves the highlight alone
    const jumping = useRef<string | null>(null);

    // highlight the section in view (laptop side list; phones don't have one, so nothing is measured there)
    const wide = useWide();
    useEffect(() => {
        if (!wide) return;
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
    }, [business?.id, wide]);

    const content = useRef<HTMLDivElement>(null);
    const stopJump = useRef<() => void>(() => {});

    // Scrolls so the section's top sits just under the page edge. Sections above may still be
    // loading and growing, so this is re-aimed whenever the content changes size.
    const aim = useCallback((id: string, smooth: boolean) => {
        const el = document.getElementById(id);
        if (!el) return;
        const offset = window.matchMedia("(min-width: 1024px)").matches ? 40 : 16;
        const max = document.documentElement.scrollHeight - window.innerHeight;
        const top = Math.max(0, Math.min(el.getBoundingClientRect().top + window.scrollY - offset, max));
        if (Math.abs(top - window.scrollY) < 2) return;
        window.scrollTo({ top, behavior: smooth ? "smooth" : "auto" });
    }, []);

    const jump = useCallback(
        (id: string, smooth: boolean) => {
            stopJump.current();
            setActive(id); // highlight at once, whatever the page is still doing
            jumping.current = id;
            history.replaceState(null, "", `#${id}`);
            const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
            // wait a frame so anything that just rendered has its size
            const frame = requestAnimationFrame(() => aim(id, smooth && !reduce));

            let first = true;
            const resized = new ResizeObserver(() => {
                if (first) return void (first = false); // fires once on observe
                aim(id, false);
                settle();
            });
            if (content.current) resized.observe(content.current);

            // hand the highlight back to scrolling once the page has been still for a moment
            let quiet = 0;
            const settle = () => {
                window.clearTimeout(quiet);
                quiet = window.setTimeout(stop, 400);
            };
            const cap = window.setTimeout(stop, 3000);
            window.addEventListener("scroll", settle, { passive: true });
            settle();
            function stop() {
                cancelAnimationFrame(frame);
                resized.disconnect();
                window.clearTimeout(quiet);
                window.clearTimeout(cap);
                window.removeEventListener("scroll", settle);
                if (jumping.current === id) jumping.current = null;
                stopJump.current = () => {};
            }
            stopJump.current = stop;
        },
        [aim],
    );

    function jumpTo(e: React.MouseEvent, id: string) {
        if (!document.getElementById(id)) return;
        e.preventDefault();
        jump(id, true);
    }

    // /settings#account opened directly: go there once the page is in
    useEffect(() => {
        if (!business?.id) return;
        const id = decodeURIComponent(window.location.hash.slice(1));
        if (!id || !document.getElementById(id)?.hasAttribute("data-section")) return;
        const frame = requestAnimationFrame(() => jump(id, false));
        return () => cancelAnimationFrame(frame);
    }, [business?.id, jump]);

    useEffect(() => () => stopJump.current(), []);

    if (!business) return null;

    return (
        <main data-still={still} className="px-5 pt-[calc(var(--sat)+16px)] lg:pt-10">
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
                            className={`side-link relative isolate h-11 px-4 rounded-full text-[15px] font-semibold flex items-center transition-colors duration-200 ease-ios ${active === s.id ? "bg-ink text-white" : "text-muted hover:text-ink"}`}
                        >
                            {active !== s.id && <span aria-hidden className="side-hover absolute inset-0 -z-10 rounded-full bg-mist" />}
                            {s.label}
                        </a>
                    ))}
                </nav>

                <div ref={content} className="in flex flex-col gap-4 lg:gap-6 min-w-0" style={{ animationDelay: "70ms" }}>
                    <BusinessSection business={business} toast={show} />
                    <TypeSection key={business.type ?? ""} business={business} toast={show} />
                    <VacationsSection key={`v-${business.type ?? ""}`} business={business} toast={show} />
                    <PaymentsSection business={business} toast={show} />
                    <CollectingSection business={business} toast={show} />
                    <MessagesSection business={business} toast={show} />
                    <DataSection />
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
