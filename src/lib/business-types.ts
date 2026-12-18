/** businesses.type values and their labels. */
export const businessTypes = [
    { value: "tuition", label: "Tuition" },
    { value: "gym", label: "Gym" },
    { value: "school_van", label: "School van" },
    { value: "milk", label: "Milk" },
    { value: "other", label: "Other" },
];

/** 1 → "1st", 22 → "22nd" */
export function ordinal(n: number) {
    const s = n % 100 >= 11 && n % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th";
    return `${n}${s}`;
}
