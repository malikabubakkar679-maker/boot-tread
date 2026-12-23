import { aggregateCandles } from '../../src/engine/indicators';
import { AssetDefinition, Candle, Timeframe } from '../../src/types/trading';
import { MarketDataProvider, ProviderFetchResult } from './types';

const TWELVEDATA_INTERVAL_MAP: Record<Exclude<Timeframe, '10m'>, string> = {
  '1m': '1min',
  '5m': '5min',
  '15m': '15min',
  '30m': '30min',
  '1h': '1h',
  '4h': '4h',
};

export class TwelveDataProvider implements MarketDataProvider {
  readonly id = 'twelvedata';
  readonly name = 'Twelve Data Market API';
  readonly requiresApiKey = true;
  readonly envVarName = 'TWELVEDATA_API_KEY';

  private getApiKey(): string {
    return (process.env.TWELVEDATA_API_KEY || '').trim();
  }

  isConfigured(): boolean {
    return this.getApiKey().length > 0;
  }

  supportsAsset(asset: AssetDefinition): boolean {
    return !asset.isOtc && Boolean(asset.providerMappings.twelvedata);
  }

  async fetchCandles(asset: AssetDefinition, timeframe: Timeframe): Promise<ProviderFetchResult> {
    const apiKey = this.getApiKey();
    if (!apiKey) {
      return {
        ok: false,
        providerName: this.name,
        reason: 'MISSING_CREDENTIALS',
        message: 'TWELVEDATA_API_KEY is not configured on the server.',
      };
    }

    const symbol = asset.providerMappings.twelvedata;
    if (!symbol) {
      return {
        ok: false,
        providerName: this.name,
        reason: 'UNSUPPORTED_ASSET',
        message: `${asset.symbol} is not mapped for Twelve Data.`,
      };
    }

    const needs10m = timeframe === '10m';
    const upstreamTf: Exclude<Timeframe, '10m'> = needs10m ? '5m' : timeframe;
    const interval = TWELVEDATA_INTERVAL_MAP[upstreamTf];

    const url = `https://api.twelvedata.com/time_series?symbol=${encodeURIComponent(
      symbol
    )}&interval=${encodeURIComponent(interval)}&outputsize=300&timezone=UTC&apikey=${encodeURIComponent(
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
          message: `Twelve Data returned HTTP ${response.status}.`,
        };
      }

      const data = (await response.json()) as {
        status?: string;
        message?: string;
        values?: Array<{
          datetime: string;
          open: string;
          high: string;
          low: string;
          close: string;
          volume?: string;
        }>;
      };

      if (data.status === 'error' || !Array.isArray(data.values)) {
        return {
          ok: false,
          providerName: this.name,
          reason: 'UPSTREAM_ERROR',
          message: data.message || 'Twelve Data returned no time-series values.',
        };
      }

      let candles: Candle[] = data.values
        .map((v) => {
          const iso = v.datetime.includes('T') ? v.datetime : v.datetime.replace(' ', 'T') + 'Z';
          const parsedVol = v.volume !== undefined ? Number(v.volume) : null;
          return {
            time: Date.parse(iso),
            open: Number(v.open),
            high: Number(v.high),
            low: Number(v.low),
            close: Number(v.close),
            volume: parsedVol !== null && Number.isFinite(parsedVol) ? parsedVol : null,
          };
        })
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
      if (needs10m) {
        candles = aggregateCandles(candles, 10);
        limitations.push('10m candles aggregated from 5min Twelve Data bars.');
      }
      if (!candles.some((c) => c.volume !== null)) {
        limitations.push('Volume is not reported by this feed for spot FX/index pairs.');
      }

      return {
        ok: true,
        providerName: this.name,
        candles,
        aggregatedFrom: needs10m ? '5m' : null,
        limitations,
      };
    } catch (err) {
      return {
        ok: false,
        providerName: this.name,
        reason: 'UPSTREAM_ERROR',
        message: err instanceof Error ? err.message : 'Failed to connect to Twelve Data.',
      };
    }
  }
}
