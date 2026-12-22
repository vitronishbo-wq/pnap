import type {
  AdmissionModality,
  AdmissionPendencyCategory,
  AdmissionRecord,
  AdmissionSpecialMedicalCondition,
  AdmissionWorkflowStage,
  AgeVerificationStatus,
  CrimeFamilyCode,
  DefinitiveBlockCode,
  DetentionLegalCategory,
  IdDocumentType,
  LegitimatingTitleStatus,
  PenalClassificationStatus,
  PhysicalIntegrityLegacyDisplayStatus,
  PhysicalPlacementStatus,
  PnapUser,
  ProvinceId,
  PsychicStateClassification,
  UrgentCommunicationRecord,
  UrgentCommunicationTrigger,
  UserRole,
  WarrantEndorsementStatus,
  WarrantIssuerType
} from '../types/pnap';
import { computeSentenceLiquidation } from './penalDeadlinesEngine';

export const VALID_ID_DOCUMENT_TYPES: readonly IdDocumentType[] = [
  'BI',
  'PASSAPORTE',
  'CEDULA_PESSOAL',
  'CARTAO_RESIDENTE',
  'SEM_DOCUMENTO',
  'OUTRO'
] as const;

export const ALTERNATIVE_ID_DOCUMENT_TYPES: readonly IdDocumentType[] = [
  'PASSAPORTE',
  'CEDULA_PESSOAL',
  'CARTAO_RESIDENTE',
  'OUTRO'
] as const;

export function isValidIdDocumentType(value: unknown): value is IdDocumentType {
  return typeof value === 'string' && (VALID_ID_DOCUMENT_TYPES as readonly string[]).includes(value);
}

export function isAlternativeIdDocumentType(value: unknown): value is IdDocumentType {
  return typeof value === 'string' && (ALTERNATIVE_ID_DOCUMENT_TYPES as readonly string[]).includes(value);
}

export const ADMISSION_MODALITY_LABELS: Record<AdmissionModality, string> = {
  MANDADO_JUDICIAL_MP: 'Mandado Judicial / Ministério Público',
  APRESENTACAO_VOLUNTARIA_COM_ORDEM: 'Apresentação Voluntária c/ Ordem Competente',
  APRESENTACAO_VOLUNTARIA_ESPONTANEA: 'Apresentação Espontânea (Sem Ordem — Encaminhamento)',
  APRESENTACAO_VOLUNTARIA: 'Apresentação Voluntária (Registo Legado)',
  TRANSFERENCIA: 'Transferência (Receção de Guia)',
  EM_TRANSITO: 'Em Trânsito (Pernoita / Custódia Temporária)',
  CAPTURA_FLAGRANTE_DELITO: 'Captura em Flagrante Delito',
  CAPTURA_EVADIDO: 'Captura de Evadido',
  CAPTURA_FLAGRANTE_EVADIDO: 'Captura de Evadido / Flagrante Delito (Legado)'
};

export function normalizeAdmissionModality(modality?: AdmissionModality | string): AdmissionModality {
  switch (modality) {
    case 'APRESENTACAO_VOLUNTARIA':
      return 'APRESENTACAO_VOLUNTARIA_COM_ORDEM';
    case 'CAPTURA_FLAGRANTE_EVADIDO':
      return 'CAPTURA_EVADIDO';
    case 'MANDADO_JUDICIAL_MP':
    case 'APRESENTACAO_VOLUNTARIA_COM_ORDEM':
    case 'APRESENTACAO_VOLUNTARIA_ESPONTANEA':
    case 'TRANSFERENCIA':
    case 'EM_TRANSITO':
    case 'CAPTURA_FLAGRANTE_DELITO':
    case 'CAPTURA_EVADIDO':
      return modality;
    default:
      return 'MANDADO_JUDICIAL_MP';
  }
}

export function isWarrantEndorsementApplicable(modality?: AdmissionModality | string): boolean {
  const norm = normalizeAdmissionModality(modality);
  return (
    norm === 'MANDADO_JUDICIAL_MP' ||
    norm === 'APRESENTACAO_VOLUNTARIA_COM_ORDEM' ||
    norm === 'CAPTURA_EVADIDO'
  );
}

export const WARRANT_ISSUER_LABELS: Record<WarrantIssuerType, string> = {
  TRIBUNAL: 'Tribunal',
  PGR: 'Procuradoria-Geral (PGR)',
  SIC: 'SIC',
  POLICIA_NACIONAL: 'Polícia Nacional'
};

export const CRIME_FAMILY_LABELS: Record<CrimeFamilyCode, string> = {
  CONTRA_PESSOAS: 'Contra as Pessoas (Bloco A)',
  CONTRA_PATRIMONIO: 'Contra a Propriedade (Bloco B)',
  ORDEM_PUBLICA: 'Contra Ordem e Tranquilidade Pública (Bloco C)',
  TRAFICO_ESTUPEFACIENTES: 'Tráfico de Estupefacientes (Bloco C)',
  CRIMINALIDADE_ORGANIZADA: 'Criminalidade Organizada (Bloco C)',
  ECONOMICO_FINANCEIRO: 'Económico-Financeiro (Bloco B)',
  OUTRO: 'Outra Família Delitiva'
};

export const DETENTION_CATEGORY_LABELS: Record<DetentionLegalCategory, string> = {
  DETIDO_PREVENTIVO: 'Detido / Prisão Preventiva',
  CONDENADO: 'Condenado',
  MEDIDA_SEGURANCA: 'Medida de Segurança'
};

export const PSYCHIC_STATE_LABELS: Record<PsychicStateClassification, string> = {
  ORIENTADO: 'Orientado',
  SEMI_ORIENTADO: 'Semi-orientado',
  DESORIENTADO: 'Desorientado'
};

export const DEFINITIVE_BLOCK_LABELS: Record<DefinitiveBlockCode, string> = {
  BLOCO_A_PESSOAS: 'Bloco A · Crimes contra as Pessoas',
  BLOCO_B_PROPRIEDADE: 'Bloco B · Crimes contra a Propriedade',
  BLOCO_C_ORDEM_PUBLICA: 'Bloco C · Ordem e Tranquilidade Pública'
};

export const ADMISSION_STAGE_LABELS: Record<AdmissionWorkflowStage, string> = {
  ENTRADA_REGISTADA: '1. Controlo Penal',
  BIOMETRIA_ESPOLIO_OK: '2. Ordem Interna',
  CELA_TRIAGEM_ATRIBUIDA: '3. Psicologia / Reabilitação',
  EXAME_MEDICO_CONCLUIDO: '4. Saúde (72h)',
  HOMOLOGADO: '5. Direção / Homologado',
  DEVOLVIDO_PROCEDENCIA: 'Devolvido à Procedência'
};

export const SPECIAL_MEDICAL_CONDITION_LABELS: Record<AdmissionSpecialMedicalCondition, string> = {
  NENHUMA: 'Sem condição especial',
  GESTANTE_8_MES: 'Gestante >= 8.º mês (Art. 15.º)',
  MAE_FILHO_ATE_3_ANOS: 'Mãe com filho até 3 anos (Art. 15.º)',
  PORTADOR_DEFICIENCIA: 'Portador de Deficiência / Mobilidade',
  DOENCA_CRONICA_GRAVE: 'Acompanhamento Clínico Contínuo',
  ISOLAMENTO_OBRIGATORIO: 'Isolamento Clínico Obrigatório'
};

export interface AdmissionActionPermission {
  allowed: boolean;
  viewOnly?: boolean;
  viewStatusOnly?: boolean;
  viewRiskAlerts?: boolean;
  reason: string;
}

const OPERATOR_ROLES: readonly UserRole[] = [
  'PENAL_CONTROL',
  'OPERATIONAL_OFFICER',
  'CENTRAL_ADMIN'
];

const INTERNAL_ORDER_ROLES: readonly UserRole[] = [
  'GATE_SECURITY',
  'OPERATIONAL_OFFICER',
  'PENAL_CONTROL',
  'CENTRAL_ADMIN'
];

const DIRECTOR_ROLES: readonly UserRole[] = [
  'ESTABLISHMENT_DIRECTOR',
  'PROVINCIAL_COMMAND',
  'CENTRAL_ADMIN'
];

const CLINICIAN_PSYCH_ROLES: readonly UserRole[] = [
  'HEALTH_SPECIALIST',
  'REHABILITATION'
];

function matchesUnitScope(
  user: PnapUser,
  provinceId: ProvinceId | string,
  establishmentId?: string
): boolean {
  const role = user.assignments.role;
  if (role === 'CENTRAL_ADMIN') return true;
  if (user.assignments.assignedProvinceId !== provinceId) return false;
  if (
    (role === 'PROVINCIAL_COMMAND' || role === 'AUDITOR_INSPECTOR') &&
    !user.assignments.assignedEstablishmentId
  ) {
    return true;
  }
  if (user.assignments.assignedEstablishmentId && establishmentId) {
    return user.assignments.assignedEstablishmentId === establishmentId;
  }
  return true;
}

/**
 * Trava legal de idade mínima (< 16 anos — Art. 5.º e 29.º NEP)
 */
export function calculateAgeYearsAtDate(
  dateOfBirth?: string,
  referenceDate?: string
): number | null {
  if (!dateOfBirth?.trim()) return null;
  const dob = new Date(dateOfBirth);
  if (Number.isNaN(dob.getTime())) return null;
  const ref = referenceDate ? new Date(referenceDate) : new Date();
  let age = ref.getUTCFullYear() - dob.getUTCFullYear();
  const m = ref.getUTCMonth() - dob.getUTCMonth();
  if (m < 0 || (m === 0 && ref.getUTCDate() < dob.getUTCDate())) {
    age -= 1;
  }
  return age >= 0 && age <= 120 ? age : null;
}

export function validateMinimumAdmissionAge16(
  dateOfBirth?: string,
  referenceDate?: string
): { valid: boolean; ageYears: number | null; message?: string } {
  const ageYears = calculateAgeYearsAtDate(dateOfBirth, referenceDate);
  if (ageYears !== null && ageYears < 16) {
    return {
      valid: false,
      ageYears,
      message: `Encaminhamento Jurisdicional Obrigatório (Lei n.º 38/20, art. 17.º & NEP): idade apurada (${ageYears} anos) inferior a 16 anos. Proibido internamento em estabelecimento prisional comum.`
    };
  }
  return { valid: true, ageYears };
}

export interface AgeEvaluationResult {
  ageYears: number | null;
  ageVerificationStatus: AgeVerificationStatus;
  menor18: boolean;
  isUnder16: boolean;
  isYoungAdult16To21: boolean;
  needsAgePendency: boolean;
}

export function evaluateAdmissionAge(params: {
  dateOfBirth?: string;
  declaredAgeYears?: number;
  ageVerificationStatus?: AgeVerificationStatus;
  referenceDate?: string;
}): AgeEvaluationResult {
  const computedDobAge = calculateAgeYearsAtDate(params.dateOfBirth, params.referenceDate);
  const rawDeclared =
    typeof params.declaredAgeYears === 'number' &&
    Number.isFinite(params.declaredAgeYears) &&
    params.declaredAgeYears >= 0 &&
    params.declaredAgeYears <= 120
      ? Math.floor(params.declaredAgeYears)
      : null;

  const ageYears = computedDobAge !== null ? computedDobAge : rawDeclared;

  let ageVerificationStatus: AgeVerificationStatus;
  if (params.ageVerificationStatus === 'DESCONHECIDA' || ageYears === null) {
    ageVerificationStatus = 'DESCONHECIDA';
  } else if (computedDobAge !== null) {
    ageVerificationStatus =
      params.ageVerificationStatus === 'PRESUMIDA_DOCUMENTADA'
        ? 'PRESUMIDA_DOCUMENTADA'
        : 'CONFIRMADA';
  } else {
    ageVerificationStatus = 'PRESUMIDA_DOCUMENTADA';
  }

  return {
    ageYears,
    ageVerificationStatus,
    menor18: ageYears !== null && ageYears >= 16 && ageYears < 18,
    isUnder16: ageYears !== null && ageYears < 16,
    isYoungAdult16To21: ageYears !== null && ageYears >= 16 && ageYears <= 21,
    needsAgePendency: ageVerificationStatus === 'DESCONHECIDA' || ageYears === null
  };
}

export function resolvePhysicalIntegrityStatus(
  check?: Pick<NonNullable<AdmissionRecord['integrityCheck']>, 'integrityStatus' | 'hasVisibleInjuries'> | null
): PhysicalIntegrityLegacyDisplayStatus {
  if (
    check?.integrityStatus === 'SEM_FERIMENTOS_VISIVEIS' ||
    check?.integrityStatus === 'COM_FERIMENTOS' ||
    check?.integrityStatus === 'NAO_AVALIADO'
  ) {
    return check.integrityStatus;
  }
  if (check?.hasVisibleInjuries === true) {
    return 'COM_FERIMENTOS';
  }
  return 'LEGADO_SEM_TRI_ESTADO';
}

export interface ModalityTitleValidationInput {
  modality: AdmissionModality;
  mandateNumber?: string;
  executionOrderNumber?: string;
  sentenceAcordaoNumber?: string;
  portariaDocumentNumber?: string;
  courtName?: string;
  disposalAuthority?: string;
  originEntity?: string;
  mandateIssueDate?: string;
  escortingOfficerName?: string;
  escortingOfficerOrgan?: string;
  requestedTitleStatus?: LegitimatingTitleStatus;
}

export interface ModalityTitleValidationResult {
  ok: boolean;
  statusCode?: number;
  code?: string;
  message?: string;
  missingElements: string[];
  resolvedTitleStatus: LegitimatingTitleStatus;
  requiresUrgentCommunication?: boolean;
}

export function validateAdmissionTitleByModality(
  input: ModalityTitleValidationInput
): ModalityTitleValidationResult {
  const normModality = normalizeAdmissionModality(input.modality);
  const missingElements: string[] = [];

  const mainTitleRef = (
    input.mandateNumber ||
    input.executionOrderNumber ||
    input.sentenceAcordaoNumber ||
    input.portariaDocumentNumber ||
    ''
  ).trim();
  const authority = (input.courtName || input.disposalAuthority || '').trim();
  const origin = (input.originEntity || input.escortingOfficerOrgan || authority).trim();

  if (normModality === 'APRESENTACAO_VOLUNTARIA_ESPONTANEA' && !mainTitleRef) {
    return {
      ok: false,
      statusCode: 422,
      code: 'VOLUNTARY_SPONTANEOUS_WITHOUT_LEGAL_ORDER',
      message:
        'Apresentação espontânea sem ordem ou mandado competente (Lei n.º 8/08, art. 13.º) não fundamenta internamento prisional direto. Encaminhe à autoridade judicial/MP competente ou registe ordem válida.',
      missingElements: ['ordem ou mandado de autoridade competente'],
      resolvedTitleStatus: 'IRREGULAR_EM_REVISAO',
      requiresUrgentCommunication: true
    };
  }

  if (normModality === 'MANDADO_JUDICIAL_MP' || normModality === 'APRESENTACAO_VOLUNTARIA_COM_ORDEM') {
    if (!mainTitleRef) missingElements.push('n.º do mandado / guia de execução');
    if (!authority) missingElements.push('autoridade judiciária / MP emissor');
    if (!input.mandateIssueDate?.trim()) missingElements.push('data de emissão do título');
  } else if (normModality === 'EM_TRANSITO') {
    if (!mainTitleRef) missingElements.push('guia de trânsito / documento de condução');
    if (!origin) missingElements.push('entidade ou estabelecimento de procedência');
    if (!input.escortingOfficerName?.trim()) missingElements.push('agente condutor em trânsito');
  } else if (normModality === 'CAPTURA_FLAGRANTE_DELITO') {
    if (!mainTitleRef) missingElements.push('auto de captura / notícia em flagrante delito');
    if (!origin) missingElements.push('órgão captor / autoridade de polícia criminal');
    if (!input.escortingOfficerName?.trim()) missingElements.push('agente condutor da captura');
  } else if (normModality === 'CAPTURA_EVADIDO') {
    if (!mainTitleRef) missingElements.push('mandado de captura / auto de reingresso de evadido');
    if (!origin) missingElements.push('órgão captor ou unidade de origem');
  }

  const hasMissing = missingElements.length > 0;
  const requested = input.requestedTitleStatus;

  if (hasMissing) {
    if (requested === 'VALIDO') {
      return {
        ok: false,
        statusCode: 422,
        code: 'INVALID_LEGITIMATING_TITLE_DECLARATION',
        message: `Título legitimador sem elementos essenciais (${missingElements.join(', ')}) não pode ser declarado VÁLIDO.`,
        missingElements,
        resolvedTitleStatus: 'IRREGULAR_EM_REVISAO',
        requiresUrgentCommunication: true
      };
    }
    const resolved =
      requested === 'PENDENTE_ESCLARECIMENTO' ? 'PENDENTE_ESCLARECIMENTO' : 'IRREGULAR_EM_REVISAO';
    return {
      ok: true,
      missingElements,
      resolvedTitleStatus: resolved,
      requiresUrgentCommunication: resolved === 'IRREGULAR_EM_REVISAO'
    };
  }

  const finalStatus = requested || 'VALIDO';
  return {
    ok: true,
    missingElements: [],
    resolvedTitleStatus: finalStatus,
    requiresUrgentCommunication: finalStatus === 'IRREGULAR_EM_REVISAO'
  };
}

export interface UrgentCommunicationRouteRule {
  recipientRole: string;
  defaultRecipientEntity: string;
  byModality?: Partial<Record<AdmissionModality, { recipientRole: string; recipientEntity: string }>>;
}

export const URGENT_COMMUNICATION_ROUTING_CONFIG: Record<
  UrgentCommunicationTrigger,
  UrgentCommunicationRouteRule
> = {
  COM_FERIMENTOS: {
    recipientRole: 'SERVICOS_MEDICOS_E_MP',
    defaultRecipientEntity: 'Equipa de Saúde Prisional + Ministério Público (Comarca)',
    byModality: {
      CAPTURA_FLAGRANTE_DELITO: {
        recipientRole: 'MP_E_INSPECAO_CRIME',
        recipientEntity: 'Procuradoria-Geral da República (Turno) + Inspeção Interna'
      },
      TRANSFERENCIA: {
        recipientRole: 'DIRECAO_PROVINCIAL_E_SAUDE',
        recipientEntity: 'Direção Provincial + Direção Clínica de Origem/Destino'
      },
      EM_TRANSITO: {
        recipientRole: 'DIRECAO_PROVINCIAL_E_SAUDE',
        recipientEntity: 'Direção Provincial + Unidade de Procedência em Trânsito'
      }
    }
  },
  MENOR_16: {
    recipientRole: 'JUIZ_SALA_MENORES_E_MP',
    defaultRecipientEntity: 'Sala dos Julgados de Menores / Ministério Público e INAC',
    byModality: {
      CAPTURA_FLAGRANTE_DELITO: {
        recipientRole: 'MAGISTRADO_MP_MENORES',
        recipientEntity: 'Magistrado do MP junto ao Julgado de Menores + Autoridade Captora'
      }
    }
  },
  TITULO_IRREGULAR: {
    recipientRole: 'DIRECAO_E_MINISTERIO_PUBLICO',
    defaultRecipientEntity: 'Diretor do Estabelecimento + Magistrado do Ministério Público',
    byModality: {
      MANDADO_JUDICIAL_MP: {
        recipientRole: 'JUIZ_DA_CAUSA_E_MP',
        recipientEntity: 'Juízo Emissor / Ministério Público + Direção do Estabelecimento'
      },
      EM_TRANSITO: {
        recipientRole: 'UNIDADE_ORIGEM_E_DIRECAO',
        recipientEntity: 'Estabelecimento de Procedência + Direção Provincial'
      }
    }
  },
  TIPIFICACAO_PENDENTE: {
    recipientRole: 'CONTROLO_PENAL_E_SECRETARIA_JUDICIAL',
    defaultRecipientEntity: 'Secretaria do Tribunal / MP (Solicitação de Certidão CPA)'
  }
};

export function resolveUrgentCommunicationTarget(
  trigger: UrgentCommunicationTrigger,
  modality?: AdmissionModality,
  options?: {
    courtName?: string;
    originEntity?: string;
    recipientEntityOverride?: string;
    customRouting?: Partial<Record<UrgentCommunicationTrigger, UrgentCommunicationRouteRule>>;
  }
): { recipientRole: string; recipientEntity: string } {
  const table = options?.customRouting?.[trigger] || URGENT_COMMUNICATION_ROUTING_CONFIG[trigger];
  const normModality = modality ? normalizeAdmissionModality(modality) : undefined;
  const byMod = normModality && table.byModality ? table.byModality[normModality] : undefined;
  const baseRole = byMod?.recipientRole || table.recipientRole;
  let baseEntity = options?.recipientEntityOverride?.trim() || byMod?.recipientEntity || table.defaultRecipientEntity;
  if (!options?.recipientEntityOverride && options?.courtName?.trim() && trigger === 'TITULO_IRREGULAR') {
    baseEntity = `${baseEntity} (${options.courtName.trim()})`;
  }
  return { recipientRole: baseRole, recipientEntity: baseEntity };
}

export function buildUrgentCommunicationRecord(params: {
  communicationId: string;
  trigger: UrgentCommunicationTrigger;
  modality?: AdmissionModality;
  summary: string;
  actor: Pick<PnapUser, 'uid'> & { fullName: string; role: UserRole };
  nowIso: string;
  courtName?: string;
  originEntity?: string;
  recipientEntityOverride?: string;
  customRouting?: Partial<Record<UrgentCommunicationTrigger, UrgentCommunicationRouteRule>>;
}): UrgentCommunicationRecord {
  const target = resolveUrgentCommunicationTarget(params.trigger, params.modality, {
    courtName: params.courtName,
    originEntity: params.originEntity,
    recipientEntityOverride: params.recipientEntityOverride,
    customRouting: params.customRouting
  });
  const prefix =
    params.trigger === 'COM_FERIMENTOS'
      ? 'URG-FER'
      : params.trigger === 'MENOR_16'
      ? 'URG-MEN'
      : params.trigger === 'TITULO_IRREGULAR'
      ? 'URG-TIT'
      : 'URG-CPA';
  return {
    communicationId: params.communicationId,
    trigger: params.trigger,
    ...(params.modality ? { modality: params.modality } : {}),
    recipientRole: target.recipientRole,
    recipientEntity: target.recipientEntity,
    protocolNumber: `${prefix}-${params.nowIso.slice(0, 10).replace(/-/g, '')}-${params.communicationId.slice(-4).toUpperCase()}`,
    summary: params.summary,
    sentAt: params.nowIso,
    sentByUid: params.actor.uid,
    sentByName: params.actor.fullName,
    sentByRole: params.actor.role,
    status: 'REGISTADA'
  };
}

/**
 * Cálculo automático de 1/4, 1/2, 2/3 e Termo da Pena (Art. 59.º/60.º CP e Art. 72.º Lei 8/08)
 */
export function computeSentenceMilestones(
  startDateIso: string | undefined,
  years: number,
  months: number,
  options?: {
    days?: number;
    diasDetracao?: number;
    diasFuga?: number;
    diasPerdao?: number;
    crimeInadmissivelLc?: boolean;
    crimeGraveTwoThirds?: boolean;
  }
): {
  quarterDate: string;
  halfDate: string;
  twoThirdsDate?: string;
  lcDate: string | null;
  endOfSentenceDate: string;
  totalSentenceDays: number;
} | null {
  const y = Math.max(0, Math.floor(Number(years) || 0));
  const m = Math.max(0, Math.floor(Number(months) || 0));
  const d = Math.max(0, Math.floor(Number(options?.days) || 0));
  if (y === 0 && m === 0 && d === 0) return null;

  const liq = computeSentenceLiquidation({
    startDate: startDateIso || new Date().toISOString().slice(0, 10),
    penaAnos: y,
    penaMeses: m,
    penaDias: d,
    diasDetracao: options?.diasDetracao,
    diasFuga: options?.diasFuga,
    diasPerdao: options?.diasPerdao,
    crimeInadmissivelLc: options?.crimeInadmissivelLc,
    crimeGraveTwoThirds: options?.crimeGraveTwoThirds
  });
  if (liq.totalDiasPena <= 0) return null;

  return {
    quarterDate: liq.dataLicenca14 || liq.dataTermoPena,
    halfDate: liq.dataLc || liq.dataTermoPena,
    ...(liq.twoThirdsDate ? { twoThirdsDate: liq.twoThirdsDate } : {}),
    lcDate: liq.dataLc,
    endOfSentenceDate: liq.dataTermoPena,
    totalSentenceDays: liq.totalDiasPena
  };
}

/**
 * Cruzamento automático Bloco A / B / C (Art. 17.º NEP)
 */
export function resolveDefinitiveBlockByCrimeFamily(
  crimeFamily?: CrimeFamilyCode | string
): DefinitiveBlockCode {
  if (crimeFamily === 'CONTRA_PESSOAS') return 'BLOCO_A_PESSOAS';
  if (crimeFamily === 'CONTRA_PATRIMONIO' || crimeFamily === 'ECONOMICO_FINANCEIRO') {
    return 'BLOCO_B_PROPRIEDADE';
  }
  return 'BLOCO_C_ORDEM_PUBLICA';
}

export function isForeignNationality(nationality?: string): boolean {
  const n = (nationality || '').trim().toLowerCase();
  if (!n) return false;
  return !['angolana', 'angolano', 'angola', 'ao'].includes(n);
}

/**
 * Etapa 1 / Bloco A: Controlo Penal (Controlador Dia)
 */
export function canRegisterAdmissionAndWarrant(
  user: PnapUser,
  provinceId?: ProvinceId | string,
  establishmentId?: string
): AdmissionActionPermission {
  const role = user.assignments.role;
  if (provinceId && !matchesUnitScope(user, provinceId, establishmentId)) {
    return { allowed: false, reason: 'Sem jurisdição territorial nesta unidade.' };
  }
  if (OPERATOR_ROLES.includes(role)) {
    return { allowed: true, reason: 'Permitido ao Controlo Penal / Secretaria.' };
  }
  if (CLINICIAN_PSYCH_ROLES.includes(role)) {
    return {
      allowed: false,
      viewOnly: true,
      reason: 'Saúde/Psicologia/Reabilitação apenas visualizam novo ingresso.'
    };
  }
  if (DIRECTOR_ROLES.includes(role)) {
    return {
      allowed: false,
      viewOnly: true,
      reason: 'Diretor visualiza a entrada registada antes da homologação final.'
    };
  }
  return { allowed: false, reason: 'Perfil sem permissão para registar entrada.' };
}

/**
 * Momento Zero: Despacho de Devolução à Procedência (Art. 13.º al. h) / Art. 89.º al. e))
 */
export function canIssueOriginReturnOrder(
  user: PnapUser,
  provinceId?: ProvinceId | string,
  establishmentId?: string
): AdmissionActionPermission {
  const role = user.assignments.role;
  if (provinceId && !matchesUnitScope(user, provinceId, establishmentId)) {
    return { allowed: false, reason: 'Unidade fora da jurisdição.' };
  }
  if (DIRECTOR_ROLES.includes(role) || INTERNAL_ORDER_ROLES.includes(role)) {
    return {
      allowed: true,
      reason: 'Ordem Interna / Direção autorizada a registar devolução formal à procedência.'
    };
  }
  return { allowed: false, reason: 'Sem permissão para registar devolução à procedência.' };
}

/**
 * Etapa 2 / Bloco B: Ordem Interna (Espólio, Uniforme, Corte <= 3mm, Cartilha, Mod. 12/17)
 */
export function canCollectBiometricsAndProperty(
  user: PnapUser,
  adm?: Pick<AdmissionRecord, 'provinceId' | 'establishmentId'>
): AdmissionActionPermission {
  const role = user.assignments.role;
  if (adm && !matchesUnitScope(user, adm.provinceId, adm.establishmentId)) {
    return { allowed: false, reason: 'Unidade fora da jurisdição.' };
  }
  if (INTERNAL_ORDER_ROLES.includes(role)) {
    return { allowed: true, reason: 'Ordem Interna / Controlo Penal habilitado.' };
  }
  return {
    allowed: false,
    reason: 'Exclusivo da Ordem Interna / Controlo Penal.'
  };
}

/**
 * Bloco C: Entrevista Primária Psicológica (Especialista Psicólogo Dia)
 */
export function canRecordPsychologyInterview(
  user: PnapUser,
  adm: Pick<AdmissionRecord, 'provinceId' | 'establishmentId'>
): AdmissionActionPermission {
  const role = user.assignments.role;
  if (!matchesUnitScope(user, adm.provinceId, adm.establishmentId)) {
    return { allowed: false, reason: 'Unidade fora da jurisdição.' };
  }
  if (role === 'REHABILITATION' || role === 'HEALTH_SPECIALIST') {
    return { allowed: true, reason: 'Especialista Psicólogo / Reabilitação autorizado.' };
  }
  return {
    allowed: false,
    reason: 'Entrevista Psicológica reservada ao Especialista Psicólogo / Saúde.'
  };
}

/**
 * Bloco D: Entrevista Primária Reabilitativa & Compartimentação 30 dias (Reabilitador Dia)
 */
export function canRecordRehabilitationIntake(
  user: PnapUser,
  adm: Pick<AdmissionRecord, 'provinceId' | 'establishmentId'>
): AdmissionActionPermission {
  const role = user.assignments.role;
  if (!matchesUnitScope(user, adm.provinceId, adm.establishmentId)) {
    return { allowed: false, reason: 'Unidade fora da jurisdição.' };
  }
  if (role === 'REHABILITATION') {
    return { allowed: true, reason: 'Especialista de Reabilitação autorizado.' };
  }
  return {
    allowed: false,
    reason: 'Entrevista Reabilitativa reservada ao Reabilitador.'
  };
}

/**
 * Etapa 3A: Atribuir / Alterar Cela de Triagem / Receção
 */
export function canAssignOrUpdateTriageCell(
  user: PnapUser,
  adm: Pick<AdmissionRecord, 'provinceId' | 'establishmentId'>
): AdmissionActionPermission {
  const role = user.assignments.role;
  if (!matchesUnitScope(user, adm.provinceId, adm.establishmentId)) {
    return { allowed: false, reason: 'Unidade fora da jurisdição.' };
  }
  if (
    OPERATOR_ROLES.includes(role) ||
    DIRECTOR_ROLES.includes(role) ||
    role === 'REHABILITATION'
  ) {
    return {
      allowed: true,
      reason: DIRECTOR_ROLES.includes(role)
        ? 'Diretor pode ajustar cela de triagem por razões de segurança.'
        : 'Permitido atribuir cela compatível na Receção/Observação.'
    };
  }
  return {
    allowed: false,
    reason: 'Atribuição de cela reservada ao Operador, Reabilitação ou Diretor.'
  };
}

/**
 * Etapa 3B: Solicitar Isolamento Clínico (Saúde / Psicossocial)
 */
export function canRequestClinicalIsolation(
  user: PnapUser,
  adm: Pick<AdmissionRecord, 'provinceId' | 'establishmentId'>
): AdmissionActionPermission {
  const role = user.assignments.role;
  if (!matchesUnitScope(user, adm.provinceId, adm.establishmentId)) {
    return { allowed: false, reason: 'Unidade fora da jurisdição.' };
  }
  if (CLINICIAN_PSYCH_ROLES.includes(role)) {
    return { allowed: true, reason: 'Equipa clínica/psicossocial pode solicitar isolamento.' };
  }
  return {
    allowed: false,
    reason: 'Solicitação de isolamento reservada à Saúde / Psicossocial.'
  };
}

/**
 * Bloco E1: Exame Médico-Sanitário (até 72h ou imediato se lesões)
 */
export function canPerformMedicalExam72h(
  user: PnapUser,
  adm: Pick<AdmissionRecord, 'provinceId' | 'establishmentId'>
): AdmissionActionPermission {
  const role = user.assignments.role;
  if (!matchesUnitScope(user, adm.provinceId, adm.establishmentId)) {
    return { allowed: false, reason: 'Unidade fora da jurisdição.' };
  }
  if (CLINICIAN_PSYCH_ROLES.includes(role)) {
    return {
      allowed: true,
      reason:
        role === 'HEALTH_SPECIALIST'
          ? 'Especialista de Saúde preenche triagem e História Clínica em sigilo.'
          : 'Reabilitação preenche exame criminológico/social.'
    };
  }
  if (DIRECTOR_ROLES.includes(role)) {
    return {
      allowed: false,
      viewRiskAlerts: true,
      reason: 'Diretor visualiza apenas alertas de risco (sigilo médico preservado).'
    };
  }
  return {
    allowed: false,
    viewStatusOnly: true,
    reason: 'Vê apenas estado SLA (Pendente / Concluído / Restrição Clínica).'
  };
}

/**
 * Bloco E2: Ofício ao Juiz da Causa / MP (15 a 30 dias)
 */
export function canManageCourtRequestOficio(
  user: PnapUser,
  adm: Pick<AdmissionRecord, 'provinceId' | 'establishmentId'>
): AdmissionActionPermission {
  const role = user.assignments.role;
  if (!matchesUnitScope(user, adm.provinceId, adm.establishmentId)) {
    return { allowed: false, reason: 'Unidade fora da jurisdição.' };
  }
  if (OPERATOR_ROLES.includes(role) || DIRECTOR_ROLES.includes(role) || role === 'REHABILITATION') {
    return { allowed: true, reason: 'Controlo Penal / Direção / Reabilitação autorizado a gerir Ofício ao Juiz.' };
  }
  return { allowed: false, reason: 'Reservado à Direção / Controlo Penal / Reabilitação.' };
}

/**
 * Bloco E3: Acta de Conclusão de Observação (aos 30 dias — Art. 19.º, n.º 2)
 */
export function canSignObservationConclusionAct(
  user: PnapUser,
  adm: Pick<AdmissionRecord, 'provinceId' | 'establishmentId'>
): AdmissionActionPermission {
  const role = user.assignments.role;
  if (!matchesUnitScope(user, adm.provinceId, adm.establishmentId)) {
    return { allowed: false, reason: 'Unidade fora da jurisdição.' };
  }
  if (DIRECTOR_ROLES.includes(role)) {
    return { allowed: true, reason: 'Diretor conclui e assina a Acta de Observação (30 dias).' };
  }
  return { allowed: false, reason: 'Exclusivo do Diretor do Estabelecimento / Provincial.' };
}

/**
 * Bloco E4: Plano Individual de Reabilitação / Acompanhamento (pós-30 dias — Art. 21.º)
 */
export function canCreateIndividualPlan(
  user: PnapUser,
  adm: Pick<AdmissionRecord, 'provinceId' | 'establishmentId'>
): AdmissionActionPermission {
  const role = user.assignments.role;
  if (!matchesUnitScope(user, adm.provinceId, adm.establishmentId)) {
    return { allowed: false, reason: 'Unidade fora da jurisdição.' };
  }
  if (role === 'REHABILITATION' || role === 'HEALTH_SPECIALIST' || DIRECTOR_ROLES.includes(role)) {
    return { allowed: true, reason: 'Reabilitação / Psicologia / Direção autorizada a elaborar Plano Individual.' };
  }
  return { allowed: false, reason: 'Reservado à Reabilitação, Psicologia ou Direção.' };
}

/**
 * Etapa 5A: Preparar processo físico/digital (Operador)
 */
export function canPrepareIndividualProcess(
  user: PnapUser,
  adm: Pick<AdmissionRecord, 'provinceId' | 'establishmentId'>
): AdmissionActionPermission {
  const role = user.assignments.role;
  if (!matchesUnitScope(user, adm.provinceId, adm.establishmentId)) {
    return { allowed: false, reason: 'Unidade fora da jurisdição.' };
  }
  if (OPERATOR_ROLES.includes(role)) {
    return { allowed: true, reason: 'Operador prepara o dossiê físico e digital.' };
  }
  return { allowed: false, reason: 'Preparação do processo compete ao Operador.' };
}

/**
 * Etapa 5B: Anexar parecer inicial (Saúde / Psicossocial)
 */
export function canAttachInitialOpinion(
  user: PnapUser,
  adm: Pick<AdmissionRecord, 'provinceId' | 'establishmentId'>
): AdmissionActionPermission {
  const role = user.assignments.role;
  if (!matchesUnitScope(user, adm.provinceId, adm.establishmentId)) {
    return { allowed: false, reason: 'Unidade fora da jurisdição.' };
  }
  if (CLINICIAN_PSYCH_ROLES.includes(role)) {
    return { allowed: true, reason: 'Saúde / Psicossocial anexa parecer inicial.' };
  }
  return { allowed: false, reason: 'Parecer inicial compete à Saúde / Psicossocial.' };
}

/**
 * Etapa 5C: Homologar Processo Individual (Diretor)
 */
export function canHomologateIndividualProcess(
  user: PnapUser,
  adm: Pick<AdmissionRecord, 'provinceId' | 'establishmentId'>
): AdmissionActionPermission {
  const role = user.assignments.role;
  if (!matchesUnitScope(user, adm.provinceId, adm.establishmentId)) {
    return { allowed: false, reason: 'Unidade fora da jurisdição.' };
  }
  if (DIRECTOR_ROLES.includes(role)) {
    return { allowed: true, reason: 'Diretor valida admissão e define regime inicial.' };
  }
  return {
    allowed: false,
    reason: 'Homologação exclusiva do Diretor do Estabelecimento / Provincial.'
  };
}

/**
 * RBAC granular para resolução de pendências da Ficha de Primeira Entrada:
 * - GATE_SECURITY NÃO fecha pendências clínicas/saúde nem jurídicas/título.
 * - REHABILITATION NÃO valida título legitimador nem tipificação penal.
 * - HEALTH_SPECIALIST NÃO altera estado penal, tipificação nem título legitimador.
 */
export function canResolveAdmissionPendency(
  user: PnapUser,
  adm: Pick<AdmissionRecord, 'provinceId' | 'establishmentId'>,
  category: AdmissionPendencyCategory
): AdmissionActionPermission {
  const role = user.assignments.role;
  if (!matchesUnitScope(user, adm.provinceId, adm.establishmentId)) {
    return { allowed: false, reason: 'Unidade fora da jurisdição.' };
  }

  switch (category) {
    case 'TRIAGEM_CLINICA':
      if (role === 'HEALTH_SPECIALIST') {
        return { allowed: true, reason: 'Equipa de Saúde conclui triagem e avaliação clínica.' };
      }
      return {
        allowed: false,
        reason: `Perfil ${role} não autorizado a encerrar pendência clínica (${category}). Exclusivo de HEALTH_SPECIALIST.`
      };

    case 'SIGILO_CLINICO':
      if (role === 'HEALTH_SPECIALIST' || role === 'OPERATIONAL_OFFICER' || role === 'PENAL_CONTROL' || DIRECTOR_ROLES.includes(role)) {
        return { allowed: true, reason: 'Confirmação operacional/clínica de sigilo permitida.' };
      }
      return {
        allowed: false,
        reason: `Perfil ${role} (ex.: Portaria) não pode encerrar pendência de sigilo clínico.`
      };

    case 'INTEGRIDADE_AVALIACAO':
      if (role === 'HEALTH_SPECIALIST' || role === 'PENAL_CONTROL' || DIRECTOR_ROLES.includes(role)) {
        return { allowed: true, reason: 'Avaliação de integridade física autorizada para Saúde/Controlo Penal/Direção.' };
      }
      return {
        allowed: false,
        reason: `Perfil ${role} não autorizado a encerrar avaliação pendente de integridade física.`
      };

    case 'TITULO_LEGITIMADOR':
    case 'DOCUMENTACAO_PENAL':
    case 'IDADE_APURAMENTO':
      if (role === 'PENAL_CONTROL' || DIRECTOR_ROLES.includes(role)) {
        return { allowed: true, reason: 'Controlo Penal ou Direção autorizado a regularizar documentação/título jurídico.' };
      }
      return {
        allowed: false,
        reason: `Perfil ${role} bloqueado: validação de título, tipificação CPA ou idade jurídica é proibida para Saúde/Reabilitação/Portaria.`
      };

    case 'IDENTIFICACAO':
    case 'ADMINISTRATIVO_FILIACAO':
    case 'ADMINISTRATIVO_MORADA':
    case 'ADMINISTRATIVO_CONTACTO':
      if (OPERATOR_ROLES.includes(role) || DIRECTOR_ROLES.includes(role)) {
        return { allowed: true, reason: 'Controlo Penal / Secretaria / Direção habilitado a regularizar identificação e dados administrativos.' };
      }
      return {
        allowed: false,
        reason: `Perfil ${role} não autorizado a regularizar identificação civil ou dados administrativos.`
      };

    case 'AVERBAMENTO_MANDADO':
      if (INTERNAL_ORDER_ROLES.includes(role) || DIRECTOR_ROLES.includes(role)) {
        return { allowed: true, reason: 'Portaria / Ordem Interna / Controlo Penal habilitado a confirmar averbamento.' };
      }
      return {
        allowed: false,
        reason: `Perfil ${role} não autorizado a confirmar averbamento de portaria.`
      };

    case 'ALOCACAO_DEFINITIVA':
      if (DIRECTOR_ROLES.includes(role) || role === 'REHABILITATION' || role === 'PENAL_CONTROL') {
        return { allowed: true, reason: 'Afetação definitiva autorizada.' };
      }
      return {
        allowed: false,
        reason: `Perfil ${role} não autorizado a efetuar afetação definitiva de cela.`
      };

    default:
      return { allowed: false, reason: 'Categoria de pendência desconhecida.' };
  }
}

export function resolveAdmissionStage(adm: Pick<AdmissionRecord, 'stage'>): AdmissionWorkflowStage {
  return adm.stage || 'ENTRADA_REGISTADA';
}

export function getAdmissionStepIndex(adm: Pick<AdmissionRecord, 'stage'>): number {
  switch (resolveAdmissionStage(adm)) {
    case 'ENTRADA_REGISTADA':
      return 1;
    case 'BIOMETRIA_ESPOLIO_OK':
      return 2;
    case 'CELA_TRIAGEM_ATRIBUIDA':
      return 3;
    case 'EXAME_MEDICO_CONCLUIDO':
      return 4;
    case 'HOMOLOGADO':
      return 5;
    case 'DEVOLVIDO_PROCEDENCIA':
      return 0;
    default:
      return 1;
  }
}

export function computeSla72hDeadline(fromIso?: string): string {
  const base = fromIso ? new Date(fromIso) : new Date();
  const ms = Number.isNaN(base.getTime()) ? Date.now() : base.getTime();
  return new Date(ms + 72 * 3600 * 1000).toISOString();
}

export function computeSlaDaysDeadline(fromIso: string | undefined, days: number): string {
  const base = fromIso ? new Date(fromIso) : new Date();
  const ms = Number.isNaN(base.getTime()) ? Date.now() : base.getTime();
  return new Date(ms + days * 24 * 3600 * 1000).toISOString();
}

export function evaluateSla72hStatus(
  dueAtIso: string | undefined,
  triageStatus?: 'PENDENTE' | 'CONCLUIDO' | 'RESTRICAO_CLINICA',
  immediateRequired?: boolean
): { remainingHours: number; isOverdue: boolean; label: string } {
  if (triageStatus === 'CONCLUIDO' || triageStatus === 'RESTRICAO_CLINICA') {
    return {
      remainingHours: 0,
      isOverdue: false,
      label: triageStatus === 'RESTRICAO_CLINICA' ? 'Restrição Clínica' : 'Concluído'
    };
  }
  if (immediateRequired) {
    return { remainingHours: 0, isOverdue: true, label: 'IMEDIATO (Lesões / Agudo)' };
  }
  if (!dueAtIso) {
    return { remainingHours: 72, isOverdue: false, label: 'SLA 72h Pendente' };
  }
  const dueMs = new Date(dueAtIso).getTime();
  if (Number.isNaN(dueMs)) {
    return { remainingHours: 72, isOverdue: false, label: 'SLA 72h Pendente' };
  }
  const diffH = Math.round((dueMs - Date.now()) / (1000 * 3600));
  if (diffH < 0) {
    return { remainingHours: diffH, isOverdue: true, label: `Atrasado ${Math.abs(diffH)}h` };
  }
  return { remainingHours: diffH, isOverdue: false, label: `${diffH}h restantes` };
}

export function evaluateDaysCountdown(
  dueAtIso: string | undefined,
  completed: boolean,
  completedLabel: string
): { remainingDays: number; isOverdue: boolean; label: string } {
  if (completed) {
    return { remainingDays: 0, isOverdue: false, label: completedLabel };
  }
  if (!dueAtIso) {
    return { remainingDays: 0, isOverdue: false, label: 'Pendente' };
  }
  const dueMs = new Date(dueAtIso).getTime();
  if (Number.isNaN(dueMs)) return { remainingDays: 0, isOverdue: false, label: 'Pendente' };
  const diffDays = Math.ceil((dueMs - Date.now()) / (1000 * 3600 * 24));
  if (diffDays < 0) {
    return { remainingDays: diffDays, isOverdue: true, label: `Vencido ${Math.abs(diffDays)}d` };
  }
  return { remainingDays: diffDays, isOverdue: false, label: `${diffDays}d restantes` };
}

function prefixCode(provinceId: string): string {
  return (provinceId || 'AO').slice(0, 3).toUpperCase();
}

export function generateLivroEntradaNumber(provinceId: string): string {
  const yr = new Date().getFullYear();
  const seq = Math.floor(1000 + Math.random() * 9000);
  return `LE-${prefixCode(provinceId)}-${yr}-${seq}`;
}

export function generateProcessoIndividualNumber(provinceId: string): string {
  const yr = new Date().getFullYear();
  const seq = Math.floor(10000 + Math.random() * 90000);
  return `PI-${prefixCode(provinceId)}-${yr}-${seq}`;
}

export function generateBoletimBiograficoNumber(provinceId: string): string {
  const yr = new Date().getFullYear();
  const seq = Math.floor(1000 + Math.random() * 9000);
  return `BB-${prefixCode(provinceId)}-${yr}-${seq}`;
}

export function generateModelo4Number(provinceId: string): string {
  const yr = new Date().getFullYear();
  const seq = Math.floor(1000 + Math.random() * 9000);
  return `MOD4-${prefixCode(provinceId)}-${yr}-${seq}`;
}

export function generateModelo4ANumber(provinceId: string): string {
  const yr = new Date().getFullYear();
  const seq = Math.floor(1000 + Math.random() * 9000);
  return `MOD4A-${prefixCode(provinceId)}-${yr}-${seq}`;
}

export function generateEspolioReceiptNumber(provinceId: string): string {
  const yr = new Date().getFullYear();
  const seq = Math.floor(1000 + Math.random() * 9000);
  return `ESP-${prefixCode(provinceId)}-${yr}-${seq}`;
}

export function generateUniformAutoNumber(provinceId: string): string {
  const yr = new Date().getFullYear();
  const seq = Math.floor(1000 + Math.random() * 9000);
  return `UNF-${prefixCode(provinceId)}-${yr}-${seq}`;
}

export function generateModelo12_17Number(provinceId: string): string {
  const yr = new Date().getFullYear();
  const seq = Math.floor(1000 + Math.random() * 9000);
  return `M12-${prefixCode(provinceId)}-${yr}-${seq}`;
}

export function generateInternalIdCardNumber(provinceId: string): string {
  const yr = new Date().getFullYear().toString().slice(-2);
  const seq = Math.floor(10000 + Math.random() * 90000);
  return `CID-${prefixCode(provinceId)}${yr}-${seq}`;
}

export function generateCourtOficioNumber(provinceId: string): string {
  const yr = new Date().getFullYear();
  const seq = Math.floor(100 + Math.random() * 900);
  return `OF-${prefixCode(provinceId)}-${yr}-${seq}`;
}

export function generateObservationActNumber(provinceId: string): string {
  const yr = new Date().getFullYear();
  const seq = Math.floor(100 + Math.random() * 900);
  return `ACTA30-${prefixCode(provinceId)}-${yr}-${seq}`;
}

export function generateIndividualPlanNumber(provinceId: string): string {
  const yr = new Date().getFullYear();
  const seq = Math.floor(100 + Math.random() * 900);
  return `PIR-${prefixCode(provinceId)}-${yr}-${seq}`;
}

export function generateReturnOriginOrderNumber(provinceId: string): string {
  const yr = new Date().getFullYear();
  const seq = Math.floor(100 + Math.random() * 900);
  return `DEV-${prefixCode(provinceId)}-${yr}-${seq}`;
}

/**
 * Redige o registo de internamento consoante a matriz RBAC de sigilo clínico:
 * - Operador / Ordem Interna: vê estado e SLA (sem diagnósticos/medicação ou notas clínicas/psicológicas privadas).
 * - Diretor: vê alertas operacionais de risco, pedido de isolamento e parecer inicial (sem diagnósticos/medicação).
 * - Saúde / Psicologia / Reabilitação: acesso completo às áreas da sua competência.
 */
export function redactAdmissionForViewer(
  adm: AdmissionRecord,
  viewerRole: UserRole
): AdmissionRecord {
  if (CLINICIAN_PSYCH_ROLES.includes(viewerRole)) {
    return adm;
  }

  const triage = adm.medicalTriage72h;
  const redactedPsych = adm.psychologyInterview
    ? {
        ...adm.psychologyInterview,
        observations:
          DIRECTOR_ROLES.includes(viewerRole) || viewerRole === 'AUDITOR_INSPECTOR'
            ? adm.psychologyInterview.observations
            : 'Registado em sigilo técnico'
      }
    : undefined;

  if (!triage) {
    return redactedPsych ? { ...adm, psychologyInterview: redactedPsych } : adm;
  }

  if (DIRECTOR_ROLES.includes(viewerRole) || viewerRole === 'AUDITOR_INSPECTOR') {
    return {
      ...adm,
      ...(redactedPsych ? { psychologyInterview: redactedPsych } : {}),
      medicalTriage72h: {
        status: triage.status,
        ...(triage.immediateRequired ? { immediateRequired: triage.immediateRequired } : {}),
        dueAt: triage.dueAt,
        ...(triage.completedAt ? { completedAt: triage.completedAt } : {}),
        ...(triage.specialCondition && triage.specialCondition !== 'NENHUMA'
          ? { specialCondition: triage.specialCondition }
          : {}),
        ...(triage.isolationRequested ? { isolationRequested: triage.isolationRequested } : {}),
        ...(triage.isolationRequestedReason
          ? { isolationRequestedReason: triage.isolationRequestedReason }
          : {}),
        ...(triage.criminologicalExamCompleted !== undefined
          ? { criminologicalExamCompleted: triage.criminologicalExamCompleted }
          : {}),
        ...(triage.initialOpinionAttached !== undefined
          ? { initialOpinionAttached: triage.initialOpinionAttached }
          : {}),
        ...(triage.initialOpinionSummary
          ? { initialOpinionSummary: triage.initialOpinionSummary }
          : {}),
        ...(triage.operationalRiskAlerts?.length
          ? { operationalRiskAlerts: triage.operationalRiskAlerts }
          : {})
      }
    };
  }

  // Operador / Ordem Interna / Portaria: vê apenas estado e SLA (sigilo médico e clínico preservado)
  return {
    ...adm,
    ...(redactedPsych ? { psychologyInterview: redactedPsych } : {}),
    medicalTriage72h: {
      status: triage.status,
      ...(triage.immediateRequired ? { immediateRequired: triage.immediateRequired } : {}),
      dueAt: triage.dueAt,
      ...(triage.completedAt ? { completedAt: triage.completedAt } : {}),
      ...(triage.isolationRequested ? { isolationRequested: triage.isolationRequested } : {}),
      ...(triage.criminologicalExamCompleted !== undefined
        ? { criminologicalExamCompleted: triage.criminologicalExamCompleted }
        : {}),
      ...(triage.initialOpinionAttached !== undefined
        ? { initialOpinionAttached: triage.initialOpinionAttached }
        : {})
    }
  };
}
