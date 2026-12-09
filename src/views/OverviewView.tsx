import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowRight,
  Plus,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import { AgentEmblem } from '../components/AgentEmblem.tsx';
import type {
  CompanyDatasetRecord,
  NavSection,
  PaperPortfolioState,
  SavedResearchRun,
  TrustItemAudit,
} from '../types/sentrix.ts';

interface OverviewViewProps {
  companies: CompanyDatasetRecord[];
  selectedCompany: CompanyDatasetRecord;
  researchRuns: SavedResearchRun[];
  trustAudits: Array<TrustItemAudit & { companyCode?: string; createdAt?: string }>;
  portfolio: PaperPortfolioState;
  isSystemRunning?: boolean;
  onSelectCompany: (code: string) => void;
  onNavigate: (section: NavSection) => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  companies,
  selectedCompany,
  researchRuns,
  trustAudits,
  portfolio,
  isSystemRunning = false,
  onSelectCompany,
  onNavigate,
}) => {
  const latestRun = researchRuns[0] ?? null;

  const analysedCompaniesCount = useMemo(() => {
    const codes = new Set(researchRuns.map((r) => r.companyCode));
    return codes.size;
  }, [researchRuns]);

  const allAuditItems = useMemo(
    () => [
      ...trustAudits,
      ...researchRuns.flatMap((r) =>
        (r.payload?.trustScan?.items ?? []).map((it) => ({
          ...it,
          companyCode: r.companyCode,
          createdAt: r.createdAt,
        }))
      ),
    ],
    [trustAudits, researchRuns]
  );

  const verifiedCount = allAuditItems.filter((a) => a.verificationResult === 'VERIFIED').length;
  const flaggedItems = allAuditItems.filter(
    (a) =>
      a.verificationResult === 'REJECTED' ||
      a.verificationResult === 'QUARANTINED_INJECTION' ||
      a.riskClassification === 'HIGH' ||
      a.riskClassification === 'CRITICAL_INJECTION'
  );
  const verifiedPct =
    allAuditItems.length > 0 ? Math.round((verifiedCount / allAuditItems.length) * 100) : 0;

  const resolvedRuns = useMemo(
    () => researchRuns.filter((r) => r.status === 'RESOLVED' && typeof r.brierScore === 'number'),
    [researchRuns]
  );

  const meanBrier = useMemo(() => {
    if (resolvedRuns.length === 0) return null;
    const sum = resolvedRuns.reduce((acc, r) => acc + (r.brierScore ?? 0), 0);
    return sum / resolvedRuns.length;
  }, [resolvedRuns]);

  const directionalHitRate = useMemo(() => {
    if (resolvedRuns.length === 0) return null;
    const hits = resolvedRuns.filter((r) => {
      const predictedUp = r.outperformProbability >= 50;
      return (predictedUp && r.revealedOutcome === 1) || (!predictedUp && r.revealedOutcome === 0);
    }).length;
    return Math.round((hits / resolvedRuns.length) * 100);
  }, [resolvedRuns]);

  const holdingsValue = portfolio.positions.reduce((sum, pos) => {
    const comp = companies.find((c) => c.code === pos.companyCode);
    const price = comp?.quantSummary.latestClose ?? pos.avgEntryPrice;
    return sum + pos.shares * price;
  }, 0);
  const totalPortfolioValue = portfolio.cashBalance + holdingsValue;
  const portfolioReturnPct =
    portfolio.initialCapital > 0
      ? ((totalPortfolioValue - portfolio.initialCapital) / portfolio.initialCapital) * 100
      : 0;

  const relativePerfData = companies.map((c) => ({
    code: c.code.replace('Company ', ''),
    return30d: c.quantSummary.return30dPct,
    alpha30d: c.quantSummary.relativeAlpha30dPct,
  }));

  const forecastSeriesData = useMemo(() => {
    return [...researchRuns]
      .slice(0, 10)
      .reverse()
      .map((r, idx) => ({
        label: `${r.companyCode.replace('Company ', '')} #${idx + 1}`,
        prob: r.outperformProbability,
      }));
  }, [researchRuns]);

  return (
    <div className="space-y-8">
      {/* Editorial Hero Header */}
      <section className="pb-7 border-b border-[#D9D9D0] flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6">
        <div className="space-y-2.5 max-w-2xl">
          <p className="text-xs font-support uppercase tracking-[0.14em] text-[#5E6157]">
            {selectedCompany.datasetSource === 'DEMO_DATA'
              ? 'Demo Universe · Seeded Anonymised Coverage'
              : 'Official Upload · Verified Active Dataset'}{' '}
            · {companies.length} Issuers
          </p>
          <h1 className="font-serif-editorial text-4xl sm:text-[44px] font-semibold tracking-tight text-[#252821] leading-[1.08] text-balance">
            See beyond the noise.
          </h1>
          <p className="text-[15px] font-support text-[#5E6157] leading-relaxed">
            Evidence-led research. Independent perspectives. Measurable forecasts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('research')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[10px] bg-[#252821] text-[#FFFFFF] text-sm font-medium hover:bg-[#252821]/90 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Research New Company
          </button>
          <button
            type="button"
            onClick={() => onNavigate('arena')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[10px] bg-[#FFFFFF] border border-[#D9D9D0] text-[#252821] text-sm font-medium hover:border-[#687A52] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Open Agent Arena
            <ArrowRight className="w-4 h-4 text-[#687A52]" />
          </button>
        </div>
      </section>

      {/* Four Compact KPI Cards with Large Editorial Typography */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="editorial-card p-5 hover:border-[#A69D8C] transition-colors">
          <div className="flex items-center justify-between text-xs font-support text-[#5E6157]">
            <span>Companies Analysed</span>
            <span className="font-mono text-[#687A52]">{researchRuns.length} Runs</span>
          </div>
          <div className="mt-3 flex items-baseline gap-1.5">
            <span className="font-serif-editorial text-4xl font-semibold text-[#252821] tabular-nums">
              {analysedCompaniesCount}
            </span>
            <span className="text-sm font-mono text-[#A69D8C] tabular-nums">
              / {companies.length}
            </span>
          </div>
          <p className="mt-2.5 text-xs font-support text-[#5E6157] truncate">
            Paper NAV {portfolioReturnPct >= 0 ? '+' : ''}
            {portfolioReturnPct.toFixed(2)}% · {portfolio.positions.length} positions
          </p>
        </div>

        <div className="editorial-card p-5 hover:border-[#A69D8C] transition-colors">
          <div className="flex items-center justify-between text-xs font-support text-[#5E6157]">
            <span>Agent Activity</span>
            <span className="font-mono text-[#687A52]">
              {isSystemRunning ? 'Analysing' : 'Standby'}
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-serif-editorial text-4xl font-semibold text-[#252821] tabular-nums">
              4
            </span>
            <span className="text-xs font-support text-[#5E6157]">
              Bull · Bear · Risk · Judge
            </span>
          </div>
          <p className="mt-2.5 text-xs font-support text-[#5E6157] truncate">
            {latestRun
              ? `Latest: ${latestRun.companyCode} (${latestRun.outperformProbability}%)`
              : 'Launch Agent Arena to synthesize'}
          </p>
        </div>

        <div className="editorial-card p-5 hover:border-[#A69D8C] transition-colors">
          <div className="flex items-center justify-between text-xs font-support text-[#5E6157]">
            <span>Verification Status</span>
            <span className="font-mono text-[#A35241] tabular-nums">
              {flaggedItems.length} Flagged
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-serif-editorial text-4xl font-semibold text-[#687A52] tabular-nums">
              {allAuditItems.length > 0 ? `${verifiedPct}%` : '—'}
            </span>
            <span className="text-xs font-mono text-[#5E6157] tabular-nums">
              {verifiedCount}/{allAuditItems.length}
            </span>
          </div>
          <p className="mt-2.5 text-xs font-support text-[#5E6157] truncate">
            Audited claims across filings & feeds
          </p>
        </div>

        <div className="editorial-card p-5 hover:border-[#A69D8C] transition-colors">
          <div className="flex items-center justify-between text-xs font-support text-[#5E6157]">
            <span>Forecast Performance</span>
            <span className="font-mono text-[#5E6157] tabular-nums">
              {resolvedRuns.length} Resolved
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-serif-editorial text-4xl font-semibold text-[#252821] tabular-nums">
              {directionalHitRate !== null ? `${directionalHitRate}%` : '—'}
            </span>
            <span className="text-xs font-mono text-[#687A52] tabular-nums">
              {meanBrier !== null ? `Brier ${meanBrier.toFixed(3)}` : 'Pending'}
            </span>
          </div>
          <p className="mt-2.5 text-xs font-support text-[#5E6157] truncate">
            {resolvedRuns.length > 0
              ? 'Directional hit rate across resolved runs'
              : 'Resolve outcomes in Forecast Lab'}
          </p>
        </div>
      </section>

      {/* Asymmetrical Editorial Grid: 8 Left / 4 Right */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* LEFT COLUMN (8 cols) */}
        <div className="xl:col-span-8 space-y-6">
          {/* Market Intelligence Chart */}
          <div className="editorial-card p-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2 mb-5">
              <div>
                <h2 className="font-serif-editorial text-xl font-semibold text-[#252821]">
                  Universe 30-Day Return & Relative Alpha
                </h2>
                <p className="text-xs font-support text-[#5E6157] mt-0.5">
                  Computed directly from active dataset closing prices versus benchmark series
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('research')}
                className="text-xs font-medium text-[#687A52] hover:underline whitespace-nowrap cursor-pointer"
              >
                Open Research Desk
              </button>
            </div>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={relativePerfData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid stroke="#D9D9D0" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="code" stroke="#5E6157" fontSize={11} tickLine={false} axisLine={false} />
                  <YAxis
                    stroke="#5E6157"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v) => `${v}%`}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      border: '1px solid #D9D9D0',
                      borderRadius: '10px',
                      fontSize: '12px',
                      color: '#252821',
                    }}
                    formatter={(value, name) => {
                      const num = typeof value === 'number' ? value : Number(value ?? 0);
                      return [
                        `${num > 0 ? '+' : ''}${num.toFixed(2)}%`,
                        name === 'return30d' ? '30D Return' : 'Relative Alpha',
                      ];
                    }}
                  />
                  <Bar dataKey="return30d" name="return30d" radius={[4, 4, 0, 0]} barSize={22}>
                    {relativePerfData.map((entry) => (
                      <Cell
                        key={entry.code}
                        fill={entry.return30d >= 0 ? '#687A52' : '#A35241'}
                      />
                    ))}
                  </Bar>
                  <Bar dataKey="alpha30d" name="alpha30d" fill="#A69D8C" radius={[4, 4, 0, 0]} barSize={22} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Forecast Performance Thin-Line Graph */}
          <div className="editorial-card p-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2 mb-5">
              <div>
                <h2 className="font-serif-editorial text-xl font-semibold text-[#252821]">
                  Forecast Calibration Trajectory
                </h2>
                <p className="text-xs font-support text-[#5E6157] mt-0.5">
                  Outperform probabilities across chronological Judge verdicts
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('forecast')}
                className="text-xs font-medium text-[#687A52] hover:underline whitespace-nowrap cursor-pointer"
              >
                Forecast Lab
              </button>
            </div>
            <div className="h-44 w-full">
              {forecastSeriesData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={forecastSeriesData} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                    <CartesianGrid stroke="#D9D9D0" strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="label" stroke="#5E6157" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis
                      stroke="#5E6157"
                      fontSize={11}
                      domain={[0, 100]}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(v) => `${v}%`}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        border: '1px solid #D9D9D0',
                        borderRadius: '10px',
                        fontSize: '12px',
                        color: '#252821',
                      }}
                      formatter={(value) => [`${value}%`, 'Outperform Probability']}
                    />
                    <Line
                      type="monotone"
                      dataKey="prob"
                      stroke="#687A52"
                      strokeWidth={2}
                      dot={{ r: 3.5, fill: '#687A52', stroke: '#FFFFFF', strokeWidth: 1.5 }}
                      activeDot={{ r: 5, fill: '#252821' }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-xs text-[#5E6157]">
                  No forecast runs recorded yet.
                </div>
              )}
            </div>
          </div>

          {/* Research Activity Ledger */}
          <div className="editorial-card p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-serif-editorial text-xl font-semibold text-[#252821]">
                Recent Research Activity
              </h2>
              <span className="text-xs font-mono text-[#5E6157] tabular-nums">
                {researchRuns.length} Dossiers
              </span>
            </div>

            <div className="divide-y divide-[#D9D9D0]">
              {researchRuns.slice(0, 5).map((run) => (
                <button
                  key={run.id}
                  type="button"
                  onClick={() => onSelectCompany(run.companyCode)}
                  className="w-full py-3.5 px-2 -mx-2 rounded-[10px] text-left flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-[#F5F3EC] transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-semibold text-[#252821]">
                        {run.companyCode}
                      </span>
                      <span className="text-[#A69D8C]">·</span>
                      <span className="font-mono text-[#5E6157]">{run.horizonWeeks}W</span>
                      <span className="text-[#A69D8C]">·</span>
                      <span className="font-support text-[#5E6157]">
                        {run.shockScenario === 'ILLUSTRATIVE_EXAMPLE'
                          ? 'Illustrative Demo'
                          : run.isShockSimulation
                          ? `Shock (${run.shockScenario})`
                          : 'Multi-Agent Synthesis'}
                      </span>
                    </div>
                    <p className="text-xs font-support text-[#5E6157] line-clamp-1 mt-1">
                      {run.summaryThesis}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0 font-mono text-xs tabular-nums">
                    <span
                      className={
                        run.outperformProbability >= 55
                          ? 'text-[#687A52] font-semibold'
                          : run.outperformProbability < 45
                          ? 'text-[#A35241] font-semibold'
                          : 'text-[#252821]'
                      }
                    >
                      {run.outperformProbability}%
                    </span>
                    <span className="text-[#A69D8C]">{run.status}</span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN (4 cols) */}
        <div className="xl:col-span-4 space-y-6">
          {/* Agent Activity */}
          <div className="editorial-card p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-serif-editorial text-xl font-semibold text-[#252821]">
                Agent Desk
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('arena')}
                className="text-xs font-medium text-[#687A52] hover:underline cursor-pointer"
              >
                Arena
              </button>
            </div>

            {latestRun?.payload ? (
              <div className="space-y-3">
                <p className="text-xs font-support text-[#5E6157]">
                  Latest perspective on{' '}
                  <span className="font-mono font-medium text-[#252821]">{latestRun.companyCode}</span>
                </p>
                <div className="divide-y divide-[#D9D9D0]">
                  {(
                    [
                      {
                        role: 'BULL' as const,
                        name: 'Bull Analyst',
                        score: `${latestRun.payload.bull.convictionScore}/100`,
                        color: 'text-[#687A52]',
                        note: latestRun.payload.bull.stanceTitle,
                      },
                      {
                        role: 'BEAR' as const,
                        name: 'Bear Analyst',
                        score: `${latestRun.payload.bear.convictionScore}/100`,
                        color: 'text-[#A35241]',
                        note: latestRun.payload.bear.stanceTitle,
                      },
                      {
                        role: 'RISK' as const,
                        name: 'Risk Officer',
                        score: `${latestRun.payload.risk.convictionScore}/100`,
                        color: 'text-[#7D7465]',
                        note: latestRun.payload.risk.stanceTitle,
                      },
                      {
                        role: 'JUDGE' as const,
                        name: 'Chief Judge',
                        score: `${latestRun.outperformProbability}%`,
                        color: 'text-[#252821]',
                        note: latestRun.directionalBias,
                      },
                    ]
                  ).map((ag) => (
                    <div key={ag.role} className="py-3 first:pt-0 last:pb-0 flex items-center gap-3">
                      <AgentEmblem role={ag.role} size="sm" active={isSystemRunning} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-medium text-[#252821]">{ag.name}</span>
                          <span className={`font-mono font-semibold tabular-nums ${ag.color}`}>
                            {ag.score}
                          </span>
                        </div>
                        <p className="text-[11px] font-support text-[#5E6157] truncate mt-0.5">
                          {ag.note}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <p className="text-xs font-support text-[#5E6157]">
                No agent debate runs logged yet.
              </p>
            )}
          </div>

          {/* Verification Feed */}
          <div className="editorial-card p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-serif-editorial text-xl font-semibold text-[#252821]">
                Verification Status
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('trust')}
                className="text-xs font-medium text-[#687A52] hover:underline cursor-pointer"
              >
                Trust Center
              </button>
            </div>

            <div className="divide-y divide-[#D9D9D0]">
              {allAuditItems.slice(0, 4).map((item, idx) => {
                const isRisk =
                  item.verificationResult === 'REJECTED' ||
                  item.verificationResult === 'QUARANTINED_INJECTION' ||
                  item.riskClassification === 'HIGH' ||
                  item.riskClassification === 'CRITICAL_INJECTION';
                return (
                  <div key={item.id + idx} className="py-3 first:pt-0 last:pb-0 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono text-[#252821] truncate">
                        {item.companyCode || selectedCompany.code} · {item.sourceName}
                      </span>
                      <span
                        className={`font-mono font-medium inline-flex items-center gap-1 shrink-0 ${
                          isRisk ? 'text-[#A35241]' : 'text-[#687A52]'
                        }`}
                      >
                        {isRisk ? (
                          <ShieldAlert className="w-3.5 h-3.5" />
                        ) : (
                          <ShieldCheck className="w-3.5 h-3.5" />
                        )}
                        {item.verificationResult}
                      </span>
                    </div>
                    <p className="text-xs font-support text-[#5E6157] line-clamp-2">
                      {item.claimText}
                    </p>
                  </div>
                );
              })}
              {allAuditItems.length === 0 && (
                <p className="text-xs font-support text-[#5E6157] py-3">
                  Run Agent Arena or Trust Verification to populate claim audits.
                </p>
              )}
            </div>
          </div>

          {/* Dataset Issuers Index */}
          <div className="editorial-card p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-serif-editorial text-xl font-semibold text-[#252821]">
                Coverage Universe
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('reports')}
                className="text-xs font-medium text-[#687A52] hover:underline cursor-pointer"
              >
                Reports
              </button>
            </div>

            <div className="divide-y divide-[#D9D9D0]">
              {companies.slice(0, 5).map((c) => {
                const isSelected = c.code === selectedCompany.code;
                return (
                  <button
                    key={c.code}
                    type="button"
                    onClick={() => onSelectCompany(c.code)}
                    className={`w-full py-2.5 px-2 -mx-2 rounded-[10px] flex items-center justify-between text-xs transition-colors cursor-pointer ${
                      isSelected ? 'bg-[#E8E7DF]/70' : 'hover:bg-[#F5F3EC]'
                    }`}
                  >
                    <div className="text-left min-w-0">
                      <span className="font-mono font-semibold text-[#252821] block">{c.code}</span>
                      <span className="text-[11px] font-support text-[#5E6157] truncate block">
                        {c.sectorLabel}
                      </span>
                    </div>
                    <div className="text-right font-mono tabular-nums shrink-0">
                      <span className="text-[#252821] block">
                        {c.quantSummary.latestClose.toFixed(2)}
                      </span>
                      <span
                        className={`inline-flex items-center gap-0.5 ${
                          c.quantSummary.return30dPct >= 0 ? 'text-[#687A52]' : 'text-[#A35241]'
                        }`}
                      >
                        <TrendingUp className="w-3 h-3" />
                        {c.quantSummary.return30dPct >= 0 ? '+' : ''}
                        {c.quantSummary.return30dPct.toFixed(1)}%
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
