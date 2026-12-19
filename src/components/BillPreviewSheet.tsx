"use client";
import BillLinkQR from "./BillLinkQR";
import { useRef, useState } from "react";
import { usePlans } from "@/lib/plans";
import ChargesEditor from "./ChargesEditor";
import CollectForm from "./CollectForm";
import { Download, ExternalLink, Link2, MessageCircle } from "lucide-react";
import Sheet from "./Sheet";
import BillCard, { type BillMethod } from "./BillCard";
import ReverseConfirm from "./ReverseConfirm";
import ClaimCard from "./ClaimCard";
import { isSettled, hasOpenClaim, type Bill, type Customer, type Extra } from "@/lib/bills";
import { leftToPay } from "@/lib/payments";
import { billLink, markReminded, waMessageLink } from "@/lib/reminder";
import { reminderFor } from "@/lib/templates";
import { copyText } from "@/lib/share";
import { logActivity } from "@/lib/activity";
import { billImageName, fetchBillImage, saveBillImage } from "@/lib/bill-image";
import type { Business } from "@/lib/business";
import Busy from "@/components/Busy";

type Props = {
    bill: Bill;
    customer: Customer;
    business: Business;
    methods: BillMethod[];
    onClose: () => void;
    onMarkPaid: (bill: Bill, via: string, opts?: { amount?: number; collectedBy?: string | null }) => Promise<void>;
    onReminded: (billId: string, at: string) => void;
    /** takes back a payment marked by mistake; resolves true once it's unpaid again */
    onReverse: (bill: Bill) => Promise<boolean>;
    /** the parent's "I've paid": Confirm paid / Not received (resolve true once saved) */
    onConfirmClaim: (bill: Bill) => Promise<boolean>;
    onRejectClaim: (bill: Bill) => Promise<boolean>;
    toast: (message: string) => void;
    /** one-time charges on the bill; resolves true once saved */
    onSetExtras?: (bill: Bill, extras: Extra[]) => Promise<boolean>;
};

/** The bill exactly as the customer sees it, with the owner's actions under it. */
export default function BillPreviewSheet({ bill, customer, business, methods, onClose, onMarkPaid, onReminded, onReverse, onConfirmClaim, onRejectClaim, toast, onSetExtras }: Props) {
    const claim = hasOpenClaim(bill);
    const settled = isSettled(bill);
    const [reversing, setReversing] = useState(false);
    const [saving, setSaving] = useState(false);

    async function saveImage() {
        if (saving) return;
        setSaving(true);
        try {
            const result = await saveBillImage(await fetchBillImage(bill.token), billImageName(customer.name, bill.month));
            if (result !== "cancelled") toast("Bill saved");
        } catch {
            toast("Couldn't save the image. Try again.");
        } finally {
            setSaving(false);
        }
    }
    const { plans } = usePlans();
    const wa = waMessageLink(customer.phone, reminderFor(business, customer, bill));

    const reminding = useRef(false);

    function remind() {
        if (!wa || reminding.current) return;
        reminding.current = true;
        window.setTimeout(() => (reminding.current = false), 2000);
        window.open(wa, "_blank", "noopener,noreferrer");
        markReminded(bill.id)
            .then((at) => {
                onReminded(bill.id, at);
                logActivity("reminded", { bill, customer });
                toast("Reminder sent");
            })
            .catch(() => toast("Sent, but couldn't save it. Check your internet."));
    }

    return (
        <>
        <Sheet title="Bill" subtitle="What your customer sees" onClose={onClose}>
            {() => (
                <div className="flex flex-col">
                    <BillCard
                        view={{
                            business: { name: business.name, whatsapp: business.whatsapp, due_day: business.due_day, show_qr: !!business.show_qr, is_demo: !!business.is_demo },
                            customerName: customer.name,
                            month: bill.month,
                            amount: bill.amount,
                            status: bill.status,
                            paidAt: bill.paid_at,
                            paidVia: bill.paid_via,
                            createdAt: bill.created_at,
                            claimedAt: bill.claimed_at,
                            claimVia: bill.claim_via,
                            claimRejectedAt: bill.claim_rejected_at,
                            methods,
                            type: business.type,
                            planName: plans?.find((p) => p.id === customer.plan_id)?.name ?? bill.breakdown?.plan ?? null,
                            paidUntil: customer.paid_until ?? null,
                            details: customer.details ?? null,
                            breakdown: bill.breakdown ?? null,
                            periodEnd: bill.period_end ?? null,
                            paidAmount: bill.paid_amount ?? null,
                            discount: bill.discount ?? null,
                            extras: bill.extras ?? null,
                        }}
                        onCopied={(ok) => toast(ok ? "Number copied" : "Couldn't copy")}
                    />

                    {onSetExtras && (
                        <ChargesEditor
                            extras={bill.extras ?? []}
                            onChange={async (extras) => {
                                const ok = await onSetExtras(bill, extras);
                                if (ok) toast(extras.length > (bill.extras?.length ?? 0) ? "Charge added" : "Charge removed");
                                return ok;
                            }}
                        />
                    )}

                    {claim && (
                        <div className="mt-4">
                            <ClaimCard bill={bill} onConfirm={onConfirmClaim} onReject={onRejectClaim} customerName={customer.name} />
                        </div>
                    )}

                    {bill.status !== "paid" && !claim && !(settled && leftToPay(bill) === 0) && (
                        <div className="mt-4 rounded-[26px] bg-mist p-4">
                            <p className="text-[13px] font-semibold text-muted">Got the money?</p>
                            <div className="mt-2">
                                <CollectForm
                                    key={`${bill.id}:${bill.paid_amount ?? 0}:${bill.amount}`}
                                    bill={bill}
                                    collectors={business.settings?.collectors ?? []}
                                    onCollect={({ amount, via, collectedBy }) => onMarkPaid(bill, via, { amount, collectedBy })}
                                />
                            </div>
                        </div>
                    )}

                    {business.is_demo && bill.status !== "paid" && (
                        <div className="mt-4">
                            <BillLinkQR token={bill.token} />
                        </div>
                    )}

                    <div className="mt-4 flex flex-col gap-2">
                        {bill.status !== "paid" &&
                            !claim &&
                            (wa ? (
                                <button onClick={remind} className="press h-13 w-full rounded-full bg-[#188846] text-white text-base font-semibold flex items-center justify-center gap-2 cursor-pointer">
                                    <MessageCircle size={19} strokeWidth={2} /> Send on WhatsApp
                                </button>
                            ) : (
                                <p className="text-center text-[14px] text-muted py-1">No phone number for {customer.name.split(" ")[0]}, so no WhatsApp.</p>
                            ))}
                        <div className="grid grid-cols-2 gap-2">
                            <button
                                onClick={async () => toast((await copyText(billLink(bill.token))) ? "Link copied" : "Couldn't copy the link")}
                                className="press h-12 rounded-full border border-line text-[15px] font-semibold flex items-center justify-center gap-2 cursor-pointer"
                            >
                                <Link2 size={17} strokeWidth={1.9} /> Copy link
                            </button>
                            <a
                                href={`/b/${bill.token}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="press h-12 rounded-full border border-line text-[15px] font-semibold flex items-center justify-center gap-2"
                            >
                                <ExternalLink size={17} strokeWidth={1.9} /> Open as customer
                            </a>
                            <button
                                type="button"
                                onClick={saveImage}
                                disabled={saving}
                                className="press col-span-2 h-12 rounded-full border border-line text-[15px] font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:cursor-default"
                            >
                                <Download size={17} strokeWidth={1.9} /> {saving ? <Busy>Saving</Busy> : "Save as image"}
                            </button>
                        </div>
                    </div>

                    {settled && !claim && (
                        <button
                            type="button"
                            onClick={() => setReversing(true)}
                            className="press mt-3 mx-auto h-10 px-4 rounded-full text-[14px] font-semibold text-late flex items-center cursor-pointer"
                        >
                            Reverse payment
                        </button>
                    )}
                </div>
            )}
        </Sheet>
        {reversing && <ReverseConfirm bill={bill} customerName={customer.name} onCancel={() => setReversing(false)} onReverse={onReverse} />}
        </>
    );
}
