import type {
  AdmissionRecord,
  AtendimentoClinico,
  ExternalConductionRecord,
  HealthOperationalCounters,
  HealthRecord,
  Inmate,
  IsolationHealthTask,
  PnapUser,
  Prescricao,
  ProvinceId,
  SolicitacaoSaidaMedica,
  TriagemEntradaSaude
} from '../types/pnap';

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

export function isClinicalHealthRole(user: PnapUser | null | undefined): boolean {
  return user?.assignments.role === CLINICAL_ALLOWED_ROLE;
}

export function canUserScopeHealthRecord(
  user: PnapUser,
  provinceId: ProvinceId,
  establishmentId: string,
  requestedProvinceId?: ProvinceId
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
    return establishmentId === user.assignments.assignedEstablishmentId;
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

  const scopedInmates = inmates.filter(
    (inm) =>
      inm.currentStatus !== 'LIBERTADO' &&
      inm.currentStatus !== 'FALECIDO' &&
      inm.custodyState !== 'LIBERTADO' &&
      inm.custodyState !== 'FALECIDO' &&
      canUserScopeHealthRecord(user, inm.provinceId, inm.establishmentId, requestedProvinceId)
  );
  const activeInmateIds = new Set(scopedInmates.map((i) => i.inmateId));

  // 1. Triagens 72h Pendentes (deduplica TriagemEntradaSaude + AdmissionRecord)
  const pendingAdmIds = new Set<string>();
  triages.forEach((tri) => {
    if (
      tri.status !== 'CONCLUIDA' &&
      canUserScopeHealthRecord(user, tri.provinceId, tri.estabelecimentoId, requestedProvinceId)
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
      canUserScopeHealthRecord(user, t.provinceId, t.estabelecimentoId, requestedProvinceId)
  );

  // 3. Internados Hospital Externo (condução em INTERNADO_HOSPITAL ou solicitação neste estado)
  const hospitalInmateIds = new Set<string>();
  conductions.forEach((c) => {
    if (
      c.status === 'INTERNADO_HOSPITAL' &&
      canUserScopeHealthRecord(user, c.provinceId, c.establishmentId, requestedProvinceId)
    ) {
      (c.furIds?.length ? c.furIds : [c.furId]).forEach((fid) => hospitalInmateIds.add(fid));
    }
  });
  exitRequests.forEach((req) => {
    if (
      req.estado === 'INTERNADO_HOSPITAL' &&
      canUserScopeHealthRecord(user, req.provinceId, req.estabelecimentoId, requestedProvinceId)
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
