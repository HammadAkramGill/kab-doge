"use client";

/**
 * Android Chrome's install prompt: the browser fires beforeinstallprompt once, early, so it's caught
 * here (this module loads with the app) and kept for the "Install app" button in Settings.
 */
type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

let saved: InstallPrompt | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

if (typeof window !== "undefined") {
    window.addEventListener("beforeinstallprompt", (e) => {
        e.preventDefault();
        saved = e as InstallPrompt;
        emit();
    });
    window.addEventListener("appinstalled", () => {
        saved = null;
        emit();
    });
}

export function subscribeInstall(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
}
export const canInstall = () => !!saved;

/** Shows Chrome's install dialog; true if they installed. */
export async function promptInstall() {
    if (!saved) return false;
    const p = saved;
    saved = null;
    emit();
    await p.prompt();
    return (await p.userChoice).outcome === "accepted";
}

/** Already opened from the Home Screen. */
export function isStandalone() {
    if (typeof window === "undefined") return false;
    return window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

/** Safari on an iPhone or iPad (where Add to Home Screen is in the Share menu). */
export function isIosSafari() {
    if (typeof navigator === "undefined") return false;
    const ua = navigator.userAgent;
    const ios = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    return ios && /safari/i.test(ua) && !/crios|fxios|edgios|opios/i.test(ua);
}
