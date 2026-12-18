"use client";
import { useRef, useState } from "react";
import { ImagePlus, X } from "lucide-react";
import Sheet from "./Sheet";
import type { BillMethod } from "./BillCard";
import { supabase } from "@/lib/supabase";
import { payMethods } from "@/lib/bills";

const PROOF_TYPES: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };
const MAX_PROOF = 2 * 1024 * 1024;

/** proofs/<token>/<timestamp>.<ext>: the bucket lets anyone add files under an unpaid bill's token */
function newProofPath(token: string, file: File) {
    return `${token}/${Date.now()}.${PROOF_TYPES[file.type]}`;
}

const field = "h-12 w-full rounded-[16px] bg-mist px-4 text-base outline-none ring-ink/80 focus:ring-2 placeholder:text-[#A3A3A0]";

export type SentClaim = { via: string; ref: string | null };

type Props = {
    token: string;
    businessName: string;
    methods: BillMethod[];
    onClose: () => void;
    onSent: (claim: SentClaim) => void;
};

/** The methods the business takes, in its order; all four if it hasn't listed any. */
function claimChoices(methods: BillMethod[]) {
    const kinds = [...new Set(methods.map((m) => m.kind))];
    const listed = payMethods.filter((p) => kinds.includes(p.value));
    return listed.length ? [...listed].sort((a, b) => kinds.indexOf(a.value) - kinds.indexOf(b.value)) : [...payMethods];
}

/** "How did you pay?": method, transaction id, optional screenshot and note → claim_payment. */
export default function ClaimSheet({ token, businessName, methods, onClose, onSent }: Props) {
    const choices = claimChoices(methods);
    const [via, setVia] = useState<string>(choices[0].value);
    const [ref, setRef] = useState("");
    const [note, setNote] = useState("");
    const [proof, setProof] = useState<File | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const fileInput = useRef<HTMLInputElement>(null);
    const cash = via === "cash";

    function pick(e: React.ChangeEvent<HTMLInputElement>) {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (!file) return;
        setError("");
        if (!PROOF_TYPES[file.type]) return setError("Use a PNG, JPG or WebP picture.");
        if (file.size > MAX_PROOF) return setError("That picture is over 2 MB. Try a screenshot instead.");
        setProof(file);
    }

    async function send(e: React.FormEvent, close: () => void) {
        e.preventDefault();
        if (busy) return;
        const tid = ref.trim();
        if (!cash && !tid) return setError("Add the transaction ID (TID) from your payment message.");
        setBusy(true);
        setError("");
        try {
            let proofPath: string | null = null;
            if (proof) {
                proofPath = newProofPath(token, proof);
                const up = await supabase.storage.from("proofs").upload(proofPath, proof, { contentType: proof.type });
                if (up.error) return setError("Couldn't upload the screenshot. Try again, or send without it.");
            }
            const { error: rpcError } = await supabase.rpc("claim_payment", {
                t: token,
                via,
                ref: tid || null,
                note: note.trim() || null,
                proof: proofPath,
            });
            if (rpcError) {
                const msg = rpcError.message.toLowerCase();
                if (msg.includes("paid")) return setError(`This bill is already paid. Refresh the page to see it.`);
                if (msg.includes("not found") || msg.includes("invalid")) return setError("This bill link isn't valid any more. Ask for a new one.");
                return setError("Couldn't send it. Check your internet and try again.");
            }
            onSent({ via, ref: tid || null });
            close();
        } catch {
            setError("Can't reach the server. Check your internet and try again.");
        } finally {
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
                                    onClick={() => setVia(m.value)}
                                    className={`press h-11 px-1 rounded-full text-[14px] font-semibold truncate cursor-pointer transition-colors duration-300 ease-ios ${on ? "bg-ink text-white" : "bg-mist text-ink"}`}
                                >
                                    {m.label}
                                </button>
                            );
                        })}
                    </div>

                    <label className="block">
                        <span className="block text-[14px] font-semibold">
                            Transaction ID (TID){cash && <span className="font-normal text-muted"> · optional</span>}
                        </span>
                        <input
                            value={ref}
                            onChange={(e) => setRef(e.target.value)}
                            maxLength={40}
                            autoComplete="off"
                            inputMode="text"
                            placeholder={cash ? "Not needed for cash" : "e.g. 4417 2301 0439"}
                            className={`${field} mt-1.5 tabular-nums`}
                        />
                    </label>

                    <div>
                        <span className="block text-[14px] font-semibold">
                            Screenshot <span className="font-normal text-muted">· optional</span>
                        </span>
                        {proof ? (
                            <div className="mt-1.5 h-12 rounded-[16px] bg-mint pl-4 pr-1.5 flex items-center gap-2">
                                <span className="flex-1 min-w-0 truncate text-[14px] font-semibold text-paid">{proof.name}</span>
                                <button
                                    type="button"
                                    onClick={() => setProof(null)}
                                    aria-label="Remove screenshot"
                                    className="press size-9 rounded-full bg-white flex items-center justify-center cursor-pointer"
                                >
                                    <X size={16} strokeWidth={2} />
                                </button>
                            </div>
                        ) : (
                            <button
                                type="button"
                                onClick={() => fileInput.current?.click()}
                                className="press mt-1.5 h-12 w-full rounded-[16px] border-2 border-dashed border-line text-[15px] font-semibold text-muted flex items-center justify-center gap-2 cursor-pointer"
                            >
                                <ImagePlus size={18} strokeWidth={1.9} /> Add screenshot
                            </button>
                        )}
                        <input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={pick} />
                    </div>

                    <label className="block">
                        <span className="block text-[14px] font-semibold">
                            Note <span className="font-normal text-muted">· optional</span>
                        </span>
                        <input
                            value={note}
                            onChange={(e) => setNote(e.target.value)}
                            maxLength={200}
                            placeholder="e.g. Paid from my husband's account"
                            className={`${field} mt-1.5`}
                        />
                    </label>

                    {error && <p role="alert" className="text-sm font-medium text-late">{error}</p>}

                    <button
                        type="submit"
                        disabled={busy}
                        className="press h-14 w-full rounded-full bg-[#1FAF5A] text-white text-base font-semibold px-5 cursor-pointer disabled:cursor-default"
                    >
                        <span className="block truncate">{busy ? "Sending…" : `Send to ${businessName}`}</span>
                    </button>
                </form>
            )}
        </Sheet>
    );
}
