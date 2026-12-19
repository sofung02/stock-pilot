"use client";

import { useEffect, useState } from "react";
import { BellPlus, Bot, ExternalLink, Newspaper, Send, ShieldAlert, TrendingDown, TrendingUp } from "lucide-react";
import { useApp } from "@/i18n/AppContext";
import { api } from "@/lib/api";
import type { TerminalBundle } from "@/lib/types";

interface Props {
  bundle: TerminalBundle;
  mode: "trading" | "investing";
  onOrderPlaced: () => void;
  onAlertCreated: () => void;
  onNotify: (msg: string) => void;
}

interface ChatMsg {
  role: "user" | "assistant";
  text: string;
  meta?: string;
}

export function RightAnalystPanel({ bundle, mode, onOrderPlaced, onAlertCreated, onNotify }: Props) {
  const { lang, t } = useApp();
  const [tab, setTab] = useState<"ai" | "news" | "trade">("ai");

  // AI Chat state
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState(false);

  // Quick Order state
  const [side, setSide] = useState<"BUY" | "SELL">("BUY");
  const [qty, setQty] = useState("100");
  const [stopLoss, setStopLoss] = useState("");
  const [takeProfit, setTakeProfit] = useState("");
  const [notes, setNotes] = useState("");

  // Quick Alert state
  const [ruleType, setRuleType] = useState("PRICE_ABOVE");
  const [threshold, setThreshold] = useState("");

  const card = bundle.decision;
  const plan = card.trade_plan;
  const q = bundle.quote;

  useEffect(() => {
    setMessages([]);
    setQty(String(plan.suggested_shares || q.lot_size));
    setStopLoss(String(plan.stop_loss));
    setTakeProfit(String(plan.target_1));
    setThreshold(String(plan.target_1));
  }, [bundle.symbol, plan.suggested_shares, plan.stop_loss, plan.target_1, q.lot_size]);

  const sendQuestion = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || asking) return;
    setMessages((prev) => [...prev, { role: "user", text: trimmed }]);
    setQuestion("");
    setAsking(true);
    try {
      const res = await api.askAI({
        symbol: bundle.symbol,
        question: trimmed,
        lang,
        mode,
      });
      setMessages((prev) => [...prev, { role: "assistant", text: res.reply, meta: `${res.provider} · ${res.model}` }]);
    } catch (err) {
      setMessages((prev) => [...prev, { role: "assistant", text: String(err) }]);
    } finally {
      setAsking(false);
    }
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.placePaperOrder({
        symbol: bundle.symbol,
        side,
        quantity: Number(qty),
        stop_loss: stopLoss ? Number(stopLoss) : undefined,
        take_profit: takeProfit ? Number(takeProfit) : undefined,
        notes,
      });
      onNotify(t(`Paper ${side} filled: ${bundle.symbol} x ${qty}`, `模擬${side === "BUY" ? "買入" : "賣出"}已成交：${bundle.symbol} x ${qty}`));
      setNotes("");
      onOrderPlaced();
    } catch (err) {
      onNotify(String(err));
    }
  };

  const handleCreateAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.createAlertRule({
      symbol: bundle.symbol,
      rule_type: ruleType,
      threshold: Number(threshold || 0),
      channels: ["telegram", "discord"],
    });
    onNotify(t(`Alert saved for ${bundle.symbol}`, `已建立預警：${bundle.symbol}`));
    onAlertCreated();
  };

  const quickPrompts =
    lang === "zh"
      ? ["現在追高風險大嗎？", "最佳入場與止損位？", "財報與催化劑風險？"]
      : ["Is it extended right now?", "Best entry & stop-loss?", "Key catalyst & risks?"];

  return (
    <aside className="flex flex-col h-full bg-white dark:bg-[#0B101B] border-l border-slate-200 dark:border-[#1C2536]">
      {/* Tab Bar */}
      <div className="grid grid-cols-3 border-b border-slate-200 dark:border-[#1C2536] text-[11px] font-bold">
        {[
          { id: "ai", label: t("AI Analyst", "AI 分析師"), icon: Bot },
          { id: "news", label: t("News", "即時新聞"), icon: Newspaper },
          { id: "trade", label: t("Trade & Alert", "下單與預警"), icon: ShieldAlert },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setTab(id as "ai" | "news" | "trade")}
            className={`py-2.5 flex items-center justify-center gap-1 border-b-2 transition ${
              tab === id
                ? "border-indigo-500 text-indigo-400 bg-indigo-500/5"
                : "border-transparent text-slate-400 hover:text-slate-200"
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: Persistent AI Analyst */}
      {tab === "ai" && (
        <div className="flex-1 flex flex-col min-h-0">
          <div className="flex-1 overflow-y-auto p-3 space-y-3">
            {/* Compact Conviction Score + Summary */}
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#0F1623] border border-slate-200 dark:border-[#1C2536] space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  {t("Conviction Score", "綜合評分")} ({mode === "trading" ? t("Trade", "短線") : t("Invest", "長線")})
                </span>
                <span className="text-sm font-black tabular-nums text-indigo-400">
                  {Math.round(card.total_score)}/100 · {card.bias.replace("_", " ")}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1.5 text-[10px] tabular-nums">
                <div className="px-2 py-1 rounded bg-slate-200/70 dark:bg-[#080C14]">
                  <span className="text-slate-400">{t("Tech", "技術")}</span>{" "}
                  <strong className="text-sky-400">{card.tech_score}</strong>
                </div>
                <div className="px-2 py-1 rounded bg-slate-200/70 dark:bg-[#080C14]">
                  <span className="text-slate-400">{t("Fund", "基本")}</span>{" "}
                  <strong className="text-indigo-400">{card.fund_score}</strong>
                </div>
                <div className="px-2 py-1 rounded bg-slate-200/70 dark:bg-[#080C14]">
                  <span className="text-slate-400">{t("Sent", "情緒")}</span>{" "}
                  <strong className="text-violet-400">{card.sentiment_score}</strong>
                </div>
              </div>
              <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                {lang === "zh" ? card.summary_zh : card.summary_en}
              </p>
            </div>

            {/* Bull / Bear Bullets */}
            <div className="space-y-2 text-[11px]">
              <div className="p-2.5 rounded-lg bg-emerald-500/5 border border-emerald-500/20 space-y-1">
                <div className="font-bold text-emerald-400 flex items-center gap-1">
                  <TrendingUp className="w-3.5 h-3.5" /> {t("Bullish Case", "看多理據")}
                </div>
                {(lang === "zh" ? card.bull_points_zh : card.bull_points_en).slice(0, 3).map((pt, i) => (
                  <div key={i} className="text-slate-600 dark:text-slate-300 flex gap-1.5">
                    <span className="text-emerald-400">•</span>
                    <span>{pt}</span>
                  </div>
                ))}
              </div>
              <div className="p-2.5 rounded-lg bg-rose-500/5 border border-rose-500/20 space-y-1">
                <div className="font-bold text-rose-400 flex items-center gap-1">
                  <TrendingDown className="w-3.5 h-3.5" /> {t("Risk / Bearish Case", "風險與看空")}
                </div>
                {(lang === "zh" ? card.bear_points_zh : card.bear_points_en).slice(0, 3).map((pt, i) => (
                  <div key={i} className="text-slate-600 dark:text-slate-300 flex gap-1.5">
                    <span className="text-rose-400">•</span>
                    <span>{pt}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Interactive Chat History */}
            {messages.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-[#1C2536]">
                {messages.map((m, idx) => (
                  <div
                    key={idx}
                    className={`p-2.5 rounded-lg text-[11px] leading-relaxed whitespace-pre-wrap ${
                      m.role === "user"
                        ? "bg-indigo-600 text-white ml-6"
                        : "bg-slate-100 dark:bg-[#0F1623] text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-[#1C2536] mr-2"
                    }`}
                  >
                    {m.text}
                    {m.meta && <div className="mt-1 text-[9px] text-slate-400">{m.meta}</div>}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Quick Prompt Chips + Chat Input */}
          <div className="p-2.5 border-t border-slate-200 dark:border-[#1C2536] space-y-2 bg-slate-50 dark:bg-[#080C14]">
            <div className="flex flex-wrap gap-1">
              {quickPrompts.map((qp) => (
                <button
                  key={qp}
                  onClick={() => sendQuestion(qp)}
                  disabled={asking}
                  className="text-[10px] px-2 py-0.5 rounded-full bg-slate-200 dark:bg-[#121928] text-slate-700 dark:text-slate-300 hover:bg-indigo-600 hover:text-white transition"
                >
                  {qp}
                </button>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendQuestion(question);
              }}
              className="flex gap-1.5"
            >
              <input
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder={t(`Ask AI about ${bundle.symbol}...`, `向 AI 提問關於 ${bundle.symbol}...`)}
                className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-md bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1C2536] focus:outline-none focus:border-indigo-500"
              />
              <button
                type="submit"
                disabled={asking}
                className="px-2.5 py-1.5 rounded-md bg-indigo-600 hover:bg-indigo-500 text-white disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        </div>
      )}

      {/* TAB 2: Live News & Catalysts */}
      {tab === "news" && (
        <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
          {bundle.news.map((item, idx) => {
            const sentBadge =
              item.sentiment === "bullish"
                ? "bg-emerald-500/15 text-emerald-400"
                : item.sentiment === "bearish"
                ? "bg-rose-500/15 text-rose-400"
                : "bg-slate-700/40 text-slate-300";
            return (
              <div
                key={idx}
                className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#0F1623] border border-slate-200 dark:border-[#1C2536] space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2 text-[10px]">
                  <div className="flex items-center gap-1.5">
                    <span className={`px-1.5 py-0.5 rounded font-bold uppercase ${sentBadge}`}>{item.sentiment}</span>
                    {item.impact === "high" && (
                      <span className="px-1.5 py-0.5 rounded font-bold uppercase bg-amber-500/15 text-amber-400">
                        HIGH IMPACT
                      </span>
                    )}
                  </div>
                  <span className="text-slate-400">{new Date(item.published_at).toLocaleDateString()}</span>
                </div>
                <div className="text-xs font-medium leading-snug text-slate-800 dark:text-slate-100">
                  {item.url ? (
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noreferrer"
                      className="hover:text-indigo-400 inline-flex items-start gap-1"
                    >
                      <span>{item.title}</span>
                      <ExternalLink className="w-3 h-3 flex-shrink-0 mt-0.5 opacity-60" />
                    </a>
                  ) : (
                    item.title
                  )}
                </div>
                <div className="text-[10px] text-slate-400">{item.publisher}</div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 3: Trade Plan, Quick Paper Order & Alert */}
      {tab === "trade" && (
        <div className="flex-1 overflow-y-auto p-3 space-y-4">
          {/* ATR Position Sizer Summary */}
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#0F1623] border border-slate-200 dark:border-[#1C2536] space-y-2 text-xs tabular-nums">
            <div className="font-bold text-slate-700 dark:text-slate-200 flex items-center justify-between">
              <span>{t("ATR Trade Plan", "ATR 風控計劃")}</span>
              <span className="text-[10px] text-amber-400">{plan.account_risk_pct}% {t("Risk", "風險")}</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <div className="text-[10px] text-slate-400">{t("Entry", "入場")}</div>
                <div className="font-bold">{plan.entry_price}</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400">{t("Stop", "止損")}</div>
                <div className="font-bold text-rose-400">{plan.stop_loss}</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400">T1 / T2</div>
                <div className="font-bold text-emerald-400">
                  {plan.target_1} / {plan.target_2}
                </div>
              </div>
            </div>
            <div className="pt-1.5 border-t border-slate-200 dark:border-[#1C2536] text-[11px] text-slate-400 flex justify-between">
              <span>
                {t("Size:", "建議：")} <strong className="text-white">{plan.suggested_shares}</strong>
                {plan.lot_size > 1 ? ` (${plan.suggested_lots} ${t("lots", "手")})` : ""}
              </span>
              <span>
                {plan.capital_currency} {plan.estimated_capital.toLocaleString()}
              </span>
            </div>
          </div>

          {/* Paper Order Form */}
          <form onSubmit={handlePlaceOrder} className="space-y-2.5 text-xs">
            <div className="font-bold text-slate-700 dark:text-slate-200">{t("Paper Order Ticket", "模擬下單")}</div>
            <div className="grid grid-cols-2 gap-1.5">
              {(["BUY", "SELL"] as const).map((s) => (
                <button
                  type="button"
                  key={s}
                  onClick={() => setSide(s)}
                  className={`py-1.5 rounded font-bold ${
                    side === s
                      ? s === "BUY"
                        ? "bg-emerald-600 text-white"
                        : "bg-rose-600 text-white"
                      : "bg-slate-200 dark:bg-[#080C14] text-slate-400"
                  }`}
                >
                  {s === "BUY" ? t("BUY", "買入") : t("SELL", "賣出")}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              <label className="space-y-1">
                <span className="text-[10px] text-slate-400">{t("Qty", "股數")}</span>
                <input
                  type="number"
                  step={q.lot_size}
                  min={q.lot_size}
                  value={qty}
                  onChange={(e) => setQty(e.target.value)}
                  className="w-full px-2 py-1 rounded bg-slate-100 dark:bg-[#080C14] border border-slate-200 dark:border-[#1C2536]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[10px] text-slate-400">{t("Stop", "止損")}</span>
                <input
                  type="number"
                  step="0.01"
                  value={stopLoss}
                  onChange={(e) => setStopLoss(e.target.value)}
                  className="w-full px-2 py-1 rounded bg-slate-100 dark:bg-[#080C14] border border-slate-200 dark:border-[#1C2536]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[10px] text-slate-400">{t("Target", "目標")}</span>
                <input
                  type="number"
                  step="0.01"
                  value={takeProfit}
                  onChange={(e) => setTakeProfit(e.target.value)}
                  className="w-full px-2 py-1 rounded bg-slate-100 dark:bg-[#080C14] border border-slate-200 dark:border-[#1C2536]"
                />
              </label>
            </div>
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t("Thesis / journal note...", "交易筆記...")}
              className="w-full px-2 py-1.5 rounded bg-slate-100 dark:bg-[#080C14] border border-slate-200 dark:border-[#1C2536]"
            />
            <button
              type="submit"
              className="w-full py-2 rounded bg-indigo-600 hover:bg-indigo-500 text-white font-bold"
            >
              {t("Submit Paper Order", "提交模擬訂單")}
            </button>
          </form>

          {/* Quick Alert Creator */}
          <form onSubmit={handleCreateAlert} className="pt-3 border-t border-slate-200 dark:border-[#1C2536] space-y-2 text-xs">
            <div className="font-bold flex items-center gap-1.5 text-amber-400">
              <BellPlus className="w-3.5 h-3.5" /> {t("Quick Alert Rule", "快速建立預警")}
            </div>
            <select
              value={ruleType}
              onChange={(e) => setRuleType(e.target.value)}
              className="w-full px-2 py-1.5 rounded bg-slate-100 dark:bg-[#080C14] border border-slate-200 dark:border-[#1C2536]"
            >
              <option value="PRICE_ABOVE">{t("Price Above", "價格突破")}</option>
              <option value="PRICE_BELOW">{t("Price Below", "價格跌破")}</option>
              <option value="RSI_OVERSOLD">{t("RSI(14) Oversold", "RSI 超賣")}</option>
              <option value="RSI_OVERBOUGHT">{t("RSI(14) Overbought", "RSI 超買")}</option>
              <option value="EMA_BULL_CROSS">{t("EMA20 > EMA50 Cross", "多頭均線")}</option>
              <option value="VOLUME_SURGE">{t("Volume Surge", "成交量異動")}</option>
            </select>
            <div className="flex gap-1.5">
              <input
                type="number"
                step="0.01"
                value={threshold}
                onChange={(e) => setThreshold(e.target.value)}
                className="flex-1 px-2 py-1.5 rounded bg-slate-100 dark:bg-[#080C14] border border-slate-200 dark:border-[#1C2536]"
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold"
              >
                {t("Add", "建立")}
              </button>
            </div>
          </form>
        </div>
      )}
    </aside>
  );
}
