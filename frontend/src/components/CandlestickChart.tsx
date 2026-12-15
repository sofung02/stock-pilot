"use client";

import { useEffect, useRef } from "react";
import { createChart, ColorType, type UTCTimestamp } from "lightweight-charts";
import { useApp } from "@/i18n/AppContext";
import type { Bar } from "@/lib/types";

interface Props {
  bars: Bar[];
  interval: "15m" | "1h" | "1d" | "1wk";
  onIntervalChange: (iv: "15m" | "1h" | "1d" | "1wk") => void;
}

function calcEma(bars: Bar[], period: number) {
  if (bars.length < period) return [];
  const k = 2 / (period + 1);
  let ema = bars[0].close;
  return bars.map((b) => {
    ema = b.close * k + ema * (1 - k);
    return { time: b.time as UTCTimestamp, value: Number(ema.toFixed(3)) };
  });
}

export function CandlestickChart({ bars, interval, onIntervalChange }: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const { theme, upHex, downHex, t } = useApp();

  useEffect(() => {
    if (!containerRef.current || bars.length === 0) return;

    const isDark = theme === "dark";
    const chart = createChart(containerRef.current, {
      width: containerRef.current.clientWidth,
      height: 380,
      layout: {
        background: { type: ColorType.Solid, color: isDark ? "#121826" : "#ffffff" },
        textColor: isDark ? "#94a3b8" : "#334155",
      },
      grid: {
        vertLines: { color: isDark ? "#1e293b" : "#f1f5f9" },
        horzLines: { color: isDark ? "#1e293b" : "#f1f5f9" },
      },
      timeScale: {
        borderColor: isDark ? "#1e293b" : "#cbd5e1",
        timeVisible: interval === "15m" || interval === "1h",
      },
      rightPriceScale: {
        borderColor: isDark ? "#1e293b" : "#cbd5e1",
      },
    });

    const candleSeries = chart.addCandlestickSeries({
      upColor: upHex,
      downColor: downHex,
      borderVisible: false,
      wickUpColor: upHex,
      wickDownColor: downHex,
    });

    candleSeries.setData(
      bars.map((b) => ({
        time: b.time as UTCTimestamp,
        open: b.open,
        high: b.high,
        low: b.low,
        close: b.close,
      }))
    );

    const ema20Series = chart.addLineSeries({ color: "#38bdf8", lineWidth: 1, title: "EMA 20" });
    ema20Series.setData(calcEma(bars, 20));

    const ema50Series = chart.addLineSeries({ color: "#f59e0b", lineWidth: 1, title: "EMA 50" });
    ema50Series.setData(calcEma(bars, 50));

    const volumeSeries = chart.addHistogramSeries({
      priceFormat: { type: "volume" },
      priceScaleId: "",
    });
    volumeSeries.priceScale().applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
    volumeSeries.setData(
      bars.map((b) => ({
        time: b.time as UTCTimestamp,
        value: b.volume,
        color: b.close >= b.open ? `${upHex}55` : `${downHex}55`,
      }))
    );

    chart.timeScale().fitContent();

    const handleResize = () => {
      if (containerRef.current) {
        chart.applyOptions({ width: containerRef.current.clientWidth });
      }
    };
    window.addEventListener("resize", handleResize);
    return () => {
      window.removeEventListener("resize", handleResize);
      chart.remove();
    };
  }, [bars, theme, upHex, downHex, interval]);

  const intervals: Array<"15m" | "1h" | "1d" | "1wk"> = ["15m", "1h", "1d", "1wk"];

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121826] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-3 text-xs">
          <span className="font-semibold text-slate-700 dark:text-slate-200">
            {t("Price & Volume", "價格與成交量")}
          </span>
          <span className="inline-flex items-center gap-1 text-sky-400">● EMA 20</span>
          <span className="inline-flex items-center gap-1 text-amber-400">● EMA 50</span>
        </div>
        <div className="flex items-center gap-1 bg-slate-100 dark:bg-[#0B0F17] p-1 rounded-lg">
          {intervals.map((iv) => (
            <button
              key={iv}
              onClick={() => onIntervalChange(iv)}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition ${
                interval === iv
                  ? "bg-indigo-600 text-white"
                  : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              {iv.toUpperCase()}
            </button>
          ))}
        </div>
      </div>
      <div ref={containerRef} className="w-full h-[380px]" />
    </div>
  );
}
