import { timeAgo } from "@/lib/bills";
import { activityView } from "@/lib/activity-view";
import type { Activity } from "@/lib/activity";

/** Icon tile · sentence · time · unread dot. A button when it leads somewhere. */
export default function NotificationRow({ a, unread, first, onClick }: { a: Activity; unread: boolean; first?: boolean; onClick: () => void }) {
    const { Icon, tile, sentence } = activityView(a);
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
                <span className="block mt-0.5 text-[13px] text-muted">{timeAgo(a.created_at)}</span>
            </span>
            <span aria-hidden className={`mt-2 size-2.5 shrink-0 rounded-full ${unread ? "bg-[#5AA9E6]" : "bg-transparent"}`} />
            {unread && <span className="sr-only">Unread</span>}
        </button>
    );
}
