import { DEFAULT_STRATEGY_CONFIG, getAssetById, TIMEFRAMES } from '../../src/config/assets';
import { AssetDefinition, StrategyConfig, Timeframe } from '../../src/types/trading';

const VALID_TIMEFRAMES = new Set<Timeframe>(TIMEFRAMES.map((t) => t.value));
const VALID_SENSITIVITIES = new Set<StrategyConfig['sensitivity']>([
  'conservative',
  'balanced',
  'aggressive',
]);

export function validateAssetId(raw: unknown): AssetDefinition | null {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > 32) {
    return null;
  }
  return getAssetById(raw) ?? null;
}

export function validateTimeframe(raw: unknown): Timeframe | null {
  if (typeof raw !== 'string') return null;
  return VALID_TIMEFRAMES.has(raw as Timeframe) ? (raw as Timeframe) : null;
}

export function sanitizeStrategyConfig(raw: unknown): StrategyConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_STRATEGY_CONFIG };
  }
  const obj = raw as Record<string, unknown>;

  const sensitivity = VALID_SENSITIVITIES.has(obj.sensitivity as StrategyConfig['sensitivity'])
    ? (obj.sensitivity as StrategyConfig['sensitivity'])
    : DEFAULT_STRATEGY_CONFIG.sensitivity;

  const clampInt = (val: unknown, min: number, max: number, fallback: number): number => {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, Math.round(n)));
  };

  const clampFloat = (val: unknown, min: number, max: number, fallback: number): number => {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  };

  const rsiOversold = clampInt(obj.rsiOversold, 10, 45, DEFAULT_STRATEGY_CONFIG.rsiOversold);
  const rsiOverbought = clampInt(
    obj.rsiOverbought,
    Math.max(55, rsiOversold + 10),
    90,
    DEFAULT_STRATEGY_CONFIG.rsiOverbought
  );

  return {
    sensitivity,
    horizonBars: clampInt(obj.horizonBars, 1, 24, DEFAULT_STRATEGY_CONFIG.horizonBars),
    feeBps: clampFloat(obj.feeBps, 0, 200, DEFAULT_STRATEGY_CONFIG.feeBps),
    slippageBps: clampFloat(obj.slippageBps, 0, 200, DEFAULT_STRATEGY_CONFIG.slippageBps),
    maxStalenessSeconds: clampInt(
      obj.maxStalenessSeconds,
      30,
      86400,
      DEFAULT_STRATEGY_CONFIG.maxStalenessSeconds
    ),
    rsiOversold,
    rsiOverbought,
  };
}
