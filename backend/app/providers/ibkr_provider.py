import asyncio
import time
from datetime import datetime, timezone

from app.core.config import Settings
from app.core.symbols import to_ibkr_contract_spec
from app.providers.base import BarData, ProviderStatus, QuoteData


class IBKRProvider:
    """Adapter for Interactive Brokers TWS / IB Gateway via ib_async.

    Requires `ib_async` installed and TWS/IB Gateway listening on IBKR_HOST:IBKR_PORT.
    Degrades cleanly to offline status when disabled or unreachable.
    """

    name = "ibkr"

    def __init__(self, settings: Settings) -> None:
        self.enabled = settings.ibkr_enabled
        self.host = settings.ibkr_host
        self.port = settings.ibkr_port
        self.client_id = settings.ibkr_client_id
        self._sdk_available = False
        try:
            import ib_async  # type: ignore  # noqa: F401
            self._sdk_available = True
        except ImportError:
            self._sdk_available = False

    async def health_check(self) -> ProviderStatus:
        if not self.enabled:
            return ProviderStatus(
                name=self.name,
                enabled=False,
                connected=False,
                latency_ms=None,
                mode="offline",
                detail="Disabled (set IBKR_ENABLED=true to connect to TWS/Gateway)",
            )
        if not self._sdk_available:
            return ProviderStatus(
                name=self.name,
                enabled=True,
                connected=False,
                latency_ms=None,
                mode="offline",
                detail="ib_async package not installed",
            )
        start = time.perf_counter()
        try:
            _, writer = await asyncio.wait_for(asyncio.open_connection(self.host, self.port), timeout=1.5)
            writer.close()
            await writer.wait_closed()
            latency = round((time.perf_counter() - start) * 1000, 1)
            return ProviderStatus(
                name=self.name,
                enabled=True,
                connected=True,
                latency_ms=latency,
                mode="realtime",
                detail=f"Connected to IBKR at {self.host}:{self.port}",
            )
        except Exception as exc:
            return ProviderStatus(
                name=self.name,
                enabled=True,
                connected=False,
                latency_ms=None,
                mode="offline",
                detail=f"IBKR unreachable at {self.host}:{self.port} ({exc})",
            )

    async def get_quote(self, symbol: str) -> QuoteData | None:
        if not (self.enabled and self._sdk_available):
            return None
        try:
            from ib_async import IB, Stock  # type: ignore

            spec = to_ibkr_contract_spec(symbol)
            ib = IB()
            await ib.connectAsync(self.host, self.port, clientId=self.client_id, timeout=2.0)
            try:
                contract = Stock(spec["symbol"], spec["exchange"], spec["currency"])
                await ib.qualifyContractsAsync(contract)
                ticker = ib.reqMktData(contract, "", True, False)
                await asyncio.sleep(0.5)
                last = float(ticker.marketPrice() or ticker.close or 0.0)
                if last <= 0:
                    return None
                prev = float(ticker.close or last)
                return QuoteData(
                    symbol=symbol,
                    price=last,
                    prev_close=prev,
                    high=float(ticker.high or last),
                    low=float(ticker.low or last),
                    volume=int(ticker.volume or 0),
                    provider=self.name,
                    is_delayed=False,
                    updated_at=datetime.now(timezone.utc),
                )
            finally:
                ib.disconnect()
        except Exception:
            return None

    async def get_bars(self, symbol: str, interval: str = "1d", period: str = "6mo") -> list[BarData]:
        if not (self.enabled and self._sdk_available):
            return []
        try:
            from ib_async import IB, Stock  # type: ignore

            bar_map = {"15m": "15 mins", "1h": "1 hour", "1d": "1 day", "1wk": "1 week"}
            dur_map = {"15m": "5 D", "1h": "1 M", "1d": "1 Y", "1wk": "2 Y"}
            spec = to_ibkr_contract_spec(symbol)
            ib = IB()
            await ib.connectAsync(self.host, self.port, clientId=self.client_id + 1, timeout=2.0)
            try:
                contract = Stock(spec["symbol"], spec["exchange"], spec["currency"])
                await ib.qualifyContractsAsync(contract)
                raw_bars = await ib.reqHistoricalDataAsync(
                    contract,
                    endDateTime="",
                    durationStr=dur_map.get(interval, "1 Y"),
                    barSizeSetting=bar_map.get(interval, "1 day"),
                    whatToShow="TRADES",
                    useRTH=True,
                )
                bars: list[BarData] = []
                for b in raw_bars:
                    ts = int(b.date.timestamp()) if hasattr(b.date, "timestamp") else int(
                        datetime.fromisoformat(str(b.date)).replace(tzinfo=timezone.utc).timestamp()
                    )
                    bars.append(
                        BarData(
                            time=ts,
                            open=float(b.open),
                            high=float(b.high),
                            low=float(b.low),
                            close=float(b.close),
                            volume=int(b.volume),
                        )
                    )
                return bars
            finally:
                ib.disconnect()
        except Exception:
            return []
