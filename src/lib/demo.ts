import { supabase } from "./supabase";
import { deleteAccount } from "./account";
import type { Business } from "./business";
import type { TypeKey } from "./business-types";

/** The email of whoever is signed in with a real account ("" if it has none), or null. */
export async function realAccount() {
    const { data } = await supabase.auth.getSession();
    const user = data.session?.user;
    return user && !user.is_anonymous ? (user.email ?? "") : null;
}

/**
 * Leaves the current demo: a demo account is deleted with everything in it (the same as Delete my
 * account), so nothing is left behind; a real account is only signed out of this browser.
 */
export async function endDemo() {
    const {
        data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    if (!user.is_anonymous) {
        await supabase.auth.signOut({ scope: "local" });
        return;
    }
    const { data: biz } = await supabase.from("businesses").select("*").eq("owner_id", user.id).maybeSingle();
    const result = biz ? await deleteAccount(biz as Business) : (await supabase.rpc("delete_my_user", { dry_run: false })).error ? "failed" : "ok";
    // if deleting didn't work, the 24-hour clean-up removes it; this browser starts fresh either way
    if (result !== "ok") await supabase.auth.signOut({ scope: "local" }).catch(() => {});
}

export type DemoError = "disabled" | "failed";

/** A fresh demo of this type for this visitor: their own anonymous account, seeded. */
export async function startDemo(type: TypeKey): Promise<DemoError | null> {
    try {
        await endDemo();
        const { error } = await supabase.auth.signInAnonymously();
        if (error) return /anonymous sign-ins are disabled/i.test(error.message) ? "disabled" : "failed";
        const { seedDemo } = await import("./demo-seed");
        await seedDemo(type);
        return null;
    } catch {
        return "failed";
    }
}
