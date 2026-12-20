"use client";
import { useLayoutEffect, useState } from "react";
import { useBusiness } from "./business";
import { markSeen, wasSeen } from "./store";

/** Longest entrance: the last chart bar (a delay, then 800 ms). */
const ENTRANCE_MS = 1600;

/**
 * Pages play their entrance (.in, .grow-bar) once, the first time they have something to show. Put the result on the
 * page's <main> as data-still: pages stay mounted behind others, and showing one again would replay it.
 */
export function useEntrance(page: string, ready = true) {
    const id = useBusiness().business?.id;
    const [still, setStill] = useState(() => wasSeen(id, page));
    useLayoutEffect(() => {
        if (!ready || still) return;
        const done = () => {
            markSeen(id, page);
            setStill(true);
        };
        const t = setTimeout(done, ENTRANCE_MS);
        // left before it finished: it doesn't start over on the way back
        return () => {
            clearTimeout(t);
            done();
        };
    }, [id, page, ready, still]);
    return still || undefined;
}
