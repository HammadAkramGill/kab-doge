"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Banknote, Camera, ExternalLink, Landmark, Plus, QrCode, Smartphone, Upload } from "lucide-react";
import Section from "./Section";
import MethodSheet from "./MethodSheet";
import { supabase } from "@/lib/supabase";
import { useBusiness, type Business } from "@/lib/business";
import { kindInfo, maskedNumber } from "@/lib/methods";
import { pill } from "@/lib/status";
import type { PaymentMethod } from "@/lib/bills";

const QR_TYPES: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };
const MAX_QR = 2 * 1024 * 1024;

const kindIcon: Record<string, typeof Smartphone> = { easypaisa: Smartphone, jazzcash: Smartphone, bank: Landmark, cash: Banknote };

export default function PaymentsSection({ business, toast }: { business: Business; toast: (m: string) => void }) {
    const { refresh } = useBusiness();
    const [methods, setMethods] = useState<PaymentMethod[] | null>(null);
    const [newestToken, setNewestToken] = useState<string | null>(null);
    const [showQr, setShowQr] = useState(!!business.show_qr);
    const [uploading, setUploading] = useState(false);
    const [qrError, setQrError] = useState("");
    const [editing, setEditing] = useState<PaymentMethod | "new" | null>(null);
    const upload = useRef<HTMLInputElement>(null);
    const scan = useRef<HTMLInputElement>(null);

    const load = useCallback(async () => {
        const [m, b] = await Promise.all([
            supabase.from("payment_methods").select("*").eq("business_id", business.id).order("is_default", { ascending: false }).order("created_at"),
            supabase.from("bills").select("token").eq("business_id", business.id).order("created_at", { ascending: false }).limit(1).maybeSingle(),
        ]);
        setMethods((m.data as PaymentMethod[]) ?? []);
        setNewestToken((b.data as { token: string } | null)?.token ?? null);
    }, [business.id]);

    useEffect(() => {
        // fetch on mount; load only sets state after the network calls return
        // eslint-disable-next-line react-hooks/set-state-in-effect
        load();
    }, [load]);

    const list = (methods ?? []).filter((m) => m.kind !== "qr");
    const qr = (methods ?? []).find((m) => m.is_default && m.qr_url)?.qr_url ?? (methods ?? []).find((m) => m.qr_url)?.qr_url ?? null;

    async function toggleQr() {
        const next = !showQr;
        setShowQr(next);
        const { error } = await supabase.from("businesses").update({ show_qr: next }).eq("id", business.id);
        if (error) {
            setShowQr(!next);
            return toast("Couldn't change it. Try again.");
        }
        refresh();
        toast(next ? "QR shows on bills" : "QR hidden from bills");
    }

    async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
        const file = e.target.files?.[0];
        e.target.value = ""; // the same file can be picked again
        if (!file || uploading) return;
        setQrError("");
        const ext = QR_TYPES[file.type];
        if (!ext) return setQrError("Use a PNG, JPG or WebP picture.");
        if (file.size > MAX_QR) return setQrError("That picture is over 2 MB. Try a screenshot of the QR.");

        setUploading(true);
        try {
            const path = `${business.id}/${Date.now()}.${ext}`;
            const up = await supabase.storage.from("qr").upload(path, file, { upsert: true, contentType: file.type });
            if (up.error) return setQrError("Couldn't upload the QR. Try again.");
            const url = supabase.storage.from("qr").getPublicUrl(path).data.publicUrl;

            // the QR lives on the default method; make one if there is none
            const all = methods ?? [];
            const target = all.find((m) => m.is_default) ?? all.find((m) => m.kind !== "qr");
            const saved = target
                ? await supabase.from("payment_methods").update({ qr_url: url, is_default: true }).eq("id", target.id)
                : await supabase.from("payment_methods").insert({ business_id: business.id, kind: "qr", title: "QR code", number: null, is_default: true, qr_url: url });
            if (saved.error) return setQrError("Uploaded, but couldn't save it. Try again.");
            await load();
            toast("QR saved");
        } catch {
            setQrError("Can't reach the server. Check your internet.");
        } finally {
            setUploading(false);
        }
    }

    return (
        <Section id="payments" title="Where customers pay" subtitle="Shown on every bill, under How to pay.">
            {/* QR card */}
            <div className="rounded-[24px] bg-mist p-4 lg:p-5 flex flex-col sm:flex-row gap-4 sm:items-center">
                <div className="relative size-[132px] shrink-0 self-center sm:self-auto rounded-[20px] bg-white overflow-hidden flex items-center justify-center">
                    {qr ? (
                        // eslint-disable-next-line @next/next/no-img-element -- owner-uploaded image from storage
                        <img src={qr} alt="Your payment QR" className="size-full object-contain p-2" />
                    ) : (
                        <span className="size-full rounded-[20px] border-2 border-dashed border-line flex flex-col items-center justify-center gap-1 text-muted">
                            <QrCode size={30} strokeWidth={1.6} />
                            <span className="text-[12px] font-semibold">No QR yet</span>
                        </span>
                    )}
                    {uploading && (
                        <span className="absolute inset-0 bg-white/85 flex flex-col items-center justify-center gap-2" role="status">
                            <span className="pulse size-9 rounded-full bg-mint" />
                            <span className="text-[12px] font-semibold">Uploading…</span>
                        </span>
                    )}
                </div>

                <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-3">
                        <span>
                            <span className="block text-[16px] font-bold">Payment QR</span>
                            <span className="block text-[13px] text-muted">Raast, Easypaisa or JazzCash QR</span>
                        </span>
                        <button
                            type="button"
                            role="switch"
                            aria-checked={showQr}
                            aria-label="Show on bills"
                            onClick={toggleQr}
                            className="shrink-0 flex items-center gap-2 cursor-pointer"
                        >
                            <span className="text-[13px] font-semibold hidden sm:inline">Show on bills</span>
                            <span className={`relative w-12 h-7 rounded-full transition-colors duration-300 ease-ios ${showQr ? "bg-paid" : "bg-[#D6D6D2]"}`}>
                                <span className={`absolute top-1 left-1 size-5 rounded-full bg-white shadow transition-transform duration-300 ease-ios ${showQr ? "translate-x-5" : ""}`} />
                            </span>
                        </button>
                    </div>
                    <p className="sm:hidden mt-1 text-[13px] font-semibold">{showQr ? "Shown on bills" : "Hidden from bills"}</p>

                    <div className="mt-3 flex gap-2">
                        <button
                            type="button"
                            disabled={uploading}
                            onClick={() => upload.current?.click()}
                            className="press h-11 px-4 rounded-full bg-ink text-white text-[14px] font-semibold flex items-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-default"
                        >
                            <Upload size={16} strokeWidth={2} /> {qr ? "Replace QR" : "Upload QR"}
                        </button>
                        <button
                            type="button"
                            disabled={uploading}
                            onClick={() => scan.current?.click()}
                            className="press lg:hidden h-11 px-4 rounded-full bg-white text-[14px] font-semibold flex items-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-default"
                        >
                            <Camera size={16} strokeWidth={2} /> Scan QR
                        </button>
                    </div>
                    <input ref={upload} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={onFile} />
                    <input ref={scan} type="file" accept="image/*" capture="environment" className="hidden" onChange={onFile} />
                    {qrError && <p role="alert" className="mt-2 text-sm font-medium text-late">{qrError}</p>}
                </div>
            </div>

            {/* methods */}
            <div className="mt-5">
                {methods === null ? (
                    <div className="flex flex-col gap-2">
                        {[0, 1].map((i) => (
                            <div key={i} className="pulse h-16 rounded-2xl bg-mist" />
                        ))}
                    </div>
                ) : list.length === 0 ? (
                    <p className="text-[15px] text-muted">No payment methods yet. Add your Easypaisa, JazzCash or bank so customers know where to pay.</p>
                ) : (
                    <ul>
                        {list.map((m, i) => {
                            const info = kindInfo(m.kind);
                            const Icon = kindIcon[m.kind] ?? Banknote;
                            return (
                                <li key={m.id}>
                                    <button
                                        type="button"
                                        onClick={() => setEditing(m)}
                                        className={`row press w-[calc(100%+24px)] -mx-3 px-3 rounded-2xl flex items-center gap-3 py-3 text-left cursor-pointer ${i ? "border-t border-line" : ""}`}
                                    >
                                        <span className={`size-11 shrink-0 rounded-[16px] ${info.tile} flex items-center justify-center`}>
                                            <Icon size={19} strokeWidth={1.8} />
                                        </span>
                                        <span className="flex-1 min-w-0">
                                            <span className="flex items-center gap-2 min-w-0">
                                                <span className="text-[15px] font-semibold truncate">{m.title || info.label}</span>
                                                {m.is_default && <span className={`${pill} bg-ink text-white`}>Default</span>}
                                            </span>
                                            <span className="block text-[13px] text-muted truncate tabular-nums">
                                                {info.label}
                                                {m.number && (
                                                    <>
                                                        {" · "}
                                                        <span className="selectable">{maskedNumber(m.kind, m.number)}</span>
                                                    </>
                                                )}
                                            </span>
                                        </span>
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                )}

                <div className="mt-4 flex flex-col sm:flex-row gap-2">
                    <button
                        type="button"
                        onClick={() => setEditing("new")}
                        className="press h-12 px-5 rounded-full border border-line text-[15px] font-semibold flex items-center justify-center gap-2 cursor-pointer"
                    >
                        <Plus size={17} strokeWidth={2} /> Add payment method
                    </button>
                    {newestToken && (
                        <a
                            href={`/b/${newestToken}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="press h-12 px-5 rounded-full text-[15px] font-semibold text-muted flex items-center justify-center gap-2 sm:ml-auto"
                        >
                            Preview what customers see <ExternalLink size={15} strokeWidth={2} />
                        </a>
                    )}
                </div>
            </div>

            {editing && (
                <MethodSheet
                    businessId={business.id}
                    method={editing === "new" ? null : editing}
                    isFirst={list.length === 0}
                    onClose={() => setEditing(null)}
                    onChanged={(message) => {
                        load();
                        toast(message);
                    }}
                />
            )}
        </Section>
    );
}
