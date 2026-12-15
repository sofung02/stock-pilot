"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Activity, Briefcase, Globe, Moon, Search, Settings, Sun } from "lucide-react";
import { useApp } from "@/i18n/AppContext";
import { api } from "@/lib/api";
import type { ProviderHealth } from "@/lib/types";

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { lang, setLang, theme, toggleTheme, colorScheme, toggleColorScheme, t } = useApp();
  const [query, setQuery] = useState("");
  const [providers, setProviders] = useState<ProviderHealth[]>([]);

  useEffect(() => {
    api.getProvidersHealth().then(setProviders).catch(() => {});
  }, []);

  const handleJump = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    router.push(`/stock/${encodeURIComponent(trimmed)}`);
    setQuery("");
  };

  const navLinks = [
    { href: "/", label: t("Command Center", "總覽終端"), icon: Activity },
    { href: "/portfolio", label: t("Paper Portfolio", "模擬組合"), icon: Briefcase },
    { href: "/settings", label: t("Alerts & Settings", "預警與設定"), icon: Settings },
  ];

  const liveProvider = providers.find((p) => p.connected && p.mode === "realtime");
  const fallbackProvider = providers.find((p) => p.connected);

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-[#0B0F17]/95 backdrop-blur">
      <div className="max-w-7xl mx-auto px-4 h-14 flex items-center justify-between gap-4">
        <div className="flex items-center gap-6">
          <Link href="/" className="flex items-center gap-2 font-bold tracking-tight text-slate-900 dark:text-white">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600 text-white text-xs font-black">
              SP
            </span>
            <span className="text-base">StockPilot</span>
            <span className="hidden sm:inline-block text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-400 border border-indigo-500/30">
              US · HKEX
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-1">
            {navLinks.map(({ href, label, icon: Icon }) => {
              const active = pathname === href;
              return (
                <Link
                  key={href}
                  href={href}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition ${
                    active
                      ? "bg-indigo-600 text-white"
                      : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {label}
                </Link>
              );
            })}
          </nav>
        </div>

        <form onSubmit={handleJump} className="flex-1 max-w-xs hidden sm:block">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("Jump to ticker (NVDA, 00700)...", "輸入代號 (NVDA, 00700)...")}
              className="w-full pl-9 pr-3 py-1.5 text-sm rounded-lg bg-slate-100 dark:bg-[#121826] border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
        </form>

        <div className="flex items-center gap-2">
          <Link
            href="/settings"
            className="hidden lg:inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-[#121826]"
            title={t("Market Data Provider Status", "行情數據源狀態")}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                liveProvider ? "bg-emerald-400" : fallbackProvider ? "bg-amber-400" : "bg-rose-500"
              }`}
            />
            <span className="text-slate-600 dark:text-slate-300">
              {liveProvider
                ? `${liveProvider.name.toUpperCase()} Live`
                : fallbackProvider
                ? `${fallbackProvider.name.toUpperCase()} (${fallbackProvider.mode})`
                : t("Offline", "離線")}
            </span>
          </Link>

          <button
            onClick={toggleColorScheme}
            className="text-xs px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            title={t("Toggle US Green-Up / HK Red-Up Colors", "切換美股綠升紅跌 / 港股紅升綠跌")}
          >
            {colorScheme === "us" ? "US 🟢▲" : "HK 🔴▲"}
          </button>

          <button
            onClick={() => setLang(lang === "en" ? "zh" : "en")}
            className="inline-flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Globe className="w-3.5 h-3.5" />
            {lang === "en" ? "繁中" : "EN"}
          </button>

          <button
            onClick={toggleTheme}
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Toggle Theme"
          >
            {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </header>
  );
}
