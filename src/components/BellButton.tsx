"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, ChevronRight } from "lucide-react";
import { SHEET_MS } from "@/lib/useSheetMotion";
import Sheet from "./Sheet";
import NotificationRow from "./NotificationRow";
import { useLive } from "@/lib/live";
import { activityView } from "@/lib/activity-view";
import type { Activity } from "@/lib/activity";

/** Bell with the number of unread notifications. Opens the latest six: a popover on lg, a sheet on the phone. */
export default function BellButton() {
    const router = useRouter();
    const { unread, latest, markRead, readNow } = useLive();
    const [open, setOpen] = useState<"popover" | "sheet" | null>(null);
    const box = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (open !== "popover") return;
        const onDown = (e: PointerEvent) => box.current && !box.current.contains(e.target as Node) && setOpen(null);
        const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(null);
        document.addEventListener("pointerdown", onDown);
        document.addEventListener("keydown", onKey);
        return () => {
            document.removeEventListener("pointerdown", onDown);
            document.removeEventListener("keydown", onKey);
        };
    }, [open]);

    function toggle() {
        if (open) return setOpen(null);
        setOpen(window.matchMedia("(min-width: 1024px)").matches ? "popover" : "sheet");
    }

    const list = (go: (href: string | null) => void) => (
        <div>
            {latest === null ? (
                <div className="flex flex-col gap-2" aria-hidden>
                    {[0, 1, 2].map((i) => (
                        <span key={i} className="pulse h-14 rounded-2xl bg-mist" />
                    ))}
                </div>
            ) : latest.length === 0 ? (
                <p className="py-3 text-[15px] text-muted">Payments, reminders and changes will show up here.</p>
            ) : (
                latest.map((a: Activity, i) => (
                    <NotificationRow
                        key={a.id}
                        a={a}
                        first={i === 0}
                        unread={!readNow(a)}
                        onClick={() => {
                            markRead(a);
                            go(activityView(a).href);
                        }}
                    />
                ))
            )}
            <button
                type="button"
                onClick={() => go("/notifications")}
                className="press mt-3 h-12 w-full rounded-full bg-mist text-[15px] font-semibold flex items-center justify-center gap-1 cursor-pointer"
            >
                See all <ChevronRight size={17} strokeWidth={2} />
            </button>
        </div>
    );

    return (
        <div ref={box} className="relative">
            <button
                type="button"
                onClick={toggle}
                aria-haspopup="dialog"
                aria-expanded={!!open}
                aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
                className="bell press relative size-13 rounded-full bg-mist flex items-center justify-center cursor-pointer"
            >
                <Bell size={21} strokeWidth={1.8} />
                {unread > 0 && (
                    <span className="bell-badge absolute -top-1 -right-1 min-w-5 h-5 px-1 rounded-full bg-[#C44B28] text-white text-[11px] font-semibold flex items-center justify-center ring-2 ring-white tabular-nums">
                        {unread > 99 ? "99+" : unread}
                    </span>
                )}
            </button>

            {open === "popover" && (
                <div
                    role="dialog"
                    aria-label="Notifications"
                    className="pop absolute z-40 right-0 top-16 w-[400px] max-h-[70dvh] overflow-y-auto rounded-[26px] bg-white p-5 pt-4 shadow-[0_24px_50px_-16px_rgba(0,0,0,.35)] ring-1 ring-black/5"
                   
                >
                    <h2 className="mb-1 text-[17px] font-bold">Notifications</h2>
                    {list((href) => {
                        setOpen(null);
                        if (href) router.push(href);
                    })}
                </div>
            )}

            {open === "sheet" && (
                <Sheet title="Notifications" onClose={() => setOpen(null)}>
                    {(close) =>
                        list((href) => {
                            close();
                            if (href) setTimeout(() => router.push(href), SHEET_MS + 30);
                        })
                    }
                </Sheet>
            )}
        </div>
    );
}
