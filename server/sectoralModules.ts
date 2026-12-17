import type { Firestore } from 'firebase-admin/firestore';
import type {
  AdmissionRecord,
  AtendimentoClinico,
  AuditLogEvent,
  DisciplinaryDocumentRef,
  DisciplinaryIsolationState,
  DisciplinaryProcessState,
  DisciplinaryReclusoHearing,
  DisciplinarySanctionType,
  DisciplinarySeverity,
  DisciplinaryWitness,
  EstablishmentProfile,
  ExternalConductionRecord,
  HealthAlertSummary,
  HealthOperationalCounters,
  HealthRecord,
  HealthWorkspaceInmateSummary,
  Inmate,
  InmateIncident,
  InmateVisit,
  InmateVisitor,
  IsolationHealthTask,
  JudicialCommunicationRecord,
  JudicialCommunicationStatus,
  JudicialCommunicationType,
  JudicialProcess,
  MatriculaEnsinoFormacao,
  ModalidadeEnsinoFormacao,
  NationalInmateIndexItem,
  ParecerReabilitacao,
  ParecerReabilitacaoEstado,
  PenalControlWorkspaceKpis,
  PlanoIndividualReabilitacao,
  PlanoIndividualVersao,
  PnapCatalog,
  PnapUser,
  Prescricao,
  PriorityClinicalFollowUp,
  PriorityClinicalFollowUpHistoryEntry,
  PriorityFollowUpCategory,
  PriorityFollowUpLevel,
  PriorityFollowUpStatus,
  PrisonRegime,
  ProcessoDisciplinar,
  ProvinceId,
  RegistoTrabalhoOficina,
  RehabilitationWorkspaceKpis,
  ReleaseRecord,
  SanitaryInspectionChecklist,
  SanitaryInspectionRecord,
  SolicitacaoSaidaMedica,
  TipoAtendimentoClinico,
  TipoEntidadeTrabalho,
  TipoSolicitacaoSaidaMedica,
  TriagemEntradaSaude,
  UserRole,
  VisitRecord,
  VisitorRecord,
  WorkFitnessConclusion,
  WorkFitnessEvaluationRecord,
  WorkFitnessProjection,
  WorkFitnessQueueItem
} from '../src/types/pnap';
import { buildIndexSearchText, buildVisitorKeywords } from '../src/utils/inmateSearch';
import { buildUnifiedMovementRecord } from '../src/utils/movementLedger';
import {
  applyAtomicAllocationHistoryCloseAndOpen,
  moveInmateBetweenCellsAtomic,
  normalizePrisonRegime,
  validateInternalCellCompatibility
} from '../src/utils/internalMovementEngine';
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
} from '../src/utils/disciplinaryWorkflow';
import {
  applyOperationalHealthFlagsToInmate,
  buildAutoTriagemEntrada72h,
  canUserScopeHealthRecord,
  computeHealthOperationalCounters,
  computeWorkFitnessQueue,
  sanitizeHealthCountersResponse,
  sanitizeSanitaryInspectionsList,
  validatePriorityFollowUpPayload,
  validateSanitaryInspectionPayload,
  validateTriagemEntradaPayload,
  validateWorkFitnessPayload
} from '../src/utils/healthWorkflow';
import {
  buildConductionFurSnapshot,
  validateExternalConductionSubmission
} from '../src/utils/externalConductionEngine';
import { generateIndividualPlanNumber } from '../src/utils/admissionWorkflow';
import {
  buildBoundedOperationIds,
  canManageRehabActivitiesAndOpinions,
  canManageRehabPlan,
  canUserScopeRehab,
  computeEducationPriorityFlags,
  computeRehabWorkspaceKpis,
  resolvePlanKindForInmate,
  validateWorkRegistrationPayload
} from '../src/utils/rehabilitationWorkflow';
import {
  DEFAULT_LC_OPERATIONAL_PREP_DAYS,
  evaluateInmatePenalDeadlinesSummary
} from '../src/utils/penalDeadlinesEngine';
import {
  isInmateInUserScope,
  resolveScopeEnvelope
} from '../src/utils/scopePolicy';
import {
  canAccessClinicalRecords,
  canManagePenalControl,
  canOperateEstablishment,
  canOperateProvince,
  canRegisterPhysicalMovement
} from './rbac';
import { isVisitInsideUnit, normalizeVisitorBi } from '../src/utils/visitUtils';
import {
  StateMachineError,
  assertExpectedVersion,
  normalizeIdSegment,
  resolveEffectiveCustodyState,
  type ActorContext
} from './stateMachine';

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
    epId?: string;
    actorUserId?: string;
    docRef?: string;
    event?: string;
  }
): AuditLogEvent {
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
    details: params.details,
    ipAddress: actor.ipAddress,
    jurisdictionStatus: params.jurisdictionStatus || 'AUTHORIZED',
    ...(params.previousState ? { previousState: params.previousState } : {}),
    ...(params.newState ? { newState: params.newState } : {}),
    ...(params.expectedVersion !== undefined ? { expectedVersion: params.expectedVersion } : {}),
    ...(params.resultingVersion !== undefined ? { resultingVersion: params.resultingVersion } : {}),
    ...(params.furId ? { furId: params.furId } : {}),
    ...(params.epId ? { epId: params.epId } : {}),
    ...(params.actorUserId ? { actorUserId: params.actorUserId } : {}),
    ...(params.docRef ? { docRef: params.docRef } : {}),
    ...(params.event ? { event: params.event } : {})
  };
}

/**
 * Melhoria 6: Redação de dados clínicos sensíveis quando o solicitante NÃO é HEALTH_SPECIALIST.
 * Mantém apenas projeções operacionais não-clínicas (healthAlerts, alergias críticas e dieta).
 */
export function redactInmateClinicalData(inmate: Inmate, callerRole: UserRole): Inmate {
  if (callerRole === 'HEALTH_SPECIALIST') {
    return inmate;
  }
  const rawWf = inmate.healthAlerts?.workFitness;
  const sanitizedWorkFitness: WorkFitnessProjection | undefined = rawWf
    ? {
        status: rawWf.status,
        ...(rawWf.functionalRestrictions ? { functionalRestrictions: rawWf.functionalRestrictions } : {}),
        ...(rawWf.evaluatedAt ? { evaluatedAt: rawWf.evaluatedAt } : {}),
        ...(rawWf.nextReviewAt ? { nextReviewAt: rawWf.nextReviewAt } : {}),
        evaluatedByRole: 'HEALTH_SPECIALIST',
        updatedAt: rawWf.updatedAt,
        ...(rawWf.historyCount !== undefined ? { historyCount: rawWf.historyCount } : {})
      }
    : undefined;
  const nextHealthAlerts = inmate.healthAlerts
    ? {
        ...inmate.healthAlerts,
        ...(sanitizedWorkFitness ? { workFitness: sanitizedWorkFitness } : {})
      }
    : undefined;
  if (nextHealthAlerts && !sanitizedWorkFitness) {
    delete nextHealthAlerts.workFitness;
  }

  return {
    ...inmate,
    ...(nextHealthAlerts ? { healthAlerts: nextHealthAlerts } : {}),
    health: {
      bloodType: '[Reservado a Saúde]',
      chronicDiseases: [],
      allergies: inmate.healthAlerts?.allergyFlags || [],
      dailyMedication: [],
      mentalHealthStatus: '[SIGILO CLÍNICO — ACESSO RESTRITO A HEALTH_SPECIALIST]',
      lastMedicalCheckup: inmate.health?.lastMedicalCheckup || '',
      dietaryRestrictions:
        (inmate.healthAlerts?.dietFlags || []).join(', ') || 'Comum'
    }
  };
}

/**
 * MÓDULO SAÚDE (Sigilo Clínico estrito a HEALTH_SPECIALIST)
 */
export async function listHealthRecords(
  db: Firestore,
  actor: ActorContext,
  inmateId: string
): Promise<{
  records: HealthRecord[];
  healthAlerts?: HealthAlertSummary;
  workFitnessRecords: WorkFitnessEvaluationRecord[];
  priorityFollowUps: PriorityClinicalFollowUp[];
}> {
  const inmateRef = db.collection('pnap_inmates').doc(inmateId);
  const inmateSnap = await inmateRef.get();
  if (!inmateSnap.exists) {
    throw new StateMachineError(404, 'INMATE_NOT_FOUND', 'Ficha Única do recluso não encontrada.');
  }

  const inmate = inmateSnap.data() as Inmate;
  const recordsSnap = await inmateRef.collection('health_records').get();
  const records = recordsSnap.docs
    .map((d) => d.data() as HealthRecord)
    .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt));

  const workFitnessRecords = records
    .filter((r) => r.recordKind === 'WORK_FITNESS' && r.workFitnessData)
    .map((r) => r.workFitnessData!)
    .sort((a, b) => (b.evaluatedAt || b.recordedAt).localeCompare(a.evaluatedAt || a.recordedAt));

  const priorityFollowUps = records
    .filter((r) => r.recordKind === 'PRIORITY_FOLLOWUP' && r.priorityFollowUpData)
    .map((r) => r.priorityFollowUpData!)
    .sort((a, b) => (b.updatedAt || b.recordedAt).localeCompare(a.updatedAt || a.recordedAt));

  await db
    .collection('pnap_audit_logs')
    .doc(uniqueId('evt'))
    .set(
      cleanUndefined(
        buildAuditRecord(actor, {
          action: 'CLINICAL_RECORDS_ACCESSED',
          targetResource: `pnap/inmates/${inmateId}/health_records`,
          details: `Consulta clínica autorizada por especialista de saúde à FUR ${inmate.profile.matricula}.`
        })
      )
    );

  return { records, healthAlerts: inmate.healthAlerts, workFitnessRecords, priorityFollowUps };
}

export async function recordClinicalEvaluationTransactional(
  db: Firestore,
  actor: ActorContext,
  inmateId: string,
  input: {
    bloodType?: string;
    clinicalDiagnosis: string;
    chronicDiseases?: string[];
    prescribedMedication?: string[];
    mentalHealthNotes?: string;
    clinicalObservations?: string;
    triageOutcome: HealthRecord['triageOutcome'];
    infectiousRisk?: boolean;
    suicideRisk?: boolean;
    mobilityRestricted?: boolean;
    allergyFlags?: string[];
    dietFlags?: string[];
    expectedVersion?: number;
  }
): Promise<{
  record: HealthRecord;
  healthAlerts: HealthAlertSummary;
  version: number;
}> {
  if (!input.clinicalDiagnosis?.trim()) {
    throw new StateMachineError(
      400,
      'MISSING_CLINICAL_DIAGNOSIS',
      'O diagnóstico ou resumo clínico é obrigatório para o prontuário.'
    );
  }
  const validOutcomes: HealthRecord['triageOutcome'][] = [
    'APTO_COMUM',
    'ISOLAMENTO_SANITARIO',
    'ENFERMARIA',
    'HOSPITAL_EXTERNO'
  ];
  if (!validOutcomes.includes(input.triageOutcome)) {
    throw new StateMachineError(
      400,
      'INVALID_TRIAGE_OUTCOME',
      'Resultado de triagem clínica inválido.'
    );
  }

  return db.runTransaction(async (tx) => {
    const inmateRef = db.collection('pnap_inmates').doc(inmateId);
    const inmateSnap = await tx.get(inmateRef);
    if (!inmateSnap.exists) {
      throw new StateMachineError(404, 'INMATE_NOT_FOUND', 'Ficha Única do recluso não encontrada.');
    }

    const inmate = inmateSnap.data() as Inmate;
    const currentVersion = assertExpectedVersion(inmate, input.expectedVersion);
    const custodyState = resolveEffectiveCustodyState(inmate);

    if (custodyState === 'FALECIDO') {
      throw new StateMachineError(
        409,
        'INMATE_DECEASED',
        'Não é possível registar avaliação clínica em recluso FALECIDO.'
      );
    }

    const nowIso = new Date().toISOString();
    const recordId = uniqueId('hr');
    const healthRecord: HealthRecord = {
      recordId,
      inmateId,
      provinceId: inmate.provinceId,
      establishmentId: inmate.establishmentId,
      ...(input.bloodType ? { bloodType: input.bloodType.trim() } : {}),
      clinicalDiagnosis: input.clinicalDiagnosis.trim(),
      chronicDiseases: Array.isArray(input.chronicDiseases)
        ? input.chronicDiseases.map((s) => String(s).trim()).filter(Boolean)
        : [],
      prescribedMedication: Array.isArray(input.prescribedMedication)
        ? input.prescribedMedication.map((s) => String(s).trim()).filter(Boolean)
        : [],
      mentalHealthNotes: String(input.mentalHealthNotes || '').trim() || 'Sem notas psiquiátricas',
      clinicalObservations: String(input.clinicalObservations || '').trim(),
      triageOutcome: input.triageOutcome,
      recordedByUid: actor.user.uid,
      recordedByName: actor.user.profile.fullName,
      recordedAt: nowIso
    };

    const allergyFlags = Array.isArray(input.allergyFlags)
      ? input.allergyFlags.map((s) => String(s).trim()).filter(Boolean)
      : [];
    const dietFlags = Array.isArray(input.dietFlags)
      ? input.dietFlags.map((s) => String(s).trim()).filter(Boolean)
      : [];
    const infectiousRisk = Boolean(
      input.infectiousRisk || input.triageOutcome === 'ISOLAMENTO_SANITARIO'
    );
    const suicideRisk = Boolean(input.suicideRisk);
    const mobilityRestricted = Boolean(input.mobilityRestricted);
    const specialUnitRecommended = input.triageOutcome !== 'APTO_COMUM';

    const healthAlerts: HealthAlertSummary = {
      hasActiveAlerts:
        infectiousRisk ||
        suicideRisk ||
        mobilityRestricted ||
        specialUnitRecommended ||
        allergyFlags.length > 0 ||
        dietFlags.length > 0,
      infectiousRisk,
      suicideRisk,
      mobilityRestricted,
      allergyFlags,
      dietFlags,
      specialUnitRecommended,
      clinicalReferralPriority:
        inmate.healthAlerts?.clinicalReferralPriority || 'ROTINA_24H',
      initialScreeningStatus: 'AVALIADO_SAUDE',
      confidentialityAcknowledged: true,
      lastTriagedAt: nowIso.split('T')[0],
      ...(inmate.healthAlerts?.workFitness ? { workFitness: inmate.healthAlerts.workFitness } : {})
    };

    const nextVersion = currentVersion + 1;
    // Na raiz da FUR gravamos apenas projeção não-clínica (zero patologias/medicação sensível)
    const updatedInmate: Inmate = {
      ...inmate,
      healthAlerts,
      health: {
        bloodType: input.bloodType?.trim() || inmate.health?.bloodType || 'N/D',
        chronicDiseases: [],
        allergies: allergyFlags,
        dailyMedication: [],
        mentalHealthStatus: '[SIGILO CLÍNICO — SUBCOLEÇÃO ISOLADA]',
        lastMedicalCheckup: nowIso.split('T')[0],
        dietaryRestrictions: dietFlags.join(', ') || 'Sem restrições especiais'
      },
      version: nextVersion,
      updatedAt: nowIso,
      updatedBy: actor.user.profile.fullName
    };

    tx.set(inmateRef.collection('health_records').doc(recordId), cleanUndefined(healthRecord));
    tx.set(inmateRef, cleanUndefined(updatedInmate));

    // Auditoria não expõe diagnóstico clínico (apenas metadados de triagem e versão)
    const auditEvt = buildAuditRecord(actor, {
      action: 'CLINICAL_TRIAGE_RECORDED',
      targetResource: `pnap/inmates/${inmateId}/health_records/${recordId}`,
      details: `Avaliação clínica registada por ${actor.user.profile.fullName} (Resultado: ${healthRecord.triageOutcome} | Alertas operacionais projetados: ${healthAlerts.hasActiveAlerts ? 'SIM' : 'NÃO'}).`,
      expectedVersion: currentVersion,
      resultingVersion: nextVersion
    });
    tx.set(db.collection('pnap_audit_logs').doc(auditEvt.eventId), cleanUndefined(auditEvt));

    return { record: healthRecord, healthAlerts, version: nextVersion };
  });
}

/**
 * MÓDULO REABILITAÇÃO, CLASSIFICAÇÃO & ALOJAMENTO COMPATÍVEL
 */
export async function updateRehabilitationTransactional(
  db: Firestore,
  actor: ActorContext,
  inmateId: string,
  input: {
    educationLevel?: string;
    coursesEnrolled?: string[];
    jobAssignment?: string;
    meritPoints?: number;
    conductClassification?: Inmate['rehabilitation']['conductClassification'];
    riskLevel?: Inmate['rehabilitation']['riskLevel'];
    cellCompatibilityFlags?: string[];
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
    targetPavilionId?: string;
    targetBlockId?: string;
    targetCellId?: string;
    securityOverride?: boolean;
    expectedVersion?: number;
  }
): Promise<{ inmate: Inmate }> {
  return db.runTransaction(async (tx) => {
    const inmateRef = db.collection('pnap_inmates').doc(inmateId);
    const inmateSnap = await tx.get(inmateRef);
    if (!inmateSnap.exists) {
      throw new StateMachineError(404, 'INMATE_NOT_FOUND', 'Ficha Única do recluso não encontrada.');
    }

    const inmate = inmateSnap.data() as Inmate;
    const currentVersion = assertExpectedVersion(inmate, input.expectedVersion);
    const custodyState = resolveEffectiveCustodyState(inmate);

    if (custodyState === 'LIBERTADO' || custodyState === 'FALECIDO') {
      throw new StateMachineError(
        409,
        'INMATE_TERMINAL_STATE',
        `Reabilitação rejeitada: Recluso encontra-se em estado terminal (${custodyState}).`
      );
    }

    const estRef = db.collection('pnap_establishments').doc(inmate.establishmentId);
    const indexRef = db.collection('pnap_national_inmate_index').doc(inmateId);
    const unitInmatesQuery = db
      .collection('pnap_inmates')
      .where('establishmentId', '==', inmate.establishmentId);
    const [estSnap, indexSnap, unitInmatesSnap] = await Promise.all([
      tx.get(estRef),
      tx.get(indexRef),
      tx.get(unitInmatesQuery)
    ]);

    const nextRiskLevel = input.riskLevel ?? inmate.rehabilitation?.riskLevel;
    let nextPavilionId = inmate.pavilionId;
    let nextBlockId = inmate.blockId;
    let nextCellId = inmate.cellId;
    let resolvedCellCode = inmate.cellId;
    let nextPhysicalLabel = inmate.admission?.physicalLocationLabel;
    let nextAllocationHistory = inmate.admission?.allocationHistory;
    let healthSafetyNote = '';
    let updatedEst: EstablishmentProfile | null = null;
    const nowIso = new Date().toISOString();

    const canDirectorOverride =
      actor.user.assignments.role === 'ESTABLISHMENT_DIRECTOR' ||
      actor.user.assignments.role === 'PROVINCIAL_COMMAND' ||
      actor.user.assignments.role === 'CENTRAL_ADMIN';

    if (input.youngAdultAdultCellOverride && !canDirectorOverride) {
      throw new StateMachineError(
        403,
        'FORBIDDEN',
        'Apenas o Diretor do Estabelecimento ou Comando pode autorizar exceção etária (16–21 anos) no Plano Individual.'
      );
    }

    const allInmatesInUnit = unitInmatesSnap.docs.map((d) => d.data() as Inmate);

    if (input.targetCellId && input.targetCellId !== inmate.cellId) {
      if (custodyState !== 'ATIVO_NA_UNIDADE') {
        throw new StateMachineError(
          409,
          'CELL_CHANGE_REQUIRES_ACTIVE_CUSTODY',
          `Realojamento de cela exige custódia ATIVO_NA_UNIDADE (atual: ${custodyState}).`
        );
      }
      if (!estSnap.exists) {
        throw new StateMachineError(
          404,
          'ESTABLISHMENT_NOT_FOUND',
          'Estabelecimento do recluso não encontrado.'
        );
      }

      const est = estSnap.data() as EstablishmentProfile;
      let targetPav = est.pavilions?.[0];
      let targetBlk = targetPav?.blocks?.[0];
      let targetCell = targetBlk?.cells?.[0];
      let foundTarget = false;

      for (const pav of est.pavilions || []) {
        if (input.targetPavilionId && pav.pavilionId !== input.targetPavilionId) continue;
        for (const blk of pav.blocks || []) {
          if (input.targetBlockId && blk.blockId !== input.targetBlockId) continue;
          const match = (blk.cells || []).find(
            (c) => c.cellId === input.targetCellId || c.code === input.targetCellId
          );
          if (match) {
            targetPav = pav;
            targetBlk = blk;
            targetCell = match;
            foundTarget = true;
            break;
          }
        }
        if (foundTarget) break;
      }

      if (!foundTarget || !targetPav || !targetBlk || !targetCell) {
        throw new StateMachineError(
          400,
          'CELL_NOT_FOUND',
          `Cela "${input.targetCellId}" não encontrada em ${est.name}.`
        );
      }

      if (
        nextRiskLevel === 'MAXIMO' &&
        targetCell.securityLevel === 'MINIMA' &&
        !input.securityOverride
      ) {
        throw new StateMachineError(
          422,
          'CELL_SECURITY_MISMATCH',
          `Incompatibilidade de segurança: recluso de risco MAXIMO não pode ser alocado à cela ${targetCell.code} (segurança MINIMA) sem autorização de Direção.`
        );
      }

      const compatibility = validateInternalCellCompatibility({
        est,
        inmate,
        allInmatesInUnit,
        targetPavilion: targetPav,
        targetBlock: targetBlk,
        targetCell,
        movInternaTipo: 'MUDANCA_CELA_PAVILHAO',
        directorYoungAdultOverride: input.youngAdultAdultCellOverride,
        directorOverrideReason: input.youngAdultOverrideReason
      });

      if (!compatibility.valid) {
        throw new StateMachineError(
          422,
          'CELL_COMPATIBILITY_VIOLATION',
          compatibility.message || 'Cela incompatível pelas regras de separação (Art. 17.º–18.º NEP).',
          { violatedRules: compatibility.violatedRules }
        );
      }

      if (compatibility.capacityWarning) {
        healthSafetyNote = ` · ${compatibility.capacityWarning}`;
      }

      const atomic = moveInmateBetweenCellsAtomic({
        est,
        inmateId,
        targetPavilionId: targetPav.pavilionId,
        targetBlockId: targetBlk.blockId,
        targetCellId: targetCell.cellId
      });
      if (!atomic) {
        throw new StateMachineError(500, 'ATOMIC_CELL_MOVE_FAILED', 'Falha ao realojar cela.');
      }

      updatedEst = atomic.updatedEst;
      nextPavilionId = targetPav.pavilionId;
      nextBlockId = targetBlk.blockId;
      nextCellId = targetCell.cellId;
      resolvedCellCode = targetCell.code;
      nextPhysicalLabel = atomic.physicalLocationLabel;
      nextAllocationHistory = applyAtomicAllocationHistoryCloseAndOpen({
        existingHistory: inmate.admission?.allocationHistory,
        inmate,
        movInternaTipo: 'MUDANCA_CELA_PAVILHAO',
        pavilionId: targetPav.pavilionId,
        pavilionName: targetPav.name,
        blockId: targetBlk.blockId,
        blockName: targetBlk.name,
        cellId: targetCell.cellId,
        cellCode: targetCell.code,
        regime: normalizePrisonRegime(inmate.admission?.penalRegime),
        startedAt: nowIso,
        reason: 'Realojamento por Classificação / Reabilitação',
        documentNumber: `REAB-${nowIso.split('T')[0]}`,
        authorizedByUid: actor.user.uid,
        authorizedByName: actor.user.profile.fullName,
        directorOverrideReason: input.youngAdultOverrideReason?.trim()
      });
    }

    const nextVersion = currentVersion + 1;

    const updatedInmate: Inmate = {
      ...inmate,
      pavilionId: nextPavilionId,
      blockId: nextBlockId,
      cellId: nextCellId,
      ...(updatedEst
        ? {
            admission: {
              ...inmate.admission,
              physicalLocationLabel: nextPhysicalLabel,
              allocationHistory: nextAllocationHistory
            }
          }
        : {}),
      rehabilitation: {
        ...inmate.rehabilitation,
        ...(input.educationLevel !== undefined ? { educationLevel: input.educationLevel.trim() } : {}),
        ...(input.coursesEnrolled !== undefined ? { coursesEnrolled: input.coursesEnrolled } : {}),
        ...(input.jobAssignment !== undefined ? { jobAssignment: input.jobAssignment.trim() } : {}),
        ...(input.meritPoints !== undefined ? { meritPoints: Number(input.meritPoints) } : {}),
        ...(input.conductClassification !== undefined
          ? { conductClassification: input.conductClassification }
          : {}),
        ...(nextRiskLevel !== undefined ? { riskLevel: nextRiskLevel } : {}),
        ...(input.cellCompatibilityFlags !== undefined
          ? { cellCompatibilityFlags: input.cellCompatibilityFlags }
          : {}),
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
      },
      postInstitutional: {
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
      },
      version: nextVersion,
      updatedAt: nowIso,
      updatedBy: actor.user.profile.fullName
    };

    tx.set(inmateRef, cleanUndefined(updatedInmate));
    if (updatedEst) {
      tx.set(estRef, cleanUndefined(updatedEst));
    }
    if (indexSnap.exists) {
      const idx = indexSnap.data() as NationalInmateIndexItem;
      const mergedIdx: NationalInmateIndexItem = {
        ...idx,
        pavilionName: nextPavilionId,
        cellCode: resolvedCellCode,
        version: nextVersion,
        lastUpdated: nowIso
      };
      mergedIdx.searchText = buildIndexSearchText(mergedIdx);
      tx.set(indexRef, cleanUndefined(mergedIdx));
    }

    const auditEvt = buildAuditRecord(actor, {
      action: 'INMATE_REHABILITATION_UPDATED',
      targetResource: `pnap/inmates/${inmateId}`,
      details: `Classificação/Reabilitação atualizada (${inmate.profile.fullName} · Risco: ${nextRiskLevel || 'N/D'} · Parecer: ${updatedInmate.rehabilitation.rehabOpinion || 'N/D'} · Conduta: ${updatedInmate.rehabilitation.conductClassification}${updatedEst ? ` · Realojado para cela ${resolvedCellCode}` : ''}${healthSafetyNote}).`,
      expectedVersion: currentVersion,
      resultingVersion: nextVersion
    });
    tx.set(db.collection('pnap_audit_logs').doc(auditEvt.eventId), cleanUndefined(auditEvt));

    if (updatedEst) {
      const cellMove = buildUnifiedMovementRecord({
        movementId: uniqueId('mov'),
        inmateId,
        inmateName: inmate.profile.fullName,
        matricula: inmate.profile.matricula,
        provinceId: inmate.provinceId,
        establishmentId: inmate.establishmentId,
        type: 'MUDANCA_CELA_PAVILHAO',
        operationCategory: 'MOVIMENTACAO_INTERNA',
        internalMovementType: 'MUDANCA_CELA_PAVILHAO',
        legalBasis: 'Realojamento por Classificação / Reabilitação',
        originProvinceId: inmate.provinceId,
        originEstablishmentId: inmate.establishmentId,
        originPavilionId: inmate.pavilionId,
        originBlockId: inmate.blockId,
        originCellId: inmate.cellId,
        documentNumber: `REAB-${nowIso.split('T')[0]}`,
        authorityOrEscort: actor.user.profile.fullName,
        destinationLabel: `${updatedEst.name} · Cela ${resolvedCellCode}`,
        targetProvinceId: inmate.provinceId,
        targetEstablishmentId: inmate.establishmentId,
        targetPavilionId: nextPavilionId,
        targetBlockId: nextBlockId,
        targetCellId: nextCellId,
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
        notes: `Risco: ${nextRiskLevel || 'N/D'} · Conduta: ${updatedInmate.rehabilitation.conductClassification}`
      });
      tx.set(db.collection('pnap_movements').doc(cellMove.movementId), cleanUndefined(cellMove));
    }

    return { inmate: updatedInmate };
  });
}

/**
 * MÓDULO INCIDENTES & SANÇÕES DISCIPLINARES (Bloqueio automático de visitas se aplicável)
 */
export async function registerIncidentAndSanctionTransactional(
  db: Firestore,
  actor: ActorContext,
  inmateId: string,
  input: {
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
    expectedVersion?: number;
  }
): Promise<{ inmate: Inmate; incident: InmateIncident }> {
  const validTypes: InmateIncident['type'][] = [
    'TENTATIVA_FUGA',
    'AGRESSAO',
    'POSSE_ILICITA',
    'DESOBEDIENCIA',
    'OUTRO'
  ];
  const validSeverities: InmateIncident['severity'][] = ['BAIXA', 'MEDIA', 'ALTA', 'CRITICA'];
  if (
    !validTypes.includes(input.type) ||
    !validSeverities.includes(input.severity) ||
    !input.description?.trim() ||
    !input.actionsTaken?.trim()
  ) {
    throw new StateMachineError(
      400,
      'INVALID_INCIDENT_DATA',
      'Tipo, gravidade, descrição e providências tomadas são obrigatórios.'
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
    const currentVersion = assertExpectedVersion(inmate, input.expectedVersion);
    const nowIso = new Date().toISOString();
    const incidentDate = input.date?.trim() || nowIso.split('T')[0];
    const source: 'INTERNO' | 'VISITA' = input.source === 'VISITA' ? 'VISITA' : 'INTERNO';

    const incident: InmateIncident = {
      incidentId: uniqueId('inc'),
      date: incidentDate,
      type: input.type,
      severity: input.severity,
      description: input.description.trim(),
      actionsTaken: input.actionsTaken.trim(),
      reportedBy: actor.user.profile.fullName,
      source,
      ...(input.visitorId?.trim() ? { visitorId: input.visitorId.trim() } : {}),
      ...(input.visitorName?.trim() ? { visitorName: input.visitorName.trim() } : {}),
      ...(input.visitorBi?.trim() ? { visitorBi: input.visitorBi.trim() } : {})
    };

    const isGraveTrigger =
      input.severity === 'ALTA' ||
      input.severity === 'CRITICA' ||
      input.type === 'TENTATIVA_FUGA';
    const graveReason = isGraveTrigger
      ? `Infração disciplinar grave (${incident.type} · ${incident.severity}) em ${incidentDate}`
      : undefined;

    const nextDisciplinary = {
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
      ...(input.sanctionMeasure?.trim()
        ? {
            activeSanction: input.sanctionMeasure.trim(),
            sanctionHistory: [
              {
                date: incidentDate,
                description: input.description.trim(),
                measure: input.sanctionMeasure.trim(),
                signedBy: actor.user.profile.fullName
              },
              ...(inmate.disciplinary?.sanctionHistory || [])
            ]
          }
        : {
            sanctionHistory: inmate.disciplinary?.sanctionHistory || []
          }),
      ...(input.visitsBlockedUntil?.trim()
        ? { visitsBlockedUntil: input.visitsBlockedUntil.trim() }
        : {})
    };

    let nextVisitors = inmate.visitors ? [...inmate.visitors] : undefined;
    if (input.suspendVisitorId?.trim() && nextVisitors) {
      const targetVisId = input.suspendVisitorId.trim();
      nextVisitors = nextVisitors.map((v) =>
        v.visitorId === targetVisId
          ? {
              ...v,
              status: 'SUSPENSO' as const,
              suspendedReason:
                input.sanctionMeasure?.trim() ||
                `Incidente em visita (${incident.type}): ${incident.description}`
            }
          : v
      );
    }

    const penalty = Math.max(0, Number(input.meritPenaltyPoints) || 0);
    const nextVersion = currentVersion + 1;

    const updatedInmate: Inmate = {
      ...inmate,
      ...(isGraveTrigger && normalizePrisonRegime(inmate.admission?.penalRegime) === 'ABERTO'
        ? {
            admission: {
              ...inmate.admission,
              pendingRegimeReviewReason: graveReason
            }
          }
        : {}),
      ...(nextVisitors ? { visitors: nextVisitors } : {}),
      incidents: [incident, ...(inmate.incidents || [])],
      disciplinary: nextDisciplinary,
      rehabilitation: {
        ...inmate.rehabilitation,
        meritPoints: Math.max(0, (inmate.rehabilitation?.meritPoints || 0) - penalty)
      },
      version: nextVersion,
      updatedAt: nowIso,
      updatedBy: actor.user.profile.fullName
    };

    tx.set(inmateRef, cleanUndefined(updatedInmate));

    if (indexSnap.exists) {
      const idx = indexSnap.data() as NationalInmateIndexItem;
      tx.set(
        indexRef,
        cleanUndefined({
          ...idx,
          version: nextVersion,
          lastUpdated: nowIso
        })
      );
    }

    const visitorContext =
      source === 'VISITA' && incident.visitorName
        ? ` · Visitante: ${incident.visitorName}${incident.visitorBi ? ` (${incident.visitorBi})` : ''}`
        : '';

    const auditEvt = buildAuditRecord(actor, {
      action:
        source === 'VISITA' ? 'VISITOR_INCIDENT_MIGRATED_TO_FUR' : 'INMATE_INCIDENT_REGISTERED',
      targetResource: `pnap/inmates/${inmateId}`,
      details: `Ocorrência [${source} · ${incident.type} · ${incident.severity}] registada na FUR de ${inmate.profile.fullName}${visitorContext}${input.visitsBlockedUntil ? ` · Visitas bloqueadas até ${input.visitsBlockedUntil}` : ''}.`,
      expectedVersion: currentVersion,
      resultingVersion: nextVersion
    });
    tx.set(db.collection('pnap_audit_logs').doc(auditEvt.eventId), cleanUndefined(auditEvt));

    return { inmate: updatedInmate, incident };
  });
}

/**
 * MÓDULO VISITAS & PORTARIA (Fonte Única: dentro da FUR do Recluso)
 */
function toVisitorRecord(v: InmateVisitor, inmate: Inmate): VisitorRecord {
  return {
    visitorId: v.visitorId,
    fullName: v.fullName,
    biNumber: v.biNumber,
    phone: v.phone,
    relationship: v.relationship,
    inmateId: inmate.inmateId,
    inmateName: inmate.profile.fullName,
    provinceId: inmate.provinceId,
    establishmentId: inmate.establishmentId,
    lastVisitDate: v.lastVisitDate || '',
    status: v.status
  };
}

function toVisitRecord(vst: InmateVisit, inmate: Inmate): VisitRecord {
  const computedStatus =
    vst.status || (vst.exitAt ? 'CONCLUIDA' : vst.inspectionPassed ? 'NO_INTERIOR' : undefined);
  return {
    visitId: vst.visitId,
    visitorId: vst.visitorId,
    visitorName: vst.visitorName,
    ...(vst.visitorBi ? { visitorBi: vst.visitorBi } : {}),
    inmateId: inmate.inmateId,
    inmateName: inmate.profile.fullName,
    provinceId: inmate.provinceId,
    establishmentId: inmate.establishmentId,
    date: vst.date,
    timeSlot: vst.timeSlot,
    inspectionPassed: vst.inspectionPassed,
    dutyOfficer: vst.dutyOfficer,
    ...(vst.notes ? { notes: vst.notes } : {}),
    ...(computedStatus ? { status: computedStatus } : {}),
    ...(vst.enteredAt ? { enteredAt: vst.enteredAt } : {}),
    ...(vst.entryRecordedBy ? { entryRecordedBy: vst.entryRecordedBy } : {}),
    ...(vst.exitAt ? { exitAt: vst.exitAt } : {}),
    ...(vst.exitRecordedBy ? { exitRecordedBy: vst.exitRecordedBy } : {}),
    ...(vst.exitRecordedByName ? { exitRecordedByName: vst.exitRecordedByName } : {}),
    ...(vst.exitOperationId ? { exitOperationId: vst.exitOperationId } : {})
  };
}

async function locateInmateIdForVisit(
  db: Firestore,
  visitId: string,
  inmateIdHint?: string,
  scopeHint?: { provinceId?: string; establishmentId?: string }
): Promise<string | null> {
  if (inmateIdHint?.trim()) {
    return inmateIdHint.trim();
  }
  const snap = scopeHint?.provinceId
    ? await db.collection('pnap_inmates').where('provinceId', '==', scopeHint.provinceId).get()
    : await db.collection('pnap_inmates').get();
  for (const doc of snap.docs) {
    const data = doc.data() as Inmate;
    if (scopeHint?.establishmentId && data.establishmentId !== scopeHint.establishmentId) continue;
    if ((data.visits || []).some((v) => v.visitId === visitId)) {
      return data.inmateId || doc.id;
    }
  }
  const legacySnap = await db.collection('pnap_visits').doc(visitId).get();
  if (legacySnap.exists) {
    return (legacySnap.data() as VisitRecord).inmateId || null;
  }
  return null;
}

async function locateInmateIdForVisitor(
  db: Firestore,
  visitorId: string,
  inmateIdHint?: string
): Promise<string | null> {
  if (inmateIdHint?.trim()) {
    return inmateIdHint.trim();
  }
  const allSnap = await db.collection('pnap_inmates').get();
  for (const doc of allSnap.docs) {
    const data = doc.data() as Inmate;
    if ((data.visitors || []).some((v) => v.visitorId === visitorId)) {
      return data.inmateId || doc.id;
    }
  }
  const legacyVisSnap = await db.collection('pnap_visitors').doc(visitorId).get();
  if (legacyVisSnap.exists) {
    return (legacyVisSnap.data() as VisitorRecord).inmateId || null;
  }
  return null;
}

export async function listVisitorsFromFurs(
  db: Firestore,
  scope: { provinceId?: string; establishmentId?: string; inmateId?: string; user?: PnapUser } = {}
): Promise<VisitorRecord[]> {
  const byId = new Map<string, VisitorRecord>();
  const hasSubUnitConfinement = Boolean(scope.user && resolveScopeEnvelope(scope.user).hasSubEstablishmentConfinement);

  if (scope.inmateId) {
    const inmateSnap = await db.collection('pnap_inmates').doc(scope.inmateId).get();
    if (inmateSnap.exists) {
      const inmate = inmateSnap.data() as Inmate;
      if (!scope.user || isInmateInUserScope(scope.user, inmate)) {
        (inmate.visitors || []).forEach((v) => {
          byId.set(v.visitorId, toVisitorRecord(v, inmate));
        });
      }
    }
  } else {
    const snap = scope.provinceId
      ? await db.collection('pnap_inmates').where('provinceId', '==', scope.provinceId).get()
      : await db.collection('pnap_inmates').get();
    snap.docs.forEach((doc) => {
      const inmate = doc.data() as Inmate;
      if (scope.establishmentId && inmate.establishmentId !== scope.establishmentId) return;
      if (scope.user && !isInmateInUserScope(scope.user, inmate)) return;
      (inmate.visitors || []).forEach((v) => {
        byId.set(v.visitorId, toVisitorRecord(v, inmate));
      });
    });
  }

  if (!hasSubUnitConfinement) {
    // Fallback de leitura para registos legados pré-migração (sem sobrescrever FUR)
    const legacySnap = scope.inmateId
      ? await db.collection('pnap_visitors').where('inmateId', '==', scope.inmateId).get()
      : scope.provinceId
      ? await db.collection('pnap_visitors').where('provinceId', '==', scope.provinceId).get()
      : await db.collection('pnap_visitors').get();

    legacySnap.docs.forEach((doc) => {
      const leg = doc.data() as VisitorRecord;
      if (scope.establishmentId && leg.establishmentId !== scope.establishmentId) return;
      if (!byId.has(leg.visitorId)) {
        byId.set(leg.visitorId, leg);
      }
    });
  }

  return Array.from(byId.values());
}

export async function listVisitsFromFurs(
  db: Firestore,
  scope: { provinceId?: string; establishmentId?: string; inmateId?: string; user?: PnapUser } = {}
): Promise<VisitRecord[]> {
  const byId = new Map<string, VisitRecord>();
  const hasSubUnitConfinement = Boolean(scope.user && resolveScopeEnvelope(scope.user).hasSubEstablishmentConfinement);

  if (scope.inmateId) {
    const inmateSnap = await db.collection('pnap_inmates').doc(scope.inmateId).get();
    if (inmateSnap.exists) {
      const inmate = inmateSnap.data() as Inmate;
      if (!scope.user || isInmateInUserScope(scope.user, inmate)) {
        (inmate.visits || []).forEach((vst) => {
          byId.set(vst.visitId, toVisitRecord(vst, inmate));
        });
      }
    }
  } else {
    const snap = scope.provinceId
      ? await db.collection('pnap_inmates').where('provinceId', '==', scope.provinceId).get()
      : await db.collection('pnap_inmates').get();
    snap.docs.forEach((doc) => {
      const inmate = doc.data() as Inmate;
      if (scope.establishmentId && inmate.establishmentId !== scope.establishmentId) return;
      if (scope.user && !isInmateInUserScope(scope.user, inmate)) return;
      (inmate.visits || []).forEach((vst) => {
        byId.set(vst.visitId, toVisitRecord(vst, inmate));
      });
    });
  }

  if (!hasSubUnitConfinement) {
    const legacySnap = scope.inmateId
      ? await db.collection('pnap_visits').where('inmateId', '==', scope.inmateId).get()
      : scope.provinceId
      ? await db.collection('pnap_visits').where('provinceId', '==', scope.provinceId).get()
      : await db.collection('pnap_visits').get();

    legacySnap.docs.forEach((doc) => {
      const leg = doc.data() as VisitRecord;
      if (scope.establishmentId && leg.establishmentId !== scope.establishmentId) return;
      if (!byId.has(leg.visitId)) {
        byId.set(leg.visitId, leg);
      }
    });
  }

  return Array.from(byId.values()).sort((a, b) =>
    (b.enteredAt || b.date).localeCompare(a.enteredAt || a.date)
  );
}

export async function registerVisitorTransactional(
  db: Firestore,
  actor: ActorContext,
  input: {
    inmateId: string;
    fullName: string;
    biNumber: string;
    phone?: string;
    relationship?: string;
    expectedVersion?: number;
  }
): Promise<{
  visitor: VisitorRecord;
  embeddedVisitor: InmateVisitor;
  inmate: Inmate;
  deduplicated: boolean;
}> {
  if (!input.inmateId?.trim() || !input.fullName?.trim() || !input.biNumber?.trim()) {
    throw new StateMachineError(
      400,
      'INVALID_VISITOR_DATA',
      'Recluso, nome completo e BI do visitante são obrigatórios.'
    );
  }

  return db.runTransaction(async (tx) => {
    const inmateRef = db.collection('pnap_inmates').doc(input.inmateId.trim());
    const indexRef = db.collection('pnap_national_inmate_index').doc(input.inmateId.trim());
    const [inmateSnap, indexSnap] = await Promise.all([tx.get(inmateRef), tx.get(indexRef)]);
    if (!inmateSnap.exists) {
      throw new StateMachineError(404, 'INMATE_NOT_FOUND', 'FUR do recluso não encontrada.');
    }

    const inmate = inmateSnap.data() as Inmate;
    const currentVersion = assertExpectedVersion(inmate, input.expectedVersion);
    const custodyState = resolveEffectiveCustodyState(inmate);
    if (custodyState === 'LIBERTADO' || custodyState === 'FALECIDO') {
      throw new StateMachineError(
        409,
        'INMATE_TERMINAL_STATE',
        `Não é possível cadastrar visitante para recluso em estado ${custodyState}.`
      );
    }

    const nowIso = new Date().toISOString();
    const normBi = normalizeIdSegment(input.biNumber);
    const existingVisitors = [...(inmate.visitors || [])];
    const existingIdx = existingVisitors.findIndex(
      (v) => normalizeIdSegment(v.biNumber) === normBi
    );

    let embeddedVisitor: InmateVisitor;
    let deduplicated = false;
    if (existingIdx >= 0) {
      const existing = existingVisitors[existingIdx];
      if (existing.status === 'SUSPENSO') {
        throw new StateMachineError(
          409,
          'VISITOR_ALREADY_SUSPENDED',
          `Visitante ${existing.fullName} (BI ${existing.biNumber}) já consta na FUR como SUSPENSO${existing.suspendedReason ? ` (${existing.suspendedReason})` : ''}.`
        );
      }
      deduplicated = true;
      embeddedVisitor = {
        ...existing,
        fullName: input.fullName.trim(),
        phone: String(input.phone || existing.phone || '').trim(),
        relationship: String(input.relationship || existing.relationship || 'Familiar').trim()
      };
      existingVisitors[existingIdx] = embeddedVisitor;
    } else {
      embeddedVisitor = {
        visitorId: uniqueId('vis'),
        fullName: input.fullName.trim(),
        biNumber: input.biNumber.trim(),
        phone: String(input.phone || '').trim(),
        relationship: String(input.relationship || 'Familiar').trim(),
        status: 'AUTORIZADO',
        registeredAt: nowIso,
        registeredBy: actor.user.profile.fullName
      };
      existingVisitors.unshift(embeddedVisitor);
    }

    const nextVersion = currentVersion + 1;
    const updatedInmate: Inmate = {
      ...inmate,
      visitors: existingVisitors,
      version: nextVersion,
      updatedAt: nowIso,
      updatedBy: actor.user.profile.fullName
    };

    tx.set(inmateRef, cleanUndefined(updatedInmate));

    if (indexSnap.exists) {
      const idx = indexSnap.data() as NationalInmateIndexItem;
      const visitorKeywords = buildVisitorKeywords(updatedInmate);
      const mergedIdx: NationalInmateIndexItem = {
        ...idx,
        visitorKeywords,
        version: nextVersion,
        lastUpdated: nowIso
      };
      mergedIdx.searchText = buildIndexSearchText(mergedIdx);
      tx.set(indexRef, cleanUndefined(mergedIdx));
    }

    const auditEvt = buildAuditRecord(actor, {
      action: deduplicated ? 'VISITOR_UPDATED_ON_FUR' : 'VISITOR_REGISTERED_ON_FUR',
      targetResource: `pnap/inmates/${inmate.inmateId}/visitors/${embeddedVisitor.visitorId}`,
      details: `Visitante ${deduplicated ? 'atualizado' : 'autorizado'} diretamente na FUR de ${inmate.profile.fullName} (${inmate.profile.matricula}): ${embeddedVisitor.fullName} (BI: ${embeddedVisitor.biNumber}).`,
      expectedVersion: currentVersion,
      resultingVersion: nextVersion
    });
    tx.set(db.collection('pnap_audit_logs').doc(auditEvt.eventId), cleanUndefined(auditEvt));

    return {
      visitor: toVisitorRecord(embeddedVisitor, updatedInmate),
      embeddedVisitor,
      inmate: updatedInmate,
      deduplicated
    };
  });
}

export async function updateVisitorStatusTransactional(
  db: Firestore,
  actor: ActorContext,
  visitorId: string,
  status: 'AUTORIZADO' | 'SUSPENSO',
  reason?: string,
  inmateIdHint?: string
): Promise<{ visitor: VisitorRecord; inmate: Inmate }> {
  if (status !== 'AUTORIZADO' && status !== 'SUSPENSO') {
    throw new StateMachineError(400, 'INVALID_VISITOR_STATUS', 'Estado do visitante inválido.');
  }

  const targetInmateId = await locateInmateIdForVisitor(db, visitorId, inmateIdHint);
  if (!targetInmateId) {
    throw new StateMachineError(404, 'VISITOR_NOT_FOUND', 'Visitante não encontrado em nenhuma FUR.');
  }

  return db.runTransaction(async (tx) => {
    const inmateRef = db.collection('pnap_inmates').doc(targetInmateId);
    const indexRef = db.collection('pnap_national_inmate_index').doc(targetInmateId);
    const legacyVisRef = db.collection('pnap_visitors').doc(visitorId);
    const [inmateSnap, indexSnap, legacyVisSnap] = await Promise.all([
      tx.get(inmateRef),
      tx.get(indexRef),
      tx.get(legacyVisRef)
    ]);

    if (!inmateSnap.exists) {
      throw new StateMachineError(404, 'INMATE_NOT_FOUND', 'FUR do recluso não encontrada.');
    }

    const inmate = inmateSnap.data() as Inmate;
    const currentVersion = assertExpectedVersion(inmate);
    const visitorsList = [...(inmate.visitors || [])];
    let idxInList = visitorsList.findIndex((v) => v.visitorId === visitorId);

    // Migração transparente caso o registo só existisse na coleção legada
    if (idxInList < 0 && legacyVisSnap.exists) {
      const leg = legacyVisSnap.data() as VisitorRecord;
      visitorsList.unshift({
        visitorId: leg.visitorId,
        fullName: leg.fullName,
        biNumber: leg.biNumber,
        phone: leg.phone,
        relationship: leg.relationship,
        status: leg.status,
        registeredAt: new Date().toISOString(),
        registeredBy: 'Migração FUR',
        ...(leg.lastVisitDate ? { lastVisitDate: leg.lastVisitDate } : {})
      });
      idxInList = 0;
    }

    if (idxInList < 0) {
      throw new StateMachineError(404, 'VISITOR_NOT_FOUND', 'Visitante não encontrado na FUR.');
    }

    const existing = visitorsList[idxInList];
    const nowIso = new Date().toISOString();
    const updatedEmbedded: InmateVisitor = {
      ...existing,
      status,
      ...(status === 'SUSPENSO'
        ? { suspendedReason: reason?.trim() || 'Suspensão administrativa' }
        : { suspendedReason: undefined })
    };
    visitorsList[idxInList] = updatedEmbedded;

    const nextVersion = currentVersion + 1;
    const updatedInmate: Inmate = {
      ...inmate,
      visitors: visitorsList,
      version: nextVersion,
      updatedAt: nowIso,
      updatedBy: actor.user.profile.fullName
    };

    tx.set(inmateRef, cleanUndefined(updatedInmate));

    if (indexSnap.exists) {
      const idx = indexSnap.data() as NationalInmateIndexItem;
      const mergedIdx: NationalInmateIndexItem = {
        ...idx,
        visitorKeywords: buildVisitorKeywords(updatedInmate),
        version: nextVersion,
        lastUpdated: nowIso
      };
      mergedIdx.searchText = buildIndexSearchText(mergedIdx);
      tx.set(indexRef, cleanUndefined(mergedIdx));
    }

    const auditEvt = buildAuditRecord(actor, {
      action: 'VISITOR_STATUS_CHANGED',
      targetResource: `pnap/inmates/${targetInmateId}/visitors/${visitorId}`,
      details: `Visitante ${existing.fullName} na FUR de ${inmate.profile.fullName} atualizado [${existing.status} ➔ ${status}]${reason ? ` · Motivo: ${reason}` : ''}.`,
      previousState: existing.status,
      newState: status,
      expectedVersion: currentVersion,
      resultingVersion: nextVersion
    });
    tx.set(db.collection('pnap_audit_logs').doc(auditEvt.eventId), cleanUndefined(auditEvt));

    return {
      visitor: toVisitorRecord(updatedEmbedded, updatedInmate),
      inmate: updatedInmate
    };
  });
}

export async function registerVisitCheckInTransactional(
  db: Firestore,
  actor: ActorContext,
  input: {
    inmateId?: string;
    visitorId: string;
    date?: string;
    timeSlot?: string;
    inspectionPassed: boolean;
    notes?: string;
    expectedVersion?: number;
  }
): Promise<{
  visit: VisitRecord;
  embeddedVisit: InmateVisit;
  inmate: Inmate;
}> {
  if (!input.visitorId?.trim()) {
    throw new StateMachineError(400, 'MISSING_VISITOR_ID', 'ID do visitante é obrigatório.');
  }

  const visitorId = input.visitorId.trim();
  const visitDate = input.date?.trim() || new Date().toISOString().split('T')[0];

  if (!input.inspectionPassed) {
    await db
      .collection('pnap_audit_logs')
      .doc(uniqueId('evt'))
      .set(
        cleanUndefined(
          buildAuditRecord(actor, {
            action: 'VISIT_BLOCKED_INSPECTION_FAILED',
            targetResource: `pnap/visitors/${visitorId}`,
            details: `Entrada de visitante bloqueada na portaria: inspeção de segurança não aprovada.`,
            jurisdictionStatus: 'BLOCKED_ATTEMPT'
          })
        )
      );
    throw new StateMachineError(
      400,
      'SECURITY_INSPECTION_FAILED',
      'Visita bloqueada: inspeção obrigatória de portaria não aprovada.'
    );
  }

  const targetInmateId = await locateInmateIdForVisitor(db, visitorId, input.inmateId);
  if (!targetInmateId) {
    throw new StateMachineError(404, 'VISITOR_NOT_FOUND', 'Visitante não encontrado em nenhuma FUR.');
  }

  return db.runTransaction(async (tx) => {
    const inmateRef = db.collection('pnap_inmates').doc(targetInmateId);
    const indexRef = db.collection('pnap_national_inmate_index').doc(targetInmateId);
    const legacyVisRef = db.collection('pnap_visitors').doc(visitorId);
    const [inmateSnap, indexSnap, legacyVisSnap] = await Promise.all([
      tx.get(inmateRef),
      tx.get(indexRef),
      tx.get(legacyVisRef)
    ]);

    if (!inmateSnap.exists) {
      throw new StateMachineError(404, 'INMATE_NOT_FOUND', 'FUR do recluso não encontrada.');
    }

    const inmate = inmateSnap.data() as Inmate;
    if (!canRegisterPhysicalMovement(actor.user, inmate.provinceId, inmate.establishmentId)) {
      throw new StateMachineError(403, 'FORBIDDEN', 'Sem competência territorial ou de Portaria/Controlo.');
    }

    const unitInmatesQuery = db
      .collection('pnap_inmates')
      .where('provinceId', '==', inmate.provinceId)
      .where('establishmentId', '==', inmate.establishmentId);
    const unitLegacyVisitsQuery = db
      .collection('pnap_visits')
      .where('provinceId', '==', inmate.provinceId)
      .where('establishmentId', '==', inmate.establishmentId);
    const [unitInmatesSnap, unitLegacyVisitsSnap] = await Promise.all([
      tx.get(unitInmatesQuery),
      tx.get(unitLegacyVisitsQuery)
    ]);

    const currentVersion = assertExpectedVersion(inmate, input.expectedVersion);
    const visitorsList = [...(inmate.visitors || [])];
    let visIndex = visitorsList.findIndex((v) => v.visitorId === visitorId);

    if (visIndex < 0 && legacyVisSnap.exists) {
      const leg = legacyVisSnap.data() as VisitorRecord;
      visitorsList.unshift({
        visitorId: leg.visitorId,
        fullName: leg.fullName,
        biNumber: leg.biNumber,
        phone: leg.phone,
        relationship: leg.relationship,
        status: leg.status,
        registeredAt: new Date().toISOString(),
        registeredBy: 'Migração FUR',
        ...(leg.lastVisitDate ? { lastVisitDate: leg.lastVisitDate } : {})
      });
      visIndex = 0;
    }

    if (visIndex < 0) {
      throw new StateMachineError(404, 'VISITOR_NOT_FOUND', 'Visitante não encontrado na FUR.');
    }

    const visitor = visitorsList[visIndex];
    if (visitor.status !== 'AUTORIZADO') {
      throw new StateMachineError(
        403,
        'VISITOR_SUSPENDED',
        `Entrada bloqueada: visitante ${visitor.fullName} encontra-se SUSPENSO.`
      );
    }

    const custodyState = resolveEffectiveCustodyState(inmate);
    if (custodyState !== 'ATIVO_NA_UNIDADE') {
      throw new StateMachineError(
        409,
        'INMATE_NOT_PRESENT_FOR_VISIT',
        `Visita indisponível: o recluso ${inmate.profile.fullName} não está na unidade (estado atual: ${custodyState}).`
      );
    }

    const blockedUntil = inmate.disciplinary?.visitsBlockedUntil;
    if (blockedUntil && blockedUntil >= visitDate) {
      throw new StateMachineError(
        403,
        'VISITS_BLOCKED_BY_SANCTION',
        `Visita bloqueada por sanção disciplinar ativa até ${blockedUntil}.`
      );
    }

    // Bloqueio transacional de visita ainda no interior (para o recluso OU para o visitante na unidade, mesmo noutra FUR)
    const targetNormBi = normalizeVisitorBi(visitor.biNumber);
    const activeByVisitId = new Map<string, VisitRecord>();
    unitInmatesSnap.docs.forEach((doc) => {
      const unitInm = doc.data() as Inmate;
      const biByVisId = new Map<string, string>();
      (unitInm.visitors || []).forEach((v) => {
        if (v.biNumber) biByVisId.set(v.visitorId, v.biNumber);
      });
      (unitInm.visits || []).forEach((vst) => {
        if (!isVisitInsideUnit(vst)) return;
        const mapped = toVisitRecord(vst, unitInm);
        if (!mapped.visitorBi && biByVisId.has(vst.visitorId)) {
          mapped.visitorBi = biByVisId.get(vst.visitorId);
        }
        activeByVisitId.set(vst.visitId, mapped);
      });
    });
    unitLegacyVisitsSnap.docs.forEach((doc) => {
      const leg = doc.data() as VisitRecord;
      if (!activeByVisitId.has(leg.visitId) && isVisitInsideUnit(leg)) {
        activeByVisitId.set(leg.visitId, leg);
      }
    });

    for (const activeVst of activeByVisitId.values()) {
      const sameInmate = activeVst.inmateId === inmate.inmateId;
      const sameVisitor =
        activeVst.visitorId === visitor.visitorId ||
        Boolean(targetNormBi && normalizeVisitorBi(activeVst.visitorBi) === targetNormBi);
      if (sameInmate || sameVisitor) {
        throw new StateMachineError(
          409,
          sameVisitor ? 'VISITOR_ALREADY_INSIDE' : 'INMATE_ALREADY_HAS_ACTIVE_VISIT',
          `VISITA AINDA NO INTERIOR: ${activeVst.visitorName} ➔ ${activeVst.inmateName} (${activeVst.inmateId}) desde ${activeVst.enteredAt || activeVst.date}. Registe a saída antes de nova entrada.`
        );
      }
    }

    const nowIso = new Date().toISOString();
    const visitId = uniqueId('vst');
    const embeddedVisit: InmateVisit = {
      visitId,
      visitorId: visitor.visitorId,
      visitorName: visitor.fullName,
      visitorBi: visitor.biNumber,
      date: visitDate,
      timeSlot: input.timeSlot?.trim() || '09:00 - 11:00',
      inspectionPassed: true,
      dutyOfficer: actor.user.profile.fullName,
      status: 'NO_INTERIOR',
      enteredAt: nowIso,
      entryRecordedBy: actor.user.uid,
      ...(input.notes?.trim() ? { notes: input.notes.trim() } : {})
    };

    visitorsList[visIndex] = { ...visitor, lastVisitDate: visitDate };
    const nextVersion = currentVersion + 1;
    const updatedInmate: Inmate = {
      ...inmate,
      visitors: visitorsList,
      visits: [embeddedVisit, ...(inmate.visits || [])].slice(0, 200),
      version: nextVersion,
      updatedAt: nowIso,
      updatedBy: actor.user.profile.fullName
    };

    tx.set(inmateRef, cleanUndefined(updatedInmate));

    if (indexSnap.exists) {
      const idx = indexSnap.data() as NationalInmateIndexItem;
      tx.set(
        indexRef,
        cleanUndefined({
          ...idx,
          version: nextVersion,
          lastUpdated: nowIso
        })
      );
    }

    const auditEvt = buildAuditRecord(actor, {
      action: 'VISIT_CHECKIN_REGISTERED',
      targetResource: `pnap/inmates/${inmate.inmateId}/visits/${visitId}`,
      details: `Visita registada diretamente na FUR de ${inmate.profile.fullName}: ${visitor.fullName} (${embeddedVisit.date} ${embeddedVisit.timeSlot}).`,
      previousState: 'AGUARDA_ENTRADA',
      newState: 'NO_INTERIOR',
      expectedVersion: currentVersion,
      resultingVersion: nextVersion,
      furId: inmate.inmateId,
      epId: inmate.establishmentId,
      actorUserId: actor.user.uid,
      docRef: visitId,
      event: 'VISIT_CHECKIN_REGISTERED'
    });
    tx.set(db.collection('pnap_audit_logs').doc(auditEvt.eventId), cleanUndefined(auditEvt));

    return {
      visit: toVisitRecord(embeddedVisit, updatedInmate),
      embeddedVisit,
      inmate: updatedInmate
    };
  });
}

export async function registerVisitExitTransactional(
  db: Firestore,
  actor: ActorContext,
  input: {
    inmateId?: string;
    visitId: string;
    operationId?: string;
    notes?: string;
  }
): Promise<{
  visit: VisitRecord;
  embeddedVisit: InmateVisit;
  inmate: Inmate;
  idempotentReplay?: boolean;
}> {
  const visitId = input.visitId?.trim();
  if (!visitId) {
    throw new StateMachineError(400, 'MISSING_VISIT_ID', 'ID da visita é obrigatório.');
  }

  const scopeHint = {
    provinceId:
      actor.user.assignments.role === 'CENTRAL_ADMIN'
        ? undefined
        : actor.user.assignments.assignedProvinceId,
    establishmentId:
      actor.user.assignments.role !== 'CENTRAL_ADMIN' &&
      actor.user.assignments.role !== 'PROVINCIAL_COMMAND'
        ? actor.user.assignments.assignedEstablishmentId
        : undefined
  };

  const targetInmateId = await locateInmateIdForVisit(db, visitId, input.inmateId, scopeHint);
  if (!targetInmateId) {
    throw new StateMachineError(404, 'VISIT_NOT_FOUND', 'Visita não encontrada na unidade.');
  }

  return db.runTransaction(async (tx) => {
    const inmateRef = db.collection('pnap_inmates').doc(targetInmateId);
    const indexRef = db.collection('pnap_national_inmate_index').doc(targetInmateId);
    const legacyVisitRef = db.collection('pnap_visits').doc(visitId);
    const [inmateSnap, indexSnap, legacyVisitSnap] = await Promise.all([
      tx.get(inmateRef),
      tx.get(indexRef),
      tx.get(legacyVisitRef)
    ]);

    if (!inmateSnap.exists) {
      throw new StateMachineError(404, 'INMATE_NOT_FOUND', 'FUR do recluso não encontrada.');
    }

    const inmate = inmateSnap.data() as Inmate;
    if (!canRegisterPhysicalMovement(actor.user, inmate.provinceId, inmate.establishmentId)) {
      throw new StateMachineError(403, 'FORBIDDEN', 'Sem competência territorial ou de Portaria/Controlo.');
    }

    const visitsList = [...(inmate.visits || [])];
    let visitIdx = visitsList.findIndex((v) => v.visitId === visitId);

    if (visitIdx < 0 && legacyVisitSnap.exists) {
      const leg = legacyVisitSnap.data() as VisitRecord;
      if (leg.inmateId === inmate.inmateId) {
        visitsList.unshift({
          visitId: leg.visitId,
          visitorId: leg.visitorId,
          visitorName: leg.visitorName,
          ...(leg.visitorBi ? { visitorBi: leg.visitorBi } : {}),
          date: leg.date,
          timeSlot: leg.timeSlot,
          inspectionPassed: leg.inspectionPassed,
          dutyOfficer: leg.dutyOfficer,
          ...(leg.status ? { status: leg.status } : {}),
          ...(leg.enteredAt ? { enteredAt: leg.enteredAt } : {}),
          ...(leg.exitAt ? { exitAt: leg.exitAt } : {}),
          ...(leg.exitRecordedBy ? { exitRecordedBy: leg.exitRecordedBy } : {}),
          ...(leg.exitRecordedByName ? { exitRecordedByName: leg.exitRecordedByName } : {}),
          ...(leg.exitOperationId ? { exitOperationId: leg.exitOperationId } : {})
        });
        visitIdx = 0;
      }
    }

    if (visitIdx < 0) {
      throw new StateMachineError(404, 'VISIT_NOT_FOUND', 'Visita não encontrada nesta FUR.');
    }

    const existing = visitsList[visitIdx];
    const opId = input.operationId?.trim();
    if (opId && existing.exitOperationId === opId) {
      return {
        visit: toVisitRecord(existing, inmate),
        embeddedVisit: existing,
        inmate,
        idempotentReplay: true
      };
    }

    if (existing.status === 'CANCELADA') {
      throw new StateMachineError(409, 'VISIT_CANCELLED', 'Visita cancelada não admite registo de saída.');
    }
    if ((existing.exitAt && existing.exitAt.trim() !== '') || existing.status === 'CONCLUIDA') {
      throw new StateMachineError(409, 'VISIT_ALREADY_EXITED', 'A saída desta visita já foi registada anteriormente.');
    }

    const nowIso = new Date().toISOString();
    const currentVersion = assertExpectedVersion(inmate);
    const nextVersion = currentVersion + 1;
    const updatedNotes = input.notes?.trim()
      ? [existing.notes, input.notes.trim()].filter(Boolean).join(' · ')
      : existing.notes;

    const updatedEmbedded: InmateVisit = {
      ...existing,
      status: 'CONCLUIDA',
      exitAt: nowIso,
      exitRecordedBy: actor.user.uid,
      exitRecordedByName: actor.user.profile.fullName,
      ...(opId ? { exitOperationId: opId } : {}),
      ...(updatedNotes ? { notes: updatedNotes } : {})
    };
    visitsList[visitIdx] = updatedEmbedded;

    const updatedInmate: Inmate = {
      ...inmate,
      visits: visitsList,
      version: nextVersion,
      updatedAt: nowIso,
      updatedBy: actor.user.profile.fullName
    };

    tx.set(inmateRef, cleanUndefined(updatedInmate));

    if (indexSnap.exists) {
      const idx = indexSnap.data() as NationalInmateIndexItem;
      tx.set(
        indexRef,
        cleanUndefined({
          ...idx,
          version: nextVersion,
          lastUpdated: nowIso
        })
      );
    }

    if (legacyVisitSnap.exists) {
      const leg = legacyVisitSnap.data() as VisitRecord;
      tx.set(
        legacyVisitRef,
        cleanUndefined({
          ...leg,
          status: 'CONCLUIDA',
          exitAt: nowIso,
          exitRecordedBy: actor.user.uid,
          exitRecordedByName: actor.user.profile.fullName,
          ...(opId ? { exitOperationId: opId } : {})
        })
      );
    }

    const auditEvt = buildAuditRecord(actor, {
      action: 'VISITA_SAIDA_REGISTADA',
      targetResource: `pnap/inmates/${inmate.inmateId}/visits/${visitId}`,
      details: `Saída de visitante registada na portaria (${inmate.provinceId}/${inmate.establishmentId}): ${existing.visitorName} ➔ FUR ${inmate.profile.fullName} (${inmate.profile.matricula}).`,
      previousState: existing.status || 'NO_INTERIOR',
      newState: 'CONCLUIDA',
      expectedVersion: currentVersion,
      resultingVersion: nextVersion,
      furId: inmate.inmateId,
      epId: inmate.establishmentId,
      actorUserId: actor.user.uid,
      docRef: visitId,
      event: 'VISITA_SAIDA_REGISTADA'
    });
    tx.set(db.collection('pnap_audit_logs').doc(auditEvt.eventId), cleanUndefined(auditEvt));

    return {
      visit: toVisitRecord(updatedEmbedded, updatedInmate),
      embeddedVisit: updatedEmbedded,
      inmate: updatedInmate,
      idempotentReplay: false
    };
  });
}

/**
 * CATÁLOGOS DINÂMICOS CONFIGURÁVEIS (/pnap_catalogs/{catalogId})
 */
export async function upsertCatalogTransactional(
  db: Firestore,
  actor: ActorContext,
  catalogId: string,
  input: {
    category: PnapCatalog['category'];
    items: PnapCatalog['items'];
  }
): Promise<PnapCatalog> {
  const validCategories: PnapCatalog['category'][] = [
    'CRIMES',
    'INCIDENTS',
    'EXIT_REASONS',
    'ESCORT_PROTOCOLS',
    'REHAB_PROGRAMS'
  ];
  if (!validCategories.includes(input.category) || !Array.isArray(input.items)) {
    throw new StateMachineError(
      400,
      'INVALID_CATALOG_DATA',
      'Categoria e lista de itens válidos são obrigatórios.'
    );
  }

  const catalog: PnapCatalog = {
    catalogId,
    category: input.category,
    items: input.items.slice(0, 200).map((it) => ({
      code: String(it.code || '').trim(),
      label: String(it.label || '').trim(),
      active: Boolean(it.active),
      ...(it.severity ? { severity: String(it.severity).trim() } : {})
    })),
    updatedAt: new Date().toISOString(),
    updatedBy: actor.user.profile.fullName
  };

  await db.collection('pnap_catalogs').doc(catalogId).set(cleanUndefined(catalog));
  await db
    .collection('pnap_audit_logs')
    .doc(uniqueId('evt'))
    .set(
      cleanUndefined(
        buildAuditRecord(actor, {
          action: 'CATALOG_UPDATED',
          targetResource: `pnap/catalogs/${catalogId}`,
          details: `Catálogo ${catalog.category} (${catalogId}) atualizado com ${catalog.items.length} itens.`
        })
      )
    );

  return catalog;
}

// --- MÓDULO DISCIPLINA (LEI N.º 8/08 ART. 85.º–97.º & DEC. EXEC. N.º 272/16 ART. 135.º–136.º) ---

async function syncInmateDisciplinaryInTx(
  db: Firestore,
  tx: FirebaseFirestore.Transaction,
  inmate: Inmate,
  extraSanctionEntry?: { date: string; description: string; measure: string; signedBy: string },
  options?: {
    updateLocation?: {
      pavilionId: string;
      pavilionName: string;
      blockId: string;
      cellId: string;
      cellCode: string;
      estUpdated: EstablishmentProfile;
      allocationHistory: Inmate['admission']['allocationHistory'];
    };
    isolationState?: DisciplinaryIsolationState;
    addGraveTrigger?: { date: string; reason: string };
    actorName: string;
    nowIso: string;
    preloadedCases: ProcessoDisciplinar[];
    indexSnapExists: boolean;
    indexData?: NationalInmateIndexItem;
  }
): Promise<Inmate> {
  const projected = computeDisciplinaryFurProjection(inmate, options?.preloadedCases || []);
  const nextDisciplinary = {
    ...projected,
    ...(options?.isolationState !== undefined ? { disciplinaryIsolation: options.isolationState } : {}),
    ...(options?.addGraveTrigger
      ? {
          graveInfractionTrigger: true,
          graveInfractionTriggerDate: options.addGraveTrigger.date,
          graveInfractionTriggerReason: options.addGraveTrigger.reason
        }
      : {}),
    ...(extraSanctionEntry
      ? {
          sanctionHistory: [extraSanctionEntry, ...(projected.sanctionHistory || [])]
        }
      : {})
  };

  const nextVersion = (inmate.version || 1) + 1;
  const loc = options?.updateLocation;
  const updatedInmate: Inmate = {
    ...inmate,
    ...(loc
      ? {
          pavilionId: loc.pavilionId,
          blockId: loc.blockId,
          cellId: loc.cellId,
          admission: {
            ...inmate.admission,
            allocationHistory: loc.allocationHistory
          },
          lastMovementAt: options!.nowIso
        }
      : {}),
    disciplinary: nextDisciplinary,
    version: nextVersion,
    updatedAt: options?.nowIso || new Date().toISOString(),
    updatedBy: options?.actorName || 'PNAP'
  };

  tx.set(db.collection('pnap_inmates').doc(inmate.inmateId), cleanUndefined(updatedInmate));

  if (loc) {
    tx.set(db.collection('pnap_establishments').doc(loc.estUpdated.establishmentId), cleanUndefined(loc.estUpdated));
  }

  if (options?.indexSnapExists && options.indexData) {
    const mergedIdx: NationalInmateIndexItem = {
      ...options.indexData,
      ...(loc ? { pavilionName: loc.pavilionName, cellCode: loc.cellCode } : {}),
      version: nextVersion,
      lastUpdated: options.nowIso
    };
    mergedIdx.searchText = buildIndexSearchText(mergedIdx);
    tx.set(db.collection('pnap_national_inmate_index').doc(inmate.inmateId), cleanUndefined(mergedIdx));
  }

  return updatedInmate;
}

export async function createDisciplinaryCaseTransactional(
  db: Firestore,
  actor: ActorContext,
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
    expectedVersion?: number;
  }
): Promise<{ processo: ProcessoDisciplinar; inmate: Inmate }> {
  const validGravidades: DisciplinarySeverity[] = ['LEVE', 'GRAVE', 'MUITO_GRAVE'];
  if (
    !input.furId?.trim() ||
    !validGravidades.includes(input.gravidade) ||
    !input.descricaoFatos?.trim() ||
    !input.localFatos?.trim()
  ) {
    throw new StateMachineError(
      400,
      'INVALID_DISCIPLINARY_DATA',
      'FUR, gravidade, descrição dos factos e local dos factos são obrigatórios.'
    );
  }

  if (input.dispensaProcessoFormalAdmoestacao && input.gravidade !== 'LEVE') {
    throw new StateMachineError(
      422,
      'DISCIPLINARY_MATRIX_VIOLATION',
      'Dispensa de processo formal (Art. 85.º n.º 2) aplica-se exclusivamente a infração LEVE com ADMOESTACAO.'
    );
  }

  return db.runTransaction(async (tx) => {
    const inmateRef = db.collection('pnap_inmates').doc(input.furId.trim());
    const indexRef = db.collection('pnap_national_inmate_index').doc(input.furId.trim());
    const casesQuery = db.collection('pnap_disciplinary_cases').where('furId', '==', input.furId.trim());

    const [inmateSnap, indexSnap, existingCasesSnap] = await Promise.all([
      tx.get(inmateRef),
      tx.get(indexRef),
      tx.get(casesQuery)
    ]);

    if (!inmateSnap.exists) {
      throw new StateMachineError(404, 'INMATE_NOT_FOUND', 'FUR não encontrada.');
    }
    const inmate = inmateSnap.data() as Inmate;
    assertExpectedVersion(inmate, input.expectedVersion);

    if (inmate.isTerminalClosure || inmate.currentStatus === 'LIBERTADO' || inmate.currentStatus === 'FALECIDO') {
      throw new StateMachineError(
        422,
        'TERMINAL_FUR_LOCKED',
        'Não é possível abrir processo disciplinar sobre FUR encerrada.'
      );
    }

    const nowIso = new Date().toISOString();
    const caseId = uniqueId('pd');
    const year = nowIso.slice(0, 4);
    const caseNumber = `PD-${year}-${String(Date.now()).slice(-5)}`;
    const autoNum = `AUTO-${year}-${String(Date.now()).slice(-5)}`;
    const dataFatos = input.dataFatos?.trim() || nowIso.slice(0, 10);

    const witnesses: DisciplinaryWitness[] = (input.testemunhas || [])
      .filter((w) => w.nome?.trim() && w.declaracao?.trim())
      .slice(0, 20)
      .map((w, idx) => ({
        id: `wit-${Date.now()}-${idx}`,
        nome: w.nome.trim(),
        vinculo: w.vinculo || 'AGENTE',
        declaracao: w.declaracao.trim(),
        registadoAt: nowIso,
        registadoPorNome: actor.user.profile.fullName
      }));

    const seized = (input.meiosApreendidos || []).map((s) => s.trim()).filter(Boolean).slice(0, 30);
    const isSummaryAdmoestacao = Boolean(
      input.dispensaProcessoFormalAdmoestacao && input.gravidade === 'LEVE'
    );
    const initialState: DisciplinaryProcessState = isSummaryAdmoestacao
      ? 'CONCLUIDO'
      : 'AUTO_NOTICIA';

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
      dataFatos,
      localFatos: input.localFatos.trim(),
      testemunhas: witnesses,
      meiosApreendidos: seized,
      autoNoticia: {
        numeroAuto: autoNum,
        registadoPorUid: actor.user.uid,
        registadoPorNome: actor.user.profile.fullName,
        registadoAt: nowIso,
        ...(input.ocorrenciaId?.trim() ? { origemOcorrenciaId: input.ocorrenciaId.trim() } : {}),
        ...(isSummaryAdmoestacao ? { dispensaProcessoFormal: true } : {})
      },
      responsavelInstrucao: {
        uid: actor.user.uid,
        nome: actor.user.profile.fullName,
        role: actor.user.assignments.role,
        designadoAt: nowIso
      },
      ...(isSummaryAdmoestacao
        ? {
            sancaoTipo: 'ADMOESTACAO' as const,
            sancaoDuracaoDias: 0,
            sancaoInicio: nowIso,
            sancaoFimPrevisto: nowIso,
            sancaoFimEfetivo: nowIso,
            decisao: {
              resultado: 'SANCIONADO' as const,
              despachoDiretor: input.despachoAdmoestacaoSumaria?.trim() || 'Admoestação imediata (Art. 85.º n.º 2 Lei 8/08).',
              fundamentacao: 'Falta leve com admoestação verbal/sumária sem processo formal.',
              decididoPorUid: actor.user.uid,
              decididoPorNome: actor.user.profile.fullName,
              decididoAt: nowIso,
              comunicacaoRecluso: {
                comunicada: true,
                comunicadaAt: nowIso,
                comunicadaPorNome: actor.user.profile.fullName
              }
            }
          }
        : {}),
      estado: initialState,
      documentos: [
        {
          docId: uniqueId('pdoc'),
          titulo: `Auto de Notícia ${autoNum}`,
          tipo: 'AUTO_NOTICIA',
          ref: autoNum,
          criadoAt: nowIso,
          criadoPorNome: actor.user.profile.fullName
        }
      ],
      historicoEstados: [
        {
          estadoNovo: initialState,
          userId: actor.user.uid,
          userName: actor.user.profile.fullName,
          at: nowIso,
          motivo: isSummaryAdmoestacao
            ? 'Admoestação sumária aplicada (Art. 85.º n.º 2 Lei 8/08)'
            : input.ocorrenciaId
            ? `Auto de Notícia aberto a partir da ocorrência ${input.ocorrenciaId}`
            : 'Auto de Notícia registado',
          docRef: autoNum
        }
      ],
      createdAt: nowIso,
      updatedAt: nowIso,
      version: 1
    };

    const existingCases = existingCasesSnap.docs.map((d) => d.data() as ProcessoDisciplinar);
    const updatedCases = [processo, ...existingCases];

    tx.set(db.collection('pnap_disciplinary_cases').doc(caseId), cleanUndefined(processo));

    const updatedInmate = await syncInmateDisciplinaryInTx(
      db,
      tx,
      {
        ...inmate,
        disciplinary: {
          ...inmate.disciplinary,
          infractionsCount: (inmate.disciplinary?.infractionsCount || 0) + 1,
          lastInfractionDate: dataFatos.slice(0, 10)
        }
      },
      isSummaryAdmoestacao
        ? {
            date: nowIso.slice(0, 10),
            description: input.descricaoFatos.trim(),
            measure: `${caseNumber} · Admoestação (Art. 85.º n.º 2)`,
            signedBy: actor.user.profile.fullName
          }
        : undefined,
      {
        ...(input.gravidade === 'GRAVE' || input.gravidade === 'MUITO_GRAVE'
          ? {
              addGraveTrigger: {
                date: dataFatos.slice(0, 10),
                reason: `Auto Disciplinar ${caseNumber} (${input.gravidade}) aberto`
              }
            }
          : {}),
        actorName: actor.user.profile.fullName,
        nowIso,
        preloadedCases: updatedCases,
        indexSnapExists: indexSnap.exists,
        indexData: indexSnap.exists ? (indexSnap.data() as NationalInmateIndexItem) : undefined
      }
    );

    const auditEvt = buildAuditRecord(actor, {
      action: 'DISCIPLINARY_CASE_CREATED',
      targetResource: `pnap/disciplinary/${caseId}`,
      details: `Auto ${caseNumber} (${input.gravidade}) aberto na FUR ${inmate.profile.matricula}${input.ocorrenciaId ? ` via Ocorrência ${input.ocorrenciaId}` : ''}.`,
      newState: initialState
    });
    tx.set(db.collection('pnap_audit_logs').doc(auditEvt.eventId), cleanUndefined(auditEvt));

    return { processo, inmate: updatedInmate };
  });
}

export async function instructDisciplinaryCaseTransactional(
  db: Firestore,
  actor: ActorContext,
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
): Promise<{ processo: ProcessoDisciplinar }> {
  return db.runTransaction(async (tx) => {
    const caseRef = db.collection('pnap_disciplinary_cases').doc(caseId);
    const snap = await tx.get(caseRef);
    if (!snap.exists) {
      throw new StateMachineError(404, 'CASE_NOT_FOUND', 'Processo disciplinar não encontrado.');
    }
    const proc = snap.data() as ProcessoDisciplinar;
    if (proc.estado !== 'AUTO_NOTICIA' && proc.estado !== 'INSTRUCAO_DEFESA') {
      throw new StateMachineError(
        422,
        'INVALID_STATE_TRANSITION',
        `Instrução não permitida no estado atual (${proc.estado}).`
      );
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
        registadoPorNome: actor.user.profile.fullName
      });
    }

    const nextSeized = [...(proc.meiosApreendidos || [])];
    if (input.addMeioApreendido?.trim()) {
      nextSeized.push(input.addMeioApreendido.trim());
    }

    const nextDocs = [...(proc.documentos || [])];
    if (input.addDocument?.titulo?.trim() && input.addDocument?.ref?.trim()) {
      nextDocs.push({
        docId: uniqueId('pdoc'),
        titulo: input.addDocument.titulo.trim(),
        tipo: input.addDocument.tipo || 'PROVA',
        ref: input.addDocument.ref.trim(),
        criadoAt: nowIso,
        criadoPorNome: actor.user.profile.fullName
      });
    }

    let nextHearing = proc.audicaoRecluso;
    if (input.audicaoRecluso) {
      if (!input.audicaoRecluso.declaracaoTexto?.trim()) {
        throw new StateMachineError(
          400,
          'INVALID_HEARING',
          'A audição do recluso exige texto da declaração ou termo de recusa.'
        );
      }
      if (
        input.audicaoRecluso.modalidade === 'DECLARACAO_ASSINADA' &&
        !input.audicaoRecluso.assinadoRecluso
      ) {
        throw new StateMachineError(
          422,
          'HEARING_SIGNATURE_REQUIRED',
          'Declaração escrita exige confirmação da assinatura do recluso (ou utilize Auto de Recusa).'
        );
      }
      if (
        input.audicaoRecluso.modalidade === 'AUTO_RECUSA' &&
        !input.audicaoRecluso.testemunhaRecusa?.trim()
      ) {
        throw new StateMachineError(
          422,
          'REFUSAL_WITNESS_REQUIRED',
          'Auto de recusa exige identificação da testemunha presente.'
        );
      }
      nextHearing = {
        modalidade: input.audicaoRecluso.modalidade,
        declaracaoTexto: input.audicaoRecluso.declaracaoTexto.trim(),
        assinadoRecluso: Boolean(input.audicaoRecluso.assinadoRecluso),
        ...(input.audicaoRecluso.testemunhaRecusa?.trim()
          ? { testemunhaRecusa: input.audicaoRecluso.testemunhaRecusa.trim() }
          : {}),
        ...(input.audicaoRecluso.docRef?.trim() ? { docRef: input.audicaoRecluso.docRef.trim() } : {}),
        registadoAt: nowIso,
        registadoPorUid: actor.user.uid,
        registadoPorNome: actor.user.profile.fullName
      };
    }

    let nextState: DisciplinaryProcessState =
      proc.estado === 'AUTO_NOTICIA' ? 'INSTRUCAO_DEFESA' : proc.estado;
    if (input.advanceTo === 'AGUARDANDO_DECISAO') {
      nextState = 'AGUARDANDO_DECISAO';
    } else if (input.advanceTo === 'INSTRUCAO_DEFESA') {
      nextState = 'INSTRUCAO_DEFESA';
    }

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
                userId: actor.user.uid,
                userName: actor.user.profile.fullName,
                at: nowIso,
                motivo:
                  input.motivo?.trim() ||
                  (nextState === 'AGUARDANDO_DECISAO'
                    ? 'Instrução e defesa concluídas · Submetido a decisão do Diretor'
                    : 'Instrução e colheita de defesa iniciada'),
                ...(input.audicaoRecluso?.docRef?.trim()
                  ? { docRef: input.audicaoRecluso.docRef.trim() }
                  : {})
              }
            ]
          : proc.historicoEstados
    };

    if (nextState === 'AGUARDANDO_DECISAO') {
      const readiness = evaluateDefenseReadiness(candidate);
      if (!readiness.ready) {
        throw new StateMachineError(
          422,
          'DEFENSE_INCOMPLETE',
          `Bloqueado (Art. 91.º–92.º Lei 8/08): falta ${readiness.missing.join(' e ')}.`
        );
      }
    }

    tx.set(caseRef, cleanUndefined(candidate));

    const auditEvt = buildAuditRecord(actor, {
      action: 'DISCIPLINARY_INSTRUCTION_UPDATED',
      targetResource: `pnap/disciplinary/${caseId}`,
      details: `Instrução atualizada no processo ${proc.caseNumber} (${proc.estado} -> ${nextState}).`,
      previousState: proc.estado,
      newState: nextState
    });
    tx.set(db.collection('pnap_audit_logs').doc(auditEvt.eventId), cleanUndefined(auditEvt));

    return { processo: candidate };
  });
}

export async function decideDisciplinaryCaseTransactional(
  db: Firestore,
  actor: ActorContext,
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
): Promise<{ processo: ProcessoDisciplinar; inmate: Inmate }> {
  if (!input.despachoDiretor?.trim() || !input.fundamentacao?.trim()) {
    throw new StateMachineError(
      400,
      'DECISION_FIELDS_REQUIRED',
      'Despacho do Diretor e fundamentação são obrigatórios.'
    );
  }
  if (!input.comunicadaAoRecluso) {
    throw new StateMachineError(
      422,
      'COMMUNICATION_REQUIRED',
      'A decisão do Diretor (Arquivamento ou Sanção) exige registo obrigatório de comunicação ao recluso.'
    );
  }

  return db.runTransaction(async (tx) => {
    const caseRef = db.collection('pnap_disciplinary_cases').doc(caseId);
    const caseSnap = await tx.get(caseRef);
    if (!caseSnap.exists) {
      throw new StateMachineError(404, 'CASE_NOT_FOUND', 'Processo disciplinar não encontrado.');
    }
    const proc = caseSnap.data() as ProcessoDisciplinar;
    if (proc.estado !== 'AGUARDANDO_DECISAO' && proc.estado !== 'INSTRUCAO_DEFESA') {
      throw new StateMachineError(
        422,
        'INVALID_STATE_FOR_DECISION',
        `Decisão não permitida no estado atual (${proc.estado}).`
      );
    }

    const inmateRef = db.collection('pnap_inmates').doc(proc.furId);
    const indexRef = db.collection('pnap_national_inmate_index').doc(proc.furId);
    const casesQuery = db.collection('pnap_disciplinary_cases').where('furId', '==', proc.furId);
    const [inmateSnap, indexSnap, casesSnap] = await Promise.all([
      tx.get(inmateRef),
      tx.get(indexRef),
      tx.get(casesQuery)
    ]);
    if (!inmateSnap.exists) {
      throw new StateMachineError(404, 'INMATE_NOT_FOUND', 'FUR não encontrada.');
    }
    const inmate = inmateSnap.data() as Inmate;

    if (input.resultado === 'SANCIONADO') {
      const readiness = evaluateDefenseReadiness(proc);
      if (!readiness.ready) {
        throw new StateMachineError(
          422,
          'DEFENSE_REQUIRED_FOR_SANCTION',
          `Decisão sancionatória bloqueada (Art. 91.º–92.º Lei 8/08): falta ${readiness.missing.join(' e ')}.`
        );
      }

      const matrixCheck = validateSanctionByLegalMatrix(
        proc.gravidade,
        input.sancaoTipo,
        input.sancaoDuracaoDias
      );
      if (!matrixCheck.valid) {
        throw new StateMachineError(422, 'DISCIPLINARY_MATRIX_VIOLATION', matrixCheck.message!);
      }

      if (input.medidaCautelar && !input.medidaCautelarJustificacao?.trim()) {
        throw new StateMachineError(
          422,
          'PRECAUTIONARY_JUSTIFICATION_REQUIRED',
          'Medida cautelar de execução imediata exige fundamentação legal específica.'
        );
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
        decididoPorUid: actor.user.uid,
        decididoPorNome: actor.user.profile.fullName,
        decididoAt: nowIso,
        ...(input.medidaCautelar ? { medidaCautelar: true, medidaCautelarJustificacao: input.medidaCautelarJustificacao?.trim() } : {}),
        comunicacaoRecluso: {
          comunicada: true,
          comunicadaAt: nowIso,
          comunicadaPorNome: actor.user.profile.fullName,
          recusaAssinatura: Boolean(input.recusaAssinaturaComunicacao),
          ...(input.comunicacaoDocRef?.trim() ? { docRef: input.comunicacaoDocRef.trim() } : {})
        }
      },
      ...(isArchived
        ? {}
        : {
            sancaoTipo: input.sancaoTipo,
            sancaoDuracaoDias:
              input.sancaoTipo === 'ADMOESTACAO' ? 0 : Number(input.sancaoDuracaoDias),
            recurso: {
              prazoLimite7DiasUteis: appealDeadline!,
              interposto: false
            }
          }),
      estado: nextState,
      documentos: [
        ...proc.documentos,
        {
          docId: uniqueId('pdoc'),
          titulo: isArchived ? 'Despacho de Arquivamento' : 'Despacho Sancionatório do Diretor',
          tipo: 'DESPACHO',
          ref: input.comunicacaoDocRef?.trim() || `${proc.caseNumber}-DEC`,
          criadoAt: nowIso,
          criadoPorNome: actor.user.profile.fullName
        }
      ],
      historicoEstados: [
        ...proc.historicoEstados,
        {
          estadoAnterior: proc.estado,
          estadoNovo: nextState,
          userId: actor.user.uid,
          userName: actor.user.profile.fullName,
          at: nowIso,
          motivo: isArchived
            ? `Arquivado pelo Diretor · Comunicado ao recluso`
            : `Sancionado (${DISCIPLINARY_SANCTION_LABELS[input.sancaoTipo!]}) · Janela de recurso de 7 dias úteis até ${appealDeadline!.slice(0, 10)}`,
          ...(input.comunicacaoDocRef?.trim() ? { docRef: input.comunicacaoDocRef.trim() } : {})
        }
      ],
      updatedAt: nowIso,
      version: (proc.version || 1) + 1
    };

    const allCases = casesSnap.docs
      .map((d) => d.data() as ProcessoDisciplinar)
      .map((c) => (c.id === proc.id ? updatedProc : c));

    tx.set(caseRef, cleanUndefined(updatedProc));

    const updatedInmate = await syncInmateDisciplinaryInTx(db, tx, inmate, undefined, {
      actorName: actor.user.profile.fullName,
      nowIso,
      preloadedCases: allCases,
      indexSnapExists: indexSnap.exists,
      indexData: indexSnap.exists ? (indexSnap.data() as NationalInmateIndexItem) : undefined
    });

    const auditEvt = buildAuditRecord(actor, {
      action: isArchived ? 'DISCIPLINARY_CASE_ARCHIVED' : 'DISCIPLINARY_CASE_DECIDED',
      targetResource: `pnap/disciplinary/${caseId}`,
      details: `Decisão no processo ${proc.caseNumber}: ${input.resultado}${input.sancaoTipo ? ` (${input.sancaoTipo} · ${updatedProc.sancaoDuracaoDias ?? 0}d)` : ''}.`,
      previousState: proc.estado,
      newState: nextState
    });
    tx.set(db.collection('pnap_audit_logs').doc(auditEvt.eventId), cleanUndefined(auditEvt));

    return { processo: updatedProc, inmate: updatedInmate };
  });
}

export async function appealDisciplinaryCaseTransactional(
  db: Firestore,
  actor: ActorContext,
  caseId: string,
  input: {
    action: 'INTERPOR' | 'DECIDIR';
    fundamentacao?: string;
    docRef?: string;
    decisaoRecurso?: 'IMPROCEDENTE' | 'PROVIDO_REVOGADO' | 'PROVIDO_ATENUADO';
    novaSancaoTipo?: DisciplinarySanctionType;
    novaDuracaoDias?: number;
  }
): Promise<{ processo: ProcessoDisciplinar; inmate: Inmate }> {
  return db.runTransaction(async (tx) => {
    const caseRef = db.collection('pnap_disciplinary_cases').doc(caseId);
    const caseSnap = await tx.get(caseRef);
    if (!caseSnap.exists) {
      throw new StateMachineError(404, 'CASE_NOT_FOUND', 'Processo disciplinar não encontrado.');
    }
    const proc = caseSnap.data() as ProcessoDisciplinar;
    if (proc.estado !== 'AGUARDANDO_RECURSO') {
      throw new StateMachineError(
        422,
        'APPEAL_STATE_INVALID',
        `Apenas processos em AGUARDANDO_RECURSO permitem tramitação de recurso (estado atual: ${proc.estado}).`
      );
    }

    const inmateRef = db.collection('pnap_inmates').doc(proc.furId);
    const indexRef = db.collection('pnap_national_inmate_index').doc(proc.furId);
    const casesQuery = db.collection('pnap_disciplinary_cases').where('furId', '==', proc.furId);
    const [inmateSnap, indexSnap, casesSnap] = await Promise.all([
      tx.get(inmateRef),
      tx.get(indexRef),
      tx.get(casesQuery)
    ]);
    if (!inmateSnap.exists) {
      throw new StateMachineError(404, 'INMATE_NOT_FOUND', 'FUR não encontrada.');
    }
    const inmate = inmateSnap.data() as Inmate;
    const nowIso = new Date().toISOString();

    let nextState: DisciplinaryProcessState = proc.estado;
    let nextSancaoTipo = proc.sancaoTipo;
    let nextSancaoDuracao = proc.sancaoDuracaoDias;
    let nextRecurso = {
      ...(proc.recurso || { prazoLimite7DiasUteis: addBusinessDaysIso(nowIso, 7), interposto: false })
    };
    let historyReason = '';

    if (input.action === 'INTERPOR') {
      if (!input.fundamentacao?.trim()) {
        throw new StateMachineError(400, 'APPEAL_REASON_REQUIRED', 'Informe as razões do recurso.');
      }
      nextRecurso = {
        ...nextRecurso,
        interposto: true,
        interpostoAt: nowIso,
        fundamentacao: input.fundamentacao.trim(),
        ...(input.docRef?.trim() ? { docRef: input.docRef.trim() } : {}),
        decisaoRecurso: 'PENDENTE'
      };
      historyReason = 'Recurso disciplinar interposto (Art. 95.º Lei 8/08)';
    } else {
      if (!input.decisaoRecurso) {
        throw new StateMachineError(400, 'APPEAL_RULING_REQUIRED', 'Informe a deliberação do recurso.');
      }
      if (input.decisaoRecurso === 'PROVIDO_ATENUADO') {
        const matrixCheck = validateSanctionByLegalMatrix(
          proc.gravidade,
          input.novaSancaoTipo || proc.sancaoTipo,
          input.novaDuracaoDias ?? proc.sancaoDuracaoDias
        );
        if (!matrixCheck.valid) {
          throw new StateMachineError(422, 'DISCIPLINARY_MATRIX_VIOLATION', matrixCheck.message!);
        }
        nextSancaoTipo = input.novaSancaoTipo || proc.sancaoTipo;
        nextSancaoDuracao =
          nextSancaoTipo === 'ADMOESTACAO' ? 0 : Number(input.novaDuracaoDias ?? proc.sancaoDuracaoDias);
      }
      nextRecurso = {
        ...nextRecurso,
        interposto: true,
        decisaoRecurso: input.decisaoRecurso,
        decididoRecursoAt: nowIso,
        decididoRecursoPor: actor.user.profile.fullName
      };
      if (input.decisaoRecurso === 'PROVIDO_REVOGADO') {
        nextState = 'REVOGADO';
      }
      historyReason = `Recurso julgado: ${input.decisaoRecurso}`;
    }

    const updatedProc: ProcessoDisciplinar = {
      ...proc,
      sancaoTipo: nextSancaoTipo,
      sancaoDuracaoDias: nextSancaoDuracao,
      recurso: nextRecurso,
      estado: nextState,
      historicoEstados: [
        ...proc.historicoEstados,
        {
          estadoAnterior: proc.estado,
          estadoNovo: nextState,
          userId: actor.user.uid,
          userName: actor.user.profile.fullName,
          at: nowIso,
          motivo: historyReason,
          ...(input.docRef?.trim() ? { docRef: input.docRef.trim() } : {})
        }
      ],
      updatedAt: nowIso,
      version: (proc.version || 1) + 1
    };

    const allCases = casesSnap.docs
      .map((d) => d.data() as ProcessoDisciplinar)
      .map((c) => (c.id === proc.id ? updatedProc : c));

    tx.set(caseRef, cleanUndefined(updatedProc));

    const updatedInmate = await syncInmateDisciplinaryInTx(db, tx, inmate, undefined, {
      actorName: actor.user.profile.fullName,
      nowIso,
      preloadedCases: allCases,
      indexSnapExists: indexSnap.exists,
      indexData: indexSnap.exists ? (indexSnap.data() as NationalInmateIndexItem) : undefined
    });

    const auditEvt = buildAuditRecord(actor, {
      action: input.action === 'INTERPOR' ? 'DISCIPLINARY_APPEAL_FILED' : 'DISCIPLINARY_APPEAL_DECIDED',
      targetResource: `pnap/disciplinary/${caseId}`,
      details: `${historyReason} no processo ${proc.caseNumber}.`,
      previousState: proc.estado,
      newState: nextState
    });
    tx.set(db.collection('pnap_audit_logs').doc(auditEvt.eventId), cleanUndefined(auditEvt));

    return { processo: updatedProc, inmate: updatedInmate };
  });
}

export async function startDisciplinaryExecutionTransactional(
  db: Firestore,
  actor: ActorContext,
  caseId: string,
  input?: {
    targetPavilionId?: string;
    targetBlockId?: string;
    targetCellId?: string;
  }
): Promise<{
  processo: ProcessoDisciplinar;
  inmate: Inmate;
  isolationHealthTasks: IsolationHealthTask[];
}> {
  return db.runTransaction(async (tx) => {
    const caseRef = db.collection('pnap_disciplinary_cases').doc(caseId);
    const caseSnap = await tx.get(caseRef);
    if (!caseSnap.exists) {
      throw new StateMachineError(404, 'CASE_NOT_FOUND', 'Processo disciplinar não encontrado.');
    }
    const proc = caseSnap.data() as ProcessoDisciplinar;
    const nowIso = new Date().toISOString();

    const execCheck = canStartSanctionExecution(proc, nowIso);
    if (!execCheck.allowed) {
      throw new StateMachineError(422, 'EXECUTION_BLOCKED', execCheck.reason!);
    }

    const matrixCheck = validateSanctionByLegalMatrix(
      proc.gravidade,
      proc.sancaoTipo,
      proc.sancaoDuracaoDias
    );
    if (!matrixCheck.valid) {
      throw new StateMachineError(422, 'DISCIPLINARY_MATRIX_VIOLATION', matrixCheck.message!);
    }

    const inmateRef = db.collection('pnap_inmates').doc(proc.furId);
    const estRef = db.collection('pnap_establishments').doc(proc.estabelecimentoId);
    const indexRef = db.collection('pnap_national_inmate_index').doc(proc.furId);
    const unitInmatesQuery = db
      .collection('pnap_inmates')
      .where('establishmentId', '==', proc.estabelecimentoId);
    const furCasesQuery = db.collection('pnap_disciplinary_cases').where('furId', '==', proc.furId);

    const [inmateSnap, estSnap, indexSnap, unitInmatesSnap, furCasesSnap] = await Promise.all([
      tx.get(inmateRef),
      tx.get(estRef),
      tx.get(indexRef),
      tx.get(unitInmatesQuery),
      tx.get(furCasesQuery)
    ]);

    if (!inmateSnap.exists) {
      throw new StateMachineError(404, 'INMATE_NOT_FOUND', 'FUR não encontrada.');
    }
    const inmate = inmateSnap.data() as Inmate;
    const est = estSnap.exists ? (estSnap.data() as EstablishmentProfile) : undefined;
    const allInmatesInUnit = unitInmatesSnap.docs.map((d) => d.data() as Inmate);

    const isAdmoestacao = proc.sancaoTipo === 'ADMOESTACAO';
    const isIsolation = proc.sancaoTipo === 'ISOLAMENTO_CELA';
    const durationDays = isAdmoestacao ? 0 : Math.max(1, Number(proc.sancaoDuracaoDias) || 1);
    const fimPrevisto = isAdmoestacao ? nowIso : addCalendarDaysIso(nowIso, durationDays);
    const nextState: DisciplinaryProcessState = isAdmoestacao ? 'CONCLUIDO' : 'SANCAO_EM_EXECUCAO';

    let isolationLink = proc.isolamentoCela;
    let locationUpdate:
      | {
          pavilionId: string;
          pavilionName: string;
          blockId: string;
          cellId: string;
          cellCode: string;
          estUpdated: EstablishmentProfile;
          allocationHistory: Inmate['admission']['allocationHistory'];
        }
      | undefined;
    let nextIsolationState: DisciplinaryIsolationState | undefined;
    let movementRecordToWrite: ReturnType<typeof buildUnifiedMovementRecord> | undefined;

    if (isIsolation) {
      if (inmate.disciplinary?.disciplinaryIsolation?.active) {
        throw new StateMachineError(
          422,
          'ISOLATION_ALREADY_ACTIVE',
          'Recluso já possui isolamento disciplinar ativo.'
        );
      }
      if (!input?.targetPavilionId || !input?.targetBlockId || !input?.targetCellId) {
        throw new StateMachineError(
          400,
          'ISOLATION_CELL_REQUIRED',
          'Selecione uma cela configurada em pavilhão ISOLAMENTO_DISCIPLINAR com vaga disponível.'
        );
      }
      const cellAvail = verifyDisciplinaryCellAvailability({
        est,
        inmate,
        allInmatesInUnit,
        pavilionId: input.targetPavilionId,
        blockId: input.targetBlockId,
        cellId: input.targetCellId
      });
      if (!cellAvail.valid) {
        throw new StateMachineError(422, 'DISCIPLINARY_CELL_UNAVAILABLE', cellAvail.message!);
      }

      const atomic = moveInmateBetweenCellsAtomic({
        est: est!,
        inmateId: inmate.inmateId,
        targetPavilionId: input.targetPavilionId,
        targetBlockId: input.targetBlockId,
        targetCellId: input.targetCellId
      });
      if (!atomic) {
        throw new StateMachineError(500, 'ATOMIC_ISOLATION_MOVE_FAILED', 'Falha ao alocar cela de isolamento.');
      }

      const movementId = uniqueId('mov');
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
        authorizedByUid: actor.user.uid,
        authorizedByName: actor.user.profile.fullName
      });

      locationUpdate = {
        pavilionId: atomic.targetPavilion.pavilionId,
        pavilionName: atomic.targetPavilion.name,
        blockId: atomic.targetBlock.blockId,
        cellId: atomic.targetCell.cellId,
        cellCode: atomic.targetCell.code,
        estUpdated: atomic.updatedEst,
        allocationHistory
      };

      isolationLink = {
        pavilionId: atomic.targetPavilion.pavilionId,
        pavilionName: atomic.targetPavilion.name,
        blockId: atomic.targetBlock.blockId,
        cellId: atomic.targetCell.cellId,
        cellCode: atomic.targetCell.code,
        previousPavilionId: inmate.pavilionId,
        previousBlockId: inmate.blockId,
        previousCellId: inmate.cellId,
        movementIdEntrada: movementId
      };

      nextIsolationState = {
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
      };

      movementRecordToWrite = buildUnifiedMovementRecord({
        movementId,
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
        authorityOrEscort: actor.user.profile.fullName,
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
        receptionConfirmedAt: nowIso,
        receptionConfirmedByUid: actor.user.uid,
        receptionConfirmedByName: actor.user.profile.fullName,
        registeredByUid: actor.user.uid,
        registeredByName: actor.user.profile.fullName,
        notes: `Entrada em cela disciplinar (${durationDays}d) · Processo ${proc.caseNumber}`
      });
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
          userId: actor.user.uid,
          userName: actor.user.profile.fullName,
          at: nowIso,
          motivo: isIsolation
            ? `Início de isolamento disciplinar (${durationDays}d) · Cela ${isolationLink?.cellCode || ''}`
            : `Início de execução: ${DISCIPLINARY_SANCTION_LABELS[proc.sancaoTipo!]} (${durationDays}d)`
        }
      ],
      updatedAt: nowIso,
      version: (proc.version || 1) + 1
    };

    const healthTasks = isIsolation ? generateIsolationHealthTasks(updatedProc) : [];
    const allCases = furCasesSnap.docs
      .map((d) => d.data() as ProcessoDisciplinar)
      .map((c) => (c.id === proc.id ? updatedProc : c));

    tx.set(caseRef, cleanUndefined(updatedProc));

    if (movementRecordToWrite) {
      tx.set(
        db.collection('pnap_movements').doc(movementRecordToWrite.movementId),
        cleanUndefined(movementRecordToWrite)
      );
    }

    for (const task of healthTasks) {
      tx.set(db.collection('pnap_isolation_health_tasks').doc(task.taskId), cleanUndefined(task));
    }

    const updatedInmate = await syncInmateDisciplinaryInTx(
      db,
      tx,
      inmate,
      {
        date: nowIso.slice(0, 10),
        description: proc.descricaoFatos,
        measure: `${proc.caseNumber} · ${DISCIPLINARY_SANCTION_LABELS[proc.sancaoTipo!]}${durationDays > 0 ? ` (${durationDays}d)` : ''}`,
        signedBy: proc.decisao?.decididoPorNome || actor.user.profile.fullName
      },
      {
        updateLocation: locationUpdate,
        isolationState: nextIsolationState,
        actorName: actor.user.profile.fullName,
        nowIso,
        preloadedCases: allCases,
        indexSnapExists: indexSnap.exists,
        indexData: indexSnap.exists ? (indexSnap.data() as NationalInmateIndexItem) : undefined
      }
    );

    const auditEvt = buildAuditRecord(actor, {
      action: 'DISCIPLINARY_EXECUTION_STARTED',
      targetResource: `pnap/disciplinary/${caseId}`,
      details: `Execução iniciada em ${proc.caseNumber}: ${proc.sancaoTipo} (${durationDays}d)${healthTasks.length > 0 ? ` · ${healthTasks.length} tarefas diárias criadas na Saúde` : ''}.`,
      previousState: proc.estado,
      newState: nextState
    });
    tx.set(db.collection('pnap_audit_logs').doc(auditEvt.eventId), cleanUndefined(auditEvt));

    return { processo: updatedProc, inmate: updatedInmate, isolationHealthTasks: healthTasks };
  });
}

export async function completeDisciplinaryExecutionTransactional(
  db: Firestore,
  actor: ActorContext,
  caseId: string,
  input: {
    motivoSaida: string;
    returnPavilionId?: string;
    returnBlockId?: string;
    returnCellId?: string;
  }
): Promise<{ processo: ProcessoDisciplinar; inmate: Inmate }> {
  if (!input.motivoSaida?.trim()) {
    throw new StateMachineError(
      400,
      'COMPLETION_REASON_REQUIRED',
      'Informe o motivo/termo de encerramento manual da sanção.'
    );
  }

  return db.runTransaction(async (tx) => {
    const caseRef = db.collection('pnap_disciplinary_cases').doc(caseId);
    const caseSnap = await tx.get(caseRef);
    if (!caseSnap.exists) {
      throw new StateMachineError(404, 'CASE_NOT_FOUND', 'Processo disciplinar não encontrado.');
    }
    const proc = caseSnap.data() as ProcessoDisciplinar;
    if (proc.estado !== 'SANCAO_EM_EXECUCAO') {
      throw new StateMachineError(
        422,
        'EXECUTION_NOT_ACTIVE',
        `Apenas sanções em SANCAO_EM_EXECUCAO podem ser encerradas manualmente (atual: ${proc.estado}).`
      );
    }

    const inmateRef = db.collection('pnap_inmates').doc(proc.furId);
    const estRef = db.collection('pnap_establishments').doc(proc.estabelecimentoId);
    const indexRef = db.collection('pnap_national_inmate_index').doc(proc.furId);
    const furCasesQuery = db.collection('pnap_disciplinary_cases').where('furId', '==', proc.furId);

    const [inmateSnap, estSnap, indexSnap, furCasesSnap] = await Promise.all([
      tx.get(inmateRef),
      tx.get(estRef),
      tx.get(indexRef),
      tx.get(furCasesQuery)
    ]);
    if (!inmateSnap.exists) {
      throw new StateMachineError(404, 'INMATE_NOT_FOUND', 'FUR não encontrada.');
    }
    const inmate = inmateSnap.data() as Inmate;
    const est = estSnap.exists ? (estSnap.data() as EstablishmentProfile) : undefined;
    const nowIso = new Date().toISOString();

    let locationUpdate:
      | {
          pavilionId: string;
          pavilionName: string;
          blockId: string;
          cellId: string;
          cellCode: string;
          estUpdated: EstablishmentProfile;
          allocationHistory: Inmate['admission']['allocationHistory'];
        }
      | undefined;
    let closedIsolationState: DisciplinaryIsolationState | undefined = inmate.disciplinary?.disciplinaryIsolation;
    let nextIsolationLink = proc.isolamentoCela;
    let returnMovement: ReturnType<typeof buildUnifiedMovementRecord> | undefined;

    if (proc.sancaoTipo === 'ISOLAMENTO_CELA') {
      const targetPavId = input.returnPavilionId || proc.isolamentoCela?.previousPavilionId;
      const targetBlkId = input.returnBlockId || proc.isolamentoCela?.previousBlockId;
      const targetCelId = input.returnCellId || proc.isolamentoCela?.previousCellId;

      if (est && targetPavId && targetBlkId && targetCelId) {
        const atomic = moveInmateBetweenCellsAtomic({
          est,
          inmateId: inmate.inmateId,
          targetPavilionId: targetPavId,
          targetBlockId: targetBlkId,
          targetCellId: targetCelId
        });
        if (atomic) {
          const movementId = uniqueId('mov');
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
            authorizedByUid: actor.user.uid,
            authorizedByName: actor.user.profile.fullName
          });

          locationUpdate = {
            pavilionId: atomic.targetPavilion.pavilionId,
            pavilionName: atomic.targetPavilion.name,
            blockId: atomic.targetBlock.blockId,
            cellId: atomic.targetCell.cellId,
            cellCode: atomic.targetCell.code,
            estUpdated: atomic.updatedEst,
            allocationHistory
          };

          nextIsolationLink = proc.isolamentoCela
            ? {
                ...proc.isolamentoCela,
                movementIdSaida: movementId,
                saidaConfirmadaAt: nowIso,
                saidaConfirmadaPorNome: actor.user.profile.fullName
              }
            : undefined;

          returnMovement = buildUnifiedMovementRecord({
            movementId,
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
            authorityOrEscort: actor.user.profile.fullName,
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
            receptionConfirmedAt: nowIso,
            receptionConfirmedByUid: actor.user.uid,
            receptionConfirmedByName: actor.user.profile.fullName,
            registeredByUid: actor.user.uid,
            registeredByName: actor.user.profile.fullName,
            notes: input.motivoSaida.trim()
          });
        }
      }

      if (closedIsolationState?.active) {
        closedIsolationState = {
          ...closedIsolationState,
          active: false,
          endedAt: nowIso,
          closedByName: actor.user.profile.fullName,
          closedReason: input.motivoSaida.trim()
        };
      }
    }

    const updatedProc: ProcessoDisciplinar = {
      ...proc,
      sancaoFimEfetivo: nowIso,
      ...(nextIsolationLink ? { isolamentoCela: nextIsolationLink } : {}),
      estado: 'CONCLUIDO',
      historicoEstados: [
        ...proc.historicoEstados,
        {
          estadoAnterior: proc.estado,
          estadoNovo: 'CONCLUIDO',
          userId: actor.user.uid,
          userName: actor.user.profile.fullName,
          at: nowIso,
          motivo: `Sanção encerrada manualmente: ${input.motivoSaida.trim()}`
        }
      ],
      updatedAt: nowIso,
      version: (proc.version || 1) + 1
    };

    const allCases = furCasesSnap.docs
      .map((d) => d.data() as ProcessoDisciplinar)
      .map((c) => (c.id === proc.id ? updatedProc : c));

    tx.set(caseRef, cleanUndefined(updatedProc));
    if (returnMovement) {
      tx.set(db.collection('pnap_movements').doc(returnMovement.movementId), cleanUndefined(returnMovement));
    }

    const updatedInmate = await syncInmateDisciplinaryInTx(db, tx, inmate, undefined, {
      updateLocation: locationUpdate,
      isolationState: closedIsolationState,
      actorName: actor.user.profile.fullName,
      nowIso,
      preloadedCases: allCases,
      indexSnapExists: indexSnap.exists,
      indexData: indexSnap.exists ? (indexSnap.data() as NationalInmateIndexItem) : undefined
    });

    const auditEvt = buildAuditRecord(actor, {
      action: 'DISCIPLINARY_EXECUTION_COMPLETED',
      targetResource: `pnap/disciplinary/${caseId}`,
      details: `Execução concluída manualmente em ${proc.caseNumber}: ${input.motivoSaida.trim()}.`,
      previousState: proc.estado,
      newState: 'CONCLUIDO'
    });
    tx.set(db.collection('pnap_audit_logs').doc(auditEvt.eventId), cleanUndefined(auditEvt));

    return { processo: updatedProc, inmate: updatedInmate };
  });
}

export async function recordIsolationHealthTaskTransactional(
  db: Firestore,
  actor: ActorContext,
  taskId: string,
  input: {
    tipoAssistencia: 'AVALIACAO_MEDICA' | 'MEDICACAO' | 'AMBOS';
    medicacaoAdministrada?: string;
    observacaoClinica?: string;
  }
): Promise<{ task: IsolationHealthTask }> {
  const validTypes = ['AVALIACAO_MEDICA', 'MEDICACAO', 'AMBOS'];
  if (!validTypes.includes(input.tipoAssistencia)) {
    throw new StateMachineError(400, 'INVALID_ASSISTANCE_TYPE', 'Tipo de assistência inválido.');
  }

  return db.runTransaction(async (tx) => {
    const taskRef = db.collection('pnap_isolation_health_tasks').doc(taskId);
    const snap = await tx.get(taskRef);
    if (!snap.exists) {
      throw new StateMachineError(404, 'TASK_NOT_FOUND', 'Tarefa de assistência médica em isolamento não encontrada.');
    }
    const existing = snap.data() as IsolationHealthTask;
    const nowIso = new Date().toISOString();
    const updated: IsolationHealthTask = {
      ...existing,
      status: 'REALIZADA',
      profissionalUid: actor.user.uid,
      profissionalNome: actor.user.profile.fullName,
      assistenciaAt: nowIso,
      tipoAssistencia: input.tipoAssistencia,
      ...(input.medicacaoAdministrada?.trim()
        ? { medicacaoAdministrada: input.medicacaoAdministrada.trim().slice(0, 400) }
        : {}),
      ...(input.observacaoClinica?.trim()
        ? { observacaoClinica: input.observacaoClinica.trim().slice(0, 1500) }
        : {})
    };

    tx.set(taskRef, cleanUndefined(updated));

    const auditEvt = buildAuditRecord(actor, {
      action: 'ISOLATION_DAILY_HEALTH_RECORDED',
      targetResource: `pnap/isolation_health_tasks/${taskId}`,
      details: `Assistência diária obrigatória (Dia ${existing.diaNumero} · ${existing.caseNumber}) registada por ${actor.user.profile.fullName}.`
    });
    tx.set(db.collection('pnap_audit_logs').doc(auditEvt.eventId), cleanUndefined(auditEvt));

    return { task: updated };
  });
}

// ============================================================================
// MÓDULO SAÚDE OPERACIONAL (LEI 8/08 ART. 51.º–58.º & DEC. EXEC. 272/16 ART. 14.º, 120.º–137.º)
// ============================================================================

export async function getHealthOperationalCountersQuery(
  db: Firestore,
  actor: ActorContext,
  filterProvinceId?: ProvinceId
): Promise<HealthOperationalCounters> {
  const user = actor.user;
  const role = user.assignments.role;
  const isGlobal =
    role === 'CENTRAL_ADMIN' ||
    (role === 'AUDITOR_INSPECTOR' && user.assignments.assignedProvinceId === 'all');
  const targetProv = isGlobal ? filterProvinceId : (user.assignments.assignedProvinceId as ProvinceId);

  const [inmatesSnap, triagesSnap, admSnap, tasksSnap, condSnap, exitReqsSnap] = await Promise.all([
    targetProv
      ? db.collection('pnap_inmates').where('provinceId', '==', targetProv).get()
      : db.collection('pnap_inmates').get(),
    targetProv
      ? db.collection('pnap_health_triages').where('provinceId', '==', targetProv).get()
      : db.collection('pnap_health_triages').get(),
    targetProv
      ? db.collection('pnap_admissions').where('provinceId', '==', targetProv).get()
      : db.collection('pnap_admissions').get(),
    targetProv
      ? db.collection('pnap_isolation_health_tasks').where('provinceId', '==', targetProv).get()
      : db.collection('pnap_isolation_health_tasks').get(),
    targetProv
      ? db.collection('pnap_conducoes_externas').where('provinceId', '==', targetProv).get()
      : db.collection('pnap_conducoes_externas').get(),
    targetProv
      ? db.collection('pnap_health_exit_requests').where('provinceId', '==', targetProv).get()
      : db.collection('pnap_health_exit_requests').get()
  ]);

  const raw = computeHealthOperationalCounters({
    user,
    requestedProvinceId: filterProvinceId,
    inmates: inmatesSnap.docs.map((d) => d.data() as Inmate),
    triages: triagesSnap.docs.map((d) => d.data() as TriagemEntradaSaude),
    admissions: admSnap.docs.map((d) => d.data() as AdmissionRecord),
    isolationTasks: tasksSnap.docs.map((d) => d.data() as IsolationHealthTask),
    conductions: condSnap.docs.map((d) => d.data() as ExternalConductionRecord),
    exitRequests: exitReqsSnap.docs.map((d) => d.data() as SolicitacaoSaidaMedica)
  });

  return sanitizeHealthCountersResponse(raw);
}

export async function getHealthWorkspaceDataQuery(
  db: Firestore,
  actor: ActorContext,
  filterProvinceId?: ProvinceId
): Promise<{
  triagens72h: TriagemEntradaSaude[];
  isolationTasks: IsolationHealthTask[];
  atendimentos: AtendimentoClinico[];
  prescricoes: Prescricao[];
  saidasMedicas: SolicitacaoSaidaMedica[];
  pendingDeaths: ReleaseRecord[];
  counters: HealthOperationalCounters;
  workFitnessQueue: WorkFitnessQueueItem[];
  workFitnessEvaluations: WorkFitnessEvaluationRecord[];
  priorityFollowUps: PriorityClinicalFollowUp[];
  sanitaryInspections: SanitaryInspectionRecord[];
  inmateClinicalSummaries: HealthWorkspaceInmateSummary[];
}> {
  if (actor.user.assignments.role !== 'HEALTH_SPECIALIST') {
    throw new StateMachineError(
      403,
      'CLINICAL_SECRECY_VIOLATION',
      'Sigilo Clínico: o painel clínico completo é exclusivo ao perfil HEALTH_SPECIALIST.'
    );
  }

  const user = actor.user;
  const prov = user.assignments.assignedProvinceId;
  const targetProv = prov && prov !== 'all' ? (prov as ProvinceId) : filterProvinceId;

  const [
    inmatesSnap,
    admSnap,
    triagesSnap,
    tasksSnap,
    atendSnap,
    prescSnap,
    exitReqsSnap,
    condSnap,
    relSnap,
    worksSnap,
    plansSnap,
    estSnap
  ] = await Promise.all([
    targetProv
      ? db.collection('pnap_inmates').where('provinceId', '==', targetProv).get()
      : db.collection('pnap_inmates').get(),
    targetProv
      ? db.collection('pnap_admissions').where('provinceId', '==', targetProv).get()
      : db.collection('pnap_admissions').get(),
    targetProv
      ? db.collection('pnap_health_triages').where('provinceId', '==', targetProv).get()
      : db.collection('pnap_health_triages').get(),
    targetProv
      ? db.collection('pnap_isolation_health_tasks').where('provinceId', '==', targetProv).get()
      : db.collection('pnap_isolation_health_tasks').get(),
    targetProv
      ? db.collection('pnap_health_consultations').where('provinceId', '==', targetProv).get()
      : db.collection('pnap_health_consultations').get(),
    targetProv
      ? db.collection('pnap_health_prescriptions').where('provinceId', '==', targetProv).get()
      : db.collection('pnap_health_prescriptions').get(),
    targetProv
      ? db.collection('pnap_health_exit_requests').where('provinceId', '==', targetProv).get()
      : db.collection('pnap_health_exit_requests').get(),
    targetProv
      ? db.collection('pnap_conducoes_externas').where('provinceId', '==', targetProv).get()
      : db.collection('pnap_conducoes_externas').get(),
    targetProv
      ? db.collection('pnap_releases').where('provinceId', '==', targetProv).get()
      : db.collection('pnap_releases').get(),
    targetProv
      ? db.collection('pnap_rehab_work').where('provinceId', '==', targetProv).get()
      : db.collection('pnap_rehab_work').get(),
    targetProv
      ? db.collection('pnap_rehab_plans').where('provinceId', '==', targetProv).get()
      : db.collection('pnap_rehab_plans').get(),
    targetProv
      ? db.collection('pnap_establishments').where('provinceId', '==', targetProv).get()
      : db.collection('pnap_establishments').get()
  ]);

  const env = resolveScopeEnvelope(user);
  const inmates = inmatesSnap.docs.map((d) => d.data() as Inmate);
  const scopedInmates = inmates.filter((i) =>
    canUserScopeHealthRecord(user, i.provinceId, i.establishmentId, filterProvinceId, {
      pavilionId: i.pavilionId,
      blockId: i.blockId,
      cellId: i.cellId
    })
  );
  const scopedInmateIds = new Set(scopedInmates.map((i) => i.inmateId));
  const matchesSubUnit = (furId?: string) =>
    !env.hasSubEstablishmentConfinement || (Boolean(furId) && scopedInmateIds.has(furId!));

  const inmateMap = new Map(inmates.map((i) => [i.inmateId, i]));
  const admissions = admSnap.docs.map((d) => d.data() as AdmissionRecord);
  const storedTriages = triagesSnap.docs.map((d) => d.data() as TriagemEntradaSaude);
  const triageByAdmId = new Map(storedTriages.map((t) => [t.admissionId, t]));

  // Garante backfill automático de triagens para admissões pendentes criadas anteriormente
  const combinedTriages: TriagemEntradaSaude[] = [...storedTriages];
  for (const adm of admissions) {
    if (!triageByAdmId.has(adm.admissionId) && adm.medicalTriage72h?.status === 'PENDENTE') {
      const inm = inmateMap.get(adm.inmateId);
      if (inm) {
        combinedTriages.push(buildAutoTriagemEntrada72h({ inmate: inm, admission: adm }));
      }
    }
  }

  const triagens72h = combinedTriages
    .filter(
      (t) =>
        canUserScopeHealthRecord(user, t.provinceId, t.estabelecimentoId, filterProvinceId) &&
        matchesSubUnit(t.furId)
    )
    .sort((a, b) => a.prazo72hAt.localeCompare(b.prazo72hAt));

  const isolationTasks = tasksSnap.docs
    .map((d) => d.data() as IsolationHealthTask)
    .filter(
      (t) =>
        canUserScopeHealthRecord(user, t.provinceId, t.estabelecimentoId, filterProvinceId) &&
        matchesSubUnit(t.furId)
    )
    .sort((a, b) => a.dataPrevista.localeCompare(b.dataPrevista));

  const atendimentos = atendSnap.docs
    .map((d) => d.data() as AtendimentoClinico)
    .filter(
      (a) =>
        canUserScopeHealthRecord(user, a.provinceId, a.estabelecimentoId, filterProvinceId) &&
        matchesSubUnit(a.furId)
    )
    .sort((a, b) => b.atendimentoAt.localeCompare(a.atendimentoAt));

  const prescricoes = prescSnap.docs
    .map((d) => d.data() as Prescricao)
    .filter(
      (p) =>
        canUserScopeHealthRecord(user, p.provinceId, p.estabelecimentoId, filterProvinceId) &&
        matchesSubUnit(p.furId)
    )
    .sort((a, b) => b.prescritoEm.localeCompare(a.prescritoEm));

  const saidasMedicas = exitReqsSnap.docs
    .map((d) => d.data() as SolicitacaoSaidaMedica)
    .filter(
      (s) =>
        canUserScopeHealthRecord(user, s.provinceId, s.estabelecimentoId, filterProvinceId) &&
        matchesSubUnit(s.furId)
    )
    .sort((a, b) => b.solicitadoEm.localeCompare(a.solicitadoEm));

  const pendingDeaths = relSnap.docs
    .map((d) => d.data() as ReleaseRecord)
    .filter(
      (r) =>
        r.reason === 'OBITO' &&
        r.workflowStage === 'OBITO_ATESTADO_SAUDE_PENDENTE' &&
        canUserScopeHealthRecord(user, r.provinceId, r.establishmentId, filterProvinceId) &&
        matchesSubUnit(r.inmateId)
    );

  const scopedWorks = worksSnap.docs
    .map((d) => d.data() as RegistoTrabalhoOficina)
    .filter(
      (w) =>
        canUserScopeHealthRecord(user, w.provinceId, w.estabelecimentoId, filterProvinceId) &&
        matchesSubUnit(w.furId)
    );
  const scopedPlans = plansSnap.docs
    .map((d) => d.data() as PlanoIndividualReabilitacao)
    .filter(
      (p) =>
        canUserScopeHealthRecord(user, p.provinceId, p.estabelecimentoId, filterProvinceId) &&
        matchesSubUnit(p.furId)
    );

  const workFitnessResult = computeWorkFitnessQueue({
    inmates: scopedInmates,
    works: scopedWorks,
    plans: scopedPlans
  });

  // Subcoleção clínica pnap_inmates/{id}/health_records (sem coleções paralelas)
  const activeScopedInmates = scopedInmates
    .filter((i) => i.currentStatus !== 'LIBERTADO' && i.currentStatus !== 'FALECIDO')
    .slice(0, 200);
  const workFitnessEvaluations: WorkFitnessEvaluationRecord[] = [];
  const priorityFollowUps: PriorityClinicalFollowUp[] = [];

  await Promise.all(
    activeScopedInmates.map(async (inm) => {
      try {
        const hrSnap = await db
          .collection('pnap_inmates')
          .doc(inm.inmateId)
          .collection('health_records')
          .get();
        hrSnap.docs.forEach((doc) => {
          const rec = doc.data() as HealthRecord;
          if (rec.recordKind === 'WORK_FITNESS' && rec.workFitnessData) {
            workFitnessEvaluations.push(rec.workFitnessData);
          } else if (rec.recordKind === 'PRIORITY_FOLLOWUP' && rec.priorityFollowUpData) {
            priorityFollowUps.push(rec.priorityFollowUpData);
          }
        });
      } catch {
        // segue sem bloquear painel caso subcoleção ainda não exista
      }
    })
  );

  workFitnessEvaluations.sort((a, b) =>
    (b.evaluatedAt || b.recordedAt).localeCompare(a.evaluatedAt || a.recordedAt)
  );
  priorityFollowUps.sort((a, b) =>
    (b.updatedAt || b.recordedAt).localeCompare(a.updatedAt || a.recordedAt)
  );

  const sanitaryInspections = sanitizeSanitaryInspectionsList(
    estSnap.docs
      .map((d) => d.data() as EstablishmentProfile)
      .filter((e) => canUserScopeHealthRecord(user, e.provinceId, e.establishmentId, filterProvinceId))
      .flatMap((e) => e.sanitaryInspections || [])
  );

  const inmateClinicalSummaries: HealthWorkspaceInmateSummary[] = scopedInmates.map((i) => ({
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

  const conductions = condSnap.docs.map((d) => d.data() as ExternalConductionRecord);
  const counters = sanitizeHealthCountersResponse(
    computeHealthOperationalCounters({
      user,
      requestedProvinceId: filterProvinceId,
      inmates,
      triages: triagens72h,
      admissions,
      isolationTasks,
      conductions,
      exitRequests: saidasMedicas,
      atendimentos
    })
  );

  return {
    triagens72h,
    isolationTasks,
    atendimentos,
    prescricoes,
    saidasMedicas,
    pendingDeaths,
    counters,
    workFitnessQueue: workFitnessResult.items,
    workFitnessEvaluations,
    priorityFollowUps,
    sanitaryInspections,
    inmateClinicalSummaries
  };
}

export async function completeTriagemEntradaSaudeTransactional(
  db: Firestore,
  actor: ActorContext,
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
): Promise<{ triage: TriagemEntradaSaude; inmate: Inmate; healthRecord: HealthRecord }> {
  return db.runTransaction(async (tx) => {
    const triRef = db.collection('pnap_health_triages').doc(triageId);
    const triSnap = await tx.get(triRef);
    const resolvedAdmissionId =
      (triSnap.exists ? (triSnap.data() as TriagemEntradaSaude).admissionId : input.admissionId) ||
      (triageId.startsWith('tri-') ? triageId.slice(4) : '');
    const admRef = resolvedAdmissionId
      ? db.collection('pnap_admissions').doc(resolvedAdmissionId)
      : null;
    const admSnap = admRef ? await tx.get(admRef) : null;

    const resolvedFurId =
      (triSnap.exists ? (triSnap.data() as TriagemEntradaSaude).furId : undefined) ||
      (admSnap?.exists ? (admSnap.data() as AdmissionRecord).inmateId : undefined) ||
      input.furId;
    if (!resolvedFurId) {
      throw new StateMachineError(404, 'TRIAGE_FUR_NOT_FOUND', 'Triagem ou FUR associada não encontrada.');
    }

    const inmateRef = db.collection('pnap_inmates').doc(resolvedFurId);
    const inmateSnap = await tx.get(inmateRef);
    if (!inmateSnap.exists) {
      throw new StateMachineError(404, 'INMATE_NOT_FOUND', 'FUR não encontrada.');
    }
    const inmate = inmateSnap.data() as Inmate;

    const validation = validateTriagemEntradaPayload({
      sinaisVitais: input.sinaisVitais,
      lesoesEntrada: input.lesoesEntrada,
      gestanteMes: input.gestanteMes,
      inmateGender: inmate.profile.gender
    });
    if (!validation.valid) {
      throw new StateMachineError(422, 'INVALID_TRIAGE_PAYLOAD', validation.message || 'Dados de triagem inválidos.');
    }

    const nowIso = new Date().toISOString();
    const baseTriage: TriagemEntradaSaude = triSnap.exists
      ? (triSnap.data() as TriagemEntradaSaude)
      : admSnap?.exists
      ? buildAutoTriagemEntrada72h({ inmate, admission: admSnap.data() as AdmissionRecord, nowIso })
      : {
          id: triageId,
          furId: inmate.inmateId,
          admissionId: resolvedAdmissionId || inmate.admission.admissionId,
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
        };

    const chronic = (input.doencasCronicas || []).map((s) => s.trim()).filter(Boolean);
    const transmissible = (input.doencasTransmissiveis || []).map((s) => s.trim()).filter(Boolean);
    const allergies = (input.alergias || []).map((s) => s.trim()).filter(Boolean);
    const diets = (input.dietas || []).map((s) => s.trim()).filter(Boolean);
    const alertaContagio = Boolean(
      input.alertaContagio ||
        transmissible.length > 0 ||
        input.triageOutcome === 'ISOLAMENTO_SANITARIO'
    );
    const resolvedOutcome: HealthRecord['triageOutcome'] =
      input.triageOutcome || (alertaContagio ? 'ISOLAMENTO_SANITARIO' : 'APTO_COMUM');

    const updatedTriage: TriagemEntradaSaude = {
      ...baseTriage,
      status: 'CONCLUIDA',
      concluidaEm: nowIso,
      sinaisVitais: input.sinaisVitais || {},
      lesoesEntrada: {
        possuiLesoes: Boolean(input.lesoesEntrada?.possuiLesoes),
        ...(input.lesoesEntrada?.descricao?.trim()
          ? { descricao: input.lesoesEntrada.descricao.trim() }
          : {}),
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
      ...(input.observacoesClinicas?.trim()
        ? { observacoesClinicas: input.observacoesClinicas.trim() }
        : {}),
      profissionalUid: actor.user.uid,
      profissionalNome: actor.user.profile.fullName,
      updatedAt: nowIso
    };

    const hrId = uniqueId('hr');
    const vitalSummary = [
      input.sinaisVitais?.pressaoArterial ? `TA ${input.sinaisVitais.pressaoArterial}` : '',
      input.sinaisVitais?.temperaturaC ? `Temp ${input.sinaisVitais.temperaturaC}°C` : '',
      input.sinaisVitais?.frequenciaCardiaca ? `FC ${input.sinaisVitais.frequenciaCardiaca}bpm` : '',
      input.sinaisVitais?.resumo || ''
    ]
      .filter(Boolean)
      .join(' · ');

    const healthRecord: HealthRecord = {
      recordId: hrId,
      inmateId: inmate.inmateId,
      provinceId: inmate.provinceId,
      establishmentId: inmate.establishmentId,
      ...(input.grupoSanguineo?.trim() ? { bloodType: input.grupoSanguineo.trim() } : {}),
      ...(input.sinaisVitais?.pressaoArterial?.trim()
        ? { bloodPressure: input.sinaisVitais.pressaoArterial.trim() }
        : {}),
      ...(vitalSummary ? { vitalSigns: vitalSummary } : {}),
      clinicalDiagnosis:
        [...transmissible, ...chronic].join(', ') || 'Triagem de Entrada (Art. 14.º NEP) concluída',
      chronicDiseases: chronic,
      prescribedMedication: [],
      mentalHealthNotes: input.riscoSuicidio ? 'Risco autoagressão sinalizado' : 'Sem alterações agudas',
      clinicalObservations:
        input.observacoesClinicas?.trim() ||
        (updatedTriage.lesoesEntrada.possuiLesoes
          ? `Lesões à entrada: ${updatedTriage.lesoesEntrada.descricao}`
          : 'Exame físico de entrada registado'),
      triageOutcome: resolvedOutcome,
      recordedByUid: actor.user.uid,
      recordedByName: actor.user.profile.fullName,
      recordedAt: nowIso
    };

    const nextVersion = (inmate.version || 1) + 1;
    let updatedInmate = applyOperationalHealthFlagsToInmate(
      {
        ...inmate,
        health: {
          ...inmate.health,
          ...(input.grupoSanguineo?.trim() ? { bloodType: input.grupoSanguineo.trim() } : {}),
          allergies,
          lastMedicalCheckup: nowIso.slice(0, 10)
        },
        version: nextVersion,
        updatedAt: nowIso,
        updatedBy: actor.user.profile.fullName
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

    tx.set(triRef, cleanUndefined(updatedTriage));
    tx.set(inmateRef.collection('health_records').doc(hrId), cleanUndefined(healthRecord));
    tx.set(inmateRef, cleanUndefined(updatedInmate));

    if (admRef && admSnap && admSnap.exists) {
      const adm = admSnap.data() as AdmissionRecord;
      const hasRestriction =
        alertaContagio ||
        resolvedOutcome !== 'APTO_COMUM' ||
        (input.gestanteMes !== undefined && input.gestanteMes >= 8) ||
        Boolean(input.restricaoCela?.trim());
      const opAlerts = Array.from(
        new Set([
          ...(adm.medicalTriage72h?.operationalRiskAlerts || []),
          ...(alertaContagio ? ['Isolamento Sanitário / Risco Contágio'] : []),
          ...(input.gestanteMes && input.gestanteMes >= 8 ? ['Gestante >= 8.º mês (Materno-Infantil)'] : []),
          ...(input.riscoSuicidio ? ['Vigilância Anti-Autoagressão'] : []),
          ...(input.mobilidadeReduzida ? ['Acessibilidade Piso Térreo'] : []),
          ...(input.restricaoCela?.trim() ? [input.restricaoCela.trim()] : [])
        ])
      );
      const nextAdm: AdmissionRecord = {
        ...adm,
        stage: adm.stage === 'HOMOLOGADO' ? 'HOMOLOGADO' : 'EXAME_MEDICO_CONCLUIDO',
        medicalTriage72h: {
          ...(adm.medicalTriage72h || { dueAt: updatedTriage.prazo72hAt }),
          status: hasRestriction ? 'RESTRICAO_CLINICA' : 'CONCLUIDO',
          completedAt: nowIso,
          ...(hasRestriction ? { isolationRequested: true } : {}),
          operationalRiskAlerts: opAlerts,
          recordedByRole: 'HEALTH_SPECIALIST',
          recordedByName: actor.user.profile.fullName
        }
      };
      tx.set(admRef, cleanUndefined(nextAdm));
    }

    const auditEvt = buildAuditRecord(actor, {
      action: 'HEALTH_ENTRY_TRIAGE_72H_COMPLETED',
      targetResource: `pnap/health/triagens/${triageId}`,
      details: `Triagem Art. 14.º NEP concluída para FUR ${inmate.profile.matricula} (${resolvedOutcome}). Sigilo clínico preservado.`,
      resultingVersion: nextVersion
    });
    tx.set(db.collection('pnap_audit_logs').doc(auditEvt.eventId), cleanUndefined(auditEvt));

    return { triage: updatedTriage, inmate: updatedInmate, healthRecord };
  });
}

export async function createAtendimentoClinicoTransactional(
  db: Firestore,
  actor: ActorContext,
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
): Promise<{
  atendimento: AtendimentoClinico;
  prescricoes: Prescricao[];
  healthRecord: HealthRecord;
  inmate: Inmate;
}> {
  if (!input.furId?.trim() || !input.queixa?.trim() || !input.exameObjetivo?.trim() || !input.diagnostico?.trim()) {
    throw new StateMachineError(
      422,
      'MISSING_CLINICAL_CONSULTATION_FIELDS',
      'Art. 120.º NEP: FUR, queixa, exame objetivo e diagnóstico são obrigatórios.'
    );
  }

  return db.runTransaction(async (tx) => {
    const inmateRef = db.collection('pnap_inmates').doc(input.furId.trim());
    const inmateSnap = await tx.get(inmateRef);
    if (!inmateSnap.exists) {
      throw new StateMachineError(404, 'INMATE_NOT_FOUND', 'FUR não encontrada.');
    }
    const inmate = inmateSnap.data() as Inmate;
    if (resolveEffectiveCustodyState(inmate) === 'FALECIDO') {
      throw new StateMachineError(409, 'INMATE_DECEASED', 'Não é possível registar atendimento em FUR FALECIDO.');
    }
    if (input.gestanteMes !== undefined && input.gestanteMes > 0 && inmate.profile.gender === 'M') {
      throw new StateMachineError(422, 'INVALID_GESTATION_GENDER', 'Sinalizador gestante aplicável apenas ao sexo feminino.');
    }

    const nowIso = new Date().toISOString();
    const atendId = uniqueId('atend');
    const hrId = uniqueId('hr');
    const regime = input.regimeInternamento || (input.tipoAtendimento === 'ENFERMARIA' ? 'ENFERMARIA' : 'AMBULATORIO');
    const alertaContagio = Boolean(input.alertaContagio);

    const createdPrescs: Prescricao[] = (input.prescricoes || [])
      .filter((p) => p.medicamento?.trim() && p.dosagem?.trim() && p.posologia?.trim())
      .slice(0, 15)
      .map((p, idx) => ({
        id: `presc-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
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
        prescritoPorUid: actor.user.uid,
        prescritoPorNome: actor.user.profile.fullName,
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
      profissionalUid: actor.user.uid,
      profissionalNome: actor.user.profile.fullName,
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
      recordedByUid: actor.user.uid,
      recordedByName: actor.user.profile.fullName,
      recordedAt: nowIso
    };

    const nextVersion = (inmate.version || 1) + 1;
    const updatedInmate = applyOperationalHealthFlagsToInmate(
      {
        ...inmate,
        health: {
          ...inmate.health,
          lastMedicalCheckup: nowIso.slice(0, 10)
        },
        version: nextVersion,
        updatedAt: nowIso,
        updatedBy: actor.user.profile.fullName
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

    tx.set(db.collection('pnap_health_consultations').doc(atendId), cleanUndefined(atendimento));
    createdPrescs.forEach((p) => {
      tx.set(db.collection('pnap_health_prescriptions').doc(p.id), cleanUndefined(p));
    });
    tx.set(inmateRef.collection('health_records').doc(hrId), cleanUndefined(healthRecord));
    tx.set(inmateRef, cleanUndefined(updatedInmate));

    const auditEvt = buildAuditRecord(actor, {
      action: 'CLINICAL_CONSULTATION_RECORDED',
      targetResource: `pnap/health/consultations/${atendId}`,
      details: `Atendimento clínico imutável (${atendimento.tipoAtendimento}) em FUR ${inmate.profile.matricula} com ${createdPrescs.length} prescrição(ões). Sigilo clínico preservado.`,
      resultingVersion: nextVersion
    });
    tx.set(db.collection('pnap_audit_logs').doc(auditEvt.eventId), cleanUndefined(auditEvt));

    return { atendimento, prescricoes: createdPrescs, healthRecord, inmate: updatedInmate };
  });
}

export async function dispensePrescricaoFarmaciaTransactional(
  db: Firestore,
  actor: ActorContext,
  prescricaoId: string,
  input: {
    farmaciaEstado: 'DISPENSADA_PARCIAL' | 'DISPENSADA_TOTAL' | 'SUSPENSA';
    loteFarmacia?: string;
    quantidadeDispensada?: string;
  }
): Promise<{ prescricao: Prescricao }> {
  const validStates = ['DISPENSADA_PARCIAL', 'DISPENSADA_TOTAL', 'SUSPENSA'];
  if (!validStates.includes(input.farmaciaEstado)) {
    throw new StateMachineError(422, 'INVALID_PHARMACY_STATE', 'Estado de farmácia inválido.');
  }

  return db.runTransaction(async (tx) => {
    const prescRef = db.collection('pnap_health_prescriptions').doc(prescricaoId);
    const snap = await tx.get(prescRef);
    if (!snap.exists) {
      throw new StateMachineError(404, 'PRESCRIPTION_NOT_FOUND', 'Prescrição não encontrada.');
    }
    const existing = snap.data() as Prescricao;
    const nowIso = new Date().toISOString();
    const updated: Prescricao = {
      ...existing,
      farmaciaEstado: input.farmaciaEstado,
      ...(input.loteFarmacia?.trim() ? { loteFarmacia: input.loteFarmacia.trim() } : {}),
      ...(input.quantidadeDispensada?.trim()
        ? { quantidadeDispensada: input.quantidadeDispensada.trim() }
        : {}),
      dispensadaEm: nowIso,
      dispensadaPorUid: actor.user.uid,
      dispensadaPorNome: actor.user.profile.fullName,
      updatedAt: nowIso
    };

    tx.set(prescRef, cleanUndefined(updated));
    const auditEvt = buildAuditRecord(actor, {
      action: 'PHARMACY_PRESCRIPTION_DISPENSED',
      targetResource: `pnap/health/prescriptions/${prescricaoId}`,
      details: `Controlo farmácia EP (${input.farmaciaEstado}) na prescrição ${prescricaoId} para FUR ${existing.matricula}.`
    });
    tx.set(db.collection('pnap_audit_logs').doc(auditEvt.eventId), cleanUndefined(auditEvt));

    return { prescricao: updated };
  });
}

export async function createSolicitacaoSaidaMedicaTransactional(
  db: Firestore,
  actor: ActorContext,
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
): Promise<{ solicitacao: SolicitacaoSaidaMedica; conduction: ExternalConductionRecord }> {
  if (!input.furId?.trim() || !input.unidadeHospitalarDestino?.trim() || !input.justificativaClinica?.trim()) {
    throw new StateMachineError(
      422,
      'MISSING_MEDICAL_EXIT_FIELDS',
      'FUR, unidade hospitalar de destino e justificativa clínica são obrigatórios.'
    );
  }

  return db.runTransaction(async (tx) => {
    const inmateRef = db.collection('pnap_inmates').doc(input.furId.trim());
    const inmateSnap = await tx.get(inmateRef);
    if (!inmateSnap.exists) {
      throw new StateMachineError(404, 'INMATE_NOT_FOUND', 'FUR não encontrada.');
    }
    const inmate = inmateSnap.data() as Inmate;

    const openCondSnap = await tx.get(
      db
        .collection('pnap_conducoes_externas')
        .where('establishmentId', '==', inmate.establishmentId)
    );
    const existingConductions = openCondSnap.docs.map((d) => d.data() as ExternalConductionRecord);

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const urgencia = Boolean(input.urgencia);
    const depIso =
      input.dataHoraSugerida?.trim() ||
      new Date(nowMs + (urgencia ? 1 : 26) * 3600000).toISOString().slice(0, 16);
    const retIso =
      input.retornoPrevisto?.trim() ||
      new Date(Date.parse(depIso) + (input.tipoSolicitacao === 'INTERNAMENTO_HOSPITALAR' ? 48 : 5) * 3600000)
        .toISOString()
        .slice(0, 16);

    const guiaRef =
      input.guiaMedicaRef?.trim() ||
      (!urgencia ? `GM-SAUDE-${nowIso.slice(0, 4)}-${String(nowMs).slice(-5)}` : undefined);

    const validation = validateExternalConductionSubmission({
      inmates: [inmate],
      existingConductions,
      input: {
        tipo: 'SAUDE_EXTERNA',
        urgencia,
        medicalPostAttestedBy: actor.user.profile.fullName,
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
      throw new StateMachineError(422, 'CONDUCTION_HARD_BLOCK', validation.blockedReasons.join(' '));
    }

    const reqId = uniqueId('medexit');
    const conducaoId = uniqueId('cond');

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
      solicitadoPorUid: actor.user.uid,
      solicitadoPorNome: actor.user.profile.fullName,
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
      medicalPostAttestedBy: actor.user.profile.fullName,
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
      createdByUid: actor.user.uid,
      createdByName: actor.user.profile.fullName,
      updatedAt: nowIso,
      version: 1
    };

    tx.set(db.collection('pnap_health_exit_requests').doc(reqId), cleanUndefined(solicitacao));
    tx.set(db.collection('pnap_conducoes_externas').doc(conducaoId), cleanUndefined(conduction));

    const auditEvt = buildAuditRecord(actor, {
      action: 'HEALTH_EXTERNAL_EXIT_REQUESTED',
      targetResource: `pnap/health/exit_requests/${reqId}`,
      details: `Pedido de saída médica (${solicitacao.tipoSolicitacao}, urgência=${urgencia}) para ${solicitacao.unidadeHospitalarDestino} encaminhado a Conduções Externas (${conducaoId}). Sigilo clínico preservado.`
    });
    tx.set(db.collection('pnap_audit_logs').doc(auditEvt.eventId), cleanUndefined(auditEvt));

    return { solicitacao, conduction };
  });
}

// --- MÓDULO REABILITAÇÃO (LEI N.º 8/08 ART. 59.º–62.º, 65.º–68.º, 73.º & DEC. EXEC. N.º 272/16 ART. 16.º–21.º) ---

export async function getRehabilitationWorkspaceDataQuery(
  db: Firestore,
  actor: ActorContext,
  requestedProvinceId?: ProvinceId
): Promise<{
  plans: PlanoIndividualReabilitacao[];
  educations: MatriculaEnsinoFormacao[];
  works: RegistoTrabalhoOficina[];
  opinions: ParecerReabilitacao[];
  kpis: RehabilitationWorkspaceKpis;
}> {
  const role = actor.user.assignments.role;
  const isGlobal =
    role === 'CENTRAL_ADMIN' ||
    (role === 'AUDITOR_INSPECTOR' && actor.user.assignments.assignedProvinceId === 'all');
  const scopeProvince = isGlobal
    ? requestedProvinceId
    : actor.user.assignments.assignedProvinceId;

  const queryScoped = async <T>(colName: string, provField = 'provinceId'): Promise<T[]> => {
    const ref = db.collection(colName);
    const snap = scopeProvince
      ? await ref.where(provField, '==', scopeProvince).get()
      : await ref.get();
    return snap.docs.map((d) => d.data() as T);
  };

  const [rawPlans, rawEducations, rawWorks, rawOpinions, rawInmates, rawAdmissions] =
    await Promise.all([
      queryScoped<PlanoIndividualReabilitacao>('pnap_rehab_plans'),
      queryScoped<MatriculaEnsinoFormacao>('pnap_rehab_education'),
      queryScoped<RegistoTrabalhoOficina>('pnap_rehab_work'),
      queryScoped<ParecerReabilitacao>('pnap_rehab_opinions'),
      queryScoped<Inmate>('pnap_inmates'),
      queryScoped<AdmissionRecord>('pnap_admissions')
    ]);

  const rehabEnv = resolveScopeEnvelope(actor.user);
  const inmates = rawInmates
    .filter((i) =>
      canUserScopeRehab(actor.user, i.provinceId, i.establishmentId, requestedProvinceId, {
        pavilionId: i.pavilionId,
        blockId: i.blockId,
        cellId: i.cellId
      })
    )
    .map((i) => redactInmateClinicalData(i, role));
  const scopedInmateIds = new Set(inmates.map((i) => i.inmateId));
  const matchesSubUnit = (furId?: string) =>
    !rehabEnv.hasSubEstablishmentConfinement || (Boolean(furId) && scopedInmateIds.has(furId!));

  const plans = rawPlans.filter(
    (p) =>
      canUserScopeRehab(actor.user, p.provinceId, p.estabelecimentoId, requestedProvinceId) &&
      matchesSubUnit(p.furId)
  );
  const educations = rawEducations.filter(
    (e) =>
      canUserScopeRehab(actor.user, e.provinceId, e.estabelecimentoId, requestedProvinceId) &&
      matchesSubUnit(e.furId)
  );
  const works = rawWorks.filter(
    (w) =>
      canUserScopeRehab(actor.user, w.provinceId, w.estabelecimentoId, requestedProvinceId) &&
      matchesSubUnit(w.furId)
  );
  const opinions = rawOpinions.filter(
    (o) =>
      canUserScopeRehab(actor.user, o.provinceId, o.estabelecimentoId, requestedProvinceId) &&
      matchesSubUnit(o.furId)
  );
  const admissions = rawAdmissions.filter(
    (a) =>
      canUserScopeRehab(actor.user, a.provinceId, a.establishmentId, requestedProvinceId) &&
      matchesSubUnit(a.inmateId)
  );

  const kpis = computeRehabWorkspaceKpis({
    inmates,
    admissions,
    plans,
    educations,
    works
  });

  return { plans, educations, works, opinions, kpis };
}

export async function upsertRehabPlanTransactional(
  db: Firestore,
  actor: ActorContext,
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
): Promise<{
  plan: PlanoIndividualReabilitacao;
  inmate: Inmate;
  admission?: AdmissionRecord;
  idempotentReplay?: boolean;
}> {
  if (!input.furId?.trim()) {
    throw new StateMachineError(422, 'MISSING_FUR_ID', 'Identificação da FUR é obrigatória.');
  }

  return db.runTransaction(async (tx) => {
    const inmateRef = db.collection('pnap_inmates').doc(input.furId.trim());
    const inmateSnap = await tx.get(inmateRef);
    if (!inmateSnap.exists) {
      throw new StateMachineError(404, 'INMATE_NOT_FOUND', 'FUR não encontrada.');
    }
    const inmate = inmateSnap.data() as Inmate;
    const perm = canManageRehabPlan(actor.user, inmate.provinceId, inmate.establishmentId);
    if (!perm.allowed || !isInmateInUserScope(actor.user, inmate)) {
      throw new StateMachineError(
        403,
        'FORBIDDEN_REHAB_PLAN',
        perm.allowed ? 'Acesso negado: recluso fora da sua sub-unidade atribuída.' : perm.reason
      );
    }

    const internamentoId = input.internamentoId?.trim() || inmate.admission?.admissionId || `adm-${inmate.inmateId}`;
    const admRef = db.collection('pnap_admissions').doc(internamentoId);
    const admSnap = await tx.get(admRef);
    const adm = admSnap.exists ? (admSnap.data() as AdmissionRecord) : undefined;

    let existingPlan: PlanoIndividualReabilitacao | undefined;
    if (input.planId?.trim()) {
      const pSnap = await tx.get(db.collection('pnap_rehab_plans').doc(input.planId.trim()));
      if (!pSnap.exists) {
        throw new StateMachineError(404, 'REHAB_PLAN_NOT_FOUND', 'Plano individual não encontrado.');
      }
      existingPlan = pSnap.data() as PlanoIndividualReabilitacao;
      if (existingPlan.furId !== inmate.inmateId) {
        throw new StateMachineError(409, 'PLAN_FUR_MISMATCH', 'Plano não pertence à FUR indicada.');
      }
    } else {
      const sameCycleSnap = await tx.get(
        db
          .collection('pnap_rehab_plans')
          .where('furId', '==', inmate.inmateId)
          .where('internamentoId', '==', internamentoId)
      );
      if (!sameCycleSnap.empty) {
        existingPlan = sameCycleSnap.docs[0].data() as PlanoIndividualReabilitacao;
      }
    }

    if (
      input.operationId &&
      existingPlan &&
      (existingPlan.lastOperationId === input.operationId ||
        existingPlan.processedOperationIds?.includes(input.operationId))
    ) {
      return {
        plan: existingPlan,
        inmate: redactInmateClinicalData(inmate, actor.user.assignments.role),
        ...(adm ? { admission: adm } : {}),
        idempotentReplay: true
      };
    }

    if (existingPlan && input.expectedVersion !== undefined && existingPlan.version !== input.expectedVersion) {
      throw new StateMachineError(
        409,
        'OPTIMISTIC_LOCK_CONFLICT',
        `Conflito de concorrência no Plano Individual (esperada v${input.expectedVersion}, atual v${existingPlan.version}). Atualize antes de guardar.`
      );
    }

    const nowIso = new Date().toISOString();
    const tipo = existingPlan?.tipo || resolvePlanKindForInmate(inmate);
    const estado = input.estado || (existingPlan ? 'REVISAO' : 'ATIVO');
    const planId = existingPlan?.id || uniqueId('pir');
    const planNumber = existingPlan?.planNumber || adm?.individualPlan?.planNumber || generateIndividualPlanNumber(inmate.provinceId);
    const nextPlanVersion = (existingPlan?.version || 0) + 1;

    const responsaveis = Array.from(
      new Set(
        [
          ...(input.responsaveisTecnicos || []),
          actor.user.profile.fullName
        ]
          .map((s) => s.trim())
          .filter(Boolean)
      )
    );
    const revisionDate = nowIso.split('T')[0];
    const datasRevisao = Array.from(
      new Set([
        ...(existingPlan?.datasRevisao || []),
        revisionDate
      ])
    );

    const versaoEntry: PlanoIndividualVersao = {
      versaoNumero: nextPlanVersion,
      estado,
      regimeProposto: input.regimeProposto || existingPlan?.regimeProposto || 'FECHADO',
      trabalho: input.trabalho?.trim() || existingPlan?.trabalho || 'Oficina geral do EP',
      formacao: input.formacao?.trim() || existingPlan?.formacao || 'Formação cívica e laboral',
      escolaridade: input.escolaridade?.trim() || existingPlan?.escolaridade || inmate.rehabilitation.educationLevel || 'Ensino Geral',
      atividadesFormativas: input.atividadesFormativas?.trim() || existingPlan?.atividadesFormativas || 'Desporto, leitura e formação',
      temposLivres: input.temposLivres?.trim() || existingPlan?.temposLivres || 'Leitura e atividade cultural',
      ...(input.necessidadesEspeciais?.trim() ? { necessidadesEspeciais: input.necessidadesEspeciais.trim() } : {}),
      ...(input.medidasFlexibilidade?.trim() ? { medidasFlexibilidade: input.medidasFlexibilidade.trim() } : {}),
      assinaturaOuDigitalRecluso: Boolean(input.assinaturaOuDigitalRecluso),
      responsaveisTecnicos: responsaveis,
      datasRevisao,
      ...(input.motivoAlteracao?.trim() ? { motivoAlteracao: input.motivoAlteracao.trim() } : {}),
      registadoAt: nowIso,
      registadoPorUid: actor.user.uid,
      registadoPorNome: actor.user.profile.fullName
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
      ...(input.proximaRevisaoAt?.trim() ? { proximaRevisaoAt: input.proximaRevisaoAt.trim() } : existingPlan?.proximaRevisaoAt ? { proximaRevisaoAt: existingPlan.proximaRevisaoAt } : {}),
      versoes: [...(existingPlan?.versoes || []), versaoEntry],
      version: nextPlanVersion,
      ...(input.operationId ? { lastOperationId: input.operationId } : {}),
      processedOperationIds: buildBoundedOperationIds(existingPlan?.processedOperationIds, input.operationId),
      criadoEm: existingPlan?.criadoEm || nowIso,
      criadoPorUid: existingPlan?.criadoPorUid || actor.user.uid,
      criadoPorNome: existingPlan?.criadoPorNome || actor.user.profile.fullName,
      updatedAt: nowIso
    };

    tx.set(db.collection('pnap_rehab_plans').doc(planId), cleanUndefined(plan));

    const updatedAdm: AdmissionRecord | undefined = adm
      ? {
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
            createdByUid: adm.individualPlan?.createdByUid || actor.user.uid,
            createdByName: adm.individualPlan?.createdByName || actor.user.profile.fullName,
            createdByRole: adm.individualPlan?.createdByRole || actor.user.assignments.role,
            updatedAt: nowIso,
            version: nextPlanVersion,
            ...(input.operationId ? { lastOperationId: input.operationId } : {})
          }
        }
      : undefined;

    if (updatedAdm) {
      tx.set(admRef, cleanUndefined(updatedAdm));
    }

    const updatedInmate: Inmate = {
      ...inmate,
      admission: {
        ...inmate.admission,
        triageIndividualPlanRef: planNumber
      },
      rehabilitation: {
        ...inmate.rehabilitation,
        activePlanId: planId,
        activePlanKind: tipo,
        activePlanStatus: estado,
        activePlanVersion: nextPlanVersion,
        jobAssignment: plan.trabalho,
        coursesEnrolled: Array.from(
          new Set([...(inmate.rehabilitation.coursesEnrolled || []), plan.escolaridade, plan.formacao].filter(Boolean))
        )
      },
      version: (inmate.version || 1) + 1,
      updatedAt: nowIso,
      updatedBy: actor.user.profile.fullName
    };
    tx.set(inmateRef, cleanUndefined(updatedInmate));

    const auditEvt = buildAuditRecord(actor, {
      action: existingPlan ? 'REHAB_PLAN_REVISED' : 'REHAB_PLAN_CREATED',
      targetResource: `pnap/rehabilitation/plans/${planId}`,
      details: `${tipo} ${planNumber} v${nextPlanVersion} (${estado}) para ${inmate.profile.fullName} (FUR ${inmate.profile.matricula}).`,
      ...(existingPlan ? { previousState: existingPlan.estado } : {}),
      newState: estado,
      ...(input.expectedVersion !== undefined ? { expectedVersion: input.expectedVersion } : {}),
      resultingVersion: nextPlanVersion
    });
    tx.set(db.collection('pnap_audit_logs').doc(auditEvt.eventId), cleanUndefined(auditEvt));

    return {
      plan,
      inmate: redactInmateClinicalData(updatedInmate, actor.user.assignments.role),
      ...(updatedAdm ? { admission: updatedAdm } : {})
    };
  });
}

export async function upsertRehabEducationTransactional(
  db: Firestore,
  actor: ActorContext,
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
): Promise<{
  education: MatriculaEnsinoFormacao;
  inmate: Inmate;
  idempotentReplay?: boolean;
}> {
  if (!input.furId?.trim() || !input.curso?.trim() || !input.instituicaoFormador?.trim()) {
    throw new StateMachineError(422, 'MISSING_EDUCATION_FIELDS', 'FUR, curso e instituição/formador são obrigatórios.');
  }

  return db.runTransaction(async (tx) => {
    const inmateRef = db.collection('pnap_inmates').doc(input.furId.trim());
    const inmateSnap = await tx.get(inmateRef);
    if (!inmateSnap.exists) {
      throw new StateMachineError(404, 'INMATE_NOT_FOUND', 'FUR não encontrada.');
    }
    const inmate = inmateSnap.data() as Inmate;
    const perm = canManageRehabActivitiesAndOpinions(actor.user, inmate.provinceId, inmate.establishmentId);
    if (!perm.allowed || !isInmateInUserScope(actor.user, inmate)) {
      throw new StateMachineError(
        403,
        'FORBIDDEN_REHAB_EDUCATION',
        perm.allowed ? 'Acesso negado: recluso fora da sua sub-unidade atribuída.' : perm.reason
      );
    }

    let existing: MatriculaEnsinoFormacao | undefined;
    if (input.educationId?.trim()) {
      const snap = await tx.get(db.collection('pnap_rehab_education').doc(input.educationId.trim()));
      if (!snap.exists) {
        throw new StateMachineError(404, 'REHAB_EDUCATION_NOT_FOUND', 'Matrícula de ensino não encontrada.');
      }
      existing = snap.data() as MatriculaEnsinoFormacao;
    }

    if (
      input.operationId &&
      existing &&
      (existing.lastOperationId === input.operationId || existing.processedOperationIds?.includes(input.operationId))
    ) {
      return {
        education: existing,
        inmate: redactInmateClinicalData(inmate, actor.user.assignments.role),
        idempotentReplay: true
      };
    }
    if (existing && input.expectedVersion !== undefined && existing.version !== input.expectedVersion) {
      throw new StateMachineError(
        409,
        'OPTIMISTIC_LOCK_CONFLICT',
        `Conflito de concorrência em Ensino/Formação (esperada v${input.expectedVersion}, atual v${existing.version}).`
      );
    }

    const nowIso = new Date().toISOString();
    const id = existing?.id || uniqueId('edu');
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
      registadoPorUid: actor.user.uid,
      registadoPorNome: actor.user.profile.fullName,
      version: nextVersion,
      ...(input.operationId ? { lastOperationId: input.operationId } : {}),
      processedOperationIds: buildBoundedOperationIds(existing?.processedOperationIds, input.operationId),
      criadoEm: existing?.criadoEm || nowIso,
      updatedAt: nowIso
    };

    tx.set(db.collection('pnap_rehab_education').doc(id), cleanUndefined(education));

    const updatedInmate: Inmate = {
      ...inmate,
      rehabilitation: {
        ...inmate.rehabilitation,
        coursesEnrolled: Array.from(
          new Set([...(inmate.rehabilitation.coursesEnrolled || []), education.curso].filter(Boolean))
        )
      },
      version: (inmate.version || 1) + 1,
      updatedAt: nowIso,
      updatedBy: actor.user.profile.fullName
    };
    tx.set(inmateRef, cleanUndefined(updatedInmate));

    const auditEvt = buildAuditRecord(actor, {
      action: existing ? 'REHAB_EDUCATION_UPDATED' : 'REHAB_EDUCATION_ENROLLED',
      targetResource: `pnap/rehabilitation/education/${id}`,
      details: `${education.modalidade}: "${education.curso}" (${education.estado}) para ${inmate.profile.fullName}.`,
      resultingVersion: nextVersion
    });
    tx.set(db.collection('pnap_audit_logs').doc(auditEvt.eventId), cleanUndefined(auditEvt));

    return {
      education,
      inmate: redactInmateClinicalData(updatedInmate, actor.user.assignments.role)
    };
  });
}

export async function upsertRehabWorkTransactional(
  db: Firestore,
  actor: ActorContext,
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
): Promise<{
  work: RegistoTrabalhoOficina;
  inmate: Inmate;
  idempotentReplay?: boolean;
}> {
  if (!input.furId?.trim()) {
    throw new StateMachineError(422, 'MISSING_FUR_ID', 'FUR é obrigatória.');
  }
  const check = validateWorkRegistrationPayload(input);
  if (!check.valid) {
    throw new StateMachineError(422, 'WORK_VALIDATION_BLOCKED', check.message!);
  }

  return db.runTransaction(async (tx) => {
    const inmateRef = db.collection('pnap_inmates').doc(input.furId.trim());
    const inmateSnap = await tx.get(inmateRef);
    if (!inmateSnap.exists) {
      throw new StateMachineError(404, 'INMATE_NOT_FOUND', 'FUR não encontrada.');
    }
    const inmate = inmateSnap.data() as Inmate;
    const perm = canManageRehabActivitiesAndOpinions(actor.user, inmate.provinceId, inmate.establishmentId);
    if (!perm.allowed || !isInmateInUserScope(actor.user, inmate)) {
      throw new StateMachineError(
        403,
        'FORBIDDEN_REHAB_WORK',
        perm.allowed ? 'Acesso negado: recluso fora da sua sub-unidade atribuída.' : perm.reason
      );
    }

    let existing: RegistoTrabalhoOficina | undefined;
    if (input.workId?.trim()) {
      const snap = await tx.get(db.collection('pnap_rehab_work').doc(input.workId.trim()));
      if (!snap.exists) {
        throw new StateMachineError(404, 'REHAB_WORK_NOT_FOUND', 'Registo laboral não encontrado.');
      }
      existing = snap.data() as RegistoTrabalhoOficina;
    }

    if (
      input.operationId &&
      existing &&
      (existing.lastOperationId === input.operationId || existing.processedOperationIds?.includes(input.operationId))
    ) {
      return {
        work: existing,
        inmate: redactInmateClinicalData(inmate, actor.user.assignments.role),
        idempotentReplay: true
      };
    }
    if (existing && input.expectedVersion !== undefined && existing.version !== input.expectedVersion) {
      throw new StateMachineError(
        409,
        'OPTIMISTIC_LOCK_CONFLICT',
        `Conflito de concorrência em Trabalho/Oficina (esperada v${input.expectedVersion}, atual v${existing.version}).`
      );
    }

    const existingWorksSnap = await tx.get(
      db.collection('pnap_rehab_work').where('furId', '==', inmate.inmateId)
    );
    const nowIso = new Date().toISOString();
    const id = existing?.id || uniqueId('wrk');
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
      registadoPorUid: actor.user.uid,
      registadoPorNome: actor.user.profile.fullName,
      version: nextVersion,
      ...(input.operationId ? { lastOperationId: input.operationId } : {}),
      processedOperationIds: buildBoundedOperationIds(existing?.processedOperationIds, input.operationId),
      criadoEm: existing?.criadoEm || nowIso,
      updatedAt: nowIso
    };

    tx.set(db.collection('pnap_rehab_work').doc(id), cleanUndefined(work));

    const totalPeculioKz = existingWorksSnap.docs
      .filter((d) => d.id !== id)
      .reduce((acc, d) => acc + Number((d.data() as RegistoTrabalhoOficina).remuneracaoPeculio || 0), 0) + work.remuneracaoPeculio;

    const updatedInmate: Inmate = {
      ...inmate,
      rehabilitation: {
        ...inmate.rehabilitation,
        jobAssignment: work.estado === 'ATIVO' ? `${work.atividade} (${work.entidade})` : inmate.rehabilitation.jobAssignment,
        totalPeculioKz
      },
      version: (inmate.version || 1) + 1,
      updatedAt: nowIso,
      updatedBy: actor.user.profile.fullName
    };
    tx.set(inmateRef, cleanUndefined(updatedInmate));

    const auditEvt = buildAuditRecord(actor, {
      action: existing ? 'REHAB_WORK_UPDATED' : 'REHAB_WORK_REGISTERED',
      targetResource: `pnap/rehabilitation/work/${id}`,
      details: `Trabalho "${work.atividade}" (${work.tipoEntidade}, pecúlio=${work.remuneracaoPeculio} Kz) para ${inmate.profile.fullName}.`,
      resultingVersion: nextVersion
    });
    tx.set(db.collection('pnap_audit_logs').doc(auditEvt.eventId), cleanUndefined(auditEvt));

    return {
      work,
      inmate: redactInmateClinicalData(updatedInmate, actor.user.assignments.role)
    };
  });
}

export async function upsertRehabOpinionTransactional(
  db: Firestore,
  actor: ActorContext,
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
): Promise<{
  opinion: ParecerReabilitacao;
  inmate: Inmate;
  idempotentReplay?: boolean;
}> {
  if (!input.furId?.trim() || !input.evolucao?.trim() || !input.recomendacoes?.trim()) {
    throw new StateMachineError(422, 'MISSING_OPINION_FIELDS', 'FUR, evolução técnica e recomendações são obrigatórias.');
  }

  return db.runTransaction(async (tx) => {
    const inmateRef = db.collection('pnap_inmates').doc(input.furId.trim());
    const inmateSnap = await tx.get(inmateRef);
    if (!inmateSnap.exists) {
      throw new StateMachineError(404, 'INMATE_NOT_FOUND', 'FUR não encontrada.');
    }
    const inmate = inmateSnap.data() as Inmate;
    const perm = canManageRehabActivitiesAndOpinions(actor.user, inmate.provinceId, inmate.establishmentId);
    if (!perm.allowed || !isInmateInUserScope(actor.user, inmate)) {
      throw new StateMachineError(
        403,
        'FORBIDDEN_REHAB_OPINION',
        perm.allowed ? 'Acesso negado: recluso fora da sua sub-unidade atribuída.' : perm.reason
      );
    }

    let existing: ParecerReabilitacao | undefined;
    if (input.opinionId?.trim()) {
      const snap = await tx.get(db.collection('pnap_rehab_opinions').doc(input.opinionId.trim()));
      if (!snap.exists) {
        throw new StateMachineError(404, 'REHAB_OPINION_NOT_FOUND', 'Parecer de reabilitação não encontrado.');
      }
      existing = snap.data() as ParecerReabilitacao;
    }

    if (
      input.operationId &&
      existing &&
      (existing.lastOperationId === input.operationId || existing.processedOperationIds?.includes(input.operationId))
    ) {
      return {
        opinion: existing,
        inmate: redactInmateClinicalData(inmate, actor.user.assignments.role),
        idempotentReplay: true
      };
    }
    if (existing && input.expectedVersion !== undefined && existing.version !== input.expectedVersion) {
      throw new StateMachineError(
        409,
        'OPTIMISTIC_LOCK_CONFLICT',
        `Conflito de concorrência no Parecer (esperada v${input.expectedVersion}, atual v${existing.version}).`
      );
    }

    const nowIso = new Date().toISOString();
    const id = existing?.id || uniqueId('par');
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
      tecnicoUid: actor.user.uid,
      tecnicoNome: actor.user.profile.fullName,
      dataParecer: nowIso,
      estado: input.estado || existing?.estado || 'FAVORAVEL',
      informativoNaoVinculativo: true,
      version: nextVersion,
      ...(input.operationId ? { lastOperationId: input.operationId } : {}),
      processedOperationIds: buildBoundedOperationIds(existing?.processedOperationIds, input.operationId),
      criadoEm: existing?.criadoEm || nowIso,
      updatedAt: nowIso
    };

    tx.set(db.collection('pnap_rehab_opinions').doc(id), cleanUndefined(opinion));

    // Parecer é estritamente informativo/histórico: não altera regime jurídico nem concede licenças automaticamente.
    const updatedInmate: Inmate = {
      ...inmate,
      rehabilitation: {
        ...inmate.rehabilitation,
        lastOpinionId: id,
        lastOpinionState: opinion.estado,
        lastOpinionDate: opinion.dataParecer
      },
      version: (inmate.version || 1) + 1,
      updatedAt: nowIso,
      updatedBy: actor.user.profile.fullName
    };
    tx.set(inmateRef, cleanUndefined(updatedInmate));

    const auditEvt = buildAuditRecord(actor, {
      action: existing ? 'REHAB_OPINION_UPDATED' : 'REHAB_OPINION_ISSUED',
      targetResource: `pnap/rehabilitation/opinions/${id}`,
      details: `Parecer técnico não vinculativo ${parecerNumber} (${opinion.estado} / ${opinion.finalidade}) para ${inmate.profile.fullName}.`,
      resultingVersion: nextVersion
    });
    tx.set(db.collection('pnap_audit_logs').doc(auditEvt.eventId), cleanUndefined(auditEvt));

    return {
      opinion,
      inmate: redactInmateClinicalData(updatedInmate, actor.user.assignments.role)
    };
  });
}

/**
 * MÓDULO CONTROLO PENAL (Lei n.º 39/20 CPPA & Lei n.º 38/20 CPA)
 * - Reutiliza exclusivamente pnap_inmates/{inmateId}/judicial_processes (zero duplicação de coleção)
 * - Bloqueia estritamente HEALTH_SPECIALIST (segregação de sigilo clínico)
 * - Dispara idempotentemente pedido de ParecerReabilitacao (PENDENTE) ao entrar na janela operacional configurável de LC
 */
export async function getPenalControlWorkspaceDataQuery(
  db: Firestore,
  actor: ActorContext,
  requestedProvinceId?: ProvinceId,
  lcPrepWindowDaysInput?: number
): Promise<{
  inmates: Inmate[];
  processesByInmate: Record<string, JudicialProcess[]>;
  communications: JudicialCommunicationRecord[];
  rehabOpinions: ParecerReabilitacao[];
  kpis: PenalControlWorkspaceKpis;
  lcPrepWindowDays: number;
}> {
  const role = actor.user.assignments.role;
  if (role === 'HEALTH_SPECIALIST') {
    throw new StateMachineError(
      403,
      'FORBIDDEN_CLINICAL_SEPARATION',
      'Controlo Penal inacessível para perfil clínico (HEALTH_SPECIALIST).'
    );
  }

  const lcPrepWindowDays = Math.max(
    1,
    Math.min(180, Math.floor(Number(lcPrepWindowDaysInput) || DEFAULT_LC_OPERATIONAL_PREP_DAYS))
  );

  const isGlobal =
    role === 'CENTRAL_ADMIN' ||
    (role === 'AUDITOR_INSPECTOR' && actor.user.assignments.assignedProvinceId === 'all');
  const scopeProvince = isGlobal
    ? requestedProvinceId
    : actor.user.assignments.assignedProvinceId;

  const penalEnv = resolveScopeEnvelope(actor.user);
  const canScopeInmate = (
    provinceId: ProvinceId,
    establishmentId: string,
    subUnit?: { pavilionId?: string; blockId?: string; cellId?: string }
  ): boolean => {
    if (role === 'AUDITOR_INSPECTOR') {
      return isGlobal
        ? requestedProvinceId
          ? provinceId === requestedProvinceId
          : true
        : canOperateProvince(actor.user, provinceId);
    }
    if (isGlobal && requestedProvinceId && provinceId !== requestedProvinceId) return false;
    return canOperateEstablishment(actor.user, provinceId, establishmentId, subUnit);
  };

  const [inmatesSnap, commsSnap, opinionsSnap] = await Promise.all([
    scopeProvince
      ? db.collection('pnap_inmates').where('provinceId', '==', scopeProvince).get()
      : db.collection('pnap_inmates').get(),
    scopeProvince
      ? db.collection('pnap_judicial_communications').where('provinceId', '==', scopeProvince).get()
      : db.collection('pnap_judicial_communications').get(),
    scopeProvince
      ? db.collection('pnap_rehab_opinions').where('provinceId', '==', scopeProvince).get()
      : db.collection('pnap_rehab_opinions').get()
  ]);

  const scopedInmates = inmatesSnap.docs
    .map((d) => d.data() as Inmate)
    .filter((i) =>
      canScopeInmate(i.provinceId, i.establishmentId, {
        pavilionId: i.pavilionId,
        blockId: i.blockId,
        cellId: i.cellId
      })
    )
    .map((i) => redactInmateClinicalData(i, role));
  const scopedInmateIds = new Set(scopedInmates.map((i) => i.inmateId));
  const matchesSubUnit = (furId?: string) =>
    !penalEnv.hasSubEstablishmentConfinement || (Boolean(furId) && scopedInmateIds.has(furId!));

  const procsEntries = await Promise.all(
    scopedInmates.map(async (inm) => {
      const pSnap = await db
        .collection('pnap_inmates')
        .doc(inm.inmateId)
        .collection('judicial_processes')
        .get();
      return [inm.inmateId, pSnap.docs.map((d) => d.data() as JudicialProcess)] as const;
    })
  );

  const processesByInmate: Record<string, JudicialProcess[]> = {};
  for (const [id, procs] of procsEntries) {
    processesByInmate[id] = procs;
  }

  const communications = commsSnap.docs
    .map((d) => d.data() as JudicialCommunicationRecord)
    .filter((c) => canScopeInmate(c.provinceId, c.establishmentId) && matchesSubUnit(c.furId))
    .sort((a, b) => (b.issuedAt || '').localeCompare(a.issuedAt || ''));

  const rehabOpinions = opinionsSnap.docs
    .map((d) => d.data() as ParecerReabilitacao)
    .filter((o) => canScopeInmate(o.provinceId, o.estabelecimentoId) && matchesSubUnit(o.furId));

  const todayIso = new Date().toISOString().split('T')[0];

  let preventivosAtivos = 0;
  let preventivosEmAlerta = 0;
  let prazosCriticosExcesso = 0;
  let elegiveisLc = 0;
  let aguardandoGuiaTransito = 0;

  for (const inm of scopedInmates) {
    const custody = resolveEffectiveCustodyState(inm);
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

export async function registerJudicialCommunicationTransactional(
  db: Firestore,
  actor: ActorContext,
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
): Promise<{
  communication: JudicialCommunicationRecord;
  idempotentReplay?: boolean;
}> {
  if (!input.recipientEntity?.trim() || !input.summary?.trim()) {
    throw new StateMachineError(
      400,
      'MISSING_COMMUNICATION_FIELDS',
      'Entidade destinatária (Tribunal/PGR/TEP) e síntese do ofício são obrigatórias.'
    );
  }

  return db.runTransaction(async (tx) => {
    const inmateRef = db.collection('pnap_inmates').doc(inmateId);
    const procRef = inmateRef.collection('judicial_processes').doc(processId);
    const [inmateSnap, procSnap] = await Promise.all([tx.get(inmateRef), tx.get(procRef)]);

    if (!inmateSnap.exists) {
      throw new StateMachineError(404, 'INMATE_NOT_FOUND', 'FUR não encontrada.');
    }
    if (!procSnap.exists) {
      throw new StateMachineError(404, 'PROCESS_NOT_FOUND', 'Processo judicial não encontrado.');
    }

    const inmate = inmateSnap.data() as Inmate;
    if (
      !canManagePenalControl(actor.user, inmate.provinceId, inmate.establishmentId, {
        pavilionId: inmate.pavilionId,
        blockId: inmate.blockId,
        cellId: inmate.cellId
      })
    ) {
      throw new StateMachineError(
        403,
        'FORBIDDEN_PENAL_COMMUNICATION',
        'Sem competência territorial de Controlo Penal para emitir comunicações judiciais.'
      );
    }

    if (input.operationId) {
      const existingSnap = await tx.get(
        db.collection('pnap_judicial_communications').where('lastOperationId', '==', input.operationId)
      );
      if (!existingSnap.empty) {
        return {
          communication: existingSnap.docs[0].data() as JudicialCommunicationRecord,
          idempotentReplay: true
        };
      }
    }

    const proc = procSnap.data() as JudicialProcess;
    const nowIso = new Date().toISOString();
    const yr = nowIso.slice(0, 4);
    const commId = uniqueId('jcom');
    const protocolNumber =
      input.protocolNumber?.trim() ||
      `OFC-${inmate.provinceId.slice(0, 3).toUpperCase()}-${yr}-${String(Date.now()).slice(-5)}`;
    const status: JudicialCommunicationStatus =
      input.status ||
      (input.receiptProofRef?.trim() ? 'RECEBIDO_TRIBUNAL' : input.sentAt?.trim() ? 'PROTOCOLADO' : 'EMITIDO');

    const comm: JudicialCommunicationRecord = {
      id: commId,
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
      responsibleUid: actor.user.uid,
      responsibleName: actor.user.profile.fullName,
      version: 1,
      ...(input.operationId ? { lastOperationId: input.operationId, processedOperationIds: [input.operationId] } : {}),
      updatedAt: nowIso
    };

    tx.set(db.collection('pnap_judicial_communications').doc(commId), cleanUndefined(comm));

    if (input.documentType === 'OFICIO_EXCESSO_PP' || input.documentType === 'OFICIO_REEXAME_PRAZO') {
      const nextHistory = [
        { issuedAt: nowIso, reference: protocolNumber, issuedBy: actor.user.profile.fullName },
        ...(proc.excessOficioHistory || [])
      ];
      tx.set(procRef, cleanUndefined({ ...proc, excessOficioHistory: nextHistory, updatedAt: nowIso }));
    }

    const auditEvt = buildAuditRecord(actor, {
      action: 'JUDICIAL_COMMUNICATION_ISSUED',
      targetResource: `pnap/judicial_communications/${commId}`,
      details: `${input.documentType} [${protocolNumber}] para ${comm.recipientEntity} · Processo ${proc.processNumber} (${inmate.profile.matricula}).`,
      newState: status,
      resultingVersion: 1
    });
    tx.set(db.collection('pnap_audit_logs').doc(auditEvt.eventId), cleanUndefined(auditEvt));

    return { communication: comm };
  });
}

export async function updateJudicialCommunicationStatusTransactional(
  db: Firestore,
  actor: ActorContext,
  commId: string,
  input: {
    status: JudicialCommunicationStatus;
    sentAt?: string;
    receiptConfirmedAt?: string;
    receiptProofRef?: string;
    expectedVersion?: number;
    operationId?: string;
  }
): Promise<{
  communication: JudicialCommunicationRecord;
  idempotentReplay?: boolean;
}> {
  return db.runTransaction(async (tx) => {
    const commRef = db.collection('pnap_judicial_communications').doc(commId);
    const commSnap = await tx.get(commRef);
    if (!commSnap.exists) {
      throw new StateMachineError(404, 'COMMUNICATION_NOT_FOUND', 'Comunicação judicial não encontrada.');
    }

    const existing = commSnap.data() as JudicialCommunicationRecord;
    if (!canManagePenalControl(actor.user, existing.provinceId, existing.establishmentId)) {
      throw new StateMachineError(
        403,
        'FORBIDDEN_PENAL_COMMUNICATION',
        'Sem competência territorial para atualizar protocolo de comunicação judicial.'
      );
    }

    if (
      input.operationId &&
      (existing.lastOperationId === input.operationId ||
        existing.processedOperationIds?.includes(input.operationId))
    ) {
      return { communication: existing, idempotentReplay: true };
    }

    if (input.expectedVersion !== undefined && existing.version !== input.expectedVersion) {
      throw new StateMachineError(
        409,
        'OPTIMISTIC_LOCK_CONFLICT',
        `Conflito de versão na comunicação judicial (esperada v${input.expectedVersion}, atual v${existing.version}).`
      );
    }

    if (input.status === 'RECEBIDO_TRIBUNAL' && !input.receiptProofRef?.trim() && !existing.receiptProofRef) {
      throw new StateMachineError(
        400,
        'MISSING_RECEIPT_PROOF',
        'Comprovação de recebimento pelo Tribunal/PGR exige referência de protocolo ou comprovativo.'
      );
    }

    const nowIso = new Date().toISOString();
    const nextVersion = (existing.version || 1) + 1;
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
      version: nextVersion,
      ...(input.operationId ? { lastOperationId: input.operationId } : {}),
      processedOperationIds: buildBoundedOperationIds(existing.processedOperationIds, input.operationId),
      updatedAt: nowIso
    };

    tx.set(commRef, cleanUndefined(updated));

    const auditEvt = buildAuditRecord(actor, {
      action: 'JUDICIAL_COMMUNICATION_UPDATED',
      targetResource: `pnap/judicial_communications/${commId}`,
      details: `Protocolo ${updated.protocolNumber} atualizado para ${updated.status}${updated.receiptProofRef ? ` (Comprovativo: ${updated.receiptProofRef})` : ''}.`,
      previousState: existing.status,
      newState: updated.status,
      expectedVersion: existing.version || 1,
      resultingVersion: nextVersion
    });
    tx.set(db.collection('pnap_audit_logs').doc(auditEvt.eventId), cleanUndefined(auditEvt));

    return { communication: updated };
  });
}

// ============================================================================
// COMPLEMENTO LEGAL SAÚDE (LEI N.º 8/08 ARTS. 57.º & 60.º; DEC. EXEC. 272/16 & 225/19)
// ============================================================================

export async function recordWorkFitnessEvaluationTransactional(
  db: Firestore,
  actor: ActorContext,
  inmateId: string,
  input: {
    evaluatedAt: string;
    nextReviewAt: string;
    conclusion: WorkFitnessConclusion;
    functionalRestrictions?: string;
    pregnancyPuerperiumProtection?: boolean;
    clinicalJustification?: string;
    expectedVersion?: number;
    operationId?: string;
  }
): Promise<{
  evaluation: WorkFitnessEvaluationRecord;
  healthRecord: HealthRecord;
  inmate: Inmate;
  idempotentReplay?: boolean;
}> {
  return db.runTransaction(async (tx) => {
    const inmateRef = db.collection('pnap_inmates').doc(inmateId);
    const inmateSnap = await tx.get(inmateRef);
    if (!inmateSnap.exists) {
      throw new StateMachineError(404, 'INMATE_NOT_FOUND', 'FUR não encontrada.');
    }
    const inmate = inmateSnap.data() as Inmate;
    if (!canAccessClinicalRecords(actor.user, inmate.provinceId, inmate.establishmentId)) {
      throw new StateMachineError(
        403,
        'CLINICAL_SECRECY_VIOLATION',
        'Sigilo Clínico: Apenas HEALTH_SPECIALIST da unidade pode avaliar aptidão laboral.'
      );
    }
    if (resolveEffectiveCustodyState(inmate) === 'FALECIDO') {
      throw new StateMachineError(
        409,
        'INMATE_DECEASED',
        'Não é possível registar avaliação médica em FUR FALECIDO.'
      );
    }

    const existingSnap = await tx.get(
      inmateRef.collection('health_records').where('recordKind', '==', 'WORK_FITNESS')
    );
    const existingRecords = existingSnap.docs.map((d) => d.data() as HealthRecord);
    if (input.operationId) {
      const replay = existingRecords.find(
        (r) => r.workFitnessData?.operationId === input.operationId
      );
      if (replay && replay.workFitnessData) {
        return {
          evaluation: replay.workFitnessData,
          healthRecord: replay,
          inmate,
          idempotentReplay: true
        };
      }
    }

    const currentVersion = assertExpectedVersion(inmate, input.expectedVersion);

    const validation = validateWorkFitnessPayload({
      evaluatedAt: input.evaluatedAt,
      nextReviewAt: input.nextReviewAt,
      conclusion: input.conclusion,
      functionalRestrictions: input.functionalRestrictions,
      pregnancyPuerperiumProtection: input.pregnancyPuerperiumProtection,
      inmateGender: inmate.profile.gender
    });
    if (!validation.valid) {
      throw new StateMachineError(
        422,
        'INVALID_WORK_FITNESS',
        validation.message || 'Avaliação de aptidão laboral inválida.'
      );
    }

    const nowIso = new Date().toISOString();
    const recordId = uniqueId('hrwf');
    const evaluatedAt = input.evaluatedAt.trim().slice(0, 10);
    const nextReviewAt = input.nextReviewAt.trim().slice(0, 10);
    const cleanRestrictions = input.functionalRestrictions?.trim() || undefined;
    const cleanJustification = input.clinicalJustification?.trim() || undefined;
    const protection = Boolean(input.pregnancyPuerperiumProtection);
    const historyCount = existingRecords.length + 1;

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
      ...(protection ? { pregnancyPuerperiumProtection: true } : {}),
      ...(cleanJustification ? { clinicalJustification: cleanJustification } : {}),
      recordedByUid: actor.user.uid,
      recordedByName: actor.user.profile.fullName,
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
      mentalHealthNotes: protection
        ? 'Proteção legal Art. 60.º Lei 8/08 aplicada em sigilo clínico'
        : 'Avaliação médico-laboral',
      clinicalObservations: cleanJustification || cleanRestrictions || 'Sem observações adicionais',
      triageOutcome: inmate.healthAlerts?.infectiousRisk ? 'ISOLAMENTO_SANITARIO' : 'APTO_COMUM',
      recordedByUid: actor.user.uid,
      recordedByName: actor.user.profile.fullName,
      recordedAt: nowIso,
      workFitnessData: evaluation
    };

    // Projeção estritamente sanitizada para Reabilitação (NUNCA inclui justificação clínica/gravidez/CID)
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
    const nextVersion = currentVersion + 1;
    const updatedInmate: Inmate = {
      ...inmate,
      healthAlerts: {
        ...prevAlerts,
        workFitness: projection
      },
      version: nextVersion,
      updatedAt: nowIso,
      updatedBy: actor.user.profile.fullName
    };

    tx.set(inmateRef.collection('health_records').doc(recordId), cleanUndefined(healthRecord));
    tx.set(inmateRef, cleanUndefined(updatedInmate));

    const auditEvt = buildAuditRecord(actor, {
      action: 'WORK_FITNESS_EVALUATED',
      targetResource: `pnap/inmates/${inmateId}/health_records/${recordId}`,
      details: `Aptidão laboral (${input.conclusion}) registada para FUR ${inmate.profile.matricula}; próxima revisão ${nextReviewAt}. Sigilo clínico preservado.`,
      expectedVersion: currentVersion,
      resultingVersion: nextVersion,
      furId: inmate.inmateId,
      epId: inmate.establishmentId
    });
    tx.set(db.collection('pnap_audit_logs').doc(auditEvt.eventId), cleanUndefined(auditEvt));

    return { evaluation, healthRecord, inmate: updatedInmate };
  });
}

export async function upsertPriorityClinicalFollowUpTransactional(
  db: Firestore,
  actor: ActorContext,
  inmateId: string,
  input: {
    followUpId?: string;
    category: PriorityFollowUpCategory;
    priority: PriorityFollowUpLevel;
    nextEvaluationAt: string;
    referral?: string;
    status?: PriorityFollowUpStatus;
    clinicalNotes?: string;
    expectedVersion?: number;
    operationId?: string;
  }
): Promise<{
  followUp: PriorityClinicalFollowUp;
  healthRecord: HealthRecord;
  idempotentReplay?: boolean;
}> {
  return db.runTransaction(async (tx) => {
    const inmateRef = db.collection('pnap_inmates').doc(inmateId);
    const inmateSnap = await tx.get(inmateRef);
    if (!inmateSnap.exists) {
      throw new StateMachineError(404, 'INMATE_NOT_FOUND', 'FUR não encontrada.');
    }
    const inmate = inmateSnap.data() as Inmate;
    if (!canAccessClinicalRecords(actor.user, inmate.provinceId, inmate.establishmentId)) {
      throw new StateMachineError(
        403,
        'CLINICAL_SECRECY_VIOLATION',
        'Sigilo Clínico: Apenas HEALTH_SPECIALIST da unidade acede a acompanhamento prioritário.'
      );
    }
    if (resolveEffectiveCustodyState(inmate) === 'FALECIDO') {
      throw new StateMachineError(
        409,
        'INMATE_DECEASED',
        'Não é possível registar acompanhamento em FUR FALECIDO.'
      );
    }

    const validation = validatePriorityFollowUpPayload({
      category: input.category,
      priority: input.priority,
      nextEvaluationAt: input.nextEvaluationAt,
      status: input.status,
      inmateGender: inmate.profile.gender
    });
    if (!validation.valid) {
      throw new StateMachineError(
        422,
        'INVALID_PRIORITY_FOLLOWUP',
        validation.message || 'Dados de acompanhamento prioritário inválidos.'
      );
    }

    const docId = input.followUpId?.trim() || uniqueId('hrpf');
    const hrRef = inmateRef.collection('health_records').doc(docId);
    const existingSnap = await tx.get(hrRef);
    const existingHr = existingSnap.exists ? (existingSnap.data() as HealthRecord) : undefined;
    const existingPf = existingHr?.priorityFollowUpData;

    if (
      input.operationId &&
      existingPf &&
      (existingPf.lastOperationId === input.operationId ||
        existingPf.processedOperationIds?.includes(input.operationId))
    ) {
      return {
        followUp: existingPf,
        healthRecord: existingHr!,
        idempotentReplay: true
      };
    }

    if (existingPf && input.expectedVersion !== undefined && existingPf.version !== input.expectedVersion) {
      throw new StateMachineError(
        409,
        'OPTIMISTIC_LOCK_CONFLICT',
        `Conflito de versão no acompanhamento prioritário (esperada v${input.expectedVersion}, atual v${existingPf.version}).`
      );
    }

    const nowIso = new Date().toISOString();
    const nextVersion = (existingPf?.version || 0) + 1;
    const status: PriorityFollowUpStatus = input.status || existingPf?.status || 'ATIVO';
    const nextEvaluationAt = input.nextEvaluationAt.trim().slice(0, 10);
    const referral = input.referral?.trim() || undefined;
    const clinicalNotes = input.clinicalNotes?.trim() || undefined;

    const historyEntry: PriorityClinicalFollowUpHistoryEntry = {
      at: nowIso,
      recordedByUid: actor.user.uid,
      recordedByName: actor.user.profile.fullName,
      priority: input.priority,
      status,
      nextEvaluationAt,
      ...(referral ? { referral } : {}),
      ...(clinicalNotes ? { clinicalNotes } : {})
    };

    const followUp: PriorityClinicalFollowUp = {
      id: docId,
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
      history: [historyEntry, ...(existingPf?.history || [])].slice(0, 40),
      recordedByUid: existingPf?.recordedByUid || actor.user.uid,
      recordedByName: existingPf?.recordedByName || actor.user.profile.fullName,
      recordedAt: existingPf?.recordedAt || nowIso,
      updatedAt: nowIso,
      version: nextVersion,
      ...(input.operationId ? { lastOperationId: input.operationId } : {}),
      processedOperationIds: buildBoundedOperationIds(existingPf?.processedOperationIds, input.operationId)
    };

    const healthRecord: HealthRecord = {
      recordId: docId,
      recordKind: 'PRIORITY_FOLLOWUP',
      inmateId: inmate.inmateId,
      provinceId: inmate.provinceId,
      establishmentId: inmate.establishmentId,
      clinicalDiagnosis: `Acompanhamento Clínico Prioritário (${input.category})`,
      chronicDiseases: [],
      prescribedMedication: [],
      mentalHealthNotes:
        input.category === 'PSIQUIATRICO'
          ? 'Acompanhamento psiquiátrico interno (Dec. Exec. 225/19 · distinto de internamento externo)'
          : `Grupo vulnerável prioritário: ${input.category}`,
      clinicalObservations: clinicalNotes || referral || 'Seguimento clínico prioritário',
      triageOutcome: inmate.healthAlerts?.infectiousRisk ? 'ISOLAMENTO_SANITARIO' : 'APTO_COMUM',
      recordedByUid: actor.user.uid,
      recordedByName: actor.user.profile.fullName,
      recordedAt: nowIso,
      priorityFollowUpData: followUp
    };

    tx.set(hrRef, cleanUndefined(healthRecord));

    const auditEvt = buildAuditRecord(actor, {
      action: existingPf ? 'PRIORITY_CLINICAL_FOLLOWUP_UPDATED' : 'PRIORITY_CLINICAL_FOLLOWUP_RECORDED',
      targetResource: `pnap/inmates/${inmateId}/health_records/${docId}`,
      details: `Acompanhamento clínico prioritário (${status}, prioridade ${input.priority}) registado para FUR ${inmate.profile.matricula}; próxima avaliação ${nextEvaluationAt}. Sigilo clínico preservado.`,
      ...(existingPf ? { expectedVersion: existingPf.version, previousState: existingPf.status } : {}),
      newState: status,
      resultingVersion: nextVersion,
      furId: inmate.inmateId,
      epId: inmate.establishmentId
    });
    tx.set(db.collection('pnap_audit_logs').doc(auditEvt.eventId), cleanUndefined(auditEvt));

    return { followUp, healthRecord };
  });
}

const SANITARY_INSPECTION_ALLOWED_ROLES: UserRole[] = [
  'HEALTH_SPECIALIST',
  'ESTABLISHMENT_DIRECTOR',
  'PROVINCIAL_COMMAND',
  'CENTRAL_ADMIN',
  'AUDITOR_INSPECTOR'
];

export async function listSanitaryInspectionsQuery(
  db: Firestore,
  actor: ActorContext,
  filterProvinceId?: ProvinceId
): Promise<{ inspections: SanitaryInspectionRecord[] }> {
  const user = actor.user;
  const role = user.assignments.role;
  if (!SANITARY_INSPECTION_ALLOWED_ROLES.includes(role)) {
    throw new StateMachineError(
      403,
      'FORBIDDEN_SANITARY_INSPECTIONS',
      'Sem permissão para consultar inspeções sanitárias da unidade.'
    );
  }

  const isGlobal =
    role === 'CENTRAL_ADMIN' ||
    (role === 'AUDITOR_INSPECTOR' && user.assignments.assignedProvinceId === 'all');
  const targetProv = isGlobal ? filterProvinceId : (user.assignments.assignedProvinceId as ProvinceId);

  const snap = targetProv
    ? await db.collection('pnap_establishments').where('provinceId', '==', targetProv).get()
    : await db.collection('pnap_establishments').get();

  const inspections = sanitizeSanitaryInspectionsList(
    snap.docs
      .map((d) => d.data() as EstablishmentProfile)
      .filter((est) => {
        if (isGlobal) {
          return !filterProvinceId || est.provinceId === filterProvinceId;
        }
        if (est.provinceId !== user.assignments.assignedProvinceId) return false;
        if (
          (role === 'HEALTH_SPECIALIST' || role === 'ESTABLISHMENT_DIRECTOR') &&
          user.assignments.assignedEstablishmentId
        ) {
          return est.establishmentId === user.assignments.assignedEstablishmentId;
        }
        return true;
      })
      .flatMap((est) => est.sanitaryInspections || [])
  );

  return { inspections };
}

export async function createSanitaryInspectionTransactional(
  db: Firestore,
  actor: ActorContext,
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
): Promise<{
  inspection: SanitaryInspectionRecord;
  idempotentReplay?: boolean;
}> {
  const validation = validateSanitaryInspectionPayload(input);
  if (!validation.valid) {
    throw new StateMachineError(
      422,
      'INVALID_SANITARY_INSPECTION',
      validation.message || 'Dados de inspeção sanitária inválidos.'
    );
  }

  return db.runTransaction(async (tx) => {
    const estRef = db.collection('pnap_establishments').doc(establishmentId);
    const estSnap = await tx.get(estRef);
    if (!estSnap.exists) {
      throw new StateMachineError(404, 'ESTABLISHMENT_NOT_FOUND', 'Estabelecimento prisional não encontrado.');
    }
    const est = estSnap.data() as EstablishmentProfile;
    if (!canAccessClinicalRecords(actor.user, est.provinceId, est.establishmentId)) {
      throw new StateMachineError(
        403,
        'FORBIDDEN_SANITARY_INSPECTION_WRITE',
        'Apenas HEALTH_SPECIALIST da unidade pode registar inspeções sanitárias (Art. 57.º/2 Lei 8/08).'
      );
    }

    const existingList = Array.isArray(est.sanitaryInspections) ? est.sanitaryInspections : [];
    if (input.operationId) {
      const replay = existingList.find(
        (i) =>
          i.operationId === input.operationId ||
          i.processedOperationIds?.includes(input.operationId!)
      );
      if (replay) {
        return { inspection: replay, idempotentReplay: true };
      }
    }

    const nowIso = new Date().toISOString();
    const id = uniqueId('saninsp');
    const reportNumber = `INSP-SAN-${nowIso.slice(0, 4)}-${String(Date.now()).slice(-5)}`;
    const hasNonConforme = Object.values(input.checklist).some((entry) => entry.status !== 'CONFORME');
    const resolvedStatus: SanitaryInspectionRecord['status'] =
      input.status || (hasNonConforme ? 'PENDENTE_RECOMENDACOES' : 'CONCLUIDA');

    const inspection: SanitaryInspectionRecord = {
      id,
      reportNumber,
      provinceId: est.provinceId,
      establishmentId: est.establishmentId,
      establishmentName: est.name,
      inspectedAt: input.inspectedAt.trim(),
      unitOrLocation: input.unitOrLocation.trim(),
      inspectorUid: actor.user.uid,
      inspectorName: actor.user.profile.fullName,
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

    const nextList = [inspection, ...existingList].slice(0, 200);
    tx.set(estRef, cleanUndefined({ ...est, sanitaryInspections: nextList }));

    const auditEvt = buildAuditRecord(actor, {
      action: 'UNIT_SANITARY_INSPECTION_RECORDED',
      targetResource: `pnap/establishments/${est.establishmentId}/sanitaryInspections/${id}`,
      details: `Inspeção sanitária ${reportNumber} (${inspection.unitOrLocation}) registada por ${actor.user.profile.fullName} · Estado ${resolvedStatus}.`,
      newState: resolvedStatus,
      resultingVersion: 1,
      epId: est.establishmentId
    });
    tx.set(db.collection('pnap_audit_logs').doc(auditEvt.eventId), cleanUndefined(auditEvt));

    return { inspection };
  });
}

export async function updateSanitaryInspectionTransactional(
  db: Firestore,
  actor: ActorContext,
  establishmentId: string,
  inspectionId: string,
  input: {
    status?: 'PENDENTE_RECOMENDACOES' | 'CONCLUIDA';
    medidasCorretivas?: string;
    recomendacoesDiretor?: string;
    prazoCumprimento?: string;
    directorResponseNote?: string;
    expectedVersion?: number;
    operationId?: string;
  }
): Promise<{
  inspection: SanitaryInspectionRecord;
  idempotentReplay?: boolean;
}> {
  return db.runTransaction(async (tx) => {
    const estRef = db.collection('pnap_establishments').doc(establishmentId);
    const estSnap = await tx.get(estRef);
    if (!estSnap.exists) {
      throw new StateMachineError(404, 'ESTABLISHMENT_NOT_FOUND', 'Estabelecimento prisional não encontrado.');
    }
    const est = estSnap.data() as EstablishmentProfile;
    const role = actor.user.assignments.role;
    const isUnitClinician = canAccessClinicalRecords(actor.user, est.provinceId, est.establishmentId);
    const isUnitDirector =
      role === 'ESTABLISHMENT_DIRECTOR' &&
      canOperateEstablishment(actor.user, est.provinceId, est.establishmentId);

    if (!isUnitClinician && !isUnitDirector) {
      throw new StateMachineError(
        403,
        'FORBIDDEN_SANITARY_INSPECTION_UPDATE',
        'Apenas HEALTH_SPECIALIST ou Diretor do EP da unidade pode atualizar esta inspeção sanitária.'
      );
    }

    const existingList = Array.isArray(est.sanitaryInspections) ? est.sanitaryInspections : [];
    const idx = existingList.findIndex((i) => i.id === inspectionId);
    if (idx < 0) {
      throw new StateMachineError(404, 'SANITARY_INSPECTION_NOT_FOUND', 'Inspeção sanitária não encontrada.');
    }
    const existing = existingList[idx];

    if (
      input.operationId &&
      (existing.operationId === input.operationId ||
        existing.processedOperationIds?.includes(input.operationId))
    ) {
      return { inspection: existing, idempotentReplay: true };
    }

    if (input.expectedVersion !== undefined && existing.version !== input.expectedVersion) {
      throw new StateMachineError(
        409,
        'OPTIMISTIC_LOCK_CONFLICT',
        `Conflito de versão na inspeção sanitária (esperada v${input.expectedVersion}, atual v${existing.version}).`
      );
    }

    const nowIso = new Date().toISOString();
    const nextVersion = (existing.version || 1) + 1;

    const updated: SanitaryInspectionRecord = {
      ...existing,
      ...(isUnitClinician && input.status
        ? {
            status: input.status,
            ...(input.status === 'CONCLUIDA'
              ? { concludedAt: nowIso, concludedByName: actor.user.profile.fullName }
              : {})
          }
        : {}),
      ...(isUnitClinician && input.medidasCorretivas?.trim()
        ? { medidasCorretivas: input.medidasCorretivas.trim() }
        : {}),
      ...(isUnitClinician && input.recomendacoesDiretor?.trim()
        ? { recomendacoesDiretor: input.recomendacoesDiretor.trim() }
        : {}),
      ...(isUnitClinician && input.prazoCumprimento?.trim()
        ? { prazoCumprimento: input.prazoCumprimento.trim().slice(0, 10) }
        : {}),
      ...(input.directorResponseNote?.trim()
        ? {
            directorResponseNote: input.directorResponseNote.trim(),
            directorRespondedAt: nowIso,
            directorRespondedByName: actor.user.profile.fullName
          }
        : {}),
      updatedAt: nowIso,
      version: nextVersion,
      ...(input.operationId ? { operationId: input.operationId } : {}),
      processedOperationIds: buildBoundedOperationIds(existing.processedOperationIds, input.operationId)
    };

    const nextList = existingList.map((item, i) => (i === idx ? updated : item));
    tx.set(estRef, cleanUndefined({ ...est, sanitaryInspections: nextList }));

    const auditEvt = buildAuditRecord(actor, {
      action: 'UNIT_SANITARY_INSPECTION_UPDATED',
      targetResource: `pnap/establishments/${est.establishmentId}/sanitaryInspections/${inspectionId}`,
      details: `Inspeção sanitária ${updated.reportNumber} atualizada por ${actor.user.profile.fullName} (${updated.status}).`,
      previousState: existing.status,
      newState: updated.status,
      expectedVersion: existing.version || 1,
      resultingVersion: nextVersion,
      epId: est.establishmentId
    });
    tx.set(db.collection('pnap_audit_logs').doc(auditEvt.eventId), cleanUndefined(auditEvt));

    return { inspection: updated };
  });
}


