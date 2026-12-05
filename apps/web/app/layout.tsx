import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Nav } from "@/components/Nav";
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
        <Providers>
          <Suspense fallback={<header className="nav" />}>
            <Nav />
          </Suspense>
          <main className="container">{children}</main>
          <footer className="footer">Data: ESPN public APIs · Served from your own Player Radar server</footer>
        </Providers>
      </body>
    </html>
  );
}
