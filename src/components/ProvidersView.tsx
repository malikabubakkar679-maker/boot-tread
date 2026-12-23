import React from 'react';
import { CATEGORY_LABELS } from '../config/assets';
import { ProviderStatusInfo } from '../types/trading';

interface ProvidersViewProps {
  providers: ProviderStatusInfo[];
  aiCommentaryConfigured: boolean;
}

export const ProvidersView: React.FC<ProvidersViewProps> = ({
  providers,
  aiCommentaryConfigured,
}) => {
  return (
    <div className="flex-1 overflow-y-auto p-6 max-w-6xl mx-auto w-full space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-100">
          Market Data Providers & Integration Architecture
        </h1>
        <p className="mt-1 text-sm text-slate-400 max-w-3xl">
          TradeVision AI routes all external market-data requests through server-side adapters so
          credentials never enter frontend bundles. Unsupported or unconfigured instruments report{' '}
          <span className="font-mono text-amber-400">DATA UNAVAILABLE</span> rather than fabricating
          prices or signals.
        </p>
      </div>

      {/* Providers Table */}
      <div className="bg-[#11161E] border border-[#232B38] rounded-md overflow-hidden">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-[#232B38] bg-[#0D1117] text-[11px] font-medium text-slate-400">
              <th className="py-3 px-4">Provider</th>
              <th className="py-3 px-3">Supported Markets</th>
              <th className="py-3 px-3">Server Environment Key</th>
              <th className="py-3 px-3">Status</th>
              <th className="py-3 px-4">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1D2430] text-xs">
            {providers.map((p) => (
              <tr key={p.id} className="hover:bg-[#161C26]">
                <td className="py-3 px-4 font-semibold text-slate-100 whitespace-nowrap">
                  {p.name}
                </td>
                <td className="py-3 px-3 text-slate-300">
                  {p.categories.map((c) => CATEGORY_LABELS[c]).join(' · ')}
                </td>
                <td className="py-3 px-3 font-mono text-slate-300">
                  {p.envVarName ? p.envVarName : 'None (Public API)'}
                </td>
                <td
                  className={`py-3 px-3 font-semibold whitespace-nowrap ${
                    p.configured ? 'text-emerald-400' : 'text-amber-400'
                  }`}
                >
                  {p.configured ? 'Configured & Active' : 'Credentials Required'}
                </td>
                <td className="py-3 px-4 text-slate-400">{p.notes}</td>
              </tr>
            ))}

            <tr className="hover:bg-[#161C26]">
              <td className="py-3 px-4 font-semibold text-slate-100 whitespace-nowrap">
                Gemini AI Technical Synthesis
              </td>
              <td className="py-3 px-3 text-slate-300">Grounded Signal Commentary</td>
              <td className="py-3 px-3 font-mono text-slate-300">GEMINI_API_KEY</td>
              <td
                className={`py-3 px-3 font-semibold whitespace-nowrap ${
                  aiCommentaryConfigured ? 'text-emerald-400' : 'text-slate-400'
                }`}
              >
                {aiCommentaryConfigured ? 'Configured & Active' : 'Deterministic Fallback'}
              </td>
              <td className="py-3 px-4 text-slate-400">
                Optional server-side synthesis strictly summarizing already-computed indicator values.
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Policy & Timeframe Aggregation Notes */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="p-5 bg-[#11161E] border border-[#232B38] rounded-md space-y-2">
          <h2 className="font-display text-sm font-semibold text-slate-100">
            Timeframe Aggregation & Data Limitations
          </h2>
          <p className="text-xs text-slate-400 leading-relaxed">
            Most regulated exchanges publish native 1m, 5m, 15m, 30m, 1h, and 4h intervals. When
            10-minute analysis is selected, TradeVision AI deterministically aggregates sequential
            5-minute OHLCV candles into 10-minute bars and explicitly flags the aggregation source
            in the dashboard header. Spot FX and Index feeds may omit trade volume when not reported
            by the upstream venue.
          </p>
        </div>

        <div className="p-5 bg-[#11161E] border border-[#232B38] rounded-md space-y-2">
          <h2 className="font-display text-sm font-semibold text-slate-100">
            OTC Markets & Anti-Fabrication Policy
          </h2>
          <p className="text-xs text-slate-400 leading-relaxed">
            OTC instruments (such as weekend or proprietary broker OTC pairs) use closed internal
            pricing that diverges from interbank and exchange order books. TradeVision AI refuses to
            scrape private platforms or claim OTC quotes match real exchanges, marking all OTC
            instruments explicitly <span className="font-mono text-rose-400">UNAVAILABLE</span>.
          </p>
        </div>
      </div>
    </div>
  );
};
