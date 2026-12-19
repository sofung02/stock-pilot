"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useApp } from "@/i18n/AppContext";
import { api } from "@/lib/api";
import type { PortfolioSummary, TradeRecord } from "@/lib/types";

export default function PortfolioPage() {
  const { lang, t, upClass, downClass } = useApp();
  const [portfolio, setPortfolio] = useState<PortfolioSummary | null>(null);
  const [trades, setTrades] = useState<TradeRecord[]>([]);
  const [displayCcy, setDisplayCcy] = useState<"USD" | "HKD">("USD");

  const load = async () => {
    const [p, tr] = await Promise.all([api.getPortfolio(), api.getTrades()]);
    setPortfolio(p);
    setTrades(tr);
  };

  useEffect(() => {
    load();
  }, []);

  if (!portfolio) {
    return <div className="py-16 text-center text-sm text-slate-400">{t("Loading portfolio...", "正在載入模擬組合...")}</div>;
  }

  return (
    <div className="max-w-6xl mx-auto px-4 py-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">{t("Paper Portfolio & Risk Ledger", "模擬投資組合與風險帳本")}</h1>
          <p className="text-xs text-slate-400">
            {t("Multi-currency USD & HKD tracking with HKEX board-lot enforcement", "支援美元與港元雙幣種記帳，自動校驗港股每手股數")}
          </p>
        </div>

        <div className="inline-flex rounded-lg bg-slate-200 dark:bg-[#121826] p-1 text-xs">
          {(["USD", "HKD"] as const).map((c) => (
            <button
              key={c}
              onClick={() => setDisplayCcy(c)}
              className={`px-3 py-1 rounded-md font-semibold ${
                displayCcy === c ? "bg-indigo-600 text-white" : "text-slate-500 dark:text-slate-400"
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121826] p-4">
          <div className="text-xs text-slate-400">{t("Total Equity", "總資產淨值")} ({displayCcy})</div>
          <div className="text-2xl font-black mt-1">
            {displayCcy === "USD"
              ? `$${portfolio.total_equity_usd.toLocaleString()}`
              : `HK$${portfolio.total_equity_hkd.toLocaleString()}`}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121826] p-4">
          <div className="text-xs text-slate-400">{t("Cash Balances", "可用現金")}</div>
          <div className="text-sm font-bold mt-1">USD ${portfolio.cash_usd.toLocaleString()}</div>
          <div className="text-sm font-bold text-slate-400">HKD ${portfolio.cash_hkd.toLocaleString()}</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121826] p-4">
          <div className="text-xs text-slate-400">{t("Unrealized P&L", "浮動盈虧")}</div>
          <div
            className={`text-2xl font-black mt-1 ${
              portfolio.total_unrealized_pnl_usd >= 0 ? upClass : downClass
            }`}
          >
            {portfolio.total_unrealized_pnl_usd >= 0 ? "+" : ""}${portfolio.total_unrealized_pnl_usd.toLocaleString()}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121826] p-4">
          <div className="text-xs text-slate-400">{t("Portfolio Heat", "止損總風險")}</div>
          <div className="text-2xl font-black mt-1 text-amber-400">{portfolio.portfolio_heat_pct.toFixed(2)}%</div>
          <div className="text-xs text-slate-400">${portfolio.portfolio_heat_usd.toLocaleString()} USD</div>
        </div>
      </div>

      {/* Positions Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121826] overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 font-bold text-sm">
          {t("Open Positions", "現有持倉")}
        </div>
        {portfolio.positions.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">
            {t("No open positions yet. Open any stock from the Command Center to place your first paper trade.", "暫無持倉。請從總覽終端點選股票並執行模擬下單。")}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs tabular-nums">
              <thead className="text-slate-400 bg-slate-50 dark:bg-[#0B0F17]/60 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="text-left px-4 py-2.5">{t("Symbol", "代號")}</th>
                  <th className="text-right px-3 py-2.5">{t("Qty", "持股")}</th>
                  <th className="text-right px-3 py-2.5">{t("Avg Cost", "成本價")}</th>
                  <th className="text-right px-3 py-2.5">{t("Last", "現價")}</th>
                  <th className="text-right px-3 py-2.5">{t("Mkt Value", "市值")}</th>
                  <th className="text-right px-3 py-2.5">{t("P&L", "盈虧")}</th>
                  <th className="text-right px-3 py-2.5">{t("Stop / Target", "止損 / 目標")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800/60">
                {portfolio.positions.map((pos) => {
                  const isUp = pos.unrealized_pnl >= 0;
                  return (
                    <tr key={pos.symbol} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3">
                        <Link href={`/stock/${encodeURIComponent(pos.symbol)}`} className="font-bold text-indigo-400 hover:underline">
                          {pos.symbol}
                        </Link>
                        <div className="text-[11px] text-slate-400">{lang === "zh" ? pos.name_zh : pos.name_en}</div>
                      </td>
                      <td className="text-right px-3 py-3">{pos.quantity.toLocaleString()}</td>
                      <td className="text-right px-3 py-3">{pos.avg_cost.toFixed(2)}</td>
                      <td className="text-right px-3 py-3 font-semibold">{pos.last_price.toFixed(2)}</td>
                      <td className="text-right px-3 py-3">
                        {pos.currency} {pos.market_value.toLocaleString()}
                      </td>
                      <td className={`text-right px-3 py-3 font-bold ${isUp ? upClass : downClass}`}>
                        {isUp ? "+" : ""}
                        {pos.unrealized_pnl.toLocaleString()} ({pos.unrealized_pnl_pct}%)
                      </td>
                      <td className="text-right px-3 py-3 text-slate-400">
                        {pos.stop_loss ?? "-"} / {pos.take_profit ?? "-"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Trade History */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121826] overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 font-bold text-sm">
          {t("Recent Trade Journal", "近期模擬交易紀錄")}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs tabular-nums">
            <thead className="text-slate-400 bg-slate-50 dark:bg-[#0B0F17]/60 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="text-left px-4 py-2.5">{t("Time", "時間")}</th>
                <th className="text-left px-3 py-2.5">{t("Symbol", "代號")}</th>
                <th className="text-left px-3 py-2.5">{t("Side", "方向")}</th>
                <th className="text-right px-3 py-2.5">{t("Qty", "股數")}</th>
                <th className="text-right px-3 py-2.5">{t("Price", "成交價")}</th>
                <th className="text-right px-3 py-2.5">{t("Fee", "手續費/印花稅")}</th>
                <th className="text-left px-3 py-2.5">{t("Notes", "交易筆記")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800/60">
              {trades.map((tr) => (
                <tr key={tr.id}>
                  <td className="px-4 py-2.5 text-slate-400">{new Date(tr.executed_at).toLocaleString()}</td>
                  <td className="px-3 py-2.5 font-semibold">{tr.symbol}</td>
                  <td className={`px-3 py-2.5 font-bold ${tr.side === "BUY" ? "text-emerald-400" : "text-rose-400"}`}>
                    {tr.side}
                  </td>
                  <td className="text-right px-3 py-2.5">{tr.quantity}</td>
                  <td className="text-right px-3 py-2.5">
                    {tr.currency} {tr.price.toFixed(2)}
                  </td>
                  <td className="text-right px-3 py-2.5 text-slate-400">{tr.fee.toFixed(2)}</td>
                  <td className="px-3 py-2.5 text-slate-400">{tr.notes || "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
