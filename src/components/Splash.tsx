"use client";
import { useSyncExternalStore } from "react";
import Logo from "./Logo";

/** Set just before the full page load after signing in, so the next page's loading screen keeps saying where it's going. */
export const OPENING_KEY = "kd_opening";

const noop = () => () => {};

/**
 * Full-screen loading state: the k? logo breathing softly. No spinner.
 * `message` adds a line under it; `cover` lays it over the current page (used while leaving the login page).
 */
export default function Splash({ message, cover = false }: { message?: string; cover?: boolean }) {
    // right after sign-in the app's own loading screen carries on with the same words
    // (read after hydration: the server has no sessionStorage)
    const opening = useSyncExternalStore(
        noop,
        () => !!sessionStorage.getItem(OPENING_KEY),
        () => false,
    );
    const line = message ?? (opening ? "Opening your dashboard…" : undefined);
    return (
        <div
            className={`${cover ? "fixed inset-0 z-[80] bg-white cover" : "min-h-dvh"} flex flex-col items-center justify-center gap-5`}
            role="status"
            aria-live="polite"
            aria-label={line ?? "Loading"}
        >
            <span className="pulse size-16 rounded-full bg-mist flex items-center justify-center">
                <Logo size={36} />
            </span>
            {line && <p className="text-[15px] font-semibold text-muted">{line}</p>}
        </div>
    );
}
