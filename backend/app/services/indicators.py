import numpy as np
import pandas as pd

from app.models.schemas import BarResponse, TechnicalSummary


def compute_technicals(bars: list[BarResponse]) -> TechnicalSummary:
    """Compute core technical indicators (EMA 20/50/200, RSI 14, MACD, ATR 14, Volume Ratio)."""
    if len(bars) < 20:
        return TechnicalSummary()

    df = pd.DataFrame(
        {
            "open": [b.open for b in bars],
            "high": [b.high for b in bars],
            "low": [b.low for b in bars],
            "close": [b.close for b in bars],
            "volume": [b.volume for b in bars],
        }
    )

    close = df["close"]
    ema20 = close.ewm(span=20, adjust=False).mean()
    ema50 = close.ewm(span=50, adjust=False).mean()
    ema200 = close.ewm(span=200, adjust=False).mean() if len(df) >= 60 else ema50

    # RSI 14 (Wilder-style EMA smoothing)
    delta = close.diff()
    gain = delta.clip(lower=0.0)
    loss = -delta.clip(upper=0.0)
    avg_gain = gain.ewm(alpha=1 / 14, min_periods=14, adjust=False).mean()
    avg_loss = loss.ewm(alpha=1 / 14, min_periods=14, adjust=False).mean()
    rs = avg_gain / avg_loss.replace(0, np.nan)
    rsi14_series = 100.0 - (100.0 / (1.0 + rs))
    rsi14_series = rsi14_series.fillna(50.0)

    # MACD (12, 26, 9)
    ema12 = close.ewm(span=12, adjust=False).mean()
    ema26 = close.ewm(span=26, adjust=False).mean()
    macd_line = ema12 - ema26
    macd_signal = macd_line.ewm(span=9, adjust=False).mean()
    macd_hist = macd_line - macd_signal

    # ATR 14
    prev_close = close.shift(1)
    tr = pd.concat(
        [
            df["high"] - df["low"],
            (df["high"] - prev_close).abs(),
            (df["low"] - prev_close).abs(),
        ],
        axis=1,
    ).max(axis=1)
    atr14 = tr.ewm(alpha=1 / 14, min_periods=14, adjust=False).mean()

    # Volume ratio (last bar vs 20-bar average)
    vol_ma20 = df["volume"].rolling(20).mean().iloc[-1]
    vol_ratio = float(df["volume"].iloc[-1] / vol_ma20) if vol_ma20 and vol_ma20 > 0 else 1.0

    last_close = float(close.iloc[-1])
    e20 = float(ema20.iloc[-1])
    e50 = float(ema50.iloc[-1])
    e200 = float(ema200.iloc[-1])

    if last_close > e20 > e50:
        trend = "bullish"
    elif last_close < e20 < e50:
        trend = "bearish"
    else:
        trend = "neutral"

    return TechnicalSummary(
        ema20=round(e20, 3),
        ema50=round(e50, 3),
        ema200=round(e200, 3),
        rsi14=round(float(rsi14_series.iloc[-1]), 2),
        macd=round(float(macd_line.iloc[-1]), 3),
        macd_signal=round(float(macd_signal.iloc[-1]), 3),
        macd_hist=round(float(macd_hist.iloc[-1]), 3),
        atr14=round(float(atr14.iloc[-1]), 3) if not np.isnan(atr14.iloc[-1]) else round(last_close * 0.02, 3),
        volume_ratio=round(vol_ratio, 2),
        high_52w=round(float(df["high"].max()), 3),
        low_52w=round(float(df["low"].min()), 3),
        trend_label=trend,
    )
