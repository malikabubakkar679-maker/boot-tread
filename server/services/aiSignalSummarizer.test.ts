import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildAlgorithmicSummary } from './aiSignalSummarizer';
import { DEFAULT_STRATEGY_CONFIG } from '../../src/config/assets';
import { IndicatorSummary, TradingSignal } from '../../src/types/trading';

function makeSignal(direction: TradingSignal['direction'], score: number): TradingSignal {
  return {
    id: 'sig-test-1',
    assetId: 'BTC-USD',
    symbol: 'BTC/USD',
    timeframe: '15m',
    direction,
    currentPrice: 68500,
    entryReferencePrice: direction === 'WAIT / NO TRADE' ? null : 68500,
    invalidationLevel: direction === 'UP / BUY' ? 67900 : direction === 'DOWN / SELL' ? 69100 : null,
    modelConfidenceScore: score,
    compositeScore: direction === 'UP / BUY' ? 42 : direction === 'DOWN / SELL' ? -40 : 6,
    generatedAt: Date.now(),
    dataTimestamp: Date.now(),
    dataFreshness: 'LIVE',
    providerName: 'Kraken Spot REST',
    horizonBars: 5,
    evaluateAfter: Date.now() + 5 * 15 * 60_000,
    factors: [
      { name: 'Trend (EMA 9/21/50)', bias: 'BULLISH', scoreContribution: 25, detail: 'Aligned' },
    ],
    explanation: 'Test signal explanation.',
    aiCommentary: null,
    aiCommentarySource: 'deterministic',
    riskWarning: 'Risk warning.',
    strategyConfig: DEFAULT_STRATEGY_CONFIG,
  };
}

const baseIndicators: IndicatorSummary = {
  ema9: 68450,
  ema21: 68200,
  ema50: 67800,
  rsi14: 58.4,
  macdLine: 112.5,
  macdSignal: 94.2,
  macdHistogram: 18.3,
  atr14: 320,
  nearestSupport: 67950,
  nearestResistance: 69400,
  supports: [67950],
  resistances: [69400],
  trendDirection: 'BULLISH',
  volumeAvailable: true,
  latestVolume: 120.5,
};

describe('Backend AI Signal Summarizer (Algorithmic Decision)', () => {
  it('outputs TRADE_NOW_BUY when signal direction is UP / BUY', () => {
    const summary = buildAlgorithmicSummary(makeSignal('UP / BUY', 72), baseIndicators);
    assert.equal(summary.actionVerdict, 'TRADE_NOW_BUY');
    assert.ok(summary.headline.includes('TRADE NOW'));
    assert.ok(summary.executionChecklist.length >= 2);
  });

  it('outputs TRADE_NOW_SELL when signal direction is DOWN / SELL', () => {
    const summary = buildAlgorithmicSummary(makeSignal('DOWN / SELL', 68), {
      ...baseIndicators,
      ema9: 68100,
      ema21: 68350,
      ema50: 68700,
      trendDirection: 'BEARISH',
      macdHistogram: -15.4,
    });
    assert.equal(summary.actionVerdict, 'TRADE_NOW_SELL');
    assert.ok(summary.headline.includes('SELL'));
  });

  it('outputs DO_NOT_TRADE when signal direction is WAIT / NO TRADE', () => {
    const summary = buildAlgorithmicSummary(makeSignal('WAIT / NO TRADE', 28), baseIndicators);
    assert.equal(summary.actionVerdict, 'DO_NOT_TRADE');
    assert.ok(summary.headline.includes('DO NOT TRADE'));
  });
});
