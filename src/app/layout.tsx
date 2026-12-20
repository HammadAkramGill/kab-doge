import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { Suspense } from "react";
import Trail from "@/components/Trail";
import { TAP_SCRIPT } from "@/lib/tap";
import { SITE_LINE, TYPES_LINE } from "@/lib/site";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

export const metadata: Metadata = {
  title: "Kab Doge?",
  description: `Monthly fees, collected. ${SITE_LINE} ${TYPES_LINE}`,
  openGraph: {
    title: "Kab Doge? – monthly fees, collected",
    description: `${SITE_LINE} ${TYPES_LINE}`,
    siteName: "Kab Doge?",
    type: "website",
  },
  appleWebApp: { capable: true, title: "Kab Doge", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="font-sans antialiased">
        {/* first thing on the page: taps answer before the app's scripts arrive */}
        <script dangerouslySetInnerHTML={{ __html: TAP_SCRIPT }} />
        <Suspense fallback={null}>
          <Trail />
        </Suspense>
        {children}
      </body>
    </html>
  );
}