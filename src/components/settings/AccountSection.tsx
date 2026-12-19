"use client";
import { useState, useSyncExternalStore } from "react";
import { Download, LogOut, Smartphone, Trash2 } from "lucide-react";
import Section from "./Section";
import Sheet from "../Sheet";
import { supabase } from "@/lib/supabase";
import { useBusiness, type Business } from "@/lib/business";
import { deleteAccount, downloadBills, downloadCustomers } from "@/lib/account";
import { endDemo } from "@/lib/demo";
import Busy, { Dots } from "@/components/Busy";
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

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** The answer first, then the way back: stacked on a phone; on a laptop side by side, with the way back on the left. */
function ConfirmButtons({ children }: { children: React.ReactNode }) {
    return <div className="mt-4 flex flex-col lg:flex-row-reverse gap-2">{children}</div>;
}

/** Type the business name to confirm, then everything goes. */
function DeleteAccountSheet({ business, onClose }: { business: Business; onClose: () => void }) {
    const { setLeaving } = useBusiness();
    const [typed, setTyped] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const norm = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();
    const matches = norm(typed) === norm(business.name);

    async function remove() {
        if (!matches || busy) return;
        setBusy(true);
        setError("");
        setLeaving("quiet"); // keep this page up until the next one loads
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
        setLeaving(null);
        setBusy(false);
    }

    return (
        <Sheet
            title="Delete your account?"
            subtitle={
                <>
                    This deletes <strong className="text-ink">{business.name}</strong> and everything in it: customers, bills, payment methods, your QR, payment screenshots and
                    activity. You can&apos;t undo this. Want a copy first? Download your customers and bills before you go.
                </>
            }
            icon={
                <span aria-hidden className="size-12 rounded-full bg-coral text-late flex items-center justify-center">
                    <Trash2 size={20} strokeWidth={1.9} />
                </span>
            }
            lg="dialog"
            locked={busy}
            onClose={onClose}
        >
            {(close) => (
                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        remove();
                    }}
                >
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
                    {error && <p role="alert" className="mt-3 text-sm font-medium text-late">{error}</p>}
                    <ConfirmButtons>
                        <button
                            type="submit"
                            disabled={!matches || busy}
                            className={`press h-13 lg:flex-1 rounded-full bg-late text-white text-[16px] font-semibold cursor-pointer disabled:cursor-default ${matches ? "" : "opacity-40"}`}
                        >
                            {busy ? <Busy>Deleting</Busy> : "Delete everything"}
                        </button>
                        <button type="button" onClick={close} disabled={busy} className="press h-13 lg:flex-1 rounded-full bg-mist text-[16px] font-semibold cursor-pointer disabled:cursor-default">
                            Cancel
                        </button>
                    </ConfirmButtons>
                </form>
            )}
        </Sheet>
    );
}

export default function AccountSection({ email }: { email: string | undefined }) {
    const { user, business, setLeaving } = useBusiness();
    const isDemo = !!business?.is_demo || !!user?.is_anonymous;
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

    async function endSession(): Promise<string | null> {
        try {
            // nobody can sign in to a demo again, so leaving one removes it (as the demo banner does)
            if (isDemo) await endDemo();
            else if ((await supabase.auth.signOut()).error) return "Couldn't sign out. Check your internet.";
            const { data } = await supabase.auth.getSession();
            return data.session ? "Couldn't sign out. Check your internet." : null;
        } catch {
            return "Can't reach the server. Check your internet.";
        }
    }

    // dots on the button, then a full-screen "Signing you out…" until the landing page has loaded
    async function signOut() {
        if (busy) return;
        setBusy(true);
        setError("");
        setLeaving("quiet");
        const ended = Promise.race([endSession(), wait(20_000).then(() => "Taking too long. Check your internet.")]);
        await wait(450);
        setLeaving("covered");
        const [problem] = await Promise.all([ended, wait(700)]);
        if (problem) {
            setLeaving(null);
            setBusy(false);
            return setError(problem);
        }
        // a full page load, so nothing of the old account stays in memory
        window.location.replace("/");
    }

    return (
        <Section id="account" title="Account">
            <div className="flex items-center gap-3">
                <div className="flex-1 min-w-0">
                    <p className="text-[13px] font-semibold text-muted">Signed in as</p>
                    {isDemo ? (
                        <p className="flex items-center gap-2 text-[16px] font-semibold">
                            <span className="truncate">Demo account</span>
                            <span className="shrink-0 rounded-full bg-sky px-2.5 py-0.5 text-[12px]">Demo</span>
                        </p>
                    ) : (
                        <p className="text-[16px] font-semibold truncate">{email || "—"}</p>
                    )}
                </div>
                <button
                    type="button"
                    aria-haspopup="dialog"
                    onClick={() => {
                        setError("");
                        setConfirming(true);
                    }}
                    className="press sign-out h-11 shrink-0 px-5 rounded-full border border-line text-[15px] font-semibold flex items-center gap-2 cursor-pointer"
                >
                    <LogOut size={17} strokeWidth={1.9} /> Sign out
                </button>
            </div>

            {confirming && (
                <Sheet
                    title="Sign out of Kab Doge?"
                    subtitle={isDemo ? "Your demo will be cleared." : "Your customers and bills stay saved. Sign in again any time."}
                    icon={
                        <span aria-hidden className="size-12 rounded-full bg-mist flex items-center justify-center">
                            <LogOut size={20} strokeWidth={1.9} />
                        </span>
                    }
                    lg="dialog"
                    locked={busy}
                    onClose={() => setConfirming(false)}
                >
                    {(close) => (
                        <>
                            {error && <p role="alert" className="text-center text-sm font-medium text-late">{error}</p>}
                            <ConfirmButtons>
                                <button
                                    type="button"
                                    onClick={signOut}
                                    disabled={busy}
                                    data-busy={busy || undefined}
                                    aria-label={busy ? "Signing out" : undefined}
                                    className="press relative h-13 lg:flex-1 rounded-full bg-ink text-white text-[16px] font-semibold cursor-pointer disabled:cursor-default"
                                >
                                    <span className="tap-label">Sign out</span>
                                    <span className="tap-dots">
                                        <Dots />
                                    </span>
                                </button>
                                <button type="button" onClick={close} disabled={busy} className="press h-13 lg:flex-1 rounded-full bg-mist text-[16px] font-semibold cursor-pointer disabled:cursor-default">
                                    Stay
                                </button>
                            </ConfirmButtons>
                        </>
                    )}
                </Sheet>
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
