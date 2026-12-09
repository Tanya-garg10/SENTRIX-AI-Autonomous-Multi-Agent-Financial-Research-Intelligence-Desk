import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { AnimatePresence, motion } from 'motion/react';
import {
  BarChart3,
  Bell,
  Briefcase,
  ChevronRight,
  Database,
  FileSearch,
  FileText,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Swords,
  X,
  Zap,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { SentrixLogo } from './components/SentrixLogo.tsx';
import { ToastContainer, type ToastMessage } from './components/ToastContainer.tsx';
import { DEMO_COMPANIES, ILLUSTRATIVE_DEMO_FORECASTS } from './data/demoDataset.ts';
import { auth, googleProvider, testConnection } from './firebase.ts';
import {
  deleteResearchRun,
  ensureUserProfile,
  loadOrCreatePortfolio,
  loadResearchRuns,
  loadShockEvents,
  loadTrustAudits,
  resolveResearchForecast,
  savePortfolioState,
  saveResearchRun,
  saveShockEvent,
  saveTrustAudit,
  updateUserRiskSettings,
} from './lib/firestoreService.ts';
import type {
  CompanyDatasetRecord,
  MultiAgentAnalysisResponse,
  NavSection,
  PaperPortfolioState,
  SavedResearchRun,
  SavedShockEvent,
  ShockScenarioInput,
  TrustItemAudit,
  UserRiskSettings,
} from './types/sentrix.ts';
import { AgentArenaView } from './views/AgentArenaView.tsx';
import { ForecastLabView } from './views/ForecastLabView.tsx';
import { MarketShockView } from './views/MarketShockView.tsx';
import { OverviewView } from './views/OverviewView.tsx';
import { PortfolioManagerView } from './views/PortfolioManagerView.tsx';
import { ReportsView } from './views/ReportsView.tsx';
import { ResearchDeskView } from './views/ResearchDeskView.tsx';
import { SettingsView } from './views/SettingsView.tsx';
import { TrustCenterView } from './views/TrustCenterView.tsx';

const PRIMARY_NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'research', label: 'Research Desk', icon: FileSearch },
  { id: 'arena', label: 'Agent Arena', icon: Swords },
  { id: 'forecast', label: 'Forecast Lab', icon: BarChart3 },
  { id: 'trust', label: 'Trust Center', icon: ShieldCheck },
  { id: 'portfolio', label: 'Portfolio', icon: Briefcase },
  { id: 'shock', label: 'Market Shock', icon: Zap },
  { id: 'reports', label: 'Reports', icon: FileText },
];

const ALL_NAV_ITEMS = [
  ...PRIMARY_NAV_ITEMS,
  { id: 'settings' as NavSection, label: 'Settings', icon: Settings },
];

const DEFAULT_PORTFOLIO: PaperPortfolioState = {
  ownerId: 'guest',
  initialCapital: 1000000,
  cashBalance: 1000000,
  maxPositionPct: 25,
  maxSectorPct: 45,
  maxDrawdownPct: 12,
  watchlist: ['Company A17', 'Company E52'],
  positions: [],
  updatedAt: new Date().toISOString(),
};

const DEFAULT_SETTINGS: UserRiskSettings = {
  uid: 'guest',
  displayName: 'Guest Analyst',
  email: '',
  maxPositionPct: 25,
  maxSectorPct: 45,
  maxDrawdownPct: 12,
  defaultHorizonWeeks: 4,
};

function getInitials(name?: string | null, email?: string | null): string {
  const src = (name || email || 'GA').trim();
  const parts = src.split(/\s+/);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return src.slice(0, 2).toUpperCase();
}

function SentrixTerminal() {
  const [activeSection, setActiveSection] = useState<NavSection>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Live pipeline running tracker
  const [runningTasks, setRunningTasks] = useState(0);
  const handleRunningChange = useCallback((isRunning: boolean) => {
    setRunningTasks((prev) => Math.max(0, prev + (isRunning ? 1 : -1)));
  }, []);
  const isSystemRunning = runningTasks > 0;

  // Toast notifications
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const pushToast = useCallback(
    (tone: ToastMessage['tone'], title: string, detail?: string) => {
      const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, tone, title, detail }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    []
  );
  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Header Popovers & Search
  const [globalQuery, setGlobalQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  // Auth state
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Dataset state
  const [companies, setCompanies] = useState<CompanyDatasetRecord[]>(DEMO_COMPANIES);
  const [selectedCode, setSelectedCode] = useState<string>(DEMO_COMPANIES[0].code);

  // Persistent / Workspace state
  const [researchRuns, setResearchRuns] = useState<SavedResearchRun[]>(ILLUSTRATIVE_DEMO_FORECASTS);
  const [baselineByCompany, setBaselineByCompany] = useState<
    Record<string, MultiAgentAnalysisResponse>
  >({
    'Company A17': ILLUSTRATIVE_DEMO_FORECASTS[0].payload,
    'Company D11': ILLUSTRATIVE_DEMO_FORECASTS[1].payload,
  });
  const [shockComparisonByCompany, setShockComparisonByCompany] = useState<
    Record<string, { event: ShockScenarioInput; result: MultiAgentAnalysisResponse }>
  >({});
  const [trustAudits, setTrustAudits] = useState<
    Array<TrustItemAudit & { companyCode?: string; createdAt?: string }>
  >([]);
  const [portfolio, setPortfolio] = useState<PaperPortfolioState>(DEFAULT_PORTFOLIO);
  const [shockHistory, setShockHistory] = useState<SavedShockEvent[]>([]);
  const [settings, setSettings] = useState<UserRiskSettings>(DEFAULT_SETTINGS);

  const selectedCompany =
    companies.find((c) => c.code === selectedCode) ?? companies[0];

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (searchRef.current && !searchRef.current.contains(target)) {
        setSearchFocused(false);
      }
      if (notifRef.current && !notifRef.current.contains(target)) {
        setNotificationsOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(target)) {
        setProfileMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSearchFocused(false);
        setNotificationsOpen(false);
        setProfileMenuOpen(false);
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);

      if (firebaseUser) {
        try {
          const [prof, runs, audits, port, shocks] = await Promise.all([
            ensureUserProfile(
              firebaseUser.uid,
              firebaseUser.displayName || 'Analyst',
              firebaseUser.email || ''
            ),
            loadResearchRuns(firebaseUser.uid),
            loadTrustAudits(firebaseUser.uid),
            loadOrCreatePortfolio(firebaseUser.uid),
            loadShockEvents(firebaseUser.uid),
          ]);

          setSettings(prof);
          setPortfolio(port);
          setTrustAudits(audits);
          setShockHistory(shocks);

          if (runs.length > 0) {
            setResearchRuns([...runs, ...ILLUSTRATIVE_DEMO_FORECASTS]);
            const baselineMap: Record<string, MultiAgentAnalysisResponse> = {};
            for (const r of runs) {
              if (!r.isShockSimulation && r.payload && !baselineMap[r.companyCode]) {
                baselineMap[r.companyCode] = r.payload;
              }
            }
            setBaselineByCompany((prev) => ({ ...prev, ...baselineMap }));
          }
        } catch (err) {
          console.error('Error hydrating user workspace:', err);
        }
      }
    });
    return unsub;
  }, []);

  const handleSignIn = async () => {
    setAuthError(null);
    setProfileMenuOpen(false);
    try {
      await signInWithPopup(auth, googleProvider);
      pushToast('success', 'Signed in to SENTRIX Cloud', 'Research runs & portfolio sync enabled.');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in cancelled or failed.');
    }
  };

  const handleSignOut = async () => {
    setProfileMenuOpen(false);
    await signOut(auth);
    setPortfolio(DEFAULT_PORTFOLIO);
    setSettings(DEFAULT_SETTINGS);
    setResearchRuns(ILLUSTRATIVE_DEMO_FORECASTS);
    setBaselineByCompany({
      'Company A17': ILLUSTRATIVE_DEMO_FORECASTS[0].payload,
      'Company D11': ILLUSTRATIVE_DEMO_FORECASTS[1].payload,
    });
    setShockComparisonByCompany({});
    setTrustAudits([]);
    setShockHistory([]);
    pushToast('info', 'Signed out', 'Reverted to local session mode.');
  };

  const handleAnalysisComplete = async (result: MultiAgentAnalysisResponse) => {
    const newRun: SavedResearchRun = {
      id: `run_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      ownerId: user?.uid || 'guest',
      companyCode: result.companyCode,
      datasetSource: result.datasetSource,
      isShockSimulation: result.isShockSimulation,
      shockScenario: result.shockScenario,
      horizonWeeks: result.judge.horizonWeeks,
      outperformProbability: result.judge.outperformProbability,
      alternativeProbability: result.judge.alternativeProbability,
      directionalBias: result.judge.directionalBias,
      confidenceLevel: result.judge.confidenceLevel,
      status: 'ACTIVE',
      summaryThesis: result.judge.finalThesis,
      payload: result,
      createdAt: result.generatedAt,
      updatedAt: result.generatedAt,
    };

    setResearchRuns((prev) => [newRun, ...prev]);
    if (!result.isShockSimulation) {
      setBaselineByCompany((prev) => ({ ...prev, [result.companyCode]: result }));
    }

    if (user) {
      await saveResearchRun(newRun);
    }
    pushToast(
      'success',
      `${result.companyCode} Verdict Published`,
      `${result.judge.outperformProbability}% Outperform · ${result.judge.horizonWeeks}W horizon`
    );
  };

  const handleResolveOutcome = async (
    runId: string,
    outcome: 0 | 1,
    brierScore: number
  ) => {
    setResearchRuns((prev) =>
      prev.map((r) =>
        r.id === runId
          ? {
              ...r,
              status: 'RESOLVED',
              revealedOutcome: outcome,
              brierScore,
              updatedAt: new Date().toISOString(),
            }
          : r
      )
    );
    if (user && !runId.startsWith('demo_')) {
      await resolveResearchForecast(runId, outcome, brierScore);
    }
    pushToast('success', 'Forecast Outcome Resolved', `Brier calibration score: ${brierScore.toFixed(4)}`);
  };

  const handleDeleteRun = async (runId: string) => {
    setResearchRuns((prev) => prev.filter((r) => r.id !== runId));
    if (user && !runId.startsWith('demo_')) {
      await deleteResearchRun(runId);
    }
    pushToast('info', 'Forecast Removed', 'Research run removed from active ledger.');
  };

  const handleSaveAudit = async (companyCode: string, audit: TrustItemAudit) => {
    const enriched = {
      ...audit,
      companyCode,
      createdAt: new Date().toISOString(),
    };
    setTrustAudits((prev) => [enriched, ...prev]);
    if (user) {
      await saveTrustAudit(companyCode, audit);
    }
    pushToast(
      audit.verificationResult === 'VERIFIED' ? 'success' : 'error',
      `Claim ${audit.verificationResult}`,
      `${companyCode} · Risk ${audit.riskClassification}`
    );
  };

  const handleUpdatePortfolio = async (updated: PaperPortfolioState) => {
    const stamped = { ...updated, updatedAt: new Date().toISOString() };
    setPortfolio(stamped);
    if (user) {
      await savePortfolioState(stamped);
    }
  };

  const handleShockCompleted = async (
    eventInput: ShockScenarioInput,
    postShockResult: MultiAgentAnalysisResponse
  ) => {
    setShockComparisonByCompany((prev) => ({
      ...prev,
      [eventInput.companyCode]: { event: eventInput, result: postShockResult },
    }));
    const savedEvent: SavedShockEvent = {
      ...eventInput,
      id: `shock_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      ownerId: user?.uid || 'guest',
      isHypothetical: true,
      createdAt: new Date().toISOString(),
    };
    setShockHistory((prev) => [savedEvent, ...prev]);
    await handleAnalysisComplete(postShockResult);
    if (user) {
      await saveShockEvent(savedEvent);
    }
  };

  const handleSaveSettings = async (updated: UserRiskSettings) => {
    setSettings(updated);
    const nextPortfolio: PaperPortfolioState = {
      ...portfolio,
      maxPositionPct: updated.maxPositionPct,
      maxSectorPct: updated.maxSectorPct,
      maxDrawdownPct: updated.maxDrawdownPct,
    };
    setPortfolio(nextPortfolio);
    if (user) {
      await updateUserRiskSettings(updated);
      await savePortfolioState(nextPortfolio);
    }
    pushToast('success', 'Settings Saved', 'Guardrail thresholds applied to portfolio & engine.');
  };

  // Global search results
  const searchResults = useMemo(() => {
    const q = globalQuery.trim().toLowerCase();
    const matchingCompanies = companies
      .filter(
        (c) =>
          !q ||
          c.code.toLowerCase().includes(q) ||
          c.sectorLabel.toLowerCase().includes(q) ||
          c.description.toLowerCase().includes(q)
      )
      .slice(0, 6);
    const matchingViews = ALL_NAV_ITEMS.filter(
      (n) => !q || n.label.toLowerCase().includes(q)
    ).slice(0, 4);
    return { matchingCompanies, matchingViews };
  }, [companies, globalQuery]);

  // Real system alerts
  const systemAlerts = useMemo(() => {
    const trustItems = [
      ...trustAudits,
      ...researchRuns.flatMap((r) =>
        (r.payload?.trustScan?.items ?? []).map((it) => ({
          ...it,
          companyCode: r.companyCode,
        }))
      ),
    ];
    const flaggedTrust = trustItems
      .filter(
        (it) =>
          it.verificationResult === 'REJECTED' ||
          it.verificationResult === 'QUARANTINED_INJECTION' ||
          it.riskClassification === 'CRITICAL_INJECTION' ||
          it.riskClassification === 'HIGH'
      )
      .slice(0, 5)
      .map((it, i) => ({
        id: `trust_${it.id}_${i}`,
        title: `${it.companyCode || selectedCompany.code} · ${it.verificationResult}`,
        detail: it.claimText,
        target: 'trust' as NavSection,
        severity: 'danger' as const,
      }));

    const shocks = shockHistory.slice(0, 3).map((ev) => ({
      id: `shock_${ev.id}`,
      title: `Shock Logged · ${ev.companyCode}`,
      detail: ev.title,
      target: 'shock' as NavSection,
      severity: 'warn' as const,
    }));

    return [...flaggedTrust, ...shocks];
  }, [trustAudits, researchRuns, shockHistory, selectedCompany.code]);

  const activeNavLabel = ALL_NAV_ITEMS.find((n) => n.id === activeSection)?.label ?? 'Overview';
  const displayUserName = user?.displayName || settings.displayName || 'Guest Analyst';
  const initials = getInitials(user?.displayName || settings.displayName, user?.email);

  const renderSidebarNavButton = (
    item: { id: NavSection; label: string; icon: React.ComponentType<{ className?: string }> },
    closeMobile = false
  ) => {
    const Icon = item.icon;
    const active = activeSection === item.id;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => {
          setActiveSection(item.id);
          if (closeMobile) setMobileMenuOpen(false);
        }}
        className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-[10px] text-[13px] font-medium transition-colors cursor-pointer ${
          active
            ? 'bg-[#687A52]/12 text-[#252821] border border-[#687A52]/25'
            : 'text-[#5E6157] hover:text-[#252821] hover:bg-[#F5F3EC] border border-transparent'
        }`}
      >
        <span className="flex items-center gap-2.5 min-w-0">
          <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#687A52]' : 'text-[#A69D8C]'}`} />
          <span className="truncate">{item.label}</span>
        </span>
        {active && <span className="w-1.5 h-1.5 rounded-full bg-[#687A52] shrink-0" />}
      </button>
    );
  };

  return (
    <div className="min-h-screen bg-[#F5F3EC] text-[#252821] flex">
      {/* Desktop Fixed Editorial Sidebar */}
      <aside className="hidden lg:flex lg:w-[252px] lg:flex-col lg:fixed lg:inset-y-0 bg-[#FFFFFF] border-r border-[#D9D9D0] z-30 print:hidden">
        <div className="px-5 py-4 border-b border-[#D9D9D0]">
          <SentrixLogo />
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          <p className="px-3 pb-1.5 text-[10px] font-support uppercase tracking-[0.14em] text-[#A69D8C]">
            Sections
          </p>
          {PRIMARY_NAV_ITEMS.map((item) => renderSidebarNavButton(item))}
        </nav>

        {/* Sidebar Bottom Dock */}
        <div className="p-3 border-t border-[#D9D9D0] space-y-2.5">
          <div className="px-3 py-2.5 rounded-[10px] bg-[#F5F3EC] border border-[#D9D9D0] space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-support text-[#5E6157]">Desk Status</span>
              <span
                className={`inline-flex items-center gap-1.5 font-mono ${
                  isSystemRunning ? 'text-[#687A52] font-semibold' : 'text-[#252821]'
                }`}
              >
                {isSystemRunning && (
                  <span className="w-1.5 h-1.5 rounded-full bg-[#687A52] animate-pulse" />
                )}
                {isSystemRunning ? 'Analysing' : 'Ready'}
              </span>
            </div>
            <div className="flex items-center justify-between text-[11px] pt-1.5 border-t border-[#D9D9D0]">
              <span className="font-support text-[#5E6157]">Dataset</span>
              <span className="font-mono text-[#252821] tabular-nums">
                {selectedCompany.datasetSource === 'DEMO_DATA' ? 'Demo' : 'Official'} · {companies.length}
              </span>
            </div>
          </div>

          {renderSidebarNavButton({ id: 'settings', label: 'Settings', icon: Settings })}

          <div className="px-3 py-2.5 rounded-[10px] bg-[#F5F3EC] border border-[#D9D9D0] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              {user?.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={displayUserName}
                  className="w-7 h-7 rounded-md object-cover border border-[#D9D9D0] shrink-0"
                />
              ) : (
                <div className="w-7 h-7 rounded-md bg-[#FFFFFF] border border-[#D9D9D0] flex items-center justify-center text-[11px] font-mono font-semibold text-[#252821] shrink-0">
                  {initials}
                </div>
              )}
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#252821] truncate">{displayUserName}</p>
                <p className="text-[10px] font-support text-[#5E6157] truncate">
                  {user ? 'Cloud Synced' : 'Local Session'}
                </p>
              </div>
            </div>
            {authReady && (
              <button
                type="button"
                onClick={user ? handleSignOut : handleSignIn}
                title={user ? 'Sign Out' : 'Sign In with Google'}
                aria-label={user ? 'Sign Out' : 'Sign In'}
                className="p-1.5 rounded-md text-[#5E6157] hover:text-[#252821] hover:bg-[#E8E7DF] transition-colors shrink-0 cursor-pointer"
              >
                {user ? <LogOut className="w-3.5 h-3.5" /> : <LogIn className="w-3.5 h-3.5" />}
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#252821]/35 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-68 max-w-[82vw] bg-[#FFFFFF] border-r border-[#D9D9D0] h-full flex flex-col z-10">
            <div className="px-5 py-4 border-b border-[#D9D9D0] flex items-center justify-between">
              <SentrixLogo />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 rounded-md text-[#5E6157] hover:text-[#252821] cursor-pointer"
                aria-label="Close navigation"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {ALL_NAV_ITEMS.map((item) => renderSidebarNavButton(item, true))}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-[252px] flex flex-col min-w-0">
        {/* Compact Editorial Top Bar */}
        <header className="sticky top-0 z-20 h-14 bg-[#F5F3EC]/92 backdrop-blur-md border-b border-[#D9D9D0] px-4 lg:px-8 flex items-center justify-between gap-3 print:hidden">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 rounded-[10px] text-[#5E6157] hover:text-[#252821] hover:bg-[#E8E7DF] cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-1.5 text-xs sm:text-sm min-w-0">
              <span className="font-support text-[#5E6157] hidden sm:inline">SENTRIX</span>
              <ChevronRight className="w-3.5 h-3.5 text-[#A69D8C] hidden sm:inline shrink-0" />
              <span className="font-medium text-[#252821] whitespace-nowrap truncate">
                {activeNavLabel}
              </span>
              <span className="text-[#A69D8C] hidden md:inline">·</span>
              <span className="font-mono text-xs text-[#687A52] font-medium hidden md:inline whitespace-nowrap">
                {selectedCompany.code}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {isSystemRunning && (
              <div className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[10px] bg-[#687A52]/12 border border-[#687A52]/30 text-[11px] font-mono text-[#687A52] whitespace-nowrap shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-[#687A52] animate-pulse" />
                Analysing Live
              </div>
            )}

            {/* Global Search */}
            <div ref={searchRef} className="relative hidden md:block w-56 lg:w-64">
              <Search className="w-3.5 h-3.5 text-[#A69D8C] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={globalQuery}
                onFocus={() => setSearchFocused(true)}
                onChange={(e) => {
                  setGlobalQuery(e.target.value);
                  setSearchFocused(true);
                }}
                placeholder="Search issuers or sections..."
                aria-label="Global search"
                className="w-full pl-8 pr-3 py-1.5 rounded-[10px] bg-[#FFFFFF] border border-[#D9D9D0] text-xs text-[#252821] placeholder:text-[#A69D8C] focus:outline-none focus:border-[#687A52] transition-colors"
              />

              {searchFocused && (
                <div className="absolute right-0 mt-1.5 w-80 rounded-[12px] bg-[#FFFFFF] border border-[#D9D9D0] shadow-lg overflow-hidden z-40">
                  <div className="px-3 py-2 border-b border-[#D9D9D0] bg-[#F5F3EC] text-[10px] font-support uppercase tracking-wider text-[#5E6157]">
                    Issuers in Dataset
                  </div>
                  <div className="max-h-48 overflow-y-auto divide-y divide-[#D9D9D0]/60">
                    {searchResults.matchingCompanies.map((c) => (
                      <button
                        key={c.code}
                        type="button"
                        onClick={() => {
                          setSelectedCode(c.code);
                          setActiveSection('research');
                          setSearchFocused(false);
                          setGlobalQuery('');
                        }}
                        className="w-full px-3 py-2 text-left hover:bg-[#F5F3EC] flex items-center justify-between text-xs cursor-pointer"
                      >
                        <div>
                          <span className="font-mono font-medium text-[#252821] block">{c.code}</span>
                          <span className="text-[11px] font-support text-[#5E6157]">{c.sectorLabel}</span>
                        </div>
                        <span className="font-mono text-[#687A52] tabular-nums">
                          {c.quantSummary.latestClose.toFixed(2)}
                        </span>
                      </button>
                    ))}
                    {searchResults.matchingCompanies.length === 0 && (
                      <p className="px-3 py-2.5 text-xs text-[#5E6157]">No matching issuers.</p>
                    )}
                  </div>
                  {searchResults.matchingViews.length > 0 && (
                    <>
                      <div className="px-3 py-2 border-t border-b border-[#D9D9D0] bg-[#F5F3EC] text-[10px] font-support uppercase tracking-wider text-[#5E6157]">
                        Sections
                      </div>
                      <div className="p-1">
                        {searchResults.matchingViews.map((v) => (
                          <button
                            key={v.id}
                            type="button"
                            onClick={() => {
                              setActiveSection(v.id);
                              setSearchFocused(false);
                              setGlobalQuery('');
                            }}
                            className="w-full px-2.5 py-1.5 rounded-[8px] text-left text-xs text-[#252821] hover:bg-[#F5F3EC] flex items-center justify-between cursor-pointer"
                          >
                            <span>{v.label}</span>
                            <ChevronRight className="w-3.5 h-3.5 text-[#A69D8C]" />
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Dataset Status Button */}
            <button
              type="button"
              onClick={() => setActiveSection('research')}
              title="Inspect or upload dataset"
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[10px] bg-[#FFFFFF] border border-[#D9D9D0] hover:border-[#687A52] text-[11px] font-mono text-[#5E6157] hover:text-[#252821] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Database className="w-3.5 h-3.5 text-[#687A52]" />
              <span>
                {selectedCompany.datasetSource === 'DEMO_DATA' ? 'DEMO DATA' : 'OFFICIAL UPLOAD'}
              </span>
            </button>

            {/* Notifications Popover */}
            <div ref={notifRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotificationsOpen((o) => !o);
                  setProfileMenuOpen(false);
                }}
                aria-label="Verification & Simulation Alerts"
                className="relative p-2 rounded-[10px] bg-[#FFFFFF] border border-[#D9D9D0] text-[#5E6157] hover:text-[#252821] hover:border-[#687A52] transition-colors cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {systemAlerts.length > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-[#A35241]" />
                )}
              </button>

              {notificationsOpen && (
                <div className="absolute right-0 mt-1.5 w-80 rounded-[12px] bg-[#FFFFFF] border border-[#D9D9D0] shadow-lg overflow-hidden z-40">
                  <div className="px-3.5 py-2.5 border-b border-[#D9D9D0] bg-[#F5F3EC] flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#252821]">
                      Alerts ({systemAlerts.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveSection('trust');
                        setNotificationsOpen(false);
                      }}
                      className="text-[11px] text-[#687A52] hover:underline cursor-pointer"
                    >
                      Trust Center
                    </button>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-[#D9D9D0]/60">
                    {systemAlerts.map((al) => (
                      <button
                        key={al.id}
                        type="button"
                        onClick={() => {
                          setActiveSection(al.target);
                          setNotificationsOpen(false);
                        }}
                        className="w-full px-3.5 py-2.5 text-left hover:bg-[#F5F3EC] flex items-start gap-2.5 cursor-pointer"
                      >
                        <ShieldAlert
                          className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                            al.severity === 'danger' ? 'text-[#A35241]' : 'text-[#8B8170]'
                          }`}
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-mono text-[#252821] truncate">{al.title}</p>
                          <p className="text-[11px] font-support text-[#5E6157] line-clamp-2 mt-0.5">{al.detail}</p>
                        </div>
                      </button>
                    ))}
                    {systemAlerts.length === 0 && (
                      <p className="px-3.5 py-5 text-xs text-[#5E6157] text-center">
                        No flagged alerts or shock events logged.
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Profile Avatar Menu */}
            <div ref={profileRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen((o) => !o);
                  setNotificationsOpen(false);
                }}
                aria-label="Account Menu"
                className="inline-flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-[10px] bg-[#FFFFFF] border border-[#D9D9D0] hover:border-[#687A52] transition-colors cursor-pointer"
              >
                {user?.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={displayUserName}
                    className="w-6 h-6 rounded-md object-cover"
                  />
                ) : (
                  <div className="w-6 h-6 rounded-md bg-[#E8E7DF] flex items-center justify-center text-[10px] font-mono font-semibold text-[#252821]">
                    {initials}
                  </div>
                )}
                <span className="hidden sm:inline text-xs font-medium text-[#252821] max-w-[110px] truncate">
                  {user ? displayUserName : 'Sign In'}
                </span>
              </button>

              {profileMenuOpen && (
                <div className="absolute right-0 mt-1.5 w-60 rounded-[12px] bg-[#FFFFFF] border border-[#D9D9D0] shadow-lg overflow-hidden z-40">
                  <div className="px-3.5 py-3 border-b border-[#D9D9D0] bg-[#F5F3EC]">
                    <p className="text-xs font-semibold text-[#252821] truncate">{displayUserName}</p>
                    <p className="text-[11px] font-support text-[#5E6157] truncate mt-0.5">
                      {user?.email || 'Local workspace (not synced)'}
                    </p>
                  </div>
                  <div className="p-1.5 space-y-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveSection('settings');
                        setProfileMenuOpen(false);
                      }}
                      className="w-full px-2.5 py-2 rounded-[8px] text-left text-xs text-[#252821] hover:bg-[#F5F3EC] flex items-center gap-2 cursor-pointer"
                    >
                      <Settings className="w-3.5 h-3.5 text-[#5E6157]" />
                      Settings & Risk Guardrails
                    </button>
                    {authReady && (
                      <button
                        type="button"
                        onClick={user ? handleSignOut : handleSignIn}
                        className="w-full px-2.5 py-2 rounded-[8px] text-left text-xs text-[#687A52] font-medium hover:bg-[#F5F3EC] flex items-center gap-2 cursor-pointer"
                      >
                        {user ? (
                          <>
                            <LogOut className="w-3.5 h-3.5" />
                            Sign Out
                          </>
                        ) : (
                          <>
                            <LogIn className="w-3.5 h-3.5" />
                            Sign In with Google to Sync
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {authError && (
          <div className="mx-4 lg:mx-8 mt-3 px-4 py-2 rounded-[10px] bg-[#FFFFFF] border border-[#A35241]/45 text-xs text-[#A35241] flex items-center justify-between">
            <span>{authError}</span>
            <button
              type="button"
              onClick={() => setAuthError(null)}
              className="text-[#A35241] hover:text-[#252821] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Active View Viewport */}
        <main className="flex-1 p-5 lg:p-8 max-w-[1380px] w-full mx-auto">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeSection}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -3 }}
              transition={{ duration: 0.15 }}
            >
              {activeSection === 'overview' && (
                <OverviewView
                  companies={companies}
                  selectedCompany={selectedCompany}
                  researchRuns={researchRuns}
                  trustAudits={trustAudits}
                  portfolio={portfolio}
                  isSystemRunning={isSystemRunning}
                  onSelectCompany={(code) => {
                    setSelectedCode(code);
                    setActiveSection('research');
                  }}
                  onNavigate={setActiveSection}
                />
              )}

              {activeSection === 'research' && (
                <ResearchDeskView
                  companies={companies}
                  selectedCompany={selectedCompany}
                  researchRuns={researchRuns}
                  onSelectCompany={setSelectedCode}
                  onUpdateDataset={(parsed, notice) => {
                    setCompanies(parsed);
                    if (!parsed.some((c) => c.code === selectedCode)) {
                      setSelectedCode(parsed[0].code);
                    }
                    pushToast('success', 'Dataset Loaded', notice);
                  }}
                  onResetDemo={() => {
                    setCompanies(DEMO_COMPANIES);
                    setSelectedCode(DEMO_COMPANIES[0].code);
                    pushToast('info', 'Demo Pack Restored', 'Active universe reverted to seeded dataset.');
                  }}
                  onNavigate={setActiveSection}
                />
              )}

              {activeSection === 'arena' && (
                <AgentArenaView
                  companies={companies}
                  selectedCompany={selectedCompany}
                  defaultHorizonWeeks={settings.defaultHorizonWeeks}
                  latestAnalysis={baselineByCompany[selectedCompany.code] ?? null}
                  onSelectCompany={setSelectedCode}
                  onAnalysisComplete={handleAnalysisComplete}
                  onRunningChange={handleRunningChange}
                  onNavigate={setActiveSection}
                />
              )}

              {activeSection === 'forecast' && (
                <ForecastLabView
                  companies={companies}
                  selectedCompany={selectedCompany}
                  researchRuns={researchRuns}
                  onSelectCompany={setSelectedCode}
                  onAnalysisComplete={handleAnalysisComplete}
                  onResolveOutcome={handleResolveOutcome}
                  onDeleteRun={handleDeleteRun}
                  onRunningChange={handleRunningChange}
                />
              )}

              {activeSection === 'trust' && (
                <TrustCenterView
                  companies={companies}
                  selectedCompany={selectedCompany}
                  trustAudits={trustAudits}
                  researchRuns={researchRuns}
                  onSelectCompany={setSelectedCode}
                  onSaveAudit={handleSaveAudit}
                  onRunningChange={handleRunningChange}
                />
              )}

              {activeSection === 'portfolio' && (
                <PortfolioManagerView
                  companies={companies}
                  portfolio={portfolio}
                  onUpdatePortfolio={handleUpdatePortfolio}
                  onToast={pushToast}
                />
              )}

              {activeSection === 'shock' && (
                <MarketShockView
                  companies={companies}
                  selectedCompany={selectedCompany}
                  defaultHorizonWeeks={settings.defaultHorizonWeeks}
                  baselineByCompany={baselineByCompany}
                  shockComparisonByCompany={shockComparisonByCompany}
                  shockHistory={shockHistory}
                  onSelectCompany={setSelectedCode}
                  onBaselineGenerated={handleAnalysisComplete}
                  onShockCompleted={handleShockCompleted}
                  onRunningChange={handleRunningChange}
                />
              )}

              {activeSection === 'reports' && (
                <ReportsView
                  companies={companies}
                  researchRuns={researchRuns}
                  portfolio={portfolio}
                  onToast={pushToast}
                />
              )}

              {activeSection === 'settings' && (
                <SettingsView
                  settings={settings}
                  datasetSource={selectedCompany.datasetSource}
                  isSignedIn={Boolean(user)}
                  onSaveSettings={handleSaveSettings}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <SentrixTerminal />
    </ErrorBoundary>
  );
}
