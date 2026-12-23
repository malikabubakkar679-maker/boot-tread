import { GoogleGenAI } from '@google/genai';
import {
  ActionVerdict,
  IndicatorSummary,
  StructuredAISummary,
  TradingSignal,
} from '../../src/types/trading';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

export function isGeminiConfigured(): boolean {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  return Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');
}

export function buildAlgorithmicSummary(
  signal: TradingSignal,
  indicators: IndicatorSummary
): StructuredAISummary {
  const atr = indicators.atr14 ?? signal.currentPrice * 0.005;
  const distToSupport =
    indicators.nearestSupport !== null ? Math.abs(signal.currentPrice - indicators.nearestSupport) : null;
  const distToResistance =
    indicators.nearestResistance !== null
      ? Math.abs(indicators.nearestResistance - signal.currentPrice)
      : null;

  const priceDecimals = signal.currentPrice < 10 ? 5 : 2;
  const fmt = (n: number | null | undefined) =>
    n !== null && n !== undefined ? n.toFixed(priceDecimals) : 'N/A';

  const rsiText =
    indicators.rsi14 !== null ? `RSI(14) at ${indicators.rsi14.toFixed(1)}` : 'RSI(14) unavailable';
  const macdHistText =
    indicators.macdHistogram !== null
      ? `MACD histogram ${indicators.macdHistogram >= 0 ? '+' : ''}${indicators.macdHistogram.toFixed(priceDecimals === 5 ? 5 : 2)}`
      : 'MACD neutral';

  let marketRegime = `${indicators.trendDirection} structure`;
  if (indicators.ema9 !== null && indicators.ema21 !== null && indicators.ema50 !== null) {
    if (indicators.ema9 > indicators.ema21 && indicators.ema21 > indicators.ema50) {
      marketRegime = 'Bullish EMA alignment (9 > 21 > 50)';
    } else if (indicators.ema9 < indicators.ema21 && indicators.ema21 < indicators.ema50) {
      marketRegime = 'Bearish EMA alignment (9 < 21 < 50)';
    } else {
      marketRegime = 'Mixed / range-bound EMA structure';
    }
  }

  let actionVerdict: ActionVerdict = 'DO_NOT_TRADE';
  let headline = 'DO NOT TRADE — WAIT FOR CLEARER CONFLUENCE';
  let shouldTradeNowReason = `Mixed momentum on ${signal.symbol} (${signal.timeframe}) with alignment score ${signal.modelConfidenceScore}/100. Stay flat until trend, RSI, and MACD align.`;

  const keyRisks: string[] = [];
  const executionChecklist: string[] = [];

  if (signal.direction === 'UP / BUY') {
    const tightToResistance = distToResistance !== null && distToResistance < atr * 0.45;
    if (tightToResistance) {
      keyRisks.push(
        `Price is within ${(distToResistance! / Math.max(atr, 1e-9)).toFixed(2)}x ATR of nearest resistance (${fmt(indicators.nearestResistance)}).`
      );
    }
    actionVerdict = 'TRADE_NOW_BUY';
    headline = `TRADE NOW — BUY (${signal.symbol})`;
    shouldTradeNowReason = `Bullish confluence across ${marketRegime.toLowerCase()}, ${rsiText}, and ${macdHistText} gives a ${signal.modelConfidenceScore}/100 alignment score on ${signal.timeframe}.`;
    executionChecklist.push(
      `Reference entry near ${fmt(signal.entryReferencePrice ?? signal.currentPrice)}`,
      signal.invalidationLevel !== null
        ? `Hard invalidation / stop reference at ${fmt(signal.invalidationLevel)}`
        : 'Define strict stop-loss before entry',
      `Evaluate setup over ${signal.horizonBars} ${signal.timeframe} bars (${signal.dataFreshness} feed)`
    );
  } else if (signal.direction === 'DOWN / SELL') {
    const tightToSupport = distToSupport !== null && distToSupport < atr * 0.45;
    if (tightToSupport) {
      keyRisks.push(
        `Price is within ${(distToSupport! / Math.max(atr, 1e-9)).toFixed(2)}x ATR of nearest support (${fmt(indicators.nearestSupport)}).`
      );
    }
    actionVerdict = 'TRADE_NOW_SELL';
    headline = `TRADE NOW — SELL (${signal.symbol})`;
    shouldTradeNowReason = `Bearish confluence across ${marketRegime.toLowerCase()}, ${rsiText}, and ${macdHistText} gives a ${signal.modelConfidenceScore}/100 alignment score on ${signal.timeframe}.`;
    executionChecklist.push(
      `Reference short entry near ${fmt(signal.entryReferencePrice ?? signal.currentPrice)}`,
      signal.invalidationLevel !== null
        ? `Hard invalidation / stop reference at ${fmt(signal.invalidationLevel)}`
        : 'Define strict stop-loss before entry',
      `Evaluate setup over ${signal.horizonBars} ${signal.timeframe} bars (${signal.dataFreshness} feed)`
    );
  } else {
    actionVerdict = 'DO_NOT_TRADE';
    headline = `DO NOT TRADE — WAIT (${signal.symbol})`;
    shouldTradeNowReason = `Conditions on ${signal.symbol} (${signal.timeframe}) do not meet the ${signal.strategyConfig.sensitivity} entry threshold (composite score ${signal.compositeScore}, confidence ${signal.modelConfidenceScore}/100). Capital preservation is favored.`;
    executionChecklist.push(
      'Stay out of new directional entries on this bar',
      `Watch ${fmt(indicators.nearestSupport)} support and ${fmt(indicators.nearestResistance)} resistance for breakout or pullback`,
      'Re-run signal check on next closed candle'
    );
  }

  if (indicators.rsi14 !== null && indicators.rsi14 >= 68) {
    keyRisks.push(`RSI(14) at ${indicators.rsi14.toFixed(1)} indicates elevated overbought extension.`);
  } else if (indicators.rsi14 !== null && indicators.rsi14 <= 32) {
    keyRisks.push(`RSI(14) at ${indicators.rsi14.toFixed(1)} indicates stretched oversold conditions.`);
  }

  if (!indicators.volumeAvailable) {
    keyRisks.push('Exchange volume feed is unavailable for this instrument; breakout conviction cannot be volume-confirmed.');
  }

  if (keyRisks.length === 0) {
    keyRisks.push(
      'Technical alignment is heuristic only; sudden macro/news volatility can invalidate technical levels.'
    );
  }

  return {
    actionVerdict,
    headline,
    shouldTradeNowReason,
    marketRegime,
    keyRisks,
    executionChecklist,
    source: 'algorithmic',
  };
}

const SUMMARY_SCHEMA = {
  type: 'object',
  properties: {
    headline: { type: 'string' },
    shouldTradeNowReason: { type: 'string' },
    marketRegime: { type: 'string' },
    keyRisks: { type: 'array', items: { type: 'string' } },
    executionChecklist: { type: 'array', items: { type: 'string' } },
  },
  required: ['headline', 'shouldTradeNowReason', 'marketRegime', 'keyRisks', 'executionChecklist'],
};

export async function summarizeSignalDecision(
  signal: TradingSignal,
  indicators: IndicatorSummary
): Promise<{
  summary: StructuredAISummary;
  commentaryText: string | null;
  commentarySource: 'gemini' | 'deterministic';
}> {
  const algorithmic = buildAlgorithmicSummary(signal, indicators);
  const ai = getGeminiClient();
  if (!ai) {
    return {
      summary: algorithmic,
      commentaryText: algorithmic.shouldTradeNowReason,
      commentarySource: 'deterministic',
    };
  }

  const prompt = [
    `Asset: ${signal.symbol} (${signal.timeframe})`,
    `Computed Direction: ${signal.direction}`,
    `Action Verdict (FIXED - DO NOT CHANGE): ${algorithmic.actionVerdict}`,
    `Current Price: ${signal.currentPrice}`,
    `Entry Reference: ${signal.entryReferencePrice ?? 'N/A (WAIT)'}`,
    `Invalidation Level: ${signal.invalidationLevel ?? 'N/A'}`,
    `Model Alignment Score: ${signal.modelConfidenceScore}/100 (composite ${signal.compositeScore})`,
    `Indicators: EMA9=${indicators.ema9?.toFixed(4) ?? 'N/A'}, EMA21=${indicators.ema21?.toFixed(4) ?? 'N/A'}, EMA50=${indicators.ema50?.toFixed(4) ?? 'N/A'}, RSI14=${indicators.rsi14?.toFixed(2) ?? 'N/A'}, MACD=${indicators.macdLine?.toFixed(5) ?? 'N/A'}, Signal=${indicators.macdSignal?.toFixed(5) ?? 'N/A'}, ATR14=${indicators.atr14?.toFixed(4) ?? 'N/A'}, Trend=${indicators.trendDirection}`,
    `Support=${indicators.nearestSupport ?? 'N/A'}, Resistance=${indicators.nearestResistance ?? 'N/A'}`,
    `Factors: ${signal.factors.map((f) => `${f.name}: ${f.bias} (${f.detail})`).join(' | ')}`,
  ].join('\n');

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);

    const interaction = await Promise.race([
      ai.interactions.create({
        model: 'gemini-helium',
        system_instruction:
          'You are a concise quantitative trading desk analyst. Summarize ONLY the exact computed indicator values and signal provided to advise whether the trader should execute now or wait. Never invent prices, win rates, or 100% guarantees. Keep every string concise and grounded in the numbers.',
        input: prompt,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: SUMMARY_SCHEMA,
        },
      }),
      new Promise<never>((_, reject) => {
        controller.signal.addEventListener('abort', () =>
          reject(new Error('Gemini summarization timeout'))
        );
      }),
    ]);

    clearTimeout(timer);

    const raw = interaction.output_text?.trim();
    if (!raw) {
      return {
        summary: algorithmic,
        commentaryText: algorithmic.shouldTradeNowReason,
        commentarySource: 'deterministic',
      };
    }

    const parsed = JSON.parse(raw) as Partial<StructuredAISummary>;
    if (
      typeof parsed.headline === 'string' &&
      parsed.headline.trim().length > 0 &&
      typeof parsed.shouldTradeNowReason === 'string' &&
      parsed.shouldTradeNowReason.trim().length > 0
    ) {
      const merged: StructuredAISummary = {
        actionVerdict: algorithmic.actionVerdict,
        headline: parsed.headline.trim(),
        shouldTradeNowReason: parsed.shouldTradeNowReason.trim(),
        marketRegime:
          typeof parsed.marketRegime === 'string' && parsed.marketRegime.trim().length > 0
            ? parsed.marketRegime.trim()
            : algorithmic.marketRegime,
        keyRisks:
          Array.isArray(parsed.keyRisks) && parsed.keyRisks.length > 0
            ? parsed.keyRisks.map((s) => String(s)).slice(0, 3)
            : algorithmic.keyRisks,
        executionChecklist:
          Array.isArray(parsed.executionChecklist) && parsed.executionChecklist.length > 0
            ? parsed.executionChecklist.map((s) => String(s)).slice(0, 3)
            : algorithmic.executionChecklist,
        source: 'gemini',
      };

      return {
        summary: merged,
        commentaryText: merged.shouldTradeNowReason,
        commentarySource: 'gemini',
      };
    }

    return {
      summary: algorithmic,
      commentaryText: algorithmic.shouldTradeNowReason,
      commentarySource: 'deterministic',
    };
  } catch {
    return {
      summary: algorithmic,
      commentaryText: algorithmic.shouldTradeNowReason,
      commentarySource: 'deterministic',
    };
  }
}
