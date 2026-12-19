from dataclasses import dataclass
import numpy as np
import pandas as pd

from app.models.schemas import BarResponse
from app.services.indicators import compute_technicals


@dataclass
class ChartMarker:
    time: int
    position: str  # belowBar | aboveBar
    color: str
    shape: str     # arrowUp | arrowDown
    text: str


@dataclass
class PriceLevel:
    price: float
    kind: str      # support | resistance
    label: str


@dataclass
class MtfSignalRow:
    interval: str
    label: str
    signal: str    # STRONG_BUY | BUY | NEUTRAL | SELL | STRONG_SELL
    rsi14: float | None
    trend: str     # bullish | neutral | bearish
    macd_positive: bool


def compute_chart_overlays(bars: list[BarResponse]) -> tuple[list[ChartMarker], list[PriceLevel]]:
    """Compute historical Buy/Sell signal markers and key Support/Resistance levels for chart overlay."""
    if len(bars) < 30:
        return [], []

    df = pd.DataFrame(
        {
            "time": [b.time for b in bars],
            "open": [b.open for b in bars],
            "high": [b.high for b in bars],
            "low": [b.low for b in bars],
            "close": [b.close for b in bars],
            "volume": [b.volume for b in bars],
        }
    )

    close = df["close"]
    ema12 = close.ewm(span=12, adjust=False).mean()
    ema26 = close.ewm(span=26, adjust=False).mean()

    delta = close.diff()
    gain = delta.clip(lower=0.0)
    loss = -delta.clip(upper=0.0)
    avg_gain = gain.ewm(alpha=1 / 14, min_periods=14, adjust=False).mean()
    avg_loss = loss.ewm(alpha=1 / 14, min_periods=14, adjust=False).mean()
    rs = avg_gain / avg_loss.replace(0, np.nan)
    rsi = (100.0 - (100.0 / (1.0 + rs))).fillna(50.0)

    markers: list[ChartMarker] = []
    last_marker_idx = -10

    for i in range(26, len(df)):
        if i - last_marker_idx < 6:
            continue
        prev_diff = float(ema12.iloc[i - 1] - ema26.iloc[i - 1])
        curr_diff = float(ema12.iloc[i] - ema26.iloc[i])
        curr_rsi = float(rsi.iloc[i])
        prev_rsi = float(rsi.iloc[i - 1])

        if prev_diff <= 0 < curr_diff:
            markers.append(
                ChartMarker(
                    time=int(df["time"].iloc[i]),
                    position="belowBar",
                    color="#10b981",
                    shape="arrowUp",
                    text="BUY",
                )
            )
            last_marker_idx = i
        elif prev_diff >= 0 > curr_diff:
            markers.append(
                ChartMarker(
                    time=int(df["time"].iloc[i]),
                    position="aboveBar",
                    color="#f43f5e",
                    shape="arrowDown",
                    text="SELL",
                )
            )
            last_marker_idx = i
        elif prev_rsi < 30 <= curr_rsi:
            markers.append(
                ChartMarker(
                    time=int(df["time"].iloc[i]),
                    position="belowBar",
                    color="#38bdf8",
                    shape="arrowUp",
                    text="RSI↑",
                )
            )
            last_marker_idx = i
        elif prev_rsi > 72 >= curr_rsi:
            markers.append(
                ChartMarker(
                    time=int(df["time"].iloc[i]),
                    position="aboveBar",
                    color="#f59e0b",
                    shape="arrowDown",
                    text="RSI↓",
                )
            )
            last_marker_idx = i

    # Keep the most recent 12 markers so the chart stays crisp
    markers = markers[-12:]

    # Support & Resistance from recent 60-bar pivot structure
    recent = df.tail(60)
    last_price = float(close.iloc[-1])
    highs = recent["high"]
    lows = recent["low"]

    r1 = round(float(highs.quantile(0.92)), 2)
    r2 = round(float(highs.max()), 2)
    s1 = round(float(lows.quantile(0.12)), 2)
    s2 = round(float(lows.min()), 2)

    levels: list[PriceLevel] = []
    if r2 > last_price * 1.005:
        levels.append(PriceLevel(price=r2, kind="resistance", label="R2"))
    if r1 > last_price * 1.003 and abs(r1 - r2) / max(r2, 1) > 0.015:
        levels.append(PriceLevel(price=r1, kind="resistance", label="R1"))
    if s1 < last_price * 0.997:
        levels.append(PriceLevel(price=s1, kind="support", label="S1"))
    if s2 < last_price * 0.995 and abs(s1 - s2) / max(s1, 1) > 0.015:
        levels.append(PriceLevel(price=s2, kind="support", label="S2"))

    return markers, levels


def evaluate_timeframe_signal(interval: str, label: str, bars: list[BarResponse]) -> MtfSignalRow:
    tech = compute_technicals(bars)
    if not bars or tech.ema20 is None or tech.ema50 is None:
        return MtfSignalRow(interval=interval, label=label, signal="NEUTRAL", rsi14=None, trend="neutral", macd_positive=False)

    last_close = bars[-1].close
    points = 0
    if last_close > tech.ema20 > tech.ema50:
        points += 2
    elif last_close < tech.ema20 < tech.ema50:
        points -= 2
    elif last_close > tech.ema50:
        points += 1
    else:
        points -= 1

    macd_pos = bool(tech.macd_hist is not None and tech.macd_hist > 0)
    points += 1 if macd_pos else -1

    if tech.rsi14 is not None:
        if 52 <= tech.rsi14 <= 68:
            points += 1
        elif tech.rsi14 < 32:
            points += 1
        elif tech.rsi14 > 74:
            points -= 1
        elif tech.rsi14 < 45:
            points -= 1

    if points >= 3:
        sig = "STRONG_BUY"
    elif points >= 1:
        sig = "BUY"
    elif points <= -3:
        sig = "STRONG_SELL"
    elif points <= -1:
        sig = "SELL"
    else:
        sig = "NEUTRAL"

    return MtfSignalRow(
        interval=interval,
        label=label,
        signal=sig,
        rsi14=tech.rsi14,
        trend=tech.trend_label,
        macd_positive=macd_pos,
    )
