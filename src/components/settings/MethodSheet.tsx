"use client";
import { useState } from "react";
import Morph from "../Morph";
import Sheet from "../Sheet";
import { field } from "./Section";
import { useAdding } from "@/lib/adding";
import { supabase } from "@/lib/supabase";
import { methodKinds, displayNumber } from "@/lib/methods";
import { normalizePhone } from "@/lib/phone";
import type { PaymentMethod } from "@/lib/bills";
import Busy from "@/components/Busy";

type Props = {
    businessId: string;
    /** null = add a new one */
    method: PaymentMethod | null;
    /** the first method becomes the default */
    isFirst: boolean;
    onClose: () => void;
    /** something changed: reload the list. The message is for a toast. */
    onChanged: (message: string) => void;
};

const titleHint: Record<string, string> = {
    easypaisa: "Account name, e.g. Ali Raza",
    jazzcash: "Account name, e.g. Ali Raza",
    bank: "Bank name, e.g. Meezan Bank",
    cash: "e.g. Pay at the academy",
};

/** Add or edit a payment method: kind chips, title, number. Edit also has Make default and Delete. */
export default function MethodSheet({ businessId, method, isFirst, onClose, onChanged }: Props) {
    useAdding();
    const [kind, setKind] = useState(method?.kind && method.kind !== "qr" ? method.kind : "easypaisa");
    const [title, setTitle] = useState(method?.title ?? "");
    const [number, setNumber] = useState(method?.number ? displayNumber(method.kind, method.number) : "");
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);
    const [confirmDelete, setConfirmDelete] = useState(false);
    const wallet = kind === "easypaisa" || kind === "jazzcash";

    function cleanNumber(): string | null | false {
        if (kind === "cash") return number.trim() || null;
        if (wallet) return normalizePhone(number) ?? false;
        const compact = number.replace(/\s+/g, "").toUpperCase();
        return /^[A-Z0-9]{8,34}$/.test(compact) ? compact : false;
    }

    async function run(work: () => PromiseLike<{ error: unknown }>, message: string, close: () => void) {
        setBusy(true);
        setError("");
        try {
            const { error } = await work();
            if (error) return setError("Couldn't save. Try again.");
            onChanged(message);
            close();
        } catch {
            setError("Can't reach the server. Check your internet.");
        } finally {
            setBusy(false);
        }
    }

    function save(close: () => void) {
        if (busy) return;
        const n = cleanNumber();
        if (n === false)
            return setError(wallet ? "Enter a mobile number like 0300 1234567." : "Enter the IBAN (PK36 MEZN …) or account number.");
        const label = methodKinds.find((k) => k.value === kind)?.label ?? kind;
        const row = { kind, title: title.trim() || null, number: n };
        if (method) run(() => supabase.from("payment_methods").update(row).eq("id", method.id), `${label} saved`, close);
        else
            run(
                async () => {
                    // the first real method takes over as default (from the QR-only placeholder, if any)
                    if (isFirst) {
                        const off = await supabase.from("payment_methods").update({ is_default: false }).eq("business_id", businessId);
                        if (off.error) return off;
                    }
                    return supabase.from("payment_methods").insert({ ...row, business_id: businessId, is_default: isFirst });
                },
                `${label} added`,
                close,
            );
    }

    function makeDefault(close: () => void) {
        if (!method || busy) return;
        run(
            async () => {
                const off = await supabase.from("payment_methods").update({ is_default: false }).eq("business_id", businessId).neq("id", method.id);
                if (off.error) return off;
                return supabase.from("payment_methods").update({ is_default: true }).eq("id", method.id);
            },
            "Default changed",
            close,
        );
    }

    function remove(close: () => void) {
        if (!method || busy) return;
        run(
            async () => {
                const del = await supabase.from("payment_methods").delete().eq("id", method.id);
                if (del.error || !method.is_default) return del;
                // the default went away: the oldest other method takes over
                const { data } = await supabase
                    .from("payment_methods")
                    .select("id")
                    .eq("business_id", businessId)
                    .neq("kind", "qr")
                    .order("created_at")
                    .limit(1);
                const next = data?.[0] as { id: string } | undefined;
                return next ? supabase.from("payment_methods").update({ is_default: true }).eq("id", next.id) : del;
            },
            "Payment method deleted",
            close,
        );
    }

    const numberLabel = methodKinds.find((k) => k.value === kind)?.numberLabel;

    return (
        <Sheet title={method ? "Edit payment method" : "Add payment method"} lg="dialog" onClose={onClose}>
            {(close) => (
                <form
                    noValidate
                    onSubmit={(e) => {
                        e.preventDefault();
                        save(close);
                    }}
                    className="flex flex-col gap-5"
                >
                    <fieldset>
                        <legend className="text-sm font-semibold mb-2">Kind</legend>
                        <div className="grid grid-cols-4 gap-1.5">
                            {methodKinds.map((k) => (
                                <button
                                    key={k.value}
                                    type="button"
                                    aria-pressed={kind === k.value}
                                    onClick={() => {
                                        setKind(k.value);
                                        setError("");
                                    }}
                                    className={`press h-11 rounded-full text-[13px] font-semibold cursor-pointer transition-colors duration-200 ease-ios ${kind === k.value ? "bg-ink text-white" : "bg-mist text-ink"}`}
                                >
                                    {k.label}
                                </button>
                            ))}
                        </div>
                    </fieldset>

                    <label className="flex flex-col gap-1.5">
                        <span className="text-sm font-semibold">{kind === "bank" ? "Bank" : kind === "cash" ? "Note" : "Account name"}</span>
                        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={titleHint[kind]} className={field} />
                    </label>

                    {kind !== "cash" && (
                        <label className="flex flex-col gap-1.5">
                            <span className="text-sm font-semibold">{numberLabel}</span>
                            <input
                                value={number}
                                onChange={(e) => setNumber(e.target.value)}
                                inputMode={wallet ? "tel" : "text"}
                                autoCapitalize="characters"
                                placeholder={wallet ? "03xx xxxxxxx" : "PK36 MEZN 0001 2301 0439 4417"}
                                className={`${field} tabular-nums`}
                            />
                        </label>
                    )}

                    {error && <p role="alert" className="-mt-2 text-sm font-medium text-late">{error}</p>}

                    <button type="submit" disabled={busy} className="press h-14 rounded-full bg-ink text-white text-base font-semibold cursor-pointer disabled:cursor-default">
                        {busy ? <Busy>Saving</Busy> : method ? "Save" : "Add"}
                    </button>

                    {/* Delete turns into Keep it / Delete in the same spot; the hint's line is always there */}
                    {method && (
                        <div className="-mt-2">
                            <div className="grid">
                                <Morph on={!confirmDelete} className="[grid-area:1/1] grid grid-cols-2 gap-2">
                                    <button
                                        type="button"
                                        disabled={method.is_default || busy}
                                        onClick={() => makeDefault(close)}
                                        className="press h-12 rounded-full bg-mist text-[15px] font-semibold cursor-pointer disabled:opacity-50 disabled:cursor-default"
                                    >
                                        {method.is_default ? "Default" : "Make default"}
                                    </button>
                                    <button
                                        type="button"
                                        data-first
                                        onClick={() => setConfirmDelete(true)}
                                        className="press h-12 rounded-full border border-line text-[15px] font-semibold text-late cursor-pointer"
                                    >
                                        Delete
                                    </button>
                                </Morph>
                                <Morph
                                    on={confirmDelete}
                                    role="alertdialog"
                                    aria-label="Delete this payment method?"
                                    aria-describedby="delete-method-hint"
                                    className="[grid-area:1/1] grid grid-cols-2 gap-2"
                                >
                                    <button type="button" data-first onClick={() => setConfirmDelete(false)} className="press h-12 rounded-full bg-mist text-[15px] font-semibold cursor-pointer">
                                        Keep it
                                    </button>
                                    <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() => remove(close)}
                                        className="press h-12 rounded-full bg-late text-white text-[15px] font-semibold cursor-pointer disabled:cursor-default"
                                    >
                                        {busy ? <Busy>Deleting</Busy> : "Delete"}
                                    </button>
                                </Morph>
                            </div>
                            <p id="delete-method-hint" className={`mt-2 h-5 text-center text-[13px] leading-5 text-muted transition-opacity duration-200 ease-ios ${confirmDelete ? "" : "opacity-0"}`}>
                                It disappears from every bill straight away.
                            </p>
                        </div>
                    )}
                </form>
            )}
        </Sheet>
    );
}
