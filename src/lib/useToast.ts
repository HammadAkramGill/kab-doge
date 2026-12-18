"use client";
import { useCallback, useRef, useState } from "react";
import type { ToastData } from "@/components/Toast";

/** State for one <Toast>: show("Saved") or show("Marked paid", { label: "Undo", onClick }). */
export function useToast() {
    const count = useRef(0);
    const [toast, setToast] = useState<ToastData | null>(null);
    const show = useCallback((message: string, action?: ToastData["action"]) => {
        count.current += 1;
        setToast({ id: count.current, message, action });
    }, []);
    const clear = useCallback(() => setToast(null), []);
    return { toast, show, clear };
}
