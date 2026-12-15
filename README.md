# StockPilot — US & HKEX Stock Monitoring & Trading Decision Platform

A self-hosted personal trading and investment intelligence terminal covering **US (NYSE/NASDAQ)** and **Hong Kong (HKEX)** stocks and ETFs, built with **Next.js (TypeScript)**, **Python (FastAPI)**, **PostgreSQL + TimescaleDB**, and **Redis**.

## Phase 1 Features (Implemented)

- **Pluggable Market Data Router**: Unified canonical ticker layer (`US.AAPL`, `HK.00700`) with adapters for **Futu / Moomoo OpenD**, **Interactive Brokers (IBKR TWS/Gateway)**, and **Yahoo Finance** fallback, automatic failover, and live provider health monitoring.
- **Unified Decision Card**: 0–100 composite conviction score with one-click **Trading vs. Investing** mode toggle, Technical / Fundamental / Sentiment sub-scores, ATR-based stop-loss & target zones, and **HKEX board-lot-aware** position sizing.
- **Interactive Financial Charts**: `TradingView Lightweight Charts` with candlestick bars, EMA 20/50 overlays, volume histogram, and multi-timeframe switching (`15m`, `1h`, `1D`, `1W`).
- **Multi-Currency Paper Portfolio**: `USD` and `HKD` cash & positions ledger, live `USD/HKD` conversion, HKEX board-lot validation, stop-loss / take-profit tracking, portfolio heat calculation, and CSV trade import.
- **Technical Alert Rules & Multi-Channel Notifications**: Price, RSI, EMA crossover, and volume surge rules with cooldown deduplication and pluggable dispatchers for **Telegram Bot**, **Discord**, **WeCom (企業微信)**, and **WhatsApp** webhooks.
- **Bilingual Dark-First Terminal**: Instant **English / 繁體中文** toggle, HKEX bilingual stock names (`00700.HK 騰訊控股`), Dark/Light theme toggle, and US (Green-Up) vs. HK (Red-Up) color convention toggle.

## Quick Start (Docker Compose)

```bash
cp .env.example .env
# Optionally enable Futu OpenD / IBKR / Telegram in .env
docker compose up --build
```

- **Frontend Terminal**: `http://localhost:3000`
- **Backend API & Docs**: `http://localhost:8000/docs`

## Local Development (Without Docker)

### Backend
```bash
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

### Frontend
```bash
cd frontend
npm install
npm run dev
```

## Connecting Futu OpenD & IBKR Gateway

When running in Docker, `backend` maps `host.docker.internal` to your host machine:
- **Futu / Moomoo OpenD**: Run OpenD on host port `11111` and set `FUTU_ENABLED=true`.
- **IBKR TWS / Gateway**: Enable API socket connections on port `4001` (Gateway) or `7497` (TWS paper) and set `IBKR_ENABLED=true`.
