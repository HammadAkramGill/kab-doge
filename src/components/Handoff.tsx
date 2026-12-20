"use client";
import { useEffect, useState } from "react";

/** True once the grey shapes have finished fading out (straight away when the data was already there). */
export function useHandedOff(ready: boolean) {
    const [gone, setGone] = useState(ready);
    if (!ready && gone) setGone(false);
    useEffect(() => {
        if (!ready || gone) return;
        const t = setTimeout(() => setGone(true), 320);
        return () => clearTimeout(t);
    }, [ready, gone]);
    return gone;
}

/**
 * Grey shapes until the real thing is there, then one cross-fades into the other. With `stagger` the content brings
 * its own entrance (rows with .in), so only the shapes fade.
 */
export default function Handoff({
    ready,
    skeleton,
    stagger = false,
    as: Box = "div",
    className = "",
    children,
}: {
    ready: boolean;
    skeleton: React.ReactNode;
    stagger?: boolean;
    as?: "div" | "span";
    className?: string;
    children: React.ReactNode;
}) {
    const gone = useHandedOff(ready);
    return (
        <Box className={`relative block ${className}`}>
            {!gone && (
                <Box aria-hidden={ready || undefined} role={ready ? undefined : "status"} aria-label={ready ? undefined : "Loading"} className={`block ${ready ? "shapes-out absolute inset-x-0 top-0 pointer-events-none" : ""}`}>
                    {skeleton}
                </Box>
            )}
            {ready && <Box className={`block ${gone || stagger ? "" : "reveal"}`}>{children}</Box>}
        </Box>
    );
}
