"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useBusiness } from "@/lib/business";

/** Sends a signed-in visitor straight to the app. Renders nothing. */
export default function RedirectIfSignedIn({ to = "/home" }: { to?: string }) {
    const router = useRouter();
    const { user, loading } = useBusiness();

    useEffect(() => {
        if (!loading && user) router.replace(to);
    }, [loading, user, router, to]);

    return null;
}
