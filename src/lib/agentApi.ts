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

    const chunks = buffer.split('\n\n');
    buffer = chunks.pop() ?? '';

    for (const chunk of chunks) {
      const lines = chunk.split('\n');
      let eventType = 'message';
      let dataStr = '';

      for (const line of lines) {
        if (line.startsWith('event:')) {
          eventType = line.slice(6).trim();
        } else if (line.startsWith('data:')) {
          dataStr += line.slice(5).trim();
        }
      }

      if (!dataStr) continue;
      const parsed = JSON.parse(dataStr);

      if (eventType === 'progress') {
        onProgress(parsed.stage as AgentStage, String(parsed.message || ''));
      } else if (eventType === 'result') {
        finalResult = parsed as MultiAgentAnalysisResponse;
      } else if (eventType === 'error') {
        streamError = String(parsed.error || 'Agent execution error.');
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
