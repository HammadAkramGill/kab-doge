"use client";
import { useEffect, useState } from "react";

type Layer = { k: string; node: React.ReactNode };

/**
 * Cross-fades when `k` changes (300 ms): the old content fades out where it was while the new one fades in.
 * `k` must say everything the content shows. Only ever two layers, and each fades from how visible it is now,
 * so changing again halfway (or back) never piles up.
 */
export default function Fade({ k, as: Box = "span", className = "", align = "left", children }: { k: string; as?: "div" | "span"; className?: string; align?: "left" | "right"; children: React.ReactNode }) {
    const [now, setNow] = useState<Layer>({ k, node: children });
    const [old, setOld] = useState<Layer | null>(null);
    if (now.k !== k) {
        setOld(now);
        setNow({ k, node: children });
    }

    useEffect(() => {
        if (!old) return;
        const t = setTimeout(() => setOld(null), 320);
        return () => clearTimeout(t);
    }, [old, k]);

    const layers = old && old.k !== k ? [old, { k, node: children }] : [{ k, node: children }];
    return (
        <Box className={`relative block ${className}`}>
            {layers.map((l) => {
                const out = l.k !== k;
                return (
                    <Box key={l.k} aria-hidden={out || undefined} data-out={out || undefined} data-new={(!out && !!old) || undefined} className={`fade-layer block ${out ? `absolute top-0 pointer-events-none ${align === "right" ? "right-0" : "left-0 w-full"}` : ""}`}>
                        {l.node}
                    </Box>
                );
            })}
        </Box>
    );
}
