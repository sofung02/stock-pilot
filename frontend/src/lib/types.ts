export interface ProviderHealth {
  name: string;
  enabled: boolean;
  connected: boolean;
  latency_ms: number | null;
  mode: "realtime" | "delayed" | "synthetic" | "offline";
  detail: string;
}

export interface Quote {
  symbol: string;
  market: string;
  name_en: string;
  name_zh: string;
  sector: string;
  currency: string;
  lot_size: number;
  price: number;
  prev_close: number;
  change: number;
  change_pct: number;
  volume: number;
  high: number;
  low: number;
  provider: string;
  is_delayed: boolean;
  updated_at: string;
}

export interface Bar {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface TechnicalSummary {
  ema20: number | null;
  ema50: number | null;
  ema200: number | null;
  rsi14: number | null;
  macd: number | null;
  macd_signal: number | null;
  macd_hist: number | null;
  atr14: number | null;
  volume_ratio: number | null;
  high_52w: number | null;
  low_52w: number | null;
  trend_label: "bullish" | "neutral" | "bearish";
}

export interface TradePlan {
  entry_price: number;
  stop_loss: number;
  target_1: number;
  target_2: number;
  risk_per_share: number;
  reward_risk_1: number;
  reward_risk_2: number;
  suggested_shares: number;
  suggested_lots: number;
  lot_size: number;
  estimated_capital: number;
  capital_currency: string;
  account_risk_pct: number;
}

export interface DecisionCard {
  symbol: string;
  mode: "trading" | "investing";
  total_score: number;
  tech_score: number;
  fund_score: number;
  sentiment_score: number;
  bias: "STRONG_BUY" | "ACCUMULATE" | "HOLD" | "TRIM" | "AVOID";
  summary_en: string;
  summary_zh: string;
  bull_points_en: string[];
  bull_points_zh: string[];
  bear_points_en: string[];
  bear_points_zh: string[];
  technicals: TechnicalSummary;
  trade_plan: TradePlan;
  quote: Quote;
}

export interface WatchlistRow {
  symbol: string;
  group_name: string;
  notes: string;
  quote: Quote;
  trading_score: number;
  investing_score: number;
  bias: string;
  rsi14: number | null;
  sparkline: number[];
}

export interface ChartMarker {
  time: number;
  position: "belowBar" | "aboveBar";
  color: string;
  shape: "arrowUp" | "arrowDown";
  text: string;
}

export interface PriceLevel {
  price: number;
  kind: "support" | "resistance";
  label: string;
}

export interface MtfSignal {
  interval: string;
  label: string;
  signal: "STRONG_BUY" | "BUY" | "NEUTRAL" | "SELL" | "STRONG_SELL";
  rsi14: number | null;
  trend: "bullish" | "neutral" | "bearish";
  macd_positive: boolean;
}

export interface FundamentalSnapshot {
  symbol: string;
  market_cap_b: number | null;
  pe_ttm: number | null;
  forward_pe: number | null;
  pb_ratio: number | null;
  rev_growth_pct: number | null;
  gross_margin_pct: number | null;
  net_margin_pct: number | null;
  dividend_yield_pct: number | null;
  next_earnings_date: string | null;
  days_to_earnings: number | null;
  source: string;
}

export interface NewsItem {
  title: string;
  publisher: string;
  url: string;
  published_at: string;
  sentiment: "bullish" | "bearish" | "neutral";
  impact: "high" | "medium" | "low";
}

export interface TerminalBundle {
  symbol: string;
  interval: string;
  mode: "trading" | "investing";
  quote: Quote;
  bars: Bar[];
  markers: ChartMarker[];
  levels: PriceLevel[];
  mtf_matrix: MtfSignal[];
  decision: DecisionCard;
  fundamentals: FundamentalSnapshot;
  news: NewsItem[];
}

export interface ScannerRow {
  symbol: string;
  market: string;
  name_en: string;
  name_zh: string;
  sector: string;
  currency: string;
  price: number;
  change_pct: number;
  trading_score: number;
  bias: string;
  rsi14: number | null;
  volume_ratio: number | null;
  entry_price: number;
  stop_loss: number;
  target_1: number;
  setup_tags: string[];
  sparkline: number[];
}

export interface AIChatResponse {
  reply: string;
  provider: string;
  model: string;
}

export interface Position {
  symbol: string;
  market: string;
  name_en: string;
  name_zh: string;
  currency: string;
  lot_size: number;
  quantity: number;
  avg_cost: number;
  last_price: number;
  market_value: number;
  market_value_usd: number;
  unrealized_pnl: number;
  unrealized_pnl_pct: number;
  stop_loss: number | null;
  take_profit: number | null;
  risk_to_stop_usd: number;
  thesis: string;
}

export interface PortfolioSummary {
  usd_hkd_rate: number;
  cash_usd: number;
  cash_hkd: number;
  total_equity_usd: number;
  total_equity_hkd: number;
  total_unrealized_pnl_usd: number;
  total_unrealized_pnl_pct: number;
  portfolio_heat_usd: number;
  portfolio_heat_pct: number;
  us_exposure_pct: number;
  hk_exposure_pct: number;
  positions: Position[];
}

export interface TradeRecord {
  id: number;
  symbol: string;
  side: string;
  quantity: number;
  price: number;
  fee: number;
  currency: string;
  stop_loss: number | null;
  take_profit: number | null;
  notes: string;
  source: string;
  executed_at: string;
}

export interface AlertRule {
  id: number;
  symbol: string;
  rule_type: string;
  threshold: number;
  channels: string[];
  cooldown_minutes: number;
  is_active: boolean;
  last_triggered_at: string | null;
  created_at: string;
}

export interface AlertEvent {
  id: number;
  rule_id: number | null;
  symbol: string;
  rule_type: string;
  message_en: string;
  message_zh: string;
  price: number;
  delivered_channels: string[];
  triggered_at: string;
}
