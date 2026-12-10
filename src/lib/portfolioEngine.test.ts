import { describe, expect, it } from 'vitest';
import {
  closePaperPosition,
  computePortfolioTotals,
  computePositionSnapshots,
  computeSectorExposure,
  computeStressImpact,
  evaluateAllocation,
  simulatePortfolioPerformance,
  toggleWatchlistCode,
} from './portfolioEngine.ts';
import { makeCompany, makeLinearSeries, makePortfolio } from './testFixtures.ts';
import type { PaperPosition } from '../types/sentrix.ts';

function makePosition(overrides: Partial<PaperPosition> = {}): PaperPosition {
  return {
    companyCode: 'Company A',
    sectorLabel: 'Sector A',
    shares: 100,
    avgEntryPrice: 100,
    allocatedCapital: 10000,
    addedAt: '2025-01-01T00:00:00Z',
    ...overrides,
  };
}

describe('computePositionSnapshots', () => {
  it('values positions at latest close and computes P&L', () => {
    const company = makeCompany({
      code: 'Company A',
      quantSummary: { ...makeCompany().quantSummary, latestClose: 120 },
    });
    const snaps = computePositionSnapshots([makePosition()], [company]);
    expect(snaps[0].currentPrice).toBe(120);
    expect(snaps[0].marketValue).toBeCloseTo(12000);
    expect(snaps[0].pnl).toBeCloseTo(2000);
    expect(snaps[0].pnlPct).toBeCloseTo(20);
  });

  it('falls back to entry price when company is missing from dataset', () => {
    const snaps = computePositionSnapshots([makePosition()], []);
    expect(snaps[0].currentPrice).toBe(100);
    expect(snaps[0].marketValue).toBe(10000);
    expect(snaps[0].vol).toBe(20);
  });
});

describe('computePortfolioTotals', () => {
  it('computes NAV and total return', () => {
    const company = makeCompany({ code: 'Company A' });
    const snaps = computePositionSnapshots([makePosition()], [company]);
    const totals = computePortfolioTotals(snaps, 990000, 1000000);
    expect(totals.holdingsTotal).toBeCloseTo(snaps[0].marketValue);
    expect(totals.totalNav).toBeCloseTo(990000 + snaps[0].marketValue);
    expect(totals.totalReturnPct).toBeCloseTo(
      ((990000 + snaps[0].marketValue - 1000000) / 1000000) * 100
    );
  });

  it('returns 0% return when initial capital is 0', () => {
    const totals = computePortfolioTotals([], 500, 0);
    expect(totals.totalReturnPct).toBe(0);
    expect(totals.totalNav).toBe(500);
  });
});

describe('computeSectorExposure', () => {
  it('aggregates market value by sector as % of NAV', () => {
    const companyA = makeCompany({ code: 'Company A', sectorLabel: 'Tech' });
    const companyB = makeCompany({ code: 'Company B', sectorLabel: 'Tech' });
    const positions = [
      makePosition({ companyCode: 'Company A', sectorLabel: 'Tech' }),
      makePosition({ companyCode: 'Company B', sectorLabel: 'Tech' }),
    ];
    const snaps = computePositionSnapshots(positions, [companyA, companyB]);
    const nav = snaps.reduce((s, p) => s + p.marketValue, 0);
    const rows = computeSectorExposure(snaps, nav);
    expect(rows).toHaveLength(1);
    expect(rows[0].sector).toBe('Tech');
    expect(rows[0].pct).toBeCloseTo(100, 1);
  });
});

describe('computeStressImpact', () => {
  const company = makeCompany({ code: 'Company A' });
  const snaps = computePositionSnapshots([makePosition()], [company]);
  const holdings = snaps[0].marketValue;

  it('NONE returns zero impact', () => {
    expect(computeStressImpact('NONE', snaps, holdings, [company]).deltaVal).toBe(0);
  });

  it('DRAWDOWN_10 applies a flat -10% to holdings', () => {
    const r = computeStressImpact('DRAWDOWN_10', snaps, holdings, [company]);
    expect(r.deltaVal).toBeCloseTo(-holdings * 0.1);
  });

  it('RATE_50BPS penalizes high-leverage names more', () => {
    const lowDe = makeCompany({
      code: 'LowDE',
      financials: [{ ...makeCompany().financials[0], debtToEquity: 0.3 }],
    });
    const highDe = makeCompany({
      code: 'HighDE',
      financials: [{ ...makeCompany().financials[0], debtToEquity: 1.2 }],
    });
    const lowSnaps = computePositionSnapshots(
      [makePosition({ companyCode: 'LowDE' })],
      [lowDe]
    );
    const highSnaps = computePositionSnapshots(
      [makePosition({ companyCode: 'HighDE' })],
      [highDe]
    );
    const lowImpact = computeStressImpact('RATE_50BPS', lowSnaps, 10000, [lowDe]).deltaVal;
    const highImpact = computeStressImpact('RATE_50BPS', highSnaps, 10000, [highDe]).deltaVal;
    const mv = lowSnaps[0].marketValue;
    expect(highImpact).toBeLessThan(lowImpact);
    expect(lowImpact).toBeCloseTo(mv * -0.025);
    expect(highImpact).toBeCloseTo(mv * -0.065);
  });

  it('VOL_2X caps per-position shock at 25%', () => {
    const highVolCompany = makeCompany({
      code: 'Company A',
      quantSummary: { ...makeCompany().quantSummary, annualizedVolatilityPct: 80 },
    });
    const hvSnaps = computePositionSnapshots([makePosition()], [highVolCompany]);
    const r = computeStressImpact('VOL_2X', hvSnaps, 10000, [highVolCompany]);
    // vol=80 -> min(0.25, 0.8*0.35=0.28) = 0.25 cap
    expect(r.deltaVal).toBeCloseTo(-hvSnaps[0].marketValue * 0.25);
  });
});

describe('simulatePortfolioPerformance', () => {
  it('rebases portfolio and benchmark to 100 and tracks drawdown', () => {
    const series = makeLinearSeries('2025-01-01', 10, 100, 0, (i) => ({
      close: i < 5 ? 100 + i : 105 - (i - 4), // rises to 104 then falls to 100
      benchmarkClose: 50,
    }));
    // fix closes explicitly for clarity
    series.forEach((p, i) => {
      p.close = [100, 101, 102, 103, 104, 103, 102, 101, 100, 99][i];
    });
    const company = makeCompany({ code: 'Company A', priceSeries: series });
    const portfolio = makePortfolio({
      cashBalance: 500000,
      positions: [
        makePosition({ companyCode: 'Company A', allocatedCapital: 500000, shares: 5000 }),
      ],
    });
    const result = simulatePortfolioPerformance([company], portfolio);
    expect(result.perfSeries.length).toBe(10);
    expect(result.hasBenchmarkSeries).toBe(true);
    expect(result.perfSeries[0].portfolioIndex).toBe(100);
    // portfolio should end below peak -> negative drawdown recorded
    expect(result.maxSimulatedDd).toBeGreaterThan(0);
    expect(result.perfSeries.at(-1)!.benchmarkIndex).toBe(100);
  });

  it('returns empty series when companies have no price data', () => {
    const company = makeCompany({ code: 'Company A', priceSeries: [] });
    const result = simulatePortfolioPerformance([company], makePortfolio());
    expect(result.perfSeries).toEqual([]);
    expect(result.maxSimulatedDd).toBe(0);
  });
});

describe('evaluateAllocation — guardrails', () => {
  const company = makeCompany({ code: 'Company A', sectorLabel: 'Tech' });

  it('rejects non-positive and non-finite amounts', () => {
    const portfolio = makePortfolio();
    const snaps = computePositionSnapshots([], [company]);
    const totals = computePortfolioTotals(snaps, portfolio.cashBalance, portfolio.initialCapital);
    for (const bad of [0, -100, NaN, Infinity]) {
      const r = evaluateAllocation({
        portfolio,
        snapshots: snaps,
        totalNav: totals.totalNav,
        company,
        amount: bad,
      });
      expect(r.ok).toBe(false);
    }
  });

  it('rejects allocations exceeding cash balance', () => {
    const portfolio = makePortfolio({ cashBalance: 50000 });
    const snaps = computePositionSnapshots([], [company]);
    const totals = computePortfolioTotals(snaps, portfolio.cashBalance, portfolio.initialCapital);
    const r = evaluateAllocation({
      portfolio,
      snapshots: snaps,
      totalNav: totals.totalNav,
      company,
      amount: 60000,
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/Insufficient simulated cash/);
  });

  it('blocks allocations breaching the single-position limit', () => {
    // NAV ~1,000,000; maxPositionPct 25 -> single alloc must stay under ~250k
    const portfolio = makePortfolio({ maxPositionPct: 25 });
    const snaps = computePositionSnapshots([], [company]);
    const totals = computePortfolioTotals(snaps, portfolio.cashBalance, portfolio.initialCapital);
    const r = evaluateAllocation({
      portfolio,
      snapshots: snaps,
      totalNav: totals.totalNav,
      company,
      amount: 300000,
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/Position Limit Guardrail/);
  });

  it('blocks allocations breaching the sector limit', () => {
    const other = makeCompany({ code: 'Company B', sectorLabel: 'Tech' });
    // existing Tech position: 5000 shares @ ~119.5 => ~597k market value.
    // With only 400k cash, NAV ~997k -> Tech sector already ~60% > 45% cap.
    const positions = [
      makePosition({
        companyCode: 'Company B',
        sectorLabel: 'Tech',
        shares: 5000,
        avgEntryPrice: 100,
        allocatedCapital: 500000,
      }),
    ];
    const portfolio = makePortfolio({
      cashBalance: 400000,
      maxSectorPct: 45,
      positions,
    });
    const snaps = computePositionSnapshots(positions, [company, other]);
    const totals = computePortfolioTotals(snaps, portfolio.cashBalance, portfolio.initialCapital);
    const r = evaluateAllocation({
      portfolio,
      snapshots: snaps,
      totalNav: totals.totalNav,
      company, // also Tech
      amount: 10000,
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/Sector Exposure Guardrail/);
  });

  it('creates a new position with correct share count and reduces cash', () => {
    const portfolio = makePortfolio({ cashBalance: 800000 });
    const close = company.quantSummary.latestClose;
    const snaps = computePositionSnapshots([], [company]);
    const totals = computePortfolioTotals(snaps, portfolio.cashBalance, portfolio.initialCapital);
    const amount = 100000; // 10% of NAV, under 25% cap
    const r = evaluateAllocation({
      portfolio,
      snapshots: snaps,
      totalNav: totals.totalNav,
      company,
      amount,
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.cashBalance).toBeCloseTo(700000);
    expect(r.positions).toHaveLength(1);
    const pos = r.positions[0];
    expect(pos.companyCode).toBe('Company A');
    expect(pos.avgEntryPrice).toBeCloseTo(close, 2);
    expect(pos.shares).toBeCloseTo(Number((amount / close).toFixed(2)), 2);
    expect(pos.allocatedCapital).toBeCloseTo(amount);
  });

  it('adds to an existing position with weighted-average entry price', () => {
    const existing: PaperPosition = {
      companyCode: 'Company A',
      sectorLabel: 'Tech',
      shares: 1000,
      avgEntryPrice: 100,
      allocatedCapital: 100000,
      addedAt: '2025-01-01T00:00:00Z',
    };
    const portfolio = makePortfolio({
      cashBalance: 800000,
      maxPositionPct: 40,
      positions: [existing],
    });
    // company latestClose drives new shares price; craft quantSummary
    const priced = makeCompany({
      code: 'Company A',
      sectorLabel: 'Tech',
      quantSummary: { ...makeCompany().quantSummary, latestClose: 200 },
    });
    const snaps = computePositionSnapshots(portfolio.positions, [priced]);
    const totals = computePortfolioTotals(snaps, portfolio.cashBalance, portfolio.initialCapital);
    const amount = 100000; // buys 500 shares @200 -> total 1500 shares, capital 200k -> avg 133.33
    const r = evaluateAllocation({
      portfolio,
      snapshots: snaps,
      totalNav: totals.totalNav,
      company: priced,
      amount,
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.positions).toHaveLength(1);
    expect(r.positions[0].shares).toBeCloseTo(1500, 2);
    expect(r.positions[0].allocatedCapital).toBeCloseTo(200000);
    expect(r.positions[0].avgEntryPrice).toBeCloseTo(133.33, 1);
  });
});

describe('closePaperPosition', () => {
  it('returns cash at market value and removes the position', () => {
    const company = makeCompany({ code: 'Company A' });
    const positions = [makePosition({ companyCode: 'Company A' })];
    const portfolio = makePortfolio({ cashBalance: 500000, positions });
    const snaps = computePositionSnapshots(positions, [company]);
    const mv = snaps[0].marketValue;
    const updated = closePaperPosition(portfolio, snaps, 'Company A');
    expect(updated).not.toBeNull();
    expect(updated!.positions).toHaveLength(0);
    expect(updated!.cashBalance).toBeCloseTo(500000 + mv);
  });

  it('returns null for an unknown position', () => {
    const portfolio = makePortfolio();
    expect(closePaperPosition(portfolio, [], 'Nope')).toBeNull();
  });
});

describe('toggleWatchlistCode', () => {
  it('adds and removes codes, capping at 30 entries', () => {
    expect(toggleWatchlistCode(['A'], 'B')).toEqual(['A', 'B']);
    expect(toggleWatchlistCode(['A', 'B'], 'A')).toEqual(['B']);
    const full = Array.from({ length: 30 }, (_, i) => `C${i}`);
    expect(toggleWatchlistCode(full, 'NEW')).toHaveLength(30);
    expect(toggleWatchlistCode(full, 'NEW')).not.toContain('NEW');
  });
});
