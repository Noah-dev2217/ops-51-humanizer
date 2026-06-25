import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "OPS-51 — FascinateCopy Humanizer",
  description: "Internal AI-tell humanizer loop.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
