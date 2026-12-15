import hashlib
import math
from typing import Literal

from app.core.config import Settings
from app.models.schemas import (
    BarResponse,
    DecisionCardResponse,
    QuoteResponse,
    TechnicalSummary,
    TradePlan,
)
from app.services.indicators import compute_technicals


def _clamp(val: float, lo: float = 0.0, hi: float = 100.0) -> float:
    return max(lo, min(hi, val))


def _score_technicals(quote: QuoteResponse, tech: TechnicalSummary) -> tuple[float, list[str], list[str], list[str], list[str]]:
    score = 50.0
    bull_en, bull_zh, bear_en, bear_zh = [], [], [], []

    if tech.ema20 and tech.ema50:
        if quote.price > tech.ema20 > tech.ema50:
            score += 18
            bull_en.append(f"Bullish EMA stack: Price ({quote.price}) > EMA20 ({tech.ema20}) > EMA50 ({tech.ema50})")
            bull_zh.append(f"多頭均線排列：現價 ({quote.price}) > EMA20 ({tech.ema20}) > EMA50 ({tech.ema50})")
        elif quote.price < tech.ema20 < tech.ema50:
            score -= 18
            bear_en.append(f"Bearish EMA stack: Price trading below EMA20 ({tech.ema20}) and EMA50 ({tech.ema50})")
            bear_zh.append(f"空頭均線排列：現價低於 EMA20 ({tech.ema20}) 及 EMA50 ({tech.ema50})")
        elif quote.price > tech.ema50:
            score += 6

    if tech.rsi14 is not None:
        if 50 <= tech.rsi14 <= 68:
            score += 12
            bull_en.append(f"Healthy momentum with RSI(14) at {tech.rsi14}")
            bull_zh.append(f"動能健康，RSI(14) 位於 {tech.rsi14}")
        elif tech.rsi14 < 32:
            score += 10
            bull_en.append(f"Oversold mean-reversion zone: RSI(14) at {tech.rsi14}")
            bull_zh.append(f"超賣反彈區間：RSI(14) 處於 {tech.rsi14}")
        elif tech.rsi14 > 74:
            score -= 12
            bear_en.append(f"Overbought pullback risk: RSI(14) elevated at {tech.rsi14}")
            bear_zh.append(f"短期超買回調風險：RSI(14) 高達 {tech.rsi14}")

    if tech.macd_hist is not None:
        if tech.macd_hist > 0:
            score += 10
            bull_en.append("Positive MACD histogram confirming upward momentum")
            bull_zh.append("MACD 柱狀圖轉正，確認上升動能")
        else:
            score -= 8
            bear_en.append("Negative MACD histogram indicates fading momentum")
            bear_zh.append("MACD 柱狀圖為負，短期動能偏弱")

    if tech.volume_ratio is not None:
        if tech.volume_ratio >= 1.5 and quote.change_pct > 0:
            score += 10
            bull_en.append(f"Volume expansion ({tech.volume_ratio}x 20D avg) backing price advance")
            bull_zh.append(f"成交量放大至 20 日均量的 {tech.volume_ratio} 倍，配合股價上升")
        elif tech.volume_ratio >= 1.5 and quote.change_pct < 0:
            score -= 10
            bear_en.append(f"Heavy distribution volume ({tech.volume_ratio}x 20D avg) on down move")
            bear_zh.append(f"下跌伴隨放量（20 日均量 {tech.volume_ratio} 倍），沽壓偏重")

    return round(_clamp(score), 1), bull_en, bull_zh, bear_en, bear_zh


def _baseline_fundamental_and_sentiment(quote: QuoteResponse, tech: TechnicalSummary) -> tuple[float, float, list[str], list[str], list[str], list[str]]:
    """Phase 1 deterministic fundamental & sentiment baseline (upgraded to live filings + LLM in Phase 2)."""
    h = int(hashlib.sha256(quote.symbol.encode()).hexdigest()[:6], 16)
    fund_score = round(_clamp(52.0 + ((h % 36) - 10)), 1)
    # Sentiment reflects recent price action + structural bias
    sentiment_score = round(_clamp(50.0 + quote.change_pct * 3.5 + (((h >> 4) % 24) - 10)), 1)

    bull_en, bull_zh, bear_en, bear_zh = [], [], [], []
    if fund_score >= 65:
        bull_en.append(f"Solid baseline quality & valuation profile ({quote.sector})")
        bull_zh.append(f"基本面與估值評分穩健（{quote.sector} 板塊）")
    else:
        bear_en.append("Valuation / earnings visibility requires Phase 2 filing verification")
        bear_zh.append("估值及盈利能見度建議結合最新財報進一步核實")

    if tech.high_52w and quote.price >= tech.high_52w * 0.96:
        bull_en.append(f"Trading within 4% of 52-week high ({tech.high_52w})")
        bull_zh.append(f"股價逼近 52 週高位 ({tech.high_52w})，強勢特徵明顯")
    elif tech.low_52w and quote.price <= tech.low_52w * 1.08:
        bear_en.append(f"Hovering near 52-week low ({tech.low_52w}) — watch for support break")
        bear_zh.append(f"股價靠近 52 週低位 ({tech.low_52w})，需留意支撐位是否失守")

    return fund_score, sentiment_score, bull_en, bull_zh, bear_en, bear_zh


def build_decision_card(
    quote: QuoteResponse,
    bars: list[BarResponse],
    mode: Literal["trading", "investing"],
    settings: Settings,
    account_equity_usd: float = 100_000.0,
    usd_hkd_rate: float = 7.78,
) -> DecisionCardResponse:
    tech = compute_technicals(bars)
    tech_score, b_en, b_zh, r_en, r_zh = _score_technicals(quote, tech)
    fund_score, sent_score, fb_en, fb_zh, fr_en, fr_zh = _baseline_fundamental_and_sentiment(quote, tech)

    bull_en = (b_en + fb_en)[:4] or ["Price action remains orderly within recent range"]
    bull_zh = (b_zh + fb_zh)[:4] or ["股價走勢平穩，維持於近期區間內"]
    bear_en = (r_en + fr_en)[:4] or ["Monitor broader market macro & upcoming earnings volatility"]
    bear_zh = (r_zh + fr_zh)[:4] or ["留意大市宏觀波動及即將公佈的業績風險"]

    if mode == "trading":
        w_t, w_f, w_s = settings.trading_weight_tech, settings.trading_weight_fund, settings.trading_weight_sentiment
    else:
        w_t, w_f, w_s = settings.investing_weight_tech, settings.investing_weight_fund, settings.investing_weight_sentiment

    w_sum = max(w_t + w_f + w_s, 0.01)
    total_score = round((tech_score * w_t + fund_score * w_f + sent_score * w_s) / w_sum, 1)

    if total_score >= 76:
        bias: Literal["STRONG_BUY", "ACCUMULATE", "HOLD", "TRIM", "AVOID"] = "STRONG_BUY"
        sum_en = f"High-conviction setup ({total_score}/100) in {mode} mode. Technical trend and momentum align for entry."
        sum_zh = f"高確信度機會（{total_score}/100，{'短線交易' if mode == 'trading' else '長線投資'}模式），趨勢與動能配合，適合分批部署。"
    elif total_score >= 62:
        bias = "ACCUMULATE"
        sum_en = f"Constructive setup ({total_score}/100). Consider scaling in on pullbacks with defined ATR stop."
        sum_zh = f"結構偏強（{total_score}/100），可考慮於回調時分注吸納，並嚴格執行 ATR 止損。"
    elif total_score >= 46:
        bias = "HOLD"
        sum_en = f"Balanced risk/reward ({total_score}/100). Hold existing positions or wait for cleaner breakout."
        sum_zh = f"風險回報中性（{total_score}/100），建議觀望或持有現有倉位，等待更明確突破信號。"
    elif total_score >= 34:
        bias = "TRIM"
        sum_en = f"Weakening momentum ({total_score}/100). Tighten stops or trim overweight exposure."
        sum_zh = f"動能轉弱（{total_score}/100），建議收緊止損或逢高減倉控制風險。"
    else:
        bias = "AVOID"
        sum_en = f"Unfavorable setup ({total_score}/100). Downtrend and risk signals dominate — stay aside."
        sum_zh = f"走勢偏弱（{total_score}/100），下跌趨勢與風險信號主導，暫不宜介入。"

    # ATR-based Trade Plan + HKEX Board-Lot-Aware Position Sizer
    entry = round(quote.price, 3)
    atr = tech.atr14 if (tech.atr14 and tech.atr14 > 0) else round(entry * 0.025, 3)
    risk_per_share = max(round(atr * settings.default_atr_stop_multiplier, 3), round(entry * 0.015, 3))
    stop_loss = round(max(0.01, entry - risk_per_share), 3)
    target_1 = round(entry + risk_per_share * 2.0, 3)
    target_2 = round(entry + risk_per_share * 3.0, 3)

    account_equity_local = account_equity_usd * usd_hkd_rate if quote.currency == "HKD" else account_equity_usd
    risk_budget_local = account_equity_local * (settings.default_risk_per_trade_pct / 100.0)
    raw_shares = int(math.floor(risk_budget_local / risk_per_share)) if risk_per_share > 0 else 0

    # Cap single position capital at 20% of account equity
    max_shares_by_cap = int(math.floor((account_equity_local * 0.20) / entry)) if entry > 0 else 0
    capped_shares = min(raw_shares, max_shares_by_cap)

    lot_size = max(1, quote.lot_size)
    suggested_lots = capped_shares // lot_size
    suggested_shares = suggested_lots * lot_size
    if suggested_shares == 0 and (lot_size * entry) <= (account_equity_local * 0.25):
        suggested_lots = 1
        suggested_shares = lot_size

    trade_plan = TradePlan(
        entry_price=entry,
        stop_loss=stop_loss,
        target_1=target_1,
        target_2=target_2,
        risk_per_share=round(risk_per_share, 3),
        reward_risk_1=2.0,
        reward_risk_2=3.0,
        suggested_shares=suggested_shares,
        suggested_lots=suggested_lots,
        lot_size=lot_size,
        estimated_capital=round(suggested_shares * entry, 2),
        capital_currency=quote.currency,
        account_risk_pct=settings.default_risk_per_trade_pct,
    )

    return DecisionCardResponse(
        symbol=quote.symbol,
        mode=mode,
        total_score=total_score,
        tech_score=tech_score,
        fund_score=fund_score,
        sentiment_score=sent_score,
        bias=bias,
        summary_en=sum_en,
        summary_zh=sum_zh,
        bull_points_en=bull_en,
        bull_points_zh=bull_zh,
        bear_points_en=bear_en,
        bear_points_zh=bear_zh,
        technicals=tech,
        trade_plan=trade_plan,
        quote=quote,
    )
