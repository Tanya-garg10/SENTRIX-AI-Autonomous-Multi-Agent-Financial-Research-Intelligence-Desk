# SENTRIX AI
**Find the Signal, Verify the Truth, Predict with Confidence**

SENTRIX AI is an autonomous multi-agent financial intelligence and research terminal designed to help investors analyze anonymized company datasets, evaluate conflicting market perspectives, detect misinformation and prompt-injection attacks, generate calibrated probability forecasts, and manage simulated paper portfolios.

## Core Architecture

- **Overview Command Center**: Live metrics dashboard showing active dataset statistics, saved agent runs, trust audits, and simulated portfolio holdings.
- **Research Desk**: Upload and analyze CSV, JSON, and text documents; search anonymized companies; inspect historical price/volume charts, financial statements, and traceable evidence citations.
- **Agent Arena (Bull · Bear · Risk · Judge)**: Server-side multi-agent orchestration powered by Google's `@google/genai` SDK using `gemini-4-hydrogen` with structured JSON schemas and `ThinkingLevel.HIGH` for Judge adjudication.
- **Forecast Lab**: Generate probability-based forecasts with ground-truth outcome resolution and Brier score calibration (`BS = (p - o)^2`).
- **Trust & Verification Center**: Screen uploaded content for unverified rumors, contradictory claims, and prompt-injection payloads.
- **Portfolio Manager**: Simulated paper-trading portfolio with position limits, sector exposure limits, drawdown thresholds, and stress-test scenarios.
- **Market Shock Simulator**: Interactive workspace demonstrating Real Shock (macro rate hike), Fake Shock (unverified fraud rumor), and Poisoned Document (prompt injection) scenarios.
- **Reports & Insights**: Generate institutional research dossiers with Markdown, JSON, and Print/PDF export options.

## Persistence & Security

- **Firebase Authentication & Firestore**: Google Sign-In (`signInWithPopup`) with hardened `firestore.rules` enforcing owner isolation, verified email checks, strict field schemas, server timestamps, and terminal state locks on resolved forecasts.
- **Zero-Trust Prompt Injection Defense**: All uploaded documents and feed items are treated as untrusted data, screened for override patterns before agent execution.
- **Server-Side API Keys**: `GEMINI_API_KEY` is accessed exclusively on the Express backend (`server.ts` / `server/agents.ts`) and never exposed to client code.

## Getting Started

### Prerequisites
- Node.js 18+ or Bun
- Firebase project with Firestore enabled
- Google Gemini API key

### Installation
1. Clone the repository
2. Install dependencies: `bun install` or `npm install`
3. Copy `.env.example` to `.env` and configure your Firebase and Gemini API keys
4. Run the development server: `bun run dev` or `npm run dev`

### Features in Action
- **Research Desk**: Upload financial datasets for analysis
- **Agent Arena**: Run multi-agent financial analysis sessions
- **Forecast Lab**: Generate and track probability forecasts
- **Portfolio Manager**: Manage simulated paper portfolios with risk controls

## Hackathon Compliance & Disclosures

- **Dataset-Only Facts**: Agents are constrained to the active dataset (`DEMO_DATA` when seeded, `OFFICIAL_UPLOAD` when uploaded) and never attempt to de-anonymize companies or fetch external market prices.
- **Paper Trading Only**: All portfolio transactions and stress tests are simulated for financial education and research purposes; outputs are probabilistic estimates, never guaranteed results.
- **AI & Model Disclosure**: Built with the Google Gemini API (`@google/genai` TypeScript SDK using Gemini 4) for multi-agent structured synthesis and AI coding assistance during engineering.

## License
This project is developed for educational and research purposes.
