"use client";
import { formatRs } from "@/lib/bills";
import { useCount } from "@/lib/motion";

/** "Rs 46,750" that counts up or down to a new value. Screen readers get the value itself. */
export default function Amount({ value }: { value: number }) {
    const shown = useCount(value);
    return (
        <>
            <span aria-hidden>{formatRs(shown)}</span>
            <span className="sr-only">{formatRs(value)}</span>
        </>
    );
}
