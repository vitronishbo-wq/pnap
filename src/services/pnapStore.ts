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
  AdmissionPhysicalIntegrityCheck,
  AdmissionPropertyItem,
  AdmissionPsychologyInterview,
  AdmissionRehabilitationIntake,
  AdmissionSpecialMedicalCondition,
  AdmissionStageHistoryEntry,
  AdmissionStateIssuance,
  AdmissionWorkflowStage,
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
  UserRole
} from '../types/pnap';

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
import { validateAndBuildOperationalHealthAlerts } from '../utils/clinicalConfidentiality';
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
  computeSentenceMilestones,
  computeSla72hDeadline,
  computeSlaDaysDeadline,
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
  resolveDefinitiveBlockByCrimeFamily,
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
  isAutopsyMandatoryForDeath,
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
  NEXT_PHASE_BY_MILESTONE,
  computeSentenceLiquidation,
  evaluateInmatePenalDeadlinesSummary,
  mergeCalendarIntervalsAndCountUniqueDays,
  normalizeIsoDateOnly,
  resolveEffectivePhaseStatus,
  validateCumuloJuridico,
  validateEspecialComplexidade
} from '../utils/penalDeadlinesEngine';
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
  const hasCondenado = active.some((p) => p.legalStatus === 'CONDENADO');
  const hasRecorrente = active.some((p) => p.legalStatus === 'RECORRENTE');
  return {
    consolidatedLegalStatus: hasCondenado
      ? 'CONDENADO'
      : hasRecorrente
      ? 'RECORRENTE'
      : active[0].legalStatus,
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
  private inmates: Inmate[] = [...INMATES_LOCAL_DB];
  private admissions: AdmissionRecord[] = [...MOCK_ADMISSIONS];
  private legalTransitions: LegalTransitionRecord[] = [...INITIAL_LEGAL_TRANSITIONS];
  private physicalTransfers: TransferRecord[] = [...MOCK_TRANSFERS];
  private releases: ReleaseRecord[] = [...MOCK_RELEASES];
  private auditLogs: AuditLogEvent[] = [...MOCK_AUDIT_LOGS];
  private movements: MovementRecord[] = [];
  private externalConductions: ExternalConductionRecord[] = [];
  private judicialProcessesByInmate: Record<string, JudicialProcess[]> = {};
  private healthRecordsByInmate: Record<string, HealthRecord[]> = {};
  private listeners: Array<() => void> = [];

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

  precheckInmateOffline(
    user: PnapUser,
    query: {
      inmateId?: string;
      biNumber?: string;
      matricula?: string;
      fullName?: string;
      dateOfBirth?: string;
      fatherName?: string;
      motherName?: string;
      biometricTemplateHash?: string;
    }
  ): InmatePrecheckResult {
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
        inmate: found,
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
      inmate: found,
      custodyState,
      activeProcesses,
      paroleSuspendedProcesses,
      pendingTransfer,
      activePass: found.activePass || null
    };
  }

  constructor() {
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

  upsertLiveInmate(inmate: Inmate) {
    const idx = this.inmates.findIndex((i) => i.inmateId === inmate.inmateId);
    if (idx >= 0) {
      this.inmates[idx] = inmate;
    } else {
      this.inmates.unshift(inmate);
    }
    const localDbIdx = INMATES_LOCAL_DB.findIndex((i) => i.inmateId === inmate.inmateId);
    if (localDbIdx >= 0) {
      INMATES_LOCAL_DB[localDbIdx] = inmate;
    } else {
      INMATES_LOCAL_DB.unshift(inmate);
    }
    this.syncNationalIndexFromInmate(inmate);
    this.notify();
  }

  syncLiveInmates(provinceId: ProvinceId, liveInmates: Inmate[]) {
    const others = this.inmates.filter((i) => i.provinceId !== provinceId);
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
    const idx = this.admissions.findIndex((a) => a.admissionId === admission.admissionId);
    if (idx >= 0) {
      this.admissions[idx] = admission;
    } else {
      this.admissions.unshift(admission);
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

  syncLiveProvinceStats(statsMap: Record<string, ProvinceStatistics>) {
    this.provinceStats = { ...this.provinceStats, ...statsMap };
    this.notify();
  }

  syncLiveEstablishments(provinceId: ProvinceId, list: EstablishmentProfile[]) {
    this.establishments[provinceId] = list;
    this.notify();
  }

  getEstablishments(provinceId: string): EstablishmentProfile[] {
    return this.establishments[provinceId] || [];
  }

  getAllEstablishments(): Record<string, EstablishmentProfile[]> {
    return this.establishments;
  }

  getProvinceStats(provinceId: string): ProvinceStatistics {
    return this.provinceStats[provinceId] || {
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

    const targetIdx = INMATES_LOCAL_DB.findIndex((inm) => inm.inmateId === transitionData.inmateId);
    if (targetIdx < 0) {
      return { success: false, message: 'Ficha Única do recluso não encontrada.' };
    }
    const targetInmate = INMATES_LOCAL_DB[targetIdx];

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
    INMATES_LOCAL_DB[targetIdx] = synced;
    this.syncNationalIndexFromInmate(synced);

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

    if (isJudicialRelease && (exitData.exitChecklist !== undefined || !exitData.instructOnly)) {
      const warrantCheck = validateWarrantRequirementForRelease(exitData.modality, exitData.exitChecklist);
      if (!warrantCheck.valid) {
        return {
          success: false,
          message: warrantCheck.message || 'Mandado de Soltura assinado e carimbado obrigatório.'
        };
      }
    }

    const nowIso = new Date().toISOString();
    const procs = this.getProcessesForInmateOffline(inmate.inmateId);

    if (exitData.modality === 'LIBERDADE_CONDICIONAL') {
      const lcCheck = validateConditionalParoleEligibilityForExit(inmate, procs, exitData.exitDate);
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
        const remainingActive = procsAfter.filter((p) => p.isActive && p.legalStatus !== 'EXTINTO');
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
        occupancyRate: totalCap > 0 ? Number(((nextActive / totalCap) * 100).toFixed(1)) : 0,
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
      fieldUpdates?: Array<{
        fieldPath: string;
        fieldLabel: string;
        previousValue?: string;
        newValue: string;
        origin?: string;
      }>;
    }
  ): { success: boolean; message: string; inmate?: Inmate; admission?: AdmissionRecord } {
    if (!this.canOperateProvince(user, input.provinceId)) {
      return { success: false, message: 'Sem jurisdição provincial para admitir reclusos.' };
    }
    const etapa1Perm = canRegisterAdmissionAndWarrant(user, input.provinceId, input.establishmentId);
    if (!etapa1Perm.allowed) {
      return { success: false, message: `Acesso Negado (Etapa 1): ${etapa1Perm.reason}` };
    }

    const ageCheck = validateMinimumAdmissionAge16(input.dateOfBirth);
    if (!ageCheck.valid) {
      return {
        success: false,
        message: ageCheck.message || 'Idade mínima legal de 16 anos não cumprida (Art. 5.º e 29.º NEP).'
      };
    }

    if (
      input.integrityCheck?.hasVisibleInjuries &&
      !input.integrityCheck.medicalOriginCertificateNumber?.trim()
    ) {
      return {
        success: false,
        message:
          'Bloqueio Legal (Art. 13.º al. h) e Art. 89.º al. e)): ferimentos visíveis sem Certificado Médico de procedência. Registe Devolução à Procedência.'
      };
    }

    const normBi = isMeaningfulBi(input.biNumber) ? input.biNumber.trim().toUpperCase() : '';
    const normMat = input.matricula.trim().toUpperCase();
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
      this.inmates.find(
        (i) =>
          (normBi &&
            isMeaningfulBi(i.profile.biNumber) &&
            i.profile.biNumber.trim().toUpperCase() === normBi) ||
          (normMat && i.profile.matricula.trim().toUpperCase() === normMat)
      );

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
        custodyReason: input.crimeCategory.trim() || 'Reingresso na Mesma FUR',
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
        triageAllocation: {
          pavilionId: duplicate.pavilionId,
          pavilionName: alloc.pavilionName,
          blockId: duplicate.blockId,
          cellId: duplicate.cellId,
          allocationType: alloc.allocationType,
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
    const mandateNum = input.mandateNumber?.trim() || `MAND-${Date.now().toString().slice(-4)}`;
    const sentYears = Math.max(0, Number(input.totalSentenceYears) || 0);
    const sentMonths = Math.max(0, Number(input.totalSentenceMonths) || 0);
    const penalArticle = input.penalCodeArticle?.trim() || 'Código Penal Angolano';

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
    const firstIntegrityCheck: AdmissionPhysicalIntegrityCheck = {
      hasVisibleInjuries: Boolean(input.integrityCheck?.hasVisibleInjuries),
      ...(input.integrityCheck?.medicalOriginCertificateNumber?.trim()
        ? {
            medicalOriginCertificateNumber: input.integrityCheck.medicalOriginCertificateNumber.trim(),
            medicalOriginCertificateAttached: Boolean(
              input.integrityCheck.medicalOriginCertificateAttached ?? true
            )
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

    const inmate: Inmate = {
      inmateId,
      provinceId: input.provinceId,
      establishmentId: estId,
      pavilionId: pavId,
      blockId: blkId,
      cellId: celId,
      currentStatus: 'ATIVO',
      custodyState: 'ATIVO_NA_UNIDADE',
      activeProcessesCount: 1,
      consolidatedLegalStatus: initLegalStatus,
      reentryCount: 0,
      judicialRecidivismStatus: 'PRIMARIO',
      isTerminalClosure: false,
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
        biNumber: (input.biNumber || input.idDocumentNumber || '').trim(),
        ...(input.idDocumentType ? { idDocumentType: input.idDocumentType } : {}),
        ...(input.idDocumentNumber?.trim() ? { idDocumentNumber: input.idDocumentNumber.trim() } : {}),
        ...(input.idDocumentValidity?.trim() ? { idDocumentValidity: input.idDocumentValidity.trim() } : {}),
        dateOfBirth: input.dateOfBirth?.trim() || '1990-01-01',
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
        fatherName: input.fatherName?.trim() || 'Não declarado',
        motherName: input.motherName?.trim() || 'Não declarada',
        neighborhood: input.neighborhood?.trim() || 'Em verificação',
        ...(input.residenceProvince?.trim() ? { residenceProvince: input.residenceProvince.trim() } : {}),
        ...(input.residenceMunicipality?.trim() ? { residenceMunicipality: input.residenceMunicipality.trim() } : {}),
        ...(input.residenceCommune?.trim() ? { residenceCommune: input.residenceCommune.trim() } : {}),
        ...(input.residenceAddress?.trim() ? { residenceAddress: input.residenceAddress.trim() } : {}),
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
          name: input.emergencyContact?.name?.trim() || 'Contacto pendente',
          phone: input.emergencyContact?.phone?.trim() || '',
          relationship: input.emergencyContact?.relationship?.trim() || 'Familiar'
        },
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
        custodyReason: isConvictedFirst
          ? `Execução de Pena · Sentença/Acórdão ${input.sentenceAcordaoNumber || docRefFirst} (${input.crimeCategory.trim()})`
          : input.crimeCategory.trim() || 'Prisão Preventiva',
        initialPavilionId: pavId,
        allocationType: alloc.allocationType,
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
        crimeCategory: input.crimeCategory.trim(),
        penalCodeArticle: penalArticle,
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
      inmateDateOfBirth: inmate.profile.dateOfBirth,
      ...(ageCheck.ageYears !== null ? { inmateAgeAtEntry: ageCheck.ageYears } : {}),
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
      triageAllocation: {
        pavilionId: pavId,
        pavilionName: alloc.pavilionName,
        blockId: blkId,
        cellId: celId,
        allocationType: alloc.allocationType,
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
    INMATES_LOCAL_DB.unshift(inmate);
    this.admissions.unshift(admission);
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
          ? Number(((nextActiveRecap / targetStatsRecap.totalCapacity) * 100).toFixed(1))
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
            ? Number(((nextTargetActive / targetStats.totalCapacity) * 100).toFixed(1))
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
            ? Number(((nextOrigActive / origStats.totalCapacity) * 100).toFixed(1))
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
            ? Number(((nextTargetActive / targetStats.totalCapacity) * 100).toFixed(1))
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
            ? Number(((nextActive / prevStats.totalCapacity) * 100).toFixed(1))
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
            ? Number(((nextOrigActive / prevOrigStats.totalCapacity) * 100).toFixed(1))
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
            ? Number(((nextDestActive / prevDestStats.totalCapacity) * 100).toFixed(1))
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
    inmate.admission = {
      ...nextAdmission,
      allocationType: input.allocationType || nextAdmission.allocationType || 'DEFINITIVA',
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
      allocationType: input.allocationType || 'DEFINITIVA',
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
      triageAllocation: {
        pavilionId: alloc.pavilionId,
        pavilionName: alloc.pavilionName,
        blockId: alloc.blockId,
        cellId: alloc.cellId,
        allocationType: alloc.allocationType,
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
    inmate.admission = {
      ...inmate.admission,
      allocationType: alloc.allocationType,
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
    const inmate = this.inmates.find((i) => i.inmateId === adm.inmateId);
    if (!inmate) return { success: false, message: 'FUR associada não encontrada.' };

    const nowIso = new Date().toISOString();
    const role = user.assignments.role;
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

  // Momento Zero: Devolução à Procedência por Ferimentos sem Certificado Médico
  registerOriginReturnAdmissionOffline(
    user: PnapUser,
    input: {
      provinceId: ProvinceId;
      establishmentId: string;
      fullName: string;
      matricula?: string;
      mandateNumber: string;
      courtName: string;
      escortingOfficerName: string;
      escortingOfficerRank?: string;
      escortingOfficerOrgan?: string;
      directorReturnOrderRef: string;
      returnReason: string;
    }
  ): { success: boolean; message: string; admission?: AdmissionRecord } {
    const perm = canIssueOriginReturnOrder(user, input.provinceId, input.establishmentId);
    if (!perm.allowed) return { success: false, message: `Acesso Negado: ${perm.reason}` };
    if (!input.directorReturnOrderRef?.trim() || !input.fullName?.trim()) {
      return {
        success: false,
        message: 'Nome do conduzido e referência do despacho de devolução do Diretor são obrigatórios.'
      };
    }

    const nowIso = new Date().toISOString();
    const admissionId = `adm-dev-${Date.now()}`;
    const orderNum =
      input.directorReturnOrderRef.trim() || generateReturnOriginOrderNumber(input.provinceId);

    const record: AdmissionRecord = {
      admissionId,
      inmateId: `DEV-${Date.now()}`,
      fullName: input.fullName.trim(),
      matricula: input.matricula?.trim() || 'DEVOLVIDO',
      provinceId: input.provinceId,
      establishmentId: input.establishmentId,
      courtName: input.courtName.trim() || 'Autoridade Condutora',
      crime: 'Entrada recusada por integridade física sem certificado médico',
      timestamp: nowIso,
      registeredBy: user.profile.fullName,
      mandateNumber: input.mandateNumber.trim() || 'N/D',
      stage: 'DEVOLVIDO_PROCEDENCIA',
      integrityCheck: {
        hasVisibleInjuries: true,
        medicalOriginCertificateAttached: false,
        returnedToOrigin: true,
        directorReturnOrderRef: orderNum,
        returnReason:
          input.returnReason.trim() ||
          'Ferimentos visíveis sem Certificado Médico de procedência (Art. 13.º al. h))',
        escortingOfficerName: input.escortingOfficerName.trim(),
        escortingOfficerRank: input.escortingOfficerRank?.trim(),
        escortingOfficerOrgan: input.escortingOfficerOrgan?.trim(),
        checkedAt: nowIso,
        checkedByUid: user.uid,
        checkedByName: user.profile.fullName
      },
      stageHistory: [
        {
          stage: 'DEVOLVIDO_PROCEDENCIA',
          timestamp: nowIso,
          actorUid: user.uid,
          actorName: user.profile.fullName,
          actorRole: user.assignments.role,
          detail: `Devolução à procedência (${orderNum}) · ${input.escortingOfficerName}`
        }
      ]
    };

    this.admissions.unshift(record);
    this.auditLogs.unshift({
      eventId: `evt-dev-${Date.now()}`,
      timestamp: nowIso,
      userId: user.uid,
      userName: user.profile.fullName,
      userRole: user.assignments.role,
      userScopeProvince: input.provinceId,
      action: 'ADMISSION_RETURNED_TO_ORIGIN_INJURY',
      targetResource: `pnap/admissions/${admissionId}`,
      details: `Devolução à procedência (${orderNum}): ${record.fullName} · Condutor: ${input.escortingOfficerName}.`,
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
          workAptitude: string;
          socioEconomicStatus: string;
          internalConflictsOrCoDefendants?: string;
          observationPavilion30DaysConfirmed: boolean;
          recommendedDefinitiveBlock?: DefinitiveBlockCode;
          isPrimaryOffender?: boolean;
          isPregnant8thMonth?: boolean;
          hasChildUnder3Years?: boolean;
          mandatorySeparationsApplied?: string[];
        }
  ): { success: boolean; message: string; admission?: AdmissionRecord; inmate?: Inmate } {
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

    const recommendedDefinitiveBlock =
      input.recommendedDefinitiveBlock || resolveDefinitiveBlockByCrimeFamily(adm.crimeFamily);
    const observationEndDate = computeSlaDaysDeadline(adm.timestamp, 30).split('T')[0];

    const rehabilitationIntake: AdmissionRehabilitationIntake = {
      familyEnvironment: input.familyEnvironment?.trim() || 'Em levantamento social',
      effectiveEducation: input.effectiveEducation?.trim() || inmate.rehabilitation.educationLevel,
      workAptitude: input.workAptitude?.trim() || 'A definir em observação',
      socioEconomicStatus: input.socioEconomicStatus?.trim() || 'Declarado à entrada',
      ...(input.internalConflictsOrCoDefendants?.trim()
        ? { internalConflictsOrCoDefendants: input.internalConflictsOrCoDefendants.trim() }
        : {}),
      observationPavilion30DaysConfirmed: Boolean(input.observationPavilion30DaysConfirmed ?? true),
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
      recordedByName: user.profile.fullName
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
          detail: `Reabilitação: Receção 30d (até ${observationEndDate}) · Destino ${recommendedDefinitiveBlock}`
        }
      ]
    };

    inmate.rehabilitation = {
      ...inmate.rehabilitation,
      educationLevel: rehabilitationIntake.effectiveEducation,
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
      message: `Entrevista reabilitativa e compartimentação (${recommendedDefinitiveBlock}) gravadas.`,
      admission: updatedAdm,
      inmate
    };
  }

  // Bloco E2: Ofício ao Juiz da Causa / MP (15 a 30 dias)
  manageAdmissionCourtOficioOffline(
    user: PnapUser,
    admissionId: string,
    input: {
      action: 'SEND_OFICIO' | 'REITERATE_15D' | 'RECORD_RESPONSE';
      oficioNumber?: string;
      courtConfirmationNotes?: string;
    }
  ): { success: boolean; message: string; admission?: AdmissionRecord; inmate?: Inmate } {
    const idx = this.admissions.findIndex((a) => a.admissionId === admissionId);
    if (idx < 0) return { success: false, message: 'Registo de internamento não encontrado.' };
    const adm = this.admissions[idx];
    const perm = canManageCourtRequestOficio(user, adm);
    if (!perm.allowed) return { success: false, message: `Acesso Negado: ${perm.reason}` };
    const inmate = this.inmates.find((i) => i.inmateId === adm.inmateId);
    if (!inmate) return { success: false, message: 'FUR associada não encontrada.' };

    const nowIso = new Date().toISOString();
    const currentTask: AdmissionCourtRequestTask = adm.courtRequestTask || {
      status: 'PENDENTE',
      dueAt15Days: computeSlaDaysDeadline(adm.timestamp, 15),
      dueAt30Days: computeSlaDaysDeadline(adm.timestamp, 30)
    };
    const oficioNum =
      input.oficioNumber?.trim() || currentTask.oficioNumber || generateCourtOficioNumber(adm.provinceId);

    const nextTask: AdmissionCourtRequestTask = {
      ...currentTask,
      oficioNumber: oficioNum,
      handledByName: user.profile.fullName,
      ...(input.action === 'SEND_OFICIO'
        ? { status: 'ENVIADO', sentAt: currentTask.sentAt || nowIso }
        : input.action === 'REITERATE_15D'
        ? { status: 'REITERADO_15D', reiterationAt: nowIso }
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
    }
  ): { success: boolean; message: string; admission?: AdmissionRecord; inmate?: Inmate } {
    const idx = this.admissions.findIndex((a) => a.admissionId === admissionId);
    if (idx < 0) return { success: false, message: 'Registo de internamento não encontrado.' };
    const adm = this.admissions[idx];
    const perm = canSignObservationConclusionAct(user, adm);
    if (!perm.allowed) return { success: false, message: `Acesso Negado: ${perm.reason}` };
    const inmate = this.inmates.find((i) => i.inmateId === adm.inmateId);
    if (!inmate) return { success: false, message: 'FUR associada não encontrada.' };

    const nowIso = new Date().toISOString();
    const actNumber = adm.observationConclusionAct?.actNumber || generateObservationActNumber(adm.provinceId);

    const act: AdmissionObservationAct = {
      status: 'CONCLUIDA',
      dueAt30Days: adm.observationConclusionAct?.dueAt30Days || computeSlaDaysDeadline(adm.timestamp, 30),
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
      completedAt: nowIso,
      completedByName: user.profile.fullName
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
    }
  ): { success: boolean; message: string; admission?: AdmissionRecord; inmate?: Inmate } {
    const idx = this.admissions.findIndex((a) => a.admissionId === admissionId);
    if (idx < 0) return { success: false, message: 'Registo de internamento não encontrado.' };
    const adm = this.admissions[idx];
    const perm = canCreateIndividualPlan(user, adm);
    if (!perm.allowed) return { success: false, message: `Acesso Negado: ${perm.reason}` };
    const inmate = this.inmates.find((i) => i.inmateId === adm.inmateId);
    if (!inmate) return { success: false, message: 'FUR associada não encontrada.' };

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
      schoolingGradeOrCourse:
        input.schoolingGradeOrCourse?.trim() ||
        (mandatorySchoolingRequired ? 'Escolaridade obrigatória (<25 anos)' : 'Alfabetização / Formação'),
      trainingActivities: input.trainingActivities?.trim() || 'Formação profissional e cívica',
      leisureOccupation: input.leisureOccupation?.trim() || 'Desporto, leitura e cultura',
      inmateSignedOrFingerprint: Boolean(input.inmateSignedOrFingerprint),
      createdAt: nowIso,
      createdByUid: user.uid,
      createdByName: user.profile.fullName,
      createdByRole: user.assignments.role
    };

    const updatedAdm: AdmissionRecord = {
      ...adm,
      individualPlan: plan,
      stageHistory: [
        ...(adm.stageHistory || []),
        {
          stage: adm.stage || 'HOMOLOGADO',
          timestamp: nowIso,
          actorUid: user.uid,
          actorName: user.profile.fullName,
          actorRole: user.assignments.role,
          detail: `Plano Individual ${planNumber} (${plan.planType})`
        }
      ]
    };

    inmate.admission = {
      ...inmate.admission,
      triageIndividualPlanRef: planNumber
    };
    inmate.rehabilitation = {
      ...inmate.rehabilitation,
      jobAssignment: plan.workshopOrWork,
      coursesEnrolled: Array.from(
        new Set(
          [
            ...(inmate.rehabilitation.coursesEnrolled || []),
            plan.schoolingGradeOrCourse,
            plan.trainingActivities
          ].filter(Boolean)
        )
      )
    };
    inmate.documents.unshift({
      documentId: `doc-pir-${Date.now()}`,
      title: `${plan.planType === 'REABILITACAO_CONDENADO' ? 'Plano Reabilitação' : 'Plano Acompanhamento'} ${planNumber}`,
      type: 'PLANO_INDIVIDUAL',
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
      message: `Plano Individual (${planNumber}) emitido (${plan.planType}).`,
      admission: updatedAdm,
      inmate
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
    MOCK_VISITORS.forEach((mv) => {
      if (this.canOperateProvince(user, mv.provinceId) && !byId.has(mv.visitorId)) {
        byId.set(mv.visitorId, mv);
      }
    });
    return Array.from(byId.values());
  }

  getVisitsFromFursOffline(user: PnapUser): VisitRecord[] {
    const byId = new Map<string, VisitRecord>();
    this.inmates
      .filter((i) => this.canOperateProvince(user, i.provinceId))
      .forEach((inm) => {
        (inm.visits || []).forEach((vst) => {
          byId.set(vst.visitId, {
            visitId: vst.visitId,
            visitorId: vst.visitorId,
            visitorName: vst.visitorName,
            inmateId: inm.inmateId,
            inmateName: inm.profile.fullName,
            provinceId: inm.provinceId,
            establishmentId: inm.establishmentId,
            date: vst.date,
            timeSlot: vst.timeSlot,
            inspectionPassed: vst.inspectionPassed,
            dutyOfficer: vst.dutyOfficer
          });
        });
      });
    MOCK_VISITS.forEach((mv) => {
      if ((!mv.provinceId || this.canOperateProvince(user, mv.provinceId)) && !byId.has(mv.visitId)) {
        byId.set(mv.visitId, mv);
      }
    });
    return Array.from(byId.values()).sort((a, b) => b.date.localeCompare(a.date));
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
      inmateId: inmate.inmateId,
      inmateName: inmate.profile.fullName,
      provinceId: inmate.provinceId,
      establishmentId: inmate.establishmentId,
      date: embeddedVisit.date,
      timeSlot: embeddedVisit.timeSlot,
      inspectionPassed: true,
      dutyOfficer: embeddedVisit.dutyOfficer
    };
    this.notify();
    return {
      success: true,
      message: `Entrada registada diretamente na FUR de ${inmate.profile.fullName}.`,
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
    const warrantCheck = validateWarrantRequirementForRelease(rel.reason, mergedChecklist);
    if (!warrantCheck.valid) {
      return { success: false, message: warrantCheck.message || 'Mandado autenticado obrigatório.' };
    }

    const nowIso = new Date().toISOString();
    const procs = this.getProcessesForInmateOffline(rel.inmateId);
    if (rel.reason === 'LIBERDADE_CONDICIONAL') {
      const lcCheck = validateConditionalParoleEligibilityForExit(inmate, procs, rel.releaseDate);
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

    const remainingActive = procsAfter.filter((p) => p.isActive && p.legalStatus !== 'EXTINTO');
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
              ? Number(((nextActive / prevStats.totalCapacity) * 100).toFixed(1))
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
            ? Number(((nextActive / prevStats.totalCapacity) * 100).toFixed(1))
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
      legalStatus?: JudicialProcess['legalStatus'];
      processPhaseStatus?: ProcessPhaseStatus;
      initialDetentionDate?: string;
      especialComplexidade?: boolean;
      maxAbstractPenaltyYears?: number;
      complexityDispatchRef?: string;
      crimeInadmissivelLc?: boolean;
      crimeGraveTwoThirds?: boolean;
      totalSentenceYears?: number;
      totalSentenceMonths?: number;
      totalSentenceDays?: number;
      diasDetracao?: number;
      detractionIntervals?: DetentionInterval[];
      diasPerdao?: number;
      startDate?: string;
    }
  ): { success: boolean; message: string; inmate?: Inmate; process?: JudicialProcess } {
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

    const idx = INMATES_LOCAL_DB.findIndex((i) => i.inmateId === inmateId);
    if (idx < 0) return { success: false, message: 'FUR não encontrada.' };
    const inmate = INMATES_LOCAL_DB[idx];
    if (!this.canOperateProvince(user, inmate.provinceId)) {
      return { success: false, message: 'Sem jurisdição territorial nesta província.' };
    }

    const nowIso = new Date().toISOString();
    const today = nowIso.split('T')[0];
    const resolvedLegalStatus = input.legalStatus || 'PREVENTIVO';
    const startDate = normalizeIsoDateOnly(input.startDate || today);
    const initialDetentionDate = normalizeIsoDateOnly(
      input.initialDetentionDate || startDate || inmate.admission.admissionDate
    );
    const resolvedPhase: ProcessPhaseStatus =
      input.processPhaseStatus ||
      (resolvedLegalStatus === 'RECORRENTE'
        ? 'PREVENTIVO_RECURSO'
        : resolvedLegalStatus === 'PREVENTIVO'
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
        crimeGraveTwoThirds: Boolean(input.crimeGraveTwoThirds)
      });
      quarterSentenceDate = liq.dataLicenca14 || undefined;
      eligibleParoleDate = liq.dataLc || undefined;
      twoThirdsDate = liq.twoThirdsDate;
      endOfSentenceDate = liq.dataTermoPena;
    }

    const newProcess: JudicialProcess = {
      processId: `proc-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      inmateId,
      provinceId: inmate.provinceId,
      establishmentId: inmate.establishmentId,
      processNumber: input.processNumber.trim(),
      courtName: input.courtName.trim(),
      ...(input.judgeName ? { judgeName: input.judgeName.trim() } : {}),
      crimeCategory: input.crimeCategory.trim(),
      penalCodeArticle: input.penalCodeArticle?.trim() || 'N/D',
      legalStatus: resolvedLegalStatus,
      processPhaseStatus: resolvedPhase,
      initialDetentionDate,
      ...(input.especialComplexidade ? { especialComplexidade: true } : {}),
      ...(input.maxAbstractPenaltyYears !== undefined
        ? { maxAbstractPenaltyYears: Number(input.maxAbstractPenaltyYears) }
        : {}),
      ...(input.complexityDispatchRef?.trim()
        ? { complexityDispatchRef: input.complexityDispatchRef.trim() }
        : {}),
      ...(input.crimeInadmissivelLc ? { crimeInadmissivelLc: true } : {}),
      ...(input.crimeGraveTwoThirds ? { crimeGraveTwoThirds: true } : {}),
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
      ...(endOfSentenceDate ? { endOfSentenceDate } : {}),
      isActive: true,
      updatedAt: nowIso,
      updatedBy: user.profile.fullName
    };

    const existing = this.getProcessesForInmateOffline(inmateId);
    const nextProcs = [...existing, newProcess];
    this.judicialProcessesByInmate[inmateId] = nextProcs;

    const synced = syncOfflineInmateWithPenalDeadlines(inmate, nextProcs);
    synced.version = (inmate.version || 1) + 1;
    synced.updatedAt = nowIso;
    synced.updatedBy = user.profile.fullName;
    INMATES_LOCAL_DB[idx] = synced;
    this.syncNationalIndexFromInmate(synced);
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
    const idx = INMATES_LOCAL_DB.findIndex((i) => i.inmateId === inmateId);
    if (idx < 0) return { success: false, message: 'FUR não encontrada.' };
    const inmate = INMATES_LOCAL_DB[idx];
    const procs = this.getProcessesForInmateOffline(inmateId);
    const targetProc = procs.find((p) => p.processId === processId);
    if (!targetProc || !targetProc.isActive) {
      return { success: false, message: 'Processo ativo não encontrado.' };
    }
    const nowIso = new Date().toISOString();
    const updatedProc: JudicialProcess = {
      ...targetProc,
      legalStatus: 'EXTINTO',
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
    INMATES_LOCAL_DB[idx] = synced;
    this.syncNationalIndexFromInmate(synced);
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
      maintenanceDispatchRef?: string;
      excessJudgeDecisionRef?: string;
      excessOficioRef?: string;
      especialComplexidade?: boolean;
      maxAbstractPenaltyYears?: number;
      complexityDispatchRef?: string;
    }
  ): { success: boolean; message: string; inmate?: Inmate; process?: JudicialProcess } {
    if (input.especialComplexidade !== undefined) {
      const check = validateEspecialComplexidade({
        especialComplexidade: input.especialComplexidade,
        maxAbstractPenaltyYears: input.maxAbstractPenaltyYears,
        complexityDispatchRef: input.complexityDispatchRef
      });
      if (!check.allowed) return { success: false, message: check.message || 'Complexidade inválida.' };
    }
    if (input.targetMilestone && !input.maintenanceDispatchRef?.trim()) {
      return {
        success: false,
        message: 'Avanço de marco processual exige referência do despacho judicial de manutenção.'
      };
    }

    const idx = INMATES_LOCAL_DB.findIndex((i) => i.inmateId === inmateId);
    if (idx < 0) return { success: false, message: 'FUR não encontrada.' };
    const inmate = INMATES_LOCAL_DB[idx];
    const procs = this.getProcessesForInmateOffline(inmateId);
    const targetProc = procs.find((p) => p.processId === processId && p.isActive);
    if (!targetProc) return { success: false, message: 'Processo ativo não encontrado.' };

    const nowIso = new Date().toISOString();
    const updatedProc: JudicialProcess = { ...targetProc };
    const notes: string[] = [];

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
      updatedProc.legalStatus = spec.nextLegalStatus;
      updatedProc.maintenanceDispatchRef = input.maintenanceDispatchRef!.trim();
      delete updatedProc.excessJudgeDecisionRef;
      notes.push(`${spec.label} · Despacho ${updatedProc.maintenanceDispatchRef}`);
    }

    updatedProc.updatedAt = nowIso;
    updatedProc.updatedBy = user.profile.fullName;

    const nextProcs = procs.map((p) => (p.processId === processId ? updatedProc : p));
    this.judicialProcessesByInmate[inmateId] = nextProcs;

    const synced = syncOfflineInmateWithPenalDeadlines(inmate, nextProcs);
    synced.version = (inmate.version || 1) + 1;
    synced.updatedAt = nowIso;
    synced.updatedBy = user.profile.fullName;
    INMATES_LOCAL_DB[idx] = synced;
    this.syncNationalIndexFromInmate(synced);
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
      dispatchRef: string;
    }
  ): { success: boolean; message: string; inmate?: Inmate; process?: JudicialProcess } {
    if (!input.dispatchRef?.trim()) {
      return { success: false, message: 'Informe a referência do diploma/despacho.' };
    }
    const idx = INMATES_LOCAL_DB.findIndex((i) => i.inmateId === inmateId);
    if (idx < 0) return { success: false, message: 'FUR não encontrada.' };
    const inmate = INMATES_LOCAL_DB[idx];
    const procs = this.getProcessesForInmateOffline(inmateId);
    const targetProc = procs.find((p) => p.processId === processId && p.isActive);
    if (!targetProc) return { success: false, message: 'Processo ativo não encontrado.' };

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
      crimeGraveTwoThirds: nextGrave
    });

    const updatedProc: JudicialProcess = {
      ...targetProc,
      diasPerdao: nextPerdao,
      diasDetracao: nextDetracao,
      ...(merged.mergedIntervals.length > 0 ? { detractionIntervals: merged.mergedIntervals } : {}),
      crimeInadmissivelLc: nextInadmissivel,
      crimeGraveTwoThirds: nextGrave,
      ...(liq.dataLicenca14 ? { quarterSentenceDate: liq.dataLicenca14 } : {}),
      eligibleParoleDate: liq.dataLc || '',
      ...(liq.twoThirdsDate ? { twoThirdsDate: liq.twoThirdsDate } : {}),
      endOfSentenceDate: liq.dataTermoPena,
      updatedAt: nowIso,
      updatedBy: user.profile.fullName
    };

    const nextProcs = procs.map((p) => (p.processId === processId ? updatedProc : p));
    this.judicialProcessesByInmate[inmateId] = nextProcs;

    const synced = syncOfflineInmateWithPenalDeadlines(inmate, nextProcs);
    synced.version = (inmate.version || 1) + 1;
    synced.updatedAt = nowIso;
    synced.updatedBy = user.profile.fullName;
    INMATES_LOCAL_DB[idx] = synced;
    this.syncNationalIndexFromInmate(synced);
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
    const idx = INMATES_LOCAL_DB.findIndex((i) => i.inmateId === inmateId);
    if (idx < 0) return { success: false, message: 'FUR não encontrada.' };
    const inmate = INMATES_LOCAL_DB[idx];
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
    INMATES_LOCAL_DB[idx] = synced;
    this.syncNationalIndexFromInmate(synced);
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
    const idx2 = INMATES_LOCAL_DB.findIndex((i) => i.inmateId === inmate.inmateId);
    if (idx2 >= 0) INMATES_LOCAL_DB[idx2] = inmate;
    this.syncNationalIndexFromInmate(inmate);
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
              ? Number(((nextActive / prevStats.totalCapacity) * 100).toFixed(1))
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
    this.notify();
    return {
      success: true,
      message: `Condução cancelada (${cond.status} -> CANCELADA).`,
      conduction: updated
    };
  }
}

export const pnapStore = new PnapStoreService();
