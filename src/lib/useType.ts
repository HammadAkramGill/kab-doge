"use client";
import { useBusiness } from "./business";
import { typeConfig } from "./business-types";

/** The signed-in business's type config: labels, fields, billing. */
export function useType() {
    return typeConfig(useBusiness().business?.type);
}
