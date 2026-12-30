/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { UserCheck, LogOut, AlertTriangle, RefreshCw, Lock, KeyRound, Shield } from 'lucide-react';
import { onAuthStateChanged, type User as FirebaseAuthUser } from 'firebase/auth';
import { ProvinceId, Inmate, NationalInmateIndexItem, OperationalEvent, PnapUser } from './types/pnap';
import {
  MOCK_USERS,
  PROVINCES_DATA,
  buildProvincialCommandUser
} from './data/mockPnapData';
import { pnapStore } from './services/pnapStore';
import { offlineSyncWorker } from './services/offlineSyncWorker';
import {
  auth,
  signInWithGoogle,
  signInWithFirebaseCustomToken,
  signOutFirebase,
  fetchAuthenticatedPnapUser,
  formatFirebaseAuthError
} from './firebase';
import {
  ApiClientError,
  fetchAdminOverviewViaApi,
  fetchApiProvinceStats,
  fetchCurrentApiUser,
  fetchInmateByIdViaApi,
  fetchProvinceEstablishmentsViaApi,
  fetchProvinceInmatesViaApi,
  isApiConfigured,
  setupOperationalPinViaApi,
  subscribeApiUnauthorized,
  unlockSessionWithPinViaApi,
  verifyOperationalPinViaApi,
  type AdminOverviewResponse
} from './services/apiClient';
import {
  canEnterAdminPanel,
  type AdminSectionId,
  type OperationalViewId,
  type PrimaryOperationalId,
  type SecondaryOperationalId
} from './navigation/pnapNavigation';
import {
  formatScopeBreadcrumb,
  getDefaultOperationalViewForRole,
  getRoleWorkspacePolicy,
  isInmateInUserScope,
  isRoleAllowedInPrimaryArea,
  isRoleAllowedInSecondaryModule,
  resolveScopeEnvelope,
  sanitizePnapUserForClient
} from './utils/scopePolicy';
import {
  buildBoundProfileFromPnapUser,
  clearBoundOfficerProfile,
  hashPinForOfflineVault,
  loadBoundOfficerProfile,
  saveBoundOfficerProfile,
  verifyPinAgainstOfflineVault,
  type BoundOfficerVaultProfile
} from './utils/pinClientVault';
import { PnapLoginPortal, type LoginPortalMode } from './components/auth/PnapLoginPortal';
import { PnapHeader, type WorkspaceArea } from './components/layout/PnapHeader';
import { MobileBottomBar } from './components/layout/MobileBottomBar';
import { DesktopSidebar } from './components/layout/DesktopSidebar';
import { OperationalHome } from './components/operational/OperationalHome';
import { OperationalMoreMenu } from './components/operational/OperationalMoreMenu';
import { ModuleWorkspaceShell } from './components/operational/ModuleWorkspaceShell';
import { AdminShell } from './components/admin/AdminShell';
import {
  AdminAuthGateModal,
  type VerifiedAdminSession
} from './components/admin/AdminAuthGateModal';
import { NationalInmateSearch } from './components/NationalInmateSearch';
import { InmateDossierModal } from './components/InmateDossierModal';
import { EntradaSaidaModal } from './components/EntradaSaidaModal';
import { MovimentacaoPrisionalModal } from './components/MovimentacaoPrisionalModal';
import { OcorrenciasModal } from './components/OcorrenciasModal';
import { TransicaoModal } from './components/TransicaoModal';
import { VisitantesModal } from './components/VisitantesModal';
import { ProvisionamentoModal } from './components/ProvisionamentoModal';
import { OfflineSyncQueuePanel } from './components/shared/OfflineSyncQueuePanel';
import {
  isDevLabEnvironment,
  isEvaluationModeEnabled,
  PASSWORDLESS_TRIAL_ENABLED
} from './utils/envGuard';

const shouldBypassPinLock = () => PASSWORDLESS_TRIAL_ENABLED && isEvaluationModeEnabled();
import {
  buildEvaluationPnapUser,
  EVALUATION_ROLE_DEFINITIONS,
  getEvaluationProvincesList,
  type EvaluationRoleKey
} from './utils/evaluationPersona';
import type { ExitModality } from './types/pnap';

const DevArchiveLabView = React.lazy(() =>
  import('./components/devlab/DevArchiveLabView').then((m) => ({ default: m.DevArchiveLabView }))
);

const UNAUTHENTICATED_PLACEHOLDER_USER: PnapUser = {
  uid: '',
  profile: {
    uid: '',
    email: '',
    fullName: 'Terminal Bloqueado',
    rank: 'Sem Sessão',
    badgeNumber: '---',
    phone: '',
    status: 'suspended'
  },
  assignments: {
    role: 'OPERATIONAL_OFFICER',
    assignedProvinceId: 'huambo',
    permissions: []
  }
};

export default function App() {
  const [currentUser, setCurrentUser] = useState<PnapUser>(() => UNAUTHENTICATED_PLACEHOLDER_USER);
  const [isOfficialSession, setIsOfficialSession] = useState(false);
  const [isEvaluationSession, setIsEvaluationSession] = useState(false);
  const [selectedProvinceId, setSelectedProvinceId] = useState<ProvinceId>('huambo');

  // Separação oficial das duas áreas independentes (Área 01: Operacional | Área 02: Administração)
  const [activeArea, setActiveArea] = useState<WorkspaceArea>('operational');
  const [operationalView, setOperationalView] = useState<OperationalViewId>('home');
  const [adminSection, setAdminSection] = useState<AdminSectionId>('visao_nacional');

  // Modais operacionais e administrativos preservados
  const [activeModal, setActiveModal] = useState<
    | 'consultar'
    | 'movimentacao'
    | 'ocorrencias'
    | 'entrada_saida'
    | 'transferencias'
    | 'transicao'
    | 'visitantes'
    | 'mais_menu'
    | 'role_switcher'
    | 'provisionamento'
    | 'admin_auth_gate'
    | null
  >(null);
  const [entradaSaidaInitialTab, setEntradaSaidaInitialTab] = useState<
    'admissions' | 'releases' | 'transfers' | 'recapture' | 'passes' | 'new_admission' | 'new_exit'
  >('admissions');
  const [entradaSaidaExitModality, setEntradaSaidaExitModality] = useState<ExitModality | undefined>(
    undefined
  );
  const [selectedInmateForDossier, setSelectedInmateForDossier] = useState<Inmate | null>(null);
  const [dossierInitialTab, setDossierInitialTab] = useState<
    'profile' | 'legal' | 'health' | 'rehabilitation' | 'disciplinary'
  >('profile');
  const [transferTargetInmate, setTransferTargetInmate] = useState<NationalInmateIndexItem | null>(null);
  const [fullSearchInitialQuery, setFullSearchInitialQuery] = useState('');
  const [modalReturnTo, setModalReturnTo] = useState<'movimentacao' | 'consultar' | null>(null);
  const [movimentacaoInitialPanel, setMovimentacaoInitialPanel] = useState<
    'ledger' | 'external_escort'
  >('ledger');
  const [initialDisciplinaryCaseId, setInitialDisciplinaryCaseId] = useState<string | undefined>(undefined);
  const [initialRehabContext, setInitialRehabContext] = useState<
    | {
        tab?: 'OBSERVACAO' | 'PLANOS' | 'ENSINO' | 'TRABALHO' | 'PARECERES';
        recordId?: string;
        furId?: string;
      }
    | undefined
  >(undefined);
  const [initialPenalContext, setInitialPenalContext] = useState<
    | {
        tab?: 'PREVENTIVOS' | 'EXECUCAO_LC' | 'RECURSOS_MANDADOS' | 'COMUNICACOES';
        recordId?: string;
        furId?: string;
      }
    | undefined
  >(undefined);
  const [, setStoreTick] = useState(0);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseAuthUser | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [bannerNotice, setBannerNotice] = useState<string | null>(null);
  const [sessionAlert, setSessionAlert] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncingProvince, setSyncingProvince] = useState(false);
  const [syncRetryNonce, setSyncRetryNonce] = useState(0);
  const [offlineWorkerSnap, setOfflineWorkerSnap] = useState(() =>
    offlineSyncWorker.getSnapshot()
  );
  const [isNavigatorOnline, setIsNavigatorOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine
  );
  const [offlineQueueDrawerOpen, setOfflineQueueDrawerOpen] = useState(false);
  const [pendingExitGuardAction, setPendingExitGuardAction] = useState<
    | null
    | { kind: 'LOCK' }
    | { kind: 'SIGNOUT'; clearDeviceBinding: boolean }
  >(null);

  // Fase 2: Sessão Administrativa Verificada & Visão Nacional Real
  const [verifiedAdminSession, setVerifiedAdminSession] = useState<VerifiedAdminSession | null>(null);
  const [adminOverview, setAdminOverview] = useState<AdminOverviewResponse | null>(null);
  const [adminOverviewLoading, setAdminOverviewLoading] = useState(false);
  const [adminOverviewError, setAdminOverviewError] = useState<string | null>(null);

  const [sessionStage, setSessionStage] = useState<
    'BOOTING' | 'LOGIN_PORTAL' | 'PIN_SETUP' | 'PIN_LOCKED' | 'PROVISIONING_DENIED' | 'AUTHENTICATED'
  >('BOOTING');
  const [boundProfile, setBoundProfile] = useState<BoundOfficerVaultProfile | null>(() =>
    loadBoundOfficerProfile()
  );
  const [authError, setAuthError] = useState<string | null>(null);
  const [authInfo, setAuthInfo] = useState<string | null>(null);
  const [googleReauthSuggested, setGoogleReauthSuggested] = useState(false);
  const [isChangingExistingPin, setIsChangingExistingPin] = useState(false);
  const sessionUnlockedUidRef = useRef<string | null>(null);
  const activeSessionUidRef = useRef<string | null>(null);
  const justSignedInViaGoogleRef = useRef<boolean>(false);
  const authEventSeqRef = useRef(0);
  const lockTerminalRef = useRef<(options?: { skipQueuePrompt?: boolean }) => void>(() => {});

  const resetClientUiAndStoreSession = (options?: {
    preserveBannerNotice?: boolean;
    preserveAuthMessages?: boolean;
  }) => {
    offlineSyncWorker.resetWorkerState();
    pnapStore.resetSessionState({ clearOfflineQueues: false });
    activeSessionUidRef.current = null;
    sessionUnlockedUidRef.current = null;
    setCurrentUser(UNAUTHENTICATED_PLACEHOLDER_USER);
    setSelectedInmateForDossier(null);
    setDossierInitialTab('profile');
    setTransferTargetInmate(null);
    setFullSearchInitialQuery('');
    setModalReturnTo(null);
    setInitialDisciplinaryCaseId(undefined);
    setInitialRehabContext(undefined);
    setInitialPenalContext(undefined);
    setEntradaSaidaExitModality(undefined);
    setMovimentacaoInitialPanel('ledger');
    setVerifiedAdminSession(null);
    setAdminOverview(null);
    setAdminOverviewError(null);
    setSyncError(null);
    setSyncingProvince(false);
    setOfflineQueueDrawerOpen(false);
    setPendingExitGuardAction(null);
    setActiveArea('operational');
    setOperationalView('home');
    setActiveModal(null);
    setIsChangingExistingPin(false);
    if (!options?.preserveBannerNotice) {
      setBannerNotice(null);
    }
    if (!options?.preserveAuthMessages) {
      setAuthError(null);
      setAuthInfo(null);
    }
  };

  const applyRoleDirectLanding = (user: PnapUser) => {
    const policy = getRoleWorkspacePolicy(user.assignments.role);
    const defaultView = getDefaultOperationalViewForRole(user.assignments.role);

    setActiveArea('operational');
    setSelectedInmateForDossier(null);
    setDossierInitialTab('profile');
    setInitialDisciplinaryCaseId(undefined);
    setInitialRehabContext(undefined);
    setInitialPenalContext(undefined);
    setModalReturnTo(null);
    setTransferTargetInmate(null);
    setEntradaSaidaExitModality(undefined);
    setMovimentacaoInitialPanel('ledger');

    if (
      user.assignments.role !== 'CENTRAL_ADMIN' &&
      user.assignments.assignedProvinceId !== 'all'
    ) {
      setSelectedProvinceId(user.assignments.assignedProvinceId as ProvinceId);
    } else if (user.assignments.assignedProvinceId === 'all') {
      setSelectedProvinceId((prev) => prev || 'luanda');
    }

    setOperationalView(defaultView);
    if (defaultView === 'movimentacao') {
      setActiveModal('movimentacao');
    } else if (defaultView === 'visitas') {
      setActiveModal('visitantes');
    } else if (defaultView === 'ocorrencias') {
      setActiveModal('ocorrencias');
    } else {
      setActiveModal(null);
    }

    if (!policy.canAccessAdminGate) {
      setVerifiedAdminSession(null);
    }
  };

  useEffect(() => {
    const unsubStore = pnapStore.subscribe(() => setStoreTick((t) => t + 1));
    const unsubWorker = offlineSyncWorker.subscribe(() =>
      setOfflineWorkerSnap(offlineSyncWorker.getSnapshot())
    );
    const onOnline = () => setIsNavigatorOnline(true);
    const onOffline = () => setIsNavigatorOnline(false);
    if (typeof window !== 'undefined') {
      window.addEventListener('online', onOnline);
      window.addEventListener('offline', onOffline);
    }
    return () => {
      unsubStore();
      unsubWorker();
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', onOnline);
        window.removeEventListener('offline', onOffline);
      }
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (sessionStage !== 'AUTHENTICATED') return;
      const rolePolicy = getRoleWorkspacePolicy(currentUser.assignments.role);
      const fallbackView = rolePolicy.canAccessOperationalHome
        ? 'home'
        : getDefaultOperationalViewForRole(currentUser.assignments.role);

      if (selectedInmateForDossier) {
        setSelectedInmateForDossier(null);
        setDossierInitialTab('profile');
        return;
      }
      if ((activeModal === 'entrada_saida' || activeModal === 'transicao') && modalReturnTo) {
        const prev = modalReturnTo;
        setModalReturnTo(null);
        setTransferTargetInmate(null);
        setEntradaSaidaExitModality(undefined);
        setActiveModal(prev);
        return;
      }
      if (activeModal) {
        setModalReturnTo(null);
        setTransferTargetInmate(null);
        setEntradaSaidaExitModality(undefined);
        setFullSearchInitialQuery('');
        if (
          activeModal === 'movimentacao' ||
          activeModal === 'entrada_saida' ||
          activeModal === 'transferencias' ||
          activeModal === 'transicao' ||
          activeModal === 'visitantes' ||
          activeModal === 'ocorrencias'
        ) {
          setOperationalView(fallbackView);
        }
        setActiveModal(null);
        return;
      }
      if (operationalView !== fallbackView) {
        setOperationalView(fallbackView);
        return;
      }
      if (activeArea === 'admin') {
        setActiveArea('operational');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    sessionStage,
    currentUser.assignments.role,
    selectedInmateForDossier,
    activeModal,
    modalReturnTo,
    operationalView,
    activeArea
  ]);

  // Inactivity Idle Lock (15 minutes)
  useEffect(() => {
    if (sessionStage !== 'AUTHENTICATED') return;
    let idleTimer: NodeJS.Timeout;
    const IDLE_TIMEOUT_MS = 15 * 60 * 1000;

    const resetTimer = () => {
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        lockTerminalRef.current({ skipQueuePrompt: true });
        setBannerNotice('Terminal bloqueado automaticamente por inatividade (15 min).');
      }, IDLE_TIMEOUT_MS);
    };

    const events = ['mousemove', 'keydown', 'click', 'touchstart', 'scroll'];
    events.forEach((ev) => window.addEventListener(ev, resetTimer));
    resetTimer();

    return () => {
      clearTimeout(idleTimer);
      events.forEach((ev) => window.removeEventListener(ev, resetTimer));
    };
  }, [sessionStage]);

  // Verified Admin Session Expiration Check
  useEffect(() => {
    if (!verifiedAdminSession) return;
    const interval = setInterval(() => {
      if (verifiedAdminSession.expiresAt && new Date(verifiedAdminSession.expiresAt).getTime() <= Date.now()) {
        handleLockAdminSession();
        setBannerNotice('Sessão administrativa expirada por tempo limite.');
      }
    }, 10000);
    return () => clearInterval(interval);
  }, [verifiedAdminSession]);

  useEffect(() => {
    return subscribeApiUnauthorized((msg) => {
      setIsOfficialSession(false);
      setIsEvaluationSession(false);
      resetClientUiAndStoreSession({ preserveBannerNotice: true });
      setSessionAlert(msg);
      const saved = loadBoundOfficerProfile();
      setBoundProfile(saved);
      setSessionStage(
        !shouldBypassPinLock() && saved && !saved.isDemoBinding ? 'PIN_LOCKED' : 'LOGIN_PORTAL'
      );
    });
  }, []);

  const syncFirebaseUserSession = async (user: FirebaseAuthUser) => {
    const previousUid = activeSessionUidRef.current;
    if (previousUid && previousUid !== user.uid) {
      resetClientUiAndStoreSession();
      const prevBound = loadBoundOfficerProfile();
      if (prevBound && prevBound.uid !== user.uid) {
        clearBoundOfficerProfile();
        setBoundProfile(null);
      }
    }

    try {
      const officialRaw = isApiConfigured()
        ? await fetchCurrentApiUser().catch((err) => {
            if (err instanceof ApiClientError && (err.status === 403 || err.status === 404)) {
              throw err;
            }
            return fetchAuthenticatedPnapUser(user.uid);
          })
        : await fetchAuthenticatedPnapUser(user.uid);

      if (!officialRaw) {
        setIsOfficialSession(false);
        resetClientUiAndStoreSession({ preserveAuthMessages: true });
        setAuthError(
          'Esta conta Google ainda não possui perfil provisionado na matriz PNAP (pnap_users). Partilhe o UID com a Direcção Geral Central.'
        );
        setSessionStage('PROVISIONING_DENIED');
        return;
      }

      const officialUser = sanitizePnapUserForClient(officialRaw);
      if (officialUser.profile?.status !== 'active') {
        setIsOfficialSession(false);
        resetClientUiAndStoreSession({ preserveAuthMessages: true });
        setAuthError('Esta conta institucional encontra-se suspensa ou inativa na PNAP.');
        setSessionStage('PROVISIONING_DENIED');
        return;
      }

      if (activeSessionUidRef.current && activeSessionUidRef.current !== officialUser.uid) {
        pnapStore.resetSessionState({ clearOfflineQueues: false });
      }
      activeSessionUidRef.current = officialUser.uid;
      setIsOfficialSession(true);
      setIsEvaluationSession(false);
      setSessionAlert(null);
      setAuthError(null);
      setCurrentUser(officialUser);
      if (!canEnterAdminPanel(officialUser.assignments.role)) {
        setVerifiedAdminSession(null);
        setActiveArea('operational');
      }

      const stored = loadBoundOfficerProfile();
      if (stored && stored.uid !== officialUser.uid) {
        clearBoundOfficerProfile();
      }
      const sameBound = stored && stored.uid === officialUser.uid ? stored : null;
      const updatedBound = buildBoundProfileFromPnapUser(officialUser, { isDemoBinding: false });
      saveBoundOfficerProfile(updatedBound);
      setBoundProfile(updatedBound);

      const hasPinOnServer = Boolean(officialUser.pinStatus?.hasPinConfigured);
      const hasOfflineVaultPin = Boolean(sameBound?.offlinePinHash && sameBound?.offlinePinSalt);
      const hasPinConfigured = isApiConfigured()
        ? hasPinOnServer || hasOfflineVaultPin
        : hasOfflineVaultPin;

      if (!hasPinConfigured) {
        pnapStore.setActiveSessionUid(null);
        setIsChangingExistingPin(false);
        setSessionStage('PIN_SETUP');
        return;
      }

      if (
        sessionUnlockedUidRef.current === officialUser.uid ||
        justSignedInViaGoogleRef.current
      ) {
        justSignedInViaGoogleRef.current = false;
        sessionUnlockedUidRef.current = officialUser.uid;
        pnapStore.setActiveSessionUid(officialUser.uid);
        applyRoleDirectLanding(officialUser);
        setSessionStage('AUTHENTICATED');
      } else {
        pnapStore.resetSessionState({ clearOfflineQueues: false });
        pnapStore.setActiveSessionUid(null);
        setSessionStage(shouldBypassPinLock() ? 'LOGIN_PORTAL' : 'PIN_LOCKED');
      }
    } catch (err) {
      setIsOfficialSession(false);
      resetClientUiAndStoreSession({ preserveAuthMessages: true });
      const msg =
        err instanceof ApiClientError && err.code === 'USER_NOT_PROVISIONED_IN_PNAP'
          ? 'Conta Google sem perfil ativo provisionado em pnap_users. Solicite ativação à Direcção Geral.'
          : err instanceof ApiClientError && err.code === 'ACCOUNT_SUSPENDED'
          ? 'Conta institucional suspensa. Contacte a Direcção Geral.'
          : err instanceof Error
          ? err.message
          : 'Não foi possível validar o perfil oficial da sessão.';
      setAuthError(msg);
      setSessionStage('PROVISIONING_DENIED');
    }
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      const seq = ++authEventSeqRef.current;
      setFirebaseUser(user);
      if (!user) {
        setIsOfficialSession(false);
        setIsEvaluationSession(false);
        resetClientUiAndStoreSession();
        const saved = loadBoundOfficerProfile();
        setBoundProfile(saved);
        if (!shouldBypassPinLock() && saved && !saved.isDemoBinding) {
          setSessionStage('PIN_LOCKED');
        } else {
          setSessionStage('LOGIN_PORTAL');
        }
        return;
      }

      setVerifiedAdminSession((prev) => {
        if (prev && prev.uid !== user.uid) {
          setActiveArea('operational');
          setAdminOverview(null);
          return null;
        }
        return prev;
      });
      if (seq !== authEventSeqRef.current) return;
      await syncFirebaseUserSession(user);
    });
    return () => {
      authEventSeqRef.current += 1;
      unsubscribe();
    };
  }, []);

  const apiActive = Boolean(
    isApiConfigured() &&
      firebaseUser &&
      isOfficialSession &&
      !isEvaluationSession &&
      sessionStage === 'AUTHENTICATED'
  );

  useEffect(() => {
    if (!apiActive) {
      setSyncingProvince(false);
      setSyncError(null);
      return;
    }
    let mounted = true;
    const syncProvince = async () => {
      setSyncingProvince(true);
      setSyncError(null);
      try {
        const [inmRes, estRes, statsRes] = await Promise.allSettled([
          fetchProvinceInmatesViaApi(selectedProvinceId),
          fetchProvinceEstablishmentsViaApi(selectedProvinceId),
          fetchApiProvinceStats()
        ]);
        if (!mounted) return;
        const errors: string[] = [];
        if (inmRes.status === 'fulfilled') {
          pnapStore.syncLiveInmates(selectedProvinceId, inmRes.value.inmates);
        } else {
          errors.push(
            inmRes.reason instanceof Error ? inmRes.reason.message : 'reclusos'
          );
        }
        if (estRes.status === 'fulfilled') {
          pnapStore.syncLiveEstablishments(selectedProvinceId, estRes.value.establishments);
        } else {
          errors.push(
            estRes.reason instanceof Error ? estRes.reason.message : 'estabelecimentos'
          );
        }
        if (statsRes.status === 'fulfilled') {
          pnapStore.syncLiveProvinceStats(statsRes.value.stats, true);
        } else {
          errors.push(
            statsRes.reason instanceof Error ? statsRes.reason.message : 'estatísticas'
          );
        }
        if (errors.length > 0) {
          setSyncError(`Falha na sincronização com o servidor: ${errors[0]}`);
        }
      } catch (err) {
        if (mounted) {
          setSyncError(
            err instanceof Error ? err.message : 'Falha de comunicação com o servidor PNAP.'
          );
        }
      } finally {
        if (mounted) setSyncingProvince(false);
      }
    };
    void syncProvince();
    return () => {
      mounted = false;
    };
  }, [apiActive, selectedProvinceId, currentUser.uid, syncRetryNonce]);

  useEffect(() => {
    if (!apiActive || !currentUser.uid) {
      offlineSyncWorker.detachNetworkListeners();
      return;
    }
    const detach = offlineSyncWorker.attachNetworkListeners();
    if (isNavigatorOnline) {
      void offlineSyncWorker.resumeAfterAuth();
    } else {
      offlineSyncWorker.scheduleNextBackoffCheck(currentUser.uid);
    }
    return () => {
      detach();
    };
  }, [apiActive, currentUser.uid, isNavigatorOnline]);

  const handleFirebaseSignIn = async () => {
    setAuthBusy(true);
    setAuthError(null);
    setAuthInfo(null);
    setGoogleReauthSuggested(false);
    try {
      justSignedInViaGoogleRef.current = true;
      const signed = await signInWithGoogle();
      setSessionAlert(null);
      setBannerNotice(`Sessão institucional autenticada: ${signed.email || signed.uid}`);
    } catch (err) {
      justSignedInViaGoogleRef.current = false;
      const msg = formatFirebaseAuthError(err);
      setAuthError(msg);
      setBannerNotice(msg);
    } finally {
      setAuthBusy(false);
    }
  };

  const handleFirebaseSignOut = async (
    clearDeviceBinding = true,
    options?: { skipQueuePrompt?: boolean }
  ) => {
    if (!options?.skipQueuePrompt && sessionStage === 'AUTHENTICATED' && currentUser.uid) {
      const warning = pnapStore.getOfflineQueueWarningSummary(currentUser.uid);
      if (warning.hasWarning) {
        setPendingExitGuardAction({ kind: 'SIGNOUT', clearDeviceBinding });
        return;
      }
    }
    setPendingExitGuardAction(null);
    setAuthBusy(true);
    justSignedInViaGoogleRef.current = false;
    try {
      if (isEvaluationSession) {
        setIsEvaluationSession(false);
        resetClientUiAndStoreSession();
        setSessionStage('LOGIN_PORTAL');
        setBannerNotice('Sessão de avaliação terminada.');
        return;
      }
      if (clearDeviceBinding) {
        clearBoundOfficerProfile();
        setBoundProfile(null);
      }
      if (auth.currentUser) {
        await signOutFirebase();
      }
      setIsOfficialSession(false);
      setIsEvaluationSession(false);
      setSessionAlert(null);
      resetClientUiAndStoreSession();
      setSessionStage(clearDeviceBinding || shouldBypassPinLock() ? 'LOGIN_PORTAL' : 'PIN_LOCKED');
      setBannerNotice('Sessão terminada com segurança.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLockTerminal = (options?: { skipQueuePrompt?: boolean }) => {
    if (!options?.skipQueuePrompt && sessionStage === 'AUTHENTICATED' && currentUser.uid) {
      const warning = pnapStore.getOfflineQueueWarningSummary(currentUser.uid);
      if (warning.hasWarning) {
        setPendingExitGuardAction({ kind: 'LOCK' });
        return;
      }
    }
    setPendingExitGuardAction(null);
    const lockedUser = currentUser;
    const wasOfficial = isOfficialSession;
    const wasEvaluation = isEvaluationSession;

    if (wasOfficial && lockedUser.uid) {
      const updated = buildBoundProfileFromPnapUser(lockedUser, { isDemoBinding: false });
      saveBoundOfficerProfile(updated);
      setBoundProfile(updated);
    }

    resetClientUiAndStoreSession({ preserveBannerNotice: true });

    if (wasEvaluation) {
      setIsEvaluationSession(false);
      setAuthInfo('Sessão de avaliação concluída. Selecione outra província ou cargo.');
      setSessionStage('LOGIN_PORTAL');
      return;
    }

    if (!shouldBypassPinLock() && (boundProfile || wasOfficial)) {
      setAuthInfo('Terminal bloqueado. Introduza o seu PIN numérico para retomar.');
      setSessionStage('PIN_LOCKED');
    } else {
      setAuthInfo('Sessão terminada. Utilize Login/Teste para aceder.');
      setSessionStage('LOGIN_PORTAL');
    }
  };
  lockTerminalRef.current = handleLockTerminal;

  const handleSubmitPinSetup = async (newPin: string, currentPin?: string) => {
    setAuthBusy(true);
    setAuthError(null);
    setAuthInfo(null);
    try {
      let updatedUser = currentUser;
      const vaultHash = await hashPinForOfflineVault(currentUser.uid, newPin);

      if (isApiConfigured() && auth.currentUser) {
        const res = await setupOperationalPinViaApi({
          pin: newPin,
          ...(currentPin ? { currentPin } : {})
        });
        updatedUser = sanitizePnapUserForClient(res.user);
      } else {
        updatedUser = {
          ...currentUser,
          pinStatus: {
            hasPinConfigured: true,
            pinLength: vaultHash.pinLength,
            pinUpdatedAt: new Date().toISOString()
          }
        };
      }

      setCurrentUser(updatedUser);
      const updatedBound = buildBoundProfileFromPnapUser(updatedUser, {
        pinLength: vaultHash.pinLength,
        offlinePinHash: vaultHash.hash,
        offlinePinSalt: vaultHash.salt,
        isDemoBinding: !isOfficialSession
      });
      saveBoundOfficerProfile(updatedBound);
      setBoundProfile(updatedBound);

      sessionUnlockedUidRef.current = updatedUser.uid;
      activeSessionUidRef.current = updatedUser.uid;
      pnapStore.setActiveSessionUid(updatedUser.uid);
      if (!isChangingExistingPin) {
        applyRoleDirectLanding(updatedUser);
      }
      setIsChangingExistingPin(false);
      setSessionStage('AUTHENTICATED');
      setBannerNotice(
        isChangingExistingPin
          ? 'PIN operacional atualizado com sucesso.'
          : 'PIN operacional configurado. Nos próximos acessos utilize apenas este PIN.'
      );
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Não foi possível guardar o PIN operacional.'
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSubmitPinUnlock = async (pin: string) => {
    setAuthBusy(true);
    setAuthError(null);
    setAuthInfo(null);
    setGoogleReauthSuggested(false);
    try {
      if (isApiConfigured() && auth.currentUser) {
        const res = await verifyOperationalPinViaApi(pin);
        const verifiedUser = sanitizePnapUserForClient(res.user);
        pnapStore.resetSessionState({ clearOfflineQueues: false });
        pnapStore.setActiveSessionUid(verifiedUser.uid);
        activeSessionUidRef.current = verifiedUser.uid;
        setCurrentUser(verifiedUser);
        setIsOfficialSession(true);
        setIsEvaluationSession(false);
        const updatedBound = buildBoundProfileFromPnapUser(verifiedUser, { isDemoBinding: false });
        saveBoundOfficerProfile(updatedBound);
        setBoundProfile(updatedBound);
        sessionUnlockedUidRef.current = verifiedUser.uid;
        applyRoleDirectLanding(verifiedUser);
        setSessionStage('AUTHENTICATED');
        return;
      }

      if (isApiConfigured() && boundProfile && !boundProfile.isDemoBinding) {
        try {
          const res = await unlockSessionWithPinViaApi(boundProfile.uid, pin);
          if (res.customToken) {
            const verifiedUser = sanitizePnapUserForClient(res.user);
            pnapStore.resetSessionState({ clearOfflineQueues: false });
            pnapStore.setActiveSessionUid(verifiedUser.uid);
            activeSessionUidRef.current = verifiedUser.uid;
            sessionUnlockedUidRef.current = verifiedUser.uid;
            await signInWithFirebaseCustomToken(res.customToken);
            setCurrentUser(verifiedUser);
            setIsOfficialSession(true);
            setIsEvaluationSession(false);
            const updatedBound = buildBoundProfileFromPnapUser(verifiedUser, {
              isDemoBinding: false
            });
            saveBoundOfficerProfile(updatedBound);
            setBoundProfile(updatedBound);
            applyRoleDirectLanding(verifiedUser);
            setSessionStage('AUTHENTICATED');
            return;
          }
        } catch (err) {
          if (
            err instanceof ApiClientError &&
            err.code === 'GOOGLE_REAUTH_REQUIRED_FOR_PIN'
          ) {
            setGoogleReauthSuggested(true);
            setAuthInfo(err.message);
            return;
          }
          throw err;
        }
      }

      if (boundProfile?.offlinePinHash && boundProfile?.offlinePinSalt) {
        const offlineRes = await verifyPinAgainstOfflineVault(boundProfile, pin);
        setBoundProfile(loadBoundOfficerProfile());
        if (!offlineRes.verified) {
          setAuthError(offlineRes.error || 'PIN incorreto.');
          return;
        }
        if (
          auth.currentUser &&
          currentUser.uid &&
          auth.currentUser.uid === boundProfile.uid &&
          currentUser.uid === boundProfile.uid
        ) {
          pnapStore.setActiveSessionUid(currentUser.uid);
          activeSessionUidRef.current = currentUser.uid;
          sessionUnlockedUidRef.current = currentUser.uid;
          applyRoleDirectLanding(currentUser);
          setSessionStage('AUTHENTICATED');
          return;
        }
        if (auth.currentUser && boundProfile.uid === auth.currentUser.uid) {
          const fetchedRaw = await fetchAuthenticatedPnapUser(auth.currentUser.uid);
          if (fetchedRaw) {
            const fetchedUser = sanitizePnapUserForClient(fetchedRaw);
            pnapStore.setActiveSessionUid(fetchedUser.uid);
            activeSessionUidRef.current = fetchedUser.uid;
            setCurrentUser(fetchedUser);
            setIsOfficialSession(true);
            sessionUnlockedUidRef.current = fetchedUser.uid;
            applyRoleDirectLanding(fetchedUser);
            setSessionStage('AUTHENTICATED');
            return;
          }
        }
        if (isDevLabEnvironment()) {
          const demoMatch =
            MOCK_USERS.find((u) => u.uid === boundProfile.uid);
          if (demoMatch) {
            pnapStore.enterSandboxDemoMode(demoMatch.uid);
            activeSessionUidRef.current = demoMatch.uid;
            setCurrentUser(demoMatch);
            setIsOfficialSession(false);
            sessionUnlockedUidRef.current = demoMatch.uid;
            applyRoleDirectLanding(demoMatch);
            setSessionStage('AUTHENTICATED');
            return;
          }
        }
        setGoogleReauthSuggested(true);
        setAuthInfo('PIN local válido. Confirme rapidamente a sua conta Google institucional.');
        return;
      }

      setGoogleReauthSuggested(true);
      setAuthError('Sessão expirada neste terminal. Confirme com a sua conta Google.');
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Não foi possível validar o PIN operacional.'
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const handleEnterDevDemoUser = (demoUser: PnapUser) => {
    if (!isDevLabEnvironment()) return;
    if (demoUser.assignments.role === 'CENTRAL_ADMIN') return;
    pnapStore.enterSandboxDemoMode(demoUser.uid);
    activeSessionUidRef.current = demoUser.uid;
    setIsOfficialSession(false);
    setIsEvaluationSession(false);
    setAuthError(null);
    setAuthInfo(null);
    setCurrentUser(demoUser);
    sessionUnlockedUidRef.current = demoUser.uid;
    applyRoleDirectLanding(demoUser);
    setSessionStage('AUTHENTICATED');
    setBannerNotice(`Modo DEV: ${demoUser.profile.fullName} (${demoUser.assignments.role}).`);
  };

  const handleEnterEvaluationUser = (evalUser: PnapUser) => {
    if (!isEvaluationModeEnabled()) return;
    if (evalUser.assignments.role === 'CENTRAL_ADMIN') {
      setBannerNotice('Portal Administrativo (CENTRAL_ADMIN) excluído do modo Avaliação Técnica.');
      return;
    }
    pnapStore.enterSandboxDemoMode(evalUser.uid);
    activeSessionUidRef.current = evalUser.uid;
    setIsOfficialSession(false);
    setIsEvaluationSession(true);
    setVerifiedAdminSession(null);
    setAdminOverview(null);
    setActiveArea('operational');
    setAuthError(null);
    setAuthInfo(null);
    setCurrentUser(evalUser);
    sessionUnlockedUidRef.current = null;
    applyRoleDirectLanding(evalUser);
    setSessionStage('AUTHENTICATED');
    const provLabel =
      PROVINCES_DATA[evalUser.assignments.assignedProvinceId]?.name ||
      evalUser.assignments.assignedProvinceId.toUpperCase();
    setBannerNotice(
      `Avaliação Técnica · ${evalUser.profile.rank} · ${provLabel}.`
    );
  };

  const loadAdminOverview = async () => {
    if (isEvaluationSession) return;
    if (!isApiConfigured() || !auth.currentUser) {
      setAdminOverview(null);
      setAdminOverviewError(
        'Modo sem endpoint API configurado neste terminal (VITE_API_BASE_URL). Os indicadores mostram "—" até ligar à API oficial.'
      );
      return;
    }
    setAdminOverviewLoading(true);
    setAdminOverviewError(null);
    try {
      const data = await fetchAdminOverviewViaApi();
      setAdminOverview(data);
    } catch (err) {
      setAdminOverviewError(
        err instanceof Error ? err.message : 'Falha ao carregar indicadores reais do Painel Administrativo.'
      );
    } finally {
      setAdminOverviewLoading(false);
    }
  };

  const handleRequestAdminAccess = () => {
    if (isEvaluationSession) {
      setVerifiedAdminSession(null);
      setActiveArea('operational');
      setActiveModal(null);
      setBannerNotice('Portal Administrativo indisponível em modo de Avaliação Técnica.');
      return;
    }
    if (!canEnterAdminPanel(currentUser.assignments.role)) {
      setBannerNotice('Acesso restrito exclusivamente à Direcção Geral Central (CENTRAL_ADMIN).');
      return;
    }
    setActiveModal(null);
    const sessionValid =
      verifiedAdminSession &&
      firebaseUser &&
      verifiedAdminSession.uid === firebaseUser.uid &&
      new Date(verifiedAdminSession.expiresAt).getTime() > Date.now();

    if (sessionValid) {
      setActiveArea('admin');
      void loadAdminOverview();
      return;
    }

    setVerifiedAdminSession(null);
    setActiveModal('admin_auth_gate');
  };

  const handleAdminSessionVerified = (session: VerifiedAdminSession) => {
    if (isEvaluationSession) return;
    setVerifiedAdminSession(session);
    setActiveModal(null);
    setActiveArea('admin');
    setBannerNotice(`Painel Administrativo desbloqueado (${session.email}).`);
    void loadAdminOverview();
  };

  const handleLockAdminSession = () => {
    setVerifiedAdminSession(null);
    setAdminOverview(null);
    setActiveArea('operational');
    setBannerNotice('Sessão administrativa bloqueada.');
  };

  const canSwitchSandboxScope =
    !isOfficialSession &&
    ((isEvaluationSession && isEvaluationModeEnabled()) || isDevLabEnvironment());

  const handleSelectProvincialScope = (provId: ProvinceId) => {
    if (!canSwitchSandboxScope) return;
    const provUser = isEvaluationSession
      ? buildEvaluationPnapUser({ provinceId: provId, roleKey: 'PROVINCIAL_COMMAND' })
      : buildProvincialCommandUser(provId);
    setCurrentUser(provUser);
    setSelectedProvinceId(provId);
    setVerifiedAdminSession(null);
    applyRoleDirectLanding(provUser);
    setActiveModal(null);
    setBannerNotice(
      `Zona Operacional ativa: ${PROVINCES_DATA[provId]?.name || provId.toUpperCase()}.`
    );
  };

  const handleSelectEvaluationRoleInProvince = (roleKey: EvaluationRoleKey) => {
    if (!isEvaluationSession || !isEvaluationModeEnabled()) return;
    const evalUser = buildEvaluationPnapUser({
      provinceId: selectedProvinceId,
      roleKey
    });
    if (evalUser.assignments.role === 'CENTRAL_ADMIN') return;
    setCurrentUser(evalUser);
    setVerifiedAdminSession(null);
    applyRoleDirectLanding(evalUser);
    setActiveModal(null);
    setBannerNotice(
      `Avaliação Técnica · ${evalUser.profile.rank} · ${
        PROVINCES_DATA[selectedProvinceId]?.name || selectedProvinceId.toUpperCase()
      }.`
    );
  };

  const handleRoleChange = (userId: string) => {
    if (!canSwitchSandboxScope) return;
    const user = MOCK_USERS.find((u) => u.uid === userId && u.assignments.role !== 'CENTRAL_ADMIN');
    if (!user) return;

    setCurrentUser(user);
    setVerifiedAdminSession(null);
    applyRoleDirectLanding(user);

    if (user.assignments.role === 'AUDITOR_INSPECTOR' && user.assignments.assignedProvinceId === 'all') {
      setBannerNotice(`Perfil alterado para: ${user.profile.rank} (Auditoria Nacional).`);
    } else {
      const targetProv = (user.assignments.assignedProvinceId || 'luanda') as ProvinceId;
      setSelectedProvinceId(targetProv);
      setBannerNotice(
        `Zona Operacional: ${PROVINCES_DATA[targetProv]?.name || targetProv} · ${user.profile.rank}.`
      );
    }
    setActiveModal(null);
  };

  const handleOpenInmateDossier = async (
    inmateId: string,
    initialTab: 'profile' | 'legal' | 'health' | 'rehabilitation' | 'disciplinary' = 'profile'
  ) => {
    setDossierInitialTab(initialTab);
    const found = pnapStore.getInmates().find((inm) => inm.inmateId === inmateId);
    if (found && !apiActive) {
      if (!isInmateInUserScope(currentUser, found)) {
        setBannerNotice(
          `Jurisdição bloqueada: dossier confidencial fora do seu envelope hierárquico (${found.provinceId.toUpperCase()}).`
        );
        return;
      }
      setSelectedInmateForDossier(found);
      return;
    }

    if (apiActive) {
      try {
        const res = await fetchInmateByIdViaApi(inmateId);
        pnapStore.upsertLiveInmate(res.inmate);
        setSelectedInmateForDossier(res.inmate);
      } catch (err) {
        if (found && isInmateInUserScope(currentUser, found)) {
          setSelectedInmateForDossier(found);
        } else {
          setBannerNotice(
            err instanceof Error
              ? err.message
              : 'Dossier confidencial localizado fora do seu âmbito ou em servidor remoto.'
          );
        }
      }
      return;
    }

    setBannerNotice('Dossier confidencial localizado em servidor provincial remoto.');
  };

  const handleRequestTransferFromSearch = (inmate: NationalInmateIndexItem) => {
    if (!getRoleWorkspacePolicy(currentUser.assignments.role).canAccessNationalIndexCrossProvince) {
      setBannerNotice('Perfil sem permissão para guias interprovinciais.');
      return;
    }
    setModalReturnTo(activeModal === 'consultar' ? 'consultar' : null);
    setTransferTargetInmate(inmate);
    setEntradaSaidaInitialTab('new_exit');
    setEntradaSaidaExitModality('TRANSFERENCIA');
    setActiveModal('entrada_saida');
  };

  const handleSelectHome = () => {
    const policy = getRoleWorkspacePolicy(currentUser.assignments.role);
    if (!policy.canAccessOperationalHome) {
      const fallback = getDefaultOperationalViewForRole(currentUser.assignments.role);
      setOperationalView(fallback);
      return;
    }
    setActiveArea('operational');
    setActiveModal(null);
    setOperationalView('home');
  };

  const handleSelectPrimary = (id: PrimaryOperationalId) => {
    if (!isRoleAllowedInPrimaryArea(currentUser.assignments.role, id)) {
      setBannerNotice('Acesso restrito: módulo operacional fora das atribuições do seu perfil.');
      return;
    }
    setActiveArea('operational');
    setOperationalView(id);
    setModalReturnTo(null);
    setTransferTargetInmate(null);
    setEntradaSaidaExitModality(undefined);
    setMovimentacaoInitialPanel('ledger');
    if (id === 'movimentacao') setActiveModal('movimentacao');
    else if (id === 'visitas') setActiveModal('visitantes');
    else if (id === 'ocorrencias') setActiveModal('ocorrencias');
  };

  const handleNavigateAgendaSource = (event: OperationalEvent) => {
    const role = currentUser.assignments.role;
    setModalReturnTo(null);
    setTransferTargetInmate(null);
    setEntradaSaidaExitModality(undefined);

    if (event.sourceModule === 'VISITAS') {
      if (!isRoleAllowedInPrimaryArea(role, 'visitas')) return;
      setActiveModal('visitantes');
      return;
    }

    if (event.sourceModule === 'DISCIPLINA') {
      if (!isRoleAllowedInSecondaryModule(role, 'disciplina')) return;
      setInitialDisciplinaryCaseId(event.sourceRecordId);
      setActiveArea('operational');
      setOperationalView('disciplina');
      setActiveModal(null);
      return;
    }

    if (event.sourceModule === 'REABILITACAO') {
      if (!isRoleAllowedInSecondaryModule(role, 'reabilitacao')) return;
      const eventParts = event.id.split(':');
      const evType = eventParts[2] || '';
      const tab =
        evType === 'REVISAO_PLANO'
          ? 'PLANOS'
          : evType === 'AVALIACAO_ENSINO'
          ? 'ENSINO'
          : evType === 'AVALIACAO_TRABALHO'
          ? 'TRABALHO'
          : evType === 'PARECER_PENDENTE'
          ? 'PARECERES'
          : 'OBSERVACAO';
      setInitialRehabContext({
        tab,
        recordId: event.sourceRecordId,
        furId: event.furId
      });
      setActiveArea('operational');
      setOperationalView('reabilitacao');
      setActiveModal(null);
      return;
    }

    if (event.sourceModule === 'CONTROLO_PENAL') {
      if (!isRoleAllowedInSecondaryModule(role, 'controlo_penal')) return;
      const evParts = event.id.split(':');
      const evType = evParts[2] || '';
      const tab =
        evType === 'LC_PREP_WINDOW' || event.legalAlertTag === 'SOLTURA_60D'
          ? 'EXECUCAO_LC'
          : evType === 'AGUARDA_TRANSITO'
          ? 'RECURSOS_MANDADOS'
          : 'PREVENTIVOS';
      setInitialPenalContext({
        tab,
        recordId: event.sourceRecordId,
        furId: event.furId
      });
      setActiveArea('operational');
      setOperationalView('controlo_penal');
      setActiveModal(null);
      return;
    }

    if (event.sourceModule === 'SAUDE') {
      if (
        role === 'HEALTH_SPECIALIST' &&
        !event.id.startsWith('cond:') &&
        !event.id.startsWith('cond_health_req:')
      ) {
        if (event.id.startsWith('health_tri:') || event.legalAlertTag === 'TRIAGEM_SAUDE_72H') {
          setActiveArea('operational');
          setOperationalView('saude');
          setActiveModal(null);
        } else if (event.furId) {
          void handleOpenInmateDossier(event.furId, 'health');
        } else {
          setActiveArea('operational');
          setOperationalView('saude');
          setActiveModal(null);
        }
      } else if (isRoleAllowedInPrimaryArea(role, 'movimentacao')) {
        setMovimentacaoInitialPanel('external_escort');
        setActiveModal('movimentacao');
      }
      return;
    }

    // MOVIMENTACAO
    if (!isRoleAllowedInPrimaryArea(role, 'movimentacao')) return;
    if (event.category === 'LICENCAS') {
      setEntradaSaidaInitialTab('passes');
      setActiveModal('entrada_saida');
      return;
    }
    if (event.id.startsWith('trf:')) {
      setEntradaSaidaInitialTab('transfers');
      setActiveModal('entrada_saida');
      return;
    }
    setMovimentacaoInitialPanel('external_escort');
    setActiveModal('movimentacao');
  };

  const handleOpenFullSearch = (initialQuery = '') => {
    setModalReturnTo(null);
    setFullSearchInitialQuery(initialQuery);
    setActiveModal('consultar');
  };

  const handleSelectSecondary = (id: SecondaryOperationalId) => {
    if (!isRoleAllowedInSecondaryModule(currentUser.assignments.role, id)) {
      setBannerNotice('Acesso restrito: módulo especializado fora do seu perfil institucional.');
      return;
    }
    setActiveArea('operational');
    if (id !== 'disciplina') setInitialDisciplinaryCaseId(undefined);
    if (id !== 'reabilitacao') setInitialRehabContext(undefined);
    setOperationalView(id);
    setModalReturnTo(null);
    setActiveModal(null);
  };

  const rolePolicy = getRoleWorkspacePolicy(currentUser.assignments.role);
  const scopeEnvelope = resolveScopeEnvelope(currentUser);
  const provinceEstablishments = pnapStore.getScopedEstablishments(currentUser, selectedProvinceId);
  const currentEstablishment =
    provinceEstablishments.find(
      (e) => e.establishmentId === currentUser.assignments.assignedEstablishmentId
    ) ||
    provinceEstablishments[0] ||
    null;

  if (sessionStage !== 'AUTHENTICATED') {
    const portalMode: LoginPortalMode =
      sessionStage === 'BOOTING'
        ? 'BOOTING'
        : sessionStage === 'PIN_SETUP'
        ? 'PIN_SETUP'
        : sessionStage === 'PIN_LOCKED'
        ? 'PIN_LOCKED'
        : sessionStage === 'PROVISIONING_DENIED'
        ? 'PROVISIONING_DENIED'
        : 'GOOGLE_FIRST';

    return (
      <PnapLoginPortal
        mode={portalMode}
        busy={authBusy}
        errorMessage={authError}
        infoMessage={authInfo}
        googleReauthSuggested={googleReauthSuggested}
        boundProfile={boundProfile}
        authenticatedUser={isOfficialSession ? currentUser : null}
        firebaseEmail={firebaseUser?.email}
        firebaseUid={firebaseUser?.uid}
        isChangingExistingPin={isChangingExistingPin}
        onSignInWithGoogle={handleFirebaseSignIn}
        onSubmitPinUnlock={handleSubmitPinUnlock}
        onSubmitPinSetup={handleSubmitPinSetup}
        onCancelPinChange={
          isChangingExistingPin
            ? () => {
                setIsChangingExistingPin(false);
                setAuthError(null);
                setSessionStage('AUTHENTICATED');
              }
            : undefined
        }
        onSwitchAccount={() => handleFirebaseSignOut(true)}
        onRetryProvisioning={
          firebaseUser ? () => syncFirebaseUserSession(firebaseUser) : undefined
        }
        onReturnToPinLock={
          boundProfile && !boundProfile.isDemoBinding
            ? () => {
                setAuthError(null);
                setSessionStage('PIN_LOCKED');
              }
            : undefined
        }
        onEnterDevDemoUser={handleEnterDevDemoUser}
        onEnterEvaluationUser={handleEnterEvaluationUser}
      />
    );
  }

  const activeMobilePrimary: PrimaryOperationalId | 'mais' | null =
    activeModal === 'mais_menu'
      ? 'mais'
      : activeModal === 'movimentacao' ||
        activeModal === 'entrada_saida' ||
        activeModal === 'transferencias' ||
        activeModal === 'transicao'
      ? 'movimentacao'
      : activeModal === 'visitantes'
      ? 'visitas'
      : activeModal === 'ocorrencias'
      ? 'ocorrencias'
      : operationalView === 'movimentacao' ||
        operationalView === 'visitas' ||
        operationalView === 'ocorrencias'
      ? operationalView
      : operationalView === 'home'
      ? null
      : 'mais';

  const isSecondaryView =
    operationalView !== 'home' &&
    operationalView !== 'movimentacao' &&
    operationalView !== 'visitas' &&
    operationalView !== 'ocorrencias';

  const fallbackPostModalView = rolePolicy.canAccessOperationalHome
    ? 'home'
    : getDefaultOperationalViewForRole(currentUser.assignments.role);

  const provinceName =
    PROVINCES_DATA[selectedProvinceId]?.name || selectedProvinceId.toUpperCase();

  return (
    <div className="h-[100dvh] max-h-[100dvh] w-screen bg-slate-950 text-slate-100 flex items-center justify-center font-sans overflow-hidden p-0 sm:p-2 md:p-3 lg:p-4 selection:bg-blue-600 selection:text-white">
      {/* Container Responsivo: Mobile single-screen limpo | Desktop com Sidebar esquerda */}
      <div className="w-full h-full max-w-md sm:max-w-xl md:max-w-3xl lg:max-w-[1440px] bg-slate-900 sm:rounded-3xl border-0 sm:border border-slate-800 p-2.5 sm:p-3.5 lg:p-4 flex flex-col justify-between overflow-hidden relative shadow-2xl">
        <PnapHeader
          currentUser={currentUser}
          selectedProvinceId={selectedProvinceId}
          currentEstablishment={currentEstablishment}
          activeArea={activeArea}
          adminVerified={!isEvaluationSession && Boolean(verifiedAdminSession)}
          isOfficialSession={isOfficialSession}
          isEvaluationSession={isEvaluationSession}
          onRequestAdminAccess={handleRequestAdminAccess}
          onExitAdmin={() => setActiveArea('operational')}
          onLockAdminSession={handleLockAdminSession}
          onLockTerminal={() => handleLockTerminal()}
          onToggleRoleSwitcher={() =>
            setActiveModal(activeModal === 'role_switcher' ? null : 'role_switcher')
          }
        />

        {/* Painel Flutuante de Sessão, Âmbito Hierárquico e Segurança do Terminal */}
        {activeModal === 'role_switcher' && (
          <>
            <div
              onClick={() => setActiveModal(null)}
              className="fixed inset-0 z-30 bg-black/30"
              aria-hidden="true"
            />
            <div className="absolute top-12 right-2.5 left-2.5 sm:left-auto sm:w-[440px] z-40 p-3.5 bg-[#10233f] border border-blue-700/80 rounded-2xl shadow-2xl max-h-[82vh] overflow-y-auto space-y-3">
              <div className="flex items-center justify-between border-b border-blue-800/80 pb-2">
                <span className="text-xs font-bold uppercase tracking-wider text-blue-300 flex items-center gap-1.5">
                  <UserCheck className="w-3.5 h-3.5 text-emerald-400" />
                  {isEvaluationSession
                    ? 'Sessão de Avaliação Técnica'
                    : 'Passaporte de Sessão e Isolamento'}
                </span>
                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  className="text-slate-400 hover:text-white text-xs bg-slate-800 px-2 py-0.5 rounded-md cursor-pointer"
                >
                  ✕
                </button>
              </div>

              <div className="p-3 rounded-xl bg-[#0b192c] border border-blue-900/60 text-xs space-y-1.5">
                <div className="font-bold text-white truncate">{currentUser.profile.fullName}</div>
                <div className="text-[11px] text-emerald-300 truncate">
                  {currentUser.profile.rank} · {rolePolicy.roleTitle}
                </div>
                <div className="text-[11px] text-blue-300 truncate">
                  {formatScopeBreadcrumb(currentUser, provinceName, currentEstablishment)}
                </div>
                <div className="text-[10px] text-slate-400 pt-1 border-t border-blue-950/80 flex items-center justify-between gap-2">
                  <span>{scopeEnvelope.levelLabel}</span>
                  <span>
                    {scopeEnvelope.inheritanceMode === 'EXPLICIT_ONLY'
                      ? 'Âmbito isolado'
                      : 'Inclui níveis subordinados'}
                  </span>
                </div>
              </div>

              {/* Controlos de Bloqueio / Troca de Perfil */}
              {isEvaluationSession ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveModal(null);
                      handleLockTerminal();
                    }}
                    className="py-2 px-2.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-200 text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5 shrink-0" />
                    <span>Voltar ao Seletor (Portal)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveModal(null)}
                    className="py-2 px-2.5 rounded-xl bg-[#0b192c] hover:bg-[#152e55] border border-blue-800/70 text-slate-200 text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <span>Continuar Avaliação</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveModal(null);
                      handleLockTerminal();
                    }}
                    className="py-2 px-2.5 rounded-xl bg-[#0b192c] hover:bg-[#152e55] border border-blue-800/70 text-slate-200 text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Lock className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                    <span>Bloquear (PIN)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setActiveModal(null);
                      setAuthError(null);
                      setAuthInfo(null);
                      setIsChangingExistingPin(true);
                      setSessionStage('PIN_SETUP');
                    }}
                    className="py-2 px-2.5 rounded-xl bg-[#0b192c] hover:bg-[#152e55] border border-blue-800/70 text-slate-200 text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <KeyRound className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>Alterar PIN</span>
                  </button>

                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={() => void handleFirebaseSignOut(true)}
                    className="py-2 px-2.5 rounded-xl bg-[#0b192c] hover:bg-rose-950/60 border border-blue-900/60 hover:border-rose-700/60 text-slate-300 hover:text-rose-200 text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <LogOut className="w-3.5 h-3.5 shrink-0" />
                    <span>Trocar Conta</span>
                  </button>
                </div>
              )}

              {canSwitchSandboxScope && (
                <>
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                      {isEvaluationSession
                        ? 'Troca Rápida de Província (21 Províncias RDPA 2024)'
                        : 'Simulador DEV · Nível Provincial (21 Províncias)'}
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 max-h-36 overflow-y-auto pr-0.5">
                      {getEvaluationProvincesList().map((prov) => {
                        const isActiveProv = selectedProvinceId === prov.id;
                        return (
                          <button
                            key={prov.id}
                            type="button"
                            onClick={() => handleSelectProvincialScope(prov.id as ProvinceId)}
                            className={`px-2 py-1.5 rounded-lg text-left text-[11px] border transition-colors cursor-pointer truncate ${
                              isActiveProv
                                ? 'bg-blue-600 text-white border-blue-400 font-bold'
                                : 'bg-[#0b192c] text-slate-300 border-blue-900/50 hover:bg-[#152e55] hover:text-white'
                            }`}
                          >
                            {prov.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {isEvaluationSession ? (
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                        Selecionar Perfil em {provinceName}
                      </div>
                      <div className="space-y-1.5 max-h-40 overflow-y-auto pr-0.5">
                        {EVALUATION_ROLE_DEFINITIONS.map((roleDef) => (
                          <button
                            key={roleDef.key}
                            type="button"
                            onClick={() => handleSelectEvaluationRoleInProvince(roleDef.key)}
                            className="w-full text-left p-2 rounded-xl text-xs border bg-[#0b192c] text-slate-200 border-blue-900/60 hover:bg-[#152e55] transition-all cursor-pointer flex items-center justify-between gap-2"
                          >
                            <span className="font-semibold truncate">{roleDef.label}</span>
                            <span className="text-[10px] text-amber-300 shrink-0">
                              {roleDef.hierarchyBadge}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                        Simulador DEV · Perfis Especializados
                      </div>
                      <div className="space-y-1.5 max-h-36 overflow-y-auto pr-0.5">
                        {MOCK_USERS.filter(
                          (u) =>
                            u.assignments.role !== 'CENTRAL_ADMIN' &&
                            u.assignments.role !== 'PROVINCIAL_COMMAND'
                        ).map((user) => {
                          const isCurrent = currentUser.uid === user.uid;
                          return (
                            <button
                              key={user.uid}
                              type="button"
                              onClick={() => handleRoleChange(user.uid)}
                              className={`w-full text-left p-2 rounded-xl text-xs border transition-all cursor-pointer ${
                                isCurrent
                                  ? 'bg-blue-600 text-white border-blue-400 font-semibold'
                                  : 'bg-[#0b192c] text-slate-300 border-blue-900/60 hover:bg-[#152e55]'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold truncate">{user.profile.fullName}</span>
                                <span className="text-[10px] text-blue-200 shrink-0">
                                  {user.assignments.role}
                                </span>
                              </div>
                              <div className="text-[10px] opacity-80 truncate">
                                {user.profile.rank} ·{' '}
                                <span className="capitalize">
                                  {user.assignments.assignedProvinceId}
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </>
        )}

        {/* CORPO PRINCIPAL SEPARADO POR ÁREA */}
        {activeArea === 'admin' && !isEvaluationSession && verifiedAdminSession ? (
          <div className="flex-1 min-h-0 my-2 flex flex-col overflow-hidden">
            <AdminShell
              currentUser={currentUser}
              selectedProvinceId={selectedProvinceId}
              activeSection={adminSection}
              apiActive={apiActive}
              verifiedSession={verifiedAdminSession}
              overview={adminOverview}
              overviewLoading={adminOverviewLoading}
              overviewError={adminOverviewError}
              onRefreshOverview={() => void loadAdminOverview()}
              onSelectSection={setAdminSection}
              onSelectProvince={(provId) => setSelectedProvinceId(provId)}
              onOpenProvisionamento={() => setActiveModal('provisionamento')}
              onExitAdmin={() => setActiveArea('operational')}
            />
          </div>
        ) : (
          <div className="flex-1 min-h-0 my-2 flex flex-col lg:flex-row gap-3 overflow-hidden">
            {/* Sidebar Desktop Operacional */}
            <DesktopSidebar
              currentUser={currentUser}
              activeView={operationalView}
              onSelectHome={handleSelectHome}
              onSelectPrimary={handleSelectPrimary}
              onSelectSecondary={handleSelectSecondary}
            />

            {/* Área Central Operacional */}
            <main className="flex-1 min-h-0 flex flex-col gap-2 overflow-hidden">
              {(sessionAlert || syncError) && (
                <div className="bg-rose-950/85 border border-rose-500/50 text-rose-100 px-3 py-1.5 rounded-xl text-[11px] flex flex-wrap items-center justify-between gap-2 shrink-0">
                  <span className="flex items-start gap-1.5 min-w-0 flex-1 whitespace-normal leading-snug">
                    <AlertTriangle className="w-3.5 h-3.5 text-rose-300 shrink-0 mt-0.5" />
                    <span className="break-words">{sessionAlert || syncError}</span>
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {syncError && apiActive && (
                      <button
                        type="button"
                        disabled={syncingProvince}
                        onClick={() => setSyncRetryNonce((n) => n + 1)}
                        className="bg-rose-800/80 hover:bg-rose-700 text-white px-2 py-0.5 rounded-md font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <RefreshCw className={`w-3 h-3 ${syncingProvince ? 'animate-spin' : ''}`} />
                        <span>Tentar</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {!sessionAlert && !syncError && !isOfficialSession && isEvaluationSession && (
                <div className="bg-amber-950/55 border border-amber-500/40 text-amber-100 px-3 py-1.5 rounded-xl text-[10px] sm:text-[11px] flex flex-wrap items-center justify-between gap-2 shrink-0">
                  <span className="whitespace-normal leading-snug min-w-0 flex-1">
                    Modo de Avaliação Técnica · Dados de demonstração locais · Administração Central desativada.
                  </span>
                  <button
                    type="button"
                    onClick={() => handleLockTerminal()}
                    className="px-2 py-0.5 rounded-md bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/40 text-amber-200 font-semibold shrink-0 cursor-pointer"
                  >
                    Trocar Perfil / Província
                  </button>
                </div>
              )}

              {!sessionAlert &&
                !syncError &&
                !isOfficialSession &&
                !isEvaluationSession &&
                isDevLabEnvironment() && (
                  <div className="bg-amber-950/55 border border-amber-600/40 text-amber-200 px-3 py-1.5 rounded-xl text-[10px] sm:text-[11px] flex flex-wrap items-center justify-between gap-2 shrink-0">
                    <span className="whitespace-normal leading-snug min-w-0 flex-1">
                      Simulador DEV local — dados em memória para testes de interface.
                    </span>
                  </div>
                )}

              {bannerNotice && (
                <div className="bg-blue-950/90 border border-blue-600/60 text-blue-200 px-3 py-1.5 rounded-xl text-[11px] flex items-start justify-between gap-2 shrink-0">
                  <span className="whitespace-normal leading-snug min-w-0 flex-1">
                    {bannerNotice}
                  </span>
                  <button
                    type="button"
                    onClick={() => setBannerNotice(null)}
                    className="text-slate-400 hover:text-white font-bold shrink-0 cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
              )}

              <OfflineSyncQueuePanel
                records={pnapStore.getOfflineSyncRecords(currentUser.uid)}
                workerSnapshot={offlineWorkerSnap}
                migrationStatus={pnapStore.getOfflineQueueMigrationStatus(currentUser.uid)}
                apiActive={apiActive}
                isOnline={isNavigatorOnline}
                drawerOpen={offlineQueueDrawerOpen}
                onToggleDrawer={setOfflineQueueDrawerOpen}
                onDrainNow={() => void offlineSyncWorker.drainQueue({ forceDue: true })}
                onRetryOperation={(opId, regenerateOperationId, conflictReviewConfirmed) =>
                  void offlineSyncWorker.retryOperationNow(opId, {
                    regenerateOperationId,
                    conflictReviewConfirmed
                  })
                }
                onDiscardOperation={(opId) => {
                  offlineSyncWorker.discardOperation(opId);
                }}
                onRequestReauth={() => {
                  setGoogleReauthSuggested(true);
                  handleLockTerminal({ skipQueuePrompt: true });
                }}
                onRetryMigration={() => {
                  void pnapStore.retryLegacyQueueMigration(currentUser.uid);
                }}
                onExportBlockedLegacyQueue={() =>
                  pnapStore.exportBlockedLegacyQueueJson(currentUser.uid)
                }
                onAcknowledgeBlockedLegacyQueue={(confirmed) => {
                  pnapStore.acknowledgeBackupAndReleaseLegacyQueue(currentUser.uid, confirmed);
                }}
              />

              {operationalView === 'laboratorio_arquivos' && isDevLabEnvironment() ? (
                <React.Suspense
                  fallback={
                    <div className="flex-1 flex items-center justify-center text-xs text-slate-400">
                      A carregar Laboratório de Arquivos (DEV)...
                    </div>
                  }
                >
                  <DevArchiveLabView
                    currentUser={currentUser}
                    onBackHome={handleSelectHome}
                  />
                </React.Suspense>
              ) : isSecondaryView ? (
                <ModuleWorkspaceShell
                  moduleId={operationalView as SecondaryOperationalId}
                  currentUser={currentUser}
                  provinceId={selectedProvinceId}
                  apiActive={apiActive}
                  initialDisciplinaryCaseId={initialDisciplinaryCaseId}
                  initialRehabContext={initialRehabContext}
                  initialPenalContext={initialPenalContext}
                  canAccessHome={rolePolicy.canAccessOperationalHome}
                  onBackHome={() => {
                    setInitialDisciplinaryCaseId(undefined);
                    setInitialRehabContext(undefined);
                    setInitialPenalContext(undefined);
                    handleSelectHome();
                  }}
                  onOpenConsultar={() => handleOpenFullSearch('')}
                  onNavigateAgendaSource={handleNavigateAgendaSource}
                  onOpenInmateDossierTab={(inmId, tab) => void handleOpenInmateDossier(inmId, tab)}
                />
              ) : rolePolicy.canAccessOperationalHome ? (
                <OperationalHome
                  currentUser={currentUser}
                  selectedProvinceId={selectedProvinceId}
                  onSelectProvince={(provId) => setSelectedProvinceId(provId)}
                  userRole={currentUser.assignments.role}
                  userAssignedProvince={currentUser.assignments.assignedProvinceId}
                  userAssignedEstablishmentId={currentUser.assignments.assignedEstablishmentId}
                  apiActive={apiActive}
                  onOpenInmateDossier={(inmId) => void handleOpenInmateDossier(inmId)}
                  onRequestTransfer={handleRequestTransferFromSearch}
                  onOpenFullSearch={handleOpenFullSearch}
                />
              ) : (
                <div className="flex-1 min-h-0 bg-[#0b192c] border border-blue-900/50 rounded-2xl p-6 flex flex-col items-center justify-center text-center space-y-4">
                  <div className="w-12 h-12 rounded-2xl bg-blue-600/15 border border-blue-500/40 flex items-center justify-center text-blue-400">
                    <Shield className="w-6 h-6" />
                  </div>
                  <div className="max-w-md space-y-1">
                    <div className="text-[10px] font-bold uppercase tracking-widest text-blue-300">
                      Estação Operacional Isolada
                    </div>
                    <h2 className="text-lg font-extrabold text-white">{rolePolicy.roleTitle}</h2>
                    <p className="text-xs text-slate-400">
                      {formatScopeBreadcrumb(currentUser, provinceName, currentEstablishment)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    {rolePolicy.allowedPrimaryAreas
                      .filter((a): a is PrimaryOperationalId => a !== 'home' && a !== 'more')
                      .map((primaryId) => (
                        <button
                          key={primaryId}
                          type="button"
                          onClick={() => handleSelectPrimary(primaryId)}
                          className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold capitalize cursor-pointer transition-colors"
                        >
                          Abrir {primaryId === 'visitas' ? 'Portaria & Visitas' : primaryId === 'movimentacao' ? 'Movimentação' : 'Ocorrências'}
                        </button>
                      ))}
                    {rolePolicy.allowedSecondaryModules.map((secId) => (
                      <button
                        key={secId}
                        type="button"
                        onClick={() => handleSelectSecondary(secId)}
                        className="px-4 py-2 rounded-xl bg-[#10233f] hover:bg-[#173259] border border-blue-800/70 text-slate-200 text-xs font-semibold capitalize cursor-pointer transition-colors"
                      >
                        Abrir {secId === 'saude' ? 'Saúde' : secId === 'agenda' ? 'Agenda' : secId}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </main>
          </div>
        )}

        {/* BARRA FIXA INFERIOR MOBILE (Apenas áreas permitidas ao perfil) */}
        {activeArea === 'operational' && (
          <MobileBottomBar
            currentUser={currentUser}
            activePrimary={activeMobilePrimary}
            onSelectHome={handleSelectHome}
            onSelectPrimary={handleSelectPrimary}
            onOpenMais={() => setActiveModal('mais_menu')}
          />
        )}
      </div>

      {/* MENU MAIS OPERACIONAL (+) */}
      {activeModal === 'mais_menu' && (
        <OperationalMoreMenu
          currentUser={currentUser}
          onSelectModule={handleSelectSecondary}
          onClose={() => setActiveModal(null)}
        />
      )}

      {/* MODAL EXPANDIDO DE PESQUISA NACIONAL (Acionado pela Barra Universal / Módulos Secundários) */}
      {activeModal === 'consultar' && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setActiveModal(null);
              setFullSearchInitialQuery('');
            }
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 md:p-6 bg-black/80 backdrop-blur-sm overflow-hidden"
        >
          <NationalInmateSearch
            currentUser={currentUser}
            currentUserRole={currentUser.assignments.role}
            currentUserProvince={currentUser.assignments.assignedProvinceId}
            apiActive={apiActive}
            initialSearchTerm={fullSearchInitialQuery}
            onOpenInmateDossier={handleOpenInmateDossier}
            onRequestTransfer={handleRequestTransferFromSearch}
            onClose={() => {
              setActiveModal(null);
              setFullSearchInitialQuery('');
            }}
          />
        </div>
      )}

      {/* MODAL HUB: MOVIMENTAÇÃO PRISIONAL UNIFICADA */}
      {activeModal === 'movimentacao' && (
        <MovimentacaoPrisionalModal
          provinceId={selectedProvinceId}
          currentUser={currentUser}
          apiActive={apiActive}
          initialFocusPanel={movimentacaoInitialPanel}
          onClose={() => {
            setModalReturnTo(null);
            setMovimentacaoInitialPanel('ledger');
            setActiveModal(null);
            if (operationalView === 'movimentacao') setOperationalView(fallbackPostModalView);
          }}
          onOpenEntradaSaida={(tab, exitModality) => {
            setModalReturnTo('movimentacao');
            setTransferTargetInmate(null);
            setEntradaSaidaInitialTab(tab);
            setEntradaSaidaExitModality(exitModality);
            setActiveModal('entrada_saida');
          }}
          onOpenTransicao={() => {
            setModalReturnTo('movimentacao');
            setActiveModal('transicao');
          }}
          onOpenInmateDossierTab={(inmateId, tab) => {
            void handleOpenInmateDossier(inmateId, tab);
          }}
        />
      )}

      {/* MODAL 2: ENTRADA-SAÍDA / TRANSFERÊNCIAS / PASSES / RECAPTURA */}
      {(activeModal === 'entrada_saida' || activeModal === 'transferencias') && (
        <EntradaSaidaModal
          provinceId={selectedProvinceId}
          currentUser={currentUser}
          apiActive={apiActive}
          presetExitTransferInmate={transferTargetInmate}
          initialTab={
            activeModal === 'transferencias' ? 'transfers' : entradaSaidaInitialTab
          }
          initialExitModality={entradaSaidaExitModality}
          onBack={
            modalReturnTo
              ? () => {
                  const prev = modalReturnTo;
                  setModalReturnTo(null);
                  setTransferTargetInmate(null);
                  setEntradaSaidaExitModality(undefined);
                  setActiveModal(prev);
                }
              : undefined
          }
          backLabel={
            modalReturnTo === 'movimentacao'
              ? 'Movimentação'
              : modalReturnTo === 'consultar'
              ? 'Índice Nacional'
              : undefined
          }
          onClose={() => {
            setModalReturnTo(null);
            setTransferTargetInmate(null);
            setEntradaSaidaExitModality(undefined);
            setActiveModal(null);
            if (operationalView === 'movimentacao') setOperationalView(fallbackPostModalView);
          }}
        />
      )}

      {/* MODAL 3: TRANSIÇÃO PENAL */}
      {activeModal === 'transicao' && (
        <TransicaoModal
          currentProvinceId={selectedProvinceId}
          currentUser={currentUser}
          apiActive={apiActive}
          onBack={
            modalReturnTo
              ? () => {
                  const prev = modalReturnTo;
                  setModalReturnTo(null);
                  setActiveModal(prev);
                }
              : undefined
          }
          backLabel={modalReturnTo === 'movimentacao' ? 'Movimentação' : undefined}
          onClose={() => {
            setModalReturnTo(null);
            setActiveModal(null);
            if (operationalView === 'movimentacao') setOperationalView(fallbackPostModalView);
          }}
        />
      )}

      {/* MODAL 4: VISITANTES */}
      {activeModal === 'visitantes' && (
        <VisitantesModal
          currentUser={currentUser}
          provinceId={selectedProvinceId}
          apiActive={apiActive}
          onClose={() => {
            setActiveModal(null);
            if (operationalView === 'visitas') setOperationalView(fallbackPostModalView);
          }}
        />
      )}

      {/* MODAL 4B: OCORRÊNCIAS OPERACIONAIS (ACESSO PRIMÁRIO UNIFICADO) */}
      {activeModal === 'ocorrencias' && (
        <OcorrenciasModal
          provinceId={selectedProvinceId}
          currentUser={currentUser}
          apiActive={apiActive}
          onClose={() => {
            setActiveModal(null);
            if (operationalView === 'ocorrencias') setOperationalView(fallbackPostModalView);
          }}
          onOpenInmateDossierTab={(inmateId, tab) => {
            void handleOpenInmateDossier(inmateId, tab);
          }}
          onOpenDisciplinaryCase={(caseId) => {
            if (!isRoleAllowedInSecondaryModule(currentUser.assignments.role, 'disciplina')) return;
            setActiveModal(null);
            setActiveArea('operational');
            setInitialDisciplinaryCaseId(caseId);
            setOperationalView('disciplina');
          }}
        />
      )}

      {/* MODAL 5: DOSSIÊ COMPLETO DO RECLUSO (FUR) */}
      {selectedInmateForDossier && (
        <InmateDossierModal
          inmate={selectedInmateForDossier}
          currentUser={currentUser}
          apiActive={apiActive}
          initialTab={dossierInitialTab}
          onInmateUpdated={(updated) => setSelectedInmateForDossier(updated)}
          onOpenDisciplinaryModule={(caseId) => {
            if (!isRoleAllowedInSecondaryModule(currentUser.assignments.role, 'disciplina')) return;
            setSelectedInmateForDossier(null);
            setDossierInitialTab('profile');
            setActiveModal(null);
            setActiveArea('operational');
            setInitialDisciplinaryCaseId(caseId);
            setOperationalView('disciplina');
          }}
          onClose={() => {
            setSelectedInmateForDossier(null);
            setDossierInitialTab('profile');
          }}
        />
      )}

      {/* MODAL 6: PROVISIONAMENTO ESTRUTURAL (Acesso exclusivo via Painel Administrativo) */}
      {activeModal === 'provisionamento' &&
        !isEvaluationSession &&
        verifiedAdminSession &&
        canEnterAdminPanel(currentUser.assignments.role) && (
          <ProvisionamentoModal
            currentUser={currentUser}
            apiActive={apiActive}
            onClose={() => {
              setActiveModal(null);
              if (activeArea === 'admin') {
                void loadAdminOverview();
              }
            }}
            presetProvinceId={selectedProvinceId}
          />
        )}

      {/* MODAL 7: PORTA DE ENTRADA ADMINISTRATIVA (Gmail Institucional + 2.ª Verificação Individual) */}
      {activeModal === 'admin_auth_gate' &&
        !isEvaluationSession &&
        canEnterAdminPanel(currentUser.assignments.role) && (
          <AdminAuthGateModal
            firebaseUser={firebaseUser}
            onVerified={handleAdminSessionVerified}
            onClose={() => setActiveModal(null)}
          />
        )}

      {/* MODAL 8: AVISO DE FILA OFFLINE PENDENTE NO BLOQUEIO / SAÍDA */}
      {pendingExitGuardAction && (() => {
        const queueSummary = pnapStore.getOfflineQueueWarningSummary(currentUser.uid);
        const isSignOut = pendingExitGuardAction.kind === 'SIGNOUT';
        return (
          <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-3">
            <div className="w-full max-w-md bg-[#0b192c] border border-amber-500/60 rounded-2xl shadow-2xl p-4 space-y-3 text-xs">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h3 className="text-sm font-bold text-white">
                    {isSignOut
                      ? 'Operações Offline Pendentes antes de Sair'
                      : 'Operações Offline Pendentes antes de Bloquear'}
                  </h3>
                  <p className="text-slate-300 leading-relaxed">
                    {queueSummary.summaryText} A fila permanecerá guardada e isolada apenas para o seu UID neste terminal, não sendo visível por outros utilizadores.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-blue-900/60">
                <button
                  type="button"
                  onClick={() => {
                    setPendingExitGuardAction(null);
                    setOfflineQueueDrawerOpen(true);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold cursor-pointer"
                >
                  Rever Fila ({queueSummary.totalActionable})
                </button>
                {apiActive && isNavigatorOnline && queueSummary.pendingCount > 0 && (
                  <button
                    type="button"
                    disabled={offlineWorkerSnap.isDraining}
                    onClick={async () => {
                      await offlineSyncWorker.drainQueue({ forceDue: true });
                      const updated = pnapStore.getOfflineQueueWarningSummary(currentUser.uid);
                      if (!updated.hasWarning) {
                        const action = pendingExitGuardAction;
                        setPendingExitGuardAction(null);
                        if (action.kind === 'SIGNOUT') {
                          void handleFirebaseSignOut(action.clearDeviceBinding, {
                            skipQueuePrompt: true
                          });
                        } else {
                          handleLockTerminal({ skipQueuePrompt: true });
                        }
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold cursor-pointer disabled:opacity-50"
                  >
                    Sincronizar Agora
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const action = pendingExitGuardAction;
                    setPendingExitGuardAction(null);
                    if (action.kind === 'SIGNOUT') {
                      void handleFirebaseSignOut(action.clearDeviceBinding, {
                        skipQueuePrompt: true
                      });
                    } else {
                      handleLockTerminal({ skipQueuePrompt: true });
                    }
                  }}
                  className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold cursor-pointer"
                >
                  {isSignOut ? 'Confirmar Saída (Manter Fila)' : 'Confirmar Bloqueio (Manter Fila)'}
                </button>
                <button
                  type="button"
                  onClick={() => setPendingExitGuardAction(null)}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
