import { AssetDefinition, Candle, Timeframe } from '../../src/types/trading';

export interface ProviderFetchSuccess {
  ok: true;
  providerName: string;
  candles: Candle[];
  aggregatedFrom: Timeframe | null;
  limitations: string[];
}

export interface ProviderFetchFailure {
  ok: false;
  providerName: string;
  reason: 'MISSING_CREDENTIALS' | 'UNSUPPORTED_ASSET' | 'UNSUPPORTED_TIMEFRAME' | 'UPSTREAM_ERROR';
  message: string;
}

export type ProviderFetchResult = ProviderFetchSuccess | ProviderFetchFailure;

export interface MarketDataProvider {
  readonly id: string;
  readonly name: string;
  readonly requiresApiKey: boolean;
  readonly envVarName: string | null;
  isConfigured(): boolean;
  supportsAsset(asset: AssetDefinition): boolean;
  fetchCandles(asset: AssetDefinition, timeframe: Timeframe): Promise<ProviderFetchResult>;
}
