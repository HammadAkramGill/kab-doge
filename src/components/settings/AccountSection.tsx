"use client";
import { useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { Download, LogOut, Smartphone, Trash2 } from "lucide-react";
import Section from "./Section";
import Sheet from "../Sheet";
import { supabase } from "@/lib/supabase";
import { useBusiness, type Business } from "@/lib/business";
import { deleteAccount, downloadBills, downloadCustomers } from "@/lib/account";
import Busy from "@/components/Busy";
import { canInstall, promptInstall, subscribeInstall } from "@/lib/install";

/** Android Chrome: put the app on the Home Screen (only shown when Chrome offers it). */
function InstallApp() {
    const available = useSyncExternalStore(subscribeInstall, canInstall, () => false);
    if (!available) return null;
    return (
        <div className="mt-6 pt-5 border-t border-line flex items-center gap-3">
            <div className="flex-1 min-w-0">
                <p className="text-[15px] font-semibold">Install app</p>
                <p className="mt-0.5 text-[14px] text-muted">Put Kab Doge? on your Home Screen. Opens full screen, no app store.</p>
            </div>
            <button type="button" onClick={() => promptInstall()} className="press h-11 px-5 rounded-full bg-ink text-white text-[15px] font-semibold flex items-center gap-2 cursor-pointer">
                <Smartphone size={17} strokeWidth={1.9} /> Install
            </button>
        </div>
    );
}

/** Type the business name to confirm, then everything goes. */
function DeleteAccountSheet({ business, onClose }: { business: Business; onClose: () => void }) {
    const [typed, setTyped] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const norm = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();
    const matches = norm(typed) === norm(business.name);

    async function remove() {
        if (!matches || busy) return;
        setBusy(true);
        setError("");
        try {
            const result = await deleteAccount(business);
            if (result === "ok") {
                // a full page load, so nothing of the old account stays in memory
                window.location.replace("/?deleted=1");
                return;
            }
            setError(
                result === "not-ready"
                    ? "Deleting accounts isn't switched on yet, so nothing was deleted. Please write to us and we'll do it for you."
                    : "Couldn't delete everything. Check your internet and try again.",
            );
        } catch {
            setError("Can't reach the server. Check your internet.");
        }
        setBusy(false);
    }

    return (
        <Sheet title="Delete your account?" lg="dialog" onClose={onClose}>
            {(close) => (
                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        remove();
                    }}
                    className="flex flex-col gap-4"
                >
                    <p className="text-[15px] leading-relaxed">
                        This deletes <strong>{business.name}</strong> and everything in it: customers, bills, payment methods, your QR, payment screenshots and activity. You
                        can&apos;t undo this.
                    </p>
                    <p className="text-[14px] text-muted">Want a copy first? Download your customers and bills before you go.</p>
                    <label className="block">
                        <span className="block text-[14px] font-semibold">
                            Type <span className="selectable">{business.name}</span> to confirm
                        </span>
                        <input
                            value={typed}
                            onChange={(e) => setTyped(e.target.value)}
                            autoComplete="off"
                            autoCapitalize="off"
                            spellCheck={false}
                            className="mt-1.5 h-12 w-full rounded-[16px] bg-mist px-4 text-base outline-none ring-ink/80 focus:ring-2"
                        />
                    </label>
                    {error && <p role="alert" className="text-sm font-medium text-late">{error}</p>}
                    <div className="flex gap-2">
                        <button type="button" onClick={close} className="press flex-1 h-12 rounded-full bg-mist text-[15px] font-semibold cursor-pointer">
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={!matches || busy}
                            className="press flex-1 h-12 rounded-full bg-late text-white text-[15px] font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-default"
                        >
                            {busy ? <Busy>Deleting</Busy> : "Delete everything"}
                        </button>
                    </div>
                </form>
            )}
        </Sheet>
    );
}

export default function AccountSection({ email }: { email: string | undefined }) {
    const router = useRouter();
    const { business } = useBusiness();
    const [confirming, setConfirming] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [exporting, setExporting] = useState<"customers" | "bills" | null>(null);
    const [exportNote, setExportNote] = useState("");

    async function exportCsv(kind: "customers" | "bills") {
        if (!business || exporting) return;
        setExporting(kind);
        setExportNote("");
        try {
            const n = kind === "customers" ? await downloadCustomers(business) : await downloadBills(business);
            setExportNote(`Downloaded ${n} ${kind === "customers" ? (n === 1 ? "customer" : "customers") : n === 1 ? "bill" : "bills"}.`);
        } catch {
            setExportNote("Couldn't download. Check your internet and try again.");
        } finally {
            setExporting(null);
        }
    }
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");

    async function signOut() {
        if (busy) return;
        setBusy(true);
        setError("");
        try {
            const { error } = await supabase.auth.signOut();
            if (error) return setError("Couldn't sign out. Try again.");
            router.replace("/login");
        } catch {
            setError("Can't reach the server. Check your internet.");
        } finally {
            setBusy(false);
        }
    }

    return (
        <Section id="account" title="Account">
            <div className="flex items-center gap-3">
                <div className="flex-1 min-w-0">
                    <p className="text-[13px] font-semibold text-muted">Signed in as</p>
                    <p className="text-[16px] font-semibold truncate">{email ?? "—"}</p>
                </div>
                {!confirming && (
                    <button
                        type="button"
                        onClick={() => setConfirming(true)}
                        className="press h-11 px-5 rounded-full border border-line text-[15px] font-semibold flex items-center gap-2 cursor-pointer"
                    >
                        <LogOut size={17} strokeWidth={1.9} /> Sign out
                    </button>
                )}
            </div>

            {confirming && (
                <div className="in mt-4 rounded-[22px] bg-mist p-4" role="alertdialog" aria-label="Sign out?" style={{ animationDuration: ".4s" }}>
                    <p className="text-[15px] font-semibold">Sign out of Kab Doge?</p>
                    <p className="mt-1 text-[14px] text-muted">Your customers and bills stay saved. Sign in again any time.</p>
                    {error && <p role="alert" className="mt-2 text-sm font-medium text-late">{error}</p>}
                    <div className="mt-3 flex gap-2">
                        <button onClick={() => setConfirming(false)} className="press flex-1 h-11 rounded-full bg-white text-[15px] font-semibold cursor-pointer">
                            Stay
                        </button>
                        <button onClick={signOut} disabled={busy} className="press flex-1 h-11 rounded-full bg-ink text-white text-[15px] font-semibold cursor-pointer disabled:cursor-default">
                            {busy ? <Busy>Signing out</Busy> : "Sign out"}
                        </button>
                    </div>
                </div>
            )}

            <InstallApp />

            <div className="mt-6 pt-5 border-t border-line">
                <p className="text-[15px] font-semibold">Download my data</p>
                <p className="mt-0.5 text-[14px] text-muted">Spreadsheet files (CSV) that open in Excel or Google Sheets.</p>
                <div className="mt-3 grid grid-cols-2 gap-2">
                    {(["customers", "bills"] as const).map((kind) => (
                        <button
                            key={kind}
                            type="button"
                            onClick={() => exportCsv(kind)}
                            disabled={!!exporting}
                            className="press h-11 rounded-full border border-line text-[15px] font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:cursor-default"
                        >
                            <Download size={17} strokeWidth={1.9} />
                            {exporting === kind ? <Busy>Preparing</Busy> : kind === "customers" ? "Customers" : "Bills"}
                        </button>
                    ))}
                </div>
                <p role="status" className="mt-2 min-h-5 text-[13px] text-muted">{exportNote}</p>
            </div>

            <div className="mt-3 pt-5 border-t border-line">
                <button
                    type="button"
                    onClick={() => setDeleting(true)}
                    disabled={!business}
                    className="press h-11 -ml-1 px-1 rounded-full text-[15px] font-semibold text-late flex items-center gap-2 cursor-pointer"
                >
                    <Trash2 size={17} strokeWidth={1.9} /> Delete my account
                </button>
                <p className="mt-0.5 text-[13px] text-muted">Removes your business and all its data for good.</p>
            </div>

            {deleting && business && <DeleteAccountSheet business={business} onClose={() => setDeleting(false)} />}
        </Section>
    );
}
