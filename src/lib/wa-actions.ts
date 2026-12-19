import { formatRs, khataRunning, type Bill } from "./bills";
import { leftToPay } from "./payments";
import { waMessageLink } from "./reminder";
import { messageFor, receiptFor } from "./templates";
import type { ToastAction } from "@/components/Toast";

type Biz = Parameters<typeof messageFor>[0];
type Person = Parameters<typeof messageFor>[2] & { phone: string | null };

/** What the toast says after Collect: "Marked paid", "Collected Rs 1,000 · Rs 2,000 left" or "Paid · Rs 500 to advance". */
export function collectedText(bill: Bill, amount?: number) {
    const left = leftToPay(bill);
    // milk: the khata keeps running until the 1st, and money over it covers the next deliveries
    if (khataRunning(bill) && (amount ?? left) >= left) return amount != null && amount > left ? `Paid so far · ${formatRs(amount - left)} extra` : "Paid so far";
    if (amount != null && amount < left) return `Collected ${formatRs(amount)} · ${formatRs(left - amount)} left`;
    if (amount != null && amount > left) return `Paid · ${formatRs(amount - left)} to advance`;
    return "Marked paid";
}

/** A toast button that opens WhatsApp with the message typed in; none without a number. */
function waAction(label: string, phone: string | null, text: string): ToastAction | undefined {
    const url = waMessageLink(phone, text);
    return url ? { label, onClick: () => window.open(url, "_blank", "noopener,noreferrer") } : undefined;
}

/** "Send receipt" after collecting (pass the bill as it was before). */
export function receiptAction(business: Biz | null | undefined, customer: Person | undefined, bill: Bill, collected: number) {
    return business && customer ? waAction("Send receipt", customer.phone, receiptFor(business, customer, bill, collected)) : undefined;
}

/** "Tell them" after Not received. */
export function rejectedAction(business: Biz | null | undefined, customer: Person | undefined, bill: Bill) {
    return business && customer ? waAction("Tell them", customer.phone, messageFor(business, "rejected", customer, bill)) : undefined;
}
