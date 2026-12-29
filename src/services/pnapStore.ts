import { 
  ProvinceId, 
  EstablishmentProfile, 
  Pavilion, 
  Block, 
  Cell, 
  PnapUser, 
  LegalTransitionRecord, 
  TransferRecord, 
  AuditLogEvent,
  ProvinceStatistics,
  ExitModality,
  ReleaseRecord,
  Inmate,
  InmateIncident,
  InmateVisit,
  InmateVisitor,
  AdmissionRecord,
  VisitorRecord,
  VisitRecord,
  JudicialProcess,
  CustodyState,
  AdmissionCycle,
  InmatePrecheckResult,
  PrecheckRecommendedFlow,
  LegalStatus,
  AdmissionCycleEntryReason,
  JudicialRecidivismStatus,
  MovementRecord,
  MovementType,
  ProfileFieldAuditEntry,
  HealthAlertSummary,
  IdDocumentType,
  MaritalStatus,
  EducationLevelCode,
  JudicialIntakeFraming,
  PreventiveDetentionBasis,
  MovementOperationCategory,
  TransferBiographicBulletin,
  TransferCheckInVerification,
  TransferDeterminingAuthority,
  TransferEscortPlan,
  TransferLegalReason,
  TransferModality,
  TransferOriginCheckoutData,
  TransferRouteIncident,
  AdmissionCourtRequestTask,
  AdmissionIndividualPlan,
  AdmissionIntakeProperty,
  AdmissionMedicalTriage72h,
  AdmissionModality,
  AdmissionObservationAct,
  AdmissionPendencyItem,
  AdmissionPhysicalIntegrityCheck,
  AdmissionPropertyItem,
  AdmissionPsychologyInterview,
  AdmissionRehabilitationIntake,
  AdmissionSpecialMedicalCondition,
  AdmissionStageHistoryEntry,
  AdmissionStateIssuance,
  AdmissionWorkflowStage,
  AdministrativeFieldStatus,
  AgeVerificationStatus,
  ConfidentialityAckStatus,
  JuvenileJurisdictionalReferralRecord,
  LegitimatingTitleStatus,
  PenalClassificationStatus,
  PhysicalIntegrityStatus,
  PhysicalPlacementStatus,
  UrgentCommunicationRecord,
  WarrantEndorsementStatus,
  CrimeFamilyCode,
  DeathApparentCause,
  DeathRecordData,
  DefinitiveBlockCode,
  DetentionInterval,
  DetentionLegalCategory,
  EscapeIncidentData,
  ExitChecklistData,
  ExitLicenseRequestData,
  ExitLicenseUsageRecord,
  ExitLicenseWorkflowStatus,
  ExtrapenalPassInfo,
  HealthRecord,
  InternalMovementType,
  PrisonRegime,
  ProcessMilestoneTarget,
  ProcessPhaseStatus,
  PsychicStateClassification,
  RecaptureDocumentsBundle,
  RecaptureStructuredPayload,
  RegimeChangeHistoryEntry,
  ReleaseWorkflowStage,
  SentenceLiquidationRecalculation,
  WarrantIssuerType,
  DisciplinaryIsolationState,
  EscortRiskLevel,
  ExternalConductionEquipment,
  ExternalConductionRecord,
  ExternalConductionType,
  ExternalConductionVehicle,
  HospitalGuardShiftEntry,
  UserRole,
  AgendaTimeWindow,
  OperationalEvent,
  OperationalEventAck,
  OperationalEventCategory,
  OperationalEventSourceModule,
  AtendimentoClinico,
  DisciplinaryDocumentRef,
  DisciplinaryProcessState,
  DisciplinaryReclusoHearing,
  DisciplinarySanctionType,
  DisciplinarySeverity,
  HealthOperationalCounters,
  HealthWorkspaceInmateSummary,
  IsolationHealthTask,
  JudicialCommunicationRecord,
  JudicialCommunicationStatus,
  JudicialCommunicationType,
  JudicialDecisionHistoryEntry,
  MedidaCoacaoType,
  PenalControlWorkspaceKpis,
  Prescricao,
  PreventiveSuspensionInterval,
  PriorityClinicalFollowUp,
  PriorityClinicalFollowUpHistoryEntry,
  PriorityFollowUpCategory,
  PriorityFollowUpLevel,
  PriorityFollowUpStatus,
  ProcessoDisciplinar,
  ProcessRole,
  SanitaryInspectionChecklist,
  SanitaryInspectionRecord,
  SolicitacaoSaidaMedica,
  TipoAtendimentoClinico,
  TipoSolicitacaoSaidaMedica,
  TriagemEntradaSaude,
  WorkFitnessConclusion,
  WorkFitnessEvaluationRecord,
  WorkFitnessProjection,
  WorkFitnessQueueItem,
  MatriculaEnsinoFormacao,
  ModalidadeEnsinoFormacao,
  OfflineOperationSyncRecord,
  OfflineQueueMigrationStatus,
  OfflineSerializedMutationPayload,
  OfflineSyncFailureKind,
  OfflineSyncStatus,
  OperationIdempotencyType,
  ParecerReabilitacao,
  ParecerReabilitacaoEstado,
  PlanoIndividualReabilitacao,
  PlanoIndividualVersao,
  RegistoTrabalhoOficina,
  RehabilitationCrimeFamilyBucket,
  RehabilitationWorkspaceKpis,
  TipoEntidadeTrabalho
} from '../types/pnap';
import {
  OFFLINE_QUEUE_STORAGE_PREFIX,
  buildBlockedMigrationStatus,
  buildNonPiiOfflineSummaryLabel,
  buildOfflineQueueStorageKey,
  classifyOfflineSyncError,
  computeOfflineRetryDelayMs,
  getBrowserLocalStorageAdapter,
  minimizeOfflineMutationPayload,
  sanitizeOfflineSyncSummaryLabel,
  summarizeOfflineQueueForSessionGuard,
  validateLegacyQueueMigrationPayload,
  type ClassifiedOfflineSyncError,
  type OfflineQueueStorageAdapter,
  type OfflineQueueWarningSummary
} from '../utils/offlineSyncPolicy';
import {
  createIndexedDbOfflineQueueAdapter,
  type OfflineQueueAsyncStorageAdapter
} from '../utils/offlineQueueIndexedDb';
import {
  buildOperationalAgendaEvents,
  filterAndMaskEventsForRole,
  filterEventsByTimeWindow
} from '../utils/operationalAgendaEngine';
import {
  DISCIPLINARY_SANCTION_LABELS,
  addBusinessDaysIso,
  addCalendarDaysIso,
  canStartSanctionExecution,
  computeDisciplinaryFurProjection,
  evaluateDefenseReadiness,
  generateIsolationHealthTasks,
  validateSanctionByLegalMatrix,
  verifyDisciplinaryCellAvailability
} from '../utils/disciplinaryWorkflow';
import {
  applyOperationalHealthFlagsToInmate,
  buildAutoTriagemEntrada72h,
  canUserScopeHealthRecord,
  computeHealthOperationalCounters,
  computeWorkFitnessQueue,
  sanitizeHealthCountersResponse,
  sanitizeSanitaryInspectionsList,
  syncSolicitacaoSaidaWithConductionStatus,
  validatePriorityFollowUpPayload,
  validateSanitaryInspectionPayload,
  validateTriagemEntradaPayload,
  validateWorkFitnessPayload
} from '../utils/healthWorkflow';
import {
  buildBoundedOperationIds,
  canAuthorizeObservationExtension,
  canManageRehabActivitiesAndOpinions,
  canManageRehabPlan,
  canProposeObservationExtension,
  canUserScopeRehab,
  computeEducationPriorityFlags,
  computeRehabWorkspaceKpis,
  mapCrimeFamilyCodeToRehabBucket,
  resolvePlanKindForInmate,
  resolveTechnicalBlockRecommendation,
  validateCourtRequest15dInsistence,
  validateWorkRegistrationPayload
} from '../utils/rehabilitationWorkflow';
import { isApiConfigured } from './apiClient';
import {
  isDevLabEnvironment,
  isEvaluationModeEnabled,
  isProductionRuntime
} from '../utils/envGuard';

function buildInlineInmateAvatar(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  const initials = `${parts[0]?.[0] || 'R'}${parts[parts.length - 1]?.[0] || 'P'}`.toUpperCase();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><rect width="120" height="120" rx="18" fill="#0b192c"/><circle cx="60" cy="60" r="48" fill="#1d4ed8" fill-opacity="0.22" stroke="#1d4ed8" stroke-width="2"/><text x="60" y="68" text-anchor="middle" font-family="ui-sans-serif, system-ui, sans-serif" font-size="34" font-weight="700" fill="#e2e8f0">${initials}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
import { 
  ESTABLISHMENTS_DATA, 
  PROVINCES_DATA,
  PROVINCE_STATISTICS, 
  INMATES_LOCAL_DB, 
  NATIONAL_INMATE_INDEX, 
  MOCK_AUDIT_LOGS,
  MOCK_TRANSFERS,
  MOCK_ADMISSIONS,
  MOCK_RELEASES,
  MOCK_VISITORS,
  MOCK_VISITS,
  MOCK_USERS
} from '../data/mockPnapData';
import {
  classifyPrecheckCandidates,
  inmateToNationalIndexItem,
  normalizeCompactCode,
  normalizeSearchText
} from '../utils/inmateSearch';
import { allocateCellOrProvisional } from '../utils/cellAllocation';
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
} from '../utils/clinicalConfidentiality';
import { buildUnifiedMovementRecord, inferMovementCategory } from '../utils/movementLedger';
import {
  canApproveTransfer,
  canConfirmTransferReception,
  canInitiateTransferRequest,
  canIssueMarchingOrder,
  canRegisterPhysicalTransferExit,
  canRegisterTransferIncident,
  evaluateEscortAdvanceNoticeHours,
  generateDigitalSignatureHash,
  generateDispatchOrderNumber,
  generateGuiaMarchaNumber,
  isTransferApprovedStatus,
  isTransferOpenStatus
} from '../utils/transferWorkflow';
import {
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
  canRegisterAdmissionAndWarrant,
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
} from '../utils/admissionWorkflow';
import {
  DEFINITIVE_SOLTURA_MODALITIES,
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
} from '../utils/exitWorkflow';
import {
  canApproveExitLicenseAsDirector,
  canManageLicenseOverdueOrRevoke,
  canRequestExitLicense,
  generateExitLicenseGuideNumber,
  isExitLicenseOverdue,
  validateExitLicenseRequest
} from '../utils/exitLicenseWorkflow';
import {
  addDaysToIsoDate,
  buildRecaptureOfficialDocuments,
  calculatePenaltyLiquidationOnRecapture,
  resolveEscapeDateForInmate,
  validateExitLicenseReturnPayload,
  validateRecapturePayload
} from '../utils/returnRecaptureWorkflow';
import {
  DEFAULT_LC_OPERATIONAL_PREP_DAYS,
  NEXT_PHASE_BY_MILESTONE,
  computeRevokedParoleLiquidation,
  computeSentenceLiquidation,
  evaluateInmatePenalDeadlinesSummary,
  mergeCalendarIntervalsAndCountUniqueDays,
  normalizeIsoDateOnly,
  resolveEffectivePhaseStatus,
  validateAcrescimo4Meses,
  validateCumuloJuridico,
  validateEspecialComplexidade,
  validatePreventiveSuspensionInterval
} from '../utils/penalDeadlinesEngine';
import { isVisitInsideUnit, normalizeVisitorBi } from '../utils/visitUtils';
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
} from '../utils/internalMovementEngine';
import {
  buildConductionFurSnapshot,
  canAuthorizeExternalConduction,
  canCreateExternalConduction,
  generateConductionGuideNumber,
  resolveCustodyStateOnConductionDepart,
  resolveMovementTypeOnConductionDepart,
  resolveMovementTypeOnConductionReturn,
  validateExternalConductionSubmission
} from '../utils/externalConductionEngine';
import {
  type FurEvent,
  PHYSICAL_CELL_HOLDING_STATES,
  ROSTER_EFFECTIVE_CUSTODY_STATES,
  evaluateFurTransition,
  toCanonicalFurStatus
} from '../utils/furStateMachine';
import {
  filterEstablishmentSubtreeForUser,
  isInmateInUserScope,
  isPhysicalLocationInUserScope,
  type PhysicalLocationTarget
} from '../utils/scopePolicy';

function vacateCellOnlyOffline(
  est: EstablishmentProfile | undefined,
  inmateId: string,
  cellId?: string
): void {
  if (!est) return;
  const inmatePresentInTrackedCells = Boolean(
    est.pavilions?.some((pav) =>
      pav.blocks.some((blk) => blk.cells.some((cell) => cell.inmateIds.includes(inmateId)))
    )
  );
  est.pavilions?.forEach((pav) => {
    pav.blocks.forEach((blk) => {
      blk.cells.forEach((cell) => {
        const matchesById = cell.inmateIds.includes(inmateId);
        const matchesLegacyFallback =
          !inmatePresentInTrackedCells &&
          Boolean(cellId && cell.cellId === cellId && cell.currentOccupants > 0);
        if (matchesById || matchesLegacyFallback) {
          cell.inmateIds = cell.inmateIds.filter((id) => id !== inmateId);
          cell.currentOccupants = Math.max(0, cell.currentOccupants - 1);
        }
      });
    });
  });
}

function consolidateOfflineProcesses(
  procs: JudicialProcess[],
  fallback: LegalStatus
): { consolidatedLegalStatus: LegalStatus; activeProcessesCount: number } {
  const active = procs.filter((p) => p.isActive && p.legalStatus !== 'EXTINTO');
  if (active.length === 0) {
    return {
      consolidatedLegalStatus: procs.length > 0 ? 'EXTINTO' : fallback,
      activeProcessesCount: 0
    };
  }
  const rank: Record<LegalStatus, number> = {
    TRANSITO_EM_JULGADO: 5,
    CONDENADO: 4,
    RECORRENTE: 3,
    PREVENTIVO: 2,
    DETIDO: 1,
    EXTINTO: 0
  };
  const sorted = [...active].sort((a, b) => (rank[b.legalStatus] || 0) - (rank[a.legalStatus] || 0));
  return {
    consolidatedLegalStatus: sorted[0].legalStatus,
    activeProcessesCount: active.length
  };
}

function syncOfflineInmateWithPenalDeadlines(inmate: Inmate, procs: JudicialProcess[]): Inmate {
  const consolidation = consolidateOfflineProcesses(procs, inmate.legal.legalStatus);
  const summary = evaluateInmatePenalDeadlinesSummary(inmate, procs);
  const primaryCond = procs.find(
    (p) =>
      p.isActive &&
      p.legalStatus !== 'EXTINTO' &&
      p.processPhaseStatus !== 'ABSORVIDO_CUMULO' &&
      (p.legalStatus === 'CONDENADO' || p.legalStatus === 'TRANSITO_EM_JULGADO')
  );
  const liq = summary.primaryLiquidation;
  const pp = summary.primaryPreventive;

  return {
    ...inmate,
    consolidatedLegalStatus: consolidation.consolidatedLegalStatus,
    activeProcessesCount: consolidation.activeProcessesCount,
    admission: {
      ...inmate.admission,
      ...(pp?.dataVencimentoPp ? { preventiveDetentionDeadline: pp.dataVencimentoPp } : {}),
      ...(liq?.dataLicenca14 ? { penaltyQuarterDate: liq.dataLicenca14 } : {}),
      ...(liq?.dataLc ? { penaltyHalfDate: liq.dataLc } : {}),
      ...(liq?.twoThirdsDate ? { penaltyTwoThirdsDate: liq.twoThirdsDate } : {})
    },
    legal: {
      ...inmate.legal,
      ...(consolidation.consolidatedLegalStatus !== 'EXTINTO'
        ? { legalStatus: consolidation.consolidatedLegalStatus }
        : {}),
      ...(primaryCond
        ? {
            totalSentenceYears: primaryCond.totalSentenceYears,
            totalSentenceMonths: primaryCond.totalSentenceMonths,
            ...(primaryCond.totalSentenceDays !== undefined
              ? { totalSentenceDays: primaryCond.totalSentenceDays }
              : {})
          }
        : {}),
      ...(pp?.initialDetentionDate ? { initialDetentionDate: pp.initialDetentionDate } : {}),
      diasDetracao: summary.uniqueDetractionDays,
      diasFuga: summary.totalEscapeDays,
      diasPerdao: summary.totalPardonDays,
      ...(liq
        ? {
            endOfSentenceDate: liq.dataTermoPena,
            eligibleParoleDate: liq.dataLc || '',
            ...(liq.dataLicenca14 ? { quarterSentenceDate: liq.dataLicenca14 } : {}),
            ...(liq.twoThirdsDate ? { twoThirdsDate: liq.twoThirdsDate } : {}),
            ...(liq.dataLc56Individual ? { fiveSixthsDate: liq.dataLc56Individual } : {}),
            crimeInadmissivelLc: Boolean(primaryCond?.crimeInadmissivelLc),
            crimeGraveTwoThirds: Boolean(primaryCond?.crimeGraveTwoThirds)
          }
        : {}),
      ...(summary.successiveEvaluation?.fiveSixthsCapDate
        ? { successiveFiveSixthsDate: summary.successiveEvaluation.fiveSixthsCapDate }
        : {})
    }
  };
}

function isMeaningfulBi(bi?: string | null): boolean {
  if (!bi) return false;
  const cleaned = bi.trim().toUpperCase().replace(/[\s._-]+/g, '');
  if (!cleaned) return false;
  return !['PENDENTE', 'ND', 'SBI', 'SEMBI', 'NAODECLARADO', 'SEMNUMERO', 'UNKNOWN'].includes(cleaned);
}

function isMeaningfulText(val?: string | null): boolean {
  if (!val) return false;
  const cleaned = val.trim().toUpperCase().replace(/[\s._-]+/g, '');
  if (!cleaned) return false;
  return !['ND', 'PENDENTE', 'NAODECLARADO', 'NAODECLARADA', 'EMVERIFICACAO', 'EMAPURAMENTO', 'CONTACTOPENDENTE', 'DESCONHECIDO'].includes(cleaned);
}

// Initial Mock Transitions (Transição Processual: Detido/Preventivo -> Condenado)
const INITIAL_LEGAL_TRANSITIONS: LegalTransitionRecord[] = [
  {
    transitionId: 'trans-001',
    inmateId: 'inm-lua-002',
    inmateName: 'Mateus Kiala André',
    matricula: 'LA-2023-0891',
    provinceId: 'luanda',
    establishmentId: 'comarca-viana',
    previousStatus: 'PREVENTIVO',
    newStatus: 'CONDENADO',
    courtName: 'Tribunal da Comarca de Luanda - 2ª Secção dos Crimes Comuns',
    sentenceAcordaoNumber: 'Acórdão n.º 312/TCL-2024',
    sentenceDate: '2024-03-15',
    transitDate: '2024-04-10',
    totalSentenceYears: 12,
    totalSentenceMonths: 0,
    regime: 'FECHADO',
    judgeName: 'Juiz de Direito Dr. Amadeu dos Santos',
    effectiveDate: '2024-04-10',
    registeredBy: 'Secretaria Judicial Central PNAP',
    notes: 'Condenação confirmada em recurso sem mais possibilidade de impugnação ordinária.'
  }
];

// Helper to compute automated capacity down the tree:
// Bloco: Σ celas * vagas
// Pavilhão: Σ blocos
// Estabelecimento: Σ pavilhões
export function computeStructureCapacities(establishment: EstablishmentProfile): EstablishmentProfile {
  let estTotal = 0;
  const updatedPavilions = (establishment.pavilions || []).map((pav) => {
    let pavTotal = 0;
    const updatedBlocks = (pav.blocks || []).map((blk) => {
      const normalizedCells = (blk.cells || []).map((c) => ({
        ...c,
        capacity: Math.max(0, Number(c.capacity) || 0),
        currentOccupants: Math.max(0, Number(c.currentOccupants) || 0),
        inmateIds: Array.isArray(c.inmateIds) ? c.inmateIds : []
      }));
      const blkTotal = normalizedCells.reduce((acc, c) => acc + c.capacity, 0);
      pavTotal += blkTotal;
      return {
        ...blk,
        ...(blk.blocoFamiliaDelitiva ? { blocoFamiliaDelitiva: blk.blocoFamiliaDelitiva } : {}),
        cells: normalizedCells,
        calculatedCapacity: blkTotal
      };
    });
    estTotal += pavTotal;
    return {
      ...pav,
      ...(pav.pavilhaoTipo ? { pavilhaoTipo: pav.pavilhaoTipo } : {}),
      genderScope: pav.genderScope || 'MISTO',
      allowedLegalStatus: pav.allowedLegalStatus || 'MISTO',
      blocks: updatedBlocks,
      calculatedCapacity: pavTotal
    };
  });

  return {
    ...establishment,
    genderPolicy: establishment.genderPolicy || 'MISTO',
    pavilions: updatedPavilions,
    totalCapacity: estTotal > 0 ? estTotal : Number(establishment.totalCapacity) || 0
  };
}

class PnapStoreService {
  private establishments: Record<string, EstablishmentProfile[]> = {};
  private provinceStats: Record<string, ProvinceStatistics> = {};
  private inmates: Inmate[] = [];
  private admissions: AdmissionRecord[] = [];
  private legalTransitions: LegalTransitionRecord[] = [];
  private physicalTransfers: TransferRecord[] = [];
  private releases: ReleaseRecord[] = [];
  private auditLogs: AuditLogEvent[] = [];
  private movements: MovementRecord[] = [];
  private externalConductions: ExternalConductionRecord[] = [];
  private agendaAcks: Record<string, OperationalEventAck> = {};
  private disciplinaryCases: ProcessoDisciplinar[] = [];
  private isolationHealthTasks: IsolationHealthTask[] = [];
  private judicialProcessesByInmate: Record<string, JudicialProcess[]> = {};
  private healthRecordsByInmate: Record<string, HealthRecord[]> = {};
  private healthTriages: TriagemEntradaSaude[] = [];
  private healthConsultations: AtendimentoClinico[] = [];
  private healthPrescriptions: Prescricao[] = [];
  private healthExitRequests: SolicitacaoSaidaMedica[] = [];
  private workFitnessEvaluations: WorkFitnessEvaluationRecord[] = [];
  private priorityFollowUps: PriorityClinicalFollowUp[] = [];
  private sanitaryInspectionsCache: SanitaryInspectionRecord[] = [];
  private healthClinicalSummaries: HealthWorkspaceInmateSummary[] = [];
  private rehabPlans: PlanoIndividualReabilitacao[] = [];
  private rehabEducations: MatriculaEnsinoFormacao[] = [];
  private rehabWorks: RegistoTrabalhoOficina[] = [];
  private rehabOpinions: ParecerReabilitacao[] = [];
  private judicialCommunications: JudicialCommunicationRecord[] = [];
  private lcPrepWindowDays: number = DEFAULT_LC_OPERATIONAL_PREP_DAYS;
  private listeners: Array<() => void> = [];
  private activeSessionUid: string | null = null;
  private sandboxDemoModeActive = false;
  private sessionClearedFailClosed = false;
  private offlineIdempotencyLocks = new Map<
    string,
    {
      operationType: OperationIdempotencyType;
      uid: string;
      operationId: string;
      targetId: string;
      payloadHash: string;
      admissionId: string;
      inmateId?: string;
      referralId?: string;
      createdAt: string;
    }
  >();
  private offlineSyncLedger = new Map<string, OfflineOperationSyncRecord>();
  private offlineQueueAsyncAdapter: OfflineQueueAsyncStorageAdapter | null =
    createIndexedDbOfflineQueueAdapter();
  private legacyQueueStorage: OfflineQueueStorageAdapter | null = getBrowserLocalStorageAdapter();
  private persistedOfflineQueueUids = new Set<string>();
  private hydratedOfflineUids = new Set<string>();
  private hydratingPromisesByUid = new Map<string, Promise<OfflineQueueMigrationStatus | null>>();
  private asyncWriteChainByUid = new Map<string, Promise<void>>();
  private migrationStatusByUid = new Map<string, OfflineQueueMigrationStatus>();

  private buildOfflineLockKey(uid: string, operationId: string): string {
    return `${uid}::${operationId}`;
  }

  /**
   * Configura o adaptador assíncrono primário (IndexedDB por omissão; adaptador em memória em testes).
   */
  setOfflineQueueAsyncAdapter(adapter: OfflineQueueAsyncStorageAdapter | null): void {
    this.offlineQueueAsyncAdapter = adapter;
    this.hydratedOfflineUids.clear();
    this.hydratingPromisesByUid.clear();
    this.migrationStatusByUid.clear();
  }

  getOfflineQueueAsyncAdapter(): OfflineQueueAsyncStorageAdapter | null {
    return this.offlineQueueAsyncAdapter;
  }

  /**
   * Configura exclusivamente o leitor/limpador da fila legada em localStorage para migração segura.
   * Nunca escreve novas operações em localStorage.
   */
  setOfflineQueueStorageAdapter(adapter: OfflineQueueStorageAdapter | null): void {
    this.legacyQueueStorage = adapter;
    this.hydratedOfflineUids.clear();
    this.hydratingPromisesByUid.clear();
    this.migrationStatusByUid.clear();
  }

  private enqueuePersistenceWrite(uid: string, writer: () => Promise<void>): void {
    const prev = this.asyncWriteChainByUid.get(uid) ?? Promise.resolve();
    const next = prev
      .catch(() => {})
      .then(writer)
      .catch(() => {
        // Persistence errors do not crash foreground UI; hydration/migration tracks integrity
      });
    this.asyncWriteChainByUid.set(uid, next);
  }

  async flushOfflineQueuePersistence(uidOverride?: string): Promise<void> {
    const uid = uidOverride?.trim();
    if (uid) {
      await (this.asyncWriteChainByUid.get(uid) ?? Promise.resolve());
      return;
    }
    await Promise.all(Array.from(this.asyncWriteChainByUid.values()));
  }

  private buildMinimizedActionableRecordsForUid(uid: string): OfflineOperationSyncRecord[] {
    const actionable: OfflineOperationSyncRecord[] = [];
    for (const rec of this.offlineSyncLedger.values()) {
      if (rec.uid !== uid) continue;
      if (rec.syncStatus !== 'PENDING_SYNC' && rec.syncStatus !== 'SYNC_FAILED') continue;
      actionable.push({
        ...rec,
        summaryLabel: sanitizeOfflineSyncSummaryLabel(rec.operationType, rec.summaryLabel),
        ...(rec.requestPayload
          ? { requestPayload: minimizeOfflineMutationPayload(rec.requestPayload) }
          : {})
      });
    }
    return actionable;
  }

  private persistOfflineQueueForUid(uid: string): void {
    const normalized = uid?.trim();
    if (!normalized) return;
    this.persistedOfflineQueueUids.add(normalized);
    const adapter = this.offlineQueueAsyncAdapter;
    if (!adapter) return;

    const toPersist = this.buildMinimizedActionableRecordsForUid(normalized);
    this.enqueuePersistenceWrite(normalized, async () => {
      if (toPersist.length === 0) {
        await adapter.deleteUidQueue(normalized);
      } else {
        await adapter.setUidQueue(normalized, toPersist);
      }
    });
  }

  getOfflineQueueMigrationStatus(uidOverride?: string): OfflineQueueMigrationStatus | null {
    const uid = uidOverride?.trim() || this.activeSessionUid;
    if (!uid) return null;
    return this.migrationStatusByUid.get(uid) || null;
  }

  isOfflineQueueMigrationBlocked(uidOverride?: string): boolean {
    const status = this.getOfflineQueueMigrationStatus(uidOverride);
    return status?.state === 'BLOCKED';
  }

  exportBlockedLegacyQueueJson(uidOverride?: string): string | null {
    const uid = uidOverride?.trim() || this.activeSessionUid;
    if (!uid || !this.legacyQueueStorage) return null;
    const legacyKey = buildOfflineQueueStorageKey(uid);
    const raw = this.legacyQueueStorage.getItem(legacyKey);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        return JSON.stringify({ legacyKey, rawCorrupt: true, exportedAt: new Date().toISOString() }, null, 2);
      }
      const minimized = parsed.map((entry) => {
        if (typeof entry !== 'object' || entry === null) return entry;
        const rec = entry as OfflineOperationSyncRecord;
        return {
          ...rec,
          summaryLabel: sanitizeOfflineSyncSummaryLabel(rec.operationType, rec.summaryLabel),
          ...(rec.requestPayload
            ? { requestPayload: minimizeOfflineMutationPayload(rec.requestPayload) }
            : {})
        };
      });
      return JSON.stringify(minimized, null, 2);
    } catch {
      return JSON.stringify({ legacyKey, rawCorrupt: true, exportedAt: new Date().toISOString() }, null, 2);
    }
  }

  acknowledgeBackupAndReleaseLegacyQueue(uidOverride?: string, confirmed = false): boolean {
    if (!confirmed) return false;
    const uid = uidOverride?.trim() || this.activeSessionUid;
    if (!uid || !this.legacyQueueStorage) return false;
    const legacyKey = buildOfflineQueueStorageKey(uid);
    try {
      this.legacyQueueStorage.removeItem(legacyKey);
      this.migrationStatusByUid.set(uid, {
        uid,
        state: 'MIGRATED',
        updatedAt: new Date().toISOString()
      });
      this.hydratedOfflineUids.add(uid);
      this.notify();
      return true;
    } catch {
      return false;
    }
  }

  async retryLegacyQueueMigration(uidOverride?: string): Promise<OfflineQueueMigrationStatus | null> {
    const uid = uidOverride?.trim() || this.activeSessionUid;
    if (!uid) return null;
    this.hydratedOfflineUids.delete(uid);
    this.hydratingPromisesByUid.delete(uid);
    this.migrationStatusByUid.delete(uid);
    return this.ensureOfflineQueueHydrated(uid);
  }

  async ensureOfflineQueueHydrated(uidOverride?: string): Promise<OfflineQueueMigrationStatus | null> {
    const normalized = uidOverride?.trim() || this.activeSessionUid;
    if (!normalized) return null;

    if (this.hydratedOfflineUids.has(normalized)) {
      return this.migrationStatusByUid.get(normalized) || null;
    }

    const inflight = this.hydratingPromisesByUid.get(normalized);
    if (inflight) {
      return inflight;
    }

    const promise = (async (): Promise<OfflineQueueMigrationStatus | null> => {
      this.persistedOfflineQueueUids.add(normalized);
      const adapter = this.offlineQueueAsyncAdapter;
      const legacyKey = buildOfflineQueueStorageKey(normalized);
      let legacyRaw: string | null = null;
      try {
        legacyRaw = this.legacyQueueStorage?.getItem(legacyKey) ?? null;
      } catch {
        legacyRaw = null;
      }

      if (!adapter) {
        if (legacyRaw) {
          const blocked = buildBlockedMigrationStatus({
            uid: normalized,
            code: 'INDEXEDDB_UNAVAILABLE',
            message:
              'O armazenamento IndexedDB está indisponível neste navegador, impedindo a migração segura da fila legada em localStorage.',
            legacyKey
          });
          this.migrationStatusByUid.set(normalized, blocked);
          this.notify();
          return blocked;
        }
        this.hydratedOfflineUids.add(normalized);
        return null;
      }

      let idbRecords: OfflineOperationSyncRecord[] = [];
      try {
        const stored = await adapter.getUidQueue(normalized);
        if (Array.isArray(stored)) {
          for (const item of stored) {
            if (
              typeof item === 'object' &&
              item !== null &&
              typeof item.operationId === 'string' &&
              item.uid === normalized &&
              (item.syncStatus === 'PENDING_SYNC' || item.syncStatus === 'SYNC_FAILED')
            ) {
              const sanitizedRec: OfflineOperationSyncRecord = {
                ...item,
                summaryLabel: sanitizeOfflineSyncSummaryLabel(
                  item.operationType,
                  item.summaryLabel
                ),
                ...(item.requestPayload
                  ? { requestPayload: minimizeOfflineMutationPayload(item.requestPayload) }
                  : {})
              };
              idbRecords.push(sanitizedRec);
              const ledgerKey = this.buildOfflineLockKey(normalized, sanitizedRec.operationId);
              if (!this.offlineSyncLedger.has(ledgerKey)) {
                this.offlineSyncLedger.set(ledgerKey, sanitizedRec);
              }
            }
          }
        }
      } catch (readErr) {
        const blocked = buildBlockedMigrationStatus({
          uid: normalized,
          code: 'INDEXEDDB_READ_FAILED',
          message:
            readErr instanceof Error && readErr.message
              ? `Falha ao ler a fila offline no IndexedDB (${readErr.message}).`
              : 'Falha ao ler a fila offline no IndexedDB.',
          legacyKey
        });
        this.migrationStatusByUid.set(normalized, blocked);
        this.notify();
        return blocked;
      }

      if (legacyRaw) {
        const validation = validateLegacyQueueMigrationPayload(normalized, legacyRaw);
        if (!validation.ok) {
          const blocked = buildBlockedMigrationStatus({
            uid: normalized,
            code: validation.code,
            message: validation.message,
            legacyKey,
            blockedOperationIds: validation.blockedOperationIds
          });
          this.migrationStatusByUid.set(normalized, blocked);
          this.notify();
          return blocked;
        }

        if (validation.actionableRecords.length > 0) {
          for (const rec of validation.actionableRecords) {
            const key = this.buildOfflineLockKey(normalized, rec.operationId);
            if (!this.offlineSyncLedger.has(key)) {
              this.offlineSyncLedger.set(key, rec);
            }
          }
          const merged = this.buildMinimizedActionableRecordsForUid(normalized);
          try {
            await adapter.setUidQueue(normalized, merged);
            const verifiedReadback = await adapter.getUidQueue(normalized);
            const verifiedIds = new Set(
              Array.isArray(verifiedReadback)
                ? verifiedReadback.map((r) => r.operationId)
                : []
            );
            const missingOpIds = validation.actionableRecords
              .map((r) => r.operationId)
              .filter((opId) => !verifiedIds.has(opId));
            if (missingOpIds.length > 0) {
              throw new Error(
                `MIGRATION_VERIFICATION_MISSING_OPS:${missingOpIds.join(',')}`
              );
            }
          } catch (migErr) {
            const blocked = buildBlockedMigrationStatus({
              uid: normalized,
              code: 'INDEXEDDB_MIGRATION_FAILED',
              message:
                migErr instanceof Error && migErr.message
                  ? `A migração para IndexedDB não pôde ser verificada (${migErr.message}). Os registos legados foram preservados sem apagamento.`
                  : 'A migração para IndexedDB não pôde ser verificada. Os registos legados foram preservados sem apagamento.',
              legacyKey,
              legacyItemCount: validation.actionableRecords.length,
              blockedOperationIds: validation.actionableRecords.map((r) => r.operationId)
            });
            this.migrationStatusByUid.set(normalized, blocked);
            this.notify();
            return blocked;
          }
        }

        // Remoção da chave legada em localStorage ocorre apenas após escrita + verificação bem-sucedida em IndexedDB
        try {
          this.legacyQueueStorage?.removeItem(legacyKey);
        } catch {
          // Ignore remove failure after verified IndexedDB persistence
        }
        const migratedStatus: OfflineQueueMigrationStatus = {
          uid: normalized,
          state: 'MIGRATED',
          legacyKey,
          legacyItemCount: validation.actionableRecords.length,
          updatedAt: new Date().toISOString()
        };
        this.migrationStatusByUid.set(normalized, migratedStatus);
        this.hydratedOfflineUids.add(normalized);
        this.notify();
        return migratedStatus;
      }

      if (idbRecords.length > 0) {
        this.notify();
      }
      this.hydratedOfflineUids.add(normalized);
      return this.migrationStatusByUid.get(normalized) || null;
    })().finally(() => {
      this.hydratingPromisesByUid.delete(normalized);
    });

    this.hydratingPromisesByUid.set(normalized, promise);
    return promise;
  }

  private clearAllPersistedOfflineQueues(): void {
    const uidsToClear = new Set<string>(this.persistedOfflineQueueUids);
    if (this.activeSessionUid) uidsToClear.add(this.activeSessionUid);

    if (this.offlineQueueAsyncAdapter) {
      for (const uid of uidsToClear) {
        const adapter = this.offlineQueueAsyncAdapter;
        this.enqueuePersistenceWrite(uid, async () => {
          await adapter.deleteUidQueue(uid);
        });
      }
    }

    if (this.legacyQueueStorage) {
      for (const uid of uidsToClear) {
        try {
          this.legacyQueueStorage.removeItem(buildOfflineQueueStorageKey(uid));
        } catch {
          // ignore
        }
      }
    }
    this.persistedOfflineQueueUids.clear();
    this.hydratedOfflineUids.clear();
    this.migrationStatusByUid.clear();
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const keysToRemove: string[] = [];
        for (let i = 0; i < window.localStorage.length; i += 1) {
          const k = window.localStorage.key(i);
          if (k && k.startsWith(OFFLINE_QUEUE_STORAGE_PREFIX)) {
            keysToRemove.push(k);
          }
        }
        keysToRemove.forEach((k) => window.localStorage.removeItem(k));
      }
    } catch {
      // ignore
    }
  }

  private shouldAllowMockSeed(): boolean {
    if (this.sandboxDemoModeActive) {
      return isDevLabEnvironment() || isEvaluationModeEnabled();
    }
    return !isProductionRuntime() && !isApiConfigured() && !this.sessionClearedFailClosed;
  }

  setActiveSessionUid(uid: string | null): void {
    const normalized = typeof uid === 'string' && uid.trim() ? uid.trim() : null;
    this.activeSessionUid = normalized;
    this.sessionClearedFailClosed = normalized === null;
    if (normalized) {
      void this.ensureOfflineQueueHydrated(normalized);
      this.notify();
    }
  }

  getActiveSessionUid(): string | null {
    return this.activeSessionUid;
  }

  clearOfflineQueueForUid(uid: string): void {
    const normalized = uid?.trim();
    if (!normalized) return;
    for (const [key, rec] of this.offlineSyncLedger.entries()) {
      if (rec.uid === normalized || key.startsWith(`${normalized}::`)) {
        this.offlineSyncLedger.delete(key);
      }
    }
    for (const [key, lock] of this.offlineIdempotencyLocks.entries()) {
      if (lock.uid === normalized || key.startsWith(`${normalized}::`)) {
        this.offlineIdempotencyLocks.delete(key);
      }
    }
    this.hydratedOfflineUids.delete(normalized);
    this.migrationStatusByUid.delete(normalized);
    if (this.offlineQueueAsyncAdapter) {
      const adapter = this.offlineQueueAsyncAdapter;
      this.enqueuePersistenceWrite(normalized, async () => {
        await adapter.deleteUidQueue(normalized);
      });
    }
    if (this.legacyQueueStorage) {
      try {
        this.legacyQueueStorage.removeItem(buildOfflineQueueStorageKey(normalized));
      } catch {
        // ignore
      }
    }
    this.notify();
  }

  resetSessionState(options?: {
    clearOfflineQueues?: boolean;
    clearOfflineQueueForUid?: string;
  }): void {
    this.establishments = {};
    this.provinceStats = {};
    this.inmates = [];
    this.admissions = [];
    this.legalTransitions = [];
    this.physicalTransfers = [];
    this.releases = [];
    this.auditLogs = [];
    this.movements = [];
    this.externalConductions = [];
    this.agendaAcks = {};
    this.disciplinaryCases = [];
    this.isolationHealthTasks = [];
    this.judicialProcessesByInmate = {};
    this.healthRecordsByInmate = {};
    this.healthTriages = [];
    this.healthConsultations = [];
    this.healthPrescriptions = [];
    this.healthExitRequests = [];
    this.workFitnessEvaluations = [];
    this.priorityFollowUps = [];
    this.sanitaryInspectionsCache = [];
    this.healthClinicalSummaries = [];
    this.rehabPlans = [];
    this.rehabEducations = [];
    this.rehabWorks = [];
    this.rehabOpinions = [];
    this.judicialCommunications = [];
    this.sandboxDemoModeActive = false;
    this.activeSessionUid = null;
    this.sessionClearedFailClosed = true;

    if (options?.clearOfflineQueues) {
      this.offlineSyncLedger.clear();
      this.offlineIdempotencyLocks.clear();
      this.clearAllPersistedOfflineQueues();
    } else if (options?.clearOfflineQueueForUid) {
      this.clearOfflineQueueForUid(options.clearOfflineQueueForUid);
      return;
    } else {
      // Ao terminar sessão, bloquear ou trocar de utilizador: se existir armazenamento IndexedDB ativo,
      // limpa o ledger em memória (rehidratará do IndexedDB por UID). Sem adaptador assíncrono (testes síncronos),
      // mantém o ledger isolado por UID sem expor a outros utilizadores.
      if (this.offlineQueueAsyncAdapter) {
        this.offlineSyncLedger.clear();
      }
      this.offlineIdempotencyLocks.clear();
      this.hydratedOfflineUids.clear();
      this.hydratingPromisesByUid.clear();
      this.migrationStatusByUid.clear();
    }
    this.notify();
  }

  restoreLocalTestDemoSeed(): void {
    if (isProductionRuntime() || isApiConfigured()) {
      return;
    }
    this.sandboxDemoModeActive = false;
    this.sessionClearedFailClosed = false;
    this.seedDemoData();
    this.notify();
  }

  enterSandboxDemoMode(uid?: string): void {
    if (!isDevLabEnvironment() && !isEvaluationModeEnabled()) {
      return;
    }
    this.resetSessionState({ clearOfflineQueues: false });
    this.sandboxDemoModeActive = true;
    this.sessionClearedFailClosed = false;
    if (uid?.trim()) {
      this.activeSessionUid = uid.trim();
      void this.ensureOfflineQueueHydrated(uid.trim());
    }
    this.seedDemoData();
    this.notify();
  }

  private resolveOfflineSyncTargetKey(
    operationId: string,
    uidOverride?: string
  ): { uid: string | null; key: string | null } {
    const explicitUid =
      typeof uidOverride === 'string' && uidOverride.trim() ? uidOverride.trim() : null;
    const effectiveUid = explicitUid ?? this.activeSessionUid;
    if (effectiveUid) {
      return {
        uid: effectiveUid,
        key: this.buildOfflineLockKey(effectiveUid, operationId)
      };
    }
    if (isProductionRuntime() || isApiConfigured() || this.sessionClearedFailClosed) {
      return { uid: null, key: null };
    }
    const matchingKeys: Array<{ key: string; uid: string }> = [];
    for (const [key, rec] of this.offlineSyncLedger.entries()) {
      if (rec.operationId === operationId) {
        matchingKeys.push({ key, uid: rec.uid });
      }
    }
    if (matchingKeys.length === 1) {
      return { uid: matchingKeys[0].uid, key: matchingKeys[0].key };
    }
    return { uid: null, key: null };
  }

  private recordOfflinePendingSync(params: {
    operationId: string;
    operationType: OperationIdempotencyType;
    uid: string;
    targetId?: string;
    admissionId?: string;
    inmateId?: string;
    pendencyId?: string;
    payloadHash?: string;
    summaryLabel?: string;
    requestPayload?: OfflineSerializedMutationPayload;
    failureKind?: OfflineSyncFailureKind;
    httpStatus?: number;
    errorCode?: string;
    lastError?: string;
    nextRetryAt?: string;
    lastAttemptAt?: string;
    attempts?: number;
  }): void {
    if (!params.operationId || !params.uid) return;
    const nowIso = new Date().toISOString();
    const ledgerKey = this.buildOfflineLockKey(params.uid, params.operationId);
    const prev = this.offlineSyncLedger.get(ledgerKey);
    const rawPayload = params.requestPayload || prev?.requestPayload;
    const minimizedPayload = rawPayload ? minimizeOfflineMutationPayload(rawPayload) : undefined;
    const nextRecord: OfflineOperationSyncRecord = {
      operationId: params.operationId,
      operationType: params.operationType,
      uid: params.uid,
      targetId: params.targetId || prev?.targetId || '',
      ...(params.admissionId || prev?.admissionId
        ? { admissionId: params.admissionId || prev?.admissionId }
        : {}),
      ...(params.inmateId || prev?.inmateId
        ? { inmateId: params.inmateId || prev?.inmateId }
        : {}),
      ...(params.pendencyId || prev?.pendencyId
        ? { pendencyId: params.pendencyId || prev?.pendencyId }
        : {}),
      ...(params.payloadHash || prev?.payloadHash
        ? { payloadHash: params.payloadHash || prev?.payloadHash }
        : {}),
      summaryLabel: sanitizeOfflineSyncSummaryLabel(
        params.operationType,
        params.summaryLabel || prev?.summaryLabel
      ),
      ...(minimizedPayload ? { requestPayload: minimizedPayload } : {}),
      ...(params.failureKind ? { failureKind: params.failureKind } : {}),
      ...(params.httpStatus !== undefined ? { httpStatus: params.httpStatus } : {}),
      ...(params.errorCode ? { errorCode: params.errorCode } : {}),
      ...(params.lastError ? { lastError: params.lastError } : {}),
      ...(params.nextRetryAt ? { nextRetryAt: params.nextRetryAt } : {}),
      ...(params.lastAttemptAt ? { lastAttemptAt: params.lastAttemptAt } : {}),
      syncStatus: 'PENDING_SYNC',
      attempts: params.attempts ?? (prev?.attempts || 0) + 1,
      createdAt: prev?.createdAt || nowIso,
      updatedAt: nowIso
    };
    this.offlineSyncLedger.set(ledgerKey, nextRecord);
    this.persistOfflineQueueForUid(params.uid);
  }

  enqueueOfflineMutation(params: {
    uid?: string;
    operationId: string;
    operationType: OperationIdempotencyType;
    targetId?: string;
    admissionId?: string;
    inmateId?: string;
    pendencyId?: string;
    payloadHash?: string;
    summaryLabel?: string;
    requestPayload: OfflineSerializedMutationPayload;
  }): OfflineOperationSyncRecord | null {
    const uid = params.uid?.trim() || this.activeSessionUid;
    if (!uid || !params.operationId) return null;
    this.recordOfflinePendingSync({
      operationId: params.operationId,
      operationType: params.operationType,
      uid,
      targetId: params.targetId,
      admissionId: params.admissionId,
      inmateId: params.inmateId,
      pendencyId: params.pendencyId,
      payloadHash: params.payloadHash,
      summaryLabel: params.summaryLabel,
      requestPayload: params.requestPayload,
      attempts: 0
    });
    const rec = this.offlineSyncLedger.get(this.buildOfflineLockKey(uid, params.operationId)) || null;
    this.notify();
    return rec;
  }

  recordApiMutationOutcomeFailure(params: {
    uid?: string;
    operationId: string;
    operationType: OperationIdempotencyType;
    targetId?: string;
    admissionId?: string;
    inmateId?: string;
    pendencyId?: string;
    payloadHash?: string;
    summaryLabel?: string;
    requestPayload?: OfflineSerializedMutationPayload;
    error: unknown;
    nowMs?: number;
  }): ClassifiedOfflineSyncError {
    const classified = classifyOfflineSyncError(params.error);
    const uid = params.uid?.trim() || this.activeSessionUid;
    if (!uid || !params.operationId) return classified;

    const nowMs = params.nowMs ?? Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const key = this.buildOfflineLockKey(uid, params.operationId);
    const prev = this.offlineSyncLedger.get(key);
    const nextAttempts = (prev?.attempts || 0) + (classified.kind === 'AUTH_PAUSED' ? 0 : 1);
    const rawPayload = params.requestPayload || prev?.requestPayload;
    const minimizedPayload = rawPayload ? minimizeOfflineMutationPayload(rawPayload) : undefined;

    if (classified.kind === 'AUTH_PAUSED') {
      this.offlineSyncLedger.set(key, {
        operationId: params.operationId,
        operationType: params.operationType,
        uid,
        targetId: params.targetId || prev?.targetId || '',
        ...(params.admissionId || prev?.admissionId
          ? { admissionId: params.admissionId || prev?.admissionId }
          : {}),
        ...(params.inmateId || prev?.inmateId
          ? { inmateId: params.inmateId || prev?.inmateId }
          : {}),
        ...(params.pendencyId || prev?.pendencyId
          ? { pendencyId: params.pendencyId || prev?.pendencyId }
          : {}),
        ...(params.payloadHash || prev?.payloadHash
          ? { payloadHash: params.payloadHash || prev?.payloadHash }
          : {}),
        summaryLabel: sanitizeOfflineSyncSummaryLabel(
          params.operationType,
          params.summaryLabel || prev?.summaryLabel
        ),
        ...(minimizedPayload ? { requestPayload: minimizedPayload } : {}),
        syncStatus: 'PENDING_SYNC',
        failureKind: 'AUTH_PAUSED',
        httpStatus: classified.httpStatus,
        errorCode: classified.errorCode,
        lastError: classified.message,
        lastAttemptAt: nowIso,
        nextRetryAt: undefined,
        attempts: prev?.attempts || 0,
        createdAt: prev?.createdAt || nowIso,
        updatedAt: nowIso
      });
      this.persistOfflineQueueForUid(uid);
      this.notify();
      return classified;
    }

    if (classified.kind === 'TRANSIENT') {
      const delayMs = computeOfflineRetryDelayMs(nextAttempts);
      const nextRetryAt = new Date(nowMs + delayMs).toISOString();
      this.offlineSyncLedger.set(key, {
        operationId: params.operationId,
        operationType: params.operationType,
        uid,
        targetId: params.targetId || prev?.targetId || '',
        ...(params.admissionId || prev?.admissionId
          ? { admissionId: params.admissionId || prev?.admissionId }
          : {}),
        ...(params.inmateId || prev?.inmateId
          ? { inmateId: params.inmateId || prev?.inmateId }
          : {}),
        ...(params.pendencyId || prev?.pendencyId
          ? { pendencyId: params.pendencyId || prev?.pendencyId }
          : {}),
        ...(params.payloadHash || prev?.payloadHash
          ? { payloadHash: params.payloadHash || prev?.payloadHash }
          : {}),
        summaryLabel: sanitizeOfflineSyncSummaryLabel(
          params.operationType,
          params.summaryLabel || prev?.summaryLabel
        ),
        ...(minimizedPayload ? { requestPayload: minimizedPayload } : {}),
        syncStatus: 'PENDING_SYNC',
        failureKind: 'TRANSIENT',
        ...(classified.httpStatus !== undefined ? { httpStatus: classified.httpStatus } : {}),
        errorCode: classified.errorCode,
        lastError: classified.message,
        lastAttemptAt: nowIso,
        nextRetryAt,
        attempts: nextAttempts,
        createdAt: prev?.createdAt || nowIso,
        updatedAt: nowIso
      });
      this.persistOfflineQueueForUid(uid);
      this.notify();
      return classified;
    }

    // DEFINITIVE rejection (400, 403, 404, 409, 422, invalid confirmation, etc.)
    this.offlineSyncLedger.set(key, {
      operationId: params.operationId,
      operationType: params.operationType,
      uid,
      targetId: params.targetId || prev?.targetId || '',
      ...(params.admissionId || prev?.admissionId
        ? { admissionId: params.admissionId || prev?.admissionId }
        : {}),
      ...(params.inmateId || prev?.inmateId
        ? { inmateId: params.inmateId || prev?.inmateId }
        : {}),
      ...(params.pendencyId || prev?.pendencyId
        ? { pendencyId: params.pendencyId || prev?.pendencyId }
        : {}),
      ...(params.payloadHash || prev?.payloadHash
        ? { payloadHash: params.payloadHash || prev?.payloadHash }
        : {}),
      summaryLabel: sanitizeOfflineSyncSummaryLabel(
        params.operationType,
        params.summaryLabel || prev?.summaryLabel
      ),
      ...(minimizedPayload ? { requestPayload: minimizedPayload } : {}),
      syncStatus: 'SYNC_FAILED',
      failureKind: 'DEFINITIVE',
      ...(classified.httpStatus !== undefined ? { httpStatus: classified.httpStatus } : {}),
      errorCode: classified.errorCode,
      lastError: classified.message,
      lastAttemptAt: nowIso,
      nextRetryAt: undefined,
      attempts: nextAttempts,
      createdAt: prev?.createdAt || nowIso,
      updatedAt: nowIso
    });
    const admIdx = this.admissions.findIndex(
      (a) => a.operationId === params.operationId || a.lastOperationId === params.operationId
    );
    if (admIdx >= 0) {
      this.admissions[admIdx] = {
        ...this.admissions[admIdx],
        syncStatus: 'SYNC_FAILED',
        syncError: classified.message
      };
    }
    this.persistOfflineQueueForUid(uid);
    this.notify();
    return classified;
  }

  getOfflineSyncStatus(operationId: string, uidOverride?: string): OfflineSyncStatus | undefined {
    const target = this.resolveOfflineSyncTargetKey(operationId, uidOverride);
    if (target.key) {
      const queuedStatus = this.offlineSyncLedger.get(target.key)?.syncStatus;
      if (queuedStatus) return queuedStatus;
    }
    if (
      target.uid ||
      (!isProductionRuntime() &&
        !isApiConfigured() &&
        !this.sessionClearedFailClosed &&
        !this.activeSessionUid)
    ) {
      const syncedAdm = this.admissions.find(
        (a) =>
          a.syncStatus === 'SYNCED' &&
          (a.operationId === operationId || a.lastOperationId === operationId)
      );
      if (syncedAdm) return 'SYNCED';
    }
    return undefined;
  }

  getOfflineSyncRecords(uidOverride?: string): OfflineOperationSyncRecord[] {
    const effectiveUid =
      typeof uidOverride === 'string' && uidOverride.trim()
        ? uidOverride.trim()
        : this.activeSessionUid;
    if (!effectiveUid) {
      return [];
    }
    return Array.from(this.offlineSyncLedger.values())
      .filter((rec) => rec.uid === effectiveUid)
      .sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
  }

  getActionableOfflineSyncRecords(uidOverride?: string): OfflineOperationSyncRecord[] {
    return this.getOfflineSyncRecords(uidOverride).filter(
      (rec) => rec.syncStatus === 'PENDING_SYNC' || rec.syncStatus === 'SYNC_FAILED'
    );
  }

  getOfflineQueueWarningSummary(uidOverride?: string): OfflineQueueWarningSummary {
    return summarizeOfflineQueueForSessionGuard(this.getOfflineSyncRecords(uidOverride));
  }

  markOfflineOperationSynced(
    operationId: string,
    target?: { admissionId?: string; inmateId?: string },
    uidOverride?: string
  ): void {
    if (!operationId) return;
    const resolved = this.resolveOfflineSyncTargetKey(operationId, uidOverride);
    if (!resolved.key || !resolved.uid) return;
    const prev = this.offlineSyncLedger.get(resolved.key);

    // Elimina completamente o payload local e o registo da fila após confirmação inequívoca (sem histórico local desnecessário)
    this.offlineSyncLedger.delete(resolved.key);
    this.offlineIdempotencyLocks.delete(resolved.key);
    this.persistOfflineQueueForUid(resolved.uid);

    const targetAdmId = target?.admissionId || prev?.admissionId;
    if (targetAdmId) {
      const admIdx = this.admissions.findIndex((a) => a.admissionId === targetAdmId);
      if (admIdx >= 0) {
        this.admissions[admIdx] = {
          ...this.admissions[admIdx],
          syncStatus: 'SYNCED',
          operationId,
          syncError: undefined
        };
      }
    }
    this.notify();
  }

  markOfflineOperationSyncFailed(
    operationId: string,
    errorMessage: string,
    uidOverride?: string
  ): void {
    if (!operationId) return;
    const effectiveUid =
      (typeof uidOverride === 'string' && uidOverride.trim() ? uidOverride.trim() : null) ??
      this.activeSessionUid;
    const resolved = this.resolveOfflineSyncTargetKey(operationId, uidOverride);
    const targetKey =
      resolved.key || (effectiveUid ? this.buildOfflineLockKey(effectiveUid, operationId) : null);
    const targetUid = resolved.uid || effectiveUid;
    if (!targetKey || !targetUid) return;

    const nowIso = new Date().toISOString();
    const prev = this.offlineSyncLedger.get(targetKey);
    if (prev) {
      this.offlineSyncLedger.set(targetKey, {
        ...prev,
        syncStatus: 'SYNC_FAILED',
        failureKind: 'DEFINITIVE',
        attempts: prev.attempts + 1,
        lastError: errorMessage,
        lastAttemptAt: nowIso,
        nextRetryAt: undefined,
        updatedAt: nowIso
      });
    } else {
      this.offlineSyncLedger.set(targetKey, {
        operationId,
        operationType: 'ADMIT_INMATE',
        uid: targetUid,
        targetId: '',
        summaryLabel: buildNonPiiOfflineSummaryLabel('ADMIT_INMATE'),
        syncStatus: 'SYNC_FAILED',
        failureKind: 'DEFINITIVE',
        attempts: 1,
        lastError: errorMessage,
        lastAttemptAt: nowIso,
        createdAt: nowIso,
        updatedAt: nowIso
      });
    }
    this.persistOfflineQueueForUid(targetUid);
    const admIdx = this.admissions.findIndex(
      (a) => a.operationId === operationId || a.lastOperationId === operationId
    );
    if (admIdx >= 0) {
      this.admissions[admIdx] = {
        ...this.admissions[admIdx],
        syncStatus: 'SYNC_FAILED',
        syncError: errorMessage
      };
    }
    this.notify();
  }

  prepareOfflineOperationForManualRetry(
    operationId: string,
    options?: { regenerateOperationId?: boolean; conflictReviewConfirmed?: boolean },
    uidOverride?: string
  ): OfflineOperationSyncRecord | null {
    if (!operationId) return null;
    const resolved = this.resolveOfflineSyncTargetKey(operationId, uidOverride);
    if (!resolved.key || !resolved.uid) return null;
    const prev = this.offlineSyncLedger.get(resolved.key);
    if (!prev || !prev.requestPayload) return null;

    if (options?.regenerateOperationId && options?.conflictReviewConfirmed !== true) {
      // Fail-closed: exige revisão explícita do conflito e segunda confirmação antes de gerar novo operationId
      return null;
    }

    const nowIso = new Date().toISOString();
    const nextOpId = options?.regenerateOperationId
      ? `${prev.operationId.slice(0, 24)}-r${Date.now().toString(36)}`
      : prev.operationId;
    const updatedBody: Record<string, unknown> = {
      ...prev.requestPayload.body,
      operationId: nextOpId
    };
    const nextPayload = minimizeOfflineMutationPayload({
      ...prev.requestPayload,
      body: updatedBody
    });

    if (nextOpId !== prev.operationId) {
      this.offlineSyncLedger.delete(resolved.key);
      this.offlineIdempotencyLocks.delete(resolved.key);
    }

    const nextKey = this.buildOfflineLockKey(resolved.uid, nextOpId);
    const nextRecord: OfflineOperationSyncRecord = {
      ...prev,
      operationId: nextOpId,
      requestPayload: nextPayload,
      syncStatus: 'PENDING_SYNC',
      failureKind: undefined,
      httpStatus: undefined,
      errorCode: undefined,
      lastError: undefined,
      nextRetryAt: undefined,
      updatedAt: nowIso
    };
    this.offlineSyncLedger.set(nextKey, nextRecord);
    this.persistOfflineQueueForUid(resolved.uid);
    this.notify();
    return nextRecord;
  }

  discardOfflineOperation(operationId: string, uidOverride?: string): boolean {
    if (!operationId) return false;
    const resolved = this.resolveOfflineSyncTargetKey(operationId, uidOverride);
    if (!resolved.key || !resolved.uid) return false;
    const existed = this.offlineSyncLedger.delete(resolved.key);
    this.offlineIdempotencyLocks.delete(resolved.key);
    this.persistOfflineQueueForUid(resolved.uid);
    this.notify();
    return existed;
  }

  private resolveCustody(inmate: Inmate): CustodyState {
    if (inmate.custodyState) return inmate.custodyState;
    switch (inmate.currentStatus) {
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

  private ensureCycles(inmate: Inmate): AdmissionCycle[] {
    if (Array.isArray(inmate.admissionCycles) && inmate.admissionCycles.length > 0) {
      return [...inmate.admissionCycles];
    }
    const custody = this.resolveCustody(inmate);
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
        entryDate: inmate.admission?.admissionDate || '2024-01-01',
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

  getProcessesForInmateOffline(inmateId: string): JudicialProcess[] {
    if (this.judicialProcessesByInmate[inmateId]) {
      return this.judicialProcessesByInmate[inmateId];
    }
    const inmate = this.inmates.find((i) => i.inmateId === inmateId);
    if (!inmate) return [];
    const custody = this.resolveCustody(inmate);
    const isLibertado = custody === 'LIBERTADO' || custody === 'FALECIDO';
    const seedProc: JudicialProcess = {
      processId: `proc-seed-${inmateId}`,
      inmateId,
      provinceId: inmate.provinceId,
      establishmentId: inmate.establishmentId,
      processNumber: inmate.admission?.processNumber || `PROC-${inmate.profile.matricula}`,
      courtName: inmate.admission?.courtName || 'Tribunal da Comarca',
      crimeCategory: inmate.legal.crimeCategory,
      penalCodeArticle: inmate.legal.penalCodeArticle,
      legalStatus: isLibertado ? 'EXTINTO' : inmate.legal.legalStatus,
      totalSentenceYears: inmate.legal.totalSentenceYears,
      totalSentenceMonths: inmate.legal.totalSentenceMonths,
      startDate: inmate.admission?.admissionDate || '2024-01-01',
      endOfSentenceDate: inmate.legal.endOfSentenceDate,
      eligibleParoleDate: inmate.legal.eligibleParoleDate,
      isActive: !isLibertado,
      suspendedForParole: custody === 'LIBERTADO' && inmate.lastExitModality === 'LIBERDADE_CONDICIONAL',
      updatedAt: inmate.updatedAt || new Date().toISOString(),
      updatedBy: inmate.updatedBy || 'Sistema PNAP'
    };
    this.judicialProcessesByInmate[inmateId] = [seedProc];
    return this.judicialProcessesByInmate[inmateId];
  }

  private syncEligibleLcOpinionOffline(
    user: PnapUser,
    inmate: Inmate,
    allProcs: JudicialProcess[]
  ): void {
    const custody = this.resolveCustody(inmate);
    if (custody === 'LIBERTADO' || custody === 'FALECIDO' || inmate.isTerminalClosure) return;
    const todayIso = new Date().toISOString().split('T')[0];
    const nowIso = new Date().toISOString();
    const lcPrepWindowDays = Math.max(
      1,
      Math.min(180, Math.floor(Number(this.lcPrepWindowDays) || DEFAULT_LC_OPERATIONAL_PREP_DAYS))
    );
    const summary = evaluateInmatePenalDeadlinesSummary(inmate, allProcs, todayIso, lcPrepWindowDays);
    const liq = summary.primaryLiquidation;
    if (
      !liq?.inLcPrepWindow ||
      !liq.processId ||
      liq.lcRuleApplied === 'VEDADA_ART_63' ||
      liq.decisaoJudicialLcEstado === 'CONCEDIDA' ||
      liq.decisaoJudicialLcEstado === 'REVOGADA'
    ) {
      return;
    }
    const activeCycleId =
      inmate.admissionCycles?.find((c) => c.status === 'ATIVO')?.cycleId ||
      inmate.admission?.admissionId ||
      `adm-${inmate.inmateId}`;
    const detId = `par-lc-${liq.processId}-${activeCycleId}`.replace(/[^a-zA-Z0-9_-]/g, '_');
    if (this.rehabOpinions.some((o) => o.id === detId)) return;
    const autoOpinion: ParecerReabilitacao = {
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
      evolucao: `Solicitação automática (Controlo Penal · regra interna ${lcPrepWindowDays}d) para parecer técnico de LC (${liq.marcoLcAplicavel} em ${liq.dataLc}).`,
      escolaridadeFormacao: inmate.rehabilitation.coursesEnrolled?.join(', ') || 'Em apuramento',
      participacao: 'A avaliar pela equipa de Reabilitação',
      assiduidade: 'A preencher pelo técnico',
      aproveitamento: 'A preencher pelo técnico',
      trabalho: inmate.rehabilitation.jobAssignment || 'Sem afetação registada',
      comportamento: inmate.rehabilitation.conductClassification || 'A confirmar com Disciplina',
      ambienteFamiliar: inmate.profile.emergencyContact?.name
        ? `${inmate.profile.emergencyContact.name} (${inmate.profile.emergencyContact.relationship})`
        : 'A confirmar',
      recomendacoes: 'Emitir parecer técnico informativo para instrução ao TEP (não vinculativo).',
      anexos: [],
      tecnicoUid: user.uid,
      tecnicoNome: 'Controlo Penal (Solicitação Automática)',
      dataParecer: nowIso,
      estado: 'PENDENTE',
      informativoNaoVinculativo: true,
      version: 1,
      criadoEm: nowIso,
      updatedAt: nowIso
    };
    this.rehabOpinions.unshift(autoOpinion);
  }

  precheckInmateOffline(
    user: PnapUser,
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
      biometricTemplateHash?: string;
    }
  ): InmatePrecheckResult {
    const PRECHECK_ALLOWED_ROLES: UserRole[] = [
      'CENTRAL_ADMIN',
      'PROVINCIAL_COMMAND',
      'ESTABLISHMENT_DIRECTOR',
      'OPERATIONAL_OFFICER',
      'PENAL_CONTROL',
      'AUDITOR_INSPECTOR'
    ];
    if (!PRECHECK_ALLOWED_ROLES.includes(user.assignments.role)) {
      this.auditLogs.unshift({
        eventId: `evt-pre-blk-${Date.now()}`,
        timestamp: new Date().toISOString(),
        userId: user.uid,
        userName: user.profile.fullName,
        userRole: user.assignments.role,
        userScopeProvince: user.assignments.assignedProvinceId,
        action: 'BLOCKED_PRECHECK_INMATE',
        targetResource: 'pnap/inmates/precheck',
        details: `Tentativa bloqueada de pré-triagem por perfil não autorizado (${user.assignments.role}).`,
        ipAddress: '10.0.0.1 (Terminal PNAP)',
        jurisdictionStatus: 'BLOCKED_ATTEMPT'
      });
      return {
        found: false,
        recommendedFlow: 'FIRST_ADMISSION',
        allowOperationalReentry: false,
        blockedReason: `Acesso Negado: Perfil ${user.assignments.role} sem competência de consulta/pré-triagem de entrada.`,
        requiresHumanValidation: false,
        candidateMatches: [],
        activeProcesses: [],
        paroleSuspendedProcesses: []
      };
    }

    if (query.idDocumentType !== undefined && !isValidIdDocumentType(query.idDocumentType)) {
      return {
        found: false,
        recommendedFlow: 'FIRST_ADMISSION',
        allowOperationalReentry: false,
        blockedReason: `Tipo de documento de identificação inválido (${String(query.idDocumentType)}).`,
        requiresHumanValidation: false,
        candidateMatches: [],
        activeProcesses: [],
        paroleSuspendedProcesses: []
      };
    }

    const precheckDlp = validateOperationalTextFields([
      { label: 'inmateId', value: query.inmateId, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
      { label: 'biNumber', value: query.biNumber, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
      { label: 'idDocumentNumber', value: query.idDocumentNumber, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
      { label: 'matricula', value: query.matricula, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
      { label: 'fullName', value: query.fullName, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
      { label: 'dateOfBirth', value: query.dateOfBirth, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
      { label: 'fatherName', value: query.fatherName, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
      { label: 'motherName', value: query.motherName, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX }
    ]);
    if (!precheckDlp.ok) {
      return {
        found: false,
        recommendedFlow: 'FIRST_ADMISSION',
        allowOperationalReentry: false,
        blockedReason: precheckDlp.message,
        requiresHumanValidation: false,
        candidateMatches: [],
        activeProcesses: [],
        paroleSuspendedProcesses: []
      };
    }

    const classification = classifyPrecheckCandidates(this.inmates, query);

    if (!classification.bestConfidence || classification.candidates.length === 0) {
      return {
        found: false,
        recommendedFlow: 'FIRST_ADMISSION',
        allowOperationalReentry: true,
        requiresHumanValidation: false,
        candidateMatches: [],
        activeProcesses: [],
        paroleSuspendedProcesses: []
      };
    }

    const topCandidate = classification.candidates[0];
    const found = this.inmates.find((i) => i.inmateId === topCandidate.inmateId);

    if (!found) {
      return {
        found: false,
        recommendedFlow: 'FIRST_ADMISSION',
        allowOperationalReentry: true,
        requiresHumanValidation: false,
        candidateMatches: [],
        activeProcesses: [],
        paroleSuspendedProcesses: []
      };
    }

    if (classification.requiresHumanValidation && !query.inmateId) {
      this.auditLogs.unshift({
        eventId: `evt-pre-hum-${Date.now()}`,
        timestamp: new Date().toISOString(),
        userId: user.uid,
        userName: user.profile.fullName,
        userRole: user.assignments.role,
        userScopeProvince: user.assignments.assignedProvinceId,
        action: 'NATIONAL_PRECHECK_HUMAN_REVIEW',
        targetResource: `pnap/inmates/${found.inmateId}`,
        details: `Correspondência ${topCandidate.confidence} detetada (${topCandidate.matchedReasons.join(', ')}). Validação humana obrigatória antes de vincular FUR ${found.profile.matricula}.`,
        ipAddress: '10.0.0.1 (Terminal PNAP)',
        jurisdictionStatus: 'CROSS_PROVINCE_QUERY'
      });

      return {
        found: true,
        recommendedFlow: 'HUMAN_REVIEW_DOUBTFUL_MATCH',
        allowOperationalReentry: false,
        blockedReason: `Correspondência ${topCandidate.confidence}: validação humana autorizada obrigatória antes de vincular ou criar nova FUR.`,
        matchConfidence: topCandidate.confidence,
        matchedReasons: topCandidate.matchedReasons,
        requiresHumanValidation: true,
        candidateMatches: classification.candidates,
        inmate: redactInmateClinicalData(found, user.assignments.role),
        custodyState: topCandidate.custodyState,
        activeProcesses: [],
        paroleSuspendedProcesses: [],
        pendingTransfer: null,
        activePass: found.activePass || null
      };
    }

    const procs = this.getProcessesForInmateOffline(found.inmateId);
    const activeProcesses = procs.filter((p) => p.isActive && p.legalStatus !== 'EXTINTO');
    const paroleSuspendedProcesses = procs.filter((p) => p.suspendedForParole === true);
    const custodyState = this.resolveCustody(found);
    const pendingTransfer =
      this.physicalTransfers.find(
        (t) =>
          t.inmateId === found.inmateId &&
          (t.status === 'EM_TRANSITO' || t.status === 'AUTORIZADO_CENTRAL' || t.status === 'PENDENTE')
      ) || null;

    let recommendedFlow: PrecheckRecommendedFlow = 'REENTRY_AFTER_RELEASE';
    let allowOperationalReentry = false;
    let blockedReason: string | undefined;

    if (custodyState === 'FALECIDO' || found.isTerminalClosure) {
      recommendedFlow = 'BLOCKED_TERMINAL_DECEASED';
      allowOperationalReentry = false;
      blockedReason = 'Óbito confirmado: bloqueio terminal permanente.';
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
      blockedReason = `Custódia ativa nacional (${custodyState}) em ${found.provinceId.toUpperCase()}.`;
    } else if (custodyState === 'EM_TRANSITO_TRANSFERENCIA') {
      recommendedFlow = 'RECEIVE_PENDING_TRANSFER';
      allowOperationalReentry = false;
      blockedReason = 'Transferência em curso. Conclua a recepção na aba Trânsito.';
    } else if (custodyState === 'EVADIDO') {
      recommendedFlow = 'RECAPTURE_EVADED';
      allowOperationalReentry = true;
    } else if (custodyState === 'EM_PASSE_EXTRAPENAL' || custodyState === 'NAO_RETORNADO_PASSE') {
      recommendedFlow = 'RETURN_FROM_EXTRAPENAL_PASS';
      allowOperationalReentry = true;
    } else if (custodyState === 'LIBERTADO') {
      allowOperationalReentry = true;
      recommendedFlow =
        paroleSuspendedProcesses.length > 0 || found.lastExitModality === 'LIBERDADE_CONDICIONAL'
          ? 'REVOKE_PAROLE_OR_NEW_CRIME'
          : 'REENTRY_AFTER_RELEASE';
    }

    this.auditLogs.unshift({
      eventId: `evt-pre-${Date.now()}`,
      timestamp: new Date().toISOString(),
      userId: user.uid,
      userName: user.profile.fullName,
      userRole: user.assignments.role,
      userScopeProvince: user.assignments.assignedProvinceId,
      action: 'NATIONAL_PRECHECK_CONSULTATION',
      targetResource: `pnap/inmates/${found.inmateId}`,
      details: `Consulta prévia nacional à FUR ${found.profile.matricula}: estado=${custodyState} | fluxo=${recommendedFlow}.`,
      ipAddress: '10.0.0.1 (Terminal PNAP)',
      jurisdictionStatus: 'AUTHORIZED'
    });

    return {
      found: true,
      recommendedFlow,
      allowOperationalReentry,
      ...(blockedReason ? { blockedReason } : {}),
      matchConfidence: topCandidate.confidence,
      matchedReasons: topCandidate.matchedReasons,
      requiresHumanValidation: false,
      candidateMatches: classification.candidates,
      inmate: redactInmateClinicalData(found, user.assignments.role),
      custodyState,
      activeProcesses,
      paroleSuspendedProcesses,
      pendingTransfer,
      activePass: found.activePass || null
    };
  }

  constructor() {
    if (!isProductionRuntime() && !isApiConfigured()) {
      this.seedDemoData();
    }
  }

  private seedDemoData() {
    this.inmates = [...INMATES_LOCAL_DB];
    this.admissions = [...MOCK_ADMISSIONS];
    this.legalTransitions = [...INITIAL_LEGAL_TRANSITIONS];
    this.physicalTransfers = [...MOCK_TRANSFERS];
    this.releases = [...MOCK_RELEASES];
    this.auditLogs = [...MOCK_AUDIT_LOGS];
    this.externalConductions = [];
    this.healthTriages = [];
    this.healthConsultations = [];
    this.healthPrescriptions = [];
    this.rehabPlans = [];
    this.rehabEducations = [];
    this.rehabWorks = [];
    this.rehabOpinions = [];

    // Initialize with existing data from mockPnapData
    Object.keys(ESTABLISHMENTS_DATA).forEach((provKey) => {
      this.establishments[provKey] = ESTABLISHMENTS_DATA[provKey].map((est) => ({
        ...est,
        provisioningStatus: 'HOMOLOGATED',
        homologatedAt: '2024-01-15T00:00:00Z',
        homologatedBy: 'Direcção Geral Central PNAP',
        homologationDecreeNumber: 'Despacho Homologatório Central n.º 001/2024'
      }));
    });

    Object.keys(PROVINCE_STATISTICS).forEach((provKey) => {
      this.provinceStats[provKey] = { ...PROVINCE_STATISTICS[provKey] };
    });

    // Seed Base Única de Movimentações a partir dos registos operacionais iniciais
    const seededMovements: MovementRecord[] = [];
    MOCK_ADMISSIONS.forEach((adm) => {
      seededMovements.push(
        buildUnifiedMovementRecord({
          movementId: `mov-seed-${adm.admissionId}`,
          inmateId: adm.inmateId,
          inmateName: adm.fullName,
          matricula: adm.matricula,
          provinceId: adm.provinceId,
          establishmentId: adm.establishmentId,
          type: 'PRIMEIRA_ADMISSAO',
          legalBasis: adm.crime,
          targetProvinceId: adm.provinceId,
          targetEstablishmentId: adm.establishmentId,
          documentNumber: adm.admissionId.toUpperCase(),
          authorityOrEscort: adm.courtName,
          reserveOriginCell: false,
          timestamp: adm.timestamp,
          operationStatus: 'CONCLUIDA',
          registeredByUid: 'seed-system',
          registeredByName: adm.registeredBy
        })
      );
    });
    MOCK_TRANSFERS.forEach((trf) => {
      const isDone = trf.status === 'CONCLUIDO';
      seededMovements.push(
        buildUnifiedMovementRecord({
          movementId: `mov-seed-${trf.transferId}`,
          inmateId: trf.inmateId,
          inmateName: trf.inmateName,
          matricula: trf.matricula,
          provinceId: trf.originProvinceId,
          establishmentId: trf.originEstablishmentId,
          type: isDone ? 'TRANSFERENCIA_RECEPCAO' : 'TRANSFERENCIA_DESPACHO',
          operationCategory: 'TRANSFERENCIA',
          legalBasis: trf.justification,
          originProvinceId: trf.originProvinceId,
          originEstablishmentId: trf.originEstablishmentId,
          targetProvinceId: trf.destinationProvinceId,
          targetEstablishmentId: trf.destinationEstablishmentId,
          destinationLabel: `${trf.destinationEstablishmentId} (${trf.destinationProvinceId.toUpperCase()})`,
          documentNumber: trf.transferId.toUpperCase(),
          authorityOrEscort: trf.securityEscort,
          reserveOriginCell: false,
          timestamp: `${trf.requestDate}T10:00:00Z`,
          operationStatus: isDone ? 'CONCLUIDA' : 'EM_TRANSITO',
          ...(isDone
            ? {
                receptionConfirmedAt: `${trf.requestDate}T16:00:00Z`,
                receptionConfirmedByName: trf.authorizedBy || 'Direção de Unidade'
              }
            : {}),
          transferModality: trf.transferModality || 'DEFINITIVA',
          registeredByUid: 'seed-system',
          registeredByName: trf.authorizedBy || 'Sistema PNAP',
          notes: trf.justification
        })
      );
    });
    MOCK_RELEASES.forEach((rel) => {
      seededMovements.push(
        buildUnifiedMovementRecord({
          movementId: `mov-seed-${rel.releaseId}`,
          inmateId: rel.inmateId,
          inmateName: rel.fullName,
          matricula: rel.matricula,
          provinceId: rel.provinceId,
          establishmentId: rel.establishmentId,
          type: 'SOLTURA_DEFINITIVA',
          legalBasis: rel.reason,
          originProvinceId: rel.provinceId,
          originEstablishmentId: rel.establishmentId,
          documentNumber: rel.alvaraNumber,
          authorityOrEscort: rel.judgeName,
          reserveOriginCell: false,
          timestamp: rel.registeredAt || `${rel.releaseDate}T12:00:00Z`,
          operationStatus: 'CONCLUIDA',
          registeredByUid: 'seed-system',
          registeredByName: rel.registeredBy
        })
      );
    });
    this.movements = seededMovements.sort((a, b) => b.timestamp.localeCompare(a.timestamp));

    // Seed inicial de Conduções do Dia a partir das FURs ativas
    const todayDate = new Date().toISOString().split('T')[0];
    const seedLuanda = this.inmates.find(
      (i) => i.provinceId === 'luanda' && this.resolveCustody(i) === 'ATIVO_NA_UNIDADE'
    );
    if (seedLuanda) {
      const snap = buildConductionFurSnapshot(seedLuanda);
      this.externalConductions.push({
        conducaoId: 'cond-seed-001',
        guideNumber: 'GC-LUA-2026-1042',
        furId: seedLuanda.inmateId,
        furIds: [seedLuanda.inmateId],
        fursSummary: [snap],
        internamentoId: snap.internamentoId,
        internamentoIds: { [seedLuanda.inmateId]: snap.internamentoId },
        provinceId: seedLuanda.provinceId,
        establishmentId: seedLuanda.establishmentId,
        tipo: 'DILIGENCIA_JUDICIAL',
        urgencia: false,
        destinoEntidade: 'Tribunal da Comarca de Luanda · 2.ª Secção Criminal',
        documentoRequisitorioRef: 'MANDADO-TCL-2026/0841',
        dataHoraSaidaPrevista: `${todayDate}T08:30`,
        dataHoraRetornoPrevista: `${todayDate}T16:30`,
        nivelRiscoEscolta: 'MEDIO',
        despAcionada: false,
        chefeEscoltaId: 'usr-lua-gate-01',
        chefeEscoltaName: 'Insp. Mateus Ngonga',
        agentesEscoltaIds: ['usr-lua-gate-01', 'usr-lua-op-01'],
        agentesEscoltaNames: ['Insp. Mateus Ngonga', 'Of. João Tchimbundu'],
        viaturas: [{ matricula: 'LD-45-88-PN', tipo: 'Viatura Celular Ligeira' }],
        armamentoEquipamento: {
          armas: '2x Pistola Makarov 9mm + 1x AKM',
          algemas: 2,
          radios: 'Canal Tático PNAP-02',
          coletes: 2
        },
        status: 'AUTORIZADA',
        authorizedAt: `${todayDate}T06:45:00Z`,
        authorizedByUid: 'usr-lua-dir-01',
        authorizedByName: 'Diretor do EP Luanda',
        authorizedByRole: 'ESTABLISHMENT_DIRECTOR',
        createdAt: `${todayDate}T06:15:00Z`,
        createdByUid: 'usr-lua-penal-01',
        createdByName: 'Controlo Penal Luanda',
        updatedAt: `${todayDate}T06:45:00Z`,
        version: 2
      });
    }

    // Seed inicial do Módulo Saúde (Triagem 72h pendente para demonstração em unidade ativa)
    const nowMs = Date.now();
    const nowIsoSeed = new Date(nowMs).toISOString();
    const pendingSeedInmates = this.inmates
      .filter((i) => this.resolveCustody(i) === 'ATIVO_NA_UNIDADE')
      .slice(0, 3);
    pendingSeedInmates.forEach((inm, idx) => {
      const admMatch = this.admissions.find((a) => a.inmateId === inm.inmateId);
      const admId = admMatch?.admissionId || inm.admission?.admissionId || `adm-seed-${inm.inmateId}`;
      this.healthTriages.push({
        id: `tri-${admId}`,
        furId: inm.inmateId,
        admissionId: admId,
        matricula: inm.profile.matricula,
        inmateName: inm.profile.fullName,
        provinceId: inm.provinceId,
        estabelecimentoId: inm.establishmentId,
        status: idx === 0 ? 'PENDENTE' : 'CONCLUIDA',
        geradaEm: new Date(nowMs - (idx === 0 ? 14 : 96) * 3600000).toISOString(),
        prazo72hAt: new Date(nowMs + (idx === 0 ? 58 : -24) * 3600000).toISOString(),
        urgenteEntrada: idx === 0,
        sinaisVitais:
          idx === 0
            ? {}
            : { pressaoArterial: '120/80', temperaturaC: '36.6', frequenciaCardiaca: '74' },
        lesoesEntrada: { possuiLesoes: false },
        doencasCronicas: inm.health.chronicDiseases || [],
        doencasTransmissiveis: [],
        alertaContagio: Boolean(inm.healthAlerts?.infectiousRisk),
        ...(inm.admission?.gestanteMes ? { gestanteMes: inm.admission.gestanteMes } : {}),
        ...(idx > 0
          ? {
              concluidaEm: new Date(nowMs - 48 * 3600000).toISOString(),
              triageOutcome: 'APTO_COMUM' as const,
              profissionalUid: 'seed-health',
              profissionalNome: 'Dr. António Kambinda'
            }
          : {}),
        updatedAt: nowIsoSeed
      });
    });

    if (seedLuanda) {
      const prescIdSeed = 'presc-seed-001';
      this.healthConsultations.push({
        id: 'atend-seed-001',
        furId: seedLuanda.inmateId,
        matricula: seedLuanda.profile.matricula,
        inmateName: seedLuanda.profile.fullName,
        provinceId: seedLuanda.provinceId,
        estabelecimentoId: seedLuanda.establishmentId,
        atendimentoAt: nowIsoSeed,
        tipoAtendimento: 'CONSULTA_ROTINA',
        queixa: 'Cefaleia tensional intermitente e lombalgia ligeira.',
        exameObjetivo: 'TA 125/80 mmHg · Apirético · Auscultação cardiopulmonar sem alterações.',
        diagnostico: 'Cefaleia tensional benigna (R51)',
        conduta: 'Analgesia oral simples por 5 dias e hidratação reforçada.',
        alertaContagio: false,
        regimeInternamento: 'AMBULATORIO',
        prescricaoIds: [prescIdSeed],
        profissionalUid: 'seed-health',
        profissionalNome: 'Dr. António Kambinda',
        immutable: true,
        createdAt: nowIsoSeed
      });
      this.healthPrescriptions.push({
        id: prescIdSeed,
        atendimentoId: 'atend-seed-001',
        furId: seedLuanda.inmateId,
        matricula: seedLuanda.profile.matricula,
        inmateName: seedLuanda.profile.fullName,
        provinceId: seedLuanda.provinceId,
        estabelecimentoId: seedLuanda.establishmentId,
        medicamento: 'Paracetamol',
        dosagem: '500mg',
        posologia: '1 comp. 8/8h se dor',
        duracaoDias: 5,
        viaAdministracao: 'Oral',
        farmaciaEstado: 'PRESCRITA',
        prescritoEm: nowIsoSeed,
        prescritoPorUid: 'seed-health',
        prescritoPorNome: 'Dr. António Kambinda',
        updatedAt: nowIsoSeed
      });
    }

    // Seed inicial coerente do Módulo Reabilitação vinculado a FUR + internamentoId
    const activeSeedInmates = this.inmates.filter(
      (i) => i.currentStatus === 'ATIVO' && !i.isTerminalClosure
    );
    const firstActive = activeSeedInmates[0];
    const secondActive = activeSeedInmates[1];

    if (firstActive) {
      const adm1Idx = this.admissions.findIndex((a) => a.inmateId === firstActive.inmateId);
      const intern1 =
        (adm1Idx >= 0 ? this.admissions[adm1Idx].admissionId : firstActive.admission?.admissionId) ||
        `adm-seed-${firstActive.inmateId}`;
      const plan1Id = 'pir-seed-001';
      const plan1Num = firstActive.admission?.triageIndividualPlanRef || 'PIR-LUA-2025-001';
      const plan1Kind = resolvePlanKindForInmate(firstActive);
      const start1 = new Date(nowMs - 40 * 86_400_000).toISOString();

      this.rehabPlans.push({
        id: plan1Id,
        planNumber: plan1Num,
        furId: firstActive.inmateId,
        internamentoId: intern1,
        matricula: firstActive.profile.matricula,
        inmateName: firstActive.profile.fullName,
        provinceId: firstActive.provinceId,
        estabelecimentoId: firstActive.establishmentId,
        tipo: plan1Kind,
        estado: 'ATIVO',
        regimeProposto: 'SEMIABERTO',
        trabalho: 'Oficina de Carpintaria do EP',
        formacao: 'Marcenaria Básica',
        escolaridade: '7.ª Classe (EJA)',
        atividadesFormativas: 'Educação Cívica e Mediação',
        temposLivres: 'Biblioteca e Desporto',
        assinaturaOuDigitalRecluso: true,
        responsaveisTecnicos: ['Dra. Catarina Domingos'],
        datasRevisao: [start1.slice(0, 10)],
        proximaRevisaoAt: new Date(nowMs + 14 * 86_400_000).toISOString().slice(0, 10),
        versoes: [
          {
            versaoNumero: 1,
            estado: 'ATIVO',
            regimeProposto: 'SEMIABERTO',
            trabalho: 'Oficina de Carpintaria do EP',
            formacao: 'Marcenaria Básica',
            escolaridade: '7.ª Classe (EJA)',
            atividadesFormativas: 'Educação Cívica e Mediação',
            temposLivres: 'Biblioteca e Desporto',
            assinaturaOuDigitalRecluso: true,
            responsaveisTecnicos: ['Dra. Catarina Domingos'],
            datasRevisao: [start1.slice(0, 10)],
            registadoAt: start1,
            registadoPorUid: 'seed-rehab',
            registadoPorNome: 'Dra. Catarina Domingos'
          }
        ],
        version: 1,
        criadoEm: start1,
        criadoPorUid: 'seed-rehab',
        criadoPorNome: 'Dra. Catarina Domingos',
        updatedAt: start1
      });

      firstActive.rehabilitation = {
        ...firstActive.rehabilitation,
        activePlanId: plan1Id,
        activePlanKind: plan1Kind,
        activePlanStatus: 'ATIVO',
        activePlanVersion: 1,
        jobAssignment: 'Oficina de Carpintaria do EP',
        totalPeculioKz: 18500
      };

      this.rehabEducations.push({
        id: 'edu-seed-001',
        furId: firstActive.inmateId,
        internamentoId: intern1,
        matricula: firstActive.profile.matricula,
        inmateName: firstActive.profile.fullName,
        provinceId: firstActive.provinceId,
        estabelecimentoId: firstActive.establishmentId,
        modalidade: 'ESCOLARIDADE',
        curso: '7.ª Classe · Ensino de Jovens e Adultos',
        instituicaoFormador: 'MED / Escola Interna do EP',
        dataInicio: start1.slice(0, 10),
        frequencia: 'Diária (Manhã)',
        assiduidadePercent: 92,
        aproveitamento: 'EM_CURSO',
        prioridadeAplicada: false,
        prioridadeMotivos: [],
        estado: 'ATIVA',
        proximaAvaliacaoAt: new Date(nowMs + 10 * 86_400_000).toISOString().slice(0, 10),
        registadoPorUid: 'seed-rehab',
        registadoPorNome: 'Dra. Catarina Domingos',
        version: 1,
        criadoEm: start1,
        updatedAt: start1
      });

      this.rehabWorks.push({
        id: 'wrk-seed-001',
        furId: firstActive.inmateId,
        internamentoId: intern1,
        matricula: firstActive.profile.matricula,
        inmateName: firstActive.profile.fullName,
        provinceId: firstActive.provinceId,
        estabelecimentoId: firstActive.establishmentId,
        atividade: 'Marcenaria & Reparação de Mobiliário',
        entidade: 'Oficina Central do EP',
        tipoEntidade: 'PUBLICA_EP',
        local: 'Pavilhão de Oficinas',
        tipoTrabalho: 'OFICINA_EP',
        aptidaoFisicoMental: 'APTO',
        horario: '08h00–12h00',
        assiduidadePercent: 95,
        producao: '14 carteiras escolares recuperadas',
        remuneracaoPeculio: 18500,
        dataInicio: start1.slice(0, 10),
        proximaAvaliacaoAt: new Date(nowMs + 12 * 86_400_000).toISOString().slice(0, 10),
        estado: 'ATIVO',
        registadoPorUid: 'seed-rehab',
        registadoPorNome: 'Dra. Catarina Domingos',
        version: 1,
        criadoEm: start1,
        updatedAt: start1
      });

      this.rehabOpinions.push({
        id: 'par-seed-001',
        parecerNumber: 'PAR-REAB-2025-001',
        furId: firstActive.inmateId,
        internamentoId: intern1,
        matricula: firstActive.profile.matricula,
        inmateName: firstActive.profile.fullName,
        provinceId: firstActive.provinceId,
        estabelecimentoId: firstActive.establishmentId,
        finalidade: 'GERAL',
        evolucao: 'Adaptação positiva às regras internas e assiduidade regular.',
        escolaridadeFormacao: 'Frequenta 7.ª Classe (92% assiduidade)',
        participacao: 'Ativa em oficina e biblioteca',
        assiduidade: '95% trabalho · 92% aulas',
        aproveitamento: 'Bom aproveitamento prático',
        trabalho: 'Oficina de Marcenaria (18.500 Kz acumulados)',
        comportamento: 'Sem infrações disciplinares no ciclo',
        ambienteFamiliar: 'Visitas regulares da mãe e cônjuge',
        recomendacoes: 'Manter acompanhamento formativo até revisão semestral do PIR.',
        anexos: [],
        tecnicoUid: 'seed-rehab',
        tecnicoNome: 'Dra. Catarina Domingos',
        dataParecer: nowIsoSeed,
        estado: 'FAVORAVEL',
        informativoNaoVinculativo: true,
        version: 1,
        criadoEm: nowIsoSeed,
        updatedAt: nowIsoSeed
      });
    }

    if (secondActive) {
      const adm2Idx = this.admissions.findIndex((a) => a.inmateId === secondActive.inmateId);
      const startObs = new Date(nowMs - 24 * 86_400_000).toISOString();
      const due30 = computeSlaDaysDeadline(startObs, 30);
      const due15 = computeSlaDaysDeadline(startObs, 15);
      if (adm2Idx >= 0) {
        this.admissions[adm2Idx] = {
          ...this.admissions[adm2Idx],
          observationConclusionAct: this.admissions[adm2Idx].observationConclusionAct || {
            status: 'PENDENTE',
            startedAtReception: startObs,
            dueAt30Days: due30,
            effectiveDueAt: due30,
            signedByDirector: false,
            signedBySpecialists: false,
            signedByInmate: false,
            sentToProvincialDirectorate: false,
            version: 1
          },
          courtRequestTask: this.admissions[adm2Idx].courtRequestTask || {
            status: 'ENVIADO',
            oficioNumber: `OF-JUIZ-${secondActive.provinceId.toUpperCase().slice(0, 3)}-2025-019`,
            sentAt: startObs,
            dueAt15Days: due15,
            dueAt30Days: due30,
            handledByName: 'Controlo Penal',
            version: 1
          }
        };
      }
    }
  }

  // Subscribe to changes
  subscribe(fn: () => void): () => void {
    this.listeners.push(fn);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== fn);
    };
  }

  private notify() {
    this.listeners.forEach((fn) => fn());
  }

  // --- 1. REGRAS DE AUTORIZAÇÃO GLOBAL ---
  canOperateProvince(user: PnapUser, provinceId: string): boolean {
    if (user.assignments.role === 'CENTRAL_ADMIN') return true;
    if (user.assignments.role === 'AUDITOR_INSPECTOR' && user.assignments.assignedProvinceId === 'all') {
      return true;
    }
    return user.assignments.assignedProvinceId === provinceId;
  }

  canOperatePhysicalLocation(
    user: PnapUser,
    target: PhysicalLocationTarget,
    options?: { allowUnallocatedEstablishment?: boolean }
  ): boolean {
    return isPhysicalLocationInUserScope(user, target, options);
  }

  canOperateInmate(user: PnapUser, inmate: Inmate): boolean {
    return isInmateInUserScope(user, inmate);
  }

  canProvision(user: PnapUser): boolean {
    return user.assignments.role === 'CENTRAL_ADMIN';
  }

  // --- 2. GETTERS & SINCRONIZAÇÃO LIVE API ---
  getInmates(): Inmate[] {
    return this.inmates;
  }

  getAdmissions(): AdmissionRecord[] {
    return this.admissions;
  }

  private syncNationalIndexFromInmate(inmate: Inmate) {
    if (!this.shouldAllowMockSeed()) {
      return;
    }
    const estList = this.establishments[inmate.provinceId] || [];
    const estName =
      estList.find((e) => e.establishmentId === inmate.establishmentId)?.name ||
      inmate.establishmentId;
    const provName = PROVINCES_DATA[inmate.provinceId]?.name || inmate.provinceId;
    const idxItem = inmateToNationalIndexItem(inmate, estName, provName);
    const existingIdx = NATIONAL_INMATE_INDEX.findIndex(
      (item) => item.inmateId === inmate.inmateId
    );
    if (existingIdx >= 0) {
      NATIONAL_INMATE_INDEX[existingIdx] = idxItem;
    } else {
      NATIONAL_INMATE_INDEX.unshift(idxItem);
    }
  }

  private syncMockDbInmateMirror(inmate: Inmate) {
    if (!this.shouldAllowMockSeed()) {
      return;
    }
    const localDbIdx = INMATES_LOCAL_DB.findIndex((i) => i.inmateId === inmate.inmateId);
    if (localDbIdx >= 0) {
      INMATES_LOCAL_DB[localDbIdx] = inmate;
    } else {
      INMATES_LOCAL_DB.unshift(inmate);
    }
    if (inmate?.profile && inmate?.legal) {
      this.syncNationalIndexFromInmate(inmate);
    }
  }

  upsertLiveInmate(inmate: Inmate) {
    const idx = this.inmates.findIndex((i) => i.inmateId === inmate.inmateId);
    if (idx >= 0) {
      this.inmates[idx] = inmate;
    } else {
      this.inmates.unshift(inmate);
    }
    if (!isProductionRuntime() && !isApiConfigured()) {
      this.syncMockDbInmateMirror(inmate);
    }
    this.notify();
  }

  syncLiveInmates(provinceId: ProvinceId, liveInmates: Inmate[]) {
    const mockIds = new Set(INMATES_LOCAL_DB.map((i) => i.inmateId));
    const others = this.inmates.filter((i) => i.provinceId !== provinceId && !mockIds.has(i.inmateId));
    this.inmates = [...liveInmates, ...others];
    this.notify();
  }

  syncLiveTransfers(transfers: TransferRecord[]) {
    this.physicalTransfers = transfers;
    this.notify();
  }

  syncLiveAdmissions(admissions: AdmissionRecord[]) {
    this.admissions = admissions;
    this.notify();
  }

  upsertLiveAdmission(admission: AdmissionRecord) {
    const opId = admission.operationId || admission.lastOperationId;
    const syncedAdmission: AdmissionRecord =
      opId && admission.syncStatus !== 'SYNC_FAILED'
        ? { ...admission, operationId: opId, syncStatus: 'SYNCED', syncError: undefined }
        : admission;
    const idx = this.admissions.findIndex((a) => a.admissionId === syncedAdmission.admissionId);
    if (idx >= 0) {
      this.admissions[idx] = syncedAdmission;
    } else {
      this.admissions.unshift(syncedAdmission);
    }
    if (opId && syncedAdmission.syncStatus === 'SYNCED' && this.activeSessionUid) {
      const ledgerKey = this.buildOfflineLockKey(this.activeSessionUid, opId);
      const prev = this.offlineSyncLedger.get(ledgerKey);
      if (prev) {
        this.offlineSyncLedger.set(ledgerKey, {
          ...prev,
          syncStatus: 'SYNCED',
          admissionId: syncedAdmission.admissionId,
          inmateId: syncedAdmission.inmateId,
          lastError: undefined,
          updatedAt: new Date().toISOString()
        });
      }
    }
    this.notify();
  }

  syncLiveReleases(releases: ReleaseRecord[]) {
    this.releases = releases;
    this.notify();
  }

  upsertLiveRelease(release: ReleaseRecord) {
    const idx = this.releases.findIndex((r) => r.releaseId === release.releaseId);
    if (idx >= 0) {
      this.releases[idx] = release;
    } else {
      this.releases.unshift(release);
    }
    this.notify();
  }

  getHealthRecordsForInmateOffline(user: PnapUser, inmateId: string): HealthRecord[] {
    if (user.assignments.role !== 'HEALTH_SPECIALIST') return [];
    const inmate = this.inmates.find((i) => i.inmateId === inmateId);
    if (!inmate || !this.canOperateProvince(user, inmate.provinceId)) return [];
    return this.healthRecordsByInmate[inmateId] || [];
  }

  syncLiveAuditLogs(logs: AuditLogEvent[]) {
    this.auditLogs = logs;
    this.notify();
  }

  syncLiveProvinceStats(statsMap: Record<string, ProvinceStatistics>, replaceAll = false) {
    this.provinceStats = replaceAll
      ? { ...statsMap }
      : { ...this.provinceStats, ...statsMap };
    this.notify();
  }

  restoreDemoStats() {
    if (
      isApiConfigured() ||
      (isProductionRuntime() && !this.sandboxDemoModeActive) ||
      (!isDevLabEnvironment() && !isEvaluationModeEnabled())
    ) {
      return;
    }
    const restored: Record<string, ProvinceStatistics> = {};
    Object.keys(PROVINCE_STATISTICS).forEach((provKey) => {
      restored[provKey] = { ...PROVINCE_STATISTICS[provKey] };
    });
    this.provinceStats = restored;
    this.notify();
  }

  syncLiveEstablishments(provinceId: ProvinceId, list: EstablishmentProfile[]) {
    this.establishments[provinceId] = list;
    this.notify();
  }

  getEstablishments(provinceId: string): EstablishmentProfile[] {
    return this.establishments[provinceId] || [];
  }

  getScopedEstablishments(user: PnapUser, provinceId: string): EstablishmentProfile[] {
    return (this.establishments[provinceId] || [])
      .map((est) => filterEstablishmentSubtreeForUser(user, est))
      .filter((est): est is EstablishmentProfile => Boolean(est));
  }

  getAllEstablishments(): Record<string, EstablishmentProfile[]> {
    return this.establishments;
  }

  getProvinceStats(provinceId: string): ProvinceStatistics {
    const stats = this.provinceStats[provinceId];
    if (!stats) {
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
    return {
      ...stats,
      occupancyRate: Math.round(Number(stats.occupancyRate) || 0)
    };
  }

  getAllProvinceStats(): Record<string, ProvinceStatistics> {
    return this.provinceStats;
  }

  getLegalTransitions(): LegalTransitionRecord[] {
    return this.legalTransitions;
  }

  getPhysicalTransfers(): TransferRecord[] {
    return this.physicalTransfers;
  }

  getReleases(): ReleaseRecord[] {
    return this.releases;
  }

  getAuditLogs(): AuditLogEvent[] {
    return this.auditLogs;
  }

  getMovements(
    user: PnapUser,
    filter?: { inmateId?: string; category?: MovementOperationCategory }
  ): MovementRecord[] {
    return this.movements.filter((m) => {
      const inScope =
        this.canOperateProvince(user, m.provinceId) ||
        (m.originProvinceId ? this.canOperateProvince(user, m.originProvinceId) : false) ||
        (m.targetProvinceId ? this.canOperateProvince(user, m.targetProvinceId) : false);
      if (!inScope) return false;
      if (filter?.inmateId && m.inmateId !== filter.inmateId) return false;
      if (filter?.category) {
        const cat = m.operationCategory || inferMovementCategory(m.type);
        if (cat !== filter.category) return false;
      }
      return true;
    });
  }

  getMovementsForInmate(inmateId: string): MovementRecord[] {
    return this.movements.filter((m) => m.inmateId === inmateId);
  }

  syncLiveExternalConductions(list: ExternalConductionRecord[]) {
    this.externalConductions = [...list].sort((a, b) =>
      a.dataHoraSaidaPrevista.localeCompare(b.dataHoraSaidaPrevista)
    );
    this.notify();
  }

  upsertLiveExternalConduction(cond: ExternalConductionRecord) {
    const idx = this.externalConductions.findIndex((c) => c.conducaoId === cond.conducaoId);
    if (idx >= 0) {
      this.externalConductions[idx] = cond;
    } else {
      this.externalConductions.unshift(cond);
    }
    this.externalConductions.sort((a, b) =>
      a.dataHoraSaidaPrevista.localeCompare(b.dataHoraSaidaPrevista)
    );
    this.notify();
  }

  getExternalConductions(user: PnapUser, provinceId?: ProvinceId): ExternalConductionRecord[] {
    return this.externalConductions
      .filter((c) => {
        if (user.assignments.role === 'CENTRAL_ADMIN') {
          return provinceId ? c.provinceId === provinceId : true;
        }
        if (
          user.assignments.role === 'AUDITOR_INSPECTOR' &&
          user.assignments.assignedProvinceId === 'all'
        ) {
          return provinceId ? c.provinceId === provinceId : true;
        }
        if (c.provinceId !== user.assignments.assignedProvinceId) return false;
        if (
          user.assignments.assignedEstablishmentId &&
          user.assignments.role !== 'PROVINCIAL_COMMAND' &&
          user.assignments.role !== 'AUDITOR_INSPECTOR'
        ) {
          return c.establishmentId === user.assignments.assignedEstablishmentId;
        }
        return true;
      })
      .sort((a, b) => a.dataHoraSaidaPrevista.localeCompare(b.dataHoraSaidaPrevista));
  }

  getEscortStaffCandidates(
    provinceId: ProvinceId,
    establishmentId?: string
  ): Array<{ uid: string; fullName: string; rank: string; badgeNumber: string; role: UserRole }> {
    if (isApiConfigured() || (isProductionRuntime() && !this.sandboxDemoModeActive)) {
      return [];
    }
    const fromUsers = MOCK_USERS.filter((u) => {
      if (u.assignments.assignedProvinceId !== provinceId && u.assignments.role !== 'CENTRAL_ADMIN') {
        return false;
      }
      if (
        establishmentId &&
        u.assignments.assignedEstablishmentId &&
        u.assignments.assignedEstablishmentId !== establishmentId
      ) {
        return false;
      }
      return [
        'GATE_SECURITY',
        'OPERATIONAL_OFFICER',
        'ESTABLISHMENT_DIRECTOR',
        'PROVINCIAL_COMMAND',
        'PENAL_CONTROL'
      ].includes(u.assignments.role);
    }).map((u) => ({
      uid: u.uid,
      fullName: u.profile.fullName,
      rank: u.profile.rank,
      badgeNumber: u.profile.badgeNumber,
      role: u.assignments.role
    }));

    const baseRoster: Array<{
      uid: string;
      fullName: string;
      rank: string;
      badgeNumber: string;
      role: UserRole;
    }> = [
      {
        uid: `ag-${provinceId}-01`,
        fullName: 'Agente 1.ª Cl. Paulo Cassoma',
        rank: 'Agente Prisional',
        badgeNumber: 'PNAP-ESC-101',
        role: 'GATE_SECURITY'
      },
      {
        uid: `ag-${provinceId}-02`,
        fullName: 'Subinsp. Helena Muondo',
        rank: 'Subinspetor Prisional',
        badgeNumber: 'PNAP-ESC-102',
        role: 'OPERATIONAL_OFFICER'
      },
      {
        uid: `ag-${provinceId}-03`,
        fullName: 'Agente 2.ª Cl. Bento Tchivela',
        rank: 'Agente Prisional',
        badgeNumber: 'PNAP-ESC-103',
        role: 'GATE_SECURITY'
      },
      {
        uid: `ag-${provinceId}-desp`,
        fullName: 'Chefe Equipa DESP · Ernesto Kiala',
        rank: 'Inspetor DESP',
        badgeNumber: 'DESP-009',
        role: 'OPERATIONAL_OFFICER'
      }
    ];

    const merged = [...fromUsers];
    baseRoster.forEach((b) => {
      if (!merged.some((m) => m.uid === b.uid)) merged.push(b);
    });
    return merged;
  }

  getIncidentsAcrossFurs(user: PnapUser): Array<{
    incident: InmateIncident;
    inmateId: string;
    inmateName: string;
    matricula: string;
    provinceId: ProvinceId;
    establishmentId: string;
    custodyState: CustodyState;
  }> {
    const rows: Array<{
      incident: InmateIncident;
      inmateId: string;
      inmateName: string;
      matricula: string;
      provinceId: ProvinceId;
      establishmentId: string;
      custodyState: CustodyState;
    }> = [];
    this.inmates
      .filter((inm) => this.canOperateProvince(user, inm.provinceId))
      .forEach((inm) => {
        (inm.incidents || []).forEach((inc) => {
          rows.push({
            incident: inc,
            inmateId: inm.inmateId,
            inmateName: inm.profile.fullName,
            matricula: inm.profile.matricula,
            provinceId: inm.provinceId,
            establishmentId: inm.establishmentId,
            custodyState: this.resolveCustody(inm)
          });
        });
      });
    return rows.sort((a, b) => b.incident.date.localeCompare(a.incident.date));
  }

  // --- 3. PROVISIONAMENTO EM DUAS FASES (RASCUNHO & HOMOLOGAÇÃO) ---
  
  // FASE 1: Salvar Rascunho (Draft)
  saveDraftEstablishment(
    user: PnapUser, 
    establishmentData: Omit<EstablishmentProfile, 'provisioningStatus' | 'totalCapacity'> & { totalCapacity?: number }
  ): { success: boolean; message: string; establishment?: EstablishmentProfile } {
    if (!this.canProvision(user)) {
      return { 
        success: false, 
        message: 'Acesso Negado: Apenas a Direcção Geral Central pode provisionar estruturas prisionais.' 
      };
    }

    const provinceKey = establishmentData.provinceId;
    if (!this.establishments[provinceKey]) {
      this.establishments[provinceKey] = [];
    }

    // Calcula capacidade hierárquica automática
    const draftProfile: EstablishmentProfile = computeStructureCapacities({
      ...establishmentData,
      totalCapacity: establishmentData.totalCapacity || 0,
      activeInmatesCount: 0,
      provisioningStatus: 'DRAFT'
    });

    // Substitui se já existir o rascunho com o mesmo ID, senão insere
    const existingIndex = this.establishments[provinceKey].findIndex(
      (e) => e.establishmentId === draftProfile.establishmentId
    );

    if (existingIndex >= 0) {
      this.establishments[provinceKey][existingIndex] = draftProfile;
    } else {
      this.establishments[provinceKey].push(draftProfile);
    }

    // Regista log de auditoria do rascunho
    this.auditLogs.unshift({
      eventId: `evt-draft-${Date.now()}`,
      timestamp: new Date().toISOString(),
      userId: user.uid,
      userName: user.profile.fullName,
      userRole: user.assignments.role,
      userScopeProvince: 'CENTRAL_GLOBAL',
      action: 'ESTABLISHMENT_DRAFT_SAVED',
      targetResource: `pnap/provinces/${provinceKey}/establishments/${draftProfile.establishmentId}`,
      details: `Rascunho gravado: ${draftProfile.name || 'Sem nome'} (${provinceKey.toUpperCase()}). Capacidade: ${draftProfile.totalCapacity} vagas.`,
      ipAddress: '10.0.0.1 (VPN Segura PNAP)',
      jurisdictionStatus: 'AUTHORIZED'
    });

    this.notify();
    return { 
      success: true, 
      message: `Rascunho gravado (${draftProfile.totalCapacity} vagas).`,
      establishment: draftProfile
    };
  }

  // FASE 2: Homologação Oficial (Homologate & Activate)
  homologateEstablishment(
    user: PnapUser,
    provinceId: ProvinceId,
    establishmentId: string,
    decreeNumber: string
  ): { success: boolean; message: string; establishment?: EstablishmentProfile } {
    if (!this.canProvision(user)) {
      return { 
        success: false, 
        message: 'Acesso Negado: Apenas o Administrador Central (Director Geral) possui autorização global de homologação.' 
      };
    }

    const provinceList = this.establishments[provinceId];
    if (!provinceList) {
      return { success: false, message: 'Província não encontrada no registo central.' };
    }

    const targetEst = provinceList.find((e) => e.establishmentId === establishmentId);
    if (!targetEst) {
      return { success: false, message: 'Estabelecimento prisional não encontrado.' };
    }

    // Validação estrutural integral obrigatória para HOMOLOGATED
    const recomputed = computeStructureCapacities(targetEst);
    if (!recomputed.name || !recomputed.name.trim()) {
      return { success: false, message: 'Homologação rejeitada: Nome oficial da estrutura obrigatório.' };
    }

    if (!recomputed.pavilions || recomputed.pavilions.length === 0) {
      return { success: false, message: 'Homologação rejeitada: A estrutura deve conter no mínimo 1 Pavilhão.' };
    }

    for (const pav of recomputed.pavilions) {
      if (!pav.name || !pav.name.trim()) {
        return { success: false, message: 'Homologação rejeitada: Todos os pavilhões devem ter nome.' };
      }
      if (!pav.blocks || pav.blocks.length === 0) {
        return { success: false, message: `Homologação rejeitada: Pavilhão "${pav.name}" sem blocos.` };
      }
      for (const blk of pav.blocks) {
        if (!blk.name || !blk.name.trim()) {
          return { success: false, message: `Homologação rejeitada: Selecione o bloco em "${pav.name}".` };
        }
        if (!blk.cells || blk.cells.length === 0) {
          return { success: false, message: `Homologação rejeitada: "${blk.name}" sem celas registadas.` };
        }
        for (const cell of blk.cells) {
          if (!cell.code || !cell.code.trim()) {
            return { success: false, message: `Homologação rejeitada: Existem celas sem código em "${blk.name}".` };
          }
          if (!Number.isFinite(cell.capacity) || cell.capacity <= 0) {
            return { success: false, message: `Homologação rejeitada: Cela "${cell.code}" sem capacidade válida.` };
          }
        }
      }
    }

    if (recomputed.totalCapacity <= 0) {
      return { success: false, message: 'Homologação rejeitada: A capacidade calculada das celas é zero.' };
    }

    if (!decreeNumber || !decreeNumber.trim()) {
      return { success: false, message: 'Homologação rejeitada: Informe o N.º do Despacho Homologatório.' };
    }

    // Ativação e Homologação Oficial
    recomputed.provisioningStatus = 'HOMOLOGATED';
    recomputed.homologatedAt = new Date().toISOString();
    recomputed.homologatedBy = `${user.profile.fullName} (${user.profile.rank})`;
    recomputed.homologationDecreeNumber = decreeNumber.trim();

    // Atualiza lista
    const estIndex = provinceList.findIndex((e) => e.establishmentId === establishmentId);
    provinceList[estIndex] = recomputed;

    // Recalcula estatísticas oficiais da província (somatório dos estabelecimentos homologados)
    const homologatedInProvince = provinceList.filter((e) => e.provisioningStatus === 'HOMOLOGATED');
    const totalCap = homologatedInProvince.reduce((sum, e) => sum + e.totalCapacity, 0);
    const totalActive = homologatedInProvince.reduce((sum, e) => sum + e.activeInmatesCount, 0);

    const prevStats = this.getProvinceStats(provinceId);
    this.provinceStats[provinceId] = {
      ...prevStats,
      establishmentsCount: homologatedInProvince.length,
      totalCapacity: totalCap,
      activeInmates: totalActive,
      availableSpots: Math.max(0, totalCap - totalActive),
      occupancyRate: totalCap > 0 ? Math.round((totalActive / totalCap) * 100) : 0
    };

    // Regista log de auditoria global imutável
    this.auditLogs.unshift({
      eventId: `evt-homolog-${Date.now()}`,
      timestamp: new Date().toISOString(),
      userId: user.uid,
      userName: user.profile.fullName,
      userRole: user.assignments.role,
      userScopeProvince: 'CENTRAL_GLOBAL',
      action: 'ESTABLISHMENT_HOMOLOGATED',
      targetResource: `pnap/provinces/${provinceId}/establishments/${establishmentId}`,
      details: `HOMOLOGAÇÃO OFICIAL: ${recomputed.name} (${provinceId.toUpperCase()}) ativado com ${recomputed.totalCapacity} vagas. Despacho: ${recomputed.homologationDecreeNumber}.`,
      ipAddress: '10.0.0.1 (VPN Segura PNAP)',
      jurisdictionStatus: 'AUTHORIZED'
    });

    this.notify();
    return {
      success: true,
      message: `${recomputed.name} homologado em ${provinceId.toUpperCase()} (${recomputed.totalCapacity} vagas).`,
      establishment: recomputed
    };
  }

  // --- 4. TRANSIÇÃO PENAL (DETIDO/PREVENTIVO → CONDENADO · ATUALIZAÇÃO DA FICHA ÚNICA) ---
  registerLegalTransition(
    user: PnapUser,
    transitionData: {
      inmateId: string;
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
      regime: 'FECHADO' | 'SEMI_ABERTO';
      judgeName?: string;
      endOfSentenceDate?: string;
      eligibleParoleDate?: string;
      notes?: string;
    }
  ): { success: boolean; message: string; record?: LegalTransitionRecord; inmate?: Inmate } {
    if (!transitionData.inmateId) {
      return { success: false, message: 'Localize e selecione o recluso pela sua Ficha Única.' };
    }

    const targetIdx = this.inmates.findIndex((inm) => inm.inmateId === transitionData.inmateId);
    if (targetIdx < 0) {
      return { success: false, message: 'Ficha Única do recluso não encontrada.' };
    }
    const targetInmate = this.inmates[targetIdx];

    if (!this.canOperateProvince(user, targetInmate.provinceId)) {
      this.auditLogs.unshift({
        eventId: `evt-trans-blk-${Date.now()}`,
        timestamp: new Date().toISOString(),
        userId: user.uid,
        userName: user.profile.fullName,
        userRole: user.assignments.role,
        userScopeProvince: user.assignments.assignedProvinceId,
        action: 'BLOCKED_LEGAL_TRANSITION_ATTEMPT',
        targetResource: `pnap/provinces/${targetInmate.provinceId}/inmates/${targetInmate.inmateId}`,
        details: `Tentativa bloqueada de transição penal para ${targetInmate.profile.fullName} fora da jurisdição autorizada.`,
        ipAddress: '10.0.0.1 (Terminal PNAP)',
        jurisdictionStatus: 'BLOCKED_ATTEMPT'
      });
      this.notify();
      return {
        success: false,
        message: `Acesso Negado: Sem competência territorial na província de ${targetInmate.provinceId.toUpperCase()}.`
      };
    }

    if (targetInmate.currentStatus !== 'ATIVO') {
      return {
        success: false,
        message: `Transição rejeitada: Recluso não está ATIVO (${targetInmate.currentStatus}).`
      };
    }

    const existingProcs = this.getProcessesForInmateOffline(targetInmate.inmateId);
    const targetProc = transitionData.processId
      ? existingProcs.find((p) => p.processId === transitionData.processId)
      : existingProcs.find(
          (p) => p.isActive && (p.legalStatus === 'PREVENTIVO' || p.legalStatus === 'RECORRENTE')
        );

    const statusToCheck = targetProc ? targetProc.legalStatus : targetInmate.legal.legalStatus;
    if (statusToCheck !== 'PREVENTIVO' && statusToCheck !== 'RECORRENTE') {
      return {
        success: false,
        message: `Transição já efetuada: Ficha Única já consta como ${statusToCheck}.`
      };
    }

    const years = Math.max(0, Math.floor(Number(transitionData.totalSentenceYears) || 0));
    const extraMonths = Math.max(0, Math.min(11, Math.floor(Number(transitionData.totalSentenceMonths) || 0)));
    const extraDays = Math.max(0, Math.floor(Number(transitionData.totalSentenceDays) || 0));
    const totalMonths = years * 12 + extraMonths;

    if (
      !transitionData.sentenceAcordaoNumber.trim() ||
      !transitionData.transitDate.trim() ||
      (totalMonths <= 0 && extraDays <= 0)
    ) {
      return {
        success: false,
        message: 'Preencha N.º do Mandado/Acórdão, Data de Trânsito e Pena válida.'
      };
    }

    const nowIso = new Date().toISOString();
    const transitIso = normalizeIsoDateOnly(transitionData.transitDate);
    const startIso = normalizeIsoDateOnly(
      targetProc?.startDate ||
        targetInmate.admission.sentenceCountStartDate ||
        targetInmate.admission.admissionDate
    );
    const diasDetracao = Math.max(
      0,
      Math.floor(
        Number(transitionData.diasDetracao ?? targetProc?.diasDetracao ?? targetInmate.legal.diasDetracao ?? 0)
      )
    );
    const diasFuga = Math.max(
      0,
      Math.floor(Number(targetProc?.diasFuga ?? targetInmate.legal.diasFuga ?? 0))
    );
    const diasPerdao = Math.max(
      0,
      Math.floor(
        Number(transitionData.diasPerdao ?? targetProc?.diasPerdao ?? targetInmate.legal.diasPerdao ?? 0)
      )
    );
    const crimeInadmissivelLc = Boolean(
      transitionData.crimeInadmissivelLc ?? targetProc?.crimeInadmissivelLc ?? targetInmate.legal.crimeInadmissivelLc
    );
    const crimeGraveTwoThirds = Boolean(
      transitionData.crimeGraveTwoThirds ?? targetProc?.crimeGraveTwoThirds ?? targetInmate.legal.crimeGraveTwoThirds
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
      crimeGraveTwoThirds
    });

    const computedEnd = transitionData.endOfSentenceDate?.trim() || liq.dataTermoPena;
    const computedParole =
      transitionData.eligibleParoleDate?.trim() || liq.dataLc || '';

    const effectiveCourt = transitionData.courtName?.trim() || targetInmate.admission.courtName;
    const previousStatus: 'PREVENTIVO' | 'RECORRENTE' =
      statusToCheck === 'RECORRENTE' ? 'RECORRENTE' : 'PREVENTIVO';

    const procId = targetProc?.processId || `proc-${Date.now()}`;
    const updatedProc: JudicialProcess = {
      ...(targetProc || {}),
      processId: procId,
      inmateId: targetInmate.inmateId,
      provinceId: targetInmate.provinceId,
      establishmentId: targetInmate.establishmentId,
      processNumber: targetProc?.processNumber || targetInmate.admission.processNumber,
      courtName: effectiveCourt,
      judgeName: transitionData.judgeName?.trim() || targetProc?.judgeName || 'Magistrado Judicial',
      crimeCategory: targetProc?.crimeCategory || targetInmate.legal.crimeCategory,
      penalCodeArticle: targetProc?.penalCodeArticle || targetInmate.legal.penalCodeArticle,
      legalStatus: 'CONDENADO',
      processPhaseStatus: 'CONDENADO_ATIVO',
      ...(crimeInadmissivelLc ? { crimeInadmissivelLc: true } : {}),
      ...(crimeGraveTwoThirds ? { crimeGraveTwoThirds: true } : {}),
      regime: transitionData.regime === 'SEMI_ABERTO' ? 'SEMI_ABERTO' : 'FECHADO',
      sentenceAcordaoNumber: transitionData.sentenceAcordaoNumber.trim(),
      sentenceDate: transitionData.sentenceDate?.trim() || transitIso,
      transitDate: transitIso,
      totalSentenceYears: years,
      totalSentenceMonths: totalMonths,
      ...(extraDays > 0 ? { totalSentenceDays: extraDays } : {}),
      ...(diasDetracao > 0 ? { diasDetracao } : {}),
      ...(diasFuga > 0 ? { diasFuga } : {}),
      ...(diasPerdao > 0 ? { diasPerdao } : {}),
      startDate: startIso,
      ...(liq.dataLicenca14 ? { quarterSentenceDate: liq.dataLicenca14 } : {}),
      endOfSentenceDate: computedEnd,
      eligibleParoleDate: computedParole,
      ...(liq.twoThirdsDate ? { twoThirdsDate: liq.twoThirdsDate } : {}),
      isActive: true,
      updatedAt: nowIso,
      updatedBy: user.profile.fullName
    };

    const nextProcs = targetProc
      ? existingProcs.map((p) => (p.processId === procId ? updatedProc : p))
      : [...existingProcs, updatedProc];
    this.judicialProcessesByInmate[targetInmate.inmateId] = nextProcs;

    const synced = syncOfflineInmateWithPenalDeadlines(targetInmate, nextProcs);
    synced.documents = [
      {
        documentId: `doc-sent-${Date.now()}`,
        title: `Mandado / Sentença: ${transitionData.sentenceAcordaoNumber.trim()}`,
        type: 'CERTIDAO_SENTENCA',
        uploadDate: transitIso,
        fileSize: 'Digital (PNAP)'
      },
      ...(targetInmate.documents || [])
    ];
    synced.version = (targetInmate.version || 1) + 1;
    synced.updatedAt = nowIso;
    synced.updatedBy = user.profile.fullName;
    this.inmates[targetIdx] = synced;
    this.syncMockDbInmateMirror(synced);
    this.syncEligibleLcOpinionOffline(user, synced, nextProcs);

    const newTransition: LegalTransitionRecord = {
      transitionId: `trans-${Date.now()}`,
      inmateId: synced.inmateId,
      processId: procId,
      inmateName: synced.profile.fullName,
      matricula: synced.profile.matricula,
      provinceId: synced.provinceId,
      establishmentId: synced.establishmentId,
      previousStatus,
      newStatus: 'CONDENADO',
      courtName: effectiveCourt,
      sentenceAcordaoNumber: transitionData.sentenceAcordaoNumber.trim(),
      sentenceDate: transitionData.sentenceDate?.trim() || transitIso,
      transitDate: transitIso,
      totalSentenceYears: years,
      totalSentenceMonths: extraMonths,
      regime: transitionData.regime,
      judgeName: transitionData.judgeName?.trim() || 'Magistrado Judicial',
      effectiveDate: nowIso.split('T')[0],
      registeredBy: user.profile.fullName,
      notes: transitionData.notes?.trim() || undefined
    };

    this.legalTransitions.unshift(newTransition);

    const provStats = this.provinceStats[synced.provinceId];
    if (provStats && targetInmate.legal.legalStatus !== 'CONDENADO') {
      if (provStats.preventiveCount > 0) provStats.preventiveCount -= 1;
      provStats.convictedCount += 1;
    }

    this.auditLogs.unshift({
      eventId: `evt-trans-${Date.now()}`,
      timestamp: nowIso,
      userId: user.uid,
      userName: user.profile.fullName,
      userRole: user.assignments.role,
      userScopeProvince:
        user.assignments.role === 'CENTRAL_ADMIN' ? 'CENTRAL_GLOBAL' : user.assignments.assignedProvinceId,
      action: 'INMATE_LEGAL_TRANSITION',
      targetResource: `pnap/provinces/${synced.provinceId}/inmates/${synced.inmateId}`,
      details: `Ficha Única Atualizada [${previousStatus} ➔ CONDENADO]: ${synced.profile.fullName} (${synced.profile.matricula}) · Pena: ${years}a ${extraMonths}m · Doc: ${newTransition.sentenceAcordaoNumber} · Término: ${computedEnd}.`,
      ipAddress: '10.0.0.1 (Terminal PNAP)',
      jurisdictionStatus: 'AUTHORIZED'
    });

    this.notify();
    return {
      success: true,
      message: `Ficha Única atualizada: ${synced.profile.fullName} convertido para CONDENADO (${years}a ${extraMonths}m).`,
      record: newTransition,
      inmate: synced
    };
  }

  // --- 5. TRANSFERÊNCIA FÍSICA (LUANDA → HUAMBO / ENTRE ESTABELECIMENTOS) ---
  registerPhysicalTransfer(
    user: PnapUser,
    transferData: Omit<TransferRecord, 'transferId' | 'requestDate' | 'status'>
  ): { success: boolean; message: string; record?: TransferRecord } {
    const isCentral = user.assignments.role === 'CENTRAL_ADMIN';
    const isOrigin = user.assignments.assignedProvinceId === transferData.originProvinceId;

    if (!isCentral && !isOrigin) {
      return {
        success: false,
        message: 'Acesso Negado: Apenas o comando da província de origem ou o Administrador Central podem emitir Guias de Transferência.'
      };
    }

    const newTransfer: TransferRecord = {
      ...transferData,
      transferId: `trf-${Date.now()}`,
      requestDate: new Date().toISOString().split('T')[0],
      status: isCentral ? 'AUTORIZADO_CENTRAL' : 'PENDENTE'
    };

    this.physicalTransfers.unshift(newTransfer);

    // Auditoria
    this.auditLogs.unshift({
      eventId: `evt-trf-${Date.now()}`,
      timestamp: new Date().toISOString(),
      userId: user.uid,
      userName: user.profile.fullName,
      userRole: user.assignments.role,
      userScopeProvince: user.assignments.assignedProvinceId,
      action: 'INMATE_PHYSICAL_TRANSFER_REQUEST',
      targetResource: `pnap/transfers/${newTransfer.transferId}`,
      details: `Guia de Transferência Física: ${newTransfer.inmateName} de ${newTransfer.originProvinceId.toUpperCase()} para ${newTransfer.destinationProvinceId.toUpperCase()}. Escolta: ${newTransfer.securityEscort}.`,
      ipAddress: '10.0.0.1 (Terminal PNAP)',
      jurisdictionStatus: 'AUTHORIZED'
    });

    this.notify();
    return {
      success: true,
      message: isCentral 
        ? `Guia de Transferência Autorizada pelo Director Geral: ${newTransfer.inmateName} pronto para escolta para ${newTransfer.destinationProvinceId.toUpperCase()}.`
        : `Solicitação de Guia de Transferência enviada para autorização central da Direcção Geral.`,
      record: newTransfer
    };
  }

  // --- 6. REGISTO DE SAÍDA, PASSE EXTRAPENAL, EVASÃO & ÓBITO TERMINAL (NEP) ---
  registerInmateExit(
    user: PnapUser,
    exitData: {
      inmateId: string;
      modality: ExitModality;
      documentNumber: string;
      authorityOrDetail: string;
      exitDate: string;
      destinationProvinceId?: ProvinceId;
      destinationEstablishmentId?: string;
      destinationAddress?: string;
      returnDueAt?: string;
      keepProcessActiveOnProvisional?: boolean;
      transferModality?: TransferModality;
      notes?: string;
      approvedByDirector?: boolean | string;
      extinguishProcessId?: string;
      chainNextProcess?: boolean;
      instructOnly?: boolean;
      workflowMode?: 'NEP_SPLIT' | 'DIRECT';
      exitChecklist?: ExitChecklistData;
      escapeData?: Partial<EscapeIncidentData>;
      deathData?: Partial<DeathRecordData>;
      licenseData?: ExitLicenseRequestData;
    }
  ): { success: boolean; message: string; record?: ReleaseRecord; pendingApproval?: boolean; inmate?: Inmate } {
    const validModalities: ExitModality[] = [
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
    ];

    if (!exitData.inmateId || !validModalities.includes(exitData.modality)) {
      return { success: false, message: 'Selecione o recluso e a modalidade de saída válida.' };
    }

    if (!exitData.documentNumber.trim() || !exitData.authorityOrDetail.trim() || !exitData.exitDate.trim()) {
      return { success: false, message: 'Preencha o documento legal, autoridade/detalhe e data da saída.' };
    }

    if (exitData.modality === 'PASSE_EXTRAPENAL' && !exitData.returnDueAt?.trim()) {
      return { success: false, message: 'Indique a data limite de regresso da licença de saída.' };
    }

    if (
      exitData.modality === 'TRANSFERENCIA' &&
      (!exitData.destinationProvinceId || !exitData.destinationEstablishmentId?.trim())
    ) {
      return { success: false, message: 'Indique a província e o estabelecimento de destino da transferência.' };
    }

    const inmate = this.inmates.find((inm) => inm.inmateId === exitData.inmateId);
    if (!inmate) {
      return { success: false, message: 'Recluso não localizado na base operacional.' };
    }

    const isJudicialRelease = DEFINITIVE_SOLTURA_MODALITIES.includes(exitData.modality);
    const permCheck =
      exitData.modality === 'EVASAO'
        ? canRegisterEscapeAndAlert(user, inmate.provinceId, inmate.establishmentId)
        : exitData.modality === 'PASSE_EXTRAPENAL'
        ? canRequestExitLicense(user, inmate.provinceId, inmate.establishmentId)
        : exitData.modality === 'OBITO' && exitData.workflowMode === 'NEP_SPLIT'
        ? user.assignments.role === 'HEALTH_SPECIALIST'
          ? canAttestDeathMedical(user, inmate.provinceId, inmate.establishmentId)
          : canFinalizeDeathCommunications(user, inmate.provinceId, inmate.establishmentId)
        : isJudicialRelease
        ? canInstructLegalRelease(user, inmate.provinceId, inmate.establishmentId)
        : {
            allowed: this.canOperateProvince(user, inmate.provinceId),
            reason: `Sem competência territorial para registar saída na província de ${inmate.provinceId.toUpperCase()}.`
          };

    if (!permCheck.allowed) {
      this.auditLogs.unshift({
        eventId: `evt-exit-blk-${Date.now()}`,
        timestamp: new Date().toISOString(),
        userId: user.uid,
        userName: user.profile.fullName,
        userRole: user.assignments.role,
        userScopeProvince: user.assignments.assignedProvinceId,
        action: 'BLOCKED_INMATE_EXIT_ATTEMPT',
        targetResource: `pnap/provinces/${inmate.provinceId}/establishments/${inmate.establishmentId}/inmates/${inmate.inmateId}`,
        details: `Tentativa bloqueada de registo de saída (${exitData.modality}) para ${inmate.profile.fullName}: ${permCheck.reason}`,
        ipAddress: '10.0.0.1 (Terminal PNAP)',
        jurisdictionStatus: 'BLOCKED_ATTEMPT'
      });
      this.notify();
      return {
        success: false,
        message: `Acesso Negado: ${permCheck.reason}`
      };
    }

    const currentCustody = this.resolveCustody(inmate);
    if (currentCustody === 'FALECIDO' || inmate.isTerminalClosure) {
      return {
        success: false,
        message: `FUR ${inmate.profile.matricula} já possui encerramento terminal por ÓBITO.`
      };
    }

    const exitFurEvent: FurEvent =
      exitData.modality === 'OBITO'
        ? 'REGISTAR_OBITO'
        : exitData.modality === 'EVASAO'
        ? currentCustody === 'EM_PASSE_EXTRAPENAL' || currentCustody === 'NAO_RETORNADO_PASSE'
          ? 'CONVERTER_EVASAO'
          : currentCustody === 'EM_DILIGENCIA_EXTERNA' ||
            currentCustody === 'HOSPITALIZADO_EXTERNO' ||
            currentCustody === 'EM_ATIVIDADE_PRODUTIVA_EXTERNA' ||
            currentCustody === 'EM_TRANSITO_TRANSFERENCIA'
          ? 'EVADIR_PERCURSO'
          : 'REGISTAR_EVASAO'
        : exitData.modality === 'TRANSFERENCIA'
        ? 'SAIR_TRANSFERENCIA'
        : exitData.modality === 'PASSE_EXTRAPENAL'
        ? 'SAIR_LICENCA'
        : 'EXECUTAR_SOLTURA';

    const exitTransition = evaluateFurTransition(currentCustody, exitFurEvent);
    if (!exitTransition.allowed) {
      return {
        success: false,
        message: exitTransition.reason || `Transição inválida a partir de ${currentCustody}.`
      };
    }

    const nowIso = new Date().toISOString();
    const procs = this.getProcessesForInmateOffline(inmate.inmateId);

    if (isJudicialRelease && (exitData.exitChecklist !== undefined || !exitData.instructOnly)) {
      const chainLock = validateChainReleaseLock(procs, {
        modality: exitData.modality,
        extinguishProcessId: exitData.extinguishProcessId,
        checklist: exitData.exitChecklist,
        warrantNumber: exitData.documentNumber,
        warrantIssuerAuthority: exitData.authorityOrDetail,
        warrantValidUntil: exitData.exitChecklist?.warrantValidUntil,
        warrantTargetProcessId: exitData.exitChecklist?.warrantTargetProcessId,
        warrantTargetInmateId: exitData.exitChecklist?.warrantTargetInmateId,
        warrantRevoked: exitData.exitChecklist?.warrantRevoked,
        warrantStatus: exitData.exitChecklist?.warrantStatus,
        inmateId: inmate.inmateId,
        referenceDateIso: exitData.exitDate
      });
      if (!chainLock.allowedForProcessExtinction) {
        return {
          success: false,
          message: chainLock.blockingReason || 'Mandado de Soltura inválido ou incompatível com processo alvo.'
        };
      }
      if (
        chainLock.resultingMode === 'MANTIDO_OUTRO_PROCESSO' &&
        !exitData.chainNextProcess &&
        !(exitData.modality === 'LIBERDADE_PROVISORIA' && exitData.keepProcessActiveOnProvisional)
      ) {
        return {
          success: false,
          message:
            chainLock.blockingReason ||
            'Trava Cadeia-a-Cadeia: existe outro processo ativo nesta FUR.'
        };
      }
    }

    if (exitData.modality === 'LIBERDADE_CONDICIONAL') {
      const lcCheck = validateConditionalParoleEligibilityForExit(
        inmate,
        procs,
        exitData.exitDate,
        exitData.extinguishProcessId
      );
      if (!lcCheck.valid) {
        return {
          success: false,
          message: lcCheck.reason || 'Requisitos da Liberdade Condicional ainda não atingidos.'
        };
      }
    }

    const isDirectorOrCommand = ['CENTRAL_ADMIN', 'PROVINCIAL_COMMAND', 'ESTABLISHMENT_DIRECTOR'].includes(
      user.assignments.role
    );

    let licenseValidation: ReturnType<typeof validateExitLicenseRequest> | null = null;
    if (exitData.modality === 'PASSE_EXTRAPENAL') {
      if (inmate.pendingExitLicense) {
        return {
          success: false,
          message: `Já existe um pedido de licença pendente de despacho do Diretor (${inmate.pendingExitLicense.guideNumber || inmate.pendingExitLicense.documentNumber}).`
        };
      }
      if (!exitData.licenseData) {
        return {
          success: false,
          message: 'Dados regulamentares da Licença de Saída (Lei n.º 8/08, Art. 72.º–76.º) são obrigatórios.'
        };
      }
      const estProfile =
        (this.establishments[inmate.provinceId] || []).find(
          (e) => e.establishmentId === inmate.establishmentId
        ) || null;
      licenseValidation = validateExitLicenseRequest(inmate, estProfile, procs, exitData.licenseData);
      if (!licenseValidation.valid) {
        return {
          success: false,
          message: licenseValidation.errors.join(' ')
        };
      }

      if (licenseValidation.requiresDirectorApproval && !isDirectorOrCommand) {
        const guideNumber = generateExitLicenseGuideNumber(inmate.provinceId);
        const destSummary = `${exitData.licenseData.destStreet}, ${exitData.licenseData.destNeighborhood}, ${exitData.licenseData.destMunicipality} (${exitData.licenseData.destProvinceId.toUpperCase()}) · Tel: ${exitData.licenseData.destPhone}`;
        const pendingPass: ExtrapenalPassInfo = {
          passId: `pass-${Date.now()}`,
          guideNumber,
          licenseType: exitData.licenseData.licenseType,
          workflowStatus: 'AGUARDA_DESPACHO_DIRETOR',
          documentNumber: exitData.documentNumber.trim() || guideNumber,
          authorizedBy: 'Aguarda Despacho do Diretor do EP',
          issuedAt: exitData.licenseData.exitDateTime,
          returnDueAt: exitData.licenseData.returnDueAt,
          destinationAddress: destSummary,
          reason: exitData.licenseData.detailedReason.trim(),
          originProvinceId: inmate.provinceId,
          originEstablishmentId: inmate.establishmentId,
          reservedCellId: inmate.cellId,
          status: 'ATIVO',
          licenseData: {
            ...exitData.licenseData,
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
          requestedByUid: user.uid,
          requestedByName: user.profile.fullName,
          requestedAt: nowIso
        };
        inmate.pendingExitLicense = pendingPass;
        inmate.version = (inmate.version || 1) + 1;
        inmate.updatedAt = nowIso;
        inmate.updatedBy = user.profile.fullName;
        this.auditLogs.unshift({
          eventId: `evt-lic-req-${Date.now()}`,
          timestamp: nowIso,
          userId: user.uid,
          userName: user.profile.fullName,
          userRole: user.assignments.role,
          userScopeProvince: inmate.provinceId,
          action: 'EXIT_LICENSE_REQUESTED',
          targetResource: `pnap/provinces/${inmate.provinceId}/establishments/${inmate.establishmentId}/inmates/${inmate.inmateId}`,
          details: `Pedido de Licença [${exitData.licenseData.licenseType}] instruído para ${inmate.profile.fullName} (${guideNumber}) · Aguarda despacho do Diretor do EP.`,
          ipAddress: '10.0.0.1 (Terminal PNAP)',
          jurisdictionStatus: 'AUTHORIZED'
        });
        this.notify();
        return {
          success: true,
          message: `Pedido de Licença instruído (${guideNumber}). Aguarda despacho do Diretor do EP.`,
          pendingApproval: true,
          inmate
        };
      }
    }

    // Soltura em 2 Etapas (Controlo Penal instrui -> Diretor assina Guia de Soltura)
    if (isJudicialRelease && exitData.instructOnly) {
      const { targetProcess, remainingActive } = detectOtherActiveProcesses(
        procs,
        exitData.extinguishProcessId
      );
      const instructedRecord: ReleaseRecord = {
        releaseId: `rel-${Date.now()}`,
        inmateId: inmate.inmateId,
        fullName: inmate.profile.fullName,
        matricula: inmate.profile.matricula,
        provinceId: inmate.provinceId,
        establishmentId: inmate.establishmentId,
        alvaraNumber: exitData.documentNumber.trim(),
        judgeName: exitData.authorityOrDetail.trim(),
        releaseDate: exitData.exitDate.trim(),
        reason: exitData.modality,
        resultingStatus: 'PENDENTE_ASSINATURA',
        workflowStage: 'SOLTURA_INSTRUIDA_AGUARDA_ASSINATURA',
        ...(targetProcess
          ? {
              extinguishProcessId: targetProcess.processId,
              extinguishedProcessNumber: targetProcess.processNumber
            }
          : {}),
        ...(remainingActive.length > 0 ? { nextActiveProcessNumber: remainingActive[0].processNumber } : {}),
        ...(exitData.notes?.trim() ? { notes: exitData.notes.trim() } : {}),
        ...(exitData.exitChecklist ? { exitChecklist: exitData.exitChecklist } : {}),
        registeredBy: user.profile.fullName,
        registeredAt: nowIso,
        instructedByUid: user.uid,
        instructedByName: user.profile.fullName,
        instructedAt: nowIso,
        stageHistory: [
          {
            stage: 'SOLTURA_INSTRUIDA_AGUARDA_ASSINATURA',
            timestamp: nowIso,
            actorUid: user.uid,
            actorName: user.profile.fullName,
            actorRole: user.assignments.role,
            detail: `Instrução preparada (${exitData.modality}) · Doc ${exitData.documentNumber.trim()}${
              remainingActive.length > 0
                ? ` · Cadeia a Cadeia: outro processo ativo (${remainingActive[0].processNumber})`
                : ''
            }`
          }
        ]
      };
      this.releases.unshift(instructedRecord);
      this.auditLogs.unshift({
        eventId: `evt-rel-inst-${Date.now()}`,
        timestamp: nowIso,
        userId: user.uid,
        userName: user.profile.fullName,
        userRole: user.assignments.role,
        userScopeProvince:
          user.assignments.role === 'CENTRAL_ADMIN' ? 'CENTRAL_GLOBAL' : user.assignments.assignedProvinceId,
        action: 'INMATE_RELEASE_INSTRUCTED',
        targetResource: `pnap/releases/${instructedRecord.releaseId}`,
        details: `Soltura instruída [${exitData.modality}] para ${inmate.profile.fullName} (aguarda validação/assinatura do Diretor).`,
        ipAddress: '10.0.0.1 (Terminal PNAP)',
        jurisdictionStatus: 'AUTHORIZED'
      });
      this.notify();
      return {
        success: true,
        message: `Soltura instruída (${exitData.modality}) para ${inmate.profile.fullName}. Aguarda assinatura do Diretor.`,
        record: instructedRecord
      };
    }

    // Óbito NEP em 2 etapas (Saúde atesta ou Controlo Penal abre pendente de Saúde)
    if (exitData.modality === 'OBITO' && exitData.workflowMode === 'NEP_SPLIT') {
      const isHealth = user.assignments.role === 'HEALTH_SPECIALIST';
      const apparentCause: DeathApparentCause = exitData.deathData?.apparentCause || 'MORTE_NATURAL';
      const deathLocationType =
        exitData.deathData?.deathLocationType || 'ESTABELECIMENTO_PRISIONAL';
      const autopsyMandatoryRequired = isAutopsyMandatoryForDeath({
        apparentCause,
        deathLocationType,
        prolongedHospitalNaturalDeathConfirmed:
          exitData.deathData?.prolongedHospitalNaturalDeathConfirmed
      });
      if (isHealth && autopsyMandatoryRequired && !exitData.deathData?.autopsyDispatchedRef?.trim()) {
        return {
          success: false,
          message:
            'Autópsia médico-legal obrigatória para esta causa/local de óbito: informe a guia de envio para medicina legal.'
        };
      }
      const stage: ReleaseWorkflowStage = isHealth
        ? 'OBITO_ATESTADO_AGUARDA_OFICIOS'
        : 'OBITO_ATESTADO_SAUDE_PENDENTE';

      const splitDeathRecord: ReleaseRecord = {
        releaseId: `rel-${Date.now()}`,
        inmateId: inmate.inmateId,
        fullName: inmate.profile.fullName,
        matricula: inmate.profile.matricula,
        provinceId: inmate.provinceId,
        establishmentId: inmate.establishmentId,
        alvaraNumber: exitData.documentNumber.trim(),
        judgeName: exitData.authorityOrDetail.trim(),
        releaseDate: exitData.exitDate.trim(),
        reason: 'OBITO',
        resultingStatus: 'PENDENTE_ASSINATURA',
        workflowStage: stage,
        ...(exitData.notes?.trim() ? { notes: exitData.notes.trim() } : {}),
        registeredBy: user.profile.fullName,
        registeredAt: nowIso,
        deathData: {
          apparentCause,
          deathDateTime: exitData.deathData?.deathDateTime || `${exitData.exitDate.trim()}T12:00`,
          deathLocationType,
          deathLocationDetail:
            exitData.deathData?.deathLocationDetail?.trim() || inmate.establishmentId,
          autopsyMandatoryRequired,
          ...(isHealth
            ? {
                attestingDoctorName:
                  exitData.deathData?.attestingDoctorName?.trim() || user.profile.fullName,
                attestingDoctorOrderNumber:
                  exitData.deathData?.attestingDoctorOrderNumber?.trim() || 'OM-AO',
                healthUnitName: exitData.deathData?.healthUnitName?.trim() || 'Posto Médico do EP',
                deathCertificateNumber:
                  exitData.deathData?.deathCertificateNumber?.trim() || exitData.documentNumber.trim(),
                deathCertificateAttached: true,
                prolongedHospitalNaturalDeathConfirmed: Boolean(
                  exitData.deathData?.prolongedHospitalNaturalDeathConfirmed
                ),
                ...(exitData.deathData?.autopsyDispatchedRef?.trim()
                  ? { autopsyDispatchedRef: exitData.deathData.autopsyDispatchedRef.trim() }
                  : {}),
                medicalAttestedAt: nowIso,
                medicalAttestedByUid: user.uid,
                medicalAttestedByName: user.profile.fullName
              }
            : {})
        },
        stageHistory: [
          {
            stage,
            timestamp: nowIso,
            actorUid: user.uid,
            actorName: user.profile.fullName,
            actorRole: user.assignments.role,
            detail: isHealth
              ? `Óbito atestado por Saúde (${exitData.documentNumber.trim()})`
              : 'Registo aberto · Aguarda atestado médico por Saúde/Médico'
          }
        ]
      };
      this.releases.unshift(splitDeathRecord);
      this.auditLogs.unshift({
        eventId: `evt-obito-${Date.now()}`,
        timestamp: nowIso,
        userId: user.uid,
        userName: user.profile.fullName,
        userRole: user.assignments.role,
        userScopeProvince:
          user.assignments.role === 'CENTRAL_ADMIN' ? 'CENTRAL_GLOBAL' : user.assignments.assignedProvinceId,
        action: isHealth ? 'DEATH_MEDICALLY_ATTESTED' : 'DEATH_RECORD_INITIATED',
        targetResource: `pnap/releases/${splitDeathRecord.releaseId}`,
        details: `${stage}: ${inmate.profile.fullName} (${inmate.profile.matricula}).`,
        ipAddress: '10.0.0.1 (Terminal PNAP)',
        jurisdictionStatus: 'AUTHORIZED'
      });
      this.notify();
      return {
        success: true,
        message: isHealth
          ? `Atestado médico de óbito registado para ${inmate.profile.fullName}. Aguarda ofícios finais do Controlo Penal.`
          : `Registo de óbito aberto para ${inmate.profile.fullName}. Aguarda atestado clínico do Posto Médico.`,
        record: splitDeathRecord
      };
    }

    // Atualizar processos & verificar Trava 1 ("Cadeia a Cadeia")
    let procsAfter = procs;
    let chainedRemainingCount = 0;
    let extinguishedProcessNumber: string | undefined;
    let nextActiveProcessNumber: string | undefined;

    if (isJudicialRelease) {
      const isProvisionalKeepActive =
        exitData.modality === 'LIBERDADE_PROVISORIA' &&
        exitData.keepProcessActiveOnProvisional === true;
      const isConditionalParole = exitData.modality === 'LIBERDADE_CONDICIONAL';
      const { targetProcess } = detectOtherActiveProcesses(procs, exitData.extinguishProcessId);

      if (targetProcess) {
        extinguishedProcessNumber = targetProcess.processNumber;
        procsAfter = procs.map((p) => {
          if (p.processId !== targetProcess.processId) return p;
          if (isProvisionalKeepActive) {
            return {
              ...p,
              isActive: true,
              extintionReason: `LIBERDADE_PROVISORIA_EM_CURSO (${exitData.documentNumber.trim()})`,
              updatedAt: nowIso,
              updatedBy: user.profile.fullName
            };
          }
          if (isConditionalParole) {
            return {
              ...p,
              isActive: false,
              suspendedForParole: true,
              paroleAlvaraNumber: exitData.documentNumber.trim(),
              paroleDate: exitData.exitDate.trim(),
              extintionReason: `LIBERDADE_CONDICIONAL (${exitData.documentNumber.trim()})`,
              updatedAt: nowIso,
              updatedBy: user.profile.fullName
            };
          }
          return {
            ...p,
            legalStatus: 'EXTINTO' as const,
            isActive: false,
            extintionReason: `${exitData.modality} (${exitData.documentNumber.trim()})`,
            extintionDate: exitData.exitDate.trim(),
            updatedAt: nowIso,
            updatedBy: user.profile.fullName
          };
        });
      }

      if (!isProvisionalKeepActive) {
        const remainingActive = procsAfter.filter(
          (p) => p.isActive && p.legalStatus !== 'EXTINTO' && hasValidDetentionTitle(p).valid
        );
        if (remainingActive.length > 0 && !exitData.chainNextProcess) {
          return {
            success: false,
            message: `Soltura bloqueada: recluso possui ${remainingActive.length} processo(s) ativo(s) (${remainingActive
              .map((p) => p.processNumber)
              .join(', ')}). Active "Cadeia a Cadeia" para manter à ordem do processo seguinte.`
          };
        }
        chainedRemainingCount = remainingActive.length;
        if (remainingActive.length > 0) {
          nextActiveProcessNumber = remainingActive[0].processNumber;
        }
      }
      this.judicialProcessesByInmate[inmate.inmateId] = procsAfter;
    } else if (exitData.modality === 'OBITO') {
      procsAfter = procs.map((p) =>
        p.isActive
          ? {
              ...p,
              legalStatus: 'EXTINTO' as const,
              isActive: false,
              extintionReason: `OBITO (${exitData.documentNumber.trim()})`,
              extintionDate: exitData.exitDate.trim(),
              updatedAt: nowIso,
              updatedBy: user.profile.fullName
            }
          : p
      );
      this.judicialProcessesByInmate[inmate.inmateId] = procsAfter;
    } else if (exitData.modality === 'EVASAO') {
      const pauseDate = exitData.exitDate.trim() || nowIso.split('T')[0];
      procsAfter = procs.map((p) =>
        p.isActive && p.legalStatus !== 'EXTINTO' && p.processPhaseStatus !== 'ABSORVIDO_CUMULO'
          ? {
              ...p,
              processPhaseStatus: 'SUSPENSO_EVASAO' as const,
              escapePausedAt: pauseDate,
              updatedAt: nowIso,
              updatedBy: user.profile.fullName
            }
          : p
      );
      this.judicialProcessesByInmate[inmate.inmateId] = procsAfter;
    }

    const isChainedStay = isJudicialRelease && chainedRemainingCount > 0;
    const shouldReleasePhysicalCell =
      !isChainedStay &&
      exitData.modality !== 'PASSE_EXTRAPENAL' &&
      PHYSICAL_CELL_HOLDING_STATES.includes(currentCustody);
    const shouldDecrementRosterAndStats =
      !isChainedStay &&
      exitData.modality !== 'PASSE_EXTRAPENAL' &&
      exitData.modality !== 'TRANSFERENCIA' &&
      ROSTER_EFFECTIVE_CUSTODY_STATES.includes(currentCustody);

    const resultingCustody: CustodyState =
      exitData.modality === 'OBITO'
        ? 'FALECIDO'
        : exitData.modality === 'EVASAO'
        ? 'EVADIDO'
        : exitData.modality === 'TRANSFERENCIA'
        ? 'EM_TRANSITO_TRANSFERENCIA'
        : exitData.modality === 'PASSE_EXTRAPENAL'
        ? 'EM_PASSE_EXTRAPENAL'
        : isChainedStay
        ? currentCustody
        : 'LIBERTADO';

    const resultingLegacy: Inmate['currentStatus'] =
      resultingCustody === 'FALECIDO'
        ? 'FALECIDO'
        : resultingCustody === 'EVADIDO'
        ? 'EVADIDO'
        : resultingCustody === 'EM_TRANSITO_TRANSFERENCIA'
        ? 'TRANSFERIDO'
        : resultingCustody === 'EM_PASSE_EXTRAPENAL' || isChainedStay
        ? 'ATIVO'
        : 'LIBERTADO';

    const legalConsolidation =
      isJudicialRelease || exitData.modality === 'OBITO'
        ? consolidateOfflineProcesses(procsAfter, inmate.legal.legalStatus)
        : {
            consolidatedLegalStatus: inmate.consolidatedLegalStatus || inmate.legal.legalStatus,
            activeProcessesCount: procsAfter.filter((p) => p.isActive && p.legalStatus !== 'EXTINTO').length
          };

    const cycles = this.ensureCycles(inmate);
    inmate.admissionCycles =
      exitData.modality === 'PASSE_EXTRAPENAL'
        ? cycles.map((c) =>
            c.status === 'ATIVO' ? { ...c, status: 'SUSPENSO_PASSE' as const } : c
          )
        : isChainedStay
        ? cycles.map((c) =>
            c.status === 'ATIVO'
              ? {
                  ...c,
                  notes: [
                    c.notes,
                    `Cadeia a Cadeia: extinto ${extinguishedProcessNumber || 'processo'}, mantido à ordem de ${nextActiveProcessNumber}`
                  ]
                    .filter(Boolean)
                    .join(' · ')
                }
              : c
          )
        : cycles.map((c) =>
            c.status === 'ATIVO' || c.status === 'SUSPENSO_PASSE' || c.status === 'INTERROMPIDO_EVASAO'
              ? {
                  ...c,
                  status:
                    exitData.modality === 'EVASAO'
                      ? ('INTERROMPIDO_EVASAO' as const)
                      : ('ENCERRADO' as const),
                  exitDate: exitData.exitDate.trim(),
                  exitReason:
                    exitData.modality === 'TRANSFERENCIA'
                      ? ('TRANSFERENCIA_DESPACHO' as const)
                      : exitData.modality,
                  exitDocumentNumber: exitData.documentNumber.trim()
                }
              : c
          );

    const generatedGuideNumber =
      exitData.modality === 'PASSE_EXTRAPENAL'
        ? generateExitLicenseGuideNumber(inmate.provinceId)
        : undefined;
    const licenseDestSummary =
      exitData.modality === 'PASSE_EXTRAPENAL' && exitData.licenseData
        ? `${exitData.licenseData.destStreet}, ${exitData.licenseData.destNeighborhood}, ${exitData.licenseData.destMunicipality} (${exitData.licenseData.destProvinceId.toUpperCase()}) · Tel: ${exitData.licenseData.destPhone}`
        : exitData.destinationAddress?.trim();

    if (exitData.modality === 'PASSE_EXTRAPENAL' && exitData.licenseData && licenseValidation) {
      const passId = `pass-${Date.now()}`;
      inmate.activePass = {
        passId,
        guideNumber: generatedGuideNumber,
        licenseType: exitData.licenseData.licenseType,
        workflowStatus: 'ATIVA',
        documentNumber: exitData.documentNumber.trim() || generatedGuideNumber!,
        authorizedBy: exitData.authorityOrDetail.trim(),
        issuedAt: exitData.licenseData.exitDateTime || exitData.exitDate.trim(),
        returnDueAt: exitData.licenseData.returnDueAt || exitData.returnDueAt!.trim(),
        ...(licenseDestSummary ? { destinationAddress: licenseDestSummary } : {}),
        reason: exitData.licenseData.detailedReason.trim() || exitData.notes?.trim(),
        originProvinceId: inmate.provinceId,
        originEstablishmentId: inmate.establishmentId,
        reservedCellId: inmate.cellId,
        status: 'ATIVO',
        licenseData: {
          ...exitData.licenseData,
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
        requestedByUid: user.uid,
        requestedByName: user.profile.fullName,
        requestedAt: nowIso,
        ...(isDirectorOrCommand
          ? {
              directorApprovedAt: nowIso,
              directorApprovedBy: user.profile.fullName
            }
          : {})
      };
      inmate.exitLicenseHistory = [
        {
          passId,
          guideNumber: generatedGuideNumber || exitData.documentNumber.trim(),
          licenseType: exitData.licenseData.licenseType,
          year: licenseValidation.eligibility.currentYear,
          exitDateTime: inmate.activePass.issuedAt,
          returnDueAt: inmate.activePass.returnDueAt,
          durationHours: licenseValidation.computedHours,
          durationDays: licenseValidation.computedDays,
          status: 'ATIVA',
          authorizedBy: inmate.activePass.authorizedBy,
          destinationSummary: licenseDestSummary || '',
          hostFamilyName: exitData.licenseData.hostFamilyName
        },
        ...(inmate.exitLicenseHistory || [])
      ];
    }

    if (exitData.modality === 'OBITO') {
      inmate.isTerminalClosure = true;
      inmate.deceasedConfirmedAt = exitData.exitDate.trim();
      inmate.deceasedCertificateNumber = exitData.documentNumber.trim();
      if (inmate.activePass) {
        inmate.activePass = { ...inmate.activePass, closedAt: nowIso };
      }
      delete inmate.pendingTransferId;
      this.physicalTransfers = this.physicalTransfers.map((trf) =>
        trf.inmateId === inmate.inmateId && isTransferOpenStatus(trf.status)
          ? {
              ...trf,
              status: 'REJEITADO' as const,
              stage: 'REJECTED' as const,
              rejectedAt: nowIso,
              rejectedBy: user.profile.fullName,
              rejectionReason: `Encerramento automático por óbito atestado (${exitData.documentNumber.trim()}).`
            }
          : trf
      );
    }

    inmate.currentStatus = resultingLegacy;
    inmate.custodyState = resultingCustody;
    inmate.consolidatedLegalStatus = legalConsolidation.consolidatedLegalStatus;
    inmate.activeProcessesCount = legalConsolidation.activeProcessesCount;
    if (!isChainedStay) {
      inmate.lastExitModality = exitData.modality;
      inmate.lastExitDate = exitData.exitDate.trim();
      inmate.lastExitDocumentNumber = exitData.documentNumber.trim();
    }
    inmate.version = (inmate.version || 1) + 1;
    inmate.updatedAt = nowIso;
    inmate.updatedBy = user.profile.fullName;

    this.syncNationalIndexFromInmate(inmate);

    const provinceEstablishments = this.establishments[inmate.provinceId] || [];
    const originUnit = provinceEstablishments.find((e) => e.establishmentId === inmate.establishmentId);

    if (shouldReleasePhysicalCell && originUnit) {
      vacateCellOnlyOffline(originUnit, inmate.inmateId, inmate.cellId);
    }

    if (shouldDecrementRosterAndStats) {
      if (originUnit) {
        originUnit.activeInmatesCount = Math.max(0, originUnit.activeInmatesCount - 1);
      }

      const prevStats = this.getProvinceStats(inmate.provinceId);
      const nextActive = Math.max(0, prevStats.activeInmates - 1);
      const totalCap = prevStats.totalCapacity;
      const isPreventive =
        inmate.legal.legalStatus === 'PREVENTIVO' || inmate.legal.legalStatus === 'RECORRENTE';

      this.provinceStats[inmate.provinceId] = {
        ...prevStats,
        activeInmates: nextActive,
        availableSpots: Math.max(0, totalCap - nextActive),
        occupancyRate: totalCap > 0 ? Math.round((nextActive / totalCap) * 100) : 0,
        preventiveCount: isPreventive
          ? Math.max(0, prevStats.preventiveCount - 1)
          : prevStats.preventiveCount,
        convictedCount: !isPreventive
          ? Math.max(0, prevStats.convictedCount - 1)
          : prevStats.convictedCount,
        maleCount:
          inmate.profile.gender === 'M' ? Math.max(0, prevStats.maleCount - 1) : prevStats.maleCount,
        femaleCount:
          inmate.profile.gender === 'F'
            ? Math.max(0, prevStats.femaleCount - 1)
            : prevStats.femaleCount
      };
    }

    const builtEscapeData: EscapeIncidentData | undefined =
      exitData.modality === 'EVASAO'
        ? {
            escapeMode: exitData.escapeData?.escapeMode || 'INTERIOR_ESTABELECIMENTO',
            occurredAt: exitData.escapeData?.occurredAt || `${exitData.exitDate.trim()}T12:00`,
            exactLocation:
              exitData.escapeData?.exactLocation?.trim() || inmate.establishmentId,
            circumstancesAndMeans:
              exitData.escapeData?.circumstancesAndMeans?.trim() ||
              exitData.notes?.trim() ||
              'Evasão registada no livro de ocorrências.',
            dutyOfficersOrEscort:
              exitData.escapeData?.dutyOfficersOrEscort?.trim() || exitData.authorityOrDetail.trim(),
            licenseToleranceExpiredConfirmed: Boolean(
              exitData.escapeData?.licenseToleranceExpiredConfirmed
            ),
            sentenceCountSuspendedAt: exitData.exitDate.trim() || nowIso.split('T')[0],
            alertsDispatchedTo: [
              'Direção Provincial',
              'Direção-Geral',
              'PGR',
              'Polícia Nacional / SIC'
            ],
            captureWarrantBulletinNumber:
              exitData.escapeData?.captureWarrantBulletinNumber ||
              generateCaptureBulletinNumber(inmate.provinceId),
            internalInquiryNumber:
              exitData.escapeData?.internalInquiryNumber ||
              generateInternalInquiryNumber(inmate.provinceId),
            ...(isDirectorOrCommand
              ? {
                  homologatedByDirectorName: user.profile.fullName,
                  homologatedAt: nowIso,
                  pgrPnNoticeRef:
                    exitData.escapeData?.pgrPnNoticeRef ||
                    generateDeathNoticeNumber('OFC-OB', inmate.provinceId).replace(
                      'OFC-OB',
                      'OFC-EV'
                    )
                }
              : {})
          }
        : undefined;

    const releaseStage: ReleaseWorkflowStage | undefined =
      exitData.modality === 'EVASAO'
        ? isDirectorOrCommand
          ? 'EVASAO_HOMOLOGADA'
          : 'EVASAO_REGISTADA_AGUARDA_HOMOLOGACAO'
        : isChainedStay
        ? 'LIBERTADO_MANTIDO_OUTRO_PROCESSO'
        : isJudicialRelease
        ? 'SOLTURA_HOMOLOGADA_CONCLUIDA'
        : exitData.modality === 'OBITO'
        ? 'OBITO_CONCLUIDO'
        : undefined;

    const releaseGuideNumber =
      isJudicialRelease && !isChainedStay
        ? generateReleaseGuideNumber(inmate.provinceId)
        : undefined;

    const finalChecklist: ExitChecklistData | undefined =
      isJudicialRelease && exitData.exitChecklist
        ? {
            ...exitData.exitChecklist,
            effectiveExitDateTime: exitData.exitChecklist.effectiveExitDateTime || nowIso,
            freedomCertificateNumber:
              exitData.exitChecklist.freedomCertificateNumber ||
              (isChainedStay ? undefined : generateFreedomCertNumber(inmate.provinceId)),
            courtExecutionNoticeNumber:
              exitData.exitChecklist.courtExecutionNoticeNumber ||
              `OFC-EX-${inmate.provinceId.slice(0, 3).toUpperCase()}-${Date.now().toString().slice(-4)}`
          }
        : undefined;

    const releaseResultingStatus: ReleaseRecord['resultingStatus'] =
      exitData.modality === 'PASSE_EXTRAPENAL'
        ? 'EM_PASSE_EXTRAPENAL'
        : exitData.modality === 'TRANSFERENCIA'
        ? 'TRANSFERIDO'
        : exitData.modality === 'OBITO'
        ? 'FALECIDO'
        : exitData.modality === 'EVASAO'
        ? 'EVADIDO'
        : isChainedStay
        ? 'MANTIDO_OUTRO_PROCESSO'
        : 'LIBERTADO';

    const newRelease: ReleaseRecord = {
      releaseId: `rel-${Date.now()}`,
      inmateId: inmate.inmateId,
      fullName: inmate.profile.fullName,
      matricula: inmate.profile.matricula,
      provinceId: inmate.provinceId,
      establishmentId: inmate.establishmentId,
      alvaraNumber: exitData.documentNumber.trim(),
      judgeName: exitData.authorityOrDetail.trim(),
      releaseDate: exitData.exitDate.trim(),
      reason: exitData.modality,
      resultingStatus: releaseResultingStatus,
      ...(releaseStage ? { workflowStage: releaseStage } : {}),
      ...(exitData.returnDueAt?.trim() ? { returnDueAt: exitData.returnDueAt.trim() } : {}),
      ...(exitData.extinguishProcessId ? { extinguishProcessId: exitData.extinguishProcessId } : {}),
      ...(extinguishedProcessNumber ? { extinguishedProcessNumber } : {}),
      ...(nextActiveProcessNumber ? { nextActiveProcessNumber } : {}),
      destinationProvinceId: exitData.destinationProvinceId,
      destinationEstablishmentId: exitData.destinationEstablishmentId?.trim() || undefined,
      notes: exitData.notes?.trim() || undefined,
      registeredBy: user.profile.fullName,
      registeredAt: nowIso,
      ...(isJudicialRelease
        ? {
            approvedByDirector:
              typeof exitData.approvedByDirector === 'string' && exitData.approvedByDirector.trim()
                ? exitData.approvedByDirector.trim()
                : user.profile.fullName,
            validatedDirectorAt: nowIso
          }
        : {}),
      ...(releaseGuideNumber || generatedGuideNumber
        ? { releaseGuideNumber: releaseGuideNumber || generatedGuideNumber }
        : {}),
      ...(finalChecklist ? { exitChecklist: finalChecklist } : {}),
      ...(builtEscapeData ? { escapeData: builtEscapeData } : {}),
      ...(inmate.activePass?.licenseData && exitData.modality === 'PASSE_EXTRAPENAL'
        ? { licenseData: inmate.activePass.licenseData }
        : {}),
      ...(releaseStage
        ? {
            stageHistory: [
              {
                stage: releaseStage,
                timestamp: nowIso,
                actorUid: user.uid,
                actorName: user.profile.fullName,
                actorRole: user.assignments.role,
                detail: isChainedStay
                  ? `Cadeia a Cadeia: extinto ${extinguishedProcessNumber} · mantido em ${nextActiveProcessNumber}`
                  : releaseGuideNumber
                  ? `Guia ${releaseGuideNumber} validada`
                  : builtEscapeData
                  ? `Mandado Captura ${builtEscapeData.captureWarrantBulletinNumber} · Inquérito ${builtEscapeData.internalInquiryNumber}`
                  : exitData.modality
              }
            ]
          }
        : {})
    };

    this.releases.unshift(newRelease);

    let generatedTransferId: string | undefined;
    if (exitData.modality === 'TRANSFERENCIA' && exitData.destinationProvinceId) {
      generatedTransferId = `trf-${Date.now()}`;
      inmate.pendingTransferId = generatedTransferId;
      this.physicalTransfers.unshift({
        transferId: generatedTransferId,
        inmateId: inmate.inmateId,
        inmateName: inmate.profile.fullName,
        matricula: inmate.profile.matricula,
        originProvinceId: inmate.provinceId,
        originEstablishmentId: inmate.establishmentId,
        destinationProvinceId: exitData.destinationProvinceId,
        destinationEstablishmentId: exitData.destinationEstablishmentId?.trim() || '',
        requestDate: exitData.exitDate.trim(),
        status: 'EM_TRANSITO',
        stage: 'DISPATCHED',
        transferModality: exitData.transferModality || 'DEFINITIVA',
        guiaMarchaNumber: exitData.documentNumber.trim(),
        guiaMarchaIssuedAt: nowIso,
        guiaMarchaIssuedBy: user.profile.fullName,
        physicalExitAt: nowIso,
        physicalExitBy: user.profile.fullName,
        dispatchedAt: nowIso,
        dispatchedBy: user.profile.fullName,
        justification: exitData.notes?.trim() || `Guia ${exitData.documentNumber.trim()}`,
        securityEscort: exitData.authorityOrDetail.trim(),
        authorizedBy: user.profile.fullName,
        routeIncidents: []
      });
    }

    const exitAuditId = `evt-exit-${Date.now()}`;
    const exitMovementType: MovementType =
      exitData.modality === 'OBITO'
        ? 'OBITO'
        : exitData.modality === 'EVASAO'
        ? 'EVASAO'
        : exitData.modality === 'TRANSFERENCIA'
        ? 'TRANSFERENCIA_DESPACHO'
        : exitData.modality === 'PASSE_EXTRAPENAL'
        ? 'SAIDA_PASSE_EXTRAPENAL'
        : isChainedStay
        ? 'LIBERTACAO_MANTIDO_OUTRO_PROCESSO'
        : 'SOLTURA_DEFINITIVA';

    this.movements.unshift(
      buildUnifiedMovementRecord({
        movementId: `mov-exit-${Date.now()}`,
        inmateId: inmate.inmateId,
        inmateName: inmate.profile.fullName,
        matricula: inmate.profile.matricula,
        provinceId: inmate.provinceId,
        establishmentId: inmate.establishmentId,
        type: exitMovementType,
        legalBasis: `${exitData.modality}${exitData.transferModality ? ` (${exitData.transferModality})` : ''}`,
        originProvinceId: inmate.provinceId,
        originEstablishmentId: inmate.establishmentId,
        originPavilionId: inmate.pavilionId,
        originBlockId: inmate.blockId,
        originCellId: inmate.cellId,
        ...(exitData.destinationProvinceId ? { targetProvinceId: exitData.destinationProvinceId } : {}),
        ...(exitData.destinationEstablishmentId?.trim()
          ? { targetEstablishmentId: exitData.destinationEstablishmentId.trim() }
          : {}),
        ...(exitData.destinationAddress?.trim()
          ? { destinationLabel: exitData.destinationAddress.trim() }
          : exitData.destinationEstablishmentId?.trim() && exitData.destinationProvinceId
          ? {
              destinationLabel: `${exitData.destinationEstablishmentId.trim()} (${exitData.destinationProvinceId.toUpperCase()})`
            }
          : {}),
        documentNumber: exitData.documentNumber.trim(),
        authorityOrEscort: exitData.authorityOrDetail.trim(),
        reserveOriginCell: exitData.modality === 'PASSE_EXTRAPENAL',
        timestamp: nowIso,
        operationStatus:
          exitData.modality === 'TRANSFERENCIA'
            ? 'EM_TRANSITO'
            : exitData.modality === 'PASSE_EXTRAPENAL'
            ? 'EM_CURSO'
            : 'CONCLUIDA',
        ...(exitData.modality === 'TRANSFERENCIA'
          ? { transferModality: exitData.transferModality || 'DEFINITIVA' }
          : {}),
        auditRefId: exitAuditId,
        registeredByUid: user.uid,
        registeredByName: user.profile.fullName,
        ...(exitData.notes?.trim() ? { notes: exitData.notes.trim() } : {})
      })
    );

    const unitLabel = originUnit ? `${originUnit.name} (${originUnit.establishmentId})` : inmate.establishmentId;
    this.auditLogs.unshift({
      eventId: exitAuditId,
      timestamp: nowIso,
      userId: user.uid,
      userName: user.profile.fullName,
      userRole: user.assignments.role,
      userScopeProvince:
        user.assignments.role === 'CENTRAL_ADMIN' ? 'CENTRAL_GLOBAL' : user.assignments.assignedProvinceId,
      action:
        exitData.modality === 'OBITO'
          ? 'INMATE_TERMINAL_DECEASED_REGISTERED'
          : exitData.modality === 'PASSE_EXTRAPENAL'
          ? 'EXTRAPENAL_PASS_ISSUED'
          : 'INMATE_EXIT_REGISTERED',
      targetResource: `pnap/provinces/${inmate.provinceId}/establishments/${inmate.establishmentId}/inmates/${inmate.inmateId}`,
      details: `Saída registada [${exitData.modality} ➔ ${resultingCustody}]: ${inmate.profile.fullName} (${inmate.profile.matricula}) | Doc: ${newRelease.alvaraNumber} | Unidade: ${unitLabel}.`,
      ipAddress: '10.0.0.1 (Terminal PNAP)',
      jurisdictionStatus: 'AUTHORIZED',
      previousState: currentCustody,
      newState: resultingCustody,
      furId: inmate.inmateId,
      epId: inmate.establishmentId,
      fromStatus: toCanonicalFurStatus(currentCustody),
      toStatus: toCanonicalFurStatus(resultingCustody),
      event: exitFurEvent,
      actorUserId: user.uid,
      docRef: newRelease.alvaraNumber
    });

    this.notify();
    return {
      success: true,
      message: isChainedStay
        ? `Libertado no processo ${extinguishedProcessNumber || ''} / Mantido à ordem de ${nextActiveProcessNumber}.`
        : `Saída registada (${exitData.modality} ➔ ${resultingCustody}): ${inmate.profile.fullName}.`,
      record: newRelease,
      inmate
    };
  }

  // --- 7. ADMISSÃO (1 PESSOA = 1 FUR, CICLOS, REVOGAÇÃO LC, PASSE & RECAPTURA 21 PROVÍNCIAS) ---
  admitInmateOffline(
    user: PnapUser,
    input: {
      provinceId: ProvinceId;
      establishmentId: string;
      pavilionId?: string;
      blockId?: string;
      cellId?: string;
      allocationType?: 'DEFINITIVA' | 'PROVISORIA';
      provisionalLocationLabel?: string;
      provisionalReason?: string;
      fullName: string;
      alias?: string;
      otherKnownNames?: string[];
      matricula: string;
      biNumber: string;
      idDocumentType?: IdDocumentType;
      idDocumentNumber?: string;
      idDocumentValidity?: string;
      dateOfBirth?: string;
      gender: 'M' | 'F';
      nationality?: string;
      maritalStatus?: MaritalStatus;
      profession?: string;
      educationLevel?: EducationLevelCode;
      provinceOfOrigin?: string;
      birthMunicipality?: string;
      birthCommune?: string;
      birthCountryOrDetail?: string;
      fatherName?: string;
      motherName?: string;
      neighborhood?: string;
      residenceProvince?: string;
      residenceMunicipality?: string;
      residenceCommune?: string;
      residenceAddress?: string;
      photoUrl?: string;
      emergencyContact?: {
        name: string;
        relationship: string;
        phone: string;
      };
      secondaryEmergencyContact?: {
        name: string;
        relationship: string;
        phone: string;
      };
      identityVerification?: {
        verifiedByUid?: string;
        verifiedByName: string;
        verifiedByBadge?: string;
        verifiedAt: string;
        method: string;
        photoCaptured: boolean;
      };
      admissionDate?: string;
      mandateNumber?: string;
      admissionModality?: AdmissionModality;
      mandateIssueDate?: string;
      warrantIssuerType?: WarrantIssuerType;
      crimeFamily?: CrimeFamilyCode;
      sentenceCountStartDate?: string;
      preventiveDetentionDeadline?: string;
      legalPresentationDeadline?: string;
      leftProfilePhotoUrl?: string;
      rightProfilePhotoUrl?: string;
      fingerprintCaptured?: boolean;
      distinguishingMarks?: string;
      distinguishingMarksPhotoUrl?: string;
      heightCm?: number;
      buildType?: string;
      eyeColor?: string;
      hairColor?: string;
      criminalRecordRequested?: boolean;
      consularNotificationSent?: boolean;
      consularMissionName?: string;
      disposalAuthority?: string;
      detentionCategory?: DetentionLegalCategory;
      familyNotifiedBy?: 'RECLUSO' | 'DIRECAO';
      integrityCheck?: Partial<AdmissionPhysicalIntegrityCheck>;
      intakeProperty?: Partial<AdmissionIntakeProperty>;
      intakeFraming?: JudicialIntakeFraming;
      preventiveBasis?: PreventiveDetentionBasis;
      supportingDocumentType?: string;
      supportingDocumentNumber?: string;
      executionOrderNumber?: string;
      sentenceAcordaoNumber?: string;
      sentenceDate?: string;
      transitDate?: string;
      executingCourtName?: string;
      penalRegime?: 'FECHADO' | 'SEMI_ABERTO' | 'ABERTO';
      courtName: string;
      crimeCategory: string;
      penalCodeArticle?: string;
      processNumber: string;
      declaredAgeYears?: number;
      ageVerificationStatus?: AgeVerificationStatus;
      noDocumentReason?: string;
      provisionalVerificationMethod?: string;
      filiationStatus?: Extract<AdministrativeFieldStatus, 'PREENCHIDO' | 'NAO_DECLARADO' | 'DESCONHECIDO'>;
      residenceStatus?: Extract<AdministrativeFieldStatus, 'PREENCHIDO' | 'NAO_DECLARADO' | 'DESCONHECIDO' | 'SEM_MORADA_FIXA'>;
      residenceUnavailableReason?: string;
      contactStatus?: Extract<AdministrativeFieldStatus, 'PREENCHIDO' | 'NAO_DECLARADO' | 'DESCONHECIDO' | 'SEM_CONTACTO'>;
      contactUnavailableReason?: string;
      custodyReason?: string;
      titleValidationStatus?: LegitimatingTitleStatus;
      penalClassificationStatus?: PenalClassificationStatus;
      legalStatus?: Exclude<LegalStatus, 'EXTINTO'>;
      totalSentenceYears?: number;
      totalSentenceMonths?: number;
      healthAlerts?: HealthAlertSummary;
      reentry?: boolean;
      reentryReason?:
        | 'REINTERNAMENTO_APOS_LIBERTACAO'
        | 'NOVO_CRIME_NOVO_PROCESSO'
        | 'REVOGACAO_LIBERDADE_CONDICIONAL';
      identityValidated?: boolean;
      linkedParoleProcessId?: string;
      revocationOrderNumber?: string;
      judicialRecidivismDeclared?: boolean;
      judicialRecidivismSentenceRef?: string;
      notes?: string;
      existingInmateId?: string;
      operationId?: string;
      isInitialTriage?: boolean;
      fieldUpdates?: Array<{
        fieldPath: string;
        fieldLabel: string;
        previousValue?: string;
        newValue: string;
        origin?: string;
      }>;
    }
  ): {
    success: boolean;
    message: string;
    inmate?: Inmate;
    admission?: AdmissionRecord;
    idempotentReplay?: boolean;
    conflict?: boolean;
  } {
    const etapa1Perm = canRegisterAdmissionAndWarrant(user, input.provinceId, input.establishmentId);
    if (!this.canManagePenalControlClient(user, input.provinceId, input.establishmentId) || !etapa1Perm.allowed) {
      return {
        success: false,
        message: etapa1Perm.allowed
          ? 'Sem competência de Controlo Penal ou jurisdição para admitir reclusos.'
          : `Acesso Negado (Etapa 1): ${etapa1Perm.reason}`
      };
    }

    const opCheck = validateOperationIdFormat(input.operationId);
    if (!opCheck.ok) {
      return { success: false, message: opCheck.message };
    }
    const opId = opCheck.operationId;

    const dlpCheck = validateOperationalTextFields([
      { label: 'operationId', value: opId, maxLength: OPERATIONAL_TEXT_LIMITS.OPERATION_ID_MAX, skipDlp: true },
      { label: 'alias', value: input.alias, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
      { label: 'fatherName', value: input.fatherName, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
      { label: 'motherName', value: input.motherName, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
      { label: 'profession', value: input.profession, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
      { label: 'neighborhood', value: input.neighborhood, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
      { label: 'residenceAddress', value: input.residenceAddress, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
      { label: 'distinguishingMarks', value: input.distinguishingMarks, maxLength: OPERATIONAL_TEXT_LIMITS.NOTES_MAX },
      { label: 'courtName', value: input.courtName, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
      { label: 'disposalAuthority', value: input.disposalAuthority, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
      { label: 'crimeCategory', value: input.crimeCategory, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
      { label: 'penalCodeArticle', value: input.penalCodeArticle, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
      { label: 'notes', value: input.notes, maxLength: OPERATIONAL_TEXT_LIMITS.NOTES_MAX },
      { label: 'originEntity', value: input.integrityCheck?.originEntity, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
      {
        label: 'escortingOfficerName',
        value: input.integrityCheck?.escortingOfficerName,
        maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX
      },
      {
        label: 'escortingOfficerRank',
        value: input.integrityCheck?.escortingOfficerRank,
        maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX
      },
      {
        label: 'escortingOfficerOrgan',
        value: input.integrityCheck?.escortingOfficerOrgan,
        maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX
      },
      { label: 'integrityNotes', value: input.integrityCheck?.integrityNotes, maxLength: OPERATIONAL_TEXT_LIMITS.NOTES_MAX },
      {
        label: 'injuryNotes',
        value: (input.integrityCheck as { injuryNotes?: string } | undefined)?.injuryNotes,
        maxLength: OPERATIONAL_TEXT_LIMITS.NOTES_MAX
      },
      { label: 'custodyReason', value: input.custodyReason, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
      { label: 'noDocumentReason', value: input.noDocumentReason, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
      {
        label: 'provisionalVerificationMethod',
        value: input.provisionalVerificationMethod,
        maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX
      },
      {
        label: 'residenceUnavailableReason',
        value: input.residenceUnavailableReason,
        maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX
      },
      {
        label: 'contactUnavailableReason',
        value: input.contactUnavailableReason,
        maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX
      },
      { label: 'provisionalReason', value: input.provisionalReason, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
      {
        label: 'provisionalLocationLabel',
        value: input.provisionalLocationLabel,
        maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX
      },
      {
        label: 'intakeProperty.clothingItems',
        value: input.intakeProperty?.clothingItems,
        maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX
      },
      {
        label: 'intakeProperty.personalObjects',
        value: input.intakeProperty?.personalObjects,
        maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX
      },
      {
        label: 'intakeProperty.mobilePhones',
        value: input.intakeProperty?.mobilePhones,
        maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX
      },
      {
        label: 'intakeProperty.distinguishingMarks',
        value: input.intakeProperty?.distinguishingMarks,
        maxLength: OPERATIONAL_TEXT_LIMITS.NOTES_MAX
      },
      ...(input.intakeProperty?.propertyItems || []).flatMap((item, idx) => [
        {
          label: `intakeProperty.propertyItems[${idx}].description`,
          value: item.description,
          maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX
        },
        {
          label: `intakeProperty.propertyItems[${idx}].condition`,
          value: item.condition,
          maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX
        }
      ])
    ]);
    if (!dlpCheck.ok) {
      return { success: false, message: dlpCheck.message };
    }

    const computedPayloadHash = opId
      ? buildAdmitInmatePayloadHash(user.uid, input as Record<string, unknown>)
      : '';
    const explicitReentryTarget = input.reentry && input.existingInmateId?.trim() ? input.existingInmateId.trim() : '';

    if (opId) {
      const lock = this.offlineIdempotencyLocks.get(this.buildOfflineLockKey(user.uid, opId));
      if (lock) {
        if (lock.operationType !== 'ADMIT_INMATE') {
          return {
            success: false,
            conflict: true,
            message: 'Conflito de idempotência: operationId associado a outro tipo de operação.'
          };
        }
        if (
          lock.payloadHash !== computedPayloadHash ||
          (explicitReentryTarget && lock.inmateId !== explicitReentryTarget)
        ) {
          return {
            success: false,
            conflict: true,
            message: 'Conflito de idempotência: operationId reutilizado com payload ou alvo distinto.'
          };
        }
        const replayAdm = this.admissions.find((a) => a.admissionId === lock.admissionId);
        const replayInm = this.inmates.find((i) => i.inmateId === lock.inmateId);
        if (!replayAdm || !replayInm) {
          return {
            success: false,
            conflict: true,
            message: 'Conflito de idempotência: registo original associado ao operationId não localizado.'
          };
        }
        if (!this.canManagePenalControlClient(user, replayAdm.provinceId, replayAdm.establishmentId)) {
          return {
            success: false,
            message: 'Acesso Negado: sem competência para aceder ao replay desta admissão.'
          };
        }
        return {
          success: true,
          message: `Operação idempotente preservada (${replayInm.profile.matricula}).`,
          inmate: replayInm,
          admission: replayAdm,
          idempotentReplay: true
        };
      }
    }

    if (input.idDocumentType !== undefined && !isValidIdDocumentType(input.idDocumentType)) {
      return {
        success: false,
        message: `Tipo de documento de identificação inválido (${String(input.idDocumentType)}).`
      };
    }

    const ageEval = evaluateAdmissionAge({
      dateOfBirth: input.dateOfBirth,
      declaredAgeYears: input.declaredAgeYears,
      ageVerificationStatus: input.ageVerificationStatus
    });
    if (ageEval.isUnder16) {
      return {
        success: false,
        message: `Idade apurada (${ageEval.ageYears} anos) inferior a 16 anos (Lei n.º 38/20, art. 17.º): proibido internamento prisional. Registe Encaminhamento Jurisdicional Imediato.`
      };
    }

    const normModality = normalizeAdmissionModality(input.admissionModality || 'MANDADO_JUDICIAL_MP');
    const titleVal = validateAdmissionTitleByModality({
      modality: normModality,
      mandateNumber: input.mandateNumber,
      courtName: input.courtName,
      disposalAuthority: input.disposalAuthority,
      mandateIssueDate: input.mandateIssueDate,
      escortingOfficerName: input.integrityCheck?.escortingOfficerName,
      escortingOfficerOrgan: input.integrityCheck?.escortingOfficerOrgan,
      originEntity: input.integrityCheck?.originEntity,
      requestedTitleStatus: input.titleValidationStatus
    });
    if (!titleVal.ok) {
      return {
        success: false,
        message: titleVal.message || 'Modalidade ou título legitimador inválido para entrada direta.'
      };
    }

    const docType: IdDocumentType =
      input.idDocumentType ||
      (isMeaningfulBi(input.biNumber) || isMeaningfulBi(input.idDocumentNumber) ? 'BI' : 'SEM_DOCUMENTO');
    const rawDocNum =
      docType === 'BI'
        ? (input.biNumber || input.idDocumentNumber || '').trim()
        : (input.idDocumentNumber || input.biNumber || '').trim();
    if (docType === 'SEM_DOCUMENTO') {
      if (!isMeaningfulText(input.noDocumentReason) || !isMeaningfulText(input.provisionalVerificationMethod)) {
        return {
          success: false,
          message:
            'Quando o cidadão entra SEM DOCUMENTO, indique o motivo da ausência documental e o método de verificação provisória.'
        };
      }
    } else if (!isMeaningfulBi(rawDocNum)) {
      return {
        success: false,
        message: `Informe um número válido para o documento selecionado (${docType}).`
      };
    }

    const normBi = docType === 'BI' && isMeaningfulBi(rawDocNum) ? normalizeCompactCode(rawDocNum).toUpperCase() : '';
    const normAltDoc =
      docType !== 'BI' && docType !== 'SEM_DOCUMENTO' && isMeaningfulBi(rawDocNum)
        ? normalizeCompactCode(rawDocNum).toUpperCase()
        : '';
    const normMat = normalizeCompactCode(input.matricula).toUpperCase();
    const nowIso = new Date().toISOString();

    let validatedAlerts: HealthAlertSummary | undefined;
    if (input.healthAlerts) {
      const alertCheck = validateAndBuildOperationalHealthAlerts(input.healthAlerts, {
        callerRole: user.assignments.role,
        nowIso
      });
      if (!alertCheck.ok) {
        return { success: false, message: alertCheck.message };
      }
      validatedAlerts = alertCheck.alerts;
    }

    const matchedById = input.existingInmateId
      ? this.inmates.find((i) => i.inmateId === input.existingInmateId)
      : undefined;
    const duplicate =
      matchedById ||
      this.inmates.find((i) => {
        if (normBi) {
          const candBi = isMeaningfulBi(i.profile.biNumber)
            ? i.profile.biNumber
            : !i.profile.idDocumentType || i.profile.idDocumentType === 'BI'
            ? i.profile.idDocumentNumber
            : '';
          if (isMeaningfulBi(candBi) && normalizeCompactCode(candBi).toUpperCase() === normBi) {
            return true;
          }
        }
        if (
          normAltDoc &&
          i.profile.idDocumentType === docType &&
          isMeaningfulBi(i.profile.idDocumentNumber) &&
          normalizeCompactCode(i.profile.idDocumentNumber).toUpperCase() === normAltDoc
        ) {
          return true;
        }
        return Boolean(normMat && normalizeCompactCode(i.profile.matricula).toUpperCase() === normMat);
      });

    if (duplicate) {
      const custody = this.resolveCustody(duplicate);
      if (custody === 'FALECIDO' || duplicate.isTerminalClosure) {
        return {
          success: false,
          message: `FUR bloqueada por ÓBITO confirmado (${duplicate.profile.matricula}).`
        };
      }
      if (custody === 'EVADIDO') {
        return {
          success: false,
          message: `Recluso ${duplicate.profile.fullName} (${duplicate.profile.matricula}) encontra-se EVADIDO. Utilize o fluxo de Recaptura.`
        };
      }
      if (custody === 'EM_PASSE_EXTRAPENAL' || custody === 'NAO_RETORNADO_PASSE') {
        return {
          success: false,
          message: `Recluso ${duplicate.profile.fullName} (${duplicate.profile.matricula}) encontra-se em ${custody}. Utilize o fluxo de Regresso/Captura de Passe.`
        };
      }
      if (custody === 'EM_TRANSITO_TRANSFERENCIA') {
        return {
          success: false,
          message: `Recluso ${duplicate.profile.fullName} está EM_TRANSITO_TRANSFERENCIA. Conclua a recepção na aba Trânsito.`
        };
      }
      if (custody !== 'LIBERTADO') {
        return {
          success: false,
          message: `Conflito de Identidade Nacional: já existe uma FUR ativa (${custody}) para BI/Matrícula (${duplicate.profile.matricula}).`
        };
      }

      if (!input.reentry) {
        return {
          success: false,
          message: `Cidadão já possui FUR histórica (${duplicate.profile.matricula}) em estado LIBERTADO. Selecione a ficha na consulta e confirme restauração.`
        };
      }

      if (!input.identityValidated) {
        return {
          success: false,
          message: 'Validação prévia de identidade obrigatória para restaurar arquivo inativo.'
        };
      }

      const estList = this.establishments[input.provinceId] || [];
      const targetEstId = input.establishmentId || duplicate.establishmentId;
      const targetEstIdx = estList.findIndex((e) => e.establishmentId === targetEstId);
      if (targetEstIdx < 0) {
        return {
          success: false,
          message: 'Estabelecimento de destino não configurado na província operacional.'
        };
      }
      const targetEst = estList[targetEstIdx];
      if (targetEst.provisioningStatus && targetEst.provisioningStatus !== 'HOMOLOGATED') {
        return {
          success: false,
          message: `Estabelecimento "${targetEst.name}" não está homologado.`
        };
      }

      const alloc = allocateCellOrProvisional(targetEst, {
        inmateId: duplicate.inmateId,
        gender: duplicate.profile.gender,
        legalStatus: input.legalStatus || 'PREVENTIVO',
        dateOfBirth: duplicate.profile.dateOfBirth,
        ageYears: duplicate.profile.ageYearsAtEntry,
        isInitialTriage: input.isInitialTriage !== false,
        allocationType: input.allocationType,
        provisionalLocationLabel: input.provisionalLocationLabel,
        provisionalReason: input.provisionalReason,
        preferredPavilionId: input.pavilionId,
        preferredBlockId: input.blockId,
        preferredCellId: input.cellId,
        blockIfAlreadyOccupyingAnyCell: false
      });
      if (!alloc.ok) {
        return { success: false, message: alloc.message };
      }

      const entryReason: AdmissionCycleEntryReason =
        input.reentryReason ||
        (input.linkedParoleProcessId
          ? 'REVOGACAO_LIBERDADE_CONDICIONAL'
          : 'REINTERNAMENTO_APOS_LIBERTACAO');

      const existingProcs = this.getProcessesForInmateOffline(duplicate.inmateId);
      let nextProcs = [...existingProcs];
      if (entryReason === 'REVOGACAO_LIBERDADE_CONDICIONAL') {
        const paroleProc = input.linkedParoleProcessId
          ? nextProcs.find((p) => p.processId === input.linkedParoleProcessId)
          : nextProcs.find((p) => p.suspendedForParole);
        if (!paroleProc) {
          return {
            success: false,
            message: 'Nenhum processo em liberdade condicional encontrado para revogação.'
          };
        }
        nextProcs = nextProcs.map((p) =>
          p.processId === paroleProc.processId
            ? {
                ...p,
                provinceId: input.provinceId,
                establishmentId: input.establishmentId || duplicate.establishmentId,
                legalStatus: p.transitDate ? ('TRANSITO_EM_JULGADO' as const) : ('CONDENADO' as const),
                isActive: true,
                suspendedForParole: false,
                revokedAt: nowIso,
                revocationOrderNumber: input.revocationOrderNumber || 'REVOGAÇÃO LC',
                updatedAt: nowIso,
                updatedBy: user.profile.fullName
              }
            : p
        );
      }

      const incomingProcNum = input.processNumber.trim();
      const shouldAddNewProc =
        entryReason !== 'REVOGACAO_LIBERDADE_CONDICIONAL' ||
        !nextProcs.some(
          (p) => normalizeCompactCode(p.processNumber) === normalizeCompactCode(incomingProcNum)
        );
      const cycleId = `cyc-${Date.now()}`;
      if (shouldAddNewProc && incomingProcNum) {
        nextProcs.push({
          processId: `proc-${Date.now()}`,
          inmateId: duplicate.inmateId,
          provinceId: input.provinceId,
          establishmentId: input.establishmentId || duplicate.establishmentId,
          processNumber: incomingProcNum,
          courtName: input.courtName.trim(),
          crimeCategory: input.crimeCategory.trim(),
          penalCodeArticle: duplicate.legal.penalCodeArticle || 'Código Penal Angolano',
          legalStatus: input.legalStatus || 'PREVENTIVO',
          totalSentenceYears: 0,
          totalSentenceMonths: 0,
          startDate: nowIso.split('T')[0],
          isActive: true,
          ...(input.judicialRecidivismDeclared === true ? { judicialRecidivismDeclared: true } : {}),
          cycleId,
          updatedAt: nowIso,
          updatedBy: user.profile.fullName
        });
      }
      this.judicialProcessesByInmate[duplicate.inmateId] = nextProcs;

      const recidivismStatus: JudicialRecidivismStatus =
        input.judicialRecidivismDeclared === true
          ? 'REINCIDENCIA_DECLARADA_SENTENCA'
          : 'REINTERNAMENTO_OPERACIONAL_SEM_DECLARACAO';

      const prevCycles = this.ensureCycles(duplicate).map((c) =>
        c.status === 'ATIVO' || c.status === 'SUSPENSO_PASSE'
          ? { ...c, status: 'ENCERRADO' as const }
          : c
      );
      const newCycle: AdmissionCycle = {
        cycleId,
        cycleNumber: prevCycles.length + 1,
        entryReason,
        entryDate: nowIso.split('T')[0],
        provinceId: input.provinceId,
        establishmentId: input.establishmentId || duplicate.establishmentId,
        processNumbers: Array.from(new Set(nextProcs.filter((p) => p.isActive).map((p) => p.processNumber))),
        ...(input.linkedParoleProcessId ? { linkedParoleProcessId: input.linkedParoleProcessId } : {}),
        judicialRecidivismDeclared: Boolean(input.judicialRecidivismDeclared),
        ...(input.judicialRecidivismSentenceRef?.trim()
          ? { judicialRecidivismSentenceRef: input.judicialRecidivismSentenceRef.trim() }
          : {}),
        ...(input.notes?.trim() ? { notes: input.notes.trim() } : {}),
        status: 'ATIVO',
        registeredBy: user.profile.fullName
      };

      const fieldAuditEntries: ProfileFieldAuditEntry[] = (input.fieldUpdates || [])
        .filter((u) => u.newValue.trim() && u.newValue.trim() !== (u.previousValue || '').trim())
        .map((u, idx) => ({
          auditId: `fa-${Date.now()}-${idx}`,
          fieldPath: u.fieldPath,
          fieldLabel: u.fieldLabel,
          action: 'UPDATED',
          previousValue: u.previousValue || 'N/D',
          newValue: u.newValue.trim(),
          origin: u.origin || 'RESTAURACAO_FUR',
          changedAt: nowIso,
          changedByUid: user.uid,
          changedByName: user.profile.fullName
        }));

      if (fieldAuditEntries.length > 0) {
        for (const u of fieldAuditEntries) {
          if (u.fieldPath === 'profile.neighborhood') duplicate.profile.neighborhood = u.newValue;
          if (u.fieldPath === 'profile.emergencyContact.phone' || u.fieldPath === 'profile.emergencyContactPhone') {
            duplicate.profile.emergencyContact = {
              ...duplicate.profile.emergencyContact,
              phone: u.newValue
            };
          }
          if (u.fieldPath === 'profile.emergencyContact.name' || u.fieldPath === 'profile.emergencyContactName') {
            duplicate.profile.emergencyContact = {
              ...duplicate.profile.emergencyContact,
              name: u.newValue
            };
          }
          if (u.fieldPath === 'profile.biNumber' && isMeaningfulBi(u.newValue)) duplicate.profile.biNumber = u.newValue;
          if (u.fieldPath === 'profile.residenceAddress') duplicate.profile.residenceAddress = u.newValue;
          if (u.fieldPath === 'profile.residenceMunicipality') duplicate.profile.residenceMunicipality = u.newValue;
        }
        duplicate.fieldAuditTrail = [...fieldAuditEntries, ...(duplicate.fieldAuditTrail || [])];
      }

      const admissionId = `adm-${Date.now()}`;
      const reentryDocRef =
        input.revocationOrderNumber?.trim() ||
        input.executionOrderNumber?.trim() ||
        input.supportingDocumentNumber?.trim() ||
        input.mandateNumber?.trim() ||
        input.sentenceAcordaoNumber?.trim() ||
        incomingProcNum;
      const isConvictedFraming = input.intakeFraming === 'CONDENADO_EXECUCAO_PENA';
      duplicate.provinceId = input.provinceId;
      duplicate.establishmentId = targetEst.establishmentId;
      duplicate.pavilionId = alloc.pavilionId;
      duplicate.blockId = alloc.blockId;
      duplicate.cellId = alloc.cellId;
      duplicate.currentStatus = 'ATIVO';
      duplicate.custodyState = 'ATIVO_NA_UNIDADE';
      duplicate.admissionCycles = [...prevCycles, newCycle];
      duplicate.reentryCount = (duplicate.reentryCount || 0) + 1;
      duplicate.judicialRecidivismStatus = recidivismStatus;
      duplicate.activeProcessesCount = nextProcs.filter((p) => p.isActive).length;
      duplicate.isTerminalClosure = false;
      duplicate.version = (duplicate.version || 1) + 1;
      duplicate.updatedAt = nowIso;
      duplicate.updatedBy = user.profile.fullName;
      const livroNumReentry = generateLivroEntradaNumber(duplicate.provinceId);
      const procIndReentry = generateProcessoIndividualNumber(duplicate.provinceId);
      const bbReentry = generateBoletimBiograficoNumber(duplicate.provinceId);
      const mod4Reentry = generateModelo4Number(duplicate.provinceId);
      const resolvedReentryStatus = nextProcs.some((p) => p.isActive && p.legalStatus === 'CONDENADO')
        ? 'CONDENADO'
        : input.legalStatus || 'PREVENTIVO';
      const isDetainedReentry =
        resolvedReentryStatus === 'PREVENTIVO' ||
        resolvedReentryStatus === 'RECORRENTE' ||
        input.detentionCategory === 'DETIDO_PREVENTIVO';
      const mod4AReentry = isDetainedReentry ? generateModelo4ANumber(duplicate.provinceId) : undefined;
      const reentryMilestones = !isDetainedReentry
        ? computeSentenceMilestones(
            input.sentenceCountStartDate || nowIso.split('T')[0],
            Number(input.totalSentenceYears) || duplicate.legal.totalSentenceYears || 0,
            Number(input.totalSentenceMonths) || 0
          )
        : null;
      const reentryIntegrityCheck: AdmissionPhysicalIntegrityCheck = {
        hasVisibleInjuries: Boolean(input.integrityCheck?.hasVisibleInjuries),
        ...(input.integrityCheck?.medicalOriginCertificateNumber?.trim()
          ? {
              medicalOriginCertificateNumber: input.integrityCheck.medicalOriginCertificateNumber.trim(),
              medicalOriginCertificateAttached: Boolean(input.integrityCheck.medicalOriginCertificateAttached ?? true)
            }
          : {}),
        acuteHealthFlag: Boolean(
          input.integrityCheck?.hasVisibleInjuries || input.integrityCheck?.acuteHealthFlag
        ),
        ...(input.integrityCheck?.escortingOfficerName?.trim()
          ? { escortingOfficerName: input.integrityCheck.escortingOfficerName.trim() }
          : {}),
        ...(input.integrityCheck?.escortingOfficerRank?.trim()
          ? { escortingOfficerRank: input.integrityCheck.escortingOfficerRank.trim() }
          : {}),
        ...(input.integrityCheck?.escortingOfficerOrgan?.trim()
          ? { escortingOfficerOrgan: input.integrityCheck.escortingOfficerOrgan.trim() }
          : {}),
        warrantReverseEndorsed: Boolean(input.integrityCheck?.warrantReverseEndorsed),
        checkedAt: nowIso,
        checkedByUid: user.uid,
        checkedByName: user.profile.fullName
      };

      duplicate.admission = {
        ...duplicate.admission,
        admissionId,
        livroEntradaNumber: livroNumReentry,
        processoIndividualNumber: procIndReentry,
        boletimBiograficoNumber: bbReentry,
        modelo4Number: mod4Reentry,
        ...(mod4AReentry ? { modelo4ANumber: mod4AReentry } : {}),
        admissionModality: input.admissionModality || 'MANDADO_JUDICIAL_MP',
        ...(input.mandateIssueDate ? { mandateIssueDate: input.mandateIssueDate } : {}),
        ...(input.warrantIssuerType ? { warrantIssuerType: input.warrantIssuerType } : {}),
        ...(input.disposalAuthority?.trim() ? { disposalAuthority: input.disposalAuthority.trim() } : {}),
        ...(input.detentionCategory ? { detentionCategory: input.detentionCategory } : {}),
        ...(input.crimeFamily ? { crimeFamily: input.crimeFamily } : {}),
        ...(input.sentenceCountStartDate ? { sentenceCountStartDate: input.sentenceCountStartDate } : {}),
        ...(input.preventiveDetentionDeadline
          ? { preventiveDetentionDeadline: input.preventiveDetentionDeadline }
          : {}),
        ...(input.legalPresentationDeadline
          ? { legalPresentationDeadline: input.legalPresentationDeadline }
          : {}),
        ...(reentryMilestones
          ? {
              penaltyQuarterDate: reentryMilestones.quarterDate,
              penaltyHalfDate: reentryMilestones.halfDate
            }
          : {}),
        ...(input.familyNotifiedBy ? { familyNotifiedBy: input.familyNotifiedBy } : {}),
        admissionDate: input.admissionDate?.trim() || nowIso.split('T')[0],
        courtName: input.courtName.trim(),
        processNumber: incomingProcNum,
        mandateNumber: reentryDocRef,
        initialPavilionId: alloc.pavilionId,
        allocationType: alloc.allocationType,
        pendingDefinitiveCell: alloc.pendingDefinitiveCell,
        physicalLocationLabel: alloc.physicalLocationLabel,
        ...(alloc.provisionalLocationLabel
          ? { provisionalLocationLabel: alloc.provisionalLocationLabel }
          : {}),
        ...(alloc.provisionalReason ? { provisionalReason: alloc.provisionalReason } : {}),
        ...(input.intakeFraming ? { intakeFraming: input.intakeFraming } : {}),
        ...(input.preventiveBasis ? { preventiveBasis: input.preventiveBasis } : {}),
        ...(input.supportingDocumentType ? { supportingDocumentType: input.supportingDocumentType } : {}),
        ...(reentryDocRef ? { supportingDocumentNumber: reentryDocRef } : {}),
        ...(input.executionOrderNumber?.trim() ? { executionOrderNumber: input.executionOrderNumber.trim() } : {}),
        ...(input.sentenceAcordaoNumber?.trim() ? { sentenceAcordaoNumber: input.sentenceAcordaoNumber.trim() } : {}),
        ...(input.sentenceDate?.trim() ? { sentenceDate: input.sentenceDate.trim() } : {}),
        ...(input.transitDate?.trim() ? { transitDate: input.transitDate.trim() } : {}),
        ...(input.executingCourtName?.trim() ? { executingCourtName: input.executingCourtName.trim() } : {}),
        ...(input.penalRegime ? { penalRegime: input.penalRegime } : {}),
        triageStartedAt: nowIso,
        triageSlaDueAt: new Date(Date.now() + TRIAGE_SLA_DAYS * 86400000).toISOString(),
        allocationHistory: applyAtomicAllocationHistoryCloseAndOpen({
          existingHistory: duplicate.admission?.allocationHistory,
          inmate: {
            ...duplicate,
            pavilionId: alloc.pavilionId,
            blockId: alloc.blockId,
            cellId: alloc.cellId
          },
          movInternaTipo: 'ALOCACAO_INICIAL_TRIAGEM',
          pavilionId: alloc.pavilionId,
          pavilionName: alloc.pavilionName,
          blockId: alloc.blockId,
          cellId: alloc.cellId,
          cellCode: alloc.cellCode,
          regime: normalizePrisonRegime(input.penalRegime || duplicate.admission?.penalRegime),
          startedAt: nowIso,
          reason: 'Alocação inicial de reingresso (Triagem 30d)',
          documentNumber: reentryDocRef,
          authorizedByUid: user.uid,
          authorizedByName: user.profile.fullName
        }),
        custodyReason: input.custodyReason?.trim() || input.crimeCategory.trim() || 'Reingresso na Mesma FUR',
        intakeOfficer: user.profile.fullName
      };
      estList[targetEstIdx] = alloc.updatedEst;
      if (validatedAlerts) {
        duplicate.healthAlerts = validatedAlerts;
        duplicate.rehabilitation = {
          ...duplicate.rehabilitation,
          riskLevel: validatedAlerts.suicideRisk ? 'ALTO' : duplicate.rehabilitation.riskLevel
        };
      }
      duplicate.legal = {
        ...duplicate.legal,
        legalStatus: resolvedReentryStatus,
        crimeCategory: input.crimeCategory.trim(),
        ...(reentryMilestones ? { endOfSentenceDate: reentryMilestones.endOfSentenceDate } : {}),
        ...(input.penalCodeArticle?.trim() ? { penalCodeArticle: input.penalCodeArticle.trim() } : {}),
        ...(isConvictedFraming && input.totalSentenceYears !== undefined
          ? {
              totalSentenceYears: Math.max(0, Number(input.totalSentenceYears) || 0),
              totalSentenceMonths:
                Math.max(0, Number(input.totalSentenceYears) || 0) * 12 +
                Math.max(0, Number(input.totalSentenceMonths) || 0)
            }
          : {})
      };
      duplicate.documents.unshift({
        documentId: `doc-reent-${Date.now()}`,
        title: `Ciclo #${newCycle.cycleNumber} (${entryReason}) · ${input.supportingDocumentType || 'Doc.'} ${reentryDocRef}`,
        type: isConvictedFraming ? 'CERTIDAO_SENTENCA' : 'GUIA_CONDUCAO',
        uploadDate: nowIso.split('T')[0],
        fileSize: 'Digital (PNAP)'
      });

      const hasInlinePropRe = Boolean(
        input.intakeProperty &&
          (input.intakeProperty.biometricsCaptured ||
            input.intakeProperty.fingerprintCaptured ||
            input.intakeProperty.clothingItems?.trim() ||
            input.intakeProperty.personalObjects?.trim() ||
            Number(input.intakeProperty.cashAoa || 0) > 0)
      );
      const builtPropRe: AdmissionIntakeProperty | undefined = hasInlinePropRe
        ? {
            receiptNumber:
              input.intakeProperty?.receiptNumber?.trim() ||
              generateEspolioReceiptNumber(duplicate.provinceId),
            uniformAutoNumber: generateUniformAutoNumber(duplicate.provinceId),
            modelo12_17Number: generateModelo12_17Number(duplicate.provinceId),
            clothingItems: input.intakeProperty?.clothingItems?.trim() || 'Vestuário padrão',
            personalObjects: input.intakeProperty?.personalObjects?.trim() || 'Nenhum',
            mobilePhones: input.intakeProperty?.mobilePhones?.trim() || 'Nenhum',
            cashAoa: Math.max(0, Number(input.intakeProperty?.cashAoa) || 0),
            signedByInmate: Boolean(input.intakeProperty?.signedByInmate ?? true),
            internalIdCardNumber:
              input.intakeProperty?.internalIdCardNumber?.trim() ||
              generateInternalIdCardNumber(duplicate.provinceId),
            biometricsCaptured: Boolean(
              input.intakeProperty?.biometricsCaptured || input.fingerprintCaptured
            ),
            leftProfileCaptured: Boolean(
              input.intakeProperty?.leftProfileCaptured || input.leftProfilePhotoUrl
            ),
            rightProfileCaptured: Boolean(
              input.intakeProperty?.rightProfileCaptured || input.rightProfilePhotoUrl
            ),
            fingerprintCaptured: Boolean(
              input.intakeProperty?.fingerprintCaptured || input.fingerprintCaptured
            ),
            ...(input.intakeProperty?.distinguishingMarks?.trim()
              ? { distinguishingMarks: input.intakeProperty.distinguishingMarks.trim() }
              : {}),
            collectedAt: nowIso,
            collectedByUid: user.uid,
            collectedByName: user.profile.fullName
          }
        : undefined;

      const reAge = validateMinimumAdmissionAge16(duplicate.profile.dateOfBirth).ageYears;
      const reForeigner = isForeignNationality(duplicate.profile.nationality);
      const reAlerts: string[] = [];
      if (validatedAlerts?.suicideRisk) reAlerts.push('Vigilância Anti-Autoagressão');
      if (validatedAlerts?.infectiousRisk) reAlerts.push('Isolamento Sanitário Preventivo');
      if (reentryIntegrityCheck.hasVisibleInjuries) {
        reAlerts.push('Lesões à Entrada · Triagem Médica Imediata');
      }

      const admission: AdmissionRecord = {
        admissionId,
        inmateId: duplicate.inmateId,
        fullName: duplicate.profile.fullName,
        matricula: duplicate.profile.matricula,
        provinceId: duplicate.provinceId,
        establishmentId: duplicate.establishmentId,
        courtName: duplicate.admission.courtName,
        crime: duplicate.legal.crimeCategory,
        timestamp: nowIso,
        registeredBy: user.profile.fullName,
        livroEntradaNumber: livroNumReentry,
        processoIndividualNumber: procIndReentry,
        boletimBiograficoNumber: bbReentry,
        modelo4Number: mod4Reentry,
        ...(mod4AReentry ? { modelo4ANumber: mod4AReentry } : {}),
        admissionModality: duplicate.admission.admissionModality || 'MANDADO_JUDICIAL_MP',
        ...(duplicate.admission.warrantIssuerType
          ? { warrantIssuerType: duplicate.admission.warrantIssuerType }
          : {}),
        ...(duplicate.admission.disposalAuthority
          ? { disposalAuthority: duplicate.admission.disposalAuthority }
          : {}),
        mandateNumber: reentryDocRef,
        ...(duplicate.admission.mandateIssueDate
          ? { mandateIssueDate: duplicate.admission.mandateIssueDate }
          : {}),
        processNumber: incomingProcNum,
        ...(duplicate.admission.crimeFamily ? { crimeFamily: duplicate.admission.crimeFamily } : {}),
        legalStatusAtEntry: duplicate.legal.legalStatus,
        ...(duplicate.admission.detentionCategory
          ? { detentionCategory: duplicate.admission.detentionCategory }
          : {}),
        ...(reentryMilestones
          ? {
              penaltyQuarterDate: reentryMilestones.quarterDate,
              penaltyHalfDate: reentryMilestones.halfDate,
              endOfSentenceDate: reentryMilestones.endOfSentenceDate
            }
          : {}),
        inmateGender: duplicate.profile.gender,
        inmateDateOfBirth: duplicate.profile.dateOfBirth,
        ...(reAge !== null ? { inmateAgeAtEntry: reAge } : {}),
        nationality: duplicate.profile.nationality,
        isForeigner: reForeigner,
        ...(input.familyNotifiedBy ? { familyNotifiedBy: input.familyNotifiedBy } : {}),
        ...(duplicate.profile.emergencyContact?.name
          ? {
              familyContactSummary: `${duplicate.profile.emergencyContact.name} (${duplicate.profile.emergencyContact.relationship}) · ${duplicate.profile.emergencyContact.phone}`
            }
          : {}),
        integrityCheck: reentryIntegrityCheck,
        stage: builtPropRe ? 'CELA_TRIAGEM_ATRIBUIDA' : 'ENTRADA_REGISTADA',
        physicalPlacementStatus: alloc.physicalPlacementStatus,
        ...(opId
          ? {
              operationId: opId,
              lastOperationId: opId,
              processedOperationIds: [opId],
              syncStatus: 'PENDING_SYNC' as const
            }
          : {}),
        triageAllocation: {
          pavilionId: duplicate.pavilionId,
          pavilionName: alloc.pavilionName,
          blockId: duplicate.blockId,
          cellId: duplicate.cellId,
          allocationType: alloc.allocationType,
          physicalPlacementStatus: alloc.physicalPlacementStatus,
          pendingDefinitiveCell: alloc.pendingDefinitiveCell,
          physicalLocationLabel: alloc.physicalLocationLabel,
          updatedAt: nowIso,
          updatedBy: user.profile.fullName
        },
        ...(builtPropRe ? { intakeProperty: builtPropRe } : {}),
        medicalTriage72h: {
          status: 'PENDENTE',
          ...(reentryIntegrityCheck.acuteHealthFlag ? { immediateRequired: true } : {}),
          dueAt: computeSla72hDeadline(nowIso),
          ...(validatedAlerts?.infectiousRisk
            ? {
                isolationRequested: true,
                isolationRequestedReason: 'Sinalização sanitária à entrada',
                isolationRequestedBy: user.profile.fullName
              }
            : {}),
          ...(reAlerts.length > 0 ? { operationalRiskAlerts: reAlerts } : {})
        },
        courtRequestTask: {
          status: 'PENDENTE',
          dueAt15Days: computeSlaDaysDeadline(nowIso, 15),
          dueAt30Days: computeSlaDaysDeadline(nowIso, 30)
        },
        observationConclusionAct: {
          status: 'PENDENTE',
          dueAt30Days: computeSlaDaysDeadline(nowIso, 30)
        },
        stageHistory: [
          {
            stage: 'ENTRADA_REGISTADA',
            timestamp: nowIso,
            actorUid: user.uid,
            actorName: user.profile.fullName,
            actorRole: user.assignments.role,
            detail: `Livro ${livroNumReentry} · PI ${procIndReentry} · ${bbReentry} · ${mod4Reentry}`
          }
        ]
      };

      const reentryAuditId = `evt-reent-${Date.now()}`;
      this.movements.unshift(
        buildUnifiedMovementRecord({
          movementId: `mov-reent-${Date.now()}`,
          inmateId: duplicate.inmateId,
          inmateName: duplicate.profile.fullName,
          matricula: duplicate.profile.matricula,
          provinceId: duplicate.provinceId,
          establishmentId: duplicate.establishmentId,
          type:
            entryReason === 'REVOGACAO_LIBERDADE_CONDICIONAL'
              ? 'REVOGACAO_LIBERDADE_CONDICIONAL'
              : 'REINTERNAMENTO_POS_LIBERTACAO',
          legalBasis: `${entryReason} · ${input.crimeCategory.trim()}`,
          targetProvinceId: duplicate.provinceId,
          targetEstablishmentId: duplicate.establishmentId,
          targetPavilionId: duplicate.pavilionId,
          targetBlockId: duplicate.blockId,
          targetCellId: duplicate.cellId,
          documentNumber: reentryDocRef,
          authorityOrEscort: input.courtName.trim(),
          reserveOriginCell: false,
          timestamp: nowIso,
          operationStatus: 'CONCLUIDA',
          receptionConfirmedAt: nowIso,
          receptionConfirmedByUid: user.uid,
          receptionConfirmedByName: user.profile.fullName,
          auditRefId: reentryAuditId,
          registeredByUid: user.uid,
          registeredByName: user.profile.fullName,
          ...(input.notes?.trim() ? { notes: input.notes.trim() } : {})
        })
      );

      this.admissions.unshift(admission);
      if (opId) {
        this.offlineIdempotencyLocks.set(this.buildOfflineLockKey(user.uid, opId), {
          operationType: 'ADMIT_INMATE',
          uid: user.uid,
          operationId: opId,
          targetId: duplicate.inmateId,
          payloadHash: computedPayloadHash,
          admissionId: admission.admissionId,
          inmateId: duplicate.inmateId,
          createdAt: nowIso
        });
        this.recordOfflinePendingSync({
          operationId: opId,
          operationType: 'ADMIT_INMATE',
          uid: user.uid,
          targetId: duplicate.inmateId,
          admissionId: admission.admissionId,
          inmateId: duplicate.inmateId,
          payloadHash: computedPayloadHash,
          summaryLabel: buildNonPiiOfflineSummaryLabel('ADMIT_INMATE', {
            isReentry: true,
            provinceId: duplicate.provinceId,
            matricula: duplicate.profile.matricula
          }),
          requestPayload: {
            kind: 'ADMIT_INMATE',
            body: {
              operationId: opId,
              isInitialTriage: true,
              inmateId: duplicate.inmateId,
              provinceId: duplicate.provinceId,
              establishmentId: duplicate.establishmentId,
              pavilionId: duplicate.pavilionId,
              blockId: duplicate.blockId,
              cellId: duplicate.cellId,
              reentry: true,
              reentryReason: entryReason,
              identityValidated: input.identityValidated ?? true,
              ...(input.linkedParoleProcessId ? { linkedParoleProcessId: input.linkedParoleProcessId } : {}),
              ...(input.revocationOrderNumber ? { revocationOrderNumber: input.revocationOrderNumber } : {}),
              judicialRecidivismDeclared: Boolean(input.judicialRecidivismDeclared),
              ...(input.judicialRecidivismSentenceRef
                ? { judicialRecidivismSentenceRef: input.judicialRecidivismSentenceRef }
                : {}),
              ...(duplicate.version ? { version: duplicate.version } : {}),
              ...(validatedAlerts ? { healthAlerts: validatedAlerts } : {}),
              integrityCheck: reentryIntegrityCheck,
              ...(builtPropRe ? { intakeProperty: builtPropRe } : {}),
              profile: duplicate.profile,
              admission: duplicate.admission,
              legal: duplicate.legal,
              ...(input.notes?.trim() ? { notes: input.notes.trim() } : {})
            }
          }
        });
      }
      this.healthTriages.unshift(
        buildAutoTriagemEntrada72h({ inmate: duplicate, admission, nowIso })
      );
      this.syncNationalIndexFromInmate(duplicate);
      this.auditLogs.unshift({
        eventId: reentryAuditId,
        timestamp: nowIso,
        userId: user.uid,
        userName: user.profile.fullName,
        userRole: user.assignments.role,
        userScopeProvince: duplicate.provinceId,
        action:
          entryReason === 'REVOGACAO_LIBERDADE_CONDICIONAL'
            ? 'INMATE_PAROLE_REVOCATION_REENTRY'
            : 'INMATE_REENTRY_SAME_FUR',
        targetResource: `pnap/inmates/${duplicate.inmateId}`,
        details: `Ciclo #${newCycle.cycleNumber} [${entryReason}] na mesma FUR (${duplicate.profile.matricula}). Reincidência: ${recidivismStatus}.`,
        ipAddress: '10.0.0.1 (Terminal PNAP)',
        jurisdictionStatus: 'AUTHORIZED'
      });
      this.notify();
      return {
        success: true,
        message: `Ciclo #${newCycle.cycleNumber} (${entryReason}) registado sobre a mesma FUR (${duplicate.profile.matricula}).`,
        inmate: duplicate,
        admission
      };
    }

    const inmateId = `inm-${Date.now()}`;
    const cycleId = `cyc-${Date.now()}`;
    const initLegalStatus: Exclude<LegalStatus, 'EXTINTO'> = input.legalStatus || 'PREVENTIVO';
    const estId = input.establishmentId?.trim() || '';
    if (!estId) {
      return { success: false, message: 'Selecione um estabelecimento prisional configurado para o internamento.' };
    }
    const estList = this.establishments[input.provinceId] || [];
    const targetEstIdx = estList.findIndex((e) => e.establishmentId === estId);
    if (targetEstIdx < 0) {
      return {
        success: false,
        message: 'Estabelecimento não encontrado na estrutura institucional configurada para esta província.'
      };
    }
    const targetEst = estList[targetEstIdx];
    if (targetEst.provisioningStatus && targetEst.provisioningStatus !== 'HOMOLOGATED') {
      return {
        success: false,
        message: `Estabelecimento "${targetEst.name}" encontra-se em rascunho e não foi homologado.`
      };
    }

    const alloc = allocateCellOrProvisional(targetEst, {
      inmateId,
      gender: input.gender,
      legalStatus: initLegalStatus,
      ageYears: ageEval.ageYears,
      isInitialTriage: true,
      allocationType: input.allocationType,
      provisionalLocationLabel: input.provisionalLocationLabel,
      provisionalReason: input.provisionalReason,
      preferredPavilionId: input.pavilionId,
      preferredBlockId: input.blockId,
      preferredCellId: input.cellId,
      blockIfAlreadyOccupyingAnyCell: true
    });
    if (!alloc.ok) {
      return { success: false, message: alloc.message };
    }

    const pavId = alloc.pavilionId;
    const blkId = alloc.blockId;
    const celId = alloc.cellId;
    const admDate = input.admissionDate?.trim() || nowIso.split('T')[0];
    const mandateNum = input.mandateNumber?.trim() || '';
    const sentYears = Math.max(0, Number(input.totalSentenceYears) || 0);
    const sentMonths = Math.max(0, Number(input.totalSentenceMonths) || 0);
    const isPenalPending =
      input.penalClassificationStatus === 'PENDENTE_DE_DOCUMENTACAO' ||
      (!isMeaningfulText(input.crimeCategory) && !isMeaningfulText(input.penalCodeArticle));
    const penalClassStatus: PenalClassificationStatus = isPenalPending
      ? 'PENDENTE_DE_DOCUMENTACAO'
      : 'CLASSIFICADA_CPA';
    const resolvedCrimeCat = isPenalPending
      ? 'Pendente de documentação'
      : input.crimeCategory.trim();
    const penalArticle = isPenalPending
      ? ''
      : input.penalCodeArticle?.trim() || '';

    const isConvictedFirst = input.intakeFraming === 'CONDENADO_EXECUCAO_PENA';
    const docRefFirst =
      input.supportingDocumentNumber?.trim() ||
      input.executionOrderNumber?.trim() ||
      input.sentenceAcordaoNumber?.trim() ||
      mandateNum;

    const firstLivro = generateLivroEntradaNumber(input.provinceId);
    const firstPI = generateProcessoIndividualNumber(input.provinceId);
    const firstBB = generateBoletimBiograficoNumber(input.provinceId);
    const firstMod4 = generateModelo4Number(input.provinceId);
    const isDetainedFirst =
      initLegalStatus === 'PREVENTIVO' ||
      initLegalStatus === 'RECORRENTE' ||
      input.detentionCategory === 'DETIDO_PREVENTIVO';
    const firstMod4A = isDetainedFirst ? generateModelo4ANumber(input.provinceId) : undefined;
    const firstMilestones = !isDetainedFirst
      ? computeSentenceMilestones(
          input.sentenceCountStartDate || admDate,
          sentYears,
          sentMonths
        )
      : null;
    const firstForeigner = isForeignNationality(input.nationality || 'Angolana');
    const rawIntStatus = input.integrityCheck?.integrityStatus;
    const resolvedIntegrityStatus: PhysicalIntegrityStatus =
      rawIntStatus === 'COM_FERIMENTOS' ||
      rawIntStatus === 'SEM_FERIMENTOS_VISIVEIS' ||
      rawIntStatus === 'NAO_AVALIADO'
        ? rawIntStatus
        : input.integrityCheck?.hasVisibleInjuries === true
        ? 'COM_FERIMENTOS'
        : input.integrityCheck?.hasVisibleInjuries === false
        ? 'SEM_FERIMENTOS_VISIVEIS'
        : 'NAO_AVALIADO';
    const hasInjuries = resolvedIntegrityStatus === 'COM_FERIMENTOS';

    const endorseApplicable = isWarrantEndorsementApplicable(normModality);
    const rawEndorseStatus = input.integrityCheck?.warrantEndorsementStatus;
    const resolvedEndorseStatus: WarrantEndorsementStatus = !endorseApplicable
      ? 'NAO_APLICAVEL'
      : rawEndorseStatus === 'AVERBADO' || rawEndorseStatus === 'PENDENTE'
      ? rawEndorseStatus
      : input.integrityCheck?.warrantReverseEndorsed === true
      ? 'AVERBADO'
      : 'PENDENTE';

    const firstIntegrityCheck: AdmissionPhysicalIntegrityCheck = {
      integrityStatus: resolvedIntegrityStatus,
      hasVisibleInjuries: hasInjuries,
      ...(input.integrityCheck?.medicalOriginCertificateNumber?.trim()
        ? {
            medicalOriginCertificateNumber: input.integrityCheck.medicalOriginCertificateNumber.trim(),
            medicalOriginCertificateAttached: Boolean(
              input.integrityCheck.medicalOriginCertificateAttached ?? true
            )
          }
        : {}),
      acuteHealthFlag: Boolean(hasInjuries || input.integrityCheck?.acuteHealthFlag),
      ...(input.integrityCheck?.integrityNotes?.trim()
        ? { integrityNotes: input.integrityCheck.integrityNotes.trim() }
        : {}),
      ...(input.integrityCheck?.escortingOfficerName?.trim()
        ? { escortingOfficerName: input.integrityCheck.escortingOfficerName.trim() }
        : {}),
      ...(input.integrityCheck?.escortingOfficerRank?.trim()
        ? { escortingOfficerRank: input.integrityCheck.escortingOfficerRank.trim() }
        : {}),
      ...(input.integrityCheck?.escortingOfficerOrgan?.trim()
        ? { escortingOfficerOrgan: input.integrityCheck.escortingOfficerOrgan.trim() }
        : {}),
      ...(input.integrityCheck?.originEntity?.trim()
        ? { originEntity: input.integrityCheck.originEntity.trim() }
        : {}),
      ...(input.integrityCheck?.portariaDocumentType?.trim()
        ? { portariaDocumentType: input.integrityCheck.portariaDocumentType.trim() }
        : {}),
      ...(input.integrityCheck?.portariaDocumentNumber?.trim()
        ? { portariaDocumentNumber: input.integrityCheck.portariaDocumentNumber.trim() }
        : {}),
      warrantEndorsementStatus: resolvedEndorseStatus,
      warrantReverseEndorsed: resolvedEndorseStatus === 'AVERBADO',
      checkedAt: nowIso,
      checkedByUid: user.uid,
      checkedByName: user.profile.fullName
    };

    const resolvedFiliationStatus: Extract<AdministrativeFieldStatus, 'PREENCHIDO' | 'NAO_DECLARADO' | 'DESCONHECIDO'> =
      isMeaningfulText(input.fatherName) || isMeaningfulText(input.motherName)
        ? 'PREENCHIDO'
        : input.filiationStatus || 'NAO_DECLARADO';
    const resolvedResidenceStatus: Extract<AdministrativeFieldStatus, 'PREENCHIDO' | 'NAO_DECLARADO' | 'DESCONHECIDO' | 'SEM_MORADA_FIXA'> =
      isMeaningfulText(input.neighborhood) || isMeaningfulText(input.residenceAddress)
        ? 'PREENCHIDO'
        : input.residenceStatus || 'NAO_DECLARADO';
    const resolvedContactStatus: Extract<AdministrativeFieldStatus, 'PREENCHIDO' | 'NAO_DECLARADO' | 'DESCONHECIDO' | 'SEM_CONTACTO'> =
      isMeaningfulText(input.emergencyContact?.name) && isMeaningfulText(input.emergencyContact?.phone)
        ? 'PREENCHIDO'
        : input.contactStatus || 'NAO_DECLARADO';

    const urgentComms: UrgentCommunicationRecord[] = [];
    const pendingDocs: AdmissionPendencyItem[] = [];
    if (hasInjuries) {
      urgentComms.push(
        buildUrgentCommunicationRecord({
          communicationId: `comm-${Date.now()}-inj`,
          trigger: 'COM_FERIMENTOS',
          modality: normModality,
          summary: `Entrada registada COM_FERIMENTOS para ${input.fullName.trim()} (${input.matricula.trim()}). Assistência clínica imediata acionada.`,
          actor: { uid: user.uid, fullName: user.profile.fullName, role: user.assignments.role },
          nowIso,
          courtName: input.courtName,
          originEntity: input.integrityCheck?.originEntity
        })
      );
    } else if (resolvedIntegrityStatus === 'NAO_AVALIADO') {
      pendingDocs.push({
        pendencyId: `pend-${Date.now()}-int`,
        category: 'INTEGRIDADE_AVALIACAO',
        status: 'ABERTA',
        title: 'Avaliação de Integridade Física Pendente',
        description: 'Avaliação de integridade física na entrada não realizada (NAO_AVALIADO).',
        blockingHomologation: false,
        openedAt: nowIso,
        openedByUid: user.uid,
        openedByName: user.profile.fullName,
        openedByRole: user.assignments.role
      });
    }
    if (titleVal.resolvedTitleStatus !== 'VALIDO') {
      if (titleVal.requiresUrgentCommunication) {
        urgentComms.push(
          buildUrgentCommunicationRecord({
            communicationId: `comm-${Date.now()}-tit`,
            trigger: 'TITULO_IRREGULAR',
            modality: normModality,
            summary: `Título legitimador em revisão (${titleVal.resolvedTitleStatus}) para ${input.fullName.trim()}.`,
            actor: { uid: user.uid, fullName: user.profile.fullName, role: user.assignments.role },
            nowIso,
            courtName: input.courtName,
            originEntity: input.integrityCheck?.originEntity
          })
        );
      }
      pendingDocs.push({
        pendencyId: `pend-${Date.now()}-tit`,
        category: 'TITULO_LEGITIMADOR',
        status: 'ABERTA',
        title: 'Regularização de Título Legitimador',
        description: `Título legitimador (${titleVal.resolvedTitleStatus}).`,
        blockingHomologation: titleVal.resolvedTitleStatus === 'IRREGULAR_EM_REVISAO',
        openedAt: nowIso,
        openedByUid: user.uid,
        openedByName: user.profile.fullName,
        openedByRole: user.assignments.role
      });
    }
    if (penalClassStatus === 'PENDENTE_DE_DOCUMENTACAO') {
      pendingDocs.push({
        pendencyId: `pend-${Date.now()}-cpa`,
        category: 'DOCUMENTACAO_PENAL',
        status: 'ABERTA',
        title: 'Classificação Penal CPA Pendente',
        description: 'Classificação penal CPA pendente de documentação (Decreto Executivo n.º 272/16, art. 7.º).',
        blockingHomologation: false,
        openedAt: nowIso,
        openedByUid: user.uid,
        openedByName: user.profile.fullName,
        openedByRole: user.assignments.role
      });
    }
    if (docType === 'SEM_DOCUMENTO') {
      pendingDocs.push({
        pendencyId: `pend-${Date.now()}-id`,
        category: 'IDENTIFICACAO',
        status: 'ABERTA',
        title: 'Identificação Documental Pendente',
        description: `Identidade sem documento oficial (${input.noDocumentReason?.trim()}).`,
        blockingHomologation: false,
        openedAt: nowIso,
        openedByUid: user.uid,
        openedByName: user.profile.fullName,
        openedByRole: user.assignments.role
      });
    }
    if (ageEval.ageVerificationStatus === 'DESCONHECIDA') {
      pendingDocs.push({
        pendencyId: `pend-${Date.now()}-age`,
        category: 'IDADE_APURAMENTO',
        status: 'ABERTA',
        title: 'Apuramento Documental de Idade',
        description: 'Idade à entrada não confirmada documentalmente (DESCONHECIDA).',
        blockingHomologation: false,
        openedAt: nowIso,
        openedByUid: user.uid,
        openedByName: user.profile.fullName,
        openedByRole: user.assignments.role
      });
    }
    if (validatedAlerts?.confidentialityAckStatus === 'PENDENTE') {
      pendingDocs.push({
        pendencyId: `pend-${Date.now()}-sig`,
        category: 'SIGILO_CLINICO',
        status: 'ABERTA',
        title: 'Confirmação de Sigilo Clínico',
        description: 'Termo operacional de sigilo clínico pendente de confirmação.',
        blockingHomologation: false,
        openedAt: nowIso,
        openedByUid: user.uid,
        openedByName: user.profile.fullName,
        openedByRole: user.assignments.role
      });
    }
    if (resolvedEndorseStatus === 'PENDENTE') {
      pendingDocs.push({
        pendencyId: `pend-${Date.now()}-end`,
        category: 'AVERBAMENTO_MANDADO',
        status: 'ABERTA',
        title: 'Averbamento de Portaria Pendente',
        description: 'Averbamento do recibo de entrega no mandado pendente.',
        blockingHomologation: false,
        openedAt: nowIso,
        openedByUid: user.uid,
        openedByName: user.profile.fullName,
        openedByRole: user.assignments.role
      });
    }
    if (resolvedFiliationStatus !== 'PREENCHIDO') {
      pendingDocs.push({
        pendencyId: `pend-${Date.now()}-fil`,
        category: 'ADMINISTRATIVO_FILIACAO',
        status: 'ABERTA',
        title: 'Filiação Pendente',
        description: `Filiação em estado ${resolvedFiliationStatus}.`,
        blockingHomologation: false,
        openedAt: nowIso,
        openedByUid: user.uid,
        openedByName: user.profile.fullName,
        openedByRole: user.assignments.role
      });
    }
    if (resolvedResidenceStatus !== 'PREENCHIDO') {
      pendingDocs.push({
        pendencyId: `pend-${Date.now()}-mor`,
        category: 'ADMINISTRATIVO_MORADA',
        status: 'ABERTA',
        title: 'Morada / Residência Pendente',
        description: `Morada em estado ${resolvedResidenceStatus}.`,
        blockingHomologation: false,
        openedAt: nowIso,
        openedByUid: user.uid,
        openedByName: user.profile.fullName,
        openedByRole: user.assignments.role
      });
    }
    if (resolvedContactStatus !== 'PREENCHIDO') {
      pendingDocs.push({
        pendencyId: `pend-${Date.now()}-cnt`,
        category: 'ADMINISTRATIVO_CONTACTO',
        status: 'ABERTA',
        title: 'Contacto Familiar Pendente',
        description: `Contacto familiar/emergência em estado ${resolvedContactStatus}.`,
        blockingHomologation: false,
        openedAt: nowIso,
        openedByUid: user.uid,
        openedByName: user.profile.fullName,
        openedByRole: user.assignments.role
      });
    }
    if (alloc.physicalPlacementStatus !== 'DEFINITIVA') {
      pendingDocs.push({
        pendencyId: `pend-${Date.now()}-aloc`,
        category: 'ALOCACAO_DEFINITIVA',
        status: 'ABERTA',
        title: 'Afetação Definitiva Pendente',
        description: `Recluso em colocação física ${alloc.physicalPlacementStatus} aguardando afetação definitiva.`,
        blockingHomologation: false,
        openedAt: nowIso,
        openedByUid: user.uid,
        openedByName: user.profile.fullName,
        openedByRole: user.assignments.role
      });
    }

    const inmate: Inmate = {
      inmateId,
      provinceId: input.provinceId,
      establishmentId: estId,
      pavilionId: pavId,
      blockId: blkId,
      cellId: celId,
      currentStatus: 'ATIVO',
      custodyState: 'ATIVO_NA_UNIDADE',
      physicalPlacementStatus: alloc.physicalPlacementStatus,
      activeProcessesCount: 1,
      consolidatedLegalStatus: initLegalStatus,
      reentryCount: 0,
      judicialRecidivismStatus: 'PRIMARIO',
      isTerminalClosure: false,
      ...(pendingDocs.length > 0 ? { pendingDocumentations: pendingDocs } : {}),
      ...(urgentComms.length > 0 ? { urgentCommunications: urgentComms } : {}),
      admissionCycles: [
        {
          cycleId,
          cycleNumber: 1,
          entryReason: 'PRIMEIRA_ADMISSAO',
          entryDate: admDate,
          provinceId: input.provinceId,
          establishmentId: estId,
          processNumbers: [input.processNumber.trim()],
          judicialRecidivismDeclared: false,
          ...(input.notes?.trim() ? { notes: input.notes.trim() } : {}),
          status: 'ATIVO',
          registeredBy: user.profile.fullName
        }
      ],
      version: 1,
      profile: {
        inmateId,
        fullName: input.fullName.trim(),
        ...(input.alias?.trim() ? { alias: input.alias.trim() } : {}),
        ...(input.otherKnownNames?.length ? { otherKnownNames: input.otherKnownNames } : {}),
        matricula: input.matricula.trim(),
        biNumber: docType === 'BI' ? rawDocNum : '',
        idDocumentType: docType,
        ...(rawDocNum ? { idDocumentNumber: rawDocNum } : {}),
        ...(input.idDocumentValidity?.trim() ? { idDocumentValidity: input.idDocumentValidity.trim() } : {}),
        ...(docType === 'SEM_DOCUMENTO' && input.noDocumentReason?.trim()
          ? { noDocumentReason: input.noDocumentReason.trim() }
          : {}),
        ...(docType === 'SEM_DOCUMENTO' && input.provisionalVerificationMethod?.trim()
          ? { provisionalVerificationMethod: input.provisionalVerificationMethod.trim() }
          : {}),
        dateOfBirth: input.dateOfBirth?.trim() || '',
        ...(ageEval.ageYears !== null ? { ageYearsAtEntry: ageEval.ageYears } : {}),
        ageVerificationStatus: ageEval.ageVerificationStatus,
        menor18: ageEval.menor18,
        gender: input.gender,
        nationality: input.nationality?.trim() || 'Angolana',
        ...(firstForeigner ? { isForeigner: true } : {}),
        ...(input.consularNotificationSent !== undefined
          ? { consularNotificationSent: input.consularNotificationSent }
          : {}),
        ...(input.consularMissionName?.trim()
          ? { consularMissionName: input.consularMissionName.trim() }
          : {}),
        ...(input.maritalStatus ? { maritalStatus: input.maritalStatus } : {}),
        ...(input.profession?.trim() ? { profession: input.profession.trim() } : {}),
        ...(input.educationLevel ? { educationLevel: input.educationLevel } : {}),
        provinceOfOrigin:
          input.provinceOfOrigin?.trim() ||
          PROVINCES_DATA[input.provinceId]?.name ||
          input.provinceId,
        ...(input.birthMunicipality?.trim() ? { birthMunicipality: input.birthMunicipality.trim() } : {}),
        ...(input.birthCommune?.trim() ? { birthCommune: input.birthCommune.trim() } : {}),
        ...(input.birthCountryOrDetail?.trim() ? { birthCountryOrDetail: input.birthCountryOrDetail.trim() } : {}),
        fatherName: isMeaningfulText(input.fatherName) ? input.fatherName!.trim() : '',
        motherName: isMeaningfulText(input.motherName) ? input.motherName!.trim() : '',
        filiationStatus: resolvedFiliationStatus,
        neighborhood: isMeaningfulText(input.neighborhood) ? input.neighborhood!.trim() : '',
        ...(input.residenceProvince?.trim() ? { residenceProvince: input.residenceProvince.trim() } : {}),
        ...(input.residenceMunicipality?.trim() ? { residenceMunicipality: input.residenceMunicipality.trim() } : {}),
        ...(input.residenceCommune?.trim() ? { residenceCommune: input.residenceCommune.trim() } : {}),
        ...(input.residenceAddress?.trim() ? { residenceAddress: input.residenceAddress.trim() } : {}),
        residenceStatus: resolvedResidenceStatus,
        ...(input.residenceUnavailableReason?.trim()
          ? { residenceUnavailableReason: input.residenceUnavailableReason.trim() }
          : {}),
        photoUrl: input.photoUrl?.trim() || buildInlineInmateAvatar(input.fullName),
        ...(input.leftProfilePhotoUrl ? { leftProfilePhotoUrl: input.leftProfilePhotoUrl } : {}),
        ...(input.rightProfilePhotoUrl ? { rightProfilePhotoUrl: input.rightProfilePhotoUrl } : {}),
        ...(input.distinguishingMarksPhotoUrl
          ? { distinguishingMarksPhotoUrl: input.distinguishingMarksPhotoUrl }
          : {}),
        fingerprintCaptured: Boolean(
          input.fingerprintCaptured || input.intakeProperty?.fingerprintCaptured
        ),
        ...(input.distinguishingMarks?.trim()
          ? { distinguishingMarks: input.distinguishingMarks.trim() }
          : {}),
        ...(input.heightCm ? { heightCm: Number(input.heightCm) } : {}),
        ...(input.buildType?.trim() ? { buildType: input.buildType.trim() } : {}),
        ...(input.eyeColor?.trim() ? { eyeColor: input.eyeColor.trim() } : {}),
        ...(input.hairColor?.trim() ? { hairColor: input.hairColor.trim() } : {}),
        ...(input.criminalRecordRequested !== undefined
          ? { criminalRecordRequested: input.criminalRecordRequested }
          : {}),
        emergencyContact: {
          name: isMeaningfulText(input.emergencyContact?.name)
            ? input.emergencyContact!.name.trim()
            : '',
          phone: input.emergencyContact?.phone?.trim() || '',
          relationship: input.emergencyContact?.relationship?.trim() || ''
        },
        contactStatus: resolvedContactStatus,
        ...(input.contactUnavailableReason?.trim()
          ? { contactUnavailableReason: input.contactUnavailableReason.trim() }
          : {}),
        ...(input.secondaryEmergencyContact?.name?.trim()
          ? { secondaryEmergencyContact: input.secondaryEmergencyContact }
          : {}),
        ...(input.identityVerification ? { identityVerification: input.identityVerification } : {})
      },
      admission: {
        admissionId: `adm-${Date.now()}`,
        livroEntradaNumber: firstLivro,
        processoIndividualNumber: firstPI,
        boletimBiograficoNumber: firstBB,
        modelo4Number: firstMod4,
        ...(firstMod4A ? { modelo4ANumber: firstMod4A } : {}),
        admissionModality: normModality,
        titleValidationStatus: titleVal.resolvedTitleStatus,
        penalClassificationStatus: penalClassStatus,
        ...(input.mandateIssueDate ? { mandateIssueDate: input.mandateIssueDate } : {}),
        ...(input.warrantIssuerType ? { warrantIssuerType: input.warrantIssuerType } : {}),
        ...(input.disposalAuthority?.trim() ? { disposalAuthority: input.disposalAuthority.trim() } : {}),
        ...(input.detentionCategory ? { detentionCategory: input.detentionCategory } : {}),
        ...(input.crimeFamily ? { crimeFamily: input.crimeFamily } : {}),
        ...(input.sentenceCountStartDate ? { sentenceCountStartDate: input.sentenceCountStartDate } : {}),
        ...(input.preventiveDetentionDeadline
          ? { preventiveDetentionDeadline: input.preventiveDetentionDeadline }
          : {}),
        ...(input.legalPresentationDeadline
          ? { legalPresentationDeadline: input.legalPresentationDeadline }
          : {}),
        ...(firstMilestones
          ? {
              penaltyQuarterDate: firstMilestones.quarterDate,
              penaltyHalfDate: firstMilestones.halfDate
            }
          : {}),
        ...(input.familyNotifiedBy ? { familyNotifiedBy: input.familyNotifiedBy } : {}),
        admissionDate: admDate,
        courtName: input.courtName.trim(),
        processNumber: input.processNumber.trim(),
        mandateNumber: docRefFirst,
        ...(input.intakeFraming ? { intakeFraming: input.intakeFraming } : {}),
        ...(input.preventiveBasis ? { preventiveBasis: input.preventiveBasis } : {}),
        ...(input.supportingDocumentType ? { supportingDocumentType: input.supportingDocumentType } : {}),
        ...(docRefFirst ? { supportingDocumentNumber: docRefFirst } : {}),
        ...(input.executionOrderNumber?.trim() ? { executionOrderNumber: input.executionOrderNumber.trim() } : {}),
        ...(input.sentenceAcordaoNumber?.trim() ? { sentenceAcordaoNumber: input.sentenceAcordaoNumber.trim() } : {}),
        ...(input.sentenceDate?.trim() ? { sentenceDate: input.sentenceDate.trim() } : {}),
        ...(input.transitDate?.trim() ? { transitDate: input.transitDate.trim() } : {}),
        ...(input.executingCourtName?.trim() ? { executingCourtName: input.executingCourtName.trim() } : {}),
        ...(input.penalRegime ? { penalRegime: input.penalRegime } : {}),
        custodyReason:
          input.custodyReason?.trim() ||
          (isConvictedFirst
            ? `Execução de Pena · Sentença/Acórdão ${input.sentenceAcordaoNumber || docRefFirst} (${resolvedCrimeCat})`
            : resolvedCrimeCat),
        initialPavilionId: pavId,
        allocationType: alloc.allocationType,
        physicalPlacementStatus: alloc.physicalPlacementStatus,
        pendingDefinitiveCell: alloc.pendingDefinitiveCell,
        physicalLocationLabel: alloc.physicalLocationLabel,
        ...(alloc.provisionalLocationLabel
          ? { provisionalLocationLabel: alloc.provisionalLocationLabel }
          : {}),
        ...(alloc.provisionalReason ? { provisionalReason: alloc.provisionalReason } : {}),
        triageStartedAt: nowIso,
        triageSlaDueAt: new Date(Date.now() + TRIAGE_SLA_DAYS * 86400000).toISOString(),
        allocationHistory: [
          {
            allocationId: `alloc-init-${inmateId}`,
            inmateId,
            admissionId: `adm-${Date.now()}`,
            movInternaTipo: 'ALOCACAO_INICIAL_TRIAGEM',
            pavilionId: pavId,
            pavilionName: alloc.pavilionName,
            blockId: blkId,
            cellId: celId,
            cellCode: alloc.cellCode,
            regime: normalizePrisonRegime(input.penalRegime),
            startedAt: nowIso,
            reason: 'Alocação inicial de admissão (Triagem 30d)',
            documentNumber: docRefFirst,
            authorizedByUid: user.uid,
            authorizedByName: user.profile.fullName
          }
        ],
        intakeOfficer: user.profile.fullName
      },
      legal: {
        legalStatus: initLegalStatus,
        crimeCategory: resolvedCrimeCat,
        penalCodeArticle: penalArticle,
        penalClassificationStatus: penalClassStatus,
        titleValidationStatus: titleVal.resolvedTitleStatus,
        totalSentenceYears: sentYears,
        totalSentenceMonths: sentYears * 12 + sentMonths,
        timeServedMonths: 0,
        remissionEarnedMonths: 0,
        eligibleParoleDate: '',
        endOfSentenceDate: firstMilestones?.endOfSentenceDate || ''
      },
      ...(validatedAlerts ? { healthAlerts: validatedAlerts } : {}),
      health: {
        bloodType: 'N/D',
        chronicDiseases: [],
        allergies: validatedAlerts?.allergyFlags || [],
        dailyMedication: [],
        mentalHealthStatus: '[SIGILO CLÍNICO — AGUARDA TRIAGEM HEALTH_SPECIALIST]',
        lastMedicalCheckup: admDate,
        dietaryRestrictions: validatedAlerts?.dietFlags?.join(', ') || 'Comum'
      },
      rehabilitation: {
        educationLevel: input.educationLevel || 'Em avaliação',
        coursesEnrolled: [],
        meritPoints: 50,
        conductClassification: 'BOM',
        riskLevel: validatedAlerts?.suicideRisk ? 'ALTO' : 'MEDIO'
      },
      incidents: [],
      disciplinary: { infractionsCount: 0, sanctionHistory: [] },
      postInstitutional: {
        reintegrationPlanStatus: 'EM_ANALISE',
        familyShelterConfirmed: Boolean(input.emergencyContact?.name?.trim()),
        vocationalRecommendation: 'Avaliação inicial'
      },
      documents: [
        {
          documentId: `doc-adm-${Date.now()}`,
          title: isConvictedFirst
            ? `Sentença/Execução ${docRefFirst} · ${input.processNumber.trim()}`
            : `Mandado Preventivo ${docRefFirst} · ${input.processNumber.trim()}`,
          type: isConvictedFirst ? 'CERTIDAO_SENTENCA' : 'GUIA_CONDUCAO',
          uploadDate: admDate,
          fileSize: 'Digital (PNAP)'
        }
      ],
      visitors: [],
      visits: [],
      updatedAt: nowIso,
      updatedBy: user.profile.fullName
    };

    // Atualiza ocupação física e estatísticas reais no estabelecimento validado
    estList[targetEstIdx] = alloc.updatedEst;

    this.judicialProcessesByInmate[inmateId] = [
      {
        processId: `proc-${Date.now()}`,
        inmateId,
        provinceId: inmate.provinceId,
        establishmentId: inmate.establishmentId,
        processNumber: inmate.admission.processNumber,
        courtName: inmate.admission.courtName,
        crimeCategory: inmate.legal.crimeCategory,
        penalCodeArticle: inmate.legal.penalCodeArticle,
        legalStatus: initLegalStatus,
        ...(input.penalRegime ? { regime: input.penalRegime } : {}),
        ...(input.sentenceAcordaoNumber?.trim()
          ? { sentenceAcordaoNumber: input.sentenceAcordaoNumber.trim() }
          : {}),
        ...(input.sentenceDate?.trim() ? { sentenceDate: input.sentenceDate.trim() } : {}),
        ...(input.transitDate?.trim() ? { transitDate: input.transitDate.trim() } : {}),
        totalSentenceYears: sentYears,
        totalSentenceMonths: sentYears * 12 + sentMonths,
        startDate: admDate,
        isActive: true,
        cycleId,
        updatedAt: nowIso,
        updatedBy: user.profile.fullName
      }
    ];

    const hasInlinePropFirst = Boolean(
      input.intakeProperty &&
        (input.intakeProperty.biometricsCaptured ||
          input.intakeProperty.fingerprintCaptured ||
          input.intakeProperty.clothingItems?.trim() ||
          input.intakeProperty.personalObjects?.trim() ||
          Number(input.intakeProperty.cashAoa || 0) > 0)
    );
    const builtPropFirst: AdmissionIntakeProperty | undefined = hasInlinePropFirst
      ? {
          receiptNumber:
            input.intakeProperty?.receiptNumber?.trim() ||
            generateEspolioReceiptNumber(inmate.provinceId),
          uniformAutoNumber: generateUniformAutoNumber(inmate.provinceId),
          modelo12_17Number: generateModelo12_17Number(inmate.provinceId),
          clothingItems: input.intakeProperty?.clothingItems?.trim() || 'Vestuário padrão',
          personalObjects: input.intakeProperty?.personalObjects?.trim() || 'Nenhum',
          mobilePhones: input.intakeProperty?.mobilePhones?.trim() || 'Nenhum',
          cashAoa: Math.max(0, Number(input.intakeProperty?.cashAoa) || 0),
          signedByInmate: Boolean(input.intakeProperty?.signedByInmate ?? true),
          internalIdCardNumber:
            input.intakeProperty?.internalIdCardNumber?.trim() ||
            generateInternalIdCardNumber(inmate.provinceId),
          biometricsCaptured: Boolean(
            input.intakeProperty?.biometricsCaptured || inmate.profile.fingerprintCaptured
          ),
          leftProfileCaptured: Boolean(
            input.intakeProperty?.leftProfileCaptured || inmate.profile.leftProfilePhotoUrl
          ),
          rightProfileCaptured: Boolean(
            input.intakeProperty?.rightProfileCaptured || inmate.profile.rightProfilePhotoUrl
          ),
          fingerprintCaptured: Boolean(
            input.intakeProperty?.fingerprintCaptured || inmate.profile.fingerprintCaptured
          ),
          ...(input.intakeProperty?.distinguishingMarks?.trim() ||
          inmate.profile.distinguishingMarks?.trim()
            ? {
                distinguishingMarks:
                  input.intakeProperty?.distinguishingMarks?.trim() ||
                  inmate.profile.distinguishingMarks?.trim()
              }
            : {}),
          collectedAt: nowIso,
          collectedByUid: user.uid,
          collectedByName: user.profile.fullName
        }
      : undefined;

    const firstAlerts: string[] = [];
    if (validatedAlerts?.suicideRisk) firstAlerts.push('Vigilância Anti-Autoagressão');
    if (validatedAlerts?.infectiousRisk) firstAlerts.push('Isolamento Sanitário Preventivo');
    if (validatedAlerts?.mobilityRestricted) firstAlerts.push('Acessibilidade / Piso Térreo');
    if (firstIntegrityCheck.hasVisibleInjuries) {
      firstAlerts.push('Lesões à Entrada · Triagem Médica Imediata');
    }

    const admission: AdmissionRecord = {
      admissionId: inmate.admission.admissionId,
      inmateId,
      fullName: inmate.profile.fullName,
      matricula: inmate.profile.matricula,
      provinceId: inmate.provinceId,
      establishmentId: inmate.establishmentId,
      courtName: inmate.admission.courtName,
      crime: inmate.legal.crimeCategory,
      timestamp: nowIso,
      registeredBy: user.profile.fullName,
      livroEntradaNumber: inmate.admission.livroEntradaNumber,
      processoIndividualNumber: inmate.admission.processoIndividualNumber,
      boletimBiograficoNumber: firstBB,
      modelo4Number: firstMod4,
      ...(firstMod4A ? { modelo4ANumber: firstMod4A } : {}),
      admissionModality: inmate.admission.admissionModality || 'MANDADO_JUDICIAL_MP',
      titleValidationStatus: titleVal.resolvedTitleStatus,
      penalClassificationStatus: penalClassStatus,
      physicalPlacementStatus: alloc.physicalPlacementStatus,
      ...(urgentComms.length > 0 ? { urgentCommunications: urgentComms } : {}),
      ...(pendingDocs.length > 0 ? { pendingDocumentations: pendingDocs } : {}),
      ...(inmate.admission.warrantIssuerType
        ? { warrantIssuerType: inmate.admission.warrantIssuerType }
        : {}),
      ...(inmate.admission.disposalAuthority
        ? { disposalAuthority: inmate.admission.disposalAuthority }
        : {}),
      mandateNumber: docRefFirst,
      ...(inmate.admission.mandateIssueDate
        ? { mandateIssueDate: inmate.admission.mandateIssueDate }
        : {}),
      processNumber: inmate.admission.processNumber,
      ...(inmate.admission.crimeFamily ? { crimeFamily: inmate.admission.crimeFamily } : {}),
      legalStatusAtEntry: inmate.legal.legalStatus,
      ...(inmate.admission.detentionCategory
        ? { detentionCategory: inmate.admission.detentionCategory }
        : {}),
      ...(firstMilestones
        ? {
            penaltyQuarterDate: firstMilestones.quarterDate,
            penaltyHalfDate: firstMilestones.halfDate,
            endOfSentenceDate: firstMilestones.endOfSentenceDate
          }
        : {}),
      inmateGender: inmate.profile.gender,
      ...(inmate.profile.idDocumentType ? { idDocumentType: inmate.profile.idDocumentType } : {}),
      ...(inmate.profile.idDocumentNumber ? { idDocumentNumber: inmate.profile.idDocumentNumber } : {}),
      ...(inmate.profile.biNumber ? { biNumber: inmate.profile.biNumber } : {}),
      ...(inmate.profile.dateOfBirth ? { inmateDateOfBirth: inmate.profile.dateOfBirth } : {}),
      ...(ageEval.ageYears !== null ? { inmateAgeAtEntry: ageEval.ageYears } : {}),
      ageVerificationStatus: ageEval.ageVerificationStatus,
      menor18: ageEval.menor18,
      nationality: inmate.profile.nationality,
      isForeigner: firstForeigner,
      ...(inmate.profile.consularNotificationSent !== undefined
        ? { consularNotificationSent: inmate.profile.consularNotificationSent }
        : {}),
      ...(inmate.profile.consularMissionName
        ? { consularMissionName: inmate.profile.consularMissionName }
        : {}),
      ...(inmate.admission.familyNotifiedBy
        ? { familyNotifiedBy: inmate.admission.familyNotifiedBy }
        : {}),
      ...(inmate.profile.emergencyContact?.name
        ? {
            familyContactSummary: `${inmate.profile.emergencyContact.name} (${inmate.profile.emergencyContact.relationship}) · ${inmate.profile.emergencyContact.phone}`
          }
        : {}),
      integrityCheck: firstIntegrityCheck,
      stage: builtPropFirst ? 'CELA_TRIAGEM_ATRIBUIDA' : 'ENTRADA_REGISTADA',
      ...(opId
        ? {
            operationId: opId,
            lastOperationId: opId,
            processedOperationIds: [opId],
            syncStatus: 'PENDING_SYNC' as const
          }
        : {}),
      triageAllocation: {
        pavilionId: pavId,
        pavilionName: alloc.pavilionName,
        blockId: blkId,
        cellId: celId,
        allocationType: alloc.allocationType,
        physicalPlacementStatus: alloc.physicalPlacementStatus,
        pendingDefinitiveCell: alloc.pendingDefinitiveCell,
        physicalLocationLabel: alloc.physicalLocationLabel,
        updatedAt: nowIso,
        updatedBy: user.profile.fullName
      },
      ...(builtPropFirst ? { intakeProperty: builtPropFirst } : {}),
      medicalTriage72h: {
        status: 'PENDENTE',
        ...(firstIntegrityCheck.acuteHealthFlag ? { immediateRequired: true } : {}),
        dueAt: computeSla72hDeadline(nowIso),
        ...(validatedAlerts?.infectiousRisk
          ? {
              isolationRequested: true,
              isolationRequestedReason: 'Sinalização sanitária à entrada',
              isolationRequestedBy: user.profile.fullName
            }
          : {}),
        ...(firstAlerts.length > 0 ? { operationalRiskAlerts: firstAlerts } : {})
      },
      courtRequestTask: {
        status: 'PENDENTE',
        dueAt15Days: computeSlaDaysDeadline(nowIso, 15),
        dueAt30Days: computeSlaDaysDeadline(nowIso, 30)
      },
      observationConclusionAct: {
        status: 'PENDENTE',
        dueAt30Days: computeSlaDaysDeadline(nowIso, 30)
      },
      stageHistory: [
        {
          stage: 'ENTRADA_REGISTADA',
          timestamp: nowIso,
          actorUid: user.uid,
          actorName: user.profile.fullName,
          actorRole: user.assignments.role,
          detail: `Livro ${inmate.admission.livroEntradaNumber} · PI ${inmate.admission.processoIndividualNumber} · ${firstBB} · ${firstMod4}`
        },
        ...(builtPropFirst
          ? [
              {
                stage: 'BIOMETRIA_ESPOLIO_OK' as const,
                timestamp: nowIso,
                actorUid: user.uid,
                actorName: user.profile.fullName,
                actorRole: user.assignments.role,
                detail: `Talão ${builtPropFirst.receiptNumber} · Cartão ${builtPropFirst.internalIdCardNumber}`
              },
              {
                stage: 'CELA_TRIAGEM_ATRIBUIDA' as const,
                timestamp: nowIso,
                actorUid: user.uid,
                actorName: user.profile.fullName,
                actorRole: user.assignments.role,
                detail: alloc.physicalLocationLabel
              }
            ]
          : [])
      ]
    };

    const firstAdmAuditId = `evt-adm-${Date.now()}`;
    this.movements.unshift(
      buildUnifiedMovementRecord({
        movementId: `mov-adm-${Date.now()}`,
        inmateId,
        inmateName: inmate.profile.fullName,
        matricula: inmate.profile.matricula,
        provinceId: inmate.provinceId,
        establishmentId: inmate.establishmentId,
        type: 'PRIMEIRA_ADMISSAO',
        legalBasis: `${input.intakeFraming || 'DETIDO_PREVENTIVO'} · ${inmate.legal.crimeCategory}`,
        targetProvinceId: inmate.provinceId,
        targetEstablishmentId: inmate.establishmentId,
        targetPavilionId: inmate.pavilionId,
        targetBlockId: inmate.blockId,
        targetCellId: inmate.cellId,
        documentNumber: docRefFirst,
        authorityOrEscort: inmate.admission.courtName,
        reserveOriginCell: false,
        timestamp: nowIso,
        operationStatus: 'CONCLUIDA',
        receptionConfirmedAt: nowIso,
        receptionConfirmedByUid: user.uid,
        receptionConfirmedByName: user.profile.fullName,
        auditRefId: firstAdmAuditId,
        registeredByUid: user.uid,
        registeredByName: user.profile.fullName,
        ...(input.notes?.trim() ? { notes: input.notes.trim() } : {})
      })
    );

    this.inmates.unshift(inmate);
    if (this.shouldAllowMockSeed()) {
      INMATES_LOCAL_DB.unshift(inmate);
    }
    this.admissions.unshift(admission);
    if (opId) {
      this.offlineIdempotencyLocks.set(this.buildOfflineLockKey(user.uid, opId), {
        operationType: 'ADMIT_INMATE',
        uid: user.uid,
        operationId: opId,
        targetId: '',
        payloadHash: computedPayloadHash,
        admissionId: admission.admissionId,
        inmateId,
        createdAt: nowIso
      });
      this.recordOfflinePendingSync({
        operationId: opId,
        operationType: 'ADMIT_INMATE',
        uid: user.uid,
        targetId: inmateId,
        admissionId: admission.admissionId,
        inmateId,
        payloadHash: computedPayloadHash,
        summaryLabel: buildNonPiiOfflineSummaryLabel('ADMIT_INMATE', {
          isReentry: false,
          provinceId: inmate.provinceId,
          matricula: inmate.profile.matricula
        }),
        requestPayload: {
          kind: 'ADMIT_INMATE',
          body: {
            operationId: opId,
            isInitialTriage: true,
            inmateId,
            provinceId: inmate.provinceId,
            establishmentId: inmate.establishmentId,
            pavilionId: inmate.pavilionId,
            blockId: inmate.blockId,
            cellId: inmate.cellId,
            reentry: false,
            ...(ageEval.ageYears !== null ? { declaredAgeYears: ageEval.ageYears } : {}),
            ageVerificationStatus: ageEval.ageVerificationStatus,
            titleValidationStatus: titleVal.resolvedTitleStatus,
            penalClassificationStatus: penalClassStatus,
            ...(validatedAlerts ? { healthAlerts: validatedAlerts } : {}),
            integrityCheck: firstIntegrityCheck,
            ...(builtPropFirst ? { intakeProperty: builtPropFirst } : {}),
            profile: inmate.profile,
            admission: inmate.admission,
            legal: inmate.legal,
            ...(input.notes?.trim() ? { notes: input.notes.trim() } : {})
          }
        }
      });
    }
    this.healthTriages.unshift(buildAutoTriagemEntrada72h({ inmate, admission, nowIso }));
    this.syncNationalIndexFromInmate(inmate);
    this.auditLogs.unshift({
      eventId: firstAdmAuditId,
      timestamp: nowIso,
      userId: user.uid,
      userName: user.profile.fullName,
      userRole: user.assignments.role,
      userScopeProvince: inmate.provinceId,
      action: 'INMATE_FIRST_ADMISSION',
      targetResource: `pnap/provinces/${inmate.provinceId}/establishments/${inmate.establishmentId}/inmates/${inmateId}`,
      details: `1ª Admissão FUR ${inmate.profile.matricula} (${inmate.profile.fullName}) · Mandado: ${mandateNum} · Alojamento: ${pavId}/${blkId}/${celId}.`,
      ipAddress: '10.0.0.1 (Terminal PNAP)',
      jurisdictionStatus: 'AUTHORIZED'
    });
    this.notify();
    return {
      success: true,
      message: `FUR criada (${inmate.profile.matricula}) · Mandado ${mandateNum} · Ciclo #1.`,
      inmate,
      admission
    };
  }

  recaptureInmateOffline(
    user: PnapUser,
    inmateId: string,
    documentNumber: string,
    authorityOrEscort: string,
    options?: {
      provinceId?: ProvinceId;
      establishmentId?: string;
      identityValidated?: boolean;
      notes?: string;
      recaptureData?: Partial<RecaptureStructuredPayload>;
      newProcess?: {
        processNumber: string;
        courtName: string;
        crimeCategory: string;
        penalCodeArticle?: string;
        preventiveWarrantRef?: string;
      };
    }
  ): {
    success: boolean;
    message: string;
    inmate?: Inmate;
    liquidation?: SentenceLiquidationRecalculation;
    documents?: RecaptureDocumentsBundle;
  } {
    const inmate = this.inmates.find((i) => i.inmateId === inmateId);
    if (!inmate) return { success: false, message: 'FUR não encontrada.' };
    const custody = this.resolveCustody(inmate);
    const recapTransition = evaluateFurTransition(custody, 'CAPTURAR_REINGRESSAR');
    if (!recapTransition.allowed) {
      return {
        success: false,
        message: recapTransition.reason || 'Apenas reclusos EVADIDOS podem ser recapturados.'
      };
    }
    const targetProvince = options?.provinceId || inmate.provinceId;
    if (!this.canOperateProvince(user, targetProvince)) {
      return { success: false, message: `Sem competência territorial em ${targetProvince.toUpperCase()}.` };
    }
    const targetEst = options?.establishmentId || inmate.establishmentId;

    const recapOriginProv = inmate.provinceId;
    const recapOriginEst = inmate.establishmentId;
    const recapOriginCell = inmate.cellId;
    const nowIso = new Date().toISOString();
    const todayIso = nowIso.split('T')[0];
    const isTransferReentry = targetEst !== recapOriginEst || targetProvince !== recapOriginProv;

    const rawRecap = options?.recaptureData || {};
    const committedNewCrime = Boolean(
      rawRecap.committedNewCrime || options?.newProcess?.processNumber?.trim()
    );
    const structuredPayload: RecaptureStructuredPayload = {
      reentryMode: rawRecap.reentryMode || 'CAPTURA_FORCA',
      capturedAt: (rawRecap.capturedAt || nowIso).trim(),
      captureProvince: (rawRecap.captureProvince || targetProvince).trim(),
      captureMunicipality: (rawRecap.captureMunicipality || '').trim(),
      capturingOrgan: rawRecap.capturingOrgan || 'SERVICOS_PRISIONAIS',
      escortOfficer: (rawRecap.escortOfficer || authorityOrEscort || '').trim(),
      documentNumber: (rawRecap.documentNumber || documentNumber || '').trim(),
      attachmentRef: (rawRecap.attachmentRef || '').trim(),
      committedNewCrime,
      ...(committedNewCrime
        ? {
            newCrimeProcessNumber: (
              rawRecap.newCrimeProcessNumber ||
              options?.newProcess?.processNumber ||
              ''
            ).trim(),
            newCrimeCourt: (rawRecap.newCrimeCourt || options?.newProcess?.courtName || '').trim(),
            newCrimeCategory: (
              rawRecap.newCrimeCategory ||
              options?.newProcess?.crimeCategory ||
              ''
            ).trim(),
            newCrimePreventiveWarrantRef: (
              rawRecap.newCrimePreventiveWarrantRef ||
              options?.newProcess?.preventiveWarrantRef ||
              ''
            ).trim()
          }
        : {}),
      isTransferReentry,
      originEscapeEstablishmentId: recapOriginEst,
      personalSearchCompleted: Boolean(rawRecap.personalSearchCompleted),
      seizedPropertySummary: (rawRecap.seizedPropertySummary || '').trim(),
      medicalExamCompleted: Boolean(rawRecap.medicalExamCompleted),
      injuriesDetected: Boolean(rawRecap.injuriesDetected),
      medicalFindings: (rawRecap.medicalFindings || '').trim(),
      medicalReportNumber: (rawRecap.medicalReportNumber || '').trim(),
      disciplinaryCaseRef: (
        rawRecap.disciplinaryCaseRef || `PD-EVA-${nowIso.slice(0, 4)}-${String(Date.now()).slice(-4)}`
      ).trim(),
      regimePlaced: rawRecap.regimePlaced === 'FECHADO' ? 'FECHADO' : 'OBSERVACAO_SEGURANCA',
      licenseBlockedUntilCouncilDecision: Boolean(rawRecap.licenseBlockedUntilCouncilDecision)
    };

    const validation = validateRecapturePayload(inmate, targetProvince, targetEst, {
      ...structuredPayload,
      identityValidated: options?.identityValidated
    });
    if (!validation.valid) {
      return { success: false, message: validation.errors[0] };
    }

    const recapEstList = this.establishments[targetProvince] || [];
    const recapEstIdx = recapEstList.findIndex((e) => e.establishmentId === targetEst);
    let targetEstName = targetEst;
    if (recapEstIdx >= 0) {
      targetEstName = recapEstList[recapEstIdx].name || targetEst;
      const recapAlloc = allocateCellOrProvisional(recapEstList[recapEstIdx], {
        inmateId,
        gender: inmate.profile.gender,
        legalStatus: inmate.consolidatedLegalStatus || inmate.legal.legalStatus
      });
      if (!recapAlloc.ok) {
        return { success: false, message: recapAlloc.message };
      }
      recapEstList[recapEstIdx] = recapAlloc.updatedEst;
      inmate.pavilionId = recapAlloc.pavilionId;
      inmate.blockId = recapAlloc.blockId;
      inmate.cellId = recapAlloc.cellId;
      inmate.admission = {
        ...inmate.admission,
        allocationType: recapAlloc.allocationType,
        pendingDefinitiveCell: recapAlloc.pendingDefinitiveCell,
        physicalLocationLabel: recapAlloc.physicalLocationLabel
      };
    }

    const originEstName =
      (this.establishments[recapOriginProv] || []).find((e) => e.establishmentId === recapOriginEst)
        ?.name ||
      (recapOriginEst === targetEst ? targetEstName : recapOriginEst);

    let procs = this.getProcessesForInmateOffline(inmateId).map((p) => ({
      ...p,
      provinceId: targetProvince,
      establishmentId: targetEst
    }));
    const cycleId = `cyc-${Date.now()}`;
    if (structuredPayload.committedNewCrime && structuredPayload.newCrimeProcessNumber) {
      procs.push({
        processId: `proc-${Date.now()}`,
        inmateId,
        provinceId: targetProvince,
        establishmentId: targetEst,
        processNumber: structuredPayload.newCrimeProcessNumber,
        courtName: structuredPayload.newCrimeCourt || 'Tribunal da Comarca',
        crimeCategory: structuredPayload.newCrimeCategory || 'Crime Conexo durante Evasão',
        penalCodeArticle: options?.newProcess?.penalCodeArticle?.trim() || 'Evasão / Crime Conexo',
        legalStatus: 'PREVENTIVO',
        totalSentenceYears: 0,
        totalSentenceMonths: 0,
        startDate: todayIso,
        isActive: true,
        cycleId,
        updatedAt: nowIso,
        updatedBy: user.profile.fullName
      });
    }

    const escapeDateIso = resolveEscapeDateForInmate(inmate);
    const liquidation = calculatePenaltyLiquidationOnRecapture(
      inmate,
      procs,
      escapeDateIso,
      structuredPayload.capturedAt,
      user.profile.fullName
    );
    const capturedDateIso = normalizeIsoDateOnly(structuredPayload.capturedAt);

    procs = procs.map((p) => {
      if (!p.isActive || p.legalStatus === 'EXTINTO' || p.processPhaseStatus === 'ABSORVIDO_CUMULO') {
        return p;
      }
      const nextEscapeIntervals = [
        ...(p.escapeIntervals || []),
        ...(liquidation.daysInEscape > 0
          ? [{ escapeDate: escapeDateIso, captureDate: capturedDateIso, daysInEscape: liquidation.daysInEscape }]
          : [])
      ];
      const nextDiasFuga =
        Math.max(0, Math.floor(Number(p.diasFuga) || 0)) + liquidation.daysInEscape;
      const restoredPhase: ProcessPhaseStatus =
        p.processPhaseStatus === 'SUSPENSO_EVASAO' || !p.processPhaseStatus
          ? p.legalStatus === 'CONDENADO' || p.legalStatus === 'TRANSITO_EM_JULGADO'
            ? 'CONDENADO_ATIVO'
            : p.legalStatus === 'RECORRENTE'
            ? 'PREVENTIVO_RECURSO'
            : 'PREVENTIVO_INSTRUCAO'
          : p.processPhaseStatus;
      const isCond = p.legalStatus === 'CONDENADO' || p.legalStatus === 'TRANSITO_EM_JULGADO';
      const cleaned = { ...p };
      delete cleaned.escapePausedAt;
      return {
        ...cleaned,
        processPhaseStatus: restoredPhase,
        diasFuga: nextDiasFuga,
        ...(nextEscapeIntervals.length > 0 ? { escapeIntervals: nextEscapeIntervals } : {}),
        ...(liquidation.isCondemnedSentence && isCond
          ? {
              regime: 'FECHADO' as const,
              ...(liquidation.newQuarterDate ? { quarterSentenceDate: liquidation.newQuarterDate } : {}),
              ...(liquidation.newEndDate ? { endOfSentenceDate: liquidation.newEndDate } : {}),
              ...(liquidation.newHalfDate ? { eligibleParoleDate: liquidation.newHalfDate } : {}),
              ...(liquidation.newTwoThirdsDate ? { twoThirdsDate: liquidation.newTwoThirdsDate } : {})
            }
          : {}),
        updatedAt: nowIso,
        updatedBy: user.profile.fullName
      };
    });
    this.judicialProcessesByInmate[inmateId] = procs;

    const consolidation = consolidateOfflineProcesses(procs, inmate.legal.legalStatus);
    const resolvedLegalStatus: Exclude<LegalStatus, 'EXTINTO'> =
      consolidation.consolidatedLegalStatus === 'EXTINTO'
        ? inmate.legal.legalStatus
        : consolidation.consolidatedLegalStatus;

    const prevCycles = this.ensureCycles(inmate).map((c) =>
      c.status === 'INTERROMPIDO_EVASAO' || c.status === 'ATIVO'
        ? { ...c, status: 'ENCERRADO' as const }
        : c
    );
    inmate.admissionCycles = [
      ...prevCycles,
      {
        cycleId,
        cycleNumber: prevCycles.length + 1,
        entryReason: 'RECAPTURA_EVASAO',
        entryDate: todayIso,
        provinceId: targetProvince,
        establishmentId: targetEst,
        processNumbers: procs.filter((p) => p.isActive).map((p) => p.processNumber),
        notes: `${structuredPayload.reentryMode === 'APRESENTACAO_VOLUNTARIA' ? 'Apresentação voluntária' : 'Captura'} (${structuredPayload.documentNumber}) · ${liquidation.daysInEscape}d descontados${isTransferReentry ? ' · Reingresso c/ Transferência Automática' : ''}`,
        status: 'ATIVO',
        registeredBy: user.profile.fullName
      }
    ];
    inmate.incidents = [
      {
        incidentId: `inc-rec-${Date.now()}`,
        date: todayIso,
        type: 'TENTATIVA_FUGA',
        severity: 'CRITICA',
        description: `Reingresso pós-evasão [${structuredPayload.reentryMode}] (${structuredPayload.documentNumber}) em ${targetEstName} (${targetProvince.toUpperCase()}). Desconto penal: +${liquidation.daysInEscape} dia(s).`,
        actionsTaken: `Mesma FUR reativada · Regime FECHADO / Observação de Segurança · PD ${structuredPayload.disciplinaryCaseRef}.`,
        reportedBy: user.profile.fullName,
        source: 'INTERNO'
      },
      ...(inmate.incidents || [])
    ];

    const banUntil = addDaysToIsoDate(todayIso, 180);
    const nextPendingDisciplinaryCases = [
      {
        caseId: structuredPayload.disciplinaryCaseRef,
        openedAt: nowIso,
        category: 'EVASAO_GRAVE' as const,
        status: 'PENDENTE_INSTRUCAO' as const,
        description: `Falta grave por evasão (Art. 171.º–175.º NEP) · Reingresso em ${todayIso} (${structuredPayload.documentNumber}).`,
        openedBy: user.profile.fullName
      },
      ...(inmate.disciplinary?.pendingCases || [])
    ];

    inmate.provinceId = targetProvince;
    inmate.establishmentId = targetEst;
    inmate.currentStatus = 'ATIVO';
    inmate.custodyState = 'ATIVO_NA_UNIDADE';
    inmate.consolidatedLegalStatus = consolidation.consolidatedLegalStatus;
    inmate.activeProcessesCount = consolidation.activeProcessesCount;
    inmate.admission = {
      ...inmate.admission,
      penalRegime: 'FECHADO',
      securityObservationHold: true,
      pendingRegimeReviewAfterEscape: true,
      ...(liquidation.newQuarterDate ? { penaltyQuarterDate: liquidation.newQuarterDate } : {}),
      ...(liquidation.newHalfDate ? { penaltyHalfDate: liquidation.newHalfDate } : {}),
      ...(liquidation.newTwoThirdsDate ? { penaltyTwoThirdsDate: liquidation.newTwoThirdsDate } : {})
    };
    inmate.legal = {
      ...inmate.legal,
      legalStatus: resolvedLegalStatus,
      ...(liquidation.newHalfDate ? { eligibleParoleDate: liquidation.newHalfDate } : {}),
      ...(liquidation.newTwoThirdsDate ? { twoThirdsDate: liquidation.newTwoThirdsDate } : {}),
      ...(liquidation.newEndDate ? { endOfSentenceDate: liquidation.newEndDate } : {}),
      lastLiquidation: liquidation
    };
    inmate.disciplinary = {
      infractionsCount: (inmate.disciplinary?.infractionsCount || 0) + 1,
      lastInfractionDate: todayIso,
      activeSanction: `Processo Disciplinar Grave Pós-Evasão (${structuredPayload.disciplinaryCaseRef})`,
      visitsBlockedUntil: inmate.disciplinary?.visitsBlockedUntil,
      pendingCases: nextPendingDisciplinaryCases,
      sanctionHistory: inmate.disciplinary?.sanctionHistory || []
    };
    inmate.postEscapeLicenseBlockedUntilCouncil = true;
    inmate.licenseRevocationBanUntil = banUntil;
    inmate.licenseRevocationBanReason =
      'Suspensão automática pós-evasão até deliberação do Conselho Técnico (Art. 75.º/76.º Lei n.º 8/08).';
    inmate.lastLiquidation = liquidation;
    inmate.lastRecaptureData = structuredPayload;
    inmate.lastMovementAt = nowIso;
    inmate.version = (inmate.version || 1) + 1;
    inmate.updatedAt = nowIso;
    inmate.updatedBy = user.profile.fullName;

    const documents = buildRecaptureOfficialDocuments(
      inmate,
      targetEstName,
      targetProvince.toUpperCase(),
      originEstName,
      recapOriginProv.toUpperCase(),
      structuredPayload,
      liquidation
    );
    inmate.lastRecaptureDocuments = documents;

    const targetStatsRecap = this.getProvinceStats(targetProvince);
    const nextActiveRecap = targetStatsRecap.activeInmates + 1;
    const isPrevRecap = resolvedLegalStatus === 'PREVENTIVO' || resolvedLegalStatus === 'RECORRENTE';
    this.provinceStats[targetProvince] = {
      ...targetStatsRecap,
      activeInmates: nextActiveRecap,
      availableSpots: Math.max(0, targetStatsRecap.totalCapacity - nextActiveRecap),
      occupancyRate:
        targetStatsRecap.totalCapacity > 0
          ? Math.round((nextActiveRecap / targetStatsRecap.totalCapacity) * 100)
          : 0,
      preventiveCount: isPrevRecap
        ? targetStatsRecap.preventiveCount + 1
        : targetStatsRecap.preventiveCount,
      convictedCount: !isPrevRecap
        ? targetStatsRecap.convictedCount + 1
        : targetStatsRecap.convictedCount,
      maleCount:
        inmate.profile.gender === 'M' ? targetStatsRecap.maleCount + 1 : targetStatsRecap.maleCount,
      femaleCount:
        inmate.profile.gender === 'F' ? targetStatsRecap.femaleCount + 1 : targetStatsRecap.femaleCount
    };

    const recapAuditId = `evt-rec-${Date.now()}`;
    this.movements.unshift({
      ...buildUnifiedMovementRecord({
        movementId: `mov-rec-${Date.now()}`,
        inmateId,
        inmateName: inmate.profile.fullName,
        matricula: inmate.profile.matricula,
        provinceId: targetProvince,
        establishmentId: targetEst,
        type: 'RECAPTURA',
        legalBasis: isTransferReentry
          ? 'Recaptura Pós-Evasão com Transferência Automática (Art. 24.º/76.º Lei 8/08)'
          : 'Recaptura Pós-Evasão (Art. 24.º/76.º Lei 8/08)',
        originProvinceId: recapOriginProv,
        originEstablishmentId: recapOriginEst,
        originCellId: recapOriginCell,
        targetProvinceId: targetProvince,
        targetEstablishmentId: targetEst,
        targetPavilionId: inmate.pavilionId,
        targetBlockId: inmate.blockId,
        targetCellId: inmate.cellId,
        destinationLabel: `${targetEstName} · ${inmate.admission?.physicalLocationLabel || inmate.cellId}`,
        documentNumber: structuredPayload.documentNumber,
        authorityOrEscort: structuredPayload.escortOfficer,
        reserveOriginCell: false,
        timestamp: nowIso,
        operationStatus: 'CONCLUIDA',
        receptionConfirmedAt: nowIso,
        receptionConfirmedByUid: user.uid,
        receptionConfirmedByName: user.profile.fullName,
        auditRefId: recapAuditId,
        registeredByUid: user.uid,
        registeredByName: user.profile.fullName,
        ...(options?.notes ? { notes: options.notes } : {})
      }),
      recaptureData: structuredPayload,
      liquidation,
      recaptureDocuments: documents
    });
    this.syncNationalIndexFromInmate(inmate);
    this.auditLogs.unshift({
      eventId: recapAuditId,
      timestamp: nowIso,
      userId: user.uid,
      userName: user.profile.fullName,
      userRole: user.assignments.role,
      userScopeProvince: targetProvince,
      action: 'INMATE_RECAPTURED',
      targetResource: `pnap/inmates/${inmateId}`,
      details: `Recaptura [${structuredPayload.reentryMode}] na mesma FUR (${inmate.profile.matricula}) em ${targetEstName} (${targetProvince.toUpperCase()}) · +${liquidation.daysInEscape}d descontados · Auto ${structuredPayload.documentNumber} (${structuredPayload.escortOfficer}).`,
      ipAddress: '10.0.0.1 (Terminal PNAP)',
      jurisdictionStatus: 'AUTHORIZED',
      previousState: custody,
      newState: 'ATIVO_NA_UNIDADE',
      furId: inmateId,
      epId: targetEst,
      fromStatus: 'EVADIDO',
      toStatus: 'INTERNADO_ATIVO',
      event: 'CAPTURAR_REINGRESSAR',
      actorUserId: user.uid,
      docRef: structuredPayload.documentNumber
    });
    this.notify();
    return {
      success: true,
      message: `Recaptura concluída: ${inmate.profile.fullName} reativado em ${targetEstName} (${targetProvince.toUpperCase()}) na mesma FUR · +${liquidation.daysInEscape} dia(s) descontados na liquidação.`,
      inmate,
      liquidation,
      documents
    };
  }

  flagExtrapenalPassOverdueOffline(
    user: PnapUser,
    inmateId: string,
    notes?: string
  ): { success: boolean; message: string; inmate?: Inmate } {
    const inmate = this.inmates.find((i) => i.inmateId === inmateId);
    if (!inmate) return { success: false, message: 'FUR não encontrada.' };
    if (!this.canOperateProvince(user, inmate.provinceId)) {
      return { success: false, message: 'Sem competência provincial.' };
    }
    const perm = canManageLicenseOverdueOrRevoke(user, inmate.provinceId, inmate.establishmentId);
    if (!perm.allowed) {
      return { success: false, message: perm.reason };
    }
    const currentCustody = this.resolveCustody(inmate);
    const overdueTransition = evaluateFurTransition(currentCustody, 'CRON_EXPIRAR_LICENCA');
    if (!overdueTransition.allowed) {
      return {
        success: false,
        message:
          overdueTransition.reason ||
          'Apenas reclusos EM_PASSE_EXTRAPENAL podem ser marcados em atraso.'
      };
    }
    const nowIso = new Date().toISOString();
    // ATRASO_LICENCA (janela de tolerância): mantém efetivo do EP e cela reservada (Art. 76.º / Spec Mestre)

    inmate.custodyState = 'NAO_RETORNADO_PASSE';
    inmate.currentStatus = 'ATIVO';
    if (inmate.activePass) {
      inmate.activePass = {
        ...inmate.activePass,
        status: 'ATRASADO_NAO_RETORNADO',
        workflowStatus: 'EM_ATRASO',
        overdueFlaggedAt: nowIso,
        overdueFlaggedBy: user.profile.fullName
      };
      inmate.exitLicenseHistory = (inmate.exitLicenseHistory || []).map((item) =>
        item.passId === inmate.activePass!.passId ? { ...item, status: 'EM_ATRASO' as const } : item
      );
    }
    inmate.version = (inmate.version || 1) + 1;
    inmate.updatedAt = nowIso;
    inmate.updatedBy = user.profile.fullName;
    const ovdAuditId = `evt-pass-ovd-${Date.now()}`;
    this.movements.unshift(
      buildUnifiedMovementRecord({
        movementId: `mov-pass-ovd-${Date.now()}`,
        inmateId,
        inmateName: inmate.profile.fullName,
        matricula: inmate.profile.matricula,
        provinceId: inmate.provinceId,
        establishmentId: inmate.establishmentId,
        type: 'MARCACAO_NAO_REGRESSO_PASSE',
        legalBasis: 'Incumprimento de prazo de passe extrapenal',
        originProvinceId: inmate.provinceId,
        originEstablishmentId: inmate.establishmentId,
        originCellId: inmate.cellId,
        documentNumber: inmate.activePass?.documentNumber || 'N/D',
        authorityOrEscort: user.profile.fullName,
        reserveOriginCell: true,
        timestamp: nowIso,
        operationStatus: 'CONCLUIDA',
        auditRefId: ovdAuditId,
        registeredByUid: user.uid,
        registeredByName: user.profile.fullName,
        ...(notes ? { notes } : {})
      })
    );
    this.syncNationalIndexFromInmate(inmate);
    this.auditLogs.unshift({
      eventId: ovdAuditId,
      timestamp: nowIso,
      userId: user.uid,
      userName: user.profile.fullName,
      userRole: user.assignments.role,
      userScopeProvince: inmate.provinceId,
      action: 'EXTRAPENAL_PASS_OVERDUE_FLAGGED',
      targetResource: `pnap/inmates/${inmateId}`,
      details: `Não regresso de passe extrapenal (ATRASO_LICENCA / NAO_RETORNADO_PASSE) · ${notes || 'Sem observações'}. Cela e efetivo mantidos em alerta.`,
      ipAddress: '10.0.0.1 (Terminal PNAP)',
      jurisdictionStatus: 'AUTHORIZED',
      previousState: currentCustody,
      newState: 'NAO_RETORNADO_PASSE',
      furId: inmateId,
      epId: inmate.establishmentId,
      fromStatus: 'EM_LICENCA_SAIDA',
      toStatus: 'ATRASO_LICENCA',
      event: 'CRON_EXPIRAR_LICENCA',
      actorUserId: user.uid,
      docRef: inmate.activePass?.guideNumber || inmate.activePass?.documentNumber
    });
    this.notify();
    return {
      success: true,
      message: `${inmate.profile.fullName} marcado em ATRASO_LICENCA (vaga e efetivo preservados em alerta).`,
      inmate
    };
  }

  returnFromExtrapenalPassOffline(
    user: PnapUser,
    inmateId: string,
    payload: {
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
      };
    }
  ): { success: boolean; message: string; inmate?: Inmate } {
    const inmate = this.inmates.find((i) => i.inmateId === inmateId);
    if (!inmate) return { success: false, message: 'FUR não encontrada.' };
    const custody = this.resolveCustody(inmate);
    const returnPassTransition = evaluateFurTransition(custody, 'RETORNAR_LICENCA');
    if (!returnPassTransition.allowed) {
      return {
        success: false,
        message:
          returnPassTransition.reason ||
          `Regresso de licença não permitido a partir de ${custody}.`
      };
    }
    if (!this.canOperateProvince(user, payload.provinceId)) {
      return { success: false, message: `Sem competência territorial em ${payload.provinceId.toUpperCase()}.` };
    }

    const passValidation = validateExitLicenseReturnPayload(user, inmate, {
      outcome: payload.outcome,
      documentNumber: payload.documentNumber,
      authorityOrEscort: payload.authorityOrEscort,
      identityValidated: payload.identityValidated,
      justificationReason: payload.justificationReason,
      justificationProofRef: payload.justificationProofRef,
      directorApproved: payload.directorApproved
    });
    if (!passValidation.valid) {
      return { success: false, message: passValidation.errors[0] };
    }

    const originReserved = custody === 'EM_PASSE_EXTRAPENAL' || custody === 'NAO_RETORNADO_PASSE';
    const sameUnitAsOrigin =
      payload.establishmentId === inmate.establishmentId && payload.provinceId === inmate.provinceId;

    if (!(originReserved && sameUnitAsOrigin)) {
      const targetEstList = this.establishments[payload.provinceId] || [];
      const targetEstIdx = targetEstList.findIndex(
        (e) => e.establishmentId === payload.establishmentId
      );
      if (targetEstIdx >= 0) {
        const alloc = allocateCellOrProvisional(targetEstList[targetEstIdx], {
          inmateId,
          gender: inmate.profile.gender,
          legalStatus: inmate.consolidatedLegalStatus || inmate.legal.legalStatus,
          preferredPavilionId: payload.pavilionId,
          preferredBlockId: payload.blockId,
          preferredCellId: payload.cellId
        });
        if (!alloc.ok) {
          return { success: false, message: alloc.message };
        }
        // Libertar vaga reservada na origem se retornou noutra unidade
        if (originReserved && !sameUnitAsOrigin) {
          const originEstList = this.establishments[inmate.provinceId] || [];
          const originEst = originEstList.find((e) => e.establishmentId === inmate.establishmentId);
          if (originEst) {
            originEst.activeInmatesCount = Math.max(0, originEst.activeInmatesCount - 1);
            originEst.pavilions?.forEach((pav) => {
              pav.blocks.forEach((blk) => {
                blk.cells.forEach((cell) => {
                  if (cell.cellId === inmate.cellId || cell.inmateIds.includes(inmate.inmateId)) {
                    cell.inmateIds = cell.inmateIds.filter((id) => id !== inmate.inmateId);
                    cell.currentOccupants = Math.max(0, cell.currentOccupants - 1);
                  }
                });
              });
            });
          }
        }
        targetEstList[targetEstIdx] = alloc.updatedEst;
        inmate.pavilionId = alloc.pavilionId;
        inmate.blockId = alloc.blockId;
        inmate.cellId = alloc.cellId;
        inmate.admission = {
          ...inmate.admission,
          allocationType: alloc.allocationType,
          pendingDefinitiveCell: alloc.pendingDefinitiveCell,
          physicalLocationLabel: alloc.physicalLocationLabel
        };
      }
    }

    const nowIso = new Date().toISOString();
    const cycleId = `cyc-${Date.now()}`;
    const procs = this.getProcessesForInmateOffline(inmateId).map((p) => ({
      ...p,
      provinceId: payload.provinceId,
      establishmentId: payload.establishmentId
    }));
    if (
      payload.outcome !== 'NO_PRAZO' &&
      payload.outcome !== 'ATRASO_JUSTIFICADO' &&
      payload.newProcess?.processNumber?.trim()
    ) {
      procs.push({
        processId: `proc-${Date.now()}`,
        inmateId,
        provinceId: payload.provinceId,
        establishmentId: payload.establishmentId,
        processNumber: payload.newProcess.processNumber.trim(),
        courtName: payload.newProcess.courtName.trim() || 'Tribunal da Comarca',
        crimeCategory: payload.newProcess.crimeCategory.trim() || 'Incumprimento de Passe',
        penalCodeArticle: 'N/D',
        legalStatus: 'PREVENTIVO',
        totalSentenceYears: 0,
        totalSentenceMonths: 0,
        startDate: nowIso.split('T')[0],
        isActive: true,
        cycleId,
        updatedAt: nowIso,
        updatedBy: user.profile.fullName
      });
    }
    this.judicialProcessesByInmate[inmateId] = procs;

    if (inmate.activePass) {
      const wfStatus: ExitLicenseWorkflowStatus =
        payload.outcome === 'NO_PRAZO'
          ? 'CONCLUIDA_NO_PRAZO'
          : payload.outcome === 'ATRASO_JUSTIFICADO'
          ? 'CONCLUIDA_ATRASO_JUSTIFICADO'
          : payload.outcome === 'APRESENTACAO_VOLUNTARIA'
          ? 'APRESENTACAO_VOLUNTARIA'
          : 'CAPTURADO';
      inmate.activePass = {
        ...inmate.activePass,
        status:
          payload.outcome === 'NO_PRAZO'
            ? 'RETORNADO_NO_PRAZO'
            : payload.outcome === 'ATRASO_JUSTIFICADO'
            ? 'RETORNADO_ATRASO_JUSTIFICADO'
            : payload.outcome === 'APRESENTACAO_VOLUNTARIA'
            ? 'APRESENTADO_VOLUNTARIO'
            : 'CAPTURADO',
        workflowStatus: wfStatus,
        closedAt: nowIso,
        closedOutcome: payload.outcome,
        ...(payload.outcome === 'ATRASO_JUSTIFICADO'
          ? {
              justificationReason: payload.justificationReason?.trim(),
              justificationProofRef: payload.justificationProofRef?.trim(),
              justifiedDelayApprovedByDirector: user.profile.fullName
            }
          : {})
      };
      inmate.exitLicenseHistory = (inmate.exitLicenseHistory || []).map((item) =>
        item.passId === inmate.activePass!.passId ? { ...item, status: wfStatus } : item
      );
    }

    const cycles = this.ensureCycles(inmate);
    if (payload.outcome === 'NO_PRAZO' || payload.outcome === 'ATRASO_JUSTIFICADO') {
      inmate.admissionCycles = cycles.map((c) =>
        c.status === 'SUSPENSO_PASSE'
          ? {
              ...c,
              status: 'ATIVO' as const,
              provinceId: payload.provinceId,
              establishmentId: payload.establishmentId,
              notes: [
                c.notes,
                payload.outcome === 'ATRASO_JUSTIFICADO'
                  ? `Atraso justificado s/ desconto penal · Diretor ${user.profile.fullName} (${payload.justificationProofRef?.trim()})`
                  : `Retorno no prazo (${payload.documentNumber.trim()})`
              ]
                .filter(Boolean)
                .join(' · ')
            }
          : c
      );
    } else {
      const closed = cycles.map((c) =>
        c.status === 'SUSPENSO_PASSE' || c.status === 'ATIVO'
          ? { ...c, status: 'ENCERRADO' as const }
          : c
      );
      inmate.admissionCycles = [
        ...closed,
        {
          cycleId,
          cycleNumber: closed.length + 1,
          entryReason:
            payload.outcome === 'APRESENTACAO_VOLUNTARIA'
              ? 'APRESENTACAO_VOLUNTARIA_PASSE'
              : 'CAPTURA_NAO_REGRESSO_PASSE',
          entryDate: nowIso.split('T')[0],
          provinceId: payload.provinceId,
          establishmentId: payload.establishmentId,
          processNumbers: procs.filter((p) => p.isActive).map((p) => p.processNumber),
          status: 'ATIVO',
          registeredBy: user.profile.fullName
        }
      ];
      inmate.incidents = [
        {
          incidentId: `inc-pass-${Date.now()}`,
          date: nowIso.split('T')[0],
          type: 'DESOBEDIENCIA',
          severity: payload.outcome === 'CAPTURA' ? 'ALTA' : 'MEDIA',
          description: `${payload.outcome === 'APRESENTACAO_VOLUNTARIA' ? 'Apresentação voluntária' : 'Captura'} de passe extrapenal (Doc: ${payload.documentNumber}).`,
          actionsTaken: `Reintegrado em ${payload.provinceId.toUpperCase()}.`,
          reportedBy: user.profile.fullName,
          source: 'INTERNO'
        },
        ...(inmate.incidents || [])
      ];
    }

    const passOriginProv = inmate.provinceId;
    const passOriginEst = inmate.establishmentId;
    const isPrevRet =
      inmate.legal.legalStatus === 'PREVENTIVO' || inmate.legal.legalStatus === 'RECORRENTE';
    if (!originReserved) {
      const targetStats = this.getProvinceStats(payload.provinceId);
      const nextTargetActive = targetStats.activeInmates + 1;
      this.provinceStats[payload.provinceId] = {
        ...targetStats,
        activeInmates: nextTargetActive,
        availableSpots: Math.max(0, targetStats.totalCapacity - nextTargetActive),
        occupancyRate:
          targetStats.totalCapacity > 0
            ? Math.round((nextTargetActive / targetStats.totalCapacity) * 100)
            : 0,
        preventiveCount: isPrevRet ? targetStats.preventiveCount + 1 : targetStats.preventiveCount,
        convictedCount: !isPrevRet ? targetStats.convictedCount + 1 : targetStats.convictedCount,
        maleCount: inmate.profile.gender === 'M' ? targetStats.maleCount + 1 : targetStats.maleCount,
        femaleCount:
          inmate.profile.gender === 'F' ? targetStats.femaleCount + 1 : targetStats.femaleCount
      };
    } else if (passOriginProv !== payload.provinceId) {
      const origStats = this.getProvinceStats(passOriginProv);
      const nextOrigActive = Math.max(0, origStats.activeInmates - 1);
      this.provinceStats[passOriginProv] = {
        ...origStats,
        activeInmates: nextOrigActive,
        availableSpots: Math.max(0, origStats.totalCapacity - nextOrigActive),
        occupancyRate:
          origStats.totalCapacity > 0
            ? Math.round((nextOrigActive / origStats.totalCapacity) * 100)
            : 0,
        preventiveCount: isPrevRet
          ? Math.max(0, origStats.preventiveCount - 1)
          : origStats.preventiveCount,
        convictedCount: !isPrevRet
          ? Math.max(0, origStats.convictedCount - 1)
          : origStats.convictedCount,
        maleCount:
          inmate.profile.gender === 'M' ? Math.max(0, origStats.maleCount - 1) : origStats.maleCount,
        femaleCount:
          inmate.profile.gender === 'F'
            ? Math.max(0, origStats.femaleCount - 1)
            : origStats.femaleCount
      };
      const targetStats = this.getProvinceStats(payload.provinceId);
      const nextTargetActive = targetStats.activeInmates + 1;
      this.provinceStats[payload.provinceId] = {
        ...targetStats,
        activeInmates: nextTargetActive,
        availableSpots: Math.max(0, targetStats.totalCapacity - nextTargetActive),
        occupancyRate:
          targetStats.totalCapacity > 0
            ? Math.round((nextTargetActive / targetStats.totalCapacity) * 100)
            : 0,
        preventiveCount: isPrevRet ? targetStats.preventiveCount + 1 : targetStats.preventiveCount,
        convictedCount: !isPrevRet ? targetStats.convictedCount + 1 : targetStats.convictedCount,
        maleCount: inmate.profile.gender === 'M' ? targetStats.maleCount + 1 : targetStats.maleCount,
        femaleCount:
          inmate.profile.gender === 'F' ? targetStats.femaleCount + 1 : targetStats.femaleCount
      };
    }
    inmate.provinceId = payload.provinceId;
    inmate.establishmentId = payload.establishmentId;
    inmate.currentStatus = 'ATIVO';
    inmate.custodyState = 'ATIVO_NA_UNIDADE';
    inmate.activeProcessesCount = procs.filter((p) => p.isActive).length;
    inmate.lastMovementAt = nowIso;
    inmate.version = (inmate.version || 1) + 1;
    inmate.updatedAt = nowIso;
    inmate.updatedBy = user.profile.fullName;

    const passRetType: MovementType =
      payload.outcome === 'NO_PRAZO'
        ? 'RETORNO_PASSE_NO_PRAZO'
        : payload.outcome === 'ATRASO_JUSTIFICADO'
        ? 'RETORNO_PASSE_ATRASO_JUSTIFICADO'
        : payload.outcome === 'APRESENTACAO_VOLUNTARIA'
        ? 'APRESENTACAO_VOLUNTARIA_PASSE'
        : 'CAPTURA_NAO_REGRESSO_PASSE';
    const passRetAuditId = `evt-pass-ret-${Date.now()}`;
    this.movements.unshift(
      buildUnifiedMovementRecord({
        movementId: `mov-pass-ret-${Date.now()}`,
        inmateId,
        inmateName: inmate.profile.fullName,
        matricula: inmate.profile.matricula,
        provinceId: payload.provinceId,
        establishmentId: payload.establishmentId,
        type: passRetType,
        legalBasis:
          payload.outcome === 'ATRASO_JUSTIFICADO'
            ? `Atraso Justificado (Força Maior — Despacho Diretor · Sem Desconto Penal · Prova ${payload.justificationProofRef?.trim()})`
            : `Regresso de passe extrapenal (${payload.outcome})`,
        originProvinceId: passOriginProv,
        originEstablishmentId: passOriginEst,
        targetProvinceId: payload.provinceId,
        targetEstablishmentId: payload.establishmentId,
        targetPavilionId: inmate.pavilionId,
        targetBlockId: inmate.blockId,
        targetCellId: inmate.cellId,
        documentNumber: payload.documentNumber.trim(),
        authorityOrEscort: payload.authorityOrEscort.trim(),
        reserveOriginCell: false,
        timestamp: nowIso,
        operationStatus: 'CONCLUIDA',
        receptionConfirmedAt: nowIso,
        receptionConfirmedByUid: user.uid,
        receptionConfirmedByName: user.profile.fullName,
        auditRefId: passRetAuditId,
        registeredByUid: user.uid,
        registeredByName: user.profile.fullName,
        notes:
          payload.outcome === 'ATRASO_JUSTIFICADO'
            ? `Motivo: ${payload.justificationReason?.trim()} · Prova: ${payload.justificationProofRef?.trim()}`
            : payload.notes
      })
    );
    this.syncNationalIndexFromInmate(inmate);

    this.auditLogs.unshift({
      eventId: passRetAuditId,
      timestamp: nowIso,
      userId: user.uid,
      userName: user.profile.fullName,
      userRole: user.assignments.role,
      userScopeProvince: payload.provinceId,
      action: `EXTRAPENAL_PASS_RETURN_${payload.outcome}`,
      targetResource: `pnap/inmates/${inmateId}`,
      details: `Regresso de passe [${payload.outcome}] · ${inmate.profile.fullName} (${inmate.profile.matricula}) em ${payload.provinceId.toUpperCase()}.`,
      ipAddress: '10.0.0.1 (Terminal PNAP)',
      jurisdictionStatus: 'AUTHORIZED',
      previousState: custody,
      newState: 'ATIVO_NA_UNIDADE',
      furId: inmateId,
      epId: payload.establishmentId,
      fromStatus: toCanonicalFurStatus(custody),
      toStatus: 'INTERNADO_ATIVO',
      event: 'RETORNAR_LICENCA',
      actorUserId: user.uid,
      docRef: payload.documentNumber.trim()
    });
    this.notify();
    return {
      success: true,
      message:
        payload.outcome === 'ATRASO_JUSTIFICADO'
          ? `Atraso justificado homologado pelo Diretor (sem desconto penal) na FUR ${inmate.profile.matricula}.`
          : `Regresso de passe [${payload.outcome}] concluído na FUR ${inmate.profile.matricula}.`,
      inmate
    };
  }

  approvePendingExitLicenseOffline(
    user: PnapUser,
    inmateId: string,
    payload: { decision: 'APPROVE' | 'REJECT'; rejectionReason?: string }
  ): { success: boolean; message: string; inmate?: Inmate; record?: ReleaseRecord } {
    const inmate = this.inmates.find((i) => i.inmateId === inmateId);
    if (!inmate) return { success: false, message: 'FUR não encontrada.' };
    const perm = canApproveExitLicenseAsDirector(user, inmate.provinceId, inmate.establishmentId);
    if (!perm.allowed) return { success: false, message: perm.reason };

    const pending = inmate.pendingExitLicense;
    if (!pending || pending.workflowStatus !== 'AGUARDA_DESPACHO_DIRETOR') {
      return { success: false, message: 'Não existe pedido de licença pendente de despacho do Diretor.' };
    }

    const nowIso = new Date().toISOString();
    if (payload.decision === 'REJECT') {
      const reason = String(payload.rejectionReason || '').trim();
      if (!reason) return { success: false, message: 'Indique o motivo da rejeição do pedido.' };
      if (pending.licenseData) {
        inmate.exitLicenseHistory = [
          {
            passId: pending.passId,
            guideNumber: pending.guideNumber || pending.documentNumber,
            licenseType: pending.licenseData.licenseType,
            year: Number((pending.issuedAt || nowIso).slice(0, 4)) || new Date().getUTCFullYear(),
            exitDateTime: pending.issuedAt,
            returnDueAt: pending.returnDueAt,
            durationHours: pending.licenseData.durationHours,
            durationDays: pending.licenseData.durationDays,
            status: 'REJEITADA',
            authorizedBy: `${user.profile.fullName} (Rejeitado)`,
            destinationSummary: pending.destinationAddress || '',
            hostFamilyName: pending.licenseData.hostFamilyName
          },
          ...(inmate.exitLicenseHistory || [])
        ];
      }
      delete inmate.pendingExitLicense;
      inmate.version = (inmate.version || 1) + 1;
      inmate.updatedAt = nowIso;
      inmate.updatedBy = user.profile.fullName;
      this.auditLogs.unshift({
        eventId: `evt-lic-rej-${Date.now()}`,
        timestamp: nowIso,
        userId: user.uid,
        userName: user.profile.fullName,
        userRole: user.assignments.role,
        userScopeProvince: inmate.provinceId,
        action: 'EXIT_LICENSE_REJECTED',
        targetResource: `pnap/inmates/${inmateId}`,
        details: `Pedido de Licença ${pending.guideNumber || pending.documentNumber} rejeitado pelo Diretor: ${reason}`,
        ipAddress: '10.0.0.1 (Terminal PNAP)',
        jurisdictionStatus: 'AUTHORIZED'
      });
      this.notify();
      return { success: true, message: `Pedido de licença rejeitado para ${inmate.profile.fullName}.`, inmate };
    }

    if (this.resolveCustody(inmate) !== 'ATIVO_NA_UNIDADE') {
      return { success: false, message: 'Recluso não se encontra ATIVO_NA_UNIDADE para aprovação.' };
    }
    if (!pending.licenseData) {
      return { success: false, message: 'Pedido sem dados regulamentares da licença.' };
    }

    const estProfile =
      (this.establishments[inmate.provinceId] || []).find(
        (e) => e.establishmentId === inmate.establishmentId
      ) || null;
    const procs = this.getProcessesForInmateOffline(inmateId);
    const validation = validateExitLicenseRequest(inmate, estProfile, procs, pending.licenseData);
    if (!validation.valid) {
      return { success: false, message: validation.errors.join(' ') };
    }

    const guideNumber = pending.guideNumber || generateExitLicenseGuideNumber(inmate.provinceId);
    const activated: ExtrapenalPassInfo = {
      ...pending,
      guideNumber,
      workflowStatus: 'ATIVA',
      status: 'ATIVO',
      authorizedBy: user.profile.fullName,
      directorApprovedAt: nowIso,
      directorApprovedBy: user.profile.fullName
    };
    inmate.activePass = activated;
    delete inmate.pendingExitLicense;
    inmate.currentStatus = 'ATIVO';
    inmate.custodyState = 'EM_PASSE_EXTRAPENAL';
    inmate.lastExitModality = 'PASSE_EXTRAPENAL';
    inmate.lastExitDate = activated.issuedAt.slice(0, 10);
    inmate.lastExitDocumentNumber = activated.documentNumber;
    inmate.admissionCycles = this.ensureCycles(inmate).map((c) =>
      c.status === 'ATIVO' ? { ...c, status: 'SUSPENSO_PASSE' as const } : c
    );
    inmate.exitLicenseHistory = [
      {
        passId: activated.passId,
        guideNumber,
        licenseType: pending.licenseData.licenseType,
        year: validation.eligibility.currentYear,
        exitDateTime: activated.issuedAt,
        returnDueAt: activated.returnDueAt,
        durationHours: validation.computedHours,
        durationDays: validation.computedDays,
        status: 'ATIVA',
        authorizedBy: user.profile.fullName,
        destinationSummary: activated.destinationAddress || '',
        hostFamilyName: pending.licenseData.hostFamilyName
      },
      ...(inmate.exitLicenseHistory || [])
    ];
    inmate.version = (inmate.version || 1) + 1;
    inmate.updatedAt = nowIso;
    inmate.updatedBy = user.profile.fullName;

    const releaseRecord: ReleaseRecord = {
      releaseId: `rel-${Date.now()}`,
      inmateId,
      fullName: inmate.profile.fullName,
      matricula: inmate.profile.matricula,
      provinceId: inmate.provinceId,
      establishmentId: inmate.establishmentId,
      alvaraNumber: activated.documentNumber,
      judgeName: user.profile.fullName,
      releaseDate: activated.issuedAt.slice(0, 10),
      reason: 'PASSE_EXTRAPENAL',
      resultingStatus: 'EM_PASSE_EXTRAPENAL',
      returnDueAt: activated.returnDueAt,
      releaseGuideNumber: guideNumber,
      licenseData: pending.licenseData,
      notes: pending.licenseData.detailedReason,
      registeredBy: pending.requestedByName || user.profile.fullName,
      registeredAt: nowIso,
      approvedByDirector: user.profile.fullName,
      validatedDirectorAt: nowIso
    };
    this.releases.unshift(releaseRecord);

    const auditId = `evt-lic-app-${Date.now()}`;
    this.movements.unshift(
      buildUnifiedMovementRecord({
        movementId: `mov-lic-app-${Date.now()}`,
        inmateId,
        inmateName: inmate.profile.fullName,
        matricula: inmate.profile.matricula,
        provinceId: inmate.provinceId,
        establishmentId: inmate.establishmentId,
        type: 'SAIDA_PASSE_EXTRAPENAL',
        legalBasis: `PASSE_EXTRAPENAL (${pending.licenseData.licenseType})`,
        originProvinceId: inmate.provinceId,
        originEstablishmentId: inmate.establishmentId,
        originCellId: inmate.cellId,
        documentNumber: activated.documentNumber,
        authorityOrEscort: user.profile.fullName,
        destinationLabel: activated.destinationAddress,
        reserveOriginCell: true,
        timestamp: nowIso,
        operationStatus: 'EM_CURSO',
        auditRefId: auditId,
        registeredByUid: user.uid,
        registeredByName: user.profile.fullName
      })
    );
    this.syncNationalIndexFromInmate(inmate);
    this.auditLogs.unshift({
      eventId: auditId,
      timestamp: nowIso,
      userId: user.uid,
      userName: user.profile.fullName,
      userRole: user.assignments.role,
      userScopeProvince: inmate.provinceId,
      action: 'EXTRAPENAL_PASS_ISSUED',
      targetResource: `pnap/inmates/${inmateId}`,
      details: `Licença de Saída [${pending.licenseData.licenseType}] despachada pelo Diretor (${guideNumber}) para ${inmate.profile.fullName}.`,
      ipAddress: '10.0.0.1 (Terminal PNAP)',
      jurisdictionStatus: 'AUTHORIZED'
    });
    this.notify();
    return {
      success: true,
      message: `Licença aprovada (${guideNumber}) para ${inmate.profile.fullName}.`,
      inmate,
      record: releaseRecord
    };
  }

  revokeExitLicenseToEscapeOffline(
    user: PnapUser,
    inmateId: string,
    payload: { reason: string; revocationBanDays?: number }
  ): { success: boolean; message: string; inmate?: Inmate; record?: ReleaseRecord } {
    const inmate = this.inmates.find((i) => i.inmateId === inmateId);
    if (!inmate) return { success: false, message: 'FUR não encontrada.' };
    const perm = canManageLicenseOverdueOrRevoke(user, inmate.provinceId, inmate.establishmentId);
    if (!perm.allowed) return { success: false, message: perm.reason };

    const cleanReason = String(payload.reason || '').trim();
    if (!cleanReason) {
      return { success: false, message: 'Indique o motivo/fundamentação para revogação e conversão em Evasão.' };
    }

    const custody = this.resolveCustody(inmate);
    const revokeTransition = evaluateFurTransition(custody, 'CONVERTER_EVASAO');
    if (!revokeTransition.allowed) {
      return {
        success: false,
        message:
          revokeTransition.reason ||
          `Apenas licenças ativas ou em atraso podem ser convertidas em evasão (atual: ${custody}).`
      };
    }

    const nowIso = new Date().toISOString();
    const todayIso = nowIso.split('T')[0];
    const banDays = Math.max(30, Math.min(730, Math.floor(payload.revocationBanDays ?? 180)));
    const banUntil = new Date(Date.now() + banDays * 86400000).toISOString().split('T')[0];
    const warrantNum = generateCaptureBulletinNumber(inmate.provinceId);
    const inquiryNum = generateInternalInquiryNumber(inmate.provinceId);
    const releaseId = `rel-esc-${Date.now()}`;
    const isDirectorOrCommand = ['CENTRAL_ADMIN', 'PROVINCIAL_COMMAND', 'ESTABLISHMENT_DIRECTOR'].includes(
      user.assignments.role
    );

    if (PHYSICAL_CELL_HOLDING_STATES.includes(custody)) {
      const estList = this.establishments[inmate.provinceId] || [];
      const originEst = estList.find((e) => e.establishmentId === inmate.establishmentId);
      vacateCellOnlyOffline(originEst, inmate.inmateId, inmate.cellId);
    }
    if (ROSTER_EFFECTIVE_CUSTODY_STATES.includes(custody)) {
      const estList = this.establishments[inmate.provinceId] || [];
      const originEst = estList.find((e) => e.establishmentId === inmate.establishmentId);
      if (originEst) {
        originEst.activeInmatesCount = Math.max(0, originEst.activeInmatesCount - 1);
      }
      const prevStats = this.getProvinceStats(inmate.provinceId);
      const nextActive = Math.max(0, prevStats.activeInmates - 1);
      const isPreventive =
        inmate.legal.legalStatus === 'PREVENTIVO' || inmate.legal.legalStatus === 'RECORRENTE';
      this.provinceStats[inmate.provinceId] = {
        ...prevStats,
        activeInmates: nextActive,
        availableSpots: Math.max(0, prevStats.totalCapacity - nextActive),
        occupancyRate:
          prevStats.totalCapacity > 0
            ? Math.round((nextActive / prevStats.totalCapacity) * 100)
            : 0,
        preventiveCount: isPreventive
          ? Math.max(0, prevStats.preventiveCount - 1)
          : prevStats.preventiveCount,
        convictedCount: !isPreventive
          ? Math.max(0, prevStats.convictedCount - 1)
          : prevStats.convictedCount,
        maleCount:
          inmate.profile.gender === 'M' ? Math.max(0, prevStats.maleCount - 1) : prevStats.maleCount,
        femaleCount:
          inmate.profile.gender === 'F'
            ? Math.max(0, prevStats.femaleCount - 1)
            : prevStats.femaleCount
      };
    }

    if (inmate.activePass) {
      inmate.activePass = {
        ...inmate.activePass,
        status: 'REVOGADA_EVASAO',
        workflowStatus: 'REVOGADA_EVASAO',
        revokedAt: nowIso,
        revokedToEscapeReleaseId: releaseId,
        revocationReason: cleanReason,
        closedAt: nowIso
      };
      inmate.exitLicenseHistory = (inmate.exitLicenseHistory || []).map((item) =>
        item.passId === inmate.activePass!.passId
          ? {
              ...item,
              status: 'REVOGADA_EVASAO' as const,
              revokedAt: nowIso,
              revocationBanUntil: banUntil
            }
          : item
      );
    }

    inmate.licenseRevocationBanUntil = banUntil;
    inmate.licenseRevocationBanReason = cleanReason;
    inmate.currentStatus = 'EVADIDO';
    inmate.custodyState = 'EVADIDO';
    inmate.lastExitModality = 'EVASAO';
    inmate.lastExitDate = todayIso;
    inmate.lastExitDocumentNumber = warrantNum;
    inmate.admissionCycles = this.ensureCycles(inmate).map((c) =>
      c.status === 'ATIVO' || c.status === 'SUSPENSO_PASSE'
        ? {
            ...c,
            status: 'INTERROMPIDO_EVASAO' as const,
            exitDate: todayIso,
            exitReason: 'EVASAO',
            exitDocumentNumber: warrantNum
          }
        : c
    );
    inmate.version = (inmate.version || 1) + 1;
    inmate.updatedAt = nowIso;
    inmate.updatedBy = user.profile.fullName;

    const releaseStage: ReleaseWorkflowStage = isDirectorOrCommand
      ? 'EVASAO_HOMOLOGADA'
      : 'EVASAO_REGISTADA_AGUARDA_HOMOLOGACAO';
    const escapeData: EscapeIncidentData = {
      escapeMode: 'NAO_REGRESSO_LICENCA',
      occurredAt: inmate.activePass?.returnDueAt || nowIso.slice(0, 16),
      exactLocation: inmate.activePass?.destinationAddress || inmate.establishmentId,
      circumstancesAndMeans: cleanReason,
      dutyOfficersOrEscort: user.profile.fullName,
      licenseToleranceExpiredConfirmed: true,
      sentenceCountSuspendedAt: todayIso,
      alertsDispatchedTo: ['Direção Provincial', 'Direção-Geral', 'PGR', 'Polícia Nacional / SIC'],
      captureWarrantBulletinNumber: warrantNum,
      internalInquiryNumber: inquiryNum,
      ...(isDirectorOrCommand
        ? {
            homologatedByDirectorName: user.profile.fullName,
            homologatedAt: nowIso,
            pgrPnNoticeRef: generateDeathNoticeNumber('OFC-OB', inmate.provinceId).replace(
              'OFC-OB',
              'OFC-EV'
            )
          }
        : {})
    };
    const escapeRelease: ReleaseRecord = {
      releaseId,
      inmateId,
      fullName: inmate.profile.fullName,
      matricula: inmate.profile.matricula,
      provinceId: inmate.provinceId,
      establishmentId: inmate.establishmentId,
      alvaraNumber: warrantNum,
      judgeName: user.profile.fullName,
      releaseDate: todayIso,
      reason: 'EVASAO',
      resultingStatus: 'EVADIDO',
      workflowStage: releaseStage,
      notes: `Revogação de Licença · ${cleanReason}`,
      registeredBy: user.profile.fullName,
      registeredAt: nowIso,
      ...(isDirectorOrCommand ? { approvedByDirector: user.profile.fullName } : {}),
      escapeData,
      stageHistory: [
        {
          stage: releaseStage,
          timestamp: nowIso,
          actorUid: user.uid,
          actorName: user.profile.fullName,
          actorRole: user.assignments.role,
          detail: `Licença revogada e convertida em Evasão (Art. 76.º) · Mandado ${warrantNum} · Interdição até ${banUntil}`
        }
      ]
    };
    this.releases.unshift(escapeRelease);

    const auditId = `evt-lic-esc-${Date.now()}`;
    this.movements.unshift(
      buildUnifiedMovementRecord({
        movementId: `mov-lic-esc-${Date.now()}`,
        inmateId,
        inmateName: inmate.profile.fullName,
        matricula: inmate.profile.matricula,
        provinceId: inmate.provinceId,
        establishmentId: inmate.establishmentId,
        type: 'EVASAO',
        legalBasis: 'Art. 76.º Lei n.º 8/08 — Não regresso de Licença convertido em Evasão',
        originProvinceId: inmate.provinceId,
        originEstablishmentId: inmate.establishmentId,
        originCellId: inmate.cellId,
        documentNumber: warrantNum,
        authorityOrEscort: user.profile.fullName,
        reserveOriginCell: false,
        timestamp: nowIso,
        operationStatus: 'CONCLUIDA',
        auditRefId: auditId,
        registeredByUid: user.uid,
        registeredByName: user.profile.fullName,
        notes: cleanReason
      })
    );
    this.syncNationalIndexFromInmate(inmate);
    this.auditLogs.unshift({
      eventId: auditId,
      timestamp: nowIso,
      userId: user.uid,
      userName: user.profile.fullName,
      userRole: user.assignments.role,
      userScopeProvince: inmate.provinceId,
      action: 'EXIT_LICENSE_REVOKED_TO_ESCAPE',
      targetResource: `pnap/inmates/${inmateId}`,
      details: `Licença convertida em Evasão (Art. 76.º) · Mandado ${warrantNum} · Interdição até ${banUntil}.`,
      ipAddress: '10.0.0.1 (Terminal PNAP)',
      jurisdictionStatus: 'AUTHORIZED',
      previousState: custody,
      newState: 'EVADIDO',
      furId: inmateId,
      epId: inmate.establishmentId,
      fromStatus: toCanonicalFurStatus(custody),
      toStatus: 'EVADIDO',
      event: 'CONVERTER_EVASAO',
      actorUserId: user.uid,
      docRef: warrantNum
    });
    this.notify();
    return {
      success: true,
      message: `Licença revogada e convertida em EVASÃO · Mandado ${warrantNum} emitido e interdição até ${banUntil}.`,
      inmate,
      record: escapeRelease
    };
  }

  sweepExpiredExitLicensesOffline(
    user: PnapUser,
    scope?: { provinceId?: ProvinceId; establishmentId?: string; nowMs?: number }
  ): {
    success: boolean;
    message: string;
    checkedCount: number;
    transitionedCount: number;
    transitionedInmateIds: string[];
    errors: Array<{ inmateId: string; message: string }>;
  } {
    const isCentral = user.assignments.role === 'CENTRAL_ADMIN';
    const targetProvince = scope?.provinceId || (!isCentral ? user.assignments.assignedProvinceId : undefined);
    const targetEst =
      scope?.establishmentId || (!isCentral ? user.assignments.assignedEstablishmentId : undefined);

    if (!isCentral) {
      const perm = canManageLicenseOverdueOrRevoke(user, targetProvince, targetEst);
      if (!perm.allowed) {
        return {
          success: false,
          message: `Acesso Negado: ${perm.reason}`,
          checkedCount: 0,
          transitionedCount: 0,
          transitionedInmateIds: [],
          errors: []
        };
      }
    }

    const nowMs = scope?.nowMs ?? Date.now();
    const candidates = this.inmates.filter((inm) => {
      if (this.resolveCustody(inm) !== 'EM_PASSE_EXTRAPENAL') return false;
      if (targetProvince && inm.provinceId !== targetProvince) return false;
      if (targetEst && inm.establishmentId !== targetEst) return false;
      return true;
    });

    const transitionedInmateIds: string[] = [];
    const errors: Array<{ inmateId: string; message: string }> = [];
    for (const inm of candidates) {
      if (!isExitLicenseOverdue(inm.activePass, nowMs)) {
        continue;
      }
      const res = this.flagExtrapenalPassOverdueOffline(
        user,
        inm.inmateId,
        'Varredura automática (CRON_EXPIRAR_LICENCA): data/hora limite de regresso ultrapassada.'
      );
      if (res.success) {
        transitionedInmateIds.push(inm.inmateId);
      } else {
        errors.push({ inmateId: inm.inmateId, message: res.message });
      }
    }

    return {
      success: true,
      message:
        transitionedInmateIds.length > 0
          ? `Varredura concluída: ${transitionedInmateIds.length} licença(s) vencida(s) transicionada(s) para ATRASO_LICENCA (vaga e efetivo preservados).`
          : `Varredura concluída (${candidates.length} licença(s) verificada(s)): nenhum novo atraso detetado.`,
      checkedCount: candidates.length,
      transitionedCount: transitionedInmateIds.length,
      transitionedInmateIds,
      errors
    };
  }

  // --- TRANSFERÊNCIA EM 6 AÇÕES (OFFLINE/STORE AUTORITATIVO) ---

  // Ação 1: Iniciar Pedido / Preencher Plano
  createTransferRequestOffline(
    user: PnapUser,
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
      bulletinAttached: boolean;
      bulletinSummary?: string;
      escortPlan: TransferEscortPlan;
    }
  ): { success: boolean; message: string; record?: TransferRecord } {
    const inmate = this.inmates.find((i) => i.inmateId === input.inmateId);
    if (!inmate) {
      return { success: false, message: 'Ficha Única (FUR) do recluso não encontrada.' };
    }
    const perm = canInitiateTransferRequest(user, inmate.provinceId, inmate.establishmentId);
    if (!perm.allowed) {
      return { success: false, message: `Acesso Negado: ${perm.reason}` };
    }
    if (this.resolveCustody(inmate) !== 'ATIVO_NA_UNIDADE') {
      return {
        success: false,
        message: 'Pedido recusado: o recluso deve estar ATIVO_NA_UNIDADE.'
      };
    }
    if (inmate.establishmentId === input.destinationEstablishmentId) {
      return {
        success: false,
        message: 'A unidade de destino deve ser diferente da unidade de origem.'
      };
    }
    if (!input.bulletinAttached || !input.justification.trim()) {
      return {
        success: false,
        message: 'Fundamento/justificação e Boletim da FUR anexado são obrigatórios.'
      };
    }
    if (input.escortPlan?.plannedDepartureDate) {
      const noticeEval = evaluateEscortAdvanceNoticeHours(input.escortPlan.plannedDepartureDate);
      if (
        !noticeEval.meets24hRule &&
        (!input.escortPlan.isUrgentTransfer || !input.escortPlan.urgencyJustification?.trim())
      ) {
        return {
          success: false,
          message:
            'NEP Art. 47.º/50.º: O plano de escolta exige antecedência mínima de 24 horas ou declaração de Urgência Fundamentada.'
        };
      }
    }
    const alreadyOpen = this.physicalTransfers.find(
      (t) => t.inmateId === inmate.inmateId && isTransferOpenStatus(t.status)
    );
    if (alreadyOpen) {
      return {
        success: false,
        message: `Já existe transferência em curso (${alreadyOpen.transferId} · ${alreadyOpen.status}) para este recluso.`
      };
    }

    const nowIso = new Date().toISOString();
    const transferId = `trf-${Date.now()}`;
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
    const leaderLabel = [input.escortPlan.escortLeaderRank, input.escortPlan.escortLeaderName]
      .filter(Boolean)
      .join(' ');
    const newTransfer: TransferRecord = {
      transferId,
      inmateId: inmate.inmateId,
      inmateName: inmate.profile.fullName,
      matricula: inmate.profile.matricula,
      originProvinceId: inmate.provinceId,
      originEstablishmentId: inmate.establishmentId,
      destinationProvinceId: input.destinationProvinceId,
      destinationEstablishmentId: input.destinationEstablishmentId,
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
      requestDate: nowIso.split('T')[0],
      status: 'PENDENTE',
      stage: 'REQUESTED',
      requestedByUid: user.uid,
      requestedByName: user.profile.fullName,
      bulletinAttached: true,
      bulletinSummary:
        input.bulletinSummary?.trim() ||
        `FUR ${inmate.profile.matricula} · Proc. ${inmate.admission?.processNumber || 'N/D'}`,
      biographicBulletinSnapshot,
      escortPlan: input.escortPlan,
      routeIncidents: [],
      justification: input.justification.trim(),
      securityEscort: `${input.escortPlan.escortTeam} (Chefe: ${leaderLabel})`,
      authorizedBy: 'Aguarda Homologação da Direção'
    };

    inmate.pendingTransferId = transferId;
    inmate.updatedAt = nowIso;
    inmate.updatedBy = user.profile.fullName;
    this.physicalTransfers.unshift(newTransfer);

    this.auditLogs.unshift({
      eventId: `evt-trf-req-${Date.now()}`,
      timestamp: nowIso,
      userId: user.uid,
      userName: user.profile.fullName,
      userRole: user.assignments.role,
      userScopeProvince: inmate.provinceId,
      action: 'TRANSFER_REQUEST_INITIATED',
      targetResource: `pnap/transfers/${transferId}`,
      details: `Pedido de Transferência [${newTransfer.transferModality}] instruído na origem: ${inmate.profile.fullName} (${inmate.establishmentId} ➔ ${input.destinationEstablishmentId}). Efetivo mantido.`,
      ipAddress: '10.0.0.1 (Terminal PNAP)',
      jurisdictionStatus: 'AUTHORIZED'
    });
    this.notify();
    return {
      success: true,
      message: `Pedido de transferência ${transferId} instruído. Aguarda homologação do Diretor.`,
      record: newTransfer
    };
  }

  // Ação 2: Aprovar / Homologar Transferência (Exclusivo Diretor)
  approveTransferOffline(
    user: PnapUser,
    transferId: string,
    input: { decision: 'APPROVE' | 'REJECT'; dispatchOrderNumber?: string; rejectedReason?: string }
  ): { success: boolean; message: string; record?: TransferRecord } {
    const trf = this.physicalTransfers.find((t) => t.transferId === transferId);
    if (!trf) return { success: false, message: 'Transferência não encontrada.' };

    const perm = canApproveTransfer(user, trf);
    if (!perm.allowed) {
      return { success: false, message: `Acesso Negado: ${perm.reason}` };
    }
    if (trf.status !== 'PENDENTE') {
      return {
        success: false,
        message: `Apenas pedidos PENDENTE podem ser homologados (atual: ${trf.status}).`
      };
    }

    const nowIso = new Date().toISOString();
    if (input.decision === 'REJECT') {
      trf.status = 'REJEITADO';
      trf.stage = 'REJECTED';
      trf.rejectedAt = nowIso;
      trf.rejectedBy = user.profile.fullName;
      trf.rejectedReason = input.rejectedReason?.trim() || 'Indeferido pela Direção.';
      trf.authorizedBy = `Rejeitado por ${user.profile.fullName}`;
      const inm = this.inmates.find((i) => i.inmateId === trf.inmateId);
      if (inm && inm.pendingTransferId === transferId) delete inm.pendingTransferId;

      this.auditLogs.unshift({
        eventId: `evt-trf-rej-${Date.now()}`,
        timestamp: nowIso,
        userId: user.uid,
        userName: user.profile.fullName,
        userRole: user.assignments.role,
        userScopeProvince: trf.originProvinceId,
        action: 'TRANSFER_REJECTED_BY_DIRECTOR',
        targetResource: `pnap/transfers/${transferId}`,
        details: `Transferência ${transferId} indeferida: ${trf.rejectedReason}`,
        ipAddress: '10.0.0.1 (Terminal PNAP)',
        jurisdictionStatus: 'AUTHORIZED'
      });
      this.notify();
      return { success: true, message: `Transferência ${transferId} rejeitada pela Direção.`, record: trf };
    }

    const orderNum =
      input.dispatchOrderNumber?.trim() || generateDispatchOrderNumber(trf.originProvinceId);
    const sigHash = generateDigitalSignatureHash(user, transferId, nowIso);
    trf.status = 'AUTORIZADA';
    trf.stage = 'APPROVED';
    trf.approvedAt = nowIso;
    trf.approvedBy = user.profile.fullName;
    trf.approvedByUid = user.uid;
    trf.approvedByRole = user.assignments.role;
    trf.dispatchOrderNumber = orderNum;
    trf.digitalSignatureHash = sigHash;
    trf.authorizedBy = `${user.profile.fullName} (${sigHash})`;

    this.auditLogs.unshift({
      eventId: `evt-trf-app-${Date.now()}`,
      timestamp: nowIso,
      userId: user.uid,
      userName: user.profile.fullName,
      userRole: user.assignments.role,
      userScopeProvince: trf.originProvinceId,
      action: 'TRANSFER_APPROVED_HOMOLOGATED',
      targetResource: `pnap/transfers/${transferId}`,
      details: `Despacho ${orderNum} homologado e assinado digitalmente (${sigHash}).`,
      ipAddress: '10.0.0.1 (Terminal PNAP)',
      jurisdictionStatus: 'AUTHORIZED'
    });
    this.notify();
    return {
      success: true,
      message: `Transferência homologada (${orderNum}) · Assinatura ${sigHash}.`,
      record: trf
    };
  }

  // Ação 3: Emitir Guia de Marcha (após estado = Autorizada)
  issueMarchingOrderOffline(
    user: PnapUser,
    transferId: string,
    input?: {
      guiaMarchaNumber?: string;
      routeNotes?: string;
      originCheckout?: TransferOriginCheckoutData;
    }
  ): { success: boolean; message: string; record?: TransferRecord } {
    const trf = this.physicalTransfers.find((t) => t.transferId === transferId);
    if (!trf) return { success: false, message: 'Transferência não encontrada.' };

    const perm = canIssueMarchingOrder(user, trf);
    if (!perm.allowed) {
      return { success: false, message: `Acesso Negado: ${perm.reason}` };
    }
    if (!isTransferApprovedStatus(trf.status)) {
      return {
        success: false,
        message: 'A Guia de Marcha só pode ser emitida após estado = Autorizada.'
      };
    }
    if (input?.originCheckout) {
      if (
        !input.originCheckout.physicalDigitalProcessChecked ||
        !input.originCheckout.disciplinaryRecordChecked ||
        !input.originCheckout.medicalChartChecked
      ) {
        return {
          success: false,
          message:
            'Controlo Penal e Espólio: confirme o processo individual, registo disciplinar e prontuário médico.'
        };
      }
    }

    const nowIso = new Date().toISOString();
    const guiaNumber =
      input?.guiaMarchaNumber?.trim() || generateGuiaMarchaNumber(trf.originProvinceId);

    trf.status = 'GUIA_EMITIDA';
    trf.stage = 'MARCHING_ORDER_ISSUED';
    trf.guiaMarchaNumber = guiaNumber;
    trf.guiaMarchaIssuedAt = nowIso;
    trf.guiaMarchaIssuedBy = user.profile.fullName;
    trf.guiaMarchaIssuedByUid = user.uid;
    if (input?.originCheckout) {
      trf.originCheckout = {
        ...input.originCheckout,
        personalBelongings: input.originCheckout.personalBelongings?.trim() || 'Sem bens declarados',
        inmateAccountBalanceAoa: Number(input.originCheckout.inmateAccountBalanceAoa) || 0,
        financialTransferConfirmed: Boolean(input.originCheckout.financialTransferConfirmed)
      };
    }
    if (input?.routeNotes?.trim() && trf.escortPlan) {
      trf.escortPlan = { ...trf.escortPlan, routeNotes: input.routeNotes.trim() };
    }

    const inm = this.inmates.find((i) => i.inmateId === trf.inmateId);
    if (inm) {
      inm.documents = [
        {
          documentId: `doc-gm-${Date.now()}`,
          title: `Guia de Marcha ${guiaNumber} (${trf.originEstablishmentId} ➔ ${trf.destinationEstablishmentId})`,
          type: 'GUIA_CONDUCAO',
          uploadDate: nowIso.split('T')[0],
          fileSize: 'Oficial PNAP'
        },
        ...(inm.documents || [])
      ];
    }

    this.auditLogs.unshift({
      eventId: `evt-trf-gm-${Date.now()}`,
      timestamp: nowIso,
      userId: user.uid,
      userName: user.profile.fullName,
      userRole: user.assignments.role,
      userScopeProvince: trf.originProvinceId,
      action: 'TRANSFER_GUIA_MARCHA_ISSUED',
      targetResource: `pnap/transfers/${transferId}`,
      details: `Guia de Marcha ${guiaNumber} emitida para ${trf.inmateName}. Aguarda saída física na Portaria.`,
      ipAddress: '10.0.0.1 (Terminal PNAP)',
      jurisdictionStatus: 'AUTHORIZED'
    });
    this.notify();
    return {
      success: true,
      message: `Guia de Marcha ${guiaNumber} emitida. Pronta para registo na Portaria.`,
      record: trf
    };
  }

  // Ação 4: Registar Saída Física Portaria -> Em Trânsito (PRESERVA EFETIVO NA ORIGEM)
  physicalExitTransferOffline(
    user: PnapUser,
    transferId: string,
    input?: { exitDate?: string; gateNotes?: string; escortLeaderName?: string }
  ): { success: boolean; message: string; record?: TransferRecord } {
    const trf = this.physicalTransfers.find((t) => t.transferId === transferId);
    if (!trf) return { success: false, message: 'Transferência não encontrada.' };

    const perm = canRegisterPhysicalTransferExit(user, trf);
    if (!perm.allowed) {
      return { success: false, message: `Acesso Negado: ${perm.reason}` };
    }
    if (trf.status !== 'GUIA_EMITIDA') {
      return {
        success: false,
        message: 'A saída física exige emissão prévia da Guia de Marcha.'
      };
    }

    const inmate = this.inmates.find((i) => i.inmateId === trf.inmateId);
    const currentCustody = inmate ? this.resolveCustody(inmate) : 'ATIVO_NA_UNIDADE';
    const exitTrfTransition = evaluateFurTransition(currentCustody, 'SAIR_TRANSFERENCIA');
    if (inmate && !exitTrfTransition.allowed) {
      return {
        success: false,
        message:
          exitTrfTransition.reason ||
          `Saída recusada: recluso encontra-se em ${currentCustody}.`
      };
    }

    const nowIso = new Date().toISOString();
    const effectiveDate = input?.exitDate?.trim() || nowIso.split('T')[0];
    const guiaRef = trf.guiaMarchaNumber || trf.transferId;

    trf.status = 'EM_TRANSITO';
    trf.stage = 'DISPATCHED';
    trf.physicalExitAt = nowIso;
    trf.physicalExitBy = user.profile.fullName;
    trf.physicalExitByUid = user.uid;
    if (input?.gateNotes?.trim()) trf.physicalExitGateNotes = input.gateNotes.trim();
    if (input?.escortLeaderName?.trim() && trf.escortPlan) {
      trf.escortPlan = { ...trf.escortPlan, escortLeaderName: input.escortLeaderName.trim() };
    }
    trf.dispatchedAt = nowIso;
    trf.dispatchedBy = user.profile.fullName;

    if (inmate) {
      const originEst = (this.establishments[trf.originProvinceId] || []).find(
        (e) => e.establishmentId === trf.originEstablishmentId
      );
      // Liberta cela física imediatamente na Portaria de origem, preservando o efetivo oficial até Check-in no destino
      vacateCellOnlyOffline(originEst, inmate.inmateId, inmate.cellId);

      const cycles = this.ensureCycles(inmate);
      inmate.admissionCycles = cycles.map((c) =>
        c.status === 'ATIVO'
          ? {
              ...c,
              status: 'ENCERRADO' as const,
              exitDate: effectiveDate,
              exitReason: 'TRANSFERENCIA_DESPACHO' as const,
              exitDocumentNumber: guiaRef
            }
          : c
      );
      inmate.currentStatus = 'TRANSFERIDO';
      inmate.custodyState = 'EM_TRANSITO_TRANSFERENCIA';
      inmate.pendingTransferId = transferId;
      inmate.lastExitModality = 'TRANSFERENCIA';
      inmate.lastExitDate = effectiveDate;
      inmate.lastExitDocumentNumber = guiaRef;
      inmate.version = (inmate.version || 1) + 1;
      inmate.lastMovementAt = nowIso;
      inmate.updatedAt = nowIso;
      inmate.updatedBy = user.profile.fullName;
      this.syncNationalIndexFromInmate(inmate);
    }

    const gateAuditId = `evt-trf-gate-${Date.now()}`;
    // Registo no Ledger Unificado: cela física libertada (reserveOriginCell=false), efetivo preservado na origem até Check-in
    this.movements.unshift(
      buildUnifiedMovementRecord({
        movementId: `mov-trf-exit-${Date.now()}`,
        inmateId: trf.inmateId,
        inmateName: trf.inmateName,
        matricula: trf.matricula,
        provinceId: trf.originProvinceId,
        establishmentId: trf.originEstablishmentId,
        ...(inmate ? {
          originPavilionId: inmate.pavilionId,
          originBlockId: inmate.blockId,
          originCellId: inmate.cellId
        } : {}),
        originProvinceId: trf.originProvinceId,
        originEstablishmentId: trf.originEstablishmentId,
        targetProvinceId: trf.destinationProvinceId,
        targetEstablishmentId: trf.destinationEstablishmentId,
        destinationLabel: `${trf.destinationEstablishmentId} (${trf.destinationProvinceId.toUpperCase()})`,
        type: 'TRANSFERENCIA_DESPACHO',
        legalBasis: `Transferência (${trf.transferModality || 'DEFINITIVA'}): ${trf.justification}`,
        documentNumber: guiaRef,
        authorityOrEscort: trf.securityEscort,
        reserveOriginCell: false,
        timestamp: nowIso,
        startedAt: nowIso,
        operationStatus: 'EM_TRANSITO',
        transferModality: trf.transferModality || 'DEFINITIVA',
        auditRefId: gateAuditId,
        registeredByUid: user.uid,
        registeredByName: user.profile.fullName,
        ...(input?.gateNotes?.trim() ? { notes: input.gateNotes.trim() } : {})
      })
    );

    this.releases.unshift({
      releaseId: `rel-trf-${Date.now()}`,
      inmateId: trf.inmateId,
      fullName: trf.inmateName,
      matricula: trf.matricula,
      provinceId: trf.originProvinceId,
      establishmentId: trf.originEstablishmentId,
      alvaraNumber: guiaRef,
      judgeName: trf.securityEscort,
      releaseDate: effectiveDate,
      reason: 'TRANSFERENCIA',
      resultingStatus: 'TRANSFERIDO',
      destinationProvinceId: trf.destinationProvinceId,
      destinationEstablishmentId: trf.destinationEstablishmentId,
      notes: 'Saída Física Portaria · Em Trânsito (cela libertada; efetivo mantido na origem até Check-in).',
      registeredBy: user.profile.fullName,
      registeredAt: nowIso
    });

    this.auditLogs.unshift({
      eventId: gateAuditId,
      timestamp: nowIso,
      userId: user.uid,
      userName: user.profile.fullName,
      userRole: user.assignments.role,
      userScopeProvince: trf.originProvinceId,
      action: 'TRANSFER_PHYSICAL_EXIT_GATE',
      targetResource: `pnap/transfers/${transferId}`,
      details: `Saída Física (Portaria) · Guia ${guiaRef}: ${trf.inmateName} em EM_TRANSITO_TRANSFERENCIA (cela física libertada; efetivo mantido na origem até Confirmar Receção).`,
      ipAddress: '10.0.0.1 (Terminal PNAP)',
      jurisdictionStatus: 'AUTHORIZED',
      previousState: currentCustody,
      newState: 'EM_TRANSITO_TRANSFERENCIA',
      furId: trf.inmateId,
      epId: trf.originEstablishmentId,
      fromStatus: toCanonicalFurStatus(currentCustody),
      toStatus: 'EM_TRANSITO_TRANSFERENCIA',
      event: 'SAIR_TRANSFERENCIA',
      actorUserId: user.uid,
      docRef: guiaRef
    });
    this.notify();
    return {
      success: true,
      message: `Saída física registada na Portaria: ${trf.inmateName} está EM TRÂNSITO (cela libertada; efetivo da origem preservado até Check-in no destino).`,
      record: trf
    };
  }

  // Ação 5: Confirmar Receção (Check-in no Destino — baixa efetivo da origem e ativa no destino)
  receiveTransferOffline(
    user: PnapUser,
    transferId: string,
    input?: {
      targetPavilionId?: string;
      targetBlockId?: string;
      targetCellId?: string;
      checkInVerification?: TransferCheckInVerification;
      notes?: string;
    }
  ): { success: boolean; message: string } {
    const trf = this.physicalTransfers.find((t) => t.transferId === transferId);
    if (!trf) return { success: false, message: 'Guia de transferência não encontrada.' };

    const perm = canConfirmTransferReception(user, trf);
    if (!perm.allowed) {
      return { success: false, message: `Acesso Negado: ${perm.reason}` };
    }
    if (trf.status !== 'EM_TRANSITO' && trf.stage !== 'DISPATCHED') {
      return {
        success: false,
        message: `Check-in recusado: transferência está em ${trf.status} (esperado EM_TRANSITO).`
      };
    }

    if (input?.checkInVerification) {
      if (
        !input.checkInVerification.identityVerified ||
        !input.checkInVerification.guiaMarchaChecked ||
        !input.checkInVerification.belongingsChecked ||
        input.checkInVerification.individualProcessChecked === false ||
        input.checkInVerification.accountBalanceVerified === false
      ) {
        return {
          success: false,
          message:
            'Check-in exige conferência de Identidade, Guia de Marcha, Processo Individual, Espólio e Saldo.'
        };
      }
    }

    const nowIso = new Date().toISOString();
    const prevStatus = trf.status;
    const prevStage = trf.stage;
    const inmate = this.inmates.find((i) => i.inmateId === trf.inmateId);
    const recvFromCustody = inmate ? this.resolveCustody(inmate) : 'EM_TRANSITO_TRANSFERENCIA';
    const recvTransition = evaluateFurTransition(recvFromCustody, 'CONFIRMAR_RECEPCAO');
    if (inmate && !recvTransition.allowed) {
      return {
        success: false,
        message:
          recvTransition.reason ||
          `Check-in recusado: FUR em estado ${recvFromCustody}.`
      };
    }

    const originProv: ProvinceId = inmate?.provinceId || trf.originProvinceId;
    const originEstId: string = inmate?.establishmentId || trf.originEstablishmentId;
    const originCell = inmate?.cellId;

    // 1. Alocar vaga no estabelecimento de destino
    const destEstList = this.establishments[trf.destinationProvinceId] || [];
    const destEstIdx = destEstList.findIndex(
      (e) => e.establishmentId === trf.destinationEstablishmentId
    );
    let allocatedInfo:
      | {
          pavilionId: string;
          blockId: string;
          cellId: string;
          allocationType: 'DEFINITIVA' | 'PROVISORIA';
          pendingDefinitiveCell: boolean;
          physicalLocationLabel: string;
        }
      | undefined;

    if (destEstIdx >= 0 && inmate) {
      const trfAlloc = allocateCellOrProvisional(destEstList[destEstIdx], {
        inmateId: inmate.inmateId,
        gender: inmate.profile.gender,
        legalStatus: inmate.consolidatedLegalStatus || inmate.legal.legalStatus,
        dateOfBirth: inmate.profile.dateOfBirth,
        ageYears: inmate.profile.ageYearsAtEntry,
        preferredPavilionId: input?.targetPavilionId,
        preferredBlockId: input?.targetBlockId,
        preferredCellId: input?.targetCellId
      });
      if (!trfAlloc.ok) {
        return { success: false, message: trfAlloc.message };
      }
      destEstList[destEstIdx] = trfAlloc.updatedEst;
      allocatedInfo = {
        pavilionId: trfAlloc.pavilionId,
        blockId: trfAlloc.blockId,
        cellId: trfAlloc.cellId,
        allocationType: trfAlloc.allocationType,
        pendingDefinitiveCell: trfAlloc.pendingDefinitiveCell,
        physicalLocationLabel: trfAlloc.physicalLocationLabel
      };
    } else if (destEstIdx >= 0) {
      destEstList[destEstIdx] = {
        ...destEstList[destEstIdx],
        activeInmatesCount: (destEstList[destEstIdx].activeInmatesCount || 0) + 1
      };
    }

    // 2. Baixar efetivo oficial na unidade de origem (cela já foi libertada na portaria; suporta legados com reserveOriginCell=true sem duplo decremento)
    const legacyReservedCell = this.movements.some(
      (m) =>
        m.inmateId === trf.inmateId &&
        m.type === 'TRANSFERENCIA_DESPACHO' &&
        m.operationStatus === 'EM_TRANSITO' &&
        m.reserveOriginCell === true
    );
    const originEstList = this.establishments[originProv] || [];
    const originEstIdx = originEstList.findIndex((e) => e.establishmentId === originEstId);
    if (originEstIdx >= 0) {
      const origEst = originEstList[originEstIdx];
      if (legacyReservedCell) {
        vacateCellOnlyOffline(origEst, trf.inmateId, originCell);
      }
      origEst.activeInmatesCount = Math.max(0, (origEst.activeInmatesCount || 0) - 1);
    }

    // 3. Atualizar estatísticas provinciais (somente se interprovincial; intraprovincial saldo província é 0)
    const sameProvince = originProv === trf.destinationProvinceId;
    if (!sameProvince) {
      const legalSt = inmate?.consolidatedLegalStatus || inmate?.legal.legalStatus || 'PREVENTIVO';
      const isPrev = legalSt === 'PREVENTIVO' || legalSt === 'RECORRENTE';
      const gender = inmate?.profile.gender || 'M';

      const prevOrigStats = this.getProvinceStats(originProv);
      const nextOrigActive = Math.max(0, prevOrigStats.activeInmates - 1);
      this.provinceStats[originProv] = {
        ...prevOrigStats,
        activeInmates: nextOrigActive,
        availableSpots: Math.max(0, prevOrigStats.totalCapacity - nextOrigActive),
        occupancyRate:
          prevOrigStats.totalCapacity > 0
            ? Math.round((nextOrigActive / prevOrigStats.totalCapacity) * 100)
            : 0,
        preventiveCount: isPrev
          ? Math.max(0, prevOrigStats.preventiveCount - 1)
          : prevOrigStats.preventiveCount,
        convictedCount: !isPrev
          ? Math.max(0, prevOrigStats.convictedCount - 1)
          : prevOrigStats.convictedCount,
        maleCount: gender === 'M' ? Math.max(0, prevOrigStats.maleCount - 1) : prevOrigStats.maleCount,
        femaleCount:
          gender === 'F' ? Math.max(0, prevOrigStats.femaleCount - 1) : prevOrigStats.femaleCount
      };

      const prevDestStats = this.getProvinceStats(trf.destinationProvinceId);
      const nextDestActive = prevDestStats.activeInmates + 1;
      this.provinceStats[trf.destinationProvinceId] = {
        ...prevDestStats,
        activeInmates: nextDestActive,
        availableSpots: Math.max(0, prevDestStats.totalCapacity - nextDestActive),
        occupancyRate:
          prevDestStats.totalCapacity > 0
            ? Math.round((nextDestActive / prevDestStats.totalCapacity) * 100)
            : 0,
        preventiveCount: isPrev ? prevDestStats.preventiveCount + 1 : prevDestStats.preventiveCount,
        convictedCount: !isPrev ? prevDestStats.convictedCount + 1 : prevDestStats.convictedCount,
        maleCount: gender === 'M' ? prevDestStats.maleCount + 1 : prevDestStats.maleCount,
        femaleCount: gender === 'F' ? prevDestStats.femaleCount + 1 : prevDestStats.femaleCount
      };
    }

    trf.status = 'CONCLUIDO';
    trf.stage = 'RECEIVED';
    trf.receivedAt = nowIso;
    trf.receivedBy = user.profile.fullName;
    trf.receivedByUid = user.uid;
    trf.checkInVerification = input?.checkInVerification || {
      identityVerified: true,
      guiaMarchaChecked: true,
      belongingsChecked: true
    };
    if (allocatedInfo) {
      trf.targetPavilionId = allocatedInfo.pavilionId;
      trf.targetBlockId = allocatedInfo.blockId;
      trf.targetCellId = allocatedInfo.cellId;
    }

    if (inmate) {
      if (allocatedInfo) {
        inmate.pavilionId = allocatedInfo.pavilionId;
        inmate.blockId = allocatedInfo.blockId;
        inmate.cellId = allocatedInfo.cellId;
        inmate.admission = {
          ...inmate.admission,
          allocationType: allocatedInfo.allocationType,
          pendingDefinitiveCell: allocatedInfo.pendingDefinitiveCell,
          physicalLocationLabel: allocatedInfo.physicalLocationLabel
        };
      }
      const prevCycles = this.ensureCycles(inmate);
      inmate.provinceId = trf.destinationProvinceId;
      inmate.establishmentId = trf.destinationEstablishmentId;
      inmate.currentStatus = 'ATIVO';
      inmate.custodyState = 'ATIVO_NA_UNIDADE';
      delete inmate.pendingTransferId;
      inmate.admissionCycles = [
        ...prevCycles,
        {
          cycleId: `cyc-trf-${Date.now()}`,
          cycleNumber: prevCycles.length + 1,
          entryReason: 'TRANSFERENCIA_RECEPCAO',
          entryDate: nowIso.split('T')[0],
          provinceId: trf.destinationProvinceId,
          establishmentId: trf.destinationEstablishmentId,
          processNumbers: [inmate.admission?.processNumber || ''],
          status: 'ATIVO',
          registeredBy: user.profile.fullName
        }
      ];
      inmate.version = (inmate.version || 1) + 1;
      inmate.lastMovementAt = nowIso;
      inmate.updatedAt = nowIso;
      inmate.updatedBy = user.profile.fullName;
      this.syncNationalIndexFromInmate(inmate);
    }

    // Evitar unused var warning
    void prevStatus;
    void prevStage;

    // Fechar registo de trânsito correspondente, se existir na base unificada, e gravar receção
    this.movements = this.movements.map((m) =>
      m.inmateId === trf.inmateId &&
      m.type === 'TRANSFERENCIA_DESPACHO' &&
      m.operationStatus === 'EM_TRANSITO'
        ? {
            ...m,
            operationStatus: 'CONCLUIDA',
            completedAt: nowIso,
            receptionConfirmedAt: nowIso,
            receptionConfirmedByUid: user.uid,
            receptionConfirmedByName: user.profile.fullName
          }
        : m
    );

    const trfAuditId = `evt-trf-rec-${Date.now()}`;
    this.movements.unshift(
      buildUnifiedMovementRecord({
        movementId: `mov-trf-rec-${Date.now()}`,
        inmateId: trf.inmateId,
        inmateName: trf.inmateName,
        matricula: trf.matricula,
        provinceId: trf.destinationProvinceId,
        establishmentId: trf.destinationEstablishmentId,
        type: 'TRANSFERENCIA_RECEPCAO',
        legalBasis: trf.justification,
        originProvinceId: originProv,
        originEstablishmentId: originEstId,
        originCellId: originCell,
        targetProvinceId: trf.destinationProvinceId,
        targetEstablishmentId: trf.destinationEstablishmentId,
        ...(inmate
          ? {
              targetPavilionId: inmate.pavilionId,
              targetBlockId: inmate.blockId,
              targetCellId: inmate.cellId
            }
          : {}),
        documentNumber: trf.guiaMarchaNumber || trf.transferId.toUpperCase(),
        authorityOrEscort: trf.securityEscort,
        reserveOriginCell: false,
        timestamp: nowIso,
        startedAt: trf.physicalExitAt || trf.dispatchedAt || `${trf.requestDate}T08:00:00Z`,
        completedAt: nowIso,
        operationStatus: 'CONCLUIDA',
        receptionConfirmedAt: nowIso,
        receptionConfirmedByUid: user.uid,
        receptionConfirmedByName: user.profile.fullName,
        transferModality: trf.transferModality || 'DEFINITIVA',
        auditRefId: trfAuditId,
        registeredByUid: user.uid,
        registeredByName: user.profile.fullName,
        notes:
          input?.notes?.trim() || trf.checkInVerification.belongingsNotes?.trim() || undefined
      })
    );

    this.auditLogs.unshift({
      eventId: trfAuditId,
      timestamp: nowIso,
      userId: user.uid,
      userName: user.profile.fullName,
      userRole: user.assignments.role,
      userScopeProvince: trf.destinationProvinceId,
      action: 'INMATE_TRANSFER_RECEIVED',
      targetResource: `pnap/transfers/${trf.transferId}`,
      details: `Check-in confirmado no Destino: ${trf.inmateName} (${trf.matricula}) baixado da origem (${originEstId}) e alocado em ${trf.destinationEstablishmentId} (${trf.destinationProvinceId.toUpperCase()}).`,
      ipAddress: '10.0.0.1 (Terminal PNAP)',
      jurisdictionStatus: 'AUTHORIZED',
      previousState: recvFromCustody,
      newState: 'ATIVO_NA_UNIDADE',
      furId: trf.inmateId,
      epId: trf.destinationEstablishmentId,
      fromStatus: toCanonicalFurStatus(recvFromCustody),
      toStatus: 'INTERNADO_ATIVO',
      event: 'CONFIRMAR_RECEPCAO',
      actorUserId: user.uid,
      docRef: trf.guiaMarchaNumber || trf.transferId
    });
    this.notify();
    return {
      success: true,
      message: `Check-in confirmado em ${trf.destinationEstablishmentId}: efetivo transferido da origem (-1) para o destino (+1).`
    };
  }

  // Ação 6: Registar Ocorrência / Auto de Notícia de Percurso
  registerTransferIncidentOffline(
    user: PnapUser,
    transferId: string,
    input: {
      type: TransferRouteIncident['type'];
      severity: TransferRouteIncident['severity'];
      location?: string;
      description: string;
      actionsTaken: string;
    }
  ): { success: boolean; message: string; incident?: TransferRouteIncident } {
    const trf = this.physicalTransfers.find((t) => t.transferId === transferId);
    if (!trf) return { success: false, message: 'Transferência não encontrada.' };

    const perm = canRegisterTransferIncident(user, trf);
    if (!perm.allowed) {
      return { success: false, message: `Acesso Negado: ${perm.reason}` };
    }
    if (!input.description.trim() || !input.actionsTaken.trim()) {
      return {
        success: false,
        message: 'Preencha a descrição da ocorrência e as medidas tomadas para o Auto de Notícia.'
      };
    }

    const nowIso = new Date().toISOString();
    const incident: TransferRouteIncident = {
      incidentId: `inc-trf-${Date.now()}`,
      date: nowIso,
      type: input.type || 'OUTRO',
      severity: input.severity || 'MEDIA',
      ...(input.location?.trim() ? { location: input.location.trim() } : {}),
      description: input.description.trim(),
      actionsTaken: input.actionsTaken.trim(),
      reportedByUid: user.uid,
      reportedByName: user.profile.fullName,
      reportedByRole: user.assignments.role
    };
    trf.routeIncidents = [incident, ...(trf.routeIncidents || [])];

    const inmate = this.inmates.find((i) => i.inmateId === trf.inmateId);
    if (inmate) {
      inmate.incidents = [
        {
          incidentId: incident.incidentId,
          date: nowIso.split('T')[0],
          type: input.type === 'TENTATIVA_FUGA' ? 'TENTATIVA_FUGA' : 'OUTRO',
          severity: incident.severity,
          description: `[Percurso Transferência ${trf.guiaMarchaNumber || transferId}${incident.location ? ` · ${incident.location}` : ''}] ${incident.description}`,
          actionsTaken: incident.actionsTaken,
          reportedBy: `${user.profile.fullName} (${user.assignments.role})`,
          source: 'INTERNO'
        },
        ...(inmate.incidents || [])
      ];
      inmate.updatedAt = nowIso;
      inmate.updatedBy = user.profile.fullName;
    }

    this.auditLogs.unshift({
      eventId: `evt-trf-inc-${Date.now()}`,
      timestamp: nowIso,
      userId: user.uid,
      userName: user.profile.fullName,
      userRole: user.assignments.role,
      userScopeProvince: trf.originProvinceId,
      action: 'TRANSFER_ROUTE_INCIDENT',
      targetResource: `pnap/transfers/${transferId}`,
      details: `Auto de Notícia [${incident.type} / ${incident.severity}] registado na transferência ${transferId}: ${incident.description}`,
      ipAddress: '10.0.0.1 (Terminal PNAP)',
      jurisdictionStatus: 'AUTHORIZED'
    });
    this.notify();
    return {
      success: true,
      message: `Auto de Notícia registado na guia ${trf.guiaMarchaNumber || transferId} e averbado na FUR.`,
      incident
    };
  }

  registerTemporaryMovementOffline(
    user: PnapUser,
    inmateId: string,
    input: {
      type: Extract<
        MovementType,
        | 'SAIDA_DILIGENCIA'
        | 'RETORNO_DILIGENCIA'
        | 'HOSPITALIZACAO_EXTERNA'
        | 'RETORNO_HOSPITAL'
        | 'SAIDA_ATIVIDADE_PRODUTIVA'
        | 'RETORNO_ATIVIDADE_PRODUTIVA'
      >;
      documentNumber: string;
      authorityOrEscort: string;
      destinationLabel?: string;
      notes?: string;
    }
  ): { success: boolean; message: string; inmate?: Inmate; movement?: MovementRecord } {
    const inmate = this.inmates.find((i) => i.inmateId === inmateId);
    if (!inmate) return { success: false, message: 'FUR não encontrada.' };
    if (!this.canOperateProvince(user, inmate.provinceId)) {
      return { success: false, message: 'Sem jurisdição provincial para movimentação temporária.' };
    }
    const current = this.resolveCustody(inmate);
    if (current === 'FALECIDO' || inmate.isTerminalClosure) {
      return { success: false, message: 'FUR encerrada por óbito confirmado.' };
    }

    const rules: Record<
      typeof input.type,
      { allowedFrom: CustodyState[]; target: CustodyState; furEvent: FurEvent }
    > = {
      SAIDA_DILIGENCIA: {
        allowedFrom: ['ATIVO_NA_UNIDADE'],
        target: 'EM_DILIGENCIA_EXTERNA',
        furEvent: 'INICIAR_CONDUCAO'
      },
      RETORNO_DILIGENCIA: {
        allowedFrom: ['EM_DILIGENCIA_EXTERNA'],
        target: 'ATIVO_NA_UNIDADE',
        furEvent: 'RETORNAR_CONDUCAO'
      },
      HOSPITALIZACAO_EXTERNA: {
        allowedFrom: ['ATIVO_NA_UNIDADE', 'EM_DILIGENCIA_EXTERNA'],
        target: 'HOSPITALIZADO_EXTERNO',
        furEvent: 'INICIAR_CONDUCAO'
      },
      RETORNO_HOSPITAL: {
        allowedFrom: ['HOSPITALIZADO_EXTERNO'],
        target: 'ATIVO_NA_UNIDADE',
        furEvent: 'RETORNAR_CONDUCAO'
      },
      SAIDA_ATIVIDADE_PRODUTIVA: {
        allowedFrom: ['ATIVO_NA_UNIDADE'],
        target: 'EM_ATIVIDADE_PRODUTIVA_EXTERNA',
        furEvent: 'INICIAR_CONDUCAO'
      },
      RETORNO_ATIVIDADE_PRODUTIVA: {
        allowedFrom: ['EM_ATIVIDADE_PRODUTIVA_EXTERNA'],
        target: 'ATIVO_NA_UNIDADE',
        furEvent: 'RETORNAR_CONDUCAO'
      }
    };

    const rule = rules[input.type];
    if (!rule.allowedFrom.includes(current)) {
      return {
        success: false,
        message: `Transição inválida para ${input.type}: estado atual é ${current}.`
      };
    }
    if (
      !(input.type === 'HOSPITALIZACAO_EXTERNA' && current === 'EM_DILIGENCIA_EXTERNA')
    ) {
      const movEval = evaluateFurTransition(current, rule.furEvent);
      if (!movEval.allowed) {
        return { success: false, message: movEval.reason || `Transição inválida para ${input.type}.` };
      }
    }

    const nowIso = new Date().toISOString();
    inmate.custodyState = rule.target;
    inmate.currentStatus = 'ATIVO';
    inmate.lastMovementAt = nowIso;
    inmate.version = (inmate.version || 1) + 1;
    inmate.updatedAt = nowIso;
    inmate.updatedBy = user.profile.fullName;

    const movAuditId = `evt-mov-${Date.now()}`;
    const isReturnMov =
      input.type === 'RETORNO_DILIGENCIA' ||
      input.type === 'RETORNO_HOSPITAL' ||
      input.type === 'RETORNO_ATIVIDADE_PRODUTIVA';

    const movement = buildUnifiedMovementRecord({
      movementId: `mov-${Date.now()}`,
      inmateId,
      inmateName: inmate.profile.fullName,
      matricula: inmate.profile.matricula,
      provinceId: inmate.provinceId,
      establishmentId: inmate.establishmentId,
      type: input.type,
      legalBasis: input.notes?.trim() || input.type,
      originProvinceId: inmate.provinceId,
      originEstablishmentId: inmate.establishmentId,
      originPavilionId: inmate.pavilionId,
      originBlockId: inmate.blockId,
      originCellId: inmate.cellId,
      ...(isReturnMov
        ? {
            targetProvinceId: inmate.provinceId,
            targetEstablishmentId: inmate.establishmentId,
            targetPavilionId: inmate.pavilionId,
            targetBlockId: inmate.blockId,
            targetCellId: inmate.cellId,
            receptionConfirmedAt: nowIso,
            receptionConfirmedByUid: user.uid,
            receptionConfirmedByName: user.profile.fullName
          }
        : {}),
      documentNumber: input.documentNumber.trim(),
      authorityOrEscort: input.authorityOrEscort.trim(),
      ...(input.destinationLabel ? { destinationLabel: input.destinationLabel.trim() } : {}),
      reserveOriginCell: true,
      timestamp: nowIso,
      operationStatus: isReturnMov ? 'CONCLUIDA' : 'EM_CURSO',
      auditRefId: movAuditId,
      registeredByUid: user.uid,
      registeredByName: user.profile.fullName,
      ...(input.notes ? { notes: input.notes.trim() } : {})
    });

    this.movements.unshift(movement);
    this.syncNationalIndexFromInmate(inmate);
    this.auditLogs.unshift({
      eventId: movAuditId,
      timestamp: nowIso,
      userId: user.uid,
      userName: user.profile.fullName,
      userRole: user.assignments.role,
      userScopeProvince: inmate.provinceId,
      action: `INMATE_MOVEMENT_${input.type}`,
      targetResource: `pnap/inmates/${inmateId}`,
      details: `Movimentação temporária [${input.type}]: ${current} ➔ ${rule.target} (sem novo ciclo; vaga reservada na cela ${inmate.cellId}) | Doc: ${movement.documentNumber}.`,
      ipAddress: '10.0.0.1 (Terminal PNAP)',
      jurisdictionStatus: 'AUTHORIZED',
      previousState: current,
      newState: rule.target,
      furId: inmateId,
      epId: inmate.establishmentId,
      fromStatus: toCanonicalFurStatus(current),
      toStatus: toCanonicalFurStatus(rule.target),
      event: rule.furEvent,
      actorUserId: user.uid,
      docRef: movement.documentNumber
    });
    this.notify();
    return {
      success: true,
      message: `Movimentação [${input.type}] concluída: ${inmate.profile.fullName} ➔ ${rule.target}.`,
      inmate,
      movement
    };
  }

  executeInternalMovementOffline(
    user: PnapUser,
    inmateId: string,
    input: {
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
      reason: string;
      documentNumber?: string;
      authorityOrEscort?: string;
      notes?: string;
    }
  ): {
    success: boolean;
    message: string;
    inmate?: Inmate;
    movement?: MovementRecord;
    capacityWarning?: string;
  } {
    const inmate = this.inmates.find((i) => i.inmateId === inmateId);
    if (!inmate) return { success: false, message: 'FUR não encontrada.' };
    if (!this.canOperateProvince(user, inmate.provinceId)) {
      return { success: false, message: 'Sem jurisdição provincial para movimentação interna.' };
    }
    const current = this.resolveCustody(inmate);
    if (current !== 'PRE_ADMISSAO') {
      const moveEval = evaluateFurTransition(current, 'MOVER_INTERNA');
      if (!moveEval.allowed) {
        return {
          success: false,
          message: moveEval.reason || `Movimentação interna bloqueada: custódia atual é ${current}.`
        };
      }
    }
    const isDirectorOrCmd =
      user.assignments.role === 'ESTABLISHMENT_DIRECTOR' ||
      user.assignments.role === 'PROVINCIAL_COMMAND' ||
      user.assignments.role === 'CENTRAL_ADMIN';
    if (input.directorYoungAdultOverride && !isDirectorOrCmd) {
      return {
        success: false,
        message: 'Apenas o Diretor do Estabelecimento ou Comando pode autorizar exceção etária (16–21 anos).'
      };
    }
    if (!input.reason?.trim()) {
      return { success: false, message: 'Indique o motivo da movimentação interna.' };
    }

    const estList = this.establishments[inmate.provinceId] || [];
    const estIdx = estList.findIndex((e) => e.establishmentId === inmate.establishmentId);
    if (estIdx < 0) {
      return { success: false, message: 'Estabelecimento prisional atual não localizado.' };
    }
    const targetEst = estList[estIdx];
    const allInmatesInUnit = this.inmates.filter(
      (i) => i.establishmentId === inmate.establishmentId
    );
    const admRecord = inmate.admission?.admissionId
      ? this.admissions.find((a) => a.admissionId === inmate.admission.admissionId)
      : undefined;
    const nowIso = new Date().toISOString();
    const movTipo = input.movInternaTipo;
    const currentRegime = normalizePrisonRegime(inmate.admission?.penalRegime);
    let nextRegime: PrisonRegime = currentRegime;
    let nextAdmission = { ...inmate.admission };
    let nextDisciplinary = { ...(inmate.disciplinary || { infractionsCount: 0, sanctionHistory: [] }) };
    let nextRehab = { ...inmate.rehabilitation };

    if (movTipo === 'AFETACAO_DEFINITIVA') {
      const triageEval = evaluateTriage30dSla(inmate, admRecord, targetEst, nowIso);
      if (!triageEval.canConcludeTriageToDefinitiveBlock) {
        return {
          success: false,
          message: `Afetação Definitiva bloqueada (422): ${triageEval.missingRequirements.join(' e ')}.`
        };
      }
      nextAdmission = {
        ...nextAdmission,
        triageCompletedAt: nowIso,
        pendingDefinitiveCell: false,
        allocationType: 'DEFINITIVA'
      };
    }

    if (movTipo === 'ALTERACAO_REGIME') {
      if (!input.targetRegime) {
        return { success: false, message: 'Selecione o regime prisional de destino.' };
      }
      const effectiveOpinion = input.rehabOpinion || inmate.rehabilitation?.rehabOpinion;
      const effectiveDispatchRef = input.dispatchRef?.trim() || input.documentNumber?.trim() || '';
      const regimeEval = evaluateRegimeChangeEligibility(inmate, input.targetRegime, {
        dispatchRef: effectiveDispatchRef,
        rehabOpinion: effectiveOpinion,
        referenceIso: nowIso
      });
      if (!regimeEval.allowed) {
        return {
          success: false,
          message: regimeEval.message || 'Alteração de regime bloqueada (422).'
        };
      }
      nextRegime = regimeEval.targetRegime;
      nextAdmission = {
        ...nextAdmission,
        penalRegime: nextRegime
      };
      if (effectiveOpinion) {
        nextRehab = { ...nextRehab, rehabOpinion: effectiveOpinion };
      }
      if (regimeEval.direction === 'REGRESSAO' || nextRegime !== 'ABERTO') {
        delete nextAdmission.pendingRegimeReviewAfterEscape;
        delete nextAdmission.pendingRegimeReviewReason;
        if (nextDisciplinary.graveInfractionTrigger) {
          nextDisciplinary = { ...nextDisciplinary, graveInfractionTrigger: false };
        }
      }
      const regEntry: RegimeChangeHistoryEntry = {
        changeId: `reg-${Date.now()}`,
        inmateId,
        ...(inmate.admission?.admissionId ? { admissionId: inmate.admission.admissionId } : {}),
        previousRegime: currentRegime,
        newRegime: nextRegime,
        direction: regimeEval.direction,
        reason: input.reason.trim(),
        councilOrDirectorDispatchRef: effectiveDispatchRef,
        ...(effectiveOpinion ? { rehabOpinion: effectiveOpinion } : {}),
        changedAt: nowIso,
        authorizedByUid: user.uid,
        authorizedByName: user.profile.fullName
      };
      nextAdmission.regimeHistory = [regEntry, ...(nextAdmission.regimeHistory || [])];
    }

    const isolationAction = input.isolationAction || 'ENTRADA';
    if (movTipo === 'ISOLAMENTO_CAUTELAR_DISCIPLINAR') {
      if (isolationAction === 'ENTRADA') {
        const caseRef = input.isolationCaseRef?.trim();
        if (!caseRef) {
          return {
            success: false,
            message: 'Isolamento Disciplinar exige número de Auto Disciplinar vinculado.'
          };
        }
        const maxDays = Math.min(
          MAX_LEGAL_DISCIPLINARY_ISOLATION_DAYS,
          Math.max(1, Number(input.isolationMaxDays) || DEFAULT_DISCIPLINARY_ISOLATION_DAYS)
        );
        const isoState: DisciplinaryIsolationState = {
          active: true,
          caseRef,
          reason: input.reason.trim(),
          startedAt: nowIso,
          maxLegalDays: maxDays,
          maxLegalEndDate: new Date(Date.now() + maxDays * 86400000).toISOString(),
          pavilionId: inmate.pavilionId,
          blockId: inmate.blockId,
          cellId: inmate.cellId,
          previousPavilionId: inmate.pavilionId,
          previousBlockId: inmate.blockId,
          previousCellId: inmate.cellId
        };
        nextDisciplinary = { ...nextDisciplinary, disciplinaryIsolation: isoState };
      } else {
        if (!nextDisciplinary.disciplinaryIsolation?.active) {
          return {
            success: false,
            message: 'Não existe isolamento disciplinar ativo para levantar.'
          };
        }
        nextDisciplinary = {
          ...nextDisciplinary,
          disciplinaryIsolation: {
            ...nextDisciplinary.disciplinaryIsolation,
            active: false,
            endedAt: nowIso,
            closedByName: user.profile.fullName,
            closedReason: input.isolationEndReason?.trim() || input.reason.trim()
          }
        };
      }
    }

    let destPav: Pavilion | undefined;
    let destBlk: Block | undefined;
    let destCell: Cell | undefined;
    const requestedCellId = input.targetCellId?.trim();

    if (requestedCellId) {
      for (const pav of targetEst.pavilions || []) {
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
    } else if (movTipo === 'ALTERACAO_REGIME') {
      for (const pav of targetEst.pavilions || []) {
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
    }

    if (!destPav || !destBlk || !destCell) {
      return {
        success: false,
        message: 'Selecione uma cela de destino válida na infraestrutura da unidade.'
      };
    }

    const validationMovType: InternalMovementType =
      movTipo === 'ISOLAMENTO_CAUTELAR_DISCIPLINAR' && isolationAction === 'SAIDA'
        ? 'MUDANCA_CELA_PAVILHAO'
        : movTipo;

    const compatibility = validateInternalCellCompatibility({
      est: targetEst,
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
      return {
        success: false,
        message: compatibility.message || 'Cela bloqueada pelas 7 travas legais (HTTP 422).'
      };
    }

    if (
      movTipo === 'ISOLAMENTO_CAUTELAR_DISCIPLINAR' &&
      isolationAction === 'ENTRADA' &&
      resolvePavilionTipo(destPav) !== 'ISOLAMENTO_DISCIPLINAR'
    ) {
      return {
        success: false,
        message: 'Entrada em isolamento disciplinar exige cela em pavilhão ISOLAMENTO_DISCIPLINAR.'
      };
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

    const originalActiveCount = Number(targetEst.activeInmatesCount) || 0;
    const atomic = moveInmateBetweenCellsAtomic({
      est: targetEst,
      inmateId,
      targetPavilionId: destPav.pavilionId,
      targetBlockId: destBlk.blockId,
      targetCellId: destCell.cellId
    });
    if (!atomic) {
      return { success: false, message: 'Falha atómica ao movimentar camas na unidade.' };
    }
    atomic.updatedEst.activeInmatesCount = originalActiveCount;

    const originPav = inmate.pavilionId;
    const originBlk = inmate.blockId;
    const originCel = inmate.cellId;
    const docNum =
      input.documentNumber?.trim() ||
      input.dispatchRef?.trim() ||
      `ORD-INT-${Date.now().toString().slice(-4)}`;

    estList[estIdx] = atomic.updatedEst;
    inmate.pavilionId = destPav.pavilionId;
    inmate.blockId = destBlk.blockId;
    inmate.cellId = destCell.cellId;
    const nextPlacementStatus: PhysicalPlacementStatus =
      movTipo === 'AFETACAO_DEFINITIVA'
        ? 'DEFINITIVA'
        : movTipo === 'ALOCACAO_INICIAL_TRIAGEM'
        ? 'PROVISORIA_TRIAGEM'
        : inmate.physicalPlacementStatus || inmate.admission?.physicalPlacementStatus || 'PROVISORIA_TRIAGEM';
    inmate.physicalPlacementStatus = nextPlacementStatus;
    if (movTipo === 'AFETACAO_DEFINITIVA' && inmate.pendingDocumentations?.length) {
      inmate.pendingDocumentations = inmate.pendingDocumentations.map((p) =>
        p.category === 'ALOCACAO_DEFINITIVA' && p.status !== 'RESOLVIDA'
          ? {
              ...p,
              status: 'RESOLVIDA' as const,
              resolvedAt: nowIso,
              resolvedByUid: user.uid,
              resolvedByName: user.profile.fullName,
              resolvedByRole: user.assignments.role
            }
          : p
      );
    }
    inmate.admission = {
      ...nextAdmission,
      allocationType:
        movTipo === 'AFETACAO_DEFINITIVA'
          ? 'DEFINITIVA'
          : input.allocationType || nextAdmission.allocationType || 'PROVISORIA',
      physicalPlacementStatus: nextPlacementStatus,
      pendingDefinitiveCell:
        movTipo === 'AFETACAO_DEFINITIVA'
          ? false
          : movTipo === 'ALOCACAO_INICIAL_TRIAGEM'
          ? true
          : Boolean(nextAdmission.pendingDefinitiveCell),
      physicalLocationLabel: atomic.physicalLocationLabel,
      allocationHistory: applyAtomicAllocationHistoryCloseAndOpen({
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
        reason: input.reason.trim(),
        documentNumber: docNum,
        authorizedByUid: user.uid,
        authorizedByName: user.profile.fullName,
        directorOverrideReason: input.directorOverrideReason?.trim()
      })
    };
    inmate.disciplinary = nextDisciplinary;
    inmate.rehabilitation = nextRehab;
    inmate.lastMovementAt = nowIso;
    inmate.version = (inmate.version || 1) + 1;
    inmate.updatedAt = nowIso;
    inmate.updatedBy = user.profile.fullName;

    if (inmate.admission?.admissionId) {
      const admIdx = this.admissions.findIndex((a) => a.admissionId === inmate.admission.admissionId);
      if (admIdx >= 0) {
        const curAdm = this.admissions[admIdx];
        this.admissions[admIdx] = {
          ...curAdm,
          physicalPlacementStatus: nextPlacementStatus,
          ...(inmate.pendingDocumentations ? { pendingDocumentations: inmate.pendingDocumentations } : {}),
          triageAllocation: curAdm.triageAllocation
            ? {
                ...curAdm.triageAllocation,
                pavilionId: destPav.pavilionId,
                pavilionName: destPav.name,
                blockId: destBlk.blockId,
                cellId: destCell.cellId,
                allocationType: movTipo === 'AFETACAO_DEFINITIVA' ? 'DEFINITIVA' : 'PROVISORIA',
                physicalPlacementStatus: nextPlacementStatus,
                physicalLocationLabel: atomic.physicalLocationLabel,
                updatedAt: nowIso,
                updatedBy: user.profile.fullName
              }
            : undefined
        };
      }
    }

    const auditId = `evt-reloc-${Date.now()}`;
    const movement = buildUnifiedMovementRecord({
      movementId: `mov-reloc-${Date.now()}`,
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
      legalBasis: input.reason.trim(),
      originProvinceId: inmate.provinceId,
      originEstablishmentId: inmate.establishmentId,
      originPavilionId: originPav,
      originBlockId: originBlk,
      originCellId: originCel,
      targetProvinceId: inmate.provinceId,
      targetEstablishmentId: inmate.establishmentId,
      targetPavilionId: destPav.pavilionId,
      targetBlockId: destBlk.blockId,
      targetCellId: destCell.cellId,
      destinationLabel: atomic.physicalLocationLabel,
      documentNumber: docNum,
      authorityOrEscort: input.authorityOrEscort?.trim() || user.profile.fullName,
      reserveOriginCell: false,
      timestamp: nowIso,
      operationStatus: 'CONCLUIDA',
      receptionConfirmedAt: nowIso,
      receptionConfirmedByUid: user.uid,
      receptionConfirmedByName: user.profile.fullName,
      auditRefId: auditId,
      registeredByUid: user.uid,
      registeredByName: user.profile.fullName,
      ...(input.notes?.trim() || compatibility.capacityWarning
        ? { notes: input.notes?.trim() || compatibility.capacityWarning }
        : {})
    });

    this.movements.unshift(movement);
    this.syncNationalIndexFromInmate(inmate);
    this.auditLogs.unshift({
      eventId: auditId,
      timestamp: nowIso,
      userId: user.uid,
      userName: user.profile.fullName,
      userRole: user.assignments.role,
      userScopeProvince: inmate.provinceId,
      action: `INMATE_INTERNAL_MOVEMENT_${movTipo}`,
      targetResource: `pnap/inmates/${inmateId}`,
      details: `[${movTipo}] ${originPav}/${originCel} ➔ ${atomic.physicalLocationLabel} | Regime: ${currentRegime} ➔ ${nextRegime} (${input.reason.trim()}).`,
      ipAddress: '10.0.0.1 (Terminal PNAP)',
      jurisdictionStatus: 'AUTHORIZED',
      previousState: `${originCel}|${currentRegime}`,
      newState: `${destCell.cellId}|${nextRegime}`
    });

    this.notify();
    return {
      success: true,
      message: `Movimentação interna concluída: ${inmate.profile.fullName} ➔ ${atomic.physicalLocationLabel}.`,
      inmate,
      movement,
      ...(compatibility.capacityWarning ? { capacityWarning: compatibility.capacityWarning } : {})
    };
  }

  relocateInmateCellOffline(
    user: PnapUser,
    inmateId: string,
    input: {
      pavilionId?: string;
      blockId?: string;
      cellId?: string;
      allocationType?: 'DEFINITIVA' | 'PROVISORIA';
      provisionalLocationLabel?: string;
      provisionalReason?: string;
      reason: string;
      documentNumber?: string;
      notes?: string;
    }
  ): {
    success: boolean;
    message: string;
    inmate?: Inmate;
    movement?: MovementRecord;
    capacityWarning?: string;
  } {
    if (
      input.cellId?.trim() &&
      input.allocationType !== 'PROVISORIA' &&
      input.cellId.trim() !== 'SEM_CELA_DEFINITIVA'
    ) {
      return this.executeInternalMovementOffline(user, inmateId, {
        movInternaTipo: 'MUDANCA_CELA_PAVILHAO',
        targetPavilionId: input.pavilionId,
        targetBlockId: input.blockId,
        targetCellId: input.cellId,
        allocationType: input.allocationType,
        provisionalLocationLabel: input.provisionalLocationLabel,
        provisionalReason: input.provisionalReason,
        reason: input.reason,
        documentNumber: input.documentNumber,
        notes: input.notes
      });
    }

    const inmate = this.inmates.find((i) => i.inmateId === inmateId);
    if (!inmate) return { success: false, message: 'FUR não encontrada.' };
    if (!this.canOperateProvince(user, inmate.provinceId)) {
      return { success: false, message: 'Sem jurisdição provincial para movimentação interna.' };
    }
    const current = this.resolveCustody(inmate);
    if (current !== 'PRE_ADMISSAO') {
      const moveEval = evaluateFurTransition(current, 'MOVER_INTERNA');
      if (!moveEval.allowed) {
        return {
          success: false,
          message: moveEval.reason || `Movimentação interna bloqueada: custódia atual é ${current}.`
        };
      }
    }
    if (!input.reason?.trim()) {
      return { success: false, message: 'Indique o motivo da movimentação interna.' };
    }

    const estList = this.establishments[inmate.provinceId] || [];
    const estIdx = estList.findIndex((e) => e.establishmentId === inmate.establishmentId);
    if (estIdx < 0) {
      return { success: false, message: 'Estabelecimento prisional atual não localizado.' };
    }
    const targetEst = estList[estIdx];
    const originalActiveCount = targetEst.activeInmatesCount;

    const alloc = allocateCellOrProvisional(targetEst, {
      inmateId,
      gender: inmate.profile.gender,
      legalStatus: inmate.consolidatedLegalStatus || inmate.legal.legalStatus,
      allocationType: input.allocationType,
      provisionalLocationLabel: input.provisionalLocationLabel,
      provisionalReason: input.provisionalReason,
      preferredPavilionId: input.pavilionId,
      preferredBlockId: input.blockId,
      preferredCellId: input.cellId,
      blockIfAlreadyOccupyingAnyCell: false
    });
    if (!alloc.ok) {
      return { success: false, message: alloc.message };
    }

    if (current === 'ATIVO_NA_UNIDADE') {
      alloc.updatedEst.activeInmatesCount = Math.max(1, originalActiveCount);
    }

    const nowIso = new Date().toISOString();
    const originPav = inmate.pavilionId;
    const originBlk = inmate.blockId;
    const originCel = inmate.cellId;
    const docNum = input.documentNumber?.trim() || `ORD-INT-${Date.now().toString().slice(-4)}`;

    estList[estIdx] = alloc.updatedEst;
    inmate.pavilionId = alloc.pavilionId;
    inmate.blockId = alloc.blockId;
    inmate.cellId = alloc.cellId;
    inmate.admission = {
      ...inmate.admission,
      allocationType: alloc.allocationType,
      pendingDefinitiveCell: alloc.pendingDefinitiveCell,
      physicalLocationLabel: alloc.physicalLocationLabel,
      ...(alloc.provisionalLocationLabel
        ? { provisionalLocationLabel: alloc.provisionalLocationLabel }
        : {}),
      ...(alloc.provisionalReason ? { provisionalReason: alloc.provisionalReason } : {}),
      allocationHistory: applyAtomicAllocationHistoryCloseAndOpen({
        existingHistory: inmate.admission?.allocationHistory,
        inmate,
        movInternaTipo: 'MUDANCA_CELA_PAVILHAO',
        pavilionId: alloc.pavilionId,
        pavilionName: alloc.pavilionName,
        blockId: alloc.blockId,
        cellId: alloc.cellId,
        cellCode: alloc.cellCode,
        regime: normalizePrisonRegime(inmate.admission?.penalRegime),
        startedAt: nowIso,
        reason: input.reason.trim(),
        documentNumber: docNum,
        authorizedByUid: user.uid,
        authorizedByName: user.profile.fullName
      })
    };
    inmate.lastMovementAt = nowIso;
    inmate.version = (inmate.version || 1) + 1;
    inmate.updatedAt = nowIso;
    inmate.updatedBy = user.profile.fullName;

    const auditId = `evt-reloc-${Date.now()}`;
    const movement = buildUnifiedMovementRecord({
      movementId: `mov-reloc-${Date.now()}`,
      inmateId,
      inmateName: inmate.profile.fullName,
      matricula: inmate.profile.matricula,
      provinceId: inmate.provinceId,
      establishmentId: inmate.establishmentId,
      type: 'MUDANCA_CELA_PAVILHAO',
      operationCategory: 'MOVIMENTACAO_INTERNA',
      internalMovementType: 'MUDANCA_CELA_PAVILHAO',
      legalBasis: input.reason.trim(),
      originProvinceId: inmate.provinceId,
      originEstablishmentId: inmate.establishmentId,
      originPavilionId: originPav,
      originBlockId: originBlk,
      originCellId: originCel,
      targetProvinceId: inmate.provinceId,
      targetEstablishmentId: inmate.establishmentId,
      targetPavilionId: alloc.pavilionId,
      targetBlockId: alloc.blockId,
      targetCellId: alloc.cellId,
      destinationLabel: alloc.physicalLocationLabel,
      documentNumber: docNum,
      authorityOrEscort: user.profile.fullName,
      reserveOriginCell: false,
      timestamp: nowIso,
      operationStatus: 'CONCLUIDA',
      receptionConfirmedAt: nowIso,
      receptionConfirmedByUid: user.uid,
      receptionConfirmedByName: user.profile.fullName,
      auditRefId: auditId,
      registeredByUid: user.uid,
      registeredByName: user.profile.fullName,
      ...(input.notes?.trim() ? { notes: input.notes.trim() } : {})
    });

    this.movements.unshift(movement);
    this.syncNationalIndexFromInmate(inmate);
    this.auditLogs.unshift({
      eventId: auditId,
      timestamp: nowIso,
      userId: user.uid,
      userName: user.profile.fullName,
      userRole: user.assignments.role,
      userScopeProvince: inmate.provinceId,
      action: 'INMATE_INTERNAL_RELOCATION',
      targetResource: `pnap/inmates/${inmateId}`,
      details: `Movimentação interna: ${originPav}/${originBlk}/${originCel} ➔ ${alloc.physicalLocationLabel} (${input.reason.trim()}).`,
      ipAddress: '10.0.0.1 (Terminal PNAP)',
      jurisdictionStatus: 'AUTHORIZED',
      previousState: `${originPav}/${originBlk}/${originCel}`,
      newState: alloc.physicalLocationLabel
    });

    this.notify();
    return {
      success: true,
      message: `Alocação atualizada: ${inmate.profile.fullName} ➔ ${alloc.physicalLocationLabel}.`,
      inmate,
      movement
    };
  }

  updateRehabilitationOffline(
    user: PnapUser,
    inmateId: string,
    input: {
      educationLevel?: string;
      coursesEnrolled?: string[];
      jobAssignment?: string;
      meritPoints?: number;
      conductClassification?: Inmate['rehabilitation']['conductClassification'];
      riskLevel?: Inmate['rehabilitation']['riskLevel'];
      rehabOpinion?: Inmate['rehabilitation']['rehabOpinion'];
      rehabOpinionNotes?: string;
      coarguidosIds?: string[];
      inimigosDeclaradosIds?: string[];
      youngAdultAdultCellOverride?: boolean;
      youngAdultOverrideReason?: string;
      reintegrationPlanStatus?: Inmate['postInstitutional']['reintegrationPlanStatus'];
      familyShelterConfirmed?: boolean;
      assignedSocialWorker?: string;
      vocationalRecommendation?: string;
    }
  ): { success: boolean; message: string; inmate?: Inmate } {
    const inmate = this.inmates.find((i) => i.inmateId === inmateId);
    if (!inmate) return { success: false, message: 'FUR não encontrada.' };
    if (!this.canOperateProvince(user, inmate.provinceId)) {
      return { success: false, message: 'Sem jurisdição provincial.' };
    }
    const isDirectorOrCmd =
      user.assignments.role === 'ESTABLISHMENT_DIRECTOR' ||
      user.assignments.role === 'PROVINCIAL_COMMAND' ||
      user.assignments.role === 'CENTRAL_ADMIN';
    if (input.youngAdultAdultCellOverride && !isDirectorOrCmd) {
      return {
        success: false,
        message: 'Apenas o Diretor ou Comando pode autorizar exceção etária (16–21 anos).'
      };
    }

    const nowIso = new Date().toISOString();
    inmate.rehabilitation = {
      ...inmate.rehabilitation,
      ...(input.educationLevel !== undefined ? { educationLevel: input.educationLevel.trim() } : {}),
      ...(input.coursesEnrolled !== undefined ? { coursesEnrolled: input.coursesEnrolled } : {}),
      ...(input.jobAssignment !== undefined ? { jobAssignment: input.jobAssignment.trim() } : {}),
      ...(input.meritPoints !== undefined ? { meritPoints: Number(input.meritPoints) } : {}),
      ...(input.conductClassification !== undefined
        ? { conductClassification: input.conductClassification }
        : {}),
      ...(input.riskLevel !== undefined ? { riskLevel: input.riskLevel } : {}),
      ...(input.rehabOpinion !== undefined ? { rehabOpinion: input.rehabOpinion } : {}),
      ...(input.rehabOpinionNotes !== undefined
        ? { rehabOpinionNotes: input.rehabOpinionNotes.trim() }
        : {}),
      ...(input.coarguidosIds !== undefined
        ? { coarguidosIds: Array.from(new Set(input.coarguidosIds.filter((id) => id && id !== inmateId))) }
        : {}),
      ...(input.inimigosDeclaradosIds !== undefined
        ? {
            inimigosDeclaradosIds: Array.from(
              new Set(input.inimigosDeclaradosIds.filter((id) => id && id !== inmateId))
            )
          }
        : {}),
      ...(input.youngAdultAdultCellOverride !== undefined
        ? { youngAdultAdultCellOverride: Boolean(input.youngAdultAdultCellOverride) }
        : {}),
      ...(input.youngAdultOverrideReason !== undefined
        ? { youngAdultOverrideReason: input.youngAdultOverrideReason.trim() }
        : {})
    };
    inmate.postInstitutional = {
      ...inmate.postInstitutional,
      ...(input.reintegrationPlanStatus !== undefined
        ? { reintegrationPlanStatus: input.reintegrationPlanStatus }
        : {}),
      ...(input.familyShelterConfirmed !== undefined
        ? { familyShelterConfirmed: Boolean(input.familyShelterConfirmed) }
        : {}),
      ...(input.assignedSocialWorker !== undefined
        ? { assignedSocialWorker: input.assignedSocialWorker.trim() }
        : {}),
      ...(input.vocationalRecommendation !== undefined
        ? { vocationalRecommendation: input.vocationalRecommendation.trim() }
        : {})
    };
    inmate.version = (inmate.version || 1) + 1;
    inmate.updatedAt = nowIso;
    inmate.updatedBy = user.profile.fullName;
    this.syncNationalIndexFromInmate(inmate);
    this.notify();
    return {
      success: true,
      message: 'Classificação, parecer e incompatibilidades atualizados na FUR.',
      inmate
    };
  }

  // --- 7B. ETAPAS 2 A 5 DO INTERNAMENTO (OFFLINE / MODO DEMO COM RBAC ESTRITO) ---

  collectAdmissionBiometricsPropertyOffline(
    user: PnapUser,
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
  ): { success: boolean; message: string; admission?: AdmissionRecord; inmate?: Inmate } {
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
      return { success: false, message: dlpCheck.message };
    }

    const idx = this.admissions.findIndex((a) => a.admissionId === admissionId);
    if (idx < 0) return { success: false, message: 'Registo de internamento não encontrado.' };
    const adm = this.admissions[idx];
    const perm = canCollectBiometricsAndProperty(user, adm);
    if (!perm.allowed) return { success: false, message: `Acesso Negado: ${perm.reason}` };
    if (adm.stage === 'HOMOLOGADO' || adm.stage === 'DEVOLVIDO_PROCEDENCIA') {
      return { success: false, message: 'Processo bloqueado para alterações.' };
    }
    const inmate = this.inmates.find((i) => i.inmateId === adm.inmateId);
    if (!inmate) return { success: false, message: 'FUR associada não encontrada.' };

    if (input.isIlliterateOrNonPortuguese && !input.oralTranslationReadConfirmed) {
      return {
        success: false,
        message: 'Art. 16.º NEP: confirme a leitura/tradução oral da Cartilha de Direitos e Deveres.'
      };
    }

    const nowIso = new Date().toISOString();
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
        input.biometricsCaptured ||
          input.fingerprintCaptured ||
          input.leftProfileCaptured ||
          input.rightProfileCaptured
      ),
      leftProfileCaptured: Boolean(input.leftProfileCaptured || input.leftProfilePhotoUrl),
      rightProfileCaptured: Boolean(input.rightProfileCaptured || input.rightProfilePhotoUrl),
      fingerprintCaptured: Boolean(input.fingerprintCaptured),
      ...(input.distinguishingMarks?.trim()
        ? { distinguishingMarks: input.distinguishingMarks.trim() }
        : {}),
      collectedAt: nowIso,
      collectedByUid: user.uid,
      collectedByName: user.profile.fullName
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
          actorUid: user.uid,
          actorName: user.profile.fullName,
          actorRole: user.assignments.role,
          detail: `Guia ${intakeProperty.receiptNumber} · Auto ${intakeProperty.uniformAutoNumber} · ${intakeProperty.modelo12_17Number}`
        }
      ]
    };

    inmate.profile = {
      ...inmate.profile,
      ...(input.leftProfilePhotoUrl ? { leftProfilePhotoUrl: input.leftProfilePhotoUrl } : {}),
      ...(input.rightProfilePhotoUrl ? { rightProfilePhotoUrl: input.rightProfilePhotoUrl } : {}),
      ...(input.postHaircutPhotoUrl ? { postHaircutPhotoUrl: input.postHaircutPhotoUrl } : {}),
      fingerprintCaptured: intakeProperty.fingerprintCaptured,
      ...(intakeProperty.distinguishingMarks
        ? { distinguishingMarks: intakeProperty.distinguishingMarks }
        : {})
    };
    inmate.documents.unshift({
      documentId: `doc-m12-${Date.now()}`,
      title: `Guia Espólio ${intakeProperty.receiptNumber} · Uniforme ${intakeProperty.uniformAutoNumber} · ${intakeProperty.modelo12_17Number}`,
      type: 'MODELO_12_17',
      uploadDate: nowIso.split('T')[0],
      fileSize: 'Oficial PNAP'
    });
    inmate.version = (inmate.version || 1) + 1;
    inmate.updatedAt = nowIso;
    inmate.updatedBy = user.profile.fullName;

    this.admissions[idx] = updatedAdm;
    this.notify();
    return {
      success: true,
      message: `Ordem Interna concluída: Guia ${intakeProperty.receiptNumber} · ${intakeProperty.modelo12_17Number}.`,
      admission: updatedAdm,
      inmate
    };
  }

  assignAdmissionTriageCellOrIsolationOffline(
    user: PnapUser,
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
  ): { success: boolean; message: string; admission?: AdmissionRecord; inmate?: Inmate } {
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
      return { success: false, message: dlpCheck.message };
    }

    const idx = this.admissions.findIndex((a) => a.admissionId === admissionId);
    if (idx < 0) return { success: false, message: 'Registo de internamento não encontrado.' };
    const adm = this.admissions[idx];
    const inmate = this.inmates.find((i) => i.inmateId === adm.inmateId);
    if (!inmate) return { success: false, message: 'FUR associada não encontrada.' };

    const nowIso = new Date().toISOString();
    if (input.mode === 'REQUEST_ISOLATION') {
      const perm = canRequestClinicalIsolation(user, adm);
      if (!perm.allowed) return { success: false, message: `Acesso Negado: ${perm.reason}` };
      const reason = input.isolationReason?.trim() || 'Isolamento clínico preventivo na triagem';
      const updatedTriage: AdmissionMedicalTriage72h = {
        status: adm.medicalTriage72h?.status || 'PENDENTE',
        dueAt: adm.medicalTriage72h?.dueAt || computeSla72hDeadline(adm.timestamp),
        ...(adm.medicalTriage72h || {}),
        isolationRequested: true,
        isolationRequestedReason: reason,
        isolationRequestedBy: user.profile.fullName,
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
            actorUid: user.uid,
            actorName: user.profile.fullName,
            actorRole: user.assignments.role,
            detail: `Isolamento clínico solicitado: ${reason}`
          }
        ]
      };
      inmate.healthAlerts = {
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
      };
      inmate.version = (inmate.version || 1) + 1;
      inmate.updatedAt = nowIso;
      inmate.updatedBy = user.profile.fullName;
      this.admissions[idx] = updatedAdm;
      this.notify();
      return {
        success: true,
        message: 'Pedido de isolamento clínico registado para avaliação da Direção/Operador.',
        admission: updatedAdm,
        inmate
      };
    }

    const perm = canAssignOrUpdateTriageCell(user, adm);
    if (!perm.allowed) return { success: false, message: `Acesso Negado: ${perm.reason}` };

    const estList = this.establishments[adm.provinceId] || [];
    const estIdx = estList.findIndex((e) => e.establishmentId === adm.establishmentId);
    if (estIdx < 0) return { success: false, message: 'Estabelecimento prisional não localizado.' };

    const originalCount = estList[estIdx].activeInmatesCount;
    const alloc = allocateCellOrProvisional(estList[estIdx], {
      inmateId: adm.inmateId,
      gender: inmate.profile.gender,
      legalStatus: inmate.consolidatedLegalStatus || inmate.legal.legalStatus,
      ageYears: inmate.profile.ageYearsAtEntry,
      isInitialTriage: true,
      allocationType: input.allocationType || 'PROVISORIA',
      provisionalLocationLabel: input.provisionalLocationLabel,
      provisionalReason: input.provisionalReason,
      preferredPavilionId: input.pavilionId,
      preferredBlockId: input.blockId,
      preferredCellId: input.cellId,
      blockIfAlreadyOccupyingAnyCell: false
    });
    if (!alloc.ok) return { success: false, message: alloc.message };

    alloc.updatedEst.activeInmatesCount = Math.max(1, originalCount);
    estList[estIdx] = alloc.updatedEst;

    const nextStage: AdmissionWorkflowStage =
      !adm.stage || adm.stage === 'ENTRADA_REGISTADA' || adm.stage === 'BIOMETRIA_ESPOLIO_OK'
        ? 'CELA_TRIAGEM_ATRIBUIDA'
        : adm.stage;

    const updatedAdm: AdmissionRecord = {
      ...adm,
      stage: nextStage,
      physicalPlacementStatus: alloc.physicalPlacementStatus,
      triageAllocation: {
        pavilionId: alloc.pavilionId,
        pavilionName: alloc.pavilionName,
        blockId: alloc.blockId,
        cellId: alloc.cellId,
        allocationType: alloc.allocationType,
        physicalPlacementStatus: alloc.physicalPlacementStatus,
        physicalLocationLabel: alloc.physicalLocationLabel,
        ...(input.directorOverrideReason?.trim()
          ? { directorOverrideReason: input.directorOverrideReason.trim() }
          : {}),
        updatedAt: nowIso,
        updatedBy: user.profile.fullName
      },
      stageHistory: [
        ...(adm.stageHistory || []),
        {
          stage: 'CELA_TRIAGEM_ATRIBUIDA',
          timestamp: nowIso,
          actorUid: user.uid,
          actorName: user.profile.fullName,
          actorRole: user.assignments.role,
          detail: alloc.physicalLocationLabel
        }
      ]
    };

    inmate.pavilionId = alloc.pavilionId;
    inmate.blockId = alloc.blockId;
    inmate.cellId = alloc.cellId;
    inmate.physicalPlacementStatus = alloc.physicalPlacementStatus;
    inmate.admission = {
      ...inmate.admission,
      allocationType: alloc.allocationType,
      physicalPlacementStatus: alloc.physicalPlacementStatus,
      pendingDefinitiveCell: alloc.pendingDefinitiveCell,
      physicalLocationLabel: alloc.physicalLocationLabel
    };
    inmate.version = (inmate.version || 1) + 1;
    inmate.updatedAt = nowIso;
    inmate.updatedBy = user.profile.fullName;

    this.admissions[idx] = updatedAdm;
    this.syncNationalIndexFromInmate(inmate);
    this.notify();
    return {
      success: true,
      message: `Cela de triagem atualizada: ${alloc.physicalLocationLabel}.`,
      admission: updatedAdm,
      inmate
    };
  }

  recordAdmissionMedicalExam72hOffline(
    user: PnapUser,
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
  ): {
    success: boolean;
    message: string;
    admission?: AdmissionRecord;
    inmate?: Inmate;
    healthRecord?: HealthRecord;
  } {
    const idx = this.admissions.findIndex((a) => a.admissionId === admissionId);
    if (idx < 0) return { success: false, message: 'Registo de internamento não encontrado.' };
    const adm = this.admissions[idx];
    const perm = canPerformMedicalExam72h(user, adm);
    if (!perm.allowed) return { success: false, message: `Acesso Negado: ${perm.reason}` };
    const role = user.assignments.role;
    if (role !== 'HEALTH_SPECIALIST') {
      const dlpCheck = validateOperationalTextFields([
        { label: 'criminologicalNotes', value: input.criminologicalNotes, maxLength: OPERATIONAL_TEXT_LIMITS.NOTES_MAX },
        { label: 'initialOpinionSummary', value: input.initialOpinionSummary, maxLength: OPERATIONAL_TEXT_LIMITS.NOTES_MAX }
      ]);
      if (!dlpCheck.ok) {
        return { success: false, message: dlpCheck.message };
      }
    }
    const inmate = this.inmates.find((i) => i.inmateId === adm.inmateId);
    if (!inmate) return { success: false, message: 'FUR associada não encontrada.' };

    const nowIso = new Date().toISOString();
    const alerts = [...(adm.medicalTriage72h?.operationalRiskAlerts || [])];
    if (input.suicideRisk) alerts.push('Vigilância Anti-Autoagressão');
    if (input.infectiousRisk || input.triageOutcome === 'ISOLAMENTO_SANITARIO') {
      alerts.push('Isolamento Sanitário');
    }
    if (input.mobilityRestricted) alerts.push('Acessibilidade / Piso Térreo');
    if (input.specialCondition && input.specialCondition !== 'NENHUMA') {
      alerts.push(
        input.specialCondition === 'GESTANTE_8_MES'
          ? 'Gestante >= 8.º mês (Separação Obrigatória)'
          : input.specialCondition === 'MAE_FILHO_ATE_3_ANOS'
          ? 'Mãe c/ filho <= 3 anos (Art. 15.º)'
          : input.specialCondition
      );
    }

    let createdHealthRecord: HealthRecord | undefined;
    if (role === 'HEALTH_SPECIALIST') {
      createdHealthRecord = {
        recordId: `hr-${Date.now()}`,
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
        clinicalDiagnosis:
          input.clinicalDiagnosis?.trim() || 'Exame médico-sanitário pré-internamento (NEP)',
        chronicDiseases: input.chronicDiseases || [],
        prescribedMedication: input.prescribedMedication || [],
        mentalHealthNotes: input.mentalHealthNotes?.trim() || 'Sem alterações agudas sinalizadas',
        clinicalObservations: input.clinicalObservations?.trim() || 'História Clínica (Art. 6.º e 14.º)',
        triageOutcome: input.triageOutcome || 'APTO_COMUM',
        recordedByUid: user.uid,
        recordedByName: user.profile.fullName,
        recordedAt: nowIso
      };
      this.healthRecordsByInmate[adm.inmateId] = [
        createdHealthRecord,
        ...(this.healthRecordsByInmate[adm.inmateId] || [])
      ];

      inmate.health = {
        ...inmate.health,
        ...(input.bloodType?.trim() ? { bloodType: input.bloodType.trim() } : {}),
        chronicDiseases: input.chronicDiseases || inmate.health.chronicDiseases,
        dailyMedication: input.prescribedMedication || inmate.health.dailyMedication,
        mentalHealthStatus: input.mentalHealthNotes?.trim() || inmate.health.mentalHealthStatus,
        lastMedicalCheckup: nowIso.split('T')[0]
      };
      inmate.healthAlerts = {
        ...(inmate.healthAlerts || {
          hasActiveAlerts: false,
          infectiousRisk: false,
          suicideRisk: false,
          mobilityRestricted: false,
          allergyFlags: [],
          dietFlags: []
        }),
        hasActiveAlerts:
          Boolean(input.infectiousRisk || input.suicideRisk || input.mobilityRestricted) ||
          Boolean(inmate.healthAlerts?.hasActiveAlerts),
        infectiousRisk: Boolean(
          input.infectiousRisk ||
            input.triageOutcome === 'ISOLAMENTO_SANITARIO' ||
            input.specialCondition === 'ISOLAMENTO_OBRIGATORIO'
        ),
        suicideRisk: Boolean(input.suicideRisk || inmate.healthAlerts?.suicideRisk),
        mobilityRestricted: Boolean(
          input.mobilityRestricted || inmate.healthAlerts?.mobilityRestricted
        ),
        specialUnitRecommended:
          input.triageOutcome === 'ISOLAMENTO_SANITARIO' ||
          input.specialCondition === 'ISOLAMENTO_OBRIGATORIO' ||
          input.specialCondition === 'GESTANTE_8_MES',
        initialScreeningStatus: 'AVALIADO_SAUDE',
        lastTriagedAt: nowIso.split('T')[0]
      };
      if (input.specialCondition === 'GESTANTE_8_MES' && inmate.profile.gender === 'F') {
        inmate.admission = { ...inmate.admission, gestanteMes: 8 };
        inmate.healthAlerts.gestanteMes = 8;
      }
      const triIdx = this.healthTriages.findIndex(
        (t) => t.admissionId === adm.admissionId || t.id === `tri-${adm.admissionId}`
      );
      const triBase =
        triIdx >= 0
          ? this.healthTriages[triIdx]
          : buildAutoTriagemEntrada72h({ inmate, admission: adm, nowIso });
      const syncedTri: TriagemEntradaSaude = {
        ...triBase,
        status: 'CONCLUIDA',
        concluidaEm: nowIso,
        sinaisVitais: {
          ...(input.bloodPressure?.trim() ? { pressaoArterial: input.bloodPressure.trim() } : {}),
          ...(input.vitalSigns?.trim() ? { resumo: input.vitalSigns.trim() } : {})
        },
        doencasCronicas: input.chronicDiseases || triBase.doencasCronicas || [],
        alertaContagio: Boolean(inmate.healthAlerts.infectiousRisk),
        ...(inmate.admission?.gestanteMes ? { gestanteMes: inmate.admission.gestanteMes } : {}),
        triageOutcome: input.triageOutcome || 'APTO_COMUM',
        profissionalUid: user.uid,
        profissionalNome: user.profile.fullName,
        updatedAt: nowIso
      };
      if (triIdx >= 0) {
        this.healthTriages[triIdx] = syncedTri;
      } else {
        this.healthTriages.unshift(syncedTri);
      }
    } else {
      inmate.rehabilitation = {
        ...inmate.rehabilitation,
        ...(input.riskLevel ? { riskLevel: input.riskLevel } : {})
      };
      if (input.criminologicalNotes?.trim()) {
        inmate.postInstitutional = {
          ...inmate.postInstitutional,
          vocationalRecommendation: input.criminologicalNotes.trim()
        };
      }
    }

    const hasRestriction =
      input.triageOutcome === 'ISOLAMENTO_SANITARIO' ||
      input.triageOutcome === 'ENFERMARIA' ||
      input.triageOutcome === 'HOSPITAL_EXTERNO' ||
      input.specialCondition === 'ISOLAMENTO_OBRIGATORIO' ||
      input.specialCondition === 'GESTANTE_8_MES' ||
      (role === 'REHABILITATION' && adm.medicalTriage72h?.status === 'RESTRICAO_CLINICA');

    const updatedTriage: AdmissionMedicalTriage72h = {
      ...(adm.medicalTriage72h || { dueAt: computeSla72hDeadline(adm.timestamp) }),
      status: hasRestriction ? 'RESTRICAO_CLINICA' : 'CONCLUIDO',
      completedAt: nowIso,
      ...(input.specialCondition ? { specialCondition: input.specialCondition } : {}),
      ...(hasRestriction ? { isolationRequested: true } : {}),
      ...(role === 'REHABILITATION' ? { criminologicalExamCompleted: true } : {}),
      ...(input.initialOpinionSummary?.trim()
        ? {
            initialOpinionAttached: true,
            initialOpinionSummary: input.initialOpinionSummary.trim()
          }
        : {}),
      operationalRiskAlerts: Array.from(new Set(alerts)),
      recordedByRole: role,
      recordedByName: user.profile.fullName
    };

    const updatedAdm: AdmissionRecord = {
      ...adm,
      stage: adm.stage === 'HOMOLOGADO' ? 'HOMOLOGADO' : 'EXAME_MEDICO_CONCLUIDO',
      medicalTriage72h: updatedTriage,
      stageHistory: [
        ...(adm.stageHistory || []),
        {
          stage: 'EXAME_MEDICO_CONCLUIDO',
          timestamp: nowIso,
          actorUid: user.uid,
          actorName: user.profile.fullName,
          actorRole: role,
          detail:
            role === 'HEALTH_SPECIALIST'
              ? `Exame Médico 72h concluído (${updatedTriage.status})`
              : `Exame Criminológico/Social (${input.riskLevel || 'avaliado'})`
        }
      ]
    };

    inmate.version = (inmate.version || 1) + 1;
    inmate.updatedAt = nowIso;
    inmate.updatedBy = user.profile.fullName;
    this.admissions[idx] = updatedAdm;
    this.notify();

    return {
      success: true,
      message:
        role === 'HEALTH_SPECIALIST'
          ? 'Exame clínico 72h gravado em prontuário isolado com sigilo preservado.'
          : 'Exame criminológico/social registado na admissão.',
      admission: updatedAdm,
      inmate,
      ...(createdHealthRecord ? { healthRecord: createdHealthRecord } : {})
    };
  }

  homologateAdmissionProcessOffline(
    user: PnapUser,
    admissionId: string,
    input: {
      action: 'PREPARE_PROCESS' | 'ATTACH_OPINION' | 'HOMOLOGATE';
      initialOpinionSummary?: string;
      initialRegime?: 'FECHADO' | 'SEMI_ABERTO' | 'ABERTO';
      notes?: string;
    }
  ): { success: boolean; message: string; admission?: AdmissionRecord; inmate?: Inmate } {
    const dlpCheck = validateOperationalTextFields([
      { label: 'initialOpinionSummary', value: input.initialOpinionSummary, maxLength: OPERATIONAL_TEXT_LIMITS.NOTES_MAX },
      { label: 'notes', value: input.notes, maxLength: OPERATIONAL_TEXT_LIMITS.NOTES_MAX }
    ]);
    if (!dlpCheck.ok) {
      return { success: false, message: dlpCheck.message };
    }

    const idx = this.admissions.findIndex((a) => a.admissionId === admissionId);
    if (idx < 0) return { success: false, message: 'Registo de internamento não encontrado.' };
    const adm = this.admissions[idx];
    const inmate = this.inmates.find((i) => i.inmateId === adm.inmateId);
    if (!inmate) return { success: false, message: 'FUR associada não encontrada.' };

    const nowIso = new Date().toISOString();

    if (input.action === 'PREPARE_PROCESS') {
      const perm = canPrepareIndividualProcess(user, adm);
      if (!perm.allowed) return { success: false, message: `Acesso Negado: ${perm.reason}` };
      const updatedAdm: AdmissionRecord = {
        ...adm,
        processPreparedByOperator: true,
        processPreparedAt: nowIso,
        processPreparedByName: user.profile.fullName,
        stageHistory: [
          ...(adm.stageHistory || []),
          {
            stage: adm.stage || 'CELA_TRIAGEM_ATRIBUIDA',
            timestamp: nowIso,
            actorUid: user.uid,
            actorName: user.profile.fullName,
            actorRole: user.assignments.role,
            detail: 'Processo individual preparado.'
          }
        ]
      };
      this.admissions[idx] = updatedAdm;
      this.notify();
      return {
        success: true,
        message: 'Processo individual físico e digital preparado para homologação.',
        admission: updatedAdm,
        inmate
      };
    }

    if (input.action === 'ATTACH_OPINION') {
      const perm = canAttachInitialOpinion(user, adm);
      if (!perm.allowed) return { success: false, message: `Acesso Negado: ${perm.reason}` };
      const summary = input.initialOpinionSummary?.trim();
      if (!summary) return { success: false, message: 'Indique o parecer inicial não-diagnóstico.' };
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
            actorUid: user.uid,
            actorName: user.profile.fullName,
            actorRole: user.assignments.role,
            detail: 'Parecer inicial anexado.'
          }
        ]
      };
      this.admissions[idx] = updatedAdm;
      this.notify();
      return {
        success: true,
        message: 'Parecer inicial anexado ao Processo Individual.',
        admission: updatedAdm,
        inmate
      };
    }

    const perm = canHomologateIndividualProcess(user, adm);
    if (!perm.allowed) return { success: false, message: `Acesso Negado: ${perm.reason}` };

    if (adm.titleValidationStatus === 'IRREGULAR_EM_REVISAO') {
      return {
        success: false,
        message: 'Homologação bloqueada: Título legitimador irregular em revisão. Regularize antes de homologar.'
      };
    }
    const blockingPendency = (adm.pendingDocumentations || []).find(
      (p) => p.status !== 'RESOLVIDA' && p.blockingHomologation
    );
    if (blockingPendency) {
      return {
        success: false,
        message: `Homologação bloqueada por pendência crítica (${blockingPendency.category}): ${blockingPendency.description}`
      };
    }

    const regime = input.initialRegime || 'FECHADO';
    const sigHash = generateDigitalSignatureHash(user, admissionId, nowIso);
    const updatedAdm: AdmissionRecord = {
      ...adm,
      stage: 'HOMOLOGADO',
      homologation: {
        initialRegime: regime,
        homologatedAt: nowIso,
        homologatedByUid: user.uid,
        homologatedByName: user.profile.fullName,
        digitalSignatureHash: sigHash,
        ...(input.notes?.trim() ? { notes: input.notes.trim() } : {})
      },
      stageHistory: [
        ...(adm.stageHistory || []),
        {
          stage: 'HOMOLOGADO',
          timestamp: nowIso,
          actorUid: user.uid,
          actorName: user.profile.fullName,
          actorRole: user.assignments.role,
          detail: `Homologado em regime ${regime} · ${sigHash}`
        }
      ]
    };
    inmate.admission = {
      ...inmate.admission,
      penalRegime: regime
    };
    inmate.version = (inmate.version || 1) + 1;
    inmate.updatedAt = nowIso;
    inmate.updatedBy = user.profile.fullName;

    this.admissions[idx] = updatedAdm;
    this.notify();
    return {
      success: true,
      message: `Processo Individual homologado em regime ${regime} (${sigHash}).`,
      admission: updatedAdm,
      inmate
    };
  }

  registerJuvenileJurisdictionalReferralOffline(
    user: PnapUser,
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
  ): {
    success: boolean;
    message: string;
    referral?: JuvenileJurisdictionalReferralRecord;
    admission?: AdmissionRecord;
    idempotentReplay?: boolean;
    conflict?: boolean;
  } {
    const perm = canRegisterAdmissionAndWarrant(user, input.provinceId, input.establishmentId);
    if (!this.canManagePenalControlClient(user, input.provinceId, input.establishmentId) || !perm.allowed) {
      return {
        success: false,
        message: perm.allowed
          ? 'Sem competência de Controlo Penal para registar encaminhamento jurisdicional.'
          : `Acesso Negado: ${perm.reason}`
      };
    }

    const opCheck = validateOperationIdFormat(input.operationId);
    if (!opCheck.ok) {
      return { success: false, message: opCheck.message };
    }
    const opId = opCheck.operationId;

    const dlpCheck = validateOperationalTextFields([
      { label: 'operationId', value: opId, maxLength: OPERATIONAL_TEXT_LIMITS.OPERATION_ID_MAX, skipDlp: true },
      { label: 'legalBasisSummary', value: input.legalBasisSummary, maxLength: OPERATIONAL_TEXT_LIMITS.NOTES_MAX },
      { label: 'originEntity', value: input.originEntity, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
      { label: 'escortingOfficerName', value: input.escortingOfficerName, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
      { label: 'recipientEntityOverride', value: input.recipientEntityOverride, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX }
    ]);
    if (!dlpCheck.ok) {
      return { success: false, message: dlpCheck.message };
    }

    const targetScopeId = `${input.provinceId}:${input.establishmentId.trim()}`;
    const computedPayloadHash = opId
      ? buildJuvenileReferralPayloadHash(user.uid, input as Record<string, unknown>)
      : '';

    if (opId) {
      const lock = this.offlineIdempotencyLocks.get(this.buildOfflineLockKey(user.uid, opId));
      if (lock) {
        if (lock.operationType !== 'JUVENILE_REFERRAL') {
          return {
            success: false,
            conflict: true,
            message: 'Conflito de idempotência: operationId associado a outro tipo de operação.'
          };
        }
        if (lock.payloadHash !== computedPayloadHash || lock.targetId !== targetScopeId) {
          return {
            success: false,
            conflict: true,
            message: 'Conflito de idempotência: operationId reutilizado com payload ou alvo distinto do encaminhamento original.'
          };
        }
        const existingAdm = this.admissions.find((a) => a.admissionId === lock.admissionId);
        if (!existingAdm) {
          return {
            success: false,
            conflict: true,
            message: 'Conflito de idempotência: encaminhamento original associado ao operationId não localizado.'
          };
        }
        return {
          success: true,
          message: `Encaminhamento jurisdicional preservado (idempotente).`,
          referral: existingAdm.juvenileReferral,
          admission: existingAdm,
          idempotentReplay: true
        };
      }
    }

    const ageEval = evaluateAdmissionAge({
      dateOfBirth: input.dateOfBirth,
      declaredAgeYears: input.declaredAgeYears,
      ageVerificationStatus: input.ageVerificationStatus
    });
    if (ageEval.ageYears === null || ageEval.ageYears >= 16) {
      return {
        success: false,
        message: 'Encaminhamento jurisdicional por idade inferior a 16 anos aplica-se apenas quando idade apurada < 16.'
      };
    }

    const nowIso = new Date().toISOString();
    const modality = normalizeAdmissionModality(input.admissionModality || 'MANDADO_JUDICIAL_MP');
    const referralId = `jur-m16-${Date.now()}`;
    const comm = buildUrgentCommunicationRecord({
      communicationId: `comm-${Date.now()}-m16`,
      trigger: 'MENOR_16',
      modality,
      summary: `Menor de 16 anos (${ageEval.ageYears} anos) apresentado à unidade sem possibilidade legal de internamento prisional.`,
      actor: { uid: user.uid, fullName: user.profile.fullName, role: user.assignments.role },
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
      establishmentId: input.establishmentId,
      admissionModality: modality,
      legalBasisSummary: input.legalBasisSummary?.trim() || 'Apresentação inicial < 16 anos',
      ...(input.originEntity?.trim() ? { originEntity: input.originEntity.trim() } : {}),
      ...(input.escortingOfficerName?.trim() ? { escortingOfficerName: input.escortingOfficerName.trim() } : {}),
      recipientCourtOrOrgan: comm.recipientEntity,
      protocolNumber: comm.protocolNumber,
      referredAt: nowIso,
      referredByUid: user.uid,
      referredByName: user.profile.fullName,
      urgentCommunications: [comm],
      status: 'ENCAMINHAMENTO_JURISDICIONAL_REGISTADO',
      ...(opId ? { operationId: opId } : {})
    };
    const adm: AdmissionRecord = {
      admissionId: referralId,
      inmateId: `MENOR16-${Date.now()}`,
      fullName: referral.fullName,
      matricula: 'ENCAMINHAMENTO-MENOR16',
      provinceId: input.provinceId,
      establishmentId: input.establishmentId,
      courtName: comm.recipientEntity,
      crime: 'Encaminhamento Jurisdicional (Menor < 16 anos · Lei n.º 38/20)',
      timestamp: nowIso,
      registeredBy: user.profile.fullName,
      admissionModality: modality,
      inmateAgeAtEntry: ageEval.ageYears,
      ageVerificationStatus: ageEval.ageVerificationStatus,
      menor18: true,
      stage: 'DEVOLVIDO_PROCEDENCIA',
      urgentCommunications: [comm],
      ...(opId
        ? {
            operationId: opId,
            lastOperationId: opId,
            processedOperationIds: [opId],
            syncStatus: 'PENDING_SYNC' as const
          }
        : {}),
      juvenileReferral: referral
    };
    this.admissions.unshift(adm);
    if (opId) {
      this.offlineIdempotencyLocks.set(this.buildOfflineLockKey(user.uid, opId), {
        operationType: 'JUVENILE_REFERRAL',
        uid: user.uid,
        operationId: opId,
        targetId: targetScopeId,
        payloadHash: computedPayloadHash,
        admissionId: referralId,
        referralId,
        createdAt: nowIso
      });
      this.recordOfflinePendingSync({
        operationId: opId,
        operationType: 'JUVENILE_REFERRAL',
        uid: user.uid,
        targetId: targetScopeId,
        admissionId: referralId,
        payloadHash: computedPayloadHash,
        summaryLabel: buildNonPiiOfflineSummaryLabel('JUVENILE_REFERRAL', {
          provinceId: input.provinceId
        }),
        requestPayload: {
          kind: 'JUVENILE_REFERRAL',
          body: {
            ...(input as Record<string, unknown>),
            operationId: opId
          }
        }
      });
    }
    this.auditLogs.unshift({
      eventId: `evt-m16-${Date.now()}`,
      timestamp: nowIso,
      userId: user.uid,
      userName: user.profile.fullName,
      userRole: user.assignments.role,
      userScopeProvince: input.provinceId,
      action: 'ADMISSION_MINOR_UNDER_16_JURISDICTIONAL_REFERRAL',
      targetResource: `pnap/admissions/${referralId}`,
      details: `Encaminhamento jurisdicional (<16 anos) para ${referral.fullName} -> ${comm.recipientEntity} (${comm.protocolNumber}).`,
      ipAddress: '10.0.0.1 (Terminal PNAP)',
      jurisdictionStatus: 'AUTHORIZED'
    });
    this.notify();
    return {
      success: true,
      message: `Encaminhamento jurisdicional registado (${comm.protocolNumber}) para ${comm.recipientEntity}.`,
      referral,
      admission: adm
    };
  }

  resolveAdmissionPendencyOffline(
    user: PnapUser,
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
  ): {
    success: boolean;
    message: string;
    admission?: AdmissionRecord;
    inmate?: Inmate;
    idempotentReplay?: boolean;
    conflict?: boolean;
  } {
    const opCheck = validateOperationIdFormat(input.operationId);
    if (!opCheck.ok) {
      return { success: false, message: opCheck.message };
    }
    const opId = opCheck.operationId;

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
      { label: 'emergencyContactPhone', value: input.emergencyContactPhone, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX }
    ]);
    if (!dlpCheck.ok) {
      return { success: false, message: dlpCheck.message };
    }

    if (opId) {
      const lock = this.offlineIdempotencyLocks.get(this.buildOfflineLockKey(user.uid, opId));
      if (lock) {
        if (lock.operationType !== 'RESOLVE_PENDENCY') {
          return {
            success: false,
            conflict: true,
            message: 'Conflito de idempotência: operationId associado a outro tipo de operação.'
          };
        }
        if (lock.admissionId !== admissionId) {
          return {
            success: false,
            conflict: true,
            message: 'Conflito de idempotência: operationId reutilizado para internamento alvo distinto.'
          };
        }
        const lockAdm = this.admissions.find((a) => a.admissionId === lock.admissionId);
        const lockInm = lockAdm ? this.inmates.find((i) => i.inmateId === lockAdm.inmateId) : undefined;
        const replayed = lockAdm?.pendingDocumentations?.find((p) => p.pendencyId === lock.targetId);
        if (!lockAdm || !lockInm || !replayed || replayed.status !== 'RESOLVIDA') {
          return {
            success: false,
            conflict: true,
            message: 'Conflito de idempotência: registo original da pendência não localizado ou inconsistente.'
          };
        }
        if (pendencyId !== replayed.pendencyId && pendencyId !== replayed.category) {
          return {
            success: false,
            conflict: true,
            message: 'Conflito de idempotência: operationId reutilizado para pendência distinta.'
          };
        }
        const replayHash = buildResolvePendencyPayloadHash(
          user.uid,
          admissionId,
          replayed.pendencyId,
          input as Record<string, unknown>
        );
        if (lock.payloadHash !== replayHash) {
          return {
            success: false,
            conflict: true,
            message: 'Conflito de idempotência: operationId reutilizado com payload distinto da resolução original.'
          };
        }
        const permReplay = canResolveAdmissionPendency(user, lockAdm, replayed.category);
        if (!permReplay.allowed) return { success: false, message: `Acesso Negado: ${permReplay.reason}` };
        return {
          success: true,
          message: `Pendência ${replayed.category} preservada (idempotente).`,
          admission: lockAdm,
          inmate: lockInm,
          idempotentReplay: true
        };
      }
    }

    const idx = this.admissions.findIndex((a) => a.admissionId === admissionId);
    if (idx < 0) return { success: false, message: 'Registo de internamento não encontrado.' };
    const adm = this.admissions[idx];
    const inmate = this.inmates.find((i) => i.inmateId === adm.inmateId);
    if (!inmate) return { success: false, message: 'FUR associada não encontrada.' };
    const pendingList = adm.pendingDocumentations || [];

    const target =
      pendingList.find((p) => p.pendencyId === pendencyId) ||
      pendingList.find((p) => p.category === pendencyId && p.status !== 'RESOLVIDA') ||
      pendingList.find((p) => p.category === pendencyId);
    if (!target) return { success: false, message: 'Pendência não encontrada neste internamento.' };

    const perm = canResolveAdmissionPendency(user, adm, target.category);
    if (!perm.allowed) return { success: false, message: `Acesso Negado: ${perm.reason}` };

    if (target.status === 'RESOLVIDA') {
      return {
        success: false,
        message: `Pendência ${target.category} (${target.pendencyId}) já foi regularizada anteriormente.`
      };
    }

    if (input.expectedVersion !== undefined && (inmate.version || 1) !== input.expectedVersion) {
      return {
        success: false,
        message: `Conflito de versão: esperado ${input.expectedVersion}, atual ${inmate.version || 1}.`
      };
    }

    const nowIso = new Date().toISOString();
    let updatedAdm: AdmissionRecord = { ...adm };

    if (target.category === 'IDENTIFICACAO') {
      const targetDocType = input.idDocumentType ?? 'BI';
      if (!isValidIdDocumentType(targetDocType) || targetDocType === 'SEM_DOCUMENTO') {
        return {
          success: false,
          message: `Tipo de documento inválido (${String(targetDocType)}). Utilize BI ou documento alternativo válido.`
        };
      }
      const rawNum = (
        targetDocType === 'BI'
          ? input.biNumber || input.idDocumentNumber || ''
          : input.idDocumentNumber || input.biNumber || ''
      ).trim();
      if (!isMeaningfulBi(rawNum)) {
        return { success: false, message: 'Informe B.I. ou documento alternativo válido para regularização.' };
      }
      const normNum = normalizeCompactCode(rawNum).toUpperCase();
      const conflict = this.inmates.find(
        (i) =>
          i.inmateId !== inmate.inmateId &&
          ((targetDocType === 'BI' &&
            isMeaningfulBi(i.profile.biNumber) &&
            normalizeCompactCode(i.profile.biNumber).toUpperCase() === normNum) ||
            (i.profile.idDocumentType === targetDocType &&
              isMeaningfulBi(i.profile.idDocumentNumber) &&
              normalizeCompactCode(i.profile.idDocumentNumber).toUpperCase() === normNum))
      );
      if (conflict) {
        return {
          success: false,
          message: `Documento (${targetDocType} ${rawNum}) já associado à FUR ${conflict.profile.matricula}.`
        };
      }
      inmate.profile = {
        ...inmate.profile,
        idDocumentType: targetDocType,
        idDocumentNumber: rawNum,
        ...(targetDocType === 'BI' ? { biNumber: rawNum } : {}),
        ...(input.idDocumentValidity?.trim() ? { idDocumentValidity: input.idDocumentValidity.trim() } : {})
      };
      updatedAdm.idDocumentType = targetDocType;
      updatedAdm.idDocumentNumber = rawNum;
      if (targetDocType === 'BI') {
        updatedAdm.biNumber = rawNum;
      }
    } else if (target.category === 'DOCUMENTACAO_PENAL') {
      const cat = input.crimeCategory?.trim() || '';
      const art = input.penalCodeArticle?.trim() || '';
      if (!isMeaningfulText(cat) || !isMeaningfulText(art)) {
        return { success: false, message: 'Informe categoria criminal e artigo do CPA válidos.' };
      }
      inmate.legal = {
        ...inmate.legal,
        crimeCategory: cat,
        penalCodeArticle: art,
        penalClassificationStatus: 'CLASSIFICADA_CPA'
      };
      inmate.admission = { ...inmate.admission, penalClassificationStatus: 'CLASSIFICADA_CPA' };
      updatedAdm.crime = cat;
      updatedAdm.penalClassificationStatus = 'CLASSIFICADA_CPA';
    } else if (target.category === 'TITULO_LEGITIMADOR') {
      const vRes = validateAdmissionTitleByModality({
        modality: normalizeAdmissionModality(adm.admissionModality || 'MANDADO_JUDICIAL_MP'),
        mandateNumber: input.mandateNumber ?? adm.mandateNumber,
        courtName: input.courtName ?? adm.courtName,
        disposalAuthority: input.disposalAuthority ?? adm.disposalAuthority,
        mandateIssueDate: input.mandateIssueDate ?? adm.mandateIssueDate,
        escortingOfficerName: adm.integrityCheck?.escortingOfficerName,
        escortingOfficerOrgan: adm.integrityCheck?.escortingOfficerOrgan,
        originEntity: adm.integrityCheck?.originEntity,
        requestedTitleStatus: input.titleValidationStatus || 'VALIDO'
      });
      if (!vRes.ok) return { success: false, message: vRes.message || 'Título inválido.' };
      const nextMandate = (input.mandateNumber ?? adm.mandateNumber ?? '').trim();
      const nextCourt = (input.courtName ?? adm.courtName ?? '').trim();
      updatedAdm.mandateNumber = nextMandate;
      updatedAdm.courtName = nextCourt;
      updatedAdm.titleValidationStatus = vRes.resolvedTitleStatus;
      inmate.legal.titleValidationStatus = vRes.resolvedTitleStatus;
      inmate.admission.mandateNumber = nextMandate;
      inmate.admission.courtName = nextCourt;
      inmate.admission.titleValidationStatus = vRes.resolvedTitleStatus;
    } else if (target.category === 'INTEGRIDADE_AVALIACAO') {
      const nextStatus = input.integrityStatus || 'SEM_FERIMENTOS_VISIVEIS';
      const hasInj = nextStatus === 'COM_FERIMENTOS';
      updatedAdm.integrityCheck = {
        ...(adm.integrityCheck || { checkedAt: nowIso, checkedByUid: user.uid, checkedByName: user.profile.fullName }),
        integrityStatus: nextStatus,
        hasVisibleInjuries: hasInj,
        ...(hasInj ? { acuteHealthFlag: true } : {}),
        ...(input.integrityNotes?.trim() ? { integrityNotes: input.integrityNotes.trim() } : {})
      };
      if (hasInj) {
        const comm = buildUrgentCommunicationRecord({
          communicationId: `comm-${Date.now()}-int`,
          trigger: 'COM_FERIMENTOS',
          modality: adm.admissionModality,
          summary: `Avaliação posterior registou COM_FERIMENTOS para ${inmate.profile.fullName}.`,
          actor: { uid: user.uid, fullName: user.profile.fullName, role: user.assignments.role },
          nowIso,
          courtName: adm.courtName
        });
        updatedAdm.urgentCommunications = [comm, ...(updatedAdm.urgentCommunications || [])];
        inmate.urgentCommunications = [comm, ...(inmate.urgentCommunications || [])];
        updatedAdm.medicalTriage72h = {
          ...(adm.medicalTriage72h || { status: 'PENDENTE', dueAt: computeSla72hDeadline(adm.timestamp) }),
          immediateRequired: true
        };
      }
    } else if (target.category === 'SIGILO_CLINICO') {
      if (input.confidentialityAcknowledged !== true) {
        return {
          success: false,
          message: 'A regularização de SIGILO_CLINICO exige confirmação explícita (confidentialityAcknowledged: true).'
        };
      }
      inmate.healthAlerts = {
        ...(inmate.healthAlerts || {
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
    } else if (target.category === 'AVERBAMENTO_MANDADO') {
      const nextEndorse = input.warrantEndorsementStatus || 'AVERBADO';
      updatedAdm.integrityCheck = {
        ...(adm.integrityCheck || { checkedAt: nowIso, checkedByUid: user.uid, checkedByName: user.profile.fullName }),
        warrantEndorsementStatus: nextEndorse,
        warrantReverseEndorsed: nextEndorse === 'AVERBADO'
      };
    } else if (target.category === 'IDADE_APURAMENTO') {
      const ageEval = evaluateAdmissionAge({
        dateOfBirth: input.dateOfBirth,
        declaredAgeYears: input.declaredAgeYears,
        ageVerificationStatus: input.ageVerificationStatus || 'CONFIRMADA'
      });
      if (ageEval.isUnder16 || ageEval.ageYears === null) {
        return { success: false, message: 'Idade inválida ou inferior a 16 anos (requer encaminhamento jurisdicional).' };
      }
      inmate.profile = {
        ...inmate.profile,
        ...(input.dateOfBirth ? { dateOfBirth: input.dateOfBirth } : {}),
        ageYearsAtEntry: ageEval.ageYears,
        ageVerificationStatus: ageEval.ageVerificationStatus,
        menor18: ageEval.menor18
      };
      updatedAdm.inmateAgeAtEntry = ageEval.ageYears;
      updatedAdm.ageVerificationStatus = ageEval.ageVerificationStatus;
      updatedAdm.menor18 = ageEval.menor18;
    } else if (target.category === 'ADMINISTRATIVO_FILIACAO') {
      const nextFather =
        input.fatherName !== undefined ? input.fatherName.trim() : inmate.profile.fatherName?.trim() || '';
      const nextMother =
        input.motherName !== undefined ? input.motherName.trim() : inmate.profile.motherName?.trim() || '';
      const targetFilStatus = input.filiationStatus || 'PREENCHIDO';
      if (
        (input.fatherName === undefined && input.motherName === undefined) ||
        (targetFilStatus === 'PREENCHIDO' && !isMeaningfulText(nextFather) && !isMeaningfulText(nextMother))
      ) {
        return {
          success: false,
          message: 'Informe pelo menos o nome do pai ou da mãe válido para regularizar a filiação.'
        };
      }
      inmate.profile = {
        ...inmate.profile,
        ...(input.fatherName !== undefined ? { fatherName: nextFather } : {}),
        ...(input.motherName !== undefined ? { motherName: nextMother } : {}),
        filiationStatus: targetFilStatus
      };
    } else if (target.category === 'ADMINISTRATIVO_MORADA') {
      const nextNeighborhood =
        input.neighborhood !== undefined
          ? input.neighborhood.trim()
          : inmate.profile.neighborhood?.trim() || '';
      const nextAddress =
        input.residenceAddress !== undefined
          ? input.residenceAddress.trim()
          : inmate.profile.residenceAddress?.trim() || '';
      const targetResStatus = input.residenceStatus || 'PREENCHIDO';
      if (
        (input.neighborhood === undefined && input.residenceAddress === undefined) ||
        (targetResStatus === 'PREENCHIDO' && !isMeaningfulText(nextNeighborhood) && !isMeaningfulText(nextAddress))
      ) {
        return {
          success: false,
          message: 'Informe bairro ou endereço de residência válido para regularizar a morada.'
        };
      }
      inmate.profile = {
        ...inmate.profile,
        ...(input.neighborhood !== undefined ? { neighborhood: nextNeighborhood } : {}),
        ...(input.residenceAddress !== undefined ? { residenceAddress: nextAddress } : {}),
        residenceStatus: targetResStatus
      };
    } else if (target.category === 'ADMINISTRATIVO_CONTACTO') {
      const nextName =
        input.emergencyContactName !== undefined
          ? input.emergencyContactName.trim()
          : inmate.profile.emergencyContact?.name?.trim() || '';
      const nextPhone =
        input.emergencyContactPhone !== undefined
          ? input.emergencyContactPhone.trim()
          : inmate.profile.emergencyContact?.phone?.trim() || '';
      const nextRel =
        input.emergencyContactRelationship !== undefined
          ? input.emergencyContactRelationship.trim()
          : inmate.profile.emergencyContact?.relationship?.trim() || 'Familiar';
      const targetContactStatus = input.contactStatus || 'PREENCHIDO';
      if (
        (input.emergencyContactName === undefined && input.emergencyContactPhone === undefined) ||
        (targetContactStatus === 'PREENCHIDO' && (!isMeaningfulText(nextName) || !isMeaningfulText(nextPhone)))
      ) {
        return {
          success: false,
          message: 'Informe nome e telefone válidos do contacto familiar/emergência para regularizar o contacto.'
        };
      }
      inmate.profile = {
        ...inmate.profile,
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
      ? buildResolvePendencyPayloadHash(user.uid, admissionId, target.pendencyId, input as Record<string, unknown>)
      : '';

    const updatedPending = pendingList.map((p) =>
      p.pendencyId === target.pendencyId
        ? {
            ...p,
            status: 'RESOLVIDA' as const,
            resolvedAt: nowIso,
            resolvedByUid: user.uid,
            resolvedByName: user.profile.fullName,
            resolvedByRole: user.assignments.role,
            ...(input.resolutionNote?.trim() ? { resolutionNote: input.resolutionNote.trim() } : {}),
            ...(opId ? { operationId: opId, payloadHash: computedPayloadHash } : {})
          }
        : p
    );
    updatedAdm.pendingDocumentations = updatedPending;
    if (opId) {
      updatedAdm.processedOperationIds = [
        ...(adm.processedOperationIds || []).slice(-19),
        opId
      ];
      updatedAdm.operationId = opId;
      updatedAdm.syncStatus = 'PENDING_SYNC';
    }
    inmate.pendingDocumentations = updatedPending;
    inmate.version = (inmate.version || 1) + 1;
    inmate.updatedAt = nowIso;
    inmate.updatedBy = user.profile.fullName;
    this.admissions[idx] = updatedAdm;
    if (opId) {
      this.offlineIdempotencyLocks.set(this.buildOfflineLockKey(user.uid, opId), {
        operationType: 'RESOLVE_PENDENCY',
        uid: user.uid,
        operationId: opId,
        targetId: target.pendencyId,
        payloadHash: computedPayloadHash,
        admissionId,
        inmateId: inmate.inmateId,
        createdAt: nowIso
      });
      this.recordOfflinePendingSync({
        operationId: opId,
        operationType: 'RESOLVE_PENDENCY',
        uid: user.uid,
        targetId: target.pendencyId,
        admissionId,
        inmateId: inmate.inmateId,
        pendencyId: target.pendencyId,
        payloadHash: computedPayloadHash,
        summaryLabel: buildNonPiiOfflineSummaryLabel('RESOLVE_PENDENCY', {
          pendencyCategory: target.category,
          admissionId,
          matricula: inmate.profile.matricula
        }),
        requestPayload: {
          kind: 'RESOLVE_PENDENCY',
          endpointContext: {
            admissionId,
            pendencyId: target.pendencyId
          },
          body: {
            ...(input as Record<string, unknown>),
            operationId: opId
          }
        }
      });
    }
    this.syncNationalIndexFromInmate(inmate);
    this.notify();
    return {
      success: true,
      message: `Pendência ${target.category} regularizada na mesma FUR (${inmate.profile.matricula}).`,
      admission: updatedAdm,
      inmate
    };
  }

  // Momento Zero: Devolução formal à procedência (Art. 13.º al. h) e 89.º al. e))
  registerOriginReturnAdmissionOffline(
    user: PnapUser,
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
  ): { success: boolean; message: string; admission?: AdmissionRecord; idempotentReplay?: boolean; conflict?: boolean } {
    const estId = input.establishmentId?.trim() || '';
    const perm = canIssueOriginReturnOrder(user, input.provinceId, estId);
    if (!perm.allowed) return { success: false, message: `Acesso Negado: ${perm.reason}` };

    const opCheck = validateOperationIdFormat(input.operationId);
    if (!opCheck.ok || !opCheck.operationId) {
      return {
        success: false,
        message: opCheck.ok
          ? 'operationId válido e determinístico é obrigatório para devolução à procedência.'
          : opCheck.message
      };
    }
    const opId = opCheck.operationId;

    if (
      !input.directorReturnOrderRef?.trim() ||
      !input.fullName?.trim() ||
      !input.escortingOfficerName?.trim()
    ) {
      return {
        success: false,
        message: 'Nome do conduzido, agente condutor e referência do despacho de devolução do Diretor são obrigatórios.'
      };
    }
    if (!input.returnReason?.trim()) {
      return {
        success: false,
        message: 'Fundamente formalmente o motivo da devolução à procedência (returnReason).'
      };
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
      return { success: false, message: dlpCheck.message };
    }

    const targetScopeId = `${input.provinceId}:${estId}`;
    const computedPayloadHash = buildOriginReturnPayloadHash(user.uid, {
      ...input,
      establishmentId: estId
    } as Record<string, unknown>);

    const lock = this.offlineIdempotencyLocks.get(this.buildOfflineLockKey(user.uid, opId));
    if (lock) {
      if (lock.operationType !== 'RETURN_ORIGIN') {
        return {
          success: false,
          conflict: true,
          message: 'Conflito de idempotência: operationId associado a outro tipo de operação.'
        };
      }
      if (lock.payloadHash !== computedPayloadHash || lock.targetId !== targetScopeId) {
        return {
          success: false,
          conflict: true,
          message: 'Conflito de idempotência: operationId reutilizado com payload ou alvo distinto da devolução original.'
        };
      }
      const existingAdm = this.admissions.find((a) => a.admissionId === lock.admissionId);
      if (!existingAdm) {
        return {
          success: false,
          conflict: true,
          message: 'Conflito de idempotência: devolução original associada ao operationId não localizada.'
        };
      }
      return {
        success: true,
        message: `Devolução à procedência preservada (idempotente · ${existingAdm.integrityCheck?.directorReturnOrderRef || ''}).`,
        admission: existingAdm,
        idempotentReplay: true
      };
    }

    const nowIso = new Date().toISOString();
    const admissionId = `adm-dev-${Date.now()}`;
    const orderNum =
      input.directorReturnOrderRef.trim() || generateReturnOriginOrderNumber(input.provinceId);
    const resolvedIntegrityStatus: PhysicalIntegrityStatus =
      input.integrityStatus === 'SEM_FERIMENTOS_VISIVEIS' ||
      input.integrityStatus === 'COM_FERIMENTOS' ||
      input.integrityStatus === 'NAO_AVALIADO'
        ? input.integrityStatus
        : 'NAO_AVALIADO';
    const hasVisibleInjuries = resolvedIntegrityStatus === 'COM_FERIMENTOS';

    const urgentComm = hasVisibleInjuries
      ? buildUrgentCommunicationRecord({
          communicationId: `comm-${Date.now()}-ret`,
          trigger: 'COM_FERIMENTOS',
          summary: `Sinalização de ferimentos visíveis na devolução formal à procedência (${orderNum}) de ${input.fullName.trim()}. Assistência médica imediata acionada.`,
          actor: { uid: user.uid, fullName: user.profile.fullName, role: user.assignments.role },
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
      registeredBy: user.profile.fullName,
      mandateNumber: input.mandateNumber?.trim() || 'N/D',
      stage: 'DEVOLVIDO_PROCEDENCIA',
      operationId: opId,
      lastOperationId: opId,
      processedOperationIds: [opId],
      syncStatus: 'PENDING_SYNC',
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
        checkedByUid: user.uid,
        checkedByName: user.profile.fullName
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
          actorUid: user.uid,
          actorName: user.profile.fullName,
          actorRole: user.assignments.role,
          detail: `Devolução formal à procedência (${orderNum}) · ${input.escortingOfficerName.trim()}${
            hasVisibleInjuries ? ' · Alerta clínico imediato acionado' : ''
          }`
        }
      ]
    };

    this.admissions.unshift(record);
    this.offlineIdempotencyLocks.set(this.buildOfflineLockKey(user.uid, opId), {
      operationType: 'RETURN_ORIGIN',
      uid: user.uid,
      operationId: opId,
      targetId: targetScopeId,
      payloadHash: computedPayloadHash,
      admissionId,
      createdAt: nowIso
    });
    this.recordOfflinePendingSync({
      operationId: opId,
      operationType: 'RETURN_ORIGIN',
      uid: user.uid,
      targetId: targetScopeId,
      admissionId,
      payloadHash: computedPayloadHash,
      summaryLabel: buildNonPiiOfflineSummaryLabel('RETURN_ORIGIN', {
        provinceId: input.provinceId,
        orderRef: orderNum
      }),
      requestPayload: {
        kind: 'RETURN_ORIGIN',
        body: {
          ...(input as Record<string, unknown>),
          operationId: opId
        }
      }
    });
    this.auditLogs.unshift({
      eventId: `evt-dev-${Date.now()}`,
      timestamp: nowIso,
      userId: user.uid,
      userName: user.profile.fullName,
      userRole: user.assignments.role,
      userScopeProvince: input.provinceId,
      action: 'ADMISSION_RETURNED_TO_ORIGIN',
      targetResource: `pnap/admissions/${admissionId}`,
      details: `Devolução formal à procedência (${orderNum}): ${record.fullName} · Condutor: ${input.escortingOfficerName.trim()} · Integridade: ${resolvedIntegrityStatus}.`,
      ipAddress: '10.0.0.1 (Terminal PNAP)',
      jurisdictionStatus: 'AUTHORIZED'
    });
    this.notify();
    return {
      success: true,
      message: `Devolução à procedência registada (${orderNum}) sem abertura de FUR.`,
      admission: record
    };
  }

  // Blocos C & D: Psicologia e Reabilitação (30 dias & Compartimentação)
  recordAdmissionPsychRehabOffline(
    user: PnapUser,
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
          profissaoAnterior?: string;
          workAptitude: string;
          aptidoes?: string[];
          contactosFamiliares?: string;
          necessidadesEscolares?: string;
          necessidadesLaborais?: string;
          socioEconomicStatus: string;
          internalConflictsOrCoDefendants?: string;
          observationPavilion30DaysConfirmed: boolean;
          recommendedDefinitiveBlock?: DefinitiveBlockCode;
          isPrimaryOffender?: boolean;
          isPregnant8thMonth?: boolean;
          hasChildUnder3Years?: boolean;
          mandatorySeparationsApplied?: string[];
          operationId?: string;
        }
  ): { success: boolean; message: string; admission?: AdmissionRecord; inmate?: Inmate } {
    const rawAny = input as Record<string, unknown>;
    const dlpCheck = validateOperationalTextFields(
      input.mode === 'PSYCHOLOGY'
        ? [{ label: 'observations', value: input.observations, maxLength: OPERATIONAL_TEXT_LIMITS.NOTES_MAX }]
        : [
            { label: 'operationId', value: rawAny.operationId, maxLength: OPERATIONAL_TEXT_LIMITS.OPERATION_ID_MAX, skipDlp: true },
            { label: 'familyEnvironment', value: input.familyEnvironment, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
            { label: 'effectiveEducation', value: input.effectiveEducation, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
            { label: 'profissaoAnterior', value: rawAny.profissaoAnterior, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
            { label: 'workAptitude', value: input.workAptitude, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
            { label: 'socioEconomicStatus', value: input.socioEconomicStatus, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
            { label: 'contactosFamiliares', value: rawAny.contactosFamiliares, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
            { label: 'necessidadesEscolares', value: rawAny.necessidadesEscolares, maxLength: OPERATIONAL_TEXT_LIMITS.NOTES_MAX },
            { label: 'necessidadesLaborais', value: rawAny.necessidadesLaborais, maxLength: OPERATIONAL_TEXT_LIMITS.NOTES_MAX },
            {
              label: 'internalConflictsOrCoDefendants',
              value: input.internalConflictsOrCoDefendants,
              maxLength: OPERATIONAL_TEXT_LIMITS.NOTES_MAX
            },
            ...(Array.isArray(rawAny.aptidoes)
              ? rawAny.aptidoes.map((a, idx) => ({
                  label: `aptidoes[${idx}]`,
                  value: a,
                  maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX
                }))
              : [])
          ]
    );
    if (!dlpCheck.ok) {
      return { success: false, message: dlpCheck.message };
    }

    const idx = this.admissions.findIndex((a) => a.admissionId === admissionId);
    if (idx < 0) return { success: false, message: 'Registo de internamento não encontrado.' };
    const adm = this.admissions[idx];
    const inmate = this.inmates.find((i) => i.inmateId === adm.inmateId);
    if (!inmate) return { success: false, message: 'FUR associada não encontrada.' };

    const nowIso = new Date().toISOString();

    if (input.mode === 'PSYCHOLOGY') {
      const perm = canRecordPsychologyInterview(user, adm);
      if (!perm.allowed) return { success: false, message: `Acesso Negado: ${perm.reason}` };

      const psychologyInterview: AdmissionPsychologyInterview = {
        psychicState: input.psychicState,
        selfHarmRisk: Boolean(input.selfHarmRisk),
        withdrawalSigns: Boolean(input.withdrawalSigns),
        psychoticEpisodeSigns: Boolean(input.psychoticEpisodeSigns),
        observations: input.observations?.trim() || 'Entrevista psicológica primária concluída.',
        referredToRehabilitation: Boolean(input.referredToRehabilitation ?? true),
        interviewedAt: nowIso,
        interviewedByUid: user.uid,
        interviewedByName: user.profile.fullName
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
            actorUid: user.uid,
            actorName: user.profile.fullName,
            actorRole: user.assignments.role,
            detail: `Psicologia: ${input.psychicState}${input.referredToRehabilitation ? ' · Encaminhado Reabilitação' : ''}`
          }
        ]
      };

      inmate.healthAlerts = {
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
      };
      inmate.version = (inmate.version || 1) + 1;
      inmate.updatedAt = nowIso;
      inmate.updatedBy = user.profile.fullName;

      this.admissions[idx] = updatedAdm;
      this.notify();
      return {
        success: true,
        message: `Entrevista psicológica (${input.psychicState}) registada.`,
        admission: updatedAdm,
        inmate
      };
    }

    const perm = canRecordRehabilitationIntake(user, adm);
    if (!perm.allowed) return { success: false, message: `Acesso Negado: ${perm.reason}` };

    if ((input as { operationId?: string }).operationId && adm.rehabilitationIntake?.lastOperationId === (input as { operationId?: string }).operationId) {
      return { success: true, message: 'Operação já processada (idempotente).', admission: adm, inmate };
    }
    if ((input as { expectedVersion?: number }).expectedVersion !== undefined && (inmate.version || 1) !== (input as { expectedVersion?: number }).expectedVersion) {
      return {
        success: false,
        message: `Conflito de versão otimista na FUR (esperada v${(input as { expectedVersion?: number }).expectedVersion}, atual v${inmate.version || 1}).`
      };
    }

    const rawInput = input as typeof input & {
      leituraEscrita?: 'DOMINA' | 'ELEMENTAR' | 'ANALFABETO';
      profissaoAnterior?: string;
      aptidoes?: string[];
      contactosFamiliares?: string;
      necessidadesEscolares?: string;
      necessidadesLaborais?: string;
      familiaDelitiva?: RehabilitationCrimeFamilyBucket;
      operationId?: string;
    };
    const bucket = rawInput.familiaDelitiva || mapCrimeFamilyCodeToRehabBucket(adm.crimeFamily);
    const blockRec = resolveTechnicalBlockRecommendation(bucket);
    const recommendedDefinitiveBlock = input.recommendedDefinitiveBlock || blockRec.definitiveCode;
    const observationStartedAt = adm.triageStartedAt || adm.timestamp || nowIso;
    const observationEndDate = computeSlaDaysDeadline(observationStartedAt, 30).split('T')[0];

    const rehabilitationIntake: AdmissionRehabilitationIntake = {
      familyEnvironment: input.familyEnvironment?.trim() || 'Em levantamento social',
      effectiveEducation: input.effectiveEducation?.trim() || inmate.rehabilitation.educationLevel,
      ...(rawInput.leituraEscrita ? { leituraEscrita: rawInput.leituraEscrita } : {}),
      ...(rawInput.profissaoAnterior?.trim() ? { profissaoAnterior: rawInput.profissaoAnterior.trim() } : {}),
      workAptitude: input.workAptitude?.trim() || 'A definir em observação',
      ...(rawInput.aptidoes?.length ? { aptidoes: rawInput.aptidoes.map((a) => a.trim()).filter(Boolean) } : {}),
      ...(rawInput.contactosFamiliares?.trim() ? { contactosFamiliares: rawInput.contactosFamiliares.trim() } : {}),
      ...(rawInput.necessidadesEscolares?.trim() ? { necessidadesEscolares: rawInput.necessidadesEscolares.trim() } : {}),
      ...(rawInput.necessidadesLaborais?.trim() ? { necessidadesLaborais: rawInput.necessidadesLaborais.trim() } : {}),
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
      recordedByUid: user.uid,
      recordedByName: user.profile.fullName,
      version: (adm.rehabilitationIntake?.version || 0) + 1,
      ...(rawInput.operationId ? { lastOperationId: rawInput.operationId } : {})
    };

    const updatedAdm: AdmissionRecord = {
      ...adm,
      rehabilitationIntake,
      stageHistory: [
        ...(adm.stageHistory || []),
        {
          stage: adm.stage || 'CELA_TRIAGEM_ATRIBUIDA',
          timestamp: nowIso,
          actorUid: user.uid,
          actorName: user.profile.fullName,
          actorRole: user.assignments.role,
          detail: `Reabilitação: Receção 30d (até ${observationEndDate}) · Recomendação técnica ${blockRec.bloco}`
        }
      ]
    };

    inmate.rehabilitation = {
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
    };
    inmate.version = (inmate.version || 1) + 1;
    inmate.updatedAt = nowIso;
    inmate.updatedBy = user.profile.fullName;

    this.admissions[idx] = updatedAdm;
    this.notify();
    return {
      success: true,
      message: `Entrevista primária registada (${blockRec.bloco} como recomendação técnica).`,
      admission: updatedAdm,
      inmate
    };
  }

  // Bloco E2: Ofício ao Juiz da Causa / MP (15 a 30 dias · insistência única 15d)
  manageAdmissionCourtOficioOffline(
    user: PnapUser,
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
  ): { success: boolean; message: string; admission?: AdmissionRecord; inmate?: Inmate; conflict?: boolean } {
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
      return { success: false, message: dlpCheck.message };
    }

    const idx = this.admissions.findIndex((a) => a.admissionId === admissionId);
    if (idx < 0) return { success: false, message: 'Registo de internamento não encontrado.' };
    const adm = this.admissions[idx];
    const perm = canManageCourtRequestOficio(user, adm);
    if (!perm.allowed) return { success: false, message: `Acesso Negado: ${perm.reason}` };
    const inmate = this.inmates.find((i) => i.inmateId === adm.inmateId);
    if (!inmate) return { success: false, message: 'FUR associada não encontrada.' };

    if (input.operationId && adm.courtRequestTask?.lastOperationId === input.operationId) {
      return { success: true, message: 'Operação já processada (idempotente).', admission: adm, inmate };
    }
    if (input.expectedVersion !== undefined && (inmate.version || 1) !== input.expectedVersion) {
      return {
        success: false,
        conflict: true,
        message: `Conflito de versão na FUR (esperada v${input.expectedVersion}, atual v${inmate.version || 1}).`
      };
    }

    const nowIso = new Date().toISOString();
    const currentTask: AdmissionCourtRequestTask = adm.courtRequestTask || {
      status: 'PENDENTE',
      dueAt15Days: computeSlaDaysDeadline(adm.timestamp, 15),
      dueAt30Days: computeSlaDaysDeadline(adm.timestamp, 30)
    };

    if (input.action === 'REITERATE_15D') {
      const check15d = validateCourtRequest15dInsistence(currentTask, nowIso);
      if (!check15d.allowed) {
        return { success: false, message: check15d.message! };
      }
    }

    const oficioNum =
      input.oficioNumber?.trim() || currentTask.oficioNumber || generateCourtOficioNumber(adm.provinceId);

    const nextTask: AdmissionCourtRequestTask = {
      ...currentTask,
      oficioNumber: oficioNum,
      handledByName: user.profile.fullName,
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
              ...(input.diretorProvincialRef?.trim() ? { diretorProvincialRef: input.diretorProvincialRef.trim() } : {}),
              enviadoDelegadoMinint: Boolean(input.enviadoDelegadoMinint ?? true),
              ...(input.delegadoMinintRef?.trim() ? { delegadoMinintRef: input.delegadoMinintRef.trim() } : {}),
              copiaDiretorGeral: Boolean(input.copiaDiretorGeral ?? true),
              ...(input.copiaDiretorGeralRef?.trim() ? { copiaDiretorGeralRef: input.copiaDiretorGeralRef.trim() } : {}),
              comunicadaEm: nowIso,
              comunicadaPorUid: user.uid,
              comunicadaPorNome: user.profile.fullName,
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
          actorUid: user.uid,
          actorName: user.profile.fullName,
          actorRole: user.assignments.role,
          detail: `Ofício Juiz (${oficioNum}): ${nextTask.status}`
        }
      ]
    };

    inmate.documents.unshift({
      documentId: `doc-of-${Date.now()}`,
      title: `Ofício ao Juiz ${oficioNum} (${nextTask.status})`,
      type: 'OFICIO_JUIZ',
      uploadDate: nowIso.split('T')[0],
      fileSize: 'Oficial PNAP'
    });
    inmate.version = (inmate.version || 1) + 1;
    inmate.updatedAt = nowIso;
    inmate.updatedBy = user.profile.fullName;

    this.admissions[idx] = updatedAdm;
    this.notify();
    return {
      success: true,
      message: `Ofício judicial ${oficioNum} atualizado (${nextTask.status}).`,
      admission: updatedAdm,
      inmate
    };
  }

  // Bloco E3: Acta de Conclusão de Observação (30 dias — Art. 19.º n.º 2)
  signObservationConclusionActOffline(
    user: PnapUser,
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
  ): { success: boolean; message: string; admission?: AdmissionRecord; inmate?: Inmate; conflict?: boolean } {
    const dlpCheck = validateOperationalTextFields([
      { label: 'operationId', value: input.operationId, maxLength: OPERATIONAL_TEXT_LIMITS.OPERATION_ID_MAX, skipDlp: true },
      { label: 'provincialDispatchRef', value: input.provincialDispatchRef, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
      { label: 'summaryNotes', value: input.summaryNotes, maxLength: OPERATIONAL_TEXT_LIMITS.NOTES_MAX }
    ]);
    if (!dlpCheck.ok) {
      return { success: false, message: dlpCheck.message };
    }

    const idx = this.admissions.findIndex((a) => a.admissionId === admissionId);
    if (idx < 0) return { success: false, message: 'Registo de internamento não encontrado.' };
    const adm = this.admissions[idx];
    const perm = canSignObservationConclusionAct(user, adm);
    if (!perm.allowed) return { success: false, message: `Acesso Negado: ${perm.reason}` };
    const inmate = this.inmates.find((i) => i.inmateId === adm.inmateId);
    if (!inmate) return { success: false, message: 'FUR associada não encontrada.' };

    if (input.operationId && adm.observationConclusionAct?.lastOperationId === input.operationId) {
      return { success: true, message: 'Acta já processada (idempotente).', admission: adm, inmate };
    }
    if (input.expectedVersion !== undefined && (inmate.version || 1) !== input.expectedVersion) {
      return {
        success: false,
        conflict: true,
        message: `Conflito de versão na FUR (esperada v${input.expectedVersion}, atual v${inmate.version || 1}).`
      };
    }

    const nowIso = new Date().toISOString();
    const existingAct = adm.observationConclusionAct;
    const actNumber = existingAct?.actNumber || generateObservationActNumber(adm.provinceId);

    const act: AdmissionObservationAct = {
      ...(existingAct || {}),
      status: 'CONCLUIDA',
      startedAtReception: existingAct?.startedAtReception || adm.triageStartedAt || adm.timestamp,
      dueAt30Days: existingAct?.dueAt30Days || computeSlaDaysDeadline(adm.timestamp, 30),
      actNumber,
      interviewDate: nowIso.split('T')[0],
      summaryNotes:
        input.summaryNotes?.trim() || 'Entrevista presencial de conclusão de observação (30 dias).',
      signedByDirector: true,
      signedBySpecialists: Boolean(input.signedBySpecialists),
      signedByInmate: Boolean(input.signedByInmate),
      sentToProvincialDirectorate: Boolean(input.sentToProvincialDirectorate),
      ...(input.provincialDispatchRef?.trim()
        ? { provincialDispatchRef: input.provincialDispatchRef.trim() }
        : {}),
      ...(input.sentToProvincialDirectorate ? { provincialSentAt: nowIso } : {}),
      completedAt: nowIso,
      completedByUid: user.uid,
      completedByName: user.profile.fullName,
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
          actorUid: user.uid,
          actorName: user.profile.fullName,
          actorRole: user.assignments.role,
          detail: `Acta 30d (${actNumber}) concluída${act.sentToProvincialDirectorate ? ' · Cópia Direção Provincial' : ''}`
        }
      ]
    };

    inmate.admission = {
      ...inmate.admission,
      triageObservationActRef: actNumber
    };
    inmate.documents.unshift({
      documentId: `doc-acta30-${Date.now()}`,
      title: `Acta Conclusão Observação ${actNumber}`,
      type: 'ACTA_OBSERVACAO',
      uploadDate: nowIso.split('T')[0],
      fileSize: 'Oficial PNAP'
    });
    inmate.version = (inmate.version || 1) + 1;
    inmate.updatedAt = nowIso;
    inmate.updatedBy = user.profile.fullName;

    this.admissions[idx] = updatedAdm;
    this.notify();
    return {
      success: true,
      message: `Acta de Conclusão de Observação (${actNumber}) assinada.`,
      admission: updatedAdm,
      inmate
    };
  }

  // Bloco E4: Plano Individual de Reabilitação / Acompanhamento (pós-30 dias — Art. 21.º)
  createAdmissionIndividualPlanOffline(
    user: PnapUser,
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
  ): { success: boolean; message: string; admission?: AdmissionRecord; inmate?: Inmate } {
    const idx = this.admissions.findIndex((a) => a.admissionId === admissionId);
    if (idx < 0) return { success: false, message: 'Registo de internamento não encontrado.' };
    const adm = this.admissions[idx];
    const perm = canCreateIndividualPlan(user, adm);
    if (!perm.allowed) return { success: false, message: `Acesso Negado: ${perm.reason}` };
    const inmate = this.inmates.find((i) => i.inmateId === adm.inmateId);
    if (!inmate) return { success: false, message: 'FUR associada não encontrada.' };

    const res = this.upsertRehabPlanOffline(user, {
      furId: inmate.inmateId,
      internamentoId: adm.admissionId,
      estado: 'ATIVO',
      regimeProposto:
        input.recommendedRegime === 'SEMI_ABERTO' ? 'SEMIABERTO' : input.recommendedRegime || 'FECHADO',
      trabalho: input.workshopOrWork,
      formacao: input.trainingActivities,
      escolaridade: input.schoolingGradeOrCourse,
      atividadesFormativas: input.trainingActivities,
      temposLivres: input.leisureOccupation,
      assinaturaOuDigitalRecluso: input.inmateSignedOrFingerprint,
      operationId: input.operationId,
      expectedVersion: input.expectedVersion
    });
    if (!res.success) {
      return { success: false, message: res.message };
    }
    return {
      success: true,
      message: res.message,
      admission: this.admissions[idx],
      inmate: res.inmate
    };
  }

  // --- 8. VISITAS, VISITANTES & INCIDENTES INTEGRADOS DIRETAMENTE NA FUR (SEM DUPLICAÇÃO) ---
  getVisitorsFromFursOffline(user: PnapUser): VisitorRecord[] {
    const byId = new Map<string, VisitorRecord>();
    this.inmates
      .filter((i) => this.canOperateProvince(user, i.provinceId))
      .forEach((inm) => {
        (inm.visitors || []).forEach((v) => {
          byId.set(v.visitorId, {
            visitorId: v.visitorId,
            fullName: v.fullName,
            biNumber: v.biNumber,
            phone: v.phone,
            relationship: v.relationship,
            inmateId: inm.inmateId,
            inmateName: inm.profile.fullName,
            provinceId: inm.provinceId,
            establishmentId: inm.establishmentId,
            lastVisitDate: v.lastVisitDate || '',
            status: v.status
          });
        });
      });
    if (this.shouldAllowMockSeed()) {
      MOCK_VISITORS.forEach((mv) => {
        if (this.canOperateProvince(user, mv.provinceId) && !byId.has(mv.visitorId)) {
          byId.set(mv.visitorId, mv);
        }
      });
    }
    return Array.from(byId.values());
  }

  getVisitsFromFursOffline(user: PnapUser): VisitRecord[] {
    const byId = new Map<string, VisitRecord>();
    const estScoped =
      user.assignments.role !== 'CENTRAL_ADMIN' &&
      user.assignments.role !== 'PROVINCIAL_COMMAND' &&
      user.assignments.role !== 'AUDITOR_INSPECTOR' &&
      user.assignments.assignedEstablishmentId
        ? user.assignments.assignedEstablishmentId
        : undefined;

    this.inmates
      .filter(
        (i) =>
          this.canOperateProvince(user, i.provinceId) &&
          (!estScoped || i.establishmentId === estScoped)
      )
      .forEach((inm) => {
        const biByVisId = new Map<string, string>();
        (inm.visitors || []).forEach((v) => {
          if (v.biNumber) biByVisId.set(v.visitorId, v.biNumber);
        });
        (inm.visits || []).forEach((vst) => {
          const status =
            vst.status || (vst.exitAt ? 'CONCLUIDA' : vst.inspectionPassed ? 'NO_INTERIOR' : undefined);
          byId.set(vst.visitId, {
            visitId: vst.visitId,
            visitorId: vst.visitorId,
            visitorName: vst.visitorName,
            ...(vst.visitorBi || biByVisId.get(vst.visitorId)
              ? { visitorBi: vst.visitorBi || biByVisId.get(vst.visitorId) }
              : {}),
            inmateId: inm.inmateId,
            inmateName: inm.profile.fullName,
            provinceId: inm.provinceId,
            establishmentId: inm.establishmentId,
            date: vst.date,
            timeSlot: vst.timeSlot,
            inspectionPassed: vst.inspectionPassed,
            dutyOfficer: vst.dutyOfficer,
            ...(vst.notes ? { notes: vst.notes } : {}),
            ...(status ? { status } : {}),
            ...(vst.enteredAt ? { enteredAt: vst.enteredAt } : {}),
            ...(vst.entryRecordedBy ? { entryRecordedBy: vst.entryRecordedBy } : {}),
            ...(vst.exitAt ? { exitAt: vst.exitAt } : {}),
            ...(vst.exitRecordedBy ? { exitRecordedBy: vst.exitRecordedBy } : {}),
            ...(vst.exitRecordedByName ? { exitRecordedByName: vst.exitRecordedByName } : {}),
            ...(vst.exitOperationId ? { exitOperationId: vst.exitOperationId } : {})
          });
        });
      });
    if (this.shouldAllowMockSeed()) {
      MOCK_VISITS.forEach((mv) => {
        if (
          (!mv.provinceId || this.canOperateProvince(user, mv.provinceId)) &&
          (!estScoped || mv.establishmentId === estScoped) &&
          !byId.has(mv.visitId)
        ) {
          byId.set(mv.visitId, mv);
        }
      });
    }
    return Array.from(byId.values()).sort((a, b) =>
      (b.enteredAt || b.date).localeCompare(a.enteredAt || a.date)
    );
  }

  registerVisitorOnFurOffline(
    user: PnapUser,
    inmateId: string,
    payload: { fullName: string; biNumber: string; phone?: string; relationship?: string }
  ): { success: boolean; message: string; visitor?: VisitorRecord; inmate?: Inmate } {
    const inmate = this.inmates.find((i) => i.inmateId === inmateId);
    if (!inmate) return { success: false, message: 'FUR do recluso não encontrada.' };
    if (!this.canOperateProvince(user, inmate.provinceId)) {
      return { success: false, message: 'Sem jurisdição provincial sobre esta FUR.' };
    }
    const custody = inmate.custodyState || inmate.currentStatus;
    if (custody === 'LIBERTADO' || custody === 'FALECIDO') {
      return { success: false, message: `Não é possível vincular visitante a recluso ${custody}.` };
    }
    const nowIso = new Date().toISOString();
    const normBi = payload.biNumber.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    const list = [...(inmate.visitors || [])];
    const existingIdx = list.findIndex(
      (v) => v.biNumber.trim().toUpperCase().replace(/[^A-Z0-9]/g, '') === normBi
    );
    let embedded: InmateVisitor;
    let actionLabel = 'autorizado';
    if (existingIdx >= 0) {
      if (list[existingIdx].status === 'SUSPENSO') {
        return {
          success: false,
          message: `Visitante ${list[existingIdx].fullName} já consta como SUSPENSO nesta FUR.`
        };
      }
      embedded = {
        ...list[existingIdx],
        fullName: payload.fullName.trim(),
        phone: (payload.phone || list[existingIdx].phone || '').trim(),
        relationship: (payload.relationship || list[existingIdx].relationship || 'Familiar').trim()
      };
      list[existingIdx] = embedded;
      actionLabel = 'atualizado';
    } else {
      embedded = {
        visitorId: `vis-${Date.now()}`,
        fullName: payload.fullName.trim(),
        biNumber: payload.biNumber.trim(),
        phone: (payload.phone || '').trim(),
        relationship: (payload.relationship || 'Familiar').trim(),
        status: 'AUTORIZADO',
        registeredAt: nowIso,
        registeredBy: user.profile.fullName
      };
      list.unshift(embedded);
    }

    inmate.visitors = list;
    inmate.version = (inmate.version || 1) + 1;
    inmate.updatedAt = nowIso;
    inmate.updatedBy = user.profile.fullName;
    this.syncNationalIndexFromInmate(inmate);

    const record: VisitorRecord = {
      visitorId: embedded.visitorId,
      fullName: embedded.fullName,
      biNumber: embedded.biNumber,
      phone: embedded.phone,
      relationship: embedded.relationship,
      inmateId: inmate.inmateId,
      inmateName: inmate.profile.fullName,
      provinceId: inmate.provinceId,
      establishmentId: inmate.establishmentId,
      lastVisitDate: embedded.lastVisitDate || '',
      status: embedded.status
    };
    this.notify();
    return {
      success: true,
      message: `Visitante ${embedded.fullName} ${actionLabel} diretamente na FUR (${inmate.profile.matricula}).`,
      visitor: record,
      inmate
    };
  }

  toggleVisitorStatusOnFurOffline(
    user: PnapUser,
    inmateId: string,
    visitorId: string,
    status: 'AUTORIZADO' | 'SUSPENSO',
    reason?: string
  ): { success: boolean; message: string; visitor?: VisitorRecord; inmate?: Inmate } {
    const inmate = this.inmates.find((i) => i.inmateId === inmateId);
    if (!inmate) return { success: false, message: 'FUR não encontrada.' };
    if (!this.canOperateProvince(user, inmate.provinceId)) {
      return { success: false, message: 'Sem jurisdição provincial.' };
    }
    const list = [...(inmate.visitors || [])];
    const idx = list.findIndex((v) => v.visitorId === visitorId);
    if (idx < 0) return { success: false, message: 'Visitante não encontrado na FUR.' };

    const nowIso = new Date().toISOString();
    list[idx] = {
      ...list[idx],
      status,
      ...(status === 'SUSPENSO'
        ? { suspendedReason: reason?.trim() || 'Suspensão administrativa' }
        : { suspendedReason: undefined })
    };
    inmate.visitors = list;
    inmate.version = (inmate.version || 1) + 1;
    inmate.updatedAt = nowIso;
    inmate.updatedBy = user.profile.fullName;
    this.syncNationalIndexFromInmate(inmate);

    const updated = list[idx];
    this.notify();
    return {
      success: true,
      message: `${updated.fullName} atualizado para ${status} na FUR.`,
      visitor: {
        visitorId: updated.visitorId,
        fullName: updated.fullName,
        biNumber: updated.biNumber,
        phone: updated.phone,
        relationship: updated.relationship,
        inmateId: inmate.inmateId,
        inmateName: inmate.profile.fullName,
        provinceId: inmate.provinceId,
        establishmentId: inmate.establishmentId,
        lastVisitDate: updated.lastVisitDate || '',
        status: updated.status
      },
      inmate
    };
  }

  registerVisitCheckInOnFurOffline(
    user: PnapUser,
    inmateId: string,
    payload: { visitorId: string; date?: string; timeSlot?: string; inspectionPassed: boolean; notes?: string }
  ): { success: boolean; message: string; visit?: VisitRecord; inmate?: Inmate } {
    const inmate = this.inmates.find((i) => i.inmateId === inmateId);
    if (!inmate) return { success: false, message: 'FUR não encontrada.' };
    if (!this.canOperateProvince(user, inmate.provinceId)) {
      return { success: false, message: 'Sem jurisdição provincial.' };
    }
    const allowedRoles = [
      'CENTRAL_ADMIN',
      'PROVINCIAL_COMMAND',
      'ESTABLISHMENT_DIRECTOR',
      'OPERATIONAL_OFFICER',
      'PENAL_CONTROL',
      'GATE_SECURITY'
    ];
    if (
      !allowedRoles.includes(user.assignments.role) ||
      (user.assignments.role !== 'CENTRAL_ADMIN' &&
        user.assignments.role !== 'PROVINCIAL_COMMAND' &&
        user.assignments.assignedEstablishmentId &&
        user.assignments.assignedEstablishmentId !== inmate.establishmentId)
    ) {
      return { success: false, message: 'Sem competência de Portaria/Controlo nesta unidade.' };
    }
    const custody = inmate.custodyState || (inmate.currentStatus === 'ATIVO' ? 'ATIVO_NA_UNIDADE' : inmate.currentStatus);
    if (custody !== 'ATIVO_NA_UNIDADE') {
      return { success: false, message: `Visita bloqueada: custódia atual é ${custody}.` };
    }
    const visitDate = payload.date?.trim() || new Date().toISOString().split('T')[0];
    if (
      inmate.disciplinary?.visitsBlockedUntil &&
      visitDate <= inmate.disciplinary.visitsBlockedUntil
    ) {
      return {
        success: false,
        message: `Visita bloqueada por sanção disciplinar até ${inmate.disciplinary.visitsBlockedUntil}.`
      };
    }
    const list = [...(inmate.visitors || [])];
    const visIdx = list.findIndex((v) => v.visitorId === payload.visitorId);
    if (visIdx < 0) return { success: false, message: 'Visitante não autorizado nesta FUR.' };
    const visitor = list[visIdx];
    if (visitor.status !== 'AUTORIZADO') {
      return {
        success: false,
        message: `Visitante ${visitor.fullName} está SUSPENSO${visitor.suspendedReason ? ` (${visitor.suspendedReason})` : ''}.`
      };
    }
    if (!payload.inspectionPassed) {
      return { success: false, message: 'Visita bloqueada: inspeção obrigatória de portaria não aprovada.' };
    }

    // Bloqueio offline idêntico ao backend: impedir entrada duplicada no interior
    const targetNormBi = normalizeVisitorBi(visitor.biNumber);
    const activeUnitVisits = this.getVisitsFromFursOffline(user).filter(
      (v) =>
        v.provinceId === inmate.provinceId &&
        v.establishmentId === inmate.establishmentId &&
        isVisitInsideUnit(v)
    );
    const conflict = activeUnitVisits.find(
      (v) =>
        v.inmateId === inmate.inmateId ||
        v.visitorId === visitor.visitorId ||
        Boolean(targetNormBi && normalizeVisitorBi(v.visitorBi) === targetNormBi)
    );
    if (conflict) {
      return {
        success: false,
        message: `VISITA AINDA NO INTERIOR: ${conflict.visitorName} ➔ ${conflict.inmateName} (${conflict.inmateId}). Registe a saída antes de nova entrada.`
      };
    }

    const nowIso = new Date().toISOString();
    const embeddedVisit: InmateVisit = {
      visitId: `vst-${Date.now()}`,
      visitorId: visitor.visitorId,
      visitorName: visitor.fullName,
      visitorBi: visitor.biNumber,
      date: visitDate,
      timeSlot: payload.timeSlot?.trim() || '09:00 - 11:00',
      inspectionPassed: true,
      dutyOfficer: user.profile.fullName,
      status: 'NO_INTERIOR',
      enteredAt: nowIso,
      entryRecordedBy: user.uid,
      ...(payload.notes?.trim() ? { notes: payload.notes.trim() } : {})
    };
    list[visIdx] = { ...visitor, lastVisitDate: visitDate };
    inmate.visitors = list;
    inmate.visits = [embeddedVisit, ...(inmate.visits || [])];
    inmate.version = (inmate.version || 1) + 1;
    inmate.updatedAt = nowIso;
    inmate.updatedBy = user.profile.fullName;

    const visitRecord: VisitRecord = {
      visitId: embeddedVisit.visitId,
      visitorId: embeddedVisit.visitorId,
      visitorName: embeddedVisit.visitorName,
      visitorBi: embeddedVisit.visitorBi,
      inmateId: inmate.inmateId,
      inmateName: inmate.profile.fullName,
      provinceId: inmate.provinceId,
      establishmentId: inmate.establishmentId,
      date: embeddedVisit.date,
      timeSlot: embeddedVisit.timeSlot,
      inspectionPassed: true,
      dutyOfficer: embeddedVisit.dutyOfficer,
      status: 'NO_INTERIOR',
      enteredAt: nowIso,
      entryRecordedBy: user.uid
    };
    this.notify();
    return {
      success: true,
      message: `Entrada registada diretamente na FUR de ${inmate.profile.fullName}.`,
      visit: visitRecord,
      inmate
    };
  }

  registerVisitExitOnFurOffline(
    user: PnapUser,
    inmateId: string,
    visitId: string,
    payload?: { operationId?: string; notes?: string }
  ): { success: boolean; message: string; visit?: VisitRecord; inmate?: Inmate; idempotentReplay?: boolean } {
    const inmate = this.inmates.find((i) => i.inmateId === inmateId);
    if (!inmate) return { success: false, message: 'FUR não encontrada.' };
    if (!this.canOperateProvince(user, inmate.provinceId)) {
      return { success: false, message: 'Sem jurisdição provincial.' };
    }
    const allowedRoles = [
      'CENTRAL_ADMIN',
      'PROVINCIAL_COMMAND',
      'ESTABLISHMENT_DIRECTOR',
      'OPERATIONAL_OFFICER',
      'PENAL_CONTROL',
      'GATE_SECURITY'
    ];
    if (
      !allowedRoles.includes(user.assignments.role) ||
      (user.assignments.role !== 'CENTRAL_ADMIN' &&
        user.assignments.role !== 'PROVINCIAL_COMMAND' &&
        user.assignments.assignedEstablishmentId &&
        user.assignments.assignedEstablishmentId !== inmate.establishmentId)
    ) {
      return { success: false, message: 'Sem competência de Portaria/Controlo nesta unidade.' };
    }

    const visitsList = [...(inmate.visits || [])];
    const idx = visitsList.findIndex((v) => v.visitId === visitId);
    if (idx < 0) return { success: false, message: 'Visita não encontrada na FUR.' };

    const existing = visitsList[idx];
    const opId = payload?.operationId?.trim();
    if (opId && existing.exitOperationId === opId) {
      return {
        success: true,
        idempotentReplay: true,
        message: `Saída já processada para ${existing.visitorName}.`,
        inmate
      };
    }
    if (existing.status === 'CANCELADA') {
      return { success: false, message: 'Visita cancelada não admite registo de saída.' };
    }
    if ((existing.exitAt && existing.exitAt.trim() !== '') || existing.status === 'CONCLUIDA') {
      return { success: false, message: 'Saída já registada anteriormente para esta visita.' };
    }

    const nowIso = new Date().toISOString();
    const updatedNotes = payload?.notes?.trim()
      ? [existing.notes, payload.notes.trim()].filter(Boolean).join(' · ')
      : existing.notes;

    const updatedEmbedded: InmateVisit = {
      ...existing,
      status: 'CONCLUIDA',
      exitAt: nowIso,
      exitRecordedBy: user.uid,
      exitRecordedByName: user.profile.fullName,
      ...(opId ? { exitOperationId: opId } : {}),
      ...(updatedNotes ? { notes: updatedNotes } : {})
    };
    visitsList[idx] = updatedEmbedded;
    inmate.visits = visitsList;
    inmate.version = (inmate.version || 1) + 1;
    inmate.updatedAt = nowIso;
    inmate.updatedBy = user.profile.fullName;

    this.auditLogs.unshift({
      eventId: `evt-${Date.now()}`,
      timestamp: nowIso,
      userId: user.uid,
      userName: user.profile.fullName,
      userRole: user.assignments.role,
      userScopeProvince:
        user.assignments.role === 'CENTRAL_ADMIN' ? 'CENTRAL_GLOBAL' : user.assignments.assignedProvinceId,
      action: 'VISITA_SAIDA_REGISTADA',
      targetResource: `pnap/inmates/${inmate.inmateId}/visits/${visitId}`,
      details: `Saída de visitante registada (${inmate.provinceId}/${inmate.establishmentId}): ${existing.visitorName} ➔ ${inmate.profile.fullName}.`,
      ipAddress: 'offline-local',
      jurisdictionStatus: 'AUTHORIZED',
      previousState: existing.status || 'NO_INTERIOR',
      newState: 'CONCLUIDA',
      furId: inmate.inmateId,
      epId: inmate.establishmentId,
      actorUserId: user.uid,
      docRef: visitId,
      event: 'VISITA_SAIDA_REGISTADA'
    });

    const visitRecord: VisitRecord = {
      visitId: updatedEmbedded.visitId,
      visitorId: updatedEmbedded.visitorId,
      visitorName: updatedEmbedded.visitorName,
      visitorBi: updatedEmbedded.visitorBi,
      inmateId: inmate.inmateId,
      inmateName: inmate.profile.fullName,
      provinceId: inmate.provinceId,
      establishmentId: inmate.establishmentId,
      date: updatedEmbedded.date,
      timeSlot: updatedEmbedded.timeSlot,
      inspectionPassed: updatedEmbedded.inspectionPassed,
      dutyOfficer: updatedEmbedded.dutyOfficer,
      status: 'CONCLUIDA',
      enteredAt: updatedEmbedded.enteredAt,
      entryRecordedBy: updatedEmbedded.entryRecordedBy,
      exitAt: nowIso,
      exitRecordedBy: user.uid,
      exitRecordedByName: user.profile.fullName,
      ...(opId ? { exitOperationId: opId } : {})
    };

    this.notify();
    return {
      success: true,
      message: `Saída registada: ${existing.visitorName} (${inmate.profile.fullName}).`,
      visit: visitRecord,
      inmate
    };
  }

  registerIncidentOnFurOffline(
    user: PnapUser,
    inmateId: string,
    payload: {
      type: InmateIncident['type'];
      severity: InmateIncident['severity'];
      description: string;
      actionsTaken: string;
      date?: string;
      sanctionMeasure?: string;
      visitsBlockedUntil?: string;
      meritPenaltyPoints?: number;
      source?: 'INTERNO' | 'VISITA';
      visitorId?: string;
      visitorName?: string;
      visitorBi?: string;
      suspendVisitorId?: string;
    }
  ): { success: boolean; message: string; incident?: InmateIncident; inmate?: Inmate } {
    const inmate = this.inmates.find((i) => i.inmateId === inmateId);
    if (!inmate) return { success: false, message: 'FUR não encontrada.' };
    if (!this.canOperateProvince(user, inmate.provinceId)) {
      return { success: false, message: 'Sem jurisdição provincial.' };
    }
    const nowIso = new Date().toISOString();
    const incidentDate = payload.date?.trim() || nowIso.split('T')[0];
    const source: 'INTERNO' | 'VISITA' = payload.source === 'VISITA' ? 'VISITA' : 'INTERNO';
    const incident: InmateIncident = {
      incidentId: `inc-${Date.now()}`,
      date: incidentDate,
      type: payload.type,
      severity: payload.severity,
      description: payload.description.trim(),
      actionsTaken: payload.actionsTaken.trim(),
      reportedBy: user.profile.fullName,
      source,
      ...(payload.visitorId ? { visitorId: payload.visitorId } : {}),
      ...(payload.visitorName ? { visitorName: payload.visitorName } : {}),
      ...(payload.visitorBi ? { visitorBi: payload.visitorBi } : {})
    };

    const isGraveTrigger =
      payload.severity === 'ALTA' ||
      payload.severity === 'CRITICA' ||
      payload.type === 'TENTATIVA_FUGA';
    const graveReason = isGraveTrigger
      ? `Infração disciplinar grave (${incident.type} · ${incident.severity}) em ${incidentDate}`
      : undefined;

    inmate.incidents = [incident, ...(inmate.incidents || [])];
    inmate.disciplinary = {
      ...inmate.disciplinary,
      infractionsCount: (inmate.disciplinary?.infractionsCount || 0) + 1,
      lastInfractionDate: incidentDate,
      ...(isGraveTrigger
        ? {
            graveInfractionTrigger: true,
            graveInfractionTriggerDate: incidentDate,
            graveInfractionTriggerReason: graveReason
          }
        : {}),
      ...(payload.sanctionMeasure?.trim()
        ? {
            activeSanction: payload.sanctionMeasure.trim(),
            sanctionHistory: [
              {
                date: incidentDate,
                description: incident.description,
                measure: payload.sanctionMeasure.trim(),
                signedBy: user.profile.fullName
              },
              ...(inmate.disciplinary?.sanctionHistory || [])
            ]
          }
        : {}),
      ...(payload.visitsBlockedUntil?.trim()
        ? { visitsBlockedUntil: payload.visitsBlockedUntil.trim() }
        : {})
    };
    if (isGraveTrigger && normalizePrisonRegime(inmate.admission?.penalRegime) === 'ABERTO') {
      inmate.admission = {
        ...inmate.admission,
        pendingRegimeReviewReason: graveReason
      };
    }

    if (payload.suspendVisitorId && inmate.visitors) {
      inmate.visitors = inmate.visitors.map((v) =>
        v.visitorId === payload.suspendVisitorId
          ? {
              ...v,
              status: 'SUSPENSO',
              suspendedReason:
                payload.sanctionMeasure?.trim() || `Incidente em visita (${incident.type})`
            }
          : v
      );
    }

    const penalty = Math.max(0, Number(payload.meritPenaltyPoints) || 0);
    inmate.rehabilitation = {
      ...inmate.rehabilitation,
      meritPoints: Math.max(0, (inmate.rehabilitation?.meritPoints || 0) - penalty)
    };
    inmate.version = (inmate.version || 1) + 1;
    inmate.updatedAt = nowIso;
    inmate.updatedBy = user.profile.fullName;
    this.syncNationalIndexFromInmate(inmate);

    this.auditLogs.unshift({
      eventId: `evt-inc-${Date.now()}`,
      timestamp: nowIso,
      userId: user.uid,
      userName: user.profile.fullName,
      userRole: user.assignments.role,
      userScopeProvince: inmate.provinceId,
      action: source === 'VISITA' ? 'VISITOR_INCIDENT_MIGRATED_TO_FUR' : 'INMATE_INCIDENT_REGISTERED',
      targetResource: `pnap/inmates/${inmate.inmateId}`,
      details: `Ocorrência [${source}] gravada diretamente na FUR de ${inmate.profile.fullName} (${incident.type}).`,
      ipAddress: '10.0.0.1 (Terminal PNAP)',
      jurisdictionStatus: 'AUTHORIZED'
    });

    this.notify();
    return {
      success: true,
      message: `Ocorrência (${source}) migrada diretamente para a FUR de ${inmate.profile.fullName}.`,
      incident,
      inmate
    };
  }

  // --- 14. FLUXO NEP DE SAÍDAS OFFLINE (ASSINATURA DIRETOR, HOMOLOGAÇÃO EVASÃO, ÓBITO MÉDICO/OFÍCIOS) ---
  signReleaseGuideOffline(
    user: PnapUser,
    releaseId: string,
    input: {
      exitChecklist?: ExitChecklistData;
      delegatedByDirectorRef?: string;
      chainNextProcess?: boolean;
      notes?: string;
    }
  ): { success: boolean; message: string; record?: ReleaseRecord } {
    const idx = this.releases.findIndex((r) => r.releaseId === releaseId);
    if (idx < 0) return { success: false, message: 'Registo de soltura não encontrado.' };
    const rel = this.releases[idx];
    const perm = canValidateAndSignReleaseGuide(
      user,
      rel.provinceId,
      rel.establishmentId,
      input.delegatedByDirectorRef
    );
    if (!perm.allowed) return { success: false, message: `Acesso Negado: ${perm.reason}` };
    if (rel.workflowStage !== 'SOLTURA_INSTRUIDA_AGUARDA_ASSINATURA') {
      return { success: false, message: 'Esta soltura já foi validada ou não aguarda assinatura.' };
    }

    const inmate = this.inmates.find((i) => i.inmateId === rel.inmateId);
    if (!inmate) return { success: false, message: 'FUR do recluso não encontrada.' };
    const preSignCustody = this.resolveCustody(inmate);
    const signReleaseTransition = evaluateFurTransition(preSignCustody, 'EXECUTAR_SOLTURA');
    if (!signReleaseTransition.allowed) {
      return {
        success: false,
        message:
          signReleaseTransition.reason ||
          `Soltura bloqueada: custódia atual da FUR é ${preSignCustody}.`
      };
    }

    const mergedChecklist: ExitChecklistData = {
      ...(rel.exitChecklist || {}),
      ...(input.exitChecklist || {})
    };
    const nowIso = new Date().toISOString();
    const procs = this.getProcessesForInmateOffline(rel.inmateId);
    const chainLock = validateChainReleaseLock(procs, {
      modality: rel.reason,
      extinguishProcessId: rel.extinguishProcessId,
      checklist: mergedChecklist,
      warrantNumber: rel.alvaraNumber,
      warrantIssuerAuthority: rel.judgeName,
      warrantValidUntil: mergedChecklist.warrantValidUntil,
      warrantTargetProcessId: mergedChecklist.warrantTargetProcessId,
      warrantTargetInmateId: mergedChecklist.warrantTargetInmateId,
      warrantRevoked: mergedChecklist.warrantRevoked,
      warrantStatus: mergedChecklist.warrantStatus,
      inmateId: inmate.inmateId,
      referenceDateIso: rel.releaseDate
    });
    if (!chainLock.allowedForProcessExtinction) {
      return {
        success: false,
        message: chainLock.blockingReason || 'Mandado autenticado obrigatório ou bloqueio processual ativo.'
      };
    }
    if (rel.reason === 'LIBERDADE_CONDICIONAL') {
      const lcCheck = validateConditionalParoleEligibilityForExit(
        inmate,
        procs,
        rel.releaseDate,
        rel.extinguishProcessId
      );
      if (!lcCheck.valid) {
        return {
          success: false,
          message: lcCheck.reason || 'Requisitos da Liberdade Condicional ainda não atingidos.'
        };
      }
    }
    const { targetProcess } = detectOtherActiveProcesses(procs, rel.extinguishProcessId);
    const isProvisionalKeepActive =
      rel.reason === 'LIBERDADE_PROVISORIA' && mergedChecklist.legalDiplomaRef === 'MANTER_ATIVO';
    const isConditionalParole = rel.reason === 'LIBERDADE_CONDICIONAL';

    const procsAfter = targetProcess
      ? procs.map((p) => {
          if (p.processId !== targetProcess.processId) return p;
          if (isProvisionalKeepActive) {
            return { ...p, isActive: true, updatedAt: nowIso, updatedBy: user.profile.fullName };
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
              updatedBy: user.profile.fullName
            };
          }
          return {
            ...p,
            legalStatus: 'EXTINTO' as const,
            isActive: false,
            extintionReason: `${rel.reason} (${rel.alvaraNumber})`,
            extintionDate: rel.releaseDate,
            updatedAt: nowIso,
            updatedBy: user.profile.fullName
          };
        })
      : procs;

    const remainingActive = procsAfter.filter(
      (p) => p.isActive && p.legalStatus !== 'EXTINTO' && hasValidDetentionTitle(p).valid
    );
    if (remainingActive.length > 0 && !input.chainNextProcess) {
      return {
        success: false,
        message: `Cadeia a Cadeia: existe outro processo ativo (${remainingActive[0].processNumber}). Confirme manutenção à ordem do processo seguinte.`
      };
    }

    this.judicialProcessesByInmate[rel.inmateId] = procsAfter;
    const isChainedStay = remainingActive.length > 0;
    const currentCustody = this.resolveCustody(inmate);
    const resultingCustody: CustodyState = isChainedStay ? currentCustody : 'LIBERTADO';
    const resultingLegacy: Inmate['currentStatus'] = isChainedStay ? 'ATIVO' : 'LIBERTADO';
    const consolidation = consolidateOfflineProcesses(procsAfter, inmate.legal.legalStatus);

    const cycles = this.ensureCycles(inmate);
    inmate.admissionCycles = isChainedStay
      ? cycles.map((c) =>
          c.status === 'ATIVO'
            ? {
                ...c,
                notes: [
                  c.notes,
                  `Cadeia a Cadeia: extinto ${targetProcess?.processNumber} · mantido em ${remainingActive[0].processNumber}`
                ]
                  .filter(Boolean)
                  .join(' · ')
              }
            : c
        )
      : cycles.map((c) =>
          c.status === 'ATIVO' || c.status === 'SUSPENSO_PASSE'
            ? {
                ...c,
                status: 'ENCERRADO' as const,
                exitDate: rel.releaseDate,
                exitReason: rel.reason,
                exitDocumentNumber: rel.alvaraNumber
              }
            : c
        );

    inmate.currentStatus = resultingLegacy;
    inmate.custodyState = resultingCustody;
    inmate.consolidatedLegalStatus = consolidation.consolidatedLegalStatus;
    inmate.activeProcessesCount = consolidation.activeProcessesCount;
    if (!isChainedStay) {
      inmate.lastExitModality = rel.reason;
      inmate.lastExitDate = rel.releaseDate;
      inmate.lastExitDocumentNumber = rel.alvaraNumber;
    }
    inmate.version = (inmate.version || 1) + 1;
    inmate.updatedAt = nowIso;
    inmate.updatedBy = user.profile.fullName;
    this.syncNationalIndexFromInmate(inmate);

    if (!isChainedStay) {
      const est = (this.establishments[inmate.provinceId] || []).find(
        (e) => e.establishmentId === inmate.establishmentId
      );
      if (PHYSICAL_CELL_HOLDING_STATES.includes(currentCustody)) {
        vacateCellOnlyOffline(est, inmate.inmateId, inmate.cellId);
      }
      if (ROSTER_EFFECTIVE_CUSTODY_STATES.includes(currentCustody)) {
        if (est) {
          est.activeInmatesCount = Math.max(0, est.activeInmatesCount - 1);
        }
        const prevStats = this.getProvinceStats(inmate.provinceId);
        const nextActive = Math.max(0, prevStats.activeInmates - 1);
        const isPrev =
          inmate.legal.legalStatus === 'PREVENTIVO' || inmate.legal.legalStatus === 'RECORRENTE';
        this.provinceStats[inmate.provinceId] = {
          ...prevStats,
          activeInmates: nextActive,
          availableSpots: Math.max(0, prevStats.totalCapacity - nextActive),
          occupancyRate:
            prevStats.totalCapacity > 0
              ? Math.round((nextActive / prevStats.totalCapacity) * 100)
              : 0,
          preventiveCount: isPrev ? Math.max(0, prevStats.preventiveCount - 1) : prevStats.preventiveCount,
          convictedCount: !isPrev ? Math.max(0, prevStats.convictedCount - 1) : prevStats.convictedCount,
          maleCount: inmate.profile.gender === 'M' ? Math.max(0, prevStats.maleCount - 1) : prevStats.maleCount,
          femaleCount:
            inmate.profile.gender === 'F' ? Math.max(0, prevStats.femaleCount - 1) : prevStats.femaleCount
        };
      }
    }

    const guideNumber = generateReleaseGuideNumber(inmate.provinceId);
    const nextStage: ReleaseWorkflowStage = isChainedStay
      ? 'LIBERTADO_MANTIDO_OUTRO_PROCESSO'
      : 'SOLTURA_HOMOLOGADA_CONCLUIDA';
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

    const updatedRel: ReleaseRecord = {
      ...rel,
      resultingStatus: isChainedStay ? 'MANTIDO_OUTRO_PROCESSO' : 'LIBERTADO',
      workflowStage: nextStage,
      ...(targetProcess ? { extinguishedProcessNumber: targetProcess.processNumber } : {}),
      ...(isChainedStay ? { nextActiveProcessNumber: remainingActive[0].processNumber } : {}),
      approvedByDirector: user.profile.fullName,
      validatedDirectorAt: nowIso,
      releaseGuideNumber: guideNumber,
      exitChecklist: finalChecklist,
      ...(input.notes?.trim() ? { notes: input.notes.trim() } : {}),
      stageHistory: [
        ...(rel.stageHistory || []),
        {
          stage: nextStage,
          timestamp: nowIso,
          actorUid: user.uid,
          actorName: user.profile.fullName,
          actorRole: user.assignments.role,
          detail: isChainedStay
            ? `Cadeia a Cadeia validada · Mantido à ordem de ${remainingActive[0].processNumber}`
            : `Guia ${guideNumber} assinada · Certificado ${finalChecklist.freedomCertificateNumber}`
        }
      ]
    };
    this.releases[idx] = updatedRel;

    this.movements.unshift(
      buildUnifiedMovementRecord({
        movementId: `mov-sign-${Date.now()}`,
        inmateId: inmate.inmateId,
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
        authorityOrEscort: user.profile.fullName,
        timestamp: nowIso,
        operationStatus: 'CONCLUIDA',
        registeredByUid: user.uid,
        registeredByName: user.profile.fullName,
        notes: isChainedStay
          ? `Cadeia a Cadeia: extinto ${targetProcess?.processNumber} / mantido em ${remainingActive[0].processNumber}`
          : `Guia ${guideNumber} assinada`
      })
    );

    this.auditLogs.unshift({
      eventId: `evt-rel-sign-${Date.now()}`,
      timestamp: nowIso,
      userId: user.uid,
      userName: user.profile.fullName,
      userRole: user.assignments.role,
      userScopeProvince: inmate.provinceId,
      action: isChainedStay ? 'INMATE_RELEASE_CHAINED_NEXT_PROCESS' : 'INMATE_RELEASE_GUIDE_SIGNED',
      targetResource: `pnap/releases/${releaseId}`,
      details: `${nextStage} (${guideNumber}): ${inmate.profile.fullName}.`,
      ipAddress: '10.0.0.1 (Terminal PNAP)',
      jurisdictionStatus: 'AUTHORIZED',
      previousState: currentCustody,
      newState: resultingCustody,
      furId: inmate.inmateId,
      epId: inmate.establishmentId,
      fromStatus: toCanonicalFurStatus(currentCustody),
      toStatus: toCanonicalFurStatus(resultingCustody),
      event: 'EXECUTAR_SOLTURA',
      actorUserId: user.uid,
      docRef: guideNumber
    });
    this.notify();
    return {
      success: true,
      message: isChainedStay
        ? `Cadeia a Cadeia confirmada para ${inmate.profile.fullName}. Mantido à ordem de ${remainingActive[0].processNumber}.`
        : `Guia de Soltura ${guideNumber} assinada e saída efetivada para ${inmate.profile.fullName}.`,
      record: updatedRel
    };
  }

  homologateEscapeOffline(
    user: PnapUser,
    releaseId: string,
    input: { pgrPnNoticeRef?: string; notes?: string }
  ): { success: boolean; message: string; record?: ReleaseRecord } {
    const idx = this.releases.findIndex((r) => r.releaseId === releaseId);
    if (idx < 0) return { success: false, message: 'Registo de evasão não encontrado.' };
    const rel = this.releases[idx];
    const perm = canHomologateEscapeCommunication(user, rel.provinceId, rel.establishmentId);
    if (!perm.allowed) return { success: false, message: `Acesso Negado: ${perm.reason}` };

    const nowIso = new Date().toISOString();
    const pgrPnRef =
      input.pgrPnNoticeRef?.trim() ||
      `OFC-EV-${rel.provinceId.slice(0, 3).toUpperCase()}-${Date.now().toString().slice(-4)}`;

    const updatedRel: ReleaseRecord = {
      ...rel,
      workflowStage: 'EVASAO_HOMOLOGADA',
      approvedByDirector: user.profile.fullName,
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
        homologatedByDirectorName: user.profile.fullName,
        homologatedAt: nowIso,
        pgrPnNoticeRef: pgrPnRef
      },
      stageHistory: [
        ...(rel.stageHistory || []),
        {
          stage: 'EVASAO_HOMOLOGADA',
          timestamp: nowIso,
          actorUid: user.uid,
          actorName: user.profile.fullName,
          actorRole: user.assignments.role,
          detail: `Comunicação à PGR/PN/SIC homologada (${pgrPnRef})`
        }
      ]
    };
    this.releases[idx] = updatedRel;
    this.auditLogs.unshift({
      eventId: `evt-esc-hom-${Date.now()}`,
      timestamp: nowIso,
      userId: user.uid,
      userName: user.profile.fullName,
      userRole: user.assignments.role,
      userScopeProvince: rel.provinceId,
      action: 'ESCAPE_COMMUNICATION_HOMOLOGATED',
      targetResource: `pnap/releases/${releaseId}`,
      details: `Evasão homologada (${pgrPnRef}) para ${rel.fullName}.`,
      ipAddress: '10.0.0.1 (Terminal PNAP)',
      jurisdictionStatus: 'AUTHORIZED'
    });
    this.notify();
    return {
      success: true,
      message: `Comunicação de evasão à PGR/PN homologada (${pgrPnRef}) para ${rel.fullName}.`,
      record: updatedRel
    };
  }

  attestDeathMedicalOffline(
    user: PnapUser,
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
  ): { success: boolean; message: string; record?: ReleaseRecord } {
    const idx = this.releases.findIndex((r) => r.releaseId === releaseId);
    if (idx < 0) return { success: false, message: 'Registo de óbito não encontrado.' };
    const rel = this.releases[idx];
    const perm = canAttestDeathMedical(user, rel.provinceId, rel.establishmentId);
    if (!perm.allowed) return { success: false, message: `Acesso Negado: ${perm.reason}` };

    const autopsyMandatoryRequired = isAutopsyMandatoryForDeath({
      apparentCause: input.apparentCause,
      deathLocationType: input.deathLocationType,
      prolongedHospitalNaturalDeathConfirmed: input.prolongedHospitalNaturalDeathConfirmed
    });
    if (autopsyMandatoryRequired && !input.autopsyDispatchedRef?.trim()) {
      return {
        success: false,
        message: 'Autópsia médico-legal obrigatória: preencha a guia de envio para medicina legal.'
      };
    }

    const certNum = String(input.deathCertificateNumber || '').trim();
    if (!certNum) {
      return { success: false, message: 'Informe o número do Certificado de Óbito médico.' };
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
        attestingDoctorName: String(input.attestingDoctorName || '').trim() || user.profile.fullName,
        attestingDoctorOrderNumber: String(input.attestingDoctorOrderNumber || '').trim() || 'OM-AO',
        healthUnitName: String(input.healthUnitName || '').trim() || 'Posto Médico do EP',
        deathCertificateNumber: certNum,
        deathCertificateAttached: true,
        prolongedHospitalNaturalDeathConfirmed: Boolean(input.prolongedHospitalNaturalDeathConfirmed),
        autopsyMandatoryRequired,
        ...(input.autopsyDispatchedRef?.trim()
          ? { autopsyDispatchedRef: input.autopsyDispatchedRef.trim() }
          : {}),
        medicalAttestedAt: nowIso,
        medicalAttestedByUid: user.uid,
        medicalAttestedByName: user.profile.fullName
      },
      stageHistory: [
        ...(rel.stageHistory || []),
        {
          stage: nextStage,
          timestamp: nowIso,
          actorUid: user.uid,
          actorName: user.profile.fullName,
          actorRole: user.assignments.role,
          detail: `Certificado Médico ${certNum} (${input.apparentCause || 'MORTE_NATURAL'})`
        }
      ]
    };
    this.releases[idx] = updatedRel;
    this.auditLogs.unshift({
      eventId: `evt-death-med-${Date.now()}`,
      timestamp: nowIso,
      userId: user.uid,
      userName: user.profile.fullName,
      userRole: user.assignments.role,
      userScopeProvince: rel.provinceId,
      action: 'DEATH_MEDICALLY_ATTESTED',
      targetResource: `pnap/releases/${releaseId}`,
      details: `Óbito atestado por Médico (${input.deathCertificateNumber.trim()}) para ${rel.fullName}.`,
      ipAddress: '10.0.0.1 (Terminal PNAP)',
      jurisdictionStatus: 'AUTHORIZED'
    });
    this.notify();
    return {
      success: true,
      message: `Atestado médico de óbito registado (${input.deathCertificateNumber.trim()}).`,
      record: updatedRel
    };
  }

  finalizeDeathCommunicationsOffline(
    user: PnapUser,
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
  ): { success: boolean; message: string; record?: ReleaseRecord } {
    const idx = this.releases.findIndex((r) => r.releaseId === releaseId);
    if (idx < 0) return { success: false, message: 'Registo de óbito não encontrado.' };
    const rel = this.releases[idx];
    const perm = canFinalizeDeathCommunications(user, rel.provinceId, rel.establishmentId);
    if (!perm.allowed) return { success: false, message: `Acesso Negado: ${perm.reason}` };
    if (!rel.deathData?.medicalAttestedAt) {
      return {
        success: false,
        message: 'A Saúde/Médico deve atestar o óbito e anexar o certificado antes da comunicação final.'
      };
    }

    const inmate = this.inmates.find((i) => i.inmateId === rel.inmateId);
    if (!inmate) return { success: false, message: 'FUR do recluso não encontrada.' };

    const prevCustody = this.resolveCustody(inmate);
    const deathTransition = evaluateFurTransition(prevCustody, 'REGISTAR_OBITO');
    if (!deathTransition.allowed) {
      return {
        success: false,
        message:
          deathTransition.reason ||
          `Óbito recusado pela State Machine a partir do estado "${prevCustody}".`
      };
    }

    const nowIso = new Date().toISOString();
    const procs = this.getProcessesForInmateOffline(rel.inmateId);
    const procsAfter = procs.map((p) =>
      p.isActive
        ? {
            ...p,
            legalStatus: 'EXTINTO' as const,
            isActive: false,
            extintionReason: `OBITO (${rel.deathData?.deathCertificateNumber || rel.alvaraNumber})`,
            extintionDate: rel.releaseDate,
            updatedAt: nowIso,
            updatedBy: user.profile.fullName
          }
        : p
    );
    this.judicialProcessesByInmate[rel.inmateId] = procsAfter;
    const consolidation = consolidateOfflineProcesses(procsAfter, inmate.legal.legalStatus);
    const cycles = this.ensureCycles(inmate);
    inmate.admissionCycles = cycles.map((c) =>
      c.status === 'ATIVO' || c.status === 'SUSPENSO_PASSE'
        ? {
            ...c,
            status: 'ENCERRADO' as const,
            exitDate: rel.releaseDate,
            exitReason: 'OBITO',
            exitDocumentNumber: rel.deathData?.deathCertificateNumber || rel.alvaraNumber
          }
        : c
    );

    inmate.currentStatus = 'FALECIDO';
    inmate.custodyState = 'FALECIDO';
    inmate.isTerminalClosure = true;
    inmate.deceasedConfirmedAt = rel.deathData.deathDateTime || rel.releaseDate;
    inmate.deceasedCertificateNumber = rel.deathData.deathCertificateNumber || rel.alvaraNumber;
    if (inmate.activePass) {
      inmate.activePass = { ...inmate.activePass, closedAt: nowIso };
    }
    inmate.consolidatedLegalStatus = consolidation.consolidatedLegalStatus;
    inmate.activeProcessesCount = consolidation.activeProcessesCount;
    inmate.lastExitModality = 'OBITO';
    inmate.lastExitDate = rel.releaseDate;
    inmate.lastExitDocumentNumber = rel.deathData.deathCertificateNumber || rel.alvaraNumber;
    inmate.version = (inmate.version || 1) + 1;
    inmate.updatedAt = nowIso;
    inmate.updatedBy = user.profile.fullName;
    delete inmate.pendingTransferId;
    this.physicalTransfers = this.physicalTransfers.map((trf) =>
      trf.inmateId === inmate.inmateId && isTransferOpenStatus(trf.status)
        ? {
            ...trf,
            status: 'REJEITADO' as const,
            stage: 'REJECTED' as const,
            rejectedAt: nowIso,
            rejectedBy: user.profile.fullName,
            rejectionReason: `Encerramento automático por óbito atestado (${rel.deathData?.deathCertificateNumber || rel.alvaraNumber}).`
          }
        : trf
    );
    this.syncNationalIndexFromInmate(inmate);

    const est = (this.establishments[inmate.provinceId] || []).find(
      (e) => e.establishmentId === inmate.establishmentId
    );
    if (PHYSICAL_CELL_HOLDING_STATES.includes(prevCustody)) {
      vacateCellOnlyOffline(est, inmate.inmateId, inmate.cellId);
    }
    if (ROSTER_EFFECTIVE_CUSTODY_STATES.includes(prevCustody)) {
      if (est) {
        est.activeInmatesCount = Math.max(0, est.activeInmatesCount - 1);
      }
      const prevStats = this.getProvinceStats(inmate.provinceId);
      const nextActive = Math.max(0, prevStats.activeInmates - 1);
      const isPrev =
        inmate.legal.legalStatus === 'PREVENTIVO' || inmate.legal.legalStatus === 'RECORRENTE';
      this.provinceStats[inmate.provinceId] = {
        ...prevStats,
        activeInmates: nextActive,
        availableSpots: Math.max(0, prevStats.totalCapacity - nextActive),
        occupancyRate:
          prevStats.totalCapacity > 0
            ? Math.round((nextActive / prevStats.totalCapacity) * 100)
            : 0,
        preventiveCount: isPrev ? Math.max(0, prevStats.preventiveCount - 1) : prevStats.preventiveCount,
        convictedCount: !isPrev ? Math.max(0, prevStats.convictedCount - 1) : prevStats.convictedCount,
        maleCount: inmate.profile.gender === 'M' ? Math.max(0, prevStats.maleCount - 1) : prevStats.maleCount,
        femaleCount:
          inmate.profile.gender === 'F' ? Math.max(0, prevStats.femaleCount - 1) : prevStats.femaleCount
      };
    }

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
      approvedByDirector: user.profile.fullName,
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
          actorUid: user.uid,
          actorName: user.profile.fullName,
          actorRole: user.assignments.role,
          detail: `Ofício Tribunal/PGR ${courtRef} · Reg. Civil ${civilRef} · Auto Espólio ${handoverRef}`
        }
      ]
    };
    this.releases[idx] = updatedRel;

    this.movements.unshift(
      buildUnifiedMovementRecord({
        movementId: `mov-death-${Date.now()}`,
        inmateId: inmate.inmateId,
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
        authorityOrEscort: rel.deathData.attestingDoctorName || user.profile.fullName,
        timestamp: nowIso,
        operationStatus: 'CONCLUIDA',
        registeredByUid: user.uid,
        registeredByName: user.profile.fullName,
        notes: `Auto Espólio ${handoverRef} · Ofício ${courtRef}`
      })
    );

    this.auditLogs.unshift({
      eventId: `evt-death-fin-${Date.now()}`,
      timestamp: nowIso,
      userId: user.uid,
      userName: user.profile.fullName,
      userRole: user.assignments.role,
      userScopeProvince: inmate.provinceId,
      action: 'INMATE_TERMINAL_DECEASED_REGISTERED',
      targetResource: `pnap/releases/${releaseId}`,
      details: `Óbito encerrado (${courtRef}, ${civilRef}, ${handoverRef}): ${inmate.profile.fullName}.`,
      ipAddress: '10.0.0.1 (Terminal PNAP)',
      jurisdictionStatus: 'AUTHORIZED',
      previousState: prevCustody,
      newState: 'FALECIDO',
      furId: inmate.inmateId,
      epId: inmate.establishmentId,
      fromStatus: toCanonicalFurStatus(prevCustody),
      toStatus: 'FALECIDO',
      event: 'REGISTAR_OBITO',
      actorUserId: user.uid,
      docRef: rel.deathData.deathCertificateNumber || rel.alvaraNumber
    });
    this.notify();
    return {
      success: true,
      message: `Óbito encerrado com ofícios (${courtRef} / ${civilRef}) e Auto de Espólio (${handoverRef}).`,
      record: updatedRel
    };
  }

  // --- 14. MOTOR DE PRAZOS PENAIS OFFLINE (PROCESSOS, FASES PP, PERDÃO/DETRAÇÃO, CÚMULO) ---

  addJudicialProcessOffline(
    user: PnapUser,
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
      detentionTitleRef?: string;
      processPhaseStatus?: ProcessPhaseStatus;
      initialDetentionDate?: string;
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
  ): {
    success: boolean;
    message: string;
    inmate?: Inmate;
    process?: JudicialProcess;
    idempotentReplay?: boolean;
    conflict?: boolean;
  } {
    if (!input.processNumber?.trim() || !input.courtName?.trim() || !input.crimeCategory?.trim()) {
      return { success: false, message: 'N.º do processo, tribunal e tipologia criminal são obrigatórios.' };
    }
    const complexCheck = validateEspecialComplexidade({
      especialComplexidade: input.especialComplexidade,
      maxAbstractPenaltyYears: input.maxAbstractPenaltyYears,
      complexityDispatchRef: input.complexityDispatchRef
    });
    if (!complexCheck.allowed) {
      return { success: false, message: complexCheck.message || 'Especial Complexidade inválida.' };
    }
    const acrescimoCheck = validateAcrescimo4Meses({
      acrescimo4Meses: input.acrescimo4Meses,
      acrescimo4MesesDispatchRef: input.acrescimo4MesesDispatchRef
    });
    if (!acrescimoCheck.allowed) {
      return { success: false, message: acrescimoCheck.message || 'Acréscimo de 4 meses inválido.' };
    }
    if (input.suspensaoPreventivaIntervals?.length) {
      for (const iv of input.suspensaoPreventivaIntervals) {
        const sCheck = validatePreventiveSuspensionInterval(iv);
        if (!sCheck.allowed) {
          return { success: false, message: sCheck.message || 'Suspensão preventiva inválida.' };
        }
      }
    }

    const idx = this.inmates.findIndex((i) => i.inmateId === inmateId);
    if (idx < 0) return { success: false, message: 'FUR não encontrada.' };
    const inmate = this.inmates[idx];
    if (!this.canOperateProvince(user, inmate.provinceId)) {
      return { success: false, message: 'Sem jurisdição territorial nesta província.' };
    }

    const existing = this.getProcessesForInmateOffline(inmateId);
    if (input.operationId) {
      const replay = existing.find(
        (p) => p.lastOperationId === input.operationId || p.processedOperationIds?.includes(input.operationId!)
      );
      if (replay) {
        return {
          success: true,
          message: `Processo ${replay.processNumber} já registado (idempotente).`,
          inmate,
          process: replay,
          idempotentReplay: true
        };
      }
    }
    if (input.expectedVersion !== undefined && (inmate.version || 1) !== input.expectedVersion) {
      return {
        success: false,
        conflict: true,
        message: `Conflito de concorrência na FUR (esperada v${input.expectedVersion}, atual v${inmate.version || 1}).`
      };
    }

    const nowIso = new Date().toISOString();
    const today = nowIso.split('T')[0];
    const requestedStatus = input.legalStatus || 'PREVENTIVO';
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

    const newProcessId = `proc-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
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
      ...(input.processRole ? { processRole: input.processRole } : {}),
      ...(input.medidaCoacao ? { medidaCoacao: input.medidaCoacao } : {}),
      ...(input.detentionTitleRef?.trim() ? { detentionTitleRef: input.detentionTitleRef.trim() } : {}),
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
      ...(input.suspensaoPreventivaIntervals?.length
        ? {
            suspensaoPreventivaIntervals: input.suspensaoPreventivaIntervals.map((iv) => ({
              startDate: normalizeIsoDateOnly(iv.startDate),
              ...(iv.endDate?.trim() ? { endDate: normalizeIsoDateOnly(iv.endDate) } : {}),
              reason: iv.reason,
              fundamentoLegal: iv.fundamentoLegal?.trim(),
              documentRef: iv.documentRef?.trim()
            }))
          }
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
      decisionsHistory: [
        {
          id: `dec-${Date.now()}`,
          kind: 'REGISTO_INICIAL',
          referenceDoc: input.guiaExecucaoRef?.trim() || input.sentenceAcordaoNumber?.trim() || input.processNumber.trim(),
          courtOrAuthority: input.courtName.trim(),
          reason: `Registo processual inicial (${resolvedLegalStatus})`,
          date: today,
          recordedAt: nowIso,
          recordedByUid: user.uid,
          recordedByName: user.profile.fullName,
          newState: resolvedLegalStatus
        }
      ],
      isActive: true,
      version: 1,
      ...(input.operationId ? { lastOperationId: input.operationId, processedOperationIds: [input.operationId] } : {}),
      updatedAt: nowIso,
      updatedBy: user.profile.fullName
    };

    const nextProcs = [...existing, newProcess];
    this.judicialProcessesByInmate[inmateId] = nextProcs;

    const synced = syncOfflineInmateWithPenalDeadlines(inmate, nextProcs);
    synced.version = (inmate.version || 1) + 1;
    synced.updatedAt = nowIso;
    synced.updatedBy = user.profile.fullName;
    this.inmates[idx] = synced;
    this.syncMockDbInmateMirror(synced);
    this.syncEligibleLcOpinionOffline(user, synced, nextProcs);
    this.notify();
    return {
      success: true,
      message: `Processo ${newProcess.processNumber} vinculado à FUR.`,
      inmate: synced,
      process: newProcess
    };
  }

  extinguishJudicialProcessOffline(
    user: PnapUser,
    inmateId: string,
    processId: string,
    input: { extintionReason: string; extintionDate?: string }
  ): { success: boolean; message: string; inmate?: Inmate; process?: JudicialProcess } {
    if (!input.extintionReason?.trim()) {
      return { success: false, message: 'Informe o fundamento/alvará de extinção.' };
    }
    const idx = this.inmates.findIndex((i) => i.inmateId === inmateId);
    if (idx < 0) return { success: false, message: 'FUR não encontrada.' };
    const inmate = this.inmates[idx];
    const procs = this.getProcessesForInmateOffline(inmateId);
    const targetProc = procs.find((p) => p.processId === processId);
    if (!targetProc || !targetProc.isActive) {
      return { success: false, message: 'Processo ativo não encontrado.' };
    }
    const nowIso = new Date().toISOString();
    const updatedProc: JudicialProcess = {
      ...targetProc,
      legalStatus: 'EXTINTO',
      situacaoJuridica: 'EXTINTO',
      isActive: false,
      extintionReason: input.extintionReason.trim(),
      extintionDate: input.extintionDate?.trim() || nowIso.split('T')[0],
      updatedAt: nowIso,
      updatedBy: user.profile.fullName
    };
    const nextProcs = procs.map((p) => (p.processId === processId ? updatedProc : p));
    this.judicialProcessesByInmate[inmateId] = nextProcs;

    const synced = syncOfflineInmateWithPenalDeadlines(inmate, nextProcs);
    synced.version = (inmate.version || 1) + 1;
    synced.updatedAt = nowIso;
    synced.updatedBy = user.profile.fullName;
    this.inmates[idx] = synced;
    this.syncMockDbInmateMirror(synced);
    this.notify();
    return {
      success: true,
      message: `Processo ${updatedProc.processNumber} marcado como extinto.`,
      inmate: synced,
      process: updatedProc
    };
  }

  advanceProcessPhaseOffline(
    user: PnapUser,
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
  ): {
    success: boolean;
    message: string;
    inmate?: Inmate;
    process?: JudicialProcess;
    idempotentReplay?: boolean;
    conflict?: boolean;
  } {
    if (input.especialComplexidade !== undefined) {
      const check = validateEspecialComplexidade({
        especialComplexidade: input.especialComplexidade,
        maxAbstractPenaltyYears: input.maxAbstractPenaltyYears,
        complexityDispatchRef: input.complexityDispatchRef
      });
      if (!check.allowed) return { success: false, message: check.message || 'Complexidade inválida.' };
    }
    if (input.acrescimo4Meses !== undefined) {
      const acrCheck = validateAcrescimo4Meses({
        acrescimo4Meses: input.acrescimo4Meses,
        acrescimo4MesesDispatchRef: input.acrescimo4MesesDispatchRef
      });
      if (!acrCheck.allowed) return { success: false, message: acrCheck.message || 'Acréscimo de 4 meses inválido.' };
    }
    if (input.targetMilestone && !input.maintenanceDispatchRef?.trim()) {
      return {
        success: false,
        message: 'Avanço de marco processual exige referência do despacho judicial de manutenção.'
      };
    }
    if (input.initialDetentionDate?.trim() && (!input.motivoAlteracao?.trim() || !input.documentoSuporteRef?.trim())) {
      return {
        success: false,
        message: 'Alteração retroativa da data de detenção inicial exige motivo fundamentado e documento de suporte anexo.'
      };
    }
    if (input.addSuspensionInterval) {
      const suspCheck = validatePreventiveSuspensionInterval(
        input.addSuspensionInterval,
        input.documentoSuporteRef,
        input.motivoAlteracao
      );
      if (!suspCheck.allowed) {
        return { success: false, message: suspCheck.message || 'Suspensão preventiva inválida.' };
      }
    }
    if (input.closeSuspensionStartDate?.trim() || input.closeSuspensionEndDate?.trim()) {
      if (!input.closeSuspensionStartDate?.trim() || !input.closeSuspensionEndDate?.trim()) {
        return { success: false, message: 'Encerramento de suspensão preventiva exige data de início e data de fim.' };
      }
      const sStart = normalizeIsoDateOnly(input.closeSuspensionStartDate);
      const sEnd = normalizeIsoDateOnly(input.closeSuspensionEndDate);
      if (sEnd < sStart) {
        return { success: false, message: 'Data de encerramento da suspensão preventiva não pode ser anterior ao início.' };
      }
      if (!input.motivoAlteracao?.trim() || !input.documentoSuporteRef?.trim()) {
        return { success: false, message: 'Encerramento de suspensão preventiva exige fundamento legal e documento de suporte.' };
      }
    }
    const hasDirectMutation = Boolean(
      input.legalStatus || input.medidaCoacao || (input.processRole && !input.targetMilestone)
    );
    const hasSupportDoc = Boolean(
      input.documentoSuporteRef?.trim() ||
        input.maintenanceDispatchRef?.trim() ||
        input.complexityDispatchRef?.trim() ||
        input.acrescimo4MesesDispatchRef?.trim() ||
        input.excessJudgeDecisionRef?.trim() ||
        input.excessOficioRef?.trim()
    );
    if (hasDirectMutation && (!input.motivoAlteracao?.trim() || !hasSupportDoc)) {
      return {
        success: false,
        message: 'Alteração de estatuto, papel processual ou medida de coação exige fundamento legal e documento de suporte.'
      };
    }

    const idx = this.inmates.findIndex((i) => i.inmateId === inmateId);
    if (idx < 0) return { success: false, message: 'FUR não encontrada.' };
    const inmate = this.inmates[idx];
    const procs = this.getProcessesForInmateOffline(inmateId);
    const targetProc = procs.find((p) => p.processId === processId && p.isActive);
    if (!targetProc) return { success: false, message: 'Processo ativo não encontrado.' };

    if (
      input.operationId &&
      (targetProc.lastOperationId === input.operationId ||
        targetProc.processedOperationIds?.includes(input.operationId))
    ) {
      return {
        success: true,
        message: 'Operação idempotente já aplicada.',
        inmate,
        process: targetProc,
        idempotentReplay: true
      };
    }
    if (input.expectedVersion !== undefined && (inmate.version || 1) !== input.expectedVersion) {
      return {
        success: false,
        conflict: true,
        message: `Conflito de concorrência na FUR (esperada v${input.expectedVersion}, atual v${inmate.version || 1}).`
      };
    }

    const nowIso = new Date().toISOString();
    const updatedProc: JudicialProcess = { ...targetProc };
    const notes: string[] = [];

    if (input.initialDetentionDate?.trim()) {
      updatedProc.initialDetentionDate = normalizeIsoDateOnly(input.initialDetentionDate);
      notes.push(`Data detenção ajustada p/ ${updatedProc.initialDetentionDate} (${input.documentoSuporteRef})`);
    }
    if (input.legalStatus) {
      updatedProc.legalStatus = input.legalStatus;
      updatedProc.situacaoJuridica = input.legalStatus;
      notes.push(`Estatuto ${input.legalStatus}`);
    }
    if (input.processRole) {
      updatedProc.processRole = input.processRole;
      notes.push(`Papel ${input.processRole}`);
    }
    if (input.medidaCoacao) {
      updatedProc.medidaCoacao = input.medidaCoacao;
      notes.push(`Medida ${input.medidaCoacao}`);
    }

    if (input.especialComplexidade !== undefined) {
      updatedProc.especialComplexidade = Boolean(input.especialComplexidade);
      if (input.maxAbstractPenaltyYears !== undefined) {
        updatedProc.maxAbstractPenaltyYears = Number(input.maxAbstractPenaltyYears);
      }
      if (input.complexityDispatchRef?.trim()) {
        updatedProc.complexityDispatchRef = input.complexityDispatchRef.trim();
      }
      notes.push(updatedProc.especialComplexidade ? 'Especial Complexidade ativada' : 'Complexidade removida');
    }

    if (input.acrescimo4Meses !== undefined) {
      updatedProc.acrescimo4Meses = Boolean(input.acrescimo4Meses);
      if (input.acrescimo4MesesDispatchRef?.trim()) {
        updatedProc.acrescimo4MesesDispatchRef = input.acrescimo4MesesDispatchRef.trim();
      }
      notes.push(
        updatedProc.acrescimo4Meses
          ? `Acréscimo +4m (${updatedProc.acrescimo4MesesDispatchRef || 'Despacho'})`
          : 'Acréscimo +4m removido'
      );
    }

    if (input.addSuspensionInterval?.startDate) {
      const existingSusp = [...(updatedProc.suspensaoPreventivaIntervals || [])];
      const docRef = (input.addSuspensionInterval.documentRef || input.documentoSuporteRef || '').trim();
      const legalBasis = (input.addSuspensionInterval.fundamentoLegal || input.motivoAlteracao || '').trim();
      existingSusp.push({
        startDate: normalizeIsoDateOnly(input.addSuspensionInterval.startDate),
        ...(input.addSuspensionInterval.endDate?.trim()
          ? { endDate: normalizeIsoDateOnly(input.addSuspensionInterval.endDate) }
          : {}),
        reason: input.addSuspensionInterval.reason,
        fundamentoLegal: legalBasis,
        documentRef: docRef
      });
      updatedProc.suspensaoPreventivaIntervals = existingSusp;
      notes.push(`Suspensão ${input.addSuspensionInterval.reason} (${docRef})`);
    }

    if (input.closeSuspensionStartDate?.trim() && input.closeSuspensionEndDate?.trim()) {
      const startToClose = normalizeIsoDateOnly(input.closeSuspensionStartDate);
      const endDate = normalizeIsoDateOnly(input.closeSuspensionEndDate);
      let closedMatch = false;
      updatedProc.suspensaoPreventivaIntervals = (updatedProc.suspensaoPreventivaIntervals || []).map((iv) => {
        if (iv.startDate === startToClose && !iv.endDate) {
          closedMatch = true;
          return { ...iv, endDate };
        }
        return iv;
      });
      if (!closedMatch) {
        return {
          success: false,
          message: `Nenhuma suspensão preventiva em aberto encontrada com início em ${startToClose}.`
        };
      }
      notes.push(`Suspensão encerrada em ${endDate}`);
    }

    if (input.excessOficioRef?.trim()) {
      const ref = input.excessOficioRef.trim();
      updatedProc.excessOficioHistory = [
        { issuedAt: nowIso, reference: ref, issuedBy: user.profile.fullName },
        ...(updatedProc.excessOficioHistory || [])
      ];
      notes.push(`Ofício Excesso PP (${ref})`);
    }

    if (input.excessJudgeDecisionRef?.trim()) {
      updatedProc.excessJudgeDecisionRef = input.excessJudgeDecisionRef.trim();
      notes.push(`Despacho Juiz (${updatedProc.excessJudgeDecisionRef})`);
    }

    if (input.targetMilestone) {
      const spec = NEXT_PHASE_BY_MILESTONE[input.targetMilestone];
      updatedProc.processPhaseStatus = spec.nextPhase;
      updatedProc.faseProcessual = spec.nextPhase;
      updatedProc.legalStatus = spec.nextLegalStatus;
      updatedProc.situacaoJuridica = spec.nextLegalStatus;
      updatedProc.maintenanceDispatchRef = input.maintenanceDispatchRef!.trim();
      delete updatedProc.excessJudgeDecisionRef;
      notes.push(`${spec.label} · Despacho ${updatedProc.maintenanceDispatchRef}`);
    }

    const histEntry: JudicialDecisionHistoryEntry = {
      id: `dec-${Date.now()}`,
      kind: input.acrescimo4Meses ? 'ACRESCIMO_4M' : input.addSuspensionInterval ? 'SUSPENSAO_PP' : 'DESPACHO_FASE',
      referenceDoc:
        input.maintenanceDispatchRef?.trim() ||
        input.acrescimo4MesesDispatchRef?.trim() ||
        input.complexityDispatchRef?.trim() ||
        input.documentoSuporteRef?.trim() ||
        input.excessOficioRef?.trim() ||
        updatedProc.processNumber,
      courtOrAuthority: updatedProc.courtName,
      reason: input.motivoAlteracao?.trim() || notes.join(' · ') || 'Atualização processual',
      date: nowIso.split('T')[0],
      recordedAt: nowIso,
      recordedByUid: user.uid,
      recordedByName: user.profile.fullName,
      previousState: targetProc.legalStatus,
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
    updatedProc.updatedBy = user.profile.fullName;

    const nextProcs = procs.map((p) => (p.processId === processId ? updatedProc : p));
    this.judicialProcessesByInmate[inmateId] = nextProcs;

    const synced = syncOfflineInmateWithPenalDeadlines(inmate, nextProcs);
    synced.version = (inmate.version || 1) + 1;
    synced.updatedAt = nowIso;
    synced.updatedBy = user.profile.fullName;
    this.inmates[idx] = synced;
    this.syncMockDbInmateMirror(synced);
    this.syncEligibleLcOpinionOffline(user, synced, nextProcs);
    this.auditLogs.unshift({
      eventId: `evt-phase-${Date.now()}`,
      timestamp: nowIso,
      userId: user.uid,
      userName: user.profile.fullName,
      userRole: user.assignments.role,
      userScopeProvince: inmate.provinceId,
      action: 'PROCESS_PHASE_UPDATED',
      targetResource: `pnap/inmates/${inmateId}/judicial_processes/${processId}`,
      details: `Processo ${updatedProc.processNumber}: ${notes.join(' · ')} (${resolveEffectivePhaseStatus(updatedProc, synced)})`,
      ipAddress: '10.0.0.1 (Terminal PNAP)',
      jurisdictionStatus: 'AUTHORIZED'
    });
    this.notify();
    return {
      success: true,
      message: `Processo ${updatedProc.processNumber}: ${notes.join(' · ') || 'atualizado'}.`,
      inmate: synced,
      process: updatedProc
    };
  }

  applySentenceAdjustmentOffline(
    user: PnapUser,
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
  ): {
    success: boolean;
    message: string;
    inmate?: Inmate;
    process?: JudicialProcess;
    idempotentReplay?: boolean;
    conflict?: boolean;
  } {
    if (!input.dispatchRef?.trim() || !input.motivoAlteracao?.trim()) {
      return {
        success: false,
        message: 'Bloqueio Retroativo: informe a referência do despacho/diploma e o motivo fundamentado.'
      };
    }
    const idx = this.inmates.findIndex((i) => i.inmateId === inmateId);
    if (idx < 0) return { success: false, message: 'FUR não encontrada.' };
    const inmate = this.inmates[idx];
    const procs = this.getProcessesForInmateOffline(inmateId);
    const targetProc = procs.find((p) => p.processId === processId && p.isActive);
    if (!targetProc) return { success: false, message: 'Processo ativo não encontrado.' };

    if (
      input.operationId &&
      (targetProc.lastOperationId === input.operationId ||
        targetProc.processedOperationIds?.includes(input.operationId))
    ) {
      return {
        success: true,
        message: 'Ajuste de liquidação já registado (idempotente).',
        inmate,
        process: targetProc,
        idempotentReplay: true
      };
    }
    if (input.expectedVersion !== undefined && (inmate.version || 1) !== input.expectedVersion) {
      return {
        success: false,
        conflict: true,
        message: `Conflito de concorrência na FUR (esperada v${input.expectedVersion}, atual v${inmate.version || 1}).`
      };
    }

    const nowIso = new Date().toISOString();
    const nextPerdao =
      Math.max(0, Math.floor(Number(targetProc.diasPerdao) || 0)) +
      Math.max(0, Math.floor(Number(input.addPerdaoDays) || 0));
    const existingIntervals = [...(targetProc.detractionIntervals || [])];
    if (input.detractionInterval?.startDate && input.detractionInterval?.endDate) {
      existingIntervals.push({
        ...input.detractionInterval,
        processId,
        label: input.detractionInterval.label || `Despacho ${input.dispatchRef.trim()}`
      });
    }
    const merged = mergeCalendarIntervalsAndCountUniqueDays(existingIntervals);
    const nextDetracao = Math.max(
      merged.totalUniqueDays,
      Math.max(0, Math.floor(Number(targetProc.diasDetracao) || 0)) +
        Math.max(0, Math.floor(Number(input.addDetractionDays) || 0))
    );
    const nextInadmissivel =
      input.crimeInadmissivelLc !== undefined
        ? Boolean(input.crimeInadmissivelLc)
        : Boolean(targetProc.crimeInadmissivelLc);
    const nextGrave =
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
      detractionIntervals: merged.mergedIntervals,
      diasFuga: targetProc.diasFuga,
      diasPerdao: nextPerdao,
      crimeInadmissivelLc: nextInadmissivel,
      crimeGraveTwoThirds: nextGrave,
      jaBeneficiouLcAntes: nextJaBeneficiou,
      reincidente: nextReincidente,
      consentimentoReclusoLc: targetProc.consentimentoReclusoLc,
      decisaoJudicialLcEstado: targetProc.decisaoJudicialLc?.estado,
      paroleExitDate: targetProc.paroleDate,
      paroleRevokedAt: targetProc.revokedAt
    });

    const histEntry: JudicialDecisionHistoryEntry = {
      id: `dec-${Date.now()}`,
      kind: (input.addPerdaoDays || 0) > 0 ? 'INDULTO_PERDAO' : 'AJUSTE_LIQUIDACAO',
      referenceDoc: input.dispatchRef.trim(),
      courtOrAuthority: targetProc.courtName,
      reason:
        input.motivoAlteracao?.trim() ||
        `Perdão ${nextPerdao}d · Detração ${nextDetracao}d · Termo ${liq.dataTermoPena}`,
      date: nowIso.split('T')[0],
      recordedAt: nowIso,
      recordedByUid: user.uid,
      recordedByName: user.profile.fullName
    };

    const updatedProc: JudicialProcess = {
      ...targetProc,
      diasPerdao: nextPerdao,
      diasDetracao: nextDetracao,
      ...(merged.mergedIntervals.length > 0 ? { detractionIntervals: merged.mergedIntervals } : {}),
      crimeInadmissivelLc: nextInadmissivel,
      crimeGraveTwoThirds: nextGrave,
      jaBeneficiouLcAntes: nextJaBeneficiou,
      reincidente: nextReincidente,
      ...(liq.dataLicenca14 ? { quarterSentenceDate: liq.dataLicenca14 } : {}),
      eligibleParoleDate: liq.dataLc || '',
      ...(liq.twoThirdsDate ? { twoThirdsDate: liq.twoThirdsDate } : {}),
      ...(liq.dataLc56Individual ? { fiveSixthsDate: liq.dataLc56Individual } : {}),
      endOfSentenceDate: liq.dataTermoPena,
      decisionsHistory: [histEntry, ...(targetProc.decisionsHistory || [])],
      version: (targetProc.version || 1) + 1,
      ...(input.operationId ? { lastOperationId: input.operationId } : {}),
      ...(input.operationId
        ? { processedOperationIds: [...(targetProc.processedOperationIds || []).slice(-19), input.operationId] }
        : {}),
      updatedAt: nowIso,
      updatedBy: user.profile.fullName
    };

    const nextProcs = procs.map((p) => (p.processId === processId ? updatedProc : p));
    this.judicialProcessesByInmate[inmateId] = nextProcs;

    const synced = syncOfflineInmateWithPenalDeadlines(inmate, nextProcs);
    synced.version = (inmate.version || 1) + 1;
    synced.updatedAt = nowIso;
    synced.updatedBy = user.profile.fullName;
    this.inmates[idx] = synced;
    this.syncMockDbInmateMirror(synced);
    this.syncEligibleLcOpinionOffline(user, synced, nextProcs);
    this.notify();
    return {
      success: true,
      message: `Liquidação atualizada (${updatedProc.processNumber}): Termo ${liq.dataTermoPena}${
        liq.dataLc ? ` · LC ${liq.dataLc}` : ' · LC Vedada/N.A.'
      }.`,
      inmate: synced,
      process: updatedProc
    };
  }

  registerCumuloJuridicoOffline(
    user: PnapUser,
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
    }
  ): { success: boolean; message: string; inmate?: Inmate; cumuloProcess?: JudicialProcess } {
    if (!input.newProcessNumber?.trim() || !input.courtName?.trim() || !input.acordaoNumber?.trim()) {
      return { success: false, message: 'N.º do processo de cúmulo, tribunal e acórdão são obrigatórios.' };
    }
    const idx = this.inmates.findIndex((i) => i.inmateId === inmateId);
    if (idx < 0) return { success: false, message: 'FUR não encontrada.' };
    const inmate = this.inmates[idx];
    const procs = this.getProcessesForInmateOffline(inmateId);
    const selected = procs.filter((p) => input.selectedProcessIds.includes(p.processId));
    const years = Math.max(0, Math.floor(Number(input.penaUnicaAnos) || 0));
    const months = Math.max(0, Math.floor(Number(input.penaUnicaMeses) || 0));
    const days = Math.max(0, Math.floor(Number(input.penaUnicaDias) || 0));
    const startDate = normalizeIsoDateOnly(
      input.startDate || selected[0]?.startDate || inmate.admission.sentenceCountStartDate || inmate.admission.admissionDate
    );

    const validation = validateCumuloJuridico(procs, input.selectedProcessIds, {
      penaAnos: years,
      penaMeses: months,
      penaDias: days,
      startDate
    });
    if (!validation.valid) {
      return { success: false, message: validation.errors[0] };
    }

    const nowIso = new Date().toISOString();
    const todayIso = nowIso.split('T')[0];
    const newProcessId = `proc-cum-${Date.now()}`;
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
      updatedBy: user.profile.fullName
    };

    const nextProcs: JudicialProcess[] = [
      ...procs.map((p) =>
        input.selectedProcessIds.includes(p.processId)
          ? {
              ...p,
              isActive: false,
              processPhaseStatus: 'ABSORVIDO_CUMULO' as const,
              cumuloTargetProcessId: newProcessId,
              extintionReason: `ABSORVIDO_CUMULO (${cumuloProcess.processNumber})`,
              extintionDate: todayIso,
              updatedAt: nowIso,
              updatedBy: user.profile.fullName
            }
          : p
      ),
      cumuloProcess
    ];
    this.judicialProcessesByInmate[inmateId] = nextProcs;

    const synced = syncOfflineInmateWithPenalDeadlines(inmate, nextProcs);
    synced.version = (inmate.version || 1) + 1;
    synced.updatedAt = nowIso;
    synced.updatedBy = user.profile.fullName;
    this.inmates[idx] = synced;
    this.syncMockDbInmateMirror(synced);
    this.syncEligibleLcOpinionOffline(user, synced, nextProcs);
    this.auditLogs.unshift({
      eventId: `evt-cumulo-${Date.now()}`,
      timestamp: nowIso,
      userId: user.uid,
      userName: user.profile.fullName,
      userRole: user.assignments.role,
      userScopeProvince: inmate.provinceId,
      action: 'CUMULO_JURIDICO_REGISTERED',
      targetResource: `pnap/inmates/${inmateId}/judicial_processes/${newProcessId}`,
      details: `Cúmulo Jurídico [${cumuloProcess.processNumber}]: ${years}a ${months}m ${days}d · Detração única: ${validation.uniqueDetractionDays}d · Termo: ${liq.dataTermoPena}.`,
      ipAddress: '10.0.0.1 (Terminal PNAP)',
      jurisdictionStatus: 'AUTHORIZED'
    });
    this.notify();
    return {
      success: true,
      message: `Cúmulo Jurídico registado (${cumuloProcess.processNumber} · Termo ${liq.dataTermoPena}).`,
      inmate: synced,
      cumuloProcess
    };
  }

  // --- 15. CONDUÇÕES EXTERNAS & ESCOLTAS OFFLINE (PARIDADE TRANSACIONAL) ---

  private persistOfflineInmateUpdate(inmate: Inmate) {
    const idx1 = this.inmates.findIndex((i) => i.inmateId === inmate.inmateId);
    if (idx1 >= 0) this.inmates[idx1] = inmate;
    this.syncMockDbInmateMirror(inmate);
  }

  createExternalConductionOffline(
    user: PnapUser,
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
  ): { success: boolean; message: string; conduction?: ExternalConductionRecord; alerts?: string[] } {
    const uniqueFurIds = Array.from(new Set((input.furIds || []).map((x) => x.trim()).filter(Boolean)));
    if (uniqueFurIds.length === 0) {
      return { success: false, message: 'Selecione pelo menos uma FUR para a condução externa.' };
    }
    const inmates = uniqueFurIds
      .map((id) => this.inmates.find((i) => i.inmateId === id))
      .filter((i): i is Inmate => Boolean(i));
    if (inmates.length !== uniqueFurIds.length) {
      return { success: false, message: 'Uma ou mais FURs selecionadas não foram encontradas.' };
    }

    const primary = inmates[0];
    const perm = canCreateExternalConduction(user, primary.provinceId, primary.establishmentId);
    if (!perm.allowed) {
      return { success: false, message: perm.reason };
    }

    const validation = validateExternalConductionSubmission({
      inmates,
      existingConductions: this.externalConductions,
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
      return { success: false, message: validation.blockedReasons.join(' ') };
    }

    const nowIso = new Date().toISOString();
    const conducaoId = `cond-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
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
      furId: primary.inmateId,
      furIds: uniqueFurIds,
      fursSummary,
      internamentoId: fursSummary[0].internamentoId,
      internamentoIds,
      provinceId: primary.provinceId,
      establishmentId: primary.establishmentId,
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
      createdByUid: user.uid,
      createdByName: user.profile.fullName,
      updatedAt: nowIso,
      version: 1
    };

    this.externalConductions.unshift(conduction);
    this.externalConductions.sort((a, b) =>
      a.dataHoraSaidaPrevista.localeCompare(b.dataHoraSaidaPrevista)
    );
    this.auditLogs.unshift({
      eventId: `evt-cond-cr-${Date.now()}`,
      timestamp: nowIso,
      userId: user.uid,
      userName: user.profile.fullName,
      userRole: user.assignments.role,
      userScopeProvince: primary.provinceId,
      action: 'EXTERNAL_CONDUCTION_CREATED',
      targetResource: `pnap/conducoes_externas/${conducaoId}`,
      details: `Condução externa [${input.tipo}] criada em RASCUNHO (${uniqueFurIds.length} FUR(s)) para ${conduction.destinoEntidade}.`,
      ipAddress: '10.0.0.1 (Terminal PNAP)',
      jurisdictionStatus: 'AUTHORIZED'
    });
    this.notify();
    return {
      success: true,
      message: `Ordem de condução criada em RASCUNHO (${uniqueFurIds.length} FUR(s)). Aguarda homologação de Segurança/Direção.`,
      conduction,
      alerts: validation.alerts
    };
  }

  authorizeExternalConductionOffline(
    user: PnapUser,
    conducaoId: string,
    notes?: string
  ): { success: boolean; message: string; conduction?: ExternalConductionRecord } {
    const idx = this.externalConductions.findIndex((c) => c.conducaoId === conducaoId);
    if (idx < 0) return { success: false, message: 'Condução externa não encontrada.' };
    const cond = this.externalConductions[idx];
    if (cond.status !== 'RASCUNHO') {
      return {
        success: false,
        message: `Apenas conduções em RASCUNHO podem ser autorizadas (estado atual: ${cond.status}).`
      };
    }
    const perm = canAuthorizeExternalConduction(user, cond.provinceId, cond.establishmentId);
    if (!perm.allowed) {
      return { success: false, message: perm.reason };
    }
    const nowIso = new Date().toISOString();
    const updated: ExternalConductionRecord = {
      ...cond,
      status: 'AUTORIZADA',
      authorizedAt: nowIso,
      authorizedByUid: user.uid,
      authorizedByName: user.profile.fullName,
      authorizedByRole: user.assignments.role,
      ...(notes?.trim() ? { authorizationNotes: notes.trim() } : {}),
      updatedAt: nowIso,
      version: (cond.version || 1) + 1
    };
    this.externalConductions[idx] = updated;
    this.auditLogs.unshift({
      eventId: `evt-cond-auth-${Date.now()}`,
      timestamp: nowIso,
      userId: user.uid,
      userName: user.profile.fullName,
      userRole: user.assignments.role,
      userScopeProvince: cond.provinceId,
      action: 'EXTERNAL_CONDUCTION_AUTHORIZED',
      targetResource: `pnap/conducoes_externas/${conducaoId}`,
      details: `Escolta autorizada (RASCUNHO -> AUTORIZADA) por ${user.profile.fullName}.`,
      ipAddress: '10.0.0.1 (Terminal PNAP)',
      jurisdictionStatus: 'AUTHORIZED'
    });
    this.notify();
    return {
      success: true,
      message: `Escolta autorizada para ${cond.destinoEntidade}. Pronta para saída na Portaria.`,
      conduction: updated
    };
  }

  departExternalConductionOffline(
    user: PnapUser,
    conducaoId: string
  ): {
    success: boolean;
    message: string;
    conduction?: ExternalConductionRecord;
    inmates?: Inmate[];
  } {
    const idx = this.externalConductions.findIndex((c) => c.conducaoId === conducaoId);
    if (idx < 0) return { success: false, message: 'Condução externa não encontrada.' };
    const cond = this.externalConductions[idx];
    if (cond.status !== 'AUTORIZADA') {
      return {
        success: false,
        message: `Apenas conduções AUTORIZADAS podem sair na Portaria (estado atual: ${cond.status}).`
      };
    }

    const inmates: Inmate[] = [];
    for (const id of cond.furIds) {
      const inm = this.inmates.find((i) => i.inmateId === id);
      if (!inm) return { success: false, message: 'FUR associada não encontrada.' };
      const cur = this.resolveCustody(inm);
      const condTransition = evaluateFurTransition(cur, 'INICIAR_CONDUCAO');
      if (!condTransition.allowed) {
        return {
          success: false,
          message:
            condTransition.reason ||
            `Saída bloqueada: ${inm.profile.fullName} encontra-se em "${cur}" (esperado ATIVO_NA_UNIDADE).`
        };
      }
      inmates.push(inm);
    }

    const nowIso = new Date().toISOString();
    const guideNumber = cond.guideNumber || generateConductionGuideNumber(cond.provinceId);
    const targetCustody = resolveCustodyStateOnConductionDepart(cond.tipo);
    const movType = resolveMovementTypeOnConductionDepart(cond.tipo);
    const updatedInmates: Inmate[] = [];

    inmates.forEach((inm) => {
      const updatedInm: Inmate = {
        ...inm,
        currentStatus: 'ATIVO',
        custodyState: targetCustody,
        activeExternalConductionId: conducaoId,
        lastMovementAt: nowIso,
        updatedAt: nowIso,
        updatedBy: user.profile.fullName,
        version: (inm.version || 1) + 1
      };
      this.persistOfflineInmateUpdate(updatedInm);
      updatedInmates.push(updatedInm);

      this.movements.unshift(
        buildUnifiedMovementRecord({
          movementId: `mov-cond-dep-${Date.now()}-${inm.inmateId}`,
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
          registeredByUid: user.uid,
          registeredByName: user.profile.fullName,
          notes: `Saída Portaria (${guideNumber}) · Cela ${inm.cellId} reservada (Ausente Temporariamente).`
        })
      );
    });

    const updatedCond: ExternalConductionRecord = {
      ...cond,
      guideNumber,
      fursSummary: inmates.map(buildConductionFurSnapshot),
      status: 'EM_CONDUCAO',
      departedAt: nowIso,
      departedByUid: user.uid,
      departedByName: user.profile.fullName,
      updatedAt: nowIso,
      version: (cond.version || 1) + 1
    };
    this.externalConductions[idx] = updatedCond;
    if (cond.solicitacaoSaidaMedicaId) {
      const reqIdx = this.healthExitRequests.findIndex((r) => r.id === cond.solicitacaoSaidaMedicaId);
      if (reqIdx >= 0) {
        this.healthExitRequests[reqIdx] = syncSolicitacaoSaidaWithConductionStatus(
          this.healthExitRequests[reqIdx],
          'EM_CONDUCAO',
          nowIso
        );
      }
    }
    this.notify();
    return {
      success: true,
      message: `Saída na Portaria registada (${guideNumber}) · ${updatedInmates.length} FUR(s) em ${targetCustody} com cela reservada.`,
      conduction: updatedCond,
      inmates: updatedInmates
    };
  }

  hospitalizeExternalConductionOffline(
    user: PnapUser,
    conducaoId: string,
    input: {
      hospitalUnitName?: string;
      hospitalAdmissionRef?: string;
      agentesGuardaHospitalIds: string[];
      agentesGuardaHospitalNames?: string[];
      turnoLabel?: string;
      notes?: string;
    }
  ): { success: boolean; message: string; conduction?: ExternalConductionRecord; inmates?: Inmate[] } {
    const cleanIds = Array.from(
      new Set((input.agentesGuardaHospitalIds || []).map((x) => x.trim()).filter(Boolean))
    );
    if (cleanIds.length === 0) {
      return {
        success: false,
        message: 'Internamento hospitalar exige atribuição de guarda permanente ativa.'
      };
    }
    const idx = this.externalConductions.findIndex((c) => c.conducaoId === conducaoId);
    if (idx < 0) return { success: false, message: 'Condução externa não encontrada.' };
    const cond = this.externalConductions[idx];
    if (cond.status !== 'EM_CONDUCAO') {
      return {
        success: false,
        message: 'Apenas conduções EM_CONDUCAO podem converter-se em INTERNADO_HOSPITAL.'
      };
    }

    const nowIso = new Date().toISOString();
    const hospitalName = input.hospitalUnitName?.trim() || cond.destinoEntidade;
    const cleanNames = (input.agentesGuardaHospitalNames || []).map((x) => x.trim()).filter(Boolean);
    const shiftEntry: HospitalGuardShiftEntry = {
      shiftId: `shift-${Date.now()}`,
      turnoLabel: input.turnoLabel?.trim() || 'Turno Inicial de Guarda Hospitalar',
      startedAt: nowIso,
      agentesIds: cleanIds,
      agentesNames: cleanNames.length > 0 ? cleanNames : cleanIds,
      recordedByUid: user.uid,
      recordedByName: user.profile.fullName,
      ...(input.notes?.trim() ? { notes: input.notes.trim() } : {})
    };

    const updatedInmates: Inmate[] = [];
    cond.furIds.forEach((id) => {
      const inm = this.inmates.find((i) => i.inmateId === id);
      if (!inm) return;
      const updatedInm: Inmate = {
        ...inm,
        currentStatus: 'ATIVO',
        custodyState: 'HOSPITALIZADO_EXTERNO',
        activeExternalConductionId: conducaoId,
        healthAlerts: {
          ...(inm.healthAlerts || {
            hasActiveAlerts: true,
            infectiousRisk: false,
            suicideRisk: false,
            mobilityRestricted: false,
            allergyFlags: [],
            dietFlags: []
          }),
          hasActiveAlerts: true,
          hospitalExternoAtivo: true
        },
        lastMovementAt: nowIso,
        updatedAt: nowIso,
        updatedBy: user.profile.fullName,
        version: (inm.version || 1) + 1
      };
      this.persistOfflineInmateUpdate(updatedInm);
      updatedInmates.push(updatedInm);

      this.movements.unshift(
        buildUnifiedMovementRecord({
          movementId: `mov-cond-hosp-${Date.now()}-${inm.inmateId}`,
          inmateId: inm.inmateId,
          inmateName: inm.profile.fullName,
          matricula: inm.profile.matricula,
          provinceId: inm.provinceId,
          establishmentId: inm.establishmentId,
          type: 'HOSPITALIZACAO_EXTERNA',
          legalBasis: `Baixa Hospitalar (${cond.guideNumber || conducaoId})`,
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
          registeredByUid: user.uid,
          registeredByName: user.profile.fullName
        })
      );
    });

    const updatedCond: ExternalConductionRecord = {
      ...cond,
      status: 'INTERNADO_HOSPITAL',
      hospitalizedAt: nowIso,
      hospitalizedByUid: user.uid,
      hospitalizedByName: user.profile.fullName,
      hospitalUnitName: hospitalName,
      ...(input.hospitalAdmissionRef?.trim()
        ? { hospitalAdmissionRef: input.hospitalAdmissionRef.trim() }
        : {}),
      agentesGuardaHospitalIds: cleanIds,
      agentesGuardaHospitalNames: shiftEntry.agentesNames,
      hospitalShiftHistory: [...(cond.hospitalShiftHistory || []), shiftEntry],
      updatedAt: nowIso,
      version: (cond.version || 1) + 1
    };
    this.externalConductions[idx] = updatedCond;
    if (cond.solicitacaoSaidaMedicaId) {
      const reqIdx = this.healthExitRequests.findIndex((r) => r.id === cond.solicitacaoSaidaMedicaId);
      if (reqIdx >= 0) {
        this.healthExitRequests[reqIdx] = syncSolicitacaoSaidaWithConductionStatus(
          this.healthExitRequests[reqIdx],
          'INTERNADO_HOSPITAL',
          nowIso
        );
      }
    }
    this.notify();
    return {
      success: true,
      message: `Internamento hospitalar registado em ${hospitalName} com guarda permanente ativa.`,
      conduction: updatedCond,
      inmates: updatedInmates
    };
  }

  registerHospitalGuardShiftOffline(
    user: PnapUser,
    conducaoId: string,
    input: {
      turnoLabel: string;
      agentesGuardaHospitalIds: string[];
      agentesGuardaHospitalNames?: string[];
      notes?: string;
    }
  ): { success: boolean; message: string; conduction?: ExternalConductionRecord } {
    const cleanIds = Array.from(
      new Set((input.agentesGuardaHospitalIds || []).map((x) => x.trim()).filter(Boolean))
    );
    if (!input.turnoLabel?.trim() || cleanIds.length === 0) {
      return { success: false, message: 'Informe o turno e os agentes de rendição.' };
    }
    const idx = this.externalConductions.findIndex((c) => c.conducaoId === conducaoId);
    if (idx < 0) return { success: false, message: 'Condução não encontrada.' };
    const cond = this.externalConductions[idx];
    if (cond.status !== 'INTERNADO_HOSPITAL') {
      return { success: false, message: 'Rendição só aplicável em estado INTERNADO_HOSPITAL.' };
    }
    const nowIso = new Date().toISOString();
    const cleanNames = (input.agentesGuardaHospitalNames || []).map((x) => x.trim()).filter(Boolean);
    const shiftEntry: HospitalGuardShiftEntry = {
      shiftId: `shift-${Date.now()}`,
      turnoLabel: input.turnoLabel.trim(),
      startedAt: nowIso,
      agentesIds: cleanIds,
      agentesNames: cleanNames.length > 0 ? cleanNames : cleanIds,
      recordedByUid: user.uid,
      recordedByName: user.profile.fullName,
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
    this.externalConductions[idx] = updated;
    this.notify();
    return {
      success: true,
      message: `Turno de rendição (${shiftEntry.turnoLabel}) registado.`,
      conduction: updated
    };
  }

  concludeExternalConductionOffline(
    user: PnapUser,
    conducaoId: string,
    input: {
      resultadoDiligencia: string;
      personalSearchOnReturnConfirmed: boolean;
      judicialSituationChanged?: boolean;
      returnNotes?: string;
    }
  ): {
    success: boolean;
    message: string;
    conduction?: ExternalConductionRecord;
    inmates?: Inmate[];
  } {
    if (!input.resultadoDiligencia?.trim()) {
      return { success: false, message: 'Registe o resultado da diligência / consulta.' };
    }
    if (!input.personalSearchOnReturnConfirmed) {
      return {
        success: false,
        message: 'Bloqueio Portaria: Revista pessoal à reentrada é obrigatória para concluir o retorno.'
      };
    }
    const idx = this.externalConductions.findIndex((c) => c.conducaoId === conducaoId);
    if (idx < 0) return { success: false, message: 'Condução externa não encontrada.' };
    const cond = this.externalConductions[idx];
    if (cond.status !== 'EM_CONDUCAO' && cond.status !== 'INTERNADO_HOSPITAL') {
      return {
        success: false,
        message: 'Regresso só permitido a partir de EM_CONDUCAO ou INTERNADO_HOSPITAL.'
      };
    }

    const nowIso = new Date().toISOString();
    const returnMovType = resolveMovementTypeOnConductionReturn(cond);
    const updatedInmates: Inmate[] = [];

    cond.furIds.forEach((id) => {
      const inm = this.inmates.find((i) => i.inmateId === id);
      if (!inm) return;
      const cur = this.resolveCustody(inm);
      const retCondEval = evaluateFurTransition(cur, 'RETORNAR_CONDUCAO');
      if (!retCondEval.allowed) return;
      const updatedInm: Inmate = {
        ...inm,
        currentStatus: 'ATIVO',
        custodyState: 'ATIVO_NA_UNIDADE',
        ...(inm.healthAlerts
          ? {
              healthAlerts: {
                ...inm.healthAlerts,
                hospitalExternoAtivo: false
              }
            }
          : {}),
        lastMovementAt: nowIso,
        updatedAt: nowIso,
        updatedBy: user.profile.fullName,
        version: (inm.version || 1) + 1
      };
      delete updatedInm.activeExternalConductionId;
      this.persistOfflineInmateUpdate(updatedInm);
      updatedInmates.push(updatedInm);

      this.movements.unshift(
        buildUnifiedMovementRecord({
          movementId: `mov-cond-ret-${Date.now()}-${inm.inmateId}`,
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
          receptionConfirmedByUid: user.uid,
          receptionConfirmedByName: user.profile.fullName,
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
          registeredByUid: user.uid,
          registeredByName: user.profile.fullName,
          notes: `Revista pessoal confirmada · Resultado: ${input.resultadoDiligencia.trim()}`
        })
      );
    });

    const updatedCond: ExternalConductionRecord = {
      ...cond,
      status: 'CONCLUIDA',
      returnedAt: nowIso,
      returnedByUid: user.uid,
      returnedByName: user.profile.fullName,
      resultadoDiligencia: input.resultadoDiligencia.trim(),
      judicialSituationChanged: Boolean(input.judicialSituationChanged),
      personalSearchOnReturnConfirmed: true,
      ...(input.returnNotes?.trim() ? { returnNotes: input.returnNotes.trim() } : {}),
      updatedAt: nowIso,
      version: (cond.version || 1) + 1
    };
    this.externalConductions[idx] = updatedCond;
    if (cond.solicitacaoSaidaMedicaId) {
      const reqIdx = this.healthExitRequests.findIndex((r) => r.id === cond.solicitacaoSaidaMedicaId);
      if (reqIdx >= 0) {
        this.healthExitRequests[reqIdx] = syncSolicitacaoSaidaWithConductionStatus(
          this.healthExitRequests[reqIdx],
          'CONCLUIDA',
          nowIso
        );
      }
    }
    this.notify();
    return {
      success: true,
      message: `Regresso confirmado na Portaria (${cond.guideNumber || conducaoId}). FUR(s) repostas em ATIVO_NA_UNIDADE.`,
      conduction: updatedCond,
      inmates: updatedInmates
    };
  }

  registerExternalConductionEscapeOffline(
    user: PnapUser,
    conducaoId: string,
    input: {
      escapedFurIds?: string[];
      occurredAt?: string;
      exactLocation: string;
      circumstancesAndMeans: string;
    }
  ): {
    success: boolean;
    message: string;
    conduction?: ExternalConductionRecord;
    inmates?: Inmate[];
  } {
    if (!input.exactLocation?.trim() || !input.circumstancesAndMeans?.trim()) {
      return { success: false, message: 'Informe o local exato e as circunstâncias da evasão.' };
    }
    const idx = this.externalConductions.findIndex((c) => c.conducaoId === conducaoId);
    if (idx < 0) return { success: false, message: 'Condução não encontrada.' };
    const cond = this.externalConductions[idx];
    if (cond.status !== 'EM_CONDUCAO' && cond.status !== 'INTERNADO_HOSPITAL') {
      return { success: false, message: 'Evasão no percurso só aplicável em EM_CONDUCAO ou INTERNADO_HOSPITAL.' };
    }
    const escPerm = canRegisterEscapeAndAlert(user, cond.provinceId, cond.establishmentId);
    if (!escPerm.allowed) return { success: false, message: escPerm.reason };

    const targetEscapedIds =
      input.escapedFurIds && input.escapedFurIds.length > 0
        ? cond.furIds.filter((id) => input.escapedFurIds!.includes(id))
        : [...cond.furIds];
    if (targetEscapedIds.length === 0) {
      return { success: false, message: 'Selecione pelo menos uma FUR evadida.' };
    }

    const nowIso = new Date().toISOString();
    const todayIso = normalizeIsoDateOnly(input.occurredAt || nowIso);
    const inquiryNum = generateInternalInquiryNumber(cond.provinceId);
    const escortSummary = `Chefe: ${cond.chefeEscoltaName} · Agentes: ${cond.agentesEscoltaNames.join(', ')}`;
    const updatedInmates: Inmate[] = [];
    const warrantNumbers: string[] = [];
    const releaseIds: string[] = [];

    cond.furIds.forEach((id) => {
      const inm = this.inmates.find((i) => i.inmateId === id);
      if (!inm) return;
      if (!targetEscapedIds.includes(id)) {
        const safeInm: Inmate = {
          ...inm,
          currentStatus: 'ATIVO',
          custodyState: 'ATIVO_NA_UNIDADE',
          lastMovementAt: nowIso,
          updatedAt: nowIso,
          updatedBy: user.profile.fullName,
          version: (inm.version || 1) + 1
        };
        delete safeInm.activeExternalConductionId;
        this.persistOfflineInmateUpdate(safeInm);
        updatedInmates.push(safeInm);
        return;
      }

      const prevCustody = this.resolveCustody(inm);
      const escEval = evaluateFurTransition(prevCustody, 'EVADIR_PERCURSO');
      if (!escEval.allowed) return;

      const warrantNum = generateCaptureBulletinNumber(cond.provinceId);
      warrantNumbers.push(warrantNum);

      // Pausa processos ativos
      const procs = this.getProcessesForInmateOffline(id);
      this.judicialProcessesByInmate[id] = procs.map((p) =>
        p.isActive
          ? {
              ...p,
              processPhaseStatus: 'SUSPENSO_EVASAO' as const,
              escapePausedAt: todayIso,
              updatedAt: nowIso,
              updatedBy: user.profile.fullName
            }
          : p
      );

      // Fecha ciclo & liberta cela/stats
      const cycles = this.ensureCycles(inm).map((c) =>
        c.status === 'ATIVO'
          ? {
              ...c,
              status: 'INTERROMPIDO_EVASAO' as const,
              exitDate: todayIso,
              exitReason: 'EVASAO' as const,
              exitDocumentNumber: warrantNum
            }
          : c
      );
      const escapedInm: Inmate = {
        ...inm,
        currentStatus: 'EVADIDO',
        custodyState: 'EVADIDO',
        admissionCycles: cycles,
        lastExitModality: 'EVASAO',
        lastExitDate: todayIso,
        lastExitDocumentNumber: warrantNum,
        lastMovementAt: nowIso,
        updatedAt: nowIso,
        updatedBy: user.profile.fullName,
        version: (inm.version || 1) + 1
      };
      delete escapedInm.activeExternalConductionId;
      this.persistOfflineInmateUpdate(escapedInm);
      updatedInmates.push(escapedInm);

      // Liberta vaga na unidade e stats
      const est = (this.establishments[inm.provinceId] || []).find(
        (e) => e.establishmentId === inm.establishmentId
      );
      if (PHYSICAL_CELL_HOLDING_STATES.includes(prevCustody)) {
        vacateCellOnlyOffline(est, inm.inmateId, inm.cellId);
      }
      if (ROSTER_EFFECTIVE_CUSTODY_STATES.includes(prevCustody)) {
        if (est) {
          est.activeInmatesCount = Math.max(0, est.activeInmatesCount - 1);
        }
        const prevStats = this.getProvinceStats(inm.provinceId);
        const nextActive = Math.max(0, prevStats.activeInmates - 1);
        this.provinceStats[inm.provinceId] = {
          ...prevStats,
          activeInmates: nextActive,
          availableSpots: Math.max(0, prevStats.totalCapacity - nextActive),
          occupancyRate:
            prevStats.totalCapacity > 0
              ? Math.round((nextActive / prevStats.totalCapacity) * 100)
              : 0
        };
      }

      const releaseId = `rel-ev-cond-${Date.now()}-${id}`;
      releaseIds.push(releaseId);
      this.releases.unshift({
        releaseId,
        inmateId: id,
        fullName: inm.profile.fullName,
        matricula: inm.profile.matricula,
        provinceId: inm.provinceId,
        establishmentId: inm.establishmentId,
        alvaraNumber: warrantNum,
        judgeName: user.profile.fullName,
        releaseDate: todayIso,
        reason: 'EVASAO',
        resultingStatus: 'EVADIDO',
        workflowStage: 'EVASAO_REGISTADA_AGUARDA_HOMOLOGACAO',
        notes: `Evasão em Condução Externa (${cond.guideNumber || conducaoId}) · Inquérito Escolta: ${inquiryNum}`,
        registeredBy: user.profile.fullName,
        registeredAt: nowIso,
        escapeData: {
          escapeMode: 'CONDUCAO_EXTERNA',
          occurredAt: input.occurredAt || nowIso.slice(0, 16),
          exactLocation: input.exactLocation.trim(),
          circumstancesAndMeans: input.circumstancesAndMeans.trim(),
          dutyOfficersOrEscort: escortSummary,
          sentenceCountSuspendedAt: todayIso,
          alertsDispatchedTo: ['Direção Provincial', 'Direção-Geral', 'PGR', 'Polícia Nacional / SIC'],
          captureWarrantBulletinNumber: warrantNum,
          internalInquiryNumber: inquiryNum
        }
      });

      this.movements.unshift(
        buildUnifiedMovementRecord({
          movementId: `mov-ev-cond-${Date.now()}-${id}`,
          inmateId: id,
          inmateName: inm.profile.fullName,
          matricula: inm.profile.matricula,
          provinceId: inm.provinceId,
          establishmentId: inm.establishmentId,
          type: 'EVASAO',
          operationCategory: 'ENTRADA_SAIDA',
          legalBasis: `Evasão no Percurso (${cond.guideNumber || conducaoId}) · Inquérito ${inquiryNum}`,
          originProvinceId: inm.provinceId,
          originEstablishmentId: inm.establishmentId,
          documentNumber: warrantNum,
          authorityOrEscort: escortSummary,
          destinationLabel: input.exactLocation.trim(),
          reserveOriginCell: false,
          timestamp: nowIso,
          startedAt: nowIso,
          completedAt: nowIso,
          operationStatus: 'CONCLUIDA',
          conducaoId,
          registeredByUid: user.uid,
          registeredByName: user.profile.fullName
        })
      );
      this.auditLogs.unshift({
        eventId: `evt-ev-cond-${Date.now()}-${id}`,
        timestamp: nowIso,
        userId: user.uid,
        userName: user.profile.fullName,
        userRole: user.assignments.role,
        userScopeProvince: inm.provinceId,
        action: 'CONDUCTION_ESCAPE_IN_ROUTE',
        targetResource: `pnap/conducoes/${conducaoId}`,
        details: `Evasão em percurso de condução externa (${cond.guideNumber || conducaoId}): ${inm.profile.fullName} · Mandado ${warrantNum}.`,
        ipAddress: '10.0.0.1 (Terminal PNAP)',
        jurisdictionStatus: 'AUTHORIZED',
        previousState: prevCustody,
        newState: 'EVADIDO',
        furId: id,
        epId: inm.establishmentId,
        fromStatus: toCanonicalFurStatus(prevCustody),
        toStatus: 'EVADIDO',
        event: 'EVADIR_PERCURSO',
        actorUserId: user.uid,
        docRef: warrantNum
      });
    });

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
    this.externalConductions[idx] = updatedCond;
    this.notify();
    return {
      success: true,
      message: `Evasão no percurso registada (${warrantNumbers.join(', ')}). Alerta PGR/SIC/PN emitido e Inquérito à Escolta ${inquiryNum} aberto.`,
      conduction: updatedCond,
      inmates: updatedInmates
    };
  }

  cancelExternalConductionOffline(
    user: PnapUser,
    conducaoId: string,
    reason: string
  ): { success: boolean; message: string; conduction?: ExternalConductionRecord } {
    if (!reason?.trim()) {
      return { success: false, message: 'Informe o motivo do cancelamento.' };
    }
    const idx = this.externalConductions.findIndex((c) => c.conducaoId === conducaoId);
    if (idx < 0) return { success: false, message: 'Condução não encontrada.' };
    const cond = this.externalConductions[idx];
    if (cond.status !== 'RASCUNHO' && cond.status !== 'AUTORIZADA') {
      return {
        success: false,
        message: 'Apenas conduções em RASCUNHO ou AUTORIZADA podem ser canceladas.'
      };
    }
    const perm = canCreateExternalConduction(user, cond.provinceId, cond.establishmentId);
    if (!perm.allowed) return { success: false, message: perm.reason };
    const nowIso = new Date().toISOString();
    const updated: ExternalConductionRecord = {
      ...cond,
      status: 'CANCELADA',
      cancelledAt: nowIso,
      cancelledByUid: user.uid,
      cancelledByName: user.profile.fullName,
      cancellationReason: reason.trim(),
      updatedAt: nowIso,
      version: (cond.version || 1) + 1
    };
    this.externalConductions[idx] = updated;
    if (cond.solicitacaoSaidaMedicaId) {
      const reqIdx = this.healthExitRequests.findIndex((r) => r.id === cond.solicitacaoSaidaMedicaId);
      if (reqIdx >= 0) {
        this.healthExitRequests[reqIdx] = syncSolicitacaoSaidaWithConductionStatus(
          this.healthExitRequests[reqIdx],
          'CANCELADA',
          nowIso
        );
      }
    }
    this.notify();
    return {
      success: true,
      message: `Condução cancelada (${cond.status} -> CANCELADA).`,
      conduction: updated
    };
  }

  getOperationalAgendaEvents(
    user: PnapUser,
    options?: {
      provinceId?: ProvinceId;
      window?: AgendaTimeWindow;
      category?: OperationalEventCategory | 'ALL';
    }
  ): OperationalEvent[] {
    const aggregated = buildOperationalAgendaEvents({
      inmates: this.inmates,
      conductions: this.externalConductions,
      releases: this.releases,
      transfers: this.physicalTransfers,
      visits: this.getVisitsFromFursOffline(user),
      processesByInmateId: this.judicialProcessesByInmate,
      acksByEventId: this.agendaAcks,
      disciplinaryCases: this.disciplinaryCases,
      isolationHealthTasks: this.isolationHealthTasks,
      healthTriages: user.assignments.role === 'HEALTH_SPECIALIST' ? this.healthTriages : [],
      healthExitRequests: this.healthExitRequests,
      priorityFollowUps: user.assignments.role === 'HEALTH_SPECIALIST' ? this.priorityFollowUps : [],
      sanitaryInspections: this.getSanitaryInspections(user, options?.provinceId),
      admissions: user.assignments.role === 'HEALTH_SPECIALIST' ? [] : this.admissions,
      rehabPlans: user.assignments.role === 'HEALTH_SPECIALIST' ? [] : this.rehabPlans,
      rehabEducations: user.assignments.role === 'HEALTH_SPECIALIST' ? [] : this.rehabEducations,
      rehabWorks: user.assignments.role === 'HEALTH_SPECIALIST' ? [] : this.rehabWorks,
      rehabOpinions: user.assignments.role === 'HEALTH_SPECIALIST' ? [] : this.rehabOpinions
    });

    let events = filterAndMaskEventsForRole(aggregated, user, options?.provinceId);
    if (options?.window) {
      events = filterEventsByTimeWindow(events, options.window);
    }
    if (options?.category && options.category !== 'ALL') {
      events = events.filter((ev) => ev.category === options.category);
    }
    return events;
  }

  acknowledgeAgendaEventOffline(
    user: PnapUser,
    input: {
      eventId: string;
      sourceModule: OperationalEventSourceModule;
      sourceRecordId: string;
      furId?: string;
      actionNote: string;
    }
  ): { success: boolean; message: string; ackBy?: OperationalEventAck } {
    if (user.assignments.role === 'AUDITOR_INSPECTOR') {
      return {
        success: false,
        message: 'Perfil AUDITOR_INSPECTOR em modo de leitura: confirmação bloqueada.'
      };
    }
    const note = input.actionNote.trim() || 'Ciência e providência confirmadas';
    const nowIso = new Date().toISOString();
    const ackBy: OperationalEventAck = {
      userId: user.uid,
      at: nowIso,
      actionNote: note
    };
    this.agendaAcks[input.eventId] = ackBy;
    this.auditLogs.unshift({
      eventId: `evt-agenda-ack-${Date.now()}`,
      timestamp: nowIso,
      userId: user.uid,
      userName: user.profile.fullName,
      userRole: user.assignments.role,
      userScopeProvince: user.assignments.assignedProvinceId,
      action: 'AGENDA_ALERT_ACK',
      targetResource: `pnap/agenda/${input.eventId}`,
      details: `Ciência confirmada [${input.sourceModule}/${input.sourceRecordId}${input.furId ? `/FUR:${input.furId}` : ''}]: ${note}`,
      ipAddress: '127.0.0.1',
      jurisdictionStatus: 'AUTHORIZED'
    });
    this.notify();
    return {
      success: true,
      message: 'Ciência / providência registada na Agenda.',
      ackBy
    };
  }

  // --- MÓDULO DISCIPLINA (LEI N.º 8/08 ART. 85.º–97.º & DEC. EXEC. N.º 272/16 ART. 135.º–136.º) ---
  getDisciplinaryCases(user: PnapUser, filterProvinceId?: ProvinceId, filterFurId?: string): ProcessoDisciplinar[] {
    if (user.assignments.role === 'HEALTH_SPECIALIST') return [];
    const isGlobal =
      user.assignments.role === 'CENTRAL_ADMIN' ||
      (user.assignments.role === 'AUDITOR_INSPECTOR' && user.assignments.assignedProvinceId === 'all');
    const assignedEst = user.assignments.assignedEstablishmentId;
    const isUnitScoped =
      !isGlobal &&
      user.assignments.role !== 'PROVINCIAL_COMMAND' &&
      user.assignments.role !== 'AUDITOR_INSPECTOR' &&
      Boolean(assignedEst);

    return this.disciplinaryCases
      .filter((c) => {
        if (filterFurId && c.furId !== filterFurId) return false;
        if (!isGlobal && c.provinceId !== user.assignments.assignedProvinceId) return false;
        if (isGlobal && filterProvinceId && c.provinceId !== filterProvinceId) return false;
        if (isUnitScoped && c.estabelecimentoId !== assignedEst) return false;
        return true;
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  upsertDisciplinaryCases(cases: ProcessoDisciplinar[]): void {
    const byId = new Map<string, ProcessoDisciplinar>();
    this.disciplinaryCases.forEach((c) => byId.set(c.id, c));
    cases.forEach((c) => byId.set(c.id, c));
    this.disciplinaryCases = Array.from(byId.values()).sort((a, b) =>
      b.updatedAt.localeCompare(a.updatedAt)
    );
    this.notify();
  }

  getIsolationHealthTasks(user: PnapUser, furId?: string, processoId?: string): IsolationHealthTask[] {
    const isGlobal =
      user.assignments.role === 'CENTRAL_ADMIN' ||
      (user.assignments.role === 'AUDITOR_INSPECTOR' && user.assignments.assignedProvinceId === 'all');
    const isClinical = user.assignments.role === 'HEALTH_SPECIALIST';
    const assignedEst = user.assignments.assignedEstablishmentId;
    const isUnitScoped =
      !isGlobal &&
      user.assignments.role !== 'PROVINCIAL_COMMAND' &&
      user.assignments.role !== 'AUDITOR_INSPECTOR' &&
      Boolean(assignedEst);

    return this.isolationHealthTasks
      .filter((t) => {
        if (furId && t.furId !== furId) return false;
        if (processoId && t.processoId !== processoId) return false;
        if (!isGlobal && t.provinceId !== user.assignments.assignedProvinceId) return false;
        if (isUnitScoped && t.estabelecimentoId !== assignedEst) return false;
        return true;
      })
      .map((t) => (isClinical ? t : { ...t, observacaoClinica: undefined }))
      .sort((a, b) => a.dataPrevista.localeCompare(b.dataPrevista));
  }

  upsertIsolationHealthTasks(tasks: IsolationHealthTask[]): void {
    const byId = new Map<string, IsolationHealthTask>();
    this.isolationHealthTasks.forEach((t) => byId.set(t.taskId, t));
    tasks.forEach((t) => byId.set(t.taskId, t));
    this.isolationHealthTasks = Array.from(byId.values()).sort((a, b) =>
      a.dataPrevista.localeCompare(b.dataPrevista)
    );
    this.notify();
  }

  private syncOfflineInmateDisciplinaryProjection(inmateId: string, updatedCases?: ProcessoDisciplinar[]): void {
    const idx = this.inmates.findIndex((i) => i.inmateId === inmateId);
    if (idx < 0) return;
    const inmate = this.inmates[idx];
    const furCases = (updatedCases || this.disciplinaryCases).filter((c) => c.furId === inmateId);
    const projected = computeDisciplinaryFurProjection(inmate, furCases);
    this.inmates[idx] = {
      ...inmate,
      disciplinary: projected
    };
  }

  createDisciplinaryCaseOffline(
    user: PnapUser,
    input: {
      furId: string;
      ocorrenciaId?: string;
      gravidade: DisciplinarySeverity;
      descricaoFatos: string;
      dataFatos?: string;
      localFatos: string;
      testemunhas?: Array<{ nome: string; vinculo?: 'AGENTE' | 'RECLUSO' | 'TERCEIRO'; declaracao: string }>;
      meiosApreendidos?: string[];
      dispensaProcessoFormalAdmoestacao?: boolean;
      despachoAdmoestacaoSumaria?: string;
    }
  ): { success: boolean; message: string; processo?: ProcessoDisciplinar } {
    if (user.assignments.role === 'AUDITOR_INSPECTOR' || user.assignments.role === 'HEALTH_SPECIALIST') {
      return { success: false, message: 'Perfil sem permissão para abrir auto de infração disciplinar.' };
    }
    const inmIdx = this.inmates.findIndex((i) => i.inmateId === input.furId);
    if (inmIdx < 0) return { success: false, message: 'FUR não encontrada.' };
    const inmate = this.inmates[inmIdx];
    if (!input.descricaoFatos?.trim() || !input.localFatos?.trim()) {
      return { success: false, message: 'Descrição e local dos factos são obrigatórios.' };
    }

    const isSummaryAdmoestacao = Boolean(input.dispensaProcessoFormalAdmoestacao);
    if (isSummaryAdmoestacao && input.gravidade !== 'LEVE') {
      return {
        success: false,
        message: 'Dispensa de processo formal (Admoestação) é admissível apenas para infrações LEVES (Art. 85.º n.º 2).'
      };
    }

    const nowIso = new Date().toISOString();
    const caseId = `disc-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`;
    const caseNumber = `PD-${String(inmate.provinceId).slice(0, 3).toUpperCase()}-${nowIso.slice(0, 4)}-${String(Math.floor(1000 + Math.random() * 8999))}`;
    const initialState: DisciplinaryProcessState = isSummaryAdmoestacao ? 'CONCLUIDO' : 'AUTO_NOTICIA';

    const processo: ProcessoDisciplinar = {
      id: caseId,
      caseNumber,
      furId: inmate.inmateId,
      matricula: inmate.profile.matricula,
      inmateName: inmate.profile.fullName,
      provinceId: inmate.provinceId,
      estabelecimentoId: inmate.establishmentId,
      ...(input.ocorrenciaId?.trim() ? { ocorrenciaId: input.ocorrenciaId.trim() } : {}),
      gravidade: input.gravidade,
      descricaoFatos: input.descricaoFatos.trim(),
      dataFatos: (input.dataFatos || nowIso).slice(0, 16),
      localFatos: input.localFatos.trim(),
      testemunhas: (input.testemunhas || [])
        .filter((w) => w.nome?.trim() && w.declaracao?.trim())
        .map((w, idx) => ({
          id: `wit-${Date.now()}-${idx}`,
          nome: w.nome.trim(),
          vinculo: w.vinculo || 'AGENTE',
          declaracao: w.declaracao.trim(),
          registadoAt: nowIso,
          registadoPorNome: user.profile.fullName
        })),
      meiosApreendidos: (input.meiosApreendidos || []).map((m) => m.trim()).filter(Boolean),
      autoNoticia: {
        numeroAuto: `AN-${caseNumber}`,
        registadoPorUid: user.uid,
        registadoPorNome: user.profile.fullName,
        registadoAt: nowIso,
        ...(input.ocorrenciaId?.trim() ? { origemOcorrenciaId: input.ocorrenciaId.trim() } : {}),
        ...(isSummaryAdmoestacao ? { dispensaProcessoFormal: true } : {})
      },
      responsavelInstrucao: {
        uid: user.uid,
        nome: user.profile.fullName,
        role: user.assignments.role,
        designadoAt: nowIso
      },
      ...(isSummaryAdmoestacao
        ? {
            sancaoTipo: 'ADMOESTACAO',
            sancaoDuracaoDias: 0,
            sancaoInicio: nowIso,
            sancaoFimPrevisto: nowIso,
            sancaoFimEfetivo: nowIso,
            decisao: {
              resultado: 'SANCIONADO',
              despachoDiretor: input.despachoAdmoestacaoSumaria?.trim() || 'Admoestação imediata (Art. 85.º n.º 2 Lei 8/08).',
              fundamentacao: 'Infração leve sem complexidade probatória (Art. 85.º n.º 2).',
              decididoPorUid: user.uid,
              decididoPorNome: user.profile.fullName,
              decididoAt: nowIso,
              comunicacaoRecluso: {
                comunicada: true,
                comunicadaAt: nowIso,
                comunicadaPorNome: user.profile.fullName
              }
            }
          }
        : {}),
      estado: initialState,
      documentos: [
        {
          docId: `pdoc-${Date.now()}`,
          titulo: `Auto de Notícia ${caseNumber}`,
          tipo: 'AUTO_NOTICIA',
          ref: `AN-${caseNumber}`,
          criadoAt: nowIso,
          criadoPorNome: user.profile.fullName
        }
      ],
      historicoEstados: [
        {
          estadoNovo: initialState,
          userId: user.uid,
          userName: user.profile.fullName,
          at: nowIso,
          motivo: isSummaryAdmoestacao
            ? 'Admoestação imediata sem processo formal (Art. 85.º n.º 2 Lei 8/08)'
            : `Auto de notícia lavrado (${input.gravidade})${input.ocorrenciaId ? ` · Origem Ocorrência ${input.ocorrenciaId}` : ''}`,
          docRef: `AN-${caseNumber}`
        }
      ],
      createdAt: nowIso,
      updatedAt: nowIso,
      version: 1
    };

    this.disciplinaryCases = [processo, ...this.disciplinaryCases];
    const nextInm: Inmate = {
      ...inmate,
      disciplinary: {
        ...inmate.disciplinary,
        infractionsCount: (inmate.disciplinary?.infractionsCount || 0) + 1,
        lastInfractionDate: processo.dataFatos.slice(0, 10),
        ...(input.gravidade === 'GRAVE' || input.gravidade === 'MUITO_GRAVE'
          ? {
              graveInfractionTrigger: true,
              graveInfractionTriggerDate: processo.dataFatos.slice(0, 10),
              graveInfractionTriggerReason: `Auto Disciplinar ${caseNumber} (${input.gravidade}) aberto`
            }
          : {}),
        ...(isSummaryAdmoestacao
          ? {
              sanctionHistory: [
                ...(inmate.disciplinary?.sanctionHistory || []),
                {
                  date: nowIso.slice(0, 10),
                  description: input.descricaoFatos.trim(),
                  measure: `${caseNumber} · Admoestação (Art. 85.º n.º 2)`,
                  signedBy: user.profile.fullName
                }
              ]
            }
          : {})
      }
    };
    this.inmates[inmIdx] = nextInm;
    this.syncOfflineInmateDisciplinaryProjection(inmate.inmateId);
    this.notify();
    return {
      success: true,
      message: `Auto ${caseNumber} registado.`,
      processo
    };
  }

  instructDisciplinaryCaseOffline(
    user: PnapUser,
    caseId: string,
    input: {
      advanceTo?: 'INSTRUCAO_DEFESA' | 'AGUARDANDO_DECISAO';
      addWitness?: { nome: string; vinculo?: 'AGENTE' | 'RECLUSO' | 'TERCEIRO'; declaracao: string };
      addMeioApreendido?: string;
      addDocument?: { titulo: string; tipo: DisciplinaryDocumentRef['tipo']; ref: string };
      audicaoRecluso?: {
        modalidade: DisciplinaryReclusoHearing['modalidade'];
        declaracaoTexto: string;
        assinadoRecluso: boolean;
        testemunhaRecusa?: string;
        docRef?: string;
      };
      motivo?: string;
    }
  ): { success: boolean; message: string; processo?: ProcessoDisciplinar } {
    const idx = this.disciplinaryCases.findIndex((c) => c.id === caseId);
    if (idx < 0) return { success: false, message: 'Processo disciplinar não encontrado.' };
    const proc = this.disciplinaryCases[idx];
    if (proc.estado !== 'AUTO_NOTICIA' && proc.estado !== 'INSTRUCAO_DEFESA') {
      return { success: false, message: `Instrução não permitida no estado ${proc.estado}.` };
    }

    const nowIso = new Date().toISOString();
    const nextWitnesses = [...(proc.testemunhas || [])];
    if (input.addWitness?.nome?.trim() && input.addWitness?.declaracao?.trim()) {
      nextWitnesses.push({
        id: `wit-${Date.now()}`,
        nome: input.addWitness.nome.trim(),
        vinculo: input.addWitness.vinculo || 'AGENTE',
        declaracao: input.addWitness.declaracao.trim(),
        registadoAt: nowIso,
        registadoPorNome: user.profile.fullName
      });
    }

    const nextSeized = [...(proc.meiosApreendidos || [])];
    if (input.addMeioApreendido?.trim()) {
      nextSeized.push(input.addMeioApreendido.trim());
    }

    const nextDocs = [...(proc.documentos || [])];
    if (input.addDocument?.titulo?.trim() && input.addDocument?.ref?.trim()) {
      nextDocs.push({
        docId: `pdoc-${Date.now()}`,
        titulo: input.addDocument.titulo.trim(),
        tipo: input.addDocument.tipo || 'PROVA',
        ref: input.addDocument.ref.trim(),
        criadoAt: nowIso,
        criadoPorNome: user.profile.fullName
      });
    }

    let nextHearing = proc.audicaoRecluso;
    if (input.audicaoRecluso) {
      if (!input.audicaoRecluso.declaracaoTexto?.trim()) {
        return { success: false, message: 'Texto da declaração/recusa do recluso é obrigatório.' };
      }
      if (input.audicaoRecluso.modalidade === 'DECLARACAO_ASSINADA' && !input.audicaoRecluso.assinadoRecluso) {
        return { success: false, message: 'Declaração assinada exige confirmação de assinatura do recluso.' };
      }
      if (input.audicaoRecluso.modalidade === 'AUTO_RECUSA' && !input.audicaoRecluso.testemunhaRecusa?.trim()) {
        return { success: false, message: 'Auto de recusa exige testemunha identificada.' };
      }
      nextHearing = {
        modalidade: input.audicaoRecluso.modalidade,
        declaracaoTexto: input.audicaoRecluso.declaracaoTexto.trim(),
        assinadoRecluso: Boolean(input.audicaoRecluso.assinadoRecluso),
        ...(input.audicaoRecluso.testemunhaRecusa?.trim() ? { testemunhaRecusa: input.audicaoRecluso.testemunhaRecusa.trim() } : {}),
        ...(input.audicaoRecluso.docRef?.trim() ? { docRef: input.audicaoRecluso.docRef.trim() } : {}),
        registadoAt: nowIso,
        registadoPorUid: user.uid,
        registadoPorNome: user.profile.fullName
      };
    }

    let nextState: DisciplinaryProcessState =
      proc.estado === 'AUTO_NOTICIA' ? 'INSTRUCAO_DEFESA' : proc.estado;
    if (input.advanceTo === 'AGUARDANDO_DECISAO') nextState = 'AGUARDANDO_DECISAO';
    else if (input.advanceTo === 'INSTRUCAO_DEFESA') nextState = 'INSTRUCAO_DEFESA';

    const candidate: ProcessoDisciplinar = {
      ...proc,
      testemunhas: nextWitnesses,
      meiosApreendidos: nextSeized,
      documentos: nextDocs,
      ...(nextHearing ? { audicaoRecluso: nextHearing } : {}),
      estado: nextState,
      updatedAt: nowIso,
      version: (proc.version || 1) + 1,
      historicoEstados:
        nextState !== proc.estado
          ? [
              ...proc.historicoEstados,
              {
                estadoAnterior: proc.estado,
                estadoNovo: nextState,
                userId: user.uid,
                userName: user.profile.fullName,
                at: nowIso,
                motivo:
                  input.motivo?.trim() ||
                  (nextState === 'AGUARDANDO_DECISAO'
                    ? 'Instrução e defesa concluídas · Submetido a decisão do Diretor'
                    : 'Instrução e defesa em curso')
              }
            ]
          : proc.historicoEstados
    };

    if (nextState === 'AGUARDANDO_DECISAO') {
      const readiness = evaluateDefenseReadiness(candidate);
      if (!readiness.ready) {
        return {
          success: false,
          message: `Bloqueado (Art. 91.º–92.º Lei 8/08): falta ${readiness.missing.join(' e ')}.`
        };
      }
    }

    this.disciplinaryCases[idx] = candidate;
    this.notify();
    return { success: true, message: 'Instrução atualizada.', processo: candidate };
  }

  decideDisciplinaryCaseOffline(
    user: PnapUser,
    caseId: string,
    input: {
      resultado: 'ARQUIVADO' | 'SANCIONADO';
      despachoDiretor: string;
      fundamentacao: string;
      sancaoTipo?: DisciplinarySanctionType;
      sancaoDuracaoDias?: number;
      comunicadaAoRecluso: boolean;
      comunicacaoDocRef?: string;
      recusaAssinaturaComunicacao?: boolean;
      medidaCautelar?: boolean;
      medidaCautelarJustificacao?: string;
    }
  ): { success: boolean; message: string; processo?: ProcessoDisciplinar } {
    if (!['CENTRAL_ADMIN', 'PROVINCIAL_COMMAND', 'ESTABLISHMENT_DIRECTOR'].includes(user.assignments.role)) {
      return { success: false, message: 'Decisão disciplinar reservada ao Diretor ou Comando.' };
    }
    const idx = this.disciplinaryCases.findIndex((c) => c.id === caseId);
    if (idx < 0) return { success: false, message: 'Processo disciplinar não encontrado.' };
    const proc = this.disciplinaryCases[idx];
    if (proc.estado !== 'AGUARDANDO_DECISAO' && proc.estado !== 'INSTRUCAO_DEFESA') {
      return { success: false, message: `Decisão não permitida no estado ${proc.estado}.` };
    }
    if (!input.despachoDiretor?.trim() || !input.fundamentacao?.trim()) {
      return { success: false, message: 'Despacho e fundamentação são obrigatórios.' };
    }
    if (!input.comunicadaAoRecluso) {
      return { success: false, message: 'Obrigatório registar comunicação ao recluso.' };
    }
    if (input.resultado === 'SANCIONADO') {
      const readiness = evaluateDefenseReadiness(proc);
      if (!readiness.ready) {
        return { success: false, message: `Falta ${readiness.missing.join(' e ')}.` };
      }
      const matrixCheck = validateSanctionByLegalMatrix(proc.gravidade, input.sancaoTipo, input.sancaoDuracaoDias);
      if (!matrixCheck.valid) return { success: false, message: matrixCheck.message! };
      if (input.medidaCautelar && !input.medidaCautelarJustificacao?.trim()) {
        return { success: false, message: 'Medida cautelar exige fundamentação legal.' };
      }
    }

    const nowIso = new Date().toISOString();
    const isArchived = input.resultado === 'ARQUIVADO';
    const nextState: DisciplinaryProcessState = isArchived ? 'ARQUIVADO' : 'AGUARDANDO_RECURSO';
    const appealDeadline = isArchived ? undefined : addBusinessDaysIso(nowIso, 7);

    const updatedProc: ProcessoDisciplinar = {
      ...proc,
      decisao: {
        resultado: input.resultado,
        despachoDiretor: input.despachoDiretor.trim(),
        fundamentacao: input.fundamentacao.trim(),
        decididoPorUid: user.uid,
        decididoPorNome: user.profile.fullName,
        decididoAt: nowIso,
        ...(input.medidaCautelar ? { medidaCautelar: true, medidaCautelarJustificacao: input.medidaCautelarJustificacao?.trim() } : {}),
        comunicacaoRecluso: {
          comunicada: true,
          comunicadaAt: nowIso,
          comunicadaPorNome: user.profile.fullName,
          recusaAssinatura: Boolean(input.recusaAssinaturaComunicacao),
          ...(input.comunicacaoDocRef?.trim() ? { docRef: input.comunicacaoDocRef.trim() } : {})
        }
      },
      ...(isArchived
        ? {}
        : {
            sancaoTipo: input.sancaoTipo,
            sancaoDuracaoDias: input.sancaoTipo === 'ADMOESTACAO' ? 0 : Number(input.sancaoDuracaoDias),
            recurso: { prazoLimite7DiasUteis: appealDeadline!, interposto: false }
          }),
      estado: nextState,
      historicoEstados: [
        ...proc.historicoEstados,
        {
          estadoAnterior: proc.estado,
          estadoNovo: nextState,
          userId: user.uid,
          userName: user.profile.fullName,
          at: nowIso,
          motivo: isArchived
            ? 'Arquivado pelo Diretor · Comunicado ao recluso'
            : `Sancionado (${DISCIPLINARY_SANCTION_LABELS[input.sancaoTipo!]}) · Prazo recurso 7d úteis`,
          ...(input.comunicacaoDocRef?.trim() ? { docRef: input.comunicacaoDocRef.trim() } : {})
        }
      ],
      updatedAt: nowIso,
      version: (proc.version || 1) + 1
    };

    this.disciplinaryCases[idx] = updatedProc;
    this.syncOfflineInmateDisciplinaryProjection(proc.furId);
    this.notify();
    return { success: true, message: 'Decisão registada.', processo: updatedProc };
  }

  appealDisciplinaryCaseOffline(
    user: PnapUser,
    caseId: string,
    input: {
      action: 'INTERPOR' | 'DECIDIR';
      fundamentacao?: string;
      docRef?: string;
      decisaoRecurso?: 'IMPROCEDENTE' | 'PROVIDO_REVOGADO' | 'PROVIDO_ATENUADO';
      novaSancaoTipo?: DisciplinarySanctionType;
      novaDuracaoDias?: number;
    }
  ): { success: boolean; message: string; processo?: ProcessoDisciplinar } {
    const idx = this.disciplinaryCases.findIndex((c) => c.id === caseId);
    if (idx < 0) return { success: false, message: 'Processo disciplinar não encontrado.' };
    const proc = this.disciplinaryCases[idx];
    if (proc.estado !== 'AGUARDANDO_RECURSO') {
      return { success: false, message: 'Recurso permitido apenas em AGUARDANDO_RECURSO.' };
    }
    if (
      input.action === 'DECIDIR' &&
      !['CENTRAL_ADMIN', 'PROVINCIAL_COMMAND', 'ESTABLISHMENT_DIRECTOR'].includes(user.assignments.role)
    ) {
      return { success: false, message: 'Decisão de recurso reservada ao Diretor ou Comando.' };
    }

    const nowIso = new Date().toISOString();
    let nextState: DisciplinaryProcessState = proc.estado;
    let nextTipo = proc.sancaoTipo;
    let nextDays = proc.sancaoDuracaoDias;
    let nextRecurso = { ...(proc.recurso || { prazoLimite7DiasUteis: addBusinessDaysIso(nowIso, 7), interposto: false }) };
    let motivo = '';

    if (input.action === 'INTERPOR') {
      if (!input.fundamentacao?.trim()) return { success: false, message: 'Informe as razões do recurso.' };
      nextRecurso = {
        ...nextRecurso,
        interposto: true,
        interpostoAt: nowIso,
        fundamentacao: input.fundamentacao.trim(),
        ...(input.docRef?.trim() ? { docRef: input.docRef.trim() } : {}),
        decisaoRecurso: 'PENDENTE'
      };
      motivo = 'Recurso interposto (Art. 95.º Lei 8/08)';
    } else {
      if (!input.decisaoRecurso) return { success: false, message: 'Selecione a deliberação do recurso.' };
      if (input.decisaoRecurso === 'PROVIDO_ATENUADO') {
        const mc = validateSanctionByLegalMatrix(
          proc.gravidade,
          input.novaSancaoTipo || proc.sancaoTipo,
          input.novaDuracaoDias ?? proc.sancaoDuracaoDias
        );
        if (!mc.valid) return { success: false, message: mc.message! };
        nextTipo = input.novaSancaoTipo || proc.sancaoTipo;
        nextDays = nextTipo === 'ADMOESTACAO' ? 0 : Number(input.novaDuracaoDias ?? proc.sancaoDuracaoDias);
      }
      nextRecurso = {
        ...nextRecurso,
        interposto: true,
        decisaoRecurso: input.decisaoRecurso,
        decididoRecursoAt: nowIso,
        decididoRecursoPor: user.profile.fullName
      };
      if (input.decisaoRecurso === 'PROVIDO_REVOGADO') nextState = 'REVOGADO';
      motivo = `Recurso julgado: ${input.decisaoRecurso}`;
    }

    const updatedProc: ProcessoDisciplinar = {
      ...proc,
      sancaoTipo: nextTipo,
      sancaoDuracaoDias: nextDays,
      recurso: nextRecurso,
      estado: nextState,
      historicoEstados: [
        ...proc.historicoEstados,
        {
          estadoAnterior: proc.estado,
          estadoNovo: nextState,
          userId: user.uid,
          userName: user.profile.fullName,
          at: nowIso,
          motivo,
          ...(input.docRef?.trim() ? { docRef: input.docRef.trim() } : {})
        }
      ],
      updatedAt: nowIso,
      version: (proc.version || 1) + 1
    };

    this.disciplinaryCases[idx] = updatedProc;
    this.syncOfflineInmateDisciplinaryProjection(proc.furId);
    this.notify();
    return { success: true, message: 'Recurso atualizado.', processo: updatedProc };
  }

  startDisciplinaryExecutionOffline(
    user: PnapUser,
    caseId: string,
    input?: { targetPavilionId?: string; targetBlockId?: string; targetCellId?: string }
  ): { success: boolean; message: string; processo?: ProcessoDisciplinar; healthTasksCount?: number } {
    const idx = this.disciplinaryCases.findIndex((c) => c.id === caseId);
    if (idx < 0) return { success: false, message: 'Processo não encontrado.' };
    const proc = this.disciplinaryCases[idx];
    const nowIso = new Date().toISOString();
    const check = canStartSanctionExecution(proc, nowIso);
    if (!check.allowed) return { success: false, message: check.reason! };

    const inmIdx = this.inmates.findIndex((i) => i.inmateId === proc.furId);
    if (inmIdx < 0) return { success: false, message: 'FUR não encontrada.' };
    const inmate = this.inmates[inmIdx];
    const isAdmoestacao = proc.sancaoTipo === 'ADMOESTACAO';
    const isIsolation = proc.sancaoTipo === 'ISOLAMENTO_CELA';
    const durationDays = isAdmoestacao ? 0 : Math.max(1, Number(proc.sancaoDuracaoDias) || 1);
    const fimPrevisto = isAdmoestacao ? nowIso : addCalendarDaysIso(nowIso, durationDays);
    const nextState: DisciplinaryProcessState = isAdmoestacao ? 'CONCLUIDO' : 'SANCAO_EM_EXECUCAO';

    let isolationLink = proc.isolamentoCela;
    let updatedInmate: Inmate = inmate;

    if (isIsolation) {
      if (inmate.disciplinary?.disciplinaryIsolation?.active) {
        return { success: false, message: 'Recluso já possui isolamento disciplinar ativo.' };
      }
      if (!input?.targetPavilionId || !input?.targetBlockId || !input?.targetCellId) {
        return {
          success: false,
          message: 'Selecione cela configurada em pavilhão ISOLAMENTO_DISCIPLINAR com vaga.'
        };
      }
      const provEsts = this.establishments[proc.provinceId] || [];
      const estIdx = provEsts.findIndex((e) => e.establishmentId === proc.estabelecimentoId);
      const est = estIdx >= 0 ? provEsts[estIdx] : undefined;
      const unitInmates = this.inmates.filter((i) => i.establishmentId === proc.estabelecimentoId);
      const avail = verifyDisciplinaryCellAvailability({
        est,
        inmate,
        allInmatesInUnit: unitInmates,
        pavilionId: input.targetPavilionId,
        blockId: input.targetBlockId,
        cellId: input.targetCellId
      });
      if (!avail.valid) return { success: false, message: avail.message! };

      const atomic = moveInmateBetweenCellsAtomic({
        est: est!,
        inmateId: inmate.inmateId,
        targetPavilionId: input.targetPavilionId,
        targetBlockId: input.targetBlockId,
        targetCellId: input.targetCellId
      });
      if (!atomic) return { success: false, message: 'Falha ao alocar cela de isolamento.' };
      provEsts[estIdx] = atomic.updatedEst;

      const movId = `mov-disc-${Date.now()}`;
      const allocationHistory = applyAtomicAllocationHistoryCloseAndOpen({
        existingHistory: inmate.admission?.allocationHistory,
        inmate,
        movInternaTipo: 'ISOLAMENTO_CAUTELAR_DISCIPLINAR',
        pavilionId: atomic.targetPavilion.pavilionId,
        pavilionName: atomic.targetPavilion.name,
        blockId: atomic.targetBlock.blockId,
        blockName: atomic.targetBlock.name,
        cellId: atomic.targetCell.cellId,
        cellCode: atomic.targetCell.code,
        regime: normalizePrisonRegime(inmate.admission?.penalRegime),
        startedAt: nowIso,
        reason: `Sanção Disciplinar ${proc.caseNumber} (${durationDays}d)`,
        documentNumber: proc.caseNumber,
        authorizedByUid: user.uid,
        authorizedByName: user.profile.fullName
      });

      this.movements.unshift(
        buildUnifiedMovementRecord({
          movementId: movId,
          inmateId: inmate.inmateId,
          inmateName: inmate.profile.fullName,
          matricula: inmate.profile.matricula,
          provinceId: inmate.provinceId,
          establishmentId: inmate.establishmentId,
          type: 'MUDANCA_CELA_PAVILHAO',
          operationCategory: 'MOVIMENTACAO_INTERNA',
          internalMovementType: 'ISOLAMENTO_CAUTELAR_DISCIPLINAR',
          legalBasis: `Art. 90.º Lei 8/08 · ${proc.caseNumber}`,
          originProvinceId: inmate.provinceId,
          originEstablishmentId: inmate.establishmentId,
          originPavilionId: inmate.pavilionId,
          originBlockId: inmate.blockId,
          originCellId: inmate.cellId,
          documentNumber: proc.caseNumber,
          authorityOrEscort: user.profile.fullName,
          destinationLabel: `${atomic.targetPavilion.name} · Cela ${atomic.targetCell.code}`,
          targetProvinceId: inmate.provinceId,
          targetEstablishmentId: inmate.establishmentId,
          targetPavilionId: atomic.targetPavilion.pavilionId,
          targetBlockId: atomic.targetBlock.blockId,
          targetCellId: atomic.targetCell.cellId,
          reserveOriginCell: false,
          timestamp: nowIso,
          startedAt: nowIso,
          completedAt: nowIso,
          operationStatus: 'CONCLUIDA',
          registeredByUid: user.uid,
          registeredByName: user.profile.fullName
        })
      );

      isolationLink = {
        pavilionId: atomic.targetPavilion.pavilionId,
        pavilionName: atomic.targetPavilion.name,
        blockId: atomic.targetBlock.blockId,
        cellId: atomic.targetCell.cellId,
        cellCode: atomic.targetCell.code,
        previousPavilionId: inmate.pavilionId,
        previousBlockId: inmate.blockId,
        previousCellId: inmate.cellId,
        movementIdEntrada: movId
      };

      updatedInmate = {
        ...inmate,
        pavilionId: atomic.targetPavilion.pavilionId,
        blockId: atomic.targetBlock.blockId,
        cellId: atomic.targetCell.cellId,
        admission: { ...inmate.admission, allocationHistory },
        disciplinary: {
          ...inmate.disciplinary,
          disciplinaryIsolation: {
            active: true,
            caseRef: proc.caseNumber,
            reason: proc.descricaoFatos,
            startedAt: nowIso,
            maxLegalDays: durationDays,
            maxLegalEndDate: fimPrevisto,
            pavilionId: atomic.targetPavilion.pavilionId,
            blockId: atomic.targetBlock.blockId,
            cellId: atomic.targetCell.cellId,
            previousPavilionId: inmate.pavilionId,
            previousBlockId: inmate.blockId,
            previousCellId: inmate.cellId
          }
        }
      };
    }

    const updatedProc: ProcessoDisciplinar = {
      ...proc,
      sancaoInicio: nowIso,
      sancaoFimPrevisto: fimPrevisto,
      ...(isAdmoestacao ? { sancaoFimEfetivo: nowIso } : {}),
      ...(isolationLink ? { isolamentoCela: isolationLink } : {}),
      estado: nextState,
      historicoEstados: [
        ...proc.historicoEstados,
        {
          estadoAnterior: proc.estado,
          estadoNovo: nextState,
          userId: user.uid,
          userName: user.profile.fullName,
          at: nowIso,
          motivo: isIsolation
            ? `Início de isolamento disciplinar (${durationDays}d) · Cela ${isolationLink?.cellCode || ''}`
            : `Início de execução: ${DISCIPLINARY_SANCTION_LABELS[proc.sancaoTipo!]} (${durationDays}d)`
        }
      ],
      updatedAt: nowIso,
      version: (proc.version || 1) + 1
    };

    const tasks = isIsolation ? generateIsolationHealthTasks(updatedProc) : [];
    if (tasks.length > 0) {
      this.isolationHealthTasks = [...this.isolationHealthTasks, ...tasks];
    }

    this.disciplinaryCases[idx] = updatedProc;
    updatedInmate = {
      ...updatedInmate,
      disciplinary: {
        ...updatedInmate.disciplinary,
        sanctionHistory: [
          ...(updatedInmate.disciplinary?.sanctionHistory || []),
          {
            date: nowIso.slice(0, 10),
            description: proc.descricaoFatos,
            measure: `${proc.caseNumber} · ${DISCIPLINARY_SANCTION_LABELS[proc.sancaoTipo!]}${durationDays > 0 ? ` (${durationDays}d)` : ''}`,
            signedBy: proc.decisao?.decididoPorNome || user.profile.fullName
          }
        ]
      }
    };
    this.inmates[inmIdx] = updatedInmate;
    this.syncOfflineInmateDisciplinaryProjection(proc.furId);
    this.notify();
    return {
      success: true,
      message: isIsolation
        ? `Isolamento iniciado (${durationDays}d) com ${tasks.length} tarefas diárias criadas na Saúde.`
        : 'Execução da sanção iniciada.',
      processo: updatedProc,
      healthTasksCount: tasks.length
    };
  }

  completeDisciplinaryExecutionOffline(
    user: PnapUser,
    caseId: string,
    input: {
      motivoSaida: string;
      returnPavilionId?: string;
      returnBlockId?: string;
      returnCellId?: string;
    }
  ): { success: boolean; message: string; processo?: ProcessoDisciplinar } {
    if (!input.motivoSaida?.trim()) {
      return { success: false, message: 'Informe o motivo/termo de encerramento manual.' };
    }
    const idx = this.disciplinaryCases.findIndex((c) => c.id === caseId);
    if (idx < 0) return { success: false, message: 'Processo não encontrado.' };
    const proc = this.disciplinaryCases[idx];
    if (proc.estado !== 'SANCAO_EM_EXECUCAO') {
      return { success: false, message: 'Apenas sanções em execução podem ser encerradas manualmente.' };
    }
    const inmIdx = this.inmates.findIndex((i) => i.inmateId === proc.furId);
    if (inmIdx < 0) return { success: false, message: 'FUR não encontrada.' };
    let inmate = this.inmates[inmIdx];
    const nowIso = new Date().toISOString();
    let isolationLink = proc.isolamentoCela;

    if (proc.sancaoTipo === 'ISOLAMENTO_CELA') {
      const targetPav = input.returnPavilionId || proc.isolamentoCela?.previousPavilionId;
      const targetBlk = input.returnBlockId || proc.isolamentoCela?.previousBlockId;
      const targetCel = input.returnCellId || proc.isolamentoCela?.previousCellId;
      const provEsts = this.establishments[proc.provinceId] || [];
      const estIdx = provEsts.findIndex((e) => e.establishmentId === proc.estabelecimentoId);
      const est = estIdx >= 0 ? provEsts[estIdx] : undefined;

      if (est && targetPav && targetBlk && targetCel) {
        const atomic = moveInmateBetweenCellsAtomic({
          est,
          inmateId: inmate.inmateId,
          targetPavilionId: targetPav,
          targetBlockId: targetBlk,
          targetCellId: targetCel
        });
        if (atomic) {
          provEsts[estIdx] = atomic.updatedEst;
          const movId = `mov-disc-out-${Date.now()}`;
          const allocationHistory = applyAtomicAllocationHistoryCloseAndOpen({
            existingHistory: inmate.admission?.allocationHistory,
            inmate,
            movInternaTipo: 'MUDANCA_CELA_PAVILHAO',
            pavilionId: atomic.targetPavilion.pavilionId,
            pavilionName: atomic.targetPavilion.name,
            blockId: atomic.targetBlock.blockId,
            blockName: atomic.targetBlock.name,
            cellId: atomic.targetCell.cellId,
            cellCode: atomic.targetCell.code,
            regime: normalizePrisonRegime(inmate.admission?.penalRegime),
            startedAt: nowIso,
            reason: `Saída manual de isolamento disciplinar (${proc.caseNumber})`,
            documentNumber: proc.caseNumber,
            authorizedByUid: user.uid,
            authorizedByName: user.profile.fullName
          });
          this.movements.unshift(
            buildUnifiedMovementRecord({
              movementId: movId,
              inmateId: inmate.inmateId,
              inmateName: inmate.profile.fullName,
              matricula: inmate.profile.matricula,
              provinceId: inmate.provinceId,
              establishmentId: inmate.establishmentId,
              type: 'MUDANCA_CELA_PAVILHAO',
              operationCategory: 'MOVIMENTACAO_INTERNA',
              internalMovementType: 'ISOLAMENTO_CAUTELAR_DISCIPLINAR',
              legalBasis: `Saída manual de cela disciplinar · ${proc.caseNumber}`,
              originProvinceId: inmate.provinceId,
              originEstablishmentId: inmate.establishmentId,
              originPavilionId: inmate.pavilionId,
              originBlockId: inmate.blockId,
              originCellId: inmate.cellId,
              documentNumber: proc.caseNumber,
              authorityOrEscort: user.profile.fullName,
              destinationLabel: `${atomic.targetPavilion.name} · Cela ${atomic.targetCell.code}`,
              targetProvinceId: inmate.provinceId,
              targetEstablishmentId: inmate.establishmentId,
              targetPavilionId: atomic.targetPavilion.pavilionId,
              targetBlockId: atomic.targetBlock.blockId,
              targetCellId: atomic.targetCell.cellId,
              reserveOriginCell: false,
              timestamp: nowIso,
              startedAt: nowIso,
              completedAt: nowIso,
              operationStatus: 'CONCLUIDA',
              registeredByUid: user.uid,
              registeredByName: user.profile.fullName
            })
          );
          if (isolationLink) {
            isolationLink = {
              ...isolationLink,
              movementIdSaida: movId,
              saidaConfirmadaAt: nowIso,
              saidaConfirmadaPorNome: user.profile.fullName
            };
          }
          inmate = {
            ...inmate,
            pavilionId: atomic.targetPavilion.pavilionId,
            blockId: atomic.targetBlock.blockId,
            cellId: atomic.targetCell.cellId,
            admission: { ...inmate.admission, allocationHistory }
          };
        }
      }

      if (inmate.disciplinary?.disciplinaryIsolation?.active) {
        inmate = {
          ...inmate,
          disciplinary: {
            ...inmate.disciplinary,
            disciplinaryIsolation: {
              ...inmate.disciplinary.disciplinaryIsolation,
              active: false,
              endedAt: nowIso,
              closedByName: user.profile.fullName,
              closedReason: input.motivoSaida.trim()
            }
          }
        };
      }
    }

    const updatedProc: ProcessoDisciplinar = {
      ...proc,
      sancaoFimEfetivo: nowIso,
      ...(isolationLink ? { isolamentoCela: isolationLink } : {}),
      estado: 'CONCLUIDO',
      historicoEstados: [
        ...proc.historicoEstados,
        {
          estadoAnterior: proc.estado,
          estadoNovo: 'CONCLUIDO',
          userId: user.uid,
          userName: user.profile.fullName,
          at: nowIso,
          motivo: `Sanção encerrada manualmente: ${input.motivoSaida.trim()}`
        }
      ],
      updatedAt: nowIso,
      version: (proc.version || 1) + 1
    };

    this.disciplinaryCases[idx] = updatedProc;
    this.inmates[inmIdx] = inmate;
    this.syncOfflineInmateDisciplinaryProjection(proc.furId);
    this.notify();
    return { success: true, message: 'Execução da sanção concluída.', processo: updatedProc };
  }

  recordIsolationHealthTaskOffline(
    user: PnapUser,
    taskId: string,
    input: {
      tipoAssistencia: 'AVALIACAO_MEDICA' | 'MEDICACAO' | 'AMBOS';
      medicacaoAdministrada?: string;
      observacaoClinica?: string;
    }
  ): { success: boolean; message: string; task?: IsolationHealthTask } {
    if (user.assignments.role !== 'HEALTH_SPECIALIST') {
      return { success: false, message: 'Apenas HEALTH_SPECIALIST regista assistência médica em isolamento.' };
    }
    const idx = this.isolationHealthTasks.findIndex((t) => t.taskId === taskId);
    if (idx < 0) return { success: false, message: 'Tarefa não encontrada.' };
    const existing = this.isolationHealthTasks[idx];
    const nowIso = new Date().toISOString();
    const updated: IsolationHealthTask = {
      ...existing,
      status: 'REALIZADA',
      profissionalUid: user.uid,
      profissionalNome: user.profile.fullName,
      assistenciaAt: nowIso,
      tipoAssistencia: input.tipoAssistencia,
      ...(input.medicacaoAdministrada?.trim()
        ? { medicacaoAdministrada: input.medicacaoAdministrada.trim().slice(0, 500) }
        : {}),
      ...(input.observacaoClinica?.trim()
        ? { observacaoClinica: input.observacaoClinica.trim().slice(0, 1500) }
        : {})
    };
    this.isolationHealthTasks[idx] = updated;
    this.notify();
    return { success: true, message: 'Assistência médica registada.', task: updated };
  }

  // --- ESCOLTA PARA SAÍDAS MÉDICAS & MÓDULO SAÚDE OPERACIONAL ---
  assignEscortExternalConductionOffline(
    user: PnapUser,
    conducaoId: string,
    input: {
      chefeEscoltaId: string;
      chefeEscoltaName: string;
      agentesEscoltaIds: string[];
      agentesEscoltaNames?: string[];
      viaturas: ExternalConductionVehicle[];
      armamentoEquipamento?: ExternalConductionEquipment;
      nivelRiscoEscolta?: EscortRiskLevel;
      dataHoraSaidaPrevista?: string;
      dataHoraRetornoPrevista?: string;
    }
  ): { success: boolean; message: string; conduction?: ExternalConductionRecord } {
    const idx = this.externalConductions.findIndex((c) => c.conducaoId === conducaoId);
    if (idx < 0) return { success: false, message: 'Condução externa não encontrada.' };
    const cond = this.externalConductions[idx];
    const perm = canAuthorizeExternalConduction(user, cond.provinceId, cond.establishmentId);
    if (!perm.allowed) return { success: false, message: perm.reason };
    if (cond.status !== 'RASCUNHO') {
      return {
        success: false,
        message: 'Apenas conduções em RASCUNHO aceitam atribuição de escolta e viatura.'
      };
    }
    if (!input.chefeEscoltaId?.trim() || !input.viaturas || input.viaturas.length === 0) {
      return { success: false, message: 'Informe o chefe da escolta e pelo menos uma viatura.' };
    }

    const nowIso = new Date().toISOString();
    const updated: ExternalConductionRecord = {
      ...cond,
      chefeEscoltaId: input.chefeEscoltaId.trim(),
      chefeEscoltaName: input.chefeEscoltaName?.trim() || input.chefeEscoltaId.trim(),
      agentesEscoltaIds: input.agentesEscoltaIds || [],
      agentesEscoltaNames:
        input.agentesEscoltaNames && input.agentesEscoltaNames.length > 0
          ? input.agentesEscoltaNames
          : input.agentesEscoltaIds || [],
      viaturas: input.viaturas.map((v) => ({
        matricula: v.matricula.trim().toUpperCase(),
        tipo: v.tipo.trim()
      })),
      ...(input.armamentoEquipamento ? { armamentoEquipamento: input.armamentoEquipamento } : {}),
      ...(input.nivelRiscoEscolta ? { nivelRiscoEscolta: input.nivelRiscoEscolta } : {}),
      ...(input.dataHoraSaidaPrevista ? { dataHoraSaidaPrevista: input.dataHoraSaidaPrevista } : {}),
      ...(input.dataHoraRetornoPrevista ? { dataHoraRetornoPrevista: input.dataHoraRetornoPrevista } : {}),
      updatedAt: nowIso,
      version: (cond.version || 1) + 1
    };

    this.externalConductions[idx] = updated;
    this.notify();
    return {
      success: true,
      message: `Escolta e viatura atribuídas à condução médica (${updated.destinoEntidade}).`,
      conduction: updated
    };
  }

  getHealthOperationalCountersOffline(
    user: PnapUser,
    provinceId?: ProvinceId
  ): HealthOperationalCounters {
    const raw = computeHealthOperationalCounters({
      user,
      requestedProvinceId: provinceId,
      inmates: this.inmates,
      triages: this.healthTriages,
      admissions: this.admissions,
      isolationTasks: this.isolationHealthTasks,
      conductions: this.externalConductions,
      exitRequests: this.healthExitRequests,
      atendimentos: this.healthConsultations
    });
    return sanitizeHealthCountersResponse(raw);
  }

  getHealthTriages(user: PnapUser, provinceId?: ProvinceId, furId?: string): TriagemEntradaSaude[] {
    if (user.assignments.role !== 'HEALTH_SPECIALIST') return [];
    const byAdm = new Map<string, TriagemEntradaSaude>();
    this.healthTriages.forEach((t) => byAdm.set(t.admissionId || t.id, t));
    this.admissions.forEach((adm) => {
      if (!byAdm.has(adm.admissionId) && adm.medicalTriage72h?.status === 'PENDENTE') {
        const inm = this.inmates.find((i) => i.inmateId === adm.inmateId);
        if (inm) {
          byAdm.set(adm.admissionId, buildAutoTriagemEntrada72h({ inmate: inm, admission: adm }));
        }
      }
    });
    return Array.from(byAdm.values())
      .filter(
        (t) =>
          (!furId || t.furId === furId) &&
          canUserScopeHealthRecord(user, t.provinceId, t.estabelecimentoId, provinceId)
      )
      .sort((a, b) => a.prazo72hAt.localeCompare(b.prazo72hAt));
  }

  getHealthConsultations(user: PnapUser, provinceId?: ProvinceId, furId?: string): AtendimentoClinico[] {
    if (user.assignments.role !== 'HEALTH_SPECIALIST') return [];
    return this.healthConsultations
      .filter(
        (a) =>
          (!furId || a.furId === furId) &&
          canUserScopeHealthRecord(user, a.provinceId, a.estabelecimentoId, provinceId)
      )
      .sort((a, b) => b.atendimentoAt.localeCompare(a.atendimentoAt));
  }

  getHealthPrescriptions(user: PnapUser, provinceId?: ProvinceId, furId?: string): Prescricao[] {
    if (user.assignments.role !== 'HEALTH_SPECIALIST') return [];
    return this.healthPrescriptions
      .filter(
        (p) =>
          (!furId || p.furId === furId) &&
          canUserScopeHealthRecord(user, p.provinceId, p.estabelecimentoId, provinceId)
      )
      .sort((a, b) => b.prescritoEm.localeCompare(a.prescritoEm));
  }

  getHealthExitRequests(user: PnapUser, provinceId?: ProvinceId, furId?: string): SolicitacaoSaidaMedica[] {
    if (user.assignments.role !== 'HEALTH_SPECIALIST') return [];
    return this.healthExitRequests
      .filter(
        (s) =>
          (!furId || s.furId === furId) &&
          canUserScopeHealthRecord(user, s.provinceId, s.estabelecimentoId, provinceId)
      )
      .sort((a, b) => b.solicitadoEm.localeCompare(a.solicitadoEm));
  }

  getPendingHealthDeaths(user: PnapUser, provinceId?: ProvinceId): ReleaseRecord[] {
    if (user.assignments.role !== 'HEALTH_SPECIALIST') return [];
    return this.releases.filter(
      (r) =>
        r.reason === 'OBITO' &&
        r.workflowStage === 'OBITO_ATESTADO_SAUDE_PENDENTE' &&
        canUserScopeHealthRecord(user, r.provinceId, r.establishmentId, provinceId)
    );
  }

  syncLiveHealthWorkspace(data: {
    triagens72h: TriagemEntradaSaude[];
    isolationTasks: IsolationHealthTask[];
    atendimentos: AtendimentoClinico[];
    prescricoes: Prescricao[];
    saidasMedicas: SolicitacaoSaidaMedica[];
    workFitnessEvaluations?: WorkFitnessEvaluationRecord[];
    priorityFollowUps?: PriorityClinicalFollowUp[];
    sanitaryInspections?: SanitaryInspectionRecord[];
    inmateClinicalSummaries?: HealthWorkspaceInmateSummary[];
  }): void {
    this.healthTriages = data.triagens72h;
    this.upsertIsolationHealthTasks(data.isolationTasks);
    this.healthConsultations = data.atendimentos;
    this.healthPrescriptions = data.prescricoes;
    this.healthExitRequests = data.saidasMedicas;
    if (data.workFitnessEvaluations) {
      this.workFitnessEvaluations = data.workFitnessEvaluations;
    }
    if (data.priorityFollowUps) {
      this.priorityFollowUps = data.priorityFollowUps;
    }
    if (data.sanitaryInspections) {
      this.sanitaryInspectionsCache = sanitizeSanitaryInspectionsList(data.sanitaryInspections);
    }
    if (data.inmateClinicalSummaries) {
      this.healthClinicalSummaries = data.inmateClinicalSummaries;
    }
    this.notify();
  }

  getHealthClinicalSummaries(user: PnapUser, provinceId?: ProvinceId): HealthWorkspaceInmateSummary[] {
    if (user.assignments.role !== 'HEALTH_SPECIALIST') return [];
    if (this.healthClinicalSummaries.length > 0) {
      return this.healthClinicalSummaries.filter((i) =>
        canUserScopeHealthRecord(user, i.provinceId, i.establishmentId, provinceId)
      );
    }
    return this.inmates
      .filter((i) => canUserScopeHealthRecord(user, i.provinceId, i.establishmentId, provinceId))
      .map((i) => ({
        inmateId: i.inmateId,
        matricula: i.profile.matricula,
        fullName: i.profile.fullName,
        gender: i.profile.gender,
        dateOfBirth: i.profile.dateOfBirth,
        provinceId: i.provinceId,
        establishmentId: i.establishmentId,
        currentStatus: i.currentStatus,
        ...(i.custodyState ? { custodyState: i.custodyState } : {}),
        ...(i.rehabilitation?.jobAssignment ? { jobAssignment: i.rehabilitation.jobAssignment } : {}),
        ...(i.admission?.admissionDate ? { admissionDate: i.admission.admissionDate } : {}),
        ...(i.healthAlerts ? { healthAlerts: i.healthAlerts } : {})
      }));
  }

  getWorkFitnessEvaluations(
    user: PnapUser,
    provinceId?: ProvinceId,
    furId?: string
  ): WorkFitnessEvaluationRecord[] {
    if (user.assignments.role !== 'HEALTH_SPECIALIST') return [];
    const fromRecords = Object.values(this.healthRecordsByInmate)
      .flat()
      .filter((r) => r.recordKind === 'WORK_FITNESS' && r.workFitnessData)
      .map((r) => r.workFitnessData!);
    const merged = new Map<string, WorkFitnessEvaluationRecord>();
    [...this.workFitnessEvaluations, ...fromRecords].forEach((ev) => merged.set(ev.id, ev));
    return Array.from(merged.values())
      .filter(
        (ev) =>
          (!furId || ev.furId === furId) &&
          canUserScopeHealthRecord(user, ev.provinceId, ev.establishmentId, provinceId)
      )
      .sort((a, b) => (b.evaluatedAt || b.recordedAt).localeCompare(a.evaluatedAt || a.recordedAt));
  }

  getWorkFitnessQueueOffline(user: PnapUser, provinceId?: ProvinceId): WorkFitnessQueueItem[] {
    if (user.assignments.role !== 'HEALTH_SPECIALIST') return [];
    const scopedInmates = this.inmates.filter((i) =>
      canUserScopeHealthRecord(user, i.provinceId, i.establishmentId, provinceId)
    );
    const scopedWorks = this.rehabWorks.filter((w) =>
      canUserScopeHealthRecord(user, w.provinceId, w.estabelecimentoId, provinceId)
    );
    const scopedPlans = this.rehabPlans.filter((p) =>
      canUserScopeHealthRecord(user, p.provinceId, p.estabelecimentoId, provinceId)
    );
    return computeWorkFitnessQueue({ inmates: scopedInmates, works: scopedWorks, plans: scopedPlans }).items;
  }

  upsertLiveWorkFitnessEvaluation(evaluation: WorkFitnessEvaluationRecord, healthRecord?: HealthRecord): void {
    const idx = this.workFitnessEvaluations.findIndex((e) => e.id === evaluation.id);
    if (idx >= 0) this.workFitnessEvaluations[idx] = evaluation;
    else this.workFitnessEvaluations.unshift(evaluation);
    if (healthRecord) {
      const existing = this.healthRecordsByInmate[evaluation.furId] || [];
      this.healthRecordsByInmate[evaluation.furId] = [
        healthRecord,
        ...existing.filter((r) => r.recordId !== healthRecord.recordId)
      ];
    }
    this.notify();
  }

  recordWorkFitnessEvaluationOffline(
    user: PnapUser,
    inmateId: string,
    input: {
      evaluatedAt: string;
      nextReviewAt: string;
      conclusion: WorkFitnessConclusion;
      functionalRestrictions?: string;
      pregnancyPuerperiumProtection?: boolean;
      clinicalJustification?: string;
      operationId?: string;
    }
  ): {
    success: boolean;
    message: string;
    evaluation?: WorkFitnessEvaluationRecord;
    healthRecord?: HealthRecord;
    inmate?: Inmate;
  } {
    if (user.assignments.role !== 'HEALTH_SPECIALIST') {
      return { success: false, message: 'Sigilo Clínico: Apenas HEALTH_SPECIALIST avalia aptidão laboral.' };
    }
    const inmate = this.inmates.find((i) => i.inmateId === inmateId);
    if (!inmate) return { success: false, message: 'FUR não encontrada.' };
    if (!canUserScopeHealthRecord(user, inmate.provinceId, inmate.establishmentId)) {
      return { success: false, message: 'Sem jurisdição sanitária nesta unidade prisional.' };
    }
    const validation = validateWorkFitnessPayload({
      ...input,
      inmateGender: inmate.profile.gender
    });
    if (!validation.valid) {
      return { success: false, message: validation.message || 'Avaliação de aptidão inválida.' };
    }

    const nowIso = new Date().toISOString();
    const recordId = `hrwf-${Date.now()}`;
    const evaluatedAt = input.evaluatedAt.trim().slice(0, 10);
    const nextReviewAt = input.nextReviewAt.trim().slice(0, 10);
    const cleanRestrictions = input.functionalRestrictions?.trim() || undefined;
    const cleanJustification = input.clinicalJustification?.trim() || undefined;
    const existingWf = (this.healthRecordsByInmate[inmateId] || []).filter(
      (r) => r.recordKind === 'WORK_FITNESS'
    );
    const historyCount = existingWf.length + 1;

    const evaluation: WorkFitnessEvaluationRecord = {
      id: recordId,
      furId: inmate.inmateId,
      matricula: inmate.profile.matricula,
      inmateName: inmate.profile.fullName,
      provinceId: inmate.provinceId,
      establishmentId: inmate.establishmentId,
      evaluatedAt,
      nextReviewAt,
      conclusion: input.conclusion,
      ...(cleanRestrictions ? { functionalRestrictions: cleanRestrictions } : {}),
      ...(input.pregnancyPuerperiumProtection ? { pregnancyPuerperiumProtection: true } : {}),
      ...(cleanJustification ? { clinicalJustification: cleanJustification } : {}),
      recordedByUid: user.uid,
      recordedByName: user.profile.fullName,
      recordedAt: nowIso,
      version: historyCount,
      ...(input.operationId ? { operationId: input.operationId } : {})
    };

    const healthRecord: HealthRecord = {
      recordId,
      recordKind: 'WORK_FITNESS',
      inmateId: inmate.inmateId,
      provinceId: inmate.provinceId,
      establishmentId: inmate.establishmentId,
      clinicalDiagnosis: `Aptidão Trabalho Prisional: ${input.conclusion}`,
      chronicDiseases: [],
      prescribedMedication: [],
      mentalHealthNotes: input.pregnancyPuerperiumProtection
        ? 'Proteção legal Art. 60.º Lei 8/08 aplicada em sigilo clínico'
        : 'Avaliação médico-laboral',
      clinicalObservations: cleanJustification || cleanRestrictions || 'Sem observações adicionais',
      triageOutcome: inmate.healthAlerts?.infectiousRisk ? 'ISOLAMENTO_SANITARIO' : 'APTO_COMUM',
      recordedByUid: user.uid,
      recordedByName: user.profile.fullName,
      recordedAt: nowIso,
      workFitnessData: evaluation
    };

    const projection: WorkFitnessProjection = {
      status: input.conclusion,
      ...(cleanRestrictions ? { functionalRestrictions: cleanRestrictions } : {}),
      evaluatedAt,
      nextReviewAt,
      evaluatedByRole: 'HEALTH_SPECIALIST',
      updatedAt: nowIso,
      historyCount
    };

    const prevAlerts = inmate.healthAlerts || {
      hasActiveAlerts: false,
      infectiousRisk: false,
      suicideRisk: false,
      mobilityRestricted: false,
      allergyFlags: [],
      dietFlags: []
    };
    const updatedInmate: Inmate = {
      ...inmate,
      healthAlerts: {
        ...prevAlerts,
        workFitness: projection
      },
      version: (inmate.version || 1) + 1,
      updatedAt: nowIso,
      updatedBy: user.profile.fullName
    };

    this.workFitnessEvaluations.unshift(evaluation);
    this.healthRecordsByInmate[inmateId] = [
      healthRecord,
      ...(this.healthRecordsByInmate[inmateId] || [])
    ];
    this.persistOfflineInmateUpdate(updatedInmate);
    this.notify();
    return {
      success: true,
      message: `Aptidão laboral (${input.conclusion}) registada para ${inmate.profile.fullName}.`,
      evaluation,
      healthRecord,
      inmate: updatedInmate
    };
  }

  getPriorityFollowUps(
    user: PnapUser,
    provinceId?: ProvinceId,
    furId?: string
  ): PriorityClinicalFollowUp[] {
    if (user.assignments.role !== 'HEALTH_SPECIALIST') return [];
    const fromRecords = Object.values(this.healthRecordsByInmate)
      .flat()
      .filter((r) => r.recordKind === 'PRIORITY_FOLLOWUP' && r.priorityFollowUpData)
      .map((r) => r.priorityFollowUpData!);
    const merged = new Map<string, PriorityClinicalFollowUp>();
    [...this.priorityFollowUps, ...fromRecords].forEach((pf) => merged.set(pf.id, pf));
    return Array.from(merged.values())
      .filter(
        (pf) =>
          (!furId || pf.furId === furId) &&
          canUserScopeHealthRecord(user, pf.provinceId, pf.establishmentId, provinceId)
      )
      .sort((a, b) => (b.updatedAt || b.recordedAt).localeCompare(a.updatedAt || a.recordedAt));
  }

  upsertLivePriorityFollowUp(followUp: PriorityClinicalFollowUp, healthRecord?: HealthRecord): void {
    const idx = this.priorityFollowUps.findIndex((p) => p.id === followUp.id);
    if (idx >= 0) this.priorityFollowUps[idx] = followUp;
    else this.priorityFollowUps.unshift(followUp);
    if (healthRecord) {
      const existing = this.healthRecordsByInmate[followUp.furId] || [];
      this.healthRecordsByInmate[followUp.furId] = [
        healthRecord,
        ...existing.filter((r) => r.recordId !== healthRecord.recordId)
      ];
    }
    this.notify();
  }

  upsertPriorityFollowUpOffline(
    user: PnapUser,
    inmateId: string,
    input: {
      followUpId?: string;
      category: PriorityFollowUpCategory;
      priority: PriorityFollowUpLevel;
      nextEvaluationAt: string;
      referral?: string;
      status?: PriorityFollowUpStatus;
      clinicalNotes?: string;
      operationId?: string;
    }
  ): {
    success: boolean;
    message: string;
    followUp?: PriorityClinicalFollowUp;
    healthRecord?: HealthRecord;
  } {
    if (user.assignments.role !== 'HEALTH_SPECIALIST') {
      return { success: false, message: 'Sigilo Clínico: Apenas HEALTH_SPECIALIST gere acompanhamento prioritário.' };
    }
    const inmate = this.inmates.find((i) => i.inmateId === inmateId);
    if (!inmate) return { success: false, message: 'FUR não encontrada.' };
    if (!canUserScopeHealthRecord(user, inmate.provinceId, inmate.establishmentId)) {
      return { success: false, message: 'Sem jurisdição sanitária nesta unidade prisional.' };
    }
    const validation = validatePriorityFollowUpPayload({
      ...input,
      inmateGender: inmate.profile.gender
    });
    if (!validation.valid) {
      return { success: false, message: validation.message || 'Dados inválidos.' };
    }

    const nowIso = new Date().toISOString();
    const id = input.followUpId?.trim() || `hrpf-${Date.now()}`;
    const existing = this.priorityFollowUps.find((p) => p.id === id);
    const status: PriorityFollowUpStatus = input.status || existing?.status || 'ATIVO';
    const nextEvaluationAt = input.nextEvaluationAt.trim().slice(0, 10);
    const referral = input.referral?.trim() || undefined;
    const clinicalNotes = input.clinicalNotes?.trim() || undefined;

    const historyEntry: PriorityClinicalFollowUpHistoryEntry = {
      at: nowIso,
      recordedByUid: user.uid,
      recordedByName: user.profile.fullName,
      priority: input.priority,
      status,
      nextEvaluationAt,
      ...(referral ? { referral } : {}),
      ...(clinicalNotes ? { clinicalNotes } : {})
    };

    const followUp: PriorityClinicalFollowUp = {
      id,
      furId: inmate.inmateId,
      matricula: inmate.profile.matricula,
      inmateName: inmate.profile.fullName,
      provinceId: inmate.provinceId,
      establishmentId: inmate.establishmentId,
      category: input.category,
      priority: input.priority,
      status,
      nextEvaluationAt,
      ...(referral ? { referral } : {}),
      ...(clinicalNotes ? { clinicalNotes } : {}),
      distinctFromExternalHospitalization: true,
      history: [historyEntry, ...(existing?.history || [])].slice(0, 40),
      recordedByUid: existing?.recordedByUid || user.uid,
      recordedByName: existing?.recordedByName || user.profile.fullName,
      recordedAt: existing?.recordedAt || nowIso,
      updatedAt: nowIso,
      version: (existing?.version || 0) + 1,
      ...(input.operationId ? { lastOperationId: input.operationId } : {}),
      processedOperationIds: buildBoundedOperationIds(existing?.processedOperationIds, input.operationId)
    };

    const healthRecord: HealthRecord = {
      recordId: id,
      recordKind: 'PRIORITY_FOLLOWUP',
      inmateId: inmate.inmateId,
      provinceId: inmate.provinceId,
      establishmentId: inmate.establishmentId,
      clinicalDiagnosis: `Acompanhamento Clínico Prioritário (${input.category})`,
      chronicDiseases: [],
      prescribedMedication: [],
      mentalHealthNotes:
        input.category === 'PSIQUIATRICO'
          ? 'Acompanhamento psiquiátrico interno (Dec. Exec. 225/19)'
          : `Grupo prioritário: ${input.category}`,
      clinicalObservations: clinicalNotes || referral || 'Seguimento clínico prioritário',
      triageOutcome: inmate.healthAlerts?.infectiousRisk ? 'ISOLAMENTO_SANITARIO' : 'APTO_COMUM',
      recordedByUid: user.uid,
      recordedByName: user.profile.fullName,
      recordedAt: nowIso,
      priorityFollowUpData: followUp
    };

    const pfIdx = this.priorityFollowUps.findIndex((p) => p.id === id);
    if (pfIdx >= 0) this.priorityFollowUps[pfIdx] = followUp;
    else this.priorityFollowUps.unshift(followUp);

    const hrList = this.healthRecordsByInmate[inmateId] || [];
    this.healthRecordsByInmate[inmateId] = [
      healthRecord,
      ...hrList.filter((r) => r.recordId !== id)
    ];
    this.notify();
    return {
      success: true,
      message: `Acompanhamento prioritário registado para ${inmate.profile.fullName}.`,
      followUp,
      healthRecord
    };
  }

  syncLiveSanitaryInspections(inspections: SanitaryInspectionRecord[]): void {
    this.sanitaryInspectionsCache = sanitizeSanitaryInspectionsList(inspections);
    this.notify();
  }

  upsertLiveSanitaryInspection(inspection: SanitaryInspectionRecord): void {
    const idx = this.sanitaryInspectionsCache.findIndex((i) => i.id === inspection.id);
    if (idx >= 0) this.sanitaryInspectionsCache[idx] = inspection;
    else this.sanitaryInspectionsCache.unshift(inspection);
    this.sanitaryInspectionsCache = sanitizeSanitaryInspectionsList(this.sanitaryInspectionsCache);
    this.notify();
  }

  getSanitaryInspections(user: PnapUser, provinceId?: ProvinceId): SanitaryInspectionRecord[] {
    const role = user.assignments.role;
    const allowedRoles = [
      'HEALTH_SPECIALIST',
      'ESTABLISHMENT_DIRECTOR',
      'PROVINCIAL_COMMAND',
      'CENTRAL_ADMIN',
      'AUDITOR_INSPECTOR'
    ];
    if (!allowedRoles.includes(role)) return [];
    const fromEstablishments = Object.values(this.establishments)
      .flat()
      .flatMap((e) => e.sanitaryInspections || []);
    const merged = new Map<string, SanitaryInspectionRecord>();
    [...fromEstablishments, ...this.sanitaryInspectionsCache].forEach((ins) => merged.set(ins.id, ins));
    return sanitizeSanitaryInspectionsList(
      Array.from(merged.values()).filter((ins) =>
        canUserScopeHealthRecord(user, ins.provinceId, ins.establishmentId, provinceId)
      )
    );
  }

  createSanitaryInspectionOffline(
    user: PnapUser,
    establishmentId: string,
    input: {
      inspectedAt: string;
      unitOrLocation: string;
      checklist: SanitaryInspectionChecklist;
      constatacoes: string;
      recomendacoesDiretor: string;
      medidasCorretivas: string;
      prazoCumprimento: string;
      status?: 'PENDENTE_RECOMENDACOES' | 'CONCLUIDA';
      operationId?: string;
    }
  ): { success: boolean; message: string; inspection?: SanitaryInspectionRecord } {
    if (user.assignments.role !== 'HEALTH_SPECIALIST') {
      return { success: false, message: 'Apenas HEALTH_SPECIALIST regista inspeções sanitárias.' };
    }
    const est = Object.values(this.establishments)
      .flat()
      .find((e) => e.establishmentId === establishmentId);
    const provinceId = est?.provinceId || (user.assignments.assignedProvinceId as ProvinceId);
    if (!canUserScopeHealthRecord(user, provinceId, establishmentId)) {
      return { success: false, message: 'Sem jurisdição sanitária nesta unidade.' };
    }
    const validation = validateSanitaryInspectionPayload(input);
    if (!validation.valid) {
      return { success: false, message: validation.message || 'Dados inválidos.' };
    }
    const nowIso = new Date().toISOString();
    const id = `saninsp-${Date.now()}`;
    const hasNonConforme = Object.values(input.checklist).some((e) => e.status !== 'CONFORME');
    const resolvedStatus: SanitaryInspectionRecord['status'] =
      input.status || (hasNonConforme ? 'PENDENTE_RECOMENDACOES' : 'CONCLUIDA');

    const inspection: SanitaryInspectionRecord = {
      id,
      reportNumber: `INSP-SAN-${nowIso.slice(0, 4)}-${String(Date.now()).slice(-5)}`,
      provinceId,
      establishmentId,
      establishmentName: est?.name || establishmentId,
      inspectedAt: input.inspectedAt.trim(),
      unitOrLocation: input.unitOrLocation.trim(),
      inspectorUid: user.uid,
      inspectorName: user.profile.fullName,
      checklist: input.checklist,
      constatacoes: input.constatacoes.trim(),
      recomendacoesDiretor: input.recomendacoesDiretor.trim(),
      medidasCorretivas: input.medidasCorretivas.trim(),
      prazoCumprimento: input.prazoCumprimento.trim().slice(0, 10),
      status: resolvedStatus,
      createdAt: nowIso,
      updatedAt: nowIso,
      version: 1,
      ...(input.operationId
        ? { operationId: input.operationId, processedOperationIds: [input.operationId] }
        : {})
    };

    if (est) {
      est.sanitaryInspections = [inspection, ...(est.sanitaryInspections || [])].slice(0, 200);
    }
    this.upsertLiveSanitaryInspection(inspection);
    return {
      success: true,
      message: `Inspeção sanitária ${inspection.reportNumber} registada (${resolvedStatus}).`,
      inspection
    };
  }

  updateSanitaryInspectionOffline(
    user: PnapUser,
    establishmentId: string,
    inspectionId: string,
    input: {
      status?: 'PENDENTE_RECOMENDACOES' | 'CONCLUIDA';
      medidasCorretivas?: string;
      recomendacoesDiretor?: string;
      prazoCumprimento?: string;
      directorResponseNote?: string;
      operationId?: string;
    }
  ): { success: boolean; message: string; inspection?: SanitaryInspectionRecord } {
    const existing = this.getSanitaryInspections(user).find(
      (i) => i.id === inspectionId && i.establishmentId === establishmentId
    );
    if (!existing) return { success: false, message: 'Inspeção sanitária não encontrada.' };
    const isClinician = user.assignments.role === 'HEALTH_SPECIALIST';
    const isDirector = user.assignments.role === 'ESTABLISHMENT_DIRECTOR';
    if (!isClinician && !isDirector) {
      return { success: false, message: 'Sem permissão para atualizar inspeção sanitária.' };
    }
    const nowIso = new Date().toISOString();
    const updated: SanitaryInspectionRecord = {
      ...existing,
      ...(isClinician && input.status
        ? {
            status: input.status,
            ...(input.status === 'CONCLUIDA'
              ? { concludedAt: nowIso, concludedByName: user.profile.fullName }
              : {})
          }
        : {}),
      ...(isClinician && input.medidasCorretivas?.trim()
        ? { medidasCorretivas: input.medidasCorretivas.trim() }
        : {}),
      ...(isClinician && input.recomendacoesDiretor?.trim()
        ? { recomendacoesDiretor: input.recomendacoesDiretor.trim() }
        : {}),
      ...(isClinician && input.prazoCumprimento?.trim()
        ? { prazoCumprimento: input.prazoCumprimento.trim().slice(0, 10) }
        : {}),
      ...(input.directorResponseNote?.trim()
        ? {
            directorResponseNote: input.directorResponseNote.trim(),
            directorRespondedAt: nowIso,
            directorRespondedByName: user.profile.fullName
          }
        : {}),
      updatedAt: nowIso,
      version: (existing.version || 1) + 1
    };
    const est = Object.values(this.establishments)
      .flat()
      .find((e) => e.establishmentId === establishmentId);
    if (est && Array.isArray(est.sanitaryInspections)) {
      est.sanitaryInspections = est.sanitaryInspections.map((item) =>
        item.id === inspectionId ? updated : item
      );
    }
    this.upsertLiveSanitaryInspection(updated);
    return { success: true, message: `Inspeção ${updated.reportNumber} atualizada.`, inspection: updated };
  }

  upsertLiveHealthTriage(triage: TriagemEntradaSaude): void {
    const idx = this.healthTriages.findIndex((t) => t.id === triage.id);
    if (idx >= 0) this.healthTriages[idx] = triage;
    else this.healthTriages.unshift(triage);
    this.notify();
  }

  upsertLiveHealthConsultation(atendimento: AtendimentoClinico, prescricoes: Prescricao[]): void {
    const idx = this.healthConsultations.findIndex((a) => a.id === atendimento.id);
    if (idx >= 0) this.healthConsultations[idx] = atendimento;
    else this.healthConsultations.unshift(atendimento);

    prescricoes.forEach((p) => {
      const pIdx = this.healthPrescriptions.findIndex((x) => x.id === p.id);
      if (pIdx >= 0) this.healthPrescriptions[pIdx] = p;
      else this.healthPrescriptions.unshift(p);
    });
    this.notify();
  }

  upsertLiveHealthPrescription(prescricao: Prescricao): void {
    const idx = this.healthPrescriptions.findIndex((p) => p.id === prescricao.id);
    if (idx >= 0) this.healthPrescriptions[idx] = prescricao;
    else this.healthPrescriptions.unshift(prescricao);
    this.notify();
  }

  upsertLiveHealthExitRequest(solicitacao: SolicitacaoSaidaMedica, conduction?: ExternalConductionRecord): void {
    const idx = this.healthExitRequests.findIndex((s) => s.id === solicitacao.id);
    if (idx >= 0) this.healthExitRequests[idx] = solicitacao;
    else this.healthExitRequests.unshift(solicitacao);
    if (conduction) {
      this.upsertLiveExternalConduction(conduction);
    }
    this.notify();
  }

  completeHealthTriage72hOffline(
    user: PnapUser,
    triageId: string,
    input: {
      furId?: string;
      admissionId?: string;
      sinaisVitais: TriagemEntradaSaude['sinaisVitais'];
      lesoesEntrada: TriagemEntradaSaude['lesoesEntrada'];
      doencasCronicas?: string[];
      doencasTransmissiveis?: string[];
      grupoSanguineo?: string;
      alertaContagio?: boolean;
      gestanteMes?: number;
      restricaoCela?: string;
      riscoSuicidio?: boolean;
      mobilidadeReduzida?: boolean;
      alergias?: string[];
      dietas?: string[];
      triageOutcome?: HealthRecord['triageOutcome'];
      observacoesClinicas?: string;
    }
  ): {
    success: boolean;
    message: string;
    triage?: TriagemEntradaSaude;
    inmate?: Inmate;
    healthRecord?: HealthRecord;
  } {
    if (user.assignments.role !== 'HEALTH_SPECIALIST') {
      return { success: false, message: 'Sigilo Clínico: Apenas HEALTH_SPECIALIST realiza triagem de entrada.' };
    }
    const existingTri = this.healthTriages.find((t) => t.id === triageId);
    const resolvedAdmId = existingTri?.admissionId || input.admissionId || (triageId.startsWith('tri-') ? triageId.slice(4) : '');
    const admIdx = resolvedAdmId ? this.admissions.findIndex((a) => a.admissionId === resolvedAdmId) : -1;
    const adm = admIdx >= 0 ? this.admissions[admIdx] : undefined;
    const resolvedFurId = existingTri?.furId || adm?.inmateId || input.furId;
    const inmate = resolvedFurId ? this.inmates.find((i) => i.inmateId === resolvedFurId) : undefined;
    if (!inmate) return { success: false, message: 'FUR associada à triagem não encontrada.' };
    if (!canUserScopeHealthRecord(user, inmate.provinceId, inmate.establishmentId)) {
      return { success: false, message: 'Sem jurisdição sanitária nesta unidade prisional.' };
    }

    const validation = validateTriagemEntradaPayload({
      sinaisVitais: input.sinaisVitais,
      lesoesEntrada: input.lesoesEntrada,
      gestanteMes: input.gestanteMes,
      inmateGender: inmate.profile.gender
    });
    if (!validation.valid) {
      return { success: false, message: validation.message || 'Dados de triagem inválidos.' };
    }

    const nowIso = new Date().toISOString();
    const chronic = (input.doencasCronicas || []).map((s) => s.trim()).filter(Boolean);
    const transmissible = (input.doencasTransmissiveis || []).map((s) => s.trim()).filter(Boolean);
    const allergies = (input.alergias || []).map((s) => s.trim()).filter(Boolean);
    const diets = (input.dietas || []).map((s) => s.trim()).filter(Boolean);
    const alertaContagio = Boolean(
      input.alertaContagio || transmissible.length > 0 || input.triageOutcome === 'ISOLAMENTO_SANITARIO'
    );
    const resolvedOutcome: HealthRecord['triageOutcome'] =
      input.triageOutcome || (alertaContagio ? 'ISOLAMENTO_SANITARIO' : 'APTO_COMUM');

    const baseTriage: TriagemEntradaSaude =
      existingTri ||
      (adm
        ? buildAutoTriagemEntrada72h({ inmate, admission: adm, nowIso })
        : {
            id: triageId,
            furId: inmate.inmateId,
            admissionId: resolvedAdmId || inmate.admission.admissionId,
            matricula: inmate.profile.matricula,
            inmateName: inmate.profile.fullName,
            provinceId: inmate.provinceId,
            estabelecimentoId: inmate.establishmentId,
            status: 'PENDENTE',
            geradaEm: nowIso,
            prazo72hAt: new Date(Date.now() + 72 * 3600000).toISOString(),
            sinaisVitais: {},
            lesoesEntrada: { possuiLesoes: false },
            doencasCronicas: [],
            doencasTransmissiveis: [],
            alertaContagio: false,
            updatedAt: nowIso
          });

    const updatedTriage: TriagemEntradaSaude = {
      ...baseTriage,
      status: 'CONCLUIDA',
      concluidaEm: nowIso,
      sinaisVitais: input.sinaisVitais || {},
      lesoesEntrada: {
        possuiLesoes: Boolean(input.lesoesEntrada?.possuiLesoes),
        ...(input.lesoesEntrada?.descricao?.trim() ? { descricao: input.lesoesEntrada.descricao.trim() } : {}),
        ...(input.lesoesEntrada?.autoClinicoRef?.trim()
          ? { autoClinicoRef: input.lesoesEntrada.autoClinicoRef.trim() }
          : {}),
        ...(input.lesoesEntrada?.autoFotograficoRef?.trim()
          ? { autoFotograficoRef: input.lesoesEntrada.autoFotograficoRef.trim() }
          : {}),
        ...(input.lesoesEntrada?.fotoUrl?.trim() ? { fotoUrl: input.lesoesEntrada.fotoUrl.trim() } : {})
      },
      doencasCronicas: chronic,
      doencasTransmissiveis: transmissible,
      ...(input.grupoSanguineo?.trim() ? { grupoSanguineo: input.grupoSanguineo.trim() } : {}),
      alertaContagio,
      ...(input.gestanteMes !== undefined ? { gestanteMes: Number(input.gestanteMes) || undefined } : {}),
      ...(input.restricaoCela?.trim() ? { restricaoCela: input.restricaoCela.trim() } : {}),
      riscoSuicidio: Boolean(input.riscoSuicidio),
      mobilidadeReduzida: Boolean(input.mobilidadeReduzida),
      alergias: allergies,
      dietas: diets,
      triageOutcome: resolvedOutcome,
      ...(input.observacoesClinicas?.trim() ? { observacoesClinicas: input.observacoesClinicas.trim() } : {}),
      profissionalUid: user.uid,
      profissionalNome: user.profile.fullName,
      updatedAt: nowIso
    };

    const hrId = `hr-${Date.now()}`;
    const healthRecord: HealthRecord = {
      recordId: hrId,
      inmateId: inmate.inmateId,
      provinceId: inmate.provinceId,
      establishmentId: inmate.establishmentId,
      ...(input.grupoSanguineo?.trim() ? { bloodType: input.grupoSanguineo.trim() } : {}),
      ...(input.sinaisVitais?.pressaoArterial?.trim() ? { bloodPressure: input.sinaisVitais.pressaoArterial.trim() } : {}),
      clinicalDiagnosis: [...transmissible, ...chronic].join(', ') || 'Triagem de Entrada (Art. 14.º NEP) concluída',
      chronicDiseases: chronic,
      prescribedMedication: [],
      mentalHealthNotes: input.riscoSuicidio ? 'Risco autoagressão sinalizado' : 'Sem alterações agudas',
      clinicalObservations:
        input.observacoesClinicas?.trim() ||
        (updatedTriage.lesoesEntrada.possuiLesoes
          ? `Lesões à entrada: ${updatedTriage.lesoesEntrada.descricao}`
          : 'Exame físico de entrada registado'),
      triageOutcome: resolvedOutcome,
      recordedByUid: user.uid,
      recordedByName: user.profile.fullName,
      recordedAt: nowIso
    };

    const updatedInmate = applyOperationalHealthFlagsToInmate(
      {
        ...inmate,
        health: {
          ...inmate.health,
          ...(input.grupoSanguineo?.trim() ? { bloodType: input.grupoSanguineo.trim() } : {}),
          allergies,
          lastMedicalCheckup: nowIso.slice(0, 10)
        },
        version: (inmate.version || 1) + 1,
        updatedAt: nowIso,
        updatedBy: user.profile.fullName
      },
      {
        alertaContagio,
        gestanteMes: input.gestanteMes,
        restricaoCela: input.restricaoCela,
        riscoSuicidio: Boolean(input.riscoSuicidio),
        mobilidadeReduzida: Boolean(input.mobilidadeReduzida),
        allergyFlags: allergies,
        dietFlags: diets,
        triageOutcome: resolvedOutcome,
        screeningCompleted: true
      },
      nowIso
    );

    const triIdx = this.healthTriages.findIndex((t) => t.id === updatedTriage.id);
    if (triIdx >= 0) this.healthTriages[triIdx] = updatedTriage;
    else this.healthTriages.unshift(updatedTriage);

    this.healthRecordsByInmate[inmate.inmateId] = [
      healthRecord,
      ...(this.healthRecordsByInmate[inmate.inmateId] || [])
    ];
    this.persistOfflineInmateUpdate(updatedInmate);

    if (admIdx >= 0 && adm) {
      const hasRestriction =
        alertaContagio ||
        resolvedOutcome !== 'APTO_COMUM' ||
        (input.gestanteMes !== undefined && input.gestanteMes >= 8) ||
        Boolean(input.restricaoCela?.trim());
      this.admissions[admIdx] = {
        ...adm,
        stage: adm.stage === 'HOMOLOGADO' ? 'HOMOLOGADO' : 'EXAME_MEDICO_CONCLUIDO',
        medicalTriage72h: {
          ...(adm.medicalTriage72h || { dueAt: updatedTriage.prazo72hAt }),
          status: hasRestriction ? 'RESTRICAO_CLINICA' : 'CONCLUIDO',
          completedAt: nowIso,
          ...(hasRestriction ? { isolationRequested: true } : {}),
          recordedByRole: 'HEALTH_SPECIALIST',
          recordedByName: user.profile.fullName
        }
      };
    }

    this.notify();
    return {
      success: true,
      message: `Triagem 72h concluída para ${inmate.profile.fullName} (${resolvedOutcome}).`,
      triage: updatedTriage,
      inmate: updatedInmate,
      healthRecord
    };
  }

  createHealthConsultationOffline(
    user: PnapUser,
    input: {
      furId: string;
      tipoAtendimento: TipoAtendimentoClinico;
      queixa: string;
      exameObjetivo: string;
      diagnostico: string;
      conduta?: string;
      alertaContagio?: boolean;
      gestanteMes?: number;
      restricaoCela?: string;
      regimeInternamento?: 'AMBULATORIO' | 'ENFERMARIA' | 'HOSPITAL_EXTERNO';
      prescricoes?: Array<{
        medicamento: string;
        dosagem: string;
        posologia: string;
        duracaoDias: number;
        viaAdministracao?: string;
      }>;
    }
  ): {
    success: boolean;
    message: string;
    atendimento?: AtendimentoClinico;
    prescricoes?: Prescricao[];
    healthRecord?: HealthRecord;
    inmate?: Inmate;
  } {
    if (user.assignments.role !== 'HEALTH_SPECIALIST') {
      return { success: false, message: 'Sigilo Clínico: Apenas HEALTH_SPECIALIST regista atendimentos clínicos.' };
    }
    if (!input.furId?.trim() || !input.queixa?.trim() || !input.exameObjetivo?.trim() || !input.diagnostico?.trim()) {
      return { success: false, message: 'Art. 120.º NEP: FUR, queixa, exame objetivo e diagnóstico são obrigatórios.' };
    }
    const inmate = this.inmates.find((i) => i.inmateId === input.furId.trim());
    if (!inmate) return { success: false, message: 'FUR não encontrada.' };
    if (!canUserScopeHealthRecord(user, inmate.provinceId, inmate.establishmentId)) {
      return { success: false, message: 'Sem jurisdição sanitária nesta unidade prisional.' };
    }
    if (this.resolveCustody(inmate) === 'FALECIDO') {
      return { success: false, message: 'Não é possível registar atendimento em FUR FALECIDO.' };
    }
    if (input.gestanteMes !== undefined && input.gestanteMes > 0 && inmate.profile.gender === 'M') {
      return { success: false, message: 'Sinalizador gestante aplicável apenas ao sexo feminino.' };
    }

    const nowIso = new Date().toISOString();
    const atendId = `atend-${Date.now()}`;
    const hrId = `hr-${Date.now()}`;
    const regime = input.regimeInternamento || (input.tipoAtendimento === 'ENFERMARIA' ? 'ENFERMARIA' : 'AMBULATORIO');
    const alertaContagio = Boolean(input.alertaContagio);

    const createdPrescs: Prescricao[] = (input.prescricoes || [])
      .filter((p) => p.medicamento?.trim() && p.dosagem?.trim() && p.posologia?.trim())
      .slice(0, 15)
      .map((p, idx) => ({
        id: `presc-${Date.now()}-${idx}`,
        atendimentoId: atendId,
        furId: inmate.inmateId,
        matricula: inmate.profile.matricula,
        inmateName: inmate.profile.fullName,
        provinceId: inmate.provinceId,
        estabelecimentoId: inmate.establishmentId,
        medicamento: p.medicamento.trim(),
        dosagem: p.dosagem.trim(),
        posologia: p.posologia.trim(),
        duracaoDias: Math.max(1, Math.min(180, Number(p.duracaoDias) || 5)),
        ...(p.viaAdministracao?.trim() ? { viaAdministracao: p.viaAdministracao.trim() } : {}),
        farmaciaEstado: 'PRESCRITA',
        prescritoEm: nowIso,
        prescritoPorUid: user.uid,
        prescritoPorNome: user.profile.fullName,
        updatedAt: nowIso
      }));

    const atendimento: AtendimentoClinico = {
      id: atendId,
      furId: inmate.inmateId,
      matricula: inmate.profile.matricula,
      inmateName: inmate.profile.fullName,
      provinceId: inmate.provinceId,
      estabelecimentoId: inmate.establishmentId,
      atendimentoAt: nowIso,
      tipoAtendimento: input.tipoAtendimento || 'CONSULTA_ROTINA',
      queixa: input.queixa.trim(),
      exameObjetivo: input.exameObjetivo.trim(),
      diagnostico: input.diagnostico.trim(),
      ...(input.conduta?.trim() ? { conduta: input.conduta.trim() } : {}),
      alertaContagio,
      ...(input.gestanteMes !== undefined ? { gestanteMes: Number(input.gestanteMes) || undefined } : {}),
      ...(input.restricaoCela?.trim() ? { restricaoCela: input.restricaoCela.trim() } : {}),
      regimeInternamento: regime,
      prescricaoIds: createdPrescs.map((p) => p.id),
      healthRecordId: hrId,
      profissionalUid: user.uid,
      profissionalNome: user.profile.fullName,
      immutable: true,
      createdAt: nowIso
    };

    const outcome: HealthRecord['triageOutcome'] = alertaContagio
      ? 'ISOLAMENTO_SANITARIO'
      : regime === 'HOSPITAL_EXTERNO'
      ? 'HOSPITAL_EXTERNO'
      : regime === 'ENFERMARIA'
      ? 'ENFERMARIA'
      : 'APTO_COMUM';

    const healthRecord: HealthRecord = {
      recordId: hrId,
      inmateId: inmate.inmateId,
      provinceId: inmate.provinceId,
      establishmentId: inmate.establishmentId,
      clinicalDiagnosis: input.diagnostico.trim(),
      chronicDiseases: [],
      prescribedMedication: createdPrescs.map((p) => `${p.medicamento} ${p.dosagem} (${p.posologia})`),
      mentalHealthNotes: input.tipoAtendimento,
      clinicalObservations: `Queixa: ${input.queixa.trim()} | Exame: ${input.exameObjetivo.trim()}${input.conduta?.trim() ? ` | Conduta: ${input.conduta.trim()}` : ''}`,
      triageOutcome: outcome,
      recordedByUid: user.uid,
      recordedByName: user.profile.fullName,
      recordedAt: nowIso
    };

    const updatedInmate = applyOperationalHealthFlagsToInmate(
      {
        ...inmate,
        health: { ...inmate.health, lastMedicalCheckup: nowIso.slice(0, 10) },
        version: (inmate.version || 1) + 1,
        updatedAt: nowIso,
        updatedBy: user.profile.fullName
      },
      {
        ...(input.alertaContagio !== undefined ? { alertaContagio } : {}),
        ...(input.gestanteMes !== undefined ? { gestanteMes: input.gestanteMes } : {}),
        ...(input.restricaoCela !== undefined ? { restricaoCela: input.restricaoCela } : {}),
        triageOutcome: outcome,
        hospitalExternoAtivo: regime === 'HOSPITAL_EXTERNO' ? true : undefined
      },
      nowIso
    );

    this.healthConsultations.unshift(atendimento);
    createdPrescs.forEach((p) => this.healthPrescriptions.unshift(p));
    this.healthRecordsByInmate[inmate.inmateId] = [
      healthRecord,
      ...(this.healthRecordsByInmate[inmate.inmateId] || [])
    ];
    this.persistOfflineInmateUpdate(updatedInmate);
    this.notify();

    return {
      success: true,
      message: `Atendimento clínico imutável registado (${createdPrescs.length} prescrição(ões)).`,
      atendimento,
      prescricoes: createdPrescs,
      healthRecord,
      inmate: updatedInmate
    };
  }

  dispensePrescriptionOffline(
    user: PnapUser,
    prescricaoId: string,
    input: {
      farmaciaEstado: 'DISPENSADA_PARCIAL' | 'DISPENSADA_TOTAL' | 'SUSPENSA';
      loteFarmacia?: string;
      quantidadeDispensada?: string;
    }
  ): { success: boolean; message: string; prescricao?: Prescricao } {
    if (user.assignments.role !== 'HEALTH_SPECIALIST') {
      return { success: false, message: 'Apenas HEALTH_SPECIALIST opera a farmácia do EP.' };
    }
    const idx = this.healthPrescriptions.findIndex((p) => p.id === prescricaoId);
    if (idx < 0) return { success: false, message: 'Prescrição não encontrada.' };
    const existing = this.healthPrescriptions[idx];
    const nowIso = new Date().toISOString();
    const updated: Prescricao = {
      ...existing,
      farmaciaEstado: input.farmaciaEstado,
      ...(input.loteFarmacia?.trim() ? { loteFarmacia: input.loteFarmacia.trim() } : {}),
      ...(input.quantidadeDispensada?.trim()
        ? { quantidadeDispensada: input.quantidadeDispensada.trim() }
        : {}),
      dispensadaEm: nowIso,
      dispensadaPorUid: user.uid,
      dispensadaPorNome: user.profile.fullName,
      updatedAt: nowIso
    };
    this.healthPrescriptions[idx] = updated;
    this.notify();
    return {
      success: true,
      message: `Prescrição atualizada (${updated.farmaciaEstado}).`,
      prescricao: updated
    };
  }

  createMedicalExitRequestOffline(
    user: PnapUser,
    input: {
      furId: string;
      tipoSolicitacao: TipoSolicitacaoSaidaMedica;
      urgencia: boolean;
      especialidade?: string;
      unidadeHospitalarDestino: string;
      justificativaClinica: string;
      guiaMedicaRef?: string;
      dataHoraSugerida?: string;
      retornoPrevisto?: string;
    }
  ): {
    success: boolean;
    message: string;
    solicitacao?: SolicitacaoSaidaMedica;
    conduction?: ExternalConductionRecord;
  } {
    if (user.assignments.role !== 'HEALTH_SPECIALIST') {
      return { success: false, message: 'Apenas HEALTH_SPECIALIST solicita saída médica externa.' };
    }
    if (!input.furId?.trim() || !input.unidadeHospitalarDestino?.trim() || !input.justificativaClinica?.trim()) {
      return {
        success: false,
        message: 'FUR, unidade hospitalar de destino e justificativa clínica são obrigatórios.'
      };
    }
    const inmate = this.inmates.find((i) => i.inmateId === input.furId.trim());
    if (!inmate) return { success: false, message: 'FUR não encontrada.' };
    if (!canUserScopeHealthRecord(user, inmate.provinceId, inmate.establishmentId)) {
      return { success: false, message: 'Sem jurisdição sanitária nesta unidade prisional.' };
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const urgencia = Boolean(input.urgencia);
    const depIso =
      input.dataHoraSugerida?.trim() ||
      new Date(nowMs + (urgencia ? 1 : 26) * 3600000).toISOString().slice(0, 16);
    const retIso =
      input.retornoPrevisto?.trim() ||
      new Date(
        Date.parse(depIso) + (input.tipoSolicitacao === 'INTERNAMENTO_HOSPITALAR' ? 48 : 5) * 3600000
      )
        .toISOString()
        .slice(0, 16);
    const guiaRef =
      input.guiaMedicaRef?.trim() ||
      (!urgencia ? `GM-SAUDE-${nowIso.slice(0, 4)}-${String(nowMs).slice(-5)}` : undefined);

    const validation = validateExternalConductionSubmission({
      inmates: [inmate],
      existingConductions: this.externalConductions,
      input: {
        tipo: 'SAUDE_EXTERNA',
        urgencia,
        medicalPostAttestedBy: user.profile.fullName,
        destinoEntidade: input.unidadeHospitalarDestino.trim(),
        documentoRequisitorioRef: guiaRef,
        dataHoraSaidaPrevista: depIso,
        dataHoraRetornoPrevista: retIso,
        nivelRiscoEscolta: urgencia ? 'ALTO_DESP' : 'MEDIO',
        chefeEscoltaId: 'AGUARDA_ESCALA_SEGURANCA',
        agentesEscoltaIds: [],
        viaturas: [{ matricula: 'A DESIGNAR', tipo: 'Ambulância / Viatura PNAP' }]
      },
      nowIso
    });
    if (!validation.valid) {
      return { success: false, message: validation.blockedReasons.join(' ') };
    }

    const reqId = `medexit-${nowMs}`;
    const conducaoId = `cond-${nowMs}`;

    const solicitacao: SolicitacaoSaidaMedica = {
      id: reqId,
      furId: inmate.inmateId,
      matricula: inmate.profile.matricula,
      inmateName: inmate.profile.fullName,
      provinceId: inmate.provinceId,
      estabelecimentoId: inmate.establishmentId,
      tipoSolicitacao: input.tipoSolicitacao || 'CONSULTA_ESPECIALIZADA',
      urgencia,
      ...(input.especialidade?.trim() ? { especialidade: input.especialidade.trim() } : {}),
      unidadeHospitalarDestino: input.unidadeHospitalarDestino.trim(),
      justificativaClinica: input.justificativaClinica.trim(),
      ...(guiaRef ? { guiaMedicaRef: guiaRef } : {}),
      dataHoraSugerida: depIso,
      retornoPrevisto: retIso,
      estado: 'PENDENTE_ESCOLTA',
      conducaoId,
      solicitadoEm: nowIso,
      solicitadoPorUid: user.uid,
      solicitadoPorNome: user.profile.fullName,
      updatedAt: nowIso
    };

    const furSnapshot = buildConductionFurSnapshot(inmate);
    const conduction: ExternalConductionRecord = {
      conducaoId,
      furId: inmate.inmateId,
      furIds: [inmate.inmateId],
      fursSummary: [furSnapshot],
      internamentoId: furSnapshot.internamentoId,
      internamentoIds: { [inmate.inmateId]: furSnapshot.internamentoId },
      provinceId: inmate.provinceId,
      establishmentId: inmate.establishmentId,
      tipo: 'SAUDE_EXTERNA',
      urgencia,
      solicitacaoSaidaMedicaId: reqId,
      medicalPostAttestedBy: user.profile.fullName,
      medicalPostAttestedAt: nowIso,
      destinoEntidade: input.unidadeHospitalarDestino.trim(),
      ...(guiaRef ? { documentoRequisitorioRef: guiaRef } : {}),
      dataHoraSaidaPrevista: depIso,
      dataHoraRetornoPrevista: retIso,
      nivelRiscoEscolta: urgencia ? 'ALTO_DESP' : 'MEDIO',
      despAcionada: false,
      chefeEscoltaId: 'AGUARDA_ESCALA_SEGURANCA',
      chefeEscoltaName: 'Ordem Interna · A designar',
      agentesEscoltaIds: [],
      agentesEscoltaNames: ['A designar pela Ordem Interna / Segurança'],
      viaturas: [{ matricula: 'A DESIGNAR', tipo: 'Ambulância / Viatura PNAP' }],
      armamentoEquipamento: {
        armas: 'Regulamentar de Serviço',
        algemas: 1,
        radios: 'Canal Operacional PNAP'
      },
      ...(validation.alerts.length > 0 ? { escortAlerts: validation.alerts } : {}),
      status: 'RASCUNHO',
      createdAt: nowIso,
      createdByUid: user.uid,
      createdByName: user.profile.fullName,
      updatedAt: nowIso,
      version: 1
    };

    this.healthExitRequests.unshift(solicitacao);
    this.externalConductions.unshift(conduction);
    this.notify();

    return {
      success: true,
      message: `Pedido médico encaminhado para Movimentação -> Conduções Externas (${conducaoId}).`,
      solicitacao,
      conduction
    };
  }

  registerHealthDeathCertificateOffline(
    user: PnapUser,
    input: {
      furId: string;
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
      notes?: string;
    }
  ): { success: boolean; message: string; record?: ReleaseRecord } {
    if (user.assignments.role !== 'HEALTH_SPECIALIST') {
      return { success: false, message: 'Apenas HEALTH_SPECIALIST emite certidão médica de óbito.' };
    }
    const pendingRel = this.releases.find(
      (r) =>
        r.inmateId === input.furId &&
        r.reason === 'OBITO' &&
        r.workflowStage === 'OBITO_ATESTADO_SAUDE_PENDENTE'
    );
    if (pendingRel) {
      return this.attestDeathMedicalOffline(user, pendingRel.releaseId, input);
    }
    return this.registerInmateExit(user, {
      inmateId: input.furId,
      modality: 'OBITO',
      workflowMode: 'NEP_SPLIT',
      documentNumber: input.deathCertificateNumber,
      authorityOrDetail: input.attestingDoctorName || user.profile.fullName,
      exitDate: (input.deathDateTime || new Date().toISOString()).slice(0, 10),
      notes: input.notes || 'Certidão médica de óbito emitida pelo Posto Médico do EP',
      deathData: {
        apparentCause: input.apparentCause,
        deathDateTime: input.deathDateTime,
        deathLocationType: input.deathLocationType,
        deathLocationDetail: input.deathLocationDetail,
        attestingDoctorName: input.attestingDoctorName || user.profile.fullName,
        attestingDoctorOrderNumber: input.attestingDoctorOrderNumber,
        healthUnitName: input.healthUnitName || 'Posto Médico do EP',
        deathCertificateNumber: input.deathCertificateNumber,
        prolongedHospitalNaturalDeathConfirmed: input.prolongedHospitalNaturalDeathConfirmed,
        autopsyDispatchedRef: input.autopsyDispatchedRef
      }
    });
  }

  // --- MÓDULO REABILITAÇÃO INTEGRADO NA FUR (LEI N.º 8/08 ART. 59.º–73.º & DEC. EXEC. 272/16 ART. 16.º–21.º) ---

  syncLiveRehabWorkspace(data: {
    plans: PlanoIndividualReabilitacao[];
    educations: MatriculaEnsinoFormacao[];
    works: RegistoTrabalhoOficina[];
    opinions: ParecerReabilitacao[];
  }) {
    this.rehabPlans = data.plans;
    this.rehabEducations = data.educations;
    this.rehabWorks = data.works;
    this.rehabOpinions = data.opinions;
    this.notify();
  }

  getRehabRecordsForFur(furId: string, internamentoId?: string): {
    plans: PlanoIndividualReabilitacao[];
    educations: MatriculaEnsinoFormacao[];
    works: RegistoTrabalhoOficina[];
    opinions: ParecerReabilitacao[];
  } {
    const matchCycle = (item: { furId: string; internamentoId: string }) =>
      item.furId === furId && (!internamentoId || item.internamentoId === internamentoId);
    return {
      plans: this.rehabPlans.filter(matchCycle),
      educations: this.rehabEducations.filter(matchCycle),
      works: this.rehabWorks.filter(matchCycle),
      opinions: this.rehabOpinions
        .filter(matchCycle)
        .sort((a, b) => b.dataParecer.localeCompare(a.dataParecer))
    };
  }

  getRehabilitationWorkspaceOffline(
    user: PnapUser,
    requestedProvinceId?: ProvinceId
  ): {
    plans: PlanoIndividualReabilitacao[];
    educations: MatriculaEnsinoFormacao[];
    works: RegistoTrabalhoOficina[];
    opinions: ParecerReabilitacao[];
    kpis: RehabilitationWorkspaceKpis;
  } {
    if (user.assignments.role === 'HEALTH_SPECIALIST') {
      return {
        plans: [],
        educations: [],
        works: [],
        opinions: [],
        kpis: { emObservacao: 0, semPlanoIndividual: 0, emEnsinoFormacao: 0, emTrabalhoOficinas: 0 }
      };
    }

    const plans = this.rehabPlans.filter((p) =>
      canUserScopeRehab(user, p.provinceId, p.estabelecimentoId, requestedProvinceId)
    );
    const educations = this.rehabEducations.filter((e) =>
      canUserScopeRehab(user, e.provinceId, e.estabelecimentoId, requestedProvinceId)
    );
    const works = this.rehabWorks.filter((w) =>
      canUserScopeRehab(user, w.provinceId, w.estabelecimentoId, requestedProvinceId)
    );
    const opinions = this.rehabOpinions.filter((o) =>
      canUserScopeRehab(user, o.provinceId, o.estabelecimentoId, requestedProvinceId)
    );
    const inmates = this.inmates.filter((i) =>
      canUserScopeRehab(user, i.provinceId, i.establishmentId, requestedProvinceId)
    );
    const admissions = this.admissions.filter((a) =>
      canUserScopeRehab(user, a.provinceId, a.establishmentId, requestedProvinceId)
    );

    return {
      plans,
      educations,
      works,
      opinions,
      kpis: computeRehabWorkspaceKpis({ inmates, admissions, plans, educations, works })
    };
  }

  proposeObservationExtensionOffline(
    user: PnapUser,
    admissionId: string,
    input: {
      diasAdicionais: number;
      motivo: string;
      propostaDocRef?: string;
      operationId?: string;
      expectedVersion?: number;
    }
  ): { success: boolean; message: string; admission?: AdmissionRecord; inmate?: Inmate; conflict?: boolean } {
    const dlpCheck = validateOperationalTextFields([
      { label: 'operationId', value: input.operationId, maxLength: OPERATIONAL_TEXT_LIMITS.OPERATION_ID_MAX, skipDlp: true },
      { label: 'propostaDocRef', value: input.propostaDocRef, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
      { label: 'motivo', value: input.motivo, maxLength: OPERATIONAL_TEXT_LIMITS.NOTES_MAX }
    ]);
    if (!dlpCheck.ok) {
      return { success: false, message: dlpCheck.message };
    }

    const idx = this.admissions.findIndex((a) => a.admissionId === admissionId);
    if (idx < 0) return { success: false, message: 'Internamento não encontrado.' };
    const adm = this.admissions[idx];
    const perm = canProposeObservationExtension(user, adm.provinceId, adm.establishmentId);
    if (!perm.allowed) return { success: false, message: perm.reason };
    const inmate = this.inmates.find((i) => i.inmateId === adm.inmateId);
    if (!inmate) return { success: false, message: 'FUR associada não encontrada.' };

    if (input.operationId && adm.observationConclusionAct?.lastOperationId === input.operationId) {
      return { success: true, message: 'Proposta já processada (idempotente).', admission: adm, inmate };
    }
    if (input.expectedVersion !== undefined && (inmate.version || 1) !== input.expectedVersion) {
      return {
        success: false,
        conflict: true,
        message: `Conflito de versão na FUR (esperada v${input.expectedVersion}, atual v${inmate.version || 1}).`
      };
    }
    if (adm.observationConclusionAct?.status === 'CONCLUIDA') {
      return { success: false, message: 'Observação já concluída.' };
    }
    const dias = Math.max(1, Math.min(30, Math.floor(Number(input.diasAdicionais) || 0)));
    if (!input.motivo?.trim()) {
      return { success: false, message: 'Fundamente a proposta de prorrogação.' };
    }

    const nowIso = new Date().toISOString();
    const existingAct = adm.observationConclusionAct;
    const baseDue = existingAct?.effectiveDueAt || existingAct?.dueAt30Days || computeSlaDaysDeadline(adm.timestamp, 30);
    const novoPrazoAt = computeSlaDaysDeadline(baseDue, dias);

    const updatedAdm: AdmissionRecord = {
      ...adm,
      observationConclusionAct: {
        ...(existingAct || { status: 'PENDENTE', dueAt30Days: computeSlaDaysDeadline(adm.timestamp, 30) }),
        startedAtReception: existingAct?.startedAtReception || adm.triageStartedAt || adm.timestamp,
        prorrogacao: {
          estado: 'PENDENTE_AUTORIZACAO_SP',
          diasAdicionais: dias,
          motivo: input.motivo.trim(),
          novoPrazoAt,
          propostoEm: nowIso,
          propostoPorUid: user.uid,
          propostoPorNome: user.profile.fullName,
          ...(input.propostaDocRef?.trim() ? { propostaDocRef: input.propostaDocRef.trim() } : {})
        },
        version: (existingAct?.version || 0) + 1,
        ...(input.operationId ? { lastOperationId: input.operationId } : {})
      }
    };
    inmate.version = (inmate.version || 1) + 1;
    inmate.updatedAt = nowIso;
    inmate.updatedBy = user.profile.fullName;
    this.admissions[idx] = updatedAdm;
    this.notify();
    return {
      success: true,
      message: `Prorrogação de ${dias} dia(s) proposta ao Diretor Local SP.`,
      admission: updatedAdm,
      inmate
    };
  }

  authorizeObservationExtensionOffline(
    user: PnapUser,
    admissionId: string,
    input: {
      aprovar: boolean;
      despachoSpRef?: string;
      decisaoNotas?: string;
      operationId?: string;
      expectedVersion?: number;
    }
  ): { success: boolean; message: string; admission?: AdmissionRecord; inmate?: Inmate; conflict?: boolean } {
    const dlpCheck = validateOperationalTextFields([
      { label: 'operationId', value: input.operationId, maxLength: OPERATIONAL_TEXT_LIMITS.OPERATION_ID_MAX, skipDlp: true },
      { label: 'despachoSpRef', value: input.despachoSpRef, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
      { label: 'decisaoNotas', value: input.decisaoNotas, maxLength: OPERATIONAL_TEXT_LIMITS.NOTES_MAX }
    ]);
    if (!dlpCheck.ok) {
      return { success: false, message: dlpCheck.message };
    }

    const idx = this.admissions.findIndex((a) => a.admissionId === admissionId);
    if (idx < 0) return { success: false, message: 'Internamento não encontrado.' };
    const adm = this.admissions[idx];
    const perm = canAuthorizeObservationExtension(user, adm.provinceId);
    if (!perm.allowed) return { success: false, message: perm.reason };
    const inmate = this.inmates.find((i) => i.inmateId === adm.inmateId);
    if (!inmate) return { success: false, message: 'FUR associada não encontrada.' };

    if (input.operationId && adm.observationConclusionAct?.lastOperationId === input.operationId) {
      return { success: true, message: 'Decisão já processada (idempotente).', admission: adm, inmate };
    }
    if (input.expectedVersion !== undefined && (inmate.version || 1) !== input.expectedVersion) {
      return {
        success: false,
        conflict: true,
        message: `Conflito de versão na FUR (esperada v${input.expectedVersion}, atual v${inmate.version || 1}).`
      };
    }

    const ext = adm.observationConclusionAct?.prorrogacao;
    if (!ext || ext.estado !== 'PENDENTE_AUTORIZACAO_SP') {
      return { success: false, message: 'Não existe proposta pendente de prorrogação para autorizar.' };
    }

    const nowIso = new Date().toISOString();
    const approved = Boolean(input.aprovar);
    const updatedAdm: AdmissionRecord = {
      ...adm,
      observationConclusionAct: {
        ...adm.observationConclusionAct!,
        status: approved ? 'PRORROGADA' : 'PENDENTE',
        effectiveDueAt: approved ? ext.novoPrazoAt : adm.observationConclusionAct!.dueAt30Days,
        prorrogacao: {
          ...ext,
          estado: approved ? 'AUTORIZADA' : 'REJEITADA',
          autorizadoEm: nowIso,
          autorizadoPorUid: user.uid,
          autorizadoPorNome: user.profile.fullName,
          ...(input.despachoSpRef?.trim() ? { despachoSpRef: input.despachoSpRef.trim() } : {}),
          ...(input.decisaoNotas?.trim() ? { decisaoNotas: input.decisaoNotas.trim() } : {})
        },
        version: (adm.observationConclusionAct?.version || 0) + 1,
        ...(input.operationId ? { lastOperationId: input.operationId } : {})
      }
    };
    inmate.version = (inmate.version || 1) + 1;
    inmate.updatedAt = nowIso;
    inmate.updatedBy = user.profile.fullName;
    this.admissions[idx] = updatedAdm;
    this.notify();
    return {
      success: true,
      message: approved
        ? `Prorrogação (${ext.diasAdicionais}d) homologada pelo Diretor Local SP.`
        : 'Prorrogação rejeitada pelo Diretor Local SP.',
      admission: updatedAdm,
      inmate
    };
  }

  upsertRehabPlanOffline(
    user: PnapUser,
    input: {
      planId?: string;
      furId: string;
      internamentoId?: string;
      estado?: 'RASCUNHO' | 'ATIVO' | 'REVISAO' | 'CONCLUIDO';
      regimeProposto: PrisonRegime;
      trabalho: string;
      formacao: string;
      escolaridade: string;
      atividadesFormativas: string;
      temposLivres: string;
      necessidadesEspeciais?: string;
      medidasFlexibilidade?: string;
      assinaturaOuDigitalRecluso: boolean;
      responsaveisTecnicos?: string[];
      proximaRevisaoAt?: string;
      motivoAlteracao?: string;
      operationId?: string;
      expectedVersion?: number;
    }
  ): {
    success: boolean;
    message: string;
    plan?: PlanoIndividualReabilitacao;
    inmate?: Inmate;
    idempotentReplay?: boolean;
    conflict?: boolean;
  } {
    const dlpCheck = validateOperationalTextFields([
      { label: 'operationId', value: input.operationId, maxLength: OPERATIONAL_TEXT_LIMITS.OPERATION_ID_MAX, skipDlp: true },
      { label: 'trabalho', value: input.trabalho, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
      { label: 'escolaridade', value: input.escolaridade, maxLength: OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX },
      { label: 'formacao', value: input.formacao, maxLength: OPERATIONAL_TEXT_LIMITS.NOTES_MAX },
      { label: 'atividadesFormativas', value: input.atividadesFormativas, maxLength: OPERATIONAL_TEXT_LIMITS.NOTES_MAX },
      { label: 'temposLivres', value: input.temposLivres, maxLength: OPERATIONAL_TEXT_LIMITS.NOTES_MAX },
      { label: 'necessidadesEspeciais', value: input.necessidadesEspeciais, maxLength: OPERATIONAL_TEXT_LIMITS.NOTES_MAX },
      { label: 'medidasFlexibilidade', value: input.medidasFlexibilidade, maxLength: OPERATIONAL_TEXT_LIMITS.NOTES_MAX },
      { label: 'motivoAlteracao', value: input.motivoAlteracao, maxLength: OPERATIONAL_TEXT_LIMITS.NOTES_MAX }
    ]);
    if (!dlpCheck.ok) {
      return { success: false, message: dlpCheck.message };
    }

    const inmate = this.inmates.find((i) => i.inmateId === input.furId);
    if (!inmate) return { success: false, message: 'FUR não encontrada.' };
    const perm = canManageRehabPlan(user, inmate.provinceId, inmate.establishmentId);
    if (!perm.allowed) return { success: false, message: perm.reason };

    const internamentoId = input.internamentoId?.trim() || inmate.admission?.admissionId || `adm-${inmate.inmateId}`;
    const existingIdx = input.planId
      ? this.rehabPlans.findIndex((p) => p.id === input.planId)
      : this.rehabPlans.findIndex((p) => p.furId === inmate.inmateId && p.internamentoId === internamentoId);
    const existing = existingIdx >= 0 ? this.rehabPlans[existingIdx] : undefined;

    if (
      input.operationId &&
      existing &&
      (existing.lastOperationId === input.operationId || existing.processedOperationIds?.includes(input.operationId))
    ) {
      return {
        success: true,
        message: 'Plano já registado (operação idempotente).',
        plan: existing,
        inmate,
        idempotentReplay: true
      };
    }
    if (existing && input.expectedVersion !== undefined && existing.version !== input.expectedVersion) {
      return {
        success: false,
        conflict: true,
        message: `Conflito de concorrência no Plano Individual (esperada v${input.expectedVersion}, atual v${existing.version}).`
      };
    }

    const nowIso = new Date().toISOString();
    const admIdx = this.admissions.findIndex((a) => a.admissionId === internamentoId);
    const adm = admIdx >= 0 ? this.admissions[admIdx] : undefined;
    const tipo = existing?.tipo || resolvePlanKindForInmate(inmate);
    const estado = input.estado || (existing ? 'REVISAO' : 'ATIVO');
    const planId = existing?.id || `pir-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const planNumber = existing?.planNumber || adm?.individualPlan?.planNumber || generateIndividualPlanNumber(inmate.provinceId);
    const nextPlanVersion = (existing?.version || 0) + 1;
    const responsaveis = Array.from(
      new Set([...(input.responsaveisTecnicos || []), user.profile.fullName].map((s) => s.trim()).filter(Boolean))
    );
    const datasRevisao = Array.from(new Set([...(existing?.datasRevisao || []), nowIso.split('T')[0]]));

    const versaoEntry: PlanoIndividualVersao = {
      versaoNumero: nextPlanVersion,
      estado,
      regimeProposto: input.regimeProposto || existing?.regimeProposto || 'FECHADO',
      trabalho: input.trabalho?.trim() || existing?.trabalho || 'Oficina geral do EP',
      formacao: input.formacao?.trim() || existing?.formacao || 'Formação cívica e laboral',
      escolaridade: input.escolaridade?.trim() || existing?.escolaridade || inmate.rehabilitation.educationLevel || 'Ensino Geral',
      atividadesFormativas: input.atividadesFormativas?.trim() || existing?.atividadesFormativas || 'Desporto, leitura e formação',
      temposLivres: input.temposLivres?.trim() || existing?.temposLivres || 'Leitura e atividade cultural',
      ...(input.necessidadesEspeciais?.trim() ? { necessidadesEspeciais: input.necessidadesEspeciais.trim() } : {}),
      ...(input.medidasFlexibilidade?.trim() ? { medidasFlexibilidade: input.medidasFlexibilidade.trim() } : {}),
      assinaturaOuDigitalRecluso: Boolean(input.assinaturaOuDigitalRecluso),
      responsaveisTecnicos: responsaveis,
      datasRevisao,
      ...(input.motivoAlteracao?.trim() ? { motivoAlteracao: input.motivoAlteracao.trim() } : {}),
      registadoAt: nowIso,
      registadoPorUid: user.uid,
      registadoPorNome: user.profile.fullName
    };

    const plan: PlanoIndividualReabilitacao = {
      id: planId,
      planNumber,
      furId: inmate.inmateId,
      internamentoId,
      matricula: inmate.profile.matricula,
      inmateName: inmate.profile.fullName,
      provinceId: inmate.provinceId,
      estabelecimentoId: inmate.establishmentId,
      tipo,
      estado,
      regimeProposto: versaoEntry.regimeProposto,
      trabalho: versaoEntry.trabalho,
      formacao: versaoEntry.formacao,
      escolaridade: versaoEntry.escolaridade,
      atividadesFormativas: versaoEntry.atividadesFormativas,
      temposLivres: versaoEntry.temposLivres,
      ...(versaoEntry.necessidadesEspeciais ? { necessidadesEspeciais: versaoEntry.necessidadesEspeciais } : {}),
      ...(versaoEntry.medidasFlexibilidade ? { medidasFlexibilidade: versaoEntry.medidasFlexibilidade } : {}),
      assinaturaOuDigitalRecluso: versaoEntry.assinaturaOuDigitalRecluso,
      responsaveisTecnicos: responsaveis,
      datasRevisao,
      ...(input.proximaRevisaoAt?.trim() ? { proximaRevisaoAt: input.proximaRevisaoAt.trim() } : existing?.proximaRevisaoAt ? { proximaRevisaoAt: existing.proximaRevisaoAt } : {}),
      versoes: [...(existing?.versoes || []), versaoEntry],
      version: nextPlanVersion,
      ...(input.operationId ? { lastOperationId: input.operationId } : {}),
      processedOperationIds: buildBoundedOperationIds(existing?.processedOperationIds, input.operationId),
      criadoEm: existing?.criadoEm || nowIso,
      criadoPorUid: existing?.criadoPorUid || user.uid,
      criadoPorNome: existing?.criadoPorNome || user.profile.fullName,
      updatedAt: nowIso
    };

    if (existingIdx >= 0) {
      this.rehabPlans[existingIdx] = plan;
    } else {
      this.rehabPlans.unshift(plan);
    }

    if (admIdx >= 0 && adm) {
      this.admissions[admIdx] = {
        ...adm,
        individualPlan: {
          planType: tipo === 'PIA' ? 'ACOMPANHAMENTO_DETIDO' : 'REABILITACAO_CONDENADO',
          planKind: tipo,
          status: estado,
          planNumber,
          recommendedRegime: plan.regimeProposto,
          workshopOrWork: plan.trabalho,
          mandatorySchoolingRequired: adm.individualPlan?.mandatorySchoolingRequired ?? false,
          schoolingGradeOrCourse: plan.escolaridade,
          trainingActivities: plan.formacao,
          leisureOccupation: plan.temposLivres,
          ...(plan.necessidadesEspeciais ? { necessidadesEspeciais: plan.necessidadesEspeciais } : {}),
          ...(plan.medidasFlexibilidade ? { medidasFlexibilidade: plan.medidasFlexibilidade } : {}),
          inmateSignedOrFingerprint: plan.assinaturaOuDigitalRecluso,
          createdAt: adm.individualPlan?.createdAt || nowIso,
          createdByUid: adm.individualPlan?.createdByUid || user.uid,
          createdByName: adm.individualPlan?.createdByName || user.profile.fullName,
          createdByRole: adm.individualPlan?.createdByRole || user.assignments.role,
          updatedAt: nowIso,
          version: nextPlanVersion,
          ...(input.operationId ? { lastOperationId: input.operationId } : {})
        }
      };
    }

    inmate.admission = { ...inmate.admission, triageIndividualPlanRef: planNumber };
    inmate.rehabilitation = {
      ...inmate.rehabilitation,
      activePlanId: planId,
      activePlanKind: tipo,
      activePlanStatus: estado,
      activePlanVersion: nextPlanVersion,
      jobAssignment: plan.trabalho,
      coursesEnrolled: Array.from(
        new Set([...(inmate.rehabilitation.coursesEnrolled || []), plan.escolaridade, plan.formacao].filter(Boolean))
      )
    };
    inmate.version = (inmate.version || 1) + 1;
    inmate.updatedAt = nowIso;
    inmate.updatedBy = user.profile.fullName;

    this.notify();
    return {
      success: true,
      message: `${tipo} ${planNumber} v${nextPlanVersion} (${estado}) gravado.`,
      plan,
      inmate
    };
  }

  upsertRehabEducationOffline(
    user: PnapUser,
    input: {
      educationId?: string;
      furId: string;
      internamentoId?: string;
      modalidade: ModalidadeEnsinoFormacao;
      curso: string;
      instituicaoFormador: string;
      dataInicio: string;
      dataFimPrevista?: string;
      dataFimEfetiva?: string;
      frequencia: string;
      assiduidadePercent: number;
      avaliacao?: string;
      aproveitamento?: 'APROVADO' | 'EM_CURSO' | 'REPROVADO' | 'DESISTENCIA';
      certificacao?: string;
      estado?: 'ATIVA' | 'CONCLUIDA' | 'INTERROMPIDA';
      proximaAvaliacaoAt?: string;
      leituraEscrita?: 'DOMINA' | 'ELEMENTAR' | 'ANALFABETO';
      operationId?: string;
      expectedVersion?: number;
    }
  ): {
    success: boolean;
    message: string;
    education?: MatriculaEnsinoFormacao;
    inmate?: Inmate;
    idempotentReplay?: boolean;
    conflict?: boolean;
  } {
    if (!input.furId?.trim() || !input.curso?.trim() || !input.instituicaoFormador?.trim()) {
      return { success: false, message: 'FUR, curso e instituição/formador são obrigatórios.' };
    }
    const inmate = this.inmates.find((i) => i.inmateId === input.furId);
    if (!inmate) return { success: false, message: 'FUR não encontrada.' };
    const perm = canManageRehabActivitiesAndOpinions(user, inmate.provinceId, inmate.establishmentId);
    if (!perm.allowed) return { success: false, message: perm.reason };

    const existingIdx = input.educationId
      ? this.rehabEducations.findIndex((e) => e.id === input.educationId)
      : -1;
    const existing = existingIdx >= 0 ? this.rehabEducations[existingIdx] : undefined;

    if (
      input.operationId &&
      existing &&
      (existing.lastOperationId === input.operationId || existing.processedOperationIds?.includes(input.operationId))
    ) {
      return { success: true, message: 'Matrícula já registada (idempotente).', education: existing, inmate, idempotentReplay: true };
    }
    if (existing && input.expectedVersion !== undefined && existing.version !== input.expectedVersion) {
      return {
        success: false,
        conflict: true,
        message: `Conflito de concorrência em Ensino/Formação (esperada v${input.expectedVersion}, atual v${existing.version}).`
      };
    }

    const nowIso = new Date().toISOString();
    const id = existing?.id || `edu-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const internamentoId = existing?.internamentoId || input.internamentoId?.trim() || inmate.admission?.admissionId || `adm-${inmate.inmateId}`;
    const priority = computeEducationPriorityFlags({
      inmate,
      leituraEscrita: input.leituraEscrita,
      modalidade: input.modalidade || existing?.modalidade || 'ESCOLARIDADE',
      nowIso
    });
    const nextVersion = (existing?.version || 0) + 1;

    const education: MatriculaEnsinoFormacao = {
      id,
      furId: inmate.inmateId,
      internamentoId,
      matricula: inmate.profile.matricula,
      inmateName: inmate.profile.fullName,
      provinceId: inmate.provinceId,
      estabelecimentoId: inmate.establishmentId,
      modalidade: input.modalidade || existing?.modalidade || 'ESCOLARIDADE',
      curso: input.curso.trim(),
      instituicaoFormador: input.instituicaoFormador.trim(),
      dataInicio: input.dataInicio?.trim() || existing?.dataInicio || nowIso.split('T')[0],
      ...(input.dataFimPrevista?.trim() ? { dataFimPrevista: input.dataFimPrevista.trim() } : {}),
      ...(input.dataFimEfetiva?.trim() ? { dataFimEfetiva: input.dataFimEfetiva.trim() } : {}),
      frequencia: input.frequencia?.trim() || existing?.frequencia || 'Regular (2.ª–6.ª)',
      assiduidadePercent: Math.max(0, Math.min(100, Number(input.assiduidadePercent ?? existing?.assiduidadePercent ?? 100))),
      ...(input.avaliacao?.trim() ? { avaliacao: input.avaliacao.trim() } : {}),
      aproveitamento: input.aproveitamento || existing?.aproveitamento || 'EM_CURSO',
      ...(input.certificacao?.trim() ? { certificacao: input.certificacao.trim() } : {}),
      prioridadeAplicada: existing ? existing.prioridadeAplicada || priority.prioridadeAplicada : priority.prioridadeAplicada,
      prioridadeMotivos: priority.prioridadeMotivos.length > 0 ? priority.prioridadeMotivos : existing?.prioridadeMotivos || [],
      estado: input.estado || existing?.estado || 'ATIVA',
      ...(input.proximaAvaliacaoAt?.trim() ? { proximaAvaliacaoAt: input.proximaAvaliacaoAt.trim() } : {}),
      registadoPorUid: user.uid,
      registadoPorNome: user.profile.fullName,
      version: nextVersion,
      ...(input.operationId ? { lastOperationId: input.operationId } : {}),
      processedOperationIds: buildBoundedOperationIds(existing?.processedOperationIds, input.operationId),
      criadoEm: existing?.criadoEm || nowIso,
      updatedAt: nowIso
    };

    if (existingIdx >= 0) {
      this.rehabEducations[existingIdx] = education;
    } else {
      this.rehabEducations.unshift(education);
    }

    inmate.rehabilitation = {
      ...inmate.rehabilitation,
      coursesEnrolled: Array.from(new Set([...(inmate.rehabilitation.coursesEnrolled || []), education.curso].filter(Boolean)))
    };
    inmate.version = (inmate.version || 1) + 1;
    inmate.updatedAt = nowIso;
    inmate.updatedBy = user.profile.fullName;

    this.notify();
    return {
      success: true,
      message: `Matrícula "${education.curso}" gravada${education.prioridadeAplicada ? ' (Prioridade legal assinalada)' : ''}.`,
      education,
      inmate
    };
  }

  upsertRehabWorkOffline(
    user: PnapUser,
    input: {
      workId?: string;
      furId: string;
      internamentoId?: string;
      atividade: string;
      entidade: string;
      tipoEntidade: TipoEntidadeTrabalho;
      local: string;
      tipoTrabalho: 'OFICINA_EP' | 'SERVICOS_INTERNOS' | 'AGROPECUARIA' | 'EXTERNO_PROTOCOLADO';
      aptidaoFisicoMental: 'APTO' | 'APTO_COM_ADAPTACAO' | 'INAPTO_TEMPORARIO';
      consentimentoExpresso?: boolean;
      consentimentoDocRef?: string;
      horario: string;
      assiduidadePercent: number;
      producao?: string;
      remuneracaoPeculio: number;
      acidentes?: string;
      avaliacao?: string;
      dataInicio: string;
      dataFim?: string;
      proximaAvaliacaoAt?: string;
      estado?: 'ATIVO' | 'CONCLUIDO' | 'SUSPENSO';
      operationId?: string;
      expectedVersion?: number;
    }
  ): {
    success: boolean;
    message: string;
    work?: RegistoTrabalhoOficina;
    inmate?: Inmate;
    idempotentReplay?: boolean;
    conflict?: boolean;
  } {
    const inmate = this.inmates.find((i) => i.inmateId === input.furId);
    if (!inmate) return { success: false, message: 'FUR não encontrada.' };
    const perm = canManageRehabActivitiesAndOpinions(user, inmate.provinceId, inmate.establishmentId);
    if (!perm.allowed) return { success: false, message: perm.reason };
    const check = validateWorkRegistrationPayload(input);
    if (!check.valid) return { success: false, message: check.message! };

    const existingIdx = input.workId ? this.rehabWorks.findIndex((w) => w.id === input.workId) : -1;
    const existing = existingIdx >= 0 ? this.rehabWorks[existingIdx] : undefined;

    if (
      input.operationId &&
      existing &&
      (existing.lastOperationId === input.operationId || existing.processedOperationIds?.includes(input.operationId))
    ) {
      return { success: true, message: 'Registo laboral já processado (idempotente).', work: existing, inmate, idempotentReplay: true };
    }
    if (existing && input.expectedVersion !== undefined && existing.version !== input.expectedVersion) {
      return {
        success: false,
        conflict: true,
        message: `Conflito de concorrência em Trabalho/Oficina (esperada v${input.expectedVersion}, atual v${existing.version}).`
      };
    }

    const nowIso = new Date().toISOString();
    const id = existing?.id || `wrk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const internamentoId = existing?.internamentoId || input.internamentoId?.trim() || inmate.admission?.admissionId || `adm-${inmate.inmateId}`;
    const nextVersion = (existing?.version || 0) + 1;

    const work: RegistoTrabalhoOficina = {
      id,
      furId: inmate.inmateId,
      internamentoId,
      matricula: inmate.profile.matricula,
      inmateName: inmate.profile.fullName,
      provinceId: inmate.provinceId,
      estabelecimentoId: inmate.establishmentId,
      atividade: input.atividade.trim(),
      entidade: input.entidade.trim(),
      tipoEntidade: input.tipoEntidade,
      local: input.local.trim(),
      tipoTrabalho: input.tipoTrabalho || existing?.tipoTrabalho || 'OFICINA_EP',
      aptidaoFisicoMental: input.aptidaoFisicoMental || existing?.aptidaoFisicoMental || 'APTO',
      ...(input.tipoEntidade === 'PRIVADA'
        ? { consentimentoExpresso: true, ...(input.consentimentoDocRef?.trim() ? { consentimentoDocRef: input.consentimentoDocRef.trim() } : {}) }
        : input.consentimentoExpresso !== undefined
        ? { consentimentoExpresso: Boolean(input.consentimentoExpresso) }
        : {}),
      horario: input.horario?.trim() || existing?.horario || '08h00–12h00',
      assiduidadePercent: Math.max(0, Math.min(100, Number(input.assiduidadePercent ?? existing?.assiduidadePercent ?? 100))),
      ...(input.producao?.trim() ? { producao: input.producao.trim() } : {}),
      remuneracaoPeculio: Math.max(0, Number(input.remuneracaoPeculio ?? existing?.remuneracaoPeculio ?? 0)),
      ...(input.acidentes?.trim() ? { acidentes: input.acidentes.trim() } : {}),
      ...(input.avaliacao?.trim() ? { avaliacao: input.avaliacao.trim() } : {}),
      dataInicio: input.dataInicio?.trim() || existing?.dataInicio || nowIso.split('T')[0],
      ...(input.dataFim?.trim() ? { dataFim: input.dataFim.trim() } : {}),
      ...(input.proximaAvaliacaoAt?.trim() ? { proximaAvaliacaoAt: input.proximaAvaliacaoAt.trim() } : {}),
      estado: input.estado || existing?.estado || 'ATIVO',
      registadoPorUid: user.uid,
      registadoPorNome: user.profile.fullName,
      version: nextVersion,
      ...(input.operationId ? { lastOperationId: input.operationId } : {}),
      processedOperationIds: buildBoundedOperationIds(existing?.processedOperationIds, input.operationId),
      criadoEm: existing?.criadoEm || nowIso,
      updatedAt: nowIso
    };

    if (existingIdx >= 0) {
      this.rehabWorks[existingIdx] = work;
    } else {
      this.rehabWorks.unshift(work);
    }

    const totalPeculioKz = this.rehabWorks
      .filter((w) => w.furId === inmate.inmateId)
      .reduce((acc, w) => acc + Number(w.remuneracaoPeculio || 0), 0);

    inmate.rehabilitation = {
      ...inmate.rehabilitation,
      jobAssignment: work.estado === 'ATIVO' ? `${work.atividade} (${work.entidade})` : inmate.rehabilitation.jobAssignment,
      totalPeculioKz
    };
    inmate.version = (inmate.version || 1) + 1;
    inmate.updatedAt = nowIso;
    inmate.updatedBy = user.profile.fullName;

    this.notify();
    return {
      success: true,
      message: `Registo laboral "${work.atividade}" gravado.`,
      work,
      inmate
    };
  }

  upsertRehabOpinionOffline(
    user: PnapUser,
    input: {
      opinionId?: string;
      furId: string;
      internamentoId?: string;
      finalidade?: 'GERAL' | 'REGIME' | 'LICENCA_SAIDA' | 'LIBERDADE_CONDICIONAL';
      evolucao: string;
      escolaridadeFormacao: string;
      participacao: string;
      assiduidade: string;
      aproveitamento: string;
      trabalho: string;
      comportamento: string;
      ambienteFamiliar: string;
      recomendacoes: string;
      anexos?: string[];
      estado?: ParecerReabilitacaoEstado;
      operationId?: string;
      expectedVersion?: number;
    }
  ): {
    success: boolean;
    message: string;
    opinion?: ParecerReabilitacao;
    inmate?: Inmate;
    idempotentReplay?: boolean;
    conflict?: boolean;
  } {
    if (!input.furId?.trim() || !input.evolucao?.trim() || !input.recomendacoes?.trim()) {
      return { success: false, message: 'FUR, evolução técnica e recomendações são obrigatórias.' };
    }
    const inmate = this.inmates.find((i) => i.inmateId === input.furId);
    if (!inmate) return { success: false, message: 'FUR não encontrada.' };
    const perm = canManageRehabActivitiesAndOpinions(user, inmate.provinceId, inmate.establishmentId);
    if (!perm.allowed) return { success: false, message: perm.reason };

    const existingIdx = input.opinionId ? this.rehabOpinions.findIndex((o) => o.id === input.opinionId) : -1;
    const existing = existingIdx >= 0 ? this.rehabOpinions[existingIdx] : undefined;

    if (
      input.operationId &&
      existing &&
      (existing.lastOperationId === input.operationId || existing.processedOperationIds?.includes(input.operationId))
    ) {
      return { success: true, message: 'Parecer já registado (idempotente).', opinion: existing, inmate, idempotentReplay: true };
    }
    if (existing && input.expectedVersion !== undefined && existing.version !== input.expectedVersion) {
      return {
        success: false,
        conflict: true,
        message: `Conflito de concorrência no Parecer (esperada v${input.expectedVersion}, atual v${existing.version}).`
      };
    }

    const nowIso = new Date().toISOString();
    const id = existing?.id || `par-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const parecerNumber = existing?.parecerNumber || `PAR-REAB-${nowIso.slice(0, 4)}-${String(Date.now()).slice(-5)}`;
    const internamentoId = existing?.internamentoId || input.internamentoId?.trim() || inmate.admission?.admissionId || `adm-${inmate.inmateId}`;
    const nextVersion = (existing?.version || 0) + 1;

    const opinion: ParecerReabilitacao = {
      id,
      parecerNumber,
      furId: inmate.inmateId,
      internamentoId,
      matricula: inmate.profile.matricula,
      inmateName: inmate.profile.fullName,
      provinceId: inmate.provinceId,
      estabelecimentoId: inmate.establishmentId,
      finalidade: input.finalidade || existing?.finalidade || 'GERAL',
      evolucao: input.evolucao.trim(),
      escolaridadeFormacao: input.escolaridadeFormacao?.trim() || 'Sem registo letivo ativo',
      participacao: input.participacao?.trim() || 'Regular',
      assiduidade: input.assiduidade?.trim() || 'Registar em acompanhamento',
      aproveitamento: input.aproveitamento?.trim() || 'Em avaliação',
      trabalho: input.trabalho?.trim() || inmate.rehabilitation.jobAssignment || 'Sem afetação laboral',
      comportamento: input.comportamento?.trim() || inmate.rehabilitation.conductClassification || 'Regular',
      ambienteFamiliar: input.ambienteFamiliar?.trim() || 'Contacto familiar regular',
      recomendacoes: input.recomendacoes.trim(),
      anexos: (input.anexos || existing?.anexos || []).map((a) => a.trim()).filter(Boolean),
      tecnicoUid: user.uid,
      tecnicoNome: user.profile.fullName,
      dataParecer: nowIso,
      estado: input.estado || existing?.estado || 'FAVORAVEL',
      informativoNaoVinculativo: true,
      version: nextVersion,
      ...(input.operationId ? { lastOperationId: input.operationId } : {}),
      processedOperationIds: buildBoundedOperationIds(existing?.processedOperationIds, input.operationId),
      criadoEm: existing?.criadoEm || nowIso,
      updatedAt: nowIso
    };

    if (existingIdx >= 0) {
      this.rehabOpinions[existingIdx] = opinion;
    } else {
      this.rehabOpinions.unshift(opinion);
    }

    // Parecer é estritamente informativo/histórico: não altera regime jurídico nem concede licenças
    inmate.rehabilitation = {
      ...inmate.rehabilitation,
      lastOpinionId: id,
      lastOpinionState: opinion.estado,
      lastOpinionDate: opinion.dataParecer
    };
    inmate.version = (inmate.version || 1) + 1;
    inmate.updatedAt = nowIso;
    inmate.updatedBy = user.profile.fullName;

    this.notify();
    return {
      success: true,
      message: `Parecer técnico informativo ${parecerNumber} emitido.`,
      opinion,
      inmate
    };
  }

  // --- MÓDULO CONTROLO PENAL (Lei 39/20 & Lei 38/20) ---

  private canManagePenalControlClient(
    user: PnapUser,
    provinceId: ProvinceId,
    establishmentId: string
  ): boolean {
    const allowed: UserRole[] = [
      'CENTRAL_ADMIN',
      'PROVINCIAL_COMMAND',
      'ESTABLISHMENT_DIRECTOR',
      'OPERATIONAL_OFFICER',
      'PENAL_CONTROL'
    ];
    if (!allowed.includes(user.assignments.role)) return false;
    if (!this.canOperateProvince(user, provinceId)) return false;
    if (user.assignments.role === 'CENTRAL_ADMIN' || user.assignments.role === 'PROVINCIAL_COMMAND') {
      return true;
    }
    if (!user.assignments.assignedEstablishmentId) return true;
    return user.assignments.assignedEstablishmentId === establishmentId;
  }

  setLcPrepWindowDays(days: number): number {
    this.lcPrepWindowDays = Math.max(1, Math.min(180, Math.floor(Number(days) || DEFAULT_LC_OPERATIONAL_PREP_DAYS)));
    this.notify();
    return this.lcPrepWindowDays;
  }

  getLcPrepWindowDays(): number {
    return this.lcPrepWindowDays;
  }

  hydratePenalControlWorkspaceFromApi(data: {
    inmates: Inmate[];
    processesByInmate: Record<string, JudicialProcess[]>;
    communications: JudicialCommunicationRecord[];
    rehabOpinions: ParecerReabilitacao[];
    lcPrepWindowDays: number;
  }): void {
    for (const inm of data.inmates) {
      const idx = this.inmates.findIndex((x) => x.inmateId === inm.inmateId);
      if (idx >= 0) {
        this.inmates[idx] = inm;
      } else {
        this.inmates.push(inm);
      }
    }
    for (const [inmateId, procs] of Object.entries(data.processesByInmate)) {
      this.judicialProcessesByInmate[inmateId] = procs;
    }
    this.judicialCommunications = [...data.communications];
    const opinMap = new Map(this.rehabOpinions.map((o) => [o.id, o]));
    for (const op of data.rehabOpinions) {
      opinMap.set(op.id, op);
    }
    this.rehabOpinions = Array.from(opinMap.values());
    this.lcPrepWindowDays = data.lcPrepWindowDays || DEFAULT_LC_OPERATIONAL_PREP_DAYS;
    this.notify();
  }

  getPenalControlWorkspaceOffline(
    user: PnapUser,
    requestedProvinceId?: ProvinceId,
    lcPrepWindowDaysInput?: number
  ): {
    forbidden?: boolean;
    inmates: Inmate[];
    processesByInmate: Record<string, JudicialProcess[]>;
    communications: JudicialCommunicationRecord[];
    rehabOpinions: ParecerReabilitacao[];
    kpis: PenalControlWorkspaceKpis;
    lcPrepWindowDays: number;
  } {
    const role = user.assignments.role;
    if (role === 'HEALTH_SPECIALIST') {
      return {
        forbidden: true,
        inmates: [],
        processesByInmate: {},
        communications: [],
        rehabOpinions: [],
        kpis: {
          preventivosAtivos: 0,
          preventivosEmAlerta: 0,
          prazosCriticosExcesso: 0,
          elegiveisLc: 0,
          aguardandoGuiaTransito: 0
        },
        lcPrepWindowDays: this.lcPrepWindowDays
      };
    }

    const lcPrepWindowDays = Math.max(
      1,
      Math.min(180, Math.floor(Number(lcPrepWindowDaysInput) || this.lcPrepWindowDays || DEFAULT_LC_OPERATIONAL_PREP_DAYS))
    );
    const isGlobal =
      role === 'CENTRAL_ADMIN' ||
      (role === 'AUDITOR_INSPECTOR' && user.assignments.assignedProvinceId === 'all');

    const matchesScope = (provinceId: ProvinceId, establishmentId: string): boolean => {
      if (!this.canOperateProvince(user, provinceId)) return false;
      if (isGlobal && requestedProvinceId && provinceId !== requestedProvinceId) return false;
      if (!isGlobal && role !== 'PROVINCIAL_COMMAND' && role !== 'AUDITOR_INSPECTOR') {
        if (user.assignments.assignedEstablishmentId && user.assignments.assignedEstablishmentId !== establishmentId) {
          return false;
        }
      }
      return true;
    };

    const scopedInmates = this.inmates.filter((i) => matchesScope(i.provinceId, i.establishmentId));
    const processesByInmate: Record<string, JudicialProcess[]> = {};
    for (const inm of scopedInmates) {
      processesByInmate[inm.inmateId] = this.getProcessesForInmateOffline(inm.inmateId);
    }
    const communications = this.judicialCommunications
      .filter((c) => matchesScope(c.provinceId, c.establishmentId))
      .sort((a, b) => (b.issuedAt || '').localeCompare(a.issuedAt || ''));

    const todayIso = new Date().toISOString().split('T')[0];

    let preventivosAtivos = 0;
    let preventivosEmAlerta = 0;
    let prazosCriticosExcesso = 0;
    let elegiveisLc = 0;
    let aguardandoGuiaTransito = 0;

    for (const inm of scopedInmates) {
      const custody = this.resolveCustody(inm);
      if (custody === 'LIBERTADO' || custody === 'FALECIDO' || inm.isTerminalClosure) {
        continue;
      }
      const procs = processesByInmate[inm.inmateId] || [];
      const summary = evaluateInmatePenalDeadlinesSummary(inm, procs, todayIso, lcPrepWindowDays);

      if (summary.preventiveEvaluations.length > 0) {
        preventivosAtivos += 1;
        if (summary.preventiveEvaluations.some((p) => p.canGenerateExcessOficio)) {
          preventivosEmAlerta += 1;
        }
        if (summary.preventiveEvaluations.some((p) => p.alertLevel === 'EXCESSO_PRAZO')) {
          prazosCriticosExcesso += 1;
        }
      }

      if (summary.canInstructLc || summary.primaryLiquidation?.inLcPrepWindow) {
        elegiveisLc += 1;
      }

      if (summary.awaitingTransitOrGuide) {
        aguardandoGuiaTransito += 1;
      }
    }

    const rehabOpinions = this.rehabOpinions.filter((o) => matchesScope(o.provinceId, o.estabelecimentoId));

    return {
      inmates: scopedInmates,
      processesByInmate,
      communications,
      rehabOpinions,
      kpis: {
        preventivosAtivos,
        preventivosEmAlerta,
        prazosCriticosExcesso,
        elegiveisLc,
        aguardandoGuiaTransito
      },
      lcPrepWindowDays
    };
  }

  recordJudicialDecisionOffline(
    user: PnapUser,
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
  ): {
    success: boolean;
    message: string;
    inmate?: Inmate;
    process?: JudicialProcess;
    idempotentReplay?: boolean;
    conflict?: boolean;
  } {
    if (!input.referenceDoc?.trim() || !input.reason?.trim()) {
      return { success: false, message: 'Documento de referência e fundamentação são obrigatórios.' };
    }
    const idx = this.inmates.findIndex((i) => i.inmateId === inmateId);
    if (idx < 0) return { success: false, message: 'FUR não encontrada.' };
    const inmate = this.inmates[idx];
    if (!this.canManagePenalControlClient(user, inmate.provinceId, inmate.establishmentId)) {
      return { success: false, message: 'Sem competência territorial de Controlo Penal.' };
    }

    const procs = this.getProcessesForInmateOffline(inmateId);
    const targetProc = procs.find((p) => p.processId === processId);
    if (!targetProc) return { success: false, message: 'Processo judicial não encontrado.' };

    if (
      input.operationId &&
      (targetProc.lastOperationId === input.operationId ||
        targetProc.processedOperationIds?.includes(input.operationId))
    ) {
      return {
        success: true,
        message: 'Decisão judicial já registada (idempotente).',
        inmate,
        process: targetProc,
        idempotentReplay: true
      };
    }
    if (input.expectedVersion !== undefined && (inmate.version || 1) !== input.expectedVersion) {
      return {
        success: false,
        conflict: true,
        message: `Conflito de concorrência na FUR (esperada v${input.expectedVersion}, atual v${inmate.version || 1}).`
      };
    }
    const isAlreadyTransited =
      targetProc.legalStatus === 'TRANSITO_EM_JULGADO' ||
      targetProc.transitoEmJulgado?.transitado === true;
    if (
      isAlreadyTransited &&
      (input.decisionType === 'SENTENCA_1A' || input.decisionType === 'RECURSO')
    ) {
      return {
        success: false,
        message:
          'Bloqueio Legal: processo já possui sentença transitada em julgado; não é permitido sobrescrever sentença de 1.ª instância ou reabrir recurso ordinário.'
      };
    }
    if (
      input.decisionType === 'TRANSITO' &&
      targetProc.legalStatus === 'TRANSITO_EM_JULGADO' &&
      targetProc.transitoEmJulgado?.transitado === true
    ) {
      return {
        success: false,
        message: 'Trânsito em julgado já se encontra certificado neste processo.'
      };
    }

    const nowIso = new Date().toISOString();
    const todayIso = nowIso.split('T')[0];
    const eventDate = normalizeIsoDateOnly(input.decisionDate || todayIso);
    const prevState = targetProc.legalStatus;
    const updatedProc: JudicialProcess = { ...targetProc };
    let message = '';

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
        message = `Sentença de 1.ª Instância registada COM recurso pendente: estatuto mantido em RECORRENTE.`;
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
      message = `Recurso pendente registado (${input.referenceDoc.trim()}): processo em RECORRENTE.`;
    } else if (input.decisionType === 'TRANSITO') {
      updatedProc.hasPendingAppeal = false;
      updatedProc.transitDate = eventDate;
      updatedProc.legalStatus = 'TRANSITO_EM_JULGADO';
      updatedProc.situacaoJuridica = 'TRANSITO_EM_JULGADO';
      updatedProc.processPhaseStatus = 'CONDENADO_ATIVO';
      updatedProc.faseProcessual = 'CONDENADO_ATIVO';
      updatedProc.medidaCoacao = 'EXECUCAO_PENA';
      if (input.guiaExecucaoRef?.trim()) updatedProc.guiaExecucaoRef = input.guiaExecucaoRef.trim();
      updatedProc.transitoEmJulgado = {
        ...(updatedProc.transitoEmJulgado || {}),
        transitado: true,
        transitDate: eventDate,
        hasPendingAppeal: false,
        guiaExecucaoRef: input.guiaExecucaoRef?.trim() || input.referenceDoc.trim()
      };
      message = `Trânsito em julgado certificado (${eventDate}).`;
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
        ? `Consentimento do recluso para LC registado (${input.referenceDoc.trim()}).`
        : `Recusa de consentimento para LC registada (${input.referenceDoc.trim()}).`;
    } else if (input.decisionType === 'LC_DECISAO') {
      const lcEstado = input.lcDecisionEstado || 'PENDENTE';
      if (lcEstado === 'CONCEDIDA' && !updatedProc.consentimentoReclusoLc && !input.consentimentoReclusoLc) {
        return {
          success: false,
          message: 'Bloqueio Art. 59.º CPA: concessão judicial de Liberdade Condicional exige consentimento prévio do recluso.'
        };
      }
      if (updatedProc.crimeInadmissivelLc && lcEstado === 'CONCEDIDA') {
        return {
          success: false,
          message: 'Bloqueio Art. 63.º CPA: Liberdade Condicional vedada para este crime.'
        };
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
      message = `LC Revogada (${input.referenceDoc.trim()}): ${revCalc.daysOutOnParoleNotCounted}d fora não descontados · Remanescente ${revCalc.remainingDays}d · Termo ${revCalc.newDataTermoPena}.`;
    }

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
    updatedProc.decisionsHistory = [
      {
        id: `dec-${Date.now()}`,
        kind: histKind,
        referenceDoc: input.referenceDoc.trim(),
        courtOrAuthority: input.courtOrAuthority?.trim() || updatedProc.courtName,
        reason: input.reason.trim(),
        date: eventDate,
        recordedAt: nowIso,
        recordedByUid: user.uid,
        recordedByName: user.profile.fullName,
        previousState: prevState,
        newState: updatedProc.legalStatus
      },
      ...(targetProc.decisionsHistory || [])
    ];
    updatedProc.version = (targetProc.version || 1) + 1;
    if (input.operationId) {
      updatedProc.lastOperationId = input.operationId;
      updatedProc.processedOperationIds = [
        ...(targetProc.processedOperationIds || []).slice(-19),
        input.operationId
      ];
    }
    updatedProc.updatedAt = nowIso;
    updatedProc.updatedBy = user.profile.fullName;

    const nextProcs = procs.map((p) => (p.processId === processId ? updatedProc : p));
    this.judicialProcessesByInmate[inmateId] = nextProcs;

    const synced = syncOfflineInmateWithPenalDeadlines(inmate, nextProcs);
    synced.version = (inmate.version || 1) + 1;
    synced.updatedAt = nowIso;
    synced.updatedBy = user.profile.fullName;
    this.inmates[idx] = synced;
    this.syncMockDbInmateMirror(synced);
    this.syncEligibleLcOpinionOffline(user, synced, nextProcs);
    this.notify();
    return {
      success: true,
      message,
      inmate: synced,
      process: updatedProc
    };
  }

  registerJudicialCommunicationOffline(
    user: PnapUser,
    inmateId: string,
    processId: string,
    input: {
      documentType: JudicialCommunicationType;
      recipientEntity: string;
      issuingEntity?: string;
      protocolNumber?: string;
      summary: string;
      legalBasis?: string;
      sentAt?: string;
      receiptProofRef?: string;
      status?: JudicialCommunicationStatus;
      operationId?: string;
    }
  ): {
    success: boolean;
    message: string;
    communication?: JudicialCommunicationRecord;
    idempotentReplay?: boolean;
  } {
    if (!input.recipientEntity?.trim() || !input.summary?.trim()) {
      return { success: false, message: 'Entidade destinatária e síntese são obrigatórias.' };
    }
    const inmate = this.inmates.find((i) => i.inmateId === inmateId);
    if (!inmate) return { success: false, message: 'FUR não encontrada.' };
    if (!this.canManagePenalControlClient(user, inmate.provinceId, inmate.establishmentId)) {
      return { success: false, message: 'Sem competência territorial de Controlo Penal.' };
    }
    const procs = this.getProcessesForInmateOffline(inmateId);
    const proc = procs.find((p) => p.processId === processId);
    if (!proc) return { success: false, message: 'Processo judicial não encontrado.' };

    if (input.operationId) {
      const existing = this.judicialCommunications.find(
        (c) => c.lastOperationId === input.operationId || c.processedOperationIds?.includes(input.operationId!)
      );
      if (existing) {
        return {
          success: true,
          message: `Protocolo ${existing.protocolNumber} já emitido (idempotente).`,
          communication: existing,
          idempotentReplay: true
        };
      }
    }

    const nowIso = new Date().toISOString();
    const protocolNumber =
      input.protocolNumber?.trim() ||
      `OFC-${inmate.provinceId.slice(0, 3).toUpperCase()}-${nowIso.slice(0, 4)}-${String(Date.now()).slice(-5)}`;
    const status: JudicialCommunicationStatus =
      input.status ||
      (input.receiptProofRef?.trim() ? 'RECEBIDO_TRIBUNAL' : input.sentAt?.trim() ? 'PROTOCOLADO' : 'EMITIDO');

    const comm: JudicialCommunicationRecord = {
      id: `jcom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      protocolNumber,
      furId: inmate.inmateId,
      matricula: inmate.profile.matricula,
      inmateName: inmate.profile.fullName,
      processId: proc.processId,
      processNumber: proc.processNumber,
      provinceId: inmate.provinceId,
      establishmentId: inmate.establishmentId,
      documentType: input.documentType,
      recipientEntity: input.recipientEntity.trim(),
      issuingEntity: input.issuingEntity?.trim() || `EP ${inmate.establishmentId}`,
      issuedAt: nowIso,
      ...(input.sentAt?.trim() ? { sentAt: input.sentAt.trim() } : status !== 'EMITIDO' ? { sentAt: nowIso } : {}),
      ...(input.receiptProofRef?.trim()
        ? { receiptProofRef: input.receiptProofRef.trim(), receiptConfirmedAt: nowIso }
        : {}),
      status,
      summary: input.summary.trim(),
      ...(input.legalBasis?.trim() ? { legalBasis: input.legalBasis.trim() } : {}),
      responsibleUid: user.uid,
      responsibleName: user.profile.fullName,
      version: 1,
      ...(input.operationId ? { lastOperationId: input.operationId, processedOperationIds: [input.operationId] } : {}),
      updatedAt: nowIso
    };

    this.judicialCommunications.unshift(comm);
    if (input.documentType === 'OFICIO_EXCESSO_PP' || input.documentType === 'OFICIO_REEXAME_PRAZO') {
      this.judicialProcessesByInmate[inmateId] = procs.map((p) =>
        p.processId === proc.processId
          ? {
              ...p,
              excessOficioHistory: [
                { issuedAt: nowIso, reference: protocolNumber, issuedBy: user.profile.fullName },
                ...(p.excessOficioHistory || [])
              ],
              updatedAt: nowIso
            }
          : p
      );
    }
    this.notify();
    return {
      success: true,
      message: `Comunicação judicial ${protocolNumber} registada.`,
      communication: comm
    };
  }

  updateJudicialCommunicationStatusOffline(
    user: PnapUser,
    commId: string,
    input: {
      status: JudicialCommunicationStatus;
      sentAt?: string;
      receiptConfirmedAt?: string;
      receiptProofRef?: string;
      expectedVersion?: number;
      operationId?: string;
    }
  ): {
    success: boolean;
    message: string;
    communication?: JudicialCommunicationRecord;
    idempotentReplay?: boolean;
    conflict?: boolean;
  } {
    const idx = this.judicialCommunications.findIndex((c) => c.id === commId);
    if (idx < 0) return { success: false, message: 'Comunicação judicial não encontrada.' };
    const existing = this.judicialCommunications[idx];
    if (!this.canManagePenalControlClient(user, existing.provinceId, existing.establishmentId)) {
      return { success: false, message: 'Sem competência territorial para atualizar comunicação judicial.' };
    }
    if (
      input.operationId &&
      (existing.lastOperationId === input.operationId ||
        existing.processedOperationIds?.includes(input.operationId))
    ) {
      return { success: true, message: 'Atualização já registada (idempotente).', communication: existing, idempotentReplay: true };
    }
    if (input.expectedVersion !== undefined && existing.version !== input.expectedVersion) {
      return {
        success: false,
        conflict: true,
        message: `Conflito de versão na comunicação (esperada v${input.expectedVersion}, atual v${existing.version}).`
      };
    }
    if (input.status === 'RECEBIDO_TRIBUNAL' && !input.receiptProofRef?.trim() && !existing.receiptProofRef) {
      return { success: false, message: 'Informe a referência de protocolo/comprovativo do Tribunal ou PGR.' };
    }

    const nowIso = new Date().toISOString();
    const updated: JudicialCommunicationRecord = {
      ...existing,
      status: input.status,
      ...(input.sentAt?.trim()
        ? { sentAt: input.sentAt.trim() }
        : input.status !== 'EMITIDO' && !existing.sentAt
        ? { sentAt: nowIso }
        : {}),
      ...(input.receiptConfirmedAt?.trim()
        ? { receiptConfirmedAt: input.receiptConfirmedAt.trim() }
        : input.status === 'RECEBIDO_TRIBUNAL' && !existing.receiptConfirmedAt
        ? { receiptConfirmedAt: nowIso }
        : {}),
      ...(input.receiptProofRef?.trim() ? { receiptProofRef: input.receiptProofRef.trim() } : {}),
      version: (existing.version || 1) + 1,
      ...(input.operationId ? { lastOperationId: input.operationId } : {}),
      processedOperationIds: buildBoundedOperationIds(existing.processedOperationIds, input.operationId),
      updatedAt: nowIso
    };
    this.judicialCommunications[idx] = updated;
    this.notify();
    return {
      success: true,
      message: `Protocolo ${updated.protocolNumber} atualizado para ${updated.status}.`,
      communication: updated
    };
  }
}

export const pnapStore = new PnapStoreService();

