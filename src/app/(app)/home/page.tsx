import Logo from "@/components/Logo";
import BusinessName from "@/components/BusinessName";
import { Bell, ChevronDown, TriangleAlert, Clock, Check, Plus, MessageCircle, Link2 } from "lucide-react";

const months = [["Jul", 78], ["Aug", 84], ["Sep", 81], ["Oct", 87], ["Nov", 90], ["Dec", 66]] as const;
const target = 90;

const needs = [
    { bg: "bg-coral", Icon: TriangleAlert, color: "text-late", title: "3 late", sub: "Rs 9,000 overdue", cta: "Remind all" },
    { bg: "bg-butter", Icon: Clock, color: "text-due", title: "5 due this week", sub: "Rs 15,000 coming", cta: "View list" },
    { bg: "bg-mint", Icon: Check, color: "text-paid", title: "2 paid today", sub: "+ Rs 6,000", cta: "See who" },
];

const actions = [
    { bg: "bg-sky", Icon: Plus, label: "Add" },
    { bg: "bg-mist", Icon: MessageCircle, label: "Remind" },
    { bg: "bg-mint", Icon: Check, label: "Mark paid" },
    { bg: "bg-butter", Icon: Link2, label: "Share" },
];

type Kind = "paid" | "due" | "late";

const kindStyle: Record<Kind, { label: string; bg: string; text: string; sign: string }> = {
    paid: { label: "Paid", bg: "bg-mint", text: "text-paid", sign: "+ " },
    due: { label: "Due", bg: "bg-butter", text: "text-due", sign: "" },
    late: { label: "Late", bg: "bg-coral", text: "text-late", sign: "" },
};

const activity: { initials: string; name: string; kind: Kind; sub: string; amount: string }[] = [
    { initials: "ZI", name: "Zainab Iqbal", kind: "paid", sub: "Easypaisa · 2 min ago", amount: "Rs 3,000" },
    { initials: "SM", name: "Saad Malik", kind: "paid", sub: "Cash · 1 h ago", amount: "Rs 3,000" },
    { initials: "BK", name: "Bilal Khan", kind: "late", sub: "Reminder sent · 3 h ago", amount: "Rs 3,000" },
    { initials: "HR", name: "Hina Raza", kind: "due", sub: "Due Fri 20 Dec", amount: "Rs 2,500" },
];

function Dot({ color, text }: { color: string; text: string }) {
    return (
        <span className="flex items-center gap-1.5">
            <span className="size-2 rounded-[3px]" style={{ background: color }} />
            {text}
        </span>
    );
}

export default function HomePage() {
    return (
        <main className="pt-[calc(env(safe-area-inset-top)+16px)] lg:pt-10">
            <header className="in px-5 flex items-center gap-3">
                <span className="lg:hidden size-13 rounded-full bg-mist flex items-center justify-center"><Logo /></span>
                <div className="flex-1 min-w-0">
                    <p className="text-sm text-muted">Salam,</p>
                    <p className="text-[19px] lg:text-3xl font-bold tracking-tight truncate"><BusinessName /></p>
                </div>
                <button
                    aria-label="Notifications, 3 new"
                    className="bell press relative size-13 rounded-full bg-mist flex items-center justify-center cursor-pointer"
                >
                    <Bell size={21} strokeWidth={1.8} />
                    <span className="bell-badge absolute -top-1 -right-1 size-5 rounded-full bg-[#E4572E] text-white text-[11px] font-semibold flex items-center justify-center ring-2 ring-white">
                        3
                    </span>
                </button>
            </header>

            <div className="grid grid-cols-1 lg:grid-cols-2 lg:gap-x-6 lg:gap-y-6 lg:px-5 lg:mt-6">
                {/* Hero card: top on mobile, left column on laptop */}
                <section
                    className="in mx-5 mt-4 lg:m-0 lg:col-start-1 lg:row-start-1 lg:row-span-2 rounded-[30px] bg-ink text-white p-5 lg:p-7 shadow-[0_24px_44px_-24px_rgba(0,0,0,.55)] flex flex-col"
                    style={{ animationDelay: "80ms" }}
                >
                    <div className="flex justify-between items-center gap-2">
                        <button className="press h-8 px-3 rounded-full bg-white/10 hover:bg-white/15 transition-colors duration-300 text-[13px] font-semibold flex items-center gap-1 whitespace-nowrap cursor-pointer">
                            December 2026 <ChevronDown size={14} />
                        </button>
                        <span className="h-8 px-3 rounded-full bg-[#4ADE80] text-ink text-[13px] font-bold flex items-center tabular-nums whitespace-nowrap">73% in</span>
                    </div>
                    <p className="mt-3.5 text-[clamp(40px,9vw,46px)] lg:text-[56px] font-bold tracking-[-2.4px] leading-none tabular-nums whitespace-nowrap">Rs 66,000</p>
                    <p className="mt-1.5 text-[15px] text-[#A3A3A0] tabular-nums">
                        collected of Rs 90,000 · <span className="text-[#4ADE80] font-semibold whitespace-nowrap">Rs 24,000 to go</span>
                    </p>
                    <div className="mt-4 h-[92px] lg:h-auto lg:min-h-[180px] lg:flex-1 flex gap-2" role="img" aria-label="Collections for the last 6 months">
                        {months.map(([m, v], i) => {
                            const now = i === months.length - 1;
                            return (
                                <div key={m} className="flex-1 flex flex-col items-center gap-1.5">
                                    <div className={`flex-1 w-full flex items-end ${now ? "rounded-[10px] border-[1.5px] border-dashed border-[#4A4A48]" : ""}`}>
                                        <div
                                            className={`grow-bar w-full rounded-[9px] ${now ? "bg-[#4ADE80]" : "bg-[#2E2E2C]"}`}
                                            style={{ height: `${(v / target) * 100}%`, animationDelay: `${250 + i * 60}ms` }}
                                        />
                                    </div>
                                    <span className={`text-[11px] font-semibold ${now ? "text-white" : "text-[#8A8A86]"}`}>{m}</span>
                                </div>
                            );
                        })}
                    </div>
                    <div className="mt-2.5 flex gap-3 text-xs text-[#A3A3A0] whitespace-nowrap tabular-nums">
                        <Dot color="#4ADE80" text="22 paid" />
                        <Dot color="#E5B83B" text="5 due" />
                        <Dot color="#E4572E" text="3 late" />
                        <span className="ml-auto">- - Rs 90k target</span>
                    </div>
                </section>

                {/* Needs you today: swipe on mobile, 3 columns across the bottom on laptop */}
                <section className="lg:col-span-2 lg:row-start-3">
                    <div className="in mx-5 lg:mx-0 mt-5 lg:mt-0 mb-2.5 flex justify-between items-baseline" style={{ animationDelay: "300ms" }}>
                        <h2 className="text-xl font-bold tracking-tight">Needs you today</h2>
                        <span className="text-sm text-muted lg:hidden">Swipe</span>
                    </div>
                    <div className="no-scrollbar flex lg:grid lg:grid-cols-3 gap-2.5 lg:gap-4 overflow-x-auto lg:overflow-visible snap-x snap-mandatory px-5 lg:px-0 scroll-px-5">
                        {needs.map(({ bg, Icon, color, title, sub, cta }, i) => (
                            <a
                                key={title}
                                href="/customers"
                                className={`in press well snap-start shrink-0 w-[196px] lg:w-auto h-[136px] lg:h-[150px] rounded-[26px] ${bg} p-4 lg:p-5 flex flex-col justify-between`}
                                style={{ animationDelay: `${360 + i * 70}ms` }}
                            >
                                <span className="flex justify-between items-center">
                                    <span className={`size-10 rounded-full bg-white flex items-center justify-center ${color}`}><Icon size={19} strokeWidth={1.9} /></span>
                                    <span className="text-[13px] font-semibold underline underline-offset-[3px]">{cta}</span>
                                </span>
                                <span>
                                    <span className="block text-xl font-bold tracking-tight">{title}</span>
                                    <span className="block text-sm text-muted tabular-nums">{sub}</span>
                                </span>
                            </a>
                        ))}
                    </div>
                </section>

                {/* Quick actions: right column on laptop */}
                <div className="mx-5 mt-5 lg:m-0 lg:col-start-2 lg:row-start-1 grid grid-cols-4 lg:gap-3 lg:rounded-[28px] lg:bg-white lg:border lg:border-line lg:p-5 lg:content-center">
                    {actions.map(({ bg, Icon, label }, i) => (
                        <button
                            key={label}
                            className="in press flex flex-col items-center gap-2 text-[13px] font-semibold cursor-pointer"
                            style={{ animationDelay: `${520 + i * 40}ms` }}
                        >
                            <span className={`well size-[62px] rounded-[22px] ${bg} flex items-center justify-center`}>
                                <Icon size={22} strokeWidth={1.8} />
                            </span>
                            {label}
                        </button>
                    ))}
                </div>

                {/* Just now: right column on laptop */}
                <section className="in mx-5 mt-5 lg:m-0 lg:col-start-2 lg:row-start-2 lg:rounded-[28px] lg:border lg:border-line lg:p-5" style={{ animationDelay: "620ms" }}>
                    <h2 className="text-[15px] font-bold">Just now</h2>
                    {activity.map((a, i) => {
                        const k = kindStyle[a.kind];
                        return (
                            <div
                                key={a.name}
                                className={`row -mx-3 px-3 rounded-2xl cursor-pointer flex items-center gap-3 py-2.5 ${i ? "border-t border-line" : ""}`}
                            >
                                <span className={`size-10 shrink-0 rounded-full ${k.bg} flex items-center justify-center text-[13px] font-semibold`}>{a.initials}</span>
                                <span className="flex-1 min-w-0">
                                    <span className="flex items-center gap-2 min-w-0">
                                        <span className="text-base font-semibold truncate">{a.name}</span>
                                        <span className={`h-6 px-2.5 rounded-full text-[12px] font-bold inline-flex items-center shrink-0 ${k.bg} ${k.text}`}>{k.label}</span>
                                    </span>
                                    <span className="block text-[13px] text-muted truncate">{a.sub}</span>
                                </span>
                                <span className={`text-[15px] font-bold tabular-nums whitespace-nowrap ${k.text}`}>{k.sign}{a.amount}</span>
                            </div>
                        );
                    })}
                </section>
            </div>
        </main>
    );
}