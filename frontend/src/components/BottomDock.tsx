"use client";

import { useEffect, useState } from "react";
import { Bell, Briefcase, Radar } from "lucide-react";
import { useApp } from "@/i18n/AppContext";
import { api } from "@/lib/api";
import { Sparkline } from "@/components/Sparkline";
import type { AlertEvent, PortfolioSummary, ScannerRow } from "@/lib/types";

interface Props {
  portfolio: PortfolioSummary | null;
  events: AlertEvent[];
  onSelectSymbol: (sym: string) => void;
  onRefreshPortfolio: () => void;
  onNotify: (msg: string) => void;
}

export function BottomDock({ portfolio, events, onSelectSymbol, onRefreshPortfolio, onNotify }: Props) {
  const { lang, t, upClass, downClass, upHex, downHex } = useApp();
  const [tab, setTab] = useState<"scanner" | "positions" | "alerts">("scanner");
  const [scanMarket, setScanMarket] = useState<"ALL" | "US" | "HK">("ALL");
  const [scanSetup, setScanSetup] = useState<string>("ALL");
  const [scannerRows, setScannerRows] = useState<ScannerRow[]>([]);

  useEffect(() => {
    api.getScanner(scanMarket, scanSetup).then(setScannerRows).catch(() => {});
  }, [scanMarket, scanSetup]);

  const handleClosePosition = async (symbol: string, qty: number) => {
    try {
      await api.placePaperOrder({ symbol, side: "SELL", quantity: qty, notes: "Closed from terminal dock" });
      onNotify(t(`Closed paper position ${symbol}`, `已平倉模擬持倉：${symbol}`));
      onRefreshPortfolio();
    } catch (err) {
      onNotify(String(err));
    }
  };

  return (
    <section className="bg-white dark:bg-[#0B101B] flex flex-col">
      {/* Dock Tab Header */}
      <div className="px-3 h-9 border-b border-slate-200 dark:border-[#1C2536] flex items-center justify-between gap-3">
        <div className="flex items-center gap-1 text-xs font-bold">
          <button
            onClick={() => setTab("scanner")}
            className={`px-2.5 py-1 rounded flex items-center gap-1.5 ${
              tab === "scanner" ? "bg-indigo-600 text-white" : "text-slate-400 hover:text-white"
            }`}
          >
            <Radar className="w-3.5 h-3.5" />
            {t("Live Market Scanner", "實時市場掃描")} ({scannerRows.length})
          </button>
          <button
            onClick={() => setTab("positions")}
            className={`px-2.5 py-1 rounded flex items-center gap-1.5 ${
              tab === "positions" ? "bg-indigo-600 text-white" : "text-slate-400 hover:text-white"
            }`}
          >
            <Briefcase className="w-3.5 h-3.5" />
            {t("Open Positions", "模擬持倉")} ({portfolio?.positions.length ?? 0})
          </button>
          <button
            onClick={() => setTab("alerts")}
            className={`px-2.5 py-1 rounded flex items-center gap-1.5 ${
              tab === "alerts" ? "bg-indigo-600 text-white" : "text-slate-400 hover:text-white"
            }`}
          >
            <Bell className="w-3.5 h-3.5" />
            {t("Signal Feed", "信號紀錄")} ({events.length})
          </button>
        </div>

        {tab === "scanner" && (
          <div className="flex items-center gap-2 text-[11px]">
            <div className="inline-flex rounded bg-slate-100 dark:bg-[#080C14] p-0.5">
              {(["ALL", "US", "HK"] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => setScanMarket(m)}
                  className={`px-2 py-0.5 rounded font-semibold ${
                    scanMarket === m ? "bg-indigo-600 text-white" : "text-slate-400"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
            <select
              value={scanSetup}
              onChange={(e) => setScanSetup(e.target.value)}
              className="px-2 py-0.5 rounded bg-slate-100 dark:bg-[#080C14] border border-slate-200 dark:border-[#1C2536] text-[11px]"
            >
              <option value="ALL">{t("All Setups", "全部形態")}</option>
              <option value="BREAKOUT">{t("52W Breakout", "逼近新高突破")}</option>
              <option value="MOMENTUM">{t("Bullish Momentum", "強勢動能")}</option>
              <option value="OVERSOLD">{t("RSI Oversold", "RSI 超賣反彈")}</option>
              <option value="VOL_SURGE">{t("Volume Surge", "放量異動")}</option>
            </select>
          </div>
        )}

        {tab === "positions" && portfolio && (
          <div className="hidden md:flex items-center gap-4 text-[11px] tabular-nums">
            <span className="text-slate-400">
              {t("Equity:", "總權益:")} <strong className="text-white">${portfolio.total_equity_usd.toLocaleString()}</strong>
            </span>
            <span className="text-slate-400">
              {t("P&L:", "盈虧:")}{" "}
              <strong className={portfolio.total_unrealized_pnl_usd >= 0 ? upClass : downClass}>
                {portfolio.total_unrealized_pnl_usd >= 0 ? "+" : ""}${portfolio.total_unrealized_pnl_usd.toLocaleString()}
              </strong>
            </span>
            <span className="text-amber-400">
              {t("Heat:", "風險:")} {portfolio.portfolio_heat_pct.toFixed(2)}%
            </span>
          </div>
        )}
      </div>

      {/* Dock Content */}
      <div className="overflow-x-auto max-h-60 overflow-y-auto">
        {tab === "scanner" && (
          <table className="w-full text-xs tabular-nums">
            <thead className="sticky top-0 bg-slate-50 dark:bg-[#080C14] text-[10px] uppercase text-slate-400 border-b border-slate-200 dark:border-[#1C2536]">
              <tr>
                <th className="text-left px-3 py-2">{t("Ticker", "代號")}</th>
                <th className="text-left px-2 py-2">{t("Trend", "走勢")}</th>
                <th className="text-right px-2 py-2">{t("Price", "現價")}</th>
                <th className="text-right px-2 py-2">{t("Chg%", "漲跌")}</th>
                <th className="text-right px-2 py-2">{t("Score", "評分")}</th>
                <th className="text-right px-2 py-2">RSI</th>
                <th className="text-right px-2 py-2">{t("Stop / T1", "止損 / 目標")}</th>
                <th className="text-left px-3 py-2">{t("Setup Tags", "信號標籤")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-[#151D2B]">
              {scannerRows.map((row) => {
                const isUp = row.change_pct >= 0;
                return (
                  <tr
                    key={row.symbol}
                    onClick={() => onSelectSymbol(row.symbol)}
                    className="cursor-pointer hover:bg-indigo-600/10 transition"
                  >
                    <td className="px-3 py-2">
                      <span className="font-bold text-slate-900 dark:text-white">{row.symbol}</span>{" "}
                      <span className="text-[11px] text-slate-400">{lang === "zh" ? row.name_zh : row.name_en}</span>
                    </td>
                    <td className="px-2 py-2">
                      <Sparkline values={row.sparkline} color={isUp ? upHex : downHex} width={48} height={16} />
                    </td>
                    <td className="text-right px-2 py-2 font-semibold">{row.price.toFixed(2)}</td>
                    <td className={`text-right px-2 py-2 font-semibold ${isUp ? upClass : downClass}`}>
                      {isUp ? "+" : ""}
                      {row.change_pct.toFixed(2)}%
                    </td>
                    <td className="text-right px-2 py-2 font-bold text-indigo-400">{Math.round(row.trading_score)}</td>
                    <td className="text-right px-2 py-2 text-slate-400">{row.rsi14 ?? "-"}</td>
                    <td className="text-right px-2 py-2 text-slate-400">
                      <span className="text-rose-400">{row.stop_loss}</span> /{" "}
                      <span className="text-emerald-400">{row.target_1}</span>
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex flex-wrap gap-1">
                        {row.setup_tags.map((tag) => (
                          <span
                            key={tag}
                            className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-300"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}

        {tab === "positions" && (
          <table className="w-full text-xs tabular-nums">
            <thead className="sticky top-0 bg-slate-50 dark:bg-[#080C14] text-[10px] uppercase text-slate-400 border-b border-slate-200 dark:border-[#1C2536]">
              <tr>
                <th className="text-left px-3 py-2">{t("Symbol", "代號")}</th>
                <th className="text-right px-2 py-2">{t("Qty", "持股")}</th>
                <th className="text-right px-2 py-2">{t("Avg Cost", "成本")}</th>
                <th className="text-right px-2 py-2">{t("Last", "現價")}</th>
                <th className="text-right px-2 py-2">{t("P&L", "未實現盈虧")}</th>
                <th className="text-right px-2 py-2">{t("Stop / Target", "止損 / 目標")}</th>
                <th className="text-right px-3 py-2">{t("Action", "操作")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-[#151D2B]">
              {(!portfolio || portfolio.positions.length === 0) ? (
                <tr>
                  <td colSpan={7} className="text-center py-8 text-slate-400">
                    {t("No open paper positions. Use the Trade & Alert tab on the right to place a paper order.", "暫無模擬持倉，可於右側「下單與預警」分頁快速模擬下單。")}
                  </td>
                </tr>
              ) : (
                portfolio.positions.map((pos) => {
                  const isUp = pos.unrealized_pnl >= 0;
                  return (
                    <tr
                      key={pos.symbol}
                      onClick={() => onSelectSymbol(pos.symbol)}
                      className="cursor-pointer hover:bg-indigo-600/10"
                    >
                      <td className="px-3 py-2 font-bold">
                        {pos.symbol}{" "}
                        <span className="font-normal text-slate-400">{lang === "zh" ? pos.name_zh : pos.name_en}</span>
                      </td>
                      <td className="text-right px-2 py-2">{pos.quantity}</td>
                      <td className="text-right px-2 py-2">{pos.avg_cost.toFixed(2)}</td>
                      <td className="text-right px-2 py-2 font-semibold">{pos.last_price.toFixed(2)}</td>
                      <td className={`text-right px-2 py-2 font-bold ${isUp ? upClass : downClass}`}>
                        {isUp ? "+" : ""}
                        {pos.unrealized_pnl.toLocaleString()} ({pos.unrealized_pnl_pct}%)
                      </td>
                      <td className="text-right px-2 py-2 text-slate-400">
                        {pos.stop_loss ?? "-"} / {pos.take_profit ?? "-"}
                      </td>
                      <td className="text-right px-3 py-2">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleClosePosition(pos.symbol, pos.quantity);
                          }}
                          className="px-2 py-0.5 rounded bg-rose-600/20 text-rose-400 hover:bg-rose-600 hover:text-white text-[10px] font-bold"
                        >
                          {t("Close", "平倉")}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        )}

        {tab === "alerts" && (
          <div className="p-3 space-y-2 text-xs">
            {events.length === 0 ? (
              <div className="text-center py-6 text-slate-400">
                {t("No triggered alerts yet. Create a rule in the Trade & Alert panel.", "暫無觸發紀錄，請於右側面板建立預警規則。")}
              </div>
            ) : (
              events.map((ev) => (
                <div
                  key={ev.id}
                  onClick={() => onSelectSymbol(ev.symbol)}
                  className="cursor-pointer p-2 rounded bg-slate-50 dark:bg-[#0F1623] border border-slate-200 dark:border-[#1C2536] flex items-center justify-between gap-3"
                >
                  <div>
                    <span className="font-bold text-indigo-400 mr-2">{ev.symbol}</span>
                    <span className="text-slate-700 dark:text-slate-200">
                      {lang === "zh" ? ev.message_zh : ev.message_en}
                    </span>
                  </div>
                  <span className="text-[10px] text-slate-400 flex-shrink-0">
                    {new Date(ev.triggered_at).toLocaleTimeString()}
                  </span>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </section>
  );
}
