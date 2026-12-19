"use client";
import { useState } from "react";
import Sheet from "./Sheet";
import { formatRs, monthLabel, type Bill } from "@/lib/bills";
import Busy from "@/components/Busy";

type Props = {
    bill: Bill;
    /** one payment of a part-paid bill, instead of the whole bill */
    amount?: number;
    customerName: string;
    onCancel: () => void;
    /** resolves true once the bill is unpaid again */
    onReverse: (bill: Bill) => Promise<boolean>;
};

/** "Reverse Rs 3,000 from Ayesha Khan for December?" for a payment marked by mistake. */
export default function ReverseConfirm({ bill, amount, customerName, onCancel, onReverse }: Props) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const question = `Reverse ${formatRs(amount ?? bill.amount)} from ${customerName} for ${monthLabel(bill.month, { month: "long" })}?`;

    async function reverse(close: () => void) {
        if (busy) return;
        setBusy(true);
        setError("");
        try {
            if (await onReverse(bill)) close();
            else setError("Couldn't reverse it. Check your internet and try again.");
        } finally {
            setBusy(false);
        }
    }

    return (
        <Sheet title={question} lg="dialog" onClose={onCancel}>
            {(close) => (
                <div role="alertdialog" aria-label={question}>
                    <p className="text-[16px]">The bill goes back to unpaid.</p>
                    {error && <p role="alert" className="mt-3 text-sm font-medium text-late">{error}</p>}
                    <div className="mt-5 grid grid-cols-2 gap-2">
                        <button type="button" onClick={close} className="press h-13 rounded-full bg-mist text-[15px] font-semibold cursor-pointer">
                            Cancel
                        </button>
                        <button
                            type="button"
                            onClick={() => reverse(close)}
                            disabled={busy}
                            className="press h-13 rounded-full bg-late text-white text-[15px] font-semibold cursor-pointer disabled:cursor-default"
                        >
                            {busy ? <Busy>Reversing</Busy> : "Reverse"}
                        </button>
                    </div>
                </div>
            )}
        </Sheet>
    );
}
