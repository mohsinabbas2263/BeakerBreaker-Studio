import type { Metadata, Viewport } from "next";
import "./globals.css";
import Providers from "@/components/layout/Providers";
import { ToastHost } from "@/components/ui/Toast";

export const metadata: Metadata = {
  title: "Beaker Breakers Studio",
  description: "AI-powered gamified virtual chemistry laboratory for secondary schools",
  manifest: "/manifest.json",
};

export const viewport: Viewport = {
  themeColor: "#4FC3F7",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Providers>{children}</Providers>
        <ToastHost />
      </body>
    </html>
  );
}
