export type MarketCategory =
  | 'crypto'
  | 'forex'
  | 'commodities'
  | 'stocks'
  | 'indices'
  | 'otc';

export type TradableMarketCategory = Exclude<MarketCategory, 'otc'>;

export type Timeframe = '1m' | '5m' | '10m' | '15m' | '30m' | '1h' | '4h';

export interface AssetDefinition {
  id: string;
  symbol: string;
  name: string;
  category: MarketCategory;
  decimals: number;
  baseCurrency: string;
  quoteCurrency: string;
  isOtc?: boolean;
  providerMappings: {
    kraken?: string;
    coinbase?: string;
    twelvedata?: string;
    alphavantage?: { from: string; to: string; functionName: 'FX_INTRADAY' | 'TIME_SERIES_INTRADAY' };
    finnhub?: string;
  };
}

export interface Candle {
  time: number; // Epoch milliseconds (bar open time)
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number | null;
}

export type DataFreshness = 'LIVE' | 'CACHED' | 'STALE' | 'UNAVAILABLE';

export interface MarketDataResult {
  status: 'OK' | 'UNAVAILABLE';
  asset: AssetDefinition;
  timeframe: Timeframe;
  candles: Candle[];
  currentPrice: number | null;
  priceChange: number | null;
  priceChangePct: number | null;
  lastCandleTime: number | null;
  fetchedAt: number;
  freshness: DataFreshness;
  providerName: string;
  aggregatedFrom: Timeframe | null;
  limitations: string[];
  unavailableReason?: string;
  requiredEnvVars?: string[];
}

export interface IndicatorSeries {
  ema9: (number | null)[];
  ema21: (number | null)[];
  ema50: (number | null)[];
  rsi14: (number | null)[];
  macdLine: (number | null)[];
  macdSignal: (number | null)[];
  macdHistogram: (number | null)[];
  atr14: (number | null)[];
}

export interface SupportResistanceLevels {
  supports: number[];
  resistances: number[];
  nearestSupport: number | null;
  nearestResistance: number | null;
}

export type TrendDirection = 'BULLISH' | 'BEARISH' | 'SIDEWAYS';

export interface IndicatorSummary {
  ema9: number | null;
  ema21: number | null;
  ema50: number | null;
  rsi14: number | null;
  macdLine: number | null;
  macdSignal: (number | null);
  macdHistogram: number | null;
  atr14: number | null;
  nearestSupport: number | null;
  nearestResistance: number | null;
  supports: number[];
  resistances: number[];
  trendDirection: TrendDirection;
  volumeAvailable: boolean;
  latestVolume: number | null;
}

export type SignalDirection = 'UP / BUY' | 'DOWN / SELL' | 'WAIT / NO TRADE';

export type ActionVerdict = 'TRADE_NOW_BUY' | 'TRADE_NOW_SELL' | 'DO_NOT_TRADE';

export interface StructuredAISummary {
  actionVerdict: ActionVerdict;
  headline: string;
  shouldTradeNowReason: string;
  marketRegime: string;
  keyRisks: string[];
  executionChecklist: string[];
  source: 'gemini' | 'algorithmic';
}

export type StrategySensitivity = 'conservative' | 'balanced' | 'aggressive';

export interface StrategyConfig {
  sensitivity: StrategySensitivity;
  horizonBars: number;
  feeBps: number;
  slippageBps: number;
  maxStalenessSeconds: number;
  rsiOversold: number;
  rsiOverbought: number;
}

export interface SignalFactor {
  name: string;
  bias: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
  scoreContribution: number;
  detail: string;
}

export interface TradingSignal {
  id: string;
  assetId: string;
  symbol: string;
  timeframe: Timeframe;
  direction: SignalDirection;
  currentPrice: number;
  entryReferencePrice: number | null;
  invalidationLevel: number | null;
  modelConfidenceScore: number;
  compositeScore: number;
  generatedAt: number;
  dataTimestamp: number;
  dataFreshness: DataFreshness;
  providerName: string;
  horizonBars: number;
  evaluateAfter: number;
  factors: SignalFactor[];
  explanation: string;
  aiCommentary: string | null;
  aiCommentarySource: 'gemini' | 'deterministic';
  aiSummary?: StructuredAISummary;
  riskWarning: string;
  strategyConfig: StrategyConfig;
}

export type PaperOutcome =
  | 'PENDING'
  | 'WIN'
  | 'LOSS'
  | 'BREAKEVEN'
  | 'WAIT_OBSERVED';

export interface PaperSignalRecord extends TradingSignal {
  outcome: PaperOutcome;
  evaluatedAt: number | null;
  exitPrice: number | null;
  grossReturnPct: number | null;
  netReturnPct: number | null;
  evaluationNote: string | null;
}

export interface BacktestTrade {
  entryTime: number;
  exitTime: number;
  direction: 'UP / BUY' | 'DOWN / SELL';
  entryPrice: number;
  exitPrice: number;
  invalidationLevel: number;
  stoppedOut: boolean;
  grossReturnPct: number;
  netReturnPct: number;
  confidenceScore: number;
}

export interface BacktestResult {
  assetId: string;
  symbol: string;
  timeframe: Timeframe;
  providerName: string;
  totalBarsAnalyzed: number;
  warmupBars: number;
  sampleSize: number;
  waitSignals: number;
  wins: number;
  losses: number;
  breakeven: number;
  winRatePct: number | null;
  grossReturnPct: number;
  netReturnPct: number;
  profitFactor: number | null;
  maxDrawdownPct: number;
  avgTradeReturnPct: number | null;
  feeBps: number;
  slippageBps: number;
  horizonBars: number;
  trades: BacktestTrade[];
  equityCurve: { time: number; equity: number }[];
  methodologyNote: string;
}

export interface ProviderStatusInfo {
  id: string;
  name: string;
  categories: MarketCategory[];
  requiresApiKey: boolean;
  envVarName: string | null;
  configured: boolean;
  notes: string;
}

export interface TraderProfile {
  uid: string;
  email: string;
  fullName: string;
  mobileNumber: string;
  tradeAllMarkets: boolean;
  preferredMarkets: TradableMarketCategory[];
  onboardingCompleted: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}
