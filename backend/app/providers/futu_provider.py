import asyncio
import time
from datetime import datetime, timezone

from app.core.config import Settings
from app.core.symbols import to_futu_symbol
from app.providers.base import BarData, ProviderStatus, QuoteData


class FutuOpenDProvider:
    """Adapter for Futu / Moomoo OpenD TCP gateway (default host:11111).

    Requires `futu-api` installed and OpenD running locally or on host.docker.internal.
    Degrades cleanly to offline status when disabled or unreachable.
    """

    name = "futu"

    def __init__(self, settings: Settings) -> None:
        self.enabled = settings.futu_enabled
        self.host = settings.futu_host
        self.port = settings.futu_port
        self._sdk_available = False
        try:
            import futu  # type: ignore  # noqa: F401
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
                detail="Disabled (set FUTU_ENABLED=true to connect to OpenD)",
            )
        if not self._sdk_available:
            return ProviderStatus(
                name=self.name,
                enabled=True,
                connected=False,
                latency_ms=None,
                mode="offline",
                detail="futu-api package not installed",
            )
        start = time.perf_counter()
        try:
            reader, writer = await asyncio.wait_for(asyncio.open_connection(self.host, self.port), timeout=1.5)
            writer.close()
            await writer.wait_closed()
            latency = round((time.perf_counter() - start) * 1000, 1)
            return ProviderStatus(
                name=self.name,
                enabled=True,
                connected=True,
                latency_ms=latency,
                mode="realtime",
                detail=f"Connected to OpenD at {self.host}:{self.port}",
            )
        except Exception as exc:
            return ProviderStatus(
                name=self.name,
                enabled=True,
                connected=False,
                latency_ms=None,
                mode="offline",
                detail=f"OpenD unreachable at {self.host}:{self.port} ({exc})",
            )

    def _fetch_quote_sync(self, symbol: str) -> QuoteData | None:
        if not (self.enabled and self._sdk_available):
            return None
        from futu import OpenQuoteContext, RET_OK  # type: ignore

        futu_sym = to_futu_symbol(symbol)
        ctx = OpenQuoteContext(host=self.host, port=self.port)
        try:
            ret, df = ctx.get_market_snapshot([futu_sym])
            if ret != RET_OK or df.empty:
                return None
            row = df.iloc[0]
            return QuoteData(
                symbol=symbol,
                price=float(row["last_price"]),
                prev_close=float(row["prev_close_price"]),
                high=float(row["high_price"]),
                low=float(row["low_price"]),
                volume=int(row["volume"]),
                provider=self.name,
                is_delayed=False,
                updated_at=datetime.now(timezone.utc),
            )
        finally:
            ctx.close()

    async def get_quote(self, symbol: str) -> QuoteData | None:
        if not (self.enabled and self._sdk_available):
            return None
        try:
            return await asyncio.to_thread(self._fetch_quote_sync, symbol)
        except Exception:
            return None

    def _fetch_bars_sync(self, symbol: str, interval: str, period: str) -> list[BarData]:
        if not (self.enabled and self._sdk_available):
            return []
        from futu import KLType, OpenQuoteContext, RET_OK  # type: ignore

        kl_map = {
            "15m": KLType.K_15M,
            "1h": KLType.K_60M,
            "1d": KLType.K_DAY,
            "1wk": KLType.K_WEEK,
        }
        futu_sym = to_futu_symbol(symbol)
        ctx = OpenQuoteContext(host=self.host, port=self.port)
        try:
            ret, df, _ = ctx.request_history_kline(futu_sym, ktype=kl_map.get(interval, KLType.K_DAY), max_count=240)
            if ret != RET_OK or df.empty:
                return []
            bars: list[BarData] = []
            for _, row in df.iterrows():
                ts = int(datetime.fromisoformat(str(row["time_key"])).replace(tzinfo=timezone.utc).timestamp())
                bars.append(
                    BarData(
                        time=ts,
                        open=float(row["open"]),
                        high=float(row["high"]),
                        low=float(row["low"]),
                        close=float(row["close"]),
                        volume=int(row["volume"]),
                    )
                )
            return bars
        finally:
            ctx.close()

    async def get_bars(self, symbol: str, interval: str = "1d", period: str = "6mo") -> list[BarData]:
        if not (self.enabled and self._sdk_available):
            return []
        try:
            return await asyncio.to_thread(self._fetch_bars_sync, symbol, interval, period)
        except Exception:
            return []
