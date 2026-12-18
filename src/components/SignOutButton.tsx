"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { supabase } from "@/lib/supabase";

export default function SignOutButton() {
    const router = useRouter();
    const [busy, setBusy] = useState(false);

    async function signOut() {
        if (busy) return;
        setBusy(true);
        try {
            await supabase.auth.signOut();
            router.replace("/login");
        } finally {
            setBusy(false);
        }
    }

    return (
        <button
            type="button"
            onClick={signOut}
            disabled={busy}
            className="press h-14 w-full lg:w-auto lg:px-8 rounded-full bg-ink text-white text-base font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:cursor-default"
        >
            {busy ? "…" : <><LogOut size={18} strokeWidth={2} /> Sign out</>}
        </button>
    );
}
