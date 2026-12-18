import { kindStyle, pill, type Kind } from "@/lib/status";

/** Paid / Verify / Due / Late pill. Pass `label` for "Due 25 Dec" (see billBadge). */
export default function StatusPill({ kind, label, className = "" }: { kind: Kind; label?: string; className?: string }) {
    const k = kindStyle[kind];
    return (
        <span className={`${pill} ${k.bg} ${k.text} ${k.dot ? "gap-1.5" : ""} ${className}`}>
            {k.dot && <PulseDot />}
            {label ?? k.label}
        </span>
    );
}

/** The small pulsing dot on the Verify pill. */
export function PulseDot() {
    return (
        <span aria-hidden className="relative flex size-1.5">
            <span className="absolute inset-0 rounded-full bg-ink/60 animate-ping motion-reduce:animate-none" />
            <span className="relative size-1.5 rounded-full bg-ink" />
        </span>
    );
}
