from dataclasses import dataclass


@dataclass(frozen=True)
class InstrumentMeta:
    symbol: str          # Canonical: US.AAPL, HK.00700
    market: str          # US | HK
    name_en: str
    name_zh: str
    sector: str
    currency: str        # USD | HKD
    lot_size: int        # 1 for US, board lot (e.g. 100, 200, 400, 500) for HKEX
    is_etf: bool = False


# Curated starter catalog for US & HKEX stocks/ETFs with accurate HKEX board lot sizes
INSTRUMENT_CATALOG: dict[str, InstrumentMeta] = {
    # --- US Equities & ETFs ---
    "US.AAPL": InstrumentMeta("US.AAPL", "US", "Apple Inc.", "蘋果公司", "Technology", "USD", 1),
    "US.NVDA": InstrumentMeta("US.NVDA", "US", "NVIDIA Corp.", "輝達", "Semiconductors", "USD", 1),
    "US.MSFT": InstrumentMeta("US.MSFT", "US", "Microsoft Corp.", "微軟", "Technology", "USD", 1),
    "US.GOOGL": InstrumentMeta("US.GOOGL", "US", "Alphabet Inc.", "Alphabet", "Technology", "USD", 1),
    "US.AMZN": InstrumentMeta("US.AMZN", "US", "Amazon.com Inc.", "亞馬遜", "Consumer Discretionary", "USD", 1),
    "US.META": InstrumentMeta("US.META", "US", "Meta Platforms", "Meta", "Technology", "USD", 1),
    "US.TSLA": InstrumentMeta("US.TSLA", "US", "Tesla Inc.", "特斯拉", "Automotive", "USD", 1),
    "US.SPY": InstrumentMeta("US.SPY", "US", "SPDR S&P 500 ETF", "標普500 ETF", "Index ETF", "USD", 1, True),
    "US.QQQ": InstrumentMeta("US.QQQ", "US", "Invesco QQQ Trust", "納斯達克100 ETF", "Index ETF", "USD", 1, True),
    # --- HKEX Equities & ETFs ---
    "HK.00700": InstrumentMeta("HK.00700", "HK", "Tencent Holdings", "騰訊控股", "Technology", "HKD", 100),
    "HK.09988": InstrumentMeta("HK.09988", "HK", "Alibaba Group", "阿里巴巴-W", "Consumer Discretionary", "HKD", 100),
    "HK.03690": InstrumentMeta("HK.03690", "HK", "Meituan", "美團-W", "Consumer Discretionary", "HKD", 100),
    "HK.01810": InstrumentMeta("HK.01810", "HK", "Xiaomi Corp.", "小米集團-W", "Technology", "HKD", 200),
    "HK.00005": InstrumentMeta("HK.00005", "HK", "HSBC Holdings", "滙豐控股", "Financials", "HKD", 400),
    "HK.01299": InstrumentMeta("HK.01299", "HK", "AIA Group", "友邦保險", "Financials", "HKD", 200),
    "HK.00388": InstrumentMeta("HK.00388", "HK", "HKEX", "香港交易所", "Financials", "HKD", 100),
    "HK.01211": InstrumentMeta("HK.01211", "HK", "BYD Company", "比亞迪股份", "Automotive", "HKD", 500),
    "HK.00941": InstrumentMeta("HK.00941", "HK", "China Mobile", "中國移動", "Telecom", "HKD", 500),
    "HK.02800": InstrumentMeta("HK.02800", "HK", "Tracker Fund of HK", "盈富基金", "Index ETF", "HKD", 500, True),
    "HK.03033": InstrumentMeta("HK.03033", "HK", "CSOP Hang Seng Tech ETF", "南方恒生科技", "Index ETF", "HKD", 200, True),
}

DEFAULT_WATCHLIST_SYMBOLS: list[str] = [
    "US.NVDA",
    "US.AAPL",
    "US.MSFT",
    "US.SPY",
    "HK.00700",
    "HK.09988",
    "HK.01810",
    "HK.00005",
    "HK.02800",
]


def normalize_symbol(raw: str) -> str:
    """Normalize any user or vendor symbol (e.g., '0700.HK', '700', 'HK.00700', 'AAPL') to canonical format."""
    cleaned = raw.strip().upper()
    if not cleaned:
        raise ValueError("Symbol cannot be empty")

    if cleaned.startswith("HK."):
        code = cleaned[3:].lstrip("0") or "0"
        return f"HK.{code.zfill(5)}"

    if cleaned.endswith(".HK"):
        code = cleaned[:-3].lstrip("0") or "0"
        return f"HK.{code.zfill(5)}"

    if cleaned.isdigit():
        return f"HK.{cleaned.zfill(5)}"

    if cleaned.startswith("US."):
        return f"US.{cleaned[3:]}"

    return f"US.{cleaned}"


def to_yahoo_symbol(canonical: str) -> str:
    """Convert canonical symbol (US.AAPL, HK.00700) to Yahoo Finance symbol (AAPL, 0700.HK)."""
    sym = normalize_symbol(canonical)
    market, code = sym.split(".", 1)
    if market == "HK":
        # Yahoo Finance uses 4-digit codes for HK stocks < 10000 (e.g., 0700.HK, 9988.HK)
        trimmed = code.lstrip("0") or "0"
        padded = trimmed.zfill(4)
        return f"{padded}.HK"
    return code


def to_futu_symbol(canonical: str) -> str:
    """Futu OpenD natively uses US.AAPL and HK.00700."""
    return normalize_symbol(canonical)


def to_ibkr_contract_spec(canonical: str) -> dict[str, str]:
    """Return IBKR contract fields for US or HKEX equities."""
    sym = normalize_symbol(canonical)
    market, code = sym.split(".", 1)
    if market == "HK":
        return {"symbol": code.lstrip("0") or "0", "exchange": "SEHK", "currency": "HKD", "secType": "STK"}
    return {"symbol": code, "exchange": "SMART", "currency": "USD", "secType": "STK"}


def get_instrument_meta(canonical: str) -> InstrumentMeta:
    sym = normalize_symbol(canonical)
    if sym in INSTRUMENT_CATALOG:
        return INSTRUMENT_CATALOG[sym]
    market, code = sym.split(".", 1)
    return InstrumentMeta(
        symbol=sym,
        market=market,
        name_en=code,
        name_zh=code,
        sector="Other",
        currency="HKD" if market == "HK" else "USD",
        lot_size=100 if market == "HK" else 1,
    )
