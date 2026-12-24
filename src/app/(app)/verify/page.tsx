"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Banknote, Check, ChevronRight, ImageOff } from "lucide-react";
import ClaimCard, { useImgFailed, useProofUrl } from "@/components/ClaimCard";
import StatusPill from "@/components/StatusPill";
import Toast from "@/components/Toast";
import VerifySheet from "@/components/VerifySheet";
import { supabase } from "@/lib/supabase";
import { useBusiness } from "@/lib/business";
import { useLive } from "@/lib/live";
import BackButton from "@/components/BackButton";
import Handoff from "@/components/Handoff";
import { patchStoredBill, patchStoredCustomer, useBillActions } from "@/lib/useBills";
import { useEntrance } from "@/lib/useEntrance";
import { useStored } from "@/lib/useStored";
import { useToast } from "@/lib/useToast";
import { receiptAction, rejectedAction } from "@/lib/wa-actions";
import { formatRs, hasOpenClaim, initials, monthLabel, paidViaLabel, timeAgo, type Bill, type Customer } from "@/lib/bills";

type Item = { bill: Bill; customer: Customer };

/** Every open claim, oldest first, with its customer. */
function useClaims() {
    const { business } = useBusiness();
    const { version } = useLive();
    const [items, setItems] = useStored<Item[] | null>("claims", null);
    const [error, setError] = useState("");

    const load = useCallback(async () => {
        if (!business) return;
        try {
            const b = await supabase
                .from("bills")
                .select("*")
                .eq("business_id", business.id)
                .eq("status", "pending")
                .not("claimed_at", "is", null)
                .is("claim_rejected_at", null)
                .order("claimed_at");
            if (b.error) throw b.error;
            const bills = b.data as Bill[];
            const ids = [...new Set(bills.map((x) => x.customer_id))];
            const c = ids.length ? await supabase.from("customers").select("*").in("id", ids) : { data: [], error: null };
            if (c.error) throw c.error;
            const byId = new Map((c.data as Customer[]).map((x) => [x.id, x]));
            setError("");
            setItems(bills.flatMap((bill) => (byId.has(bill.customer_id) ? [{ bill, customer: byId.get(bill.customer_id)! }] : [])));
        } catch {
            setError("Couldn't load payments to verify. Check your internet and try again.");
        }
    }, [business, setItems]);

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- state is set after the fetch returns
        load();
    }, [load, version]);

    const patchBill = useCallback((id: string, patch: Partial<Bill>) => {
        setItems((xs) => (xs ?? []).map((x) => (x.bill.id === id ? { ...x, bill: { ...x.bill, ...patch } } : x)));
        if (business) patchStoredBill(business.id, id, patch);
    }, [business, setItems]);

    return { items, error, reload: load, patchBill };
}

function Thumb({ bill, size = "size-16" }: { bill: Bill; size?: string }) {
    const proof = useProofUrl(bill.claim_proof);
    const img = useImgFailed(proof.url);
    const failed = !!proof.error || img.failed;
    return (
        <span className={`${size} shrink-0 rounded-[18px] overflow-hidden flex items-center justify-center ${bill.claim_proof ? "bg-white" : "bg-mint text-paid"}`}>
            {!bill.claim_proof ? (
                // cash: nothing to show, and that's fine
                <Banknote size={22} strokeWidth={1.9} aria-hidden />
            ) : failed ? (
                <span className="size-full bg-mist text-muted flex items-center justify-center">
                    <ImageOff size={20} strokeWidth={1.8} aria-hidden />
                </span>
            ) : proof.url ? (
                // eslint-disable-next-line @next/next/no-img-element -- signed URL from private storage
                <img src={proof.url} alt="" onError={img.onError} className="size-full object-cover" />
            ) : (
                <span className="pulse size-full bg-mist" />
            )}
        </span>
    );
}

export default function VerifyPage() {
    const { items, error, reload, patchBill } = useClaims();
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [sheetAt, setSheetAt] = useState<number | null>(null);
    const { toast, show, clear } = useToast();
    const { business } = useBusiness();
    const customerOf = useCallback((b: Bill) => items?.find((x) => x.bill.id === b.id)?.customer, [items]);
    const { confirmClaim, rejectClaim, restore, collected } = useBillActions(patchBill, customerOf, patchStoredCustomer);
    const still = useEntrance("verify", items !== null);

    // answered claims leave the list; Undo brings them back
    const open = useMemo(() => (items ?? []).filter((x) => hasOpenClaim(x.bill)), [items]);
    const selected = open.find((x) => x.bill.id === selectedId) ?? open[0];

    async function onConfirm(bill: Bill) {
        const ok = await confirmClaim(bill);
        if (ok)
            show(
                "Confirmed paid",
                {
                    label: "Undo",
                    onClick: async () => {
                        if (!(await restore(bill))) show("Couldn't undo. Try again.");
                    },
                },
                receiptAction(business, customerOf(bill), bill, collected(bill)),
            );
        else show("Couldn't confirm. Try again.");
        return ok;
    }

    async function onReject(bill: Bill) {
        const ok = await rejectClaim(bill);
        if (ok) show("Marked not received", rejectedAction(business, customerOf(bill), bill));
        else show("Couldn't save. Try again.");
        return ok;
    }

    return (
        <main data-still={still} className="px-5 pt-[calc(var(--sat)+16px)] lg:pt-10">
            <header className="in flex items-center gap-3">
                <BackButton parent="/bills" />
                <h1 className="text-[34px] lg:text-[40px] font-bold tracking-[-1.6px]">To verify</h1>
                {open.length > 0 && (
                    <span className="h-8 px-3 rounded-full bg-sky text-[15px] font-bold tabular-nums flex items-center self-center">{open.length}</span>
                )}
            </header>
            <p className="in mt-1 text-[15px] text-muted" style={{ animationDelay: "70ms" }}>
                Customers who say they&apos;ve paid. Check your account, then confirm.
            </p>

            {error && (
                <div className="mt-5 rounded-[22px] bg-coral p-4 flex items-center gap-3">
                    <p role="alert" className="flex-1 text-[15px] font-medium text-late">{error}</p>
                    <button onClick={reload} className="press h-10 px-4 rounded-full bg-ink text-white text-[14px] font-semibold cursor-pointer">Try again</button>
                </div>
            )}

            <Handoff
                ready={items !== null || !!error}
                stagger
                skeleton={
                    <div className="mt-6 flex flex-col gap-2.5 lg:max-w-[360px]">
                        {[0, 1, 2].map((i) => (
                            <span key={i} className="pulse h-[88px] rounded-[24px] bg-mist" style={{ animationDelay: `${i * 120}ms` }} />
                        ))}
                    </div>
                }
            >

            {items !== null && open.length === 0 && (
                <div className="in mt-10 lg:mt-16 flex flex-col items-center text-center">
                    <span className="size-20 rounded-[28px] bg-mint text-paid flex items-center justify-center">
                        <Check size={36} strokeWidth={2.4} />
                    </span>
                    <p className="mt-5 text-[24px] font-bold tracking-tight">All caught up</p>
                    <p className="mt-1 max-w-xs text-[15px] text-muted">When a customer says they&apos;ve paid, it shows up here for you to check.</p>
                    <Link href="/home" className="press mt-6 h-12 px-7 rounded-full bg-ink text-white text-[15px] font-semibold flex items-center">
                        Back to Home
                    </Link>
                </div>
            )}

            {open.length > 0 && (
                <div className="mt-6 lg:grid lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)] lg:gap-6 lg:items-start">
                    <ul className="flex flex-col gap-2.5">
                        {open.map((x, i) => {
                            const on = selected?.bill.id === x.bill.id;
                            return (
                                <li key={x.bill.id} className="in" style={{ animationDelay: `${Math.min(70 + i * 70, 560)}ms` }}>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setSelectedId(x.bill.id);
                                            // the phone opens the sheet; the laptop shows it on the right
                                            if (!window.matchMedia("(min-width: 1024px)").matches) setSheetAt(i);
                                        }}
                                        aria-current={on ? "true" : undefined}
                                        className={`well w-full rounded-[24px] p-3 flex items-center gap-3 text-left cursor-pointer transition-colors duration-200 ease-ios ${on ? "lg:bg-sky" : "bg-mist"} max-lg:bg-sky`}
                                    >
                                        <Thumb bill={x.bill} />
                                        <span className="flex-1 min-w-0">
                                            <span className="block text-[16px] font-semibold truncate">{x.customer.name}</span>
                                            <span className="block text-[13px] text-ink/60 truncate">
                                                {monthLabel(x.bill.month, { month: "long" })}
                                                {x.bill.claim_via ? ` · ${paidViaLabel(x.bill.claim_via)}` : ""}
                                            </span>
                                            <span className="block text-[13px] text-ink/60">{x.bill.claimed_at ? timeAgo(x.bill.claimed_at) : ""}</span>
                                        </span>
                                        <span className="text-[16px] font-bold tabular-nums">{formatRs(x.bill.amount)}</span>
                                        <ChevronRight size={18} strokeWidth={2} className="lg:hidden text-ink/40 -ml-1" />
                                    </button>
                                </li>
                            );
                        })}
                    </ul>

                    {/* laptop: the chosen claim, large */}
                    {selected && (
                        <section key={selected.bill.id} className="pop hidden lg:block sticky top-10 rounded-[30px] border border-line bg-white p-6">
                            <div className="flex items-center gap-3">
                                <span className="size-12 shrink-0 rounded-full bg-sky flex items-center justify-center text-[14px] font-semibold">{initials(selected.customer.name)}</span>
                                <span className="flex-1 min-w-0">
                                    <span className="block text-[19px] font-bold truncate">{selected.customer.name}</span>
                                    <span className="block text-[14px] text-muted">
                                        {monthLabel(selected.bill.month, { month: "long", year: "numeric" })} fee
                                        {selected.customer.note ? ` · ${selected.customer.note}` : ""}
                                    </span>
                                </span>
                                <span className="text-right">
                                    <span className="block text-[24px] font-bold tabular-nums tracking-tight">{formatRs(selected.bill.amount)}</span>
                                    <StatusPill kind="verify" className="mt-0.5" />
                                </span>
                            </div>
                            <div className="mt-5">
                                <ClaimCard bill={selected.bill} onConfirm={onConfirm} onReject={onReject} bigProof customerName={selected.customer.name} />
                            </div>
                        </section>
                    )}
                </div>
            )}
            </Handoff>

            {sheetAt !== null && (
                <VerifySheet
                    items={open}
                    start={Math.min(sheetAt, open.length - 1)}
                    billById={(id) => items?.find((x) => x.bill.id === id)?.bill}
                    onConfirm={onConfirm}
                    onReject={onReject}
                    onClose={() => setSheetAt(null)}
                />
            )}

            <Toast toast={toast} onDone={clear} />
        </main>
    );
}
