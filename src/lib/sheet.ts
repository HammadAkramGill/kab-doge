import { parseCsv } from "./csv";

/** Excel files the import reads (the first sheet), as well as CSV. */
export const SHEET_ACCEPT = ".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel";

export const isSheetFile = (f: File) => /\.(csv|xlsx|xls)$/i.test(f.name) || ["text/csv", "application/vnd.ms-excel", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"].includes(f.type);

/** The SheetJS library, loaded only when someone imports or downloads an Excel file. */
const sheetjs = () => import("xlsx");

/** A file's rows as text cells: the first sheet of an Excel file, or a CSV. */
export async function readTable(f: File): Promise<string[][]> {
    if (!/\.(xlsx|xls)$/i.test(f.name)) return parseCsv(await f.text());
    const XLSX = await sheetjs();
    const book = XLSX.read(await f.arrayBuffer(), { type: "array", cellDates: true });
    const sheet = book.Sheets[book.SheetNames[0]];
    if (!sheet) return [];
    // text as it looks in Excel; real date cells from their value (Excel would show "6/1/26"), empty cells as ""
    const shown = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: false, defval: "", blankrows: false });
    const raw = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: true, defval: "", blankrows: false });
    return shown.map((r, i) => r.map((c, j) => (raw[i]?.[j] instanceof Date ? dateCell(raw[i][j] as Date) : c == null ? "" : String(c))));
}

const pad = (n: number) => String(n).padStart(2, "0");

/** A date cell as 2026-03-01; a time-only cell (Excel keeps those on 30 Dec 1899) as 16:00. */
function dateCell(d: Date) {
    if (d.getFullYear() < 1900) return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Downloads rows as an .xlsx file, with every column wide enough to read. */
export async function downloadXlsx(filename: string, rows: string[][], sheetName = "Sheet1") {
    const XLSX = await sheetjs();
    const sheet = XLSX.utils.aoa_to_sheet(rows);
    sheet["!cols"] = (rows[0] ?? []).map((_, i) => ({ wch: Math.max(10, ...rows.map((r) => (r[i] ?? "").length + 2)) }));
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, sheetName);
    XLSX.writeFile(book, filename);
}
