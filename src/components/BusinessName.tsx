"use client";
import { useBusiness } from "@/lib/business";

/** The signed-in owner's business name. Only used inside AuthGate, so the business is loaded. */
export default function BusinessName() {
    const { business } = useBusiness();
    return <>{business?.name}</>;
}
