import { getTimeframeMinutes } from '../config/assets';
import {
  AssetDefinition,
  Candle,
  DataFreshness,
  SignalDirection,
  SignalFactor,
  StrategyConfig,
  Timeframe,
  TradingSignal,
} from '../types/trading';
import { computeAllIndicators } from './indicators';

export const MINIMUM_WARMUP_BARS = 55;

export function assessDataFreshness(
  lastCandleTime: number | null,
  timeframe: Timeframe,
  nowMs: number,
  maxStalenessSeconds: number,
  isFromCache = false
): DataFreshness {
  if (lastCandleTime === null || !Number.isFinite(lastCandleTime)) {
    return 'UNAVAILABLE';
  }
  const timeframeMs = getTimeframeMinutes(timeframe) * 60_000;
  // A candle timestamped at open time covers [lastCandleTime, lastCandleTime + timeframeMs].
  // Data is stale if current time exceeds bar close + allowed staleness tolerance.
  const candleCloseExpected = lastCandleTime + timeframeMs;
  const agePastBarCloseMs = nowMs - candleCloseExpected;

  if (agePastBarCloseMs > maxStalenessSeconds * 1000) {
    return 'STALE';
  }

  return isFromCache ? 'CACHED' : 'LIVE';
}

export function getSensitivityThreshold(sensitivity: StrategyConfig['sensitivity']): number {
  switch (sensitivity) {
    case 'conservative':
      return 48;
    case 'aggressive':
      return 22;
    case 'balanced':
    default:
      return 35;
  }
}

export function roundPrice(value: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}

export interface StrategyEvaluationFailure {
  ok: false;
  code: 'UNAVAILABLE' | 'STALE' | 'INSUFFICIENT_HISTORY';
  message: string;
}

export interface StrategyEvaluationSuccess {
  ok: true;
  signal: TradingSignal;
}

export type StrategyEvaluationResult = StrategyEvaluationSuccess | StrategyEvaluationFailure;

export function evaluateStrategy(params: {
  candles: Candle[];
  asset: AssetDefinition;
  timeframe: Timeframe;
  config: StrategyConfig;
  freshness: DataFreshness;
  providerName: string;
  nowMs?: number;
  signalId?: string;
}): StrategyEvaluationResult {
  const {
    candles,
    asset,
    timeframe,
    config,
    freshness,
    providerName,
    nowMs = Date.now(),
    signalId = `sig_${asset.id}_${timeframe}_${nowMs}`,
  } = params;

  if (asset.isOtc || freshness === 'UNAVAILABLE') {
    return {
      ok: false,
      code: 'UNAVAILABLE',
      message: `DATA UNAVAILABLE for ${asset.symbol}. Cannot generate a live signal without verified market data.`,
    };
  }

  if (freshness === 'STALE') {
    return {
      ok: false,
      code: 'STALE',
      message: `DATA UNAVAILABLE (Stale Feed): Latest ${asset.symbol} candle exceeds the ${config.maxStalenessSeconds}s staleness threshold.`,
    };
  }

  if (candles.length < MINIMUM_WARMUP_BARS) {
    return {
      ok: false,
      code: 'INSUFFICIENT_HISTORY',
      message: `Insufficient candle history (${candles.length}/${MINIMUM_WARMUP_BARS} bars) to compute EMA 50, MACD, and ATR reliably.`,
    };
  }

  const { series, summary } = computeAllIndicators(candles);
  const lastIdx = candles.length - 1;
  const currentCandle = candles[lastIdx];
  const currentPrice = currentCandle.close;

  const ema9 = summary.ema9!;
  const ema21 = summary.ema21!;
  const ema50 = summary.ema50!;
  const rsi14 = summary.rsi14!;
  const rsiPrev = series.rsi14[lastIdx - 1] ?? rsi14;
  const macdLine = summary.macdLine!;
  const macdSignal = summary.macdSignal!;
  const macdHist = summary.macdHistogram!;
  const macdHistPrev = series.macdHistogram[lastIdx - 1] ?? macdHist;
  const atr14 = summary.atr14 ?? currentPrice * 0.005;

  const factors: SignalFactor[] = [];

  // 1. Trend Alignment (EMA 9 / 21 / 50 stack + Price position) -> [-30, +30]
  let trendScore = 0;
  let trendDetail = '';
  const emaSeparated =
    Math.abs(ema9 - ema21) >= 0.08 * atr14 || Math.abs(ema21 - ema50) >= 0.08 * atr14;
  if (emaSeparated && ema9 > ema21 && ema21 > ema50 && currentPrice > ema21) {
    trendScore = 30;
    trendDetail = `Bullish EMA stack (EMA9 ${roundPrice(ema9, asset.decimals)} > EMA21 ${roundPrice(ema21, asset.decimals)} > EMA50 ${roundPrice(ema50, asset.decimals)}) with price above EMA21.`;
  } else if (emaSeparated && ema9 < ema21 && ema21 < ema50 && currentPrice < ema21) {
    trendScore = -30;
    trendDetail = `Bearish EMA stack (EMA9 ${roundPrice(ema9, asset.decimals)} < EMA21 ${roundPrice(ema21, asset.decimals)} < EMA50 ${roundPrice(ema50, asset.decimals)}) with price below EMA21.`;
  } else if (emaSeparated && ema9 > ema21 && currentPrice > ema9) {
    trendScore = 15;
    trendDetail = `Short-term bullish crossover (EMA9 > EMA21), though EMA50 alignment is mixed.`;
  } else if (emaSeparated && ema9 < ema21 && currentPrice < ema9) {
    trendScore = -15;
    trendDetail = `Short-term bearish crossover (EMA9 < EMA21), though EMA50 alignment is mixed.`;
  } else {
    trendScore = 0;
    trendDetail = `EMAs are intertwined or price is consolidating around EMA21 (${roundPrice(ema21, asset.decimals)}).`;
  }
  factors.push({
    name: 'EMA Trend Structure (9/21/50)',
    bias: trendScore > 0 ? 'BULLISH' : trendScore < 0 ? 'BEARISH' : 'NEUTRAL',
    scoreContribution: trendScore,
    detail: trendDetail,
  });

  // 2. RSI 14 Momentum & Exhaustion Guard -> [-25, +25]
  let rsiScore = 0;
  let rsiDetail = '';
  if (rsi14 >= config.rsiOverbought) {
    rsiScore = -15;
    rsiDetail = `RSI(14) is ${rsi14.toFixed(1)} (>= ${config.rsiOverbought} overbought), increasing pullback risk on longs.`;
  } else if (rsi14 <= config.rsiOversold) {
    rsiScore = 15;
    rsiDetail = `RSI(14) is ${rsi14.toFixed(1)} (<= ${config.rsiOversold} oversold), indicating stretched downside and rebound potential.`;
  } else if (rsi14 > 53 && rsi14 >= rsiPrev) {
    rsiScore = 25;
    rsiDetail = `RSI(14) is ${rsi14.toFixed(1)} and rising from ${rsiPrev.toFixed(1)} in healthy bullish momentum zone.`;
  } else if (rsi14 < 47 && rsi14 <= rsiPrev) {
    rsiScore = -25;
    rsiDetail = `RSI(14) is ${rsi14.toFixed(1)} and falling from ${rsiPrev.toFixed(1)} in bearish momentum zone.`;
  } else {
    rsiScore = 0;
    rsiDetail = `RSI(14) at ${rsi14.toFixed(1)} sits in neutral territory (${config.rsiOversold}–${config.rsiOverbought}).`;
  }
  factors.push({
    name: 'Momentum (RSI 14)',
    bias: rsiScore > 0 ? 'BULLISH' : rsiScore < 0 ? 'BEARISH' : 'NEUTRAL',
    scoreContribution: rsiScore,
    detail: rsiDetail,
  });

  // 3. MACD (12, 26, 9) -> [-25, +25]
  let macdScore = 0;
  let macdDetail = '';
  if (macdLine > macdSignal && macdHist > 0 && macdHist >= macdHistPrev) {
    macdScore = 25;
    macdDetail = `MACD line above signal with expanding positive histogram (${macdHist.toFixed(asset.decimals > 3 ? 5 : 2)}).`;
  } else if (macdLine < macdSignal && macdHist < 0 && macdHist <= macdHistPrev) {
    macdScore = -25;
    macdDetail = `MACD line below signal with expanding negative histogram (${macdHist.toFixed(asset.decimals > 3 ? 5 : 2)}).`;
  } else if (macdLine > macdSignal) {
    macdScore = 12;
    macdDetail = `MACD remains above signal line, though histogram momentum is moderating.`;
  } else if (macdLine < macdSignal) {
    macdScore = -12;
    macdDetail = `MACD remains below signal line, though downward momentum is moderating.`;
  } else {
    macdScore = 0;
    macdDetail = `MACD line is flat against signal line.`;
  }
  factors.push({
    name: 'MACD (12, 26, 9)',
    bias: macdScore > 0 ? 'BULLISH' : macdScore < 0 ? 'BEARISH' : 'NEUTRAL',
    scoreContribution: macdScore,
    detail: macdDetail,
  });

  // 4. Volatility & Support/Resistance Clearance -> [-20, +20]
  let srScore = 0;
  let srDetail = '';
  const distToRes =
    summary.nearestResistance !== null ? summary.nearestResistance - currentPrice : Infinity;
  const distToSup =
    summary.nearestSupport !== null ? currentPrice - summary.nearestSupport : Infinity;
  const atrPct = (atr14 / currentPrice) * 100;

  if (atrPct < 0.03) {
    srScore = 0;
    srDetail = `Volatility is compressed (ATR ${atrPct.toFixed(3)}%), limiting clean directional follow-through.`;
  } else if (trendScore > 0 && distToRes < 0.6 * atr14) {
    srScore = -12;
    srDetail = `Price is within 0.6× ATR of overhead resistance (${roundPrice(summary.nearestResistance!, asset.decimals)}), capping upside reward-to-risk.`;
  } else if (trendScore < 0 && distToSup < 0.6 * atr14) {
    srScore = 12;
    srDetail = `Price is within 0.6× ATR of nearby support (${roundPrice(summary.nearestSupport!, asset.decimals)}), increasing bounce risk.`;
  } else if (trendScore > 0 && distToRes >= 1.5 * atr14) {
    srScore = 20;
    srDetail = `Sufficient clearance above price before next resistance (${summary.nearestResistance ? roundPrice(summary.nearestResistance, asset.decimals) : 'open'}), ATR ${roundPrice(atr14, asset.decimals)}.`;
  } else if (trendScore < 0 && distToSup >= 1.5 * atr14) {
    srScore = -20;
    srDetail = `Sufficient room below price before next support (${summary.nearestSupport ? roundPrice(summary.nearestSupport, asset.decimals) : 'open'}), ATR ${roundPrice(atr14, asset.decimals)}.`;
  } else {
    srScore = 0;
    srDetail = `ATR(14) is ${roundPrice(atr14, asset.decimals)} (${atrPct.toFixed(2)}%); price sits mid-range between S/R levels.`;
  }
  factors.push({
    name: 'Support/Resistance & ATR Volatility',
    bias: srScore > 0 ? 'BULLISH' : srScore < 0 ? 'BEARISH' : 'NEUTRAL',
    scoreContribution: srScore,
    detail: srDetail,
  });

  const compositeScore = trendScore + rsiScore + macdScore + srScore;
  const threshold = getSensitivityThreshold(config.sensitivity);

  let direction: SignalDirection = 'WAIT / NO TRADE';
  if (compositeScore >= threshold) {
    // In conservative mode, require both trend and MACD to be non-negative
    if (config.sensitivity !== 'conservative' || (trendScore > 0 && macdScore > 0)) {
      direction = 'UP / BUY';
    }
  } else if (compositeScore <= -threshold) {
    if (config.sensitivity !== 'conservative' || (trendScore < 0 && macdScore < 0)) {
      direction = 'DOWN / SELL';
    }
  }

  // Transparent heuristic confidence score (0-95, never 100%)
  const directionalAlignedFactors = factors.filter((f) =>
    direction === 'UP / BUY'
      ? f.bias === 'BULLISH'
      : direction === 'DOWN / SELL'
      ? f.bias === 'BEARISH'
      : f.bias === 'NEUTRAL'
  ).length;

  let modelConfidenceScore = 0;
  if (direction === 'WAIT / NO TRADE') {
    modelConfidenceScore = Math.max(25, Math.min(70, 65 - Math.abs(compositeScore)));
  } else {
    const raw = Math.round(Math.abs(compositeScore) * 0.72 + directionalAlignedFactors * 6);
    modelConfidenceScore = Math.max(35, Math.min(92, raw));
  }

  // Entry reference and suggested invalidation level
  let entryReferencePrice: number | null = null;
  let invalidationLevel: number | null = null;
  if (direction === 'UP / BUY') {
    entryReferencePrice = roundPrice(currentPrice, asset.decimals);
    const atrStop = currentPrice - 1.5 * atr14;
    const rawStop =
      summary.nearestSupport !== null && summary.nearestSupport < currentPrice
        ? Math.max(atrStop, summary.nearestSupport * 0.999)
        : atrStop;
    // Keep stop at least 0.35 * ATR away to avoid noise stop-out
    invalidationLevel = roundPrice(Math.min(rawStop, currentPrice - 0.5 * atr14), asset.decimals);
  } else if (direction === 'DOWN / SELL') {
    entryReferencePrice = roundPrice(currentPrice, asset.decimals);
    const atrStop = currentPrice + 1.5 * atr14;
    const rawStop =
      summary.nearestResistance !== null && summary.nearestResistance > currentPrice
        ? Math.min(atrStop, summary.nearestResistance * 1.001)
        : atrStop;
    invalidationLevel = roundPrice(Math.max(rawStop, currentPrice + 0.5 * atr14), asset.decimals);
  }

  const timeframeMs = getTimeframeMinutes(timeframe) * 60_000;
  const evaluateAfter = nowMs + config.horizonBars * timeframeMs;

  const explanation =
    direction === 'WAIT / NO TRADE'
      ? `Composite technical score (${compositeScore}) did not cross the ${config.sensitivity} entry threshold (±${threshold}). Signals across trend, momentum, and S/R clearance are mixed or constrained, so standing aside reduces whipsaw risk.`
      : `${direction} bias triggered with composite score ${compositeScore > 0 ? '+' : ''}${compositeScore} (threshold ±${threshold}, ${config.sensitivity} mode). ${directionalAlignedFactors}/4 technical dimensions align on ${timeframe} structure with ATR-adjusted invalidation at ${invalidationLevel}.`;

  return {
    ok: true,
    signal: {
      id: signalId,
      assetId: asset.id,
      symbol: asset.symbol,
      timeframe,
      direction,
      currentPrice: roundPrice(currentPrice, asset.decimals),
      entryReferencePrice,
      invalidationLevel,
      modelConfidenceScore,
      compositeScore,
      generatedAt: nowMs,
      dataTimestamp: currentCandle.time,
      dataFreshness: freshness,
      providerName,
      horizonBars: config.horizonBars,
      evaluateAfter,
      factors,
      explanation,
      aiCommentary: null,
      aiCommentarySource: 'deterministic',
      riskWarning:
        'Model confidence score reflects multi-indicator confluence only—it is not a guaranteed probability of profit. Past technical setups and backtests do not guarantee future performance. Always manage position sizing and account for spread, fees, and slippage.',
      strategyConfig: config,
    },
  };
}
