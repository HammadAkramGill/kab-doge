import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { BusinessProvider } from "@/lib/business";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

export const metadata: Metadata = {
  title: "Kab Doge?",
  description: "Monthly fees, collected. No register needed.",
  appleWebApp: { capable: true, title: "Kab Doge?", statusBarStyle: "default" },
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
        <BusinessProvider>{children}</BusinessProvider>
      </body>
    </html>
  );
}