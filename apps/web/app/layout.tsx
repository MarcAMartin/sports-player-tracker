import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Providers } from "@/lib/providers";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "StatLine - Player Tracker", template: "%s · StatLine" },
  description: "Track your favorite athletes across the NBA, NFL, MLB, NHL and soccer.",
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
    <html lang="en">
      <body>
        <Suspense>
          <Providers>{children}</Providers>
        </Suspense>
      </body>
    </html>
  );
}
