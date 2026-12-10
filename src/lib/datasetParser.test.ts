import { describe, expect, it } from 'vitest';
import { parseUploadedDatasetFile } from './datasetParser.ts';
import { makeCompany } from './testFixtures.ts';

const CSV_BASIC = `company_code,date,open,high,low,close,volume,benchmark_close
Company X1,2025-01-01,100,101,99,100,5000,50
Company X1,2025-01-02,100,102,99,101,6000,50.5
Company X1,2025-01-03,101,103,100,102,7000,51
`;

const CSV_FINANCIALS = `company_code,period,revenue,operating_margin_pct,net_margin_pct,debt_to_equity,free_cash_flow,eps
Company X1,FY24,1000,15,10,0.4,120,12.5
Company X1,FY25,1200,17,11,0.35,150,14.0
`;

describe('parseUploadedDatasetFile — CSV', () => {
  it('parses price rows grouped by company code', () => {
    const { companies, summaryMessage } = parseUploadedDatasetFile(
      'prices.csv',
      CSV_BASIC,
      []
    );
    expect(companies).toHaveLength(1);
    const c = companies[0];
    expect(c.code).toBe('Company X1');
    expect(c.datasetSource).toBe('OFFICIAL_UPLOAD');
    expect(c.priceSeries).toHaveLength(3);
    expect(c.priceSeries[2].close).toBe(102);
    expect(c.priceSeries[2].benchmarkClose).toBe(51);
    expect(c.priceSeries[2].volume).toBe(7000);
    expect(c.quantSummary.latestClose).toBe(102);
    expect(summaryMessage).toContain('prices.csv');
  });

  it('parses financial metric rows', () => {
    const { companies } = parseUploadedDatasetFile(
      'financials.csv',
      CSV_FINANCIALS,
      []
    );
    expect(companies).toHaveLength(1);
    expect(companies[0].financials).toHaveLength(2);
    expect(companies[0].financials[1].revenue).toBe(1200);
    expect(companies[0].financials[1].eps).toBe(14);
    expect(companies[0].financials[1].sourceDoc).toBe('financials.csv');
  });

  it('groups multiple companies from one CSV', () => {
    const csv = `${CSV_BASIC}Company X2,2025-01-01,50,51,49,50,1000,25
Company X2,2025-01-02,50,52,49,51,1100,25.2
`;
    const { companies } = parseUploadedDatasetFile('multi.csv', csv, []);
    expect(companies).toHaveLength(2);
    expect(companies.map((c) => c.code).sort()).toEqual(['Company X1', 'Company X2']);
  });

  it('handles quoted CSV cells containing commas', () => {
    const csv = `company_code,date,close,description
Company X1,2025-01-01,100,"Note, with comma"
`;
    const { companies } = parseUploadedDatasetFile('quoted.csv', csv, []);
    expect(companies[0].priceSeries[0].close).toBe(100);
  });

  it('sorts price rows by date regardless of input order', () => {
    const csv = `company_code,date,close
Company X1,2025-01-03,102
Company X1,2025-01-01,100
Company X1,2025-01-02,101
`;
    const { companies } = parseUploadedDatasetFile('unsorted.csv', csv, []);
    expect(companies[0].priceSeries.map((p) => p.close)).toEqual([100, 101, 102]);
  });

  it('throws on an empty CSV', () => {
    expect(() => parseUploadedDatasetFile('empty.csv', '', [])).toThrow(/empty|header/i);
    expect(() => parseUploadedDatasetFile('empty.csv', 'only_header', [])).toThrow();
  });

  it('throws when CSV has rows but no recognizable data', () => {
    const csv = `foo,bar
baz,qux
`;
    expect(() => parseUploadedDatasetFile('junk.csv', csv, [])).toThrow(/No recognizable/);
  });

  it('skips price rows with missing or non-positive close', () => {
    const csv = `company_code,date,close
Company X1,2025-01-01,0
Company X1,2025-01-02,
Company X1,2025-01-03,abc
Company X1,2025-01-04,100
Company X1,,50
`;
    const { companies } = parseUploadedDatasetFile('bad.csv', csv, []);
    // no financial rows either -> the only valid price row keeps the company
    expect(companies[0].priceSeries).toHaveLength(1);
    expect(companies[0].priceSeries[0].close).toBe(100);
  });
});

describe('parseUploadedDatasetFile — JSON', () => {
  it('parses a JSON array of company records', () => {
    const payload = JSON.stringify([
      {
        code: 'Company J1',
        sectorLabel: 'Tech',
        priceSeries: [
          { date: '2025-01-01', close: 10, volume: 100, benchmarkClose: 5 },
          { date: '2025-01-02', close: 11, volume: 200, benchmarkClose: 5.1 },
        ],
        financials: [],
        documents: [],
      },
    ]);
    const { companies } = parseUploadedDatasetFile('data.json', payload, []);
    expect(companies).toHaveLength(1);
    expect(companies[0].code).toBe('Company J1');
    expect(companies[0].datasetSource).toBe('OFFICIAL_UPLOAD');
    expect(companies[0].priceSeries).toHaveLength(2);
  });

  it('accepts a {companies: [...]} wrapper object', () => {
    const payload = JSON.stringify({
      companies: [{ code: 'Company J2', priceSeries: [], financials: [], documents: [] }],
    });
    const { companies } = parseUploadedDatasetFile('wrapped.json', payload, []);
    expect(companies[0].code).toBe('Company J2');
  });

  it('throws on malformed JSON', () => {
    expect(() => parseUploadedDatasetFile('bad.json', '{not json', [])).toThrow();
  });

  it('throws when JSON contains no valid company objects', () => {
    expect(() =>
      parseUploadedDatasetFile('empty.json', JSON.stringify([{ foo: 'bar' }, null]), [])
    ).toThrow(/valid company objects/);
  });
});

describe('parseUploadedDatasetFile — text documents', () => {
  it('attaches a text document to the company whose code appears in content', () => {
    const existing = [makeCompany({ code: 'Company A17' }), makeCompany({ code: 'Company B22' })];
    const { companies, summaryMessage } = parseUploadedDatasetFile(
      'notes.txt',
      'Update for Company B22: routine maintenance completed.',
      existing
    );
    const target = companies.find((c) => c.code === 'Company B22')!;
    expect(target.documents[0].isUntrustedFeed).toBe(true);
    expect(target.documents[0].sourceDoc).toBe('notes.txt');
    expect(companies.find((c) => c.code === 'Company A17')!.documents).toHaveLength(1);
    expect(summaryMessage).toContain('Company B22');
  });

  it('falls back to targetCompanyCode when content has no code match', () => {
    const existing = [makeCompany({ code: 'Company A17' }), makeCompany({ code: 'Company B22' })];
    const { companies } = parseUploadedDatasetFile(
      'memo.md',
      'General market color without any company code.',
      existing,
      'Company B22'
    );
    expect(companies.find((c) => c.code === 'Company B22')!.documents).toHaveLength(2);
  });

  it('truncates long document content to 2500 chars', () => {
    const existing = [makeCompany({ code: 'Company A17' })];
    const { companies } = parseUploadedDatasetFile(
      'big.txt',
      'x'.repeat(5000),
      existing
    );
    expect(companies[0].documents[0].content).toHaveLength(2500);
  });

  it('throws on empty document and when no companies exist', () => {
    expect(() => parseUploadedDatasetFile('empty.txt', '   ', [makeCompany()])).toThrow(/empty/i);
    expect(() => parseUploadedDatasetFile('doc.txt', 'content', [])).toThrow(/dataset first/i);
  });
});
