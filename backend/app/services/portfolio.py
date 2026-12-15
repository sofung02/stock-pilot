import csv
import io
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.symbols import get_instrument_meta, normalize_symbol
from app.models.entities import CashBalance, Position, Trade
from app.models.schemas import PaperOrderCreate, PortfolioSummaryResponse, PositionResponse
from app.providers.router import MarketDataRouter


def estimate_trade_fee(market: str, notional: float) -> float:
    """Realistic commission + HKEX stamp duty preset (0.10% stamp + ~0.03% broker/levy for HK; ~$1 min for US)."""
    if market == "HK":
        return round(max(15.0, notional * 0.00138), 2)
    return round(max(1.0, notional * 0.0005), 2)


async def ensure_default_cash(db: AsyncSession) -> None:
    for currency, default_amt in (("USD", 100_000.0), ("HKD", 500_000.0)):
        row = await db.get(CashBalance, currency)
        if row is None:
            db.add(CashBalance(currency=currency, amount=default_amt))
    await db.commit()


async def execute_paper_order(
    db: AsyncSession,
    router: MarketDataRouter,
    order: PaperOrderCreate,
    source: str = "paper",
) -> Trade:
    await ensure_default_cash(db)
    symbol = normalize_symbol(order.symbol)
    meta = get_instrument_meta(symbol)

    if meta.market == "HK" and int(order.quantity) % meta.lot_size != 0:
        raise ValueError(
            f"{symbol} ({meta.name_zh}) requires board lot multiples of {meta.lot_size} shares (一手 {meta.lot_size} 股)."
        )

    exec_price = order.price
    if exec_price is None:
        quote = await router.get_quote(symbol)
        exec_price = quote.price

    notional = exec_price * order.quantity
    fee = estimate_trade_fee(meta.market, notional)
    cash = await db.get(CashBalance, meta.currency)
    assert cash is not None

    pos = await db.get(Position, symbol)

    if order.side == "BUY":
        total_cost = notional + fee
        if cash.amount < total_cost:
            raise ValueError(f"Insufficient {meta.currency} cash balance ({cash.amount:,.2f} < {total_cost:,.2f}).")
        cash.amount = round(cash.amount - total_cost, 2)

        if pos is None:
            pos = Position(
                symbol=symbol,
                market=meta.market,
                currency=meta.currency,
                quantity=order.quantity,
                avg_cost=round(exec_price, 4),
                stop_loss=order.stop_loss,
                take_profit=order.take_profit,
                thesis=order.notes,
            )
            db.add(pos)
        else:
            new_qty = pos.quantity + order.quantity
            pos.avg_cost = round(((pos.quantity * pos.avg_cost) + notional) / new_qty, 4)
            pos.quantity = new_qty
            if order.stop_loss is not None:
                pos.stop_loss = order.stop_loss
            if order.take_profit is not None:
                pos.take_profit = order.take_profit
            if order.notes:
                pos.thesis = order.notes
    else:
        if pos is None or pos.quantity < order.quantity:
            raise ValueError(f"Insufficient position in {symbol} to sell {order.quantity} shares.")
        cash.amount = round(cash.amount + (notional - fee), 2)
        pos.quantity = round(pos.quantity - order.quantity, 4)
        if pos.quantity <= 0:
            await db.delete(pos)

    trade = Trade(
        symbol=symbol,
        side=order.side,
        quantity=order.quantity,
        price=exec_price,
        fee=fee,
        currency=meta.currency,
        stop_loss=order.stop_loss,
        take_profit=order.take_profit,
        notes=order.notes,
        source=source,
    )
    db.add(trade)
    await db.commit()
    await db.refresh(trade)
    return trade


async def import_trades_csv(db: AsyncSession, router: MarketDataRouter, csv_text: str) -> dict:
    """Import trades from CSV with columns: symbol,side,quantity,price,stop_loss,take_profit,notes."""
    reader = csv.DictReader(io.StringIO(csv_text.strip()))
    imported = 0
    errors: list[str] = []

    for idx, row in enumerate(reader, start=2):
        try:
            order = PaperOrderCreate(
                symbol=row["symbol"],
                side=row["side"].strip().upper(),  # type: ignore[arg-type]
                quantity=float(row["quantity"]),
                price=float(row["price"]) if row.get("price") else None,
                stop_loss=float(row["stop_loss"]) if row.get("stop_loss") else None,
                take_profit=float(row["take_profit"]) if row.get("take_profit") else None,
                notes=row.get("notes", ""),
            )
            await execute_paper_order(db, router, order, source="csv")
            imported += 1
        except Exception as exc:
            errors.append(f"Row {idx}: {exc}")

    return {"imported": imported, "errors": errors}


async def get_portfolio_summary(
    db: AsyncSession,
    router: MarketDataRouter,
    usd_hkd_rate: float = 7.78,
) -> PortfolioSummaryResponse:
    await ensure_default_cash(db)
    cash_usd = (await db.get(CashBalance, "USD")).amount  # type: ignore[union-attr]
    cash_hkd = (await db.get(CashBalance, "HKD")).amount  # type: ignore[union-attr]

    result = await db.execute(select(Position))
    rows = list(result.scalars().all())

    positions: list[PositionResponse] = []
    us_mv_usd = 0.0
    hk_mv_usd = 0.0
    total_cost_usd = 0.0
    total_unrealized_usd = 0.0
    heat_usd = 0.0

    for pos in rows:
        meta = get_instrument_meta(pos.symbol)
        quote = await router.get_quote(pos.symbol)
        mv = pos.quantity * quote.price
        cost = pos.quantity * pos.avg_cost
        pnl = mv - cost
        pnl_pct = round((pnl / cost) * 100.0, 2) if cost > 0 else 0.0

        fx = 1.0 / usd_hkd_rate if pos.currency == "HKD" else 1.0
        mv_usd = mv * fx
        total_cost_usd += cost * fx
        total_unrealized_usd += pnl * fx

        if pos.market == "HK":
            hk_mv_usd += mv_usd
        else:
            us_mv_usd += mv_usd

        risk_to_stop_usd = 0.0
        if pos.stop_loss and pos.stop_loss < quote.price:
            risk_to_stop_usd = (quote.price - pos.stop_loss) * pos.quantity * fx
            heat_usd += risk_to_stop_usd

        positions.append(
            PositionResponse(
                symbol=pos.symbol,
                market=pos.market,
                name_en=meta.name_en,
                name_zh=meta.name_zh,
                currency=pos.currency,
                lot_size=meta.lot_size,
                quantity=pos.quantity,
                avg_cost=round(pos.avg_cost, 3),
                last_price=quote.price,
                market_value=round(mv, 2),
                market_value_usd=round(mv_usd, 2),
                unrealized_pnl=round(pnl, 2),
                unrealized_pnl_pct=pnl_pct,
                stop_loss=pos.stop_loss,
                take_profit=pos.take_profit,
                risk_to_stop_usd=round(risk_to_stop_usd, 2),
                thesis=pos.thesis,
            )
        )

    total_equity_usd = cash_usd + (cash_hkd / usd_hkd_rate) + us_mv_usd + hk_mv_usd
    total_equity_hkd = total_equity_usd * usd_hkd_rate
    invested_usd = us_mv_usd + hk_mv_usd

    return PortfolioSummaryResponse(
        usd_hkd_rate=usd_hkd_rate,
        cash_usd=round(cash_usd, 2),
        cash_hkd=round(cash_hkd, 2),
        total_equity_usd=round(total_equity_usd, 2),
        total_equity_hkd=round(total_equity_hkd, 2),
        total_unrealized_pnl_usd=round(total_unrealized_usd, 2),
        total_unrealized_pnl_pct=round((total_unrealized_usd / total_cost_usd) * 100.0, 2) if total_cost_usd > 0 else 0.0,
        portfolio_heat_usd=round(heat_usd, 2),
        portfolio_heat_pct=round((heat_usd / total_equity_usd) * 100.0, 2) if total_equity_usd > 0 else 0.0,
        us_exposure_pct=round((us_mv_usd / invested_usd) * 100.0, 1) if invested_usd > 0 else 0.0,
        hk_exposure_pct=round((hk_mv_usd / invested_usd) * 100.0, 1) if invested_usd > 0 else 0.0,
        positions=positions,
    )
