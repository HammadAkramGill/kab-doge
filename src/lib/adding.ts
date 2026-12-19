"use client";
import { useEffect, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";

/** Forms open right now that add or edit something (sheets and inline forms; whole pages go by their address). */
let open = 0;
const listeners = new Set<() => void>();

function change(by: number) {
    open += by;
    listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
    listeners.add(l);
    return () => {
        listeners.delete(l);
    };
}

/** Call in a form that adds or edits: the "+" button steps aside while it's there. */
export function useAdding(on = true) {
    useEffect(() => {
        if (!on) return;
        change(1);
        return () => change(-1);
    }, [on]);
}

const PAGES = ["/customers/new", "/customers/import"];

/** Is the person already adding something? Then the tab bar and sidebar hide their add button. */
export function useIsAdding() {
    const path = usePathname();
    const form = useSyncExternalStore(
        subscribe,
        () => open > 0,
        () => false,
    );
    return form || PAGES.some((p) => path.startsWith(p));
}
