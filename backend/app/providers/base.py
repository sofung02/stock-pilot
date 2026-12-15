from dataclasses import dataclass
from datetime import datetime
from typing import Protocol


@dataclass
class QuoteData:
    symbol: str
    price: float
    prev_close: float
    high: float
    low: float
    volume: int
    provider: str
    is_delayed: bool
    updated_at: datetime


@dataclass
class BarData:
    time: int  # Unix timestamp seconds
    open: float
    high: float
    low: float
    close: float
    volume: int


@dataclass
class ProviderStatus:
    name: str
    enabled: bool
    connected: bool
    latency_ms: float | None
    mode: str  # realtime | delayed | synthetic | offline
    detail: str


class MarketDataProvider(Protocol):
    name: str

    async def health_check(self) -> ProviderStatus: ...

    async def get_quote(self, symbol: str) -> QuoteData | None: ...

    async def get_bars(self, symbol: str, interval: str = "1d", period: str = "6mo") -> list[BarData]: ...
