"use client";

import { useEffect, useState } from "react";
import { Bell, CheckCircle2, Play, Send, Trash2 } from "lucide-react";
import { useApp } from "@/i18n/AppContext";
import { api } from "@/lib/api";
import type { AlertRule, ProviderHealth } from "@/lib/types";

export default function SettingsPage() {
  const { t } = useApp();
  const [providers, setProviders] = useState<ProviderHealth[]>([]);
  const [rules, setRules] = useState<AlertRule[]>([]);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [telegramToken, setTelegramToken] = useState("");
  const [telegramChatId, setTelegramChatId] = useState("");
  const [discordWebhook, setDiscordWebhook] = useState("");
  const [wecomWebhook, setWecomWebhook] = useState("");
  const [whatsappWebhook, setWhatsappWebhook] = useState("");

  const [llmProvider, setLlmProvider] = useState("gemini");
  const [llmModel, setLlmModel] = useState("gemini-2.5-flash");
  const [llmApiKey, setLlmApiKey] = useState("");

  const load = async () => {
    const [p, r] = await Promise.all([api.getProvidersHealth(), api.getAlertRules()]);
    setProviders(p);
    setRules(r);
  };

  useEffect(() => {
    load();
  }, []);

  const flash = (msg: string) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(null), 4000);
  };

  const handleSaveChannels = async (e: React.FormEvent) => {
    e.preventDefault();
    const llmPayload: Record<string, string | undefined> = {
      llm_provider: llmProvider,
      llm_model: llmModel,
    };
    if (llmApiKey) {
      if (llmProvider === "gemini") llmPayload.gemini_api_key = llmApiKey;
      else if (llmProvider === "openai") llmPayload.openai_api_key = llmApiKey;
      else if (llmProvider === "anthropic") llmPayload.anthropic_api_key = llmApiKey;
      else if (llmProvider === "ollama") llmPayload.ollama_base_url = llmApiKey;
    }
    await api.updateSettings({
      telegram_bot_token: telegramToken || undefined,
      telegram_chat_id: telegramChatId || undefined,
      discord_webhook_url: discordWebhook || undefined,
      wecom_webhook_url: wecomWebhook || undefined,
      whatsapp_webhook_url: whatsappWebhook || undefined,
      ...llmPayload,
    });
    flash(t("Settings & AI provider updated.", "系統與 AI 引擎設定已更新。"));
  };

  const handleTest = async (channel: "telegram" | "discord" | "wecom" | "whatsapp") => {
    const res = await api.sendTestAlert(channel);
    flash(`${channel.toUpperCase()}: ${res.detail}`);
  };

  const handleEvaluateNow = async () => {
    const res = await api.evaluateAlerts();
    flash(t(`Evaluated all rules — ${res.triggered} triggered.`, `已完成規則掃描，共觸發 ${res.triggered} 條預警。`));
  };

  const handleDeleteRule = async (id: number) => {
    await api.deleteAlertRule(id);
    setRules((prev) => prev.filter((r) => r.id !== id));
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-6 space-y-6">
      {statusMsg && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-sm shadow-lg">
          <CheckCircle2 className="w-4 h-4" />
          {statusMsg}
        </div>
      )}

      <div>
        <h1 className="text-xl font-bold">{t("Broker Connections, Alerts & Settings", "券商連線、預警與系統設定")}</h1>
        <p className="text-xs text-slate-400">
          {t("Monitor Futu OpenD / IBKR Gateway status and configure Telegram / Discord / WeCom / WhatsApp alerts.", "監控富途 OpenD 與盈透 IBKR 連線狀態，並設定多渠道交易預警。")}
        </p>
      </div>

      {/* Provider Health Cards */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {providers.map((p) => (
          <div
            key={p.name}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121826] p-4 space-y-2"
          >
            <div className="flex items-center justify-between">
              <span className="font-bold uppercase tracking-wide text-sm">{p.name}</span>
              <span
                className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                  p.connected
                    ? p.mode === "realtime"
                      ? "bg-emerald-500/20 text-emerald-400"
                      : "bg-amber-500/20 text-amber-400"
                    : "bg-slate-200 dark:bg-slate-800 text-slate-400"
                }`}
              >
                {p.mode.toUpperCase()}
              </span>
            </div>
            <p className="text-xs text-slate-400">{p.detail}</p>
            {p.latency_ms !== null && (
              <div className="text-[11px] text-slate-500 tabular-nums">Latency: {p.latency_ms} ms</div>
            )}
          </div>
        ))}
      </section>

      {/* Notification Channels */}
      <form
        onSubmit={handleSaveChannels}
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121826] p-5 space-y-4"
      >
        <h2 className="text-sm font-bold flex items-center gap-2">
          <Bell className="w-4 h-4 text-amber-400" />
          {t("Notification Channels", "預警推送渠道")}
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <label className="space-y-1">
            <span className="text-slate-400">Telegram Bot Token</span>
            <input
              type="password"
              value={telegramToken}
              onChange={(e) => setTelegramToken(e.target.value)}
              placeholder="123456:ABC-DEF..."
              className="w-full px-3 py-2 rounded-lg bg-slate-100 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-700"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Telegram Chat ID</span>
            <input
              value={telegramChatId}
              onChange={(e) => setTelegramChatId(e.target.value)}
              placeholder="-100123456789"
              className="w-full px-3 py-2 rounded-lg bg-slate-100 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-700"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Discord Webhook URL</span>
            <input
              value={discordWebhook}
              onChange={(e) => setDiscordWebhook(e.target.value)}
              placeholder="https://discord.com/api/webhooks/..."
              className="w-full px-3 py-2 rounded-lg bg-slate-100 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-700"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">{t("WeCom (企業微信) Webhook URL", "企業微信群機械人 Webhook")}</span>
            <input
              value={wecomWebhook}
              onChange={(e) => setWecomWebhook(e.target.value)}
              placeholder="https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=..."
              className="w-full px-3 py-2 rounded-lg bg-slate-100 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-700"
            />
          </label>
          <label className="space-y-1 md:col-span-2">
            <span className="text-slate-400">WhatsApp Webhook URL (WAHA / Twilio / Custom)</span>
            <input
              value={whatsappWebhook}
              onChange={(e) => setWhatsappWebhook(e.target.value)}
              placeholder="https://your-whatsapp-gateway/send"
              className="w-full px-3 py-2 rounded-lg bg-slate-100 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-700"
            />
          </label>
        </div>

        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-400">
            {t("AI Trading Analyst (LLM Backend)", "AI 交易分析師（LLM 引擎設定）")}
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-slate-400">{t("Provider", "供應商")}</span>
              <select
                value={llmProvider}
                onChange={(e) => setLlmProvider(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-100 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-700"
              >
                <option value="gemini">Google Gemini</option>
                <option value="openai">OpenAI</option>
                <option value="anthropic">Anthropic Claude</option>
                <option value="ollama">Local Ollama</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">{t("Model Name", "模型名稱")}</span>
              <input
                value={llmModel}
                onChange={(e) => setLlmModel(e.target.value)}
                placeholder="gemini-2.5-flash / gpt-4o-mini"
                className="w-full px-3 py-2 rounded-lg bg-slate-100 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-700"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">
                {llmProvider === "ollama" ? "Ollama Base URL" : t("API Key", "API 金鑰")}
              </span>
              <input
                type={llmProvider === "ollama" ? "text" : "password"}
                value={llmApiKey}
                onChange={(e) => setLlmApiKey(e.target.value)}
                placeholder={llmProvider === "ollama" ? "http://localhost:11434" : "Paste API key..."}
                className="w-full px-3 py-2 rounded-lg bg-slate-100 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-700"
              />
            </label>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <div className="flex flex-wrap gap-2">
            {(["telegram", "discord", "wecom", "whatsapp"] as const).map((ch) => (
              <button
                type="button"
                key={ch}
                onClick={() => handleTest(ch)}
                className="inline-flex items-center gap-1 text-xs px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Send className="w-3 h-3" />
                {t(`Test ${ch}`, `測試 ${ch}`)}
              </button>
            ))}
          </div>
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold"
          >
            {t("Save Channel Config", "儲存渠道設定")}
          </button>
        </div>
      </form>

      {/* Active Alert Rules */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121826] overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 className="text-sm font-bold">{t("Active Alert Rules", "運行中的預警規則")}</h2>
          <button
            onClick={handleEvaluateNow}
            className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold"
          >
            <Play className="w-3.5 h-3.5" />
            {t("Run Rule Scan Now", "立即掃描規則")}
          </button>
        </div>
        {rules.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">
            {t("No alert rules yet. Create one from any stock's deep-dive page.", "暫無預警規則，請於任意股票詳情頁建立。")}
          </div>
        ) : (
          <table className="w-full text-xs">
            <thead className="text-slate-400 bg-slate-50 dark:bg-[#0B0F17]/60 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="text-left px-4 py-2.5">{t("Symbol", "代號")}</th>
                <th className="text-left px-3 py-2.5">{t("Condition", "觸發條件")}</th>
                <th className="text-right px-3 py-2.5">{t("Threshold", "閾值")}</th>
                <th className="text-left px-3 py-2.5">{t("Channels", "推送渠道")}</th>
                <th className="px-3 py-2.5" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800/60">
              {rules.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-3 font-bold">{r.symbol}</td>
                  <td className="px-3 py-3">{r.rule_type}</td>
                  <td className="text-right px-3 py-3 tabular-nums">{r.threshold}</td>
                  <td className="px-3 py-3 text-slate-400">{r.channels.join(", ")}</td>
                  <td className="px-3 py-3 text-right">
                    <button onClick={() => handleDeleteRule(r.id)} className="text-slate-400 hover:text-rose-400">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
