"use client";
import { useEffect, useState } from "react";
import { Share, SquarePlus } from "lucide-react";
import Sheet from "./Sheet";
import { isIosSafari, isStandalone } from "@/lib/install";

const KEY = "kd_a2hs_hint";

/** Once, on an iPhone in Safari: how to add the app to the Home Screen. */
export default function InstallHint() {
    const [open, setOpen] = useState(false);

    useEffect(() => {
        if (!isIosSafari() || isStandalone()) return;
        try {
            if (localStorage.getItem(KEY)) return;
        } catch {
            return;
        }
        // not straight away: let them see the app first
        const t = setTimeout(() => setOpen(true), 2500);
        return () => clearTimeout(t);
    }, []);

    function done() {
        try {
            localStorage.setItem(KEY, "1");
        } catch {
            // private mode: it may show again, that's all
        }
        setOpen(false);
    }

    if (!open) return null;
    return (
        <Sheet onClose={done} title="Add Kab Doge? to your Home Screen" subtitle="Opens like an app, full screen, one tap away." lg="dialog">
            {(close) => (
                <div className="flex flex-col gap-4">
                    <ol className="flex flex-col gap-2">
                        <li className="flex items-center gap-3 rounded-[18px] bg-mist px-4 py-3 text-[15px]">
                            <span className="size-9 shrink-0 rounded-full bg-white flex items-center justify-center">
                                <Share size={18} strokeWidth={2} />
                            </span>
                            <span>
                                Tap <b className="font-semibold">Share</b> in Safari&apos;s toolbar
                            </span>
                        </li>
                        <li className="flex items-center gap-3 rounded-[18px] bg-mist px-4 py-3 text-[15px]">
                            <span className="size-9 shrink-0 rounded-full bg-white flex items-center justify-center">
                                <SquarePlus size={18} strokeWidth={2} />
                            </span>
                            <span>
                                Then <b className="font-semibold">Add to Home Screen</b>
                            </span>
                        </li>
                    </ol>
                    <button type="button" onClick={close} className="press h-13 rounded-full bg-ink text-white text-base font-semibold cursor-pointer">
                        Got it
                    </button>
                </div>
            )}
        </Sheet>
    );
}
