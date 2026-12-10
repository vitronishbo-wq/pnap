import type {
  EstablishmentProfile,
  ExitLicenseRequestData,
  ExitLicenseType,
  ExitLicenseUrgencyKinship,
  ExitLicenseWorkflowStatus,
  ExtrapenalPassInfo,
  Inmate,
  JudicialProcess,
  LegalStatus,
  PnapUser,
  ProvinceId,
  UserRole
} from '../types/pnap';
import {
  computeSentenceLiquidation,
  computeUniqueDetractionForProcesses,
  computeUniqueEscapeDaysForProcesses
} from './penalDeadlinesEngine';

export const MAX_ORDINARY_HOURS = 48;
export const MAX_ORDINARY_ANNUAL_COUNT = 5;
export const MIN_PROLONGED_DAYS = 20;
export const MAX_PROLONGED_DAYS = 60;
export const MAX_PROLONGED_ANNUAL_DAYS = 60;
export const MAX_EXTRAORDINARY_HOURS = 12;

export const EXIT_LICENSE_TYPE_LABELS: Record<ExitLicenseType, string> = {
  ORDINARIA: 'Licença de Saída Ordinária (Art. 72.º, n.º 3/4 · até 48h)',
  PROLONGADA: 'Licença de Saída Prolongada (Art. 72.º, n.º 1 · 20 a 60 dias)',
  EXTRAORDINARIA: 'Licença de Saída Extraordinária (Art. 74.º · até 12h c/ Escolta)'
};

export const EXIT_LICENSE_SHORT_LABELS: Record<ExitLicenseType, string> = {
  ORDINARIA: 'Ordinária (48h)',
  PROLONGADA: 'Prolongada (20–60d)',
  EXTRAORDINARIA: 'Extraordinária (12h)'
};

export const EXIT_LICENSE_STATUS_LABELS: Record<ExitLicenseWorkflowStatus, string> = {
  AGUARDA_DESPACHO_DIRETOR: 'Aguarda Despacho do Diretor',
  ATIVA: 'Licença Ativa · Em Curso',
  EM_ATRASO: 'Em Atraso de Licença (Art. 76.º)',
  CONCLUIDA_NO_PRAZO: 'Concluída · Regresso no Prazo',
  CONCLUIDA_ATRASO_JUSTIFICADO: 'Concluída · Atraso Justificado (Diretor)',
  APRESENTACAO_VOLUNTARIA: 'Regresso por Apresentação Voluntária',
  CAPTURADO: 'Regresso por Captura',
  REVOGADA_EVASAO: 'Revogada · Convertida em Evasão',
  REJEITADA: 'Pedido Rejeitado'
};

export const EXIT_LICENSE_KINSHIP_LABELS: Record<ExitLicenseUrgencyKinship, string> = {
  CONJUGE: 'Cônjuge / Companheiro(a)',
  ASCENDENTE: 'Ascendente (Pai / Mãe / Avós)',
  DESCENDENTE: 'Descendente (Filho(a) / Neto(a))'
};

export interface ExitLicenseTypeEligibility {
  allowed: boolean;
  reasons: string[];
}

export interface ExitLicenseEligibilityEvaluation {
  legalStatus: LegalStatus;
  isPreventiveOnly: boolean;
  totalSentenceMonths: number;
  sentenceGreaterThan6Months: boolean;
  isMaxSecurityOrAccelerated: boolean;
  hasActiveDisciplinarySanction: boolean;
  activeSanctionDetail?: string;
  hasRevocationBan: boolean;
  revocationBanUntil?: string;
  sentenceStartDate: string;
  preventiveCreditDays: number;
  eligibilityDate: string;
  percentServed: number;
  quarterReached: boolean;
  currentYear: number;
  usedOrdinaryCount: number;
  remainingOrdinaryCount: number;
  usedProlongedDays: number;
  remainingProlongedDays: number;
  byType: Record<ExitLicenseType, ExitLicenseTypeEligibility>;
}

const REQUESTER_ROLES: readonly UserRole[] = [
  'PENAL_CONTROL',
  'OPERATIONAL_OFFICER',
  'REHABILITATION',
  'ESTABLISHMENT_DIRECTOR',
  'PROVINCIAL_COMMAND',
  'CENTRAL_ADMIN'
];

const DIRECTOR_ROLES: readonly UserRole[] = [
  'ESTABLISHMENT_DIRECTOR',
  'PROVINCIAL_COMMAND',
  'CENTRAL_ADMIN'
];

const OVERDUE_REVOKE_ROLES: readonly UserRole[] = [
  'PENAL_CONTROL',
  'OPERATIONAL_OFFICER',
  'ESTABLISHMENT_DIRECTOR',
  'PROVINCIAL_COMMAND',
  'CENTRAL_ADMIN'
];

function matchesUnitScope(
  user: PnapUser,
  provinceId?: ProvinceId | string,
  establishmentId?: string
): boolean {
  const role = user.assignments.role;
  if (role === 'CENTRAL_ADMIN') return true;
  if (provinceId && user.assignments.assignedProvinceId !== provinceId) return false;
  if (role === 'PROVINCIAL_COMMAND' && !user.assignments.assignedEstablishmentId) return true;
  if (
    establishmentId &&
    user.assignments.assignedEstablishmentId &&
    user.assignments.assignedEstablishmentId !== establishmentId
  ) {
    return false;
  }
  return true;
}

export function canRequestExitLicense(
  user: PnapUser,
  provinceId?: ProvinceId | string,
  establishmentId?: string
): { allowed: boolean; reason: string } {
  if (!matchesUnitScope(user, provinceId, establishmentId)) {
    return { allowed: false, reason: 'Sem jurisdição territorial nesta unidade prisional.' };
  }
  if (REQUESTER_ROLES.includes(user.assignments.role)) {
    return { allowed: true, reason: 'Perfil habilitado a instruir ou emitir licenças de saída.' };
  }
  return {
    allowed: false,
    reason: 'Apenas Controlo Penal, Reabilitação ou Direção podem instruir licenças de saída.'
  };
}

export function canApproveExitLicenseAsDirector(
  user: PnapUser,
  provinceId?: ProvinceId | string,
  establishmentId?: string
): { allowed: boolean; reason: string } {
  if (!matchesUnitScope(user, provinceId, establishmentId)) {
    return { allowed: false, reason: 'Sem jurisdição territorial nesta unidade prisional.' };
  }
  if (DIRECTOR_ROLES.includes(user.assignments.role)) {
    return { allowed: true, reason: 'Diretor / Comando autorizado a despachar licenças de saída.' };
  }
  return {
    allowed: false,
    reason: 'Despacho final exclusivo do Diretor do Estabelecimento Prisional.'
  };
}

export function canManageLicenseOverdueOrRevoke(
  user: PnapUser,
  provinceId?: ProvinceId | string,
  establishmentId?: string
): { allowed: boolean; reason: string } {
  if (!matchesUnitScope(user, provinceId, establishmentId)) {
    return { allowed: false, reason: 'Sem jurisdição territorial nesta unidade prisional.' };
  }
  if (OVERDUE_REVOKE_ROLES.includes(user.assignments.role)) {
    return { allowed: true, reason: 'Competência válida para controlo de atraso/revogação (Art. 76.º).' };
  }
  return {
    allowed: false,
    reason: 'Ação reservada ao Controlo Penal ou Direção.'
  };
}

function addDaysIso(dateStr: string, daysToAdd: number): string {
  const baseMs = new Date(`${dateStr.slice(0, 10)}T00:00:00Z`).getTime();
  if (Number.isNaN(baseMs)) {
    return new Date(Date.now() + daysToAdd * 86400000).toISOString().split('T')[0];
  }
  return new Date(baseMs + daysToAdd * 86400000).toISOString().split('T')[0];
}

function daysBetweenIso(startIso: string, endIso: string): number {
  const s = new Date(`${startIso.slice(0, 10)}T00:00:00Z`).getTime();
  const e = new Date(`${endIso.slice(0, 10)}T00:00:00Z`).getTime();
  if (Number.isNaN(s) || Number.isNaN(e)) return 0;
  return Math.floor((e - s) / 86400000);
}

export function evaluateExitLicenseEligibility(
  inmate: Inmate,
  establishment?: EstablishmentProfile | null,
  processes: JudicialProcess[] = [],
  options?: { referenceDateIso?: string; preventiveCreditDays?: number }
): ExitLicenseEligibilityEvaluation {
  const refDateIso = (options?.referenceDateIso || new Date().toISOString()).slice(0, 10);
  const currentYear = Number(refDateIso.slice(0, 4)) || new Date().getUTCFullYear();

  const activeProcesses = processes.filter((p) => p.isActive && p.legalStatus !== 'EXTINTO');
  const condemnedProcs = activeProcesses.filter(
    (p) => p.legalStatus === 'CONDENADO' || p.legalStatus === 'TRANSITO_EM_JULGADO'
  );
  const consolidatedStatus: LegalStatus =
    inmate.consolidatedLegalStatus ||
    (condemnedProcs.length > 0
      ? 'CONDENADO'
      : activeProcesses[0]?.legalStatus || inmate.legal.legalStatus);

  const isPreventiveOnly =
    consolidatedStatus === 'PREVENTIVO' ||
    (consolidatedStatus === 'RECORRENTE' && condemnedProcs.length === 0);

  const primaryCondemned = condemnedProcs[0];
  const years = primaryCondemned?.totalSentenceYears ?? inmate.legal.totalSentenceYears ?? 0;
  const rawMonths = primaryCondemned?.totalSentenceMonths ?? inmate.legal.totalSentenceMonths ?? 0;
  const extraMonths = years > 0 && rawMonths >= years * 12 ? rawMonths - years * 12 : rawMonths;
  const totalSentenceMonths = years * 12 + extraMonths;
  const extraDays = primaryCondemned?.totalSentenceDays ?? inmate.legal.totalSentenceDays ?? 0;

  const sentenceStartDate = (
    primaryCondemned?.startDate ||
    inmate.admission?.sentenceCountStartDate ||
    inmate.admission?.admissionDate ||
    refDateIso
  ).slice(0, 10);

  const uniqueDetraction = computeUniqueDetractionForProcesses(
    condemnedProcs.length > 0 ? condemnedProcs : activeProcesses,
    inmate.legal.diasDetracao || 0
  );
  const explicitPreventiveCredit = Math.max(0, Math.floor(options?.preventiveCreditDays || 0));
  const admissionDateOnly = (inmate.admission?.admissionDate || sentenceStartDate).slice(0, 10);
  const autoPreventiveGap =
    sentenceStartDate > admissionDateOnly ? Math.max(0, daysBetweenIso(admissionDateOnly, sentenceStartDate)) : 0;
  const preventiveCreditDays =
    explicitPreventiveCredit > 0
      ? explicitPreventiveCredit
      : uniqueDetraction.totalUniqueDays > 0
      ? uniqueDetraction.totalUniqueDays
      : autoPreventiveGap;

  const totalEscapeDays = computeUniqueEscapeDaysForProcesses(
    condemnedProcs.length > 0 ? condemnedProcs : activeProcesses,
    inmate.legal.diasFuga || 0
  );
  const totalPardonDays =
    primaryCondemned?.diasPerdao ?? inmate.legal.diasPerdao ?? 0;

  const liq = computeSentenceLiquidation(
    {
      startDate: sentenceStartDate,
      penaAnos: years,
      penaMeses: extraMonths,
      penaDias: extraDays,
      diasDetracao: preventiveCreditDays,
      diasFuga: totalEscapeDays,
      diasPerdao: totalPardonDays,
      crimeInadmissivelLc: primaryCondemned?.crimeInadmissivelLc ?? inmate.legal.crimeInadmissivelLc,
      crimeGraveTwoThirds: primaryCondemned?.crimeGraveTwoThirds ?? inmate.legal.crimeGraveTwoThirds
    },
    refDateIso
  );

  const sentenceGreaterThan6Months = !isPreventiveOnly && liq.dataLicenca14 !== null;
  const totalSentenceDays = liq.totalDiasPena;
  const eligibilityDate = liq.dataLicenca14 || liq.dataTermoPena;
  const effectiveDaysServed = liq.effectiveServedDays;
  const percentServed =
    totalSentenceDays > 0 && !isPreventiveOnly
      ? Math.min(100, Number(((effectiveDaysServed / totalSentenceDays) * 100).toFixed(1)))
      : 0;
  const quarterReached = !isPreventiveOnly && liq.eligibleLicense14Today;

  const isMaxSecurityUnit = establishment?.securityLevel === 'MAXIMA';
  const estNameNormalized = (establishment?.name || '').toLowerCase();
  const isAcceleratedPrep =
    estNameNormalized.includes('preparação acelerada') ||
    estNameNormalized.includes('preparacao acelerada');
  const isMaxSecurityOrAccelerated = isMaxSecurityUnit || isAcceleratedPrep;

  const privacaoSaidaUntil = inmate.disciplinary?.privacaoSaidaUntil?.slice(0, 10) || undefined;
  const hasActivePrivacaoSaida = Boolean(privacaoSaidaUntil && privacaoSaidaUntil >= refDateIso);
  const activeSanctionDetail =
    (inmate.disciplinary?.activeSanction || '').trim() ||
    (hasActivePrivacaoSaida ? `Privação de saída até ${privacaoSaidaUntil}` : undefined);
  const hasActiveDisciplinarySanction = Boolean(activeSanctionDetail || hasActivePrivacaoSaida);

  const revocationBanUntil = inmate.licenseRevocationBanUntil?.slice(0, 10) || undefined;
  const hasRevocationBan = Boolean(
    inmate.postEscapeLicenseBlockedUntilCouncil ||
      (revocationBanUntil && revocationBanUntil >= refDateIso)
  );

  const history = (inmate.exitLicenseHistory || []).filter(
    (h) => h.year === currentYear && h.status !== 'REJEITADA'
  );
  const usedOrdinaryCount = history.filter((h) => h.licenseType === 'ORDINARIA').length;
  const remainingOrdinaryCount = Math.max(0, MAX_ORDINARY_ANNUAL_COUNT - usedOrdinaryCount);
  const usedProlongedDays = history
    .filter((h) => h.licenseType === 'PROLONGADA')
    .reduce((acc, h) => acc + Math.max(0, h.durationDays || 0), 0);
  const remainingProlongedDays = Math.max(0, MAX_PROLONGED_ANNUAL_DAYS - usedProlongedDays);

  const ordinaryReasons: string[] = [];
  const prolongedReasons: string[] = [];
  const extraordinaryReasons: string[] = [];

  if (isPreventiveOnly) {
    ordinaryReasons.push('Prisão Preventiva (Art. 75.º): preventivos só podem pedir Licença Extraordinária.');
    prolongedReasons.push('Prisão Preventiva (Art. 75.º): preventivos só podem pedir Licença Extraordinária.');
  } else {
    if (!sentenceGreaterThan6Months) {
      ordinaryReasons.push(`Pena de ${totalSentenceMonths} mês(es) é ≤ 6 meses (exige pena > 6 meses).`);
      prolongedReasons.push(`Pena de ${totalSentenceMonths} mês(es) é ≤ 6 meses (exige pena > 6 meses).`);
    }
    if (!quarterReached) {
      ordinaryReasons.push(
        `Fração 1/4 não atingida (${percentServed}% cumprida · elegível em ${eligibilityDate}).`
      );
      prolongedReasons.push(
        `Fração 1/4 não atingida (${percentServed}% cumprida · elegível em ${eligibilityDate}).`
      );
    }
  }

  if (isMaxSecurityOrAccelerated) {
    prolongedReasons.push(
      'Estabelecimento / Regime de Segurança Máxima ou Preparação Acelerada impede Licença Prolongada (Art. 75.º).'
    );
  }

  if (hasActiveDisciplinarySanction) {
    const msg =
      hasActivePrivacaoSaida && privacaoSaidaUntil
        ? `Sanção disciplinar ativa: Privação de saída vigente até ${privacaoSaidaUntil} (${activeSanctionDetail}).`
        : `Sanção disciplinar ativa (${activeSanctionDetail}).`;
    ordinaryReasons.push(msg);
    prolongedReasons.push(msg);
  }

  if (hasRevocationBan) {
    const msg = inmate.postEscapeLicenseBlockedUntilCouncil && !revocationBanUntil
      ? 'Suspensão pós-evasão ativa até nova deliberação do Conselho Técnico (Art. 75.º/76.º).'
      : `Interdição por revogação/evasão vigente até ${revocationBanUntil || 'Conselho Técnico'} (Art. 76.º).`;
    ordinaryReasons.push(msg);
    prolongedReasons.push(msg);
  }

  if (remainingOrdinaryCount <= 0) {
    ordinaryReasons.push(
      `Limite anual esgotado: ${usedOrdinaryCount}/${MAX_ORDINARY_ANNUAL_COUNT} saídas ordinárias em ${currentYear}.`
    );
  }

  if (remainingProlongedDays < MIN_PROLONGED_DAYS) {
    prolongedReasons.push(
      `Saldo anual insuficiente para licença prolongada (${usedProlongedDays}/${MAX_PROLONGED_ANNUAL_DAYS} dias usados; mínimo ${MIN_PROLONGED_DAYS} dias).`
    );
  }

  return {
    legalStatus: consolidatedStatus,
    isPreventiveOnly,
    totalSentenceMonths,
    sentenceGreaterThan6Months,
    isMaxSecurityOrAccelerated,
    hasActiveDisciplinarySanction,
    activeSanctionDetail,
    hasRevocationBan,
    revocationBanUntil,
    sentenceStartDate,
    preventiveCreditDays,
    eligibilityDate,
    percentServed,
    quarterReached,
    currentYear,
    usedOrdinaryCount,
    remainingOrdinaryCount,
    usedProlongedDays,
    remainingProlongedDays,
    byType: {
      ORDINARIA: { allowed: ordinaryReasons.length === 0, reasons: ordinaryReasons },
      PROLONGADA: { allowed: prolongedReasons.length === 0, reasons: prolongedReasons },
      EXTRAORDINARIA: { allowed: extraordinaryReasons.length === 0, reasons: extraordinaryReasons }
    }
  };
}

export interface ExitLicenseValidationResult {
  valid: boolean;
  errors: string[];
  computedHours: number;
  computedDays: number;
  requiresDirectorApproval: boolean;
  requiresJudicialDispatch: boolean;
  eligibility: ExitLicenseEligibilityEvaluation;
}

export function validateExitLicenseRequest(
  inmate: Inmate,
  establishment: EstablishmentProfile | null | undefined,
  processes: JudicialProcess[],
  request: ExitLicenseRequestData,
  options?: { referenceDateIso?: string }
): ExitLicenseValidationResult {
  const eligibility = evaluateExitLicenseEligibility(inmate, establishment, processes, {
    referenceDateIso: options?.referenceDateIso,
    preventiveCreditDays: request.preventiveCreditDays
  });

  const errors: string[] = [];
  const typeGate = eligibility.byType[request.licenseType];
  if (!typeGate.allowed) {
    errors.push(...typeGate.reasons);
  }

  const startMs = new Date(request.exitDateTime).getTime();
  const endMs = new Date(request.returnDueAt).getTime();
  let computedHours = 0;
  let computedDays = 0;

  if (Number.isNaN(startMs) || Number.isNaN(endMs)) {
    errors.push('Informe a data/hora exata de saída e a data/hora limite obrigatória de regresso.');
  } else if (endMs <= startMs) {
    errors.push('A data/hora limite de regresso deve ser posterior à data/hora de saída.');
  } else {
    computedHours = Number(((endMs - startMs) / 3600000).toFixed(2));
    computedDays = Math.max(1, Math.ceil(computedHours / 24));

    if (request.licenseType === 'ORDINARIA') {
      if (computedHours > MAX_ORDINARY_HOURS) {
        errors.push(
          `Licença Ordinária limitada a no máximo ${MAX_ORDINARY_HOURS} horas (solicitado: ${computedHours}h).`
        );
      }
    } else if (request.licenseType === 'PROLONGADA') {
      if (computedDays < MIN_PROLONGED_DAYS || computedDays > MAX_PROLONGED_DAYS) {
        errors.push(
          `Licença Prolongada exige duração entre ${MIN_PROLONGED_DAYS} e ${MAX_PROLONGED_DAYS} dias (solicitado: ${computedDays} dias).`
        );
      }
      if (eligibility.usedProlongedDays + computedDays > MAX_PROLONGED_ANNUAL_DAYS) {
        errors.push(
          `Excede teto anual de ${MAX_PROLONGED_ANNUAL_DAYS} dias em ${eligibility.currentYear} (usado: ${eligibility.usedProlongedDays}d + solicitado: ${computedDays}d).`
        );
      }
    } else if (request.licenseType === 'EXTRAORDINARIA') {
      if (computedHours > MAX_EXTRAORDINARY_HOURS) {
        errors.push(
          `Licença Extraordinária limitada a no máximo ${MAX_EXTRAORDINARY_HOURS} horas (solicitado: ${computedHours}h).`
        );
      }
    }
  }

  // Dados do pedido e destino (Secção 3.2)
  if (!request.detailedReason?.trim() || request.detailedReason.trim().length < 5) {
    errors.push('Informe o motivo detalhado da licença de saída.');
  }
  if (request.licenseType === 'EXTRAORDINARIA') {
    if (!request.urgencyKinship) {
      errors.push('Selecione o grau de parentesco urgente (Cônjuge, Ascendente ou Descendente) para Licença Extraordinária (Art. 74.º).');
    }
    if (!request.urgencyDocumentRef?.trim()) {
      errors.push('Anexe/referencie o atestado médico ou certidão de óbito do familiar para Licença Extraordinária.');
    }
  }
  if (
    !request.destProvinceId?.trim() ||
    !request.destMunicipality?.trim() ||
    !request.destNeighborhood?.trim() ||
    !request.destStreet?.trim() ||
    !request.destPhone?.trim()
  ) {
    errors.push('Preencha o endereço completo do local de permanência (província, município, bairro, rua e telefone).');
  }
  if (
    !request.hostFamilyName?.trim() ||
    !request.hostFamilyRelationship?.trim() ||
    !request.hostFamilyBi?.trim()
  ) {
    errors.push('Identifique o familiar responsável pelo acolhimento (nome completo, parentesco e n.º de BI).');
  }

  // Pareceres Técnicos Obrigatórios (Art. 73.º Lei n.º 8/08)
  const ops = request.technicalOpinions;
  if (!ops?.rehabPsychOpinion?.trim() || !ops?.rehabSpecialistName?.trim()) {
    errors.push('Parecer técnico da Reabilitação / Psicologia é obrigatório (Art. 73.º).');
  }
  if (request.licenseType === 'PROLONGADA' && ops?.rehabEvolutionRating !== 'POSITIVA') {
    errors.push('Licença Prolongada exige evolução POSITIVA do plano individual no parecer da Reabilitação/Psicologia (Art. 72.º/75.º).');
  }
  if (!ops?.internalOrderOpinion?.trim() || !ops?.internalOrderOfficerName?.trim()) {
    errors.push('Parecer técnico da Ordem Interna / Controlo Penal é obrigatório (Art. 73.º).');
  }
  if (!ops?.disciplinaryClearConfirmed && request.licenseType !== 'EXTRAORDINARIA') {
    errors.push('Confirme regularidade disciplinar e histórico no parecer da Ordem Interna / Controlo Penal.');
  }

  // Decisão e Controlo de Execução (Secção 3.4 & Matriz)
  const requiresJudicialDispatch =
    request.licenseType === 'PROLONGADA' ||
    (request.licenseType === 'EXTRAORDINARIA' && eligibility.isPreventiveOnly);
  const requiresDirectorApproval = !requiresJudicialDispatch;

  if (requiresJudicialDispatch) {
    if (
      !request.judicialDispatchNumber?.trim() ||
      !request.judicialAuthorityName?.trim() ||
      !request.judicialDispatchAttachmentRef?.trim()
    ) {
      errors.push(
        request.licenseType === 'PROLONGADA'
          ? 'Licença Prolongada exige Despacho/Mandado do Juiz do Tribunal Condenatório e respetiva referência de anexo.'
          : 'Licença Extraordinária de recluso preventivo exige Despacho do Juiz/Procurador titular do processo e respetivo anexo.'
      );
    }
  }

  if (request.licenseType === 'EXTRAORDINARIA') {
    if (!request.underEscort || !request.escortCommanderName?.trim() || !request.escortAgents?.trim()) {
      errors.push('Licença Extraordinária (até 12h) exige obrigatoriamente saída sob custódia/escolta com identificação do chefe e agentes.');
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    computedHours,
    computedDays,
    requiresDirectorApproval,
    requiresJudicialDispatch,
    eligibility
  };
}

export function isExitLicenseOverdue(pass?: ExtrapenalPassInfo | null, nowMs = Date.now()): boolean {
  if (!pass?.returnDueAt) return false;
  if (pass.status !== 'ATIVO' && pass.status !== 'ATRASADO_NAO_RETORNADO') return false;
  const dueMs = new Date(pass.returnDueAt).getTime();
  return !Number.isNaN(dueMs) && dueMs < nowMs;
}

export function generateExitLicenseGuideNumber(provinceId: ProvinceId | string): string {
  const code = String(provinceId || 'AO').slice(0, 3).toUpperCase();
  const yr = new Date().getUTCFullYear();
  const seq = Math.floor(10000 + Math.random() * 89999);
  return `GLS-${code}-${yr}-${seq}`;
}
