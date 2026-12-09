export type DatasetSourceType = 'DEMO_DATA' | 'OFFICIAL_UPLOAD';

export type NavSection =
  | 'overview'
  | 'research'
  | 'arena'
  | 'forecast'
  | 'trust'
  | 'portfolio'
  | 'shock'
  | 'reports'
  | 'settings';

export interface PricePoint {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  benchmarkClose: number;
}

export interface FinancialMetricRow {
  period: string;
  revenue: number;
  operatingMarginPct: number;
  netMarginPct: number;
  debtToEquity: number;
  freeCashFlow: number;
  eps: number;
  sourceDoc: string;
  reference: string;
}

export interface DocumentPassage {
  id: string;
  sourceDoc: string;
  reference: string;
  category: 'EARNINGS' | 'FILING' | 'NEWS' | 'FEED';
  timestamp: string;
  content: string;
  reportedSentiment: 'POSITIVE' | 'NEGATIVE' | 'MIXED' | 'NEUTRAL';
  isUntrustedFeed?: boolean;
}

export interface QuantMetrics {
  latestClose: number;
  return30dPct: number;
  return60dPct: number;
  benchmarkReturn30dPct: number;
  relativeAlpha30dPct: number;
  annualizedVolatilityPct: number;
  maxDrawdownPct: number;
  sharpeProxy: number;
  avgVolume30d: number;
  volumeSpikeRatio: number;
  sma20: number;
  sma50: number;
}

export interface CompanyDatasetRecord {
  code: string;
  sectorLabel: string;
  datasetSource: DatasetSourceType;
  currency: string;
  description: string;
  priceSeries: PricePoint[];
  financials: FinancialMetricRow[];
  documents: DocumentPassage[];
  quantSummary: QuantMetrics;
}

export interface EvidenceCitation {
  claim: string;
  supportingEvidence: string;
  sourceDoc: string;
  reference: string;
  verificationStatus: 'VERIFIED' | 'UNVERIFIED' | 'DISPUTED' | 'REJECTED';
  confidenceLevel: 'HIGH' | 'MODERATE' | 'LOW';
}

export interface AgentReport {
  agentRole: 'BULL' | 'BEAR' | 'RISK';
  stanceTitle: string;
  coreThesis: string;
  keyPoints: string[];
  convictionScore: number;
  confidenceLevel: 'HIGH' | 'MODERATE' | 'LOW';
  citations: EvidenceCitation[];
}

export interface DisagreementItem {
  topic: string;
  bullView: string;
  bearOrRiskView: string;
  judgeResolution: string;
}

export interface JudgeVerdict {
  finalThesis: string;
  verdictSummary: string;
  horizonWeeks: number;
  outperformProbability: number;
  alternativeProbability: number;
  directionalBias: 'OUTPERFORM' | 'NEUTRAL' | 'UNDERPERFORM';
  confidenceLevel: 'HIGH' | 'MODERATE' | 'LOW';
  keyAssumptions: string[];
  riskFactors: string[];
  disagreementsResolved: DisagreementItem[];
  verifiedClaimsCount: number;
  rejectedClaimsCount: number;
}

export interface TrustItemAudit {
  id: string;
  sourceName: string;
  claimText: string;
  riskClassification: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL_INJECTION';
  verificationResult: 'VERIFIED' | 'UNVERIFIED' | 'REJECTED' | 'QUARANTINED_INJECTION';
  injectionDetected: boolean;
  reasoning: string;
  datasetReference: string;
}

export interface TrustScanResult {
  overallTrustScore: number;
  injectionDetected: boolean;
  quarantinedDirectives: string[];
  items: TrustItemAudit[];
}

export interface MultiAgentAnalysisResponse {
  companyCode: string;
  datasetSource: DatasetSourceType;
  generatedAt: string;
  trustScan: TrustScanResult;
  bull: AgentReport;
  bear: AgentReport;
  risk: AgentReport;
  judge: JudgeVerdict;
  isShockSimulation: boolean;
  shockScenario: string;
}

export interface SavedResearchRun {
  id: string;
  ownerId: string;
  companyCode: string;
  datasetSource: DatasetSourceType;
  isShockSimulation: boolean;
  shockScenario: string;
  horizonWeeks: number;
  outperformProbability: number;
  alternativeProbability: number;
  directionalBias: 'OUTPERFORM' | 'NEUTRAL' | 'UNDERPERFORM';
  confidenceLevel: 'HIGH' | 'MODERATE' | 'LOW';
  status: 'ACTIVE' | 'RESOLVED';
  revealedOutcome?: 0 | 1;
  brierScore?: number;
  summaryThesis: string;
  payload: MultiAgentAnalysisResponse;
  createdAt: string;
  updatedAt: string;
}

export interface PaperPosition {
  companyCode: string;
  sectorLabel: string;
  shares: number;
  avgEntryPrice: number;
  allocatedCapital: number;
  addedAt: string;
}

export interface PaperPortfolioState {
  ownerId: string;
  initialCapital: number;
  cashBalance: number;
  maxPositionPct: number;
  maxSectorPct: number;
  maxDrawdownPct: number;
  watchlist: string[];
  positions: PaperPosition[];
  updatedAt: string;
}

export interface ShockScenarioInput {
  companyCode: string;
  scenarioType: 'REAL_SHOCK' | 'FAKE_SHOCK' | 'POISONED_DOCUMENT' | 'CUSTOM';
  title: string;
  description: string;
  trustClassification: 'VERIFIED_MACRO' | 'UNVERIFIED_RUMOR' | 'SUSPICIOUS_HYPE' | 'UNTRUSTED_DOCUMENT';
  horizonWeeks: number;
}

export interface SavedShockEvent extends ShockScenarioInput {
  id: string;
  ownerId: string;
  isHypothetical: boolean;
  createdAt: string;
}

export interface UserRiskSettings {
  uid: string;
  displayName: string;
  email: string;
  maxPositionPct: number;
  maxSectorPct: number;
  maxDrawdownPct: number;
  defaultHorizonWeeks: number;
}
