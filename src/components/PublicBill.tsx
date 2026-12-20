"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { LegalLinks } from "./LegalLinks";
import { BadgeCheck, Download, MessageCircle, Phone } from "lucide-react";
import BillCard, { type BillView } from "./BillCard";
import ClaimSheet, { type SentClaim } from "./ClaimSheet";
import Toast from "./Toast";
import { formatRs, hasOpenClaim, monthLabel, paidViaLabel } from "@/lib/bills";
import { telLink } from "@/lib/phone";
import { waMessageLink } from "@/lib/reminder";
import { useToast } from "@/lib/useToast";
import { billImageName, fetchBillImage, saveBillImage } from "@/lib/bill-image";
import { fetchPublicBill } from "@/lib/public-bill";
import { paidUpLines } from "@/lib/bill-lines";
import Busy from "@/components/Busy";

/** The parent's page: the bill, how to pay, and "I've paid" (sent to the owner to check). */
export default function PublicBill({ view: initial, token }: { view: BillView; token: string }) {
    const { toast, show, clear } = useToast();
    const [view, setView] = useState(initial);
    const [claiming, setClaiming] = useState(false);
    const [saving, setSaving] = useState(false);
    // the bill's PNG, fetched ahead so "Save bill" can open the share sheet straight from the tap
    const image = useRef<Promise<Blob> | null>(null);

    useEffect(() => {
        const t = setTimeout(() => {
            image.current = fetchBillImage(token);
            image.current.catch(() => (image.current = null));
        }, 800);
        return () => clearTimeout(t);
    }, [token, view.claimedAt]);

    async function saveBill() {
        if (saving) return;
        setSaving(true);
        try {
            const blob = await (image.current ?? fetchBillImage(token));
            const result = await saveBillImage(blob, billImageName(view.customerName, view.month));
            if (result !== "cancelled") show("Bill saved");
        } catch {
            image.current = null;
            show("Couldn't save the bill. Try again.");
        } finally {
            setSaving(false);
        }
    }
    // a milk khata paid so far, with nothing added since, has nothing to pay either
    const soFar = paidUpLines(view);
    const unpaid = view.status !== "paid" && (!soFar || !!soFar.added);
    const checking = hasOpenClaim({ status: view.status, claimed_at: view.claimedAt, claim_rejected_at: view.claimRejectedAt });
    const who = view.customerName || "my child";
    const told = waMessageLink(
        view.business.whatsapp,
        [
            `Assalam o Alaikum, I've paid ${who}'s ${monthLabel(view.month, { month: "long", year: "numeric" })} fee of ${formatRs(view.amount)}`,
            view.claimVia ? ` via ${paidViaLabel(view.claimVia)}` : "",
            ". I've sent the screenshot on the bill page.",
        ].join(""),
        view.business.is_demo,
    );

    // Anonymous visitors get no realtime, so while the payment is being checked, ask again every
    // 8 seconds (for up to 15 minutes) and whenever they come back to the tab.
    const [justConfirmed, setJustConfirmed] = useState(false);
    const watching = useRef<{ since: number } | null>(null);
    useEffect(() => {
        if (checking) watching.current ??= { since: Date.now() };
        else watching.current = null;
    }, [checking]);

    useEffect(() => {
        if (view.status === "paid") return;
        let stopped = false;
        let busy = false;
        const check = async () => {
            if (busy || stopped || document.visibilityState !== "visible") return;
            busy = true;
            try {
                const fresh = await fetchPublicBill(token);
                if (!fresh || stopped) return;
                // this only runs while unpaid, so paid now means the owner just confirmed it
                // (a running milk khata stays open: there it's the claim that's gone)
                const open = hasOpenClaim({ status: fresh.status, claimed_at: fresh.claimedAt, claim_rejected_at: fresh.claimRejectedAt });
                if (fresh.status === "paid" || (watching.current && !open && !fresh.claimRejectedAt && paidUpLines(fresh))) setJustConfirmed(true);
                setView(fresh);
            } finally {
                busy = false;
            }
        };
        const poll = window.setInterval(() => {
            const w = watching.current;
            if (w && Date.now() - w.since < 15 * 60_000) check();
        }, 8000);
        const onBack = () => check();
        document.addEventListener("visibilitychange", onBack);
        window.addEventListener("focus", onBack);
        return () => {
            stopped = true;
            window.clearInterval(poll);
            document.removeEventListener("visibilitychange", onBack);
            window.removeEventListener("focus", onBack);
        };
    }, [token, view.status]);

    function onSent(claim: SentClaim) {
        setJustConfirmed(false);
        setView((v) => ({ ...v, claimedAt: new Date().toISOString(), claimVia: claim.via, claimRejectedAt: null }));
        show(`Sent to ${view.business.name}`);
    }
    function onPaid(fresh: BillView) {
        setView(fresh);
        setClaiming(false);
        show("This bill is already paid");
    }
    const tel = telLink(view.business.whatsapp);

    return (
        <main className="min-h-dvh w-full max-w-md mx-auto px-5 pt-[calc(env(safe-area-inset-top)+20px)] pb-[max(env(safe-area-inset-bottom),28px)] lg:py-14 flex flex-col print:p-0">
            <div className="in">
                <BillCard
                    view={view}
                    justConfirmed={justConfirmed}
                    onCopied={(ok) => show(ok ? "Number copied" : "Couldn't copy. Hold the number to copy it.")}
                    claimExtra={
                        told && (
                            <a
                                href={told}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="press print:hidden mt-3 h-11 rounded-full bg-white text-[14px] font-semibold flex items-center justify-center gap-2"
                            >
                                <MessageCircle size={17} strokeWidth={2} /> Also message on WhatsApp
                            </a>
                        )
                    }
                />
            </div>

            <div className="in mt-4 flex flex-col gap-2 print:hidden" style={{ animationDelay: "70ms" }}>
                {unpaid && !checking && (
                    <button
                        type="button"
                        onClick={() => setClaiming(true)}
                        className="press h-14 rounded-full bg-[#188846] text-white text-base font-semibold flex items-center justify-center gap-2 px-5 text-center cursor-pointer"
                    >
                        <BadgeCheck size={20} strokeWidth={2} className="shrink-0" />
                        <span className="truncate">I&apos;ve paid – tell {view.business.name}</span>
                    </button>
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
                        onClick={saveBill}
                        disabled={saving}
                        className={`press h-12 rounded-full border border-line text-[15px] font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:cursor-default ${tel ? "" : "col-start-1 col-span-2"}`}
                    >
                        <Download size={17} strokeWidth={1.9} /> {saving ? <Busy>Saving</Busy> : "Save bill"}
                    </button>
                </div>
            </div>

            <footer className="mt-auto pt-10 text-center print:hidden">
                <p className="text-[13px] text-muted">
                    Sent by <span className="font-semibold text-ink">{view.business.name}</span> ·{" "}
                    <Link href="/" className="press">
                        via Kab Doge?
                    </Link>
                </p>
                <LegalLinks className="mt-1" />
            </footer>

            {/* goes away by itself if the bill is paid meanwhile: storage takes no screenshots for a paid bill */}
            {claiming && unpaid && (
                <ClaimSheet token={token} businessName={view.business.name} methods={view.methods} onClose={() => setClaiming(false)} onSent={onSent} onPaid={onPaid} />
            )}

            <Toast toast={toast} onDone={clear} duration={2500} plain />
        </main>
    );
}
