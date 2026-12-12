import type {
  AdmissionRecord,
  AtendimentoClinico,
  ExternalConductionRecord,
  HealthOperationalCounters,
  HealthRecord,
  HealthWorkspaceInmateSummary,
  Inmate,
  IsolationHealthTask,
  PlanoIndividualReabilitacao,
  PnapUser,
  Prescricao,
  PriorityClinicalFollowUp,
  PriorityFollowUpCategory,
  PriorityFollowUpLevel,
  PriorityFollowUpStatus,
  ProvinceId,
  RegistoTrabalhoOficina,
  SanitaryInspectionChecklist,
  SanitaryInspectionRecord,
  SolicitacaoSaidaMedica,
  TriagemEntradaSaude,
  WorkFitnessConclusion,
  WorkFitnessQueueItem
} from '../types/pnap';
import { detectClinicalConfidentialityViolation } from './clinicalConfidentiality';
import { isPhysicalLocationInUserScope, resolveScopeEnvelope } from './scopePolicy';

export const CLINICAL_ALLOWED_ROLE = 'HEALTH_SPECIALIST' as const;

export const TIPO_ATENDIMENTO_LABELS: Record<AtendimentoClinico['tipoAtendimento'], string> = {
  CONSULTA_ROTINA: 'Consulta de Rotina',
  URGENCIA: 'Urgência Clínica',
  ENFERMARIA: 'Baixa / Enfermaria',
  ACOMPANHAMENTO_CRONICO: 'Acompanhamento Crónico',
  ALTA_ENFERMARIA: 'Alta de Enfermaria'
};

export const FARMACIA_ESTADO_LABELS: Record<Prescricao['farmaciaEstado'], string> = {
  PRESCRITA: 'Prescrita (Aguarda Farmácia)',
  DISPENSADA_PARCIAL: 'Dispensada Parcialmente',
  DISPENSADA_TOTAL: 'Dispensada Totalmente',
  SUSPENSA: 'Suspensa'
};

export const SAIDA_MEDICA_ESTADO_LABELS: Record<SolicitacaoSaidaMedica['estado'], string> = {
  PENDENTE_ESCOLTA: 'Pendente de Escolta',
  EM_CONDUCAO: 'Em Condução / Consulta',
  INTERNADO_HOSPITAL: 'Internado Hospital Externo',
  CONCLUIDA: 'Concluída',
  CANCELADA: 'Cancelada'
};

export const WORK_FITNESS_CONCLUSION_LABELS: Record<WorkFitnessConclusion | 'PENDENTE', string> = {
  PENDENTE: 'Avaliação Pendente',
  APTO: 'Apto para Trabalho',
  APTO_COM_RESTRICOES: 'Apto com Restrições Funcionais',
  INAPTO_TEMPORARIO: 'Inapto Temporário'
};

export const PRIORITY_FOLLOWUP_CATEGORY_LABELS: Record<PriorityFollowUpCategory, string> = {
  GRAVIDA: 'Grávida',
  PUERPERA: 'Puérpera',
  LACTANTE: 'Lactante',
  PSIQUIATRICO: 'Acompanhamento Psiquiátrico (Sem Internamento Externo)',
  MENOR_JOVEM_ADULTO: 'Menor / Jovem Adulto',
  OUTRA_VULNERABILIDADE: 'Outra Vulnerabilidade Clínica'
};

export const PRIORITY_FOLLOWUP_LEVEL_LABELS: Record<PriorityFollowUpLevel, string> = {
  MEDIA: 'Média',
  ALTA: 'Alta',
  CRITICA: 'Crítica'
};

export const PRIORITY_FOLLOWUP_STATUS_LABELS: Record<PriorityFollowUpStatus, string> = {
  ATIVO: 'Ativo',
  SUSPENSO: 'Suspenso',
  ENCERRADO: 'Encerrado'
};

export const SANITARY_CHECKLIST_ITEMS: Array<{
  key: keyof SanitaryInspectionChecklist;
  label: string;
  legalRef: string;
}> = [
  { key: 'alimentacao', label: 'Alimentação & Água Potável', legalRef: 'Art. 57.º n.º 2 a) Lei 8/08' },
  { key: 'higieneGeralPessoal', label: 'Higiene Geral e Pessoal', legalRef: 'Art. 57.º n.º 2 b) Lei 8/08' },
  { key: 'instalacoesSanitarias', label: 'Instalações Sanitárias', legalRef: 'Art. 57.º n.º 2 c) Lei 8/08' },
  { key: 'iluminacaoVentilacao', label: 'Iluminação e Ventilação', legalRef: 'Art. 57.º n.º 2 d) Lei 8/08' },
  { key: 'educacaoFisica', label: 'Educação Física e Recreio', legalRef: 'Art. 57.º n.º 2 e) Lei 8/08' }
];

export function isClinicalHealthRole(user: PnapUser | null | undefined): boolean {
  return user?.assignments.role === CLINICAL_ALLOWED_ROLE;
}

export function canUserScopeHealthRecord(
  user: PnapUser,
  provinceId: ProvinceId,
  establishmentId: string,
  requestedProvinceId?: ProvinceId,
  subUnit?: { pavilionId?: string; blockId?: string; cellId?: string }
): boolean {
  const role = user.assignments.role;
  const isGlobal =
    role === 'CENTRAL_ADMIN' ||
    (role === 'AUDITOR_INSPECTOR' && user.assignments.assignedProvinceId === 'all');

  if (isGlobal) {
    return !requestedProvinceId || provinceId === requestedProvinceId;
  }
  if (provinceId !== user.assignments.assignedProvinceId) {
    return false;
  }
  if (
    role !== 'PROVINCIAL_COMMAND' &&
    role !== 'AUDITOR_INSPECTOR' &&
    user.assignments.assignedEstablishmentId
  ) {
    if (establishmentId !== user.assignments.assignedEstablishmentId) {
      return false;
    }
  }
  if (subUnit) {
    return isPhysicalLocationInUserScope(user, {
      provinceId,
      establishmentId,
      ...subUnit
    });
  }
  return true;
}

export function buildAutoTriagemEntrada72h(params: {
  inmate: Inmate;
  admission: AdmissionRecord;
  nowIso?: string;
}): TriagemEntradaSaude {
  const { inmate, admission } = params;
  const nowIso = params.nowIso || admission.timestamp || new Date().toISOString();
  const baseMs = Date.parse(nowIso);
  const due72hIso =
    admission.medicalTriage72h?.dueAt ||
    new Date((Number.isFinite(baseMs) ? baseMs : Date.now()) + 72 * 3600000).toISOString();

  const hasInjuries = Boolean(admission.integrityCheck?.hasVisibleInjuries);
  const infectious = Boolean(inmate.healthAlerts?.infectiousRisk);

  return {
    id: `tri-${admission.admissionId}`,
    furId: inmate.inmateId,
    admissionId: admission.admissionId,
    matricula: inmate.profile.matricula,
    inmateName: inmate.profile.fullName,
    provinceId: inmate.provinceId,
    estabelecimentoId: inmate.establishmentId,
    status:
      admission.medicalTriage72h?.status === 'CONCLUIDO' ||
      admission.medicalTriage72h?.status === 'RESTRICAO_CLINICA'
        ? 'CONCLUIDA'
        : 'PENDENTE',
    geradaEm: nowIso,
    prazo72hAt: due72hIso,
    urgenteEntrada: Boolean(
      admission.medicalTriage72h?.immediateRequired || hasInjuries || infectious
    ),
    sinaisVitais: {},
    lesoesEntrada: {
      possuiLesoes: hasInjuries,
      ...(admission.integrityCheck?.medicalOriginCertificateNumber
        ? { autoClinicoRef: admission.integrityCheck.medicalOriginCertificateNumber }
        : {})
    },
    doencasCronicas: [],
    doencasTransmissiveis: [],
    alertaContagio: infectious,
    ...(inmate.admission?.gestanteMes !== undefined
      ? { gestanteMes: inmate.admission.gestanteMes }
      : {}),
    ...(inmate.healthAlerts?.restricaoCela
      ? { restricaoCela: inmate.healthAlerts.restricaoCela }
      : {}),
    riscoSuicidio: Boolean(inmate.healthAlerts?.suicideRisk),
    mobilidadeReduzida: Boolean(inmate.healthAlerts?.mobilityRestricted),
    updatedAt: nowIso
  };
}

/**
 * Aplica flags operacionais de Saúde na raiz da FUR sem expor diagnósticos,
 * ativando imediatamente as travas de cela da Movimentação Interna:
 * - alertaContagio == true -> ENFERMARIA / Isolamento Sanitário obrigatório (Regra 7)
 * - gestanteMes >= 8 -> Pavilhão MATERNO_INFANTIL obrigatório (Regra 6)
 */
export function applyOperationalHealthFlagsToInmate(
  inmate: Inmate,
  flags: {
    alertaContagio?: boolean;
    gestanteMes?: number;
    restricaoCela?: string;
    riscoSuicidio?: boolean;
    mobilidadeReduzida?: boolean;
    allergyFlags?: string[];
    dietFlags?: string[];
    triageOutcome?: HealthRecord['triageOutcome'];
    hospitalExternoAtivo?: boolean;
    screeningCompleted?: boolean;
  },
  nowIso: string
): Inmate {
  const prevAlerts = inmate.healthAlerts || {
    hasActiveAlerts: false,
    infectiousRisk: false,
    suicideRisk: false,
    mobilityRestricted: false,
    allergyFlags: [],
    dietFlags: []
  };

  const nextContagion =
    flags.alertaContagio !== undefined ? Boolean(flags.alertaContagio) : prevAlerts.infectiousRisk;
  const nextSuicide =
    flags.riscoSuicidio !== undefined ? Boolean(flags.riscoSuicidio) : prevAlerts.suicideRisk;
  const nextMobility =
    flags.mobilidadeReduzida !== undefined
      ? Boolean(flags.mobilidadeReduzida)
      : prevAlerts.mobilityRestricted;

  const normalizedGestanteMes =
    inmate.profile.gender === 'F' &&
    flags.gestanteMes !== undefined &&
    Number.isFinite(Number(flags.gestanteMes)) &&
    Number(flags.gestanteMes) > 0
      ? Math.min(10, Math.max(1, Math.round(Number(flags.gestanteMes))))
      : flags.gestanteMes === 0
      ? undefined
      : inmate.admission?.gestanteMes;

  const cleanRestricaoCela =
    flags.restricaoCela !== undefined
      ? flags.restricaoCela.trim() || undefined
      : prevAlerts.restricaoCela;

  const nextAllergies = flags.allergyFlags ? flags.allergyFlags : prevAlerts.allergyFlags;
  const nextDiets = flags.dietFlags ? flags.dietFlags : prevAlerts.dietFlags;
  const specialRecommended =
    nextContagion ||
    (normalizedGestanteMes !== undefined && normalizedGestanteMes >= 8) ||
    flags.triageOutcome === 'ISOLAMENTO_SANITARIO' ||
    flags.triageOutcome === 'ENFERMARIA' ||
    Boolean(cleanRestricaoCela);

  const nextHospitalExterno =
    flags.hospitalExternoAtivo !== undefined
      ? flags.hospitalExternoAtivo
      : flags.triageOutcome === 'HOSPITAL_EXTERNO'
      ? true
      : prevAlerts.hospitalExternoAtivo;

  const hasActive = Boolean(
    nextContagion ||
      nextSuicide ||
      nextMobility ||
      specialRecommended ||
      nextHospitalExterno ||
      nextAllergies.length > 0 ||
      nextDiets.length > 0
  );

  const nextAdmission = {
    ...inmate.admission,
    ...(normalizedGestanteMes !== undefined
      ? { gestanteMes: normalizedGestanteMes }
      : flags.gestanteMes === 0
      ? {}
      : {}),
    ...(flags.triageOutcome
      ? {
          medicoSaudeAvaliado: true,
          enfermariaRecommended:
            nextContagion || flags.triageOutcome === 'ENFERMARIA' || flags.triageOutcome === 'ISOLAMENTO_SANITARIO'
        }
      : {})
  };
  if (flags.gestanteMes === 0) {
    delete nextAdmission.gestanteMes;
  }

  return {
    ...inmate,
    admission: nextAdmission,
    healthAlerts: {
      ...prevAlerts,
      hasActiveAlerts: hasActive,
      infectiousRisk: nextContagion,
      suicideRisk: nextSuicide,
      mobilityRestricted: nextMobility,
      allergyFlags: nextAllergies,
      dietFlags: nextDiets,
      specialUnitRecommended: specialRecommended,
      ...(normalizedGestanteMes !== undefined ? { gestanteMes: normalizedGestanteMes } : {}),
      ...(cleanRestricaoCela ? { restricaoCela: cleanRestricaoCela } : {}),
      ...(nextHospitalExterno !== undefined ? { hospitalExternoAtivo: nextHospitalExterno } : {}),
      ...(flags.screeningCompleted ? { initialScreeningStatus: 'AVALIADO_SAUDE' } : {}),
      lastTriagedAt: nowIso.slice(0, 10)
    }
  };
}

/**
 * Calcula estritamente os 4 contadores operacionais permitidos para perfis não-clínicos.
 * Não retorna nomes, diagnósticos, CID, prescrições ou qualquer texto clínico.
 */
export function computeHealthOperationalCounters(params: {
  user: PnapUser;
  requestedProvinceId?: ProvinceId;
  inmates: Inmate[];
  triages: TriagemEntradaSaude[];
  admissions?: AdmissionRecord[];
  isolationTasks: IsolationHealthTask[];
  conductions: ExternalConductionRecord[];
  exitRequests: SolicitacaoSaidaMedica[];
  atendimentos?: AtendimentoClinico[];
  nowIso?: string;
}): HealthOperationalCounters {
  const { user, requestedProvinceId, inmates, triages, admissions, isolationTasks, conductions, exitRequests } = params;
  const nowIso = params.nowIso || new Date().toISOString();
  const todayIso = nowIso.slice(0, 10);
  const env = resolveScopeEnvelope(user);

  const subScopedInmates = inmates.filter((inm) =>
    canUserScopeHealthRecord(user, inm.provinceId, inm.establishmentId, requestedProvinceId, {
      pavilionId: inm.pavilionId,
      blockId: inm.blockId,
      cellId: inm.cellId
    })
  );
  const subScopedInmateIds = new Set(subScopedInmates.map((i) => i.inmateId));

  const scopedInmates = subScopedInmates.filter(
    (inm) =>
      inm.currentStatus !== 'LIBERTADO' &&
      inm.currentStatus !== 'FALECIDO' &&
      inm.custodyState !== 'LIBERTADO' &&
      inm.custodyState !== 'FALECIDO'
  );
  const activeInmateIds = new Set(scopedInmates.map((i) => i.inmateId));

  const matchesSubUnit = (furId?: string) =>
    !env.hasSubEstablishmentConfinement || (Boolean(furId) && subScopedInmateIds.has(furId!));

  // 1. Triagens 72h Pendentes (deduplica TriagemEntradaSaude + AdmissionRecord)
  const pendingAdmIds = new Set<string>();
  triages.forEach((tri) => {
    if (
      tri.status !== 'CONCLUIDA' &&
      canUserScopeHealthRecord(user, tri.provinceId, tri.estabelecimentoId, requestedProvinceId) &&
      matchesSubUnit(tri.furId)
    ) {
      pendingAdmIds.add(tri.admissionId || tri.id);
    }
  });
  (admissions || []).forEach((adm) => {
    if (
      adm.medicalTriage72h?.status === 'PENDENTE' &&
      activeInmateIds.has(adm.inmateId) &&
      canUserScopeHealthRecord(user, adm.provinceId, adm.establishmentId, requestedProvinceId)
    ) {
      const matchingDone = triages.some(
        (t) => t.admissionId === adm.admissionId && t.status === 'CONCLUIDA'
      );
      if (!matchingDone) {
        pendingAdmIds.add(adm.admissionId);
      }
    }
  });

  // 2. Visitas Isolamento Pendentes (até hoje inclusive ou pendentes em aberto)
  const pendingIsoTasks = isolationTasks.filter(
    (t) =>
      t.status === 'PENDENTE' &&
      t.dataPrevista <= todayIso &&
      canUserScopeHealthRecord(user, t.provinceId, t.estabelecimentoId, requestedProvinceId) &&
      matchesSubUnit(t.furId)
  );

  // 3. Internados Hospital Externo (condução em INTERNADO_HOSPITAL ou solicitação neste estado)
  const hospitalInmateIds = new Set<string>();
  conductions.forEach((c) => {
    if (
      c.status === 'INTERNADO_HOSPITAL' &&
      canUserScopeHealthRecord(user, c.provinceId, c.establishmentId, requestedProvinceId)
    ) {
      (c.furIds?.length ? c.furIds : [c.furId]).forEach((fid) => {
        if (matchesSubUnit(fid)) hospitalInmateIds.add(fid);
      });
    }
  });
  exitRequests.forEach((req) => {
    if (
      req.estado === 'INTERNADO_HOSPITAL' &&
      canUserScopeHealthRecord(user, req.provinceId, req.estabelecimentoId, requestedProvinceId) &&
      matchesSubUnit(req.furId)
    ) {
      hospitalInmateIds.add(req.furId);
    }
  });

  // 4. Alertas Isolamento Sanitário (contágio ativo)
  const alertsIsolationIds = new Set<string>();
  scopedInmates.forEach((inm) => {
    if (inm.healthAlerts?.infectiousRisk) {
      alertsIsolationIds.add(inm.inmateId);
    }
  });

  return {
    triagens72hPendentes: pendingAdmIds.size,
    visitasIsolamentoPendentes: pendingIsoTasks.length,
    internadosHospitalExterno: hospitalInmateIds.size,
    alertasIsolamentoSanitario: alertsIsolationIds.size
  };
}

export function sanitizeHealthCountersResponse(
  counters: HealthOperationalCounters
): HealthOperationalCounters {
  return {
    triagens72hPendentes: Math.max(0, Number(counters.triagens72hPendentes) || 0),
    visitasIsolamentoPendentes: Math.max(0, Number(counters.visitasIsolamentoPendentes) || 0),
    internadosHospitalExterno: Math.max(0, Number(counters.internadosHospitalExterno) || 0),
    alertasIsolamentoSanitario: Math.max(0, Number(counters.alertasIsolamentoSanitario) || 0)
  };
}

export function computeTriagemSlaHoursLeft(
  prazo72hAt: string,
  nowIso?: string
): { hoursLeft: number; overdue: boolean } {
  const dueMs = Date.parse(prazo72hAt);
  const nowMs = nowIso ? Date.parse(nowIso) : Date.now();
  if (!Number.isFinite(dueMs) || !Number.isFinite(nowMs)) {
    return { hoursLeft: 72, overdue: false };
  }
  const diffHours = Math.round((dueMs - nowMs) / 3600000);
  return { hoursLeft: diffHours, overdue: diffHours < 0 };
}

export function validateTriagemEntradaPayload(input: {
  sinaisVitais?: TriagemEntradaSaude['sinaisVitais'];
  lesoesEntrada?: TriagemEntradaSaude['lesoesEntrada'];
  gestanteMes?: number;
  inmateGender?: 'M' | 'F';
}): { valid: boolean; message?: string } {
  const hasVital =
    Boolean(input.sinaisVitais?.pressaoArterial?.trim()) ||
    Boolean(input.sinaisVitais?.temperaturaC?.trim()) ||
    Boolean(input.sinaisVitais?.frequenciaCardiaca?.trim()) ||
    Boolean(input.sinaisVitais?.resumo?.trim());
  if (!hasVital) {
    return {
      valid: false,
      message: 'Art. 14.º NEP: registe pelo menos os sinais vitais (TA, Temp., FC ou resumo) na triagem.'
    };
  }
  if (input.lesoesEntrada?.possuiLesoes && !input.lesoesEntrada.descricao?.trim()) {
    return {
      valid: false,
      message: 'Existindo lesões à entrada, descreva o quadro clínico e ref. do auto clínico/fotográfico.'
    };
  }
  if (input.gestanteMes !== undefined && input.gestanteMes > 0 && input.inmateGender === 'M') {
    return {
      valid: false,
      message: 'Sinalizador de gestação aplicável apenas a reclusas do sexo feminino.'
    };
  }
  return { valid: true };
}

export function syncSolicitacaoSaidaWithConductionStatus(
  solicitacao: SolicitacaoSaidaMedica,
  conductionStatus: ExternalConductionRecord['status'],
  nowIso: string
): SolicitacaoSaidaMedica {
  let nextEstado = solicitacao.estado;
  if (conductionStatus === 'RASCUNHO' || conductionStatus === 'AUTORIZADA') {
    nextEstado = 'PENDENTE_ESCOLTA';
  } else if (conductionStatus === 'EM_CONDUCAO') {
    nextEstado = 'EM_CONDUCAO';
  } else if (conductionStatus === 'INTERNADO_HOSPITAL') {
    nextEstado = 'INTERNADO_HOSPITAL';
  } else if (conductionStatus === 'CONCLUIDA') {
    nextEstado = 'CONCLUIDA';
  } else if (conductionStatus === 'CANCELADA') {
    nextEstado = 'CANCELADA';
  }
  return {
    ...solicitacao,
    estado: nextEstado,
    updatedAt: nowIso
  };
}

const OBSTETRIC_CONFIDENTIAL_PATTERN =
  /\b(gravidez|gr[aá]vid[oa]|gesta[çc][aã]o|gestacional|gestante|pr[eé]-?natal|pu[eé]rper[oa]|puerp[eé]rio|p[oó]s-?parto|lactante|amamenta[çc][aã]o|parto|cesariana|obst[eé]tric[oa])\b/i;

export function validateWorkFitnessPayload(input: {
  evaluatedAt?: string;
  nextReviewAt?: string;
  conclusion?: WorkFitnessConclusion;
  functionalRestrictions?: string;
  pregnancyPuerperiumProtection?: boolean;
  inmateGender?: 'M' | 'F';
}): { valid: boolean; message?: string } {
  const validConclusions: WorkFitnessConclusion[] = [
    'APTO',
    'INAPTO_TEMPORARIO',
    'APTO_COM_RESTRICOES'
  ];
  if (!input.conclusion || !validConclusions.includes(input.conclusion)) {
    return { valid: false, message: 'Conclusão médica de aptidão inválida.' };
  }
  const evalDate = String(input.evaluatedAt || '').trim().slice(0, 10);
  const nextDate = String(input.nextReviewAt || '').trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(evalDate) || !/^\d{4}-\d{2}-\d{2}$/.test(nextDate)) {
    return {
      valid: false,
      message: 'Datas de avaliação e próxima revisão (definida pelo médico) são obrigatórias.'
    };
  }
  if (nextDate < evalDate) {
    return {
      valid: false,
      message: 'A data da próxima revisão não pode ser anterior à data da avaliação.'
    };
  }
  if (input.pregnancyPuerperiumProtection && input.inmateGender === 'M') {
    return {
      valid: false,
      message: 'Proteção legal gravidez/puerpério aplicável apenas ao sexo feminino.'
    };
  }
  if (input.pregnancyPuerperiumProtection && input.conclusion === 'APTO') {
    return {
      valid: false,
      message:
        'Art. 60.º n.º 1-3 Lei 8/08: em proteção de gravidez/puerpério, registe INAPTO_TEMPORARIO ou APTO_COM_RESTRICOES com restrições funcionais adequadas.'
    };
  }
  const restrictions = String(input.functionalRestrictions || '').trim();
  if (input.conclusion === 'APTO_COM_RESTRICOES' && !restrictions) {
    return {
      valid: false,
      message: 'Informe as restrições funcionais não-clínicas (ex: trabalho leve, sem carga) quando APTO_COM_RESTRICOES.'
    };
  }
  if (restrictions) {
    const dlp = detectClinicalConfidentialityViolation([restrictions]);
    if (dlp.violated || OBSTETRIC_CONFIDENTIAL_PATTERN.test(restrictions)) {
      return {
        valid: false,
        message:
          'Sigilo Clínico: o campo de restrições funcionais (partilhado com Reabilitação) não pode conter diagnósticos, gravidez, notas psiquiátricas ou medicação — descreva apenas a limitação laboral operacional.'
      };
    }
  }
  return { valid: true };
}

export function computeWorkFitnessQueue(params: {
  inmates: Array<Inmate | HealthWorkspaceInmateSummary>;
  works: RegistoTrabalhoOficina[];
  plans?: PlanoIndividualReabilitacao[];
  nowIso?: string;
}): { items: WorkFitnessQueueItem[]; pendingOrOverdueCount: number } {
  const todayIso = (params.nowIso || new Date().toISOString()).slice(0, 10);
  const todayMs = Date.parse(`${todayIso}T00:00:00Z`);

  const activeWorksByFur = new Map<string, RegistoTrabalhoOficina>();
  for (const w of params.works) {
    if (w.estado === 'ATIVO' && !activeWorksByFur.has(w.furId)) {
      activeWorksByFur.set(w.furId, w);
    }
  }

  const activePlanByFur = new Map<string, PlanoIndividualReabilitacao>();
  for (const p of params.plans || []) {
    if ((p.estado === 'ATIVO' || p.estado === 'REVISAO') && p.trabalho?.trim() && !activePlanByFur.has(p.furId)) {
      activePlanByFur.set(p.furId, p);
    }
  }

  const items: WorkFitnessQueueItem[] = [];
  for (const inm of params.inmates) {
    const isClosed =
      inm.currentStatus === 'LIBERTADO' ||
      inm.currentStatus === 'FALECIDO' ||
      inm.custodyState === 'LIBERTADO' ||
      inm.custodyState === 'FALECIDO';
    if (isClosed) continue;

    const fullName = 'profile' in inm ? inm.profile.fullName : inm.fullName;
    const matricula = 'profile' in inm ? inm.profile.matricula : inm.matricula;
    const jobAssignment = 'rehabilitation' in inm ? inm.rehabilitation.jobAssignment : inm.jobAssignment;

    const work = activeWorksByFur.get(inm.inmateId);
    const plan = activePlanByFur.get(inm.inmateId);
    const hasNormalizedJob =
      Boolean(jobAssignment?.trim()) &&
      !['sem atribuição', 'nenhum', 'n/d', '—', '-'].includes(jobAssignment!.trim().toLowerCase());

    if (!work && !hasNormalizedJob && !plan) {
      continue;
    }

    const wf = inm.healthAlerts?.workFitness;
    const currentConclusion = wf?.status || 'PENDENTE';
    const nextReview = wf?.nextReviewAt?.slice(0, 10);

    let queueReason: WorkFitnessQueueItem['queueReason'] = 'EM_DIA';
    let overdueDays: number | undefined;
    if (!wf || currentConclusion === 'PENDENTE' || !wf.evaluatedAt) {
      queueReason = 'AVALIACAO_PENDENTE';
    } else if (nextReview && nextReview < todayIso) {
      queueReason = 'REVISAO_VENCIDA';
      const nextMs = Date.parse(`${nextReview}T00:00:00Z`);
      if (Number.isFinite(nextMs) && Number.isFinite(todayMs)) {
        overdueDays = Math.max(1, Math.round((todayMs - nextMs) / 86_400_000));
      }
    } else if (currentConclusion === 'INAPTO_TEMPORARIO') {
      queueReason = 'INAPTO_TEMPORARIO';
    }

    items.push({
      furId: inm.inmateId,
      matricula,
      inmateName: fullName,
      provinceId: inm.provinceId,
      establishmentId: inm.establishmentId,
      workActivity: work?.atividade || jobAssignment?.trim() || plan?.trabalho || 'Trabalho Prisional',
      workEntity: work?.entidade,
      workState: work ? 'ATIVO' : 'DESTINADO_PLANO',
      currentConclusion,
      functionalRestrictions: wf?.functionalRestrictions,
      evaluatedAt: wf?.evaluatedAt,
      nextReviewAt: wf?.nextReviewAt,
      queueReason,
      ...(overdueDays !== undefined ? { overdueDays } : {})
    });
  }

  const rank: Record<WorkFitnessQueueItem['queueReason'], number> = {
    REVISAO_VENCIDA: 0,
    AVALIACAO_PENDENTE: 1,
    INAPTO_TEMPORARIO: 2,
    EM_DIA: 3
  };
  items.sort((a, b) => rank[a.queueReason] - rank[b.queueReason] || a.inmateName.localeCompare(b.inmateName));

  const pendingOrOverdueCount = items.filter(
    (i) => i.queueReason === 'AVALIACAO_PENDENTE' || i.queueReason === 'REVISAO_VENCIDA'
  ).length;

  return { items, pendingOrOverdueCount };
}

export function validatePriorityFollowUpPayload(input: {
  category?: PriorityFollowUpCategory;
  priority?: PriorityFollowUpLevel;
  nextEvaluationAt?: string;
  status?: PriorityFollowUpStatus;
  inmateGender?: 'M' | 'F';
}): { valid: boolean; message?: string } {
  const validCategories: PriorityFollowUpCategory[] = [
    'GRAVIDA',
    'PUERPERA',
    'LACTANTE',
    'PSIQUIATRICO',
    'MENOR_JOVEM_ADULTO',
    'OUTRA_VULNERABILIDADE'
  ];
  if (!input.category || !validCategories.includes(input.category)) {
    return { valid: false, message: 'Grupo prioritário inválido.' };
  }
  if (
    (input.category === 'GRAVIDA' || input.category === 'PUERPERA' || input.category === 'LACTANTE') &&
    input.inmateGender === 'M'
  ) {
    return { valid: false, message: 'Grupo materno aplicável apenas a reclusas do sexo feminino.' };
  }
  const nextDate = String(input.nextEvaluationAt || '').trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(nextDate)) {
    return { valid: false, message: 'Data da próxima avaliação (periodicidade definida pelo médico) é obrigatória.' };
  }
  return { valid: true };
}

export function validateSanitaryInspectionPayload(input: {
  inspectedAt?: string;
  unitOrLocation?: string;
  checklist?: SanitaryInspectionChecklist;
  constatacoes?: string;
  recomendacoesDiretor?: string;
  medidasCorretivas?: string;
  prazoCumprimento?: string;
}): { valid: boolean; message?: string } {
  if (!input.inspectedAt?.trim() || !input.unitOrLocation?.trim()) {
    return { valid: false, message: 'Data/hora e unidade/local inspecionado são obrigatórios.' };
  }
  if (!input.constatacoes?.trim() || !input.recomendacoesDiretor?.trim() || !input.medidasCorretivas?.trim()) {
    return {
      valid: false,
      message: 'Art. 57.º/2 Lei 8/08: constatações, recomendações ao Diretor e medidas corretivas são obrigatórias.'
    };
  }
  const prazo = String(input.prazoCumprimento || '').trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(prazo)) {
    return { valid: false, message: 'Prazo de cumprimento (YYYY-MM-DD) é obrigatório.' };
  }
  if (!input.checklist) {
    return { valid: false, message: 'Checklist sanitário completo é obrigatório.' };
  }
  for (const item of SANITARY_CHECKLIST_ITEMS) {
    const entry = input.checklist[item.key];
    if (!entry || !['CONFORME', 'PARCIAL', 'NAO_CONFORME'].includes(entry.status)) {
      return { valid: false, message: `Checklist incompleto no item "${item.label}".` };
    }
  }
  return { valid: true };
}

export function sanitizeSanitaryInspectionsList(
  list: SanitaryInspectionRecord[] | undefined
): SanitaryInspectionRecord[] {
  return (Array.isArray(list) ? list : [])
    .slice()
    .sort((a, b) => (b.inspectedAt || '').localeCompare(a.inspectedAt || ''));
}

