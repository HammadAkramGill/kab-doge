import { supabase } from "./supabase";
import { monthStart, type Customer } from "./bills";
import { refreshKhata, monthEnd } from "./billing";
import type { BusinessSettings } from "./business-types";

/** Milk deliveries (table deliveries): one row per household per day it differs from "usual" or was ticked off. */
export type Delivery = { id?: string; customer_id: string; day: string; qty: number; note?: string | null };

type Biz = { id: string; type?: string | null; settings?: BusinessSettings | null; due_day?: number | null };

/** The month's logged days for one household: day → quantity. */
export async function monthDeliveries(customerId: string, month: string) {
    const { data, error } = await supabase.from("deliveries").select("day, qty").eq("customer_id", customerId).gte("day", month).lte("day", monthEnd(month));
    if (error) throw error;
    return new Map(((data ?? []) as { day: string; qty: number }[]).map((d) => [d.day, Number(d.qty)]));
}

/** Every household's entry for one day. */
export async function dayDeliveries(businessId: string, day: string) {
    const { data, error } = await supabase.from("deliveries").select("customer_id, qty").eq("business_id", businessId).eq("day", day);
    if (error) throw error;
    return new Map(((data ?? []) as { customer_id: string; qty: number }[]).map((d) => [d.customer_id, Number(d.qty)]));
}

/** Saves one day's quantity (0 = no delivery) and brings that month's khata up to date. */
export async function setDelivery(business: Biz, customer: Customer, day: string, qty: number) {
    const { error } = await supabase
        .from("deliveries")
        .upsert({ business_id: business.id, customer_id: customer.id, day, qty }, { onConflict: "customer_id,day" });
    if (error) throw error;
    await refreshKhata(business, customer, monthStart(new Date(day + "T00:00:00"))).catch(() => {});
}
