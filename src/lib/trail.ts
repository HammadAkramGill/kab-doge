"use client";

/**
 * The pages opened in this tab, oldest first, so Back knows whether there's an app page to go back to
 * (history.length also counts other sites, and never goes down). Kept for the tab: some steps are full page loads.
 */
const KEY = "kd_trail";

function read(): string[] {
    try {
        const v = JSON.parse(sessionStorage.getItem(KEY) ?? "[]");
        return Array.isArray(v) ? v : [];
    } catch {
        return [];
    }
}

/** A page is on screen: a new one is added; the one before it means the person went back. */
export function visited(path: string) {
    const trail = read();
    if (trail.at(-1) === path) return;
    if (trail.at(-2) === path) trail.pop();
    else trail.push(path);
    try {
        sessionStorage.setItem(KEY, JSON.stringify(trail.slice(-30)));
    } catch {
        // private mode: Back goes to the page's parent instead
    }
}

/** Is the page before this one ours? The browser knows best where it can say (it only counts this site's pages). */
export function cameFromApp() {
    const nav = (window as { navigation?: { canGoBack?: boolean } }).navigation;
    return nav?.canGoBack ?? read().length > 1;
}
