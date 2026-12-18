"use client";
import { useRef, useState } from "react";
import { usePlans } from "@/lib/plans";
import { Download, ExternalLink, Link2, MessageCircle } from "lucide-react";
import Sheet from "./Sheet";
import BillCard, { type BillMethod } from "./BillCard";
import ReverseConfirm from "./ReverseConfirm";
import ClaimCard from "./ClaimCard";
import { hasOpenClaim, payMethods, type Bill, type Customer } from "@/lib/bills";
import { billLink, markReminded, reminderMessage, waMessageLink } from "@/lib/reminder";
import { copyText } from "@/lib/share";
import { logActivity } from "@/lib/activity";
import { billImageName, fetchBillImage, saveBillImage } from "@/lib/bill-image";
import type { Business } from "@/lib/business";

type Props = {
    bill: Bill;
    customer: Customer;
    business: Business;
    methods: BillMethod[];
    onClose: () => void;
    onMarkPaid: (bill: Bill, via: string) => Promise<void>;
    onReminded: (billId: string, at: string) => void;
    /** takes back a payment marked by mistake; resolves true once it's unpaid again */
    onReverse: (bill: Bill) => Promise<boolean>;
    /** the parent's "I've paid": Confirm paid / Not received (resolve true once saved) */
    onConfirmClaim: (bill: Bill) => Promise<boolean>;
    onRejectClaim: (bill: Bill) => Promise<boolean>;
    toast: (message: string) => void;
};

/** The bill exactly as the customer sees it, with the owner's actions under it. */
export default function BillPreviewSheet({ bill, customer, business, methods, onClose, onMarkPaid, onReminded, onReverse, onConfirmClaim, onRejectClaim, toast }: Props) {
    const claim = hasOpenClaim(bill);
    const [via, setVia] = useState("cash");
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
    const [paying, setPaying] = useState(false);
    const { plans } = usePlans();
    const wa = waMessageLink(customer.phone, reminderMessage(business, customer, bill));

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
                            business: { name: business.name, whatsapp: business.whatsapp, due_day: business.due_day, show_qr: !!business.show_qr },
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

                    {claim && (
                        <div className="mt-4">
                            <ClaimCard bill={bill} onConfirm={onConfirmClaim} onReject={onRejectClaim} customerName={customer.name} />
                        </div>
                    )}

                    {bill.status !== "paid" && !claim && (
                        <div className="mt-4 rounded-[26px] bg-mist p-4">
                            <p className="text-[13px] font-semibold text-muted">Got the money?</p>
                            <div className="mt-2 grid grid-cols-4 gap-1.5" role="group" aria-label="Paid with">
                                {payMethods.map((m) => (
                                    <button
                                        key={m.value}
                                        type="button"
                                        aria-pressed={via === m.value}
                                        onClick={() => setVia(m.value)}
                                        className={`press h-10 rounded-full text-[13px] font-semibold cursor-pointer transition-colors duration-300 ease-ios ${via === m.value ? "bg-ink text-white" : "bg-white text-ink"}`}
                                    >
                                        {m.label}
                                    </button>
                                ))}
                            </div>
                            <button
                                type="button"
                                disabled={paying}
                                onClick={async () => {
                                    setPaying(true);
                                    try {
                                        await onMarkPaid(bill, via);
                                    } finally {
                                        setPaying(false);
                                    }
                                }}
                                className="press mt-2.5 h-13 w-full rounded-full bg-ink text-white text-base font-semibold cursor-pointer disabled:cursor-default"
                            >
                                {paying ? "…" : "Mark as paid"}
                            </button>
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
                                <Download size={17} strokeWidth={1.9} /> {saving ? "Saving…" : "Save as image"}
                            </button>
                        </div>
                    </div>

                    {bill.status === "paid" && (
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
