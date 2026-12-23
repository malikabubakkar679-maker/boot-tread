import fs from 'fs';
import path from 'path';
import { getAssetById } from '../../src/config/assets';
import { roundPrice } from '../../src/engine/strategy';
import { PaperSignalRecord, TradingSignal } from '../../src/types/trading';
import { MarketDataService } from '../providers/marketDataService';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'paper-signals.json');

function ensureStoreDir(): void {
  if (!STORE_PATH.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid store file path');
  }
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function loadPaperSignals(): PaperSignalRecord[] {
  try {
    ensureStoreDir();
    if (!fs.existsSync(STORE_PATH)) {
      return [];
    }
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PaperSignalRecord[]) : [];
  } catch {
    return [];
  }
}

function savePaperSignals(records: PaperSignalRecord[]): void {
  ensureStoreDir();
  const trimmed = records.slice(0, 200);
  const tmpPath = path.resolve(DATA_DIR, `paper-signals.${process.pid}.tmp`);
  if (!tmpPath.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid temp store path');
  }
  fs.writeFileSync(tmpPath, JSON.stringify(trimmed, null, 2), 'utf8');
  fs.renameSync(tmpPath, STORE_PATH);
}

export function appendPaperSignal(signal: TradingSignal): PaperSignalRecord {
  const existing = loadPaperSignals();
  const record: PaperSignalRecord = {
    ...signal,
    outcome: signal.direction === 'WAIT / NO TRADE' ? 'WAIT_OBSERVED' : 'PENDING',
    evaluatedAt: signal.direction === 'WAIT / NO TRADE' ? signal.generatedAt : null,
    exitPrice: null,
    grossReturnPct: null,
    netReturnPct: null,
    evaluationNote:
      signal.direction === 'WAIT / NO TRADE'
        ? 'No directional trade entered (WAIT / NO TRADE).'
        : `Awaiting ${signal.horizonBars}-bar horizon elapsed time before evaluation.`,
  };
  savePaperSignals([record, ...existing]);
  return record;
}

export async function evaluateElapsedPaperSignals(
  marketData: MarketDataService,
  nowMs = Date.now()
): Promise<{
  records: PaperSignalRecord[];
  evaluatedCount: number;
}> {
  const records = loadPaperSignals();
  let evaluatedCount = 0;

  for (let idx = 0; idx < records.length; idx++) {
    const rec = records[idx];
    if (rec.outcome !== 'PENDING') {
      continue;
    }

    // Never evaluate before the selected horizon has genuinely elapsed
    if (nowMs < rec.evaluateAfter) {
      continue;
    }

    const asset = getAssetById(rec.assetId);
    if (!asset) continue;

    const market = await marketData.getMarketData(
      asset,
      rec.timeframe,
      rec.strategyConfig.maxStalenessSeconds,
      true
    );
    if (market.status !== 'OK' || market.candles.length === 0) {
      continue;
    }

    // Find candles occurring after signal generation through evaluateAfter
    const postEntryBars = market.candles.filter(
      (c) => c.time > rec.dataTimestamp && c.time <= rec.evaluateAfter + 60_000
    );

    // Ensure at least the horizon target time has closed candle coverage
    const latestBar = market.candles[market.candles.length - 1];
    if (postEntryBars.length === 0 || latestBar.time < rec.evaluateAfter - 60_000) {
      continue;
    }

    const isLong = rec.direction === 'UP / BUY';
    const slippageRate = Math.max(0, rec.strategyConfig.slippageBps) / 10_000;
    const roundTripFeeRate = (Math.max(0, rec.strategyConfig.feeBps) * 2) / 10_000;

    const rawEntry = rec.entryReferencePrice ?? rec.currentPrice;
    const entryPrice = isLong ? rawEntry * (1 + slippageRate) : rawEntry * (1 - slippageRate);
    const invalidation = rec.invalidationLevel;

    let rawExit = postEntryBars[postEntryBars.length - 1].close;
    let stoppedOut = false;

    if (invalidation !== null) {
      for (const bar of postEntryBars) {
        if (isLong && bar.low <= invalidation) {
          rawExit = Math.min(bar.open, invalidation);
          stoppedOut = true;
          break;
        }
        if (!isLong && bar.high >= invalidation) {
          rawExit = Math.max(bar.open, invalidation);
          stoppedOut = true;
          break;
        }
      }
    }

    const exitPrice = isLong ? rawExit * (1 - slippageRate) : rawExit * (1 + slippageRate);
    const grossRatio = isLong
      ? (exitPrice - entryPrice) / entryPrice
      : (entryPrice - exitPrice) / entryPrice;
    const netRatio = grossRatio - roundTripFeeRate;

    const grossReturnPct = Number((grossRatio * 100).toFixed(4));
    const netReturnPct = Number((netRatio * 100).toFixed(4));

    let outcome: PaperSignalRecord['outcome'] = 'BREAKEVEN';
    if (netReturnPct > 0.001) outcome = 'WIN';
    else if (netReturnPct < -0.001) outcome = 'LOSS';

    records[idx] = {
      ...rec,
      outcome,
      evaluatedAt: nowMs,
      exitPrice: roundPrice(exitPrice, asset.decimals),
      grossReturnPct,
      netReturnPct,
      evaluationNote: stoppedOut
        ? `Invalidation level (${invalidation}) hit before horizon elapsed; exited with ${rec.strategyConfig.slippageBps} bps slippage and ${rec.strategyConfig.feeBps * 2} bps round-trip fees.`
        : `Evaluated after ${rec.horizonBars}-bar horizon elapsed at ${roundPrice(exitPrice, asset.decimals)} including ${rec.strategyConfig.slippageBps} bps slippage and ${rec.strategyConfig.feeBps * 2} bps round-trip fees.`,
    };
    evaluatedCount += 1;
  }

  if (evaluatedCount > 0) {
    savePaperSignals(records);
  }

  return { records, evaluatedCount };
}
