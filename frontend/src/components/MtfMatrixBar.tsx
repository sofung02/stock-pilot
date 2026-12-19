"use client";

import { CalendarClock, Layers } from "lucide-react";
import { useApp } from "@/i18n/AppContext";
import type { FundamentalSnapshot, MtfSignal } from "@/lib/types";

interface Props {
  mtf: MtfSignal[];
  fundamentals: FundamentalSnapshot;
  activeInterval: string;
  onSelectInterval: (iv: "15m" | "1h" | "1d" | "1wk") => void;
}

const SIG_COLOR: Record<string, string> = {
  STRONG_BUY: "bg-emerald-500/20 text-emerald-400 border-emerald-500/40",
  BUY: "bg-emerald-500/10 text-emerald-300 border-emerald-500/30",
  NEUTRAL: "bg-slate-700/40 text-slate-300 border-slate-600/40",
  SELL: "bg-rose-500/10 text-rose-300 border-rose-500/30",
  STRONG_SELL: "bg-rose-500/20 text-rose-400 border-rose-500/40",
};

export function MtfAndFundamentalsStrip({ mtf, fundamentals, activeInterval, onSelectInterval }: Props) {
  const { t } = useApp();

  const metrics = [
    { label: t("Mkt Cap", "市值"), val: fundamentals.market_cap_b ? `$${fundamentals.market_cap_b}B` : "-" },
    { label: "P/E (TTM)", val: fundamentals.pe_ttm ?? "-" },
    { label: "Fwd P/E", val: fundamentals.forward_pe ?? "-" },
    { label: t("Rev YoY", "營收增速"), val: fundamentals.rev_growth_pct != null ? `${fundamentals.rev_growth_pct}%` : "-" },
    { label: t("Gross Mgn", "毛利率"), val: fundamentals.gross_margin_pct != null ? `${fundamentals.gross_margin_pct}%` : "-" },
    { label: t("Div Yield", "股息率"), val: fundamentals.dividend_yield_pct != null ? `${fundamentals.dividend_yield_pct}%` : "-" },
  ];

  return (
    <div className="bg-white dark:bg-[#0B101B] border-b border-slate-200 dark:border-[#1C2536]">
      {/* Multi-Timeframe Signal Matrix */}
      <div className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/70 dark:border-[#151D2B]">
        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
          <Layers className="w-3.5 h-3.5 text-indigo-400" />
          {t("Multi-Timeframe Consensus", "多週期信號共振")}
        </div>
        <div className="grid grid-cols-4 gap-2 flex-1 max-w-2xl">
          {mtf.map((row) => {
            const isSelected = row.interval === activeInterval;
            return (
              <button
                key={row.interval}
                onClick={() => onSelectInterval(row.interval as "15m" | "1h" | "1d" | "1wk")}
                className={`px-2 py-1 rounded border text-left transition flex items-center justify-between gap-1 ${
                  SIG_COLOR[row.signal] || SIG_COLOR.NEUTRAL
                } ${isSelected ? "ring-1 ring-indigo-400" : "opacity-85 hover:opacity-100"}`}
              >
                <div>
                  <div className="text-[10px] font-black">{row.label}</div>
                  <div className="text-[9px] opacity-80 tabular-nums">RSI {row.rsi14 ?? "-"}</div>
                </div>
                <span className="text-[10px] font-bold tracking-tight">
                  {row.signal.replace("_", " ")}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Inline Fundamentals & Next Earnings Strip */}
      <div className="px-3 py-1.5 flex flex-wrap items-center justify-between gap-3 text-[11px] tabular-nums">
        <div className="flex flex-wrap items-center gap-4">
          {metrics.map((m) => (
            <div key={m.label} className="flex items-center gap-1.5">
              <span className="text-slate-400">{m.label}</span>
              <span className="font-bold text-slate-800 dark:text-slate-100">{m.val}</span>
            </div>
          ))}
        </div>

        {fundamentals.next_earnings_date && (
          <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-amber-500/10 border border-amber-500/25 text-amber-400 font-medium">
            <CalendarClock className="w-3.5 h-3.5" />
            <span>
              {t("Earnings:", "財報日：")} {fundamentals.next_earnings_date}
              {fundamentals.days_to_earnings != null ? ` (${fundamentals.days_to_earnings}d)` : ""}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
