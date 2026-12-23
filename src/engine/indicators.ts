import {
  Candle,
  IndicatorSeries,
  IndicatorSummary,
  SupportResistanceLevels,
  TrendDirection,
} from '../types/trading';

export function calculateEMA(values: number[], period: number): (number | null)[] {
  const result: (number | null)[] = new Array(values.length).fill(null);
  if (period <= 0 || values.length < period) {
    return result;
  }

  let sum = 0;
  for (let i = 0; i < period; i++) {
    sum += values[i];
  }
  let prevEma = sum / period;
  result[period - 1] = prevEma;

  const multiplier = 2 / (period + 1);
  for (let i = period; i < values.length; i++) {
    prevEma = (values[i] - prevEma) * multiplier + prevEma;
    result[i] = prevEma;
  }

  return result;
}

export function calculateRSI(closes: number[], period = 14): (number | null)[] {
  const result: (number | null)[] = new Array(closes.length).fill(null);
  if (period <= 0 || closes.length <= period) {
    return result;
  }

  let gainSum = 0;
  let lossSum = 0;
  for (let i = 1; i <= period; i++) {
    const change = closes[i] - closes[i - 1];
    if (change >= 0) {
      gainSum += change;
    } else {
      lossSum += Math.abs(change);
    }
  }

  let avgGain = gainSum / period;
  let avgLoss = lossSum / period;

  const computeRsiValue = (g: number, l: number): number => {
    if (g === 0 && l === 0) return 50;
    if (l === 0) return 100;
    const rs = g / l;
    return 100 - 100 / (1 + rs);
  };

  result[period] = computeRsiValue(avgGain, avgLoss);

  for (let i = period + 1; i < closes.length; i++) {
    const change = closes[i] - closes[i - 1];
    const gain = change > 0 ? change : 0;
    const loss = change < 0 ? Math.abs(change) : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    result[i] = computeRsiValue(avgGain, avgLoss);
  }

  return result;
}

export function calculateMACD(
  closes: number[],
  fastPeriod = 12,
  slowPeriod = 26,
  signalPeriod = 9
): {
  macdLine: (number | null)[];
  macdSignal: (number | null)[];
  macdHistogram: (number | null)[];
} {
  const fastEma = calculateEMA(closes, fastPeriod);
  const slowEma = calculateEMA(closes, slowPeriod);

  const macdLine: (number | null)[] = closes.map((_, idx) => {
    const f = fastEma[idx];
    const s = slowEma[idx];
    if (f === null || s === null) return null;
    return f - s;
  });

  const validMacdIndices: number[] = [];
  const validMacdValues: number[] = [];
  macdLine.forEach((val, idx) => {
    if (val !== null) {
      validMacdIndices.push(idx);
      validMacdValues.push(val);
    }
  });

  const signalOnValid = calculateEMA(validMacdValues, signalPeriod);
  const macdSignal: (number | null)[] = new Array(closes.length).fill(null);
  const macdHistogram: (number | null)[] = new Array(closes.length).fill(null);

  signalOnValid.forEach((sigVal, validIdx) => {
    const origIdx = validMacdIndices[validIdx];
    macdSignal[origIdx] = sigVal;
    const mVal = macdLine[origIdx];
    if (sigVal !== null && mVal !== null) {
      macdHistogram[origIdx] = mVal - sigVal;
    }
  });

  return { macdLine, macdSignal, macdHistogram };
}

export function calculateATR(candles: Candle[], period = 14): (number | null)[] {
  const result: (number | null)[] = new Array(candles.length).fill(null);
  if (period <= 0 || candles.length <= period) {
    return result;
  }

  const trueRanges: number[] = [candles[0].high - candles[0].low];
  for (let i = 1; i < candles.length; i++) {
    const prevClose = candles[i - 1].close;
    const tr = Math.max(
      candles[i].high - candles[i].low,
      Math.abs(candles[i].high - prevClose),
      Math.abs(candles[i].low - prevClose)
    );
    trueRanges.push(tr);
  }

  let atrSum = 0;
  for (let i = 1; i <= period; i++) {
    atrSum += trueRanges[i];
  }
  let prevAtr = atrSum / period;
  result[period] = prevAtr;

  for (let i = period + 1; i < candles.length; i++) {
    prevAtr = (prevAtr * (period - 1) + trueRanges[i]) / period;
    result[i] = prevAtr;
  }

  return result;
}

function clusterLevels(levels: number[], tolerancePct = 0.003): number[] {
  if (levels.length === 0) return [];
  const sorted = [...levels].sort((a, b) => a - b);
  const clusters: number[][] = [[sorted[0]]];

  for (let i = 1; i < sorted.length; i++) {
    const lastCluster = clusters[clusters.length - 1];
    const clusterAvg = lastCluster.reduce((acc, v) => acc + v, 0) / lastCluster.length;
    if (Math.abs(sorted[i] - clusterAvg) / clusterAvg <= tolerancePct) {
      lastCluster.push(sorted[i]);
    } else {
      clusters.push([sorted[i]]);
    }
  }

  return clusters.map((c) => c.reduce((acc, v) => acc + v, 0) / c.length);
}

export function detectSupportResistance(
  candles: Candle[],
  lookback = 80
): SupportResistanceLevels {
  if (candles.length < 7) {
    return {
      supports: [],
      resistances: [],
      nearestSupport: null,
      nearestResistance: null,
    };
  }

  const slice = candles.slice(-lookback);
  const currentClose = slice[slice.length - 1].close;
  const rawHighs: number[] = [];
  const rawLows: number[] = [];

  for (let i = 2; i < slice.length - 2; i++) {
    const h = slice[i].high;
    if (
      h >= slice[i - 1].high &&
      h >= slice[i - 2].high &&
      h >= slice[i + 1].high &&
      h >= slice[i + 2].high
    ) {
      rawHighs.push(h);
    }
    const l = slice[i].low;
    if (
      l <= slice[i - 1].low &&
      l <= slice[i - 2].low &&
      l <= slice[i + 1].low &&
      l <= slice[i + 2].low
    ) {
      rawLows.push(l);
    }
  }

  const clusteredLows = clusterLevels(rawLows);
  const clusteredHighs = clusterLevels(rawHighs);

  const supports = clusteredLows.filter((lvl) => lvl < currentClose).sort((a, b) => b - a);
  const resistances = clusteredHighs.filter((lvl) => lvl > currentClose).sort((a, b) => a - b);

  const priorBars = slice.slice(0, -2);
  const windowLow = Math.min(...priorBars.map((c) => c.low));
  const windowHigh = Math.max(...priorBars.map((c) => c.high));

  const nearestSupport =
    supports.length > 0 ? supports[0] : windowLow < currentClose ? windowLow : null;
  const nearestResistance =
    resistances.length > 0 ? resistances[0] : windowHigh > currentClose ? windowHigh : null;

  return {
    supports: supports.slice(0, 3),
    resistances: resistances.slice(0, 3),
    nearestSupport,
    nearestResistance,
  };
}

export function determineTrendDirection(
  ema9: (number | null)[],
  ema21: (number | null)[],
  ema50: (number | null)[],
  closes: number[]
): TrendDirection {
  const lastIdx = closes.length - 1;
  if (lastIdx < 3) return 'SIDEWAYS';

  const e9 = ema9[lastIdx];
  const e21 = ema21[lastIdx];
  const e50 = ema50[lastIdx];
  const e21Prev = ema21[lastIdx - 3];
  const price = closes[lastIdx];

  if (e9 === null || e21 === null || e50 === null || e21Prev === null) {
    return 'SIDEWAYS';
  }

  const slopeRising = e21 > e21Prev;
  const slopeFalling = e21 < e21Prev;

  if (e9 > e21 && e21 > e50 && price > e21 && slopeRising) {
    return 'BULLISH';
  }
  if (e9 < e21 && e21 < e50 && price < e21 && slopeFalling) {
    return 'BEARISH';
  }
  return 'SIDEWAYS';
}

export function computeAllIndicators(candles: Candle[]): {
  series: IndicatorSeries;
  summary: IndicatorSummary;
} {
  const closes = candles.map((c) => c.close);
  const ema9 = calculateEMA(closes, 9);
  const ema21 = calculateEMA(closes, 21);
  const ema50 = calculateEMA(closes, 50);
  const rsi14 = calculateRSI(closes, 14);
  const { macdLine, macdSignal, macdHistogram } = calculateMACD(closes, 12, 26, 9);
  const atr14 = calculateATR(candles, 14);
  const sr = detectSupportResistance(candles);
  const trendDirection = determineTrendDirection(ema9, ema21, ema50, closes);

  const last = candles.length - 1;
  const lastCandle = last >= 0 ? candles[last] : null;
  const volumeAvailable = candles.some((c) => c.volume !== null && c.volume > 0);

  return {
    series: {
      ema9,
      ema21,
      ema50,
      rsi14,
      macdLine,
      macdSignal,
      macdHistogram,
      atr14,
    },
    summary: {
      ema9: last >= 0 ? ema9[last] : null,
      ema21: last >= 0 ? ema21[last] : null,
      ema50: last >= 0 ? ema50[last] : null,
      rsi14: last >= 0 ? rsi14[last] : null,
      macdLine: last >= 0 ? macdLine[last] : null,
      macdSignal: last >= 0 ? macdSignal[last] : null,
      macdHistogram: last >= 0 ? macdHistogram[last] : null,
      atr14: last >= 0 ? atr14[last] : null,
      nearestSupport: sr.nearestSupport,
      nearestResistance: sr.nearestResistance,
      supports: sr.supports,
      resistances: sr.resistances,
      trendDirection,
      volumeAvailable,
      latestVolume: lastCandle ? lastCandle.volume : null,
    },
  };
}

export function aggregateCandles(candles: Candle[], targetMinutes: number): Candle[] {
  if (candles.length === 0 || targetMinutes <= 0) return [];
  const bucketMs = targetMinutes * 60_000;
  const sorted = [...candles].sort((a, b) => a.time - b.time);
  const buckets = new Map<number, Candle[]>();

  for (const candle of sorted) {
    const bucketStart = Math.floor(candle.time / bucketMs) * bucketMs;
    const arr = buckets.get(bucketStart);
    if (arr) {
      arr.push(candle);
    } else {
      buckets.set(bucketStart, [candle]);
    }
  }

  const aggregated: Candle[] = [];
  for (const [bucketStart, group] of Array.from(buckets.entries()).sort((a, b) => a[0] - b[0])) {
    const open = group[0].open;
    const close = group[group.length - 1].close;
    const high = Math.max(...group.map((g) => g.high));
    const low = Math.min(...group.map((g) => g.low));
    const allHaveVolume = group.every((g) => g.volume !== null);
    const volume = allHaveVolume
      ? group.reduce((sum, g) => sum + (g.volume ?? 0), 0)
      : null;

    aggregated.push({
      time: bucketStart,
      open,
      high,
      low,
      close,
      volume,
    });
  }

  return aggregated;
}
