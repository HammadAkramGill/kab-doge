"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Banknote, Camera, ExternalLink, Landmark, Plus, QrCode, RefreshCw, Smartphone, Trash2, Upload } from "lucide-react";
import Section from "./Section";
import Sheet from "@/components/Sheet";
import MethodSheet from "./MethodSheet";
import { supabase } from "@/lib/supabase";
import Handoff from "@/components/Handoff";
import { useStored } from "@/lib/useStored";
import { useBusiness, type Business } from "@/lib/business";
import { kindInfo, maskedNumber } from "@/lib/methods";
import { pill } from "@/lib/status";
import type { PaymentMethod } from "@/lib/bills";
import Busy from "@/components/Busy";
import { PICTURE_ACCEPT, PictureError, UPLOAD_OFFLINE, compressPicture, isNetworkError, logUploadError, uploadErrorText } from "@/lib/image-upload";

/** ".../object/public/qr/<business>/<file>.png" → "<business>/<file>.png", the file's path in the bucket */
function qrPath(url: string | null) {
    const marker = "/object/public/qr/";
    const i = url?.indexOf(marker) ?? -1;
    return url && i >= 0 ? decodeURIComponent(url.slice(i + marker.length).split("?")[0]) : null;
}

/** Deletes QR files from storage. Best effort: a file left behind only takes space. */
async function removeQrFiles(urls: (string | null)[], keep?: string) {
    const paths = [...new Set(urls.map(qrPath).filter((p): p is string => !!p && p !== keep))];
    if (paths.length) await supabase.storage.from("qr").remove(paths);
}

const kindIcon: Record<string, typeof Smartphone> = { easypaisa: Smartphone, jazzcash: Smartphone, bank: Landmark, cash: Banknote };

export default function PaymentsSection({ business, toast }: { business: Business; toast: (m: string) => void }) {
    const { refresh } = useBusiness();
    const [methods, setMethods] = useStored<PaymentMethod[] | null>("methods", null);
    const [newestToken, setNewestToken] = useStored<string | null>("newest-token", null);
    const [showQr, setShowQr] = useState(!!business.show_qr);
    const [uploading, setUploading] = useState(false);
    const [qrError, setQrError] = useState("");
    const [editing, setEditing] = useState<PaymentMethod | "new" | null>(null);
    /** phone: the Change / Remove options over the QR, shown by tapping it */
    const [qrMenu, setQrMenu] = useState(false);
    const [removing, setRemoving] = useState(false);
    const upload = useRef<HTMLInputElement>(null);
    const scan = useRef<HTMLInputElement>(null);

    const load = useCallback(async () => {
        const [m, b] = await Promise.all([
            supabase.from("payment_methods").select("*").eq("business_id", business.id).order("is_default", { ascending: false }).order("created_at"),
            supabase.from("bills").select("token").eq("business_id", business.id).order("created_at", { ascending: false }).limit(1).maybeSingle(),
        ]);
        setMethods((m.data as PaymentMethod[]) ?? []);
        setNewestToken((b.data as { token: string } | null)?.token ?? null);
    }, [business.id, setMethods, setNewestToken]);

    useEffect(() => {
        // fetch on mount; load only sets state after the network calls return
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
        setUploading(true);
        try {
            const picture = await compressPicture(file);
            const path = `${business.id}/${Date.now()}.jpg`;
            const up = await supabase.storage.from("qr").upload(path, picture, { upsert: true, contentType: picture.type });
            if (up.error) return setQrError(uploadErrorText(up.error) + logUploadError("qr upload", up.error));
            const url = supabase.storage.from("qr").getPublicUrl(path).data.publicUrl;

            // the QR lives on the default method; make one if there is none
            const all = methods ?? [];
            const target = all.find((m) => m.is_default) ?? all.find((m) => m.kind !== "qr");
            const saved = target
                ? await supabase.from("payment_methods").update({ qr_url: url, is_default: true }).eq("id", target.id).select("id").single()
                : await supabase.from("payment_methods").insert({ business_id: business.id, kind: "qr", title: "QR code", number: null, is_default: true, qr_url: url }).select("id").single();
            if (saved.error) {
                await removeQrFiles([url]);
                return setQrError("Uploaded, but couldn't save it. Try again.");
            }

            // replacing: the old QR goes, from other methods and from storage
            const old = all.filter((m) => m.qr_url && m.id !== saved.data.id);
            await clearQr(old);
            await removeQrFiles([...all.map((m) => m.qr_url)], path);
            setQrMenu(false);
            await load();
            toast(old.length || target?.qr_url ? "QR changed" : "QR saved");
        } catch (e) {
            setQrError(e instanceof PictureError ? e.message : isNetworkError(e) ? UPLOAD_OFFLINE : "Couldn't save the QR. Please try again.");
        } finally {
            setUploading(false);
        }
    }

    /** Takes the QR off these methods: a hidden "qr" placeholder row is deleted, a real method keeps its number. */
    async function clearQr(holders: PaymentMethod[]) {
        const placeholders = holders.filter((m) => m.kind === "qr").map((m) => m.id);
        const real = holders.filter((m) => m.kind !== "qr").map((m) => m.id);
        let cleared = 0;
        if (placeholders.length) {
            const del = await supabase.from("payment_methods").delete().in("id", placeholders).select("id");
            cleared += del.data?.length ?? 0;
            // if deleting isn't allowed, at least empty it (the row is hidden anyway)
            if ((del.data?.length ?? 0) < placeholders.length) {
                const up = await supabase.from("payment_methods").update({ qr_url: null }).in("id", placeholders).select("id");
                cleared += up.data?.length ?? 0;
            }
        }
        if (real.length) {
            const up = await supabase.from("payment_methods").update({ qr_url: null }).in("id", real).select("id");
            cleared += up.data?.length ?? 0;
        }
        return cleared >= holders.length;
    }

    /** Resolves true once no method holds a QR. */
    async function removeQr() {
        const holders = (methods ?? []).filter((m) => m.qr_url);
        try {
            if (!(await clearQr(holders))) {
                await load();
                return false;
            }
            await removeQrFiles(holders.map((m) => m.qr_url));
            setQrMenu(false);
            await load();
            toast("QR removed");
            return true;
        } catch {
            return false;
        }
    }

    const iconBtn = "press size-11 rounded-full bg-white text-ink flex items-center justify-center cursor-pointer";

    return (
        <Section id="payments" title="Where customers pay" subtitle="Shown on every bill, under How to pay.">
            {/* QR card */}
            <div className="rounded-[24px] bg-mist p-4 lg:p-5 flex flex-col sm:flex-row gap-4 sm:items-center">
                <div className="group relative size-[132px] shrink-0 self-center sm:self-auto rounded-[20px] bg-white overflow-hidden flex items-center justify-center">
                    {qr ? (
                        <>
                            {/* tap (phone) shows the options; on laptop hovering does */}
                            <button type="button" onClick={() => setQrMenu((v) => !v)} aria-label="QR options" aria-expanded={qrMenu} className="size-full cursor-pointer">
                                {/* eslint-disable-next-line @next/next/no-img-element -- owner-uploaded image from storage */}
                                <img src={qr} alt={`Payment QR for ${business.name}`} className="size-full object-contain p-2" />
                            </button>
                            <span
                                onClick={() => setQrMenu(false)}
                                className={`absolute inset-0 bg-ink/55 flex items-center justify-center gap-2.5 transition-opacity duration-200 ease-ios group-hover:opacity-100 group-hover:pointer-events-auto group-focus-within:opacity-100 group-focus-within:pointer-events-auto ${qrMenu ? "opacity-100" : "opacity-0 pointer-events-none"}`}
                            >
                                <button
                                    type="button"
                                    disabled={uploading}
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        upload.current?.click();
                                    }}
                                    aria-label="Change QR"
                                    title="Change"
                                    className={iconBtn}
                                >
                                    <RefreshCw size={18} strokeWidth={2} />
                                </button>
                                <button
                                    type="button"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        setRemoving(true);
                                    }}
                                    aria-label="Remove QR"
                                    title="Remove"
                                    className={`${iconBtn} text-late`}
                                >
                                    <Trash2 size={18} strokeWidth={2} />
                                </button>
                            </span>
                        </>
                    ) : (
                        <span className="size-full rounded-[20px] border-2 border-dashed border-line flex flex-col items-center justify-center gap-1 text-muted">
                            <QrCode size={30} strokeWidth={1.6} />
                            <span className="text-[12px] font-semibold">No QR yet</span>
                        </span>
                    )}
                    {uploading && (
                        <span className="absolute inset-0 bg-white/85 flex flex-col items-center justify-center gap-2" role="status">
                            <span className="pulse size-9 rounded-full bg-mint" />
                            <span className="text-[12px] font-semibold"><Busy>Uploading</Busy></span>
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
                            <span className={`relative w-12 h-7 rounded-full transition-colors duration-200 ease-ios ${showQr ? "bg-paid" : "bg-[#D6D6D2]"}`}>
                                <span className={`absolute top-1 left-1 size-5 rounded-full bg-white shadow transition-transform duration-200 ease-ios ${showQr ? "translate-x-5" : ""}`} />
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
                            <Upload size={16} strokeWidth={2} /> {qr ? "Change QR" : "Upload QR"}
                        </button>
                        <button
                            type="button"
                            disabled={uploading}
                            onClick={() => scan.current?.click()}
                            className="press lg:hidden h-11 px-4 rounded-full bg-white text-[14px] font-semibold flex items-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-default"
                        >
                            <Camera size={16} strokeWidth={2} /> {qr ? "Scan again" : "Scan QR"}
                        </button>
                    </div>
                    {qr && (
                        <button
                            type="button"
                            disabled={uploading}
                            onClick={() => setRemoving(true)}
                            className="press mt-1.5 -ml-1 h-9 px-1 text-[14px] font-semibold text-late cursor-pointer disabled:opacity-50"
                        >
                            Remove QR
                        </button>
                    )}
                    <input ref={upload} type="file" accept={PICTURE_ACCEPT} className="hidden" onChange={onFile} />
                    <input ref={scan} type="file" accept="image/*" capture="environment" className="hidden" onChange={onFile} />
                    {qrError && <p role="alert" className="mt-2 text-sm font-medium text-late">{qrError}</p>}
                </div>
            </div>

            {/* methods */}
            <div className="mt-5">
                <Handoff
                    ready={methods !== null}
                    skeleton={
                        <div className="flex flex-col gap-2">
                            {[0, 1].map((i) => (
                                <div key={i} className="pulse h-16 rounded-2xl bg-mist" />
                            ))}
                        </div>
                    }
                >
                {list.length === 0 ? (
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
                </Handoff>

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

            {removing && <RemoveQrConfirm onCancel={() => setRemoving(false)} onRemove={removeQr} />}
        </Section>
    );
}

function RemoveQrConfirm({ onCancel, onRemove }: { onCancel: () => void; onRemove: () => Promise<boolean> }) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");

    async function remove(close: () => void) {
        if (busy) return;
        setBusy(true);
        setError("");
        if (await onRemove()) close();
        else setError("Couldn't remove it. Check your internet and try again.");
        setBusy(false);
    }

    return (
        <Sheet title="Remove your payment QR?" lg="dialog" onClose={onCancel}>
            {(close) => (
                <div role="alertdialog" aria-label="Remove your payment QR?">
                    <p className="text-[16px]">Customers won&apos;t see it on bills any more.</p>
                    {error && <p role="alert" className="mt-3 text-sm font-medium text-late">{error}</p>}
                    <div className="mt-5 grid grid-cols-2 gap-2">
                        <button type="button" onClick={close} className="press h-13 rounded-full bg-mist text-[15px] font-semibold cursor-pointer">
                            Cancel
                        </button>
                        <button
                            type="button"
                            onClick={() => remove(close)}
                            disabled={busy}
                            className="press h-13 rounded-full bg-late text-white text-[15px] font-semibold cursor-pointer disabled:cursor-default"
                        >
                            {busy ? <Busy>Removing</Busy> : "Remove"}
                        </button>
                    </div>
                </div>
            )}
        </Sheet>
    );
}
