import { appIcon } from "@/lib/app-icon";

export const size = { width: 512, height: 512 };
export const contentType = "image/png";

/** The app icon (also used by the manifest). */
export default function Icon() {
    return appIcon(512, 0.62);
}
