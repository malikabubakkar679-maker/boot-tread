import {
  AssetDefinition,
  BacktestResult,
  BacktestTrade,
  Candle,
  StrategyConfig,
  Timeframe,
} from '../types/trading';
import { evaluateStrategy, MINIMUM_WARMUP_BARS, roundPrice } from './strategy';

/**
 * Walk-forward backtest with zero look-ahead bias:
 * - At bar index `i`, strategy only inspects candles `0..i`.
 * - If a directional signal (`UP / BUY` or `DOWN / SELL`) fires, entry occurs at `candles[i + 1].open`
 *   adjusted adversely by `slippageBps`.
 * - Across `j = i + 1 ... i + horizonBars`, checks if the invalidation level is hit on bar extremes
 *   (conservative worst-case execution within the bar).
 * - Otherwise exits at `candles[i + horizonBars].close` adjusted adversely by `slippageBps`.
 * - Round-trip fees (`feeBps * 2`) are deducted from every completed trade.
 */
export function runWalkForwardBacktest(params: {
  candles: Candle[];
  asset: AssetDefinition;
  timeframe: Timeframe;
  config: StrategyConfig;
  providerName: string;
}): BacktestResult {
  const { candles, asset, timeframe, config, providerName } = params;
  const horizon = Math.max(1, Math.min(24, Math.floor(config.horizonBars)));
  const slippageRate = Math.max(0, config.slippageBps) / 10_000;
  const roundTripFeeRate = (Math.max(0, config.feeBps) * 2) / 10_000;

  if (candles.length < MINIMUM_WARMUP_BARS + horizon + 2) {
    return {
      assetId: asset.id,
      symbol: asset.symbol,
      timeframe,
      providerName,
      totalBarsAnalyzed: candles.length,
      warmupBars: MINIMUM_WARMUP_BARS,
      sampleSize: 0,
      waitSignals: 0,
      wins: 0,
      losses: 0,
      breakeven: 0,
      winRatePct: null,
      grossReturnPct: 0,
      netReturnPct: 0,
      profitFactor: null,
      maxDrawdownPct: 0,
      avgTradeReturnPct: null,
      feeBps: config.feeBps,
      slippageBps: config.slippageBps,
      horizonBars: horizon,
      trades: [],
      equityCurve: [],
      methodologyNote: `Insufficient historical bars (${candles.length}) for ${MINIMUM_WARMUP_BARS}-bar indicator warmup plus ${horizon}-bar evaluation horizon.`,
    };
  }

  const trades: BacktestTrade[] = [];
  let waitSignals = 0;
  let equity = 100;
  let peakEquity = 100;
  let maxDrawdownPct = 0;
  const equityCurve: { time: number; equity: number }[] = [
    { time: candles[MINIMUM_WARMUP_BARS].time, equity: 100 },
  ];

  let i = MINIMUM_WARMUP_BARS;
  while (i <= candles.length - horizon - 2) {
    // Strictly slice only bars up to index i (zero look-ahead)
    const visibleWindow = candles.slice(0, i + 1);
    const evalResult = evaluateStrategy({
      candles: visibleWindow,
      asset,
      timeframe,
      config,
      freshness: 'LIVE',
      providerName,
      nowMs: candles[i].time,
    });

    if (!evalResult.ok) {
      i += 1;
      continue;
    }

    const sig = evalResult.signal;
    if (sig.direction === 'WAIT / NO TRADE' || sig.invalidationLevel === null) {
      waitSignals += 1;
      i += 1;
      continue;
    }

    const entryBar = candles[i + 1];
    const isLong = sig.direction === 'UP / BUY';
    const rawEntry = entryBar.open;
    const entryPrice = isLong ? rawEntry * (1 + slippageRate) : rawEntry * (1 - slippageRate);
    const invalidation = sig.invalidationLevel;

    let exitBarIdx = i + horizon;
    let rawExit = candles[exitBarIdx].close;
    let stoppedOut = false;

    for (let j = i + 1; j <= i + horizon; j++) {
      const bar = candles[j];
      if (isLong && bar.low <= invalidation) {
        // If bar opened below invalidation, realistic fill is bar.open (gap down)
        rawExit = Math.min(bar.open, invalidation);
        exitBarIdx = j;
        stoppedOut = true;
        break;
      }
      if (!isLong && bar.high >= invalidation) {
        rawExit = Math.max(bar.open, invalidation);
        exitBarIdx = j;
        stoppedOut = true;
        break;
      }
    }

    const exitPrice = isLong ? rawExit * (1 - slippageRate) : rawExit * (1 + slippageRate);
    const grossRatio = isLong
      ? (exitPrice - entryPrice) / entryPrice
      : (entryPrice - exitPrice) / entryPrice;
    const netRatio = grossRatio - roundTripFeeRate;

    const grossReturnPct = Number((grossRatio * 100).toFixed(4));
    const netReturnPct = Number((netRatio * 100).toFixed(4));

    equity = equity * (1 + netRatio);
    if (equity > peakEquity) {
      peakEquity = equity;
    }
    const dd = ((peakEquity - equity) / peakEquity) * 100;
    if (dd > maxDrawdownPct) {
      maxDrawdownPct = dd;
    }

    equityCurve.push({
      time: candles[exitBarIdx].time,
      equity: Number(equity.toFixed(4)),
    });

    trades.push({
      entryTime: entryBar.time,
      exitTime: candles[exitBarIdx].time,
      direction: sig.direction,
      entryPrice: roundPrice(entryPrice, asset.decimals),
      exitPrice: roundPrice(exitPrice, asset.decimals),
      invalidationLevel: invalidation,
      stoppedOut,
      grossReturnPct,
      netReturnPct,
      confidenceScore: sig.modelConfidenceScore,
    });

    // Non-overlapping positions: advance cursor to exitBarIdx + 1
    i = exitBarIdx + 1;
  }

  const sampleSize = trades.length;
  const wins = trades.filter((t) => t.netReturnPct > 0).length;
  const losses = trades.filter((t) => t.netReturnPct < 0).length;
  const breakeven = sampleSize - wins - losses;

  const grossProfit = trades
    .filter((t) => t.netReturnPct > 0)
    .reduce((acc, t) => acc + t.netReturnPct, 0);
  const grossLoss = Math.abs(
    trades.filter((t) => t.netReturnPct < 0).reduce((acc, t) => acc + t.netReturnPct, 0)
  );

  const totalGrossPct = trades.reduce((acc, t) => acc + t.grossReturnPct, 0);
  const totalNetPct = equity - 100;

  return {
    assetId: asset.id,
    symbol: asset.symbol,
    timeframe,
    providerName,
    totalBarsAnalyzed: candles.length,
    warmupBars: MINIMUM_WARMUP_BARS,
    sampleSize,
    waitSignals,
    wins,
    losses,
    breakeven,
    winRatePct: sampleSize > 0 ? Number(((wins / sampleSize) * 100).toFixed(2)) : null,
    grossReturnPct: Number(totalGrossPct.toFixed(2)),
    netReturnPct: Number(totalNetPct.toFixed(2)),
    profitFactor: grossLoss > 0 ? Number((grossProfit / grossLoss).toFixed(2)) : null,
    maxDrawdownPct: Number(maxDrawdownPct.toFixed(2)),
    avgTradeReturnPct:
      sampleSize > 0
        ? Number((trades.reduce((a, b) => a + b.netReturnPct, 0) / sampleSize).toFixed(3))
        : null,
    feeBps: config.feeBps,
    slippageBps: config.slippageBps,
    horizonBars: horizon,
    trades,
    equityCurve,
    methodologyNote:
      'Walk-forward simulation: each signal is evaluated using strictly closed prior bars (no look-ahead), enters on next-bar open with slippage, checks intra-horizon stop invalidation conservatively, and deducts round-trip fees.',
  };
}
