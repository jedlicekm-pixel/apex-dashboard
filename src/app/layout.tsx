import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Providers } from "@/components/providers";
import { AppShell } from "@/components/layout/app-shell";

/**
 * The icon comes from `src/app/icon.svg` via the App Router file convention, so
 * Next injects the `<link rel="icon">` tag itself. `shortcut` is declared
 * explicitly as well: without an icon link some browsers probe `/favicon.ico`,
 * which this project does not ship, and that produced a 404 on every route.
 */
export const metadata: Metadata = {
  title: "Apex Dashboard",
  applicationName: "Apex Dashboard",
  description:
    "Interní firemní dashboard pro řízení outreachu brandů Effitex, Replion, Eniq a Speekly.",
  icons: {
    icon: "/icon.svg",
    shortcut: "/icon.svg",
  },
};

export const viewport: Viewport = {
  themeColor: "#0a0b10",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="cs" className="dark" suppressHydrationWarning>
      <body suppressHydrationWarning>
        <Providers>
          <AppShell>{children}</AppShell>
        </Providers>
      </body>
    </html>
  );
}
