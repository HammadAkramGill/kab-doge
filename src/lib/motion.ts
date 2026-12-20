"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

export const EASE = "cubic-bezier(.32,.72,0,1)";

export const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Counts from whatever is on screen to the new value, so a change in the middle of a count carries on from there. */
export function useCount(value: number, ms = 600) {
    const [shown, setShown] = useState(value);
    const at = useRef(value);
    useEffect(() => {
        const from = at.current;
        if (from === value) return;
        const start = performance.now();
        const quick = reducedMotion();
        let frame = requestAnimationFrame(function tick(now) {
            const t = quick ? 1 : Math.min(1, Math.max(0, (now - start) / ms));
            // ends as softly as --ease-ios
            at.current = t === 1 ? value : Math.round(from + (value - from) * (1 - (1 - t) ** 4));
            setShown(at.current);
            if (t < 1) frame = requestAnimationFrame(tick);
        });
        return () => cancelAnimationFrame(frame);
    }, [value, ms]);
    return shown;
}

/**
 * For a bar standing on its bottom edge: its height is set at once, and it stretches there from the height it had on
 * screen (scaleY only). Changed again halfway, it starts from where it is.
 */
export function useStretch<T extends HTMLElement>(height: string, ms = 500) {
    const box = useRef<T>(null);
    const last = useRef<{ height: string; px: number } | null>(null);
    const moving = useRef<Animation | null>(null);
    useLayoutEffect(() => {
        const el = box.current;
        if (!el) return;
        const px = el.offsetHeight;
        const was = last.current;
        last.current = { height, px };
        if (!was || was.height === height || !px || reducedMotion()) return;
        // how tall it looked just now: the old height times the stretch still running
        const running = moving.current?.playState === "running" ? new DOMMatrix(getComputedStyle(el).transform).d : 1;
        moving.current?.cancel();
        moving.current = el.animate([{ transform: `scaleY(${(was.px * running) / px})` }, { transform: "scaleY(1)" }], { duration: ms, easing: EASE });
    }, [height, ms]);
    return box;
}

/** Fades new content in when `key` changes (another month), not when the page opens. */
export function useFadeOn<T extends HTMLElement>(key: string) {
    const box = useRef<T>(null);
    const was = useRef(key);
    const fading = useRef<Animation | null>(null);
    useLayoutEffect(() => {
        if (was.current === key) return;
        was.current = key;
        if (!box.current || reducedMotion()) return;
        fading.current?.cancel();
        fading.current = box.current.animate([{ opacity: 0, transform: "translateY(6px)" }, { opacity: 1, transform: "none" }], { duration: 300, easing: EASE });
    }, [key]);
    return box;
}
