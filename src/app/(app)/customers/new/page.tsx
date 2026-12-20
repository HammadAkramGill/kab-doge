"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, ChevronLeft, MessageCircle } from "lucide-react";
import { useBusiness } from "@/lib/business";
import { logActivity } from "@/lib/activity";
import { supabase } from "@/lib/supabase";
import { formatRs, monthStart, type Bill, type Customer } from "@/lib/bills";
import { waMessageLink } from "@/lib/reminder";
import { welcomeFor } from "@/lib/templates";
import { useType } from "@/lib/useType";
import { usePlans } from "@/lib/plans";
import { refreshBills } from "@/lib/useBills";
import { useEntrance } from "@/lib/useEntrance";
import CustomerFields, { draftAmount, draftFrom, draftToPatch, type Draft } from "@/components/CustomerFields";
import StartBillingChoice, { billFrom, type StartChoice } from "@/components/StartBillingChoice";
import Busy from "@/components/Busy";

export default function NewCustomerPage() {
    const router = useRouter();
    const { business } = useBusiness();
    const t = useType();
    const { plans } = usePlans();
    const settings = business?.settings;
    const still = useEntrance("new");
    const fresh = () => ({ ...draftFrom(), firstCharge: t.key === "tuition" && settings?.admission_fee ? String(settings.admission_fee) : "" });
    const [draft, setDraft] = useState<Draft>(fresh);
    const [start, setStart] = useState<StartChoice>("this");
    const [month] = useState(() => monthStart());
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);
    // after saving: who was added, so the owner can send a welcome
    const [added, setAdded] = useState<{ customer: Customer; bill: Bill | null; fee: number; planName: string | null } | null>(null);

    const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
    const amount = draftAmount(t, draft, plans, settings) - (Number(draft.discount) || 0);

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
            // their first bill, by the business's rules (none if billing starts next month);
            // if this fails, the list makes it on load anyway
            // (and the lists already have both when the owner gets back to them)
            await refreshBills(business).catch(() => {});
            logActivity("customer_added", { customer: { id: data.id, name: row.name, business_id: business.id, monthly_fee: row.monthly_fee } });
            // the saved row and its first bill, for the welcome message (a failed read only skips it)
            const [{ data: saved }, { data: first }] = await Promise.all([
                supabase.from("customers").select("*").eq("id", data.id).maybeSingle(),
                supabase.from("bills").select("*").eq("customer_id", data.id).order("month").limit(1).maybeSingle(),
            ]);
            const fee = amount > 0 ? amount : 0;
            if (!saved) return finish(data.id);
            setAdded({ customer: saved as Customer, bill: (first as Bill | null) ?? null, fee, planName: plans?.find((p) => p.id === row.plan_id)?.name ?? null });
        } catch {
            setError("Can't reach the server. Check your internet.");
        } finally {
            setBusy(false);
        }
    }

    // back to the list with the new row highlighted; the page stays mounted in the background, so start fresh
    function finish(id: string) {
        setDraft(fresh());
        setStart("this");
        setAdded(null);
        router.replace(`/customers?added=${id}`);
    }

    function another() {
        setDraft(fresh());
        setStart("this");
        setAdded(null);
    }

    if (added && business) {
        const { customer, bill, fee, planName } = added;
        const message = welcomeFor(business, customer, bill, fee, planName);
        const wa = waMessageLink(customer.phone, message);
        return (
            <main className="px-5 pt-[calc(var(--sat)+16px)] lg:pt-10">
                <section className="in max-w-lg mx-auto lg:mx-0 pt-8 lg:pt-4" aria-live="polite">
                    <span className="size-16 rounded-[22px] bg-mint text-paid flex items-center justify-center">
                        <Check size={30} strokeWidth={2.6} aria-hidden />
                    </span>
                    <h1 className="mt-5 text-[28px] lg:text-[34px] font-bold tracking-[-1.2px] leading-[1.1]">{customer.name} added</h1>
                    <p className="mt-2 text-[15px] text-muted">
                        {bill ? `Their first ${t.charge.toLowerCase()} of ${formatRs(bill.amount)} is ready.` : "Billing starts next month."}
                    </p>

                    <div className="mt-7 rounded-[22px] bg-[#EFEAE2] p-4">
                        <p className="text-[12px] font-semibold text-muted">Welcome message</p>
                        <p className="selectable mt-2 rounded-[16px] rounded-tl-[4px] bg-white px-3.5 py-2.5 text-[15px] leading-[21px] whitespace-pre-wrap break-words shadow-[0_1px_1px_rgba(0,0,0,.08)]">{message}</p>
                    </div>

                    {wa ? (
                        <a
                            href={wa}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="press mt-6 h-14 w-full rounded-full bg-[#188846] text-white text-base font-semibold flex items-center justify-center gap-2"
                        >
                            <MessageCircle size={20} strokeWidth={2.2} aria-hidden />
                            Send welcome on WhatsApp
                        </a>
                    ) : (
                        <p className="mt-6 text-[14px] text-muted">No phone number saved, so there&apos;s no one to send a welcome to. You can add one later.</p>
                    )}
                    <div className="mt-3 grid grid-cols-2 gap-3">
                        <button type="button" onClick={another} className="press h-12 rounded-full bg-mist text-[15px] font-semibold cursor-pointer">
                            Add another
                        </button>
                        <button type="button" onClick={() => finish(customer.id)} className="press h-12 rounded-full bg-ink text-white text-[15px] font-semibold cursor-pointer">
                            Done
                        </button>
                    </div>
                    <p className="mt-4 text-[13px] text-muted">Change this text in Settings › Messages.</p>
                </section>
            </main>
        );
    }

    return (
        <main data-still={still} className="px-5 pt-[calc(var(--sat)+16px)] lg:pt-10">
            <header className="in flex items-center gap-3">
                <Link href="/customers" aria-label={`Back to ${t.people.toLowerCase()}`} className="press size-11 rounded-full bg-mist flex items-center justify-center">
                    <ChevronLeft size={22} strokeWidth={1.9} />
                </Link>
                <h1 className="text-[28px] lg:text-[34px] font-bold tracking-[-1.2px]">Add {t.person.toLowerCase()}</h1>
            </header>

            <form onSubmit={submit} noValidate className="in mt-7 lg:mt-9 max-w-lg flex flex-col gap-6" style={{ animationDelay: "70ms" }}>
                <CustomerFields t={t} draft={draft} set={set} plans={plans} settings={settings} quickChips firstCharge />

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
                    {busy ? <Busy>Saving</Busy> : Number.isInteger(amount) && amount > 0 ? `Save · ${formatRs(amount)}${t.plans ? "" : " a month"}` : `Save ${t.person.toLowerCase()}`}
                </button>
            </form>
        </main>
    );
}
