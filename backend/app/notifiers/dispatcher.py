from datetime import datetime, timedelta, timezone
import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.core.symbols import get_instrument_meta
from app.models.entities import AlertEvent, AlertRule
from app.providers.router import MarketDataRouter
from app.services.indicators import compute_technicals


class NotificationDispatcher:
    """Dispatches formatted bilingual alerts to Telegram, Discord, WeCom, and WhatsApp webhooks."""

    def __init__(self, settings: Settings) -> None:
        self.telegram_bot_token = settings.telegram_bot_token
        self.telegram_chat_id = settings.telegram_chat_id
        self.discord_webhook_url = settings.discord_webhook_url
        self.wecom_webhook_url = settings.wecom_webhook_url
        self.whatsapp_webhook_url = settings.whatsapp_webhook_url

    def update_channels(
        self,
        telegram_bot_token: str | None = None,
        telegram_chat_id: str | None = None,
        discord_webhook_url: str | None = None,
        wecom_webhook_url: str | None = None,
        whatsapp_webhook_url: str | None = None,
    ) -> None:
        if telegram_bot_token is not None:
            self.telegram_bot_token = telegram_bot_token
        if telegram_chat_id is not None:
            self.telegram_chat_id = telegram_chat_id
        if discord_webhook_url is not None:
            self.discord_webhook_url = discord_webhook_url
        if wecom_webhook_url is not None:
            self.wecom_webhook_url = wecom_webhook_url
        if whatsapp_webhook_url is not None:
            self.whatsapp_webhook_url = whatsapp_webhook_url

    async def send(self, channels: list[str], title: str, message_en: str, message_zh: str) -> list[str]:
        delivered: list[str] = []
        body = f"**{title}**\n{message_en}\n{message_zh}"

        async with httpx.AsyncClient(timeout=5.0) as client:
            for ch in channels:
                name = ch.strip().lower()
                try:
                    if name == "telegram" and self.telegram_bot_token and self.telegram_chat_id:
                        url = f"https://api.telegram.org/bot{self.telegram_bot_token}/sendMessage"
                        resp = await client.post(
                            url,
                            json={
                                "chat_id": self.telegram_chat_id,
                                "text": f"{title}\n\n{message_en}\n{message_zh}",
                            },
                        )
                        if resp.is_success:
                            delivered.append("telegram")
                    elif name == "discord" and self.discord_webhook_url:
                        resp = await client.post(
                            self.discord_webhook_url,
                            json={"content": body},
                        )
                        if resp.is_success:
                            delivered.append("discord")
                    elif name == "wecom" and self.wecom_webhook_url:
                        resp = await client.post(
                            self.wecom_webhook_url,
                            json={"msgtype": "markdown", "markdown": {"content": body}},
                        )
                        if resp.is_success:
                            delivered.append("wecom")
                    elif name == "whatsapp" and self.whatsapp_webhook_url:
                        resp = await client.post(
                            self.whatsapp_webhook_url,
                            json={"title": title, "text": f"{message_en}\n{message_zh}"},
                        )
                        if resp.is_success:
                            delivered.append("whatsapp")
                except Exception:
                    continue
        return delivered


async def evaluate_alert_rules(
    db: AsyncSession,
    router: MarketDataRouter,
    dispatcher: NotificationDispatcher,
) -> list[AlertEvent]:
    """Evaluate all active alert rules against live quotes & technicals with cooldown deduplication."""
    result = await db.execute(select(AlertRule).where(AlertRule.is_active.is_(True)))
    rules = list(result.scalars().all())
    triggered_events: list[AlertEvent] = []
    now = datetime.now(timezone.utc)

    for rule in rules:
        if rule.last_triggered_at is not None:
            last_ts = rule.last_triggered_at
            if last_ts.tzinfo is None:
                last_ts = last_ts.replace(tzinfo=timezone.utc)
            if now - last_ts < timedelta(minutes=rule.cooldown_minutes):
                continue

        quote = await router.get_quote(rule.symbol)
        meta = get_instrument_meta(rule.symbol)
        fired = False
        msg_en = ""
        msg_zh = ""

        if rule.rule_type == "PRICE_ABOVE" and quote.price >= rule.threshold:
            fired = True
            msg_en = f"{rule.symbol} ({meta.name_en}) crossed above {rule.threshold} (now {quote.price} {quote.currency})."
            msg_zh = f"{rule.symbol} ({meta.name_zh}) 突破目標價 {rule.threshold}（現價 {quote.price} {quote.currency}）。"
        elif rule.rule_type == "PRICE_BELOW" and quote.price <= rule.threshold:
            fired = True
            msg_en = f"{rule.symbol} ({meta.name_en}) dropped below {rule.threshold} (now {quote.price} {quote.currency})."
            msg_zh = f"{rule.symbol} ({meta.name_zh}) 跌破預警價 {rule.threshold}（現價 {quote.price} {quote.currency}）。"
        elif rule.rule_type in ("RSI_OVERBOUGHT", "RSI_OVERSOLD", "EMA_BULL_CROSS", "VOLUME_SURGE"):
            bars = await router.get_bars(rule.symbol, interval="1d")
            tech = compute_technicals(bars)
            if rule.rule_type == "RSI_OVERBOUGHT" and tech.rsi14 is not None and tech.rsi14 >= (rule.threshold or 70):
                fired = True
                msg_en = f"{rule.symbol} RSI(14) hit overbought zone at {tech.rsi14}."
                msg_zh = f"{rule.symbol} ({meta.name_zh}) RSI(14) 進入超買區：{tech.rsi14}。"
            elif rule.rule_type == "RSI_OVERSOLD" and tech.rsi14 is not None and tech.rsi14 <= (rule.threshold or 30):
                fired = True
                msg_en = f"{rule.symbol} RSI(14) hit oversold zone at {tech.rsi14}."
                msg_zh = f"{rule.symbol} ({meta.name_zh}) RSI(14) 進入超賣區：{tech.rsi14}。"
            elif rule.rule_type == "EMA_BULL_CROSS" and tech.ema20 and tech.ema50 and tech.ema20 > tech.ema50 and quote.price > tech.ema20:
                fired = True
                msg_en = f"{rule.symbol} bullish EMA20 ({tech.ema20}) > EMA50 ({tech.ema50}) stack confirmed."
                msg_zh = f"{rule.symbol} ({meta.name_zh}) 出現多頭均線排列：EMA20 ({tech.ema20}) > EMA50 ({tech.ema50})。"
            elif rule.rule_type == "VOLUME_SURGE" and tech.volume_ratio and tech.volume_ratio >= (rule.threshold or 2.0):
                fired = True
                msg_en = f"{rule.symbol} volume surged to {tech.volume_ratio}x 20D average."
                msg_zh = f"{rule.symbol} ({meta.name_zh}) 成交量異動放大至 20 日均量 {tech.volume_ratio} 倍。"

        if fired:
            ch_list = [c.strip() for c in rule.channels.split(",") if c.strip()]
            delivered = await dispatcher.send(
                ch_list,
                title=f"StockPilot Signal: {rule.symbol}",
                message_en=msg_en,
                message_zh=msg_zh,
            )
            rule.last_triggered_at = now
            event = AlertEvent(
                rule_id=rule.id,
                symbol=rule.symbol,
                rule_type=rule.rule_type,
                message_en=msg_en,
                message_zh=msg_zh,
                price=quote.price,
                delivered_channels=",".join(delivered),
                triggered_at=now,
            )
            db.add(event)
            triggered_events.append(event)

    if triggered_events:
        await db.commit()
    return triggered_events
