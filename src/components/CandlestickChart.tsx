import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, RefreshCw, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import {
  IndicatorSeries,
  IndicatorSummary,
  MarketDataResult,
  TradingSignal,
} from '../types/trading';
import { formatPrice, formatShortTime, formatVolume } from '../utils/format';

interface CandlestickChartProps {
  marketData: MarketDataResult | null;
  series: IndicatorSeries | null;
  summary: IndicatorSummary | null;
  activeSignal: TradingSignal | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}

const MIN_VISIBLE_BARS = 20;
const DEFAULT_VISIBLE_BARS = 90;

export const CandlestickChart: React.FC<CandlestickChartProps> = ({
  marketData,
  series,
  summary,
  activeSignal,
  loading,
  error,
  onRetry,
}) => {
  const [visibleCount, setVisibleCount] = useState<number>(DEFAULT_VISIBLE_BARS);
  const [panOffset, setPanOffset] = useState<number>(0); // bars shifted back from latest candle
  const [showEma9, setShowEma9] = useState(true);
  const [showEma21, setShowEma21] = useState(true);
  const [showEma50, setShowEma50] = useState(true);
  const [showSR, setShowSR] = useState(true);

  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [hoverYRatio, setHoverYRatio] = useState<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const chartWrapperRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    active: boolean;
    startX: number;
    startPan: number;
    rectWidth: number;
  }>({ active: false, startX: 0, startPan: 0, rectWidth: 800 });

  const totalCandles =
    marketData && marketData.status === 'OK' ? marketData.candles.length : 0;

  // Reset pan when instrument or timeframe changes
  useEffect(() => {
    setPanOffset(0);
    setHoverIdx(null);
    setHoverYRatio(null);
  }, [marketData?.asset.id, marketData?.timeframe]);

  // Clamp visibleCount & panOffset when totalCandles updates
  const clampedVisibleCount = useMemo(() => {
    if (totalCandles <= 0) return DEFAULT_VISIBLE_BARS;
    const minBars = Math.min(MIN_VISIBLE_BARS, totalCandles);
    return Math.max(minBars, Math.min(totalCandles, visibleCount));
  }, [totalCandles, visibleCount]);

  const maxPanOffset = Math.max(0, totalCandles - clampedVisibleCount);
  const clampedPanOffset = Math.max(0, Math.min(maxPanOffset, panOffset));

  // Non-passive wheel listener for smooth mouse-wheel zoom in/out over candles
  useEffect(() => {
    const el = chartWrapperRef.current;
    if (!el || totalCandles <= 0) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();

      // Horizontal trackpad swipe pans; vertical wheel zooms candles in/out
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && Math.abs(e.deltaX) > 2) {
        const panStep = Math.max(1, Math.round(clampedVisibleCount * 0.06));
        setPanOffset((prev) =>
          Math.max(0, Math.min(maxPanOffset, prev + (e.deltaX > 0 ? -panStep : panStep)))
        );
        return;
      }

      const direction = e.deltaY < 0 ? -1 : 1; // wheel up -> zoom in (fewer candles), wheel down -> zoom out
      const step = Math.max(3, Math.round(clampedVisibleCount * 0.14));
      setVisibleCount((prev) => {
        const base = Math.max(Math.min(MIN_VISIBLE_BARS, totalCandles), Math.min(totalCandles, prev));
        const next = base + direction * step;
        return Math.max(Math.min(MIN_VISIBLE_BARS, totalCandles), Math.min(totalCandles, next));
      });
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', handleWheel);
    };
  }, [totalCandles, clampedVisibleCount, maxPanOffset]);

  const chartSlice = useMemo(() => {
    if (!marketData || marketData.status !== 'OK' || marketData.candles.length === 0) {
      return null;
    }
    const all = marketData.candles;
    const endIdx = Math.max(clampedVisibleCount, all.length - clampedPanOffset);
    const startIdx = Math.max(0, endIdx - clampedVisibleCount);
    const candles = all.slice(startIdx, endIdx);
    const latestCandle = all[all.length - 1];
    return {
      startIdx,
      endIdx,
      latestCandle,
      candles,
      ema9: series ? series.ema9.slice(startIdx, endIdx) : [],
      ema21: series ? series.ema21.slice(startIdx, endIdx) : [],
      ema50: series ? series.ema50.slice(startIdx, endIdx) : [],
      rsi14: series ? series.rsi14.slice(startIdx, endIdx) : [],
      macdLine: series ? series.macdLine.slice(startIdx, endIdx) : [],
      macdSignal: series ? series.macdSignal.slice(startIdx, endIdx) : [],
      macdHistogram: series ? series.macdHistogram.slice(startIdx, endIdx) : [],
    };
  }, [marketData, series, clampedVisibleCount, clampedPanOffset]);

  if (loading) {
    return (
      <div className="flex-1 min-h-[460px] bg-[#0A0D12] p-6 flex flex-col justify-between animate-pulse">
        <div className="flex items-center justify-between">
          <div className="h-4 w-48 bg-[#161C26] rounded" />
          <div className="h-6 w-36 bg-[#161C26] rounded" />
        </div>
        <div className="flex-1 my-4 bg-[#11161E] border border-[#232B38] rounded-md" />
        <div className="h-24 bg-[#11161E] border border-[#232B38] rounded-md" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex-1 min-h-[460px] bg-[#0A0D12] p-8 flex flex-col items-center justify-center text-center">
        <AlertTriangle className="w-8 h-8 text-rose-400 mb-3" aria-hidden="true" />
        <h3 className="font-display text-base font-semibold text-slate-100">
          Market Feed Connection Error
        </h3>
        <p className="mt-1.5 text-sm text-slate-400 max-w-md">{error}</p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md bg-[#161C26] hover:bg-[#1E2634] border border-[#232B38] text-slate-100 transition-colors"
        >
          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
          Retry Market Feed
        </button>
      </div>
    );
  }

  if (!marketData || marketData.status === 'UNAVAILABLE' || !chartSlice) {
    return (
      <div
        data-testid="chart-unavailable-state"
        className="flex-1 min-h-[460px] bg-[#0A0D12] p-8 flex flex-col items-center justify-center text-center"
      >
        <AlertTriangle className="w-8 h-8 text-amber-400 mb-3" aria-hidden="true" />
        <div className="font-mono text-xs font-semibold tracking-wider text-amber-400">
          DATA UNAVAILABLE
        </div>
        <h3 className="mt-1.5 font-display text-lg font-semibold text-slate-100">
          {marketData?.asset.symbol || 'Instrument'} — Live Candles Unavailable
        </h3>
        <p className="mt-2 text-sm text-slate-400 max-w-lg leading-relaxed">
          {marketData?.unavailableReason ||
            'Market data is currently unavailable. Live prices, indicators, and signals are never simulated.'}
        </p>

        {marketData?.requiredEnvVars && marketData.requiredEnvVars.length > 0 && (
          <div className="mt-5 p-4 bg-[#11161E] border border-[#232B38] rounded-md text-left max-w-lg w-full">
            <div className="text-xs font-semibold text-slate-200">
              Supported Server Environment Keys
            </div>
            <p className="mt-1 text-xs text-slate-400 leading-relaxed">
              Configure one of the following licensed provider keys in your server environment to
              stream {marketData.asset.category} candles:
            </p>
            <div className="mt-2 flex flex-wrap gap-2 font-mono text-xs text-sky-400">
              {marketData.requiredEnvVars.map((envVar) => (
                <code key={envVar} className="px-2 py-1 bg-[#0A0D12] border border-[#232B38] rounded">
                  {envVar}
                </code>
              ))}
            </div>
          </div>
        )}

        {marketData?.limitations && marketData.limitations.length > 0 && (
          <ul className="mt-4 text-xs text-slate-500 space-y-1 max-w-lg">
            {marketData.limitations.map((lim, idx) => (
              <li key={idx}>{lim}</li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  const { candles, latestCandle, ema9, ema21, ema50, rsi14, macdLine, macdSignal, macdHistogram } =
    chartSlice;
  const decimals = marketData.asset.decimals;
  const n = candles.length;
  const activeIdx = hoverIdx !== null && hoverIdx >= 0 && hoverIdx < n ? hoverIdx : n - 1;
  const activeCandle = candles[activeIdx];

  // SVG layout coordinates
  const W = 980;
  const padL = 12;
  const padR = 82;
  const plotW = W - padL - padR;

  const priceTop = 16;
  const priceH = 290;
  const priceBottom = priceTop + priceH;

  const rsiTop = priceBottom + 24;
  const rsiH = 72;

  const macdTop = rsiTop + rsiH + 22;
  const macdH = 78;

  const totalH = macdTop + macdH + 22;

  // Price bounds (include visible candles + visible EMAs)
  let minP = Infinity;
  let maxP = -Infinity;
  for (let i = 0; i < n; i++) {
    minP = Math.min(minP, candles[i].low);
    maxP = Math.max(maxP, candles[i].high);
    if (showEma9 && ema9[i] !== null) {
      minP = Math.min(minP, ema9[i]!);
      maxP = Math.max(maxP, ema9[i]!);
    }
    if (showEma21 && ema21[i] !== null) {
      minP = Math.min(minP, ema21[i]!);
      maxP = Math.max(maxP, ema21[i]!);
    }
    if (showEma50 && ema50[i] !== null) {
      minP = Math.min(minP, ema50[i]!);
      maxP = Math.max(maxP, ema50[i]!);
    }
  }
  const priceSpan = Math.max(maxP - minP, minP * 0.001 || 1);
  minP -= priceSpan * 0.07;
  maxP += priceSpan * 0.07;

  const xForIdx = (idx: number) => padL + ((idx + 0.5) / n) * plotW;
  const yForPrice = (p: number) => priceTop + ((maxP - p) / (maxP - minP)) * priceH;

  // Volume scale (bottom 18% of price pane)
  const maxVol = Math.max(
    0,
    ...candles.map((c) => (c.volume !== null && c.volume > 0 ? c.volume : 0))
  );
  const volMaxH = priceH * 0.18;

  const buildPath = (arr: (number | null)[], mapY: (v: number) => number): string => {
    let d = '';
    for (let i = 0; i < arr.length; i++) {
      const val = arr[i];
      if (val === null) continue;
      const cmd = d === '' || arr[i - 1] === null ? 'M' : 'L';
      d += `${cmd}${xForIdx(i).toFixed(1)},${mapY(val).toFixed(1)} `;
    }
    return d.trim();
  };

  const yForRsi = (r: number) => rsiTop + ((100 - r) / 100) * rsiH;

  const macdVals: number[] = [];
  for (let i = 0; i < n; i++) {
    if (macdLine[i] !== null) macdVals.push(macdLine[i]!);
    if (macdSignal[i] !== null) macdVals.push(macdSignal[i]!);
    if (macdHistogram[i] !== null) macdVals.push(macdHistogram[i]!);
  }
  const macdAbsMax = Math.max(1e-6, ...macdVals.map((v) => Math.abs(v)));
  const yForMacd = (v: number) => macdTop + macdH / 2 - (v / (macdAbsMax * 1.15)) * (macdH / 2);

  const candleWidth = Math.max(2, Math.min(14, (plotW / n) * 0.68));
  const priceTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => minP + (maxP - minP) * t);

  const signalMatchesView =
    activeSignal &&
    activeSignal.assetId === marketData.asset.id &&
    activeSignal.timeframe === marketData.timeframe &&
    activeSignal.direction !== 'WAIT / NO TRADE';

  const latestIsBull = latestCandle.close >= latestCandle.open;
  const latestInView = latestCandle.close >= minP && latestCandle.close <= maxP;

  // Cursor horizontal price readout inside price pane
  const cursorSvgY = hoverYRatio !== null ? hoverYRatio * totalH : null;
  const cursorPriceInPane =
    cursorSvgY !== null && cursorSvgY >= priceTop && cursorSvgY <= priceBottom
      ? maxP - ((cursorSvgY - priceTop) / priceH) * (maxP - minP)
      : null;

  const zoomIn = () => {
    const step = Math.max(4, Math.round(clampedVisibleCount * 0.2));
    setVisibleCount((prev) =>
      Math.max(Math.min(MIN_VISIBLE_BARS, totalCandles), prev - step)
    );
  };

  const zoomOut = () => {
    const step = Math.max(4, Math.round(clampedVisibleCount * 0.25));
    setVisibleCount((prev) => Math.min(totalCandles, prev + step));
  };

  const resetView = () => {
    setVisibleCount(Math.min(DEFAULT_VISIBLE_BARS, totalCandles));
    setPanOffset(0);
  };

  const handleMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      startPan: clampedPanOffset,
      rectWidth: rect.width,
    };
    setIsDragging(true);
  };

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();

    if (dragStateRef.current.active) {
      const dxPx = e.clientX - dragStateRef.current.startX;
      const plotPxWidth = (plotW / W) * Math.max(1, dragStateRef.current.rectWidth);
      const barsDragged = Math.round((dxPx / Math.max(1, plotPxWidth)) * n);
      setPanOffset(Math.max(0, Math.min(maxPanOffset, dragStateRef.current.startPan + barsDragged)));
      return;
    }

    const relX = ((e.clientX - rect.left) / rect.width) * W;
    const relY = (e.clientY - rect.top) / rect.height;
    setHoverYRatio(relY);

    const idx = Math.floor(((relX - padL) / plotW) * n);
    if (idx >= 0 && idx < n) {
      setHoverIdx(idx);
    } else {
      setHoverIdx(null);
    }
  };

  const stopDragging = () => {
    if (dragStateRef.current.active) {
      dragStateRef.current.active = false;
      setIsDragging(false);
    }
  };

  return (
    <div className="flex-1 bg-[#0A0D12] flex flex-col">
      {/* Chart toolbar + live OHLCV crosshair readout */}
      <div className="px-4 py-2.5 border-b border-[#232B38] bg-[#0D1117] flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono tabular-nums text-[11px]">
          <span className="text-slate-400">{formatShortTime(activeCandle.time)} UTC</span>
          <span>
            <span className="text-slate-500">O </span>
            <span className="text-slate-200">{formatPrice(activeCandle.open, decimals)}</span>
          </span>
          <span>
            <span className="text-slate-500">H </span>
            <span className="text-slate-200">{formatPrice(activeCandle.high, decimals)}</span>
          </span>
          <span>
            <span className="text-slate-500">L </span>
            <span className="text-slate-200">{formatPrice(activeCandle.low, decimals)}</span>
          </span>
          <span>
            <span className="text-slate-500">C </span>
            <span
              className={
                activeCandle.close >= activeCandle.open ? 'text-emerald-400' : 'text-rose-400'
              }
            >
              {formatPrice(activeCandle.close, decimals)}
            </span>
          </span>
          {activeCandle.volume !== null && (
            <span>
              <span className="text-slate-500">V </span>
              <span className="text-slate-300">{formatVolume(activeCandle.volume)}</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 flex-wrap">
          <button
            type="button"
            onClick={() => setShowEma9((v) => !v)}
            aria-pressed={showEma9}
            className={`px-2 py-1 text-[11px] font-mono rounded transition-colors whitespace-nowrap shrink-0 ${
              showEma9
                ? 'bg-[#161C26] text-sky-400 border border-[#2C3647]'
                : 'text-slate-500 hover:text-slate-300'
            }`}
          >
            EMA9
          </button>
          <button
            type="button"
            onClick={() => setShowEma21((v) => !v)}
            aria-pressed={showEma21}
            className={`px-2 py-1 text-[11px] font-mono rounded transition-colors whitespace-nowrap shrink-0 ${
              showEma21
                ? 'bg-[#161C26] text-amber-400 border border-[#2C3647]'
                : 'text-slate-500 hover:text-slate-300'
            }`}
          >
            EMA21
          </button>
          <button
            type="button"
            onClick={() => setShowEma50((v) => !v)}
            aria-pressed={showEma50}
            className={`px-2 py-1 text-[11px] font-mono rounded transition-colors whitespace-nowrap shrink-0 ${
              showEma50
                ? 'bg-[#161C26] text-violet-400 border border-[#2C3647]'
                : 'text-slate-500 hover:text-slate-300'
            }`}
          >
            EMA50
          </button>
          <button
            type="button"
            onClick={() => setShowSR((v) => !v)}
            aria-pressed={showSR}
            className={`px-2 py-1 text-[11px] font-mono rounded transition-colors whitespace-nowrap shrink-0 ${
              showSR
                ? 'bg-[#161C26] text-emerald-400 border border-[#2C3647]'
                : 'text-slate-500 hover:text-slate-300'
            }`}
          >
            S/R
          </button>

          <span className="h-3 w-px bg-[#232B38] mx-0.5 shrink-0" aria-hidden="true" />

          <button
            type="button"
            onClick={zoomIn}
            title="Zoom in (or scroll mouse wheel up)"
            aria-label="Zoom in chart"
            data-testid="chart-zoom-in-btn"
            className="p-1.5 text-slate-300 hover:text-white bg-[#11161E] hover:bg-[#1E2634] border border-[#232B38] rounded transition-colors shrink-0"
          >
            <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={zoomOut}
            title="Zoom out (or scroll mouse wheel down)"
            aria-label="Zoom out chart"
            data-testid="chart-zoom-out-btn"
            className="p-1.5 text-slate-300 hover:text-white bg-[#11161E] hover:bg-[#1E2634] border border-[#232B38] rounded transition-colors shrink-0"
          >
            <ZoomOut className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <span
            data-testid="chart-visible-bars-label"
            className="px-1.5 font-mono tabular-nums text-[11px] text-slate-400 whitespace-nowrap shrink-0"
          >
            {n}B
          </span>
          {(clampedPanOffset > 0 || clampedVisibleCount !== Math.min(DEFAULT_VISIBLE_BARS, totalCandles)) && (
            <button
              type="button"
              onClick={resetView}
              title="Reset zoom and jump to latest candle"
              aria-label="Reset chart zoom and pan"
              data-testid="chart-reset-view-btn"
              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-mono text-sky-400 hover:text-sky-300 bg-[#11161E] border border-[#232B38] rounded transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              Live
            </button>
          )}
        </div>
      </div>

      {/* Main interactive SVG multi-pane chart */}
      <div
        ref={chartWrapperRef}
        data-testid="candlestick-chart-container"
        className="relative w-full overflow-hidden"
      >
        <svg
          data-testid="candlestick-chart-svg"
          viewBox={`0 0 ${W} ${totalH}`}
          className={`w-full h-auto block select-none ${
            isDragging ? 'cursor-grabbing' : 'cursor-crosshair'
          }`}
          role="img"
          aria-label={`${marketData.asset.symbol} ${marketData.timeframe} interactive candlestick chart with mouse-wheel zoom and drag pan`}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={stopDragging}
          onMouseLeave={() => {
            stopDragging();
            setHoverIdx(null);
            setHoverYRatio(null);
          }}
        >
          {/* Subtle vertical time gridlines */}
          {[0.2, 0.4, 0.6, 0.8].map((ratio, idx) => {
            const gx = padL + plotW * ratio;
            return (
              <line
                key={`vg-${idx}`}
                x1={gx}
                y1={priceTop}
                x2={gx}
                y2={macdTop + macdH}
                stroke="#141A24"
                strokeWidth="1"
              />
            );
          })}

          {/* Price Grid Lines & Right Axis */}
          {priceTicks.map((tick, idx) => {
            const y = yForPrice(tick);
            return (
              <g key={idx}>
                <line
                  x1={padL}
                  y1={y}
                  x2={padL + plotW}
                  y2={y}
                  stroke="#18202C"
                  strokeWidth="1"
                />
                <text
                  x={padL + plotW + 8}
                  y={y + 3}
                  fill="#8B98A9"
                  fontSize="10"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {formatPrice(tick, decimals)}
                </text>
              </g>
            );
          })}

          {/* Right Axis Separator */}
          <line
            x1={padL + plotW}
            y1={priceTop}
            x2={padL + plotW}
            y2={macdTop + macdH}
            stroke="#1E2634"
            strokeWidth="1"
          />

          {/* Support & Resistance Lines */}
          {showSR &&
            summary?.nearestSupport !== null &&
            summary?.nearestSupport !== undefined &&
            summary.nearestSupport >= minP &&
            summary.nearestSupport <= maxP && (
              <g>
                <line
                  x1={padL}
                  y1={yForPrice(summary.nearestSupport)}
                  x2={padL + plotW}
                  y2={yForPrice(summary.nearestSupport)}
                  stroke="#10B981"
                  strokeWidth="1"
                  strokeDasharray="4 4"
                  opacity="0.7"
                />
                <text
                  x={padL + 6}
                  y={yForPrice(summary.nearestSupport) - 4}
                  fill="#10B981"
                  fontSize="9"
                  fontFamily="JetBrains Mono, monospace"
                >
                  SUP {formatPrice(summary.nearestSupport, decimals)}
                </text>
              </g>
            )}

          {showSR &&
            summary?.nearestResistance !== null &&
            summary?.nearestResistance !== undefined &&
            summary.nearestResistance >= minP &&
            summary.nearestResistance <= maxP && (
              <g>
                <line
                  x1={padL}
                  y1={yForPrice(summary.nearestResistance)}
                  x2={padL + plotW}
                  y2={yForPrice(summary.nearestResistance)}
                  stroke="#EF4444"
                  strokeWidth="1"
                  strokeDasharray="4 4"
                  opacity="0.7"
                />
                <text
                  x={padL + 6}
                  y={yForPrice(summary.nearestResistance) - 4}
                  fill="#EF4444"
                  fontSize="9"
                  fontFamily="JetBrains Mono, monospace"
                >
                  RES {formatPrice(summary.nearestResistance, decimals)}
                </text>
              </g>
            )}

          {/* Active Signal Invalidation Level */}
          {signalMatchesView &&
            activeSignal.invalidationLevel !== null &&
            activeSignal.invalidationLevel >= minP &&
            activeSignal.invalidationLevel <= maxP && (
              <g>
                <line
                  x1={padL}
                  y1={yForPrice(activeSignal.invalidationLevel)}
                  x2={padL + plotW}
                  y2={yForPrice(activeSignal.invalidationLevel)}
                  stroke="#F59E0B"
                  strokeWidth="1.2"
                  strokeDasharray="6 3"
                />
                <rect
                  x={padL + plotW + 2}
                  y={yForPrice(activeSignal.invalidationLevel) - 8}
                  width={padR - 4}
                  height={16}
                  rx={2}
                  fill="#451A03"
                  stroke="#F59E0B"
                  strokeWidth="0.75"
                />
                <text
                  x={padL + plotW + 6}
                  y={yForPrice(activeSignal.invalidationLevel) + 3}
                  fill="#FBBF24"
                  fontSize="9"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {formatPrice(activeSignal.invalidationLevel, decimals)}
                </text>
              </g>
            )}

          {/* Volume Histogram */}
          {maxVol > 0 &&
            candles.map((c, idx) => {
              if (c.volume === null || c.volume <= 0) return null;
              const h = (c.volume / maxVol) * volMaxH;
              const x = xForIdx(idx) - candleWidth / 2;
              const isUp = c.close >= c.open;
              return (
                <rect
                  key={`vol-${c.time}`}
                  x={x}
                  y={priceBottom - h}
                  width={candleWidth}
                  height={h}
                  fill={isUp ? '#10B981' : '#EF4444'}
                  opacity="0.22"
                />
              );
            })}

          {/* Candlesticks */}
          {candles.map((c, idx) => {
            const cx = xForIdx(idx);
            const isUp = c.close >= c.open;
            const color = isUp ? '#10B981' : '#EF4444';
            const yHigh = yForPrice(c.high);
            const yLow = yForPrice(c.low);
            const yOpen = yForPrice(c.open);
            const yClose = yForPrice(c.close);
            const bodyTop = Math.min(yOpen, yClose);
            const bodyH = Math.max(1.5, Math.abs(yClose - yOpen));

            return (
              <g key={c.time}>
                <line x1={cx} y1={yHigh} x2={cx} y2={yLow} stroke={color} strokeWidth="1.1" />
                <rect
                  x={cx - candleWidth / 2}
                  y={bodyTop}
                  width={candleWidth}
                  height={bodyH}
                  fill={color}
                />
              </g>
            );
          })}

          {/* EMA Overlays */}
          {showEma50 && (
            <path
              d={buildPath(ema50, yForPrice)}
              fill="none"
              stroke="#A78BFA"
              strokeWidth="1.4"
            />
          )}
          {showEma21 && (
            <path
              d={buildPath(ema21, yForPrice)}
              fill="none"
              stroke="#F59E0B"
              strokeWidth="1.4"
            />
          )}
          {showEma9 && (
            <path
              d={buildPath(ema9, yForPrice)}
              fill="none"
              stroke="#38BDF8"
              strokeWidth="1.5"
            />
          )}

          {/* Live Current Price Line + Right Axis Pill */}
          {latestInView && (
            <g>
              <line
                x1={padL}
                y1={yForPrice(latestCandle.close)}
                x2={padL + plotW}
                y2={yForPrice(latestCandle.close)}
                stroke={latestIsBull ? '#10B981' : '#EF4444'}
                strokeWidth="1"
                strokeDasharray="2 2"
                opacity="0.9"
              />
              <rect
                x={padL + plotW + 2}
                y={yForPrice(latestCandle.close) - 9}
                width={padR - 4}
                height={18}
                rx={2}
                fill={latestIsBull ? '#059669' : '#DC2626'}
              />
              <text
                x={padL + plotW + 7}
                y={yForPrice(latestCandle.close) + 3.5}
                fill="#FFFFFF"
                fontSize="9.5"
                fontWeight="600"
                fontFamily="JetBrains Mono, monospace"
              >
                {formatPrice(latestCandle.close, decimals)}
              </text>
            </g>
          )}

          {/* Pane Separator: RSI 14 */}
          <line
            x1={padL}
            y1={rsiTop - 8}
            x2={padL + plotW}
            y2={rsiTop - 8}
            stroke="#232B38"
            strokeWidth="1"
          />
          <text
            x={padL + 2}
            y={rsiTop + 8}
            fill="#8B98A9"
            fontSize="10"
            fontFamily="JetBrains Mono, monospace"
          >
            RSI(14) {rsi14[activeIdx] !== null ? rsi14[activeIdx]!.toFixed(1) : '—'}
          </text>
          {[70, 50, 30].map((lvl) => (
            <g key={`rsi-${lvl}`}>
              <line
                x1={padL}
                y1={yForRsi(lvl)}
                x2={padL + plotW}
                y2={yForRsi(lvl)}
                stroke="#1E2634"
                strokeDasharray={lvl === 50 ? '2 4' : '4 4'}
                strokeWidth="1"
              />
              <text
                x={padL + plotW + 8}
                y={yForRsi(lvl) + 3}
                fill="#64748B"
                fontSize="9"
                fontFamily="JetBrains Mono, monospace"
              >
                {lvl}
              </text>
            </g>
          ))}
          <path d={buildPath(rsi14, yForRsi)} fill="none" stroke="#38BDF8" strokeWidth="1.4" />

          {/* Pane Separator: MACD (12, 26, 9) */}
          <line
            x1={padL}
            y1={macdTop - 8}
            x2={padL + plotW}
            y2={macdTop - 8}
            stroke="#232B38"
            strokeWidth="1"
          />
          <text
            x={padL + 2}
            y={macdTop + 8}
            fill="#8B98A9"
            fontSize="10"
            fontFamily="JetBrains Mono, monospace"
          >
            MACD(12,26,9)
          </text>
          <line
            x1={padL}
            y1={yForMacd(0)}
            x2={padL + plotW}
            y2={yForMacd(0)}
            stroke="#232B38"
            strokeWidth="1"
          />
          {macdHistogram.map((val, idx) => {
            if (val === null) return null;
            const yZero = yForMacd(0);
            const yVal = yForMacd(val);
            const barH = Math.max(1, Math.abs(yVal - yZero));
            return (
              <rect
                key={`mh-${idx}`}
                x={xForIdx(idx) - candleWidth / 2}
                y={val >= 0 ? yVal : yZero}
                width={candleWidth}
                height={barH}
                fill={val >= 0 ? '#10B981' : '#EF4444'}
                opacity="0.55"
              />
            );
          })}
          <path
            d={buildPath(macdLine, yForMacd)}
            fill="none"
            stroke="#38BDF8"
            strokeWidth="1.3"
          />
          <path
            d={buildPath(macdSignal, yForMacd)}
            fill="none"
            stroke="#F59E0B"
            strokeWidth="1.2"
          />

          {/* Full Crosshair (Vertical + Horizontal + Axis Tag) */}
          {hoverIdx !== null && (
            <g>
              <line
                x1={xForIdx(hoverIdx)}
                y1={priceTop}
                x2={xForIdx(hoverIdx)}
                y2={macdTop + macdH}
                stroke="#64748B"
                strokeWidth="1"
                strokeDasharray="3 3"
              />
              {cursorPriceInPane !== null && cursorSvgY !== null && (
                <>
                  <line
                    x1={padL}
                    y1={cursorSvgY}
                    x2={padL + plotW}
                    y2={cursorSvgY}
                    stroke="#64748B"
                    strokeWidth="1"
                    strokeDasharray="3 3"
                  />
                  <rect
                    x={padL + plotW + 2}
                    y={cursorSvgY - 8}
                    width={padR - 4}
                    height={16}
                    rx={2}
                    fill="#1E293B"
                    stroke="#475569"
                    strokeWidth="0.75"
                  />
                  <text
                    x={padL + plotW + 7}
                    y={cursorSvgY + 3}
                    fill="#E2E8F0"
                    fontSize="9"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {formatPrice(cursorPriceInPane, decimals)}
                  </text>
                </>
              )}
            </g>
          )}

          {/* X-axis Time Labels */}
          {[0, Math.floor(n * 0.25), Math.floor(n * 0.5), Math.floor(n * 0.75), n - 1]
            .filter((v, idx, arr) => v >= 0 && v < n && arr.indexOf(v) === idx)
            .map((idx) => (
              <text
                key={`t-${idx}`}
                x={xForIdx(idx)}
                y={totalH - 5}
                textAnchor="middle"
                fill="#64748B"
                fontSize="9"
                fontFamily="JetBrains Mono, monospace"
              >
                {formatShortTime(candles[idx].time)}
              </text>
            ))}
        </svg>

        {/* Subtle interactive chart hint */}
        <div className="px-4 py-1.5 bg-[#0D1117] border-t border-[#18202C] flex items-center justify-between text-[10px] font-mono text-slate-500">
          <span>Scroll mouse wheel over chart to zoom candles · Drag horizontally to pan history</span>
          <span>
            Showing bars {chartSlice.startIdx + 1}–{chartSlice.endIdx} of {totalCandles}
          </span>
        </div>
      </div>
    </div>
  );
};
