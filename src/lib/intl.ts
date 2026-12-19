/**
 * Dates and numbers as text. toLocaleDateString() builds a new formatter on every call, which is slow enough on
 * a phone to make long lists stutter, so each formatter is made once here and used again.
 */
const dates = new Map<string, Intl.DateTimeFormat>();

export function dateText(d: Date, opts: Intl.DateTimeFormatOptions, locale: "en-GB" | "en-US" = "en-GB") {
    const key = locale + JSON.stringify(opts);
    let f = dates.get(key);
    if (!f) dates.set(key, (f = new Intl.DateTimeFormat(locale, opts)));
    // like toLocaleDateString: no throwing on a date that can't be read
    return Number.isNaN(d.getTime()) ? "Invalid Date" : f.format(d);
}

const number = new Intl.NumberFormat("en-US");

/** 12000 → "12,000" */
export const grouped = (n: number) => number.format(n);
