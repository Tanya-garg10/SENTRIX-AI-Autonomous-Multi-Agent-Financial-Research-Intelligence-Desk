import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CheckCircle2, Loader2, Play, Trash2 } from 'lucide-react';
import { runStreamingAnalysis } from '../lib/agentApi.ts';
import { calculateBrierScore } from '../lib/quantEngine.ts';
import type {
  CompanyDatasetRecord,
  MultiAgentAnalysisResponse,
  SavedResearchRun,
} from '../types/sentrix.ts';

interface ForecastLabViewProps {
  companies: CompanyDatasetRecord[];
  selectedCompany: CompanyDatasetRecord;
  researchRuns: SavedResearchRun[];
  onSelectCompany: (code: string) => void;
  onAnalysisComplete: (result: MultiAgentAnalysisResponse) => Promise<void>;
  onResolveOutcome: (runId: string, outcome: 0 | 1, brierScore: number) => Promise<void>;
  onDeleteRun: (runId: string) => Promise<void>;
  onRunningChange?: (running: boolean) => void;
}

const MinimalProbabilityGauge: React.FC<{
  probability: number;
  bias: 'OUTPERFORM' | 'NEUTRAL' | 'UNDERPERFORM';
}> = ({ probability, bias }) => {
  const clamped = Math.min(100, Math.max(0, probability));
  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (clamped / 100) * circumference;
  const strokeColor =
    bias === 'OUTPERFORM' ? '#687A52' : bias === 'UNDERPERFORM' ? '#A35241' : '#252821';

  return (
    <div className="relative w-36 h-36 flex items-center justify-center shrink-0">
      <svg className="w-full h-full -rotate-90" viewBox="0 0 140 140" aria-hidden="true">
        <circle
          cx="70"
          cy="70"
          r={radius}
          fill="none"
          stroke="#E8E7DF"
          strokeWidth="8"
        />
        <circle
          cx="70"
          cy="70"
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          style={{ transition: 'stroke-dashoffset 0.45s ease' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="font-serif-editorial text-3xl font-semibold text-[#252821] tabular-nums">
          {clamped}%
        </span>
        <span className="text-[10px] font-support uppercase tracking-wider text-[#5E6157] mt-0.5">
          Outperform
        </span>
      </div>
    </div>
  );
};

export const ForecastLabView: React.FC<ForecastLabViewProps> = ({
  companies,
  selectedCompany,
  researchRuns,
  onSelectCompany,
  onAnalysisComplete,
  onResolveOutcome,
  onDeleteRun,
  onRunningChange,
}) => {
  const [horizonWeeks, setHorizonWeeks] = useState(4);
  const [generating, setGenerating] = useState(false);
  const [progressMsg, setProgressMsg] = useState('');
  const [mutatingId, setMutatingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedRunId, setSelectedRunId] = useState<string>(researchRuns[0]?.id ?? '');
  const prevTopRunIdRef = useRef<string>(researchRuns[0]?.id ?? '');

  useEffect(() => {
    const newestId = researchRuns[0]?.id ?? '';
    if (newestId && newestId !== prevTopRunIdRef.current) {
      setSelectedRunId(newestId);
      prevTopRunIdRef.current = newestId;
    }
  }, [researchRuns]);

  const activeRun =
    researchRuns.find((r) => r.id === selectedRunId) || researchRuns[0] || null;

  const resolvedRuns = useMemo(
    () => researchRuns.filter((r) => r.status === 'RESOLVED' && typeof r.brierScore === 'number'),
    [researchRuns]
  );

  const avgBrierScore = useMemo(() => {
    if (resolvedRuns.length === 0) return null;
    const total = resolvedRuns.reduce((sum, r) => sum + (r.brierScore ?? 0), 0);
    return Number((total / resolvedRuns.length).toFixed(4));
  }, [resolvedRuns]);

  const brierChartData = resolvedRuns.map((r) => ({
    label: `${r.companyCode.replace('Company ', '')} (${r.horizonWeeks}W)`,
    brier: r.brierScore ?? 0,
    prob: r.outperformProbability,
  }));

  const trajectoryData = useMemo(
    () =>
      [...researchRuns]
        .slice(0, 12)
        .reverse()
        .map((r, i) => ({
          idx: `${r.companyCode.replace('Company ', '')} #${i + 1}`,
          prob: r.outperformProbability,
        })),
    [researchRuns]
  );

  const confidenceBuckets = [
    {
      bucket: 'High (>65%)',
      count: researchRuns.filter((r) => r.outperformProbability >= 65).length,
      color: '#687A52',
    },
    {
      bucket: 'Constructive (52-64%)',
      count: researchRuns.filter((r) => r.outperformProbability >= 52 && r.outperformProbability < 65).length,
      color: '#252821',
    },
    {
      bucket: 'Neutral (45-51%)',
      count: researchRuns.filter((r) => r.outperformProbability >= 45 && r.outperformProbability < 52).length,
      color: '#A69D8C',
    },
    {
      bucket: 'Underperform (<45%)',
      count: researchRuns.filter((r) => r.outperformProbability < 45).length,
      color: '#A35241',
    },
  ];

  const handleGenerateForecast = async () => {
    setGenerating(true);
    onRunningChange?.(true);
    setErrorMsg(null);
    setProgressMsg('Launching Trust Screening & Specialist Perspectives...');
    try {
      const result = await runStreamingAnalysis(
        selectedCompany,
        horizonWeeks,
        undefined,
        (_st, msg) => setProgressMsg(msg)
      );
      await onAnalysisComplete(result);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Forecast generation failed.');
    } finally {
      setGenerating(false);
      onRunningChange?.(false);
      setProgressMsg('');
    }
  };

  const handleResolveClick = async (run: SavedResearchRun, outcome: 0 | 1) => {
    setMutatingId(run.id);
    setErrorMsg(null);
    try {
      const brier = calculateBrierScore(run.outperformProbability, outcome);
      await onResolveOutcome(run.id, outcome, brier);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to resolve forecast outcome.');
    } finally {
      setMutatingId(null);
    }
  };

  const handleDeleteClick = async (runId: string) => {
    setMutatingId(runId);
    setErrorMsg(null);
    try {
      await onDeleteRun(runId);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to delete forecast.');
    } finally {
      setMutatingId(null);
    }
  };

  return (
    <div className="space-y-7">
      {/* Editorial Header */}
      <div className="pb-6 border-b border-[#D9D9D0] flex flex-col xl:flex-row xl:items-end xl:justify-between gap-4">
        <div>
          <p className="text-xs font-support uppercase tracking-[0.14em] text-[#5E6157]">
            Probability Calibration & Brier Evaluation · Educational Research
          </p>
          <h1 className="font-serif-editorial text-3xl sm:text-4xl font-semibold tracking-tight text-[#252821] mt-1">
            Forecast Lab
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={selectedCompany.code}
            onChange={(e) => onSelectCompany(e.target.value)}
            disabled={generating}
            aria-label="Select Target Issuer"
            className="px-3 py-2 rounded-[10px] bg-[#FFFFFF] border border-[#D9D9D0] text-sm font-mono text-[#252821] focus:outline-none focus:border-[#687A52]"
          >
            {companies.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 p-1 rounded-[10px] bg-[#E8E7DF] border border-[#D9D9D0]">
            {[2, 4, 8, 12].map((w) => (
              <button
                key={w}
                type="button"
                disabled={generating}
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
            onClick={handleGenerateForecast}
            disabled={generating}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-[10px] bg-[#687A52] text-[#FFFFFF] text-sm font-medium hover:bg-[#687A52]/90 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
            {generating ? 'Synthesizing Forecast...' : 'Generate Calibrated Forecast'}
          </button>
        </div>
      </div>

      {generating && progressMsg && (
        <div className="editorial-card px-4 py-3 border-[#687A52]/45 text-xs font-mono text-[#687A52] flex items-center gap-2">
          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
          <span>{progressMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="editorial-card p-4 border-[#A35241]/50 text-sm text-[#A35241]">
          {errorMsg}
        </div>
      )}

      {/* Calibration Summary KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="editorial-card p-5">
          <p className="text-xs font-support text-[#5E6157]">Total Stored Forecasts</p>
          <p className="font-serif-editorial text-4xl font-semibold text-[#252821] mt-2 tabular-nums">
            {researchRuns.length}
          </p>
          <p className="text-xs font-support text-[#5E6157] mt-1.5">
            {resolvedRuns.length} resolved against actual outcomes
          </p>
        </div>

        <div className="editorial-card p-5">
          <p className="text-xs font-support text-[#5E6157]">Mean Brier Calibration Score</p>
          <p className="font-serif-editorial text-4xl font-semibold text-[#687A52] mt-2 tabular-nums">
            {avgBrierScore !== null ? avgBrierScore.toFixed(4) : '—'}
          </p>
          <p className="text-xs font-support text-[#5E6157] mt-1.5">
            0.0000 = perfect calibration · 0.2500 = coin-flip baseline
          </p>
        </div>

        <div className="editorial-card p-5">
          <p className="text-xs font-support text-[#5E6157]">Demo vs. Live Separation</p>
          <p className="text-xs font-support text-[#252821] mt-3 leading-relaxed">
            Illustrative calibration examples are labeled{' '}
            <span className="font-mono text-[#7D7465]">ILLUSTRATIVE_EXAMPLE</span> and kept distinct from live runs.
          </p>
        </div>
      </div>

      {/* Main Forecast Analytics Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="editorial-card p-6 xl:col-span-7 space-y-5">
          {activeRun ? (
            <>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5 pb-5 border-b border-[#D9D9D0]">
                <div className="flex items-center gap-5">
                  <MinimalProbabilityGauge
                    probability={activeRun.outperformProbability}
                    bias={activeRun.directionalBias}
                  />
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                      <span className="text-[#252821] font-semibold">{activeRun.companyCode}</span>
                      <span className="text-[#A69D8C]">·</span>
                      <span className="text-[#5E6157]">{activeRun.horizonWeeks}W Horizon</span>
                      <span className="text-[#A69D8C]">·</span>
                      <span
                        className={
                          activeRun.shockScenario === 'ILLUSTRATIVE_EXAMPLE'
                            ? 'text-[#7D7465]'
                            : 'text-[#687A52]'
                        }
                      >
                        {activeRun.shockScenario === 'ILLUSTRATIVE_EXAMPLE'
                          ? 'ILLUSTRATIVE DEMO'
                          : activeRun.isShockSimulation
                          ? `SHOCK (${activeRun.shockScenario})`
                          : 'LIVE MODEL RUN'}
                      </span>
                    </div>
                    <h2 className="font-serif-editorial text-2xl font-semibold text-[#252821]">
                      Directional View:{' '}
                      <span
                        className={
                          activeRun.directionalBias === 'OUTPERFORM'
                            ? 'text-[#687A52]'
                            : activeRun.directionalBias === 'UNDERPERFORM'
                            ? 'text-[#A35241]'
                            : 'text-[#252821]'
                        }
                      >
                        {activeRun.directionalBias}
                      </span>
                    </h2>
                    <p className="text-xs font-mono text-[#5E6157] tabular-nums">
                      Alternative Outcome: {activeRun.alternativeProbability}% · Confidence:{' '}
                      {activeRun.confidenceLevel}
                    </p>
                  </div>
                </div>

                {activeRun.status === 'RESOLVED' ? (
                  <div className="text-left sm:text-right font-mono shrink-0">
                    <span className="inline-flex items-center gap-1.5 text-xs text-[#687A52]">
                      <CheckCircle2 className="w-4 h-4" />
                      {activeRun.revealedOutcome === 1 ? 'Outperformed (1)' : 'Underperformed (0)'}
                    </span>
                    <span className="block text-sm font-semibold text-[#252821] tabular-nums mt-0.5">
                      Brier Score: {activeRun.brierScore?.toFixed(4)}
                    </span>
                  </div>
                ) : (
                  <div className="flex flex-wrap sm:flex-col gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={mutatingId === activeRun.id}
                      onClick={() => handleResolveClick(activeRun, 1)}
                      className="px-3 py-1.5 rounded-[10px] bg-[#687A52]/12 border border-[#687A52]/35 text-xs font-mono text-[#687A52] hover:bg-[#687A52]/20 disabled:opacity-50 cursor-pointer"
                    >
                      Reveal: Outperformed (1)
                    </button>
                    <button
                      type="button"
                      disabled={mutatingId === activeRun.id}
                      onClick={() => handleResolveClick(activeRun, 0)}
                      className="px-3 py-1.5 rounded-[10px] bg-[#A35241]/10 border border-[#A35241]/35 text-xs font-mono text-[#A35241] hover:bg-[#A35241]/20 disabled:opacity-50 cursor-pointer"
                    >
                      Reveal: Underperformed (0)
                    </button>
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <span className="text-[11px] font-support uppercase tracking-wider text-[#5E6157]">
                  Thesis Summary
                </span>
                <p className="text-sm font-support text-[#252821] leading-relaxed">
                  {activeRun.summaryThesis}
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-[#D9D9D0]">
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#252821] mb-2">
                    Key Assumptions
                  </h3>
                  <ul className="space-y-1.5 text-xs font-support text-[#5E6157]">
                    {(activeRun.payload?.judge?.keyAssumptions ?? []).map((a, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="text-[#687A52]">—</span>
                        <span>{a}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#252821] mb-2">
                    Risk Factors
                  </h3>
                  <ul className="space-y-1.5 text-xs font-support text-[#A35241]">
                    {(activeRun.payload?.judge?.riskFactors ?? []).map((rf, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span>—</span>
                        <span>{rf}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </>
          ) : (
            <p className="text-sm text-[#5E6157] py-10 text-center">
              No forecasts recorded yet. Generate a calibrated forecast above.
            </p>
          )}
        </div>

        {/* Right Column: Thin-line Trajectory + Brier Chart + Distribution */}
        <div className="xl:col-span-5 space-y-5">
          <div className="editorial-card p-5">
            <h3 className="font-serif-editorial text-lg font-semibold text-[#252821]">
              Thin-Line Probability Sequence
            </h3>
            <p className="text-[11px] font-support text-[#5E6157] mb-3">
              Outperform probability across recent verdicts
            </p>
            <div className="h-36 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trajectoryData} margin={{ top: 6, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid stroke="#D9D9D0" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="idx" stroke="#5E6157" fontSize={10} tickLine={false} axisLine={false} />
                  <YAxis stroke="#5E6157" fontSize={10} domain={[0, 100]} tickLine={false} axisLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      border: '1px solid #D9D9D0',
                      borderRadius: '10px',
                      fontSize: '12px',
                      color: '#252821',
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="prob"
                    stroke="#687A52"
                    strokeWidth={1.75}
                    dot={{ r: 3, fill: '#687A52', stroke: '#FFFFFF', strokeWidth: 1.5 }}
                    name="Outperform %"
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="editorial-card p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <h3 className="font-serif-editorial text-base font-semibold text-[#252821]">
                Brier Calibration
              </h3>
              <p className="text-[11px] font-support text-[#5E6157] mb-2">Lower is sharper</p>
              <div className="h-36 w-full">
                {brierChartData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={brierChartData} margin={{ top: 6, right: 6, left: -20, bottom: 0 }}>
                      <CartesianGrid stroke="#D9D9D0" strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="label" stroke="#5E6157" fontSize={9} tickLine={false} axisLine={false} />
                      <YAxis stroke="#5E6157" fontSize={9} domain={[0, 0.5]} tickLine={false} axisLine={false} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#FFFFFF',
                          border: '1px solid #D9D9D0',
                          borderRadius: '10px',
                          fontSize: '11px',
                          color: '#252821',
                        }}
                      />
                      <Bar dataKey="brier" name="Brier" radius={[3, 3, 0, 0]}>
                        {brierChartData.map((d, i) => (
                          <Cell key={i} fill={d.brier <= 0.2 ? '#687A52' : '#A69D8C'} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-xs text-[#5E6157]">
                    Resolve an outcome to plot.
                  </div>
                )}
              </div>
            </div>

            <div>
              <h3 className="font-serif-editorial text-base font-semibold text-[#252821]">
                Conviction Buckets
              </h3>
              <p className="text-[11px] font-support text-[#5E6157] mb-2">Distribution of odds</p>
              <div className="h-36 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={confidenceBuckets}
                    layout="vertical"
                    margin={{ top: 2, right: 8, left: 4, bottom: 2 }}
                  >
                    <XAxis type="number" allowDecimals={false} hide />
                    <YAxis
                      type="category"
                      dataKey="bucket"
                      stroke="#5E6157"
                      fontSize={9}
                      width={96}
                      tickLine={false}
                      axisLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        border: '1px solid #D9D9D0',
                        borderRadius: '10px',
                        fontSize: '11px',
                        color: '#252821',
                      }}
                    />
                    <Bar dataKey="count" radius={[0, 3, 3, 0]} barSize={12}>
                      {confidenceBuckets.map((b) => (
                        <Cell key={b.bucket} fill={b.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Forecast History Table */}
      <div className="editorial-card p-6">
        <h3 className="font-serif-editorial text-xl font-semibold text-[#252821] mb-3">
          Forecast History Ledger
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-[#D9D9D0] text-xs text-[#5E6157]">
                <th className="py-2.5 pr-4 font-medium">Company</th>
                <th className="py-2.5 pr-4 font-medium">Horizon</th>
                <th className="py-2.5 pr-4 font-medium text-right">Outperform %</th>
                <th className="py-2.5 pr-4 font-medium text-right">Alt %</th>
                <th className="py-2.5 pr-4 font-medium">Classification</th>
                <th className="py-2.5 pr-4 font-medium">Status</th>
                <th className="py-2.5 pr-4 font-medium text-right">Brier</th>
                <th className="py-2.5 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D9D9D0]/70">
              {researchRuns.map((run) => (
                <tr
                  key={run.id}
                  onClick={() => setSelectedRunId(run.id)}
                  className={`cursor-pointer transition-colors ${
                    activeRun?.id === run.id ? 'bg-[#687A52]/10' : 'hover:bg-[#F5F3EC]'
                  }`}
                >
                  <td className="py-2.5 pr-4 font-mono text-[#252821] whitespace-nowrap">
                    {run.companyCode}
                  </td>
                  <td className="py-2.5 pr-4 font-mono text-[#5E6157] tabular-nums">
                    {run.horizonWeeks}W
                  </td>
                  <td className="py-2.5 pr-4 font-mono text-right text-[#687A52] font-medium tabular-nums">
                    {run.outperformProbability}%
                  </td>
                  <td className="py-2.5 pr-4 font-mono text-right text-[#5E6157] tabular-nums">
                    {run.alternativeProbability}%
                  </td>
                  <td className="py-2.5 pr-4 text-xs font-mono text-[#5E6157]">
                    {run.shockScenario === 'ILLUSTRATIVE_EXAMPLE'
                      ? 'ILLUSTRATIVE (DEMO)'
                      : run.shockScenario}
                  </td>
                  <td className="py-2.5 pr-4 text-xs font-mono">
                    <span className={run.status === 'RESOLVED' ? 'text-[#687A52]' : 'text-[#252821]'}>
                      {run.status}
                    </span>
                  </td>
                  <td className="py-2.5 pr-4 font-mono text-right tabular-nums">
                    {typeof run.brierScore === 'number' ? run.brierScore.toFixed(4) : '—'}
                  </td>
                  <td className="py-2.5 text-right">
                    {!run.id.startsWith('demo_') && (
                      <button
                        type="button"
                        disabled={mutatingId === run.id}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteClick(run.id);
                        }}
                        aria-label="Delete forecast"
                        className="p-1.5 text-[#5E6157] hover:text-[#A35241] disabled:opacity-50 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
