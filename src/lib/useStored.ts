"use client";
import { useCallback, useSyncExternalStore } from "react";
import { useBusiness } from "./business";
import { hasStored, keyFor, putStored, readStored, storedAt, subscribe } from "./store";

/** useState whose value is shared by every page and outlives them. `initial` must be a constant (it's compared by identity). */
export function useStored<T>(name: string, initial: T) {
    const businessId = useBusiness().business?.id;
    const key = keyFor(businessId, name);
    const value = useSyncExternalStore(
        subscribe,
        () => (hasStored(key) ? (storedAt(key) as T) : initial),
        () => initial,
    );
    const set = useCallback(
        (next: T | ((prev: T) => T)) => {
            if (!businessId) return;
            const prev = readStored<T>(businessId, name);
            putStored(businessId, name, typeof next === "function" ? (next as (p: T) => T)(prev === undefined ? initial : prev) : next);
        },
        [businessId, name, initial],
    );
    return [value, set] as const;
}
