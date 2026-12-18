/** Copies text. Resolves false if the browser wouldn't allow it. */
export async function copyText(text: string) {
    try {
        await navigator.clipboard.writeText(text);
        return true;
    } catch {
        // older browsers / no permission: the textarea trick
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand("copy");
        ta.remove();
        return ok;
    }
}

/**
 * Opens the phone's share sheet; without one, copies "text\nurl".
 * Resolves "shared", "copied", "cancelled" or "failed".
 */
export async function shareOrCopy({ title, text, url }: { title: string; text: string; url: string }) {
    if (typeof navigator.share === "function") {
        try {
            await navigator.share({ title, text, url });
            return "shared" as const;
        } catch (e) {
            if (e instanceof DOMException && e.name === "AbortError") return "cancelled" as const;
        }
    }
    return (await copyText(`${text}\n${url}`)) ? ("copied" as const) : ("failed" as const);
}
