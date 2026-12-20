"use client";
import TryDemoLink from "@/components/TryDemoLink";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import BackButton from "@/components/BackButton";
import Logo from "@/components/Logo";
import Busy from "@/components/Busy";
import { TapLabel } from "@/components/TapLink";
import LoginPanel from "@/components/LoginPanel";
import TypeChips from "@/components/TypeChips";
import Splash, { OPENING_KEY } from "@/components/Splash";
import { LegalLinks } from "@/components/LegalLinks";
import { supabase } from "@/lib/supabase";
import { useBusiness } from "@/lib/business";
import { EASE, reducedMotion } from "@/lib/motion";
import { safeNext } from "@/lib/next-path";

export type Mode = "signin" | "signup" | "reset";

/** Where to go once signed in: back to the page the proxy turned away (?next=), else Home. New owners set up first. */
function afterSignIn(hasBusiness: boolean) {
    if (!hasBusiness) return "/setup";
    return safeNext(new URLSearchParams(window.location.search).get("next")) ?? "/home";
}

function friendly(message: string, mode: Mode) {
    const m = message.toLowerCase();
    if (typeof navigator !== "undefined" && !navigator.onLine) return "No internet – try again.";
    if (m.includes("invalid login") || m.includes("invalid credentials")) return "Wrong email or password.";
    if (m.includes("not confirmed")) return "Confirm your email first, then sign in.";
    if (m.includes("already registered") || m.includes("already exists")) return "There's already an account with this email. Sign in instead.";
    if (m.includes("password") && (m.includes("6") || m.includes("8") || m.includes("short") || m.includes("weak"))) return "Use at least 8 characters for your password.";
    if (m.includes("same") && m.includes("password")) return "Pick a password you haven't used before.";
    if (m.includes("email") && (m.includes("invalid") || m.includes("valid"))) return "That email doesn't look right.";
    if (m.includes("rate") || m.includes("too many") || m.includes("security purposes")) return "Too many tries. Wait a minute and try again.";
    if (m.includes("fetch") || m.includes("network") || m.includes("load failed")) return "No internet – try again.";
    if (mode === "reset") return "Couldn't change your password. Try again.";
    return mode === "signin" ? "Couldn't sign you in. Try again." : "Couldn't create your account. Try again.";
}

const OUT_MS = 180;

/**
 * What the form shows follows `mode`: it fades out, changes while nobody sees it, and the new fields come in while the
 * boxes given `box` grow or shrink to fit, so the buttons below glide. Changed back before it's out, it just returns.
 */
function useSwap(mode: Mode, onSwap: () => void) {
    const [shown, setShown] = useState(mode);
    /** the first time the page's own entrance plays instead */
    const [swapped, setSwapped] = useState(false);
    const boxes = useRef(new Map<string, HTMLElement>());
    const before = useRef(new Map<string, number>());
    const growing = useRef<Animation[]>([]);
    const swap = useRef(onSwap);
    useEffect(() => {
        swap.current = onSwap;
    });

    useEffect(() => {
        if (shown === mode) return;
        const t = setTimeout(() => {
            before.current = new Map([...boxes.current].map(([k, el]) => [k, el.getBoundingClientRect().height]));
            swap.current();
            setSwapped(true);
            setShown(mode);
        }, OUT_MS);
        return () => clearTimeout(t);
    }, [mode, shown]);

    useLayoutEffect(() => {
        if (!before.current.size) return;
        growing.current.forEach((a) => a.cancel());
        growing.current = [];
        for (const [k, el] of boxes.current) {
            const from = before.current.get(k) ?? 0;
            const to = el.getBoundingClientRect().height;
            if (Math.abs(to - from) > 0.5 && !reducedMotion())
                growing.current.push(el.animate([{ height: `${from}px`, overflow: "clip" }, { height: `${to}px`, overflow: "clip" }], { duration: 400, easing: EASE }));
        }
        before.current.clear();
    }, [shown]);

    const box = (k: string) => (el: HTMLElement | null) => {
        if (!el) return;
        boxes.current.set(k, el);
        return () => void boxes.current.delete(k);
    };
    /** class and delay of the nth thing to come in */
    const enter = (n: number) => ({ className: swapped ? "swap-in" : "in", style: { animationDelay: `${swapped ? Math.min(n, 4) * 40 : 70 + n * 60}ms` } });
    return { shown, out: shown !== mode || undefined, box, enter };
}

/** 0–4: length first, then a mix of letters, digits and symbols. */
function strength(pw: string) {
    if (pw.length < 8) return pw.length ? 1 : 0;
    let s = 2;
    if (pw.length >= 12) s++;
    if (/[a-z]/.test(pw) && /[A-Z]/.test(pw) && /\d|[^A-Za-z0-9]/.test(pw)) s++;
    return Math.min(4, s);
}
const STRENGTH = [
    { label: "", tone: "" },
    { label: "Too short", tone: "bg-late" },
    { label: "Okay", tone: "bg-due" },
    { label: "Good", tone: "bg-paid" },
    { label: "Strong", tone: "bg-paid" },
];

const COPY: Record<Mode, { title: string; line: string; button: string; busy: string }> = {
    signin: { title: "Welcome back", line: "Sign in to see who's paid this month.", button: "Sign in", busy: "Signing in" },
    signup: { title: "Start collecting in 2 minutes", line: "Free while in beta. No card needed.", button: "Create account", busy: "Creating account" },
    reset: { title: "Set a new password", line: "Pick a new password for your account.", button: "Save password", busy: "Saving" },
};

const input = "h-14 w-full rounded-[18px] bg-mist px-4 text-base outline-none ring-ink/80 focus:ring-2 placeholder:text-muted";

export default function LoginScreen({ initialMode }: { initialMode: Mode }) {
    const router = useRouter();
    const { user, business, loading, refresh } = useBusiness();
    const [mode, setModeState] = useState<Mode>(initialMode);
    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [error, setError] = useState("");
    const [note, setNote] = useState("");
    const [busy, setBusy] = useState(false);
    const [sendingReset, setSendingReset] = useState(false);
    // set once sign-in worked and the page is on its way out, so nothing else navigates or resets the form
    const [leaving, setLeaving] = useState(false);
    // what the last screen said goes with its fields
    const { shown, out, box, enter } = useSwap(mode, () => {
        setError("");
        setNote("");
    });

    // Opened while already signed in: send them on. Not while the form is signing in (it navigates itself),
    // and not while setting a new password (the reset link signs them in first).
    useEffect(() => {
        if (!loading && user && !busy && !leaving && mode !== "reset") router.replace(afterSignIn(!!business));
    }, [loading, user, business, router, busy, leaving, mode]);

    // On a slow connection the form can be filled in, and even sent, before this script is running:
    // keep what was typed, then send it (lib/tap.ts held it back).
    const form = useRef<HTMLFormElement>(null);
    const [sendNow, setSendNow] = useState(false);
    useEffect(() => {
        const f = form.current;
        if (!f) return;
        const typed = (sel: string) => f.querySelector<HTMLInputElement>(sel)?.value ?? "";
         
        setName((v) => v || typed("input[autocomplete=name]"));
        setEmail((v) => v || typed("input[type=email]"));
        setPassword((v) => v || typed("input[type=password]"));
        f.setAttribute("data-ready", "");
        f.querySelector("[type=submit]")?.removeAttribute("data-busy");
        if (window.__kdSubmit) {
            window.__kdSubmit = false;
            setSendNow(true);
        }
         
    }, []);
    useEffect(() => {
        if (sendNow) form.current?.requestSubmit();
    }, [sendNow]);

    /** Switch screens; the URL follows (/login or /login?mode=signup), keeping ?next=. */
    function setMode(next: Mode) {
        if (next === mode) return;
        setModeState(next);
        const url = new URL(window.location.href);
        if (next === "signin") url.searchParams.delete("mode");
        else url.searchParams.set("mode", next);
        window.history.replaceState(window.history.state, "", url);
    }

    /**
     * After signing in: a full page load, not a client-side navigation. The session cookie is already
     * written by then, and a fresh request is the one the proxy is sure to see it on, so it can't bounce
     * the owner back here (a client navigation could reuse a redirect cached while signed out).
     */
    function go(to: string) {
        setLeaving(true);
        sessionStorage.setItem(OPENING_KEY, "1");
        window.location.assign(to);
    }

    async function submit(e: React.FormEvent) {
        e.preventDefault();
        if (busy || leaving) return;
        setError("");
        setNote("");
        if (mode === "reset") {
            if (password.length < 8) return setError("Use at least 8 characters for your password.");
        } else {
            if (!email.trim() || !password) return setError("Enter your email and a password.");
            if (mode === "signup" && password.length < 8) return setError("Use at least 8 characters for your password.");
        }
        setBusy(true);
        try {
            if (mode === "reset") {
                const { error } = await supabase.auth.updateUser({ password });
                if (error) {
                    setError(friendly(error.message, mode));
                    setBusy(false);
                    return;
                }
            } else {
                const creds = { email: email.trim(), password };
                const { data, error } =
                    mode === "signin"
                        ? await supabase.auth.signInWithPassword(creds)
                        : await supabase.auth.signUp({ ...creds, options: name.trim() ? { data: { name: name.trim() } } : undefined });
                if (error) {
                    setError(friendly(error.message, mode));
                    setBusy(false);
                    return;
                }
                if (!data.session) {
                    setError("Check your inbox to confirm your email, then sign in.");
                    setBusy(false);
                    return;
                }
            }
            const next = await refresh();
            go(afterSignIn(!!next.business));
            return; // stay busy until the next page takes over
        } catch (err) {
            setError(friendly(err instanceof Error ? err.message : "", mode));
        }
        setBusy(false);
    }

    async function forgot() {
        if (sendingReset) return;
        setError("");
        setNote("");
        if (!email.trim()) return setError("Enter your email above, then tap Forgot password.");
        setSendingReset(true);
        try {
            const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/login?mode=reset` });
            if (error) setError(friendly(error.message, "signin"));
            else setNote("Check your inbox: we sent a link to set a new password.");
        } catch (err) {
            setError(friendly(err instanceof Error ? err.message : "", "signin"));
        } finally {
            setSendingReset(false);
        }
    }

    const copy = COPY[shown];
    const score = strength(password);

    return (
        <main className="signin min-h-dvh lg:grid lg:grid-cols-2">
            {/* signed in: a calm white screen until the next page has loaded, so it never looks frozen */}
            {leaving && <Splash cover message="Opening your dashboard…" />}

            <div className="min-h-dvh w-full max-w-md mx-auto flex flex-col px-5 pt-[calc(env(safe-area-inset-top)+16px)] pb-10 lg:justify-center lg:py-12">
                <div className="in flex items-center justify-between gap-2 sm:gap-3">
                    <div className="flex items-center gap-2 sm:gap-3">
                        <BackButton parent="/" />
                        <Link href="/" aria-label="Kab Doge? home" className="size-13 max-sm:size-11 shrink-0 rounded-full bg-mist flex items-center justify-center">
                            <Logo />
                        </Link>
                    </div>
                    {mode !== "reset" && <ModeToggle mode={mode} onChange={setMode} />}
                </div>

                <div ref={box("head")} className="mt-10 lg:mt-12">
                    <div key={shown} data-out={out} className="swap">
                        <div {...enter(0)}>
                            <h1 className="text-[36px] lg:text-[44px] leading-[1.05] font-bold tracking-[-1.8px] text-balance">{copy.title}</h1>
                        </div>
                        <div {...enter(1)}>
                            <p className="pt-3 text-[17px] text-muted">{copy.line}</p>
                            {shown === "signup" && <TypeChips small className="pt-4" />}
                        </div>
                    </div>
                </div>

                <form ref={form} data-wait="" suppressHydrationWarning onSubmit={submit} noValidate className="mt-9 flex flex-col gap-3">
                    {/* room for the focus ring while it's clipped */}
                    <div ref={box("fields")} className="-m-1 p-1">
                    <div key={shown} data-out={out} className="swap flex flex-col gap-3">
                        {shown === "signup" && (
                            <div {...enter(2)}>
                            <label className="flex flex-col gap-1.5">
                                <span className="text-sm font-semibold">
                                    Your name <span className="font-normal text-muted">· optional</span>
                                </span>
                                <input type="text" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ali Raza" className={input} />
                            </label>
                            </div>
                        )}
                        {shown !== "reset" && (
                            <div {...enter(shown === "signup" ? 3 : 2)}>
                            <label className="flex flex-col gap-1.5">
                                <span className="text-sm font-semibold">Email</span>
                                <input type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" className={input} />
                            </label>
                            </div>
                        )}
                        <div {...enter(shown === "signup" ? 4 : 3)}>
                        <div className="flex flex-col gap-1.5">
                            <div className="flex items-baseline justify-between gap-3">
                                <label htmlFor="password" className="text-sm font-semibold">
                                    {shown === "reset" ? "New password" : "Password"}
                                </label>
                                {shown === "signin" && (
                                    <button type="button" onClick={forgot} disabled={sendingReset} className="text-[13px] font-semibold text-muted underline underline-offset-[3px] cursor-pointer disabled:cursor-default">
                                        {sendingReset ? <Busy>Sending</Busy> : "Forgot password?"}
                                    </button>
                                )}
                            </div>
                            <input
                                id="password"
                                type="password"
                                autoComplete={shown === "signin" ? "current-password" : "new-password"}
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                placeholder={shown === "signin" ? "Your password" : "At least 8 characters"}
                                aria-describedby={shown === "signin" ? undefined : "pw-help"}
                                className={input}
                            />
                            {shown !== "signin" && (
                                <div id="pw-help" className="flex items-center gap-3 pt-1">
                                    <span className="flex-1 grid grid-cols-4 gap-1" aria-hidden>
                                        {[1, 2, 3, 4].map((i) => (
                                            <span key={i} className={`h-1.5 rounded-full transition-colors duration-200 ${i <= score ? STRENGTH[score].tone : "bg-mist"}`} />
                                        ))}
                                    </span>
                                    <span className="w-[150px] text-right text-[12px] font-semibold text-muted">{password ? STRENGTH[score].label : "At least 8 characters"}</span>
                                </div>
                            )}
                        </div>
                        </div>

                    {error && (
                        <p role="alert" className="text-sm font-medium text-late">
                            {error}
                        </p>
                    )}
                    {note && (
                        <p role="status" className="text-sm font-medium text-paid">
                            {note}
                        </p>
                    )}
                    </div>
                    </div>

                    <button
                        type="submit"
                        data-tap=""
                        suppressHydrationWarning
                        disabled={busy || leaving}
                        className="in side-add press mt-2 h-14 rounded-full bg-ink text-white text-base font-semibold cursor-pointer disabled:cursor-default"
                        style={{ animationDelay: "350ms" }}
                    >
                        <span key={shown} data-out={out} className="swap block">
                        <span className={`block ${enter(0).className === "in" ? "" : "swap-in"}`}>
                        {busy || leaving ? <Busy>{copy.busy}</Busy> : <TapLabel>{copy.button}</TapLabel>}
                        </span>
                        </span>
                    </button>
                    <div ref={box("terms")} className="-mt-3">
                    {shown === "signup" && (
                        <div data-out={out} className="swap">
                        <div {...enter(4)}>
                        <p className="pt-3 text-center text-[13px] text-muted">
                            By creating an account you agree to the{" "}
                            <Link href="/terms" className="font-semibold text-ink underline underline-offset-[3px]">
                                Terms
                            </Link>{" "}
                            and{" "}
                            <Link href="/privacy" className="font-semibold text-ink underline underline-offset-[3px]">
                                Privacy Policy
                            </Link>
                            .
                        </p>
                        </div>
                        </div>
                    )}
                    </div>
                </form>

                {mode !== "reset" && (
                    <div key={shown} data-out={out} className="swap mt-5">
                    <div {...enter(4)}>
                    <p className="text-center text-[15px] text-muted">
                        {shown === "signin" ? "New here? " : "Have an account? "}
                        <button type="button" onClick={() => setMode(shown === "signin" ? "signup" : "signin")} className="font-semibold text-ink underline underline-offset-[3px] cursor-pointer">
                            {shown === "signin" ? "Create account" : "Sign in"}
                        </button>
                    </p>
                    </div>
                    </div>
                )}
                {mode !== "reset" && <TryDemoLink className="in well mt-4" />}
                <LegalLinks className="mt-auto lg:mt-10 pt-8 text-center" />
            </div>

            <LoginPanel mode={mode === "signup" ? "signup" : "signin"} />
        </main>
    );
}

/** "Sign in | Create account" with a black indicator that slides between them. */
function ModeToggle({ mode, onChange }: { mode: "signin" | "signup"; onChange: (m: Mode) => void }) {
    const signup = mode === "signup";
    return (
        <div role="tablist" aria-label="Sign in or create an account" className="relative shrink-0 grid grid-cols-2 h-11 p-1 rounded-full bg-mist text-[13px] min-[24rem]:text-[14px] font-semibold">
            <span
                aria-hidden
                className={`absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-full mode-pill bg-ink ${signup ? "translate-x-full" : ""}`}
            />
            {(["signin", "signup"] as const).map((m) => (
                <button
                    key={m}
                    type="button"
                    role="tab"
                    aria-selected={mode === m}
                    onClick={() => onChange(m)}
                    className={`relative z-10 px-1.5 min-[24rem]:px-2.5 sm:px-3.5 rounded-full whitespace-nowrap transition-colors duration-200 cursor-pointer ${mode === m ? "text-white" : "text-ink/70"}`}
                >
                    {m === "signin" ? "Sign in" : "Create account"}
                </button>
            ))}
        </div>
    );
}
