"use client";
import { useEffect, useState } from "react";
import BusinessSection from "@/components/settings/BusinessSection";
import ReminderSection from "@/components/settings/ReminderSection";
import PaymentsSection from "@/components/settings/PaymentsSection";
import AccountSection from "@/components/settings/AccountSection";
import Toast from "@/components/Toast";
import { useBusiness } from "@/lib/business";
import { useToast } from "@/lib/useToast";

const sections = [
    { id: "business", label: "Business" },
    { id: "payments", label: "Where customers pay" },
    { id: "reminders", label: "Reminder message" },
    { id: "account", label: "Account" },
];

export default function SettingsPage() {
    const { user, business } = useBusiness();
    const { toast, show, clear } = useToast();
    const [active, setActive] = useState(sections[0].id);

    // highlight the section in view (laptop side list)
    useEffect(() => {
        const els = [...document.querySelectorAll<HTMLElement>("[data-section]")];
        const seen = new Map<string, number>();
        const io = new IntersectionObserver(
            (entries) => {
                for (const e of entries) seen.set(e.target.id, e.isIntersecting ? e.intersectionRatio : 0);
                const best = [...seen.entries()].sort((a, b) => b[1] - a[1])[0];
                if (best && best[1] > 0) setActive(best[0]);
            },
            { threshold: [0, 0.25, 0.5, 0.75, 1], rootMargin: "-10% 0px -40% 0px" },
        );
        els.forEach((el) => io.observe(el));
        return () => io.disconnect();
    }, [business?.id]);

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
                            aria-current={active === s.id ? "true" : undefined}
                            className={`h-11 px-4 rounded-full text-[15px] font-semibold flex items-center transition-colors duration-300 ease-ios ${active === s.id ? "bg-ink text-white" : "row text-muted"}`}
                        >
                            {s.label}
                        </a>
                    ))}
                </nav>

                <div className="in flex flex-col gap-4 lg:gap-6 min-w-0" style={{ animationDelay: "60ms" }}>
                    <BusinessSection business={business} toast={show} />
                    <PaymentsSection business={business} toast={show} />
                    <ReminderSection business={business} toast={show} />
                    <AccountSection email={user?.email} />
                    <p className="py-2 text-center text-[13px] text-muted">Kab Doge? v1 · built for Banao Express</p>
                </div>
            </div>

            <Toast toast={toast} onDone={clear} />
        </main>
    );
}
