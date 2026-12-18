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
            return { Icon: Undo2, tile: tiles.mist, sentence: `You reversed ${name}'s payment${amount ? ` of ${amount}` : ""}`, href: customer };
        case "customer_added":
            return { Icon: UserPlus, tile: tiles.mist, sentence: `You added ${name}`, href: customer };
        case "customer_edited":
            if (a.meta?.suspended === true) return { Icon: Pencil, tile: tiles.mist, sentence: `You suspended ${name}`, href: customer };
            if (a.meta?.suspended === false) return { Icon: Pencil, tile: tiles.mist, sentence: `You reconnected ${name}`, href: customer };
            return { Icon: Pencil, tile: tiles.mist, sentence: `You edited ${name}`, href: customer };
        case "customer_stopped":
            return { Icon: UserMinus, tile: tiles.mist, sentence: `You stopped billing ${name}`, href: null }; // stopped customers aren't in the list
        case "customer_deleted":
            return { Icon: Trash2, tile: tiles.coral, sentence: `You deleted ${name}`, href: null };
    }
}

/** The pill and amount for one event: what happened then, not the bill as it stands now. */
export type EventLook = {
    label: string;
    /** pill and avatar colours */
    bg: string;
    text: string;
    dot?: boolean;
    /** "+ Rs 3,000", "Rs 3,000", or nothing for customer events */
    amount: string | null;
    amountCls: string;
    struck?: boolean;
};

export function eventLook(a: Activity): EventLook {
    const rs = a.amount != null ? formatRs(a.amount) : null;
    switch (a.kind) {
        case "paid":
            return { label: "Paid", bg: "bg-mint", text: "text-paid", amount: rs && `+ ${rs}`, amountCls: "text-paid" };
        case "verified":
            return { label: "Confirmed", bg: "bg-mint", text: "text-paid", amount: rs && `+ ${rs}`, amountCls: "text-paid" };
        case "claimed":
            return { label: "Verify", bg: "bg-sky", text: "text-ink", dot: true, amount: rs, amountCls: "text-ink" };
        case "reminded":
            return { label: "Reminded", bg: "bg-butter", text: "text-due", amount: rs, amountCls: "text-muted" };
        case "rejected":
            return { label: "Not received", bg: "bg-coral", text: "text-late", amount: rs, amountCls: "text-late" };
        case "reversed":
            return { label: "Reversed", bg: "bg-mist", text: "text-ink", amount: rs, amountCls: "text-muted", struck: true };
        case "customer_added":
            return { label: "Added", bg: "bg-mist", text: "text-ink", amount: null, amountCls: "" };
        case "customer_edited":
            if (a.meta?.suspended === true) return { label: "Suspended", bg: "bg-ink", text: "text-white", amount: null, amountCls: "" };
            if (a.meta?.suspended === false) return { label: "Reconnected", bg: "bg-mist", text: "text-ink", amount: null, amountCls: "" };
            return { label: "Edited", bg: "bg-mist", text: "text-ink", amount: null, amountCls: "" };
        case "customer_stopped":
            return { label: "Stopped", bg: "bg-mist", text: "text-ink", amount: null, amountCls: "" };
        case "customer_deleted":
            return { label: "Deleted", bg: "bg-coral", text: "text-late", amount: null, amountCls: "" };
    }
}
