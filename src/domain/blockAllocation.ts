import {
  CPA_ANGOLA_2020_CATALOG,
  normalizeCpaSearchText,
  type CpaArticleEntry,
  type CpaImputationRule,
} from '../data/cpaAngola2020';
import type { CrimeFamilyCode, DefinitiveBlockCode } from '../types/pnap';
import {
  OPERATIONAL_CRIME_GROUP_METADATA,
  findCpaEntryFromFreeText,
  getOperationalCrimeClassification,
  isCpaPendingQuarantined,
  mapCpaFamilyToOperationalGroup,
  mapLegacyCrimeFamilyToOperationalGroup,
  mapOperationalGroupToLegacyCrimeFamily,
  type OperationalCrimeGroup,
} from './penalClassification';

/**
 * PNAP — Módulo 2 (Camada 2): Política Configurável de Triagem por Bloco
 *
 * REGRA DE SEGURANÇA (NÃO DETERMINÍSTICA):
 * A compatibilidade crime <-> bloco atua exclusivamente como filtro de triagem e
 * alerta indicativo de incompatibilidade. Nunca constitui bloqueio automático rígido
 * e permite sempre exceção justificada por segurança, vulnerabilidade, regime ou
 * avaliação técnica individual.
 */

export type BlockCompatibilityExceptionReason =
  | 'SEGURANCA'
  | 'VULNERABILIDADE'
  | 'REGIME'
  | 'AVALIACAO_TECNICA_INDIVIDUAL';

export const BLOCK_EXCEPTION_REASON_LABELS: Record<
  BlockCompatibilityExceptionReason,
  string
> = {
  SEGURANCA: 'Segurança / Prevenção de conflitos',
  VULNERABILIDADE: 'Vulnerabilidade / Proteção especial',
  REGIME: 'Regime de execução / Etapa disciplinar',
  AVALIACAO_TECNICA_INDIVIDUAL: 'Avaliação técnica individual',
};

export interface EstablishmentBlockPolicy {
  readonly establishmentId?: string;
  readonly groupCompatibility: Record<OperationalCrimeGroup, readonly DefinitiveBlockCode[]>;
  readonly blockIdOverrides?: Record<string, OperationalCrimeGroup | null>;
}

export const DEFAULT_ESTABLISHMENT_BLOCK_POLICY: EstablishmentBlockPolicy = {
  groupCompatibility: {
    GRUPO_A_PESSOAS: ['BLOCO_A_PESSOAS'],
    GRUPO_B_PATRIMONIO: ['BLOCO_B_PROPRIEDADE'],
    GRUPO_C_ORDEM_PUBLICA: ['BLOCO_C_ORDEM_PUBLICA'],
  },
};

export function createEstablishmentBlockPolicy(
  overrides?: Partial<EstablishmentBlockPolicy>
): EstablishmentBlockPolicy {
  return {
    establishmentId: overrides?.establishmentId,
    groupCompatibility: {
      ...DEFAULT_ESTABLISHMENT_BLOCK_POLICY.groupCompatibility,
      ...(overrides?.groupCompatibility || {}),
    },
    blockIdOverrides: overrides?.blockIdOverrides,
  };
}

export const DEFINITIVE_BLOCK_SHORT_LABELS: Record<DefinitiveBlockCode, string> = {
  BLOCO_A_PESSOAS: 'Bloco A (Pessoas)',
  BLOCO_B_PROPRIEDADE: 'Bloco B (Património)',
  BLOCO_C_ORDEM_PUBLICA: 'Bloco C (Ordem Pública)',
};

export type BlockReferenceInput =
  | DefinitiveBlockCode
  | OperationalCrimeGroup
  | {
      readonly blockId?: string;
      readonly name?: string;
      readonly definitiveBlockCode?: DefinitiveBlockCode;
    }
  | string
  | null
  | undefined;

const DEFINITIVE_TO_GROUP: Record<DefinitiveBlockCode, OperationalCrimeGroup> = {
  BLOCO_A_PESSOAS: 'GRUPO_A_PESSOAS',
  BLOCO_B_PROPRIEDADE: 'GRUPO_B_PATRIMONIO',
  BLOCO_C_ORDEM_PUBLICA: 'GRUPO_C_ORDEM_PUBLICA',
};

const NON_CRIME_SCREENING_BLOCK_REGEX =
  /\b(sanitari[oa]|internamento|clinic[oa]|contagio|materno|triagem|observacao|recepcao|rececao|disciplinar|seguranca\s+maxima|oficina|regime\s+aberto|misto|reinsercao|provisori[oa]|todos?)\b/;

/**
 * Resolve o grupo operacional associado a um bloco lógico (`DefinitiveBlockCode`)
 * ou a um bloco físico do estabelecimento. Blocos especializados (Triagem, Saúde,
 * Misto, Disciplinar, Segurança Máxima, Regime Aberto) retornam `null` (neutro).
 */
export function resolveOperationalGroupFromBlock(
  blockInput: BlockReferenceInput,
  policy: EstablishmentBlockPolicy = DEFAULT_ESTABLISHMENT_BLOCK_POLICY
): OperationalCrimeGroup | null {
  if (!blockInput) return null;

  if (typeof blockInput === 'object') {
    if (
      blockInput.blockId &&
      policy.blockIdOverrides &&
      Object.prototype.hasOwnProperty.call(policy.blockIdOverrides, blockInput.blockId)
    ) {
      return policy.blockIdOverrides[blockInput.blockId] ?? null;
    }
    if (blockInput.definitiveBlockCode && DEFINITIVE_TO_GROUP[blockInput.definitiveBlockCode]) {
      return DEFINITIVE_TO_GROUP[blockInput.definitiveBlockCode];
    }
  }

  const rawText =
    typeof blockInput === 'string'
      ? blockInput
      : blockInput.name || blockInput.blockId || '';
  const trimmed = rawText.trim();
  if (!trimmed) return null;

  if (
    trimmed === 'BLOCO_A_PESSOAS' ||
    trimmed === 'BLOCO_B_PROPRIEDADE' ||
    trimmed === 'BLOCO_C_ORDEM_PUBLICA'
  ) {
    return DEFINITIVE_TO_GROUP[trimmed];
  }
  if (
    trimmed === 'GRUPO_A_PESSOAS' ||
    trimmed === 'GRUPO_B_PATRIMONIO' ||
    trimmed === 'GRUPO_C_ORDEM_PUBLICA'
  ) {
    return trimmed;
  }

  const normalized = normalizeCpaSearchText(trimmed);
  if (NON_CRIME_SCREENING_BLOCK_REGEX.test(normalized)) {
    return null;
  }

  if (/\bcontra\s+(?:as\s+)?pessoas\b|\bbloco\s*a\b/.test(normalized)) {
    return 'GRUPO_A_PESSOAS';
  }
  if (/\bpropriedade\b|\bpatrimonio\b|\bbloco\s*b\b/.test(normalized)) {
    return 'GRUPO_B_PATRIMONIO';
  }
  if (
    /\bordem\s+e\s+tranquilidade\b|\bordem\s+publica\b|\bbloco\s*c\b/.test(normalized)
  ) {
    return 'GRUPO_C_ORDEM_PUBLICA';
  }

  return null;
}

export function resolveDefinitiveBlockFromBlockInput(
  blockInput: BlockReferenceInput,
  policy: EstablishmentBlockPolicy = DEFAULT_ESTABLISHMENT_BLOCK_POLICY
): DefinitiveBlockCode | null {
  if (
    blockInput === 'BLOCO_A_PESSOAS' ||
    blockInput === 'BLOCO_B_PROPRIEDADE' ||
    blockInput === 'BLOCO_C_ORDEM_PUBLICA'
  ) {
    return blockInput;
  }
  if (typeof blockInput === 'object' && blockInput?.definitiveBlockCode) {
    return blockInput.definitiveBlockCode;
  }
  const group = resolveOperationalGroupFromBlock(blockInput, policy);
  if (!group) return null;
  return OPERATIONAL_CRIME_GROUP_METADATA[group].defaultDefinitiveBlock;
}

export interface CpaSelectableOption {
  readonly optionId: string;
  readonly entry: CpaArticleEntry;
  readonly rule?: CpaImputationRule;
  readonly articleNumber: number;
  readonly officialName: string;
  readonly citation: string;
  readonly displayLabel: string;
  readonly articleValue: string;
  readonly operationalGroup: OperationalCrimeGroup;
  readonly legacyCrimeFamily: CrimeFamilyCode;
  readonly compatibleDefinitiveBlocks: readonly DefinitiveBlockCode[];
  readonly isPendingQuarantined: boolean;
  readonly pendingBadgeText?: '[Conferência Pendente]';
  readonly amendedByLei12_24: boolean;
}

function buildOption(
  entry: CpaArticleEntry,
  policy: EstablishmentBlockPolicy,
  rule?: CpaImputationRule
): CpaSelectableOption {
  const operationalGroup = mapCpaFamilyToOperationalGroup(entry.crimeFamilyCode);
  const compatibleDefinitiveBlocks = policy.groupCompatibility[operationalGroup];
  const isPending = isCpaPendingQuarantined(entry, rule);
  const citation = rule ? rule.citation : `Art. ${entry.articleNumber}.º`;
  const ruleSuffix = rule
    ? `${rule.numberRef}${rule.paragraphRef ? `-${rule.paragraphRef}` : ''}`
    : '';

  return {
    optionId: rule ? `art-${entry.articleNumber}-r-${ruleSuffix}` : `art-${entry.articleNumber}`,
    entry,
    rule,
    articleNumber: entry.articleNumber,
    officialName: entry.officialName,
    citation,
    displayLabel: `${entry.officialName} — ${citation}`,
    articleValue: `${citation} CPA`,
    operationalGroup,
    legacyCrimeFamily: mapOperationalGroupToLegacyCrimeFamily(
      operationalGroup,
      entry.crimeFamilyCode
    ),
    compatibleDefinitiveBlocks,
    isPendingQuarantined: isPending,
    pendingBadgeText: isPending ? '[Conferência Pendente]' : undefined,
    amendedByLei12_24: entry.amendedBy.includes('Lei n.º 12/24'),
  };
}

/**
 * Devolve apenas imputações penais efectivamente seleccionáveis (`selectableAsImputation === true`),
 * expandindo regras granulares seleccionáveis (`imputationRules[]`) quando existentes.
 */
export function getSelectableCpaOptions(
  policy: EstablishmentBlockPolicy = DEFAULT_ESTABLISHMENT_BLOCK_POLICY
): readonly CpaSelectableOption[] {
  const options: CpaSelectableOption[] = [];

  for (const entry of CPA_ANGOLA_2020_CATALOG) {
    if (!entry.selectableAsImputation) continue;

    if (entry.imputationRules && entry.imputationRules.length > 0) {
      const selectableRules = entry.imputationRules.filter((r) => r.selectableAsImputation);
      for (const rule of selectableRules) {
        options.push(buildOption(entry, policy, rule));
      }
      continue;
    }

    options.push(buildOption(entry, policy));
  }

  return options;
}

export interface FilterCpaCrimesOptions {
  readonly block?: BlockReferenceInput;
  readonly policy?: EstablishmentBlockPolicy;
  readonly limit?: number;
  readonly includeQuarantined?: boolean;
}

function isOptionCompatibleWithBlock(
  option: CpaSelectableOption,
  blockInput: BlockReferenceInput,
  policy: EstablishmentBlockPolicy
): boolean {
  const definitiveBlock = resolveDefinitiveBlockFromBlockInput(blockInput, policy);
  if (definitiveBlock) {
    return option.compatibleDefinitiveBlocks.includes(definitiveBlock);
  }
  const blockGroup = resolveOperationalGroupFromBlock(blockInput, policy);
  if (!blockGroup) return true;
  return option.operationalGroup === blockGroup;
}

/**
 * Pesquisa e filtragem operacional por bloco (A, B, C) com normalização de acentos e maiúsculas.
 */
export function filterCpaCrimesForBlock(
  query: string,
  options?: FilterCpaCrimesOptions
): readonly CpaSelectableOption[] {
  const policy = options?.policy || DEFAULT_ESTABLISHMENT_BLOCK_POLICY;
  const includeQuarantined = options?.includeQuarantined ?? true;
  const normalizedQuery = normalizeCpaSearchText(query);
  const articleDigitsMatch = normalizedQuery.match(/^(?:art(?:igo)?\.?\s*)?(\d{1,3})[ºo°.]*$/);
  const targetArticle = articleDigitsMatch ? Number(articleDigitsMatch[1]) : null;

  const allOptions = getSelectableCpaOptions(policy);
  const matched: Array<{ option: CpaSelectableOption; score: number }> = [];

  for (const option of allOptions) {
    if (!includeQuarantined && option.isPendingQuarantined) continue;
    if (!isOptionCompatibleWithBlock(option, options?.block, policy)) continue;

    if (!normalizedQuery) {
      matched.push({ option, score: 100 });
      continue;
    }

    if (targetArticle !== null) {
      if (option.articleNumber === targetArticle) {
        matched.push({ option, score: 0 });
      }
      continue;
    }

    const normName = normalizeCpaSearchText(option.officialName);
    const normCitation = normalizeCpaSearchText(option.citation);
    const normDisplay = normalizeCpaSearchText(option.displayLabel);

    if (normName.startsWith(normalizedQuery)) {
      matched.push({ option, score: 1 });
    } else if (normName.includes(normalizedQuery)) {
      matched.push({ option, score: 2 });
    } else if (
      normCitation.includes(normalizedQuery) ||
      normDisplay.includes(normalizedQuery) ||
      String(option.articleNumber).includes(normalizedQuery)
    ) {
      matched.push({ option, score: 3 });
    }
  }

  matched.sort((a, b) => {
    if (a.score !== b.score) return a.score - b.score;
    return a.option.articleNumber - b.option.articleNumber;
  });

  const sorted = matched.map((m) => m.option);
  if (typeof options?.limit === 'number' && options.limit > 0) {
    return sorted.slice(0, options.limit);
  }
  return sorted;
}

export type BlockCompatibilityStatus =
  | 'COMPATIBLE'
  | 'INCOMPATIBILITY_ALERT'
  | 'NEUTRAL_SCREENING';

export interface BlockCrimeCompatibilityAssessment {
  readonly status: BlockCompatibilityStatus;
  readonly compatible: boolean;
  /** Nunca bloqueia automaticamente; compatibilidade é exclusivamente indicativa/triagem. */
  readonly hardBlocked: false;
  readonly requiresJustificationForException: boolean;
  readonly isPendingQuarantined: boolean;
  readonly pendingNotice?: string;
  readonly alertMessage?: string;
  readonly crimeOperationalGroup: OperationalCrimeGroup | null;
  readonly blockOperationalGroup: OperationalCrimeGroup | null;
  readonly recommendedDefinitiveBlocks: readonly DefinitiveBlockCode[];
  readonly exceptionReasonsAllowed: readonly BlockCompatibilityExceptionReason[];
}

export interface EvaluateBlockCrimeCompatibilityInput {
  readonly block: BlockReferenceInput;
  readonly selectedOption?: CpaSelectableOption | null;
  readonly entry?: CpaArticleEntry | null;
  readonly rule?: CpaImputationRule | null;
  readonly freeTextCrime?: string;
  readonly freeTextArticle?: string;
  readonly legacyCrimeFamily?: CrimeFamilyCode | string | null;
  readonly policy?: EstablishmentBlockPolicy;
}

const ALL_EXCEPTION_REASONS: readonly BlockCompatibilityExceptionReason[] = [
  'SEGURANCA',
  'VULNERABILIDADE',
  'REGIME',
  'AVALIACAO_TECNICA_INDIVIDUAL',
];

/**
 * Avalia compatibilidade não-determinística entre Bloco e Crime/Artigo CPA.
 * Itens PENDING (296.º, 392.º, 401.º, 406.º) nunca acionam bloqueios rígidos.
 */
export function evaluateBlockCrimeCompatibility(
  input: EvaluateBlockCrimeCompatibilityInput
): BlockCrimeCompatibilityAssessment {
  const policy = input.policy || DEFAULT_ESTABLISHMENT_BLOCK_POLICY;
  const blockGroup = resolveOperationalGroupFromBlock(input.block, policy);

  const resolvedEntry =
    input.selectedOption?.entry ||
    input.entry ||
    findCpaEntryFromFreeText(input.freeTextCrime, input.freeTextArticle);
  const resolvedRule = input.selectedOption?.rule || input.rule || undefined;

  const isPendingQuarantined = resolvedEntry
    ? isCpaPendingQuarantined(resolvedEntry, resolvedRule)
    : false;

  const pendingNotice = isPendingQuarantined
    ? `[Conferência Pendente] Art. ${resolvedEntry!.articleNumber}.º em conferência literal no Diário da República — triagem meramente indicativa, sem bloqueio automático.`
    : undefined;

  let crimeGroup: OperationalCrimeGroup | null = null;
  if (input.selectedOption) {
    crimeGroup = input.selectedOption.operationalGroup;
  } else if (resolvedEntry) {
    crimeGroup = getOperationalCrimeClassification(resolvedEntry, resolvedRule).operationalGroup;
  } else if (input.legacyCrimeFamily) {
    crimeGroup = mapLegacyCrimeFamilyToOperationalGroup(input.legacyCrimeFamily);
  }

  const recommendedDefinitiveBlocks: readonly DefinitiveBlockCode[] = crimeGroup
    ? policy.groupCompatibility[crimeGroup]
    : [];

  if (!blockGroup || !crimeGroup) {
    return {
      status: 'NEUTRAL_SCREENING',
      compatible: true,
      hardBlocked: false,
      requiresJustificationForException: false,
      isPendingQuarantined,
      pendingNotice,
      crimeOperationalGroup: crimeGroup,
      blockOperationalGroup: blockGroup,
      recommendedDefinitiveBlocks,
      exceptionReasonsAllowed: ALL_EXCEPTION_REASONS,
    };
  }

  const targetDefBlock = resolveDefinitiveBlockFromBlockInput(input.block, policy);
  const matchesPolicy = targetDefBlock
    ? recommendedDefinitiveBlocks.includes(targetDefBlock)
    : blockGroup === crimeGroup;

  if (matchesPolicy) {
    return {
      status: 'COMPATIBLE',
      compatible: true,
      hardBlocked: false,
      requiresJustificationForException: false,
      isPendingQuarantined,
      pendingNotice,
      crimeOperationalGroup: crimeGroup,
      blockOperationalGroup: blockGroup,
      recommendedDefinitiveBlocks,
      exceptionReasonsAllowed: ALL_EXCEPTION_REASONS,
    };
  }

  const crimeMeta = OPERATIONAL_CRIME_GROUP_METADATA[crimeGroup];
  const blockMeta = OPERATIONAL_CRIME_GROUP_METADATA[blockGroup];
  const recommendedText = recommendedDefinitiveBlocks
    .map((b) => DEFINITIVE_BLOCK_SHORT_LABELS[b])
    .join(', ');

  return {
    status: 'INCOMPATIBILITY_ALERT',
    compatible: false,
    hardBlocked: false,
    requiresJustificationForException: true,
    isPendingQuarantined,
    pendingNotice,
    alertMessage: `Alerta de Triagem (não bloqueante): crime enquadrado em ${crimeMeta.shortLabel} selecionado para ${blockMeta.shortLabel}. Recomendação padrão: ${recommendedText}. Pode prosseguir mediante justificação operacional.`,
    crimeOperationalGroup: crimeGroup,
    blockOperationalGroup: blockGroup,
    recommendedDefinitiveBlocks,
    exceptionReasonsAllowed: ALL_EXCEPTION_REASONS,
  };
}

export function isPhysicalBlockCompatibleWithCrime(
  block: { readonly blockId?: string; readonly name?: string },
  crimeInput: Omit<EvaluateBlockCrimeCompatibilityInput, 'block'>,
  policy: EstablishmentBlockPolicy = DEFAULT_ESTABLISHMENT_BLOCK_POLICY
): boolean {
  const assessment = evaluateBlockCrimeCompatibility({
    ...crimeInput,
    block,
    policy,
  });
  return assessment.compatible;
}

export function getCompatibleDefinitiveBlocksForCrime(
  crimeInput: Omit<EvaluateBlockCrimeCompatibilityInput, 'block'>,
  policy: EstablishmentBlockPolicy = DEFAULT_ESTABLISHMENT_BLOCK_POLICY
): readonly DefinitiveBlockCode[] {
  const assessment = evaluateBlockCrimeCompatibility({
    ...crimeInput,
    block: null,
    policy,
  });
  return assessment.recommendedDefinitiveBlocks;
}
