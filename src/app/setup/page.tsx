"use client";
import { LegalLinks } from "@/components/LegalLinks";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Minus, Plus } from "lucide-react";
import Logo from "@/components/Logo";
import Splash from "@/components/Splash";
import { supabase } from "@/lib/supabase";
import { useBusiness } from "@/lib/business";
import { normalizePhone } from "@/lib/phone";
import { businessTypes as types, ordinal, typeConfig, type BusinessSettings, type PlanPreset } from "@/lib/business-types";
import { insertPlans } from "@/lib/plans";
import { AdmissionSettings, MilkSettings, PlanPresetsEditor, VacationSettings, defaultSettings } from "@/components/TypeSetup";
import Busy from "@/components/Busy";

const field = "h-14 rounded-[18px] bg-mist px-4 text-base outline-none ring-ink/80 focus:ring-2 placeholder:text-muted";

export default function SetupPage() {
    const router = useRouter();
    const { user, business, loading, refresh } = useBusiness();
    const [name, setName] = useState("");
    const [type, setType] = useState("");
    const [whatsapp, setWhatsapp] = useState("");
    const [dueDay, setDueDay] = useState(5);
    // step 2: the type's presets, editable
    const [step, setStep] = useState<1 | 2>(1);
    const [plans, setPlans] = useState<PlanPreset[]>([]);
    const [settings, setSettings] = useState<BusinessSettings>({});
    const t = typeConfig(type || "other");

    function pickType(value: string) {
        setType(value);
        const c = typeConfig(value);
        setPlans(c.planPresets.map((p) => ({ ...p, meta: { ...p.meta } })));
        setSettings(defaultSettings(c));
    }
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);

    // where "Start collecting" goes; "Import it" sends a new owner to the import page instead
    const dest = useRef("/home");
    // set once the business is saved, so the "already set up" redirect below doesn't override where we're going
    const leaving = useRef(false);

    useEffect(() => {
        if (loading || leaving.current) return;
        if (!user) router.replace("/");
        else if (business) router.replace("/home");
    }, [loading, user, business, router]);

    async function submit(e: React.FormEvent) {
        e.preventDefault();
        if (busy) return;
        setError("");
        if (!name.trim()) return setError("Add your business name.");
        if (!type) return setError("Pick what kind of business it is.");
        const phone = normalizePhone(whatsapp);
        if (!phone) return setError("Enter a mobile number like 0300 1234567.");

        // types with presets get one more step first
        if (step === 1 && t.extra) {
            setStep(2);
            window.scrollTo({ top: 0 });
            return;
        }
        const goodPlans = plans.filter((p) => p.name.trim() && p.price > 0).map((p) => ({ ...p, name: p.name.trim() }));
        if (t.plans && !goodPlans.length) return setError(`Add at least one ${t.plans.one.toLowerCase()} with a price.`);
        if (t.key === "milk" && !settings.milk_rate) return setError("Add your rate.");

        setBusy(true);
        try {
            const { data, error } = await supabase
                .from("businesses")
                .insert({ name: name.trim(), type, whatsapp: phone, due_day: dueDay, settings })
                .select("id")
                .single();
            if (error || !data) {
                setError("Couldn't save your business. Try again.");
                return;
            }
            if (t.plans) {
                try {
                    await insertPlans(data.id, goodPlans);
                } catch {
                    // the business is saved; plans can be added in Settings
                }
            }
            leaving.current = true;
            await refresh();
            router.replace(dest.current);
        } catch {
            setError("Can't reach the server. Check your internet.");
        } finally {
            setBusy(false);
        }
    }

    if (loading || !user || business) return <Splash />;

    return (
        <main className="min-h-dvh w-full max-w-md mx-auto flex flex-col px-5 pt-[calc(env(safe-area-inset-top)+16px)] pb-[max(env(safe-area-inset-bottom),40px)] lg:justify-center lg:py-12">
            <span className="in size-13 rounded-full bg-mist flex items-center justify-center">
                <Logo />
            </span>
            <h1 className="in mt-8 text-[34px] lg:text-[40px] leading-[1.05] font-bold tracking-[-1.6px]" style={{ animationDelay: "60ms" }}>
                Set up your business
            </h1>
            <p className="in mt-2 text-[17px] text-muted" style={{ animationDelay: "100ms" }}>
                {step === 2 ? "Last step. You can change all of this later in Settings." : "Takes a minute. You can change it later."}
            </p>

            <form onSubmit={submit} noValidate className="in mt-8 flex flex-col gap-6" style={{ animationDelay: "160ms" }}>
                {step === 1 && (
                    <>
                <label className="flex flex-col gap-1.5">
                    <span className="text-sm font-semibold">Business name</span>
                    <input
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Ali Tuition Academy"
                        autoComplete="organization"
                        className={field}
                    />
                </label>

                <fieldset className="flex flex-col gap-2">
                    <legend className="text-sm font-semibold mb-2">Type</legend>
                    <div className="flex flex-wrap gap-2">
                        {types.map((t) => {
                            const on = type === t.value;
                            return (
                                <button
                                    key={t.value}
                                    type="button"
                                    aria-pressed={on}
                                    onClick={() => pickType(t.value)}
                                    className={`press h-11 px-4 rounded-full text-[15px] font-semibold cursor-pointer transition-colors duration-300 ease-ios ${on ? "bg-ink text-white" : "bg-mist text-ink"}`}
                                >
                                    {t.label}
                                </button>
                            );
                        })}
                    </div>
                </fieldset>

                <label className="flex flex-col gap-1.5">
                    <span className="text-sm font-semibold">WhatsApp number</span>
                    <input
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel"
                        value={whatsapp}
                        onChange={(e) => setWhatsapp(e.target.value)}
                        placeholder="03xx xxxxxxx"
                        className={`${field} tabular-nums`}
                    />
                </label>

                <div className="flex flex-col gap-1.5">
                    <span id="due-label" className="text-sm font-semibold">Fees due on</span>
                    <div className="h-14 rounded-[18px] bg-mist px-2 flex items-center justify-between" role="group" aria-labelledby="due-label">
                        <button
                            type="button"
                            aria-label="Earlier day"
                            disabled={dueDay <= 1}
                            onClick={() => setDueDay((d) => Math.max(1, d - 1))}
                            className="press size-10 rounded-full bg-white flex items-center justify-center cursor-pointer disabled:opacity-35 disabled:cursor-default"
                        >
                            <Minus size={18} strokeWidth={2} />
                        </button>
                        <span className="text-base font-semibold tabular-nums" aria-live="polite">
                            {ordinal(dueDay)} <span className="font-normal text-muted">of every month</span>
                        </span>
                        <button
                            type="button"
                            aria-label="Later day"
                            disabled={dueDay >= 28}
                            onClick={() => setDueDay((d) => Math.min(28, d + 1))}
                            className="press size-10 rounded-full bg-white flex items-center justify-center cursor-pointer disabled:opacity-35 disabled:cursor-default"
                        >
                            <Plus size={18} strokeWidth={2} />
                        </button>
                    </div>
                </div>

                    </>
                )}

                {step === 2 && (
                    <div className="flex flex-col gap-5">
                        <div className="flex items-center gap-3">
                            <span className="size-12 rounded-[16px] bg-mint text-paid flex items-center justify-center"><t.Icon size={22} strokeWidth={1.9} /></span>
                            <div>
                                <p className="text-[17px] font-bold">
                                    {t.plans ? `Your ${t.plans.many.toLowerCase()}` : t.extra === "milk" ? "Your milk rate" : t.extra === "vacations" ? "Vacations" : "Admission fee"}
                                </p>
                                <p className="text-[14px] text-muted">We filled in the usual ones. Change anything.</p>
                            </div>
                        </div>
                        {t.plans && <PlanPresetsEditor t={t} plans={plans} onChange={setPlans} />}
                        {t.extra === "milk" && <MilkSettings value={settings} onChange={setSettings} />}
                        {t.extra === "vacations" && <VacationSettings value={settings} onChange={setSettings} />}
                        {t.extra === "admission" && <AdmissionSettings value={settings} onChange={setSettings} />}
                        <button type="button" onClick={() => setStep(1)} className="press -mt-1 self-start h-10 px-1 text-[15px] font-semibold text-muted cursor-pointer">
                            ← Back
                        </button>
                    </div>
                )}

                {error && (
                    <p role="alert" className="-mt-2 text-sm font-medium text-late">
                        {error}
                    </p>
                )}

                <button
                    type="submit"
                    disabled={busy}
                    onClick={() => (dest.current = "/home")}
                    className="press h-14 rounded-full bg-ink text-white text-base font-semibold cursor-pointer disabled:cursor-default"
                >
                    {busy ? <Busy>{step === 1 && t.extra ? "One moment" : "Setting up"}</Busy> : step === 1 && t.extra ? "Next" : "Start collecting"}
                </button>
                {/* last step: owners with a register or sheet can bring it in straight away */}
                {!(step === 1 && t.extra) && (
                    <p className="-mt-1 text-center text-[15px] text-muted">
                        Already have a list?{" "}
                        <button
                            type="submit"
                            disabled={busy}
                            onClick={() => (dest.current = "/customers/import")}
                            className="font-semibold text-ink underline underline-offset-[3px] cursor-pointer disabled:cursor-default"
                        >
                            Import it
                        </button>
                    </p>
                )}
            </form>
            <LegalLinks className="mt-8 text-center" />
        </main>
    );
}
