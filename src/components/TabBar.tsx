"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { House, Users, ReceiptText, SlidersHorizontal, Plus } from "lucide-react";
import { useIsAdding } from "@/lib/adding";
import { useLive } from "@/lib/live";
import { useType } from "@/lib/useType";

const tabs = [
    { href: "/home", label: "Home", icon: House },
    { href: "/customers", label: "Customers", icon: Users },
    { href: "/bills", label: "Bills", icon: ReceiptText },
    { href: "/settings", label: "Settings", icon: SlidersHorizontal },
];

export default function TabBar() {
    const path = usePathname();
    // To verify has no tab of its own on the phone: it sits with Bills
    const at = path.startsWith("/verify") ? "/bills" : path;
    const active = Math.max(0, tabs.findIndex((t) => at.startsWith(t.href)));
    const { claims } = useLive();
    const t = useType();
    const adding = useIsAdding();

    return (
        <div
            className="fixed-bar lg:hidden fixed inset-x-0 bottom-0 z-50 pointer-events-none"
            style={{ paddingBottom: "max(env(safe-area-inset-bottom), 20px)" }}
        >
            <div className="mx-auto max-w-md px-5 flex items-center justify-between">
                <nav className="pointer-events-auto relative flex gap-1 p-1.5 rounded-full bg-ink shadow-[0_4px_10px_rgba(0,0,0,.18)]">
                    <span
                        aria-hidden
                        className="absolute top-1.5 left-1.5 size-14 rounded-full bg-white transition-transform duration-450 ease-ios"
                        style={{ transform: `translateX(${active * 60}px)` }}
                    />
                    {tabs.map((tab, i) => {
                        const Icon = tab.icon;
                        return (
                            <Link
                                key={tab.href}
                                href={tab.href}
                                aria-label={tab.href === "/bills" && claims > 0 ? `${tab.label}, ${claims} to verify` : tab.href === "/customers" ? t.people : tab.label}
                                aria-current={i === active ? "page" : undefined}
                                className={`press relative z-10 size-14 rounded-full flex items-center justify-center transition-colors duration-300 ease-ios ${i === active ? "text-ink" : "text-white"}`}
                            >
                                <Icon size={22} strokeWidth={1.8} />
                                {tab.href === "/bills" && claims > 0 && (
                                    <span aria-hidden className={`absolute top-3 right-3 size-2.5 rounded-full bg-[#5AA9E6] ring-2 ${i === active ? "ring-white" : "ring-ink"}`} />
                                )}
                            </Link>
                        );
                    })}
                </nav>
                {/* not while adding already: fades out, and can't be tapped or reached with Tab */}
                <div inert={adding} className={`transition-[opacity,scale] duration-200 ease-ios ${adding ? "opacity-0 scale-90" : ""}`}>
                    <Link
                        href="/customers/new"
                        aria-label={`Add ${t.person.toLowerCase()}`}
                        className="press pointer-events-auto size-[68px] rounded-full bg-ink text-white flex items-center justify-center shadow-[0_4px_10px_rgba(0,0,0,.18)]"
                    >
                        <Plus size={26} strokeWidth={2} />
                    </Link>
                </div>
            </div>
        </div>
    );
}