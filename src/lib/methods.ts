import { formatPhone, normalizePhone } from "./phone";

/** Ways a business takes payment. Stored in payment_methods.kind. */
export const methodKinds = [
    { value: "easypaisa", label: "Easypaisa", tile: "bg-mint", numberLabel: "Easypaisa number" },
    { value: "jazzcash", label: "JazzCash", tile: "bg-coral", numberLabel: "JazzCash number" },
    { value: "bank", label: "Bank", tile: "bg-sky", numberLabel: "IBAN or account number" },
    { value: "cash", label: "Cash", tile: "bg-butter", numberLabel: "" },
] as const;

export type MethodKind = (typeof methodKinds)[number]["value"];

export function kindInfo(kind: string) {
    return methodKinds.find((k) => k.value === kind) ?? { value: kind, label: kind, tile: "bg-mist", numberLabel: "Number" };
}

/** Mobile wallets show as "0300 1234567", IBANs in groups of 4. */
export function displayNumber(kind: string, number: string | null) {
    if (!number) return "";
    if (kind === "easypaisa" || kind === "jazzcash") return formatPhone(number);
    const compact = number.replace(/\s+/g, "").toUpperCase();
    return kind === "bank" && compact.length > 12 ? compact.replace(/(.{4})(?=.)/g, "$1 ") : number;
}

/** "•••• 4417" for bank accounts; wallets in full. */
export function maskedNumber(kind: string, number: string | null) {
    if (!number) return "";
    if (kind === "bank") return `•••• ${number.replace(/\s+/g, "").slice(-4)}`;
    return displayNumber(kind, number);
}

/** What to copy: digits for wallets, the compact IBAN for banks. */
export function copyableNumber(kind: string, number: string) {
    if (kind === "easypaisa" || kind === "jazzcash") return normalizePhone(number) ?? number;
    return number.replace(/\s+/g, "");
}
