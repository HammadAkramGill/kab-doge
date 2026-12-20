"use client";
import { useEffect, useRef, useState } from "react";
import { ImagePlus, RefreshCw } from "lucide-react";
import Collapse from "./Collapse";
import Sheet from "./Sheet";
import type { BillMethod, BillView } from "./BillCard";
import { supabase } from "@/lib/supabase";
import { payMethods } from "@/lib/bills";
import { fetchPublicBill } from "@/lib/public-bill";
import Busy from "@/components/Busy";
import { PICTURE_ACCEPT, PictureError, UPLOAD_OFFLINE, compressPicture, isNetworkError, isRefused, logUploadError, uploadErrorText } from "@/lib/image-upload";

/** proofs/<token>/<timestamp>.jpg: the bucket lets anyone add files under an unpaid bill's token */
function newProofPath(token: string) {
    return `${token}/${Date.now()}.jpg`;
}

/** The database takes one claim per bill every 2 minutes. */
const ALREADY_SENT = "You already sent this — the owner will check it soon.";

export type SentClaim = { via: string };

type Props = {
    token: string;
    businessName: string;
    methods: BillMethod[];
    onClose: () => void;
    onSent: (claim: SentClaim) => void;
    /** The bill turned out to be paid already: show it as it is now. */
    onPaid: (fresh: BillView) => void;
};

/** The ways the business takes, default first; all four if it hasn't listed any. */
function claimChoices(methods: BillMethod[]) {
    const kinds = [...new Set([...methods].sort((a, b) => Number(b.is_default) - Number(a.is_default)).map((m) => m.kind))];
    const listed = payMethods.filter((p) => kinds.includes(p.value));
    return listed.length ? [...listed].sort((a, b) => kinds.indexOf(a.value) - kinds.indexOf(b.value)) : [...payMethods];
}

/** "How did you pay?": method, a screenshot of the payment (no box for cash), an optional note → claim_payment. */
export default function ClaimSheet({ token, businessName, methods, onClose, onSent, onPaid }: Props) {
    const choices = claimChoices(methods);
    const [via, setVia] = useState<string>(choices[0].value);
    const [note, setNote] = useState("");
    const [proof, setProof] = useState<File | null>(null);
    const [preview, setPreview] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    /** what's happening to the picture, shown on the tile */
    const [step, setStep] = useState<"preparing" | "uploading" | null>(null);
    const [error, setError] = useState("");
    const fileInput = useRef<HTMLInputElement>(null);
    const cash = via === "cash";
    /** goes up when Cash is picked, so a picture still being prepared then is dropped */
    const picks = useRef(0);

    // a local preview of the picked screenshot
    useEffect(() => {
        if (!proof) return;
        const url = URL.createObjectURL(proof);
        // eslint-disable-next-line react-hooks/set-state-in-effect -- the URL has to be made and revoked with the file
        setPreview(url);
        return () => URL.revokeObjectURL(url);
    }, [proof]);

    async function pick(e: React.ChangeEvent<HTMLInputElement>) {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (!file || step || busy) return;
        setError("");
        setStep("preparing");
        const mine = ++picks.current;
        try {
            const picture = await compressPicture(file);
            if (picks.current === mine) setProof(picture);
        } catch (e) {
            if (picks.current !== mine) return;
            const detail = logUploadError("picture", e);
            setError((e instanceof PictureError ? e.message : "Couldn't open that picture. Try a screenshot instead.") + detail);
        } finally {
            if (picks.current === mine) setStep(null);
        }
    }

    function choose(next: string) {
        if (busy) return;
        setVia(next);
        setError("");
        if (next === "cash") {
            // no screenshot with cash: the picture stays on the box only while it folds away
            picks.current++;
            setStep(null);
            setProof(null);
        } else if (cash) setPreview(null);
    }

    async function send(e: React.FormEvent, close: () => void) {
        e.preventDefault();
        if (busy || step) return;
        if (!cash && !proof) return setError("Add a screenshot of the payment, so they can find it.");
        setBusy(true);
        setError("");
        try {
            let proofPath: string | null = null;
            if (proof) {
                setStep("uploading");
                proofPath = newProofPath(token);
                const up = await supabase.storage.from("proofs").upload(proofPath, proof, { contentType: "image/jpeg", upsert: false });
                if (up.error) {
                    const detail = logUploadError("proofs upload", up.error);
                    // uploads are only allowed while the bill is open, so see what became of it
                    if (isRefused(up.error)) {
                        const fresh = await fetchPublicBill(token);
                        if (fresh?.status === "paid") return onPaid(fresh);
                        if (!fresh) return setError("This bill link isn't valid any more. Ask for a new one." + detail);
                    }
                    return setError(uploadErrorText(up.error) + detail);
                }
                setStep(null);
            }
            const { error: rpcError } = await supabase.rpc("claim_payment", { t: token, via, ref: null, note: note.trim() || null, proof: proofPath });
            if (rpcError) {
                const msg = rpcError.message.toLowerCase();
                if (msg.includes("already paid")) return setError("This bill is already paid. Refresh the page to see it.");
                if (msg.includes("not found") || msg.includes("invalid")) return setError("This bill link isn't valid any more. Ask for a new one.");
                if (msg.includes("please wait")) {
                    // marked "not received" in the meantime: this one is new, and it wasn't saved
                    const fresh = await fetchPublicBill(token).catch(() => null);
                    return setError(fresh?.claimRejectedAt ? "Please wait 2 minutes, then send it again." : ALREADY_SENT);
                }
                return setError(isNetworkError(rpcError) ? UPLOAD_OFFLINE : "Couldn't send it. Please try again.");
            }
            onSent({ via });
            close();
        } catch (e) {
            setError(isNetworkError(e) ? UPLOAD_OFFLINE : "Couldn't send it. Please try again.");
        } finally {
            setStep(null);
            setBusy(false);
        }
    }

    return (
        <Sheet title="How did you pay?" subtitle={`${businessName} will check it and confirm.`} lg="dialog" onClose={onClose}>
            {(close) => (
                <form onSubmit={(e) => send(e, close)} className="flex flex-col gap-4" noValidate>
                    <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${choices.length}, minmax(0, 1fr))` }} role="group" aria-label="Paid with">
                        {choices.map((m) => {
                            const on = via === m.value;
                            return (
                                <button
                                    key={m.value}
                                    type="button"
                                    aria-pressed={on}
                                    onClick={() => choose(m.value)}
                                    className={`press h-11 px-1 rounded-full text-[14px] font-semibold truncate cursor-pointer transition-colors duration-200 ease-ios ${on ? "bg-ink text-white" : "bg-mist text-ink"}`}
                                >
                                    {m.label}
                                </button>
                            );
                        })}
                    </div>

                    <Collapse open={!cash}>
                        <span className="block text-[14px] font-semibold">Screenshot of the payment</span>
                        <button
                            type="button"
                            disabled={!!step || busy}
                            onClick={() => fileInput.current?.click()}
                            aria-label={proof ? "Change the screenshot" : "Add screenshot of the payment"}
                            className={`press relative mt-1.5 w-full rounded-[22px] overflow-hidden flex items-center justify-center cursor-pointer disabled:cursor-default ${
                                preview && (proof || cash) ? "h-56 bg-mist" : "h-36 border-2 border-dashed border-line text-muted"
                            }`}
                        >
                            {preview && (proof || cash) ? (
                                <>
                                    {/* eslint-disable-next-line @next/next/no-img-element -- local preview of the picked file */}
                                    <img src={preview} alt="Your payment screenshot" className="size-full object-contain p-2" />
                                    <span className="absolute bottom-2.5 right-2.5 h-9 px-3.5 rounded-full bg-white text-ink text-[13px] font-semibold flex items-center gap-1.5 shadow-sm">
                                        <RefreshCw size={14} strokeWidth={2} /> Change
                                    </span>
                                </>
                            ) : (
                                <span className="flex flex-col items-center gap-2">
                                    <span className="size-12 rounded-full bg-mist flex items-center justify-center text-ink">
                                        <ImagePlus size={22} strokeWidth={1.9} />
                                    </span>
                                    <span className="text-[15px] font-semibold text-ink">Add screenshot of the payment</span>
                                    <span className="text-[13px]">From your Easypaisa, JazzCash or bank app</span>
                                </span>
                            )}
                            {step && (
                                <span className="absolute inset-0 bg-white/85 text-ink flex flex-col items-center justify-center gap-2" role="status">
                                    <span className="pulse size-10 rounded-full bg-mint" />
                                    <span className="text-[14px] font-semibold">
                                        <Busy>{step === "preparing" ? "Preparing picture" : "Uploading"}</Busy>
                                    </span>
                                </span>
                            )}
                        </button>
                        <input ref={fileInput} type="file" accept={PICTURE_ACCEPT} className="hidden" onChange={pick} />
                    </Collapse>

                    <label className="block">
                        <span className="block text-[14px] font-semibold">
                            Note <span className="font-normal text-muted">· optional</span>
                        </span>
                        <input
                            value={note}
                            onChange={(e) => setNote(e.target.value)}
                            maxLength={120}
                            placeholder={cash ? "e.g. Gave cash to Sir on Monday" : "e.g. Paid from my brother's account"}
                            className="mt-1.5 h-12 w-full rounded-[16px] bg-mist px-4 text-base outline-none ring-ink/80 focus:ring-2 placeholder:text-muted"
                        />
                    </label>

                    {error === ALREADY_SENT ? (
                        <p role="status" className="rounded-[16px] bg-mint px-4 py-3 text-sm font-medium text-paid">{error}</p>
                    ) : (
                        error && <p role="alert" className="text-sm font-medium text-late">{error}</p>
                    )}

                    <Collapse open={!cash}>
                        <p className="text-[13px] text-muted text-center">
                            Your screenshot is shared only with {businessName} and deleted after they check it.
                        </p>
                    </Collapse>

                    <button type="submit" disabled={busy || !!step} className="press h-14 w-full rounded-full bg-[#188846] text-white text-base font-semibold px-5 cursor-pointer disabled:cursor-default">
                        <span className="block truncate">{busy ? <Busy>Sending</Busy> : `Send to ${businessName}`}</span>
                    </button>
                </form>
            )}
        </Sheet>
    );
}
