"use client";

/**
 * Folds its content away, and back, in a `flex flex-col gap-4` column: the gap goes with it. Folded = can't be tapped
 * or reached with Tab.
 */
export default function Collapse({ open, children }: { open: boolean; children: React.ReactNode }) {
    return (
        <div inert={!open} className={`-mb-4 -mx-1 grid transition-[grid-template-rows,opacity] duration-300 ease-ios ${open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}>
            <div className="min-h-0 overflow-hidden">
                {/* room for the focus ring, and the gap below */}
                <div className="px-1 pt-1 -mt-1 pb-4">{children}</div>
            </div>
        </div>
    );
}
