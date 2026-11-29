/**
 * PNAP — Sandbox Isolado do Ambiente de Desenvolvimento
 * ------------------------------------------------------------------------
 * Motor 100% em memória para demonstração e validação do ciclo de vida
 * vitalício da FUR (1 Pessoa = 1 FUR) sobre as 9 categorias e 12 cenários.
 *
 * GARANTIA DE SEPARAÇÃO DE AMBIENTES:
 * - Protegido por `assertDevSandboxOnly`.
 * - ZERO importação de `firebase`, Firestore, ou `apiClient`.
 * - Nunca grava nem altera registos de produção.
 */

import type {
  AdmissionCycle,
  ArchiveCategoryId,
  AuditLogEvent,
  CustodyState,
  Inmate,
  InmatePrecheckResult,
  JudicialProcess,
  LegalStatus,
  MatchConfidenceLevel,
  MovementRecord,
  MovementType,
  PnapUser,
  PrecheckCandidateMatch,
  PrecheckRecommendedFlow,
  ProfileFieldAuditEntry,
  ProvinceId,
  TransferRecord,
  UserRole
} from '../types/pnap';
import { createFreshDevLabDataset } from '../data/devLabSeedData';
import { PROVINCES_DATA } from '../data/mockPnapData';
import {
  classifyPrecheckCandidates,
  computeArchiveCategoryCounts,
  matchesArchiveCategory,
  normalizeSearchText,
  resolveArchiveCategoryForInmate
} from '../utils/inmateSearch';
import { assertDevSandboxOnly } from '../utils/envGuard';

export interface ReuseDiffSnapshot {
  reusedFields: Array<{ fieldPath: string; fieldLabel: string; currentValue: string }>;
  updatableFields: Array<{
    fieldPath: string;
    fieldLabel: string;
    currentValue: string;
    editable: boolean;
  }>;
}

export interface RedactedInmateView {
  inmate: Inmate;
  clinicalRedacted: boolean;
  redactionReason?: string;
}

export interface ScenarioExecutionReport {
  scenarioNumber: number;
  title: string;
  initialState: string;
  searchPerformed: string;
  locatedFur: string;
  matchConfidence: MatchConfidenceLevel | 'N/A';
  systemDecision: string;
  operationExecuted: string;
  reusedData: string[];
  newData: string[];
  finalState: string;
  auditEventAction: string;
  auditEventDetails: string;
  passed: boolean;
  failureReason?: string;
}

export interface DevLabOperationResult {
  success: boolean;
  message: string;
  inmate?: Inmate;
  auditEvent?: AuditLogEvent;
  blockedCode?: string;
}

function resolveEffectiveCustody(inmate: Inmate): CustodyState {
  if (inmate.custodyState) return inmate.custodyState;
  switch (inmate.currentStatus) {
    case 'FALECIDO':
      return 'FALECIDO';
    case 'EVADIDO':
      return 'EVADIDO';
    case 'LIBERTADO':
      return 'LIBERTADO';
    case 'TRANSFERIDO':
      return 'EM_TRANSITO_TRANSFERENCIA';
    default:
      return 'ATIVO_NA_UNIDADE';
  }
}

function consolidateProcessesStatus(processes: JudicialProcess[]): LegalStatus {
  const active = processes.filter((p) => p.isActive && p.legalStatus !== 'EXTINTO');
  if (active.length === 0) return 'EXTINTO';
  if (active.some((p) => p.legalStatus === 'TRANSITO_EM_JULGADO')) return 'TRANSITO_EM_JULGADO';
  if (active.some((p) => p.legalStatus === 'CONDENADO')) return 'CONDENADO';
  if (active.some((p) => p.legalStatus === 'RECORRENTE')) return 'RECORRENTE';
  return 'PREVENTIVO';
}

export class DevArchiveLabEngine {
  private inmates: Inmate[];
  private processesByInmate: Record<string, JudicialProcess[]>;
  private transfers: TransferRecord[];
  private movements: MovementRecord[];
  private auditLogs: AuditLogEvent[] = [];
  private seq = 1;

  constructor(private readonly bypassHostCheckForTests = false) {
    if (!bypassHostCheckForTests) {
      assertDevSandboxOnly('Inicialização do Sandbox de Arquivos PNAP');
    }
    const seed = createFreshDevLabDataset();
    this.inmates = seed.inmates;
    this.processesByInmate = seed.processesByInmate;
    this.transfers = seed.transfers;
    this.movements = seed.movements;
  }

  private nextId(prefix: string): string {
    this.seq += 1;
    return `${prefix}-lab-${this.seq}`;
  }

  private pushAudit(
    actor: PnapUser,
    action: string,
    targetResource: string,
    details: string,
    jurisdictionStatus: AuditLogEvent['jurisdictionStatus'] = 'AUTHORIZED'
  ): AuditLogEvent {
    const evt: AuditLogEvent = {
      eventId: this.nextId('evt'),
      timestamp: new Date().toISOString(),
      userId: actor.uid,
      userName: actor.profile.fullName,
      userRole: actor.assignments.role,
      userScopeProvince:
        actor.assignments.role === 'CENTRAL_ADMIN'
          ? 'CENTRAL_GLOBAL'
          : actor.assignments.assignedProvinceId,
      action,
      targetResource,
      details,
      ipAddress: '127.0.0.1 (Sandbox DEV PNAP)',
      jurisdictionStatus
    };
    this.auditLogs.unshift(evt);
    return evt;
  }

  reset(): void {
    if (!this.bypassHostCheckForTests) {
      assertDevSandboxOnly('Reposição da base sintética');
    }
    const seed = createFreshDevLabDataset();
    this.inmates = seed.inmates;
    this.processesByInmate = seed.processesByInmate;
    this.transfers = seed.transfers;
    this.movements = seed.movements;
    this.auditLogs = [];
    this.seq = 1;
  }

  getAllInmates(): Inmate[] {
    return this.inmates;
  }

  getInmateById(inmateId: string): Inmate | undefined {
    return this.inmates.find((i) => i.inmateId === inmateId);
  }

  getProcessesForInmate(inmateId: string): JudicialProcess[] {
    return this.processesByInmate[inmateId] || [];
  }

  getMovementsForInmate(inmateId: string): MovementRecord[] {
    return this.movements.filter((m) => m.inmateId === inmateId);
  }

  getTransfersForInmate(inmateId: string): TransferRecord[] {
    return this.transfers.filter((t) => t.inmateId === inmateId);
  }

  getAuditLogs(): AuditLogEvent[] {
    return this.auditLogs;
  }

  getCategoryCounts(): Record<ArchiveCategoryId, number> {
    return computeArchiveCategoryCounts(this.inmates);
  }

  filterInmates(category: ArchiveCategoryId, searchText: string): Inmate[] {
    const norm = normalizeSearchText(searchText);
    return this.inmates.filter((inm) => {
      if (!matchesArchiveCategory(inm, category)) return false;
      if (!norm) return true;
      const hay = normalizeSearchText(
        [
          inm.profile.fullName,
          inm.profile.alias,
          inm.profile.biNumber,
          inm.profile.matricula,
          inm.profile.fatherName,
          inm.profile.motherName,
          inm.admission.processNumber,
          inm.provinceId,
          PROVINCES_DATA[inm.provinceId]?.name,
          inm.establishmentId
        ]
          .filter(Boolean)
          .join(' ')
      );
      return hay.includes(norm);
    });
  }

  /**
   * RBAC + Sigilo Clínico estrito no Laboratório:
   * perfis não-HEALTH_SPECIALIST recebem apenas projeção não-clínica (`healthAlerts`).
   */
  projectForRole(inmate: Inmate, role: UserRole): RedactedInmateView {
    if (role === 'HEALTH_SPECIALIST') {
      return { inmate, clinicalRedacted: false };
    }
    const redacted: Inmate = {
      ...inmate,
      health: {
        ...inmate.health,
        bloodType: '[SIGILO]',
        chronicDiseases: ['[SIGILO CLÍNICO — RESTRITO A HEALTH_SPECIALIST]'],
        allergies: ['[SIGILO CLÍNICO]'],
        dailyMedication: ['[SIGILO CLÍNICO]'],
        mentalHealthStatus: '[SIGILO CLÍNICO — RESTRITO A HEALTH_SPECIALIST]'
      }
    };
    return {
      inmate: redacted,
      clinicalRedacted: true,
      redactionReason: `Perfil ${role} sem acesso a prontuário clínico (exibe apenas bandeiras operacionais não-clínicas).`
    };
  }

  buildReuseDiff(inmate: Inmate): ReuseDiffSnapshot {
    return {
      reusedFields: [
        { fieldPath: 'inmateId', fieldLabel: 'ID Permanente da FUR', currentValue: inmate.inmateId },
        { fieldPath: 'profile.matricula', fieldLabel: 'Matrícula Nacional', currentValue: inmate.profile.matricula },
        { fieldPath: 'profile.fullName', fieldLabel: 'Nome Completo', currentValue: inmate.profile.fullName },
        { fieldPath: 'profile.dateOfBirth', fieldLabel: 'Data de Nascimento', currentValue: inmate.profile.dateOfBirth },
        { fieldPath: 'profile.fatherName', fieldLabel: 'Filiação (Pai)', currentValue: inmate.profile.fatherName },
        { fieldPath: 'profile.motherName', fieldLabel: 'Filiação (Mãe)', currentValue: inmate.profile.motherName },
        {
          fieldPath: 'admissionCycles',
          fieldLabel: 'Ciclos Históricos Preservados',
          currentValue: `${(inmate.admissionCycles || []).length} ciclo(s)`
        },
        {
          fieldPath: 'judicialProcesses',
          fieldLabel: 'Processos Associados',
          currentValue: `${this.getProcessesForInmate(inmate.inmateId).length} processo(s)`
        }
      ],
      updatableFields: [
        {
          fieldPath: 'profile.biNumber',
          fieldLabel: 'Bilhete de Identidade',
          currentValue: inmate.profile.biNumber,
          editable: true
        },
        {
          fieldPath: 'profile.neighborhood',
          fieldLabel: 'Residência / Bairro Atual',
          currentValue: inmate.profile.neighborhood,
          editable: true
        },
        {
          fieldPath: 'profile.emergencyContact.phone',
          fieldLabel: 'Telefone de Contacto / Familiar',
          currentValue: inmate.profile.emergencyContact.phone,
          editable: true
        },
        {
          fieldPath: 'provinceId',
          fieldLabel: 'Província de Destino / Custódia',
          currentValue: PROVINCES_DATA[inmate.provinceId]?.name || inmate.provinceId,
          editable: true
        }
      ]
    };
  }

  /**
   * Consulta Nacional Prévia com classificação em 3 níveis:
   * EXATA | PROVAVEL | DUVIDOSA
   */
  runNationalPrecheck(
    actor: PnapUser,
    query: {
      inmateId?: string;
      biNumber?: string;
      matricula?: string;
      fullName?: string;
      fatherName?: string;
      motherName?: string;
      dateOfBirth?: string;
      biometricHash?: string;
    }
  ): InmatePrecheckResult {
    const { candidates } = classifyPrecheckCandidates(this.inmates, {
      ...query,
      biometricTemplateHash: query.biometricHash
    });

    if (candidates.length === 0) {
      this.pushAudit(
        actor,
        'LAB_PRECHECK_NOT_FOUND',
        'pnap_dev_sandbox/precheck',
        `Consulta prévia sem correspondência (${query.biNumber || query.matricula || query.fullName || 'N/D'}).`
      );
      return {
        found: false,
        recommendedFlow: 'FIRST_ADMISSION',
        allowOperationalReentry: true,
        activeProcesses: [],
        paroleSuspendedProcesses: [],
        candidateMatches: []
      };
    }

    const top = candidates[0];
    const inmate = this.inmates.find((i) => i.inmateId === top.inmateId)!;
    const procs = this.getProcessesForInmate(inmate.inmateId);
    const activeProcesses = procs.filter((p) => p.isActive && p.legalStatus !== 'EXTINTO');
    const paroleSuspendedProcesses = procs.filter((p) => p.suspendedForParole === true);
    const custodyState = resolveEffectiveCustody(inmate);
    const pendingTransfer =
      this.transfers.find(
        (t) =>
          t.inmateId === inmate.inmateId &&
          t.status !== 'CONCLUIDO' &&
          t.status !== 'REJEITADO'
      ) || null;

    if (top.confidence !== 'EXATA') {
      this.pushAudit(
        actor,
        'LAB_PRECHECK_DOUBTFUL_MATCH',
        `pnap_dev_sandbox/inmates/${inmate.inmateId}`,
        `Correspondência ${top.confidence} (${top.score} pts) para "${query.fullName || query.biNumber || 'pesquisa'}": encaminhada para validação humana obrigatória (${inmate.profile.matricula}).`
      );
      return {
        found: true,
        recommendedFlow: 'HUMAN_REVIEW_DOUBTFUL_MATCH',
        allowOperationalReentry: false,
        blockedReason: `Correspondência ${top.confidence} (${top.matchedReasons.join('; ')}). Bloqueio preventivo: exige validação humana antes de fundir ou criar nova FUR.`,
        matchConfidence: top.confidence,
        matchedReasons: top.matchedReasons,
        requiresHumanValidation: true,
        candidateMatches: candidates,
        inmate,
        custodyState,
        activeProcesses,
        paroleSuspendedProcesses,
        pendingTransfer,
        activePass: inmate.activePass || null
      };
    }

    let recommendedFlow: PrecheckRecommendedFlow = 'REENTRY_AFTER_RELEASE';
    let allowOperationalReentry = false;
    let blockedReason: string | undefined;

    if (custodyState === 'FALECIDO' || inmate.isTerminalClosure) {
      recommendedFlow = 'BLOCKED_TERMINAL_DECEASED';
      allowOperationalReentry = false;
      blockedReason = `Óbito confirmado (${inmate.deceasedCertificateNumber || 'certidão'}): bloqueio terminal permanente.`;
    } else if (custodyState === 'HOSPITALIZADO_EXTERNO') {
      recommendedFlow = 'RETURN_FROM_HOSPITAL';
      allowOperationalReentry = true;
    } else if (custodyState === 'EM_ATIVIDADE_PRODUTIVA_EXTERNA') {
      recommendedFlow = 'RETURN_FROM_PRODUCTIVE_ACTIVITY';
      allowOperationalReentry = true;
    } else if (custodyState === 'EM_DILIGENCIA_EXTERNA') {
      recommendedFlow = 'RETURN_FROM_DILIGENCE';
      allowOperationalReentry = true;
    } else if (custodyState === 'ATIVO_NA_UNIDADE' || custodyState === 'PRE_ADMISSAO') {
      recommendedFlow = 'ALREADY_ACTIVE_USE_TRANSFER_OR_ADD_PROCESS';
      allowOperationalReentry = false;
      blockedReason = `FUR já se encontra ativa (${custodyState}) em ${inmate.provinceId.toUpperCase()}.`;
    } else if (custodyState === 'EM_TRANSITO_TRANSFERENCIA') {
      recommendedFlow = 'RECEIVE_PENDING_TRANSFER';
      allowOperationalReentry = false;
      blockedReason = 'Transferência em trânsito. Concluir receção na unidade de destino.';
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

    this.pushAudit(
      actor,
      'LAB_NATIONAL_PRECHECK_EXATA',
      `pnap_dev_sandbox/inmates/${inmate.inmateId}`,
      `Consulta EXATA à FUR ${inmate.profile.matricula} (${inmate.profile.fullName}) · Categoria=${resolveArchiveCategoryForInmate(inmate)} · Decisão=${recommendedFlow}.`,
      actor.assignments.role === 'CENTRAL_ADMIN' ||
        actor.assignments.assignedProvinceId === inmate.provinceId
        ? 'AUTHORIZED'
        : 'CROSS_PROVINCE_QUERY'
    );

    return {
      found: true,
      recommendedFlow,
      allowOperationalReentry,
      ...(blockedReason ? { blockedReason } : {}),
      matchConfidence: 'EXATA',
      matchedReasons: top.matchedReasons,
      requiresHumanValidation: false,
      candidateMatches: candidates,
      inmate,
      custodyState,
      activeProcesses,
      paroleSuspendedProcesses,
      pendingTransfer,
      activePass: inmate.activePass || null
    };
  }

  /**
   * Decisão humana auditada para casos PROVAVEL / DUVIDOSA:
   * - confirmDoubtfulMatch: valida que é a mesma pessoa e regista validação na FUR.
   * - rejectDoubtfulMatchCreateNew: rejeita fusão com fundamento e abre 1ª FUR distinta.
   */
  confirmDoubtfulMatch(
    actor: PnapUser,
    inmateId: string,
    justification: string,
    confirmedBiNumber?: string
  ): DevLabOperationResult {
    const inmate = this.getInmateById(inmateId);
    if (!inmate) return { success: false, message: 'FUR candidata não encontrada.' };

    const nowIso = new Date().toISOString();
    if (confirmedBiNumber && confirmedBiNumber.trim().length >= 4) {
      const prevBi = inmate.profile.biNumber;
      inmate.profile.biNumber = confirmedBiNumber.trim().toUpperCase();
      const fa: ProfileFieldAuditEntry = {
        auditId: this.nextId('fa'),
        fieldPath: 'profile.biNumber',
        fieldLabel: 'Bilhete de Identidade (Confirmado Humanamente)',
        action: prevBi === 'PENDENTE' ? 'UPDATED' : 'CONFIRMED',
        previousValue: prevBi,
        newValue: inmate.profile.biNumber,
        origin: 'VALIDACAO_HUMANA_DUVIDA',
        changedAt: nowIso,
        changedByUid: actor.uid,
        changedByName: actor.profile.fullName
      };
      inmate.fieldAuditTrail = [fa, ...(inmate.fieldAuditTrail || [])];
    }

    inmate.updatedAt = nowIso;
    inmate.updatedBy = actor.profile.fullName;
    const evt = this.pushAudit(
      actor,
      'LAB_DOUBTFUL_MATCH_CONFIRMED_SAME_FUR',
      `pnap_dev_sandbox/inmates/${inmate.inmateId}`,
      `Correspondência duvidosa confirmada como MESMA PESSOA (${inmate.profile.matricula}): ${justification}.`
    );

    return {
      success: true,
      message: `Identidade validada manualmente para ${inmate.profile.fullName} (${inmate.profile.matricula}).`,
      inmate,
      auditEvent: evt
    };
  }

  rejectDoubtfulMatchCreateNew(
    actor: PnapUser,
    candidateInmateId: string,
    justification: string,
    newPerson: {
      fullName: string;
      biNumber: string;
      gender: 'M' | 'F';
      provinceId: ProvinceId;
      establishmentId: string;
      processNumber: string;
      courtName: string;
      crimeCategory: string;
    }
  ): DevLabOperationResult {
    const candidate = this.getInmateById(candidateInmateId);
    if (!candidate) return { success: false, message: 'Candidata de referência não encontrada.' };

    const nowIso = new Date().toISOString();
    const newId = this.nextId('inm');
    const newMat = `LAB-NEW-${String(this.inmates.length + 1).padStart(2, '0')}`;
    const newInmate: Inmate = {
      ...candidate,
      inmateId: newId,
      provinceId: newPerson.provinceId,
      establishmentId: newPerson.establishmentId,
      pavilionId: 'pav-a',
      blockId: 'blk-1',
      cellId: `CEL-${newMat.slice(-3)}`,
      currentStatus: 'ATIVO',
      custodyState: 'ATIVO_NA_UNIDADE',
      reentryCount: 0,
      isTerminalClosure: false,
      fieldAuditTrail: [],
      profile: {
        ...candidate.profile,
        inmateId: newId,
        matricula: newMat,
        biNumber: newPerson.biNumber.trim().toUpperCase(),
        fullName: newPerson.fullName.trim(),
        gender: newPerson.gender
      },
      admission: {
        ...candidate.admission,
        admissionId: this.nextId('adm'),
        admissionDate: nowIso.split('T')[0],
        processNumber: newPerson.processNumber.trim(),
        courtName: newPerson.courtName.trim(),
        custodyReason: newPerson.crimeCategory.trim(),
        intakeOfficer: actor.profile.fullName
      },
      legal: {
        ...candidate.legal,
        legalStatus: 'PREVENTIVO',
        crimeCategory: newPerson.crimeCategory.trim(),
        totalSentenceYears: 0,
        totalSentenceMonths: 0
      },
      admissionCycles: [
        {
          cycleId: this.nextId('cyc'),
          cycleNumber: 1,
          entryReason: 'PRIMEIRA_ADMISSAO',
          entryDate: nowIso.split('T')[0],
          provinceId: newPerson.provinceId,
          establishmentId: newPerson.establishmentId,
          processNumbers: [newPerson.processNumber.trim()],
          judicialRecidivismDeclared: false,
          status: 'ATIVO',
          registeredBy: actor.profile.fullName
        }
      ],
      updatedAt: nowIso,
      updatedBy: actor.profile.fullName
    };
    this.inmates.unshift(newInmate);
    this.processesByInmate[newId] = [
      {
        processId: this.nextId('proc'),
        inmateId: newId,
        provinceId: newPerson.provinceId,
        establishmentId: newPerson.establishmentId,
        processNumber: newPerson.processNumber.trim(),
        courtName: newPerson.courtName.trim(),
        crimeCategory: newPerson.crimeCategory.trim(),
        penalCodeArticle: 'Código Penal Angolano',
        legalStatus: 'PREVENTIVO',
        totalSentenceYears: 0,
        totalSentenceMonths: 0,
        startDate: nowIso.split('T')[0],
        isActive: true,
        updatedAt: nowIso,
        updatedBy: actor.profile.fullName
      }
    ];

    const evt = this.pushAudit(
      actor,
      'LAB_DOUBTFUL_MATCH_REJECTED_NEW_FUR',
      `pnap_dev_sandbox/inmates/${newId}`,
      `Homónimo/dúvida rejeitada em relação a ${candidate.profile.matricula} (${justification}). Criada nova FUR ${newMat} para pessoa distinta.`
    );

    return {
      success: true,
      message: `Fusão rejeitada com auditoria. Nova FUR distinta criada: ${newMat}.`,
      inmate: newInmate,
      auditEvent: evt
    };
  }

  /**
   * Restauração / Reinternamento na mesma FUR após libertação (Casos 1, 2 e bloqueio do Caso 11).
   */
  executeReentryAfterRelease(
    actor: PnapUser,
    input: {
      inmateId: string;
      provinceId: ProvinceId;
      establishmentId: string;
      reentryReason:
        | 'REINTERNAMENTO_APOS_LIBERTACAO'
        | 'NOVO_CRIME_NOVO_PROCESSO'
        | 'REVOGACAO_LIBERDADE_CONDICIONAL';
      processNumber: string;
      courtName: string;
      crimeCategory: string;
      legalStatus?: Exclude<LegalStatus, 'EXTINTO'>;
      linkedParoleProcessId?: string;
      revocationOrderNumber?: string;
      confirmedFields?: string[];
      fieldUpdates?: Array<{
        fieldPath: string;
        fieldLabel: string;
        previousValue: string;
        newValue: string;
      }>;
    }
  ): DevLabOperationResult {
    const inmate = this.getInmateById(input.inmateId);
    if (!inmate) return { success: false, message: 'FUR não encontrada.' };

    const custody = resolveEffectiveCustody(inmate);
    if (custody === 'FALECIDO' || inmate.isTerminalClosure) {
      const evt = this.pushAudit(
        actor,
        'LAB_BLOCKED_TERMINAL_DECEASED_REENTRY',
        `pnap_dev_sandbox/inmates/${inmate.inmateId}`,
        `BLOQUEIO TERMINAL: tentativa de reinternamento sobre óbito confirmado (${inmate.profile.matricula}, Certidão ${inmate.deceasedCertificateNumber || 'N/D'}).`,
        'BLOCKED_ATTEMPT'
      );
      return {
        success: false,
        blockedCode: 'DECEASED_TERMINAL_BLOCKED',
        message: `Operação bloqueada: ${inmate.profile.fullName} (${inmate.profile.matricula}) tem ÓBITO confirmado.`,
        inmate,
        auditEvent: evt
      };
    }

    if (custody !== 'LIBERTADO') {
      return {
        success: false,
        blockedCode: 'INVALID_CUSTODY_STATE',
        message: `Estado atual ${custody} não permite restauração de arquivo inativo.`
      };
    }

    const nowIso = new Date().toISOString();
    const procs = [...this.getProcessesForInmate(inmate.inmateId)];
    const cycleId = this.nextId('cyc');

    if (input.reentryReason === 'REVOGACAO_LIBERDADE_CONDICIONAL') {
      const paroleProc = input.linkedParoleProcessId
        ? procs.find((p) => p.processId === input.linkedParoleProcessId)
        : procs.find((p) => p.suspendedForParole);
      if (!paroleProc) {
        return { success: false, message: 'Nenhum processo em Liberdade Condicional encontrado para revogar.' };
      }
      const idx = procs.findIndex((p) => p.processId === paroleProc.processId);
      procs[idx] = {
        ...paroleProc,
        provinceId: input.provinceId,
        establishmentId: input.establishmentId,
        legalStatus: paroleProc.transitDate ? 'TRANSITO_EM_JULGADO' : 'CONDENADO',
        isActive: true,
        suspendedForParole: false,
        revokedAt: nowIso,
        revocationOrderNumber: input.revocationOrderNumber || 'DESP-REV-LC/26',
        updatedAt: nowIso,
        updatedBy: actor.profile.fullName
      };
    } else if (input.processNumber.trim()) {
      procs.push({
        processId: this.nextId('proc'),
        inmateId: inmate.inmateId,
        provinceId: input.provinceId,
        establishmentId: input.establishmentId,
        processNumber: input.processNumber.trim(),
        courtName: input.courtName.trim(),
        crimeCategory: input.crimeCategory.trim(),
        penalCodeArticle: 'Código Penal Angolano',
        legalStatus: input.legalStatus || 'PREVENTIVO',
        totalSentenceYears: 0,
        totalSentenceMonths: 0,
        startDate: nowIso.split('T')[0],
        isActive: true,
        cycleId,
        updatedAt: nowIso,
        updatedBy: actor.profile.fullName
      });
    }

    this.processesByInmate[inmate.inmateId] = procs;

    const prevCycles = (inmate.admissionCycles || []).map((c) =>
      c.status === 'ATIVO' ? { ...c, status: 'ENCERRADO' as const } : c
    );
    const nextCycle: AdmissionCycle = {
      cycleId,
      cycleNumber: prevCycles.length + 1,
      entryReason: input.reentryReason,
      entryDate: nowIso.split('T')[0],
      provinceId: input.provinceId,
      establishmentId: input.establishmentId,
      processNumbers: Array.from(new Set(procs.filter((p) => p.isActive).map((p) => p.processNumber))),
      judicialRecidivismDeclared: false,
      status: 'ATIVO',
      registeredBy: actor.profile.fullName
    };

    const auditTrailEntries: ProfileFieldAuditEntry[] = [];
    for (const label of input.confirmedFields || []) {
      auditTrailEntries.push({
        auditId: this.nextId('fa'),
        fieldPath: `confirmed.${label}`,
        fieldLabel: label,
        action: 'CONFIRMED',
        newValue: 'Mantido sem alteração',
        origin: 'RESTAURACAO_FUR',
        changedAt: nowIso,
        changedByUid: actor.uid,
        changedByName: actor.profile.fullName
      });
    }
    for (const upd of input.fieldUpdates || []) {
      if (upd.newValue.trim() && upd.newValue.trim() !== upd.previousValue.trim()) {
        if (upd.fieldPath === 'profile.neighborhood') inmate.profile.neighborhood = upd.newValue.trim();
        if (upd.fieldPath === 'profile.emergencyContact.phone') {
          inmate.profile.emergencyContact.phone = upd.newValue.trim();
        }
        if (upd.fieldPath === 'profile.biNumber') {
          inmate.profile.biNumber = upd.newValue.trim().toUpperCase();
        }
        auditTrailEntries.push({
          auditId: this.nextId('fa'),
          fieldPath: upd.fieldPath,
          fieldLabel: upd.fieldLabel,
          action: 'UPDATED',
          previousValue: upd.previousValue,
          newValue: upd.newValue.trim(),
          origin: 'RESTAURACAO_FUR',
          changedAt: nowIso,
          changedByUid: actor.uid,
          changedByName: actor.profile.fullName
        });
      }
    }

    inmate.provinceId = input.provinceId;
    inmate.establishmentId = input.establishmentId;
    inmate.pavilionId = 'pav-a';
    inmate.blockId = 'blk-1';
    inmate.cellId = `CEL-C${nextCycle.cycleNumber}-${inmate.profile.matricula.slice(-2)}`;
    inmate.currentStatus = 'ATIVO';
    inmate.custodyState = 'ATIVO_NA_UNIDADE';
    inmate.admissionCycles = [...prevCycles, nextCycle];
    inmate.reentryCount = (inmate.reentryCount || 0) + 1;
    inmate.activeProcessesCount = procs.filter((p) => p.isActive && p.legalStatus !== 'EXTINTO').length;
    inmate.consolidatedLegalStatus = consolidateProcessesStatus(procs);
    inmate.legal.legalStatus =
      inmate.consolidatedLegalStatus === 'EXTINTO' ? 'PREVENTIVO' : inmate.consolidatedLegalStatus;
    inmate.judicialRecidivismStatus = 'REINTERNAMENTO_OPERACIONAL_SEM_DECLARACAO';
    inmate.fieldAuditTrail = [...auditTrailEntries, ...(inmate.fieldAuditTrail || [])];
    inmate.version = (inmate.version || 1) + 1;
    inmate.updatedAt = nowIso;
    inmate.updatedBy = actor.profile.fullName;

    const evt = this.pushAudit(
      actor,
      input.reentryReason === 'REVOGACAO_LIBERDADE_CONDICIONAL'
        ? 'LAB_PAROLE_REVOCATION_REENTRY'
        : 'LAB_REENTRY_SAME_FUR',
      `pnap_dev_sandbox/inmates/${inmate.inmateId}`,
      `Ciclo #${nextCycle.cycleNumber} (${input.reentryReason}) restaurado na mesma FUR ${inmate.profile.matricula} em ${input.provinceId.toUpperCase()}. Campos auditados: ${auditTrailEntries.length}.`
    );

    return {
      success: true,
      message: `FUR ${inmate.profile.matricula} restaurada no Ciclo #${nextCycle.cycleNumber} sem duplicação.`,
      inmate,
      auditEvent: evt
    };
  }

  /**
   * Recaptura após evasão em qualquer das 21 províncias (Caso 3).
   */
  executeRecaptureEvaded(
    actor: PnapUser,
    input: {
      inmateId: string;
      provinceId: ProvinceId;
      establishmentId: string;
      captureReportNumber: string;
      targetCellId?: string;
    }
  ): DevLabOperationResult {
    const inmate = this.getInmateById(input.inmateId);
    if (!inmate) return { success: false, message: 'FUR não encontrada.' };
    if (resolveEffectiveCustody(inmate) !== 'EVADIDO') {
      return { success: false, message: 'Recluso não se encontra em estado EVADIDO.' };
    }

    const nowIso = new Date().toISOString();
    const prevCycles = (inmate.admissionCycles || []).map((c) =>
      c.status === 'INTERROMPIDO_EVASAO' ? { ...c, status: 'ENCERRADO' as const } : c
    );
    const procs = this.getProcessesForInmate(inmate.inmateId);
    const nextCycle: AdmissionCycle = {
      cycleId: this.nextId('cyc'),
      cycleNumber: prevCycles.length + 1,
      entryReason: 'RECAPTURA_EVASAO',
      entryDate: nowIso.split('T')[0],
      provinceId: input.provinceId,
      establishmentId: input.establishmentId,
      processNumbers: procs.filter((p) => p.isActive).map((p) => p.processNumber),
      judicialRecidivismDeclared: false,
      notes: `Auto de Recaptura: ${input.captureReportNumber}`,
      status: 'ATIVO',
      registeredBy: actor.profile.fullName
    };

    inmate.provinceId = input.provinceId;
    inmate.establishmentId = input.establishmentId;
    inmate.pavilionId = 'pav-seg';
    inmate.blockId = 'blk-1';
    inmate.cellId = input.targetCellId || 'CEL-REC-01';
    inmate.currentStatus = 'ATIVO';
    inmate.custodyState = 'ATIVO_NA_UNIDADE';
    inmate.admissionCycles = [...prevCycles, nextCycle];
    inmate.reentryCount = (inmate.reentryCount || 0) + 1;
    inmate.version = (inmate.version || 1) + 1;
    inmate.updatedAt = nowIso;
    inmate.updatedBy = actor.profile.fullName;

    this.movements.unshift({
      movementId: this.nextId('mov'),
      inmateId: inmate.inmateId,
      provinceId: input.provinceId,
      establishmentId: input.establishmentId,
      type: 'RECAPTURA',
      documentNumber: input.captureReportNumber,
      authorityOrEscort: actor.profile.fullName,
      reserveOriginCell: false,
      timestamp: nowIso,
      registeredByUid: actor.uid,
      registeredByName: actor.profile.fullName
    });

    const evt = this.pushAudit(
      actor,
      'LAB_RECAPTURE_EVADED_SAME_FUR',
      `pnap_dev_sandbox/inmates/${inmate.inmateId}`,
      `Recaptura interprovincial de ${inmate.profile.matricula} na província ${input.provinceId.toUpperCase()} (${input.captureReportNumber}). Ciclo #${nextCycle.cycleNumber} aberto na mesma FUR.`
    );

    return {
      success: true,
      message: `Recaptura concluída na mesma FUR (${inmate.profile.matricula}) em ${input.provinceId.toUpperCase()}.`,
      inmate,
      auditEvent: evt
    };
  }

  /**
   * Movimentação temporária e retorno sem criação de novo ciclo (Casos 4 e 8).
   */
  executeTemporaryMovement(
    actor: PnapUser,
    input: {
      inmateId: string;
      movementType: Extract<
        MovementType,
        | 'HOSPITALIZACAO_EXTERNA'
        | 'RETORNO_HOSPITAL'
        | 'SAIDA_ATIVIDADE_PRODUTIVA'
        | 'RETORNO_ATIVIDADE_PRODUTIVA'
        | 'SAIDA_DILIGENCIA'
        | 'RETORNO_DILIGENCIA'
      >;
      documentNumber: string;
      authorityOrEscort: string;
    }
  ): DevLabOperationResult {
    const inmate = this.getInmateById(input.inmateId);
    if (!inmate) return { success: false, message: 'FUR não encontrada.' };

    const custody = resolveEffectiveCustody(inmate);
    const transitions: Record<string, { allowed: CustodyState[]; next: CustodyState; action: string }> = {
      HOSPITALIZACAO_EXTERNA: {
        allowed: ['ATIVO_NA_UNIDADE'],
        next: 'HOSPITALIZADO_EXTERNO',
        action: 'LAB_EXTERNAL_HOSPITALIZATION'
      },
      RETORNO_HOSPITAL: {
        allowed: ['HOSPITALIZADO_EXTERNO'],
        next: 'ATIVO_NA_UNIDADE',
        action: 'LAB_RETURN_FROM_HOSPITAL_SAME_CYCLE'
      },
      SAIDA_ATIVIDADE_PRODUTIVA: {
        allowed: ['ATIVO_NA_UNIDADE'],
        next: 'EM_ATIVIDADE_PRODUTIVA_EXTERNA',
        action: 'LAB_PRODUCTIVE_ACTIVITY_EXIT'
      },
      RETORNO_ATIVIDADE_PRODUTIVA: {
        allowed: ['EM_ATIVIDADE_PRODUTIVA_EXTERNA'],
        next: 'ATIVO_NA_UNIDADE',
        action: 'LAB_RETURN_FROM_PRODUCTIVE_ACTIVITY_SAME_CYCLE'
      },
      SAIDA_DILIGENCIA: {
        allowed: ['ATIVO_NA_UNIDADE'],
        next: 'EM_DILIGENCIA_EXTERNA',
        action: 'LAB_DILIGENCE_EXIT'
      },
      RETORNO_DILIGENCIA: {
        allowed: ['EM_DILIGENCIA_EXTERNA'],
        next: 'ATIVO_NA_UNIDADE',
        action: 'LAB_RETURN_FROM_DILIGENCE_SAME_CYCLE'
      }
    };

    const rule = transitions[input.movementType];
    if (!rule || !rule.allowed.includes(custody)) {
      return {
        success: false,
        message: `Transição ${input.movementType} inválida a partir de ${custody}.`
      };
    }

    const nowIso = new Date().toISOString();
    const preservedCell = inmate.cellId;
    inmate.custodyState = rule.next;
    inmate.currentStatus = 'ATIVO';
    inmate.lastMovementAt = nowIso;
    inmate.version = (inmate.version || 1) + 1;
    inmate.updatedAt = nowIso;
    inmate.updatedBy = actor.profile.fullName;

    this.movements.unshift({
      movementId: this.nextId('mov'),
      inmateId: inmate.inmateId,
      provinceId: inmate.provinceId,
      establishmentId: inmate.establishmentId,
      type: input.movementType,
      documentNumber: input.documentNumber,
      authorityOrEscort: input.authorityOrEscort,
      reserveOriginCell: true,
      timestamp: nowIso,
      registeredByUid: actor.uid,
      registeredByName: actor.profile.fullName
    });

    const evt = this.pushAudit(
      actor,
      rule.action,
      `pnap_dev_sandbox/inmates/${inmate.inmateId}`,
      `${input.movementType} registada na FUR ${inmate.profile.matricula} (${custody} ➔ ${rule.next}). Ciclo ativo preservado (${(inmate.admissionCycles || []).length} ciclo), cela reservada: ${preservedCell}.`
    );

    return {
      success: true,
      message: `${input.movementType} concluída sem novo ciclo (cela ${preservedCell} preservada).`,
      inmate,
      auditEvent: evt
    };
  }

  /**
   * Regresso / Apresentação Voluntária / Captura de Passe Extrapenal (Casos 5, 6 e 7).
   */
  executePassReturn(
    actor: PnapUser,
    input: {
      inmateId: string;
      outcome: 'NO_PRAZO' | 'APRESENTACAO_VOLUNTARIA' | 'CAPTURA';
      documentNumber: string;
      provinceId?: ProvinceId;
      establishmentId?: string;
    }
  ): DevLabOperationResult {
    const inmate = this.getInmateById(input.inmateId);
    if (!inmate) return { success: false, message: 'FUR não encontrada.' };
    const custody = resolveEffectiveCustody(inmate);
    if (custody !== 'EM_PASSE_EXTRAPENAL' && custody !== 'NAO_RETORNADO_PASSE') {
      return { success: false, message: `Estado ${custody} não está em Passe Extrapenal.` };
    }

    const nowIso = new Date().toISOString();
    const targetProvince = input.provinceId || inmate.provinceId;
    const targetEst = input.establishmentId || inmate.establishmentId;
    const sameUnit =
      targetProvince === inmate.provinceId && targetEst === inmate.establishmentId;

    const pass = inmate.activePass;
    if (pass) {
      inmate.activePass = {
        ...pass,
        status:
          input.outcome === 'NO_PRAZO'
            ? 'RETORNADO_NO_PRAZO'
            : input.outcome === 'APRESENTACAO_VOLUNTARIA'
            ? 'APRESENTADO_VOLUNTARIO'
            : 'CAPTURADO',
        closedAt: nowIso,
        closedOutcome: input.outcome
      };
    }

    const prevCycles = [...(inmate.admissionCycles || [])];
    const lastIdx = prevCycles.length - 1;
    if (sameUnit && lastIdx >= 0 && prevCycles[lastIdx].status === 'SUSPENSO_PASSE') {
      prevCycles[lastIdx] = {
        ...prevCycles[lastIdx],
        status: 'ATIVO',
        notes: `Passe encerrado (${input.outcome}) · Doc ${input.documentNumber}`
      };
    } else {
      const closedCycles = prevCycles.map((c) =>
        c.status === 'SUSPENSO_PASSE' ? { ...c, status: 'ENCERRADO' as const } : c
      );
      const procs = this.getProcessesForInmate(inmate.inmateId);
      closedCycles.push({
        cycleId: this.nextId('cyc'),
        cycleNumber: closedCycles.length + 1,
        entryReason:
          input.outcome === 'NO_PRAZO'
            ? 'RETORNO_PASSE_NO_PRAZO'
            : input.outcome === 'APRESENTACAO_VOLUNTARIA'
            ? 'APRESENTACAO_VOLUNTARIA_PASSE'
            : 'CAPTURA_NAO_REGRESSO_PASSE',
        entryDate: nowIso.split('T')[0],
        provinceId: targetProvince,
        establishmentId: targetEst,
        processNumbers: procs.filter((p) => p.isActive).map((p) => p.processNumber),
        notes: `Reintegração após passe (${input.outcome}) · Doc ${input.documentNumber}`,
        status: 'ATIVO',
        registeredBy: actor.profile.fullName
      });
      prevCycles.splice(0, prevCycles.length, ...closedCycles);
    }

    inmate.provinceId = targetProvince;
    inmate.establishmentId = targetEst;
    if (!sameUnit) {
      inmate.cellId = `CEL-CAP-${inmate.profile.matricula.slice(-2)}`;
    }
    inmate.currentStatus = 'ATIVO';
    inmate.custodyState = 'ATIVO_NA_UNIDADE';
    inmate.admissionCycles = prevCycles;
    inmate.version = (inmate.version || 1) + 1;
    inmate.updatedAt = nowIso;
    inmate.updatedBy = actor.profile.fullName;

    const evt = this.pushAudit(
      actor,
      `LAB_PASS_RETURN_${input.outcome}`,
      `pnap_dev_sandbox/inmates/${inmate.inmateId}`,
      `Regresso de passe [${input.outcome}] na FUR ${inmate.profile.matricula} (${targetProvince.toUpperCase()} / ${targetEst}) · Doc ${input.documentNumber}.`
    );

    return {
      success: true,
      message: `Passe extrapenal encerrado (${input.outcome}) na FUR ${inmate.profile.matricula}.`,
      inmate,
      auditEvent: evt
    };
  }

  /**
   * Receção na unidade de destino de transferência em trânsito (Caso 9).
   */
  executeTransferReception(
    actor: PnapUser,
    input: { inmateId: string; targetCellId?: string }
  ): DevLabOperationResult {
    const inmate = this.getInmateById(input.inmateId);
    if (!inmate) return { success: false, message: 'FUR não encontrada.' };
    if (resolveEffectiveCustody(inmate) !== 'EM_TRANSITO_TRANSFERENCIA') {
      return { success: false, message: 'FUR não se encontra EM_TRANSITO_TRANSFERENCIA.' };
    }

    const trf = this.transfers.find(
      (t) => t.inmateId === inmate.inmateId && t.status !== 'CONCLUIDO'
    );
    if (!trf) return { success: false, message: 'Guia de transferência pendente não encontrada.' };

    const nowIso = new Date().toISOString();
    trf.status = 'CONCLUIDO';
    trf.stage = 'RECEIVED';
    trf.receivedAt = nowIso;
    trf.receivedBy = actor.profile.fullName;
    trf.targetCellId = input.targetCellId || 'CEL-REC-DEST-01';

    inmate.provinceId = trf.destinationProvinceId;
    inmate.establishmentId = trf.destinationEstablishmentId;
    inmate.pavilionId = 'pav-a';
    inmate.blockId = 'blk-1';
    inmate.cellId = trf.targetCellId;
    inmate.currentStatus = 'ATIVO';
    inmate.custodyState = 'ATIVO_NA_UNIDADE';
    inmate.pendingTransferId = undefined;
    inmate.version = (inmate.version || 1) + 1;
    inmate.updatedAt = nowIso;
    inmate.updatedBy = actor.profile.fullName;

    this.movements.unshift({
      movementId: this.nextId('mov'),
      inmateId: inmate.inmateId,
      provinceId: trf.destinationProvinceId,
      establishmentId: trf.destinationEstablishmentId,
      type: 'TRANSFERENCIA_RECEPCAO',
      documentNumber: trf.transferId,
      authorityOrEscort: trf.securityEscort,
      reserveOriginCell: false,
      timestamp: nowIso,
      registeredByUid: actor.uid,
      registeredByName: actor.profile.fullName
    });

    const evt = this.pushAudit(
      actor,
      'LAB_TRANSFER_RECEIVED_DEST',
      `pnap_dev_sandbox/transfers/${trf.transferId}`,
      `Receção confirmada na unidade destino ${trf.destinationEstablishmentId} (${trf.destinationProvinceId.toUpperCase()}) para FUR ${inmate.profile.matricula}. Cela alocada: ${inmate.cellId}.`
    );

    return {
      success: true,
      message: `Transferência rececionada para ${inmate.profile.fullName} (${trf.destinationProvinceId.toUpperCase()}).`,
      inmate,
      auditEvent: evt
    };
  }

  /**
   * Adiciona processo judicial adicional à mesma FUR (Caso 12).
   */
  addJudicialProcessToFur(
    actor: PnapUser,
    input: {
      inmateId: string;
      processNumber: string;
      courtName: string;
      crimeCategory: string;
      legalStatus: Exclude<LegalStatus, 'EXTINTO'>;
    }
  ): DevLabOperationResult {
    const inmate = this.getInmateById(input.inmateId);
    if (!inmate) return { success: false, message: 'FUR não encontrada.' };

    const nowIso = new Date().toISOString();
    const procs = [...this.getProcessesForInmate(inmate.inmateId)];
    const newProc: JudicialProcess = {
      processId: this.nextId('proc'),
      inmateId: inmate.inmateId,
      provinceId: inmate.provinceId,
      establishmentId: inmate.establishmentId,
      processNumber: input.processNumber.trim(),
      courtName: input.courtName.trim(),
      crimeCategory: input.crimeCategory.trim(),
      penalCodeArticle: 'Código Penal Angolano',
      legalStatus: input.legalStatus,
      totalSentenceYears: 0,
      totalSentenceMonths: 0,
      startDate: nowIso.split('T')[0],
      isActive: true,
      updatedAt: nowIso,
      updatedBy: actor.profile.fullName
    };
    procs.push(newProc);
    this.processesByInmate[inmate.inmateId] = procs;

    inmate.activeProcessesCount = procs.filter((p) => p.isActive && p.legalStatus !== 'EXTINTO').length;
    inmate.consolidatedLegalStatus = consolidateProcessesStatus(procs);
    inmate.version = (inmate.version || 1) + 1;
    inmate.updatedAt = nowIso;
    inmate.updatedBy = actor.profile.fullName;

    const evt = this.pushAudit(
      actor,
      'LAB_ADDITIONAL_PROCESS_LINKED_TO_FUR',
      `pnap_dev_sandbox/inmates/${inmate.inmateId}`,
      `Novo processo ${newProc.processNumber} (${newProc.legalStatus}) vinculado à FUR ${inmate.profile.matricula}. Total processos ativos=${inmate.activeProcessesCount} | Consolidado=${inmate.consolidatedLegalStatus}.`
    );

    return {
      success: true,
      message: `Processo ${newProc.processNumber} associado à FUR ${inmate.profile.matricula} (${inmate.activeProcessesCount} ativos).`,
      inmate,
      auditEvent: evt
    };
  }
}

/**
 * Executa todos os 12 cenários obrigatórios num sandbox em memória limpo e devolve
 * relatórios completos de validação (sem duplicação de FUR, sem alteração de produção).
 */
export function runAll12MandatoryScenarios(actor: PnapUser): {
  reports: ScenarioExecutionReport[];
  totalFursInitial: number;
  totalFursFinal: number;
  allPassed: boolean;
} {
  const lab = new DevArchiveLabEngine(true);
  const initialCount = lab.getAllInmates().length;
  const reports: ScenarioExecutionReport[] = [];

  // 1. Detido em preventiva libertado ➔ novamente internado
  {
    const pre = lab.runNationalPrecheck(actor, { biNumber: '009991001LA041' });
    const res = lab.executeReentryAfterRelease(actor, {
      inmateId: 'lab-det-01',
      provinceId: 'luanda',
      establishmentId: 'comarca-viana',
      reentryReason: 'REINTERNAMENTO_APOS_LIBERTACAO',
      processNumber: 'PROC-LAB-2026/199',
      courtName: 'Tribunal de Viana',
      crimeCategory: 'Furto Qualificado',
      confirmedFields: ['Filiação', 'Data de Nascimento'],
      fieldUpdates: [
        {
          fieldPath: 'profile.neighborhood',
          fieldLabel: 'Bairro',
          previousValue: 'Cazenga, Rua 7 (Demo)',
          newValue: 'Viana Vila, Rua 3 (Atualizado)'
        }
      ]
    });
    const inm = res.inmate!;
    reports.push({
      scenarioNumber: 1,
      title: 'Detido em preventiva libertado ➔ novamente internado',
      initialState: 'LIBERTADO (PREVENTIVO arquivado · Ciclo #1 ENCERRADO)',
      searchPerformed: 'BI 009991001LA041',
      locatedFur: `${inm.profile.matricula} (${inm.inmateId})`,
      matchConfidence: pre.matchConfidence || 'EXATA',
      systemDecision: pre.recommendedFlow,
      operationExecuted: 'Restauração da mesma FUR com Ciclo #2 (sem auto-reincidência)',
      reusedData: ['ID da FUR', 'Matrícula LAB-DET-01', 'Filiação', 'Data de Nascimento', 'Ciclo #1'],
      newData: ['Ciclo #2 (PROC-LAB-2026/199)', 'Bairro atualizado com trilha auditável'],
      finalState: `${inm.custodyState} · Ciclos=${inm.admissionCycles?.length} · Reincidência=${inm.judicialRecidivismStatus}`,
      auditEventAction: res.auditEvent?.action || '',
      auditEventDetails: res.auditEvent?.details || '',
      passed:
        res.success &&
        inm.inmateId === 'lab-det-01' &&
        inm.custodyState === 'ATIVO_NA_UNIDADE' &&
        inm.admissionCycles?.length === 2 &&
        inm.judicialRecidivismStatus === 'REINTERNAMENTO_OPERACIONAL_SEM_DECLARACAO'
    });
  }

  // 2. Condenado libertado (LC) ➔ nova captura / revogação
  {
    const pre = lab.runNationalPrecheck(actor, { matricula: 'LAB-CON-01' });
    const res = lab.executeReentryAfterRelease(actor, {
      inmateId: 'lab-con-01',
      provinceId: 'huambo',
      establishmentId: 'penitenciaria-huambo',
      reentryReason: 'REVOGACAO_LIBERDADE_CONDICIONAL',
      processNumber: 'PROC-LAB-2023/201',
      courtName: 'Tribunal do Huambo',
      crimeCategory: 'Roubo em Via Pública',
      revocationOrderNumber: 'DESP-REV-201/26'
    });
    const inm = res.inmate!;
    const procs = lab.getProcessesForInmate(inm.inmateId);
    reports.push({
      scenarioNumber: 2,
      title: 'Condenado libertado (LC) ➔ revogação preservando processo anterior',
      initialState: 'LIBERTADO (LIBERDADE_CONDICIONAL · Processo suspenso)',
      searchPerformed: 'Matrícula LAB-CON-01',
      locatedFur: `${inm.profile.matricula} (${inm.inmateId})`,
      matchConfidence: pre.matchConfidence || 'EXATA',
      systemDecision: pre.recommendedFlow,
      operationExecuted: 'Revogação de Liberdade Condicional sobre o mesmo processo e mesma FUR',
      reusedData: ['Matrícula LAB-CON-01', 'Processo PROC-LAB-2023/201 reativado'],
      newData: ['Despacho DESP-REV-201/26', 'Ciclo #2 REVOGACAO_LIBERDADE_CONDICIONAL'],
      finalState: `${inm.custodyState} · Consolidado=${inm.consolidatedLegalStatus} · Ativos=${inm.activeProcessesCount}`,
      auditEventAction: res.auditEvent?.action || '',
      auditEventDetails: res.auditEvent?.details || '',
      passed:
        res.success &&
        inm.custodyState === 'ATIVO_NA_UNIDADE' &&
        procs[0]?.revocationOrderNumber === 'DESP-REV-201/26' &&
        procs[0]?.isActive === true
    });
  }

  // 3. Foragido capturado noutra província
  {
    const pre = lab.runNationalPrecheck(actor, { matricula: 'LAB-EVD-01' });
    const res = lab.executeRecaptureEvaded(actor, {
      inmateId: 'lab-evd-01',
      provinceId: 'luanda',
      establishmentId: 'comarca-viana',
      captureReportNumber: 'AUTO-RECAP-901/26'
    });
    const inm = res.inmate!;
    reports.push({
      scenarioNumber: 3,
      title: 'Foragido (EVADIDO) capturado noutra província (Benguela ➔ Luanda)',
      initialState: 'EVADIDO (Origem: Benguela · Comarca do Lobito)',
      searchPerformed: 'Matrícula LAB-EVD-01',
      locatedFur: `${inm.profile.matricula} (${inm.inmateId})`,
      matchConfidence: pre.matchConfidence || 'EXATA',
      systemDecision: pre.recommendedFlow,
      operationExecuted: 'Recaptura interprovincial na mesma FUR sem criar nova matrícula',
      reusedData: ['Matrícula LAB-EVD-01', 'Processo condenatório PROC-LAB-2024/301'],
      newData: ['Província atual: Luanda (comarca-viana)', 'Auto AUTO-RECAP-901/26', 'Ciclo #2 RECAPTURA_EVASAO'],
      finalState: `${inm.custodyState} · Província=${inm.provinceId} · Ciclos=${inm.admissionCycles?.length}`,
      auditEventAction: res.auditEvent?.action || '',
      auditEventDetails: res.auditEvent?.details || '',
      passed:
        res.success &&
        inm.provinceId === 'luanda' &&
        inm.custodyState === 'ATIVO_NA_UNIDADE' &&
        inm.admissionCycles?.length === 2
    });
  }

  // 4. Hospitalizado ➔ retorno ao estabelecimento sem novo ciclo
  {
    const beforeCycles = lab.getInmateById('lab-hsp-01')!.admissionCycles!.length;
    const pre = lab.runNationalPrecheck(actor, { matricula: 'LAB-HSP-01' });
    const res = lab.executeTemporaryMovement(actor, {
      inmateId: 'lab-hsp-01',
      movementType: 'RETORNO_HOSPITAL',
      documentNumber: 'ALTA-MED-401/26',
      authorityOrEscort: 'Escolta Sanitária PNAP'
    });
    const inm = res.inmate!;
    reports.push({
      scenarioNumber: 4,
      title: 'Hospitalizado ➔ retorno à unidade (sem criar novo ciclo)',
      initialState: 'HOSPITALIZADO_EXTERNO (Cela CEL-B204 reservada)',
      searchPerformed: 'Matrícula LAB-HSP-01',
      locatedFur: `${inm.profile.matricula} (${inm.inmateId})`,
      matchConfidence: pre.matchConfidence || 'EXATA',
      systemDecision: pre.recommendedFlow,
      operationExecuted: 'Registo de RETORNO_HOSPITAL mantendo o mesmo ciclo ativo',
      reusedData: ['FUR LAB-HSP-01', `Mesmo Ciclo (${beforeCycles})`, 'Cela CEL-B204 reservada'],
      newData: ['Guia de Alta ALTA-MED-401/26', 'Movimento RETORNO_HOSPITAL'],
      finalState: `${inm.custodyState} · Ciclos=${inm.admissionCycles?.length} · Cela=${inm.cellId}`,
      auditEventAction: res.auditEvent?.action || '',
      auditEventDetails: res.auditEvent?.details || '',
      passed:
        res.success &&
        inm.custodyState === 'ATIVO_NA_UNIDADE' &&
        inm.admissionCycles?.length === beforeCycles &&
        inm.cellId === 'CEL-B204'
    });
  }

  // 5. Passe extrapenal ➔ regresso dentro do prazo
  {
    const pre = lab.runNationalPrecheck(actor, { matricula: 'LAB-PAS-01' });
    const res = lab.executePassReturn(actor, {
      inmateId: 'lab-pas-01',
      outcome: 'NO_PRAZO',
      documentNumber: 'PORT-PAS-501/26'
    });
    const inm = res.inmate!;
    reports.push({
      scenarioNumber: 5,
      title: 'Passe extrapenal ➔ regresso dentro do prazo',
      initialState: 'EM_PASSE_EXTRAPENAL (Ciclo SUSPENSO_PASSE · Huíla)',
      searchPerformed: 'Matrícula LAB-PAS-01',
      locatedFur: `${inm.profile.matricula} (${inm.inmateId})`,
      matchConfidence: pre.matchConfidence || 'EXATA',
      systemDecision: pre.recommendedFlow,
      operationExecuted: 'Retorno de Passe Extrapenal NO_PRAZO reativando ciclo suspenso',
      reusedData: ['FUR LAB-PAS-01', 'Cela reservada CEL-PAS-01', 'Ciclo #1 reativado'],
      newData: ['Registo PORT-PAS-501/26', 'Passe marcado RETORNADO_NO_PRAZO'],
      finalState: `${inm.custodyState} · Passe=${inm.activePass?.status}`,
      auditEventAction: res.auditEvent?.action || '',
      auditEventDetails: res.auditEvent?.details || '',
      passed:
        res.success &&
        inm.custodyState === 'ATIVO_NA_UNIDADE' &&
        inm.activePass?.status === 'RETORNADO_NO_PRAZO'
    });
  }

  // 6. Passe extrapenal em atraso ➔ apresentação voluntária
  {
    const pre = lab.runNationalPrecheck(actor, { matricula: 'LAB-PAS-02' });
    const res = lab.executePassReturn(actor, {
      inmateId: 'lab-pas-02',
      outcome: 'APRESENTACAO_VOLUNTARIA',
      documentNumber: 'APRES-VOL-502/26'
    });
    const inm = res.inmate!;
    reports.push({
      scenarioNumber: 6,
      title: 'Passe extrapenal em atraso ➔ apresentação voluntária (distinto de evasão)',
      initialState: 'NAO_RETORNADO_PASSE (Atraso registado · Luanda)',
      searchPerformed: 'Matrícula LAB-PAS-02',
      locatedFur: `${inm.profile.matricula} (${inm.inmateId})`,
      matchConfidence: pre.matchConfidence || 'EXATA',
      systemDecision: pre.recommendedFlow,
      operationExecuted: 'Reintegração por APRESENTACAO_VOLUNTARIA sem rotular como evasão',
      reusedData: ['FUR LAB-PAS-02', 'Cela CEL-PAS-02'],
      newData: ['Termo APRES-VOL-502/26', 'Passe APRESENTADO_VOLUNTARIO'],
      finalState: `${inm.custodyState} · Passe=${inm.activePass?.status}`,
      auditEventAction: res.auditEvent?.action || '',
      auditEventDetails: res.auditEvent?.details || '',
      passed:
        res.success &&
        inm.custodyState === 'ATIVO_NA_UNIDADE' &&
        inm.activePass?.status === 'APRESENTADO_VOLUNTARIO'
    });
  }

  // 7. Passe extrapenal em atraso ➔ captura noutra província
  {
    const pre = lab.runNationalPrecheck(actor, { matricula: 'LAB-PAS-03' });
    const res = lab.executePassReturn(actor, {
      inmateId: 'lab-pas-03',
      outcome: 'CAPTURA',
      documentNumber: 'CAP-PAS-503/26',
      provinceId: 'huambo',
      establishmentId: 'penitenciaria-huambo'
    });
    const inm = res.inmate!;
    reports.push({
      scenarioNumber: 7,
      title: 'Passe extrapenal em atraso ➔ captura noutra província (Malanje ➔ Huambo)',
      initialState: 'NAO_RETORNADO_PASSE (Origem: Malanje)',
      searchPerformed: 'Matrícula LAB-PAS-03',
      locatedFur: `${inm.profile.matricula} (${inm.inmateId})`,
      matchConfidence: pre.matchConfidence || 'EXATA',
      systemDecision: pre.recommendedFlow,
      operationExecuted: 'Captura interprovincial com alocação em Huambo e libertação da origem',
      reusedData: ['FUR LAB-PAS-03', 'Processo PROC-LAB-2024/503'],
      newData: ['Unidade atual: Huambo (penitenciaria-huambo)', 'Mandado CAP-PAS-503/26'],
      finalState: `${inm.custodyState} · Província=${inm.provinceId} · Passe=${inm.activePass?.status}`,
      auditEventAction: res.auditEvent?.action || '',
      auditEventDetails: res.auditEvent?.details || '',
      passed:
        res.success &&
        inm.provinceId === 'huambo' &&
        inm.custodyState === 'ATIVO_NA_UNIDADE' &&
        inm.activePass?.status === 'CAPTURADO'
    });
  }

  // 8. Destacado em atividade produtiva ➔ regresso à unidade
  {
    const beforeCycles = lab.getInmateById('lab-prd-01')!.admissionCycles!.length;
    const pre = lab.runNationalPrecheck(actor, { matricula: 'LAB-PRD-01' });
    const res = lab.executeTemporaryMovement(actor, {
      inmateId: 'lab-prd-01',
      movementType: 'RETORNO_ATIVIDADE_PRODUTIVA',
      documentNumber: 'GUI-RET-PRD-601/26',
      authorityOrEscort: 'Chefe Brigada Produtiva'
    });
    const inm = res.inmate!;
    reports.push({
      scenarioNumber: 8,
      title: 'Destacado em actividade produtiva externa ➔ regresso sem novo ciclo',
      initialState: 'EM_ATIVIDADE_PRODUTIVA_EXTERNA (Benguela · CEL-PRD-01)',
      searchPerformed: 'Matrícula LAB-PRD-01',
      locatedFur: `${inm.profile.matricula} (${inm.inmateId})`,
      matchConfidence: pre.matchConfidence || 'EXATA',
      systemDecision: pre.recommendedFlow,
      operationExecuted: 'Registo de RETORNO_ATIVIDADE_PRODUTIVA preservando ciclo e vaga',
      reusedData: ['FUR LAB-PRD-01', `Mesmo Ciclo (${beforeCycles})`, 'Cela CEL-PRD-01'],
      newData: ['Guia GUI-RET-PRD-601/26', 'Movimento RETORNO_ATIVIDADE_PRODUTIVA'],
      finalState: `${inm.custodyState} · Ciclos=${inm.admissionCycles?.length}`,
      auditEventAction: res.auditEvent?.action || '',
      auditEventDetails: res.auditEvent?.details || '',
      passed:
        res.success &&
        inm.custodyState === 'ATIVO_NA_UNIDADE' &&
        inm.admissionCycles?.length === beforeCycles
    });
  }

  // 9. Transferência em trânsito ➔ confirmação de receção no destino
  {
    const pre = lab.runNationalPrecheck(actor, { matricula: 'LAB-TRF-01' });
    const res = lab.executeTransferReception(actor, {
      inmateId: 'lab-trf-01',
      targetCellId: 'CEL-VIANA-801'
    });
    const inm = res.inmate!;
    reports.push({
      scenarioNumber: 9,
      title: 'Transferência em trânsito ➔ confirmação de receção (Cabinda ➔ Luanda)',
      initialState: 'EM_TRANSITO_TRANSFERENCIA (Origem: Cabinda -> Destino: Luanda)',
      searchPerformed: 'Matrícula LAB-TRF-01',
      locatedFur: `${inm.profile.matricula} (${inm.inmateId})`,
      matchConfidence: pre.matchConfidence || 'EXATA',
      systemDecision: pre.recommendedFlow,
      operationExecuted: 'Etapa 2: Receção física na Comarca de Viana (Luanda)',
      reusedData: ['FUR LAB-TRF-01', 'Processo PROC-LAB-2024/801'],
      newData: ['Localização final: Luanda / comarca-viana', 'Cela CEL-VIANA-801'],
      finalState: `${inm.custodyState} · Província=${inm.provinceId} · Cela=${inm.cellId}`,
      auditEventAction: res.auditEvent?.action || '',
      auditEventDetails: res.auditEvent?.details || '',
      passed:
        res.success &&
        inm.provinceId === 'luanda' &&
        inm.custodyState === 'ATIVO_NA_UNIDADE' &&
        inm.cellId === 'CEL-VIANA-801'
    });
  }

  // 10. Correspondência duvidosa ➔ encaminhamento para validação humana
  {
    const pre = lab.runNationalPrecheck(actor, {
      fullName: 'Sebastiao J Camba',
      fatherName: 'Joaquim Camba',
      dateOfBirth: '1989-07-18'
    });
    const confirmRes = lab.confirmDoubtfulMatch(
      actor,
      pre.inmate!.inmateId,
      'Confirmado por conferência presencial de filiação e sinais particulares',
      '009991099CS046'
    );
    reports.push({
      scenarioNumber: 10,
      title: 'Correspondência duvidosa (sem BI) ➔ bloqueio automático e validação humana',
      initialState: 'FUR LAB-DUV-01 (BI PENDENTE · Nome aproximado)',
      searchPerformed: 'Nome="Sebastiao J Camba" · Pai="Joaquim Camba" · Nasc="1989-07-18"',
      locatedFur: `${pre.inmate!.profile.matricula} (${pre.inmate!.inmateId})`,
      matchConfidence: pre.matchConfidence || 'DUVIDOSA',
      systemDecision: pre.recommendedFlow,
      operationExecuted: 'Fusão automática bloqueada ➔ Confirmação humana com auditoria + atualização BI',
      reusedData: ['FUR LAB-DUV-01 existente'],
      newData: ['BI confirmado 009991099CS046', 'Registo na fieldAuditTrail + AuditLog humano'],
      finalState: `Validação humana=${pre.requiresHumanValidation ? 'EXIGIDA' : 'N/A'} ➔ BI=${confirmRes.inmate?.profile.biNumber}`,
      auditEventAction: confirmRes.auditEvent?.action || '',
      auditEventDetails: confirmRes.auditEvent?.details || '',
      passed:
        pre.found &&
        pre.requiresHumanValidation === true &&
        pre.recommendedFlow === 'HUMAN_REVIEW_DOUBTFUL_MATCH' &&
        confirmRes.success &&
        confirmRes.inmate?.profile.biNumber === '009991099CS046'
    });
  }

  // 11. Óbito confirmado ➔ bloqueio de reinternamento operacional
  {
    const pre = lab.runNationalPrecheck(actor, { biNumber: '009999001LA041' });
    const res = lab.executeReentryAfterRelease(actor, {
      inmateId: 'lab-obt-01',
      provinceId: 'luanda',
      establishmentId: 'comarca-viana',
      reentryReason: 'REINTERNAMENTO_APOS_LIBERTACAO',
      processNumber: 'PROC-BLOQ-999',
      courtName: 'Tribunal de Luanda',
      crimeCategory: 'Teste Bloqueio'
    });
    reports.push({
      scenarioNumber: 11,
      title: 'Óbito confirmado ➔ bloqueio absoluto de reinternamento operacional',
      initialState: 'FALECIDO (isTerminalClosure=true · Certidão CERT-OBT-901/26)',
      searchPerformed: 'BI 009999001LA041',
      locatedFur: `LAB-OBT-01 (lab-obt-01)`,
      matchConfidence: pre.matchConfidence || 'EXATA',
      systemDecision: pre.recommendedFlow,
      operationExecuted: 'Tentativa de reinternamento rejeitada transacionalmente pelo motor',
      reusedData: ['FUR LAB-OBT-01 imutável'],
      newData: ['Evento de bloqueio auditado (zero alterações na custódia)'],
      finalState: `BLOQUEADO (${res.blockedCode}) · Custódia permanece ${lab.getInmateById('lab-obt-01')?.custodyState}`,
      auditEventAction: res.auditEvent?.action || '',
      auditEventDetails: res.auditEvent?.details || '',
      passed:
        !pre.allowOperationalReentry &&
        pre.recommendedFlow === 'BLOCKED_TERMINAL_DECEASED' &&
        !res.success &&
        res.blockedCode === 'DECEASED_TERMINAL_BLOCKED'
    });
  }

  // 12. Múltiplos processos judiciais simultâneos na mesma FUR
  {
    const pre = lab.runNationalPrecheck(actor, { matricula: 'LAB-ACT-10' });
    const beforeCount = lab.getProcessesForInmate('lab-act-10').length;
    const res = lab.addJudicialProcessToFur(actor, {
      inmateId: 'lab-act-10',
      processNumber: 'PROC-LAB-2026/710-D',
      courtName: 'Tribunal do Bié (4ª Secção)',
      crimeCategory: 'Falsificação Documental',
      legalStatus: 'PREVENTIVO'
    });
    const afterProcs = lab.getProcessesForInmate('lab-act-10');
    const inm = res.inmate!;
    reports.push({
      scenarioNumber: 12,
      title: 'Múltiplos processos judiciais simultâneos na mesma FUR',
      initialState: `ATIVO_NA_UNIDADE (${beforeCount} processos vinculados à FUR LAB-ACT-10)`,
      searchPerformed: 'Matrícula LAB-ACT-10',
      locatedFur: `${inm.profile.matricula} (${inm.inmateId})`,
      matchConfidence: pre.matchConfidence || 'EXATA',
      systemDecision: pre.recommendedFlow,
      operationExecuted: 'Vinculação do 4º processo (PROC-LAB-2026/710-D) à mesma FUR sem duplicar ficha',
      reusedData: ['FUR LAB-ACT-10', 'Processos 710-A, 710-B e 710-C preservados'],
      newData: ['Processo PROC-LAB-2026/710-D (PREVENTIVO)', `Ativos=${inm.activeProcessesCount}`],
      finalState: `Mesma FUR · Total processos=${afterProcs.length} · Ativos=${inm.activeProcessesCount} · Consolidado=${inm.consolidatedLegalStatus}`,
      auditEventAction: res.auditEvent?.action || '',
      auditEventDetails: res.auditEvent?.details || '',
      passed:
        res.success &&
        afterProcs.length === beforeCount + 1 &&
        inm.activeProcessesCount === 3 &&
        inm.consolidatedLegalStatus === 'CONDENADO'
    });
  }

  const finalCount = lab.getAllInmates().length;
  return {
    reports,
    totalFursInitial: initialCount,
    totalFursFinal: finalCount,
    allPassed: reports.every((r) => r.passed) && finalCount === initialCount
  };
}
