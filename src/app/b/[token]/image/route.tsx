import { ImageResponse } from "next/og";
import type { BillMethod, BillView } from "@/components/BillCard";
import { fetchPublicBill } from "@/lib/public-bill";
import { billBadge, billDueDate, formatRs, paidViaLabel, shortDate } from "@/lib/bills-format";
import { displayNumber, kindInfo } from "@/lib/methods";
import { billFacts, billTitle, paidUpLines, partLine } from "@/lib/bill-lines";

const W = 1080;
const H = 1350;

const c = {
    ink: "#0B0B0B",
    muted: "#666666",
    line: "#E8E8E4",
    mist: "#F3F3F1",
    sky: "#DFF0F6",
    mint: "#E2F3DC",
    butter: "#FBF2C0",
    coral: "#FCE4DE",
    paid: "#1A7A43",
    late: "#B42318",
    due: "#7A5600",
};

const pill: Record<string, { bg: string; fg: string }> = {
    paid: { bg: c.mint, fg: c.paid },
    verify: { bg: c.sky, fg: c.ink },
    due: { bg: c.butter, fg: c.due },
    late: { bg: c.coral, fg: c.late },
};

const tile: Record<string, string> = { easypaisa: c.mint, jazzcash: c.coral, bank: c.sky, cash: c.butter };

// Inter from Google Fonts, kept for the life of the server; the built-in font if it can't be fetched
let fonts: Promise<{ name: string; data: ArrayBuffer; weight: 500 | 700 | 800; style: "normal" }[]> | null = null;
function loadFonts() {
    fonts ??= (async () => {
        const css = await (await fetch("https://fonts.googleapis.com/css2?family=Inter:wght@500;700;800")).text();
        const faces = [...css.matchAll(/font-weight: (\d+);\s*src: url\(([^)]+)\) format\('truetype'\)/g)];
        return Promise.all(
            faces.map(async ([, weight, url]) => ({
                name: "Inter",
                data: await (await fetch(url)).arrayBuffer(),
                weight: Number(weight) as 500 | 700 | 800,
                style: "normal" as const,
            })),
        );
    })().catch(() => {
        fonts = null; // try again next time
        return [];
    });
    return fonts;
}

/** The bill's QR as a data URL, only if it's a PNG or JPEG under 2 MB (the renderer can't read WebP). */
async function qrData(view: BillView) {
    if (!view.business.show_qr || view.status === "paid") return null;
    const url = [...view.methods].sort((a, b) => Number(b.is_default) - Number(a.is_default)).find((m) => m.qr_url)?.qr_url;
    if (!url) return null;
    try {
        const res = await fetch(url);
        const type = res.headers.get("content-type") ?? "";
        if (!res.ok || !/^image\/(png|jpeg)/.test(type)) return null;
        const buf = Buffer.from(await res.arrayBuffer());
        if (buf.length > 2 * 1024 * 1024) return null;
        return `data:${type.split(";")[0]};base64,${buf.toString("base64")}`;
    } catch {
        return null;
    }
}

/** The business's initials: "Ali Tuition Academy" → "AA". */
function monogram(name: string) {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "?";
}

function day(iso: string) {
    return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

/** The bill as a 1080×1350 PNG: for "Save bill", the owner's "Save as image", and link previews. */
export async function GET(_req: Request, ctx: { params: Promise<{ token: string }> }) {
    const { token } = await ctx.params;
    const view = await fetchPublicBill(token);
    if (!view) return new Response("This bill link isn't valid", { status: 404 });

    const [fontList, qr] = await Promise.all([loadFonts(), qrData(view)]);
    const asBill = {
        status: view.status,
        month: view.month,
        created_at: view.createdAt,
        claimed_at: view.claimedAt,
        claim_rejected_at: view.claimRejectedAt,
        paid_at: view.paidAt,
        breakdown: view.breakdown,
        period_end: view.periodEnd,
    };
    // class or route, plus a school break's two lines
    const facts = billFacts(view).slice(0, 3);
    const part = partLine(view);
    const badge = billBadge(asBill, view.business.due_day);
    // milk, paid before the month is over
    const soFar = badge.kind === "paid" ? paidUpLines(view) : null;
    // its strip takes two lines, so the facts give one up to stay on the picture
    if (soFar) facts.length = Math.min(facts.length, 1);
    const tone = pill[badge.kind];
    const dueDate = shortDate(billDueDate(asBill, view.business.due_day));
    const methods: BillMethod[] = [...view.methods]
        .sort((a, b) => Number(b.is_default) - Number(a.is_default))
        .filter((m) => m.kind !== "qr")
        .slice(0, qr ? 4 : 5);

    const statusLine =
        view.status === "paid"
            ? `Paid${view.paidAt ? ` on ${day(view.paidAt)}` : ""}${view.paidVia ? ` via ${paidViaLabel(view.paidVia)}` : ""}`
            : badge.kind === "verify"
              ? `Payment sent for checking${view.claimVia ? ` · ${paidViaLabel(view.claimVia)}` : ""}`
              : soFar
                ? soFar.paid
              : badge.kind === "late"
                ? `Was due on ${dueDate}`
                : `Due ${dueDate}`;
    const lineTone = badge.kind === "paid" ? { bg: c.mint, fg: c.paid } : badge.kind === "late" ? { bg: c.coral, fg: c.late } : badge.kind === "verify" ? { bg: c.sky, fg: c.ink } : { bg: c.butter, fg: c.due };

    const image = (
        <div style={{ width: W, height: H, display: "flex", flexDirection: "column", justifyContent: "center", background: c.mist, padding: 64, fontFamily: "Inter", color: c.ink }}>
            <div style={{ display: "flex", flexDirection: "column", background: "white", borderRadius: 56, border: `2px solid ${c.line}`, overflow: "hidden" }}>
                <div style={{ display: "flex", flexDirection: "column", padding: "56px 64px 56px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
                        <div style={{ width: 84, height: 84, borderRadius: 42, background: c.ink, color: "white", fontSize: 32, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center" }}>
                            {monogram(view.business.name)}
                        </div>
                        <div style={{ fontSize: 46, fontWeight: 700, letterSpacing: -1, maxWidth: 780, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{view.business.name}</div>
                    </div>

                    <div style={{ marginTop: 56, fontSize: 30, fontWeight: 500, color: c.muted }}>{billTitle(view)}</div>
                    <div style={{ marginTop: 6, fontSize: 54, fontWeight: 700, letterSpacing: -1.5, maxWidth: 820, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {view.customerName}
                    </div>
                    {facts.map((f) => (
                        <div key={f} style={{ marginTop: 6, fontSize: 28, lineHeight: 1.3, color: c.muted, maxWidth: 820 }}>
                            {f}
                        </div>
                    ))}

                    <div style={{ marginTop: 20, display: "flex", alignItems: "flex-end", justifyContent: "space-between" }}>
                        <div style={{ fontSize: 132, fontWeight: 800, letterSpacing: -6, lineHeight: 1 }}>{formatRs(view.amount)}</div>
                        <div style={{ marginBottom: 14, height: 56, padding: "0 26px", borderRadius: 28, background: tone.bg, color: tone.fg, fontSize: 28, fontWeight: 700, display: "flex", alignItems: "center", gap: 12 }}>
                            {badge.kind === "verify" && <div style={{ width: 12, height: 12, borderRadius: 6, background: c.ink }} />}
                            {badge.kind === "due" ? "Due" : badge.label}
                        </div>
                    </div>

                    <div style={{ marginTop: 36, display: "flex", alignItems: "center", gap: 18, background: lineTone.bg, color: lineTone.fg, borderRadius: 32, padding: "26px 32px", fontSize: 32, fontWeight: 700 }}>
                        {badge.kind === "paid" && (
                            <div style={{ width: 52, height: 52, borderRadius: 26, background: c.paid, display: "flex", alignItems: "center", justifyContent: "center" }}>
                                <svg width="28" height="28" viewBox="0 0 24 24">
                                    <path d="M5 12.5l4.5 4.5L19 7.5" stroke="white" strokeWidth="3.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
                                </svg>
                            </div>
                        )}
                        <div style={{ display: "flex", flexDirection: "column" }}>
                            <div>{part ?? statusLine}</div>
                            {soFar && <div style={{ marginTop: 4, fontSize: 25, fontWeight: 500, color: "rgba(11,11,11,.6)" }}>{soFar.added ?? soFar.final}</div>}
                        </div>
                    </div>
                </div>

                {view.status !== "paid" && badge.kind !== "verify" && (!soFar || soFar.added) && (methods.length > 0 || qr) && (
                    <div style={{ display: "flex", flexDirection: "column", borderTop: `2px solid ${c.line}`, padding: "44px 64px 56px" }}>
                        <div style={{ fontSize: 34, fontWeight: 700 }}>How to pay</div>
                        <div style={{ marginTop: 24, display: "flex", gap: 28 }}>
                            <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 16 }}>
                                {methods.map((m, i) => {
                                    const info = kindInfo(m.kind);
                                    const shown = displayNumber(m.kind, m.number);
                                    return (
                                        <div key={i} style={{ display: "flex", flexDirection: "column", background: tile[m.kind] ?? c.mist, borderRadius: 28, padding: "20px 28px" }}>
                                            <div style={{ fontSize: 22, fontWeight: 500, color: "rgba(11,11,11,.6)" }}>
                                                {`${info.label}${m.title && m.title !== info.label ? ` · ${m.title}` : ""}`}
                                            </div>
                                            <div style={{ marginTop: 4, fontSize: shown && shown.length > 18 ? 26 : 32, fontWeight: 700 }}>
                                                {shown || (m.kind === "cash" ? "Pay in person" : "Ask for details")}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                            {qr && (
                                <div style={{ width: 330, display: "flex", flexDirection: "column", alignItems: "center", background: c.mist, borderRadius: 32, padding: 22 }}>
                                    <div style={{ width: 286, height: 286, background: "white", borderRadius: 22, display: "flex", alignItems: "center", justifyContent: "center", padding: 14 }}>
                                        {/* eslint-disable-next-line @next/next/no-img-element -- rendered to PNG, not a page */}
                                        <img src={qr} width={258} height={258} style={{ objectFit: "contain" }} alt="" />
                                    </div>
                                    <div style={{ marginTop: 16, fontSize: 24, fontWeight: 700 }}>Scan to pay</div>
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </div>

            <div style={{ marginTop: 36, display: "flex", justifyContent: "space-between", fontSize: 26, fontWeight: 500, color: c.muted }}>
                <div style={{ display: "flex", maxWidth: 760, overflow: "hidden", whiteSpace: "nowrap" }}>
                    Sent by&nbsp;<span style={{ color: c.ink, fontWeight: 700 }}>{view.business.name}</span>&nbsp;· via Kab Doge?
                </div>
                <div style={{ display: "flex" }}>kabdoge.vercel.app</div>
            </div>
        </div>
    );

    return new ImageResponse(image, {
        width: W,
        height: H,
        fonts: fontList.length ? fontList : undefined,
        headers: { "Cache-Control": "public, max-age=60, s-maxage=60" },
    });
}
