"use client";
import { useEffect, useState } from "react";
import { Check, ImageOff } from "lucide-react";
import Lightbox from "./Lightbox";
import { supabase } from "@/lib/supabase";
import { paidViaLabel, timeAgo, type Bill } from "@/lib/bills";
import Busy from "@/components/Busy";

type Props = {
    bill: Bill;
    /** resolve true once saved; the page shows the toast */
    onConfirm: (bill: Bill) => Promise<boolean>;
    onReject: (bill: Bill) => Promise<boolean>;
    /** the Verify page: the screenshot as large as the screen allows */
    bigProof?: boolean;
    /** for the screenshot's alt text */
    customerName?: string;
};

/** A signed link to the parent's screenshot in the private "proofs" bucket (owner only). */
export function useProofUrl(path: string | null) {
    const [url, setUrl] = useState<{ path: string; url: string | null } | null>(null);
    useEffect(() => {
        if (!path) return;
        let live = true;
        supabase.storage
            .from("proofs")
            .createSignedUrl(path, 60 * 30)
            .then(({ data }) => live && setUrl({ path, url: data?.signedUrl ?? null }));
        return () => {
            live = false;
        };
    }, [path]);
    if (!path) return { loading: false, url: null };
    return url?.path === path ? { loading: false, url: url.url } : { loading: true, url: null };
}

/** The parent's "I've paid": method, time, screenshot, note, and Confirm paid / Not received. */
export default function ClaimCard({ bill, onConfirm, onReject, bigProof, customerName }: Props) {
    const shotAlt = customerName ? `Payment screenshot from ${customerName}` : "Payment screenshot";
    const [busy, setBusy] = useState<"confirm" | "reject" | null>(null);
    const [full, setFull] = useState(false);
    const proof = useProofUrl(bill.claim_proof);

    async function act(kind: "confirm" | "reject") {
        if (busy) return;
        setBusy(kind);
        try {
            await (kind === "confirm" ? onConfirm(bill) : onReject(bill));
        } finally {
            setBusy(null);
        }
    }


    return (
        <div className="rounded-[26px] bg-sky p-4 lg:p-5">
            <p className="text-[15px] font-semibold">
                Says paid{bill.claim_via ? ` via ${paidViaLabel(bill.claim_via)}` : ""}
                <span className="font-normal text-ink/60"> · {bill.claimed_at ? timeAgo(bill.claimed_at) : ""}</span>
            </p>

            {bill.claim_note && (
                <p className="selectable mt-2 rounded-[18px] bg-white px-4 py-3 text-[14px] break-words">
                    <span className="block text-[12px] font-semibold text-muted">Note</span>
                    {bill.claim_note}
                </p>
            )}

            {bill.claim_proof && (
                <button
                    type="button"
                    onClick={() => proof.url && setFull(true)}
                    disabled={!proof.url}
                    aria-label="View the screenshot full size"
                    className={`press mt-2 w-full ${bigProof ? "h-[clamp(240px,calc(100dvh-560px),520px)]" : "h-56"} rounded-[18px] bg-white overflow-hidden flex items-center justify-center cursor-zoom-in disabled:cursor-default`}
                >
                    {proof.url ? (
                        // eslint-disable-next-line @next/next/no-img-element -- signed URL from private storage
                        <img src={proof.url} alt={shotAlt} className="size-full object-contain p-2" />
                    ) : (
                        <span className={`text-[13px] font-semibold text-muted ${proof.loading ? "pulse" : ""}`}>
                            {proof.loading ? "Loading screenshot…" : "Couldn't load the screenshot"}
                        </span>
                    )}
                </button>
            )}

            {!bill.claim_proof && (
                <p className="mt-2 rounded-[18px] bg-white px-4 py-3 text-[14px] text-muted flex items-center gap-2">
                    <ImageOff size={16} strokeWidth={1.9} /> No screenshot{bill.claim_via === "cash" ? " · paid in cash" : ""}
                </p>
            )}

            <button
                type="button"
                onClick={() => act("confirm")}
                disabled={!!busy}
                className="press mt-3 h-14 w-full rounded-full bg-[#188846] text-white text-base font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:cursor-default"
            >
                {busy === "confirm" ? <Busy>Confirming</Busy> : (
                    <>
                        <Check size={19} strokeWidth={2.4} /> Confirm paid
                    </>
                )}
            </button>
            <button
                type="button"
                onClick={() => act("reject")}
                disabled={!!busy}
                className="press mt-2 h-12 w-full rounded-full bg-white text-[15px] font-semibold text-late cursor-pointer disabled:cursor-default"
            >
                {busy === "reject" ? <Busy>Saving</Busy> : "Not received"}
            </button>

            {full && proof.url && <Lightbox src={proof.url} alt={`${shotAlt}, full size`} onClose={() => setFull(false)} />}
        </div>
    );
}
