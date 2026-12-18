"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { useBusiness } from "@/lib/business";
import { logActivity } from "@/lib/activity";
import { supabase } from "@/lib/supabase";
import { formatRs, monthStart } from "@/lib/bills";
import { normalizePhone } from "@/lib/phone";
import StartBillingChoice, { billFrom, type StartChoice } from "@/components/StartBillingChoice";

const quickFees = [1500, 2000, 3000, 5000];
const field = "h-14 w-full rounded-[18px] bg-mist px-4 text-base outline-none ring-ink/80 focus:ring-2 placeholder:text-[#A3A3A0]";

export default function NewCustomerPage() {
    const router = useRouter();
    const { business } = useBusiness();
    const [name, setName] = useState("");
    const [phone, setPhone] = useState("");
    const [note, setNote] = useState("");
    const [feeChip, setFeeChip] = useState<number | null>(null);
    const [feeText, setFeeText] = useState("");
    const [start, setStart] = useState<StartChoice>("this");
    const [month] = useState(() => monthStart());
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);

    const fee = feeChip ?? (feeText ? Number(feeText) : NaN);

    function reset() {
        setName("");
        setPhone("");
        setNote("");
        setFeeChip(null);
        setFeeText("");
        setStart("this");
        setError("");
    }

    async function submit(e: React.FormEvent) {
        e.preventDefault();
        if (busy || !business) return;
        setError("");
        if (!name.trim()) return setError("Add the customer's name.");
        if (!Number.isInteger(fee) || fee <= 0) return setError("Pick or type the monthly fee.");
        if (fee > 1_000_000) return setError("That fee looks too big. Check the amount.");
        const cleanPhone = phone.trim() ? normalizePhone(phone) : null;
        if (phone.trim() && !cleanPhone) return setError("Enter a mobile number like 0300 1234567, or leave it empty.");

        setBusy(true);
        try {
            const { data, error } = await supabase
                .from("customers")
                .insert({
                    business_id: business.id,
                    name: name.trim(),
                    phone: cleanPhone,
                    note: note.trim() || null,
                    monthly_fee: fee,
                    bill_from: billFrom(start, month),
                })
                .select("id")
                .single();
            if (error || !data) {
                setError("Couldn't save this customer. Try again.");
                return;
            }
            // This month's bill, unless billing starts next month. If this fails, the list creates it on load anyway.
            if (start === "this")
                await supabase
                    .from("bills")
                    .upsert(
                        { business_id: business.id, customer_id: data.id, month, amount: fee },
                        { onConflict: "customer_id,month", ignoreDuplicates: true },
                    );
            logActivity("customer_added", { customer: { id: data.id, name: name.trim(), business_id: business.id, monthly_fee: fee } });
            reset(); // the page stays mounted in the background, so start fresh next time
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
                <Link href="/customers" aria-label="Back to customers" className="press size-11 rounded-full bg-mist flex items-center justify-center">
                    <ChevronLeft size={22} strokeWidth={1.9} />
                </Link>
                <h1 className="text-[28px] lg:text-[34px] font-bold tracking-[-1.2px]">Add customer</h1>
            </header>

            <form onSubmit={submit} noValidate className="in mt-7 lg:mt-9 max-w-lg flex flex-col gap-6" style={{ animationDelay: "60ms" }}>
                <label className="flex flex-col gap-1.5">
                    <span className="text-sm font-semibold">Name</span>
                    <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Zainab Iqbal" autoComplete="off" className={field} />
                </label>

                <label className="flex flex-col gap-1.5">
                    <span className="text-sm font-semibold">
                        Phone <span className="font-normal text-muted">· for WhatsApp reminders</span>
                    </span>
                    <input
                        type="tel"
                        inputMode="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="03xx xxxxxxx"
                        autoComplete="off"
                        className={`${field} tabular-nums`}
                    />
                </label>

                <label className="flex flex-col gap-1.5">
                    <span className="text-sm font-semibold">
                        Note <span className="font-normal text-muted">· optional</span>
                    </span>
                    <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Class 7 · Maths" autoComplete="off" className={field} />
                </label>

                <fieldset className="flex flex-col gap-2">
                    <legend className="text-sm font-semibold mb-2">Monthly fee</legend>
                    <div className="grid grid-cols-4 gap-2">
                        {quickFees.map((v) => {
                            const on = feeChip === v;
                            return (
                                <button
                                    key={v}
                                    type="button"
                                    aria-pressed={on}
                                    onClick={() => {
                                        setFeeChip(v);
                                        setFeeText("");
                                    }}
                                    className={`press h-12 rounded-full text-[15px] font-semibold tabular-nums whitespace-nowrap cursor-pointer transition-colors duration-300 ease-ios ${on ? "bg-ink text-white" : "bg-mist text-ink"}`}
                                >
                                    {v === quickFees[0] ? formatRs(v) : v.toLocaleString("en-US")}
                                </button>
                            );
                        })}
                    </div>
                    <label className="relative">
                        <span className="sr-only">Other amount</span>
                        <span className="absolute left-4 top-1/2 -translate-y-1/2 text-base font-semibold text-muted pointer-events-none">Rs</span>
                        <input
                            inputMode="numeric"
                            value={feeText}
                            onChange={(e) => {
                                setFeeText(e.target.value.replace(/\D/g, "").slice(0, 7));
                                setFeeChip(null);
                            }}
                            placeholder="Other amount"
                            className={`${field} pl-11 tabular-nums`}
                        />
                    </label>
                </fieldset>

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
                    {busy ? "…" : Number.isInteger(fee) && fee > 0 ? `Save · ${formatRs(fee)} a month` : "Save customer"}
                </button>
            </form>
        </main>
    );
}
