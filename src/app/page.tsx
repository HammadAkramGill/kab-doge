import AccountDeletedToast from "@/components/AccountDeletedToast";
import GetStartedLink from "@/components/GetStartedLink";
import TryDemoLink from "@/components/TryDemoLink";
import Logo from "@/components/Logo";
import { LegalLinks, MadeBy } from "@/components/LegalLinks";
import PreviewPanel from "@/components/PreviewPanel";
import TypeChips from "@/components/TypeChips";
import { SITE_LINE } from "@/lib/site";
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
                <h1 className="in mt-14 lg:mt-12 text-[44px] lg:text-[56px] leading-[1.1] font-bold tracking-[-2px] lg:tracking-[-2.6px]" style={{ animationDelay: "70ms" }}>
                    <span className="relative z-10">Monthly fees,</span>
                    <br />
                    {/* the highlight sits behind the text, so descenders from the line above stay visible */}
                    <span className="relative inline-block -ml-1 px-2">
                        <span aria-hidden className="absolute inset-x-0 top-[.06em] bottom-[.02em] rounded-2xl bg-mint" />
                        <span className="relative z-10">collected.</span>
                    </span>
                    <br />
                    <span className="relative z-10 text-[#8A8A86]">No register.</span>
                </h1>
                <p className="in mt-6 text-[17px] leading-relaxed text-muted" style={{ animationDelay: "140ms" }}>
                    {SITE_LINE}
                </p>
                <TypeChips className="in mt-4" />
                <div className="in mt-auto lg:mt-10 pt-8 lg:pt-0 flex flex-col lg:flex-row gap-3" style={{ animationDelay: "210ms" }}>
                    <GetStartedLink />
                    <TryDemoLink />
                </div>
                <footer className="in mt-6 lg:mt-12 flex flex-col gap-1 text-center lg:text-left" style={{ animationDelay: "260ms" }}>
                    <MadeBy />
                    <LegalLinks />
                </footer>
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
            <AccountDeletedToast />
        </main>
    );
}
