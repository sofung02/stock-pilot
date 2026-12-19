import httpx

from app.core.config import Settings
from app.models.schemas import (
    AIChatResponse,
    DecisionCardResponse,
    FundamentalSnapshot,
    MtfSignalSchema,
    NewsItemResponse,
)


class AIAnalystService:
    """Provider-agnostic AI Trading Analyst (Gemini, OpenAI, Anthropic, Ollama) with grounded fallback."""

    def __init__(self, settings: Settings) -> None:
        self.provider = settings.llm_provider
        self.model = settings.llm_model
        self.gemini_api_key = settings.gemini_api_key
        self.openai_api_key = settings.openai_api_key
        self.anthropic_api_key = settings.anthropic_api_key
        self.ollama_base_url = settings.ollama_base_url

    def update_config(
        self,
        provider: str | None = None,
        model: str | None = None,
        gemini_api_key: str | None = None,
        openai_api_key: str | None = None,
        anthropic_api_key: str | None = None,
        ollama_base_url: str | None = None,
    ) -> None:
        if provider:
            self.provider = provider.lower()
        if model:
            self.model = model
        if gemini_api_key is not None:
            self.gemini_api_key = gemini_api_key
        if openai_api_key is not None:
            self.openai_api_key = openai_api_key
        if anthropic_api_key is not None:
            self.anthropic_api_key = anthropic_api_key
        if ollama_base_url is not None:
            self.ollama_base_url = ollama_base_url

    def _build_context_prompt(
        self,
        question: str,
        lang: str,
        card: DecisionCardResponse,
        fund: FundamentalSnapshot,
        mtf: list[MtfSignalSchema],
        news: list[NewsItemResponse],
    ) -> str:
        mtf_str = ", ".join(f"{m.label}:{m.signal} (RSI {m.rsi14})" for m in mtf)
        news_str = "; ".join(f"[{n.sentiment}] {n.title}" for n in news[:4])
        lang_instr = "Respond in Traditional Chinese (繁體中文)." if lang == "zh" else "Respond in concise English."
        return (
            f"You are StockPilot AI Trading Analyst for US & HKEX stocks. {lang_instr}\n"
            f"Be direct, actionable, and cite exact numbers below. Include risk/invalidation.\n\n"
            f"Ticker: {card.symbol} ({card.quote.name_en} / {card.quote.name_zh})\n"
            f"Price: {card.quote.price} {card.quote.currency} ({card.quote.change_pct:+.2f}%), Board Lot: {card.quote.lot_size}\n"
            f"Decision Score ({card.mode}): {card.total_score}/100 ({card.bias}) | Tech {card.tech_score}, Fund {card.fund_score}, Sent {card.sentiment_score}\n"
            f"Indicators: EMA20={card.technicals.ema20}, EMA50={card.technicals.ema50}, RSI14={card.technicals.rsi14}, MACD_Hist={card.technicals.macd_hist}, ATR14={card.technicals.atr14}, VolRatio={card.technicals.volume_ratio}x\n"
            f"Multi-Timeframe Matrix: {mtf_str}\n"
            f"ATR Trade Plan: Entry {card.trade_plan.entry_price}, Stop {card.trade_plan.stop_loss}, T1 {card.trade_plan.target_1}, T2 {card.trade_plan.target_2}, Suggested Size {card.trade_plan.suggested_shares} sh\n"
            f"Fundamentals: MktCap={fund.market_cap_b}B, P/E={fund.pe_ttm}, FwdPE={fund.forward_pe}, RevGrowth={fund.rev_growth_pct}%, GrossMargin={fund.gross_margin_pct}%, DivYield={fund.dividend_yield_pct}%, NextEarnings={fund.next_earnings_date}\n"
            f"Recent News: {news_str}\n\n"
            f"User Question: {question}"
        )

    def _grounded_fallback_answer(
        self,
        question: str,
        lang: str,
        card: DecisionCardResponse,
        fund: FundamentalSnapshot,
        mtf: list[MtfSignalSchema],
    ) -> str:
        q = card.quote
        t = card.technicals
        p = card.trade_plan
        bullish_tfs = [m.label for m in mtf if "BUY" in m.signal]
        bearish_tfs = [m.label for m in mtf if "SELL" in m.signal]

        if lang == "zh":
            return (
                f"**{q.symbol} ({q.name_zh}) 即時分析結論（{card.bias.replace('_', ' ')} · {round(card.total_score)}/100）**\n\n"
                f"• **多週期共振**：{len(bullish_tfs)}/{len(mtf)} 個週期偏多（{', '.join(bullish_tfs) or '無'}）；"
                f"偏空週期：{', '.join(bearish_tfs) or '無'}。\n"
                f"• **技術位置**：現價 `{q.price} {q.currency}`，EMA20 `{t.ema20}` / EMA50 `{t.ema50}`，RSI(14) `{t.rsi14}`。\n"
                f"• **估值與基本面**：市盈率 P/E `{fund.pe_ttm or '-'}`，營收增長 `{fund.rev_growth_pct or '-'}%`，下次財報 `{fund.next_earnings_date or '待定'}`。\n"
                f"• **建議風控計劃**：參考入場 `{p.entry_price}`｜止損 `{p.stop_loss}`｜目標 `{p.target_1}` / `{p.target_2}`｜建議倉位 `{p.suggested_shares}` 股"
                f"{f'（{p.suggested_lots} 手）' if p.lot_size > 1 else ''}。\n\n"
                f"_提示：目前使用內建量化規則引擎回覆。於「設定」填入 Gemini / OpenAI / Anthropic API Key 即可啟用深度 LLM 對話。_"
            )

        return (
            f"**{q.symbol} ({q.name_en}) Actionable Take ({card.bias.replace('_', ' ')} · {round(card.total_score)}/100)**\n\n"
            f"• **Multi-Timeframe Alignment**: {len(bullish_tfs)}/{len(mtf)} timeframes bullish ({', '.join(bullish_tfs) or 'none'}); "
            f"bearish: {', '.join(bearish_tfs) or 'none'}.\n"
            f"• **Technical Context**: Trading at `{q.price} {q.currency}` vs EMA20 `{t.ema20}` / EMA50 `{t.ema50}`, RSI(14) `{t.rsi14}`.\n"
            f"• **Valuation & Catalyst**: P/E `{fund.pe_ttm or '-'}`, Rev Growth `{fund.rev_growth_pct or '-'}%`, Next Earnings `{fund.next_earnings_date or 'TBD'}`.\n"
            f"• **Risk-Defined Plan**: Entry `{p.entry_price}` | Stop `{p.stop_loss}` | Targets `{p.target_1}` / `{p.target_2}` | Size `{p.suggested_shares}` sh"
            f"{f' ({p.suggested_lots} lots)' if p.lot_size > 1 else ''}.\n\n"
            f"_Note: Running built-in quant analyst fallback. Add a Gemini / OpenAI / Anthropic / Ollama key in Settings for live LLM reasoning._"
        )

    async def ask(
        self,
        question: str,
        lang: str,
        card: DecisionCardResponse,
        fund: FundamentalSnapshot,
        mtf: list[MtfSignalSchema],
        news: list[NewsItemResponse],
    ) -> AIChatResponse:
        prompt = self._build_context_prompt(question, lang, card, fund, mtf, news)

        try:
            async with httpx.AsyncClient(timeout=20.0) as client:
                if self.provider == "gemini" and self.gemini_api_key:
                    model_id = self.model.split("/")[-1] if "/" in self.model else (self.model or "gemini-2.5-flash")
                    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_id}:generateContent?key={self.gemini_api_key}"
                    resp = await client.post(url, json={"contents": [{"parts": [{"text": prompt}]}]})
                    if resp.is_success:
                        text = resp.json()["candidates"][0]["content"]["parts"][0]["text"]
                        return AIChatResponse(reply=text, provider="gemini", model=model_id)

                elif self.provider == "openai" and self.openai_api_key:
                    model_id = self.model.split("/")[-1] if "/" in self.model else (self.model or "gpt-4o-mini")
                    resp = await client.post(
                        "https://api.openai.com/v1/chat/completions",
                        headers={"Authorization": f"Bearer {self.openai_api_key}"},
                        json={"model": model_id, "messages": [{"role": "user", "content": prompt}]},
                    )
                    if resp.is_success:
                        text = resp.json()["choices"][0]["message"]["content"]
                        return AIChatResponse(reply=text, provider="openai", model=model_id)

                elif self.provider == "anthropic" and self.anthropic_api_key:
                    model_id = self.model.split("/")[-1] if "/" in self.model else (self.model or "claude-3-5-sonnet-latest")
                    resp = await client.post(
                        "https://api.anthropic.com/v1/messages",
                        headers={
                            "x-api-key": self.anthropic_api_key,
                            "anthropic-version": "2023-06-01",
                        },
                        json={"model": model_id, "max_tokens": 600, "messages": [{"role": "user", "content": prompt}]},
                    )
                    if resp.is_success:
                        text = resp.json()["content"][0]["text"]
                        return AIChatResponse(reply=text, provider="anthropic", model=model_id)

                elif self.provider == "ollama" and self.ollama_base_url:
                    model_id = self.model or "llama3.1"
                    resp = await client.post(
                        f"{self.ollama_base_url.rstrip('/')}/api/generate",
                        json={"model": model_id, "prompt": prompt, "stream": False},
                    )
                    if resp.is_success:
                        text = resp.json().get("response", "")
                        if text:
                            return AIChatResponse(reply=text, provider="ollama", model=model_id)
        except Exception:
            pass

        return AIChatResponse(
            reply=self._grounded_fallback_answer(question, lang, card, fund, mtf),
            provider="quant-engine",
            model="grounded-local",
        )
