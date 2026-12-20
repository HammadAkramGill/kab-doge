"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Handoff from "@/components/Handoff";
import { useEntrance } from "@/lib/useEntrance";
import { useStored } from "@/lib/useStored";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, ChevronLeft } from "lucide-react";
import NotificationRow from "@/components/NotificationRow";
import { supabase } from "@/lib/supabase";
import { useBusiness } from "@/lib/business";
import { useLive } from "@/lib/live";
import { activityView } from "@/lib/activity-view";
import type { Activity } from "@/lib/activity";

const PAGE = 20;

function groupOf(iso: string, now: Date) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const t = new Date(iso).getTime();
    if (t >= day) return "Today";
    if (t >= day - 86400000) return "Yesterday";
    return "Earlier";
}

export default function NotificationsPage() {
    const router = useRouter();
    const { business } = useBusiness();
    const { latest, unread, markRead, markAllRead, readNow } = useLive();
    const [rows, setRows] = useStored<Activity[] | null>("activity", null);
    const [more, setMore] = useStored("activity-more", true);
    const still = useEntrance("notifications", rows !== null);
    const [error, setError] = useState("");
    const busy = useRef(false);
    const end = useRef<HTMLDivElement>(null);
    const [now] = useState(() => new Date());

    const loadMore = useCallback(async () => {
        if (!business || busy.current) return;
        busy.current = true;
        try {
            const from = rows?.length ?? 0;
            const { data, error } = await supabase
                .from("activity")
                .select("*")
                .eq("business_id", business.id)
                .order("created_at", { ascending: false })
                .range(from, from + PAGE - 1);
            if (error) throw error;
            setError("");
            setRows((r) => [...(r ?? []), ...(data as Activity[])]);
            setMore(data.length === PAGE);
        } catch {
            setError("Couldn't load notifications. Check your internet and try again.");
        } finally {
            busy.current = false;
        }
    }, [business, rows, setRows, setMore]);

    // first page
    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- state is set after the fetch returns
        if (rows === null) loadMore();
    }, [rows, loadMore]);

    // seen before: shown at once, and the newest ones are fetched behind it
    const opened = useRef(rows !== null);
    useEffect(() => {
        if (!business || !opened.current) return;
        supabase
            .from("activity")
            .select("*")
            .eq("business_id", business.id)
            .order("created_at", { ascending: false })
            .limit(PAGE)
            .then(({ data }) => {
                const fresh = data as Activity[] | null;
                if (!fresh?.length) return;
                const last = fresh[fresh.length - 1].created_at;
                // no gap between the two: keep the older ones already loaded
                setRows((old) => (old?.some((a) => a.id === fresh[fresh.length - 1].id) ? [...fresh, ...old.filter((a) => a.created_at < last)] : fresh));
                setMore((m) => m || fresh.length === PAGE);
            });
    }, [business, setRows, setMore]);

    // the next 20 when the end of the list comes into view
    useEffect(() => {
        const el = end.current;
        if (!el || !more || rows === null || error) return;
        const io = new IntersectionObserver((es) => es[0].isIntersecting && loadMore(), { rootMargin: "400px" });
        io.observe(el);
        return () => io.disconnect();
    }, [more, rows, error, loadMore]);

    // anything newer that came in live goes on top
    const all = useMemo(() => {
        const seen = new Set((rows ?? []).map((a) => a.id));
        const fresh = (latest ?? []).filter((a) => !seen.has(a.id) && (!rows?.length || a.created_at > rows[0].created_at));
        return [...fresh, ...(rows ?? [])];
    }, [rows, latest]);

    const groups = useMemo(() => {
        const out: { title: string; items: Activity[] }[] = [];
        for (const a of all) {
            const title = groupOf(a.created_at, now);
            if (out.at(-1)?.title !== title) out.push({ title, items: [] });
            out.at(-1)!.items.push(a);
        }
        return out;
    }, [all, now]);

    return (
        <main data-still={still} className="px-5 pt-[calc(var(--sat)+16px)] lg:pt-10 lg:max-w-2xl">
            {/* phone: back and Mark all on top, the title below; laptop: one line */}
            <header className="in flex flex-wrap items-center gap-x-3 gap-y-3">
                <Link href="/home" aria-label="Back to Home" className="press lg:hidden size-11 shrink-0 rounded-full bg-mist flex items-center justify-center">
                    <ChevronLeft size={22} strokeWidth={1.9} />
                </Link>
                <h1 className="order-last basis-full lg:order-none lg:basis-auto lg:flex-1 min-w-0 text-[34px] lg:text-[40px] font-bold tracking-[-1.6px]">Notifications</h1>
                {unread > 0 && (
                    <button type="button" onClick={markAllRead} className="press ml-auto lg:ml-0 shrink-0 h-10 px-4 rounded-full bg-mist text-[14px] font-semibold cursor-pointer">
                        Mark all as read
                    </button>
                )}
            </header>

            {error && (
                <div className="mt-5 rounded-[22px] bg-coral p-4 flex items-center gap-3">
                    <p role="alert" className="flex-1 text-[15px] font-medium text-late">{error}</p>
                    <button onClick={loadMore} className="press h-10 px-4 rounded-full bg-ink text-white text-[14px] font-semibold cursor-pointer">Try again</button>
                </div>
            )}

            <Handoff
                ready={rows !== null || !!error}
                stagger
                skeleton={
                    <div className="mt-6 flex flex-col gap-2">
                        {[0, 1, 2, 3, 4].map((i) => (
                            <span key={i} className="pulse h-16 rounded-2xl bg-mist" style={{ animationDelay: `${i * 120}ms` }} />
                        ))}
                    </div>
                }
            >
            {rows !== null && all.length === 0 && (
                <div className="in mt-14 flex flex-col items-center text-center">
                    <span className="size-20 rounded-[28px] bg-mist flex items-center justify-center">
                        <Bell size={32} strokeWidth={1.8} />
                    </span>
                    <p className="mt-5 text-[22px] font-bold tracking-tight">Nothing yet</p>
                    <p className="mt-1 max-w-xs text-[15px] text-muted">Payments, reminders and changes to your customers will show up here.</p>
                </div>
            )}

            {groups.map((g, gi) => (
                <section key={g.title} className="in mt-6" style={{ animationDelay: `${70 + gi * 70}ms` }}>
                    <h2 className="text-[13px] font-semibold text-muted">{g.title}</h2>
                    <div className="mt-1">
                        {g.items.map((a, i) => (
                            <div key={a.id} className="list-row -mx-3 px-3">
                            <NotificationRow
                                a={a}
                                first={i === 0}
                                unread={!readNow(a)}
                                onClick={() => {
                                    markRead(a);
                                    const href = activityView(a).href;
                                    if (href) router.push(href);
                                }}
                            />
                            </div>
                        ))}
                    </div>
                </section>
            ))}

            </Handoff>

            <div ref={end} className="h-10" aria-hidden />
            {rows !== null && more && !error && all.length > 0 && <p className="text-center text-[13px] text-muted pulse">Loading more…</p>}
        </main>
    );
}
