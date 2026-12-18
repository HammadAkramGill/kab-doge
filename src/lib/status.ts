/** What a bill looks like to the owner. Only "pending" | "paid" is stored; due vs late is worked out from the date. */
export type Kind = "paid" | "due" | "late";

export const kindStyle: Record<Kind, { label: string; bg: string; text: string; sign: string }> = {
    paid: { label: "Paid", bg: "bg-mint", text: "text-paid", sign: "+ " },
    due: { label: "Due", bg: "bg-butter", text: "text-due", sign: "" },
    late: { label: "Late", bg: "bg-coral", text: "text-late", sign: "" },
};

export const pill = "h-6 px-2.5 rounded-full text-[12px] font-bold inline-flex items-center shrink-0";
