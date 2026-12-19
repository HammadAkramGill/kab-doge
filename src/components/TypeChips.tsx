import { Bus, Dumbbell, GraduationCap, Milk, Wifi, type LucideIcon } from "lucide-react";
import { BUSINESS_TYPES } from "@/lib/site";

const ICONS: Record<(typeof BUSINESS_TYPES)[number], LucideIcon> = {
    Tuition: GraduationCap,
    Gym: Dumbbell,
    "School van": Bus,
    Milk: Milk,
    "Internet (ISP)": Wifi,
};

/** Tuition · Gym · School van · Milk · Internet (ISP), as small pills with icons. */
export default function TypeChips({ className = "", small = false }: { className?: string; small?: boolean }) {
    return (
        <ul className={`flex flex-wrap gap-1.5 ${className}`} aria-label="Made for">
            {BUSINESS_TYPES.map((t) => {
                const Icon = ICONS[t];
                return (
                    <li key={t} className={`${small ? "h-7 px-2.5 text-[12px]" : "h-8 px-3 text-[13px]"} rounded-full bg-mist text-ink font-semibold flex items-center gap-1.5 whitespace-nowrap`}>
                        <Icon size={small ? 13 : 14} strokeWidth={2} aria-hidden />
                        {t}
                    </li>
                );
            })}
        </ul>
    );
}
