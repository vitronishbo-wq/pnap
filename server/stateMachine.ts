import crypto from 'node:crypto';
import type { Firestore, Transaction } from 'firebase-admin/firestore';
import { sanitizeTextForLog } from './logger';
import type {
  AdmissionCourtRequestTask,
  AdmissionCycle,
  AdmissionCycleEntryReason,
  AdmissionIndividualPlan,
  AdmissionIntakeProperty,
  AdmissionMedicalTriage72h,
  AdmissionModality,
  AdmissionObservationAct,
  AdmissionPhysicalIntegrityCheck,
  AdmissionPropertyItem,
  AdmissionPsychologyInterview,
  AdmissionRecord,
  AdmissionRehabilitationIntake,
  AdmissionSpecialMedicalCondition,
  AdmissionStageHistoryEntry,
  AdmissionStateIssuance,
  AdmissionWorkflowStage,
  AdministrativeFieldStatus,
  AgeVerificationStatus,
  AllocationHistoryEntry,
  AuditLogEvent,
  Block,
  Cell,
  ConfidentialityAckStatus,
  CrimeFamilyCode,
  CustodyState,
  DeathApparentCause,
  DeathRecordData,
  DefinitiveBlockCode,
  DetentionInterval,
  DisciplinaryIsolationState,
  EscapeIncidentData,
  EscortRiskLevel,
  EstablishmentProfile,
  ExitChecklistData,
  ExitLicenseRequestData,
  ExitLicenseUsageRecord,
  ExitLicenseWorkflowStatus,
  ExitModality,
  ExternalConductionEquipment,
  ExternalConductionRecord,
  ExternalConductionType,
  ExternalConductionVehicle,
  ExtrapenalPassInfo,
  HealthRecord,
  HospitalGuardShiftEntry,
  IdDocumentType,
  IdentityLock,
  Inmate,
  InmatePrecheckResult,
  InternalMovementType,
  JudicialDecisionHistoryEntry,
  JudicialProcess,
  JudicialRecidivismStatus,
  JuvenileJurisdictionalReferralRecord,
  LcInstructionState,
  LegalStatus,
  LegalTransitionRecord,
  LegitimatingTitleStatus,
  MedidaCoacaoType,
  MovementRecord,
  MovementType,
  NationalInmateIndexItem,
  OperationIdempotencyLock,
  OperationIdempotencyType,
  ParecerReabilitacao,
  Pavilion,
  PenalClassificationStatus,
  PhysicalIntegrityStatus,
  PhysicalPlacementStatus,
  PnapUser,
  PrecheckRecommendedFlow,
  PreventiveSuspensionInterval,
  PrisonRegime,
  ProcessMilestoneTarget,
  ProcessPhaseStatus,
  ProcessRole,
  ProvinceId,
  ProvinceStatistics,
  PsychicStateClassification,
  RecaptureDocumentsBundle,
  RecaptureStructuredPayload,
  RegimeChangeHistoryEntry,
  RehabilitationCrimeFamilyBucket,
  ReleaseRecord,
  ReleaseStageHistoryEntry,
  ReleaseWorkflowStage,
  SentenceLiquidationRecalculation,
  SolicitacaoSaidaMedica,
  TransferBiographicBulletin,
  TransferCheckInVerification,
  TransferDeterminingAuthority,
  TransferEscortPlan,
  TransferLegalReason,
  TransferModality,
  TransferOriginCheckoutData,
  TransferRecord,
  TransferRouteIncident,
  TriagemEntradaSaude,
  UrgentCommunicationRecord,
  UserRole,
  WarrantEndorsementStatus,
  WarrantIssuerType
} from '../src/types/pnap';
import {
  canManagePenalControl,
  canOperateEstablishment,
  isValidProvinceId
} from './rbac';
import {
  buildIndexSearchText,
  normalizeCompactCode,
  normalizeSearchText
} from '../src/utils/inmateSearch';
import { allocateCellOrProvisional } from '../src/utils/cellAllocation';
import {
  OPERATIONAL_TEXT_LIMITS,
  buildAdmitInmatePayloadHash,
  buildJuvenileReferralPayloadHash,
  buildOriginReturnPayloadHash,
  buildResolvePendencyPayloadHash,
  redactInmateClinicalData,
  validateAndBuildOperationalHealthAlerts,
  validateOperationIdFormat,
  validateOperationalTextFields
} from '../src/utils/clinicalConfidentiality';
import { buildUnifiedMovementRecord } from '../src/utils/movementLedger';
import {
  ALTERNATIVE_ID_DOCUMENT_TYPES,
  buildUrgentCommunicationRecord,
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
  canRequestClinicalIsolation,
  canResolveAdmissionPendency,
  canSignObservationConclusionAct,
  computeSentenceMilestones,
  computeSla72hDeadline,
  computeSlaDaysDeadline,
  evaluateAdmissionAge,
  generateBoletimBiograficoNumber,
  generateCourtOficioNumber,
  generateEspolioReceiptNumber,
  generateIndividualPlanNumber,
  generateInternalIdCardNumber,
  generateLivroEntradaNumber,
  generateModelo12_17Number,
  generateModelo4ANumber,
  generateModelo4Number,
  generateObservationActNumber,
  generateProcessoIndividualNumber,
  generateReturnOriginOrderNumber,
  generateUniformAutoNumber,
  isForeignNationality,
  isValidIdDocumentType,
  isWarrantEndorsementApplicable,
  normalizeAdmissionModality,
  resolveDefinitiveBlockByCrimeFamily,
  validateAdmissionTitleByModality,
  validateMinimumAdmissionAge16
} from '../src/utils/admissionWorkflow';
import type { AdmissionPendencyItem } from '../src/types/pnap';
import {
  evaluateEscortAdvanceNoticeHours,
  generateDigitalSignatureHash,
  generateDispatchOrderNumber,
  generateGuiaMarchaNumber,
  isTransferApprovedStatus,
  isTransferOpenStatus
} from '../src/utils/transferWorkflow';
import {
  canAttestDeathMedical,
  canFinalizeDeathCommunications,
  canHomologateEscapeCommunication,
  canInstructLegalRelease,
  canRegisterEscapeAndAlert,
  canValidateAndSignReleaseGuide,
  detectOtherActiveProcesses,
  generateCaptureBulletinNumber,
  generateDeathNoticeNumber,
  generateFreedomCertNumber,
  generateInternalInquiryNumber,
  generateReleaseGuideNumber,
  hasValidDetentionTitle,
  isAutopsyMandatoryForDeath,
  validateChainReleaseLock,
  validateConditionalParoleEligibilityForExit,
  validateWarrantRequirementForRelease
} from '../src/utils/exitWorkflow';
import {
  canApproveExitLicenseAsDirector,
  canManageLicenseOverdueOrRevoke,
  canRequestExitLicense,
  generateExitLicenseGuideNumber,
  isExitLicenseOverdue,
  validateExitLicenseRequest
} from '../src/utils/exitLicenseWorkflow';
import {
  type FurEvent,
  PHYSICAL_CELL_HOLDING_STATES,
  ROSTER_EFFECTIVE_CUSTODY_STATES,
  evaluateFurTransition,
  toCanonicalFurStatus
} from '../src/utils/furStateMachine';
import {
  addDaysToIsoDate,
  buildRecaptureOfficialDocuments,
  calculatePenaltyLiquidationOnRecapture,
  resolveEscapeDateForInmate,
  validateExitLicenseReturnPayload,
  validateRecapturePayload
} from '../src/utils/returnRecaptureWorkflow';
import {
  DEFAULT_LC_OPERATIONAL_PREP_DAYS,
  NEXT_PHASE_BY_MILESTONE,
  computePreventiveDetentionEvaluation,
  computeRevokedParoleLiquidation,
  computeSentenceLiquidation,
  computeUniqueDetractionForProcesses,
  evaluateInmatePenalDeadlinesSummary,
  mergeCalendarIntervalsAndCountUniqueDays,
  normalizeIsoDateOnly,
  resolveEffectivePhaseStatus,
  validateAcrescimo4Meses,
  validateCumuloJuridico,
  validateEspecialComplexidade,
  validatePreventiveSuspensionInterval
} from '../src/utils/penalDeadlinesEngine';
import {
  DEFAULT_DISCIPLINARY_ISOLATION_DAYS,
  MAX_LEGAL_DISCIPLINARY_ISOLATION_DAYS,
  TRIAGE_SLA_DAYS,
  applyAtomicAllocationHistoryCloseAndOpen,
  evaluateRegimeChangeEligibility,
  evaluateTriage30dSla,
  moveInmateBetweenCellsAtomic,
  normalizePrisonRegime,
  resolvePavilionTipo,
  validateInternalCellCompatibility
} from '../src/utils/internalMovementEngine';
import {
  canAuthorizeObservationExtension,
  canProposeObservationExtension,
  mapCrimeFamilyCodeToRehabBucket,
  resolveTechnicalBlockRecommendation,
  validateCourtRequest15dInsistence
} from '../src/utils/rehabilitationWorkflow';
import {
  buildConductionFurSnapshot,
  canAuthorizeExternalConduction,
  canCreateExternalConduction,
  generateConductionGuideNumber,
  resolveCustodyStateOnConductionDepart,
  resolveMovementTypeOnConductionDepart,
  resolveMovementTypeOnConductionReturn,
  validateExternalConductionSubmission
} from '../src/utils/externalConductionEngine';
import {
  applyOperationalHealthFlagsToInmate,
  buildAutoTriagemEntrada72h,
  syncSolicitacaoSaidaWithConductionStatus
} from '../src/utils/healthWorkflow';
import { buildNationalIndexItemWithSearch } from './searchEngine';
import { classifyCrimeForParoleEligibility } from '../src/domain/penalEligibility';

export class StateMachineError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: Record<string, unknown>;

  constructor(
    statusCode: number,
    code: string,
    message: string,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = 'StateMachineError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export interface ActorContext {
  user: PnapUser;
  ipAddress: string;
}

export function normalizeIdSegment(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '');
}

export function normalizeCanonicalIdentityCode(value: string): string {
  return normalizeCompactCode(value).toUpperCase();
}

const PLACEHOLDER_BI_TOKENS = new Set([
  'PENDENTE',
  'ND',
  'SBI',
  'SEMBI',
  'NAODECLARADO',
  'NAO_DECLARADO',
  'SEMNUMERO',
  'SEM_NUMERO',
  'UNKNOWN'
]);

export function isMeaningfulBi(biNumber?: string): boolean {
  const cleanBi = normalizeCanonicalIdentityCode(biNumber || '');
  if (cleanBi.length < 4) return false;
  return !PLACEHOLDER_BI_TOKENS.has(cleanBi);
}

export function buildIdentityLockKey(biNumber?: string, matricula?: string): string {
  const cleanBi = normalizeCanonicalIdentityCode(biNumber || '');
  if (isMeaningfulBi(biNumber)) {
    return `bi-${cleanBi}`.slice(0, 120);
  }
  const cleanMat = normalizeIdSegment(matricula || '');
  return `mat-${cleanMat || 'unknown'}`.slice(0, 120);
}

export function buildCompactMatriculaLockKey(matricula?: string): string {
  const cleanMat = normalizeCanonicalIdentityCode(matricula || '');
  return `mat-${cleanMat || 'unknown'}`.slice(0, 120);
}

export function buildAlternativeDocLockKey(
  idDocumentType?: IdDocumentType | string,
  idDocumentNumber?: string
): string | null {
  if (
    !idDocumentType ||
    !(ALTERNATIVE_ID_DOCUMENT_TYPES as readonly string[]).includes(idDocumentType)
  ) {
    return null;
  }
  if (!isMeaningfulBi(idDocumentNumber)) {
    return null;
  }
  const cleanDoc = normalizeCanonicalIdentityCode(idDocumentNumber || '');
  return `doc-${idDocumentType}-${cleanDoc}`.slice(0, 120);
}

export function validateAndNormalizeOperationId(rawOpId: unknown): string {
  const validation = validateOperationIdFormat(rawOpId);
  if (!validation.ok) {
    throw new StateMachineError(400, validation.code, validation.message);
  }
  return validation.operationId;
}

export function buildDeterministicOperationHash(
  operationType: OperationIdempotencyType,
  authenticatedUid: string,
  normalizedOperationId: string
): string {
  const cleanUid = String(authenticatedUid || '').trim();
  const cleanOpId = validateAndNormalizeOperationId(normalizedOperationId);
  if (!cleanUid) {
    throw new StateMachineError(
      401,
      'UNAUTHORIZED',
      'Utilizador autenticado sem UID válido para chave determinística.'
    );
  }
  if (!cleanOpId) {
    throw new StateMachineError(
      400,
      'INVALID_OPERATION_ID',
      'operationId obrigatório para derivação da chave determinística.'
    );
  }
  const canonicalTuple = JSON.stringify([operationType, cleanUid, cleanOpId]);
  return crypto.createHash('sha256').update(canonicalTuple, 'utf8').digest('hex');
}

export function buildDeterministicOperationLockId(
  operationType: OperationIdempotencyType,
  authenticatedUid: string,
  normalizedOperationId: string
): { lockId: string; opHash: string; normalizedOperationId: string } {
  const cleanOpId = validateAndNormalizeOperationId(normalizedOperationId);
  const opHash = buildDeterministicOperationHash(operationType, authenticatedUid, cleanOpId);
  return {
    lockId: `op-${opHash}`,
    opHash,
    normalizedOperationId: cleanOpId
  };
}

export function resolveEffectiveCustodyState(inmate: Inmate): CustodyState {
  if (inmate.custodyState) {
    return inmate.custodyState;
  }
  switch (inmate.currentStatus) {
    case 'ATIVO':
      return 'ATIVO_NA_UNIDADE';
    case 'TRANSFERIDO':
      return 'EM_TRANSITO_TRANSFERENCIA';
    case 'LIBERTADO':
      return 'LIBERTADO';
    case 'EVADIDO':
      return 'EVADIDO';
    case 'FALECIDO':
      return 'FALECIDO';
    default:
      return 'ATIVO_NA_UNIDADE';
  }
}

export function mapCustodyStateToLegacyStatus(
  state: CustodyState
): Inmate['currentStatus'] {
  switch (state) {
    case 'ATIVO_NA_UNIDADE':
    case 'EM_DILIGENCIA_EXTERNA':
    case 'HOSPITALIZADO_EXTERNO':
    case 'EM_ATIVIDADE_PRODUTIVA_EXTERNA':
    case 'EM_PASSE_EXTRAPENAL':
    case 'NAO_RETORNADO_PASSE':
    case 'PRE_ADMISSAO':
      return 'ATIVO';
    case 'EM_TRANSITO_TRANSFERENCIA':
      return 'TRANSFERIDO';
    case 'LIBERTADO':
      return 'LIBERTADO';
    case 'EVADIDO':
      return 'EVADIDO';
    case 'FALECIDO':
      return 'FALECIDO';
  }
}

function assertFurTransition(
  currentCustody: CustodyState | null | undefined,
  event: FurEvent
): void {
  const evaluation = evaluateFurTransition(currentCustody, event);
  if (!evaluation.allowed) {
    throw new StateMachineError(
      409,
      'INVALID_FUR_TRANSITION',
      evaluation.reason || 'Transição inválida na State Machine da FUR.',
      {
        fromStatus: evaluation.fromStatus,
        event
      }
    );
  }
}

function closeOpenAdmissionCycles(
  cycles: AdmissionCycle[],
  closeReason: ExitModality | 'TRANSFERENCIA_DESPACHO',
  exitDate: string,
  exitDocumentNumber: string,
  nextStatus: AdmissionCycle['status'] = 'ENCERRADO'
): AdmissionCycle[] {
  return cycles.map((c) => {
    if (c.status === 'ATIVO' || c.status === 'SUSPENSO_PASSE' || c.status === 'INTERROMPIDO_EVASAO') {
      return {
        ...c,
        status: nextStatus,
        exitDate: exitDate || c.exitDate,
        exitReason: closeReason,
        exitDocumentNumber: exitDocumentNumber || c.exitDocumentNumber
      };
    }
    return c;
  });
}

function ensureLegacyCyclesSeeded(inmate: Inmate | null): AdmissionCycle[] {
  if (!inmate) return [];
  if (Array.isArray(inmate.admissionCycles) && inmate.admissionCycles.length > 0) {
    return [...inmate.admissionCycles];
  }
  const custody = resolveEffectiveCustodyState(inmate);
  const seedStatus: AdmissionCycle['status'] =
    custody === 'LIBERTADO' || custody === 'FALECIDO'
      ? 'ENCERRADO'
      : custody === 'EVADIDO'
      ? 'INTERROMPIDO_EVASAO'
      : custody === 'EM_PASSE_EXTRAPENAL'
      ? 'SUSPENSO_PASSE'
      : 'ATIVO';

  return [
    {
      cycleId: inmate.admission?.admissionId || `cyc-init-${inmate.inmateId}`,
      cycleNumber: 1,
      entryReason: 'PRIMEIRA_ADMISSAO',
      entryDate: inmate.admission?.admissionDate || inmate.updatedAt?.split('T')[0] || '2024-01-01',
      ...(inmate.lastExitDate ? { exitDate: inmate.lastExitDate } : {}),
      ...(inmate.lastExitModality ? { exitReason: inmate.lastExitModality } : {}),
      ...(inmate.lastExitDocumentNumber
        ? { exitDocumentNumber: inmate.lastExitDocumentNumber }
        : {}),
      provinceId: inmate.provinceId,
      establishmentId: inmate.establishmentId,
      processNumbers: inmate.admission?.processNumber ? [inmate.admission.processNumber] : [],
      status: seedStatus,
      registeredBy: inmate.admission?.intakeOfficer || 'Sistema PNAP'
    }
  ];
}

export function consolidateLegalStatus(
  processes: JudicialProcess[],
  fallbackStatus: Exclude<LegalStatus, 'EXTINTO'> = 'PREVENTIVO'
): { consolidatedLegalStatus: LegalStatus; activeProcessesCount: number } {
  const active = processes.filter((p) => p.isActive && p.legalStatus !== 'EXTINTO');
  if (active.length === 0) {
    return {
      consolidatedLegalStatus: processes.length > 0 ? 'EXTINTO' : fallbackStatus,
      activeProcessesCount: 0
    };
  }
  if (active.some((p) => p.legalStatus === 'TRANSITO_EM_JULGADO')) {
    return { consolidatedLegalStatus: 'TRANSITO_EM_JULGADO', activeProcessesCount: active.length };
  }
  if (active.some((p) => p.legalStatus === 'CONDENADO')) {
    return { consolidatedLegalStatus: 'CONDENADO', activeProcessesCount: active.length };
  }
  if (active.some((p) => p.legalStatus === 'RECORRENTE')) {
    return { consolidatedLegalStatus: 'RECORRENTE', activeProcessesCount: active.length };
  }
  if (active.some((p) => p.legalStatus === 'PREVENTIVO')) {
    return { consolidatedLegalStatus: 'PREVENTIVO', activeProcessesCount: active.length };
  }
  return { consolidatedLegalStatus: 'DETIDO', activeProcessesCount: active.length };
}

export function assertExpectedVersion(
  inmate: Inmate,
  expectedVersion?: number,
  options?: { required?: boolean }
): number {
  const currentVersion =
    typeof inmate.version === 'number' && Number.isInteger(inmate.version) && inmate.version >= 1
      ? inmate.version
      : 1;

  if (options?.required && expectedVersion === undefined) {
    throw new StateMachineError(
      409,
      'VERSION_CONFLICT',
      `Conflito de concorrência otimista: expectedVersion obrigatório para atualizar a Ficha Única (versão atual: ${currentVersion}).`,
      { currentVersion, expectedVersion }
    );
  }

  if (expectedVersion !== undefined) {
    if (!Number.isInteger(expectedVersion) || expectedVersion !== currentVersion) {
      throw new StateMachineError(
        409,
        'VERSION_CONFLICT',
        `Conflito de concorrência otimista: a Ficha Única foi atualizada para a versão ${currentVersion} (versão enviada: ${expectedVersion}). Recarregue os dados antes de repetir.`,
        { currentVersion, expectedVersion }
      );
    }
  }
  return currentVersion;
}

function emptyStats(provinceId: ProvinceId): ProvinceStatistics {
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

function addMonthsIso(baseDateStr: string, monthsToAdd: number, fallbackDate: string): string {
  const parsed = new Date(baseDateStr || fallbackDate);
  if (Number.isNaN(parsed.getTime())) return fallbackDate;
  parsed.setMonth(parsed.getMonth() + monthsToAdd);
  return parsed.toISOString().split('T')[0];
}

function uniqueId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function cleanUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => cleanUndefined(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const result: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (val !== undefined) {
        result[key] = cleanUndefined(val);
      }
    }
    return result as T;
  }
  return value;
}

function buildAuditRecord(
  actor: ActorContext,
  params: {
    action: string;
    targetResource: string;
    details: string;
    jurisdictionStatus?: AuditLogEvent['jurisdictionStatus'];
    previousState?: string;
    newState?: string;
    expectedVersion?: number;
    resultingVersion?: number;
    furId?: string;
    internamentoId?: string;
    epId?: string;
    fromStatus?: string;
    toStatus?: string;
    event?: string;
    docRef?: string;
  }
): AuditLogEvent {
  const fromStatus = params.fromStatus ?? params.previousState;
  const toStatus = params.toStatus ?? params.newState;
  return {
    eventId: uniqueId('evt'),
    timestamp: new Date().toISOString(),
    userId: actor.user.uid,
    userName: actor.user.profile.fullName,
    userRole: actor.user.assignments.role,
    userScopeProvince:
      actor.user.assignments.role === 'CENTRAL_ADMIN'
        ? 'CENTRAL_GLOBAL'
        : actor.user.assignments.assignedProvinceId,
    action: params.action,
    targetResource: params.targetResource,
    details: sanitizeTextForLog(params.details, 500),
    ipAddress: actor.ipAddress,
    jurisdictionStatus: params.jurisdictionStatus || 'AUTHORIZED',
    ...(params.previousState ? { previousState: params.previousState } : {}),
    ...(params.newState ? { newState: params.newState } : {}),
    ...(params.expectedVersion !== undefined ? { expectedVersion: params.expectedVersion } : {}),
    ...(params.resultingVersion !== undefined ? { resultingVersion: params.resultingVersion } : {}),
    ...(params.furId ? { furId: params.furId } : {}),
    ...(params.internamentoId ? { internamentoId: params.internamentoId } : {}),
    ...(params.epId ? { epId: params.epId } : {}),
    ...(fromStatus ? { fromStatus } : {}),
    ...(toStatus ? { toStatus } : {}),
    ...(params.event ? { event: params.event } : {}),
    actorUserId: actor.user.uid,
    ...(params.docRef ? { docRef: params.docRef } : {})
  };
}

function writeTxAuditLog(tx: Transaction, db: Firestore, record: AuditLogEvent): void {
  tx.set(db.collection('pnap_audit_logs').doc(record.eventId), cleanUndefined(record));
}

function allocateCellInEstablishment(
  est: EstablishmentProfile,
  params: {
    inmateId: string;
    gender: 'M' | 'F';
    dateOfBirth?: string;
    ageYears?: number | null;
    legalStatus?: LegalStatus;
    allocationType?: 'DEFINITIVA' | 'PROVISORIA';
    isInitialTriage?: boolean;
    provisionalLocationLabel?: string;
    provisionalReason?: string;
    preferredPavilionId?: string;
    preferredBlockId?: string;
    preferredCellId?: string;
    blockIfAlreadyOccupyingAnyCell?: boolean;
  }
): {
  updatedEst: EstablishmentProfile;
  pavilionId: string;
  pavilionName: string;
  blockId: string;
  cellId: string;
  cellCode: string;
  allocationType: 'DEFINITIVA' | 'PROVISORIA';
  physicalPlacementStatus: PhysicalPlacementStatus;
  pendingDefinitiveCell: boolean;
  physicalLocationLabel: string;
  provisionalLocationLabel?: string;
  provisionalReason?: string;
} {
  const result = allocateCellOrProvisional(est, params);
  if (!result.ok) {
    throw new StateMachineError(result.statusCode, result.code, result.message);
  }
  return {
    updatedEst: result.updatedEst,
    pavilionId: result.pavilionId,
    pavilionName: result.pavilionName,
    blockId: result.blockId,
    cellId: result.cellId,
    cellCode: result.cellCode,
    allocationType: result.allocationType,
    physicalPlacementStatus: result.physicalPlacementStatus,
    pendingDefinitiveCell: result.pendingDefinitiveCell,
    physicalLocationLabel: result.physicalLocationLabel,
    provisionalLocationLabel: result.provisionalLocationLabel,
    provisionalReason: result.provisionalReason
  };
}

function vacateCellOnlyInEstablishment(
  est: EstablishmentProfile,
  inmateId: string,
  cellId?: string
): EstablishmentProfile {
  const inmatePresentInTrackedCells =
    est.pavilions?.some((pav) =>
      (pav.blocks || []).some((blk) =>
        (blk.cells || []).some((cell) => Array.isArray(cell.inmateIds) && cell.inmateIds.includes(inmateId))
      )
    ) ?? false;

  const nextPavilions = est.pavilions?.map((pav) => ({
    ...pav,
    blocks: (pav.blocks || []).map((blk) => ({
      ...blk,
      cells: (blk.cells || []).map((cell) => {
        const ids = Array.isArray(cell.inmateIds) ? cell.inmateIds : [];
        const matchById = ids.includes(inmateId);
        const matchFallbackLegacy =
          !inmatePresentInTrackedCells && Boolean(cellId) && cell.cellId === cellId;
        if (matchById || matchFallbackLegacy) {
          return {
            ...cell,
            inmateIds: ids.filter((id) => id !== inmateId),
            currentOccupants: Math.max(0, Number(cell.currentOccupants ?? 0) - 1)
          };
        }
        return cell;
      })
    }))
  }));

  return {
    ...est,
    ...(nextPavilions ? { pavilions: nextPavilions } : {})
  };
}

function decrementEstablishmentActiveCountOnly(est: EstablishmentProfile): EstablishmentProfile {
  return {
    ...est,
    activeInmatesCount: Math.max(0, (Number(est.activeInmatesCount) || 0) - 1)
  };
}

function releaseCellInEstablishment(
  est: EstablishmentProfile,
  inmateId: string,
  cellId?: string
): EstablishmentProfile {
  return decrementEstablishmentActiveCountOnly(
    vacateCellOnlyInEstablishment(est, inmateId, cellId)
  );
}

type NationalInmateIndexRecord = NationalInmateIndexItem & {
  consolidatedLegalStatus?: LegalStatus;
};

function isPreventiveCategoryLegalStatus(status?: LegalStatus): boolean {
  return status === 'DETIDO' || status === 'PREVENTIVO' || status === 'RECORRENTE';
}

function isConvictedCategoryLegalStatus(status?: LegalStatus): boolean {
  return status === 'CONDENADO' || status === 'TRANSITO_EM_JULGADO';
}

function resolveEffectiveLegalStatusForStats(inmate: Inmate): LegalStatus {
  if (inmate.consolidatedLegalStatus && inmate.consolidatedLegalStatus !== 'EXTINTO') {
    return inmate.consolidatedLegalStatus;
  }
  return inmate.legal?.legalStatus || inmate.consolidatedLegalStatus || 'PREVENTIVO';
}

function resolveIndexLegacyLegalStatus(inmate: Inmate): Exclude<LegalStatus, 'EXTINTO'> {
  if (inmate.consolidatedLegalStatus && inmate.consolidatedLegalStatus !== 'EXTINTO') {
    return inmate.consolidatedLegalStatus;
  }
  return inmate.legal?.legalStatus || 'PREVENTIVO';
}

function buildUpdatedProvinceStatsOnDelta(
  prev: ProvinceStatistics,
  deltaActive: number,
  legalStatus: LegalStatus,
  gender: 'M' | 'F'
): ProvinceStatistics {
  const nextActive = Math.max(0, prev.activeInmates + deltaActive);
  const totalCap = prev.totalCapacity;
  const isPreventive = isPreventiveCategoryLegalStatus(legalStatus);
  const isConvicted = isConvictedCategoryLegalStatus(legalStatus);

  return {
    ...prev,
    activeInmates: nextActive,
    availableSpots: Math.max(0, totalCap - nextActive),
    occupancyRate: totalCap > 0 ? Number(((nextActive / totalCap) * 100).toFixed(1)) : 0,
    preventiveCount: isPreventive
      ? Math.max(0, prev.preventiveCount + deltaActive)
      : prev.preventiveCount,
    convictedCount: isConvicted
      ? Math.max(0, prev.convictedCount + deltaActive)
      : prev.convictedCount,
    maleCount: gender === 'M' ? Math.max(0, prev.maleCount + deltaActive) : prev.maleCount,
    femaleCount: gender === 'F' ? Math.max(0, prev.femaleCount + deltaActive) : prev.femaleCount
  };
}

function buildUpdatedProvinceStatsOnLegalChange(
  prev: ProvinceStatistics,
  previousStatus: LegalStatus,
  nextStatus: LegalStatus
): ProvinceStatistics | null {
  const prevIsPreventive = isPreventiveCategoryLegalStatus(previousStatus);
  const prevIsConvicted = isConvictedCategoryLegalStatus(previousStatus);
  const nextIsPreventive = isPreventiveCategoryLegalStatus(nextStatus);
  const nextIsConvicted = isConvictedCategoryLegalStatus(nextStatus);

  if (prevIsPreventive === nextIsPreventive && prevIsConvicted === nextIsConvicted) {
    return null;
  }

  const preventiveDelta = (nextIsPreventive ? 1 : 0) - (prevIsPreventive ? 1 : 0);
  const convictedDelta = (nextIsConvicted ? 1 : 0) - (prevIsConvicted ? 1 : 0);

  return {
    ...prev,
    preventiveCount: Math.max(0, prev.preventiveCount + preventiveDelta),
    convictedCount: Math.max(0, prev.convictedCount + convictedDelta)
  };
}

function buildSyncedNationalIndexRecord(
  existingIdx: NationalInmateIndexRecord,
  inmate: Inmate,
  nowIso: string,
  overrides: Partial<NationalInmateIndexRecord> = {},
  options: { clearPassDueAt?: boolean } = {}
): NationalInmateIndexRecord {
  const resolvedConsolidated: LegalStatus =
    inmate.consolidatedLegalStatus || inmate.legal?.legalStatus || existingIdx.legalStatus;
  const resolvedCustodyState = resolveEffectiveCustodyState(inmate);
  const merged: NationalInmateIndexRecord = {
    ...existingIdx,
    legalStatus: resolveIndexLegacyLegalStatus(inmate),
    consolidatedLegalStatus: resolvedConsolidated,
    custodyStatus: inmate.currentStatus,
    custodyState: resolvedCustodyState,
    ...(typeof inmate.activeProcessesCount === 'number'
      ? { activeProcessesCount: inmate.activeProcessesCount }
      : {}),
    ...(inmate.lastExitModality ? { lastExitModality: inmate.lastExitModality } : {}),
    ...(typeof inmate.version === 'number' ? { version: inmate.version } : {}),
    lastUpdated: nowIso,
    ...overrides
  };
  if (options.clearPassDueAt) {
    delete merged.passDueAt;
  }
  merged.searchText = buildIndexSearchText(merged);
  return merged;
}

function buildBuiltNationalIndexRecord(
  inmate: Inmate,
  estName: string,
  cellCode: string,
  nowIso: string
): NationalInmateIndexRecord {
  const built = buildNationalIndexItemWithSearch(
    inmate,
    estName,
    cellCode,
    nowIso
  ) as NationalInmateIndexRecord;
  built.legalStatus = resolveIndexLegacyLegalStatus(inmate);
  built.consolidatedLegalStatus =
    inmate.consolidatedLegalStatus || inmate.legal?.legalStatus;
  built.custodyState = resolveEffectiveCustodyState(inmate);
  built.custodyStatus = inmate.currentStatus;
  if (typeof inmate.activeProcessesCount === 'number') {
    built.activeProcessesCount = inmate.activeProcessesCount;
  }
  built.searchText = buildIndexSearchText(built);
  return built;
}

function isMeaningfulText(val?: string | null): boolean {
  const trimmed = (val || '').trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();
  return (
    lower !== 'pendente' &&
    lower !== 'contacto pendente' &&
    lower !== 'não declarado' &&
    lower !== 'nao declarado' &&
    lower !== 'não declarada' &&
    lower !== 'nao declarada' &&
    lower !== 'em verificação' &&
    lower !== 'em verificacao' &&
    lower !== 'n/d'
  );
}

function mergeLifetimeProfile(
  existingProfile: Inmate['profile'] | undefined,
  incomingProfile: Inmate['profile'],
  finalInmateId: string,
  finalMatricula: string
): Inmate['profile'] {
  const incomingIsBi = !incomingProfile.idDocumentType || incomingProfile.idDocumentType === 'BI';
  const resolvedIncomingBi = incomingIsBi
    ? isMeaningfulBi(incomingProfile.biNumber)
      ? incomingProfile.biNumber.trim()
      : isMeaningfulBi(incomingProfile.idDocumentNumber)
      ? incomingProfile.idDocumentNumber!.trim()
      : ''
    : '';

  if (!existingProfile) {
    return {
      ...incomingProfile,
      inmateId: finalInmateId,
      matricula: finalMatricula,
      biNumber: resolvedIncomingBi,
      ...(resolvedIncomingBi && !incomingProfile.idDocumentNumber?.trim()
        ? { idDocumentNumber: resolvedIncomingBi }
        : {})
    };
  }

  const resolvedBi = isMeaningfulBi(existingProfile.biNumber)
    ? existingProfile.biNumber
    : resolvedIncomingBi;

  const resolvedEmergency =
    existingProfile.emergencyContact && isMeaningfulText(existingProfile.emergencyContact.name)
      ? existingProfile.emergencyContact
      : incomingProfile.emergencyContact;

  return {
    ...incomingProfile,
    ...existingProfile,
    inmateId: finalInmateId,
    matricula: finalMatricula,
    biNumber: resolvedBi,
    idDocumentType: existingProfile.idDocumentType || incomingProfile.idDocumentType,
    idDocumentNumber: existingProfile.idDocumentNumber || incomingProfile.idDocumentNumber || resolvedBi,
    idDocumentValidity: existingProfile.idDocumentValidity || incomingProfile.idDocumentValidity,
    fullName: existingProfile.fullName || incomingProfile.fullName.trim(),
    alias: existingProfile.alias || incomingProfile.alias,
    otherKnownNames:
      existingProfile.otherKnownNames?.length
        ? Array.from(new Set([...existingProfile.otherKnownNames, ...(incomingProfile.otherKnownNames || [])]))
        : incomingProfile.otherKnownNames,
    dateOfBirth: existingProfile.dateOfBirth || incomingProfile.dateOfBirth,
    gender: existingProfile.gender || incomingProfile.gender,
    nationality: isMeaningfulText(existingProfile.nationality)
      ? existingProfile.nationality
      : incomingProfile.nationality,
    maritalStatus: existingProfile.maritalStatus || incomingProfile.maritalStatus,
    profession: isMeaningfulText(existingProfile.profession)
      ? existingProfile.profession
      : incomingProfile.profession,
    educationLevel: existingProfile.educationLevel || incomingProfile.educationLevel,
    fatherName: isMeaningfulText(existingProfile.fatherName)
      ? existingProfile.fatherName
      : incomingProfile.fatherName,
    motherName: isMeaningfulText(existingProfile.motherName)
      ? existingProfile.motherName
      : incomingProfile.motherName,
    provinceOfOrigin: isMeaningfulText(existingProfile.provinceOfOrigin)
      ? existingProfile.provinceOfOrigin
      : incomingProfile.provinceOfOrigin,
    birthMunicipality: isMeaningfulText(existingProfile.birthMunicipality)
      ? existingProfile.birthMunicipality
      : incomingProfile.birthMunicipality,
    birthCommune: isMeaningfulText(existingProfile.birthCommune)
      ? existingProfile.birthCommune
      : incomingProfile.birthCommune,
    birthCountryOrDetail: existingProfile.birthCountryOrDetail || incomingProfile.birthCountryOrDetail,
    residenceProvince: existingProfile.residenceProvince || incomingProfile.residenceProvince,
    residenceMunicipality: existingProfile.residenceMunicipality || incomingProfile.residenceMunicipality,
    residenceCommune: existingProfile.residenceCommune || incomingProfile.residenceCommune,
    residenceAddress: existingProfile.residenceAddress || incomingProfile.residenceAddress,
    neighborhood: isMeaningfulText(existingProfile.neighborhood)
      ? existingProfile.neighborhood
      : incomingProfile.neighborhood,
    photoUrl: existingProfile.photoUrl || incomingProfile.photoUrl,
    emergencyContact: resolvedEmergency,
    secondaryEmergencyContact:
      existingProfile.secondaryEmergencyContact || incomingProfile.secondaryEmergencyContact,
    identityVerification: existingProfile.identityVerification || incomingProfile.identityVerification
  };
}

/**
 * 0. CONSULTA NACIONAL PRÉVIA OBRIGATÓRIA (1 PESSOA = 1 FUR)
 * Verifica identidade existente, processos ativos, liberdade condicional suspensa,
 * passe extrapenal ativo/em atraso, transferência em trânsito ou óbito terminal.
 */
const PRECHECK_ALLOWED_ROLES: readonly UserRole[] = [
  'CENTRAL_ADMIN',
  'PROVINCIAL_COMMAND',
  'ESTABLISHMENT_DIRECTOR',
  'OPERATIONAL_OFFICER',
  'PENAL_CONTROL',
  'AUDITOR_INSPECTOR'
];

export async function precheckInmateConsultation(
  db: Firestore,
  actor: ActorContext,
  query: {
    inmateId?: string;
    biNumber?: string;
    idDocumentType?: IdDocumentType;
    idDocumentNumber?: string;
    matricula?: string;
    fullName?: string;
    dateOfBirth?: string;
    fatherName?: string;
    motherName?: string;
  }
): Promise<InmatePrecheckResult> {
  if (!PRECHECK_ALLOWED_ROLES.includes(actor.user.assignments.role)) {
    await db
      .collection('pnap_audit_logs')
      .doc(uniqueId('evt'))
      .set(
        cleanUndefined(
          buildAuditRecord(actor, {
            action: 'BLOCKED_PRECHECK_INMATE',
            targetResource: 'pnap/inmates/precheck',
            details: `Tentativa bloqueada de pré-triagem por perfil não autorizado (${actor.user.assignments.role}).`,
            jurisdictionStatus: 'BLOCKED_ATTEMPT'
          })
        )
      );
    throw new StateMachineError(
      403,
      'FORBIDDEN',
      `Acesso Negado: Perfil ${actor.user.assignments.role} sem competência de consulta/pré-triagem de entrada.`
    );
  }

  if (query.idDocumentType !== undefined && !isValidIdDocumentType(query.idDocumentType)) {
    throw new StateMachineError(
      400,
      'INVALID_IDENTITY_DOCUMENT',
      `Tipo de documento de identificação inválido (${String(query.idDocumentType)}).`
    );
  }

  const dlpCheck = validateOperationalTextFields([
    { label: 'inmateId', value: query.inmateId, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
    { label: 'biNumber', value: query.biNumber, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
    { label: 'idDocumentNumber', value: query.idDocumentNumber, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
    { label: 'matricula', value: query.matricula, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
    { label: 'fullName', value: query.fullName, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
    { label: 'dateOfBirth', value: query.dateOfBirth, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
    { label: 'fatherName', value: query.fatherName, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
    { label: 'motherName', value: query.motherName, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX }
  ]);
  if (!dlpCheck.ok) {
    throw new StateMachineError(400, dlpCheck.code, dlpCheck.message);
  }

  const inmateIdArg = query.inmateId?.trim() || '';
  const altDocNum = (query.idDocumentNumber || '').trim();
  const rawBiArg = query.biNumber?.trim() || '';
  const biArg = isMeaningfulBi(rawBiArg)
    ? rawBiArg
    : (!query.idDocumentType || query.idDocumentType === 'BI') && isMeaningfulBi(altDocNum)
    ? altDocNum
    : '';
  const altDocKey = buildAlternativeDocLockKey(
    query.idDocumentType,
    query.idDocumentNumber || rawBiArg
  );
  const matriculaArg = query.matricula?.trim() || '';
  const fullNameNorm = normalizeSearchText(query.fullName || '');

  let resolvedInmateId = inmateIdArg;

  if (!resolvedInmateId && isMeaningfulBi(biArg) && (!query.idDocumentType || query.idDocumentType === 'BI')) {
    const lockKey = buildIdentityLockKey(biArg, matriculaArg);
    const lockSnap = await db.collection('pnap_identity_locks').doc(lockKey).get();
    if (lockSnap.exists) {
      resolvedInmateId = (lockSnap.data() as IdentityLock).inmateId;
    }
  }

  if (!resolvedInmateId && altDocKey) {
    const altLockSnap = await db.collection('pnap_identity_locks').doc(altDocKey).get();
    if (altLockSnap.exists) {
      resolvedInmateId = (altLockSnap.data() as IdentityLock).inmateId;
    }
  }

  if (!resolvedInmateId && matriculaArg) {
    const matLockSnap = await db
      .collection('pnap_identity_locks')
      .doc(buildIdentityLockKey('', matriculaArg))
      .get();
    if (matLockSnap.exists) {
      resolvedInmateId = (matLockSnap.data() as IdentityLock).inmateId;
    } else {
      const compactMatKey = buildCompactMatriculaLockKey(matriculaArg);
      const compactMatLockSnap = await db
        .collection('pnap_identity_locks')
        .doc(compactMatKey)
        .get();
      if (compactMatLockSnap.exists) {
        resolvedInmateId = (compactMatLockSnap.data() as IdentityLock).inmateId;
      } else {
        const lockByNormMatQuery = await db
          .collection('pnap_identity_locks')
          .where('normalizedMatricula', '==', normalizeCanonicalIdentityCode(matriculaArg))
          .limit(1)
          .get();
        if (!lockByNormMatQuery.empty) {
          resolvedInmateId = (lockByNormMatQuery.docs[0].data() as IdentityLock).inmateId;
        } else {
          const lockByMatQuery = await db
            .collection('pnap_identity_locks')
            .where('matricula', '==', matriculaArg)
            .limit(1)
            .get();
          if (!lockByMatQuery.empty) {
            resolvedInmateId = (lockByMatQuery.docs[0].data() as IdentityLock).inmateId;
          } else {
            const idxByMat = await db
              .collection('pnap_national_inmate_index')
              .where('matricula', '==', matriculaArg)
              .limit(1)
              .get();
            if (!idxByMat.empty) {
              resolvedInmateId = (idxByMat.docs[0].data() as NationalInmateIndexItem).inmateId;
            }
          }
        }
      }
    }
  }

  const probableCandidates: Array<{
    item: NationalInmateIndexItem;
    confidence: 'PROVAVEL' | 'DUVIDOSA';
    score: number;
    reasons: string[];
  }> = [];

  if (
    !resolvedInmateId &&
    (isMeaningfulBi(biArg) || isMeaningfulBi(altDocNum) || matriculaArg || fullNameNorm.length >= 4)
  ) {
    const allIdxSnap = await db.collection('pnap_national_inmate_index').get();
    const compactBi = normalizeCompactCode(biArg);
    const compactAltDoc = normalizeCompactCode(altDocNum);
    const compactMat = normalizeCompactCode(matriculaArg);
    const fatherNorm = normalizeSearchText(query.fatherName);
    const motherNorm = normalizeSearchText(query.motherName);
    const queryTokens = fullNameNorm.split(' ').filter(Boolean);

    for (const doc of allIdxSnap.docs) {
      const item = doc.data() as NationalInmateIndexItem;
      if (compactBi && compactBi.length >= 4 && normalizeCompactCode(item.biNumber) === compactBi) {
        resolvedInmateId = item.inmateId;
        break;
      }
      if (
        compactAltDoc &&
        compactAltDoc.length >= 4 &&
        normalizeCompactCode(item.idDocumentNumber || item.biNumber) === compactAltDoc &&
        (!query.idDocumentType || !item.idDocumentType || item.idDocumentType === query.idDocumentType)
      ) {
        resolvedInmateId = item.inmateId;
        break;
      }
      if (compactMat && compactMat.length >= 4 && normalizeCompactCode(item.matricula) === compactMat) {
        resolvedInmateId = item.inmateId;
        break;
      }
      const itemNameNorm = normalizeSearchText(item.fullName);
      const itemParentNorm = normalizeSearchText(item.parentName);
      const fatherMatches = Boolean(fatherNorm.length >= 3 && itemParentNorm.includes(fatherNorm));
      const motherMatches = Boolean(motherNorm.length >= 3 && itemParentNorm.includes(motherNorm));

      if (fullNameNorm.length >= 6 && itemNameNorm === fullNameNorm && (fatherMatches || motherMatches)) {
        resolvedInmateId = item.inmateId;
        break;
      }

      if (fullNameNorm.length >= 4 && queryTokens.length >= 2) {
        const itemTokens = itemNameNorm.split(' ').filter(Boolean);
        const shared = queryTokens.filter((t) => itemTokens.includes(t));
        const ratio = shared.length / queryTokens.length;
        if (itemNameNorm === fullNameNorm || (ratio >= 0.65 && (fatherMatches || motherMatches || shared.length >= 2))) {
          const reasons: string[] = [];
          if (itemNameNorm === fullNameNorm) reasons.push('Homónimo completo sem BI/matrícula confirmada');
          else reasons.push(`Semelhança nominal (${Math.round(ratio * 100)}%)`);
          if (fatherMatches || motherMatches) reasons.push('Filiação compatível');
          probableCandidates.push({
            item,
            confidence: fatherMatches || motherMatches ? 'PROVAVEL' : 'DUVIDOSA',
            score: itemNameNorm === fullNameNorm ? 720 : Math.round(500 + ratio * 150),
            reasons
          });
        }
      }
    }
  }

  if (!resolvedInmateId && probableCandidates.length > 0) {
    probableCandidates.sort((a, b) => b.score - a.score);
    const topCand = probableCandidates[0];
    const candidateSnap = await db.collection('pnap_inmates').doc(topCand.item.inmateId).get();
    const candidateInmate = candidateSnap.exists ? (candidateSnap.data() as Inmate) : undefined;
    const candidateCustody = candidateInmate
      ? resolveEffectiveCustodyState(candidateInmate)
      : topCand.item.custodyState || 'ATIVO_NA_UNIDADE';

    return {
      found: true,
      recommendedFlow: 'HUMAN_REVIEW_DOUBTFUL_MATCH',
      allowOperationalReentry: false,
      blockedReason: `Correspondência ${topCand.confidence} (${topCand.reasons.join('; ')}). Validação humana obrigatória antes de prosseguir.`,
      matchConfidence: topCand.confidence,
      matchedReasons: topCand.reasons,
      requiresHumanValidation: true,
      candidateMatches: probableCandidates.slice(0, 5).map((c) => ({
        inmateId: c.item.inmateId,
        matricula: c.item.matricula,
        fullName: c.item.fullName,
        biNumber: c.item.biNumber,
        provinceId: c.item.provinceId,
        establishmentId: c.item.establishmentId,
        photoUrl: c.item.photoUrl,
        custodyState: c.item.custodyState || 'ATIVO_NA_UNIDADE',
        consolidatedLegalStatus: c.item.legalStatus,
        confidence: c.confidence,
        score: c.score,
        matchedReasons: c.reasons
      })),
      ...(candidateInmate
        ? { inmate: redactInmateClinicalData(candidateInmate, actor.user.assignments.role) }
        : {}),
      custodyState: candidateCustody,
      activeProcesses: [],
      paroleSuspendedProcesses: []
    };
  }

  if (!resolvedInmateId) {
    return {
      found: false,
      recommendedFlow: 'FIRST_ADMISSION',
      allowOperationalReentry: true,
      activeProcesses: [],
      paroleSuspendedProcesses: []
    };
  }

  const inmateRef = db.collection('pnap_inmates').doc(resolvedInmateId);
  const [inmateSnap, procsSnap] = await Promise.all([
    inmateRef.get(),
    inmateRef.collection('judicial_processes').get()
  ]);

  if (!inmateSnap.exists) {
    return {
      found: false,
      recommendedFlow: 'FIRST_ADMISSION',
      allowOperationalReentry: true,
      activeProcesses: [],
      paroleSuspendedProcesses: []
    };
  }

  const inmate = inmateSnap.data() as Inmate;
  const procs = procsSnap.docs.map((d) => d.data() as JudicialProcess);
  const activeProcesses = procs.filter((p) => p.isActive && p.legalStatus !== 'EXTINTO');
  const paroleSuspendedProcesses = procs.filter((p) => p.suspendedForParole === true);
  const custodyState = resolveEffectiveCustodyState(inmate);

  let pendingTransfer: TransferRecord | null = null;
  if (inmate.pendingTransferId) {
    const trfSnap = await db.collection('pnap_transfers').doc(inmate.pendingTransferId).get();
    if (trfSnap.exists) {
      pendingTransfer = trfSnap.data() as TransferRecord;
    }
  }

  let recommendedFlow: PrecheckRecommendedFlow = 'REENTRY_AFTER_RELEASE';
  let allowOperationalReentry = false;
  let blockedReason: string | undefined;

  if (custodyState === 'FALECIDO' || inmate.isTerminalClosure) {
    recommendedFlow = 'BLOCKED_TERMINAL_DECEASED';
    allowOperationalReentry = false;
    blockedReason = `Óbito confirmado em ${inmate.deceasedConfirmedAt?.split('T')[0] || inmate.lastExitDate || 'registo'}: bloqueio terminal absoluto de reinternamento.`;
  } else if (custodyState === 'HOSPITALIZADO_EXTERNO') {
    recommendedFlow = 'RETURN_FROM_HOSPITAL';
    allowOperationalReentry = true;
  } else if (custodyState === 'EM_ATIVIDADE_PRODUTIVA_EXTERNA') {
    recommendedFlow = 'RETURN_FROM_PRODUCTIVE_ACTIVITY';
    allowOperationalReentry = true;
  } else if (custodyState === 'EM_DILIGENCIA_EXTERNA') {
    recommendedFlow = 'RETURN_FROM_DILIGENCE';
    allowOperationalReentry = true;
  } else if (
    custodyState === 'ATIVO_NA_UNIDADE' ||
    custodyState === 'PRE_ADMISSAO'
  ) {
    recommendedFlow = 'ALREADY_ACTIVE_USE_TRANSFER_OR_ADD_PROCESS';
    allowOperationalReentry = false;
    blockedReason = `Pessoa já possui custódia ativa (${custodyState}) em ${inmate.provinceId.toUpperCase()} / ${inmate.establishmentId}. Utilize Transferência ou Novo Processo.`;
  } else if (custodyState === 'EM_TRANSITO_TRANSFERENCIA') {
    recommendedFlow = 'RECEIVE_PENDING_TRANSFER';
    allowOperationalReentry = false;
    blockedReason = 'Pessoa em trânsito de transferência inter-unidade. Conclua a recepção na aba Trânsito.';
  } else if (custodyState === 'EVADIDO') {
    recommendedFlow = 'RECAPTURE_EVADED';
    allowOperationalReentry = true;
  } else if (custodyState === 'EM_PASSE_EXTRAPENAL' || custodyState === 'NAO_RETORNADO_PASSE') {
    recommendedFlow = 'RETURN_FROM_EXTRAPENAL_PASS';
    allowOperationalReentry = true;
  } else if (custodyState === 'LIBERTADO') {
    allowOperationalReentry = true;
    recommendedFlow =
      paroleSuspendedProcesses.length > 0 || inmate.lastExitModality === 'LIBERDADE_CONDICIONAL'
        ? 'REVOKE_PAROLE_OR_NEW_CRIME'
        : 'REENTRY_AFTER_RELEASE';
  }

  await db
    .collection('pnap_audit_logs')
    .doc(uniqueId('evt'))
    .set(
      cleanUndefined(
        buildAuditRecord(actor, {
          action: 'NATIONAL_PRECHECK_CONSULTATION',
          targetResource: `pnap/inmates/${inmate.inmateId}`,
          details: `Consulta prévia nacional à FUR ${inmate.profile.matricula} (${inmate.inmateId}): estado=${custodyState} | fluxo=${recommendedFlow} | processosAtivos=${activeProcesses.length}.`,
          jurisdictionStatus:
            actor.user.assignments.role === 'CENTRAL_ADMIN' ||
            actor.user.assignments.assignedProvinceId === inmate.provinceId
              ? 'AUTHORIZED'
              : 'CROSS_PROVINCE_QUERY'
        })
      )
    );

  return {
    found: true,
    recommendedFlow,
    allowOperationalReentry,
    ...(blockedReason ? { blockedReason } : {}),
    matchConfidence: 'EXATA',
    requiresHumanValidation: false,
    inmate: redactInmateClinicalData(inmate, actor.user.assignments.role),
    custodyState,
    activeProcesses,
    paroleSuspendedProcesses,
    pendingTransfer,
    activePass: inmate.activePass || null
  };
}

/**
 * 1. ADMISSÃO / INTERNAMENTO COM BLOQUEIO DE IDENTIDADE ÚNICA NACIONAL (1 PESSOA = 1 FUR)
 */
export async function admitInmateTransactional(
  db: Firestore,
  actor: ActorContext,
  payload: Partial<Inmate> & {
    operationId?: string;
    reentry?: boolean;
    reentryReason?:
      | 'REINTERNAMENTO_APOS_LIBERTACAO'
      | 'NOVO_CRIME_NOVO_PROCESSO'
      | 'REVOGACAO_LIBERDADE_CONDICIONAL';
    identityValidated?: boolean;
    identityValidationMethod?: string;
    linkedParoleProcessId?: string;
    revocationOrderNumber?: string;
    judicialRecidivismDeclared?: boolean;
    judicialRecidivismSentenceRef?: string;
    notes?: string;
    isInitialTriage?: boolean;
    recipientEntityOverride?: string;
    intakeProperty?: Partial<AdmissionIntakeProperty>;
    integrityCheck?: Partial<AdmissionPhysicalIntegrityCheck>;
  }
): Promise<{
  inmate: Inmate;
  admission: AdmissionRecord;
  process: JudicialProcess;
  idempotentReplay?: boolean;
}> {
  const provinceId = payload.provinceId;
  const establishmentId = payload.establishmentId?.trim() || '';

  if (!isValidProvinceId(provinceId) || !establishmentId) {
    throw new StateMachineError(
      400,
      'INVALID_PAYLOAD',
      'Província RDPA 2024 e estabelecimento de internamento são obrigatórios.'
    );
  }

  // P2.1: Política RBAC canónica dentro da transação (canManagePenalControl + escopo territorial)
  if (!canManagePenalControl(actor.user, provinceId, establishmentId)) {
    throw new StateMachineError(
      403,
      'FORBIDDEN',
      `Acesso Negado: Perfil ${actor.user.assignments.role} sem competência de Controlo Penal para registar admissão em ${provinceId.toUpperCase()} / ${establishmentId}.`
    );
  }

  if (!payload.profile?.fullName?.trim() || !payload.profile?.matricula?.trim()) {
    throw new StateMachineError(
      400,
      'MISSING_INMATE_FIELDS',
      'Nome completo e matrícula do recluso são obrigatórios.'
    );
  }

  const opId = validateAndNormalizeOperationId(payload.operationId);

  const dlpCheck = validateOperationalTextFields([
    { label: 'operationId', value: opId, maxLength: OPERATIONAL_TEXT_LIMITS.OPERATION_ID_MAX, skipDlp: true },
    { label: 'notes', value: payload.notes, maxLength: OPERATIONAL_TEXT_LIMITS.NOTES_MAX },
    { label: 'integrityNotes', value: payload.integrityCheck?.integrityNotes, maxLength: OPERATIONAL_TEXT_LIMITS.NOTES_MAX },
    {
      label: 'injuryNotes',
      value: (payload.integrityCheck as { injuryNotes?: string } | undefined)?.injuryNotes,
      maxLength: OPERATIONAL_TEXT_LIMITS.NOTES_MAX
    },
    { label: 'custodyReason', value: payload.admission?.custodyReason, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
    { label: 'noDocumentReason', value: payload.profile.noDocumentReason, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
    {
      label: 'provisionalVerificationMethod',
      value: payload.profile.provisionalVerificationMethod,
      maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX
    },
    {
      label: 'residenceUnavailableReason',
      value: payload.profile.residenceUnavailableReason,
      maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX
    },
    {
      label: 'contactUnavailableReason',
      value: payload.profile.contactUnavailableReason,
      maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX
    },
    { label: 'provisionalReason', value: payload.admission?.provisionalReason, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
    {
      label: 'provisionalLocationLabel',
      value: payload.admission?.provisionalLocationLabel,
      maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX
    },
    { label: 'alias', value: payload.profile.alias, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
    { label: 'fatherName', value: payload.profile.fatherName, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
    { label: 'motherName', value: payload.profile.motherName, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
    { label: 'profession', value: payload.profile.profession, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
    { label: 'neighborhood', value: payload.profile.neighborhood, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
    { label: 'residenceAddress', value: payload.profile.residenceAddress, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
    { label: 'distinguishingMarks', value: payload.profile.distinguishingMarks, maxLength: OPERATIONAL_TEXT_LIMITS.NOTES_MAX },
    { label: 'courtName', value: payload.admission?.courtName, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
    { label: 'disposalAuthority', value: payload.admission?.disposalAuthority, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
    { label: 'crimeCategory', value: payload.legal?.crimeCategory, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
    { label: 'penalCodeArticle', value: payload.legal?.penalCodeArticle, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
    { label: 'originEntity', value: payload.integrityCheck?.originEntity, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
    { label: 'escortingOfficerName', value: payload.integrityCheck?.escortingOfficerName, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
    { label: 'escortingOfficerRank', value: payload.integrityCheck?.escortingOfficerRank, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
    { label: 'escortingOfficerOrgan', value: payload.integrityCheck?.escortingOfficerOrgan, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
    { label: 'intakeProperty.clothingItems', value: payload.intakeProperty?.clothingItems, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
    { label: 'intakeProperty.personalObjects', value: payload.intakeProperty?.personalObjects, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
    { label: 'intakeProperty.mobilePhones', value: payload.intakeProperty?.mobilePhones, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
    { label: 'intakeProperty.distinguishingMarks', value: payload.intakeProperty?.distinguishingMarks, maxLength: OPERATIONAL_TEXT_LIMITS.NOTES_MAX },
    ...((payload.intakeProperty?.propertyItems || []).flatMap((item, idx) => [
      { label: `intakeProperty.propertyItems[${idx}].description`, value: item.description, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
      { label: `intakeProperty.propertyItems[${idx}].condition`, value: item.condition, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX }
    ]))
  ]);
  if (!dlpCheck.ok) {
    throw new StateMachineError(400, dlpCheck.code, dlpCheck.message);
  }

  const incomingProfile = payload.profile;

  // P1.1: Validar enum canónico IdDocumentType e número documental antes de qualquer acesso ao Firestore
  if (incomingProfile.idDocumentType !== undefined && !isValidIdDocumentType(incomingProfile.idDocumentType)) {
    throw new StateMachineError(
      400,
      'INVALID_IDENTITY_DOCUMENT',
      `Tipo de documento de identificação inválido (${String(incomingProfile.idDocumentType)}).`
    );
  }

  const rawModality: AdmissionModality =
    payload.admission?.admissionModality || 'MANDADO_JUDICIAL_MP';
  if (rawModality === 'TRANSFERENCIA' && !payload.pendingTransferId) {
    throw new StateMachineError(
      422,
      'TRANSFERENCIA_USE_TRANSFER_WORKFLOW',
      'Entrada por TRANSFERENCIA deve concluir a receção pela aba de Transferências (Guia oficial de Trânsito).'
    );
  }

  // Idade & proteção etária (Lei n.º 38/20, art. 17.º): <16 encaminhamento jurisdicional; 16-17 menor18: true
  const ageEval = evaluateAdmissionAge({
    dateOfBirth: incomingProfile.dateOfBirth,
    declaredAgeYears: incomingProfile.ageYearsAtEntry,
    ageVerificationStatus: incomingProfile.ageVerificationStatus,
    referenceDate: payload.admission?.admissionDate
  });
  if (ageEval.isUnder16) {
    throw new StateMachineError(
      422,
      'MINOR_UNDER_16_JURISDICTIONAL_REFERRAL',
      `Encaminhamento Jurisdicional Obrigatório (Lei n.º 38/20, art. 17.º): idade apurada (${ageEval.ageYears} anos) inferior a 16 anos. Proibido o internamento em cela prisional comum.`,
      {
        ageYears: ageEval.ageYears,
        ageVerificationStatus: ageEval.ageVerificationStatus,
        requiresJurisdictionalReferral: true
      }
    );
  }

  // Regra 7: SEM_DOCUMENTO exige justificativo e verificação provisória; BI ou documento alternativo exige número válido
  if (incomingProfile.idDocumentType === 'SEM_DOCUMENTO') {
    if (
      !incomingProfile.noDocumentReason?.trim() ||
      !incomingProfile.provisionalVerificationMethod?.trim()
    ) {
      throw new StateMachineError(
        400,
        'MISSING_NO_DOCUMENT_VERIFICATION',
        'Entrada SEM_DOCUMENTO exige motivo de ausência documental e método provisório de identificação.'
      );
    }
  } else if (incomingProfile.idDocumentType === 'BI') {
    const candidateBiNum = (incomingProfile.biNumber || incomingProfile.idDocumentNumber || '').trim();
    if (!isMeaningfulBi(candidateBiNum)) {
      throw new StateMachineError(
        400,
        'INVALID_IDENTITY_DOCUMENT',
        'Bilhete de Identidade (BI) exige número documental válido.'
      );
    }
  } else if (
    incomingProfile.idDocumentType &&
    (ALTERNATIVE_ID_DOCUMENT_TYPES as readonly string[]).includes(incomingProfile.idDocumentType)
  ) {
    const candidateAltNum = (incomingProfile.idDocumentNumber || incomingProfile.biNumber || '').trim();
    if (!isMeaningfulBi(candidateAltNum)) {
      throw new StateMachineError(
        400,
        'INVALID_IDENTITY_DOCUMENT',
        `Documento alternativo (${incomingProfile.idDocumentType}) exige número documental válido.`
      );
    }
  }

  // Regra 2: Validação do título legitimador por modalidade (Lei n.º 8/08, art. 13.º)
  const titleCheck = validateAdmissionTitleByModality({
    modality: rawModality,
    mandateNumber: payload.admission?.mandateNumber,
    executionOrderNumber: payload.admission?.executionOrderNumber,
    sentenceAcordaoNumber: payload.admission?.sentenceAcordaoNumber,
    portariaDocumentNumber: payload.integrityCheck?.portariaDocumentNumber,
    courtName: payload.admission?.courtName,
    disposalAuthority: payload.admission?.disposalAuthority,
    originEntity: payload.integrityCheck?.originEntity,
    mandateIssueDate: payload.admission?.mandateIssueDate,
    escortingOfficerName: payload.integrityCheck?.escortingOfficerName,
    escortingOfficerOrgan: payload.integrityCheck?.escortingOfficerOrgan,
    requestedTitleStatus:
      payload.admission?.titleValidationStatus || payload.legal?.titleValidationStatus
  });
  if (!titleCheck.ok) {
    throw new StateMachineError(
      titleCheck.statusCode || 422,
      titleCheck.code || 'INVALID_LEGITIMATING_TITLE',
      titleCheck.message || 'Título legitimador inválido para a modalidade selecionada.',
      { missingElements: titleCheck.missingElements }
    );
  }

  // Regra 1: Integridade física tri-estado (NUNCA devolução automática por ferimentos)
  const resolvedIntegrityStatus: PhysicalIntegrityStatus =
    payload.integrityCheck?.integrityStatus === 'SEM_FERIMENTOS_VISIVEIS' ||
    payload.integrityCheck?.integrityStatus === 'COM_FERIMENTOS' ||
    payload.integrityCheck?.integrityStatus === 'NAO_AVALIADO'
      ? payload.integrityCheck.integrityStatus
      : payload.integrityCheck?.hasVisibleInjuries === true
      ? 'COM_FERIMENTOS'
      : 'NAO_AVALIADO';

  const trimmedIncomingMatricula = incomingProfile.matricula.trim();
  const normalizedMatCode = normalizeCanonicalIdentityCode(trimmedIncomingMatricula);
  const effectiveIncomingBi =
    !incomingProfile.idDocumentType || incomingProfile.idDocumentType === 'BI'
      ? isMeaningfulBi(incomingProfile.biNumber)
        ? incomingProfile.biNumber.trim()
        : isMeaningfulBi(incomingProfile.idDocumentNumber)
        ? incomingProfile.idDocumentNumber!.trim()
        : ''
      : '';
  const initialBiCandidate = effectiveIncomingBi;
  const initialLockKey = buildIdentityLockKey(initialBiCandidate, trimmedIncomingMatricula);
  const provisionalMatLockKey = buildIdentityLockKey('', trimmedIncomingMatricula);
  const incomingAltDocLockKey = buildAlternativeDocLockKey(
    incomingProfile.idDocumentType,
    incomingProfile.idDocumentNumber || incomingProfile.biNumber
  );
  const explicitReentryInmateId =
    payload.reentry && payload.inmateId?.trim() ? payload.inmateId.trim() : '';
  const requestedInmateId = payload.inmateId?.trim() || `inm-${provinceId}-${Date.now()}`;
  const opLockSpec = opId
    ? buildDeterministicOperationLockId('ADMIT_INMATE', actor.user.uid, opId)
    : null;
  const computedPayloadHash = opId
    ? buildAdmitInmatePayloadHash(actor.user.uid, payload as Record<string, unknown>)
    : '';

  return db.runTransaction(async (tx) => {
    const estRef = db.collection('pnap_establishments').doc(establishmentId);
    const opLockRef = opLockSpec
      ? db.collection('pnap_identity_locks').doc(opLockSpec.lockId)
      : null;
    const lockRefInitial = db.collection('pnap_identity_locks').doc(initialLockKey);
    const matLockRef =
      provisionalMatLockKey !== initialLockKey
        ? db.collection('pnap_identity_locks').doc(provisionalMatLockKey)
        : null;
    const altDocLockRef = incomingAltDocLockKey
      ? db.collection('pnap_identity_locks').doc(incomingAltDocLockKey)
      : null;
    const lockByNormMatQuery = db
      .collection('pnap_identity_locks')
      .where('normalizedMatricula', '==', normalizedMatCode)
      .limit(1);
    const lockByMatQuery = db
      .collection('pnap_identity_locks')
      .where('matricula', '==', trimmedIncomingMatricula)
      .limit(1);
    const statsRef = db.collection('pnap_province_stats').doc(provinceId);
    const matriculaQuery = db
      .collection('pnap_national_inmate_index')
      .where('matricula', '==', trimmedIncomingMatricula)
      .limit(1);

    const [
      estSnap,
      opLockSnap,
      lockSnapInitial,
      matLockSnap,
      altDocLockSnap,
      lockByNormMatSnap,
      lockByMatSnap,
      statsSnap,
      matriculaSnap,
      preloadedInmateSnap
    ] = await Promise.all([
      tx.get(estRef),
      opLockRef ? tx.get(opLockRef) : Promise.resolve(null),
      tx.get(lockRefInitial),
      matLockRef ? tx.get(matLockRef) : Promise.resolve(null),
      altDocLockRef ? tx.get(altDocLockRef) : Promise.resolve(null),
      tx.get(lockByNormMatQuery),
      tx.get(lockByMatQuery),
      tx.get(statsRef),
      tx.get(matriculaQuery),
      explicitReentryInmateId
        ? tx.get(db.collection('pnap_inmates').doc(explicitReentryInmateId))
        : Promise.resolve(null)
    ]);

    // Replay idempotente via documento determinístico protegido em pnap_identity_locks
    if (opLockSpec && opLockSnap && opLockSnap.exists) {
      const lockData = opLockSnap.data() as Partial<OperationIdempotencyLock>;
      if (
        lockData.recordKind !== 'OPERATION_LOCK' ||
        lockData.opHash !== opLockSpec.opHash ||
        !lockData.admissionId ||
        !lockData.inmateId ||
        !lockData.provinceId ||
        !lockData.establishmentId
      ) {
        throw new StateMachineError(
          409,
          'OPERATION_ID_CONFLICT',
          'Conflito de chave de idempotência determinística: documento de controlo inconsistente ou adulterado.'
        );
      }
      if (lockData.uid !== actor.user.uid) {
        throw new StateMachineError(
          403,
          'OPERATION_ID_OWNER_MISMATCH',
          'Chave de idempotência pertence a outro utilizador autenticado.'
        );
      }
      if (lockData.operationType !== 'ADMIT_INMATE') {
        throw new StateMachineError(
          409,
          'OPERATION_TYPE_MISMATCH',
          'Chave de idempotência associada a outro tipo de operação.'
        );
      }
      if (!canManagePenalControl(actor.user, lockData.provinceId, lockData.establishmentId)) {
        throw new StateMachineError(
          403,
          'FORBIDDEN',
          'Sem permissão para aceder ao replay idempotente desta admissão.'
        );
      }
      const replayAdmRef = db.collection('pnap_admissions').doc(lockData.admissionId);
      const replayInmateRef = db.collection('pnap_inmates').doc(lockData.inmateId);
      const [replayAdmSnap, replayInmateSnap, replayProcsSnap] = await Promise.all([
        tx.get(replayAdmRef),
        tx.get(replayInmateRef),
        tx.get(replayInmateRef.collection('judicial_processes'))
      ]);
      if (!replayAdmSnap.exists || !replayInmateSnap.exists) {
        throw new StateMachineError(
          409,
          'OPERATION_LOCK_INCONSISTENT',
          'Chave de idempotência existente sem admissão/FUR consistente; operação abortada sem duplicar registos.'
        );
      }
      const replayAdm = replayAdmSnap.data() as AdmissionRecord;
      if (!canManagePenalControl(actor.user, replayAdm.provinceId, replayAdm.establishmentId)) {
        throw new StateMachineError(
          403,
          'FORBIDDEN',
          'Sem permissão para aceder ao replay idempotente desta admissão.'
        );
      }
      if (!lockData.payloadHash) {
        throw new StateMachineError(
          409,
          'LEGACY_OPERATION_REQUIRES_REVIEW',
          'Registo operacional legado sem assinatura de payload (payloadHash). Confira o registo original e utilize um novo operationId após confirmar que não houve duplicação.'
        );
      }
      if (lockData.payloadHash !== computedPayloadHash) {
        throw new StateMachineError(
          409,
          'OPERATION_ID_CONFLICT',
          'Conflito de idempotência: operationId reutilizado com payload ou alvo distinto do registo original.'
        );
      }
      if (explicitReentryInmateId && lockData.inmateId !== explicitReentryInmateId) {
        throw new StateMachineError(
          409,
          'OPERATION_ID_CONFLICT',
          'Conflito de idempotência: operationId reutilizado para recluso alvo distinto.'
        );
      }
      const replayInmate = replayInmateSnap.data() as Inmate;
      const replayProcs = replayProcsSnap.docs.map((d) => d.data() as JudicialProcess);
      const replayProc =
        replayProcs.find(
          (p) => normalizeCompactCode(p.processNumber) === normalizeCompactCode(replayAdm.processNumber)
        ) || replayProcs[0];
      return {
        inmate: replayInmate,
        admission: replayAdm,
        process: replayProc,
        idempotentReplay: true
      };
    }

    if (!estSnap.exists) {
      throw new StateMachineError(
        404,
        'ESTABLISHMENT_NOT_FOUND',
        'Estabelecimento de destino não encontrado.'
      );
    }

    const establishment = estSnap.data() as EstablishmentProfile;
    if (establishment.provinceId !== provinceId || establishment.provisioningStatus !== 'HOMOLOGATED') {
      throw new StateMachineError(
        400,
        'ESTABLISHMENT_NOT_HOMOLOGATED',
        'Estabelecimento deve pertencer à província indicada e estar HOMOLOGATED.'
      );
    }

    // P2.1: Revalidação de perfil, província e estabelecimento dentro da transação
    if (!canManagePenalControl(actor.user, establishment.provinceId, establishment.establishmentId)) {
      throw new StateMachineError(
        403,
        'FORBIDDEN',
        `Acesso Negado na transação: perfil ${actor.user.assignments.role} sem escopo em ${establishment.provinceId}/${establishment.establishmentId}.`
      );
    }

    let finalInmateId = requestedInmateId;
    let finalMatricula = trimmedIncomingMatricula;
    let baseVersion = 1;
    let existingInmate: Inmate | null = null;

    const assertRestorableCandidateState = (
      custody: CustodyState,
      existingId: string,
      mat: string,
      terminalFlag?: boolean
    ) => {
      if (custody === 'FALECIDO' || terminalFlag) {
        throw new StateMachineError(
          409,
          'IDENTITY_DECEASED',
          `Identidade nacional ${mat} possui registo de ÓBITO confirmado. Bloqueio terminal permanente.`
        );
      }
      if (custody === 'EVADIDO') {
        throw new StateMachineError(
          409,
          'IDENTITY_EVADED_USE_RECAPTURE',
          `Recluso ${mat} encontra-se EVADIDO. Utilize o fluxo de Recaptura em vez de nova admissão.`,
          { existingInmateId: existingId, matricula: mat }
        );
      }
      if (custody === 'EM_PASSE_EXTRAPENAL' || custody === 'NAO_RETORNADO_PASSE') {
        throw new StateMachineError(
          409,
          'IDENTITY_EXTRAPENAL_PASS_USE_RETURN',
          `Recluso ${mat} encontra-se em ${custody}. Utilize o fluxo de Retorno/Captura de Passe Extrapenal.`,
          { existingInmateId: existingId, matricula: mat, custodyState: custody }
        );
      }
      if (custody === 'EM_TRANSITO_TRANSFERENCIA') {
        throw new StateMachineError(
          409,
          'IDENTITY_IN_TRANSFER_USE_RECEIVE',
          `Recluso ${mat} encontra-se EM_TRANSITO_TRANSFERENCIA. Conclua a recepção na aba Trânsito.`,
          { existingInmateId: existingId, matricula: mat, custodyState: custody }
        );
      }
      if (custody !== 'LIBERTADO') {
        throw new StateMachineError(
          409,
          'IDENTITY_CONFLICT',
          `Identidade duplicada bloqueada: custódia atual é ${custody} sob Matrícula ${mat}.`,
          { existingInmateId: existingId, matricula: mat, custodyState: custody }
        );
      }
    };

    const existingBiLock = lockSnapInitial.exists
      ? (lockSnapInitial.data() as IdentityLock)
      : null;
    const existingAltDocLock =
      altDocLockSnap && altDocLockSnap.exists
        ? (altDocLockSnap.data() as IdentityLock)
        : null;
    const existingMatLock =
      matLockSnap && matLockSnap.exists
        ? (matLockSnap.data() as IdentityLock)
        : !lockByNormMatSnap.empty
        ? (lockByNormMatSnap.docs[0].data() as IdentityLock)
        : !lockByMatSnap.empty
        ? (lockByMatSnap.docs[0].data() as IdentityLock)
        : null;

    if (existingAltDocLock) {
      if (explicitReentryInmateId && existingAltDocLock.inmateId !== explicitReentryInmateId) {
        throw new StateMachineError(
          409,
          'IDENTITY_CONFLICT',
          `Documento alternativo (${incomingProfile.idDocumentType} ${incomingProfile.idDocumentNumber || incomingProfile.biNumber}) já pertence a outra Ficha Única (${existingAltDocLock.matricula}).`,
          { existingInmateId: existingAltDocLock.inmateId, matricula: existingAltDocLock.matricula }
        );
      }
      assertRestorableCandidateState(
        existingAltDocLock.activeCustodyState,
        existingAltDocLock.inmateId,
        existingAltDocLock.matricula
      );
      if (!payload.reentry) {
        throw new StateMachineError(
          409,
          'IDENTITY_REENTRY_CONFIRMATION_REQUIRED',
          `Documento alternativo já cadastrado (${existingAltDocLock.matricula}). Confirme restauração da mesma FUR.`,
          { existingInmateId: existingAltDocLock.inmateId, matricula: existingAltDocLock.matricula }
        );
      }
    }

    if (existingBiLock && existingMatLock && existingBiLock.inmateId !== existingMatLock.inmateId) {
      throw new StateMachineError(
        409,
        'IDENTITY_CONFLICT',
        `Conflito de unicidade nacional: o B.I. (${incomingProfile.biNumber}) e a Matrícula (${trimmedIncomingMatricula}) apontam para Fichas Únicas distintas.`,
        {
          existingInmateId: existingBiLock.inmateId,
          matricula: existingBiLock.matricula
        }
      );
    }

    if (preloadedInmateSnap && preloadedInmateSnap.exists) {
      const candidate = preloadedInmateSnap.data() as Inmate;
      if (existingBiLock && existingBiLock.inmateId !== candidate.inmateId) {
        throw new StateMachineError(
          409,
          'IDENTITY_CONFLICT',
          `Número de B.I. (${incomingProfile.biNumber}) já se encontra associado a outra Ficha Única nacional (${existingBiLock.matricula}).`,
          { existingInmateId: existingBiLock.inmateId, matricula: existingBiLock.matricula }
        );
      }
      const candidateCustody = resolveEffectiveCustodyState(candidate);
      assertRestorableCandidateState(
        candidateCustody,
        candidate.inmateId,
        candidate.profile.matricula,
        candidate.isTerminalClosure
      );
      existingInmate = candidate;
      finalInmateId = candidate.inmateId;
      finalMatricula = candidate.profile.matricula;
      baseVersion = (candidate.version ?? 1) + 1;
    } else if (existingBiLock) {
      assertRestorableCandidateState(
        existingBiLock.activeCustodyState,
        existingBiLock.inmateId,
        existingBiLock.matricula
      );
      if (!payload.reentry) {
        throw new StateMachineError(
          409,
          'IDENTITY_REENTRY_CONFIRMATION_REQUIRED',
          `Recluso já cadastrado no sistema nacional (${existingBiLock.matricula}). Confirme restauração da mesma FUR.`,
          { existingInmateId: existingBiLock.inmateId, matricula: existingBiLock.matricula }
        );
      }
      finalInmateId = existingBiLock.inmateId;
      finalMatricula = existingBiLock.matricula;
    } else if (existingAltDocLock) {
      finalInmateId = existingAltDocLock.inmateId;
      finalMatricula = existingAltDocLock.matricula;
    } else if (existingMatLock) {
      assertRestorableCandidateState(
        existingMatLock.activeCustodyState,
        existingMatLock.inmateId,
        existingMatLock.matricula
      );
      if (!payload.reentry) {
        throw new StateMachineError(
          409,
          'IDENTITY_REENTRY_CONFIRMATION_REQUIRED',
          `Recluso já cadastrado no sistema nacional (${existingMatLock.matricula}). Confirme restauração da mesma FUR.`,
          { existingInmateId: existingMatLock.inmateId, matricula: existingMatLock.matricula }
        );
      }
      finalInmateId = existingMatLock.inmateId;
      finalMatricula = existingMatLock.matricula;
    } else if (!matriculaSnap.empty) {
      const existingByMat = matriculaSnap.docs[0].data() as NationalInmateIndexItem;
      const existingState =
        existingByMat.custodyState ||
        (existingByMat.custodyStatus === 'LIBERTADO'
          ? 'LIBERTADO'
          : existingByMat.custodyStatus === 'EVADIDO'
          ? 'EVADIDO'
          : existingByMat.custodyStatus === 'FALECIDO'
          ? 'FALECIDO'
          : 'ATIVO_NA_UNIDADE');
      assertRestorableCandidateState(
        existingState as CustodyState,
        existingByMat.inmateId,
        existingByMat.matricula
      );
      if (payload.reentry && existingState === 'LIBERTADO') {
        finalInmateId = existingByMat.inmateId;
        finalMatricula = existingByMat.matricula;
      } else {
        throw new StateMachineError(
          409,
          'IDENTITY_CONFLICT',
          `Matrícula ${finalMatricula} já atribuída a outra Ficha Única (${existingByMat.inmateId}).`,
          { existingInmateId: existingByMat.inmateId, matricula: finalMatricula }
        );
      }
    }

    const inmateRef = db.collection('pnap_inmates').doc(finalInmateId);
    const procsRef = inmateRef.collection('judicial_processes');

    if (!existingInmate) {
      const inmateSnap = await tx.get(inmateRef);
      if (inmateSnap.exists) {
        const loaded = inmateSnap.data() as Inmate;
        const loadedCustody = resolveEffectiveCustodyState(loaded);
        if (!payload.reentry && !existingBiLock && !existingMatLock && !existingAltDocLock) {
          throw new StateMachineError(
            409,
            'INMATE_ID_ALREADY_EXISTS',
            `Ficha Única ${finalInmateId} já existe.`
          );
        }
        assertRestorableCandidateState(
          loadedCustody,
          loaded.inmateId,
          loaded.profile.matricula,
          loaded.isTerminalClosure
        );
        existingInmate = loaded;
        finalMatricula = loaded.profile.matricula;
        baseVersion = (existingInmate.version ?? 1) + 1;
      }
    }

    if (existingInmate && !payload.identityValidated) {
      throw new StateMachineError(
        400,
        'IDENTITY_VALIDATION_REQUIRED',
        'Toda restauração de arquivo inativo exige validação prévia de identidade confirmada.'
      );
    }

    const candidateBiForLock =
      isMeaningfulBi(existingInmate?.profile.biNumber) &&
      (!existingInmate?.profile.idDocumentType || existingInmate.profile.idDocumentType === 'BI')
        ? existingInmate!.profile.biNumber
        : effectiveIncomingBi;
    const canonicalLockKey = buildIdentityLockKey(candidateBiForLock, finalMatricula);
    const previousLockKey = existingInmate
      ? existingInmate.identityLockKey ||
        buildIdentityLockKey(existingInmate.profile.biNumber, existingInmate.profile.matricula)
      : undefined;
    const prevMatLockKey = buildIdentityLockKey('', finalMatricula);

    const [existingProcsSnap, canonicalLockSnap] = await Promise.all([
      existingInmate ? tx.get(procsRef) : Promise.resolve(null),
      canonicalLockKey === initialLockKey
        ? Promise.resolve(lockSnapInitial)
        : canonicalLockKey === provisionalMatLockKey && matLockSnap
        ? Promise.resolve(matLockSnap)
        : tx.get(db.collection('pnap_identity_locks').doc(canonicalLockKey))
    ]);

    if (canonicalLockSnap && canonicalLockSnap.exists) {
      const canonicalLock = canonicalLockSnap.data() as IdentityLock;
      if (canonicalLock.inmateId !== finalInmateId) {
        throw new StateMachineError(
          409,
          'IDENTITY_CONFLICT',
          `Lock de identidade nacional (${canonicalLockKey}) já pertence à Ficha Única ${canonicalLock.matricula}.`,
          { existingInmateId: canonicalLock.inmateId, matricula: canonicalLock.matricula }
        );
      }
    }

    const existingProcs: JudicialProcess[] = existingProcsSnap
      ? existingProcsSnap.docs.map((d) => d.data() as JudicialProcess)
      : [];

    const nowIso = new Date().toISOString();
    let validatedHealthAlerts = existingInmate?.healthAlerts;
    if (payload.healthAlerts) {
      const alertCheck = validateAndBuildOperationalHealthAlerts(payload.healthAlerts, {
        callerRole: actor.user.assignments.role,
        nowIso
      });
      if (!alertCheck.ok) {
        throw new StateMachineError(400, alertCheck.code, alertCheck.message);
      }
      validatedHealthAlerts = alertCheck.alerts;
    }

    const admissionId = payload.admission?.admissionId || uniqueId('adm');
    const cycleId = uniqueId('cyc');
    const legalStatus: Exclude<LegalStatus, 'EXTINTO'> =
      payload.legal?.legalStatus || 'PREVENTIVO';
    const resolvedGender: 'M' | 'F' =
      existingInmate?.profile.gender || payload.profile?.gender || 'M';

    const allocated = allocateCellInEstablishment(establishment, {
      inmateId: finalInmateId,
      gender: resolvedGender,
      dateOfBirth: incomingProfile.dateOfBirth || existingInmate?.profile.dateOfBirth,
      ageYears: ageEval.ageYears,
      legalStatus,
      allocationType: payload.admission?.allocationType,
      // P1.4: 1.ª admissão (e ingresso inicial) é SEMPRE provisória no servidor — ignora isInitialTriage=false/DEFINITIVA do cliente
      isInitialTriage: !existingInmate ? true : payload.isInitialTriage !== false,
      provisionalLocationLabel: payload.admission?.provisionalLocationLabel,
      provisionalReason: payload.admission?.provisionalReason,
      preferredPavilionId: payload.pavilionId,
      preferredBlockId: payload.blockId,
      preferredCellId: payload.cellId,
      blockIfAlreadyOccupyingAnyCell: !existingInmate
    });

    const entryReason: AdmissionCycleEntryReason = !existingInmate
      ? 'PRIMEIRA_ADMISSAO'
      : payload.reentryReason ||
        (payload.linkedParoleProcessId
          ? 'REVOGACAO_LIBERDADE_CONDICIONAL'
          : 'REINTERNAMENTO_APOS_LIBERTACAO');

    const incomingProcessNumber = payload.admission?.processNumber?.trim() || `PROC-${Date.now()}`;
    const procsToWrite: JudicialProcess[] = [];
    let updatedExistingProcs = [...existingProcs];
    let linkedParoleProcId: string | undefined;

    if (entryReason === 'REVOGACAO_LIBERDADE_CONDICIONAL') {
      const targetParoleProc = payload.linkedParoleProcessId
        ? updatedExistingProcs.find((p) => p.processId === payload.linkedParoleProcessId)
        : updatedExistingProcs.find((p) => p.suspendedForParole);

      if (!targetParoleProc) {
        throw new StateMachineError(
          400,
          'PAROLE_PROCESS_NOT_FOUND',
          'Revogação de liberdade condicional exige um processo anterior com vínculo de liberdade condicional.'
        );
      }

      const paroleExitIso =
        targetParoleProc.paroleDate ||
        existingInmate?.lastExitDate ||
        targetParoleProc.startDate ||
        nowIso.split('T')[0];
      const revokedAtIso = (payload.admission?.admissionDate || nowIso).slice(0, 10);
      const revCalc = computeRevokedParoleLiquidation(
        {
          processId: targetParoleProc.processId,
          processNumber: targetParoleProc.processNumber,
          startDate: targetParoleProc.startDate || revokedAtIso,
          penaAnos: targetParoleProc.totalSentenceYears,
          penaMeses: targetParoleProc.totalSentenceMonths,
          penaDias: targetParoleProc.totalSentenceDays,
          diasDetracao: targetParoleProc.diasDetracao,
          detractionIntervals: targetParoleProc.detractionIntervals,
          diasFuga: targetParoleProc.diasFuga,
          diasPerdao: targetParoleProc.diasPerdao,
          crimeInadmissivelLc: targetParoleProc.crimeInadmissivelLc,
          crimeGraveTwoThirds: targetParoleProc.crimeGraveTwoThirds,
          jaBeneficiouLcAntes: true,
          reincidente: targetParoleProc.reincidente
        },
        paroleExitIso,
        revokedAtIso
      );
      const revOrder =
        payload.revocationOrderNumber?.trim() || payload.admission?.mandateNumber?.trim() || 'REVOGAÇÃO LC';
      const revHistoryEntry: JudicialDecisionHistoryEntry = {
        id: uniqueId('dec'),
        kind: 'REVOGACAO_LC',
        referenceDoc: revOrder,
        courtOrAuthority: targetParoleProc.courtName,
        reason: `Revogação de Liberdade Condicional (${revCalc.daysOutOnParoleNotCounted}d fora não descontados; remanescente ${revCalc.remainingDays}d; novo termo ${revCalc.newDataTermoPena}).`,
        date: revokedAtIso,
        recordedAt: nowIso,
        recordedByUid: actor.user.uid,
        recordedByName: actor.user.profile.fullName,
        previousState: 'LIBERDADE_CONDICIONAL',
        newState: 'CONDENADO_ATIVO'
      };

      const reactivatedProc: JudicialProcess = {
        ...targetParoleProc,
        provinceId,
        establishmentId,
        legalStatus: targetParoleProc.transitDate ? 'TRANSITO_EM_JULGADO' : 'CONDENADO',
        processPhaseStatus: 'CONDENADO_ATIVO',
        isActive: true,
        suspendedForParole: false,
        jaBeneficiouLcAntes: true,
        revokedAt: revokedAtIso,
        revocationOrderNumber: revOrder,
        revokedParoleRemainingDays: revCalc.remainingDays,
        endOfSentenceDate: revCalc.newDataTermoPena,
        decisaoJudicialLc: {
          ...(targetParoleProc.decisaoJudicialLc || {}),
          estado: 'REVOGADA',
          despachoRef: revOrder,
          dataDecisao: revokedAtIso
        },
        decisionsHistory: [revHistoryEntry, ...(targetParoleProc.decisionsHistory || [])],
        updatedAt: nowIso,
        updatedBy: actor.user.profile.fullName
      };
      linkedParoleProcId = reactivatedProc.processId;
      procsToWrite.push(reactivatedProc);
      updatedExistingProcs = updatedExistingProcs.map((p) =>
        p.processId === reactivatedProc.processId ? reactivatedProc : p
      );
    }

    const resolvedCourtName =
      payload.admission?.courtName?.trim() ||
      payload.admission?.disposalAuthority?.trim() ||
      payload.integrityCheck?.originEntity?.trim() ||
      '';
    const rawCrimeCategory = payload.legal?.crimeCategory?.trim() || '';
    const rawPenalArticle = payload.legal?.penalCodeArticle?.trim() || '';
    const hasClassifiedCpa =
      payload.legal?.penalClassificationStatus === 'CLASSIFICADA_CPA'
        ? isMeaningfulText(rawCrimeCategory) || isMeaningfulText(rawPenalArticle)
        : payload.legal?.penalClassificationStatus === 'PENDENTE_DE_DOCUMENTACAO'
        ? false
        : isMeaningfulText(rawCrimeCategory) && isMeaningfulText(rawPenalArticle);
    const penalClassificationStatus: PenalClassificationStatus = hasClassifiedCpa
      ? 'CLASSIFICADA_CPA'
      : 'PENDENTE_DE_DOCUMENTACAO';
    const effectiveCrimeCategory =
      penalClassificationStatus === 'CLASSIFICADA_CPA'
        ? rawCrimeCategory
        : rawCrimeCategory && isMeaningfulText(rawCrimeCategory)
        ? rawCrimeCategory
        : '';
    const effectivePenalArticle =
      penalClassificationStatus === 'CLASSIFICADA_CPA'
        ? rawPenalArticle
        : rawPenalArticle && isMeaningfulText(rawPenalArticle)
        ? rawPenalArticle
        : '';

    const shouldCreateConcurrentNewProcess =
      !existingInmate ||
      entryReason !== 'REVOGACAO_LIBERDADE_CONDICIONAL' ||
      !updatedExistingProcs.some(
        (p) =>
          normalizeCompactCode(p.processNumber) === normalizeCompactCode(incomingProcessNumber)
      );

    let primaryReturnedProcess: JudicialProcess;
    if (shouldCreateConcurrentNewProcess) {
      const processId = uniqueId('proc');
      const createdProc: JudicialProcess = {
        processId,
        inmateId: finalInmateId,
        provinceId,
        establishmentId,
        processNumber: incomingProcessNumber,
        courtName: resolvedCourtName,
        crimeCategory: effectiveCrimeCategory,
        penalCodeArticle: effectivePenalArticle,
        legalStatus,
        ...(payload.admission?.penalRegime ? { regime: payload.admission.penalRegime } : {}),
        ...(payload.admission?.sentenceAcordaoNumber?.trim()
          ? { sentenceAcordaoNumber: payload.admission.sentenceAcordaoNumber.trim() }
          : {}),
        ...(payload.admission?.sentenceDate?.trim()
          ? { sentenceDate: payload.admission.sentenceDate.trim() }
          : {}),
        ...(payload.admission?.transitDate?.trim()
          ? { transitDate: payload.admission.transitDate.trim() }
          : {}),
        totalSentenceYears: Number(payload.legal?.totalSentenceYears) || 0,
        totalSentenceMonths: Number(payload.legal?.totalSentenceMonths) || 0,
        startDate: payload.admission?.admissionDate || nowIso.split('T')[0],
        endOfSentenceDate: payload.legal?.endOfSentenceDate || '',
        eligibleParoleDate: payload.legal?.eligibleParoleDate || '',
        isActive: true,
        ...(payload.judicialRecidivismDeclared === true
          ? { judicialRecidivismDeclared: true }
          : {}),
        cycleId,
        updatedAt: nowIso,
        updatedBy: actor.user.profile.fullName
      };
      procsToWrite.push(createdProc);
      updatedExistingProcs.push(createdProc);
      primaryReturnedProcess = createdProc;
    } else {
      primaryReturnedProcess = procsToWrite[0] || updatedExistingProcs[0];
    }

    const allSyncedProcs = updatedExistingProcs.map((p) => ({
      ...p,
      provinceId,
      establishmentId
    }));
    const consolidation = consolidateLegalStatus(allSyncedProcs, legalStatus);
    const resolvedEffectiveLegalStatus: Exclude<LegalStatus, 'EXTINTO'> =
      consolidation.consolidatedLegalStatus === 'EXTINTO'
        ? legalStatus
        : consolidation.consolidatedLegalStatus;

    // Regra Inegociável #3: Nunca classificar automaticamente como reincidente jurídico
    const recidivismStatus: JudicialRecidivismStatus = !existingInmate
      ? 'PRIMARIO'
      : payload.judicialRecidivismDeclared === true
      ? 'REINCIDENCIA_DECLARADA_SENTENCA'
      : 'REINTERNAMENTO_OPERACIONAL_SEM_DECLARACAO';

    const priorCycles = closeOpenAdmissionCycles(
      ensureLegacyCyclesSeeded(existingInmate),
      existingInmate?.lastExitModality || 'CUMPRIMENTO_PENA',
      existingInmate?.lastExitDate || nowIso.split('T')[0],
      existingInmate?.lastExitDocumentNumber || 'ENCERRADO'
    );

    const newCycle: AdmissionCycle = {
      cycleId,
      cycleNumber: priorCycles.length + 1,
      entryReason,
      entryDate: payload.admission?.admissionDate || nowIso.split('T')[0],
      provinceId,
      establishmentId,
      processNumbers: Array.from(
        new Set([
          ...procsToWrite.map((p) => p.processNumber),
          ...(linkedParoleProcId
            ? updatedExistingProcs
                .filter((p) => p.processId === linkedParoleProcId)
                .map((p) => p.processNumber)
            : [])
        ])
      ),
      ...(linkedParoleProcId ? { linkedParoleProcessId: linkedParoleProcId } : {}),
      judicialRecidivismDeclared: Boolean(payload.judicialRecidivismDeclared),
      ...(payload.judicialRecidivismSentenceRef?.trim()
        ? { judicialRecidivismSentenceRef: payload.judicialRecidivismSentenceRef.trim() }
        : {}),
      ...(payload.notes?.trim() ? { notes: payload.notes.trim() } : {}),
      status: 'ATIVO',
      registeredBy: actor.user.profile.fullName
    };

    const mergedProfile = mergeLifetimeProfile(
      existingInmate?.profile,
      payload.profile!,
      finalInmateId,
      finalMatricula
    );
    mergedProfile.ageVerificationStatus = ageEval.ageVerificationStatus;
    if (ageEval.ageYears !== null) {
      mergedProfile.ageYearsAtEntry = ageEval.ageYears;
    }
    mergedProfile.menor18 = ageEval.menor18;
    if (incomingProfile.idDocumentType) {
      mergedProfile.idDocumentType = incomingProfile.idDocumentType;
    }
    if (incomingProfile.idDocumentNumber?.trim()) {
      mergedProfile.idDocumentNumber = incomingProfile.idDocumentNumber.trim();
    } else if (
      mergedProfile.biNumber &&
      (!mergedProfile.idDocumentType || mergedProfile.idDocumentType === 'BI')
    ) {
      mergedProfile.idDocumentNumber = mergedProfile.biNumber;
    }
    if (incomingProfile.noDocumentReason?.trim()) {
      mergedProfile.noDocumentReason = incomingProfile.noDocumentReason.trim();
    }
    if (incomingProfile.provisionalVerificationMethod?.trim()) {
      mergedProfile.provisionalVerificationMethod =
        incomingProfile.provisionalVerificationMethod.trim();
    }
    if (incomingProfile.filiationStatus) {
      mergedProfile.filiationStatus = incomingProfile.filiationStatus;
    }
    if (incomingProfile.residenceStatus) {
      mergedProfile.residenceStatus = incomingProfile.residenceStatus;
    }
    if (incomingProfile.residenceUnavailableReason?.trim()) {
      mergedProfile.residenceUnavailableReason = incomingProfile.residenceUnavailableReason.trim();
    }
    if (incomingProfile.contactStatus) {
      mergedProfile.contactStatus = incomingProfile.contactStatus;
    }
    if (incomingProfile.contactUnavailableReason?.trim()) {
      mergedProfile.contactUnavailableReason = incomingProfile.contactUnavailableReason.trim();
    }

    const docRefNum =
      payload.admission?.supportingDocumentNumber ||
      payload.admission?.executionOrderNumber ||
      payload.admission?.sentenceAcordaoNumber ||
      payload.admission?.mandateNumber;
    const isConvictedExec = payload.admission?.intakeFraming === 'CONDENADO_EXECUCAO_PENA';
    const newGuideDoc = docRefNum
      ? [
          {
            documentId: `doc-adm-${Date.now()}`,
            title: isConvictedExec
              ? `Ciclo #${newCycle.cycleNumber} (${entryReason}) · Execução/Sentença ${docRefNum}`
              : `Ciclo #${newCycle.cycleNumber} (${entryReason}) · ${payload.admission?.supportingDocumentType || 'Documento Judicial'} ${docRefNum}`,
            type: isConvictedExec ? ('CERTIDAO_SENTENCA' as const) : ('GUIA_CONDUCAO' as const),
            uploadDate: payload.admission?.admissionDate || nowIso.split('T')[0],
            fileSize: 'Digital (PNAP)'
          }
        ]
      : [];

    const effectiveLockKey = buildIdentityLockKey(
      !mergedProfile.idDocumentType || mergedProfile.idDocumentType === 'BI'
        ? mergedProfile.biNumber
        : '',
      finalMatricula
    );
    const effectiveAltDocLockKey = buildAlternativeDocLockKey(
      mergedProfile.idDocumentType,
      mergedProfile.idDocumentNumber || mergedProfile.biNumber
    );

    // Comunicações Urgentes & Pendências Estruturadas (Regras 1, 2, 3, 4, 5, 6, 7, 8, 9)
    const urgentCommunications: UrgentCommunicationRecord[] = [];
    const pendencies: AdmissionPendencyItem[] = [];
    const actorMeta = {
      uid: actor.user.uid,
      fullName: actor.user.profile.fullName,
      role: actor.user.assignments.role
    };

    const addPendency = (
      category: AdmissionPendencyItem['category'],
      title: string,
      description: string,
      options?: { blockingHomologation?: boolean; legalRef?: string }
    ) => {
      pendencies.push({
        pendencyId: uniqueId('pend'),
        category,
        status: 'ABERTA',
        title,
        description,
        ...(options?.blockingHomologation !== undefined
          ? { blockingHomologation: options.blockingHomologation }
          : {}),
        ...(options?.legalRef ? { legalRef: options.legalRef } : {}),
        openedAt: nowIso,
        openedByUid: actor.user.uid,
        openedByName: actor.user.profile.fullName,
        openedByRole: actor.user.assignments.role
      });
    };

    if (resolvedIntegrityStatus === 'COM_FERIMENTOS') {
      urgentCommunications.push(
        buildUrgentCommunicationRecord({
          communicationId: uniqueId('comm'),
          trigger: 'COM_FERIMENTOS',
          modality: rawModality,
          summary: `Admissão com ferimentos visíveis sinalizados à portaria para ${mergedProfile.fullName} (${finalMatricula}). Assistência médica imediata obrigatória.`,
          actor: actorMeta,
          nowIso,
          courtName: resolvedCourtName,
          originEntity: payload.integrityCheck?.originEntity,
          recipientEntityOverride: payload.recipientEntityOverride
        })
      );
      addPendency(
        'TRIAGEM_CLINICA',
        'Avaliação Médica Imediata por Ferimentos à Entrada',
        'Entrada com ferimentos visíveis (COM_FERIMENTOS): requer exame clínico imediato e registo médico em sigilo pela Equipa de Saúde.',
        { blockingHomologation: false, legalRef: 'Lei n.º 8/08 & NEP Saúde' }
      );
    } else if (resolvedIntegrityStatus === 'NAO_AVALIADO') {
      addPendency(
        'INTEGRIDADE_AVALIACAO',
        'Avaliação de Integridade Física Pendente',
        'Momento Zero registado como NAO_AVALIADO: requer verificação física e clínica posterior.',
        { blockingHomologation: false }
      );
    }

    if (
      titleCheck.resolvedTitleStatus === 'IRREGULAR_EM_REVISAO' ||
      titleCheck.resolvedTitleStatus === 'PENDENTE_ESCLARECIMENTO'
    ) {
      addPendency(
        'TITULO_LEGITIMADOR',
        titleCheck.resolvedTitleStatus === 'IRREGULAR_EM_REVISAO'
          ? 'Título Legitimador Irregular / Em Revisão'
          : 'Título Legitimador Pendente de Esclarecimento',
        titleCheck.missingElements.length > 0
          ? `Elementos pendentes no título (${rawModality}): ${titleCheck.missingElements.join(', ')}.`
          : `Título legitimador sinalizado como ${titleCheck.resolvedTitleStatus}.`,
        {
          blockingHomologation: titleCheck.resolvedTitleStatus === 'IRREGULAR_EM_REVISAO',
          legalRef: 'Lei n.º 8/08, art. 13.º'
        }
      );
      if (titleCheck.resolvedTitleStatus === 'IRREGULAR_EM_REVISAO') {
        urgentCommunications.push(
          buildUrgentCommunicationRecord({
            communicationId: uniqueId('comm'),
            trigger: 'TITULO_IRREGULAR',
            modality: rawModality,
            summary: `Título legitimador IRREGULAR_EM_REVISAO na admissão de ${mergedProfile.fullName} (${finalMatricula}).`,
            actor: actorMeta,
            nowIso,
            courtName: resolvedCourtName,
            originEntity: payload.integrityCheck?.originEntity,
            recipientEntityOverride: payload.recipientEntityOverride
          })
        );
      }
    }

    if (penalClassificationStatus === 'PENDENTE_DE_DOCUMENTACAO') {
      addPendency(
        'DOCUMENTACAO_PENAL',
        'Tipificação Penal (CPA) Pendente de Documentação',
        'Entrada admitida sem tipificação CPA definitiva (Decreto Executivo n.º 272/16, art. 7.º). Anexar certidão/enquadramento CPA sem inventar artigos.',
        { blockingHomologation: true, legalRef: 'Dec. Exec. n.º 272/16, art. 7.º' }
      );
    }

    if (ageEval.needsAgePendency) {
      addPendency(
        'IDADE_APURAMENTO',
        'Apuramento Formal de Idade Pendente',
        'Idade registada como DESCONHECIDA à entrada; requer apuramento documental/etário para confirmar separação etária (Lei n.º 38/20, art. 17.º).',
        { blockingHomologation: true, legalRef: 'Lei n.º 38/20, art. 17.º' }
      );
    }

    if (mergedProfile.idDocumentType === 'SEM_DOCUMENTO') {
      addPendency(
        'IDENTIFICACAO',
        'Regularização de Identificação Civil (Sem Documento)',
        `Admissão provisória SEM_DOCUMENTO (${mergedProfile.noDocumentReason || 'sem motivo'}). Requer recolha/regularização de BI ou documento equivalente.`,
        { blockingHomologation: true }
      );
    }

    const endorsementApplicable = isWarrantEndorsementApplicable(rawModality);
    const resolvedEndorsementStatus: WarrantEndorsementStatus = !endorsementApplicable
      ? 'NAO_APLICAVEL'
      : payload.integrityCheck?.warrantEndorsementStatus === 'AVERBADO' ||
        payload.integrityCheck?.warrantEndorsementStatus === 'PENDENTE' ||
        payload.integrityCheck?.warrantEndorsementStatus === 'NAO_APLICAVEL'
      ? payload.integrityCheck.warrantEndorsementStatus
      : payload.integrityCheck?.warrantReverseEndorsed === true
      ? 'AVERBADO'
      : 'PENDENTE';

    if (endorsementApplicable && resolvedEndorsementStatus === 'PENDENTE') {
      addPendency(
        'AVERBAMENTO_MANDADO',
        'Averbamento no Verso do Mandado Pendente',
        'Confirmar averbamento de entrega/receção no verso do título na Portaria.',
        { blockingHomologation: false }
      );
    }

    if (
      mergedProfile.filiationStatus === 'NAO_DECLARADO' ||
      mergedProfile.filiationStatus === 'DESCONHECIDO'
    ) {
      addPendency(
        'ADMINISTRATIVO_FILIACAO',
        'Filiação Administrativa Pendente',
        `Estado registado: ${mergedProfile.filiationStatus}. Completar após apuramento administrativo.`
      );
    }
    if (
      mergedProfile.residenceStatus === 'NAO_DECLARADO' ||
      mergedProfile.residenceStatus === 'DESCONHECIDO' ||
      mergedProfile.residenceStatus === 'SEM_MORADA_FIXA'
    ) {
      addPendency(
        'ADMINISTRATIVO_MORADA',
        'Morada de Residência Pendente / Sem Morada Fixa',
        `Estado registado: ${mergedProfile.residenceStatus}${mergedProfile.residenceUnavailableReason ? ` (${mergedProfile.residenceUnavailableReason})` : ''}.`
      );
    }
    if (
      mergedProfile.contactStatus === 'NAO_DECLARADO' ||
      mergedProfile.contactStatus === 'DESCONHECIDO' ||
      mergedProfile.contactStatus === 'SEM_CONTACTO'
    ) {
      addPendency(
        'ADMINISTRATIVO_CONTACTO',
        'Contacto Familiar / Emergência Pendente',
        `Estado registado: ${mergedProfile.contactStatus}${mergedProfile.contactUnavailableReason ? ` (${mergedProfile.contactUnavailableReason})` : ''}.`
      );
    }

    if (validatedHealthAlerts?.confidentialityAckStatus === 'PENDENTE') {
      addPendency(
        'SIGILO_CLINICO',
        'Declaração de Sigilo Clínico Pendente',
        'Triagem operacional registada com sigilo clínico PENDENTE de confirmação formal.'
      );
    }

    if (allocated.pendingDefinitiveCell) {
      addPendency(
        'ALOCACAO_DEFINITIVA',
        'Afetação Definitiva de Cela Pendente (Pós-Triagem 30d)',
        `Colocação física atual: ${allocated.physicalPlacementStatus} (${allocated.physicalLocationLabel}). Transição para DEFINITIVA requer AFETACAO_DEFINITIVA.`
      );
    }

    const newInmate: Inmate = {
      ...(existingInmate || {}),
      ...(payload as Inmate),
      inmateId: finalInmateId,
      provinceId,
      establishmentId,
      pavilionId: allocated.pavilionId,
      blockId: allocated.blockId,
      cellId: allocated.cellId,
      profile: mergedProfile,
      admission: {
        ...payload.admission!,
        admissionId,
        courtName: resolvedCourtName,
        admissionModality: rawModality,
        titleValidationStatus: titleCheck.resolvedTitleStatus,
        penalClassificationStatus,
        initialPavilionId: allocated.pavilionId,
        allocationType: allocated.allocationType,
        physicalPlacementStatus: allocated.physicalPlacementStatus,
        pendingDefinitiveCell: allocated.pendingDefinitiveCell,
        physicalLocationLabel: allocated.physicalLocationLabel,
        ...(allocated.provisionalLocationLabel
          ? { provisionalLocationLabel: allocated.provisionalLocationLabel }
          : {}),
        ...(allocated.provisionalReason ? { provisionalReason: allocated.provisionalReason } : {}),
        triageStartedAt: payload.admission?.triageStartedAt || nowIso,
        triageSlaDueAt:
          payload.admission?.triageSlaDueAt ||
          new Date(Date.now() + TRIAGE_SLA_DAYS * 86400000).toISOString(),
        allocationHistory: applyAtomicAllocationHistoryCloseAndOpen({
          existingHistory: existingInmate?.admission?.allocationHistory,
          inmate: {
            ...(existingInmate || {}),
            inmateId: finalInmateId,
            pavilionId: allocated.pavilionId,
            blockId: allocated.blockId,
            cellId: allocated.cellId,
            admission: {
              ...(payload.admission as Inmate['admission']),
              admissionId
            }
          } as Inmate,
          movInternaTipo: 'ALOCACAO_INICIAL_TRIAGEM',
          pavilionId: allocated.pavilionId,
          pavilionName: allocated.pavilionName,
          blockId: allocated.blockId,
          cellId: allocated.cellId,
          cellCode: allocated.cellCode,
          regime: normalizePrisonRegime(payload.admission?.penalRegime),
          startedAt: nowIso,
          reason: existingInmate
            ? 'Alocação inicial de reingresso (Triagem 30d)'
            : 'Alocação inicial de entrada (Triagem 30d)',
          documentNumber: payload.admission?.mandateNumber || payload.admission?.processNumber,
          authorizedByUid: actor.user.uid,
          authorizedByName: actor.user.profile.fullName
        }),
        intakeOfficer: actor.user.profile.fullName
      },
      legal: {
        ...(payload.legal as Inmate['legal']),
        crimeCategory: effectiveCrimeCategory,
        penalCodeArticle: effectivePenalArticle,
        penalClassificationStatus,
        titleValidationStatus: titleCheck.resolvedTitleStatus,
        legalStatus: resolvedEffectiveLegalStatus
      },
      // Regra de ouro: preserva todo o histórico vitalício da FUR em reentradas e mantém sigilo clínico na raiz
      health: existingInmate?.health || {
        bloodType: 'N/D',
        chronicDiseases: [],
        allergies: validatedHealthAlerts?.allergyFlags || [],
        dailyMedication: [],
        mentalHealthStatus: '[SIGILO CLÍNICO — AGUARDA TRIAGEM HEALTH_SPECIALIST]',
        lastMedicalCheckup: nowIso.split('T')[0],
        dietaryRestrictions: validatedHealthAlerts?.dietFlags?.join(', ') || 'Comum'
      },
      ...(validatedHealthAlerts ? { healthAlerts: validatedHealthAlerts } : {}),
      ...(payload.fieldAuditTrail?.length || existingInmate?.fieldAuditTrail?.length
        ? {
            fieldAuditTrail: [
              ...(payload.fieldAuditTrail || []),
              ...(existingInmate?.fieldAuditTrail || [])
            ]
          }
        : {}),
      rehabilitation: existingInmate?.rehabilitation || payload.rehabilitation!,
      disciplinary:
        existingInmate?.disciplinary ||
        payload.disciplinary || { infractionsCount: 0, sanctionHistory: [] },
      incidents: existingInmate?.incidents || payload.incidents || [],
      postInstitutional: existingInmate?.postInstitutional || payload.postInstitutional!,
      documents: [...newGuideDoc, ...(existingInmate?.documents || payload.documents || [])],
      visitors: existingInmate?.visitors || payload.visitors || [],
      visits: existingInmate?.visits || payload.visits || [],
      currentStatus: 'ATIVO',
      custodyState: 'ATIVO_NA_UNIDADE',
      physicalPlacementStatus: allocated.physicalPlacementStatus,
      consolidatedLegalStatus: consolidation.consolidatedLegalStatus,
      activeProcessesCount: consolidation.activeProcessesCount,
      identityLockKey: effectiveLockKey,
      ...(effectiveAltDocLockKey ? { alternativeDocLockKey: effectiveAltDocLockKey } : {}),
      pendingDocumentations: [
        ...pendencies,
        ...(existingInmate?.pendingDocumentations || []).filter((p) => p.status === 'RESOLVIDA')
      ],
      ...(urgentCommunications.length > 0 || existingInmate?.urgentCommunications?.length
        ? {
            urgentCommunications: [
              ...urgentCommunications,
              ...(existingInmate?.urgentCommunications || [])
            ]
          }
        : {}),
      admissionCycles: [...priorCycles, newCycle],
      reentryCount: existingInmate ? (existingInmate.reentryCount || 0) + 1 : 0,
      judicialRecidivismStatus: recidivismStatus,
      isTerminalClosure: false,
      version: baseVersion,
      lastMovementAt: nowIso,
      updatedAt: nowIso,
      updatedBy: actor.user.profile.fullName
    };
    delete newInmate.activePass;
    delete newInmate.pendingTransferId;

    const identityLock: IdentityLock = {
      lockKey: effectiveLockKey,
      inmateId: finalInmateId,
      matricula: finalMatricula,
      normalizedMatricula: normalizeCanonicalIdentityCode(finalMatricula),
      normalizedBiNumber: normalizeCanonicalIdentityCode(
        !mergedProfile.idDocumentType || mergedProfile.idDocumentType === 'BI'
          ? isMeaningfulBi(mergedProfile.biNumber)
            ? mergedProfile.biNumber
            : finalMatricula
          : finalMatricula
      ),
      ...(mergedProfile.idDocumentType ? { idDocumentType: mergedProfile.idDocumentType } : {}),
      ...(mergedProfile.idDocumentNumber
        ? { normalizedDocumentNumber: normalizeCanonicalIdentityCode(mergedProfile.idDocumentNumber) }
        : {}),
      fullNameNormalized: newInmate.profile.fullName.trim().toUpperCase(),
      activeCustodyState: 'ATIVO_NA_UNIDADE',
      lastUpdated: nowIso
    };

    const altIdentityLock: IdentityLock | null = effectiveAltDocLockKey
      ? {
          lockKey: effectiveAltDocLockKey,
          inmateId: finalInmateId,
          matricula: finalMatricula,
          normalizedMatricula: normalizeCanonicalIdentityCode(finalMatricula),
          normalizedBiNumber: normalizeCanonicalIdentityCode(
            mergedProfile.idDocumentNumber || mergedProfile.biNumber || finalMatricula
          ),
          idDocumentType: mergedProfile.idDocumentType,
          normalizedDocumentNumber: normalizeCanonicalIdentityCode(
            mergedProfile.idDocumentNumber || mergedProfile.biNumber || ''
          ),
          fullNameNormalized: newInmate.profile.fullName.trim().toUpperCase(),
          activeCustodyState: 'ATIVO_NA_UNIDADE',
          lastUpdated: nowIso
        }
      : null;

    const indexItem = buildBuiltNationalIndexRecord(
      newInmate,
      establishment.name,
      allocated.cellCode,
      nowIso
    );

    const livroEntradaNumber =
      payload.admission?.livroEntradaNumber?.trim() || generateLivroEntradaNumber(provinceId);
    const processoIndividualNumber =
      payload.admission?.processoIndividualNumber?.trim() ||
      generateProcessoIndividualNumber(provinceId);
    const boletimBiograficoNumber =
      payload.admission?.boletimBiograficoNumber?.trim() || generateBoletimBiograficoNumber(provinceId);
    const modelo4Number =
      payload.admission?.modelo4Number?.trim() || generateModelo4Number(provinceId);
    const isPreventiveOrDetained =
      resolvedEffectiveLegalStatus === 'PREVENTIVO' ||
      resolvedEffectiveLegalStatus === 'RECORRENTE' ||
      payload.admission?.detentionCategory === 'DETIDO_PREVENTIVO';
    const modelo4ANumber = isPreventiveOrDetained
      ? payload.admission?.modelo4ANumber?.trim() || generateModelo4ANumber(provinceId)
      : undefined;

    const penaltyMilestones = !isPreventiveOrDetained
      ? computeSentenceMilestones(
          payload.admission?.sentenceCountStartDate || nowIso.split('T')[0],
          Number(newInmate.legal.totalSentenceYears) || 0,
          Number(newInmate.legal.totalSentenceMonths) || 0
        )
      : null;

    const foreignerFlag = isForeignNationality(newInmate.profile.nationality);
    if (foreignerFlag) {
      newInmate.profile.isForeigner = true;
    }

    const builtIntegrityCheck: AdmissionPhysicalIntegrityCheck = {
      integrityStatus: resolvedIntegrityStatus,
      ...(resolvedIntegrityStatus === 'COM_FERIMENTOS'
        ? { hasVisibleInjuries: true }
        : resolvedIntegrityStatus === 'SEM_FERIMENTOS_VISIVEIS'
        ? { hasVisibleInjuries: false }
        : {}),
      ...(payload.integrityCheck?.integrityNotes?.trim()
        ? { integrityNotes: payload.integrityCheck.integrityNotes.trim() }
        : {}),
      ...(payload.integrityCheck?.medicalOriginCertificateNumber?.trim()
        ? {
            medicalOriginCertificateNumber:
              payload.integrityCheck.medicalOriginCertificateNumber.trim(),
            medicalOriginCertificateAttached: Boolean(
              payload.integrityCheck.medicalOriginCertificateAttached ?? true
            )
          }
        : {}),
      acuteHealthFlag: Boolean(
        resolvedIntegrityStatus === 'COM_FERIMENTOS' || payload.integrityCheck?.acuteHealthFlag
      ),
      ...(payload.integrityCheck?.escortingOfficerName?.trim()
        ? { escortingOfficerName: payload.integrityCheck.escortingOfficerName.trim() }
        : {}),
      ...(payload.integrityCheck?.escortingOfficerRank?.trim()
        ? { escortingOfficerRank: payload.integrityCheck.escortingOfficerRank.trim() }
        : {}),
      ...(payload.integrityCheck?.escortingOfficerOrgan?.trim()
        ? { escortingOfficerOrgan: payload.integrityCheck.escortingOfficerOrgan.trim() }
        : {}),
      ...(payload.integrityCheck?.originEntity?.trim()
        ? { originEntity: payload.integrityCheck.originEntity.trim() }
        : {}),
      ...(payload.integrityCheck?.portariaDocumentType?.trim()
        ? { portariaDocumentType: payload.integrityCheck.portariaDocumentType.trim() }
        : {}),
      ...(payload.integrityCheck?.portariaDocumentNumber?.trim()
        ? { portariaDocumentNumber: payload.integrityCheck.portariaDocumentNumber.trim() }
        : {}),
      warrantEndorsementStatus: resolvedEndorsementStatus,
      warrantReverseEndorsed: resolvedEndorsementStatus === 'AVERBADO',
      checkedAt: nowIso,
      checkedByUid: actor.user.uid,
      checkedByName: actor.user.profile.fullName
    };

    const hasInlineIntakeProperty = Boolean(
      payload.intakeProperty &&
        (payload.intakeProperty.biometricsCaptured ||
          payload.intakeProperty.fingerprintCaptured ||
          payload.intakeProperty.clothingItems?.trim() ||
          payload.intakeProperty.personalObjects?.trim() ||
          Number(payload.intakeProperty.cashAoa || 0) > 0)
    );

    const builtIntakeProperty: AdmissionIntakeProperty | undefined = hasInlineIntakeProperty
      ? {
          receiptNumber:
            payload.intakeProperty?.receiptNumber?.trim() ||
            generateEspolioReceiptNumber(provinceId),
          uniformAutoNumber:
            payload.intakeProperty?.uniformAutoNumber?.trim() ||
            generateUniformAutoNumber(provinceId),
          modelo12_17Number:
            payload.intakeProperty?.modelo12_17Number?.trim() ||
            generateModelo12_17Number(provinceId),
          clothingItems: payload.intakeProperty?.clothingItems?.trim() || 'Vestuário padrão',
          personalObjects: payload.intakeProperty?.personalObjects?.trim() || 'Nenhum objeto retido',
          mobilePhones: payload.intakeProperty?.mobilePhones?.trim() || 'Nenhum',
          cashAoa: Math.max(0, Number(payload.intakeProperty?.cashAoa) || 0),
          signedByInmate: Boolean(payload.intakeProperty?.signedByInmate ?? true),
          internalIdCardNumber:
            payload.intakeProperty?.internalIdCardNumber?.trim() ||
            generateInternalIdCardNumber(provinceId),
          biometricsCaptured: Boolean(
            payload.intakeProperty?.biometricsCaptured || mergedProfile.fingerprintCaptured
          ),
          leftProfileCaptured: Boolean(
            payload.intakeProperty?.leftProfileCaptured || mergedProfile.leftProfilePhotoUrl
          ),
          rightProfileCaptured: Boolean(
            payload.intakeProperty?.rightProfileCaptured || mergedProfile.rightProfilePhotoUrl
          ),
          fingerprintCaptured: Boolean(
            payload.intakeProperty?.fingerprintCaptured || mergedProfile.fingerprintCaptured
          ),
          ...(payload.intakeProperty?.distinguishingMarks?.trim() ||
          mergedProfile.distinguishingMarks?.trim()
            ? {
                distinguishingMarks:
                  payload.intakeProperty?.distinguishingMarks?.trim() ||
                  mergedProfile.distinguishingMarks?.trim()
              }
            : {}),
          collectedAt: nowIso,
          collectedByUid: actor.user.uid,
          collectedByName: actor.user.profile.fullName
        }
      : undefined;

    const initialStage: AdmissionWorkflowStage = builtIntakeProperty
      ? 'CELA_TRIAGEM_ATRIBUIDA'
      : 'ENTRADA_REGISTADA';

    const stageHistory: AdmissionStageHistoryEntry[] = [
      {
        stage: 'ENTRADA_REGISTADA',
        timestamp: nowIso,
        actorUid: actor.user.uid,
        actorName: actor.user.profile.fullName,
        actorRole: actor.user.assignments.role,
        detail: `Livro ${livroEntradaNumber} · PI ${processoIndividualNumber} · ${boletimBiograficoNumber} · ${modelo4Number}${modelo4ANumber ? ` · ${modelo4ANumber}` : ''} · Título: ${titleCheck.resolvedTitleStatus} · CPA: ${penalClassificationStatus}`
      },
      ...(builtIntakeProperty
        ? [
            {
              stage: 'BIOMETRIA_ESPOLIO_OK' as const,
              timestamp: nowIso,
              actorUid: actor.user.uid,
              actorName: actor.user.profile.fullName,
              actorRole: actor.user.assignments.role,
              detail: `Talão ${builtIntakeProperty.receiptNumber} · Cartão ${builtIntakeProperty.internalIdCardNumber}`
            },
            {
              stage: 'CELA_TRIAGEM_ATRIBUIDA' as const,
              timestamp: nowIso,
              actorUid: actor.user.uid,
              actorName: actor.user.profile.fullName,
              actorRole: actor.user.assignments.role,
              detail: allocated.physicalLocationLabel
            }
          ]
        : [])
    ];

    const operationalAlerts: string[] = [];
    if (validatedHealthAlerts?.suicideRisk) operationalAlerts.push('Vigilância Anti-Autoagressão');
    if (validatedHealthAlerts?.infectiousRisk) operationalAlerts.push('Isolamento Sanitário Preventivo');
    if (validatedHealthAlerts?.mobilityRestricted) operationalAlerts.push('Acessibilidade / Piso Térreo');
    if (resolvedIntegrityStatus === 'COM_FERIMENTOS') {
      operationalAlerts.push('Lesões à Entrada · Assistência Médica Imediata Obrigatória');
    }

    const initialMedicalTriage72h: AdmissionMedicalTriage72h = {
      status: 'PENDENTE',
      ...(builtIntegrityCheck.acuteHealthFlag ? { immediateRequired: true } : {}),
      dueAt: computeSla72hDeadline(nowIso),
      ...(validatedHealthAlerts?.infectiousRisk
        ? {
            isolationRequested: true,
            isolationRequestedReason: 'Sinalização sanitária preventiva à admissão',
            isolationRequestedBy: actor.user.profile.fullName
          }
        : {}),
      ...(operationalAlerts.length > 0 ? { operationalRiskAlerts: operationalAlerts } : {})
    };

    const initialCourtRequestTask: AdmissionCourtRequestTask = {
      status: 'PENDENTE',
      dueAt15Days: computeSlaDaysDeadline(nowIso, 15),
      dueAt30Days: computeSlaDaysDeadline(nowIso, 30)
    };

    const initialObservationAct: AdmissionObservationAct = {
      status: 'PENDENTE',
      dueAt30Days: computeSlaDaysDeadline(nowIso, 30)
    };

    newInmate.admission = {
      ...newInmate.admission,
      livroEntradaNumber,
      processoIndividualNumber,
      boletimBiograficoNumber,
      modelo4Number,
      ...(modelo4ANumber ? { modelo4ANumber } : {}),
      ...(penaltyMilestones
        ? {
            penaltyQuarterDate: penaltyMilestones.quarterDate,
            penaltyHalfDate: penaltyMilestones.halfDate
          }
        : {})
    };
    if (penaltyMilestones) {
      newInmate.legal.endOfSentenceDate = penaltyMilestones.endOfSentenceDate;
    }

    const admissionRecord: AdmissionRecord = {
      admissionId,
      inmateId: finalInmateId,
      fullName: newInmate.profile.fullName,
      matricula: finalMatricula,
      provinceId,
      establishmentId,
      courtName: resolvedCourtName,
      crime: effectiveCrimeCategory,
      timestamp: nowIso,
      registeredBy: actor.user.profile.fullName,
      livroEntradaNumber,
      processoIndividualNumber,
      boletimBiograficoNumber,
      modelo4Number,
      ...(modelo4ANumber ? { modelo4ANumber } : {}),
      admissionModality: rawModality,
      titleValidationStatus: titleCheck.resolvedTitleStatus,
      penalClassificationStatus,
      ...(newInmate.admission.warrantIssuerType
        ? { warrantIssuerType: newInmate.admission.warrantIssuerType }
        : {}),
      ...(newInmate.admission.disposalAuthority?.trim()
        ? { disposalAuthority: newInmate.admission.disposalAuthority.trim() }
        : {}),
      mandateNumber: newInmate.admission.mandateNumber || '',
      ...(newInmate.admission.mandateIssueDate
        ? { mandateIssueDate: newInmate.admission.mandateIssueDate }
        : {}),
      processNumber: newInmate.admission.processNumber,
      ...(newInmate.admission.crimeFamily ? { crimeFamily: newInmate.admission.crimeFamily } : {}),
      legalStatusAtEntry: resolvedEffectiveLegalStatus,
      ...(newInmate.admission.detentionCategory
        ? { detentionCategory: newInmate.admission.detentionCategory }
        : {}),
      ...(penaltyMilestones
        ? {
            penaltyQuarterDate: penaltyMilestones.quarterDate,
            penaltyHalfDate: penaltyMilestones.halfDate,
            endOfSentenceDate: penaltyMilestones.endOfSentenceDate
          }
        : {}),
      inmateGender: newInmate.profile.gender,
      ...(newInmate.profile.idDocumentType ? { idDocumentType: newInmate.profile.idDocumentType } : {}),
      ...(newInmate.profile.idDocumentNumber ? { idDocumentNumber: newInmate.profile.idDocumentNumber } : {}),
      ...(newInmate.profile.biNumber ? { biNumber: newInmate.profile.biNumber } : {}),
      ...(newInmate.profile.dateOfBirth ? { inmateDateOfBirth: newInmate.profile.dateOfBirth } : {}),
      ...(ageEval.ageYears !== null ? { inmateAgeAtEntry: ageEval.ageYears } : {}),
      ageVerificationStatus: ageEval.ageVerificationStatus,
      menor18: ageEval.menor18,
      ...(newInmate.profile.nationality ? { nationality: newInmate.profile.nationality } : {}),
      isForeigner: foreignerFlag,
      ...(newInmate.profile.consularNotificationSent !== undefined
        ? { consularNotificationSent: newInmate.profile.consularNotificationSent }
        : {}),
      ...(newInmate.profile.consularMissionName
        ? { consularMissionName: newInmate.profile.consularMissionName }
        : {}),
      ...(newInmate.admission.familyNotifiedBy
        ? { familyNotifiedBy: newInmate.admission.familyNotifiedBy }
        : {}),
      ...(newInmate.profile.emergencyContact?.name
        ? {
            familyContactSummary: `${newInmate.profile.emergencyContact.name} (${newInmate.profile.emergencyContact.relationship}) · ${newInmate.profile.emergencyContact.phone}`
          }
        : {}),
      integrityCheck: builtIntegrityCheck,
      stage: initialStage,
      stageHistory,
      physicalPlacementStatus: allocated.physicalPlacementStatus,
      triageAllocation: {
        pavilionId: allocated.pavilionId,
        pavilionName: allocated.pavilionName,
        blockId: allocated.blockId,
        cellId: allocated.cellId,
        allocationType: allocated.allocationType,
        physicalPlacementStatus: allocated.physicalPlacementStatus,
        pendingDefinitiveCell: allocated.pendingDefinitiveCell,
        physicalLocationLabel: allocated.physicalLocationLabel,
        updatedAt: nowIso,
        updatedBy: actor.user.profile.fullName
      },
      ...(builtIntakeProperty ? { intakeProperty: builtIntakeProperty } : {}),
      medicalTriage72h: initialMedicalTriage72h,
      courtRequestTask: initialCourtRequestTask,
      observationConclusionAct: initialObservationAct,
      ...(pendencies.length > 0 ? { pendingDocumentations: pendencies } : {}),
      ...(urgentCommunications.length > 0 ? { urgentCommunications } : {}),
      ...(opId ? { lastOperationId: opId, processedOperationIds: [opId] } : {})
    };

    const prevStats = statsSnap.exists
      ? (statsSnap.data() as ProvinceStatistics)
      : emptyStats(provinceId);
    const updatedStats = buildUpdatedProvinceStatsOnDelta(
      prevStats,
      1,
      resolveEffectiveLegalStatusForStats(newInmate),
      newInmate.profile.gender
    );

    const finalLockRef = db.collection('pnap_identity_locks').doc(effectiveLockKey);
    tx.set(inmateRef, cleanUndefined(newInmate));
    for (const p of allSyncedProcs) {
      tx.set(procsRef.doc(p.processId), cleanUndefined(p));
    }
    tx.set(finalLockRef, cleanUndefined(identityLock));
    if (altIdentityLock) {
      tx.set(
        db.collection('pnap_identity_locks').doc(altIdentityLock.lockKey),
        cleanUndefined(altIdentityLock)
      );
    }
    if (previousLockKey && previousLockKey !== effectiveLockKey) {
      tx.delete(db.collection('pnap_identity_locks').doc(previousLockKey));
    }
    if (prevMatLockKey !== effectiveLockKey && prevMatLockKey !== previousLockKey && matLockSnap?.exists) {
      const matLockData = matLockSnap.data() as IdentityLock;
      if (matLockData.inmateId === finalInmateId) {
        tx.delete(db.collection('pnap_identity_locks').doc(prevMatLockKey));
      }
    }
    tx.set(db.collection('pnap_national_inmate_index').doc(finalInmateId), cleanUndefined(indexItem));
    tx.set(db.collection('pnap_admissions').doc(admissionId), cleanUndefined(admissionRecord));
    if (opLockRef && opLockSpec) {
      const opLockDoc: OperationIdempotencyLock = {
        lockKey: opLockSpec.lockId,
        recordKind: 'OPERATION_LOCK',
        operationType: 'ADMIT_INMATE',
        uid: actor.user.uid,
        opHash: opLockSpec.opHash,
        payloadHash: computedPayloadHash,
        targetId: explicitReentryInmateId || finalInmateId,
        provinceId,
        establishmentId,
        admissionId,
        inmateId: finalInmateId,
        processNumber: newInmate.admission.processNumber,
        createdAt: nowIso
      };
      tx.set(opLockRef, cleanUndefined(opLockDoc));
    }
    const autoHealthTriage: TriagemEntradaSaude = buildAutoTriagemEntrada72h({
      inmate: newInmate,
      admission: admissionRecord,
      nowIso
    });
    tx.set(db.collection('pnap_health_triages').doc(autoHealthTriage.id), cleanUndefined(autoHealthTriage));

    const admissionAuditEvt = buildAuditRecord(actor, {
      action: existingInmate
        ? entryReason === 'REVOGACAO_LIBERDADE_CONDICIONAL'
          ? 'INMATE_PAROLE_REVOCATION_REENTRY'
          : 'INMATE_REENTRY_REGISTERED'
        : 'INMATE_ADMISSION_REGISTERED',
      targetResource: `pnap/provinces/${provinceId}/establishments/${establishmentId}/inmates/${finalInmateId}`,
      details: `Ciclo #${newCycle.cycleNumber} [${entryReason} | ${rawModality}]: ${newInmate.profile.fullName} (${finalMatricula}) em ${establishment.name} | Custódia: ATIVO_NA_UNIDADE | Colocação: ${allocated.physicalPlacementStatus} (${allocated.physicalLocationLabel}) | Integridade: ${resolvedIntegrityStatus} | Título: ${titleCheck.resolvedTitleStatus} | CPA: ${penalClassificationStatus} | Reincidência: ${recidivismStatus}${validatedHealthAlerts ? ` | Triagem Operacional: ${validatedHealthAlerts.clinicalReferralPriority || 'ROTINA_24H'} (Sigilo: ${validatedHealthAlerts.confidentialityAckStatus || 'CONFIRMADO'})` : ''}.`,
      previousState: existingInmate ? resolveEffectiveCustodyState(existingInmate) : 'PRE_ADMISSAO',
      newState: 'ATIVO_NA_UNIDADE',
      resultingVersion: baseVersion,
      furId: finalInmateId,
      internamentoId: newCycle.cycleId,
      epId: establishmentId,
      event: 'REGISTAR_INTERNAMENTO',
      docRef: admissionId
    });

    if (resolvedIntegrityStatus === 'COM_FERIMENTOS') {
      writeTxAuditLog(
        tx,
        db,
        buildAuditRecord(actor, {
          action: 'ADMISSION_INJURY_URGENT_PROTOCOL',
          targetResource: `pnap/admissions/${admissionId}`,
          details: `CRÍTICO: Recluso ${newInmate.profile.fullName} (${finalMatricula}) admitido COM FERIMENTOS. Assistência médica imediata ativada e comunicações urgentes registadas (${urgentCommunications.map((u) => u.protocolNumber).join(', ')}).`,
          furId: finalInmateId,
          epId: establishmentId,
          docRef: admissionId
        })
      );
    }

    const admissionMovType: MovementType = !existingInmate
      ? 'PRIMEIRA_ADMISSAO'
      : entryReason === 'REVOGACAO_LIBERDADE_CONDICIONAL'
      ? 'REVOGACAO_LIBERDADE_CONDICIONAL'
      : 'REINTERNAMENTO_POS_LIBERTACAO';

    const admissionMovement = buildUnifiedMovementRecord({
      movementId: uniqueId('mov'),
      inmateId: finalInmateId,
      inmateName: newInmate.profile.fullName,
      matricula: finalMatricula,
      provinceId,
      establishmentId,
      type: admissionMovType,
      operationCategory: 'ENTRADA_SAIDA',
      legalBasis: `${newInmate.admission.intakeFraming || entryReason} · Processo ${primaryReturnedProcess.processNumber}`,
      ...(existingInmate
        ? {
            originProvinceId: existingInmate.provinceId,
            originEstablishmentId: existingInmate.establishmentId
          }
        : {}),
      documentNumber: newInmate.admission.mandateNumber || primaryReturnedProcess.processNumber,
      authorityOrEscort: resolvedCourtName || payload.integrityCheck?.originEntity || 'Portaria PNAP',
      destinationLabel: `${establishment.name} · ${allocated.physicalLocationLabel}`,
      targetProvinceId: provinceId,
      targetEstablishmentId: establishmentId,
      targetPavilionId: allocated.pavilionId,
      targetBlockId: allocated.blockId,
      targetCellId: allocated.cellId,
      reserveOriginCell: false,
      timestamp: nowIso,
      startedAt: nowIso,
      completedAt: nowIso,
      operationStatus: 'CONCLUIDA',
      receptionConfirmedAt: nowIso,
      receptionConfirmedByUid: actor.user.uid,
      receptionConfirmedByName: actor.user.profile.fullName,
      auditRefId: admissionAuditEvt.eventId,
      registeredByUid: actor.user.uid,
      registeredByName: actor.user.profile.fullName,
      notes: `Ciclo #${newCycle.cycleNumber} (${entryReason}) | Colocação: ${allocated.physicalPlacementStatus} (${allocated.physicalLocationLabel})`
    });

    tx.set(db.collection('pnap_movements').doc(admissionMovement.movementId), cleanUndefined(admissionMovement));
    tx.set(estRef, cleanUndefined(allocated.updatedEst));
    tx.set(statsRef, cleanUndefined(updatedStats));
    writeTxAuditLog(tx, db, admissionAuditEvt);

    return { inmate: newInmate, admission: admissionRecord, process: primaryReturnedProcess };
  });
}

/**
 * 2. PROCESSOS JUDICIAIS MÚLTIPLOS (Melhorias #2 & #3)
 */
export function syncInmateWithPenalDeadlines(
  inmate: Inmate,
  allProcs: JudicialProcess[]
): Inmate {
  const { consolidatedLegalStatus, activeProcessesCount } = consolidateLegalStatus(
    allProcs,
    inmate.legal.legalStatus
  );
  const resolvedLegal: Exclude<LegalStatus, 'EXTINTO'> =
    consolidatedLegalStatus === 'EXTINTO' ? inmate.legal.legalStatus : consolidatedLegalStatus;
  const draftInmate: Inmate = {
    ...inmate,
    consolidatedLegalStatus,
    activeProcessesCount,
    legal: {
      ...inmate.legal,
      legalStatus: resolvedLegal
    }
  };
  const summary = evaluateInmatePenalDeadlinesSummary(draftInmate, allProcs);
  const liq = summary.primaryLiquidation;
  const prev = summary.primaryPreventive;
  const activeCondemned = allProcs.filter(
    (p) =>
      p.isActive &&
      p.legalStatus !== 'EXTINTO' &&
      p.processPhaseStatus !== 'ABSORVIDO_CUMULO' &&
      (p.legalStatus === 'CONDENADO' || p.legalStatus === 'TRANSITO_EM_JULGADO')
  );
  const leadCondemned = activeCondemned[0];
  const mergedDet = computeUniqueDetractionForProcesses(
    allProcs.filter((p) => p.isActive && p.processPhaseStatus !== 'ABSORVIDO_CUMULO'),
    inmate.legal.diasDetracao || 0
  );

  return {
    ...draftInmate,
    legal: {
      ...draftInmate.legal,
      ...(leadCondemned
        ? {
            totalSentenceYears: leadCondemned.totalSentenceYears,
            totalSentenceMonths: leadCondemned.totalSentenceMonths,
            ...(leadCondemned.totalSentenceDays !== undefined
              ? { totalSentenceDays: leadCondemned.totalSentenceDays }
              : {})
          }
        : {}),
      ...(prev?.initialDetentionDate
        ? { initialDetentionDate: prev.initialDetentionDate }
        : {}),
      diasDetracao: mergedDet.totalUniqueDays || summary.uniqueDetractionDays,
      ...(mergedDet.mergedIntervals.length > 0
        ? { detractionIntervals: mergedDet.mergedIntervals }
        : {}),
      diasFuga: summary.totalEscapeDays,
      diasPerdao: summary.totalPardonDays,
      ...(leadCondemned?.crimeInadmissivelLc !== undefined
        ? { crimeInadmissivelLc: leadCondemned.crimeInadmissivelLc }
        : {}),
      ...(leadCondemned?.crimeGraveTwoThirds !== undefined
        ? { crimeGraveTwoThirds: leadCondemned.crimeGraveTwoThirds }
        : {}),
      ...(liq
        ? {
            quarterSentenceDate: liq.dataLicenca14 || '',
            eligibleParoleDate: liq.dataLc || '',
            ...(liq.twoThirdsDate ? { twoThirdsDate: liq.twoThirdsDate } : {}),
            endOfSentenceDate: liq.dataTermoPena
          }
        : {}),
      ...(summary.successiveEvaluation?.fiveSixthsCapDate
        ? { successiveFiveSixthsDate: summary.successiveEvaluation.fiveSixthsCapDate }
        : { successiveFiveSixthsDate: undefined })
    },
    admission: {
      ...inmate.admission,
      ...(prev?.dataVencimentoPp
        ? { preventiveDetentionDeadline: prev.dataVencimentoPp }
        : {}),
      ...(liq?.dataLicenca14 ? { penaltyQuarterDate: liq.dataLicenca14 } : {}),
      ...(liq?.dataLc ? { penaltyHalfDate: liq.dataLc } : {}),
      ...(liq?.twoThirdsDate ? { penaltyTwoThirdsDate: liq.twoThirdsDate } : {})
    }
  };
}

interface PreparedAutoLcOpinion {
  opRef: FirebaseFirestore.DocumentReference;
  opinion: ParecerReabilitacao;
  auditEvent: AuditLogEvent;
}

async function prepareEligibleLcOpinionInTx(
  tx: Transaction,
  db: Firestore,
  actor: ActorContext,
  inmate: Inmate,
  allProcs: JudicialProcess[],
  nowIso: string,
  todayIso: string
): Promise<PreparedAutoLcOpinion | null> {
  const custody = resolveEffectiveCustodyState(inmate);
  if (custody === 'LIBERTADO' || custody === 'FALECIDO' || inmate.isTerminalClosure) {
    return null;
  }
  const summary = evaluateInmatePenalDeadlinesSummary(
    inmate,
    allProcs,
    todayIso,
    DEFAULT_LC_OPERATIONAL_PREP_DAYS
  );
  const liq = summary.primaryLiquidation;
  if (
    !liq?.inLcPrepWindow ||
    !liq.processId ||
    liq.lcRuleApplied === 'VEDADA_ART_63' ||
    liq.decisaoJudicialLcEstado === 'CONCEDIDA' ||
    liq.decisaoJudicialLcEstado === 'REVOGADA'
  ) {
    return null;
  }
  const activeCycleId =
    inmate.admissionCycles?.find((c) => c.status === 'ATIVO')?.cycleId ||
    inmate.admission?.admissionId ||
    `adm-${inmate.inmateId}`;
  const detId = `par-lc-${liq.processId}-${activeCycleId}`.replace(/[^a-zA-Z0-9_-]/g, '_');
  const opRef = db.collection('pnap_rehab_opinions').doc(detId);
  const opSnap = await tx.get(opRef);
  if (opSnap.exists) {
    return null;
  }
  const opinion: ParecerReabilitacao = {
    id: detId,
    parecerNumber: `PAR-LC-${todayIso.slice(0, 4)}-${detId.slice(-6).toUpperCase()}`,
    furId: inmate.inmateId,
    internamentoId: activeCycleId,
    processId: liq.processId,
    matricula: inmate.profile.matricula,
    inmateName: inmate.profile.fullName,
    provinceId: inmate.provinceId,
    estabelecimentoId: inmate.establishmentId,
    finalidade: 'LIBERDADE_CONDICIONAL',
    evolucao: `Solicitação automática (Controlo Penal · regra interna ${DEFAULT_LC_OPERATIONAL_PREP_DAYS}d) para instrução de parecer técnico de Liberdade Condicional (${liq.marcoLcAplicavel} previsto em ${liq.dataLc}).`,
    escolaridadeFormacao: inmate.rehabilitation.coursesEnrolled?.join(', ') || 'Em apuramento',
    participacao: 'A avaliar pela equipa de Reabilitação',
    assiduidade: 'A preencher pelo técnico',
    aproveitamento: 'A preencher pelo técnico',
    trabalho: inmate.rehabilitation.jobAssignment || 'Sem afetação registada',
    comportamento: inmate.rehabilitation.conductClassification || 'A confirmar com Disciplina',
    ambienteFamiliar: inmate.profile.emergencyContact?.name
      ? `${inmEmergencyName(inmate)} (${inmate.profile.emergencyContact.relationship})`
      : 'A confirmar',
    recomendacoes: 'Emitir parecer técnico informativo para instrução ao TEP (não vinculativo).',
    anexos: [],
    tecnicoUid: actor.user.uid,
    tecnicoNome: 'Controlo Penal (Solicitação Automática)',
    dataParecer: nowIso,
    estado: 'PENDENTE',
    informativoNaoVinculativo: true,
    version: 1,
    criadoEm: nowIso,
    updatedAt: nowIso
  };
  const auditEvent = buildAuditRecord(actor, {
    action: 'REHAB_LC_OPINION_AUTO_OPENED',
    targetResource: `pnap/rehabilitation/opinions/${detId}`,
    details: `Solicitação idempotente de Parecer de Reabilitação para LC aberta (Processo ${liq.processNumber || liq.processId} · Marco ${liq.marcoLcAplicavel} em ${liq.dataLc}).`,
    newState: 'PENDENTE',
    resultingVersion: 1
  });
  return { opRef, opinion, auditEvent };
}

function inmEmergencyName(inmate: Inmate): string {
  return inmate.profile.emergencyContact?.name || '';
}

export async function addJudicialProcessTransactional(
  db: Firestore,
  actor: ActorContext,
  inmateId: string,
  input: {
    processNumber: string;
    courtName: string;
    judgeName?: string;
    crimeCategory: string;
    penalCodeArticle?: string;
    legalStatus?: Exclude<LegalStatus, 'EXTINTO'>;
    processRole?: ProcessRole;
    medidaCoacao?: MedidaCoacaoType;
    processPhaseStatus?: ProcessPhaseStatus;
    initialDetentionDate?: string;
    detentionTitleRef?: string;
    especialComplexidade?: boolean;
    maxAbstractPenaltyYears?: number;
    complexityDispatchRef?: string;
    acrescimo4Meses?: boolean;
    acrescimo4MesesDispatchRef?: string;
    suspensaoPreventivaIntervals?: PreventiveSuspensionInterval[];
    crimeInadmissivelLc?: boolean;
    crimeGraveTwoThirds?: boolean;
    jaBeneficiouLcAntes?: boolean;
    reincidente?: boolean;
    hasPendingAppeal?: boolean;
    sentenceAcordaoNumber?: string;
    sentenceDate?: string;
    transitDate?: string;
    guiaExecucaoRef?: string;
    totalSentenceYears?: number;
    totalSentenceMonths?: number;
    totalSentenceDays?: number;
    diasDetracao?: number;
    detractionIntervals?: DetentionInterval[];
    diasPerdao?: number;
    startDate?: string;
    operationId?: string;
    expectedVersion?: number;
  }
): Promise<{ inmate: Inmate; process: JudicialProcess; idempotentReplay?: boolean }> {
  if (!input.processNumber?.trim() || !input.courtName?.trim() || !input.crimeCategory?.trim()) {
    throw new StateMachineError(
      400,
      'INVALID_PROCESS_DATA',
      'N.º do processo, tribunal e tipologia criminal são obrigatórios.'
    );
  }

  const complexCheck = validateEspecialComplexidade({
    especialComplexidade: input.especialComplexidade,
    maxAbstractPenaltyYears: input.maxAbstractPenaltyYears,
    complexityDispatchRef: input.complexityDispatchRef
  });
  if (!complexCheck.allowed) {
    throw new StateMachineError(400, 'INVALID_SPECIAL_COMPLEXITY', complexCheck.message!);
  }

  const acrescimoCheck = validateAcrescimo4Meses({
    acrescimo4Meses: input.acrescimo4Meses,
    acrescimo4MesesDispatchRef: input.acrescimo4MesesDispatchRef
  });
  if (!acrescimoCheck.allowed) {
    throw new StateMachineError(400, 'INVALID_ACRESCIMO_4_MESES', acrescimoCheck.message!);
  }

  for (const iv of input.suspensaoPreventivaIntervals || []) {
    const suspCheck = validatePreventiveSuspensionInterval(iv);
    if (!suspCheck.allowed) {
      throw new StateMachineError(400, 'INVALID_PREVENTIVE_SUSPENSION', suspCheck.message!);
    }
  }

  return db.runTransaction(async (tx) => {
    const inmateRef = db.collection('pnap_inmates').doc(inmateId);
    const procsRef = inmateRef.collection('judicial_processes');
    const [inmateSnap, procsSnap] = await Promise.all([tx.get(inmateRef), tx.get(procsRef)]);

    if (!inmateSnap.exists) {
      throw new StateMachineError(404, 'INMATE_NOT_FOUND', 'Ficha Única do recluso não encontrada.');
    }

    const inmate = inmateSnap.data() as Inmate;
    const existingProcs = procsSnap.docs.map((d) => d.data() as JudicialProcess);

    if (input.operationId) {
      const replayProc = existingProcs.find(
        (p) => p.lastOperationId === input.operationId || p.processedOperationIds?.includes(input.operationId!)
      );
      if (replayProc) {
        return { inmate, process: replayProc, idempotentReplay: true };
      }
    }

    const currentVersion = assertExpectedVersion(inmate, input.expectedVersion, { required: true });
    const custodyState = resolveEffectiveCustodyState(inmate);

    if (custodyState === 'FALECIDO') {
      throw new StateMachineError(
        409,
        'INMATE_DECEASED',
        'Não é possível vincular processo judicial a recluso com estado FALECIDO.'
      );
    }

    const indexRef = db.collection('pnap_national_inmate_index').doc(inmateId);
    const statsRef = db.collection('pnap_province_stats').doc(inmate.provinceId);
    const [indexSnap, statsSnap] = await Promise.all([tx.get(indexRef), tx.get(statsRef)]);

    const nowIso = new Date().toISOString();
    const today = nowIso.split('T')[0];
    const requestedStatus = input.legalStatus || 'PREVENTIVO';
    // Se há recurso pendente em 1.ª instância ou condenação sem trânsito, força RECORRENTE
    const resolvedLegalStatus: Exclude<LegalStatus, 'EXTINTO'> =
      input.hasPendingAppeal ||
      (requestedStatus === 'CONDENADO' && !input.transitDate?.trim() && !input.guiaExecucaoRef?.trim())
        ? 'RECORRENTE'
        : requestedStatus;
    const startDate = normalizeIsoDateOnly(input.startDate || today);
    const initialDetentionDate = normalizeIsoDateOnly(
      input.initialDetentionDate || startDate || inmate.admission.admissionDate
    );
    const resolvedPhase: ProcessPhaseStatus =
      input.processPhaseStatus ||
      (resolvedLegalStatus === 'RECORRENTE'
        ? 'PREVENTIVO_RECURSO'
        : resolvedLegalStatus === 'PREVENTIVO' || resolvedLegalStatus === 'DETIDO'
        ? 'PREVENTIVO_INSTRUCAO'
        : 'CONDENADO_ATIVO');

    const years = Math.max(0, Math.floor(Number(input.totalSentenceYears) || 0));
    const months = Math.max(0, Math.floor(Number(input.totalSentenceMonths) || 0));
    const days = Math.max(0, Math.floor(Number(input.totalSentenceDays) || 0));
    const detractionIntervals = input.detractionIntervals || [];
    const mergedDet = mergeCalendarIntervalsAndCountUniqueDays(detractionIntervals);
    const diasDetracao = Math.max(
      mergedDet.totalUniqueDays,
      Math.max(0, Math.floor(Number(input.diasDetracao) || 0))
    );
    const diasPerdao = Math.max(0, Math.floor(Number(input.diasPerdao) || 0));

    let quarterSentenceDate: string | undefined;
    let eligibleParoleDate: string | undefined;
    let twoThirdsDate: string | undefined;
    let fiveSixthsDate: string | undefined;
    let endOfSentenceDate: string | undefined;

    if (
      (resolvedLegalStatus === 'CONDENADO' || resolvedLegalStatus === 'TRANSITO_EM_JULGADO') &&
      (years > 0 || months > 0 || days > 0)
    ) {
      const liq = computeSentenceLiquidation({
        startDate,
        penaAnos: years,
        penaMeses: months,
        penaDias: days,
        diasDetracao,
        detractionIntervals: mergedDet.mergedIntervals,
        diasPerdao,
        crimeInadmissivelLc: Boolean(input.crimeInadmissivelLc),
        crimeGraveTwoThirds: Boolean(input.crimeGraveTwoThirds),
        jaBeneficiouLcAntes: Boolean(input.jaBeneficiouLcAntes),
        reincidente: Boolean(input.reincidente)
      });
      quarterSentenceDate = liq.dataLicenca14 || undefined;
      eligibleParoleDate = liq.dataLc || undefined;
      twoThirdsDate = liq.twoThirdsDate;
      fiveSixthsDate = liq.dataLc56Individual || undefined;
      endOfSentenceDate = liq.dataTermoPena;
    }

    const newProcessId = uniqueId('proc');
    const initialHistory: JudicialDecisionHistoryEntry = {
      id: uniqueId('dec'),
      kind: resolvedLegalStatus === 'CONDENADO' || resolvedLegalStatus === 'TRANSITO_EM_JULGADO' ? 'TRANSITO' : 'MANDADO',
      referenceDoc:
        input.sentenceAcordaoNumber?.trim() ||
        input.guiaExecucaoRef?.trim() ||
        input.processNumber.trim(),
      courtOrAuthority: input.courtName.trim(),
      reason: `Registo inicial do processo (${resolvedLegalStatus} · ${resolvedPhase})`,
      date: input.transitDate?.trim() || input.sentenceDate?.trim() || initialDetentionDate,
      recordedAt: nowIso,
      recordedByUid: actor.user.uid,
      recordedByName: actor.user.profile.fullName,
      newState: resolvedLegalStatus
    };

    const newProcess: JudicialProcess = {
      processId: newProcessId,
      inmateId,
      provinceId: inmate.provinceId,
      establishmentId: inmate.establishmentId,
      processNumber: input.processNumber.trim(),
      courtName: input.courtName.trim(),
      ...(input.judgeName ? { judgeName: input.judgeName.trim() } : {}),
      crimeCategory: input.crimeCategory.trim(),
      penalCodeArticle: input.penalCodeArticle?.trim() || 'N/D',
      legalStatus: resolvedLegalStatus,
      situacaoJuridica: resolvedLegalStatus,
      processRole: input.processRole || (existingProcs.length === 0 ? 'PRINCIPAL' : 'CONEXO'),
      medidaCoacao:
        input.medidaCoacao ||
        (resolvedLegalStatus === 'CONDENADO' || resolvedLegalStatus === 'TRANSITO_EM_JULGADO'
          ? 'EXECUCAO_PENA'
          : 'PRISAO_PREVENTIVA'),
      processPhaseStatus: resolvedPhase,
      faseProcessual: resolvedPhase,
      initialDetentionDate,
      ...(input.especialComplexidade ? { especialComplexidade: true } : {}),
      ...(input.maxAbstractPenaltyYears !== undefined
        ? { maxAbstractPenaltyYears: Number(input.maxAbstractPenaltyYears) }
        : {}),
      ...(input.complexityDispatchRef?.trim()
        ? { complexityDispatchRef: input.complexityDispatchRef.trim() }
        : {}),
      ...(input.acrescimo4Meses ? { acrescimo4Meses: true } : {}),
      ...(input.acrescimo4MesesDispatchRef?.trim()
        ? { acrescimo4MesesDispatchRef: input.acrescimo4MesesDispatchRef.trim() }
        : {}),
      ...(input.suspensaoPreventivaIntervals && input.suspensaoPreventivaIntervals.length > 0
        ? { suspensaoPreventivaIntervals: input.suspensaoPreventivaIntervals }
        : {}),
      ...(input.crimeInadmissivelLc ? { crimeInadmissivelLc: true } : {}),
      ...(input.crimeGraveTwoThirds ? { crimeGraveTwoThirds: true } : {}),
      ...(input.jaBeneficiouLcAntes ? { jaBeneficiouLcAntes: true } : {}),
      ...(input.reincidente ? { reincidente: true } : {}),
      ...(input.hasPendingAppeal ? { hasPendingAppeal: true } : {}),
      ...(input.sentenceAcordaoNumber?.trim()
        ? { sentenceAcordaoNumber: input.sentenceAcordaoNumber.trim() }
        : {}),
      ...(input.sentenceDate?.trim() ? { sentenceDate: input.sentenceDate.trim() } : {}),
      ...(input.transitDate?.trim() ? { transitDate: input.transitDate.trim() } : {}),
      ...(input.guiaExecucaoRef?.trim() ? { guiaExecucaoRef: input.guiaExecucaoRef.trim() } : {}),
      ...(input.detentionTitleRef?.trim() ? { detentionTitleRef: input.detentionTitleRef.trim() } : {}),
      transitoEmJulgado: {
        transitado:
          (resolvedLegalStatus === 'CONDENADO' || resolvedLegalStatus === 'TRANSITO_EM_JULGADO') &&
          !input.hasPendingAppeal,
        ...(input.transitDate?.trim() ? { transitDate: input.transitDate.trim() } : {}),
        hasPendingAppeal: Boolean(input.hasPendingAppeal),
        ...(input.guiaExecucaoRef?.trim() ? { guiaExecucaoRef: input.guiaExecucaoRef.trim() } : {})
      },
      totalSentenceYears: years,
      totalSentenceMonths: months,
      ...(days > 0 ? { totalSentenceDays: days } : {}),
      ...(diasDetracao > 0 ? { diasDetracao } : {}),
      ...(mergedDet.mergedIntervals.length > 0
        ? { detractionIntervals: mergedDet.mergedIntervals }
        : {}),
      ...(diasPerdao > 0 ? { diasPerdao } : {}),
      startDate,
      ...(quarterSentenceDate ? { quarterSentenceDate } : {}),
      ...(eligibleParoleDate ? { eligibleParoleDate } : {}),
      ...(twoThirdsDate ? { twoThirdsDate } : {}),
      ...(fiveSixthsDate ? { fiveSixthsDate } : {}),
      ...(endOfSentenceDate ? { endOfSentenceDate } : {}),
      decisionsHistory: [initialHistory],
      isActive: true,
      version: 1,
      ...(input.operationId ? { lastOperationId: input.operationId, processedOperationIds: [input.operationId] } : {}),
      updatedAt: nowIso,
      updatedBy: actor.user.profile.fullName
    };

    const allProcs = [...existingProcs, newProcess];
    const nextVersion = currentVersion + 1;
    const syncedInmate = syncInmateWithPenalDeadlines(inmate, allProcs);
    const updatedInmate: Inmate = {
      ...syncedInmate,
      version: nextVersion,
      updatedAt: nowIso,
      updatedBy: actor.user.profile.fullName
    };
    const pendingLcOpinion = await prepareEligibleLcOpinionInTx(
      tx,
      db,
      actor,
      updatedInmate,
      allProcs,
      nowIso,
      today
    );

    tx.set(procsRef.doc(newProcess.processId), cleanUndefined(newProcess));
    tx.set(inmateRef, cleanUndefined(updatedInmate));
    if (pendingLcOpinion) {
      tx.create(pendingLcOpinion.opRef, cleanUndefined(pendingLcOpinion.opinion));
      writeTxAuditLog(tx, db, pendingLcOpinion.auditEvent);
    }
    if (indexSnap.exists) {
      const idx = indexSnap.data() as NationalInmateIndexRecord;
      tx.set(
        indexRef,
        cleanUndefined(
          buildSyncedNationalIndexRecord(idx, updatedInmate, nowIso, {
            processNumber: idx.processNumber || newProcess.processNumber
          })
        )
      );
    }
    if (statsSnap.exists && ROSTER_EFFECTIVE_CUSTODY_STATES.includes(custodyState)) {
      const updatedStats = buildUpdatedProvinceStatsOnLegalChange(
        statsSnap.data() as ProvinceStatistics,
        resolveEffectiveLegalStatusForStats(inmate),
        resolveEffectiveLegalStatusForStats(updatedInmate)
      );
      if (updatedStats) {
        tx.set(statsRef, cleanUndefined(updatedStats));
      }
    }

    writeTxAuditLog(
      tx,
      db,
      buildAuditRecord(actor, {
        action: 'JUDICIAL_PROCESS_ADDED',
        targetResource: `pnap/inmates/${inmateId}/judicial_processes/${newProcess.processId}`,
        details: `Novo processo judicial vinculado (${newProcess.processNumber} · ${newProcess.legalStatus} · ${resolvedPhase} · Papel: ${newProcess.processRole}) à FUR ${inmate.profile.matricula}. Total ativos: ${updatedInmate.activeProcessesCount}.`,
        previousState: inmate.consolidatedLegalStatus || inmate.legal.legalStatus,
        newState: updatedInmate.consolidatedLegalStatus || updatedInmate.legal.legalStatus,
        expectedVersion: currentVersion,
        resultingVersion: nextVersion
      })
    );

    return { inmate: updatedInmate, process: newProcess };
  });
}

export async function extinguishJudicialProcessTransactional(
  db: Firestore,
  actor: ActorContext,
  inmateId: string,
  processId: string,
  input: { extintionReason: string; extintionDate?: string; expectedVersion?: number }
): Promise<{ inmate: Inmate; process: JudicialProcess }> {
  if (!input.extintionReason?.trim()) {
    throw new StateMachineError(
      400,
      'MISSING_EXTINTION_REASON',
      'Informe o fundamento/alvará de extinção do processo.'
    );
  }

  return db.runTransaction(async (tx) => {
    const inmateRef = db.collection('pnap_inmates').doc(inmateId);
    const procsRef = inmateRef.collection('judicial_processes');
    const [inmateSnap, procsSnap] = await Promise.all([tx.get(inmateRef), tx.get(procsRef)]);

    if (!inmateSnap.exists) {
      throw new StateMachineError(404, 'INMATE_NOT_FOUND', 'Ficha Única do recluso não encontrada.');
    }

    const inmate = inmateSnap.data() as Inmate;
    const currentVersion = assertExpectedVersion(inmate, input.expectedVersion, { required: true });

    const targetDoc = procsSnap.docs.find((d) => d.id === processId);
    if (!targetDoc) {
      throw new StateMachineError(404, 'PROCESS_NOT_FOUND', 'Processo judicial não encontrado na FUR.');
    }

    const targetProc = targetDoc.data() as JudicialProcess;
    if (!targetProc.isActive) {
      throw new StateMachineError(
        409,
        'PROCESS_ALREADY_EXTINGUISHED',
        `Processo ${targetProc.processNumber} já se encontra extinto.`
      );
    }

    const indexRef = db.collection('pnap_national_inmate_index').doc(inmateId);
    const statsRef = db.collection('pnap_province_stats').doc(inmate.provinceId);
    const [indexSnap, statsSnap] = await Promise.all([tx.get(indexRef), tx.get(statsRef)]);

    const nowIso = new Date().toISOString();
    const updatedProc: JudicialProcess = {
      ...targetProc,
      legalStatus: 'EXTINTO',
      isActive: false,
      extintionReason: input.extintionReason.trim(),
      extintionDate: input.extintionDate?.trim() || nowIso.split('T')[0],
      updatedAt: nowIso,
      updatedBy: actor.user.profile.fullName
    };

    const allProcs = procsSnap.docs.map((d) =>
      d.id === processId ? updatedProc : (d.data() as JudicialProcess)
    );
    const { consolidatedLegalStatus, activeProcessesCount } = consolidateLegalStatus(
      allProcs,
      inmate.legal.legalStatus
    );
    const nextVersion = currentVersion + 1;

    const updatedInmate: Inmate = {
      ...inmate,
      consolidatedLegalStatus,
      activeProcessesCount,
      ...(consolidatedLegalStatus !== 'EXTINTO'
        ? {
            legal: {
              ...inmate.legal,
              legalStatus: consolidatedLegalStatus
            }
          }
        : {}),
      version: nextVersion,
      updatedAt: nowIso,
      updatedBy: actor.user.profile.fullName
    };

    tx.set(procsRef.doc(processId), updatedProc);
    tx.set(inmateRef, updatedInmate);
    if (indexSnap.exists) {
      const idx = indexSnap.data() as NationalInmateIndexRecord;
      tx.set(
        indexRef,
        cleanUndefined(buildSyncedNationalIndexRecord(idx, updatedInmate, nowIso))
      );
    }
    if (
      statsSnap.exists &&
      ROSTER_EFFECTIVE_CUSTODY_STATES.includes(resolveEffectiveCustodyState(inmate))
    ) {
      const updatedStats = buildUpdatedProvinceStatsOnLegalChange(
        statsSnap.data() as ProvinceStatistics,
        resolveEffectiveLegalStatusForStats(inmate),
        resolveEffectiveLegalStatusForStats(updatedInmate)
      );
      if (updatedStats) {
        tx.set(statsRef, cleanUndefined(updatedStats));
      }
    }

    writeTxAuditLog(
      tx,
      db,
      buildAuditRecord(actor, {
        action: 'JUDICIAL_PROCESS_EXTINGUISHED',
        targetResource: `pnap/inmates/${inmateId}/judicial_processes/${processId}`,
        details: `Processo ${updatedProc.processNumber} marcado como EXTINTO (${updatedProc.extintionReason}). Processos ativos restantes: ${activeProcessesCount}.`,
        previousState: targetProc.legalStatus,
        newState: 'EXTINTO',
        expectedVersion: currentVersion,
        resultingVersion: nextVersion
      })
    );

    return { inmate: updatedInmate, process: updatedProc };
  });
}

/**
 * 3. TRANSIÇÃO JURÍDICO-PENAL TRANSACIONAL (PREVENTIVO/RECORRENTE ➔ CONDENADO)
 */
export async function legalTransitionTransactional(
  db: Firestore,
  actor: ActorContext,
  inmateId: string,
  input: {
    processId?: string;
    courtName?: string;
    sentenceAcordaoNumber: string;
    sentenceDate?: string;
    transitDate: string;
    totalSentenceYears: number;
    totalSentenceMonths: number;
    totalSentenceDays?: number;
    crimeInadmissivelLc?: boolean;
    crimeGraveTwoThirds?: boolean;
    diasDetracao?: number;
    diasPerdao?: number;
    regime?: 'FECHADO' | 'SEMI_ABERTO';
    judgeName?: string;
    notes?: string;
    expectedVersion?: number;
  }
): Promise<{ inmate: Inmate; transition: LegalTransitionRecord }> {
  const years = Math.max(0, Math.floor(Number(input.totalSentenceYears) || 0));
  const extraMonths = Math.max(0, Math.min(11, Math.floor(Number(input.totalSentenceMonths) || 0)));
  const extraDays = Math.max(0, Math.floor(Number(input.totalSentenceDays) || 0));
  const totalMonths = years * 12 + extraMonths;

  if (
    !String(input.sentenceAcordaoNumber || '').trim() ||
    !String(input.transitDate || '').trim() ||
    (totalMonths <= 0 && extraDays <= 0)
  ) {
    throw new StateMachineError(
      400,
      'INVALID_TRANSITION_DATA',
      'Preencha N.º do Mandado/Acórdão, Data de Trânsito e Pena válida.'
    );
  }

  return db.runTransaction(async (tx) => {
    const inmateRef = db.collection('pnap_inmates').doc(inmateId);
    const procsRef = inmateRef.collection('judicial_processes');
    const [inmateSnap, procsSnap] = await Promise.all([tx.get(inmateRef), tx.get(procsRef)]);

    if (!inmateSnap.exists) {
      throw new StateMachineError(404, 'INMATE_NOT_FOUND', 'Ficha Única do recluso não encontrada.');
    }

    const targetInmate = inmateSnap.data() as Inmate;
    const currentVersion = assertExpectedVersion(targetInmate, input.expectedVersion, { required: true });
    const custodyState = resolveEffectiveCustodyState(targetInmate);

    if (custodyState === 'LIBERTADO' || custodyState === 'FALECIDO') {
      throw new StateMachineError(
        409,
        'INMATE_TERMINAL_STATE',
        `Transição rejeitada: Recluso encontra-se em estado terminal (${custodyState}).`
      );
    }

    const existingProcs = procsSnap.docs.map((d) => d.data() as JudicialProcess);
    let targetProc: JudicialProcess | undefined = input.processId
      ? existingProcs.find((p) => p.processId === input.processId)
      : existingProcs.find(
          (p) =>
            p.isActive &&
            (p.legalStatus === 'DETIDO' || p.legalStatus === 'PREVENTIVO' || p.legalStatus === 'RECORRENTE')
        );

    const statusToCheck = targetProc ? targetProc.legalStatus : targetInmate.legal.legalStatus;
    if (statusToCheck !== 'DETIDO' && statusToCheck !== 'PREVENTIVO' && statusToCheck !== 'RECORRENTE') {
      throw new StateMachineError(
        409,
        'ALREADY_CONVICTED',
        `Transição já efetuada: situação atual é ${statusToCheck}.`
      );
    }

    const indexRef = db.collection('pnap_national_inmate_index').doc(inmateId);
    const statsRef = db.collection('pnap_province_stats').doc(targetInmate.provinceId);
    const [indexSnap, statsSnap] = await Promise.all([tx.get(indexRef), tx.get(statsRef)]);

    const nowIso = new Date().toISOString();
    const transitIso = normalizeIsoDateOnly(input.transitDate);
    const startIso = normalizeIsoDateOnly(
      targetProc?.startDate || targetInmate.admission.sentenceCountStartDate || targetInmate.admission.admissionDate
    );
    const diasDetracao = Math.max(
      0,
      Math.floor(Number(input.diasDetracao ?? targetProc?.diasDetracao ?? targetInmate.legal.diasDetracao ?? 0))
    );
    const diasFuga = Math.max(
      0,
      Math.floor(Number(targetProc?.diasFuga ?? targetInmate.legal.diasFuga ?? 0))
    );
    const diasPerdao = Math.max(
      0,
      Math.floor(Number(input.diasPerdao ?? targetProc?.diasPerdao ?? targetInmate.legal.diasPerdao ?? 0))
    );
    const crimeInadmissivelLc = Boolean(
      input.crimeInadmissivelLc ?? targetProc?.crimeInadmissivelLc ?? targetInmate.legal.crimeInadmissivelLc
    );
    const crimeGraveTwoThirds = Boolean(
      input.crimeGraveTwoThirds ?? targetProc?.crimeGraveTwoThirds ?? targetInmate.legal.crimeGraveTwoThirds
    );

    const liq = computeSentenceLiquidation({
      startDate: startIso,
      penaAnos: years,
      penaMeses: extraMonths,
      penaDias: extraDays,
      diasDetracao,
      detractionIntervals: targetProc?.detractionIntervals,
      diasFuga,
      diasPerdao,
      crimeInadmissivelLc,
      crimeGraveTwoThirds,
      jaBeneficiouLcAntes: Boolean(targetProc?.jaBeneficiouLcAntes),
      reincidente: Boolean(targetProc?.reincidente)
    });

    const previousStatus: 'PREVENTIVO' | 'RECORRENTE' =
      statusToCheck === 'RECORRENTE' ? 'RECORRENTE' : 'PREVENTIVO';
    const effectiveCourt = String(input.courtName || '').trim() || targetInmate.admission.courtName;

    const procId = targetProc?.processId || uniqueId('proc');
    const transitionHistoryEntry: JudicialDecisionHistoryEntry = {
      id: uniqueId('dec'),
      kind: 'TRANSITO',
      referenceDoc: String(input.sentenceAcordaoNumber).trim(),
      courtOrAuthority: effectiveCourt,
      reason: `Condenação transitada (${years}a ${extraMonths}m ${extraDays}d)`,
      date: transitIso,
      recordedAt: nowIso,
      recordedByUid: actor.user.uid,
      recordedByName: actor.user.profile.fullName,
      previousState: statusToCheck,
      newState: 'CONDENADO'
    };

    const updatedProc: JudicialProcess = {
      ...(targetProc || {}),
      processId: procId,
      inmateId,
      provinceId: targetInmate.provinceId,
      establishmentId: targetInmate.establishmentId,
      processNumber: targetProc?.processNumber || targetInmate.admission.processNumber,
      courtName: effectiveCourt,
      judgeName: String(input.judgeName || '').trim() || targetProc?.judgeName || 'Juiz de Direito',
      crimeCategory: targetProc?.crimeCategory || targetInmate.legal.crimeCategory,
      penalCodeArticle: targetProc?.penalCodeArticle || targetInmate.legal.penalCodeArticle,
      legalStatus: 'CONDENADO',
      situacaoJuridica: 'CONDENADO',
      medidaCoacao: 'EXECUCAO_PENA',
      processPhaseStatus: 'CONDENADO_ATIVO',
      faseProcessual: 'CONDENADO_ATIVO',
      hasPendingAppeal: false,
      transitoEmJulgado: {
        transitado: true,
        transitDate: transitIso,
        hasPendingAppeal: false,
        guiaExecucaoRef: String(input.sentenceAcordaoNumber).trim()
      },
      ...(crimeInadmissivelLc ? { crimeInadmissivelLc: true } : {}),
      ...(crimeGraveTwoThirds ? { crimeGraveTwoThirds: true } : {}),
      regime: input.regime === 'SEMI_ABERTO' ? 'SEMI_ABERTO' : 'FECHADO',
      sentenceAcordaoNumber: String(input.sentenceAcordaoNumber).trim(),
      sentenceDate: String(input.sentenceDate || '').trim() || transitIso,
      transitDate: transitIso,
      totalSentenceYears: years,
      totalSentenceMonths: totalMonths,
      ...(extraDays > 0 ? { totalSentenceDays: extraDays } : {}),
      ...(diasDetracao > 0 ? { diasDetracao } : {}),
      ...(diasFuga > 0 ? { diasFuga } : {}),
      ...(diasPerdao > 0 ? { diasPerdao } : {}),
      startDate: startIso,
      ...(liq.dataLicenca14 ? { quarterSentenceDate: liq.dataLicenca14 } : {}),
      endOfSentenceDate: liq.dataTermoPena,
      eligibleParoleDate: liq.dataLc || '',
      ...(liq.twoThirdsDate ? { twoThirdsDate: liq.twoThirdsDate } : {}),
      ...(liq.dataLc56Individual ? { fiveSixthsDate: liq.dataLc56Individual } : {}),
      decisionsHistory: [transitionHistoryEntry, ...(targetProc?.decisionsHistory || [])],
      isActive: true,
      version: (targetProc?.version || 1) + 1,
      updatedAt: nowIso,
      updatedBy: actor.user.profile.fullName
    };

    const nextProcs = targetProc
      ? existingProcs.map((p) => (p.processId === procId ? updatedProc : p))
      : [...existingProcs, updatedProc];

    const nextVersion = currentVersion + 1;
    const synced = syncInmateWithPenalDeadlines(targetInmate, nextProcs);
    const updatedInmate: Inmate = {
      ...synced,
      version: nextVersion,
      updatedAt: nowIso,
      updatedBy: actor.user.profile.fullName,
      documents: [
        {
          documentId: `doc-sent-${Date.now()}`,
          title: `Mandado / Sentença: ${String(input.sentenceAcordaoNumber).trim()}`,
          type: 'CERTIDAO_SENTENCA',
          uploadDate: transitIso,
          fileSize: 'Digital (PNAP)'
        },
        ...(targetInmate.documents || [])
      ]
    };

    const transitionRecord: LegalTransitionRecord = {
      transitionId: uniqueId('trn'),
      inmateId,
      processId: procId,
      inmateName: targetInmate.profile.fullName,
      matricula: targetInmate.profile.matricula,
      provinceId: targetInmate.provinceId,
      establishmentId: targetInmate.establishmentId,
      previousStatus,
      newStatus: 'CONDENADO',
      courtName: effectiveCourt,
      sentenceAcordaoNumber: String(input.sentenceAcordaoNumber).trim(),
      sentenceDate: String(input.sentenceDate || '').trim() || transitIso,
      transitDate: transitIso,
      totalSentenceYears: years,
      totalSentenceMonths: extraMonths,
      regime: input.regime === 'SEMI_ABERTO' ? 'SEMI_ABERTO' : 'FECHADO',
      judgeName: String(input.judgeName || '').trim() || 'Juiz de Direito',
      effectiveDate: nowIso,
      registeredBy: actor.user.profile.fullName,
      ...(input.notes ? { notes: String(input.notes).trim() } : {})
    };
    const pendingLcOpinion = await prepareEligibleLcOpinionInTx(
      tx,
      db,
      actor,
      updatedInmate,
      nextProcs,
      nowIso,
      nowIso.split('T')[0]
    );

    tx.set(procsRef.doc(procId), cleanUndefined(updatedProc));
    tx.set(inmateRef, cleanUndefined(updatedInmate));
    tx.set(
      db.collection('pnap_legal_transitions').doc(transitionRecord.transitionId),
      cleanUndefined(transitionRecord)
    );
    if (pendingLcOpinion) {
      tx.create(pendingLcOpinion.opRef, cleanUndefined(pendingLcOpinion.opinion));
      writeTxAuditLog(tx, db, pendingLcOpinion.auditEvent);
    }

    if (indexSnap.exists) {
      const idx = indexSnap.data() as NationalInmateIndexRecord;
      tx.set(
        indexRef,
        cleanUndefined(buildSyncedNationalIndexRecord(idx, updatedInmate, nowIso))
      );
    }

    if (statsSnap.exists && ROSTER_EFFECTIVE_CUSTODY_STATES.includes(custodyState)) {
      const updatedStats = buildUpdatedProvinceStatsOnLegalChange(
        statsSnap.data() as ProvinceStatistics,
        resolveEffectiveLegalStatusForStats(targetInmate),
        resolveEffectiveLegalStatusForStats(updatedInmate)
      );
      if (updatedStats) {
        tx.set(statsRef, cleanUndefined(updatedStats));
      }
    }

    writeTxAuditLog(
      tx,
      db,
      buildAuditRecord(actor, {
        action: 'INMATE_LEGAL_TRANSITION',
        targetResource: `pnap/provinces/${targetInmate.provinceId}/inmates/${inmateId}`,
        details: `Transição Penal [PROCESSO ${updatedProc.processNumber}]: ${targetInmate.profile.fullName} (${statusToCheck} ➔ CONDENADO) | Acórdão: ${transitionRecord.sentenceAcordaoNumber} · Termo: ${liq.dataTermoPena}.`,
        previousState: statusToCheck,
        newState: 'CONDENADO',
        expectedVersion: currentVersion,
        resultingVersion: nextVersion
      })
    );

    return { inmate: updatedInmate, transition: transitionRecord };
  });
}

/**
 * 3B. MARCO PROCESSUAL, DESPACHO DE EXCESSO PP, ACRÉSCIMO +4M, SUSPENSÃO & ESPECIAL COMPLEXIDADE (Art. 283.º CPPA)
 */
export async function advanceProcessPhaseTransactional(
  db: Firestore,
  actor: ActorContext,
  inmateId: string,
  processId: string,
  input: {
    targetMilestone?: ProcessMilestoneTarget;
    legalStatus?: 'DETIDO' | 'PREVENTIVO' | 'RECORRENTE';
    processRole?: ProcessRole;
    medidaCoacao?: MedidaCoacaoType;
    maintenanceDispatchRef?: string;
    excessJudgeDecisionRef?: string;
    excessOficioRef?: string;
    especialComplexidade?: boolean;
    maxAbstractPenaltyYears?: number;
    complexityDispatchRef?: string;
    acrescimo4Meses?: boolean;
    acrescimo4MesesDispatchRef?: string;
    addSuspensionInterval?: PreventiveSuspensionInterval;
    closeSuspensionStartDate?: string;
    closeSuspensionEndDate?: string;
    initialDetentionDate?: string;
    motivoAlteracao?: string;
    documentoSuporteRef?: string;
    operationId?: string;
    expectedVersion?: number;
  }
): Promise<{ inmate: Inmate; process: JudicialProcess; message: string; idempotentReplay?: boolean }> {
  if (input.especialComplexidade !== undefined) {
    const complexCheck = validateEspecialComplexidade({
      especialComplexidade: input.especialComplexidade,
      maxAbstractPenaltyYears: input.maxAbstractPenaltyYears,
      complexityDispatchRef: input.complexityDispatchRef
    });
    if (!complexCheck.allowed) {
      throw new StateMachineError(400, 'INVALID_SPECIAL_COMPLEXITY', complexCheck.message!);
    }
  }

  if (input.acrescimo4Meses !== undefined) {
    const acrCheck = validateAcrescimo4Meses({
      acrescimo4Meses: input.acrescimo4Meses,
      acrescimo4MesesDispatchRef: input.acrescimo4MesesDispatchRef
    });
    if (!acrCheck.allowed) {
      throw new StateMachineError(400, 'INVALID_ACRESCIMO_4_MESES', acrCheck.message!);
    }
  }

  if (input.targetMilestone && !input.maintenanceDispatchRef?.trim()) {
    throw new StateMachineError(
      400,
      'MISSING_MAINTENANCE_DISPATCH',
      'Avanço de marco processual exige referência/anexo do despacho judicial de manutenção da prisão preventiva.'
    );
  }

  if (input.initialDetentionDate?.trim() && (!input.motivoAlteracao?.trim() || !input.documentoSuporteRef?.trim())) {
    throw new StateMachineError(
      400,
      'RETROACTIVE_EDIT_REQUIRES_JUSTIFICATION',
      'Alteração retroativa da data de detenção inicial exige motivo fundamentado e documento de suporte anexo.'
    );
  }

  if (input.addSuspensionInterval) {
    const suspCheck = validatePreventiveSuspensionInterval(
      input.addSuspensionInterval,
      input.documentoSuporteRef,
      input.motivoAlteracao
    );
    if (!suspCheck.allowed) {
      throw new StateMachineError(400, 'INVALID_PREVENTIVE_SUSPENSION', suspCheck.message!);
    }
  }

  if (input.closeSuspensionStartDate?.trim() || input.closeSuspensionEndDate?.trim()) {
    if (!input.closeSuspensionStartDate?.trim() || !input.closeSuspensionEndDate?.trim()) {
      throw new StateMachineError(
        400,
        'INVALID_PREVENTIVE_SUSPENSION',
        'Encerramento de suspensão preventiva exige data de início e data de fim.'
      );
    }
    const sStart = normalizeIsoDateOnly(input.closeSuspensionStartDate);
    const sEnd = normalizeIsoDateOnly(input.closeSuspensionEndDate);
    if (sEnd < sStart) {
      throw new StateMachineError(
        400,
        'INVALID_PREVENTIVE_SUSPENSION',
        'Data de encerramento da suspensão preventiva não pode ser anterior ao início.'
      );
    }
    if (!input.motivoAlteracao?.trim() || !input.documentoSuporteRef?.trim()) {
      throw new StateMachineError(
        400,
        'MISSING_SUSPENSION_DOCUMENTATION',
        'Encerramento de suspensão preventiva exige fundamento legal e documento de suporte.'
      );
    }
  }

  const hasDirectStatusOrRoleMutation = Boolean(
    input.legalStatus || input.medidaCoacao || (input.processRole && !input.targetMilestone)
  );
  const hasAnySupportDoc = Boolean(
    input.documentoSuporteRef?.trim() ||
      input.maintenanceDispatchRef?.trim() ||
      input.complexityDispatchRef?.trim() ||
      input.acrescimo4MesesDispatchRef?.trim() ||
      input.excessJudgeDecisionRef?.trim() ||
      input.excessOficioRef?.trim()
  );
  if (hasDirectStatusOrRoleMutation && (!input.motivoAlteracao?.trim() || !hasAnySupportDoc)) {
    throw new StateMachineError(
      400,
      'MISSING_MUTATION_JUSTIFICATION',
      'Alteração de estatuto, papel processual ou medida de coação exige fundamento legal e documento de suporte.'
    );
  }

  return db.runTransaction(async (tx) => {
    const inmateRef = db.collection('pnap_inmates').doc(inmateId);
    const procsRef = inmateRef.collection('judicial_processes');
    const [inmateSnap, procsSnap] = await Promise.all([tx.get(inmateRef), tx.get(procsRef)]);

    if (!inmateSnap.exists) {
      throw new StateMachineError(404, 'INMATE_NOT_FOUND', 'FUR não encontrada.');
    }

    const inmate = inmateSnap.data() as Inmate;
    const existingProcs = procsSnap.docs.map((d) => d.data() as JudicialProcess);
    const targetProc = existingProcs.find((p) => p.processId === processId);

    if (!targetProc || !targetProc.isActive) {
      throw new StateMachineError(404, 'PROCESS_NOT_FOUND', 'Processo judicial ativo não encontrado.');
    }

    if (
      input.operationId &&
      (targetProc.lastOperationId === input.operationId ||
        targetProc.processedOperationIds?.includes(input.operationId))
    ) {
      return {
        inmate,
        process: targetProc,
        message: 'Operação idempotente já aplicada ao processo.',
        idempotentReplay: true
      };
    }

    const currentVersion = assertExpectedVersion(inmate, input.expectedVersion, { required: true });

    const nowIso = new Date().toISOString();
    let updatedProc: JudicialProcess = { ...targetProc };
    const actionNotes: string[] = [];

    if (input.initialDetentionDate?.trim()) {
      updatedProc.initialDetentionDate = normalizeIsoDateOnly(input.initialDetentionDate);
      actionNotes.push(`Data detenção ajustada p/ ${updatedProc.initialDetentionDate} (${input.documentoSuporteRef})`);
    }

    if (input.legalStatus) {
      updatedProc.legalStatus = input.legalStatus;
      updatedProc.situacaoJuridica = input.legalStatus;
      actionNotes.push(`Estatuto atualizado para ${input.legalStatus}`);
    }

    if (input.processRole) {
      updatedProc.processRole = input.processRole;
      actionNotes.push(`Papel processual: ${input.processRole}`);
    }

    if (input.medidaCoacao) {
      updatedProc.medidaCoacao = input.medidaCoacao;
      actionNotes.push(`Medida de coação: ${input.medidaCoacao}`);
    }

    if (input.especialComplexidade !== undefined) {
      updatedProc.especialComplexidade = Boolean(input.especialComplexidade);
      if (input.maxAbstractPenaltyYears !== undefined) {
        updatedProc.maxAbstractPenaltyYears = Number(input.maxAbstractPenaltyYears);
      }
      if (input.complexityDispatchRef?.trim()) {
        updatedProc.complexityDispatchRef = input.complexityDispatchRef.trim();
      }
      actionNotes.push(
        updatedProc.especialComplexidade
          ? `Especial Complexidade ativada (${updatedProc.complexityDispatchRef})`
          : 'Especial Complexidade removida'
      );
    }

    if (input.acrescimo4Meses !== undefined) {
      updatedProc.acrescimo4Meses = Boolean(input.acrescimo4Meses);
      if (input.acrescimo4MesesDispatchRef?.trim()) {
        updatedProc.acrescimo4MesesDispatchRef = input.acrescimo4MesesDispatchRef.trim();
      }
      actionNotes.push(
        updatedProc.acrescimo4Meses
          ? `Acréscimo +4 meses Art. 283.º n.º 3 CPPA (${updatedProc.acrescimo4MesesDispatchRef})`
          : 'Acréscimo +4 meses removido'
      );
    }

    if (input.addSuspensionInterval?.startDate) {
      const nextIntervals = [...(updatedProc.suspensaoPreventivaIntervals || [])];
      const docRef = (input.addSuspensionInterval.documentRef || input.documentoSuporteRef || '').trim();
      const legalBasis = (input.addSuspensionInterval.fundamentoLegal || input.motivoAlteracao || '').trim();
      nextIntervals.push({
        startDate: normalizeIsoDateOnly(input.addSuspensionInterval.startDate),
        ...(input.addSuspensionInterval.endDate?.trim()
          ? { endDate: normalizeIsoDateOnly(input.addSuspensionInterval.endDate) }
          : {}),
        reason: input.addSuspensionInterval.reason,
        fundamentoLegal: legalBasis,
        documentRef: docRef
      });
      updatedProc.suspensaoPreventivaIntervals = nextIntervals;
      actionNotes.push(`Suspensão legal preventiva registada (${input.addSuspensionInterval.reason} · ${docRef})`);
    }

    if (input.closeSuspensionStartDate?.trim() && input.closeSuspensionEndDate?.trim()) {
      const sStart = normalizeIsoDateOnly(input.closeSuspensionStartDate);
      const sEnd = normalizeIsoDateOnly(input.closeSuspensionEndDate);
      let closedMatch = false;
      updatedProc.suspensaoPreventivaIntervals = (updatedProc.suspensaoPreventivaIntervals || []).map((iv) => {
        if (iv.startDate === sStart && !iv.endDate) {
          closedMatch = true;
          return { ...iv, endDate: sEnd };
        }
        return iv;
      });
      if (!closedMatch) {
        throw new StateMachineError(
          404,
          'OPEN_SUSPENSION_NOT_FOUND',
          `Nenhuma suspensão preventiva em aberto encontrada com início em ${sStart}.`
        );
      }
      actionNotes.push(`Suspensão preventiva encerrada em ${sEnd} (${input.documentoSuporteRef!.trim()})`);
    }

    if (input.excessOficioRef?.trim()) {
      const ref = input.excessOficioRef.trim();
      updatedProc.excessOficioHistory = [
        { issuedAt: nowIso, reference: ref, issuedBy: actor.user.profile.fullName },
        ...(updatedProc.excessOficioHistory || [])
      ];
      actionNotes.push(`Ofício Reexame/Excesso PP emitido (${ref})`);
    }

    if (input.excessJudgeDecisionRef?.trim()) {
      updatedProc.excessJudgeDecisionRef = input.excessJudgeDecisionRef.trim();
      actionNotes.push(`Despacho Juiz registado (${updatedProc.excessJudgeDecisionRef})`);
    }

    if (input.targetMilestone) {
      const transitionSpec = NEXT_PHASE_BY_MILESTONE[input.targetMilestone];
      updatedProc.processPhaseStatus = transitionSpec.nextPhase;
      updatedProc.faseProcessual = transitionSpec.nextPhase;
      updatedProc.legalStatus = transitionSpec.nextLegalStatus;
      updatedProc.situacaoJuridica = transitionSpec.nextLegalStatus;
      updatedProc.maintenanceDispatchRef = input.maintenanceDispatchRef!.trim();
      delete updatedProc.excessJudgeDecisionRef;
      actionNotes.push(`${transitionSpec.label} · Despacho ${updatedProc.maintenanceDispatchRef}`);
    }

    const historyEntry: JudicialDecisionHistoryEntry = {
      id: uniqueId('dec'),
      kind: 'DECISAO_FASE',
      referenceDoc:
        input.documentoSuporteRef?.trim() ||
        input.addSuspensionInterval?.documentRef?.trim() ||
        input.maintenanceDispatchRef?.trim() ||
        input.complexityDispatchRef?.trim() ||
        input.acrescimo4MesesDispatchRef?.trim() ||
        input.excessJudgeDecisionRef?.trim() ||
        input.excessOficioRef?.trim() ||
        targetProc.processNumber,
      courtOrAuthority: targetProc.courtName,
      reason:
        input.motivoAlteracao?.trim() ||
        input.addSuspensionInterval?.fundamentoLegal?.trim() ||
        actionNotes.join(' · ') ||
        'Atualização processual',
      date: nowIso.split('T')[0],
      recordedAt: nowIso,
      recordedByUid: actor.user.uid,
      recordedByName: actor.user.profile.fullName,
      previousState: resolveEffectivePhaseStatus(targetProc, inmate),
      newState: resolveEffectivePhaseStatus(updatedProc, inmate)
    };
    updatedProc.decisionsHistory = [historyEntry, ...(targetProc.decisionsHistory || [])];
    updatedProc.version = (targetProc.version || 1) + 1;
    if (input.operationId) {
      updatedProc.lastOperationId = input.operationId;
      updatedProc.processedOperationIds = [
        ...(targetProc.processedOperationIds || []).slice(-19),
        input.operationId
      ];
    }
    updatedProc.updatedAt = nowIso;
    updatedProc.updatedBy = actor.user.profile.fullName;

    const nextProcs = existingProcs.map((p) => (p.processId === processId ? updatedProc : p));
    const syncedInmate = syncInmateWithPenalDeadlines(inmate, nextProcs);
    const nextVersion = currentVersion + 1;
    const updatedInmate: Inmate = {
      ...syncedInmate,
      version: nextVersion,
      updatedAt: nowIso,
      updatedBy: actor.user.profile.fullName
    };

    const indexRef = db.collection('pnap_national_inmate_index').doc(inmateId);
    const statsRef = db.collection('pnap_province_stats').doc(inmate.provinceId);
    const [indexSnap, statsSnap, pendingLcOpinion] = await Promise.all([
      tx.get(indexRef),
      tx.get(statsRef),
      prepareEligibleLcOpinionInTx(tx, db, actor, updatedInmate, nextProcs, nowIso, nowIso.split('T')[0])
    ]);

    tx.set(procsRef.doc(processId), cleanUndefined(updatedProc));
    tx.set(inmateRef, cleanUndefined(updatedInmate));
    if (indexSnap.exists) {
      const idx = indexSnap.data() as NationalInmateIndexRecord;
      tx.set(
        indexRef,
        cleanUndefined(buildSyncedNationalIndexRecord(idx, updatedInmate, nowIso))
      );
    }
    if (
      statsSnap.exists &&
      ROSTER_EFFECTIVE_CUSTODY_STATES.includes(resolveEffectiveCustodyState(inmate))
    ) {
      const updatedStats = buildUpdatedProvinceStatsOnLegalChange(
        statsSnap.data() as ProvinceStatistics,
        resolveEffectiveLegalStatusForStats(inmate),
        resolveEffectiveLegalStatusForStats(updatedInmate)
      );
      if (updatedStats) {
        tx.set(statsRef, cleanUndefined(updatedStats));
      }
    }
    if (pendingLcOpinion) {
      tx.create(pendingLcOpinion.opRef, cleanUndefined(pendingLcOpinion.opinion));
      writeTxAuditLog(tx, db, pendingLcOpinion.auditEvent);
    }

    const summaryText = actionNotes.join(' · ') || 'Processo preventivo atualizado.';
    writeTxAuditLog(
      tx,
      db,
      buildAuditRecord(actor, {
        action: 'PROCESS_PHASE_UPDATED',
        targetResource: `pnap/inmates/${inmateId}/judicial_processes/${processId}`,
        details: `Processo ${updatedProc.processNumber}: ${summaryText}`,
        previousState: resolveEffectivePhaseStatus(targetProc, inmate),
        newState: resolveEffectivePhaseStatus(updatedProc, updatedInmate),
        expectedVersion: currentVersion,
        resultingVersion: nextVersion
      })
    );

    return {
      inmate: updatedInmate,
      process: updatedProc,
      message: `Processo ${updatedProc.processNumber}: ${summaryText}`
    };
  });
}

/**
 * 3C. PERDÃO / INDULTO / DETRAÇÃO SEM SOBREPOSIÇÃO (Art. 59.º / 80.º CP)
 */
export async function applySentenceAdjustmentTransactional(
  db: Firestore,
  actor: ActorContext,
  inmateId: string,
  processId: string,
  input: {
    addPerdaoDays?: number;
    addDetractionDays?: number;
    detractionInterval?: DetentionInterval;
    crimeInadmissivelLc?: boolean;
    crimeGraveTwoThirds?: boolean;
    jaBeneficiouLcAntes?: boolean;
    reincidente?: boolean;
    dispatchRef: string;
    motivoAlteracao?: string;
    operationId?: string;
    expectedVersion?: number;
  }
): Promise<{ inmate: Inmate; process: JudicialProcess; message: string; idempotentReplay?: boolean }> {
  if (!input.dispatchRef?.trim() || !input.motivoAlteracao?.trim()) {
    throw new StateMachineError(
      400,
      'MISSING_ADJUSTMENT_DISPATCH',
      'Bloqueio Retroativo: alteração de liquidação exige motivo fundamentado (motivoAlteracao) e referência documental do despacho/diploma (dispatchRef).'
    );
  }

  return db.runTransaction(async (tx) => {
    const inmateRef = db.collection('pnap_inmates').doc(inmateId);
    const procsRef = inmateRef.collection('judicial_processes');
    const [inmateSnap, procsSnap] = await Promise.all([tx.get(inmateRef), tx.get(procsRef)]);

    if (!inmateSnap.exists) {
      throw new StateMachineError(404, 'INMATE_NOT_FOUND', 'FUR não encontrada.');
    }

    const inmate = inmateSnap.data() as Inmate;
    const existingProcs = procsSnap.docs.map((d) => d.data() as JudicialProcess);
    const targetProc = existingProcs.find((p) => p.processId === processId);
    if (!targetProc || !targetProc.isActive) {
      throw new StateMachineError(404, 'PROCESS_NOT_FOUND', 'Processo judicial ativo não encontrado.');
    }

    if (
      input.operationId &&
      (targetProc.lastOperationId === input.operationId ||
        targetProc.processedOperationIds?.includes(input.operationId))
    ) {
      return {
        inmate,
        process: targetProc,
        message: 'Ajuste de liquidação já registado (idempotência).',
        idempotentReplay: true
      };
    }

    const currentVersion = assertExpectedVersion(inmate, input.expectedVersion, { required: true });
    const nowIso = new Date().toISOString();
    const addPerdao = Math.max(0, Math.floor(Number(input.addPerdaoDays) || 0));
    const addDetraction = Math.max(0, Math.floor(Number(input.addDetractionDays) || 0));

    const nextPerdao = Math.max(0, Math.floor(Number(targetProc.diasPerdao) || 0)) + addPerdao;
    const existingIntervals = [...(targetProc.detractionIntervals || [])];
    if (input.detractionInterval?.startDate && input.detractionInterval?.endDate) {
      existingIntervals.push({
        ...input.detractionInterval,
        processId: targetProc.processId,
        label: input.detractionInterval.label || `Despacho ${input.dispatchRef.trim()}`
      });
    }
    const mergedIntervals = mergeCalendarIntervalsAndCountUniqueDays(existingIntervals);
    const nextDetracao = Math.max(
      mergedIntervals.totalUniqueDays,
      Math.max(0, Math.floor(Number(targetProc.diasDetracao) || 0)) + addDetraction
    );

    const nextCrimeInadmissivel =
      input.crimeInadmissivelLc !== undefined
        ? Boolean(input.crimeInadmissivelLc)
        : Boolean(targetProc.crimeInadmissivelLc);
    const nextCrimeGrave =
      input.crimeGraveTwoThirds !== undefined
        ? Boolean(input.crimeGraveTwoThirds)
        : Boolean(targetProc.crimeGraveTwoThirds);
    const nextJaBeneficiou =
      input.jaBeneficiouLcAntes !== undefined
        ? Boolean(input.jaBeneficiouLcAntes)
        : Boolean(targetProc.jaBeneficiouLcAntes);
    const nextReincidente =
      input.reincidente !== undefined
        ? Boolean(input.reincidente)
        : Boolean(targetProc.reincidente);

    const liq = computeSentenceLiquidation({
      startDate: targetProc.startDate || inmate.admission.admissionDate,
      penaAnos: targetProc.totalSentenceYears,
      penaMeses: targetProc.totalSentenceMonths,
      penaDias: targetProc.totalSentenceDays,
      diasDetracao: nextDetracao,
      detractionIntervals: mergedIntervals.mergedIntervals,
      diasFuga: targetProc.diasFuga,
      diasPerdao: nextPerdao,
      crimeInadmissivelLc: nextCrimeInadmissivel,
      crimeGraveTwoThirds: nextCrimeGrave,
      jaBeneficiouLcAntes: nextJaBeneficiou,
      reincidente: nextReincidente,
      consentimentoReclusoLc: targetProc.consentimentoReclusoLc,
      decisaoJudicialLcEstado: targetProc.decisaoJudicialLc?.estado,
      paroleExitDate: targetProc.paroleDate,
      paroleRevokedAt: targetProc.revokedAt
    });

    const histEntry: JudicialDecisionHistoryEntry = {
      id: uniqueId('dec'),
      kind: addPerdao > 0 ? 'INDULTO_PERDAO' : 'AJUSTE_LIQUIDACAO',
      referenceDoc: input.dispatchRef.trim(),
      courtOrAuthority: targetProc.courtName,
      reason:
        input.motivoAlteracao?.trim() ||
        `Perdão total ${nextPerdao}d · Detração total ${nextDetracao}d · Termo ${liq.dataTermoPena}`,
      date: nowIso.split('T')[0],
      recordedAt: nowIso,
      recordedByUid: actor.user.uid,
      recordedByName: actor.user.profile.fullName
    };

    const updatedProc: JudicialProcess = {
      ...targetProc,
      diasPerdao: nextPerdao,
      diasDetracao: nextDetracao,
      ...(mergedIntervals.mergedIntervals.length > 0
        ? { detractionIntervals: mergedIntervals.mergedIntervals }
        : {}),
      crimeInadmissivelLc: nextCrimeInadmissivel,
      crimeGraveTwoThirds: nextCrimeGrave,
      jaBeneficiouLcAntes: nextJaBeneficiou,
      reincidente: nextReincidente,
      ...(liq.dataLicenca14 ? { quarterSentenceDate: liq.dataLicenca14 } : {}),
      eligibleParoleDate: liq.dataLc || '',
      ...(liq.twoThirdsDate ? { twoThirdsDate: liq.twoThirdsDate } : {}),
      ...(liq.dataLc56Individual ? { fiveSixthsDate: liq.dataLc56Individual } : {}),
      endOfSentenceDate: liq.dataTermoPena,
      decisionsHistory: [histEntry, ...(targetProc.decisionsHistory || [])],
      version: (targetProc.version || 1) + 1,
      ...(input.operationId
        ? {
            lastOperationId: input.operationId,
            processedOperationIds: [...(targetProc.processedOperationIds || []).slice(-19), input.operationId]
          }
        : {}),
      updatedAt: nowIso,
      updatedBy: actor.user.profile.fullName
    };

    const nextProcs = existingProcs.map((p) => (p.processId === processId ? updatedProc : p));
    const syncedInmate = syncInmateWithPenalDeadlines(inmate, nextProcs);
    const nextVersion = currentVersion + 1;
    const updatedInmate: Inmate = {
      ...syncedInmate,
      version: nextVersion,
      updatedAt: nowIso,
      updatedBy: actor.user.profile.fullName
    };
    const indexRef = db.collection('pnap_national_inmate_index').doc(inmateId);
    const statsRef = db.collection('pnap_province_stats').doc(inmate.provinceId);
    const [indexSnap, statsSnap, pendingLcOpinion] = await Promise.all([
      tx.get(indexRef),
      tx.get(statsRef),
      prepareEligibleLcOpinionInTx(
        tx,
        db,
        actor,
        updatedInmate,
        nextProcs,
        nowIso,
        nowIso.split('T')[0]
      )
    ]);

    tx.set(procsRef.doc(processId), cleanUndefined(updatedProc));
    tx.set(inmateRef, cleanUndefined(updatedInmate));
    if (indexSnap.exists) {
      const idx = indexSnap.data() as NationalInmateIndexRecord;
      tx.set(
        indexRef,
        cleanUndefined(buildSyncedNationalIndexRecord(idx, updatedInmate, nowIso))
      );
    }
    if (
      statsSnap.exists &&
      ROSTER_EFFECTIVE_CUSTODY_STATES.includes(resolveEffectiveCustodyState(inmate))
    ) {
      const updatedStats = buildUpdatedProvinceStatsOnLegalChange(
        statsSnap.data() as ProvinceStatistics,
        resolveEffectiveLegalStatusForStats(inmate),
        resolveEffectiveLegalStatusForStats(updatedInmate)
      );
      if (updatedStats) {
        tx.set(statsRef, cleanUndefined(updatedStats));
      }
    }
    if (pendingLcOpinion) {
      tx.create(pendingLcOpinion.opRef, cleanUndefined(pendingLcOpinion.opinion));
      writeTxAuditLog(tx, db, pendingLcOpinion.auditEvent);
    }

    writeTxAuditLog(
      tx,
      db,
      buildAuditRecord(actor, {
        action: 'SENTENCE_LIQUIDATION_ADJUSTED',
        targetResource: `pnap/inmates/${inmateId}/judicial_processes/${processId}`,
        details: `Ajuste penal [${updatedProc.processNumber}] · Ref: ${input.dispatchRef.trim()} · Perdão total: ${nextPerdao}d · Detração: ${nextDetracao}d · Novo Termo: ${liq.dataTermoPena}.`,
        expectedVersion: currentVersion,
        resultingVersion: nextVersion
      })
    );

    return {
      inmate: updatedInmate,
      process: updatedProc,
      message: `Liquidação atualizada (${updatedProc.processNumber}): Termo ${liq.dataTermoPena}${
        liq.dataLc ? ` · LC ${liq.dataLc}` : ' · LC Vedada/N.A.'
      }.`
    };
  });
}

/**
 * 3D. ALGORITMO C: CÚMULO JURÍDICO (Art. 78.º CP)
 * Ação atómica com validação rigorosa [MAX(parcelares), MIN(SUM, 35 anos)] e detração sem sobreposição.
 */
export async function registerCumuloJuridicoTransactional(
  db: Firestore,
  actor: ActorContext,
  inmateId: string,
  input: {
    selectedProcessIds: string[];
    newProcessNumber: string;
    courtName: string;
    judgeName?: string;
    acordaoNumber: string;
    penaUnicaAnos: number;
    penaUnicaMeses: number;
    penaUnicaDias?: number;
    crimeInadmissivelLc?: boolean;
    crimeGraveTwoThirds?: boolean;
    startDate?: string;
    expectedVersion?: number;
  }
): Promise<{ inmate: Inmate; cumuloProcess: JudicialProcess; message: string }> {
  if (
    !input.newProcessNumber?.trim() ||
    !input.courtName?.trim() ||
    !input.acordaoNumber?.trim()
  ) {
    throw new StateMachineError(
      400,
      'MISSING_CUMULO_DATA',
      'N.º do processo de cúmulo, tribunal e acórdão são obrigatórios.'
    );
  }

  return db.runTransaction(async (tx) => {
    const inmateRef = db.collection('pnap_inmates').doc(inmateId);
    const procsRef = inmateRef.collection('judicial_processes');
    const [inmateSnap, procsSnap] = await Promise.all([tx.get(inmateRef), tx.get(procsRef)]);

    if (!inmateSnap.exists) {
      throw new StateMachineError(404, 'INMATE_NOT_FOUND', 'FUR não encontrada.');
    }

    const inmate = inmateSnap.data() as Inmate;
    const currentVersion = assertExpectedVersion(inmate, input.expectedVersion, { required: true });
    const existingProcs = procsSnap.docs.map((d) => d.data() as JudicialProcess);

    const years = Math.max(0, Math.floor(Number(input.penaUnicaAnos) || 0));
    const months = Math.max(0, Math.floor(Number(input.penaUnicaMeses) || 0));
    const days = Math.max(0, Math.floor(Number(input.penaUnicaDias) || 0));

    const selected = existingProcs.filter((p) => input.selectedProcessIds.includes(p.processId));
    const startDate = normalizeIsoDateOnly(
      input.startDate || selected[0]?.startDate || inmate.admission.sentenceCountStartDate || inmate.admission.admissionDate
    );

    const validation = validateCumuloJuridico(existingProcs, input.selectedProcessIds, {
      penaAnos: years,
      penaMeses: months,
      penaDias: days,
      startDate
    });

    if (!validation.valid) {
      throw new StateMachineError(400, 'INVALID_CUMULO_BOUNDS', validation.errors[0], {
        errors: validation.errors
      });
    }

    const nowIso = new Date().toISOString();
    const todayIso = nowIso.split('T')[0];
    const newProcessId = uniqueId('proc');
    const inheritedInadmissivel =
      input.crimeInadmissivelLc !== undefined
        ? Boolean(input.crimeInadmissivelLc)
        : selected.some((p) => p.crimeInadmissivelLc);
    const inheritedGrave =
      input.crimeGraveTwoThirds !== undefined
        ? Boolean(input.crimeGraveTwoThirds)
        : selected.some((p) => p.crimeGraveTwoThirds);

    const liq = computeSentenceLiquidation({
      processId: newProcessId,
      processNumber: input.newProcessNumber.trim(),
      startDate,
      penaAnos: years,
      penaMeses: months,
      penaDias: days,
      diasDetracao: validation.uniqueDetractionDays,
      detractionIntervals: validation.mergedIntervals,
      diasFuga: validation.totalEscapeDays,
      diasPerdao: 0,
      crimeInadmissivelLc: inheritedInadmissivel,
      crimeGraveTwoThirds: inheritedGrave
    });

    const cumuloProcess: JudicialProcess = {
      processId: newProcessId,
      inmateId,
      provinceId: inmate.provinceId,
      establishmentId: inmate.establishmentId,
      processNumber: input.newProcessNumber.trim(),
      courtName: input.courtName.trim(),
      ...(input.judgeName?.trim() ? { judgeName: input.judgeName.trim() } : {}),
      crimeCategory: `Cúmulo Jurídico (${selected.map((p) => p.processNumber).join(' + ')})`,
      penalCodeArticle: 'Art. 78.º CP (Cúmulo Jurídico)',
      legalStatus: 'CONDENADO',
      processPhaseStatus: 'CONDENADO_ATIVO',
      sentenceAcordaoNumber: input.acordaoNumber.trim(),
      transitDate: todayIso,
      totalSentenceYears: years,
      totalSentenceMonths: years * 12 + months,
      ...(days > 0 ? { totalSentenceDays: days } : {}),
      diasDetracao: validation.uniqueDetractionDays,
      ...(validation.mergedIntervals.length > 0
        ? { detractionIntervals: validation.mergedIntervals }
        : {}),
      ...(validation.totalEscapeDays > 0 ? { diasFuga: validation.totalEscapeDays } : {}),
      ...(inheritedInadmissivel ? { crimeInadmissivelLc: true } : {}),
      ...(inheritedGrave ? { crimeGraveTwoThirds: true } : {}),
      startDate,
      ...(liq.dataLicenca14 ? { quarterSentenceDate: liq.dataLicenca14 } : {}),
      eligibleParoleDate: liq.dataLc || '',
      ...(liq.twoThirdsDate ? { twoThirdsDate: liq.twoThirdsDate } : {}),
      endOfSentenceDate: liq.dataTermoPena,
      absorbedProcessIds: selected.map((p) => p.processId),
      isActive: true,
      updatedAt: nowIso,
      updatedBy: actor.user.profile.fullName
    };

    const nextProcs: JudicialProcess[] = [
      ...existingProcs.map((p) =>
        input.selectedProcessIds.includes(p.processId)
          ? {
              ...p,
              isActive: false,
              processPhaseStatus: 'ABSORVIDO_CUMULO' as const,
              cumuloTargetProcessId: newProcessId,
              extintionReason: `ABSORVIDO_CUMULO (${cumuloProcess.processNumber})`,
              extintionDate: todayIso,
              updatedAt: nowIso,
              updatedBy: actor.user.profile.fullName
            }
          : p
      ),
      cumuloProcess
    ];

    const syncedInmate = syncInmateWithPenalDeadlines(inmate, nextProcs);
    const nextVersion = currentVersion + 1;
    const updatedInmate: Inmate = {
      ...syncedInmate,
      version: nextVersion,
      updatedAt: nowIso,
      updatedBy: actor.user.profile.fullName
    };

    const indexRef = db.collection('pnap_national_inmate_index').doc(inmateId);
    const statsRef = db.collection('pnap_province_stats').doc(inmate.provinceId);
    const [indexSnap, statsSnap, pendingLcOpinion] = await Promise.all([
      tx.get(indexRef),
      tx.get(statsRef),
      prepareEligibleLcOpinionInTx(tx, db, actor, updatedInmate, nextProcs, nowIso, todayIso)
    ]);

    for (const p of nextProcs) {
      if (input.selectedProcessIds.includes(p.processId) || p.processId === newProcessId) {
        tx.set(procsRef.doc(p.processId), cleanUndefined(p));
      }
    }
    tx.set(inmateRef, cleanUndefined(updatedInmate));
    if (pendingLcOpinion) {
      tx.create(pendingLcOpinion.opRef, cleanUndefined(pendingLcOpinion.opinion));
      writeTxAuditLog(tx, db, pendingLcOpinion.auditEvent);
    }
    if (indexSnap.exists) {
      const idx = indexSnap.data() as NationalInmateIndexRecord;
      tx.set(
        indexRef,
        cleanUndefined(
          buildSyncedNationalIndexRecord(idx, updatedInmate, nowIso, {
            processNumber: cumuloProcess.processNumber
          })
        )
      );
    }
    if (
      statsSnap.exists &&
      ROSTER_EFFECTIVE_CUSTODY_STATES.includes(resolveEffectiveCustodyState(inmate))
    ) {
      const updatedStats = buildUpdatedProvinceStatsOnLegalChange(
        statsSnap.data() as ProvinceStatistics,
        resolveEffectiveLegalStatusForStats(inmate),
        resolveEffectiveLegalStatusForStats(updatedInmate)
      );
      if (updatedStats) {
        tx.set(statsRef, cleanUndefined(updatedStats));
      }
    }

    writeTxAuditLog(
      tx,
      db,
      buildAuditRecord(actor, {
        action: 'CUMULO_JURIDICO_REGISTERED',
        targetResource: `pnap/inmates/${inmateId}/judicial_processes/${newProcessId}`,
        details: `Cúmulo Jurídico [${cumuloProcess.processNumber}] (${years}a ${months}m ${days}d): absorvidos ${selected.map((p) => p.processNumber).join(', ')} · Detração única: ${validation.uniqueDetractionDays}d · Termo: ${liq.dataTermoPena}.`,
        expectedVersion: currentVersion,
        resultingVersion: nextVersion
      })
    );

    return {
      inmate: updatedInmate,
      cumuloProcess,
      message: `Cúmulo Jurídico registado (${cumuloProcess.processNumber}): ${selected.length} processos absorvidos · Detração única ${validation.uniqueDetractionDays}d · Termo ${liq.dataTermoPena}.`
    };
  });
}

/**
 * 3E. REGISTO DE DECISÕES JUDICIAIS, RECURSOS, TRÂNSITO, MANDADOS, CONSENTIMENTO LC & REVOGAÇÃO LC
 * Separa explicitamente elegibilidade calculada da concessão judicial e impede alterações retroativas sem suporte documental.
 */
export async function recordJudicialDecisionTransactional(
  db: Firestore,
  actor: ActorContext,
  inmateId: string,
  processId: string,
  input: {
    decisionType:
      | 'SENTENCA_1A'
      | 'RECURSO'
      | 'TRANSITO'
      | 'INDULTO_PERDAO'
      | 'MANDADO'
      | 'LC_CONSENTIMENTO'
      | 'LC_DECISAO'
      | 'REVOGACAO_LC';
    referenceDoc: string;
    courtOrAuthority?: string;
    decisionDate?: string;
    reason: string;
    hasPendingAppeal?: boolean;
    totalSentenceYears?: number;
    totalSentenceMonths?: number;
    totalSentenceDays?: number;
    guiaExecucaoRef?: string;
    addPerdaoDays?: number;
    consentimentoReclusoLc?: boolean;
    lcDecisionEstado?: 'PENDENTE' | 'CONCEDIDA' | 'NEGADA' | 'REVOGADA';
    paroleExitDate?: string;
    revokedAt?: string;
    operationId?: string;
    expectedVersion?: number;
  }
): Promise<{ inmate: Inmate; process: JudicialProcess; message: string; idempotentReplay?: boolean }> {
  if (!input.referenceDoc?.trim() || !input.reason?.trim()) {
    throw new StateMachineError(
      400,
      'MISSING_DECISION_DOCUMENTATION',
      'Documento de referência (acórdão, recurso, mandado ou despacho) e fundamentação são obrigatórios.'
    );
  }

  return db.runTransaction(async (tx) => {
    const inmateRef = db.collection('pnap_inmates').doc(inmateId);
    const procsRef = inmateRef.collection('judicial_processes');
    const [inmateSnap, procsSnap] = await Promise.all([tx.get(inmateRef), tx.get(procsRef)]);

    if (!inmateSnap.exists) {
      throw new StateMachineError(404, 'INMATE_NOT_FOUND', 'FUR não encontrada.');
    }

    const inmate = inmateSnap.data() as Inmate;
    const existingProcs = procsSnap.docs.map((d) => d.data() as JudicialProcess);
    const targetProc = existingProcs.find((p) => p.processId === processId);
    if (!targetProc) {
      throw new StateMachineError(404, 'PROCESS_NOT_FOUND', 'Processo judicial não encontrado.');
    }

    if (
      input.operationId &&
      (targetProc.lastOperationId === input.operationId ||
        targetProc.processedOperationIds?.includes(input.operationId))
    ) {
      return {
        inmate,
        process: targetProc,
        message: 'Decisão judicial já registada (idempotência).',
        idempotentReplay: true
      };
    }

    const currentVersion = assertExpectedVersion(inmate, input.expectedVersion, { required: true });
    const isAlreadyTransited =
      targetProc.legalStatus === 'TRANSITO_EM_JULGADO' ||
      targetProc.transitoEmJulgado?.transitado === true;

    if (
      isAlreadyTransited &&
      (input.decisionType === 'SENTENCA_1A' || input.decisionType === 'RECURSO')
    ) {
      throw new StateMachineError(
        409,
        'SENTENCE_ALREADY_TRANSITED',
        'Bloqueio Legal: processo já possui sentença transitada em julgado; não é permitido sobrescrever sentença de 1.ª instância ou reabrir recurso ordinário.'
      );
    }
    if (
      input.decisionType === 'TRANSITO' &&
      targetProc.legalStatus === 'TRANSITO_EM_JULGADO' &&
      targetProc.transitoEmJulgado?.transitado === true
    ) {
      throw new StateMachineError(
        409,
        'ALREADY_TRANSITED',
        'Trânsito em julgado já se encontra certificado neste processo.'
      );
    }

    const nowIso = new Date().toISOString();
    const todayIso = nowIso.split('T')[0];
    const eventDate = normalizeIsoDateOnly(input.decisionDate || todayIso);

    let updatedProc: JudicialProcess = { ...targetProc };
    let message = '';
    const prevState = targetProc.legalStatus;

    if (input.decisionType === 'SENTENCA_1A') {
      const yrs = Math.max(0, Math.floor(Number(input.totalSentenceYears ?? targetProc.totalSentenceYears) || 0));
      const mos = Math.max(0, Math.floor(Number(input.totalSentenceMonths ?? targetProc.totalSentenceMonths) || 0));
      const dys = Math.max(0, Math.floor(Number(input.totalSentenceDays ?? targetProc.totalSentenceDays) || 0));
      const pendingAppeal = Boolean(input.hasPendingAppeal ?? true);
      updatedProc.sentenceAcordaoNumber = input.referenceDoc.trim();
      updatedProc.sentenceDate = eventDate;
      updatedProc.totalSentenceYears = yrs;
      updatedProc.totalSentenceMonths = mos;
      if (dys > 0) updatedProc.totalSentenceDays = dys;
      updatedProc.hasPendingAppeal = pendingAppeal;
      if (pendingAppeal) {
        updatedProc.legalStatus = 'RECORRENTE';
        updatedProc.situacaoJuridica = 'RECORRENTE';
        updatedProc.processPhaseStatus = 'PREVENTIVO_RECURSO';
        updatedProc.faseProcessual = 'PREVENTIVO_RECURSO';
        updatedProc.transitoEmJulgado = {
          ...(updatedProc.transitoEmJulgado || {}),
          transitado: false,
          hasPendingAppeal: true,
          appealRef: input.referenceDoc.trim(),
          appealFiledAt: eventDate
        };
        message = `Sentença de 1.ª Instância registada COM recurso pendente (${yrs}a ${mos}m): estatuto mantido em RECORRENTE (sem execução definitiva até trânsito).`;
      } else {
        updatedProc.legalStatus = 'CONDENADO';
        updatedProc.situacaoJuridica = 'CONDENADO';
        updatedProc.processPhaseStatus = 'CONDENADO_ATIVO';
        updatedProc.faseProcessual = 'CONDENADO_ATIVO';
        updatedProc.transitDate = eventDate;
        if (input.guiaExecucaoRef?.trim()) updatedProc.guiaExecucaoRef = input.guiaExecucaoRef.trim();
        updatedProc.transitoEmJulgado = {
          transitado: true,
          transitDate: eventDate,
          hasPendingAppeal: false,
          ...(input.guiaExecucaoRef?.trim() ? { guiaExecucaoRef: input.guiaExecucaoRef.trim() } : {})
        };
        message = `Sentença condenatória registada sem recurso (${yrs}a ${mos}m).`;
      }
    } else if (input.decisionType === 'RECURSO') {
      updatedProc.hasPendingAppeal = true;
      updatedProc.legalStatus = 'RECORRENTE';
      updatedProc.situacaoJuridica = 'RECORRENTE';
      updatedProc.processPhaseStatus = 'PREVENTIVO_RECURSO';
      updatedProc.faseProcessual = 'PREVENTIVO_RECURSO';
      updatedProc.transitoEmJulgado = {
        ...(updatedProc.transitoEmJulgado || {}),
        transitado: false,
        hasPendingAppeal: true,
        appealRef: input.referenceDoc.trim(),
        appealFiledAt: eventDate
      };
      message = `Recurso pendente registado (${input.referenceDoc.trim()}): processo em RECORRENTE (prazo preventivo 18m/20m).`;
    } else if (input.decisionType === 'TRANSITO') {
      updatedProc.hasPendingAppeal = false;
      updatedProc.transitDate = eventDate;
      updatedProc.legalStatus = 'TRANSITO_EM_JULGADO';
      updatedProc.situacaoJuridica = 'TRANSITO_EM_JULGADO';
      updatedProc.processPhaseStatus = 'CONDENADO_ATIVO';
      updatedProc.faseProcessual = 'CONDENADO_ATIVO';
      updatedProc.medidaCoacao = 'EXECUCAO_PENA';
      if (input.guiaExecucaoRef?.trim()) {
        updatedProc.guiaExecucaoRef = input.guiaExecucaoRef.trim();
      }
      updatedProc.transitoEmJulgado = {
        ...(updatedProc.transitoEmJulgado || {}),
        transitado: true,
        transitDate: eventDate,
        hasPendingAppeal: false,
        guiaExecucaoRef: input.guiaExecucaoRef?.trim() || input.referenceDoc.trim()
      };
      message = `Trânsito em julgado certificado (${eventDate}) · Guia ${updatedProc.guiaExecucaoRef || input.referenceDoc.trim()}.`;
    } else if (input.decisionType === 'INDULTO_PERDAO') {
      const addPardon = Math.max(0, Math.floor(Number(input.addPerdaoDays) || 0));
      updatedProc.diasPerdao = Math.max(0, Math.floor(Number(updatedProc.diasPerdao) || 0)) + addPardon;
      message = `Perdão / Indulto registado (+${addPardon}d · Ref. ${input.referenceDoc.trim()}).`;
    } else if (input.decisionType === 'MANDADO') {
      updatedProc.excessJudgeDecisionRef = input.referenceDoc.trim();
      message = `Mandado / Ordem judicial averbada (${input.referenceDoc.trim()}).`;
    } else if (input.decisionType === 'LC_CONSENTIMENTO') {
      const consented = Boolean(input.consentimentoReclusoLc);
      updatedProc.consentimentoReclusoLc = consented;
      updatedProc.consentimentoReclusoRef = input.referenceDoc.trim();
      updatedProc.consentimentoReclusoAt = eventDate;
      updatedProc.liberdadeCondicional = {
        ...(updatedProc.liberdadeCondicional || { estadoInstrucao: 'EM_INSTRUCAO_REABILITACAO' }),
        consentimentoRecluso: consented,
        consentimentoRef: input.referenceDoc.trim(),
        estadoInstrucao: consented ? 'EM_INSTRUCAO_REABILITACAO' : 'PENDENTE_INSTRUCAO'
      };
      message = consented
        ? `Consentimento expresso do recluso para LC registado (${input.referenceDoc.trim()}).`
        : `Recusa de consentimento para LC registada (${input.referenceDoc.trim()}).`;
    } else if (input.decisionType === 'LC_DECISAO') {
      const lcEstado = input.lcDecisionEstado || 'PENDENTE';
      if (lcEstado === 'CONCEDIDA' && !updatedProc.consentimentoReclusoLc && !input.consentimentoReclusoLc) {
        throw new StateMachineError(
          400,
          'LC_REQUIRES_INMATE_CONSENT',
          'Bloqueio Art. 59.º CPA: concessão judicial de Liberdade Condicional exige consentimento prévio do recluso.'
        );
      }
      if (lcEstado === 'CONCEDIDA') {
        const rawProc = updatedProc as JudicialProcess & {
          cpaArticleNumber?: number | null;
          penaEmCumuloJuridico?: boolean;
          art331AtentadoVida?: boolean;
          art329RebeliaoArmada?: boolean;
          art330SabotagemPerigoTerritorialIndependencia?: boolean;
          crimeContraSegurancaEstadoManual?: boolean;
          crimeTerrorismoEspecial?: boolean;
          vitimaMenor14Anos?: boolean;
        };
        const targetCrimeClass = classifyCrimeForParoleEligibility({
          articleNumber: rawProc.cpaArticleNumber ?? null,
          crimeText: updatedProc.crimeCategory,
          penalArticleText: updatedProc.penalCodeArticle,
          legacyCrimeFamily: inmate.admission?.crimeFamily,
          penaAplicadaAnos: updatedProc.totalSentenceYears,
          penaAplicadaMeses: updatedProc.totalSentenceMonths,
          penaAplicadaDias: updatedProc.totalSentenceDays,
          penaEmCumuloJuridico: Boolean(
            rawProc.penaEmCumuloJuridico ||
              (updatedProc.absorbedProcessIds && updatedProc.absorbedProcessIds.length > 0)
          ),
          art331AtentadoVida: rawProc.art331AtentadoVida,
          art329RebeliaoArmada: rawProc.art329RebeliaoArmada,
          art330SabotagemPerigoTerritorialIndependencia:
            rawProc.art330SabotagemPerigoTerritorialIndependencia,
          crimeContraSegurancaEstadoManual: rawProc.crimeContraSegurancaEstadoManual,
          crimeTerrorismoEspecial: rawProc.crimeTerrorismoEspecial,
          vitimaMenor14Anos: rawProc.vitimaMenor14Anos,
          crimeInadmissivelLcManual: updatedProc.crimeInadmissivelLc
        });
        if (updatedProc.crimeInadmissivelLc || targetCrimeClass.inadmissibleArt63) {
          throw new StateMachineError(
            409,
            'LC_VEDADA_ART_63',
            targetCrimeClass.art63Basis ||
              'Bloqueio Art. 63.º CPA: Liberdade Condicional vedada para este crime.'
          );
        }
      }
      updatedProc.decisaoJudicialLc = {
        estado: lcEstado,
        tribunal: input.courtOrAuthority?.trim() || updatedProc.courtName,
        despachoRef: input.referenceDoc.trim(),
        dataDecisao: eventDate,
        observacoes: input.reason.trim()
      };
      updatedProc.estadoLc =
        lcEstado === 'CONCEDIDA'
          ? 'CONCEDIDA'
          : lcEstado === 'NEGADA'
          ? 'NEGADA'
          : lcEstado === 'REVOGADA'
          ? 'REVOGADA'
          : 'ENVIADO_TEP';
      updatedProc.liberdadeCondicional = {
        ...(updatedProc.liberdadeCondicional || { estadoInstrucao: updatedProc.estadoLc }),
        estadoInstrucao: updatedProc.estadoLc,
        decisaoJudicialEstado: lcEstado,
        decisaoJudicialRef: input.referenceDoc.trim()
      };
      message = `Decisão Judicial sobre LC averbada: ${lcEstado} (${input.referenceDoc.trim()}).`;
    } else if (input.decisionType === 'REVOGACAO_LC') {
      const pExit = normalizeIsoDateOnly(input.paroleExitDate || updatedProc.paroleDate || updatedProc.startDate);
      const pRev = normalizeIsoDateOnly(input.revokedAt || eventDate);
      const revCalc = computeRevokedParoleLiquidation(
        {
          processId: updatedProc.processId,
          processNumber: updatedProc.processNumber,
          startDate: updatedProc.startDate || inmate.admission.admissionDate,
          penaAnos: updatedProc.totalSentenceYears,
          penaMeses: updatedProc.totalSentenceMonths,
          penaDias: updatedProc.totalSentenceDays,
          diasDetracao: updatedProc.diasDetracao,
          detractionIntervals: updatedProc.detractionIntervals,
          diasFuga: updatedProc.diasFuga,
          diasPerdao: updatedProc.diasPerdao,
          crimeInadmissivelLc: updatedProc.crimeInadmissivelLc,
          crimeGraveTwoThirds: updatedProc.crimeGraveTwoThirds,
          jaBeneficiouLcAntes: true,
          reincidente: updatedProc.reincidente
        },
        pExit,
        pRev
      );
      updatedProc.isActive = true;
      updatedProc.suspendedForParole = false;
      updatedProc.legalStatus = updatedProc.transitDate ? 'TRANSITO_EM_JULGADO' : 'CONDENADO';
      updatedProc.situacaoJuridica = updatedProc.legalStatus;
      updatedProc.processPhaseStatus = 'CONDENADO_ATIVO';
      updatedProc.faseProcessual = 'CONDENADO_ATIVO';
      updatedProc.jaBeneficiouLcAntes = true;
      updatedProc.paroleDate = pExit;
      updatedProc.revokedAt = pRev;
      updatedProc.revocationOrderNumber = input.referenceDoc.trim();
      updatedProc.revokedParoleRemainingDays = revCalc.remainingDays;
      updatedProc.endOfSentenceDate = revCalc.newDataTermoPena;
      updatedProc.estadoLc = 'REVOGADA';
      updatedProc.decisaoJudicialLc = {
        estado: 'REVOGADA',
        tribunal: input.courtOrAuthority?.trim() || updatedProc.courtName,
        despachoRef: input.referenceDoc.trim(),
        dataDecisao: pRev,
        observacoes: input.reason.trim()
      };
      message = `LC Revogada (${input.referenceDoc.trim()}): ${revCalc.daysOutOnParoleNotCounted}d fora não descontados · Remanescente ${revCalc.remainingDays}d · Novo Termo ${revCalc.newDataTermoPena}.`;
    }

    // Recalcula datas de liquidação caso processo esteja condenado/trânsito
    if (
      (updatedProc.legalStatus === 'CONDENADO' || updatedProc.legalStatus === 'TRANSITO_EM_JULGADO') &&
      (updatedProc.totalSentenceYears > 0 || updatedProc.totalSentenceMonths > 0 || (updatedProc.totalSentenceDays || 0) > 0)
    ) {
      const liq = computeSentenceLiquidation({
        processId: updatedProc.processId,
        processNumber: updatedProc.processNumber,
        startDate: updatedProc.startDate || inmate.admission.admissionDate,
        penaAnos: updatedProc.totalSentenceYears,
        penaMeses: updatedProc.totalSentenceMonths,
        penaDias: updatedProc.totalSentenceDays,
        diasDetracao: updatedProc.diasDetracao,
        detractionIntervals: updatedProc.detractionIntervals,
        diasFuga: updatedProc.diasFuga,
        diasPerdao: updatedProc.diasPerdao,
        crimeInadmissivelLc: updatedProc.crimeInadmissivelLc,
        crimeGraveTwoThirds: updatedProc.crimeGraveTwoThirds,
        jaBeneficiouLcAntes: updatedProc.jaBeneficiouLcAntes,
        reincidente: updatedProc.reincidente,
        consentimentoReclusoLc: updatedProc.consentimentoReclusoLc,
        decisaoJudicialLcEstado: updatedProc.decisaoJudicialLc?.estado,
        paroleExitDate: updatedProc.paroleDate,
        paroleRevokedAt: updatedProc.revokedAt
      });
      updatedProc.quarterSentenceDate = liq.dataLicenca14 || undefined;
      updatedProc.eligibleParoleDate = liq.dataLc || '';
      updatedProc.twoThirdsDate = liq.twoThirdsDate;
      updatedProc.fiveSixthsDate = liq.dataLc56Individual || undefined;
      updatedProc.endOfSentenceDate = liq.dataTermoPena;
    }

    const histKind: JudicialDecisionHistoryEntry['kind'] =
      input.decisionType === 'LC_CONSENTIMENTO' || input.decisionType === 'LC_DECISAO'
        ? 'LC_DECISAO'
        : input.decisionType;
    const histEntry: JudicialDecisionHistoryEntry = {
      id: uniqueId('dec'),
      kind: histKind,
      referenceDoc: input.referenceDoc.trim(),
      courtOrAuthority: input.courtOrAuthority?.trim() || updatedProc.courtName,
      reason: input.reason.trim(),
      date: eventDate,
      recordedAt: nowIso,
      recordedByUid: actor.user.uid,
      recordedByName: actor.user.profile.fullName,
      previousState: prevState,
      newState: updatedProc.legalStatus
    };

    updatedProc.decisionsHistory = [histEntry, ...(targetProc.decisionsHistory || [])];
    updatedProc.version = (targetProc.version || 1) + 1;
    if (input.operationId) {
      updatedProc.lastOperationId = input.operationId;
      updatedProc.processedOperationIds = [
        ...(targetProc.processedOperationIds || []).slice(-19),
        input.operationId
      ];
    }
    updatedProc.updatedAt = nowIso;
    updatedProc.updatedBy = actor.user.profile.fullName;

    const nextProcs = existingProcs.map((p) => (p.processId === processId ? updatedProc : p));
    const syncedInmate = syncInmateWithPenalDeadlines(inmate, nextProcs);
    const nextVersion = currentVersion + 1;
    const updatedInmate: Inmate = {
      ...syncedInmate,
      version: nextVersion,
      updatedAt: nowIso,
      updatedBy: actor.user.profile.fullName
    };

    const indexRef = db.collection('pnap_national_inmate_index').doc(inmateId);
    const statsRef = db.collection('pnap_province_stats').doc(inmate.provinceId);
    const [indexSnap, statsSnap, pendingLcOpinion] = await Promise.all([
      tx.get(indexRef),
      tx.get(statsRef),
      prepareEligibleLcOpinionInTx(tx, db, actor, updatedInmate, nextProcs, nowIso, todayIso)
    ]);

    tx.set(procsRef.doc(processId), cleanUndefined(updatedProc));
    tx.set(inmateRef, cleanUndefined(updatedInmate));
    if (pendingLcOpinion) {
      tx.create(pendingLcOpinion.opRef, cleanUndefined(pendingLcOpinion.opinion));
      writeTxAuditLog(tx, db, pendingLcOpinion.auditEvent);
    }
    if (indexSnap.exists) {
      const idx = indexSnap.data() as NationalInmateIndexRecord;
      tx.set(
        indexRef,
        cleanUndefined(buildSyncedNationalIndexRecord(idx, updatedInmate, nowIso))
      );
    }
    if (
      statsSnap.exists &&
      ROSTER_EFFECTIVE_CUSTODY_STATES.includes(resolveEffectiveCustodyState(inmate))
    ) {
      const updatedStats = buildUpdatedProvinceStatsOnLegalChange(
        statsSnap.data() as ProvinceStatistics,
        resolveEffectiveLegalStatusForStats(inmate),
        resolveEffectiveLegalStatusForStats(updatedInmate)
      );
      if (updatedStats) {
        tx.set(statsRef, cleanUndefined(updatedStats));
      }
    }

    writeTxAuditLog(
      tx,
      db,
      buildAuditRecord(actor, {
        action: `JUDICIAL_DECISION_${input.decisionType}`,
        targetResource: `pnap/inmates/${inmateId}/judicial_processes/${processId}`,
        details: `Processo ${updatedProc.processNumber}: ${message}`,
        previousState: prevState,
        newState: updatedProc.legalStatus,
        expectedVersion: currentVersion,
        resultingVersion: nextVersion
      })
    );

    return { inmate: updatedInmate, process: updatedProc, message };
  });
}

/**
 * 4. SAÍDA DEFINITIVA RIGOROSA (Melhoria #3) & DESPACHO DE TRANSFERÊNCIA EM 2 ETAPAS (Melhoria #4)
 */
const DEFINITIVE_JUDICIAL_RELEASES: readonly ExitModality[] = [
  'CUMPRIMENTO_PENA',
  'LIBERDADE_CONDICIONAL',
  'LIBERDADE_PROVISORIA',
  'ABSOLVICAO',
  'INDULTO',
  'PAGAMENTO_MULTA',
  'EXPULSAO_JUDICIAL'
];

export async function registerExitTransactional(
  db: Firestore,
  actor: ActorContext,
  inmateId: string,
  input: {
    modality: ExitModality;
    documentNumber: string;
    authorityOrDetail: string;
    exitDate: string;
    destinationProvinceId?: ProvinceId;
    destinationEstablishmentId?: string;
    transferModality?: TransferModality;
    destinationAddress?: string;
    returnDueAt?: string;
    keepProcessActiveOnProvisional?: boolean;
    notes?: string;
    approvedByDirector?: string | boolean;
    extinguishProcessId?: string;
    chainNextProcess?: boolean;
    instructOnly?: boolean;
    workflowMode?: 'NEP_SPLIT' | 'DIRECT';
    exitChecklist?: ExitChecklistData;
    escapeData?: Partial<EscapeIncidentData>;
    deathData?: Partial<DeathRecordData>;
    licenseData?: ExitLicenseRequestData;
    expectedVersion?: number;
  }
): Promise<{
  record?: ReleaseRecord;
  transfer?: TransferRecord;
  movement?: MovementRecord;
  inmate: Inmate;
  pendingApproval?: boolean;
}> {
  if (input.modality === 'TRANSFERENCIA') {
    if (!isValidProvinceId(input.destinationProvinceId) || !input.destinationEstablishmentId?.trim()) {
      throw new StateMachineError(
        400,
        'MISSING_TRANSFER_DESTINATION',
        'Indique província e estabelecimento de destino válidos para transferência.'
      );
    }
    const dispatchResult = await dispatchTransferTransactional(db, actor, inmateId, {
      destinationProvinceId: input.destinationProvinceId,
      destinationEstablishmentId: input.destinationEstablishmentId.trim(),
      transferModality: input.transferModality,
      documentNumber: input.documentNumber,
      securityEscort: input.authorityOrDetail,
      justification: input.notes || `Guia ${input.documentNumber}`,
      exitDate: input.exitDate,
      expectedVersion: input.expectedVersion
    });
    return {
      record: dispatchResult.releaseRecord,
      transfer: dispatchResult.transfer,
      movement: dispatchResult.movement,
      inmate: dispatchResult.inmate
    };
  }

  return db.runTransaction(async (tx) => {
    const inmateRef = db.collection('pnap_inmates').doc(inmateId);
    const procsRef = inmateRef.collection('judicial_processes');
    const [inmateSnap, procsSnap] = await Promise.all([tx.get(inmateRef), tx.get(procsRef)]);

    if (!inmateSnap.exists) {
      throw new StateMachineError(404, 'INMATE_NOT_FOUND', 'Recluso não encontrado no Firestore.');
    }

    const inmate = inmateSnap.data() as Inmate;
    const currentVersion = assertExpectedVersion(inmate, input.expectedVersion, { required: true });
    const currentCustody = resolveEffectiveCustodyState(inmate);

    if (currentCustody === 'FALECIDO' || inmate.isTerminalClosure) {
      throw new StateMachineError(
        409,
        'INMATE_TERMINAL_DECEASED',
        `FUR ${inmate.profile.matricula} já possui encerramento terminal por ÓBITO confirmado.`
      );
    }

    if (input.modality === 'PASSE_EXTRAPENAL') {
      assertFurTransition(currentCustody, 'SAIR_LICENCA');
      if (!input.returnDueAt?.trim()) {
        throw new StateMachineError(
          400,
          'MISSING_PASS_RETURN_DUE_AT',
          'Indique a data/hora limite prevista de regresso do passe extrapenal.'
        );
      }
    } else if (input.modality === 'OBITO') {
      assertFurTransition(currentCustody, 'REGISTAR_OBITO');
    } else if (input.modality === 'EVASAO') {
      const canonical = toCanonicalFurStatus(currentCustody);
      const escapeEvent: FurEvent =
        canonical === 'EM_CONDUCAO_EXTERNA' || canonical === 'EM_TRANSITO_TRANSFERENCIA'
          ? 'EVADIR_PERCURSO'
          : canonical === 'EM_LICENCA_SAIDA' || canonical === 'ATRASO_LICENCA'
          ? 'CONVERTER_EVASAO'
          : 'REGISTAR_EVASAO';
      assertFurTransition(currentCustody, escapeEvent);
    } else {
      assertFurTransition(currentCustody, 'EXECUTAR_SOLTURA');
    }

    const isJudicialRelease = DEFINITIVE_JUDICIAL_RELEASES.includes(input.modality);
    const existingProcs = procsSnap.docs.map((d) => d.data() as JudicialProcess);
    const nowIso = new Date().toISOString();
    const directorRoles = ['CENTRAL_ADMIN', 'PROVINCIAL_COMMAND', 'ESTABLISHMENT_DIRECTOR'];
    const isDirectorOrCommand = directorRoles.includes(actor.user.assignments.role);

    if (input.modality === 'PASSE_EXTRAPENAL') {
      const reqPerm = canRequestExitLicense(actor.user, inmate.provinceId, inmate.establishmentId);
      if (!reqPerm.allowed) {
        throw new StateMachineError(403, 'FORBIDDEN_EXIT_LICENSE', reqPerm.reason);
      }
      if (inmate.pendingExitLicense) {
        throw new StateMachineError(
          409,
          'EXIT_LICENSE_ALREADY_PENDING',
          `Já existe um pedido de licença de saída pendente de despacho do Diretor (${inmate.pendingExitLicense.guideNumber || inmate.pendingExitLicense.documentNumber}).`
        );
      }
      if (!input.licenseData) {
        throw new StateMachineError(
          400,
          'MISSING_EXIT_LICENSE_DATA',
          'Os dados regulamentares da Licença de Saída (Lei n.º 8/08, Art. 72.º–76.º) são obrigatórios.'
        );
      }
    }

    if (isJudicialRelease) {
      const instructPerm = canInstructLegalRelease(
        actor.user,
        inmate.provinceId,
        inmate.establishmentId
      );
      if (!instructPerm.allowed) {
        throw new StateMachineError(403, 'FORBIDDEN_EXIT_INSTRUCTION', instructPerm.reason);
      }
      if (input.exitChecklist !== undefined || !input.instructOnly) {
        const lockValidation = validateChainReleaseLock(existingProcs, {
          modality: input.modality,
          inmateId,
          extinguishProcessId: input.extinguishProcessId,
          checklist: input.exitChecklist,
          warrantNumber: input.documentNumber,
          warrantIssuerAuthority: input.authorityOrDetail,
          warrantValidUntil: input.exitChecklist?.warrantValidUntil,
          warrantTargetProcessId: input.exitChecklist?.warrantTargetProcessId,
          warrantTargetInmateId: input.exitChecklist?.warrantTargetInmateId,
          warrantRevoked: input.exitChecklist?.warrantRevoked,
          warrantStatus: input.exitChecklist?.warrantStatus,
          referenceDateIso: input.exitDate
        });
        if (!lockValidation.allowedForProcessExtinction) {
          throw new StateMachineError(
            400,
            'CHAIN_RELEASE_LOCK_BLOCKED',
            lockValidation.blockingReason || 'Mandado de soltura ou vínculo processual inválido.'
          );
        }
      }
      if (input.modality === 'LIBERDADE_CONDICIONAL') {
        const lcCheck = validateConditionalParoleEligibilityForExit(
          inmate,
          existingProcs,
          input.exitDate,
          input.extinguishProcessId
        );
        if (!lcCheck.valid) {
          throw new StateMachineError(
            409,
            'LC_ELIGIBILITY_BLOCKED',
            lcCheck.reason || 'Liberdade Condicional bloqueada por requisitos legais.'
          );
        }
      }
    } else if (input.modality === 'EVASAO') {
      const escPerm = canRegisterEscapeAndAlert(
        actor.user,
        inmate.provinceId,
        inmate.establishmentId
      );
      if (!escPerm.allowed) {
        throw new StateMachineError(403, 'FORBIDDEN_ESCAPE_REGISTRATION', escPerm.reason);
      }
    }

    // Melhoria 3 & Trava 1 ("Cadeia a Cadeia") + Fluxo 2 Etapas (Instrução vs Assinatura Diretor)
    let procsAfterExit = existingProcs;
    let chainedRemainingCount = 0;
    let extinguishedProcessNumber: string | undefined;
    let nextActiveProcessNumber: string | undefined;

    if (isJudicialRelease && input.instructOnly) {
      // Instrução por Controlo Penal / Secretaria: cria ReleaseRecord em SOLTURA_INSTRUIDA_AGUARDA_ASSINATURA sem dar baixa física ainda
      const { targetProcess, remainingActive } = detectOtherActiveProcesses(
        existingProcs,
        input.extinguishProcessId
      );
      const releaseRecord: ReleaseRecord = {
        releaseId: uniqueId('rel'),
        inmateId,
        fullName: inmate.profile.fullName,
        matricula: inmate.profile.matricula,
        provinceId: inmate.provinceId,
        establishmentId: inmate.establishmentId,
        alvaraNumber: String(input.documentNumber).trim(),
        judgeName: String(input.authorityOrDetail).trim(),
        releaseDate: String(input.exitDate).trim(),
        reason: input.modality,
        resultingStatus: 'PENDENTE_ASSINATURA',
        workflowStage: 'SOLTURA_INSTRUIDA_AGUARDA_ASSINATURA',
        ...(targetProcess ? { extinguishProcessId: targetProcess.processId, extinguishedProcessNumber: targetProcess.processNumber } : {}),
        ...(remainingActive.length > 0 ? { nextActiveProcessNumber: remainingActive[0].processNumber } : {}),
        ...(input.notes ? { notes: String(input.notes).trim() } : {}),
        ...(input.exitChecklist ? { exitChecklist: input.exitChecklist } : {}),
        registeredBy: actor.user.profile.fullName,
        registeredAt: nowIso,
        instructedByUid: actor.user.uid,
        instructedByName: actor.user.profile.fullName,
        instructedAt: nowIso,
        stageHistory: [
          {
            stage: 'SOLTURA_INSTRUIDA_AGUARDA_ASSINATURA',
            timestamp: nowIso,
            actorUid: actor.user.uid,
            actorName: actor.user.profile.fullName,
            actorRole: actor.user.assignments.role,
            detail: `Instrução preparada (${input.modality}) · Doc ${String(input.documentNumber).trim()}${remainingActive.length > 0 ? ` · Cadeia a Cadeia: outro processo ativo (${remainingActive[0].processNumber})` : ''}`
          }
        ]
      };
      tx.set(db.collection('pnap_releases').doc(releaseRecord.releaseId), cleanUndefined(releaseRecord));
      writeTxAuditLog(
        tx,
        db,
        buildAuditRecord(actor, {
          action: 'INMATE_RELEASE_INSTRUCTED',
          targetResource: `pnap/releases/${releaseRecord.releaseId}`,
          details: `Soltura instruída [${input.modality}] para ${inmate.profile.fullName} (aguarda validação/assinatura do Diretor).`,
          expectedVersion: currentVersion,
          resultingVersion: currentVersion
        })
      );
      return { record: releaseRecord, inmate };
    }

    if (isJudicialRelease) {
      const rawApprover = input.approvedByDirector;
      const approverName =
        typeof rawApprover === 'string'
          ? rawApprover.trim()
          : rawApprover === true
          ? 'Aprovação Nominal da Direção'
          : '';

      if (!isDirectorOrCommand && (!approverName || approverName === actor.user.profile.fullName)) {
        throw new StateMachineError(
          403,
          'DUAL_APPROVAL_REQUIRED',
          'Dupla validação (4-olhos) obrigatória: soltura definitiva por oficial operacional requer aprovação nominal da Direção/Comando.'
        );
      }

      const isProvisionalKeepActive =
        input.modality === 'LIBERDADE_PROVISORIA' && input.keepProcessActiveOnProvisional === true;
      const isConditionalParole = input.modality === 'LIBERDADE_CONDICIONAL';

      const applyReleaseToProc = (p: JudicialProcess): JudicialProcess => {
        if (isProvisionalKeepActive) {
          return {
            ...p,
            isActive: true,
            extintionReason: `LIBERDADE_PROVISORIA_EM_CURSO (${input.documentNumber.trim()})`,
            updatedAt: nowIso,
            updatedBy: actor.user.profile.fullName
          };
        }
        if (isConditionalParole) {
          return {
            ...p,
            isActive: false,
            suspendedForParole: true,
            paroleAlvaraNumber: input.documentNumber.trim(),
            paroleDate: input.exitDate.trim(),
            extintionReason: `LIBERDADE_CONDICIONAL (${input.documentNumber.trim()})`,
            updatedAt: nowIso,
            updatedBy: actor.user.profile.fullName
          };
        }
        return {
          ...p,
          legalStatus: 'EXTINTO',
          isActive: false,
          extintionReason: `${input.modality} (${input.documentNumber.trim()})`,
          extintionDate: input.exitDate.trim(),
          updatedAt: nowIso,
          updatedBy: actor.user.profile.fullName
        };
      };

      const { targetProcess } = detectOtherActiveProcesses(existingProcs, input.extinguishProcessId);
      if (targetProcess) {
        extinguishedProcessNumber = targetProcess.processNumber;
        procsAfterExit = existingProcs.map((p) =>
          p.processId === targetProcess.processId ? applyReleaseToProc(p) : p
        );
      }

      if (!isProvisionalKeepActive) {
        const remainingActive = procsAfterExit.filter(
          (p) => p.isActive && p.legalStatus !== 'EXTINTO' && hasValidDetentionTitle(p).valid
        );
        if (remainingActive.length > 0 && !input.chainNextProcess) {
          throw new StateMachineError(
            409,
            'ACTIVE_PROCESSES_BLOCK_RELEASE',
            `Soltura bloqueada: recluso possui ${remainingActive.length} processo(s) judicial(is) ainda ativo(s) (${remainingActive
              .map((p) => p.processNumber)
              .join(', ')}). Active "Cadeia a Cadeia" para manter à ordem do processo seguinte.`,
            {
              remainingProcesses: remainingActive.map((p) => ({
                processId: p.processId,
                processNumber: p.processNumber,
                legalStatus: p.legalStatus
              }))
            }
          );
        }
        chainedRemainingCount = remainingActive.length;
        if (remainingActive.length > 0) {
          nextActiveProcessNumber = remainingActive[0].processNumber;
        }
      }
    } else if (input.modality === 'EVASAO') {
      const pauseDate = normalizeIsoDateOnly(input.exitDate || nowIso);
      procsAfterExit = existingProcs.map((p) =>
        p.isActive
          ? {
              ...p,
              processPhaseStatus: 'SUSPENSO_EVASAO' as const,
              escapePausedAt: pauseDate,
              updatedAt: nowIso,
              updatedBy: actor.user.profile.fullName
            }
          : p
      );
    } else if (input.modality === 'OBITO' && input.workflowMode !== 'NEP_SPLIT') {
      procsAfterExit = existingProcs.map((p) =>
        p.isActive
          ? {
              ...p,
              legalStatus: 'EXTINTO' as const,
              isActive: false,
              extintionReason: `OBITO (${input.documentNumber.trim()})`,
              extintionDate: input.exitDate.trim(),
              updatedAt: nowIso,
              updatedBy: actor.user.profile.fullName
            }
          : p
      );
    }

    if (input.modality === 'OBITO' && input.workflowMode === 'NEP_SPLIT') {
      // Fluxo Óbito em 2 fases conforme Matriz de Permissões:
      // Saúde/Médico atesta óbito (ou Controlo Penal abre registo pendente de atestado médico) antes de fechar Tribunal/Registo Civil/Família
      const isHealth = actor.user.assignments.role === 'HEALTH_SPECIALIST';
      if (isHealth) {
        const medPerm = canAttestDeathMedical(actor.user, inmate.provinceId, inmate.establishmentId);
        if (!medPerm.allowed) {
          throw new StateMachineError(403, 'FORBIDDEN_DEATH_ATTESTATION', medPerm.reason);
        }
      } else {
        const finPerm = canFinalizeDeathCommunications(
          actor.user,
          inmate.provinceId,
          inmate.establishmentId
        );
        if (!finPerm.allowed) {
          throw new StateMachineError(403, 'FORBIDDEN_DEATH_INIT', finPerm.reason);
        }
      }

      const apparentCause: DeathApparentCause = input.deathData?.apparentCause || 'MORTE_NATURAL';
      const deathLocationType = input.deathData?.deathLocationType || 'ESTABELECIMENTO_PRISIONAL';
      const autopsyMandatoryRequired = isAutopsyMandatoryForDeath({
        apparentCause,
        deathLocationType,
        prolongedHospitalNaturalDeathConfirmed:
          input.deathData?.prolongedHospitalNaturalDeathConfirmed
      });
      if (isHealth && autopsyMandatoryRequired && !input.deathData?.autopsyDispatchedRef?.trim()) {
        throw new StateMachineError(
          400,
          'AUTOPSY_DISPATCH_REQUIRED',
          'Autópsia médico-legal obrigatória para esta causa/local de óbito: informe a referência de envio para autópsia.'
        );
      }

      const stage: ReleaseWorkflowStage = isHealth
        ? 'OBITO_ATESTADO_AGUARDA_OFICIOS'
        : 'OBITO_ATESTADO_SAUDE_PENDENTE';

      const builtDeathData: DeathRecordData = {
        apparentCause,
        deathDateTime: input.deathData?.deathDateTime || `${input.exitDate.trim()}T12:00`,
        deathLocationType,
        deathLocationDetail:
          input.deathData?.deathLocationDetail?.trim() || inmate.establishmentId,
        autopsyMandatoryRequired,
        ...(isHealth
          ? {
              attestingDoctorName:
                input.deathData?.attestingDoctorName?.trim() || actor.user.profile.fullName,
              attestingDoctorOrderNumber:
                input.deathData?.attestingDoctorOrderNumber?.trim() || 'OM-AO',
              healthUnitName: input.deathData?.healthUnitName?.trim() || 'Posto Médico do EP',
              deathCertificateNumber:
                input.deathData?.deathCertificateNumber?.trim() || input.documentNumber.trim(),
              deathCertificateAttached: true,
              prolongedHospitalNaturalDeathConfirmed: Boolean(
                input.deathData?.prolongedHospitalNaturalDeathConfirmed
              ),
              ...(input.deathData?.autopsyDispatchedRef?.trim()
                ? { autopsyDispatchedRef: input.deathData.autopsyDispatchedRef.trim() }
                : {}),
              medicalAttestedAt: nowIso,
              medicalAttestedByUid: actor.user.uid,
              medicalAttestedByName: actor.user.profile.fullName
            }
          : {})
      };

      const splitDeathRecord: ReleaseRecord = {
        releaseId: uniqueId('rel'),
        inmateId,
        fullName: inmate.profile.fullName,
        matricula: inmate.profile.matricula,
        provinceId: inmate.provinceId,
        establishmentId: inmate.establishmentId,
        alvaraNumber: String(input.documentNumber).trim(),
        judgeName: String(input.authorityOrDetail).trim(),
        releaseDate: String(input.exitDate).trim(),
        reason: 'OBITO',
        resultingStatus: 'PENDENTE_ASSINATURA',
        workflowStage: stage,
        ...(input.notes ? { notes: String(input.notes).trim() } : {}),
        registeredBy: actor.user.profile.fullName,
        registeredAt: nowIso,
        deathData: builtDeathData,
        stageHistory: [
          {
            stage,
            timestamp: nowIso,
            actorUid: actor.user.uid,
            actorName: actor.user.profile.fullName,
            actorRole: actor.user.assignments.role,
            detail: isHealth
              ? `Óbito atestado por Saúde (${builtDeathData.deathCertificateNumber})`
              : 'Registo de óbito aberto · Aguarda atestado médico por Saúde/Médico'
          }
        ]
      };

      tx.set(db.collection('pnap_releases').doc(splitDeathRecord.releaseId), cleanUndefined(splitDeathRecord));
      writeTxAuditLog(
        tx,
        db,
        buildAuditRecord(actor, {
          action: isHealth ? 'DEATH_MEDICALLY_ATTESTED' : 'DEATH_RECORD_INITIATED',
          targetResource: `pnap/releases/${splitDeathRecord.releaseId}`,
          details: `${stage}: ${inmate.profile.fullName} (${inmate.profile.matricula}).`,
          previousState: currentCustody,
          newState: currentCustody,
          expectedVersion: currentVersion,
          resultingVersion: currentVersion,
          furId: inmateId,
          epId: inmate.establishmentId,
          event: 'REGISTAR_OBITO',
          docRef: splitDeathRecord.alvaraNumber
        })
      );
      return { record: splitDeathRecord, inmate };
    }

    const estRef = db.collection('pnap_establishments').doc(inmate.establishmentId);
    const statsRef = db.collection('pnap_province_stats').doc(inmate.provinceId);
    const indexRef = db.collection('pnap_national_inmate_index').doc(inmateId);
    const lockRef = inmate.identityLockKey
      ? db.collection('pnap_identity_locks').doc(inmate.identityLockKey)
      : null;
    const pendingTrfRef = inmate.pendingTransferId
      ? db.collection('pnap_transfers').doc(inmate.pendingTransferId)
      : null;

    const [estSnap, statsSnap, indexSnap, lockSnap, pendingTrfSnap] = await Promise.all([
      tx.get(estRef),
      tx.get(statsRef),
      tx.get(indexRef),
      lockRef ? tx.get(lockRef) : Promise.resolve(null),
      pendingTrfRef ? tx.get(pendingTrfRef) : Promise.resolve(null)
    ]);

    let licenseValidation: ReturnType<typeof validateExitLicenseRequest> | null = null;
    if (input.modality === 'PASSE_EXTRAPENAL' && input.licenseData) {
      const estProfile = estSnap.exists ? (estSnap.data() as EstablishmentProfile) : null;
      licenseValidation = validateExitLicenseRequest(
        inmate,
        estProfile,
        existingProcs,
        input.licenseData
      );
      if (!licenseValidation.valid) {
        throw new StateMachineError(
          400,
          'EXIT_LICENSE_BLOCKED',
          licenseValidation.errors.join(' ')
        );
      }

      if (licenseValidation.requiresDirectorApproval && !isDirectorOrCommand) {
        const nextPendingVersion = currentVersion + 1;
        const guideNumber = generateExitLicenseGuideNumber(inmate.provinceId);
        const destSummary = `${input.licenseData.destStreet}, ${input.licenseData.destNeighborhood}, ${input.licenseData.destMunicipality} (${input.licenseData.destProvinceId.toUpperCase()}) · Tel: ${input.licenseData.destPhone}`;
        const pendingPass: ExtrapenalPassInfo = {
          passId: uniqueId('pass'),
          guideNumber,
          licenseType: input.licenseData.licenseType,
          workflowStatus: 'AGUARDA_DESPACHO_DIRETOR',
          documentNumber: input.documentNumber.trim() || guideNumber,
          authorizedBy: 'Aguarda Despacho do Diretor do EP',
          issuedAt: input.licenseData.exitDateTime,
          returnDueAt: input.licenseData.returnDueAt,
          destinationAddress: destSummary,
          reason: input.licenseData.detailedReason.trim(),
          originProvinceId: inmate.provinceId,
          originEstablishmentId: inmate.establishmentId,
          reservedCellId: inmate.cellId,
          status: 'ATIVO',
          licenseData: {
            ...input.licenseData,
            durationHours: licenseValidation.computedHours,
            durationDays: licenseValidation.computedDays
          },
          eligibilitySnapshot: {
            percentServed: licenseValidation.eligibility.percentServed,
            eligibilityDate: licenseValidation.eligibility.eligibilityDate,
            usedOrdinaryCount: licenseValidation.eligibility.usedOrdinaryCount,
            usedProlongedDays: licenseValidation.eligibility.usedProlongedDays,
            preventiveCreditDays: licenseValidation.eligibility.preventiveCreditDays
          },
          requestedByUid: actor.user.uid,
          requestedByName: actor.user.profile.fullName,
          requestedAt: nowIso
        };

        const pendingInmate: Inmate = {
          ...inmate,
          pendingExitLicense: pendingPass,
          version: nextPendingVersion,
          updatedAt: nowIso,
          updatedBy: actor.user.profile.fullName
        };

        tx.set(inmateRef, cleanUndefined(pendingInmate));
        writeTxAuditLog(
          tx,
          db,
          buildAuditRecord(actor, {
            action: 'EXIT_LICENSE_REQUESTED',
            targetResource: `pnap/provinces/${inmate.provinceId}/establishments/${inmate.establishmentId}/inmates/${inmateId}`,
            details: `Pedido de Licença [${input.licenseData.licenseType}] instruído com pareceres técnicos para ${inmate.profile.fullName} (${guideNumber}) · Aguarda despacho do Diretor do EP.`,
            previousState: currentCustody,
            newState: currentCustody,
            expectedVersion: currentVersion,
            resultingVersion: nextPendingVersion
          })
        );

        return { inmate: pendingInmate, pendingApproval: true };
      }
    }

    const isChainedStay = isJudicialRelease && chainedRemainingCount > 0;

    const resultingCustody: CustodyState =
      input.modality === 'OBITO'
        ? 'FALECIDO'
        : input.modality === 'EVASAO'
        ? 'EVADIDO'
        : input.modality === 'PASSE_EXTRAPENAL'
        ? 'EM_PASSE_EXTRAPENAL'
        : isChainedStay
        ? currentCustody
        : 'LIBERTADO';
    const resultingStatus = mapCustodyStateToLegacyStatus(resultingCustody);

    const shouldVacateCell =
      !isChainedStay &&
      input.modality !== 'PASSE_EXTRAPENAL' &&
      PHYSICAL_CELL_HOLDING_STATES.includes(currentCustody);
    const shouldDecrementRoster =
      !isChainedStay &&
      input.modality !== 'PASSE_EXTRAPENAL' &&
      ROSTER_EFFECTIVE_CUSTODY_STATES.includes(currentCustody);

    const nextVersion = currentVersion + 1;
    const legalConsolidation =
      isJudicialRelease || input.modality === 'OBITO'
        ? consolidateLegalStatus(procsAfterExit, inmate.legal.legalStatus)
        : {
            consolidatedLegalStatus: inmate.consolidatedLegalStatus || inmate.legal.legalStatus,
            activeProcessesCount:
              inmate.activeProcessesCount ?? existingProcs.filter((p) => p.isActive).length
          };

    const existingCycles = ensureLegacyCyclesSeeded(inmate);
    const updatedCycles: AdmissionCycle[] =
      input.modality === 'PASSE_EXTRAPENAL'
        ? existingCycles.map((c) =>
            c.status === 'ATIVO'
              ? {
                  ...c,
                  status: 'SUSPENSO_PASSE' as const,
                  notes: [c.notes, `Licença de saída emitida (${input.documentNumber.trim()})`]
                    .filter(Boolean)
                    .join(' · ')
                }
              : c
          )
        : isChainedStay
        ? existingCycles.map((c) =>
            c.status === 'ATIVO'
              ? {
                  ...c,
                  notes: [
                    c.notes,
                    `Cadeia a Cadeia: libertado em ${extinguishedProcessNumber || 'processo'}, mantido à ordem de ${nextActiveProcessNumber}`
                  ]
                    .filter(Boolean)
                    .join(' · ')
                }
              : c
          )
        : input.modality === 'EVASAO'
        ? closeOpenAdmissionCycles(
            existingCycles,
            'EVASAO',
            input.exitDate.trim(),
            input.documentNumber.trim(),
            'INTERROMPIDO_EVASAO'
          )
        : closeOpenAdmissionCycles(
            existingCycles,
            input.modality,
            input.exitDate.trim(),
            input.documentNumber.trim(),
            'ENCERRADO'
          );

    const generatedGuideNumber =
      input.modality === 'PASSE_EXTRAPENAL'
        ? generateExitLicenseGuideNumber(inmate.provinceId)
        : undefined;
    const licenseDestSummary =
      input.modality === 'PASSE_EXTRAPENAL' && input.licenseData
        ? `${input.licenseData.destStreet}, ${input.licenseData.destNeighborhood}, ${input.licenseData.destMunicipality} (${input.licenseData.destProvinceId.toUpperCase()}) · Tel: ${input.licenseData.destPhone}`
        : input.destinationAddress?.trim();

    const activePassPayload: ExtrapenalPassInfo | undefined =
      input.modality === 'PASSE_EXTRAPENAL' && input.licenseData && licenseValidation
        ? {
            passId: uniqueId('pass'),
            guideNumber: generatedGuideNumber,
            licenseType: input.licenseData.licenseType,
            workflowStatus: 'ATIVA',
            documentNumber: input.documentNumber.trim() || generatedGuideNumber!,
            authorizedBy: input.authorityOrDetail.trim(),
            issuedAt: input.licenseData.exitDateTime || exitDateSafe(input.exitDate, nowIso),
            returnDueAt: input.licenseData.returnDueAt || input.returnDueAt!.trim(),
            ...(licenseDestSummary ? { destinationAddress: licenseDestSummary } : {}),
            reason: input.licenseData.detailedReason.trim() || input.notes?.trim(),
            originProvinceId: inmate.provinceId,
            originEstablishmentId: inmate.establishmentId,
            reservedCellId: inmate.cellId,
            status: 'ATIVO',
            licenseData: {
              ...input.licenseData,
              durationHours: licenseValidation.computedHours,
              durationDays: licenseValidation.computedDays
            },
            eligibilitySnapshot: {
              percentServed: licenseValidation.eligibility.percentServed,
              eligibilityDate: licenseValidation.eligibility.eligibilityDate,
              usedOrdinaryCount: licenseValidation.eligibility.usedOrdinaryCount,
              usedProlongedDays: licenseValidation.eligibility.usedProlongedDays,
              preventiveCreditDays: licenseValidation.eligibility.preventiveCreditDays
            },
            requestedByUid: actor.user.uid,
            requestedByName: actor.user.profile.fullName,
            requestedAt: nowIso,
            ...(isDirectorOrCommand
              ? {
                  directorApprovedAt: nowIso,
                  directorApprovedBy: actor.user.profile.fullName
                }
              : {})
          }
        : input.modality === 'OBITO' && inmate.activePass
        ? {
            ...inmate.activePass,
            closedAt: nowIso
          }
        : inmate.activePass;

    const newLicenseHistoryEntry: ExitLicenseUsageRecord | undefined =
      input.modality === 'PASSE_EXTRAPENAL' &&
      activePassPayload &&
      input.licenseData &&
      licenseValidation
        ? {
            passId: activePassPayload.passId,
            guideNumber: activePassPayload.guideNumber || activePassPayload.documentNumber,
            licenseType: input.licenseData.licenseType,
            year: licenseValidation.eligibility.currentYear,
            exitDateTime: activePassPayload.issuedAt,
            returnDueAt: activePassPayload.returnDueAt,
            durationHours: licenseValidation.computedHours,
            durationDays: licenseValidation.computedDays,
            status: 'ATIVA',
            authorizedBy: activePassPayload.authorizedBy,
            destinationSummary: licenseDestSummary || '',
            hostFamilyName: input.licenseData.hostFamilyName
          }
        : undefined;

    const updatedInmate: Inmate = {
      ...inmate,
      currentStatus: resultingStatus,
      custodyState: resultingCustody,
      consolidatedLegalStatus: legalConsolidation.consolidatedLegalStatus,
      activeProcessesCount: legalConsolidation.activeProcessesCount,
      ...(legalConsolidation.consolidatedLegalStatus !== 'EXTINTO'
        ? {
            legal: {
              ...inmate.legal,
              legalStatus: legalConsolidation.consolidatedLegalStatus
            }
          }
        : {}),
      admissionCycles: updatedCycles,
      lastExitModality: isChainedStay ? inmate.lastExitModality : input.modality,
      lastExitDate: isChainedStay ? inmate.lastExitDate : input.exitDate.trim(),
      lastExitDocumentNumber: isChainedStay
        ? inmate.lastExitDocumentNumber
        : input.documentNumber.trim(),
      ...(activePassPayload ? { activePass: activePassPayload } : {}),
      ...(newLicenseHistoryEntry
        ? {
            exitLicenseHistory: [newLicenseHistoryEntry, ...(inmate.exitLicenseHistory || [])]
          }
        : {}),
      ...(input.modality === 'OBITO'
        ? {
            isTerminalClosure: true,
            deceasedConfirmedAt: input.exitDate.trim() || nowIso,
            deceasedCertificateNumber: input.documentNumber.trim()
          }
        : {}),
      version: nextVersion,
      lastMovementAt: nowIso,
      updatedAt: nowIso,
      updatedBy: actor.user.profile.fullName
    };

    if (input.modality === 'OBITO') {
      delete updatedInmate.pendingTransferId;
    }

    const builtEscapeData: EscapeIncidentData | undefined =
      input.modality === 'EVASAO'
        ? {
            escapeMode: input.escapeData?.escapeMode || 'INTERIOR_ESTABELECIMENTO',
            occurredAt: input.escapeData?.occurredAt || `${input.exitDate.trim()}T12:00`,
            exactLocation:
              input.escapeData?.exactLocation?.trim() || inmate.establishmentId,
            circumstancesAndMeans:
              input.escapeData?.circumstancesAndMeans?.trim() ||
              input.notes?.trim() ||
              'Evasão registada no livro de ocorrências.',
            dutyOfficersOrEscort:
              input.escapeData?.dutyOfficersOrEscort?.trim() || input.authorityOrDetail.trim(),
            licenseToleranceExpiredConfirmed: Boolean(
              input.escapeData?.licenseToleranceExpiredConfirmed
            ),
            sentenceCountSuspendedAt: input.exitDate.trim() || nowIso.split('T')[0],
            alertsDispatchedTo: [
              'Direção Provincial',
              'Direção-Geral',
              'PGR',
              'Polícia Nacional / SIC'
            ],
            captureWarrantBulletinNumber:
              input.escapeData?.captureWarrantBulletinNumber ||
              generateCaptureBulletinNumber(inmate.provinceId),
            internalInquiryNumber:
              input.escapeData?.internalInquiryNumber ||
              generateInternalInquiryNumber(inmate.provinceId),
            ...(isDirectorOrCommand
              ? {
                  homologatedByDirectorName: actor.user.profile.fullName,
                  homologatedAt: nowIso,
                  pgrPnNoticeRef:
                    input.escapeData?.pgrPnNoticeRef ||
                    generateDeathNoticeNumber('OFC-OB', inmate.provinceId).replace(
                      'OFC-OB',
                      'OFC-EV'
                    )
                }
              : {})
          }
        : undefined;

    const releaseStage: ReleaseWorkflowStage | undefined =
      input.modality === 'EVASAO'
        ? isDirectorOrCommand
          ? 'EVASAO_HOMOLOGADA'
          : 'EVASAO_REGISTADA_AGUARDA_HOMOLOGACAO'
        : isChainedStay
        ? 'LIBERTADO_MANTIDO_OUTRO_PROCESSO'
        : isJudicialRelease
        ? 'SOLTURA_HOMOLOGADA_CONCLUIDA'
        : input.modality === 'OBITO'
        ? 'OBITO_CONCLUIDO'
        : undefined;

    const releaseGuideNumber =
      isJudicialRelease && !isChainedStay
        ? generateReleaseGuideNumber(inmate.provinceId)
        : undefined;

    const finalChecklist: ExitChecklistData | undefined =
      isJudicialRelease && input.exitChecklist
        ? {
            ...input.exitChecklist,
            effectiveExitDateTime: input.exitChecklist.effectiveExitDateTime || nowIso,
            freedomCertificateNumber:
              input.exitChecklist.freedomCertificateNumber ||
              (isChainedStay ? undefined : generateFreedomCertNumber(inmate.provinceId)),
            courtExecutionNoticeNumber:
              input.exitChecklist.courtExecutionNoticeNumber ||
              `OFC-EX-${inmate.provinceId.slice(0, 3).toUpperCase()}-${Date.now().toString().slice(-4)}`
          }
        : undefined;

    const releaseRecord: ReleaseRecord = {
      releaseId: uniqueId('rel'),
      inmateId,
      fullName: inmate.profile.fullName,
      matricula: inmate.profile.matricula,
      provinceId: inmate.provinceId,
      establishmentId: inmate.establishmentId,
      alvaraNumber: String(input.documentNumber).trim(),
      judgeName: String(input.authorityOrDetail).trim(),
      releaseDate: String(input.exitDate).trim(),
      reason: input.modality,
      resultingStatus:
        input.modality === 'PASSE_EXTRAPENAL'
          ? 'EM_PASSE_EXTRAPENAL'
          : isChainedStay
          ? 'MANTIDO_OUTRO_PROCESSO'
          : (resultingStatus as 'LIBERTADO' | 'FALECIDO' | 'EVADIDO'),
      ...(releaseStage ? { workflowStage: releaseStage } : {}),
      ...(input.returnDueAt?.trim() ? { returnDueAt: input.returnDueAt.trim() } : {}),
      ...(input.extinguishProcessId ? { extinguishProcessId: input.extinguishProcessId } : {}),
      ...(extinguishedProcessNumber ? { extinguishedProcessNumber } : {}),
      ...(nextActiveProcessNumber ? { nextActiveProcessNumber } : {}),
      ...(input.notes ? { notes: String(input.notes).trim() } : {}),
      registeredBy: actor.user.profile.fullName,
      registeredAt: nowIso,
      approvedByDirector:
        typeof input.approvedByDirector === 'string' && input.approvedByDirector.trim()
          ? input.approvedByDirector.trim()
          : actor.user.profile.fullName,
      ...(isJudicialRelease ? { validatedDirectorAt: nowIso } : {}),
      ...(releaseGuideNumber || generatedGuideNumber
        ? { releaseGuideNumber: releaseGuideNumber || generatedGuideNumber }
        : {}),
      ...(finalChecklist ? { exitChecklist: finalChecklist } : {}),
      ...(builtEscapeData ? { escapeData: builtEscapeData } : {}),
      ...(activePassPayload?.licenseData ? { licenseData: activePassPayload.licenseData } : {}),
      ...(releaseStage
        ? {
            stageHistory: [
              {
                stage: releaseStage,
                timestamp: nowIso,
                actorUid: actor.user.uid,
                actorName: actor.user.profile.fullName,
                actorRole: actor.user.assignments.role,
                detail: isChainedStay
                  ? `Cadeia a Cadeia: extinto ${extinguishedProcessNumber} · mantido em ${nextActiveProcessNumber}`
                  : releaseGuideNumber
                  ? `Guia ${releaseGuideNumber} validada`
                  : builtEscapeData
                  ? `Mandado Captura ${builtEscapeData.captureWarrantBulletinNumber} · Inquérito ${builtEscapeData.internalInquiryNumber}`
                  : input.modality
              }
            ]
          }
        : {})
    };

    const movementType: MovementType =
      input.modality === 'OBITO'
        ? 'OBITO'
        : input.modality === 'EVASAO'
        ? 'EVASAO'
        : input.modality === 'PASSE_EXTRAPENAL'
        ? 'SAIDA_PASSE_EXTRAPENAL'
        : isChainedStay
        ? 'LIBERTACAO_MANTIDO_OUTRO_PROCESSO'
        : 'SOLTURA_DEFINITIVA';

    let unitLabel = inmate.establishmentId;
    if (estSnap.exists) {
      const est = estSnap.data() as EstablishmentProfile;
      unitLabel = `${est.name} (${est.establishmentId})`;
      if (shouldVacateCell || shouldDecrementRoster) {
        let nextEst = vacateCellOnlyInEstablishment(
          est,
          inmateId,
          shouldVacateCell ? inmate.cellId : undefined
        );
        if (shouldDecrementRoster) {
          nextEst = decrementEstablishmentActiveCountOnly(nextEst);
        }
        tx.set(estRef, cleanUndefined(nextEst));
      }
    }

    const exitFurEvent: FurEvent =
      input.modality === 'OBITO'
        ? 'REGISTAR_OBITO'
        : input.modality === 'PASSE_EXTRAPENAL'
        ? 'SAIR_LICENCA'
        : input.modality === 'EVASAO'
        ? toCanonicalFurStatus(currentCustody) === 'EM_CONDUCAO_EXTERNA' ||
          toCanonicalFurStatus(currentCustody) === 'EM_TRANSITO_TRANSFERENCIA'
          ? 'EVADIR_PERCURSO'
          : toCanonicalFurStatus(currentCustody) === 'EM_LICENCA_SAIDA' ||
            toCanonicalFurStatus(currentCustody) === 'ATRASO_LICENCA'
          ? 'CONVERTER_EVASAO'
          : 'REGISTAR_EVASAO'
        : 'EXECUTAR_SOLTURA';

    const exitAuditEvt = buildAuditRecord(actor, {
      action:
        input.modality === 'OBITO'
          ? 'INMATE_TERMINAL_DECEASED_REGISTERED'
          : input.modality === 'PASSE_EXTRAPENAL'
          ? 'EXTRAPENAL_PASS_ISSUED'
          : 'INMATE_EXIT_REGISTERED',
      targetResource: `pnap/provinces/${inmate.provinceId}/establishments/${inmate.establishmentId}/inmates/${inmateId}`,
      details: `Saída registada [${input.modality} ➔ ${resultingCustody}]: ${inmate.profile.fullName} (${inmate.profile.matricula}) | Doc: ${releaseRecord.alvaraNumber} | Unidade: ${unitLabel}${shouldVacateCell ? ' | Cela libertada' : ' | Cela mantida/inalterada'}${shouldDecrementRoster ? ' | Efetivo -1' : ''}.`,
      previousState: currentCustody,
      newState: resultingCustody,
      expectedVersion: currentVersion,
      resultingVersion: nextVersion,
      furId: inmateId,
      internamentoId: existingCycles[existingCycles.length - 1]?.cycleId,
      epId: inmate.establishmentId,
      event: exitFurEvent,
      docRef: releaseRecord.alvaraNumber
    });

    const movement = buildUnifiedMovementRecord({
      movementId: uniqueId('mov'),
      inmateId,
      inmateName: inmate.profile.fullName,
      matricula: inmate.profile.matricula,
      provinceId: inmate.provinceId,
      establishmentId: inmate.establishmentId,
      type: movementType,
      operationCategory: input.modality === 'PASSE_EXTRAPENAL' ? 'SAIDA_TEMPORARIA' : 'ENTRADA_SAIDA',
      legalBasis: input.modality,
      originProvinceId: inmate.provinceId,
      originEstablishmentId: inmate.establishmentId,
      originPavilionId: inmate.pavilionId,
      originBlockId: inmate.blockId,
      originCellId: inmate.cellId,
      documentNumber: releaseRecord.alvaraNumber,
      authorityOrEscort: releaseRecord.judgeName,
      destinationLabel: input.destinationAddress?.trim() || undefined,
      reserveOriginCell: input.modality === 'PASSE_EXTRAPENAL',
      timestamp: nowIso,
      startedAt: nowIso,
      completedAt: input.modality === 'PASSE_EXTRAPENAL' ? undefined : nowIso,
      operationStatus: input.modality === 'PASSE_EXTRAPENAL' ? 'EM_CURSO' : 'CONCLUIDA',
      auditRefId: exitAuditEvt.eventId,
      registeredByUid: actor.user.uid,
      registeredByName: actor.user.profile.fullName,
      notes: releaseRecord.notes
    });

    if (isJudicialRelease || input.modality === 'OBITO' || input.modality === 'EVASAO') {
      for (const p of procsAfterExit) {
        tx.set(procsRef.doc(p.processId), cleanUndefined(p));
      }
    }

    if (input.modality === 'OBITO' && pendingTrfRef && pendingTrfSnap && pendingTrfSnap.exists) {
      const trf = pendingTrfSnap.data() as TransferRecord;
      tx.set(
        pendingTrfRef,
        cleanUndefined({
          ...trf,
          status: 'REJEITADO',
          stage: 'CANCELLED',
          justification: `${trf.justification} [Cancelada por Óbito confirmado: ${releaseRecord.alvaraNumber}]`
        })
      );
    }

    tx.set(inmateRef, cleanUndefined(updatedInmate));
    tx.set(db.collection('pnap_releases').doc(releaseRecord.releaseId), cleanUndefined(releaseRecord));
    tx.set(db.collection('pnap_movements').doc(movement.movementId), cleanUndefined(movement));

    if (indexSnap.exists) {
      const idx = indexSnap.data() as NationalInmateIndexRecord;
      tx.set(
        indexRef,
        cleanUndefined(
          buildSyncedNationalIndexRecord(
            idx,
            updatedInmate,
            nowIso,
            {
              custodyStatus: resultingStatus,
              custodyState: resultingCustody,
              lastExitModality: input.modality,
              activeProcessesCount: legalConsolidation.activeProcessesCount,
              ...(activePassPayload?.returnDueAt && input.modality === 'PASSE_EXTRAPENAL'
                ? { passDueAt: activePassPayload.returnDueAt }
                : {})
            },
            { clearPassDueAt: input.modality !== 'PASSE_EXTRAPENAL' }
          )
        )
      );
    }

    if (lockRef && lockSnap && lockSnap.exists) {
      const lock = lockSnap.data() as IdentityLock;
      tx.set(lockRef, {
        ...lock,
        activeCustodyState: resultingCustody,
        lastUpdated: nowIso
      });
    }

    if (shouldDecrementRoster) {
      const prevStats = statsSnap.exists
        ? (statsSnap.data() as ProvinceStatistics)
        : emptyStats(inmate.provinceId);
      tx.set(
        statsRef,
        buildUpdatedProvinceStatsOnDelta(
          prevStats,
          -1,
          resolveEffectiveLegalStatusForStats(inmate),
          inmate.profile.gender
        )
      );
    } else if (
      isChainedStay &&
      statsSnap.exists &&
      ROSTER_EFFECTIVE_CUSTODY_STATES.includes(currentCustody)
    ) {
      const updatedStats = buildUpdatedProvinceStatsOnLegalChange(
        statsSnap.data() as ProvinceStatistics,
        resolveEffectiveLegalStatusForStats(inmate),
        resolveEffectiveLegalStatusForStats(updatedInmate)
      );
      if (updatedStats) {
        tx.set(statsRef, cleanUndefined(updatedStats));
      }
    }

    writeTxAuditLog(tx, db, exitAuditEvt);

    return { record: releaseRecord, movement, inmate: updatedInmate };
  });
}

/**
 * TRANSFERÊNCIA EM 6 AÇÕES — AÇÃO 1: INICIAR PEDIDO / PREENCHER PLANO
 * O recluso permanece ATIVO_NA_UNIDADE na origem com efetivo intacto.
 */
export async function createTransferRequestTransactional(
  db: Firestore,
  actor: ActorContext,
  input: {
    inmateId: string;
    destinationProvinceId: ProvinceId;
    destinationEstablishmentId: string;
    transferModality?: TransferModality;
    legalReason?: TransferLegalReason;
    determiningAuthority?: TransferDeterminingAuthority;
    dispatchReferenceNumber?: string;
    dispatchDocumentName?: string;
    dispatchDocumentUrl?: string;
    justification: string;
    bulletinAttached?: boolean;
    bulletinSummary?: string;
    escortPlan?: Partial<TransferEscortPlan>;
    securityEscort?: string;
  }
): Promise<{ transfer: TransferRecord; inmate: Inmate }> {
  if (
    !input.inmateId?.trim() ||
    !isValidProvinceId(input.destinationProvinceId) ||
    !input.destinationEstablishmentId?.trim() ||
    !input.justification?.trim()
  ) {
    throw new StateMachineError(
      400,
      'INVALID_TRANSFER_REQUEST',
      'Recluso, província/estabelecimento de destino e fundamento/justificação são obrigatórios.'
    );
  }
  if (input.bulletinAttached === false) {
    throw new StateMachineError(
      400,
      'BULLETIN_REQUIRED',
      'Anexe o Boletim da FUR antes de submeter o pedido de transferência.'
    );
  }

  const explicitDeparture = String(input.escortPlan?.plannedDepartureDate || '').trim();
  const defaultDeparture = new Date(Date.now() + 26 * 3600 * 1000).toISOString().slice(0, 16);
  const plannedDepartureDate = explicitDeparture || defaultDeparture;
  if (explicitDeparture) {
    const noticeEval = evaluateEscortAdvanceNoticeHours(explicitDeparture);
    if (
      !noticeEval.meets24hRule &&
      (!input.escortPlan?.isUrgentTransfer || !String(input.escortPlan?.urgencyJustification || '').trim())
    ) {
      throw new StateMachineError(
        400,
        'URGENCY_JUSTIFICATION_REQUIRED',
        'NEP Art. 47.º/50.º: O plano de escolta requer antecedência mínima de 24 horas antes da saída ou marcação de Urgência Fundamentada com justificação.'
      );
    }
  }

  return db.runTransaction(async (tx) => {
    const inmateRef = db.collection('pnap_inmates').doc(input.inmateId.trim());
    const destEstRef = db
      .collection('pnap_establishments')
      .doc(input.destinationEstablishmentId.trim());
    const [inmateSnap, destEstSnap] = await Promise.all([tx.get(inmateRef), tx.get(destEstRef)]);

    if (!inmateSnap.exists) {
      throw new StateMachineError(404, 'INMATE_NOT_FOUND', 'Ficha Única do recluso não encontrada.');
    }
    if (!destEstSnap.exists) {
      throw new StateMachineError(
        404,
        'DESTINATION_ESTABLISHMENT_NOT_FOUND',
        'Estabelecimento prisional de destino não encontrado.'
      );
    }

    const inmate = inmateSnap.data() as Inmate;
    const destEst = destEstSnap.data() as EstablishmentProfile;
    if (
      destEst.provinceId !== input.destinationProvinceId ||
      destEst.provisioningStatus !== 'HOMOLOGATED'
    ) {
      throw new StateMachineError(
        400,
        'DESTINATION_NOT_HOMOLOGATED',
        'Estabelecimento de destino deve pertencer à província indicada e estar HOMOLOGATED.'
      );
    }
    if (inmate.establishmentId === destEst.establishmentId) {
      throw new StateMachineError(
        400,
        'SAME_ESTABLISHMENT_TRANSFER',
        'Estabelecimento de destino deve ser diferente da unidade de origem.'
      );
    }

    const currentCustody = resolveEffectiveCustodyState(inmate);
    assertFurTransition(currentCustody, 'SAIR_TRANSFERENCIA');

    if (inmate.pendingTransferId) {
      const existingTrfSnap = await tx.get(
        db.collection('pnap_transfers').doc(inmate.pendingTransferId)
      );
      if (existingTrfSnap.exists) {
        const existingTrf = existingTrfSnap.data() as TransferRecord;
        if (isTransferOpenStatus(existingTrf.status)) {
          throw new StateMachineError(
            409,
            'TRANSFER_ALREADY_OPEN',
            `Já existe uma transferência em curso (${existingTrf.transferId} · ${existingTrf.status}) para este recluso.`
          );
        }
      }
    }

    const nowIso = new Date().toISOString();
    const todayDate = nowIso.split('T')[0];
    const transferId = uniqueId('trf');
    const escortLeaderRank = String(input.escortPlan?.escortLeaderRank || '').trim() || undefined;
    const escortLeaderName =
      String(input.escortPlan?.escortLeaderName || '').trim() || actor.user.profile.fullName;
    const escortTeam =
      String(input.escortPlan?.escortTeam || input.securityEscort || '').trim() ||
      'Escolta Prisional PNAP';
    const vehicleType = String(input.escortPlan?.vehicleType || '').trim() || undefined;
    const vehiclePlate = String(input.escortPlan?.vehiclePlate || '').trim() || undefined;
    const vehicleOrMode =
      String(input.escortPlan?.vehicleOrMode || '').trim() ||
      [vehicleType, vehiclePlate].filter(Boolean).join(' · ') ||
      'Viatura Celular PNAP';

    const escortPlan: TransferEscortPlan = {
      ...(escortLeaderRank ? { escortLeaderRank } : {}),
      escortLeaderName,
      ...(input.escortPlan?.escortLeaderBadge?.trim()
        ? { escortLeaderBadge: input.escortPlan.escortLeaderBadge.trim() }
        : {}),
      escortTeam,
      ...(input.escortPlan?.despActivated !== undefined
        ? { despActivated: Boolean(input.escortPlan.despActivated) }
        : {}),
      ...(input.escortPlan?.vehicleCount !== undefined
        ? { vehicleCount: Number(input.escortPlan.vehicleCount) || 1 }
        : {}),
      ...(vehicleType ? { vehicleType } : {}),
      ...(vehiclePlate ? { vehiclePlate } : {}),
      ...(input.escortPlan?.vehicleCapacity !== undefined
        ? { vehicleCapacity: Number(input.escortPlan.vehicleCapacity) || undefined }
        : {}),
      vehicleOrMode,
      ...(input.escortPlan?.armamentsAndSecurity?.trim()
        ? { armamentsAndSecurity: input.escortPlan.armamentsAndSecurity.trim() }
        : {}),
      ...(input.escortPlan?.handcuffsCount !== undefined
        ? { handcuffsCount: Number(input.escortPlan.handcuffsCount) }
        : {}),
      ...(input.escortPlan?.batonsCount !== undefined
        ? { batonsCount: Number(input.escortPlan.batonsCount) }
        : {}),
      ...(input.escortPlan?.commsEquipment?.trim()
        ? { commsEquipment: input.escortPlan.commsEquipment.trim() }
        : {}),
      ...(input.escortPlan?.k9UnitUsed !== undefined
        ? { k9UnitUsed: Boolean(input.escortPlan.k9UnitUsed) }
        : {}),
      plannedDepartureDate,
      ...(input.escortPlan?.plannedArrivalDate?.trim()
        ? { plannedArrivalDate: input.escortPlan.plannedArrivalDate.trim() }
        : {}),
      ...(input.escortPlan?.isUrgentTransfer !== undefined
        ? { isUrgentTransfer: Boolean(input.escortPlan.isUrgentTransfer) }
        : {}),
      ...(input.escortPlan?.urgencyJustification?.trim()
        ? { urgencyJustification: input.escortPlan.urgencyJustification.trim() }
        : {}),
      ...(input.escortPlan?.routeNotes?.trim()
        ? { routeNotes: input.escortPlan.routeNotes.trim() }
        : {})
    };

    const biographicBulletinSnapshot: TransferBiographicBulletin = {
      fullName: inmate.profile.fullName,
      matricula: inmate.profile.matricula,
      biNumber: inmate.profile.biNumber,
      dateOfBirth: inmate.profile.dateOfBirth,
      fatherName: inmate.profile.fatherName,
      motherName: inmate.profile.motherName,
      photoUrl: inmate.profile.photoUrl,
      processNumber: inmate.admission?.processNumber,
      legalStatus: inmate.consolidatedLegalStatus || inmate.legal?.legalStatus
    };

    const bulletinSummary =
      String(input.bulletinSummary || '').trim() ||
      `FUR ${inmate.profile.matricula} · Proc. ${inmate.admission?.processNumber || 'N/D'} · ${inmate.legal?.crimeCategory || 'N/D'}`;

    const transfer: TransferRecord = {
      transferId,
      inmateId: inmate.inmateId,
      inmateName: inmate.profile.fullName,
      matricula: inmate.profile.matricula,
      originProvinceId: inmate.provinceId,
      originEstablishmentId: inmate.establishmentId,
      destinationProvinceId: input.destinationProvinceId,
      destinationEstablishmentId: destEst.establishmentId,
      transferModality: input.transferModality || 'DEFINITIVA',
      legalReason: input.legalReason || 'ORDEM_SEGURANCA',
      determiningAuthority: input.determiningAuthority || 'DIRETOR_PROVINCIAL',
      ...(input.dispatchReferenceNumber?.trim()
        ? { dispatchReferenceNumber: input.dispatchReferenceNumber.trim() }
        : {}),
      ...(input.dispatchDocumentName?.trim()
        ? { dispatchDocumentName: input.dispatchDocumentName.trim() }
        : {}),
      ...(input.dispatchDocumentUrl?.trim()
        ? { dispatchDocumentUrl: input.dispatchDocumentUrl.trim() }
        : {}),
      requestDate: todayDate,
      status: 'PENDENTE',
      stage: 'REQUESTED',
      requestedByUid: actor.user.uid,
      requestedByName: actor.user.profile.fullName,
      bulletinAttached: true,
      bulletinSummary,
      biographicBulletinSnapshot,
      escortPlan,
      routeIncidents: [],
      justification: input.justification.trim(),
      securityEscort: `${escortTeam} (Chefe: ${[escortLeaderRank, escortLeaderName].filter(Boolean).join(' ')})`,
      authorizedBy: 'Aguarda Homologação da Direção'
    };

    const updatedInmate: Inmate = {
      ...inmate,
      pendingTransferId: transferId,
      updatedAt: nowIso,
      updatedBy: actor.user.profile.fullName
    };

    tx.set(db.collection('pnap_transfers').doc(transferId), cleanUndefined(transfer));
    tx.set(inmateRef, cleanUndefined(updatedInmate));

    writeTxAuditLog(
      tx,
      db,
      buildAuditRecord(actor, {
        action: 'TRANSFER_REQUEST_INITIATED',
        targetResource: `pnap/transfers/${transferId}`,
        details: `Pedido de Transferência [${transfer.transferModality} · ${transfer.legalReason}] instruído na origem: ${inmate.profile.fullName} (${inmate.establishmentId} ➔ ${destEst.establishmentId}). Efetivo de origem mantido.`,
        previousState: currentCustody,
        newState: currentCustody
      })
    );

    return { transfer, inmate: updatedInmate };
  });
}

/**
 * TRANSFERÊNCIA EM 6 AÇÕES — AÇÃO 2: APROVAR / HOMOLOGAR TRANSFERÊNCIA (EXCLUSIVO DIRETOR)
 */
export async function approveTransferTransactional(
  db: Firestore,
  actor: ActorContext,
  transferId: string,
  input: {
    decision: 'APPROVE' | 'REJECT';
    dispatchOrderNumber?: string;
    rejectedReason?: string;
  }
): Promise<{ transfer: TransferRecord; inmate?: Inmate }> {
  return db.runTransaction(async (tx) => {
    const trfRef = db.collection('pnap_transfers').doc(transferId);
    const trfSnap = await tx.get(trfRef);
    if (!trfSnap.exists) {
      throw new StateMachineError(404, 'TRANSFER_NOT_FOUND', 'Guia de transferência não encontrada.');
    }

    const transfer = trfSnap.data() as TransferRecord;
    if (transfer.status !== 'PENDENTE') {
      throw new StateMachineError(
        409,
        'TRANSFER_NOT_PENDING_APPROVAL',
        `Homologação recusada: estado atual é ${transfer.status} (esperado PENDENTE).`
      );
    }

    const inmateRef = db.collection('pnap_inmates').doc(transfer.inmateId);
    const inmateSnap = await tx.get(inmateRef);
    const nowIso = new Date().toISOString();

    if (input.decision === 'REJECT') {
      const reason = String(input.rejectedReason || '').trim() || 'Indeferido pela Direção.';
      const rejectedTransfer: TransferRecord = {
        ...transfer,
        status: 'REJEITADO',
        stage: 'REJECTED',
        rejectedAt: nowIso,
        rejectedBy: actor.user.profile.fullName,
        rejectedReason: reason,
        authorizedBy: `Rejeitado por ${actor.user.profile.fullName}`
      };
      tx.set(trfRef, cleanUndefined(rejectedTransfer));

      let updatedInmate: Inmate | undefined;
      if (inmateSnap.exists) {
        const inm = inmateSnap.data() as Inmate;
        updatedInmate = {
          ...inm,
          updatedAt: nowIso,
          updatedBy: actor.user.profile.fullName
        };
        if (updatedInmate.pendingTransferId === transferId) {
          delete updatedInmate.pendingTransferId;
        }
        tx.set(inmateRef, cleanUndefined(updatedInmate));
      }

      writeTxAuditLog(
        tx,
        db,
        buildAuditRecord(actor, {
          action: 'TRANSFER_REJECTED_BY_DIRECTOR',
          targetResource: `pnap/transfers/${transferId}`,
          details: `Transferência ${transferId} indeferida pela Direção: ${reason}`
        })
      );

      return { transfer: rejectedTransfer, inmate: updatedInmate };
    }

    const dispatchOrderNumber =
      String(input.dispatchOrderNumber || '').trim() ||
      generateDispatchOrderNumber(transfer.originProvinceId);
    const digitalSignatureHash = generateDigitalSignatureHash(actor.user, transferId, nowIso);

    const approvedTransfer: TransferRecord = {
      ...transfer,
      status: 'AUTORIZADA',
      stage: 'APPROVED',
      approvedAt: nowIso,
      approvedBy: actor.user.profile.fullName,
      approvedByUid: actor.user.uid,
      approvedByRole: actor.user.assignments.role,
      dispatchOrderNumber,
      digitalSignatureHash,
      authorizedBy: `${actor.user.profile.fullName} (${digitalSignatureHash})`
    };

    tx.set(trfRef, cleanUndefined(approvedTransfer));

    writeTxAuditLog(
      tx,
      db,
      buildAuditRecord(actor, {
        action: 'TRANSFER_APPROVED_HOMOLOGATED',
        targetResource: `pnap/transfers/${transferId}`,
        details: `Transferência ${transferId} homologada e assinada digitalmente (${digitalSignatureHash}) · Despacho ${dispatchOrderNumber}.`
      })
    );

    return {
      transfer: approvedTransfer,
      inmate: inmateSnap.exists ? (inmateSnap.data() as Inmate) : undefined
    };
  });
}

/**
 * TRANSFERÊNCIA EM 6 AÇÕES — AÇÃO 3: EMITIR GUIA DE MARCHA (APÓS AUTORIZADA)
 */
export async function issueMarchingOrderTransactional(
  db: Firestore,
  actor: ActorContext,
  transferId: string,
  input: {
    guiaMarchaNumber?: string;
    routeNotes?: string;
    originCheckout?: TransferOriginCheckoutData;
  }
): Promise<{ transfer: TransferRecord; inmate?: Inmate }> {
  if (input.originCheckout) {
    if (
      !input.originCheckout.physicalDigitalProcessChecked ||
      !input.originCheckout.disciplinaryRecordChecked ||
      !input.originCheckout.medicalChartChecked
    ) {
      throw new StateMachineError(
        400,
        'ORIGIN_CHECKOUT_INCOMPLETE',
        'Controlo Penal e Espólio: confirme a conferência do processo físico/digital, registo disciplinar e prontuário médico.'
      );
    }
  }

  return db.runTransaction(async (tx) => {
    const trfRef = db.collection('pnap_transfers').doc(transferId);
    const trfSnap = await tx.get(trfRef);
    if (!trfSnap.exists) {
      throw new StateMachineError(404, 'TRANSFER_NOT_FOUND', 'Processo de transferência não encontrado.');
    }

    const transfer = trfSnap.data() as TransferRecord;
    if (!isTransferApprovedStatus(transfer.status)) {
      throw new StateMachineError(
        409,
        'TRANSFER_NOT_APPROVED',
        `A Guia de Marcha só pode ser emitida após homologação (estado atual: ${transfer.status}).`
      );
    }

    const nowIso = new Date().toISOString();
    const guiaMarchaNumber =
      String(input.guiaMarchaNumber || '').trim() ||
      generateGuiaMarchaNumber(transfer.originProvinceId);

    const inmateRef = db.collection('pnap_inmates').doc(transfer.inmateId);
    const inmateSnap = await tx.get(inmateRef);

    const updatedTransfer: TransferRecord = {
      ...transfer,
      status: 'GUIA_EMITIDA',
      stage: 'MARCHING_ORDER_ISSUED',
      guiaMarchaNumber,
      guiaMarchaIssuedAt: nowIso,
      guiaMarchaIssuedBy: actor.user.profile.fullName,
      guiaMarchaIssuedByUid: actor.user.uid,
      ...(input.originCheckout
        ? {
            originCheckout: {
              ...input.originCheckout,
              personalBelongings: String(input.originCheckout.personalBelongings || '').trim() || 'Sem bens declarados',
              inmateAccountBalanceAoa: Number(input.originCheckout.inmateAccountBalanceAoa) || 0,
              financialTransferConfirmed: Boolean(input.originCheckout.financialTransferConfirmed)
            }
          }
        : {}),
      ...(input.routeNotes?.trim() && transfer.escortPlan
        ? {
            escortPlan: {
              ...transfer.escortPlan,
              routeNotes: input.routeNotes.trim()
            }
          }
        : {})
    };

    tx.set(trfRef, cleanUndefined(updatedTransfer));

    let updatedInmate: Inmate | undefined;
    if (inmateSnap.exists) {
      const inm = inmateSnap.data() as Inmate;
      const docs = Array.isArray(inm.documents) ? inm.documents : [];
      updatedInmate = {
        ...inm,
        documents: [
          {
            documentId: `doc-gm-${Date.now()}`,
            title: `Guia de Marcha ${guiaMarchaNumber} (${transfer.originEstablishmentId} ➔ ${transfer.destinationEstablishmentId})`,
            type: 'GUIA_CONDUCAO',
            uploadDate: nowIso.split('T')[0],
            fileSize: 'Oficial PNAP'
          },
          ...docs
        ],
        updatedAt: nowIso,
        updatedBy: actor.user.profile.fullName
      };
      tx.set(inmateRef, cleanUndefined(updatedInmate));
    }

    writeTxAuditLog(
      tx,
      db,
      buildAuditRecord(actor, {
        action: 'TRANSFER_GUIA_MARCHA_ISSUED',
        targetResource: `pnap/transfers/${transferId}`,
        details: `Guia de Marcha ${guiaMarchaNumber} emitida para ${transfer.inmateName} (${transfer.matricula}). Aguarda saída física na Portaria.`
      })
    );

    return { transfer: updatedTransfer, inmate: updatedInmate };
  });
}

/**
 * TRANSFERÊNCIA EM 6 AÇÕES — AÇÃO 4: REGISTAR SAÍDA FÍSICA (PORTARIA)
 * REGRA CRÍTICA: Altera estado do recluso para EM_TRANSITO_TRANSFERENCIA,
 * mas NÃO baixa o efetivo (activeInmatesCount / stats) nem liberta a unidade de origem
 * até que o Estabelecimento de Destino confirme a receção (Check-in).
 */
export async function physicalExitTransferTransactional(
  db: Firestore,
  actor: ActorContext,
  transferId: string,
  input: {
    exitDate?: string;
    gateNotes?: string;
    escortLeaderName?: string;
    expectedVersion?: number;
  }
): Promise<{
  transfer: TransferRecord;
  releaseRecord: ReleaseRecord;
  movement: MovementRecord;
  inmate: Inmate;
}> {
  return db.runTransaction(async (tx) => {
    const trfRef = db.collection('pnap_transfers').doc(transferId);
    const trfSnap = await tx.get(trfRef);
    if (!trfSnap.exists) {
      throw new StateMachineError(404, 'TRANSFER_NOT_FOUND', 'Transferência não encontrada.');
    }

    const transfer = trfSnap.data() as TransferRecord;
    if (transfer.status !== 'GUIA_EMITIDA') {
      throw new StateMachineError(
        409,
        'MARCHING_ORDER_REQUIRED',
        `Saída física na Portaria bloqueada: exige Guia de Marcha emitida (estado atual: ${transfer.status}).`
      );
    }

    const inmateRef = db.collection('pnap_inmates').doc(transfer.inmateId);
    const indexRef = db.collection('pnap_national_inmate_index').doc(transfer.inmateId);
    const originEstRef = db.collection('pnap_establishments').doc(transfer.originEstablishmentId);
    const destEstRef = db.collection('pnap_establishments').doc(transfer.destinationEstablishmentId);
    const [inmateSnap, indexSnap, originEstSnap, destEstSnap] = await Promise.all([
      tx.get(inmateRef),
      tx.get(indexRef),
      tx.get(originEstRef),
      tx.get(destEstRef)
    ]);

    if (!inmateSnap.exists) {
      throw new StateMachineError(404, 'INMATE_NOT_FOUND', 'FUR do recluso não encontrada.');
    }

    const inmate = inmateSnap.data() as Inmate;
    const lockRef = inmate.identityLockKey
      ? db.collection('pnap_identity_locks').doc(inmate.identityLockKey)
      : null;
    const lockSnap = lockRef ? await tx.get(lockRef) : null;

    const currentVersion = assertExpectedVersion(inmate, input.expectedVersion, { required: true });
    const currentCustody = resolveEffectiveCustodyState(inmate);

    assertFurTransition(currentCustody, 'SAIR_TRANSFERENCIA');

    const nowIso = new Date().toISOString();
    const effectiveDate = input.exitDate?.trim() || nowIso.split('T')[0];
    const nextVersion = currentVersion + 1;
    const guiaRef = transfer.guiaMarchaNumber || transfer.transferId;
    const destName = destEstSnap.exists
      ? (destEstSnap.data() as EstablishmentProfile).name
      : transfer.destinationEstablishmentId;

    const updatedEscortPlan =
      input.escortLeaderName?.trim() && transfer.escortPlan
        ? { ...transfer.escortPlan, escortLeaderName: input.escortLeaderName.trim() }
        : transfer.escortPlan;

    const updatedTransfer: TransferRecord = {
      ...transfer,
      status: 'EM_TRANSITO',
      stage: 'DISPATCHED',
      physicalExitAt: nowIso,
      physicalExitBy: actor.user.profile.fullName,
      physicalExitByUid: actor.user.uid,
      ...(input.gateNotes?.trim() ? { physicalExitGateNotes: input.gateNotes.trim() } : {}),
      ...(updatedEscortPlan ? { escortPlan: updatedEscortPlan } : {}),
      dispatchedAt: nowIso,
      dispatchedBy: actor.user.profile.fullName
    };

    const updatedCycles = closeOpenAdmissionCycles(
      ensureLegacyCyclesSeeded(inmate),
      'TRANSFERENCIA_DESPACHO',
      effectiveDate,
      guiaRef,
      'ENCERRADO'
    );

    const updatedInmate: Inmate = {
      ...inmate,
      currentStatus: 'TRANSFERIDO',
      custodyState: 'EM_TRANSITO_TRANSFERENCIA',
      pendingTransferId: transferId,
      admissionCycles: updatedCycles,
      lastExitModality: 'TRANSFERENCIA',
      lastExitDate: effectiveDate,
      lastExitDocumentNumber: guiaRef,
      version: nextVersion,
      lastMovementAt: nowIso,
      updatedAt: nowIso,
      updatedBy: actor.user.profile.fullName
    };

    const releaseRecord: ReleaseRecord = {
      releaseId: uniqueId('rel'),
      inmateId: inmate.inmateId,
      fullName: inmate.profile.fullName,
      matricula: inmate.profile.matricula,
      provinceId: inmate.provinceId,
      establishmentId: inmate.establishmentId,
      alvaraNumber: guiaRef,
      judgeName: transfer.securityEscort,
      releaseDate: effectiveDate,
      reason: 'TRANSFERENCIA',
      resultingStatus: 'TRANSFERIDO',
      destinationProvinceId: transfer.destinationProvinceId,
      destinationEstablishmentId: transfer.destinationEstablishmentId,
      notes: `Saída Física Portaria · Guia ${guiaRef} · Efetivo mantido em trânsito até Check-in no destino.`,
      registeredBy: actor.user.profile.fullName,
      registeredAt: nowIso
    };

    const trfAuditEvt = buildAuditRecord(actor, {
      action: 'TRANSFER_PHYSICAL_EXIT_GATE',
      targetResource: `pnap/transfers/${transferId}`,
      details: `Saída Física (Portaria): ${inmate.profile.fullName} entrou em EM_TRANSITO_TRANSFERENCIA rumo a ${destName} (${transfer.destinationProvinceId.toUpperCase()}) com Guia ${guiaRef}. Cela física de origem libertada imediatamente; contagem de efetivo da origem PRESERVADA até Confirmar Receção no destino.`,
      previousState: currentCustody,
      newState: 'EM_TRANSITO_TRANSFERENCIA',
      expectedVersion: currentVersion,
      resultingVersion: nextVersion,
      furId: inmate.inmateId,
      internamentoId: updatedCycles[updatedCycles.length - 1]?.cycleId,
      epId: inmate.establishmentId,
      event: 'SAIR_TRANSFERENCIA',
      docRef: guiaRef
    });

    const movement = buildUnifiedMovementRecord({
      movementId: uniqueId('mov'),
      inmateId: inmate.inmateId,
      inmateName: inmate.profile.fullName,
      matricula: inmate.profile.matricula,
      provinceId: inmate.provinceId,
      establishmentId: inmate.establishmentId,
      type: 'TRANSFERENCIA_DESPACHO',
      operationCategory: 'TRANSFERENCIA',
      legalBasis: `Transferência ${transfer.transferModality || 'DEFINITIVA'}: ${transfer.justification}`,
      originProvinceId: inmate.provinceId,
      originEstablishmentId: inmate.establishmentId,
      originPavilionId: inmate.pavilionId,
      originBlockId: inmate.blockId,
      originCellId: inmate.cellId,
      documentNumber: guiaRef,
      authorityOrEscort: transfer.securityEscort,
      targetProvinceId: transfer.destinationProvinceId,
      targetEstablishmentId: transfer.destinationEstablishmentId,
      destinationLabel: destName,
      reserveOriginCell: false,
      timestamp: nowIso,
      startedAt: nowIso,
      operationStatus: 'EM_TRANSITO',
      transferModality: transfer.transferModality || 'DEFINITIVA',
      auditRefId: trfAuditEvt.eventId,
      registeredByUid: actor.user.uid,
      registeredByName: actor.user.profile.fullName,
      notes: input.gateNotes?.trim() || transfer.justification
    });

    tx.set(trfRef, cleanUndefined(updatedTransfer));
    tx.set(inmateRef, cleanUndefined(updatedInmate));
    tx.set(db.collection('pnap_releases').doc(releaseRecord.releaseId), cleanUndefined(releaseRecord));
    tx.set(db.collection('pnap_movements').doc(movement.movementId), cleanUndefined(movement));

    // SPEC STATE MACHINE: EM_TRANSITO_TRANSFERENCIA liberta a cela física na saída da Portaria,
    // mas mantém originEst.activeInmatesCount e originStats preservados até Check-in no destino.
    if (originEstSnap.exists) {
      const originEst = originEstSnap.data() as EstablishmentProfile;
      tx.set(
        originEstRef,
        cleanUndefined(vacateCellOnlyInEstablishment(originEst, inmate.inmateId, inmate.cellId))
      );
    }

    if (indexSnap.exists) {
      const idx = indexSnap.data() as NationalInmateIndexRecord;
      tx.set(
        indexRef,
        cleanUndefined(buildSyncedNationalIndexRecord(idx, updatedInmate, nowIso))
      );
    }

    if (lockRef && lockSnap && lockSnap.exists) {
      const lock = lockSnap.data() as IdentityLock;
      tx.set(lockRef, {
        ...lock,
        activeCustodyState: 'EM_TRANSITO_TRANSFERENCIA',
        lastUpdated: nowIso
      });
    }

    writeTxAuditLog(tx, db, trfAuditEvt);

    return { transfer: updatedTransfer, releaseRecord, movement, inmate: updatedInmate };
  });
}

/**
 * TRANSFERÊNCIA EM DUAS ETAPAS — DESPACHO LEGADO COMPATÍVEL
 * REGRA CRÍTICA APLICADA: coloca FUR em EM_TRANSITO_TRANSFERENCIA sem baixar efetivo na origem até Check-in no destino.
 */
export async function dispatchTransferTransactional(
  db: Firestore,
  actor: ActorContext,
  inmateId: string,
  input: {
    destinationProvinceId: ProvinceId;
    destinationEstablishmentId: string;
    transferModality?: TransferModality;
    documentNumber: string;
    securityEscort: string;
    justification: string;
    exitDate?: string;
    expectedVersion?: number;
  }
): Promise<{
  transfer: TransferRecord;
  releaseRecord: ReleaseRecord;
  movement: MovementRecord;
  inmate: Inmate;
}> {
  if (
    !isValidProvinceId(input.destinationProvinceId) ||
    !input.destinationEstablishmentId?.trim() ||
    !input.documentNumber?.trim()
  ) {
    throw new StateMachineError(
      400,
      'INVALID_TRANSFER_DISPATCH',
      'Província de destino, estabelecimento de destino e guia/ofício são obrigatórios.'
    );
  }

  return db.runTransaction(async (tx) => {
    const inmateRef = db.collection('pnap_inmates').doc(inmateId);
    const destEstRef = db.collection('pnap_establishments').doc(input.destinationEstablishmentId.trim());
    const [inmateSnap, destEstSnap] = await Promise.all([tx.get(inmateRef), tx.get(destEstRef)]);

    if (!inmateSnap.exists) {
      throw new StateMachineError(404, 'INMATE_NOT_FOUND', 'Ficha Única do recluso não encontrada.');
    }
    if (!destEstSnap.exists) {
      throw new StateMachineError(
        404,
        'DESTINATION_ESTABLISHMENT_NOT_FOUND',
        'Estabelecimento prisional de destino não encontrado.'
      );
    }

    const destEst = destEstSnap.data() as EstablishmentProfile;
    if (
      destEst.provinceId !== input.destinationProvinceId ||
      destEst.provisioningStatus !== 'HOMOLOGATED'
    ) {
      throw new StateMachineError(
        400,
        'DESTINATION_NOT_HOMOLOGATED',
        'Estabelecimento de destino deve pertencer à província indicada e estar HOMOLOGATED.'
      );
    }

    const inmate = inmateSnap.data() as Inmate;
    if (inmate.establishmentId === destEst.establishmentId) {
      throw new StateMachineError(
        400,
        'SAME_ESTABLISHMENT_TRANSFER',
        'Estabelecimento de destino deve ser diferente da unidade de origem.'
      );
    }

    const currentVersion = assertExpectedVersion(inmate, input.expectedVersion, { required: true });
    const currentCustody = resolveEffectiveCustodyState(inmate);

    assertFurTransition(currentCustody, 'SAIR_TRANSFERENCIA');

    const originEstRef = db.collection('pnap_establishments').doc(inmate.establishmentId);
    const indexRef = db.collection('pnap_national_inmate_index').doc(inmateId);
    const lockRef = inmate.identityLockKey
      ? db.collection('pnap_identity_locks').doc(inmate.identityLockKey)
      : null;

    const [originEstSnap, indexSnap, lockSnap] = await Promise.all([
      tx.get(originEstRef),
      tx.get(indexRef),
      lockRef ? tx.get(lockRef) : Promise.resolve(null)
    ]);

    const nowIso = new Date().toISOString();
    const effectiveDate = input.exitDate?.trim() || nowIso.split('T')[0];
    const nextVersion = currentVersion + 1;
    const transferId = uniqueId('trf');
    const transferModality: TransferModality = input.transferModality || 'DEFINITIVA';
    const guiaNumber = input.documentNumber.trim();

    const transfer: TransferRecord = {
      transferId,
      inmateId,
      inmateName: inmate.profile.fullName,
      matricula: inmate.profile.matricula,
      originProvinceId: inmate.provinceId,
      originEstablishmentId: inmate.establishmentId,
      destinationProvinceId: input.destinationProvinceId,
      destinationEstablishmentId: destEst.establishmentId,
      transferModality,
      requestDate: effectiveDate,
      status: 'EM_TRANSITO',
      stage: 'DISPATCHED',
      guiaMarchaNumber: guiaNumber,
      guiaMarchaIssuedAt: nowIso,
      guiaMarchaIssuedBy: actor.user.profile.fullName,
      physicalExitAt: nowIso,
      physicalExitBy: actor.user.profile.fullName,
      dispatchedAt: nowIso,
      dispatchedBy: actor.user.profile.fullName,
      justification: String(input.justification || '').trim() || `Guia ${guiaNumber}`,
      securityEscort: String(input.securityEscort || '').trim() || 'Escolta PNAP',
      authorizedBy: actor.user.profile.fullName
    };

    const updatedCycles = closeOpenAdmissionCycles(
      ensureLegacyCyclesSeeded(inmate),
      'TRANSFERENCIA_DESPACHO',
      effectiveDate,
      guiaNumber,
      'ENCERRADO'
    );

    const updatedInmate: Inmate = {
      ...inmate,
      currentStatus: 'TRANSFERIDO',
      custodyState: 'EM_TRANSITO_TRANSFERENCIA',
      pendingTransferId: transferId,
      admissionCycles: updatedCycles,
      lastExitModality: 'TRANSFERENCIA',
      lastExitDate: effectiveDate,
      lastExitDocumentNumber: guiaNumber,
      version: nextVersion,
      lastMovementAt: nowIso,
      updatedAt: nowIso,
      updatedBy: actor.user.profile.fullName
    };

    const releaseRecord: ReleaseRecord = {
      releaseId: uniqueId('rel'),
      inmateId,
      fullName: inmate.profile.fullName,
      matricula: inmate.profile.matricula,
      provinceId: inmate.provinceId,
      establishmentId: inmate.establishmentId,
      alvaraNumber: guiaNumber,
      judgeName: transfer.securityEscort,
      releaseDate: effectiveDate,
      reason: 'TRANSFERENCIA',
      resultingStatus: 'TRANSFERIDO',
      destinationProvinceId: input.destinationProvinceId,
      destinationEstablishmentId: destEst.establishmentId,
      notes: transfer.justification,
      registeredBy: actor.user.profile.fullName,
      registeredAt: nowIso
    };

    const trfAuditEvt = buildAuditRecord(actor, {
      action: 'TRANSFER_DISPATCHED_ORIGIN',
      targetResource: `pnap/transfers/${transferId}`,
      details: `Despacho de Transferência [${transferModality}]: ${inmate.profile.fullName} (${inmate.provinceId.toUpperCase()} ➔ ${input.destinationProvinceId.toUpperCase()} / ${destEst.name}). Cela física libertada na saída; efetivo de origem preservado até Confirmar Receção no destino.`,
      previousState: currentCustody,
      newState: 'EM_TRANSITO_TRANSFERENCIA',
      expectedVersion: currentVersion,
      resultingVersion: nextVersion,
      furId: inmateId,
      internamentoId: updatedCycles[updatedCycles.length - 1]?.cycleId,
      epId: inmate.establishmentId,
      event: 'SAIR_TRANSFERENCIA',
      docRef: guiaNumber
    });

    const movement = buildUnifiedMovementRecord({
      movementId: uniqueId('mov'),
      inmateId,
      inmateName: inmate.profile.fullName,
      matricula: inmate.profile.matricula,
      provinceId: inmate.provinceId,
      establishmentId: inmate.establishmentId,
      type: 'TRANSFERENCIA_DESPACHO',
      operationCategory: 'TRANSFERENCIA',
      legalBasis: `Transferência ${transferModality}: ${transfer.justification}`,
      originProvinceId: inmate.provinceId,
      originEstablishmentId: inmate.establishmentId,
      originPavilionId: inmate.pavilionId,
      originBlockId: inmate.blockId,
      originCellId: inmate.cellId,
      documentNumber: guiaNumber,
      authorityOrEscort: transfer.securityEscort,
      targetProvinceId: input.destinationProvinceId,
      targetEstablishmentId: destEst.establishmentId,
      destinationLabel: destEst.name,
      reserveOriginCell: false,
      timestamp: nowIso,
      startedAt: nowIso,
      operationStatus: 'EM_TRANSITO',
      transferModality,
      auditRefId: trfAuditEvt.eventId,
      registeredByUid: actor.user.uid,
      registeredByName: actor.user.profile.fullName,
      notes: transfer.justification
    });

    tx.set(inmateRef, cleanUndefined(updatedInmate));
    tx.set(db.collection('pnap_transfers').doc(transferId), cleanUndefined(transfer));
    tx.set(db.collection('pnap_releases').doc(releaseRecord.releaseId), cleanUndefined(releaseRecord));
    tx.set(db.collection('pnap_movements').doc(movement.movementId), cleanUndefined(movement));

    if (originEstSnap.exists) {
      const originEst = originEstSnap.data() as EstablishmentProfile;
      tx.set(
        originEstRef,
        cleanUndefined(vacateCellOnlyInEstablishment(originEst, inmateId, inmate.cellId))
      );
    }

    if (indexSnap.exists) {
      const idx = indexSnap.data() as NationalInmateIndexRecord;
      tx.set(
        indexRef,
        cleanUndefined(buildSyncedNationalIndexRecord(idx, updatedInmate, nowIso))
      );
    }

    if (lockRef && lockSnap && lockSnap.exists) {
      const lock = lockSnap.data() as IdentityLock;
      tx.set(lockRef, {
        ...lock,
        activeCustodyState: 'EM_TRANSITO_TRANSFERENCIA',
        lastUpdated: nowIso
      });
    }

    writeTxAuditLog(tx, db, trfAuditEvt);

    return { transfer, releaseRecord, movement, inmate: updatedInmate };
  });
}

/**
 * TRANSFERÊNCIA EM 6 AÇÕES — AÇÃO 5: CONFIRMAR RECEÇÃO (CHECK-IN NO DESTINO)
 * Transfere atomicamente o efetivo da unidade de origem (-1) para a unidade de destino (+1),
 * confere identidade/guia/espólio, liberta a cela de origem e ativa a vaga no destino.
 */
export async function receiveTransferTransactional(
  db: Firestore,
  actor: ActorContext,
  transferId: string,
  input: {
    targetPavilionId?: string;
    targetBlockId?: string;
    targetCellId?: string;
    checkInVerification?: TransferCheckInVerification;
    notes?: string;
    expectedVersion?: number;
  }
): Promise<{ transfer: TransferRecord; movement: MovementRecord; inmate: Inmate }> {
  if (input.checkInVerification) {
    if (
      !input.checkInVerification.identityVerified ||
      !input.checkInVerification.guiaMarchaChecked ||
      !input.checkInVerification.belongingsChecked ||
      input.checkInVerification.individualProcessChecked === false ||
      input.checkInVerification.accountBalanceVerified === false
    ) {
      throw new StateMachineError(
        400,
        'CHECKIN_VERIFICATION_INCOMPLETE',
        'Check-in exige conferência de Identidade, Guia de Marcha, Processo Individual, Espólio e Saldo do recluso.'
      );
    }
  }

  return db.runTransaction(async (tx) => {
    const trfRef = db.collection('pnap_transfers').doc(transferId);
    const trfSnap = await tx.get(trfRef);
    if (!trfSnap.exists) {
      throw new StateMachineError(404, 'TRANSFER_NOT_FOUND', 'Guia de transferência não encontrada.');
    }

    const transfer = trfSnap.data() as TransferRecord;
    if (transfer.status !== 'EM_TRANSITO' && transfer.stage !== 'DISPATCHED') {
      throw new StateMachineError(
        409,
        'TRANSFER_NOT_IN_TRANSIT',
        `Recepção recusada: guia ${transferId} está em estado ${transfer.status} (esperado EM_TRANSITO).`
      );
    }

    const sameProvince = transfer.originProvinceId === transfer.destinationProvinceId;
    const inmateRef = db.collection('pnap_inmates').doc(transfer.inmateId);
    const procsRef = inmateRef.collection('judicial_processes');
    const originEstRef = db.collection('pnap_establishments').doc(transfer.originEstablishmentId);
    const originStatsRef = db.collection('pnap_province_stats').doc(transfer.originProvinceId);
    const destEstRef = db.collection('pnap_establishments').doc(transfer.destinationEstablishmentId);
    const destStatsRef = db.collection('pnap_province_stats').doc(transfer.destinationProvinceId);
    const indexRef = db.collection('pnap_national_inmate_index').doc(transfer.inmateId);
    const openMovQuery = db
      .collection('pnap_movements')
      .where('inmateId', '==', transfer.inmateId)
      .where('type', '==', 'TRANSFERENCIA_DESPACHO')
      .where('operationStatus', '==', 'EM_TRANSITO');

    const [
      inmateSnap,
      procsSnap,
      originEstSnap,
      originStatsSnap,
      destEstSnap,
      destStatsSnap,
      indexSnap,
      openMovSnap
    ] = await Promise.all([
      tx.get(inmateRef),
      tx.get(procsRef),
      tx.get(originEstRef),
      tx.get(originStatsRef),
      tx.get(destEstRef),
      sameProvince ? Promise.resolve(null) : tx.get(destStatsRef),
      tx.get(indexRef),
      tx.get(openMovQuery)
    ]);

    if (!inmateSnap.exists) {
      throw new StateMachineError(404, 'INMATE_NOT_FOUND', 'FUR do recluso transferido não encontrada.');
    }
    if (!destEstSnap.exists) {
      throw new StateMachineError(
        404,
        'DESTINATION_ESTABLISHMENT_NOT_FOUND',
        'Estabelecimento de destino não encontrado.'
      );
    }

    const inmate = inmateSnap.data() as Inmate;
    const lockRef = inmate.identityLockKey
      ? db.collection('pnap_identity_locks').doc(inmate.identityLockKey)
      : null;
    const lockSnap = lockRef ? await tx.get(lockRef) : null;

    const currentVersion = assertExpectedVersion(inmate, input.expectedVersion, { required: true });
    const currentCustody = resolveEffectiveCustodyState(inmate);

    assertFurTransition(currentCustody, 'CONFIRMAR_RECEPCAO');

    const destEst = destEstSnap.data() as EstablishmentProfile;
    if (destEst.provisioningStatus !== 'HOMOLOGATED') {
      throw new StateMachineError(
        400,
        'DESTINATION_NOT_HOMOLOGATED',
        'Estabelecimento de destino não está HOMOLOGATED.'
      );
    }

    const allocated = allocateCellInEstablishment(destEst, {
      inmateId: inmate.inmateId,
      gender: inmate.profile.gender,
      dateOfBirth: inmate.profile.dateOfBirth,
      ageYears: inmate.profile.ageYearsAtEntry,
      legalStatus: inmate.consolidatedLegalStatus || inmate.legal.legalStatus,
      preferredPavilionId: input.targetPavilionId,
      preferredBlockId: input.targetBlockId,
      preferredCellId: input.targetCellId
    });

    const nowIso = new Date().toISOString();
    const nextVersion = currentVersion + 1;
    const checkInVerification: TransferCheckInVerification = input.checkInVerification || {
      identityVerified: true,
      guiaMarchaChecked: true,
      belongingsChecked: true
    };

    const updatedTransfer: TransferRecord = {
      ...transfer,
      status: 'CONCLUIDO',
      stage: 'RECEIVED',
      receivedAt: nowIso,
      receivedBy: actor.user.profile.fullName,
      receivedByUid: actor.user.uid,
      checkInVerification,
      targetPavilionId: allocated.pavilionId,
      targetBlockId: allocated.blockId,
      targetCellId: allocated.cellId
    };

    const priorCycles = ensureLegacyCyclesSeeded(inmate);
    const procNums = procsSnap.docs
      .map((d) => (d.data() as JudicialProcess).processNumber)
      .filter(Boolean);
    const receptionCycle: AdmissionCycle = {
      cycleId: uniqueId('cyc'),
      cycleNumber: priorCycles.length + 1,
      entryReason: 'TRANSFERENCIA_RECEPCAO',
      entryDate: nowIso.split('T')[0],
      provinceId: transfer.destinationProvinceId,
      establishmentId: destEst.establishmentId,
      processNumbers: procNums.length > 0 ? procNums : [inmate.admission.processNumber],
      notes: `Recepção guia ${transfer.guiaMarchaNumber || transfer.transferId} (origem: ${transfer.originProvinceId.toUpperCase()} / ${transfer.originEstablishmentId})`,
      status: 'ATIVO',
      registeredBy: actor.user.profile.fullName
    };

    const updatedInmate: Inmate = {
      ...inmate,
      provinceId: transfer.destinationProvinceId,
      establishmentId: destEst.establishmentId,
      pavilionId: allocated.pavilionId,
      blockId: allocated.blockId,
      cellId: allocated.cellId,
      admission: {
        ...inmate.admission,
        allocationType: allocated.allocationType,
        pendingDefinitiveCell: allocated.pendingDefinitiveCell,
        physicalLocationLabel: allocated.physicalLocationLabel
      },
      currentStatus: 'ATIVO',
      custodyState: 'ATIVO_NA_UNIDADE',
      pendingTransferId: undefined,
      admissionCycles: [...priorCycles, receptionCycle],
      version: nextVersion,
      lastMovementAt: nowIso,
      updatedAt: nowIso,
      updatedBy: actor.user.profile.fullName
    };
    delete updatedInmate.pendingTransferId;

    const trfRecvAuditId = uniqueId('evt');
    const movement = buildUnifiedMovementRecord({
      movementId: uniqueId('mov'),
      inmateId: inmate.inmateId,
      inmateName: inmate.profile.fullName,
      matricula: inmate.profile.matricula,
      provinceId: transfer.destinationProvinceId,
      establishmentId: destEst.establishmentId,
      type: 'TRANSFERENCIA_RECEPCAO',
      operationCategory: 'RETORNO_REGULARIZACAO',
      legalBasis: `Recepção de Transferência (${transfer.transferModality || 'DEFINITIVA'}): ${transfer.justification}`,
      originProvinceId: transfer.originProvinceId,
      originEstablishmentId: transfer.originEstablishmentId,
      originCellId: inmate.cellId,
      documentNumber: transfer.guiaMarchaNumber || transfer.transferId,
      authorityOrEscort: transfer.securityEscort,
      destinationLabel: `${destEst.name} · ${allocated.physicalLocationLabel}`,
      targetProvinceId: transfer.destinationProvinceId,
      targetEstablishmentId: destEst.establishmentId,
      targetPavilionId: allocated.pavilionId,
      targetBlockId: allocated.blockId,
      targetCellId: allocated.cellId,
      reserveOriginCell: false,
      timestamp: nowIso,
      startedAt: transfer.physicalExitAt || transfer.dispatchedAt || nowIso,
      completedAt: nowIso,
      operationStatus: 'CONCLUIDA',
      receptionConfirmedAt: nowIso,
      receptionConfirmedByUid: actor.user.uid,
      receptionConfirmedByName: actor.user.profile.fullName,
      transferModality: transfer.transferModality,
      auditRefId: trfRecvAuditId,
      registeredByUid: actor.user.uid,
      registeredByName: actor.user.profile.fullName,
      notes:
        input.notes?.trim() ||
        checkInVerification.belongingsNotes?.trim() ||
        undefined
    });

    // Fechar registo(s) de movimento EM_TRANSITO na origem
    openMovSnap.docs.forEach((docSnap) => {
      const m = docSnap.data() as MovementRecord;
      tx.set(docSnap.ref, {
        ...m,
        operationStatus: 'CONCLUIDA',
        completedAt: nowIso,
        receptionConfirmedAt: nowIso,
        receptionConfirmedByUid: actor.user.uid,
        receptionConfirmedByName: actor.user.profile.fullName
      });
    });

    // Sincronizar provinceId/establishmentId nos processos judiciais da FUR para manter isolamento provincial
    procsSnap.docs.forEach((docSnap) => {
      const p = docSnap.data() as JudicialProcess;
      tx.set(procsRef.doc(docSnap.id), {
        ...p,
        provinceId: transfer.destinationProvinceId,
        establishmentId: destEst.establishmentId
      });
    });

    tx.set(trfRef, cleanUndefined(updatedTransfer));
    tx.set(inmateRef, cleanUndefined(updatedInmate));
    tx.set(db.collection('pnap_movements').doc(movement.movementId), cleanUndefined(movement));

    // Baixa de efetivo na origem (cela já libertada na Portaria, salvo transferências legadas com reserveOriginCell: true) + entrada no destino
    const legacyReservedCell = openMovSnap.docs.some(
      (docSnap) => (docSnap.data() as MovementRecord).reserveOriginCell === true
    );
    if (originEstSnap.exists) {
      const originEst = originEstSnap.data() as EstablishmentProfile;
      const vacatedIfLegacy = vacateCellOnlyInEstablishment(
        originEst,
        inmate.inmateId,
        legacyReservedCell ? inmate.cellId : undefined
      );
      tx.set(originEstRef, cleanUndefined(decrementEstablishmentActiveCountOnly(vacatedIfLegacy)));
    }
    tx.set(destEstRef, allocated.updatedEst);

    if (!sameProvince) {
      const prevOriginStats = originStatsSnap.exists
        ? (originStatsSnap.data() as ProvinceStatistics)
        : emptyStats(transfer.originProvinceId);
      const effectiveTransferLegalStatus = resolveEffectiveLegalStatusForStats(inmate);
      tx.set(
        originStatsRef,
        buildUpdatedProvinceStatsOnDelta(
          prevOriginStats,
          -1,
          effectiveTransferLegalStatus,
          inmate.profile.gender
        )
      );

      const prevDestStats =
        destStatsSnap && destStatsSnap.exists
          ? (destStatsSnap.data() as ProvinceStatistics)
          : emptyStats(transfer.destinationProvinceId);
      tx.set(
        destStatsRef,
        buildUpdatedProvinceStatsOnDelta(
          prevDestStats,
          1,
          effectiveTransferLegalStatus,
          inmate.profile.gender
        )
      );
    }

    if (indexSnap.exists) {
      tx.set(
        indexRef,
        cleanUndefined(
          buildBuiltNationalIndexRecord(updatedInmate, destEst.name, allocated.cellCode, nowIso)
        )
      );
    }

    if (lockRef && lockSnap && lockSnap.exists) {
      const lock = lockSnap.data() as IdentityLock;
      tx.set(lockRef, {
        ...lock,
        activeCustodyState: 'ATIVO_NA_UNIDADE',
        lastUpdated: nowIso
      });
    }

    writeTxAuditLog(
      tx,
      db,
      buildAuditRecord(actor, {
        action: 'TRANSFER_RECEIVED_DESTINATION',
        targetResource: `pnap/transfers/${transferId}`,
        details: `Check-in Confirmado no Destino: ${inmate.profile.fullName} baixado da origem (${transfer.originEstablishmentId}) e integrado em ${destEst.name} (${transfer.destinationProvinceId.toUpperCase()}) · Cela ${allocated.cellCode}.`,
        previousState: 'EM_TRANSITO_TRANSFERENCIA',
        newState: 'ATIVO_NA_UNIDADE',
        expectedVersion: currentVersion,
        resultingVersion: nextVersion,
        furId: inmate.inmateId,
        internamentoId: receptionCycle.cycleId,
        epId: destEst.establishmentId,
        event: 'CONFIRMAR_RECEPCAO',
        docRef: transfer.guiaMarchaNumber || transfer.transferId
      })
    );

    return { transfer: updatedTransfer, movement, inmate: updatedInmate };
  });
}

/**
 * TRANSFERÊNCIA EM 6 AÇÕES — AÇÃO 6: REGISTAR OCORRÊNCIA / AUTO DE NOTÍCIA DE PERCURSO
 */
export async function registerTransferIncidentTransactional(
  db: Firestore,
  actor: ActorContext,
  transferId: string,
  input: {
    type: TransferRouteIncident['type'];
    severity: TransferRouteIncident['severity'];
    location?: string;
    description: string;
    actionsTaken: string;
  }
): Promise<{ transfer: TransferRecord; incident: TransferRouteIncident; inmate?: Inmate }> {
  if (!input.description?.trim() || !input.actionsTaken?.trim()) {
    throw new StateMachineError(
      400,
      'INVALID_ROUTE_INCIDENT',
      'Descrição da ocorrência e medidas tomadas são obrigatórias para o Auto de Notícia.'
    );
  }

  return db.runTransaction(async (tx) => {
    const trfRef = db.collection('pnap_transfers').doc(transferId);
    const trfSnap = await tx.get(trfRef);
    if (!trfSnap.exists) {
      throw new StateMachineError(404, 'TRANSFER_NOT_FOUND', 'Transferência não encontrada.');
    }

    const transfer = trfSnap.data() as TransferRecord;
    const inmateRef = db.collection('pnap_inmates').doc(transfer.inmateId);
    const inmateSnap = await tx.get(inmateRef);
    const nowIso = new Date().toISOString();

    const incident: TransferRouteIncident = {
      incidentId: uniqueId('inc-trf'),
      date: nowIso,
      type: input.type || 'OUTRO',
      severity: input.severity || 'MEDIA',
      ...(input.location?.trim() ? { location: input.location.trim() } : {}),
      description: input.description.trim(),
      actionsTaken: input.actionsTaken.trim(),
      reportedByUid: actor.user.uid,
      reportedByName: actor.user.profile.fullName,
      reportedByRole: actor.user.assignments.role
    };

    const existingIncidents = Array.isArray(transfer.routeIncidents) ? transfer.routeIncidents : [];
    const updatedTransfer: TransferRecord = {
      ...transfer,
      routeIncidents: [incident, ...existingIncidents]
    };
    tx.set(trfRef, cleanUndefined(updatedTransfer));

    let updatedInmate: Inmate | undefined;
    if (inmateSnap.exists) {
      const inm = inmateSnap.data() as Inmate;
      const inmIncidents = Array.isArray(inm.incidents) ? inm.incidents : [];
      const mappedType = input.type === 'TENTATIVA_FUGA' ? 'TENTATIVA_FUGA' : 'OUTRO';
      updatedInmate = {
        ...inm,
        incidents: [
          {
            incidentId: incident.incidentId,
            date: nowIso.split('T')[0],
            type: mappedType,
            severity: incident.severity,
            description: `[Percurso Transferência ${transfer.guiaMarchaNumber || transferId}${incident.location ? ` · ${incident.location}` : ''}] ${incident.description}`,
            actionsTaken: incident.actionsTaken,
            reportedBy: `${actor.user.profile.fullName} (${actor.user.assignments.role})`,
            source: 'INTERNO'
          },
          ...inmIncidents
        ],
        updatedAt: nowIso,
        updatedBy: actor.user.profile.fullName
      };
      tx.set(inmateRef, cleanUndefined(updatedInmate));
    }

    writeTxAuditLog(
      tx,
      db,
      buildAuditRecord(actor, {
        action: 'TRANSFER_ROUTE_INCIDENT',
        targetResource: `pnap/transfers/${transferId}`,
        details: `Auto de Notícia [${incident.type} / ${incident.severity}] registado na transferência ${transferId}: ${incident.description}`
      })
    );

    return { transfer: updatedTransfer, incident, inmate: updatedInmate };
  });
}

/**
 * 5. RECAPTURA DE RECLUSO EVADIDO EM QUALQUER DAS 21 PROVÍNCIAS (Cenário #5 & Regra #5)
 * Restaura a mesma FUR/matrícula preservando todo o histórico criminal, disciplinar e processos.
 */
export async function recaptureInmateTransactional(
  db: Firestore,
  actor: ActorContext,
  inmateId: string,
  input: {
    provinceId: ProvinceId;
    establishmentId: string;
    pavilionId?: string;
    blockId?: string;
    cellId?: string;
    documentNumber: string;
    authorityOrEscort: string;
    identityValidated?: boolean;
    notes?: string;
    recaptureData?: Partial<RecaptureStructuredPayload>;
    newProcess?: {
      processNumber: string;
      courtName: string;
      crimeCategory: string;
      penalCodeArticle?: string;
      legalStatus?: Exclude<LegalStatus, 'EXTINTO'>;
      preventiveWarrantRef?: string;
    };
    expectedVersion?: number;
  }
): Promise<{
  inmate: Inmate;
  movement: MovementRecord;
  liquidation: SentenceLiquidationRecalculation;
  documents: RecaptureDocumentsBundle;
}> {
  if (!isValidProvinceId(input.provinceId) || !input.establishmentId?.trim()) {
    throw new StateMachineError(
      400,
      'INVALID_RECAPTURE_DATA',
      'Província e estabelecimento de recolha são obrigatórios.'
    );
  }

  return db.runTransaction(async (tx) => {
    const inmateRef = db.collection('pnap_inmates').doc(inmateId);
    const procsRef = inmateRef.collection('judicial_processes');
    const estRef = db.collection('pnap_establishments').doc(input.establishmentId.trim());
    const statsRef = db.collection('pnap_province_stats').doc(input.provinceId);
    const indexRef = db.collection('pnap_national_inmate_index').doc(inmateId);

    const [inmateSnap, procsSnap, estSnap, statsSnap, indexSnap] = await Promise.all([
      tx.get(inmateRef),
      tx.get(procsRef),
      tx.get(estRef),
      tx.get(statsRef),
      tx.get(indexRef)
    ]);

    if (!inmateSnap.exists) {
      throw new StateMachineError(404, 'INMATE_NOT_FOUND', 'Ficha Única do recluso não encontrada.');
    }
    if (!estSnap.exists) {
      throw new StateMachineError(
        404,
        'ESTABLISHMENT_NOT_FOUND',
        'Estabelecimento de recolha não encontrado.'
      );
    }

    const inmate = inmateSnap.data() as Inmate;
    const lockRef = inmate.identityLockKey
      ? db.collection('pnap_identity_locks').doc(inmate.identityLockKey)
      : null;
    const originEstRef =
      inmate.establishmentId && inmate.establishmentId !== input.establishmentId.trim()
        ? db.collection('pnap_establishments').doc(inmate.establishmentId)
        : null;

    const [lockSnap, originEstSnap] = await Promise.all([
      lockRef ? tx.get(lockRef) : Promise.resolve(null),
      originEstRef ? tx.get(originEstRef) : Promise.resolve(null)
    ]);

    const currentVersion = assertExpectedVersion(inmate, input.expectedVersion, { required: true });
    const currentCustody = resolveEffectiveCustodyState(inmate);

    if (currentCustody === 'FALECIDO' || inmate.isTerminalClosure) {
      throw new StateMachineError(
        409,
        'INMATE_TERMINAL_DECEASED',
        `FUR ${inmate.profile.matricula} possui ÓBITO confirmado. Operação bloqueada.`
      );
    }

    assertFurTransition(currentCustody, 'CAPTURAR_REINGRESSAR');

    const est = estSnap.data() as EstablishmentProfile;
    if (est.provinceId !== input.provinceId || est.provisioningStatus !== 'HOMOLOGATED') {
      throw new StateMachineError(
        400,
        'ESTABLISHMENT_NOT_HOMOLOGATED',
        'Estabelecimento de recolha deve pertencer à província indicada e estar HOMOLOGATED.'
      );
    }

    const nowIso = new Date().toISOString();
    const todayIso = nowIso.split('T')[0];
    const isTransferReentry =
      est.establishmentId !== inmate.establishmentId || input.provinceId !== inmate.provinceId;

    const rawRecap = input.recaptureData || {};
    const committedNewCrime = Boolean(
      rawRecap.committedNewCrime || input.newProcess?.processNumber?.trim()
    );
    const structuredPayload: RecaptureStructuredPayload = {
      reentryMode: rawRecap.reentryMode || 'CAPTURA_FORCA',
      capturedAt: (rawRecap.capturedAt || nowIso).trim(),
      captureProvince: (rawRecap.captureProvince || input.provinceId).trim(),
      captureMunicipality: (rawRecap.captureMunicipality || '').trim(),
      capturingOrgan: rawRecap.capturingOrgan || 'SERVICOS_PRISIONAIS',
      escortOfficer: (rawRecap.escortOfficer || input.authorityOrEscort || '').trim(),
      documentNumber: (rawRecap.documentNumber || input.documentNumber || '').trim(),
      attachmentRef: (rawRecap.attachmentRef || '').trim(),
      committedNewCrime,
      ...(committedNewCrime
        ? {
            newCrimeProcessNumber: (
              rawRecap.newCrimeProcessNumber ||
              input.newProcess?.processNumber ||
              ''
            ).trim(),
            newCrimeCourt: (rawRecap.newCrimeCourt || input.newProcess?.courtName || '').trim(),
            newCrimeCategory: (
              rawRecap.newCrimeCategory ||
              input.newProcess?.crimeCategory ||
              ''
            ).trim(),
            newCrimePreventiveWarrantRef: (
              rawRecap.newCrimePreventiveWarrantRef ||
              input.newProcess?.preventiveWarrantRef ||
              ''
            ).trim()
          }
        : {}),
      isTransferReentry,
      originEscapeEstablishmentId: inmate.establishmentId,
      personalSearchCompleted: Boolean(rawRecap.personalSearchCompleted),
      seizedPropertySummary: (rawRecap.seizedPropertySummary || '').trim(),
      medicalExamCompleted: Boolean(rawRecap.medicalExamCompleted),
      injuriesDetected: Boolean(rawRecap.injuriesDetected),
      medicalFindings: (rawRecap.medicalFindings || '').trim(),
      medicalReportNumber: (rawRecap.medicalReportNumber || '').trim(),
      disciplinaryCaseRef: (
        rawRecap.disciplinaryCaseRef || `PD-EVA-${nowIso.slice(0, 4)}-${String(Date.now()).slice(-4)}`
      ).trim(),
      regimePlaced:
        rawRecap.regimePlaced === 'FECHADO' ? 'FECHADO' : 'OBSERVACAO_SEGURANCA',
      licenseBlockedUntilCouncilDecision: Boolean(rawRecap.licenseBlockedUntilCouncilDecision)
    };

    const validation = validateRecapturePayload(
      inmate,
      input.provinceId,
      est.establishmentId,
      {
        ...structuredPayload,
        identityValidated: input.identityValidated
      }
    );
    if (!validation.valid) {
      throw new StateMachineError(400, 'INVALID_RECAPTURE_DATA', validation.errors[0], {
        errors: validation.errors
      });
    }

    const allocated = allocateCellInEstablishment(est, {
      inmateId,
      gender: inmate.profile.gender,
      legalStatus: inmate.consolidatedLegalStatus || inmate.legal.legalStatus,
      preferredPavilionId: input.pavilionId,
      preferredBlockId: input.blockId,
      preferredCellId: input.cellId
    });

    const nextVersion = currentVersion + 1;
    let syncedProcs: JudicialProcess[] = procsSnap.docs.map((docSnap) => ({
      ...(docSnap.data() as JudicialProcess),
      provinceId: input.provinceId,
      establishmentId: est.establishmentId
    }));

    const cycleId = uniqueId('cyc');
    if (structuredPayload.committedNewCrime && structuredPayload.newCrimeProcessNumber) {
      syncedProcs.push({
        processId: uniqueId('proc'),
        inmateId,
        provinceId: input.provinceId,
        establishmentId: est.establishmentId,
        processNumber: structuredPayload.newCrimeProcessNumber,
        courtName: structuredPayload.newCrimeCourt || 'Tribunal da Comarca',
        crimeCategory: structuredPayload.newCrimeCategory || 'Crime Conexo durante Evasão',
        penalCodeArticle: input.newProcess?.penalCodeArticle?.trim() || 'Evasão / Crime Conexo',
        legalStatus: 'PREVENTIVO',
        totalSentenceYears: 0,
        totalSentenceMonths: 0,
        startDate: todayIso,
        isActive: true,
        cycleId,
        updatedAt: nowIso,
        updatedBy: actor.user.profile.fullName
      });
    }

    const escapeDateIso = resolveEscapeDateForInmate(inmate);
    const liquidation = calculatePenaltyLiquidationOnRecapture(
      inmate,
      syncedProcs,
      escapeDateIso,
      structuredPayload.capturedAt,
      actor.user.profile.fullName
    );

    const captureDateOnly = normalizeIsoDateOnly(structuredPayload.capturedAt);
    syncedProcs = syncedProcs.map((p) => {
      if (!p.isActive) return p;
      const isCond = p.legalStatus === 'CONDENADO' || p.legalStatus === 'TRANSITO_EM_JULGADO';
      const restoredPhase: ProcessPhaseStatus = isCond
        ? 'CONDENADO_ATIVO'
        : p.legalStatus === 'RECORRENTE'
        ? 'PREVENTIVO_RECURSO'
        : 'PREVENTIVO_INSTRUCAO';
      const prevEscapeIntervals = [...(p.escapeIntervals || [])];
      if (liquidation.daysInEscape > 0) {
        prevEscapeIntervals.push({ escapeDate: escapeDateIso, captureDate: captureDateOnly });
      }
      const nextDiasFuga =
        Math.max(0, Math.floor(Number(p.diasFuga) || 0)) + liquidation.daysInEscape;
      return {
        ...p,
        ...(p.processPhaseStatus === 'SUSPENSO_EVASAO'
          ? { processPhaseStatus: restoredPhase }
          : {}),
        escapePausedAt: undefined,
        ...(nextDiasFuga > 0 ? { diasFuga: nextDiasFuga } : {}),
        ...(prevEscapeIntervals.length > 0 ? { escapeIntervals: prevEscapeIntervals } : {}),
        ...(isCond
          ? {
              regime: 'FECHADO' as const,
              ...(liquidation.newQuarterDate ? { quarterSentenceDate: liquidation.newQuarterDate } : {}),
              ...(liquidation.newEndDate ? { endOfSentenceDate: liquidation.newEndDate } : {}),
              ...(liquidation.newHalfDate ? { eligibleParoleDate: liquidation.newHalfDate } : {}),
              ...(liquidation.newTwoThirdsDate ? { twoThirdsDate: liquidation.newTwoThirdsDate } : {})
            }
          : {}),
        updatedAt: nowIso,
        updatedBy: actor.user.profile.fullName
      };
    });

    const consolidation = consolidateLegalStatus(syncedProcs, inmate.legal.legalStatus);
    const resolvedLegalStatus: Exclude<LegalStatus, 'EXTINTO'> =
      consolidation.consolidatedLegalStatus === 'EXTINTO'
        ? inmate.legal.legalStatus
        : consolidation.consolidatedLegalStatus;

    const priorCycles = closeOpenAdmissionCycles(
      ensureLegacyCyclesSeeded(inmate),
      'EVASAO',
      inmate.lastExitDate || todayIso,
      inmate.lastExitDocumentNumber || 'EVASAO',
      'ENCERRADO'
    );

    const recaptureCycle: AdmissionCycle = {
      cycleId,
      cycleNumber: priorCycles.length + 1,
      entryReason: 'RECAPTURA_EVASAO',
      entryDate: todayIso,
      provinceId: input.provinceId,
      establishmentId: est.establishmentId,
      processNumbers: syncedProcs.filter((p) => p.isActive).map((p) => p.processNumber),
      notes: `${structuredPayload.reentryMode === 'APRESENTACAO_VOLUNTARIA' ? 'Apresentação voluntária' : 'Captura'} (${structuredPayload.documentNumber}) · ${liquidation.daysInEscape}d descontados${isTransferReentry ? ' · Reingresso c/ Transferência Automática' : ''}`,
      status: 'ATIVO',
      registeredBy: actor.user.profile.fullName
    };

    const escapeIncident = {
      incidentId: uniqueId('inc'),
      date: todayIso,
      type: 'TENTATIVA_FUGA' as const,
      severity: 'CRITICA' as const,
      description: `Reingresso pós-evasão [${structuredPayload.reentryMode}] (${structuredPayload.documentNumber}) em ${est.name} (${input.provinceId.toUpperCase()}). Desconto penal: +${liquidation.daysInEscape} dia(s).`,
      actionsTaken: `Mesma FUR reativada · Cela ${allocated.cellCode} · Regime FECHADO / Observação de Segurança · PD ${structuredPayload.disciplinaryCaseRef}.`,
      reportedBy: actor.user.profile.fullName,
      source: 'INTERNO' as const
    };

    const banUntil = addDaysToIsoDate(todayIso, 180);
    const nextPendingDisciplinaryCases = [
      {
        caseId: structuredPayload.disciplinaryCaseRef,
        openedAt: nowIso,
        category: 'EVASAO_GRAVE' as const,
        status: 'PENDENTE_INSTRUCAO' as const,
        description: `Falta grave por evasão (Art. 171.º–175.º NEP) · Reingresso em ${todayIso} (${structuredPayload.documentNumber}).`,
        openedBy: actor.user.profile.fullName
      },
      ...(inmate.disciplinary?.pendingCases || [])
    ];

    const originEstName =
      originEstSnap && originEstSnap.exists
        ? ((originEstSnap.data() as EstablishmentProfile).name || inmate.establishmentId)
        : inmate.establishmentId === est.establishmentId
        ? est.name
        : inmate.establishmentId;

    const draftUpdatedInmate: Inmate = {
      ...inmate,
      provinceId: input.provinceId,
      establishmentId: est.establishmentId,
      pavilionId: allocated.pavilionId,
      blockId: allocated.blockId,
      cellId: allocated.cellId,
      admission: {
        ...inmate.admission,
        penalRegime: 'FECHADO',
        securityObservationHold: true,
        pendingRegimeReviewAfterEscape: true,
        ...(liquidation.newQuarterDate ? { penaltyQuarterDate: liquidation.newQuarterDate } : {}),
        ...(liquidation.newHalfDate ? { penaltyHalfDate: liquidation.newHalfDate } : {}),
        ...(liquidation.newTwoThirdsDate ? { penaltyTwoThirdsDate: liquidation.newTwoThirdsDate } : {}),
        allocationType: allocated.allocationType,
        pendingDefinitiveCell: allocated.pendingDefinitiveCell,
        physicalLocationLabel: allocated.physicalLocationLabel
      },
      currentStatus: 'ATIVO',
      custodyState: 'ATIVO_NA_UNIDADE',
      consolidatedLegalStatus: consolidation.consolidatedLegalStatus,
      activeProcessesCount: consolidation.activeProcessesCount,
      legal: {
        ...inmate.legal,
        legalStatus: resolvedLegalStatus,
        ...(liquidation.newHalfDate ? { eligibleParoleDate: liquidation.newHalfDate } : {}),
        ...(liquidation.newTwoThirdsDate ? { twoThirdsDate: liquidation.newTwoThirdsDate } : {}),
        ...(liquidation.newEndDate ? { endOfSentenceDate: liquidation.newEndDate } : {}),
        lastLiquidation: liquidation
      },
      disciplinary: {
        infractionsCount: (inmate.disciplinary?.infractionsCount || 0) + 1,
        lastInfractionDate: todayIso,
        activeSanction: `Processo Disciplinar Grave Pós-Evasão (${structuredPayload.disciplinaryCaseRef})`,
        visitsBlockedUntil: inmate.disciplinary?.visitsBlockedUntil,
        pendingCases: nextPendingDisciplinaryCases,
        sanctionHistory: inmate.disciplinary?.sanctionHistory || []
      },
      postEscapeLicenseBlockedUntilCouncil: true,
      licenseRevocationBanUntil: banUntil,
      licenseRevocationBanReason:
        'Suspensão automática pós-evasão até deliberação do Conselho Técnico (Art. 75.º/76.º Lei n.º 8/08).',
      lastLiquidation: liquidation,
      lastRecaptureData: structuredPayload,
      admissionCycles: [...priorCycles, recaptureCycle],
      incidents: [escapeIncident, ...(inmate.incidents || [])],
      version: nextVersion,
      lastMovementAt: nowIso,
      updatedAt: nowIso,
      updatedBy: actor.user.profile.fullName
    };

    const documents = buildRecaptureOfficialDocuments(
      draftUpdatedInmate,
      est.name,
      input.provinceId.toUpperCase(),
      originEstName,
      inmate.provinceId.toUpperCase(),
      structuredPayload,
      liquidation
    );

    const updatedInmate: Inmate = {
      ...draftUpdatedInmate,
      lastRecaptureDocuments: documents
    };

    const recapAuditEvt = buildAuditRecord(actor, {
      action: 'INMATE_RECAPTURED',
      targetResource: `pnap/provinces/${input.provinceId}/establishments/${est.establishmentId}/inmates/${inmateId}`,
      details: `RECAPTURA [${structuredPayload.reentryMode}] sobre mesma FUR (${inmate.profile.matricula}): ${inmate.profile.fullName} em ${est.name} (${input.provinceId.toUpperCase()}) · Cela ${allocated.cellCode} · +${liquidation.daysInEscape}d descontados · Auto ${structuredPayload.documentNumber}.`,
      previousState: 'EVADIDO',
      newState: 'ATIVO_NA_UNIDADE',
      expectedVersion: currentVersion,
      resultingVersion: nextVersion,
      furId: inmateId,
      internamentoId: recaptureCycle.cycleId,
      epId: est.establishmentId,
      event: 'CAPTURAR_REINGRESSAR',
      docRef: structuredPayload.documentNumber
    });

    const movement: MovementRecord = {
      ...buildUnifiedMovementRecord({
        movementId: uniqueId('mov'),
        inmateId,
        inmateName: inmate.profile.fullName,
        matricula: inmate.profile.matricula,
        provinceId: input.provinceId,
        establishmentId: est.establishmentId,
        type: 'RECAPTURA',
        operationCategory: 'RETORNO_REGULARIZACAO',
        legalBasis: isTransferReentry
          ? 'Recaptura Pós-Evasão com Transferência Automática (Art. 24.º/76.º Lei 8/08)'
          : 'Recaptura Pós-Evasão (Art. 24.º/76.º Lei 8/08)',
        originProvinceId: inmate.provinceId,
        originEstablishmentId: inmate.establishmentId,
        documentNumber: structuredPayload.documentNumber,
        authorityOrEscort: structuredPayload.escortOfficer,
        destinationLabel: `${est.name} · ${allocated.physicalLocationLabel}`,
        targetProvinceId: input.provinceId,
        targetEstablishmentId: est.establishmentId,
        targetPavilionId: allocated.pavilionId,
        targetBlockId: allocated.blockId,
        targetCellId: allocated.cellId,
        reserveOriginCell: false,
        timestamp: nowIso,
        startedAt: nowIso,
        completedAt: nowIso,
        operationStatus: 'CONCLUIDA',
        receptionConfirmedAt: nowIso,
        receptionConfirmedByUid: actor.user.uid,
        receptionConfirmedByName: actor.user.profile.fullName,
        auditRefId: recapAuditEvt.eventId,
        registeredByUid: actor.user.uid,
        registeredByName: actor.user.profile.fullName,
        notes: input.notes ? String(input.notes).trim() : undefined
      }),
      recaptureData: structuredPayload,
      liquidation,
      recaptureDocuments: documents
    };

    for (const p of syncedProcs) {
      tx.set(procsRef.doc(p.processId), cleanUndefined(p));
    }

    tx.set(inmateRef, cleanUndefined(updatedInmate));
    tx.set(db.collection('pnap_movements').doc(movement.movementId), cleanUndefined(movement));
    tx.set(estRef, cleanUndefined(allocated.updatedEst));

    const prevStats = statsSnap.exists
      ? (statsSnap.data() as ProvinceStatistics)
      : emptyStats(input.provinceId);
    tx.set(
      statsRef,
      buildUpdatedProvinceStatsOnDelta(
        prevStats,
        1,
        resolveEffectiveLegalStatusForStats(updatedInmate),
        inmate.profile.gender
      )
    );

    if (indexSnap.exists) {
      tx.set(
        indexRef,
        cleanUndefined(
          buildBuiltNationalIndexRecord(updatedInmate, est.name, allocated.cellCode, nowIso)
        )
      );
    }

    if (lockRef && lockSnap && lockSnap.exists) {
      const lock = lockSnap.data() as IdentityLock;
      tx.set(lockRef, {
        ...lock,
        activeCustodyState: 'ATIVO_NA_UNIDADE',
        lastUpdated: nowIso
      });
    }

    writeTxAuditLog(tx, db, recapAuditEvt);

    return { inmate: updatedInmate, movement, liquidation, documents };
  });
}

/**
 * 5B. PASSE EXTRAPENAL — MARCAÇÃO DE NÃO REGRESSO (ATRASO_LICENCA / JANELA DE TOLERÂNCIA)
 * Mantém cela física reservada e efetivo no EP (Alerta) até conversão formal em EVADIDO.
 */
export async function flagExtrapenalPassOverdueTransactional(
  db: Firestore,
  actor: ActorContext,
  inmateId: string,
  input: { notes?: string; expectedVersion?: number } = {}
): Promise<{ inmate: Inmate; movement: MovementRecord }> {
  return db.runTransaction(async (tx) => {
    const inmateRef = db.collection('pnap_inmates').doc(inmateId);
    const indexRef = db.collection('pnap_national_inmate_index').doc(inmateId);
    const [inmateSnap, indexSnap] = await Promise.all([tx.get(inmateRef), tx.get(indexRef)]);

    if (!inmateSnap.exists) {
      throw new StateMachineError(404, 'INMATE_NOT_FOUND', 'Ficha Única do recluso não encontrada.');
    }

    const inmate = inmateSnap.data() as Inmate;
    const perm = canManageLicenseOverdueOrRevoke(
      actor.user,
      inmate.provinceId,
      inmate.establishmentId
    );
    if (!perm.allowed) {
      throw new StateMachineError(403, 'FORBIDDEN_OVERDUE_FLAG', perm.reason);
    }

    const currentVersion = assertExpectedVersion(inmate, input.expectedVersion, { required: true });
    const currentCustody = resolveEffectiveCustodyState(inmate);

    assertFurTransition(currentCustody, 'CRON_EXPIRAR_LICENCA');

    const lockRef = inmate.identityLockKey
      ? db.collection('pnap_identity_locks').doc(inmate.identityLockKey)
      : null;
    const lockSnap = lockRef ? await tx.get(lockRef) : null;

    const nowIso = new Date().toISOString();
    const nextVersion = currentVersion + 1;

    const updatedPass: ExtrapenalPassInfo = {
      ...(inmate.activePass || {
        passId: uniqueId('pass'),
        documentNumber: inmate.lastExitDocumentNumber || 'PASSE',
        authorizedBy: 'Direção',
        issuedAt: inmate.lastExitDate || nowIso.split('T')[0],
        returnDueAt: nowIso.split('T')[0],
        originProvinceId: inmate.provinceId,
        originEstablishmentId: inmate.establishmentId,
        reservedCellId: inmate.cellId,
        status: 'ATRASADO_NAO_RETORNADO'
      }),
      status: 'ATRASADO_NAO_RETORNADO',
      workflowStatus: 'EM_ATRASO',
      overdueFlaggedAt: nowIso,
      overdueFlaggedBy: actor.user.profile.fullName
    };

    const updatedHistory = (inmate.exitLicenseHistory || []).map((item) =>
      item.passId === updatedPass.passId ? { ...item, status: 'EM_ATRASO' as const } : item
    );

    const updatedInmate: Inmate = {
      ...inmate,
      currentStatus: 'ATIVO',
      custodyState: 'NAO_RETORNADO_PASSE',
      activePass: updatedPass,
      ...(updatedHistory.length > 0 ? { exitLicenseHistory: updatedHistory } : {}),
      version: nextVersion,
      lastMovementAt: nowIso,
      updatedAt: nowIso,
      updatedBy: actor.user.profile.fullName
    };

    const seededCycles = ensureLegacyCyclesSeeded(inmate);
    const overdueAuditEvt = buildAuditRecord(actor, {
      action: 'EXTRAPENAL_PASS_OVERDUE_FLAGGED',
      targetResource: `pnap/provinces/${inmate.provinceId}/establishments/${inmate.establishmentId}/inmates/${inmateId}`,
      details: `Passe extrapenal ${updatedPass.documentNumber} vencido: ${inmate.profile.fullName} marcado como NAO_RETORNADO_PASSE (ATRASO_LICENCA). Cela reservada e efetivo mantidos durante janela de tolerância.`,
      previousState: 'EM_PASSE_EXTRAPENAL',
      newState: 'NAO_RETORNADO_PASSE',
      expectedVersion: currentVersion,
      resultingVersion: nextVersion,
      furId: inmateId,
      internamentoId: seededCycles[seededCycles.length - 1]?.cycleId,
      epId: inmate.establishmentId,
      event: 'CRON_EXPIRAR_LICENCA',
      docRef: updatedPass.guideNumber || updatedPass.documentNumber
    });

    const movement = buildUnifiedMovementRecord({
      movementId: uniqueId('mov'),
      inmateId,
      inmateName: inmate.profile.fullName,
      matricula: inmate.profile.matricula,
      provinceId: inmate.provinceId,
      establishmentId: inmate.establishmentId,
      type: 'MARCACAO_NAO_REGRESSO_PASSE',
      operationCategory: 'RETORNO_REGULARIZACAO',
      legalBasis: 'Incumprimento de Prazo de Passe Extrapenal (Janela de Tolerância)',
      originProvinceId: inmate.provinceId,
      originEstablishmentId: inmate.establishmentId,
      originPavilionId: inmate.pavilionId,
      originBlockId: inmate.blockId,
      originCellId: inmate.cellId,
      documentNumber: updatedPass.documentNumber,
      authorityOrEscort: actor.user.profile.fullName,
      reserveOriginCell: true,
      timestamp: nowIso,
      startedAt: nowIso,
      completedAt: nowIso,
      operationStatus: 'CONCLUIDA',
      auditRefId: overdueAuditEvt.eventId,
      registeredByUid: actor.user.uid,
      registeredByName: actor.user.profile.fullName,
      notes:
        input.notes?.trim() ||
        `Não regresso de passe extrapenal (prazo: ${updatedPass.returnDueAt}). Janela de tolerância ativa: vaga na cela e efetivo mantidos em alerta até conversão em evasão.`
    });

    tx.set(inmateRef, cleanUndefined(updatedInmate));
    tx.set(db.collection('pnap_movements').doc(movement.movementId), cleanUndefined(movement));

    if (indexSnap.exists) {
      const idx = indexSnap.data() as NationalInmateIndexRecord;
      tx.set(
        indexRef,
        cleanUndefined(
          buildSyncedNationalIndexRecord(idx, updatedInmate, nowIso, {
            passDueAt: updatedPass.returnDueAt
          })
        )
      );
    }

    if (lockRef && lockSnap && lockSnap.exists) {
      const lock = lockSnap.data() as IdentityLock;
      tx.set(lockRef, {
        ...lock,
        activeCustodyState: 'NAO_RETORNADO_PASSE',
        lastUpdated: nowIso
      });
    }

    writeTxAuditLog(tx, db, overdueAuditEvt);

    return { inmate: updatedInmate, movement };
  });
}

/**
 * 5C. REGRESSO / APRESENTAÇÃO VOLUNTÁRIA / CAPTURA DE PASSE EXTRAPENAL (Cenários #6, #7, #8)
 * Pode ocorrer na unidade de origem ou em qualquer das 21 províncias (em caso de captura).
 */
export async function returnFromExtrapenalPassTransactional(
  db: Firestore,
  actor: ActorContext,
  inmateId: string,
  input: {
    outcome: 'NO_PRAZO' | 'ATRASO_JUSTIFICADO' | 'APRESENTACAO_VOLUNTARIA' | 'CAPTURA';
    provinceId: ProvinceId;
    establishmentId: string;
    pavilionId?: string;
    blockId?: string;
    cellId?: string;
    documentNumber: string;
    authorityOrEscort: string;
    identityValidated?: boolean;
    justificationReason?: string;
    justificationProofRef?: string;
    directorApproved?: boolean;
    notes?: string;
    newProcess?: {
      processNumber: string;
      courtName: string;
      crimeCategory: string;
      penalCodeArticle?: string;
      legalStatus?: Exclude<LegalStatus, 'EXTINTO'>;
    };
    expectedVersion?: number;
  }
): Promise<{ inmate: Inmate; movement: MovementRecord }> {
  if (
    !isValidProvinceId(input.provinceId) ||
    !input.establishmentId?.trim() ||
    !input.documentNumber?.trim()
  ) {
    throw new StateMachineError(
      400,
      'INVALID_PASS_RETURN_DATA',
      'Província, estabelecimento e documento/auto de apresentação ou captura são obrigatórios.'
    );
  }

  return db.runTransaction(async (tx) => {
    const inmateRef = db.collection('pnap_inmates').doc(inmateId);
    const procsRef = inmateRef.collection('judicial_processes');
    const targetEstRef = db.collection('pnap_establishments').doc(input.establishmentId.trim());
    const targetStatsRef = db.collection('pnap_province_stats').doc(input.provinceId);
    const indexRef = db.collection('pnap_national_inmate_index').doc(inmateId);

    const [inmateSnap, procsSnap, targetEstSnap, targetStatsSnap, indexSnap] = await Promise.all([
      tx.get(inmateRef),
      tx.get(procsRef),
      tx.get(targetEstRef),
      tx.get(targetStatsRef),
      tx.get(indexRef)
    ]);

    if (!inmateSnap.exists) {
      throw new StateMachineError(404, 'INMATE_NOT_FOUND', 'Ficha Única do recluso não encontrada.');
    }
    if (!targetEstSnap.exists) {
      throw new StateMachineError(
        404,
        'ESTABLISHMENT_NOT_FOUND',
        'Estabelecimento de recepção/captura não encontrado.'
      );
    }

    const inmate = inmateSnap.data() as Inmate;
    const currentVersion = assertExpectedVersion(inmate, input.expectedVersion, { required: true });
    const currentCustody = resolveEffectiveCustodyState(inmate);

    if (currentCustody === 'FALECIDO' || inmate.isTerminalClosure) {
      throw new StateMachineError(
        409,
        'INMATE_TERMINAL_DECEASED',
        `FUR ${inmate.profile.matricula} possui ÓBITO confirmado. Operação bloqueada.`
      );
    }

    if (currentCustody === 'EVADIDO') {
      throw new StateMachineError(
        409,
        'LICENSE_CONVERTED_TO_ESCAPE',
        'Esta licença já foi convertida em EVASÃO (Art. 76.º). Utilize obrigatoriamente o fluxo de Captura / Apresentação de Evadido.'
      );
    }

    assertFurTransition(currentCustody, 'RETORNAR_LICENCA');

    const passReturnValidation = validateExitLicenseReturnPayload(actor.user, inmate, {
      outcome: input.outcome,
      documentNumber: input.documentNumber,
      authorityOrEscort: input.authorityOrEscort,
      identityValidated: input.identityValidated,
      justificationReason: input.justificationReason,
      justificationProofRef: input.justificationProofRef,
      directorApproved: input.directorApproved
    });
    if (!passReturnValidation.valid) {
      const isForbidden = input.outcome === 'ATRASO_JUSTIFICADO' && !canApproveExitLicenseAsDirector(actor.user, inmate.provinceId, inmate.establishmentId).allowed;
      throw new StateMachineError(
        isForbidden ? 403 : 400,
        isForbidden ? 'FORBIDDEN_DIRECTOR_DISPATCH' : 'INVALID_PASS_RETURN_DATA',
        passReturnValidation.errors[0]
      );
    }

    const targetEst = targetEstSnap.data() as EstablishmentProfile;
    if (targetEst.provinceId !== input.provinceId || targetEst.provisioningStatus !== 'HOMOLOGATED') {
      throw new StateMachineError(
        400,
        'ESTABLISHMENT_NOT_HOMOLOGATED',
        'Estabelecimento deve pertencer à província indicada e estar HOMOLOGATED.'
      );
    }

    const originReserved =
      currentCustody === 'EM_PASSE_EXTRAPENAL' || currentCustody === 'NAO_RETORNADO_PASSE';
    const sameUnitAsOrigin =
      targetEst.establishmentId === inmate.establishmentId && input.provinceId === inmate.provinceId;

    const originEstRef = db.collection('pnap_establishments').doc(inmate.establishmentId);
    const originStatsRef = db.collection('pnap_province_stats').doc(inmate.provinceId);
    const lockRef = inmate.identityLockKey
      ? db.collection('pnap_identity_locks').doc(inmate.identityLockKey)
      : null;

    const [originEstSnap, originStatsSnap, lockSnap] = await Promise.all([
      originReserved && !sameUnitAsOrigin ? tx.get(originEstRef) : Promise.resolve(null),
      originReserved && !sameUnitAsOrigin ? tx.get(originStatsRef) : Promise.resolve(null),
      lockRef ? tx.get(lockRef) : Promise.resolve(null)
    ]);

    let finalPavilionId = inmate.pavilionId;
    let finalBlockId = inmate.blockId;
    let finalCellId = inmate.cellId;
    let resolvedCellCode = inmate.cellId;
    let updatedTargetEst: EstablishmentProfile | null = null;
    let incrementTargetStats = false;

    if (originReserved && sameUnitAsOrigin) {
      incrementTargetStats = false;
    } else {
      const allocated = allocateCellInEstablishment(targetEst, {
        inmateId,
        gender: inmate.profile.gender,
        legalStatus: inmate.consolidatedLegalStatus || inmate.legal.legalStatus,
        preferredPavilionId: input.pavilionId,
        preferredBlockId: input.blockId,
        preferredCellId: input.cellId
      });
      finalPavilionId = allocated.pavilionId;
      finalBlockId = allocated.blockId;
      finalCellId = allocated.cellId;
      resolvedCellCode = allocated.cellCode;
      updatedTargetEst = allocated.updatedEst;
      incrementTargetStats = true;
    }

    const nowIso = new Date().toISOString();
    const nextVersion = currentVersion + 1;
    const syncedProcs = procsSnap.docs.map((docSnap) => ({
      ...(docSnap.data() as JudicialProcess),
      provinceId: input.provinceId,
      establishmentId: targetEst.establishmentId
    }));

    const cycleId = uniqueId('cyc');
    if (
      input.outcome !== 'NO_PRAZO' &&
      input.outcome !== 'ATRASO_JUSTIFICADO' &&
      input.newProcess?.processNumber?.trim() &&
      input.newProcess?.courtName?.trim()
    ) {
      syncedProcs.push({
        processId: uniqueId('proc'),
        inmateId,
        provinceId: input.provinceId,
        establishmentId: targetEst.establishmentId,
        processNumber: input.newProcess.processNumber.trim(),
        courtName: input.newProcess.courtName.trim(),
        crimeCategory: input.newProcess.crimeCategory?.trim() || 'Incumprimento / Crime Conexo',
        penalCodeArticle: input.newProcess.penalCodeArticle?.trim() || 'N/D',
        legalStatus: input.newProcess.legalStatus || 'PREVENTIVO',
        totalSentenceYears: 0,
        totalSentenceMonths: 0,
        startDate: nowIso.split('T')[0],
        isActive: true,
        cycleId,
        updatedAt: nowIso,
        updatedBy: actor.user.profile.fullName
      });
    }

    const consolidation = consolidateLegalStatus(syncedProcs, inmate.legal.legalStatus);
    const resolvedLegalStatus: Exclude<LegalStatus, 'EXTINTO'> =
      consolidation.consolidatedLegalStatus === 'EXTINTO'
        ? inmate.legal.legalStatus
        : consolidation.consolidatedLegalStatus;

    const passStatusMap: Record<
      'NO_PRAZO' | 'ATRASO_JUSTIFICADO' | 'APRESENTACAO_VOLUNTARIA' | 'CAPTURA',
      ExtrapenalPassInfo['status']
    > = {
      NO_PRAZO: 'RETORNADO_NO_PRAZO',
      ATRASO_JUSTIFICADO: 'RETORNADO_ATRASO_JUSTIFICADO',
      APRESENTACAO_VOLUNTARIA: 'APRESENTADO_VOLUNTARIO',
      CAPTURA: 'CAPTURADO'
    };

    const passWorkflowMap: Record<
      'NO_PRAZO' | 'ATRASO_JUSTIFICADO' | 'APRESENTACAO_VOLUNTARIA' | 'CAPTURA',
      ExitLicenseWorkflowStatus
    > = {
      NO_PRAZO: 'CONCLUIDA_NO_PRAZO',
      ATRASO_JUSTIFICADO: 'CONCLUIDA_ATRASO_JUSTIFICADO',
      APRESENTACAO_VOLUNTARIA: 'APRESENTACAO_VOLUNTARIA',
      CAPTURA: 'CAPTURADO'
    };

    const updatedPass: ExtrapenalPassInfo | undefined = inmate.activePass
      ? {
          ...inmate.activePass,
          status: passStatusMap[input.outcome],
          workflowStatus: passWorkflowMap[input.outcome],
          closedAt: nowIso,
          closedOutcome: input.outcome,
          ...(input.outcome === 'ATRASO_JUSTIFICADO'
            ? {
                justificationReason: input.justificationReason?.trim(),
                justificationProofRef: input.justificationProofRef?.trim(),
                justifiedDelayApprovedByDirector: actor.user.profile.fullName
              }
            : {})
        }
      : undefined;

    const updatedLicenseHistory = (inmate.exitLicenseHistory || []).map((item) =>
      inmate.activePass && item.passId === inmate.activePass.passId
        ? { ...item, status: passWorkflowMap[input.outcome] }
        : item
    );

    const seededCycles = ensureLegacyCyclesSeeded(inmate);
    let updatedCycles: AdmissionCycle[];
    if (input.outcome === 'NO_PRAZO' || input.outcome === 'ATRASO_JUSTIFICADO') {
      updatedCycles = seededCycles.map((c) =>
        c.status === 'SUSPENSO_PASSE'
          ? {
              ...c,
              status: 'ATIVO' as const,
              provinceId: input.provinceId,
              establishmentId: targetEst.establishmentId,
              notes: [
                c.notes,
                input.outcome === 'ATRASO_JUSTIFICADO'
                  ? `Atraso justificado s/ desconto penal · Diretor ${actor.user.profile.fullName} (${input.justificationProofRef?.trim()})`
                  : `Retorno no prazo (${input.documentNumber.trim()})`
              ]
                .filter(Boolean)
                .join(' · ')
            }
          : c
      );
    } else {
      const closedPrev = closeOpenAdmissionCycles(
        seededCycles,
        'PASSE_EXTRAPENAL',
        nowIso.split('T')[0],
        input.documentNumber.trim(),
        'ENCERRADO'
      );
      const entryReason: AdmissionCycleEntryReason =
        input.outcome === 'APRESENTACAO_VOLUNTARIA'
          ? 'APRESENTACAO_VOLUNTARIA_PASSE'
          : 'CAPTURA_NAO_REGRESSO_PASSE';
      updatedCycles = [
        ...closedPrev,
        {
          cycleId,
          cycleNumber: closedPrev.length + 1,
          entryReason,
          entryDate: nowIso.split('T')[0],
          provinceId: input.provinceId,
          establishmentId: targetEst.establishmentId,
          processNumbers: syncedProcs.filter((p) => p.isActive).map((p) => p.processNumber),
          notes: `${input.outcome === 'APRESENTACAO_VOLUNTARIA' ? 'Apresentação voluntária' : 'Captura'} após passe extrapenal (${input.documentNumber.trim()})`,
          status: 'ATIVO',
          registeredBy: actor.user.profile.fullName
        }
      ];
    }

    const extraIncident =
      input.outcome !== 'NO_PRAZO' && input.outcome !== 'ATRASO_JUSTIFICADO'
        ? [
            {
              incidentId: uniqueId('inc'),
              date: nowIso.split('T')[0],
              type: 'DESOBEDIENCIA' as const,
              severity: (input.outcome === 'CAPTURA' ? 'ALTA' : 'MEDIA') as 'ALTA' | 'MEDIA',
              description: `${input.outcome === 'APRESENTACAO_VOLUNTARIA' ? 'Apresentação voluntária fora do prazo' : 'Captura após não regresso'} de passe extrapenal (Doc: ${input.documentNumber.trim()}). Diferenciado de evasão formal.`,
              actionsTaken: `Regresso registado em ${targetEst.name} · Cela ${resolvedCellCode}.`,
              reportedBy: actor.user.profile.fullName,
              source: 'INTERNO' as const
            }
          ]
        : [];

    const updatedInmate: Inmate = {
      ...inmate,
      provinceId: input.provinceId,
      establishmentId: targetEst.establishmentId,
      pavilionId: finalPavilionId,
      blockId: finalBlockId,
      cellId: finalCellId,
      currentStatus: 'ATIVO',
      custodyState: 'ATIVO_NA_UNIDADE',
      consolidatedLegalStatus: consolidation.consolidatedLegalStatus,
      activeProcessesCount: consolidation.activeProcessesCount,
      legal: {
        ...inmate.legal,
        legalStatus: resolvedLegalStatus
      },
      ...(updatedPass ? { activePass: updatedPass } : {}),
      ...(updatedLicenseHistory.length > 0 ? { exitLicenseHistory: updatedLicenseHistory } : {}),
      admissionCycles: updatedCycles,
      incidents: [...extraIncident, ...(inmate.incidents || [])],
      version: nextVersion,
      lastMovementAt: nowIso,
      updatedAt: nowIso,
      updatedBy: actor.user.profile.fullName
    };

    const movTypeMap: Record<
      'NO_PRAZO' | 'ATRASO_JUSTIFICADO' | 'APRESENTACAO_VOLUNTARIA' | 'CAPTURA',
      MovementType
    > = {
      NO_PRAZO: 'RETORNO_PASSE_NO_PRAZO',
      ATRASO_JUSTIFICADO: 'RETORNO_PASSE_ATRASO_JUSTIFICADO',
      APRESENTACAO_VOLUNTARIA: 'APRESENTACAO_VOLUNTARIA_PASSE',
      CAPTURA: 'CAPTURA_NAO_REGRESSO_PASSE'
    };

    const passReturnAuditId = uniqueId('evt');
    const movement = buildUnifiedMovementRecord({
      movementId: uniqueId('mov'),
      inmateId,
      inmateName: inmate.profile.fullName,
      matricula: inmate.profile.matricula,
      provinceId: input.provinceId,
      establishmentId: targetEst.establishmentId,
      type: movTypeMap[input.outcome],
      operationCategory: 'RETORNO_REGULARIZACAO',
      legalBasis:
        input.outcome === 'ATRASO_JUSTIFICADO'
          ? `Atraso Justificado (Força Maior — Despacho Diretor · Sem Desconto Penal · Prova ${input.justificationProofRef?.trim()})`
          : `Regresso de Passe Extrapenal (${input.outcome})`,
      originProvinceId: inmate.provinceId,
      originEstablishmentId: inmate.establishmentId,
      documentNumber: input.documentNumber.trim(),
      authorityOrEscort: input.authorityOrEscort.trim() || actor.user.profile.fullName,
      destinationLabel: `${targetEst.name} · Cela ${resolvedCellCode}`,
      targetProvinceId: input.provinceId,
      targetEstablishmentId: targetEst.establishmentId,
      targetPavilionId: finalPavilionId,
      targetBlockId: finalBlockId,
      targetCellId: finalCellId,
      reserveOriginCell: false,
      timestamp: nowIso,
      startedAt: nowIso,
      completedAt: nowIso,
      operationStatus: 'CONCLUIDA',
      receptionConfirmedAt: nowIso,
      receptionConfirmedByUid: actor.user.uid,
      receptionConfirmedByName: actor.user.profile.fullName,
      auditRefId: passReturnAuditId,
      registeredByUid: actor.user.uid,
      registeredByName: actor.user.profile.fullName,
      notes:
        input.outcome === 'ATRASO_JUSTIFICADO'
          ? `Motivo: ${input.justificationReason?.trim()} · Prova: ${input.justificationProofRef?.trim()}`
          : input.notes
          ? input.notes.trim()
          : undefined
    });

    for (const p of syncedProcs) {
      tx.set(procsRef.doc(p.processId), cleanUndefined(p));
    }

    tx.set(inmateRef, cleanUndefined(updatedInmate));
    tx.set(db.collection('pnap_movements').doc(movement.movementId), cleanUndefined(movement));

    if (originReserved && !sameUnitAsOrigin) {
      if (originEstSnap && originEstSnap.exists) {
        tx.set(
          originEstRef,
          cleanUndefined(
            releaseCellInEstablishment(originEstSnap.data() as EstablishmentProfile, inmateId, inmate.cellId)
          )
        );
      }
      const prevOriginStats =
        originStatsSnap && originStatsSnap.exists
          ? (originStatsSnap.data() as ProvinceStatistics)
          : emptyStats(inmate.provinceId);
      tx.set(
        originStatsRef,
        buildUpdatedProvinceStatsOnDelta(
          prevOriginStats,
          -1,
          resolveEffectiveLegalStatusForStats(inmate),
          inmate.profile.gender
        )
      );
    }

    if (updatedTargetEst) {
      tx.set(targetEstRef, cleanUndefined(updatedTargetEst));
    }

    if (incrementTargetStats) {
      const prevTargetStats = targetStatsSnap.exists
        ? (targetStatsSnap.data() as ProvinceStatistics)
        : emptyStats(input.provinceId);
      tx.set(
        targetStatsRef,
        buildUpdatedProvinceStatsOnDelta(
          prevTargetStats,
          1,
          resolveEffectiveLegalStatusForStats(updatedInmate),
          inmate.profile.gender
        )
      );
    }

    if (indexSnap.exists) {
      const rebuilt = buildBuiltNationalIndexRecord(
        updatedInmate,
        targetEst.name,
        resolvedCellCode,
        nowIso
      );
      delete rebuilt.passDueAt;
      tx.set(indexRef, cleanUndefined(rebuilt));
    }

    if (lockRef && lockSnap && lockSnap.exists) {
      const lock = lockSnap.data() as IdentityLock;
      tx.set(lockRef, {
        ...lock,
        activeCustodyState: 'ATIVO_NA_UNIDADE',
        lastUpdated: nowIso
      });
    }

    writeTxAuditLog(
      tx,
      db,
      buildAuditRecord(actor, {
        action: `EXTRAPENAL_PASS_RETURN_${input.outcome}`,
        targetResource: `pnap/provinces/${input.provinceId}/establishments/${targetEst.establishmentId}/inmates/${inmateId}`,
        details: `Regresso de passe extrapenal [${input.outcome}] na mesma FUR (${inmate.profile.matricula}): ${inmate.profile.fullName} integrado em ${targetEst.name} (${input.provinceId.toUpperCase()}) · Doc: ${movement.documentNumber}.`,
        previousState: currentCustody,
        newState: 'ATIVO_NA_UNIDADE',
        expectedVersion: currentVersion,
        resultingVersion: nextVersion,
        furId: inmateId,
        internamentoId: updatedCycles[updatedCycles.length - 1]?.cycleId,
        epId: targetEst.establishmentId,
        event: 'RETORNAR_LICENCA',
        docRef: movement.documentNumber
      })
    );

    return { inmate: updatedInmate, movement };
  });
}

/**
 * 5D. DESPACHO DO DIRETOR DO EP EM PEDIDO PENDENTE DE LICENÇA DE SAÍDA (Art. 72.º/74.º)
 */
export async function approvePendingExitLicenseTransactional(
  db: Firestore,
  actor: ActorContext,
  inmateId: string,
  input: {
    decision: 'APPROVE' | 'REJECT';
    rejectionReason?: string;
    expectedVersion?: number;
  }
): Promise<{
  inmate: Inmate;
  record?: ReleaseRecord;
  movement?: MovementRecord;
}> {
  return db.runTransaction(async (tx) => {
    const inmateRef = db.collection('pnap_inmates').doc(inmateId);
    const procsRef = inmateRef.collection('judicial_processes');
    const indexRef = db.collection('pnap_national_inmate_index').doc(inmateId);

    const [inmateSnap, procsSnap, indexSnap] = await Promise.all([
      tx.get(inmateRef),
      tx.get(procsRef),
      tx.get(indexRef)
    ]);

    if (!inmateSnap.exists) {
      throw new StateMachineError(404, 'INMATE_NOT_FOUND', 'Ficha Única do recluso não encontrada.');
    }

    const inmate = inmateSnap.data() as Inmate;
    const perm = canApproveExitLicenseAsDirector(
      actor.user,
      inmate.provinceId,
      inmate.establishmentId
    );
    if (!perm.allowed) {
      throw new StateMachineError(403, 'FORBIDDEN_EXIT_LICENSE_DIRECTOR', perm.reason);
    }

    const currentVersion = assertExpectedVersion(inmate, input.expectedVersion, { required: true });
    const currentCustody = resolveEffectiveCustodyState(inmate);
    const pending = inmate.pendingExitLicense;
    if (!pending || pending.workflowStatus !== 'AGUARDA_DESPACHO_DIRETOR') {
      throw new StateMachineError(
        409,
        'NO_PENDING_EXIT_LICENSE',
        'Não existe pedido de licença pendente de despacho do Diretor nesta FUR.'
      );
    }

    const estRef = db.collection('pnap_establishments').doc(inmate.establishmentId);
    const lockRef = inmate.identityLockKey
      ? db.collection('pnap_identity_locks').doc(inmate.identityLockKey)
      : null;
    const [estSnap, lockSnap] = await Promise.all([
      tx.get(estRef),
      lockRef ? tx.get(lockRef) : Promise.resolve(null)
    ]);

    const nowIso = new Date().toISOString();
    const nextVersion = currentVersion + 1;

    if (input.decision === 'REJECT') {
      const reason = String(input.rejectionReason || '').trim();
      if (!reason) {
        throw new StateMachineError(
          400,
          'MISSING_REJECTION_REASON',
          'Indique o motivo da rejeição do pedido de licença de saída.'
        );
      }

      const rejectedEntry: ExitLicenseUsageRecord | undefined = pending.licenseData
        ? {
            passId: pending.passId,
            guideNumber: pending.guideNumber || pending.documentNumber,
            licenseType: pending.licenseData.licenseType,
            year: Number((pending.issuedAt || nowIso).slice(0, 4)) || new Date().getUTCFullYear(),
            exitDateTime: pending.issuedAt,
            returnDueAt: pending.returnDueAt,
            durationHours: pending.licenseData.durationHours,
            durationDays: pending.licenseData.durationDays,
            status: 'REJEITADA',
            authorizedBy: `${actor.user.profile.fullName} (Rejeitado)`,
            destinationSummary: pending.destinationAddress || '',
            hostFamilyName: pending.licenseData.hostFamilyName
          }
        : undefined;

      const updatedInmate: Inmate = {
        ...inmate,
        ...(rejectedEntry
          ? { exitLicenseHistory: [rejectedEntry, ...(inmate.exitLicenseHistory || [])] }
          : {}),
        version: nextVersion,
        updatedAt: nowIso,
        updatedBy: actor.user.profile.fullName
      };
      delete updatedInmate.pendingExitLicense;

      tx.set(inmateRef, cleanUndefined(updatedInmate));
      writeTxAuditLog(
        tx,
        db,
        buildAuditRecord(actor, {
          action: 'EXIT_LICENSE_REJECTED',
          targetResource: `pnap/provinces/${inmate.provinceId}/establishments/${inmate.establishmentId}/inmates/${inmateId}`,
          details: `Pedido de Licença ${pending.guideNumber || pending.documentNumber} rejeitado pelo Diretor: ${reason}`,
          previousState: currentCustody,
          newState: currentCustody,
          expectedVersion: currentVersion,
          resultingVersion: nextVersion
        })
      );
      return { inmate: updatedInmate };
    }

    // APPROVE
    assertFurTransition(currentCustody, 'SAIR_LICENCA');

    if (!pending.licenseData) {
      throw new StateMachineError(400, 'MISSING_EXIT_LICENSE_DATA', 'Pedido pendente sem dados da licença.');
    }

    const existingProcs = procsSnap.docs.map((d) => d.data() as JudicialProcess);
    const estProfile = estSnap.exists ? (estSnap.data() as EstablishmentProfile) : null;
    const validation = validateExitLicenseRequest(
      inmate,
      estProfile,
      existingProcs,
      pending.licenseData
    );
    if (!validation.valid) {
      throw new StateMachineError(
        400,
        'EXIT_LICENSE_BLOCKED',
        validation.errors.join(' ')
      );
    }

    const guideNumber = pending.guideNumber || generateExitLicenseGuideNumber(inmate.provinceId);
    const activatedPass: ExtrapenalPassInfo = {
      ...pending,
      guideNumber,
      workflowStatus: 'ATIVA',
      status: 'ATIVO',
      authorizedBy: actor.user.profile.fullName,
      directorApprovedAt: nowIso,
      directorApprovedBy: actor.user.profile.fullName
    };

    const usageRecord: ExitLicenseUsageRecord = {
      passId: activatedPass.passId,
      guideNumber,
      licenseType: pending.licenseData.licenseType,
      year: validation.eligibility.currentYear,
      exitDateTime: activatedPass.issuedAt,
      returnDueAt: activatedPass.returnDueAt,
      durationHours: validation.computedHours,
      durationDays: validation.computedDays,
      status: 'ATIVA',
      authorizedBy: actor.user.profile.fullName,
      destinationSummary: activatedPass.destinationAddress || '',
      hostFamilyName: pending.licenseData.hostFamilyName
    };

    const cycles = ensureLegacyCyclesSeeded(inmate);
    const updatedCycles = cycles.map((c) =>
      c.status === 'ATIVO'
        ? {
            ...c,
            status: 'SUSPENSO_PASSE' as const,
            notes: [c.notes, `Licença de saída aprovada (${guideNumber})`]
              .filter(Boolean)
              .join(' · ')
          }
        : c
    );

    const updatedInmate: Inmate = {
      ...inmate,
      currentStatus: 'ATIVO',
      custodyState: 'EM_PASSE_EXTRAPENAL',
      admissionCycles: updatedCycles,
      lastExitModality: 'PASSE_EXTRAPENAL',
      lastExitDate: activatedPass.issuedAt.slice(0, 10),
      lastExitDocumentNumber: activatedPass.documentNumber,
      activePass: activatedPass,
      exitLicenseHistory: [usageRecord, ...(inmate.exitLicenseHistory || [])],
      version: nextVersion,
      lastMovementAt: nowIso,
      updatedAt: nowIso,
      updatedBy: actor.user.profile.fullName
    };
    delete updatedInmate.pendingExitLicense;

    const releaseRecord: ReleaseRecord = {
      releaseId: uniqueId('rel'),
      inmateId,
      fullName: inmate.profile.fullName,
      matricula: inmate.profile.matricula,
      provinceId: inmate.provinceId,
      establishmentId: inmate.establishmentId,
      alvaraNumber: activatedPass.documentNumber,
      judgeName: actor.user.profile.fullName,
      releaseDate: activatedPass.issuedAt.slice(0, 10),
      reason: 'PASSE_EXTRAPENAL',
      resultingStatus: 'EM_PASSE_EXTRAPENAL',
      returnDueAt: activatedPass.returnDueAt,
      releaseGuideNumber: guideNumber,
      licenseData: pending.licenseData,
      notes: pending.licenseData.detailedReason,
      registeredBy: pending.requestedByName || actor.user.profile.fullName,
      registeredAt: nowIso,
      approvedByDirector: actor.user.profile.fullName,
      validatedDirectorAt: nowIso
    };

    const auditEvt = buildAuditRecord(actor, {
      action: 'EXTRAPENAL_PASS_ISSUED',
      targetResource: `pnap/provinces/${inmate.provinceId}/establishments/${inmate.establishmentId}/inmates/${inmateId}`,
      details: `Licença de Saída [${pending.licenseData.licenseType}] despachada pelo Diretor (${guideNumber}) para ${inmate.profile.fullName}. Regresso até ${activatedPass.returnDueAt}.`,
      previousState: 'ATIVO_NA_UNIDADE',
      newState: 'EM_PASSE_EXTRAPENAL',
      expectedVersion: currentVersion,
      resultingVersion: nextVersion,
      furId: inmateId,
      internamentoId: updatedCycles[updatedCycles.length - 1]?.cycleId,
      epId: inmate.establishmentId,
      event: 'SAIR_LICENCA',
      docRef: guideNumber
    });

    const movement = buildUnifiedMovementRecord({
      movementId: uniqueId('mov'),
      inmateId,
      inmateName: inmate.profile.fullName,
      matricula: inmate.profile.matricula,
      provinceId: inmate.provinceId,
      establishmentId: inmate.establishmentId,
      type: 'SAIDA_PASSE_EXTRAPENAL',
      operationCategory: 'SAIDA_TEMPORARIA',
      legalBasis: `PASSE_EXTRAPENAL (${pending.licenseData.licenseType})`,
      originProvinceId: inmate.provinceId,
      originEstablishmentId: inmate.establishmentId,
      originPavilionId: inmate.pavilionId,
      originBlockId: inmate.blockId,
      originCellId: inmate.cellId,
      documentNumber: activatedPass.documentNumber,
      authorityOrEscort: actor.user.profile.fullName,
      destinationLabel: activatedPass.destinationAddress,
      reserveOriginCell: true,
      timestamp: nowIso,
      startedAt: nowIso,
      operationStatus: 'EM_CURSO',
      auditRefId: auditEvt.eventId,
      registeredByUid: actor.user.uid,
      registeredByName: actor.user.profile.fullName,
      notes: pending.licenseData.detailedReason
    });

    tx.set(inmateRef, cleanUndefined(updatedInmate));
    tx.set(db.collection('pnap_releases').doc(releaseRecord.releaseId), cleanUndefined(releaseRecord));
    tx.set(db.collection('pnap_movements').doc(movement.movementId), cleanUndefined(movement));

    if (indexSnap.exists) {
      const idx = indexSnap.data() as NationalInmateIndexRecord;
      tx.set(
        indexRef,
        cleanUndefined(
          buildSyncedNationalIndexRecord(idx, updatedInmate, nowIso, {
            lastExitModality: 'PASSE_EXTRAPENAL',
            passDueAt: activatedPass.returnDueAt
          })
        )
      );
    }

    if (lockRef && lockSnap && lockSnap.exists) {
      const lock = lockSnap.data() as IdentityLock;
      tx.set(lockRef, {
        ...lock,
        activeCustodyState: 'EM_PASSE_EXTRAPENAL',
        lastUpdated: nowIso
      });
    }

    writeTxAuditLog(tx, db, auditEvt);
    return { inmate: updatedInmate, record: releaseRecord, movement };
  });
}

/**
 * 5E. REVOGAÇÃO E CONVERSÃO DE LICENÇA NÃO RETORNADA EM EVASÃO (Art. 76.º Lei n.º 8/08)
 */
export async function revokeExitLicenseToEscapeTransactional(
  db: Firestore,
  actor: ActorContext,
  inmateId: string,
  input: {
    reason: string;
    revocationBanDays?: number;
    expectedVersion?: number;
  }
): Promise<{ inmate: Inmate; record: ReleaseRecord; movement: MovementRecord }> {
  const cleanReason = String(input.reason || '').trim();
  if (!cleanReason) {
    throw new StateMachineError(
      400,
      'MISSING_REVOCATION_REASON',
      'Indique a fundamentação para revogação da licença e conversão em Evasão (Art. 76.º).'
    );
  }

  return db.runTransaction(async (tx) => {
    const inmateRef = db.collection('pnap_inmates').doc(inmateId);
    const indexRef = db.collection('pnap_national_inmate_index').doc(inmateId);
    const [inmateSnap, indexSnap] = await Promise.all([tx.get(inmateRef), tx.get(indexRef)]);

    if (!inmateSnap.exists) {
      throw new StateMachineError(404, 'INMATE_NOT_FOUND', 'Ficha Única do recluso não encontrada.');
    }

    const inmate = inmateSnap.data() as Inmate;
    const perm = canManageLicenseOverdueOrRevoke(
      actor.user,
      inmate.provinceId,
      inmate.establishmentId
    );
    if (!perm.allowed) {
      throw new StateMachineError(403, 'FORBIDDEN_LICENSE_REVOCATION', perm.reason);
    }

    const currentVersion = assertExpectedVersion(inmate, input.expectedVersion, { required: true });
    const currentCustody = resolveEffectiveCustodyState(inmate);

    assertFurTransition(currentCustody, 'CONVERTER_EVASAO');

    const estRef = db.collection('pnap_establishments').doc(inmate.establishmentId);
    const statsRef = db.collection('pnap_province_stats').doc(inmate.provinceId);
    const lockRef = inmate.identityLockKey
      ? db.collection('pnap_identity_locks').doc(inmate.identityLockKey)
      : null;

    const [estSnap, statsSnap, lockSnap] = await Promise.all([
      tx.get(estRef),
      tx.get(statsRef),
      lockRef ? tx.get(lockRef) : Promise.resolve(null)
    ]);

    const nowIso = new Date().toISOString();
    const todayIso = nowIso.split('T')[0];
    const nextVersion = currentVersion + 1;
    const isDirectorOrCommand = [
      'CENTRAL_ADMIN',
      'PROVINCIAL_COMMAND',
      'ESTABLISHMENT_DIRECTOR'
    ].includes(actor.user.assignments.role);

    const banDays = Math.max(30, Math.min(730, Math.floor(input.revocationBanDays ?? 180)));
    const banUntil = new Date(Date.now() + banDays * 86400000).toISOString().split('T')[0];

    const warrantNum = generateCaptureBulletinNumber(inmate.provinceId);
    const inquiryNum = generateInternalInquiryNumber(inmate.provinceId);
    const releaseId = uniqueId('rel');

    const escapeData: EscapeIncidentData = {
      escapeMode: 'NAO_REGRESSO_LICENCA',
      occurredAt: inmate.activePass?.returnDueAt || nowIso.slice(0, 16),
      exactLocation: inmate.activePass?.destinationAddress || inmate.establishmentId,
      circumstancesAndMeans: cleanReason,
      dutyOfficersOrEscort: actor.user.profile.fullName,
      licenseToleranceExpiredConfirmed: true,
      sentenceCountSuspendedAt: todayIso,
      alertsDispatchedTo: [
        'Direção Provincial',
        'Direção-Geral',
        'PGR',
        'Polícia Nacional / SIC'
      ],
      captureWarrantBulletinNumber: warrantNum,
      internalInquiryNumber: inquiryNum,
      ...(isDirectorOrCommand
        ? {
            homologatedByDirectorName: actor.user.profile.fullName,
            homologatedAt: nowIso,
            pgrPnNoticeRef: generateDeathNoticeNumber('OFC-OB', inmate.provinceId).replace(
              'OFC-OB',
              'OFC-EV'
            )
          }
        : {})
    };

    const releaseStage: ReleaseWorkflowStage = isDirectorOrCommand
      ? 'EVASAO_HOMOLOGADA'
      : 'EVASAO_REGISTADA_AGUARDA_HOMOLOGACAO';

    const escapeRelease: ReleaseRecord = {
      releaseId,
      inmateId,
      fullName: inmate.profile.fullName,
      matricula: inmate.profile.matricula,
      provinceId: inmate.provinceId,
      establishmentId: inmate.establishmentId,
      alvaraNumber: warrantNum,
      judgeName: actor.user.profile.fullName,
      releaseDate: todayIso,
      reason: 'EVASAO',
      resultingStatus: 'EVADIDO',
      workflowStage: releaseStage,
      notes: `Revogação de Licença (${inmate.activePass?.guideNumber || inmate.activePass?.documentNumber || 'N/D'}) · ${cleanReason}`,
      registeredBy: actor.user.profile.fullName,
      registeredAt: nowIso,
      ...(isDirectorOrCommand ? { approvedByDirector: actor.user.profile.fullName } : {}),
      escapeData,
      stageHistory: [
        {
          stage: releaseStage,
          timestamp: nowIso,
          actorUid: actor.user.uid,
          actorName: actor.user.profile.fullName,
          actorRole: actor.user.assignments.role,
          detail: `Licença revogada e convertida em Evasão (Art. 76.º) · Mandado ${warrantNum} · Inquérito ${inquiryNum} · Interdição até ${banUntil}`
        }
      ]
    };

    const revokedPass: ExtrapenalPassInfo | undefined = inmate.activePass
      ? {
          ...inmate.activePass,
          status: 'REVOGADA_EVASAO',
          workflowStatus: 'REVOGADA_EVASAO',
          revokedAt: nowIso,
          revokedToEscapeReleaseId: releaseId,
          revocationReason: cleanReason,
          closedAt: nowIso
        }
      : undefined;

    const updatedHistory = (inmate.exitLicenseHistory || []).map((item) =>
      inmate.activePass && item.passId === inmate.activePass.passId
        ? {
            ...item,
            status: 'REVOGADA_EVASAO' as const,
            revokedAt: nowIso,
            revocationBanUntil: banUntil
          }
        : item
    );

    const existingCycles = ensureLegacyCyclesSeeded(inmate);
    const updatedCycles = closeOpenAdmissionCycles(
      existingCycles,
      'EVASAO',
      todayIso,
      warrantNum,
      'INTERROMPIDO_EVASAO'
    );

    const updatedInmate: Inmate = {
      ...inmate,
      currentStatus: 'EVADIDO',
      custodyState: 'EVADIDO',
      admissionCycles: updatedCycles,
      lastExitModality: 'EVASAO',
      lastExitDate: todayIso,
      lastExitDocumentNumber: warrantNum,
      ...(revokedPass ? { activePass: revokedPass } : {}),
      ...(updatedHistory.length > 0 ? { exitLicenseHistory: updatedHistory } : {}),
      licenseRevocationBanUntil: banUntil,
      licenseRevocationBanReason: cleanReason,
      version: nextVersion,
      lastMovementAt: nowIso,
      updatedAt: nowIso,
      updatedBy: actor.user.profile.fullName
    };

    const auditEvt = buildAuditRecord(actor, {
      action: 'EXIT_LICENSE_REVOKED_TO_ESCAPE',
      targetResource: `pnap/provinces/${inmate.provinceId}/establishments/${inmate.establishmentId}/inmates/${inmateId}`,
      details: `Licença de saída revogada e convertida em EVASÃO (Art. 76.º): ${inmate.profile.fullName} · Mandado ${warrantNum} · Interdição até ${banUntil}.`,
      previousState: currentCustody,
      newState: 'EVADIDO',
      expectedVersion: currentVersion,
      resultingVersion: nextVersion,
      furId: inmateId,
      internamentoId: updatedCycles[updatedCycles.length - 1]?.cycleId,
      epId: inmate.establishmentId,
      event: 'CONVERTER_EVASAO',
      docRef: warrantNum
    });

    const movement = buildUnifiedMovementRecord({
      movementId: uniqueId('mov'),
      inmateId,
      inmateName: inmate.profile.fullName,
      matricula: inmate.profile.matricula,
      provinceId: inmate.provinceId,
      establishmentId: inmate.establishmentId,
      type: 'EVASAO',
      operationCategory: 'ENTRADA_SAIDA',
      legalBasis: 'Art. 76.º Lei n.º 8/08 — Não regresso de Licença convertido em Evasão',
      originProvinceId: inmate.provinceId,
      originEstablishmentId: inmate.establishmentId,
      originPavilionId: inmate.pavilionId,
      originBlockId: inmate.blockId,
      originCellId: inmate.cellId,
      documentNumber: warrantNum,
      authorityOrEscort: actor.user.profile.fullName,
      reserveOriginCell: false,
      timestamp: nowIso,
      startedAt: nowIso,
      completedAt: nowIso,
      operationStatus: 'CONCLUIDA',
      auditRefId: auditEvt.eventId,
      registeredByUid: actor.user.uid,
      registeredByName: actor.user.profile.fullName,
      notes: cleanReason
    });

    tx.set(inmateRef, cleanUndefined(updatedInmate));
    tx.set(db.collection('pnap_releases').doc(releaseId), cleanUndefined(escapeRelease));
    tx.set(db.collection('pnap_movements').doc(movement.movementId), cleanUndefined(movement));

    // SPEC STATE MACHINE: EM_LICENCA_SAIDA e ATRASO_LICENCA mantêm cela reservada e efetivo no EP.
    // A libertação da cela e baixa estatística (-1) ocorrem apenas em CONVERTER_EVASAO.
    const shouldVacateCell = PHYSICAL_CELL_HOLDING_STATES.includes(currentCustody);
    const shouldDecrementRoster = ROSTER_EFFECTIVE_CUSTODY_STATES.includes(currentCustody);
    if (shouldVacateCell || shouldDecrementRoster) {
      if (estSnap.exists) {
        const est = estSnap.data() as EstablishmentProfile;
        let nextEst = vacateCellOnlyInEstablishment(
          est,
          inmateId,
          shouldVacateCell ? inmate.cellId : undefined
        );
        if (shouldDecrementRoster) {
          nextEst = decrementEstablishmentActiveCountOnly(nextEst);
        }
        tx.set(estRef, cleanUndefined(nextEst));
      }
      if (shouldDecrementRoster) {
        const prevStats = statsSnap.exists
          ? (statsSnap.data() as ProvinceStatistics)
          : emptyStats(inmate.provinceId);
        tx.set(
          statsRef,
          buildUpdatedProvinceStatsOnDelta(
            prevStats,
            -1,
            resolveEffectiveLegalStatusForStats(inmate),
            inmate.profile.gender
          )
        );
      }
    }

    if (indexSnap.exists) {
      const idx = indexSnap.data() as NationalInmateIndexRecord;
      tx.set(
        indexRef,
        cleanUndefined(
          buildSyncedNationalIndexRecord(
            idx,
            updatedInmate,
            nowIso,
            { lastExitModality: 'EVASAO' },
            { clearPassDueAt: true }
          )
        )
      );
    }

    if (lockRef && lockSnap && lockSnap.exists) {
      const lock = lockSnap.data() as IdentityLock;
      tx.set(lockRef, {
        ...lock,
        activeCustodyState: 'EVADIDO',
        lastUpdated: nowIso
      });
    }

    writeTxAuditLog(tx, db, auditEvt);
    return { inmate: updatedInmate, record: escapeRelease, movement };
  });
}

/**
 * 5F. VARREDURA IDEMPOTENTE DE LICENÇAS EXPIRADAS (CRON_EXPIRAR_LICENCA)
 * Transiciona EM_PASSE_EXTRAPENAL -> NAO_RETORNADO_PASSE quando now() > returnDueAt.
 */
export async function sweepExpiredExitLicensesTransactional(
  db: Firestore,
  actor: ActorContext,
  scope?: { provinceId?: ProvinceId; establishmentId?: string; nowMs?: number }
): Promise<{
  checkedCount: number;
  transitionedCount: number;
  transitionedInmateIds: string[];
  errors: Array<{ inmateId: string; message: string }>;
}> {
  const nowMs = scope?.nowMs ?? Date.now();
  let query: FirebaseFirestore.Query = db
    .collection('pnap_inmates')
    .where('custodyState', '==', 'EM_PASSE_EXTRAPENAL');
  if (scope?.provinceId) {
    query = query.where('provinceId', '==', scope.provinceId);
  }
  if (scope?.establishmentId) {
    query = query.where('establishmentId', '==', scope.establishmentId);
  }

  const snap = await query.get();
  const transitionedInmateIds: string[] = [];
  const errors: Array<{ inmateId: string; message: string }> = [];

  for (const docSnap of snap.docs) {
    const inm = docSnap.data() as Inmate;
    if (!isExitLicenseOverdue(inm.activePass, nowMs)) {
      continue;
    }
    try {
      await flagExtrapenalPassOverdueTransactional(db, actor, inm.inmateId, {
        notes:
          'Varredura automática (CRON_EXPIRAR_LICENCA): data/hora limite de regresso ultrapassada.',
        expectedVersion: inm.version
      });
      transitionedInmateIds.push(inm.inmateId);
    } catch (err) {
      errors.push({
        inmateId: inm.inmateId,
        message: err instanceof Error ? err.message : 'Erro ao transicionar licença expirada.'
      });
    }
  }

  return {
    checkedCount: snap.size,
    transitionedCount: transitionedInmateIds.length,
    transitionedInmateIds,
    errors
  };
}

/**
 * 6. MOVIMENTAÇÕES TEMPORÁRIAS COM RESERVA DE VAGA NA CELA (Diligência / Hospitalização)
 */
const TEMPORARY_MOVEMENT_TRANSITIONS: Record<
  | 'SAIDA_DILIGENCIA'
  | 'RETORNO_DILIGENCIA'
  | 'HOSPITALIZACAO_EXTERNA'
  | 'RETORNO_HOSPITAL'
  | 'SAIDA_ATIVIDADE_PRODUTIVA'
  | 'RETORNO_ATIVIDADE_PRODUTIVA',
  { allowedFrom: CustodyState[]; target: CustodyState }
> = {
  SAIDA_DILIGENCIA: {
    allowedFrom: ['ATIVO_NA_UNIDADE'],
    target: 'EM_DILIGENCIA_EXTERNA'
  },
  RETORNO_DILIGENCIA: {
    allowedFrom: ['EM_DILIGENCIA_EXTERNA'],
    target: 'ATIVO_NA_UNIDADE'
  },
  HOSPITALIZACAO_EXTERNA: {
    allowedFrom: ['ATIVO_NA_UNIDADE', 'EM_DILIGENCIA_EXTERNA'],
    target: 'HOSPITALIZADO_EXTERNO'
  },
  RETORNO_HOSPITAL: {
    allowedFrom: ['HOSPITALIZADO_EXTERNO'],
    target: 'ATIVO_NA_UNIDADE'
  },
  SAIDA_ATIVIDADE_PRODUTIVA: {
    allowedFrom: ['ATIVO_NA_UNIDADE'],
    target: 'EM_ATIVIDADE_PRODUTIVA_EXTERNA'
  },
  RETORNO_ATIVIDADE_PRODUTIVA: {
    allowedFrom: ['EM_ATIVIDADE_PRODUTIVA_EXTERNA'],
    target: 'ATIVO_NA_UNIDADE'
  }
};

export async function registerTemporaryMovementTransactional(
  db: Firestore,
  actor: ActorContext,
  inmateId: string,
  input: {
    type:
      | 'SAIDA_DILIGENCIA'
      | 'RETORNO_DILIGENCIA'
      | 'HOSPITALIZACAO_EXTERNA'
      | 'RETORNO_HOSPITAL'
      | 'SAIDA_ATIVIDADE_PRODUTIVA'
      | 'RETORNO_ATIVIDADE_PRODUTIVA';
    documentNumber: string;
    authorityOrEscort: string;
    destinationLabel?: string;
    notes?: string;
    expectedVersion?: number;
  }
): Promise<{ inmate: Inmate; movement: MovementRecord }> {
  const rule = TEMPORARY_MOVEMENT_TRANSITIONS[input.type];
  if (!rule) {
    throw new StateMachineError(
      400,
      'INVALID_MOVEMENT_TYPE',
      'Tipo de movimentação temporária inválido.'
    );
  }
  if (!input.documentNumber?.trim() || !input.authorityOrEscort?.trim()) {
    throw new StateMachineError(
      400,
      'MISSING_MOVEMENT_FIELDS',
      'Documento/ofício e autoridade/escolta são obrigatórios.'
    );
  }

  return db.runTransaction(async (tx) => {
    const inmateRef = db.collection('pnap_inmates').doc(inmateId);
    const indexRef = db.collection('pnap_national_inmate_index').doc(inmateId);
    const [inmateSnap, indexSnap] = await Promise.all([tx.get(inmateRef), tx.get(indexRef)]);

    if (!inmateSnap.exists) {
      throw new StateMachineError(404, 'INMATE_NOT_FOUND', 'Ficha Única do recluso não encontrada.');
    }

    const inmate = inmateSnap.data() as Inmate;
    const lockRef = inmate.identityLockKey
      ? db.collection('pnap_identity_locks').doc(inmate.identityLockKey)
      : null;
    const lockSnap = lockRef ? await tx.get(lockRef) : null;

    const currentVersion = assertExpectedVersion(inmate, input.expectedVersion, { required: true });
    const currentCustody = resolveEffectiveCustodyState(inmate);

    if (!rule.allowedFrom.includes(currentCustody)) {
      throw new StateMachineError(
        409,
        'INVALID_STATE_TRANSITION',
        `Transição inválida para ${input.type}: estado atual é ${currentCustody} (esperado: ${rule.allowedFrom.join(' ou ')}).`
      );
    }
    const isReturnMoveType =
      input.type === 'RETORNO_DILIGENCIA' ||
      input.type === 'RETORNO_HOSPITAL' ||
      input.type === 'RETORNO_ATIVIDADE_PRODUTIVA';
    const tempFurEvent: FurEvent = isReturnMoveType ? 'RETORNAR_CONDUCAO' : 'INICIAR_CONDUCAO';
    if (!(input.type === 'HOSPITALIZACAO_EXTERNA' && currentCustody === 'EM_DILIGENCIA_EXTERNA')) {
      assertFurTransition(currentCustody, tempFurEvent);
    }

    const nowIso = new Date().toISOString();
    const nextVersion = currentVersion + 1;

    const updatedInmate: Inmate = {
      ...inmate,
      currentStatus: 'ATIVO',
      custodyState: rule.target,
      version: nextVersion,
      lastMovementAt: nowIso,
      updatedAt: nowIso,
      updatedBy: actor.user.profile.fullName
    };

    const tempMovAuditEvt = buildAuditRecord(actor, {
      action: `INMATE_MOVEMENT_${input.type}`,
      targetResource: `pnap/provinces/${inmate.provinceId}/establishments/${inmate.establishmentId}/inmates/${inmateId}`,
      details: `Movimentação temporária [${input.type}]: ${inmate.profile.fullName} (${currentCustody} ➔ ${rule.target}) | Vaga na cela ${inmate.cellId} reservada | Doc: ${input.documentNumber.trim()}.`,
      previousState: currentCustody,
      newState: rule.target,
      expectedVersion: currentVersion,
      resultingVersion: nextVersion,
      furId: inmateId,
      internamentoId: ensureLegacyCyclesSeeded(inmate).slice(-1)[0]?.cycleId,
      epId: inmate.establishmentId,
      event: tempFurEvent,
      docRef: input.documentNumber.trim()
    });

    const isReturnMove =
      input.type === 'RETORNO_DILIGENCIA' ||
      input.type === 'RETORNO_HOSPITAL' ||
      input.type === 'RETORNO_ATIVIDADE_PRODUTIVA';

    const movement = buildUnifiedMovementRecord({
      movementId: uniqueId('mov'),
      inmateId,
      inmateName: inmate.profile.fullName,
      matricula: inmate.profile.matricula,
      provinceId: inmate.provinceId,
      establishmentId: inmate.establishmentId,
      type: input.type,
      legalBasis:
        input.type === 'SAIDA_DILIGENCIA' || input.type === 'RETORNO_DILIGENCIA'
          ? 'Condução / Diligência Judicial'
          : input.type === 'HOSPITALIZACAO_EXTERNA' || input.type === 'RETORNO_HOSPITAL'
          ? 'Assistência Médica Hospitalar Externa'
          : 'Actividade Produtiva Externa Autorizada',
      originProvinceId: inmate.provinceId,
      originEstablishmentId: inmate.establishmentId,
      originPavilionId: inmate.pavilionId,
      originBlockId: inmate.blockId,
      originCellId: inmate.cellId,
      documentNumber: input.documentNumber.trim(),
      authorityOrEscort: input.authorityOrEscort.trim(),
      destinationLabel: input.destinationLabel?.trim() || undefined,
      ...(isReturnMove
        ? {
            targetProvinceId: inmate.provinceId,
            targetEstablishmentId: inmate.establishmentId,
            targetPavilionId: inmate.pavilionId,
            targetBlockId: inmate.blockId,
            targetCellId: inmate.cellId,
            receptionConfirmedAt: nowIso,
            receptionConfirmedByUid: actor.user.uid,
            receptionConfirmedByName: actor.user.profile.fullName
          }
        : {}),
      reserveOriginCell: true,
      timestamp: nowIso,
      startedAt: nowIso,
      completedAt: isReturnMove ? nowIso : undefined,
      operationStatus: isReturnMove ? 'CONCLUIDA' : 'EM_CURSO',
      auditRefId: tempMovAuditEvt.eventId,
      registeredByUid: actor.user.uid,
      registeredByName: actor.user.profile.fullName,
      notes: input.notes?.trim() || undefined
    });

    tx.set(inmateRef, cleanUndefined(updatedInmate));
    tx.set(db.collection('pnap_movements').doc(movement.movementId), cleanUndefined(movement));

    if (indexSnap.exists) {
      const idx = indexSnap.data() as NationalInmateIndexRecord;
      tx.set(
        indexRef,
        cleanUndefined(buildSyncedNationalIndexRecord(idx, updatedInmate, nowIso))
      );
    }

    if (lockRef && lockSnap && lockSnap.exists) {
      const lock = lockSnap.data() as IdentityLock;
      tx.set(lockRef, {
        ...lock,
        activeCustodyState: rule.target,
        lastUpdated: nowIso
      });
    }

    writeTxAuditLog(tx, db, tempMovAuditEvt);

    return { inmate: updatedInmate, movement };
  });
}

/**
 * 6. MOTOR DE MOVIMENTAÇÃO INTERNA & REGIMES (ANGOLA — FUR, ART. 17.º–18.º NEP & 62.º–71.º LEI 8/08)
 * Executa os 5 fluxos de movimentação interna com as 7 Travas Rígidas (HTTP 422),
 * progressão/regressão de regime, SLA de triagem 30d e isolamento disciplinar,
 * garantindo atomicidade (origem -1, destino +1, activeInmatesCount inalterado e histórico fechado/aberto).
 */
export interface ExecuteInternalMovementInput {
  movInternaTipo: InternalMovementType;
  targetPavilionId?: string;
  targetBlockId?: string;
  targetCellId?: string;
  targetRegime?: PrisonRegime;
  rehabOpinion?: 'FAVORAVEL' | 'NEUTRO' | 'DESFAVORAVEL';
  dispatchRef?: string;
  directorYoungAdultOverride?: boolean;
  directorOverrideReason?: string;
  isolationAction?: 'ENTRADA' | 'SAIDA';
  isolationCaseRef?: string;
  isolationMaxDays?: number;
  isolationEndReason?: string;
  allocationType?: 'DEFINITIVA' | 'PROVISORIA';
  provisionalLocationLabel?: string;
  provisionalReason?: string;
  documentNumber: string;
  authorityOrEscort: string;
  reason?: string;
  notes?: string;
  expectedVersion?: number;
}

export async function executeInternalMovementTransactional(
  db: Firestore,
  actor: ActorContext,
  inmateId: string,
  input: ExecuteInternalMovementInput
): Promise<{ inmate: Inmate; movement: MovementRecord; capacityWarning?: string }> {
  if (!input.documentNumber?.trim() || !input.authorityOrEscort?.trim()) {
    throw new StateMachineError(
      400,
      'MISSING_MOVEMENT_FIELDS',
      'Ordem/despacho interno e responsável operacional são obrigatórios.'
    );
  }

  return db.runTransaction(async (tx) => {
    const inmateRef = db.collection('pnap_inmates').doc(inmateId);
    const indexRef = db.collection('pnap_national_inmate_index').doc(inmateId);
    const inmateSnap = await tx.get(inmateRef);

    if (!inmateSnap.exists) {
      throw new StateMachineError(404, 'INMATE_NOT_FOUND', 'Ficha Única do recluso não encontrada.');
    }

    const inmate = inmateSnap.data() as Inmate;
    const currentVersion = assertExpectedVersion(inmate, input.expectedVersion, { required: true });
    const currentCustody = resolveEffectiveCustodyState(inmate);
    assertFurTransition(currentCustody, 'MOVER_INTERNA');

    const estRef = db.collection('pnap_establishments').doc(inmate.establishmentId);
    const unitInmatesQuery = db
      .collection('pnap_inmates')
      .where('establishmentId', '==', inmate.establishmentId);
    const admRef = inmate.admission?.admissionId
      ? db.collection('pnap_admissions').doc(inmate.admission.admissionId)
      : null;

    const [estSnap, unitInmatesSnap, indexSnap, admSnap] = await Promise.all([
      tx.get(estRef),
      tx.get(unitInmatesQuery),
      tx.get(indexRef),
      admRef ? tx.get(admRef) : Promise.resolve(null)
    ]);

    if (!estSnap.exists) {
      throw new StateMachineError(404, 'ESTABLISHMENT_NOT_FOUND', 'Estabelecimento não encontrado.');
    }

    const est = estSnap.data() as EstablishmentProfile;
    const allInmatesInUnit = unitInmatesSnap.docs.map((d) => d.data() as Inmate);
    const admRecord = admSnap && admSnap.exists ? (admSnap.data() as AdmissionRecord) : undefined;
    const nowIso = new Date().toISOString();
    const movTipo = input.movInternaTipo;
    const currentRegime = normalizePrisonRegime(inmate.admission?.penalRegime);
    let nextRegime: PrisonRegime = currentRegime;
    let nextDisciplinary = { ...(inmate.disciplinary || { infractionsCount: 0, sanctionHistory: [] }) };
    let nextAdmission = { ...inmate.admission };
    let nextRehab = { ...inmate.rehabilitation };
    let regimeHistoryEntry: RegimeChangeHistoryEntry | undefined;

    // 1) Validação de AFETACAO_DEFINITIVA (pós-30d exige Acta de Entrevista Diretor + Plano Individual)
    if (movTipo === 'AFETACAO_DEFINITIVA') {
      const triageEval = evaluateTriage30dSla(inmate, admRecord, est, nowIso);
      if (!triageEval.canConcludeTriageToDefinitiveBlock) {
        throw new StateMachineError(
          422,
          'TRIAGE_CONCLUSION_REQUIRES_ACTA_AND_PLAN',
          `Afetação Definitiva bloqueada: ${triageEval.missingRequirements.join(' e ')}.`,
          { missingRequirements: triageEval.missingRequirements }
        );
      }
      nextAdmission = {
        ...nextAdmission,
        triageCompletedAt: nowIso,
        pendingDefinitiveCell: false,
        allocationType: 'DEFINITIVA'
      };
    }

    // 2) Validação de ALTERACAO_REGIME (Art. 62.º–71.º Lei 8/08)
    if (movTipo === 'ALTERACAO_REGIME') {
      if (!input.targetRegime) {
        throw new StateMachineError(
          400,
          'MISSING_TARGET_REGIME',
          'Selecione o regime prisional de destino.'
        );
      }
      const effectiveOpinion = input.rehabOpinion || inmate.rehabilitation?.rehabOpinion;
      const effectiveDispatchRef = input.dispatchRef?.trim() || input.documentNumber.trim();
      const regimeEval = evaluateRegimeChangeEligibility(inmate, input.targetRegime, {
        dispatchRef: effectiveDispatchRef,
        rehabOpinion: effectiveOpinion,
        referenceIso: nowIso
      });
      if (!regimeEval.allowed) {
        throw new StateMachineError(
          422,
          'REGIME_CHANGE_BLOCKED',
          regimeEval.message || 'Alteração de regime bloqueada pelas regras legais.',
          { blockedReasons: regimeEval.blockedReasons }
        );
      }
      nextRegime = regimeEval.targetRegime;
      nextAdmission = {
        ...nextAdmission,
        penalRegime: nextRegime
      };
      if (effectiveOpinion) {
        nextRehab = { ...nextRehab, rehabOpinion: effectiveOpinion };
      }
      // Limpa o gatilho de reavaliação quando o Conselho/Diretor homologa regressão ou decisão válida fora de ABERTO
      if (regimeEval.direction === 'REGRESSAO' || nextRegime !== 'ABERTO') {
        delete nextAdmission.pendingRegimeReviewAfterEscape;
        delete nextAdmission.pendingRegimeReviewReason;
        if (nextDisciplinary.graveInfractionTrigger) {
          nextDisciplinary = {
            ...nextDisciplinary,
            graveInfractionTrigger: false
          };
        }
      }
      regimeHistoryEntry = {
        changeId: uniqueId('reg'),
        inmateId,
        ...(inmate.admission?.admissionId ? { admissionId: inmate.admission.admissionId } : {}),
        previousRegime: currentRegime,
        newRegime: nextRegime,
        direction: regimeEval.direction,
        reason: input.reason?.trim() || `Alteração de regime (${currentRegime} ➔ ${nextRegime})`,
        councilOrDirectorDispatchRef: effectiveDispatchRef,
        ...(effectiveOpinion ? { rehabOpinion: effectiveOpinion } : {}),
        changedAt: nowIso,
        authorizedByUid: actor.user.uid,
        authorizedByName: actor.user.profile.fullName
      };
      nextAdmission.regimeHistory = [
        regimeHistoryEntry,
        ...(nextAdmission.regimeHistory || [])
      ];
    }

    // 3) Validação de ISOLAMENTO_CAUTELAR_DISCIPLINAR
    const isolationAction = input.isolationAction || 'ENTRADA';
    if (movTipo === 'ISOLAMENTO_CAUTELAR_DISCIPLINAR') {
      if (isolationAction === 'ENTRADA') {
        const caseRef = input.isolationCaseRef?.trim();
        if (!caseRef) {
          throw new StateMachineError(
            422,
            'ISOLATION_CASE_REF_REQUIRED',
            'Isolamento Cautelar/Disciplinar exige número de Auto Disciplinar vinculado.'
          );
        }
        const maxDays = Math.min(
          MAX_LEGAL_DISCIPLINARY_ISOLATION_DAYS,
          Math.max(1, Number(input.isolationMaxDays) || DEFAULT_DISCIPLINARY_ISOLATION_DAYS)
        );
        const maxLegalEndDate = new Date(
          Date.now() + maxDays * 86400000
        ).toISOString();
        const isoState: DisciplinaryIsolationState = {
          active: true,
          caseRef,
          reason: input.reason?.trim() || 'Isolamento cautelar/disciplinar nos termos da NEP',
          startedAt: nowIso,
          maxLegalDays: maxDays,
          maxLegalEndDate,
          pavilionId: inmate.pavilionId,
          blockId: inmate.blockId,
          cellId: inmate.cellId,
          previousPavilionId: inmate.pavilionId,
          previousBlockId: inmate.blockId,
          previousCellId: inmate.cellId
        };
        nextDisciplinary = {
          ...nextDisciplinary,
          disciplinaryIsolation: isoState
        };
      } else {
        if (!nextDisciplinary.disciplinaryIsolation?.active) {
          throw new StateMachineError(
            422,
            'NO_ACTIVE_ISOLATION',
            'Não existe isolamento disciplinar ativo para encerrar nesta FUR.'
          );
        }
        nextDisciplinary = {
          ...nextDisciplinary,
          disciplinaryIsolation: {
            ...nextDisciplinary.disciplinaryIsolation,
            active: false,
            endedAt: nowIso,
            closedByName: actor.user.profile.fullName,
            closedReason:
              input.isolationEndReason?.trim() ||
              input.reason?.trim() ||
              'Cumprimento/levantamento do isolamento disciplinar'
          }
        };
      }
    }

    // 4) Resolver cela/bloco/pavilhão de destino (usando cela atual caso ALTERACAO_REGIME não peça mudança física)
    let destPav: Pavilion | undefined;
    let destBlk: Block | undefined;
    let destCell: Cell | undefined;

    const requestedCellId = input.targetCellId?.trim();
    if (requestedCellId) {
      for (const pav of est.pavilions || []) {
        if (input.targetPavilionId && pav.pavilionId !== input.targetPavilionId) continue;
        for (const blk of pav.blocks || []) {
          if (input.targetBlockId && blk.blockId !== input.targetBlockId) continue;
          const found = (blk.cells || []).find(
            (c) => c.cellId === requestedCellId || c.code === requestedCellId
          );
          if (found) {
            destPav = pav;
            destBlk = blk;
            destCell = found;
            break;
          }
        }
        if (destCell) break;
      }
      if (!destPav || !destBlk || !destCell) {
        throw new StateMachineError(
          404,
          'TARGET_CELL_NOT_FOUND',
          `Cela de destino "${requestedCellId}" não localizada em ${est.name}.`
        );
      }
    } else if (movTipo === 'ALTERACAO_REGIME') {
      // Manter cela atual se não mudou de cela, ou exigir seleção se mudar para pavilhão incompatível
      for (const pav of est.pavilions || []) {
        for (const blk of pav.blocks || []) {
          const found = (blk.cells || []).find(
            (c) => c.cellId === inmate.cellId || c.code === inmate.cellId
          );
          if (found) {
            destPav = pav;
            destBlk = blk;
            destCell = found;
            break;
          }
        }
        if (destCell) break;
      }
    } else {
      throw new StateMachineError(
        422,
        'DESTINATION_CELL_REQUIRED',
        'Selecione uma cela de destino compatível para a movimentação interna.'
      );
    }

    if (!destPav || !destBlk || !destCell) {
      throw new StateMachineError(
        404,
        'CELL_NOT_FOUND',
        'Não foi possível localizar a cela de destino na infraestrutura da unidade.'
      );
    }

    // 5) Motor de Validação das 7 Travas Rígidas (HTTP 422)
    // Para saída de isolamento, valida a cela destino como MUDANCA_CELA_PAVILHAO normal
    const validationMovType: InternalMovementType =
      movTipo === 'ISOLAMENTO_CAUTELAR_DISCIPLINAR' && isolationAction === 'SAIDA'
        ? 'MUDANCA_CELA_PAVILHAO'
        : movTipo;

    const compatibility = validateInternalCellCompatibility({
      est,
      inmate,
      allInmatesInUnit,
      targetPavilion: destPav,
      targetBlock: destBlk,
      targetCell: destCell,
      effectiveRegime: nextRegime,
      movInternaTipo: validationMovType,
      directorYoungAdultOverride: input.directorYoungAdultOverride,
      directorOverrideReason: input.directorOverrideReason,
      hasIndividualPlan: Boolean(
        admRecord?.individualPlan?.status === 'ATIVO' || nextAdmission.triageIndividualPlanRef
      )
    });

    if (!compatibility.valid) {
      throw new StateMachineError(
        422,
        'CELL_COMPATIBILITY_VIOLATION',
        compatibility.message || 'Cela de destino violou as travas legais de separação (Art. 17.º–18.º NEP).',
        {
          violatedRules: compatibility.violatedRules,
          capacityWarning: compatibility.capacityWarning
        }
      );
    }

    // 6) Regra adicional: se ALTERACAO_REGIME muda de regime e o operador escolheu cela, verificar coerência mínima quando necessário
    if (
      movTipo === 'ISOLAMENTO_CAUTELAR_DISCIPLINAR' &&
      isolationAction === 'ENTRADA' &&
      resolvePavilionTipo(destPav) !== 'ISOLAMENTO_DISCIPLINAR'
    ) {
      throw new StateMachineError(
        422,
        'DISCIPLINARY_ISOLATION_PAVILION_REQUIRED',
        'Entrada em isolamento disciplinar exige cela em pavilhão ISOLAMENTO_DISCIPLINAR.'
      );
    }

    if (
      movTipo === 'ISOLAMENTO_CAUTELAR_DISCIPLINAR' &&
      isolationAction === 'ENTRADA' &&
      nextDisciplinary.disciplinaryIsolation
    ) {
      nextDisciplinary = {
        ...nextDisciplinary,
        disciplinaryIsolation: {
          ...nextDisciplinary.disciplinaryIsolation,
          pavilionId: destPav.pavilionId,
          blockId: destBlk.blockId,
          cellId: destCell.cellId
        }
      };
    }

    if (input.directorYoungAdultOverride && input.directorOverrideReason?.trim()) {
      nextRehab = {
        ...nextRehab,
        youngAdultAdultCellOverride: true,
        youngAdultOverrideReason: input.directorOverrideReason.trim()
      };
    }

    // 7) Transação Atómica nas Celas (origem -1, destino +1, activeInmatesCount inalterado)
    const originalActiveCount = Number(est.activeInmatesCount) || 0;
    const atomicMove = moveInmateBetweenCellsAtomic({
      est,
      inmateId,
      targetPavilionId: destPav.pavilionId,
      targetBlockId: destBlk.blockId,
      targetCellId: destCell.cellId
    });
    if (!atomicMove) {
      throw new StateMachineError(
        500,
        'ATOMIC_CELL_MOVE_FAILED',
        'Falha ao aplicar movimentação atómica de camas na unidade.'
      );
    }
    atomicMove.updatedEst.activeInmatesCount = originalActiveCount;

    const updatedHistory = applyAtomicAllocationHistoryCloseAndOpen({
      existingHistory: nextAdmission.allocationHistory,
      inmate,
      movInternaTipo: movTipo,
      pavilionId: destPav.pavilionId,
      pavilionName: destPav.name,
      blockId: destBlk.blockId,
      blockName: destBlk.name,
      cellId: destCell.cellId,
      cellCode: destCell.code,
      regime: nextRegime,
      startedAt: nowIso,
      reason:
        input.reason?.trim() ||
        `${movTipo} (${inmate.cellId} ➔ ${destCell.code})`,
      documentNumber: input.documentNumber.trim(),
      authorizedByUid: actor.user.uid,
      authorizedByName: actor.user.profile.fullName,
      directorOverrideReason: input.directorOverrideReason?.trim()
    });

    const nextVersion = currentVersion + 1;
    const nextPlacementStatus: PhysicalPlacementStatus =
      movTipo === 'AFETACAO_DEFINITIVA'
        ? 'DEFINITIVA'
        : movTipo === 'ALOCACAO_INICIAL_TRIAGEM'
        ? 'PROVISORIA_TRIAGEM'
        : inmate.physicalPlacementStatus ||
          inmate.admission?.physicalPlacementStatus ||
          (input.allocationType === 'PROVISORIA' ? 'PROVISORIA_TRIAGEM' : 'DEFINITIVA');

    const updatedPendingDocs =
      movTipo === 'AFETACAO_DEFINITIVA' && Array.isArray(inmate.pendingDocumentations)
        ? inmate.pendingDocumentations.map((p) =>
            p.category === 'ALOCACAO_DEFINITIVA' && p.status !== 'RESOLVIDA'
              ? {
                  ...p,
                  status: 'RESOLVIDA' as const,
                  resolvedAt: nowIso,
                  resolvedByUid: actor.user.uid,
                  resolvedByName: actor.user.profile.fullName,
                  resolvedByRole: actor.user.assignments.role,
                  resolutionNote: `Afetação definitiva em ${destPav.name} · Cela ${destCell.code}`
                }
              : p
          )
        : inmate.pendingDocumentations;

    const updatedInmate: Inmate = {
      ...inmate,
      pavilionId: destPav.pavilionId,
      blockId: destBlk.blockId,
      cellId: destCell.cellId,
      physicalPlacementStatus: nextPlacementStatus,
      ...(updatedPendingDocs ? { pendingDocumentations: updatedPendingDocs } : {}),
      admission: {
        ...nextAdmission,
        allocationType:
          movTipo === 'AFETACAO_DEFINITIVA'
            ? 'DEFINITIVA'
            : input.allocationType || nextAdmission.allocationType || 'DEFINITIVA',
        physicalPlacementStatus: nextPlacementStatus,
        pendingDefinitiveCell:
          movTipo === 'AFETACAO_DEFINITIVA'
            ? false
            : movTipo === 'ALOCACAO_INICIAL_TRIAGEM'
            ? true
            : Boolean(nextAdmission.pendingDefinitiveCell),
        physicalLocationLabel: atomicMove.physicalLocationLabel,
        allocationHistory: updatedHistory
      },
      disciplinary: nextDisciplinary,
      rehabilitation: nextRehab,
      version: nextVersion,
      lastMovementAt: nowIso,
      updatedAt: nowIso,
      updatedBy: actor.user.profile.fullName
    };

    if (admRecord && movTipo === 'AFETACAO_DEFINITIVA') {
      const updatedAdmRec: AdmissionRecord = {
        ...admRecord,
        physicalPlacementStatus: 'DEFINITIVA',
        ...(updatedPendingDocs ? { pendingDocumentations: updatedPendingDocs } : {}),
        triageAllocation: {
          pavilionId: destPav.pavilionId,
          pavilionName: destPav.name,
          blockId: destBlk.blockId,
          cellId: destCell.cellId,
          allocationType: 'DEFINITIVA',
          physicalPlacementStatus: 'DEFINITIVA',
          pendingDefinitiveCell: false,
          physicalLocationLabel: atomicMove.physicalLocationLabel,
          updatedAt: nowIso,
          updatedBy: actor.user.profile.fullName
        }
      };
      tx.set(db.collection('pnap_admissions').doc(admRecord.admissionId), cleanUndefined(updatedAdmRec));
    }

    const internalAuditEvt = buildAuditRecord(actor, {
      action: `INMATE_INTERNAL_MOVEMENT_${movTipo}`,
      targetResource: `pnap/provinces/${inmate.provinceId}/establishments/${inmate.establishmentId}/inmates/${inmateId}`,
      details: `[${movTipo}] ${inmate.profile.fullName} (${inmate.pavilionId}/${inmate.cellId} ➔ ${destPav.pavilionId}/${destCell.code}) | Regime: ${currentRegime} ➔ ${nextRegime} | Ordem: ${input.documentNumber.trim()}${compatibility.capacityWarning ? ` | ALERTA: ${compatibility.capacityWarning}` : ''}`,
      previousState: `${inmate.cellId}|${currentRegime}`,
      newState: `${destCell.cellId}|${nextRegime}`,
      expectedVersion: currentVersion,
      resultingVersion: nextVersion,
      furId: inmateId,
      internamentoId: ensureLegacyCyclesSeeded(inmate).slice(-1)[0]?.cycleId,
      epId: inmate.establishmentId,
      event: 'MOVER_INTERNA',
      docRef: input.documentNumber.trim()
    });

    const movement = buildUnifiedMovementRecord({
      movementId: uniqueId('mov'),
      inmateId,
      inmateName: inmate.profile.fullName,
      matricula: inmate.profile.matricula,
      provinceId: inmate.provinceId,
      establishmentId: inmate.establishmentId,
      type: movTipo,
      operationCategory: 'MOVIMENTACAO_INTERNA',
      internalMovementType: movTipo,
      ...(movTipo === 'ALTERACAO_REGIME'
        ? { previousRegime: currentRegime, newRegime: nextRegime }
        : {}),
      ...(movTipo === 'ISOLAMENTO_CAUTELAR_DISCIPLINAR'
        ? {
            isolationCaseRef: nextDisciplinary.disciplinaryIsolation?.caseRef,
            isolationAction,
            isolationMaxEndDate: nextDisciplinary.disciplinaryIsolation?.maxLegalEndDate
          }
        : {}),
      legalBasis: input.reason?.trim() || `Movimentação Interna (${movTipo})`,
      originProvinceId: inmate.provinceId,
      originEstablishmentId: inmate.establishmentId,
      originPavilionId: inmate.pavilionId,
      originBlockId: inmate.blockId,
      originCellId: inmate.cellId,
      documentNumber: input.documentNumber.trim(),
      authorityOrEscort: input.authorityOrEscort.trim(),
      destinationLabel: `${est.name} · ${atomicMove.physicalLocationLabel}`,
      targetProvinceId: inmate.provinceId,
      targetEstablishmentId: inmate.establishmentId,
      targetPavilionId: destPav.pavilionId,
      targetBlockId: destBlk.blockId,
      targetCellId: destCell.cellId,
      reserveOriginCell: false,
      timestamp: nowIso,
      startedAt: nowIso,
      completedAt: nowIso,
      operationStatus: 'CONCLUIDA',
      receptionConfirmedAt: nowIso,
      receptionConfirmedByUid: actor.user.uid,
      receptionConfirmedByName: actor.user.profile.fullName,
      auditRefId: internalAuditEvt.eventId,
      registeredByUid: actor.user.uid,
      registeredByName: actor.user.profile.fullName,
      notes: input.notes?.trim() || compatibility.capacityWarning || undefined
    });

    tx.set(inmateRef, cleanUndefined(updatedInmate));
    tx.set(estRef, cleanUndefined(atomicMove.updatedEst));
    tx.set(db.collection('pnap_movements').doc(movement.movementId), cleanUndefined(movement));

    if (indexSnap.exists) {
      tx.set(
        indexRef,
        cleanUndefined(buildBuiltNationalIndexRecord(updatedInmate, est.name, destCell.code, nowIso))
      );
    }

    writeTxAuditLog(tx, db, internalAuditEvt);

    return {
      inmate: updatedInmate,
      movement,
      ...(compatibility.capacityWarning ? { capacityWarning: compatibility.capacityWarning } : {})
    };
  });
}

export async function relocateInmateCellTransactional(
  db: Firestore,
  actor: ActorContext,
  inmateId: string,
  input: {
    targetPavilionId?: string;
    targetBlockId?: string;
    targetCellId?: string;
    allocationType?: 'DEFINITIVA' | 'PROVISORIA';
    provisionalLocationLabel?: string;
    provisionalReason?: string;
    documentNumber: string;
    authorityOrEscort: string;
    reason?: string;
    notes?: string;
    expectedVersion?: number;
  }
): Promise<{ inmate: Inmate; movement: MovementRecord; capacityWarning?: string }> {
  if (input.allocationType === 'PROVISORIA' || input.targetCellId?.trim() === 'SEM_CELA_DEFINITIVA') {
    if (!input.documentNumber?.trim() || !input.authorityOrEscort?.trim()) {
      throw new StateMachineError(
        400,
        'MISSING_MOVEMENT_FIELDS',
        'Ordem interna e responsável operacional são obrigatórios.'
      );
    }

    return db.runTransaction(async (tx) => {
      const inmateRef = db.collection('pnap_inmates').doc(inmateId);
      const indexRef = db.collection('pnap_national_inmate_index').doc(inmateId);
      const inmateSnap = await tx.get(inmateRef);

      if (!inmateSnap.exists) {
        throw new StateMachineError(404, 'INMATE_NOT_FOUND', 'Ficha Única do recluso não encontrada.');
      }

      const inmate = inmateSnap.data() as Inmate;
      const currentVersion = assertExpectedVersion(inmate, input.expectedVersion, { required: true });
      const currentCustody = resolveEffectiveCustodyState(inmate);
      assertFurTransition(currentCustody, 'MOVER_INTERNA');

      const estRef = db.collection('pnap_establishments').doc(inmate.establishmentId);
      const [estSnap, indexSnap] = await Promise.all([tx.get(estRef), tx.get(indexRef)]);
      if (!estSnap.exists) {
        throw new StateMachineError(404, 'ESTABLISHMENT_NOT_FOUND', 'Estabelecimento não encontrado.');
      }

      const est = estSnap.data() as EstablishmentProfile;
      const originalActiveCount = Number(est.activeInmatesCount) || 0;
      const alloc = allocateCellOrProvisional(est, {
        inmateId,
        gender: inmate.profile.gender,
        legalStatus: inmate.consolidatedLegalStatus || inmate.legal.legalStatus,
        allocationType: 'PROVISORIA',
        provisionalLocationLabel: input.provisionalLocationLabel,
        provisionalReason: input.provisionalReason,
        preferredPavilionId: input.targetPavilionId,
        preferredBlockId: input.targetBlockId,
        preferredCellId: input.targetCellId,
        blockIfAlreadyOccupyingAnyCell: false
      });

      if (!alloc.ok) {
        throw new StateMachineError(422, 'CELL_ALLOCATION_FAILED', alloc.message);
      }

      alloc.updatedEst.activeInmatesCount = originalActiveCount;
      const nowIso = new Date().toISOString();
      const currentRegime = normalizePrisonRegime(inmate.admission?.penalRegime);
      const updatedHistory = applyAtomicAllocationHistoryCloseAndOpen({
        existingHistory: inmate.admission?.allocationHistory,
        inmate,
        movInternaTipo: 'MUDANCA_CELA_PAVILHAO',
        pavilionId: alloc.pavilionId,
        pavilionName: alloc.pavilionName,
        blockId: alloc.blockId,
        cellId: alloc.cellId,
        cellCode: alloc.cellCode,
        regime: currentRegime,
        startedAt: nowIso,
        reason: input.reason?.trim() || input.provisionalReason?.trim() || 'Alocação provisória interna',
        documentNumber: input.documentNumber.trim(),
        authorizedByUid: actor.user.uid,
        authorizedByName: actor.user.profile.fullName
      });

      const nextVersion = currentVersion + 1;
      const updatedInmate: Inmate = {
        ...inmate,
        pavilionId: alloc.pavilionId,
        blockId: alloc.blockId,
        cellId: alloc.cellId,
        admission: {
          ...inmate.admission,
          allocationType: 'PROVISORIA',
          pendingDefinitiveCell: alloc.pendingDefinitiveCell,
          physicalLocationLabel: alloc.physicalLocationLabel,
          ...(alloc.provisionalLocationLabel
            ? { provisionalLocationLabel: alloc.provisionalLocationLabel }
            : {}),
          ...(alloc.provisionalReason ? { provisionalReason: alloc.provisionalReason } : {}),
          allocationHistory: updatedHistory
        },
        version: nextVersion,
        lastMovementAt: nowIso,
        updatedAt: nowIso,
        updatedBy: actor.user.profile.fullName
      };

      const auditEvt = buildAuditRecord(actor, {
        action: 'INMATE_INTERNAL_CELL_RELOCATION_PROVISORIA',
        targetResource: `pnap/provinces/${inmate.provinceId}/establishments/${inmate.establishmentId}/inmates/${inmateId}`,
        details: `[MUDANCA_CELA_PAVILHAO/PROVISORIA] ${inmate.profile.fullName} (${inmate.cellId} ➔ ${alloc.physicalLocationLabel}) | Ordem: ${input.documentNumber.trim()}`,
        previousState: inmate.cellId,
        newState: alloc.cellId,
        expectedVersion: currentVersion,
        resultingVersion: nextVersion,
        furId: inmateId,
        internamentoId: ensureLegacyCyclesSeeded(inmate).slice(-1)[0]?.cycleId,
        epId: inmate.establishmentId,
        event: 'MOVER_INTERNA',
        docRef: input.documentNumber.trim()
      });

      const movement = buildUnifiedMovementRecord({
        movementId: uniqueId('mov'),
        inmateId,
        inmateName: inmate.profile.fullName,
        matricula: inmate.profile.matricula,
        provinceId: inmate.provinceId,
        establishmentId: inmate.establishmentId,
        type: 'MUDANCA_CELA_PAVILHAO',
        operationCategory: 'MOVIMENTACAO_INTERNA',
        internalMovementType: 'MUDANCA_CELA_PAVILHAO',
        legalBasis: input.reason?.trim() || 'Alocação provisória interna',
        originProvinceId: inmate.provinceId,
        originEstablishmentId: inmate.establishmentId,
        originPavilionId: inmate.pavilionId,
        originBlockId: inmate.blockId,
        originCellId: inmate.cellId,
        documentNumber: input.documentNumber.trim(),
        authorityOrEscort: input.authorityOrEscort.trim(),
        destinationLabel: `${est.name} · ${alloc.physicalLocationLabel}`,
        targetProvinceId: inmate.provinceId,
        targetEstablishmentId: inmate.establishmentId,
        targetPavilionId: alloc.pavilionId,
        targetBlockId: alloc.blockId,
        targetCellId: alloc.cellId,
        reserveOriginCell: false,
        timestamp: nowIso,
        startedAt: nowIso,
        completedAt: nowIso,
        operationStatus: 'CONCLUIDA',
        receptionConfirmedAt: nowIso,
        receptionConfirmedByUid: actor.user.uid,
        receptionConfirmedByName: actor.user.profile.fullName,
        auditRefId: auditEvt.eventId,
        registeredByUid: actor.user.uid,
        registeredByName: actor.user.profile.fullName,
        notes: input.notes?.trim() || undefined
      });

      tx.set(inmateRef, cleanUndefined(updatedInmate));
      tx.set(estRef, cleanUndefined(alloc.updatedEst));
      tx.set(db.collection('pnap_movements').doc(movement.movementId), cleanUndefined(movement));

      if (indexSnap.exists) {
        tx.set(
          indexRef,
          cleanUndefined(buildBuiltNationalIndexRecord(updatedInmate, est.name, alloc.cellCode, nowIso))
        );
      }

      writeTxAuditLog(tx, db, auditEvt);
      return { inmate: updatedInmate, movement };
    });
  }

  return executeInternalMovementTransactional(db, actor, inmateId, {
    movInternaTipo: 'MUDANCA_CELA_PAVILHAO',
    targetPavilionId: input.targetPavilionId,
    targetBlockId: input.targetBlockId,
    targetCellId: input.targetCellId,
    allocationType: input.allocationType,
    provisionalLocationLabel: input.provisionalLocationLabel,
    provisionalReason: input.provisionalReason,
    documentNumber: input.documentNumber,
    authorityOrEscort: input.authorityOrEscort,
    reason: input.reason,
    notes: input.notes,
    expectedVersion: input.expectedVersion
  });
}

/**
 * 7. FLUXO DE INTERNAMENTOS (LEI N.º 8/08 & NEP SLA 72H — ETAPAS 2 A 5)
 */

// Etapa 2 / Bloco B: Ordem Interna (Espólio Itemizado, Bens do Estado, Corte <= 3mm, Cartilha, Mod. 12/17)
export async function collectAdmissionBiometricsPropertyTransactional(
  db: Firestore,
  actor: ActorContext,
  admissionId: string,
  input: {
    clothingItems: string;
    personalObjects?: string;
    mobilePhones?: string;
    cashAoa?: number;
    propertyItems?: AdmissionPropertyItem[];
    stateIssuance?: AdmissionStateIssuance;
    haircutCompleted?: boolean;
    postHaircutPhotoCaptured?: boolean;
    rightsBookletDelivered?: boolean;
    isIlliterateOrNonPortuguese?: boolean;
    oralTranslationReadConfirmed?: boolean;
    signedByInmate?: boolean;
    biometricsCaptured?: boolean;
    leftProfileCaptured?: boolean;
    rightProfileCaptured?: boolean;
    fingerprintCaptured?: boolean;
    distinguishingMarks?: string;
    leftProfilePhotoUrl?: string;
    rightProfilePhotoUrl?: string;
    postHaircutPhotoUrl?: string;
  }
): Promise<{ admission: AdmissionRecord; inmate: Inmate }> {
  const dlpCheck = validateOperationalTextFields([
    { label: 'clothingItems', value: input.clothingItems, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
    { label: 'personalObjects', value: input.personalObjects, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
    { label: 'mobilePhones', value: input.mobilePhones, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
    { label: 'distinguishingMarks', value: input.distinguishingMarks, maxLength: OPERATIONAL_TEXT_LIMITS.NOTES_MAX },
    ...(input.propertyItems || []).flatMap((item, idx) => [
      { label: `propertyItems[${idx}].description`, value: item.description, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
      { label: `propertyItems[${idx}].condition`, value: item.condition, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX }
    ])
  ]);
  if (!dlpCheck.ok) {
    throw new StateMachineError(400, dlpCheck.code, dlpCheck.message);
  }

  return db.runTransaction(async (tx) => {
    const admRef = db.collection('pnap_admissions').doc(admissionId);
    const admSnap = await tx.get(admRef);
    if (!admSnap.exists) {
      throw new StateMachineError(404, 'ADMISSION_NOT_FOUND', 'Registo de internamento não encontrado.');
    }
    const adm = admSnap.data() as AdmissionRecord;
    const perm = canCollectBiometricsAndProperty(actor.user, adm);
    if (!perm.allowed) {
      throw new StateMachineError(403, 'FORBIDDEN', perm.reason);
    }
    if (adm.stage === 'HOMOLOGADO' || adm.stage === 'DEVOLVIDO_PROCEDENCIA') {
      throw new StateMachineError(409, 'ADMISSION_STAGE_LOCKED', 'Processo bloqueado para alterações.');
    }

    const inmateRef = db.collection('pnap_inmates').doc(adm.inmateId);
    const inmateSnap = await tx.get(inmateRef);
    if (!inmateSnap.exists) {
      throw new StateMachineError(404, 'INMATE_NOT_FOUND', 'FUR associada não encontrada.');
    }
    const inmate = inmateSnap.data() as Inmate;
    const nowIso = new Date().toISOString();

    if (input.isIlliterateOrNonPortuguese && !input.oralTranslationReadConfirmed) {
      throw new StateMachineError(
        400,
        'ORAL_BOOKLET_TRANSLATION_REQUIRED',
        'Art. 16.º NEP: confirme a leitura/tradução oral da Cartilha de Direitos e Deveres.'
      );
    }

    const isFemale = inmate.profile.gender === 'F';
    const isDetained =
      (inmate.consolidatedLegalStatus || inmate.legal.legalStatus) === 'PREVENTIVO' ||
      (inmate.consolidatedLegalStatus || inmate.legal.legalStatus) === 'RECORRENTE';

    const stateIssuance: AdmissionStateIssuance | undefined = input.stateIssuance
      ? {
          uniformDelivered: Boolean(input.stateIssuance.uniformDelivered),
          uniformColor: input.stateIssuance.uniformColor || (isDetained ? 'Castanho' : 'Regulamentar'),
          uniformSetsCount: Math.max(0, Number(input.stateIssuance.uniformSetsCount) || 2),
          beddingDelivered: Boolean(input.stateIssuance.beddingDelivered),
          hygieneKitDelivered: Boolean(input.stateIssuance.hygieneKitDelivered),
          stateGoodsSignedByInmate: Boolean(input.stateIssuance.stateGoodsSignedByInmate)
        }
      : adm.intakeProperty?.stateIssuance;

    const intakeProperty: AdmissionIntakeProperty = {
      receiptNumber: adm.intakeProperty?.receiptNumber || generateEspolioReceiptNumber(adm.provinceId),
      uniformAutoNumber:
        adm.intakeProperty?.uniformAutoNumber || generateUniformAutoNumber(adm.provinceId),
      modelo12_17Number:
        adm.intakeProperty?.modelo12_17Number || generateModelo12_17Number(adm.provinceId),
      clothingItems: input.clothingItems?.trim() || 'Vestuário civil registado',
      personalObjects: input.personalObjects?.trim() || 'Nenhum objeto declarado',
      mobilePhones: input.mobilePhones?.trim() || 'Nenhum',
      cashAoa: Math.max(0, Number(input.cashAoa) || 0),
      ...(input.propertyItems?.length ? { propertyItems: input.propertyItems } : {}),
      ...(stateIssuance ? { stateIssuance } : {}),
      haircutCompleted: isFemale ? false : Boolean(input.haircutCompleted),
      haircutWaivedFemale: isFemale,
      postHaircutPhotoCaptured: isFemale
        ? false
        : Boolean(input.postHaircutPhotoCaptured || input.postHaircutPhotoUrl),
      rightsBookletDelivered: Boolean(input.rightsBookletDelivered ?? true),
      isIlliterateOrNonPortuguese: Boolean(input.isIlliterateOrNonPortuguese),
      oralTranslationReadConfirmed: Boolean(input.oralTranslationReadConfirmed),
      signedByInmate: input.signedByInmate !== false,
      internalIdCardNumber:
        adm.intakeProperty?.internalIdCardNumber || generateInternalIdCardNumber(adm.provinceId),
      biometricsCaptured: Boolean(
        input.biometricsCaptured || input.fingerprintCaptured || input.leftProfileCaptured || input.rightProfileCaptured
      ),
      leftProfileCaptured: Boolean(input.leftProfileCaptured || input.leftProfilePhotoUrl),
      rightProfileCaptured: Boolean(input.rightProfileCaptured || input.rightProfilePhotoUrl),
      fingerprintCaptured: Boolean(input.fingerprintCaptured),
      ...(input.distinguishingMarks?.trim()
        ? { distinguishingMarks: input.distinguishingMarks.trim() }
        : {}),
      collectedAt: nowIso,
      collectedByUid: actor.user.uid,
      collectedByName: actor.user.profile.fullName
    };

    const nextStage: AdmissionWorkflowStage =
      !adm.stage || adm.stage === 'ENTRADA_REGISTADA'
        ? adm.triageAllocation?.cellId
          ? 'CELA_TRIAGEM_ATRIBUIDA'
          : 'BIOMETRIA_ESPOLIO_OK'
        : adm.stage;

    const updatedAdm: AdmissionRecord = {
      ...adm,
      stage: nextStage,
      intakeProperty,
      stageHistory: [
        ...(adm.stageHistory || []),
        {
          stage: 'BIOMETRIA_ESPOLIO_OK',
          timestamp: nowIso,
          actorUid: actor.user.uid,
          actorName: actor.user.profile.fullName,
          actorRole: actor.user.assignments.role,
          detail: `Guia ${intakeProperty.receiptNumber} · Auto ${intakeProperty.uniformAutoNumber} · ${intakeProperty.modelo12_17Number}`
        }
      ]
    };

    const updatedInmate: Inmate = {
      ...inmate,
      profile: {
        ...inmate.profile,
        ...(input.leftProfilePhotoUrl ? { leftProfilePhotoUrl: input.leftProfilePhotoUrl } : {}),
        ...(input.rightProfilePhotoUrl ? { rightProfilePhotoUrl: input.rightProfilePhotoUrl } : {}),
        ...(input.postHaircutPhotoUrl ? { postHaircutPhotoUrl: input.postHaircutPhotoUrl } : {}),
        fingerprintCaptured: intakeProperty.fingerprintCaptured,
        ...(intakeProperty.distinguishingMarks
          ? { distinguishingMarks: intakeProperty.distinguishingMarks }
          : {})
      },
      documents: [
        {
          documentId: `doc-m12-${Date.now()}`,
          title: `Guia Espólio ${intakeProperty.receiptNumber} · Uniforme ${intakeProperty.uniformAutoNumber} · ${intakeProperty.modelo12_17Number}`,
          type: 'MODELO_12_17',
          uploadDate: nowIso.split('T')[0],
          fileSize: 'Oficial PNAP'
        },
        ...(inmate.documents || [])
      ],
      version: (inmate.version || 1) + 1,
      updatedAt: nowIso,
      updatedBy: actor.user.profile.fullName
    };

    tx.set(admRef, cleanUndefined(updatedAdm));
    tx.set(inmateRef, cleanUndefined(updatedInmate));
    writeTxAuditLog(
      tx,
      db,
      buildAuditRecord(actor, {
        action: 'ADMISSION_BIOMETRICS_PROPERTY_COLLECTED',
        targetResource: `pnap/admissions/${admissionId}`,
        details: `Ordem Interna registada para ${adm.fullName} (${adm.matricula}): Guia ${intakeProperty.receiptNumber}, ${intakeProperty.modelo12_17Number}.`,
        resultingVersion: updatedInmate.version
      })
    );

    return { admission: updatedAdm, inmate: updatedInmate };
  });
}

// Etapa 3: Atribuir / Alterar Cela de Triagem (Operador/Diretor) OU Solicitar Isolamento Clínico (Saúde/Psicossocial)
export async function assignAdmissionTriageCellOrIsolationTransactional(
  db: Firestore,
  actor: ActorContext,
  admissionId: string,
  input: {
    mode: 'ASSIGN_CELL' | 'REQUEST_ISOLATION';
    pavilionId?: string;
    blockId?: string;
    cellId?: string;
    allocationType?: 'DEFINITIVA' | 'PROVISORIA';
    provisionalLocationLabel?: string;
    provisionalReason?: string;
    directorOverrideReason?: string;
    isolationReason?: string;
  }
): Promise<{ admission: AdmissionRecord; inmate: Inmate }> {
  const dlpCheck = validateOperationalTextFields([
    { label: 'isolationReason', value: input.isolationReason, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
    { label: 'provisionalReason', value: input.provisionalReason, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
    {
      label: 'provisionalLocationLabel',
      value: input.provisionalLocationLabel,
      maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX
    },
    {
      label: 'directorOverrideReason',
      value: input.directorOverrideReason,
      maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX
    }
  ]);
  if (!dlpCheck.ok) {
    throw new StateMachineError(400, dlpCheck.code, dlpCheck.message);
  }

  return db.runTransaction(async (tx) => {
    const admRef = db.collection('pnap_admissions').doc(admissionId);
    const admSnap = await tx.get(admRef);
    if (!admSnap.exists) {
      throw new StateMachineError(404, 'ADMISSION_NOT_FOUND', 'Registo de internamento não encontrado.');
    }
    const adm = admSnap.data() as AdmissionRecord;
    const inmateRef = db.collection('pnap_inmates').doc(adm.inmateId);
    const inmateSnap = await tx.get(inmateRef);
    if (!inmateSnap.exists) {
      throw new StateMachineError(404, 'INMATE_NOT_FOUND', 'FUR associada não encontrada.');
    }
    const inmate = inmateSnap.data() as Inmate;
    const nowIso = new Date().toISOString();

    if (input.mode === 'REQUEST_ISOLATION') {
      const perm = canRequestClinicalIsolation(actor.user, adm);
      if (!perm.allowed) {
        throw new StateMachineError(403, 'FORBIDDEN', perm.reason);
      }
      const reason = input.isolationReason?.trim() || 'Isolamento clínico preventivo na triagem';
      const updatedTriage: AdmissionMedicalTriage72h = {
        status: adm.medicalTriage72h?.status || 'PENDENTE',
        dueAt: adm.medicalTriage72h?.dueAt || computeSla72hDeadline(adm.timestamp),
        ...(adm.medicalTriage72h || {}),
        isolationRequested: true,
        isolationRequestedReason: reason,
        isolationRequestedBy: actor.user.profile.fullName,
        operationalRiskAlerts: Array.from(
          new Set([...(adm.medicalTriage72h?.operationalRiskAlerts || []), 'Isolamento Clínico Solicitado'])
        )
      };

      const updatedAdm: AdmissionRecord = {
        ...adm,
        medicalTriage72h: updatedTriage,
        stageHistory: [
          ...(adm.stageHistory || []),
          {
            stage: adm.stage || 'CELA_TRIAGEM_ATRIBUIDA',
            timestamp: nowIso,
            actorUid: actor.user.uid,
            actorName: actor.user.profile.fullName,
            actorRole: actor.user.assignments.role,
            detail: `Isolamento clínico solicitado: ${reason}`
          }
        ]
      };

      const updatedInmate: Inmate = {
        ...inmate,
        healthAlerts: {
          ...(inmate.healthAlerts || {
            hasActiveAlerts: true,
            infectiousRisk: true,
            suicideRisk: false,
            mobilityRestricted: false,
            allergyFlags: [],
            dietFlags: []
          }),
          hasActiveAlerts: true,
          infectiousRisk: true,
          specialUnitRecommended: true
        },
        version: (inmate.version || 1) + 1,
        updatedAt: nowIso,
        updatedBy: actor.user.profile.fullName
      };

      tx.set(admRef, cleanUndefined(updatedAdm));
      tx.set(inmateRef, cleanUndefined(updatedInmate));
      writeTxAuditLog(
        tx,
        db,
        buildAuditRecord(actor, {
          action: 'ADMISSION_CLINICAL_ISOLATION_REQUESTED',
          targetResource: `pnap/admissions/${admissionId}`,
          details: `Solicitação de isolamento clínico na triagem da FUR ${adm.matricula} (${adm.inmateId}).`,
          resultingVersion: updatedInmate.version
        })
      );
      return { admission: updatedAdm, inmate: updatedInmate };
    }

    const perm = canAssignOrUpdateTriageCell(actor.user, adm);
    if (!perm.allowed) {
      throw new StateMachineError(403, 'FORBIDDEN', perm.reason);
    }

    const estRef = db.collection('pnap_establishments').doc(adm.establishmentId);
    const indexRef = db.collection('pnap_national_inmate_index').doc(adm.inmateId);
    const [estSnap, indexSnap] = await Promise.all([tx.get(estRef), tx.get(indexRef)]);
    if (!estSnap.exists) {
      throw new StateMachineError(404, 'ESTABLISHMENT_NOT_FOUND', 'Estabelecimento não encontrado.');
    }

    const est = estSnap.data() as EstablishmentProfile;
    const origCount = Number(est.activeInmatesCount) || 0;
    const allocated = allocateCellInEstablishment(est, {
      inmateId: adm.inmateId,
      gender: inmate.profile.gender,
      dateOfBirth: inmate.profile.dateOfBirth,
      ageYears: inmate.profile.ageYearsAtEntry,
      legalStatus: inmate.consolidatedLegalStatus || inmate.legal.legalStatus,
      allocationType: input.allocationType || 'PROVISORIA',
      isInitialTriage: true,
      provisionalLocationLabel: input.provisionalLocationLabel,
      provisionalReason: input.provisionalReason,
      preferredPavilionId: input.pavilionId,
      preferredBlockId: input.blockId,
      preferredCellId: input.cellId,
      blockIfAlreadyOccupyingAnyCell: false
    });
    allocated.updatedEst.activeInmatesCount = Math.max(1, origCount);

    const nextStage: AdmissionWorkflowStage =
      !adm.stage || adm.stage === 'ENTRADA_REGISTADA' || adm.stage === 'BIOMETRIA_ESPOLIO_OK'
        ? 'CELA_TRIAGEM_ATRIBUIDA'
        : adm.stage;

    const updatedAdm: AdmissionRecord = {
      ...adm,
      stage: nextStage,
      physicalPlacementStatus: allocated.physicalPlacementStatus,
      triageAllocation: {
        pavilionId: allocated.pavilionId,
        pavilionName: allocated.pavilionName,
        blockId: allocated.blockId,
        cellId: allocated.cellId,
        allocationType: allocated.allocationType,
        physicalPlacementStatus: allocated.physicalPlacementStatus,
        pendingDefinitiveCell: allocated.pendingDefinitiveCell,
        physicalLocationLabel: allocated.physicalLocationLabel,
        ...(input.directorOverrideReason?.trim()
          ? { directorOverrideReason: input.directorOverrideReason.trim() }
          : {}),
        updatedAt: nowIso,
        updatedBy: actor.user.profile.fullName
      },
      stageHistory: [
        ...(adm.stageHistory || []),
        {
          stage: 'CELA_TRIAGEM_ATRIBUIDA',
          timestamp: nowIso,
          actorUid: actor.user.uid,
          actorName: actor.user.profile.fullName,
          actorRole: actor.user.assignments.role,
          detail: `${allocated.physicalLocationLabel}${input.directorOverrideReason?.trim() ? ` (${input.directorOverrideReason.trim()})` : ''}`
        }
      ]
    };

    const updatedInmate: Inmate = {
      ...inmate,
      pavilionId: allocated.pavilionId,
      blockId: allocated.blockId,
      cellId: allocated.cellId,
      physicalPlacementStatus: allocated.physicalPlacementStatus,
      admission: {
        ...inmate.admission,
        allocationType: allocated.allocationType,
        physicalPlacementStatus: allocated.physicalPlacementStatus,
        pendingDefinitiveCell: allocated.pendingDefinitiveCell,
        physicalLocationLabel: allocated.physicalLocationLabel,
        ...(allocated.provisionalLocationLabel
          ? { provisionalLocationLabel: allocated.provisionalLocationLabel }
          : {}),
        ...(allocated.provisionalReason ? { provisionalReason: allocated.provisionalReason } : {})
      },
      version: (inmate.version || 1) + 1,
      updatedAt: nowIso,
      updatedBy: actor.user.profile.fullName
    };

    const cellAuditEvt = buildAuditRecord(actor, {
      action: 'ADMISSION_TRIAGE_CELL_ASSIGNED',
      targetResource: `pnap/admissions/${admissionId}`,
      details: `Cela de triagem atribuída à FUR ${adm.matricula} (${adm.inmateId}): ${allocated.physicalLocationLabel}.`,
      resultingVersion: updatedInmate.version
    });

    if (inmate.cellId !== allocated.cellId || inmate.pavilionId !== allocated.pavilionId) {
      const mov = buildUnifiedMovementRecord({
        movementId: uniqueId('mov'),
        inmateId: adm.inmateId,
        inmateName: adm.fullName,
        matricula: adm.matricula,
        provinceId: adm.provinceId,
        establishmentId: adm.establishmentId,
        type: 'MUDANCA_CELA_INTERNA',
        operationCategory: 'MOVIMENTACAO_INTERNA',
        legalBasis: input.directorOverrideReason?.trim() || 'Afetação de Cela de Triagem (Art. 16.º/17.º)',
        originProvinceId: adm.provinceId,
        originEstablishmentId: adm.establishmentId,
        originPavilionId: inmate.pavilionId,
        originBlockId: inmate.blockId,
        originCellId: inmate.cellId,
        documentNumber: adm.livroEntradaNumber || admissionId,
        authorityOrEscort: actor.user.profile.fullName,
        destinationLabel: `${est.name} · ${allocated.physicalLocationLabel}`,
        targetProvinceId: adm.provinceId,
        targetEstablishmentId: adm.establishmentId,
        targetPavilionId: allocated.pavilionId,
        targetBlockId: allocated.blockId,
        targetCellId: allocated.cellId,
        reserveOriginCell: false,
        timestamp: nowIso,
        startedAt: nowIso,
        completedAt: nowIso,
        operationStatus: 'CONCLUIDA',
        receptionConfirmedAt: nowIso,
        receptionConfirmedByUid: actor.user.uid,
        receptionConfirmedByName: actor.user.profile.fullName,
        auditRefId: cellAuditEvt.eventId,
        registeredByUid: actor.user.uid,
        registeredByName: actor.user.profile.fullName
      });
      tx.set(db.collection('pnap_movements').doc(mov.movementId), cleanUndefined(mov));
    }

    tx.set(admRef, cleanUndefined(updatedAdm));
    tx.set(inmateRef, cleanUndefined(updatedInmate));
    tx.set(estRef, cleanUndefined(allocated.updatedEst));
    if (indexSnap.exists) {
      tx.set(
        indexRef,
        cleanUndefined(buildBuiltNationalIndexRecord(updatedInmate, est.name, allocated.cellCode, nowIso))
      );
    }
    writeTxAuditLog(tx, db, cellAuditEvt);

    return { admission: updatedAdm, inmate: updatedInmate };
  });
}

// Etapa 4: Exame Médico / Criminológico até 72h (HEALTH_SPECIALIST grava em health_records; REHABILITATION grava exame social)
export async function recordAdmissionMedicalExam72hTransactional(
  db: Firestore,
  actor: ActorContext,
  admissionId: string,
  input: {
    bloodType?: string;
    bloodPressure?: string;
    vitalSigns?: string;
    personalFamilyHistory?: string;
    infectiousScreeningResult?: string;
    physicalMentalAnomalies?: string;
    pharmacyMedicationDeposited?: boolean;
    clinicalDiagnosis?: string;
    chronicDiseases?: string[];
    prescribedMedication?: string[];
    mentalHealthNotes?: string;
    clinicalObservations?: string;
    triageOutcome?: HealthRecord['triageOutcome'];
    specialCondition?: AdmissionSpecialMedicalCondition;
    infectiousRisk?: boolean;
    suicideRisk?: boolean;
    mobilityRestricted?: boolean;
    criminologicalNotes?: string;
    riskLevel?: 'BAIXO' | 'MEDIO' | 'ALTO' | 'MAXIMO';
    initialOpinionSummary?: string;
  }
): Promise<{ admission: AdmissionRecord; inmate: Inmate; healthRecord?: HealthRecord }> {
  return db.runTransaction(async (tx) => {
    const admRef = db.collection('pnap_admissions').doc(admissionId);
    const admSnap = await tx.get(admRef);
    if (!admSnap.exists) {
      throw new StateMachineError(404, 'ADMISSION_NOT_FOUND', 'Registo de internamento não encontrado.');
    }
    const adm = admSnap.data() as AdmissionRecord;
    const perm = canPerformMedicalExam72h(actor.user, adm);
    if (!perm.allowed) {
      throw new StateMachineError(403, 'FORBIDDEN', perm.reason);
    }

    const role = actor.user.assignments.role;
    if (role !== 'HEALTH_SPECIALIST') {
      const dlpCheck = validateOperationalTextFields([
        { label: 'criminologicalNotes', value: input.criminologicalNotes, maxLength: OPERATIONAL_TEXT_LIMITS.NOTES_MAX },
        { label: 'initialOpinionSummary', value: input.initialOpinionSummary, maxLength: OPERATIONAL_TEXT_LIMITS.NOTES_MAX }
      ]);
      if (!dlpCheck.ok) {
        throw new StateMachineError(400, dlpCheck.code, dlpCheck.message);
      }
    }

    const inmateRef = db.collection('pnap_inmates').doc(adm.inmateId);
    const triRef = db.collection('pnap_health_triages').doc(`tri-${admissionId}`);
    const [inmateSnap, triSnap] = await Promise.all([tx.get(inmateRef), tx.get(triRef)]);
    if (!inmateSnap.exists) {
      throw new StateMachineError(404, 'INMATE_NOT_FOUND', 'FUR associada não encontrada.');
    }
    const inmate = inmateSnap.data() as Inmate;
    const nowIso = new Date().toISOString();

    const existingAlerts = adm.medicalTriage72h?.operationalRiskAlerts || [];
    const nextRiskAlerts = [...existingAlerts];
    if (input.suicideRisk) nextRiskAlerts.push('Vigilância Anti-Autoagressão');
    if (input.infectiousRisk || input.triageOutcome === 'ISOLAMENTO_SANITARIO') {
      nextRiskAlerts.push('Isolamento Sanitário');
    }
    if (input.mobilityRestricted) nextRiskAlerts.push('Acessibilidade / Piso Térreo');
    if (input.specialCondition && input.specialCondition !== 'NENHUMA') {
      nextRiskAlerts.push(
        input.specialCondition === 'GESTANTE_8_MES'
          ? 'Gestante >= 8.º mês (Separação Obrigatória)'
          : input.specialCondition === 'MAE_FILHO_ATE_3_ANOS'
          ? 'Mãe c/ filho <= 3 anos (Art. 15.º)'
          : input.specialCondition
      );
    }

    let createdHealthRecord: HealthRecord | undefined;
    let updatedInmate: Inmate = { ...inmate };

    if (role === 'HEALTH_SPECIALIST') {
      const diag = input.clinicalDiagnosis?.trim() || 'Exame médico-sanitário pré-internamento (NEP)';
      const outcome: HealthRecord['triageOutcome'] = input.triageOutcome || 'APTO_COMUM';
      const recordId = uniqueId('hr');
      createdHealthRecord = {
        recordId,
        inmateId: adm.inmateId,
        provinceId: adm.provinceId,
        establishmentId: adm.establishmentId,
        ...(input.bloodType?.trim() ? { bloodType: input.bloodType.trim() } : {}),
        ...(input.bloodPressure?.trim() ? { bloodPressure: input.bloodPressure.trim() } : {}),
        ...(input.vitalSigns?.trim() ? { vitalSigns: input.vitalSigns.trim() } : {}),
        ...(input.personalFamilyHistory?.trim()
          ? { personalFamilyHistory: input.personalFamilyHistory.trim() }
          : {}),
        ...(input.infectiousScreeningResult?.trim()
          ? { infectiousScreeningResult: input.infectiousScreeningResult.trim() }
          : {}),
        ...(input.physicalMentalAnomalies?.trim()
          ? { physicalMentalAnomalies: input.physicalMentalAnomalies.trim() }
          : {}),
        pharmacyMedicationDeposited: Boolean(input.pharmacyMedicationDeposited),
        clinicalDiagnosis: diag,
        chronicDiseases: input.chronicDiseases || [],
        prescribedMedication: input.prescribedMedication || [],
        mentalHealthNotes: input.mentalHealthNotes?.trim() || 'Sem alterações agudas sinalizadas',
        clinicalObservations: input.clinicalObservations?.trim() || 'História Clínica (Art. 6.º e 14.º)',
        triageOutcome: outcome,
        recordedByUid: actor.user.uid,
        recordedByName: actor.user.profile.fullName,
        recordedAt: nowIso
      };
      tx.set(
        inmateRef.collection('health_records').doc(recordId),
        cleanUndefined(createdHealthRecord)
      );

      updatedInmate = {
        ...updatedInmate,
        health: {
          ...updatedInmate.health,
          ...(input.bloodType?.trim() ? { bloodType: input.bloodType.trim() } : {}),
          chronicDiseases: input.chronicDiseases || updatedInmate.health.chronicDiseases,
          dailyMedication: input.prescribedMedication || updatedInmate.health.dailyMedication,
          mentalHealthStatus:
            input.mentalHealthNotes?.trim() || updatedInmate.health.mentalHealthStatus,
          lastMedicalCheckup: nowIso.split('T')[0]
        },
        healthAlerts: {
          ...(updatedInmate.healthAlerts || {
            hasActiveAlerts: false,
            infectiousRisk: false,
            suicideRisk: false,
            mobilityRestricted: false,
            allergyFlags: [],
            dietFlags: []
          }),
          hasActiveAlerts:
            Boolean(input.infectiousRisk || input.suicideRisk || input.mobilityRestricted) ||
            Boolean(updatedInmate.healthAlerts?.hasActiveAlerts),
          infectiousRisk: Boolean(
            input.infectiousRisk ||
              outcome === 'ISOLAMENTO_SANITARIO' ||
              input.specialCondition === 'ISOLAMENTO_OBRIGATORIO'
          ),
          suicideRisk: Boolean(input.suicideRisk || updatedInmate.healthAlerts?.suicideRisk),
          mobilityRestricted: Boolean(
            input.mobilityRestricted || updatedInmate.healthAlerts?.mobilityRestricted
          ),
          specialUnitRecommended:
            outcome === 'ISOLAMENTO_SANITARIO' ||
            input.specialCondition === 'ISOLAMENTO_OBRIGATORIO' ||
            input.specialCondition === 'GESTANTE_8_MES',
          initialScreeningStatus: 'AVALIADO_SAUDE',
          lastTriagedAt: nowIso.split('T')[0]
        }
      };
    } else {
      // REHABILITATION (Psicossocial)
      updatedInmate = {
        ...updatedInmate,
        rehabilitation: {
          ...updatedInmate.rehabilitation,
          ...(input.riskLevel ? { riskLevel: input.riskLevel } : {})
        },
        ...(input.criminologicalNotes?.trim()
          ? {
              postInstitutional: {
                ...updatedInmate.postInstitutional,
                vocationalRecommendation: input.criminologicalNotes.trim()
              }
            }
          : {})
      };
    }

    const hasClinicalRestriction =
      input.triageOutcome === 'ISOLAMENTO_SANITARIO' ||
      input.triageOutcome === 'ENFERMARIA' ||
      input.triageOutcome === 'HOSPITAL_EXTERNO' ||
      input.specialCondition === 'ISOLAMENTO_OBRIGATORIO' ||
      input.specialCondition === 'GESTANTE_8_MES' ||
      (role === 'REHABILITATION' && adm.medicalTriage72h?.status === 'RESTRICAO_CLINICA');

    const updatedTriage: AdmissionMedicalTriage72h = {
      ...(adm.medicalTriage72h || { dueAt: computeSla72hDeadline(adm.timestamp) }),
      status: hasClinicalRestriction ? 'RESTRICAO_CLINICA' : 'CONCLUIDO',
      completedAt: nowIso,
      ...(input.specialCondition ? { specialCondition: input.specialCondition } : {}),
      ...(hasClinicalRestriction ? { isolationRequested: true } : {}),
      ...(role === 'REHABILITATION' ? { criminologicalExamCompleted: true } : {}),
      ...(input.initialOpinionSummary?.trim()
        ? {
            initialOpinionAttached: true,
            initialOpinionSummary: input.initialOpinionSummary.trim()
          }
        : {}),
      operationalRiskAlerts: Array.from(new Set(nextRiskAlerts)),
      recordedByRole: role,
      recordedByName: actor.user.profile.fullName
    };

    const nextStage: AdmissionWorkflowStage =
      adm.stage === 'HOMOLOGADO' ? 'HOMOLOGADO' : 'EXAME_MEDICO_CONCLUIDO';

    updatedInmate.version = (inmate.version || 1) + 1;
    updatedInmate.updatedAt = nowIso;
    updatedInmate.updatedBy = actor.user.profile.fullName;

    const updatedAdm: AdmissionRecord = {
      ...adm,
      stage: nextStage,
      medicalTriage72h: updatedTriage,
      stageHistory: [
        ...(adm.stageHistory || []),
        {
          stage: 'EXAME_MEDICO_CONCLUIDO',
          timestamp: nowIso,
          actorUid: actor.user.uid,
          actorName: actor.user.profile.fullName,
          actorRole: role,
          detail:
            role === 'HEALTH_SPECIALIST'
              ? `Exame Médico 72h concluído (${updatedTriage.status}) · Sigilo Clínico preservado`
              : `Exame Criminológico/Social registado (${input.riskLevel || 'avaliado'})`
        }
      ]
    };

    updatedInmate = applyOperationalHealthFlagsToInmate(
      updatedInmate,
      {
        ...(role === 'HEALTH_SPECIALIST' && input.specialCondition === 'GESTANTE_8_MES'
          ? { gestanteMes: 8 }
          : {}),
        ...(role === 'HEALTH_SPECIALIST' && input.triageOutcome
          ? { triageOutcome: input.triageOutcome }
          : {}),
        ...(role === 'HEALTH_SPECIALIST' ? { screeningCompleted: true } : {})
      },
      nowIso
    );

    if (role === 'HEALTH_SPECIALIST') {
      const prevTri = triSnap.exists
        ? (triSnap.data() as TriagemEntradaSaude)
        : buildAutoTriagemEntrada72h({ inmate: updatedInmate, admission: adm, nowIso });
      const syncedTri: TriagemEntradaSaude = {
        ...prevTri,
        status: 'CONCLUIDA',
        concluidaEm: nowIso,
        sinaisVitais: {
          ...prevTri.sinaisVitais,
          ...(input.bloodPressure?.trim() ? { pressaoArterial: input.bloodPressure.trim() } : {}),
          ...(input.vitalSigns?.trim() ? { resumo: input.vitalSigns.trim() } : {})
        },
        doencasCronicas: input.chronicDiseases || prevTri.doencasCronicas,
        ...(input.bloodType?.trim() ? { grupoSanguineo: input.bloodType.trim() } : {}),
        alertaContagio: Boolean(
          input.infectiousRisk ||
            input.triageOutcome === 'ISOLAMENTO_SANITARIO' ||
            input.specialCondition === 'ISOLAMENTO_OBRIGATORIO'
        ),
        ...(input.specialCondition === 'GESTANTE_8_MES' ? { gestanteMes: 8 } : {}),
        riscoSuicidio: Boolean(input.suicideRisk),
        mobilidadeReduzida: Boolean(input.mobilityRestricted),
        triageOutcome: input.triageOutcome || 'APTO_COMUM',
        ...(input.clinicalObservations?.trim()
          ? { observacoesClinicas: input.clinicalObservations.trim() }
          : {}),
        profissionalUid: actor.user.uid,
        profissionalNome: actor.user.profile.fullName,
        updatedAt: nowIso
      };
      tx.set(triRef, cleanUndefined(syncedTri));
    }

    tx.set(admRef, cleanUndefined(updatedAdm));
    tx.set(inmateRef, cleanUndefined(updatedInmate));
    writeTxAuditLog(
      tx,
      db,
      buildAuditRecord(actor, {
        action:
          role === 'HEALTH_SPECIALIST'
            ? 'ADMISSION_MEDICAL_EXAM_72H_COMPLETED'
            : 'ADMISSION_PSYCHOSOCIAL_EXAM_COMPLETED',
        targetResource: `pnap/admissions/${admissionId}`,
        details: `${role === 'HEALTH_SPECIALIST' ? 'Exame Médico 72h' : 'Exame Psicossocial'} concluído para FUR ${adm.matricula} (${adm.inmateId}) (${updatedTriage.status}).`,
        resultingVersion: updatedInmate.version
      })
    );

    return {
      admission: updatedAdm,
      inmate: updatedInmate,
      ...(createdHealthRecord ? { healthRecord: createdHealthRecord } : {})
    };
  });
}

// Etapa 5: Preparar Processo (Operador) / Anexar Parecer Inicial (Saúde/Psicossocial) / Homologar (Diretor)
export async function homologateAdmissionProcessTransactional(
  db: Firestore,
  actor: ActorContext,
  admissionId: string,
  input: {
    action: 'PREPARE_PROCESS' | 'ATTACH_OPINION' | 'HOMOLOGATE';
    initialOpinionSummary?: string;
    initialRegime?: 'FECHADO' | 'SEMI_ABERTO' | 'ABERTO';
    notes?: string;
  }
): Promise<{ admission: AdmissionRecord; inmate: Inmate }> {
  const dlpCheck = validateOperationalTextFields([
    { label: 'initialOpinionSummary', value: input.initialOpinionSummary, maxLength: OPERATIONAL_TEXT_LIMITS.NOTES_MAX },
    { label: 'notes', value: input.notes, maxLength: OPERATIONAL_TEXT_LIMITS.NOTES_MAX }
  ]);
  if (!dlpCheck.ok) {
    throw new StateMachineError(400, dlpCheck.code, dlpCheck.message);
  }

  return db.runTransaction(async (tx) => {
    const admRef = db.collection('pnap_admissions').doc(admissionId);
    const admSnap = await tx.get(admRef);
    if (!admSnap.exists) {
      throw new StateMachineError(404, 'ADMISSION_NOT_FOUND', 'Registo de internamento não encontrado.');
    }
    const adm = admSnap.data() as AdmissionRecord;
    const inmateRef = db.collection('pnap_inmates').doc(adm.inmateId);
    const inmateSnap = await tx.get(inmateRef);
    if (!inmateSnap.exists) {
      throw new StateMachineError(404, 'INMATE_NOT_FOUND', 'FUR associada não encontrada.');
    }
    const inmate = inmateSnap.data() as Inmate;
    const nowIso = new Date().toISOString();

    if (input.action === 'PREPARE_PROCESS') {
      const perm = canPrepareIndividualProcess(actor.user, adm);
      if (!perm.allowed) throw new StateMachineError(403, 'FORBIDDEN', perm.reason);
      const updatedAdm: AdmissionRecord = {
        ...adm,
        processPreparedByOperator: true,
        processPreparedAt: nowIso,
        processPreparedByName: actor.user.profile.fullName,
        stageHistory: [
          ...(adm.stageHistory || []),
          {
            stage: adm.stage || 'CELA_TRIAGEM_ATRIBUIDA',
            timestamp: nowIso,
            actorUid: actor.user.uid,
            actorName: actor.user.profile.fullName,
            actorRole: actor.user.assignments.role,
            detail: 'Processo individual físico e digital preparado para homologação.'
          }
        ]
      };
      tx.set(admRef, cleanUndefined(updatedAdm));
      writeTxAuditLog(
        tx,
        db,
        buildAuditRecord(actor, {
          action: 'ADMISSION_PROCESS_PREPARED',
          targetResource: `pnap/admissions/${admissionId}`,
          details: `Processo Individual ${adm.processoIndividualNumber || adm.admissionId} preparado por ${actor.user.profile.fullName}.`
        })
      );
      return { admission: updatedAdm, inmate };
    }

    if (input.action === 'ATTACH_OPINION') {
      const perm = canAttachInitialOpinion(actor.user, adm);
      if (!perm.allowed) throw new StateMachineError(403, 'FORBIDDEN', perm.reason);
      const summary = input.initialOpinionSummary?.trim();
      if (!summary) {
        throw new StateMachineError(400, 'MISSING_OPINION', 'Indique o parecer inicial não-diagnóstico.');
      }
      const updatedAdm: AdmissionRecord = {
        ...adm,
        medicalTriage72h: {
          status: adm.medicalTriage72h?.status || 'PENDENTE',
          dueAt: adm.medicalTriage72h?.dueAt || computeSla72hDeadline(adm.timestamp),
          ...(adm.medicalTriage72h || {}),
          initialOpinionAttached: true,
          initialOpinionSummary: summary
        },
        stageHistory: [
          ...(adm.stageHistory || []),
          {
            stage: adm.stage || 'EXAME_MEDICO_CONCLUIDO',
            timestamp: nowIso,
            actorUid: actor.user.uid,
            actorName: actor.user.profile.fullName,
            actorRole: actor.user.assignments.role,
            detail: 'Parecer inicial do Posto Médico / Psicossocial anexado.'
          }
        ]
      };
      tx.set(admRef, cleanUndefined(updatedAdm));
      writeTxAuditLog(
        tx,
        db,
        buildAuditRecord(actor, {
          action: 'ADMISSION_INITIAL_OPINION_ATTACHED',
          targetResource: `pnap/admissions/${admissionId}`,
          details: `Parecer inicial anexado ao processo ${adm.processoIndividualNumber || adm.admissionId}.`
        })
      );
      return { admission: updatedAdm, inmate };
    }

    // HOMOLOGATE (Exclusivo Diretor)
    const perm = canHomologateIndividualProcess(actor.user, adm);
    if (!perm.allowed) {
      throw new StateMachineError(403, 'FORBIDDEN', perm.reason);
    }

    const blockingPendencies = (adm.pendingDocumentations || []).filter(
      (p) => p.status !== 'RESOLVIDA' && p.blockingHomologation === true
    );
    if (
      adm.titleValidationStatus === 'IRREGULAR_EM_REVISAO' ||
      blockingPendencies.length > 0
    ) {
      throw new StateMachineError(
        422,
        'HOMOLOGATION_BLOCKED_BY_OPEN_PENDENCIES',
        `Homologação bloqueada: existem pendências impeditivas em aberto (${
          adm.titleValidationStatus === 'IRREGULAR_EM_REVISAO'
            ? 'Título Legitimador IRREGULAR_EM_REVISAO'
            : blockingPendencies.map((p) => p.title).join('; ')
        }).`,
        {
          titleValidationStatus: adm.titleValidationStatus,
          blockingCategories: blockingPendencies.map((p) => p.category)
        }
      );
    }

    const regime = input.initialRegime || 'FECHADO';
    const sigHash = generateDigitalSignatureHash(actor.user, admissionId, nowIso);
    const updatedAdm: AdmissionRecord = {
      ...adm,
      stage: 'HOMOLOGADO',
      homologation: {
        initialRegime: regime,
        homologatedAt: nowIso,
        homologatedByUid: actor.user.uid,
        homologatedByName: actor.user.profile.fullName,
        digitalSignatureHash: sigHash,
        ...(input.notes?.trim() ? { notes: input.notes.trim() } : {})
      },
      stageHistory: [
        ...(adm.stageHistory || []),
        {
          stage: 'HOMOLOGADO',
          timestamp: nowIso,
          actorUid: actor.user.uid,
          actorName: actor.user.profile.fullName,
          actorRole: actor.user.assignments.role,
          detail: `Homologado em regime ${regime} · Assinatura ${sigHash}`
        }
      ]
    };

    const updatedInmate: Inmate = {
      ...inmate,
      admission: {
        ...inmate.admission,
        penalRegime: regime
      },
      version: (inmate.version || 1) + 1,
      updatedAt: nowIso,
      updatedBy: actor.user.profile.fullName
    };

    tx.set(admRef, cleanUndefined(updatedAdm));
    tx.set(inmateRef, cleanUndefined(updatedInmate));
    writeTxAuditLog(
      tx,
      db,
      buildAuditRecord(actor, {
        action: 'ADMISSION_PROCESS_HOMOLOGATED',
        targetResource: `pnap/admissions/${admissionId}`,
        details: `Processo Individual ${adm.processoIndividualNumber || adm.admissionId} homologado por ${actor.user.profile.fullName} (Regime: ${regime} · Assinatura: ${sigHash}).`,
        resultingVersion: updatedInmate.version
      })
    );

    return { admission: updatedAdm, inmate: updatedInmate };
  });
}

// Momento Zero: Registo de Devolução à Procedência por ordem formal (Art. 13.º al. h) e 89.º al. e))
export async function registerOriginReturnAdmissionTransactional(
  db: Firestore,
  actor: ActorContext,
  input: {
    operationId?: string;
    provinceId: ProvinceId;
    establishmentId: string;
    fullName: string;
    matricula?: string;
    mandateNumber?: string;
    courtName?: string;
    escortingOfficerName: string;
    escortingOfficerRank?: string;
    escortingOfficerOrgan?: string;
    originEntity?: string;
    directorReturnOrderRef: string;
    returnReason: string;
    integrityStatus?: PhysicalIntegrityStatus;
    injuryNotes?: string;
    integrityNotes?: string;
  }
): Promise<{ admission: AdmissionRecord; idempotentReplay?: boolean }> {
  const estId = input.establishmentId?.trim() || '';
  if (!isValidProvinceId(input.provinceId) || !estId) {
    throw new StateMachineError(
      400,
      'INVALID_PAYLOAD',
      'Província e estabelecimento são obrigatórios para registar devolução à procedência.'
    );
  }

  const perm = canIssueOriginReturnOrder(actor.user, input.provinceId, estId);
  if (!perm.allowed) {
    throw new StateMachineError(403, 'FORBIDDEN', perm.reason);
  }

  const opId = validateAndNormalizeOperationId(input.operationId);
  if (!opId) {
    throw new StateMachineError(
      400,
      'INVALID_OPERATION_ID',
      'operationId válido e determinístico é obrigatório para devolução à procedência.'
    );
  }

  if (
    !input.directorReturnOrderRef?.trim() ||
    !input.fullName?.trim() ||
    !input.escortingOfficerName?.trim()
  ) {
    throw new StateMachineError(
      400,
      'MISSING_RETURN_DISPATCH',
      'Nome do conduzido, agente condutor e referência do despacho de devolução do Diretor são obrigatórios.'
    );
  }
  if (!input.returnReason?.trim()) {
    throw new StateMachineError(
      400,
      'MISSING_RETURN_REASON',
      'Fundamente formalmente o motivo da devolução à procedência (returnReason).'
    );
  }

  const dlpCheck = validateOperationalTextFields([
    { label: 'operationId', value: opId, maxLength: OPERATIONAL_TEXT_LIMITS.OPERATION_ID_MAX, skipDlp: true },
    { label: 'fullName', value: input.fullName, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
    { label: 'matricula', value: input.matricula, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
    { label: 'mandateNumber', value: input.mandateNumber, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
    { label: 'courtName', value: input.courtName, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
    { label: 'escortingOfficerName', value: input.escortingOfficerName, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
    { label: 'escortingOfficerRank', value: input.escortingOfficerRank, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
    { label: 'escortingOfficerOrgan', value: input.escortingOfficerOrgan, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
    { label: 'originEntity', value: input.originEntity, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
    { label: 'directorReturnOrderRef', value: input.directorReturnOrderRef, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
    { label: 'returnReason', value: input.returnReason, maxLength: OPERATIONAL_TEXT_LIMITS.NOTES_MAX },
    { label: 'injuryNotes', value: input.injuryNotes, maxLength: OPERATIONAL_TEXT_LIMITS.NOTES_MAX },
    { label: 'integrityNotes', value: input.integrityNotes, maxLength: OPERATIONAL_TEXT_LIMITS.NOTES_MAX }
  ]);
  if (!dlpCheck.ok) {
    throw new StateMachineError(400, dlpCheck.code, dlpCheck.message);
  }

  const targetScopeId = `${input.provinceId}:${estId}`;
  const opLockSpec = buildDeterministicOperationLockId('RETURN_ORIGIN', actor.user.uid, opId);
  const computedPayloadHash = buildOriginReturnPayloadHash(actor.user.uid, {
    ...input,
    establishmentId: estId
  } as Record<string, unknown>);

  const nowIso = new Date().toISOString();
  const admissionId = uniqueId('adm-dev');
  const orderNum = input.directorReturnOrderRef.trim() || generateReturnOriginOrderNumber(input.provinceId);
  const resolvedIntegrityStatus: PhysicalIntegrityStatus =
    input.integrityStatus === 'SEM_FERIMENTOS_VISIVEIS' ||
    input.integrityStatus === 'COM_FERIMENTOS' ||
    input.integrityStatus === 'NAO_AVALIADO'
      ? input.integrityStatus
      : 'NAO_AVALIADO';
  const hasVisibleInjuries = resolvedIntegrityStatus === 'COM_FERIMENTOS';

  const urgentComm = hasVisibleInjuries
    ? buildUrgentCommunicationRecord({
        communicationId: uniqueId('comm'),
        trigger: 'COM_FERIMENTOS',
        summary: `Sinalização de ferimentos visíveis na devolução formal à procedência (${orderNum}) de ${input.fullName.trim()}. Assistência médica imediata acionada.`,
        actor: {
          uid: actor.user.uid,
          fullName: actor.user.profile.fullName,
          role: actor.user.assignments.role
        },
        nowIso,
        courtName: input.courtName?.trim(),
        originEntity: input.originEntity?.trim() || input.escortingOfficerOrgan?.trim()
      })
    : undefined;

  const record: AdmissionRecord = {
    admissionId,
    inmateId: `DEV-${Date.now()}`,
    fullName: input.fullName.trim(),
    matricula: input.matricula?.trim() || 'DEVOLVIDO',
    provinceId: input.provinceId,
    establishmentId: estId,
    courtName: input.courtName?.trim() || 'Autoridade Condutora',
    crime: 'Devolução formal à procedência (Despacho da Direção)',
    timestamp: nowIso,
    registeredBy: actor.user.profile.fullName,
    mandateNumber: input.mandateNumber?.trim() || 'N/D',
    stage: 'DEVOLVIDO_PROCEDENCIA',
    lastOperationId: opId,
    processedOperationIds: [opId],
    integrityCheck: {
      integrityStatus: resolvedIntegrityStatus,
      hasVisibleInjuries,
      ...(hasVisibleInjuries ? { acuteHealthFlag: true } : {}),
      ...(input.injuryNotes?.trim() ? { injuryNotes: input.injuryNotes.trim() } : {}),
      ...(input.integrityNotes?.trim() ? { integrityNotes: input.integrityNotes.trim() } : {}),
      ...(input.originEntity?.trim() ? { originEntity: input.originEntity.trim() } : {}),
      returnedToOrigin: true,
      directorReturnOrderRef: orderNum,
      returnReason: input.returnReason.trim(),
      escortingOfficerName: input.escortingOfficerName.trim(),
      ...(input.escortingOfficerRank?.trim() ? { escortingOfficerRank: input.escortingOfficerRank.trim() } : {}),
      ...(input.escortingOfficerOrgan?.trim() ? { escortingOfficerOrgan: input.escortingOfficerOrgan.trim() } : {}),
      checkedAt: nowIso,
      checkedByUid: actor.user.uid,
      checkedByName: actor.user.profile.fullName
    },
    ...(hasVisibleInjuries
      ? {
          medicalTriage72h: {
            status: 'PENDENTE',
            dueAt: computeSla72hDeadline(nowIso),
            immediateRequired: true,
            operationalRiskAlerts: ['Lesões à Entrada · Assistência Médica Imediata Obrigatória']
          }
        }
      : {}),
    ...(urgentComm ? { urgentCommunications: [urgentComm] } : {}),
    stageHistory: [
      {
        stage: 'DEVOLVIDO_PROCEDENCIA',
        timestamp: nowIso,
        actorUid: actor.user.uid,
        actorName: actor.user.profile.fullName,
        actorRole: actor.user.assignments.role,
        detail: `Devolução formal à procedência (${orderNum}) · ${input.escortingOfficerName.trim()}${
          hasVisibleInjuries ? ' · Alerta clínico imediato acionado' : ''
        }`
      }
    ]
  };

  return db.runTransaction(async (tx) => {
    const estRef = db.collection('pnap_establishments').doc(estId);
    const opLockRef = db.collection('pnap_identity_locks').doc(opLockSpec.lockId);
    const [estSnap, opLockSnap] = await Promise.all([tx.get(estRef), tx.get(opLockRef)]);

    if (opLockSnap.exists) {
      const lockData = opLockSnap.data() as Partial<OperationIdempotencyLock>;
      if (
        lockData.recordKind !== 'OPERATION_LOCK' ||
        lockData.opHash !== opLockSpec.opHash ||
        !lockData.admissionId ||
        !lockData.provinceId ||
        !lockData.establishmentId
      ) {
        throw new StateMachineError(
          409,
          'OPERATION_ID_CONFLICT',
          'Conflito de chave de idempotência determinística: documento de controlo inconsistente ou adulterado.'
        );
      }
      if (lockData.uid !== actor.user.uid) {
        throw new StateMachineError(
          403,
          'OPERATION_ID_OWNER_MISMATCH',
          'Chave de idempotência pertence a outro utilizador autenticado.'
        );
      }
      if (lockData.operationType !== 'RETURN_ORIGIN') {
        throw new StateMachineError(
          409,
          'OPERATION_TYPE_MISMATCH',
          'Chave de idempotência associada a outro tipo de operação.'
        );
      }
      if (!canIssueOriginReturnOrder(actor.user, lockData.provinceId, lockData.establishmentId).allowed) {
        throw new StateMachineError(
          403,
          'FORBIDDEN',
          'Sem permissão para aceder ao replay idempotente desta devolução.'
        );
      }
      const replayAdmSnap = await tx.get(db.collection('pnap_admissions').doc(lockData.admissionId));
      if (!replayAdmSnap.exists) {
        throw new StateMachineError(
          409,
          'OPERATION_LOCK_INCONSISTENT',
          'Chave de idempotência existente sem registo consistente de devolução; operação abortada sem duplicar.'
        );
      }
      const replayAdm = replayAdmSnap.data() as AdmissionRecord;
      if (!canIssueOriginReturnOrder(actor.user, replayAdm.provinceId, replayAdm.establishmentId).allowed) {
        throw new StateMachineError(
          403,
          'FORBIDDEN',
          'Sem permissão para aceder ao replay idempotente desta devolução.'
        );
      }
      if (!lockData.payloadHash) {
        throw new StateMachineError(
          409,
          'LEGACY_OPERATION_REQUIRES_REVIEW',
          'Registo operacional legado sem assinatura de payload (payloadHash). Confira a devolução original e utilize um novo operationId após confirmar que não houve duplicação.'
        );
      }
      if (
        lockData.payloadHash !== computedPayloadHash ||
        (lockData.targetId && lockData.targetId !== targetScopeId)
      ) {
        throw new StateMachineError(
          409,
          'OPERATION_ID_CONFLICT',
          'Conflito de idempotência: operationId reutilizado com payload ou alvo distinto da devolução original.'
        );
      }
      return { admission: replayAdm, idempotentReplay: true };
    }

    if (estSnap.exists) {
      const est = estSnap.data() as EstablishmentProfile;
      if (est.provinceId !== input.provinceId) {
        throw new StateMachineError(
          400,
          'ESTABLISHMENT_PROVINCE_MISMATCH',
          'Estabelecimento indicado não pertence à província selecionada.'
        );
      }
      if (!canOperateEstablishment(actor.user, est.provinceId, est.establishmentId)) {
        throw new StateMachineError(
          403,
          'FORBIDDEN',
          'Utilizador sem escopo territorial neste estabelecimento.'
        );
      }
    }

    tx.set(db.collection('pnap_admissions').doc(admissionId), cleanUndefined(record));
    const opLockDoc: OperationIdempotencyLock = {
      lockKey: opLockSpec.lockId,
      recordKind: 'OPERATION_LOCK',
      operationType: 'RETURN_ORIGIN',
      uid: actor.user.uid,
      opHash: opLockSpec.opHash,
      provinceId: input.provinceId,
      establishmentId: estId,
      admissionId,
      targetId: targetScopeId,
      payloadHash: computedPayloadHash,
      createdAt: nowIso
    };
    tx.set(opLockRef, cleanUndefined(opLockDoc));
    writeTxAuditLog(
      tx,
      db,
      buildAuditRecord(actor, {
        action: 'ADMISSION_RETURNED_TO_ORIGIN',
        targetResource: `pnap/admissions/${admissionId}`,
        details: `Entrada devolvida formalmente à procedência (${orderNum}) · admissão=${admissionId} · integridade=${resolvedIntegrityStatus}.`,
        epId: estId,
        docRef: admissionId
      })
    );
    return { admission: record };
  });
}

/**
 * Encaminhamento Jurisdicional Obrigatório para Menor de 16 anos (Lei n.º 38/20, art. 17.º)
 * Regista comunicação urgente configurável e evidência auditável sem alocar cela prisional nem criar FUR prisional comum.
 */
export async function registerJuvenileJurisdictionalReferralTransactional(
  db: Firestore,
  actor: ActorContext,
  input: {
    operationId?: string;
    provinceId: ProvinceId;
    establishmentId: string;
    fullName: string;
    dateOfBirth?: string;
    declaredAgeYears?: number;
    ageVerificationStatus?: AgeVerificationStatus;
    admissionModality?: AdmissionModality;
    legalBasisSummary: string;
    originEntity?: string;
    escortingOfficerName?: string;
    recipientEntityOverride?: string;
  }
): Promise<{
  referral: JuvenileJurisdictionalReferralRecord;
  admission: AdmissionRecord;
  idempotentReplay?: boolean;
}> {
  const estId = input.establishmentId?.trim() || '';
  if (!isValidProvinceId(input.provinceId) || !estId || !input.fullName?.trim()) {
    throw new StateMachineError(
      400,
      'INVALID_PAYLOAD',
      'Província, estabelecimento e nome completo são obrigatórios para encaminhamento jurisdicional.'
    );
  }

  // P2.1: RBAC canónico dentro da função transacional (impede bypass por chamada direta)
  if (!canManagePenalControl(actor.user, input.provinceId, estId)) {
    throw new StateMachineError(
      403,
      'FORBIDDEN',
      `Acesso Negado: Perfil ${actor.user.assignments.role} sem competência de Controlo Penal para encaminhamento jurisdicional em ${input.provinceId.toUpperCase()} / ${estId}.`
    );
  }

  const opId = validateAndNormalizeOperationId(input.operationId);

  // P1.3: DLP & limites de tamanho
  const dlpCheck = validateOperationalTextFields([
    { label: 'operationId', value: opId, maxLength: OPERATIONAL_TEXT_LIMITS.OPERATION_ID_MAX, skipDlp: true },
    { label: 'legalBasisSummary', value: input.legalBasisSummary, maxLength: OPERATIONAL_TEXT_LIMITS.NOTES_MAX },
    { label: 'originEntity', value: input.originEntity, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
    { label: 'escortingOfficerName', value: input.escortingOfficerName, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
    { label: 'recipientEntityOverride', value: input.recipientEntityOverride, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX }
  ]);
  if (!dlpCheck.ok) {
    throw new StateMachineError(400, dlpCheck.code, dlpCheck.message);
  }

  const ageEval = evaluateAdmissionAge({
    dateOfBirth: input.dateOfBirth,
    declaredAgeYears: input.declaredAgeYears,
    ageVerificationStatus: input.ageVerificationStatus
  });
  if (ageEval.ageYears === null || ageEval.ageYears >= 16) {
    throw new StateMachineError(
      422,
      'NOT_UNDER_16_REFERRAL',
      'Encaminhamento jurisdicional por idade inferior a 16 anos aplica-se apenas quando idade apurada < 16.'
    );
  }

  const nowIso = new Date().toISOString();
  const modality = normalizeAdmissionModality(input.admissionModality || 'MANDADO_JUDICIAL_MP');
  const referralId = uniqueId('jur-m16');
  const comm = buildUrgentCommunicationRecord({
    communicationId: uniqueId('comm'),
    trigger: 'MENOR_16',
    modality,
    summary: `Menor de 16 anos (${ageEval.ageYears} anos) apresentado à unidade sem possibilidade legal de internamento prisional. Encaminhado imediatamente à jurisdição competente.`,
    actor: {
      uid: actor.user.uid,
      fullName: actor.user.profile.fullName,
      role: actor.user.assignments.role
    },
    nowIso,
    originEntity: input.originEntity,
    recipientEntityOverride: input.recipientEntityOverride
  });

  const referral: JuvenileJurisdictionalReferralRecord = {
    referralId,
    fullName: input.fullName.trim(),
    ageYears: ageEval.ageYears,
    ageVerificationStatus: ageEval.ageVerificationStatus,
    provinceId: input.provinceId,
    establishmentId: estId,
    admissionModality: modality,
    legalBasisSummary: input.legalBasisSummary?.trim() || 'Apresentação inicial verificada < 16 anos',
    ...(input.originEntity?.trim() ? { originEntity: input.originEntity.trim() } : {}),
    ...(input.escortingOfficerName?.trim()
      ? { escortingOfficerName: input.escortingOfficerName.trim() }
      : {}),
    recipientCourtOrOrgan: comm.recipientEntity,
    protocolNumber: comm.protocolNumber,
    referredAt: nowIso,
    referredByUid: actor.user.uid,
    referredByName: actor.user.profile.fullName,
    urgentCommunications: [comm],
    status: 'ENCAMINHAMENTO_JURISDICIONAL_REGISTADO',
    ...(opId ? { operationId: opId } : {})
  };

  const admissionRecord: AdmissionRecord = {
    admissionId: referralId,
    inmateId: `MENOR16-${Date.now()}`,
    fullName: referral.fullName,
    matricula: 'ENCAMINHAMENTO-MENOR16',
    provinceId: input.provinceId,
    establishmentId: referral.establishmentId,
    courtName: comm.recipientEntity,
    crime: 'Encaminhamento Jurisdicional (Menor < 16 anos · Lei n.º 38/20)',
    timestamp: nowIso,
    registeredBy: actor.user.profile.fullName,
    admissionModality: modality,
    inmateAgeAtEntry: ageEval.ageYears,
    ageVerificationStatus: ageEval.ageVerificationStatus,
    menor18: true,
    stage: 'DEVOLVIDO_PROCEDENCIA',
    urgentCommunications: [comm],
    ...(opId ? { lastOperationId: opId, processedOperationIds: [opId] } : {}),
    juvenileReferral: referral,
    stageHistory: [
      {
        stage: 'DEVOLVIDO_PROCEDENCIA',
        timestamp: nowIso,
        actorUid: actor.user.uid,
        actorName: actor.user.profile.fullName,
        actorRole: actor.user.assignments.role,
        detail: `JUVENILE_JURISDICTIONAL_REFERRAL (${comm.protocolNumber}) -> ${comm.recipientEntity}`
      }
    ]
  };

  const opLockSpec = opId
    ? buildDeterministicOperationLockId('JUVENILE_REFERRAL', actor.user.uid, opId)
    : null;
  const targetScopeId = `${input.provinceId}:${estId}`;
  const computedPayloadHash = opId
    ? buildJuvenileReferralPayloadHash(actor.user.uid, {
        ...input,
        establishmentId: estId
      } as Record<string, unknown>)
    : '';

  return db.runTransaction(async (tx) => {
    const estRef = db.collection('pnap_establishments').doc(estId);
    const opLockRef = opLockSpec
      ? db.collection('pnap_identity_locks').doc(opLockSpec.lockId)
      : null;

    const [estSnap, opLockSnap] = await Promise.all([
      tx.get(estRef),
      opLockRef ? tx.get(opLockRef) : Promise.resolve(null)
    ]);

    if (opLockSpec && opLockSnap && opLockSnap.exists) {
      const lockData = opLockSnap.data() as Partial<OperationIdempotencyLock>;
      if (
        lockData.recordKind !== 'OPERATION_LOCK' ||
        lockData.opHash !== opLockSpec.opHash ||
        !lockData.admissionId ||
        !lockData.provinceId ||
        !lockData.establishmentId
      ) {
        throw new StateMachineError(
          409,
          'OPERATION_ID_CONFLICT',
          'Conflito de chave de idempotência determinística: documento de controlo inconsistente ou adulterado.'
        );
      }
      if (lockData.uid !== actor.user.uid) {
        throw new StateMachineError(
          403,
          'OPERATION_ID_OWNER_MISMATCH',
          'Chave de idempotência pertence a outro utilizador autenticado.'
        );
      }
      if (lockData.operationType !== 'JUVENILE_REFERRAL') {
        throw new StateMachineError(
          409,
          'OPERATION_TYPE_MISMATCH',
          'Chave de idempotência associada a outro tipo de operação.'
        );
      }
      if (!canManagePenalControl(actor.user, lockData.provinceId, lockData.establishmentId)) {
        throw new StateMachineError(403, 'FORBIDDEN', 'Sem permissão para aceder ao encaminhamento repetido.');
      }
      const replayAdmSnap = await tx.get(db.collection('pnap_admissions').doc(lockData.admissionId));
      if (!replayAdmSnap.exists) {
        throw new StateMachineError(
          409,
          'OPERATION_LOCK_INCONSISTENT',
          'Chave de idempotência existente sem registo consistente de encaminhamento; operação abortada sem duplicar.'
        );
      }
      const replayAdm = replayAdmSnap.data() as AdmissionRecord;
      if (!canManagePenalControl(actor.user, replayAdm.provinceId, replayAdm.establishmentId)) {
        throw new StateMachineError(403, 'FORBIDDEN', 'Sem permissão para aceder ao encaminhamento repetido.');
      }
      if (!lockData.payloadHash) {
        throw new StateMachineError(
          409,
          'LEGACY_OPERATION_REQUIRES_REVIEW',
          'Registo operacional legado sem assinatura de payload (payloadHash). Confira o encaminhamento original e utilize um novo operationId após confirmar que não houve duplicação.'
        );
      }
      if (
        lockData.payloadHash !== computedPayloadHash ||
        (lockData.targetId && lockData.targetId !== targetScopeId)
      ) {
        throw new StateMachineError(
          409,
          'OPERATION_ID_CONFLICT',
          'Conflito de idempotência: operationId reutilizado com payload ou alvo distinto do encaminhamento original.'
        );
      }
      const replayReferral: JuvenileJurisdictionalReferralRecord = replayAdm.juvenileReferral || {
        referralId: replayAdm.admissionId,
        fullName: replayAdm.fullName,
        ageYears: replayAdm.inmateAgeAtEntry,
        ageVerificationStatus: replayAdm.ageVerificationStatus || 'CONFIRMADA',
        provinceId: replayAdm.provinceId,
        establishmentId: replayAdm.establishmentId,
        admissionModality: replayAdm.admissionModality || 'MANDADO_JUDICIAL_MP',
        legalBasisSummary: input.legalBasisSummary?.trim() || 'Apresentação inicial verificada < 16 anos',
        recipientCourtOrOrgan: replayAdm.courtName,
        protocolNumber: replayAdm.urgentCommunications?.[0]?.protocolNumber || replayAdm.admissionId,
        referredAt: replayAdm.timestamp,
        referredByUid: actor.user.uid,
        referredByName: replayAdm.registeredBy,
        urgentCommunications: replayAdm.urgentCommunications || [],
        status: 'ENCAMINHAMENTO_JURISDICIONAL_REGISTADO',
        operationId: opId
      };
      return { referral: replayReferral, admission: replayAdm, idempotentReplay: true };
    }

    if (estSnap.exists) {
      const est = estSnap.data() as EstablishmentProfile;
      if (est.provinceId !== input.provinceId) {
        throw new StateMachineError(
          400,
          'ESTABLISHMENT_PROVINCE_MISMATCH',
          'Estabelecimento indicado não pertence à província selecionada.'
        );
      }
      if (!canOperateEstablishment(actor.user, est.provinceId, est.establishmentId)) {
        throw new StateMachineError(
          403,
          'FORBIDDEN',
          'Utilizador sem escopo territorial neste estabelecimento.'
        );
      }
    }

    tx.set(db.collection('pnap_admissions').doc(referralId), cleanUndefined(admissionRecord));
    if (opLockRef && opLockSpec) {
      const opLockDoc: OperationIdempotencyLock = {
        lockKey: opLockSpec.lockId,
        recordKind: 'OPERATION_LOCK',
        operationType: 'JUVENILE_REFERRAL',
        uid: actor.user.uid,
        opHash: opLockSpec.opHash,
        provinceId: input.provinceId,
        establishmentId: referral.establishmentId,
        admissionId: referralId,
        referralId,
        targetId: targetScopeId,
        payloadHash: computedPayloadHash,
        createdAt: nowIso
      };
      tx.set(opLockRef, cleanUndefined(opLockDoc));
    }
    writeTxAuditLog(
      tx,
      db,
      buildAuditRecord(actor, {
        action: 'ADMISSION_MINOR_UNDER_16_JURISDICTIONAL_REFERRAL',
        targetResource: `pnap/admissions/${referralId}`,
        details: `CRÍTICO: Encaminhamento jurisdicional (<16 anos · ${ageEval.ageYears}a) · registo=${referralId} -> ${comm.recipientEntity} (Protocolo ${comm.protocolNumber}). Nenhuma cela prisional alocada.`,
        epId: referral.establishmentId,
        docRef: referralId
      })
    );

    return { referral, admission: admissionRecord };
  });
}

/**
 * Resolução Transacional de Pendências da Ficha de Primeira Entrada com RBAC Granular
 * Inclui promoção atómica de lock (mat-... -> bi-... ou doc alternativo -> bi-...) sem duplicar FUR.
 */
export async function resolveAdmissionPendencyTransactional(
  db: Firestore,
  actor: ActorContext,
  admissionId: string,
  pendencyId: string,
  input: {
    operationId?: string;
    expectedVersion?: number;
    resolutionNote?: string;
    idDocumentType?: IdDocumentType;
    idDocumentNumber?: string;
    biNumber?: string;
    idDocumentValidity?: string;
    dateOfBirth?: string;
    declaredAgeYears?: number;
    ageVerificationStatus?: AgeVerificationStatus;
    crimeCategory?: string;
    penalCodeArticle?: string;
    titleValidationStatus?: LegitimatingTitleStatus;
    mandateNumber?: string;
    courtName?: string;
    mandateIssueDate?: string;
    disposalAuthority?: string;
    integrityStatus?: PhysicalIntegrityStatus;
    integrityNotes?: string;
    confidentialityAcknowledged?: boolean;
    warrantEndorsementStatus?: WarrantEndorsementStatus;
    fatherName?: string;
    motherName?: string;
    filiationStatus?: Extract<AdministrativeFieldStatus, 'PREENCHIDO' | 'NAO_DECLARADO' | 'DESCONHECIDO'>;
    residenceAddress?: string;
    neighborhood?: string;
    residenceStatus?: Extract<AdministrativeFieldStatus, 'PREENCHIDO' | 'NAO_DECLARADO' | 'DESCONHECIDO' | 'SEM_MORADA_FIXA'>;
    emergencyContactName?: string;
    emergencyContactRelationship?: string;
    emergencyContactPhone?: string;
    contactStatus?: Extract<AdministrativeFieldStatus, 'PREENCHIDO' | 'NAO_DECLARADO' | 'DESCONHECIDO' | 'SEM_CONTACTO'>;
  }
): Promise<{ admission: AdmissionRecord; inmate: Inmate; idempotentReplay?: boolean }> {
  const opId = validateAndNormalizeOperationId(input.operationId);

  // P1.3 + A8: DLP & limites de tamanho server-side em todos os campos textuais de regularização
  const dlpCheck = validateOperationalTextFields([
    { label: 'operationId', value: opId, maxLength: OPERATIONAL_TEXT_LIMITS.OPERATION_ID_MAX, skipDlp: true },
    { label: 'resolutionNote', value: input.resolutionNote, maxLength: OPERATIONAL_TEXT_LIMITS.NOTES_MAX },
    { label: 'integrityNotes', value: input.integrityNotes, maxLength: OPERATIONAL_TEXT_LIMITS.NOTES_MAX },
    { label: 'crimeCategory', value: input.crimeCategory, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
    { label: 'penalCodeArticle', value: input.penalCodeArticle, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
    { label: 'mandateNumber', value: input.mandateNumber, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
    { label: 'courtName', value: input.courtName, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
    { label: 'disposalAuthority', value: input.disposalAuthority, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
    { label: 'fatherName', value: input.fatherName, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
    { label: 'motherName', value: input.motherName, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
    { label: 'neighborhood', value: input.neighborhood, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
    { label: 'residenceAddress', value: input.residenceAddress, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
    { label: 'emergencyContactName', value: input.emergencyContactName, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
    {
      label: 'emergencyContactRelationship',
      value: input.emergencyContactRelationship,
      maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX
    },
    {
      label: 'emergencyContactPhone',
      value: input.emergencyContactPhone,
      maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX
    }
  ]);
  if (!dlpCheck.ok) {
    throw new StateMachineError(400, dlpCheck.code, dlpCheck.message);
  }

  const opLockSpec = opId
    ? buildDeterministicOperationLockId('RESOLVE_PENDENCY', actor.user.uid, opId)
    : null;

  return db.runTransaction(async (tx) => {
    const admRef = db.collection('pnap_admissions').doc(admissionId);
    const opLockRef = opLockSpec
      ? db.collection('pnap_identity_locks').doc(opLockSpec.lockId)
      : null;
    const [admSnap, opLockSnap] = await Promise.all([
      tx.get(admRef),
      opLockRef ? tx.get(opLockRef) : Promise.resolve(null)
    ]);

    if (opLockSpec && opLockSnap && opLockSnap.exists) {
      const lockData = opLockSnap.data() as Partial<OperationIdempotencyLock>;
      if (
        lockData.recordKind !== 'OPERATION_LOCK' ||
        lockData.opHash !== opLockSpec.opHash ||
        !lockData.admissionId ||
        !lockData.inmateId ||
        !lockData.targetId
      ) {
        throw new StateMachineError(
          409,
          'OPERATION_ID_CONFLICT',
          'Conflito de chave de idempotência determinística: documento de controlo inconsistente ou adulterado.'
        );
      }
      if (lockData.uid !== actor.user.uid) {
        throw new StateMachineError(
          403,
          'OPERATION_ID_OWNER_MISMATCH',
          'Chave de idempotência pertence a outro utilizador autenticado.'
        );
      }
      if (lockData.operationType !== 'RESOLVE_PENDENCY') {
        throw new StateMachineError(
          409,
          'OPERATION_TYPE_MISMATCH',
          'Chave de idempotência associada a outro tipo de operação.'
        );
      }
      if (lockData.admissionId !== admissionId) {
        throw new StateMachineError(
          409,
          'OPERATION_ID_CONFLICT',
          'Conflito de idempotência: operationId reutilizado para internamento alvo distinto.'
        );
      }
      if (!admSnap.exists) {
        throw new StateMachineError(
          409,
          'OPERATION_LOCK_INCONSISTENT',
          'Chave de idempotência existente sem registo de internamento correspondente; operação abortada sem duplicar.'
        );
      }
      const lockAdm = admSnap.data() as AdmissionRecord;
      const replayedPendency = (lockAdm.pendingDocumentations || []).find(
        (p) => p.pendencyId === lockData.targetId
      );
      if (
        !replayedPendency ||
        replayedPendency.status !== 'RESOLVIDA' ||
        replayedPendency.resolvedByUid !== actor.user.uid
      ) {
        throw new StateMachineError(
          409,
          'OPERATION_LOCK_INCONSISTENT',
          'Chave de idempotência existente sem pendência resolvida consistente; operação abortada sem duplicar.'
        );
      }
      if (pendencyId !== replayedPendency.pendencyId && pendencyId !== replayedPendency.category) {
        throw new StateMachineError(
          409,
          'OPERATION_ID_CONFLICT',
          'Conflito de idempotência: operationId reutilizado para pendência distinta.'
        );
      }
      const permReplay = canResolveAdmissionPendency(actor.user, lockAdm, replayedPendency.category);
      if (!permReplay.allowed) {
        throw new StateMachineError(403, 'FORBIDDEN', permReplay.reason);
      }
      const replayInmateSnap = await tx.get(db.collection('pnap_inmates').doc(lockAdm.inmateId));
      if (!replayInmateSnap.exists) {
        throw new StateMachineError(
          409,
          'OPERATION_LOCK_INCONSISTENT',
          'Chave de idempotência existente sem FUR consistente associada; operação abortada.'
        );
      }
      const replayPayloadHash = buildResolvePendencyPayloadHash(
        actor.user.uid,
        admissionId,
        replayedPendency.pendencyId,
        input as Record<string, unknown>
      );
      if (!lockData.payloadHash || !replayedPendency.payloadHash) {
        throw new StateMachineError(
          409,
          'LEGACY_OPERATION_REQUIRES_REVIEW',
          'Registo operacional legado de pendência sem assinatura de payload (payloadHash). Confira o registo original e utilize um novo operationId após confirmar que não houve duplicação.'
        );
      }
      if (
        lockData.payloadHash !== replayPayloadHash ||
        replayedPendency.payloadHash !== replayPayloadHash
      ) {
        throw new StateMachineError(
          409,
          'OPERATION_ID_CONFLICT',
          'Conflito de idempotência: operationId reutilizado com payload distinto da resolução original.'
        );
      }
      return {
        admission: lockAdm,
        inmate: replayInmateSnap.data() as Inmate,
        idempotentReplay: true
      };
    }

    if (!admSnap.exists) {
      throw new StateMachineError(404, 'ADMISSION_NOT_FOUND', 'Registo de internamento não encontrado.');
    }
    const adm = admSnap.data() as AdmissionRecord;
    const inmateRef = db.collection('pnap_inmates').doc(adm.inmateId);
    const procsRef = inmateRef.collection('judicial_processes');
    const indexRef = db.collection('pnap_national_inmate_index').doc(adm.inmateId);

    const pendingList = adm.pendingDocumentations || [];

    // Fallback para registos legados sem opLock em pnap_identity_locks, exigindo igualdade estrita de uid/alvo/payload
    if (opId) {
      const replayedPendency = pendingList.find((p) => p.operationId === opId);
      if (replayedPendency) {
        if (replayedPendency.resolvedByUid && replayedPendency.resolvedByUid !== actor.user.uid) {
          throw new StateMachineError(
            403,
            'OPERATION_ID_OWNER_MISMATCH',
            'Chave de idempotência pertence a outro utilizador autenticado.'
          );
        }
        if (pendencyId !== replayedPendency.pendencyId && pendencyId !== replayedPendency.category) {
          throw new StateMachineError(
            409,
            'OPERATION_ID_CONFLICT',
            'Conflito de idempotência: operationId reutilizado para pendência distinta.'
          );
        }
        const replayPayloadHash = buildResolvePendencyPayloadHash(
          actor.user.uid,
          admissionId,
          replayedPendency.pendencyId,
          input as Record<string, unknown>
        );
        if (!replayedPendency.payloadHash) {
          throw new StateMachineError(
            409,
            'LEGACY_OPERATION_REQUIRES_REVIEW',
            'Registo legado de pendência sem assinatura de payload (payloadHash). Confira o registo original e utilize um novo operationId após confirmar que não houve duplicação.'
          );
        }
        if (replayedPendency.payloadHash !== replayPayloadHash) {
          throw new StateMachineError(
            409,
            'OPERATION_ID_CONFLICT',
            'Conflito de idempotência: operationId reutilizado com payload distinto da resolução original.'
          );
        }
        const permReplay = canResolveAdmissionPendency(actor.user, adm, replayedPendency.category);
        if (!permReplay.allowed) {
          throw new StateMachineError(403, 'FORBIDDEN', permReplay.reason);
        }
        const replayInmateSnap = await tx.get(inmateRef);
        if (!replayInmateSnap.exists) {
          throw new StateMachineError(
            409,
            'OPERATION_LOCK_INCONSISTENT',
            'Chave de idempotência existente sem FUR consistente associada; operação abortada.'
          );
        }
        return {
          admission: adm,
          inmate: replayInmateSnap.data() as Inmate,
          idempotentReplay: true
        };
      }
    }

    const targetPendency =
      pendingList.find((p) => p.pendencyId === pendencyId) ||
      pendingList.find((p) => p.category === pendencyId && p.status !== 'RESOLVIDA') ||
      pendingList.find((p) => p.category === pendencyId);

    if (!targetPendency) {
      throw new StateMachineError(404, 'PENDENCY_NOT_FOUND', 'Pendência não encontrada neste internamento.');
    }

    const perm = canResolveAdmissionPendency(actor.user, adm, targetPendency.category);
    if (!perm.allowed) {
      throw new StateMachineError(403, 'FORBIDDEN', perm.reason);
    }

    // P1.2: Rejeitar re-resolução de pendência já resolvida com 409
    if (targetPendency.status === 'RESOLVIDA') {
      throw new StateMachineError(
        409,
        'PENDENCY_ALREADY_RESOLVED',
        `Pendência ${targetPendency.category} (${targetPendency.pendencyId}) já foi regularizada anteriormente.`
      );
    }

    // P1.1: Validar IdDocumentType e targetLockKey ANTES de qualquer acesso adicional a locks no Firestore
    const category = targetPendency.category;
    let resolvedIdDocType: IdDocumentType = 'BI';
    let resolvedIdRawNum = '';
    let resolvedTargetLockKey = '';
    if (category === 'IDENTIFICACAO') {
      const candidateType = input.idDocumentType ?? 'BI';
      if (!isValidIdDocumentType(candidateType) || candidateType === 'SEM_DOCUMENTO') {
        throw new StateMachineError(
          400,
          'INVALID_IDENTITY_DOCUMENT',
          `Tipo de documento de identificação inválido (${String(candidateType)}). Utilize BI ou documento alternativo válido (PASSAPORTE, CEDULA_PESSOAL, CARTAO_RESIDENTE, OUTRO).`
        );
      }
      resolvedIdRawNum = (
        candidateType === 'BI'
          ? input.biNumber || input.idDocumentNumber || ''
          : input.idDocumentNumber || input.biNumber || ''
      ).trim();
      if (!isMeaningfulBi(resolvedIdRawNum)) {
        throw new StateMachineError(
          400,
          'INVALID_IDENTITY_DOCUMENT',
          'Informe um número de B.I. ou documento alternativo válido para regularizar a identificação.'
        );
      }
      resolvedIdDocType = candidateType;
      const nextBiLockKey =
        candidateType === 'BI' ? buildIdentityLockKey(resolvedIdRawNum, adm.matricula) : null;
      const nextAltLockKey = buildAlternativeDocLockKey(candidateType, resolvedIdRawNum);
      resolvedTargetLockKey = nextBiLockKey || nextAltLockKey || '';
      if (!resolvedTargetLockKey) {
        throw new StateMachineError(
          400,
          'INVALID_IDENTITY_DOCUMENT',
          'Não foi possível derivar a chave canónica do documento de identificação informado.'
        );
      }
    }

    // P1.2: Validar pré-condições de conteúdo para SIGILO_CLINICO e pendências administrativas antes de mutar
    if (category === 'SIGILO_CLINICO' && input.confidentialityAcknowledged !== true) {
      throw new StateMachineError(
        400,
        'CONFIDENTIALITY_ACK_REQUIRED',
        'A regularização de SIGILO_CLINICO exige confirmação explícita (confidentialityAcknowledged: true).'
      );
    }

    const [inmateSnap, procsSnap, indexSnap] = await Promise.all([
      tx.get(inmateRef),
      tx.get(procsRef),
      tx.get(indexRef)
    ]);
    if (!inmateSnap.exists) {
      throw new StateMachineError(404, 'INMATE_NOT_FOUND', 'FUR associada não encontrada.');
    }
    const inmate = inmateSnap.data() as Inmate;

    if (input.expectedVersion !== undefined) {
      assertExpectedVersion(inmate, input.expectedVersion, { required: false });
    }

    const nowIso = new Date().toISOString();

    let updatedInmate: Inmate = { ...inmate };
    let updatedAdm: AdmissionRecord = { ...adm };
    let newUrgentComm: UrgentCommunicationRecord | undefined;

    if (category === 'IDENTIFICACAO') {
      const targetDocType = resolvedIdDocType;
      const rawNum = resolvedIdRawNum;
      const targetLockKey = resolvedTargetLockKey;
      const existingTargetLockSnap = await tx.get(
        db.collection('pnap_identity_locks').doc(targetLockKey)
      );
      if (existingTargetLockSnap.exists) {
        const lockData = existingTargetLockSnap.data() as IdentityLock;
        if (lockData.inmateId !== inmate.inmateId) {
          throw new StateMachineError(
            409,
            'IDENTITY_CONFLICT',
            `Documento (${targetDocType} ${rawNum}) já está associado à FUR ${lockData.matricula}.`,
            { existingInmateId: lockData.inmateId, matricula: lockData.matricula }
          );
        }
      }

      const oldLockKey =
        inmate.identityLockKey ||
        buildIdentityLockKey(inmate.profile.biNumber, inmate.profile.matricula);
      const oldAltLockKey = inmate.alternativeDocLockKey;
      const prevMatLockKey = buildIdentityLockKey('', inmate.profile.matricula);
      const prevCompactMatLockKey = buildCompactMatriculaLockKey(inmate.profile.matricula);

      const promotedLock: IdentityLock = {
        lockKey: targetLockKey,
        inmateId: inmate.inmateId,
        matricula: inmate.profile.matricula,
        normalizedMatricula: normalizeCanonicalIdentityCode(inmate.profile.matricula),
        normalizedBiNumber: normalizeCanonicalIdentityCode(rawNum),
        idDocumentType: targetDocType,
        normalizedDocumentNumber: normalizeCanonicalIdentityCode(rawNum),
        fullNameNormalized: inmate.profile.fullName.trim().toUpperCase(),
        activeCustodyState: resolveEffectiveCustodyState(inmate),
        lastUpdated: nowIso
      };
      tx.set(db.collection('pnap_identity_locks').doc(targetLockKey), cleanUndefined(promotedLock));

      if (targetDocType === 'BI') {
        if (oldLockKey && oldLockKey !== targetLockKey && oldLockKey.startsWith('mat-')) {
          tx.delete(db.collection('pnap_identity_locks').doc(oldLockKey));
        }
        if (prevMatLockKey !== targetLockKey && prevMatLockKey !== oldLockKey) {
          const matSnap = await tx.get(db.collection('pnap_identity_locks').doc(prevMatLockKey));
          if (matSnap.exists && (matSnap.data() as IdentityLock).inmateId === inmate.inmateId) {
            tx.delete(db.collection('pnap_identity_locks').doc(prevMatLockKey));
          }
        }
        if (
          prevCompactMatLockKey !== targetLockKey &&
          prevCompactMatLockKey !== oldLockKey &&
          prevCompactMatLockKey !== prevMatLockKey
        ) {
          const cMatSnap = await tx.get(
            db.collection('pnap_identity_locks').doc(prevCompactMatLockKey)
          );
          if (cMatSnap.exists && (cMatSnap.data() as IdentityLock).inmateId === inmate.inmateId) {
            tx.delete(db.collection('pnap_identity_locks').doc(prevCompactMatLockKey));
          }
        }
        if (oldAltLockKey && oldAltLockKey !== targetLockKey) {
          const oldAltSnap = await tx.get(db.collection('pnap_identity_locks').doc(oldAltLockKey));
          if (oldAltSnap.exists && (oldAltSnap.data() as IdentityLock).inmateId === inmate.inmateId) {
            tx.delete(db.collection('pnap_identity_locks').doc(oldAltLockKey));
          }
          delete updatedInmate.alternativeDocLockKey;
        }
      } else if (oldAltLockKey && oldAltLockKey !== targetLockKey) {
        const oldAltSnap = await tx.get(db.collection('pnap_identity_locks').doc(oldAltLockKey));
        if (oldAltSnap.exists && (oldAltSnap.data() as IdentityLock).inmateId === inmate.inmateId) {
          tx.delete(db.collection('pnap_identity_locks').doc(oldAltLockKey));
        }
      }

      updatedInmate.profile = {
        ...updatedInmate.profile,
        idDocumentType: targetDocType,
        idDocumentNumber: rawNum,
        ...(targetDocType === 'BI' ? { biNumber: rawNum } : {}),
        ...(input.idDocumentValidity?.trim()
          ? { idDocumentValidity: input.idDocumentValidity.trim() }
          : {})
      };
      if (targetDocType === 'BI') {
        updatedInmate.identityLockKey = targetLockKey;
      } else {
        updatedInmate.alternativeDocLockKey = targetLockKey;
      }

      // P2.3: Sincronizar campos documentais em AdmissionRecord
      updatedAdm.idDocumentType = targetDocType;
      updatedAdm.idDocumentNumber = rawNum;
      if (targetDocType === 'BI') {
        updatedAdm.biNumber = rawNum;
      }
    } else if (category === 'DOCUMENTACAO_PENAL') {
      const crimeCat = input.crimeCategory?.trim() || '';
      const art = input.penalCodeArticle?.trim() || '';
      if (!isMeaningfulText(crimeCat) || !isMeaningfulText(art)) {
        throw new StateMachineError(
          400,
          'MISSING_CPA_CLASSIFICATION',
          'Categoria criminal e artigo do CPA válidos são obrigatórios para concluir a tipificação penal.'
        );
      }
      updatedInmate.legal = {
        ...updatedInmate.legal,
        crimeCategory: crimeCat,
        penalCodeArticle: art,
        penalClassificationStatus: 'CLASSIFICADA_CPA'
      };
      updatedInmate.admission = {
        ...updatedInmate.admission,
        penalClassificationStatus: 'CLASSIFICADA_CPA'
      };
      updatedAdm.crime = crimeCat;
      updatedAdm.penalClassificationStatus = 'CLASSIFICADA_CPA';

      for (const pDoc of procsSnap.docs) {
        const proc = pDoc.data() as JudicialProcess;
        if (proc.isActive) {
          tx.set(
            procsRef.doc(proc.processId),
            cleanUndefined({
              ...proc,
              crimeCategory: crimeCat,
              penalCodeArticle: art,
              updatedAt: nowIso,
              updatedBy: actor.user.profile.fullName
            })
          );
        }
      }
    } else if (category === 'TITULO_LEGITIMADOR') {
      const nextStatus = input.titleValidationStatus || 'VALIDO';
      const modality = normalizeAdmissionModality(adm.admissionModality || 'MANDADO_JUDICIAL_MP');
      const vRes = validateAdmissionTitleByModality({
        modality,
        mandateNumber: input.mandateNumber ?? adm.mandateNumber,
        courtName: input.courtName ?? adm.courtName,
        disposalAuthority: input.disposalAuthority ?? adm.disposalAuthority,
        mandateIssueDate: input.mandateIssueDate ?? adm.mandateIssueDate,
        escortingOfficerName: adm.integrityCheck?.escortingOfficerName,
        escortingOfficerOrgan: adm.integrityCheck?.escortingOfficerOrgan,
        originEntity: adm.integrityCheck?.originEntity,
        requestedTitleStatus: nextStatus
      });
      if (!vRes.ok) {
        throw new StateMachineError(
          vRes.statusCode || 422,
          vRes.code || 'INVALID_LEGITIMATING_TITLE_DECLARATION',
          vRes.message || 'Elementos insuficientes para validar o título legitimador.'
        );
      }
      const nextMandate = (input.mandateNumber ?? adm.mandateNumber ?? '').trim();
      const nextCourt = (input.courtName ?? adm.courtName ?? '').trim();
      const nextIssueDate = (input.mandateIssueDate ?? adm.mandateIssueDate ?? '').trim();
      updatedInmate.legal = {
        ...updatedInmate.legal,
        titleValidationStatus: vRes.resolvedTitleStatus
      };
      updatedInmate.admission = {
        ...updatedInmate.admission,
        mandateNumber: nextMandate,
        courtName: nextCourt,
        ...(nextIssueDate ? { mandateIssueDate: nextIssueDate } : {}),
        titleValidationStatus: vRes.resolvedTitleStatus
      };
      updatedAdm.mandateNumber = nextMandate;
      updatedAdm.courtName = nextCourt;
      if (nextIssueDate) updatedAdm.mandateIssueDate = nextIssueDate;
      updatedAdm.titleValidationStatus = vRes.resolvedTitleStatus;
    } else if (category === 'INTEGRIDADE_AVALIACAO') {
      const nextIntegrity = input.integrityStatus || 'SEM_FERIMENTOS_VISIVEIS';
      const hasInj = nextIntegrity === 'COM_FERIMENTOS';
      updatedAdm.integrityCheck = {
        ...(adm.integrityCheck || {
          checkedAt: nowIso,
          checkedByUid: actor.user.uid,
          checkedByName: actor.user.profile.fullName
        }),
        integrityStatus: nextIntegrity,
        hasVisibleInjuries: hasInj,
        ...(hasInj ? { acuteHealthFlag: true } : {}),
        ...(input.integrityNotes?.trim() ? { integrityNotes: input.integrityNotes.trim() } : {})
      };
      if (hasInj) {
        newUrgentComm = buildUrgentCommunicationRecord({
          communicationId: uniqueId('comm'),
          trigger: 'COM_FERIMENTOS',
          modality: adm.admissionModality,
          summary: `Avaliação posterior detetou COM_FERIMENTOS para ${inmate.profile.fullName} (${inmate.profile.matricula}).`,
          actor: {
            uid: actor.user.uid,
            fullName: actor.user.profile.fullName,
            role: actor.user.assignments.role
          },
          nowIso,
          courtName: adm.courtName
        });
        updatedAdm.medicalTriage72h = {
          ...(adm.medicalTriage72h || { status: 'PENDENTE', dueAt: computeSla72hDeadline(adm.timestamp) }),
          immediateRequired: true
        };
      }
    } else if (category === 'SIGILO_CLINICO') {
      updatedInmate.healthAlerts = {
        ...(updatedInmate.healthAlerts || {
          hasActiveAlerts: false,
          infectiousRisk: false,
          suicideRisk: false,
          mobilityRestricted: false,
          allergyFlags: [],
          dietFlags: []
        }),
        confidentialityAcknowledged: true,
        confidentialityAckStatus: 'CONFIRMADO'
      };
    } else if (category === 'AVERBAMENTO_MANDADO') {
      const nextEndorse = input.warrantEndorsementStatus || 'AVERBADO';
      updatedAdm.integrityCheck = {
        ...(adm.integrityCheck || {
          checkedAt: nowIso,
          checkedByUid: actor.user.uid,
          checkedByName: actor.user.profile.fullName
        }),
        warrantEndorsementStatus: nextEndorse,
        warrantReverseEndorsed: nextEndorse === 'AVERBADO'
      };
    } else if (category === 'IDADE_APURAMENTO') {
      const ageEval = evaluateAdmissionAge({
        dateOfBirth: input.dateOfBirth,
        declaredAgeYears: input.declaredAgeYears,
        ageVerificationStatus: input.ageVerificationStatus || 'CONFIRMADA'
      });
      if (ageEval.isUnder16) {
        throw new StateMachineError(
          422,
          'MINOR_UNDER_16_JURISDICTIONAL_REFERRAL',
          `Idade apurada (${ageEval.ageYears} anos) inferior a 16 anos. Utilizar encaminhamento jurisdicional imediato.`
        );
      }
      if (ageEval.ageYears === null) {
        throw new StateMachineError(400, 'INVALID_AGE_DATA', 'Informe data de nascimento ou idade documentada válida.');
      }
      updatedInmate.profile = {
        ...updatedInmate.profile,
        ...(input.dateOfBirth ? { dateOfBirth: input.dateOfBirth } : {}),
        ageYearsAtEntry: ageEval.ageYears,
        ageVerificationStatus: ageEval.ageVerificationStatus,
        menor18: ageEval.menor18
      };
      updatedAdm.inmateAgeAtEntry = ageEval.ageYears;
      updatedAdm.ageVerificationStatus = ageEval.ageVerificationStatus;
      updatedAdm.menor18 = ageEval.menor18;
    } else if (category === 'ADMINISTRATIVO_FILIACAO') {
      // P1.2: Bloquear resolução vazia {} sem dados de filiação efetivos
      const nextFather =
        input.fatherName !== undefined ? input.fatherName.trim() : updatedInmate.profile.fatherName?.trim() || '';
      const nextMother =
        input.motherName !== undefined ? input.motherName.trim() : updatedInmate.profile.motherName?.trim() || '';
      const targetFilStatus = input.filiationStatus || 'PREENCHIDO';
      if (
        (input.fatherName === undefined && input.motherName === undefined) ||
        (targetFilStatus === 'PREENCHIDO' && !isMeaningfulText(nextFather) && !isMeaningfulText(nextMother))
      ) {
        throw new StateMachineError(
          400,
          'MISSING_FILIATION_DATA',
          'Informe pelo menos o nome do pai ou da mãe válido para regularizar a filiação.'
        );
      }
      updatedInmate.profile = {
        ...updatedInmate.profile,
        ...(input.fatherName !== undefined ? { fatherName: nextFather } : {}),
        ...(input.motherName !== undefined ? { motherName: nextMother } : {}),
        filiationStatus: targetFilStatus
      };
    } else if (category === 'ADMINISTRATIVO_MORADA') {
      // P1.2: Bloquear resolução vazia {} sem dados de morada efetivos
      const nextNeighborhood =
        input.neighborhood !== undefined
          ? input.neighborhood.trim()
          : updatedInmate.profile.neighborhood?.trim() || '';
      const nextAddress =
        input.residenceAddress !== undefined
          ? input.residenceAddress.trim()
          : updatedInmate.profile.residenceAddress?.trim() || '';
      const targetResStatus = input.residenceStatus || 'PREENCHIDO';
      if (
        (input.neighborhood === undefined && input.residenceAddress === undefined) ||
        (targetResStatus === 'PREENCHIDO' && !isMeaningfulText(nextNeighborhood) && !isMeaningfulText(nextAddress))
      ) {
        throw new StateMachineError(
          400,
          'MISSING_RESIDENCE_DATA',
          'Informe bairro ou endereço de residência válido para regularizar a morada.'
        );
      }
      updatedInmate.profile = {
        ...updatedInmate.profile,
        ...(input.neighborhood !== undefined ? { neighborhood: nextNeighborhood } : {}),
        ...(input.residenceAddress !== undefined ? { residenceAddress: nextAddress } : {}),
        residenceStatus: targetResStatus
      };
    } else if (category === 'ADMINISTRATIVO_CONTACTO') {
      // P1.2: Bloquear resolução vazia {} sem dados de contacto familiar efetivos
      const nextName =
        input.emergencyContactName !== undefined
          ? input.emergencyContactName.trim()
          : updatedInmate.profile.emergencyContact?.name?.trim() || '';
      const nextPhone =
        input.emergencyContactPhone !== undefined
          ? input.emergencyContactPhone.trim()
          : updatedInmate.profile.emergencyContact?.phone?.trim() || '';
      const nextRel =
        input.emergencyContactRelationship !== undefined
          ? input.emergencyContactRelationship.trim()
          : updatedInmate.profile.emergencyContact?.relationship?.trim() || 'Familiar';
      const targetContactStatus = input.contactStatus || 'PREENCHIDO';
      if (
        (input.emergencyContactName === undefined && input.emergencyContactPhone === undefined) ||
        (targetContactStatus === 'PREENCHIDO' && (!isMeaningfulText(nextName) || !isMeaningfulText(nextPhone)))
      ) {
        throw new StateMachineError(
          400,
          'MISSING_CONTACT_DATA',
          'Informe nome e telefone válidos do contacto familiar/emergência para regularizar o contacto.'
        );
      }
      updatedInmate.profile = {
        ...updatedInmate.profile,
        emergencyContact: {
          name: nextName,
          relationship: nextRel,
          phone: nextPhone
        },
        contactStatus: targetContactStatus
      };
      updatedAdm.familyContactSummary = `${nextName} (${nextRel}) · ${nextPhone}`;
    }

    const computedPayloadHash = opId
      ? buildResolvePendencyPayloadHash(
          actor.user.uid,
          admissionId,
          targetPendency.pendencyId,
          input as Record<string, unknown>
        )
      : '';

    const updatedPendingDocs = pendingList.map((p) =>
      p.pendencyId === targetPendency.pendencyId
        ? {
            ...p,
            status: 'RESOLVIDA' as const,
            resolvedAt: nowIso,
            resolvedByUid: actor.user.uid,
            resolvedByName: actor.user.profile.fullName,
            resolvedByRole: actor.user.assignments.role,
            ...(input.resolutionNote?.trim() ? { resolutionNote: input.resolutionNote.trim() } : {}),
            ...(opId ? { operationId: opId, payloadHash: computedPayloadHash } : {})
          }
        : p
    );

    if (newUrgentComm) {
      updatedAdm.urgentCommunications = [newUrgentComm, ...(updatedAdm.urgentCommunications || [])];
      updatedInmate.urgentCommunications = [
        newUrgentComm,
        ...(updatedInmate.urgentCommunications || [])
      ];
    }

    updatedAdm.pendingDocumentations = updatedPendingDocs;
    if (opId) {
      updatedAdm.processedOperationIds = [
        ...(adm.processedOperationIds || []).slice(-19),
        opId
      ];
    }
    updatedInmate.pendingDocumentations = updatedPendingDocs;
    updatedInmate.version = (inmate.version || 1) + 1;
    updatedInmate.updatedAt = nowIso;
    updatedInmate.updatedBy = actor.user.profile.fullName;

    tx.set(admRef, cleanUndefined(updatedAdm));
    tx.set(inmateRef, cleanUndefined(updatedInmate));
    if (opLockRef && opLockSpec) {
      const opLockDoc: OperationIdempotencyLock = {
        lockKey: opLockSpec.lockId,
        recordKind: 'OPERATION_LOCK',
        operationType: 'RESOLVE_PENDENCY',
        uid: actor.user.uid,
        opHash: opLockSpec.opHash,
        provinceId: adm.provinceId,
        establishmentId: adm.establishmentId,
        admissionId,
        inmateId: adm.inmateId,
        targetId: targetPendency.pendencyId,
        payloadHash: computedPayloadHash,
        createdAt: nowIso
      };
      tx.set(opLockRef, cleanUndefined(opLockDoc));
    }
    if (indexSnap.exists) {
      tx.set(
        indexRef,
        cleanUndefined(
          buildBuiltNationalIndexRecord(
            updatedInmate,
            (indexSnap.data() as NationalInmateIndexItem).establishmentName || updatedInmate.establishmentId,
            updatedInmate.cellId,
            nowIso
          )
        )
      );
    }

    writeTxAuditLog(
      tx,
      db,
      buildAuditRecord(actor, {
        action: 'ADMISSION_PENDENCY_RESOLVED',
        targetResource: `pnap/admissions/${admissionId}/pendencies/${targetPendency.pendencyId}`,
        details: `Pendência [${category}] resolvida por ${actor.user.profile.fullName} (${actor.user.assignments.role}) na FUR ${updatedInmate.profile.matricula}.`,
        resultingVersion: updatedInmate.version,
        furId: updatedInmate.inmateId,
        epId: updatedInmate.establishmentId,
        docRef: admissionId
      })
    );

    return { admission: updatedAdm, inmate: updatedInmate };
  });
}

// Blocos C & D: Psicologia (Entrevista Primária) e Reabilitação (Entrevista Social & Compartimentação 30d)
export async function recordAdmissionPsychologyOrRehabTransactional(
  db: Firestore,
  actor: ActorContext,
  admissionId: string,
  input:
    | {
        mode: 'PSYCHOLOGY';
        psychicState: PsychicStateClassification;
        selfHarmRisk: boolean;
        withdrawalSigns: boolean;
        psychoticEpisodeSigns: boolean;
        observations: string;
        referredToRehabilitation: boolean;
      }
    | {
        mode: 'REHABILITATION';
        familyEnvironment: string;
        effectiveEducation: string;
        leituraEscrita?: 'DOMINA' | 'ELEMENTAR' | 'ANALFABETO';
        profissaoAnterior?: string;
        workAptitude: string;
        aptidoes?: string[];
        contactosFamiliares?: string;
        necessidadesEscolares?: string;
        necessidadesLaborais?: string;
        familiaDelitiva?: RehabilitationCrimeFamilyBucket;
        socioEconomicStatus: string;
        internalConflictsOrCoDefendants?: string;
        observationPavilion30DaysConfirmed: boolean;
        recommendedDefinitiveBlock?: DefinitiveBlockCode;
        isPrimaryOffender?: boolean;
        isPregnant8thMonth?: boolean;
        hasChildUnder3Years?: boolean;
        mandatorySeparationsApplied?: string[];
        operationId?: string;
        expectedVersion?: number;
      }
): Promise<{ admission: AdmissionRecord; inmate: Inmate; idempotentReplay?: boolean }> {
  const dlpCheck = validateOperationalTextFields(
    input.mode === 'PSYCHOLOGY'
      ? [{ label: 'observations', value: input.observations, maxLength: OPERATIONAL_TEXT_LIMITS.NOTES_MAX }]
      : [
          { label: 'operationId', value: input.operationId, maxLength: OPERATIONAL_TEXT_LIMITS.OPERATION_ID_MAX, skipDlp: true },
          { label: 'familyEnvironment', value: input.familyEnvironment, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
          { label: 'effectiveEducation', value: input.effectiveEducation, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
          { label: 'profissaoAnterior', value: input.profissaoAnterior, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
          { label: 'workAptitude', value: input.workAptitude, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
          { label: 'socioEconomicStatus', value: input.socioEconomicStatus, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
          { label: 'contactosFamiliares', value: input.contactosFamiliares, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
          { label: 'necessidadesEscolares', value: input.necessidadesEscolares, maxLength: OPERATIONAL_TEXT_LIMITS.NOTES_MAX },
          { label: 'necessidadesLaborais', value: input.necessidadesLaborais, maxLength: OPERATIONAL_TEXT_LIMITS.NOTES_MAX },
          {
            label: 'internalConflictsOrCoDefendants',
            value: input.internalConflictsOrCoDefendants,
            maxLength: OPERATIONAL_TEXT_LIMITS.NOTES_MAX
          },
          ...(input.aptidoes || []).map((a, idx) => ({
            label: `aptidoes[${idx}]`,
            value: a,
            maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX
          }))
        ]
  );
  if (!dlpCheck.ok) {
    throw new StateMachineError(400, dlpCheck.code, dlpCheck.message);
  }

  return db.runTransaction(async (tx) => {
    const admRef = db.collection('pnap_admissions').doc(admissionId);
    const admSnap = await tx.get(admRef);
    if (!admSnap.exists) {
      throw new StateMachineError(404, 'ADMISSION_NOT_FOUND', 'Registo de internamento não encontrado.');
    }
    const adm = admSnap.data() as AdmissionRecord;
    const inmateRef = db.collection('pnap_inmates').doc(adm.inmateId);
    const inmateSnap = await tx.get(inmateRef);
    if (!inmateSnap.exists) {
      throw new StateMachineError(404, 'INMATE_NOT_FOUND', 'FUR associada não encontrada.');
    }
    const inmate = inmateSnap.data() as Inmate;
    const nowIso = new Date().toISOString();

    if (input.mode === 'PSYCHOLOGY') {
      const perm = canRecordPsychologyInterview(actor.user, adm);
      if (!perm.allowed) throw new StateMachineError(403, 'FORBIDDEN', perm.reason);

      const psychologyInterview: AdmissionPsychologyInterview = {
        psychicState: input.psychicState,
        selfHarmRisk: Boolean(input.selfHarmRisk),
        withdrawalSigns: Boolean(input.withdrawalSigns),
        psychoticEpisodeSigns: Boolean(input.psychoticEpisodeSigns),
        observations: input.observations?.trim() || 'Entrevista psicológica primária concluída.',
        referredToRehabilitation: Boolean(input.referredToRehabilitation ?? true),
        interviewedAt: nowIso,
        interviewedByUid: actor.user.uid,
        interviewedByName: actor.user.profile.fullName
      };

      const nextAlerts = [...(adm.medicalTriage72h?.operationalRiskAlerts || [])];
      if (input.selfHarmRisk) nextAlerts.push('Risco Autoagressão (Psicologia)');
      if (input.withdrawalSigns) nextAlerts.push('Sinais Abstinência');
      if (input.psychoticEpisodeSigns) nextAlerts.push('Acompanhamento Psíquico Urgente');

      const updatedAdm: AdmissionRecord = {
        ...adm,
        psychologyInterview,
        medicalTriage72h: {
          status: adm.medicalTriage72h?.status || 'PENDENTE',
          dueAt: adm.medicalTriage72h?.dueAt || computeSla72hDeadline(adm.timestamp),
          ...(adm.medicalTriage72h || {}),
          ...(nextAlerts.length > 0 ? { operationalRiskAlerts: Array.from(new Set(nextAlerts)) } : {})
        },
        stageHistory: [
          ...(adm.stageHistory || []),
          {
            stage: adm.stage || 'CELA_TRIAGEM_ATRIBUIDA',
            timestamp: nowIso,
            actorUid: actor.user.uid,
            actorName: actor.user.profile.fullName,
            actorRole: actor.user.assignments.role,
            detail: `Psicologia: ${input.psychicState}${input.referredToRehabilitation ? ' · Encaminhado Reabilitação' : ''}`
          }
        ]
      };

      const updatedInmate: Inmate = {
        ...inmate,
        healthAlerts: {
          ...(inmate.healthAlerts || {
            hasActiveAlerts: false,
            infectiousRisk: false,
            suicideRisk: false,
            mobilityRestricted: false,
            allergyFlags: [],
            dietFlags: []
          }),
          hasActiveAlerts:
            Boolean(input.selfHarmRisk || input.psychoticEpisodeSigns) ||
            Boolean(inmate.healthAlerts?.hasActiveAlerts),
          suicideRisk: Boolean(input.selfHarmRisk || inmate.healthAlerts?.suicideRisk)
        },
        version: (inmate.version || 1) + 1,
        updatedAt: nowIso,
        updatedBy: actor.user.profile.fullName
      };

      tx.set(admRef, cleanUndefined(updatedAdm));
      tx.set(inmateRef, cleanUndefined(updatedInmate));
      writeTxAuditLog(
        tx,
        db,
        buildAuditRecord(actor, {
          action: 'ADMISSION_PSYCHOLOGY_INTERVIEW_RECORDED',
          targetResource: `pnap/admissions/${admissionId}`,
          details: `Entrevista psicológica primária (${input.psychicState}) registada para ${adm.fullName}.`,
          resultingVersion: updatedInmate.version
        })
      );
      return { admission: updatedAdm, inmate: updatedInmate };
    }

    const perm = canRecordRehabilitationIntake(actor.user, adm);
    if (!perm.allowed) throw new StateMachineError(403, 'FORBIDDEN', perm.reason);

    if (input.operationId && adm.rehabilitationIntake?.lastOperationId === input.operationId) {
      return { admission: adm, inmate, idempotentReplay: true };
    }
    assertExpectedVersion(inmate, input.expectedVersion);

    const bucket = input.familiaDelitiva || mapCrimeFamilyCodeToRehabBucket(adm.crimeFamily);
    const blockRec = resolveTechnicalBlockRecommendation(bucket);
    const recommendedDefinitiveBlock = input.recommendedDefinitiveBlock || blockRec.definitiveCode;
    const observationStartedAt = adm.triageStartedAt || adm.timestamp || nowIso;
    const observationEndDate = computeSlaDaysDeadline(observationStartedAt, 30).split('T')[0];

    const rehabilitationIntake: AdmissionRehabilitationIntake = {
      familyEnvironment: input.familyEnvironment?.trim() || 'Em levantamento social',
      effectiveEducation: input.effectiveEducation?.trim() || inmate.rehabilitation.educationLevel,
      ...(input.leituraEscrita ? { leituraEscrita: input.leituraEscrita } : {}),
      ...(input.profissaoAnterior?.trim() ? { profissaoAnterior: input.profissaoAnterior.trim() } : {}),
      workAptitude: input.workAptitude?.trim() || 'A definir em observação',
      ...(input.aptidoes?.length ? { aptidoes: input.aptidoes.map((a) => a.trim()).filter(Boolean) } : {}),
      ...(input.contactosFamiliares?.trim() ? { contactosFamiliares: input.contactosFamiliares.trim() } : {}),
      ...(input.necessidadesEscolares?.trim()
        ? { necessidadesEscolares: input.necessidadesEscolares.trim() }
        : {}),
      ...(input.necessidadesLaborais?.trim()
        ? { necessidadesLaborais: input.necessidadesLaborais.trim() }
        : {}),
      familiaDelitiva: bucket,
      blocoRecomendado: blockRec.bloco,
      socioEconomicStatus: input.socioEconomicStatus?.trim() || 'Declarado à entrada',
      ...(input.internalConflictsOrCoDefendants?.trim()
        ? { internalConflictsOrCoDefendants: input.internalConflictsOrCoDefendants.trim() }
        : {}),
      observationPavilion30DaysConfirmed: Boolean(input.observationPavilion30DaysConfirmed ?? true),
      observationStartedAt,
      observationEndDate,
      recommendedDefinitiveBlock,
      ...(input.isPrimaryOffender !== undefined ? { isPrimaryOffender: input.isPrimaryOffender } : {}),
      ...(input.isPregnant8thMonth !== undefined ? { isPregnant8thMonth: input.isPregnant8thMonth } : {}),
      ...(input.hasChildUnder3Years !== undefined
        ? { hasChildUnder3Years: input.hasChildUnder3Years }
        : {}),
      mandatorySeparationsApplied: input.mandatorySeparationsApplied || [],
      recordedAt: nowIso,
      recordedByUid: actor.user.uid,
      recordedByName: actor.user.profile.fullName,
      version: (adm.rehabilitationIntake?.version || 0) + 1,
      ...(input.operationId ? { lastOperationId: input.operationId } : {})
    };

    const updatedAdm: AdmissionRecord = {
      ...adm,
      rehabilitationIntake,
      stageHistory: [
        ...(adm.stageHistory || []),
        {
          stage: adm.stage || 'CELA_TRIAGEM_ATRIBUIDA',
          timestamp: nowIso,
          actorUid: actor.user.uid,
          actorName: actor.user.profile.fullName,
          actorRole: actor.user.assignments.role,
          detail: `Reabilitação: Receção 30d (até ${observationEndDate}) · Recomendação técnica ${blockRec.bloco}`
        }
      ]
    };

    const updatedInmate: Inmate = {
      ...inmate,
      rehabilitation: {
        ...inmate.rehabilitation,
        educationLevel: rehabilitationIntake.effectiveEducation,
        recommendedBlockTechnical: blockRec.bloco,
        cellCompatibilityFlags: Array.from(
          new Set([
            ...(inmate.rehabilitation.cellCompatibilityFlags || []),
            recommendedDefinitiveBlock,
            ...(rehabilitationIntake.mandatorySeparationsApplied || [])
          ])
        )
      },
      version: (inmate.version || 1) + 1,
      updatedAt: nowIso,
      updatedBy: actor.user.profile.fullName
    };

    tx.set(admRef, cleanUndefined(updatedAdm));
    tx.set(inmateRef, cleanUndefined(updatedInmate));
    writeTxAuditLog(
      tx,
      db,
      buildAuditRecord(actor, {
        action: 'ADMISSION_REHABILITATION_INTAKE_RECORDED',
        targetResource: `pnap/admissions/${admissionId}`,
        details: `Entrevista primária de reabilitação registada para ${adm.fullName} (recomendação técnica ${blockRec.bloco}).`,
        resultingVersion: updatedInmate.version
      })
    );

    return { admission: updatedAdm, inmate: updatedInmate };
  });
}

// Bloco E2: Ofício ao Juiz da Causa / MP (15 a 30 dias · insistência única aos 15 dias)
export async function manageAdmissionCourtOficioTransactional(
  db: Firestore,
  actor: ActorContext,
  admissionId: string,
  input: {
    action: 'SEND_OFICIO' | 'REITERATE_15D' | 'RECORD_RESPONSE';
    oficioNumber?: string;
    courtConfirmationNotes?: string;
    enviadoDiretorProvincial?: boolean;
    diretorProvincialRef?: string;
    enviadoDelegadoMinint?: boolean;
    delegadoMinintRef?: string;
    copiaDiretorGeral?: boolean;
    copiaDiretorGeralRef?: string;
    observacoes?: string;
    operationId?: string;
    expectedVersion?: number;
  }
): Promise<{ admission: AdmissionRecord; inmate: Inmate; idempotentReplay?: boolean }> {
  const dlpCheck = validateOperationalTextFields([
    { label: 'operationId', value: input.operationId, maxLength: OPERATIONAL_TEXT_LIMITS.OPERATION_ID_MAX, skipDlp: true },
    { label: 'oficioNumber', value: input.oficioNumber, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
    { label: 'diretorProvincialRef', value: input.diretorProvincialRef, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
    { label: 'delegadoMinintRef', value: input.delegadoMinintRef, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
    { label: 'copiaDiretorGeralRef', value: input.copiaDiretorGeralRef, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
    { label: 'courtConfirmationNotes', value: input.courtConfirmationNotes, maxLength: OPERATIONAL_TEXT_LIMITS.NOTES_MAX },
    { label: 'observacoes', value: input.observacoes, maxLength: OPERATIONAL_TEXT_LIMITS.NOTES_MAX }
  ]);
  if (!dlpCheck.ok) {
    throw new StateMachineError(400, dlpCheck.code, dlpCheck.message);
  }

  return db.runTransaction(async (tx) => {
    const admRef = db.collection('pnap_admissions').doc(admissionId);
    const admSnap = await tx.get(admRef);
    if (!admSnap.exists) {
      throw new StateMachineError(404, 'ADMISSION_NOT_FOUND', 'Registo de internamento não encontrado.');
    }
    const adm = admSnap.data() as AdmissionRecord;
    const perm = canManageCourtRequestOficio(actor.user, adm);
    if (!perm.allowed) throw new StateMachineError(403, 'FORBIDDEN', perm.reason);

    const inmateRef = db.collection('pnap_inmates').doc(adm.inmateId);
    const inmateSnap = await tx.get(inmateRef);
    if (!inmateSnap.exists) {
      throw new StateMachineError(404, 'INMATE_NOT_FOUND', 'FUR associada não encontrada.');
    }
    const inmate = inmateSnap.data() as Inmate;
    const nowIso = new Date().toISOString();

    if (input.operationId && adm.courtRequestTask?.lastOperationId === input.operationId) {
      return { admission: adm, inmate, idempotentReplay: true };
    }
    assertExpectedVersion(inmate, input.expectedVersion);

    const currentTask: AdmissionCourtRequestTask = adm.courtRequestTask || {
      status: 'PENDENTE',
      dueAt15Days: computeSlaDaysDeadline(adm.timestamp, 15),
      dueAt30Days: computeSlaDaysDeadline(adm.timestamp, 30)
    };

    if (input.action === 'REITERATE_15D') {
      const check15d = validateCourtRequest15dInsistence(currentTask, nowIso);
      if (!check15d.allowed) {
        throw new StateMachineError(409, 'COURT_REITERATION_BLOCKED', check15d.message!);
      }
    }

    const oficioNum =
      input.oficioNumber?.trim() || currentTask.oficioNumber || generateCourtOficioNumber(adm.provinceId);

    const nextTask: AdmissionCourtRequestTask = {
      ...currentTask,
      oficioNumber: oficioNum,
      handledByName: actor.user.profile.fullName,
      version: (currentTask.version || 0) + 1,
      ...(input.operationId ? { lastOperationId: input.operationId } : {}),
      ...(input.action === 'SEND_OFICIO'
        ? { status: 'ENVIADO', sentAt: currentTask.sentAt || nowIso }
        : input.action === 'REITERATE_15D'
        ? {
            status: 'REITERADO_15D',
            reiterationAt: nowIso,
            insistenciaComunicacao: {
              enviadoDiretorProvincial: Boolean(input.enviadoDiretorProvincial ?? true),
              ...(input.diretorProvincialRef?.trim()
                ? { diretorProvincialRef: input.diretorProvincialRef.trim() }
                : {}),
              enviadoDelegadoMinint: Boolean(input.enviadoDelegadoMinint ?? true),
              ...(input.delegadoMinintRef?.trim()
                ? { delegadoMinintRef: input.delegadoMinintRef.trim() }
                : {}),
              copiaDiretorGeral: Boolean(input.copiaDiretorGeral ?? true),
              ...(input.copiaDiretorGeralRef?.trim()
                ? { copiaDiretorGeralRef: input.copiaDiretorGeralRef.trim() }
                : {}),
              comunicadaEm: nowIso,
              comunicadaPorUid: actor.user.uid,
              comunicadaPorNome: actor.user.profile.fullName,
              ...(input.observacoes?.trim() ? { observacoes: input.observacoes.trim() } : {})
            }
          }
        : {
            status: 'RESPONDIDO',
            courtResponseReceivedAt: nowIso,
            courtConfirmationNotes: input.courtConfirmationNotes?.trim() || 'Situação processual confirmada.'
          })
    };

    const updatedAdm: AdmissionRecord = {
      ...adm,
      courtRequestTask: nextTask,
      stageHistory: [
        ...(adm.stageHistory || []),
        {
          stage: adm.stage || 'CELA_TRIAGEM_ATRIBUIDA',
          timestamp: nowIso,
          actorUid: actor.user.uid,
          actorName: actor.user.profile.fullName,
          actorRole: actor.user.assignments.role,
          detail: `Ofício Juiz (${oficioNum}): ${nextTask.status}`
        }
      ]
    };

    const updatedInmate: Inmate = {
      ...inmate,
      documents: [
        {
          documentId: `doc-of-${Date.now()}`,
          title: `Ofício ao Juiz ${oficioNum} (${nextTask.status})`,
          type: 'OFICIO_JUIZ',
          uploadDate: nowIso.split('T')[0],
          fileSize: 'Oficial PNAP'
        },
        ...(inmate.documents || [])
      ],
      version: (inmate.version || 1) + 1,
      updatedAt: nowIso,
      updatedBy: actor.user.profile.fullName
    };

    tx.set(admRef, cleanUndefined(updatedAdm));
    tx.set(inmateRef, cleanUndefined(updatedInmate));
    writeTxAuditLog(
      tx,
      db,
      buildAuditRecord(actor, {
        action: 'ADMISSION_COURT_OFICIO_UPDATED',
        targetResource: `pnap/admissions/${admissionId}`,
        details: `Ofício judicial ${oficioNum} (${nextTask.status}) para ${adm.fullName}.`,
        resultingVersion: updatedInmate.version
      })
    );
    return { admission: updatedAdm, inmate: updatedInmate };
  });
}

// Bloco E3: Acta de Entrevista de Conclusão de Observação (aos 30 dias — Art. 19.º, n.º 2)
export async function signObservationConclusionActTransactional(
  db: Firestore,
  actor: ActorContext,
  admissionId: string,
  input: {
    summaryNotes: string;
    signedBySpecialists: boolean;
    signedByInmate: boolean;
    sentToProvincialDirectorate: boolean;
    provincialDispatchRef?: string;
    operationId?: string;
    expectedVersion?: number;
  }
): Promise<{ admission: AdmissionRecord; inmate: Inmate; idempotentReplay?: boolean }> {
  const dlpCheck = validateOperationalTextFields([
    { label: 'operationId', value: input.operationId, maxLength: OPERATIONAL_TEXT_LIMITS.OPERATION_ID_MAX, skipDlp: true },
    { label: 'provincialDispatchRef', value: input.provincialDispatchRef, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
    { label: 'summaryNotes', value: input.summaryNotes, maxLength: OPERATIONAL_TEXT_LIMITS.NOTES_MAX }
  ]);
  if (!dlpCheck.ok) {
    throw new StateMachineError(400, dlpCheck.code, dlpCheck.message);
  }

  return db.runTransaction(async (tx) => {
    const admRef = db.collection('pnap_admissions').doc(admissionId);
    const admSnap = await tx.get(admRef);
    if (!admSnap.exists) {
      throw new StateMachineError(404, 'ADMISSION_NOT_FOUND', 'Registo de internamento não encontrado.');
    }
    const adm = admSnap.data() as AdmissionRecord;
    const perm = canSignObservationConclusionAct(actor.user, adm);
    if (!perm.allowed) throw new StateMachineError(403, 'FORBIDDEN', perm.reason);

    const inmateRef = db.collection('pnap_inmates').doc(adm.inmateId);
    const inmateSnap = await tx.get(inmateRef);
    if (!inmateSnap.exists) {
      throw new StateMachineError(404, 'INMATE_NOT_FOUND', 'FUR associada não encontrada.');
    }
    const inmate = inmateSnap.data() as Inmate;
    const nowIso = new Date().toISOString();

    if (input.operationId && adm.observationConclusionAct?.lastOperationId === input.operationId) {
      return { admission: adm, inmate, idempotentReplay: true };
    }
    assertExpectedVersion(inmate, input.expectedVersion);

    const actNumber = adm.observationConclusionAct?.actNumber || generateObservationActNumber(adm.provinceId);
    const existingAct = adm.observationConclusionAct;

    const act: AdmissionObservationAct = {
      ...(existingAct || {}),
      status: 'CONCLUIDA',
      startedAtReception: existingAct?.startedAtReception || adm.triageStartedAt || adm.timestamp,
      dueAt30Days: existingAct?.dueAt30Days || computeSlaDaysDeadline(adm.timestamp, 30),
      actNumber,
      interviewDate: nowIso.split('T')[0],
      summaryNotes: input.summaryNotes?.trim() || 'Entrevista presencial de conclusão de observação (30 dias).',
      signedByDirector: true,
      signedBySpecialists: Boolean(input.signedBySpecialists),
      signedByInmate: Boolean(input.signedByInmate),
      sentToProvincialDirectorate: Boolean(input.sentToProvincialDirectorate),
      ...(input.provincialDispatchRef?.trim()
        ? { provincialDispatchRef: input.provincialDispatchRef.trim() }
        : {}),
      ...(input.sentToProvincialDirectorate ? { provincialSentAt: nowIso } : {}),
      completedAt: nowIso,
      completedByUid: actor.user.uid,
      completedByName: actor.user.profile.fullName,
      version: (existingAct?.version || 0) + 1,
      ...(input.operationId ? { lastOperationId: input.operationId } : {})
    };

    const updatedAdm: AdmissionRecord = {
      ...adm,
      observationConclusionAct: act,
      stageHistory: [
        ...(adm.stageHistory || []),
        {
          stage: adm.stage || 'HOMOLOGADO',
          timestamp: nowIso,
          actorUid: actor.user.uid,
          actorName: actor.user.profile.fullName,
          actorRole: actor.user.assignments.role,
          detail: `Acta 30d (${actNumber}) concluída${act.sentToProvincialDirectorate ? ' · Enviada à Direção Provincial' : ''}`
        }
      ]
    };

    const updatedInmate: Inmate = {
      ...inmate,
      admission: {
        ...inmate.admission,
        triageObservationActRef: actNumber
      },
      documents: [
        {
          documentId: `doc-acta30-${Date.now()}`,
          title: `Acta Conclusão Observação ${actNumber}`,
          type: 'ACTA_OBSERVACAO',
          uploadDate: nowIso.split('T')[0],
          fileSize: 'Oficial PNAP'
        },
        ...(inmate.documents || [])
      ],
      version: (inmate.version || 1) + 1,
      updatedAt: nowIso,
      updatedBy: actor.user.profile.fullName
    };

    tx.set(admRef, cleanUndefined(updatedAdm));
    tx.set(inmateRef, cleanUndefined(updatedInmate));
    writeTxAuditLog(
      tx,
      db,
      buildAuditRecord(actor, {
        action: 'ADMISSION_OBSERVATION_ACT_SIGNED',
        targetResource: `pnap/admissions/${admissionId}`,
        details: `Acta de Conclusão de Observação (30d) ${actNumber} assinada para ${adm.fullName}.`,
        resultingVersion: updatedInmate.version
      })
    );
    return { admission: updatedAdm, inmate: updatedInmate };
  });
}

// Bloco E3b: Prorrogação da Observação 30d — Proposta do Diretor EP (Art. 18.º/19.º NEP)
export async function proposeObservationExtensionTransactional(
  db: Firestore,
  actor: ActorContext,
  admissionId: string,
  input: {
    diasAdicionais: number;
    motivo: string;
    propostaDocRef?: string;
    operationId?: string;
    expectedVersion?: number;
  }
): Promise<{ admission: AdmissionRecord; inmate: Inmate; idempotentReplay?: boolean }> {
  const dlpCheck = validateOperationalTextFields([
    { label: 'operationId', value: input.operationId, maxLength: OPERATIONAL_TEXT_LIMITS.OPERATION_ID_MAX, skipDlp: true },
    { label: 'propostaDocRef', value: input.propostaDocRef, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
    { label: 'motivo', value: input.motivo, maxLength: OPERATIONAL_TEXT_LIMITS.NOTES_MAX }
  ]);
  if (!dlpCheck.ok) {
    throw new StateMachineError(400, dlpCheck.code, dlpCheck.message);
  }

  return db.runTransaction(async (tx) => {
    const admRef = db.collection('pnap_admissions').doc(admissionId);
    const admSnap = await tx.get(admRef);
    if (!admSnap.exists) {
      throw new StateMachineError(404, 'ADMISSION_NOT_FOUND', 'Registo de internamento não encontrado.');
    }
    const adm = admSnap.data() as AdmissionRecord;
    const perm = canProposeObservationExtension(actor.user, adm.provinceId, adm.establishmentId);
    if (!perm.allowed) throw new StateMachineError(403, 'FORBIDDEN', perm.reason);

    const inmateRef = db.collection('pnap_inmates').doc(adm.inmateId);
    const inmateSnap = await tx.get(inmateRef);
    if (!inmateSnap.exists) {
      throw new StateMachineError(404, 'INMATE_NOT_FOUND', 'FUR associada não encontrada.');
    }
    const inmate = inmateSnap.data() as Inmate;
    const nowIso = new Date().toISOString();

    if (input.operationId && adm.observationConclusionAct?.lastOperationId === input.operationId) {
      return { admission: adm, inmate, idempotentReplay: true };
    }
    assertExpectedVersion(inmate, input.expectedVersion);

    if (adm.observationConclusionAct?.status === 'CONCLUIDA') {
      throw new StateMachineError(409, 'OBSERVATION_ALREADY_CONCLUDED', 'Observação já concluída.');
    }
    const dias = Math.max(1, Math.min(30, Math.floor(Number(input.diasAdicionais) || 0)));
    if (!input.motivo?.trim()) {
      throw new StateMachineError(400, 'MISSING_MOTIVO', 'Fundamente a proposta de prorrogação.');
    }

    const baseDue = adm.observationConclusionAct?.effectiveDueAt || adm.observationConclusionAct?.dueAt30Days || computeSlaDaysDeadline(adm.timestamp, 30);
    const novoPrazoAt = computeSlaDaysDeadline(baseDue, dias);
    const existingAct = adm.observationConclusionAct;

    const act: AdmissionObservationAct = {
      ...(existingAct || {
        status: 'PENDENTE',
        dueAt30Days: computeSlaDaysDeadline(adm.timestamp, 30)
      }),
      startedAtReception: existingAct?.startedAtReception || adm.triageStartedAt || adm.timestamp,
      prorrogacao: {
        estado: 'PENDENTE_AUTORIZACAO_SP',
        diasAdicionais: dias,
        motivo: input.motivo.trim(),
        novoPrazoAt,
        propostoEm: nowIso,
        propostoPorUid: actor.user.uid,
        propostoPorNome: actor.user.profile.fullName,
        ...(input.propostaDocRef?.trim() ? { propostaDocRef: input.propostaDocRef.trim() } : {})
      },
      version: (existingAct?.version || 0) + 1,
      ...(input.operationId ? { lastOperationId: input.operationId } : {})
    };

    const updatedAdm: AdmissionRecord = { ...adm, observationConclusionAct: act };
    const updatedInmate: Inmate = {
      ...inmate,
      version: (inmate.version || 1) + 1,
      updatedAt: nowIso,
      updatedBy: actor.user.profile.fullName
    };

    tx.set(admRef, cleanUndefined(updatedAdm));
    tx.set(inmateRef, cleanUndefined(updatedInmate));
    writeTxAuditLog(
      tx,
      db,
      buildAuditRecord(actor, {
        action: 'OBSERVATION_EXTENSION_PROPOSED',
        targetResource: `pnap/admissions/${admissionId}`,
        details: `Diretor EP propôs prorrogação de ${dias} dia(s) da observação para ${adm.fullName} (aguarda Diretor Local SP).`,
        resultingVersion: updatedInmate.version
      })
    );
    return { admission: updatedAdm, inmate: updatedInmate };
  });
}

// Bloco E3c: Autorização de Prorrogação pelo Diretor Local SP (Comando Provincial / Direção Geral)
export async function authorizeObservationExtensionTransactional(
  db: Firestore,
  actor: ActorContext,
  admissionId: string,
  input: {
    aprovar: boolean;
    despachoSpRef?: string;
    decisaoNotas?: string;
    operationId?: string;
    expectedVersion?: number;
  }
): Promise<{ admission: AdmissionRecord; inmate: Inmate; idempotentReplay?: boolean }> {
  const dlpCheck = validateOperationalTextFields([
    { label: 'operationId', value: input.operationId, maxLength: OPERATIONAL_TEXT_LIMITS.OPERATION_ID_MAX, skipDlp: true },
    { label: 'despachoSpRef', value: input.despachoSpRef, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
    { label: 'decisaoNotas', value: input.decisaoNotas, maxLength: OPERATIONAL_TEXT_LIMITS.NOTES_MAX }
  ]);
  if (!dlpCheck.ok) {
    throw new StateMachineError(400, dlpCheck.code, dlpCheck.message);
  }

  return db.runTransaction(async (tx) => {
    const admRef = db.collection('pnap_admissions').doc(admissionId);
    const admSnap = await tx.get(admRef);
    if (!admSnap.exists) {
      throw new StateMachineError(404, 'ADMISSION_NOT_FOUND', 'Registo de internamento não encontrado.');
    }
    const adm = admSnap.data() as AdmissionRecord;
    const perm = canAuthorizeObservationExtension(actor.user, adm.provinceId);
    if (!perm.allowed) throw new StateMachineError(403, 'FORBIDDEN', perm.reason);

    const inmateRef = db.collection('pnap_inmates').doc(adm.inmateId);
    const inmateSnap = await tx.get(inmateRef);
    if (!inmateSnap.exists) {
      throw new StateMachineError(404, 'INMATE_NOT_FOUND', 'FUR associada não encontrada.');
    }
    const inmate = inmateSnap.data() as Inmate;
    const nowIso = new Date().toISOString();

    if (input.operationId && adm.observationConclusionAct?.lastOperationId === input.operationId) {
      return { admission: adm, inmate, idempotentReplay: true };
    }
    assertExpectedVersion(inmate, input.expectedVersion);

    const ext = adm.observationConclusionAct?.prorrogacao;
    if (!ext || ext.estado !== 'PENDENTE_AUTORIZACAO_SP') {
      throw new StateMachineError(
        409,
        'NO_PENDING_EXTENSION',
        'Não existe proposta pendente de prorrogação de observação para autorizar.'
      );
    }

    const approved = Boolean(input.aprovar);
    const updatedExt = {
      ...ext,
      estado: approved ? ('AUTORIZADA' as const) : ('REJEITADA' as const),
      autorizadoEm: nowIso,
      autorizadoPorUid: actor.user.uid,
      autorizadoPorNome: actor.user.profile.fullName,
      ...(input.despachoSpRef?.trim() ? { despachoSpRef: input.despachoSpRef.trim() } : {}),
      ...(input.decisaoNotas?.trim() ? { decisaoNotas: input.decisaoNotas.trim() } : {})
    };

    const updatedAdm: AdmissionRecord = {
      ...adm,
      observationConclusionAct: {
        ...adm.observationConclusionAct!,
        status: approved ? 'PRORROGADA' : 'PENDENTE',
        effectiveDueAt: approved ? ext.novoPrazoAt : adm.observationConclusionAct!.dueAt30Days,
        prorrogacao: updatedExt,
        version: (adm.observationConclusionAct?.version || 0) + 1,
        ...(input.operationId ? { lastOperationId: input.operationId } : {})
      }
    };

    const updatedInmate: Inmate = {
      ...inmate,
      version: (inmate.version || 1) + 1,
      updatedAt: nowIso,
      updatedBy: actor.user.profile.fullName
    };

    tx.set(admRef, cleanUndefined(updatedAdm));
    tx.set(inmateRef, cleanUndefined(updatedInmate));
    writeTxAuditLog(
      tx,
      db,
      buildAuditRecord(actor, {
        action: approved ? 'OBSERVATION_EXTENSION_AUTHORIZED' : 'OBSERVATION_EXTENSION_REJECTED',
        targetResource: `pnap/admissions/${admissionId}`,
        details: `Diretor Local SP ${approved ? 'autorizou' : 'rejeitou'} prorrogação (${ext.diasAdicionais}d) para ${adm.fullName}.`,
        resultingVersion: updatedInmate.version
      })
    );
    return { admission: updatedAdm, inmate: updatedInmate };
  });
}

// Bloco E4: Plano Individual de Reabilitação (Condenados) ou Acompanhamento (Detidos) (Art. 21.º)
export async function createAdmissionIndividualPlanTransactional(
  db: Firestore,
  actor: ActorContext,
  admissionId: string,
  input: {
    recommendedRegime: 'FECHADO' | 'SEMI_ABERTO' | 'ABERTO';
    workshopOrWork: string;
    schoolingGradeOrCourse: string;
    trainingActivities: string;
    leisureOccupation: string;
    inmateSignedOrFingerprint: boolean;
    operationId?: string;
    expectedVersion?: number;
  }
): Promise<{ admission: AdmissionRecord; inmate: Inmate; idempotentReplay?: boolean }> {
  const dlpCheck = validateOperationalTextFields([
    { label: 'operationId', value: input.operationId, maxLength: OPERATIONAL_TEXT_LIMITS.OPERATION_ID_MAX, skipDlp: true },
    { label: 'workshopOrWork', value: input.workshopOrWork, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
    { label: 'schoolingGradeOrCourse', value: input.schoolingGradeOrCourse, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
    { label: 'trainingActivities', value: input.trainingActivities, maxLength: OPERATIONAL_TEXT_LIMITS.NOTES_MAX },
    { label: 'leisureOccupation', value: input.leisureOccupation, maxLength: OPERATIONAL_TEXT_LIMITS.NOTES_MAX }
  ]);
  if (!dlpCheck.ok) {
    throw new StateMachineError(400, dlpCheck.code, dlpCheck.message);
  }

  return db.runTransaction(async (tx) => {
    const admRef = db.collection('pnap_admissions').doc(admissionId);
    const admSnap = await tx.get(admRef);
    if (!admSnap.exists) {
      throw new StateMachineError(404, 'ADMISSION_NOT_FOUND', 'Registo de internamento não encontrado.');
    }
    const adm = admSnap.data() as AdmissionRecord;
    const perm = canCreateIndividualPlan(actor.user, adm);
    if (!perm.allowed) throw new StateMachineError(403, 'FORBIDDEN', perm.reason);

    const inmateRef = db.collection('pnap_inmates').doc(adm.inmateId);
    const inmateSnap = await tx.get(inmateRef);
    if (!inmateSnap.exists) {
      throw new StateMachineError(404, 'INMATE_NOT_FOUND', 'FUR associada não encontrada.');
    }
    const inmate = inmateSnap.data() as Inmate;
    if (input.operationId && adm.individualPlan?.lastOperationId === input.operationId) {
      return { admission: adm, inmate, idempotentReplay: true };
    }
    assertExpectedVersion(inmate, input.expectedVersion);

    const nowIso = new Date().toISOString();
    const status = inmate.consolidatedLegalStatus || inmate.legal.legalStatus;
    const isDetained = status === 'PREVENTIVO' || status === 'RECORRENTE';
    const ageCheck = validateMinimumAdmissionAge16(inmate.profile.dateOfBirth);
    const mandatorySchoolingRequired = ageCheck.ageYears !== null ? ageCheck.ageYears < 25 : false;
    const planNumber = adm.individualPlan?.planNumber || generateIndividualPlanNumber(adm.provinceId);

    const plan: AdmissionIndividualPlan = {
      planType: isDetained ? 'ACOMPANHAMENTO_DETIDO' : 'REABILITACAO_CONDENADO',
      status: 'ATIVO',
      planNumber,
      recommendedRegime: input.recommendedRegime || 'FECHADO',
      workshopOrWork: input.workshopOrWork?.trim() || 'Oficina geral',
      mandatorySchoolingRequired,
      schoolingGradeOrCourse: input.schoolingGradeOrCourse?.trim() || (mandatorySchoolingRequired ? 'Escolaridade obrigatória (<25 anos)' : 'Alfabetização / Formação'),
      trainingActivities: input.trainingActivities?.trim() || 'Formação profissional e cívica',
      leisureOccupation: input.leisureOccupation?.trim() || 'Desporto, leitura e cultura',
      inmateSignedOrFingerprint: Boolean(input.inmateSignedOrFingerprint),
      createdAt: nowIso,
      createdByUid: actor.user.uid,
      createdByName: actor.user.profile.fullName,
      createdByRole: actor.user.assignments.role,
      version: (adm.individualPlan?.version || 0) + 1,
      ...(input.operationId ? { lastOperationId: input.operationId } : {})
    };

    const updatedAdm: AdmissionRecord = {
      ...adm,
      individualPlan: plan,
      stageHistory: [
        ...(adm.stageHistory || []),
        {
          stage: adm.stage || 'HOMOLOGADO',
          timestamp: nowIso,
          actorUid: actor.user.uid,
          actorName: actor.user.profile.fullName,
          actorRole: actor.user.assignments.role,
          detail: `Plano Individual ${planNumber} (${plan.planType})`
        }
      ]
    };

    const updatedInmate: Inmate = {
      ...inmate,
      admission: {
        ...inmate.admission,
        triageIndividualPlanRef: planNumber
      },
      rehabilitation: {
        ...(inmate.rehabilitation || {
          educationLevel: '',
          meritPoints: 0,
          conductClassification: 'BOM' as const,
          riskLevel: 'MEDIO' as const
        }),
        jobAssignment: plan.workshopOrWork,
        coursesEnrolled: Array.from(
          new Set([...(inmate.rehabilitation?.coursesEnrolled || []), plan.schoolingGradeOrCourse, plan.trainingActivities].filter(Boolean))
        )
      },
      documents: [
        {
          documentId: `doc-pir-${Date.now()}`,
          title: `${plan.planType === 'REABILITACAO_CONDENADO' ? 'Plano Reabilitação' : 'Plano Acompanhamento'} ${planNumber}`,
          type: 'PLANO_INDIVIDUAL',
          uploadDate: nowIso.split('T')[0],
          fileSize: 'Oficial PNAP'
        },
        ...(inmate.documents || [])
      ],
      version: (inmate.version || 1) + 1,
      updatedAt: nowIso,
      updatedBy: actor.user.profile.fullName
    };

    tx.set(admRef, cleanUndefined(updatedAdm));
    tx.set(inmateRef, cleanUndefined(updatedInmate));
    writeTxAuditLog(
      tx,
      db,
      buildAuditRecord(actor, {
        action: 'ADMISSION_INDIVIDUAL_PLAN_CREATED',
        targetResource: `pnap/admissions/${admissionId}`,
        details: `Plano Individual (${plan.planType}) ${planNumber} emitido para ${adm.fullName}.`,
        resultingVersion: updatedInmate.version
      })
    );
    return { admission: updatedAdm, inmate: updatedInmate };
  });
}

function exitDateSafe(exitDate: string, fallbackIso: string): string {
  return exitDate.trim() || fallbackIso.split('T')[0];
}

/**
 * 10. FLUXO NEP DE SAÍDAS: VALIDAR E ASSINAR GUIA DE SOLTURA (DIRETOR / DELEGADO)
 */
export async function signAndExecuteReleaseTransactional(
  db: Firestore,
  actor: ActorContext,
  releaseId: string,
  input: {
    exitChecklist?: ExitChecklistData;
    delegatedByDirectorRef?: string;
    chainNextProcess?: boolean;
    notes?: string;
    expectedVersion?: number;
  }
): Promise<{ record: ReleaseRecord; movement: MovementRecord; inmate: Inmate }> {
  return db.runTransaction(async (tx) => {
    const relRef = db.collection('pnap_releases').doc(releaseId);
    const relSnap = await tx.get(relRef);
    if (!relSnap.exists) {
      throw new StateMachineError(404, 'RELEASE_NOT_FOUND', 'Registo de soltura não encontrado.');
    }
    const rel = relSnap.data() as ReleaseRecord;
    const perm = canValidateAndSignReleaseGuide(
      actor.user,
      rel.provinceId,
      rel.establishmentId,
      input.delegatedByDirectorRef
    );
    if (!perm.allowed) throw new StateMachineError(403, 'FORBIDDEN_SIGN_RELEASE', perm.reason);
    if (rel.workflowStage !== 'SOLTURA_INSTRUIDA_AGUARDA_ASSINATURA') {
      throw new StateMachineError(409, 'INVALID_RELEASE_STAGE', 'Soltura já foi concluída ou não aguarda assinatura.');
    }

    const inmateRef = db.collection('pnap_inmates').doc(rel.inmateId);
    const procsRef = inmateRef.collection('judicial_processes');
    const [inmateSnap, procsSnap] = await Promise.all([tx.get(inmateRef), tx.get(procsRef)]);
    if (!inmateSnap.exists) {
      throw new StateMachineError(404, 'INMATE_NOT_FOUND', 'FUR do recluso não encontrada.');
    }
    const inmate = inmateSnap.data() as Inmate;
    assertExpectedVersion(inmate, input.expectedVersion, { required: true });
    const currentCustody = resolveEffectiveCustodyState(inmate);
    assertFurTransition(currentCustody, 'EXECUTAR_SOLTURA');
    const existingProcs = procsSnap.docs.map((d) => d.data() as JudicialProcess);

    const mergedChecklist: ExitChecklistData = {
      ...(rel.exitChecklist || {}),
      ...(input.exitChecklist || {})
    };
    const lockValidation = validateChainReleaseLock(existingProcs, {
      modality: rel.reason,
      inmateId: rel.inmateId,
      extinguishProcessId: rel.extinguishProcessId,
      checklist: mergedChecklist,
      warrantNumber: rel.alvaraNumber,
      warrantIssuerAuthority: rel.judgeName,
      warrantValidUntil: mergedChecklist.warrantValidUntil,
      warrantTargetProcessId: mergedChecklist.warrantTargetProcessId,
      warrantTargetInmateId: mergedChecklist.warrantTargetInmateId,
      warrantRevoked: mergedChecklist.warrantRevoked,
      warrantStatus: mergedChecklist.warrantStatus,
      referenceDateIso: rel.releaseDate
    });
    if (!lockValidation.allowedForProcessExtinction) {
      throw new StateMachineError(
        400,
        'CHAIN_RELEASE_LOCK_BLOCKED',
        lockValidation.blockingReason || 'Mandado de soltura ou vínculo processual inválido.'
      );
    }
    if (rel.reason === 'LIBERDADE_CONDICIONAL') {
      const lcCheck = validateConditionalParoleEligibilityForExit(
        inmate,
        existingProcs,
        rel.releaseDate,
        rel.extinguishProcessId
      );
      if (!lcCheck.valid) {
        throw new StateMachineError(
          409,
          'LC_ELIGIBILITY_BLOCKED',
          lcCheck.reason || 'Liberdade Condicional bloqueada por requisitos legais.'
        );
      }
    }

    const nowIso = new Date().toISOString();
    const { targetProcess } = detectOtherActiveProcesses(existingProcs, rel.extinguishProcessId);
    const isProvisionalKeepActive = rel.reason === 'LIBERDADE_PROVISORIA' && mergedChecklist.legalDiplomaRef === 'MANTER_ATIVO';
    const isConditionalParole = rel.reason === 'LIBERDADE_CONDICIONAL';

    const procsAfter = targetProcess
      ? existingProcs.map((p) => {
          if (p.processId !== targetProcess.processId) return p;
          if (isProvisionalKeepActive) {
            return { ...p, isActive: true, updatedAt: nowIso, updatedBy: actor.user.profile.fullName };
          }
          if (isConditionalParole) {
            return {
              ...p,
              isActive: false,
              suspendedForParole: true,
              paroleAlvaraNumber: rel.alvaraNumber,
              paroleDate: rel.releaseDate,
              extintionReason: `LIBERDADE_CONDICIONAL (${rel.alvaraNumber})`,
              updatedAt: nowIso,
              updatedBy: actor.user.profile.fullName
            };
          }
          return {
            ...p,
            legalStatus: 'EXTINTO' as const,
            isActive: false,
            extintionReason: `${rel.reason} (${rel.alvaraNumber})`,
            extintionDate: rel.releaseDate,
            updatedAt: nowIso,
            updatedBy: actor.user.profile.fullName
          };
        })
      : existingProcs;

    const remainingActive = procsAfter.filter(
      (p) => p.isActive && p.legalStatus !== 'EXTINTO' && hasValidDetentionTitle(p).valid
    );
    if (remainingActive.length > 0 && !input.chainNextProcess) {
      throw new StateMachineError(
        409,
        'ACTIVE_PROCESSES_BLOCK_RELEASE',
        `Cadeia a Cadeia: existe outro processo ativo (${remainingActive[0].processNumber}). Confirme manutenção à ordem do processo seguinte.`
      );
    }

    const isChainedStay = remainingActive.length > 0;
    const estRef = db.collection('pnap_establishments').doc(inmate.establishmentId);
    const statsRef = db.collection('pnap_province_stats').doc(inmate.provinceId);
    const indexRef = db.collection('pnap_national_inmate_index').doc(rel.inmateId);
    const lockRef = inmate.identityLockKey
      ? db.collection('pnap_identity_locks').doc(inmate.identityLockKey)
      : null;

    const [estSnap, statsSnap, indexSnap, lockSnap] = await Promise.all([
      tx.get(estRef),
      tx.get(statsRef),
      tx.get(indexRef),
      lockRef ? tx.get(lockRef) : Promise.resolve(null)
    ]);

    const resultingCustody: CustodyState = isChainedStay ? currentCustody : 'LIBERTADO';
    const resultingStatus = mapCustodyStateToLegacyStatus(resultingCustody);
    const nextVersion = (inmate.version || 1) + 1;
    const legalConsolidation = consolidateLegalStatus(procsAfter, inmate.legal.legalStatus);

    const existingCycles = ensureLegacyCyclesSeeded(inmate);
    const updatedCycles = isChainedStay
      ? existingCycles.map((c) =>
          c.status === 'ATIVO'
            ? {
                ...c,
                notes: [c.notes, `Cadeia a Cadeia: extinto ${targetProcess?.processNumber} · mantido em ${remainingActive[0].processNumber}`]
                  .filter(Boolean)
                  .join(' · ')
              }
            : c
        )
      : closeOpenAdmissionCycles(existingCycles, rel.reason, rel.releaseDate, rel.alvaraNumber, 'ENCERRADO');

    const updatedInmate: Inmate = {
      ...inmate,
      currentStatus: resultingStatus,
      custodyState: resultingCustody,
      consolidatedLegalStatus: legalConsolidation.consolidatedLegalStatus,
      activeProcessesCount: legalConsolidation.activeProcessesCount,
      ...(legalConsolidation.consolidatedLegalStatus !== 'EXTINTO'
        ? {
            legal: {
              ...inmate.legal,
              legalStatus: legalConsolidation.consolidatedLegalStatus
            }
          }
        : {}),
      admissionCycles: updatedCycles,
      ...(isChainedStay
        ? {}
        : {
            lastExitModality: rel.reason,
            lastExitDate: rel.releaseDate,
            lastExitDocumentNumber: rel.alvaraNumber
          }),
      version: nextVersion,
      lastMovementAt: nowIso,
      updatedAt: nowIso,
      updatedBy: actor.user.profile.fullName
    };

    const guideNumber = generateReleaseGuideNumber(inmate.provinceId);
    const finalChecklist: ExitChecklistData = {
      ...mergedChecklist,
      effectiveExitDateTime: mergedChecklist.effectiveExitDateTime || nowIso,
      freedomCertificateNumber: isChainedStay
        ? undefined
        : mergedChecklist.freedomCertificateNumber || generateFreedomCertNumber(inmate.provinceId),
      courtExecutionNoticeNumber:
        mergedChecklist.courtExecutionNoticeNumber ||
        `OFC-EX-${inmate.provinceId.slice(0, 3).toUpperCase()}-${Date.now().toString().slice(-4)}`
    };

    const nextStage: ReleaseWorkflowStage = isChainedStay
      ? 'LIBERTADO_MANTIDO_OUTRO_PROCESSO'
      : 'SOLTURA_HOMOLOGADA_CONCLUIDA';

    const updatedRel: ReleaseRecord = {
      ...rel,
      resultingStatus: isChainedStay ? 'MANTIDO_OUTRO_PROCESSO' : 'LIBERTADO',
      workflowStage: nextStage,
      ...(targetProcess ? { extinguishedProcessNumber: targetProcess.processNumber } : {}),
      ...(isChainedStay ? { nextActiveProcessNumber: remainingActive[0].processNumber } : {}),
      approvedByDirector: actor.user.profile.fullName,
      validatedDirectorAt: nowIso,
      releaseGuideNumber: guideNumber,
      exitChecklist: finalChecklist,
      ...(input.notes?.trim() ? { notes: input.notes.trim() } : {}),
      stageHistory: [
        ...(rel.stageHistory || []),
        {
          stage: nextStage,
          timestamp: nowIso,
          actorUid: actor.user.uid,
          actorName: actor.user.profile.fullName,
          actorRole: actor.user.assignments.role,
          detail: isChainedStay
            ? `Cadeia a Cadeia validada · Mantido à ordem de ${remainingActive[0].processNumber}`
            : `Guia ${guideNumber} assinada · Certificado ${finalChecklist.freedomCertificateNumber}`
        }
      ]
    };

    const movement = buildUnifiedMovementRecord({
      movementId: uniqueId('mov'),
      inmateId: rel.inmateId,
      inmateName: inmate.profile.fullName,
      matricula: inmate.profile.matricula,
      provinceId: inmate.provinceId,
      establishmentId: inmate.establishmentId,
      type: isChainedStay ? 'LIBERTACAO_MANTIDO_OUTRO_PROCESSO' : 'SOLTURA_DEFINITIVA',
      operationCategory: 'ENTRADA_SAIDA',
      legalBasis: rel.reason,
      originProvinceId: inmate.provinceId,
      originEstablishmentId: inmate.establishmentId,
      originPavilionId: inmate.pavilionId,
      originBlockId: inmate.blockId,
      originCellId: inmate.cellId,
      reserveOriginCell: false,
      documentNumber: guideNumber,
      authorityOrEscort: actor.user.profile.fullName,
      timestamp: nowIso,
      startedAt: nowIso,
      completedAt: nowIso,
      operationStatus: 'CONCLUIDA',
      registeredByUid: actor.user.uid,
      registeredByName: actor.user.profile.fullName,
      notes: isChainedStay
        ? `Cadeia a Cadeia: extinto ${targetProcess?.processNumber} / mantido em ${remainingActive[0].processNumber}`
        : `Guia ${guideNumber} assinada`
    });

    for (const p of procsAfter) {
      tx.set(procsRef.doc(p.processId), cleanUndefined(p));
    }
    if (!isChainedStay) {
      const shouldVacateCell = PHYSICAL_CELL_HOLDING_STATES.includes(currentCustody);
      const shouldDecrementRoster = ROSTER_EFFECTIVE_CUSTODY_STATES.includes(currentCustody);
      if (estSnap.exists && (shouldVacateCell || shouldDecrementRoster)) {
        let nextEst = vacateCellOnlyInEstablishment(
          estSnap.data() as EstablishmentProfile,
          rel.inmateId,
          shouldVacateCell ? inmate.cellId : undefined
        );
        if (shouldDecrementRoster) {
          nextEst = decrementEstablishmentActiveCountOnly(nextEst);
        }
        tx.set(estRef, cleanUndefined(nextEst));
      }
      if (shouldDecrementRoster) {
        const prevStats = statsSnap.exists ? (statsSnap.data() as ProvinceStatistics) : emptyStats(inmate.provinceId);
        tx.set(statsRef, buildUpdatedProvinceStatsOnDelta(prevStats, -1, resolveEffectiveLegalStatusForStats(inmate), inmate.profile.gender));
      }
    } else if (
      statsSnap.exists &&
      ROSTER_EFFECTIVE_CUSTODY_STATES.includes(currentCustody)
    ) {
      const updatedStats = buildUpdatedProvinceStatsOnLegalChange(
        statsSnap.data() as ProvinceStatistics,
        resolveEffectiveLegalStatusForStats(inmate),
        resolveEffectiveLegalStatusForStats(updatedInmate)
      );
      if (updatedStats) {
        tx.set(statsRef, cleanUndefined(updatedStats));
      }
    }
    if (indexSnap.exists) {
      const idx = indexSnap.data() as NationalInmateIndexRecord;
      tx.set(
        indexRef,
        cleanUndefined(
          buildSyncedNationalIndexRecord(idx, updatedInmate, nowIso, {
            custodyStatus: resultingStatus,
            custodyState: resultingCustody,
            activeProcessesCount: legalConsolidation.activeProcessesCount
          })
        )
      );
    }
    if (lockRef && lockSnap && lockSnap.exists) {
      tx.set(lockRef, { ...(lockSnap.data() as IdentityLock), activeCustodyState: resultingCustody, lastUpdated: nowIso });
    }

    tx.set(relRef, cleanUndefined(updatedRel));
    tx.set(inmateRef, cleanUndefined(updatedInmate));
    tx.set(db.collection('pnap_movements').doc(movement.movementId), cleanUndefined(movement));
    writeTxAuditLog(
      tx,
      db,
      buildAuditRecord(actor, {
        action: isChainedStay ? 'INMATE_RELEASE_CHAINED_NEXT_PROCESS' : 'INMATE_RELEASE_GUIDE_SIGNED',
        targetResource: `pnap/releases/${releaseId}`,
        details: `${nextStage} (${guideNumber}): ${inmate.profile.fullName}.`,
        previousState: currentCustody,
        newState: resultingCustody,
        expectedVersion: inmate.version || 1,
        resultingVersion: nextVersion,
        furId: rel.inmateId,
        internamentoId: existingCycles[existingCycles.length - 1]?.cycleId,
        epId: inmate.establishmentId,
        event: 'EXECUTAR_SOLTURA',
        docRef: guideNumber
      })
    );
    return { record: updatedRel, movement, inmate: updatedInmate };
  });
}

/**
 * 11. HOMOLOGAR COMUNICAÇÃO DE EVASÃO À PGR / PN (DIRETOR)
 */
export async function homologateEscapeCommunicationTransactional(
  db: Firestore,
  actor: ActorContext,
  releaseId: string,
  input: { pgrPnNoticeRef?: string; notes?: string }
): Promise<{ record: ReleaseRecord }> {
  return db.runTransaction(async (tx) => {
    const relRef = db.collection('pnap_releases').doc(releaseId);
    const snap = await tx.get(relRef);
    if (!snap.exists) throw new StateMachineError(404, 'RELEASE_NOT_FOUND', 'Registo de evasão não encontrado.');
    const rel = snap.data() as ReleaseRecord;
    const perm = canHomologateEscapeCommunication(actor.user, rel.provinceId, rel.establishmentId);
    if (!perm.allowed) throw new StateMachineError(403, 'FORBIDDEN_HOMOLOGATE_ESCAPE', perm.reason);

    const nowIso = new Date().toISOString();
    const pgrPnRef =
      input.pgrPnNoticeRef?.trim() ||
      `OFC-EV-${rel.provinceId.slice(0, 3).toUpperCase()}-${Date.now().toString().slice(-4)}`;

    const updatedRel: ReleaseRecord = {
      ...rel,
      workflowStage: 'EVASAO_HOMOLOGADA',
      approvedByDirector: actor.user.profile.fullName,
      validatedDirectorAt: nowIso,
      escapeData: {
        ...(rel.escapeData || {
          escapeMode: 'INTERIOR_ESTABELECIMENTO',
          occurredAt: rel.releaseDate,
          exactLocation: rel.establishmentId,
          circumstancesAndMeans: rel.notes || 'Evasão registada',
          dutyOfficersOrEscort: rel.judgeName,
          sentenceCountSuspendedAt: rel.releaseDate,
          alertsDispatchedTo: ['Direção Provincial', 'Direção-Geral', 'PGR', 'Polícia Nacional / SIC'],
          captureWarrantBulletinNumber: generateCaptureBulletinNumber(rel.provinceId),
          internalInquiryNumber: generateInternalInquiryNumber(rel.provinceId)
        }),
        homologatedByDirectorName: actor.user.profile.fullName,
        homologatedAt: nowIso,
        pgrPnNoticeRef: pgrPnRef
      },
      stageHistory: [
        ...(rel.stageHistory || []),
        {
          stage: 'EVASAO_HOMOLOGADA',
          timestamp: nowIso,
          actorUid: actor.user.uid,
          actorName: actor.user.profile.fullName,
          actorRole: actor.user.assignments.role,
          detail: `Comunicação à PGR/PN/SIC homologada (${pgrPnRef})`
        }
      ]
    };

    tx.set(relRef, cleanUndefined(updatedRel));
    writeTxAuditLog(
      tx,
      db,
      buildAuditRecord(actor, {
        action: 'ESCAPE_COMMUNICATION_HOMOLOGATED',
        targetResource: `pnap/releases/${releaseId}`,
        details: `Evasão homologada (${pgrPnRef}) para ${rel.fullName}.`
      })
    );
    return { record: updatedRel };
  });
}

/**
 * 12. ATESTAR ÓBITO & DADOS CLÍNICOS (EXCLUSIVO SAÚDE / MÉDICO)
 */
export async function attestDeathMedicalTransactional(
  db: Firestore,
  actor: ActorContext,
  releaseId: string,
  input: {
    apparentCause: DeathApparentCause;
    deathDateTime: string;
    deathLocationType: 'ESTABELECIMENTO_PRISIONAL' | 'HOSPITAL_EXTERNO';
    deathLocationDetail: string;
    attestingDoctorName: string;
    attestingDoctorOrderNumber: string;
    healthUnitName: string;
    deathCertificateNumber: string;
    prolongedHospitalNaturalDeathConfirmed?: boolean;
    autopsyDispatchedRef?: string;
  }
): Promise<{ record: ReleaseRecord }> {
  return db.runTransaction(async (tx) => {
    const relRef = db.collection('pnap_releases').doc(releaseId);
    const snap = await tx.get(relRef);
    if (!snap.exists) throw new StateMachineError(404, 'RELEASE_NOT_FOUND', 'Registo de óbito não encontrado.');
    const rel = snap.data() as ReleaseRecord;
    const perm = canAttestDeathMedical(actor.user, rel.provinceId, rel.establishmentId);
    if (!perm.allowed) throw new StateMachineError(403, 'FORBIDDEN_DEATH_ATTESTATION', perm.reason);

    const autopsyMandatoryRequired = isAutopsyMandatoryForDeath({
      apparentCause: input.apparentCause,
      deathLocationType: input.deathLocationType,
      prolongedHospitalNaturalDeathConfirmed: input.prolongedHospitalNaturalDeathConfirmed
    });
    if (autopsyMandatoryRequired && !input.autopsyDispatchedRef?.trim()) {
      throw new StateMachineError(
        400,
        'AUTOPSY_DISPATCH_REQUIRED',
        'Autópsia médico-legal obrigatória: preencha a guia de envio para medicina legal.'
      );
    }

    const certNum = String(input.deathCertificateNumber || '').trim();
    if (!certNum) {
      throw new StateMachineError(
        400,
        'DEATH_CERTIFICATE_REQUIRED',
        'Informe o número do Certificado de Óbito médico.'
      );
    }
    const nowIso = new Date().toISOString();
    const nextStage: ReleaseWorkflowStage =
      rel.workflowStage === 'OBITO_CONCLUIDO' ? 'OBITO_CONCLUIDO' : 'OBITO_ATESTADO_AGUARDA_OFICIOS';

    const updatedRel: ReleaseRecord = {
      ...rel,
      alvaraNumber: certNum || rel.alvaraNumber,
      workflowStage: nextStage,
      deathData: {
        ...(rel.deathData || {}),
        apparentCause: input.apparentCause || 'MORTE_NATURAL',
        deathDateTime: String(input.deathDateTime || '').trim() || nowIso.slice(0, 16),
        deathLocationType: input.deathLocationType || 'ESTABELECIMENTO_PRISIONAL',
        deathLocationDetail: String(input.deathLocationDetail || '').trim() || rel.establishmentId,
        attestingDoctorName: String(input.attestingDoctorName || '').trim() || actor.user.profile.fullName,
        attestingDoctorOrderNumber: String(input.attestingDoctorOrderNumber || '').trim() || 'OM-AO',
        healthUnitName: String(input.healthUnitName || '').trim() || 'Posto Médico do EP',
        deathCertificateNumber: certNum,
        deathCertificateAttached: true,
        prolongedHospitalNaturalDeathConfirmed: Boolean(input.prolongedHospitalNaturalDeathConfirmed),
        autopsyMandatoryRequired,
        ...(input.autopsyDispatchedRef?.trim() ? { autopsyDispatchedRef: input.autopsyDispatchedRef.trim() } : {}),
        medicalAttestedAt: nowIso,
        medicalAttestedByUid: actor.user.uid,
        medicalAttestedByName: actor.user.profile.fullName
      },
      stageHistory: [
        ...(rel.stageHistory || []),
        {
          stage: nextStage,
          timestamp: nowIso,
          actorUid: actor.user.uid,
          actorName: actor.user.profile.fullName,
          actorRole: actor.user.assignments.role,
          detail: `Certificado Médico ${certNum} (${input.apparentCause || 'MORTE_NATURAL'})`
        }
      ]
    };

    tx.set(relRef, cleanUndefined(updatedRel));
    writeTxAuditLog(
      tx,
      db,
      buildAuditRecord(actor, {
        action: 'DEATH_MEDICALLY_ATTESTED',
        targetResource: `pnap/releases/${releaseId}`,
        details: `Óbito atestado por Médico (${certNum}) para ${rel.fullName}.`
      })
    );
    return { record: updatedRel };
  });
}

/**
 * 13. COMUNICAR ÓBITO AO TRIBUNAL / PGR / REGISTO CIVIL & AUTO DE ESPÓLIO (CONTROLO PENAL / DIREÇÃO)
 */
export async function finalizeDeathCommunicationsTransactional(
  db: Firestore,
  actor: ActorContext,
  releaseId: string,
  input: {
    familyNotifiedAt: string;
    familyNotificationChannel: string;
    familyRecipientName: string;
    familyRecipientBi: string;
    familyRecipientSigned: boolean;
    bodyAndPropertyHandoverRef?: string;
    courtPgrNoticeRef?: string;
    civilRegistryNoticeRef?: string;
    provincialNationalNoticeRef?: string;
  }
): Promise<{ record: ReleaseRecord; movement: MovementRecord; inmate: Inmate }> {
  return db.runTransaction(async (tx) => {
    const relRef = db.collection('pnap_releases').doc(releaseId);
    const relSnap = await tx.get(relRef);
    if (!relSnap.exists) throw new StateMachineError(404, 'RELEASE_NOT_FOUND', 'Registo de óbito não encontrado.');
    const rel = relSnap.data() as ReleaseRecord;
    const perm = canFinalizeDeathCommunications(actor.user, rel.provinceId, rel.establishmentId);
    if (!perm.allowed) throw new StateMachineError(403, 'FORBIDDEN_DEATH_FINALIZATION', perm.reason);
    if (!rel.deathData?.medicalAttestedAt) {
      throw new StateMachineError(
        409,
        'MEDICAL_ATTESTATION_REQUIRED',
        'A Saúde/Médico deve atestar o óbito e anexar o certificado antes da comunicação final.'
      );
    }

    const inmateRef = db.collection('pnap_inmates').doc(rel.inmateId);
    const procsRef = inmateRef.collection('judicial_processes');
    const [inmateSnap, procsSnap] = await Promise.all([tx.get(inmateRef), tx.get(procsRef)]);
    if (!inmateSnap.exists) throw new StateMachineError(404, 'INMATE_NOT_FOUND', 'FUR do recluso não encontrada.');
    const inmate = inmateSnap.data() as Inmate;
    const existingProcs = procsSnap.docs.map((d) => d.data() as JudicialProcess);

    const estRef = db.collection('pnap_establishments').doc(inmate.establishmentId);
    const statsRef = db.collection('pnap_province_stats').doc(inmate.provinceId);
    const indexRef = db.collection('pnap_national_inmate_index').doc(rel.inmateId);
    const lockRef = inmate.identityLockKey
      ? db.collection('pnap_identity_locks').doc(inmate.identityLockKey)
      : null;
    const pendingTrfRef = inmate.pendingTransferId
      ? db.collection('pnap_transfers').doc(inmate.pendingTransferId)
      : null;

    const [estSnap, statsSnap, indexSnap, lockSnap, pendingTrfSnap] = await Promise.all([
      tx.get(estRef),
      tx.get(statsRef),
      tx.get(indexRef),
      lockRef ? tx.get(lockRef) : Promise.resolve(null),
      pendingTrfRef ? tx.get(pendingTrfRef) : Promise.resolve(null)
    ]);

    const nowIso = new Date().toISOString();
    const currentCustody = resolveEffectiveCustodyState(inmate);
    assertFurTransition(currentCustody, 'REGISTAR_OBITO');
    const nextVersion = (inmate.version || 1) + 1;
    const procsAfter = existingProcs.map((p) =>
      p.isActive
        ? {
            ...p,
            legalStatus: 'EXTINTO' as const,
            isActive: false,
            extintionReason: `OBITO (${rel.deathData?.deathCertificateNumber || rel.alvaraNumber})`,
            extintionDate: rel.releaseDate,
            updatedAt: nowIso,
            updatedBy: actor.user.profile.fullName
          }
        : p
    );
    const legalConsolidation = consolidateLegalStatus(procsAfter, inmate.legal.legalStatus);
    const existingCycles = ensureLegacyCyclesSeeded(inmate);
    const updatedCycles = closeOpenAdmissionCycles(
      existingCycles,
      'OBITO',
      rel.releaseDate,
      rel.deathData?.deathCertificateNumber || rel.alvaraNumber,
      'ENCERRADO'
    );

    const updatedInmate: Inmate = {
      ...inmate,
      currentStatus: 'FALECIDO',
      custodyState: 'FALECIDO',
      isTerminalClosure: true,
      deceasedConfirmedAt: rel.deathData.deathDateTime || rel.releaseDate,
      deceasedCertificateNumber: rel.deathData.deathCertificateNumber || rel.alvaraNumber,
      consolidatedLegalStatus: legalConsolidation.consolidatedLegalStatus,
      activeProcessesCount: legalConsolidation.activeProcessesCount,
      admissionCycles: updatedCycles,
      lastExitModality: 'OBITO',
      lastExitDate: rel.releaseDate,
      lastExitDocumentNumber: rel.deathData.deathCertificateNumber || rel.alvaraNumber,
      version: nextVersion,
      lastMovementAt: nowIso,
      updatedAt: nowIso,
      updatedBy: actor.user.profile.fullName
    };
    delete updatedInmate.pendingTransferId;

    const handoverRef =
      input.bodyAndPropertyHandoverRef?.trim() || generateDeathNoticeNumber('AUTO-OB', rel.provinceId);
    const courtRef =
      input.courtPgrNoticeRef?.trim() || generateDeathNoticeNumber('OFC-OB', rel.provinceId);
    const civilRef =
      input.civilRegistryNoticeRef?.trim() ||
      generateDeathNoticeNumber('OFC-OB', rel.provinceId).replace('OFC-OB', 'CRC-OB');
    const provNatRef =
      input.provincialNationalNoticeRef?.trim() ||
      generateDeathNoticeNumber('OFC-OB', rel.provinceId).replace('OFC-OB', 'DG-OB');

    const updatedRel: ReleaseRecord = {
      ...rel,
      resultingStatus: 'FALECIDO',
      workflowStage: 'OBITO_CONCLUIDO',
      approvedByDirector: actor.user.profile.fullName,
      validatedDirectorAt: nowIso,
      deathData: {
        ...rel.deathData,
        familyNotifiedAt: String(input.familyNotifiedAt || '').trim() || nowIso.slice(0, 16),
        familyNotificationChannel: String(input.familyNotificationChannel || '').trim() || 'Presencial / Ofício',
        familyRecipientName: String(input.familyRecipientName || '').trim(),
        familyRecipientBi: String(input.familyRecipientBi || '').trim(),
        familyRecipientSigned: Boolean(input.familyRecipientSigned),
        bodyAndPropertyHandoverRef: handoverRef,
        courtPgrNoticeRef: courtRef,
        civilRegistryNoticeRef: civilRef,
        provincialNationalNoticeRef: provNatRef
      },
      stageHistory: [
        ...(rel.stageHistory || []),
        {
          stage: 'OBITO_CONCLUIDO',
          timestamp: nowIso,
          actorUid: actor.user.uid,
          actorName: actor.user.profile.fullName,
          actorRole: actor.user.assignments.role,
          detail: `Ofício Tribunal/PGR ${courtRef} · Reg. Civil ${civilRef} · Auto Espólio ${handoverRef}`
        }
      ]
    };

    const movement = buildUnifiedMovementRecord({
      movementId: uniqueId('mov'),
      inmateId: rel.inmateId,
      inmateName: inmate.profile.fullName,
      matricula: inmate.profile.matricula,
      provinceId: inmate.provinceId,
      establishmentId: inmate.establishmentId,
      type: 'OBITO',
      operationCategory: 'ENTRADA_SAIDA',
      legalBasis: `OBITO · ${courtRef}`,
      originProvinceId: inmate.provinceId,
      originEstablishmentId: inmate.establishmentId,
      originPavilionId: inmate.pavilionId,
      originBlockId: inmate.blockId,
      originCellId: inmate.cellId,
      reserveOriginCell: false,
      documentNumber: rel.deathData.deathCertificateNumber || rel.alvaraNumber,
      authorityOrEscort: rel.deathData.attestingDoctorName || actor.user.profile.fullName,
      timestamp: nowIso,
      startedAt: nowIso,
      completedAt: nowIso,
      operationStatus: 'CONCLUIDA',
      registeredByUid: actor.user.uid,
      registeredByName: actor.user.profile.fullName,
      notes: `Auto Espólio ${handoverRef} · Ofício ${courtRef}`
    });

    for (const p of procsAfter) {
      tx.set(procsRef.doc(p.processId), cleanUndefined(p));
    }
    const shouldVacateCell = PHYSICAL_CELL_HOLDING_STATES.includes(currentCustody);
    const shouldDecrementRoster = ROSTER_EFFECTIVE_CUSTODY_STATES.includes(currentCustody);
    if (estSnap.exists && (shouldVacateCell || shouldDecrementRoster)) {
      let nextEst = vacateCellOnlyInEstablishment(
        estSnap.data() as EstablishmentProfile,
        rel.inmateId,
        shouldVacateCell ? inmate.cellId : undefined
      );
      if (shouldDecrementRoster) {
        nextEst = decrementEstablishmentActiveCountOnly(nextEst);
      }
      tx.set(estRef, cleanUndefined(nextEst));
    }
    if (shouldDecrementRoster) {
      const prevStats = statsSnap.exists ? (statsSnap.data() as ProvinceStatistics) : emptyStats(inmate.provinceId);
      tx.set(statsRef, buildUpdatedProvinceStatsOnDelta(prevStats, -1, resolveEffectiveLegalStatusForStats(inmate), inmate.profile.gender));
    }
    if (pendingTrfRef && pendingTrfSnap && pendingTrfSnap.exists) {
      const trf = pendingTrfSnap.data() as TransferRecord;
      tx.set(
        pendingTrfRef,
        cleanUndefined({
          ...trf,
          status: 'REJEITADO',
          stage: 'CANCELLED',
          justification: `${trf.justification} [Cancelada por Óbito confirmado: ${rel.deathData.deathCertificateNumber || rel.alvaraNumber}]`
        })
      );
    }
    if (indexSnap.exists) {
      const idx = indexSnap.data() as NationalInmateIndexRecord;
      tx.set(
        indexRef,
        cleanUndefined(
          buildSyncedNationalIndexRecord(idx, updatedInmate, nowIso, {
            custodyStatus: 'FALECIDO',
            custodyState: 'FALECIDO',
            lastExitModality: 'OBITO',
            activeProcessesCount: legalConsolidation.activeProcessesCount
          })
        )
      );
    }
    if (lockRef && lockSnap && lockSnap.exists) {
      tx.set(lockRef, { ...(lockSnap.data() as IdentityLock), activeCustodyState: 'FALECIDO', lastUpdated: nowIso });
    }

    tx.set(relRef, cleanUndefined(updatedRel));
    tx.set(inmateRef, cleanUndefined(updatedInmate));
    tx.set(db.collection('pnap_movements').doc(movement.movementId), cleanUndefined(movement));
    writeTxAuditLog(
      tx,
      db,
      buildAuditRecord(actor, {
        action: 'INMATE_TERMINAL_DECEASED_REGISTERED',
        targetResource: `pnap/releases/${releaseId}`,
        details: `Óbito encerrado (${courtRef}, ${civilRef}, ${handoverRef}): ${inmate.profile.fullName}.`,
        previousState: currentCustody,
        newState: 'FALECIDO',
        expectedVersion: inmate.version || 1,
        resultingVersion: nextVersion,
        furId: rel.inmateId,
        internamentoId: existingCycles[existingCycles.length - 1]?.cycleId,
        epId: inmate.establishmentId,
        event: 'REGISTAR_OBITO',
        docRef: rel.deathData.deathCertificateNumber || rel.alvaraNumber
      })
    );
    return { record: updatedRel, movement, inmate: updatedInmate };
  });
}

// ============================================================================
// MÓDULO DE CONDUÇÕES EXTERNAS & ESCOLTAS (LEI N.º 8/08 & DEC. EXEC. 272/16)
// ============================================================================

export async function createExternalConductionTransactional(
  db: Firestore,
  actor: ActorContext,
  input: {
    furIds: string[];
    tipo: ExternalConductionType;
    urgencia: boolean;
    medicalPostAttestedBy?: string;
    destinoEntidade: string;
    documentoRequisitorioRef?: string;
    documentoRequisitorioFileUrl?: string;
    dataHoraSaidaPrevista: string;
    dataHoraRetornoPrevista: string;
    nivelRiscoEscolta: EscortRiskLevel;
    despAcionada?: boolean;
    chefeEscoltaId: string;
    chefeEscoltaName?: string;
    agentesEscoltaIds: string[];
    agentesEscoltaNames?: string[];
    viaturas: ExternalConductionVehicle[];
    armamentoEquipamento?: Partial<ExternalConductionEquipment>;
    separacaoViaturaConfirmada?: boolean;
  }
): Promise<{ conduction: ExternalConductionRecord; alerts: string[] }> {
  const uniqueFurIds = Array.from(
    new Set((input.furIds || []).map((id) => String(id).trim()).filter(Boolean))
  );
  if (uniqueFurIds.length === 0) {
    throw new StateMachineError(422, 'MISSING_FURS', 'Selecione pelo menos uma FUR.');
  }

  return db.runTransaction(async (tx) => {
    const inmateSnaps = await Promise.all(
      uniqueFurIds.map((id) => tx.get(db.collection('pnap_inmates').doc(id)))
    );
    const inmates: Inmate[] = [];
    for (const snap of inmateSnaps) {
      if (!snap.exists) {
        throw new StateMachineError(404, 'INMATE_NOT_FOUND', 'FUR não encontrada.');
      }
      inmates.push(snap.data() as Inmate);
    }

    const primaryInmate = inmates[0];
    const perm = canCreateExternalConduction(
      actor.user,
      primaryInmate.provinceId,
      primaryInmate.establishmentId
    );
    if (!perm.allowed) {
      throw new StateMachineError(403, 'FORBIDDEN_CONDUCTION_CREATE', perm.reason);
    }

    const openSnap = await tx.get(
      db
        .collection('pnap_conducoes_externas')
        .where('establishmentId', '==', primaryInmate.establishmentId)
    );
    const existingConductions = openSnap.docs.map((d) => d.data() as ExternalConductionRecord);

    const validation = validateExternalConductionSubmission({
      inmates,
      existingConductions,
      input: {
        tipo: input.tipo,
        urgencia: Boolean(input.urgencia),
        medicalPostAttestedBy: input.medicalPostAttestedBy,
        destinoEntidade: input.destinoEntidade,
        documentoRequisitorioRef: input.documentoRequisitorioRef,
        dataHoraSaidaPrevista: input.dataHoraSaidaPrevista,
        dataHoraRetornoPrevista: input.dataHoraRetornoPrevista,
        nivelRiscoEscolta: input.nivelRiscoEscolta,
        despAcionada: input.despAcionada,
        chefeEscoltaId: input.chefeEscoltaId,
        agentesEscoltaIds: input.agentesEscoltaIds || [],
        viaturas: input.viaturas || [],
        armamentoEquipamento: input.armamentoEquipamento,
        separacaoViaturaConfirmada: input.separacaoViaturaConfirmada
      }
    });

    if (!validation.valid) {
      throw new StateMachineError(422, 'CONDUCTION_HARD_BLOCK', validation.blockedReasons.join(' '));
    }

    const nowIso = new Date().toISOString();
    const conducaoId = uniqueId('cond');
    const fursSummary = inmates.map(buildConductionFurSnapshot);
    const internamentoIds: Record<string, string> = {};
    fursSummary.forEach((f) => {
      internamentoIds[f.inmateId] = f.internamentoId;
    });

    const cleanVehicles = (input.viaturas || [])
      .filter((v) => v.matricula?.trim() && v.tipo?.trim())
      .map((v) => ({ matricula: v.matricula.trim().toUpperCase(), tipo: v.tipo.trim() }));
    const cleanAgentsIds = Array.from(
      new Set((input.agentesEscoltaIds || []).map((x) => x.trim()).filter(Boolean))
    );
    const cleanAgentsNames = (input.agentesEscoltaNames || []).map((x) => x.trim()).filter(Boolean);

    const conduction: ExternalConductionRecord = {
      conducaoId,
      furId: primaryInmate.inmateId,
      furIds: uniqueFurIds,
      fursSummary,
      internamentoId: fursSummary[0].internamentoId,
      internamentoIds,
      provinceId: primaryInmate.provinceId,
      establishmentId: primaryInmate.establishmentId,
      tipo: input.tipo,
      urgencia: Boolean(input.urgencia),
      ...(input.medicalPostAttestedBy?.trim()
        ? {
            medicalPostAttestedBy: input.medicalPostAttestedBy.trim(),
            medicalPostAttestedAt: nowIso
          }
        : {}),
      destinoEntidade: input.destinoEntidade.trim(),
      ...(input.documentoRequisitorioRef?.trim()
        ? { documentoRequisitorioRef: input.documentoRequisitorioRef.trim() }
        : {}),
      ...(input.documentoRequisitorioFileUrl?.trim()
        ? { documentoRequisitorioFileUrl: input.documentoRequisitorioFileUrl.trim() }
        : {}),
      dataHoraSaidaPrevista: input.dataHoraSaidaPrevista.trim(),
      dataHoraRetornoPrevista: input.dataHoraRetornoPrevista.trim(),
      nivelRiscoEscolta: input.nivelRiscoEscolta,
      despAcionada: Boolean(input.despAcionada),
      chefeEscoltaId: input.chefeEscoltaId.trim(),
      chefeEscoltaName: input.chefeEscoltaName?.trim() || input.chefeEscoltaId.trim(),
      agentesEscoltaIds: cleanAgentsIds,
      agentesEscoltaNames: cleanAgentsNames.length > 0 ? cleanAgentsNames : cleanAgentsIds,
      viaturas: cleanVehicles,
      armamentoEquipamento: {
        armas: input.armamentoEquipamento?.armas?.trim() || 'Regulamentar de Serviço',
        algemas: Math.max(uniqueFurIds.length, Number(input.armamentoEquipamento?.algemas) || 0),
        radios: input.armamentoEquipamento?.radios?.trim() || 'Canal Operacional PNAP',
        ...(input.armamentoEquipamento?.coletes !== undefined
          ? { coletes: Number(input.armamentoEquipamento.coletes) || 0 }
          : {}),
        ...(input.armamentoEquipamento?.k9 !== undefined
          ? { k9: Boolean(input.armamentoEquipamento.k9) }
          : {}),
        ...(input.armamentoEquipamento?.notas?.trim()
          ? { notas: input.armamentoEquipamento.notas.trim() }
          : {})
      },
      ...(input.separacaoViaturaConfirmada !== undefined
        ? { separacaoViaturaConfirmada: Boolean(input.separacaoViaturaConfirmada) }
        : {}),
      ...(validation.conflicts.length > 0 ? { incompatibilityConflicts: validation.conflicts } : {}),
      ...(validation.alerts.length > 0 ? { escortAlerts: validation.alerts } : {}),
      status: 'RASCUNHO',
      createdAt: nowIso,
      createdByUid: actor.user.uid,
      createdByName: actor.user.profile.fullName,
      updatedAt: nowIso,
      version: 1
    };

    tx.set(db.collection('pnap_conducoes_externas').doc(conducaoId), cleanUndefined(conduction));
    writeTxAuditLog(
      tx,
      db,
      buildAuditRecord(actor, {
        action: 'EXTERNAL_CONDUCTION_CREATED',
        targetResource: `pnap/conducoes_externas/${conducaoId}`,
        details: `Condução externa [${input.tipo}] criada em RASCUNHO (${uniqueFurIds.length} FUR(s)) para ${conduction.destinoEntidade}.`,
        newState: 'RASCUNHO',
        resultingVersion: 1
      })
    );
    return { conduction, alerts: validation.alerts };
  });
}

export async function authorizeExternalConductionTransactional(
  db: Firestore,
  actor: ActorContext,
  conducaoId: string,
  notes?: string
): Promise<{ conduction: ExternalConductionRecord }> {
  return db.runTransaction(async (tx) => {
    const condRef = db.collection('pnap_conducoes_externas').doc(conducaoId);
    const condSnap = await tx.get(condRef);
    if (!condSnap.exists) {
      throw new StateMachineError(404, 'CONDUCTION_NOT_FOUND', 'Condução externa não encontrada.');
    }
    const cond = condSnap.data() as ExternalConductionRecord;
    if (cond.status !== 'RASCUNHO') {
      throw new StateMachineError(
        409,
        'INVALID_STATE_TRANSITION',
        `Apenas conduções em RASCUNHO podem ser autorizadas (estado atual: ${cond.status}).`
      );
    }

    const perm = canAuthorizeExternalConduction(actor.user, cond.provinceId, cond.establishmentId);
    if (!perm.allowed) {
      throw new StateMachineError(403, 'FORBIDDEN_CONDUCTION_AUTHORIZE', perm.reason);
    }

    const inmateSnaps = await Promise.all(
      cond.furIds.map((id) => tx.get(db.collection('pnap_inmates').doc(id)))
    );
    const inmates = inmateSnaps.map((s) => {
      if (!s.exists) throw new StateMachineError(404, 'INMATE_NOT_FOUND', 'FUR não encontrada.');
      return s.data() as Inmate;
    });

    const recheck = validateExternalConductionSubmission({
      inmates,
      input: {
        tipo: cond.tipo,
        urgencia: cond.urgencia,
        medicalPostAttestedBy: cond.medicalPostAttestedBy,
        destinoEntidade: cond.destinoEntidade,
        documentoRequisitorioRef: cond.documentoRequisitorioRef,
        dataHoraSaidaPrevista: cond.dataHoraSaidaPrevista,
        dataHoraRetornoPrevista: cond.dataHoraRetornoPrevista,
        nivelRiscoEscolta: cond.nivelRiscoEscolta,
        despAcionada: cond.despAcionada,
        chefeEscoltaId: cond.chefeEscoltaId,
        agentesEscoltaIds: cond.agentesEscoltaIds,
        viaturas: cond.viaturas,
        armamentoEquipamento: cond.armamentoEquipamento,
        separacaoViaturaConfirmada: cond.separacaoViaturaConfirmada
      }
    });
    if (!recheck.valid) {
      throw new StateMachineError(422, 'CONDUCTION_HARD_BLOCK', recheck.blockedReasons.join(' '));
    }

    const nowIso = new Date().toISOString();
    const updated: ExternalConductionRecord = {
      ...cond,
      status: 'AUTORIZADA',
      authorizedAt: nowIso,
      authorizedByUid: actor.user.uid,
      authorizedByName: actor.user.profile.fullName,
      authorizedByRole: actor.user.assignments.role,
      ...(notes?.trim() ? { authorizationNotes: notes.trim() } : {}),
      escortAlerts: recheck.alerts,
      updatedAt: nowIso,
      version: (cond.version || 1) + 1
    };

    tx.set(condRef, cleanUndefined(updated));
    writeTxAuditLog(
      tx,
      db,
      buildAuditRecord(actor, {
        action: 'EXTERNAL_CONDUCTION_AUTHORIZED',
        targetResource: `pnap/conducoes_externas/${conducaoId}`,
        details: `Escolta autorizada (RASCUNHO -> AUTORIZADA) por ${actor.user.profile.fullName} para ${cond.destinoEntidade}.`,
        previousState: 'RASCUNHO',
        newState: 'AUTORIZADA',
        expectedVersion: cond.version,
        resultingVersion: updated.version
      })
    );
    return { conduction: updated };
  });
}

export async function departExternalConductionTransactional(
  db: Firestore,
  actor: ActorContext,
  conducaoId: string
): Promise<{
  conduction: ExternalConductionRecord;
  inmates: Inmate[];
  movements: MovementRecord[];
}> {
  return db.runTransaction(async (tx) => {
    const condRef = db.collection('pnap_conducoes_externas').doc(conducaoId);
    const condSnap = await tx.get(condRef);
    if (!condSnap.exists) {
      throw new StateMachineError(404, 'CONDUCTION_NOT_FOUND', 'Condução externa não encontrada.');
    }
    const cond = condSnap.data() as ExternalConductionRecord;
    if (cond.status !== 'AUTORIZADA') {
      throw new StateMachineError(
        409,
        'INVALID_STATE_TRANSITION',
        `Apenas conduções AUTORIZADAS podem registar saída na Portaria (estado atual: ${cond.status}).`
      );
    }

    const inmateRefs = cond.furIds.map((id) => db.collection('pnap_inmates').doc(id));
    const indexRefs = cond.furIds.map((id) => db.collection('pnap_national_inmate_index').doc(id));
    const ssmRef = cond.solicitacaoSaidaMedicaId
      ? db.collection('pnap_health_exit_requests').doc(cond.solicitacaoSaidaMedicaId)
      : null;
    const [inmateSnaps, indexSnaps, ssmSnap] = await Promise.all([
      Promise.all(inmateRefs.map((r) => tx.get(r))),
      Promise.all(indexRefs.map((r) => tx.get(r))),
      ssmRef ? tx.get(ssmRef) : Promise.resolve(null)
    ]);

    const inmates: Inmate[] = [];
    for (const snap of inmateSnaps) {
      if (!snap.exists) throw new StateMachineError(404, 'INMATE_NOT_FOUND', 'FUR não encontrada.');
      const inm = snap.data() as Inmate;
      const cur = resolveEffectiveCustodyState(inm);
      assertFurTransition(cur, 'INICIAR_CONDUCAO');
      inmates.push(inm);
    }

    const nowIso = new Date().toISOString();
    const guideNumber = cond.guideNumber || generateConductionGuideNumber(cond.provinceId);
    const targetCustody = resolveCustodyStateOnConductionDepart(cond.tipo);
    const movType = resolveMovementTypeOnConductionDepart(cond.tipo);

    const updatedInmates: Inmate[] = [];
    const movements: MovementRecord[] = [];
    const refreshedSnapshots = inmates.map(buildConductionFurSnapshot);

    inmates.forEach((inm, idx) => {
      const nextVer = (inm.version || 1) + 1;
      const updatedInm: Inmate = {
        ...inm,
        currentStatus: 'ATIVO',
        custodyState: targetCustody,
        activeExternalConductionId: conducaoId,
        lastMovementAt: nowIso,
        updatedAt: nowIso,
        updatedBy: actor.user.profile.fullName,
        version: nextVer
      };
      updatedInmates.push(updatedInm);

      const mov = buildUnifiedMovementRecord({
        movementId: uniqueId('mov'),
        inmateId: inm.inmateId,
        inmateName: inm.profile.fullName,
        matricula: inm.profile.matricula,
        provinceId: inm.provinceId,
        establishmentId: inm.establishmentId,
        type: movType,
        legalBasis: `Guia de Condução ${guideNumber} · ${cond.tipo}`,
        originProvinceId: inm.provinceId,
        originEstablishmentId: inm.establishmentId,
        originPavilionId: inm.pavilionId,
        originBlockId: inm.blockId,
        originCellId: inm.cellId,
        documentNumber: cond.documentoRequisitorioRef || guideNumber,
        authorityOrEscort: `Chefe Escolta: ${cond.chefeEscoltaName}`,
        destinationLabel: cond.destinoEntidade,
        reserveOriginCell: true,
        timestamp: nowIso,
        startedAt: nowIso,
        operationStatus: 'EM_CURSO',
        conducaoId,
        registeredByUid: actor.user.uid,
        registeredByName: actor.user.profile.fullName,
        notes: `Saída Portaria (${guideNumber}) · Viaturas: ${cond.viaturas.map((v) => v.matricula).join(', ')} · Vaga cela ${inm.cellId} reservada (Ausente Temporariamente).`
      });
      movements.push(mov);

      tx.set(inmateRefs[idx], cleanUndefined(updatedInm));
      tx.set(db.collection('pnap_movements').doc(mov.movementId), cleanUndefined(mov));

      const idxSnap = indexSnaps[idx];
      if (idxSnap.exists) {
        const idxData = idxSnap.data() as NationalInmateIndexRecord;
        tx.set(
          indexRefs[idx],
          cleanUndefined(buildSyncedNationalIndexRecord(idxData, updatedInm, nowIso))
        );
      }
    });

    const updatedCond: ExternalConductionRecord = {
      ...cond,
      guideNumber,
      fursSummary: refreshedSnapshots,
      status: 'EM_CONDUCAO',
      departedAt: nowIso,
      departedByUid: actor.user.uid,
      departedByName: actor.user.profile.fullName,
      updatedAt: nowIso,
      version: (cond.version || 1) + 1
    };

    tx.set(condRef, cleanUndefined(updatedCond));
    if (ssmRef && ssmSnap && ssmSnap.exists) {
      const updatedSsm = syncSolicitacaoSaidaWithConductionStatus(
        ssmSnap.data() as SolicitacaoSaidaMedica,
        'EM_CONDUCAO',
        nowIso
      );
      tx.set(ssmRef, cleanUndefined(updatedSsm));
    }
    writeTxAuditLog(
      tx,
      db,
      buildAuditRecord(actor, {
        action: 'EXTERNAL_CONDUCTION_DEPARTED',
        targetResource: `pnap/conducoes_externas/${conducaoId}`,
        details: `Saída na Portaria registada (${guideNumber}) · ${updatedInmates.length} FUR(s) em ${targetCustody} (cela e efetivo Modelo 4 preservados).`,
        previousState: 'ATIVO_NA_UNIDADE',
        newState: targetCustody,
        expectedVersion: cond.version,
        resultingVersion: updatedCond.version,
        furId: cond.furId,
        epId: cond.establishmentId,
        event: 'INICIAR_CONDUCAO',
        docRef: guideNumber
      })
    );

    return { conduction: updatedCond, inmates: updatedInmates, movements };
  });
}

export async function hospitalizeExternalConductionTransactional(
  db: Firestore,
  actor: ActorContext,
  conducaoId: string,
  input: {
    hospitalUnitName?: string;
    hospitalAdmissionRef?: string;
    agentesGuardaHospitalIds: string[];
    agentesGuardaHospitalNames?: string[];
    turnoLabel?: string;
    notes?: string;
  }
): Promise<{
  conduction: ExternalConductionRecord;
  inmates: Inmate[];
  movements: MovementRecord[];
}> {
  const cleanGuardIds = Array.from(
    new Set((input.agentesGuardaHospitalIds || []).map((x) => x.trim()).filter(Boolean))
  );
  if (cleanGuardIds.length === 0) {
    throw new StateMachineError(
      422,
      'HOSPITAL_GUARD_REQUIRED',
      'Internamento hospitalar exige atribuição de guarda permanente ativa (agentesGuardaHospitalIds).'
    );
  }

  return db.runTransaction(async (tx) => {
    const condRef = db.collection('pnap_conducoes_externas').doc(conducaoId);
    const condSnap = await tx.get(condRef);
    if (!condSnap.exists) {
      throw new StateMachineError(404, 'CONDUCTION_NOT_FOUND', 'Condução externa não encontrada.');
    }
    const cond = condSnap.data() as ExternalConductionRecord;
    if (cond.status !== 'EM_CONDUCAO') {
      throw new StateMachineError(
        409,
        'INVALID_STATE_TRANSITION',
        `Apenas conduções EM_CONDUCAO podem converter-se em INTERNADO_HOSPITAL (estado atual: ${cond.status}).`
      );
    }

    const inmateRefs = cond.furIds.map((id) => db.collection('pnap_inmates').doc(id));
    const indexRefs = cond.furIds.map((id) => db.collection('pnap_national_inmate_index').doc(id));
    const ssmRef = cond.solicitacaoSaidaMedicaId
      ? db.collection('pnap_health_exit_requests').doc(cond.solicitacaoSaidaMedicaId)
      : null;
    const [inmateSnaps, indexSnaps, ssmSnap] = await Promise.all([
      Promise.all(inmateRefs.map((r) => tx.get(r))),
      Promise.all(indexRefs.map((r) => tx.get(r))),
      ssmRef ? tx.get(ssmRef) : Promise.resolve(null)
    ]);

    const nowIso = new Date().toISOString();
    const cleanGuardNames = (input.agentesGuardaHospitalNames || [])
      .map((x) => x.trim())
      .filter(Boolean);
    const hospitalName = input.hospitalUnitName?.trim() || cond.destinoEntidade;
    const shiftEntry: HospitalGuardShiftEntry = {
      shiftId: uniqueId('shift'),
      turnoLabel: input.turnoLabel?.trim() || 'Turno Inicial de Guarda Hospitalar',
      startedAt: nowIso,
      agentesIds: cleanGuardIds,
      agentesNames: cleanGuardNames.length > 0 ? cleanGuardNames : cleanGuardIds,
      recordedByUid: actor.user.uid,
      recordedByName: actor.user.profile.fullName,
      ...(input.notes?.trim() ? { notes: input.notes.trim() } : {})
    };

    const updatedInmates: Inmate[] = [];
    const movements: MovementRecord[] = [];
    inmateSnaps.forEach((snap, idx) => {
      if (!snap.exists) throw new StateMachineError(404, 'INMATE_NOT_FOUND', 'FUR não encontrada.');
      const inm = snap.data() as Inmate;
      const nextVer = (inm.version || 1) + 1;
      const updatedInm: Inmate = applyOperationalHealthFlagsToInmate(
        {
          ...inm,
          currentStatus: 'ATIVO',
          custodyState: 'HOSPITALIZADO_EXTERNO',
          activeExternalConductionId: conducaoId,
          lastMovementAt: nowIso,
          updatedAt: nowIso,
          updatedBy: actor.user.profile.fullName,
          version: nextVer
        },
        { hospitalExternoAtivo: true },
        nowIso
      );
      updatedInmates.push(updatedInm);

      const mov = buildUnifiedMovementRecord({
        movementId: uniqueId('mov'),
        inmateId: inm.inmateId,
        inmateName: inm.profile.fullName,
        matricula: inm.profile.matricula,
        provinceId: inm.provinceId,
        establishmentId: inm.establishmentId,
        type: 'HOSPITALIZACAO_EXTERNA',
        legalBasis: `Baixa Hospitalar em Condução (${cond.guideNumber || conducaoId})`,
        originProvinceId: inm.provinceId,
        originEstablishmentId: inm.establishmentId,
        originPavilionId: inm.pavilionId,
        originBlockId: inm.blockId,
        originCellId: inm.cellId,
        documentNumber: input.hospitalAdmissionRef?.trim() || cond.guideNumber || conducaoId,
        authorityOrEscort: `Guarda Hospitalar: ${shiftEntry.agentesNames.join(', ')}`,
        destinationLabel: hospitalName,
        reserveOriginCell: true,
        timestamp: nowIso,
        startedAt: nowIso,
        operationStatus: 'EM_CURSO',
        conducaoId,
        registeredByUid: actor.user.uid,
        registeredByName: actor.user.profile.fullName,
        notes: input.notes?.trim() || `Guarda permanente ativa (${shiftEntry.turnoLabel}).`
      });
      movements.push(mov);
      tx.set(inmateRefs[idx], cleanUndefined(updatedInm));
      tx.set(db.collection('pnap_movements').doc(mov.movementId), cleanUndefined(mov));

      if (indexSnaps[idx].exists) {
        const idxData = indexSnaps[idx].data() as NationalInmateIndexRecord;
        tx.set(
          indexRefs[idx],
          cleanUndefined(buildSyncedNationalIndexRecord(idxData, updatedInm, nowIso))
        );
      }
    });

    const updatedCond: ExternalConductionRecord = {
      ...cond,
      status: 'INTERNADO_HOSPITAL',
      hospitalizedAt: nowIso,
      hospitalizedByUid: actor.user.uid,
      hospitalizedByName: actor.user.profile.fullName,
      hospitalUnitName: hospitalName,
      ...(input.hospitalAdmissionRef?.trim()
        ? { hospitalAdmissionRef: input.hospitalAdmissionRef.trim() }
        : {}),
      agentesGuardaHospitalIds: cleanGuardIds,
      agentesGuardaHospitalNames: shiftEntry.agentesNames,
      hospitalShiftHistory: [...(cond.hospitalShiftHistory || []), shiftEntry],
      updatedAt: nowIso,
      version: (cond.version || 1) + 1
    };

    tx.set(condRef, cleanUndefined(updatedCond));
    if (ssmRef && ssmSnap && ssmSnap.exists) {
      const updatedSsm = syncSolicitacaoSaidaWithConductionStatus(
        ssmSnap.data() as SolicitacaoSaidaMedica,
        'INTERNADO_HOSPITAL',
        nowIso
      );
      tx.set(ssmRef, cleanUndefined(updatedSsm));
    }
    writeTxAuditLog(
      tx,
      db,
      buildAuditRecord(actor, {
        action: 'EXTERNAL_CONDUCTION_HOSPITALIZED',
        targetResource: `pnap/conducoes_externas/${conducaoId}`,
        details: `Condução convertida em INTERNADO_HOSPITAL (${hospitalName}) com guarda permanente: ${shiftEntry.agentesNames.join(', ')}.`,
        previousState: 'EM_CONDUCAO',
        newState: 'INTERNADO_HOSPITAL',
        expectedVersion: cond.version,
        resultingVersion: updatedCond.version
      })
    );
    return { conduction: updatedCond, inmates: updatedInmates, movements };
  });
}

export async function registerHospitalGuardShiftTransactional(
  db: Firestore,
  actor: ActorContext,
  conducaoId: string,
  input: {
    turnoLabel: string;
    agentesGuardaHospitalIds: string[];
    agentesGuardaHospitalNames?: string[];
    notes?: string;
  }
): Promise<{ conduction: ExternalConductionRecord }> {
  const cleanIds = Array.from(
    new Set((input.agentesGuardaHospitalIds || []).map((x) => x.trim()).filter(Boolean))
  );
  if (cleanIds.length === 0 || !input.turnoLabel?.trim()) {
    throw new StateMachineError(
      422,
      'MISSING_SHIFT_FIELDS',
      'Informe a identificação do turno de rendição e os agentes da nova guarda.'
    );
  }

  return db.runTransaction(async (tx) => {
    const condRef = db.collection('pnap_conducoes_externas').doc(conducaoId);
    const condSnap = await tx.get(condRef);
    if (!condSnap.exists) {
      throw new StateMachineError(404, 'CONDUCTION_NOT_FOUND', 'Condução externa não encontrada.');
    }
    const cond = condSnap.data() as ExternalConductionRecord;
    if (cond.status !== 'INTERNADO_HOSPITAL') {
      throw new StateMachineError(
        409,
        'INVALID_STATE_TRANSITION',
        'Rendição de guarda só aplicável em estado INTERNADO_HOSPITAL.'
      );
    }

    const nowIso = new Date().toISOString();
    const cleanNames = (input.agentesGuardaHospitalNames || []).map((x) => x.trim()).filter(Boolean);
    const shiftEntry: HospitalGuardShiftEntry = {
      shiftId: uniqueId('shift'),
      turnoLabel: input.turnoLabel.trim(),
      startedAt: nowIso,
      agentesIds: cleanIds,
      agentesNames: cleanNames.length > 0 ? cleanNames : cleanIds,
      recordedByUid: actor.user.uid,
      recordedByName: actor.user.profile.fullName,
      ...(input.notes?.trim() ? { notes: input.notes.trim() } : {})
    };

    const updated: ExternalConductionRecord = {
      ...cond,
      agentesGuardaHospitalIds: cleanIds,
      agentesGuardaHospitalNames: shiftEntry.agentesNames,
      hospitalShiftHistory: [...(cond.hospitalShiftHistory || []), shiftEntry],
      updatedAt: nowIso,
      version: (cond.version || 1) + 1
    };

    tx.set(condRef, cleanUndefined(updated));
    writeTxAuditLog(
      tx,
      db,
      buildAuditRecord(actor, {
        action: 'EXTERNAL_CONDUCTION_HOSPITAL_SHIFT',
        targetResource: `pnap/conducoes_externas/${conducaoId}`,
        details: `Rendição de guarda hospitalar (${shiftEntry.turnoLabel}): ${shiftEntry.agentesNames.join(', ')}.`,
        expectedVersion: cond.version,
        resultingVersion: updated.version
      })
    );
    return { conduction: updated };
  });
}

export async function concludeExternalConductionTransactional(
  db: Firestore,
  actor: ActorContext,
  conducaoId: string,
  input: {
    resultadoDiligencia: string;
    personalSearchOnReturnConfirmed: boolean;
    judicialSituationChanged?: boolean;
    returnNotes?: string;
  }
): Promise<{
  conduction: ExternalConductionRecord;
  inmates: Inmate[];
  movements: MovementRecord[];
}> {
  if (!input.resultadoDiligencia?.trim()) {
    throw new StateMachineError(
      422,
      'DILIGENCE_RESULT_REQUIRED',
      'Registo obrigatório do resultado da diligência / consulta / ato.'
    );
  }
  if (!input.personalSearchOnReturnConfirmed) {
    throw new StateMachineError(
      422,
      'PERSONAL_SEARCH_REQUIRED',
      'Bloqueio Portaria: Revista pessoal à reentrada é obrigatória para concluir o retorno.'
    );
  }

  return db.runTransaction(async (tx) => {
    const condRef = db.collection('pnap_conducoes_externas').doc(conducaoId);
    const condSnap = await tx.get(condRef);
    if (!condSnap.exists) {
      throw new StateMachineError(404, 'CONDUCTION_NOT_FOUND', 'Condução externa não encontrada.');
    }
    const cond = condSnap.data() as ExternalConductionRecord;
    if (cond.status !== 'EM_CONDUCAO' && cond.status !== 'INTERNADO_HOSPITAL') {
      throw new StateMachineError(
        409,
        'INVALID_STATE_TRANSITION',
        `Regresso só permitido a partir de EM_CONDUCAO ou INTERNADO_HOSPITAL (estado atual: ${cond.status}).`
      );
    }

    const inmateRefs = cond.furIds.map((id) => db.collection('pnap_inmates').doc(id));
    const indexRefs = cond.furIds.map((id) => db.collection('pnap_national_inmate_index').doc(id));
    const ssmRef = cond.solicitacaoSaidaMedicaId
      ? db.collection('pnap_health_exit_requests').doc(cond.solicitacaoSaidaMedicaId)
      : null;
    const [inmateSnaps, indexSnaps, ssmSnap] = await Promise.all([
      Promise.all(inmateRefs.map((r) => tx.get(r))),
      Promise.all(indexRefs.map((r) => tx.get(r))),
      ssmRef ? tx.get(ssmRef) : Promise.resolve(null)
    ]);

    const nowIso = new Date().toISOString();
    const returnMovType = resolveMovementTypeOnConductionReturn(cond);
    const updatedInmates: Inmate[] = [];
    const movements: MovementRecord[] = [];

    inmateSnaps.forEach((snap, idx) => {
      if (!snap.exists) throw new StateMachineError(404, 'INMATE_NOT_FOUND', 'FUR não encontrada.');
      const inm = snap.data() as Inmate;
      const curCustody = resolveEffectiveCustodyState(inm);
      assertFurTransition(curCustody, 'RETORNAR_CONDUCAO');
      const nextVer = (inm.version || 1) + 1;
      const baseReturnInm: Inmate = {
        ...inm,
        currentStatus: 'ATIVO',
        custodyState: 'ATIVO_NA_UNIDADE',
        lastMovementAt: nowIso,
        updatedAt: nowIso,
        updatedBy: actor.user.profile.fullName,
        version: nextVer
      };
      delete baseReturnInm.activeExternalConductionId;
      const updatedInm = applyOperationalHealthFlagsToInmate(
        baseReturnInm,
        { hospitalExternoAtivo: false },
        nowIso
      );
      updatedInmates.push(updatedInm);

      const mov = buildUnifiedMovementRecord({
        movementId: uniqueId('mov'),
        inmateId: inm.inmateId,
        inmateName: inm.profile.fullName,
        matricula: inm.profile.matricula,
        provinceId: inm.provinceId,
        establishmentId: inm.establishmentId,
        type: returnMovType,
        legalBasis: `Regresso Portaria (${cond.guideNumber || conducaoId})`,
        originProvinceId: inm.provinceId,
        originEstablishmentId: inm.establishmentId,
        originPavilionId: inm.pavilionId,
        originBlockId: inm.blockId,
        originCellId: inm.cellId,
        targetProvinceId: inm.provinceId,
        targetEstablishmentId: inm.establishmentId,
        targetPavilionId: inm.pavilionId,
        targetBlockId: inm.blockId,
        targetCellId: inm.cellId,
        receptionConfirmedAt: nowIso,
        receptionConfirmedByUid: actor.user.uid,
        receptionConfirmedByName: actor.user.profile.fullName,
        documentNumber: cond.guideNumber || cond.documentoRequisitorioRef || conducaoId,
        authorityOrEscort: `Chefe Escolta: ${cond.chefeEscoltaName}`,
        destinationLabel: cond.destinoEntidade,
        reserveOriginCell: true,
        timestamp: nowIso,
        startedAt: nowIso,
        completedAt: nowIso,
        operationStatus: 'CONCLUIDA',
        conducaoId,
        resultadoDiligencia: input.resultadoDiligencia.trim(),
        registeredByUid: actor.user.uid,
        registeredByName: actor.user.profile.fullName,
        notes: `Revista pessoal confirmada na Portaria · Resultado: ${input.resultadoDiligencia.trim()}${input.returnNotes?.trim() ? ` · ${input.returnNotes.trim()}` : ''}`
      });
      movements.push(mov);

      tx.set(inmateRefs[idx], cleanUndefined(updatedInm));
      tx.set(db.collection('pnap_movements').doc(mov.movementId), cleanUndefined(mov));

      if (indexSnaps[idx].exists) {
        const idxData = indexSnaps[idx].data() as NationalInmateIndexRecord;
        tx.set(
          indexRefs[idx],
          cleanUndefined(buildSyncedNationalIndexRecord(idxData, updatedInm, nowIso))
        );
      }
    });

    const updatedCond: ExternalConductionRecord = {
      ...cond,
      status: 'CONCLUIDA',
      returnedAt: nowIso,
      returnedByUid: actor.user.uid,
      returnedByName: actor.user.profile.fullName,
      resultadoDiligencia: input.resultadoDiligencia.trim(),
      judicialSituationChanged: Boolean(input.judicialSituationChanged),
      personalSearchOnReturnConfirmed: true,
      ...(input.returnNotes?.trim() ? { returnNotes: input.returnNotes.trim() } : {}),
      updatedAt: nowIso,
      version: (cond.version || 1) + 1
    };

    tx.set(condRef, cleanUndefined(updatedCond));
    if (ssmRef && ssmSnap && ssmSnap.exists) {
      const updatedSsm = syncSolicitacaoSaidaWithConductionStatus(
        ssmSnap.data() as SolicitacaoSaidaMedica,
        'CONCLUIDA',
        nowIso
      );
      tx.set(ssmRef, cleanUndefined(updatedSsm));
    }
    writeTxAuditLog(
      tx,
      db,
      buildAuditRecord(actor, {
        action: 'EXTERNAL_CONDUCTION_RETURNED',
        targetResource: `pnap/conducoes_externas/${conducaoId}`,
        details: `Regresso confirmado na Portaria (${cond.guideNumber || conducaoId}) · Resultado: ${updatedCond.resultadoDiligencia} · Revista pessoal OK.`,
        previousState: 'EM_CONDUCAO_EXTERNA',
        newState: 'ATIVO_NA_UNIDADE',
        expectedVersion: cond.version,
        resultingVersion: updatedCond.version,
        furId: cond.furId,
        epId: cond.establishmentId,
        event: 'RETORNAR_CONDUCAO',
        docRef: cond.guideNumber || conducaoId
      })
    );

    return { conduction: updatedCond, inmates: updatedInmates, movements };
  });
}

export async function registerExternalConductionEscapeTransactional(
  db: Firestore,
  actor: ActorContext,
  conducaoId: string,
  input: {
    escapedFurIds?: string[];
    occurredAt?: string;
    exactLocation: string;
    circumstancesAndMeans: string;
  }
): Promise<{
  conduction: ExternalConductionRecord;
  inmates: Inmate[];
  releases: ReleaseRecord[];
  movements: MovementRecord[];
}> {
  if (!input.exactLocation?.trim() || !input.circumstancesAndMeans?.trim()) {
    throw new StateMachineError(
      422,
      'MISSING_ESCAPE_DETAILS',
      'Informe o local exato e as circunstâncias da evasão no percurso.'
    );
  }

  return db.runTransaction(async (tx) => {
    const condRef = db.collection('pnap_conducoes_externas').doc(conducaoId);
    const condSnap = await tx.get(condRef);
    if (!condSnap.exists) {
      throw new StateMachineError(404, 'CONDUCTION_NOT_FOUND', 'Condução externa não encontrada.');
    }
    const cond = condSnap.data() as ExternalConductionRecord;
    if (cond.status !== 'EM_CONDUCAO' && cond.status !== 'INTERNADO_HOSPITAL') {
      throw new StateMachineError(
        409,
        'INVALID_STATE_TRANSITION',
        `Evasão no percurso só aplicável em EM_CONDUCAO ou INTERNADO_HOSPITAL (estado atual: ${cond.status}).`
      );
    }

    const escPerm = canRegisterEscapeAndAlert(actor.user, cond.provinceId, cond.establishmentId);
    if (!escPerm.allowed) {
      throw new StateMachineError(403, 'FORBIDDEN_ESCAPE_REGISTRATION', escPerm.reason);
    }

    const targetEscapedIds =
      input.escapedFurIds && input.escapedFurIds.length > 0
        ? cond.furIds.filter((id) => input.escapedFurIds!.includes(id))
        : [...cond.furIds];
    if (targetEscapedIds.length === 0) {
      throw new StateMachineError(422, 'NO_ESCAPED_FUR_SELECTED', 'Selecione a FUR evadida.');
    }

    const estRef = db.collection('pnap_establishments').doc(cond.establishmentId);
    const statsRef = db.collection('pnap_province_stats').doc(cond.provinceId);
    const [estSnap, statsSnap, inmateSnaps, indexSnaps, procsSnaps] = await Promise.all([
      tx.get(estRef),
      tx.get(statsRef),
      Promise.all(cond.furIds.map((id) => tx.get(db.collection('pnap_inmates').doc(id)))),
      Promise.all(cond.furIds.map((id) => tx.get(db.collection('pnap_national_inmate_index').doc(id)))),
      Promise.all(
        cond.furIds.map((id) =>
          tx.get(db.collection('pnap_inmates').doc(id).collection('judicial_processes'))
        )
      )
    ]);

    const lockSnaps = await Promise.all(
      inmateSnaps.map((snap) => {
        if (!snap.exists) return Promise.resolve(null);
        const inm = snap.data() as Inmate;
        return inm.identityLockKey
          ? tx.get(db.collection('pnap_identity_locks').doc(inm.identityLockKey))
          : Promise.resolve(null);
      })
    );

    const nowIso = new Date().toISOString();
    const todayIso = normalizeIsoDateOnly(input.occurredAt || nowIso);
    const isDirectorOrCommand =
      actor.user.assignments.role === 'ESTABLISHMENT_DIRECTOR' ||
      actor.user.assignments.role === 'PROVINCIAL_COMMAND' ||
      actor.user.assignments.role === 'CENTRAL_ADMIN';

    const inquiryNum = generateInternalInquiryNumber(cond.provinceId);
    const escortListSummary = `Chefe: ${cond.chefeEscoltaName} · Agentes: ${cond.agentesEscoltaNames.join(', ')}`;

    let currentEst = estSnap.exists ? (estSnap.data() as EstablishmentProfile) : null;
    let currentStats = statsSnap.exists
      ? (statsSnap.data() as ProvinceStatistics)
      : emptyStats(cond.provinceId);

    const updatedInmates: Inmate[] = [];
    const releases: ReleaseRecord[] = [];
    const movements: MovementRecord[] = [];
    const warrantNumbers: string[] = [];
    const releaseIds: string[] = [];

    inmateSnaps.forEach((snap, idx) => {
      if (!snap.exists) throw new StateMachineError(404, 'INMATE_NOT_FOUND', 'FUR não encontrada.');
      const inm = snap.data() as Inmate;
      const inmRef = db.collection('pnap_inmates').doc(inm.inmateId);
      const idxRef = db.collection('pnap_national_inmate_index').doc(inm.inmateId);
      const nextVer = (inm.version || 1) + 1;

      if (!targetEscapedIds.includes(inm.inmateId)) {
        // Reclusos do mesmo grupo que NÃO evadiram regressam à custódia na unidade
        const safeInm: Inmate = {
          ...inm,
          currentStatus: 'ATIVO',
          custodyState: 'ATIVO_NA_UNIDADE',
          lastMovementAt: nowIso,
          updatedAt: nowIso,
          updatedBy: actor.user.profile.fullName,
          version: nextVer
        };
        delete safeInm.activeExternalConductionId;
        updatedInmates.push(safeInm);
        tx.set(inmRef, cleanUndefined(safeInm));
        if (indexSnaps[idx].exists) {
          tx.set(
            idxRef,
            cleanUndefined(
              buildSyncedNationalIndexRecord(
                indexSnaps[idx].data() as NationalInmateIndexRecord,
                safeInm,
                nowIso
              )
            )
          );
        }
        return;
      }

      const warrantNum = generateCaptureBulletinNumber(cond.provinceId);
      assertFurTransition(resolveEffectiveCustodyState(inm), 'EVADIR_PERCURSO');
      warrantNumbers.push(warrantNum);
      const releaseId = uniqueId('rel');
      releaseIds.push(releaseId);
      const releaseStage: ReleaseWorkflowStage = isDirectorOrCommand
        ? 'EVASAO_HOMOLOGADA'
        : 'EVASAO_REGISTADA_AGUARDA_HOMOLOGACAO';

      // Suspende contagem da pena nos processos ativos (SUSPENSO_EVASAO)
      const existingProcs = procsSnaps[idx].docs.map((d) => d.data() as JudicialProcess);
      const procsAfter = existingProcs.map((p) =>
        p.isActive
          ? {
              ...p,
              processPhaseStatus: 'SUSPENSO_EVASAO' as const,
              escapePausedAt: todayIso,
              updatedAt: nowIso,
              updatedBy: actor.user.profile.fullName
            }
          : p
      );
      procsAfter.forEach((p) => {
        tx.set(inmRef.collection('judicial_processes').doc(p.processId), cleanUndefined(p));
      });

      const escapeData: EscapeIncidentData = {
        escapeMode: 'CONDUCAO_EXTERNA',
        occurredAt: input.occurredAt || nowIso.slice(0, 16),
        exactLocation: input.exactLocation.trim(),
        circumstancesAndMeans: `${input.circumstancesAndMeans.trim()} (Condução ${cond.guideNumber || conducaoId})`,
        dutyOfficersOrEscort: escortListSummary,
        sentenceCountSuspendedAt: todayIso,
        alertsDispatchedTo: ['Direção Provincial', 'Direção-Geral', 'PGR', 'Polícia Nacional / SIC'],
        captureWarrantBulletinNumber: warrantNum,
        internalInquiryNumber: inquiryNum,
        ...(isDirectorOrCommand
          ? {
              homologatedByDirectorName: actor.user.profile.fullName,
              homologatedAt: nowIso,
              pgrPnNoticeRef: generateDeathNoticeNumber('OFC-OB', cond.provinceId).replace(
                'OFC-OB',
                'OFC-EV'
              )
            }
          : {})
      };

      const escapeRelease: ReleaseRecord = {
        releaseId,
        inmateId: inm.inmateId,
        fullName: inm.profile.fullName,
        matricula: inm.profile.matricula,
        provinceId: inm.provinceId,
        establishmentId: inm.establishmentId,
        alvaraNumber: warrantNum,
        judgeName: actor.user.profile.fullName,
        releaseDate: todayIso,
        reason: 'EVASAO',
        resultingStatus: 'EVADIDO',
        workflowStage: releaseStage,
        notes: `Evasão em percurso de Condução Externa (${cond.guideNumber || conducaoId}) · Inquérito Escolta: ${inquiryNum}`,
        registeredBy: actor.user.profile.fullName,
        registeredAt: nowIso,
        ...(isDirectorOrCommand ? { approvedByDirector: actor.user.profile.fullName } : {}),
        escapeData,
        stageHistory: [
          {
            stage: releaseStage,
            timestamp: nowIso,
            actorUid: actor.user.uid,
            actorName: actor.user.profile.fullName,
            actorRole: actor.user.assignments.role,
            detail: `Evasão durante Condução Externa · Mandado ${warrantNum} · Inquérito aos Agentes da Escolta ${inquiryNum}`
          }
        ]
      };
      releases.push(escapeRelease);

      const existingCycles = ensureLegacyCyclesSeeded(inm);
      const updatedCycles = closeOpenAdmissionCycles(
        existingCycles,
        'EVASAO',
        todayIso,
        warrantNum,
        'INTERROMPIDO_EVASAO'
      );

      const escapedInm: Inmate = {
        ...inm,
        currentStatus: 'EVADIDO',
        custodyState: 'EVADIDO',
        admissionCycles: updatedCycles,
        lastExitModality: 'EVASAO',
        lastExitDate: todayIso,
        lastExitDocumentNumber: warrantNum,
        lastMovementAt: nowIso,
        updatedAt: nowIso,
        updatedBy: actor.user.profile.fullName,
        version: nextVer
      };
      delete escapedInm.activeExternalConductionId;
      updatedInmates.push(escapedInm);

      const mov = buildUnifiedMovementRecord({
        movementId: uniqueId('mov'),
        inmateId: inm.inmateId,
        inmateName: inm.profile.fullName,
        matricula: inm.profile.matricula,
        provinceId: inm.provinceId,
        establishmentId: inm.establishmentId,
        type: 'EVASAO',
        operationCategory: 'ENTRADA_SAIDA',
        legalBasis: `Evasão no Percurso (Condução ${cond.guideNumber || conducaoId}) · Inquérito ${inquiryNum}`,
        originProvinceId: inm.provinceId,
        originEstablishmentId: inm.establishmentId,
        originPavilionId: inm.pavilionId,
        originBlockId: inm.blockId,
        originCellId: inm.cellId,
        documentNumber: warrantNum,
        authorityOrEscort: escortListSummary,
        destinationLabel: input.exactLocation.trim(),
        reserveOriginCell: false,
        timestamp: nowIso,
        startedAt: nowIso,
        completedAt: nowIso,
        operationStatus: 'CONCLUIDA',
        conducaoId,
        registeredByUid: actor.user.uid,
        registeredByName: actor.user.profile.fullName,
        notes: `${input.circumstancesAndMeans.trim()} · Alerta PGR/SIC/PN emitido · Inquérito Escolta ${inquiryNum}`
      });
      movements.push(mov);

      if (currentEst) {
        currentEst = releaseCellInEstablishment(currentEst, inm.inmateId, inm.cellId);
      }
      currentStats = buildUpdatedProvinceStatsOnDelta(
        currentStats,
        -1,
        resolveEffectiveLegalStatusForStats(inm),
        inm.profile.gender
      );

      tx.set(inmRef, cleanUndefined(escapedInm));
      tx.set(db.collection('pnap_releases').doc(releaseId), cleanUndefined(escapeRelease));
      tx.set(db.collection('pnap_movements').doc(mov.movementId), cleanUndefined(mov));

      if (indexSnaps[idx].exists) {
        tx.set(
          idxRef,
          cleanUndefined(
            buildSyncedNationalIndexRecord(
              indexSnaps[idx].data() as NationalInmateIndexRecord,
              escapedInm,
              nowIso,
              {
                lastExitModality: 'EVASAO'
              }
            )
          )
        );
      }
      const lSnap = lockSnaps[idx];
      if (inm.identityLockKey && lSnap && lSnap.exists) {
        tx.set(db.collection('pnap_identity_locks').doc(inm.identityLockKey), {
          ...(lSnap.data() as IdentityLock),
          activeCustodyState: 'EVADIDO',
          lastUpdated: nowIso
        });
      }
    });

    if (currentEst) {
      tx.set(estRef, cleanUndefined(currentEst));
    }
    tx.set(statsRef, cleanUndefined(currentStats));

    const updatedCond: ExternalConductionRecord = {
      ...cond,
      status: 'EVADIDO_PERCURSO',
      escapeRegisteredAt: nowIso,
      escapeEscapedFurIds: targetEscapedIds,
      escapeInquiryNumber: inquiryNum,
      escapeWarrantNumbers: warrantNumbers,
      escapeReleaseIds: releaseIds,
      escapeCircumstances: `${input.exactLocation.trim()} — ${input.circumstancesAndMeans.trim()}`,
      updatedAt: nowIso,
      version: (cond.version || 1) + 1
    };

    tx.set(condRef, cleanUndefined(updatedCond));
    writeTxAuditLog(
      tx,
      db,
      buildAuditRecord(actor, {
        action: 'EXTERNAL_CONDUCTION_ESCAPE_PERCURSO',
        targetResource: `pnap/conducoes_externas/${conducaoId}`,
        details: `EVASÃO NO PERCURSO (${cond.guideNumber || conducaoId}) · ${targetEscapedIds.length} FUR(s) · Alerta PGR/SIC/PN · Inquérito Escolta ${inquiryNum} (${escortListSummary}).`,
        previousState: 'EM_CONDUCAO_EXTERNA',
        newState: 'EVADIDO',
        expectedVersion: cond.version,
        resultingVersion: updatedCond.version,
        furId: targetEscapedIds[0] || cond.furId,
        epId: cond.establishmentId,
        event: 'EVADIR_PERCURSO',
        docRef: warrantNumbers[0] || cond.guideNumber || conducaoId
      })
    );

    return { conduction: updatedCond, inmates: updatedInmates, releases, movements };
  });
}

export async function cancelExternalConductionTransactional(
  db: Firestore,
  actor: ActorContext,
  conducaoId: string,
  reason: string
): Promise<{ conduction: ExternalConductionRecord }> {
  if (!reason?.trim()) {
    throw new StateMachineError(422, 'REASON_REQUIRED', 'Informe o motivo do cancelamento.');
  }
  return db.runTransaction(async (tx) => {
    const condRef = db.collection('pnap_conducoes_externas').doc(conducaoId);
    const condSnap = await tx.get(condRef);
    if (!condSnap.exists) {
      throw new StateMachineError(404, 'CONDUCTION_NOT_FOUND', 'Condução externa não encontrada.');
    }
    const cond = condSnap.data() as ExternalConductionRecord;
    if (cond.status !== 'RASCUNHO' && cond.status !== 'AUTORIZADA') {
      throw new StateMachineError(
        409,
        'INVALID_STATE_TRANSITION',
        `Apenas conduções em RASCUNHO ou AUTORIZADA podem ser canceladas (estado atual: ${cond.status}).`
      );
    }
    const perm = canCreateExternalConduction(actor.user, cond.provinceId, cond.establishmentId);
    if (!perm.allowed) {
      throw new StateMachineError(403, 'FORBIDDEN_CONDUCTION_CANCEL', perm.reason);
    }
    const ssmRef = cond.solicitacaoSaidaMedicaId
      ? db.collection('pnap_health_exit_requests').doc(cond.solicitacaoSaidaMedicaId)
      : null;
    const ssmSnap = ssmRef ? await tx.get(ssmRef) : null;
    const nowIso = new Date().toISOString();
    const updated: ExternalConductionRecord = {
      ...cond,
      status: 'CANCELADA',
      cancelledAt: nowIso,
      cancelledByUid: actor.user.uid,
      cancelledByName: actor.user.profile.fullName,
      cancellationReason: reason.trim(),
      updatedAt: nowIso,
      version: (cond.version || 1) + 1
    };
    tx.set(condRef, cleanUndefined(updated));
    if (ssmRef && ssmSnap && ssmSnap.exists) {
      const updatedSsm = syncSolicitacaoSaidaWithConductionStatus(
        ssmSnap.data() as SolicitacaoSaidaMedica,
        'CANCELADA',
        nowIso
      );
      tx.set(ssmRef, cleanUndefined(updatedSsm));
    }
    writeTxAuditLog(
      tx,
      db,
      buildAuditRecord(actor, {
        action: 'EXTERNAL_CONDUCTION_CANCELLED',
        targetResource: `pnap/conducoes_externas/${conducaoId}`,
        details: `Condução cancelada (${cond.status} -> CANCELADA): ${reason.trim()}.`,
        previousState: cond.status,
        newState: 'CANCELADA',
        expectedVersion: cond.version,
        resultingVersion: updated.version
      })
    );
    return { conduction: updated };
  });
}

export async function assignEscortExternalConductionTransactional(
  db: Firestore,
  actor: ActorContext,
  conducaoId: string,
  input: {
    chefeEscoltaId: string;
    chefeEscoltaName?: string;
    agentesEscoltaIds: string[];
    agentesEscoltaNames?: string[];
    viaturas: ExternalConductionVehicle[];
    nivelRiscoEscolta?: EscortRiskLevel;
    despAcionada?: boolean;
    dataHoraSaidaPrevista?: string;
    dataHoraRetornoPrevista?: string;
  }
): Promise<{ conduction: ExternalConductionRecord }> {
  if (!input.chefeEscoltaId?.trim()) {
    throw new StateMachineError(422, 'ESCORT_CHIEF_REQUIRED', 'Informe o Chefe da Escolta.');
  }
  const cleanVehicles = (input.viaturas || [])
    .filter((v) => v.matricula?.trim() && v.tipo?.trim())
    .map((v) => ({ matricula: v.matricula.trim().toUpperCase(), tipo: v.tipo.trim() }));
  if (cleanVehicles.length === 0) {
    throw new StateMachineError(422, 'VEHICLE_REQUIRED', 'Informe pelo menos uma viatura válida.');
  }

  return db.runTransaction(async (tx) => {
    const condRef = db.collection('pnap_conducoes_externas').doc(conducaoId);
    const condSnap = await tx.get(condRef);
    if (!condSnap.exists) {
      throw new StateMachineError(404, 'CONDUCTION_NOT_FOUND', 'Condução externa não encontrada.');
    }
    const cond = condSnap.data() as ExternalConductionRecord;
    if (cond.status !== 'RASCUNHO') {
      throw new StateMachineError(
        409,
        'INVALID_STATE_TRANSITION',
        'Apenas conduções em RASCUNHO podem receber escala de escolta/viatura.'
      );
    }
    const perm = canCreateExternalConduction(actor.user, cond.provinceId, cond.establishmentId);
    if (!perm.allowed) {
      throw new StateMachineError(403, 'FORBIDDEN_ESCORT_ASSIGN', perm.reason);
    }

    const cleanAgentIds = Array.from(
      new Set((input.agentesEscoltaIds || []).map((x) => x.trim()).filter(Boolean))
    );
    const cleanAgentNames = (input.agentesEscoltaNames || []).map((x) => x.trim()).filter(Boolean);
    const nowIso = new Date().toISOString();
    const updated: ExternalConductionRecord = {
      ...cond,
      chefeEscoltaId: input.chefeEscoltaId.trim(),
      chefeEscoltaName: input.chefeEscoltaName?.trim() || input.chefeEscoltaId.trim(),
      agentesEscoltaIds: cleanAgentIds,
      agentesEscoltaNames: cleanAgentNames.length > 0 ? cleanAgentNames : cleanAgentIds,
      viaturas: cleanVehicles,
      ...(input.nivelRiscoEscolta ? { nivelRiscoEscolta: input.nivelRiscoEscolta } : {}),
      ...(input.despAcionada !== undefined ? { despAcionada: Boolean(input.despAcionada) } : {}),
      ...(input.dataHoraSaidaPrevista?.trim()
        ? { dataHoraSaidaPrevista: input.dataHoraSaidaPrevista.trim() }
        : {}),
      ...(input.dataHoraRetornoPrevista?.trim()
        ? { dataHoraRetornoPrevista: input.dataHoraRetornoPrevista.trim() }
        : {}),
      updatedAt: nowIso,
      version: (cond.version || 1) + 1
    };

    tx.set(condRef, cleanUndefined(updated));
    writeTxAuditLog(
      tx,
      db,
      buildAuditRecord(actor, {
        action: 'EXTERNAL_CONDUCTION_ESCORT_ASSIGNED',
        targetResource: `pnap/conducoes_externas/${conducaoId}`,
        details: `Escolta/viatura atribuída por ${actor.user.profile.fullName}: Chefe ${updated.chefeEscoltaName}, Viaturas ${cleanVehicles.map((v) => v.matricula).join(', ')}.`,
        expectedVersion: cond.version,
        resultingVersion: updated.version
      })
    );
    return { conduction: updated };
  });
}




