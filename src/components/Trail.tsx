"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { visited } from "@/lib/trail";

/** Remembers which pages were opened, for BackButton. Shows nothing. */
export default function Trail() {
    const path = usePathname();
    useEffect(() => visited(path), [path]);
    return null;
}
