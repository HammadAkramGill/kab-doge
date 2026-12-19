/** Pictures people pick are shrunk in the browser first: phones send 2–10 MB files, often HEIC. */
const MAX_SIDE = 1600;
const QUALITY = 0.8;
/** Past this a phone may run out of memory just opening the picture. */
const MAX_INPUT = 40 * 1024 * 1024;

export const PICTURE_ACCEPT = "image/*,.heic,.heif";
export const UPLOAD_OFFLINE = "No internet – try again.";
const TOO_LARGE = "Image too large. Try a screenshot instead.";
const UNSUPPORTED = "Unsupported file type. Use a screenshot, JPG or PNG.";

/** Its message is ready to show under the form. */
export class PictureError extends Error {}

/** Draws the picture at most 1600px on its long side and returns it as a JPEG. Safari opens HEIC too, so that comes out as JPEG. */
export async function compressPicture(file: File): Promise<File> {
    if (file.size > MAX_INPUT) throw new PictureError(TOO_LARGE);
    // some phones leave the type empty for HEIC: let the decoder decide
    if (file.type && !file.type.startsWith("image/")) throw new PictureError(UNSUPPORTED);

    const url = URL.createObjectURL(file);
    const canvas = document.createElement("canvas");
    try {
        const img = new Image();
        await new Promise<void>((resolve, reject) => {
            img.onload = () => resolve();
            img.onerror = () => reject(new PictureError(UNSUPPORTED));
            img.src = url;
        });
        if (!img.naturalWidth || !img.naturalHeight) throw new PictureError(UNSUPPORTED);

        const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
        canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new PictureError(TOO_LARGE);
        // JPEG has no transparency: without this, see-through parts turn black
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", QUALITY));
        if (!blob) throw new PictureError(TOO_LARGE);
        return new File([blob], "picture.jpg", { type: "image/jpeg" });
    } finally {
        URL.revokeObjectURL(url);
        // gives Safari its canvas memory back straight away
        canvas.width = canvas.height = 0;
    }
}

/** The request never reached the server (Chrome, Safari and Firefox each word it differently). */
export function isNetworkError(e: unknown) {
    if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
    const msg = e && typeof e === "object" && "message" in e ? String(e.message) : "";
    return /failed to fetch|load failed|networkerror|network request failed|network connection was lost|internet connection appears to be offline/i.test(msg);
}

/** Storage's access rule said no. For a payment screenshot that means the bill is paid or gone. */
export function isRefused(e: unknown) {
    const { message = "", status, statusCode } = (e ?? {}) as { message?: string; status?: number; statusCode?: string };
    return status === 403 || statusCode === "403" || /row-level security/i.test(message);
}

/** The real reason, for the console; in dev it's also added to what's on screen. */
export function logUploadError(where: string, e: unknown) {
    const { name, message, status, statusCode } = (e ?? {}) as { name?: string; message?: string; status?: number; statusCode?: string };
    const reason = [statusCode ?? status, name, message ?? String(e)].filter(Boolean).join(" ");
    console.error(`[${where}] ${reason}`);
    return process.env.NODE_ENV === "production" ? "" : ` (${reason})`;
}

/** Why storage refused a file, in words for the person uploading. */
export function uploadErrorText(e: unknown) {
    if (e instanceof PictureError) return e.message;
    if (isNetworkError(e)) return UPLOAD_OFFLINE;
    const { message = "", status, statusCode } = (e ?? {}) as { message?: string; status?: number; statusCode?: string };
    if (status === 413 || statusCode === "413" || /maximum allowed size|too large/i.test(message)) return TOO_LARGE;
    if (status === 415 || statusCode === "415" || /mime type/i.test(message)) return UNSUPPORTED;
    return "Couldn't save the picture. Please try again.";
}
