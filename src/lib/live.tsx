"use client";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Toast from "@/components/Toast";
import { supabase } from "./supabase";
import { useBusiness } from "./business";
import { useToast } from "./useToast";
import { ACTIVITY_EVENT, type Activity } from "./activity";
import { cleanupOldProofs } from "./cleanup";

/** Fired after any bill is saved, so counts across the app catch up. */
export const BILLS_EVENT = "kd:bills";

type Live = {
    /** parents' claims waiting to be checked */
    claims: number;
    /** activity rows not read yet: the bell's number */
    unread: number;
    /** the newest activity, newest first (6) */
    latest: Activity[] | null;
    /** goes up when a parent's claim arrives, for pages that keep their own copy of the bills */
    version: number;
    refresh: () => void;
    markRead: (a: Activity) => void;
    markAllRead: () => void;
    /** rows marked read in this visit, so lists loaded earlier can show them read too */
    readNow: (a: Activity) => boolean;
};

const LiveContext = createContext<Live>({
    claims: 0,
    unread: 0,
    latest: null,
    version: 0,
    refresh: () => {},
    markRead: () => {},
    markAllRead: () => {},
    readNow: () => false,
});

/** App-wide counts for the sidebar, tab bar and bell, and live updates when a parent sends a payment. */
export function LiveProvider({ children }: { children: React.ReactNode }) {
    const { business } = useBusiness();
    const router = useRouter();
    const [claims, setClaims] = useState(0);
    const [unread, setUnread] = useState(0);
    const [latest, setLatest] = useState<Activity[] | null>(null);
    const [version, setVersion] = useState(0);
    // marked read here: one id, or everything up to a time
    const [read, setRead] = useState<{ ids: Set<string>; allBefore: string | null }>({ ids: new Set(), allBefore: null });
    const { toast, show, clear } = useToast();

    const load = useCallback(async () => {
        if (!business) return;
        const [c, u, l] = await Promise.all([
            supabase
                .from("bills")
                .select("id", { count: "exact", head: true })
                .eq("business_id", business.id)
                .eq("status", "pending")
                .not("claimed_at", "is", null)
                .is("claim_rejected_at", null),
            supabase.from("activity").select("id", { count: "exact", head: true }).eq("business_id", business.id).is("read_at", null),
            supabase.from("activity").select("*").eq("business_id", business.id).order("created_at", { ascending: false }).limit(6),
        ]);
        if (!c.error) setClaims(c.count ?? 0);
        if (!u.error) setUnread(u.count ?? 0);
        if (!l.error) setLatest(l.data as Activity[]);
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

    // once a day: delete payment screenshots checked more than 30 days ago
    useEffect(() => {
        if (business) cleanupOldProofs(business).catch(() => {});
    }, [business]);

    // new rows as they happen; a parent's claim also gets a toast and refreshes the pages
    useEffect(() => {
        if (!business) return;
        const channel = supabase
            .channel(`activity:${business.id}`)
            .on(
                "postgres_changes",
                { event: "INSERT", schema: "public", table: "activity", filter: `business_id=eq.${business.id}` },
                (payload) => {
                    const row = payload.new as Activity;
                    load();
                    if (row.kind !== "claimed") return;
                    setVersion((v) => v + 1);
                    show(`New payment to verify – ${row.title}`, { label: "Review", onClick: () => router.push("/verify") });
                },
            )
            .subscribe();
        return () => {
            supabase.removeChannel(channel);
        };
    }, [business, load, router, show]);

    const refresh = useCallback(() => {
        load();
        setVersion((v) => v + 1);
    }, [load]);

    const readNow = useCallback((a: Activity) => !!a.read_at || read.ids.has(a.id) || (!!read.allBefore && a.created_at <= read.allBefore), [read]);

    const markRead = useCallback(
        (a: Activity) => {
            if (readNow(a)) return;
            const id = a.id;
            setRead((r) => ({ ...r, ids: new Set(r.ids).add(id) }));
            setUnread((n) => Math.max(0, n - 1));
            supabase
                .from("activity")
                .update({ read_at: new Date().toISOString() })
                .eq("id", id)
                .is("read_at", null)
                .then(() => load());
        },
        [readNow, load],
    );

    const markAllRead = useCallback(() => {
        if (!business) return;
        const now = new Date().toISOString();
        setRead((r) => ({ ...r, allBefore: now }));
        setUnread(0);
        supabase
            .from("activity")
            .update({ read_at: now })
            .eq("business_id", business.id)
            .is("read_at", null)
            .then(() => load());
    }, [business, load]);

    return (
        <LiveContext.Provider value={{ claims, unread, latest, version, refresh, markRead, markAllRead, readNow }}>
            {children}
            <Toast toast={toast} onDone={clear} duration={7000} />
        </LiveContext.Provider>
    );
}

export function useLive() {
    return useContext(LiveContext);
}
