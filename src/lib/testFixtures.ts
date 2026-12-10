import type {
  CompanyDatasetRecord,
  PaperPortfolioState,
  PricePoint,
} from '../types/sentrix.ts';
import { computeQuantMetrics } from './quantEngine.ts';

export function makePricePoint(
  date: string,
  close: number,
  overrides: Partial<PricePoint> = {}
): PricePoint {
  return {
    date,
    open: close,
    high: close,
    low: close,
    close,
    volume: 1000,
    benchmarkClose: close,
    ...overrides,
  };
}

export function makeLinearSeries(
  startDate: string,
  count: number,
  startClose: number,
  dailyStep: number,
  overrides?: (i: number) => Partial<PricePoint>
): PricePoint[] {
  const points: PricePoint[] = [];
  const base = new Date(`${startDate}T00:00:00Z`);
  for (let i = 0; i < count; i++) {
    const d = new Date(base.getTime() + i * 86400000);
    const close = startClose + dailyStep * i;
    points.push(
      makePricePoint(d.toISOString().slice(0, 10), close, overrides?.(i))
    );
  }
  return points;
}

export function makeCompany(
  overrides: Partial<CompanyDatasetRecord> = {}
): CompanyDatasetRecord {
  const priceSeries = overrides.priceSeries ?? makeLinearSeries('2025-01-01', 40, 100, 0.5);
  return {
    code: 'Company T01',
    sectorLabel: 'Test Sector',
    datasetSource: 'DEMO_DATA',
    currency: 'INR',
    description: 'Test company record',
    priceSeries,
    financials: [
      {
        period: 'FY25',
        revenue: 1000,
        operatingMarginPct: 15,
        netMarginPct: 10,
        debtToEquity: 0.4,
        freeCashFlow: 120,
        eps: 12.5,
        sourceDoc: 'Test Filing.pdf',
        reference: 'Page 4',
      },
    ],
    documents: [
      {
        id: 'doc_1',
        sourceDoc: 'Test Filing.pdf',
        reference: 'Page 4',
        category: 'FILING',
        timestamp: '2025-01-01T00:00:00Z',
        reportedSentiment: 'NEUTRAL',
        content: 'Revenue grew steadily during the fiscal year.',
      },
    ],
    quantSummary: computeQuantMetrics(priceSeries),
    ...overrides,
  };
}

export function makePortfolio(
  overrides: Partial<PaperPortfolioState> = {}
): PaperPortfolioState {
  return {
    ownerId: 'test-user',
    initialCapital: 1000000,
    cashBalance: 1000000,
    maxPositionPct: 25,
    maxSectorPct: 45,
    maxDrawdownPct: 12,
    watchlist: [],
    positions: [],
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
}
