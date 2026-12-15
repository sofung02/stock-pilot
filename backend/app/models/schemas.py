from datetime import datetime
from typing import Literal
from pydantic import BaseModel, Field


class ProviderHealth(BaseModel):
    name: str
    enabled: bool
    connected: bool
    latency_ms: float | None = None
    mode: Literal["realtime", "delayed", "synthetic", "offline"] = "offline"
    detail: str = ""


class QuoteResponse(BaseModel):
    symbol: str
    market: str
    name_en: str
    name_zh: str
    sector: str
    currency: str
    lot_size: int
    price: float
    prev_close: float
    change: float
    change_pct: float
    volume: int
    high: float
    low: float
    provider: str
    is_delayed: bool = True
    updated_at: datetime


class BarResponse(BaseModel):
    time: int  # Unix timestamp in seconds for Lightweight Charts
    open: float
    high: float
    low: float
    close: float
    volume: int


class TechnicalSummary(BaseModel):
    ema20: float | None = None
    ema50: float | None = None
    ema200: float | None = None
    rsi14: float | None = None
    macd: float | None = None
    macd_signal: float | None = None
    macd_hist: float | None = None
    atr14: float | None = None
    volume_ratio: float | None = None
    high_52w: float | None = None
    low_52w: float | None = None
    trend_label: Literal["bullish", "neutral", "bearish"] = "neutral"


class TradePlan(BaseModel):
    entry_price: float
    stop_loss: float
    target_1: float
    target_2: float
    risk_per_share: float
    reward_risk_1: float
    reward_risk_2: float
    suggested_shares: int
    suggested_lots: int
    lot_size: int
    estimated_capital: float
    capital_currency: str
    account_risk_pct: float


class DecisionCardResponse(BaseModel):
    symbol: str
    mode: Literal["trading", "investing"]
    total_score: float
    tech_score: float
    fund_score: float
    sentiment_score: float
    bias: Literal["STRONG_BUY", "ACCUMULATE", "HOLD", "TRIM", "AVOID"]
    summary_en: str
    summary_zh: str
    bull_points_en: list[str]
    bull_points_zh: list[str]
    bear_points_en: list[str]
    bear_points_zh: list[str]
    technicals: TechnicalSummary
    trade_plan: TradePlan
    quote: QuoteResponse


class WatchlistItemCreate(BaseModel):
    symbol: str
    group_name: str = "Core"
    notes: str = ""


class WatchlistRowResponse(BaseModel):
    symbol: str
    group_name: str
    notes: str
    quote: QuoteResponse
    trading_score: float
    investing_score: float
    bias: str
    rsi14: float | None = None


class PaperOrderCreate(BaseModel):
    symbol: str
    side: Literal["BUY", "SELL"]
    quantity: float = Field(gt=0)
    price: float | None = Field(default=None, gt=0)
    stop_loss: float | None = Field(default=None, gt=0)
    take_profit: float | None = Field(default=None, gt=0)
    notes: str = ""


class PositionResponse(BaseModel):
    symbol: str
    market: str
    name_en: str
    name_zh: str
    currency: str
    lot_size: int
    quantity: float
    avg_cost: float
    last_price: float
    market_value: float
    market_value_usd: float
    unrealized_pnl: float
    unrealized_pnl_pct: float
    stop_loss: float | None = None
    take_profit: float | None = None
    risk_to_stop_usd: float = 0.0
    thesis: str = ""


class PortfolioSummaryResponse(BaseModel):
    usd_hkd_rate: float
    cash_usd: float
    cash_hkd: float
    total_equity_usd: float
    total_equity_hkd: float
    total_unrealized_pnl_usd: float
    total_unrealized_pnl_pct: float
    portfolio_heat_usd: float
    portfolio_heat_pct: float
    us_exposure_pct: float
    hk_exposure_pct: float
    positions: list[PositionResponse]


class TradeResponse(BaseModel):
    id: int
    symbol: str
    side: str
    quantity: float
    price: float
    fee: float
    currency: str
    stop_loss: float | None
    take_profit: float | None
    notes: str
    source: str
    executed_at: datetime


class AlertRuleCreate(BaseModel):
    symbol: str
    rule_type: Literal[
        "PRICE_ABOVE",
        "PRICE_BELOW",
        "RSI_OVERBOUGHT",
        "RSI_OVERSOLD",
        "EMA_BULL_CROSS",
        "VOLUME_SURGE",
    ]
    threshold: float = 0.0
    channels: list[str] = ["telegram", "discord"]
    cooldown_minutes: int = 240


class AlertRuleResponse(BaseModel):
    id: int
    symbol: str
    rule_type: str
    threshold: float
    channels: list[str]
    cooldown_minutes: int
    is_active: bool
    last_triggered_at: datetime | None
    created_at: datetime


class AlertEventResponse(BaseModel):
    id: int
    rule_id: int | None
    symbol: str
    rule_type: str
    message_en: str
    message_zh: str
    price: float
    delivered_channels: list[str]
    triggered_at: datetime


class SettingsUpdateRequest(BaseModel):
    hk_provider_priority: list[str] | None = None
    us_provider_priority: list[str] | None = None
    trading_weight_tech: float | None = None
    trading_weight_fund: float | None = None
    trading_weight_sentiment: float | None = None
    investing_weight_tech: float | None = None
    investing_weight_fund: float | None = None
    investing_weight_sentiment: float | None = None
    default_risk_per_trade_pct: float | None = None
    telegram_bot_token: str | None = None
    telegram_chat_id: str | None = None
    discord_webhook_url: str | None = None
    wecom_webhook_url: str | None = None
    whatsapp_webhook_url: str | None = None


class TestAlertRequest(BaseModel):
    channel: Literal["telegram", "discord", "wecom", "whatsapp"]
    symbol: str = "HK.00700"
