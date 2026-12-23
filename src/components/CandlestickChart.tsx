import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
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

const MIN_VISIBLE_BARS = 14;
const DEFAULT_VISIBLE_BARS = 85;
const LIVE_RIGHT_MARGIN = 4;

interface ViewportState {
  end: number; // fractional bar index at right edge of plot
  count: number; // fractional number of bars visible across plot width
  followLive: boolean;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export const CandlestickChart: React.FC<CandlestickChartProps> = ({
  marketData,
  series,
  summary,
  activeSignal,
  loading,
  error,
  onRetry,
}) => {
  const clipIdPrefix = useId().replace(/:/g, '');
  const totalCandles =
    marketData && marketData.status === 'OK' ? marketData.candles.length : 0;

  const [viewport, setViewport] = useState<ViewportState>({
    end: DEFAULT_VISIBLE_BARS + LIVE_RIGHT_MARGIN,
    count: DEFAULT_VISIBLE_BARS,
    followLive: true,
  });

  const [showEma9, setShowEma9] = useState(true);
  const [showEma21, setShowEma21] = useState(true);
  const [showEma50, setShowEma50] = useState(true);
  const [showSR, setShowSR] = useState(true);

  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [hoverYRatio, setHoverYRatio] = useState<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const chartWrapperRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const viewportRef = useRef(viewport);
  viewportRef.current = viewport;

  const totalCandlesRef = useRef(totalCandles);
  totalCandlesRef.current = totalCandles;

  // Reset viewport smoothly when switching instrument or timeframe
  useEffect(() => {
    setHoverIdx(null);
    setHoverYRatio(null);
    setViewport((prev) => ({
      count: prev.count,
      end: Math.max(prev.count, totalCandles) + LIVE_RIGHT_MARGIN,
      followLive: true,
    }));
  }, [marketData?.asset.id, marketData?.timeframe]);

  // Keep pinned to live candle edge as new live bars arrive (without resetting user zoom/pan)
  useEffect(() => {
    if (totalCandles <= 0) return;
    setViewport((prev) => {
      const minBars = Math.min(MIN_VISIBLE_BARS, totalCandles);
      const maxBars = Math.max(totalCandles + 10, DEFAULT_VISIBLE_BARS);
      const count = clamp(prev.count, minBars, maxBars);
      if (prev.followLive) {
        return {
          count,
          end: totalCandles + LIVE_RIGHT_MARGIN,
          followLive: true,
        };
      }
      const minEnd = count - 2;
      const maxEnd = totalCandles + Math.min(20, count * 0.35);
      return {
        ...prev,
        count,
        end: clamp(prev.end, minEnd, maxEnd),
      };
    });
  }, [totalCandles]);

  // SVG coordinate constants
  const W = 980;
  const padL = 12;
  const padR = 84;
  const plotW = W - padL - padR;

  const priceTop = 16;
  const priceH = 294;
  const priceBottom = priceTop + priceH;

  const rsiTop = priceBottom + 24;
  const rsiH = 72;

  const macdTop = rsiTop + rsiH + 22;
  const macdH = 78;

  const totalH = macdTop + macdH + 22;

  // Non-passive wheel listener for smooth cursor-anchored zoom + horizontal trackpad/shift pan
  useEffect(() => {
    const el = chartWrapperRef.current;
    if (!el || totalCandles <= 0) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const total = totalCandlesRef.current;
      if (total <= 0) return;

      const minBars = Math.min(MIN_VISIBLE_BARS, total);
      const maxBars = Math.max(total + 12, DEFAULT_VISIBLE_BARS);

      setViewport((prev) => {
        const curCount = clamp(prev.count, minBars, maxBars);
        const minEnd = curCount - 2;
        const maxEnd = total + Math.min(24, curCount * 0.35);
        const curEnd = clamp(prev.end, minEnd, maxEnd);

        // Horizontal trackpad swipe OR Shift+Wheel -> smooth left/right panning
        if (Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.shiftKey) {
          const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
          const panBars = (delta / 360) * curCount;
          const nextEnd = clamp(curEnd + panBars, minEnd, maxEnd);
          const followLive = nextEnd >= total + LIVE_RIGHT_MARGIN - 0.75;
          return { count: curCount, end: nextEnd, followLive };
        }

        // Vertical mouse wheel -> smooth cursor-anchored zoom in / zoom out
        const rect = svgRef.current?.getBoundingClientRect();
        let anchorRatio = 0.85;
        if (rect && rect.width > 0) {
          const svgX = ((e.clientX - rect.left) / rect.width) * W;
          anchorRatio = clamp((svgX - padL) / plotW, 0, 1);
        }

        const curStart = curEnd - curCount;
        const anchorBar = curStart + anchorRatio * curCount;
        const zoomFactor = Math.exp(clamp(e.deltaY, -240, 240) * 0.0018);
        const nextCount = clamp(curCount * zoomFactor, minBars, maxBars);
        const nextMinEnd = nextCount - 2;
        const nextMaxEnd = total + Math.min(24, nextCount * 0.35);
        const rawEnd = anchorBar + (1 - anchorRatio) * nextCount;
        const nextEnd = prev.followLive && anchorRatio > 0.75
          ? clamp(total + LIVE_RIGHT_MARGIN, nextMinEnd, nextMaxEnd)
          : clamp(rawEnd, nextMinEnd, nextMaxEnd);
        const followLive = nextEnd >= total + LIVE_RIGHT_MARGIN - 0.75;

        return { count: nextCount, end: nextEnd, followLive };
      });
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', handleWheel);
    };
  }, [totalCandles, plotW]);

  // Global mouse/touch drag listeners for buttery smooth 1:1 left/right panning
  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startEnd: number;
    plotPxWidth: number;
    count: number;
  }>({ active: false, startX: 0, startEnd: 0, plotPxWidth: 700, count: DEFAULT_VISIBLE_BARS });

  useEffect(() => {
    const onPointerMove = (clientX: number) => {
      if (!dragRef.current.active) return;
      const total = totalCandlesRef.current;
      if (total <= 0) return;

      const dxPx = clientX - dragRef.current.startX;
      const barsDragged = (dxPx / Math.max(1, dragRef.current.plotPxWidth)) * dragRef.current.count;
      const minEnd = dragRef.current.count - 2;
      const maxEnd = total + Math.min(24, dragRef.current.count * 0.35);
      // Dragging right (dxPx > 0) reveals older history (smaller end index)
      const nextEnd = clamp(dragRef.current.startEnd - barsDragged, minEnd, maxEnd);
      const followLive = nextEnd >= total + LIVE_RIGHT_MARGIN - 0.75;

      setViewport((prev) => ({
        ...prev,
        end: nextEnd,
        followLive,
      }));
    };

    const handleWindowMouseMove = (e: MouseEvent) => onPointerMove(e.clientX);
    const handleWindowTouchMove = (e: TouchEvent) => {
      if (dragRef.current.active && e.touches.length === 1) {
        onPointerMove(e.touches[0].clientX);
      }
    };
    const stopDrag = () => {
      if (dragRef.current.active) {
        dragRef.current.active = false;
        setIsDragging(false);
      }
    };

    window.addEventListener('mousemove', handleWindowMouseMove);
    window.addEventListener('mouseup', stopDrag);
    window.addEventListener('touchmove', handleWindowTouchMove, { passive: true });
    window.addEventListener('touchend', stopDrag);
    return () => {
      window.removeEventListener('mousemove', handleWindowMouseMove);
      window.removeEventListener('mouseup', stopDrag);
      window.removeEventListener('touchmove', handleWindowTouchMove);
      window.removeEventListener('touchend', stopDrag);
    };
  }, []);

  const visibleBounds = useMemo(() => {
    if (!marketData || marketData.status !== 'OK' || marketData.candles.length === 0) {
      return null;
    }
    const all = marketData.candles;
    const total = all.length;
    const minBars = Math.min(MIN_VISIBLE_BARS, total);
    const maxBars = Math.max(total + 12, DEFAULT_VISIBLE_BARS);
    const count = clamp(viewport.count, minBars, maxBars);
    const minEnd = count - 2;
    const maxEnd = total + Math.min(24, count * 0.35);
    const end = clamp(viewport.end, minEnd, maxEnd);
    const start = end - count;

    const firstVisibleIdx = Math.max(0, Math.floor(start));
    const lastVisibleIdx = Math.min(total - 1, Math.ceil(end));

    return {
      all,
      total,
      start,
      end,
      count,
      firstVisibleIdx,
      lastVisibleIdx,
      latestCandle: all[total - 1],
    };
  }, [marketData, viewport]);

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

  if (!marketData || marketData.status === 'UNAVAILABLE' || !visibleBounds) {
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

  const { all, total, start, end, count, firstVisibleIdx, lastVisibleIdx, latestCandle } =
    visibleBounds;
  const decimals = marketData.asset.decimals;
  const activeIdx =
    hoverIdx !== null && hoverIdx >= 0 && hoverIdx < total ? hoverIdx : total - 1;
  const activeCandle = all[activeIdx];

  // Auto-scale price bounds strictly from visible range
  let minP = Infinity;
  let maxP = -Infinity;
  for (let i = firstVisibleIdx; i <= lastVisibleIdx; i++) {
    const c = all[i];
    minP = Math.min(minP, c.low);
    maxP = Math.max(maxP, c.high);
    if (showEma9 && series?.ema9[i] !== null && series?.ema9[i] !== undefined) {
      minP = Math.min(minP, series.ema9[i]!);
      maxP = Math.max(maxP, series.ema9[i]!);
    }
    if (showEma21 && series?.ema21[i] !== null && series?.ema21[i] !== undefined) {
      minP = Math.min(minP, series.ema21[i]!);
      maxP = Math.max(maxP, series.ema21[i]!);
    }
    if (showEma50 && series?.ema50[i] !== null && series?.ema50[i] !== undefined) {
      minP = Math.min(minP, series.ema50[i]!);
      maxP = Math.max(maxP, series.ema50[i]!);
    }
  }
  if (!Number.isFinite(minP) || !Number.isFinite(maxP)) {
    minP = latestCandle.low;
    maxP = latestCandle.high;
  }
  const priceSpan = Math.max(maxP - minP, minP * 0.001 || 1);
  minP -= priceSpan * 0.08;
  maxP += priceSpan * 0.08;

  const xForIdx = (idx: number) => padL + ((idx + 0.5 - start) / count) * plotW;
  const yForPrice = (p: number) => priceTop + ((maxP - p) / (maxP - minP)) * priceH;

  // Volume scale inside visible window
  let maxVol = 0;
  for (let i = firstVisibleIdx; i <= lastVisibleIdx; i++) {
    const v = all[i].volume;
    if (v !== null && v > maxVol) maxVol = v;
  }
  const volMaxH = priceH * 0.18;

  const buildPath = (arr: (number | null)[] | undefined, mapY: (v: number) => number): string => {
    if (!arr) return '';
    let d = '';
    const startPad = Math.max(0, firstVisibleIdx - 1);
    const endPad = Math.min(total - 1, lastVisibleIdx + 1);
    for (let i = startPad; i <= endPad; i++) {
      const val = arr[i];
      if (val === null || val === undefined) continue;
      const prevNull = i === startPad || arr[i - 1] === null || arr[i - 1] === undefined;
      const cmd = d === '' || prevNull ? 'M' : 'L';
      d += `${cmd}${xForIdx(i).toFixed(1)},${mapY(val).toFixed(1)} `;
    }
    return d.trim();
  };

  const yForRsi = (r: number) => rsiTop + ((100 - r) / 100) * rsiH;

  let macdAbsMax = 1e-6;
  if (series) {
    for (let i = firstVisibleIdx; i <= lastVisibleIdx; i++) {
      const ml = series.macdLine[i];
      const ms = series.macdSignal[i];
      const mh = series.macdHistogram[i];
      if (ml !== null) macdAbsMax = Math.max(macdAbsMax, Math.abs(ml));
      if (ms !== null) macdAbsMax = Math.max(macdAbsMax, Math.abs(ms));
      if (mh !== null) macdAbsMax = Math.max(macdAbsMax, Math.abs(mh));
    }
  }
  const yForMacd = (v: number) => macdTop + macdH / 2 - (v / (macdAbsMax * 1.15)) * (macdH / 2);

  const candleWidth = Math.max(1.8, Math.min(18, (plotW / count) * 0.68));
  const priceTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => minP + (maxP - minP) * t);

  const signalMatchesView =
    activeSignal &&
    activeSignal.assetId === marketData.asset.id &&
    activeSignal.timeframe === marketData.timeframe &&
    activeSignal.direction !== 'WAIT / NO TRADE';

  const latestIsBull = latestCandle.close >= latestCandle.open;
  const latestInView = latestCandle.close >= minP && latestCandle.close <= maxP;

  const cursorSvgY = hoverYRatio !== null ? hoverYRatio * totalH : null;
  const cursorPriceInPane =
    cursorSvgY !== null && cursorSvgY >= priceTop && cursorSvgY <= priceBottom
      ? maxP - ((cursorSvgY - priceTop) / priceH) * (maxP - minP)
      : null;

  const roundedBarCount = Math.round(count);
  const showResetLive =
    !viewport.followLive || Math.abs(roundedBarCount - DEFAULT_VISIBLE_BARS) > 2;

  const zoomBy = (multiplier: number) => {
    const minBars = Math.min(MIN_VISIBLE_BARS, total);
    const maxBars = Math.max(total + 12, DEFAULT_VISIBLE_BARS);
    setViewport((prev) => {
      const nextCount = clamp(prev.count * multiplier, minBars, maxBars);
      const minEnd = nextCount - 2;
      const maxEnd = total + Math.min(24, nextCount * 0.35);
      const nextEnd = prev.followLive
        ? clamp(total + LIVE_RIGHT_MARGIN, minEnd, maxEnd)
        : clamp(prev.end - (prev.count - nextCount) * 0.5, minEnd, maxEnd);
      return {
        count: nextCount,
        end: nextEnd,
        followLive: nextEnd >= total + LIVE_RIGHT_MARGIN - 0.75,
      };
    });
  };

  const resetToLive = () => {
    const nextCount = Math.min(DEFAULT_VISIBLE_BARS, Math.max(total, MIN_VISIBLE_BARS));
    setViewport({
      count: nextCount,
      end: total + LIVE_RIGHT_MARGIN,
      followLive: true,
    });
  };

  const startDrag = (clientX: number, rect: DOMRect) => {
    const plotPxWidth = (plotW / W) * Math.max(1, rect.width);
    dragRef.current = {
      active: true,
      startX: clientX,
      startEnd: end,
      plotPxWidth,
      count,
    };
    setIsDragging(true);
  };

  const handleSvgMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    startDrag(e.clientX, e.currentTarget.getBoundingClientRect());
  };

  const handleSvgTouchStart = (e: React.TouchEvent<SVGSVGElement>) => {
    if (e.touches.length === 1) {
      startDrag(e.touches[0].clientX, e.currentTarget.getBoundingClientRect());
    }
  };

  const handleSvgMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (dragRef.current.active) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * W;
    const relY = (e.clientY - rect.top) / rect.height;
    setHoverYRatio(relY);

    const barFloat = start + ((relX - padL) / plotW) * count;
    const idx = Math.floor(barFloat);
    if (idx >= 0 && idx < total && relX >= padL && relX <= padL + plotW) {
      setHoverIdx(idx);
    } else {
      setHoverIdx(null);
    }
  };

  // Dynamic X-axis ticks based on visible window
  const xTickIndices: number[] = [];
  const step = Math.max(1, Math.floor((lastVisibleIdx - firstVisibleIdx) / 4));
  for (let i = firstVisibleIdx; i <= lastVisibleIdx; i += step) {
    xTickIndices.push(i);
  }
  if (lastVisibleIdx >= 0 && !xTickIndices.includes(lastVisibleIdx)) {
    const lastTick = xTickIndices[xTickIndices.length - 1];
    if (lastTick === undefined || lastVisibleIdx - lastTick >= Math.max(2, step * 0.45)) {
      xTickIndices.push(lastVisibleIdx);
    }
  }

  const priceClipId = `${clipIdPrefix}-price-clip`;
  const rsiClipId = `${clipIdPrefix}-rsi-clip`;
  const macdClipId = `${clipIdPrefix}-macd-clip`;

  const visibleIndices: number[] = [];
  for (let i = firstVisibleIdx; i <= lastVisibleIdx; i++) {
    visibleIndices.push(i);
  }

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
            onClick={() => zoomBy(0.8)}
            title="Zoom in (or scroll mouse wheel up)"
            aria-label="Zoom in chart"
            data-testid="chart-zoom-in-btn"
            className="p-1.5 text-slate-300 hover:text-white bg-[#11161E] hover:bg-[#1E2634] border border-[#232B38] rounded transition-colors shrink-0"
          >
            <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => zoomBy(1.25)}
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
            {roundedBarCount}B
          </span>
          {showResetLive && (
            <button
              type="button"
              onClick={resetToLive}
              title="Reset zoom and snap to live candle"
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

      {/* Main interactive TradingView-style multi-pane chart */}
      <div
        ref={chartWrapperRef}
        data-testid="candlestick-chart-container"
        className="relative w-full overflow-hidden touch-pan-y"
      >
        <svg
          ref={svgRef}
          data-testid="candlestick-chart-svg"
          viewBox={`0 0 ${W} ${totalH}`}
          className={`w-full h-auto block select-none ${
            isDragging ? 'cursor-grabbing' : 'cursor-crosshair'
          }`}
          role="img"
          aria-label={`${marketData.asset.symbol} ${marketData.timeframe} live interactive candlestick chart`}
          onMouseDown={handleSvgMouseDown}
          onTouchStart={handleSvgTouchStart}
          onMouseMove={handleSvgMouseMove}
          onDoubleClick={resetToLive}
          onMouseLeave={() => {
            setHoverIdx(null);
            setHoverYRatio(null);
          }}
        >
          <defs>
            <clipPath id={priceClipId}>
              <rect x={padL} y={priceTop} width={plotW} height={priceH} />
            </clipPath>
            <clipPath id={rsiClipId}>
              <rect x={padL} y={rsiTop} width={plotW} height={rsiH} />
            </clipPath>
            <clipPath id={macdClipId}>
              <rect x={padL} y={macdTop} width={plotW} height={macdH} />
            </clipPath>
          </defs>

          {/* Vertical time gridlines anchored to ticks */}
          {xTickIndices.map((idx) => {
            const gx = xForIdx(idx);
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

          {/* Clipped Price Pane: S/R, Signal Levels, Volume, Candles, EMAs, Live Price Line */}
          <g clipPath={`url(#${priceClipId})`}>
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

            {signalMatchesView &&
              activeSignal.invalidationLevel !== null &&
              activeSignal.invalidationLevel >= minP &&
              activeSignal.invalidationLevel <= maxP && (
                <line
                  x1={padL}
                  y1={yForPrice(activeSignal.invalidationLevel)}
                  x2={padL + plotW}
                  y2={yForPrice(activeSignal.invalidationLevel)}
                  stroke="#F59E0B"
                  strokeWidth="1.2"
                  strokeDasharray="6 3"
                />
              )}

            {/* Volume Histogram */}
            {maxVol > 0 &&
              visibleIndices.map((idx) => {
                const c = all[idx];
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
            {visibleIndices.map((idx) => {
              const c = all[idx];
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
                d={buildPath(series?.ema50, yForPrice)}
                fill="none"
                stroke="#A78BFA"
                strokeWidth="1.4"
              />
            )}
            {showEma21 && (
              <path
                d={buildPath(series?.ema21, yForPrice)}
                fill="none"
                stroke="#F59E0B"
                strokeWidth="1.4"
              />
            )}
            {showEma9 && (
              <path
                d={buildPath(series?.ema9, yForPrice)}
                fill="none"
                stroke="#38BDF8"
                strokeWidth="1.5"
              />
            )}

            {/* Live Current Price Line */}
            {latestInView && (
              <line
                x1={padL}
                y1={yForPrice(latestCandle.close)}
                x2={padL + plotW}
                y2={yForPrice(latestCandle.close)}
                stroke={latestIsBull ? '#10B981' : '#EF4444'}
                strokeWidth="1.1"
                strokeDasharray="2 2"
                opacity="0.95"
              />
            )}
          </g>

          {/* Right Axis Badges (Signal Invalidation + Live Price) */}
          {signalMatchesView &&
            activeSignal.invalidationLevel !== null &&
            activeSignal.invalidationLevel >= minP &&
            activeSignal.invalidationLevel <= maxP && (
              <g>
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

          {latestInView && (
            <g>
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
            RSI(14){' '}
            {series?.rsi14[activeIdx] !== null && series?.rsi14[activeIdx] !== undefined
              ? series.rsi14[activeIdx]!.toFixed(1)
              : '—'}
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
          <g clipPath={`url(#${rsiClipId})`}>
            <path d={buildPath(series?.rsi14, yForRsi)} fill="none" stroke="#38BDF8" strokeWidth="1.4" />
          </g>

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
          <g clipPath={`url(#${macdClipId})`}>
            {visibleIndices.map((idx) => {
              const val = series?.macdHistogram[idx];
              if (val === null || val === undefined) return null;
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
              d={buildPath(series?.macdLine, yForMacd)}
              fill="none"
              stroke="#38BDF8"
              strokeWidth="1.3"
            />
            <path
              d={buildPath(series?.macdSignal, yForMacd)}
              fill="none"
              stroke="#F59E0B"
              strokeWidth="1.2"
            />
          </g>

          {/* Full 2D Crosshair + Right Price Pill + Bottom Time Pill */}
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
              {/* Bottom Time Tag */}
              <rect
                x={clamp(xForIdx(hoverIdx) - 42, padL, padL + plotW - 84)}
                y={totalH - 18}
                width={84}
                height={15}
                rx={2}
                fill="#1E293B"
                stroke="#475569"
                strokeWidth="0.75"
              />
              <text
                x={clamp(xForIdx(hoverIdx), padL + 42, padL + plotW - 42)}
                y={totalH - 7.5}
                textAnchor="middle"
                fill="#E2E8F0"
                fontSize="9"
                fontFamily="JetBrains Mono, monospace"
              >
                {formatShortTime(all[hoverIdx].time)}
              </text>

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
          {xTickIndices.map((idx) => (
            <text
              key={`t-${idx}`}
              x={xForIdx(idx)}
              y={totalH - 5}
              textAnchor="middle"
              fill="#64748B"
              fontSize="9"
              fontFamily="JetBrains Mono, monospace"
            >
              {formatShortTime(all[idx].time)}
            </text>
          ))}
        </svg>

        {/* Subtle interactive chart hint */}
        <div className="px-4 py-1.5 bg-[#0D1117] border-t border-[#18202C] flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-slate-500">
          <span>
            Mouse wheel: smooth zoom · Drag left/right: pan history · Double-click: snap live
          </span>
          <span>
            Bars {Math.max(1, firstVisibleIdx + 1)}–{Math.max(1, lastVisibleIdx + 1)} of {total}
          </span>
        </div>
      </div>
    </div>
  );
};
