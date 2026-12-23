import { TradableMarketCategory } from '../types/trading';

export const TRADABLE_MARKETS: TradableMarketCategory[] = [
  'crypto',
  'forex',
  'commodities',
  'stocks',
  'indices',
];

export const MARKET_OPTION_DETAILS: {
  id: TradableMarketCategory;
  label: string;
  subtitle: string;
}[] = [
  { id: 'crypto', label: 'Cryptocurrency', subtitle: 'BTC/USD, ETH/USD, SOL/USD, XRP/USD' },
  { id: 'forex', label: 'Forex', subtitle: 'EUR/USD, GBP/USD, USD/JPY, AUD/USD' },
  { id: 'commodities', label: 'Gold & Commodities', subtitle: 'XAU/USD, XAG/USD, WTI Crude' },
  { id: 'stocks', label: 'Stocks', subtitle: 'AAPL, NVDA, MSFT, TSLA' },
  { id: 'indices', label: 'Market Indices', subtitle: 'SPX, NDX, DJI' },
];

export interface ProfileFormInput {
  fullName: string;
  mobileNumber: string;
  tradeAllMarkets: boolean;
  preferredMarkets: TradableMarketCategory[];
}

export function validateProfileInput(input: ProfileFormInput): string | null {
  const name = input.fullName.trim();
  if (name.length < 2 || name.length > 80) {
    return 'Full name must be between 2 and 80 characters.';
  }
  const phone = input.mobileNumber.trim();
  if (!/^\+?[0-9\-\s()]{7,24}$/.test(phone)) {
    return 'Enter a valid mobile number (7 to 24 digits/characters, e.g. +1 555 234 5678).';
  }
  if (!input.tradeAllMarkets && input.preferredMarkets.length === 0) {
    return 'Select at least one trading market or choose All Markets.';
  }
  return null;
}

export function normalizePreferredMarkets(input: ProfileFormInput): TradableMarketCategory[] {
  if (input.tradeAllMarkets) {
    return [...TRADABLE_MARKETS];
  }
  return Array.from(new Set(input.preferredMarkets)).filter((m) =>
    TRADABLE_MARKETS.includes(m)
  );
}
