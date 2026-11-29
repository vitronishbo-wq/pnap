import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import type { Firestore } from 'firebase-admin/firestore';
import { pathToFileURL } from 'node:url';
import type {
  AdmissionIntakeProperty,
  AdmissionRecord,
  AuditLogEvent,
  EscortRiskLevel,
  EstablishmentProfile,
  ExitModality,
  ExternalConductionEquipment,
  ExternalConductionRecord,
  ExternalConductionType,
  ExternalConductionVehicle,
  Inmate,
  JudicialProcess,
  MovementRecord,
  NationalInmateIndexItem,
  PnapCatalog,
  PnapUser,
  ProvinceId,
  ProvinceStatistics,
  ReleaseRecord,
  TransferModality,
  TransferRecord,
  VisitRecord,
  VisitorRecord
} from './src/types/pnap';
import {
  checkFirestoreConnection,
  getFirebaseAdminEnvStatus,
  getFirebaseAdminServices
} from './server/firebaseAdmin';
import {
  RDPA_2024_PROVINCES,
  canAccessClinicalRecords,
  canAuthorizePhysicalTransfer,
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
  attestDeathMedicalTransactional,
  authorizeExternalConductionTransactional,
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
  recaptureInmateTransactional,
  receiveTransferTransactional,
  recordAdmissionMedicalExam72hTransactional,
  recordAdmissionPsychologyOrRehabTransactional,
  registerCumuloJuridicoTransactional,
  registerExitTransactional,
  registerExternalConductionEscapeTransactional,
  registerHospitalGuardShiftTransactional,
  registerOriginReturnAdmissionTransactional,
  registerTemporaryMovementTransactional,
  registerTransferIncidentTransactional,
  relocateInmateCellTransactional,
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
  listHealthRecords,
  listVisitorsFromFurs,
  listVisitsFromFurs,
  recordClinicalEvaluationTransactional,
  redactInmateClinicalData,
  registerIncidentAndSanctionTransactional,
  registerVisitCheckInTransactional,
  registerVisitorTransactional,
  updateRehabilitationTransactional,
  updateVisitorStatusTransactional,
  upsertCatalogTransactional
} from './server/sectoralModules';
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
    async getPnapUserByUid(uid: string): Promise<PnapUser | null> {
      const snap = await getDb().collection('pnap_users').doc(uid).get();
      if (!snap.exists) return null;
      return snap.data() as PnapUser;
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

function handleServerError(err: unknown, res: Response, fallbackMessage: string) {
  if (err instanceof StateMachineError) {
    res.status(err.statusCode).json({
      error: err.code,
      message: err.message,
      ...(err.details ? { details: err.details } : {})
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
        recentAuthValid: isRecentAuthentication(decoded)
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

      if (verificationMethod === 'WEBAUTHN_PASSKEY' && !credentialId) {
        res.status(400).json({
          error: 'MISSING_WEBAUTHN_CREDENTIAL',
          message: 'Credencial de passkey individual não fornecida.'
        });
        return;
      }

      if (verificationMethod === 'FIREBASE_MFA' && !hasFirebaseMfaClaim(decoded)) {
        res.status(403).json({
          error: 'MFA_CLAIM_REQUIRED',
          message: 'A sessão atual não contém segundo factor MFA validado pelo Firebase.'
        });
        return;
      }

      if (verificationMethod === 'REAUTH_GOOGLE' && !isRecentAuthentication(decoded)) {
        res.status(401).json({
          error: 'RECENT_REAUTH_REQUIRED',
          message: 'Confirme novamente a conta Google institucional para completar a segunda verificação.'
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
        details: `Acesso ao Painel Administrativo concedido a ${decoded.email} via ${verificationMethod}.`,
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
        db.collection('pnap_audit_logs').get()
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
      const users = usersSnap.docs.map((d) => d.data() as PnapUser);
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

      const pnapUserDoc: PnapUser = {
        uid: targetUid,
        profile: {
          uid: targetUid,
          fullName,
          badgeNumber,
          rank,
          phone,
          email,
          status: 'active'
        },
        assignments: {
          role,
          assignedProvinceId,
          ...(assignedEstablishmentId ? { assignedEstablishmentId } : {}),
          permissions: Array.isArray(req.body?.permissions) ? req.body.permissions : []
        }
      };

      await db.collection('pnap_users').doc(targetUid).set(pnapUserDoc);

      await deps.writeAuditLog({
        userId: user.uid,
        userName: user.profile.fullName,
        userRole: user.assignments.role,
        userScopeProvince: 'CENTRAL_GLOBAL',
        action: 'ADMIN_USER_PROVISIONED',
        targetResource: `pnap/users/${targetUid}`,
        details: `Utilizador ${fullName} (${email}) atribuído com perfil ${role} · ${assignedProvinceId}.`,
        ipAddress: extractClientIp(req),
        jurisdictionStatus: 'AUTHORIZED'
      });

      res.status(200).json({ success: true, user: pnapUserDoc });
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
        details: `Estado da conta ${existing.profile?.email || targetUid} alterado para ${nextStatus}.`,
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

        let establishments = snap.docs.map((doc) => doc.data() as EstablishmentProfile);
        if (
          user.assignments.role !== 'CENTRAL_ADMIN' &&
          user.assignments.role !== 'PROVINCIAL_COMMAND' &&
          user.assignments.role !== 'AUDITOR_INSPECTOR' &&
          user.assignments.assignedEstablishmentId
        ) {
          establishments = establishments.filter(
            (e) => e.establishmentId === user.assignments.assignedEstablishmentId
          );
        }

        res.status(200).json({ provinceId, establishments });
      } catch (err) {
        handleServerError(err, res, 'Erro ao consultar estabelecimentos prisionais.');
      }
    }
  );

  app.post('/api/pnap/establishments/draft', requirePnapAuth, async (req: AuthenticatedRequest, res) => {
    const user = req.pnapUser!;
    const body = req.body as Partial<EstablishmentProfile> | undefined;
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
        const estRef = db.collection('pnap_establishments').doc(establishmentId);
        const estSnap = await estRef.get();

        if (!estSnap.exists) {
          res.status(404).json({
            error: 'ESTABLISHMENT_NOT_FOUND',
            message: 'Estabelecimento prisional não encontrado.'
          });
          return;
        }

        const existingEst = estSnap.data() as EstablishmentProfile;
        if (existingEst.provinceId !== provinceId) {
          res.status(400).json({
            error: 'PROVINCE_MISMATCH',
            message: 'Estabelecimento não pertence à província indicada.'
          });
          return;
        }

        const validation = validateEstablishmentForHomologation(existingEst, decreeNumber);
        if (!validation.valid) {
          res.status(400).json({
            error: 'HOMOLOGATION_VALIDATION_FAILED',
            message: validation.message
          });
          return;
        }

        const homologated: EstablishmentProfile = {
          ...validation.normalized,
          provisioningStatus: 'HOMOLOGATED',
          homologatedAt: new Date().toISOString(),
          homologatedBy: `${user.profile.fullName} (${user.profile.rank})`,
          homologationDecreeNumber: decreeNumber.trim()
        };

        await estRef.set(homologated);

        // Recalcular estatísticas provinciais a partir de todos os estabelecimentos homologados da província
        const provEstSnap = await db
          .collection('pnap_establishments')
          .where('provinceId', '==', provinceId)
          .get();

        const homologatedList = provEstSnap.docs
          .map((d) => d.data() as EstablishmentProfile)
          .filter((e) => e.provisioningStatus === 'HOMOLOGATED');

        const totalCap = homologatedList.reduce((sum, e) => sum + (Number(e.totalCapacity) || 0), 0);
        const totalActive = homologatedList.reduce(
          (sum, e) => sum + (Number(e.activeInmatesCount) || 0),
          0
        );

        const statsRef = db.collection('pnap_province_stats').doc(provinceId);
        const prevStatsSnap = await statsRef.get();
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
        await statsRef.set(updatedStats);

        await deps.writeAuditLog({
          userId: user.uid,
          userName: user.profile.fullName,
          userRole: user.assignments.role,
          userScopeProvince: 'CENTRAL_GLOBAL',
          action: 'ESTABLISHMENT_HOMOLOGATED',
          targetResource: `pnap/provinces/${provinceId}/establishments/${establishmentId}`,
          details: `HOMOLOGAÇÃO OFICIAL: ${homologated.name} (${provinceId.toUpperCase()}) ativado com ${homologated.totalCapacity} vagas. Despacho: ${homologated.homologationDecreeNumber}.`,
          ipAddress: extractClientIp(req),
          jurisdictionStatus: 'AUTHORIZED'
        });

        res.status(200).json({
          success: true,
          message: `${homologated.name} homologado em ${provinceId.toUpperCase()} (${homologated.totalCapacity} vagas).`,
          establishment: homologated,
          provinceStats: updatedStats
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

      const searched = await searchNationalIndexInFirestore(db, {
        q,
        category,
        custodyScope,
        provinceId: (queryProvince || '') as ProvinceId | '' | 'all',
        preferredProvinceId,
        limit
      });

      const isCrossProvince =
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
          details: `Consulta federada ao Índice Nacional${q ? ` (termo "${q}")` : ''} por utilizador de ${user.assignments.assignedProvinceId.toUpperCase()}.`,
          ipAddress: extractClientIp(req),
          jurisdictionStatus: 'CROSS_PROVINCE_QUERY'
        });
      }

      res.status(200).json({
        query: q,
        total: searched.total,
        results: searched.results,
        items: searched.results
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
            : canOperateEstablishment(user, inmate.provinceId, inmate.establishmentId);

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

        let inmates = snap.docs.map((d) => d.data() as Inmate);
        if (
          user.assignments.role !== 'CENTRAL_ADMIN' &&
          user.assignments.role !== 'PROVINCIAL_COMMAND' &&
          user.assignments.role !== 'AUDITOR_INSPECTOR' &&
          user.assignments.assignedEstablishmentId
        ) {
          inmates = inmates.filter(
            (inm) => inm.establishmentId === user.assignments.assignedEstablishmentId
          );
        }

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
      const result = await admitInmateTransactional(
        deps.getDb(),
        { user, ipAddress: extractClientIp(req) },
        inmatePayload
      );
      res.status(201).json({
        success: true,
        inmate: redactInmateClinicalData(result.inmate, user.assignments.role),
        admission: redactAdmissionForViewer(result.admission, user.assignments.role),
        process: result.process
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
      const result = await registerOriginReturnAdmissionTransactional(
        deps.getDb(),
        { user, ipAddress: extractClientIp(req) },
        { ...(req.body || {}), provinceId, establishmentId }
      );
      res.status(201).json({ success: true, admission: result.admission });
    } catch (err) {
      handleServerError(err, res, 'Erro ao registar devolução à procedência.');
    }
  });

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

      if (!resolvedPerm.allowed) {
        await logBlockedAttempt(
          req,
          user,
          'BLOCKED_INMATE_EXIT_ATTEMPT',
          `pnap/provinces/${inmate.provinceId}/establishments/${inmate.establishmentId}/inmates/${inmateId}`,
          `Tentativa bloqueada de saída (${modality}) para ${inmate.profile.fullName}: ${resolvedPerm.reason}`
        );
        res.status(403).json({
          error: 'FORBIDDEN',
          message: `Acesso Negado: ${resolvedPerm.reason}`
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
        inmate: result.inmate,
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
      const { exitChecklist, delegatedByDirectorRef, chainNextProcess, notes } = req.body || {};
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
        if (!perm.allowed) {
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_RELEASE_SIGN_ATTEMPT',
            `pnap/releases/${releaseId}/sign-guide`,
            perm.reason
          );
          res.status(403).json({ error: 'FORBIDDEN', message: `Acesso Negado: ${perm.reason}` });
          return;
        }

        const result = await signAndExecuteReleaseTransactional(
          db,
          { user, ipAddress: extractClientIp(req) },
          releaseId,
          {
            exitChecklist,
            delegatedByDirectorRef,
            chainNextProcess: Boolean(chainNextProcess),
            notes
          }
        );
        res.status(200).json({
          success: true,
          message: `Guia assinada (${result.record.releaseGuideNumber || result.record.workflowStage}): ${result.inmate.profile.fullName}.`,
          record: result.record,
          inmate: result.inmate,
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
        if (!perm.allowed) {
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_ESCAPE_HOMOLOGATION_ATTEMPT',
            `pnap/releases/${releaseId}/homologate-escape`,
            perm.reason
          );
          res.status(403).json({ error: 'FORBIDDEN', message: `Acesso Negado: ${perm.reason}` });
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
        if (!perm.allowed) {
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_DEATH_MEDICAL_ATTESTATION',
            `pnap/releases/${releaseId}/death-attestation`,
            perm.reason
          );
          res.status(403).json({ error: 'FORBIDDEN', message: `Acesso Negado: ${perm.reason}` });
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
        if (!perm.allowed) {
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_DEATH_COMMUNICATIONS_FINALIZATION',
            `pnap/releases/${releaseId}/death-communications`,
            perm.reason
          );
          res.status(403).json({ error: 'FORBIDDEN', message: `Acesso Negado: ${perm.reason}` });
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
          inmate: result.inmate,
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
        if (!canManagePenalControl(user, targetInmate.provinceId, targetInmate.establishmentId)) {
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
          inmate: result.inmate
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
            ? canOperateProvince(user, inmate.provinceId)
            : canOperateEstablishment(user, inmate.provinceId, inmate.establishmentId);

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
        if (!canManagePenalControl(user, inmate.provinceId, inmate.establishmentId)) {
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
        res.status(201).json({ success: true, ...result });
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
        if (!canManagePenalControl(user, inmate.provinceId, inmate.establishmentId)) {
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
        res.status(200).json({ success: true, ...result });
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
        if (!canManagePenalControl(user, inmate.provinceId, inmate.establishmentId)) {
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
        res.status(200).json({ success: true, ...result });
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
        if (!canManagePenalControl(user, inmate.provinceId, inmate.establishmentId)) {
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
        res.status(200).json({ success: true, ...result });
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
        if (!canManagePenalControl(user, inmate.provinceId, inmate.establishmentId)) {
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
        res.status(201).json({ success: true, ...result });
      } catch (err) {
        handleServerError(err, res, 'Erro ao registar cúmulo jurídico.');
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
      if (!perm.allowed) {
        await logBlockedAttempt(
          req,
          user,
          'BLOCKED_PHYSICAL_TRANSFER_ATTEMPT',
          `pnap/transfers/${inmateId}`,
          perm.reason
        );
        res.status(403).json({ error: 'FORBIDDEN', message: `Acesso Negado: ${perm.reason}` });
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

      res.status(201).json({ success: true, record: result.transfer, ...result });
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
        if (!perm.allowed) {
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_TRANSFER_APPROVAL',
            `pnap/transfers/${transferId}/approve`,
            perm.reason
          );
          res.status(403).json({ error: 'FORBIDDEN', message: `Acesso Negado: ${perm.reason}` });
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
        res.status(200).json({ success: true, ...result });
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
        if (!perm.allowed) {
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_GUIA_MARCHA_EMISSION',
            `pnap/transfers/${transferId}/marching-order`,
            perm.reason
          );
          res.status(403).json({ error: 'FORBIDDEN', message: `Acesso Negado: ${perm.reason}` });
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
        res.status(200).json({ success: true, ...result });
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
        if (!perm.allowed) {
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_TRANSFER_PHYSICAL_EXIT',
            `pnap/transfers/${transferId}/physical-exit`,
            perm.reason
          );
          res.status(403).json({ error: 'FORBIDDEN', message: `Acesso Negado: ${perm.reason}` });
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
        res.status(200).json({ success: true, ...result });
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
        res.status(201).json({ success: true, ...result });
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
        if (!canManagePenalControl(user, inmate.provinceId, inmate.establishmentId)) {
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

        res.status(200).json({ success: true, ...result });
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

        res.status(200).json({ success: true, ...result });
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
        res.status(200).json({ success: true, ...result });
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
        if (!perm.allowed) {
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_PASS_OVERDUE_FLAG',
            `pnap/inmates/${inmateId}/extrapenal-pass/overdue`,
            `Tentativa bloqueada de marcar não regresso de passe extrapenal: ${perm.reason}`
          );
          res.status(403).json({
            error: 'FORBIDDEN',
            message: perm.reason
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
        res.status(200).json({ success: true, ...result });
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
        if (!perm.allowed) {
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_EXIT_LICENSE_DIRECTOR_DECISION',
            `pnap/inmates/${inmateId}/extrapenal-pass/approve-pending`,
            `Tentativa bloqueada de despacho de licença de saída: ${perm.reason}`
          );
          res.status(403).json({
            error: 'FORBIDDEN',
            message: perm.reason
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
          ...result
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
        if (!perm.allowed) {
          await logBlockedAttempt(
            req,
            user,
            'BLOCKED_EXIT_LICENSE_REVOCATION',
            `pnap/inmates/${inmateId}/extrapenal-pass/revoke-to-escape`,
            `Tentativa bloqueada de revogar licença para evasão: ${perm.reason}`
          );
          res.status(403).json({
            error: 'FORBIDDEN',
            message: perm.reason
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
          ...result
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
        : user.assignments.assignedProvinceId;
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
        res.status(200).json({ success: true, ...result });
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
            ? canOperateProvince(user, inmate.provinceId)
            : canOperateEstablishment(user, inmate.provinceId, inmate.establishmentId);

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
        if (!canRegisterPhysicalMovement(user, inmate.provinceId, inmate.establishmentId)) {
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

        res.status(200).json({ success: true, ...result });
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
          !canRegisterPhysicalMovement(user, inmate.provinceId, inmate.establishmentId) &&
          !canManageRehabilitation(user, inmate.provinceId, inmate.establishmentId)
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
        const authorizedBase =
          canRegisterPhysicalMovement(user, inmate.provinceId, inmate.establishmentId) ||
          canManageRehabilitation(user, inmate.provinceId, inmate.establishmentId) ||
          canManagePenalControl(user, inmate.provinceId, inmate.establishmentId);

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
        if (!canAccessClinicalRecords(user, inmate.provinceId, inmate.establishmentId)) {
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
        if (!canAccessClinicalRecords(user, inmate.provinceId, inmate.establishmentId)) {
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
        if (!canManageRehabilitation(user, inmate.provinceId, inmate.establishmentId)) {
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
        const authorized =
          source === 'VISITA'
            ? canRegisterPhysicalMovement(user, inmate.provinceId, inmate.establishmentId)
            : canManagePenalControl(user, inmate.provinceId, inmate.establishmentId);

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
      establishmentId: establishmentScoped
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
      if (!canRegisterPhysicalMovement(user, inmate.provinceId, inmate.establishmentId)) {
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
        !canManagePenalControl(user, scopeInmate.provinceId, scopeInmate.establishmentId)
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

      if (!canRegisterPhysicalMovement(user, scopeInmate.provinceId, scopeInmate.establishmentId)) {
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
  app.post('/api/ai/analyze', requirePnapAuth, async (req: AuthenticatedRequest, res) => {
    const user = req.pnapUser!;
    const prompt = String(req.body?.prompt || '').trim();
    const requestedProvinceId = String(req.body?.provinceId || '').trim();
    const contextSummary = typeof req.body?.contextSummary === 'string' ? req.body.contextSummary : '';

    if (!prompt) {
      res.status(400).json({ error: 'MISSING_PROMPT', message: 'O campo prompt é obrigatório.' });
      return;
    }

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

    const provinceScope =
      user.assignments.role === 'CENTRAL_ADMIN'
        ? requestedProvinceId || 'NACIONAL (21 Províncias)'
        : user.assignments.assignedProvinceId;

    try {
      const result = await deps.generateAiBrief({
        prompt,
        provinceScope,
        contextSummary
      });

      await deps.writeAuditLog({
        userId: user.uid,
        userName: user.profile.fullName,
        userRole: user.assignments.role,
        userScopeProvince:
          user.assignments.role === 'CENTRAL_ADMIN'
            ? 'CENTRAL_GLOBAL'
            : user.assignments.assignedProvinceId,
        action: 'GEMINI_OPERATIONAL_ANALYSIS',
        targetResource: `pnap/ai/${provinceScope}`,
        details: `Consulta Gemini (${result.model}) executada no âmbito ${provinceScope}.`,
        ipAddress: extractClientIp(req),
        jurisdictionStatus: 'AUTHORIZED'
      });

      res.status(200).json({
        model: result.model,
        provinceScope,
        analysis: result.text
      });
    } catch (err) {
      handleServerError(err, res, 'Falha ao processar análise no serviço Gemini.');
    }
  });

  // Tratamento global de erros (inclui CORS rejeitado e JSON inválido)
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof Error && err.message === 'CORS_ORIGIN_NOT_ALLOWED') {
      res.status(403).json({
        error: 'CORS_ORIGIN_NOT_ALLOWED',
        message: 'Origem não autorizada pela política CORS do PNAP.'
      });
      return;
    }
    if (err instanceof SyntaxError && 'body' in err) {
      res.status(400).json({
        error: 'INVALID_JSON',
        message: 'Payload JSON inválido.'
      });
      return;
    }
    res.status(500).json({
      error: 'INTERNAL_SERVER_ERROR',
      message: 'Erro interno no servidor PNAP.'
    });
  });

  return app;
}

const isMainModule =
  typeof process.argv[1] === 'string' &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMainModule) {
  const port = Number(process.env.PORT) || 3001;
  const app = createApp();
  app.listen(port, '0.0.0.0', () => {
    console.log(`[PNAP API] Servidor Express ativo na porta ${port} (RDPA 2024 · 21 Províncias)`);
  });
}

export { RDPA_2024_PROVINCES };
