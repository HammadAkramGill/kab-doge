/**
 * Small CSV reader and writer (RFC 4180): quoted fields, commas, quotes ("") and line breaks inside
 * quotes, CRLF or LF, and the byte-order mark Excel puts at the start.
 */
export function parseCsv(text: string): string[][] {
    const rows: string[][] = [];
    let row: string[] = [];
    let cell = "";
    let quoted = false;
    const s = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;

    for (let i = 0; i < s.length; i++) {
        const ch = s[i];
        if (quoted) {
            if (ch === '"') {
                if (s[i + 1] === '"') {
                    cell += '"';
                    i++;
                } else quoted = false;
            } else cell += ch;
            continue;
        }
        if (ch === '"' && cell === "") quoted = true;
        else if (ch === ",") {
            row.push(cell);
            cell = "";
        } else if (ch === "\n" || ch === "\r") {
            if (ch === "\r" && s[i + 1] === "\n") i++;
            row.push(cell);
            rows.push(row);
            row = [];
            cell = "";
        } else cell += ch;
    }
    if (cell !== "" || row.length) {
        row.push(cell);
        rows.push(row);
    }
    // blank lines (Excel often adds them at the end) aren't rows
    return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

function field(v: string | number | null | undefined) {
    const s = v == null ? "" : String(v);
    return /[",\r\n]/.test(s) || /^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(rows: (string | number | null | undefined)[][]) {
    return rows.map((r) => r.map(field).join(",")).join("\r\n") + "\r\n";
}

/** Saves CSV text as a file (with a BOM so Excel reads Urdu names and "Rs" correctly). */
export function downloadCsv(name: string, csv: string) {
    const url = URL.createObjectURL(new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
