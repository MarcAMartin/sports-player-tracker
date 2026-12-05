import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Providers } from "@/lib/providers";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Player Radar", template: "%s · Player Radar" },
  description: "Track your favorite athletes across the NBA, NFL, MLB, NHL and soccer.",
};

export const viewport: Viewport = {
  themeColor: "#070B12",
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
