import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { safeNext } from "@/lib/next-path";

/** Pages anyone can open. Every other matched path is an owner screen and needs a signed-in user. */
const PUBLIC_PATHS = ["/", "/login"];
/** Open to everyone, signed in or not. */
const OPEN_PATHS = ["/privacy", "/terms", "/demo"];

/**
 * Runs on the server before anything renders, so the app never flashes:
 * - signed out on an owner screen → "/" (Get started), with ?next= to come back after signing in
 * - signed in on "/" or "/login" → straight into the app
 */
export async function proxy(request: NextRequest) {
    let response = NextResponse.next({ request });

    const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
        cookies: {
            getAll() {
                return request.cookies.getAll();
            },
            // keep refreshed session cookies on both the request and the response
            setAll(cookiesToSet, headers) {
                cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
                response = NextResponse.next({ request });
                cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
                Object.entries(headers).forEach(([key, value]) => response.headers.set(key, value));
            },
        },
    });

    const {
        data: { user },
        error,
    } = await supabase.auth.getUser();
    const { pathname, searchParams } = request.nextUrl;

    if (OPEN_PATHS.includes(pathname)) return response;

    if (PUBLIC_PATHS.includes(pathname)) {
        if (!user) return response;
        return redirect(request, safeNext(searchParams.get("next")) ?? "/home", response);
    }

    if (user) return response;

    // Supabase couldn't be reached (network, timeout, 5xx), which isn't the same as signed out: an owner with a
    // session cookie isn't thrown out over it. The page's own check (AuthGate) still runs in the browser.
    const unreachable = !!error && (error.name === "AuthRetryableFetchError" || !error.status || error.status >= 500);
    const hasSession = request.cookies.getAll().some((c) => c.name.startsWith("sb-") && c.name.includes("auth-token"));
    if (unreachable && hasSession) return response;

    const back = new URLSearchParams(searchParams);
    back.delete("_rsc");
    const query = back.toString();
    return redirect(request, `/?next=${encodeURIComponent(pathname + (query ? `?${query}` : ""))}`, response);
}

/** Redirect, carrying over any session cookies Supabase refreshed on the way. */
function redirect(request: NextRequest, to: string, from: NextResponse) {
    const res = NextResponse.redirect(new URL(to, request.url));
    from.cookies.getAll().forEach((cookie) => res.cookies.set(cookie));
    return res;
}

export const config = {
    // everything except Next's files, images and other static files, the favicon, and the public bill page /b/…
    matcher: ["/((?!_next/static|_next/image|favicon\\.ico|icon$|apple-icon$|icons/|b/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|xml|webmanifest)$).*)"],
};
