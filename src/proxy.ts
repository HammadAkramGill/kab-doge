import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { combineChunks, stringFromBase64URL } from "@supabase/ssr";

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL!;
/** Supabase's session cookie (split into .0, .1… when long) */
const COOKIE = `sb-${new URL(URL_).hostname.split(".")[0]}-auth-token`;
/** The longest a page may wait for Supabase. */
const PATIENCE = 3000;

/** Only checks tokens; it never holds a session. Kept between requests, and so are the public signing keys it fetches. */
const supabase = createClient(URL_, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(PATIENCE) }) },
});

/**
 * Runs before owner screens only (see the matcher): public pages and files are never held up here.
 * Signed out → "/" (Get started), with ?next= to come back after signing in.
 *
 * The token is checked here with Supabase's public key, without asking Supabase. An expired one is let through:
 * the browser refreshes it, and only the browser, because a token refreshed in two places at once signs the owner
 * out. The pages hold no data themselves; AuthGate and the database's own rules still apply.
 */
export async function proxy(request: NextRequest) {
    const session = await readSession(request);
    if (session && (session.expired || (await isGenuine(session.token)))) return NextResponse.next();

    const { pathname, searchParams } = request.nextUrl;
    const back = new URLSearchParams(searchParams);
    back.delete("_rsc");
    const query = back.toString();
    const res = NextResponse.redirect(new URL(`/?next=${encodeURIComponent(pathname + (query ? `?${query}` : ""))}`, request.url));
    // a cookie that isn't a real session would only send them round again
    for (const { name } of request.cookies.getAll()) if (name.startsWith(COOKIE)) res.cookies.delete(name);
    return res;
}

/** The access token in the cookie and whether it has run out; null if there's no usable session. */
async function readSession(request: NextRequest) {
    try {
        const raw = await combineChunks(COOKIE, (name) => request.cookies.get(name)?.value);
        if (!raw) return null;
        const session = JSON.parse(raw.startsWith("base64-") ? stringFromBase64URL(raw.slice(7)) : raw);
        const token: unknown = session?.access_token;
        if (typeof token !== "string" || !session.refresh_token) return null;
        const exp = Number(JSON.parse(stringFromBase64URL(token.split(".")[1])).exp);
        return { token, expired: !(exp * 1000 > Date.now() + 5000) };
    } catch {
        return null;
    }
}

/** True unless the token is definitely not ours. Supabase being slow or down is no reason to turn an owner away. */
async function isGenuine(token: string) {
    const check = supabase.auth.getClaims(token).then(
        ({ error }) => !error || !(error.name === "AuthInvalidJwtError" || (error.status !== undefined && error.status >= 400 && error.status < 500)),
        () => true,
    );
    return Promise.race([check, new Promise<boolean>((resolve) => setTimeout(() => resolve(true), PATIENCE))]);
}

export const config = {
    // Every screen except the public ones, so a new owner screen is protected without touching this. Left out:
    // "/" (.+ needs a character), the public pages (also as .rsc / .segments, how Next prefetches them), /b/…, /api/…,
    // Next's own files, icons, and anything that's a static file.
    matcher: [
        "/((?!(?:index|login|demo|setup|privacy|terms|icon|apple-icon|b|api|icons|_next)(?:$|[./])|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico|txt|xml|json|js|css|map|woff|woff2|webmanifest)$).+)",
    ],
};
