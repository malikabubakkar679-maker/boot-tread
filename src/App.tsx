import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import {
  ASSETS,
  CATEGORY_LABELS,
  DEFAULT_STRATEGY_CONFIG,
  getAssetById,
  TIMEFRAMES,
} from './config/assets';
import { AuthScreen } from './components/AuthScreen';
import { BacktestView } from './components/BacktestView';
import { CandlestickChart } from './components/CandlestickChart';
import { IndicatorStrip } from './components/IndicatorStrip';
import { OnboardingProfilePage } from './components/OnboardingProfilePage';
import { ProvidersView } from './components/ProvidersView';
import { SignalHistoryView } from './components/SignalHistoryView';
import { SignalPanel } from './components/SignalPanel';
import { ActiveTab, TopBar } from './components/TopBar';
import { WatchlistSidebar } from './components/WatchlistSidebar';
import { useAuth } from './context/AuthContext';
import {
  IndicatorSeries,
  IndicatorSummary,
  MarketDataResult,
  PaperSignalRecord,
  ProviderStatusInfo,
  StrategyConfig,
  Timeframe,
  TradingSignal,
} from './types/trading';
import { formatPrice, formatSignedNumber, formatSignedPct, formatTimestamp } from './utils/format';

function hasAutostartFlag(): boolean {
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get('autostart') === '1';
}

export default function App() {
  const { user, authReady, profile, profileLoading } = useAuth();
  const [guestMode, setGuestMode] = useState<boolean>(() => hasAutostartFlag());

  const [activeTab, setActiveTab] = useState<ActiveTab>('terminal');
  const [selectedAssetId, setSelectedAssetId] = useState<string>('BTC-USD');
  const [timeframe, setTimeframe] = useState<Timeframe>('15m');
  const [strategyConfig, setStrategyConfig] = useState<StrategyConfig>(DEFAULT_STRATEGY_CONFIG);

  const [providers, setProviders] = useState<ProviderStatusInfo[]>([]);
  const [aiCommentaryConfigured, setAiCommentaryConfigured] = useState(false);

  const [marketData, setMarketData] = useState<MarketDataResult | null>(null);
  const [series, setSeries] = useState<IndicatorSeries | null>(null);
  const [summary, setSummary] = useState<IndicatorSummary | null>(null);
  const [marketLoading, setMarketLoading] = useState<boolean>(true);
  const [marketError, setMarketError] = useState<string | null>(null);
  const [streamConnected, setStreamConnected] = useState<boolean>(false);

  const [activeSignal, setActiveSignal] = useState<TradingSignal | null>(null);
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [signalError, setSignalError] = useState<string | null>(null);

  const [paperRecords, setPaperRecords] = useState<PaperSignalRecord[]>([]);
  const [historyLoading, setHistoryLoading] = useState<boolean>(false);
  const [evaluatingHistory, setEvaluatingHistory] = useState<boolean>(false);

  const selectedAsset = getAssetById(selectedAssetId) ?? ASSETS[0];
  const canViewTerminal = Boolean(user && profile?.onboardingCompleted) || guestMode;

  // When a user completes profile setup with preferred markets, ensure initial asset matches if needed
  useEffect(() => {
    if (profile?.onboardingCompleted && !profile.tradeAllMarkets && profile.preferredMarkets.length > 0) {
      const current = getAssetById(selectedAssetId);
      if (current && !profile.preferredMarkets.includes(current.category as typeof profile.preferredMarkets[number])) {
        const match = ASSETS.find((a) =>
          profile.preferredMarkets.includes(a.category as typeof profile.preferredMarkets[number])
        );
        if (match) {
          setSelectedAssetId(match.id);
        }
      }
    }
  }, [profile?.onboardingCompleted, profile?.tradeAllMarkets, profile?.preferredMarkets]);

  const fetchProviders = useCallback(async () => {
    try {
      const res = await fetch('/api/providers');
      if (res.ok) {
        const data = await res.json();
        setProviders(data.providers ?? []);
        setAiCommentaryConfigured(Boolean(data.aiCommentaryConfigured));
      }
    } catch {
      // Non-fatal; providers list retries on next load
    }
  }, []);

  const fetchHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const res = await fetch('/api/signals/history');
      if (res.ok) {
        const data = await res.json();
        setPaperRecords(data.records ?? []);
      }
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  const fetchMarketData = useCallback(
    async (forceRefresh = false, silent = false) => {
      if (!silent) {
        setMarketLoading(true);
        setMarketError(null);
      }
      try {
        const params = new URLSearchParams({
          assetId: selectedAssetId,
          timeframe,
          maxStalenessSeconds: String(strategyConfig.maxStalenessSeconds),
          refresh: forceRefresh ? '1' : '0',
        });
        const res = await fetch(`/api/market-data?${params.toString()}`);
        const data = await res.json();
        if (!res.ok) {
          if (!silent) {
            setMarketError(data.message || 'Unable to load market data.');
            setMarketData(null);
            setSeries(null);
            setSummary(null);
          }
        } else {
          setMarketData(data.marketData);
          setSeries(data.indicators?.series ?? null);
          setSummary(data.indicators?.summary ?? null);
          setMarketError(null);
        }
      } catch {
        if (!silent) {
          setMarketError('Network error while connecting to TradeVision AI market data service.');
          setMarketData(null);
          setSeries(null);
          setSummary(null);
        }
      } finally {
        if (!silent) {
          setMarketLoading(false);
        }
      }
    },
    [selectedAssetId, timeframe, strategyConfig.maxStalenessSeconds]
  );

  useEffect(() => {
    if (!canViewTerminal) return;
    fetchProviders();
    fetchHistory();
  }, [canViewTerminal, fetchProviders, fetchHistory]);

  // Initial market fetch whenever selected asset or timeframe changes
  useEffect(() => {
    if (!canViewTerminal) return;
    setActiveSignal(null);
    setSignalError(null);
    fetchMarketData(false, false);
  }, [canViewTerminal, fetchMarketData]);

  // Real-time Server-Sent Events live tick stream for the selected market
  useEffect(() => {
    if (!canViewTerminal || activeTab !== 'terminal' || selectedAsset.isOtc) {
      setStreamConnected(false);
      return;
    }

    const params = new URLSearchParams({
      assetId: selectedAssetId,
      timeframe,
      maxStalenessSeconds: String(strategyConfig.maxStalenessSeconds),
    });
    const es = new EventSource(`/api/market-data/stream?${params.toString()}`);

    const onMarket = (evt: MessageEvent) => {
      try {
        const payload = JSON.parse(evt.data);
        if (payload?.marketData) {
          setMarketData(payload.marketData);
          setSeries(payload.indicators?.series ?? null);
          setSummary(payload.indicators?.summary ?? null);
          setMarketLoading(false);
          setMarketError(null);
          setStreamConnected(payload.marketData.status === 'OK');
        }
      } catch {
        // Ignore malformed event chunk
      }
    };

    es.addEventListener('market', onMarket as EventListener);
    es.onerror = () => {
      setStreamConnected(false);
    };

    return () => {
      setStreamConnected(false);
      es.removeEventListener('market', onMarket as EventListener);
      es.close();
    };
  }, [
    canViewTerminal,
    activeTab,
    selectedAssetId,
    selectedAsset.isOtc,
    timeframe,
    strategyConfig.maxStalenessSeconds,
  ]);

  const handleGenerateSignal = async () => {
    if (activeTab !== 'terminal') {
      setActiveTab('terminal');
    }
    setIsGenerating(true);
    setSignalError(null);
    try {
      const res = await fetch('/api/signals/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          assetId: selectedAssetId,
          timeframe,
          config: strategyConfig,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSignalError(data.message || 'Signal generation unavailable.');
        if (data.marketData) {
          setMarketData(data.marketData);
        }
      } else {
        setActiveSignal(data.signal);
        setMarketData(data.marketData);
        setSeries(data.indicators?.series ?? null);
        setSummary(data.indicators?.summary ?? null);
        setPaperRecords((prev) => [data.signal, ...prev]);
      }
    } catch {
      setSignalError('Failed to reach signal engine backend.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleEvaluateElapsed = async () => {
    setEvaluatingHistory(true);
    try {
      const res = await fetch('/api/signals/evaluate', { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.records)) {
          setPaperRecords(data.records);
        }
      }
    } finally {
      setEvaluatingHistory(false);
    }
  };

  // Auth loading state (short transition unless guestMode active)
  if (!authReady && !guestMode) {
    return (
      <div className="min-h-screen bg-[#0A0D12] text-slate-300 flex items-center justify-center font-mono text-xs">
        Initializing TradeVision AI session...
      </div>
    );
  }

  // Signed-in user must complete onboarding information page immediately after sign-up
  if (user) {
    if (profileLoading) {
      return (
        <div className="min-h-screen bg-[#0A0D12] text-slate-300 flex items-center justify-center font-mono text-xs">
          Loading your trader profile...
        </div>
      );
    }
    if (!profile?.onboardingCompleted) {
      return (
        <OnboardingProfilePage
          isStandaloneOnboarding={true}
          onSaved={() => {
            setGuestMode(false);
            setActiveTab('terminal');
          }}
        />
      );
    }
  } else if (!guestMode) {
    return <AuthScreen onContinueAsGuest={() => setGuestMode(true)} />;
  }

  const freshness = marketData?.freshness ?? 'UNAVAILABLE';
  const canGenerateSignal =
    !marketLoading && (freshness === 'LIVE' || freshness === 'CACHED');

  const freshnessColor =
    freshness === 'LIVE'
      ? 'text-emerald-400'
      : freshness === 'CACHED'
      ? 'text-sky-400'
      : freshness === 'STALE'
      ? 'text-amber-400'
      : 'text-rose-400';

  return (
    <div className="min-h-screen flex flex-col bg-[#0A0D12] text-[#F1F5F9]">
      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onGenerateSignal={handleGenerateSignal}
        canGenerateSignal={canGenerateSignal}
        isGenerating={isGenerating}
        isAuthenticated={Boolean(user)}
        onOpenAuth={() => setGuestMode(false)}
      />

      {activeTab === 'terminal' && (
        <main className="flex-1 flex flex-col lg:flex-row min-h-0">
          <WatchlistSidebar
            selectedAssetId={selectedAssetId}
            onSelectAsset={(id) => setSelectedAssetId(id)}
            providers={providers}
            preferredMarkets={profile?.preferredMarkets}
            tradeAllMarkets={profile?.tradeAllMarkets}
          />

          {/* Center Chart & Indicator Workspace */}
          <section
            aria-label="Live Market Terminal"
            className="flex-1 flex flex-col min-w-0"
          >
            {/* Asset Context Header Strip */}
            <div className="px-4 md:px-6 py-3.5 bg-[#11161E] border-b border-[#232B38] flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-baseline gap-3">
                  <h1 className="font-display text-xl font-bold text-slate-100 whitespace-nowrap">
                    {selectedAsset.symbol}
                  </h1>
                  <span className="font-mono tabular-nums text-xl font-semibold text-slate-100">
                    {marketLoading
                      ? 'Loading...'
                      : marketData?.currentPrice !== null && marketData?.currentPrice !== undefined
                      ? formatPrice(marketData.currentPrice, selectedAsset.decimals)
                      : 'DATA UNAVAILABLE'}
                  </span>
                  {marketData?.priceChange !== null &&
                    marketData?.priceChange !== undefined && (
                      <span
                        className={`font-mono tabular-nums text-xs font-medium ${
                          marketData.priceChange >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {formatSignedNumber(marketData.priceChange, selectedAsset.decimals)} (
                        {formatSignedPct(marketData.priceChangePct, 2)})
                      </span>
                    )}
                </div>

                {/* Unboxed clean metadata with typographic separators */}
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400">
                  <span>{CATEGORY_LABELS[selectedAsset.category]}</span>
                  <span aria-hidden="true">·</span>
                  <span>{marketLoading ? 'Fetching feed...' : marketData?.providerName || 'Unavailable'}</span>
                  <span aria-hidden="true">·</span>
                  <span className={`font-mono font-medium ${marketLoading ? 'text-slate-400' : freshnessColor}`}>
                    {marketLoading ? 'LOADING' : streamConnected ? 'LIVE STREAM' : freshness}
                  </span>
                  {!marketLoading && marketData?.lastCandleTime && (
                    <span className="font-mono tabular-nums">
                      <span className="hidden sm:inline mr-2" aria-hidden="true">
                        ·
                      </span>
                      Bar: {formatTimestamp(marketData.lastCandleTime)}
                    </span>
                  )}
                </div>
              </div>

              {/* Timeframe Selector + Manual Refresh */}
              <div className="flex flex-wrap items-center gap-2">
                <div
                  role="group"
                  aria-label="Timeframe Selector"
                  className="flex items-center gap-1 p-1 bg-[#0A0D12] border border-[#232B38] rounded-md"
                >
                  {TIMEFRAMES.map((tf) => {
                    const active = timeframe === tf.value;
                    return (
                      <button
                        key={tf.value}
                        type="button"
                        onClick={() => setTimeframe(tf.value)}
                        aria-pressed={active}
                        className={`px-2.5 py-1 font-mono text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] ${
                          active
                            ? 'bg-[#2563EB] text-white'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {tf.label}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => fetchMarketData(true)}
                  aria-label="Refresh market data"
                  className="p-2 bg-[#0A0D12] hover:bg-[#161C26] border border-[#232B38] rounded-md text-slate-300 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]"
                >
                  <RefreshCw
                    className={`w-4 h-4 ${marketLoading ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                </button>
              </div>
            </div>

            {/* Data Limitations Banner */}
            {marketData?.status === 'OK' && marketData.limitations.length > 0 && (
              <div className="px-4 md:px-6 py-2 bg-[#0D1117] border-b border-[#232B38] text-xs text-amber-300">
                Data Note: {marketData.limitations.join(' ')}
              </div>
            )}

            <CandlestickChart
              marketData={marketData}
              series={series}
              summary={summary}
              activeSignal={activeSignal}
              loading={marketLoading}
              error={marketError}
              onRetry={() => fetchMarketData(true)}
            />

            <IndicatorStrip
              summary={summary}
              decimals={selectedAsset.decimals}
              loading={marketLoading}
            />
          </section>

          <SignalPanel
            asset={selectedAsset}
            timeframe={timeframe}
            freshness={freshness}
            marketLoading={marketLoading}
            config={strategyConfig}
            onChangeConfig={setStrategyConfig}
            onGenerateSignal={handleGenerateSignal}
            isGenerating={isGenerating}
            signal={activeSignal}
            signalError={signalError}
          />
        </main>
      )}

      {activeTab === 'signals' && (
        <SignalHistoryView
          records={paperRecords}
          loading={historyLoading}
          evaluating={evaluatingHistory}
          onEvaluateElapsed={handleEvaluateElapsed}
          onSelectSignalAsset={(assetId, tf) => {
            setSelectedAssetId(assetId);
            setTimeframe(tf);
            setActiveTab('terminal');
          }}
        />
      )}

      {activeTab === 'backtest' && (
        <BacktestView
          initialAssetId={selectedAssetId}
          initialTimeframe={timeframe}
          config={strategyConfig}
          onChangeConfig={setStrategyConfig}
        />
      )}

      {activeTab === 'providers' && (
        <ProvidersView
          providers={providers}
          aiCommentaryConfigured={aiCommentaryConfigured}
        />
      )}

      {activeTab === 'profile' && user && (
        <OnboardingProfilePage isStandaloneOnboarding={false} />
      )}
    </div>
  );
}
