import React, { useState } from 'react';
import { SlidersHorizontal, ShieldAlert } from 'lucide-react';
import {
  AssetDefinition,
  DataFreshness,
  StrategyConfig,
  Timeframe,
  TradingSignal,
} from '../types/trading';
import { formatPrice, formatTimestamp } from '../utils/format';

interface SignalPanelProps {
  asset: AssetDefinition;
  timeframe: Timeframe;
  freshness: DataFreshness;
  marketLoading: boolean;
  config: StrategyConfig;
  onChangeConfig: (next: StrategyConfig) => void;
  onGenerateSignal: () => void;
  isGenerating: boolean;
  signal: TradingSignal | null;
  signalError: string | null;
}

export const SignalPanel: React.FC<SignalPanelProps> = ({
  asset,
  timeframe,
  freshness,
  marketLoading,
  config,
  onChangeConfig,
  onGenerateSignal,
  isGenerating,
  signal,
  signalError,
}) => {
  const [showSettings, setShowSettings] = useState(false);

  const canGenerate = !marketLoading && (freshness === 'LIVE' || freshness === 'CACHED');

  const directionStyles = (dir: TradingSignal['direction']) => {
    if (dir === 'UP / BUY') {
      return {
        text: 'text-emerald-400',
        border: 'border-emerald-500/40',
        bg: 'bg-emerald-500/10',
      };
    }
    if (dir === 'DOWN / SELL') {
      return {
        text: 'text-rose-400',
        border: 'border-rose-500/40',
        bg: 'bg-rose-500/10',
      };
    }
    return {
      text: 'text-amber-400',
      border: 'border-amber-500/40',
      bg: 'bg-amber-500/10',
    };
  };

  return (
    <aside
      aria-label="Signal Generation and Strategy"
      className="flex flex-col bg-[#11161E] border-t lg:border-t-0 lg:border-l border-[#232B38] w-full lg:w-80 xl:w-96 shrink-0"
    >
      {/* Header & Strategy Settings Toggle */}
      <div className="p-4 border-b border-[#232B38] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-100">
              Signal Engine
            </h2>
            <p className="text-xs text-slate-400">
              {asset.symbol} · {timeframe} · {config.sensitivity}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowSettings((s) => !s)}
            aria-expanded={showSettings}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-300 bg-[#161C26] hover:bg-[#1E2634] border border-[#232B38] rounded-md transition-colors"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
            Strategy
          </button>
        </div>

        {showSettings && (
          <div className="p-3 bg-[#0A0D12] border border-[#232B38] rounded-md space-y-3 text-xs">
            <div>
              <label htmlFor="strategy-sensitivity" className="block text-slate-300 mb-1">
                Sensitivity Mode
              </label>
              <select
                id="strategy-sensitivity"
                value={config.sensitivity}
                onChange={(e) =>
                  onChangeConfig({
                    ...config,
                    sensitivity: e.target.value as StrategyConfig['sensitivity'],
                  })
                }
                className="w-full px-2.5 py-1.5 bg-[#11161E] border border-[#232B38] rounded text-slate-100 focus:outline-none focus:border-[#38BDF8]"
              >
                <option value="conservative">Conservative (Strict Confluence)</option>
                <option value="balanced">Balanced (Default)</option>
                <option value="aggressive">Aggressive (Lower Threshold)</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="strategy-horizon" className="block text-slate-300 mb-1">
                  Horizon (Bars)
                </label>
                <input
                  id="strategy-horizon"
                  type="number"
                  min={1}
                  max={24}
                  value={config.horizonBars}
                  onChange={(e) =>
                    onChangeConfig({
                      ...config,
                      horizonBars: Math.max(1, Math.min(24, Number(e.target.value) || 5)),
                    })
                  }
                  className="w-full px-2.5 py-1.5 bg-[#11161E] border border-[#232B38] rounded font-mono tabular-nums text-slate-100"
                />
              </div>
              <div>
                <label htmlFor="strategy-staleness" className="block text-slate-300 mb-1">
                  Max Stale (sec)
                </label>
                <input
                  id="strategy-staleness"
                  type="number"
                  min={30}
                  max={3600}
                  value={config.maxStalenessSeconds}
                  onChange={(e) =>
                    onChangeConfig({
                      ...config,
                      maxStalenessSeconds: Math.max(30, Number(e.target.value) || 300),
                    })
                  }
                  className="w-full px-2.5 py-1.5 bg-[#11161E] border border-[#232B38] rounded font-mono tabular-nums text-slate-100"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="strategy-fee" className="block text-slate-300 mb-1">
                  Fee / side (bps)
                </label>
                <input
                  id="strategy-fee"
                  type="number"
                  min={0}
                  max={100}
                  value={config.feeBps}
                  onChange={(e) =>
                    onChangeConfig({
                      ...config,
                      feeBps: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="w-full px-2.5 py-1.5 bg-[#11161E] border border-[#232B38] rounded font-mono tabular-nums text-slate-100"
                />
              </div>
              <div>
                <label htmlFor="strategy-slippage" className="block text-slate-300 mb-1">
                  Slippage (bps)
                </label>
                <input
                  id="strategy-slippage"
                  type="number"
                  min={0}
                  max={100}
                  value={config.slippageBps}
                  onChange={(e) =>
                    onChangeConfig({
                      ...config,
                      slippageBps: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="w-full px-2.5 py-1.5 bg-[#11161E] border border-[#232B38] rounded font-mono tabular-nums text-slate-100"
                />
              </div>
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={onGenerateSignal}
          disabled={!canGenerate || isGenerating}
          data-testid="panel-generate-signal-btn"
          className="w-full py-2.5 px-4 text-sm font-semibold rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-[#1E293B] disabled:text-slate-500 disabled:cursor-not-allowed text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]"
        >
          {isGenerating
            ? 'Evaluating Indicators...'
            : marketLoading
            ? 'Loading Market Feed...'
            : !canGenerate
            ? 'Signal Blocked (Data Unavailable)'
            : 'GENERATE SIGNAL'}
        </button>

        {!marketLoading && !canGenerate && (
          <p className="text-[11px] text-amber-400 leading-relaxed">
            Live signal generation is disabled because {asset.symbol} data is {freshness}.
          </p>
        )}

        {signalError && (
          <div
            role="alert"
            className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-md text-xs text-rose-300"
          >
            {signalError}
          </div>
        )}
      </div>

      {/* Signal Output Card */}
      <div className="p-4 flex-1 overflow-y-auto space-y-4">
        {!signal ? (
          <div className="py-10 text-center space-y-2">
            <div className="font-display text-sm font-medium text-slate-200">
              No Active Signal Generated
            </div>
            <p className="text-xs text-slate-400 max-w-xs mx-auto leading-relaxed">
              Select a live instrument and timeframe, review indicator alignment, then click{' '}
              <span className="text-slate-200 font-medium">GENERATE SIGNAL</span> to evaluate the
              strategy and log a paper-trade record.
            </p>
          </div>
        ) : (
          <div data-testid="signal-result-card" className="space-y-4">
            {/* Direction & AI Decision Header */}
            <div
              className={`p-4 rounded-md border ${directionStyles(signal.direction).border} ${
                directionStyles(signal.direction).bg
              }`}
            >
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>
                  {signal.symbol} · {signal.timeframe}
                </span>
                <span className="font-mono">{signal.dataFreshness}</span>
              </div>
              <div
                className={`mt-1.5 font-display text-2xl font-bold tracking-tight ${
                  directionStyles(signal.direction).text
                }`}
              >
                {signal.direction}
              </div>

              {signal.aiSummary && (
                <div
                  data-testid="ai-trade-decision-banner"
                  className="mt-2.5 pt-2.5 border-t border-white/10 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                    <span className="font-semibold text-slate-100">
                      {signal.aiSummary.actionVerdict === 'DO_NOT_TRADE'
                        ? 'VERDICT: DO NOT TRADE NOW'
                        : signal.aiSummary.actionVerdict === 'TRADE_NOW_BUY'
                        ? 'VERDICT: TRADE NOW (BUY)'
                        : 'VERDICT: TRADE NOW (SELL)'}
                    </span>
                    <span className="text-slate-400">
                      {signal.aiSummary.source === 'gemini' ? 'Gemini + Quant' : 'Quant Engine'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-200 leading-relaxed">
                    {signal.aiSummary.shouldTradeNowReason}
                  </p>
                </div>
              )}

              <div className="mt-3 flex items-center justify-between text-xs">
                <span className="text-slate-300">Model Confidence Score</span>
                <span className="font-mono tabular-nums font-semibold text-slate-100">
                  {signal.modelConfidenceScore} / 100
                </span>
              </div>
              <p className="mt-1 text-[11px] text-slate-400">
                Heuristic indicator alignment score only — not a verified win probability.
              </p>
            </div>

            {/* Key Price References */}
            <div className="grid grid-cols-2 gap-3 pb-3 border-b border-[#232B38] text-xs">
              <div>
                <div className="text-slate-400">Market Price</div>
                <div className="mt-0.5 font-mono tabular-nums font-semibold text-slate-100">
                  {formatPrice(signal.currentPrice, asset.decimals)}
                </div>
              </div>
              <div>
                <div className="text-slate-400">Entry Reference</div>
                <div className="mt-0.5 font-mono tabular-nums font-semibold text-slate-100">
                  {signal.entryReferencePrice !== null
                    ? formatPrice(signal.entryReferencePrice, asset.decimals)
                    : 'N/A (WAIT)'}
                </div>
              </div>
              <div>
                <div className="text-slate-400">Invalidation Level</div>
                <div className="mt-0.5 font-mono tabular-nums font-semibold text-amber-400">
                  {signal.invalidationLevel !== null
                    ? formatPrice(signal.invalidationLevel, asset.decimals)
                    : 'N/A'}
                </div>
              </div>
              <div>
                <div className="text-slate-400">Evaluation Horizon</div>
                <div className="mt-0.5 font-mono tabular-nums text-slate-200">
                  {signal.horizonBars} bars ({signal.timeframe})
                </div>
              </div>
            </div>

            {/* AI Summarization Details & Strategy Assessment */}
            <div className="space-y-2.5 pb-3 border-b border-[#232B38]">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-slate-200">AI Trade Summary</h3>
                {signal.aiSummary?.marketRegime && (
                  <span className="text-[11px] font-mono text-sky-400 truncate">
                    {signal.aiSummary.marketRegime}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">{signal.explanation}</p>

              {signal.aiSummary && signal.aiSummary.executionChecklist.length > 0 && (
                <div className="p-2.5 bg-[#0A0D12] border border-[#232B38] rounded space-y-1.5">
                  <div className="text-[11px] font-semibold text-slate-200">
                    Execution Checklist
                  </div>
                  <ul className="space-y-1 text-[11px] text-slate-300 list-disc pl-4">
                    {signal.aiSummary.executionChecklist.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}

              {signal.aiSummary && signal.aiSummary.keyRisks.length > 0 && (
                <div className="p-2.5 bg-[#0A0D12] border border-[#232B38] rounded space-y-1.5">
                  <div className="text-[11px] font-semibold text-amber-400">Key Risk Notes</div>
                  <ul className="space-y-1 text-[11px] text-slate-400 list-disc pl-4">
                    {signal.aiSummary.keyRisks.map((risk, idx) => (
                      <li key={idx}>{risk}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* Factor Breakdown */}
            <div className="space-y-2 pb-3 border-b border-[#232B38]">
              <h3 className="text-xs font-semibold text-slate-200">Indicator Factor Breakdown</h3>
              <ul className="space-y-2">
                {signal.factors.map((factor) => {
                  const biasColor =
                    factor.bias === 'BULLISH'
                      ? 'text-emerald-400'
                      : factor.bias === 'BEARISH'
                      ? 'text-rose-400'
                      : 'text-slate-400';
                  return (
                    <li key={factor.name} className="text-xs space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-slate-200">{factor.name}</span>
                        <span className={`font-mono tabular-nums text-[11px] ${biasColor}`}>
                          {factor.bias} ({factor.scoreContribution > 0 ? '+' : ''}
                          {factor.scoreContribution})
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 leading-relaxed">{factor.detail}</p>
                    </li>
                  );
                })}
              </ul>
            </div>

            {/* Timestamp & Risk Warning */}
            <div className="space-y-2 text-[11px] text-slate-400">
              <div className="font-mono tabular-nums">
                Generated: {formatTimestamp(signal.generatedAt)}
              </div>
              <div className="font-mono tabular-nums">
                Source: {signal.providerName} · Candle: {formatTimestamp(signal.dataTimestamp)}
              </div>
              <div className="p-2.5 bg-[#0A0D12] border border-[#232B38] rounded flex items-start gap-2 text-slate-400 leading-relaxed">
                <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{signal.riskWarning}</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
