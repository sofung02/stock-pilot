-- Enable TimescaleDB extension
CREATE EXTENSION IF NOT EXISTS timescaledb;

-- OHLCV time-series table
CREATE TABLE IF NOT EXISTS ohlcv_bars (
    time        TIMESTAMPTZ      NOT NULL,
    symbol      VARCHAR(32)      NOT NULL,
    interval    VARCHAR(16)      NOT NULL,
    open        DOUBLE PRECISION NOT NULL,
    high        DOUBLE PRECISION NOT NULL,
    low         DOUBLE PRECISION NOT NULL,
    close       DOUBLE PRECISION NOT NULL,
    volume      BIGINT           NOT NULL DEFAULT 0,
    turnover    DOUBLE PRECISION DEFAULT 0,
    PRIMARY KEY (time, symbol, interval)
);

SELECT create_hypertable('ohlcv_bars', 'time', if_not_exists => TRUE);
CREATE INDEX IF NOT EXISTS idx_ohlcv_symbol_interval_time ON ohlcv_bars (symbol, interval, time DESC);

-- Decision Score history hypertable
CREATE TABLE IF NOT EXISTS decision_score_history (
    time            TIMESTAMPTZ      NOT NULL,
    symbol          VARCHAR(32)      NOT NULL,
    mode            VARCHAR(16)      NOT NULL,
    total_score     DOUBLE PRECISION NOT NULL,
    tech_score      DOUBLE PRECISION NOT NULL,
    fund_score      DOUBLE PRECISION NOT NULL,
    sentiment_score DOUBLE PRECISION NOT NULL,
    PRIMARY KEY (time, symbol, mode)
);

SELECT create_hypertable('decision_score_history', 'time', if_not_exists => TRUE);
CREATE INDEX IF NOT EXISTS idx_decision_symbol_time ON decision_score_history (symbol, time DESC);
