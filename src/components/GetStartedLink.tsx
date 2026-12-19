"use client";
import { Suspense } from "react";
import TapLink from "./TapLink";
import { useSearchParams } from "next/navigation";
import { safeNext } from "@/lib/next-path";

const className = "press h-14 lg:w-fit lg:px-8 rounded-full bg-ink text-white text-base font-semibold flex items-center justify-center";

function StartLink({ next }: { next: string | null }) {
    return (
        <TapLink href={next ? `/login?mode=signup&next=${encodeURIComponent(next)}` : "/login?mode=signup"} className={className}>
            Get started
        </TapLink>
    );
}

function WithParams() {
    return <StartLink next={safeNext(useSearchParams().get("next"))} />;
}

/** "Get started" → Create account (/login?mode=signup), carrying ?next= along when the proxy sent the visitor here. */
export default function GetStartedLink() {
    return (
        <Suspense fallback={<StartLink next={null} />}>
            <WithParams />
        </Suspense>
    );
}
