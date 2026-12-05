import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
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
};

export const viewport: Viewport = {
  themeColor: "#070B12",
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
      </body>
    </html>
  );
}
