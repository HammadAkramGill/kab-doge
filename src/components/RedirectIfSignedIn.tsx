"use client";
import { useEffect } from "react";

/**
 * Sends a signed-in visitor straight to the app. Only looks for the session cookie, so the landing page doesn't have
 * to load Supabase; the app checks it properly. With ?next= the app has just sent them here, so they stay.
 */
export default function RedirectIfSignedIn() {
    useEffect(() => {
        if (new URLSearchParams(window.location.search).has("next")) return;
        if (/(?:^|;\s*)sb-[^=;]+-auth-token(?:\.\d+)?=./.test(document.cookie)) window.location.replace("/home");
    }, []);
    return null;
}
