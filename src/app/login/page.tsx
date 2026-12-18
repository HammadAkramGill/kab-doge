"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Logo from "@/components/Logo";
import Link from "next/link";
import PreviewPanel from "@/components/PreviewPanel";
import { LegalLinks } from "@/components/LegalLinks";
import { supabase } from "@/lib/supabase";
import { useBusiness } from "@/lib/business";
import { safeNext } from "@/lib/next-path";

type Mode = "signin" | "signup";

/** Where to go once signed in: back to the page the proxy turned away (?next=), else Home. New owners set up first. */
function afterSignIn(hasBusiness: boolean) {
    if (!hasBusiness) return "/setup";
    return safeNext(new URLSearchParams(window.location.search).get("next")) ?? "/home";
}

function friendly(message: string, mode: Mode) {
    const m = message.toLowerCase();
    if (m.includes("invalid login")) return "That email and password don't match. Try again.";
    if (m.includes("already registered") || m.includes("already exists"))
        return "There's already an account with this email. Sign in instead.";
    if (m.includes("password") && m.includes("6")) return "Use at least 6 characters for your password.";
    if (m.includes("email") && (m.includes("invalid") || m.includes("valid")))
        return "That email doesn't look right.";
    if (m.includes("rate") || m.includes("too many")) return "Too many tries. Wait a minute and try again.";
    if (m.includes("fetch") || m.includes("network")) return "Can't reach the server. Check your internet.";
    return mode === "signin" ? "Couldn't sign you in. Try again." : "Couldn't create your account. Try again.";
}

export default function LoginPage() {
    const router = useRouter();
    const { user, business, loading, refresh } = useBusiness();
    const [mode, setMode] = useState<Mode>("signin");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);

    // Already signed in (or just signed in): send them on.
    useEffect(() => {
        if (!loading && user) router.replace(afterSignIn(!!business));
    }, [loading, user, business, router]);

    async function submit(e: React.FormEvent) {
        e.preventDefault();
        if (busy) return;
        setError("");
        if (!email.trim() || !password) {
            setError("Enter your email and a password.");
            return;
        }
        setBusy(true);
        try {
            const creds = { email: email.trim(), password };
            const { data, error } =
                mode === "signin"
                    ? await supabase.auth.signInWithPassword(creds)
                    : await supabase.auth.signUp(creds);
            if (error) {
                setError(friendly(error.message, mode));
                return;
            }
            if (!data.session) {
                setError("Check your inbox to confirm your email, then sign in.");
                return;
            }
            const next = await refresh();
            setPassword("");
            router.replace(afterSignIn(!!next.business));
        } catch (err) {
            setError(friendly(err instanceof Error ? err.message : "", mode));
        } finally {
            // the page stays mounted in the background after navigating, so always reset
            setBusy(false);
        }
    }

    const signin = mode === "signin";

    return (
        <main className="min-h-dvh lg:grid lg:grid-cols-2">
            <div className="min-h-dvh w-full max-w-md mx-auto flex flex-col px-5 pt-[calc(env(safe-area-inset-top)+16px)] pb-10 lg:justify-center lg:py-12">
                <span className="in size-13 rounded-full bg-mist flex items-center justify-center">
                    <Logo />
                </span>

                <h1 className="in mt-10 lg:mt-12 text-[40px] lg:text-[48px] leading-none font-bold tracking-[-2px]" style={{ animationDelay: "60ms" }}>
                    Kab Doge?
                </h1>
                <p className="in mt-3 text-[17px] text-muted" style={{ animationDelay: "100ms" }}>
                    Monthly fees, collected. No register.
                </p>

                <form onSubmit={submit} noValidate className="in mt-10 flex flex-col gap-3" style={{ animationDelay: "160ms" }}>
                    <label className="flex flex-col gap-1.5">
                        <span className="text-sm font-semibold">Email</span>
                        <input
                            type="email"
                            inputMode="email"
                            autoComplete="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="you@example.com"
                            className="h-14 rounded-[18px] bg-mist px-4 text-base outline-none ring-ink/80 focus:ring-2 placeholder:text-[#A3A3A0]"
                        />
                    </label>
                    <label className="flex flex-col gap-1.5">
                        <span className="text-sm font-semibold">Password</span>
                        <input
                            type="password"
                            autoComplete={signin ? "current-password" : "new-password"}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder={signin ? "Your password" : "At least 6 characters"}
                            className="h-14 rounded-[18px] bg-mist px-4 text-base outline-none ring-ink/80 focus:ring-2 placeholder:text-[#A3A3A0]"
                        />
                    </label>

                    {error && (
                        <p role="alert" className="text-sm font-medium text-late">
                            {error}
                        </p>
                    )}

                    <button
                        type="submit"
                        disabled={busy}
                        className="press mt-2 h-14 rounded-full bg-ink text-white text-base font-semibold cursor-pointer disabled:cursor-default"
                    >
                        {busy ? "…" : signin ? "Sign in" : "Create account"}
                    </button>
                    {!signin && (
                        <p className="text-center text-[13px] text-muted">
                            By creating an account you agree to the{" "}
                            <Link href="/terms" className="font-semibold text-ink underline underline-offset-[3px]">Terms</Link> and{" "}
                            <Link href="/privacy" className="font-semibold text-ink underline underline-offset-[3px]">Privacy Policy</Link>.
                        </p>
                    )}
                </form>

                <p className="in mt-5 text-center text-[15px] text-muted" style={{ animationDelay: "200ms" }}>
                    {signin ? "New here? " : "Have an account? "}
                    <button
                        type="button"
                        onClick={() => {
                            setMode(signin ? "signup" : "signin");
                            setError("");
                        }}
                        className="font-semibold text-ink underline underline-offset-[3px] cursor-pointer"
                    >
                        {signin ? "Create account" : "Sign in"}
                    </button>
                </p>
                <LegalLinks className="mt-auto lg:mt-10 pt-8 text-center" />
            </div>

            {/* laptop: black panel with a peek at the Home hero */}
            <PreviewPanel>
                <p className="in mt-10 max-w-[380px] text-center text-[22px] font-semibold leading-snug tracking-tight" style={{ animationDelay: "320ms" }}>
                    Who paid, who&apos;s due, who&apos;s late.
                    <span className="block text-[#8A8A86]">On one screen.</span>
                </p>
            </PreviewPanel>
        </main>
    );
}
