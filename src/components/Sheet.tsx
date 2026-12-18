"use client";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { useFocusTrap } from "@/lib/useFocusTrap";

type Props = {
    /** Called after the closing slide has finished. */
    onClose: () => void;
    title: React.ReactNode;
    /** Shown under the title. */
    subtitle?: React.ReactNode;
    /** lg: "panel" = 420px from the right, "dialog" = centred card. Phone is always a bottom sheet. */
    lg?: "panel" | "dialog";
    /** Gets `close`, which slides the sheet away before calling onClose. */
    children: (close: () => void) => React.ReactNode;
};

/** Bottom sheet on the phone (drag the handle down to close), right panel or centred dialog on lg. */
export default function Sheet({ onClose, title, subtitle, lg = "panel", children }: Props) {
    const [shown, setShown] = useState(false);
    const [dragY, setDragY] = useState(0);
    const [dragging, setDragging] = useState(false);
    const dragStart = useRef<number | null>(null);
    const [closing, setClosing] = useState(false);
    const box = useRef<HTMLDivElement>(null);
    const titleId = useId();
    // focus goes in when it opens and back to the opener when it closes; Tab stays inside
    useFocusTrap(box);
    const onCloseRef = useRef(onClose);
    useEffect(() => {
        onCloseRef.current = onClose;
    });

    useEffect(() => {
        const raf = requestAnimationFrame(() => setShown(true));
        return () => cancelAnimationFrame(raf);
    }, []);

    const close = () => setClosing(true);

    // slide away, then tell the parent
    useEffect(() => {
        if (!closing) return;
        const t = setTimeout(() => onCloseRef.current(), 450);
        return () => clearTimeout(t);
    }, [closing]);

    // Escape closes; the page behind doesn't scroll while open
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
        window.addEventListener("keydown", onKey);
        const prev = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        return () => {
            window.removeEventListener("keydown", onKey);
            document.body.style.overflow = prev;
        };
    }, []);

    function onPointerDown(e: React.PointerEvent) {
        dragStart.current = e.clientY;
        setDragging(true);
        (e.target as HTMLElement).setPointerCapture(e.pointerId);
    }
    function onPointerMove(e: React.PointerEvent) {
        if (dragStart.current === null) return;
        setDragY(Math.max(0, e.clientY - dragStart.current));
    }
    function onPointerUp() {
        if (dragStart.current === null) return;
        dragStart.current = null;
        setDragging(false);
        if (dragY > 110) close();
        setDragY(0);
    }

    const visible = shown && !closing;
    const place =
        lg === "panel"
            ? `lg:inset-x-auto lg:right-0 lg:top-0 lg:max-h-none lg:w-[420px] lg:rounded-none lg:rounded-l-[30px] ${visible ? "lg:translate-x-0" : "lg:translate-y-0 lg:translate-x-full"}`
            : `lg:inset-x-auto lg:bottom-auto lg:top-1/2 lg:left-1/2 lg:w-[460px] lg:max-h-[min(760px,90dvh)] lg:rounded-[30px] lg:-translate-x-1/2 lg:-translate-y-1/2 lg:transition-[opacity,scale] ${visible ? "lg:opacity-100 lg:scale-100" : "lg:opacity-0 lg:scale-95"}`;

    // into <body>, so no parent's stacking (or the tab bar) can sit on top of it
    return createPortal(
        <>
            <div
                aria-hidden
                onClick={close}
                className={`fixed inset-0 z-[60] bg-black/30 transition-opacity duration-500 ease-ios ${visible ? "opacity-100" : "opacity-0"}`}
            />
            <div
                ref={box}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                tabIndex={-1}
                className={`fixed z-[60] inset-x-0 bottom-0 max-h-[90dvh] flex flex-col outline-none rounded-t-[30px] bg-white shadow-[0_-20px_50px_-20px_rgba(0,0,0,.35)] ${dragging ? "" : "transition-[translate] duration-500 ease-ios"} ${visible ? "translate-y-0" : "translate-y-full"} ${place}`}
                style={dragY ? { transform: `translateY(${dragY}px)` } : undefined}
            >
                <div
                    className="lg:hidden h-7 shrink-0 flex justify-center pt-2.5 touch-none cursor-grab"
                    onPointerDown={onPointerDown}
                    onPointerMove={onPointerMove}
                    onPointerUp={onPointerUp}
                    onPointerCancel={onPointerUp}
                >
                    <span className="w-10 h-1.5 rounded-full bg-line" />
                </div>
                <div className="shrink-0 px-5 lg:px-7 lg:pt-7 pb-3 flex items-start gap-3">
                    <div className="flex-1 min-w-0">
                        <h2 id={titleId} className="text-[22px] leading-tight font-bold tracking-tight">{title}</h2>
                        {subtitle && <div className="mt-0.5 text-[15px] text-muted">{subtitle}</div>}
                    </div>
                    <button onClick={close} aria-label="Close" className="press size-10 shrink-0 rounded-full bg-mist flex items-center justify-center cursor-pointer">
                        <X size={19} strokeWidth={1.9} />
                    </button>
                </div>
                <div className="overflow-y-auto overscroll-contain px-5 lg:px-7 pb-[max(env(safe-area-inset-bottom),24px)] lg:pb-7">{children(close)}</div>
            </div>
        </>,
        document.body,
    );
}
