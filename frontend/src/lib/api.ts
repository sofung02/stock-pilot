import type {
  AIChatResponse,
  AlertEvent,
  AlertRule,
  Bar,
  DecisionCard,
  PortfolioSummary,
  ProviderHealth,
  Quote,
  ScannerRow,
  TerminalBundle,
  TradeRecord,
  WatchlistRow,
} from "./types";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

async function fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
    cache: "no-store",
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(errText || `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getProvidersHealth: () => fetchJson<ProviderHealth[]>("/api/providers/health"),
  getMarketPulse: () => fetchJson<{ benchmarks: Quote[]; usd_hkd_rate: number }>("/api/market/pulse"),
  getTerminalBundle: (
    symbol: string,
    interval: "15m" | "1h" | "1d" | "1wk" = "1d",
    mode: "trading" | "investing" = "trading"
  ) =>
    fetchJson<TerminalBundle>(
      `/api/terminal/${encodeURIComponent(symbol)}?interval=${interval}&mode=${mode}`
    ),
  getScanner: (market: "ALL" | "US" | "HK" = "ALL", setup = "ALL") =>
    fetchJson<ScannerRow[]>(`/api/scanner?market=${market}&setup=${setup}`),
  askAI: (payload: { symbol: string; question: string; lang: "en" | "zh"; mode: "trading" | "investing" }) =>
    fetchJson<AIChatResponse>("/api/ai/chat", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getWatchlist: () => fetchJson<WatchlistRow[]>("/api/watchlist"),
  addToWatchlist: (symbol: string, group_name = "Core") =>
    fetchJson<{ status: string; symbol: string }>("/api/watchlist", {
      method: "POST",
      body: JSON.stringify({ symbol, group_name }),
    }),
  removeFromWatchlist: (symbol: string) =>
    fetchJson<{ status: string }>(`/api/watchlist/${encodeURIComponent(symbol)}`, { method: "DELETE" }),
  getBars: (symbol: string, interval: "15m" | "1h" | "1d" | "1wk" = "1d") =>
    fetchJson<Bar[]>(`/api/bars/${encodeURIComponent(symbol)}?interval=${interval}`),
  getDecisionCard: (symbol: string, mode: "trading" | "investing" = "trading") =>
    fetchJson<DecisionCard>(`/api/decision/${encodeURIComponent(symbol)}?mode=${mode}`),
  getPortfolio: () => fetchJson<PortfolioSummary>("/api/portfolio"),
  getTrades: () => fetchJson<TradeRecord[]>("/api/portfolio/trades"),
  placePaperOrder: (payload: {
    symbol: string;
    side: "BUY" | "SELL";
    quantity: number;
    price?: number;
    stop_loss?: number;
    take_profit?: number;
    notes?: string;
  }) =>
    fetchJson<TradeRecord>("/api/portfolio/orders", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getAlertRules: () => fetchJson<AlertRule[]>("/api/alerts/rules"),
  createAlertRule: (payload: {
    symbol: string;
    rule_type: string;
    threshold: number;
    channels: string[];
    cooldown_minutes?: number;
  }) =>
    fetchJson<AlertRule>("/api/alerts/rules", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  deleteAlertRule: (id: number) => fetchJson<{ status: string }>(`/api/alerts/rules/${id}`, { method: "DELETE" }),
  getAlertEvents: () => fetchJson<AlertEvent[]>("/api/alerts/events"),
  evaluateAlerts: () => fetchJson<{ triggered: number }>("/api/alerts/evaluate", { method: "POST" }),
  sendTestAlert: (channel: "telegram" | "discord" | "wecom" | "whatsapp") =>
    fetchJson<{ channel: string; delivered: boolean; detail: string }>("/api/alerts/test", {
      method: "POST",
      body: JSON.stringify({ channel }),
    }),
  getSettings: () => fetchJson<Record<string, unknown>>("/api/settings"),
  updateSettings: (payload: Record<string, unknown>) =>
    fetchJson<{ status: string }>("/api/settings", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
};
