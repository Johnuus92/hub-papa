import type { Metadata, Viewport } from "next";
import "./globals.css";
import { THEME_BOOT, themeCss } from "@/lib/themes";

export const metadata: Metadata = {
  title: "Hub",
  description: "Hub personale per iPhone: agenda, notizie, finanza, sport e media",
  applicationName: "Hub",
  appleWebApp: { capable: true, title: "Hub", statusBarStyle: "default" },
  formatDetection: { telephone: false, email: false, address: false },
  icons: { apple: "/apple-touch-icon.png", icon: "/app-192.png" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: "#101216",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="it" data-hub-theme="obsidian" data-theme="scuro" suppressHydrationWarning style={{ fontSize: 17 }}>
      <head>
        <style id="hub-temi" dangerouslySetInnerHTML={{ __html: themeCss() }} />
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT }} />
        <meta name="mobile-web-app-capable" content="yes" />
      </head>
      <body>{children}</body>
    </html>
  );
}
