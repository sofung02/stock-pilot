import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.core.symbols import normalize_symbol, to_yahoo_symbol
from app.main import app
from app.models.schemas import BarResponse, QuoteResponse
from app.services.decision import build_decision_card
from app.services.indicators import compute_technicals
from datetime import datetime, timezone


def test_symbol_normalization() -> None:
    assert normalize_symbol("aapl") == "US.AAPL"
    assert normalize_symbol("US.NVDA") == "US.NVDA"
    assert normalize_symbol("700") == "HK.00700"
    assert normalize_symbol("0700.HK") == "HK.00700"
    assert normalize_symbol("HK.9988") == "HK.09988"
    assert to_yahoo_symbol("HK.00700") == "0700.HK"
    assert to_yahoo_symbol("US.AAPL") == "AAPL"


def test_decision_card_hk_board_lot_sizing() -> None:
    bars = [
        BarResponse(
            time=1_700_000_000 + i * 86400,
            open=400.0 + i * 0.4,
            high=404.0 + i * 0.4,
            low=397.0 + i * 0.4,
            close=402.0 + i * 0.4,
            volume=10_000_000 + i * 50_000,
        )
        for i in range(80)
    ]
    tech = compute_technicals(bars)
    assert tech.ema20 is not None
    assert tech.rsi14 is not None
    assert tech.trend_label == "bullish"

    quote = QuoteResponse(
        symbol="HK.00700",
        market="HK",
        name_en="Tencent Holdings",
        name_zh="騰訊控股",
        sector="Technology",
        currency="HKD",
        lot_size=100,
        price=bars[-1].close,
        prev_close=bars[-2].close,
        change=round(bars[-1].close - bars[-2].close, 2),
        change_pct=0.1,
        volume=bars[-1].volume,
        high=bars[-1].high,
        low=bars[-1].low,
        provider="test",
        is_delayed=False,
        updated_at=datetime.now(timezone.utc),
    )

    card = build_decision_card(quote, bars, "trading", Settings(), account_equity_usd=100_000.0)
    assert 0 <= card.total_score <= 100
    assert card.trade_plan.lot_size == 100
    assert card.trade_plan.suggested_shares % 100 == 0
    assert card.trade_plan.stop_loss < card.trade_plan.entry_price < card.trade_plan.target_1


def test_api_endpoints_and_paper_order() -> None:
    with TestClient(app) as client:
        r = client.get("/api/health")
        assert r.status_code == 200

        r = client.get("/api/providers/health")
        assert r.status_code == 200
        names = [p["name"] for p in r.json()]
        assert names == ["futu", "ibkr", "yahoo"]

        r = client.get("/api/decision/HK.00700?mode=trading")
        assert r.status_code == 200
        body = r.json()
        assert body["symbol"] == "HK.00700"
        assert body["trade_plan"]["lot_size"] == 100

        # Invalid HK board lot should fail with 400
        bad = client.post(
            "/api/portfolio/orders",
            json={"symbol": "HK.00700", "side": "BUY", "quantity": 50, "price": 400.0},
        )
        assert bad.status_code == 400

        # Valid HK board lot (100 shares) should succeed
        ok = client.post(
            "/api/portfolio/orders",
            json={"symbol": "HK.00700", "side": "BUY", "quantity": 100, "price": 400.0, "stop_loss": 370.0},
        )
        assert ok.status_code == 200
        assert ok.json()["currency"] == "HKD"

        port = client.get("/api/portfolio")
        assert port.status_code == 200
        assert any(p["symbol"] == "HK.00700" for p in port.json()["positions"])

        term = client.get("/api/terminal/HK.00700?interval=1d&mode=trading")
        assert term.status_code == 200
        tbody = term.json()
        assert tbody["symbol"] == "HK.00700"
        assert len(tbody["mtf_matrix"]) == 4
        assert tbody["fundamentals"]["symbol"] == "HK.00700"
        assert len(tbody["news"]) >= 1

        scan = client.get("/api/scanner?market=HK")
        assert scan.status_code == 200
        assert len(scan.json()) >= 5

        chat = client.post(
            "/api/ai/chat",
            json={"symbol": "HK.00700", "question": "Should I buy now?", "lang": "zh", "mode": "trading"},
        )
        assert chat.status_code == 200
        assert "HK.00700" in chat.json()["reply"]
