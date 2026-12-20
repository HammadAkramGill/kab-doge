"use client";
import { useEffect, type RefObject } from "react";

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** open dialogs, newest last: only the top one handles Tab */
const stack: HTMLElement[] = [];

function focusables(box: HTMLElement) {
    return [...box.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => !el.closest("[inert]") && (el.offsetParent !== null || el === document.activeElement));
}

/**
 * For dialogs: moves focus inside when it opens, keeps Tab and Shift+Tab inside, and puts focus
 * back on whatever opened it when it closes.
 */
export function useFocusTrap(ref: RefObject<HTMLElement | null>, active = true) {
    useEffect(() => {
        const box = ref.current;
        if (!active || !box) return;
        const opener = document.activeElement as HTMLElement | null;
        stack.push(box);

        // the dialog itself (give it tabIndex={-1}): screen readers read its title, and phones
        // don't pop the keyboard up for a text field; Tab goes on to the first control
        // once it has slid in: focusing lays the page out, which would hold up the first frames
        const t = setTimeout(() => {
            if (!box.contains(document.activeElement)) box.focus({ preventScroll: true });
        }, 360);

        function onKey(e: KeyboardEvent) {
            if (e.key !== "Tab" || !box || stack[stack.length - 1] !== box) return;
            const els = focusables(box);
            if (!els.length) {
                e.preventDefault();
                return;
            }
            const first = els[0];
            const last = els[els.length - 1];
            const at = document.activeElement;
            if (e.shiftKey && (at === first || at === box || !box.contains(at))) {
                e.preventDefault();
                last.focus();
            } else if (!e.shiftKey && (at === last || !box.contains(at))) {
                e.preventDefault();
                first.focus();
            }
        }
        document.addEventListener("keydown", onKey);

        return () => {
            clearTimeout(t);
            document.removeEventListener("keydown", onKey);
            stack.splice(stack.indexOf(box), 1);
            if (opener?.isConnected) opener.focus({ preventScroll: true });
        };
    }, [ref, active]);
}
