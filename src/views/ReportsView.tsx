import React, { useEffect, useRef, useState } from 'react';
import { Download, FileText, Printer } from 'lucide-react';
import type { ToastMessage } from '../components/ToastContainer.tsx';
import type {
  CompanyDatasetRecord,
  PaperPortfolioState,
  SavedResearchRun,
} from '../types/sentrix.ts';

interface ReportsViewProps {
  companies: CompanyDatasetRecord[];
  researchRuns: SavedResearchRun[];
  portfolio: PaperPortfolioState;
  onToast?: (tone: ToastMessage['tone'], title: string, detail?: string) => void;
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  companies,
  researchRuns,
  portfolio,
  onToast,
}) => {
  const [selectedRunId, setSelectedRunId] = useState(researchRuns[0]?.id ?? '');
  const prevTopRunIdRef = useRef(researchRuns[0]?.id ?? '');

  useEffect(() => {
    const newestId = researchRuns[0]?.id ?? '';
    if (newestId && newestId !== prevTopRunIdRef.current) {
      setSelectedRunId(newestId);
      prevTopRunIdRef.current = newestId;
    }
  }, [researchRuns]);

  const activeRun =
    researchRuns.find((r) => r.id === selectedRunId) || researchRuns[0] || null;

  const company = companies.find((c) => c.code === activeRun?.companyCode) ?? companies[0];
  const position = portfolio.positions.find((p) => p.companyCode === activeRun?.companyCode);

  const exportMarkdown = () => {
    if (!activeRun || !activeRun.payload) return;
    const p = activeRun.payload;
    const allCitations = [
      ...(p.bull?.citations ?? []),
      ...(p.bear?.citations ?? []),
      ...(p.risk?.citations ?? []),
    ];

    const md = `# SENTRIX AI Research Report — ${activeRun.companyCode}
Generated: ${new Date(activeRun.createdAt).toISOString()}
Dataset Source: ${activeRun.datasetSource}
Scenario: ${activeRun.shockScenario}

## 1. Company Overview
- Code: ${activeRun.companyCode}
- Sector: ${company?.sectorLabel ?? 'Unspecified'}
- Latest Close: ${company?.quantSummary.latestClose.toFixed(2) ?? 'N/A'}
- 30-Day Return: ${company?.quantSummary.return30dPct.toFixed(2) ?? 'N/A'}%
- Annualised Volatility: ${company?.quantSummary.annualizedVolatilityPct.toFixed(2) ?? 'N/A'}%

## 2. Final Judge Thesis & Probability Forecast
- Horizon: ${activeRun.horizonWeeks} weeks
- Outperform Probability: ${activeRun.outperformProbability}%
- Alternative Outcome Probability: ${activeRun.alternativeProbability}%
- Directional Bias: ${activeRun.directionalBias} (${activeRun.confidenceLevel} confidence)

${p.judge.finalThesis}

## 3. Bull & Bear Arguments
### Bull Agent (${p.bull.convictionScore}/100)
${p.bull.coreThesis}
${p.bull.keyPoints.map((k) => `- ${k}`).join('\n')}

### Bear Agent (${p.bear.convictionScore}/100)
${p.bear.coreThesis}
${p.bear.keyPoints.map((k) => `- ${k}`).join('\n')}

## 4. Risk & Trust Assessment (${p.risk.convictionScore}/100)
- Trust Gate Score: ${p.trustScan?.overallTrustScore ?? 'N/A'}/100 (Injection Detected: ${p.trustScan?.injectionDetected ? 'Yes — Quarantined' : 'No'})
${p.risk.coreThesis}
${p.risk.keyPoints.map((k) => `- ${k}`).join('\n')}

### Key Assumptions
${(p.judge.keyAssumptions ?? []).map((a) => `- ${a}`).join('\n') || '- None listed'}

### Material Risk Factors
${(p.judge.riskFactors ?? []).map((rf) => `- ${rf}`).join('\n') || '- None listed'}

### Agent Disagreements & Judge Resolution
${(p.judge.disagreementsResolved ?? [])
        .map((d) => `- **${d.topic}**: Bull (${d.bullView}) vs Bear/Risk (${d.bearOrRiskView}) → **Judge Resolution:** ${d.judgeResolution}`)
        .join('\n') || '- None recorded'}

## 5. Evidence Citations
${allCitations
        .map(
          (c) =>
            `- [${c.verificationStatus}] ${c.claim} (${c.sourceDoc}, ${c.reference}) — ${c.supportingEvidence}`
        )
        .join('\n')}

## 6. Portfolio Implications
- Current Paper Position: ${position ? `${position.shares} shares (Cost ${position.allocatedCapital})` : 'No active paper allocation'}
- Position Guardrail Cap: ${portfolio.maxPositionPct}%

---
DISCLAIMER: SENTRIX AI outputs are for financial education and simulated paper research only. This report is not investment advice and forecasts are probabilistic estimates, not guarantees.
`;

    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SENTRIX_${activeRun.companyCode.replace(/\s+/g, '_')}_Report.md`;
    a.click();
    URL.revokeObjectURL(url);
    onToast?.('success', 'Markdown Report Exported', `${activeRun.companyCode} dossier saved.`);
  };

  const exportJson = () => {
    if (!activeRun) return;
    const blob = new Blob([JSON.stringify(activeRun, null, 2)], {
      type: 'application/json;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SENTRIX_${activeRun.companyCode.replace(/\s+/g, '_')}_Report.json`;
    a.click();
    URL.revokeObjectURL(url);
    onToast?.('success', 'JSON Dossier Exported', `${activeRun.companyCode} data saved.`);
  };

  const handlePrint = () => {
    // First, check if browser supports print
    if (typeof window === 'undefined' || !window.print) {
      onToast?.('error', 'Print Not Available', 'Your browser does not support printing.');
      return;
    }

    // Store original title
    const originalTitle = document.title;

    // Set a print-friendly title
    document.title = `SENTRIX AI Report - ${activeRun.companyCode}`;

    // Open print dialog
    window.print();

    // Restore original title after a delay
    setTimeout(() => {
      document.title = originalTitle;
    }, 1000);

    onToast?.('info', 'Print Dialog Opened', 'Use browser options to save as PDF.');
  };

  if (!activeRun || !activeRun.payload) {
    return (
      <div className="editorial-card p-10 text-center space-y-2">
        <FileText className="w-8 h-8 text-[#7D7465] mx-auto" />
        <h2 className="font-serif-editorial text-xl font-semibold text-[#252821]">
          No Research Reports Available
        </h2>
        <p className="text-sm font-support text-[#5E6157]">
          Run an analysis in the Agent Arena or Forecast Lab to generate an institutional research dossier.
        </p>
      </div>
    );
  }

  const p = activeRun.payload;
  const allCitations = [
    ...(p.bull?.citations ?? []),
    ...(p.bear?.citations ?? []),
    ...(p.risk?.citations ?? []),
  ];

  const biasColor =
    activeRun.directionalBias === 'OUTPERFORM'
      ? 'text-[#687A52]'
      : activeRun.directionalBias === 'UNDERPERFORM'
        ? 'text-[#A35241]'
        : 'text-[#252821]';

  return (
    <div className="space-y-7">
      {/* Toolbar */}
      <div className="pb-6 border-b border-[#D9D9D0] flex flex-col xl:flex-row xl:items-end xl:justify-between gap-4 print:hidden">
        <div>
          <p className="text-xs font-support uppercase tracking-[0.14em] text-[#5E6157]">
            Institutional Research Dossier · Evidence-Cited & Exportable
          </p>
          <h1 className="font-serif-editorial text-3xl sm:text-4xl font-semibold tracking-tight text-[#252821] mt-1">
            Reports & Insights
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={activeRun.id}
            onChange={(e) => setSelectedRunId(e.target.value)}
            aria-label="Select Research Dossier"
            className="px-3 py-2 rounded-[10px] bg-[#FFFFFF] border border-[#D9D9D0] text-sm font-mono text-[#252821] focus:outline-none focus:border-[#687A52]"
          >
            {researchRuns.map((r) => (
              <option key={r.id} value={r.id}>
                {r.companyCode} · {r.outperformProbability}% · {r.shockScenario}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={exportMarkdown}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-[10px] bg-[#687A52] text-[#FFFFFF] text-xs font-medium hover:bg-[#687A52]/90 transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export Markdown
          </button>

          <button
            type="button"
            onClick={exportJson}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-[10px] bg-[#FFFFFF] border border-[#D9D9D0] text-xs font-medium text-[#252821] hover:border-[#687A52]/60 transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#687A52]" />
            Export JSON
          </button>

          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-[10px] bg-[#FFFFFF] border border-[#D9D9D0] text-xs font-medium text-[#252821] hover:border-[#252821]/50 transition-colors cursor-pointer print:hidden"
          >
            <Printer className="w-3.5 h-3.5 text-[#5E6157]" />
            Print / PDF
          </button>
        </div>
      </div>

      {/* Editorial Research Broadsheet Sheet */}
      <article className="editorial-card p-6 lg:p-10 space-y-7 max-w-5xl">
        <header className="pb-6 border-b border-[#D9D9D0] flex flex-col md:flex-row md:items-end justify-between gap-5">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-wider text-[#687A52]">
              SENTRIX AI RESEARCH MEMORANDUM · {activeRun.datasetSource} · {activeRun.shockScenario}
            </p>
            <h2 className="font-serif-editorial text-2xl sm:text-3xl font-semibold text-[#252821] mt-1.5">
              {activeRun.companyCode} — Multi-Agent Investment Research Report
            </h2>
            <p className="text-xs text-[#5E6157] mt-1.5 font-mono tabular-nums">
              {company?.sectorLabel} · Generated {new Date(activeRun.createdAt).toLocaleString()}
            </p>
          </div>
          <div className="text-left md:text-right font-mono tabular-nums shrink-0">
            <span className="text-xs font-support text-[#5E6157] block">
              {activeRun.horizonWeeks}-Week Outperform Probability
            </span>
            <span className={`font-serif-editorial text-4xl font-semibold ${biasColor}`}>
              {activeRun.outperformProbability}%
            </span>
            <span className="text-xs text-[#5E6157] block mt-0.5">
              Bias: {activeRun.directionalBias} ({activeRun.confidenceLevel})
            </span>
          </div>
        </header>

        {/* Executive Summary */}
        <section className="space-y-2.5">
          <h3 className="font-serif-editorial text-xl font-semibold text-[#252821]">
            01. Executive Summary & Final Judge Thesis
          </h3>
          <p className="text-sm font-support text-[#252821] leading-relaxed">
            {p.judge.finalThesis}
          </p>
        </section>

        {/* Bull & Bear Arguments */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-5 border-t border-[#D9D9D0]">
          <div className="space-y-2.5">
            <h3 className="font-serif-editorial text-lg font-semibold text-[#687A52]">
              02. Bull Case ({p.bull.convictionScore}/100)
            </h3>
            <p className="text-sm font-support text-[#252821] leading-relaxed">{p.bull.coreThesis}</p>
            <ul className="space-y-1.5 text-xs font-support text-[#5E6157]">
              {p.bull.keyPoints.map((pt, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="text-[#687A52]">—</span>
                  <span>{pt}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="space-y-2.5">
            <h3 className="font-serif-editorial text-lg font-semibold text-[#A35241]">
              03. Bear Case ({p.bear.convictionScore}/100)
            </h3>
            <p className="text-sm font-support text-[#252821] leading-relaxed">{p.bear.coreThesis}</p>
            <ul className="space-y-1.5 text-xs font-support text-[#5E6157]">
              {p.bear.keyPoints.map((pt, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="text-[#A35241]">—</span>
                  <span>{pt}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Risk Assessment, Assumptions & Disagreements */}
        <section className="space-y-4 pt-5 border-t border-[#D9D9D0]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-serif-editorial text-lg font-semibold text-[#7D7465]">
              04. Risk & Trust Assessment ({p.risk.convictionScore}/100)
            </h3>
            <span className="text-xs font-mono text-[#687A52]">
              Trust Score: {p.trustScan?.overallTrustScore ?? 'N/A'}/100
              {p.trustScan?.injectionDetected ? ' · Prompt Injection Quarantined' : ''}
            </span>
          </div>
          <p className="text-sm font-support text-[#252821] leading-relaxed">{p.risk.coreThesis}</p>
          <ul className="space-y-1.5 text-xs font-support text-[#5E6157]">
            {p.risk.keyPoints.map((pt, i) => (
              <li key={i} className="flex items-start gap-2">
                <span className="text-[#7D7465]">—</span>
                <span>{pt}</span>
              </li>
            ))}
          </ul>

          {(p.judge.keyAssumptions.length > 0 || p.judge.riskFactors.length > 0) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-3">
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-[#252821] mb-2">
                  Key Assumptions
                </h4>
                <ul className="space-y-1.5 text-xs font-support text-[#5E6157]">
                  {p.judge.keyAssumptions.map((a, i) => (
                    <li key={i}>— {a}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-[#252821] mb-2">
                  Material Risk Factors
                </h4>
                <ul className="space-y-1.5 text-xs font-support text-[#A35241]">
                  {p.judge.riskFactors.map((rf, i) => (
                    <li key={i}>— {rf}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {p.judge.disagreementsResolved.length > 0 && (
            <div className="space-y-2.5 pt-3">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[#252821]">
                Disagreements Adjudicated by Judge Agent
              </h4>
              <div className="space-y-2.5">
                {p.judge.disagreementsResolved.map((d, i) => (
                  <div key={i} className="editorial-well p-4 text-xs space-y-1.5">
                    <p className="font-semibold text-[#252821]">{d.topic}</p>
                    <p className="font-support text-[#5E6157] leading-relaxed">{d.judgeResolution}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Evidence Citations Table */}
        <section className="space-y-3 pt-5 border-t border-[#D9D9D0]">
          <h3 className="font-serif-editorial text-lg font-semibold text-[#252821]">
            05. Traceable Evidence Citations ({allCitations.length})
          </h3>
          {allCitations.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#D9D9D0] text-[#5E6157]">
                    <th className="py-2.5 pr-4 font-medium">Claim</th>
                    <th className="py-2.5 pr-4 font-medium">Source Document</th>
                    <th className="py-2.5 pr-4 font-medium">Reference</th>
                    <th className="py-2.5 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D9D9D0]/70">
                  {allCitations.map((c, i) => (
                    <tr key={i} className="hover:bg-[#F5F3EC] transition-colors">
                      <td className="py-2.5 pr-4 text-[#252821]">{c.claim}</td>
                      <td className="py-2.5 pr-4 font-mono text-[#5E6157]">{c.sourceDoc}</td>
                      <td className="py-2.5 pr-4 font-mono text-[#7D7465]">{c.reference}</td>
                      <td
                        className={`py-2.5 font-mono font-medium ${c.verificationStatus === 'VERIFIED' ? 'text-[#687A52]' : 'text-[#A35241]'
                          }`}
                      >
                        {c.verificationStatus}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-xs font-support text-[#5E6157]">
              No itemized citations recorded on this illustrative summary.
            </p>
          )}
        </section>

        {/* Portfolio Implications */}
        <section className="space-y-2 pt-5 border-t border-[#D9D9D0]">
          <h3 className="font-serif-editorial text-lg font-semibold text-[#252821]">
            06. Paper Portfolio Implications
          </h3>
          <p className="text-sm font-support text-[#5E6157] leading-relaxed">
            {position
              ? `Current paper holding: ${position.shares} shares (${position.allocatedCapital.toLocaleString('en-IN')} allocated). Subject to single-position cap of ${portfolio.maxPositionPct}% and max drawdown alert of ${portfolio.maxDrawdownPct}%.`
              : `No active paper allocation in ${activeRun.companyCode}. Any simulated allocation must comply with your ${portfolio.maxPositionPct}% single-position limit and ${portfolio.maxSectorPct}% sector exposure cap.`}
          </p>
        </section>

        <footer className="pt-5 border-t border-[#D9D9D0] text-xs font-support text-[#5E6157] leading-relaxed">
          <span className="font-semibold text-[#252821]">Educational & Risk Disclaimer: </span>
          SENTRIX AI is an autonomous multi-agent research and paper-trading educational platform. Probability estimates are calibrated against dataset evidence and are never guaranteed investment outcomes. No real-money execution or brokerage connectivity is supported.
        </footer>
      </article>
    </div>
  );
};
