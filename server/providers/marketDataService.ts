import { ASSETS, DEFAULT_STRATEGY_CONFIG } from '../../src/config/assets';
import { assessDataFreshness, roundPrice } from '../../src/engine/strategy';
import {
  AssetDefinition,
  MarketCategory,
  MarketDataResult,
  ProviderStatusInfo,
  Timeframe,
} from '../../src/types/trading';
import { AlphaVantageProvider } from './alphaVantageProvider';
import { CoinbaseProvider } from './coinbaseProvider';
import { FinnhubProvider } from './finnhubProvider';
import { KrakenProvider } from './krakenProvider';
import { TwelveDataProvider } from './twelveDataProvider';
import { MarketDataProvider } from './types';

interface CacheEntry {
  expiresAt: number;
  fetchedAt: number;
  candles: MarketDataResult['candles'];
  providerName: string;
  aggregatedFrom: Timeframe | null;
  limitations: string[];
}

function getCacheTtlMs(tf: Timeframe): number {
  switch (tf) {
    case '1m':
      return 15_000;
    case '5m':
    case '10m':
      return 25_000;
    case '15m':
    case '30m':
      return 45_000;
    case '1h':
    case '4h':
      return 90_000;
  }
}

export class MarketDataService {
  private readonly providers: MarketDataProvider[];
  private readonly cache = new Map<string, CacheEntry>();

  constructor(providers?: MarketDataProvider[]) {
    this.providers = providers ?? [
      new KrakenProvider(),
      new CoinbaseProvider(),
      new TwelveDataProvider(),
      new AlphaVantageProvider(),
      new FinnhubProvider(),
    ];
  }

  getProviderStatuses(): ProviderStatusInfo[] {
    const categoriesForProvider = (p: MarketDataProvider): MarketCategory[] => {
      const cats = new Set<MarketCategory>();
      for (const asset of ASSETS) {
        if (p.supportsAsset(asset)) {
          cats.add(asset.category);
        }
      }
      return Array.from(cats);
    };

    return this.providers.map((p) => ({
      id: p.id,
      name: p.name,
      categories: categoriesForProvider(p),
      requiresApiKey: p.requiresApiKey,
      envVarName: p.envVarName,
      configured: p.isConfigured(),
      notes: p.requiresApiKey
        ? p.isConfigured()
          ? 'Server environment credential detected and active.'
          : `Set ${p.envVarName} in server environment secrets to enable live feeds.`
        : 'Public exchange market data feed active without API key.',
    }));
  }

  async getMarketData(
    asset: AssetDefinition,
    timeframe: Timeframe,
    maxStalenessSeconds = DEFAULT_STRATEGY_CONFIG.maxStalenessSeconds,
    bypassCache = false
  ): Promise<MarketDataResult> {
    const now = Date.now();

    if (asset.isOtc) {
      return {
        status: 'UNAVAILABLE',
        asset,
        timeframe,
        candles: [],
        currentPrice: null,
        priceChange: null,
        priceChangePct: null,
        lastCandleTime: null,
        fetchedAt: now,
        freshness: 'UNAVAILABLE',
        providerName: 'No Compatible Provider',
        aggregatedFrom: null,
        limitations: [
          'OTC markets are broker-proprietary and do not match regulated exchange prices.',
          'TradeVision AI marks OTC markets unavailable rather than simulating or scraping non-exchange quotes.',
        ],
        unavailableReason:
          'OTC market feeds are unavailable. No compatible, verified licensed exchange data source exists for proprietary OTC instruments.',
      };
    }

    const cacheKey = `${asset.id}:${timeframe}`;
    const cached = !bypassCache ? this.cache.get(cacheKey) : undefined;
    if (cached && cached.expiresAt > now && cached.candles.length > 0) {
      const lastCandle = cached.candles[cached.candles.length - 1];
      const prevCandle =
        cached.candles.length >= 2 ? cached.candles[cached.candles.length - 2] : lastCandle;
      const freshness = assessDataFreshness(
        lastCandle.time,
        timeframe,
        now,
        maxStalenessSeconds,
        true
      );
      const change = roundPrice(lastCandle.close - prevCandle.close, asset.decimals);
      const changePct =
        prevCandle.close !== 0
          ? Number((((lastCandle.close - prevCandle.close) / prevCandle.close) * 100).toFixed(3))
          : 0;

      return {
        status: 'OK',
        asset,
        timeframe,
        candles: cached.candles,
        currentPrice: roundPrice(lastCandle.close, asset.decimals),
        priceChange: change,
        priceChangePct: changePct,
        lastCandleTime: lastCandle.time,
        fetchedAt: cached.fetchedAt,
        freshness,
        providerName: cached.providerName,
        aggregatedFrom: cached.aggregatedFrom,
        limitations: cached.limitations,
      };
    }

    const supportingProviders = this.providers.filter((p) => p.supportsAsset(asset));
    const configuredProviders = supportingProviders.filter((p) => p.isConfigured());

    if (configuredProviders.length === 0) {
      const requiredEnvVars = supportingProviders
        .map((p) => p.envVarName)
        .filter((v): v is string => Boolean(v));

      return {
        status: 'UNAVAILABLE',
        asset,
        timeframe,
        candles: [],
        currentPrice: null,
        priceChange: null,
        priceChangePct: null,
        lastCandleTime: null,
        fetchedAt: now,
        freshness: 'UNAVAILABLE',
        providerName: 'Credentials Required',
        aggregatedFrom: null,
        limitations: [
          `Real-time ${asset.category} candles require a configured licensed market-data API key on the server.`,
        ],
        unavailableReason: `DATA UNAVAILABLE: No configured market-data provider credentials found for ${asset.symbol}.`,
        requiredEnvVars,
      };
    }

    const errors: string[] = [];
    for (const provider of configuredProviders) {
      const result = await provider.fetchCandles(asset, timeframe);
      if (result.ok && result.candles.length > 0) {
        const candles = result.candles;
        this.cache.set(cacheKey, {
          expiresAt: now + getCacheTtlMs(timeframe),
          fetchedAt: now,
          candles,
          providerName: result.providerName,
          aggregatedFrom: result.aggregatedFrom,
          limitations: result.limitations,
        });

        const lastCandle = candles[candles.length - 1];
        const prevCandle = candles.length >= 2 ? candles[candles.length - 2] : lastCandle;
        const freshness = assessDataFreshness(
          lastCandle.time,
          timeframe,
          now,
          maxStalenessSeconds,
          false
        );
        const change = roundPrice(lastCandle.close - prevCandle.close, asset.decimals);
        const changePct =
          prevCandle.close !== 0
            ? Number((((lastCandle.close - prevCandle.close) / prevCandle.close) * 100).toFixed(3))
            : 0;

        return {
          status: 'OK',
          asset,
          timeframe,
          candles,
          currentPrice: roundPrice(lastCandle.close, asset.decimals),
          priceChange: change,
          priceChangePct: changePct,
          lastCandleTime: lastCandle.time,
          fetchedAt: now,
          freshness,
          providerName: result.providerName,
          aggregatedFrom: result.aggregatedFrom,
          limitations: result.limitations,
        };
      }
      if (!result.ok) {
        errors.push(`${provider.name}: ${result.message}`);
      }
    }

    return {
      status: 'UNAVAILABLE',
      asset,
      timeframe,
      candles: [],
      currentPrice: null,
      priceChange: null,
      priceChangePct: null,
      lastCandleTime: null,
      fetchedAt: now,
      freshness: 'UNAVAILABLE',
      providerName: configuredProviders.map((p) => p.name).join(' / '),
      aggregatedFrom: null,
      limitations: errors,
      unavailableReason: `DATA UNAVAILABLE: Upstream providers did not return usable candles for ${asset.symbol}. ${errors.join(' | ')}`,
    };
  }

  private async fetchLiveSpotPrice(
    asset: AssetDefinition
  ): Promise<{ price: number; providerName: string } | null> {
    // Prefer Kraken public ticker for crypto (zero API key, ~100ms latency)
    if (asset.category === 'crypto' && asset.providerMappings.kraken) {
      try {
        const pair = asset.providerMappings.kraken;
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 3500);
        const res = await fetch(
          `https://api.kraken.com/0/public/Ticker?pair=${encodeURIComponent(pair)}`,
          {
            signal: controller.signal,
            headers: { Accept: 'application/json', 'User-Agent': 'TradeVisionAI/1.0' },
          }
        );
        clearTimeout(timer);
        if (res.ok) {
          const data = (await res.json()) as {
            error?: string[];
            result?: Record<string, { c?: [string, string] }>;
          };
          if (!data.error?.length && data.result) {
            const firstKey = Object.keys(data.result)[0];
            const lastStr = firstKey ? data.result[firstKey]?.c?.[0] : undefined;
            const parsed = Number(lastStr);
            if (Number.isFinite(parsed) && parsed > 0) {
              return { price: parsed, providerName: 'Kraken Public OHLC' };
            }
          }
        }
      } catch {
        // Fallback to Coinbase ticker below
      }
    }

    if (asset.category === 'crypto' && asset.providerMappings.coinbase) {
      try {
        const product = asset.providerMappings.coinbase;
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 3500);
        const res = await fetch(
          `https://api.exchange.coinbase.com/products/${encodeURIComponent(product)}/ticker`,
          {
            signal: controller.signal,
            headers: { Accept: 'application/json', 'User-Agent': 'TradeVisionAI/1.0' },
          }
        );
        clearTimeout(timer);
        if (res.ok) {
          const data = (await res.json()) as { price?: string };
          const parsed = Number(data.price);
          if (Number.isFinite(parsed) && parsed > 0) {
            return { price: parsed, providerName: 'Coinbase Exchange Public API' };
          }
        }
      } catch {
        // Ignore transient failure
      }
    }

    const tdKey = (process.env.TWELVEDATA_API_KEY || '').trim();
    if (tdKey && asset.providerMappings.twelvedata) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 4000);
        const res = await fetch(
          `https://api.twelvedata.com/price?symbol=${encodeURIComponent(
            asset.providerMappings.twelvedata
          )}&apikey=${encodeURIComponent(tdKey)}`,
          { signal: controller.signal }
        );
        clearTimeout(timer);
        if (res.ok) {
          const data = (await res.json()) as { price?: string };
          const parsed = Number(data.price);
          if (Number.isFinite(parsed) && parsed > 0) {
            return { price: parsed, providerName: 'Twelve Data Market API' };
          }
        }
      } catch {
        // Ignore transient failure
      }
    }

    const fhKey = (process.env.FINNHUB_API_KEY || '').trim();
    if (fhKey && asset.providerMappings.finnhub) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 4000);
        const res = await fetch(
          `https://finnhub.io/api/v1/quote?symbol=${encodeURIComponent(
            asset.providerMappings.finnhub
          )}&token=${encodeURIComponent(fhKey)}`,
          { signal: controller.signal }
        );
        clearTimeout(timer);
        if (res.ok) {
          const data = (await res.json()) as { c?: number };
          const parsed = Number(data.c);
          if (Number.isFinite(parsed) && parsed > 0) {
            return { price: parsed, providerName: 'Finnhub Market API' };
          }
        }
      } catch {
        // Ignore transient failure
      }
    }

    return null;
  }

  async getLiveMarketSnapshot(
    asset: AssetDefinition,
    timeframe: Timeframe,
    maxStalenessSeconds = DEFAULT_STRATEGY_CONFIG.maxStalenessSeconds
  ): Promise<MarketDataResult> {
    const base = await this.getMarketData(asset, timeframe, maxStalenessSeconds, false);
    if (base.status !== 'OK' || base.candles.length === 0) {
      return base;
    }

    const tick = await this.fetchLiveSpotPrice(asset);
    if (!tick) {
      return base;
    }

    const now = Date.now();
    const tfMinutes =
      timeframe === '1m'
        ? 1
        : timeframe === '5m'
        ? 5
        : timeframe === '10m'
        ? 10
        : timeframe === '15m'
        ? 15
        : timeframe === '30m'
        ? 30
        : timeframe === '1h'
        ? 60
        : 240;
    const tfMs = tfMinutes * 60_000;
    const currentBucketTime = Math.floor(now / tfMs) * tfMs;

    const updatedCandles = base.candles.map((c) => ({ ...c }));
    const last = updatedCandles[updatedCandles.length - 1];

    if (currentBucketTime > last.time) {
      const openPrice = last.close;
      updatedCandles.push({
        time: currentBucketTime,
        open: openPrice,
        high: Math.max(openPrice, tick.price),
        low: Math.min(openPrice, tick.price),
        close: tick.price,
        volume: null,
      });
      if (updatedCandles.length > 360) {
        updatedCandles.shift();
      }
    } else {
      last.close = tick.price;
      last.high = Math.max(last.high, tick.price);
      last.low = Math.min(last.low, tick.price);
    }

    const latest = updatedCandles[updatedCandles.length - 1];
    const prev = updatedCandles.length >= 2 ? updatedCandles[updatedCandles.length - 2] : latest;
    const change = roundPrice(latest.close - prev.close, asset.decimals);
    const changePct =
      prev.close !== 0
        ? Number((((latest.close - prev.close) / prev.close) * 100).toFixed(3))
        : 0;

    const cacheKey = `${asset.id}:${timeframe}`;
    this.cache.set(cacheKey, {
      expiresAt: now + getCacheTtlMs(timeframe),
      fetchedAt: now,
      candles: updatedCandles,
      providerName: base.providerName,
      aggregatedFrom: base.aggregatedFrom,
      limitations: base.limitations,
    });

    return {
      ...base,
      candles: updatedCandles,
      currentPrice: roundPrice(latest.close, asset.decimals),
      priceChange: change,
      priceChangePct: changePct,
      lastCandleTime: latest.time,
      fetchedAt: now,
      freshness: 'LIVE',
    };
  }
}

export const marketDataService = new MarketDataService();
