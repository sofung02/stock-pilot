from app.core.config import Settings
from app.core.symbols import INSTRUMENT_CATALOG
from app.models.schemas import ScannerRowResponse
from app.providers.router import MarketDataRouter
from app.services.decision import build_decision_card


async def run_market_scanner(
    router: MarketDataRouter,
    settings: Settings,
    market: str = "ALL",
    setup_filter: str = "ALL",
) -> list[ScannerRowResponse]:
    """Scan curated US & HKEX universe for actionable trading setups."""
    rows: list[ScannerRowResponse] = []
    for sym, meta in INSTRUMENT_CATALOG.items():
        if market != "ALL" and meta.market != market:
            continue
        quote = await router.get_quote(sym)
        bars = await router.get_bars(sym, interval="1d")
        card = build_decision_card(quote, bars, "trading", settings)
        tech = card.technicals

        tags: list[str] = []
        if tech.high_52w and quote.price >= tech.high_52w * 0.96:
            tags.append("BREAKOUT")
        if tech.rsi14 is not None and tech.rsi14 <= 35:
            tags.append("OVERSOLD")
        if tech.trend_label == "bullish" and (tech.macd_hist or 0) > 0:
            tags.append("MOMENTUM")
        if tech.volume_ratio and tech.volume_ratio >= 1.4:
            tags.append("VOL_SURGE")
        if not tags:
            tags.append("WATCH")

        if setup_filter != "ALL" and setup_filter not in tags:
            continue

        sparkline = [round(b.close, 2) for b in bars[-20:]] if bars else [quote.price]
        rows.append(
            ScannerRowResponse(
                symbol=sym,
                market=meta.market,
                name_en=meta.name_en,
                name_zh=meta.name_zh,
                sector=meta.sector,
                currency=meta.currency,
                price=quote.price,
                change_pct=quote.change_pct,
                trading_score=card.total_score,
                bias=card.bias,
                rsi14=tech.rsi14,
                volume_ratio=tech.volume_ratio,
                entry_price=card.trade_plan.entry_price,
                stop_loss=card.trade_plan.stop_loss,
                target_1=card.trade_plan.target_1,
                setup_tags=tags,
                sparkline=sparkline,
            )
        )

    rows.sort(key=lambda r: r.trading_score, reverse=True)
    return rows
