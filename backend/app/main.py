import asyncio
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select

from app.api import routes
from app.core.config import get_settings
from app.core.database import AsyncSessionLocal, init_db
from app.core.symbols import DEFAULT_WATCHLIST_SYMBOLS
from app.models.entities import WatchlistItem
from app.notifiers.dispatcher import NotificationDispatcher, evaluate_alert_rules
from app.providers.router import MarketDataRouter
from app.services.ai_analyst import AIAnalystService
from app.services.portfolio import ensure_default_cash


async def _seed_initial_data() -> None:
    async with AsyncSessionLocal() as db:
        await ensure_default_cash(db)
        existing = await db.execute(select(WatchlistItem).limit(1))
        if existing.scalar_one_or_none() is None:
            for sym in DEFAULT_WATCHLIST_SYMBOLS:
                group = "HKEX" if sym.startswith("HK.") else "US Core"
                db.add(WatchlistItem(symbol=sym, group_name=group))
            await db.commit()


async def _alert_background_loop(stop_event: asyncio.Event) -> None:
    settings = get_settings()
    while not stop_event.is_set():
        try:
            async with AsyncSessionLocal() as db:
                if routes.market_router and routes.alert_dispatcher:
                    await evaluate_alert_rules(db, routes.market_router, routes.alert_dispatcher)
        except Exception:
            pass
        try:
            await asyncio.wait_for(stop_event.wait(), timeout=settings.alert_poll_interval_seconds)
        except asyncio.TimeoutError:
            continue


@asynccontextmanager
async def lifespan(_app: FastAPI):
    settings = get_settings()
    routes.market_router = MarketDataRouter(settings)
    routes.alert_dispatcher = NotificationDispatcher(settings)
    routes.ai_analyst = AIAnalystService(settings)
    await init_db()
    await _seed_initial_data()

    stop_event = asyncio.Event()
    bg_task = asyncio.create_task(_alert_background_loop(stop_event))
    try:
        yield
    finally:
        stop_event.set()
        bg_task.cancel()


app = FastAPI(
    title="StockPilot API",
    description="Self-hosted US & HKEX Stock Monitoring and Trading Decision Platform",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(routes.router)
