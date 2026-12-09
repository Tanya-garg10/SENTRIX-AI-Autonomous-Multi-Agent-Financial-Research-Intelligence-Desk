import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowRight,
  Clock,
  Download,
  FileText,
  RotateCcw,
  Search,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import { AgentEmblem } from '../components/AgentEmblem.tsx';
import { SAMPLE_UPLOAD_CSV } from '../data/demoDataset.ts';
import { parseUploadedDatasetFile } from '../lib/datasetParser.ts';
import type {
  CompanyDatasetRecord,
  NavSection,
  SavedResearchRun,
} from '../types/sentrix.ts';

interface ResearchDeskViewProps {
  companies: CompanyDatasetRecord[];
  selectedCompany: CompanyDatasetRecord;
  researchRuns: SavedResearchRun[];
  onSelectCompany: (code: string) => void;
  onUpdateDataset: (companies: CompanyDatasetRecord[], notice: string) => void;
  onResetDemo: () => void;
  onNavigate: (section: NavSection) => void;
}

export const ResearchDeskView: React.FC<ResearchDeskViewProps> = ({
  companies,
  selectedCompany,
  researchRuns,
  onSelectCompany,
  onUpdateDataset,
  onResetDemo,
  onNavigate,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const [selectedEvidenceId, setSelectedEvidenceId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const filteredCompanies = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return companies;
    return companies.filter(
      (c) =>
        c.code.toLowerCase().includes(q) ||
        c.sectorLabel.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q)
    );
  }, [companies, searchQuery]);

  const companyRuns = useMemo(
    () => researchRuns.filter((r) => r.companyCode === selectedCompany.code),
    [researchRuns, selectedCompany.code]
  );

  const latestCompanyRun = companyRuns[0] ?? null;

  const evidenceItems = useMemo(() => {
    const finItems = selectedCompany.financials.map((f, idx) => ({
      id: `fin_${idx}`,
      claim: `${f.period} Revenue ${f.revenue.toFixed(1)} · Operating Margin ${f.operatingMarginPct.toFixed(1)}% · FCF ${f.freeCashFlow.toFixed(1)}`,
      sourceDoc: f.sourceDoc,
      reference: f.reference,
      category: 'FILING' as const,
      sentiment: f.operatingMarginPct >= 15 ? ('POSITIVE' as const) : ('NEUTRAL' as const),
      timestamp: f.period,
      fullPassage: `Reported Financial Statement Row (${f.period}): Revenue ${f.revenue.toFixed(1)} ${selectedCompany.currency}, Operating Margin ${f.operatingMarginPct.toFixed(1)}%, Net Margin ${f.netMarginPct.toFixed(1)}%, Debt-to-Equity ${f.debtToEquity.toFixed(2)}x, Free Cash Flow ${f.freeCashFlow.toFixed(1)}, EPS ${f.eps.toFixed(2)}.`,
      status: 'VERIFIED' as const,
      isUntrusted: false,
    }));

    const docItems = selectedCompany.documents.map((d) => ({
      id: `doc_${d.id}`,
      claim: d.content.slice(0, 110) + (d.content.length > 110 ? '...' : ''),
      sourceDoc: d.sourceDoc,
      reference: d.reference,
      category: d.category,
      sentiment: d.reportedSentiment,
      timestamp: d.timestamp,
      fullPassage: d.content,
      status: d.isUntrustedFeed ? ('UNVERIFIED' as const) : ('VERIFIED' as const),
      isUntrusted: Boolean(d.isUntrustedFeed),
    }));

    return [...docItems, ...finItems];
  }, [selectedCompany]);

  useEffect(() => {
    setSelectedEvidenceId(evidenceItems[0]?.id ?? null);
  }, [selectedCompany.code, evidenceItems]);

  const activeEvidence =
    evidenceItems.find((e) => e.id === selectedEvidenceId) ?? evidenceItems[0] ?? null;

  const sentimentSummary = useMemo(() => {
    const docs = selectedCompany.documents;
    return {
      positive: docs.filter((d) => d.reportedSentiment === 'POSITIVE').length,
      negative: docs.filter((d) => d.reportedSentiment === 'NEGATIVE').length,
      mixedOrNeutral: docs.filter(
        (d) => d.reportedSentiment === 'MIXED' || d.reportedSentiment === 'NEUTRAL'
      ).length,
    };
  }, [selectedCompany.documents]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    setUploadNotice(null);

    if (file.size > 4 * 1024 * 1024) {
      setUploadError('Uploaded file exceeds 4 MB limit. Please upload a concise CSV/JSON/TXT dataset.');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    setUploading(true);
    try {
      const content = await file.text();
      const { companies: parsed, summaryMessage } = parseUploadedDatasetFile(
        file.name,
        content,
        companies,
        selectedCompany.code
      );
      onUpdateDataset(parsed, summaryMessage);
      setUploadNotice(summaryMessage);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Failed to parse uploaded file.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDownloadSampleCsv = () => {
    const blob = new Blob([SAMPLE_UPLOAD_CSV], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sentrix_sample_dataset.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-7">
      {/* Header & Dataset Ingestion Toolbar */}
      <div className="pb-6 border-b border-[#D9D9D0] flex flex-col xl:flex-row xl:items-end xl:justify-between gap-4">
        <div>
          <p className="text-xs font-support uppercase tracking-[0.14em] text-[#5E6157]">
            {selectedCompany.datasetSource === 'DEMO_DATA'
              ? 'Demo Universe · Anonymised Dataset Active'
              : 'Official Upload · Custom Dataset Active'}{' '}
            · Strict Dataset-Only Evidence
          </p>
          <h1 className="font-serif-editorial text-3xl sm:text-4xl font-semibold tracking-tight text-[#252821] mt-1">
            Research Desk
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.json,.txt,.md"
            onChange={handleFileUpload}
            className="hidden"
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-[10px] bg-[#252821] text-[#FFFFFF] text-xs font-medium hover:bg-[#252821]/90 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            {uploading ? 'Parsing Dataset...' : 'Upload Dataset (CSV/JSON/TXT)'}
          </button>
          <button
            type="button"
            onClick={handleDownloadSampleCsv}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-[10px] bg-[#FFFFFF] border border-[#D9D9D0] text-xs font-medium text-[#252821] hover:border-[#687A52] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#687A52]" />
            Sample CSV
          </button>
          {selectedCompany.datasetSource === 'OFFICIAL_UPLOAD' && (
            <button
              type="button"
              onClick={onResetDemo}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-[10px] bg-[#FFFFFF] border border-[#D9D9D0] text-xs font-medium text-[#5E6157] hover:text-[#252821] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Restore Demo Pack
            </button>
          )}
        </div>
      </div>

      {uploadNotice && (
        <div className="editorial-card px-4 py-2.5 border-[#687A52]/45 text-xs text-[#687A52]">
          {uploadNotice}
        </div>
      )}
      {uploadError && (
        <div className="editorial-card px-4 py-2.5 border-[#A35241]/45 text-xs text-[#A35241]">
          {uploadError}
        </div>
      )}

      {/* Split-Screen Editorial Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* LEFT RAIL (3 cols): Issuer Index & History */}
        <aside className="xl:col-span-3 space-y-5">
          <div className="editorial-card p-4 space-y-3">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#A69D8C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter issuer or sector..."
                className="w-full pl-8 pr-3 py-2 rounded-[10px] bg-[#F5F3EC] border border-[#D9D9D0] text-xs text-[#252821] placeholder:text-[#A69D8C] focus:outline-none focus:border-[#687A52]"
              />
            </div>

            <div className="divide-y divide-[#D9D9D0] max-h-80 overflow-y-auto pr-1">
              {filteredCompanies.map((c) => {
                const active = c.code === selectedCompany.code;
                return (
                  <button
                    key={c.code}
                    type="button"
                    onClick={() => onSelectCompany(c.code)}
                    className={`w-full py-2.5 px-2.5 text-left rounded-[10px] transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                      active
                        ? 'bg-[#687A52]/12 border border-[#687A52]/30'
                        : 'hover:bg-[#F5F3EC] border border-transparent'
                    }`}
                  >
                    <div className="min-w-0">
                      <span
                        className={`font-mono text-xs font-semibold block ${
                          active ? 'text-[#252821]' : 'text-[#252821]'
                        }`}
                      >
                        {c.code}
                      </span>
                      <span className="text-[11px] font-support text-[#5E6157] truncate block">
                        {c.sectorLabel}
                      </span>
                    </div>
                    <div className="text-right font-mono text-[11px] tabular-nums shrink-0">
                      <span className="text-[#252821] block">
                        {c.quantSummary.latestClose.toFixed(2)}
                      </span>
                      <span
                        className={
                          c.quantSummary.return30dPct >= 0 ? 'text-[#687A52]' : 'text-[#A35241]'
                        }
                      >
                        {c.quantSummary.return30dPct >= 0 ? '+' : ''}
                        {c.quantSummary.return30dPct.toFixed(1)}%
                      </span>
                    </div>
                  </button>
                );
              })}
              {filteredCompanies.length === 0 && (
                <p className="py-4 text-xs text-[#5E6157] text-center">No matching issuers.</p>
              )}
            </div>
          </div>

          {/* Research History */}
          <div className="editorial-card p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-serif-editorial text-lg font-semibold text-[#252821]">
                Dossier Archive
              </h2>
              <span className="font-mono text-[11px] text-[#5E6157] tabular-nums">
                {companyRuns.length} Runs
              </span>
            </div>
            {companyRuns.length > 0 ? (
              <div className="divide-y divide-[#D9D9D0]">
                {companyRuns.slice(0, 5).map((run) => (
                  <div key={run.id} className="py-2.5 first:pt-0 last:pb-0 space-y-1 text-xs">
                    <div className="flex items-center justify-between font-mono">
                      <span className="text-[#252821]">{run.horizonWeeks}W · {run.directionalBias}</span>
                      <span className="text-[#687A52] font-semibold tabular-nums">
                        {run.outperformProbability}%
                      </span>
                    </div>
                    <p className="text-[11px] font-support text-[#5E6157] line-clamp-2">
                      {run.summaryThesis}
                    </p>
                    <p className="text-[10px] font-mono text-[#A69D8C] flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {new Date(run.createdAt).toLocaleDateString()} · {run.shockScenario}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs font-support text-[#5E6157]">
                No synthesis runs logged for {selectedCompany.code} yet.
              </p>
            )}
          </div>
        </aside>

        {/* MAIN COLUMN (6 cols): Overview, Charts, Financials, Evidence */}
        <div className="xl:col-span-6 space-y-5">
          {/* Issuer Profile */}
          <div className="editorial-card p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-[#5E6157]">
                  <span className="text-[#687A52] font-medium">{selectedCompany.datasetSource}</span>
                  <span>·</span>
                  <span>{selectedCompany.sectorLabel}</span>
                  <span>·</span>
                  <span>{selectedCompany.currency}</span>
                </div>
                <h2 className="font-serif-editorial text-2xl font-semibold text-[#252821] mt-1">
                  {selectedCompany.code}
                </h2>
                <p className="text-xs font-support text-[#5E6157] mt-1 leading-relaxed">
                  {selectedCompany.description}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('arena')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-[#687A52] text-[#FFFFFF] text-xs font-medium hover:bg-[#687A52]/90 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Deliberate in Arena
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-[#D9D9D0] text-xs">
              <div>
                <span className="font-support text-[#5E6157] block">Last Close</span>
                <span className="font-mono text-base font-semibold text-[#252821] tabular-nums">
                  {selectedCompany.quantSummary.latestClose.toFixed(2)}
                </span>
              </div>
              <div>
                <span className="font-support text-[#5E6157] block">30D Return</span>
                <span
                  className={`font-mono text-base font-semibold tabular-nums ${
                    selectedCompany.quantSummary.return30dPct >= 0
                      ? 'text-[#687A52]'
                      : 'text-[#A35241]'
                  }`}
                >
                  {selectedCompany.quantSummary.return30dPct >= 0 ? '+' : ''}
                  {selectedCompany.quantSummary.return30dPct.toFixed(2)}%
                </span>
              </div>
              <div>
                <span className="font-support text-[#5E6157] block">Ann. Volatility</span>
                <span className="font-mono text-base font-semibold text-[#252821] tabular-nums">
                  {selectedCompany.quantSummary.annualizedVolatilityPct.toFixed(1)}%
                </span>
              </div>
              <div>
                <span className="font-support text-[#5E6157] block">Max Drawdown</span>
                <span className="font-mono text-base font-semibold text-[#A35241] tabular-nums">
                  -{selectedCompany.quantSummary.maxDrawdownPct.toFixed(1)}%
                </span>
              </div>
            </div>
          </div>

          {/* Financial Charts */}
          <div className="editorial-card p-6 space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h3 className="font-serif-editorial text-lg font-semibold text-[#252821]">
                  Price & Volume Series ({selectedCompany.priceSeries.length} Sessions)
                </h3>
                <p className="text-[11px] font-mono text-[#5E6157] tabular-nums">
                  SMA20 {selectedCompany.quantSummary.sma20.toFixed(2)} · SMA50{' '}
                  {selectedCompany.quantSummary.sma50.toFixed(2)} · Alpha{' '}
                  {selectedCompany.quantSummary.relativeAlpha30dPct >= 0 ? '+' : ''}
                  {selectedCompany.quantSummary.relativeAlpha30dPct.toFixed(2)}%
                </p>
              </div>
              <span className="text-[11px] font-mono text-[#687A52] tabular-nums">
                Sharpe {selectedCompany.quantSummary.sharpeProxy.toFixed(2)}
              </span>
            </div>

            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={selectedCompany.priceSeries}
                  margin={{ top: 6, right: 8, left: -14, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="editorialPriceFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#687A52" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#687A52" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="#D9D9D0" strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="date"
                    stroke="#5E6157"
                    fontSize={10}
                    tickLine={false}
                    axisLine={false}
                    minTickGap={24}
                  />
                  <YAxis
                    stroke="#5E6157"
                    fontSize={10}
                    tickLine={false}
                    axisLine={false}
                    domain={['auto', 'auto']}
                  />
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
                    dataKey="close"
                    stroke="#687A52"
                    strokeWidth={1.75}
                    fill="url(#editorialPriceFill)"
                    name="Close"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>

            <div className="h-20 w-full pt-3 border-t border-[#D9D9D0]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={selectedCompany.priceSeries.slice(-28)}
                  margin={{ top: 2, right: 8, left: -14, bottom: 0 }}
                >
                  <XAxis dataKey="date" hide />
                  <YAxis hide />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      border: '1px solid #D9D9D0',
                      borderRadius: '10px',
                      fontSize: '11px',
                      color: '#252821',
                    }}
                  />
                  <Bar dataKey="volume" fill="#A69D8C" radius={[2, 2, 0, 0]} name="Volume" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Financial Statements Table */}
          <div className="editorial-card p-6 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-serif-editorial text-lg font-semibold text-[#252821]">
                Reported Financial Statements
              </h3>
              <span className="text-[11px] font-support text-[#5E6157]">
                Row-level source traceability
              </span>
            </div>
            {selectedCompany.financials.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#D9D9D0] text-[#5E6157]">
                      <th className="py-2.5 pr-3 font-medium">Period</th>
                      <th className="py-2.5 pr-3 font-medium text-right">Rev</th>
                      <th className="py-2.5 pr-3 font-medium text-right">OpM</th>
                      <th className="py-2.5 pr-3 font-medium text-right">D/E</th>
                      <th className="py-2.5 pr-3 font-medium text-right">FCF</th>
                      <th className="py-2.5 font-medium text-right">Source</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D9D9D0]/70">
                    {selectedCompany.financials.map((row) => (
                      <tr key={row.period} className="hover:bg-[#F5F3EC]">
                        <td className="py-2.5 pr-3 font-mono text-[#252821] whitespace-nowrap">
                          {row.period}
                        </td>
                        <td className="py-2.5 pr-3 font-mono text-right tabular-nums">
                          {row.revenue.toFixed(1)}
                        </td>
                        <td className="py-2.5 pr-3 font-mono text-right text-[#687A52] tabular-nums">
                          {row.operatingMarginPct.toFixed(1)}%
                        </td>
                        <td className="py-2.5 pr-3 font-mono text-right tabular-nums">
                          {row.debtToEquity.toFixed(2)}x
                        </td>
                        <td className="py-2.5 pr-3 font-mono text-right tabular-nums">
                          {row.freeCashFlow.toFixed(1)}
                        </td>
                        <td className="py-2.5 text-right font-mono text-[#5E6157] whitespace-nowrap">
                          {row.reference}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-xs font-support text-[#5E6157] py-3">
                No financial rows present for this issuer in the active dataset.
              </p>
            )}
          </div>

          {/* Evidence Explorer */}
          <div className="editorial-card p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-serif-editorial text-lg font-semibold text-[#252821]">
                  Evidence Panels & Source Passages
                </h3>
                <p className="text-[11px] font-support text-[#5E6157]">
                  Select any claim to inspect its original source document passage
                </p>
              </div>
              <div className="flex items-center gap-3 text-[11px] font-mono tabular-nums">
                <span className="text-[#687A52]">{sentimentSummary.positive} Pos</span>
                <span className="text-[#A35241]">{sentimentSummary.negative} Neg</span>
                <span className="text-[#5E6157]">{sentimentSummary.mixedOrNeutral} Neutral</span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="divide-y divide-[#D9D9D0] max-h-72 overflow-y-auto pr-1">
                {evidenceItems.map((ev) => {
                  const selected = activeEvidence?.id === ev.id;
                  return (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => setSelectedEvidenceId(ev.id)}
                      className={`w-full py-2.5 px-2.5 text-left rounded-[10px] transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#687A52]/12 border border-[#687A52]/30'
                          : 'hover:bg-[#F5F3EC] border border-transparent'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                        <span className="text-[#252821] truncate">
                          {ev.sourceDoc} · {ev.reference}
                        </span>
                        <span
                          className={
                            ev.status === 'VERIFIED' ? 'text-[#687A52]' : 'text-[#A35241]'
                          }
                        >
                          {ev.status}
                        </span>
                      </div>
                      <p className="text-xs font-support text-[#252821] mt-1 line-clamp-2">
                        {ev.claim}
                      </p>
                    </button>
                  );
                })}
              </div>

              <div className="p-4 rounded-[10px] bg-[#F5F3EC] border border-[#D9D9D0] space-y-2.5 flex flex-col justify-between">
                {activeEvidence ? (
                  <>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                        <span className="text-[#252821] inline-flex items-center gap-1.5 truncate">
                          <FileText className="w-3.5 h-3.5 text-[#687A52] shrink-0" />
                          {activeEvidence.sourceDoc}
                        </span>
                        <span className="text-[#5E6157] shrink-0">
                          {activeEvidence.reference}
                        </span>
                      </div>
                      <div className="text-[11px] font-mono text-[#5E6157]">
                        {activeEvidence.category} · Sentiment: {activeEvidence.sentiment} ·{' '}
                        {activeEvidence.timestamp}
                      </div>
                      <p className="text-xs font-support text-[#252821] leading-relaxed pt-2 border-t border-[#D9D9D0]">
                        {activeEvidence.fullPassage}
                      </p>
                    </div>

                    {activeEvidence.isUntrusted && (
                      <div className="flex items-start gap-2 pt-2 border-t border-[#D9D9D0] text-[11px] text-[#A35241]">
                        <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>
                          Flagged as unverified external feed item — isolate via Trust Center before weighting.
                        </span>
                      </div>
                    )}
                  </>
                ) : (
                  <p className="text-xs text-[#5E6157]">
                    Select a citation on the left to inspect its source passage.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT PANEL (3 cols): Research Summary */}
        <aside className="xl:col-span-3 space-y-5">
          <div className="editorial-card p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-serif-editorial text-lg font-semibold text-[#252821]">
                Research Summary
              </h2>
              {latestCompanyRun && (
                <span className="font-mono text-xs font-semibold text-[#687A52] tabular-nums">
                  {latestCompanyRun.outperformProbability}%
                </span>
              )}
            </div>

            {latestCompanyRun?.payload ? (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <AgentEmblem role="BULL" size="sm" />
                    <span className="text-xs font-semibold text-[#687A52]">
                      Bull ({latestCompanyRun.payload.bull.convictionScore})
                    </span>
                  </div>
                  <p className="text-xs font-support text-[#5E6157] leading-relaxed">
                    {latestCompanyRun.payload.bull.coreThesis}
                  </p>
                </div>

                <div className="pt-3 border-t border-[#D9D9D0] space-y-1.5">
                  <div className="flex items-center gap-2">
                    <AgentEmblem role="BEAR" size="sm" />
                    <span className="text-xs font-semibold text-[#A35241]">
                      Bear ({latestCompanyRun.payload.bear.convictionScore})
                    </span>
                  </div>
                  <p className="text-xs font-support text-[#5E6157] leading-relaxed">
                    {latestCompanyRun.payload.bear.coreThesis}
                  </p>
                </div>

                <div className="pt-3 border-t border-[#D9D9D0] space-y-1.5">
                  <div className="flex items-center gap-2">
                    <AgentEmblem role="RISK" size="sm" />
                    <span className="text-xs font-semibold text-[#7D7465]">
                      Risk ({latestCompanyRun.payload.risk.convictionScore})
                    </span>
                  </div>
                  <p className="text-xs font-support text-[#5E6157] leading-relaxed">
                    {latestCompanyRun.payload.risk.coreThesis}
                  </p>
                </div>

                <div className="pt-3 border-t border-[#D9D9D0] space-y-2">
                  <div className="flex items-center gap-2">
                    <AgentEmblem role="JUDGE" size="sm" active />
                    <span className="text-xs font-semibold text-[#252821]">
                      Judge · {latestCompanyRun.directionalBias}
                    </span>
                  </div>
                  <p className="text-xs font-support text-[#252821] leading-relaxed">
                    {latestCompanyRun.payload.judge.finalThesis}
                  </p>
                </div>

                <div className="pt-2 flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigate('arena')}
                    className="w-full py-2 rounded-[10px] bg-[#F5F3EC] border border-[#D9D9D0] text-xs font-medium text-[#252821] hover:border-[#687A52] transition-colors cursor-pointer"
                  >
                    Open Full Debate in Arena
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('reports')}
                    className="w-full py-2 rounded-[10px] bg-[#FFFFFF] border border-[#D9D9D0] text-xs font-medium text-[#5E6157] hover:text-[#252821] transition-colors cursor-pointer"
                  >
                    View Research Memorandum
                  </button>
                </div>
              </div>
            ) : (
              <div className="py-4 space-y-3">
                <p className="text-xs font-support text-[#5E6157] leading-relaxed">
                  No multi-agent thesis generated for{' '}
                  <span className="font-mono text-[#252821]">{selectedCompany.code}</span> yet. Launch Agent Arena to generate independent Bull, Bear, Risk, and Judge perspectives.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('arena')}
                  className="w-full py-2.5 px-3 rounded-[10px] bg-[#687A52] text-[#FFFFFF] text-xs font-medium hover:bg-[#687A52]/90 transition-colors cursor-pointer"
                >
                  Launch Agent Arena
                </button>
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};
