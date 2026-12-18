"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import Section from "./Section";
import { supabase } from "@/lib/supabase";

export default function AccountSection({ email }: { email: string | undefined }) {
    const router = useRouter();
    const [confirming, setConfirming] = useState(false);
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
                            {busy ? "…" : "Sign out"}
                        </button>
                    </div>
                </div>
            )}
        </Section>
    );
}
