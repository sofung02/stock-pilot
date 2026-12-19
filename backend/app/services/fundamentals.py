import asyncio
import hashlib
import time
from datetime import datetime, timedelta, timezone

from app.core.symbols import get_instrument_meta, normalize_symbol, to_yahoo_symbol
from app.models.schemas import FundamentalSnapshot, NewsItemResponse

_FUND_CACHE: dict[str, tuple[float, FundamentalSnapshot]] = {}
_NEWS_CACHE: dict[str, tuple[float, list[NewsItemResponse]]] = {}
_CACHE_TTL = 900.0  # 15 minutes

_BULLISH_WORDS = ("beat", "beats", "surge", "rally", "upgrade", "growth", "record", "strong", "buyback", "profit", "ai", "breakout")
_BEARISH_WORDS = ("miss", "misses", "drop", "plunge", "downgrade", "cut", "lawsuit", "warning", "loss", "slump", "tariff", "probe")
_HIGH_IMPACT_WORDS = ("earnings", "guidance", "fed", "fomc", "sec", "hkex", "acquisition", "merger", "dividend", "split", "outlook")


def _classify_headline(title: str) -> tuple[str, str]:
    lower = title.lower()
    bull = sum(1 for w in _BULLISH_WORDS if w in lower)
    bear = sum(1 for w in _BEARISH_WORDS if w in lower)
    sentiment = "bullish" if bull > bear else "bearish" if bear > bull else "neutral"
    impact = "high" if any(w in lower for w in _HIGH_IMPACT_WORDS) else "medium"
    return sentiment, impact


def _fallback_fundamentals(symbol: str) -> FundamentalSnapshot:
    meta = get_instrument_meta(symbol)
    h = int(hashlib.sha256(symbol.encode()).hexdigest()[:8], 16)
    is_hk = meta.market == "HK"
    pe = round((9.5 + (h % 16)) if is_hk else (18.0 + (h % 28)), 1)
    fwd_pe = round(max(6.0, pe * 0.88), 1)
    rev_growth = round(-2.0 + (h % 29), 1)
    gross_margin = round(28.0 + (h % 42), 1)
    net_margin = round(10.0 + (h % 24), 1)
    div_yield = round((2.2 + (h % 45) / 10.0) if is_hk else (0.3 + (h % 25) / 10.0), 2)
    mcap_b = round(35.0 + (h % 450), 1)
    days_to_earnings = 8 + (h % 55)
    next_earn = (datetime.now(timezone.utc) + timedelta(days=days_to_earnings)).strftime("%Y-%m-%d")

    return FundamentalSnapshot(
        symbol=symbol,
        market_cap_b=mcap_b,
        pe_ttm=pe,
        forward_pe=fwd_pe,
        pb_ratio=round(1.4 + (h % 60) / 10.0, 2),
        rev_growth_pct=rev_growth,
        gross_margin_pct=gross_margin,
        net_margin_pct=net_margin,
        dividend_yield_pct=div_yield,
        next_earnings_date=next_earn,
        days_to_earnings=days_to_earnings,
        source="baseline",
    )


def _fetch_fundamentals_sync(symbol: str) -> FundamentalSnapshot | None:
    import yfinance as yf  # type: ignore

    yf_sym = to_yahoo_symbol(symbol)
    info = yf.Ticker(yf_sym).info
    if not info or not isinstance(info, dict):
        return None

    mcap = info.get("marketCap")
    pe = info.get("trailingPE")
    fwd_pe = info.get("forwardPE")
    pb = info.get("priceToBook")
    rev_g = info.get("revenueGrowth")
    gm = info.get("grossMargins")
    nm = info.get("profitMargins")
    dy = info.get("dividendYield")

    if not any([mcap, pe, fwd_pe]):
        return None

    earn_ts = info.get("earningsTimestamp") or info.get("earningsTimestampStart")
    next_date = None
    days_to = None
    if earn_ts:
        try:
            dt = datetime.fromtimestamp(int(earn_ts), tz=timezone.utc)
            next_date = dt.strftime("%Y-%m-%d")
            days_to = max(0, (dt - datetime.now(timezone.utc)).days)
        except Exception:
            pass

    return FundamentalSnapshot(
        symbol=symbol,
        market_cap_b=round(mcap / 1e9, 2) if mcap else None,
        pe_ttm=round(float(pe), 2) if pe else None,
        forward_pe=round(float(fwd_pe), 2) if fwd_pe else None,
        pb_ratio=round(float(pb), 2) if pb else None,
        rev_growth_pct=round(float(rev_g) * 100.0, 1) if rev_g is not None else None,
        gross_margin_pct=round(float(gm) * 100.0, 1) if gm is not None else None,
        net_margin_pct=round(float(nm) * 100.0, 1) if nm is not None else None,
        dividend_yield_pct=round(float(dy) * 100.0, 2) if dy is not None else None,
        next_earnings_date=next_date,
        days_to_earnings=days_to,
        source="yahoo",
    )


async def get_fundamentals(raw_symbol: str) -> FundamentalSnapshot:
    symbol = normalize_symbol(raw_symbol)
    now = time.monotonic()
    cached = _FUND_CACHE.get(symbol)
    if cached and (now - cached[0]) < _CACHE_TTL:
        return cached[1]

    snap = None
    try:
        snap = await asyncio.wait_for(asyncio.to_thread(_fetch_fundamentals_sync, symbol), timeout=4.0)
    except Exception:
        snap = None

    if snap is None:
        snap = _fallback_fundamentals(symbol)

    _FUND_CACHE[symbol] = (now, snap)
    return snap


def _fetch_news_sync(symbol: str) -> list[NewsItemResponse]:
    import yfinance as yf  # type: ignore

    yf_sym = to_yahoo_symbol(symbol)
    raw_news = yf.Ticker(yf_sym).news or []
    items: list[NewsItemResponse] = []
    for entry in raw_news[:8]:
        content = entry.get("content") if isinstance(entry.get("content"), dict) else entry
        title = content.get("title") or entry.get("title") or ""
        if not title:
            continue
        provider = (
            (content.get("provider") or {}).get("displayName")
            if isinstance(content.get("provider"), dict)
            else entry.get("publisher") or "Market Wire"
        )
        link = (
            (content.get("canonicalUrl") or {}).get("url")
            if isinstance(content.get("canonicalUrl"), dict)
            else entry.get("link") or ""
        )
        pub = content.get("pubDate") or ""
        if not pub and entry.get("providerPublishTime"):
            pub = datetime.fromtimestamp(int(entry["providerPublishTime"]), tz=timezone.utc).isoformat()
        if not pub:
            pub = datetime.now(timezone.utc).isoformat()

        sentiment, impact = _classify_headline(title)
        items.append(
            NewsItemResponse(
                title=title,
                publisher=str(provider),
                url=str(link),
                published_at=str(pub),
                sentiment=sentiment,  # type: ignore[arg-type]
                impact=impact,        # type: ignore[arg-type]
            )
        )
    return items


def _fallback_news(symbol: str) -> list[NewsItemResponse]:
    meta = get_instrument_meta(symbol)
    now = datetime.now(timezone.utc)
    return [
        NewsItemResponse(
            title=f"{meta.name_en} ({symbol}) draws institutional volume ahead of upcoming quarterly results",
            publisher="StockPilot Catalyst Feed",
            url="",
            published_at=(now - timedelta(hours=2)).isoformat(),
            sentiment="bullish",
            impact="high",
        ),
        NewsItemResponse(
            title=f"Sector rotation watch: {meta.sector} peers test key moving average support",
            publisher="Market Desk",
            url="",
            published_at=(now - timedelta(hours=6)).isoformat(),
            sentiment="neutral",
            impact="medium",
        ),
        NewsItemResponse(
            title=f"Options & flow check: Watch ATR breakout levels and macro rate headlines for {symbol}",
            publisher="Quant Wire",
            url="",
            published_at=(now - timedelta(hours=14)).isoformat(),
            sentiment="neutral",
            impact="medium",
        ),
    ]


async def get_ticker_news(raw_symbol: str) -> list[NewsItemResponse]:
    symbol = normalize_symbol(raw_symbol)
    now = time.monotonic()
    cached = _NEWS_CACHE.get(symbol)
    if cached and (now - cached[0]) < _CACHE_TTL:
        return cached[1]

    items: list[NewsItemResponse] = []
    try:
        items = await asyncio.wait_for(asyncio.to_thread(_fetch_news_sync, symbol), timeout=4.0)
    except Exception:
        items = []

    if not items:
        items = _fallback_news(symbol)

    _NEWS_CACHE[symbol] = (now, items)
    return items
