import type { BillMethod, BillView } from "@/components/BillCard";

/** Tokens are short random ids; anything else is not worth asking the database about. */
export function looksLikeToken(token: string) {
    return /^[A-Za-z0-9_-]{4,64}$/.test(token);
}

type Raw = Record<string, unknown> | null;

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v : null);
const num = (v: unknown) => (v == null || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));

/** Turns what public_bill() returns into a BillView, or null if it isn't a bill. */
export function toBillView(raw: Raw): BillView | null {
    if (!raw || typeof raw !== "object") return null;
    const bill = (raw.bill ?? raw) as Record<string, unknown>;
    const business = (raw.business ?? {}) as Record<string, unknown>;
    const customer = (raw.customer ?? {}) as Record<string, unknown>;
    const methodsRaw = (Array.isArray(raw.methods) ? raw.methods : Array.isArray(raw.payment_methods) ? raw.payment_methods : []) as Record<string, unknown>[];

    const month = str(bill.month)?.slice(0, 10);
    const amount = Number(bill.amount);
    if (!month || !/^\d{4}-\d{2}-\d{2}$/.test(month) || !Number.isFinite(amount)) return null;

    return {
        business: {
            name: str(business.name) ?? "Your school",
            whatsapp: str(business.whatsapp),
            due_day: Number(business.due_day) || 5,
            show_qr: business.show_qr === true,
            is_demo: business.is_demo === true,
        },
        customerName: str(customer.name) ?? str(bill.customer_name) ?? "",
        month: `${month.slice(0, 7)}-01`,
        amount,
        status: bill.status === "paid" ? "paid" : "pending",
        paidAt: str(bill.paid_at),
        paidVia: str(bill.paid_via),
        createdAt: str(bill.created_at),
        claimedAt: str(bill.claimed_at),
        claimVia: str(bill.claim_via),
        claimRejectedAt: str(bill.claim_rejected_at),
        type: str(business.type),
        planName: str(customer.plan),
        paidUntil: str(customer.paid_until)?.slice(0, 10) ?? null,
        details: customer.details && typeof customer.details === "object" ? (customer.details as Record<string, unknown>) : null,
        breakdown: bill.breakdown && typeof bill.breakdown === "object" ? (bill.breakdown as BillView["breakdown"]) : null,
        periodEnd: str(bill.period_end),
        paidAmount: num(bill.paid_amount),
        discount: num(bill.discount),
        extras: Array.isArray(bill.extras) ? (bill.extras as { label?: unknown; amount?: unknown }[]).filter((x) => typeof x?.label === "string" && Number.isFinite(Number(x.amount))).map((x) => ({ label: x.label as string, amount: Number(x.amount) })) : null,
        methods: methodsRaw.map(
            (m): BillMethod => ({
                kind: str(m.kind) ?? "other",
                title: str(m.title),
                number: str(m.number),
                is_default: m.is_default === true,
                qr_url: str(m.qr_url),
            }),
        ),
    };
}

/** Calls public_bill(t) as an anonymous visitor. Never cached: the status changes when they pay. */
export async function fetchPublicBill(token: string): Promise<BillView | null> {
    if (!looksLikeToken(token)) return null;
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) return null;
    try {
        const res = await fetch(`${url}/rest/v1/rpc/public_bill`, {
            method: "POST",
            headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
            body: JSON.stringify({ t: token }),
            cache: "no-store",
        });
        if (!res.ok) return null;
        return toBillView((await res.json()) as Raw);
    } catch {
        return null;
    }
}
