import { afterEach, describe, expect, it, vi } from 'vitest';
import { runStreamingAnalysis, verifyClaimApi } from './agentApi.ts';
import { makeCompany } from './testFixtures.ts';
import type { MultiAgentAnalysisResponse } from '../types/sentrix.ts';

function sseResponse(events: string[]): Response {
  const body = events.join('');
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(body));
      controller.close();
    },
  });
  return new Response(stream, {
    status: 200,
    headers: { 'Content-Type': 'text/event-stream' },
  });
}

function mockResultPayload(): MultiAgentAnalysisResponse {
  return {
    companyCode: 'Company T01',
    datasetSource: 'DEMO_DATA',
    generatedAt: '2025-01-01T00:00:00Z',
    trustScan: {
      overallTrustScore: 80,
      injectionDetected: false,
      quarantinedDirectives: [],
      items: [],
    },
    bull: {
      agentRole: 'BULL',
      stanceTitle: 'Bullish',
      coreThesis: 'Growth',
      keyPoints: ['a'],
      convictionScore: 70,
      confidenceLevel: 'MODERATE',
      citations: [],
    },
    bear: {
      agentRole: 'BEAR',
      stanceTitle: 'Bearish',
      coreThesis: 'Risk',
      keyPoints: ['b'],
      convictionScore: 40,
      confidenceLevel: 'MODERATE',
      citations: [],
    },
    risk: {
      agentRole: 'RISK',
      stanceTitle: 'Risk',
      coreThesis: 'Vol',
      keyPoints: ['c'],
      convictionScore: 50,
      confidenceLevel: 'MODERATE',
      citations: [],
    },
    judge: {
      finalThesis: 'Balanced',
      verdictSummary: 'Summary',
      horizonWeeks: 4,
      outperformProbability: 55,
      alternativeProbability: 45,
      directionalBias: 'OUTPERFORM',
      confidenceLevel: 'MODERATE',
      keyAssumptions: [],
      riskFactors: [],
      disagreementsResolved: [],
      verifiedClaimsCount: 0,
      rejectedClaimsCount: 0,
    },
    isShockSimulation: false,
    shockScenario: 'BASELINE',
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('runStreamingAnalysis', () => {
  it('emits progress events and resolves with the final result payload', async () => {
    const payload = mockResultPayload();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        sseResponse([
          'event: progress\ndata: {"stage":"TRUST","message":"Scanning sources"}\n\n',
          'event: progress\ndata: {"stage":"JUDGE","message":"Adjudicating"}\n\n',
          `event: result\ndata: ${JSON.stringify(payload)}\n\n`,
        ])
      )
    );

    const stages: string[] = [];
    const result = await runStreamingAnalysis(makeCompany(), 4, undefined, (stage) => {
      stages.push(stage);
    });

    expect(stages).toEqual(['TRUST', 'JUDGE']);
    expect(result.companyCode).toBe('Company T01');
    expect(result.judge.outperformProbability).toBe(55);
  });

  it('throws the server error event message', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        sseResponse(['event: error\ndata: {"error":"Gemini quota reached"}\n\n'])
      )
    );
    await expect(
      runStreamingAnalysis(makeCompany(), 4, undefined, () => {})
    ).rejects.toThrow('Gemini quota reached');
  });

  it('throws when the stream ends without a result payload', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        sseResponse(['event: progress\ndata: {"stage":"TRUST","message":"hi"}\n\n'])
      )
    );
    await expect(
      runStreamingAnalysis(makeCompany(), 4, undefined, () => {})
    ).rejects.toThrow(/without a verdict payload/);
  });

  it('throws with server error body on non-OK responses', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ error: 'Invalid company payload.' }), { status: 400 }))
    );
    await expect(
      runStreamingAnalysis(makeCompany(), 4, undefined, () => {})
    ).rejects.toThrow('Invalid company payload.');
  });

  it('handles events split across multiple stream chunks', async () => {
    const payload = mockResultPayload();
    const full =
      'event: progress\ndata: {"stage":"AGENTS","message":"Running"}\n\n' +
      `event: result\ndata: ${JSON.stringify(payload)}\n\n`;
    // split mid-event to exercise buffer carry-over
    const mid = Math.floor(full.length / 2);
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        const enc = new TextEncoder();
        controller.enqueue(enc.encode(full.slice(0, mid)));
        controller.enqueue(enc.encode(full.slice(mid)));
        controller.close();
      },
    });
    vi.stubGlobal('fetch', vi.fn(async () => new Response(stream, { status: 200 })));

    const stages: string[] = [];
    const result = await runStreamingAnalysis(makeCompany(), 4, undefined, (s) => stages.push(s));
    expect(stages).toEqual(['AGENTS']);
    expect(result.isShockSimulation).toBe(false);
  });
});

describe('verifyClaimApi', () => {
  it('returns the audit payload on success', async () => {
    const audit = {
      id: 'audit_1',
      sourceName: 'Feed',
      claimText: 'claim',
      riskClassification: 'LOW',
      verificationResult: 'VERIFIED',
      injectionDetected: false,
      reasoning: 'ok',
      datasetReference: 'ref',
    };
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify(audit), { status: 200 }))
    );
    const result = await verifyClaimApi(makeCompany(), 'claim', 'Feed');
    expect(result.verificationResult).toBe('VERIFIED');
  });

  it('throws server error message on failure', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ error: 'Verification failed.' }), { status: 500 }))
    );
    await expect(verifyClaimApi(makeCompany(), 'claim', 'Feed')).rejects.toThrow(
      'Verification failed.'
    );
  });
});
