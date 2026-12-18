"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Minus, Plus } from "lucide-react";
import Logo from "@/components/Logo";
import Splash from "@/components/Splash";
import { supabase } from "@/lib/supabase";
import { useBusiness } from "@/lib/business";

const types = [
    { value: "tuition", label: "Tuition" },
    { value: "gym", label: "Gym" },
    { value: "school_van", label: "School van" },
    { value: "milk", label: "Milk" },
    { value: "other", label: "Other" },
];

function ordinal(n: number) {
    const s = n % 100 >= 11 && n % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th";
    return `${n}${s}`;
}

/** Accepts 03xx xxxxxxx, +92 3xx xxxxxxx or 923xxxxxxxxx. Returns 03xxxxxxxxx, or null if it isn't a mobile number. */
function normalizeWhatsapp(raw: string) {
    let d = raw.replace(/\D/g, "");
    if (d.startsWith("92")) d = "0" + d.slice(2);
    return /^03\d{9}$/.test(d) ? d : null;
}

const field = "h-14 rounded-[18px] bg-mist px-4 text-base outline-none ring-ink/80 focus:ring-2 placeholder:text-[#A3A3A0]";

export default function SetupPage() {
    const router = useRouter();
    const { user, business, loading, refresh } = useBusiness();
    const [name, setName] = useState("");
    const [type, setType] = useState("");
    const [whatsapp, setWhatsapp] = useState("");
    const [dueDay, setDueDay] = useState(5);
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        if (loading) return;
        if (!user) router.replace("/login");
        else if (business) router.replace("/home");
    }, [loading, user, business, router]);

    async function submit(e: React.FormEvent) {
        e.preventDefault();
        if (busy) return;
        setError("");
        if (!name.trim()) return setError("Add your business name.");
        if (!type) return setError("Pick what kind of business it is.");
        const phone = normalizeWhatsapp(whatsapp);
        if (!phone) return setError("Enter a mobile number like 0300 1234567.");

        setBusy(true);
        try {
            const { error } = await supabase
                .from("businesses")
                .insert({ name: name.trim(), type, whatsapp: phone, due_day: dueDay });
            if (error) {
                setError("Couldn't save your business. Try again.");
                return;
            }
            await refresh();
            router.replace("/home");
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
                Takes a minute. You can change it later.
            </p>

            <form onSubmit={submit} noValidate className="in mt-8 flex flex-col gap-6" style={{ animationDelay: "160ms" }}>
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
                                    onClick={() => setType(t.value)}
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

                {error && (
                    <p role="alert" className="-mt-2 text-sm font-medium text-late">
                        {error}
                    </p>
                )}

                <button
                    type="submit"
                    disabled={busy}
                    className="press h-14 rounded-full bg-ink text-white text-base font-semibold cursor-pointer disabled:cursor-default"
                >
                    {busy ? "…" : "Start collecting"}
                </button>
            </form>
        </main>
    );
}
