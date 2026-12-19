import Busy from "@/components/Busy";

/** One settings card, with an anchor the side list (lg) scrolls to. */
export default function Section({ id, title, subtitle, children }: { id: string; title: string; subtitle?: string; children: React.ReactNode }) {
    return (
        <section id={id} data-section aria-labelledby={`${id}-title`} className="scroll-mt-6 rounded-[28px] border border-line p-5 lg:p-7">
            <h2 id={`${id}-title`} className="text-[20px] font-bold tracking-tight">{title}</h2>
            {subtitle && <p className="mt-0.5 text-[15px] text-muted">{subtitle}</p>}
            <div className="mt-5">{children}</div>
        </section>
    );
}

export const field = "h-13 w-full rounded-[16px] bg-mist px-4 text-base outline-none ring-ink/80 focus:ring-2 placeholder:text-muted";

/** Cancel + Save, shown only when something changed. */
export function SaveBar({ busy, onCancel, label = "Save" }: { busy: boolean; onCancel: () => void; label?: string }) {
    return (
        <div className="in mt-5 flex gap-2" style={{ animationDuration: ".4s" }}>
            <button type="button" onClick={onCancel} className="press h-12 flex-1 lg:flex-none lg:px-6 rounded-full bg-mist text-[15px] font-semibold cursor-pointer">
                Cancel
            </button>
            <button type="submit" disabled={busy} className="press h-12 flex-1 lg:flex-none lg:px-8 rounded-full bg-ink text-white text-[15px] font-semibold cursor-pointer disabled:cursor-default">
                {busy ? <Busy>Saving</Busy> : label}
            </button>
        </div>
    );
}
