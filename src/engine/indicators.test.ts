import assert from 'node:assert/strict';
import test from 'node:test';
import {
  aggregateCandles,
  calculateATR,
  calculateEMA,
  calculateMACD,
  calculateRSI,
  detectSupportResistance,
} from './indicators';
import { Candle } from '../types/trading';

test('calculateEMA computes SMA seed and smooth exponential progression', () => {
  const values = [10, 11, 12, 13, 14, 15];
  const ema3 = calculateEMA(values, 3);
  assert.equal(ema3[0], null);
  assert.equal(ema3[1], null);
  assert.equal(ema3[2], 11); // (10+11+12)/3
  // k = 2/(3+1) = 0.5 -> next = (13-11)*0.5 + 11 = 12
  assert.equal(ema3[3], 12);
  assert.equal(ema3[4], 13);
  assert.equal(ema3[5], 14);
});

test('calculateRSI returns expected bounded values for uptrend and downtrend', () => {
  const rising = Array.from({ length: 30 }, (_, i) => 100 + i * 2);
  const rsiRising = calculateRSI(rising, 14);
  assert.equal(rsiRising[13], null);
  assert.equal(rsiRising[29], 100);

  const falling = Array.from({ length: 30 }, (_, i) => 200 - i * 2);
  const rsiFalling = calculateRSI(falling, 14);
  assert.equal(rsiFalling[29], 0);
});

test('calculateMACD produces non-null values after slow+signal warmup', () => {
  const closes = Array.from({ length: 60 }, (_, i) => 100 + Math.sin(i / 4) * 5 + i * 0.4);
  const { macdLine, macdSignal, macdHistogram } = calculateMACD(closes);
  assert.equal(macdLine[24], null);
  assert.notEqual(macdLine[25], null);
  assert.notEqual(macdSignal[59], null);
  assert.notEqual(macdHistogram[59], null);
});

test('calculateATR measures candle true range correctly', () => {
  const candles: Candle[] = Array.from({ length: 20 }, (_, i) => ({
    time: 1_700_000_000_000 + i * 60_000,
    open: 100,
    high: 103,
    low: 99,
    close: 101,
    volume: 10,
  }));
  const atr = calculateATR(candles, 14);
  assert.equal(atr[13], null);
  assert.ok(atr[14] !== null && Math.abs(atr[14]! - 4) < 1e-6);
});

test('aggregateCandles merges 5m bars into 10m OHLCV bars', () => {
  const base = 1_700_000_400_000; // divisible by 600_000 (10m)
  const bars: Candle[] = [
    { time: base, open: 100, high: 105, low: 98, close: 102, volume: 12 },
    { time: base + 300_000, open: 102, high: 108, low: 101, close: 107, volume: 8 },
    { time: base + 600_000, open: 107, high: 109, low: 104, close: 105, volume: 5 },
  ];
  const agg = aggregateCandles(bars, 10);
  assert.equal(agg.length, 2);
  assert.equal(agg[0].open, 100);
  assert.equal(agg[0].high, 108);
  assert.equal(agg[0].low, 98);
  assert.equal(agg[0].close, 107);
  assert.equal(agg[0].volume, 20);
});

test('detectSupportResistance identifies support below and resistance above current close', () => {
  const candles: Candle[] = [];
  for (let i = 0; i < 40; i++) {
    const wave = Math.sin(i * 0.5) * 10;
    candles.push({
      time: 1_700_000_000_000 + i * 300_000,
      open: 100 + wave,
      high: 102 + wave,
      low: 98 + wave,
      close: 100 + wave,
      volume: 100,
    });
  }
  const sr = detectSupportResistance(candles);
  const lastClose = candles[candles.length - 1].close;
  if (sr.nearestSupport !== null) {
    assert.ok(sr.nearestSupport < lastClose);
  }
  if (sr.nearestResistance !== null) {
    assert.ok(sr.nearestResistance > lastClose);
  }
});
