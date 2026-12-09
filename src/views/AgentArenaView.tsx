import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileText,
  Loader2,
  Play,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { AgentEmblem } from '../components/AgentEmblem.tsx';
import { SkeletonRows } from '../components/SkeletonLoader.tsx';
import { runStreamingAnalysis, type AgentStage } from '../lib/agentApi.ts';
import type {
  AgentReport,
  CompanyDatasetRecord,
  MultiAgentAnalysisResponse,
  NavSection,
} from '../types/sentrix.ts';

interface AgentArenaViewProps {
  companies: CompanyDatasetRecord[];
  selectedCompany: CompanyDatasetRecord;
  defaultHorizonWeeks: number;
  latestAnalysis: MultiAgentAnalysisResponse | null;
  onSelectCompany: (code: string) => void;
  onAnalysisComplete: (result: MultiAgentAnalysisResponse) => Promise<void>;
  onRunningChange?: (running: boolean) => void;
  onNavigate: (section: NavSection) => void;
}

export const AgentArenaView: React.FC<AgentArenaViewProps> = ({
  companies,
  selectedCompany,
  defaultHorizonWeeks,
  latestAnalysis,
  onSelectCompany,
  onAnalysisComplete,
  onRunningChange,
  onNavigate,
}) => {
  const [horizonWeeks, setHorizonWeeks] = useState<number>(defaultHorizonWeeks || 4);
  const [running, setRunning] = useState(false);
  const [stage, setStage] = useState<AgentStage | null>(null);
  const [stageMessage, setStageMessage] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [expandedAgent, setExpandedAgent] = useState<'BULL' | 'BEAR' | 'RISK' | null>(null);

  useEffect(() => {
    setHorizonWeeks(defaultHorizonWeeks || 4);
  }, [defaultHorizonWeeks]);

  useEffect(() => {
    if (!running) {
      setStage(null);
      setStageMessage('');
      setErrorMsg(null);
      setExpandedAgent(null);
    }
  }, [selectedCompany.code, running]);

  const activeAnalysis =
    latestAnalysis && latestAnalysis.companyCode === selectedCompany.code
      ? latestAnalysis
      : null;

  const handleRunArena = async () => {
    setRunning(true);
    onRunningChange?.(true);
    setErrorMsg(null);
    setStage('TRUST');
    setStageMessage('Screening dataset passages & isolating untrusted inputs...');

    try {
      const result = await runStreamingAnalysis(
        selectedCompany,
        horizonWeeks,
        undefined,
        (nextStage, msg) => {
          setStage(nextStage);
          setStageMessage(msg);
        }
      );
      await onAnalysisComplete(result);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Agent Arena execution failed.');
    } finally {
      setRunning(false);
      onRunningChange?.(false);
    }
  };

  const pipelineStepIndex =
    stage === 'TRUST'
      ? 1
      : stage === 'AGENTS'
      ? 2
      : stage === 'JUDGE'
      ? 3
      : stage === 'COMPLETE' || activeAnalysis
      ? 4
      : 0;

  const editorialTimeline = [
    { step: 1, index: '01', title: 'Trust Screening', note: 'Verify filings & quarantine noise' },
    { step: 2, index: '02', title: 'Independent Theses', note: 'Bull, Bear & Risk briefs' },
    { step: 3, index: '03', title: 'Cross-Examination', note: 'Adversarial clash on assumptions' },
    { step: 4, index: '04', title: 'Judge Adjudication', note: 'Calibrated probability verdict' },
  ];

  const renderAgentCard = (
    role: 'BULL' | 'BEAR' | 'RISK',
    title: string,
    mandate: string,
    report?: AgentReport
  ) => {
    const isWorking = running && (stage === 'AGENTS' || stage === 'TRUST');
    const accent =
      role === 'BULL'
        ? {
            text: 'text-[#687A52]',
            bar: 'bg-[#687A52]',
            borderActive: 'border-[#687A52]',
            label: 'Bull Perspective · Muted Olive',
          }
        : role === 'BEAR'
        ? {
            text: 'text-[#A35241]',
            bar: 'bg-[#A35241]',
            borderActive: 'border-[#A35241]',
            label: 'Bear Perspective · Muted Terracotta',
          }
        : {
            text: 'text-[#7D7465]',
            bar: 'bg-[#A69D8C]',
            borderActive: 'border-[#A69D8C]',
            label: 'Risk Perspective · Warm Taupe',
          };
    const isExpanded = expandedAgent === role;

    return (
      <motion.div
        initial={{ opacity: 0.94, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.18 }}
        className={`editorial-card p-6 flex flex-col justify-between space-y-5 transition-colors ${
          isWorking ? accent.borderActive : ''
        }`}
      >
        <div className="space-y-4">
          {/* Refined Editorial Agent Identity Header */}
          <div className="flex items-start justify-between gap-3 pb-4 border-b border-[#D9D9D0]">
            <div className="flex items-center gap-3 min-w-0">
              <AgentEmblem role={role} active={isWorking || Boolean(report)} />
              <div className="min-w-0">
                <span className={`text-[11px] font-support block ${accent.text}`}>
                  {accent.label}
                </span>
                <h3 className="font-serif-editorial text-xl font-semibold text-[#252821] truncate">
                  {title}
                </h3>
                <p className="text-xs font-support text-[#5E6157] truncate">{mandate}</p>
              </div>
            </div>

            {report && (
              <div className="text-right shrink-0">
                <span className={`font-serif-editorial text-2xl font-semibold tabular-nums ${accent.text}`}>
                  {report.convictionScore}
                </span>
                <span className="block text-[10px] font-mono text-[#5E6157]">
                  {report.confidenceLevel}
                </span>
              </div>
            )}
          </div>

          {/* Evidence & Status Summary Line */}
          <div className="flex items-center justify-between text-xs font-support text-[#5E6157]">
            <span>
              Status:{' '}
              <span className={isWorking ? 'text-[#687A52] font-medium' : 'text-[#252821]'}>
                {isWorking ? 'Drafting brief...' : report ? 'Submitted' : 'Standby'}
              </span>
            </span>
            <span className="font-mono text-[#252821] tabular-nums">
              {report ? `${report.citations.length} Citations` : '0 Citations'}
            </span>
          </div>

          {isWorking && !report && (
            <div className="py-2 space-y-2">
              <div className="flex items-center gap-2 text-xs text-[#687A52]">
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                <span>Reviewing filings, price action & risk constraints...</span>
              </div>
              <SkeletonRows rows={4} />
            </div>
          )}

          {!isWorking && !report && (
            <div className="py-5 text-xs font-support text-[#5E6157] leading-relaxed">
              Ready to evaluate {selectedCompany.code}. Run Multi-Agent Synthesis to prepare {title} arguments and traceable citations.
            </div>
          )}

          {report && (
            <div className="space-y-3.5">
              <div>
                <p className={`text-xs font-semibold ${accent.text}`}>{report.stanceTitle}</p>
                <p className="text-sm font-support text-[#252821] mt-1.5 leading-relaxed">
                  {report.coreThesis}
                </p>
              </div>

              {/* Restrained Conviction Rule */}
              <div className="space-y-1">
                <div className="flex justify-between text-[11px] font-mono text-[#5E6157] tabular-nums">
                  <span>Conviction</span>
                  <span>{report.convictionScore}/100</span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[#E8E7DF] overflow-hidden">
                  <div
                    className={`h-full ${accent.bar} transition-all duration-300`}
                    style={{ width: `${Math.min(100, Math.max(0, report.convictionScore))}%` }}
                  />
                </div>
              </div>

              <ul className="space-y-2 text-xs font-support text-[#5E6157] pt-1">
                {report.keyPoints.map((pt, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="text-[#A69D8C] select-none">—</span>
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Expandable Citations */}
        {report && report.citations.length > 0 && (
          <div className="pt-3 border-t border-[#D9D9D0] space-y-2.5">
            <button
              type="button"
              onClick={() => setExpandedAgent(isExpanded ? null : role)}
              className="w-full flex items-center justify-between text-xs font-medium text-[#687A52] hover:underline cursor-pointer"
            >
              <span>
                {isExpanded
                  ? `Hide Citations (${report.citations.length})`
                  : `Inspect Citations (${report.citations.length})`}
              </span>
              {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
            {isExpanded && (
              <div className="space-y-2">
                {report.citations.map((c, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-[10px] bg-[#F5F3EC] border border-[#D9D9D0] text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                      <span className="text-[#252821] truncate">
                        {c.sourceDoc} · {c.reference}
                      </span>
                      <span
                        className={
                          c.verificationStatus === 'VERIFIED' ? 'text-[#687A52]' : 'text-[#A35241]'
                        }
                      >
                        {c.verificationStatus}
                      </span>
                    </div>
                    <p className="text-[#252821] font-medium">{c.claim}</p>
                    <p className="font-support text-[#5E6157] leading-relaxed">{c.supportingEvidence}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </motion.div>
    );
  };

  return (
    <div className="space-y-7">
      {/* Editorial Header & Controls */}
      <div className="pb-6 border-b border-[#D9D9D0] flex flex-col xl:flex-row xl:items-end xl:justify-between gap-4">
        <div>
          <p className="text-xs font-support uppercase tracking-[0.14em] text-[#5E6157]">
            Independent Multi-Agent Deliberation · Cited & Adjudicated
          </p>
          <h1 className="font-serif-editorial text-3xl sm:text-4xl font-semibold tracking-tight text-[#252821] mt-1">
            Agent Arena
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={selectedCompany.code}
            onChange={(e) => onSelectCompany(e.target.value)}
            disabled={running}
            aria-label="Select Target Issuer"
            className="px-3 py-2 rounded-[10px] bg-[#FFFFFF] border border-[#D9D9D0] text-sm font-mono text-[#252821] focus:outline-none focus:border-[#687A52]"
          >
            {companies.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} · {c.sectorLabel}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 p-1 rounded-[10px] bg-[#E8E7DF] border border-[#D9D9D0]">
            {[2, 4, 8, 12].map((w) => (
              <button
                key={w}
                type="button"
                disabled={running}
                onClick={() => setHorizonWeeks(w)}
                className={`px-2.5 py-1 rounded-[8px] text-xs font-mono transition-colors cursor-pointer ${
                  horizonWeeks === w
                    ? 'bg-[#FFFFFF] text-[#252821] font-semibold shadow-2xs'
                    : 'text-[#5E6157] hover:text-[#252821]'
                }`}
              >
                {w}W
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleRunArena}
            disabled={running}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-[10px] bg-[#687A52] text-[#FFFFFF] text-sm font-medium hover:bg-[#687A52]/90 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {running ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
            {running ? 'Running Deliberation...' : 'Run Multi-Agent Synthesis'}
          </button>
        </div>
      </div>

      {/* Editorial Debate Timeline */}
      <div className="editorial-card p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 text-xs">
            {running ? (
              <Loader2 className="w-4 h-4 text-[#687A52] animate-spin shrink-0" />
            ) : activeAnalysis ? (
              <CheckCircle2 className="w-4 h-4 text-[#687A52] shrink-0" />
            ) : null}
            <span className="font-medium text-[#252821]">
              {running
                ? stageMessage
                : activeAnalysis
                ? `Deliberation complete for ${activeAnalysis.companyCode} · ${activeAnalysis.judge.horizonWeeks}-week horizon`
                : `Deliberation sequence prepared for ${selectedCompany.code} (${horizonWeeks}-week horizon)`}
            </span>
          </div>
          <span className="font-mono text-[11px] text-[#5E6157]">
            Stage {pipelineStepIndex} of 4
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-[#D9D9D0]">
          {editorialTimeline.map((node) => {
            const completed = pipelineStepIndex >= node.step;
            const current =
              (stage === 'TRUST' && node.step === 1) ||
              (stage === 'AGENTS' && (node.step === 2 || node.step === 3)) ||
              (stage === 'JUDGE' && node.step === 4);

            return (
              <div
                key={node.step}
                className={`p-3.5 rounded-[10px] border transition-colors ${
                  current
                    ? 'bg-[#687A52]/10 border-[#687A52]'
                    : completed
                    ? 'bg-[#F5F3EC] border-[#D9D9D0]'
                    : 'bg-[#FFFFFF] border-[#D9D9D0]/70 opacity-70'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className={current || completed ? 'text-[#687A52] font-semibold' : 'text-[#A69D8C]'}>
                    {node.index}.
                  </span>
                  <span className="text-[11px] font-support text-[#5E6157]">
                    {current ? 'Active' : completed ? 'Complete' : 'Pending'}
                  </span>
                </div>
                <p className="text-sm font-medium text-[#252821] mt-1">{node.title}</p>
                <p className="text-[11px] font-support text-[#5E6157] mt-0.5">{node.note}</p>
              </div>
            );
          })}
        </div>
      </div>

      {errorMsg && (
        <div className="editorial-card p-4 border-[#A35241]/50 text-sm text-[#A35241]">
          {errorMsg}
        </div>
      )}

      {/* Three Specialist Perspectives */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {renderAgentCard(
          'BULL',
          'Bull Agent',
          'Growth Catalysts & Constructive Signals',
          activeAnalysis?.bull
        )}
        {renderAgentCard(
          'BEAR',
          'Bear Agent',
          'Downside Risks & Counter-Arguments',
          activeAnalysis?.bear
        )}
        {renderAgentCard(
          'RISK',
          'Risk Agent',
          'Volatility, Concentration & Manipulation',
          activeAnalysis?.risk
        )}
      </div>

      {/* Judge Agent Verdict (Charcoal Identity) */}
      {activeAnalysis && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          <div className="editorial-card p-6 xl:col-span-8 space-y-5 border-[#252821]/30">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#D9D9D0]">
              <div className="flex items-center gap-3.5">
                <AgentEmblem role="JUDGE" active />
                <div>
                  <span className="text-[11px] font-support text-[#5E6157] block">
                    Judge Agent · Charcoal Adjudication
                  </span>
                  <h2 className="font-serif-editorial text-2xl font-semibold text-[#252821]">
                    Final Verdict & Calibrated Odds
                  </h2>
                  <p className="text-xs text-[#5E6157] font-mono tabular-nums mt-0.5">
                    {activeAnalysis.companyCode} · {activeAnalysis.judge.horizonWeeks}W Horizon ·{' '}
                    {activeAnalysis.judge.verifiedClaimsCount} Verified /{' '}
                    {activeAnalysis.judge.rejectedClaimsCount} Rejected
                  </p>
                </div>
              </div>

              <div className="text-left sm:text-right shrink-0">
                <span className="font-serif-editorial text-4xl font-semibold text-[#252821] tabular-nums">
                  {activeAnalysis.judge.outperformProbability}%
                </span>
                <span className="block text-[11px] font-mono text-[#687A52]">
                  {activeAnalysis.judge.directionalBias} ({activeAnalysis.judge.confidenceLevel})
                </span>
              </div>
            </div>

            {/* Split Probability Bar */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-mono tabular-nums">
                <span className="text-[#687A52] font-medium">
                  Outperform Index: {activeAnalysis.judge.outperformProbability}%
                </span>
                <span className="text-[#A35241] font-medium">
                  Alternative Outcome: {activeAnalysis.judge.alternativeProbability}%
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-[#E8E7DF] overflow-hidden flex">
                <div
                  className="bg-[#687A52] h-full transition-all duration-300"
                  style={{ width: `${activeAnalysis.judge.outperformProbability}%` }}
                />
                <div
                  className="bg-[#A35241]/85 h-full transition-all duration-300"
                  style={{ width: `${activeAnalysis.judge.alternativeProbability}%` }}
                />
              </div>
            </div>

            <div className="space-y-2 pt-2">
              <p className="text-sm font-semibold text-[#687A52]">
                {activeAnalysis.judge.verdictSummary}
              </p>
              <p className="text-sm font-support text-[#252821] leading-relaxed">
                {activeAnalysis.judge.finalThesis}
              </p>
            </div>

            {/* Disagreement Matrix */}
            {activeAnalysis.judge.disagreementsResolved.length > 0 && (
              <div className="space-y-3 pt-4 border-t border-[#D9D9D0]">
                <h3 className="font-serif-editorial text-lg font-semibold text-[#252821]">
                  Adversarial Disagreements Resolved
                </h3>
                <div className="space-y-3">
                  {activeAnalysis.judge.disagreementsResolved.map((d, i) => (
                    <div
                      key={i}
                      className="p-4 rounded-[10px] bg-[#F5F3EC] border border-[#D9D9D0] space-y-2 text-xs"
                    >
                      <p className="font-semibold text-[#252821]">{d.topic}</p>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 font-support text-[#5E6157]">
                        <p>
                          <span className="text-[#687A52] font-semibold">Bull: </span>
                          {d.bullView}
                        </p>
                        <p>
                          <span className="text-[#A35241] font-semibold">Bear / Risk: </span>
                          {d.bearOrRiskView}
                        </p>
                      </div>
                      <p className="text-[#252821] pt-2 border-t border-[#D9D9D0]">
                        <span className="font-semibold">Judge Resolution: </span>
                        {d.judgeResolution}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => onNavigate('reports')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-[10px] bg-[#252821] text-[#FFFFFF] text-xs font-medium hover:bg-[#252821]/90 transition-colors cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" />
                Open Research Publication
              </button>
              <button
                type="button"
                onClick={() => onNavigate('forecast')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-[10px] bg-[#FFFFFF] border border-[#D9D9D0] text-xs font-medium text-[#252821] hover:border-[#687A52] transition-colors cursor-pointer"
              >
                Track in Forecast Lab
              </button>
            </div>
          </div>

          {/* Right Column: Trust Gate, Assumptions, Risk Factors */}
          <div className="editorial-card p-6 xl:col-span-4 space-y-5">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-serif-editorial text-lg font-semibold text-[#252821]">
                  Trust Screening
                </h3>
                <span
                  className={`font-mono text-xs font-semibold inline-flex items-center gap-1 ${
                    activeAnalysis.trustScan.injectionDetected
                      ? 'text-[#A35241]'
                      : 'text-[#687A52]'
                  }`}
                >
                  {activeAnalysis.trustScan.injectionDetected ? (
                    <ShieldAlert className="w-3.5 h-3.5" />
                  ) : (
                    <ShieldCheck className="w-3.5 h-3.5" />
                  )}
                  {activeAnalysis.trustScan.overallTrustScore}/100
                </span>
              </div>
              <p className="text-xs font-support text-[#5E6157] leading-relaxed">
                {activeAnalysis.trustScan.injectionDetected
                  ? 'Prompt injection attempt detected and quarantined prior to synthesis.'
                  : 'All dataset passages screened; untrusted claims isolated from verified filings.'}
              </p>
            </div>

            <div className="space-y-2 pt-4 border-t border-[#D9D9D0]">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#252821]">
                Key Assumptions
              </h3>
              <ul className="space-y-1.5 text-xs font-support text-[#5E6157]">
                {activeAnalysis.judge.keyAssumptions.map((a, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="text-[#687A52]">—</span>
                    <span>{a}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-2 pt-4 border-t border-[#D9D9D0]">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#252821]">
                Material Risk Factors
              </h3>
              <ul className="space-y-1.5 text-xs font-support text-[#A35241]">
                {activeAnalysis.judge.riskFactors.map((r, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span>—</span>
                    <span>{r}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
