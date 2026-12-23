import assert from 'node:assert/strict';
import test from 'node:test';
import { ASSETS, DEFAULT_STRATEGY_CONFIG } from '../config/assets';
import { Candle } from '../types/trading';
import { runWalkForwardBacktest } from './backtest';

const btc = ASSETS.find((a) => a.id === 'BTC-USD')!;

function generateSyntheticSeries(count: number): Candle[] {
  const start = 1_700_000_000_000;
  return Array.from({ length: count }, (_, i) => {
    // Oscillate smoothly between trend legs so multiple signals trigger
    const leg = Math.sin(i / 18) * 1800 + i * 25;
    const base = 40_000 + leg;
    return {
      time: start + i * 900_000,
      open: base - 10,
      high: base + 120,
      low: base - 120,
      close: base + 15,
      volume: 250,
    };
  });
}

test('runWalkForwardBacktest has zero look-ahead bias and deducts fees/slippage', () => {
  const fullSeries = generateSyntheticSeries(140);
  const truncated = fullSeries.slice(0, 100);

  const btFull = runWalkForwardBacktest({
    candles: fullSeries,
    asset: btc,
    timeframe: '15m',
    config: { ...DEFAULT_STRATEGY_CONFIG, sensitivity: 'aggressive', horizonBars: 4 },
    providerName: 'Test Feed',
  });

  const btTrunc = runWalkForwardBacktest({
    candles: truncated,
    asset: btc,
    timeframe: '15m',
    config: { ...DEFAULT_STRATEGY_CONFIG, sensitivity: 'aggressive', horizonBars: 4 },
    providerName: 'Test Feed',
  });

  assert.ok(btTrunc.sampleSize > 0);
  // First trade in truncated series must match the exact same entry/exit in full series (no look-ahead!)
  assert.deepEqual(btTrunc.trades[0], btFull.trades[0]);
  // Net return must be strictly less than gross return when fees/slippage > 0
  assert.ok(btFull.netReturnPct < btFull.grossReturnPct || btFull.sampleSize === 0);
  assert.ok(btFull.maxDrawdownPct >= 0);
});

test('runWalkForwardBacktest reports null winRate when insufficient history yields 0 trades', () => {
  const shortSeries = generateSyntheticSeries(20);
  const res = runWalkForwardBacktest({
    candles: shortSeries,
    asset: btc,
    timeframe: '15m',
    config: DEFAULT_STRATEGY_CONFIG,
    providerName: 'Test Feed',
  });
  assert.equal(res.sampleSize, 0);
  assert.equal(res.winRatePct, null);
});
