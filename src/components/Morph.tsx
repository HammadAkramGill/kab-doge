"use client";
import { useLayoutEffect, useRef } from "react";

/**
 * One of two things sharing the same spot: give both `[grid-area:1/1]` in a grid, or place one absolutely.
 * Showing and hiding only touches transform and opacity (see .morph in globals.css), so nothing around it moves
 * and the page isn't laid out again on every frame. Hidden = can't be tapped or reached with Tab.
 * Once shown, focus goes to the element marked data-first (after the animation: focusing lays the page out again).
 */
export default function Morph({ on, className = "", children, ...rest }: { on: boolean } & React.ComponentProps<"div">) {
    const box = useRef<HTMLDivElement>(null);
    const was = useRef(on);

    useLayoutEffect(() => {
        const el = box.current;
        if (!el || was.current === on) return;
        was.current = on;
        // its own layer only while it moves
        el.style.willChange = "transform, opacity";
        const t = setTimeout(() => {
            el.style.willChange = "";
            // unless the person has already moved on to something else
            const at = document.activeElement;
            if (on && (!at || at === document.body || at.closest("[inert]"))) el.querySelector<HTMLElement>("[data-first]")?.focus({ preventScroll: true });
        }, 320);
        return () => {
            clearTimeout(t);
            el.style.willChange = "";
        };
    }, [on]);

    return (
        <div ref={box} data-on={on || undefined} inert={!on} className={`morph ${className}`} {...rest}>
            {children}
        </div>
    );
}
