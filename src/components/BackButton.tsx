"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { cameFromApp } from "@/lib/trail";

/**
 * "<" at the top left of pages that aren't a main tab: the installed app has no browser back button.
 * Goes back when the page before was ours, else to `parent`. A link, so it works before the scripts are in.
 */
export default function BackButton({ parent, className = "" }: { parent: string; className?: string }) {
    const router = useRouter();

    function back(e: React.MouseEvent) {
        if (e.metaKey || e.ctrlKey || e.shiftKey || !cameFromApp()) return;
        e.preventDefault();
        const here = window.location.href;
        router.back();
        // nothing to go back to after all: never leave the person stuck
        setTimeout(() => window.location.href === here && router.push(parent), 1000);
    }

    return (
        <span className={`back-in block shrink-0 ${className}`}>
            <Link href={parent} aria-label="Back" onClick={back} className="back size-10 rounded-full bg-mist text-ink flex items-center justify-center">
                <ChevronLeft size={21} strokeWidth={2} aria-hidden />
            </Link>
        </span>
    );
}
