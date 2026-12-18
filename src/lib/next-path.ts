/** The ?next= path to return to after signing in, if it's a safe path inside this app. */
export function safeNext(raw: string | null | undefined) {
    if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) return null;
    return raw;
}
