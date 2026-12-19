"use client";
import { startTransition, useEffect, useState } from "react";

const FIRST = 10;
const STEP = 8;

/**
 * How many rows of a long list to render: a screenful straight away, then a few more per frame until all are in.
 * Building a hundred rows in one go freezes a phone.
 */
export function useGradual(total: number) {
    const [shown, setShown] = useState(FIRST);
    useEffect(() => {
        // a filter made the list shorter: start from there when it grows again
        const next = shown < total ? shown + STEP : Math.max(FIRST, total);
        if (next === shown) return;
        const frame = requestAnimationFrame(() => startTransition(() => setShown(next)));
        return () => cancelAnimationFrame(frame);
    }, [shown, total]);
    return Math.min(shown, total);
}
