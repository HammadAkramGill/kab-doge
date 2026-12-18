"use client";
import Link from "next/link";
import { MessageCircle, Phone, Printer } from "lucide-react";
import BillCard, { type BillView } from "./BillCard";
import Toast from "./Toast";
import { formatRs, monthLabel } from "@/lib/bills";
import { telLink } from "@/lib/phone";
import { waMessageLink } from "@/lib/reminder";
import { useToast } from "@/lib/useToast";

/** The parent's page: the bill, how to pay, and "I've paid". */
export default function PublicBill({ view }: { view: BillView }) {
    const { toast, show, clear } = useToast();
    const unpaid = view.status !== "paid";
    const who = view.customerName || "my child";
    const told = waMessageLink(
        view.business.whatsapp,
        `Assalam o Alaikum, I've paid ${who}'s ${monthLabel(view.month, { month: "long", year: "numeric" })} fee of ${formatRs(view.amount)}.`,
    );
    const tel = telLink(view.business.whatsapp);

    return (
        <main className="min-h-dvh w-full max-w-md mx-auto px-5 pt-[calc(env(safe-area-inset-top)+20px)] pb-[max(env(safe-area-inset-bottom),28px)] lg:py-14 flex flex-col print:p-0">
            <div className="in">
                <BillCard view={view} onCopied={(ok) => show(ok ? "Number copied" : "Couldn't copy. Hold the number to copy it.")} />
            </div>

            <div className="in mt-4 flex flex-col gap-2 print:hidden" style={{ animationDelay: "90ms" }}>
                {unpaid && told && (
                    <a
                        href={told}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="press h-14 rounded-full bg-[#1FAF5A] text-white text-base font-semibold flex items-center justify-center gap-2 px-5 text-center"
                    >
                        <MessageCircle size={19} strokeWidth={2} className="shrink-0" />
                        <span className="truncate">I&apos;ve paid – tell {view.business.name}</span>
                    </a>
                )}
                <div className="grid grid-cols-2 gap-2">
                    {tel ? (
                        <a href={tel} className="press h-12 rounded-full border border-line text-[15px] font-semibold flex items-center justify-center gap-2 px-3 min-w-0">
                            <Phone size={17} strokeWidth={1.9} className="shrink-0" />
                            <span className="truncate">Call {view.business.name.split(" ")[0]}</span>
                        </a>
                    ) : (
                        <span />
                    )}
                    <button
                        type="button"
                        onClick={() => window.print()}
                        className={`press h-12 rounded-full border border-line text-[15px] font-semibold flex items-center justify-center gap-2 cursor-pointer ${tel ? "" : "col-start-1 col-span-2"}`}
                    >
                        <Printer size={17} strokeWidth={1.9} /> Save bill
                    </button>
                </div>
            </div>

            <footer className="mt-auto pt-10 text-center print:hidden">
                <Link href="/" className="press inline-flex items-center gap-1 text-[13px] font-semibold text-muted">
                    Sent with <span className="text-ink">Kab Doge?</span>
                </Link>
            </footer>

            <Toast toast={toast} onDone={clear} duration={2500} plain />
        </main>
    );
}
