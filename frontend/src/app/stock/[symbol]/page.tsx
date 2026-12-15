"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { BellPlus, CheckCircle2 } from "lucide-react";
import { CandlestickChart } from "@/components/CandlestickChart";
import { DecisionCardPanel } from "@/components/DecisionCardPanel";
import { useApp } from "@/i18n/AppContext";
import { api } from "@/lib/api";
import type { Bar, DecisionCard } from "@/lib/types";

export default function StockDeepDivePage() {
  const params = useParams();
  const rawSymbol = decodeURIComponent(String(params.symbol || "US.NVDA"));
  const { lang, t, upClass, downClass } = useApp();

  const [mode, setMode] = useState<"trading" | "investing">("trading");
  const [interval, setInterval] = useState<"15m" | "1h" | "1d" | "1wk">("1d");
  const [card, setCard] = useState<DecisionCard | null>(null);
  const [bars, setBars] = useState<Bar[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  // Quick Paper Order state
  const [orderSide, setOrderSide] = useState<"BUY" | "SELL">("BUY");
  const [orderQty, setOrderQty] = useState("100");
  const [orderStop, setOrderStop] = useState("");
  const [orderTarget, setOrderTarget] = useState("");
  const [orderNotes, setOrderNotes] = useState("");

  // Quick Alert Rule state
  const [ruleType, setRuleType] = useState("PRICE_ABOVE");
  const [threshold, setThreshold] = useState("");

  useEffect(() => {
    api.getDecisionCard(rawSymbol, mode).then((data) => {
      setCard(data);
      setOrderQty(String(data.trade_plan.suggested_shares || data.quote.lot_size));
      setOrderStop(String(data.trade_plan.stop_loss));
      setOrderTarget(String(data.trade_plan.target_1));
      setThreshold(String(data.trade_plan.target_1));
    });
  }, [rawSymbol, mode]);

  useEffect(() => {
    api.getBars(rawSymbol, interval).then(setBars);
  }, [rawSymbol, interval]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!card) return;
    try {
      await api.placePaperOrder({
        symbol: card.symbol,
        side: orderSide,
        quantity: Number(orderQty),
        stop_loss: orderStop ? Number(orderStop) : undefined,
        take_profit: orderTarget ? Number(orderTarget) : undefined,
        notes: orderNotes,
      });
      showToast(t(`Paper ${orderSide} order filled for ${card.symbol}`, `模擬${orderSide === "BUY" ? "買入" : "賣出"}單已成交：${card.symbol}`));
    } catch (err) {
      showToast(String(err));
    }
  };

  const handleCreateAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!card) return;
    await api.createAlertRule({
      symbol: card.symbol,
      rule_type: ruleType,
      threshold: Number(threshold || 0),
      channels: ["telegram", "discord"],
    });
    showToast(t(`Alert rule created for ${card.symbol}`, `已建立預警規則：${card.symbol}`));
  };

  if (!card) {
    return <div className="py-16 text-center text-sm text-slate-400">{t("Loading ticker intelligence...", "正在載入股票分析數據...")}</div>;
  }

  const q = card.quote;
  const tech = card.technicals;
  const isUp = q.change >= 0;

  return (
    <div className="space-y-6">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-sm shadow-lg">
          <CheckCircle2 className="w-4 h-4" />
          {toast}
        </div>
      )}

      {/* Quote Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-black tracking-tight">{q.symbol}</h1>
            <span className="text-base text-slate-500 dark:text-slate-300">
              {lang === "zh" ? q.name_zh : q.name_en}
            </span>
            <span className="text-xs px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
              {q.sector}
            </span>
            {q.lot_size > 1 && (
              <span className="text-xs px-2 py-0.5 rounded bg-amber-500/15 text-amber-400">
                {t(`Board Lot: ${q.lot_size}`, `每手 ${q.lot_size} 股`)}
              </span>
            )}
          </div>
          <div className="text-xs text-slate-400 mt-1">
            {t("Source:", "數據源：")} {q.provider} · {q.is_delayed ? t("Delayed / Fallback", "延遲 / 備援") : t("Real-Time", "實時")}
          </div>
        </div>

        <div className="text-right tabular-nums">
          <div className="text-3xl font-black">
            {q.price.toFixed(2)} <span className="text-sm font-medium text-slate-400">{q.currency}</span>
          </div>
          <div className={`text-sm font-semibold ${isUp ? upClass : downClass}`}>
            {isUp ? "+" : ""}
            {q.change.toFixed(2)} ({isUp ? "+" : ""}
            {q.change_pct.toFixed(2)}%)
          </div>
        </div>
      </div>

      {/* Unified Decision Card */}
      <DecisionCardPanel
        card={card}
        mode={mode}
        onModeChange={setMode}
        onQuickPaperTrade={() => {
          setOrderSide("BUY");
          document.getElementById("paper-order-box")?.scrollIntoView({ behavior: "smooth" });
        }}
      />

      {/* Interactive Chart */}
      <CandlestickChart bars={bars} interval={interval} onIntervalChange={setInterval} />

      {/* Bottom Grid: Technicals + Quick Paper Order + Quick Alert */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121826] p-4">
          <h3 className="text-sm font-bold mb-3">{t("Technical Indicators", "技術指標快照")}</h3>
          <dl className="grid grid-cols-2 gap-3 text-xs tabular-nums">
            {[
              ["EMA 20", tech.ema20],
              ["EMA 50", tech.ema50],
              ["EMA 200", tech.ema200],
              ["RSI (14)", tech.rsi14],
              ["MACD Hist", tech.macd_hist],
              ["ATR (14)", tech.atr14],
              ["Vol Ratio", tech.volume_ratio ? `${tech.volume_ratio}x` : "-"],
              ["52W High", tech.high_52w],
            ].map(([label, val]) => (
              <div key={String(label)} className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#0B0F17]">
                <dt className="text-slate-400">{label}</dt>
                <dd className="font-bold text-slate-900 dark:text-white mt-0.5">{val ?? "-"}</dd>
              </div>
            ))}
          </dl>
        </div>

        <form
          id="paper-order-box"
          onSubmit={handlePlaceOrder}
          className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121826] p-4 space-y-3"
        >
          <h3 className="text-sm font-bold">{t("Quick Paper Order", "快速模擬下單")}</h3>
          <div className="grid grid-cols-2 gap-2">
            {(["BUY", "SELL"] as const).map((s) => (
              <button
                type="button"
                key={s}
                onClick={() => setOrderSide(s)}
                className={`py-1.5 rounded-lg text-xs font-bold ${
                  orderSide === s
                    ? s === "BUY"
                      ? "bg-emerald-600 text-white"
                      : "bg-rose-600 text-white"
                    : "bg-slate-100 dark:bg-[#0B0F17] text-slate-400"
                }`}
              >
                {s === "BUY" ? t("BUY", "買入") : t("SELL", "賣出")}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-3 gap-2 text-xs">
            <label className="space-y-1">
              <span className="text-slate-400">{t("Qty", "股數")}</span>
              <input
                type="number"
                step={q.lot_size}
                min={q.lot_size}
                value={orderQty}
                onChange={(e) => setOrderQty(e.target.value)}
                className="w-full px-2 py-1.5 rounded bg-slate-100 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-700"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">{t("Stop", "止損")}</span>
              <input
                type="number"
                step="0.01"
                value={orderStop}
                onChange={(e) => setOrderStop(e.target.value)}
                className="w-full px-2 py-1.5 rounded bg-slate-100 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-700"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">{t("Target", "目標")}</span>
              <input
                type="number"
                step="0.01"
                value={orderTarget}
                onChange={(e) => setOrderTarget(e.target.value)}
                className="w-full px-2 py-1.5 rounded bg-slate-100 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-700"
              />
            </label>
          </div>
          <input
            value={orderNotes}
            onChange={(e) => setOrderNotes(e.target.value)}
            placeholder={t("Trade thesis / journal note...", "交易邏輯 / 筆記...")}
            className="w-full px-2.5 py-1.5 text-xs rounded bg-slate-100 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-700"
          />
          <button
            type="submit"
            className="w-full py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold"
          >
            {t("Execute Paper Order", "執行模擬訂單")}
          </button>
        </form>

        <form
          onSubmit={handleCreateAlert}
          className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121826] p-4 space-y-3"
        >
          <h3 className="text-sm font-bold flex items-center gap-1.5">
            <BellPlus className="w-4 h-4 text-amber-400" />
            {t("Create Signal Alert", "新增信號預警")}
          </h3>
          <div className="space-y-2 text-xs">
            <select
              value={ruleType}
              onChange={(e) => setRuleType(e.target.value)}
              className="w-full px-2.5 py-2 rounded bg-slate-100 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-700"
            >
              <option value="PRICE_ABOVE">{t("Price Crosses Above", "價格突破上限")}</option>
              <option value="PRICE_BELOW">{t("Price Drops Below", "價格跌破下限")}</option>
              <option value="RSI_OVERSOLD">{t("RSI(14) Oversold (< threshold)", "RSI(14) 超賣")}</option>
              <option value="RSI_OVERBOUGHT">{t("RSI(14) Overbought (> threshold)", "RSI(14) 超買")}</option>
              <option value="EMA_BULL_CROSS">{t("EMA20 > EMA50 Bullish Stack", "EMA20 > EMA50 多頭排列")}</option>
              <option value="VOLUME_SURGE">{t("Volume Surge (x 20D avg)", "成交量放量異動")}</option>
            </select>
            <input
              type="number"
              step="0.01"
              value={threshold}
              onChange={(e) => setThreshold(e.target.value)}
              placeholder={t("Threshold value", "觸發數值")}
              className="w-full px-2.5 py-2 rounded bg-slate-100 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-700"
            />
          </div>
          <p className="text-[11px] text-slate-400">
            {t("Dispatches to Telegram & Discord/WeCom/WhatsApp configured in Settings.", "觸發後將推送至已設定的 Telegram / Discord / 企業微信 / WhatsApp。")}
          </p>
          <button
            type="submit"
            className="w-full py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold"
          >
            {t("Save Alert Rule", "儲存預警規則")}
          </button>
        </form>
      </div>
    </div>
  );
}
