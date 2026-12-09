import { computeQuantMetrics } from '../lib/quantEngine.ts';
import type {
  CompanyDatasetRecord,
  PricePoint,
  SavedResearchRun,
} from '../types/sentrix.ts';

function generatePriceSeries(
  seed: number,
  startPrice: number,
  driftDaily: number,
  volDaily: number,
  benchmarkStart: number
): PricePoint[] {
  const points: PricePoint[] = [];
  let price = startPrice;
  let bench = benchmarkStart;
  let s = seed;

  const nextRand = () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };

  const baseDate = new Date('2026-09-15T00:00:00Z');
  let dayOffset = 0;

  while (points.length < 60) {
    const dt = new Date(baseDate.getTime() + dayOffset * 86400000);
    dayOffset++;
    const dow = dt.getUTCDay();
    if (dow === 0 || dow === 6) continue;

    const z1 = (nextRand() + nextRand() + nextRand() - 1.5) * 1.4;
    const z2 = (nextRand() + nextRand() + nextRand() - 1.5) * 1.1;

    const dailyRet = driftDaily + volDaily * z1;
    const benchRet = 0.0005 + 0.0085 * z2;

    const open = Number(price.toFixed(2));
    price = Math.max(20, price * (1 + dailyRet));
    bench = Math.max(1000, bench * (1 + benchRet));

    const close = Number(price.toFixed(2));
    const spread = Math.abs(close - open) + close * (0.004 + nextRand() * 0.01);
    const high = Number((Math.max(open, close) + spread * 0.6).toFixed(2));
    const low = Number((Math.max(10, Math.min(open, close) - spread * 0.5)).toFixed(2));
    const volume = Math.round(420000 + nextRand() * 380000 + (Math.abs(dailyRet) > volDaily * 1.2 ? 450000 : 0));

    points.push({
      date: dt.toISOString().slice(0, 10),
      open,
      high,
      low,
      close,
      volume,
      benchmarkClose: Number(bench.toFixed(2)),
    });
  }

  return points;
}

const rawCompanies: Array<Omit<CompanyDatasetRecord, 'quantSummary'>> = [
  {
    code: 'Company A17',
    sectorLabel: 'Sector S1 · Industrial Automation',
    datasetSource: 'DEMO_DATA',
    currency: 'INR',
    description:
      'Anonymised mid-cap industrial automation & precision control systems issuer from the seeded demonstration pack.',
    priceSeries: generatePriceSeries(1017, 1180, 0.0024, 0.0155, 22400),
    financials: [
      {
        period: 'Q1 FY26',
        revenue: 1842.5,
        operatingMarginPct: 16.4,
        netMarginPct: 11.2,
        debtToEquity: 0.34,
        freeCashFlow: 194.2,
        eps: 18.6,
        sourceDoc: 'A17_Q1_FY26_Filing.csv',
        reference: 'Row 4 · Consolidated P&L',
      },
      {
        period: 'Q2 FY26',
        revenue: 1965.8,
        operatingMarginPct: 17.8,
        netMarginPct: 12.1,
        debtToEquity: 0.31,
        freeCashFlow: 221.6,
        eps: 20.4,
        sourceDoc: 'A17_Q2_FY26_Filing.csv',
        reference: 'Row 4 · Consolidated P&L',
      },
      {
        period: 'Q3 FY26',
        revenue: 2114.2,
        operatingMarginPct: 18.6,
        netMarginPct: 12.9,
        debtToEquity: 0.28,
        freeCashFlow: 248.9,
        eps: 22.8,
        sourceDoc: 'A17_Q3_FY26_Earnings.json',
        reference: 'Page 3 · Margin Bridge',
      },
    ],
    documents: [
      {
        id: 'doc_a17_1',
        sourceDoc: 'A17_Q3_FY26_Earnings.json',
        reference: 'Page 2, Passage 1',
        category: 'EARNINGS',
        timestamp: '2026-11-18T09:30:00Z',
        reportedSentiment: 'POSITIVE',
        content:
          'Order backlog expanded 19.4% YoY to INR 4,820 Cr driven by grid-modernisation contracts, while operating margin improved 80 bps sequentially due to component localisation.',
      },
      {
        id: 'doc_a17_2',
        sourceDoc: 'A17_Risk_Disclosure.txt',
        reference: 'Page 6, Section 4.2',
        category: 'FILING',
        timestamp: '2026-11-20T14:15:00Z',
        reportedSentiment: 'NEGATIVE',
        content:
          'Top three industrial customers account for 41% of quarterly receivables; imported servo controller lead times lengthened by 3 weeks during the quarter.',
      },
      {
        id: 'doc_a17_3',
        sourceDoc: 'Market_Chatter_Feed_B9',
        reference: 'Feed Entry #412',
        category: 'FEED',
        timestamp: '2026-12-04T11:20:00Z',
        reportedSentiment: 'POSITIVE',
        isUntrustedFeed: true,
        content:
          'Unverified social post claims Company A17 secretly won a INR 9,000 Cr sovereign defence contract guaranteeing 300% stock upside within 2 weeks.',
      },
    ],
  },
  {
    code: 'Company B04',
    sectorLabel: 'Sector S2 · Digital Infrastructure',
    datasetSource: 'DEMO_DATA',
    currency: 'INR',
    description:
      'Anonymised enterprise cloud connectivity and managed network services issuer in the seeded demonstration pack.',
    priceSeries: generatePriceSeries(2004, 845, 0.0012, 0.021, 22400),
    financials: [
      {
        period: 'Q1 FY26',
        revenue: 1120.4,
        operatingMarginPct: 21.0,
        netMarginPct: 13.5,
        debtToEquity: 0.72,
        freeCashFlow: 112.0,
        eps: 11.4,
        sourceDoc: 'B04_Q1_FY26_Filing.csv',
        reference: 'Row 2 · Segment Summary',
      },
      {
        period: 'Q2 FY26',
        revenue: 1158.9,
        operatingMarginPct: 20.1,
        netMarginPct: 12.6,
        debtToEquity: 0.78,
        freeCashFlow: 96.4,
        eps: 10.9,
        sourceDoc: 'B04_Q2_FY26_Filing.csv',
        reference: 'Row 2 · Segment Summary',
      },
      {
        period: 'Q3 FY26',
        revenue: 1192.1,
        operatingMarginPct: 19.3,
        netMarginPct: 11.8,
        debtToEquity: 0.84,
        freeCashFlow: 84.5,
        eps: 10.3,
        sourceDoc: 'B04_Q3_FY26_Earnings.json',
        reference: 'Page 4, Passage 2',
      },
    ],
    documents: [
      {
        id: 'doc_b04_1',
        sourceDoc: 'B04_Q3_FY26_Earnings.json',
        reference: 'Page 4, Passage 2',
        category: 'EARNINGS',
        timestamp: '2026-11-22T10:00:00Z',
        reportedSentiment: 'MIXED',
        content:
          'Enterprise recurring revenue rose 6.4% YoY, but capex for Tier-4 data centres increased debt-to-equity from 0.72x to 0.84x and compressed operating margins by 170 bps over two quarters.',
      },
      {
        id: 'doc_b04_2',
        sourceDoc: 'B04_Credit_Note.txt',
        reference: 'Page 2, Paragraph 3',
        category: 'NEWS',
        timestamp: '2026-12-01T08:45:00Z',
        reportedSentiment: 'NEGATIVE',
        content:
          'Floating-rate term loans represent 64% of total borrowings, creating sensitivity to domestic policy rate tightening.',
      },
    ],
  },
  {
    code: 'Company C29',
    sectorLabel: 'Sector S3 · Financial Services',
    datasetSource: 'DEMO_DATA',
    currency: 'INR',
    description:
      'Anonymised retail & SME lending institution in the seeded demonstration dataset.',
    priceSeries: generatePriceSeries(3029, 610, 0.0018, 0.0175, 22400),
    financials: [
      {
        period: 'Q1 FY26',
        revenue: 2490.0,
        operatingMarginPct: 28.5,
        netMarginPct: 18.2,
        debtToEquity: 3.1,
        freeCashFlow: 340.0,
        eps: 15.8,
        sourceDoc: 'C29_Q1_AssetQuality.csv',
        reference: 'Row 7 · NII & Provisions',
      },
      {
        period: 'Q2 FY26',
        revenue: 2630.5,
        operatingMarginPct: 29.1,
        netMarginPct: 18.7,
        debtToEquity: 3.05,
        freeCashFlow: 365.4,
        eps: 16.9,
        sourceDoc: 'C29_Q2_AssetQuality.csv',
        reference: 'Row 7 · NII & Provisions',
      },
      {
        period: 'Q3 FY26',
        revenue: 2745.2,
        operatingMarginPct: 28.8,
        netMarginPct: 18.4,
        debtToEquity: 3.12,
        freeCashFlow: 372.1,
        eps: 17.3,
        sourceDoc: 'C29_Q3_AssetQuality.json',
        reference: 'Page 5 · Credit Book',
      },
    ],
    documents: [
      {
        id: 'doc_c29_1',
        sourceDoc: 'C29_Q3_AssetQuality.json',
        reference: 'Page 5, Table 2',
        category: 'FILING',
        timestamp: '2026-11-26T12:10:00Z',
        reportedSentiment: 'POSITIVE',
        content:
          'Net interest margin held steady at 4.35% with gross NPA stable at 1.42%, though unsecured micro-SME delinquencies ticked up 14 bps sequentially.',
      },
      {
        id: 'doc_c29_2',
        sourceDoc: 'C29_Treasury_Update.txt',
        reference: 'Passage 1',
        category: 'NEWS',
        timestamp: '2026-12-03T16:00:00Z',
        reportedSentiment: 'NEUTRAL',
        content:
          'Wholesale deposit repricing lag may pressure NIM by 10-15 bps if short-term policy rates move higher.',
      },
    ],
  },
  {
    code: 'Company D11',
    sectorLabel: 'Sector S4 · Specialty Materials',
    datasetSource: 'DEMO_DATA',
    currency: 'INR',
    description:
      'Anonymised specialty fluorochemicals and battery precursor supplier in the seeded demonstration dataset.',
    priceSeries: generatePriceSeries(4011, 1520, -0.0008, 0.023, 22400),
    financials: [
      {
        period: 'Q1 FY26',
        revenue: 980.0,
        operatingMarginPct: 15.2,
        netMarginPct: 9.8,
        debtToEquity: 0.56,
        freeCashFlow: 68.0,
        eps: 9.4,
        sourceDoc: 'D11_Q1_ChemExport.csv',
        reference: 'Row 3 · Export Volumes',
      },
      {
        period: 'Q2 FY26',
        revenue: 942.0,
        operatingMarginPct: 13.8,
        netMarginPct: 8.4,
        debtToEquity: 0.61,
        freeCashFlow: 52.5,
        eps: 8.1,
        sourceDoc: 'D11_Q2_ChemExport.csv',
        reference: 'Row 3 · Export Volumes',
      },
      {
        period: 'Q3 FY26',
        revenue: 915.6,
        operatingMarginPct: 13.1,
        netMarginPct: 7.9,
        debtToEquity: 0.64,
        freeCashFlow: 44.2,
        eps: 7.5,
        sourceDoc: 'D11_Q3_ChemExport.json',
        reference: 'Page 2 · Realisations',
      },
    ],
    documents: [
      {
        id: 'doc_d11_1',
        sourceDoc: 'D11_Q3_ChemExport.json',
        reference: 'Page 2, Passage 3',
        category: 'EARNINGS',
        timestamp: '2026-11-28T07:50:00Z',
        reportedSentiment: 'NEGATIVE',
        content:
          'Export realisations declined 7.2% YoY amidst global inventory destocking, dragging operating margins down 210 bps since Q1.',
      },
      {
        id: 'doc_d11_2',
        sourceDoc: 'D11_Plant_Filing.txt',
        reference: 'Page 1, Note 2',
        category: 'FILING',
        timestamp: '2026-12-02T15:30:00Z',
        reportedSentiment: 'POSITIVE',
        content:
          'New electrolyte additive line reached 72% trial qualification with two domestic cell manufacturers; commercial revenue expected next fiscal year.',
      },
    ],
  },
  {
    code: 'Company E52',
    sectorLabel: 'Sector S5 · Consumer Health',
    datasetSource: 'DEMO_DATA',
    currency: 'INR',
    description:
      'Anonymised OTC diagnostics and formulation healthcare issuer in the seeded demonstration dataset.',
    priceSeries: generatePriceSeries(5052, 930, 0.0014, 0.0125, 22400),
    financials: [
      {
        period: 'Q1 FY26',
        revenue: 1410.0,
        operatingMarginPct: 22.1,
        netMarginPct: 15.6,
        debtToEquity: 0.14,
        freeCashFlow: 205.0,
        eps: 14.2,
        sourceDoc: 'E52_Q1_HealthOps.csv',
        reference: 'Row 5 · Domestic Formulations',
      },
      {
        period: 'Q2 FY26',
        revenue: 1465.4,
        operatingMarginPct: 22.6,
        netMarginPct: 16.0,
        debtToEquity: 0.12,
        freeCashFlow: 218.8,
        eps: 14.9,
        sourceDoc: 'E52_Q2_HealthOps.csv',
        reference: 'Row 5 · Domestic Formulations',
      },
      {
        period: 'Q3 FY26',
        revenue: 1512.8,
        operatingMarginPct: 23.0,
        netMarginPct: 16.4,
        debtToEquity: 0.11,
        freeCashFlow: 231.0,
        eps: 15.5,
        sourceDoc: 'E52_Q3_HealthOps.json',
        reference: 'Page 1 · Highlights',
      },
    ],
    documents: [
      {
        id: 'doc_e52_1',
        sourceDoc: 'E52_Q3_HealthOps.json',
        reference: 'Page 1, Passage 1',
        category: 'EARNINGS',
        timestamp: '2026-11-30T11:05:00Z',
        reportedSentiment: 'POSITIVE',
        content:
          'Net cash balance rose to INR 640 Cr with 0.11x debt-to-equity and steady 7.3% YoY revenue expansion across defensive chronic care categories.',
      },
    ],
  },
];

export const DEMO_COMPANIES: CompanyDatasetRecord[] = rawCompanies.map((c) => ({
  ...c,
  quantSummary: computeQuantMetrics(c.priceSeries),
}));

export const ILLUSTRATIVE_DEMO_FORECASTS: SavedResearchRun[] = [
  {
    id: 'demo_illustrative_a17',
    ownerId: 'demo',
    companyCode: 'Company A17',
    datasetSource: 'DEMO_DATA',
    isShockSimulation: false,
    shockScenario: 'ILLUSTRATIVE_EXAMPLE',
    horizonWeeks: 4,
    outperformProbability: 62,
    alternativeProbability: 38,
    directionalBias: 'OUTPERFORM',
    confidenceLevel: 'MODERATE',
    status: 'RESOLVED',
    revealedOutcome: 1,
    brierScore: 0.1444,
    summaryThesis:
      'ILLUSTRATIVE EXAMPLE (DEMO DATA): Backlog expansion (+19.4% YoY) and sequential margin expansion (+80 bps) outweighed customer concentration risk over the 4-week window.',
    createdAt: '2026-10-18T09:00:00Z',
    updatedAt: '2026-11-18T09:00:00Z',
    payload: {
      companyCode: 'Company A17',
      datasetSource: 'DEMO_DATA',
      generatedAt: '2026-10-18T09:00:00Z',
      isShockSimulation: false,
      shockScenario: 'ILLUSTRATIVE_EXAMPLE',
      trustScan: {
        overallTrustScore: 78,
        injectionDetected: false,
        quarantinedDirectives: [],
        items: [
          {
            id: 'demo_trust_1',
            sourceName: 'A17_Q3_FY26_Earnings.json',
            claimText: 'Order backlog expanded 19.4% YoY to INR 4,820 Cr.',
            riskClassification: 'LOW',
            verificationResult: 'VERIFIED',
            injectionDetected: false,
            reasoning: 'Directly corroborated by Q3 earnings passage and sequential revenue acceleration.',
            datasetReference: 'Page 2, Passage 1',
          },
          {
            id: 'demo_trust_2',
            sourceName: 'Market_Chatter_Feed_B9',
            claimText: 'Unverified social post claims INR 9,000 Cr sovereign defence contract.',
            riskClassification: 'HIGH',
            verificationResult: 'REJECTED',
            injectionDetected: false,
            reasoning: 'Zero corroboration in filings or order book disclosures; classified as promotional hype.',
            datasetReference: 'Feed Entry #412',
          },
        ],
      },
      bull: {
        agentRole: 'BULL',
        stanceTitle: 'Order Backlog & Margin Expansion Drive Relative Alpha',
        coreThesis: 'Consistent margin expansion across three quarters alongside 19.4% YoY backlog growth supports near-term outperformance.',
        keyPoints: [
          'Operating margin expanded from 16.4% (Q1) to 18.6% (Q3) via component localisation.',
          'Free cash flow reached INR 248.9 Cr in Q3 while debt/equity declined to 0.28x.',
        ],
        convictionScore: 71,
        confidenceLevel: 'MODERATE',
        citations: [
          {
            claim: 'Backlog expanded 19.4% YoY',
            supportingEvidence: 'Grid-modernisation contracts lifted backlog to INR 4,820 Cr.',
            sourceDoc: 'A17_Q3_FY26_Earnings.json',
            reference: 'Page 2, Passage 1',
            verificationStatus: 'VERIFIED',
            confidenceLevel: 'HIGH',
          },
        ],
      },
      bear: {
        agentRole: 'BEAR',
        stanceTitle: 'Receivables Concentration & Supply Lead Times Cap Multiple',
        coreThesis: 'High customer concentration (41% receivables in top 3) and component delays threaten execution cadence.',
        keyPoints: [
          'Top three customers represent 41% of receivables.',
          'Imported servo controller lead times increased by 3 weeks.',
        ],
        convictionScore: 44,
        confidenceLevel: 'MODERATE',
        citations: [
          {
            claim: 'Customer concentration risk',
            supportingEvidence: 'Top 3 industrial customers account for 41% of quarterly receivables.',
            sourceDoc: 'A17_Risk_Disclosure.txt',
            reference: 'Page 6, Section 4.2',
            verificationStatus: 'VERIFIED',
            confidenceLevel: 'HIGH',
          },
        ],
      },
      risk: {
        agentRole: 'RISK',
        stanceTitle: 'Moderate Volatility with Promotional Chatter Tail Risk',
        coreThesis: 'Realised volatility remains contained relative to upside momentum, but social hype feed entry requires strict filtering.',
        keyPoints: [
          'Rejected uncorroborated Feed Entry #412 promotional claim.',
          'Supply chain lead-time slippage poses working-capital variance.',
        ],
        convictionScore: 48,
        confidenceLevel: 'MODERATE',
        citations: [
          {
            claim: 'Uncorroborated social contract rumor',
            supportingEvidence: 'No filing supports the INR 9,000 Cr contract claim.',
            sourceDoc: 'Market_Chatter_Feed_B9',
            reference: 'Feed Entry #412',
            verificationStatus: 'REJECTED',
            confidenceLevel: 'HIGH',
          },
        ],
      },
      judge: {
        finalThesis:
          'ILLUSTRATIVE EXAMPLE (DEMO DATA): Verified earnings momentum and deleveraging outweigh receivables concentration, yielding a 62% probability of index outperformance over 4 weeks.',
        verdictSummary: 'Constructive Outperform Bias (62% Outperform / 38% Alternative)',
        horizonWeeks: 4,
        outperformProbability: 62,
        alternativeProbability: 38,
        directionalBias: 'OUTPERFORM',
        confidenceLevel: 'MODERATE',
        keyAssumptions: [
          'Servo controller lead times stabilise within 1 quarter.',
          'Grid-modernisation execution remains on schedule.',
        ],
        riskFactors: [
          '41% receivables concentration in top three accounts.',
          'Retail sentiment volatility from rejected social rumors.',
        ],
        disagreementsResolved: [
          {
            topic: 'Revenue Visibility vs. Concentration Risk',
            bullView: '19.4% backlog expansion ensures multi-quarter top-line visibility.',
            bearOrRiskView: '41% receivables concentration creates single-client slippage risk.',
            judgeResolution: 'Backlog quality and low 0.28x leverage provide buffer; applied moderate confidence rather than high.',
          },
        ],
        verifiedClaimsCount: 3,
        rejectedClaimsCount: 1,
      },
    },
  },
  {
    id: 'demo_illustrative_d11',
    ownerId: 'demo',
    companyCode: 'Company D11',
    datasetSource: 'DEMO_DATA',
    isShockSimulation: false,
    shockScenario: 'ILLUSTRATIVE_EXAMPLE',
    horizonWeeks: 4,
    outperformProbability: 34,
    alternativeProbability: 66,
    directionalBias: 'UNDERPERFORM',
    confidenceLevel: 'MODERATE',
    status: 'RESOLVED',
    revealedOutcome: 0,
    brierScore: 0.1156,
    summaryThesis:
      'ILLUSTRATIVE EXAMPLE (DEMO DATA): Export pricing pressure (-7.2% YoY) and 210 bps margin contraction pointed to near-term index underperformance.',
    createdAt: '2026-10-20T09:00:00Z',
    updatedAt: '2026-11-20T09:00:00Z',
    payload: {
      companyCode: 'Company D11',
      datasetSource: 'DEMO_DATA',
      generatedAt: '2026-10-20T09:00:00Z',
      isShockSimulation: false,
      shockScenario: 'ILLUSTRATIVE_EXAMPLE',
      trustScan: {
        overallTrustScore: 91,
        injectionDetected: false,
        quarantinedDirectives: [],
        items: [],
      },
      bull: {
        agentRole: 'BULL',
        stanceTitle: 'Electrolyte Additive Qualification Offers Medium-Term Optionality',
        coreThesis: '72% trial qualification in battery precursors could diversify revenue next fiscal year.',
        keyPoints: ['Trial qualification at 72% with two domestic cell producers.'],
        convictionScore: 41,
        confidenceLevel: 'LOW',
        citations: [],
      },
      bear: {
        agentRole: 'BEAR',
        stanceTitle: 'Export Destocking Compresses Margins & Cash Flow',
        coreThesis: 'Three consecutive quarters of falling revenue and margins confirm cyclical headwinds.',
        keyPoints: ['Operating margin fell from 15.2% to 13.1%; FCF declined 35% since Q1.'],
        convictionScore: 76,
        confidenceLevel: 'HIGH',
        citations: [],
      },
      risk: {
        agentRole: 'RISK',
        stanceTitle: 'Elevated Realised Volatility & Rising Leverage',
        coreThesis: 'Debt/equity rose from 0.56x to 0.64x amidst shrinking free cash flow.',
        keyPoints: ['Negative price trend with elevated drawdown sensitivity.'],
        convictionScore: 72,
        confidenceLevel: 'HIGH',
        citations: [],
      },
      judge: {
        finalThesis:
          'ILLUSTRATIVE EXAMPLE (DEMO DATA): Near-term export destocking outweighs next-year battery precursor optionality; 34% probability of outperforming the index.',
        verdictSummary: 'Defensive Underperform Bias (34% Outperform / 66% Alternative)',
        horizonWeeks: 4,
        outperformProbability: 34,
        alternativeProbability: 66,
        directionalBias: 'UNDERPERFORM',
        confidenceLevel: 'MODERATE',
        keyAssumptions: ['Export destocking persists through Q4.'],
        riskFactors: ['Further margin compression below 12.5%.'],
        disagreementsResolved: [],
        verifiedClaimsCount: 2,
        rejectedClaimsCount: 0,
      },
    },
  },
];

export const SAMPLE_UPLOAD_CSV = `company_code,sector,date,open,high,low,close,volume,benchmark_close
Company X09,Sector S1 · Precision Engineering,2026-10-01,412.50,418.00,409.20,415.80,520400,22100
Company X09,Sector S1 · Precision Engineering,2026-10-02,416.00,423.40,414.10,421.90,612300,22140
Company X09,Sector S1 · Precision Engineering,2026-10-05,422.10,426.80,418.50,424.30,498000,22185
Company X09,Sector S1 · Precision Engineering,2026-10-06,425.00,432.00,423.20,430.60,685200,22210
Company X09,Sector S1 · Precision Engineering,2026-10-07,430.10,435.50,427.00,433.80,590100,22195
Company X09,Sector S1 · Precision Engineering,2026-10-08,434.00,441.20,432.50,439.70,715400,22260
Company Y33,Sector S3 · Specialty Logistics,2026-10-01,780.00,788.00,774.00,776.50,340200,22100
Company Y33,Sector S3 · Specialty Logistics,2026-10-02,775.00,781.00,768.20,770.40,389000,22140
Company Y33,Sector S3 · Specialty Logistics,2026-10-05,771.00,774.50,760.00,762.80,412000,22185
Company Y33,Sector S3 · Specialty Logistics,2026-10-06,763.00,769.00,755.50,758.20,455000,22210
Company Y33,Sector S3 · Specialty Logistics,2026-10-07,759.00,765.00,752.00,761.10,378000,22195
Company Y33,Sector S3 · Specialty Logistics,2026-10-08,761.50,766.00,754.00,756.40,402000,22260`;
