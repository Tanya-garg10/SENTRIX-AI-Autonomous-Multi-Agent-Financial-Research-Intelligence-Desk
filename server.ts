import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import {
  formatGeminiError,
  runMultiAgentAnalysis,
  verifySingleClaimWithGemini,
} from './server/agents.ts';
import type {
  CompanyDatasetRecord,
  ShockScenarioInput,
} from './src/types/sentrix.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '2mb' }));

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'sentrix-ai',
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
  });
});

const VALID_SCENARIO_TYPES = new Set(['REAL_SHOCK', 'FAKE_SHOCK', 'POISONED_DOCUMENT', 'CUSTOM']);
const VALID_TRUST_TAGS = new Set([
  'VERIFIED_MACRO',
  'UNVERIFIED_RUMOR',
  'SUSPICIOUS_HYPE',
  'UNTRUSTED_DOCUMENT',
]);

function validateCompanyPayload(company: unknown): string | null {
  if (!company || typeof company !== 'object') {
    return 'Invalid company dataset payload.';
  }
  const c = company as Record<string, unknown>;
  if (typeof c.code !== 'string' || c.code.trim().length === 0 || c.code.length > 60) {
    return 'Company code must be a non-empty string (max 60 chars).';
  }
  if (!Array.isArray(c.priceSeries) || c.priceSeries.length > 1000) {
    return 'Company priceSeries must be an array (max 1,000 observations).';
  }
  if (!Array.isArray(c.financials) || c.financials.length > 200) {
    return 'Company financials must be an array.';
  }
  if (!Array.isArray(c.documents) || c.documents.length > 100) {
    return 'Company documents must be an array.';
  }
  if (!c.quantSummary || typeof c.quantSummary !== 'object') {
    return 'Company quantSummary metrics are required.';
  }
  return null;
}

function validateShockPayload(shock: unknown): string | null {
  if (shock === undefined) return null;
  if (!shock || typeof shock !== 'object') {
    return 'Invalid shock scenario payload.';
  }
  const s = shock as Record<string, unknown>;
  if (typeof s.scenarioType !== 'string' || !VALID_SCENARIO_TYPES.has(s.scenarioType)) {
    return 'Invalid shock scenarioType.';
  }
  if (typeof s.trustClassification !== 'string' || !VALID_TRUST_TAGS.has(s.trustClassification)) {
    return 'Invalid shock trustClassification.';
  }
  if (typeof s.title !== 'string' || s.title.trim().length === 0 || s.title.length > 200) {
    return 'Shock headline title is required (max 200 chars).';
  }
  if (typeof s.description !== 'string' || s.description.trim().length === 0 || s.description.length > 3000) {
    return 'Shock description is required (max 3,000 chars).';
  }
  return null;
}

app.post('/api/agents/analyze-stream', async (req, res) => {
  const { company, horizonWeeks, shock } = req.body as {
    company?: CompanyDatasetRecord;
    horizonWeeks?: number;
    shock?: ShockScenarioInput;
  };

  const companyErr = validateCompanyPayload(company);
  if (companyErr) {
    res.status(400).json({ error: companyErr });
    return;
  }

  const shockErr = validateShockPayload(shock);
  if (shockErr) {
    res.status(400).json({ error: shockErr });
    return;
  }

  const horizon = Math.min(52, Math.max(1, Math.round(Number(horizonWeeks) || 4)));

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  const sendEvent = (event: string, data: unknown) => {
    if (!res.writableEnded) {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    }
  };

  try {
    const result = await runMultiAgentAnalysis(
      company!,
      horizon,
      shock,
      (stage, message) => {
        sendEvent('progress', { stage, message, timestamp: new Date().toISOString() });
      }
    );
    sendEvent('result', result);
    res.end();
  } catch (err) {
    const msg = formatGeminiError(err);
    sendEvent('error', { error: msg });
    res.end();
  }
});

app.post('/api/agents/analyze', async (req, res) => {
  const { company, horizonWeeks, shock } = req.body as {
    company?: CompanyDatasetRecord;
    horizonWeeks?: number;
    shock?: ShockScenarioInput;
  };

  const companyErr = validateCompanyPayload(company);
  if (companyErr) {
    res.status(400).json({ error: companyErr });
    return;
  }

  const shockErr = validateShockPayload(shock);
  if (shockErr) {
    res.status(400).json({ error: shockErr });
    return;
  }

  const horizon = Math.min(52, Math.max(1, Math.round(Number(horizonWeeks) || 4)));

  try {
    const result = await runMultiAgentAnalysis(company!, horizon, shock);
    res.json(result);
  } catch (err) {
    const msg = formatGeminiError(err);
    res.status(500).json({ error: msg });
  }
});

app.post('/api/trust/verify', async (req, res) => {
  const { company, claimText, sourceName } = req.body as {
    company?: CompanyDatasetRecord;
    claimText?: string;
    sourceName?: string;
  };

  const companyErr = validateCompanyPayload(company);
  if (companyErr) {
    res.status(400).json({ error: companyErr });
    return;
  }

  if (typeof claimText !== 'string' || claimText.trim().length === 0) {
    res.status(400).json({ error: 'Company context and claimText are required.' });
    return;
  }

  if (claimText.length > 3000) {
    res.status(400).json({ error: 'Claim text exceeds 3,000 characters.' });
    return;
  }

  try {
    const audit = await verifySingleClaimWithGemini(
      company!,
      claimText.trim(),
      (typeof sourceName === 'string' && sourceName.trim() ? sourceName.trim() : 'External Feed Entry').slice(0, 160)
    );
    res.json(audit);
  } catch (err) {
    const msg = formatGeminiError(err);
    res.status(500).json({ error: msg });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`SENTRIX AI server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
