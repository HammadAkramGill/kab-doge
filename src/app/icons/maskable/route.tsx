import { appIcon } from "@/lib/app-icon";

/** Android's maskable icon: the logo stays inside the middle 80% that every mask shape keeps. */
export function GET() {
    return appIcon(512, 0.46);
}
