"use client";
import { useEffect, useRef, useState } from "react";
import { Bell } from "lucide-react";
import Sheet from "./Sheet";
import PersonRow from "./PersonRow";
import { formatRs, monthLabel, paidViaLabel, timeAgo, type Bill, type Customer } from "@/lib/bills";

type Props = {
    /** parents' "I've paid", waiting to be checked */
    claims: Bill[];
    late: Bill[];
    paidToday: Bill[];
    customerById: Map<string, Customer>;
    onPick: (customerId: string) => void;
};

/**
 * Bell with the number of payments to verify plus late bills. Opens a popover (lg) or a sheet (phone)
 * with those, claims first, and today's payments.
 */
export default function BellButton({ claims, late, paidToday, customerById, onPick }: Props) {
    const [open, setOpen] = useState<"popover" | "sheet" | null>(null);
    const box = useRef<HTMLDivElement>(null);
    const count = claims.length + late.length;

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

    const list = (pick: (id: string) => void) => (
        <div className="flex flex-col gap-4">
            {claims.length > 0 && (
                <section>
                    <h3 className="text-[13px] font-semibold text-muted">To verify · {claims.length}</h3>
                    <div className="mt-0.5">
                        {claims.map((b, i) => (
                            <PersonRow
                                key={b.id}
                                first={i === 0}
                                name={customerById.get(b.customer_id)?.name ?? "Customer"}
                                kind="verify"
                                sub={["Says paid", paidViaLabel(b.claim_via), b.claimed_at && timeAgo(b.claimed_at)].filter(Boolean).join(" · ")}
                                amount={formatRs(b.amount)}
                                onClick={() => pick(b.customer_id)}
                            />
                        ))}
                    </div>
                </section>
            )}
            <section>
                <h3 className="text-[13px] font-semibold text-muted">Late · {late.length}</h3>
                {late.length === 0 ? (
                    <p className="mt-1 text-[15px] text-muted">No late bills. Nice.</p>
                ) : (
                    <div className="mt-0.5">
                        {late.map((b, i) => (
                            <PersonRow
                                key={b.id}
                                first={i === 0}
                                name={customerById.get(b.customer_id)?.name ?? "Customer"}
                                kind="late"
                                sub={`${monthLabel(b.month, { month: "long" })} fee${b.reminded_at ? ` · reminded ${timeAgo(b.reminded_at)}` : ""}`}
                                amount={formatRs(b.amount)}
                                tintAmount
                                onClick={() => pick(b.customer_id)}
                            />
                        ))}
                    </div>
                )}
            </section>
            <section>
                <h3 className="text-[13px] font-semibold text-muted">Paid today · {paidToday.length}</h3>
                {paidToday.length === 0 ? (
                    <p className="mt-1 text-[15px] text-muted">No payments yet today.</p>
                ) : (
                    <div className="mt-0.5">
                        {paidToday.map((b, i) => (
                            <PersonRow
                                key={b.id}
                                first={i === 0}
                                name={customerById.get(b.customer_id)?.name ?? "Customer"}
                                kind="paid"
                                sub={[paidViaLabel(b.paid_via), b.paid_at && timeAgo(b.paid_at)].filter(Boolean).join(" · ")}
                                amount={formatRs(b.amount)}
                                tintAmount
                                onClick={() => pick(b.customer_id)}
                            />
                        ))}
                    </div>
                )}
            </section>
        </div>
    );

    return (
        <div ref={box} className="relative">
            <button
                type="button"
                onClick={toggle}
                aria-haspopup="dialog"
                aria-expanded={!!open}
                aria-label={count ? `Notifications: ${[claims.length && `${claims.length} to verify`, late.length && `${late.length} late`].filter(Boolean).join(", ")}` : "Notifications"}
                className="bell press relative size-13 rounded-full bg-mist flex items-center justify-center cursor-pointer"
            >
                <Bell size={21} strokeWidth={1.8} />
                {count > 0 && (
                    <span className="bell-badge absolute -top-1 -right-1 min-w-5 h-5 px-1 rounded-full bg-[#E4572E] text-white text-[11px] font-semibold flex items-center justify-center ring-2 ring-white tabular-nums">
                        {count > 99 ? "99+" : count}
                    </span>
                )}
            </button>

            {open === "popover" && (
                <div
                    role="dialog"
                    aria-label="Notifications"
                    className="in absolute z-40 right-0 top-16 w-[380px] max-h-[70dvh] overflow-y-auto rounded-[26px] bg-white p-5 shadow-[0_24px_50px_-16px_rgba(0,0,0,.35)] ring-1 ring-black/5"
                    style={{ animationDuration: ".35s" }}
                >
                    {list((id) => {
                        setOpen(null);
                        onPick(id);
                    })}
                </div>
            )}

            {open === "sheet" && (
                <Sheet title="Notifications" onClose={() => setOpen(null)}>
                    {(close) =>
                        list((id) => {
                            close();
                            setTimeout(() => onPick(id), 460);
                        })
                    }
                </Sheet>
            )}
        </div>
    );
}
