"use client";
import { useEffect, useRef } from "react";
import Link from "next/link";
import { Dots } from "./Busy";

/** What's on a data-tap button: its label, swapped for the moving dots by lib/tap.ts the moment it's tapped. */
export function TapLabel({ children, className = "" }: { children: React.ReactNode; className?: string }) {
    return (
        <>
            <span className={`tap-label ${className}`}>{children}</span>
            <span className="tap-dots" aria-hidden>
                <Dots />
            </span>
        </>
    );
}

/** A button-like link that answers a tap at once and keeps moving until the next page is there. */
export default function TapLink({ href, className = "", children }: { href: string; className?: string; children: React.ReactNode }) {
    const ref = useRef<HTMLAnchorElement>(null);
    useEffect(() => {
        const el = ref.current;
        // left the page: coming back shows the label again
        return () => el?.removeAttribute("data-busy");
    }, []);
    return (
        // the tap script may have marked it before React got here
        <Link ref={ref} href={href} data-tap="" suppressHydrationWarning className={className}>
            <TapLabel className="flex items-center gap-2">{children}</TapLabel>
        </Link>
    );
}
