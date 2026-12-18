"use client";
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { useFocusTrap } from "@/lib/useFocusTrap";

/** A picture full screen. Tap anywhere, Close or Escape to go back. */
export default function Lightbox({ src, alt, onClose }: { src: string; alt: string; onClose: () => void }) {
    const box = useRef<HTMLDivElement>(null);
    useFocusTrap(box);

    useEffect(() => {
        // capture first, so a sheet underneath doesn't close too
        const onKey = (e: KeyboardEvent) => {
            if (e.key !== "Escape") return;
            e.stopImmediatePropagation();
            onClose();
        };
        window.addEventListener("keydown", onKey, true);
        return () => window.removeEventListener("keydown", onKey, true);
    }, [onClose]);

    return createPortal(
        <div
            ref={box}
            role="dialog"
            aria-modal="true"
            aria-label={alt}
            tabIndex={-1}
            onClick={onClose}
            className="outline-none fixed inset-0 z-[80] bg-ink/85 flex items-center justify-center p-4 cursor-zoom-out"
        >
            {/* eslint-disable-next-line @next/next/no-img-element -- signed URL from private storage */}
            <img src={src} alt={alt} className="max-h-full max-w-full rounded-[18px] object-contain bg-white" />
            <button
                type="button"
                aria-label="Close"
                className="press absolute top-[calc(env(safe-area-inset-top)+16px)] right-4 size-11 rounded-full bg-white flex items-center justify-center cursor-pointer"
            >
                <X size={20} strokeWidth={2} />
            </button>
        </div>,
        document.body,
    );
}
