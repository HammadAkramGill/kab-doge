"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { useBusiness } from "@/lib/business";
import { logActivity } from "@/lib/activity";
import { supabase } from "@/lib/supabase";
import { formatRs, monthStart } from "@/lib/bills";
import { useType } from "@/lib/useType";
import { usePlans } from "@/lib/plans";
import CustomerFields, { draftAmount, draftFrom, draftToPatch, type Draft } from "@/components/CustomerFields";
import StartBillingChoice, { billFrom, type StartChoice } from "@/components/StartBillingChoice";

export default function NewCustomerPage() {
    const router = useRouter();
    const { business } = useBusiness();
    const t = useType();
    const { plans } = usePlans();
    const settings = business?.settings;
    const [draft, setDraft] = useState<Draft>(() => draftFrom());
    const [start, setStart] = useState<StartChoice>("this");
    const [month] = useState(() => monthStart());
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);

    const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
    const amount = draftAmount(t, draft, plans, settings);

    async function submit(e: React.FormEvent) {
        e.preventDefault();
        if (busy || !business) return;
        setError("");
        const checked = draftToPatch(t, draft, plans, settings);
        if ("error" in checked) return setError(checked.error);
        const row = checked.patch;

        setBusy(true);
        try {
            const { data, error } = await supabase
                .from("customers")
                .insert({ ...row, business_id: business.id, bill_from: billFrom(start, month) })
                .select("id")
                .single();
            if (error || !data) {
                setError(`Couldn't save this ${t.person.toLowerCase()}. Try again.`);
                return;
            }
            // This month's bill, unless billing starts next month. If this fails, the list creates it on load anyway.
            if (start === "this")
                await supabase
                    .from("bills")
                    .upsert(
                        { business_id: business.id, customer_id: data.id, month, amount: row.monthly_fee },
                        { onConflict: "customer_id,month", ignoreDuplicates: true },
                    );
            logActivity("customer_added", { customer: { id: data.id, name: row.name, business_id: business.id, monthly_fee: row.monthly_fee } });
            setDraft(draftFrom()); // the page stays mounted in the background, so start fresh next time
            setStart("this");
            router.replace(`/customers?added=${data.id}`);
        } catch {
            setError("Can't reach the server. Check your internet.");
        } finally {
            setBusy(false);
        }
    }

    return (
        <main className="px-5 pt-[calc(env(safe-area-inset-top)+16px)] lg:pt-10">
            <header className="in flex items-center gap-3">
                <Link href="/customers" aria-label={`Back to ${t.people.toLowerCase()}`} className="press size-11 rounded-full bg-mist flex items-center justify-center">
                    <ChevronLeft size={22} strokeWidth={1.9} />
                </Link>
                <h1 className="text-[28px] lg:text-[34px] font-bold tracking-[-1.2px]">Add {t.person.toLowerCase()}</h1>
            </header>

            <form onSubmit={submit} noValidate className="in mt-7 lg:mt-9 max-w-lg flex flex-col gap-6" style={{ animationDelay: "60ms" }}>
                <CustomerFields t={t} draft={draft} set={set} plans={plans} settings={settings} quickChips />

                <StartBillingChoice value={start} onChange={setStart} month={month} />

                {error && (
                    <p role="alert" className="-mt-2 text-sm font-medium text-late">
                        {error}
                    </p>
                )}

                <button
                    type="submit"
                    disabled={busy}
                    className="press h-14 lg:w-fit lg:px-10 rounded-full bg-ink text-white text-base font-semibold cursor-pointer disabled:cursor-default"
                >
                    {busy ? "…" : Number.isInteger(amount) && amount > 0 ? `Save · ${formatRs(amount)}${t.plans ? "" : " a month"}` : `Save ${t.person.toLowerCase()}`}
                </button>
            </form>
        </main>
    );
}
