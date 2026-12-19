/** Three dots that bounce one after another (they fade instead when motion is reduced). */
export function Dots({ className = "" }: { className?: string }) {
    return (
        <span className={`dots ${className}`} aria-hidden>
            <span />
            <span />
            <span />
        </span>
    );
}

/** A busy button's label: "Saving" with the animated dots after it. Use it on every button that waits for the server. */
export default function Busy({ children }: { children: React.ReactNode }) {
    return (
        <span className="inline-flex items-center justify-center gap-2 min-w-0">
            <span className="truncate">{children}</span>
            <Dots />
        </span>
    );
}
