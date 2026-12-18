import { monthLabel } from "./bills-format";

/** "Bill-Ayesha-Khan-December-2026.png" */
export function billImageName(customerName: string, month: string) {
    const clean = (s: string) => s.trim().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "");
    return `Bill-${clean(customerName) || "Customer"}-${clean(monthLabel(month, { month: "long", year: "numeric" }))}.png`;
}

/** The bill's PNG from /b/<token>/image. */
export async function fetchBillImage(token: string) {
    const res = await fetch(`/b/${token}/image`);
    if (!res.ok) throw new Error("Couldn't make the image");
    return res.blob();
}

/**
 * Phones: the share sheet (iPhone shows "Save Image" and WhatsApp). Elsewhere, or if sharing isn't
 * allowed: a normal download. Pass an already fetched blob where possible: iPhones only allow
 * sharing straight after a tap, and fetching first can use that moment up.
 */
export async function saveBillImage(blob: Blob, name: string): Promise<"shared" | "downloaded" | "cancelled"> {
    const file = new File([blob], name, { type: "image/png" });
    const phone = window.matchMedia("(pointer: coarse)").matches;
    if (phone && navigator.canShare?.({ files: [file] })) {
        try {
            await navigator.share({ files: [file] });
            return "shared";
        } catch (e) {
            if (e instanceof DOMException && e.name === "AbortError") return "cancelled";
            // NotAllowedError and friends: fall back to downloading
        }
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return "downloaded";
}
