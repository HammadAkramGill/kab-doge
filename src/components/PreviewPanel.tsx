const bars = [78, 84, 81, 87, 90, 66];

/** Marks sample figures, so nobody mistakes them for real ones. */
export function ExampleTag({ className = "" }: { className?: string }) {
    return <span className={`h-5 px-2 rounded-full text-[10px] font-bold uppercase tracking-[.08em] flex items-center ${className}`}>Example</span>;
}
const months = ["Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * Laptop-only black panel with a peek at the Home hero card.
 * `floating` sits over the card's edges; `children` go below it.
 */
export default function PreviewPanel({ floating, children }: { floating?: React.ReactNode; children?: React.ReactNode }) {
    return (
        <aside className="hidden lg:flex m-4 rounded-[30px] bg-ink text-white flex-col items-center justify-center p-12 overflow-hidden" aria-hidden>
            <div className="relative w-full max-w-[380px]">
                <HeroCard />
                {floating}
            </div>
            {children}
        </aside>
    );
}

/** The sample Home hero card: this month's total, the % in, six months of bars. */
export function HeroCard({ tag = true }: { tag?: boolean }) {
    return (
                <div className="in relative w-full rounded-[30px] bg-[#161615] border border-white/10 p-6 shadow-[0_30px_60px_-30px_rgba(0,0,0,.8)]" style={{ animationDelay: "200ms" }}>
                    {tag && <ExampleTag className="absolute -top-2.5 right-7 bg-white text-ink" />}
                    <div className="flex justify-between items-center">
                        <span className="h-8 px-3 rounded-full bg-white/10 text-[13px] font-semibold flex items-center">December 2026</span>
                        <span className="h-8 px-3 rounded-full bg-[#4ADE80] text-ink text-[13px] font-bold flex items-center tabular-nums">73% in</span>
                    </div>
                    <p className="mt-4 text-[48px] font-bold tracking-[-2.4px] leading-none tabular-nums">Rs 66,000</p>
                    <p className="mt-1.5 text-[15px] text-[#A3A3A0] tabular-nums">
                        collected of Rs 90,000 · <span className="text-[#4ADE80] font-semibold whitespace-nowrap">Rs 24,000 to go</span>
                    </p>
                    <div className="mt-5 h-[120px] flex gap-2">
                        {bars.map((v, i) => {
                            const now = i === bars.length - 1;
                            return (
                                <div key={months[i]} className="flex-1 flex flex-col items-center gap-1.5">
                                    <div className={`flex-1 w-full flex items-end ${now ? "rounded-[10px] border-[1.5px] border-dashed border-[#4A4A48]" : ""}`}>
                                        <div
                                            className={`grow-bar w-full rounded-[9px] ${now ? "bg-[#4ADE80]" : "bg-[#2E2E2C]"}`}
                                            style={{ height: `${(v / 90) * 100}%`, animationDelay: `${350 + i * 60}ms` }}
                                        />
                                    </div>
                                    <span className={`text-[11px] font-semibold ${now ? "text-white" : "text-[#8A8A86]"}`}>{months[i]}</span>
                                </div>
                            );
                        })}
                    </div>
                </div>
    );
}
