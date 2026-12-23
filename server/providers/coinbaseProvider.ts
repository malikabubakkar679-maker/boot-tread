import { aggregateCandles } from '../../src/engine/indicators';
import { AssetDefinition, Candle, Timeframe } from '../../src/types/trading';
import { MarketDataProvider, ProviderFetchResult } from './types';

function resolveCoinbaseGranularity(tf: Timeframe): {
  granularity: number;
  upstreamTf: Timeframe;
  targetMinutes: number | null;
} {
  switch (tf) {
    case '1m':
      return { granularity: 60, upstreamTf: '1m', targetMinutes: null };
    case '5m':
      return { granularity: 300, upstreamTf: '5m', targetMinutes: null };
    case '10m':
      return { granularity: 300, upstreamTf: '5m', targetMinutes: 10 };
    case '15m':
      return { granularity: 900, upstreamTf: '15m', targetMinutes: null };
    case '30m':
      return { granularity: 900, upstreamTf: '15m', targetMinutes: 30 };
    case '1h':
      return { granularity: 3600, upstreamTf: '1h', targetMinutes: null };
    case '4h':
      return { granularity: 3600, upstreamTf: '1h', targetMinutes: 240 };
  }
}

export class CoinbaseProvider implements MarketDataProvider {
  readonly id = 'coinbase';
  readonly name = 'Coinbase Exchange Public API';
  readonly requiresApiKey = false;
  readonly envVarName = null;

  isConfigured(): boolean {
    return true;
  }

  supportsAsset(asset: AssetDefinition): boolean {
    return asset.category === 'crypto' && Boolean(asset.providerMappings.coinbase);
  }

  async fetchCandles(asset: AssetDefinition, timeframe: Timeframe): Promise<ProviderFetchResult> {
    const product = asset.providerMappings.coinbase;
    if (!product) {
      return {
        ok: false,
        providerName: this.name,
        reason: 'UNSUPPORTED_ASSET',
        message: `${asset.symbol} is not mapped for Coinbase Exchange.`,
      };
    }

    const { granularity, upstreamTf, targetMinutes } = resolveCoinbaseGranularity(timeframe);
    const url = `https://api.exchange.coinbase.com/products/${encodeURIComponent(product)}/candles?granularity=${granularity}`;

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
          message: `Coinbase API returned HTTP ${response.status}.`,
        };
      }

      const rows = (await response.json()) as Array<[number, number, number, number, number, number]>;
      if (!Array.isArray(rows) || rows.length === 0) {
        return {
          ok: false,
          providerName: this.name,
          reason: 'UPSTREAM_ERROR',
          message: 'Coinbase returned an empty candle array.',
        };
      }

      // Coinbase format: [timeSec, low, high, open, close, volume]
      let candles: Candle[] = rows
        .map((r) => ({
          time: Number(r[0]) * 1000,
          low: Number(r[1]),
          high: Number(r[2]),
          open: Number(r[3]),
          close: Number(r[4]),
          volume: Number.isFinite(Number(r[5])) ? Number(r[5]) : null,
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
      if (targetMinutes !== null) {
        candles = aggregateCandles(candles, targetMinutes);
        limitations.push(`${timeframe} candles aggregated from ${upstreamTf} Coinbase Exchange bars.`);
      }

      return {
        ok: true,
        providerName: this.name,
        candles,
        aggregatedFrom: targetMinutes !== null ? upstreamTf : null,
        limitations,
      };
    } catch (err) {
      return {
        ok: false,
        providerName: this.name,
        reason: 'UPSTREAM_ERROR',
        message: err instanceof Error ? err.message : 'Failed to reach Coinbase API.',
      };
    }
  }
}
