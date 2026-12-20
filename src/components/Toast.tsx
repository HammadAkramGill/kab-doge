"use client";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

export type ToastData = {
    /** Change the id to show a new toast, even with the same text. */
    id: number;
    message: string;
    action?: ToastAction;
    /** a second, quieter button before the main one (e.g. "Send receipt" next to "Undo") */
    extra?: ToastAction;
};

export type ToastAction = { label: string; onClick: () => void };

/**
 * Small black pill, centred above the tab bar (mobile) or over the content area beside the 256px
 * sidebar (lg). Rendered into <body>, so a transformed parent can't shift it.
 * Hides itself after `duration` ms and then calls onDone.
 */
export default function Toast({
    toast,
    onDone,
    duration = 5000,
    plain = false,
}: {
    toast: ToastData | null;
    onDone: () => void;
    duration?: number;
    /** pages without the tab bar and sidebar (the public bill page): centred, near the bottom */
    plain?: boolean;
}) {
    const [visible, setVisible] = useState(false);
    // on a phone a sheet covers the bottom of the screen: the toast moves to the top so it hides no buttons
    const [overSheet, setOverSheet] = useState(false);

    useEffect(() => {
        if (!toast) return;
        const raf = requestAnimationFrame(() => {
            setOverSheet(!!document.querySelector('[role="dialog"], [role="alertdialog"]'));
            setVisible(true);
        });
        const hide = setTimeout(() => setVisible(false), duration);
        const done = setTimeout(onDone, duration + 240);
        return () => {
            cancelAnimationFrame(raf);
            clearTimeout(hide);
            clearTimeout(done);
        };
        // onDone is expected to be stable enough; re-running on it would restart the timer
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [toast?.id, duration]);

    // the parent keeps `toast` until onDone, so it stays rendered while fading out
    if (!toast) return null;
    const shown = toast;

    return createPortal(
        <div
            role="status"
            aria-live="polite"
            className={`fixed-bar fixed z-[70] left-1/2 -translate-x-1/2 print:hidden ${plain ? "bottom-[max(env(safe-area-inset-bottom),24px)]" : "lg:left-[calc(50%+128px)] bottom-[calc(max(env(safe-area-inset-bottom),20px)+96px)] lg:bottom-8"} ${overSheet ? "max-lg:top-[calc(env(safe-area-inset-top)+16px)] max-lg:bottom-auto" : ""} transition-[opacity,translate] ease-ios ${visible ? "duration-300 opacity-100 translate-y-0" : "duration-220 opacity-0 translate-y-3 pointer-events-none"}`}
        >
            {/* with two buttons a phone puts the message on its own line, so it isn't cut short */}
            <div
                className={`pl-5 pr-2 max-w-[calc(100vw-24px)] bg-ink text-white flex items-center gap-2 lg:shadow-[0_16px_34px_-14px_rgba(0,0,0,.55)] whitespace-nowrap ${shown.extra ? "max-sm:w-[calc(100vw-24px)] max-sm:flex-wrap max-sm:justify-end max-sm:rounded-[24px] max-sm:py-2.5 sm:h-12 sm:rounded-full" : "h-12 rounded-full"}`}
            >
                <span className={`min-w-0 truncate text-[15px] font-semibold mr-1 ${shown.extra ? "max-sm:basis-full max-sm:pt-0.5 max-sm:pb-1" : ""}`}>{shown.message}</span>
                {shown.extra && (
                    <button
                        type="button"
                        onClick={() => {
                            shown.extra?.onClick();
                            setVisible(false);
                        }}
                        className="press shrink-0 h-9 px-3.5 rounded-full bg-white/12 text-[15px] font-semibold text-white cursor-pointer"
                    >
                        {shown.extra.label}
                    </button>
                )}
                {shown.action && (
                    <button
                        type="button"
                        onClick={() => {
                            shown.action?.onClick();
                            setVisible(false);
                        }}
                        className="press shrink-0 h-9 px-4 rounded-full bg-white/12 text-[15px] font-semibold text-[#4ADE80] cursor-pointer"
                    >
                        {shown.action.label}
                    </button>
                )}
            </div>
        </div>,
        document.body,
    );
}
