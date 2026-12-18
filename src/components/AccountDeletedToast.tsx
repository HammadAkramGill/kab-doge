"use client";
import { useEffect } from "react";
import Toast from "./Toast";
import { useToast } from "@/lib/useToast";

/** "/?deleted=1" after Delete my account: says so once, then tidies the address. */
export default function AccountDeletedToast() {
    const { toast, show, clear } = useToast();
    useEffect(() => {
        const url = new URL(window.location.href);
        if (url.searchParams.get("deleted") !== "1") return;
        url.searchParams.delete("deleted");
        window.history.replaceState(null, "", url.pathname + url.search);
        show("Your account was deleted");
    }, [show]);
    return <Toast toast={toast} onDone={clear} plain />;
}
