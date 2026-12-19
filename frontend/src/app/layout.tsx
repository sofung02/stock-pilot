import type { Metadata } from "next";
import "./globals.css";
import { AppProvider } from "@/i18n/AppContext";
import { Navbar } from "@/components/Navbar";

export const metadata: Metadata = {
  title: "StockPilot — US & HKEX Trading Terminal",
  description: "Single-screen US & HKEX desktop trading terminal with chart overlays, MTF signals, live news, fundamentals, and AI Analyst.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-slate-50 dark:bg-[#080C14] text-slate-900 dark:text-slate-100">
        <AppProvider>
          <Navbar />
          <main className="w-full">{children}</main>
        </AppProvider>
      </body>
    </html>
  );
}
