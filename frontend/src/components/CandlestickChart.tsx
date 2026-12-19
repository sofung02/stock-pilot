"use client";

import { useEffect, useRef, useState } from "react";
import { createChart, ColorType, LineStyle, type UTCTimestamp } from "lightweight-charts";
import { useApp } from "@/i18n/AppContext";
import type { Bar, ChartMarker, PriceLevel, TradePlan } from "@/lib/types";

interface Props {
  bars: Bar[];
  markers?: ChartMarker[];
  levels?: PriceLevel[];
  tradePlan?: TradePlan;
  interval: "15m" | "1h" | "1d" | "1wk";
  onIntervalChange: (iv: "15m" | "1h" | "1d" | "1wk") => void;
  height?: number;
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

export function CandlestickChart({
  bars,
  markers = [],
  levels = [],
  tradePlan,
  interval,
  onIntervalChange,
  height = 410,
}: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const { theme, upHex, downHex, t } = useApp();

  const [showSignals, setShowSignals] = useState(true);
  const [showSR, setShowSR] = useState(true);
  const [showPlan, setShowPlan] = useState(true);
  const [showEma, setShowEma] = useState(true);

  useEffect(() => {
    if (!containerRef.current || bars.length === 0) return;

    const isDark = theme === "dark";
    const chart = createChart(containerRef.current, {
      width: containerRef.current.clientWidth,
      height,
      layout: {
        background: { type: ColorType.Solid, color: isDark ? "#0D131F" : "#ffffff" },
        textColor: isDark ? "#94a3b8" : "#334155",
        fontSize: 11,
      },
      grid: {
        vertLines: { color: isDark ? "#161F30" : "#f1f5f9" },
        horzLines: { color: isDark ? "#161F30" : "#f1f5f9" },
      },
      crosshair: {
        vertLine: { color: "#475569", labelBackgroundColor: "#1e293b" },
        horzLine: { color: "#475569", labelBackgroundColor: "#1e293b" },
      },
      timeScale: {
        borderColor: isDark ? "#1C2536" : "#cbd5e1",
        timeVisible: interval === "15m" || interval === "1h",
      },
      rightPriceScale: {
        borderColor: isDark ? "#1C2536" : "#cbd5e1",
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

    // 1. Buy / Sell Signal Arrow Markers
    if (showSignals && markers.length > 0) {
      candleSeries.setMarkers(
        markers.map((m) => ({
          time: m.time as UTCTimestamp,
          position: m.position,
          color: m.color,
          shape: m.shape,
          text: m.text,
        }))
      );
    }

    // 2. Support / Resistance Horizontal Zones
    if (showSR && levels.length > 0) {
      for (const lv of levels) {
        candleSeries.createPriceLine({
          price: lv.price,
          color: lv.kind === "resistance" ? "#f9731688" : "#38bdf888",
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: true,
          title: lv.label,
        });
      }
    }

    // 3. ATR Trade Plan Lines (Entry / Stop-Loss / Target 1 / Target 2)
    if (showPlan && tradePlan) {
      candleSeries.createPriceLine({
        price: tradePlan.stop_loss,
        color: "#f43f5e",
        lineWidth: 1,
        lineStyle: LineStyle.Dotted,
        axisLabelVisible: true,
        title: t("STOP", "止損"),
      });
      candleSeries.createPriceLine({
        price: tradePlan.target_1,
        color: "#10b981",
        lineWidth: 1,
        lineStyle: LineStyle.Dotted,
        axisLabelVisible: true,
        title: "T1 (2R)",
      });
      candleSeries.createPriceLine({
        price: tradePlan.target_2,
        color: "#22c55e",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: "T2 (3R)",
      });
    }

    // 4. EMA 20 & EMA 50
    if (showEma) {
      const ema20Series = chart.addLineSeries({ color: "#38bdf8", lineWidth: 1, priceLineVisible: false });
      ema20Series.setData(calcEma(bars, 20));
      const ema50Series = chart.addLineSeries({ color: "#f59e0b", lineWidth: 1, priceLineVisible: false });
      ema50Series.setData(calcEma(bars, 50));
    }

    // 5. Volume Histogram
    const volumeSeries = chart.addHistogramSeries({
      priceFormat: { type: "volume" },
      priceScaleId: "",
    });
    volumeSeries.priceScale().applyOptions({ scaleMargins: { top: 0.84, bottom: 0 } });
    volumeSeries.setData(
      bars.map((b) => ({
        time: b.time as UTCTimestamp,
        value: b.volume,
        color: b.close >= b.open ? `${upHex}45` : `${downHex}45`,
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
  }, [bars, markers, levels, tradePlan, theme, upHex, downHex, interval, height, showSignals, showSR, showPlan, showEma, t]);

  const intervals: Array<"15m" | "1h" | "1d" | "1wk"> = ["15m", "1h", "1d", "1wk"];

  const toggleBtn = (active: boolean, label: string, onClick: () => void, dotColor: string) => (
    <button
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-medium border transition ${
        active
          ? "bg-slate-800/90 text-white border-slate-600"
          : "bg-transparent text-slate-500 border-slate-800 hover:text-slate-300"
      }`}
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: active ? dotColor : "#475569" }} />
      {label}
    </button>
  );

  return (
    <div className="bg-white dark:bg-[#0D131F] border-b border-slate-200 dark:border-[#1C2536]">
      <div className="px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-[#1C2536]">
        <div className="flex items-center gap-1 bg-slate-100 dark:bg-[#080C14] p-0.5 rounded-md">
          {intervals.map((iv) => (
            <button
              key={iv}
              onClick={() => onIntervalChange(iv)}
              className={`px-2 py-0.5 text-[11px] font-semibold rounded transition ${
                interval === iv
                  ? "bg-indigo-600 text-white"
                  : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              {iv.toUpperCase()}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {toggleBtn(showSignals, t("Buy/Sell Signals", "買賣信號"), () => setShowSignals((v) => !v), "#10b981")}
          {toggleBtn(showSR, t("S/R Zones", "支撐/阻力"), () => setShowSR((v) => !v), "#f97316")}
          {toggleBtn(showPlan, t("Stop & Targets", "止損/目標線"), () => setShowPlan((v) => !v), "#f43f5e")}
          {toggleBtn(showEma, "EMA 20/50", () => setShowEma((v) => !v), "#38bdf8")}
        </div>
      </div>
      <div ref={containerRef} className="w-full" style={{ height }} />
    </div>
  );
}
