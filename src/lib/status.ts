/**
 * What a bill looks like to the owner. Only "pending" | "paid" is stored: "verify" is a pending bill the
 * parent says they've paid (an open claim), due vs late is worked out from the date.
 */
export type Kind = "paid" | "verify" | "partial" | "due" | "late" | "suspended";

export const kindStyle: Record<Kind, { label: string; bg: string; text: string; sign: string; dot?: boolean; avatar?: string }> = {
    paid: { label: "Paid", bg: "bg-mint", text: "text-paid", sign: "+ " },
    verify: { label: "Verify", bg: "bg-sky", text: "text-ink", sign: "", dot: true },
    partial: { label: "Partial", bg: "bg-butter", text: "text-due", sign: "" },
    due: { label: "Due", bg: "bg-butter", text: "text-due", sign: "" },
    late: { label: "Late", bg: "bg-coral", text: "text-late", sign: "" },
    // gym and ISP: past the grace days after expiry, or suspended by hand
    suspended: { label: "Suspended", bg: "bg-ink", text: "text-white", sign: "", avatar: "bg-ink text-white" },
};

/** Initials circle colour for a status (the pastel tile; dark with white letters when suspended). */
export const avatarTone = (kind: Kind) => kindStyle[kind].avatar ?? kindStyle[kind].bg;

export const pill = "h-6 px-2.5 rounded-full text-[12px] font-bold inline-flex items-center shrink-0";
