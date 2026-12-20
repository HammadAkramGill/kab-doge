"use client";
import { useCallback, useEffect, useRef, useState } from "react";

/** How long a sheet takes to slide away; it opens in 340 ms (see sheetPace). */
export const SHEET_MS = 260;

/** Transition classes for a sheet and its backdrop: calm in, a little quicker out. */
export const sheetPace = (visible: boolean) => `${visible ? "duration-340" : "duration-260"} ease-ios`;

/**
 * What every sheet does: slides in, slides away before onClose, closes on Escape, stops the page behind from
 * scrolling, and follows a finger dragging the handle. The drag moves the element directly, without rendering
 * the sheet's content again on every move. While `locked` (something is being saved) it stays open.
 */
export function useSheetMotion(onClose: () => void, locked = false) {
    const box = useRef<HTMLDivElement>(null);
    const [shown, setShown] = useState(false);
    const [closing, setClosing] = useState(false);
    const onCloseRef = useRef(onClose);
    const lockedRef = useRef(locked);
    useEffect(() => {
        onCloseRef.current = onClose;
        lockedRef.current = locked;
    });

    useEffect(() => {
        const raf = requestAnimationFrame(() => setShown(true));
        return () => cancelAnimationFrame(raf);
    }, []);

    const close = useCallback(() => {
        if (!lockedRef.current) setClosing(true);
    }, []);

    useEffect(() => {
        if (!closing) return;
        const t = setTimeout(() => onCloseRef.current(), SHEET_MS + 20);
        return () => clearTimeout(t);
    }, [closing]);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
        window.addEventListener("keydown", onKey);
        const prev = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        return () => {
            window.removeEventListener("keydown", onKey);
            document.body.style.overflow = prev;
        };
    }, [close]);

    const drag = useRef<{ from: number; by: number } | null>(null);
    function move(by: number | null) {
        const el = box.current;
        if (!el) return;
        el.style.transition = by === null ? "" : "none";
        el.style.transform = by === null ? "" : `translateY(${by}px)`;
    }
    function release() {
        if (!drag.current) return;
        const far = drag.current.by > 110;
        drag.current = null;
        move(null);
        if (far) close();
    }
    const handle = {
        onPointerDown(e: React.PointerEvent) {
            drag.current = { from: e.clientY, by: 0 };
            (e.target as HTMLElement).setPointerCapture(e.pointerId);
            move(0);
        },
        onPointerMove(e: React.PointerEvent) {
            if (!drag.current) return;
            drag.current.by = Math.max(0, e.clientY - drag.current.from);
            move(drag.current.by);
        },
        onPointerUp: release,
        onPointerCancel: release,
    };

    return { box, visible: shown && !closing, close, handle };
}
