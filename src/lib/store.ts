"use client";
/**
 * What the owner's pages loaded last, kept while the app is open: going back to a page shows it at once and
 * refreshes it quietly. In memory only, and only ever for one business: keepOnlyFor() empties it when the
 * account or demo changes, and every key starts with the business's id.
 */
const data = new Map<string, unknown>();
const seen = new Set<string>();
const listeners = new Set<() => void>();
let owner: string | null = null;

export function keepOnlyFor(businessId: string | null) {
    if (businessId === owner) return;
    owner = businessId;
    data.clear();
    seen.clear();
}

export const keyFor = (businessId: string | undefined, name: string) => `${businessId ?? ""}:${name}`;

export const hasStored = (key: string) => data.has(key);
export const storedAt = (key: string) => data.get(key);

export function readStored<T>(businessId: string, name: string) {
    return data.get(keyFor(businessId, name)) as T | undefined;
}

export function putStored(businessId: string, name: string, value: unknown) {
    // an answer that arrives after signing out or switching demos belongs to nobody here
    if (businessId !== owner) return;
    data.set(keyFor(businessId, name), value);
    listeners.forEach((l) => l());
}

export function subscribe(l: () => void) {
    listeners.add(l);
    return () => void listeners.delete(l);
}

/** Has this page already played its entrance? */
export const wasSeen = (businessId: string | undefined, page: string) => seen.has(keyFor(businessId, page));
export const markSeen = (businessId: string | undefined, page: string) => void seen.add(keyFor(businessId, page));
