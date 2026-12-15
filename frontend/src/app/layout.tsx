import type { Metadata } from "next";
import "./globals.css";
import { AppProvider } from "@/i18n/AppContext";
import { Navbar } from "@/components/Navbar";

export const metadata: Metadata = {
  title: "StockPilot — US & HKEX Trading Decision Terminal",
  description: "Self-hosted stock monitoring, decision scoring, paper trading, and alert terminal for US & HKEX markets.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen">
        <AppProvider>
          <Navbar />
          <main className="max-w-7xl mx-auto px-4 py-6">{children}</main>
        </AppProvider>
      </body>
    </html>
  );
}
