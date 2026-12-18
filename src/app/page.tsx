import Link from "next/link";
import Logo from "@/components/Logo";
import PreviewPanel from "@/components/PreviewPanel";
import RedirectIfSignedIn from "@/components/RedirectIfSignedIn";
import { kindStyle, pill, type Kind } from "@/lib/status";

/** A "Just now" row, floating over the hero card on laptop. */
function FloatingRow({ initials, name, kind, amount, className, delay }: { initials: string; name: string; kind: Kind; amount: string; className: string; delay: string }) {
    const k = kindStyle[kind];
    return (
        <div
            className={`in absolute z-10 rounded-[22px] bg-white text-ink py-3 pl-3 pr-4 flex items-center gap-3 whitespace-nowrap shadow-[0_24px_50px_-18px_rgba(0,0,0,.65)] ${className}`}
            style={{ animationDelay: delay }}
        >
            <span className={`size-10 shrink-0 rounded-full ${k.bg} flex items-center justify-center text-[13px] font-semibold`}>{initials}</span>
            <span className="text-[15px] font-semibold">{name}</span>
            <span className={`${pill} ${k.bg} ${k.text}`}>{k.label}</span>
            <span className={`ml-3 text-[15px] font-bold tabular-nums ${k.text}`}>
                {k.sign}
                {amount}
            </span>
        </div>
    );
}

export default function Page() {
    return (
        <main className="min-h-dvh lg:grid lg:grid-cols-2">
            <div className="min-h-dvh w-full max-w-md mx-auto flex flex-col px-5 pt-16 pb-[max(env(safe-area-inset-bottom),40px)] lg:justify-center lg:py-12">
                <span className="in size-13 rounded-full bg-mist flex items-center justify-center">
                    <Logo />
                </span>
                <h1 className="in mt-14 lg:mt-12 text-[44px] lg:text-[56px] leading-[1.04] font-bold tracking-[-2px] lg:tracking-[-2.6px]" style={{ animationDelay: "70ms" }}>
                    Monthly fees,
                    <br />
                    <span className="bg-mint rounded-2xl px-2 -ml-1">collected.</span>
                    <br />
                    <span className="text-[#8A8A86]">No register.</span>
                </h1>
                <p className="in mt-6 text-[17px] leading-relaxed text-muted" style={{ animationDelay: "140ms" }}>
                    Bills, WhatsApp reminders and a payment page for every customer.
                    <span className="block mt-1">For tuitions, gyms, school vans and milk walas.</span>
                </p>
                <Link
                    href="/login"
                    className="in press mt-auto lg:mt-10 h-14 lg:w-fit lg:px-8 rounded-full bg-ink text-white text-base font-semibold flex items-center justify-center"
                    style={{ animationDelay: "210ms" }}
                >
                    Get started
                </Link>
            </div>

            <PreviewPanel
                floating={
                    <>
                        <FloatingRow initials="ZI" name="Zainab Iqbal" kind="paid" amount="Rs 3,000" className="-top-10 -left-16" delay="420ms" />
                        <FloatingRow initials="BK" name="Bilal Khan" kind="late" amount="Rs 3,000" className="-bottom-10 -right-16" delay="520ms" />
                    </>
                }
            />

            <RedirectIfSignedIn />
        </main>
    );
}
