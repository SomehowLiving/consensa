import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Providers } from "./providers";
import "./globals.css";

export const metadata: Metadata = {
  title: "Consensa — Live Consensus Feed",
  description:
    "Three methodologically distinct signals, committed and revealed on-chain, must agree before a trade fires.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-ink-950 font-sans text-ink-100 antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
