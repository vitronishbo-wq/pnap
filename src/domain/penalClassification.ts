import {
  CPA_ANGOLA_2020_CATALOG,
  normalizeCpaSearchText,
  type CpaArticleEntry,
  type CpaCatalogBlock,
  type CpaImputationRule,
  type CpaLegalFamilyCode,
} from '../data/cpaAngola2020';
import type { CrimeFamilyCode, DefinitiveBlockCode } from '../types/pnap';

/**
 * PNAP — Módulo 2 (Camada 1): Classificação Operacional de Crimes
 *
 * Mapeia as famílias jurídicas imutáveis de `cpaAngola2020.ts` para grupos
 * operacionais de triagem (Grupo A / B / C), sem alterar o catálogo legal.
 */

export type OperationalCrimeGroup =
  | 'GRUPO_A_PESSOAS'
  | 'GRUPO_B_PATRIMONIO'
  | 'GRUPO_C_ORDEM_PUBLICA';

export interface OperationalCrimeGroupMetadata {
  readonly code: OperationalCrimeGroup;
  readonly label: string;
  readonly shortLabel: string;
  readonly defaultDefinitiveBlock: DefinitiveBlockCode;
  readonly catalogBlock: CpaCatalogBlock;
}

export const OPERATIONAL_CRIME_GROUP_METADATA: Record<
  OperationalCrimeGroup,
  OperationalCrimeGroupMetadata
> = {
  GRUPO_A_PESSOAS: {
    code: 'GRUPO_A_PESSOAS',
    label: 'Grupo A · Crimes contra as Pessoas',
    shortLabel: 'Grupo A (Pessoas)',
    defaultDefinitiveBlock: 'BLOCO_A_PESSOAS',
    catalogBlock: 'BLOCO_A_PESSOAS',
  },
  GRUPO_B_PATRIMONIO: {
    code: 'GRUPO_B_PATRIMONIO',
    label: 'Grupo B · Crimes contra a Propriedade / Património',
    shortLabel: 'Grupo B (Património)',
    defaultDefinitiveBlock: 'BLOCO_B_PROPRIEDADE',
    catalogBlock: 'BLOCO_B_PROPRIEDADE',
  },
  GRUPO_C_ORDEM_PUBLICA: {
    code: 'GRUPO_C_ORDEM_PUBLICA',
    label: 'Grupo C · Crimes contra a Ordem e Tranquilidade Públicas',
    shortLabel: 'Grupo C (Ordem Pública)',
    defaultDefinitiveBlock: 'BLOCO_C_ORDEM_PUBLICA',
    catalogBlock: 'BLOCO_C_ORDEM_PUBLICA',
  },
};

export const CPA_FAMILY_TO_OPERATIONAL_GROUP: Record<
  CpaLegalFamilyCode,
  OperationalCrimeGroup
> = {
  VIDA: 'GRUPO_A_PESSOAS',
  VIDA_INTRAUTERINA: 'GRUPO_A_PESSOAS',
  INTEGRIDADE_FISICA: 'GRUPO_A_PESSOAS',
  LIBERDADE_PESSOAL: 'GRUPO_A_PESSOAS',
  LIBERDADE_AUTODETERMINACAO_SEXUAL: 'GRUPO_A_PESSOAS',
  PERIGO_VIDA_SAUDE: 'GRUPO_A_PESSOAS',
  FE_PUBLICA_ORDEM_PROFISSIONAL: 'GRUPO_A_PESSOAS',
  DIGNIDADE_IGUALDADE: 'GRUPO_A_PESSOAS',
  HONRA: 'GRUPO_A_PESSOAS',
  RESPEITO_MORTOS: 'GRUPO_A_PESSOAS',
  LIBERDADE_IMPRENSA: 'GRUPO_A_PESSOAS',
  PRIVACIDADE_DOMICILIO_SEGREDO: 'GRUPO_A_PESSOAS',
  LIBERDADE_GARANTIAS_PESSOAIS: 'GRUPO_A_PESSOAS',
  PROPRIEDADE_PATRIMONIO: 'GRUPO_B_PATRIMONIO',
  ORDEM_PAZ_PUBLICA: 'GRUPO_C_ORDEM_PUBLICA',
  LIBERDADE_RELIGIOSA_ORDEM_PUBLICA: 'GRUPO_C_ORDEM_PUBLICA',
  CRIMINALIDADE_ORGANIZADA: 'GRUPO_C_ORDEM_PUBLICA',
  SEGURANCA_TERRORISMO: 'GRUPO_C_ORDEM_PUBLICA',
};

export function mapCpaFamilyToOperationalGroup(
  family: CpaLegalFamilyCode
): OperationalCrimeGroup {
  return CPA_FAMILY_TO_OPERATIONAL_GROUP[family];
}

export function mapLegacyCrimeFamilyToOperationalGroup(
  family?: CrimeFamilyCode | string | null
): OperationalCrimeGroup | null {
  if (!family) return null;
  switch (family) {
    case 'CONTRA_PESSOAS':
      return 'GRUPO_A_PESSOAS';
    case 'CONTRA_PATRIMONIO':
    case 'ECONOMICO_FINANCEIRO':
      return 'GRUPO_B_PATRIMONIO';
    case 'ORDEM_PUBLICA':
    case 'CRIMINALIDADE_ORGANIZADA':
    case 'TRAFICO_ESTUPEFACIENTES':
      return 'GRUPO_C_ORDEM_PUBLICA';
    default:
      return null;
  }
}

export function mapOperationalGroupToLegacyCrimeFamily(
  group: OperationalCrimeGroup,
  cpaFamily?: CpaLegalFamilyCode
): CrimeFamilyCode {
  if (group === 'GRUPO_A_PESSOAS') return 'CONTRA_PESSOAS';
  if (group === 'GRUPO_B_PATRIMONIO') return 'CONTRA_PATRIMONIO';
  if (cpaFamily === 'CRIMINALIDADE_ORGANIZADA') return 'CRIMINALIDADE_ORGANIZADA';
  return 'ORDEM_PUBLICA';
}

export function isCpaPendingQuarantined(
  entry: Pick<CpaArticleEntry, 'verificationStatus'>,
  rule?: Pick<CpaImputationRule, 'verificationStatus'>
): boolean {
  return entry.verificationStatus === 'PENDING' || rule?.verificationStatus === 'PENDING';
}

export interface OperationalCrimeClassification {
  readonly articleNumber: number;
  readonly officialName: string;
  readonly cpaFamily: CpaLegalFamilyCode;
  readonly operationalGroup: OperationalCrimeGroup;
  readonly legacyCrimeFamily: CrimeFamilyCode;
  readonly defaultDefinitiveBlock: DefinitiveBlockCode;
  readonly isPendingQuarantined: boolean;
  readonly pendingReason?: string;
  readonly normalizedLabel: string;
}

export function getOperationalCrimeClassification(
  entry: CpaArticleEntry,
  rule?: CpaImputationRule
): OperationalCrimeClassification {
  const operationalGroup = mapCpaFamilyToOperationalGroup(entry.crimeFamilyCode);
  const meta = OPERATIONAL_CRIME_GROUP_METADATA[operationalGroup];
  const isPending = isCpaPendingQuarantined(entry, rule);

  return {
    articleNumber: entry.articleNumber,
    officialName: entry.officialName,
    cpaFamily: entry.crimeFamilyCode,
    operationalGroup,
    legacyCrimeFamily: mapOperationalGroupToLegacyCrimeFamily(
      operationalGroup,
      entry.crimeFamilyCode
    ),
    defaultDefinitiveBlock: meta.defaultDefinitiveBlock,
    isPendingQuarantined: isPending,
    pendingReason: isPending
      ? rule?.pendingNote || entry.pendingNote || 'Conferência documental pendente.'
      : undefined,
    normalizedLabel: normalizeCpaSearchText(`${entry.officialName} art ${entry.articleNumber}`),
  };
}

/**
 * Resolve uma entrada do catálogo CPA a partir de registos históricos em texto livre
 * (retrocompatibilidade sem migração obrigatória).
 */
export function findCpaEntryFromFreeText(
  crimeText?: string,
  penalArticleText?: string
): CpaArticleEntry | undefined {
  const articleRaw = (penalArticleText || '').trim();
  const articleMatch = articleRaw.match(/\b(\d{3})\b/);
  if (articleMatch) {
    const parsed = Number(articleMatch[1]);
    const byArticle = CPA_ANGOLA_2020_CATALOG.find((e) => e.articleNumber === parsed);
    if (byArticle) return byArticle;
  }

  const normalizedCrime = normalizeCpaSearchText(crimeText || '');
  if (!normalizedCrime) return undefined;

  const exactByName = CPA_ANGOLA_2020_CATALOG.find(
    (e) => normalizeCpaSearchText(e.officialName) === normalizedCrime
  );
  if (exactByName) return exactByName;

  const crimeMatchInText = normalizedCrime.match(/\b(\d{3})\b/);
  if (crimeMatchInText) {
    const parsed = Number(crimeMatchInText[1]);
    const byNumInCrime = CPA_ANGOLA_2020_CATALOG.find((e) => e.articleNumber === parsed);
    if (byNumInCrime) return byNumInCrime;
  }

  return undefined;
}
