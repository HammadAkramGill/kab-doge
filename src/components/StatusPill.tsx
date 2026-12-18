import { kindStyle, pill, type Kind } from "@/lib/status";

/** Paid / Due / Late pill. Pass `label` for "Due 25 Dec" (see billBadge). */
export default function StatusPill({ kind, label, className = "" }: { kind: Kind; label?: string; className?: string }) {
    const k = kindStyle[kind];
    return <span className={`${pill} ${k.bg} ${k.text} ${className}`}>{label ?? k.label}</span>;
}
