import { computeQuantMetrics } from './quantEngine.ts';
import type {
  CompanyDatasetRecord,
  DocumentPassage,
  FinancialMetricRow,
  PricePoint,
} from '../types/sentrix.ts';

function parseCsvRows(text: string): Array<Record<string, string>> {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length < 2) return [];

  const splitLine = (line: string): string[] => {
    const cells: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        cells.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    cells.push(current.trim());
    return cells;
  };

  const headers = splitLine(lines[0]).map((h) => h.toLowerCase().replace(/\s+/g, '_'));
  const rows: Array<Record<string, string>> = [];

  for (let i = 1; i < lines.length; i++) {
    const values = splitLine(lines[i]);
    const row: Record<string, string> = {};
    headers.forEach((header, idx) => {
      row[header] = values[idx] ?? '';
    });
    rows.push(row);
  }
  return rows;
}

function parseFiniteNum(raw: string | undefined, fallback = 0): number {
  if (!raw || raw.trim() === '') return fallback;
  const parsed = Number(raw.replace(/,/g, '').trim());
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function parseUploadedDatasetFile(
  fileName: string,
  content: string,
  existingCompanies: CompanyDatasetRecord[],
  targetCompanyCode?: string
): { companies: CompanyDatasetRecord[]; summaryMessage: string } {
  const lower = fileName.toLowerCase();

  if (lower.endsWith('.json')) {
    const raw = JSON.parse(content);
    const list = Array.isArray(raw) ? raw : Array.isArray(raw.companies) ? raw.companies : [raw];
    const parsed: CompanyDatasetRecord[] = [];

    for (const item of list) {
      if (!item || typeof item.code !== 'string' || !item.code.trim()) continue;
      const priceSeries: PricePoint[] = Array.isArray(item.priceSeries) ? item.priceSeries : [];
      const financials: FinancialMetricRow[] = Array.isArray(item.financials) ? item.financials : [];
      const documents: DocumentPassage[] = Array.isArray(item.documents) ? item.documents : [];
      parsed.push({
        code: item.code.trim(),
        sectorLabel: item.sectorLabel || 'Sector Unspecified',
        datasetSource: 'OFFICIAL_UPLOAD',
        currency: item.currency || 'INR',
        description: item.description || `Uploaded dataset record from ${fileName}`,
        priceSeries,
        financials,
        documents,
        quantSummary: computeQuantMetrics(priceSeries),
      });
    }

    if (parsed.length === 0) {
      throw new Error('JSON file did not contain valid company objects with a "code" field.');
    }
    return {
      companies: parsed,
      summaryMessage: `Loaded ${parsed.length} anonymised companies from ${fileName} (Official Upload).`,
    };
  }

  if (lower.endsWith('.csv')) {
    const rows = parseCsvRows(content);
    if (rows.length === 0) {
      throw new Error('CSV file appears empty or lacks a header row.');
    }

    const grouped = new Map<string, { sector: string; prices: PricePoint[]; financials: FinancialMetricRow[] }>();

    rows.forEach((row, index) => {
      const code =
        (row.company_code || row.code || row.company || row.anonymised_id || row.symbol || 'Company_01').trim();
      if (!grouped.has(code)) {
        grouped.set(code, {
          sector: row.sector || row.sector_label || 'Uploaded Sector',
          prices: [],
          financials: [],
        });
      }
      const bucket = grouped.get(code)!;

      const closeVal = parseFiniteNum(row.close || row.price || row.adj_close, NaN);
      if (row.date && Number.isFinite(closeVal) && closeVal > 0) {
        const benchVal = parseFiniteNum(row.benchmark_close || row.benchmark || row.index_close, 0);
        bucket.prices.push({
          date: row.date.trim(),
          open: parseFiniteNum(row.open, closeVal),
          high: parseFiniteNum(row.high, closeVal),
          low: parseFiniteNum(row.low, closeVal),
          close: closeVal,
          volume: Math.max(0, parseFiniteNum(row.volume, 0)),
          benchmarkClose: benchVal > 0 ? benchVal : 0,
        });
      }

      if (row.period && row.revenue !== undefined && row.revenue !== '') {
        bucket.financials.push({
          period: row.period.trim(),
          revenue: parseFiniteNum(row.revenue, 0),
          operatingMarginPct: parseFiniteNum(row.operating_margin_pct || row.operating_margin, 0),
          netMarginPct: parseFiniteNum(row.net_margin_pct || row.net_margin, 0),
          debtToEquity: parseFiniteNum(row.debt_to_equity, 0),
          freeCashFlow: parseFiniteNum(row.free_cash_flow || row.fcf, 0),
          eps: parseFiniteNum(row.eps, 0),
          sourceDoc: fileName,
          reference: `Row ${index + 2}`,
        });
      }
    });

    const parsed: CompanyDatasetRecord[] = [];
    for (const [code, bucket] of grouped.entries()) {
      bucket.prices.sort((a, b) => a.date.localeCompare(b.date));
      if (bucket.prices.length === 0 && bucket.financials.length === 0) continue;
      parsed.push({
        code,
        sectorLabel: bucket.sector,
        datasetSource: 'OFFICIAL_UPLOAD',
        currency: 'INR',
        description: `Official dataset record parsed from ${fileName} (${bucket.prices.length} price rows, ${bucket.financials.length} financial rows).`,
        priceSeries: bucket.prices,
        financials: bucket.financials,
        documents: [
          {
            id: `doc_${code}_${Date.now()}`,
            sourceDoc: fileName,
            reference: `CSV Dataset (${bucket.prices.length} observations)`,
            category: 'FILING',
            timestamp: new Date().toISOString(),
            reportedSentiment: 'NEUTRAL',
            content: `Quantitative historical series loaded from ${fileName} spanning ${bucket.prices[0]?.date ?? 'N/A'} to ${bucket.prices[bucket.prices.length - 1]?.date ?? 'N/A'}.`,
          },
        ],
        quantSummary: computeQuantMetrics(bucket.prices),
      });
    }

    if (parsed.length === 0) {
      throw new Error('No recognizable price or financial rows found in CSV.');
    }

    return {
      companies: parsed,
      summaryMessage: `Parsed ${parsed.length} anonymised companies and ${rows.length} rows from ${fileName}.`,
    };
  }

  // Fallback for .txt / .md supporting documents: attach to matching company, selected target, or first company
  const cleanText = content.trim();
  if (!cleanText) {
    throw new Error('Uploaded document is empty.');
  }

  const targetCompany =
    existingCompanies.find((c) => cleanText.includes(c.code)) ||
    (targetCompanyCode ? existingCompanies.find((c) => c.code === targetCompanyCode) : undefined) ||
    existingCompanies[0];

  if (!targetCompany) {
    throw new Error('Upload a CSV/JSON dataset first before attaching text documents.');
  }

  const newDoc: DocumentPassage = {
    id: `doc_upload_${Date.now()}`,
    sourceDoc: fileName,
    reference: `Uploaded Document (${cleanText.length} chars)`,
    category: 'FEED',
    timestamp: new Date().toISOString(),
    reportedSentiment: 'MIXED',
    isUntrustedFeed: true,
    content: cleanText.slice(0, 2500),
  };

  const updatedCompanies = existingCompanies.map((c) =>
    c.code === targetCompany.code
      ? {
          ...c,
          datasetSource: 'OFFICIAL_UPLOAD' as const,
          documents: [newDoc, ...c.documents],
        }
      : c
  );

  return {
    companies: updatedCompanies,
    summaryMessage: `Attached document "${fileName}" to ${targetCompany.code} for Trust Screening & Agent Research.`,
  };
}
