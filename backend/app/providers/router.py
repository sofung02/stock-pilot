import time
from datetime import datetime, timezone

from app.core.config import Settings
from app.core.symbols import get_instrument_meta, normalize_symbol
from app.models.schemas import BarResponse, ProviderHealth, QuoteResponse
from app.providers.base import BarData, MarketDataProvider, QuoteData
from app.providers.futu_provider import FutuOpenDProvider
from app.providers.ibkr_provider import IBKRProvider
from app.providers.yahoo_provider import YahooFinanceProvider


class MarketDataRouter:
    """Routes quote & bar requests across Futu, IBKR, and Yahoo based on per-market priority."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.providers: dict[str, MarketDataProvider] = {
            "futu": FutuOpenDProvider(settings),
            "ibkr": IBKRProvider(settings),
            "yahoo": YahooFinanceProvider(settings),
        }
        self.hk_priority: list[str] = settings.hk_priority_list
        self.us_priority: list[str] = settings.us_priority_list

        # Simple in-memory TTL cache (seconds) to avoid hammering broker / Yahoo APIs
        self._quote_cache: dict[str, tuple[float, QuoteData]] = {}
        self._bars_cache: dict[tuple[str, str], tuple[float, list[BarData]]] = {}
        self._quote_ttl = 15.0
        self._bars_ttl = 120.0

    def update_priorities(self, hk_priority: list[str] | None, us_priority: list[str] | None) -> None:
        if hk_priority:
            self.hk_priority = [p.lower() for p in hk_priority if p.lower() in self.providers]
        if us_priority:
            self.us_priority = [p.lower() for p in us_priority if p.lower() in self.providers]

    def _priority_for(self, symbol: str) -> list[str]:
        market = symbol.split(".", 1)[0]
        return self.hk_priority if market == "HK" else self.us_priority

    async def get_health(self) -> list[ProviderHealth]:
        results: list[ProviderHealth] = []
        for name in ("futu", "ibkr", "yahoo"):
            status = await self.providers[name].health_check()
            results.append(
                ProviderHealth(
                    name=status.name,
                    enabled=status.enabled,
                    connected=status.connected,
                    latency_ms=status.latency_ms,
                    mode=status.mode,  # type: ignore[arg-type]
                    detail=status.detail,
                )
            )
        return results

    async def get_quote(self, raw_symbol: str, bypass_cache: bool = False) -> QuoteResponse:
        symbol = normalize_symbol(raw_symbol)
        meta = get_instrument_meta(symbol)
        now = time.monotonic()

        cached = self._quote_cache.get(symbol)
        if not bypass_cache and cached and (now - cached[0]) < self._quote_ttl:
            data = cached[1]
        else:
            data = None
            for provider_name in self._priority_for(symbol):
                provider = self.providers.get(provider_name)
                if provider is None:
                    continue
                quote = await provider.get_quote(symbol)
                if quote is not None:
                    data = quote
                    break
            if data is None:
                data = QuoteData(
                    symbol=symbol,
                    price=100.0,
                    prev_close=100.0,
                    high=100.0,
                    low=100.0,
                    volume=0,
                    provider="none",
                    is_delayed=True,
                    updated_at=datetime.now(timezone.utc),
                )
            self._quote_cache[symbol] = (now, data)

        change = round(data.price - data.prev_close, 3)
        change_pct = round((change / data.prev_close) * 100.0, 2) if data.prev_close else 0.0
        return QuoteResponse(
            symbol=symbol,
            market=meta.market,
            name_en=meta.name_en,
            name_zh=meta.name_zh,
            sector=meta.sector,
            currency=meta.currency,
            lot_size=meta.lot_size,
            price=data.price,
            prev_close=data.prev_close,
            change=change,
            change_pct=change_pct,
            volume=data.volume,
            high=data.high,
            low=data.low,
            provider=data.provider,
            is_delayed=data.is_delayed,
            updated_at=data.updated_at,
        )

    async def get_bars(self, raw_symbol: str, interval: str = "1d") -> list[BarResponse]:
        symbol = normalize_symbol(raw_symbol)
        cache_key = (symbol, interval)
        now = time.monotonic()

        cached = self._bars_cache.get(cache_key)
        if cached and (now - cached[0]) < self._bars_ttl:
            bars = cached[1]
        else:
            bars = []
            for provider_name in self._priority_for(symbol):
                provider = self.providers.get(provider_name)
                if provider is None:
                    continue
                fetched = await provider.get_bars(symbol, interval=interval)
                if fetched:
                    bars = fetched
                    break
            self._bars_cache[cache_key] = (now, bars)

        return [
            BarResponse(
                time=b.time,
                open=b.open,
                high=b.high,
                low=b.low,
                close=b.close,
                volume=b.volume,
            )
            for b in bars
        ]
