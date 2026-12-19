import asyncio
from typing import Literal
from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, WebSocket, WebSocketDisconnect
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.core.database import get_db
from app.core.symbols import INSTRUMENT_CATALOG, normalize_symbol
from app.models.entities import AlertEvent, AlertRule, Trade, WatchlistItem
from app.models.schemas import (
    AIChatRequest,
    AIChatResponse,
    AlertEventResponse,
    AlertRuleCreate,
    AlertRuleResponse,
    BarResponse,
    ChartMarkerSchema,
    DecisionCardResponse,
    MtfSignalSchema,
    PaperOrderCreate,
    PortfolioSummaryResponse,
    PriceLevelSchema,
    ProviderHealth,
    QuoteResponse,
    ScannerRowResponse,
    SettingsUpdateRequest,
    TerminalBundleResponse,
    TestAlertRequest,
    TradeResponse,
    WatchlistItemCreate,
    WatchlistRowResponse,
)
from app.notifiers.dispatcher import NotificationDispatcher, evaluate_alert_rules
from app.providers.router import MarketDataRouter
from app.services.ai_analyst import AIAnalystService
from app.services.decision import build_decision_card
from app.services.fundamentals import get_fundamentals, get_ticker_news
from app.services.portfolio import execute_paper_order, get_portfolio_summary, import_trades_csv
from app.services.scanner import run_market_scanner
from app.services.signals import compute_chart_overlays, evaluate_timeframe_signal

router = APIRouter(prefix="/api")

# Shared singletons initialized at startup
market_router: MarketDataRouter | None = None
alert_dispatcher: NotificationDispatcher | None = None
ai_analyst: AIAnalystService | None = None


def get_market_router() -> MarketDataRouter:
    assert market_router is not None
    return market_router


def get_dispatcher() -> NotificationDispatcher:
    assert alert_dispatcher is not None
    return alert_dispatcher


def get_ai_analyst() -> AIAnalystService:
    assert ai_analyst is not None
    return ai_analyst


# --- Health & Market Pulse ---

@router.get("/health")
async def health() -> dict:
    return {"status": "ok", "service": "StockPilot API"}


@router.get("/providers/health", response_model=list[ProviderHealth])
async def providers_health(mr: MarketDataRouter = Depends(get_market_router)) -> list[ProviderHealth]:
    return await mr.get_health()


@router.get("/market/pulse")
async def market_pulse(
    mr: MarketDataRouter = Depends(get_market_router),
    settings: Settings = Depends(get_settings),
) -> dict:
    benchmarks = ["US.SPY", "US.QQQ", "HK.02800", "HK.03033"]
    quotes = [await mr.get_quote(sym) for sym in benchmarks]
    return {
        "benchmarks": quotes,
        "usd_hkd_rate": settings.default_usd_hkd,
    }


@router.get("/instruments/search")
async def search_instruments(q: str = Query(default="")) -> list[dict]:
    query = q.strip().lower()
    results = []
    for meta in INSTRUMENT_CATALOG.values():
        if (
            not query
            or query in meta.symbol.lower()
            or query in meta.name_en.lower()
            or query in meta.name_zh.lower()
            or query in meta.sector.lower()
        ):
            results.append(
                {
                    "symbol": meta.symbol,
                    "market": meta.market,
                    "name_en": meta.name_en,
                    "name_zh": meta.name_zh,
                    "sector": meta.sector,
                    "currency": meta.currency,
                    "lot_size": meta.lot_size,
                }
            )
    return results[:20]


# --- Quotes, Charts & Unified Decision Card ---

@router.get("/quotes/{symbol}", response_model=QuoteResponse)
async def get_quote(symbol: str, mr: MarketDataRouter = Depends(get_market_router)) -> QuoteResponse:
    return await mr.get_quote(symbol)


@router.get("/bars/{symbol}", response_model=list[BarResponse])
async def get_bars(
    symbol: str,
    interval: Literal["15m", "1h", "1d", "1wk"] = "1d",
    mr: MarketDataRouter = Depends(get_market_router),
) -> list[BarResponse]:
    return await mr.get_bars(symbol, interval=interval)


@router.get("/decision/{symbol}", response_model=DecisionCardResponse)
async def get_decision_card(
    symbol: str,
    mode: Literal["trading", "investing"] = "trading",
    db: AsyncSession = Depends(get_db),
    mr: MarketDataRouter = Depends(get_market_router),
    settings: Settings = Depends(get_settings),
) -> DecisionCardResponse:
    quote = await mr.get_quote(symbol)
    bars = await mr.get_bars(symbol, interval="1d")
    portfolio = await get_portfolio_summary(db, mr, usd_hkd_rate=settings.default_usd_hkd)
    return build_decision_card(
        quote=quote,
        bars=bars,
        mode=mode,
        settings=settings,
        account_equity_usd=max(portfolio.total_equity_usd, 10_000.0),
        usd_hkd_rate=settings.default_usd_hkd,
    )


@router.get("/terminal/{symbol}", response_model=TerminalBundleResponse)
async def get_terminal_bundle(
    symbol: str,
    interval: Literal["15m", "1h", "1d", "1wk"] = "1d",
    mode: Literal["trading", "investing"] = "trading",
    db: AsyncSession = Depends(get_db),
    mr: MarketDataRouter = Depends(get_market_router),
    settings: Settings = Depends(get_settings),
) -> TerminalBundleResponse:
    norm = normalize_symbol(symbol)
    quote, active_bars, bars_15m, bars_1h, bars_1d, bars_1w, fund, news, portfolio = await asyncio.gather(
        mr.get_quote(norm),
        mr.get_bars(norm, interval=interval),
        mr.get_bars(norm, interval="15m"),
        mr.get_bars(norm, interval="1h"),
        mr.get_bars(norm, interval="1d"),
        mr.get_bars(norm, interval="1wk"),
        get_fundamentals(norm),
        get_ticker_news(norm),
        get_portfolio_summary(db, mr, usd_hkd_rate=settings.default_usd_hkd),
    )

    markers_raw, levels_raw = compute_chart_overlays(active_bars)
    mtf_raw = [
        evaluate_timeframe_signal("15m", "15M", bars_15m),
        evaluate_timeframe_signal("1h", "1H", bars_1h),
        evaluate_timeframe_signal("1d", "1D", bars_1d),
        evaluate_timeframe_signal("1wk", "1W", bars_1w),
    ]
    decision = build_decision_card(
        quote=quote,
        bars=bars_1d or active_bars,
        mode=mode,
        settings=settings,
        account_equity_usd=max(portfolio.total_equity_usd, 10_000.0),
        usd_hkd_rate=settings.default_usd_hkd,
    )

    return TerminalBundleResponse(
        symbol=norm,
        interval=interval,
        mode=mode,
        quote=quote,
        bars=active_bars,
        markers=[
            ChartMarkerSchema(
                time=m.time,
                position=m.position,  # type: ignore[arg-type]
                color=m.color,
                shape=m.shape,        # type: ignore[arg-type]
                text=m.text,
            )
            for m in markers_raw
        ],
        levels=[
            PriceLevelSchema(price=lv.price, kind=lv.kind, label=lv.label)  # type: ignore[arg-type]
            for lv in levels_raw
        ],
        mtf_matrix=[
            MtfSignalSchema(
                interval=m.interval,
                label=m.label,
                signal=m.signal,      # type: ignore[arg-type]
                rsi14=m.rsi14,
                trend=m.trend,        # type: ignore[arg-type]
                macd_positive=m.macd_positive,
            )
            for m in mtf_raw
        ],
        decision=decision,
        fundamentals=fund,
        news=news,
    )


@router.get("/scanner", response_model=list[ScannerRowResponse])
async def get_market_scanner(
    market: Literal["ALL", "US", "HK"] = "ALL",
    setup: Literal["ALL", "BREAKOUT", "OVERSOLD", "MOMENTUM", "VOL_SURGE"] = "ALL",
    mr: MarketDataRouter = Depends(get_market_router),
    settings: Settings = Depends(get_settings),
) -> list[ScannerRowResponse]:
    return await run_market_scanner(mr, settings, market=market, setup_filter=setup)


@router.post("/ai/chat", response_model=AIChatResponse)
async def ai_analyst_chat(
    payload: AIChatRequest,
    db: AsyncSession = Depends(get_db),
    mr: MarketDataRouter = Depends(get_market_router),
    analyst: AIAnalystService = Depends(get_ai_analyst),
    settings: Settings = Depends(get_settings),
) -> AIChatResponse:
    norm = normalize_symbol(payload.symbol)
    quote, bars_15m, bars_1h, bars_1d, bars_1w, fund, news, portfolio = await asyncio.gather(
        mr.get_quote(norm),
        mr.get_bars(norm, interval="15m"),
        mr.get_bars(norm, interval="1h"),
        mr.get_bars(norm, interval="1d"),
        mr.get_bars(norm, interval="1wk"),
        get_fundamentals(norm),
        get_ticker_news(norm),
        get_portfolio_summary(db, mr, usd_hkd_rate=settings.default_usd_hkd),
    )
    decision = build_decision_card(
        quote=quote,
        bars=bars_1d,
        mode=payload.mode,
        settings=settings,
        account_equity_usd=max(portfolio.total_equity_usd, 10_000.0),
        usd_hkd_rate=settings.default_usd_hkd,
    )
    mtf = [
        MtfSignalSchema(
            interval=m.interval,
            label=m.label,
            signal=m.signal,  # type: ignore[arg-type]
            rsi14=m.rsi14,
            trend=m.trend,    # type: ignore[arg-type]
            macd_positive=m.macd_positive,
        )
        for m in [
            evaluate_timeframe_signal("15m", "15M", bars_15m),
            evaluate_timeframe_signal("1h", "1H", bars_1h),
            evaluate_timeframe_signal("1d", "1D", bars_1d),
            evaluate_timeframe_signal("1wk", "1W", bars_1w),
        ]
    ]
    return await analyst.ask(payload.question, payload.lang, decision, fund, mtf, news)


# --- Watchlist ---

@router.get("/watchlist", response_model=list[WatchlistRowResponse])
async def get_watchlist(
    db: AsyncSession = Depends(get_db),
    mr: MarketDataRouter = Depends(get_market_router),
    settings: Settings = Depends(get_settings),
) -> list[WatchlistRowResponse]:
    result = await db.execute(select(WatchlistItem).order_by(WatchlistItem.id))
    items = list(result.scalars().all())
    rows: list[WatchlistRowResponse] = []
    for item in items:
        quote = await mr.get_quote(item.symbol)
        bars = await mr.get_bars(item.symbol, interval="1d")
        t_card = build_decision_card(quote, bars, "trading", settings)
        i_card = build_decision_card(quote, bars, "investing", settings)
        spark = [round(b.close, 2) for b in bars[-20:]] if bars else [quote.price]
        rows.append(
            WatchlistRowResponse(
                symbol=item.symbol,
                group_name=item.group_name,
                notes=item.notes,
                quote=quote,
                trading_score=t_card.total_score,
                investing_score=i_card.total_score,
                bias=t_card.bias,
                rsi14=t_card.technicals.rsi14,
                sparkline=spark,
            )
        )
    return rows


@router.post("/watchlist")
async def add_watchlist_item(payload: WatchlistItemCreate, db: AsyncSession = Depends(get_db)) -> dict:
    symbol = normalize_symbol(payload.symbol)
    existing = await db.execute(select(WatchlistItem).where(WatchlistItem.symbol == symbol))
    if existing.scalar_one_or_none():
        return {"status": "exists", "symbol": symbol}
    item = WatchlistItem(symbol=symbol, group_name=payload.group_name, notes=payload.notes)
    db.add(item)
    await db.commit()
    return {"status": "added", "symbol": symbol}


@router.delete("/watchlist/{symbol}")
async def remove_watchlist_item(symbol: str, db: AsyncSession = Depends(get_db)) -> dict:
    norm = normalize_symbol(symbol)
    result = await db.execute(select(WatchlistItem).where(WatchlistItem.symbol == norm))
    item = result.scalar_one_or_none()
    if item is None:
        raise HTTPException(status_code=404, detail="Symbol not in watchlist")
    await db.delete(item)
    await db.commit()
    return {"status": "deleted", "symbol": norm}


# --- Paper Portfolio & Trades ---

@router.get("/portfolio", response_model=PortfolioSummaryResponse)
async def get_portfolio(
    db: AsyncSession = Depends(get_db),
    mr: MarketDataRouter = Depends(get_market_router),
    settings: Settings = Depends(get_settings),
) -> PortfolioSummaryResponse:
    return await get_portfolio_summary(db, mr, usd_hkd_rate=settings.default_usd_hkd)


@router.post("/portfolio/orders", response_model=TradeResponse)
async def place_paper_order(
    order: PaperOrderCreate,
    db: AsyncSession = Depends(get_db),
    mr: MarketDataRouter = Depends(get_market_router),
) -> TradeResponse:
    try:
        trade = await execute_paper_order(db, mr, order)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return TradeResponse(
        id=trade.id,
        symbol=trade.symbol,
        side=trade.side,
        quantity=trade.quantity,
        price=trade.price,
        fee=trade.fee,
        currency=trade.currency,
        stop_loss=trade.stop_loss,
        take_profit=trade.take_profit,
        notes=trade.notes,
        source=trade.source,
        executed_at=trade.executed_at,
    )


@router.get("/portfolio/trades", response_model=list[TradeResponse])
async def list_trades(db: AsyncSession = Depends(get_db)) -> list[TradeResponse]:
    result = await db.execute(select(Trade).order_by(desc(Trade.executed_at)).limit(100))
    return [
        TradeResponse(
            id=t.id,
            symbol=t.symbol,
            side=t.side,
            quantity=t.quantity,
            price=t.price,
            fee=t.fee,
            currency=t.currency,
            stop_loss=t.stop_loss,
            take_profit=t.take_profit,
            notes=t.notes,
            source=t.source,
            executed_at=t.executed_at,
        )
        for t in result.scalars().all()
    ]


@router.post("/portfolio/import-csv")
async def upload_trades_csv(
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    mr: MarketDataRouter = Depends(get_market_router),
) -> dict:
    raw = (await file.read()).decode("utf-8-sig")
    return await import_trades_csv(db, mr, raw)


# --- Alerts & Notifications ---

@router.get("/alerts/rules", response_model=list[AlertRuleResponse])
async def list_alert_rules(db: AsyncSession = Depends(get_db)) -> list[AlertRuleResponse]:
    result = await db.execute(select(AlertRule).order_by(desc(AlertRule.id)))
    return [
        AlertRuleResponse(
            id=r.id,
            symbol=r.symbol,
            rule_type=r.rule_type,
            threshold=r.threshold,
            channels=[c for c in r.channels.split(",") if c],
            cooldown_minutes=r.cooldown_minutes,
            is_active=r.is_active,
            last_triggered_at=r.last_triggered_at,
            created_at=r.created_at,
        )
        for r in result.scalars().all()
    ]


@router.post("/alerts/rules", response_model=AlertRuleResponse)
async def create_alert_rule(payload: AlertRuleCreate, db: AsyncSession = Depends(get_db)) -> AlertRuleResponse:
    rule = AlertRule(
        symbol=normalize_symbol(payload.symbol),
        rule_type=payload.rule_type,
        threshold=payload.threshold,
        channels=",".join(payload.channels),
        cooldown_minutes=payload.cooldown_minutes,
        is_active=True,
    )
    db.add(rule)
    await db.commit()
    await db.refresh(rule)
    return AlertRuleResponse(
        id=rule.id,
        symbol=rule.symbol,
        rule_type=rule.rule_type,
        threshold=rule.threshold,
        channels=[c for c in rule.channels.split(",") if c],
        cooldown_minutes=rule.cooldown_minutes,
        is_active=rule.is_active,
        last_triggered_at=rule.last_triggered_at,
        created_at=rule.created_at,
    )


@router.delete("/alerts/rules/{rule_id}")
async def delete_alert_rule(rule_id: int, db: AsyncSession = Depends(get_db)) -> dict:
    rule = await db.get(AlertRule, rule_id)
    if rule is None:
        raise HTTPException(status_code=404, detail="Alert rule not found")
    await db.delete(rule)
    await db.commit()
    return {"status": "deleted", "id": rule_id}


@router.get("/alerts/events", response_model=list[AlertEventResponse])
async def list_alert_events(db: AsyncSession = Depends(get_db)) -> list[AlertEventResponse]:
    result = await db.execute(select(AlertEvent).order_by(desc(AlertEvent.triggered_at)).limit(50))
    return [
        AlertEventResponse(
            id=e.id,
            rule_id=e.rule_id,
            symbol=e.symbol,
            rule_type=e.rule_type,
            message_en=e.message_en,
            message_zh=e.message_zh,
            price=e.price,
            delivered_channels=[c for c in e.delivered_channels.split(",") if c],
            triggered_at=e.triggered_at,
        )
        for e in result.scalars().all()
    ]


@router.post("/alerts/evaluate")
async def trigger_alert_evaluation(
    db: AsyncSession = Depends(get_db),
    mr: MarketDataRouter = Depends(get_market_router),
    disp: NotificationDispatcher = Depends(get_dispatcher),
) -> dict:
    events = await evaluate_alert_rules(db, mr, disp)
    return {"triggered": len(events)}


@router.post("/alerts/test")
async def send_test_alert(
    payload: TestAlertRequest,
    disp: NotificationDispatcher = Depends(get_dispatcher),
) -> dict:
    delivered = await disp.send(
        [payload.channel],
        title=f"StockPilot Test Alert ({payload.symbol})",
        message_en=f"Test notification verified for channel: {payload.channel}.",
        message_zh=f"測試通知發送成功，渠道：{payload.channel}。",
    )
    return {
        "channel": payload.channel,
        "delivered": payload.channel in delivered,
        "detail": "Sent successfully" if payload.channel in delivered else "Channel webhook/token not configured or unreachable",
    }


# --- Runtime Settings ---

@router.get("/settings")
async def get_runtime_settings(
    mr: MarketDataRouter = Depends(get_market_router),
    disp: NotificationDispatcher = Depends(get_dispatcher),
    analyst: AIAnalystService = Depends(get_ai_analyst),
    settings: Settings = Depends(get_settings),
) -> dict:
    return {
        "hk_provider_priority": mr.hk_priority,
        "us_provider_priority": mr.us_priority,
        "trading_weight_tech": settings.trading_weight_tech,
        "trading_weight_fund": settings.trading_weight_fund,
        "trading_weight_sentiment": settings.trading_weight_sentiment,
        "investing_weight_tech": settings.investing_weight_tech,
        "investing_weight_fund": settings.investing_weight_fund,
        "investing_weight_sentiment": settings.investing_weight_sentiment,
        "default_risk_per_trade_pct": settings.default_risk_per_trade_pct,
        "llm_provider": analyst.provider,
        "llm_model": analyst.model,
        "llm_configured": bool(
            analyst.gemini_api_key or analyst.openai_api_key or analyst.anthropic_api_key or analyst.provider == "ollama"
        ),
        "channels_configured": {
            "telegram": bool(disp.telegram_bot_token and disp.telegram_chat_id),
            "discord": bool(disp.discord_webhook_url),
            "wecom": bool(disp.wecom_webhook_url),
            "whatsapp": bool(disp.whatsapp_webhook_url),
        },
    }


@router.put("/settings")
async def update_runtime_settings(
    payload: SettingsUpdateRequest,
    mr: MarketDataRouter = Depends(get_market_router),
    disp: NotificationDispatcher = Depends(get_dispatcher),
    analyst: AIAnalystService = Depends(get_ai_analyst),
    settings: Settings = Depends(get_settings),
) -> dict:
    mr.update_priorities(payload.hk_provider_priority, payload.us_provider_priority)
    if payload.trading_weight_tech is not None:
        settings.trading_weight_tech = payload.trading_weight_tech
    if payload.trading_weight_fund is not None:
        settings.trading_weight_fund = payload.trading_weight_fund
    if payload.trading_weight_sentiment is not None:
        settings.trading_weight_sentiment = payload.trading_weight_sentiment
    if payload.investing_weight_tech is not None:
        settings.investing_weight_tech = payload.investing_weight_tech
    if payload.investing_weight_fund is not None:
        settings.investing_weight_fund = payload.investing_weight_fund
    if payload.investing_weight_sentiment is not None:
        settings.investing_weight_sentiment = payload.investing_weight_sentiment
    if payload.default_risk_per_trade_pct is not None:
        settings.default_risk_per_trade_pct = payload.default_risk_per_trade_pct

    disp.update_channels(
        telegram_bot_token=payload.telegram_bot_token,
        telegram_chat_id=payload.telegram_chat_id,
        discord_webhook_url=payload.discord_webhook_url,
        wecom_webhook_url=payload.wecom_webhook_url,
        whatsapp_webhook_url=payload.whatsapp_webhook_url,
    )
    analyst.update_config(
        provider=payload.llm_provider,
        model=payload.llm_model,
        gemini_api_key=payload.gemini_api_key,
        openai_api_key=payload.openai_api_key,
        anthropic_api_key=payload.anthropic_api_key,
        ollama_base_url=payload.ollama_base_url,
    )
    return {"status": "updated"}


# --- WebSocket Live Quote Stream ---

@router.websocket("/ws/quotes")
async def ws_quotes(websocket: WebSocket) -> None:
    await websocket.accept()
    symbols_param = websocket.query_params.get("symbols", "US.NVDA,US.AAPL,HK.00700,HK.09988")
    symbols = [normalize_symbol(s) for s in symbols_param.split(",") if s.strip()]
    mr = get_market_router()
    try:
        while True:
            payload = []
            for sym in symbols[:20]:
                q = await mr.get_quote(sym)
                payload.append(q.model_dump(mode="json"))
            await websocket.send_json({"type": "quotes", "data": payload})
            await asyncio.sleep(10)
    except WebSocketDisconnect:
        return
