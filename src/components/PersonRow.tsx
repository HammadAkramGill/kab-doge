import { initials } from "@/lib/bills";
import { kindStyle, pill, type Kind } from "@/lib/status";
import { PulseDot } from "./StatusPill";
import type { EventLook } from "@/lib/activity-view";

type Props = {
    name: string;
    kind?: Kind;
    /** pill text instead of the plain status, e.g. "Due 25 Dec" */
    label?: string;
    sub?: React.ReactNode;
    /** already formatted, e.g. "Rs 3,000"; paid rows get "+ " */
    amount?: string;
    /** colour the amount by status (Just now) instead of plain ink */
    tintAmount?: boolean;
    /** a payment taken back (Just now): grey "Reversed" pill, amount struck through */
    reversed?: boolean;
    /** an activity row (Just now): the event's own pill and amount */
    event?: EventLook;
    first?: boolean;
    onClick?: () => void;
    right?: React.ReactNode;
};

/** Avatar · name + status pill · sub line · amount. A button when onClick is given. */
export default function PersonRow({ name, kind, label, sub, amount, tintAmount, reversed, event, first, onClick, right }: Props) {
    if (event) return <EventRow name={name} sub={sub} event={event} first={first} onClick={onClick} />;
    const k = kind && !reversed ? kindStyle[kind] : undefined;
    const body = (
        <>
            <span className={`size-10 shrink-0 rounded-full ${k?.bg ?? "bg-mist"} flex items-center justify-center text-[13px] font-semibold`}>{initials(name)}</span>
            <span className="flex-1 min-w-0">
                <span className="flex items-center gap-2 min-w-0">
                    <span className="text-base font-semibold truncate">{name}</span>
                    {k && (
                        <span className={`${pill} ${k.bg} ${k.text} ${k.dot ? "gap-1.5" : ""}`}>
                            {k.dot && <PulseDot />}
                            {label ?? k.label}
                        </span>
                    )}
                    {reversed && <span className={`${pill} bg-mist text-ink`}>Reversed</span>}
                </span>
                {sub && <span className="block text-[13px] text-muted truncate">{sub}</span>}
            </span>
            {amount && reversed && (
                <span className="text-[15px] font-bold tabular-nums whitespace-nowrap text-muted line-through">
                    <span className="sr-only">Reversed </span>
                    {amount}
                </span>
            )}
            {amount && !reversed && (
                <span className={`text-[15px] font-bold tabular-nums whitespace-nowrap ${tintAmount && k ? k.text : ""}`}>
                    {tintAmount && k ? k.sign : ""}
                    {amount}
                </span>
            )}
            {right}
        </>
    );
    const cls = `row w-[calc(100%+24px)] -mx-3 px-3 rounded-2xl flex items-center gap-3 py-2.5 text-left ${first ? "" : "border-t border-line"}`;
    if (!onClick) return <div className={cls}>{body}</div>;
    return (
        <button type="button" onClick={onClick} className={`${cls} press cursor-pointer`}>
            {body}
        </button>
    );
}

const rowCls = (first?: boolean) => `row w-[calc(100%+24px)] -mx-3 px-3 rounded-2xl flex items-center gap-3 py-2.5 text-left ${first ? "" : "border-t border-line"}`;

function EventRow({ name, sub, event: e, first, onClick }: { name: string; sub?: React.ReactNode; event: EventLook; first?: boolean; onClick?: () => void }) {
    const body = (
        <>
            <span className={`size-10 shrink-0 rounded-full ${e.bg} flex items-center justify-center text-[13px] font-semibold`}>{initials(name)}</span>
            <span className="flex-1 min-w-0">
                <span className="flex items-center gap-2 min-w-0">
                    <span className="text-base font-semibold truncate">{name}</span>
                    <span className={`${pill} ${e.bg} ${e.text} ${e.dot ? "gap-1.5" : ""}`}>
                        {e.dot && <PulseDot />}
                        {e.label}
                    </span>
                </span>
                {sub && <span className="block text-[13px] text-muted truncate">{sub}</span>}
            </span>
            {e.amount && (
                <span className={`text-[15px] font-bold tabular-nums whitespace-nowrap ${e.amountCls} ${e.struck ? "line-through" : ""}`}>
                    {e.struck && <span className="sr-only">Reversed </span>}
                    {e.amount}
                </span>
            )}
        </>
    );
    if (!onClick) return <div className={rowCls(first)}>{body}</div>;
    return (
        <button type="button" onClick={onClick} className={`${rowCls(first)} press cursor-pointer`}>
            {body}
        </button>
    );
}
