import { cache, Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import Logo from "@/components/Logo";
import PublicBill from "@/components/PublicBill";
import { fetchPublicBill } from "@/lib/public-bill";
import { formatRs, monthLabel } from "@/lib/bills-format";
import { paidUpLines } from "@/lib/bill-lines";
import { SITE_URL } from "@/lib/site";

type Props = { params: Promise<{ token: string }> };

// metadata and the page share one database call per request
const getBill = cache(fetchPublicBill);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    const { token } = await params;
    const view = await getBill(token);
    if (!view) return { title: "Bill not found · Kab Doge?", robots: { index: false, follow: false } };

    const soFar = paidUpLines(view);
    const title = `Fee bill – ${view.business.name}`;
    const month = monthLabel(view.month, { month: "long", year: "numeric" });
    const description = [view.customerName, `${month} fee`, formatRs(view.amount), view.status === "paid" ? "Paid" : soFar ? [soFar.paid, soFar.added].filter(Boolean).join(" · ") : "Tap to see how to pay"]
        .filter(Boolean)
        .join(" · ");
    // the bill itself as the preview picture (WhatsApp, iMessage)
    const image = { url: `/b/${token}/image`, width: 1080, height: 1350, alt: `${title}: ${description}` };
    return {
        metadataBase: new URL(SITE_URL),
        title,
        description,
        // a private link for one customer: never in search results
        robots: { index: false, follow: false },
        openGraph: { title, description, siteName: view.business.name, type: "website", images: [image] },
        twitter: { card: "summary_large_image", title, description, images: [image.url] },
    };
}

export default function BillPage({ params }: Props) {
    return (
        <Suspense fallback={<Loading />}>
            <Bill params={params} />
        </Suspense>
    );
}

async function Bill({ params }: Props) {
    const { token } = await params;
    const view = await getBill(token);
    return view ? <PublicBill view={view} token={token} /> : <Invalid />;
}

function Loading() {
    return (
        <div className="min-h-dvh flex items-center justify-center" role="status" aria-label="Loading your bill">
            <span className="pulse size-16 rounded-full bg-mist flex items-center justify-center">
                <Logo size={36} />
            </span>
        </div>
    );
}

function Invalid() {
    return (
        <main className="min-h-dvh w-full max-w-md mx-auto px-5 flex flex-col items-center justify-center text-center">
            <span className="in size-16 rounded-full bg-mist flex items-center justify-center">
                <Logo size={36} />
            </span>
            <h1 className="in mt-6 text-[28px] leading-tight font-bold tracking-[-1px]" style={{ animationDelay: "20ms" }}>
                This bill link isn&apos;t valid
            </h1>
            <p className="in mt-2 text-[16px] text-muted max-w-[300px]" style={{ animationDelay: "30ms" }}>
                It may have been typed wrong or cut short. Ask whoever sent it to share it again.
            </p>
            <Link href="/" className="in mt-10 text-[13px] font-semibold text-muted" style={{ animationDelay: "50ms" }}>
                Sent with <span className="text-ink">Kab Doge?</span>
            </Link>
        </main>
    );
}
