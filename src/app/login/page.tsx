"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Logo from "@/components/Logo";
import { supabase } from "@/lib/supabase";
import { useBusiness } from "@/lib/business";

type Mode = "signin" | "signup";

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

const bars = [78, 84, 81, 87, 90, 66];
const months = ["Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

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
        if (!loading && user) router.replace(business ? "/home" : "/setup");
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
            router.replace(next.business ? "/home" : "/setup");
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
            </div>

            {/* laptop: black panel with a peek at the Home hero */}
            <aside className="hidden lg:flex m-4 rounded-[30px] bg-ink text-white flex-col items-center justify-center p-12" aria-hidden>
                <div className="in w-full max-w-[380px] rounded-[30px] bg-[#161615] border border-white/10 p-6 shadow-[0_30px_60px_-30px_rgba(0,0,0,.8)]" style={{ animationDelay: "200ms" }}>
                    <div className="flex justify-between items-center">
                        <span className="h-8 px-3 rounded-full bg-white/10 text-[13px] font-semibold flex items-center">December 2026</span>
                        <span className="h-8 px-3 rounded-full bg-[#4ADE80] text-ink text-[13px] font-bold flex items-center tabular-nums">73% in</span>
                    </div>
                    <p className="mt-4 text-[48px] font-bold tracking-[-2.4px] leading-none tabular-nums">Rs 66,000</p>
                    <p className="mt-1.5 text-[15px] text-[#A3A3A0] tabular-nums">
                        collected of Rs 90,000 · <span className="text-[#4ADE80] font-semibold whitespace-nowrap">Rs 24,000 to go</span>
                    </p>
                    <div className="mt-5 h-[120px] flex gap-2">
                        {bars.map((v, i) => {
                            const now = i === bars.length - 1;
                            return (
                                <div key={months[i]} className="flex-1 flex flex-col items-center gap-1.5">
                                    <div className={`flex-1 w-full flex items-end ${now ? "rounded-[10px] border-[1.5px] border-dashed border-[#4A4A48]" : ""}`}>
                                        <div
                                            className={`grow-bar w-full rounded-[9px] ${now ? "bg-[#4ADE80]" : "bg-[#2E2E2C]"}`}
                                            style={{ height: `${(v / 90) * 100}%`, animationDelay: `${350 + i * 60}ms` }}
                                        />
                                    </div>
                                    <span className={`text-[11px] font-semibold ${now ? "text-white" : "text-[#8A8A86]"}`}>{months[i]}</span>
                                </div>
                            );
                        })}
                    </div>
                </div>
                <p className="in mt-10 max-w-[380px] text-center text-[22px] font-semibold leading-snug tracking-tight" style={{ animationDelay: "320ms" }}>
                    Who paid, who&apos;s due, who&apos;s late.
                    <span className="block text-[#8A8A86]">On one screen.</span>
                </p>
            </aside>
        </main>
    );
}
