"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { useApp } from "@/i18n/AppContext";
import { Sparkline } from "@/components/Sparkline";
import type { WatchlistRow } from "@/lib/types";

interface Props {
  rows: WatchlistRow[];
  activeSymbol: string;
  onSelect: (symbol: string) => void;
  onAdd: (symbol: string) => Promise<void>;
  onRemove: (symbol: string) => Promise<void>;
}

export function WatchlistRail({ rows, activeSymbol, onSelect, onAdd, onRemove }: Props) {
  const { lang, t, upClass, downClass, upHex, downHex } = useApp();
  const [filter, setFilter] = useState<"ALL" | "US" | "HK">("ALL");
  const [input, setInput] = useState("");

  const filtered = rows.filter((r) => filter === "ALL" || r.quote.market === filter);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;
    await onAdd(input.trim());
    setInput("");
  };

  return (
    <aside className="flex flex-col h-full bg-white dark:bg-[#0B101B] border-r border-slate-200 dark:border-[#1C2536]">
      <div className="p-2.5 border-b border-slate-200 dark:border-[#1C2536] space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {t("Watchlist", "自選股")} ({filtered.length})
          </span>
          <div className="inline-flex rounded bg-slate-100 dark:bg-[#080C14] p-0.5 text-[10px] font-semibold">
            {(["ALL", "US", "HK"] as const).map((m) => (
              <button
                key={m}
                onClick={() => setFilter(m)}
                className={`px-2 py-0.5 rounded ${
                  filter === m ? "bg-indigo-600 text-white" : "text-slate-400 hover:text-white"
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex gap-1">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={t("Add NVDA / 00700...", "加入 NVDA / 00700...")}
            className="flex-1 min-w-0 px-2 py-1 text-xs rounded bg-slate-100 dark:bg-[#080C14] border border-slate-200 dark:border-[#1C2536] focus:outline-none focus:border-indigo-500"
          />
          <button
            type="submit"
            className="px-2 py-1 rounded bg-indigo-600 hover:bg-indigo-500 text-white"
            title={t("Add to watchlist", "加入自選")}
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </form>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-slate-200/70 dark:divide-[#151D2B]">
        {filtered.map((row) => {
          const isSelected = row.symbol === activeSymbol;
          const isUp = row.quote.change >= 0;
          const scoreColor =
            row.trading_score >= 68
              ? "bg-emerald-500/20 text-emerald-400"
              : row.trading_score <= 42
              ? "bg-rose-500/20 text-rose-400"
              : "bg-amber-500/20 text-amber-400";

          return (
            <div
              key={row.symbol}
              onClick={() => onSelect(row.symbol)}
              className={`group px-2.5 py-2 cursor-pointer transition flex items-center justify-between gap-2 ${
                isSelected
                  ? "bg-indigo-600/15 border-l-2 border-l-indigo-500"
                  : "hover:bg-slate-100 dark:hover:bg-[#121928] border-l-2 border-l-transparent"
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold text-slate-900 dark:text-white truncate">{row.symbol}</span>
                  <span className={`text-[9px] font-bold px-1 rounded ${scoreColor}`}>
                    {Math.round(row.trading_score)}
                  </span>
                </div>
                <div className="text-[10px] text-slate-400 truncate">
                  {lang === "zh" ? row.quote.name_zh : row.quote.name_en}
                </div>
              </div>

              <Sparkline values={row.sparkline} color={isUp ? upHex : downHex} width={44} height={18} />

              <div className="text-right tabular-nums flex-shrink-0">
                <div className="text-xs font-bold text-slate-900 dark:text-white">{row.quote.price.toFixed(2)}</div>
                <div className={`text-[10px] font-semibold ${isUp ? upClass : downClass}`}>
                  {isUp ? "+" : ""}
                  {row.quote.change_pct.toFixed(2)}%
                </div>
              </div>

              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onRemove(row.symbol);
                }}
                className="opacity-0 group-hover:opacity-100 text-slate-500 hover:text-rose-400 p-0.5 transition"
                title={t("Remove", "移除")}
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          );
        })}
      </div>
    </aside>
  );
}
