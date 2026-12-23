import { aggregateCandles } from '../../src/engine/indicators';
import { AssetDefinition, Candle, Timeframe } from '../../src/types/trading';
import { MarketDataProvider, ProviderFetchResult } from './types';

function mapAlphaVantageInterval(tf: Timeframe): {
  interval: string;
  upstreamTf: Timeframe;
  targetMinutes: number | null;
} {
  switch (tf) {
    case '1m':
      return { interval: '1min', upstreamTf: '1m', targetMinutes: null };
    case '5m':
      return { interval: '5min', upstreamTf: '5m', targetMinutes: null };
    case '10m':
      return { interval: '5min', upstreamTf: '5m', targetMinutes: 10 };
    case '15m':
      return { interval: '15min', upstreamTf: '15m', targetMinutes: null };
    case '30m':
      return { interval: '30min', upstreamTf: '30m', targetMinutes: null };
    case '1h':
      return { interval: '60min', upstreamTf: '1h', targetMinutes: null };
    case '4h':
      return { interval: '60min', upstreamTf: '1h', targetMinutes: 240 };
  }
}

export class AlphaVantageProvider implements MarketDataProvider {
  readonly id = 'alphavantage';
  readonly name = 'Alpha Vantage Intraday API';
  readonly requiresApiKey = true;
  readonly envVarName = 'ALPHAVANTAGE_API_KEY';

  private getApiKey(): string {
    return (process.env.ALPHAVANTAGE_API_KEY || '').trim();
  }

  isConfigured(): boolean {
    return this.getApiKey().length > 0;
  }

  supportsAsset(asset: AssetDefinition): boolean {
    return !asset.isOtc && Boolean(asset.providerMappings.alphavantage);
  }

  async fetchCandles(asset: AssetDefinition, timeframe: Timeframe): Promise<ProviderFetchResult> {
    const apiKey = this.getApiKey();
    if (!apiKey) {
      return {
        ok: false,
        providerName: this.name,
        reason: 'MISSING_CREDENTIALS',
        message: 'ALPHAVANTAGE_API_KEY is not configured on the server.',
      };
    }

    const mapping = asset.providerMappings.alphavantage;
    if (!mapping) {
      return {
        ok: false,
        providerName: this.name,
        reason: 'UNSUPPORTED_ASSET',
        message: `${asset.symbol} is not mapped for Alpha Vantage.`,
      };
    }

    const { interval, upstreamTf, targetMinutes } = mapAlphaVantageInterval(timeframe);
    const params = new URLSearchParams({
      function: mapping.functionName,
      interval,
      outputsize: 'full',
      apikey: apiKey,
    });

    if (mapping.functionName === 'FX_INTRADAY') {
      params.set('from_symbol', mapping.from);
      params.set('to_symbol', mapping.to);
    } else {
      params.set('symbol', mapping.from);
    }

    const url = `https://www.alphavantage.co/query?${params.toString()}`;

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
          message: `Alpha Vantage returned HTTP ${response.status}.`,
        };
      }

      const data = (await response.json()) as Record<string, unknown>;
      if (typeof data['Error Message'] === 'string' || typeof data['Note'] === 'string') {
        return {
          ok: false,
          providerName: this.name,
          reason: 'UPSTREAM_ERROR',
          message: String(data['Error Message'] || data['Note']),
        };
      }

      const seriesKey = Object.keys(data).find((k) => k.startsWith('Time Series'));
      if (!seriesKey || typeof data[seriesKey] !== 'object' || !data[seriesKey]) {
        return {
          ok: false,
          providerName: this.name,
          reason: 'UPSTREAM_ERROR',
          message: 'Alpha Vantage response missing intraday time series.',
        };
      }

      const series = data[seriesKey] as Record<string, Record<string, string>>;
      let candles: Candle[] = Object.entries(series)
        .map(([dt, bar]) => {
          const iso = dt.replace(' ', 'T') + 'Z';
          const volRaw = bar['5. volume'] ?? bar['6. volume'];
          const vol = volRaw !== undefined ? Number(volRaw) : null;
          return {
            time: Date.parse(iso),
            open: Number(bar['1. open']),
            high: Number(bar['2. high']),
            low: Number(bar['3. low']),
            close: Number(bar['4. close']),
            volume: vol !== null && Number.isFinite(vol) ? vol : null,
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
      if (targetMinutes !== null) {
        candles = aggregateCandles(candles, targetMinutes);
        limitations.push(`${timeframe} candles aggregated from ${upstreamTf} Alpha Vantage bars.`);
      }

      return {
        ok: true,
        providerName: this.name,
        candles: candles.slice(-360),
        aggregatedFrom: targetMinutes !== null ? upstreamTf : null,
        limitations,
      };
    } catch (err) {
      return {
        ok: false,
        providerName: this.name,
        reason: 'UPSTREAM_ERROR',
        message: err instanceof Error ? err.message : 'Failed to connect to Alpha Vantage.',
      };
    }
  }
}
