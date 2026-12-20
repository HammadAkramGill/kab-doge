import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import Logo from "./Logo";
import { LegalLinks, MadeBy } from "./LegalLinks";
import { LEGAL_UPDATED } from "@/lib/site";

/** One readable column for /privacy and /terms. */
export default function LegalPage({ title, intro, children }: { title: string; intro: string; children: React.ReactNode }) {
    return (
        <main className="min-h-dvh px-5 pt-[calc(env(safe-area-inset-top)+16px)] pb-[max(env(safe-area-inset-bottom),40px)] lg:pt-12">
            <div className="mx-auto w-full max-w-2xl">
                <div className="in flex items-center justify-between">
                    <Link href="/" className="press h-11 pl-2 pr-4 rounded-full bg-mist text-[15px] font-semibold flex items-center gap-1">
                        <ChevronLeft size={20} strokeWidth={2} /> Back
                    </Link>
                    <Link href="/" aria-label="Kab Doge? home" className="size-11 rounded-full bg-mist flex items-center justify-center">
                        <Logo size={26} />
                    </Link>
                </div>

                <h1 className="in mt-10 text-[40px] lg:text-[52px] leading-[1.05] font-bold tracking-[-2px]" style={{ animationDelay: "70ms" }}>
                    {title}
                </h1>
                <p className="in mt-3 text-[14px] text-muted" style={{ animationDelay: "140ms" }}>
                    Last updated {LEGAL_UPDATED}
                </p>
                <p className="in mt-6 text-[18px] leading-relaxed" style={{ animationDelay: "210ms" }}>
                    {intro}
                </p>

                <div className="legal in mt-8" style={{ animationDelay: "280ms" }}>
                    {children}
                </div>

                <footer className="mt-14 pt-6 border-t border-line flex flex-col gap-1.5">
                    <MadeBy />
                    <LegalLinks />
                </footer>
            </div>
        </main>
    );
}
