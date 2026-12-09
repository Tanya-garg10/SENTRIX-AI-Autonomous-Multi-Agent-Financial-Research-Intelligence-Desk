import React, { useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, Bookmark, Loader2, Plus, ShieldAlert, Trash2 } from 'lucide-react';
import type { ToastMessage } from '../components/ToastContainer.tsx';
import type { CompanyDatasetRecord, PaperPortfolioState } from '../types/sentrix.ts';

interface PortfolioManagerViewProps {
  companies: CompanyDatasetRecord[];
  portfolio: PaperPortfolioState;
  onUpdatePortfolio: (updated: PaperPortfolioState) => Promise<void>;
  onToast?: (tone: ToastMessage['tone'], title: string, detail?: string) => void;
}

const CHART_COLORS = ['#687A52', '#252821', '#A69D8C', '#7D7465', '#A35241'];

export const PortfolioManagerView: React.FC<PortfolioManagerViewProps> = ({
  companies,
  portfolio,
  onUpdatePortfolio,
  onToast,
}) => {
  const [allocCode, setAllocCode] = useState(companies[0]?.code ?? '');
  const [allocAmount, setAllocAmount] = useState(150000);
  const [busy, setBusy] = useState(false);
  const [guardrailError, setGuardrailError] = useState<string | null>(null);
  const [stressScenario, setStressScenario] = useState<'NONE' | 'DRAWDOWN_10' | 'RATE_50BPS' | 'VOL_2X'>('NONE');

  useEffect(() => {
    if (!companies.some((c) => c.code === allocCode)) {
      setAllocCode(companies[0]?.code ?? '');
    }
  }, [companies, allocCode]);

  const positionSnapshots = useMemo(() => {
    return portfolio.positions.map((pos) => {
      const comp = companies.find((c) => c.code === pos.companyCode);
      const currentPrice = comp?.quantSummary.latestClose ?? pos.avgEntryPrice;
      const marketValue = pos.shares * currentPrice;
      const costBasis = pos.shares * pos.avgEntryPrice;
      const pnl = marketValue - costBasis;
      const pnlPct = costBasis > 0 ? (pnl / costBasis) * 100 : 0;
      const vol = comp?.quantSummary.annualizedVolatilityPct ?? 20;
      return {
        ...pos,
        currentPrice,
        marketValue,
        pnl,
        pnlPct,
        vol,
      };
    });
  }, [portfolio.positions, companies]);

  const holdingsTotal = positionSnapshots.reduce((s, p) => s + p.marketValue, 0);
  const totalNav = portfolio.cashBalance + holdingsTotal;
  const totalReturnPct =
    portfolio.initialCapital > 0
      ? ((totalNav - portfolio.initialCapital) / portfolio.initialCapital) * 100
      : 0;

  const allocationData = [
    ...positionSnapshots.map((p) => ({
      name: p.companyCode,
      value: Math.round(p.marketValue),
    })),
    { name: 'Cash Reserve', value: Math.round(portfolio.cashBalance) },
  ];

  const sectorExposureData = useMemo(() => {
    const map: Record<string, number> = {};
    for (const pos of positionSnapshots) {
      map[pos.sectorLabel] = (map[pos.sectorLabel] ?? 0) + pos.marketValue;
    }
    return Object.entries(map).map(([sector, value]) => ({
      sector,
      pct: totalNav > 0 ? Number(((value / totalNav) * 100).toFixed(1)) : 0,
      value: Math.round(value),
    }));
  }, [positionSnapshots, totalNav]);

  const { perfSeries, maxSimulatedDd, hasBenchmarkSeries } = useMemo(() => {
    const shortestLen = Math.min(
      ...companies.map((c) => c.priceSeries.length).filter((len) => len > 0),
      60
    );
    if (!Number.isFinite(shortestLen) || shortestLen <= 1) {
      return { perfSeries: [], maxSimulatedDd: 0, hasBenchmarkSeries: false };
    }

    const refComp = companies[0];
    const bench0 = refComp?.priceSeries[0]?.benchmarkClose ?? 0;
    const hasBench = bench0 > 0;

    const series: Array<{
      date: string;
      portfolioIndex: number;
      benchmarkIndex?: number;
      drawdownPct: number;
    }> = [];
    let peak = 100;
    let maxDd = 0;

    for (let i = 0; i < shortestLen; i++) {
      const date = refComp.priceSeries[i]?.date ?? `D${i}`;
      const benchCurr = refComp.priceSeries[i]?.benchmarkClose ?? 0;
      const benchmarkIndex =
        hasBench && benchCurr > 0 ? Number(((benchCurr / bench0) * 100).toFixed(2)) : undefined;

      let navAtDay = portfolio.cashBalance;
      for (const pos of portfolio.positions) {
        const comp = companies.find((c) => c.code === pos.companyCode);
        if (!comp || !comp.priceSeries[i] || !comp.priceSeries[0] || comp.priceSeries[0].close <= 0) {
          navAtDay += pos.allocatedCapital;
        } else {
          const ratio = comp.priceSeries[i].close / comp.priceSeries[0].close;
          navAtDay += pos.allocatedCapital * ratio;
        }
      }

      const startNav =
        portfolio.cashBalance +
        portfolio.positions.reduce((s, p) => s + p.allocatedCapital, 0);
      const portfolioIndex = startNav > 0 ? Number(((navAtDay / startNav) * 100).toFixed(2)) : 100;

      if (portfolioIndex > peak) peak = portfolioIndex;
      const dd = peak > 0 ? Number((((portfolioIndex - peak) / peak) * 100).toFixed(2)) : 0;
      if (Math.abs(dd) > maxDd) maxDd = Math.abs(dd);

      series.push(
        benchmarkIndex !== undefined
          ? { date, portfolioIndex, benchmarkIndex, drawdownPct: dd }
          : { date, portfolioIndex, drawdownPct: dd }
      );
    }

    return { perfSeries: series, maxSimulatedDd: Number(maxDd.toFixed(2)), hasBenchmarkSeries: hasBench };
  }, [companies, portfolio.cashBalance, portfolio.positions]);

  const stressImpact = useMemo(() => {
    if (stressScenario === 'NONE') return { deltaVal: 0, label: 'Baseline (No Stress)' };
    if (stressScenario === 'DRAWDOWN_10') {
      return {
        deltaVal: -holdingsTotal * 0.1,
        label: '-10% Broad Equity Drawdown',
      };
    }
    if (stressScenario === 'RATE_50BPS') {
      const weightedImpact = positionSnapshots.reduce((sum, p) => {
        const comp = companies.find((c) => c.code === p.companyCode);
        const de = comp?.financials[comp.financials.length - 1]?.debtToEquity ?? 0.5;
        const shockFactor = de > 0.7 ? -0.065 : -0.025;
        return sum + p.marketValue * shockFactor;
      }, 0);
      return {
        deltaVal: weightedImpact,
        label: '+50 bps Policy Rate Shock',
      };
    }
    const volShock = positionSnapshots.reduce(
      (sum, p) => sum - p.marketValue * Math.min(0.25, (p.vol / 100) * 0.35),
      0
    );
    return {
      deltaVal: volShock,
      label: '2x Volatility Tail Event',
    };
  }, [stressScenario, holdingsTotal, positionSnapshots, companies]);

  const handleToggleWatchlist = async (code: string) => {
    setBusy(true);
    setGuardrailError(null);
    try {
      const exists = portfolio.watchlist.includes(code);
      const nextList = exists
        ? portfolio.watchlist.filter((w) => w !== code)
        : [...portfolio.watchlist, code].slice(0, 30);
      await onUpdatePortfolio({ ...portfolio, watchlist: nextList });
      onToast?.('info', exists ? 'Removed from Watchlist' : 'Added to Watchlist', code);
    } catch (err) {
      setGuardrailError(err instanceof Error ? err.message : 'Failed to update watchlist.');
    } finally {
      setBusy(false);
    }
  };

  const handleAllocatePosition = async () => {
    setGuardrailError(null);
    const comp = companies.find((c) => c.code === allocCode);
    if (!comp) {
      setGuardrailError('Select a valid company from the active dataset.');
      return;
    }
    if (!Number.isFinite(allocAmount) || allocAmount <= 0) {
      setGuardrailError('Enter a valid positive simulated capital amount.');
      return;
    }
    if (allocAmount > portfolio.cashBalance) {
      setGuardrailError('Insufficient simulated cash balance for this allocation.');
      return;
    }

    const existingSnap = positionSnapshots.find((p) => p.companyCode === comp.code);
    const newPositionValue = (existingSnap ? existingSnap.marketValue : 0) + allocAmount;
    const projectedPositionPct = totalNav > 0 ? (newPositionValue / totalNav) * 100 : 100;

    if (projectedPositionPct > portfolio.maxPositionPct) {
      setGuardrailError(
        `Blocked by Position Limit Guardrail: ${projectedPositionPct.toFixed(1)}% exceeds max ${portfolio.maxPositionPct}% single-position limit.`
      );
      return;
    }

    const sectorValue =
      positionSnapshots
        .filter((p) => p.sectorLabel === comp.sectorLabel)
        .reduce((s, p) => s + p.marketValue, 0) + allocAmount;
    const projectedSectorPct = totalNav > 0 ? (sectorValue / totalNav) * 100 : 100;

    if (projectedSectorPct > portfolio.maxSectorPct) {
      setGuardrailError(
        `Blocked by Sector Exposure Guardrail: ${projectedSectorPct.toFixed(1)}% exceeds max ${portfolio.maxSectorPct}% sector limit.`
      );
      return;
    }

    const price = comp.quantSummary.latestClose > 0 ? comp.quantSummary.latestClose : 100;
    const addedShares = Number((allocAmount / price).toFixed(2));
    const existingPos = portfolio.positions.find((p) => p.companyCode === comp.code);

    const updatedPositions = existingPos
      ? portfolio.positions.map((p) =>
          p.companyCode === comp.code
            ? {
                ...p,
                shares: Number((p.shares + addedShares).toFixed(2)),
                allocatedCapital: Number((p.allocatedCapital + allocAmount).toFixed(2)),
                avgEntryPrice: Number(
                  ((p.allocatedCapital + allocAmount) / (p.shares + addedShares)).toFixed(2)
                ),
              }
            : p
        )
      : [
          ...portfolio.positions,
          {
            companyCode: comp.code,
            sectorLabel: comp.sectorLabel,
            shares: addedShares,
            avgEntryPrice: price,
            allocatedCapital: allocAmount,
            addedAt: new Date().toISOString(),
          },
        ];

    setBusy(true);
    try {
      await onUpdatePortfolio({
        ...portfolio,
        cashBalance: Number((portfolio.cashBalance - allocAmount).toFixed(2)),
        positions: updatedPositions,
      });
      onToast?.(
        'success',
        'Paper Position Allocated',
        `${comp.code} · +${allocAmount.toLocaleString('en-IN')}`
      );
    } catch (err) {
      setGuardrailError(err instanceof Error ? err.message : 'Failed to save paper position.');
    } finally {
      setBusy(false);
    }
  };

  const handleClosePosition = async (code: string) => {
    const snap = positionSnapshots.find((p) => p.companyCode === code);
    if (!snap) return;
    setBusy(true);
    setGuardrailError(null);
    try {
      await onUpdatePortfolio({
        ...portfolio,
        cashBalance: Number((portfolio.cashBalance + snap.marketValue).toFixed(2)),
        positions: portfolio.positions.filter((p) => p.companyCode !== code),
      });
      onToast?.('info', 'Paper Position Closed', `${code} settled back to simulated cash.`);
    } catch (err) {
      setGuardrailError(err instanceof Error ? err.message : 'Failed to close paper position.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-7">
      {/* Editorial Header */}
      <div className="pb-6 border-b border-[#D9D9D0] flex flex-col xl:flex-row xl:items-end xl:justify-between gap-4">
        <div>
          <p className="text-xs font-support uppercase tracking-[0.14em] text-[#5E6157]">
            Simulated Paper Portfolio · Educational Capital & Risk Allocation
          </p>
          <h1 className="font-serif-editorial text-3xl sm:text-4xl font-semibold tracking-tight text-[#252821] mt-1">
            Portfolio Manager
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-xs font-mono text-[#5E6157] tabular-nums">
          <span>Max Position: {portfolio.maxPositionPct}%</span>
          <span className="text-[#D9D9D0]">|</span>
          <span>Max Sector: {portfolio.maxSectorPct}%</span>
          <span className="text-[#D9D9D0]">|</span>
          <span>Drawdown Ceiling: {portfolio.maxDrawdownPct}%</span>
        </div>
      </div>

      {maxSimulatedDd > portfolio.maxDrawdownPct && (
        <div className="editorial-card px-4 py-3 border-[#A35241]/45 flex items-center gap-3 text-xs text-[#A35241]">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>
            Drawdown Guardrail Alert: Simulated portfolio historical drawdown (-{maxSimulatedDd.toFixed(2)}%) exceeds your configured threshold (-{portfolio.maxDrawdownPct}%).
          </span>
        </div>
      )}

      {/* 4 Portfolio KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="editorial-card p-5">
          <p className="text-xs font-support text-[#5E6157]">Portfolio Value (Simulated)</p>
          <p className="font-serif-editorial text-3xl sm:text-4xl font-semibold text-[#252821] mt-2 tabular-nums">
            {totalNav.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
          </p>
          <p className="text-xs text-[#5E6157] mt-1.5 font-mono tabular-nums">
            Initial: {portfolio.initialCapital.toLocaleString('en-IN')}
          </p>
        </div>

        <div className="editorial-card p-5">
          <p className="text-xs font-support text-[#5E6157]">Simulated Returns</p>
          <p
            className={`font-serif-editorial text-3xl sm:text-4xl font-semibold mt-2 tabular-nums ${
              totalReturnPct >= 0 ? 'text-[#687A52]' : 'text-[#A35241]'
            }`}
          >
            {totalReturnPct >= 0 ? '+' : ''}
            {totalReturnPct.toFixed(2)}%
          </p>
          <p className="text-xs text-[#5E6157] mt-1.5 font-mono tabular-nums">
            Cash: {portfolio.cashBalance.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
          </p>
        </div>

        <div className="editorial-card p-5">
          <p className="text-xs font-support text-[#5E6157]">Risk Metrics · Max Drawdown</p>
          <p
            className={`font-serif-editorial text-3xl sm:text-4xl font-semibold mt-2 tabular-nums ${
              maxSimulatedDd > portfolio.maxDrawdownPct ? 'text-[#A35241]' : 'text-[#252821]'
            }`}
          >
            -{maxSimulatedDd.toFixed(2)}%
          </p>
          <p className="text-xs font-support text-[#5E6157] mt-1.5">
            Guardrail ceiling: -{portfolio.maxDrawdownPct}%
          </p>
        </div>

        <div className="editorial-card p-5">
          <p className="text-xs font-support text-[#5E6157]">Stress-Test Impact</p>
          <p
            className={`font-serif-editorial text-3xl sm:text-4xl font-semibold mt-2 tabular-nums ${
              stressImpact.deltaVal < 0 ? 'text-[#A35241]' : 'text-[#7D7465]'
            }`}
          >
            {stressImpact.deltaVal >= 0 ? '+' : ''}
            {stressImpact.deltaVal.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
          </p>
          <p className="text-xs font-support text-[#5E6157] mt-1.5 truncate">{stressImpact.label}</p>
        </div>
      </div>

      {/* Capital Allocator & Watchlist */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <div className="editorial-card p-6 xl:col-span-2 space-y-4">
          <h2 className="font-serif-editorial text-xl font-semibold text-[#252821]">
            Simulate Capital Allocation (Guardrail-Enforced)
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select
              value={allocCode}
              onChange={(e) => setAllocCode(e.target.value)}
              aria-label="Select Company to Allocate"
              className="px-3 py-2 rounded-[10px] bg-[#F5F3EC] border border-[#D9D9D0] text-sm font-mono text-[#252821] focus:outline-none focus:border-[#687A52]"
            >
              {companies.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} ({c.quantSummary.latestClose.toFixed(2)})
                </option>
              ))}
            </select>

            <input
              type="number"
              min={1000}
              step={25000}
              value={Number.isFinite(allocAmount) ? allocAmount : ''}
              onChange={(e) => {
                const val = e.target.value === '' ? 0 : Number(e.target.value);
                setAllocAmount(Number.isFinite(val) ? val : 0);
              }}
              aria-label="Simulated Capital Amount"
              className="px-3 py-2 rounded-[10px] bg-[#F5F3EC] border border-[#D9D9D0] text-sm font-mono text-[#252821] focus:outline-none focus:border-[#687A52]"
            />

            <button
              type="button"
              disabled={busy || !allocCode}
              onClick={handleAllocatePosition}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-[10px] bg-[#687A52] text-[#FFFFFF] text-sm font-medium hover:bg-[#687A52]/90 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              {busy ? 'Updating...' : 'Add Paper Position'}
            </button>
          </div>

          {guardrailError && (
            <div className="flex items-start gap-2 text-xs text-[#A35241] pt-1">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>{guardrailError}</span>
            </div>
          )}

          {/* Stress Test Selector */}
          <div className="pt-4 border-t border-[#D9D9D0] flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs font-support text-[#5E6157]">Stress-Test Scenario:</span>
            <div className="flex flex-wrap items-center gap-1 p-1 rounded-[10px] bg-[#E8E7DF] border border-[#D9D9D0]">
              {(
                [
                  ['NONE', 'Baseline'],
                  ['DRAWDOWN_10', '-10% Market Drop'],
                  ['RATE_50BPS', '+50 bps Rate Hike'],
                  ['VOL_2X', '2x Volatility Spike'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setStressScenario(key)}
                  className={`px-2.5 py-1 rounded-[8px] text-xs transition-colors cursor-pointer ${
                    stressScenario === key
                      ? 'bg-[#FFFFFF] text-[#252821] font-semibold shadow-2xs'
                      : 'text-[#5E6157] hover:text-[#252821]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Research Watchlist */}
        <div className="editorial-card p-6 space-y-3">
          <h2 className="font-serif-editorial text-xl font-semibold text-[#252821]">
            Research Watchlist ({portfolio.watchlist.length})
          </h2>
          <div className="divide-y divide-[#D9D9D0]/70">
            {companies.map((c) => {
              const watched = portfolio.watchlist.includes(c.code);
              return (
                <div
                  key={c.code}
                  className="flex items-center justify-between py-2.5 first:pt-0 last:pb-0 text-xs"
                >
                  <div>
                    <span className="font-mono text-[#252821] font-medium">{c.code}</span>
                    <span className="text-[#5E6157] ml-2 font-mono tabular-nums">
                      {c.quantSummary.latestClose.toFixed(2)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleWatchlist(c.code)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] border transition-colors cursor-pointer ${
                      watched
                        ? 'bg-[#687A52]/12 border-[#687A52]/35 text-[#687A52] font-medium'
                        : 'bg-[#F5F3EC] border-[#D9D9D0] text-[#5E6157] hover:text-[#252821]'
                    }`}
                  >
                    <Bookmark className="w-3 h-3" />
                    {watched ? 'Watching' : 'Watch'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="editorial-card p-5">
          <h3 className="font-serif-editorial text-base font-semibold text-[#252821] mb-0.5">
            Asset Allocation
          </h3>
          <p className="text-[11px] font-support text-[#5E6157] mb-2">Capital vs. cash reserve</p>
          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={allocationData}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={42}
                  outerRadius={68}
                  paddingAngle={2}
                >
                  {allocationData.map((entry, idx) => (
                    <Cell
                      key={entry.name}
                      fill={
                        entry.name === 'Cash Reserve'
                          ? '#E8E7DF'
                          : CHART_COLORS[idx % CHART_COLORS.length]
                      }
                    />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #D9D9D0',
                    borderRadius: '10px',
                    fontSize: '12px',
                    color: '#252821',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="editorial-card p-5">
          <h3 className="font-serif-editorial text-base font-semibold text-[#252821] mb-0.5">
            Sector Exposure
          </h3>
          <p className="text-[11px] font-support text-[#5E6157] mb-2">
            Limit {portfolio.maxSectorPct}% per sector
          </p>
          <div className="h-44 w-full">
            {sectorExposureData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={sectorExposureData}
                  layout="vertical"
                  margin={{ top: 4, right: 12, left: 4, bottom: 4 }}
                >
                  <XAxis type="number" domain={[0, 100]} hide />
                  <YAxis
                    type="category"
                    dataKey="sector"
                    stroke="#5E6157"
                    fontSize={10}
                    width={90}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      border: '1px solid #D9D9D0',
                      borderRadius: '10px',
                      fontSize: '12px',
                      color: '#252821',
                    }}
                    formatter={(val) => [`${val}%`, 'Weight']}
                  />
                  <Bar dataKey="pct" fill="#687A52" radius={[0, 4, 4, 0]} barSize={14} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-[#5E6157]">
                Allocate a position to view sector exposure.
              </div>
            )}
          </div>
        </div>

        <div className="editorial-card p-5">
          <h3 className="font-serif-editorial text-base font-semibold text-[#252821] mb-0.5">
            Simulated Performance
          </h3>
          <p className="text-[11px] font-support text-[#5E6157] mb-2">Rebased 100 vs. benchmark</p>
          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={perfSeries} margin={{ top: 6, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid stroke="#D9D9D0" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="date" hide />
                <YAxis stroke="#5E6157" fontSize={10} domain={['auto', 'auto']} tickLine={false} axisLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #D9D9D0',
                    borderRadius: '10px',
                    fontSize: '12px',
                    color: '#252821',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="portfolioIndex"
                  stroke="#687A52"
                  strokeWidth={1.75}
                  fill="#687A52"
                  fillOpacity={0.12}
                  name="Paper Portfolio"
                />
                {hasBenchmarkSeries && (
                  <Area
                    type="monotone"
                    dataKey="benchmarkIndex"
                    stroke="#A69D8C"
                    strokeWidth={1.5}
                    fill="transparent"
                    strokeDasharray="4 4"
                    name="Benchmark"
                  />
                )}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="editorial-card p-5">
          <h3 className="font-serif-editorial text-base font-semibold text-[#252821] mb-0.5">
            Drawdown Curve
          </h3>
          <p className="text-[11px] font-support text-[#5E6157] mb-2">Peak-to-trough equity %</p>
          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={perfSeries} margin={{ top: 6, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid stroke="#D9D9D0" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="date" hide />
                <YAxis stroke="#5E6157" fontSize={10} tickLine={false} axisLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #D9D9D0',
                    borderRadius: '10px',
                    fontSize: '12px',
                    color: '#252821',
                  }}
                />
                <Bar dataKey="drawdownPct" fill="#A35241" fillOpacity={0.82} name="Drawdown %" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Position Breakdown Table */}
      <div className="editorial-card p-6">
        <h3 className="font-serif-editorial text-xl font-semibold text-[#252821] mb-3">
          Position-Level Ledger
        </h3>
        {positionSnapshots.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-[#D9D9D0] text-xs text-[#5E6157]">
                  <th className="py-2.5 pr-4 font-medium">Company</th>
                  <th className="py-2.5 pr-4 font-medium">Sector</th>
                  <th className="py-2.5 pr-4 font-medium text-right">Shares</th>
                  <th className="py-2.5 pr-4 font-medium text-right">Entry</th>
                  <th className="py-2.5 pr-4 font-medium text-right">Last Close</th>
                  <th className="py-2.5 pr-4 font-medium text-right">Market Value</th>
                  <th className="py-2.5 pr-4 font-medium text-right">Weight %</th>
                  <th className="py-2.5 pr-4 font-medium text-right">Sim. P&L</th>
                  <th className="py-2.5 font-medium text-right">Close</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D9D9D0]/70">
                {positionSnapshots.map((p) => {
                  const weight = totalNav > 0 ? (p.marketValue / totalNav) * 100 : 0;
                  return (
                    <tr key={p.companyCode} className="hover:bg-[#F5F3EC] transition-colors">
                      <td className="py-2.5 pr-4 font-mono font-medium text-[#252821]">
                        {p.companyCode}
                      </td>
                      <td className="py-2.5 pr-4 text-xs text-[#5E6157]">{p.sectorLabel}</td>
                      <td className="py-2.5 pr-4 font-mono text-right tabular-nums text-[#252821]">
                        {p.shares.toFixed(2)}
                      </td>
                      <td className="py-2.5 pr-4 font-mono text-right tabular-nums text-[#5E6157]">
                        {p.avgEntryPrice.toFixed(2)}
                      </td>
                      <td className="py-2.5 pr-4 font-mono text-right tabular-nums text-[#252821]">
                        {p.currentPrice.toFixed(2)}
                      </td>
                      <td className="py-2.5 pr-4 font-mono text-right tabular-nums text-[#252821]">
                        {p.marketValue.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                      </td>
                      <td className="py-2.5 pr-4 font-mono text-right text-[#687A52] font-medium tabular-nums">
                        {weight.toFixed(1)}%
                      </td>
                      <td
                        className={`py-2.5 pr-4 font-mono text-right tabular-nums font-medium ${
                          p.pnl >= 0 ? 'text-[#687A52]' : 'text-[#A35241]'
                        }`}
                      >
                        {p.pnl >= 0 ? '+' : ''}
                        {p.pnlPct.toFixed(2)}%
                      </td>
                      <td className="py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => handleClosePosition(p.companyCode)}
                          aria-label={`Close ${p.companyCode} paper position`}
                          className="p-1.5 text-[#5E6157] hover:text-[#A35241] transition-colors cursor-pointer"
                          title="Close paper position"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-xs font-support text-[#5E6157] py-4">
            No simulated paper positions allocated yet. Use the Capital Allocator above to construct a paper portfolio.
          </p>
        )}
      </div>
    </div>
  );
};
