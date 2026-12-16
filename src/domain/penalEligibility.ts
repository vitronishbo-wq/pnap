import {
  getCpaArticleByNumber,
  type CpaArticleEntry,
  type CpaImputationRule,
  type CpaLegalFamilyCode,
} from '../data/cpaAngola2020';
import type { CrimeFamilyCode } from '../types/pnap';
import {
  findCpaEntryFromFreeText,
  isCpaPendingQuarantined,
} from './penalClassification';

/**
 * PNAP — Módulo 3: Motor de Elegibilidade Penal (Liberdade Condicional)
 *
 * Fundamentação exclusiva: Código Penal Angolano (Lei n.º 38/20, de 11 de Novembro,
 * consolidada com a Lei n.º 12/24, de 4 de Julho — Parte Geral, Secção IV):
 *  - Art. 59.º: Pressupostos e duração (n.os 1 a 6)
 *  - Art. 60.º: Execução sucessiva de várias penas (n.os 1 a 4)
 *  - Art. 61.º: Regime (remissão arts. 52.º e 53.º als. a), b), c))
 *  - Art. 62.º: Revogação e extinção da liberdade condicional
 *  - Art. 63.º: Inadmissibilidade de liberdade condicional
 *
 * Princípio de separação:
 *  - `calculatedEligibility` exprime exclusivamente elegibilidade técnica calculada.
 *  - `requiresJudicialGrant` é sempre `true` (a concessão compete exclusivamente ao Tribunal).
 */

export const CPA_ART_63_1_AUTO_INADMISSIBLE_ARTICLES: readonly number[] = [
  148, // Homicídio qualificado em razão dos meios (Art. 63.º, n.º 1, al. c)
  149, // Homicídio qualificado em razão dos motivos (Art. 63.º, n.º 1, al. c)
  150, // Homicídio qualificado em razão da qualidade da vítima (Art. 63.º, n.º 1, al. c)
  192, // Abuso sexual de menor de 14 anos (Art. 63.º, n.º 1, al. d)
] as const;

export const CPA_SEXUAL_ARTICLES_REQUIRING_AGE_CHECK: readonly number[] = [
  182, // Agressão sexual
  183, // Agressão sexual com penetração
  194, // Abuso sexual de menor dependente
  195, // Lenocínio de menores
  196, // Tráfico sexual de menores
  197, // Recurso a prostituição de menores
  198, // Pornografia infantil
  199, // Agravação (crimes sexuais)
] as const;

export const CPA_FAMILIES_CRIMES_CONTRA_PESSOAS: readonly CpaLegalFamilyCode[] = [
  'VIDA',
  'VIDA_INTRAUTERINA',
  'INTEGRIDADE_FISICA',
  'LIBERDADE_PESSOAL',
  'LIBERDADE_AUTODETERMINACAO_SEXUAL',
  'PERIGO_VIDA_SAUDE',
  'FE_PUBLICA_ORDEM_PROFISSIONAL',
  'DIGNIDADE_IGUALDADE',
  'HONRA',
  'RESPEITO_MORTOS',
  'LIBERDADE_IMPRENSA',
  'PRIVACIDADE_DOMICILIO_SEGREDO',
  'LIBERDADE_GARANTIAS_PESSOAIS',
] as const;

export type EligibilityWarningCode =
  | 'AGE_VERIFICATION_UNDER_14'
  | 'CPA_ARTICLE_PENDING'
  | 'ART_297_SPECIAL_LAW'
  | 'ART_63_2_PENDING_LITERAL_REVIEW'
  | 'ART_63_2_FACTUAL_OR_THRESHOLD_CHECK'
  | 'ART_59_5_PENDING_LITERAL_CLAUSE'
  | 'OUT_OF_CATALOG_CRIME'
  | 'MANUAL_FLAG_CONFLICT'
  | 'AUXILIARY_REINCIDENTE_PROGNOSIS';

export interface EligibilityWarning {
  readonly code: EligibilityWarningCode;
  readonly severity: 'INFO' | 'WARNING' | 'CRITICAL_CHECK';
  readonly message: string;
  readonly legalRef?: string;
}

export type ParoleInadmissibilityStatus =
  | 'ADMISSIBLE'
  | 'INADMISSIBLE_ART_63'
  | 'REQUIRES_FACTUAL_OR_LITERAL_CHECK';

export interface CrimeParoleClassificationInput {
  readonly articleNumber?: number | null;
  readonly entry?: CpaArticleEntry | null;
  readonly rule?: CpaImputationRule | null;
  readonly crimeText?: string;
  readonly penalArticleText?: string;
  readonly legacyCrimeFamily?: CrimeFamilyCode | string | null;
  /** Pena aplicada na condenação para aferição dos limiares do Art. 63.º, n.º 2, als. c)–f) */
  readonly penaAplicadaAnos?: number;
  readonly penaAplicadaMeses?: number;
  readonly penaAplicadaDias?: number;
  /** Alternativa compatível vinda de avaliação de processo */
  readonly penaAnos?: number;
  readonly penaMeses?: number;
  readonly penaDias?: number;
  /** Indica pena única resultante de cúmulo jurídico (impede bloqueio automático por limiar agregado) */
  readonly penaEmCumuloJuridico?: boolean;
  /** Art. 63.º, n.º 2, al. a) / Art. 331.º CPA: confirma ataque contra a VIDA (vs. integridade física) */
  readonly art331AtentadoVida?: boolean;
  /** Art. 63.º, n.º 2, al. d) / Art. 329.º, n.º 2 CPA: confirma modalidade armada / motim armado */
  readonly art329RebeliaoArmada?: boolean;
  /** Art. 63.º, n.º 2, al. e) / Art. 330.º, n.º 2 CPA: confirma perigo para integridade territorial ou independência */
  readonly art330SabotagemPerigoTerritorialIndependencia?: boolean;
  /** Confirmação factual de vítima menor de 14 anos (Art. 63.º, n.º 1, al. d)) */
  readonly vitimaMenor14Anos?: boolean;
  /** Sinalização manual/processual para crimes fora do catálogo (ex.: Genocídio/Humanidade/Segurança do Estado) */
  readonly crimeInadmissivelLcManual?: boolean;
  /** Genocídio ou crimes contra a humanidade (Art. 63.º, n.º 1, als. a) e b)) */
  readonly genocidioOuHumanidadeManual?: boolean;
  /** Crimes contra a segurança do Estado (Art. 63.º, n.º 2) */
  readonly crimeContraSegurancaEstadoManual?: boolean;
  /** Crimes de perigo comum fora dos Blocos A/B/C auditados (Art. 59.º, n.º 4) */
  readonly crimePerigoComumManual?: boolean;
  /** Crimes de terrorismo em legislação especial (Art. 297.º CPA -> Lei n.º 19/17 alt. Lei n.º 9/24) */
  readonly crimeTerrorismoEspecial?: boolean;
}

export interface CrimeParoleClassification {
  readonly resolvedEntry: CpaArticleEntry | null;
  readonly resolvedRule: CpaImputationRule | null;
  readonly resolvedArticleNumber: number | null;
  readonly isOutOfCatalog: boolean;
  readonly isPendingQuarantined: boolean;
  readonly inadmissibilityStatus: ParoleInadmissibilityStatus;
  readonly inadmissibleArt63: boolean;
  readonly art63Basis?: string;
  readonly requiresAgeVerificationUnder14: boolean;
  readonly requiresPendingConference: boolean;
  readonly isCrimeAgainstPersons: boolean;
  readonly isCommonDangerCrime: boolean;
  readonly isCrimeAgainstPersonsOrCommonDanger: boolean;
  readonly legalCitations: readonly string[];
  readonly warnings: readonly EligibilityWarning[];
}

const MS_PER_DAY = 86_400_000;

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function normalizeIsoDateOnly(val?: string, fallback?: string): string {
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

function addYearsIso(dateIso: string, yearsToAdd: number): string {
  const { year, month, day } = parseIsoUtcParts(dateIso);
  const targetYear = year + Math.trunc(yearsToAdd || 0);
  const maxDay = daysInUtcMonth(targetYear, month);
  return formatUtcParts(targetYear, month, Math.min(day, maxDay));
}

function addMonthsIso(dateIso: string, monthsToAdd: number): string {
  const { year, month, day } = parseIsoUtcParts(dateIso);
  const totalZeroMonths = year * 12 + (month - 1) + Math.trunc(monthsToAdd || 0);
  const targetYear = Math.floor(totalZeroMonths / 12);
  const targetMonth = ((totalZeroMonths % 12) + 12) % 12 + 1;
  const maxDay = daysInUtcMonth(targetYear, targetMonth);
  return formatUtcParts(targetYear, targetMonth, Math.min(day, maxDay));
}

function addDaysIso(dateIso: string, daysToAdd: number): string {
  const clean = normalizeIsoDateOnly(dateIso);
  const baseMs = Date.parse(`${clean}T00:00:00Z`);
  return new Date(baseMs + Math.round(daysToAdd || 0) * MS_PER_DAY)
    .toISOString()
    .slice(0, 10);
}

function diffDaysIso(startIso: string, endIso: string): number {
  const s = Date.parse(`${normalizeIsoDateOnly(startIso)}T00:00:00Z`);
  const e = Date.parse(`${normalizeIsoDateOnly(endIso)}T00:00:00Z`);
  return Math.round((e - s) / MS_PER_DAY);
}

function normalizeText(value?: string): string {
  return (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function hasReachedAppliedSentenceThresholdYears(
  anos: number,
  meses: number,
  dias: number,
  thresholdYears: number
): boolean {
  const anchor = '2020-01-01';
  const endApplied = addDaysIso(addMonthsIso(addYearsIso(anchor, anos), meses), dias);
  const endThreshold = addYearsIso(anchor, thresholdYears);
  return endApplied >= endThreshold;
}

function resolveAppliedSentenceDuration(input: CrimeParoleClassificationInput): {
  readonly hasAppliedSentence: boolean;
  readonly anos: number;
  readonly meses: number;
  readonly dias: number;
} {
  const rawAnos = input.penaAplicadaAnos ?? input.penaAnos;
  const rawMeses = input.penaAplicadaMeses ?? input.penaMeses;
  const rawDias = input.penaAplicadaDias ?? input.penaDias;

  const hasFields =
    rawAnos !== undefined || rawMeses !== undefined || rawDias !== undefined;
  const anos = Math.max(0, Math.floor(Number(rawAnos) || 0));
  const rawM = Math.max(0, Math.floor(Number(rawMeses) || 0));
  const meses = anos > 0 && rawM >= anos * 12 ? rawM - anos * 12 : rawM;
  const dias = Math.max(0, Math.floor(Number(rawDias) || 0));

  const hasAppliedSentence = Boolean(hasFields && (anos > 0 || meses > 0 || dias > 0));
  return { hasAppliedSentence, anos, meses, dias };
}

/**
 * Classifica o crime/artigo CPA face aos Arts. 59.º, n.º 4 e 63.º (n.os 1 e 2) do CPA.
 * Função pura: lê diretamente `cpaAngola2020.ts` sem mutar dados nem presumir factos não apurados.
 */
export function classifyCrimeForParoleEligibility(
  input: CrimeParoleClassificationInput
): CrimeParoleClassification {
  let resolvedEntry: CpaArticleEntry | null = input.entry || null;
  if (!resolvedEntry && typeof input.articleNumber === 'number' && Number.isFinite(input.articleNumber)) {
    resolvedEntry = getCpaArticleByNumber(input.articleNumber) || null;
  }
  if (!resolvedEntry && (input.crimeText || input.penalArticleText)) {
    resolvedEntry = findCpaEntryFromFreeText(input.crimeText, input.penalArticleText) || null;
  }

  const resolvedRule: CpaImputationRule | null = input.rule || null;
  const resolvedArticleNumber =
    resolvedEntry?.articleNumber ??
    (typeof input.articleNumber === 'number' && Number.isFinite(input.articleNumber)
      ? input.articleNumber
      : null);

  const isOutOfCatalog = resolvedEntry === null;
  const isPendingQuarantined = resolvedEntry
    ? isCpaPendingQuarantined(resolvedEntry, resolvedRule || undefined)
    : false;

  const warnings: EligibilityWarning[] = [];
  const legalCitations = new Set<string>();

  if (isPendingQuarantined && resolvedEntry) {
    warnings.push({
      code: 'CPA_ARTICLE_PENDING',
      severity: 'WARNING',
      legalRef: `Art. ${resolvedEntry.articleNumber}.º CPA`,
      message: `Art. ${resolvedEntry.articleNumber}.º (${resolvedEntry.officialName}) encontra-se em quarentena documental [PENDING] no catálogo; manter verificação judicial sem bloqueio cego.`,
    });
  }

  const normalizedArticleText = normalizeText(input.penalArticleText);
  const normalizedCombined = normalizeText(
    `${input.crimeText || ''} ${input.penalArticleText || ''}`
  );

  const isGenocideOrHumanity = Boolean(
    input.genocidioOuHumanidadeManual ||
      /\bgenocidio\b|\bcrimes?\s+contra\s+a\s+humanidade\b/.test(normalizedCombined)
  );

  const isArt331Atentado = Boolean(
    resolvedArticleNumber === 331 ||
      /\bart(?:igo)?\.?\s*331(?:\.[ºo°]|\b)/.test(normalizedCombined) ||
      /\batentado\b.*\b(presidente\s+da\s+republica|orgaos?\s+de\s+soberania|vice[-\s]?presidente|procurador[-\s]?geral)\b/.test(
        normalizedCombined
      )
  );
  const art331VidaConfirmed = Boolean(
    input.art331AtentadoVida === true ||
      (input.art331AtentadoVida !== false &&
        /\batentado\s+(?:a|contra\s+a)\s+vida\b/.test(normalizedCombined))
  );

  const isExcludedPrepAltaTraicao =
    resolvedArticleNumber === 311 ||
    resolvedArticleNumber === 312 ||
    resolvedArticleNumber === 313 ||
    /\bpreparacao\s+de\s+alta\s+traicao\b|\bfalsificacao\s+constitutiva\s+de\s+traicao\b/.test(
      normalizedCombined
    );
  const isArt310AltaTraicao = Boolean(
    !isExcludedPrepAltaTraicao &&
      (resolvedArticleNumber === 310 ||
        /\bart(?:igo)?\.?\s*310(?:\.[ºo°]|\b)/.test(normalizedCombined) ||
        /\balta\s+traicao\b/.test(normalizedCombined))
  );

  const isTerrorismText = Boolean(
    resolvedArticleNumber === 297 ||
      input.crimeTerrorismoEspecial ||
      /\bterrorismo\b|\blei\s*n\.?[ºo]?\s*19\/17\b|\blei\s*n\.?[ºo]?\s*9\/24\b/.test(
        normalizedCombined
      )
  );

  const isArt329Rebeliao = Boolean(
    resolvedArticleNumber === 329 ||
      /\bart(?:igo)?\.?\s*329(?:\.[ºo°]|\b)/.test(normalizedCombined) ||
      /\brebeliao\b/.test(normalizedCombined)
  );
  const art329ArmadaConfirmed = Boolean(
    input.art329RebeliaoArmada === true ||
      (input.art329RebeliaoArmada !== false &&
        (/\b(?:rebeliao\s+armada|motim\s+armado|violencia\s+armada)\b/.test(normalizedCombined) ||
          /\bart(?:igo)?\.?\s*329\.?[ºo°]?,?\s*n\.?[ºo]?\s*2\b/.test(normalizedArticleText)))
  );

  const isArt330Sabotagem = Boolean(
    resolvedArticleNumber === 330 ||
      /\bart(?:igo)?\.?\s*330(?:\.[ºo°]|\b)/.test(normalizedCombined) ||
      /\bsabotagem\b/.test(normalizedCombined)
  );

  const isArt317Espionagem = Boolean(
    resolvedArticleNumber === 317 ||
      /\bart(?:igo)?\.?\s*317(?:\.[ºo°]|\b)/.test(normalizedCombined) ||
      /\bespionagem\b/.test(normalizedCombined)
  );

  const isGenericStateSecurity = Boolean(
    !isArt331Atentado &&
      !isArt310AltaTraicao &&
      !isTerrorismText &&
      !isArt329Rebeliao &&
      !isArt330Sabotagem &&
      !isArt317Espionagem &&
      (input.crimeContraSegurancaEstadoManual ||
        /\bseguranca\s+do\s+estado\b/.test(normalizedCombined))
  );

  const isStateSecurityText = Boolean(
    isArt331Atentado ||
      isArt310AltaTraicao ||
      isArt329Rebeliao ||
      isArt330Sabotagem ||
      isArt317Espionagem ||
      isGenericStateSecurity
  );

  const appliedSentence = resolveAppliedSentenceDuration(input);
  const isCumulo = Boolean(input.penaEmCumuloJuridico);

  const isCommonDangerCrime = Boolean(
    input.crimePerigoComumManual ||
      resolvedEntry?.crimeFamilyCode === 'PERIGO_VIDA_SAUDE' ||
      /\bperigo\s+comum\b|\bincendi[oa]\b|\bexplosao\b/.test(normalizedCombined)
  );

  const isCrimeAgainstPersons = Boolean(
    (resolvedEntry &&
      (CPA_FAMILIES_CRIMES_CONTRA_PESSOAS as readonly CpaLegalFamilyCode[]).includes(
        resolvedEntry.crimeFamilyCode
      )) ||
      input.legacyCrimeFamily === 'CONTRA_PESSOAS' ||
      isGenocideOrHumanity
  );

  const isCrimeAgainstPersonsOrCommonDanger =
    isCrimeAgainstPersons || isCommonDangerCrime;

  let inadmissibleArt63 = false;
  let art63Basis: string | undefined;
  let requiresAgeVerificationUnder14 = false;
  let requiresPendingConference = isPendingQuarantined;

  // 1. Art. 63.º, n.º 1, als. c) e d) — Determinístico via catálogo CPA
  if (
    resolvedArticleNumber !== null &&
    CPA_ART_63_1_AUTO_INADMISSIBLE_ARTICLES.includes(resolvedArticleNumber)
  ) {
    inadmissibleArt63 = true;
    if (resolvedArticleNumber === 192) {
      art63Basis = 'Art. 63.º, n.º 1, al. d) CPA — Crimes sexuais contra menores de 14 anos (Art. 192.º).';
      legalCitations.add('Art. 63.º, n.º 1, al. d) CPA');
    } else {
      art63Basis = `Art. 63.º, n.º 1, al. c) CPA — Homicídio qualificado (Art. ${resolvedArticleNumber}.º).`;
      legalCitations.add('Art. 63.º, n.º 1, al. c) CPA');
    }
  }

  // 2. Art. 63.º, n.º 1, als. a) e b) — Genocídio / Crimes contra a humanidade (fora dos Blocos A/B/C)
  if (!inadmissibleArt63 && isGenocideOrHumanity) {
    inadmissibleArt63 = true;
    art63Basis =
      'Art. 63.º, n.º 1, als. a)/b) CPA — Genocídio ou crimes contra a humanidade (crime fora dos Blocos A/B/C catalogados).';
    legalCitations.add('Art. 63.º, n.º 1, als. a) e b) CPA');
  }

  // 3. Verificação etária obrigatória (< 14 anos) nos Arts. 182.º, 183.º e 194.º–199.º
  if (
    resolvedArticleNumber !== null &&
    CPA_SEXUAL_ARTICLES_REQUIRING_AGE_CHECK.includes(resolvedArticleNumber)
  ) {
    requiresAgeVerificationUnder14 = true;
    if (input.vitimaMenor14Anos === true) {
      inadmissibleArt63 = true;
      art63Basis = `Art. 63.º, n.º 1, al. d) CPA — Crime sexual (Art. ${resolvedArticleNumber}.º) com confirmação factual de vítima menor de 14 anos.`;
      legalCitations.add('Art. 63.º, n.º 1, al. d) CPA');
    } else {
      warnings.push({
        code: 'AGE_VERIFICATION_UNDER_14',
        severity: 'CRITICAL_CHECK',
        legalRef: `Art. 63.º, n.º 1, al. d) CPA · Art. ${resolvedArticleNumber}.º`,
        message: `Verificar factualmente se a vítima era menor de 14 anos (vitimaMenor14Anos) no Art. ${resolvedArticleNumber}.º; se confirmada idade < 14 anos, a Liberdade Condicional é inadmissível pelo Art. 63.º, n.º 1, al. d) CPA.`,
      });
    }
  } else if (input.vitimaMenor14Anos === true && !inadmissibleArt63) {
    if (resolvedEntry?.crimeFamilyCode === 'LIBERDADE_AUTODETERMINACAO_SEXUAL') {
      inadmissibleArt63 = true;
      art63Basis =
        'Art. 63.º, n.º 1, al. d) CPA — Crime sexual com confirmação factual de vítima menor de 14 anos.';
      legalCitations.add('Art. 63.º, n.º 1, al. d) CPA');
    }
  }

  // 4. Art. 63.º, n.º 2, al. a) — Atentado à vida contra altas entidades (Art. 331.º CPA, sem limiar de pena)
  if (!inadmissibleArt63 && isArt331Atentado) {
    if (art331VidaConfirmed) {
      inadmissibleArt63 = true;
      art63Basis =
        'Art. 63.º, n.º 2, al. a) CPA — Atentado à vida do Presidente da República, de Titulares de Órgãos de Soberania, do Vice-Presidente da República ou do Procurador-Geral da República (Art. 331.º CPA).';
      legalCitations.add('Art. 63.º, n.º 2, al. a) CPA');
    } else if (input.art331AtentadoVida === false) {
      warnings.push({
        code: 'ART_63_2_FACTUAL_OR_THRESHOLD_CHECK',
        severity: 'INFO',
        legalRef: 'Art. 63.º, n.º 2, al. a) CPA · Art. 331.º CPA',
        message:
          'Art. 331.º CPA registado como ofensa à integridade física (sem atentado à vida): não aciona automaticamente o bloqueio do Art. 63.º, n.º 2, al. a) CPA.',
      });
    } else {
      requiresPendingConference = true;
      warnings.push({
        code: 'ART_63_2_FACTUAL_OR_THRESHOLD_CHECK',
        severity: 'CRITICAL_CHECK',
        legalRef: 'Art. 63.º, n.º 2, al. a) CPA · Art. 331.º CPA',
        message:
          'Art. 331.º CPA abrange ataque contra a vida ou integridade física, mas o Art. 63.º, n.º 2, al. a) exclui LC apenas no atentado à VIDA (`art331AtentadoVida`). Confirmar na certidão de sentença sem bloqueio automático.',
      });
    }
  }

  // 5. Art. 63.º, n.º 2, al. b) — Alta traição (Art. 310.º CPA, sem limiar de pena)
  if (!inadmissibleArt63 && isArt310AltaTraicao) {
    inadmissibleArt63 = true;
    art63Basis =
      'Art. 63.º, n.º 2, al. b) CPA — Alta traição (Art. 310.º CPA, crime contra a segurança do Estado).';
    legalCitations.add('Art. 63.º, n.º 2, al. b) CPA');
  }

  // 6. Art. 63.º, n.º 2, al. c) — Crimes de terrorismo (Art. 297.º / Lei n.º 19/17 alt. Lei n.º 9/24, pena >= 8 anos)
  if (isTerrorismText) {
    const meets8Years =
      appliedSentence.hasAppliedSentence &&
      hasReachedAppliedSentenceThresholdYears(
        appliedSentence.anos,
        appliedSentence.meses,
        appliedSentence.dias,
        8
      );
    if (!inadmissibleArt63 && meets8Years && !isCumulo) {
      inadmissibleArt63 = true;
      art63Basis =
        'Art. 63.º, n.º 2, al. c) CPA — Crime de terrorismo (Art. 297.º CPA / Lei n.º 19/17 alt. Lei n.º 9/24) punido com pena de prisão igual ou superior a 8 anos.';
      legalCitations.add('Art. 63.º, n.º 2, al. c) CPA');
      warnings.push({
        code: 'ART_297_SPECIAL_LAW',
        severity: 'INFO',
        legalRef: 'Art. 297.º CPA · Lei n.º 19/17 (alt. Lei n.º 9/24) · Art. 63.º, n.º 2, al. c) CPA',
        message:
          'Art. 297.º remete para a Lei n.º 19/17 (alterada pela Lei n.º 9/24). Pena aplicada >= 8 anos aciona a inadmissibilidade do Art. 63.º, n.º 2, al. c) CPA.',
      });
    } else if (isCumulo) {
      requiresPendingConference = true;
      warnings.push({
        code: 'ART_297_SPECIAL_LAW',
        severity: 'CRITICAL_CHECK',
        legalRef: 'Art. 297.º CPA · Lei n.º 19/17 (alt. Lei n.º 9/24) · Art. 63.º, n.º 2, al. c) CPA',
        message:
          'Crime de terrorismo (Art. 297.º / Lei n.º 19/17) em pena única de cúmulo jurídico: o limiar de 8 anos do Art. 63.º, n.º 2, al. c) exige confirmação judicial da pena parcelar aplicada ao crime terrorista.',
      });
    } else if (!appliedSentence.hasAppliedSentence) {
      requiresPendingConference = true;
      warnings.push({
        code: 'ART_297_SPECIAL_LAW',
        severity: 'CRITICAL_CHECK',
        legalRef: 'Art. 297.º CPA · Lei n.º 19/17 (alt. Lei n.º 9/24) · Art. 63.º, n.º 2, al. c) CPA',
        message:
          'Art. 297.º remete para legislação especial de terrorismo (Lei n.º 19/17 alt. Lei n.º 9/24). Pena aplicada não apurada: confirmar na sentença se atinge >= 8 anos para efeito do Art. 63.º, n.º 2, al. c) CPA.',
      });
    } else {
      warnings.push({
        code: 'ART_297_SPECIAL_LAW',
        severity: 'INFO',
        legalRef: 'Art. 297.º CPA · Lei n.º 19/17 (alt. Lei n.º 9/24) · Art. 63.º, n.º 2, al. c) CPA',
        message:
          'Crime de terrorismo (Art. 297.º / Lei n.º 19/17) com pena aplicada inferior a 8 anos: não aciona bloqueio automático do Art. 63.º, n.º 2, al. c) CPA.',
      });
    }
  }

  // 7. Art. 63.º, n.º 2, al. d) — Rebelião armada (Art. 329.º, n.º 2 CPA, pena >= 15 anos)
  if (isArt329Rebeliao) {
    const meets15Years =
      appliedSentence.hasAppliedSentence &&
      hasReachedAppliedSentenceThresholdYears(
        appliedSentence.anos,
        appliedSentence.meses,
        appliedSentence.dias,
        15
      );
    if (!inadmissibleArt63 && art329ArmadaConfirmed && meets15Years && !isCumulo) {
      inadmissibleArt63 = true;
      art63Basis =
        'Art. 63.º, n.º 2, al. d) CPA — Rebelião armada (Art. 329.º, n.º 2 CPA) punida com pena de prisão igual ou superior a 15 anos.';
      legalCitations.add('Art. 63.º, n.º 2, al. d) CPA');
    } else {
      if (input.art329RebeliaoArmada !== false || isCumulo || !appliedSentence.hasAppliedSentence) {
        requiresPendingConference = true;
      }
      warnings.push({
        code: 'ART_63_2_FACTUAL_OR_THRESHOLD_CHECK',
        severity: isCumulo || !appliedSentence.hasAppliedSentence || !art329ArmadaConfirmed ? 'CRITICAL_CHECK' : 'INFO',
        legalRef: 'Art. 63.º, n.º 2, al. d) CPA · Art. 329.º, n.º 2 CPA',
        message: isCumulo
          ? 'Rebelião em pena única de cúmulo jurídico: Art. 63.º, n.º 2, al. d) exige confirmação judicial cumulativa da modalidade armada (Art. 329.º, n.º 2) e de pena parcelar >= 15 anos.'
          : 'Art. 63.º, n.º 2, al. d) CPA exclui LC apenas quando confirmadas cumulativamente rebelião armada (Art. 329.º, n.º 2 / `art329RebeliaoArmada`) e pena aplicada >= 15 anos; sem bloqueio automático.',
      });
    }
  }

  // 8. Art. 63.º, n.º 2, al. e) — Sabotagem com perigo para integridade territorial ou independência (Art. 330.º, n.º 2 CPA, pena >= 10 anos)
  if (isArt330Sabotagem) {
    const dangerConfirmed = input.art330SabotagemPerigoTerritorialIndependencia === true;
    const meets10Years =
      appliedSentence.hasAppliedSentence &&
      hasReachedAppliedSentenceThresholdYears(
        appliedSentence.anos,
        appliedSentence.meses,
        appliedSentence.dias,
        10
      );
    if (!inadmissibleArt63 && dangerConfirmed && meets10Years && !isCumulo) {
      inadmissibleArt63 = true;
      art63Basis =
        'Art. 63.º, n.º 2, al. e) CPA — Sabotagem que perigue a integridade territorial ou a independência do País (Art. 330.º, n.º 2 CPA) punida com pena de prisão igual ou superior a 10 anos.';
      legalCitations.add('Art. 63.º, n.º 2, al. e) CPA');
    } else {
      if (input.art330SabotagemPerigoTerritorialIndependencia !== false || isCumulo || !appliedSentence.hasAppliedSentence) {
        requiresPendingConference = true;
      }
      warnings.push({
        code: 'ART_63_2_FACTUAL_OR_THRESHOLD_CHECK',
        severity: isCumulo || !dangerConfirmed || !appliedSentence.hasAppliedSentence ? 'CRITICAL_CHECK' : 'INFO',
        legalRef: 'Art. 63.º, n.º 2, al. e) CPA · Art. 330.º, n.º 2 CPA',
        message: isCumulo
          ? 'Sabotagem em pena única de cúmulo jurídico: Art. 63.º, n.º 2, al. e) exige verificação judicial de perigo para a integridade territorial/independência do País e pena parcelar >= 10 anos.'
          : 'Art. 63.º, n.º 2, al. e) CPA exige prova cumulativa de perigo para a integridade territorial ou independência do País (`art330SabotagemPerigoTerritorialIndependencia`) e pena aplicada >= 10 anos; sem bloqueio automático.',
      });
    }
  }

  // 9. Art. 63.º, n.º 2, al. f) — Espionagem (Art. 317.º CPA, pena >= 16 anos)
  if (isArt317Espionagem) {
    const meets16Years =
      appliedSentence.hasAppliedSentence &&
      hasReachedAppliedSentenceThresholdYears(
        appliedSentence.anos,
        appliedSentence.meses,
        appliedSentence.dias,
        16
      );
    if (!inadmissibleArt63 && meets16Years && !isCumulo) {
      inadmissibleArt63 = true;
      art63Basis =
        'Art. 63.º, n.º 2, al. f) CPA — Espionagem (Art. 317.º CPA) punida com pena de prisão igual ou superior a 16 anos.';
      legalCitations.add('Art. 63.º, n.º 2, al. f) CPA');
      warnings.push({
        code: 'ART_63_2_FACTUAL_OR_THRESHOLD_CHECK',
        severity: 'INFO',
        legalRef: 'Art. 63.º, n.º 2, al. f) CPA · Art. 317.º CPA',
        message:
          'Bloqueio acionado pelo limiar >= 16 anos (Art. 63.º, n.º 2, al. f)); confirmar se não decorre de pena única em cúmulo jurídico, dado o teto de 15 anos nos n.os 1–3 isolados do Art. 317.º CPA.',
      });
    } else {
      if (isCumulo || !appliedSentence.hasAppliedSentence) {
        requiresPendingConference = true;
      }
      warnings.push({
        code: 'ART_63_2_FACTUAL_OR_THRESHOLD_CHECK',
        severity: isCumulo || !appliedSentence.hasAppliedSentence ? 'CRITICAL_CHECK' : 'INFO',
        legalRef: 'Art. 63.º, n.º 2, al. f) CPA · Art. 317.º CPA',
        message: isCumulo
          ? 'Espionagem (Art. 317.º CPA) em pena única de cúmulo jurídico: o Art. 63.º, n.º 2, al. f) exige confirmação judicial de pena aplicada >= 16 anos específica do crime de espionagem (não presumível a partir de cúmulo).'
          : !appliedSentence.hasAppliedSentence
          ? 'Espionagem (Art. 317.º CPA): pena aplicada não apurada; Art. 63.º, n.º 2, al. f) exige pena de prisão >= 16 anos para inadmissibilidade de LC.'
          : 'Espionagem (Art. 317.º CPA) com pena aplicada inferior a 16 anos: não aciona bloqueio automático do Art. 63.º, n.º 2, al. f) CPA.',
      });
    }
  }

  // 10. Sinalização genérica de Segurança do Estado fora das alíneas taxativas a)–f)
  if (isGenericStateSecurity && !inadmissibleArt63) {
    requiresPendingConference = true;
    warnings.push({
      code: 'ART_63_2_FACTUAL_OR_THRESHOLD_CHECK',
      severity: 'CRITICAL_CHECK',
      legalRef: 'Art. 63.º, n.º 2 CPA',
      message:
        'Crime contra a segurança do Estado: verificar na certidão de sentença o enquadramento nas alíneas taxativas a)–f) do Art. 63.º, n.º 2 CPA e respetiva pena aplicada antes de aplicar bloqueio.',
    });
  }

  if (isOutOfCatalog || isStateSecurityText) {
    warnings.push({
      code: 'OUT_OF_CATALOG_CRIME',
      severity: 'INFO',
      message:
        'Imputação fora do catálogo auditado atual (126 artigos dos Blocos A, B e C). Aplicada avaliação estrutural sem bloqueio automático cego.',
    });
  }

  // 11. Flag manual legacy/processual e deteção de conflito
  if (input.crimeInadmissivelLcManual === true && !inadmissibleArt63) {
    inadmissibleArt63 = true;
    art63Basis =
      'Art. 63.º CPA — Inadmissibilidade assinalada manualmente no processo.';
    legalCitations.add('Art. 63.º CPA');
    if (isStateSecurityText || isTerrorismText) {
      requiresPendingConference = true;
    }
  } else if (input.crimeInadmissivelLcManual === false && inadmissibleArt63) {
    warnings.push({
      code: 'MANUAL_FLAG_CONFLICT',
      severity: 'CRITICAL_CHECK',
      legalRef: 'Art. 63.º CPA',
      message:
        'Conflito detetado: o processo indica crimeInadmissivelLc = false, mas a imputação e os requisitos verificados enquadram-se no Art. 63.º CPA (prevalece o bloqueio legal até retificação).',
    });
  }

  const inadmissibilityStatus: ParoleInadmissibilityStatus = inadmissibleArt63
    ? 'INADMISSIBLE_ART_63'
    : requiresAgeVerificationUnder14 || requiresPendingConference
    ? 'REQUIRES_FACTUAL_OR_LITERAL_CHECK'
    : 'ADMISSIBLE';

  return {
    resolvedEntry,
    resolvedRule,
    resolvedArticleNumber,
    isOutOfCatalog,
    isPendingQuarantined,
    inadmissibilityStatus,
    inadmissibleArt63,
    ...(art63Basis ? { art63Basis } : {}),
    requiresAgeVerificationUnder14,
    requiresPendingConference,
    isCrimeAgainstPersons,
    isCommonDangerCrime,
    isCrimeAgainstPersonsOrCommonDanger,
    legalCitations: Array.from(legalCitations),
    warnings,
  };
}

export type ParoleFractionCode = '1/2' | '2/3' | '5/6' | 'VEDADA_ART_63' | 'NAO_APLICA';

export type ParoleLegalRuleApplied =
  | 'ART_59_2_METADE_6M'
  | 'ART_59_3_DOIS_TERCOS_PROGNOSIS'
  | 'ART_59_4_DOIS_TERCOS_CRIME_PESSOAS_OU_PERIGO_GT_5A'
  | 'ART_59_5_CINCO_SEXTOS_GT_6A'
  | 'ART_60_3_SUCESSIVA_CINCO_SEXTOS'
  | 'ART_60_4_EXCLUIDA_POS_REVOGACAO'
  | 'ART_62_REVOGADA_PENDENTE_REMANESCENTE'
  | 'ART_63_INADMISSIVEL'
  | 'PENA_ATE_6M_NAO_APLICA';

export interface ParoleProcessInput extends CrimeParoleClassificationInput {
  readonly processId?: string;
  readonly processNumber?: string;
  readonly startDate: string;
  readonly penaAnos: number;
  readonly penaMeses: number;
  readonly penaDias?: number;
  readonly diasDetracao?: number;
  readonly diasFuga?: number;
  readonly diasPerdao?: number;
  /** Consentimento expresso do condenado (Art. 59.º, n.º 1 CPA) */
  readonly consentimentoReclusoLc?: boolean;
  /** Prognose social favorável sobre comportamento futuro sem crimes (Art. 59.º, n.º 2, al. a)) */
  readonly prognoseFavoravel?: boolean;
  /** Compatibilidade com defesa da ordem e paz social (Art. 59.º, n.º 2, al. b)) */
  readonly defesaOrdemPazSocialCompativel?: boolean;
  /** Parâmetro auxiliar de prognose — NÃO constitui requisito literal do Art. 59.º, n.º 4 */
  readonly reincidente?: boolean;
  /** Se o condenado já aproveitou de LC antes (bloqueia 5/6 no Art. 60.º, n.º 3 / Art. 59.º, n.º 5) */
  readonly jaBeneficiouLcAntes?: boolean;
  /** Se a execução resulta de revogação de LC anterior (Art. 60.º, n.º 4 e Art. 62.º) */
  readonly execucaoResultaDeRevogacaoLc?: boolean;
  readonly decisaoJudicialLcEstado?: 'PENDENTE' | 'CONCEDIDA' | 'NEGADA' | 'REVOGADA';
  readonly paroleExitDate?: string;
  readonly paroleRevokedAt?: string;
  readonly pausedForEscape?: boolean;
  readonly escapePausedAt?: string;
}

export interface CalculatedParoleEligibility {
  /** Elegibilidade técnica do processo (marco atingido + requisitos substantivos + ausência de impedimentos) */
  readonly isTechnicallyEligible: boolean;
  /** Marco temporal principal já atingido na data de referência (com piso 6m) */
  readonly temporalThresholdReached: boolean;
  readonly earliestEligibleFraction: ParoleFractionCode;
  readonly earliestEligibleDate: string | null;
  readonly activeRuleApplied: ParoleLegalRuleApplied;
  readonly floor6MonthsMet: boolean;
  readonly consentRegistered: boolean;
  readonly substantiveRequirementsMet: boolean;
  readonly blockedReason?: string;
}

export interface ParoleMilestoneBreakdown {
  readonly dateHalf: string | null;
  readonly halfAllowed: boolean;
  readonly halfBlockedReason?: string;
  readonly dateTwoThirds: string | null;
  readonly twoThirdsRule: 'ART_59_4_OBRIGATORIO' | 'ART_59_3_DISPENSA_AL_B' | 'NAO_APLICA';
  readonly dateFiveSixths: string | null;
  readonly fiveSixthsApplicable: boolean;
  readonly fiveSixthsAllowed: boolean;
  readonly fiveSixthsBlockedReason?: string;
}

export interface AuxiliaryPrognosisAssessment {
  readonly reincidente: boolean;
  readonly note: string;
}

export interface ProcessParoleEligibilityEvaluation {
  readonly processId?: string;
  readonly processNumber?: string;
  readonly referenceDate: string;
  readonly startDate: string;
  readonly totalDiasPenaBruta: number;
  readonly totalDiasPena: number;
  readonly diasDetracao: number;
  readonly diasFuga: number;
  readonly diasPerdao: number;
  readonly diasForaEmLcRevogada: number;
  readonly effectiveServedDays: number;
  readonly sixMonthFloorDays: number;
  readonly floor6mDate: string;
  readonly penaSuperior5Anos: boolean;
  readonly penaSuperior6Anos: boolean;
  readonly dataTermoPena: string;
  readonly requiresTwoThirdsByArt59_4: boolean;
  readonly crimeClassification: CrimeParoleClassification;
  readonly milestones: ParoleMilestoneBreakdown;
  readonly auxiliaryPrognosisFactors: AuxiliaryPrognosisAssessment;
  readonly calculatedEligibility: CalculatedParoleEligibility;
  /** Separação obrigatória: o cálculo técnico nunca substitui a decisão do Tribunal */
  readonly requiresJudicialGrant: true;
  readonly judicialGrantNote: string;
  readonly legalCitations: readonly string[];
  readonly warnings: readonly EligibilityWarning[];
}

export interface RevokedParoleEffectEvaluation {
  readonly legalBasis: 'Art. 62.º CPA e Art. 60.º, n.º 4 CPA';
  readonly paroleExitDate: string;
  readonly paroleRevokedAt: string;
  readonly daysOutOnParoleNotCounted: number;
  readonly servedDaysBeforeParole: number;
  readonly remainingDaysToServe: number;
  readonly newEndOfSentenceDate: string;
  readonly blocksFiveSixthsByPriorParole: true;
  readonly blocksSuccessiveExecutionByArt60_4: true;
  readonly allowsNewParoleConsiderationOnRemaining: boolean;
  readonly summaryNote: string;
}

export interface SuccessiveProcessStepEvaluation {
  readonly processId?: string;
  readonly processNumber?: string;
  readonly orderIndex: number;
  readonly startDate: string;
  readonly stopAtDate: string;
  readonly stopReason: 'INTERRUPCAO_1_2_ART_60_1_A' | 'INTERRUPCAO_2_3_ART_60_1_B' | 'TERMO_PENA' | 'VEDADA_ART_63';
  readonly totalDiasPena: number;
  readonly dataLc12: string | null;
  readonly dataLc23: string | null;
  readonly dataTermoPena: string;
  readonly requiresTwoThirdsByArt59_4: boolean;
  readonly inadmissibleArt63: boolean;
}

export interface SuccessiveParoleEligibilityEvaluation {
  readonly isSuccessive: boolean;
  readonly referenceDate: string;
  readonly successiveRegimeApplicable: boolean;
  readonly blockedByArt60_4: boolean;
  readonly blockedByArt60_4Reason?: string;
  readonly steps: readonly SuccessiveProcessStepEvaluation[];
  readonly sumTotalDiasPena: number;
  readonly sumExceeds6Years: boolean;
  readonly anyProcessHasPriorParole: boolean;
  readonly fiveSixthsCapDate: string | null;
  readonly fiveSixthsCapAllowed: boolean;
  readonly fiveSixthsCapBlockedReason?: string;
  readonly fiveSixthsCapReached: boolean;
  readonly combinedEndDate: string | null;
  readonly hasInadmissibleLcCrime: boolean;
  readonly calculatedEligibility: CalculatedParoleEligibility;
  readonly requiresJudicialGrant: true;
  readonly judicialGrantNote: string;
  readonly legalCitations: readonly string[];
  readonly warnings: readonly EligibilityWarning[];
}

/**
 * Avalia os efeitos da revogação de Liberdade Condicional ao abrigo do Art. 62.º CPA
 * (e nunca Art. 64.º, que regula pena acessória).
 */
export function evaluateRevokedParoleEffect(input: {
  startDate: string;
  penaAnos: number;
  penaMeses: number;
  penaDias?: number;
  diasDetracao?: number;
  diasFuga?: number;
  diasPerdao?: number;
  paroleExitDate: string;
  paroleRevokedAt: string;
  crimeClassification?: CrimeParoleClassification;
}): RevokedParoleEffectEvaluation {
  const startDate = normalizeIsoDateOnly(input.startDate);
  const pExit = normalizeIsoDateOnly(input.paroleExitDate);
  const pRev = normalizeIsoDateOnly(input.paroleRevokedAt);

  const penaAnos = Math.max(0, Math.floor(Number(input.penaAnos) || 0));
  const rawMeses = Math.max(0, Math.floor(Number(input.penaMeses) || 0));
  const penaMeses =
    penaAnos > 0 && rawMeses >= penaAnos * 12 ? rawMeses - penaAnos * 12 : rawMeses;
  const penaDias = Math.max(0, Math.floor(Number(input.penaDias) || 0));

  const dataFimBruta = addDaysIso(addMonthsIso(addYearsIso(startDate, penaAnos), penaMeses), penaDias);
  const totalDiasPenaBruta = Math.max(0, diffDaysIso(startDate, dataFimBruta));
  const diasPerdao = Math.max(0, Math.floor(Number(input.diasPerdao) || 0));
  const totalDiasPena = Math.max(0, totalDiasPenaBruta - diasPerdao);

  const diasDetracao = Math.max(0, Math.floor(Number(input.diasDetracao) || 0));
  const diasFuga = Math.max(0, Math.floor(Number(input.diasFuga) || 0));

  const daysOutOnParoleNotCounted = Math.max(0, diffDaysIso(pExit, pRev));
  const servedDaysBeforeParole = Math.max(
    0,
    Math.max(0, diffDaysIso(startDate, pExit) - diasFuga) + diasDetracao
  );
  const remainingDaysToServe = Math.max(0, totalDiasPena - servedDaysBeforeParole);
  const newEndOfSentenceDate = addDaysIso(pRev, remainingDaysToServe);

  const sixMonthFloorDays = Math.max(180, diffDaysIso(startDate, addMonthsIso(startDate, 6)));
  const allowsNewParoleConsiderationOnRemaining =
    !input.crimeClassification?.inadmissibleArt63 &&
    remainingDaysToServe > sixMonthFloorDays;

  return {
    legalBasis: 'Art. 62.º CPA e Art. 60.º, n.º 4 CPA',
    paroleExitDate: pExit,
    paroleRevokedAt: pRev,
    daysOutOnParoleNotCounted,
    servedDaysBeforeParole,
    remainingDaysToServe,
    newEndOfSentenceDate,
    blocksFiveSixthsByPriorParole: true,
    blocksSuccessiveExecutionByArt60_4: true,
    allowsNewParoleConsiderationOnRemaining,
    summaryNote:
      `Art. 62.º CPA: revogação implica cumprimento do remanescente (${remainingDaysToServe} dias) sem desconto dos ${daysOutOnParoleNotCounted} dias passados em liberdade condicional; exclui execução sucessiva (Art. 60.º, n.º 4 CPA) e nova LC sobre o remanescente só é admissível nos termos do Art. 59.º CPA.`,
  };
}

/**
 * Motor jurídico puro de elegibilidade à Liberdade Condicional para um processo individual
 * (Arts. 59.º, 60.º n.os 3–4, 62.º e 63.º CPA).
 */
export function evaluateProcessParoleEligibility(
  input: ParoleProcessInput,
  referenceDateIso?: string
): ProcessParoleEligibilityEvaluation {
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
  const diasDetracao = Math.max(0, Math.floor(Number(input.diasDetracao) || 0));
  const diasFuga = Math.max(0, Math.floor(Number(input.diasFuga) || 0));

  let diasForaEmLcRevogada = 0;
  if (input.paroleExitDate?.trim() && input.paroleRevokedAt?.trim()) {
    const pExit = normalizeIsoDateOnly(input.paroleExitDate);
    const pRev = normalizeIsoDateOnly(input.paroleRevokedAt);
    diasForaEmLcRevogada = Math.max(0, diffDaysIso(pExit, pRev));
  }

  const pausedForEscape = Boolean(input.pausedForEscape);
  const refIso =
    pausedForEscape && input.escapePausedAt
      ? normalizeIsoDateOnly(input.escapePausedAt)
      : normalizeIsoDateOnly(referenceDateIso);

  const calcMarco = (fraction: number): string =>
    addDaysIso(
      startDate,
      Math.round(totalDiasPena * fraction) - diasDetracao + diasFuga + diasForaEmLcRevogada
    );

  const dataTermoPena = addDaysIso(
    startDate,
    totalDiasPena - diasDetracao + diasFuga + diasForaEmLcRevogada
  );

  const sixMonthsPlusDate = addMonthsIso(startDate, 6);
  const sixMonthFloorDays = Math.max(180, diffDaysIso(startDate, sixMonthsPlusDate));
  const floor6mDate = addDaysIso(
    sixMonthsPlusDate,
    -diasDetracao + diasFuga + diasForaEmLcRevogada
  );

  const fiveYearsDays = diffDaysIso(startDate, addYearsIso(startDate, 5));
  const sixYearsDays = diffDaysIso(startDate, addYearsIso(startDate, 6));
  const penaSuperior5Anos = totalDiasPena > fiveYearsDays;
  const penaSuperior6Anos = totalDiasPena > sixYearsDays;

  const elapsedSinceStart = Math.max(
    0,
    diffDaysIso(startDate, refIso) - diasForaEmLcRevogada
  );
  const effectiveServedDays = Math.max(0, elapsedSinceStart - diasFuga) + diasDetracao;
  const floor6MonthsMet = effectiveServedDays >= sixMonthFloorDays;

  const crimeClassification = classifyCrimeForParoleEligibility(input);
  const warnings: EligibilityWarning[] = [...crimeClassification.warnings];
  const legalCitations = new Set<string>(crimeClassification.legalCitations);

  // Regra estrita do Art. 59.º, n.º 4: 2/3 obrigatório APENAS quando pena > 5 anos E crime contra pessoas/perigo comum
  const requiresTwoThirdsByArt59_4 =
    penaSuperior5Anos && crimeClassification.isCrimeAgainstPersonsOrCommonDanger;

  if (requiresTwoThirdsByArt59_4) {
    legalCitations.add('Art. 59.º, n.º 4 CPA');
  }

  const isRevocationExecution = Boolean(
    input.execucaoResultaDeRevogacaoLc || input.decisaoJudicialLcEstado === 'REVOGADA'
  );
  const hasPriorParole = Boolean(input.jaBeneficiouLcAntes || isRevocationExecution);

  if (input.reincidente) {
    warnings.push({
      code: 'AUXILIARY_REINCIDENTE_PROGNOSIS',
      severity: 'INFO',
      legalRef: 'Art. 59.º, n.º 2, al. a) CPA',
      message:
        'Reincidência registada apenas como elemento auxiliar de apreciação da prognose social favorável; não desencadeia por si só o regime do Art. 59.º, n.º 4.',
    });
  }

  if (penaSuperior6Anos) {
    warnings.push({
      code: 'ART_59_5_PENDING_LITERAL_CLAUSE',
      severity: 'INFO',
      legalRef: 'Art. 59.º, n.º 5 CPA (conferência literal complementar)',
      message:
        'Marco de 5/6 (pena > 6 anos) aplicado em consonância com o Art. 59.º, n.º 5 e restrição de aproveitamento prévio/revogação do Art. 60.º, n.os 3 e 4; conferência literal final da cláusula no DR mantida.',
    });
  }

  const clampToFloor = (raw: string | null): string | null =>
    raw ? (raw >= floor6mDate ? raw : floor6mDate) : null;

  const sentenceSupportsLc =
    totalDiasPena > sixMonthFloorDays && !crimeClassification.inadmissibleArt63;

  // Fração 1/2 (Art. 59.º, n.º 2)
  const halfAllowed = sentenceSupportsLc && !requiresTwoThirdsByArt59_4;
  const dateHalf = halfAllowed ? clampToFloor(calcMarco(0.5)) : null;
  const halfBlockedReason = !sentenceSupportsLc
    ? undefined
    : requiresTwoThirdsByArt59_4
    ? 'Excluída pelo Art. 59.º, n.º 4 CPA: pena superior a 5 anos por crime contra as pessoas ou de perigo comum exige cumprimento mínimo de 2/3.'
    : undefined;

  // Fração 2/3 (Art. 59.º, n.º 3 ou n.º 4)
  const dateTwoThirds = sentenceSupportsLc ? clampToFloor(calcMarco(2 / 3)) : null;
  const twoThirdsRule: ParoleMilestoneBreakdown['twoThirdsRule'] = !sentenceSupportsLc
    ? 'NAO_APLICA'
    : requiresTwoThirdsByArt59_4
    ? 'ART_59_4_OBRIGATORIO'
    : 'ART_59_3_DISPENSA_AL_B';

  // Fração 5/6 (Art. 59.º, n.º 5 + bloqueios do Art. 60.º, n.os 3 e 4)
  const fiveSixthsApplicable = penaSuperior6Anos && sentenceSupportsLc;
  const fiveSixthsAllowed = fiveSixthsApplicable && !hasPriorParole && !isRevocationExecution;
  const dateFiveSixths = fiveSixthsAllowed ? clampToFloor(calcMarco(5 / 6)) : null;
  let fiveSixthsBlockedReason: string | undefined;
  if (penaSuperior6Anos && sentenceSupportsLc) {
    if (isRevocationExecution) {
      fiveSixthsBlockedReason =
        'Bloqueado (Art. 60.º, n.º 4 e Art. 62.º CPA): execução resultante de revogação de Liberdade Condicional anterior exclui o acesso aos 5/6.';
      legalCitations.add('Art. 60.º, n.º 4 CPA');
      legalCitations.add('Art. 62.º CPA');
    } else if (hasPriorParole) {
      fiveSixthsBlockedReason =
        'Bloqueado (Art. 60.º, n.º 3 / Art. 59.º, n.º 5 CPA): condenado já aproveitou anteriormente de Liberdade Condicional.';
      legalCitations.add('Art. 60.º, n.º 3 CPA');
    } else {
      legalCitations.add('Art. 59.º, n.º 5 CPA');
    }
  }

  const milestones: ParoleMilestoneBreakdown = {
    dateHalf,
    halfAllowed,
    ...(halfBlockedReason ? { halfBlockedReason } : {}),
    dateTwoThirds,
    twoThirdsRule,
    dateFiveSixths,
    fiveSixthsApplicable,
    fiveSixthsAllowed,
    ...(fiveSixthsBlockedReason ? { fiveSixthsBlockedReason } : {}),
  };

  // Avaliação substantiva conforme Art. 59.º, n.os 1, 2, 3, 4 e 5
  const consentRegistered = Boolean(input.consentimentoReclusoLc);
  const hasPrognosisA = input.prognoseFavoravel !== false; // Se omitido no cálculo abstrato, assume apreciação positiva sujeita ao Tribunal; se false, bloqueia
  const hasOrderDefenseB = input.defesaOrdemPazSocialCompativel !== false;

  let earliestEligibleFraction: ParoleFractionCode = 'NAO_APLICA';
  let earliestEligibleDate: string | null = null;
  let activeRuleApplied: ParoleLegalRuleApplied = 'PENA_ATE_6M_NAO_APLICA';
  let substantiveRequirementsMet = false;
  let blockedReason: string | undefined;

  if (crimeClassification.inadmissibleArt63) {
    earliestEligibleFraction = 'VEDADA_ART_63';
    earliestEligibleDate = null;
    activeRuleApplied = 'ART_63_INADMISSIVEL';
    blockedReason =
      crimeClassification.art63Basis ||
      'Liberdade Condicional inadmissível ao abrigo do Art. 63.º CPA.';
    legalCitations.add('Art. 63.º CPA');
  } else if (totalDiasPena <= sixMonthFloorDays) {
    earliestEligibleFraction = 'NAO_APLICA';
    earliestEligibleDate = null;
    activeRuleApplied = 'PENA_ATE_6M_NAO_APLICA';
    blockedReason =
      'Pena igual ou inferior a 6 meses não comporta Liberdade Condicional (Art. 59.º, n.os 2 e 3 CPA — piso mínimo de 6 meses).';
    legalCitations.add('Art. 59.º, n.º 2 CPA');
  } else if (isRevocationExecution) {
    // Execução ativa por revogação (Art. 62.º CPA e Art. 60.º, n.º 4 CPA)
    earliestEligibleFraction = requiresTwoThirdsByArt59_4 ? '2/3' : '1/2';
    earliestEligibleDate = requiresTwoThirdsByArt59_4 ? dateTwoThirds : dateHalf;
    activeRuleApplied = 'ART_62_REVOGADA_PENDENTE_REMANESCENTE';
    blockedReason =
      'Liberdade Condicional revogada (Art. 62.º CPA): tempo em liberdade não descontado e regime sucessivo excluído (Art. 60.º, n.º 4 CPA); nova concessão exige apreciação judicial sobre a pena a cumprir.';
    legalCitations.add('Art. 62.º CPA');
    legalCitations.add('Art. 60.º, n.º 4 CPA');
  } else if (requiresTwoThirdsByArt59_4) {
    legalCitations.add('Art. 59.º, n.º 4 CPA');
    if (hasPrognosisA && hasOrderDefenseB) {
      earliestEligibleFraction = '2/3';
      earliestEligibleDate = dateTwoThirds;
      activeRuleApplied = 'ART_59_4_DOIS_TERCOS_CRIME_PESSOAS_OU_PERIGO_GT_5A';
      substantiveRequirementsMet = true;
    } else if (fiveSixthsAllowed && dateFiveSixths) {
      earliestEligibleFraction = '5/6';
      earliestEligibleDate = dateFiveSixths;
      activeRuleApplied = 'ART_59_5_CINCO_SEXTOS_GT_6A';
      substantiveRequirementsMet = true;
    } else {
      earliestEligibleFraction = '2/3';
      earliestEligibleDate = dateTwoThirds;
      activeRuleApplied = 'ART_59_4_DOIS_TERCOS_CRIME_PESSOAS_OU_PERIGO_GT_5A';
      substantiveRequirementsMet = false;
      blockedReason =
        'Requisitos substantivos da al. a) ou al. b) do n.º 2 não preenchidos para o marco obrigatório de 2/3 (Art. 59.º, n.º 4 CPA).';
    }
  } else {
    // Pena <= 5 anos (qualquer crime) ou > 5 anos fora de crimes contra as pessoas / perigo comum
    if (hasPrognosisA && hasOrderDefenseB && dateHalf) {
      earliestEligibleFraction = '1/2';
      earliestEligibleDate = dateHalf;
      activeRuleApplied = 'ART_59_2_METADE_6M';
      substantiveRequirementsMet = true;
      legalCitations.add('Art. 59.º, n.º 2 CPA');
    } else if (hasPrognosisA && !hasOrderDefenseB && dateTwoThirds) {
      // Art. 59.º, n.º 3: aos 2/3 dispensa a condição da al. b) do n.º 2
      earliestEligibleFraction = '2/3';
      earliestEligibleDate = dateTwoThirds;
      activeRuleApplied = 'ART_59_3_DOIS_TERCOS_PROGNOSIS';
      substantiveRequirementsMet = true;
      legalCitations.add('Art. 59.º, n.º 3 CPA');
    } else if (fiveSixthsAllowed && dateFiveSixths) {
      earliestEligibleFraction = '5/6';
      earliestEligibleDate = dateFiveSixths;
      activeRuleApplied = 'ART_59_5_CINCO_SEXTOS_GT_6A';
      substantiveRequirementsMet = true;
      legalCitations.add('Art. 59.º, n.º 5 CPA');
    } else {
      earliestEligibleFraction = '2/3';
      earliestEligibleDate = dateTwoThirds;
      activeRuleApplied = 'ART_59_3_DOIS_TERCOS_PROGNOSIS';
      substantiveRequirementsMet = false;
      blockedReason =
        'Prognose social favorável (Art. 59.º, n.º 2, al. a) CPA) não verificada e marco de 5/6 indisponível ou bloqueado.';
    }
  }

  const temporalThresholdReached = Boolean(
    !pausedForEscape &&
      earliestEligibleDate !== null &&
      refIso >= earliestEligibleDate &&
      floor6MonthsMet
  );

  if (!isRevocationExecution && !crimeClassification.inadmissibleArt63 && totalDiasPena > sixMonthFloorDays) {
    if (pausedForEscape) {
      blockedReason = 'Contagem suspensa por evasão ativa.';
    } else if (!floor6MonthsMet) {
      blockedReason = `Piso mínimo de 6 meses de cumprimento efetivo não atingido (${effectiveServedDays}/${sixMonthFloorDays} dias c/ detração — Art. 59.º, n.os 2 e 3 CPA).`;
    } else if (earliestEligibleDate && refIso < earliestEligibleDate) {
      blockedReason = `Marco legal (${earliestEligibleFraction}) só é atingido em ${earliestEligibleDate}.`;
    } else if (!consentRegistered) {
      blockedReason =
        'Elegibilidade temporal atingida, mas a aplicação depende sempre do consentimento do condenado (Art. 59.º, n.º 1 CPA).';
      legalCitations.add('Art. 59.º, n.º 1 CPA');
    }
  }

  const isTechnicallyEligible = Boolean(
    !pausedForEscape &&
      !crimeClassification.inadmissibleArt63 &&
      !isRevocationExecution &&
      totalDiasPena > sixMonthFloorDays &&
      temporalThresholdReached &&
      floor6MonthsMet &&
      substantiveRequirementsMet &&
      consentRegistered
  );

  return {
    ...(input.processId ? { processId: input.processId } : {}),
    ...(input.processNumber ? { processNumber: input.processNumber } : {}),
    referenceDate: refIso,
    startDate,
    totalDiasPenaBruta,
    totalDiasPena,
    diasDetracao,
    diasFuga,
    diasPerdao,
    diasForaEmLcRevogada,
    effectiveServedDays,
    sixMonthFloorDays,
    floor6mDate,
    penaSuperior5Anos,
    penaSuperior6Anos,
    dataTermoPena,
    requiresTwoThirdsByArt59_4,
    crimeClassification,
    milestones,
    auxiliaryPrognosisFactors: {
      reincidente: Boolean(input.reincidente),
      note: 'A reincidência é tratada exclusivamente como fator auxiliar de prognose, sem substituir o requisito de pena > 5 anos e natureza do crime do Art. 59.º, n.º 4 CPA.',
    },
    calculatedEligibility: {
      isTechnicallyEligible,
      temporalThresholdReached,
      earliestEligibleFraction,
      earliestEligibleDate,
      activeRuleApplied,
      floor6MonthsMet,
      consentRegistered,
      substantiveRequirementsMet,
      ...(blockedReason ? { blockedReason } : {}),
    },
    requiresJudicialGrant: true,
    judicialGrantNote:
      'Separação obrigatória (Art. 59.º CPA): o resultado técnico (`calculatedEligibility`) não concede liberdade; a decisão compete exclusivamente ao Tribunal competente.',
    legalCitations: Array.from(legalCitations),
    warnings,
  };
}

/**
 * Avalia a elegibilidade à Liberdade Condicional em Execução Sucessiva de Várias Penas
 * (Art. 60.º, n.os 1, 2, 3 e 4 CPA).
 */
export function evaluateSuccessiveParoleEligibility(
  processes: readonly ParoleProcessInput[],
  referenceDateIso?: string
): SuccessiveParoleEligibilityEvaluation {
  const refIso = normalizeIsoDateOnly(referenceDateIso);

  if (processes.length < 2) {
    return {
      isSuccessive: false,
      referenceDate: refIso,
      successiveRegimeApplicable: false,
      blockedByArt60_4: false,
      steps: [],
      sumTotalDiasPena: 0,
      sumExceeds6Years: false,
      anyProcessHasPriorParole: false,
      fiveSixthsCapDate: null,
      fiveSixthsCapAllowed: false,
      fiveSixthsCapReached: false,
      combinedEndDate: null,
      hasInadmissibleLcCrime: false,
      calculatedEligibility: {
        isTechnicallyEligible: false,
        temporalThresholdReached: false,
        earliestEligibleFraction: 'NAO_APLICA',
        earliestEligibleDate: null,
        activeRuleApplied: 'PENA_ATE_6M_NAO_APLICA',
        floor6MonthsMet: false,
        consentRegistered: false,
        substantiveRequirementsMet: false,
        blockedReason: 'São necessários pelo menos 2 processos em execução sucessiva (Art. 60.º CPA).',
      },
      requiresJudicialGrant: true,
      judicialGrantNote:
        'Separação obrigatória (Art. 60.º CPA): decisão simultânea sobre a totalidade das penas compete exclusivamente ao Tribunal.',
      legalCitations: ['Art. 60.º CPA'],
      warnings: [],
    };
  }

  const ordered = [...processes].sort((a, b) =>
    normalizeIsoDateOnly(a.startDate).localeCompare(normalizeIsoDateOnly(b.startDate))
  );

  const anyRevocationExecution = ordered.some(
    (p) =>
      Boolean(p.execucaoResultaDeRevogacaoLc) ||
      p.decisaoJudicialLcEstado === 'REVOGADA'
  );
  const anyProcessHasPriorParole = ordered.some(
    (p) =>
      Boolean(p.jaBeneficiouLcAntes) ||
      Boolean(p.execucaoResultaDeRevogacaoLc) ||
      p.decisaoJudicialLcEstado === 'REVOGADA'
  );
  const pausedForEscape = ordered.some((p) => Boolean(p.pausedForEscape));
  const consentRegistered = ordered.every((p) => Boolean(p.consentimentoReclusoLc));

  const legalCitations = new Set<string>(['Art. 60.º CPA']);
  const warnings: EligibilityWarning[] = [];

  if (anyRevocationExecution) {
    legalCitations.add('Art. 60.º, n.º 4 CPA');
    legalCitations.add('Art. 62.º CPA');
    return {
      isSuccessive: true,
      referenceDate: refIso,
      successiveRegimeApplicable: false,
      blockedByArt60_4: true,
      blockedByArt60_4Reason:
        'Exclusão do Art. 60.º, n.º 4 CPA: o regime da execução sucessiva (n.os 1 a 3) não é aplicável quando a execução da pena resultar de revogação da liberdade condicional (Art. 62.º CPA).',
      steps: [],
      sumTotalDiasPena: 0,
      sumExceeds6Years: false,
      anyProcessHasPriorParole: true,
      fiveSixthsCapDate: null,
      fiveSixthsCapAllowed: false,
      fiveSixthsCapBlockedReason:
        'Bloqueado pelo Art. 60.º, n.º 4 CPA (execução resultante de revogação de LC).',
      fiveSixthsCapReached: false,
      combinedEndDate: null,
      hasInadmissibleLcCrime: false,
      calculatedEligibility: {
        isTechnicallyEligible: false,
        temporalThresholdReached: false,
        earliestEligibleFraction: 'NAO_APLICA',
        earliestEligibleDate: null,
        activeRuleApplied: 'ART_60_4_EXCLUIDA_POS_REVOGACAO',
        floor6MonthsMet: false,
        consentRegistered,
        substantiveRequirementsMet: false,
        blockedReason:
          'Bloqueio Art. 60.º, n.º 4 e Art. 62.º CPA: execução resultante de revogação da liberdade condicional afasta o regime sucessivo dos n.os 1 a 3.',
      },
      requiresJudicialGrant: true,
      judicialGrantNote:
        'Separação obrigatória (Art. 60.º, n.º 4 e Art. 62.º CPA): apreciação exclusiva pelo Tribunal.',
      legalCitations: Array.from(legalCitations),
      warnings,
    };
  }

  const steps: SuccessiveProcessStepEvaluation[] = [];
  let rollingStart = normalizeIsoDateOnly(ordered[0].startDate);
  let sumTotalDiasPena = 0;
  let totalDetraction = 0;
  let totalEscape = 0;
  let hasInadmissibleLcCrime = false;
  let allSubstantiveMet = true;

  ordered.forEach((proc, idx) => {
    const evalProc = evaluateProcessParoleEligibility(
      {
        ...proc,
        startDate: rollingStart,
        // Em execução sucessiva a detração/fuga única ancora no arranque da cadeia salvo especificação
        diasDetracao: idx === 0 ? proc.diasDetracao : 0,
        diasFuga: idx === 0 ? proc.diasFuga : 0,
      },
      refIso
    );

    if (idx === 0) {
      totalDetraction = evalProc.diasDetracao;
      totalEscape = evalProc.diasFuga;
    }

    sumTotalDiasPena += evalProc.totalDiasPena;
    if (evalProc.crimeClassification.inadmissibleArt63) {
      hasInadmissibleLcCrime = true;
    }
    if (!evalProc.calculatedEligibility.substantiveRequirementsMet) {
      allSubstantiveMet = false;
    }

    evalProc.legalCitations.forEach((c) => legalCitations.add(c));
    warnings.push(...evalProc.warnings);

    // Art. 60.º, n.º 1: interrupção da pena a 1/2 (al. a) ou a 2/3 (al. b) nos casos do Art. 59.º, n.º 4
    let stopReason: SuccessiveProcessStepEvaluation['stopReason'];
    let stopAtDate: string;
    if (evalProc.crimeClassification.inadmissibleArt63) {
      stopReason = 'VEDADA_ART_63';
      stopAtDate = evalProc.dataTermoPena;
    } else if (evalProc.requiresTwoThirdsByArt59_4 && evalProc.milestones.dateTwoThirds) {
      stopReason = 'INTERRUPCAO_2_3_ART_60_1_B';
      stopAtDate = evalProc.milestones.dateTwoThirds;
      legalCitations.add('Art. 60.º, n.º 1, al. b) CPA');
    } else if (evalProc.milestones.halfAllowed && evalProc.milestones.dateHalf) {
      stopReason = 'INTERRUPCAO_1_2_ART_60_1_A';
      stopAtDate = evalProc.milestones.dateHalf;
      legalCitations.add('Art. 60.º, n.º 1, al. a) CPA');
    } else {
      stopReason = 'TERMO_PENA';
      stopAtDate = evalProc.dataTermoPena;
    }

    steps.push({
      ...(proc.processId ? { processId: proc.processId } : {}),
      ...(proc.processNumber ? { processNumber: proc.processNumber } : {}),
      orderIndex: idx,
      startDate: rollingStart,
      stopAtDate,
      stopReason,
      totalDiasPena: evalProc.totalDiasPena,
      dataLc12: evalProc.milestones.dateHalf,
      dataLc23: evalProc.milestones.dateTwoThirds,
      dataTermoPena: evalProc.dataTermoPena,
      requiresTwoThirdsByArt59_4: evalProc.requiresTwoThirdsByArt59_4,
      inadmissibleArt63: evalProc.crimeClassification.inadmissibleArt63,
    });

    rollingStart = stopAtDate;
  });

  legalCitations.add('Art. 60.º, n.º 2 CPA');

  const earliestStart = steps[0].startDate;
  const sixYearsDays = diffDaysIso(earliestStart, addYearsIso(earliestStart, 6));
  const sumExceeds6Years = sumTotalDiasPena > sixYearsDays;

  const combinedEndDate =
    sumTotalDiasPena > 0
      ? addDaysIso(earliestStart, sumTotalDiasPena - totalDetraction + totalEscape)
      : null;

  const fiveSixthsCapAllowed = Boolean(
    sumExceeds6Years &&
      !anyProcessHasPriorParole &&
      !hasInadmissibleLcCrime &&
      sumTotalDiasPena > 0
  );

  let fiveSixthsCapBlockedReason: string | undefined;
  if (sumExceeds6Years) {
    if (hasInadmissibleLcCrime) {
      fiveSixthsCapBlockedReason =
        'Bloqueado pelo Art. 63.º CPA: há crime inadmissível na cadeia de execução.';
    } else if (anyProcessHasPriorParole) {
      fiveSixthsCapBlockedReason =
        'Bloqueado pelo Art. 60.º, n.º 3 CPA: o condenado já aproveitou anteriormente de liberdade condicional («se dela não tiver antes aproveitado»).';
      legalCitations.add('Art. 60.º, n.º 3 CPA');
    } else {
      legalCitations.add('Art. 60.º, n.º 3 CPA');
    }
  }

  const fiveSixthsCapDate = fiveSixthsCapAllowed
    ? addDaysIso(
        earliestStart,
        Math.round(sumTotalDiasPena * (5 / 6)) - totalDetraction + totalEscape
      )
    : null;

  const fiveSixthsCapReached = Boolean(
    !pausedForEscape && fiveSixthsCapDate !== null && refIso >= fiveSixthsCapDate
  );

  const lastStep = steps[steps.length - 1];
  const sequentialThresholdDate = lastStep ? lastStep.stopAtDate : null;

  // Em execução sucessiva, a decisão simultânea (Art. 60.º, n.º 2) ocorre no termo da cadeia de interrupções
  // ou logo que atingidos os 5/6 da soma (Art. 60.º, n.º 3) quando aplicáveis e mais favoráveis.
  let earliestEligibleDate: string | null = sequentialThresholdDate;
  let earliestEligibleFraction: ParoleFractionCode =
    lastStep?.requiresTwoThirdsByArt59_4 ? '2/3' : '1/2';
  let activeRuleApplied: ParoleLegalRuleApplied =
    lastStep?.requiresTwoThirdsByArt59_4
      ? 'ART_59_4_DOIS_TERCOS_CRIME_PESSOAS_OU_PERIGO_GT_5A'
      : 'ART_59_2_METADE_6M';

  if (
    fiveSixthsCapAllowed &&
    fiveSixthsCapDate &&
    (!sequentialThresholdDate || fiveSixthsCapDate <= sequentialThresholdDate)
  ) {
    earliestEligibleDate = fiveSixthsCapDate;
    earliestEligibleFraction = '5/6';
    activeRuleApplied = 'ART_60_3_SUCESSIVA_CINCO_SEXTOS';
  }

  if (hasInadmissibleLcCrime) {
    earliestEligibleDate = null;
    earliestEligibleFraction = 'VEDADA_ART_63';
    activeRuleApplied = 'ART_63_INADMISSIVEL';
  }

  const sixMonthFloorDays = Math.max(
    180,
    diffDaysIso(earliestStart, addMonthsIso(earliestStart, 6))
  );
  const effectiveServedDays =
    Math.max(0, diffDaysIso(earliestStart, refIso) - totalEscape) + totalDetraction;
  const floor6MonthsMet = effectiveServedDays >= sixMonthFloorDays;

  const temporalThresholdReached = Boolean(
    !pausedForEscape &&
      !hasInadmissibleLcCrime &&
      floor6MonthsMet &&
      earliestEligibleDate !== null &&
      refIso >= earliestEligibleDate
  );

  let blockedReason: string | undefined;
  if (hasInadmissibleLcCrime) {
    blockedReason = 'Liberdade Condicional vedada pelo Art. 63.º CPA em processo integrante da execução sucessiva.';
  } else if (pausedForEscape) {
    blockedReason = 'Contagem suspensa por evasão ativa.';
  } else if (!floor6MonthsMet) {
    blockedReason = 'Piso mínimo de 6 meses de cumprimento efetivo ainda não atingido.';
  } else if (earliestEligibleDate && refIso < earliestEligibleDate) {
    blockedReason = `Apreciação simultânea (Art. 60.º, n.º 2 CPA) só disponível em ${earliestEligibleDate}.`;
  } else if (!consentRegistered) {
    blockedReason = 'Apreciação simultânea exige consentimento expresso do condenado (Art. 59.º, n.º 1 CPA).';
  }

  const isTechnicallyEligible = Boolean(
    !hasInadmissibleLcCrime &&
      !pausedForEscape &&
      temporalThresholdReached &&
      floor6MonthsMet &&
      allSubstantiveMet &&
      consentRegistered
  );

  return {
    isSuccessive: true,
    referenceDate: refIso,
    successiveRegimeApplicable: true,
    blockedByArt60_4: false,
    steps,
    sumTotalDiasPena,
    sumExceeds6Years,
    anyProcessHasPriorParole,
    fiveSixthsCapDate,
    fiveSixthsCapAllowed,
    ...(fiveSixthsCapBlockedReason ? { fiveSixthsCapBlockedReason } : {}),
    fiveSixthsCapReached,
    combinedEndDate,
    hasInadmissibleLcCrime,
    calculatedEligibility: {
      isTechnicallyEligible,
      temporalThresholdReached,
      earliestEligibleFraction,
      earliestEligibleDate,
      activeRuleApplied,
      floor6MonthsMet,
      consentRegistered,
      substantiveRequirementsMet: allSubstantiveMet,
      ...(blockedReason ? { blockedReason } : {}),
    },
    requiresJudicialGrant: true,
    judicialGrantNote:
      'Separação obrigatória (Art. 60.º, n.º 2 CPA): a apreciação e concessão simultânea da Liberdade Condicional competem exclusivamente ao Tribunal.',
    legalCitations: Array.from(legalCitations),
    warnings,
  };
}
