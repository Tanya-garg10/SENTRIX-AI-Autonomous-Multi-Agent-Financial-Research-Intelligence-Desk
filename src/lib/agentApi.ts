import { parseSseBuffer } from './sse.ts';
import type {
  CompanyDatasetRecord,
  MultiAgentAnalysisResponse,
  ShockScenarioInput,
  TrustItemAudit,
} from '../types/sentrix.ts';

export type AgentStage = 'TRUST' | 'AGENTS' | 'JUDGE' | 'COMPLETE';

export async function runStreamingAnalysis(
  company: CompanyDatasetRecord,
  horizonWeeks: number,
  shock: ShockScenarioInput | undefined,
  onProgress: (stage: AgentStage, message: string) => void
): Promise<MultiAgentAnalysisResponse> {
  const response = await fetch('/api/agents/analyze-stream', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ company, horizonWeeks, shock }),
  });

  if (!response.ok || !response.body) {
    const text = await response.text();
    let msg = text;
    try {
      const parsed = JSON.parse(text) as { error?: string };
      if (parsed?.error) msg = parsed.error;
    } catch {
      // keep raw text
    }
    throw new Error(msg || `Analysis request failed with status ${response.status}`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let finalResult: MultiAgentAnalysisResponse | null = null;
  let streamError: string | null = null;

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const { events, rest } = parseSseBuffer(buffer);
    buffer = rest;

    for (const { event: eventType, data: dataStr } of events) {
      let parsed: unknown;
      try {
        parsed = JSON.parse(dataStr);
      } catch {
        continue;
      }
      const payload = parsed as Record<string, unknown>;

      if (eventType === 'progress') {
        onProgress(payload.stage as AgentStage, String(payload.message || ''));
      } else if (eventType === 'result') {
        finalResult = parsed as MultiAgentAnalysisResponse;
      } else if (eventType === 'error') {
        streamError = String(payload.error || 'Agent execution error.');
      }
    }
  }

  if (streamError) {
    throw new Error(streamError);
  }
  if (!finalResult) {
    throw new Error('Analysis stream ended without a verdict payload.');
  }
  return finalResult;
}

export async function verifyClaimApi(
  company: CompanyDatasetRecord,
  claimText: string,
  sourceName: string
): Promise<TrustItemAudit> {
  const response = await fetch('/api/trust/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ company, claimText, sourceName }),
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Verification failed.');
  }
  return data as TrustItemAudit;
}
