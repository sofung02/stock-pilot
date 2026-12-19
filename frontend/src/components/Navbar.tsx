"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Activity, Briefcase, Globe, Moon, Search, Settings, Sun } from "lucide-react";
import { useApp } from "@/i18n/AppContext";
import { api } from "@/lib/api";
import type { ProviderHealth, Quote } from "@/lib/types";

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { lang, setLang, theme, toggleTheme, colorScheme, toggleColorScheme, t, upClass, downClass } = useApp();
  const [query, setQuery] = useState("");
  const [providers, setProviders] = useState<ProviderHealth[]>([]);
  const [benchmarks, setBenchmarks] = useState<Quote[]>([]);
  const [fx, setFx] = useState<number>(7.78);

  useEffect(() => {
    api.getProvidersHealth().then(setProviders).catch(() => {});
    api
      .getMarketPulse()
      .then((res) => {
        setBenchmarks(res.benchmarks);
        setFx(res.usd_hkd_rate);
      })
      .catch(() => {});
  }, []);

  const handleJump = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    router.push(`/?symbol=${encodeURIComponent(trimmed)}`);
    setQuery("");
  };

  const navLinks = [
    { href: "/", label: t("Terminal", "交易終端"), icon: Activity },
    { href: "/portfolio", label: t("Portfolio", "模擬組合"), icon: Briefcase },
    { href: "/settings", label: t("Settings", "設定"), icon: Settings },
  ];

  const liveProvider = providers.find((p) => p.connected && p.mode === "realtime");
  const fallbackProvider = providers.find((p) => p.connected);

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 dark:border-[#1C2536] bg-white/95 dark:bg-[#080C14]/95 backdrop-blur">
      <div className="px-3 h-12 flex items-center justify-between gap-3">
        <div className="flex items-center gap-4">
          <Link href="/" className="flex items-center gap-2 font-bold tracking-tight text-slate-900 dark:text-white">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded bg-indigo-600 text-white text-[11px] font-black">
              SP
            </span>
            <span className="text-sm font-black tracking-tight">StockPilot</span>
          </Link>

          <nav className="hidden md:flex items-center gap-1">
            {navLinks.map(({ href, label, icon: Icon }) => {
              const active = pathname === href;
              return (
                <Link
                  key={href}
                  href={href}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition ${
                    active
                      ? "bg-indigo-600 text-white"
                      : "text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#121928]"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {label}
                </Link>
              );
            })}
          </nav>

          {/* Compact Inline Market Ticker Tape */}
          <div className="hidden xl:flex items-center gap-3 pl-3 border-l border-slate-200 dark:border-[#1C2536] text-[11px] tabular-nums">
            {benchmarks.map((b) => {
              const isUp = b.change >= 0;
              return (
                <Link
                  key={b.symbol}
                  href={`/?symbol=${encodeURIComponent(b.symbol)}`}
                  className="flex items-center gap-1.5 hover:opacity-80"
                >
                  <span className="font-bold text-slate-600 dark:text-slate-300">
                    {b.symbol.replace("US.", "").replace("HK.", "")}
                  </span>
                  <span className="font-semibold">{b.price.toFixed(2)}</span>
                  <span className={`font-semibold ${isUp ? upClass : downClass}`}>
                    {isUp ? "+" : ""}
                    {b.change_pct.toFixed(2)}%
                  </span>
                </Link>
              );
            })}
            <span className="text-slate-500">USD/HKD {fx.toFixed(3)}</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <form onSubmit={handleJump} className="hidden sm:block w-44">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("Ticker (NVDA, 00700)", "代號 (NVDA, 00700)")}
                className="w-full pl-8 pr-2.5 py-1 text-xs rounded-md bg-slate-100 dark:bg-[#0F1623] border border-slate-200 dark:border-[#1C2536] focus:outline-none focus:border-indigo-500"
              />
            </div>
          </form>

          <Link
            href="/settings"
            className="hidden lg:inline-flex items-center gap-1.5 text-[11px] px-2 py-1 rounded-md border border-slate-200 dark:border-[#1C2536] bg-slate-100 dark:bg-[#0F1623]"
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                liveProvider ? "bg-emerald-400" : fallbackProvider ? "bg-amber-400" : "bg-rose-500"
              }`}
            />
            <span className="text-slate-600 dark:text-slate-300 font-medium">
              {liveProvider
                ? `${liveProvider.name.toUpperCase()} Live`
                : fallbackProvider
                ? `${fallbackProvider.name.toUpperCase()}`
                : "Offline"}
            </span>
          </Link>

          <button
            onClick={toggleColorScheme}
            className="text-[11px] px-2 py-1 rounded-md border border-slate-200 dark:border-[#1C2536] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#121928]"
            title={t("Toggle US Green-Up / HK Red-Up", "切換美股綠升 / 港股紅升")}
          >
            {colorScheme === "us" ? "US 🟢▲" : "HK 🔴▲"}
          </button>

          <button
            onClick={() => setLang(lang === "en" ? "zh" : "en")}
            className="inline-flex items-center gap-1 text-[11px] px-2 py-1 rounded-md border border-slate-200 dark:border-[#1C2536] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#121928]"
          >
            <Globe className="w-3 h-3" />
            {lang === "en" ? "繁中" : "EN"}
          </button>

          <button
            onClick={toggleTheme}
            className="p-1 rounded-md border border-slate-200 dark:border-[#1C2536] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#121928]"
            aria-label="Toggle Theme"
          >
            {theme === "dark" ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>
    </header>
  );
}
