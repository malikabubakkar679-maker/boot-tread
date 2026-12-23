import assert from 'node:assert/strict';
import test from 'node:test';
import { ASSETS, DEFAULT_STRATEGY_CONFIG } from '../config/assets';
import { Candle } from '../types/trading';
import { assessDataFreshness, evaluateStrategy } from './strategy';

const btc = ASSETS.find((a) => a.id === 'BTC-USD')!;
const otc = ASSETS.find((a) => a.id === 'EUR-USD-OTC')!;

function makeTrendCandles(count: number, direction: 'up' | 'down' | 'flat'): Candle[] {
  const start = 1_700_000_000_000;
  let price = 50000;
  return Array.from({ length: count }, (_, i) => {
    let delta = 0;
    if (direction === 'up') {
      // Steady uptrend with periodic pullbacks and stronger recent acceleration
      const accel = i > count - 10 ? 28 : 12;
      delta = i % 4 === 2 ? -10 : accel;
    } else if (direction === 'down') {
      const accel = i > count - 10 ? -28 : -12;
      delta = i % 4 === 2 ? 10 : accel;
    } else {
      delta = i % 2 === 0 ? 4 : -4;
    }
    const open = price;
    price += delta;
    const close = price;
    return {
      time: start + i * 900_000,
      open,
      high: Math.max(open, close) + 8,
      low: Math.min(open, close) - 8,
      close,
      volume: 100 + i,
    };
  });
}

test('assessDataFreshness detects LIVE, CACHED, STALE, and UNAVAILABLE properly', () => {
  const now = 1_700_000_900_000;
  // 15m candle opened 10 mins ago -> expected close is 5 mins in the future -> LIVE
  assert.equal(assessDataFreshness(now - 600_000, '15m', now, 300, false), 'LIVE');
  assert.equal(assessDataFreshness(now - 600_000, '15m', now, 300, true), 'CACHED');
  // 15m candle opened 30 mins ago -> closed 15 mins ago (900s > 300s) -> STALE
  assert.equal(assessDataFreshness(now - 1_800_000, '15m', now, 300, false), 'STALE');
  assert.equal(assessDataFreshness(null, '15m', now, 300, false), 'UNAVAILABLE');
});

test('evaluateStrategy blocks signal generation when data is STALE or OTC', () => {
  const candles = makeTrendCandles(80, 'up');

  const staleRes = evaluateStrategy({
    candles,
    asset: btc,
    timeframe: '15m',
    config: DEFAULT_STRATEGY_CONFIG,
    freshness: 'STALE',
    providerName: 'Kraken Public OHLC',
  });
  assert.equal(staleRes.ok, false);
  if (!staleRes.ok) {
    assert.equal(staleRes.code, 'STALE');
  }

  const otcRes = evaluateStrategy({
    candles,
    asset: otc,
    timeframe: '15m',
    config: DEFAULT_STRATEGY_CONFIG,
    freshness: 'LIVE',
    providerName: 'None',
  });
  assert.equal(otcRes.ok, false);
  if (!otcRes.ok) {
    assert.equal(otcRes.code, 'UNAVAILABLE');
  }
});

test('evaluateStrategy returns UP/BUY in clear uptrend, DOWN/SELL in downtrend, WAIT in chop', () => {
  const upCandles = makeTrendCandles(80, 'up');
  const upRes = evaluateStrategy({
    candles: upCandles,
    asset: btc,
    timeframe: '15m',
    config: { ...DEFAULT_STRATEGY_CONFIG, rsiOverbought: 85 },
    freshness: 'LIVE',
    providerName: 'Kraken Public OHLC',
    nowMs: upCandles[upCandles.length - 1].time + 60_000,
  });
  assert.equal(upRes.ok, true);
  if (upRes.ok) {
    assert.equal(upRes.signal.direction, 'UP / BUY');
    assert.ok(upRes.signal.invalidationLevel !== null);
    assert.ok(upRes.signal.invalidationLevel! < upRes.signal.currentPrice);
    assert.ok(upRes.signal.modelConfidenceScore < 100);
  }

  const downCandles = makeTrendCandles(80, 'down');
  const downRes = evaluateStrategy({
    candles: downCandles,
    asset: btc,
    timeframe: '15m',
    config: { ...DEFAULT_STRATEGY_CONFIG, rsiOversold: 15 },
    freshness: 'LIVE',
    providerName: 'Kraken Public OHLC',
    nowMs: downCandles[downCandles.length - 1].time + 60_000,
  });
  assert.equal(downRes.ok, true);
  if (downRes.ok) {
    assert.equal(downRes.signal.direction, 'DOWN / SELL');
    assert.ok(downRes.signal.invalidationLevel !== null);
    assert.ok(downRes.signal.invalidationLevel! > downRes.signal.currentPrice);
  }

  const flatCandles = makeTrendCandles(80, 'flat');
  const flatRes = evaluateStrategy({
    candles: flatCandles,
    asset: btc,
    timeframe: '15m',
    config: DEFAULT_STRATEGY_CONFIG,
    freshness: 'LIVE',
    providerName: 'Kraken Public OHLC',
    nowMs: flatCandles[flatCandles.length - 1].time + 60_000,
  });
  assert.equal(flatRes.ok, true);
  if (flatRes.ok) {
    assert.equal(flatRes.signal.direction, 'WAIT / NO TRADE');
    assert.equal(flatRes.signal.invalidationLevel, null);
  }
});
