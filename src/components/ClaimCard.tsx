"use client";
import { useEffect, useState } from "react";
import { Banknote, Check, ImageOff } from "lucide-react";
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

type ProofState = { path: string; url: string | null; error: string | null };

/** Signed links already made this session, so the list thumbnail and the big view share one request. */
const signed = new Map<string, { url: string; until: number }>();

/**
 * The parent's screenshot: a signed link from the private "proofs" bucket (owner only), or, for sample data,
 * a public file whose path starts with "/". `retry` asks again after a failure.
 */
export function useProofUrl(path: string | null) {
    const [state, setState] = useState<ProofState | null>(null);
    const [attempt, setAttempt] = useState(0);
    useEffect(() => {
        if (!path || path.startsWith("/")) return;
        const cached = signed.get(path);
        let live = true;
        if (cached && cached.until > Date.now()) {
            queueMicrotask(() => live && setState({ path, url: cached.url, error: null }));
            return () => {
                live = false;
            };
        }
        supabase.storage
            .from("proofs")
            .createSignedUrl(path, 60 * 60)
            .then(({ data, error }) => {
                if (!live) return;
                if (error || !data?.signedUrl) {
                    if (process.env.NODE_ENV !== "production") console.error("[proofs] couldn't sign", path, error);
                    setState({ path, url: null, error: error?.message ?? "no link" });
                    return;
                }
                signed.set(path, { url: data.signedUrl, until: Date.now() + 55 * 60 * 1000 });
                setState({ path, url: data.signedUrl, error: null });
            });
        return () => {
            live = false;
        };
    }, [path, attempt]);

    const retry = () => {
        if (path) signed.delete(path);
        setState(null);
        setAttempt((n) => n + 1);
    };
    if (!path) return { loading: false, url: null, error: null, retry };
    // sample data (demo): a public file in /public
    if (path.startsWith("/")) return { loading: false, url: path, error: null, retry };
    if (state?.path !== path) return { loading: true, url: null, error: null, retry };
    return { loading: false, url: state.url, error: state.error, retry };
}

/** A screenshot that was found but won't display (expired link, network): count it as an error too. */
export function useImgFailed(url: string | null) {
    const [failed, setFailed] = useState<string | null>(null);
    return { failed: !!url && failed === url, onError: () => url && setFailed(url) };
}

/** The parent's "I've paid": method, time, screenshot, note, and Confirm paid / Not received. */
export default function ClaimCard({ bill, onConfirm, onReject, bigProof, customerName }: Props) {
    const shotAlt = customerName ? `Payment screenshot from ${customerName}` : "Payment screenshot";
    const [busy, setBusy] = useState<"confirm" | "reject" | null>(null);
    const [full, setFull] = useState(false);
    const proof = useProofUrl(bill.claim_proof);
    const img = useImgFailed(proof.url);
    const proofError = !!proof.error || img.failed;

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

            {bill.claim_proof && !proofError && (
                <button
                    type="button"
                    onClick={() => proof.url && setFull(true)}
                    disabled={!proof.url}
                    aria-label="View the screenshot full size"
                    className={`press mt-2 w-full ${bigProof ? "h-[clamp(240px,calc(100dvh-560px),520px)]" : "h-56"} rounded-[18px] bg-white overflow-hidden flex items-center justify-center cursor-zoom-in disabled:cursor-default`}
                >
                    {proof.url ? (
                        // eslint-disable-next-line @next/next/no-img-element -- signed URL from private storage
                        <img src={proof.url} alt={shotAlt} onError={img.onError} className="size-full object-contain p-2" />
                    ) : (
                        <span className="pulse text-[13px] font-semibold text-muted">Loading screenshot…</span>
                    )}
                </button>
            )}

            {bill.claim_proof && proofError && (
                <div className={`mt-2 w-full ${bigProof ? "h-[clamp(200px,calc(100dvh-560px),360px)]" : "h-40"} rounded-[18px] bg-white flex flex-col items-center justify-center gap-3 px-4 text-center`}>
                    <ImageOff size={22} strokeWidth={1.8} className="text-muted" aria-hidden />
                    <p className="text-[14px] font-semibold text-ink/70">Couldn&apos;t load the screenshot</p>
                    <button type="button" onClick={proof.retry} className="press h-10 px-4 rounded-full bg-mist text-[14px] font-semibold cursor-pointer">
                        Try again
                    </button>
                </div>
            )}

            {!bill.claim_proof && (
                <p className="mt-2 rounded-[18px] bg-white px-4 py-3.5 text-[14px] text-ink/70 flex items-center gap-2.5">
                    <span className="size-8 shrink-0 rounded-full bg-mint text-paid flex items-center justify-center" aria-hidden>
                        <Banknote size={16} strokeWidth={2} />
                    </span>
                    {bill.claim_via === "cash" ? "No screenshot – paid in cash" : "No screenshot sent"}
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

            {full && proof.url && !proofError && <Lightbox src={proof.url} alt={`${shotAlt}, full size`} onClose={() => setFull(false)} />}
        </div>
    );
}
