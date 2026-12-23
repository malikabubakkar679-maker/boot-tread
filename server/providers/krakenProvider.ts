import { aggregateCandles } from '../../src/engine/indicators';
import { AssetDefinition, Candle, Timeframe } from '../../src/types/trading';
import { MarketDataProvider, ProviderFetchResult } from './types';

const KRAKEN_INTERVAL_MAP: Record<Exclude<Timeframe, '10m'>, number> = {
  '1m': 1,
  '5m': 5,
  '15m': 15,
  '30m': 30,
  '1h': 60,
  '4h': 240,
};

export class KrakenProvider implements MarketDataProvider {
  readonly id = 'kraken';
  readonly name = 'Kraken Public OHLC';
  readonly requiresApiKey = false;
  readonly envVarName = null;

  isConfigured(): boolean {
    return true;
  }

  supportsAsset(asset: AssetDefinition): boolean {
    return asset.category === 'crypto' && Boolean(asset.providerMappings.kraken);
  }

  async fetchCandles(asset: AssetDefinition, timeframe: Timeframe): Promise<ProviderFetchResult> {
    const pair = asset.providerMappings.kraken;
    if (!pair) {
      return {
        ok: false,
        providerName: this.name,
        reason: 'UNSUPPORTED_ASSET',
        message: `${asset.symbol} is not mapped for Kraken.`,
      };
    }

    const needs10mAggregation = timeframe === '10m';
    const upstreamTf: Exclude<Timeframe, '10m'> = needs10mAggregation ? '5m' : timeframe;
    const interval = KRAKEN_INTERVAL_MAP[upstreamTf];

    const url = `https://api.kraken.com/0/public/OHLC?pair=${encodeURIComponent(pair)}&interval=${interval}`;

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      const response = await fetch(url, {
        signal: controller.signal,
        headers: { Accept: 'application/json', 'User-Agent': 'TradeVisionAI/1.0' },
      });
      clearTimeout(timeout);

      if (!response.ok) {
        return {
          ok: false,
          providerName: this.name,
          reason: 'UPSTREAM_ERROR',
          message: `Kraken API returned HTTP ${response.status}.`,
        };
      }

      const data = (await response.json()) as {
        error?: string[];
        result?: Record<string, unknown>;
      };

      if (data.error && data.error.length > 0) {
        return {
          ok: false,
          providerName: this.name,
          reason: 'UPSTREAM_ERROR',
          message: `Kraken error: ${data.error.join(', ')}`,
        };
      }

      const resultObj = data.result ?? {};
      const pairKey = Object.keys(resultObj).find((k) => k !== 'last');
      if (!pairKey || !Array.isArray(resultObj[pairKey])) {
        return {
          ok: false,
          providerName: this.name,
          reason: 'UPSTREAM_ERROR',
          message: 'Kraken returned an empty OHLC payload.',
        };
      }

      const rawRows = resultObj[pairKey] as Array<[number, string, string, string, string, string, string, number]>;
      let candles: Candle[] = rawRows
        .map((row) => ({
          time: Number(row[0]) * 1000,
          open: Number(row[1]),
          high: Number(row[2]),
          low: Number(row[3]),
          close: Number(row[4]),
          volume: Number.isFinite(Number(row[6])) ? Number(row[6]) : null,
        }))
        .filter(
          (c) =>
            Number.isFinite(c.time) &&
            Number.isFinite(c.open) &&
            Number.isFinite(c.high) &&
            Number.isFinite(c.low) &&
            Number.isFinite(c.close)
        )
        .sort((a, b) => a.time - b.time);

      const limitations: string[] = [];
      if (needs10mAggregation) {
        candles = aggregateCandles(candles, 10);
        limitations.push('10m candles are aggregated from 5m Kraken OHLC bars.');
      }

      return {
        ok: true,
        providerName: this.name,
        candles: candles.slice(-360),
        aggregatedFrom: needs10mAggregation ? '5m' : null,
        limitations,
      };
    } catch (err) {
      return {
        ok: false,
        providerName: this.name,
        reason: 'UPSTREAM_ERROR',
        message: err instanceof Error ? err.message : 'Failed to reach Kraken API.',
      };
    }
  }
}
