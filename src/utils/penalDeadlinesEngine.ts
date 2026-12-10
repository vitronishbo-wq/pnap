import type {
  CumuloValidationResult,
  DetentionInterval,
  EscapeInterval,
  Inmate,
  InmatePenalDeadlinesSummary,
  JudicialProcess,
  PreventiveDeadlineEvaluation,
  PreventiveSlaAlertLevel,
  PreventiveSuspensionInterval,
  PreventiveSuspensionReason,
  ProcessMilestoneTarget,
  ProcessPhaseStatus,
  SentenceLiquidationEvaluation,
  SuccessiveExecutionEvaluation,
  SuccessiveExecutionStep
} from '../types/pnap';

/**
 * Regra operacional interna configurável (não prazo legal estatutário):
 * antecedência padrão para abertura de instrução de parecer de Liberdade Condicional.
 */
export const DEFAULT_LC_OPERATIONAL_PREP_DAYS = 60;

export interface PreventivePhaseSpec {
  target: ProcessMilestoneTarget;
  normalMonths: number;
  complexMonths: number;
  label: string;
  targetLabel: string;
}

export const PREVENTIVE_PHASE_LIMITS: Record<
  Extract<
    ProcessPhaseStatus,
    | 'PREVENTIVO_INSTRUCAO'
    | 'PREVENTIVO_PRONUNCIA'
    | 'PREVENTIVO_JULGAMENTO'
    | 'PREVENTIVO_RECURSO'
  >,
  PreventivePhaseSpec
> = {
  PREVENTIVO_INSTRUCAO: {
    target: 'ACUSACAO',
    normalMonths: 4,
    complexMonths: 6,
    label: 'Instrução Preparatória (Sem Acusação)',
    targetLabel: 'Acusação'
  },
  PREVENTIVO_PRONUNCIA: {
    target: 'PRONUNCIA',
    normalMonths: 6,
    complexMonths: 8,
    label: 'Instrução Contraditória (Sem Pronúncia)',
    targetLabel: 'Pronúncia'
  },
  PREVENTIVO_JULGAMENTO: {
    target: 'CONDENACAO_1A',
    normalMonths: 12,
    complexMonths: 14,
    label: 'Julgamento (Sem Condenação 1.ª Inst.)',
    targetLabel: 'Condenação 1.ª Instância'
  },
  PREVENTIVO_RECURSO: {
    target: 'TRANSITO_JULGADO',
    normalMonths: 18,
    complexMonths: 20,
    label: 'Recurso (Sem Trânsito em Julgado)',
    targetLabel: 'Trânsito em Julgado'
  }
};

export const PROCESS_PHASE_LABELS: Record<ProcessPhaseStatus, string> = {
  PREVENTIVO_INSTRUCAO: 'Preventivo · Sem Acusação (4m/6m)',
  PREVENTIVO_PRONUNCIA: 'Preventivo · Sem Pronúncia (6m/8m)',
  PREVENTIVO_JULGAMENTO: 'Preventivo · Sem Condenação 1.ª Inst. (12m/14m)',
  PREVENTIVO_RECURSO: 'Preventivo · Recurso s/ Trânsito (18m/20m)',
  CONDENADO_ATIVO: 'Condenado Ativo (Execução)',
  ABSORVIDO_CUMULO: 'Absorvido em Cúmulo Jurídico',
  SUSPENSO_EVASAO: 'Suspenso por Evasão'
};

const MS_PER_DAY = 86_400_000;

export function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function normalizeIsoDateOnly(val?: string, fallback?: string): string {
  const clean = (val || '').trim().slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
    const ms = Date.parse(`${clean}T00:00:00Z`);
    if (!Number.isNaN(ms)) return clean;
  }
  if (fallback) return normalizeIsoDateOnly(fallback);
  return todayIsoDate();
}

function parseIsoUtcParts(iso: string): { year: number; month: number; day: number } {
  const clean = normalizeIsoDateOnly(iso);
  const [y, m, d] = clean.split('-').map((n) => parseInt(n, 10));
  return { year: y, month: m, day: d };
}

function daysInUtcMonth(year: number, month1Based: number): number {
  return new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
}

function formatUtcParts(year: number, month1Based: number, day: number): string {
  const mm = String(month1Based).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return `${year}-${mm}-${dd}`;
}

export function addYearsIso(dateIso: string, yearsToAdd: number): string {
  const { year, month, day } = parseIsoUtcParts(dateIso);
  const yDelta = Math.trunc(yearsToAdd || 0);
  const targetYear = year + yDelta;
  const maxDay = daysInUtcMonth(targetYear, month);
  return formatUtcParts(targetYear, month, Math.min(day, maxDay));
}

export function addMonthsIso(dateIso: string, monthsToAdd: number): string {
  const { year, month, day } = parseIsoUtcParts(dateIso);
  const totalZeroMonths = year * 12 + (month - 1) + Math.trunc(monthsToAdd || 0);
  const targetYear = Math.floor(totalZeroMonths / 12);
  const targetMonth = (totalZeroMonths % 12 + 12) % 12 + 1;
  const maxDay = daysInUtcMonth(targetYear, targetMonth);
  return formatUtcParts(targetYear, targetMonth, Math.min(day, maxDay));
}

export function addDaysIso(dateIso: string, daysToAdd: number): string {
  const clean = normalizeIsoDateOnly(dateIso);
  const baseMs = Date.parse(`${clean}T00:00:00Z`);
  const dDelta = Math.round(daysToAdd || 0);
  return new Date(baseMs + dDelta * MS_PER_DAY).toISOString().slice(0, 10);
}

export function diffDaysIso(startIso: string, endIso: string): number {
  const s = Date.parse(`${normalizeIsoDateOnly(startIso)}T00:00:00Z`);
  const e = Date.parse(`${normalizeIsoDateOnly(endIso)}T00:00:00Z`);
  return Math.round((e - s) / MS_PER_DAY);
}

/**
 * Ajuste #1: Detração sem sobreposição de calendário.
 * Soma exclusivamente dias únicos de calendário [startDate, endDate),
 * evitando contar em dobro períodos simultâneos em 2+ processos.
 */
export function mergeCalendarIntervalsAndCountUniqueDays(
  intervals: DetentionInterval[]
): { totalUniqueDays: number; mergedIntervals: DetentionInterval[] } {
  const normalized: DetentionInterval[] = [];
  for (const raw of intervals || []) {
    if (!raw?.startDate || !raw?.endDate) continue;
    const s = normalizeIsoDateOnly(raw.startDate);
    const e = normalizeIsoDateOnly(raw.endDate);
    if (diffDaysIso(s, e) > 0) {
      normalized.push({
        startDate: s,
        endDate: e,
        ...(raw.processId ? { processId: raw.processId } : {}),
        ...(raw.kind ? { kind: raw.kind } : {}),
        ...(raw.label ? { label: raw.label } : {})
      });
    }
  }

  if (normalized.length === 0) {
    return { totalUniqueDays: 0, mergedIntervals: [] };
  }

  normalized.sort((a, b) => {
    if (a.startDate !== b.startDate) return a.startDate < b.startDate ? -1 : 1;
    return a.endDate < b.endDate ? -1 : a.endDate > b.endDate ? 1 : 0;
  });

  const merged: DetentionInterval[] = [{ ...normalized[0] }];
  for (let i = 1; i < normalized.length; i++) {
    const cur = merged[merged.length - 1];
    const next = normalized[i];
    if (next.startDate <= cur.endDate) {
      if (next.endDate > cur.endDate) {
        cur.endDate = next.endDate;
      }
    } else {
      merged.push({ ...next });
    }
  }

  const totalUniqueDays = merged.reduce(
    (sum, iv) => sum + Math.max(0, diffDaysIso(iv.startDate, iv.endDate)),
    0
  );

  return { totalUniqueDays, mergedIntervals: merged };
}

export function resolveProcessDetentionIntervals(proc: JudicialProcess): DetentionInterval[] {
  if (proc.detractionIntervals && proc.detractionIntervals.length > 0) {
    return proc.detractionIntervals;
  }
  const scalarDays = Math.max(0, Math.floor(Number(proc.diasDetracao) || 0));
  if (scalarDays <= 0) return [];
  const anchor = normalizeIsoDateOnly(proc.initialDetentionDate || proc.startDate);
  return [
    {
      startDate: anchor,
      endDate: addDaysIso(anchor, scalarDays),
      processId: proc.processId,
      kind: 'PREVENTIVA',
      label: `Detração ${proc.processNumber}`
    }
  ];
}

export function computeUniqueDetractionForProcesses(
  processes: JudicialProcess[],
  fallbackScalarDays = 0
): { totalUniqueDays: number; mergedIntervals: DetentionInterval[] } {
  const allIntervals: DetentionInterval[] = [];
  let maxUnanchoredScalar = 0;

  for (const proc of processes) {
    const intervals = resolveProcessDetentionIntervals(proc);
    if (intervals.length > 0) {
      allIntervals.push(...intervals);
      const intervalSum = mergeCalendarIntervalsAndCountUniqueDays(intervals).totalUniqueDays;
      const scalar = Math.max(0, Math.floor(Number(proc.diasDetracao) || 0));
      if (scalar > intervalSum) {
        maxUnanchoredScalar = Math.max(maxUnanchoredScalar, scalar - intervalSum);
      }
    }
  }

  const merged = mergeCalendarIntervalsAndCountUniqueDays(allIntervals);
  if (merged.totalUniqueDays === 0 && fallbackScalarDays > 0) {
    return {
      totalUniqueDays: Math.max(0, Math.floor(fallbackScalarDays)),
      mergedIntervals: []
    };
  }
  return {
    totalUniqueDays: merged.totalUniqueDays + maxUnanchoredScalar,
    mergedIntervals: merged.mergedIntervals
  };
}

export function computeUniqueEscapeDaysForProcesses(
  processes: JudicialProcess[],
  fallbackScalarDays = 0
): number {
  const escapeIntervals: DetentionInterval[] = [];
  for (const p of processes) {
    for (const ev of p.escapeIntervals || []) {
      if (ev.escapeDate && ev.captureDate) {
        escapeIntervals.push({ startDate: ev.escapeDate, endDate: ev.captureDate });
      }
    }
  }
  if (escapeIntervals.length > 0) {
    return mergeCalendarIntervalsAndCountUniqueDays(escapeIntervals).totalUniqueDays;
  }
  const scalarMax = processes.reduce(
    (maxVal, p) => Math.max(maxVal, Math.max(0, Math.floor(Number(p.diasFuga) || 0))),
    Math.max(0, Math.floor(Number(fallbackScalarDays) || 0))
  );
  return scalarMax;
}

export function validateEspecialComplexidade(input: {
  especialComplexidade?: boolean;
  maxAbstractPenaltyYears?: number;
  complexityDispatchRef?: string;
}): { allowed: boolean; message?: string } {
  if (!input.especialComplexidade) return { allowed: true };
  const maxPenalty = Number(input.maxAbstractPenaltyYears) || 0;
  if (maxPenalty <= 5) {
    return {
      allowed: false,
      message:
        'Bloqueio Art. 283.º, n.º 2 CPPA: Especial Complexidade só é admitida quando o crime é punível com pena máxima abstrata superior a 5 anos.'
    };
  }
  if (!input.complexityDispatchRef?.trim()) {
    return {
      allowed: false,
      message:
        'Bloqueio Art. 283.º, n.º 2 CPPA: Especial Complexidade exige despacho judicial fundamentado (informe a ref.ª do despacho).'
    };
  }
  return { allowed: true };
}

export function validateAcrescimo4Meses(input: {
  acrescimo4Meses?: boolean;
  acrescimo4MesesDispatchRef?: string;
}): { allowed: boolean; message?: string } {
  if (!input.acrescimo4Meses) return { allowed: true };
  if (!input.acrescimo4MesesDispatchRef?.trim()) {
    return {
      allowed: false,
      message:
        'Bloqueio Art. 283.º, n.º 3 CPPA: Acréscimo de +4 meses exige despacho judicial fundamentado com referência documental.'
    };
  }
  return { allowed: true };
}

export const VALID_PREVENTIVE_SUSPENSION_REASONS: readonly PreventiveSuspensionReason[] = [
  'INTERNAMENTO_HOSPITALAR',
  'PERICIA_MEDICO_LEGAL',
  'EVASAO',
  'CARTA_ROGATORIA_DILIGENCIA_EXTERIOR',
  'INCIDENTE_SUSPENSIVO_JUDICIAL'
];

export function validatePreventiveSuspensionInterval(
  interval: {
    startDate?: string;
    endDate?: string;
    reason?: unknown;
    fundamentoLegal?: string;
    documentRef?: string;
  },
  fallbackDocRef?: string,
  fallbackReason?: string
): { allowed: boolean; message?: string } {
  if (!interval?.startDate?.trim()) {
    return { allowed: false, message: 'Data de início da suspensão preventiva é obrigatória.' };
  }
  if (
    typeof interval.reason !== 'string' ||
    !(VALID_PREVENTIVE_SUSPENSION_REASONS as readonly string[]).includes(interval.reason)
  ) {
    return {
      allowed: false,
      message:
        'Causa de suspensão preventiva inválida. Utilize uma causa legal tipificada (Art. 283.º CPPA).'
    };
  }
  const legalBasis = (interval.fundamentoLegal || fallbackReason || '').trim();
  const docRef = (interval.documentRef || fallbackDocRef || '').trim();
  if (!legalBasis) {
    return {
      allowed: false,
      message: 'Suspensão legal preventiva exige fundamento legal expresso (fundamentoLegal).'
    };
  }
  if (!docRef) {
    return {
      allowed: false,
      message: 'Suspensão legal preventiva exige referência documental de suporte (documentRef).'
    };
  }
  if (interval.endDate?.trim()) {
    const s = normalizeIsoDateOnly(interval.startDate);
    const e = normalizeIsoDateOnly(interval.endDate);
    if (diffDaysIso(s, e) < 0) {
      return {
        allowed: false,
        message: 'Data de fim da suspensão preventiva não pode ser anterior à data de início.'
      };
    }
  }
  return { allowed: true };
}

export function computePreventiveSuspensionDays(
  intervals: PreventiveSuspensionInterval[] | undefined,
  scalarDays = 0,
  referenceDateIso?: string
): {
  totalSuspendedDays: number;
  closedSuspendedDays: number;
  activeElapsedDays: number;
  activeSuspension?: PreventiveSuspensionInterval;
} {
  const refIso = normalizeIsoDateOnly(referenceDateIso);
  const closedCalendarIntervals: DetentionInterval[] = [];
  let activeSuspension: PreventiveSuspensionInterval | undefined;

  for (const iv of intervals || []) {
    if (!iv?.startDate) continue;
    const startIso = normalizeIsoDateOnly(iv.startDate);
    if (iv.endDate?.trim()) {
      const endIso = normalizeIsoDateOnly(iv.endDate);
      if (diffDaysIso(startIso, endIso) > 0) {
        closedCalendarIntervals.push({ startDate: startIso, endDate: endIso });
      }
    } else if (!activeSuspension || startIso < activeSuspension.startDate) {
      activeSuspension = { ...iv, startDate: startIso };
    }
  }

  const closedDays = mergeCalendarIntervalsAndCountUniqueDays(closedCalendarIntervals).totalUniqueDays;
  const closedSuspendedDays = Math.max(closedDays, Math.max(0, Math.floor(Number(scalarDays) || 0)));
  const activeElapsedDays = activeSuspension
    ? Math.max(0, diffDaysIso(activeSuspension.startDate, refIso))
    : 0;
  const totalSuspendedDays = closedSuspendedDays + activeElapsedDays;

  return { totalSuspendedDays, closedSuspendedDays, activeElapsedDays, activeSuspension };
}

export function computeDetencaoPreviaEDomiciliariaDays(
  proc: JudicialProcess,
  anchorDetentionIso: string
): number {
  const priorIntervals: DetentionInterval[] = [];
  for (const iv of proc.detractionIntervals || []) {
    if (!iv?.startDate || !iv?.endDate) continue;
    if (iv.kind !== 'DETENCAO' && iv.kind !== 'DOMICILIARIA') continue;
    const s = normalizeIsoDateOnly(iv.startDate);
    const e = normalizeIsoDateOnly(iv.endDate);
    const clippedEnd = e > anchorDetentionIso ? anchorDetentionIso : e;
    if (diffDaysIso(s, clippedEnd) > 0) {
      priorIntervals.push({ startDate: s, endDate: clippedEnd, kind: iv.kind });
    }
  }
  return mergeCalendarIntervalsAndCountUniqueDays(priorIntervals).totalUniqueDays;
}

export function resolveEffectivePhaseStatus(
  proc: JudicialProcess,
  inmate?: Inmate
): ProcessPhaseStatus {
  if (proc.processPhaseStatus) {
    if (proc.processPhaseStatus === 'ABSORVIDO_CUMULO') return 'ABSORVIDO_CUMULO';
    if (proc.processPhaseStatus === 'SUSPENSO_EVASAO') return 'SUSPENSO_EVASAO';
    if (inmate?.custodyState === 'EVADIDO' && proc.isActive) return 'SUSPENSO_EVASAO';
    return proc.processPhaseStatus;
  }
  if (!proc.isActive && proc.cumuloTargetProcessId) return 'ABSORVIDO_CUMULO';
  if (inmate?.custodyState === 'EVADIDO' && proc.isActive) return 'SUSPENSO_EVASAO';
  if (proc.legalStatus === 'RECORRENTE') return 'PREVENTIVO_RECURSO';
  if (proc.legalStatus === 'PREVENTIVO' || proc.legalStatus === 'DETIDO') return 'PREVENTIVO_INSTRUCAO';
  return 'CONDENADO_ATIVO';
}

export function isPreventivePhaseStatus(
  phase: ProcessPhaseStatus
): phase is keyof typeof PREVENTIVE_PHASE_LIMITS {
  return phase in PREVENTIVE_PHASE_LIMITS;
}

/**
 * ALGORITMO A: PRISÃO PREVENTIVA (Art. 283.º CPPA — Lei n.º 39/20, n.os 1 a 6)
 * - Marcos base: 4m / 6m / 12m / 18m (não cumulativos entre fases)
 * - Especial complexidade (>5 anos + despacho): 6m / 8m / 14m / 20m
 * - Acréscimo de +4 meses nas hipóteses legais com despacho fundamentado
 * - Suspensão legal da contagem (internamento hospitalar, perícia médico-legal, evasão)
 * - Cômputo obrigatório de detenção prévia e prisão domiciliária
 */
export function computePreventiveDetentionEvaluation(
  proc: JudicialProcess,
  inmate?: Inmate,
  referenceDateIso?: string
): PreventiveDeadlineEvaluation | null {
  if (!proc.isActive || proc.legalStatus === 'EXTINTO') return null;

  let effectivePhase = resolveEffectivePhaseStatus(proc, inmate);
  const pausedForEscape =
    effectivePhase === 'SUSPENSO_EVASAO' || inmate?.custodyState === 'EVADIDO';

  if (effectivePhase === 'SUSPENSO_EVASAO') {
    if (proc.legalStatus === 'RECORRENTE') effectivePhase = 'PREVENTIVO_RECURSO';
    else if (proc.legalStatus === 'PREVENTIVO' || proc.legalStatus === 'DETIDO') {
      effectivePhase = 'PREVENTIVO_INSTRUCAO';
    } else return null;
  }

  if (!isPreventivePhaseStatus(effectivePhase)) return null;

  const spec = PREVENTIVE_PHASE_LIMITS[effectivePhase];
  const initialDetentionDate = normalizeIsoDateOnly(
    proc.initialDetentionDate ||
      proc.startDate ||
      inmate?.legal?.initialDetentionDate ||
      inmate?.admission?.admissionDate
  );

  const detencaoPreviaEDomiciliariaDias = computeDetencaoPreviaEDomiciliariaDays(
    proc,
    initialDetentionDate
  );
  const effectiveAnchorDate = addDaysIso(initialDetentionDate, -detencaoPreviaEDomiciliariaDias);

  const complexValidation = validateEspecialComplexidade({
    especialComplexidade: proc.especialComplexidade,
    maxAbstractPenaltyYears: proc.maxAbstractPenaltyYears,
    complexityDispatchRef: proc.complexityDispatchRef
  });
  const especialComplexidadeAllowed = Boolean(proc.especialComplexidade && complexValidation.allowed);

  const acrescimoValidation = validateAcrescimo4Meses({
    acrescimo4Meses: proc.acrescimo4Meses,
    acrescimo4MesesDispatchRef: proc.acrescimo4MesesDispatchRef
  });
  const acrescimo4MesesAllowed = Boolean(proc.acrescimo4Meses && acrescimoValidation.allowed);

  const baseMesesLimite = especialComplexidadeAllowed ? spec.complexMonths : spec.normalMonths;
  const mesesLimite = baseMesesLimite + (acrescimo4MesesAllowed ? 4 : 0);

  const diasFuga = Math.max(
    0,
    Math.floor(Number(proc.diasFuga ?? inmate?.legal?.diasFuga ?? 0))
  );

  const evalRefIso =
    pausedForEscape && proc.escapePausedAt
      ? normalizeIsoDateOnly(proc.escapePausedAt)
      : normalizeIsoDateOnly(referenceDateIso);

  const suspensionEval = computePreventiveSuspensionDays(
    proc.suspensaoPreventivaIntervals,
    proc.diasSuspensaoPreventiva || 0,
    evalRefIso
  );

  const baseDeadline = addMonthsIso(effectiveAnchorDate, mesesLimite);
  const dataVencimentoPp = addDaysIso(
    baseDeadline,
    diasFuga + suspensionEval.totalSuspendedDays
  );

  const daysRemaining = diffDaysIso(evalRefIso, dataVencimentoPp);

  let alertLevel: PreventiveSlaAlertLevel = 'NO_PRAZO';
  if (daysRemaining < 0) {
    alertLevel = 'EXCESSO_PRAZO';
  } else if (daysRemaining <= 5) {
    alertLevel = 'ALERTA_5D';
  } else if (daysRemaining <= 15) {
    alertLevel = 'ALERTA_15D';
  }

  const tacitMaintenanceBlocked =
    alertLevel === 'EXCESSO_PRAZO' && !proc.excessJudgeDecisionRef?.trim();

  return {
    processId: proc.processId,
    processNumber: proc.processNumber,
    phaseStatus: effectivePhase,
    targetMilestone: spec.target,
    initialDetentionDate,
    effectiveAnchorDate,
    detencaoPreviaEDomiciliariaDias,
    especialComplexidade: Boolean(proc.especialComplexidade),
    especialComplexidadeAllowed,
    acrescimo4Meses: Boolean(proc.acrescimo4Meses),
    acrescimo4MesesAllowed,
    baseMesesLimite,
    mesesLimite,
    diasFuga,
    diasSuspensaoLegal: suspensionEval.totalSuspendedDays,
    dataVencimentoPp,
    daysRemaining,
    alertLevel,
    pausedForEscape,
    suspendedLegalNow: Boolean(suspensionEval.activeSuspension),
    ...(suspensionEval.activeSuspension
      ? { suspendedLegalReason: suspensionEval.activeSuspension.reason }
      : {}),
    ...(proc.escapePausedAt ? { escapePausedAt: proc.escapePausedAt } : {}),
    tacitMaintenanceBlocked,
    canGenerateExcessOficio:
      alertLevel === 'ALERTA_15D' ||
      alertLevel === 'ALERTA_5D' ||
      alertLevel === 'EXCESSO_PRAZO',
    requiresDirectorRedAlert: alertLevel === 'ALERTA_5D' || alertLevel === 'EXCESSO_PRAZO',
    ...(proc.excessJudgeDecisionRef ? { excessJudgeDecisionRef: proc.excessJudgeDecisionRef } : {})
  };
}

export const NEXT_PHASE_BY_MILESTONE: Record<
  ProcessMilestoneTarget,
  { nextPhase: ProcessPhaseStatus; nextLegalStatus: 'PREVENTIVO' | 'RECORRENTE' | 'CONDENADO'; label: string }
> = {
  ACUSACAO: {
    nextPhase: 'PREVENTIVO_PRONUNCIA',
    nextLegalStatus: 'PREVENTIVO',
    label: 'Acusação Deduzida (Avança p/ Instrução Contraditória · 6m/8m)'
  },
  PRONUNCIA: {
    nextPhase: 'PREVENTIVO_JULGAMENTO',
    nextLegalStatus: 'PREVENTIVO',
    label: 'Despacho de Pronúncia (Avança p/ Julgamento · 12m/14m)'
  },
  CONDENACAO_1A: {
    nextPhase: 'PREVENTIVO_RECURSO',
    nextLegalStatus: 'RECORRENTE',
    label: 'Condenação em 1.ª Instância (Avança p/ Recurso · 18m/20m)'
  },
  TRANSITO_JULGADO: {
    nextPhase: 'CONDENADO_ATIVO',
    nextLegalStatus: 'CONDENADO',
    label: 'Trânsito em Julgado (Execução Definitiva de Pena)'
  }
};

/**
 * ALGORITMO B: LIQUIDAÇÃO DA PENA & FRAÇÕES (Arts. 59.º, 60.º, 63.º, 80.º CPA — Lei n.º 38/20)
 * - Desconto obrigatório de detenção, prisão preventiva e domiciliária (sem sobreposição)
 * - Marcos separados: 1/2 (piso 6m), 2/3, 5/6 (pena individual > 6 anos sem benefício prévio)
 * - Recálculo do remanescente em caso de revogação de LC (tempo fora em LC não conta como pena cumprida)
 * - Janela operacional interna configurável (padrão 60d) separada da concessão judicial
 */
export function computeSentenceLiquidation(
  input: {
    processId?: string;
    processNumber?: string;
    startDate: string;
    penaAnos: number;
    penaMeses: number;
    penaDias?: number;
    diasDetracao?: number;
    detractionIntervals?: DetentionInterval[];
    diasFuga?: number;
    diasPerdao?: number;
    crimeInadmissivelLc?: boolean;
    crimeGraveTwoThirds?: boolean;
    jaBeneficiouLcAntes?: boolean;
    reincidente?: boolean;
    consentimentoReclusoLc?: boolean;
    decisaoJudicialLcEstado?: 'PENDENTE' | 'CONCEDIDA' | 'NEGADA' | 'REVOGADA';
    paroleExitDate?: string;
    paroleRevokedAt?: string;
    lcPrepWindowDays?: number;
    pausedForEscape?: boolean;
    escapePausedAt?: string;
  },
  referenceDateIso?: string
): SentenceLiquidationEvaluation {
  const startDate = normalizeIsoDateOnly(input.startDate);
  const penaAnos = Math.max(0, Math.floor(Number(input.penaAnos) || 0));
  const rawMeses = Math.max(0, Math.floor(Number(input.penaMeses) || 0));
  const penaMeses =
    penaAnos > 0 && rawMeses >= penaAnos * 12 ? rawMeses - penaAnos * 12 : rawMeses;
  const penaDias = Math.max(0, Math.floor(Number(input.penaDias) || 0));

  const dataAfterYears = addYearsIso(startDate, penaAnos);
  const dataAfterMonths = addMonthsIso(dataAfterYears, penaMeses);
  const dataFimBruta = addDaysIso(dataAfterMonths, penaDias);
  const totalDiasPenaBruta = Math.max(0, diffDaysIso(startDate, dataFimBruta));

  const diasPerdao = Math.max(0, Math.floor(Number(input.diasPerdao) || 0));
  const totalDiasPena = Math.max(0, totalDiasPenaBruta - diasPerdao);

  const uniqueDetractionFromIntervals =
    input.detractionIntervals && input.detractionIntervals.length > 0
      ? mergeCalendarIntervalsAndCountUniqueDays(input.detractionIntervals).totalUniqueDays
      : 0;
  const diasDomiciliaria =
    input.detractionIntervals && input.detractionIntervals.length > 0
      ? mergeCalendarIntervalsAndCountUniqueDays(
          input.detractionIntervals.filter((iv) => iv.kind === 'DOMICILIARIA')
        ).totalUniqueDays
      : 0;
  const diasDetracao = Math.max(
    uniqueDetractionFromIntervals,
    Math.max(0, Math.floor(Number(input.diasDetracao) || 0))
  );
  const diasFuga = Math.max(0, Math.floor(Number(input.diasFuga) || 0));

  // Tempo fora em Liberdade Condicional revogada NÃO conta como cumprimento de pena
  let diasForaEmLcRevogada = 0;
  let revokedParoleRemainingDays: number | undefined;
  if (input.paroleExitDate?.trim() && input.paroleRevokedAt?.trim()) {
    const pExit = normalizeIsoDateOnly(input.paroleExitDate);
    const pRev = normalizeIsoDateOnly(input.paroleRevokedAt);
    diasForaEmLcRevogada = Math.max(0, diffDaysIso(pExit, pRev));
    const servedBeforeParole =
      Math.max(0, diffDaysIso(startDate, pExit) - diasFuga) + diasDetracao;
    revokedParoleRemainingDays = Math.max(0, totalDiasPena - servedBeforeParole);
  }

  const calcMarco = (fraction: number): string =>
    addDaysIso(
      startDate,
      Math.round(totalDiasPena * fraction) - diasDetracao + diasFuga + diasForaEmLcRevogada
    );

  const dataTermoPena = addDaysIso(
    startDate,
    totalDiasPena - diasDetracao + diasFuga + diasForaEmLcRevogada
  );

  const isExactOrUnderSixMonths =
    penaAnos === 0 &&
    (penaMeses < 6 || (penaMeses === 6 && penaDias === 0)) &&
    totalDiasPena <= 186;
  const dataLicenca14 =
    totalDiasPena > 180 && !isExactOrUnderSixMonths ? calcMarco(0.25) : null;

  const pausedForEscape = Boolean(input.pausedForEscape);
  const refIso = pausedForEscape && input.escapePausedAt
    ? normalizeIsoDateOnly(input.escapePausedAt)
    : normalizeIsoDateOnly(referenceDateIso);

  const eligibleLicense14Today = Boolean(
    !pausedForEscape && dataLicenca14 && refIso >= dataLicenca14
  );

  // Piso de 6 meses na LC já descontada a detração
  const sixMonthsPlusDate = addMonthsIso(startDate, 6);
  const sixMonthFloorDays = Math.max(180, diffDaysIso(startDate, sixMonthsPlusDate));
  const floor6mDate = addDaysIso(sixMonthsPlusDate, -diasDetracao + diasFuga + diasForaEmLcRevogada);

  const sixYearsDays = diffDaysIso(startDate, addYearsIso(startDate, 6));
  const penaSuperior6Anos = totalDiasPena > sixYearsDays;

  const elapsedSinceStart = Math.max(0, diffDaysIso(startDate, refIso) - diasForaEmLcRevogada);
  const effectiveServedDays = Math.max(0, elapsedSinceStart - diasFuga) + diasDetracao;

  const rawHalf = totalDiasPena > sixMonthFloorDays ? calcMarco(0.5) : null;
  const rawTwoThirds = totalDiasPena > sixMonthFloorDays ? calcMarco(2 / 3) : null;
  const rawFiveSixths = penaSuperior6Anos ? calcMarco(5 / 6) : null;

  const dataLc12 = rawHalf ? (rawHalf >= floor6mDate ? rawHalf : floor6mDate) : null;
  const dataLc23 = rawTwoThirds ? (rawTwoThirds >= floor6mDate ? rawTwoThirds : floor6mDate) : null;
  const dataLc56Individual = rawFiveSixths
    ? rawFiveSixths >= floor6mDate
      ? rawFiveSixths
      : floor6mDate
    : null;

  let dataLc: string | null = null;
  let lcRuleApplied: SentenceLiquidationEvaluation['lcRuleApplied'] = 'NORMAL_MAX_HALF_6M';
  let marcoLcAplicavel: SentenceLiquidationEvaluation['marcoLcAplicavel'] = '1/2';
  let lcBlockedReason: string | undefined;

  if (input.crimeInadmissivelLc) {
    dataLc = null;
    lcRuleApplied = 'VEDADA_ART_63';
    marcoLcAplicavel = 'VEDADA_ART_63';
    lcBlockedReason =
      'Liberdade Condicional vedada pelo Art. 63.º CP (genocídio, homicídio qualificado, crime sexual c/ menor <14 ou segurança do Estado).';
  } else if (totalDiasPena <= sixMonthFloorDays) {
    dataLc = null;
    lcRuleApplied = 'PENA_ATE_6M_NAO_APLICA';
    marcoLcAplicavel = 'NAO_APLICA';
    lcBlockedReason =
      'Pena igual ou inferior a 6 meses não comporta Liberdade Condicional (piso mínimo efetivo de 6 meses — Art. 59.º CP).';
  } else if (penaSuperior6Anos) {
    dataLc = dataLc56Individual;
    lcRuleApplied = 'FIVE_SIXTHS_GT_6Y';
    marcoLcAplicavel = '5/6';
  } else if (input.crimeGraveTwoThirds || input.reincidente || input.jaBeneficiouLcAntes) {
    dataLc = dataLc23;
    lcRuleApplied = 'GRAVE_2_3';
    marcoLcAplicavel = '2/3';
  } else {
    dataLc = dataLc12;
    lcRuleApplied = 'NORMAL_MAX_HALF_6M';
    marcoLcAplicavel = '1/2';
  }

  const decisaoJudicialLcEstado = input.decisaoJudicialLcEstado || 'PENDENTE';
  const hasActiveLcRevocation = decisaoJudicialLcEstado === 'REVOGADA';

  const lcPrepWindowDays = Math.max(
    1,
    Math.min(180, Math.floor(Number(input.lcPrepWindowDays) || DEFAULT_LC_OPERATIONAL_PREP_DAYS))
  );
  const daysToLc = dataLc !== null ? diffDaysIso(refIso, dataLc) : null;
  const inLcPrepWindow = Boolean(
    !pausedForEscape &&
      !hasActiveLcRevocation &&
      dataLc !== null &&
      daysToLc !== null &&
      daysToLc <= lcPrepWindowDays &&
      !input.crimeInadmissivelLc
  );

  const consentimentoReclusoExigido = dataLc !== null && !input.crimeInadmissivelLc;
  const consentimentoReclusoRegistado = Boolean(input.consentimentoReclusoLc);

  const eligibleLcToday = Boolean(
    !pausedForEscape &&
      !hasActiveLcRevocation &&
      dataLc !== null &&
      refIso >= dataLc &&
      effectiveServedDays >= sixMonthFloorDays
  );

  if (hasActiveLcRevocation && !lcBlockedReason) {
    lcBlockedReason =
      'Liberdade Condicional revogada (Art. 64.º CPA): tempo decorrido em liberdade não é descontado na pena e nova concessão exige decisão judicial expressa.';
  } else if (!eligibleLcToday && !lcBlockedReason && dataLc !== null) {
    if (pausedForEscape) {
      lcBlockedReason = 'Processo suspenso por evasão ativa.';
    } else if (effectiveServedDays < sixMonthFloorDays) {
      lcBlockedReason = `Piso mínimo de 6 meses de cumprimento efetivo não atingido (${effectiveServedDays}/${sixMonthFloorDays} dias c/ detração).`;
    } else {
      lcBlockedReason = `Fração legal (${marcoLcAplicavel}) só é atingida em ${dataLc}.`;
    }
  } else if (eligibleLcToday && consentimentoReclusoExigido && !consentimentoReclusoRegistado) {
    lcBlockedReason = 'Elegibilidade calculada atingida, mas exige consentimento expresso do recluso (Art. 59.º CP) e decisão do Tribunal.';
  }

  return {
    ...(input.processId ? { processId: input.processId } : {}),
    ...(input.processNumber ? { processNumber: input.processNumber } : {}),
    startDate,
    penaAnos,
    penaMeses,
    penaDias,
    dataFimBruta,
    totalDiasPenaBruta,
    diasPerdao,
    totalDiasPena,
    diasDetracao,
    diasDomiciliaria,
    diasFuga,
    effectiveServedDays,
    sixMonthFloorDays,
    dataTermoPena,
    dataLicenca14,
    eligibleLicense14Today,
    dataLc12,
    dataLc23,
    dataLc56Individual,
    marcoLcAplicavel,
    dataLc,
    eligibleLcToday,
    inLcPrepWindow,
    lcPrepWindowDays,
    daysToLc,
    consentimentoReclusoExigido,
    consentimentoReclusoRegistado,
    decisaoJudicialLcEstado,
    ...(revokedParoleRemainingDays !== undefined ? { revokedParoleRemainingDays } : {}),
    lcRuleApplied,
    ...(lcBlockedReason ? { lcBlockedReason } : {}),
    ...(dataLc23 ? { twoThirdsDate: dataLc23 } : {}),
    pausedForEscape
  };
}

/**
 * EXECUÇÃO SUCESSIVA (Múltiplas Penas sem Cúmulo — Art. 60.º CP)
 * Interrompe contagem da Pena 1 em data_lc(Pena 1) -> inicia Pena 2.
 * Teto máximo obrigatório para apreciação de LC = 5/6 da soma das penas.
 */
export function computeSuccessiveExecutionPlan(
  processes: JudicialProcess[],
  inmate?: Inmate,
  referenceDateIso?: string
): SuccessiveExecutionEvaluation {
  const activeCondemned = processes
    .filter(
      (p) =>
        p.isActive &&
        p.legalStatus !== 'EXTINTO' &&
        p.processPhaseStatus !== 'ABSORVIDO_CUMULO' &&
        (p.legalStatus === 'CONDENADO' || p.legalStatus === 'TRANSITO_EM_JULGADO')
    )
    .sort((a, b) => (a.startDate || '').localeCompare(b.startDate || ''));

  if (activeCondemned.length < 2) {
    return {
      isSuccessive: false,
      steps: [],
      sumTotalDiasPena: 0,
      sumExceeds6Years: false,
      uniqueDetractionDays: 0,
      totalEscapeDays: 0,
      totalPardonDays: 0,
      fiveSixthsCapDate: null,
      fiveSixthsCapReached: false,
      combinedEndDate: null,
      hasInadmissibleLcCrime: false
    };
  }

  const refIso = normalizeIsoDateOnly(referenceDateIso);
  const pausedForEscape = inmate?.custodyState === 'EVADIDO';
  const uniqueDetraction = computeUniqueDetractionForProcesses(
    activeCondemned,
    inmate?.legal?.diasDetracao || 0
  );
  const totalEscapeDays = computeUniqueEscapeDaysForProcesses(
    activeCondemned,
    inmate?.legal?.diasFuga || 0
  );

  const revokedIntervals: DetentionInterval[] = [];
  for (const proc of activeCondemned) {
    if (proc.paroleDate?.trim() && proc.revokedAt?.trim()) {
      const pExit = normalizeIsoDateOnly(proc.paroleDate);
      const pRev = normalizeIsoDateOnly(proc.revokedAt);
      if (diffDaysIso(pExit, pRev) > 0) {
        revokedIntervals.push({ startDate: pExit, endDate: pRev });
      }
    }
  }
  const totalRevokedParoleDaysOut =
    mergeCalendarIntervalsAndCountUniqueDays(revokedIntervals).totalUniqueDays;
  const hasActiveLcRevocation = activeCondemned.some(
    (p) => p.decisaoJudicialLc?.estado === 'REVOGADA' || p.estadoLc === 'REVOGADA'
  );

  const steps: SuccessiveExecutionStep[] = [];
  let rollingStart = normalizeIsoDateOnly(
    activeCondemned[0].startDate || inmate?.admission?.sentenceCountStartDate || inmate?.admission?.admissionDate
  );
  let sumTotalDiasPena = 0;
  let totalPardonDays = 0;
  let hasInadmissibleLcCrime = false;

  activeCondemned.forEach((proc, idx) => {
    const isFirst = idx === 0;
    const stepDetraction = isFirst ? uniqueDetraction.totalUniqueDays : 0;
    const stepEscape = isFirst ? totalEscapeDays : 0;
    const liq = computeSentenceLiquidation(
      {
        processId: proc.processId,
        processNumber: proc.processNumber,
        startDate: rollingStart,
        penaAnos: proc.totalSentenceYears,
        penaMeses: proc.totalSentenceMonths,
        penaDias: proc.totalSentenceDays,
        diasDetracao: stepDetraction,
        diasFuga: stepEscape,
        diasPerdao: proc.diasPerdao,
        crimeInadmissivelLc: proc.crimeInadmissivelLc,
        crimeGraveTwoThirds: proc.crimeGraveTwoThirds,
        jaBeneficiouLcAntes: Boolean(proc.jaBeneficiouLcAntes || proc.revokedAt),
        reincidente: proc.reincidente,
        consentimentoReclusoLc: proc.consentimentoReclusoLc,
        decisaoJudicialLcEstado: proc.decisaoJudicialLc?.estado,
        paroleExitDate: proc.paroleDate,
        paroleRevokedAt: proc.revokedAt,
        pausedForEscape
      },
      refIso
    );
    if (proc.crimeInadmissivelLc) hasInadmissibleLcCrime = true;
    sumTotalDiasPena += liq.totalDiasPena;
    totalPardonDays += liq.diasPerdao;

    const stopReason: 'DATA_LC' | 'TERMO_PENA' = liq.dataLc ? 'DATA_LC' : 'TERMO_PENA';
    const stopAtDate = liq.dataLc || liq.dataTermoPena;

    steps.push({
      processId: proc.processId,
      processNumber: proc.processNumber,
      startDate: rollingStart,
      stopAtDate,
      stopReason,
      totalDiasPena: liq.totalDiasPena,
      dataLc: liq.dataLc,
      dataTermoPena: liq.dataTermoPena
    });

    rollingStart = stopAtDate;
  });

  const earliestStart = steps[0].startDate;
  const sixYearsFromEarliestDays = diffDaysIso(earliestStart, addYearsIso(earliestStart, 6));
  const sumExceeds6Years = sumTotalDiasPena > sixYearsFromEarliestDays;
  const fiveSixthsCapDate =
    sumExceeds6Years &&
    sumTotalDiasPena > 0 &&
    !hasActiveLcRevocation &&
    !hasInadmissibleLcCrime
      ? addDaysIso(
          earliestStart,
          Math.round(sumTotalDiasPena * (5 / 6)) -
            uniqueDetraction.totalUniqueDays +
            totalEscapeDays +
            totalRevokedParoleDaysOut
        )
      : null;

  const combinedEndDate =
    sumTotalDiasPena > 0
      ? addDaysIso(
          earliestStart,
          sumTotalDiasPena -
            uniqueDetraction.totalUniqueDays +
            totalEscapeDays +
            totalRevokedParoleDaysOut
        )
      : null;

  const fiveSixthsCapReached = Boolean(
    !pausedForEscape &&
      !hasActiveLcRevocation &&
      !hasInadmissibleLcCrime &&
      sumExceeds6Years &&
      fiveSixthsCapDate &&
      refIso >= fiveSixthsCapDate
  );

  return {
    isSuccessive: true,
    steps,
    sumTotalDiasPena,
    sumExceeds6Years,
    uniqueDetractionDays: uniqueDetraction.totalUniqueDays,
    totalEscapeDays,
    totalPardonDays,
    fiveSixthsCapDate,
    fiveSixthsCapReached,
    combinedEndDate,
    hasInadmissibleLcCrime,
    hasActiveLcRevocation,
    totalRevokedParoleDaysOut
  };
}

/**
 * Recálculo por revogação de Liberdade Condicional (Art. 64.º CPA):
 * O tempo decorrido em liberdade condicional revogada NÃO conta como cumprimento de pena.
 */
export function computeRevokedParoleLiquidation(
  input: Parameters<typeof computeSentenceLiquidation>[0],
  paroleExitDate: string,
  paroleRevokedAt: string
): {
  remainingDays: number;
  daysOutOnParoleNotCounted: number;
  newDataTermoPena: string;
  evaluation: SentenceLiquidationEvaluation;
} {
  const pExit = normalizeIsoDateOnly(paroleExitDate);
  const pRev = normalizeIsoDateOnly(paroleRevokedAt);
  const daysOutOnParoleNotCounted = Math.max(0, diffDaysIso(pExit, pRev));
  const evaluation = computeSentenceLiquidation(
    {
      ...input,
      jaBeneficiouLcAntes: true,
      paroleExitDate: pExit,
      paroleRevokedAt: pRev,
      decisaoJudicialLcEstado: 'REVOGADA'
    },
    pRev
  );
  const remainingDays =
    evaluation.revokedParoleRemainingDays ??
    Math.max(0, evaluation.totalDiasPena - evaluation.effectiveServedDays);
  const newDataTermoPena = addDaysIso(pRev, remainingDays);
  return {
    remainingDays,
    daysOutOnParoleNotCounted,
    newDataTermoPena,
    evaluation
  };
}

/**
 * ALGORITMO C: VALIDAÇÃO DE CÚMULO JURÍDICO (Art. 78.º CP)
 * Valida: MAX(penas_parcelares) <= pena_unica <= MIN(SUM(penas_parcelares), 35 anos)
 * e calcula detração sem sobreposição (Ajuste #1).
 */
export function validateCumuloJuridico(
  processes: JudicialProcess[],
  selectedProcessIds: string[],
  proposed: {
    penaAnos: number;
    penaMeses: number;
    penaDias?: number;
    startDate?: string;
  }
): CumuloValidationResult {
  const errors: string[] = [];
  const selected = processes.filter((p) => selectedProcessIds.includes(p.processId));

  if (selected.length < 2) {
    errors.push('Selecione pelo menos 2 processos condenatórios ativos para realizar Cúmulo Jurídico.');
  }

  for (const proc of selected) {
    if (!proc.isActive || proc.legalStatus === 'EXTINTO' || proc.processPhaseStatus === 'ABSORVIDO_CUMULO') {
      errors.push(`Processo ${proc.processNumber} não está ativo para cúmulo.`);
    }
    if (proc.legalStatus !== 'CONDENADO' && proc.legalStatus !== 'TRANSITO_EM_JULGADO') {
      errors.push(
        `Processo ${proc.processNumber} encontra-se em ${proc.legalStatus}; apenas penas condenatórias transitadas/ativas integram Cúmulo Jurídico.`
      );
    }
  }

  const anchorDate = normalizeIsoDateOnly(
    proposed.startDate || selected[0]?.startDate || todayIsoDate()
  );

  const parcelarDaysList = selected.map((p) => {
    const liq = computeSentenceLiquidation({
      startDate: anchorDate,
      penaAnos: p.totalSentenceYears,
      penaMeses: p.totalSentenceMonths,
      penaDias: p.totalSentenceDays,
      diasPerdao: p.diasPerdao
    });
    return liq.totalDiasPenaBruta;
  });

  const minAllowedDays = parcelarDaysList.length > 0 ? Math.max(...parcelarDaysList) : 0;
  const sumParcelarDays = parcelarDaysList.reduce((acc, d) => acc + d, 0);
  const cap35YearsDays = diffDaysIso(anchorDate, addYearsIso(anchorDate, 35));
  const maxAllowedDays = Math.min(sumParcelarDays, cap35YearsDays);

  const proposedLiq = computeSentenceLiquidation({
    startDate: anchorDate,
    penaAnos: proposed.penaAnos,
    penaMeses: proposed.penaMeses,
    penaDias: proposed.penaDias || 0
  });
  const proposedDays = proposedLiq.totalDiasPenaBruta;

  if (proposedDays <= 0) {
    errors.push('Indique uma pena única válida superior a zero.');
  } else if (selected.length >= 2) {
    if (proposedDays < minAllowedDays) {
      errors.push(
        `Violação Art. 78.º CP: a pena única (${proposedDays}d) não pode ser inferior à pena parcelar mais grave (${minAllowedDays}d).`
      );
    }
    if (proposedDays > maxAllowedDays) {
      errors.push(
        `Violação Art. 78.º CP: a pena única (${proposedDays}d) excede o limite legal máximo (${maxAllowedDays}d = MIN(soma das parcelares, 35 anos)).`
      );
    }
  }

  const mergedDetraction = computeUniqueDetractionForProcesses(selected);
  const totalEscapeDays = computeUniqueEscapeDaysForProcesses(selected);

  return {
    valid: errors.length === 0,
    errors,
    minAllowedDays,
    maxAllowedDays,
    proposedDays,
    sumParcelarDays,
    cap35YearsDays,
    uniqueDetractionDays: mergedDetraction.totalUniqueDays,
    mergedIntervals: mergedDetraction.mergedIntervals,
    totalEscapeDays
  };
}

/**
 * Resumo operacional completo da FUR para badges de estado e bloqueios condicionais de botões.
 */
export function evaluateInmatePenalDeadlinesSummary(
  inmate: Inmate,
  processes: JudicialProcess[] = [],
  referenceDateIso?: string,
  lcPrepWindowDays = DEFAULT_LC_OPERATIONAL_PREP_DAYS
): InmatePenalDeadlinesSummary {
  const refIso = normalizeIsoDateOnly(referenceDateIso);
  const activeProcs = processes.filter(
    (p) => p.isActive && p.legalStatus !== 'EXTINTO' && p.processPhaseStatus !== 'ABSORVIDO_CUMULO'
  );

  const effectiveProcs: JudicialProcess[] =
    activeProcs.length > 0
      ? activeProcs
      : inmate.consolidatedLegalStatus !== 'EXTINTO'
      ? [
          {
            processId: `virtual-${inmate.inmateId}`,
            inmateId: inmate.inmateId,
            provinceId: inmate.provinceId,
            establishmentId: inmate.establishmentId,
            processNumber: inmate.admission?.processNumber || inmate.profile.matricula,
            courtName: inmate.admission?.courtName || 'Tribunal',
            crimeCategory: inmate.legal.crimeCategory,
            penalCodeArticle: inmate.legal.penalCodeArticle,
            legalStatus: inmate.consolidatedLegalStatus || inmate.legal.legalStatus,
            initialDetentionDate:
              inmate.legal.initialDetentionDate || inmate.admission?.admissionDate,
            totalSentenceYears: inmate.legal.totalSentenceYears,
            totalSentenceMonths: inmate.legal.totalSentenceMonths,
            totalSentenceDays: inmate.legal.totalSentenceDays,
            diasDetracao: inmate.legal.diasDetracao,
            detractionIntervals: inmate.legal.detractionIntervals,
            diasFuga: inmate.legal.diasFuga,
            diasPerdao: inmate.legal.diasPerdao,
            crimeInadmissivelLc: inmate.legal.crimeInadmissivelLc,
            crimeGraveTwoThirds: inmate.legal.crimeGraveTwoThirds,
            startDate:
              inmate.admission?.sentenceCountStartDate ||
              inmate.admission?.admissionDate ||
              refIso,
            isActive: true,
            updatedAt: inmate.updatedAt || refIso,
            updatedBy: inmate.updatedBy || 'Sistema'
          }
        ]
      : [];

  const preventiveEvaluations = effectiveProcs
    .map((p) => computePreventiveDetentionEvaluation(p, inmate, refIso))
    .filter((ev): ev is PreventiveDeadlineEvaluation => ev !== null)
    .sort((a, b) => a.daysRemaining - b.daysRemaining);

  const primaryPreventive = preventiveEvaluations[0];

  const condemnedProcs = effectiveProcs.filter(
    (p) => p.legalStatus === 'CONDENADO' || p.legalStatus === 'TRANSITO_EM_JULGADO'
  );

  const uniqueDetraction = computeUniqueDetractionForProcesses(
    effectiveProcs,
    inmate.legal?.diasDetracao || 0
  );
  const totalEscapeDays = computeUniqueEscapeDaysForProcesses(
    effectiveProcs,
    inmate.legal?.diasFuga || 0
  );
  const procPardonSum = effectiveProcs.reduce(
    (sum, p) => sum + Math.max(0, Math.floor(Number(p.diasPerdao) || 0)),
    0
  );
  const totalPardonDays =
    procPardonSum > 0
      ? procPardonSum
      : Math.max(0, Math.floor(Number(inmate.legal?.diasPerdao) || 0));

  const pausedForEscape = inmate.custodyState === 'EVADIDO';

  let primaryLiquidation: SentenceLiquidationEvaluation | undefined;
  if (condemnedProcs.length > 0) {
    const leadProc = condemnedProcs[0];
    primaryLiquidation = computeSentenceLiquidation(
      {
        processId: leadProc.processId,
        processNumber: leadProc.processNumber,
        startDate:
          leadProc.startDate ||
          inmate.admission?.sentenceCountStartDate ||
          inmate.admission?.admissionDate ||
          refIso,
        penaAnos: leadProc.totalSentenceYears,
        penaMeses: leadProc.totalSentenceMonths,
        penaDias: leadProc.totalSentenceDays,
        diasDetracao: leadProc.diasDetracao ?? uniqueDetraction.totalUniqueDays,
        detractionIntervals: leadProc.detractionIntervals,
        diasFuga: leadProc.diasFuga ?? totalEscapeDays,
        diasPerdao: leadProc.diasPerdao ?? inmate.legal?.diasPerdao,
        crimeInadmissivelLc: leadProc.crimeInadmissivelLc ?? inmate.legal?.crimeInadmissivelLc,
        crimeGraveTwoThirds: leadProc.crimeGraveTwoThirds ?? inmate.legal?.crimeGraveTwoThirds,
        jaBeneficiouLcAntes: leadProc.jaBeneficiouLcAntes,
        reincidente: leadProc.reincidente,
        consentimentoReclusoLc: leadProc.consentimentoReclusoLc,
        decisaoJudicialLcEstado: leadProc.decisaoJudicialLc?.estado,
        paroleExitDate: leadProc.paroleDate,
        paroleRevokedAt: leadProc.revokedAt,
        lcPrepWindowDays,
        pausedForEscape: pausedForEscape || leadProc.processPhaseStatus === 'SUSPENSO_EVASAO',
        escapePausedAt: leadProc.escapePausedAt
      },
      refIso
    );
  }

  const successiveEvaluation = computeSuccessiveExecutionPlan(effectiveProcs, inmate, refIso);

  const anyArt63Inadmissible =
    condemnedProcs.some((p) => Boolean(p.crimeInadmissivelLc)) ||
    Boolean(inmate.legal?.crimeInadmissivelLc);

  const badges: InmatePenalDeadlinesSummary['badges'] = [];

  if (pausedForEscape) {
    badges.push({ code: 'SUSPENSO_EVASAO', label: 'SUSPENSO · EVASÃO', tone: 'danger' });
  }

  if (primaryPreventive) {
    if (primaryPreventive.alertLevel === 'EXCESSO_PRAZO') {
      badges.push({ code: 'EXCESSO_PP', label: 'EXCESSO PP', tone: 'danger' });
    } else if (primaryPreventive.alertLevel === 'ALERTA_5D') {
      badges.push({ code: 'ALERTA_5D', label: 'ALERTA 5D', tone: 'danger' });
    } else if (primaryPreventive.alertLevel === 'ALERTA_15D') {
      badges.push({ code: 'ALERTA_15D', label: 'ALERTA 15D', tone: 'warn' });
    } else {
      badges.push({ code: 'NO_PRAZO', label: 'NO PRAZO', tone: 'ok' });
    }
  }

  const hasActiveLcRevocation = condemnedProcs.some(
    (p) => p.decisaoJudicialLc?.estado === 'REVOGADA' || p.estadoLc === 'REVOGADA'
  );

  const lastSuccessiveStep =
    successiveEvaluation.isSuccessive && successiveEvaluation.steps.length > 0
      ? successiveEvaluation.steps[successiveEvaluation.steps.length - 1]
      : null;
  const successiveLcEligible = Boolean(
    successiveEvaluation.isSuccessive &&
      !anyArt63Inadmissible &&
      !successiveEvaluation.hasInadmissibleLcCrime &&
      !hasActiveLcRevocation &&
      !successiveEvaluation.hasActiveLcRevocation &&
      (successiveEvaluation.fiveSixthsCapReached ||
        (lastSuccessiveStep && refIso >= lastSuccessiveStep.stopAtDate))
  );

  const canInstructLc = Boolean(
    !pausedForEscape &&
      !anyArt63Inadmissible &&
      !hasActiveLcRevocation &&
      primaryLiquidation &&
      primaryLiquidation.lcRuleApplied !== 'VEDADA_ART_63' &&
      (successiveEvaluation.isSuccessive ? successiveLcEligible : primaryLiquidation.eligibleLcToday)
  );

  if (primaryLiquidation) {
    if (anyArt63Inadmissible || primaryLiquidation.lcRuleApplied === 'VEDADA_ART_63') {
      badges.push({ code: 'LC_VEDADA_ART_63', label: 'LC VEDADA (ART. 63)', tone: 'danger' });
    } else if (canInstructLc) {
      badges.push({ code: 'ELEGIVEL_LC', label: 'ELEGÍVEL LC', tone: 'ok' });
    }
    if (primaryLiquidation.eligibleLicense14Today) {
      badges.push({ code: 'ELEGIVEL_LICENCA_1_4', label: 'ELEGÍVEL LICENÇA 1/4', tone: 'info' });
    }
  }

  if (successiveEvaluation.isSuccessive) {
    badges.push({
      code: 'SUCESSIVA_5_6',
      label: successiveEvaluation.sumExceeds6Years && successiveEvaluation.fiveSixthsCapDate
        ? `SUCESSIVA (5/6: ${successiveEvaluation.fiveSixthsCapDate})`
        : 'EXECUÇÃO SUCESSIVA (ART. 60.º)',
      tone: successiveEvaluation.fiveSixthsCapReached ? 'warn' : 'info'
    });
  }

  const resolvedLcBlockReason = anyArt63Inadmissible
    ? 'Liberdade Condicional vedada pelo Art. 63.º CP em processo condenatório ativo.'
    : hasActiveLcRevocation
    ? 'Liberdade Condicional revogada (Art. 64.º CPA): exige cumprimento do remanescente sem contagem do tempo fora e nova decisão judicial.'
    : successiveEvaluation.isSuccessive && !successiveLcEligible
    ? `Execução sucessiva (Art. 60.º CP): LC só após cumprimento sucessivo das frações${
        successiveEvaluation.sumExceeds6Years && successiveEvaluation.fiveSixthsCapDate
          ? ` ou teto 5/6 (${successiveEvaluation.fiveSixthsCapDate})`
          : ''
      }.`
    : primaryLiquidation?.lcBlockedReason;

  const awaitingTransitOrGuide = effectiveProcs.some(
    (p) =>
      p.isActive &&
      (p.legalStatus === 'RECORRENTE' ||
        Boolean(p.hasPendingAppeal || p.transitoEmJulgado?.hasPendingAppeal) ||
        (p.legalStatus === 'CONDENADO' &&
          p.transitoEmJulgado?.transitado === false &&
          !p.guiaExecucaoRef?.trim() &&
          !p.transitoEmJulgado?.guiaExecucaoRef?.trim()))
  );

  if (awaitingTransitOrGuide) {
    badges.push({ code: 'AGUARDA_TRANSITO', label: 'AGUARDA TRÂNSITO / GUIA', tone: 'warn' });
  }

  return {
    referenceDate: refIso,
    badges,
    preventiveEvaluations,
    ...(primaryPreventive ? { primaryPreventive } : {}),
    ...(primaryLiquidation ? { primaryLiquidation } : {}),
    ...(successiveEvaluation.isSuccessive ? { successiveEvaluation } : {}),
    uniqueDetractionDays: uniqueDetraction.totalUniqueDays,
    totalEscapeDays,
    totalPardonDays,
    canRequestLicense14: Boolean(primaryLiquidation?.eligibleLicense14Today && !pausedForEscape),
    canInstructLc,
    ...(resolvedLcBlockReason && !canInstructLc ? { lcBlockReason: resolvedLcBlockReason } : {}),
    awaitingTransitOrGuide,
    mustGenerateExcessPpOficio: preventiveEvaluations.some((p) => p.canGenerateExcessOficio),
    excessPpBlocked: preventiveEvaluations.some((p) => p.tacitMaintenanceBlocked),
    needsDirectorRedAlert: preventiveEvaluations.some((p) => p.requiresDirectorRedAlert)
  };
}
