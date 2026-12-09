import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase.ts';
import type {
  PaperPortfolioState,
  SavedResearchRun,
  SavedShockEvent,
  TrustItemAudit,
  UserRiskSettings,
} from '../types/sentrix.ts';

function toIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function stripUndefined<T>(val: T): T {
  return JSON.parse(JSON.stringify(val)) as T;
}

export function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
}

export async function ensureUserProfile(
  uid: string,
  displayName: string,
  email: string
): Promise<UserRiskSettings> {
  const ref = doc(db, 'users', uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      return {
        uid,
        displayName: String(data.displayName || displayName),
        email: String(data.email || email),
        maxPositionPct: Number(data.maxPositionPct ?? 25),
        maxSectorPct: Number(data.maxSectorPct ?? 45),
        maxDrawdownPct: Number(data.maxDrawdownPct ?? 12),
        defaultHorizonWeeks: Number(data.defaultHorizonWeeks ?? 4),
      };
    }

    const defaults: UserRiskSettings = {
      uid,
      displayName: (displayName || 'Analyst').slice(0, 120),
      email: email.slice(0, 200),
      maxPositionPct: 25,
      maxSectorPct: 45,
      maxDrawdownPct: 12,
      defaultHorizonWeeks: 4,
    };

    await setDoc(ref, {
      ...defaults,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return defaults;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}

export async function updateUserRiskSettings(settings: UserRiskSettings): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid || uid !== settings.uid) return;
  const ref = doc(db, 'users', uid);
  try {
    await updateDoc(ref, {
      displayName: settings.displayName.slice(0, 120),
      maxPositionPct: Math.min(100, Math.max(1, settings.maxPositionPct)),
      maxSectorPct: Math.min(100, Math.max(5, settings.maxSectorPct)),
      maxDrawdownPct: Math.min(100, Math.max(1, settings.maxDrawdownPct)),
      defaultHorizonWeeks: Math.min(52, Math.max(1, Math.round(settings.defaultHorizonWeeks))),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function loadResearchRuns(uid: string): Promise<SavedResearchRun[]> {
  const path = 'researchRuns';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId),
        companyCode: String(data.companyCode),
        datasetSource: data.datasetSource,
        isShockSimulation: Boolean(data.isShockSimulation),
        shockScenario: String(data.shockScenario || 'BASELINE'),
        horizonWeeks: Number(data.horizonWeeks || 4),
        outperformProbability: Number(data.outperformProbability ?? 50),
        alternativeProbability: Number(data.alternativeProbability ?? 50),
        directionalBias: data.directionalBias,
        confidenceLevel: data.confidenceLevel,
        status: data.status,
        revealedOutcome: data.revealedOutcome as 0 | 1 | undefined,
        brierScore: typeof data.brierScore === 'number' ? data.brierScore : undefined,
        summaryThesis: String(data.summaryThesis || ''),
        payload: data.payload,
        createdAt: toIso(data.createdAt),
        updatedAt: toIso(data.updatedAt),
      } as SavedResearchRun;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveResearchRun(run: SavedResearchRun): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const id = sanitizeId(run.id);
  const ref = doc(db, 'researchRuns', id);
  try {
    const cleanThesis = (run.summaryThesis || 'Multi-agent research synthesis completed.').trim().slice(0, 4000);
    await setDoc(ref, {
      id,
      ownerId: uid,
      companyCode: (run.companyCode || 'Company').trim().slice(0, 40),
      datasetSource: run.datasetSource,
      isShockSimulation: Boolean(run.isShockSimulation),
      shockScenario: (run.shockScenario || 'BASELINE').slice(0, 60),
      horizonWeeks: Math.min(52, Math.max(1, Math.round(run.horizonWeeks || 4))),
      outperformProbability: Math.min(100, Math.max(0, Number(run.outperformProbability ?? 50))),
      alternativeProbability: Math.min(100, Math.max(0, Number(run.alternativeProbability ?? 50))),
      directionalBias: run.directionalBias,
      confidenceLevel: run.confidenceLevel,
      status: 'ACTIVE',
      summaryThesis: cleanThesis.length > 0 ? cleanThesis : 'Multi-agent research synthesis completed.',
      payload: stripUndefined(run.payload),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `researchRuns/${id}`);
  }
}

export async function resolveResearchForecast(
  runId: string,
  outcome: 0 | 1,
  brierScore: number
): Promise<void> {
  const id = sanitizeId(runId);
  const ref = doc(db, 'researchRuns', id);
  try {
    await updateDoc(ref, {
      status: 'RESOLVED',
      revealedOutcome: outcome,
      brierScore,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `researchRuns/${id}`);
  }
}

export async function deleteResearchRun(runId: string): Promise<void> {
  const id = sanitizeId(runId);
  const ref = doc(db, 'researchRuns', id);
  try {
    await deleteDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `researchRuns/${id}`);
  }
}

export async function loadTrustAudits(uid: string): Promise<Array<TrustItemAudit & { companyCode: string; createdAt: string }>> {
  const path = 'trustAudits';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        companyCode: String(data.companyCode),
        sourceName: String(data.sourceName),
        claimText: String(data.claimText),
        riskClassification: data.riskClassification,
        verificationResult: data.verificationResult,
        injectionDetected: Boolean(data.injectionDetected),
        reasoning: String(data.reasoning),
        datasetReference: 'Persisted Trust Audit',
        createdAt: toIso(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveTrustAudit(
  companyCode: string,
  audit: TrustItemAudit
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const id = sanitizeId(audit.id || `audit_${Date.now()}`);
  const ref = doc(db, 'trustAudits', id);
  try {
    await setDoc(ref, {
      id,
      ownerId: uid,
      companyCode: (companyCode || 'Company').trim().slice(0, 40),
      sourceName: (audit.sourceName || 'External Feed').trim().slice(0, 160),
      claimText: (audit.claimText || 'Audited claim').trim().slice(0, 2000),
      riskClassification: audit.riskClassification,
      verificationResult: audit.verificationResult,
      injectionDetected: Boolean(audit.injectionDetected),
      reasoning: (audit.reasoning || 'Audited against active dataset.').trim().slice(0, 2000),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `trustAudits/${id}`);
  }
}

export async function loadOrCreatePortfolio(uid: string): Promise<PaperPortfolioState> {
  const ref = doc(db, 'portfolios', uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      return {
        ownerId: uid,
        initialCapital: Number(data.initialCapital ?? 1000000),
        cashBalance: Number(data.cashBalance ?? 1000000),
        maxPositionPct: Number(data.maxPositionPct ?? 25),
        maxSectorPct: Number(data.maxSectorPct ?? 45),
        maxDrawdownPct: Number(data.maxDrawdownPct ?? 12),
        watchlist: Array.isArray(data.watchlist) ? data.watchlist : [],
        positions: Array.isArray(data.positions) ? data.positions : [],
        updatedAt: toIso(data.updatedAt),
      };
    }

    const initial: PaperPortfolioState = {
      ownerId: uid,
      initialCapital: 1000000,
      cashBalance: 1000000,
      maxPositionPct: 25,
      maxSectorPct: 45,
      maxDrawdownPct: 12,
      watchlist: ['Company A17', 'Company E52'],
      positions: [],
      updatedAt: new Date().toISOString(),
    };

    await setDoc(ref, {
      ownerId: uid,
      initialCapital: initial.initialCapital,
      cashBalance: initial.cashBalance,
      maxPositionPct: initial.maxPositionPct,
      maxSectorPct: initial.maxSectorPct,
      maxDrawdownPct: initial.maxDrawdownPct,
      watchlist: initial.watchlist,
      positions: initial.positions,
      updatedAt: serverTimestamp(),
    });
    return initial;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `portfolios/${uid}`);
  }
}

export async function savePortfolioState(portfolio: PaperPortfolioState): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid || uid !== portfolio.ownerId) return;
  const ref = doc(db, 'portfolios', uid);
  try {
    await updateDoc(ref, {
      initialCapital: portfolio.initialCapital,
      cashBalance: Math.max(0, portfolio.cashBalance),
      maxPositionPct: portfolio.maxPositionPct,
      maxSectorPct: portfolio.maxSectorPct,
      maxDrawdownPct: portfolio.maxDrawdownPct,
      watchlist: stripUndefined(portfolio.watchlist.slice(0, 30)),
      positions: stripUndefined(portfolio.positions.slice(0, 25)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `portfolios/${uid}`);
  }
}

export async function loadShockEvents(uid: string): Promise<SavedShockEvent[]> {
  const path = 'shockEvents';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(20)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId),
        companyCode: String(data.companyCode),
        scenarioType: data.scenarioType,
        title: String(data.title),
        description: String(data.description),
        trustClassification: data.trustClassification,
        isHypothetical: Boolean(data.isHypothetical),
        horizonWeeks: 4,
        createdAt: toIso(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveShockEvent(event: SavedShockEvent): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const id = sanitizeId(event.id);
  const ref = doc(db, 'shockEvents', id);
  try {
    await setDoc(ref, {
      id,
      ownerId: uid,
      companyCode: event.companyCode.slice(0, 40),
      scenarioType: event.scenarioType,
      title: event.title.slice(0, 200),
      description: event.description.slice(0, 3000),
      trustClassification: event.trustClassification,
      isHypothetical: true,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `shockEvents/${id}`);
  }
}
