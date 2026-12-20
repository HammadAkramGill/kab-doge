"use client";
import { useCallback, useEffect, useState } from "react";
import { useStored } from "./useStored";
import { supabase } from "./supabase";
import { useBusiness } from "./business";
import type { PlanPreset } from "./business-types";

/** Gym memberships, ISP packages (table plans). */
export type Plan = {
    id: string;
    business_id: string;
    name: string;
    price: number;
    period_months: number;
    meta: { speed_mbps?: number } & Record<string, unknown>;
    active: boolean;
    sort: number;
    created_at: string;
};

/** "Quarterly · Rs 8,000 / 3 months" style period text: "month", "3 months", "year" */
export function periodLabel(months: number) {
    if (months === 12) return "year";
    return months === 1 ? "month" : `${months} months`;
}

/** The business's plans, in their order, active first. */
export function usePlans() {
    const { business } = useBusiness();
    const [plans, setPlans] = useStored<Plan[] | null>("plans", null);
    const [error, setError] = useState("");

    const load = useCallback(async () => {
        if (!business) return;
        const { data, error } = await supabase.from("plans").select("*").eq("business_id", business.id).order("sort").order("created_at");
        if (error) return setError("Couldn't load your plans. Check your internet.");
        setError("");
        setPlans(data as Plan[]);
    }, [business, setPlans]);

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- state is set after the fetch returns
        load();
    }, [load]);

    return { plans, error, reload: load, setPlans };
}

/** Saves the setup presets as the business's first plans. */
export async function insertPlans(businessId: string, presets: PlanPreset[]) {
    if (!presets.length) return;
    const { error } = await supabase.from("plans").insert(
        presets.map((p, i) => ({ business_id: businessId, name: p.name, price: p.price, period_months: p.period_months, meta: p.meta ?? {}, sort: i })),
    );
    if (error) throw error;
}
