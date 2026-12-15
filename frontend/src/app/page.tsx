"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Bell, Plus, RefreshCw, Trash2 } from "lucide-react";
import { useApp } from "@/i18n/AppContext";
import { api } from "@/lib/api";
import type { AlertEvent, PortfolioSummary, Quote, WatchlistRow } from "@/lib/types";

export default function CommandCenterPage() {
  const { lang, t, upClass, downClass } = useApp();
  const [benchmarks, setBenchmarks] = useState<Quote[]>([]);
  const [fxRate, setFxRate] = useState(7.78);
  const [watchlist, setWatchlist] = useState<WatchlistRow[]>([]);
  const [portfolio, setPortfolio] = useState<PortfolioSummary | null>(null);
  const [events, setEvents] = useState<AlertEvent[]>([]);
  const [newSymbol, setNewSymbol] = useState("");
  const [loading, setLoading] = useState(true);
  const [marketFilter, setMarketFilter] = useState<"ALL" | "US" | "HK">("ALL");

  const loadAll = async () => {
    setLoading(true);
    try {
      const [pulse, wl, port, ev] = await Promise.all([
        api.getMarketPulse(),
        api.getWatchlist(),
        api.getPortfolio(),
        api.getAlertEvents(),
      ]);
      setBenchmarks(pulse.benchmarks);
      setFxRate(pulse.usd_hkd_rate);
      setWatchlist(wl);
      setPortfolio(port);
      setEvents(ev);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSymbol.trim()) return;
    await api.addToWatchlist(newSymbol.trim());
    setNewSymbol("");
    loadAll();
  };

  const handleDelete = async (symbol: string) => {
    await api.removeFromWatchlist(symbol);
    setWatchlist((prev) => prev.filter((r) => r.symbol !== symbol));
  };

  const filtered = watchlist.filter((w) => marketFilter === "ALL" || w.quote.market === marketFilter);

  return (
    <div className="space-y-6">
      {/* Market Pulse Strip */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {benchmarks.map((b) => {
          const isUp = b.change >= 0;
          return (
            <Link
              key={b.symbol}
              href={`/stock/${encodeURIComponent(b.symbol)}`}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121826] p-3.5 hover:border-indigo-500/60 transition"
            >
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="font-semibold text-slate-700 dark:text-slate-200">{b.symbol}</span>
                <span>{b.currency}</span>
              </div>
              <div className="text-[11px] text-slate-400 truncate mt-0.5">{lang === "zh" ? b.name_zh : b.name_en}</div>
              <div className="mt-2 flex items-baseline justify-between tabular-nums">
                <span className="text-lg font-bold text-slate-900 dark:text-white">{b.price.toFixed(2)}</span>
                <span className={`text-xs font-semibold ${isUp ? upClass : downClass}`}>
                  {isUp ? "+" : ""}
                  {b.change_pct.toFixed(2)}%
                </span>
              </div>
            </Link>
          );
        })}

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121826] p-3.5">
          <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">USD / HKD</div>
          <div className="text-[11px] text-slate-400 mt-0.5">{t("FX Reference", "參考匯率")}</div>
          <div className="mt-2 text-lg font-bold tabular-nums text-slate-900 dark:text-white">{fxRate.toFixed(4)}</div>
        </div>
      </section>

      {/* Portfolio Quick Banner */}
      {portfolio && (
        <section className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121826] p-4">
            <div className="text-xs text-slate-400">{t("Paper Equity (USD)", "模擬總權益 (USD)")}</div>
            <div className="mt-1 text-xl font-bold tabular-nums">${portfolio.total_equity_usd.toLocaleString()}</div>
            <div className="text-[11px] text-slate-400 tabular-nums">
              HK${portfolio.total_equity_hkd.toLocaleString()}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121826] p-4">
            <div className="text-xs text-slate-400">{t("Unrealized P&L", "未實現盈虧")}</div>
            <div
              className={`mt-1 text-xl font-bold tabular-nums ${
                portfolio.total_unrealized_pnl_usd >= 0 ? upClass : downClass
              }`}
            >
              {portfolio.total_unrealized_pnl_usd >= 0 ? "+" : ""}${portfolio.total_unrealized_pnl_usd.toLocaleString()}
            </div>
            <div className="text-[11px] text-slate-400 tabular-nums">{portfolio.total_unrealized_pnl_pct}%</div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121826] p-4">
            <div className="text-xs text-slate-400">{t("Portfolio Heat (Stop Risk)", "組合風險敞口")}</div>
            <div className="mt-1 text-xl font-bold tabular-nums text-amber-400">
              {portfolio.portfolio_heat_pct.toFixed(2)}%
            </div>
            <div className="text-[11px] text-slate-400 tabular-nums">
              ${portfolio.portfolio_heat_usd.toLocaleString()} {t("at stop", "止損風險")}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121826] p-4">
            <div className="text-xs text-slate-400">{t("US / HK Allocation", "美股 / 港股配置")}</div>
            <div className="mt-1 text-xl font-bold tabular-nums">
              {portfolio.us_exposure_pct}% / {portfolio.hk_exposure_pct}%
            </div>
            <div className="text-[11px] text-slate-400">
              {portfolio.positions.length} {t("open positions", "個持倉")}
            </div>
          </div>
        </section>
      )}

      {/* Main Split: Watchlist + Signal Feed */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121826] overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <h1 className="text-base font-bold">{t("Conviction Watchlist", "自選股決策榜")}</h1>
              <div className="inline-flex rounded-lg bg-slate-100 dark:bg-[#0B0F17] p-0.5 text-xs">
                {(["ALL", "US", "HK"] as const).map((m) => (
                  <button
                    key={m}
                    onClick={() => setMarketFilter(m)}
                    className={`px-2.5 py-1 rounded-md font-medium ${
                      marketFilter === m ? "bg-indigo-600 text-white" : "text-slate-500 dark:text-slate-400"
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <form onSubmit={handleAdd} className="flex items-center gap-1.5">
                <input
                  value={newSymbol}
                  onChange={(e) => setNewSymbol(e.target.value)}
                  placeholder={t("Add ticker (e.g. 00700)", "新增代號 (如 00700)")}
                  className="px-2.5 py-1.5 text-xs rounded-lg bg-slate-100 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-700 w-40"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {t("Add", "加入")}
                </button>
              </form>
              <button
                onClick={loadAll}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                title={t("Refresh", "刷新")}
              >
                <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-xs text-slate-400 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F17]/60">
                <tr>
                  <th className="text-left px-4 py-2.5">{t("Ticker", "代號 / 名稱")}</th>
                  <th className="text-right px-3 py-2.5">{t("Price", "現價")}</th>
                  <th className="text-right px-3 py-2.5">{t("Chg %", "漲跌幅")}</th>
                  <th className="text-right px-3 py-2.5">{t("RSI(14)", "RSI(14)")}</th>
                  <th className="text-right px-3 py-2.5">{t("Trade", "短線分")}</th>
                  <th className="text-right px-3 py-2.5">{t("Invest", "長線分")}</th>
                  <th className="text-center px-3 py-2.5">{t("Bias", "建議")}</th>
                  <th className="px-2 py-2.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800/70 tabular-nums">
                {filtered.map((row) => {
                  const isUp = row.quote.change >= 0;
                  return (
                    <tr
                      key={row.symbol}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition"
                    >
                      <td className="px-4 py-3">
                        <Link href={`/stock/${encodeURIComponent(row.symbol)}`} className="block group">
                          <div className="font-bold text-slate-900 dark:text-white group-hover:text-indigo-400">
                            {row.symbol}
                          </div>
                          <div className="text-xs text-slate-400">
                            {lang === "zh" ? row.quote.name_zh : row.quote.name_en}
                          </div>
                        </Link>
                      </td>
                      <td className="text-right px-3 py-3 font-semibold">
                        {row.quote.price.toFixed(2)}{" "}
                        <span className="text-[10px] text-slate-400">{row.quote.currency}</span>
                      </td>
                      <td className={`text-right px-3 py-3 font-semibold ${isUp ? upClass : downClass}`}>
                        {isUp ? "+" : ""}
                        {row.quote.change_pct.toFixed(2)}%
                      </td>
                      <td className="text-right px-3 py-3 text-slate-500 dark:text-slate-300">
                        {row.rsi14 ?? "-"}
                      </td>
                      <td className="text-right px-3 py-3 font-bold text-sky-400">{Math.round(row.trading_score)}</td>
                      <td className="text-right px-3 py-3 font-bold text-indigo-400">
                        {Math.round(row.investing_score)}
                      </td>
                      <td className="text-center px-3 py-3">
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                          {row.bias.replace("_", " ")}
                        </span>
                      </td>
                      <td className="px-2 py-3 text-right">
                        <button
                          onClick={() => handleDelete(row.symbol)}
                          className="text-slate-400 hover:text-rose-400 p-1"
                          title={t("Remove", "移除")}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Live Signal Feed */}
        <div className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121826] p-4 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-bold flex items-center gap-2">
              <Bell className="w-4 h-4 text-amber-400" />
              {t("Signal & Alert Feed", "信號與預警動態")}
            </h2>
            <Link href="/settings" className="text-xs text-indigo-400 hover:underline">
              {t("Manage Rules", "管理規則")}
            </Link>
          </div>
          {events.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-10 text-xs text-slate-400 space-y-2">
              <p>{t("No alert signals triggered yet.", "暫未觸發任何預警信號。")}</p>
              <p>
                {t(
                  "Open any stock or go to Alerts & Settings to configure Telegram/Discord rules.",
                  "點擊任意股票或前往「預警與設定」配置 Telegram / Discord 規則。"
                )}
              </p>
            </div>
          ) : (
            <ul className="space-y-2.5 overflow-y-auto max-h-[460px]">
              {events.map((ev) => (
                <li
                  key={ev.id}
                  className="p-3 rounded-lg bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-800 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <Link
                      href={`/stock/${encodeURIComponent(ev.symbol)}`}
                      className="font-bold text-indigo-400 hover:underline"
                    >
                      {ev.symbol}
                    </Link>
                    <span className="text-[10px] text-slate-400">
                      {new Date(ev.triggered_at).toLocaleTimeString()}
                    </span>
                  </div>
                  <p className="text-slate-700 dark:text-slate-300">
                    {lang === "zh" ? ev.message_zh : ev.message_en}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
