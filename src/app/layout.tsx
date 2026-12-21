import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import AppShell from "@/components/AppShell";
import { HubProvider } from "@/lib/store";
import { THEME_BOOT, themeCss } from "@/lib/themes";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Hub personale",
  description: "Hub personale: finanza, notizie, media e strumenti",
  applicationName: "Hub personale",
  appleWebApp: { capable: true, title: "Hub", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = { themeColor: "#0B0D10" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="it" data-hub-theme="obsidian" data-theme="scuro" suppressHydrationWarning className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <head>
        {/* palette dei temi (generate da src/lib/themes.ts) e tema salvato applicato prima del primo disegno */}
        <style id="hub-temi" dangerouslySetInnerHTML={{ __html: themeCss() }} />
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT }} />
      </head>
      <body className="min-h-full">
        <HubProvider>
          <AppShell>{children}</AppShell>
        </HubProvider>
      </body>
    </html>
  );
}
