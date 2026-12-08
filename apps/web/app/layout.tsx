import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { Suspense } from "react";
import { ADSENSE_CLIENT } from "@/lib/adsense";
import { Providers } from "@/lib/providers";
import { themeBootScript } from "@/lib/theme";
import "./globals.css";

const SHARE_TITLE = "My StatLine - Modern Sports Player Tracker";
const SHARE_BLURB =
  "Your players. Every stat. One feed. For card collectors, fantasy owners and sports fans: live scores, game logs, next games and season-vs-career radar charts for the athletes you follow across the NBA, WNBA, NFL, MLB, NHL, college and soccer.";

export const metadata: Metadata = {
  // Lets Next turn the generated share image into a full https://www.mystatline.com/... URL.
  metadataBase: new URL("https://www.mystatline.com"),
  title: { default: "StatLine - Sports Player Tracker", template: "%s · StatLine" },
  description: SHARE_BLURB,
  applicationName: "StatLine",
  openGraph: {
    type: "website",
    siteName: "My StatLine",
    title: SHARE_TITLE,
    description: SHARE_BLURB,
    url: "/",
    locale: "en_US",
  },
  twitter: {
    card: "summary_large_image",
    title: SHARE_TITLE,
    description: SHARE_BLURB,
  },
  appleWebApp: { capable: true, title: "StatLine", statusBarStyle: "black-translucent" },
  formatDetection: { telephone: false },
  // Tells AdSense this site belongs to the StatLine publisher account.
  other: { "google-adsense-account": ADSENSE_CLIENT },
};

export const viewport: Viewport = {
  themeColor: "#0A1222",
  width: "device-width",
  initialScale: 1,
  // Draw under the iPhone notch/home bar; CSS pads with env(safe-area-inset-*).
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // data-theme can change before React loads (saved light theme), hence suppressHydrationWarning.
    <html lang="en" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootScript }} />
      </head>
      <body>
        <Suspense>
          <Providers>{children}</Providers>
        </Suspense>
        {/* AdSense: loads after the page is interactive; ads only show where an <AdSlot> sits. */}
        <Script
          src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_CLIENT}`}
          strategy="afterInteractive"
          crossOrigin="anonymous"
        />
      </body>
    </html>
  );
}
