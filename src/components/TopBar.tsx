import React from 'react';

export type ActiveTab = 'terminal' | 'signals' | 'backtest' | 'providers' | 'profile';

interface TopBarProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  onGenerateSignal: () => void;
  canGenerateSignal: boolean;
  isGenerating: boolean;
  isAuthenticated: boolean;
  onOpenAuth: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  activeTab,
  onSelectTab,
  onGenerateSignal,
  canGenerateSignal,
  isGenerating,
  isAuthenticated,
  onOpenAuth,
}) => {
  const navItems: { id: ActiveTab; label: string }[] = [
    { id: 'terminal', label: 'Terminal' },
    { id: 'signals', label: 'Signals' },
    { id: 'backtest', label: 'Backtest' },
    { id: 'providers', label: 'Providers' },
    { id: 'profile', label: isAuthenticated ? 'Profile' : 'Sign In' },
  ];

  const handleNavClick = (id: ActiveTab) => {
    if (id === 'profile' && !isAuthenticated) {
      onOpenAuth();
      return;
    }
    onSelectTab(id);
  };

  return (
    <header className="bg-[#0D1117] border-b border-[#232B38] shrink-0">
      <div className="flex items-center justify-between gap-4 md:gap-8 px-4 md:px-6 h-14">
        {/* Zone 1: Single-line brand wordmark */}
        <a
          href="#terminal"
          onClick={(e) => {
            e.preventDefault();
            onSelectTab('terminal');
          }}
          className="font-display text-lg font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] rounded"
        >
          TradeVision AI
        </a>

        {/* Zone 2 (Desktop): Clean single-line text navigation links */}
        <nav aria-label="Primary Navigation" className="hidden md:flex items-center gap-6">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`py-4 text-sm font-medium transition-colors whitespace-nowrap shrink-0 border-b-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] ${
                  isActive
                    ? 'border-[#38BDF8] text-slate-100'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action button */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={onGenerateSignal}
            disabled={!canGenerateSignal || isGenerating}
            className="px-4 py-2 text-xs font-semibold rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-[#1E293B] disabled:text-slate-500 disabled:cursor-not-allowed text-white transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]"
          >
            {isGenerating ? 'Analyzing...' : 'Generate Signal'}
          </button>
        </div>
      </div>

      {/* Mobile navigation row (< md) */}
      <nav
        aria-label="Mobile Navigation"
        className="grid grid-cols-5 border-t border-[#1D2430] md:hidden"
      >
        {navItems.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`py-2.5 text-[11px] font-medium text-center transition-colors border-b-2 whitespace-nowrap ${
                isActive
                  ? 'border-[#38BDF8] text-slate-100 bg-[#11161E]'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
};
