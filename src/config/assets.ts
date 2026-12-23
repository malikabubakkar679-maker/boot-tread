import { AssetDefinition, MarketCategory, StrategyConfig, Timeframe } from '../types/trading';

export const TIMEFRAMES: { value: Timeframe; label: string; minutes: number }[] = [
  { value: '1m', label: '1m', minutes: 1 },
  { value: '5m', label: '5m', minutes: 5 },
  { value: '10m', label: '10m', minutes: 10 },
  { value: '15m', label: '15m', minutes: 15 },
  { value: '30m', label: '30m', minutes: 30 },
  { value: '1h', label: '1h', minutes: 60 },
  { value: '4h', label: '4h', minutes: 240 },
];

export const CATEGORY_LABELS: Record<MarketCategory, string> = {
  crypto: 'Cryptocurrency',
  forex: 'Forex',
  commodities: 'Gold & Commodities',
  stocks: 'Stocks',
  indices: 'Market Indices',
  otc: 'OTC Markets',
};

export const DEFAULT_STRATEGY_CONFIG: StrategyConfig = {
  sensitivity: 'balanced',
  horizonBars: 5,
  feeBps: 10, // 0.10% per side (0.20% round-trip)
  slippageBps: 5, // 0.05% per execution
  maxStalenessSeconds: 300, // 5 minutes beyond bar close
  rsiOversold: 30,
  rsiOverbought: 70,
};

export const ASSETS: AssetDefinition[] = [
  // Cryptocurrency (Live via Kraken & Coinbase public exchange APIs)
  {
    id: 'BTC-USD',
    symbol: 'BTC/USD',
    name: 'Bitcoin / US Dollar',
    category: 'crypto',
    decimals: 2,
    baseCurrency: 'BTC',
    quoteCurrency: 'USD',
    providerMappings: {
      kraken: 'XBTUSD',
      coinbase: 'BTC-USD',
      twelvedata: 'BTC/USD',
    },
  },
  {
    id: 'ETH-USD',
    symbol: 'ETH/USD',
    name: 'Ethereum / US Dollar',
    category: 'crypto',
    decimals: 2,
    baseCurrency: 'ETH',
    quoteCurrency: 'USD',
    providerMappings: {
      kraken: 'ETHUSD',
      coinbase: 'ETH-USD',
      twelvedata: 'ETH/USD',
    },
  },
  {
    id: 'SOL-USD',
    symbol: 'SOL/USD',
    name: 'Solana / US Dollar',
    category: 'crypto',
    decimals: 2,
    baseCurrency: 'SOL',
    quoteCurrency: 'USD',
    providerMappings: {
      kraken: 'SOLUSD',
      coinbase: 'SOL-USD',
      twelvedata: 'SOL/USD',
    },
  },
  {
    id: 'XRP-USD',
    symbol: 'XRP/USD',
    name: 'Ripple / US Dollar',
    category: 'crypto',
    decimals: 4,
    baseCurrency: 'XRP',
    quoteCurrency: 'USD',
    providerMappings: {
      kraken: 'XRPUSD',
      coinbase: 'XRP-USD',
      twelvedata: 'XRP/USD',
    },
  },

  // Forex (Requires TWELVEDATA_API_KEY, ALPHAVANTAGE_API_KEY, or FINNHUB_API_KEY)
  {
    id: 'EUR-USD',
    symbol: 'EUR/USD',
    name: 'Euro / US Dollar',
    category: 'forex',
    decimals: 5,
    baseCurrency: 'EUR',
    quoteCurrency: 'USD',
    providerMappings: {
      twelvedata: 'EUR/USD',
      alphavantage: { from: 'EUR', to: 'USD', functionName: 'FX_INTRADAY' },
      finnhub: 'OANDA:EUR_USD',
    },
  },
  {
    id: 'GBP-USD',
    symbol: 'GBP/USD',
    name: 'British Pound / US Dollar',
    category: 'forex',
    decimals: 5,
    baseCurrency: 'GBP',
    quoteCurrency: 'USD',
    providerMappings: {
      twelvedata: 'GBP/USD',
      alphavantage: { from: 'GBP', to: 'USD', functionName: 'FX_INTRADAY' },
      finnhub: 'OANDA:GBP_USD',
    },
  },
  {
    id: 'USD-JPY',
    symbol: 'USD/JPY',
    name: 'US Dollar / Japanese Yen',
    category: 'forex',
    decimals: 3,
    baseCurrency: 'USD',
    quoteCurrency: 'JPY',
    providerMappings: {
      twelvedata: 'USD/JPY',
      alphavantage: { from: 'USD', to: 'JPY', functionName: 'FX_INTRADAY' },
      finnhub: 'OANDA:USD_JPY',
    },
  },
  {
    id: 'AUD-USD',
    symbol: 'AUD/USD',
    name: 'Australian Dollar / US Dollar',
    category: 'forex',
    decimals: 5,
    baseCurrency: 'AUD',
    quoteCurrency: 'USD',
    providerMappings: {
      twelvedata: 'AUD/USD',
      alphavantage: { from: 'AUD', to: 'USD', functionName: 'FX_INTRADAY' },
      finnhub: 'OANDA:AUD_USD',
    },
  },

  // Gold & Commodities (Requires TWELVEDATA_API_KEY)
  {
    id: 'XAU-USD',
    symbol: 'XAU/USD',
    name: 'Spot Gold / US Dollar',
    category: 'commodities',
    decimals: 2,
    baseCurrency: 'XAU',
    quoteCurrency: 'USD',
    providerMappings: {
      twelvedata: 'XAU/USD',
      finnhub: 'OANDA:XAU_USD',
    },
  },
  {
    id: 'XAG-USD',
    symbol: 'XAG/USD',
    name: 'Spot Silver / US Dollar',
    category: 'commodities',
    decimals: 3,
    baseCurrency: 'XAG',
    quoteCurrency: 'USD',
    providerMappings: {
      twelvedata: 'XAG/USD',
      finnhub: 'OANDA:XAG_USD',
    },
  },
  {
    id: 'WTI-USD',
    symbol: 'WTI/USD',
    name: 'WTI Crude Oil',
    category: 'commodities',
    decimals: 2,
    baseCurrency: 'WTI',
    quoteCurrency: 'USD',
    providerMappings: {
      twelvedata: 'WTI/USD',
    },
  },

  // Stocks (Requires TWELVEDATA_API_KEY, ALPHAVANTAGE_API_KEY, or FINNHUB_API_KEY)
  {
    id: 'AAPL',
    symbol: 'AAPL',
    name: 'Apple Inc.',
    category: 'stocks',
    decimals: 2,
    baseCurrency: 'AAPL',
    quoteCurrency: 'USD',
    providerMappings: {
      twelvedata: 'AAPL',
      alphavantage: { from: 'AAPL', to: 'USD', functionName: 'TIME_SERIES_INTRADAY' },
      finnhub: 'AAPL',
    },
  },
  {
    id: 'NVDA',
    symbol: 'NVDA',
    name: 'NVIDIA Corporation',
    category: 'stocks',
    decimals: 2,
    baseCurrency: 'NVDA',
    quoteCurrency: 'USD',
    providerMappings: {
      twelvedata: 'NVDA',
      alphavantage: { from: 'NVDA', to: 'USD', functionName: 'TIME_SERIES_INTRADAY' },
      finnhub: 'NVDA',
    },
  },
  {
    id: 'MSFT',
    symbol: 'MSFT',
    name: 'Microsoft Corporation',
    category: 'stocks',
    decimals: 2,
    baseCurrency: 'MSFT',
    quoteCurrency: 'USD',
    providerMappings: {
      twelvedata: 'MSFT',
      alphavantage: { from: 'MSFT', to: 'USD', functionName: 'TIME_SERIES_INTRADAY' },
      finnhub: 'MSFT',
    },
  },

  // Market Indices (Requires TWELVEDATA_API_KEY)
  {
    id: 'SPX',
    symbol: 'SPX',
    name: 'S&P 500 Index',
    category: 'indices',
    decimals: 2,
    baseCurrency: 'SPX',
    quoteCurrency: 'USD',
    providerMappings: {
      twelvedata: 'SPX',
    },
  },
  {
    id: 'NDX',
    symbol: 'NDX',
    name: 'Nasdaq 100 Index',
    category: 'indices',
    decimals: 2,
    baseCurrency: 'NDX',
    quoteCurrency: 'USD',
    providerMappings: {
      twelvedata: 'NDX',
    },
  },

  // OTC Markets (Explicitly unavailable — no standardized public exchange feed)
  {
    id: 'EUR-USD-OTC',
    symbol: 'EUR/USD (OTC)',
    name: 'Euro / US Dollar — Proprietary OTC',
    category: 'otc',
    decimals: 5,
    baseCurrency: 'EUR',
    quoteCurrency: 'USD',
    isOtc: true,
    providerMappings: {},
  },
  {
    id: 'GBP-USD-OTC',
    symbol: 'GBP/USD (OTC)',
    name: 'British Pound / US Dollar — Proprietary OTC',
    category: 'otc',
    decimals: 5,
    baseCurrency: 'GBP',
    quoteCurrency: 'USD',
    isOtc: true,
    providerMappings: {},
  },
  {
    id: 'XAU-USD-OTC',
    symbol: 'XAU/USD (OTC)',
    name: 'Gold / US Dollar — Proprietary OTC',
    category: 'otc',
    decimals: 2,
    baseCurrency: 'XAU',
    quoteCurrency: 'USD',
    isOtc: true,
    providerMappings: {},
  },
];

export function getAssetById(assetId: string): AssetDefinition | undefined {
  return ASSETS.find((a) => a.id === assetId);
}

export function getTimeframeMinutes(tf: Timeframe): number {
  const found = TIMEFRAMES.find((t) => t.value === tf);
  return found ? found.minutes : 15;
}
