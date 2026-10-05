import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { Providers } from "@/providers/providers";
import { cn } from "@/lib/utils";

// Fonts are self-hosted (src/app/fonts, SIL OFL). next/font/google downloads
// them from Google at BUILD time, so a server without working DNS — the college
// VPS — could not build at all. These are the same variable files Google
// serves, latin subset, wght axis only (what next/font/google loaded).
const inter = localFont({ src: "./fonts/inter-latin-wght-normal.woff2", variable: "--font-sans", weight: "100 900", display: "swap" });
const jetbrainsMono = localFont({ src: "./fonts/jetbrains-mono-latin-wght-normal.woff2", variable: "--font-mono", weight: "100 800", display: "swap" });

export const metadata: Metadata = {
  title: {
    default: "Super Admin Portal",
    template: "%s · Admin Portal",
  },
  description:
    "Super Admin Portal — command center for the Internship Management Ecosystem.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={cn("h-full", jetbrainsMono.variable, "font-sans", inter.variable)}>
      <body className="min-h-full">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
