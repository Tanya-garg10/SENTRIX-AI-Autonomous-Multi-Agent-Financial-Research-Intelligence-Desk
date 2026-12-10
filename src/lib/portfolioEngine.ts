import type {
  CompanyDatasetRecord,
  PaperPortfolioState,
  PaperPosition,
} from '../types/sentrix.ts';

export type StressScenario = 'NONE' | 'DRAWDOWN_10' | 'RATE_50BPS' | 'VOL_2X';

export interface PositionSnapshot extends PaperPosition {
  currentPrice: number;
  marketValue: number;
  pnl: number;
  pnlPct: number;
  vol: number;
}

export interface PortfolioTotals {
  holdingsTotal: number;
  totalNav: number;
  totalReturnPct: number;
}

export interface SectorExposureRow {
  sector: string;
  pct: number;
  value: number;
}

export interface StressImpact {
  deltaVal: number;
  label: string;
}

export interface PerformancePoint {
  date: string;
  portfolioIndex: number;
  benchmarkIndex?: number;
  drawdownPct: number;
}

export interface PerformanceSeries {
  perfSeries: PerformancePoint[];
  maxSimulatedDd: number;
  hasBenchmarkSeries: boolean;
}

export type AllocationResult =
  | { ok: true; positions: PaperPosition[]; cashBalance: number }
  | { ok: false; error: string };

const FALLBACK_ANNUAL_VOL_PCT = 20;
const FALLBACK_LATEST_CLOSE = 100;

export function computePositionSnapshots(
  positions: PaperPosition[],
  companies: CompanyDatasetRecord[]
): PositionSnapshot[] {
  return positions.map((pos) => {
    const comp = companies.find((c) => c.code === pos.companyCode);
    const currentPrice = comp?.quantSummary.latestClose ?? pos.avgEntryPrice;
    const marketValue = pos.shares * currentPrice;
    const costBasis = pos.shares * pos.avgEntryPrice;
    const pnl = marketValue - costBasis;
    const pnlPct = costBasis > 0 ? (pnl / costBasis) * 100 : 0;
    const vol = comp?.quantSummary.annualizedVolatilityPct ?? FALLBACK_ANNUAL_VOL_PCT;
    return { ...pos, currentPrice, marketValue, pnl, pnlPct, vol };
  });
}

export function computePortfolioTotals(
  snapshots: PositionSnapshot[],
  cashBalance: number,
  initialCapital: number
): PortfolioTotals {
  const holdingsTotal = snapshots.reduce((s, p) => s + p.marketValue, 0);
  const totalNav = cashBalance + holdingsTotal;
  const totalReturnPct =
    initialCapital > 0 ? ((totalNav - initialCapital) / initialCapital) * 100 : 0;
  return { holdingsTotal, totalNav, totalReturnPct };
}

export function computeSectorExposure(
  snapshots: PositionSnapshot[],
  totalNav: number
): SectorExposureRow[] {
  const map: Record<string, number> = {};
  for (const pos of snapshots) {
    map[pos.sectorLabel] = (map[pos.sectorLabel] ?? 0) + pos.marketValue;
  }
  return Object.entries(map).map(([sector, value]) => ({
    sector,
    pct: totalNav > 0 ? Number(((value / totalNav) * 100).toFixed(1)) : 0,
    value: Math.round(value),
  }));
}

export function computeStressImpact(
  scenario: StressScenario,
  snapshots: PositionSnapshot[],
  holdingsTotal: number,
  companies: CompanyDatasetRecord[]
): StressImpact {
  if (scenario === 'NONE') return { deltaVal: 0, label: 'Baseline (No Stress)' };
  if (scenario === 'DRAWDOWN_10') {
    return { deltaVal: -holdingsTotal * 0.1, label: '-10% Broad Equity Drawdown' };
  }
  if (scenario === 'RATE_50BPS') {
    const weightedImpact = snapshots.reduce((sum, p) => {
      const comp = companies.find((c) => c.code === p.companyCode);
      const de = comp?.financials[comp.financials.length - 1]?.debtToEquity ?? 0.5;
      const shockFactor = de > 0.7 ? -0.065 : -0.025;
      return sum + p.marketValue * shockFactor;
    }, 0);
    return { deltaVal: weightedImpact, label: '+50 bps Policy Rate Shock' };
  }
  const volShock = snapshots.reduce(
    (sum, p) => sum - p.marketValue * Math.min(0.25, (p.vol / 100) * 0.35),
    0
  );
  return { deltaVal: volShock, label: '2x Volatility Tail Event' };
}

export function simulatePortfolioPerformance(
  companies: CompanyDatasetRecord[],
  portfolio: PaperPortfolioState
): PerformanceSeries {
  const lengths = companies
    .map((c) => c.priceSeries.length)
    .filter((len) => len > 0);
  const shortestLen = lengths.length > 0 ? Math.min(...lengths, 60) : 0;
  if (shortestLen <= 1) {
    return { perfSeries: [], maxSimulatedDd: 0, hasBenchmarkSeries: false };
  }

  const refComp = companies[0];
  const bench0 = refComp?.priceSeries[0]?.benchmarkClose ?? 0;
  const hasBench = bench0 > 0;

  const series: PerformancePoint[] = [];
  let peak = 100;
  let maxDd = 0;

  const startNav =
    portfolio.cashBalance +
    portfolio.positions.reduce((s, p) => s + p.allocatedCapital, 0);

  for (let i = 0; i < shortestLen; i++) {
    const date = refComp?.priceSeries[i]?.date ?? `D${i}`;
    const benchCurr = refComp?.priceSeries[i]?.benchmarkClose ?? 0;
    const benchmarkIndex =
      hasBench && benchCurr > 0
        ? Number(((benchCurr / bench0) * 100).toFixed(2))
        : undefined;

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

  return {
    perfSeries: series,
    maxSimulatedDd: Number(maxDd.toFixed(2)),
    hasBenchmarkSeries: hasBench,
  };
}

export function evaluateAllocation(params: {
  portfolio: PaperPortfolioState;
  snapshots: PositionSnapshot[];
  totalNav: number;
  company: CompanyDatasetRecord;
  amount: number;
}): AllocationResult {
  const { portfolio, snapshots, totalNav, company: comp, amount } = params;

  if (!Number.isFinite(amount) || amount <= 0) {
    return { ok: false, error: 'Enter a valid positive simulated capital amount.' };
  }
  if (amount > portfolio.cashBalance) {
    return { ok: false, error: 'Insufficient simulated cash balance for this allocation.' };
  }

  const existingSnap = snapshots.find((p) => p.companyCode === comp.code);
  const newPositionValue = (existingSnap ? existingSnap.marketValue : 0) + amount;
  const projectedPositionPct = totalNav > 0 ? (newPositionValue / totalNav) * 100 : 100;

  if (projectedPositionPct > portfolio.maxPositionPct) {
    return {
      ok: false,
      error: `Blocked by Position Limit Guardrail: ${projectedPositionPct.toFixed(1)}% exceeds max ${portfolio.maxPositionPct}% single-position limit.`,
    };
  }

  const sectorValue =
    snapshots
      .filter((p) => p.sectorLabel === comp.sectorLabel)
      .reduce((s, p) => s + p.marketValue, 0) + amount;
  const projectedSectorPct = totalNav > 0 ? (sectorValue / totalNav) * 100 : 100;

  if (projectedSectorPct > portfolio.maxSectorPct) {
    return {
      ok: false,
      error: `Blocked by Sector Exposure Guardrail: ${projectedSectorPct.toFixed(1)}% exceeds max ${portfolio.maxSectorPct}% sector limit.`,
    };
  }

  const price =
    comp.quantSummary.latestClose > 0
      ? comp.quantSummary.latestClose
      : FALLBACK_LATEST_CLOSE;
  const addedShares = Number((amount / price).toFixed(2));
  const existingPos = portfolio.positions.find((p) => p.companyCode === comp.code);

  const positions = existingPos
    ? portfolio.positions.map((p) =>
        p.companyCode === comp.code
          ? {
              ...p,
              shares: Number((p.shares + addedShares).toFixed(2)),
              allocatedCapital: Number((p.allocatedCapital + amount).toFixed(2)),
              avgEntryPrice: Number(
                ((p.allocatedCapital + amount) / (p.shares + addedShares)).toFixed(2)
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
          allocatedCapital: amount,
          addedAt: new Date().toISOString(),
        },
      ];

  return {
    ok: true,
    positions,
    cashBalance: Number((portfolio.cashBalance - amount).toFixed(2)),
  };
}

export function closePaperPosition(
  portfolio: PaperPortfolioState,
  snapshots: PositionSnapshot[],
  companyCode: string
): PaperPortfolioState | null {
  const snap = snapshots.find((p) => p.companyCode === companyCode);
  if (!snap) return null;
  return {
    ...portfolio,
    cashBalance: Number((portfolio.cashBalance + snap.marketValue).toFixed(2)),
    positions: portfolio.positions.filter((p) => p.companyCode !== companyCode),
  };
}

export function toggleWatchlistCode(watchlist: string[], code: string): string[] {
  const exists = watchlist.includes(code);
  return exists ? watchlist.filter((w) => w !== code) : [...watchlist, code].slice(0, 30);
}
