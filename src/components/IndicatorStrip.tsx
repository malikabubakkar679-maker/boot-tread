import React from 'react';
import { IndicatorSummary } from '../types/trading';
import { formatPrice, formatVolume } from '../utils/format';

interface IndicatorStripProps {
  summary: IndicatorSummary | null;
  decimals: number;
  loading: boolean;
}

export const IndicatorStrip: React.FC<IndicatorStripProps> = ({ summary, decimals, loading }) => {
  if (loading) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 border-t border-[#232B38] bg-[#11161E] divide-y sm:divide-y-0 sm:divide-x divide-[#232B38]">
        {[0, 1, 2, 3].map((idx) => (
          <div key={idx} className="p-4 space-y-2 animate-pulse">
            <div className="h-3 w-24 bg-[#1E2634] rounded" />
            <div className="h-4 w-32 bg-[#1E2634] rounded" />
            <div className="h-3 w-28 bg-[#1E2634] rounded" />
          </div>
        ))}
      </div>
    );
  }

  if (!summary) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 border-t border-[#232B38] bg-[#11161E] divide-y sm:divide-y-0 sm:divide-x divide-[#232B38]">
        <div className="p-4 text-xs text-slate-400">EMA 9 / 21 / 50: —</div>
        <div className="p-4 text-xs text-slate-400">RSI (14): —</div>
        <div className="p-4 text-xs text-slate-400">MACD (12, 26, 9): —</div>
        <div className="p-4 text-xs text-slate-400">Support / Resistance: —</div>
      </div>
    );
  }

  const trendColor =
    summary.trendDirection === 'BULLISH'
      ? 'text-emerald-400'
      : summary.trendDirection === 'BEARISH'
      ? 'text-rose-400'
      : 'text-amber-400';

  const rsi = summary.rsi14;
  const rsiLabel =
    rsi === null ? '—' : rsi >= 70 ? 'Overbought' : rsi <= 30 ? 'Oversold' : 'Neutral';
  const rsiTone =
    rsi === null
      ? 'text-slate-400'
      : rsi >= 70
      ? 'text-rose-400'
      : rsi <= 30
      ? 'text-emerald-400'
      : 'text-slate-200';

  const macdBias =
    summary.macdLine !== null && summary.macdSignal !== null
      ? summary.macdLine > summary.macdSignal
        ? 'Bullish Cross'
        : 'Bearish Cross'
      : 'Neutral';

  return (
    <section
      aria-label="Technical Indicators Summary"
      className="grid grid-cols-1 sm:grid-cols-2 border-t border-[#232B38] bg-[#11161E]"
    >
      {/* 1. Trend & EMAs */}
      <div className="p-4 space-y-1.5 border-b border-[#232B38] sm:border-r">
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-400 font-medium">Trend & EMAs</span>
          <span className={`font-semibold ${trendColor}`}>{summary.trendDirection}</span>
        </div>
        <div className="grid grid-cols-3 gap-3 pt-1 font-mono tabular-nums text-xs">
          <div>
            <div className="text-[11px] text-sky-400">EMA 9</div>
            <div className="text-slate-100 truncate">{formatPrice(summary.ema9, decimals)}</div>
          </div>
          <div>
            <div className="text-[11px] text-amber-400">EMA 21</div>
            <div className="text-slate-100 truncate">{formatPrice(summary.ema21, decimals)}</div>
          </div>
          <div>
            <div className="text-[11px] text-violet-400">EMA 50</div>
            <div className="text-slate-100 truncate">{formatPrice(summary.ema50, decimals)}</div>
          </div>
        </div>
      </div>

      {/* 2. RSI 14 & Volume */}
      <div className="p-4 space-y-1.5 border-b border-[#232B38]">
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-400 font-medium">Momentum (RSI 14)</span>
          <span className={`font-medium ${rsiTone}`}>{rsiLabel}</span>
        </div>
        <div className="flex items-baseline justify-between pt-1">
          <span className="font-mono tabular-nums text-base font-semibold text-slate-100">
            {rsi !== null ? rsi.toFixed(2) : '—'}
          </span>
          <span className="font-mono tabular-nums text-xs text-slate-400">
            Vol: {summary.volumeAvailable ? formatVolume(summary.latestVolume) : 'Unavailable'}
          </span>
        </div>
      </div>

      {/* 3. MACD */}
      <div className="p-4 space-y-1.5 border-b sm:border-b-0 border-[#232B38] sm:border-r">
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-400 font-medium">MACD (12, 26, 9)</span>
          <span
            className={`font-medium ${
              macdBias === 'Bullish Cross'
                ? 'text-emerald-400'
                : macdBias === 'Bearish Cross'
                ? 'text-rose-400'
                : 'text-slate-400'
            }`}
          >
            {macdBias}
          </span>
        </div>
        <div className="grid grid-cols-3 gap-3 pt-1 font-mono tabular-nums text-xs">
          <div>
            <div className="text-[11px] text-slate-400">Line</div>
            <div className="text-slate-100">
              {summary.macdLine !== null ? summary.macdLine.toFixed(decimals > 3 ? 5 : 2) : '—'}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400">Signal</div>
            <div className="text-slate-100">
              {summary.macdSignal !== null ? summary.macdSignal.toFixed(decimals > 3 ? 5 : 2) : '—'}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400">Hist</div>
            <div
              className={
                (summary.macdHistogram ?? 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'
              }
            >
              {summary.macdHistogram !== null
                ? summary.macdHistogram.toFixed(decimals > 3 ? 5 : 2)
                : '—'}
            </div>
          </div>
        </div>
      </div>

      {/* 4. Support / Resistance & ATR */}
      <div className="p-4 space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-400 font-medium">Support & Resistance</span>
          <span className="font-mono tabular-nums text-[11px] text-slate-400">
            ATR {formatPrice(summary.atr14, decimals)}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-4 pt-1 font-mono tabular-nums text-xs">
          <div>
            <div className="text-[11px] text-emerald-400">Support</div>
            <div className="text-slate-100">{formatPrice(summary.nearestSupport, decimals)}</div>
          </div>
          <div>
            <div className="text-[11px] text-rose-400">Resistance</div>
            <div className="text-slate-100">{formatPrice(summary.nearestResistance, decimals)}</div>
          </div>
        </div>
      </div>
    </section>
  );
};
