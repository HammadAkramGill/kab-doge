import { Check, CheckCheck } from "lucide-react";
import { HeroCard } from "./PreviewPanel";

/**
 * Laptop-only black panel next to the login form. Sign in shows the Home hero; Create account shows a WhatsApp
 * reminder with its bill link and the Paid that follows. The two cross-fade when the mode changes.
 */
export default function LoginPanel({ mode }: { mode: "signin" | "signup" }) {
    return (
        <aside className="hidden lg:block relative m-4 rounded-[30px] bg-ink text-white overflow-hidden" aria-hidden>
            <Layer show={mode === "signin"}>
                <div className="w-full max-w-[380px]">
                    <HeroCard tag={false} />
                </div>
                <p className="mt-10 max-w-[380px] text-center text-[22px] font-semibold leading-snug tracking-tight">
                    Who paid, who&apos;s due, who&apos;s late.
                    <span className="block text-[#8A8A86]">On one screen.</span>
                </p>
            </Layer>
            <Layer show={mode === "signup"}>
                <ReminderPreview show={mode === "signup"} />
                <p className="mt-10 max-w-[380px] text-center text-[22px] font-semibold leading-snug tracking-tight">
                    Remind on WhatsApp. Get paid.
                    <span className="block text-[#8A8A86]">Done.</span>
                </p>
                <ol className="mt-6 flex items-center gap-2 text-[13px] font-semibold text-white/75">
                    {["Add customers", "Send reminders", "Confirm payments"].map((s, i) => (
                        <li key={s} className="flex items-center gap-2">
                            {i > 0 && <span className="text-white/25">·</span>}
                            <span className="size-5 rounded-full bg-white/12 text-[11px] text-white flex items-center justify-center tabular-nums">{i + 1}</span>
                            {s}
                        </li>
                    ))}
                </ol>
            </Layer>
            <p className="absolute bottom-5 inset-x-0 text-center text-[12px] text-white/50">Example data</p>
        </aside>
    );
}

function Layer({ show, children }: { show: boolean; children: React.ReactNode }) {
    return (
        <div
            className={`absolute inset-0 flex flex-col items-center justify-center p-12 transition-[opacity,translate] duration-500 ease-ios ${
                show ? "opacity-100 translate-y-0" : "opacity-0 translate-y-2 pointer-events-none"
            }`}
        >
            {children}
        </div>
    );
}

/** A WhatsApp chat: the owner's reminder with the bill link, and a Paid card floating in over its corner. */
function ReminderPreview({ show }: { show: boolean }) {
    return (
        <div className="relative w-full max-w-[380px]">
            <div className="rounded-[30px] bg-[#161615] border border-white/10 overflow-hidden shadow-[0_30px_60px_-30px_rgba(0,0,0,.8)]">
                <div className="h-14 px-5 flex items-center gap-3 border-b border-white/10">
                    <span className="size-8 rounded-full bg-butter text-ink text-[12px] font-bold flex items-center justify-center">IK</span>
                    <span className="flex-1">
                        <span className="block text-[14px] font-semibold leading-tight">Imran Khan</span>
                        <span className="block text-[11px] text-white/50">Ayesha&apos;s father</span>
                    </span>
                </div>
                <div className="p-5 pb-16 bg-[#0F0F0E]">
                    <div className="ml-auto max-w-[290px] rounded-[16px] rounded-tr-[4px] bg-[#1F3A2B] p-2.5">
                        <div className="rounded-[12px] bg-black/25 p-2.5">
                            <p className="text-[12px] font-semibold text-[#8EE0AE]">Fee bill – Ali Tuition Academy</p>
                            <p className="mt-0.5 text-[11px] text-white/55">December 2026 · Rs 3,000</p>
                        </div>
                        <p className="mt-2 px-1 text-[13px] leading-[19px] text-white/90">
                            Assalam o Alaikum! Ayesha ki December ki fee Rs 3,000 abhi baqi hai. Bill aur payment details:{" "}
                            <span className="text-[#8EE0AE] underline underline-offset-2">kabdoge.vercel.app/b/8f3k2m1q9x</span>
                        </p>
                        <p className="mt-1 px-1 flex items-center justify-end gap-1 text-[10px] text-white/45">
                            10:24 <CheckCheck size={13} className="text-[#53BDEB]" />
                        </p>
                    </div>
                </div>
            </div>
            {/* the payment that follows */}
            <div className={`absolute -bottom-7 -left-8 w-[310px] transition-[opacity,translate] duration-500 ease-ios ${show ? "opacity-100 translate-y-0 delay-300" : "opacity-0 translate-y-4"} rounded-[22px] bg-white text-ink p-3.5 flex items-center gap-3 shadow-[0_24px_40px_-18px_rgba(0,0,0,.6)]`}>
                <span className="size-10 rounded-full bg-mint text-paid text-[13px] font-bold flex items-center justify-center">AK</span>
                <span className="flex-1 min-w-0">
                    <span className="flex items-center gap-1.5">
                        <span className="text-[14px] font-semibold whitespace-nowrap">Ayesha Khan</span>
                        <span className="h-6 px-2.5 rounded-full text-[12px] font-bold inline-flex items-center gap-1 bg-mint text-paid">
                            <Check size={12} strokeWidth={3} /> Paid
                        </span>
                    </span>
                    <span className="block text-[12px] text-muted whitespace-nowrap">Easypaisa · just now</span>
                </span>
                <span className="text-[14px] font-bold text-paid tabular-nums whitespace-nowrap">+ Rs 3,000</span>
            </div>
        </div>
    );
}
