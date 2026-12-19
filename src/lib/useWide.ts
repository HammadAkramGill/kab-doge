"use client";
import { useSyncExternalStore } from "react";

const QUERY = "(min-width: 1024px)";

function subscribe(onChange: () => void) {
    const m = window.matchMedia(QUERY);
    m.addEventListener("change", onChange);
    return () => m.removeEventListener("change", onChange);
}

/** Laptop layout (Tailwind's lg and up)? For long lists, so only the phone's rows or the laptop's table is built, not both. */
export function useWide() {
    return useSyncExternalStore(
        subscribe,
        () => window.matchMedia(QUERY).matches,
        () => false,
    );
}
