"use client";
import { useEffect, useState } from "react";
import { ExternalLink, Smartphone } from "lucide-react";

/**
 * Demo only: the bill link as a QR code, so someone trying the app can open the parent's page on
 * their own phone ("I've paid" → screenshot) while the owner side stays open here.
 */
export default function BillLinkQR({ token }: { token: string }) {
    const [src, setSrc] = useState<string | null>(null);
    // the page this app is served from, so the phone opens the same deployment
    const url = typeof window !== "undefined" ? `${window.location.origin}/b/${token}` : `/b/${token}`;

    useEffect(() => {
        let alive = true;
        import("qrcode")
            .then((QR) => QR.toDataURL(url, { width: 320, margin: 1, color: { dark: "#0B0B0B", light: "#FFFFFF" } }))
            .then((d) => alive && setSrc(d))
            .catch(() => alive && setSrc(null));
        return () => {
            alive = false;
        };
    }, [url]);

    return (
        <div className="rounded-[22px] bg-sky p-4 flex items-center gap-4">
            <span className="size-[104px] shrink-0 rounded-[16px] bg-white p-1.5 flex items-center justify-center">
                {/* eslint-disable-next-line @next/next/no-img-element -- a data: URL made in the browser */}
                {src ? <img src={src} alt="QR code of the bill link" className="w-full h-full object-contain" /> : <Smartphone size={28} strokeWidth={1.6} className="text-ink/40" />}
            </span>
            <span className="min-w-0">
                <span className="block text-[15px] font-bold">Open on your phone</span>
                <span className="block mt-0.5 text-[13px] leading-snug text-ink/70">Scan to see the bill as your customer does, then tap &ldquo;I&apos;ve paid&rdquo;.</span>
                <a href={`/b/${token}`} target="_blank" rel="noopener noreferrer" className="press mt-2 h-9 px-3.5 rounded-full bg-white text-[13px] font-semibold inline-flex items-center gap-1.5">
                    <ExternalLink size={14} strokeWidth={2} /> Open here
                </a>
            </span>
        </div>
    );
}
