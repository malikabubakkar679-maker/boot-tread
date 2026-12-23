import { aggregateCandles } from '../../src/engine/indicators';
import { AssetDefinition, Candle, Timeframe } from '../../src/types/trading';
import { MarketDataProvider, ProviderFetchResult } from './types';

function resolveFinnhubResolution(tf: Timeframe): {
  resolution: string;
  upstreamTf: Timeframe;
  targetMinutes: number | null;
  lookbackSeconds: number;
} {
  switch (tf) {
    case '1m':
      return { resolution: '1', upstreamTf: '1m', targetMinutes: null, lookbackSeconds: 60 * 300 };
    case '5m':
      return { resolution: '5', upstreamTf: '5m', targetMinutes: null, lookbackSeconds: 300 * 300 };
    case '10m':
      return { resolution: '5', upstreamTf: '5m', targetMinutes: 10, lookbackSeconds: 300 * 360 };
    case '15m':
      return { resolution: '15', upstreamTf: '15m', targetMinutes: null, lookbackSeconds: 900 * 300 };
    case '30m':
      return { resolution: '30', upstreamTf: '30m', targetMinutes: null, lookbackSeconds: 1800 * 300 };
    case '1h':
      return { resolution: '60', upstreamTf: '1h', targetMinutes: null, lookbackSeconds: 3600 * 300 };
    case '4h':
      return { resolution: '60', upstreamTf: '1h', targetMinutes: 240, lookbackSeconds: 3600 * 500 };
  }
}

export class FinnhubProvider implements MarketDataProvider {
  readonly id = 'finnhub';
  readonly name = 'Finnhub Market API';
  readonly requiresApiKey = true;
  readonly envVarName = 'FINNHUB_API_KEY';

  private getApiKey(): string {
    return (process.env.FINNHUB_API_KEY || '').trim();
  }

  isConfigured(): boolean {
    return this.getApiKey().length > 0;
  }

  supportsAsset(asset: AssetDefinition): boolean {
    return !asset.isOtc && Boolean(asset.providerMappings.finnhub);
  }

  async fetchCandles(asset: AssetDefinition, timeframe: Timeframe): Promise<ProviderFetchResult> {
    const apiKey = this.getApiKey();
    if (!apiKey) {
      return {
        ok: false,
        providerName: this.name,
        reason: 'MISSING_CREDENTIALS',
        message: 'FINNHUB_API_KEY is not configured on the server.',
      };
    }

    const symbol = asset.providerMappings.finnhub;
    if (!symbol) {
      return {
        ok: false,
        providerName: this.name,
        reason: 'UNSUPPORTED_ASSET',
        message: `${asset.symbol} is not mapped for Finnhub.`,
      };
    }

    const { resolution, upstreamTf, targetMinutes, lookbackSeconds } =
      resolveFinnhubResolution(timeframe);
    const toSec = Math.floor(Date.now() / 1000);
    const fromSec = toSec - lookbackSeconds;
    const endpoint = asset.category === 'stocks' ? 'stock/candle' : 'forex/candle';

    const url = `https://finnhub.io/api/v1/${endpoint}?symbol=${encodeURIComponent(
      symbol
    )}&resolution=${encodeURIComponent(resolution)}&from=${fromSec}&to=${toSec}&token=${encodeURIComponent(
      apiKey
    )}`;

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 9000);
      const response = await fetch(url, { signal: controller.signal });
      clearTimeout(timeout);

      if (!response.ok) {
        return {
          ok: false,
          providerName: this.name,
          reason: 'UPSTREAM_ERROR',
          message: `Finnhub returned HTTP ${response.status}.`,
        };
      }

      const data = (await response.json()) as {
        s?: string;
        t?: number[];
        o?: number[];
        h?: number[];
        l?: number[];
        c?: number[];
        v?: number[];
        error?: string;
      };

      if (data.s !== 'ok' || !Array.isArray(data.t) || data.t.length === 0) {
        return {
          ok: false,
          providerName: this.name,
          reason: 'UPSTREAM_ERROR',
          message: data.error || `Finnhub status: ${data.s || 'no_data'}`,
        };
      }

      let candles: Candle[] = data.t
        .map((tSec, idx) => ({
          time: Number(tSec) * 1000,
          open: Number(data.o?.[idx]),
          high: Number(data.h?.[idx]),
          low: Number(data.l?.[idx]),
          close: Number(data.c?.[idx]),
          volume: data.v?.[idx] !== undefined ? Number(data.v[idx]) : null,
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
        limitations.push(`${timeframe} candles aggregated from ${upstreamTf} Finnhub bars.`);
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
        message: err instanceof Error ? err.message : 'Failed to connect to Finnhub.',
      };
    }
  }
}
