"use client";
import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useBusiness } from "@/lib/business";
import Splash, { OPENING_KEY } from "./Splash";

/**
 * Backup for src/proxy.ts on owner screens. Shows only the pulsing logo until the
 * check finishes; signed out → "/" (Get started), no business yet → /setup.
 */
export default function AuthGate({ children }: { children: React.ReactNode }) {
    const router = useRouter();
    const pathname = usePathname();
    const { user, business, loading, leaving } = useBusiness();

    useEffect(() => {
        if (loading) return;
        if (!user) router.replace(`/?next=${encodeURIComponent(pathname)}`);
        else if (!business) router.replace("/setup");
    }, [loading, user, business, router, pathname]);

    if (loading || !user || !business) return <Splash />;
    return (
        <>
            <Opened>{children}</Opened>
            {leaving === "covered" && <Splash cover message="Signing you out…" />}
        </>
    );
}

/** The app has opened: forget the "Opening your dashboard…" hint set at sign-in. */
function Opened({ children }: { children: React.ReactNode }) {
    useEffect(() => {
        sessionStorage.removeItem(OPENING_KEY);
    }, []);
    return <>{children}</>;
}
