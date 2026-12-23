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
}

export const marketDataService = new MarketDataService();
