import { GoogleGenAI } from '@google/genai';
import { IndicatorSummary, TradingSignal } from '../../src/types/trading';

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

export async function generateGroundedCommentary(
  signal: TradingSignal,
  indicators: IndicatorSummary
): Promise<{ text: string | null; source: 'gemini' | 'deterministic' }> {
  const ai = getGeminiClient();
  if (!ai) {
    return { text: null, source: 'deterministic' };
  }

  const prompt = [
    `Asset: ${signal.symbol} (${signal.timeframe})`,
    `Signal Direction: ${signal.direction}`,
    `Current Price: ${signal.currentPrice}`,
    `Entry Reference: ${signal.entryReferencePrice ?? 'N/A (WAIT)'}`,
    `Invalidation Level: ${signal.invalidationLevel ?? 'N/A'}`,
    `Model Alignment Score: ${signal.modelConfidenceScore}/100 (composite ${signal.compositeScore})`,
    `Indicators: EMA9=${indicators.ema9?.toFixed(4)}, EMA21=${indicators.ema21?.toFixed(4)}, EMA50=${indicators.ema50?.toFixed(4)}, RSI14=${indicators.rsi14?.toFixed(2)}, MACD=${indicators.macdLine?.toFixed(5)}, Signal=${indicators.macdSignal?.toFixed(5)}, ATR14=${indicators.atr14?.toFixed(4)}, Trend=${indicators.trendDirection}`,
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
          'You are a concise quantitative market analyst. Summarize ONLY the exact indicator values and signal provided. Never invent prices, probabilities, win rates, or guarantees. Keep your summary to 2-3 objective sentences highlighting key confirmation and risk factors.',
        input: prompt,
        store: false,
      }),
      new Promise<never>((_, reject) => {
        controller.signal.addEventListener('abort', () =>
          reject(new Error('Gemini commentary timeout'))
        );
      }),
    ]);

    clearTimeout(timer);

    const text = interaction.output_text?.trim();
    if (text && text.length > 0) {
      return { text, source: 'gemini' };
    }
    return { text: null, source: 'deterministic' };
  } catch {
    return { text: null, source: 'deterministic' };
  }
}
