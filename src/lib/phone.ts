/** Accepts 03xx xxxxxxx, +92 3xx xxxxxxx or 923xxxxxxxxx. Returns 03xxxxxxxxx, or null if it isn't a Pakistani mobile number. */
export function normalizePhone(raw: string) {
    let d = raw.replace(/\D/g, "");
    if (d.startsWith("92")) d = "0" + d.slice(2);
    // spreadsheets drop the leading 0 of a number typed as 03001234567
    else if (/^3\d{9}$/.test(d)) d = "0" + d;
    return /^03\d{9}$/.test(d) ? d : null;
}

/** 03001234567 → "0300 1234567" (anything else is returned as is) */
export function formatPhone(phone: string | null) {
    if (!phone) return "";
    const d = normalizePhone(phone);
    return d ? `${d.slice(0, 4)} ${d.slice(4)}` : phone;
}

/** wa.me link with the 92 country code, or null */
export function waLink(phone: string | null) {
    const d = phone && normalizePhone(phone);
    return d ? `https://wa.me/92${d.slice(1)}` : null;
}

export function telLink(phone: string | null) {
    const d = phone && normalizePhone(phone);
    return d ? `tel:${d}` : null;
}
