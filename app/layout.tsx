import type { Metadata } from "next";
import localFont from "next/font/local";
import { SiteFooter, SiteHeader } from "@/components/layout/site";
import { DemoProvider } from "@/components/state/demo";
import "./globals.css";

const body = localFont({ src: "../node_modules/@fontsource-variable/geist/files/geist-latin-wght-normal.woff2", variable: "--local-body", weight: "100 900", display: "swap" });
const display = localFont({ src: "../node_modules/@fontsource-variable/space-grotesk/files/space-grotesk-latin-wght-normal.woff2", variable: "--local-display", weight: "300 700", display: "swap" });
const hand = localFont({ src: "../node_modules/@fontsource-variable/caveat/files/caveat-latin-wght-normal.woff2", variable: "--local-hand", weight: "400 700", display: "swap", preload: false });
const mono = localFont({ src: "../node_modules/@fontsource-variable/geist-mono/files/geist-mono-latin-wght-normal.woff2", variable: "--local-mono", weight: "100 900", display: "swap", preload: false });

const description = "Discover, collect and create extraordinary digital artwork. TROVE is a premium Ethereum NFT marketplace concept built for creators and collectors.";
export const metadata: Metadata = {
  title: { default: "TROVE — Digital treasures, reimagined.", template: "%s | TROVE" },
  description,
  openGraph: { title: "TROVE — Digital treasures, reimagined.", description, type: "website", siteName: "TROVE" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" className={`${body.variable} ${display.variable} ${hand.variable} ${mono.variable}`}><body><DemoProvider><SiteHeader/><main id="content">{children}</main><SiteFooter/></DemoProvider></body></html>;
}
