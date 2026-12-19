import { appIcon } from "@/lib/app-icon";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

/** iPhone Home Screen icon: iOS rounds the corners itself, so the logo can sit a little larger. */
export default function AppleIcon() {
    return appIcon(180, 0.64);
}
