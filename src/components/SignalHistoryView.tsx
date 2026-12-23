import React from 'react';
import { RefreshCw } from 'lucide-react';
import { getAssetById } from '../config/assets';
import { PaperSignalRecord } from '../types/trading';
import {
  formatCountdown,
  formatPrice,
  formatSignedPct,
  formatTimestamp,
} from '../utils/format';

interface SignalHistoryViewProps {
  records: PaperSignalRecord[];
  loading: boolean;
  evaluating: boolean;
  onEvaluateElapsed: () => void;
  onSelectSignalAsset: (assetId: string, timeframe: PaperSignalRecord['timeframe']) => void;
}

export const SignalHistoryView: React.FC<SignalHistoryViewProps> = ({
  records,
  loading,
  evaluating,
  onEvaluateElapsed,
  onSelectSignalAsset,
}) => {
  const directional = records.filter((r) => r.direction !== 'WAIT / NO TRADE');
  const evaluated = directional.filter(
    (r) => r.outcome === 'WIN' || r.outcome === 'LOSS' || r.outcome === 'BREAKEVEN'
  );
  const pending = directional.filter((r) => r.outcome === 'PENDING');
  const wins = evaluated.filter((r) => r.outcome === 'WIN').length;
  const winRate =
    evaluated.length > 0 ? `${((wins / evaluated.length) * 100).toFixed(1)}%` : '—';
  const avgNetReturn =
    evaluated.length > 0
      ? formatSignedPct(
          evaluated.reduce((sum, r) => sum + (r.netReturnPct ?? 0), 0) / evaluated.length,
          3
        )
      : '—';

  const outcomeClass = (outcome: PaperSignalRecord['outcome']) => {
    switch (outcome) {
      case 'WIN':
        return 'text-emerald-400';
      case 'LOSS':
        return 'text-rose-400';
      case 'PENDING':
        return 'text-sky-400';
      case 'BREAKEVEN':
      case 'WAIT_OBSERVED':
      default:
        return 'text-slate-400';
    }
  };

  return (
    <div className="flex-1 overflow-y-auto p-6 max-w-7xl mx-auto w-full space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-100">
            Live Paper-Trading Signal History
          </h1>
          <p className="mt-1 text-sm text-slate-400 max-w-2xl">
            Real-time logged signals evaluated strictly against subsequent exchange candles after the
            selected horizon elapses, including slippage and round-trip fees. Kept separate from
            historical backtest results.
          </p>
        </div>

        <button
          type="button"
          onClick={onEvaluateElapsed}
          disabled={evaluating || pending.length === 0}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-[#1E293B] disabled:text-slate-500 disabled:cursor-not-allowed text-white transition-colors whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${evaluating ? 'animate-spin' : ''}`} aria-hidden="true" />
          {evaluating ? 'Evaluating...' : 'Evaluate Elapsed Signals'}
        </button>
      </div>

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-5 bg-[#11161E] border border-[#232B38] rounded-md divide-y md:divide-y-0 md:divide-x divide-[#232B38]">
        <div className="p-4">
          <div className="text-xs text-slate-400">Logged Signals</div>
          <div className="mt-1 font-mono tabular-nums text-xl font-semibold text-slate-100">
            {records.length}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-400">Pending Horizon</div>
          <div className="mt-1 font-mono tabular-nums text-xl font-semibold text-sky-400">
            {pending.length}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-400">Evaluated Trades</div>
          <div className="mt-1 font-mono tabular-nums text-xl font-semibold text-slate-100">
            {evaluated.length}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-400">Paper Win Rate</div>
          <div className="mt-1 font-mono tabular-nums text-xl font-semibold text-slate-100">
            {winRate}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-400">Avg Net Return</div>
          <div className="mt-1 font-mono tabular-nums text-xl font-semibold text-slate-100">
            {avgNetReturn}
          </div>
        </div>
      </div>

      {/* Ledger Table */}
      <div className="bg-[#11161E] border border-[#232B38] rounded-md overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-400">Loading signal history...</div>
        ) : records.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <div className="font-display text-base font-medium text-slate-200">
              No Paper-Trading Signals Logged Yet
            </div>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              Generate a signal from the Terminal view to record its entry reference price,
              invalidation level, and evaluation horizon.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#232B38] bg-[#0D1117] text-[11px] font-medium text-slate-400">
                  <th className="py-3 px-4">Asset</th>
                  <th className="py-3 px-3">TF</th>
                  <th className="py-3 px-3">Signal</th>
                  <th className="py-3 px-3">Generated At</th>
                  <th className="py-3 px-3 text-right">Ref. Price</th>
                  <th className="py-3 px-3 text-right">Invalidation</th>
                  <th className="py-3 px-3">Horizon</th>
                  <th className="py-3 px-3">Outcome</th>
                  <th className="py-3 px-4 text-right">Net Return</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1D2430] text-xs">
                {records.map((rec) => {
                  const asset = getAssetById(rec.assetId);
                  const decimals = asset?.decimals ?? 2;
                  const signalColor =
                    rec.direction === 'UP / BUY'
                      ? 'text-emerald-400'
                      : rec.direction === 'DOWN / SELL'
                      ? 'text-rose-400'
                      : 'text-amber-400';

                  return (
                    <tr key={rec.id} className="hover:bg-[#161C26] transition-colors">
                      <td className="py-2.5 px-4 font-mono font-semibold text-slate-100 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onSelectSignalAsset(rec.assetId, rec.timeframe)}
                          className="hover:text-[#38BDF8] hover:underline focus-visible:outline-none"
                        >
                          {rec.symbol}
                        </button>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-300">{rec.timeframe}</td>
                      <td className={`py-2.5 px-3 font-semibold whitespace-nowrap ${signalColor}`}>
                        {rec.direction}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-slate-400 whitespace-nowrap">
                        {formatTimestamp(rec.generatedAt)}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-right text-slate-200">
                        {formatPrice(rec.entryReferencePrice ?? rec.currentPrice, decimals)}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-right text-slate-300">
                        {rec.invalidationLevel !== null
                          ? formatPrice(rec.invalidationLevel, decimals)
                          : '—'}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-slate-400 whitespace-nowrap">
                        {rec.outcome === 'PENDING'
                          ? formatCountdown(rec.evaluateAfter)
                          : `${rec.horizonBars} bars`}
                      </td>
                      <td className={`py-2.5 px-3 font-semibold whitespace-nowrap ${outcomeClass(rec.outcome)}`}>
                        {rec.outcome}
                      </td>
                      <td
                        className={`py-2.5 px-4 font-mono tabular-nums text-right font-medium ${
                          rec.netReturnPct === null
                            ? 'text-slate-500'
                            : rec.netReturnPct > 0
                            ? 'text-emerald-400'
                            : rec.netReturnPct < 0
                            ? 'text-rose-400'
                            : 'text-slate-300'
                        }`}
                      >
                        {rec.netReturnPct !== null ? formatSignedPct(rec.netReturnPct, 3) : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
