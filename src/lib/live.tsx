"use client";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { supabase } from "./supabase";
import { useBusiness } from "./business";
import { ACTIVITY_EVENT } from "./activity";

/** Fired after any bill is saved, so counts across the app catch up. */
export const BILLS_EVENT = "kd:bills";

type Live = {
    /** parents' claims waiting to be checked */
    claims: number;
    /** goes up whenever something changed, for pages that keep their own copy */
    version: number;
    refresh: () => void;
};

const LiveContext = createContext<Live>({ claims: 0, version: 0, refresh: () => {} });

/** App-wide counts for the sidebar, the tab bar and the bell. */
export function LiveProvider({ children }: { children: React.ReactNode }) {
    const { business } = useBusiness();
    const [claims, setClaims] = useState(0);
    const [version, setVersion] = useState(0);

    const load = useCallback(async () => {
        if (!business) return;
        const { count, error } = await supabase
            .from("bills")
            .select("id", { count: "exact", head: true })
            .eq("business_id", business.id)
            .eq("status", "pending")
            .not("claimed_at", "is", null)
            .is("claim_rejected_at", null);
        if (!error) setClaims(count ?? 0);
    }, [business]);

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- state is set after the fetch returns
        load();
        const onChange = () => load();
        window.addEventListener(BILLS_EVENT, onChange);
        window.addEventListener(ACTIVITY_EVENT, onChange);
        // back to the app after a while: parents may have sent payments meanwhile
        const onVisible = () => document.visibilityState === "visible" && load();
        document.addEventListener("visibilitychange", onVisible);
        return () => {
            window.removeEventListener(BILLS_EVENT, onChange);
            window.removeEventListener(ACTIVITY_EVENT, onChange);
            document.removeEventListener("visibilitychange", onVisible);
        };
    }, [load]);

    const refresh = useCallback(() => {
        load();
        setVersion((v) => v + 1);
    }, [load]);

    return <LiveContext.Provider value={{ claims, version, refresh }}>{children}</LiveContext.Provider>;
}

export function useLive() {
    return useContext(LiveContext);
}
