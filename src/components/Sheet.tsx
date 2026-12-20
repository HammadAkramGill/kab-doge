"use client";
import { useId } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { useFocusTrap } from "@/lib/useFocusTrap";
import { sheetPace, useSheetMotion } from "@/lib/useSheetMotion";

type Props = {
    /** Called after the closing slide has finished. */
    onClose: () => void;
    title: React.ReactNode;
    /** Shown under the title. */
    subtitle?: React.ReactNode;
    /** lg: "panel" = 420px from the right, "dialog" = centred card. Phone is always a bottom sheet. */
    lg?: "panel" | "dialog";
    /**
     * A yes/no question: this small icon on top, centred text, and no X (the buttons, the backdrop and Escape answer it).
     */
    icon?: React.ReactNode;
    /** Can't be closed for now, e.g. while signing out. */
    locked?: boolean;
    /** Gets `close`, which slides the sheet away before calling onClose. */
    children: (close: () => void) => React.ReactNode;
};

/** Bottom sheet on the phone (drag the handle down to close), right panel or centred dialog on lg. */
export default function Sheet({ onClose, title, subtitle, lg = "panel", icon, locked, children }: Props) {
    const { box, visible, close, handle } = useSheetMotion(onClose, locked);
    const titleId = useId();
    const subtitleId = useId();
    // focus goes in when it opens and back to the opener when it closes; Tab stays inside
    useFocusTrap(box);

    const place =
        lg === "panel"
            ? `lg:inset-x-auto lg:right-0 lg:top-0 lg:max-h-none lg:w-[420px] lg:rounded-none lg:rounded-l-[30px] ${visible ? "lg:translate-x-0" : "lg:translate-y-0 lg:translate-x-full"}`
            : `lg:inset-x-auto lg:bottom-auto lg:top-1/2 lg:left-1/2 ${icon ? "lg:w-[400px]" : "lg:w-[460px]"} lg:max-h-[min(760px,90dvh)] lg:rounded-[30px] lg:-translate-x-1/2 lg:-translate-y-1/2 lg:transition-[opacity,scale] ${visible ? "lg:opacity-100 lg:scale-100" : "lg:opacity-0 lg:scale-[.96]"}`;

    // into <body>, so no parent's stacking (or the tab bar) can sit on top of it
    return createPortal(
        <>
            <div
                aria-hidden
                onClick={close}
                className={`fixed inset-0 z-[60] bg-black/30 transition-opacity ${sheetPace(visible)} ${visible ? "opacity-100" : "opacity-0"}`}
            />
            <div
                ref={box}
                role={icon ? "alertdialog" : "dialog"}
                aria-modal="true"
                aria-labelledby={titleId}
                aria-describedby={icon && subtitle ? subtitleId : undefined}
                tabIndex={-1}
                className={`fixed z-[60] inset-x-0 bottom-0 max-h-[90dvh] flex flex-col outline-none rounded-t-[30px] bg-white lg:shadow-[0_-20px_50px_-20px_rgba(0,0,0,.35)] transition-[translate,transform] ${sheetPace(visible)} ${visible ? "translate-y-0" : "translate-y-full"} ${place}`}
            >
                <div
                    className="lg:hidden h-7 shrink-0 flex justify-center pt-2.5 touch-none cursor-grab"
                    {...handle}
                >
                    <span className="w-10 h-1.5 rounded-full bg-line" />
                </div>
                {icon ? (
                    <div className="shrink-0 px-6 lg:px-7 pt-3 lg:pt-8 pb-5 flex flex-col items-center text-center">
                        {icon}
                        <h2 id={titleId} className="mt-4 text-[22px] leading-tight font-bold tracking-tight">{title}</h2>
                        {subtitle && <div id={subtitleId} className="mt-1.5 text-[15px] leading-relaxed text-muted">{subtitle}</div>}
                    </div>
                ) : (
                    <div className="shrink-0 px-5 lg:px-7 lg:pt-7 pb-3 flex items-start gap-3">
                        <div className="flex-1 min-w-0">
                            <h2 id={titleId} className="text-[22px] leading-tight font-bold tracking-tight">{title}</h2>
                            {subtitle && <div className="mt-0.5 text-[15px] text-muted">{subtitle}</div>}
                        </div>
                        <button onClick={close} aria-label="Close" className="press size-10 shrink-0 rounded-full bg-mist flex items-center justify-center cursor-pointer">
                            <X size={19} strokeWidth={1.9} />
                        </button>
                    </div>
                )}
                <div className="overflow-y-auto overscroll-contain px-5 lg:px-7 pb-[max(env(safe-area-inset-bottom),24px)] lg:pb-7">{children(close)}</div>
            </div>
        </>,
        document.body,
    );
}
