# SENTRIX AI: Autonomous Multi-Agent Financial Research Intelligence Desk

> **Find the Signal. Verify the Truth. Predict with Confidence.**

SENTRIX AI is an advanced autonomous multi-agent financial intelligence platform designed to help investors analyze anonymized company datasets, evaluate conflicting market perspectives, detect misinformation and prompt-injection attacks, generate calibrated probability forecasts, and manage simulated paper portfolios—all within a secure, zero-trust environment.

---

## 🚀 Quick Start

### Prerequisites
- **Node.js 18+** or **Bun** runtime
- **Firebase project** with Firestore enabled
- **Google Gemini API key** (for AI agent capabilities)

### Installation
```bash
# Clone the repository
git clone https://github.com/Tanya-garg10/SENTRIX-AI-Autonomous-Multi-Agent-Financial-Research-Intelligence-Desk.git

# Navigate to project directory
cd SENTRIX-AI-Autonomous-Multi-Agent-Financial-Research-Intelligence-Desk

# Install dependencies
bun install  # or npm install

# Configure environment
cp .env.example .env
# Edit .env with your Firebase and Gemini API credentials

# Start development server
bun run dev  # or npm run dev
```

### Testing
```bash
npm test        # run the full Vitest suite once
npm run test:watch   # watch mode during development
npm run lint    # TypeScript typecheck (tsc --noEmit)
npm run build   # production build
```

The suite covers the quant engine (returns, drawdown, volatility, Sharpe proxy, Brier score), CSV/JSON dataset parsing, paper-portfolio guardrails and allocation math, SSE streaming client, prompt-injection detection, citation grounding, and key UI components (toasts, error boundary, settings clamping, portfolio guardrail errors).

---

## 🏗️ Architecture Overview

### Core Modules

| Module | Description |
|--------|-------------|
| **📊 Overview Command Center** | Real-time dashboard showing active dataset metrics, agent run history, trust audits, and portfolio performance |
| **🔬 Research Desk** | Upload and analyze financial datasets (CSV/JSON), search anonymized companies, inspect historical charts and financial statements |
| **🤖 Agent Arena** | Multi-agent orchestration (Bull, Bear, Risk, Judge) powered by Google Gemini 4 with structured JSON schemas |
| **📈 Forecast Lab** | Probability-based forecasting with ground-truth validation and Brier score calibration |
| **🛡️ Trust & Verification** | Zero-trust content screening for rumors, contradictions, and prompt-injection attacks |
| **💼 Portfolio Manager** | Simulated paper trading with position limits, sector exposure controls, and stress testing |
| **⚡ Market Shock Simulator** | Interactive scenario testing (Real Shock, Fake Shock, Poisoned Document) |
| **📄 Reports & Insights** | Institutional-grade research dossiers with multiple export formats |

---

## 🔧 Technical Implementation

### Backend Architecture
- **Express.js server** with TypeScript
- **Firebase Authentication** (Google Sign-In) + **Firestore** for persistence
- **Hardened security rules** with owner isolation, schema validation, and audit trails
- **Server-side API key management** (never exposed to client)

### Agent System
- **Multi-agent orchestration** using `@google/genai` SDK
- **Gemini 4 Hydrogen** with structured JSON output
- **ThinkingLevel.HIGH** for Judge agent adjudication
- **Strict dataset constraints** to prevent external data leaks

### Frontend
- **React + TypeScript** with Vite build system
- **Real-time Firebase integration**
- **Responsive UI components** with skeleton loading states
- **Interactive data visualization**

---

## 🛡️ Security & Compliance

### Zero-Trust Design
- **Prompt injection defense**: All user content treated as untrusted, screened before processing
- **Dataset isolation**: Agents constrained to uploaded datasets only
- **API key protection**: Gemini API keys exclusively server-side
- **Field-level validation**: Strict Firestore schema enforcement

### Compliance Features
- **Paper trading only**: All portfolio activities are simulated for research/education
- **Probabilistic outputs**: Forecasts are estimates, not guarantees
- **Dataset constraints**: No external market data fetching or company de-anonymization
- **AI transparency**: Clear disclosure of Google Gemini API usage

---

## 📊 Use Cases

### For Financial Analysts
- Upload proprietary datasets for AI-assisted analysis
- Generate probability-weighted forecasts with confidence intervals
- Test investment theses against conflicting agent perspectives

### For Researchers
- Study multi-agent decision-making in financial contexts
- Analyze misinformation detection efficacy
- Evaluate forecast calibration and accuracy metrics

### For Educators
- Simulate market scenarios for classroom demonstrations
- Teach quantitative risk management principles
- Demonstrate prompt injection vulnerabilities and defenses

---

## 📈 Key Metrics & Features

### Forecast Accuracy
- **Brier Score tracking**: `BS = (p - o)²` where p=prediction, o=outcome
- **Calibration curves**: Visual representation of prediction reliability
- **Ground-truth resolution**: Automated outcome verification system

### Portfolio Management
- **Position limits**: Configurable per-instrument exposure caps
- **Sector diversification**: Automated exposure monitoring
- **Stress testing**: Scenario-based portfolio resilience evaluation

### Trust Verification
- **Contradiction detection**: Identify conflicting claims across sources
- **Rumor screening**: Flag unverified market narratives
- **Injection prevention**: Block malicious prompt override attempts

---

## 🤝 Contributing

We welcome contributions! Please:

1. Fork the repository
2. Create a feature branch
3. Make your changes with tests
4. Submit a pull request with clear documentation

---

## 📄 License

This project is developed for **educational and research purposes**. All financial analyses and forecasts are **simulated** and should not be used for actual investment decisions.

---

## 🔗 Links

- **GitHub Repository**: [SENTRIX-AI-Autonomous-Multi-Agent-Financial-Research-Intelligence-Desk](https://github.com/Tanya-garg10/SENTRIX-AI-Autonomous-Multi-Agent-Financial-Research-Intelligence-Desk)
- **Live Demo**: *Coming soon*
- **Documentation**: *See `/docs` directory for API documentation*

---

## 🏆 Acknowledgments

Built with:
- **Google Gemini API** for multi-agent intelligence
- **Firebase** for secure data persistence
- **React + TypeScript** for frontend interactivity
- **Express.js** for robust backend services

> *"In financial markets, uncertainty is the only certainty. SENTRIX AI helps you navigate it."*