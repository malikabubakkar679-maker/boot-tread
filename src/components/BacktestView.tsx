import React, { useState } from 'react';
import { ASSETS, TIMEFRAMES } from '../config/assets';
import { BacktestResult, StrategyConfig, Timeframe } from '../types/trading';
import { formatPrice, formatShortTime, formatSignedPct } from '../utils/format';

interface BacktestViewProps {
  initialAssetId: string;
  initialTimeframe: Timeframe;
  config: StrategyConfig;
  onChangeConfig: (next: StrategyConfig) => void;
}

export const BacktestView: React.FC<BacktestViewProps> = ({
  initialAssetId,
  initialTimeframe,
  config,
  onChangeConfig,
}) => {
  const [assetId, setAssetId] = useState(initialAssetId);
  const [timeframe, setTimeframe] = useState<Timeframe>(initialTimeframe);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<BacktestResult | null>(null);

  const selectedAsset = ASSETS.find((a) => a.id === assetId) ?? ASSETS[0];

  const runBacktest = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/backtest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assetId, timeframe, config }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message || 'Backtest could not be executed for this market.');
        setResult(null);
      } else {
        setResult(data.backtest);
      }
    } catch {
      setError('Failed to connect to backtest service.');
      setResult(null);
    } finally {
      setLoading(false);
    }
  };

  const renderEquityCurve = (curve: BacktestResult['equityCurve']) => {
    if (curve.length < 2) return null;
    const W = 720;
    const H = 160;
    const pad = 16;
    const values = curve.map((c) => c.equity);
    const minEq = Math.min(...values, 100);
    const maxEq = Math.max(...values, 100);
    const span = Math.max(maxEq - minEq, 0.5);

    const points = curve
      .map((pt, idx) => {
        const x = pad + (idx / (curve.length - 1)) * (W - pad * 2);
        const y = pad + ((maxEq - pt.equity) / span) * (H - pad * 2);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');

    const baselineY = pad + ((maxEq - 100) / span) * (H - pad * 2);
    const finalEq = curve[curve.length - 1].equity;

    return (
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-40 bg-[#0A0D12] border border-[#232B38] rounded-md"
        role="img"
        aria-label="Backtest equity curve"
      >
        <line
          x1={pad}
          y1={baselineY}
          x2={W - pad}
          y2={baselineY}
          stroke="#334155"
          strokeDasharray="4 4"
          strokeWidth="1"
        />
        <polyline
          fill="none"
          stroke={finalEq >= 100 ? '#10B981' : '#EF4444'}
          strokeWidth="2"
          points={points}
        />
      </svg>
    );
  };

  return (
    <div className="flex-1 overflow-y-auto p-6 max-w-7xl mx-auto w-full space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-100">
          Walk-Forward Historical Backtest
        </h1>
        <p className="mt-1 text-sm text-slate-400 max-w-3xl">
          Tests the technical-analysis strategy strictly bar-by-bar on historical exchange candles
          with zero look-ahead bias, next-bar open entry, intra-horizon stop invalidation, slippage,
          and round-trip fees. Backtest results are strictly separated from live paper-trading.
        </p>
      </div>

      {/* Parameter Form */}
      <div className="p-4 bg-[#11161E] border border-[#232B38] rounded-md grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4 items-end">
        <div>
          <label htmlFor="bt-asset" className="block text-xs text-slate-400 mb-1.5">
            Instrument
          </label>
          <select
            id="bt-asset"
            value={assetId}
            onChange={(e) => setAssetId(e.target.value)}
            className="w-full px-3 py-2 text-xs bg-[#0A0D12] border border-[#232B38] rounded text-slate-100"
          >
            {ASSETS.filter((a) => !a.isOtc).map((a) => (
              <option key={a.id} value={a.id}>
                {a.symbol} — {a.category}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="bt-timeframe" className="block text-xs text-slate-400 mb-1.5">
            Timeframe
          </label>
          <select
            id="bt-timeframe"
            value={timeframe}
            onChange={(e) => setTimeframe(e.target.value as Timeframe)}
            className="w-full px-3 py-2 text-xs bg-[#0A0D12] border border-[#232B38] rounded text-slate-100 font-mono"
          >
            {TIMEFRAMES.map((tf) => (
              <option key={tf.value} value={tf.value}>
                {tf.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="bt-sensitivity" className="block text-xs text-slate-400 mb-1.5">
            Sensitivity
          </label>
          <select
            id="bt-sensitivity"
            value={config.sensitivity}
            onChange={(e) =>
              onChangeConfig({
                ...config,
                sensitivity: e.target.value as StrategyConfig['sensitivity'],
              })
            }
            className="w-full px-3 py-2 text-xs bg-[#0A0D12] border border-[#232B38] rounded text-slate-100"
          >
            <option value="conservative">Conservative</option>
            <option value="balanced">Balanced</option>
            <option value="aggressive">Aggressive</option>
          </select>
        </div>

        <div>
          <label htmlFor="bt-horizon" className="block text-xs text-slate-400 mb-1.5">
            Horizon (Bars)
          </label>
          <input
            id="bt-horizon"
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
            className="w-full px-3 py-2 text-xs bg-[#0A0D12] border border-[#232B38] rounded font-mono tabular-nums text-slate-100"
          />
        </div>

        <div>
          <label htmlFor="bt-costs" className="block text-xs text-slate-400 mb-1.5">
            Fee / Slip (bps)
          </label>
          <div className="grid grid-cols-2 gap-1.5">
            <input
              id="bt-costs"
              aria-label="Fee basis points per side"
              type="number"
              min={0}
              max={100}
              value={config.feeBps}
              onChange={(e) =>
                onChangeConfig({ ...config, feeBps: Math.max(0, Number(e.target.value) || 0) })
              }
              className="w-full px-2 py-2 text-xs bg-[#0A0D12] border border-[#232B38] rounded font-mono tabular-nums text-slate-100"
            />
            <input
              aria-label="Slippage basis points"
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
              className="w-full px-2 py-2 text-xs bg-[#0A0D12] border border-[#232B38] rounded font-mono tabular-nums text-slate-100"
            />
          </div>
        </div>

        <button
          type="button"
          onClick={runBacktest}
          disabled={loading}
          className="px-4 py-2 text-xs font-semibold rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-[#1E293B] disabled:text-slate-400 text-white transition-colors whitespace-nowrap"
        >
          {loading ? 'Running Simulation...' : 'Run Backtest'}
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="p-4 bg-rose-500/10 border border-rose-500/30 rounded-md text-sm text-rose-300"
        >
          {error}
        </div>
      )}

      {!result && !error && !loading && (
        <div className="p-10 bg-[#11161E] border border-[#232B38] rounded-md text-center space-y-2">
          <div className="font-display text-base font-medium text-slate-200">
            Ready to Backtest {selectedAsset.symbol}
          </div>
          <p className="text-xs text-slate-400 max-w-lg mx-auto">
            Click <span className="text-slate-200 font-medium">Run Backtest</span> to evaluate
            real historical bars from the configured market data provider.
          </p>
        </div>
      )}

      {result && (
        <div className="space-y-6">
          {/* Metrics Strip */}
          <div className="grid grid-cols-2 md:grid-cols-6 bg-[#11161E] border border-[#232B38] rounded-md divide-y md:divide-y-0 md:divide-x divide-[#232B38]">
            <div className="p-4">
              <div className="text-xs text-slate-400">Sample Size</div>
              <div className="mt-1 font-mono tabular-nums text-lg font-semibold text-slate-100">
                {result.sampleSize} trades
              </div>
              <div className="text-[11px] text-slate-500 font-mono">
                {result.waitSignals} WAIT skipped
              </div>
            </div>
            <div className="p-4">
              <div className="text-xs text-slate-400">Win Rate</div>
              <div className="mt-1 font-mono tabular-nums text-lg font-semibold text-slate-100">
                {result.winRatePct !== null ? `${result.winRatePct.toFixed(1)}%` : '—'}
              </div>
              <div className="text-[11px] text-slate-500 font-mono">
                {result.wins}W / {result.losses}L
              </div>
            </div>
            <div className="p-4">
              <div className="text-xs text-slate-400">Net Return</div>
              <div
                className={`mt-1 font-mono tabular-nums text-lg font-semibold ${
                  result.netReturnPct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {formatSignedPct(result.netReturnPct, 2)}
              </div>
              <div className="text-[11px] text-slate-500 font-mono">
                Gross {formatSignedPct(result.grossReturnPct, 2)}
              </div>
            </div>
            <div className="p-4">
              <div className="text-xs text-slate-400">Max Drawdown</div>
              <div className="mt-1 font-mono tabular-nums text-lg font-semibold text-amber-400">
                -{result.maxDrawdownPct.toFixed(2)}%
              </div>
            </div>
            <div className="p-4">
              <div className="text-xs text-slate-400">Profit Factor</div>
              <div className="mt-1 font-mono tabular-nums text-lg font-semibold text-slate-100">
                {result.profitFactor !== null ? result.profitFactor.toFixed(2) : '—'}
              </div>
            </div>
            <div className="p-4">
              <div className="text-xs text-slate-400">Bars Analyzed</div>
              <div className="mt-1 font-mono tabular-nums text-lg font-semibold text-slate-100">
                {result.totalBarsAnalyzed}
              </div>
              <div className="text-[11px] text-slate-500 truncate">{result.providerName}</div>
            </div>
          </div>

          {/* Equity Curve & Methodology */}
          <div className="p-4 bg-[#11161E] border border-[#232B38] rounded-md space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-sm font-semibold text-slate-100">
                Simulated Net Equity Curve (Base = 100.00)
              </h2>
              <span className="font-mono text-xs text-slate-400">
                Fees: {result.feeBps * 2} bps RT · Slippage: {result.slippageBps} bps/side
              </span>
            </div>
            {renderEquityCurve(result.equityCurve)}
            <p className="text-xs text-slate-400 leading-relaxed">{result.methodologyNote}</p>
          </div>

          {/* Historical Trades Table */}
          <div className="bg-[#11161E] border border-[#232B38] rounded-md overflow-hidden">
            <div className="px-4 py-3 border-b border-[#232B38] flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-slate-100">
                Executed Historical Trades ({result.trades.length})
              </h2>
            </div>
            {result.trades.length === 0 ? (
              <div className="p-6 text-xs text-slate-400 text-center">
                No directional trades met the strategy criteria within this historical window.
              </div>
            ) : (
              <div className="overflow-x-auto max-h-96">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#232B38] bg-[#0D1117] text-[11px] font-medium text-slate-400">
                      <th className="py-2.5 px-4">Entry Time</th>
                      <th className="py-2.5 px-3">Exit Time</th>
                      <th className="py-2.5 px-3">Direction</th>
                      <th className="py-2.5 px-3 text-right">Entry</th>
                      <th className="py-2.5 px-3 text-right">Exit</th>
                      <th className="py-2.5 px-3 text-right">Invalidation</th>
                      <th className="py-2.5 px-3">Exit Reason</th>
                      <th className="py-2.5 px-4 text-right">Net Return</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1D2430] text-xs font-mono tabular-nums">
                    {result.trades.map((tr, i) => (
                      <tr key={i} className="hover:bg-[#161C26]">
                        <td className="py-2 px-4 text-slate-300 whitespace-nowrap">
                          {formatShortTime(tr.entryTime)}
                        </td>
                        <td className="py-2 px-3 text-slate-400 whitespace-nowrap">
                          {formatShortTime(tr.exitTime)}
                        </td>
                        <td
                          className={`py-2 px-3 font-sans font-semibold ${
                            tr.direction === 'UP / BUY' ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {tr.direction}
                        </td>
                        <td className="py-2 px-3 text-right text-slate-200">
                          {formatPrice(tr.entryPrice, selectedAsset.decimals)}
                        </td>
                        <td className="py-2 px-3 text-right text-slate-200">
                          {formatPrice(tr.exitPrice, selectedAsset.decimals)}
                        </td>
                        <td className="py-2 px-3 text-right text-slate-400">
                          {formatPrice(tr.invalidationLevel, selectedAsset.decimals)}
                        </td>
                        <td className="py-2 px-3 font-sans text-slate-400">
                          {tr.stoppedOut ? 'Invalidated' : `${result.horizonBars}-Bar Horizon`}
                        </td>
                        <td
                          className={`py-2 px-4 text-right font-semibold ${
                            tr.netReturnPct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {formatSignedPct(tr.netReturnPct, 3)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
