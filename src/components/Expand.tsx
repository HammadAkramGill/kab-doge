"use client";
import { useEffect, useRef } from "react";

/**
 * Opens and closes its content in place: the height grows from nothing while it fades in, and what's below slides
 * along (see .expand in globals.css). The content stays mounted, but can't be reached while closed.
 * Put outer spacing inside as padding, so it grows with the rest.
 */
export default function Expand({ open, children }: { open: boolean; children: React.ReactNode }) {
    const box = useRef<HTMLDivElement>(null);
    const wasOpen = useRef(open);

    useEffect(() => {
        if (wasOpen.current === open) return;
        wasOpen.current = open;
        if (!open) return;
        box.current?.querySelector<HTMLElement>("[data-first]")?.focus({ preventScroll: true });
        // fully open: bring it into view if its end is under the tab bar or off the screen
        const t = setTimeout(() => {
            const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
            box.current?.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" });
        }, 310);
        return () => clearTimeout(t);
    }, [open]);

    return (
        <div ref={box} className="expand" data-open={open || undefined} inert={!open}>
            <div>
                <div className="expand-body">{children}</div>
            </div>
        </div>
    );
}
