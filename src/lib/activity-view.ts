import { BadgeCheck, Check, MessageCircle, Pencil, ShieldCheck, Trash2, Undo2, UserMinus, UserPlus, X, type LucideIcon } from "lucide-react";
import { formatRs, paidViaLabel } from "./bills";
import type { Activity } from "./activity";

type View = {
    Icon: LucideIcon;
    /** icon tile, in the status colours */
    tile: string;
    /** the whole line, e.g. "You marked Usman Ali paid · Cash" */
    sentence: string;
    /** where tapping it goes */
    href: string | null;
};

const tiles = {
    sky: "bg-sky text-ink",
    mint: "bg-mint text-paid",
    butter: "bg-butter text-due",
    coral: "bg-coral text-late",
    mist: "bg-mist text-ink",
};

/** How one activity row reads in the bell and on /notifications. */
export function activityView(a: Activity): View {
    const name = a.title;
    const amount = a.amount != null ? formatRs(a.amount) : "";
    const via = paidViaLabel(typeof a.meta?.via === "string" ? a.meta.via : null);
    const withVia = (s: string) => (via ? `${s} · ${via}` : s);
    const customer = a.customer_id ? `/customers?open=${a.customer_id}` : null;

    switch (a.kind) {
        case "claimed":
            return { Icon: ShieldCheck, tile: tiles.sky, sentence: withVia(`${name} says they paid ${amount}`.trim()), href: "/verify" };
        case "paid":
            return { Icon: Check, tile: tiles.mint, sentence: withVia(`You marked ${name} paid`), href: customer };
        case "verified":
            return { Icon: BadgeCheck, tile: tiles.mint, sentence: withVia(`You confirmed ${name}'s payment`), href: customer };
        case "rejected":
            return { Icon: X, tile: tiles.coral, sentence: `You marked ${name}'s payment not received`, href: customer };
        case "reminded":
            return { Icon: MessageCircle, tile: tiles.butter, sentence: `Reminder sent to ${name}`, href: customer };
        case "reversed":
            return { Icon: Undo2, tile: tiles.coral, sentence: `You reversed ${name}'s payment${amount ? ` of ${amount}` : ""}`, href: customer };
        case "customer_added":
            return { Icon: UserPlus, tile: tiles.mist, sentence: `You added ${name}${amount ? ` · ${amount} a month` : ""}`, href: customer };
        case "customer_edited":
            return { Icon: Pencil, tile: tiles.mist, sentence: `You edited ${name}`, href: customer };
        case "customer_stopped":
            return { Icon: UserMinus, tile: tiles.mist, sentence: `You stopped billing ${name}`, href: null }; // stopped customers aren't in the list
        case "customer_deleted":
            return { Icon: Trash2, tile: tiles.coral, sentence: `You deleted ${name}`, href: null };
    }
}
