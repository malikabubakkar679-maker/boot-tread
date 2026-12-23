import React, { useEffect, useState } from 'react';
import { Check, LogOut, Phone, User as UserIcon, Layers } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  MARKET_OPTION_DETAILS,
  TRADABLE_MARKETS,
  validateProfileInput,
} from '../context/profileValidation';
import { TradableMarketCategory } from '../types/trading';

interface OnboardingProfilePageProps {
  isStandaloneOnboarding: boolean;
  onSaved?: () => void;
}

export const OnboardingProfilePage: React.FC<OnboardingProfilePageProps> = ({
  isStandaloneOnboarding,
  onSaved,
}) => {
  const { user, profile, saveTraderProfile, logout } = useAuth();

  const [fullName, setFullName] = useState(profile?.fullName || user?.displayName || '');
  const [mobileNumber, setMobileNumber] = useState(profile?.mobileNumber || '');
  const [tradeAllMarkets, setTradeAllMarkets] = useState<boolean>(
    profile ? profile.tradeAllMarkets : false
  );
  const [preferredMarkets, setPreferredMarkets] = useState<TradableMarketCategory[]>(
    profile?.preferredMarkets?.length ? profile.preferredMarkets : ['crypto']
  );

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (profile) {
      setFullName(profile.fullName);
      setMobileNumber(profile.mobileNumber);
      setTradeAllMarkets(profile.tradeAllMarkets);
      setPreferredMarkets(profile.preferredMarkets);
    } else if (user?.displayName && !fullName) {
      setFullName(user.displayName);
    }
  }, [profile, user?.displayName]);

  const toggleMarket = (marketId: TradableMarketCategory) => {
    setSuccessMsg(null);
    setError(null);
    if (tradeAllMarkets) {
      setTradeAllMarkets(false);
      setPreferredMarkets(TRADABLE_MARKETS.filter((m) => m !== marketId));
      return;
    }
    setPreferredMarkets((prev) =>
      prev.includes(marketId) ? prev.filter((m) => m !== marketId) : [...prev, marketId]
    );
  };

  const handleToggleAllMarkets = () => {
    setSuccessMsg(null);
    setError(null);
    setTradeAllMarkets((prev) => {
      const next = !prev;
      if (next) {
        setPreferredMarkets([...TRADABLE_MARKETS]);
      }
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    const validationError = validateProfileInput({
      fullName,
      mobileNumber,
      tradeAllMarkets,
      preferredMarkets,
    });
    if (validationError) {
      setError(validationError);
      return;
    }

    setSaving(true);
    try {
      await saveTraderProfile({
        fullName,
        mobileNumber,
        tradeAllMarkets,
        preferredMarkets,
      });
      setSuccessMsg('Trader profile saved.');
      if (onSaved) {
        onSaved();
      }
    } catch (err) {
      const raw = err instanceof Error ? err.message : 'Unable to save profile details.';
      setError(raw.startsWith('{') ? 'Permission denied while saving profile.' : raw);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className={
        isStandaloneOnboarding
          ? 'min-h-screen bg-[#0A0D12] text-[#F1F5F9] flex flex-col'
          : 'flex-1 bg-[#0A0D12] text-[#F1F5F9] p-4 md:p-8 overflow-y-auto'
      }
    >
      {isStandaloneOnboarding && (
        <header className="px-6 h-14 border-b border-[#232B38] bg-[#0D1117] flex items-center justify-between">
          <span className="font-display text-lg font-bold tracking-tight text-slate-100">
            TradeVision AI
          </span>
          <button
            type="button"
            onClick={() => logout()}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-slate-200 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            Sign Out
          </button>
        </header>
      )}

      <div
        className={
          isStandaloneOnboarding
            ? 'flex-1 flex items-center justify-center p-4 sm:p-6'
            : 'max-w-2xl mx-auto'
        }
      >
        <div className="w-full max-w-2xl bg-[#11161E] border border-[#232B38] rounded-lg p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#232B38] pb-4">
            <div className="space-y-1">
              <div className="font-mono text-[11px] font-semibold uppercase tracking-wider text-sky-400">
                {isStandaloneOnboarding ? 'Step 2 of 2 · Trader Information' : 'Trader Profile & Markets'}
              </div>
              <h1 className="font-display text-2xl font-bold text-slate-100 tracking-tight">
                {isStandaloneOnboarding ? 'Complete Your Trading Profile' : 'Your Trading Information'}
              </h1>
              <p className="text-xs text-slate-400 leading-relaxed">
                Enter your contact details and select the markets you actively trade. You can choose
                individual asset classes or select All Markets.
              </p>
            </div>
            {user?.email && (
              <div className="text-right text-xs">
                <div className="text-slate-500">Signed in as</div>
                <div className="font-mono text-slate-200">{user.email}</div>
              </div>
            )}
          </div>

          {error && (
            <div
              role="alert"
              className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-md text-xs text-rose-300"
            >
              {error}
            </div>
          )}

          {successMsg && (
            <div
              role="status"
              className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-md text-xs text-emerald-300"
            >
              {successMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="profile-fullname"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  Full Name
                </label>
                <div className="relative">
                  <UserIcon
                    className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="profile-fullname"
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Ali Raza"
                    className="w-full pl-9 pr-3 py-2 text-sm bg-[#0A0D12] border border-[#232B38] rounded-md text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-[#38BDF8]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="profile-mobile"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  Mobile Number
                </label>
                <div className="relative">
                  <Phone
                    className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="profile-mobile"
                    type="tel"
                    required
                    minLength={7}
                    maxLength={24}
                    value={mobileNumber}
                    onChange={(e) => setMobileNumber(e.target.value)}
                    placeholder="+92 300 1234567"
                    className="w-full pl-9 pr-3 py-2 text-sm bg-[#0A0D12] border border-[#232B38] rounded-md font-mono tabular-nums text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-[#38BDF8]"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-medium text-slate-200 flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
                    Markets You Trade
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Choose one or more markets, or select All Markets to track everything.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleToggleAllMarkets}
                  aria-pressed={tradeAllMarkets}
                  data-testid="select-all-markets-btn"
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors ${
                    tradeAllMarkets
                      ? 'bg-[#2563EB] border-[#3B82F6] text-white'
                      : 'bg-[#0A0D12] border-[#232B38] text-slate-300 hover:bg-[#161C26]'
                  }`}
                >
                  {tradeAllMarkets && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                  All Markets
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {MARKET_OPTION_DETAILS.map((opt) => {
                  const selected = tradeAllMarkets || preferredMarkets.includes(opt.id);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => toggleMarket(opt.id)}
                      aria-pressed={selected}
                      data-testid={`market-choice-${opt.id}`}
                      className={`text-left p-3 rounded-md border transition-colors flex items-start justify-between gap-3 ${
                        selected
                          ? 'bg-[#162033] border-[#38BDF8]/60 text-slate-100'
                          : 'bg-[#0A0D12] border-[#232B38] text-slate-400 hover:border-[#334155]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-100">{opt.label}</div>
                        <div className="text-[11px] text-slate-400 truncate mt-0.5">
                          {opt.subtitle}
                        </div>
                      </div>
                      <span
                        className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 mt-0.5 ${
                          selected
                            ? 'bg-[#2563EB] border-[#3B82F6] text-white'
                            : 'border-[#334155] bg-[#11161E]'
                        }`}
                      >
                        {selected && <Check className="w-3 h-3" aria-hidden="true" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-[#232B38]">
              {!isStandaloneOnboarding && (
                <button
                  type="button"
                  onClick={() => logout()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md bg-[#161C26] hover:bg-[#1E2634] border border-[#232B38] text-rose-300 transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  Sign Out
                </button>
              )}

              <button
                type="submit"
                disabled={saving}
                data-testid="save-profile-submit-btn"
                className="ml-auto px-6 py-2.5 text-sm font-semibold rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-[#1E293B] disabled:text-slate-500 text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]"
              >
                {saving
                  ? 'Saving Information...'
                  : isStandaloneOnboarding
                  ? 'Submit & Open Trading Terminal'
                  : 'Update Profile'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
