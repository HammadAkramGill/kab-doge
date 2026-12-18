import { timeAgo } from "@/lib/bills";
import { activityView, eventLook } from "@/lib/activity-view";
import { pill } from "@/lib/status";
import { PulseDot } from "./StatusPill";
import type { Activity } from "@/lib/activity";

/** Icon tile · sentence · time · unread dot. A button when it leads somewhere. */
export default function NotificationRow({ a, unread, first, onClick }: { a: Activity; unread: boolean; first?: boolean; onClick: () => void }) {
    const { Icon, tile, sentence } = activityView(a);
    const e = eventLook(a);
    return (
        <button
            type="button"
            onClick={onClick}
            className={`row press w-[calc(100%+24px)] -mx-3 px-3 rounded-2xl flex items-start gap-3 py-3 text-left cursor-pointer ${first ? "" : "border-t border-line"}`}
        >
            <span className={`size-10 shrink-0 rounded-[14px] ${tile} flex items-center justify-center`}>
                <Icon size={18} strokeWidth={2} />
            </span>
            <span className="flex-1 min-w-0 pt-0.5">
                <span className={`block text-[15px] leading-snug ${unread ? "font-semibold" : "font-medium text-ink/80"}`}>{sentence}</span>
                <span className="mt-1 flex items-center gap-2 text-[13px] text-muted">
                    <span className={`${pill} ${e.bg} ${e.text} ${e.dot ? "gap-1.5" : ""}`}>
                        {e.dot && <PulseDot />}
                        {e.label}
                    </span>
                    {e.amount && <span className={`font-semibold tabular-nums ${e.amountCls} ${e.struck ? "line-through" : ""}`}>{e.amount}</span>}
                    <span>{timeAgo(a.created_at)}</span>
                </span>
            </span>
            <span aria-hidden className={`mt-2 size-2.5 shrink-0 rounded-full ${unread ? "bg-[#5AA9E6]" : "bg-transparent"}`} />
            {unread && <span className="sr-only">Unread</span>}
        </button>
    );
}
