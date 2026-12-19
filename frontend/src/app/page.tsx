"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, RefreshCw } from "lucide-react";
import { BottomDock } from "@/components/BottomDock";
import { CandlestickChart } from "@/components/CandlestickChart";
import { MtfAndFundamentalsStrip } from "@/components/MtfMatrixBar";
import { RightAnalystPanel } from "@/components/RightAnalystPanel";
import { WatchlistRail } from "@/components/WatchlistRail";
import { useApp } from "@/i18n/AppContext";
import { api } from "@/lib/api";
import type { AlertEvent, PortfolioSummary, TerminalBundle, WatchlistRow } from "@/lib/types";

function TradingTerminalWorkspace() {
  const searchParams = useSearchParams();
  const initialParam = searchParams.get("symbol") || "HK.00700";
  const { lang, t, upClass, downClass } = useApp();

  const [activeSymbol, setActiveSymbol] = useState(initialParam);
  const [interval, setInterval] = useState<"15m" | "1h" | "1d" | "1wk">("1d");
  const [mode, setMode] = useState<"trading" | "investing">("trading");

  const [watchlist, setWatchlist] = useState<WatchlistRow[]>([]);
  const [bundle, setBundle] = useState<TerminalBundle | null>(null);
  const [portfolio, setPortfolio] = useState<PortfolioSummary | null>(null);
  const [events, setEvents] = useState<AlertEvent[]>([]);
  const [loadingSymbol, setLoadingSymbol] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    const paramSym = searchParams.get("symbol");
    if (paramSym && paramSym !== activeSymbol) {
      setActiveSymbol(paramSym);
    }
  }, [searchParams, activeSymbol]);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const loadSideData = useCallback(async () => {
    try {
      const [wl, port, ev] = await Promise.all([api.getWatchlist(), api.getPortfolio(), api.getAlertEvents()]);
      setWatchlist(wl);
      setPortfolio(port);
      setEvents(ev);
    } catch (err) {
      console.error(err);
    }
  }, []);

  const loadTerminal = useCallback(async (sym: string, iv: "15m" | "1h" | "1d" | "1wk", m: "trading" | "investing") => {
    setLoadingSymbol(true);
    try {
      const data = await api.getTerminalBundle(sym, iv, m);
      setBundle(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingSymbol(false);
    }
  }, []);

  useEffect(() => {
    loadSideData();
  }, [loadSideData]);

  useEffect(() => {
    loadTerminal(activeSymbol, interval, mode);
  }, [activeSymbol, interval, mode, loadTerminal]);

  const handleAddWatchlist = async (sym: string) => {
    const res = await api.addToWatchlist(sym);
    await loadSideData();
    setActiveSymbol(res.symbol);
  };

  const handleRemoveWatchlist = async (sym: string) => {
    await api.removeFromWatchlist(sym);
    setWatchlist((prev) => prev.filter((r) => r.symbol !== sym));
  };

  const q = bundle?.quote;
  const isUp = (q?.change ?? 0) >= 0;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[calc(100vh-3rem)]">
      {toast && (
        <div className="fixed bottom-4 right-4 z-50 flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 text-white text-xs font-semibold shadow-xl">
          <CheckCircle2 className="w-4 h-4" />
          {toast}
        </div>
      )}

      {/* LEFT RAIL: Watchlist with Sparklines */}
      <div className="lg:col-span-2 lg:max-h-[calc(100vh-3rem)] lg:sticky lg:top-12">
        <WatchlistRail
          rows={watchlist}
          activeSymbol={bundle?.symbol || activeSymbol}
          onSelect={(sym) => setActiveSymbol(sym)}
          onAdd={handleAddWatchlist}
          onRemove={handleRemoveWatchlist}
        />
      </div>

      {/* CENTER STAGE: Active Header + Supercharged Chart + MTF/Fundamentals + Bottom Dock */}
      <div className="lg:col-span-7 flex flex-col min-w-0">
        {/* Active Ticker Header Bar */}
        <div className="px-3 py-2 bg-white dark:bg-[#0B101B] border-b border-slate-200 dark:border-[#1C2536] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-black tracking-tight">{q?.symbol || activeSymbol}</h1>
                <span className="text-xs text-slate-500 dark:text-slate-300 font-medium">
                  {q ? (lang === "zh" ? q.name_zh : q.name_en) : ""}
                </span>
                {q && q.lot_size > 1 && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400 font-semibold">
                    {t(`Lot ${q.lot_size}`, `每手 ${q.lot_size}`)}
                  </span>
                )}
              </div>
              <div className="text-[10px] text-slate-400">
                {q?.sector} · {q?.provider}
              </div>
            </div>

            {q && (
              <div className="pl-3 border-l border-slate-200 dark:border-[#1C2536] tabular-nums flex items-baseline gap-2">
                <span className="text-xl font-black">
                  {q.price.toFixed(2)}{" "}
                  <span className="text-[10px] font-normal text-slate-400">{q.currency}</span>
                </span>
                <span className={`text-xs font-bold ${isUp ? upClass : downClass}`}>
                  {isUp ? "+" : ""}
                  {q.change.toFixed(2)} ({isUp ? "+" : ""}
                  {q.change_pct.toFixed(2)}%)
                </span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-md bg-slate-100 dark:bg-[#080C14] p-0.5 text-[11px] font-semibold">
              <button
                onClick={() => setMode("trading")}
                className={`px-2.5 py-1 rounded ${
                  mode === "trading" ? "bg-indigo-600 text-white" : "text-slate-400 hover:text-white"
                }`}
              >
                {t("Trading", "短線交易")}
              </button>
              <button
                onClick={() => setMode("investing")}
                className={`px-2.5 py-1 rounded ${
                  mode === "investing" ? "bg-indigo-600 text-white" : "text-slate-400 hover:text-white"
                }`}
              >
                {t("Investing", "長線投資")}
              </button>
            </div>
            <button
              onClick={() => loadTerminal(activeSymbol, interval, mode)}
              className="p-1.5 rounded border border-slate-200 dark:border-[#1C2536] hover:bg-slate-100 dark:hover:bg-[#121928]"
              title={t("Refresh", "刷新")}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingSymbol ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>

        {/* Supercharged Chart with Buy/Sell Markers, S/R Zones & Stop/Target Lines */}
        {bundle ? (
          <>
            <CandlestickChart
              bars={bundle.bars}
              markers={bundle.markers}
              levels={bundle.levels}
              tradePlan={bundle.decision.trade_plan}
              interval={interval}
              onIntervalChange={setInterval}
              height={400}
            />
            <MtfAndFundamentalsStrip
              mtf={bundle.mtf_matrix}
              fundamentals={bundle.fundamentals}
              activeInterval={interval}
              onSelectInterval={setInterval}
            />
          </>
        ) : (
          <div className="h-[460px] flex items-center justify-center text-xs text-slate-400 bg-white dark:bg-[#0D131F]">
            {t("Loading terminal chart & signals...", "正在載入走勢圖與多週期信號...")}
          </div>
        )}

        {/* Bottom Collapsible Dock: Scanner, Open Positions, Alerts */}
        <BottomDock
          portfolio={portfolio}
          events={events}
          onSelectSymbol={(sym) => setActiveSymbol(sym)}
          onRefreshPortfolio={loadSideData}
          onNotify={notify}
        />
      </div>

      {/* RIGHT RAIL: Persistent AI Analyst + Live News + Quick Trade/Alert */}
      <div className="lg:col-span-3 lg:max-h-[calc(100vh-3rem)] lg:sticky lg:top-12">
        {bundle ? (
          <RightAnalystPanel
            bundle={bundle}
            mode={mode}
            onOrderPlaced={loadSideData}
            onAlertCreated={loadSideData}
            onNotify={notify}
          />
        ) : (
          <div className="h-full flex items-center justify-center text-xs text-slate-400 bg-white dark:bg-[#0B101B] border-l border-slate-200 dark:border-[#1C2536]">
            {t("Initializing AI Analyst...", "正在初始化 AI 分析師...")}
          </div>
        )}
      </div>
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-xs text-slate-400">Loading StockPilot Terminal...</div>}>
      <TradingTerminalWorkspace />
    </Suspense>
  );
}
