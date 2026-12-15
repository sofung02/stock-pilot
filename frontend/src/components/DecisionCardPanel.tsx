"use client";

import { ArrowUpRight, ShieldAlert, Sparkles, TrendingDown, TrendingUp } from "lucide-react";
import { useApp } from "@/i18n/AppContext";
import type { DecisionCard } from "@/lib/types";

interface Props {
  card: DecisionCard;
  mode: "trading" | "investing";
  onModeChange: (m: "trading" | "investing") => void;
  onQuickPaperTrade?: () => void;
}

const BIAS_STYLE: Record<string, string> = {
  STRONG_BUY: "bg-emerald-500/20 text-emerald-400 border-emerald-500/40",
  ACCUMULATE: "bg-sky-500/20 text-sky-400 border-sky-500/40",
  HOLD: "bg-amber-500/20 text-amber-400 border-amber-500/40",
  TRIM: "bg-orange-500/20 text-orange-400 border-orange-500/40",
  AVOID: "bg-rose-500/20 text-rose-400 border-rose-500/40",
};

export function DecisionCardPanel({ card, mode, onModeChange, onQuickPaperTrade }: Props) {
  const { lang, t } = useApp();
  const plan = card.trade_plan;

  const pillars = [
    { label: t("Technical", "技術面"), value: card.tech_score, color: "bg-sky-500" },
    { label: t("Fundamental", "基本面"), value: card.fund_score, color: "bg-indigo-500" },
    { label: t("AI Sentiment", "情緒與催化"), value: card.sentiment_score, color: "bg-violet-500" },
  ];

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121826] p-5 space-y-5">
      {/* Header & Mode Switch */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-indigo-400" />
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            {t("Unified Decision Card", "綜合決策卡")}
          </h2>
          <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${BIAS_STYLE[card.bias] || ""}`}>
            {card.bias.replace("_", " ")}
          </span>
        </div>

        <div className="inline-flex rounded-lg bg-slate-100 dark:bg-[#0B0F17] p-1 text-xs">
          <button
            onClick={() => onModeChange("trading")}
            className={`px-3 py-1 rounded-md font-medium transition ${
              mode === "trading" ? "bg-indigo-600 text-white" : "text-slate-500 dark:text-slate-400"
            }`}
          >
            {t("Swing / Trading", "短線交易")}
          </button>
          <button
            onClick={() => onModeChange("investing")}
            className={`px-3 py-1 rounded-md font-medium transition ${
              mode === "investing" ? "bg-indigo-600 text-white" : "text-slate-500 dark:text-slate-400"
            }`}
          >
            {t("Long-Term Investing", "長線投資")}
          </button>
        </div>
      </div>

      {/* Composite Score + Pillar Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
        <div className="lg:col-span-4 flex items-center gap-4 p-4 rounded-xl bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-800">
          <div className="relative h-20 w-20 flex-shrink-0 flex items-center justify-center rounded-full border-4 border-indigo-500/80">
            <div className="text-center">
              <div className="text-2xl font-black tabular-nums text-slate-900 dark:text-white">
                {Math.round(card.total_score)}
              </div>
              <div className="text-[10px] text-slate-400">/ 100</div>
            </div>
          </div>
          <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            {lang === "zh" ? card.summary_zh : card.summary_en}
          </p>
        </div>

        <div className="lg:col-span-4 space-y-2.5">
          {pillars.map((p) => (
            <div key={p.label}>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-500 dark:text-slate-400">{p.label}</span>
                <span className="font-semibold tabular-nums text-slate-800 dark:text-slate-200">{p.value}</span>
              </div>
              <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div className={`h-full rounded-full ${p.color}`} style={{ width: `${p.value}%` }} />
              </div>
            </div>
          ))}
        </div>

        {/* ATR Risk & HKEX Board-Lot Position Sizer */}
        <div className="lg:col-span-4 p-4 rounded-xl bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1">
              <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
              {t("ATR Trade Plan", "ATR 交易計劃")} ({plan.account_risk_pct}% {t("Risk", "風險")})
            </span>
            {onQuickPaperTrade && (
              <button
                onClick={onQuickPaperTrade}
                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-indigo-600 hover:bg-indigo-500 text-white font-medium"
              >
                {t("Paper Buy", "模擬買入")}
                <ArrowUpRight className="w-3 h-3" />
              </button>
            )}
          </div>
          <div className="grid grid-cols-3 gap-2 pt-1 tabular-nums">
            <div>
              <div className="text-slate-400">{t("Entry", "參考入場")}</div>
              <div className="font-bold text-slate-900 dark:text-white">{plan.entry_price}</div>
            </div>
            <div>
              <div className="text-slate-400">{t("Stop-Loss", "止損位")}</div>
              <div className="font-bold text-rose-400">{plan.stop_loss}</div>
            </div>
            <div>
              <div className="text-slate-400">{t("Target 2R/3R", "目標 2R/3R")}</div>
              <div className="font-bold text-emerald-400">
                {plan.target_1} / {plan.target_2}
              </div>
            </div>
          </div>
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex justify-between text-slate-500 dark:text-slate-400 tabular-nums">
            <span>
              {t("Suggested Size:", "建議倉位：")}{" "}
              <strong className="text-slate-900 dark:text-white">
                {plan.suggested_shares.toLocaleString()} {t("sh", "股")}
              </strong>
              {plan.lot_size > 1 && ` (${plan.suggested_lots} ${t("lots", "手")})`}
            </span>
            <span>
              {plan.capital_currency} {plan.estimated_capital.toLocaleString()}
            </span>
          </div>
        </div>
      </div>

      {/* Bull vs Bear Thesis */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
        <div className="p-3.5 rounded-lg bg-emerald-500/5 border border-emerald-500/20">
          <div className="text-xs font-semibold text-emerald-400 flex items-center gap-1.5 mb-2">
            <TrendingUp className="w-4 h-4" />
            {t("Bullish Factors", "看多要點")}
          </div>
          <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
            {(lang === "zh" ? card.bull_points_zh : card.bull_points_en).map((pt, i) => (
              <li key={i} className="flex gap-2">
                <span className="text-emerald-400">•</span>
                <span>{pt}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="p-3.5 rounded-lg bg-rose-500/5 border border-rose-500/20">
          <div className="text-xs font-semibold text-rose-400 flex items-center gap-1.5 mb-2">
            <TrendingDown className="w-4 h-4" />
            {t("Risk & Bearish Factors", "風險與看空要點")}
          </div>
          <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
            {(lang === "zh" ? card.bear_points_zh : card.bear_points_en).map((pt, i) => (
              <li key={i} className="flex gap-2">
                <span className="text-rose-400">•</span>
                <span>{pt}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
