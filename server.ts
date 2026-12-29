import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import { pathToFileURL } from 'node:url';
import {
  logStructured,
  sanitizeErrorMessage,
  sanitizeHttpErrorDetails
} from './server/logger';
import type {
  AdmissionIntakeProperty,
  AdmissionRecord,
  AgendaTimeWindow,
  AuditLogEvent,
  EscortRiskLevel,
  EstablishmentProfile,
  ExitModality,
  ExternalConductionEquipment,
  ExternalConductionRecord,
  ExternalConductionType,
  ExternalConductionVehicle,
  HealthRecord,
  Inmate,
  IsolationHealthTask,
  JudicialProcess,
  MatriculaEnsinoFormacao,
  MovementRecord,
  NationalInmateIndexItem,
  OperationalEvent,
  OperationalEventAck,
  OperationalEventCategory,
  OperationalEventSourceModule,
  ParecerReabilitacao,
  PlanoIndividualReabilitacao,
  PnapCatalog,
  PnapUser,
  PriorityClinicalFollowUp,
  ProcessoDisciplinar,
  ProvinceId,
  ProvinceStatistics,
  RegistoTrabalhoOficina,
  ReleaseRecord,
  SanitaryInspectionRecord,
  ScopeInheritanceMode,
  SolicitacaoSaidaMedica,
  TransferModality,
  TransferRecord,
  TriagemEntradaSaude,
  UserSecurityRecord,
  VisitRecord,
  VisitorRecord
} from './src/types/pnap';
import {
  buildOperationalAgendaEvents,
  filterAndMaskEventsForRole,
  filterEventsByTimeWindow
} from './src/utils/operationalAgendaEngine';
import {
  cleanScopeIdArray,
  filterEstablishmentSubtreeForUser,
  getRoleWorkspacePolicy,
  isIndexItemInUserScope,
  isInmateInUserScope,
  resolveScopeEnvelope,
  sanitizePnapUserForClient,
  validatePinFormat
} from './src/utils/scopePolicy';
import {
  PIN_LOCKOUT_DURATION_MS,
  PIN_MAX_FAILED_ATTEMPTS,
  hashOperationalPin,
  isPinCurrentlyLocked,
  verifyOperationalPin
} from './server/pinAuth';
import {
  checkFirestoreConnection,
  getFirebaseAdminEnvStatus,
  getFirebaseAdminServices
} from './server/firebaseAdmin';
import {
  RDPA_2024_PROVINCES,
  canAccessClinicalRecords,
  canAuthorizePhysicalTransfer,
  canDecideDisciplinaryProcess,
  canManagePenalControl,
  canManageRehabilitation,
  canOperateEstablishment,
  canOperateProvince,
  canProvision,
  canRegisterPhysicalMovement,
  canViewAuditLogs,
  createRequirePnapAuth,
  extractClientIp,
  isValidProvinceId,
  isValidUserRole,
  type AuditLoggerFn,
  type AuthTokenVerifier,
  type AuthenticatedRequest,
  type UserDirectoryReader
} from './server/rbac';
import {
  createAdminChallengeStore,
  evaluateCentralAdminEligibility,
  hasFirebaseMfaClaim,
  isRecentAuthentication,
  parseMasterAdminEmails,
  validateAdminSecondFactorProof,
  type AdminVerificationMethod
} from './server/adminAuth';
import { createFirestoreAuditLogger } from './server/audit';
import { computeStructureCapacities, validateEstablishmentForHomologation } from './server/capacity';
import { generatePnapOperationalBrief, isGeminiConfigured } from './server/geminiService';
import {
  StateMachineError,
  addJudicialProcessTransactional,
  admitInmateTransactional,
  advanceProcessPhaseTransactional,
  applySentenceAdjustmentTransactional,
  approvePendingExitLicenseTransactional,
  approveTransferTransactional,
  assignAdmissionTriageCellOrIsolationTransactional,
  assignEscortExternalConductionTransactional,
  attestDeathMedicalTransactional,
  authorizeExternalConductionTransactional,
  authorizeObservationExtensionTransactional,
  cancelExternalConductionTransactional,
  collectAdmissionBiometricsPropertyTransactional,
  concludeExternalConductionTransactional,
  createAdmissionIndividualPlanTransactional,
  createExternalConductionTransactional,
  createTransferRequestTransactional,
  departExternalConductionTransactional,
  dispatchTransferTransactional,
  executeInternalMovementTransactional,
  extinguishJudicialProcessTransactional,
  finalizeDeathCommunicationsTransactional,
  flagExtrapenalPassOverdueTransactional,
  homologateAdmissionProcessTransactional,
  homologateEscapeCommunicationTransactional,
  hospitalizeExternalConductionTransactional,
  issueMarchingOrderTransactional,
  legalTransitionTransactional,
  manageAdmissionCourtOficioTransactional,
  physicalExitTransferTransactional,
  precheckInmateConsultation,
  proposeObservationExtensionTransactional,
  recaptureInmateTransactional,
  receiveTransferTransactional,
  recordAdmissionMedicalExam72hTransactional,
  recordAdmissionPsychologyOrRehabTransactional,
  recordJudicialDecisionTransactional,
  registerCumuloJuridicoTransactional,
  registerExitTransactional,
  registerExternalConductionEscapeTransactional,
  registerHospitalGuardShiftTransactional,
  registerJuvenileJurisdictionalReferralTransactional,
  registerOriginReturnAdmissionTransactional,
  registerTemporaryMovementTransactional,
  registerTransferIncidentTransactional,
  relocateInmateCellTransactional,
  resolveAdmissionPendencyTransactional,
  resolveEffectiveCustodyState,
  returnFromExtrapenalPassTransactional,
  revokeExitLicenseToEscapeTransactional,
  signAndExecuteReleaseTransactional,
  signObservationConclusionActTransactional,
  sweepExpiredExitLicensesTransactional
} from './server/stateMachine';
import {
  canAssignOrUpdateTriageCell,
  canAttachInitialOpinion,
  canCollectBiometricsAndProperty,
  canCreateIndividualPlan,
  canHomologateIndividualProcess,
  canIssueOriginReturnOrder,
  canManageCourtRequestOficio,
  canPerformMedicalExam72h,
  canPrepareIndividualProcess,
  canRecordPsychologyInterview,
  canRecordRehabilitationIntake,
  canRegisterAdmissionAndWarrant,
  canRequestClinicalIsolation,
  canResolveAdmissionPendency,
  canSignObservationConclusionAct,
  redactAdmissionForViewer
} from './src/utils/admissionWorkflow';
import {
  canApproveTransfer,
  canConfirmTransferReception,
  canInitiateTransferRequest,
  canIssueMarchingOrder,
  canRegisterPhysicalTransferExit,
  canRegisterTransferIncident
} from './src/utils/transferWorkflow';
import {
  appealDisciplinaryCaseTransactional,
  completeDisciplinaryExecutionTransactional,
  completeTriagemEntradaSaudeTransactional,
  createAtendimentoClinicoTransactional,
  createDisciplinaryCaseTransactional,
  createSanitaryInspectionTransactional,
  createSolicitacaoSaidaMedicaTransactional,
  decideDisciplinaryCaseTransactional,
  dispensePrescricaoFarmaciaTransactional,
  getHealthOperationalCountersQuery,
  getHealthWorkspaceDataQuery,
  getPenalControlWorkspaceDataQuery,
  getRehabilitationWorkspaceDataQuery,
  instructDisciplinaryCaseTransactional,
  listHealthRecords,
  listSanitaryInspectionsQuery,
  listVisitorsFromFurs,
  listVisitsFromFurs,
  recordClinicalEvaluationTransactional,
  recordIsolationHealthTaskTransactional,
  recordWorkFitnessEvaluationTransactional,
  redactInmateClinicalData,
  registerIncidentAndSanctionTransactional,
  registerJudicialCommunicationTransactional,
  registerVisitCheckInTransactional,
  registerVisitExitTransactional,
  registerVisitorTransactional,
  startDisciplinaryExecutionTransactional,
  updateJudicialCommunicationStatusTransactional,
  updateRehabilitationTransactional,
  updateSanitaryInspectionTransactional,
  updateVisitorStatusTransactional,
  upsertCatalogTransactional,
  upsertPriorityClinicalFollowUpTransactional,
  upsertRehabEducationTransactional,
  upsertRehabOpinionTransactional,
  upsertRehabPlanTransactional,
  upsertRehabWorkTransactional
} from './server/sectoralModules';
import {
  canAuthorizeObservationExtension,
  canProposeObservationExtension
} from './src/utils/rehabilitationWorkflow';
import {
  searchNationalIndexInFirestore,
  type SearchCategory,
  type SearchCustodyScope
} from './server/searchEngine';

import {
  canAttestDeathMedical,
  canFinalizeDeathCommunications,
  canHomologateEscapeCommunication,
  canInstructLegalRelease,
  canRegisterEscapeAndAlert,
  canValidateAndSignReleaseGuide
} from './src/utils/exitWorkflow';
import {
  canApproveExitLicenseAsDirector,
  canManageLicenseOverdueOrRevoke,
  canRequestExitLicense
} from './src/utils/exitLicenseWorkflow';

const VALID_EXIT_MODALITIES: readonly ExitModality[] = [
  'CUMPRIMENTO_PENA',
  'LIBERDADE_CONDICIONAL',
  'LIBERDADE_PROVISORIA',
  'ABSOLVICAO',
  'INDULTO',
  'PAGAMENTO_MULTA',
  'EXPULSAO_JUDICIAL',
  'PASSE_EXTRAPENAL',
  'OBITO',
  'EVASAO',
  'TRANSFERENCIA'
] as const;

export interface ServerDependencies {
  getDb: () => Firestore;
  getVerifier: () => AuthTokenVerifier;
  getUserDirectory: () => UserDirectoryReader;
  writeAuditLog: AuditLoggerFn;
  checkFirestore: () => Promise<{ connected: boolean; collectionsCount?: number; error?: string }>;
  generateAiBrief: typeof generatePnapOperationalBrief;
  getAllowedOrigins: () => string[];
  getMasterAdminEmails?: () => string[];
  revokeUserRefreshTokens?: (uid: string) => Promise<void>;
  lookupAuthUidByEmail?: (email: string) => Promise<string | null>;
  mintCustomToken?: (uid: string) => Promise<string>;
  pinUnlockRateLimit?: {
    windowMs?: number;
    maxAttemptsPerIp?: number;
  };
}

export function parseAllowedOrigins(rawFrontendUrl = process.env.FRONTEND_URL): string[] {
  const configured = (rawFrontendUrl || '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  if (configured.length > 0) {
    return configured;
  }

  if (process.env.NODE_ENV !== 'production') {
    return ['http://localhost:3000', 'http://127.0.0.1:3000'];
  }

  return [];
}

function getDefaultDependencies(): ServerDependencies {
  const getDb = () => getFirebaseAdminServices().db;
  const getVerifier = () => getFirebaseAdminServices().auth;
  const getUserDirectory = (): UserDirectoryReader => ({
    async getPnapUserByUid(uid: string): Promise<(PnapUser & { security?: UserSecurityRecord }) | null> {
      const snap = await getDb().collection('pnap_users').doc(uid).get();
      if (!snap.exists) return null;
      return snap.data() as PnapUser & { security?: UserSecurityRecord };
    }
  });

  return {
    getDb,
    getVerifier,
    getUserDirectory,
    writeAuditLog: createFirestoreAuditLogger(getDb),
    checkFirestore: () => checkFirestoreConnection(),
    generateAiBrief: generatePnapOperationalBrief,
    getAllowedOrigins: () => parseAllowedOrigins(),
    getMasterAdminEmails: () => parseMasterAdminEmails(),
    revokeUserRefreshTokens: async (uid: string) => {
      await getFirebaseAdminServices().auth.revokeRefreshTokens(uid);
    },
    lookupAuthUidByEmail: async (email: string) => {
      try {
        const rec = await getFirebaseAdminServices().auth.getUserByEmail(email);
        return rec.uid;
      } catch {
        return null;
      }
    },
    mintCustomToken: async (uid: string) => {
      return getFirebaseAdminServices().auth.createCustomToken(uid);
    }
  };
}

function emptyProvinceStats(provinceId: ProvinceId): ProvinceStatistics {
  return {
    periodId: '2024-Q4',
    activeInmates: 0,
    totalCapacity: 0,
    occupancyRate: 0,
    availableSpots: 0,
    establishmentsCount: 0,
    preventiveCount: 0,
    convictedCount: 0,
    maleCount: 0,
    femaleCount: 0
  };
}

function extractInmateSubUnit(inmate: Pick<Inmate, 'pavilionId' | 'blockId' | 'cellId'>) {
  return {
    pavilionId: inmate.pavilionId,
    blockId: inmate.blockId,
    cellId: inmate.cellId
  };
}

function redactResultPayload<T extends Record<string, unknown>>(
  payload: T,
  role: PnapUser['assignments']['role']
): T {
  const next: Record<string, unknown> = { ...payload };
  if (next.inmate && typeof next.inmate === 'object') {
    next.inmate = redactInmateClinicalData(next.inmate as Inmate, role);
  }
  if (Array.isArray(next.inmates)) {
    next.inmates = (next.inmates as Inmate[]).map((item) =>
      redactInmateClinicalData(item, role)
    );
  }
  return next as T;
}

function handleServerError(err: unknown, res: Response, fallbackMessage: string) {
  if (err instanceof StateMachineError) {
    const safeMessage = sanitizeErrorMessage(err.message, fallbackMessage);
    const safeDetails = sanitizeHttpErrorDetails(err.details);
    logStructured('warn', 'http_state_machine_error', {
      statusCode: err.statusCode,
      code: err.code,
      message: safeMessage
    });
    res.status(err.statusCode).json({
      error: err.code,
      message: safeMessage,
      ...(safeDetails !== undefined ? { details: safeDetails } : {})
    });
    return;
  }
  const message = err instanceof Error ? err.message : fallbackMessage;
  if (message === 'FIREBASE_ADMIN_NOT_CONFIGURED') {
    res.status(503).json({
      error: 'FIREBASE_ADMIN_NOT_CONFIGURED',
      message: 'Credenciais do Firebase Admin SDK não configuradas no ambiente do servidor.'
    });
    return;
  }
  if (message === 'GEMINI_API_KEY_NOT_CONFIGURED') {
    res.status(503).json({
      error: 'GEMINI_API_KEY_NOT_CONFIGURED',
      message: 'GEMINI_API_KEY não configurada no ambiente do servidor.'
    });
    return;
  }
  logStructured('error', 'http_unexpected_error', {
    fallbackMessage,
    error: err instanceof Error ? err : { message: String(err) }
  });
  res.status(500).json({
    error: 'INTERNAL_SERVER_ERROR',
    message: fallbackMessage
  });
}

export function createApp(customDeps?: Partial<ServerDependencies>) {
  const defaults = getDefaultDependencies();
  const deps: ServerDependencies = {
    ...defaults,
    ...customDeps
  };

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Cabeçalhos mínimos de segurança
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });

  // CORS estrito exclusivamente para origens autorizadas (FRONTEND_URL)
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) {
          callback(null, true);
          return;
        }
        const normalized = origin.trim().replace(/\/+$/, '');
        const allowed = deps.getAllowedOrigins();
        if (allowed.includes(normalized)) {
          callback(null, true);
          return;
        }
        callback(new Error('CORS_ORIGIN_NOT_ALLOWED'));
      },
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Authorization', 'Content-Type'],
      credentials: true
    })
  );

  app.use(express.json({ limit: '1mb' }));

  const pinUnlockIpBuckets = new Map<string, number[]>();
  const pinUnlockWindowMs = deps.pinUnlockRateLimit?.windowMs ?? 15 * 60 * 1000;
  const pinUnlockMaxAttempts = deps.pinUnlockRateLimit?.maxAttemptsPerIp ?? 10;

  async function isInmateSubUnitAllowedById(
    db: Firestore,
    user: PnapUser,
    inmateId?: string
  ): Promise<boolean> {
    if (!inmateId || !resolveScopeEnvelope(user).hasSubEstablishmentConfinement) {
      return true;
    }
    const snap = await db.collection('pnap_inmates').doc(inmateId).get();
    if (!snap.exists) return true;
    return isInmateInUserScope(user, snap.data() as Inmate);
  }

  const requirePnapAuth = createRequirePnapAuth({
    getVerifier: deps.getVerifier,
    getUserDirectory: deps.getUserDirectory,
    writeAuditLog: deps.writeAuditLog
  });

  async function logBlockedAttempt(
    req: AuthenticatedRequest,
    user: PnapUser,
    action: string,
    targetResource: string,
    details: string
  ) {
    await deps
      .writeAuditLog({
        userId: user.uid,
        userName: user.profile.fullName,
        userRole: user.assignments.role,
        userScopeProvince:
          user.assignments.role === 'CENTRAL_ADMIN'
            ? 'CENTRAL_GLOBAL'
            : user.assignments.assignedProvinceId,
        action,
        targetResource,
        details,
        ipAddress: extractClientIp(req),
        jurisdictionStatus: 'BLOCKED_ATTEMPT'
      })
      .catch(() => undefined);
  }

  // --- ROTA RAIZ & HEALTHCHECK (RENDER) ---
  app.get('/', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      service: 'pnap-backend-api',
      rdpa: 'RDPA 2024 · 21 Províncias',
      endpoints: {
        health: '/health',
        api: '/api/pnap'
      }
    });
  });

  app.get('/favicon.ico', (_req, res) => {
    res.status(204).end();
  });

  app.get('/health', (_req, res) => {
    const firebaseStatus = getFirebaseAdminEnvStatus();
    res.status(200).json({
      status: 'ok',
      service: 'pnap-backend-api',
      rdpa: 'RDPA 2024 · 21 Províncias',
      timestamp: new Date().toISOString(),
      configured: {
        firebaseAdmin: firebaseStatus.configured,
        gemini: isGeminiConfigured(),
        corsOriginsCount: deps.getAllowedOrigins().length
      }
    });
  });

  // --- IDENTIDADE AUTENTICADA & ESTADO FIRESTORE ---
  app.get('/api/pnap/me', requirePnapAuth, (req: AuthenticatedRequest, res) => {
    res.status(200).json({
      user: req.pnapUser
    });
  });

  // --- AUTENTICAÇÃO OPERACIONAL POR PIN NUMÉRICO (4–6 DÍGITOS APÓS 1.ª AUTENTICAÇÃO GOOGLE) ---
  app.post('/api/pnap/auth/pin/setup', requirePnapAuth, async (req: AuthenticatedRequest, res) => {
    const user = req.pnapUser!;
    const decoded = req.authToken!;
    const rawPin = String(req.body?.pin || '');
    const currentPin = req.body?.currentPin !== undefined ? String(req.body.currentPin) : '';

    const check = validatePinFormat(rawPin);
    if (!check.valid) {
      res.status(400).json({ error: 'INVALID_PIN_FORMAT', message: check.message });
      return;
    }

    try {
      const db = deps.getDb();
      const userRef = db.collection('pnap_users').doc(user.uid);
      const snap = await userRef.get();
      if (!snap.exists) {
        res.status(404).json({ error: 'USER_NOT_PROVISIONED_IN_PNAP', message: 'Perfil PNAP não encontrado.' });
        return;
      }
      const existingRaw = snap.data() as PnapUser & { security?: UserSecurityRecord };

      if (existingRaw.security?.pinHash) {
        const nowSeconds = Math.floor(Date.now() / 1000);
        const signInProvider = (decoded.firebase as { sign_in_provider?: string } | undefined)
          ?.sign_in_provider;
        const recentGoogle =
          signInProvider !== 'custom' &&
          isRecentAuthentication(decoded, nowSeconds, 15 * 60);
        const matchesCurrent = currentPin ? verifyOperationalPin(currentPin, existingRaw.security) : false;
        if (!recentGoogle && !matchesCurrent) {
          res.status(403).json({
            error: 'CURRENT_PIN_OR_REAUTH_REQUIRED',
            message: 'Informe o PIN atual ou confirme a sessão Google para redefinir o PIN operacional.'
          });
          return;
        }
      }

      const nowIso = new Date().toISOString();
      const security = hashOperationalPin(check.normalized, nowIso);
      await userRef.set({ security }, { merge: true });

      const updatedSanitized = sanitizePnapUserForClient({
        ...existingRaw,
        security
      });

      await deps
        .writeAuditLog({
          userId: user.uid,
          userName: user.profile.fullName,
          userRole: user.assignments.role,
          userScopeProvince:
            user.assignments.role === 'CENTRAL_ADMIN' ? 'CENTRAL_GLOBAL' : user.assignments.assignedProvinceId,
          action: 'PIN_OPERATIONAL_CONFIGURED',
          targetResource: `pnap/users/${user.uid}/pin`,
          details: `PIN operacional (${security.pinLength} dígitos) configurado/atualizado para uid=${user.uid}.`,
          ipAddress: extractClientIp(req),
          jurisdictionStatus: 'AUTHORIZED'
        })
        .catch(() => undefined);

      res.status(200).json({
        success: true,
        user: updatedSanitized
      });
    } catch (err) {
      handleServerError(err, res, 'Erro ao configurar PIN operacional.');
    }
  });

  app.post('/api/pnap/auth/pin/verify', requirePnapAuth, async (req: AuthenticatedRequest, res) => {
    const user = req.pnapUser!;
    const rawPin = String(req.body?.pin || '');
    const check = validatePinFormat(rawPin);
    if (!check.valid) {
      res.status(400).json({ error: 'INVALID_PIN_FORMAT', message: check.message });
      return;
    }

    try {
      const db = deps.getDb();
      const userRef = db.collection('pnap_users').doc(user.uid);
      const snap = await userRef.get();
      if (!snap.exists) {
        res.status(404).json({ error: 'USER_NOT_PROVISIONED_IN_PNAP', message: 'Perfil PNAP não encontrado.' });
        return;
      }
      const rawDoc = snap.data() as PnapUser & { security?: UserSecurityRecord };
      const sec = rawDoc.security;
      if (!sec?.pinHash) {
        res.status(409).json({
          error: 'PIN_NOT_CONFIGURED',
          message: 'PIN operacional ainda não configurado. Defina o PIN de acesso.'
        });
        return;
      }

      const lockState = isPinCurrentlyLocked(sec);
      if (lockState.locked) {
        await logBlockedAttempt(
          req,
          user,
          'BLOCKED_PIN_ATTEMPT',
          `pnap/users/${user.uid}/pin`,
          `Terminal bloqueado temporariamente por excesso de tentativas até ${lockState.lockedUntil}.`
        );
        res.status(423).json({
          error: 'PIN_LOCKED',
          lockedUntil: lockState.lockedUntil,
          remainingSeconds: lockState.remainingSeconds,
          message: 'Terminal temporariamente bloqueado por excesso de tentativas incorretas. Confirme com Google ou aguarde.'
        });
        return;
      }

      if (!verifyOperationalPin(check.normalized, sec)) {
        const nextFailed = (sec.failedAttempts || 0) + 1;
        const shouldLock = nextFailed >= PIN_MAX_FAILED_ATTEMPTS;
        const lockedUntil = shouldLock ? new Date(Date.now() + PIN_LOCKOUT_DURATION_MS).toISOString() : undefined;
        const nextSec: UserSecurityRecord = {
          ...sec,
          failedAttempts: nextFailed,
          ...(lockedUntil ? { lockedUntil } : {})
        };
        await userRef.set({ security: nextSec }, { merge: true });

        await logBlockedAttempt(
          req,
          user,
          'BLOCKED_PIN_ATTEMPT',
          `pnap/users/${user.uid}/pin`,
          `PIN operacional incorreto (tentativa ${nextFailed}/${PIN_MAX_FAILED_ATTEMPTS}).`
        );

        res.status(shouldLock ? 423 : 401).json({
          error: shouldLock ? 'PIN_LOCKED' : 'INVALID_PIN',
          attemptsRemaining: Math.max(0, PIN_MAX_FAILED_ATTEMPTS - nextFailed),
          ...(lockedUntil ? { lockedUntil } : {}),
          message: shouldLock
            ? 'Limite de 5 tentativas excedido. Acesso por PIN bloqueado por 15 minutos.'
            : `PIN incorreto. Restam ${Math.max(0, PIN_MAX_FAILED_ATTEMPTS - nextFailed)} tentativa(s).`
        });
        return;
      }

      const clearedSec: UserSecurityRecord = {
        pinHash: sec.pinHash,
        pinSalt: sec.pinSalt,
        pinLength: sec.pinLength,
        pinUpdatedAt: sec.pinUpdatedAt,
        failedAttempts: 0
      };
      await userRef.set({ security: clearedSec }, { merge: true });

      await deps
        .writeAuditLog({
          userId: user.uid,
          userName: user.profile.fullName,
          userRole: user.assignments.role,
          userScopeProvince:
            user.assignments.role === 'CENTRAL_ADMIN' ? 'CENTRAL_GLOBAL' : user.assignments.assignedProvinceId,
          action: 'PIN_SESSION_UNLOCKED',
          targetResource: `pnap/users/${user.uid}/pin`,
          details: `Terminal operacional desbloqueado via PIN numérico.`,
          ipAddress: extractClientIp(req),
          jurisdictionStatus: 'AUTHORIZED'
        })
        .catch(() => undefined);

      res.status(200).json({
        verified: true,
        user: sanitizePnapUserForClient({ ...rawDoc, security: clearedSec })
      });
    } catch (err) {
      handleServerError(err, res, 'Erro ao validar PIN operacional.');
    }
  });

  app.post('/api/pnap/auth/pin/unlock-session', async (req: Request, res: Response) => {
    const clientIp = extractClientIp(req);
    const nowMs = Date.now();
    if (pinUnlockIpBuckets.size > 1000) {
      for (const [key, stamps] of pinUnlockIpBuckets.entries()) {
        const alive = stamps.filter((t) => nowMs - t < pinUnlockWindowMs);
        if (alive.length === 0) pinUnlockIpBuckets.delete(key);
        else pinUnlockIpBuckets.set(key, alive);
      }
    }
    const recentAttempts = (pinUnlockIpBuckets.get(clientIp) || []).filter(
      (t) => nowMs - t < pinUnlockWindowMs
    );
    if (recentAttempts.length >= pinUnlockMaxAttempts) {
      const oldestMs = recentAttempts[0] ?? nowMs;
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((pinUnlockWindowMs - (nowMs - oldestMs)) / 1000)
      );
      res.setHeader('Retry-After', String(retryAfterSeconds));
      await deps
        .writeAuditLog({
          userId: String(req.body?.uid || 'anonymous').trim().slice(0, 128) || 'anonymous',
          userName: 'Terminal PNAP (Bloqueado por Rate Limit)',
          userRole: 'OPERATIONAL_OFFICER',
          userScopeProvince: 'UNKNOWN',
          action: 'BLOCKED_PIN_RATE_LIMIT',
          targetResource: 'pnap/auth/pin/unlock-session',
          details: `Limite de pedidos de desbloqueio por PIN excedido para IP ${clientIp} (${recentAttempts.length}/${pinUnlockMaxAttempts}).`,
          ipAddress: clientIp,
          jurisdictionStatus: 'BLOCKED_ATTEMPT'
        })
        .catch(() => undefined);
      res.status(429).json({
        error: 'PIN_RATE_LIMIT_EXCEEDED',
        retryAfterSeconds,
        message: 'Muitas tentativas de desbloqueio neste terminal. Aguarde antes de tentar novamente ou autentique-se com Google.'
      });
      return;
    }
    pinUnlockIpBuckets.set(clientIp, [...recentAttempts, nowMs]);

    const uid = String(req.body?.uid || '').trim();
    const rawPin = String(req.body?.pin || '');
    if (!uid || !/^[a-zA-Z0-9_-]{1,128}$/.test(uid)) {
      res.status(400).json({ error: 'INVALID_UID', message: 'Identificador de utilizador inválido.' });
      return;
    }
    const check = validatePinFormat(rawPin);
    if (!check.valid) {
      res.status(400).json({ error: 'INVALID_PIN_FORMAT', message: check.message });
      return;
    }

    const denyUniform = () => {
      res.status(401).json({
        error: 'PIN_UNLOCK_DENIED',
        message: 'Credenciais inválidas ou desbloqueio indisponível. Autentique-se com Google.'
      });
    };

    try {
      const db = deps.getDb();
      const userRef = db.collection('pnap_users').doc(uid);
      const snap = await userRef.get();
      if (!snap.exists) {
        denyUniform();
        return;
      }
      const rawDoc = snap.data() as PnapUser & { security?: UserSecurityRecord };
      const hasValidAssignments =
        Boolean(rawDoc.assignments) &&
        isValidUserRole(rawDoc.assignments.role) &&
        (rawDoc.assignments.role === 'CENTRAL_ADMIN' ||
          rawDoc.assignments.assignedProvinceId === 'all' ||
          isValidProvinceId(rawDoc.assignments.assignedProvinceId));
      if (rawDoc.profile?.status !== 'active' || !hasValidAssignments) {
        await deps
          .writeAuditLog({
            userId: rawDoc.uid || uid,
            userName: rawDoc.profile?.fullName || uid,
            userRole: isValidUserRole(rawDoc.assignments?.role) ? rawDoc.assignments.role : 'OPERATIONAL_OFFICER',
            userScopeProvince: rawDoc.assignments?.assignedProvinceId || 'UNKNOWN',
            action: 'BLOCKED_PIN_ATTEMPT',
            targetResource: `pnap/users/${uid}/pin`,
            details: 'Tentativa de desbloqueio por PIN em conta suspensa ou com atribuição inválida.',
            ipAddress: clientIp,
            jurisdictionStatus: 'BLOCKED_ATTEMPT'
          })
          .catch(() => undefined);
        denyUniform();
        return;
      }
      const sec = rawDoc.security;
      if (!sec?.pinHash) {
        denyUniform();
        return;
      }

      const lockState = isPinCurrentlyLocked(sec);
      if (lockState.locked) {
        res.status(423).json({
          error: 'PIN_LOCKED',
          lockedUntil: lockState.lockedUntil,
          remainingSeconds: lockState.remainingSeconds,
          message: 'Terminal bloqueado por excesso de tentativas incorretas. Confirme com Google.'
        });
        return;
      }

      if (!verifyOperationalPin(check.normalized, sec)) {
        const nextFailed = (sec.failedAttempts || 0) + 1;
        const shouldLock = nextFailed >= PIN_MAX_FAILED_ATTEMPTS;
        const lockedUntil = shouldLock ? new Date(Date.now() + PIN_LOCKOUT_DURATION_MS).toISOString() : undefined;
        await userRef.set(
          {
            security: {
              ...sec,
              failedAttempts: nextFailed,
              ...(lockedUntil ? { lockedUntil } : {})
            }
          },
          { merge: true }
        );
        await deps
          .writeAuditLog({
            userId: rawDoc.uid,
            userName: rawDoc.profile.fullName,
            userRole: rawDoc.assignments.role,
            userScopeProvince: rawDoc.assignments.assignedProvinceId,
            action: 'BLOCKED_PIN_ATTEMPT',
            targetResource: `pnap/users/${uid}/pin`,
            details: `Tentativa falhada de desbloqueio por PIN (${nextFailed}/${PIN_MAX_FAILED_ATTEMPTS}).`,
            ipAddress: clientIp,
            jurisdictionStatus: 'BLOCKED_ATTEMPT'
          })
          .catch(() => undefined);

        if (shouldLock) {
          res.status(423).json({
            error: 'PIN_LOCKED',
            ...(lockedUntil ? { lockedUntil } : {}),
            message: 'Limite de 5 tentativas excedido. Autentique-se com Google ou aguarde 15 minutos.'
          });
          return;
        }
        denyUniform();
        return;
      }

      const clearedSec: UserSecurityRecord = {
        pinHash: sec.pinHash,
        pinSalt: sec.pinSalt,
        pinLength: sec.pinLength,
        pinUpdatedAt: sec.pinUpdatedAt,
        failedAttempts: 0
      };
      await userRef.set({ security: clearedSec }, { merge: true });

      const sanitized = sanitizePnapUserForClient({ ...rawDoc, security: clearedSec });

      await deps
        .writeAuditLog({
          userId: sanitized.uid,
          userName: sanitized.profile.fullName,
          userRole: sanitized.assignments.role,
          userScopeProvince:
            sanitized.assignments.role === 'CENTRAL_ADMIN'
              ? 'CENTRAL_GLOBAL'
              : sanitized.assignments.assignedProvinceId,
          action: 'PIN_SESSION_UNLOCKED',
          targetResource: `pnap/users/${uid}/pin`,
          details: `Sessão restaurada via PIN operacional (${clearedSec.pinLength} dígitos).`,
          ipAddress: clientIp,
          jurisdictionStatus: 'AUTHORIZED'
        })
        .catch(() => undefined);

      if (!deps.mintCustomToken) {
        res.status(409).json({
          error: 'GOOGLE_REAUTH_REQUIRED_FOR_PIN',
          message: 'PIN válido. Confirme rapidamente a sua conta Google para renovar a chave deste terminal.'
        });
        return;
      }

      try {
        const customToken = await deps.mintCustomToken(uid);
        res.status(200).json({
          verified: true,
          customToken,
          user: sanitized
        });
      } catch {
        res.status(409).json({
          error: 'GOOGLE_REAUTH_REQUIRED_FOR_PIN',
          message: 'PIN válido. Confirme rapidamente a sua conta Google para renovar a chave deste terminal.'
        });
      }
    } catch (err) {
      handleServerError(err, res, 'Erro ao desbloquear sessão por PIN.');
    }
  });

  app.get('/api/pnap/health/firestore', requirePnapAuth, async (req: AuthenticatedRequest, res) => {
    const user = req.pnapUser!;
    if (!canProvision(user)) {
      await logBlockedAttempt(
        req,
        user,
        'BLOCKED_FIRESTORE_DIAGNOSTIC',
        'pnap/system/firestore',
        'Tentativa de diagnóstico global Firestore por perfil não central.'
      );
      res.status(403).json({
        error: 'FORBIDDEN',
        message: 'Apenas CENTRAL_ADMIN pode consultar o diagnóstico global do Firestore.'
      });
      return;
    }

    const status = await deps.checkFirestore();
    res.status(status.connected ? 200 : 503).json(status);
  });

  // --- PAINEL ADMINISTRATIVO (FASE 2: PORTA DE ENTRADA, GOVERNAÇÃO & SEGURANÇA) ---
  const adminChallengeStore = createAdminChallengeStore();

  app.post('/api/pnap/admin/challenge', requirePnapAuth, async (req: AuthenticatedRequest, res) => {
    const user = req.pnapUser!;
    const decoded = req.authToken!;
    try {
      const db = deps.getDb();
      const eligibility = await evaluateCentralAdminEligibility({
        db,
        decoded,
        pnapUser: user,
        allowlist: deps.getMasterAdminEmails ? deps.getMasterAdminEmails() : parseMasterAdminEmails()
      });

      if (!eligibility.eligible) {
        await logBlockedAttempt(
          req,
          user,
          'BLOCKED_ADMIN_PANEL_CHALLENGE',
          'pnap/admin/challenge',
          `Acesso negado ao desafio administrativo (${eligibility.reasonCode}): ${eligibility.reasonMessage}`
        );
        res.status(403).json({
          error: eligibility.reasonCode || 'FORBIDDEN',
          message: eligibility.reasonMessage || 'Sem autorização para o Painel Administrativo.'
        });
        return;
      }

      const issued = adminChallengeStore.issue(decoded.uid, decoded.email!);
      res.status(200).json({
        challengeId: issued.challengeId,
        challenge: issued.challenge,
        expiresAt: new Date(issued.expiresAt).toISOString(),
        uid: decoded.uid,
        email: decoded.email,
        isMasterAllowlisted: eligibility.isMasterAllowlisted,
        hasAdminDoc: eligibility.hasAdminDoc,
        hasMfaClaim: hasFirebaseMfaClaim(decoded),
        recentAuthValid: isRecentAuthentication(decoded, Math.floor(Date.now() / 1000), 15 * 60)
      });
    } catch (err) {
      handleServerError(err, res, 'Erro ao gerar desafio de verificação administrativa.');
    }
  });

  app.post('/api/pnap/admin/verify-access', requirePnapAuth, async (req: AuthenticatedRequest, res) => {
    const user = req.pnapUser!;
    const decoded = req.authToken!;
    const challengeId = String(req.body?.challengeId || '').trim();
    const verificationMethod = String(req.body?.verificationMethod || '').trim() as AdminVerificationMethod;
    const credentialId = String(req.body?.credentialId || '').trim();

    if (!challengeId) {
      res.status(400).json({
        error: 'MISSING_CHALLENGE_ID',
        message: 'Identificador do desafio administrativo é obrigatório.'
      });
      return;
    }

    if (
      verificationMethod !== 'REAUTH_GOOGLE' &&
      verificationMethod !== 'WEBAUTHN_PASSKEY' &&
      verificationMethod !== 'FIREBASE_MFA'
    ) {
      res.status(400).json({
        error: 'INVALID_VERIFICATION_METHOD',
        message: 'Método de segunda verificação individual inválido.'
      });
      return;
    }

    try {
      const db = deps.getDb();
      const eligibility = await evaluateCentralAdminEligibility({
        db,
        decoded,
        pnapUser: user,
        allowlist: deps.getMasterAdminEmails ? deps.getMasterAdminEmails() : parseMasterAdminEmails()
      });

      if (!eligibility.eligible) {
        await logBlockedAttempt(
          req,
          user,
          'BLOCKED_ADMIN_PANEL_ACCESS',
          'pnap/admin/verify-access',
          `Tentativa bloqueada de acesso ao Painel Administrativo (${eligibility.reasonCode}).`
        );
        res.status(403).json({
          error: eligibility.reasonCode || 'FORBIDDEN',
          message: eligibility.reasonMessage || 'Acesso negado ao Painel Administrativo.'
        });
        return;
      }

      const consumed = adminChallengeStore.consume(challengeId, decoded.uid);
      if (!consumed.ok) {
        await logBlockedAttempt(
          req,
          user,
          'BLOCKED_ADMIN_CHALLENGE_INVALID',
          'pnap/admin/verify-access',
          consumed.message
        );
        res.status(401).json({ error: consumed.code, message: consumed.message });
        return;
      }

      const secondFactor = validateAdminSecondFactorProof({
        verificationMethod,
        decoded,
        credentialId,
        webAuthnProof: req.body?.webAuthnProof
      });
      if (!secondFactor.valid) {
        await logBlockedAttempt(
          req,
          user,
          'BLOCKED_ADMIN_SECOND_FACTOR',
          'pnap/admin/verify-access',
          `Segunda verificação administrativa recusada (${verificationMethod} / ${secondFactor.code}).`
        );
        res.status(secondFactor.statusCode).json({
          error: secondFactor.code,
          message: secondFactor.message
        });
        return;
      }

      const verifiedAt = new Date().toISOString();
      const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();

      await deps.writeAuditLog({
        userId: user.uid,
        userName: user.profile.fullName,
        userRole: user.assignments.role,
        userScopeProvince: 'CENTRAL_GLOBAL',
        action: 'ADMIN_PANEL_ACCESS_GRANTED',
        targetResource: 'pnap/admin',
        details: `Acesso ao Painel Administrativo concedido a uid=${decoded.uid} via ${verificationMethod}.`,
        ipAddress: extractClientIp(req),
        jurisdictionStatus: 'AUTHORIZED'
      });

      res.status(200).json({
        verified: true,
        verifiedAt,
        expiresAt,
        verificationMethod,
        admin: {
          uid: decoded.uid,
          email: decoded.email,
          role: user.assignments.role,
          isMasterAllowlisted: eligibility.isMasterAllowlisted,
          hasAdminDoc: eligibility.hasAdminDoc
        }
      });
    } catch (err) {
      handleServerError(err, res, 'Erro ao validar acesso administrativo.');
    }
  });

  app.get('/api/pnap/admin/overview', requirePnapAuth, async (req: AuthenticatedRequest, res) => {
    const user = req.pnapUser!;
    const decoded = req.authToken!;
    try {
      const db = deps.getDb();
      const eligibility = await evaluateCentralAdminEligibility({
        db,
        decoded,
        pnapUser: user,
        allowlist: deps.getMasterAdminEmails ? deps.getMasterAdminEmails() : parseMasterAdminEmails()
      });

      if (!eligibility.eligible) {
        await logBlockedAttempt(
          req,
          user,
          'BLOCKED_ADMIN_OVERVIEW_READ',
          'pnap/admin/overview',
          'Tentativa não autorizada de leitura da visão administrativa nacional.'
        );
        res.status(403).json({
          error: eligibility.reasonCode || 'FORBIDDEN',
          message: eligibility.reasonMessage || 'Acesso restrito a CENTRAL_ADMIN autorizado.'
        });
        return;
      }

      const [statsSnap, estSnap, usersSnap, adminsSnap, auditSnap] = await Promise.all([
        db.collection('pnap_province_stats').get(),
        db.collection('pnap_establishments').get(),
        db.collection('pnap_users').get(),
        db.collection('pnap_admins').get(),
        db.collection('pnap_audit_logs').orderBy('timestamp', 'desc').limit(50).get()
      ]);

      const statsByProvince: Record<string, ProvinceStatistics> = {};
      let activeInmates = 0;
      let totalCapacity = 0;
      statsSnap.docs.forEach((doc) => {
        const data = doc.data() as ProvinceStatistics;
        statsByProvince[doc.id] = data;
        activeInmates += Number(data.activeInmates) || 0;
        totalCapacity += Number(data.totalCapacity) || 0;
      });

      const establishments = estSnap.docs.map((d) => d.data() as EstablishmentProfile);
      const homologatedCount = establishments.filter((e) => e.provisioningStatus === 'HOMOLOGATED').length;
      const draftCount = establishments.filter((e) => e.provisioningStatus !== 'HOMOLOGATED').length;
      const users = usersSnap.docs.map((d) =>
        sanitizePnapUserForClient(d.data() as PnapUser & { security?: UserSecurityRecord })
      );
      const admins = adminsSnap.docs.map((d) => d.data() as Record<string, unknown>);
      const recentAuditLogs = auditSnap.docs
        .map((d) => d.data() as AuditLogEvent)
        .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
        .slice(0, 20);

      const occupancyRate = totalCapacity > 0 ? Math.round((activeInmates / totalCapacity) * 100) : null;

      res.status(200).json({
        generatedAt: new Date().toISOString(),
        metrics: {
          provincesConfigured: Object.keys(statsByProvince).length,
          totalProvinces: RDPA_2024_PROVINCES.length,
          establishmentsCount: establishments.length,
          homologatedCount,
          draftCount,
          activeInmates,
          totalCapacity,
          occupancyRate,
          usersCount: users.length,
          activeUsersCount: users.filter((u) => u.profile?.status === 'active').length,
          adminsCount: admins.length
        },
        statsByProvince,
        establishments,
        users,
        admins,
        recentAuditLogs,
        systemInfo: {
          dpaVersion: 'RDPA 2024 · 21 Províncias',
          firebaseAdminConfigured: getFirebaseAdminEnvStatus().configured,
          databaseId: getFirebaseAdminEnvStatus().databaseId,
          geminiConfigured: isGeminiConfigured(),
          masterAllowlistCount: (deps.getMasterAdminEmails
            ? deps.getMasterAdminEmails()
            : parseMasterAdminEmails()
          ).length
        }
      });
    } catch (err) {
      handleServerError(err, res, 'Erro ao carregar indicadores reais do Painel Administrativo.');
    }
  });

  app.post('/api/pnap/admin/users', requirePnapAuth, async (req: AuthenticatedRequest, res) => {
    const user = req.pnapUser!;
    const decoded = req.authToken!;
    try {
      const db = deps.getDb();
      const eligibility = await evaluateCentralAdminEligibility({
        db,
        decoded,
        pnapUser: user,
        allowlist: deps.getMasterAdminEmails ? deps.getMasterAdminEmails() : parseMasterAdminEmails()
      });

      if (!eligibility.eligible) {
        await logBlockedAttempt(
          req,
          user,
          'BLOCKED_ADMIN_USER_PROVISION',
          'pnap/admin/users',
          'Tentativa não autorizada de provisionar utilizador PNAP.'
        );
        res.status(403).json({
          error: eligibility.reasonCode || 'FORBIDDEN',
          message: eligibility.reasonMessage || 'Apenas CENTRAL_ADMIN autorizado pode gerir utilizadores.'
        });
        return;
      }

      const fullName = String(req.body?.fullName || '').trim();
      const email = String(req.body?.email || '').trim().toLowerCase();
      const badgeNumber = String(req.body?.badgeNumber || '').trim() || 'PNAP-CIP';
      const rank = String(req.body?.rank || '').trim() || 'Oficial Prisional';
      const phone = String(req.body?.phone || '').trim();
      const role = req.body?.role;
      const assignedProvinceId = String(req.body?.assignedProvinceId || '').trim();
      const assignedEstablishmentId = String(req.body?.assignedEstablishmentId || '').trim();
      const assignedPavilionIds = cleanScopeIdArray(req.body?.assignedPavilionIds);
      const assignedBlockIds = cleanScopeIdArray(req.body?.assignedBlockIds);
      const assignedCellIds = cleanScopeIdArray(req.body?.assignedCellIds);
      const rawInheritance = req.body?.scopeInheritanceMode;
      const scopeInheritanceMode: ScopeInheritanceMode | undefined =
        rawInheritance === 'INHERIT_NEW_CHILDREN' || rawInheritance === 'EXPLICIT_ONLY'
          ? rawInheritance
          : undefined;

      if (!fullName || !email) {
        res.status(400).json({ error: 'INVALID_USER_PAYLOAD', message: 'Nome completo e e-mail são obrigatórios.' });
        return;
      }
      if (!isValidUserRole(role)) {
        res.status(400).json({ error: 'INVALID_ROLE', message: 'Função RBAC inválida.' });
        return;
      }
      if (
        assignedProvinceId !== 'all' &&
        !isValidProvinceId(assignedProvinceId)
      ) {
        res.status(400).json({ error: 'INVALID_PROVINCE', message: 'Província atribuída inválida (RDPA 2024).' });
        return;
      }
      if (assignedProvinceId === 'all' && role !== 'CENTRAL_ADMIN' && role !== 'AUDITOR_INSPECTOR') {
        res.status(400).json({
          error: 'INVALID_GLOBAL_SCOPE',
          message: 'Apenas CENTRAL_ADMIN ou AUDITOR_INSPECTOR nacional podem ter escopo all.'
        });
        return;
      }
      if (
        (assignedPavilionIds.length > 0 || assignedBlockIds.length > 0 || assignedCellIds.length > 0) &&
        (!assignedEstablishmentId || assignedProvinceId === 'all')
      ) {
        res.status(400).json({
          error: 'INVALID_HIERARCHICAL_PARENT',
          message: 'Atribuição de Pavilhão (Neto), Bloco (Bisneto) ou Cela (Trineto) exige Província e Estabelecimento pai definidos.'
        });
        return;
      }

      let targetUid = String(req.body?.uid || '').trim();
      if (!targetUid && deps.lookupAuthUidByEmail) {
        targetUid = (await deps.lookupAuthUidByEmail(email)) || '';
      }
      if (!targetUid) {
        res.status(400).json({
          error: 'USER_UID_REQUIRED',
          message: 'Informe o UID Firebase do utilizador ou garanta que a conta Google já exista no Firebase Authentication.'
        });
        return;
      }

      const existingUserSnap = await db.collection('pnap_users').doc(targetUid).get();
      const existingRaw = existingUserSnap.exists
        ? (existingUserSnap.data() as PnapUser & { security?: UserSecurityRecord })
        : null;

      const pnapUserDoc: PnapUser & { security?: UserSecurityRecord } = {
        uid: targetUid,
        profile: {
          uid: targetUid,
          fullName,
          badgeNumber,
          rank,
          phone,
          email,
          status: existingRaw?.profile?.status === 'suspended' ? 'suspended' : 'active'
        },
        assignments: {
          role,
          assignedProvinceId,
          ...(assignedEstablishmentId ? { assignedEstablishmentId } : {}),
          ...(assignedPavilionIds.length > 0 ? { assignedPavilionIds } : {}),
          ...(assignedBlockIds.length > 0 ? { assignedBlockIds } : {}),
          ...(assignedCellIds.length > 0 ? { assignedCellIds } : {}),
          ...(scopeInheritanceMode ? { scopeInheritanceMode } : {}),
          permissions: Array.isArray(req.body?.permissions) ? req.body.permissions : []
        },
        ...(existingRaw?.security ? { security: existingRaw.security } : {})
      };

      await db.collection('pnap_users').doc(targetUid).set(pnapUserDoc);

      const sanitizedSaved = sanitizePnapUserForClient(pnapUserDoc);

      await deps.writeAuditLog({
        userId: user.uid,
        userName: user.profile.fullName,
        userRole: user.assignments.role,
        userScopeProvince: 'CENTRAL_GLOBAL',
        action: 'ADMIN_USER_PROVISIONED',
        targetResource: `pnap/users/${targetUid}`,
        details: `Utilizador uid=${targetUid} atribuído com perfil ${role} · ${assignedProvinceId}${assignedEstablishmentId ? ` · ${assignedEstablishmentId}` : ''}${assignedPavilionIds.length ? ` · ${assignedPavilionIds.length} pav.` : ''}${assignedBlockIds.length ? ` · ${assignedBlockIds.length} bl.` : ''}${assignedCellIds.length ? ` · ${assignedCellIds.length} cela(s)` : ''}.`,
        ipAddress: extractClientIp(req),
        jurisdictionStatus: 'AUTHORIZED'
      });

      res.status(200).json({ success: true, user: sanitizedSaved });
    } catch (err) {
      handleServerError(err, res, 'Erro ao guardar conta de utilizador PNAP.');
    }
  });

  app.patch('/api/pnap/admin/users/:uid/status', requirePnapAuth, async (req: AuthenticatedRequest, res) => {
    const user = req.pnapUser!;
    const decoded = req.authToken!;
    const targetUid = String(req.params.uid || '').trim();
    const nextStatus = req.body?.status === 'suspended' ? 'suspended' : req.body?.status === 'active' ? 'active' : null;

    if (!targetUid || !nextStatus) {
      res.status(400).json({ error: 'INVALID_STATUS_PAYLOAD', message: 'UID e estado (active/suspended) são obrigatórios.' });
      return;
    }

    try {
      const db = deps.getDb();
      const eligibility = await evaluateCentralAdminEligibility({
        db,
        decoded,
        pnapUser: user,
        allowlist: deps.getMasterAdminEmails ? deps.getMasterAdminEmails() : parseMasterAdminEmails()
      });

      if (!eligibility.eligible) {
        await logBlockedAttempt(
          req,
          user,
          'BLOCKED_ADMIN_USER_STATUS',
          `pnap/users/${targetUid}`,
          'Tentativa não autorizada de suspender/reactivar utilizador.'
        );
        res.status(403).json({
          error: eligibility.reasonCode || 'FORBIDDEN',
          message: eligibility.reasonMessage || 'Acesso negado.'
        });
        return;
      }

      if (targetUid === user.uid && nextStatus === 'suspended') {
        res.status(400).json({
          error: 'SELF_SUSPENSION_BLOCKED',
          message: 'O administrador autenticado não pode suspender a própria sessão ativa.'
        });
        return;
      }

      const ref = db.collection('pnap_users').doc(targetUid);
      const snap = await ref.get();
      if (!snap.exists) {
        res.status(404).json({ error: 'USER_NOT_FOUND', message: 'Utilizador não encontrado em pnap_users.' });
        return;
      }

      const existing = snap.data() as PnapUser;
      const updated: PnapUser = {
        ...existing,
        profile: {
          ...existing.profile,
          status: nextStatus
        }
      };

      await ref.set(updated);
      if (nextStatus === 'suspended' && deps.revokeUserRefreshTokens) {
        await deps.revokeUserRefreshTokens(targetUid).catch(() => undefined);
      }

      await deps.writeAuditLog({
        userId: user.uid,
        userName: user.profile.fullName,
        userRole: user.assignments.role,
        userScopeProvince: 'CENTRAL_GLOBAL',
        action: nextStatus === 'suspended' ? 'ADMIN_USER_SUSPENDED' : 'ADMIN_USER_REACTIVATED',
        targetResource: `pnap/users/${targetUid}`,
        details: `Estado da conta uid=${targetUid} alterado para ${nextStatus}.`,
        ipAddress: extractClientIp(req),
        jurisdictionStatus: 'AUTHORIZED'
      });

      res.status(200).json({ success: true, user: updated });
    } catch (err) {
      handleServerError(err, res, 'Erro ao atualizar estado do utilizador.');
    }
  });

  app.post('/api/pnap/admin/sessions/:uid/revoke', requirePnapAuth, async (req: AuthenticatedRequest, res) => {
    const user = req.pnapUser!;
    const decoded = req.authToken!;
    const targetUid = String(req.params.uid || '').trim();
    if (!targetUid) {
      res.status(400).json({ error: 'MISSING_UID', message: 'UID do utilizador é obrigatório.' });
      return;
    }

    try {
      const db = deps.getDb();
      const eligibility = await evaluateCentralAdminEligibility({
        db,
        decoded,
        pnapUser: user,
        allowlist: deps.getMasterAdminEmails ? deps.getMasterAdminEmails() : parseMasterAdminEmails()
      });

      if (!eligibility.eligible) {
        await logBlockedAttempt(
          req,
          user,
          'BLOCKED_SESSION_REVOKE',
          `pnap/admin/sessions/${targetUid}`,
          'Tentativa não autorizada de revogação de sessões.'
        );
        res.status(403).json({
          error: eligibility.reasonCode || 'FORBIDDEN',
          message: eligibility.reasonMessage || 'Acesso negado.'
        });
        return;
      }

      if (deps.revokeUserRefreshTokens) {
        await deps.revokeUserRefreshTokens(targetUid);
      }

      await deps.writeAuditLog({
        userId: user.uid,
        userName: user.profile.fullName,
        userRole: user.assignments.role,
        userScopeProvince: 'CENTRAL_GLOBAL',
        action: 'ADMIN_USER_SESSIONS_REVOKED',
        targetResource: `pnap/sessions/${targetUid}`,
        details: `Tokens de sessão Firebase revogados para ${targetUid}.`,
        ipAddress: extractClientIp(req),
        jurisdictionStatus: 'AUTHORIZED'
      });

      res.status(200).json({
        success: true,
        revokedUid: targetUid,
        revokedAt: new Date().toISOString()
      });
    } catch (err) {
      handleServerError(err, res, 'Erro ao revogar sessões do utilizador.');
    }
  });

  // --- ESTATÍSTICAS PROVINCIAIS (RDPA 2024) ---
  app.get('/api/pnap/provinces/stats', requirePnapAuth, async (req: AuthenticatedRequest, res) => {
    const user = req.pnapUser!;
    try {
      const db = deps.getDb();
      if (user.assignments.role === 'CENTRAL_ADMIN') {
        const snap = await db.collection('pnap_province_stats').get();
        const stats: Record<string, ProvinceStatistics> = {};
        snap.docs.forEach((doc) => {
          stats[doc.id] = doc.data() as ProvinceStatistics;
        });
        res.status(200).json({ scope: 'CENTRAL_GLOBAL', stats });
        return;
      }

      const assignedProvince = user.assignments.assignedProvinceId;
      const doc = await db.collection('pnap_province_stats').doc(assignedProvince).get();
      res.status(200).json({
        scope: assignedProvince,
        stats: {
          [assignedProvince]: doc.exists
            ? (doc.data() as ProvinceStatistics)
            : emptyProvinceStats(assignedProvince as ProvinceId)
        }
      });
    } catch (err) {
      handleServerError(err, res, 'Falha ao carregar estatísticas provinciais.');
    }
  });

  // --- ESTABELECIMENTOS & PROVISIONAMENTO EM DUAS FASES ---
  app.get(
    '/api/pnap/provinces/:provinceId/establishments',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const provinceId = String(req.params.provinceId || '');

      if (!isValidProvinceId(provinceId)) {
        res.status(400).json({ error: 'INVALID_PROVINCE', message: 'Província RDPA 2024 inválida.' });
        return;
      }

      if (!canOperateProvince(user, provinceId)) {
        await logBlockedAttempt(
          req,
          user,
          'BLOCKED_PROVINCIAL_ESTABLISHMENTS_READ',
          `pnap/provinces/${provinceId}/establishments`,
          `Tentativa bloqueada de leitura de estabelecimentos em ${provinceId.toUpperCase()}.`
        );
        res.status(403).json({
          error: 'PROVINCIAL_ISOLATION_VIOLATION',
          message: `Acesso Negado: Sem jurisdição territorial sobre ${provinceId.toUpperCase()}.`
        });
        return;
      }

      try {
        const db = deps.getDb();
        const snap = await db
          .collection('pnap_establishments')
          .where('provinceId', '==', provinceId)
          .get();

        const establishments = snap.docs
          .map((doc) => filterEstablishmentSubtreeForUser(user, doc.data() as EstablishmentProfile))
          .filter((est): est is EstablishmentProfile => est !== null);

        res.status(200).json({ provinceId, establishments });
      } catch (err) {
        handleServerError(err, res, 'Erro ao consultar estabelecimentos prisionais.');
      }
    }
  );

  interface OfficerBindingInput {
    uid: string;
    level: 'ESTABLISHMENT' | 'PAVILION' | 'BLOCK' | 'CELL';
    targetIds?: string[];
    scopeInheritanceMode?: ScopeInheritanceMode;
  }

  function buildOfficerAssignmentUpdate(
    existing: PnapUser & { security?: UserSecurityRecord },
    establishment: EstablishmentProfile,
    raw: OfficerBindingInput
  ): PnapUser['assignments'] | null {
    if (existing.assignments.role === 'CENTRAL_ADMIN') return null;

    const targetIds = cleanScopeIdArray(raw.targetIds);
    const nextAssignments: PnapUser['assignments'] = {
      ...existing.assignments,
      assignedProvinceId: establishment.provinceId,
      assignedEstablishmentId: establishment.establishmentId
    };

    if (raw.level === 'ESTABLISHMENT') {
      delete nextAssignments.assignedPavilionIds;
      delete nextAssignments.assignedBlockIds;
      delete nextAssignments.assignedCellIds;
      nextAssignments.scopeInheritanceMode = raw.scopeInheritanceMode || 'INHERIT_NEW_CHILDREN';
    } else if (raw.level === 'PAVILION' && targetIds.length > 0) {
      nextAssignments.assignedPavilionIds = cleanScopeIdArray([
        ...(existing.assignments.assignedEstablishmentId === establishment.establishmentId
          ? existing.assignments.assignedPavilionIds || []
          : []),
        ...targetIds
      ]);
      nextAssignments.scopeInheritanceMode = raw.scopeInheritanceMode || 'EXPLICIT_ONLY';
    } else if (raw.level === 'BLOCK' && targetIds.length > 0) {
      nextAssignments.assignedBlockIds = cleanScopeIdArray([
        ...(existing.assignments.assignedEstablishmentId === establishment.establishmentId
          ? existing.assignments.assignedBlockIds || []
          : []),
        ...targetIds
      ]);
      nextAssignments.scopeInheritanceMode = raw.scopeInheritanceMode || 'EXPLICIT_ONLY';
    } else if (raw.level === 'CELL' && targetIds.length > 0) {
      nextAssignments.assignedCellIds = cleanScopeIdArray([
        ...(existing.assignments.assignedEstablishmentId === establishment.establishmentId
          ? existing.assignments.assignedCellIds || []
          : []),
        ...targetIds
      ]);
      nextAssignments.scopeInheritanceMode = raw.scopeInheritanceMode || 'EXPLICIT_ONLY';
    }

    return nextAssignments;
  }

  async function applyOfficerBindingsForEstablishment(
    db: Firestore,
    actor: PnapUser,
    establishment: EstablishmentProfile,
    bindingsRaw: unknown,
    ipAddress: string
  ) {
    if (!Array.isArray(bindingsRaw) || bindingsRaw.length === 0) return;
    for (const raw of bindingsRaw as OfficerBindingInput[]) {
      const targetUid = String(raw?.uid || '').trim();
      if (!targetUid) continue;
      const uRef = db.collection('pnap_users').doc(targetUid);
      const uSnap = await uRef.get();
      if (!uSnap.exists) continue;
      const existing = uSnap.data() as PnapUser & { security?: UserSecurityRecord };
      const nextAssignments = buildOfficerAssignmentUpdate(existing, establishment, raw);
      if (!nextAssignments) continue;

      await uRef.set({ assignments: nextAssignments }, { merge: true });
      await deps
        .writeAuditLog({
          userId: actor.uid,
          userName: actor.profile.fullName,
          userRole: actor.assignments.role,
          userScopeProvince: 'CENTRAL_GLOBAL',
          action: 'ADMIN_USER_SCOPE_BOUND',
          targetResource: `pnap/users/${targetUid}`,
          details: `Vinculação automática (${raw.level}) no estabelecimento ${establishment.name} (${establishment.establishmentId}).`,
          ipAddress,
          jurisdictionStatus: 'AUTHORIZED'
        })
        .catch(() => undefined);
    }
  }

  app.post('/api/pnap/establishments/draft', requirePnapAuth, async (req: AuthenticatedRequest, res) => {
    const user = req.pnapUser!;
    const body = req.body as
      | (Partial<EstablishmentProfile> & { officerBindings?: OfficerBindingInput[] })
      | undefined;
    const provinceId = body?.provinceId;

    if (!canProvision(user)) {
      await logBlockedAttempt(
        req,
        user,
        'BLOCKED_PROVISIONING_DRAFT_ATTEMPT',
        `pnap/provinces/${provinceId || 'unknown'}/establishments`,
        'Tentativa de provisionamento (DRAFT) sem perfil CENTRAL_ADMIN.'
      );
      res.status(403).json({
        error: 'FORBIDDEN',
        message: 'Acesso Negado: Apenas a Direcção Geral Central (CENTRAL_ADMIN) pode provisionar estruturas.'
      });
      return;
    }

    if (!isValidProvinceId(provinceId)) {
      res.status(400).json({ error: 'INVALID_PROVINCE', message: 'Província RDPA 2024 inválida.' });
      return;
    }

    try {
      const establishmentId =
        body?.establishmentId?.trim() || `est-${provinceId}-${Date.now()}`;

      const draftProfile = computeStructureCapacities({
        establishmentId,
        provinceId,
        name: body?.name?.trim() || '',
        code: body?.code?.trim() || '',
        type: body?.type || 'COMARCA',
        securityLevel: body?.securityLevel || 'MEDIA',
        genderPolicy: body?.genderPolicy || 'MISTO',
        directorName: body?.directorName?.trim() || '',
        address: body?.address?.trim() || '',
        totalCapacity: Number(body?.totalCapacity) || 0,
        activeInmatesCount: 0,
        pavilions: Array.isArray(body?.pavilions) ? body.pavilions : [],
        provisioningStatus: 'DRAFT'
      });

      const db = deps.getDb();
      await db.collection('pnap_establishments').doc(establishmentId).set(draftProfile);
      await applyOfficerBindingsForEstablishment(
        db,
        user,
        draftProfile,
        body?.officerBindings,
        extractClientIp(req)
      );

      await deps.writeAuditLog({
        userId: user.uid,
        userName: user.profile.fullName,
        userRole: user.assignments.role,
        userScopeProvince: 'CENTRAL_GLOBAL',
        action: 'ESTABLISHMENT_DRAFT_SAVED',
        targetResource: `pnap/provinces/${provinceId}/establishments/${establishmentId}`,
        details: `Rascunho gravado: ${draftProfile.name || 'Sem nome'} (${provinceId.toUpperCase()}). Capacidade: ${draftProfile.totalCapacity} vagas.`,
        ipAddress: extractClientIp(req),
        jurisdictionStatus: 'AUTHORIZED'
      });

      res.status(200).json({
        success: true,
        message: `Rascunho gravado (${draftProfile.totalCapacity} vagas).`,
        establishment: draftProfile
      });
    } catch (err) {
      handleServerError(err, res, 'Erro ao gravar rascunho de estabelecimento.');
    }
  });

  app.post(
    '/api/pnap/establishments/:provinceId/:establishmentId/homologate',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const provinceId = String(req.params.provinceId || '');
      const establishmentId = String(req.params.establishmentId || '');
      const decreeNumber = String(req.body?.decreeNumber || '');

      if (!canProvision(user)) {
        await logBlockedAttempt(
          req,
          user,
          'BLOCKED_PROVISIONING_HOMOLOGATE_ATTEMPT',
          `pnap/provinces/${provinceId}/establishments/${establishmentId}`,
          'Tentativa de homologação oficial sem perfil CENTRAL_ADMIN.'
        );
        res.status(403).json({
          error: 'FORBIDDEN',
          message: 'Acesso Negado: Apenas CENTRAL_ADMIN possui autorização global de homologação.'
        });
        return;
      }

      if (!isValidProvinceId(provinceId)) {
        res.status(400).json({ error: 'INVALID_PROVINCE', message: 'Província RDPA 2024 inválida.' });
        return;
      }

      try {
        const db = deps.getDb();
        const clientIp = extractClientIp(req);
        const bindingsRaw = Array.isArray(req.body?.officerBindings)
          ? (req.body.officerBindings as OfficerBindingInput[])
          : [];
        const uniqueBindingUids = Array.from(
          new Set(
            bindingsRaw
              .map((b) => String(b?.uid || '').trim())
              .filter(Boolean)
          )
        );

        const txResult = await db.runTransaction(async (tx) => {
          const estRef = db.collection('pnap_establishments').doc(establishmentId);
          const provEstQuery = db
            .collection('pnap_establishments')
            .where('provinceId', '==', provinceId);
          const statsRef = db.collection('pnap_province_stats').doc(provinceId);
          const officerRefs = uniqueBindingUids.map((uid) =>
            db.collection('pnap_users').doc(uid)
          );

          const [estSnap, provEstSnap, prevStatsSnap, ...officerSnaps] = await Promise.all([
            tx.get(estRef),
            tx.get(provEstQuery),
            tx.get(statsRef),
            ...officerRefs.map((ref) => tx.get(ref))
          ]);

          if (!estSnap.exists) {
            throw new StateMachineError(
              404,
              'ESTABLISHMENT_NOT_FOUND',
              'Estabelecimento prisional não encontrado.'
            );
          }

          const existingEst = estSnap.data() as EstablishmentProfile;
          if (existingEst.provinceId !== provinceId) {
            throw new StateMachineError(
              400,
              'PROVINCE_MISMATCH',
              'Estabelecimento não pertence à província indicada.'
            );
          }

          const validation = validateEstablishmentForHomologation(existingEst, decreeNumber);
          if (!validation.valid) {
            throw new StateMachineError(
              400,
              'HOMOLOGATION_VALIDATION_FAILED',
              validation.message
            );
          }

          const nowIso = new Date().toISOString();
          const homologated: EstablishmentProfile = {
            ...validation.normalized,
            provisioningStatus: 'HOMOLOGATED',
            homologatedAt: nowIso,
            homologatedBy: `${user.profile.fullName} (${user.profile.rank})`,
            homologationDecreeNumber: decreeNumber.trim()
          };

          const officerDocsMap = new Map<string, PnapUser & { security?: UserSecurityRecord }>();
          officerSnaps.forEach((snap, idx) => {
            if (snap.exists) {
              officerDocsMap.set(
                uniqueBindingUids[idx],
                snap.data() as PnapUser & { security?: UserSecurityRecord }
              );
            }
          });

          const officerUpdates: Array<{
            uid: string;
            assignments: PnapUser['assignments'];
            level: OfficerBindingInput['level'];
          }> = [];
          for (const raw of bindingsRaw) {
            const targetUid = String(raw?.uid || '').trim();
            if (!targetUid) continue;
            const currentOfficer = officerDocsMap.get(targetUid);
            if (!currentOfficer) continue;
            const nextAssignments = buildOfficerAssignmentUpdate(
              currentOfficer,
              homologated,
              raw
            );
            if (!nextAssignments) continue;
            officerDocsMap.set(targetUid, { ...currentOfficer, assignments: nextAssignments });
            officerUpdates.push({ uid: targetUid, assignments: nextAssignments, level: raw.level });
          }

          const seenEstIds = new Set<string>();
          const provEstDocs = provEstSnap.docs.map((d) => {
            const data = d.data() as EstablishmentProfile;
            seenEstIds.add(data.establishmentId);
            return data.establishmentId === establishmentId ? homologated : data;
          });
          if (!seenEstIds.has(establishmentId)) {
            provEstDocs.push(homologated);
          }
          const homologatedList = provEstDocs.filter(
            (e) => e.provisioningStatus === 'HOMOLOGATED'
          );

          const totalCap = homologatedList.reduce(
            (sum, e) => sum + (Number(e.totalCapacity) || 0),
            0
          );
          const totalActive = homologatedList.reduce(
            (sum, e) => sum + (Number(e.activeInmatesCount) || 0),
            0
          );

          const prevStats = prevStatsSnap.exists
            ? (prevStatsSnap.data() as ProvinceStatistics)
            : emptyProvinceStats(provinceId);

          const updatedStats: ProvinceStatistics = {
            ...prevStats,
            establishmentsCount: homologatedList.length,
            totalCapacity: totalCap,
            activeInmates: totalActive,
            availableSpots: Math.max(0, totalCap - totalActive),
            occupancyRate: totalCap > 0 ? Math.round((totalActive / totalCap) * 100) : 0
          };

          tx.set(estRef, homologated);
          for (const upd of officerUpdates) {
            tx.set(
              db.collection('pnap_users').doc(upd.uid),
              { assignments: upd.assignments },
              { merge: true }
            );
            const scopeEvtId = `evt-scope-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
            tx.set(db.collection('pnap_audit_logs').doc(scopeEvtId), {
              eventId: scopeEvtId,
              timestamp: nowIso,
              userId: user.uid,
              userName: user.profile.fullName,
              userRole: user.assignments.role,
              userScopeProvince: 'CENTRAL_GLOBAL',
              action: 'ADMIN_USER_SCOPE_BOUND',
              targetResource: `pnap/users/${upd.uid}`,
              details: `Vinculação automática (${upd.level}) no estabelecimento ${homologated.name} (${homologated.establishmentId}).`,
              ipAddress: clientIp,
              jurisdictionStatus: 'AUTHORIZED'
            });
          }
          tx.set(statsRef, updatedStats);

          const homologEvtId = `evt-hom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
          tx.set(db.collection('pnap_audit_logs').doc(homologEvtId), {
            eventId: homologEvtId,
            timestamp: nowIso,
            userId: user.uid,
            userName: user.profile.fullName,
            userRole: user.assignments.role,
            userScopeProvince: 'CENTRAL_GLOBAL',
            action: 'ESTABLISHMENT_HOMOLOGATED',
            targetResource: `pnap/provinces/${provinceId}/establishments/${establishmentId}`,
            details: `HOMOLOGAÇÃO OFICIAL: ${homologated.name} (${provinceId.toUpperCase()}) ativado com ${homologated.totalCapacity} vagas. Despacho: ${homologated.homologationDecreeNumber}.`,
            ipAddress: clientIp,
            jurisdictionStatus: 'AUTHORIZED'
          });

          return { homologated, updatedStats };
        });

        res.status(200).json({
          success: true,
          message: `${txResult.homologated.name} homologado em ${provinceId.toUpperCase()} (${txResult.homologated.totalCapacity} vagas).`,
          establishment: txResult.homologated,
          provinceStats: txResult.updatedStats
        });
      } catch (err) {
        handleServerError(err, res, 'Erro ao homologar estabelecimento.');
      }
    }
  );

  // --- ÍNDICE NACIONAL DE RECLUSOS & CONSULTA INTELIGENTE ---
  async function handleNationalIndexSearch(req: AuthenticatedRequest, res: Response) {
    const user = req.pnapUser!;
    const queryProvince = typeof req.query.provinceId === 'string' ? req.query.provinceId.trim() : '';
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const category = (typeof req.query.category === 'string' ? req.query.category.trim() : 'all') as SearchCategory;
    const custodyScope = (typeof req.query.custodyScope === 'string' ? req.query.custodyScope.trim() : 'ALL') as SearchCustodyScope;
    const rawLimit = typeof req.query.limit === 'string' ? Number(req.query.limit) : 50;
    const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(100, Math.floor(rawLimit)) : 50;

    if (queryProvince && queryProvince !== 'all' && !isValidProvinceId(queryProvince)) {
      res.status(400).json({ error: 'INVALID_PROVINCE', message: 'Província de pesquisa inválida.' });
      return;
    }

    try {
      const db = deps.getDb();
      const preferredProvinceId =
        isValidProvinceId(user.assignments.assignedProvinceId)
          ? user.assignments.assignedProvinceId
          : undefined;

      const env = resolveScopeEnvelope(user);
      const policy = getRoleWorkspacePolicy(user.assignments.role);
      const mustConfineIndex = env.hasSubEstablishmentConfinement || !policy.canAccessNationalIndexCrossProvince;

      const searched = await searchNationalIndexInFirestore(db, {
        q,
        category,
        custodyScope,
        provinceId: mustConfineIndex && preferredProvinceId ? preferredProvinceId : ((queryProvince || '') as ProvinceId | '' | 'all'),
        preferredProvinceId,
        limit
      });

      const filteredResults = mustConfineIndex
        ? searched.results.filter((item) => isIndexItemInUserScope(user, item))
        : searched.results;

      const isCrossProvince =
        !mustConfineIndex &&
        user.assignments.role !== 'CENTRAL_ADMIN' &&
        (!queryProvince || queryProvince !== user.assignments.assignedProvinceId);

      if (isCrossProvince) {
        await deps.writeAuditLog({
          userId: user.uid,
          userName: user.profile.fullName,
          userRole: user.assignments.role,
          userScopeProvince: user.assignments.assignedProvinceId,
          action: 'NATIONAL_INDEX_CROSS_PROVINCE_QUERY',
          targetResource: queryProvince
            ? `pnap/nationalInmateIndex/${queryProvince}`
            : 'pnap/nationalInmateIndex',
          details: `Consulta federada ao Índice Nacional (categoria=${category}, filtroTexto=${q ? 'SIM' : 'NAO'}) por utilizador de ${user.assignments.assignedProvinceId.toUpperCase()}.`,
          ipAddress: extractClientIp(req),
          jurisdictionStatus: 'CROSS_PROVINCE_QUERY'
        });
      }

      res.status(200).json({
        query: q,
        total: filteredResults.length,
        results: filteredResults,
        items: filteredResults
      });
    } catch (err) {
      handleServerError(err, res, 'Erro ao consultar o Índice Nacional de Reclusos.');
    }
  }

  app.get('/api/pnap/national-index/search', requirePnapAuth, handleNationalIndexSearch);
  app.get('/api/pnap/inmates/national-index', requirePnapAuth, handleNationalIndexSearch);

  app.post(
    '/api/pnap/inmates/precheck',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const canConsultPrecheck = [
        'CENTRAL_ADMIN',
        'PROVINCIAL_COMMAND',
        'ESTABLISHMENT_DIRECTOR',
        'OPERATIONAL_OFFICER',
        'PENAL_CONTROL',
        'AUDITOR_INSPECTOR'
      ].includes(user.assignments.role);

      if (!canConsultPrecheck) {
        await logBlockedAttempt(
          req,
          user,
          'BLOCKED_NATIONAL_PRECHECK',
          'pnap/inmates/precheck',
          `Perfil ${user.assignments.role} sem competência para pré-consulta nacional de internamento.`
        );
        res.status(403).json({
          error: 'FORBIDDEN',
          message: 'Acesso Negado: Pré-consulta nacional reservada a Controlo Penal e Direção.'
        });
        return;
      }

      try {
        const result = await precheckInmateConsultation(
          deps.getDb(),
          { user, ipAddress: extractClientIp(req) },
          {
            inmateId: req.body?.inmateId,
            biNumber: req.body?.biNumber,
            idDocumentType: req.body?.idDocumentType,
            idDocumentNumber: req.body?.idDocumentNumber,
            matricula: req.body?.matricula,
            fullName: req.body?.fullName,
            dateOfBirth: req.body?.dateOfBirth,
            fatherName: req.body?.fatherName,
            motherName: req.body?.motherName
          }
        );

        res.status(200).json({
          ...result,
          ...(result.inmate
            ? { inmate: redactInmateClinicalData(result.inmate, user.assignments.role) }
            : {})
        });
      } catch (err) {
        handleServerError(err, res, 'Erro na consulta prévia nacional de identidade.');
      }
    }
  );

  app.get(
    '/api/pnap/inmates/:inmateId',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const inmateId = String(req.params.inmateId || '').trim();
      const mode = req.query.mode === 'reentry' ? 'reentry' : 'default';

      if (!inmateId) {
        res.status(400).json({ error: 'INVALID_INMATE_ID', message: 'ID da FUR inválido.' });
        return;
      }

      try {
        const db = deps.getDb();
        const inmateRef = db.collection('pnap_inmates').doc(inmateId);
        const snap = await inmateRef.get();
        if (!snap.exists) {
          res.status(404).json({ error: 'INMATE_NOT_FOUND', message: 'Ficha Única do recluso não encontrada.' });
          return;
        }

        const inmate = snap.data() as Inmate;
        const custodyState = resolveEffectiveCustodyState(inmate);

        if (mode === 'reentry') {
          const canRehydrateByRole = [
            'CENTRAL_ADMIN',
            'PROVINCIAL_COMMAND',
            'ESTABLISHMENT_DIRECTOR',
            'OPERATIONAL_OFFICER',
            'PENAL_CONTROL'
          ].includes(user.assignments.role);

          const rehydratableStates = new Set([
            'LIBERTADO',
            'EVADIDO',
            'EM_PASSE_EXTRAPENAL',
            'NAO_RETORNADO_PASSE',
            'EM_TRANSITO_TRANSFERENCIA',
            'FALECIDO'
          ]);

          if (!canRehydrateByRole || !rehydratableStates.has(custodyState)) {
            await logBlockedAttempt(
              req,
              user,
              'BLOCKED_FUR_REENTRY_READ',
              `pnap/inmates/${inmateId}`,
              `Tentativa bloqueada de reidratação da FUR (${custodyState}) por ${user.assignments.role}.`
            );
            res.status(403).json({
              error: 'FORBIDDEN',
              message:
                'Acesso Negado: Reidratação interprovincial reservada a arquivos inativos, evadidos, passes ou trânsito por perfil de Controlo Penal.'
            });
            return;
          }

          if (
            user.assignments.role !== 'CENTRAL_ADMIN' &&
            user.assignments.assignedProvinceId !== inmate.provinceId
          ) {
            await deps.writeAuditLog({
              userId: user.uid,
              userName: user.profile.fullName,
              userRole: user.assignments.role,
              userScopeProvince: user.assignments.assignedProvinceId,
              action: 'CROSS_PROVINCE_FUR_REHYDRATE',
              targetResource: `pnap/inmates/${inmateId}`,
              details: `Pré-carregamento interprovincial da FUR ${inmate.profile.matricula} (${custodyState}) para consulta/restauração em ${user.assignments.assignedProvinceId.toUpperCase()}.`,
              ipAddress: extractClientIp(req),
              jurisdictionStatus: 'CROSS_PROVINCE_QUERY'
            });
          }

          const procsSnap = await inmateRef.collection('judicial_processes').get();
          const processes = procsSnap.docs.map((d) => d.data() as JudicialProcess);
          let pendingTransfer: TransferRecord | null = null;
          if (inmate.pendingTransferId) {
            const trfSnap = await db.collection('pnap_transfers').doc(inmate.pendingTransferId).get();
            if (trfSnap.exists) {
              pendingTransfer = trfSnap.data() as TransferRecord;
            }
          }

          res.status(200).json({
            inmate: redactInmateClinicalData(inmate, 'PENAL_CONTROL'),
            processes,
            pendingTransfer
          });
          return;
        }

        const canRead =
          user.assignments.role === 'AUDITOR_INSPECTOR'
            ? canOperateProvince(user, inmate.provinceId)
            : canOperateEstablishment(user, inmate.provinceId, inmate.establishmentId, {
                pavilionId: inmate.pavilionId,
                blockId: inmate.blockId,
                cellId: inmate.cellId
              });

        if (!canRead) {
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_INMATE_FUR_READ',
            `pnap/inmates/${inmateId}`,
            `Tentativa bloqueada de leitura da FUR fora da jurisdição.`
          );
          res.status(403).json({
            error: 'FORBIDDEN',
            message: 'Sem jurisdição territorial para consultar esta Ficha Única.'
          });
          return;
        }

        res.status(200).json({
          inmate: redactInmateClinicalData(inmate, user.assignments.role)
        });
      } catch (err) {
        handleServerError(err, res, 'Erro ao carregar Ficha Única do recluso.');
      }
    }
  );

  app.get(
    '/api/pnap/provinces/:provinceId/inmates',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const provinceId = String(req.params.provinceId || '');

      if (!isValidProvinceId(provinceId)) {
        res.status(400).json({ error: 'INVALID_PROVINCE', message: 'Província RDPA 2024 inválida.' });
        return;
      }

      if (!canOperateProvince(user, provinceId)) {
        await logBlockedAttempt(
          req,
          user,
          'BLOCKED_PROVINCIAL_INMATES_READ',
          `pnap/provinces/${provinceId}/inmates`,
          `Tentativa bloqueada de leitura de fichas prisionais em ${provinceId.toUpperCase()}.`
        );
        res.status(403).json({
          error: 'PROVINCIAL_ISOLATION_VIOLATION',
          message: `Acesso Negado: Isolamento provincial impede leitura de reclusos em ${provinceId.toUpperCase()}.`
        });
        return;
      }

      try {
        const db = deps.getDb();
        const snap = await db
          .collection('pnap_inmates')
          .where('provinceId', '==', provinceId)
          .get();

        let inmates = snap.docs
          .map((d) => d.data() as Inmate)
          .filter((inm) =>
            user.assignments.role === 'AUDITOR_INSPECTOR'
              ? true
              : isInmateInUserScope(user, inm)
          );

        inmates = inmates.map((inm) => redactInmateClinicalData(inm, user.assignments.role));
        res.status(200).json({ provinceId, inmates });
      } catch (err) {
        handleServerError(err, res, 'Erro ao listar reclusos da província.');
      }
    }
  );

  // --- ENTRADA / INTERNAMENTO TRANSACIONAL (UNICIDADE NACIONAL + VERSÃO) ---
  app.post('/api/pnap/inmates/admission', requirePnapAuth, async (req: AuthenticatedRequest, res) => {
    const user = req.pnapUser!;
    const inmatePayload = req.body as
      | (Partial<Inmate> & { reentry?: boolean; intakeProperty?: Partial<AdmissionIntakeProperty> })
      | undefined;

    const provinceId = inmatePayload?.provinceId;
    const establishmentId = inmatePayload?.establishmentId?.trim() || '';

    if (!isValidProvinceId(provinceId) || !establishmentId) {
      res.status(400).json({
        error: 'INVALID_PAYLOAD',
        message: 'Província RDPA 2024 e estabelecimento de internamento são obrigatórios.'
      });
      return;
    }

    const etapa1Perm = canRegisterAdmissionAndWarrant(user, provinceId, establishmentId);
    if (!canManagePenalControl(user, provinceId, establishmentId) || !etapa1Perm.allowed) {
      await logBlockedAttempt(
        req,
        user,
        'BLOCKED_INMATE_ADMISSION_ATTEMPT',
        `pnap/provinces/${provinceId}/establishments/${establishmentId}/inmates`,
        `Tentativa bloqueada de internamento fora da jurisdição ou perfil não autorizado (${provinceId.toUpperCase()} / ${establishmentId}).`
      );
      res.status(403).json({
        error: 'FORBIDDEN',
        message: etapa1Perm.allowed
          ? `Acesso Negado: Sem competência de Controlo Penal para admitir reclusos em ${provinceId.toUpperCase()}.`
          : `Acesso Negado (Etapa 1): ${etapa1Perm.reason}`
      });
      return;
    }

    if (!inmatePayload?.profile?.fullName?.trim() || !inmatePayload?.profile?.matricula?.trim()) {
      res.status(400).json({
        error: 'MISSING_INMATE_FIELDS',
        message: 'Nome completo e matrícula do recluso são obrigatórios.'
      });
      return;
    }

    try {
      const rawBodyOp = (inmatePayload as { operationId?: unknown } | undefined)?.operationId;
      const headerOp = req.header('x-operation-id') ?? req.header('idempotency-key');
      const operationId =
        rawBodyOp !== undefined && rawBodyOp !== null && rawBodyOp !== ''
          ? (rawBodyOp as string)
          : headerOp !== undefined && headerOp !== ''
          ? headerOp
          : undefined;
      const result = await admitInmateTransactional(
        deps.getDb(),
        { user, ipAddress: extractClientIp(req) },
        {
          ...(inmatePayload || {}),
          ...(operationId !== undefined ? { operationId } : {})
        }
      );
      res.status(result.idempotentReplay ? 200 : 201).json({
        success: true,
        inmate: redactInmateClinicalData(result.inmate, user.assignments.role),
        admission: redactAdmissionForViewer(result.admission, user.assignments.role),
        process: result.process,
        ...(result.idempotentReplay ? { idempotentReplay: true } : {})
      });
    } catch (err) {
      handleServerError(err, res, 'Erro ao registar internamento.');
    }
  });

  // --- FLUXO OPERACIONAL DE INTERNAMENTOS (5 ETAPAS · RBAC + SLA 72H + SIGILO CLÍNICO) ---
  app.get('/api/pnap/admissions', requirePnapAuth, async (req: AuthenticatedRequest, res) => {
    const user = req.pnapUser!;
    try {
      const db = deps.getDb();
      const isGlobal =
        user.assignments.role === 'CENTRAL_ADMIN' ||
        (user.assignments.role === 'AUDITOR_INSPECTOR' && user.assignments.assignedProvinceId === 'all');

      const snap = isGlobal
        ? await db.collection('pnap_admissions').get()
        : await db
            .collection('pnap_admissions')
            .where('provinceId', '==', user.assignments.assignedProvinceId)
            .get();

      let admissions = snap.docs.map((d) => d.data() as AdmissionRecord);
      if (
        !isGlobal &&
        user.assignments.role !== 'PROVINCIAL_COMMAND' &&
        user.assignments.role !== 'AUDITOR_INSPECTOR' &&
        user.assignments.assignedEstablishmentId
      ) {
        admissions = admissions.filter(
          (a) => a.establishmentId === user.assignments.assignedEstablishmentId
        );
      }
      if (resolveScopeEnvelope(user).hasSubEstablishmentConfinement) {
        const inmateSnap = await db
          .collection('pnap_inmates')
          .where('provinceId', '==', user.assignments.assignedProvinceId)
          .get();
        const allowedIds = new Set(
          inmateSnap.docs
            .map((d) => d.data() as Inmate)
            .filter((inm) => isInmateInUserScope(user, inm))
            .map((inm) => inm.inmateId)
        );
        admissions = admissions.filter((a) => allowedIds.has(a.inmateId));
      }

      admissions.sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''));
      const redacted = admissions.map((adm) => redactAdmissionForViewer(adm, user.assignments.role));
      res.status(200).json({ admissions: redacted });
    } catch (err) {
      handleServerError(err, res, 'Erro ao listar registos de internamento.');
    }
  });

  // Etapa 2: Recolher Biometria e Espólio (Exclusivo Operador)
  app.post(
    '/api/pnap/admissions/:admissionId/biometrics-property',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const admissionId = String(req.params.admissionId || '').trim();
      try {
        const db = deps.getDb();
        const admSnap = await db.collection('pnap_admissions').doc(admissionId).get();
        if (!admSnap.exists) {
          res.status(404).json({ error: 'ADMISSION_NOT_FOUND', message: 'Registo de internamento não encontrado.' });
          return;
        }
        const adm = admSnap.data() as AdmissionRecord;
        const perm = canCollectBiometricsAndProperty(user, adm);
        if (!perm.allowed) {
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_ADMISSION_BIOMETRICS_PROPERTY',
            `pnap/admissions/${admissionId}/biometrics-property`,
            perm.reason
          );
          res.status(403).json({ error: 'FORBIDDEN', message: `Acesso Negado: ${perm.reason}` });
          return;
        }

        const result = await collectAdmissionBiometricsPropertyTransactional(
          db,
          { user, ipAddress: extractClientIp(req) },
          admissionId,
          req.body || {}
        );
        res.status(200).json({
          success: true,
          admission: redactAdmissionForViewer(result.admission, user.assignments.role),
          inmate: redactInmateClinicalData(result.inmate, user.assignments.role)
        });
      } catch (err) {
        handleServerError(err, res, 'Erro ao registar biometria e espólio do internamento.');
      }
    }
  );

  // Etapa 3: Atribuir Cela de Triagem (Operador/Diretor) ou Solicitar Isolamento Clínico (Saúde/Psicossocial)
  app.post(
    '/api/pnap/admissions/:admissionId/triage-cell',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const admissionId = String(req.params.admissionId || '').trim();
      const mode: 'ASSIGN_CELL' | 'REQUEST_ISOLATION' =
        req.body?.mode === 'REQUEST_ISOLATION' ? 'REQUEST_ISOLATION' : 'ASSIGN_CELL';
      try {
        const db = deps.getDb();
        const admSnap = await db.collection('pnap_admissions').doc(admissionId).get();
        if (!admSnap.exists) {
          res.status(404).json({ error: 'ADMISSION_NOT_FOUND', message: 'Registo de internamento não encontrado.' });
          return;
        }
        const adm = admSnap.data() as AdmissionRecord;
        const perm =
          mode === 'REQUEST_ISOLATION'
            ? canRequestClinicalIsolation(user, adm)
            : canAssignOrUpdateTriageCell(user, adm);
        if (!perm.allowed) {
          await logBlockedAttempt(
            req,
            user,
            mode === 'REQUEST_ISOLATION'
              ? 'BLOCKED_ADMISSION_ISOLATION_REQUEST'
              : 'BLOCKED_ADMISSION_TRIAGE_CELL',
            `pnap/admissions/${admissionId}/triage-cell`,
            perm.reason
          );
          res.status(403).json({ error: 'FORBIDDEN', message: `Acesso Negado: ${perm.reason}` });
          return;
        }

        const result = await assignAdmissionTriageCellOrIsolationTransactional(
          db,
          { user, ipAddress: extractClientIp(req) },
          admissionId,
          { ...(req.body || {}), mode }
        );
        res.status(200).json({
          success: true,
          admission: redactAdmissionForViewer(result.admission, user.assignments.role),
          inmate: redactInmateClinicalData(result.inmate, user.assignments.role)
        });
      } catch (err) {
        handleServerError(err, res, 'Erro ao atualizar cela de triagem ou isolamento clínico.');
      }
    }
  );

  // Etapa 4: Exame Médico / Criminológico até 72h (Exclusivo Posto Médico / Psicossocial)
  app.post(
    '/api/pnap/admissions/:admissionId/medical-exam',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const admissionId = String(req.params.admissionId || '').trim();
      try {
        const db = deps.getDb();
        const admSnap = await db.collection('pnap_admissions').doc(admissionId).get();
        if (!admSnap.exists) {
          res.status(404).json({ error: 'ADMISSION_NOT_FOUND', message: 'Registo de internamento não encontrado.' });
          return;
        }
        const adm = admSnap.data() as AdmissionRecord;
        const perm = canPerformMedicalExam72h(user, adm);
        if (!perm.allowed) {
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_ADMISSION_MEDICAL_EXAM',
            `pnap/admissions/${admissionId}/medical-exam`,
            perm.reason
          );
          res.status(403).json({ error: 'FORBIDDEN', message: `Acesso Negado: ${perm.reason}` });
          return;
        }

        const result = await recordAdmissionMedicalExam72hTransactional(
          db,
          { user, ipAddress: extractClientIp(req) },
          admissionId,
          req.body || {}
        );
        res.status(200).json({
          success: true,
          admission: redactAdmissionForViewer(result.admission, user.assignments.role),
          inmate: redactInmateClinicalData(result.inmate, user.assignments.role),
          ...(result.healthRecord ? { healthRecord: result.healthRecord } : {})
        });
      } catch (err) {
        handleServerError(err, res, 'Erro ao registar exame inicial até 72h.');
      }
    }
  );

  // Etapa 5: Preparar Processo (Operador) / Parecer Inicial (Saúde/Psicossocial) / Homologar (Diretor)
  app.post(
    '/api/pnap/admissions/:admissionId/homologate',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const admissionId = String(req.params.admissionId || '').trim();
      const rawAction = req.body?.action;
      const action: 'PREPARE_PROCESS' | 'ATTACH_OPINION' | 'HOMOLOGATE' =
        rawAction === 'PREPARE_PROCESS' || rawAction === 'ATTACH_OPINION' ? rawAction : 'HOMOLOGATE';

      try {
        const db = deps.getDb();
        const admSnap = await db.collection('pnap_admissions').doc(admissionId).get();
        if (!admSnap.exists) {
          res.status(404).json({ error: 'ADMISSION_NOT_FOUND', message: 'Registo de internamento não encontrado.' });
          return;
        }
        const adm = admSnap.data() as AdmissionRecord;
        const perm =
          action === 'PREPARE_PROCESS'
            ? canPrepareIndividualProcess(user, adm)
            : action === 'ATTACH_OPINION'
            ? canAttachInitialOpinion(user, adm)
            : canHomologateIndividualProcess(user, adm);

        if (!perm.allowed) {
          await logBlockedAttempt(
            req,
            user,
            `BLOCKED_ADMISSION_${action}`,
            `pnap/admissions/${admissionId}/homologate`,
            perm.reason
          );
          res.status(403).json({ error: 'FORBIDDEN', message: `Acesso Negado: ${perm.reason}` });
          return;
        }

        const result = await homologateAdmissionProcessTransactional(
          db,
          { user, ipAddress: extractClientIp(req) },
          admissionId,
          {
            action,
            initialOpinionSummary: req.body?.initialOpinionSummary,
            initialRegime: req.body?.initialRegime,
            notes: req.body?.notes
          }
        );
        res.status(200).json({
          success: true,
          admission: redactAdmissionForViewer(result.admission, user.assignments.role),
          inmate: redactInmateClinicalData(result.inmate, user.assignments.role)
        });
      } catch (err) {
        handleServerError(err, res, 'Erro ao processar homologação do processo individual.');
      }
    }
  );

  // Momento Zero: Registo de Devolução à Procedência (Art. 13.º al. h) e 89.º al. e))
  app.post('/api/pnap/admissions/return-origin', requirePnapAuth, async (req: AuthenticatedRequest, res) => {
    const user = req.pnapUser!;
    const provinceId = req.body?.provinceId;
    const establishmentId = String(req.body?.establishmentId || '').trim();
    if (!isValidProvinceId(provinceId) || !establishmentId) {
      res.status(400).json({ error: 'INVALID_PAYLOAD', message: 'Província e estabelecimento são obrigatórios.' });
      return;
    }
    const perm = canIssueOriginReturnOrder(user, provinceId, establishmentId);
    if (!perm.allowed) {
      await logBlockedAttempt(
        req,
        user,
        'BLOCKED_ADMISSION_ORIGIN_RETURN',
        `pnap/admissions/return-origin`,
        perm.reason
      );
      res.status(403).json({ error: 'FORBIDDEN', message: `Acesso Negado: ${perm.reason}` });
      return;
    }
    try {
      const rawBodyOp = req.body?.operationId as unknown;
      const headerOp = req.header('x-operation-id') ?? req.header('idempotency-key');
      const operationId =
        rawBodyOp !== undefined && rawBodyOp !== null && rawBodyOp !== ''
          ? (rawBodyOp as string)
          : headerOp !== undefined && headerOp !== ''
          ? headerOp
          : undefined;
      const result = await registerOriginReturnAdmissionTransactional(
        deps.getDb(),
        { user, ipAddress: extractClientIp(req) },
        {
          ...(req.body || {}),
          provinceId,
          establishmentId,
          ...(operationId !== undefined ? { operationId } : {})
        }
      );
      res.status(result.idempotentReplay ? 200 : 201).json({
        success: true,
        admission: redactAdmissionForViewer(result.admission, user.assignments.role),
        ...(result.idempotentReplay ? { idempotentReplay: true } : {})
      });
    } catch (err) {
      handleServerError(err, res, 'Erro ao registar devolução à procedência.');
    }
  });

  // Momento Zero: Encaminhamento Jurisdicional Obrigatório para Menor de 16 anos (Lei n.º 38/20, art. 17.º)
  app.post('/api/pnap/admissions/juvenile-referral', requirePnapAuth, async (req: AuthenticatedRequest, res) => {
    const user = req.pnapUser!;
    const provinceId = req.body?.provinceId;
    const establishmentId = String(req.body?.establishmentId || '').trim();
    if (!isValidProvinceId(provinceId) || !establishmentId) {
      res.status(400).json({ error: 'INVALID_PAYLOAD', message: 'Província e estabelecimento são obrigatórios.' });
      return;
    }
    const perm = canRegisterAdmissionAndWarrant(user, provinceId, establishmentId);
    if (!canManagePenalControl(user, provinceId, establishmentId) || !perm.allowed) {
      await logBlockedAttempt(
        req,
        user,
        'BLOCKED_JUVENILE_JURISDICTIONAL_REFERRAL',
        'pnap/admissions/juvenile-referral',
        perm.allowed
          ? `Perfil ${user.assignments.role} sem competência para registar encaminhamento jurisdicional em ${provinceId.toUpperCase()}.`
          : perm.reason
      );
      res.status(403).json({
        error: 'FORBIDDEN',
        message: perm.allowed
          ? `Acesso Negado: Sem competência de Controlo Penal para registar encaminhamento jurisdicional.`
          : `Acesso Negado: ${perm.reason}`
      });
      return;
    }
    try {
      const rawBodyOp = req.body?.operationId as unknown;
      const headerOp = req.header('x-operation-id') ?? req.header('idempotency-key');
      const operationId =
        rawBodyOp !== undefined && rawBodyOp !== null && rawBodyOp !== ''
          ? (rawBodyOp as string)
          : headerOp !== undefined && headerOp !== ''
          ? headerOp
          : undefined;
      const result = await registerJuvenileJurisdictionalReferralTransactional(
        deps.getDb(),
        { user, ipAddress: extractClientIp(req) },
        {
          ...(req.body || {}),
          provinceId,
          establishmentId,
          ...(operationId !== undefined ? { operationId } : {})
        }
      );
      res.status(result.idempotentReplay ? 200 : 201).json({
        success: true,
        referral: result.referral,
        admission: redactAdmissionForViewer(result.admission, user.assignments.role),
        ...(result.idempotentReplay ? { idempotentReplay: true } : {})
      });
    } catch (err) {
      handleServerError(err, res, 'Erro ao registar encaminhamento jurisdicional de menor de 16 anos.');
    }
  });

  // Regularização Transacional de Pendência da Ficha de Primeira Entrada (RBAC Granular + Promoção Atómica de Lock)
  app.post(
    '/api/pnap/admissions/:admissionId/pendencies/:pendencyId/resolve',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const admissionId = String(req.params.admissionId || '').trim();
      const pendencyId = String(req.params.pendencyId || '').trim();
      try {
        const db = deps.getDb();
        const admSnap = await db.collection('pnap_admissions').doc(admissionId).get();
        if (!admSnap.exists) {
          res.status(404).json({ error: 'ADMISSION_NOT_FOUND', message: 'Registo de internamento não encontrado.' });
          return;
        }
        const adm = admSnap.data() as AdmissionRecord;
        const pendingList = adm.pendingDocumentations || [];
        const targetPendency =
          pendingList.find((p) => p.pendencyId === pendencyId) ||
          pendingList.find((p) => p.category === pendencyId && p.status !== 'RESOLVIDA') ||
          pendingList.find((p) => p.category === pendencyId);

        if (!targetPendency) {
          res.status(404).json({ error: 'PENDENCY_NOT_FOUND', message: 'Pendência não encontrada neste internamento.' });
          return;
        }

        const perm = canResolveAdmissionPendency(user, adm, targetPendency.category);
        if (!perm.allowed) {
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_ADMISSION_PENDENCY_RESOLUTION',
            `pnap/admissions/${admissionId}/pendencies/${pendencyId}/resolve`,
            perm.reason
          );
          res.status(403).json({ error: 'FORBIDDEN', message: `Acesso Negado: ${perm.reason}` });
          return;
        }

        const rawBodyOp = req.body?.operationId as unknown;
        const headerOp = req.header('x-operation-id') ?? req.header('idempotency-key');
        const operationId =
          rawBodyOp !== undefined && rawBodyOp !== null && rawBodyOp !== ''
            ? (rawBodyOp as string)
            : headerOp !== undefined && headerOp !== ''
            ? headerOp
            : undefined;
        const expectedVersion =
          req.body?.expectedVersion !== undefined ? Number(req.body.expectedVersion) : undefined;

        const result = await resolveAdmissionPendencyTransactional(
          db,
          { user, ipAddress: extractClientIp(req) },
          admissionId,
          pendencyId,
          {
            ...(req.body || {}),
            ...(operationId !== undefined ? { operationId } : {}),
            ...(expectedVersion !== undefined ? { expectedVersion } : {})
          }
        );
        res.status(200).json({
          success: true,
          admission: redactAdmissionForViewer(result.admission, user.assignments.role),
          inmate: redactInmateClinicalData(result.inmate, user.assignments.role),
          ...(result.idempotentReplay ? { idempotentReplay: true } : {})
        });
      } catch (err) {
        handleServerError(err, res, 'Erro ao regularizar pendência documental do internamento.');
      }
    }
  );

  // Blocos C & D: Entrevista Psicológica & Entrevista Reabilitativa / Compartimentação 30d
  app.post('/api/pnap/admissions/:admissionId/psych-rehab', requirePnapAuth, async (req: AuthenticatedRequest, res) => {
    const user = req.pnapUser!;
    const admissionId = String(req.params.admissionId || '').trim();
    const mode: 'PSYCHOLOGY' | 'REHABILITATION' =
      req.body?.mode === 'REHABILITATION' ? 'REHABILITATION' : 'PSYCHOLOGY';
    try {
      const db = deps.getDb();
      const admSnap = await db.collection('pnap_admissions').doc(admissionId).get();
      if (!admSnap.exists) {
        res.status(404).json({ error: 'ADMISSION_NOT_FOUND', message: 'Registo de internamento não encontrado.' });
        return;
      }
      const adm = admSnap.data() as AdmissionRecord;
      const perm =
        mode === 'PSYCHOLOGY'
          ? canRecordPsychologyInterview(user, adm)
          : canRecordRehabilitationIntake(user, adm);
      if (!perm.allowed) {
        await logBlockedAttempt(
          req,
          user,
          `BLOCKED_ADMISSION_${mode}`,
          `pnap/admissions/${admissionId}/psych-rehab`,
          perm.reason
        );
        res.status(403).json({ error: 'FORBIDDEN', message: `Acesso Negado: ${perm.reason}` });
        return;
      }
      const result = await recordAdmissionPsychologyOrRehabTransactional(
        db,
        { user, ipAddress: extractClientIp(req) },
        admissionId,
        { ...(req.body || {}), mode }
      );
      res.status(200).json({
        success: true,
        ...(result.idempotentReplay ? { idempotentReplay: true } : {}),
        admission: redactAdmissionForViewer(result.admission, user.assignments.role),
        inmate: redactInmateClinicalData(result.inmate, user.assignments.role)
      });
    } catch (err) {
      handleServerError(err, res, 'Erro ao registar avaliação de Psicologia / Reabilitação.');
    }
  });

  // Bloco E2: Ofício ao Juiz da Causa / MP (15 a 30 dias)
  app.post('/api/pnap/admissions/:admissionId/court-oficio', requirePnapAuth, async (req: AuthenticatedRequest, res) => {
    const user = req.pnapUser!;
    const admissionId = String(req.params.admissionId || '').trim();
    try {
      const db = deps.getDb();
      const admSnap = await db.collection('pnap_admissions').doc(admissionId).get();
      if (!admSnap.exists) {
        res.status(404).json({ error: 'ADMISSION_NOT_FOUND', message: 'Registo de internamento não encontrado.' });
        return;
      }
      const adm = admSnap.data() as AdmissionRecord;
      const perm = canManageCourtRequestOficio(user, adm);
      if (!perm.allowed) {
        await logBlockedAttempt(
          req,
          user,
          'BLOCKED_ADMISSION_COURT_OFICIO',
          `pnap/admissions/${admissionId}/court-oficio`,
          perm.reason
        );
        res.status(403).json({ error: 'FORBIDDEN', message: `Acesso Negado: ${perm.reason}` });
        return;
      }
      const result = await manageAdmissionCourtOficioTransactional(
        db,
        { user, ipAddress: extractClientIp(req) },
        admissionId,
        req.body || {}
      );
      res.status(200).json({
        success: true,
        ...(result.idempotentReplay ? { idempotentReplay: true } : {}),
        admission: redactAdmissionForViewer(result.admission, user.assignments.role),
        inmate: redactInmateClinicalData(result.inmate, user.assignments.role)
      });
    } catch (err) {
      handleServerError(err, res, 'Erro ao atualizar Ofício ao Juiz.');
    }
  });

  // Bloco E3: Acta de Conclusão de Observação (30 dias — Art. 19.º, n.º 2)
  app.post('/api/pnap/admissions/:admissionId/observation-act', requirePnapAuth, async (req: AuthenticatedRequest, res) => {
    const user = req.pnapUser!;
    const admissionId = String(req.params.admissionId || '').trim();
    try {
      const db = deps.getDb();
      const admSnap = await db.collection('pnap_admissions').doc(admissionId).get();
      if (!admSnap.exists) {
        res.status(404).json({ error: 'ADMISSION_NOT_FOUND', message: 'Registo de internamento não encontrado.' });
        return;
      }
      const adm = admSnap.data() as AdmissionRecord;
      const perm = canSignObservationConclusionAct(user, adm);
      if (!perm.allowed) {
        await logBlockedAttempt(
          req,
          user,
          'BLOCKED_ADMISSION_OBSERVATION_ACT',
          `pnap/admissions/${admissionId}/observation-act`,
          perm.reason
        );
        res.status(403).json({ error: 'FORBIDDEN', message: `Acesso Negado: ${perm.reason}` });
        return;
      }
      const result = await signObservationConclusionActTransactional(
        db,
        { user, ipAddress: extractClientIp(req) },
        admissionId,
        req.body || {}
      );
      res.status(200).json({
        success: true,
        ...(result.idempotentReplay ? { idempotentReplay: true } : {}),
        admission: redactAdmissionForViewer(result.admission, user.assignments.role),
        inmate: redactInmateClinicalData(result.inmate, user.assignments.role)
      });
    } catch (err) {
      handleServerError(err, res, 'Erro ao assinar Acta de Observação (30 dias).');
    }
  });

  // Bloco E4: Plano Individual de Reabilitação ou Acompanhamento (pós-30 dias — Art. 21.º)
  app.post('/api/pnap/admissions/:admissionId/individual-plan', requirePnapAuth, async (req: AuthenticatedRequest, res) => {
    const user = req.pnapUser!;
    const admissionId = String(req.params.admissionId || '').trim();
    try {
      const db = deps.getDb();
      const admSnap = await db.collection('pnap_admissions').doc(admissionId).get();
      if (!admSnap.exists) {
        res.status(404).json({ error: 'ADMISSION_NOT_FOUND', message: 'Registo de internamento não encontrado.' });
        return;
      }
      const adm = admSnap.data() as AdmissionRecord;
      const perm = canCreateIndividualPlan(user, adm);
      if (!perm.allowed) {
        await logBlockedAttempt(
          req,
          user,
          'BLOCKED_ADMISSION_INDIVIDUAL_PLAN',
          `pnap/admissions/${admissionId}/individual-plan`,
          perm.reason
        );
        res.status(403).json({ error: 'FORBIDDEN', message: `Acesso Negado: ${perm.reason}` });
        return;
      }
      const result = await createAdmissionIndividualPlanTransactional(
        db,
        { user, ipAddress: extractClientIp(req) },
        admissionId,
        req.body || {}
      );
      res.status(200).json({
        success: true,
        ...(result.idempotentReplay ? { idempotentReplay: true } : {}),
        admission: redactAdmissionForViewer(result.admission, user.assignments.role),
        inmate: redactInmateClinicalData(result.inmate, user.assignments.role)
      });
    } catch (err) {
      handleServerError(err, res, 'Erro ao criar Plano Individual.');
    }
  });

  // --- SAÍDAS RIGOROSAS, PASSE EXTRAPENAL & DESPACHO DE TRANSFERÊNCIA ---
  app.get('/api/pnap/releases', requirePnapAuth, async (req: AuthenticatedRequest, res) => {
    const user = req.pnapUser!;
    try {
      const db = deps.getDb();
      const isGlobal =
        user.assignments.role === 'CENTRAL_ADMIN' ||
        (user.assignments.role === 'AUDITOR_INSPECTOR' && user.assignments.assignedProvinceId === 'all');

      const snap = isGlobal
        ? await db.collection('pnap_releases').get()
        : await db
            .collection('pnap_releases')
            .where('provinceId', '==', user.assignments.assignedProvinceId)
            .get();

      let releases = snap.docs.map((d) => d.data() as ReleaseRecord);
      if (
        !isGlobal &&
        user.assignments.role !== 'PROVINCIAL_COMMAND' &&
        user.assignments.role !== 'AUDITOR_INSPECTOR' &&
        user.assignments.assignedEstablishmentId
      ) {
        releases = releases.filter(
          (r) => r.establishmentId === user.assignments.assignedEstablishmentId
        );
      }
      if (resolveScopeEnvelope(user).hasSubEstablishmentConfinement) {
        const inmateSnap = await db
          .collection('pnap_inmates')
          .where('provinceId', '==', user.assignments.assignedProvinceId)
          .get();
        const allowedIds = new Set(
          inmateSnap.docs
            .map((d) => d.data() as Inmate)
            .filter((inm) => isInmateInUserScope(user, inm))
            .map((inm) => inm.inmateId)
        );
        releases = releases.filter((r) => allowedIds.has(r.inmateId));
      }

      releases.sort((a, b) => (b.registeredAt || '').localeCompare(a.registeredAt || ''));
      res.status(200).json({ releases });
    } catch (err) {
      handleServerError(err, res, 'Erro ao listar registos de saídas e libertações.');
    }
  });

  app.post('/api/pnap/inmates/:inmateId/exit', requirePnapAuth, async (req: AuthenticatedRequest, res) => {
    const user = req.pnapUser!;
    const inmateId = String(req.params.inmateId || '').trim();
    const {
      modality,
      documentNumber,
      authorityOrDetail,
      exitDate,
      destinationProvinceId,
      destinationEstablishmentId,
      transferModality,
      destinationAddress,
      returnDueAt,
      keepProcessActiveOnProvisional,
      notes,
      approvedByDirector,
      extinguishProcessId,
      chainNextProcess,
      instructOnly,
      workflowMode,
      exitChecklist,
      escapeData,
      deathData,
      licenseData,
      expectedVersion
    } = req.body || {};

    if (!inmateId || !VALID_EXIT_MODALITIES.includes(modality)) {
      res.status(400).json({
        error: 'INVALID_EXIT_MODALITY',
        message: 'Informe um recluso e uma modalidade de saída válida.'
      });
      return;
    }

    if (
      !String(documentNumber || '').trim() ||
      !String(authorityOrDetail || '').trim() ||
      !String(exitDate || '').trim()
    ) {
      res.status(400).json({
        error: 'MISSING_EXIT_FIELDS',
        message: 'Documento legal, autoridade/detalhe e data de saída são obrigatórios.'
      });
      return;
    }

    try {
      const db = deps.getDb();
      const inmateSnap = await db.collection('pnap_inmates').doc(inmateId).get();
      if (!inmateSnap.exists) {
        res.status(404).json({
          error: 'INMATE_NOT_FOUND',
          message: 'Recluso não encontrado no Firestore.'
        });
        return;
      }

      const inmate = inmateSnap.data() as Inmate;
      const resolvedPerm =
        modality === 'EVASAO'
          ? canRegisterEscapeAndAlert(user, inmate.provinceId, inmate.establishmentId)
          : modality === 'OBITO' && workflowMode === 'NEP_SPLIT'
          ? user.assignments.role === 'HEALTH_SPECIALIST'
            ? canAttestDeathMedical(user, inmate.provinceId, inmate.establishmentId)
            : canFinalizeDeathCommunications(user, inmate.provinceId, inmate.establishmentId)
          : modality === 'OBITO'
          ? {
              allowed:
                user.assignments.role === 'CENTRAL_ADMIN' ||
                canManagePenalControl(user, inmate.provinceId, inmate.establishmentId),
              reason: 'Sem competência para registar óbito.'
            }
          : modality === 'PASSE_EXTRAPENAL'
          ? canRequestExitLicense(user, inmate.provinceId, inmate.establishmentId)
          : modality === 'TRANSFERENCIA'
          ? {
              allowed: canManagePenalControl(user, inmate.provinceId, inmate.establishmentId),
              reason: 'Sem competência de Controlo Penal.'
            }
          : canInstructLegalRelease(user, inmate.provinceId, inmate.establishmentId);

      if (!resolvedPerm.allowed || !isInmateInUserScope(user, inmate)) {
        const denyReason = resolvedPerm.allowed
          ? 'Acesso negado: recluso fora da sua sub-unidade (pavilhão/bloco/cela) atribuída.'
          : resolvedPerm.reason;
        await logBlockedAttempt(
          req,
          user,
          'BLOCKED_INMATE_EXIT_ATTEMPT',
          `pnap/provinces/${inmate.provinceId}/establishments/${inmate.establishmentId}/inmates/${inmateId}`,
          `Tentativa bloqueada de saída (${modality}) para ${inmate.profile.fullName}: ${denyReason}`
        );
        res.status(403).json({
          error: 'FORBIDDEN',
          message: `Acesso Negado: ${denyReason}`
        });
        return;
      }

      const parsedExpectedVersion =
        expectedVersion !== undefined ? Number(expectedVersion) : undefined;
      const validTransferModality: TransferModality | undefined =
        transferModality === 'TEMPORARIA' || transferModality === 'PRECARIA' || transferModality === 'DEFINITIVA'
          ? transferModality
          : undefined;

      const result = await registerExitTransactional(
        db,
        { user, ipAddress: extractClientIp(req) },
        inmateId,
        {
          modality,
          documentNumber: String(documentNumber).trim(),
          authorityOrDetail: String(authorityOrDetail).trim(),
          exitDate: String(exitDate).trim(),
          destinationProvinceId,
          destinationEstablishmentId,
          transferModality: validTransferModality,
          destinationAddress,
          returnDueAt,
          keepProcessActiveOnProvisional: Boolean(keepProcessActiveOnProvisional),
          notes,
          approvedByDirector,
          extinguishProcessId,
          chainNextProcess: Boolean(chainNextProcess),
          instructOnly: Boolean(instructOnly),
          workflowMode: workflowMode === 'NEP_SPLIT' ? 'NEP_SPLIT' : undefined,
          exitChecklist,
          escapeData,
          deathData,
          licenseData,
          expectedVersion: parsedExpectedVersion
        }
      );

      res.status(200).json({
        success: true,
        message: result.pendingApproval
          ? `Pedido de Licença de Saída instruído para ${inmate.profile.fullName}. Aguarda despacho do Diretor do EP.`
          : `Saída registada (${modality} ➔ ${result.record?.resultingStatus || result.inmate.custodyState}): ${inmate.profile.fullName}.`,
        ...(result.record ? { record: result.record } : {}),
        ...(result.pendingApproval ? { pendingApproval: true } : {}),
        inmate: redactInmateClinicalData(result.inmate, user.assignments.role),
        ...(result.transfer ? { transfer: result.transfer } : {}),
        ...(result.movement ? { movement: result.movement } : {})
      });
    } catch (err) {
      handleServerError(err, res, 'Erro ao registar saída do recluso.');
    }
  });

  // Validar e Assinar Guia de Soltura (Diretor ou Chefe Controlo Penal c/ delegação)
  app.post(
    '/api/pnap/releases/:releaseId/sign-guide',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const releaseId = String(req.params.releaseId || '').trim();
      const { exitChecklist, delegatedByDirectorRef, chainNextProcess, notes, expectedVersion } =
        req.body || {};
      try {
        const db = deps.getDb();
        const relSnap = await db.collection('pnap_releases').doc(releaseId).get();
        if (!relSnap.exists) {
          res.status(404).json({ error: 'RELEASE_NOT_FOUND', message: 'Registo de soltura não encontrado.' });
          return;
        }
        const rel = relSnap.data() as ReleaseRecord;
        const perm = canValidateAndSignReleaseGuide(
          user,
          rel.provinceId,
          rel.establishmentId,
          delegatedByDirectorRef
        );
        const subUnitOk = perm.allowed && (await isInmateSubUnitAllowedById(db, user, rel.inmateId));
        if (!perm.allowed || !subUnitOk) {
          const reason = perm.allowed ? 'Recluso fora da sub-unidade atribuída.' : perm.reason;
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_RELEASE_SIGN_ATTEMPT',
            `pnap/releases/${releaseId}/sign-guide`,
            reason
          );
          res.status(403).json({ error: 'FORBIDDEN', message: `Acesso Negado: ${reason}` });
          return;
        }

        const parsedExpectedVersion =
          expectedVersion !== undefined ? Number(expectedVersion) : undefined;
        const result = await signAndExecuteReleaseTransactional(
          db,
          { user, ipAddress: extractClientIp(req) },
          releaseId,
          {
            exitChecklist,
            delegatedByDirectorRef,
            chainNextProcess: Boolean(chainNextProcess),
            notes,
            expectedVersion: parsedExpectedVersion
          }
        );
        res.status(200).json({
          success: true,
          message: `Guia assinada (${result.record.releaseGuideNumber || result.record.workflowStage}): ${result.inmate.profile.fullName}.`,
          record: result.record,
          inmate: redactInmateClinicalData(result.inmate, user.assignments.role),
          movement: result.movement
        });
      } catch (err) {
        handleServerError(err, res, 'Erro ao assinar Guia de Soltura.');
      }
    }
  );

  // Homologar Comunicação de Evasão à PGR / PN / SIC (Diretor)
  app.post(
    '/api/pnap/releases/:releaseId/homologate-escape',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const releaseId = String(req.params.releaseId || '').trim();
      const { pgrPnNoticeRef, notes } = req.body || {};
      try {
        const db = deps.getDb();
        const relSnap = await db.collection('pnap_releases').doc(releaseId).get();
        if (!relSnap.exists) {
          res.status(404).json({ error: 'RELEASE_NOT_FOUND', message: 'Registo de evasão não encontrado.' });
          return;
        }
        const rel = relSnap.data() as ReleaseRecord;
        const perm = canHomologateEscapeCommunication(user, rel.provinceId, rel.establishmentId);
        const subUnitOk = perm.allowed && (await isInmateSubUnitAllowedById(db, user, rel.inmateId));
        if (!perm.allowed || !subUnitOk) {
          const reason = perm.allowed ? 'Recluso fora da sub-unidade atribuída.' : perm.reason;
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_ESCAPE_HOMOLOGATION_ATTEMPT',
            `pnap/releases/${releaseId}/homologate-escape`,
            reason
          );
          res.status(403).json({ error: 'FORBIDDEN', message: `Acesso Negado: ${reason}` });
          return;
        }

        const result = await homologateEscapeCommunicationTransactional(
          db,
          { user, ipAddress: extractClientIp(req) },
          releaseId,
          { pgrPnNoticeRef, notes }
        );
        res.status(200).json({
          success: true,
          message: `Comunicação de evasão homologada à PGR/PN para ${result.record.fullName}.`,
          record: result.record
        });
      } catch (err) {
        handleServerError(err, res, 'Erro ao homologar comunicação de evasão.');
      }
    }
  );

  // Atestar Óbito & Dados Clínicos (Exclusivo Saúde / Médico)
  app.post(
    '/api/pnap/releases/:releaseId/death-attestation',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const releaseId = String(req.params.releaseId || '').trim();
      try {
        const db = deps.getDb();
        const relSnap = await db.collection('pnap_releases').doc(releaseId).get();
        if (!relSnap.exists) {
          res.status(404).json({ error: 'RELEASE_NOT_FOUND', message: 'Registo de óbito não encontrado.' });
          return;
        }
        const rel = relSnap.data() as ReleaseRecord;
        const perm = canAttestDeathMedical(user, rel.provinceId, rel.establishmentId);
        const subUnitOk = perm.allowed && (await isInmateSubUnitAllowedById(db, user, rel.inmateId));
        if (!perm.allowed || !subUnitOk) {
          const reason = perm.allowed ? 'Recluso fora da sub-unidade atribuída.' : perm.reason;
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_DEATH_MEDICAL_ATTESTATION',
            `pnap/releases/${releaseId}/death-attestation`,
            reason
          );
          res.status(403).json({ error: 'FORBIDDEN', message: `Acesso Negado: ${reason}` });
          return;
        }

        const result = await attestDeathMedicalTransactional(
          db,
          { user, ipAddress: extractClientIp(req) },
          releaseId,
          req.body || {}
        );
        res.status(200).json({
          success: true,
          message: `Atestado médico de óbito registado para ${result.record.fullName}.`,
          record: result.record
        });
      } catch (err) {
        handleServerError(err, res, 'Erro ao atestar óbito.');
      }
    }
  );

  // Comunicar Óbito ao Tribunal / PGR / Registo Civil & Auto de Entrega (Controlo Penal / Direção)
  app.post(
    '/api/pnap/releases/:releaseId/death-communications',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const releaseId = String(req.params.releaseId || '').trim();
      try {
        const db = deps.getDb();
        const relSnap = await db.collection('pnap_releases').doc(releaseId).get();
        if (!relSnap.exists) {
          res.status(404).json({ error: 'RELEASE_NOT_FOUND', message: 'Registo de óbito não encontrado.' });
          return;
        }
        const rel = relSnap.data() as ReleaseRecord;
        const perm = canFinalizeDeathCommunications(user, rel.provinceId, rel.establishmentId);
        const subUnitOk = perm.allowed && (await isInmateSubUnitAllowedById(db, user, rel.inmateId));
        if (!perm.allowed || !subUnitOk) {
          const reason = perm.allowed ? 'Recluso fora da sub-unidade atribuída.' : perm.reason;
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_DEATH_COMMUNICATIONS_FINALIZATION',
            `pnap/releases/${releaseId}/death-communications`,
            reason
          );
          res.status(403).json({ error: 'FORBIDDEN', message: `Acesso Negado: ${reason}` });
          return;
        }

        const result = await finalizeDeathCommunicationsTransactional(
          db,
          { user, ipAddress: extractClientIp(req) },
          releaseId,
          req.body || {}
        );
        res.status(200).json({
          success: true,
          message: `Óbito encerrado com ofícios judiciais e auto de espólio para ${result.inmate.profile.fullName}.`,
          record: result.record,
          inmate: redactInmateClinicalData(result.inmate, user.assignments.role),
          movement: result.movement
        });
      } catch (err) {
        handleServerError(err, res, 'Erro ao finalizar comunicações de óbito.');
      }
    }
  );

  // --- TRANSIÇÃO PENAL TRANSACIONAL (DETIDO/PREVENTIVO -> CONDENADO) ---
  app.post(
    '/api/pnap/inmates/:inmateId/legal-transition',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const inmateId = String(req.params.inmateId || '').trim();
      const {
        processId,
        courtName,
        sentenceAcordaoNumber,
        sentenceDate,
        transitDate,
        totalSentenceYears,
        totalSentenceMonths,
        totalSentenceDays,
        crimeInadmissivelLc,
        crimeGraveTwoThirds,
        diasDetracao,
        diasPerdao,
        regime,
        judgeName,
        notes,
        expectedVersion
      } = req.body || {};

      try {
        const db = deps.getDb();
        const inmateSnap = await db.collection('pnap_inmates').doc(inmateId).get();
        if (!inmateSnap.exists) {
          res.status(404).json({
            error: 'INMATE_NOT_FOUND',
            message: 'Ficha Única do recluso não encontrada.'
          });
          return;
        }

        const targetInmate = inmateSnap.data() as Inmate;
        if (
          !canManagePenalControl(
            user,
            targetInmate.provinceId,
            targetInmate.establishmentId,
            extractInmateSubUnit(targetInmate)
          )
        ) {
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_LEGAL_TRANSITION_ATTEMPT',
            `pnap/provinces/${targetInmate.provinceId}/inmates/${inmateId}`,
            `Tentativa bloqueada de transição penal para ${targetInmate.profile.fullName} fora da jurisdição.`
          );
          res.status(403).json({
            error: 'FORBIDDEN',
            message: `Acesso Negado: Sem competência na província ${targetInmate.provinceId.toUpperCase()}.`
          });
          return;
        }

        const parsedExpectedVersion =
          expectedVersion !== undefined ? Number(expectedVersion) : undefined;

        const result = await legalTransitionTransactional(
          db,
          { user, ipAddress: extractClientIp(req) },
          inmateId,
          {
            processId,
            courtName,
            sentenceAcordaoNumber: String(sentenceAcordaoNumber || ''),
            sentenceDate,
            transitDate: String(transitDate || ''),
            totalSentenceYears: Number(totalSentenceYears) || 0,
            totalSentenceMonths: Number(totalSentenceMonths) || 0,
            ...(totalSentenceDays !== undefined ? { totalSentenceDays: Number(totalSentenceDays) || 0 } : {}),
            ...(crimeInadmissivelLc !== undefined ? { crimeInadmissivelLc: Boolean(crimeInadmissivelLc) } : {}),
            ...(crimeGraveTwoThirds !== undefined ? { crimeGraveTwoThirds: Boolean(crimeGraveTwoThirds) } : {}),
            ...(diasDetracao !== undefined ? { diasDetracao: Number(diasDetracao) || 0 } : {}),
            ...(diasPerdao !== undefined ? { diasPerdao: Number(diasPerdao) || 0 } : {}),
            regime,
            judgeName,
            notes,
            expectedVersion: parsedExpectedVersion
          }
        );

        res.status(200).json({
          success: true,
          message: `Ficha Única atualizada: ${result.inmate.profile.fullName} convertido para CONDENADO.`,
          record: result.transition,
          inmate: redactInmateClinicalData(result.inmate, user.assignments.role)
        });
      } catch (err) {
        handleServerError(err, res, 'Erro ao registar transição penal.');
      }
    }
  );

  // --- PROCESSOS JUDICIAIS MÚLTIPLOS (ORTOGONALIDADE CUSTÓDIA × JURÍDICO) ---
  app.get(
    '/api/pnap/inmates/:inmateId/processes',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const inmateId = String(req.params.inmateId || '').trim();
      if (!inmateId) {
        res.status(400).json({ error: 'INVALID_INMATE_ID', message: 'ID do recluso inválido.' });
        return;
      }

      if (user.assignments.role === 'HEALTH_SPECIALIST') {
        res.status(403).json({
          error: 'FORBIDDEN',
          message: 'Segregação de funções: perfil clínico não acede aos processos judiciais.'
        });
        return;
      }

      try {
        const db = deps.getDb();
        const inmateSnap = await db.collection('pnap_inmates').doc(inmateId).get();
        if (!inmateSnap.exists) {
          res.status(404).json({ error: 'INMATE_NOT_FOUND', message: 'FUR não encontrada.' });
          return;
        }
        const inmate = inmateSnap.data() as Inmate;
        const canInspect =
          user.assignments.role === 'AUDITOR_INSPECTOR'
            ? isInmateInUserScope(user, inmate)
            : canOperateEstablishment(
                user,
                inmate.provinceId,
                inmate.establishmentId,
                extractInmateSubUnit(inmate)
              );

        if (!canInspect) {
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_JUDICIAL_PROCESSES_READ',
            `pnap/inmates/${inmateId}/judicial_processes`,
            'Tentativa bloqueada de leitura de processos judiciais fora da jurisdição.'
          );
          res.status(403).json({ error: 'FORBIDDEN', message: 'Sem jurisdição territorial.' });
          return;
        }

        const snap = await db
          .collection('pnap_inmates')
          .doc(inmateId)
          .collection('judicial_processes')
          .get();
        const processes = snap.docs.map((d) => d.data() as JudicialProcess);
        res.status(200).json({ inmateId, processes });
      } catch (err) {
        handleServerError(err, res, 'Erro ao consultar processos judiciais da FUR.');
      }
    }
  );

  app.post(
    '/api/pnap/inmates/:inmateId/processes',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const inmateId = String(req.params.inmateId || '').trim();
      try {
        const db = deps.getDb();
        const inmateSnap = await db.collection('pnap_inmates').doc(inmateId).get();
        if (!inmateSnap.exists) {
          res.status(404).json({ error: 'INMATE_NOT_FOUND', message: 'FUR não encontrada.' });
          return;
        }
        const inmate = inmateSnap.data() as Inmate;
        if (
          !canManagePenalControl(
            user,
            inmate.provinceId,
            inmate.establishmentId,
            extractInmateSubUnit(inmate)
          )
        ) {
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_JUDICIAL_PROCESS_CREATE',
            `pnap/inmates/${inmateId}/judicial_processes`,
            'Tentativa não autorizada de vincular processo judicial.'
          );
          res.status(403).json({ error: 'FORBIDDEN', message: 'Sem competência de Controlo Penal.' });
          return;
        }

        const expectedVersion =
          req.body?.expectedVersion !== undefined ? Number(req.body.expectedVersion) : undefined;
        const result = await addJudicialProcessTransactional(
          db,
          { user, ipAddress: extractClientIp(req) },
          inmateId,
          { ...(req.body || {}), expectedVersion }
        );
        res.status(201).json({ success: true, ...redactResultPayload(result, user.assignments.role) });
      } catch (err) {
        handleServerError(err, res, 'Erro ao vincular processo judicial.');
      }
    }
  );

  app.post(
    '/api/pnap/inmates/:inmateId/processes/:processId/extinguish',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const inmateId = String(req.params.inmateId || '').trim();
      const processId = String(req.params.processId || '').trim();
      try {
        const db = deps.getDb();
        const inmateSnap = await db.collection('pnap_inmates').doc(inmateId).get();
        if (!inmateSnap.exists) {
          res.status(404).json({ error: 'INMATE_NOT_FOUND', message: 'FUR não encontrada.' });
          return;
        }
        const inmate = inmateSnap.data() as Inmate;
        if (
          !canManagePenalControl(
            user,
            inmate.provinceId,
            inmate.establishmentId,
            extractInmateSubUnit(inmate)
          )
        ) {
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_JUDICIAL_PROCESS_EXTINGUISH',
            `pnap/inmates/${inmateId}/judicial_processes/${processId}`,
            'Tentativa não autorizada de extinguir processo judicial.'
          );
          res.status(403).json({ error: 'FORBIDDEN', message: 'Sem competência de Controlo Penal.' });
          return;
        }

        const expectedVersion =
          req.body?.expectedVersion !== undefined ? Number(req.body.expectedVersion) : undefined;
        const result = await extinguishJudicialProcessTransactional(
          db,
          { user, ipAddress: extractClientIp(req) },
          inmateId,
          processId,
          {
            extintionReason: String(req.body?.extintionReason || ''),
            extintionDate: req.body?.extintionDate,
            expectedVersion
          }
        );
        res.status(200).json({ success: true, ...redactResultPayload(result, user.assignments.role) });
      } catch (err) {
        handleServerError(err, res, 'Erro ao extinguir processo judicial.');
      }
    }
  );

  app.post(
    '/api/pnap/inmates/:inmateId/processes/:processId/advance-phase',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const inmateId = String(req.params.inmateId || '').trim();
      const processId = String(req.params.processId || '').trim();
      try {
        const db = deps.getDb();
        const inmateSnap = await db.collection('pnap_inmates').doc(inmateId).get();
        if (!inmateSnap.exists) {
          res.status(404).json({ error: 'INMATE_NOT_FOUND', message: 'FUR não encontrada.' });
          return;
        }
        const inmate = inmateSnap.data() as Inmate;
        if (
          !canManagePenalControl(
            user,
            inmate.provinceId,
            inmate.establishmentId,
            extractInmateSubUnit(inmate)
          )
        ) {
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_PROCESS_PHASE_ADVANCE',
            `pnap/inmates/${inmateId}/judicial_processes/${processId}`,
            'Tentativa não autorizada de atualizar marco processual/excesso PP.'
          );
          res.status(403).json({ error: 'FORBIDDEN', message: 'Sem competência de Controlo Penal.' });
          return;
        }

        const expectedVersion =
          req.body?.expectedVersion !== undefined ? Number(req.body.expectedVersion) : undefined;
        const result = await advanceProcessPhaseTransactional(
          db,
          { user, ipAddress: extractClientIp(req) },
          inmateId,
          processId,
          { ...(req.body || {}), expectedVersion }
        );
        res.status(200).json({ success: true, ...redactResultPayload(result, user.assignments.role) });
      } catch (err) {
        handleServerError(err, res, 'Erro ao atualizar marco processual de prisão preventiva.');
      }
    }
  );

  app.post(
    '/api/pnap/inmates/:inmateId/processes/:processId/adjust-liquidation',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const inmateId = String(req.params.inmateId || '').trim();
      const processId = String(req.params.processId || '').trim();
      try {
        const db = deps.getDb();
        const inmateSnap = await db.collection('pnap_inmates').doc(inmateId).get();
        if (!inmateSnap.exists) {
          res.status(404).json({ error: 'INMATE_NOT_FOUND', message: 'FUR não encontrada.' });
          return;
        }
        const inmate = inmateSnap.data() as Inmate;
        if (
          !canManagePenalControl(
            user,
            inmate.provinceId,
            inmate.establishmentId,
            extractInmateSubUnit(inmate)
          )
        ) {
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_LIQUIDATION_ADJUSTMENT',
            `pnap/inmates/${inmateId}/judicial_processes/${processId}`,
            'Tentativa não autorizada de aplicar perdão/detração.'
          );
          res.status(403).json({ error: 'FORBIDDEN', message: 'Sem competência de Controlo Penal.' });
          return;
        }

        const expectedVersion =
          req.body?.expectedVersion !== undefined ? Number(req.body.expectedVersion) : undefined;
        const result = await applySentenceAdjustmentTransactional(
          db,
          { user, ipAddress: extractClientIp(req) },
          inmateId,
          processId,
          { ...(req.body || {}), expectedVersion }
        );
        res.status(200).json({ success: true, ...redactResultPayload(result, user.assignments.role) });
      } catch (err) {
        handleServerError(err, res, 'Erro ao ajustar liquidação da pena.');
      }
    }
  );

  app.post(
    '/api/pnap/inmates/:inmateId/processes/cumulo',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const inmateId = String(req.params.inmateId || '').trim();
      try {
        const db = deps.getDb();
        const inmateSnap = await db.collection('pnap_inmates').doc(inmateId).get();
        if (!inmateSnap.exists) {
          res.status(404).json({ error: 'INMATE_NOT_FOUND', message: 'FUR não encontrada.' });
          return;
        }
        const inmate = inmateSnap.data() as Inmate;
        if (
          !canManagePenalControl(
            user,
            inmate.provinceId,
            inmate.establishmentId,
            extractInmateSubUnit(inmate)
          )
        ) {
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_CUMULO_JURIDICO',
            `pnap/inmates/${inmateId}/judicial_processes`,
            'Tentativa não autorizada de registar cúmulo jurídico.'
          );
          res.status(403).json({ error: 'FORBIDDEN', message: 'Sem competência de Controlo Penal.' });
          return;
        }

        const expectedVersion =
          req.body?.expectedVersion !== undefined ? Number(req.body.expectedVersion) : undefined;
        const result = await registerCumuloJuridicoTransactional(
          db,
          { user, ipAddress: extractClientIp(req) },
          inmateId,
          { ...(req.body || {}), expectedVersion }
        );
        res.status(201).json({ success: true, ...redactResultPayload(result, user.assignments.role) });
      } catch (err) {
        handleServerError(err, res, 'Erro ao registar cúmulo jurídico.');
      }
    }
  );

  // --- ESPECIALIDADES > CONTROLO PENAL (WORKSPACE, DECISÕES & COMUNICAÇÕES JUDICIAIS) ---
  app.get('/api/pnap/penal-control/workspace', requirePnapAuth, async (req: AuthenticatedRequest, res) => {
    const user = req.pnapUser!;
    if (user.assignments.role === 'HEALTH_SPECIALIST') {
      await logBlockedAttempt(
        req,
        user,
        'BLOCKED_PENAL_CONTROL_WORKSPACE_READ',
        'pnap/penal-control/workspace',
        'Perfil clínico (HEALTH_SPECIALIST) estritamente bloqueado no Controlo Penal.'
      );
      res.status(403).json({
        error: 'FORBIDDEN',
        message: 'Módulo Controlo Penal inacessível para perfil clínico isolado.'
      });
      return;
    }

    const requestedProv =
      typeof req.query.provinceId === 'string' && isValidProvinceId(req.query.provinceId)
        ? (req.query.provinceId as ProvinceId)
        : undefined;
    if (
      requestedProv &&
      user.assignments.role !== 'CENTRAL_ADMIN' &&
      !(user.assignments.role === 'AUDITOR_INSPECTOR' && user.assignments.assignedProvinceId === 'all') &&
      requestedProv !== user.assignments.assignedProvinceId
    ) {
      await logBlockedAttempt(
        req,
        user,
        'BLOCKED_CROSS_PROVINCE_PENAL_CONTROL',
        `pnap/penal-control/workspace?provinceId=${requestedProv}`,
        `Tentativa bloqueada de consulta ao Controlo Penal da província ${requestedProv.toUpperCase()}.`
      );
      res.status(403).json({
        error: 'FORBIDDEN',
        message: `Acesso Negado: jurisdição restrita a ${user.assignments.assignedProvinceId.toUpperCase()}.`
      });
      return;
    }

    const lcPrepWindowDays = req.query.lcPrepWindowDays
      ? Number(req.query.lcPrepWindowDays)
      : undefined;

    try {
      const db = deps.getDb();
      const workspace = await getPenalControlWorkspaceDataQuery(
        db,
        { user, ipAddress: extractClientIp(req) },
        requestedProv,
        lcPrepWindowDays
      );
      res.status(200).json({ success: true, ...workspace });
    } catch (err) {
      handleServerError(err, res, 'Erro ao consultar painel operacional de Controlo Penal.');
    }
  });

  app.post(
    '/api/pnap/inmates/:inmateId/processes/:processId/decisions',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const inmateId = String(req.params.inmateId || '').trim();
      const processId = String(req.params.processId || '').trim();
      try {
        const db = deps.getDb();
        const inmateSnap = await db.collection('pnap_inmates').doc(inmateId).get();
        if (!inmateSnap.exists) {
          res.status(404).json({ error: 'INMATE_NOT_FOUND', message: 'FUR não encontrada.' });
          return;
        }
        const inmate = inmateSnap.data() as Inmate;
        if (
          !canManagePenalControl(
            user,
            inmate.provinceId,
            inmate.establishmentId,
            extractInmateSubUnit(inmate)
          )
        ) {
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_JUDICIAL_DECISION_WRITE',
            `pnap/inmates/${inmateId}/judicial_processes/${processId}`,
            'Tentativa não autorizada de registar decisão judicial / recurso / LC.'
          );
          res.status(403).json({ error: 'FORBIDDEN', message: 'Sem competência de Controlo Penal.' });
          return;
        }
        const expectedVersion =
          req.body?.expectedVersion !== undefined ? Number(req.body.expectedVersion) : undefined;
        const result = await recordJudicialDecisionTransactional(
          db,
          { user, ipAddress: extractClientIp(req) },
          inmateId,
          processId,
          { ...(req.body || {}), expectedVersion }
        );
        res.status(200).json({ success: true, ...redactResultPayload(result, user.assignments.role) });
      } catch (err) {
        handleServerError(err, res, 'Erro ao registar decisão judicial no processo.');
      }
    }
  );

  app.post(
    '/api/pnap/inmates/:inmateId/processes/:processId/communications',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const inmateId = String(req.params.inmateId || '').trim();
      const processId = String(req.params.processId || '').trim();
      try {
        const db = deps.getDb();
        const result = await registerJudicialCommunicationTransactional(
          db,
          { user, ipAddress: extractClientIp(req) },
          inmateId,
          processId,
          req.body || {}
        );
        res.status(201).json({ success: true, ...redactResultPayload(result, user.assignments.role) });
      } catch (err) {
        handleServerError(err, res, 'Erro ao emitir comunicação judicial.');
      }
    }
  );

  app.patch(
    '/api/pnap/penal-control/communications/:commId',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const commId = String(req.params.commId || '').trim();
      if (user.assignments.role === 'HEALTH_SPECIALIST') {
        await logBlockedAttempt(
          req,
          user,
          'BLOCKED_JUDICIAL_COMMUNICATION_UPDATE',
          `pnap/penal-control/communications/${commId}`,
          'Perfil clínico (HEALTH_SPECIALIST) estritamente bloqueado em comunicações judiciais.'
        );
        res.status(403).json({ error: 'FORBIDDEN', message: 'Acesso negado a comunicações judiciais.' });
        return;
      }
      try {
        const db = deps.getDb();
        const expectedVersion =
          req.body?.expectedVersion !== undefined ? Number(req.body.expectedVersion) : undefined;
        const result = await updateJudicialCommunicationStatusTransactional(
          db,
          { user, ipAddress: extractClientIp(req) },
          commId,
          { ...(req.body || {}), expectedVersion }
        );
        res.status(200).json({ success: true, ...redactResultPayload(result, user.assignments.role) });
      } catch (err) {
        handleServerError(err, res, 'Erro ao atualizar protocolo da comunicação judicial.');
      }
    }
  );

  // --- TRANSFERÊNCIA EM 6 AÇÕES OPERACIONAIS + REGRA CRÍTICA DE EFETIVO EM TRÂNSITO ---
  app.get('/api/pnap/transfers', requirePnapAuth, async (req: AuthenticatedRequest, res) => {
    const user = req.pnapUser!;
    try {
      const db = deps.getDb();
      const snap = await db.collection('pnap_transfers').get();
      let transfers = snap.docs.map((d) => d.data() as TransferRecord);
      if (
        user.assignments.role !== 'CENTRAL_ADMIN' &&
        !(user.assignments.role === 'AUDITOR_INSPECTOR' && user.assignments.assignedProvinceId === 'all')
      ) {
        const prov = user.assignments.assignedProvinceId;
        transfers = transfers.filter(
          (t) => t.originProvinceId === prov || t.destinationProvinceId === prov
        );
      }
      res.status(200).json({ transfers });
    } catch (err) {
      handleServerError(err, res, 'Erro ao listar guias de transferência.');
    }
  });

  // Ação 1: Iniciar Pedido / Preencher Plano (Operador Origem / Diretor Origem: Sim | Destino: Não)
  app.post('/api/pnap/transfers/request', requirePnapAuth, async (req: AuthenticatedRequest, res) => {
    const user = req.pnapUser!;
    const {
      inmateId,
      destinationProvinceId,
      destinationEstablishmentId,
      transferModality,
      legalReason,
      determiningAuthority,
      dispatchReferenceNumber,
      dispatchDocumentName,
      dispatchDocumentUrl,
      justification,
      bulletinAttached,
      bulletinSummary,
      escortPlan,
      securityEscort
    } = req.body || {};

    if (!inmateId || !isValidProvinceId(destinationProvinceId) || !destinationEstablishmentId) {
      res.status(400).json({
        error: 'INVALID_TRANSFER_REQUEST',
        message: 'Recluso, província e estabelecimento de destino são obrigatórios.'
      });
      return;
    }

    try {
      const db = deps.getDb();
      const inmateSnap = await db.collection('pnap_inmates').doc(String(inmateId).trim()).get();
      if (!inmateSnap.exists) {
        res.status(404).json({ error: 'INMATE_NOT_FOUND', message: 'FUR não encontrada.' });
        return;
      }
      const inmate = inmateSnap.data() as Inmate;
      const perm = canInitiateTransferRequest(user, inmate.provinceId, inmate.establishmentId);
      const subUnitOk = perm.allowed && isInmateInUserScope(user, inmate);
      if (!perm.allowed || !subUnitOk) {
        const reason = perm.allowed ? 'Recluso fora da sub-unidade atribuída.' : perm.reason;
        await logBlockedAttempt(
          req,
          user,
          'BLOCKED_PHYSICAL_TRANSFER_ATTEMPT',
          `pnap/transfers/${inmateId}`,
          reason
        );
        res.status(403).json({ error: 'FORBIDDEN', message: `Acesso Negado: ${reason}` });
        return;
      }

      const result = await createTransferRequestTransactional(
        db,
        { user, ipAddress: extractClientIp(req) },
        {
          inmateId: String(inmateId).trim(),
          destinationProvinceId,
          destinationEstablishmentId: String(destinationEstablishmentId).trim(),
          transferModality,
          legalReason,
          determiningAuthority,
          dispatchReferenceNumber,
          dispatchDocumentName,
          dispatchDocumentUrl,
          justification: String(justification || '').trim(),
          bulletinAttached,
          bulletinSummary,
          escortPlan,
          securityEscort
        }
      );

      res.status(201).json({
        success: true,
        record: result.transfer,
        ...redactResultPayload(result, user.assignments.role)
      });
    } catch (err) {
      handleServerError(err, res, 'Erro ao registar pedido de transferência.');
    }
  });

  // Ação 2: Aprovar / Homologar Transferência (Operador: Não | Diretor: Sim | Destino: Não)
  app.post(
    '/api/pnap/transfers/:transferId/approve',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const transferId = String(req.params.transferId || '').trim();
      try {
        const db = deps.getDb();
        const trfSnap = await db.collection('pnap_transfers').doc(transferId).get();
        if (!trfSnap.exists) {
          res.status(404).json({ error: 'TRANSFER_NOT_FOUND', message: 'Transferência não encontrada.' });
          return;
        }
        const transfer = trfSnap.data() as TransferRecord;
        const perm = canApproveTransfer(user, transfer);
        const subUnitOk = perm.allowed && (await isInmateSubUnitAllowedById(db, user, transfer.inmateId));
        if (!perm.allowed || !subUnitOk) {
          const reason = perm.allowed ? 'Recluso fora da sub-unidade atribuída.' : perm.reason;
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_TRANSFER_APPROVAL',
            `pnap/transfers/${transferId}/approve`,
            reason
          );
          res.status(403).json({ error: 'FORBIDDEN', message: `Acesso Negado: ${reason}` });
          return;
        }

        const decision = req.body?.decision === 'REJECT' ? 'REJECT' : 'APPROVE';
        const result = await approveTransferTransactional(
          db,
          { user, ipAddress: extractClientIp(req) },
          transferId,
          {
            decision,
            dispatchOrderNumber: req.body?.dispatchOrderNumber,
            rejectedReason: req.body?.rejectedReason
          }
        );
        res.status(200).json({ success: true, ...redactResultPayload(result, user.assignments.role) });
      } catch (err) {
        handleServerError(err, res, 'Erro ao homologar transferência.');
      }
    }
  );

  // Ação 3: Emitir Guia de Marcha após estado = Autorizada (Operador: Sim | Diretor: Sim | Destino: Não)
  app.post(
    '/api/pnap/transfers/:transferId/marching-order',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const transferId = String(req.params.transferId || '').trim();
      try {
        const db = deps.getDb();
        const trfSnap = await db.collection('pnap_transfers').doc(transferId).get();
        if (!trfSnap.exists) {
          res.status(404).json({ error: 'TRANSFER_NOT_FOUND', message: 'Transferência não encontrada.' });
          return;
        }
        const transfer = trfSnap.data() as TransferRecord;
        const perm = canIssueMarchingOrder(user, transfer);
        const subUnitOk = perm.allowed && (await isInmateSubUnitAllowedById(db, user, transfer.inmateId));
        if (!perm.allowed || !subUnitOk) {
          const reason = perm.allowed ? 'Recluso fora da sub-unidade atribuída.' : perm.reason;
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_GUIA_MARCHA_EMISSION',
            `pnap/transfers/${transferId}/marching-order`,
            reason
          );
          res.status(403).json({ error: 'FORBIDDEN', message: `Acesso Negado: ${reason}` });
          return;
        }

        const result = await issueMarchingOrderTransactional(
          db,
          { user, ipAddress: extractClientIp(req) },
          transferId,
          {
            guiaMarchaNumber: req.body?.guiaMarchaNumber,
            routeNotes: req.body?.routeNotes,
            originCheckout: req.body?.originCheckout
          }
        );
        res.status(200).json({ success: true, ...redactResultPayload(result, user.assignments.role) });
      } catch (err) {
        handleServerError(err, res, 'Erro ao emitir Guia de Marcha.');
      }
    }
  );

  // Ação 4: Registar Saída Física Portaria -> Em Trânsito sem baixar efetivo (Portaria/Operador: Sim | Diretor/Destino: Visualiza)
  app.post(
    '/api/pnap/transfers/:transferId/physical-exit',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const transferId = String(req.params.transferId || '').trim();
      try {
        const db = deps.getDb();
        const trfSnap = await db.collection('pnap_transfers').doc(transferId).get();
        if (!trfSnap.exists) {
          res.status(404).json({ error: 'TRANSFER_NOT_FOUND', message: 'Transferência não encontrada.' });
          return;
        }
        const transfer = trfSnap.data() as TransferRecord;
        const perm = canRegisterPhysicalTransferExit(user, transfer);
        const subUnitOk = perm.allowed && (await isInmateSubUnitAllowedById(db, user, transfer.inmateId));
        if (!perm.allowed || !subUnitOk) {
          const reason = perm.allowed ? 'Recluso fora da sub-unidade atribuída.' : perm.reason;
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_TRANSFER_PHYSICAL_EXIT',
            `pnap/transfers/${transferId}/physical-exit`,
            reason
          );
          res.status(403).json({ error: 'FORBIDDEN', message: `Acesso Negado: ${reason}` });
          return;
        }

        const expectedVersion =
          req.body?.expectedVersion !== undefined ? Number(req.body.expectedVersion) : undefined;
        const result = await physicalExitTransferTransactional(
          db,
          { user, ipAddress: extractClientIp(req) },
          transferId,
          {
            exitDate: req.body?.exitDate,
            gateNotes: req.body?.gateNotes,
            escortLeaderName: req.body?.escortLeaderName,
            expectedVersion
          }
        );
        res.status(200).json({ success: true, ...redactResultPayload(result, user.assignments.role) });
      } catch (err) {
        handleServerError(err, res, 'Erro ao registar saída física na Portaria.');
      }
    }
  );

  // Ação 6: Registar Ocorrência / Auto de Notícia de Percurso (Operador/Chefe Missão: Sim | Diretor: Sim | Destino: Sim)
  app.post(
    '/api/pnap/transfers/:transferId/incident',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const transferId = String(req.params.transferId || '').trim();
      try {
        const db = deps.getDb();
        const trfSnap = await db.collection('pnap_transfers').doc(transferId).get();
        if (!trfSnap.exists) {
          res.status(404).json({ error: 'TRANSFER_NOT_FOUND', message: 'Transferência não encontrada.' });
          return;
        }
        const transfer = trfSnap.data() as TransferRecord;
        const perm = canRegisterTransferIncident(user, transfer);
        if (!perm.allowed) {
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_TRANSFER_ROUTE_INCIDENT',
            `pnap/transfers/${transferId}/incident`,
            perm.reason
          );
          res.status(403).json({ error: 'FORBIDDEN', message: `Acesso Negado: ${perm.reason}` });
          return;
        }

        const result = await registerTransferIncidentTransactional(
          db,
          { user, ipAddress: extractClientIp(req) },
          transferId,
          {
            type: req.body?.type,
            severity: req.body?.severity,
            location: req.body?.location,
            description: String(req.body?.description || ''),
            actionsTaken: String(req.body?.actionsTaken || '')
          }
        );
        res.status(201).json({ success: true, ...redactResultPayload(result, user.assignments.role) });
      } catch (err) {
        handleServerError(err, res, 'Erro ao registar Auto de Notícia de percurso.');
      }
    }
  );

  app.post(
    '/api/pnap/inmates/:inmateId/transfer/dispatch',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const inmateId = String(req.params.inmateId || '').trim();
      try {
        const db = deps.getDb();
        const inmateSnap = await db.collection('pnap_inmates').doc(inmateId).get();
        if (!inmateSnap.exists) {
          res.status(404).json({ error: 'INMATE_NOT_FOUND', message: 'FUR não encontrada.' });
          return;
        }
        const inmate = inmateSnap.data() as Inmate;
        if (
          !canManagePenalControl(
            user,
            inmate.provinceId,
            inmate.establishmentId,
            extractInmateSubUnit(inmate)
          )
        ) {
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_TRANSFER_DISPATCH',
            `pnap/inmates/${inmateId}/transfer/dispatch`,
            'Tentativa bloqueada de despacho de transferência sem competência na unidade de origem.'
          );
          res.status(403).json({
            error: 'FORBIDDEN',
            message: 'Acesso Negado: Sem competência na unidade de origem para despachar transferência.'
          });
          return;
        }

        const expectedVersion =
          req.body?.expectedVersion !== undefined ? Number(req.body.expectedVersion) : undefined;
        const rawModality = req.body?.transferModality;
        const validTransferModality: TransferModality | undefined =
          rawModality === 'TEMPORARIA' || rawModality === 'PRECARIA' || rawModality === 'DEFINITIVA'
            ? rawModality
            : undefined;
        const result = await dispatchTransferTransactional(
          db,
          { user, ipAddress: extractClientIp(req) },
          inmateId,
          {
            destinationProvinceId: req.body?.destinationProvinceId,
            destinationEstablishmentId: String(req.body?.destinationEstablishmentId || ''),
            transferModality: validTransferModality,
            documentNumber: String(req.body?.documentNumber || ''),
            securityEscort: String(req.body?.securityEscort || 'Escolta PNAP'),
            justification: String(req.body?.justification || ''),
            exitDate: req.body?.exitDate,
            expectedVersion
          }
        );

        res.status(200).json({ success: true, ...redactResultPayload(result, user.assignments.role) });
      } catch (err) {
        handleServerError(err, res, 'Erro ao despachar transferência na origem.');
      }
    }
  );

  // Ação 5: Confirmar Receção Check-in (Operador Origem: Não | Diretor Origem: Visualiza | Destino: Sim)
  app.post(
    '/api/pnap/transfers/:transferId/receive',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const transferId = String(req.params.transferId || '').trim();
      try {
        const db = deps.getDb();
        const trfSnap = await db.collection('pnap_transfers').doc(transferId).get();
        if (!trfSnap.exists) {
          res.status(404).json({ error: 'TRANSFER_NOT_FOUND', message: 'Guia de transferência não encontrada.' });
          return;
        }
        const transfer = trfSnap.data() as TransferRecord;

        const perm = canConfirmTransferReception(user, transfer);
        if (!perm.allowed) {
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_TRANSFER_RECEIVE',
            `pnap/transfers/${transferId}/receive`,
            perm.reason
          );
          res.status(403).json({
            error: 'FORBIDDEN',
            message: `Acesso Negado: ${perm.reason}`
          });
          return;
        }

        const expectedVersion =
          req.body?.expectedVersion !== undefined ? Number(req.body.expectedVersion) : undefined;
        const result = await receiveTransferTransactional(
          db,
          { user, ipAddress: extractClientIp(req) },
          transferId,
          {
            targetPavilionId: req.body?.targetPavilionId,
            targetBlockId: req.body?.targetBlockId,
            targetCellId: req.body?.targetCellId,
            checkInVerification: req.body?.checkInVerification,
            notes: req.body?.notes,
            expectedVersion
          }
        );

        res.status(200).json({ success: true, ...redactResultPayload(result, user.assignments.role) });
      } catch (err) {
        handleServerError(err, res, 'Erro ao recepcionar recluso transferido no destino.');
      }
    }
  );

  // --- RECAPTURA DE EVADIDO EM QUALQUER DAS 21 PROVÍNCIAS ---
  app.post(
    '/api/pnap/inmates/:inmateId/recapture',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const inmateId = String(req.params.inmateId || '').trim();
      const targetProvinceId = req.body?.provinceId;
      const targetEstablishmentId = String(req.body?.establishmentId || '').trim();

      if (!isValidProvinceId(targetProvinceId) || !targetEstablishmentId) {
        res.status(400).json({
          error: 'INVALID_RECAPTURE_DATA',
          message: 'Província e estabelecimento de recolha são obrigatórios para recaptura.'
        });
        return;
      }

      if (!canManagePenalControl(user, targetProvinceId, targetEstablishmentId)) {
        await logBlockedAttempt(
          req,
          user,
          'BLOCKED_INMATE_RECAPTURE',
          `pnap/inmates/${inmateId}/recapture`,
          `Tentativa bloqueada de recaptura na unidade ${targetEstablishmentId} fora da jurisdição.`
        );
        res.status(403).json({
          error: 'FORBIDDEN',
          message: `Acesso Negado: Sem competência de Controlo Penal para recaptura em ${targetProvinceId.toUpperCase()}.`
        });
        return;
      }

      try {
        const expectedVersion =
          req.body?.expectedVersion !== undefined ? Number(req.body.expectedVersion) : undefined;
        const result = await recaptureInmateTransactional(
          deps.getDb(),
          { user, ipAddress: extractClientIp(req) },
          inmateId,
          {
            provinceId: targetProvinceId,
            establishmentId: targetEstablishmentId,
            pavilionId: req.body?.pavilionId,
            blockId: req.body?.blockId,
            cellId: req.body?.cellId,
            documentNumber: String(req.body?.documentNumber || ''),
            authorityOrEscort: String(req.body?.authorityOrEscort || 'Escolta PNAP'),
            identityValidated: req.body?.identityValidated !== false,
            notes: req.body?.notes,
            recaptureData: req.body?.recaptureData,
            newProcess: req.body?.newProcess,
            expectedVersion
          }
        );
        res.status(200).json({ success: true, ...redactResultPayload(result, user.assignments.role) });
      } catch (err) {
        handleServerError(err, res, 'Erro ao registar recaptura.');
      }
    }
  );

  // --- PASSE EXTRAPENAL: MARCAR NÃO REGRESSO (DIFERENCIADO DE EVASÃO) ---
  app.post(
    '/api/pnap/inmates/:inmateId/extrapenal-pass/overdue',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const inmateId = String(req.params.inmateId || '').trim();
      try {
        const db = deps.getDb();
        const inmateSnap = await db.collection('pnap_inmates').doc(inmateId).get();
        if (!inmateSnap.exists) {
          res.status(404).json({ error: 'INMATE_NOT_FOUND', message: 'FUR não encontrada.' });
          return;
        }
        const inmate = inmateSnap.data() as Inmate;
        const perm = canManageLicenseOverdueOrRevoke(
          user,
          inmate.provinceId,
          inmate.establishmentId
        );
        const subUnitOk = perm.allowed && isInmateInUserScope(user, inmate);
        if (!perm.allowed || !subUnitOk) {
          const reason = perm.allowed ? 'Recluso fora da sub-unidade atribuída.' : perm.reason;
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_PASS_OVERDUE_FLAG',
            `pnap/inmates/${inmateId}/extrapenal-pass/overdue`,
            `Tentativa bloqueada de marcar não regresso de passe extrapenal: ${reason}`
          );
          res.status(403).json({
            error: 'FORBIDDEN',
            message: reason
          });
          return;
        }

        const expectedVersion =
          req.body?.expectedVersion !== undefined ? Number(req.body.expectedVersion) : undefined;
        const result = await flagExtrapenalPassOverdueTransactional(
          db,
          { user, ipAddress: extractClientIp(req) },
          inmateId,
          {
            notes: req.body?.notes,
            expectedVersion
          }
        );
        res.status(200).json({ success: true, ...redactResultPayload(result, user.assignments.role) });
      } catch (err) {
        handleServerError(err, res, 'Erro ao registar não regresso de passe extrapenal.');
      }
    }
  );

  // --- LICENÇA DE SAÍDA: DESPACHO DO DIRETOR DO EP EM PEDIDO PENDENTE ---
  app.post(
    '/api/pnap/inmates/:inmateId/extrapenal-pass/approve-pending',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const inmateId = String(req.params.inmateId || '').trim();
      const decision = req.body?.decision;
      if (decision !== 'APPROVE' && decision !== 'REJECT') {
        res.status(400).json({
          error: 'INVALID_DECISION',
          message: 'Informe uma decisão válida: APPROVE ou REJECT.'
        });
        return;
      }

      try {
        const db = deps.getDb();
        const inmateSnap = await db.collection('pnap_inmates').doc(inmateId).get();
        if (!inmateSnap.exists) {
          res.status(404).json({ error: 'INMATE_NOT_FOUND', message: 'FUR não encontrada.' });
          return;
        }
        const inmate = inmateSnap.data() as Inmate;
        const perm = canApproveExitLicenseAsDirector(
          user,
          inmate.provinceId,
          inmate.establishmentId
        );
        const subUnitOk = perm.allowed && isInmateInUserScope(user, inmate);
        if (!perm.allowed || !subUnitOk) {
          const reason = perm.allowed ? 'Recluso fora da sub-unidade atribuída.' : perm.reason;
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_EXIT_LICENSE_DIRECTOR_DECISION',
            `pnap/inmates/${inmateId}/extrapenal-pass/approve-pending`,
            `Tentativa bloqueada de despacho de licença de saída: ${reason}`
          );
          res.status(403).json({
            error: 'FORBIDDEN',
            message: reason
          });
          return;
        }

        const expectedVersion =
          req.body?.expectedVersion !== undefined ? Number(req.body.expectedVersion) : undefined;
        const result = await approvePendingExitLicenseTransactional(
          db,
          { user, ipAddress: extractClientIp(req) },
          inmateId,
          {
            decision,
            rejectionReason: req.body?.rejectionReason,
            expectedVersion
          }
        );
        res.status(200).json({
          success: true,
          message:
            decision === 'APPROVE'
              ? `Licença de saída despachada pelo Diretor para ${result.inmate.profile.fullName}.`
              : `Pedido de licença rejeitado para ${result.inmate.profile.fullName}.`,
          ...redactResultPayload(result, user.assignments.role)
        });
      } catch (err) {
        handleServerError(err, res, 'Erro ao despachar pedido de licença de saída.');
      }
    }
  );

  // --- LICENÇA DE SAÍDA (ART. 76.º): REVOGAÇÃO E CONVERSÃO EM EVASÃO ---
  app.post(
    '/api/pnap/inmates/:inmateId/extrapenal-pass/revoke-to-escape',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const inmateId = String(req.params.inmateId || '').trim();
      const reason = String(req.body?.reason || '').trim();
      if (!reason) {
        res.status(400).json({
          error: 'MISSING_REVOCATION_REASON',
          message: 'Indique o motivo/fundamentação para revogação e conversão em Evasão (Art. 76.º).'
        });
        return;
      }

      try {
        const db = deps.getDb();
        const inmateSnap = await db.collection('pnap_inmates').doc(inmateId).get();
        if (!inmateSnap.exists) {
          res.status(404).json({ error: 'INMATE_NOT_FOUND', message: 'FUR não encontrada.' });
          return;
        }
        const inmate = inmateSnap.data() as Inmate;
        const perm = canManageLicenseOverdueOrRevoke(
          user,
          inmate.provinceId,
          inmate.establishmentId
        );
        const subUnitOk = perm.allowed && isInmateInUserScope(user, inmate);
        if (!perm.allowed || !subUnitOk) {
          const denyReason = perm.allowed ? 'Recluso fora da sub-unidade atribuída.' : perm.reason;
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_EXIT_LICENSE_REVOCATION',
            `pnap/inmates/${inmateId}/extrapenal-pass/revoke-to-escape`,
            `Tentativa bloqueada de revogar licença para evasão: ${denyReason}`
          );
          res.status(403).json({
            error: 'FORBIDDEN',
            message: denyReason
          });
          return;
        }

        const expectedVersion =
          req.body?.expectedVersion !== undefined ? Number(req.body.expectedVersion) : undefined;
        const revocationBanDays =
          req.body?.revocationBanDays !== undefined ? Number(req.body.revocationBanDays) : undefined;
        const result = await revokeExitLicenseToEscapeTransactional(
          db,
          { user, ipAddress: extractClientIp(req) },
          inmateId,
          {
            reason,
            revocationBanDays,
            expectedVersion
          }
        );
        res.status(200).json({
          success: true,
          message: `Licença revogada e convertida em EVASÃO (Art. 76.º) · Mandado ${result.record.escapeData?.captureWarrantBulletinNumber || result.record.alvaraNumber}.`,
          ...redactResultPayload(result, user.assignments.role)
        });
      } catch (err) {
        handleServerError(err, res, 'Erro ao converter licença em evasão.');
      }
    }
  );

  // --- CRON / VARREDURA AUTOMÁTICA: EXPIRAR LICENÇAS DE SAÍDA EM ATRASO (EM_LICENCA_SAIDA -> ATRASO_LICENCA) ---
  app.post(
    '/api/pnap/cron/expire-exit-licenses',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const rawProvinceId = req.body?.provinceId;
      const rawEstablishmentId = String(req.body?.establishmentId || '').trim() || undefined;

      if (rawProvinceId !== undefined && rawProvinceId !== '' && !isValidProvinceId(rawProvinceId)) {
        res.status(400).json({
          error: 'INVALID_SWEEP_SCOPE',
          message: 'Província inválida para varredura de licenças em atraso.'
        });
        return;
      }

      const isCentral = user.assignments.role === 'CENTRAL_ADMIN';
      const scopedProvinceId: ProvinceId | undefined = isCentral
        ? isValidProvinceId(rawProvinceId)
          ? rawProvinceId
          : undefined
        : isValidProvinceId(rawProvinceId)
        ? rawProvinceId
        : isValidProvinceId(user.assignments.assignedProvinceId)
        ? user.assignments.assignedProvinceId
        : undefined;
      const scopedEstablishmentId: string | undefined = isCentral
        ? rawEstablishmentId
        : rawEstablishmentId || user.assignments.assignedEstablishmentId;

      if (!isCentral) {
        const perm = canManageLicenseOverdueOrRevoke(
          user,
          scopedProvinceId,
          scopedEstablishmentId
        );
        if (!perm.allowed) {
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_EXPIRE_EXIT_LICENSES_SWEEP',
            'pnap/cron/expire-exit-licenses',
            `Tentativa bloqueada de varredura de licenças em atraso: ${perm.reason}`
          );
          res.status(403).json({
            error: 'FORBIDDEN',
            message: `Acesso Negado: ${perm.reason}`
          });
          return;
        }
      }

      try {
        const db = deps.getDb();
        const result = await sweepExpiredExitLicensesTransactional(
          db,
          { user, ipAddress: extractClientIp(req) },
          {
            ...(scopedProvinceId ? { provinceId: scopedProvinceId } : {}),
            ...(scopedEstablishmentId ? { establishmentId: scopedEstablishmentId } : {})
          }
        );
        res.status(200).json({
          success: true,
          message:
            result.transitionedCount > 0
              ? `Varredura concluída: ${result.transitionedCount} licença(s) vencida(s) transicionada(s) para ATRASO_LICENCA (vaga e efetivo preservados).`
              : `Varredura concluída (${result.checkedCount} licença(s) verificada(s)): nenhum novo atraso detetado.`,
          ...result
        });
      } catch (err) {
        handleServerError(err, res, 'Erro ao executar varredura automática de licenças em atraso.');
      }
    }
  );

  // --- PASSE EXTRAPENAL: REGRESSO NO PRAZO / APRESENTAÇÃO VOLUNTÁRIA / CAPTURA (21 PROVÍNCIAS) ---
  app.post(
    '/api/pnap/inmates/:inmateId/extrapenal-pass/return',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const inmateId = String(req.params.inmateId || '').trim();
      const targetProvinceId = req.body?.provinceId;
      const targetEstablishmentId = String(req.body?.establishmentId || '').trim();
      const outcome = req.body?.outcome;

      if (
        !['NO_PRAZO', 'ATRASO_JUSTIFICADO', 'APRESENTACAO_VOLUNTARIA', 'CAPTURA'].includes(
          outcome
        ) ||
        !isValidProvinceId(targetProvinceId) ||
        !targetEstablishmentId
      ) {
        res.status(400).json({
          error: 'INVALID_PASS_RETURN_DATA',
          message:
            'Modalidade de retorno (NO_PRAZO / ATRASO_JUSTIFICADO / APRESENTACAO_VOLUNTARIA / CAPTURA), província e estabelecimento são obrigatórios.'
        });
        return;
      }

      if (!canManagePenalControl(user, targetProvinceId, targetEstablishmentId)) {
        await logBlockedAttempt(
          req,
          user,
          'BLOCKED_PASS_RETURN',
          `pnap/inmates/${inmateId}/extrapenal-pass/return`,
          `Tentativa bloqueada de registo de regresso/captura de passe em ${targetEstablishmentId} fora da jurisdição.`
        );
        res.status(403).json({
          error: 'FORBIDDEN',
          message: `Acesso Negado: Sem competência de Controlo Penal em ${targetProvinceId.toUpperCase()}.`
        });
        return;
      }

      try {
        const expectedVersion =
          req.body?.expectedVersion !== undefined ? Number(req.body.expectedVersion) : undefined;
        const result = await returnFromExtrapenalPassTransactional(
          deps.getDb(),
          { user, ipAddress: extractClientIp(req) },
          inmateId,
          {
            outcome,
            provinceId: targetProvinceId,
            establishmentId: targetEstablishmentId,
            pavilionId: req.body?.pavilionId,
            blockId: req.body?.blockId,
            cellId: req.body?.cellId,
            documentNumber: String(req.body?.documentNumber || ''),
            authorityOrEscort: String(req.body?.authorityOrEscort || user.profile.fullName),
            identityValidated: req.body?.identityValidated !== false,
            justificationReason: req.body?.justificationReason,
            justificationProofRef: req.body?.justificationProofRef,
            directorApproved: Boolean(req.body?.directorApproved),
            notes: req.body?.notes,
            newProcess: req.body?.newProcess,
            expectedVersion
          }
        );
        res.status(200).json({ success: true, ...redactResultPayload(result, user.assignments.role) });
      } catch (err) {
        handleServerError(err, res, 'Erro ao registar regresso/captura de passe extrapenal.');
      }
    }
  );

  // --- MOVIMENTAÇÕES TEMPORÁRIAS COM RESERVA DE CELA (DILIGÊNCIA / HOSPITAL) ---
  app.get(
    '/api/pnap/inmates/:inmateId/movements',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const inmateId = String(req.params.inmateId || '').trim();
      try {
        const db = deps.getDb();
        const inmateSnap = await db.collection('pnap_inmates').doc(inmateId).get();
        if (!inmateSnap.exists) {
          res.status(404).json({ error: 'INMATE_NOT_FOUND', message: 'FUR não encontrada.' });
          return;
        }
        const inmate = inmateSnap.data() as Inmate;
        const canRead =
          user.assignments.role === 'AUDITOR_INSPECTOR'
            ? isInmateInUserScope(user, inmate)
            : canOperateEstablishment(
                user,
                inmate.provinceId,
                inmate.establishmentId,
                extractInmateSubUnit(inmate)
              );

        if (!canRead) {
          res.status(403).json({ error: 'FORBIDDEN', message: 'Sem jurisdição territorial.' });
          return;
        }

        const snap = await db
          .collection('pnap_movements')
          .where('inmateId', '==', inmateId)
          .get();
        const movements = snap.docs
          .map((d) => d.data() as MovementRecord)
          .sort((a, b) => b.timestamp.localeCompare(a.timestamp));
        res.status(200).json({ inmateId, movements });
      } catch (err) {
        handleServerError(err, res, 'Erro ao consultar histórico de movimentações.');
      }
    }
  );

  app.post(
    '/api/pnap/inmates/:inmateId/movements',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const inmateId = String(req.params.inmateId || '').trim();
      try {
        const db = deps.getDb();
        const inmateSnap = await db.collection('pnap_inmates').doc(inmateId).get();
        if (!inmateSnap.exists) {
          res.status(404).json({ error: 'INMATE_NOT_FOUND', message: 'FUR não encontrada.' });
          return;
        }
        const inmate = inmateSnap.data() as Inmate;
        if (
          !canRegisterPhysicalMovement(
            user,
            inmate.provinceId,
            inmate.establishmentId,
            extractInmateSubUnit(inmate)
          )
        ) {
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_MOVEMENT_REGISTRATION',
            `pnap/inmates/${inmateId}/movements`,
            'Tentativa não autorizada de registo de movimentação física.'
          );
          res.status(403).json({
            error: 'FORBIDDEN',
            message: 'Acesso Negado: Sem competência de Portaria/Escolta ou Controlo Penal.'
          });
          return;
        }

        const expectedVersion =
          req.body?.expectedVersion !== undefined ? Number(req.body.expectedVersion) : undefined;
        const result = await registerTemporaryMovementTransactional(
          db,
          { user, ipAddress: extractClientIp(req) },
          inmateId,
          {
            type: req.body?.type,
            documentNumber: String(req.body?.documentNumber || ''),
            authorityOrEscort: String(req.body?.authorityOrEscort || ''),
            destinationLabel: req.body?.destinationLabel,
            notes: req.body?.notes,
            expectedVersion
          }
        );

        res.status(200).json({ success: true, ...redactResultPayload(result, user.assignments.role) });
      } catch (err) {
        handleServerError(err, res, 'Erro ao registar movimentação temporária.');
      }
    }
  );

  // --- BASE ÚNICA DE MOVIMENTAÇÕES (CONSULTA CONSOLIDADA & MOVIMENTAÇÃO INTERNA DE CELA) ---
  app.get('/api/pnap/movements', requirePnapAuth, async (req: AuthenticatedRequest, res) => {
    const user = req.pnapUser!;
    try {
      const db = deps.getDb();
      const filterInmateId = typeof req.query.inmateId === 'string' ? req.query.inmateId.trim() : '';
      const filterProvinceId =
        typeof req.query.provinceId === 'string' && isValidProvinceId(req.query.provinceId)
          ? (req.query.provinceId as ProvinceId)
          : undefined;
      const filterCategory =
        typeof req.query.category === 'string' ? req.query.category.trim() : '';
      const limit = Math.min(250, Math.max(10, Number(req.query.limit) || 100));

      const isGlobalScope =
        user.assignments.role === 'CENTRAL_ADMIN' ||
        (user.assignments.role === 'AUDITOR_INSPECTOR' && user.assignments.assignedProvinceId === 'all');

      let snap;
      if (filterInmateId) {
        snap = await db.collection('pnap_movements').where('inmateId', '==', filterInmateId).get();
      } else if (isGlobalScope && !filterProvinceId) {
        snap = await db.collection('pnap_movements').get();
      } else {
        const targetProv = isGlobalScope ? filterProvinceId! : user.assignments.assignedProvinceId;
        snap = await db.collection('pnap_movements').where('provinceId', '==', targetProv).get();
      }

      const assignedEst = user.assignments.assignedEstablishmentId;
      const isUnitScoped =
        !isGlobalScope &&
        user.assignments.role !== 'PROVINCIAL_COMMAND' &&
        user.assignments.role !== 'AUDITOR_INSPECTOR' &&
        Boolean(assignedEst);

      const movements = snap.docs
        .map((d) => d.data() as MovementRecord)
        .filter((m) => {
          if (
            isUnitScoped &&
            m.establishmentId !== assignedEst &&
            m.targetEstablishmentId !== assignedEst &&
            m.originEstablishmentId !== assignedEst
          ) {
            return false;
          }
          if (filterCategory && m.operationCategory !== filterCategory) return false;
          return true;
        })
        .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
        .slice(0, limit);

      res.status(200).json({ movements });
    } catch (err) {
      handleServerError(err, res, 'Erro ao consultar base única de movimentações.');
    }
  });

  app.post(
    '/api/pnap/inmates/:inmateId/relocate-cell',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const inmateId = String(req.params.inmateId || '').trim();
      try {
        const db = deps.getDb();
        const inmateSnap = await db.collection('pnap_inmates').doc(inmateId).get();
        if (!inmateSnap.exists) {
          res.status(404).json({ error: 'INMATE_NOT_FOUND', message: 'FUR não encontrada.' });
          return;
        }
        const inmate = inmateSnap.data() as Inmate;
        if (
          !canRegisterPhysicalMovement(user, inmate.provinceId, inmate.establishmentId, {
            pavilionId: inmate.pavilionId,
            blockId: inmate.blockId,
            cellId: inmate.cellId
          }) &&
          !canManageRehabilitation(user, inmate.provinceId, inmate.establishmentId, {
            pavilionId: inmate.pavilionId,
            blockId: inmate.blockId,
            cellId: inmate.cellId
          })
        ) {
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_INTERNAL_CELL_MOVE',
            `pnap/inmates/${inmateId}/relocate-cell`,
            'Tentativa não autorizada de movimentação interna de cela.'
          );
          res.status(403).json({
            error: 'FORBIDDEN',
            message: 'Acesso Negado: Sem competência para movimentação interna nesta unidade.'
          });
          return;
        }

        const expectedVersion =
          req.body?.expectedVersion !== undefined ? Number(req.body.expectedVersion) : undefined;
        const result = await relocateInmateCellTransactional(
          db,
          { user, ipAddress: extractClientIp(req) },
          inmateId,
          {
            targetPavilionId: req.body?.targetPavilionId,
            targetBlockId: req.body?.targetBlockId,
            targetCellId: req.body?.targetCellId,
            allocationType: req.body?.allocationType,
            provisionalLocationLabel: req.body?.provisionalLocationLabel,
            provisionalReason: req.body?.provisionalReason,
            documentNumber: String(req.body?.documentNumber || ''),
            authorityOrEscort: String(req.body?.authorityOrEscort || user.profile.fullName),
            reason: req.body?.reason,
            notes: req.body?.notes,
            expectedVersion
          }
        );

        res.status(200).json({
          success: true,
          inmate: redactInmateClinicalData(result.inmate, user.assignments.role),
          movement: result.movement,
          ...(result.capacityWarning ? { capacityWarning: result.capacityWarning } : {})
        });
      } catch (err) {
        handleServerError(err, res, 'Erro ao registar movimentação interna de cela.');
      }
    }
  );

  app.post(
    '/api/pnap/inmates/:inmateId/internal-movement',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const inmateId = String(req.params.inmateId || '').trim();
      try {
        const db = deps.getDb();
        const inmateSnap = await db.collection('pnap_inmates').doc(inmateId).get();
        if (!inmateSnap.exists) {
          res.status(404).json({ error: 'INMATE_NOT_FOUND', message: 'FUR não encontrada.' });
          return;
        }
        const inmate = inmateSnap.data() as Inmate;
        const subUnit = extractInmateSubUnit(inmate);
        const authorizedBase =
          canRegisterPhysicalMovement(user, inmate.provinceId, inmate.establishmentId, subUnit) ||
          canManageRehabilitation(user, inmate.provinceId, inmate.establishmentId, subUnit) ||
          canManagePenalControl(user, inmate.provinceId, inmate.establishmentId, subUnit);

        if (!authorizedBase) {
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_INTERNAL_MOVEMENT',
            `pnap/inmates/${inmateId}/internal-movement`,
            'Tentativa não autorizada de movimentação interna / alteração de regime.'
          );
          res.status(403).json({
            error: 'FORBIDDEN',
            message: 'Acesso Negado: Sem competência operacional nesta unidade.'
          });
          return;
        }

        const isDirectorOrCommand =
          user.assignments.role === 'ESTABLISHMENT_DIRECTOR' ||
          user.assignments.role === 'PROVINCIAL_COMMAND' ||
          user.assignments.role === 'CENTRAL_ADMIN';

        if (req.body?.directorYoungAdultOverride && !isDirectorOrCommand) {
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_DIRECTOR_AGE_OVERRIDE',
            `pnap/inmates/${inmateId}/internal-movement`,
            `Perfil ${user.assignments.role} tentou aplicar exceção etária reservada ao Diretor.`
          );
          res.status(403).json({
            error: 'FORBIDDEN',
            message: 'Apenas o Diretor do Estabelecimento ou Comando pode autorizar exceção etária (16–21 anos).'
          });
          return;
        }

        const validTypes = [
          'ALOCACAO_INICIAL_TRIAGEM',
          'AFETACAO_DEFINITIVA',
          'MUDANCA_CELA_PAVILHAO',
          'ALTERACAO_REGIME',
          'ISOLAMENTO_CAUTELAR_DISCIPLINAR'
        ];
        const movInternaTipo = String(req.body?.movInternaTipo || 'MUDANCA_CELA_PAVILHAO').trim();
        if (!validTypes.includes(movInternaTipo)) {
          res.status(400).json({
            error: 'INVALID_INTERNAL_MOVEMENT_TYPE',
            message: 'Tipo de movimentação interna inválido.'
          });
          return;
        }

        const expectedVersion =
          req.body?.expectedVersion !== undefined ? Number(req.body.expectedVersion) : undefined;

        const result = await executeInternalMovementTransactional(
          db,
          { user, ipAddress: extractClientIp(req) },
          inmateId,
          {
            movInternaTipo: movInternaTipo as
              | 'ALOCACAO_INICIAL_TRIAGEM'
              | 'AFETACAO_DEFINITIVA'
              | 'MUDANCA_CELA_PAVILHAO'
              | 'ALTERACAO_REGIME'
              | 'ISOLAMENTO_CAUTELAR_DISCIPLINAR',
            targetPavilionId: req.body?.targetPavilionId,
            targetBlockId: req.body?.targetBlockId,
            targetCellId: req.body?.targetCellId,
            targetRegime: req.body?.targetRegime,
            rehabOpinion: req.body?.rehabOpinion,
            dispatchRef: req.body?.dispatchRef,
            directorYoungAdultOverride: Boolean(req.body?.directorYoungAdultOverride),
            directorOverrideReason: req.body?.directorOverrideReason,
            isolationAction: req.body?.isolationAction,
            isolationCaseRef: req.body?.isolationCaseRef,
            isolationMaxDays:
              req.body?.isolationMaxDays !== undefined
                ? Number(req.body.isolationMaxDays)
                : undefined,
            isolationEndReason: req.body?.isolationEndReason,
            allocationType: req.body?.allocationType,
            provisionalLocationLabel: req.body?.provisionalLocationLabel,
            provisionalReason: req.body?.provisionalReason,
            documentNumber: String(req.body?.documentNumber || req.body?.dispatchRef || ''),
            authorityOrEscort: String(req.body?.authorityOrEscort || user.profile.fullName),
            reason: req.body?.reason,
            notes: req.body?.notes,
            expectedVersion
          }
        );

        res.status(200).json({
          success: true,
          inmate: redactInmateClinicalData(result.inmate, user.assignments.role),
          movement: result.movement,
          ...(result.capacityWarning ? { capacityWarning: result.capacityWarning } : {})
        });
      } catch (err) {
        handleServerError(err, res, 'Erro ao executar movimentação interna / alteração de regime.');
      }
    }
  );

  // --- MÓDULO CONDUÇÕES EXTERNAS & ESCOLTAS (LEI N.º 8/08 & DEC. EXEC. 272/16) ---
  app.get('/api/pnap/conducoes-externas', requirePnapAuth, async (req: AuthenticatedRequest, res) => {
    const user = req.pnapUser!;
    try {
      const db = deps.getDb();
      const filterProvinceId =
        typeof req.query.provinceId === 'string' && isValidProvinceId(req.query.provinceId)
          ? (req.query.provinceId as ProvinceId)
          : undefined;
      const filterEstablishmentId =
        typeof req.query.establishmentId === 'string' ? req.query.establishmentId.trim() : '';
      const filterDate = typeof req.query.date === 'string' ? req.query.date.trim() : '';
      const filterStatus = typeof req.query.status === 'string' ? req.query.status.trim() : '';

      const isGlobalScope =
        user.assignments.role === 'CENTRAL_ADMIN' ||
        (user.assignments.role === 'AUDITOR_INSPECTOR' &&
          user.assignments.assignedProvinceId === 'all');

      let snap;
      if (isGlobalScope && !filterProvinceId) {
        snap = await db.collection('pnap_conducoes_externas').get();
      } else {
        const targetProv = isGlobalScope ? filterProvinceId! : user.assignments.assignedProvinceId;
        snap = await db
          .collection('pnap_conducoes_externas')
          .where('provinceId', '==', targetProv)
          .get();
      }

      const assignedEst = user.assignments.assignedEstablishmentId;
      const isUnitScoped =
        !isGlobalScope &&
        user.assignments.role !== 'PROVINCIAL_COMMAND' &&
        user.assignments.role !== 'AUDITOR_INSPECTOR' &&
        Boolean(assignedEst);

      const conductions = snap.docs
        .map((d) => d.data() as ExternalConductionRecord)
        .filter((c) => {
          if (isUnitScoped && c.establishmentId !== assignedEst) return false;
          if (filterEstablishmentId && c.establishmentId !== filterEstablishmentId) return false;
          if (filterStatus && c.status !== filterStatus) return false;
          if (filterDate) {
            const matchesDay =
              c.dataHoraSaidaPrevista.startsWith(filterDate) ||
              c.status === 'EM_CONDUCAO' ||
              c.status === 'INTERNADO_HOSPITAL';
            if (!matchesDay) return false;
          }
          return true;
        })
        .sort((a, b) => a.dataHoraSaidaPrevista.localeCompare(b.dataHoraSaidaPrevista));

      res.status(200).json({ conductions });
    } catch (err) {
      handleServerError(err, res, 'Erro ao consultar conduções externas.');
    }
  });

  app.post('/api/pnap/conducoes-externas', requirePnapAuth, async (req: AuthenticatedRequest, res) => {
    const user = req.pnapUser!;
    try {
      const db = deps.getDb();
      const result = await createExternalConductionTransactional(
        db,
        { user, ipAddress: extractClientIp(req) },
        {
          furIds: Array.isArray(req.body?.furIds)
            ? req.body.furIds
            : req.body?.furId
            ? [String(req.body.furId)]
            : [],
          tipo: req.body?.tipo as ExternalConductionType,
          urgencia: Boolean(req.body?.urgencia),
          medicalPostAttestedBy: req.body?.medicalPostAttestedBy,
          destinoEntidade: String(req.body?.destinoEntidade || ''),
          documentoRequisitorioRef: req.body?.documentoRequisitorioRef,
          documentoRequisitorioFileUrl: req.body?.documentoRequisitorioFileUrl,
          dataHoraSaidaPrevista: String(req.body?.dataHoraSaidaPrevista || ''),
          dataHoraRetornoPrevista: String(req.body?.dataHoraRetornoPrevista || ''),
          nivelRiscoEscolta: (req.body?.nivelRiscoEscolta || 'BAIXO') as EscortRiskLevel,
          despAcionada: Boolean(req.body?.despAcionada),
          chefeEscoltaId: String(req.body?.chefeEscoltaId || ''),
          chefeEscoltaName: req.body?.chefeEscoltaName,
          agentesEscoltaIds: Array.isArray(req.body?.agentesEscoltaIds)
            ? req.body.agentesEscoltaIds
            : [],
          agentesEscoltaNames: Array.isArray(req.body?.agentesEscoltaNames)
            ? req.body.agentesEscoltaNames
            : undefined,
          viaturas: Array.isArray(req.body?.viaturas)
            ? (req.body.viaturas as ExternalConductionVehicle[])
            : [],
          armamentoEquipamento: req.body?.armamentoEquipamento as
            | Partial<ExternalConductionEquipment>
            | undefined,
          separacaoViaturaConfirmada: req.body?.separacaoViaturaConfirmada
        }
      );
      res.status(201).json({ success: true, ...result });
    } catch (err) {
      if (err instanceof StateMachineError && err.statusCode === 403) {
        await logBlockedAttempt(
          req,
          user,
          'BLOCKED_CONDUCTION_CREATE',
          'pnap/conducoes_externas',
          err.message
        );
      }
      handleServerError(err, res, 'Erro ao criar ordem de condução externa.');
    }
  });

  app.patch(
    '/api/pnap/conducoes-externas/:conducaoId/assign-escort',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const conducaoId = String(req.params.conducaoId || '').trim();
      try {
        const result = await assignEscortExternalConductionTransactional(
          deps.getDb(),
          { user, ipAddress: extractClientIp(req) },
          conducaoId,
          req.body || {}
        );
        res.status(200).json({ success: true, ...result });
      } catch (err) {
        if (err instanceof StateMachineError && err.statusCode === 403) {
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_CONDUCTION_ASSIGN_ESCORT',
            `pnap/conducoes_externas/${conducaoId}/assign-escort`,
            err.message
          );
        }
        handleServerError(err, res, 'Erro ao atribuir escolta e viatura à condução externa.');
      }
    }
  );

  app.post(
    '/api/pnap/conducoes-externas/:conducaoId/authorize',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const conducaoId = String(req.params.conducaoId || '').trim();
      try {
        const result = await authorizeExternalConductionTransactional(
          deps.getDb(),
          { user, ipAddress: extractClientIp(req) },
          conducaoId,
          req.body?.notes
        );
        res.status(200).json({ success: true, ...result });
      } catch (err) {
        if (err instanceof StateMachineError && err.statusCode === 403) {
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_CONDUCTION_AUTHORIZE',
            `pnap/conducoes_externas/${conducaoId}/authorize`,
            err.message
          );
        }
        handleServerError(err, res, 'Erro ao autorizar escolta.');
      }
    }
  );

  app.post(
    '/api/pnap/conducoes-externas/:conducaoId/depart',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const conducaoId = String(req.params.conducaoId || '').trim();
      try {
        const db = deps.getDb();
        const condSnap = await db.collection('pnap_conducoes_externas').doc(conducaoId).get();
        if (!condSnap.exists) {
          res.status(404).json({ error: 'CONDUCTION_NOT_FOUND', message: 'Condução externa não encontrada.' });
          return;
        }
        const cond = condSnap.data() as ExternalConductionRecord;
        if (!canRegisterPhysicalMovement(user, cond.provinceId, cond.establishmentId)) {
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_CONDUCTION_DEPART',
            `pnap/conducoes_externas/${conducaoId}/depart`,
            'Tentativa não autorizada de registar saída na Portaria.'
          );
          res.status(403).json({
            error: 'FORBIDDEN',
            message: 'Acesso Negado: Sem competência de Portaria/Ordem Interna.'
          });
          return;
        }

        const result = await departExternalConductionTransactional(
          db,
          { user, ipAddress: extractClientIp(req) },
          conducaoId
        );
        res.status(200).json({
          success: true,
          conduction: result.conduction,
          inmates: result.inmates.map((i) => redactInmateClinicalData(i, user.assignments.role)),
          movements: result.movements
        });
      } catch (err) {
        handleServerError(err, res, 'Erro ao registar saída na Portaria.');
      }
    }
  );

  app.post(
    '/api/pnap/conducoes-externas/:conducaoId/hospitalize',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const conducaoId = String(req.params.conducaoId || '').trim();
      try {
        const db = deps.getDb();
        const condSnap = await db.collection('pnap_conducoes_externas').doc(conducaoId).get();
        if (!condSnap.exists) {
          res.status(404).json({ error: 'CONDUCTION_NOT_FOUND', message: 'Condução externa não encontrada.' });
          return;
        }
        const cond = condSnap.data() as ExternalConductionRecord;
        if (!canRegisterPhysicalMovement(user, cond.provinceId, cond.establishmentId)) {
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_CONDUCTION_HOSPITALIZE',
            `pnap/conducoes_externas/${conducaoId}/hospitalize`,
            'Tentativa não autorizada de converter condução em internamento hospitalar.'
          );
          res.status(403).json({ error: 'FORBIDDEN', message: 'Sem competência operacional nesta unidade.' });
          return;
        }

        const result = await hospitalizeExternalConductionTransactional(
          db,
          { user, ipAddress: extractClientIp(req) },
          conducaoId,
          {
            hospitalUnitName: req.body?.hospitalUnitName,
            hospitalAdmissionRef: req.body?.hospitalAdmissionRef,
            agentesGuardaHospitalIds: Array.isArray(req.body?.agentesGuardaHospitalIds)
              ? req.body.agentesGuardaHospitalIds
              : [],
            agentesGuardaHospitalNames: Array.isArray(req.body?.agentesGuardaHospitalNames)
              ? req.body.agentesGuardaHospitalNames
              : undefined,
            turnoLabel: req.body?.turnoLabel,
            notes: req.body?.notes
          }
        );
        res.status(200).json({
          success: true,
          conduction: result.conduction,
          inmates: result.inmates.map((i) => redactInmateClinicalData(i, user.assignments.role)),
          movements: result.movements
        });
      } catch (err) {
        handleServerError(err, res, 'Erro ao registar internamento hospitalar.');
      }
    }
  );

  app.post(
    '/api/pnap/conducoes-externas/:conducaoId/hospital-shift',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const conducaoId = String(req.params.conducaoId || '').trim();
      try {
        const db = deps.getDb();
        const condSnap = await db.collection('pnap_conducoes_externas').doc(conducaoId).get();
        if (!condSnap.exists) {
          res.status(404).json({ error: 'CONDUCTION_NOT_FOUND', message: 'Condução externa não encontrada.' });
          return;
        }
        const cond = condSnap.data() as ExternalConductionRecord;
        if (!canRegisterPhysicalMovement(user, cond.provinceId, cond.establishmentId)) {
          res.status(403).json({ error: 'FORBIDDEN', message: 'Sem competência operacional nesta unidade.' });
          return;
        }

        const result = await registerHospitalGuardShiftTransactional(
          db,
          { user, ipAddress: extractClientIp(req) },
          conducaoId,
          {
            turnoLabel: String(req.body?.turnoLabel || ''),
            agentesGuardaHospitalIds: Array.isArray(req.body?.agentesGuardaHospitalIds)
              ? req.body.agentesGuardaHospitalIds
              : [],
            agentesGuardaHospitalNames: Array.isArray(req.body?.agentesGuardaHospitalNames)
              ? req.body.agentesGuardaHospitalNames
              : undefined,
            notes: req.body?.notes
          }
        );
        res.status(200).json({ success: true, ...result });
      } catch (err) {
        handleServerError(err, res, 'Erro ao registar rendição de guarda hospitalar.');
      }
    }
  );

  app.post(
    '/api/pnap/conducoes-externas/:conducaoId/return',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const conducaoId = String(req.params.conducaoId || '').trim();
      try {
        const db = deps.getDb();
        const condSnap = await db.collection('pnap_conducoes_externas').doc(conducaoId).get();
        if (!condSnap.exists) {
          res.status(404).json({ error: 'CONDUCTION_NOT_FOUND', message: 'Condução externa não encontrada.' });
          return;
        }
        const cond = condSnap.data() as ExternalConductionRecord;
        if (!canRegisterPhysicalMovement(user, cond.provinceId, cond.establishmentId)) {
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_CONDUCTION_RETURN',
            `pnap/conducoes_externas/${conducaoId}/return`,
            'Tentativa não autorizada de registar regresso na Portaria.'
          );
          res.status(403).json({ error: 'FORBIDDEN', message: 'Sem competência de Portaria/Controlo.' });
          return;
        }

        const result = await concludeExternalConductionTransactional(
          db,
          { user, ipAddress: extractClientIp(req) },
          conducaoId,
          {
            resultadoDiligencia: String(req.body?.resultadoDiligencia || ''),
            personalSearchOnReturnConfirmed: Boolean(req.body?.personalSearchOnReturnConfirmed),
            judicialSituationChanged: Boolean(req.body?.judicialSituationChanged),
            returnNotes: req.body?.returnNotes
          }
        );
        res.status(200).json({
          success: true,
          conduction: result.conduction,
          inmates: result.inmates.map((i) => redactInmateClinicalData(i, user.assignments.role)),
          movements: result.movements
        });
      } catch (err) {
        handleServerError(err, res, 'Erro ao confirmar regresso na Portaria.');
      }
    }
  );

  app.post(
    '/api/pnap/conducoes-externas/:conducaoId/escape',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const conducaoId = String(req.params.conducaoId || '').trim();
      try {
        const result = await registerExternalConductionEscapeTransactional(
          deps.getDb(),
          { user, ipAddress: extractClientIp(req) },
          conducaoId,
          {
            escapedFurIds: Array.isArray(req.body?.escapedFurIds)
              ? req.body.escapedFurIds
              : undefined,
            occurredAt: req.body?.occurredAt,
            exactLocation: String(req.body?.exactLocation || ''),
            circumstancesAndMeans: String(req.body?.circumstancesAndMeans || '')
          }
        );
        res.status(200).json({
          success: true,
          conduction: result.conduction,
          inmates: result.inmates.map((i) => redactInmateClinicalData(i, user.assignments.role)),
          releases: result.releases,
          movements: result.movements
        });
      } catch (err) {
        if (err instanceof StateMachineError && err.statusCode === 403) {
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_CONDUCTION_ESCAPE',
            `pnap/conducoes_externas/${conducaoId}/escape`,
            err.message
          );
        }
        handleServerError(err, res, 'Erro ao registar evasão no percurso.');
      }
    }
  );

  app.post(
    '/api/pnap/conducoes-externas/:conducaoId/cancel',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const conducaoId = String(req.params.conducaoId || '').trim();
      try {
        const result = await cancelExternalConductionTransactional(
          deps.getDb(),
          { user, ipAddress: extractClientIp(req) },
          conducaoId,
          String(req.body?.reason || '')
        );
        res.status(200).json({ success: true, ...result });
      } catch (err) {
        if (err instanceof StateMachineError && err.statusCode === 403) {
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_CONDUCTION_CANCEL',
            `pnap/conducoes_externas/${conducaoId}/cancel`,
            err.message
          );
        }
        handleServerError(err, res, 'Erro ao cancelar condução externa.');
      }
    }
  );

  // --- AGENDA OPERACIONAL UNIFICADA (READ-ONLY AGREGADA + PRIVACIDADE POR PERFIL) ---
  app.get('/api/pnap/agenda/events', requirePnapAuth, async (req: AuthenticatedRequest, res) => {
    const user = req.pnapUser!;
    try {
      const db = deps.getDb();
      const filterProvinceId =
        typeof req.query.provinceId === 'string' && isValidProvinceId(req.query.provinceId)
          ? (req.query.provinceId as ProvinceId)
          : undefined;
      const rawWindow = typeof req.query.window === 'string' ? req.query.window.trim().toUpperCase() : '';
      const validWindows: AgendaTimeWindow[] = ['HOJE', 'AMANHA', '72H', '7D', 'MES'];
      const filterWindow = validWindows.includes(rawWindow as AgendaTimeWindow)
        ? (rawWindow as AgendaTimeWindow)
        : undefined;
      const rawCategory =
        typeof req.query.category === 'string' ? req.query.category.trim().toUpperCase() : '';
      const validCategories: OperationalEventCategory[] = [
        'ESCOLTAS_AUDIENCIAS',
        'LICENCAS',
        'PRAZOS_PENAIS',
        'SAUDE_TRIAGEM',
        'VISITAS'
      ];
      const filterCategory = validCategories.includes(rawCategory as OperationalEventCategory)
        ? (rawCategory as OperationalEventCategory)
        : undefined;

      const isGlobal =
        user.assignments.role === 'CENTRAL_ADMIN' ||
        (user.assignments.role === 'AUDITOR_INSPECTOR' &&
          user.assignments.assignedProvinceId === 'all');
      const scopedProvince = isGlobal
        ? filterProvinceId
        : (user.assignments.assignedProvinceId as ProvinceId);

      const isClinical = user.assignments.role === 'HEALTH_SPECIALIST';
      const [
        inmatesSnap,
        condSnap,
        relSnap,
        trfSnap,
        acksSnap,
        discSnap,
        isoHealthSnap,
        visits,
        healthTriSnap,
        healthExitSnap,
        admSnap,
        rehabPlansSnap,
        rehabEduSnap,
        rehabWorkSnap,
        rehabOpSnap,
        estSnap
      ] = await Promise.all([
        scopedProvince
          ? db.collection('pnap_inmates').where('provinceId', '==', scopedProvince).get()
          : db.collection('pnap_inmates').get(),
        scopedProvince
          ? db.collection('pnap_conducoes_externas').where('provinceId', '==', scopedProvince).get()
          : db.collection('pnap_conducoes_externas').get(),
        scopedProvince
          ? db.collection('pnap_releases').where('provinceId', '==', scopedProvince).get()
          : db.collection('pnap_releases').get(),
        scopedProvince
          ? db.collection('pnap_transfers').where('originProvinceId', '==', scopedProvince).get()
          : db.collection('pnap_transfers').get(),
        db.collection('pnap_agenda_acks').get(),
        scopedProvince
          ? db.collection('pnap_disciplinary_cases').where('provinceId', '==', scopedProvince).get()
          : db.collection('pnap_disciplinary_cases').get(),
        scopedProvince
          ? db.collection('pnap_isolation_health_tasks').where('provinceId', '==', scopedProvince).get()
          : db.collection('pnap_isolation_health_tasks').get(),
        listVisitsFromFurs(db, resolveReadScope(user, '')),
        isClinical
          ? scopedProvince
            ? db.collection('pnap_health_triages').where('provinceId', '==', scopedProvince).get()
            : db.collection('pnap_health_triages').get()
          : Promise.resolve(null),
        scopedProvince
          ? db.collection('pnap_health_exit_requests').where('provinceId', '==', scopedProvince).get()
          : db.collection('pnap_health_exit_requests').get(),
        !isClinical
          ? scopedProvince
            ? db.collection('pnap_admissions').where('provinceId', '==', scopedProvince).get()
            : db.collection('pnap_admissions').get()
          : Promise.resolve(null),
        !isClinical
          ? scopedProvince
            ? db.collection('pnap_rehab_plans').where('provinceId', '==', scopedProvince).get()
            : db.collection('pnap_rehab_plans').get()
          : Promise.resolve(null),
        !isClinical
          ? scopedProvince
            ? db.collection('pnap_rehab_education').where('provinceId', '==', scopedProvince).get()
            : db.collection('pnap_rehab_education').get()
          : Promise.resolve(null),
        !isClinical
          ? scopedProvince
            ? db.collection('pnap_rehab_work').where('provinceId', '==', scopedProvince).get()
            : db.collection('pnap_rehab_work').get()
          : Promise.resolve(null),
        !isClinical
          ? scopedProvince
            ? db.collection('pnap_rehab_opinions').where('provinceId', '==', scopedProvince).get()
            : db.collection('pnap_rehab_opinions').get()
          : Promise.resolve(null),
        scopedProvince
          ? db.collection('pnap_establishments').where('provinceId', '==', scopedProvince).get()
          : db.collection('pnap_establishments').get()
      ]);

      const inmates = inmatesSnap.docs.map((d) => d.data() as Inmate);
      const conductions = condSnap.docs.map((d) => d.data() as ExternalConductionRecord);
      const releases = relSnap.docs.map((d) => d.data() as ReleaseRecord);
      const transfers = trfSnap.docs.map((d) => d.data() as TransferRecord);
      const disciplinaryCases = discSnap.docs.map((d) => d.data() as ProcessoDisciplinar);
      const isolationHealthTasks = isoHealthSnap.docs.map((d) => d.data() as IsolationHealthTask);
      const healthTriages = healthTriSnap
        ? healthTriSnap.docs.map((d) => d.data() as TriagemEntradaSaude)
        : [];
      const healthExitRequests = healthExitSnap.docs.map(
        (d) => d.data() as SolicitacaoSaidaMedica
      );
      const admissions = admSnap ? admSnap.docs.map((d) => d.data() as AdmissionRecord) : [];
      const rehabPlans = rehabPlansSnap
        ? rehabPlansSnap.docs.map((d) => d.data() as PlanoIndividualReabilitacao)
        : [];
      const rehabEducations = rehabEduSnap
        ? rehabEduSnap.docs.map((d) => d.data() as MatriculaEnsinoFormacao)
        : [];
      const rehabWorks = rehabWorkSnap
        ? rehabWorkSnap.docs.map((d) => d.data() as RegistoTrabalhoOficina)
        : [];
      const rehabOpinions = rehabOpSnap
        ? rehabOpSnap.docs.map((d) => d.data() as ParecerReabilitacao)
        : [];
      const sanitaryInspections: SanitaryInspectionRecord[] = estSnap.docs.flatMap(
        (d) => ((d.data() as EstablishmentProfile).sanitaryInspections || [])
      );

      const acksByEventId: Record<string, OperationalEventAck> = {};
      acksSnap.docs.forEach((doc) => {
        const data = doc.data() as { eventId?: string; ackBy?: OperationalEventAck };
        if (data?.eventId && data?.ackBy) {
          acksByEventId[data.eventId] = data.ackBy;
        }
      });

      const processesByInmateId: Record<string, JudicialProcess[]> = {};
      const priorityFollowUps: PriorityClinicalFollowUp[] = [];
      if (user.assignments.role !== 'HEALTH_SPECIALIST') {
        const activeInmates = inmates
          .filter(
            (i) =>
              !i.isTerminalClosure &&
              i.currentStatus !== 'LIBERTADO' &&
              i.currentStatus !== 'FALECIDO'
          )
          .slice(0, 120);
        await Promise.all(
          activeInmates.map(async (inm) => {
            try {
              const pSnap = await db
                .collection('pnap_inmates')
                .doc(inm.inmateId)
                .collection('judicial_processes')
                .get();
              if (!pSnap.empty) {
                processesByInmateId[inm.inmateId] = pSnap.docs.map(
                  (pd) => pd.data() as JudicialProcess
                );
              }
            } catch {
              // fallback para root inmate.legal
            }
          })
        );
      } else {
        const unitInmates = inmates
          .filter(
            (i) =>
              !i.isTerminalClosure &&
              i.currentStatus !== 'LIBERTADO' &&
              i.currentStatus !== 'FALECIDO' &&
              canAccessClinicalRecords(user, i.provinceId, i.establishmentId)
          )
          .slice(0, 120);
        await Promise.all(
          unitInmates.map(async (inm) => {
            try {
              const hrSnap = await db
                .collection('pnap_inmates')
                .doc(inm.inmateId)
                .collection('health_records')
                .where('recordKind', '==', 'PRIORITY_FOLLOWUP')
                .get();
              hrSnap.docs.forEach((doc) => {
                const rec = doc.data() as HealthRecord;
                if (rec.priorityFollowUpData) {
                  priorityFollowUps.push(rec.priorityFollowUpData);
                }
              });
            } catch {
              // ignora se subcoleção vazia
            }
          })
        );
      }

      const aggregated = buildOperationalAgendaEvents({
        inmates,
        conductions,
        releases,
        transfers,
        visits,
        disciplinaryCases,
        isolationHealthTasks,
        healthTriages,
        healthExitRequests,
        priorityFollowUps,
        sanitaryInspections,
        admissions,
        rehabPlans,
        rehabEducations,
        rehabWorks,
        rehabOpinions,
        processesByInmateId,
        acksByEventId
      });

      let events: OperationalEvent[] = filterAndMaskEventsForRole(
        aggregated,
        user,
        filterProvinceId
      );

      if (filterWindow) {
        events = filterEventsByTimeWindow(events, filterWindow);
      }
      if (filterCategory) {
        events = events.filter((ev) => ev.category === filterCategory);
      }

      res.status(200).json({ events });
    } catch (err) {
      handleServerError(err, res, 'Erro ao consultar eventos da Agenda Operacional.');
    }
  });

  app.post('/api/pnap/agenda/ack', requirePnapAuth, async (req: AuthenticatedRequest, res) => {
    const user = req.pnapUser!;
    if (user.assignments.role === 'AUDITOR_INSPECTOR') {
      res.status(403).json({
        error: 'FORBIDDEN',
        message: 'Perfil AUDITOR_INSPECTOR em modo de leitura: registo de ciência bloqueado.'
      });
      return;
    }

    const eventId = String(req.body?.eventId || '').trim();
    const sourceModule = String(req.body?.sourceModule || '').trim() as OperationalEventSourceModule;
    const sourceRecordId = String(req.body?.sourceRecordId || '').trim();
    const furId = typeof req.body?.furId === 'string' ? req.body.furId.trim() : undefined;
    const provinceIdRaw = typeof req.body?.provinceId === 'string' ? req.body.provinceId.trim() : '';
    const establishmentIdRaw =
      typeof req.body?.establishmentId === 'string' ? req.body.establishmentId.trim() : '';
    const actionNote = String(req.body?.actionNote || '').trim() || 'Ciência e providência confirmadas';

    const validSources: OperationalEventSourceModule[] = [
      'MOVIMENTACAO',
      'CONTROLO_PENAL',
      'SAUDE',
      'VISITAS',
      'DISCIPLINA'
    ];
    if (!eventId || !sourceRecordId || !validSources.includes(sourceModule)) {
      res.status(400).json({
        error: 'INVALID_PAYLOAD',
        message: 'eventId, sourceModule e sourceRecordId válidos são obrigatórios.'
      });
      return;
    }

    try {
      const db = deps.getDb();
      let resolvedProvinceId: ProvinceId | '' = isValidProvinceId(provinceIdRaw)
        ? (provinceIdRaw as ProvinceId)
        : '';
      let resolvedEstablishmentId = establishmentIdRaw;
      let resolvedSubUnit: { pavilionId?: string; blockId?: string; cellId?: string } | undefined;

      if (furId) {
        const inmateSnap = await db.collection('pnap_inmates').doc(furId).get();
        if (!inmateSnap.exists) {
          res.status(404).json({
            error: 'INMATE_NOT_FOUND',
            message: 'FUR associada ao evento não encontrada.'
          });
          return;
        }
        const inmate = inmateSnap.data() as Inmate;
        if (
          (provinceIdRaw && provinceIdRaw !== inmate.provinceId) ||
          (establishmentIdRaw && establishmentIdRaw !== inmate.establishmentId)
        ) {
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_AGENDA_ACK',
            `pnap/agenda/${eventId}`,
            `Incompatibilidade territorial entre payload (${provinceIdRaw}/${establishmentIdRaw}) e FUR (${inmate.provinceId}/${inmate.establishmentId}).`
          );
          res.status(403).json({
            error: 'FORBIDDEN',
            message: 'Incompatibilidade territorial entre o evento e a FUR associada.'
          });
          return;
        }
        resolvedProvinceId = inmate.provinceId;
        resolvedEstablishmentId = inmate.establishmentId;
        resolvedSubUnit = extractInmateSubUnit(inmate);
      } else if (!resolvedProvinceId || !resolvedEstablishmentId) {
        res.status(400).json({
          error: 'INVALID_TERRITORIAL_SCOPE',
          message: 'Província e estabelecimento válidos são obrigatórios para confirmar eventos operacionais.'
        });
        return;
      }

      if (sourceModule === 'SAUDE') {
        if (
          !canAccessClinicalRecords(
            user,
            resolvedProvinceId as ProvinceId,
            resolvedEstablishmentId,
            resolvedSubUnit
          )
        ) {
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_AGENDA_ACK',
            `pnap/agenda/${eventId}`,
            `Tentativa não autorizada de confirmação de evento clínico SAUDE (${resolvedProvinceId}/${resolvedEstablishmentId}).`
          );
          res.status(403).json({
            error: 'FORBIDDEN',
            message: 'Apenas HEALTH_SPECIALIST da unidade pode confirmar eventos clínicos na Agenda.'
          });
          return;
        }
      } else {
        if (
          user.assignments.role === 'HEALTH_SPECIALIST' ||
          !canOperateEstablishment(
            user,
            resolvedProvinceId as ProvinceId,
            resolvedEstablishmentId,
            resolvedSubUnit
          )
        ) {
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_AGENDA_ACK',
            `pnap/agenda/${eventId}`,
            `Tentativa bloqueada de confirmação na Agenda [${sourceModule}] para ${resolvedProvinceId}/${resolvedEstablishmentId}.`
          );
          res.status(403).json({
            error: 'FORBIDDEN',
            message: 'Sem permissão ou escopo territorial para confirmar este evento operacional.'
          });
          return;
        }
      }

      const nowIso = new Date().toISOString();
      const ackBy: OperationalEventAck = {
        userId: user.uid,
        at: nowIso,
        actionNote: actionNote.slice(0, 300)
      };
      const safeDocId = `ack_${eventId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120)}`;
      await db.collection('pnap_agenda_acks').doc(safeDocId).set({
        eventId,
        sourceModule,
        sourceRecordId,
        provinceId: resolvedProvinceId,
        establishmentId: resolvedEstablishmentId,
        ...(furId ? { furId } : {}),
        ackBy,
        updatedAt: nowIso
      });

      await deps.writeAuditLog({
        userId: user.uid,
        userName: user.profile.fullName,
        userRole: user.assignments.role,
        userScopeProvince: user.assignments.assignedProvinceId,
        action: 'AGENDA_ALERT_ACK',
        targetResource: `pnap/agenda/${safeDocId}`,
        details: `Ciência confirmada [${sourceModule}/${sourceRecordId} · ${resolvedProvinceId.toUpperCase()}/${resolvedEstablishmentId}${furId ? `/FUR:${furId}` : ''}] (notaRegistada=true, len=${ackBy.actionNote.length}).`,
        ipAddress: extractClientIp(req),
        jurisdictionStatus: 'AUTHORIZED'
      });

      res.status(200).json({ success: true, eventId, ackBy });
    } catch (err) {
      handleServerError(err, res, 'Erro ao registar ciência/providência na Agenda.');
    }
  });

  // --- MÓDULO SAÚDE & SIGILO CLÍNICO (EXCLUSIVO HEALTH_SPECIALIST) ---
  app.get(
    '/api/pnap/inmates/:inmateId/health-records',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const inmateId = String(req.params.inmateId || '').trim();
      try {
        const db = deps.getDb();
        const inmateSnap = await db.collection('pnap_inmates').doc(inmateId).get();
        if (!inmateSnap.exists) {
          res.status(404).json({ error: 'INMATE_NOT_FOUND', message: 'FUR não encontrada.' });
          return;
        }
        const inmate = inmateSnap.data() as Inmate;
        if (
          !canAccessClinicalRecords(user, inmate.provinceId, inmate.establishmentId, {
            pavilionId: inmate.pavilionId,
            blockId: inmate.blockId,
            cellId: inmate.cellId
          })
        ) {
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_CLINICAL_RECORDS_READ',
            `pnap/inmates/${inmateId}/health_records`,
            `Sigilo clínico protegido: perfil ${user.assignments.role} impedido de ler prontuário médico.`
          );
          res.status(403).json({
            error: 'CLINICAL_SECRECY_VIOLATION',
            message: 'Sigilo Clínico: Apenas o perfil HEALTH_SPECIALIST da unidade pode consultar prontuários médicos.'
          });
          return;
        }

        const result = await listHealthRecords(
          db,
          { user, ipAddress: extractClientIp(req) },
          inmateId
        );
        res.status(200).json({ inmateId, ...result });
      } catch (err) {
        handleServerError(err, res, 'Erro ao consultar prontuário clínico.');
      }
    }
  );

  app.post(
    '/api/pnap/inmates/:inmateId/health-records',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const inmateId = String(req.params.inmateId || '').trim();
      try {
        const db = deps.getDb();
        const inmateSnap = await db.collection('pnap_inmates').doc(inmateId).get();
        if (!inmateSnap.exists) {
          res.status(404).json({ error: 'INMATE_NOT_FOUND', message: 'FUR não encontrada.' });
          return;
        }
        const inmate = inmateSnap.data() as Inmate;
        if (
          !canAccessClinicalRecords(user, inmate.provinceId, inmate.establishmentId, {
            pavilionId: inmate.pavilionId,
            blockId: inmate.blockId,
            cellId: inmate.cellId
          })
        ) {
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_CLINICAL_RECORDS_WRITE',
            `pnap/inmates/${inmateId}/health_records`,
            `Tentativa bloqueada de escrita clínica por perfil ${user.assignments.role}.`
          );
          res.status(403).json({
            error: 'CLINICAL_SECRECY_VIOLATION',
            message: 'Sigilo Clínico: Apenas HEALTH_SPECIALIST pode registar avaliações médicas.'
          });
          return;
        }

        const expectedVersion =
          req.body?.expectedVersion !== undefined ? Number(req.body.expectedVersion) : undefined;
        const result = await recordClinicalEvaluationTransactional(
          db,
          { user, ipAddress: extractClientIp(req) },
          inmateId,
          { ...(req.body || {}), expectedVersion }
        );
        res.status(201).json({ success: true, ...result });
      } catch (err) {
        handleServerError(err, res, 'Erro ao registar avaliação clínica.');
      }
    }
  );

  // Contadores estritamente operacionais (perfis não-clínicos veem APENAS estes 4 inteiros — zero diagnósticos/CID/prescrições)
  app.get(
    '/api/pnap/health/operational-counters',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      try {
        const filterProvinceId =
          typeof req.query.provinceId === 'string' && isValidProvinceId(req.query.provinceId)
            ? (req.query.provinceId as ProvinceId)
            : undefined;
        const counters = await getHealthOperationalCountersQuery(
          deps.getDb(),
          { user, ipAddress: extractClientIp(req) },
          filterProvinceId
        );
        res.status(200).json({ counters });
      } catch (err) {
        handleServerError(err, res, 'Erro ao consultar contadores operacionais de saúde.');
      }
    }
  );

  // Painel clínico completo da Saúde (exclusivo HEALTH_SPECIALIST)
  app.get(
    '/api/pnap/health/workspace',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      if (user.assignments.role !== 'HEALTH_SPECIALIST') {
        await logBlockedAttempt(
          req,
          user,
          'BLOCKED_HEALTH_WORKSPACE_READ',
          'pnap/health/workspace',
          `Sigilo Clínico: perfil ${user.assignments.role} bloqueado de aceder ao painel clínico.`
        );
        res.status(403).json({
          error: 'CLINICAL_SECRECY_VIOLATION',
          message: 'Sigilo Clínico: acesso restrito ao perfil HEALTH_SPECIALIST.'
        });
        return;
      }
      try {
        const filterProvinceId =
          typeof req.query.provinceId === 'string' && isValidProvinceId(req.query.provinceId)
            ? (req.query.provinceId as ProvinceId)
            : undefined;
        const data = await getHealthWorkspaceDataQuery(
          deps.getDb(),
          { user, ipAddress: extractClientIp(req) },
          filterProvinceId
        );
        res.status(200).json(data);
      } catch (err) {
        handleServerError(err, res, 'Erro ao carregar módulo Saúde.');
      }
    }
  );

  // Triagem de Entrada 72h (Art. 14.º NEP)
  app.post(
    '/api/pnap/health/triagens/:triageId/complete',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const triageId = String(req.params.triageId || '').trim();
      try {
        const db = deps.getDb();
        const triSnap = await db.collection('pnap_health_triages').doc(triageId).get();
        let targetProv = user.assignments.assignedProvinceId as ProvinceId;
        let targetEst = user.assignments.assignedEstablishmentId || '';
        if (triSnap.exists) {
          const tri = triSnap.data() as TriagemEntradaSaude;
          targetProv = tri.provinceId;
          targetEst = tri.estabelecimentoId;
        } else if (req.body?.furId) {
          const inmSnap = await db.collection('pnap_inmates').doc(String(req.body.furId).trim()).get();
          if (inmSnap.exists) {
            const inm = inmSnap.data() as Inmate;
            targetProv = inm.provinceId;
            targetEst = inm.establishmentId;
          }
        }
        if (!canAccessClinicalRecords(user, targetProv, targetEst)) {
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_HEALTH_TRIAGE_WRITE',
            `pnap/health/triagens/${triageId}`,
            `Perfil ${user.assignments.role} impedido de registar triagem clínica.`
          );
          res.status(403).json({
            error: 'CLINICAL_SECRECY_VIOLATION',
            message: 'Sigilo Clínico: Apenas HEALTH_SPECIALIST da unidade pode concluir a triagem.'
          });
          return;
        }

        const result = await completeTriagemEntradaSaudeTransactional(
          db,
          { user, ipAddress: extractClientIp(req) },
          triageId,
          req.body || {}
        );
        res.status(200).json({
          success: true,
          triage: result.triage,
          healthRecord: result.healthRecord,
          inmate: redactInmateClinicalData(result.inmate, user.assignments.role)
        });
      } catch (err) {
        handleServerError(err, res, 'Erro ao concluir triagem clínica de entrada (72h).');
      }
    }
  );

  // Atendimento Clínico Imutável & Prescrições (Art. 120.º NEP)
  app.post(
    '/api/pnap/health/atendimentos',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const furId = String(req.body?.furId || '').trim();
      try {
        const db = deps.getDb();
        const inmSnap = await db.collection('pnap_inmates').doc(furId).get();
        if (!inmSnap.exists) {
          res.status(404).json({ error: 'INMATE_NOT_FOUND', message: 'FUR não encontrada.' });
          return;
        }
        const inm = inmSnap.data() as Inmate;
        if (!canAccessClinicalRecords(user, inm.provinceId, inm.establishmentId)) {
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_HEALTH_CONSULTATION_WRITE',
            `pnap/health/atendimentos`,
            `Perfil ${user.assignments.role} impedido de registar atendimento clínico.`
          );
          res.status(403).json({
            error: 'CLINICAL_SECRECY_VIOLATION',
            message: 'Sigilo Clínico: Apenas HEALTH_SPECIALIST da unidade pode registar consultas.'
          });
          return;
        }

        const result = await createAtendimentoClinicoTransactional(
          db,
          { user, ipAddress: extractClientIp(req) },
          req.body || {}
        );
        res.status(201).json({
          success: true,
          atendimento: result.atendimento,
          prescricoes: result.prescricoes,
          healthRecord: result.healthRecord,
          inmate: redactInmateClinicalData(result.inmate, user.assignments.role)
        });
      } catch (err) {
        handleServerError(err, res, 'Erro ao registar atendimento clínico.');
      }
    }
  );

  // Controlo da Farmácia do EP sobre Prescrições
  app.post(
    '/api/pnap/health/prescricoes/:prescricaoId/dispense',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const prescricaoId = String(req.params.prescricaoId || '').trim();
      try {
        const db = deps.getDb();
        const snap = await db.collection('pnap_health_prescriptions').doc(prescricaoId).get();
        if (!snap.exists) {
          res.status(404).json({ error: 'PRESCRIPTION_NOT_FOUND', message: 'Prescrição não encontrada.' });
          return;
        }
        const presc = snap.data() as { provinceId: ProvinceId; estabelecimentoId: string };
        if (!canAccessClinicalRecords(user, presc.provinceId, presc.estabelecimentoId)) {
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_PHARMACY_DISPENSE',
            `pnap/health/prescricoes/${prescricaoId}`,
            `Perfil ${user.assignments.role} impedido de operar a farmácia do EP.`
          );
          res.status(403).json({
            error: 'CLINICAL_SECRECY_VIOLATION',
            message: 'Apenas HEALTH_SPECIALIST da unidade gere prescrições na farmácia do EP.'
          });
          return;
        }
        const result = await dispensePrescricaoFarmaciaTransactional(
          db,
          { user, ipAddress: extractClientIp(req) },
          prescricaoId,
          req.body || {}
        );
        res.status(200).json({ success: true, prescricao: result.prescricao });
      } catch (err) {
        handleServerError(err, res, 'Erro ao atualizar dispensa na farmácia do EP.');
      }
    }
  );

  // Pedido de Saída Médica -> Alimenta Conduções Externas (SAUDE_EXTERNA) & Agenda
  app.post(
    '/api/pnap/health/saidas-medicas',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const furId = String(req.body?.furId || '').trim();
      try {
        const db = deps.getDb();
        const inmSnap = await db.collection('pnap_inmates').doc(furId).get();
        if (!inmSnap.exists) {
          res.status(404).json({ error: 'INMATE_NOT_FOUND', message: 'FUR não encontrada.' });
          return;
        }
        const inm = inmSnap.data() as Inmate;
        if (!canAccessClinicalRecords(user, inm.provinceId, inm.establishmentId)) {
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_MEDICAL_EXIT_REQUEST',
            'pnap/health/saidas-medicas',
            `Perfil ${user.assignments.role} impedido de instruir pedido clínico de saída.`
          );
          res.status(403).json({
            error: 'CLINICAL_SECRECY_VIOLATION',
            message: 'Apenas HEALTH_SPECIALIST da unidade pode solicitar saída médica externa.'
          });
          return;
        }
        const result = await createSolicitacaoSaidaMedicaTransactional(
          db,
          { user, ipAddress: extractClientIp(req) },
          req.body || {}
        );
        res.status(201).json({ success: true, ...result });
      } catch (err) {
        handleServerError(err, res, 'Erro ao criar solicitação de saída médica externa.');
      }
    }
  );

  // Registo / Atestado Direto de Óbito no Posto Médico -> Fluxo Óbito na Movimentação (OBITO_ATESTADO_AGUARDA_OFICIOS)
  app.post(
    '/api/pnap/health/deaths',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const furId = String(req.body?.furId || '').trim();
      try {
        const db = deps.getDb();
        const inmSnap = await db.collection('pnap_inmates').doc(furId).get();
        if (!inmSnap.exists) {
          res.status(404).json({ error: 'INMATE_NOT_FOUND', message: 'FUR não encontrada.' });
          return;
        }
        const inm = inmSnap.data() as Inmate;
        if (!canAccessClinicalRecords(user, inm.provinceId, inm.establishmentId)) {
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_HEALTH_DEATH_CERT',
            'pnap/health/deaths',
            `Perfil ${user.assignments.role} impedido de emitir certidão médica de óbito na Saúde.`
          );
          res.status(403).json({
            error: 'CLINICAL_SECRECY_VIOLATION',
            message: 'Apenas HEALTH_SPECIALIST da unidade pode emitir certidão médica de óbito.'
          });
          return;
        }

        const pendingSnap = await db
          .collection('pnap_releases')
          .where('inmateId', '==', furId)
          .where('reason', '==', 'OBITO')
          .get();
        const openPending = pendingSnap.docs
          .map((d) => d.data() as ReleaseRecord)
          .find((r) => r.workflowStage === 'OBITO_ATESTADO_SAUDE_PENDENTE');

        if (openPending) {
          const result = await attestDeathMedicalTransactional(
            db,
            { user, ipAddress: extractClientIp(req) },
            openPending.releaseId,
            {
              apparentCause: req.body?.apparentCause || 'MORTE_NATURAL',
              deathDateTime: String(req.body?.deathDateTime || new Date().toISOString().slice(0, 16)),
              deathLocationType: req.body?.deathLocationType || 'ESTABELECIMENTO_PRISIONAL',
              deathLocationDetail: String(req.body?.deathLocationDetail || inm.establishmentId),
              attestingDoctorName: String(req.body?.attestingDoctorName || user.profile.fullName),
              attestingDoctorOrderNumber: String(req.body?.attestingDoctorOrderNumber || ''),
              healthUnitName: String(req.body?.healthUnitName || 'Posto Médico do EP'),
              deathCertificateNumber: String(req.body?.deathCertificateNumber || ''),
              prolongedHospitalNaturalDeathConfirmed: Boolean(
                req.body?.prolongedHospitalNaturalDeathConfirmed
              ),
              autopsyDispatchedRef: req.body?.autopsyDispatchedRef
            }
          );
          res.status(200).json({ success: true, release: result.record });
          return;
        }

        const deathCert = String(req.body?.deathCertificateNumber || '').trim();
        const deathDateTime = String(req.body?.deathDateTime || new Date().toISOString().slice(0, 16));
        const result = await registerExitTransactional(
          db,
          { user, ipAddress: extractClientIp(req) },
          furId,
          {
            modality: 'OBITO',
            workflowMode: 'NEP_SPLIT',
            documentNumber: deathCert,
            authorityOrDetail: String(req.body?.attestingDoctorName || user.profile.fullName),
            exitDate: deathDateTime.slice(0, 10),
            notes: String(req.body?.notes || 'Certidão médica de óbito emitida pelo Posto Médico do EP'),
            deathData: {
              apparentCause: req.body?.apparentCause || 'MORTE_NATURAL',
              deathDateTime,
              deathLocationType: req.body?.deathLocationType || 'ESTABELECIMENTO_PRISIONAL',
              deathLocationDetail: String(req.body?.deathLocationDetail || inm.establishmentId),
              attestingDoctorName: String(req.body?.attestingDoctorName || user.profile.fullName),
              attestingDoctorOrderNumber: String(req.body?.attestingDoctorOrderNumber || ''),
              healthUnitName: String(req.body?.healthUnitName || 'Posto Médico do EP'),
              deathCertificateNumber: deathCert,
              prolongedHospitalNaturalDeathConfirmed: Boolean(
                req.body?.prolongedHospitalNaturalDeathConfirmed
              ),
              autopsyDispatchedRef: req.body?.autopsyDispatchedRef
            }
          }
        );
        res.status(201).json({
          success: true,
          release: result.record,
          inmate: redactInmateClinicalData(result.inmate, user.assignments.role)
        });
      } catch (err) {
        handleServerError(err, res, 'Erro ao registar certidão médica de óbito.');
      }
    }
  );

  // Aptidão Física e Mental para o Trabalho Prisional (Art. 57.º/1/c e Art. 60.º/1-3 Lei 8/08)
  app.post(
    '/api/pnap/health/work-fitness/:inmateId',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const inmateId = String(req.params.inmateId || '').trim();
      try {
        const db = deps.getDb();
        const inmSnap = await db.collection('pnap_inmates').doc(inmateId).get();
        if (!inmSnap.exists) {
          res.status(404).json({ error: 'INMATE_NOT_FOUND', message: 'FUR não encontrada.' });
          return;
        }
        const inm = inmSnap.data() as Inmate;
        if (!canAccessClinicalRecords(user, inm.provinceId, inm.establishmentId)) {
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_WORK_FITNESS_WRITE',
            `pnap/health/work-fitness/${inmateId}`,
            `Sigilo Clínico: perfil ${user.assignments.role} impedido de avaliar aptidão laboral.`
          );
          res.status(403).json({
            error: 'CLINICAL_SECRECY_VIOLATION',
            message: 'Sigilo Clínico: Apenas HEALTH_SPECIALIST da unidade regista aptidão laboral.'
          });
          return;
        }
        const expectedVersion =
          req.body?.expectedVersion !== undefined ? Number(req.body.expectedVersion) : undefined;
        const result = await recordWorkFitnessEvaluationTransactional(
          db,
          { user, ipAddress: extractClientIp(req) },
          inmateId,
          { ...(req.body || {}), expectedVersion }
        );
        res.status(result.idempotentReplay ? 200 : 201).json({
          success: true,
          evaluation: result.evaluation,
          healthRecord: result.healthRecord,
          inmate: redactInmateClinicalData(result.inmate, user.assignments.role),
          idempotentReplay: result.idempotentReplay
        });
      } catch (err) {
        handleServerError(err, res, 'Erro ao registar avaliação de aptidão para o trabalho prisional.');
      }
    }
  );

  // Acompanhamento Clínico Prioritário (Grupos Vulneráveis — estritamente HEALTH_SPECIALIST)
  app.post(
    '/api/pnap/health/priority-followups/:inmateId',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const inmateId = String(req.params.inmateId || '').trim();
      try {
        const db = deps.getDb();
        const inmSnap = await db.collection('pnap_inmates').doc(inmateId).get();
        if (!inmSnap.exists) {
          res.status(404).json({ error: 'INMATE_NOT_FOUND', message: 'FUR não encontrada.' });
          return;
        }
        const inm = inmSnap.data() as Inmate;
        if (!canAccessClinicalRecords(user, inm.provinceId, inm.establishmentId)) {
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_PRIORITY_FOLLOWUP_WRITE',
            `pnap/health/priority-followups/${inmateId}`,
            `Sigilo Clínico: perfil ${user.assignments.role} impedido de aceder a acompanhamento prioritário.`
          );
          res.status(403).json({
            error: 'CLINICAL_SECRECY_VIOLATION',
            message: 'Sigilo Clínico: Apenas HEALTH_SPECIALIST da unidade gere acompanhamento prioritário.'
          });
          return;
        }
        const expectedVersion =
          req.body?.expectedVersion !== undefined ? Number(req.body.expectedVersion) : undefined;
        const result = await upsertPriorityClinicalFollowUpTransactional(
          db,
          { user, ipAddress: extractClientIp(req) },
          inmateId,
          { ...(req.body || {}), expectedVersion }
        );
        res.status(result.idempotentReplay ? 200 : 201).json({
          success: true,
          followUp: result.followUp,
          healthRecord: result.healthRecord,
          idempotentReplay: result.idempotentReplay
        });
      } catch (err) {
        handleServerError(err, res, 'Erro ao registar acompanhamento clínico prioritário.');
      }
    }
  );

  // Inspeções Sanitárias da Unidade (Art. 57.º/2 Lei 8/08 — reutiliza pnap_establishments/{id}.sanitaryInspections)
  app.get(
    '/api/pnap/health/sanitary-inspections',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      try {
        const filterProvinceId =
          typeof req.query.provinceId === 'string' && isValidProvinceId(req.query.provinceId)
            ? (req.query.provinceId as ProvinceId)
            : undefined;
        const result = await listSanitaryInspectionsQuery(
          deps.getDb(),
          { user, ipAddress: extractClientIp(req) },
          filterProvinceId
        );
        res.status(200).json(result);
      } catch (err) {
        handleServerError(err, res, 'Erro ao consultar inspeções sanitárias da unidade.');
      }
    }
  );

  app.post(
    '/api/pnap/health/sanitary-inspections',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const establishmentId = String(
        req.body?.establishmentId || user.assignments.assignedEstablishmentId || ''
      ).trim();
      if (!establishmentId) {
        res.status(400).json({
          error: 'MISSING_ESTABLISHMENT',
          message: 'Identificação do estabelecimento prisional obrigatória.'
        });
        return;
      }
      try {
        const db = deps.getDb();
        const estSnap = await db.collection('pnap_establishments').doc(establishmentId).get();
        if (!estSnap.exists) {
          res.status(404).json({
            error: 'ESTABLISHMENT_NOT_FOUND',
            message: 'Estabelecimento prisional não encontrado.'
          });
          return;
        }
        const est = estSnap.data() as EstablishmentProfile;
        if (!canAccessClinicalRecords(user, est.provinceId, est.establishmentId)) {
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_SANITARY_INSPECTION_WRITE',
            `pnap/establishments/${establishmentId}/sanitaryInspections`,
            `Perfil ${user.assignments.role} impedido de registar inspeção sanitária.`
          );
          res.status(403).json({
            error: 'FORBIDDEN_SANITARY_INSPECTION_WRITE',
            message: 'Apenas HEALTH_SPECIALIST da unidade regista inspeções sanitárias.'
          });
          return;
        }
        const result = await createSanitaryInspectionTransactional(
          db,
          { user, ipAddress: extractClientIp(req) },
          establishmentId,
          req.body || {}
        );
        res.status(result.idempotentReplay ? 200 : 201).json({
          success: true,
          inspection: result.inspection,
          idempotentReplay: result.idempotentReplay
        });
      } catch (err) {
        handleServerError(err, res, 'Erro ao registar inspeção sanitária da unidade.');
      }
    }
  );

  app.patch(
    '/api/pnap/health/sanitary-inspections/:establishmentId/:inspectionId',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const establishmentId = String(req.params.establishmentId || '').trim();
      const inspectionId = String(req.params.inspectionId || '').trim();
      try {
        const db = deps.getDb();
        const estSnap = await db.collection('pnap_establishments').doc(establishmentId).get();
        if (!estSnap.exists) {
          res.status(404).json({
            error: 'ESTABLISHMENT_NOT_FOUND',
            message: 'Estabelecimento prisional não encontrado.'
          });
          return;
        }
        const est = estSnap.data() as EstablishmentProfile;
        const isUnitClinician = canAccessClinicalRecords(user, est.provinceId, est.establishmentId);
        const isUnitDirector =
          user.assignments.role === 'ESTABLISHMENT_DIRECTOR' &&
          canOperateEstablishment(user, est.provinceId, est.establishmentId);
        if (!isUnitClinician && !isUnitDirector) {
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_SANITARY_INSPECTION_UPDATE',
            `pnap/establishments/${establishmentId}/sanitaryInspections/${inspectionId}`,
            `Perfil ${user.assignments.role} impedido de atualizar inspeção sanitária.`
          );
          res.status(403).json({
            error: 'FORBIDDEN_SANITARY_INSPECTION_UPDATE',
            message: 'Sem permissão territorial para atualizar esta inspeção sanitária.'
          });
          return;
        }
        const expectedVersion =
          req.body?.expectedVersion !== undefined ? Number(req.body.expectedVersion) : undefined;
        const result = await updateSanitaryInspectionTransactional(
          db,
          { user, ipAddress: extractClientIp(req) },
          establishmentId,
          inspectionId,
          { ...(req.body || {}), expectedVersion }
        );
        res.status(200).json({
          success: true,
          inspection: result.inspection,
          idempotentReplay: result.idempotentReplay
        });
      } catch (err) {
        handleServerError(err, res, 'Erro ao atualizar inspeção sanitária.');
      }
    }
  );

  // --- MÓDULO REABILITAÇÃO, CLASSIFICAÇÃO & ALOJAMENTO COMPATÍVEL ---
  app.post(
    '/api/pnap/inmates/:inmateId/rehabilitation',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const inmateId = String(req.params.inmateId || '').trim();
      try {
        const db = deps.getDb();
        const inmateSnap = await db.collection('pnap_inmates').doc(inmateId).get();
        if (!inmateSnap.exists) {
          res.status(404).json({ error: 'INMATE_NOT_FOUND', message: 'FUR não encontrada.' });
          return;
        }
        const inmate = inmateSnap.data() as Inmate;
        if (
          !canManageRehabilitation(user, inmate.provinceId, inmate.establishmentId, {
            pavilionId: inmate.pavilionId,
            blockId: inmate.blockId,
            cellId: inmate.cellId
          })
        ) {
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_REHABILITATION_UPDATE',
            `pnap/inmates/${inmateId}/rehabilitation`,
            `Tentativa não autorizada de alteração de classificação/alojamento por ${user.assignments.role}.`
          );
          res.status(403).json({
            error: 'FORBIDDEN',
            message: 'Acesso Negado: Sem competência de Reabilitação ou Direção nesta unidade.'
          });
          return;
        }

        const expectedVersion =
          req.body?.expectedVersion !== undefined ? Number(req.body.expectedVersion) : undefined;
        const result = await updateRehabilitationTransactional(
          db,
          { user, ipAddress: extractClientIp(req) },
          inmateId,
          { ...(req.body || {}), expectedVersion }
        );
        res.status(200).json({
          success: true,
          inmate: redactInmateClinicalData(result.inmate, user.assignments.role)
        });
      } catch (err) {
        handleServerError(err, res, 'Erro ao atualizar reabilitação e classificação.');
      }
    }
  );

  // Painel Operacional Integrado de Reabilitação (Lei 8/08 Art. 59-73 & Dec. Exec. 272/16 Art. 16-21)
  app.get('/api/pnap/rehabilitation/workspace', requirePnapAuth, async (req: AuthenticatedRequest, res) => {
    const user = req.pnapUser!;
    if (user.assignments.role === 'HEALTH_SPECIALIST') {
      await logBlockedAttempt(
        req,
        user,
        'BLOCKED_REHAB_WORKSPACE_READ',
        'pnap/rehabilitation/workspace',
        'Perfil HEALTH_SPECIALIST não opera o módulo de Reabilitação.'
      );
      res.status(403).json({
        error: 'FORBIDDEN',
        message: 'Módulo de Reabilitação inacessível para perfil clínico isolado.'
      });
      return;
    }
    const requestedProv =
      typeof req.query.provinceId === 'string' && isValidProvinceId(req.query.provinceId)
        ? (req.query.provinceId as ProvinceId)
        : undefined;
    try {
      const db = deps.getDb();
      const workspace = await getRehabilitationWorkspaceDataQuery(
        db,
        { user, ipAddress: extractClientIp(req) },
        requestedProv
      );
      res.status(200).json({ success: true, ...workspace });
    } catch (err) {
      handleServerError(err, res, 'Erro ao consultar painel de Reabilitação.');
    }
  });

  app.post(
    '/api/pnap/rehabilitation/observation/:admissionId/propose-extension',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const admissionId = String(req.params.admissionId || '').trim();
      try {
        const db = deps.getDb();
        const admSnap = await db.collection('pnap_admissions').doc(admissionId).get();
        if (!admSnap.exists) {
          res.status(404).json({ error: 'ADMISSION_NOT_FOUND', message: 'Internamento não encontrado.' });
          return;
        }
        const adm = admSnap.data() as AdmissionRecord;
        const perm = canProposeObservationExtension(user, adm.provinceId, adm.establishmentId);
        if (!perm.allowed) {
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_OBS_EXTENSION_PROPOSAL',
            `pnap/rehabilitation/observation/${admissionId}/propose-extension`,
            perm.reason
          );
          res.status(403).json({ error: 'FORBIDDEN', message: perm.reason });
          return;
        }
        const result = await proposeObservationExtensionTransactional(
          db,
          { user, ipAddress: extractClientIp(req) },
          admissionId,
          req.body || {}
        );
        res.status(200).json({
          success: true,
          ...(result.idempotentReplay ? { idempotentReplay: true } : {}),
          admission: redactAdmissionForViewer(result.admission, user.assignments.role),
          inmate: redactInmateClinicalData(result.inmate, user.assignments.role)
        });
      } catch (err) {
        handleServerError(err, res, 'Erro ao propor prorrogação da observação.');
      }
    }
  );

  app.post(
    '/api/pnap/rehabilitation/observation/:admissionId/authorize-extension',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const admissionId = String(req.params.admissionId || '').trim();
      try {
        const db = deps.getDb();
        const admSnap = await db.collection('pnap_admissions').doc(admissionId).get();
        if (!admSnap.exists) {
          res.status(404).json({ error: 'ADMISSION_NOT_FOUND', message: 'Internamento não encontrado.' });
          return;
        }
        const adm = admSnap.data() as AdmissionRecord;
        const perm = canAuthorizeObservationExtension(user, adm.provinceId);
        if (!perm.allowed) {
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_OBS_EXTENSION_AUTHORIZATION',
            `pnap/rehabilitation/observation/${admissionId}/authorize-extension`,
            perm.reason
          );
          res.status(403).json({ error: 'FORBIDDEN', message: perm.reason });
          return;
        }
        const result = await authorizeObservationExtensionTransactional(
          db,
          { user, ipAddress: extractClientIp(req) },
          admissionId,
          req.body || {}
        );
        res.status(200).json({
          success: true,
          ...(result.idempotentReplay ? { idempotentReplay: true } : {}),
          admission: redactAdmissionForViewer(result.admission, user.assignments.role),
          inmate: redactInmateClinicalData(result.inmate, user.assignments.role)
        });
      } catch (err) {
        handleServerError(err, res, 'Erro ao homologar prorrogação da observação.');
      }
    }
  );

  app.post('/api/pnap/rehabilitation/plans', requirePnapAuth, async (req: AuthenticatedRequest, res) => {
    const user = req.pnapUser!;
    try {
      const db = deps.getDb();
      const result = await upsertRehabPlanTransactional(
        db,
        { user, ipAddress: extractClientIp(req) },
        req.body || {}
      );
      res.status(200).json({
        success: true,
        ...(result.idempotentReplay ? { idempotentReplay: true } : {}),
        plan: result.plan,
        inmate: redactInmateClinicalData(result.inmate, user.assignments.role),
        ...(result.admission
          ? { admission: redactAdmissionForViewer(result.admission, user.assignments.role) }
          : {})
      });
    } catch (err) {
      if (err instanceof StateMachineError && err.statusCode === 403) {
        await logBlockedAttempt(
          req,
          user,
          'BLOCKED_REHAB_PLAN_MUTATION',
          'pnap/rehabilitation/plans',
          err.message
        );
      }
      handleServerError(err, res, 'Erro ao gravar Plano Individual (PIR/PIA).');
    }
  });

  app.post('/api/pnap/rehabilitation/education', requirePnapAuth, async (req: AuthenticatedRequest, res) => {
    const user = req.pnapUser!;
    try {
      const db = deps.getDb();
      const result = await upsertRehabEducationTransactional(
        db,
        { user, ipAddress: extractClientIp(req) },
        req.body || {}
      );
      res.status(200).json({
        success: true,
        ...(result.idempotentReplay ? { idempotentReplay: true } : {}),
        education: result.education,
        inmate: redactInmateClinicalData(result.inmate, user.assignments.role)
      });
    } catch (err) {
      if (err instanceof StateMachineError && err.statusCode === 403) {
        await logBlockedAttempt(
          req,
          user,
          'BLOCKED_REHAB_EDUCATION_MUTATION',
          'pnap/rehabilitation/education',
          err.message
        );
      }
      handleServerError(err, res, 'Erro ao registar matrícula de Ensino / Formação.');
    }
  });

  app.post('/api/pnap/rehabilitation/work', requirePnapAuth, async (req: AuthenticatedRequest, res) => {
    const user = req.pnapUser!;
    try {
      const db = deps.getDb();
      const result = await upsertRehabWorkTransactional(
        db,
        { user, ipAddress: extractClientIp(req) },
        req.body || {}
      );
      res.status(200).json({
        success: true,
        ...(result.idempotentReplay ? { idempotentReplay: true } : {}),
        work: result.work,
        inmate: redactInmateClinicalData(result.inmate, user.assignments.role)
      });
    } catch (err) {
      if (err instanceof StateMachineError && (err.statusCode === 403 || err.statusCode === 422)) {
        await logBlockedAttempt(
          req,
          user,
          'BLOCKED_REHAB_WORK_MUTATION',
          'pnap/rehabilitation/work',
          err.message
        );
      }
      handleServerError(err, res, 'Erro ao registar Trabalho / Oficina.');
    }
  });

  app.post('/api/pnap/rehabilitation/opinions', requirePnapAuth, async (req: AuthenticatedRequest, res) => {
    const user = req.pnapUser!;
    try {
      const db = deps.getDb();
      const result = await upsertRehabOpinionTransactional(
        db,
        { user, ipAddress: extractClientIp(req) },
        req.body || {}
      );
      res.status(200).json({
        success: true,
        ...(result.idempotentReplay ? { idempotentReplay: true } : {}),
        opinion: result.opinion,
        inmate: redactInmateClinicalData(result.inmate, user.assignments.role)
      });
    } catch (err) {
      if (err instanceof StateMachineError && err.statusCode === 403) {
        await logBlockedAttempt(
          req,
          user,
          'BLOCKED_REHAB_OPINION_MUTATION',
          'pnap/rehabilitation/opinions',
          err.message
        );
      }
      handleServerError(err, res, 'Erro ao registar Parecer Técnico de Reabilitação.');
    }
  });

  // --- MÓDULO INCIDENTES & SANÇÕES DISCIPLINARES (INCLUINDO INCIDENTES COM VISITANTES NA FUR) ---
  app.post(
    '/api/pnap/inmates/:inmateId/incidents',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const inmateId = String(req.params.inmateId || '').trim();
      const source: 'INTERNO' | 'VISITA' = req.body?.source === 'VISITA' ? 'VISITA' : 'INTERNO';
      try {
        const db = deps.getDb();
        const inmateSnap = await db.collection('pnap_inmates').doc(inmateId).get();
        if (!inmateSnap.exists) {
          res.status(404).json({ error: 'INMATE_NOT_FOUND', message: 'FUR não encontrada.' });
          return;
        }
        const inmate = inmateSnap.data() as Inmate;
        const subUnit = extractInmateSubUnit(inmate);
        const authorized =
          source === 'VISITA'
            ? canRegisterPhysicalMovement(user, inmate.provinceId, inmate.establishmentId, subUnit)
            : canManagePenalControl(user, inmate.provinceId, inmate.establishmentId, subUnit);

        if (!authorized) {
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_INCIDENT_REGISTRATION',
            `pnap/inmates/${inmateId}/incidents`,
            `Tentativa não autorizada de registo de incidente (${source}).`
          );
          res.status(403).json({
            error: 'FORBIDDEN',
            message:
              source === 'VISITA'
                ? 'Acesso Negado: Sem competência de Portaria/Controlo Penal para registar incidente de visita.'
                : 'Acesso Negado: Sem competência disciplinar/controlo penal nesta unidade.'
          });
          return;
        }

        const expectedVersion =
          req.body?.expectedVersion !== undefined ? Number(req.body.expectedVersion) : undefined;
        const result = await registerIncidentAndSanctionTransactional(
          db,
          { user, ipAddress: extractClientIp(req) },
          inmateId,
          { ...(req.body || {}), source, expectedVersion }
        );
        res.status(201).json({
          success: true,
          incident: result.incident,
          inmate: redactInmateClinicalData(result.inmate, user.assignments.role)
        });
      } catch (err) {
        handleServerError(err, res, 'Erro ao registar ocorrência disciplinar.');
      }
    }
  );

  // --- MÓDULO DISCIPLINA (LEI N.º 8/08 ART. 85.º–97.º & DEC. EXEC. N.º 272/16 ART. 135.º–136.º) ---
  app.get('/api/pnap/disciplinary', requirePnapAuth, async (req: AuthenticatedRequest, res) => {
    const user = req.pnapUser!;
    if (user.assignments.role === 'HEALTH_SPECIALIST') {
      res.status(403).json({
        error: 'FORBIDDEN',
        message: 'Perfil HEALTH_SPECIALIST acede exclusivamente às tarefas de assistência médica em isolamento.'
      });
      return;
    }
    try {
      const db = deps.getDb();
      const filterProvinceId =
        typeof req.query.provinceId === 'string' && isValidProvinceId(req.query.provinceId)
          ? (req.query.provinceId as ProvinceId)
          : undefined;
      const filterFurId = typeof req.query.furId === 'string' ? req.query.furId.trim() : '';

      const isGlobal =
        user.assignments.role === 'CENTRAL_ADMIN' ||
        (user.assignments.role === 'AUDITOR_INSPECTOR' &&
          user.assignments.assignedProvinceId === 'all');
      const targetProv = isGlobal ? filterProvinceId : user.assignments.assignedProvinceId;

      const snap = filterFurId
        ? await db.collection('pnap_disciplinary_cases').where('furId', '==', filterFurId).get()
        : targetProv
        ? await db.collection('pnap_disciplinary_cases').where('provinceId', '==', targetProv).get()
        : await db.collection('pnap_disciplinary_cases').get();

      const assignedEst = user.assignments.assignedEstablishmentId;
      const isUnitScoped =
        !isGlobal &&
        user.assignments.role !== 'PROVINCIAL_COMMAND' &&
        user.assignments.role !== 'AUDITOR_INSPECTOR' &&
        Boolean(assignedEst);

      const hasSubUnitConfinement = resolveScopeEnvelope(user).hasSubEstablishmentConfinement;
      let allowedInmateIds: Set<string> | null = null;
      if (hasSubUnitConfinement) {
        const inmSnap = await db
          .collection('pnap_inmates')
          .where('provinceId', '==', user.assignments.assignedProvinceId)
          .get();
        allowedInmateIds = new Set(
          inmSnap.docs
            .map((d) => d.data() as Inmate)
            .filter((inm) => isInmateInUserScope(user, inm))
            .map((inm) => inm.inmateId)
        );
      }

      const cases = snap.docs
        .map((d) => d.data() as ProcessoDisciplinar)
        .filter((c) => {
          if (!isGlobal && c.provinceId !== user.assignments.assignedProvinceId) return false;
          if (isUnitScoped && c.estabelecimentoId !== assignedEst) return false;
          if (allowedInmateIds && !allowedInmateIds.has(c.furId)) return false;
          return true;
        })
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

      res.status(200).json({ cases });
    } catch (err) {
      handleServerError(err, res, 'Erro ao consultar processos disciplinares.');
    }
  });

  app.post('/api/pnap/disciplinary', requirePnapAuth, async (req: AuthenticatedRequest, res) => {
    const user = req.pnapUser!;
    const furId = String(req.body?.furId || '').trim();
    try {
      const db = deps.getDb();
      const inmateSnap = await db.collection('pnap_inmates').doc(furId).get();
      if (!inmateSnap.exists) {
        res.status(404).json({ error: 'INMATE_NOT_FOUND', message: 'FUR não encontrada.' });
        return;
      }
      const inmate = inmateSnap.data() as Inmate;
      if (
        !canManagePenalControl(user, inmate.provinceId, inmate.establishmentId, {
          pavilionId: inmate.pavilionId,
          blockId: inmate.blockId,
          cellId: inmate.cellId
        })
      ) {
        await logBlockedAttempt(
          req,
          user,
          'BLOCKED_DISCIPLINARY_CREATE',
          `pnap/disciplinary`,
          'Tentativa não autorizada de abertura de auto disciplinar.'
        );
        res.status(403).json({
          error: 'FORBIDDEN',
          message: 'Acesso Negado: Sem competência para registar auto disciplinar nesta unidade.'
        });
        return;
      }

      const result = await createDisciplinaryCaseTransactional(
        db,
        { user, ipAddress: extractClientIp(req) },
        req.body || {}
      );
      res.status(201).json({
        success: true,
        processo: result.processo,
        inmate: redactInmateClinicalData(result.inmate, user.assignments.role)
      });
    } catch (err) {
      handleServerError(err, res, 'Erro ao abrir auto de infração disciplinar.');
    }
  });

  app.patch(
    '/api/pnap/disciplinary/:caseId/instruct',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const caseId = String(req.params.caseId || '').trim();
      try {
        const db = deps.getDb();
        const caseSnap = await db.collection('pnap_disciplinary_cases').doc(caseId).get();
        if (!caseSnap.exists) {
          res.status(404).json({ error: 'CASE_NOT_FOUND', message: 'Processo não encontrado.' });
          return;
        }
        const proc = caseSnap.data() as ProcessoDisciplinar;
        const baseOk = canManagePenalControl(user, proc.provinceId, proc.estabelecimentoId);
        const subUnitOk = baseOk && (await isInmateSubUnitAllowedById(db, user, proc.furId));
        if (!baseOk || !subUnitOk) {
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_DISCIPLINARY_INSTRUCT',
            `pnap/disciplinary/${caseId}`,
            baseOk ? 'Recluso fora da sub-unidade atribuída.' : 'Tentativa não autorizada de instrução disciplinar.'
          );
          res.status(403).json({ error: 'FORBIDDEN', message: 'Sem competência de instrução nesta unidade.' });
          return;
        }

        const result = await instructDisciplinaryCaseTransactional(
          db,
          { user, ipAddress: extractClientIp(req) },
          caseId,
          req.body || {}
        );
        res.status(200).json({ success: true, processo: result.processo });
      } catch (err) {
        handleServerError(err, res, 'Erro ao atualizar instrução/defesa.');
      }
    }
  );

  app.post(
    '/api/pnap/disciplinary/:caseId/decide',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const caseId = String(req.params.caseId || '').trim();
      try {
        const db = deps.getDb();
        const caseSnap = await db.collection('pnap_disciplinary_cases').doc(caseId).get();
        if (!caseSnap.exists) {
          res.status(404).json({ error: 'CASE_NOT_FOUND', message: 'Processo não encontrado.' });
          return;
        }
        const proc = caseSnap.data() as ProcessoDisciplinar;
        const baseOk = canDecideDisciplinaryProcess(user, proc.provinceId, proc.estabelecimentoId);
        const subUnitOk = baseOk && (await isInmateSubUnitAllowedById(db, user, proc.furId));
        if (!baseOk || !subUnitOk) {
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_DISCIPLINARY_DECIDE',
            `pnap/disciplinary/${caseId}`,
            baseOk
              ? 'Recluso fora da sub-unidade atribuída.'
              : `Perfil ${user.assignments.role} impedido de proferir decisão disciplinar (exclusivo Direção/Comando).`
          );
          res.status(403).json({
            error: 'FORBIDDEN',
            message: 'Apenas o Diretor do Estabelecimento ou Comando pode proferir decisão disciplinar.'
          });
          return;
        }

        const result = await decideDisciplinaryCaseTransactional(
          db,
          { user, ipAddress: extractClientIp(req) },
          caseId,
          req.body || {}
        );
        res.status(200).json({
          success: true,
          processo: result.processo,
          inmate: redactInmateClinicalData(result.inmate, user.assignments.role)
        });
      } catch (err) {
        handleServerError(err, res, 'Erro ao registar decisão disciplinar.');
      }
    }
  );

  app.post(
    '/api/pnap/disciplinary/:caseId/appeal',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const caseId = String(req.params.caseId || '').trim();
      const action = req.body?.action === 'DECIDIR' ? 'DECIDIR' : 'INTERPOR';
      try {
        const db = deps.getDb();
        const caseSnap = await db.collection('pnap_disciplinary_cases').doc(caseId).get();
        if (!caseSnap.exists) {
          res.status(404).json({ error: 'CASE_NOT_FOUND', message: 'Processo não encontrado.' });
          return;
        }
        const proc = caseSnap.data() as ProcessoDisciplinar;
        const baseOk =
          action === 'DECIDIR'
            ? canDecideDisciplinaryProcess(user, proc.provinceId, proc.estabelecimentoId)
            : canManagePenalControl(user, proc.provinceId, proc.estabelecimentoId);
        const subUnitOk = baseOk && (await isInmateSubUnitAllowedById(db, user, proc.furId));

        if (!baseOk || !subUnitOk) {
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_DISCIPLINARY_APPEAL',
            `pnap/disciplinary/${caseId}`,
            baseOk ? 'Recluso fora da sub-unidade atribuída.' : `Tentativa não autorizada de ${action} recurso disciplinar.`
          );
          res.status(403).json({ error: 'FORBIDDEN', message: 'Sem competência para tramitar recurso.' });
          return;
        }

        const result = await appealDisciplinaryCaseTransactional(
          db,
          { user, ipAddress: extractClientIp(req) },
          caseId,
          req.body || {}
        );
        res.status(200).json({
          success: true,
          processo: result.processo,
          inmate: redactInmateClinicalData(result.inmate, user.assignments.role)
        });
      } catch (err) {
        handleServerError(err, res, 'Erro ao tramitar recurso disciplinar.');
      }
    }
  );

  app.post(
    '/api/pnap/disciplinary/:caseId/start-execution',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const caseId = String(req.params.caseId || '').trim();
      try {
        const db = deps.getDb();
        const caseSnap = await db.collection('pnap_disciplinary_cases').doc(caseId).get();
        if (!caseSnap.exists) {
          res.status(404).json({ error: 'CASE_NOT_FOUND', message: 'Processo não encontrado.' });
          return;
        }
        const proc = caseSnap.data() as ProcessoDisciplinar;
        const baseOk = canManagePenalControl(user, proc.provinceId, proc.estabelecimentoId);
        const subUnitOk = baseOk && (await isInmateSubUnitAllowedById(db, user, proc.furId));
        if (!baseOk || !subUnitOk) {
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_DISCIPLINARY_START',
            `pnap/disciplinary/${caseId}`,
            baseOk ? 'Recluso fora da sub-unidade atribuída.' : 'Tentativa não autorizada de iniciar execução de sanção disciplinar.'
          );
          res.status(403).json({ error: 'FORBIDDEN', message: 'Sem competência para executar sanção.' });
          return;
        }

        const result = await startDisciplinaryExecutionTransactional(
          db,
          { user, ipAddress: extractClientIp(req) },
          caseId,
          req.body || {}
        );
        res.status(200).json({
          success: true,
          processo: result.processo,
          inmate: redactInmateClinicalData(result.inmate, user.assignments.role),
          isolationHealthTasksCount: result.isolationHealthTasks.length
        });
      } catch (err) {
        handleServerError(err, res, 'Erro ao iniciar execução da sanção disciplinar.');
      }
    }
  );

  app.post(
    '/api/pnap/disciplinary/:caseId/complete-execution',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const caseId = String(req.params.caseId || '').trim();
      try {
        const db = deps.getDb();
        const caseSnap = await db.collection('pnap_disciplinary_cases').doc(caseId).get();
        if (!caseSnap.exists) {
          res.status(404).json({ error: 'CASE_NOT_FOUND', message: 'Processo não encontrado.' });
          return;
        }
        const proc = caseSnap.data() as ProcessoDisciplinar;
        const baseOk = canManagePenalControl(user, proc.provinceId, proc.estabelecimentoId);
        const subUnitOk = baseOk && (await isInmateSubUnitAllowedById(db, user, proc.furId));
        if (!baseOk || !subUnitOk) {
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_DISCIPLINARY_COMPLETE',
            `pnap/disciplinary/${caseId}`,
            'Tentativa não autorizada de encerrar sanção disciplinar.'
          );
          res.status(403).json({ error: 'FORBIDDEN', message: 'Sem competência para encerrar sanção.' });
          return;
        }

        const result = await completeDisciplinaryExecutionTransactional(
          db,
          { user, ipAddress: extractClientIp(req) },
          caseId,
          req.body || {}
        );
        res.status(200).json({
          success: true,
          processo: result.processo,
          inmate: redactInmateClinicalData(result.inmate, user.assignments.role)
        });
      } catch (err) {
        handleServerError(err, res, 'Erro ao concluir execução da sanção disciplinar.');
      }
    }
  );

  app.get(
    '/api/pnap/disciplinary/health-tasks',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      try {
        const db = deps.getDb();
        const filterFurId = typeof req.query.furId === 'string' ? req.query.furId.trim() : '';
        const filterProcessId =
          typeof req.query.processoId === 'string' ? req.query.processoId.trim() : '';

        const isGlobal =
          user.assignments.role === 'CENTRAL_ADMIN' ||
          (user.assignments.role === 'AUDITOR_INSPECTOR' &&
            user.assignments.assignedProvinceId === 'all');

        const snap = filterFurId
          ? await db.collection('pnap_isolation_health_tasks').where('furId', '==', filterFurId).get()
          : filterProcessId
          ? await db
              .collection('pnap_isolation_health_tasks')
              .where('processoId', '==', filterProcessId)
              .get()
          : isGlobal
          ? await db.collection('pnap_isolation_health_tasks').get()
          : await db
              .collection('pnap_isolation_health_tasks')
              .where('provinceId', '==', user.assignments.assignedProvinceId)
              .get();

        const isClinical = user.assignments.role === 'HEALTH_SPECIALIST';
        const assignedEst = user.assignments.assignedEstablishmentId;
        const isUnitScoped =
          !isGlobal &&
          user.assignments.role !== 'PROVINCIAL_COMMAND' &&
          user.assignments.role !== 'AUDITOR_INSPECTOR' &&
          Boolean(assignedEst);

        const tasks = snap.docs
          .map((d) => d.data() as IsolationHealthTask)
          .filter((t) => {
            if (!isGlobal && t.provinceId !== user.assignments.assignedProvinceId) return false;
            if (isUnitScoped && t.estabelecimentoId !== assignedEst) return false;
            return true;
          })
          .map((t) => (isClinical ? t : { ...t, observacaoClinica: undefined }))
          .sort((a, b) => a.dataPrevista.localeCompare(b.dataPrevista));

        res.status(200).json({ tasks });
      } catch (err) {
        handleServerError(err, res, 'Erro ao consultar tarefas de assistência em isolamento.');
      }
    }
  );

  app.post(
    '/api/pnap/disciplinary/health-tasks/:taskId/complete',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const taskId = String(req.params.taskId || '').trim();
      try {
        const db = deps.getDb();
        const taskSnap = await db.collection('pnap_isolation_health_tasks').doc(taskId).get();
        if (!taskSnap.exists) {
          res.status(404).json({ error: 'TASK_NOT_FOUND', message: 'Tarefa não encontrada.' });
          return;
        }
        const task = taskSnap.data() as IsolationHealthTask;
        if (!canAccessClinicalRecords(user, task.provinceId, task.estabelecimentoId)) {
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_ISOLATION_HEALTH_TASK_WRITE',
            `pnap/disciplinary/health-tasks/${taskId}`,
            `Perfil ${user.assignments.role} impedido de registar assistência médica diária em isolamento.`
          );
          res.status(403).json({
            error: 'CLINICAL_SECRECY_VIOLATION',
            message: 'Apenas HEALTH_SPECIALIST da unidade pode registar assistência médica e medicamentosa.'
          });
          return;
        }

        const result = await recordIsolationHealthTaskTransactional(
          db,
          { user, ipAddress: extractClientIp(req) },
          taskId,
          req.body || {}
        );
        res.status(200).json({ success: true, task: result.task });
      } catch (err) {
        handleServerError(err, res, 'Erro ao registar assistência médica diária em isolamento.');
      }
    }
  );

  // --- MÓDULO VISITAS & PORTARIA (INTEGRADO NA FICHA ÚNICA DO RECLUSO) ---
  function resolveReadScope(user: PnapUser, inmateId: string) {
    const isGlobal =
      user.assignments.role === 'CENTRAL_ADMIN' ||
      (user.assignments.role === 'AUDITOR_INSPECTOR' &&
        user.assignments.assignedProvinceId === 'all');
    const establishmentScoped =
      user.assignments.role !== 'CENTRAL_ADMIN' &&
      user.assignments.role !== 'PROVINCIAL_COMMAND' &&
      user.assignments.role !== 'AUDITOR_INSPECTOR' &&
      user.assignments.assignedEstablishmentId
        ? user.assignments.assignedEstablishmentId
        : undefined;
    return {
      inmateId: inmateId || undefined,
      provinceId: isGlobal ? undefined : user.assignments.assignedProvinceId,
      establishmentId: establishmentScoped,
      user
    };
  }

  app.get('/api/pnap/visitors', requirePnapAuth, async (req: AuthenticatedRequest, res) => {
    const user = req.pnapUser!;
    const inmateId = typeof req.query.inmateId === 'string' ? req.query.inmateId.trim() : '';
    try {
      const db = deps.getDb();
      const visitors = await listVisitorsFromFurs(db, resolveReadScope(user, inmateId));
      res.status(200).json({ visitors });
    } catch (err) {
      handleServerError(err, res, 'Erro ao listar visitantes.');
    }
  });

  async function handleRegisterVisitorOnFur(req: AuthenticatedRequest, res: Response) {
    const user = req.pnapUser!;
    const inmateId = String(req.params.inmateId || req.body?.inmateId || '').trim();
    if (!inmateId) {
      res.status(400).json({ error: 'MISSING_INMATE_ID', message: 'ID da FUR é obrigatório.' });
      return;
    }
    try {
      const db = deps.getDb();
      const inmateSnap = await db.collection('pnap_inmates').doc(inmateId).get();
      if (!inmateSnap.exists) {
        res.status(404).json({ error: 'INMATE_NOT_FOUND', message: 'FUR do recluso não encontrada.' });
        return;
      }
      const inmate = inmateSnap.data() as Inmate;
      if (
        !canRegisterPhysicalMovement(
          user,
          inmate.provinceId,
          inmate.establishmentId,
          extractInmateSubUnit(inmate)
        )
      ) {
        await logBlockedAttempt(
          req,
          user,
          'BLOCKED_VISITOR_REGISTER',
          `pnap/inmates/${inmateId}/visitors`,
          'Tentativa não autorizada de cadastro de visitante na FUR.'
        );
        res.status(403).json({ error: 'FORBIDDEN', message: 'Sem competência de Portaria/Controlo.' });
        return;
      }

      const expectedVersion =
        req.body?.expectedVersion !== undefined ? Number(req.body.expectedVersion) : undefined;
      const result = await registerVisitorTransactional(
        db,
        { user, ipAddress: extractClientIp(req) },
        {
          inmateId,
          fullName: String(req.body?.fullName || ''),
          biNumber: String(req.body?.biNumber || ''),
          phone: String(req.body?.phone || ''),
          relationship: String(req.body?.relationship || 'Familiar'),
          expectedVersion
        }
      );
      res.status(201).json({
        success: true,
        visitor: result.visitor,
        embeddedVisitor: result.embeddedVisitor,
        deduplicated: result.deduplicated,
        inmate: redactInmateClinicalData(result.inmate, user.assignments.role)
      });
    } catch (err) {
      handleServerError(err, res, 'Erro ao cadastrar visitante na FUR.');
    }
  }

  app.post('/api/pnap/inmates/:inmateId/visitors', requirePnapAuth, handleRegisterVisitorOnFur);
  app.post('/api/pnap/visitors', requirePnapAuth, handleRegisterVisitorOnFur);

  async function handleUpdateVisitorStatusOnFur(req: AuthenticatedRequest, res: Response) {
    const user = req.pnapUser!;
    const visitorId = String(req.params.visitorId || '').trim();
    const inmateIdHint = String(req.params.inmateId || req.body?.inmateId || '').trim();
    try {
      const db = deps.getDb();
      let scopeInmate: Inmate | null = null;
      if (inmateIdHint) {
        const snap = await db.collection('pnap_inmates').doc(inmateIdHint).get();
        if (snap.exists) scopeInmate = snap.data() as Inmate;
      } else {
        const allSnap = await db.collection('pnap_inmates').get();
        for (const doc of allSnap.docs) {
          const data = doc.data() as Inmate;
          if ((data.visitors || []).some((v) => v.visitorId === visitorId)) {
            scopeInmate = data;
            break;
          }
        }
        if (!scopeInmate) {
          const legSnap = await db.collection('pnap_visitors').doc(visitorId).get();
          if (legSnap.exists) {
            const leg = legSnap.data() as VisitorRecord;
            const inmSnap = await db.collection('pnap_inmates').doc(leg.inmateId).get();
            if (inmSnap.exists) scopeInmate = inmSnap.data() as Inmate;
          }
        }
      }

      if (!scopeInmate) {
        res.status(404).json({ error: 'VISITOR_NOT_FOUND', message: 'Visitante não encontrado em nenhuma FUR.' });
        return;
      }

      if (
        !canManagePenalControl(
          user,
          scopeInmate.provinceId,
          scopeInmate.establishmentId,
          extractInmateSubUnit(scopeInmate)
        )
      ) {
        await logBlockedAttempt(
          req,
          user,
          'BLOCKED_VISITOR_STATUS_CHANGE',
          `pnap/inmates/${scopeInmate.inmateId}/visitors/${visitorId}`,
          'Tentativa não autorizada de suspender/autorizar visitante.'
        );
        res.status(403).json({ error: 'FORBIDDEN', message: 'Sem competência de Controlo Penal.' });
        return;
      }

      const result = await updateVisitorStatusTransactional(
        db,
        { user, ipAddress: extractClientIp(req) },
        visitorId,
        req.body?.status,
        req.body?.reason,
        scopeInmate.inmateId
      );
      res.status(200).json({
        success: true,
        visitor: result.visitor,
        inmate: redactInmateClinicalData(result.inmate, user.assignments.role)
      });
    } catch (err) {
      handleServerError(err, res, 'Erro ao atualizar estado do visitante.');
    }
  }

  app.patch(
    '/api/pnap/inmates/:inmateId/visitors/:visitorId/status',
    requirePnapAuth,
    handleUpdateVisitorStatusOnFur
  );
  app.patch(
    '/api/pnap/visitors/:visitorId/status',
    requirePnapAuth,
    handleUpdateVisitorStatusOnFur
  );

  app.get('/api/pnap/visits', requirePnapAuth, async (req: AuthenticatedRequest, res) => {
    const user = req.pnapUser!;
    const inmateId = typeof req.query.inmateId === 'string' ? req.query.inmateId.trim() : '';
    try {
      const db = deps.getDb();
      const visits = await listVisitsFromFurs(db, resolveReadScope(user, inmateId));
      res.status(200).json({ visits });
    } catch (err) {
      handleServerError(err, res, 'Erro ao listar histórico de visitas.');
    }
  });

  async function handleRegisterVisitOnFur(req: AuthenticatedRequest, res: Response) {
    const user = req.pnapUser!;
    const visitorId = String(req.body?.visitorId || '').trim();
    const inmateIdParam = String(req.params.inmateId || req.body?.inmateId || '').trim();
    try {
      const db = deps.getDb();
      let scopeInmate: Inmate | null = null;
      if (inmateIdParam) {
        const snap = await db.collection('pnap_inmates').doc(inmateIdParam).get();
        if (snap.exists) scopeInmate = snap.data() as Inmate;
      } else if (visitorId) {
        const allSnap = await db.collection('pnap_inmates').get();
        for (const doc of allSnap.docs) {
          const data = doc.data() as Inmate;
          if ((data.visitors || []).some((v) => v.visitorId === visitorId)) {
            scopeInmate = data;
            break;
          }
        }
        if (!scopeInmate) {
          const legSnap = await db.collection('pnap_visitors').doc(visitorId).get();
          if (legSnap.exists) {
            const leg = legSnap.data() as VisitorRecord;
            const inmSnap = await db.collection('pnap_inmates').doc(leg.inmateId).get();
            if (inmSnap.exists) scopeInmate = inmSnap.data() as Inmate;
          }
        }
      }

      if (!scopeInmate) {
        res.status(404).json({ error: 'VISITOR_NOT_FOUND', message: 'Visitante ou FUR não encontrado.' });
        return;
      }

      if (
        !canRegisterPhysicalMovement(
          user,
          scopeInmate.provinceId,
          scopeInmate.establishmentId,
          extractInmateSubUnit(scopeInmate)
        )
      ) {
        await logBlockedAttempt(
          req,
          user,
          'BLOCKED_VISIT_CHECKIN',
          `pnap/inmates/${scopeInmate.inmateId}/visits`,
          'Tentativa não autorizada de registo de visita na portaria.'
        );
        res.status(403).json({ error: 'FORBIDDEN', message: 'Sem competência de Portaria/Controlo.' });
        return;
      }

      const expectedVersion =
        req.body?.expectedVersion !== undefined ? Number(req.body.expectedVersion) : undefined;
      const result = await registerVisitCheckInTransactional(
        db,
        { user, ipAddress: extractClientIp(req) },
        {
          inmateId: scopeInmate.inmateId,
          visitorId,
          date: req.body?.date,
          timeSlot: req.body?.timeSlot,
          inspectionPassed: Boolean(req.body?.inspectionPassed),
          notes: req.body?.notes,
          expectedVersion
        }
      );
      res.status(201).json({
        success: true,
        visit: result.visit,
        embeddedVisit: result.embeddedVisit,
        inmate: redactInmateClinicalData(result.inmate, user.assignments.role)
      });
    } catch (err) {
      handleServerError(err, res, 'Erro ao registar entrada de visita.');
    }
  }

  app.post('/api/pnap/inmates/:inmateId/visits', requirePnapAuth, handleRegisterVisitOnFur);
  app.post('/api/pnap/visits', requirePnapAuth, handleRegisterVisitOnFur);

  async function handleRegisterVisitExitOnFur(req: AuthenticatedRequest, res: Response) {
    const user = req.pnapUser!;
    const visitId = String(req.params.visitId || '').trim();
    const inmateIdParam = String(req.params.inmateId || req.body?.inmateId || '').trim();
    if (!visitId) {
      res.status(400).json({ error: 'MISSING_VISIT_ID', message: 'ID da visita é obrigatório.' });
      return;
    }
    try {
      const db = deps.getDb();
      let scopeInmate: Inmate | null = null;
      if (inmateIdParam) {
        const snap = await db.collection('pnap_inmates').doc(inmateIdParam).get();
        if (snap.exists) scopeInmate = snap.data() as Inmate;
      } else {
        const provFilter =
          user.assignments.role === 'CENTRAL_ADMIN'
            ? null
            : user.assignments.assignedProvinceId;
        const snap = provFilter
          ? await db.collection('pnap_inmates').where('provinceId', '==', provFilter).get()
          : await db.collection('pnap_inmates').get();
        for (const doc of snap.docs) {
          const data = doc.data() as Inmate;
          if ((data.visits || []).some((v) => v.visitId === visitId)) {
            scopeInmate = data;
            break;
          }
        }
        if (!scopeInmate) {
          const legSnap = await db.collection('pnap_visits').doc(visitId).get();
          if (legSnap.exists) {
            const leg = legSnap.data() as VisitRecord;
            const inmSnap = await db.collection('pnap_inmates').doc(leg.inmateId).get();
            if (inmSnap.exists) scopeInmate = inmSnap.data() as Inmate;
          }
        }
      }

      if (!scopeInmate) {
        res.status(404).json({ error: 'VISIT_NOT_FOUND', message: 'Visita ou FUR não encontrada.' });
        return;
      }

      if (
        !canRegisterPhysicalMovement(
          user,
          scopeInmate.provinceId,
          scopeInmate.establishmentId,
          extractInmateSubUnit(scopeInmate)
        )
      ) {
        await logBlockedAttempt(
          req,
          user,
          'BLOCKED_VISIT_EXIT',
          `pnap/inmates/${scopeInmate.inmateId}/visits/${visitId}/exit`,
          'Tentativa não autorizada de registo de saída de visita na portaria.'
        );
        res.status(403).json({ error: 'FORBIDDEN', message: 'Sem competência de Portaria/Controlo.' });
        return;
      }

      const result = await registerVisitExitTransactional(
        db,
        { user, ipAddress: extractClientIp(req) },
        {
          inmateId: scopeInmate.inmateId,
          visitId,
          operationId: typeof req.body?.operationId === 'string' ? req.body.operationId : undefined,
          notes: typeof req.body?.notes === 'string' ? req.body.notes : undefined
        }
      );
      res.status(200).json({
        success: true,
        idempotentReplay: Boolean(result.idempotentReplay),
        visit: result.visit,
        embeddedVisit: result.embeddedVisit,
        inmate: redactInmateClinicalData(result.inmate, user.assignments.role)
      });
    } catch (err) {
      handleServerError(err, res, 'Erro ao registar saída de visitante.');
    }
  }

  app.post('/api/pnap/inmates/:inmateId/visits/:visitId/exit', requirePnapAuth, handleRegisterVisitExitOnFur);
  app.post('/api/pnap/visits/:visitId/exit', requirePnapAuth, handleRegisterVisitExitOnFur);

  // --- CATÁLOGOS DINÂMICOS CONFIGURÁVEIS ---
  app.get('/api/pnap/catalogs', requirePnapAuth, async (_req: AuthenticatedRequest, res) => {
    try {
      const db = deps.getDb();
      const snap = await db.collection('pnap_catalogs').get();
      const catalogs = snap.docs.map((d) => d.data() as PnapCatalog);
      res.status(200).json({ catalogs });
    } catch (err) {
      handleServerError(err, res, 'Erro ao consultar catálogos configuráveis.');
    }
  });

  app.put(
    '/api/pnap/catalogs/:catalogId',
    requirePnapAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.pnapUser!;
      const catalogId = String(req.params.catalogId || '').trim();
      if (!canProvision(user)) {
        await logBlockedAttempt(
          req,
          user,
          'BLOCKED_CATALOG_UPDATE',
          `pnap/catalogs/${catalogId}`,
          'Tentativa não autorizada de edição de catálogo nacional.'
        );
        res.status(403).json({
          error: 'FORBIDDEN',
          message: 'Acesso Negado: Apenas CENTRAL_ADMIN gere os catálogos configuráveis.'
        });
        return;
      }
      try {
        const catalog = await upsertCatalogTransactional(
          deps.getDb(),
          { user, ipAddress: extractClientIp(req) },
          catalogId,
          {
            category: req.body?.category,
            items: req.body?.items
          }
        );
        res.status(200).json({ success: true, catalog });
      } catch (err) {
        handleServerError(err, res, 'Erro ao atualizar catálogo.');
      }
    }
  );

  // --- AUDITORIA IMUTÁVEL ---
  app.get('/api/pnap/audit-logs', requirePnapAuth, async (req: AuthenticatedRequest, res) => {
    const user = req.pnapUser!;
    if (!canViewAuditLogs(user)) {
      await logBlockedAttempt(
        req,
        user,
        'BLOCKED_AUDIT_LOGS_READ',
        'pnap/auditLogs',
        'Tentativa de leitura de logs de auditoria sem privilégio de Comando.'
      );
      res.status(403).json({
        error: 'FORBIDDEN',
        message: 'Acesso Negado: Apenas CENTRAL_ADMIN e PROVINCIAL_COMMAND acedem à auditoria.'
      });
      return;
    }

    try {
      const db = deps.getDb();
      const isGlobalAuditAccess =
        user.assignments.role === 'CENTRAL_ADMIN' ||
        (user.assignments.role === 'AUDITOR_INSPECTOR' &&
          user.assignments.assignedProvinceId === 'all');
      let snap;
      if (isGlobalAuditAccess) {
        snap = await db.collection('pnap_audit_logs').get();
      } else {
        snap = await db
          .collection('pnap_audit_logs')
          .where('userScopeProvince', '==', user.assignments.assignedProvinceId)
          .get();
      }

      const logs = snap.docs
        .map((d) => d.data() as AuditLogEvent)
        .sort((a, b) => b.timestamp.localeCompare(a.timestamp));

      res.status(200).json({ logs });
    } catch (err) {
      handleServerError(err, res, 'Erro ao consultar registos de auditoria.');
    }
  });

  // --- GEMINI API PROXY SEGURO ---
  const aiRateLimitMap = new Map<string, number[]>();
  const AI_RATE_LIMIT_WINDOW_MS = 60 * 1000;
  const AI_RATE_LIMIT_MAX_CALLS = 10;

  app.post('/api/ai/analyze', requirePnapAuth, async (req: AuthenticatedRequest, res) => {
    const user = req.pnapUser!;
    // Nota: rate-limit em memória é local à instância (não global entre instâncias do Render).
    // Usa req.ip (validado com trust proxy = 1) + uid do utilizador, sem confiar isoladamente em X-Forwarded-For.
    const verifiedClientIp = req.ip || req.socket?.remoteAddress || 'unknown';
    const userRateKey = `user:${user.uid}`;
    const ipRateKey = `ip:${verifiedClientIp}`;

    const nowMs = Date.now();
    if (aiRateLimitMap.size > 2000) {
      for (const [k, stamps] of aiRateLimitMap.entries()) {
        const alive = stamps.filter((t) => nowMs - t < AI_RATE_LIMIT_WINDOW_MS);
        if (alive.length === 0) aiRateLimitMap.delete(k);
        else aiRateLimitMap.set(k, alive);
      }
    }

    const recentUser = (aiRateLimitMap.get(userRateKey) || []).filter(
      (t) => nowMs - t < AI_RATE_LIMIT_WINDOW_MS
    );
    const recentIp = (aiRateLimitMap.get(ipRateKey) || []).filter(
      (t) => nowMs - t < AI_RATE_LIMIT_WINDOW_MS
    );
    const maxRecentCount = Math.max(recentUser.length, recentIp.length);
    if (maxRecentCount >= AI_RATE_LIMIT_MAX_CALLS) {
      const oldestStamp = Math.min(
        recentUser[0] ?? nowMs,
        recentIp[0] ?? nowMs
      );
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((AI_RATE_LIMIT_WINDOW_MS - (nowMs - oldestStamp)) / 1000)
      );
      res.setHeader('Retry-After', String(retryAfterSeconds));
      res.status(429).json({
        error: 'AI_RATE_LIMIT_EXCEEDED',
        retryAfterSeconds,
        message:
          'Limite de solicitações de IA excedido (rate-limit em memória é local à instância).'
      });
      return;
    }
    aiRateLimitMap.set(userRateKey, [...recentUser, nowMs]);
    aiRateLimitMap.set(ipRateKey, [...recentIp, nowMs]);

    const rawPrompt = req.body?.prompt;
    const rawContextSummary = req.body?.contextSummary;
    const requestedProvinceId = String(
      req.body?.provinceId || req.body?.provinceScope || ''
    ).trim();

    if (typeof rawPrompt !== 'string' || !rawPrompt.trim()) {
      res.status(400).json({ error: 'MISSING_PROMPT', message: 'O campo prompt é obrigatório.' });
      return;
    }
    const prompt = rawPrompt.trim();
    if (prompt.length > 4000) {
      res.status(400).json({
        error: 'AI_INPUT_TOO_LARGE',
        message: 'O prompt excede o limite máximo de 4000 caracteres.'
      });
      return;
    }

    if (rawContextSummary !== undefined && typeof rawContextSummary !== 'string') {
      res.status(400).json({
        error: 'INVALID_CONTEXT_SUMMARY',
        message: 'O campo contextSummary deve ser textual.'
      });
      return;
    }
    const contextSummary = typeof rawContextSummary === 'string' ? rawContextSummary.trim() : '';
    if (contextSummary.length > 8000) {
      res.status(400).json({
        error: 'AI_CONTEXT_TOO_LARGE',
        message: 'O contexto excede o limite máximo de 8000 caracteres.'
      });
      return;
    }

    const isGlobalAiScope =
      user.assignments.role === 'CENTRAL_ADMIN' ||
      (user.assignments.role === 'AUDITOR_INSPECTOR' &&
        user.assignments.assignedProvinceId === 'all');

    if (requestedProvinceId && !canOperateProvince(user, requestedProvinceId)) {
      await logBlockedAttempt(
        req,
        user,
        'BLOCKED_AI_CROSS_PROVINCE_ANALYSIS',
        `pnap/ai/${requestedProvinceId}`,
        `Tentativa bloqueada de análise Gemini para província não autorizada (${requestedProvinceId.toUpperCase()}).`
      );
      res.status(403).json({
        error: 'FORBIDDEN',
        message: `Acesso Negado: Sem autorização para análise operacional em ${requestedProvinceId.toUpperCase()}.`
      });
      return;
    }

    if (!requestedProvinceId && !isGlobalAiScope && !canOperateProvince(user, user.assignments.assignedProvinceId)) {
      await logBlockedAttempt(
        req,
        user,
        'BLOCKED_AI_INVALID_SCOPE',
        `pnap/ai/${user.assignments.assignedProvinceId}`,
        'Tentativa bloqueada de análise Gemini com escopo provincial inválido.'
      );
      res.status(403).json({
        error: 'FORBIDDEN',
        message: 'Acesso Negado: Sem autorização provincial válida para análise operacional.'
      });
      return;
    }

    const provinceScope =
      requestedProvinceId ||
      (isGlobalAiScope ? 'NACIONAL (21 Províncias)' : user.assignments.assignedProvinceId);

    try {
      const result = await deps.generateAiBrief({
        prompt,
        provinceScope,
        ...(contextSummary ? { contextSummary } : {})
      });

      await deps.writeAuditLog({
        userId: user.uid,
        userName: user.profile.fullName,
        userRole: user.assignments.role,
        userScopeProvince: isGlobalAiScope
          ? 'CENTRAL_GLOBAL'
          : user.assignments.assignedProvinceId,
        action: 'GEMINI_OPERATIONAL_ANALYSIS',
        targetResource: `pnap/ai/${provinceScope}`,
        details: `Consulta Gemini (${result.model}) executada no âmbito ${provinceScope}.`,
        ipAddress: verifiedClientIp,
        jurisdictionStatus: 'AUTHORIZED'
      });

      res.status(200).json({
        success: true,
        model: result.model,
        provinceScope,
        analysis: result.text,
        text: result.text
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : '';
      if (message === 'GEMINI_API_KEY_NOT_CONFIGURED') {
        res.status(503).json({
          error: 'GEMINI_API_KEY_NOT_CONFIGURED',
          message: 'GEMINI_API_KEY não configurada no ambiente do servidor.'
        });
        return;
      }
      if (message.startsWith('GEMINI_VALIDATION_ERROR')) {
        res.status(400).json({
          error: 'AI_ANALYSIS_VALIDATION_ERROR',
          message: message.replace(/^GEMINI_VALIDATION_ERROR:\s*/, '')
        });
        return;
      }
      if (message.startsWith('GEMINI_QUOTA_EXCEEDED')) {
        res.status(429).json({
          error: 'AI_QUOTA_EXCEEDED',
          message: message.replace(/^GEMINI_QUOTA_EXCEEDED:\s*/, '')
        });
        return;
      }
      if (message.startsWith('GEMINI_TIMEOUT')) {
        res.status(504).json({
          error: 'AI_TIMEOUT',
          message: message.replace(/^GEMINI_TIMEOUT:\s*/, '')
        });
        return;
      }
      if (
        message.startsWith('GEMINI_AUTH_ERROR') ||
        message.startsWith('GEMINI_UNAVAILABLE') ||
        message.startsWith('GEMINI_API_ERROR')
      ) {
        res.status(502).json({
          error: 'AI_ANALYSIS_FAILED',
          message: message.replace(/^(GEMINI_[A-Z_]+:\s*)/, '')
        });
        return;
      }
      handleServerError(err, res, 'Falha ao processar análise no serviço Gemini.');
    }
  });

  // Tratamento global de erros (inclui CORS rejeitado e JSON inválido)
  app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof Error && err.message === 'CORS_ORIGIN_NOT_ALLOWED') {
      logStructured('warn', 'http_cors_rejected', { method: req.method, path: req.path });
      res.status(403).json({
        error: 'CORS_ORIGIN_NOT_ALLOWED',
        message: 'Origem não autorizada pela política CORS do PNAP.'
      });
      return;
    }
    if (err instanceof SyntaxError && 'body' in err) {
      logStructured('warn', 'http_invalid_json', { method: req.method, path: req.path });
      res.status(400).json({
        error: 'INVALID_JSON',
        message: 'Payload JSON inválido.'
      });
      return;
    }
    logStructured('error', 'http_unhandled_error', {
      method: req.method,
      path: req.path,
      error: err instanceof Error ? err : { message: String(err) }
    });
    res.status(500).json({
      error: 'INTERNAL_SERVER_ERROR',
      message: 'Erro interno no servidor PNAP.'
    });
  });

  return app;
}

const INITIAL_CENTRAL_ADMIN_UID = 'uDz6c9H0ZFdDRpR6qljJPDgonAv1';
const INITIAL_CENTRAL_ADMIN_EMAIL = '3silajaneiro@gmail.com';

export async function ensureInitialCentralAdminBootstrapped(dbOverride?: Firestore): Promise<{
  skipped?: boolean;
  userCreated: boolean;
  adminCreated: boolean;
  error?: string;
}> {
  try {
    if (!dbOverride && !getFirebaseAdminEnvStatus().configured) {
      logStructured('info', 'bootstrap_skipped', {
        reason: 'FIREBASE_ADMIN_NOT_CONFIGURED'
      });
      return { skipped: true, userCreated: false, adminCreated: false };
    }

    const db = dbOverride ?? getFirebaseAdminServices().db;
    const userRef = db.collection('pnap_users').doc(INITIAL_CENTRAL_ADMIN_UID);
    const adminRef = db.collection('pnap_admins').doc(INITIAL_CENTRAL_ADMIN_UID);

    const [userSnap, adminSnap] = await Promise.all([userRef.get(), adminRef.get()]);

    let userCreated = false;
    let adminCreated = false;

    if (!userSnap.exists) {
      const initialUserDoc: PnapUser = {
        uid: INITIAL_CENTRAL_ADMIN_UID,
        profile: {
          uid: INITIAL_CENTRAL_ADMIN_UID,
          fullName: 'Administrador Central PNAP',
          email: INITIAL_CENTRAL_ADMIN_EMAIL,
          status: 'active',
          badgeNumber: 'PNAP-ADMIN',
          rank: 'Direção Geral',
          phone: ''
        },
        assignments: {
          role: 'CENTRAL_ADMIN',
          assignedProvinceId: 'all',
          permissions: []
        }
      };
      await userRef.set(initialUserDoc);
      userCreated = true;
    }

    if (!adminSnap.exists) {
      await adminRef.set({
        uid: INITIAL_CENTRAL_ADMIN_UID,
        email: INITIAL_CENTRAL_ADMIN_EMAIL,
        role: 'CENTRAL_ADMIN',
        createdAt: FieldValue.serverTimestamp()
      });
      adminCreated = true;
    }

    if (userCreated || adminCreated) {
      logStructured('info', 'bootstrap_central_admin_ready', {
        pnapUsers: userCreated ? 'created' : 'existing',
        pnapAdmins: adminCreated ? 'created' : 'existing'
      });
    }

    return { userCreated, adminCreated };
  } catch (err) {
    const reason = sanitizeErrorMessage(err instanceof Error ? err.message : 'BOOTSTRAP_FAILED');
    logStructured('warn', 'bootstrap_failed', { reason });
    return { userCreated: false, adminCreated: false, error: reason };
  }
}

const isMainModule =
  typeof process.argv[1] === 'string' &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMainModule) {
  const port = Number(process.env.PORT) || 3001;
  const app = createApp();
  app.listen(port, '0.0.0.0', () => {
    logStructured('info', 'server_listening', { port, rdpa: 'RDPA 2024 · 21 Províncias' });
    void ensureInitialCentralAdminBootstrapped();
  });
}

export { RDPA_2024_PROVINCES };
