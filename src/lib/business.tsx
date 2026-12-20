"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "./supabase";
import { setDemoLinks } from "./reminder";
import { isNetworkError } from "./image-upload";
import { keepOnlyFor } from "./store";
// catches Android's install prompt early, for "Install app" in Settings
import "./install";
import type { BusinessSettings } from "./business-types";

export type Business = {
    id: string;
    owner_id: string;
    name: string;
    type: string | null;
    whatsapp: string | null;
    language: string;
    due_day: number;
    /** WhatsApp reminder template with {name} {amount} {month} {link} {business}; null = the default */
    reminder_text: string | null;
    /** show the payment QR on the public bill page */
    show_qr: boolean | null;
    /** per-type options: milk unit and rate, van vacations, collectors, grace days */
    settings?: BusinessSettings | null;
    /** a demo made from /demo for someone trying the app (removed after 24 hours) */
    is_demo?: boolean | null;
    demo_created_at?: string | null;
    created_at: string;
};

type BusinessState = {
    user: User | null;
    business: Business | null;
    loading: boolean;
    /** Reloads the session and business. Resolves with both, so callers can route on the result. */
    refresh: () => Promise<{ user: User | null; business: Business | null }>;
    /** Signing out: what's on screen stays as it is, under a full-screen message, until the next page loads. */
    leaving: "quiet" | "covered" | null;
    setLeaving: (leaving: "quiet" | "covered" | null) => void;
};

const BusinessContext = createContext<BusinessState | null>(null);

async function fetchBusiness(userId: string): Promise<Business | null> {
    for (let wait = 1000; ; wait = Math.min(wait * 2, 5000)) {
        const { data, error } = await supabase.from("businesses").select("*").eq("owner_id", userId).limit(1).maybeSingle();
        // a dropped connection isn't "no business yet" (that would send an owner to setup): ask again
        if (!error || !isNetworkError(error)) return (data as Business | null) ?? null;
        await new Promise((r) => setTimeout(r, wait));
    }
}

export function BusinessProvider({ children }: { children: React.ReactNode }) {
    const [user, setUser] = useState<User | null>(null);
    const [business, setBusiness] = useState<Business | null>(null);
    const [loading, setLoading] = useState(true);
    const [leaving, showLeaving] = useState<BusinessState["leaving"]>(null);
    const frozen = useRef(false);
    const setLeaving = useCallback((v: BusinessState["leaving"]) => {
        frozen.current = !!v;
        showLeaving(v);
    }, []);

    const load = useCallback(async (u: User | null) => {
        const b = u ? await fetchBusiness(u.id) : null;
        // another account or a new demo: nothing the last one loaded may show
        keepOnlyFor(b?.id ?? null);
        setDemoLinks(!!b?.is_demo);
        setUser(u);
        setBusiness(b);
        setLoading(false);
        return { user: u, business: b };
    }, []);

    const refresh = useCallback(async () => {
        const { data } = await supabase.auth.getSession();
        return load(data.session?.user ?? null);
    }, [load]);

    useEffect(() => {
        // Fires INITIAL_SESSION on subscribe, then SIGNED_IN / SIGNED_OUT / TOKEN_REFRESHED.
        const { data } = supabase.auth.onAuthStateChange((event, session) => {
            if (event === "TOKEN_REFRESHED" || event === "USER_UPDATED") {
                setUser(session?.user ?? null);
                return;
            }
            // the session ending is expected then: don't empty the page behind the message
            if (frozen.current) return;
            // Supabase warns against awaiting its own calls inside this callback, so defer.
            setTimeout(() => load(session?.user ?? null), 0);
        });
        return () => data.subscription.unsubscribe();
    }, [load]);

    const value = useMemo(() => ({ user, business, loading, refresh, leaving, setLeaving }), [user, business, loading, refresh, leaving, setLeaving]);

    return (
        <BusinessContext.Provider value={value}>
            {children}
        </BusinessContext.Provider>
    );
}

export function useBusiness() {
    const ctx = useContext(BusinessContext);
    if (!ctx) throw new Error("useBusiness must be used inside <BusinessProvider>");
    return ctx;
}
