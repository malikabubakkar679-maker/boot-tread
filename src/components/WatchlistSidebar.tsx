import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { ASSETS, CATEGORY_LABELS } from '../config/assets';
import {
  AssetDefinition,
  MarketCategory,
  ProviderStatusInfo,
  TradableMarketCategory,
} from '../types/trading';

interface WatchlistSidebarProps {
  selectedAssetId: string;
  onSelectAsset: (assetId: string) => void;
  providers: ProviderStatusInfo[];
  preferredMarkets?: TradableMarketCategory[];
  tradeAllMarkets?: boolean;
}

type CategoryFilter = 'all' | 'mine' | MarketCategory;

const FILTER_OPTIONS: { id: CategoryFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'crypto', label: 'Crypto' },
  { id: 'forex', label: 'Forex' },
  { id: 'commodities', label: 'Gold' },
  { id: 'stocks', label: 'Stocks' },
  { id: 'indices', label: 'Indices' },
  { id: 'otc', label: 'OTC' },
];

export const WatchlistSidebar: React.FC<WatchlistSidebarProps> = ({
  selectedAssetId,
  onSelectAsset,
  providers,
  preferredMarkets,
  tradeAllMarkets,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');

  const hasCustomMarkets = Boolean(
    preferredMarkets && preferredMarkets.length > 0 && !tradeAllMarkets
  );

  const filterButtons = useMemo(() => {
    if (!hasCustomMarkets) return FILTER_OPTIONS;
    return [{ id: 'mine' as CategoryFilter, label: 'My Markets' }, ...FILTER_OPTIONS];
  }, [hasCustomMarkets]);

  const activeCategorySupport = useMemo(() => {
    const map = new Set<MarketCategory>();
    for (const p of providers) {
      if (p.configured) {
        p.categories.forEach((c) => map.add(c));
      }
    }
    return map;
  }, [providers]);

  const filteredAssets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return ASSETS.filter((asset) => {
      if (categoryFilter === 'mine' && preferredMarkets && preferredMarkets.length > 0) {
        if (!preferredMarkets.includes(asset.category as TradableMarketCategory)) {
          return false;
        }
      } else if (
        categoryFilter !== 'all' &&
        categoryFilter !== 'mine' &&
        asset.category !== categoryFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        asset.symbol.toLowerCase().includes(q) ||
        asset.name.toLowerCase().includes(q) ||
        CATEGORY_LABELS[asset.category].toLowerCase().includes(q)
      );
    });
  }, [searchQuery, categoryFilter, preferredMarkets]);

  const getAvailabilityLabel = (asset: AssetDefinition): { text: string; tone: string } => {
    if (asset.isOtc) {
      return { text: 'Unavailable', tone: 'text-rose-400' };
    }
    if (activeCategorySupport.has(asset.category)) {
      return { text: 'Live Feed', tone: 'text-emerald-400' };
    }
    return { text: 'Key Req.', tone: 'text-amber-400' };
  };

  return (
    <aside
      aria-label="Market Watchlist"
      className="flex flex-col bg-[#11161E] border-b lg:border-b-0 lg:border-r border-[#232B38] w-full lg:w-64 xl:w-72 shrink-0"
    >
      <div className="p-4 border-b border-[#232B38] space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-sm font-semibold text-slate-100">Markets & Watchlist</h2>
          <span className="font-mono tabular-nums text-xs text-slate-400">
            {filteredAssets.length} assets
          </span>
        </div>

        <div className="relative">
          <label htmlFor="asset-search-input" className="sr-only">
            Search markets and symbols
          </label>
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            id="asset-search-input"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search EUR/USD, BTC, XAU..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-[#0A0D12] border border-[#232B38] rounded-md text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-[#38BDF8]"
          />
        </div>

        <div
          role="group"
          aria-label="Filter by market category"
          className="flex flex-wrap gap-1"
        >
          {filterButtons.map((opt) => {
            const active = categoryFilter === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setCategoryFilter(opt.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] ${
                  active
                    ? 'bg-[#2563EB] text-white'
                    : 'bg-[#161C26] text-slate-300 hover:bg-[#1E2634]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex lg:flex-col overflow-x-auto lg:overflow-x-hidden lg:overflow-y-auto max-h-none lg:max-h-[calc(100vh-12rem)] divide-x lg:divide-x-0 lg:divide-y divide-[#1D2430]">
        {filteredAssets.length === 0 ? (
          <div className="p-4 text-xs text-slate-400 w-full">
            No matching instruments for "{searchQuery}".
          </div>
        ) : (
          filteredAssets.map((asset) => {
            const isSelected = asset.id === selectedAssetId;
            const status = getAvailabilityLabel(asset);
            return (
              <button
                key={asset.id}
                type="button"
                onClick={() => onSelectAsset(asset.id)}
                aria-pressed={isSelected}
                className={`text-left px-4 py-3 transition-colors shrink-0 lg:shrink w-48 lg:w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#38BDF8] ${
                  isSelected
                    ? 'bg-[#1A2230] text-slate-100'
                    : 'hover:bg-[#161C26] text-slate-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-slate-100 truncate">
                    {asset.symbol}
                  </span>
                  <span className={`text-[11px] font-medium whitespace-nowrap ${status.tone}`}>
                    {status.text}
                  </span>
                </div>
                <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-slate-400">
                  <span className="truncate">{asset.name}</span>
                </div>
              </button>
            );
          })
        )}
      </div>
    </aside>
  );
};
