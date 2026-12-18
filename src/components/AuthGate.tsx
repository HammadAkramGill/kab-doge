"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useBusiness } from "@/lib/business";
import Splash from "./Splash";

/** Owner screens only: needs a session and a business, otherwise sends to /login or /setup. */
export default function AuthGate({ children }: { children: React.ReactNode }) {
    const router = useRouter();
    const { user, business, loading } = useBusiness();

    useEffect(() => {
        if (loading) return;
        if (!user) router.replace("/login");
        else if (!business) router.replace("/setup");
    }, [loading, user, business, router]);

    if (loading || !user || !business) return <Splash />;
    return <>{children}</>;
}
