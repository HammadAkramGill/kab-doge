"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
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

    // the newest activity row already seen, and the claim count, so a fetch can tell what's new
    const seen = useRef<{ newest: string | null; claims: number | null }>({ newest: null, claims: null });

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
        if (!u.error) setUnread(u.count ?? 0);
        let changed = false;
        let moreClaims = false;
        if (!c.error) {
            const n = c.count ?? 0;
            if (seen.current.claims !== null && n !== seen.current.claims) changed = true;
            if (seen.current.claims !== null && n > seen.current.claims) moreClaims = true;
            seen.current.claims = n;
            setClaims(n);
        }
        if (!l.error) {
            const rows = l.data as Activity[];
            const before = seen.current.newest;
            if (before !== null) {
                const fresh = rows.filter((r) => r.created_at > before);
                if (fresh.length) changed = true;
                // parents' new claims, however they arrived (realtime, polling, coming back to the tab)
                const claim = fresh.find((r) => r.kind === "claimed");
                if (claim) {
                    moreClaims = false;
                    const more = fresh.filter((r) => r.kind === "claimed").length - 1;
                    show(`New payment to verify – ${claim.title}${more > 0 ? ` and ${more} more` : ""}`, { label: "Review", onClick: () => router.push("/verify") });
                }
            }
            seen.current.newest = rows[0]?.created_at ?? before ?? "";
            // checked every 20 s: the same rows as before don't render the app again
            setLatest((old) => (old && JSON.stringify(old) === JSON.stringify(rows) ? old : rows));
        }
        // more claims but no "claimed" row (an older claim_payment that doesn't log): name the newest one
        if (moreClaims) {
            const { data } = await supabase
                .from("bills")
                .select("customers(name)")
                .eq("business_id", business.id)
                .eq("status", "pending")
                .not("claimed_at", "is", null)
                .is("claim_rejected_at", null)
                .order("claimed_at", { ascending: false })
                .limit(1);
            const who = (data?.[0] as { customers?: { name?: string } | null } | undefined)?.customers?.name;
            show(`New payment to verify${who ? ` – ${who}` : ""}`, { label: "Review", onClick: () => router.push("/verify") });
        }
        // Home, Bills and Verify reload their bills only when something actually changed
        if (changed) setVersion((v) => v + 1);
    }, [business, router, show]);

    useEffect(() => {
        seen.current = { newest: null, claims: null };
    }, [business?.id]);

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- state is set after the fetch returns
        load();
        const onChange = () => load();
        window.addEventListener(BILLS_EVENT, onChange);
        window.addEventListener(ACTIVITY_EVENT, onChange);
        // back to the app: parents may have sent payments meanwhile
        const onVisible = () => document.visibilityState === "visible" && load();
        document.addEventListener("visibilitychange", onVisible);
        window.addEventListener("focus", onVisible);
        // never rely on realtime alone: check every 20 s while the tab is visible
        const poll = window.setInterval(onVisible, 20_000);
        return () => {
            window.removeEventListener(BILLS_EVENT, onChange);
            window.removeEventListener(ACTIVITY_EVENT, onChange);
            document.removeEventListener("visibilitychange", onVisible);
            window.removeEventListener("focus", onVisible);
            window.clearInterval(poll);
        };
    }, [load]);

    // once a day: delete payment screenshots checked more than 30 days ago
    useEffect(() => {
        if (business) cleanupOldProofs(business).catch(() => {});
    }, [business]);

    // realtime needs the signed-in token, so subscribe only once the session is in, and again
    // whenever it's refreshed (a channel joined with an old token stops getting rows)
    const [authTick, setAuthTick] = useState(0);
    useEffect(() => {
        const { data } = supabase.auth.onAuthStateChange((event) => {
            if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED") setAuthTick((n) => n + 1);
        });
        return () => data.subscription.unsubscribe();
    }, []);

    useEffect(() => {
        if (!business) return;
        let channel: ReturnType<typeof supabase.channel> | null = null;
        let gone = false;
        (async () => {
            const { data } = await supabase.auth.getSession();
            const token = data.session?.access_token;
            if (gone || !token) return;
            await supabase.realtime.setAuth(token);
            if (gone) return;
            channel = supabase
                .channel(`activity:${business.id}:${authTick}`)
                .on("postgres_changes", { event: "INSERT", schema: "public", table: "activity", filter: `business_id=eq.${business.id}` }, () => load())
                .subscribe((status, err) => {
                    if (process.env.NODE_ENV !== "production") console.info("[live] activity channel:", status, err ?? "");
                });
        })();
        return () => {
            gone = true;
            if (channel) supabase.removeChannel(channel);
        };
    }, [business, load, authTick]);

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

    const value = useMemo(
        () => ({ claims, unread, latest, version, refresh, markRead, markAllRead, readNow }),
        [claims, unread, latest, version, refresh, markRead, markAllRead, readNow],
    );

    return (
        <LiveContext.Provider value={value}>
            {children}
            <Toast toast={toast} onDone={clear} duration={7000} />
        </LiveContext.Provider>
    );
}

export function useLive() {
    return useContext(LiveContext);
}
