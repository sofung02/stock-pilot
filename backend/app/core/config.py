from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "StockPilot API"
    app_env: str = "development"

    # Database (defaults to local SQLite for zero-config dev; Docker Compose passes PostgreSQL/TimescaleDB)
    database_url: str = "sqlite+aiosqlite:///./stockpilot.db"
    redis_url: str = "redis://localhost:6379/0"

    # Market Data Provider Priority
    hk_provider_priority: str = "futu,ibkr,yahoo"
    us_provider_priority: str = "ibkr,futu,yahoo"

    # Futu / Moomoo OpenD
    futu_enabled: bool = False
    futu_host: str = "127.0.0.1"
    futu_port: int = 11111

    # Interactive Brokers TWS / Gateway
    ibkr_enabled: bool = False
    ibkr_host: str = "127.0.0.1"
    ibkr_port: int = 4001
    ibkr_client_id: int = 101

    # Yahoo Finance Fallback
    yahoo_enabled: bool = True

    # Default FX rate fallback (USD to HKD)
    default_usd_hkd: float = 7.78

    # Decision Card Default Weights (Trading / Investing)
    trading_weight_tech: float = 0.55
    trading_weight_fund: float = 0.15
    trading_weight_sentiment: float = 0.30

    investing_weight_tech: float = 0.20
    investing_weight_fund: float = 0.55
    investing_weight_sentiment: float = 0.25

    # Risk Management Defaults
    default_risk_per_trade_pct: float = 1.5
    default_atr_stop_multiplier: float = 1.5

    # Notification Channels
    telegram_bot_token: str = ""
    telegram_chat_id: str = ""
    discord_webhook_url: str = ""
    wecom_webhook_url: str = ""
    whatsapp_webhook_url: str = ""

    # AI Research Assistant (Provider-Agnostic)
    llm_provider: str = "gemini"
    llm_model: str = "gemini-2.5-flash"
    gemini_api_key: str = ""
    openai_api_key: str = ""
    anthropic_api_key: str = ""
    ollama_base_url: str = "http://localhost:11434"

    # Alert Polling
    alert_poll_interval_seconds: int = 60

    @property
    def hk_priority_list(self) -> list[str]:
        return [p.strip().lower() for p in self.hk_provider_priority.split(",") if p.strip()]

    @property
    def us_priority_list(self) -> list[str]:
        return [p.strip().lower() for p in self.us_provider_priority.split(",") if p.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
