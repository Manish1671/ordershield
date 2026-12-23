import "@fontsource-variable/anek-devanagari/wdth.css";
import "@fontsource-variable/anek-latin/wdth.css";
import "@fontsource-variable/instrument-sans/wght.css";
import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { THEME_SCRIPT } from "../lib/theme-script";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "OrderShield: fewer failed COD orders", template: "%s · OrderShield" },
  description:
    "Score every cash-on-delivery order, check with the customer before it ships, and cut returns to origin.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#a9d8f2" },
    { media: "(prefers-color-scheme: dark)", color: "#0b1034" },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // The theme script sets data-theme before React hydrates.
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-screen">{children}</body>
    </html>
  );
}
