"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { House, Users, ReceiptText, ShieldCheck, SlidersHorizontal, Plus, Route } from "lucide-react";
import Logo from "./Logo";
import { useIsAdding } from "@/lib/adding";
import { useLive } from "@/lib/live";
import { useType } from "@/lib/useType";

const baseLinks = [
    { href: "/home", label: "Home", icon: House },
    { href: "/customers", label: "Customers", icon: Users },
    { href: "/bills", label: "Bills", icon: ReceiptText },
    { href: "/verify", label: "To verify", icon: ShieldCheck },
    { href: "/settings", label: "Settings", icon: SlidersHorizontal },
];

// each link is h-12 (48px) + gap-1 (4px)
const STEP = 52;

export default function Sidebar() {
    const path = usePathname();
    const t = useType();
    const named = baseLinks.map((l) => (l.href === "/customers" ? { ...l, label: t.people } : l));
    // milk: Today's round after Bills
    const links = t.billing === "khata" ? [...named.slice(0, 3), { href: "/round", label: "Today's round", icon: Route }, ...named.slice(3)] : named;
    const active = links.findIndex((l) => path.startsWith(l.href));
    const { claims } = useLive();
    const adding = useIsAdding();

    return (
        <aside className="fixed-bar hidden lg:flex fixed inset-y-0 left-0 z-40 w-64 flex-col border-r border-line bg-white px-5 py-7">
            <Link href="/home" className="side-logo flex items-center gap-2.5 px-2 w-fit">
                <Logo size={32} />
                <span className="text-[17px] font-semibold tracking-tight">Kab Doge?</span>
            </Link>

            <nav className="relative mt-10 flex flex-col gap-1">
                {/* sliding black pill behind the active link */}
                <span
                    aria-hidden
                    className="absolute left-0 right-0 top-0 h-12 rounded-full bg-ink transition-[transform,opacity] duration-250 ease-ios"
                    style={{
                        transform: `translateY(${Math.max(active, 0) * STEP}px)`,
                        opacity: active < 0 ? 0 : 1,
                    }}
                />
                {links.map(({ href, label, icon: Icon }, i) => {
                    const on = i === active;
                    return (
                        <Link
                            key={href}
                            href={href}
                            aria-current={on ? "page" : undefined}
                            className={`side-link press relative z-10 h-12 flex items-center gap-3 rounded-full px-4 text-[15px] font-medium transition-colors duration-250 ease-ios ${on ? "text-white" : "text-muted hover:text-ink"
                                }`}
                        >
                            {!on && <span aria-hidden className="side-hover absolute inset-0 -z-10 rounded-full bg-mist" />}
                            <Icon size={19} strokeWidth={1.8} className="side-icon" />
                            {label}
                            {href === "/verify" && claims > 0 && (
                                <span className="ml-auto min-w-6 h-6 px-2 rounded-full bg-sky text-ink text-[12px] font-bold tabular-nums flex items-center justify-center">
                                    {claims}
                                </span>
                            )}
                        </Link>
                    );
                })}
            </nav>

            <div inert={adding} className={`mt-auto transition-[opacity,scale] duration-200 ease-ios ${adding ? "opacity-0 scale-90" : ""}`}>
                <Link
                    href="/customers/new"
                    className="side-add press flex items-center justify-center gap-2 rounded-full bg-ink py-3.5 text-[15px] font-semibold text-white"
                >
                    <Plus size={18} strokeWidth={2.2} className="side-plus" /> Add {t.person.toLowerCase()}
                </Link>
            </div>
        </aside>
    );
}