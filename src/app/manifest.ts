import type { MetadataRoute } from "next";

/** Add to Home Screen: opens straight on Home, full screen, white. */
export default function manifest(): MetadataRoute.Manifest {
    return {
        name: "Kab Doge?",
        short_name: "Kab Doge",
        description: "Monthly fees, collected. Bills, WhatsApp reminders and a payment page for every customer.",
        start_url: "/home",
        scope: "/",
        display: "standalone",
        background_color: "#ffffff",
        theme_color: "#ffffff",
        icons: [
            { src: "/icon", sizes: "512x512", type: "image/png", purpose: "any" },
            { src: "/icons/maskable", sizes: "512x512", type: "image/png", purpose: "maskable" },
            { src: "/apple-icon", sizes: "180x180", type: "image/png", purpose: "any" },
        ],
    };
}
