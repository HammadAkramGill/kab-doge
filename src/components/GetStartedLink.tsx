"use client";
import { useEffect, useState } from "react";
import TapLink from "./TapLink";
import { safeNext } from "@/lib/next-path";

/**
 * "Get started" → Create account (/login?mode=signup), carrying ?next= along when the proxy sent the visitor here.
 * It reads the address after it's on screen rather than through useSearchParams, which would swap the button for a
 * new one when the scripts arrive and lose the dots of a tap that's already under way.
 */
export default function GetStartedLink() {
    const [next, setNext] = useState<string | null>(null);
    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- the address is only known in the browser
        setNext(safeNext(new URLSearchParams(window.location.search).get("next")));
    }, []);
    return (
        <TapLink
            href={next ? `/login?mode=signup&next=${encodeURIComponent(next)}` : "/login?mode=signup"}
            className="press h-14 lg:w-fit lg:px-8 rounded-full bg-ink text-white text-base font-semibold flex items-center justify-center"
        >
            Get started
        </TapLink>
    );
}
