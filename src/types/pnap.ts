/**
 * PNAP - Sistema Nacional de Administração Prisional (República de Angola)
 * Tipagens estritas baseadas na hierarquia do sistema, RDPA 2024 (21 Províncias)
 * e Arquitetura Oficial da Ficha Única do Recluso (FUR) + Motor de Estados.
 */

export type UserRole =
  | 'CENTRAL_ADMIN'          // Direcção Geral Nacional PNAP (Acesso irrestrito a todas as províncias)
  | 'PROVINCIAL_COMMAND'     // Comando Provincial (ex: Luanda) - Acesso estrito à sua província
  | 'ESTABLISHMENT_DIRECTOR' // Director de Comarca/Penitenciária
  | 'OPERATIONAL_OFFICER'    // Oficial Operacional / Portaria / Registo (compatibilidade legada)
  | 'PENAL_CONTROL'          // Oficial de Controlo Penal (Admissões, Processos, Transições, Transferências)
  | 'HEALTH_SPECIALIST'      // Técnico/Médico de Saúde Prisional (Sigilo Clínico estrito)
  | 'REHABILITATION'         // Reabilitador / Psicossocial / Classificação e Alojamento
  | 'GATE_SECURITY'          // Oficial de Portaria / Escolta / Visitas e Movimentação Física
  | 'AUDITOR_INSPECTOR';     // Auditor / Inspector Nacional ou Provincial (Leitura & Auditoria)

export interface UserAssignment {
  role: UserRole;
  assignedProvinceId: string; // ex: 'luanda' ou 'all'
  assignedEstablishmentId?: string; // ex: 'comarca-viana'
  permissions: string[];
}

export interface UserProfile {
  uid: string;
  fullName: string;
  badgeNumber: string; // Patente / CIP
  rank: string;        // ex: Subcomissário Prisional, Superintendente, etc.
  phone: string;
  email: string;
  status: 'active' | 'suspended';
}

export interface PnapUser {
  uid: string;
  profile: UserProfile;
  assignments: UserAssignment;
}

// 21 Províncias segundo a Nova Divisão Político-Administrativa (RDPA 2024)
export type ProvinceId =
  | 'luanda'
  | 'icolo_e_bengo'
  | 'bengo'
  | 'cuanza_norte'
  | 'cuanza_sul'
  | 'malanje'
  | 'uige'
  | 'zaire'
  | 'cabinda'
  | 'lunda_norte'
  | 'lunda_sul'
  | 'benguela'
  | 'huambo'
  | 'bie'
  | 'moxico'
  | 'moxico_leste'
  | 'huila'
  | 'namibe'
  | 'cunene'
  | 'cuando'
  | 'cubango';

export interface ProvinceProfile {
  id: ProvinceId;
  name: string;
  capital: string;
  delegadoProvincial: string;
  contactEmergency: string;
  coordinates: { lat: number; lng: number };
  shortCode: string;
}

export interface ProvinceStatistics {
  periodId: string;
  activeInmates: number;
  totalCapacity: number;
  occupancyRate: number; // Percentual
  availableSpots: number;
  establishmentsCount: number;
  preventiveCount: number;
  convictedCount: number;
  maleCount: number;
  femaleCount: number;
}

export type PavilionTipo =
  | 'RECEPCAO_OBSERVACAO'
  | 'ORDINARIO'
  | 'SEGURANCA'
  | 'SEMIABERTO'
  | 'ABERTO'
  | 'ENFERMARIA'
  | 'ISOLAMENTO_DISCIPLINAR'
  | 'MATERNO_INFANTIL';

export type BlocoFamiliaDelitiva =
  | 'PESSOAS'
  | 'PROPRIEDADE'
  | 'ORDEM_TRANQUILIDADE'
  | 'MISTO_PROTECAO';

export type FaixaEtariaScope = 'JOVEM_ADULTO_16_21' | 'ADULTO_21_MAIS';

export type EstatutoPermitido = 'PREVENTIVO' | 'CONDENADO';

export type PrisonRegime = 'FECHADO' | 'ORDINARIO' | 'SEMIABERTO' | 'ABERTO';

export type LegacyPrisonRegime = PrisonRegime | 'SEMI_ABERTO';

export type InternalMovementType =
  | 'ALOCACAO_INICIAL_TRIAGEM'
  | 'AFETACAO_DEFINITIVA'
  | 'MUDANCA_CELA_PAVILHAO'
  | 'ALTERACAO_REGIME'
  | 'ISOLAMENTO_CAUTELAR_DISCIPLINAR';

export interface Cell {
  cellId: string;
  code: string;
  capacity: number; // ex: 4 vagas (capacidade_max)
  currentOccupants: number; // ocupacao_atual
  securityLevel: 'MAXIMA' | 'MEDIA' | 'MINIMA' | 'DISCIPLINAR';
  inmateIds: string[];
  sexoPermitido?: 'M' | 'F';
  faixaEtaria?: FaixaEtariaScope;
  estatutoPermitido?: EstatutoPermitido;
}

export interface Block {
  blockId: string;
  name: string;
  blocoFamiliaDelitiva?: BlocoFamiliaDelitiva;
  cells: Cell[];
  calculatedCapacity?: number; // Calculado automaticamente: Σ celas * vagas
}

export interface Pavilion {
  pavilionId: string;
  name: string;
  pavilhaoTipo?: PavilionTipo;
  securityType: 'FECHADO' | 'ORDINARIO' | 'SEMI_ABERTO' | 'SEMIABERTO' | 'ABERTO' | 'HOSPITALAR';
  genderScope?: 'M' | 'F' | 'MISTO';
  sexoPermitido?: 'M' | 'F';
  allowedLegalStatus?: 'PREVENTIVO' | 'CONDENADO' | 'MISTO';
  estatutoPermitido?: EstatutoPermitido;
  ageScope?: 'JOVEM_16_21' | 'ADULTO' | 'MISTO';
  faixaEtaria?: FaixaEtariaScope;
  riskScope?: 'BAIXO_MEDIO' | 'ALTO_MAXIMO' | 'MISTO';
  blocks: Block[];
  calculatedCapacity?: number; // Calculado automaticamente: Σ blocos
}

export interface EstablishmentProfile {
  establishmentId: string;
  provinceId: ProvinceId;
  name: string;
  code: string;
  type: 'PENITENCIARIA' | 'COMARCA' | 'CENTRO_JUVENIL' | 'HOSPITAL_PRISIONAL';
  securityLevel: 'MAXIMA' | 'MEDIA' | 'COMUM';
  genderPolicy?: 'MASCULINO' | 'FEMININO' | 'MISTO';
  directorName: string;
  address: string;
  totalCapacity: number; // Calculado automaticamente: Σ pavilhões
  activeInmatesCount: number;
  pavilions?: Pavilion[];
  // Provisionamento em Duas Fases:
  provisioningStatus?: 'DRAFT' | 'HOMOLOGATED';
  homologatedAt?: string;
  homologatedBy?: string;
  homologationDecreeNumber?: string;
}

// --- MOTOR DE ESTADOS DA FICHA ÚNICA DO RECLUSO (FUR) ---

/**
 * Eixo 1 (Físico / Custódia): Estado real da custódia e ocupação de vaga.
 * Ortogonal à situação jurídico-penal (Eixo 2).
 */
export type CustodyState =
  | 'PRE_ADMISSAO'
  | 'ATIVO_NA_UNIDADE'
  | 'EM_DILIGENCIA_EXTERNA'
  | 'HOSPITALIZADO_EXTERNO'
  | 'EM_ATIVIDADE_PRODUTIVA_EXTERNA'
  | 'EM_PASSE_EXTRAPENAL'
  | 'NAO_RETORNADO_PASSE'
  | 'EM_TRANSITO_TRANSFERENCIA'
  | 'LIBERTADO'
  | 'EVADIDO'
  | 'FALECIDO';

/**
 * Eixo 2 (Jurídico-Penal): Situação processual consolidada sobre N processos ativos.
 */
export type LegalStatus =
  | 'PREVENTIVO'
  | 'CONDENADO'
  | 'RECORRENTE'
  | 'TRANSITO_EM_JULGADO'
  | 'EXTINTO';

/**
 * Estado legado na UI/API (mantido para compatibilidade retroativa durante migração progressiva)
 */
export type LegacyCustodyStatus = 'ATIVO' | 'TRANSFERIDO' | 'LIBERTADO' | 'EVADIDO' | 'FALECIDO';

/**
 * Melhoria 1: Bloqueio de Identidade Única Nacional (previne duplicação de matrícula/BI em reentradas ou recapturas)
 */
export interface IdentityLock {
  lockKey: string; // ex: BI normalizado ou chave composta nacional
  inmateId: string;
  matricula: string;
  normalizedBiNumber: string;
  fullNameNormalized: string;
  activeCustodyState: CustodyState;
  lastUpdated: string;
}

export type ProcessPhaseStatus =
  | 'PREVENTIVO_INSTRUCAO'
  | 'PREVENTIVO_PRONUNCIA'
  | 'PREVENTIVO_JULGAMENTO'
  | 'PREVENTIVO_RECURSO'
  | 'CONDENADO_ATIVO'
  | 'ABSORVIDO_CUMULO'
  | 'SUSPENSO_EVASAO';

export type ProcessMilestoneTarget =
  | 'ACUSACAO'
  | 'PRONUNCIA'
  | 'CONDENACAO_1A'
  | 'TRANSITO_JULGADO';

export type PreventiveSlaAlertLevel =
  | 'NO_PRAZO'
  | 'ALERTA_15D'
  | 'ALERTA_5D'
  | 'EXCESSO_PRAZO';

export interface DetentionInterval {
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  processId?: string;
  kind?: 'DETENCAO' | 'PREVENTIVA' | 'DOMICILIARIA' | 'CUMPRIMENTO';
  label?: string;
}

export interface EscapeInterval {
  escapeDate: string; // YYYY-MM-DD
  captureDate: string; // YYYY-MM-DD
}

export interface PreventiveDeadlineEvaluation {
  processId: string;
  processNumber: string;
  phaseStatus: ProcessPhaseStatus;
  targetMilestone: ProcessMilestoneTarget;
  initialDetentionDate: string;
  especialComplexidade: boolean;
  especialComplexidadeAllowed: boolean;
  mesesLimite: number;
  diasFuga: number;
  dataVencimentoPp: string;
  daysRemaining: number;
  alertLevel: PreventiveSlaAlertLevel;
  pausedForEscape: boolean;
  escapePausedAt?: string;
  tacitMaintenanceBlocked: boolean;
  canGenerateExcessOficio: boolean;
  requiresDirectorRedAlert: boolean;
  excessJudgeDecisionRef?: string;
}

export interface SentenceLiquidationEvaluation {
  processId?: string;
  processNumber?: string;
  startDate: string;
  penaAnos: number;
  penaMeses: number;
  penaDias: number;
  dataFimBruta: string;
  totalDiasPenaBruta: number;
  diasPerdao: number;
  totalDiasPena: number;
  diasDetracao: number;
  diasFuga: number;
  effectiveServedDays: number;
  sixMonthFloorDays: number;
  dataTermoPena: string;
  dataLicenca14: string | null;
  eligibleLicense14Today: boolean;
  dataLc: string | null;
  eligibleLcToday: boolean;
  lcRuleApplied: 'VEDADA_ART_63' | 'GRAVE_2_3' | 'NORMAL_MAX_HALF_6M' | 'PENA_ATE_6M_NAO_APLICA';
  lcBlockedReason?: string;
  twoThirdsDate?: string;
  pausedForEscape: boolean;
}

export interface SuccessiveExecutionStep {
  processId: string;
  processNumber: string;
  startDate: string;
  stopAtDate: string;
  stopReason: 'DATA_LC' | 'TERMO_PENA';
  totalDiasPena: number;
  dataLc: string | null;
  dataTermoPena: string;
}

export interface SuccessiveExecutionEvaluation {
  isSuccessive: boolean;
  steps: SuccessiveExecutionStep[];
  sumTotalDiasPena: number;
  uniqueDetractionDays: number;
  totalEscapeDays: number;
  totalPardonDays: number;
  fiveSixthsCapDate: string | null;
  fiveSixthsCapReached: boolean;
  combinedEndDate: string | null;
  hasInadmissibleLcCrime: boolean;
}

export interface CumuloValidationResult {
  valid: boolean;
  errors: string[];
  minAllowedDays: number;
  maxAllowedDays: number;
  proposedDays: number;
  sumParcelarDays: number;
  cap35YearsDays: number;
  uniqueDetractionDays: number;
  mergedIntervals: DetentionInterval[];
  totalEscapeDays: number;
}

export interface InmatePenalDeadlinesSummary {
  referenceDate: string;
  badges: Array<{
    code:
      | 'NO_PRAZO'
      | 'ALERTA_15D'
      | 'ALERTA_5D'
      | 'EXCESSO_PP'
      | 'ELEGIVEL_LC'
      | 'LC_VEDADA_ART_63'
      | 'ELEGIVEL_LICENCA_1_4'
      | 'SUCESSIVA_5_6'
      | 'SUSPENSO_EVASAO';
    label: string;
    tone: 'ok' | 'warn' | 'danger' | 'info' | 'muted';
  }>;
  preventiveEvaluations: PreventiveDeadlineEvaluation[];
  primaryPreventive?: PreventiveDeadlineEvaluation;
  primaryLiquidation?: SentenceLiquidationEvaluation;
  successiveEvaluation?: SuccessiveExecutionEvaluation;
  uniqueDetractionDays: number;
  totalEscapeDays: number;
  totalPardonDays: number;
  canRequestLicense14: boolean;
  canInstructLc: boolean;
  lcBlockReason?: string;
  mustGenerateExcessPpOficio: boolean;
  excessPpBlocked: boolean;
  needsDirectorRedAlert: boolean;
}

/**
 * Melhoria 2 & 3: Processo Judicial Individual (1 recluso pode ter N processos simultâneos).
 * A soltura definitiva é bloqueada se existir qualquer processo com isActive === true.
 */
export interface JudicialProcess {
  processId: string;
  inmateId: string;
  provinceId: ProvinceId;
  establishmentId: string;
  processNumber: string;
  courtName: string;
  judgeName?: string;
  crimeCategory: string;
  penalCodeArticle: string;
  legalStatus: LegalStatus;
  processPhaseStatus?: ProcessPhaseStatus;
  initialDetentionDate?: string; // data_detencao_inicial (YYYY-MM-DD)
  especialComplexidade?: boolean;
  maxAbstractPenaltyYears?: number;
  complexityDispatchRef?: string;
  maintenanceDispatchRef?: string;
  excessJudgeDecisionRef?: string;
  excessOficioHistory?: Array<{ issuedAt: string; reference: string; issuedBy: string }>;
  crimeInadmissivelLc?: boolean; // Art. 63 CP
  crimeGraveTwoThirds?: boolean; // Art. 59.4 CP
  regime?: LegacyPrisonRegime;
  sentenceAcordaoNumber?: string;
  sentenceDate?: string;
  transitDate?: string;
  totalSentenceYears: number;
  totalSentenceMonths: number;
  totalSentenceDays?: number;
  diasDetracao?: number;
  detractionIntervals?: DetentionInterval[];
  diasFuga?: number;
  escapeIntervals?: EscapeInterval[];
  diasPerdao?: number;
  startDate: string;
  quarterSentenceDate?: string;
  endOfSentenceDate?: string;
  eligibleParoleDate?: string;
  twoThirdsDate?: string;
  isActive: boolean;
  cumuloTargetProcessId?: string; // processo_cumulo_id quando ABSORVIDO_CUMULO
  absorbedProcessIds?: string[];
  escapePausedAt?: string; // data_evasao quando SUSPENSO_EVASAO
  extintionReason?: string;
  extintionDate?: string;
  suspendedForParole?: boolean;
  paroleAlvaraNumber?: string;
  paroleDate?: string;
  revokedAt?: string;
  revocationOrderNumber?: string;
  judicialRecidivismDeclared?: boolean;
  cycleId?: string;
  updatedAt: string;
  updatedBy: string;
}

/**
 * Melhoria 6: Projeção não-clínica para a raiz da FUR (sem diagnósticos ou patologias sensíveis).
 * Visível operacionalmente para segurança e alocação segura de cela/dieta.
 */
export type ClinicalReferralPriority =
  | 'ROTINA_24H'
  | 'PRIORITARIO_6H'
  | 'URGENTE_IMEDIATO';

export type InitialScreeningStatus =
  | 'PENDENTE_AVALIACAO_CLINICA'
  | 'TRIAGEM_OPERACIONAL_CONCLUIDA'
  | 'AVALIADO_SAUDE';

export interface HealthAlertSummary {
  hasActiveAlerts: boolean;
  infectiousRisk: boolean;
  suicideRisk: boolean;
  mobilityRestricted: boolean;
  allergyFlags: string[];
  dietFlags: string[];
  specialUnitRecommended?: boolean;
  clinicalReferralPriority?: ClinicalReferralPriority;
  initialScreeningStatus?: InitialScreeningStatus;
  confidentialityAcknowledged?: boolean;
  lastTriagedAt?: string;
}

/**
 * Melhoria 6: Registo Clínico Isolado em Subcoleção (/pnap_inmates/{inmateId}/health_records/{recordId}).
 * Leitura e escrita estritamente bloqueadas para perfis não-HEALTH_SPECIALIST.
 */
export interface HealthRecord {
  recordId: string;
  inmateId: string;
  provinceId: ProvinceId;
  establishmentId: string;
  bloodType?: string;
  clinicalDiagnosis: string;
  chronicDiseases: string[];
  prescribedMedication: string[];
  mentalHealthNotes: string;
  clinicalObservations: string;
  triageOutcome: 'APTO_COMUM' | 'ISOLAMENTO_SANITARIO' | 'ENFERMARIA' | 'HOSPITAL_EXTERNO';
  bloodPressure?: string;
  vitalSigns?: string;
  personalFamilyHistory?: string;
  infectiousScreeningResult?: string;
  physicalMentalAnomalies?: string;
  pharmacyMedicationDeposited?: boolean;
  recordedByUid: string;
  recordedByName: string;
  recordedAt: string;
}

export type MovementType =
  | 'PRIMEIRA_ADMISSAO'
  | 'SAIDA_DILIGENCIA'
  | 'RETORNO_DILIGENCIA'
  | 'HOSPITALIZACAO_EXTERNA'
  | 'RETORNO_HOSPITAL'
  | 'SAIDA_ATIVIDADE_PRODUTIVA'
  | 'RETORNO_ATIVIDADE_PRODUTIVA'
  | 'SAIDA_PASSE_EXTRAPENAL'
  | 'RETORNO_PASSE_NO_PRAZO'
  | 'RETORNO_PASSE_ATRASO_JUSTIFICADO'
  | 'MARCACAO_NAO_REGRESSO_PASSE'
  | 'APRESENTACAO_VOLUNTARIA_PASSE'
  | 'CAPTURA_NAO_REGRESSO_PASSE'
  | 'REINTERNAMENTO_POS_LIBERTACAO'
  | 'REVOGACAO_LIBERDADE_CONDICIONAL'
  | 'MUDANCA_CELA_INTERNA'
  | 'ALOCACAO_INICIAL_TRIAGEM'
  | 'AFETACAO_DEFINITIVA'
  | 'MUDANCA_CELA_PAVILHAO'
  | 'ALTERACAO_REGIME'
  | 'ISOLAMENTO_CAUTELAR_DISCIPLINAR'
  | 'TRANSFERENCIA_DESPACHO'
  | 'TRANSFERENCIA_RECEPCAO'
  | 'RECAPTURA'
  | 'EVASAO'
  | 'OBITO'
  | 'SOLTURA_DEFINITIVA'
  | 'LIBERTACAO_MANTIDO_OUTRO_PROCESSO';

export type MovementOperationCategory =
  | 'ENTRADA_SAIDA'
  | 'TRANSFERENCIA'
  | 'DESLOCACAO_EXTERNA'
  | 'MOVIMENTACAO_INTERNA'
  | 'SAIDA_TEMPORARIA'
  | 'RETORNO_REGULARIZACAO';

export type MovementOperationStatus =
  | 'INICIADA'
  | 'EM_TRANSITO'
  | 'EM_CURSO'
  | 'CONCLUIDA'
  | 'CANCELADA';

export type TransferModality = 'DEFINITIVA' | 'TEMPORARIA' | 'PRECARIA';

/**
 * Base Única de Movimentações associada à FUR (entradas, saídas, transferências,
 * conduções externas, movimentações internas, passes e retornos/recapturas).
 */
export interface MovementRecord {
  movementId: string;
  inmateId: string;
  inmateName?: string;
  matricula?: string;
  provinceId: ProvinceId;
  establishmentId: string;
  type: MovementType;
  operationCategory?: MovementOperationCategory;
  legalBasis?: string;
  originProvinceId?: ProvinceId;
  originEstablishmentId?: string;
  originPavilionId?: string;
  originBlockId?: string;
  originCellId?: string;
  documentNumber: string;
  authorityOrEscort: string;
  destinationLabel?: string;
  targetProvinceId?: ProvinceId;
  targetEstablishmentId?: string;
  targetPavilionId?: string;
  targetBlockId?: string;
  targetCellId?: string;
  reserveOriginCell: boolean;
  timestamp: string;
  startedAt?: string;
  completedAt?: string;
  operationStatus?: MovementOperationStatus;
  receptionConfirmedAt?: string;
  receptionConfirmedByUid?: string;
  receptionConfirmedByName?: string;
  transferModality?: TransferModality;
  auditRefId?: string;
  registeredByUid: string;
  registeredByName: string;
  notes?: string;
  recaptureData?: RecaptureStructuredPayload;
  liquidation?: SentenceLiquidationRecalculation;
  recaptureDocuments?: RecaptureDocumentsBundle;
  internalMovementType?: InternalMovementType;
  previousRegime?: PrisonRegime;
  newRegime?: PrisonRegime;
  isolationCaseRef?: string;
  isolationAction?: 'ENTRADA' | 'SAIDA';
  isolationMaxEndDate?: string;
  conducaoId?: string;
  resultadoDiligencia?: string;
}

/**
 * Catálogo Dinâmico Configurável (/pnap_catalogs/{catalogId})
 */
export interface PnapCatalog {
  catalogId: string;
  category: 'CRIMES' | 'INCIDENTS' | 'EXIT_REASONS' | 'ESCORT_PROTOCOLS' | 'REHAB_PROGRAMS';
  items: Array<{
    code: string;
    label: string;
    active: boolean;
    severity?: string;
  }>;
  updatedAt: string;
  updatedBy: string;
}

// Transição Jurídico-Penal: Mudança de estado do recluso (Detido/Preventivo → Condenado com trânsito em julgado)
export interface LegalTransitionRecord {
  transitionId: string;
  inmateId: string;
  processId?: string;
  inmateName: string;
  matricula: string;
  provinceId: ProvinceId;
  establishmentId: string;
  previousStatus: 'PREVENTIVO' | 'RECORRENTE';
  newStatus: 'CONDENADO' | 'TRANSITO_EM_JULGADO';
  courtName: string;             // Tribunal Judicial da Comarca
  sentenceAcordaoNumber: string; // N.º do Acórdão / Sentença
  sentenceDate: string;          // Data da Decisão Judicial
  transitDate: string;           // Data do Trânsito em Julgado
  totalSentenceYears: number;    // Anos fixados
  totalSentenceMonths: number;   // Meses fixados
  regime: 'FECHADO' | 'SEMI_ABERTO';
  judgeName: string;             // Juiz da Causa
  effectiveDate: string;
  registeredBy: string;
  notes?: string;
}

export type IdDocumentType =
  | 'BI'
  | 'PASSAPORTE'
  | 'CEDULA_PESSOAL'
  | 'CARTAO_RESIDENTE'
  | 'SEM_DOCUMENTO'
  | 'OUTRO';

export type MaritalStatus =
  | 'SOLTEIRO'
  | 'CASADO'
  | 'UNIAO_FACTO'
  | 'DIVORCIADO'
  | 'VIUVO';

export type EducationLevelCode =
  | 'SEM_ESCOLARIDADE'
  | 'ENSINO_PRIMARIO'
  | 'I_CICLO'
  | 'II_CICLO_MEDIO'
  | 'ENSINO_SUPERIOR'
  | 'NAO_DECLARADO';

export interface InmateProfile {
  inmateId: string;
  matricula: string; // ex: LA-2024-0012
  biNumber: string;   // Bilhete de Identidade ou número de documento principal
  idDocumentType?: IdDocumentType;
  idDocumentNumber?: string;
  idDocumentValidity?: string; // YYYY-MM-DD (quando aplicável)
  fullName: string;
  alias?: string;     // Alcunha principal
  otherKnownNames?: string[]; // Alcunhas e outros nomes conhecidos
  dateOfBirth: string;
  gender: 'M' | 'F';
  nationality?: string;
  maritalStatus?: MaritalStatus;
  profession?: string;
  educationLevel?: EducationLevelCode;
  fatherName: string;
  motherName: string;
  emergencyContact: {
    name: string;
    relationship: string; // Parente (ex: Mãe, Irmão, Esposa)
    phone: string;
  };
  secondaryEmergencyContact?: {
    name: string;
    relationship: string;
    phone: string;
  };
  neighborhood: string; // Bairro de residência
  provinceOfOrigin: string; // Província de naturalidade ou Estrangeiro / Outra
  birthMunicipality?: string;
  birthCommune?: string;
  birthCountryOrDetail?: string;
  residenceProvince?: string;
  residenceMunicipality?: string;
  residenceCommune?: string;
  residenceAddress?: string;
  photoUrl: string;
  leftProfilePhotoUrl?: string;
  rightProfilePhotoUrl?: string;
  distinguishingMarksPhotoUrl?: string;
  postHaircutPhotoUrl?: string;
  fingerprintCaptured?: boolean;
  fingerprintRef?: string;
  distinguishingMarks?: string;
  heightCm?: number;
  buildType?: string;
  eyeColor?: string;
  hairColor?: string;
  criminalRecordRequested?: boolean;
  isForeigner?: boolean;
  consularNotificationSent?: boolean;
  consularNotificationDate?: string;
  consularMissionName?: string;
  identityVerification?: {
    verifiedByUid?: string;
    verifiedByName: string;
    verifiedByBadge?: string;
    verifiedAt: string;
    method: string;
    photoCaptured: boolean;
  };
}

export type JudicialIntakeFraming =
  | 'DETIDO_PREVENTIVO'
  | 'CONDENADO_EXECUCAO_PENA'
  | 'REVOGACAO_LIBERDADE_CONDICIONAL'
  | 'RECAPTURA_APOS_EVASAO'
  | 'REGRESSO_PASSE_EXTRAPENAL'
  | 'RECEBIDO_TRANSFERENCIA';

export type PreventiveDetentionBasis =
  | 'FLAGRANTE_DELITO'
  | 'MANDADO_DETENCAO_MINISTERIO_PUBLICO'
  | 'MANDADO_PRISAO_PREVENTIVA_JUIZ'
  | 'APRESENTACAO_VOLUNTARIA_MANDADO';

export type AdmissionModality =
  | 'MANDADO_JUDICIAL_MP'
  | 'APRESENTACAO_VOLUNTARIA'
  | 'TRANSFERENCIA'
  | 'EM_TRANSITO'
  | 'CAPTURA_FLAGRANTE_EVADIDO';

export type WarrantIssuerType = 'TRIBUNAL' | 'PGR' | 'SIC' | 'POLICIA_NACIONAL';

export type CrimeFamilyCode =
  | 'CONTRA_PESSOAS'
  | 'CONTRA_PATRIMONIO'
  | 'TRAFICO_ESTUPEFACIENTES'
  | 'CRIMINALIDADE_ORGANIZADA'
  | 'ECONOMICO_FINANCEIRO'
  | 'ORDEM_PUBLICA'
  | 'OUTRO';

export type AdmissionWorkflowStage =
  | 'ENTRADA_REGISTADA'
  | 'BIOMETRIA_ESPOLIO_OK'
  | 'CELA_TRIAGEM_ATRIBUIDA'
  | 'EXAME_MEDICO_CONCLUIDO'
  | 'HOMOLOGADO'
  | 'DEVOLVIDO_PROCEDENCIA';

export type AdmissionSpecialMedicalCondition =
  | 'NENHUMA'
  | 'GESTANTE_8_MES'
  | 'MAE_FILHO_ATE_3_ANOS'
  | 'PORTADOR_DEFICIENCIA'
  | 'DOENCA_CRONICA_GRAVE'
  | 'ISOLAMENTO_OBRIGATORIO';

export type DetentionLegalCategory =
  | 'DETIDO_PREVENTIVO'
  | 'CONDENADO'
  | 'MEDIDA_SEGURANCA';

export type PsychicStateClassification =
  | 'ORIENTADO'
  | 'SEMI_ORIENTADO'
  | 'DESORIENTADO';

export type DefinitiveBlockCode =
  | 'BLOCO_A_PESSOAS'
  | 'BLOCO_B_PROPRIEDADE'
  | 'BLOCO_C_ORDEM_PUBLICA';

export interface AdmissionPhysicalIntegrityCheck {
  hasVisibleInjuries: boolean;
  medicalOriginCertificateNumber?: string;
  medicalOriginCertificateAttached?: boolean;
  acuteHealthFlag?: boolean;
  returnedToOrigin?: boolean;
  directorReturnOrderRef?: string;
  returnReason?: string;
  escortingOfficerName?: string;
  escortingOfficerRank?: string;
  escortingOfficerOrgan?: string;
  warrantReverseEndorsed?: boolean;
  checkedAt: string;
  checkedByUid: string;
  checkedByName: string;
}

export interface AdmissionPropertyItem {
  description: string;
  quantity: number;
  condition: string;
  destination: 'ARRECADO' | 'ENTREGA_FAMILIA';
}

export interface AdmissionStateIssuance {
  uniformDelivered: boolean;
  uniformColor?: string;
  uniformSetsCount: number;
  beddingDelivered: boolean;
  hygieneKitDelivered: boolean;
  stateGoodsSignedByInmate: boolean;
}

export interface AdmissionIntakeProperty {
  receiptNumber: string;
  uniformAutoNumber?: string;
  modelo12_17Number?: string;
  clothingItems: string;
  personalObjects: string;
  mobilePhones: string;
  cashAoa: number;
  propertyItems?: AdmissionPropertyItem[];
  stateIssuance?: AdmissionStateIssuance;
  haircutCompleted?: boolean;
  haircutWaivedFemale?: boolean;
  postHaircutPhotoCaptured?: boolean;
  rightsBookletDelivered?: boolean;
  isIlliterateOrNonPortuguese?: boolean;
  oralTranslationReadConfirmed?: boolean;
  signedByInmate: boolean;
  internalIdCardNumber: string;
  biometricsCaptured: boolean;
  leftProfileCaptured?: boolean;
  rightProfileCaptured?: boolean;
  fingerprintCaptured?: boolean;
  distinguishingMarks?: string;
  collectedAt: string;
  collectedByUid: string;
  collectedByName: string;
}

export interface AdmissionPsychologyInterview {
  psychicState: PsychicStateClassification;
  selfHarmRisk: boolean;
  withdrawalSigns: boolean;
  psychoticEpisodeSigns: boolean;
  observations: string;
  referredToRehabilitation: boolean;
  interviewedAt: string;
  interviewedByUid: string;
  interviewedByName: string;
}

export interface AdmissionRehabilitationIntake {
  familyEnvironment: string;
  effectiveEducation: string;
  workAptitude: string;
  socioEconomicStatus: string;
  internalConflictsOrCoDefendants?: string;
  observationPavilion30DaysConfirmed: boolean;
  observationEndDate: string;
  recommendedDefinitiveBlock: DefinitiveBlockCode;
  isPrimaryOffender?: boolean;
  isPregnant8thMonth?: boolean;
  hasChildUnder3Years?: boolean;
  mandatorySeparationsApplied: string[];
  recordedAt: string;
  recordedByUid: string;
  recordedByName: string;
}

export interface AdmissionCourtRequestTask {
  status: 'PENDENTE' | 'ENVIADO' | 'REITERADO_15D' | 'RESPONDIDO';
  dueAt15Days: string;
  dueAt30Days: string;
  oficioNumber?: string;
  sentAt?: string;
  reiterationAt?: string;
  courtResponseReceivedAt?: string;
  courtConfirmationNotes?: string;
  handledByName?: string;
}

export interface AdmissionObservationAct {
  status: 'PENDENTE' | 'CONCLUIDA';
  dueAt30Days: string;
  actNumber?: string;
  interviewDate?: string;
  summaryNotes?: string;
  signedByDirector?: boolean;
  signedBySpecialists?: boolean;
  signedByInmate?: boolean;
  sentToProvincialDirectorate?: boolean;
  provincialDispatchRef?: string;
  completedAt?: string;
  completedByName?: string;
}

export interface AdmissionIndividualPlan {
  planType: 'REABILITACAO_CONDENADO' | 'ACOMPANHAMENTO_DETIDO';
  status: 'PENDENTE' | 'ATIVO';
  planNumber: string;
  recommendedRegime: LegacyPrisonRegime;
  workshopOrWork: string;
  mandatorySchoolingRequired: boolean;
  schoolingGradeOrCourse: string;
  trainingActivities: string;
  leisureOccupation: string;
  inmateSignedOrFingerprint: boolean;
  createdAt: string;
  createdByUid: string;
  createdByName: string;
  createdByRole: UserRole;
}

export interface AdmissionMedicalTriage72h {
  status: 'PENDENTE' | 'CONCLUIDO' | 'RESTRICAO_CLINICA';
  immediateRequired?: boolean;
  dueAt: string;
  completedAt?: string;
  specialCondition?: AdmissionSpecialMedicalCondition;
  isolationRequested?: boolean;
  isolationRequestedReason?: string;
  isolationRequestedBy?: string;
  criminologicalExamCompleted?: boolean;
  initialOpinionAttached?: boolean;
  initialOpinionSummary?: string;
  operationalRiskAlerts?: string[];
  pharmacyMedicationDeposited?: boolean;
  recordedByRole?: UserRole;
  recordedByName?: string;
}

export interface AdmissionProcessHomologation {
  initialRegime: LegacyPrisonRegime;
  homologatedAt: string;
  homologatedByUid: string;
  homologatedByName: string;
  digitalSignatureHash: string;
  notes?: string;
}

export interface AdmissionStageHistoryEntry {
  stage: AdmissionWorkflowStage;
  timestamp: string;
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
  detail: string;
}

export interface InmateAdmission {
  admissionId: string;
  admissionDate: string;
  livroEntradaNumber?: string;
  processoIndividualNumber?: string;
  boletimBiograficoNumber?: string;
  modelo4Number?: string;
  modelo4ANumber?: string;
  admissionModality?: AdmissionModality;
  mandateIssueDate?: string;
  warrantIssuerType?: WarrantIssuerType;
  disposalAuthority?: string;
  detentionCategory?: DetentionLegalCategory;
  crimeFamily?: CrimeFamilyCode | string;
  sentenceCountStartDate?: string;
  penaltyQuarterDate?: string;
  penaltyHalfDate?: string;
  penaltyTwoThirdsDate?: string;
  preventiveDetentionDeadline?: string;
  legalPresentationDeadline?: string;
  familyNotifiedBy?: 'RECLUSO' | 'DIRECAO';
  familyNotifiedAt?: string;
  processNumber: string;
  courtName: string;    // Tribunal / PGR / Juízo Emissor
  mandateNumber: string; // Referência principal de documento judicial / mandado / guia
  custodyReason: string;
  initialPavilionId: string;
  intakeOfficer: string;
  intakeFraming?: JudicialIntakeFraming;
  preventiveBasis?: PreventiveDetentionBasis;
  supportingDocumentType?: string;
  supportingDocumentNumber?: string;
  executionOrderNumber?: string;
  sentenceAcordaoNumber?: string;
  sentenceDate?: string;
  transitDate?: string;
  executingCourtName?: string;
  penalRegime?: LegacyPrisonRegime;
  securityObservationHold?: boolean;
  pendingRegimeReviewAfterEscape?: boolean;
  pendingRegimeReviewReason?: string;
  triageStartedAt?: string;
  triageSlaDueAt?: string;
  triageCompletedAt?: string;
  triageObservationActRef?: string;
  triageIndividualPlanRef?: string;
  gestanteMes?: number;
  filhoConsigoIdadeAnos?: number;
  allocationHistory?: AllocationHistoryEntry[];
  regimeHistory?: RegimeChangeHistoryEntry[];
  allocationType?: 'DEFINITIVA' | 'PROVISORIA';
  provisionalLocationLabel?: string;
  provisionalReason?: string;
  pendingDefinitiveCell?: boolean;
  physicalLocationLabel?: string;
}

export interface AllocationHistoryEntry {
  allocationId: string;
  inmateId: string;
  admissionId?: string;
  movInternaTipo: InternalMovementType;
  pavilionId: string;
  pavilionName?: string;
  blockId: string;
  blockName?: string;
  cellId: string;
  cellCode?: string;
  regime?: PrisonRegime;
  startedAt: string;
  endedAt?: string;
  reason: string;
  documentNumber?: string;
  authorizedByUid: string;
  authorizedByName: string;
  directorOverrideReason?: string;
}

export interface RegimeChangeHistoryEntry {
  changeId: string;
  inmateId: string;
  admissionId?: string;
  previousRegime: PrisonRegime;
  newRegime: PrisonRegime;
  direction: 'PROGRESSAO' | 'REGRESSAO' | 'MANUTENCAO';
  reason: string;
  councilOrDirectorDispatchRef: string;
  rehabOpinion?: 'FAVORAVEL' | 'NEUTRO' | 'DESFAVORAVEL';
  changedAt: string;
  authorizedByUid: string;
  authorizedByName: string;
}

export interface DisciplinaryIsolationState {
  active: boolean;
  caseRef: string;
  reason: string;
  startedAt: string;
  maxLegalDays: number;
  maxLegalEndDate: string;
  pavilionId: string;
  blockId: string;
  cellId: string;
  previousPavilionId?: string;
  previousBlockId?: string;
  previousCellId?: string;
  endedAt?: string;
  closedByName?: string;
  closedReason?: string;
}

export interface SentenceLiquidationRecalculation {
  liquidationId: string;
  sentenceStartDate: string;
  escapeDate: string;
  captureDate: string;
  daysInEscape: number;
  servedDaysBeforeEscape: number;
  isCondemnedSentence: boolean;
  previousQuarterDate?: string;
  newQuarterDate?: string;
  previousHalfDate?: string;
  newHalfDate?: string;
  previousTwoThirdsDate?: string;
  newTwoThirdsDate?: string;
  previousEndDate?: string;
  newEndDate?: string;
  calculatedAt: string;
  calculatedBy: string;
  homologatedByDirector?: string;
}

export type RecaptureReentryMode = 'CAPTURA_FORCA' | 'APRESENTACAO_VOLUNTARIA';

export type RecaptureCapturingOrgan =
  | 'POLICIA_NACIONAL'
  | 'SIC'
  | 'SERVICOS_PRISIONAIS';

export interface RecaptureStructuredPayload {
  reentryMode: RecaptureReentryMode;
  capturedAt: string;
  captureProvince: string;
  captureMunicipality: string;
  capturingOrgan: RecaptureCapturingOrgan;
  escortOfficer: string;
  documentNumber: string;
  attachmentRef: string;
  committedNewCrime: boolean;
  newCrimeProcessNumber?: string;
  newCrimeCourt?: string;
  newCrimeCategory?: string;
  newCrimePreventiveWarrantRef?: string;
  isTransferReentry?: boolean;
  originEscapeEstablishmentId?: string;
  personalSearchCompleted: boolean;
  seizedPropertySummary: string;
  medicalExamCompleted: boolean;
  injuriesDetected: boolean;
  medicalFindings: string;
  medicalReportNumber: string;
  disciplinaryCaseRef: string;
  regimePlaced: 'FECHADO' | 'OBSERVACAO_SEGURANCA';
  licenseBlockedUntilCouncilDecision: boolean;
}

export interface RecaptureDocumentsBundle {
  bundleId: string;
  generatedAt: string;
  autoReingressoNumber: string;
  certidaoLiquidacaoNumber: string;
  oficioTribunalPgrNumber: string;
  cancelamentoMandadoNumber: string;
  inmateFullName: string;
  matricula: string;
  biNumber: string;
  establishmentName: string;
  provinceName: string;
  originEscapeUnitLabel: string;
  isTransferReentry: boolean;
  reentryModeLabel: string;
  captureSummary: string;
  liquidation: SentenceLiquidationRecalculation;
  medicalSummary: string;
  disciplinaryAndRegimeSummary: string;
  newCrimeSummary?: string;
}

export interface InmateLegal {
  legalStatus: Exclude<LegalStatus, 'EXTINTO'>;
  crimeCategory: string; // ex: Roubo Qualificado, Homicídio, Burla por Defraudação
  penalCodeArticle: string;
  initialDetentionDate?: string;
  totalSentenceYears: number;
  totalSentenceMonths: number;
  totalSentenceDays?: number;
  diasDetracao?: number;
  detractionIntervals?: DetentionInterval[];
  diasFuga?: number;
  diasPerdao?: number;
  crimeInadmissivelLc?: boolean;
  crimeGraveTwoThirds?: boolean;
  timeServedMonths: number;
  remissionEarnedMonths: number;
  quarterSentenceDate?: string;
  eligibleParoleDate: string;
  twoThirdsDate?: string;
  successiveFiveSixthsDate?: string;
  endOfSentenceDate: string;
  lastLiquidation?: SentenceLiquidationRecalculation;
}

export interface InmateHealth {
  bloodType: string;
  chronicDiseases: string[];
  allergies: string[];
  dailyMedication: string[];
  mentalHealthStatus: string;
  lastMedicalCheckup: string;
  dietaryRestrictions: string;
}

export interface InmateRehabilitation {
  jobAssignment?: string; // ex: Marcenaria, Padaria Prisional, Agricultura
  educationLevel: string;
  coursesEnrolled: string[];
  meritPoints: number;
  conductClassification: 'MUITO_BOM' | 'BOM' | 'REGULAR' | 'MAU';
  riskLevel?: 'BAIXO' | 'MEDIO' | 'ALTO' | 'MAXIMO';
  rehabOpinion?: 'FAVORAVEL' | 'NEUTRO' | 'DESFAVORAVEL';
  rehabOpinionNotes?: string;
  coarguidosIds?: string[];
  inimigosDeclaradosIds?: string[];
  youngAdultAdultCellOverride?: boolean;
  youngAdultOverrideReason?: string;
  cellCompatibilityFlags?: string[];
}

export interface InmateDisciplinary {
  infractionsCount: number;
  lastInfractionDate?: string;
  activeSanction?: string;
  visitsBlockedUntil?: string;
  graveInfractionTrigger?: boolean;
  graveInfractionTriggerDate?: string;
  graveInfractionTriggerReason?: string;
  disciplinaryIsolation?: DisciplinaryIsolationState;
  pendingCases?: Array<{
    caseId: string;
    openedAt: string;
    category: 'EVASAO_GRAVE' | 'ATRASO_LICENCA' | 'OUTRO';
    status: 'PENDENTE_INSTRUCAO' | 'EM_DECISAO' | 'CONCLUIDO';
    description: string;
    openedBy: string;
  }>;
  sanctionHistory: Array<{
    date: string;
    description: string;
    measure: string;
    signedBy: string;
  }>;
}

export interface InmateIncident {
  incidentId: string;
  date: string;
  type: 'TENTATIVA_FUGA' | 'AGRESSAO' | 'POSSE_ILICITA' | 'DESOBEDIENCIA' | 'OUTRO';
  severity: 'BAIXA' | 'MEDIA' | 'ALTA' | 'CRITICA';
  description: string;
  actionsTaken: string;
  reportedBy: string;
  source?: 'INTERNO' | 'VISITA';
  visitorId?: string;
  visitorName?: string;
  visitorBi?: string;
}

export interface InmateVisitor {
  visitorId: string;
  fullName: string;
  biNumber: string;
  phone: string;
  relationship: string;
  status: 'AUTORIZADO' | 'SUSPENSO';
  registeredAt: string;
  registeredBy: string;
  lastVisitDate?: string;
  suspendedReason?: string;
}

export interface InmateVisit {
  visitId: string;
  visitorId: string;
  visitorName: string;
  visitorBi?: string;
  date: string;
  timeSlot: string;
  inspectionPassed: boolean;
  dutyOfficer: string;
  notes?: string;
}

export interface InmatePostInstitutional {
  reintegrationPlanStatus: 'EM_ANALISE' | 'APROVADO' | 'REJEITADO';
  familyShelterConfirmed: boolean;
  assignedSocialWorker?: string;
  vocationalRecommendation: string;
}

export interface InmateDocument {
  documentId: string;
  title: string;
  type:
    | 'ALVARA_SOLTURA'
    | 'CERTIDAO_SENTENCA'
    | 'GUIA_CONDUCAO'
    | 'FICHA_BIOMETRICA'
    | 'MODELO_12_17'
    | 'OFICIO_JUIZ'
    | 'ACTA_OBSERVACAO'
    | 'PLANO_INDIVIDUAL'
    | 'DEVOLUCAO_PROCEDENCIA';
  uploadDate: string;
  fileSize: string;
}

export type AdmissionCycleEntryReason =
  | 'PRIMEIRA_ADMISSAO'
  | 'REINTERNAMENTO_APOS_LIBERTACAO'
  | 'NOVO_CRIME_NOVO_PROCESSO'
  | 'REVOGACAO_LIBERDADE_CONDICIONAL'
  | 'RECAPTURA_EVASAO'
  | 'RETORNO_PASSE_NO_PRAZO'
  | 'APRESENTACAO_VOLUNTARIA_PASSE'
  | 'CAPTURA_NAO_REGRESSO_PASSE'
  | 'TRANSFERENCIA_RECEPCAO';

export type JudicialRecidivismStatus =
  | 'NAO_APLICAVEL'
  | 'PRIMARIO'
  | 'REINCIDENCIA_DECLARADA_SENTENCA'
  | 'REINTERNAMENTO_OPERACIONAL_SEM_DECLARACAO';

export interface AdmissionCycle {
  cycleId: string;
  cycleNumber: number;
  entryReason: AdmissionCycleEntryReason;
  entryDate: string;
  exitDate?: string;
  exitReason?: ExitModality | 'TRANSFERENCIA_DESPACHO';
  exitDocumentNumber?: string;
  provinceId: ProvinceId;
  establishmentId: string;
  processNumbers: string[];
  linkedParoleProcessId?: string;
  judicialRecidivismDeclared?: boolean;
  judicialRecidivismSentenceRef?: string;
  notes?: string;
  status: 'ATIVO' | 'ENCERRADO' | 'SUSPENSO_PASSE' | 'INTERROMPIDO_EVASAO';
  registeredBy: string;
}

export type ExitLicenseType = 'ORDINARIA' | 'PROLONGADA' | 'EXTRAORDINARIA';

export type ExitLicenseWorkflowStatus =
  | 'AGUARDA_DESPACHO_DIRETOR'
  | 'ATIVA'
  | 'EM_ATRASO'
  | 'CONCLUIDA_NO_PRAZO'
  | 'CONCLUIDA_ATRASO_JUSTIFICADO'
  | 'APRESENTACAO_VOLUNTARIA'
  | 'CAPTURADO'
  | 'REVOGADA_EVASAO'
  | 'REJEITADA';

export type ExitLicenseUrgencyKinship = 'CONJUGE' | 'ASCENDENTE' | 'DESCENDENTE';

export interface ExitLicenseTechnicalOpinions {
  rehabPsychOpinion: string;
  rehabEvolutionRating: 'POSITIVA' | 'NEUTRA' | 'DESFAVORAVEL';
  rehabRiskLevel: 'BAIXO' | 'MEDIO' | 'ALTO';
  rehabSpecialistName: string;
  internalOrderOpinion: string;
  disciplinaryClearConfirmed: boolean;
  internalOrderOfficerName: string;
}

export interface ExitLicenseRequestData {
  licenseType: ExitLicenseType;
  detailedReason: string;
  urgencyKinship?: ExitLicenseUrgencyKinship;
  urgencyDocumentRef?: string;
  destProvinceId: ProvinceId;
  destMunicipality: string;
  destNeighborhood: string;
  destStreet: string;
  destPhone: string;
  hostFamilyName: string;
  hostFamilyRelationship: string;
  hostFamilyBi: string;
  exitDateTime: string;
  returnDueAt: string;
  durationHours: number;
  durationDays: number;
  technicalOpinions: ExitLicenseTechnicalOpinions;
  judicialDispatchNumber?: string;
  judicialAuthorityName?: string;
  judicialDispatchAttachmentRef?: string;
  policeReportingCondition?: string;
  prohibitedLocations?: string;
  underEscort: boolean;
  escortCommanderName?: string;
  escortAgents?: string;
  preventiveCreditDays?: number;
}

export interface ExitLicenseUsageRecord {
  passId: string;
  guideNumber: string;
  licenseType: ExitLicenseType;
  year: number;
  exitDateTime: string;
  returnDueAt: string;
  durationHours: number;
  durationDays: number;
  status: ExitLicenseWorkflowStatus;
  authorizedBy: string;
  destinationSummary: string;
  hostFamilyName: string;
  revokedAt?: string;
  revocationBanUntil?: string;
}

export interface ExtrapenalPassInfo {
  passId: string;
  guideNumber?: string;
  licenseType?: ExitLicenseType;
  workflowStatus?: ExitLicenseWorkflowStatus;
  documentNumber: string;
  authorizedBy: string;
  issuedAt: string;
  returnDueAt: string;
  destinationAddress?: string;
  reason?: string;
  originProvinceId: ProvinceId;
  originEstablishmentId: string;
  reservedCellId: string;
  status:
    | 'ATIVO'
    | 'ATRASADO_NAO_RETORNADO'
    | 'RETORNADO_NO_PRAZO'
    | 'RETORNADO_ATRASO_JUSTIFICADO'
    | 'APRESENTADO_VOLUNTARIO'
    | 'CAPTURADO'
    | 'REVOGADA_EVASAO';
  licenseData?: ExitLicenseRequestData;
  eligibilitySnapshot?: {
    percentServed: number;
    eligibilityDate: string;
    usedOrdinaryCount: number;
    usedProlongedDays: number;
    preventiveCreditDays: number;
  };
  requestedByUid?: string;
  requestedByName?: string;
  requestedAt?: string;
  directorApprovedAt?: string;
  directorApprovedBy?: string;
  rejectedAt?: string;
  rejectionReason?: string;
  closedAt?: string;
  closedOutcome?:
    | 'NO_PRAZO'
    | 'ATRASO_JUSTIFICADO'
    | 'APRESENTACAO_VOLUNTARIA'
    | 'CAPTURA';
  justificationReason?: string;
  justificationProofRef?: string;
  justifiedDelayApprovedByDirector?: string;
  overdueFlaggedAt?: string;
  overdueFlaggedBy?: string;
  revokedAt?: string;
  revokedToEscapeReleaseId?: string;
  revocationReason?: string;
}

// A Ficha Única do Recluso (FUR) Completa (Armazenada na província e estabelecimento)
export interface Inmate {
  inmateId: string;
  provinceId: ProvinceId;
  establishmentId: string;
  pavilionId: string;
  blockId: string;
  cellId: string;
  profile: InmateProfile;
  admission: InmateAdmission;
  legal: InmateLegal;
  health: InmateHealth;
  rehabilitation: InmateRehabilitation;
  disciplinary: InmateDisciplinary;
  incidents: InmateIncident[];
  postInstitutional: InmatePostInstitutional;
  documents: InmateDocument[];
  visitors?: InmateVisitor[];
  visits?: InmateVisit[];
  currentStatus: LegacyCustodyStatus;
  // Campos da Máquina de Estados Formal & 8 Melhorias (Fase 1)
  version?: number; // Controlo de concorrência otimista (obrigatório em transações Phase 2+)
  custodyState?: CustodyState; // Estado físico formal ortogonal ao jurídico
  consolidatedLegalStatus?: LegalStatus; // Consolidação automática dos N processos judiciais
  activeProcessesCount?: number; // Bloqueia soltura definitiva se > 0
  identityLockKey?: string; // Referência para /pnap_identity_locks/{lockKey}
  healthAlerts?: HealthAlertSummary; // Projeção operacional não-clínica
  pendingTransferId?: string; // Guia de transferência ativa em trânsito
  lastMovementAt?: string;
  updatedAt?: string;
  updatedBy?: string;
  // Ciclo de Vida vitalício & Restauração de Arquivos (1 Pessoa = 1 FUR)
  admissionCycles?: AdmissionCycle[];
  reentryCount?: number;
  lastExitModality?: ExitModality;
  lastExitDate?: string;
  lastExitDocumentNumber?: string;
  activePass?: ExtrapenalPassInfo;
  pendingExitLicense?: ExtrapenalPassInfo;
  exitLicenseHistory?: ExitLicenseUsageRecord[];
  activeExternalConductionId?: string;
  licenseRevocationBanUntil?: string;
  licenseRevocationBanReason?: string;
  postEscapeLicenseBlockedUntilCouncil?: boolean;
  lastLiquidation?: SentenceLiquidationRecalculation;
  lastRecaptureData?: RecaptureStructuredPayload;
  lastRecaptureDocuments?: RecaptureDocumentsBundle;
  judicialRecidivismStatus?: JudicialRecidivismStatus;
  deceasedConfirmedAt?: string;
  deceasedCertificateNumber?: string;
  isTerminalClosure?: boolean;
  // Rastreabilidade de reutilização de dados & identificação de massa de desenvolvimento
  fieldAuditTrail?: ProfileFieldAuditEntry[];
  biometricRef?: {
    status: 'DISPONIVEL_DEMO' | 'PENDENTE';
    templateHash?: string;
    capturedAt?: string;
  };
  isDemoSeed?: boolean;
}

export type ArchiveCategoryId =
  | 'ALL'
  | 'DETIDOS_SOLTOS'
  | 'CONDENADOS_SOLTOS'
  | 'FORAGIDOS'
  | 'HOSPITALIZADOS'
  | 'PASSE_EXTRAPENAL'
  | 'ATIVIDADE_PRODUTIVA'
  | 'ACTIVOS'
  | 'TRANSFERENCIA'
  | 'OBITOS';

export type MatchConfidenceLevel = 'EXATA' | 'PROVAVEL' | 'DUVIDOSA';

export interface ProfileFieldAuditEntry {
  auditId: string;
  fieldPath: string;
  fieldLabel: string;
  action: 'CONFIRMED' | 'UPDATED';
  previousValue?: string;
  newValue: string;
  origin: string;
  changedAt: string;
  changedByUid: string;
  changedByName: string;
}

export interface PrecheckCandidateMatch {
  inmateId: string;
  matricula: string;
  fullName: string;
  biNumber: string;
  fatherName?: string;
  motherName?: string;
  dateOfBirth?: string;
  provinceId: ProvinceId;
  establishmentId: string;
  photoUrl?: string;
  custodyState: CustodyState;
  consolidatedLegalStatus: LegalStatus;
  confidence: MatchConfidenceLevel;
  score: number;
  matchedReasons: string[];
}

// ÍNDICE NACIONAL DE RECLUSOS (nationalInmateIndex)
// Estrutura federada limpa, acessível transversalmente por Luanda para localizar reclusos de outras províncias
export interface NationalInmateIndexItem {
  inmateId: string;
  matricula: string;
  fullName: string;
  alias?: string;
  biNumber: string;
  provinceId: ProvinceId;
  provinceName: string;
  establishmentId: string;
  establishmentName: string;
  pavilionName: string;
  cellCode: string;
  processNumber?: string;
  legalStatus: Exclude<LegalStatus, 'EXTINTO'>;
  crimeCategory: string;
  penalCodeArticle: string;
  parentName: string; // Nome de Parente (Pai/Mãe)
  emergencyContactName: string;
  emergencyPhone: string;
  neighborhood: string; // Bairro
  photoUrl: string;
  lastUpdated: string;
  custodyStatus?: LegacyCustodyStatus;
  custodyState?: CustodyState;
  version?: number;
  visitorKeywords?: string;
  searchText?: string;
  lastExitModality?: ExitModality;
  passDueAt?: string;
  reentryCount?: number;
  activeProcessesCount?: number;
}

export type TransferStatus =
  | 'PENDENTE'
  | 'AUTORIZADO_CENTRAL'
  | 'AUTORIZADA'
  | 'GUIA_EMITIDA'
  | 'EM_TRANSITO'
  | 'CONCLUIDO'
  | 'REJEITADO';

export type TransferStage =
  | 'REQUESTED'
  | 'APPROVED'
  | 'MARCHING_ORDER_ISSUED'
  | 'DISPATCHED'
  | 'RECEIVED'
  | 'REJECTED'
  | 'CANCELLED';

export type TransferLegalReason =
  | 'ORDEM_SEGURANCA'
  | 'SOBRELOTACAO'
  | 'TRATAMENTO_REINSERCAO'
  | 'RAZOES_MEDICAS'
  | 'PEDIDO_RECLUSO'
  | 'ORDEM_JUDICIAL';

export type TransferDeterminingAuthority =
  | 'DIRETOR_GERAL'
  | 'DIRETOR_PROVINCIAL'
  | 'DIRETOR_ESTABELECIMENTO'
  | 'MAGISTRADO_JUDICIAL';

export interface TransferEscortPlan {
  escortLeaderRank?: string;
  escortLeaderName: string;
  escortLeaderBadge?: string;
  escortTeam: string;
  despActivated?: boolean;
  vehicleCount?: number;
  vehicleType?: string;
  vehiclePlate?: string;
  vehicleCapacity?: number;
  vehicleOrMode: string;
  armamentsAndSecurity?: string;
  handcuffsCount?: number;
  batonsCount?: number;
  commsEquipment?: string;
  k9UnitUsed?: boolean;
  plannedDepartureDate: string;
  plannedArrivalDate?: string;
  isUrgentTransfer?: boolean;
  urgencyJustification?: string;
  routeNotes?: string;
}

export interface TransferOriginCheckoutData {
  physicalDigitalProcessChecked: boolean;
  disciplinaryRecordChecked: boolean;
  medicalChartChecked: boolean;
  personalBelongings: string;
  inmateAccountBalanceAoa: number;
  financialTransferConfirmed: boolean;
}

export interface TransferBiographicBulletin {
  fullName: string;
  matricula: string;
  biNumber?: string;
  dateOfBirth?: string;
  fatherName?: string;
  motherName?: string;
  photoUrl?: string;
  processNumber?: string;
  legalStatus?: string;
}

export interface TransferRouteIncident {
  incidentId: string;
  date: string;
  type:
    | 'DESVIO_ROTA'
    | 'INCIDENTE_SEGURANCA'
    | 'EMERGENCIA_MEDICA'
    | 'ATRASO_ESCOLTA'
    | 'TENTATIVA_FUGA'
    | 'OUTRO';
  severity: 'BAIXA' | 'MEDIA' | 'ALTA' | 'CRITICA';
  location?: string;
  description: string;
  actionsTaken: string;
  reportedByUid: string;
  reportedByName: string;
  reportedByRole: string;
}

export interface TransferCheckInVerification {
  identityVerified: boolean;
  guiaMarchaChecked: boolean;
  belongingsChecked: boolean;
  individualProcessChecked?: boolean;
  accountBalanceVerified?: boolean;
  belongingsNotes?: string;
}

export interface TransferRecord {
  transferId: string;
  inmateId: string;
  inmateName: string;
  matricula: string;
  originProvinceId: ProvinceId;
  originEstablishmentId: string;
  destinationProvinceId: ProvinceId;
  destinationEstablishmentId: string;
  transferModality?: TransferModality;
  requestDate: string;
  status: TransferStatus;
  stage?: TransferStage;
  // A. Dados Administrativos e Fundamento Legal (Dec. Exec. 272/16)
  legalReason?: TransferLegalReason;
  determiningAuthority?: TransferDeterminingAuthority;
  dispatchReferenceNumber?: string;
  dispatchDocumentName?: string;
  dispatchDocumentUrl?: string;
  // Passo 1 & B. Plano de Transferência e Escolta (NEP Art. 47.º/50.º)
  requestedByUid?: string;
  requestedByName?: string;
  bulletinAttached?: boolean;
  bulletinSummary?: string;
  biographicBulletinSnapshot?: TransferBiographicBulletin;
  escortPlan?: TransferEscortPlan;
  // Passo 2: Aprovar / Homologar Transferência (Diretor)
  approvedAt?: string;
  approvedBy?: string;
  approvedByUid?: string;
  approvedByRole?: string;
  dispatchOrderNumber?: string;
  digitalSignatureHash?: string;
  rejectedAt?: string;
  rejectedBy?: string;
  rejectedReason?: string;
  // Passo 3 & C. Emitir Guia de Marcha + Controlo Penal e Espólio
  guiaMarchaNumber?: string;
  guiaMarchaIssuedAt?: string;
  guiaMarchaIssuedBy?: string;
  guiaMarchaIssuedByUid?: string;
  originCheckout?: TransferOriginCheckoutData;
  // Passo 4: Registar Saída Física (Portaria -> Em Trânsito)
  physicalExitAt?: string;
  physicalExitBy?: string;
  physicalExitByUid?: string;
  physicalExitGateNotes?: string;
  dispatchedAt?: string;
  dispatchedBy?: string;
  // Passo 5: Confirmar Receção (Check-in Destino)
  receivedAt?: string;
  receivedBy?: string;
  receivedByUid?: string;
  checkInVerification?: TransferCheckInVerification;
  targetPavilionId?: string;
  targetBlockId?: string;
  targetCellId?: string;
  // Passo 6: Ocorrências / Autos de Notícia de Percurso
  routeIncidents?: TransferRouteIncident[];
  justification: string;
  securityEscort: string;
  authorizedBy: string;
}

export interface AdmissionRecord {
  admissionId: string;
  inmateId: string;
  fullName: string;
  matricula: string;
  provinceId: ProvinceId;
  establishmentId: string;
  courtName: string;
  crime: string;
  timestamp: string;
  registeredBy: string;
  // Fluxo Estruturado de Internamentos (Lei n.º 8/08 & NEP Decreto Executivo n.º 272/16)
  livroEntradaNumber?: string;
  processoIndividualNumber?: string;
  boletimBiograficoNumber?: string;
  modelo4Number?: string;
  modelo4ANumber?: string;
  admissionModality?: AdmissionModality;
  warrantIssuerType?: WarrantIssuerType;
  disposalAuthority?: string;
  mandateNumber?: string;
  mandateIssueDate?: string;
  processNumber?: string;
  crimeFamily?: CrimeFamilyCode | string;
  legalStatusAtEntry?: Exclude<LegalStatus, 'EXTINTO'>;
  detentionCategory?: DetentionLegalCategory;
  penaltyQuarterDate?: string;
  penaltyHalfDate?: string;
  endOfSentenceDate?: string;
  inmateGender?: 'M' | 'F';
  inmateDateOfBirth?: string;
  inmateAgeAtEntry?: number;
  nationality?: string;
  isForeigner?: boolean;
  consularNotificationSent?: boolean;
  consularMissionName?: string;
  familyNotifiedBy?: 'RECLUSO' | 'DIRECAO';
  familyContactSummary?: string;
  integrityCheck?: AdmissionPhysicalIntegrityCheck;
  stage?: AdmissionWorkflowStage;
  stageHistory?: AdmissionStageHistoryEntry[];
  triageAllocation?: {
    pavilionId: string;
    pavilionName?: string;
    blockId: string;
    cellId: string;
    allocationType: 'DEFINITIVA' | 'PROVISORIA';
    physicalLocationLabel?: string;
    directorOverrideReason?: string;
    updatedAt?: string;
    updatedBy?: string;
  };
  intakeProperty?: AdmissionIntakeProperty;
  psychologyInterview?: AdmissionPsychologyInterview;
  rehabilitationIntake?: AdmissionRehabilitationIntake;
  medicalTriage72h?: AdmissionMedicalTriage72h;
  courtRequestTask?: AdmissionCourtRequestTask;
  observationConclusionAct?: AdmissionObservationAct;
  individualPlan?: AdmissionIndividualPlan;
  processPreparedByOperator?: boolean;
  processPreparedAt?: string;
  processPreparedByName?: string;
  homologation?: AdmissionProcessHomologation;
}

export type ExitModality =
  | 'CUMPRIMENTO_PENA'
  | 'LIBERDADE_CONDICIONAL'
  | 'LIBERDADE_PROVISORIA'
  | 'ABSOLVICAO'
  | 'INDULTO'
  | 'PAGAMENTO_MULTA'
  | 'EXPULSAO_JUDICIAL'
  | 'PASSE_EXTRAPENAL'
  | 'OBITO'
  | 'EVASAO'
  | 'TRANSFERENCIA';

export type ReleaseWorkflowStage =
  | 'SOLTURA_INSTRUIDA_AGUARDA_ASSINATURA'
  | 'LIBERTADO_MANTIDO_OUTRO_PROCESSO'
  | 'SOLTURA_HOMOLOGADA_CONCLUIDA'
  | 'EVASAO_REGISTADA_AGUARDA_HOMOLOGACAO'
  | 'EVASAO_HOMOLOGADA'
  | 'OBITO_ATESTADO_SAUDE_PENDENTE'
  | 'OBITO_ATESTADO_AGUARDA_OFICIOS'
  | 'OBITO_CONCLUIDO';

export type EscapeModality =
  | 'INTERIOR_ESTABELECIMENTO'
  | 'CONDUCAO_EXTERNA'
  | 'NAO_REGRESSO_LICENCA';

export type DeathApparentCause =
  | 'MORTE_NATURAL'
  | 'ACIDENTE'
  | 'SUICIDIO'
  | 'HOMICIDIO';

export interface ExitChecklistData {
  orderIssueDate?: string;
  issuingAuthorityOrgan?: string;
  magistrateName?: string;
  legalDiplomaRef?: string;
  excessPreventiveDetentionDeclared?: boolean;
  warrantSignedAndStamped?: boolean;
  warrantAttachmentRef?: string;
  smeHandoverUnit?: string;
  smeDeliveryOfficer?: string;
  effectiveExitDateTime?: string;
  portariaBiometricVerified?: boolean;
  portariaOfficerName?: string;
  propertyLiquidated?: boolean;
  propertyReturnTermSignedByInmate?: boolean;
  peculioBalanceAoa?: number;
  peculioClosedAndDelivered?: boolean;
  stateUniformAndBeddingReturned?: boolean;
  freedomCertificateNumber?: string;
  courtExecutionNoticeNumber?: string;
}

export interface EscapeIncidentData {
  escapeMode: EscapeModality;
  occurredAt: string;
  exactLocation: string;
  circumstancesAndMeans: string;
  dutyOfficersOrEscort: string;
  licenseToleranceExpiredConfirmed?: boolean;
  sentenceCountSuspendedAt: string;
  alertsDispatchedTo: string[];
  captureWarrantBulletinNumber: string;
  internalInquiryNumber: string;
  homologatedByDirectorName?: string;
  homologatedAt?: string;
  pgrPnNoticeRef?: string;
}

export interface DeathRecordData {
  apparentCause?: DeathApparentCause;
  deathDateTime?: string;
  deathLocationType?: 'ESTABELECIMENTO_PRISIONAL' | 'HOSPITAL_EXTERNO';
  deathLocationDetail?: string;
  attestingDoctorName?: string;
  attestingDoctorOrderNumber?: string;
  healthUnitName?: string;
  deathCertificateNumber?: string;
  deathCertificateAttached?: boolean;
  prolongedHospitalNaturalDeathConfirmed?: boolean;
  autopsyMandatoryRequired?: boolean;
  autopsyDispatchedRef?: string;
  medicalAttestedAt?: string;
  medicalAttestedByUid?: string;
  medicalAttestedByName?: string;
  familyNotifiedAt?: string;
  familyNotificationChannel?: string;
  bodyAndPropertyHandoverRef?: string;
  familyRecipientName?: string;
  familyRecipientBi?: string;
  familyRecipientSigned?: boolean;
  courtPgrNoticeRef?: string;
  civilRegistryNoticeRef?: string;
  provincialNationalNoticeRef?: string;
}

export interface ReleaseStageHistoryEntry {
  stage: ReleaseWorkflowStage;
  timestamp: string;
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
  detail?: string;
}

export interface ReleaseRecord {
  releaseId: string;
  inmateId: string;
  fullName: string;
  matricula: string;
  provinceId: ProvinceId;
  establishmentId: string;
  alvaraNumber: string;
  judgeName: string;
  releaseDate: string;
  reason: ExitModality;
  resultingStatus?:
    | 'LIBERTADO'
    | 'FALECIDO'
    | 'EVADIDO'
    | 'TRANSFERIDO'
    | 'EM_PASSE_EXTRAPENAL'
    | 'PENDENTE_ASSINATURA'
    | 'MANTIDO_OUTRO_PROCESSO';
  workflowStage?: ReleaseWorkflowStage;
  returnDueAt?: string;
  extinguishProcessId?: string;
  extinguishedProcessNumber?: string;
  nextActiveProcessNumber?: string;
  destinationProvinceId?: ProvinceId;
  destinationEstablishmentId?: string;
  notes?: string;
  registeredBy: string;
  registeredAt?: string;
  instructedByUid?: string;
  instructedByName?: string;
  instructedAt?: string;
  approvedByDirector?: string; // Melhoria 3: dupla verificação / 4-olhos
  validatedDirectorAt?: string;
  releaseGuideNumber?: string;
  exitChecklist?: ExitChecklistData;
  escapeData?: EscapeIncidentData;
  deathData?: DeathRecordData;
  licenseData?: ExitLicenseRequestData;
  stageHistory?: ReleaseStageHistoryEntry[];
}

export type PrecheckRecommendedFlow =
  | 'FIRST_ADMISSION'
  | 'REENTRY_AFTER_RELEASE'
  | 'REVOKE_PAROLE_OR_NEW_CRIME'
  | 'RECAPTURE_EVADED'
  | 'RETURN_FROM_EXTRAPENAL_PASS'
  | 'RETURN_FROM_HOSPITAL'
  | 'RETURN_FROM_PRODUCTIVE_ACTIVITY'
  | 'RETURN_FROM_DILIGENCE'
  | 'RECEIVE_PENDING_TRANSFER'
  | 'HUMAN_REVIEW_DOUBTFUL_MATCH'
  | 'ALREADY_ACTIVE_USE_TRANSFER_OR_ADD_PROCESS'
  | 'BLOCKED_TERMINAL_DECEASED';

export interface InmatePrecheckResult {
  found: boolean;
  recommendedFlow: PrecheckRecommendedFlow;
  allowOperationalReentry: boolean;
  blockedReason?: string;
  matchConfidence?: MatchConfidenceLevel;
  matchedReasons?: string[];
  requiresHumanValidation?: boolean;
  candidateMatches?: PrecheckCandidateMatch[];
  inmate?: Inmate;
  custodyState?: CustodyState;
  activeProcesses: JudicialProcess[];
  paroleSuspendedProcesses: JudicialProcess[];
  pendingTransfer?: TransferRecord | null;
  activePass?: ExtrapenalPassInfo | null;
}

export interface VisitorRecord {
  visitorId: string;
  fullName: string;
  biNumber: string;
  phone: string;
  relationship: string;
  inmateId: string;
  inmateName: string;
  provinceId: ProvinceId;
  establishmentId: string;
  lastVisitDate: string;
  status: 'AUTORIZADO' | 'SUSPENSO';
}

export interface VisitRecord {
  visitId: string;
  visitorId: string;
  visitorName: string;
  inmateId: string;
  inmateName: string;
  provinceId?: ProvinceId;
  establishmentId: string;
  date: string;
  timeSlot: string;
  inspectionPassed: boolean;
  dutyOfficer: string;
}

export interface AuditLogEvent {
  eventId: string;
  timestamp: string;
  userId: string;
  userName: string;
  userRole: UserRole;
  userScopeProvince: string;
  action: string;
  targetResource: string;
  details: string;
  ipAddress: string;
  jurisdictionStatus: 'AUTHORIZED' | 'CROSS_PROVINCE_QUERY' | 'BLOCKED_ATTEMPT';
  previousState?: string;
  newState?: string;
  expectedVersion?: number;
  resultingVersion?: number;
  // Invariante 4 — Campos estruturados de trilha de transição da FUR
  furId?: string;
  internamentoId?: string;
  epId?: string;
  fromStatus?: string;
  toStatus?: string;
  event?: string;
  actorUserId?: string;
  docRef?: string;
}

export interface PnapSystem {
  configuration: {
    country: string;
    lawFramework: string;
    dpaVersion: string; // "RDPA 2024 · 21 Províncias"
    systemState: 'ONLINE' | 'MAINTENANCE' | 'ALERT';
    maxCellCapacityAlertThreshold: number; // 90%
  };
  schemaVersions: {
    current: string;
    appliedAt: string;
  };
  deploymentStatus: {
    provincesOnline: number;
    totalProvinces: number;
    lastPing: string;
  };
}

// --- SPEC TÉCNICA: CONDUÇÕES EXTERNAS & ESCOLTAS (ANGOLA — FUR) ---

export type ExternalConductionType =
  | 'DILIGENCIA_JUDICIAL'
  | 'SAUDE_EXTERNA'
  | 'ATO_CIVIL_URGENTE'
  | 'TRABALHO_EXTERNO_CUSTODIA';

export type EscortRiskLevel = 'BAIXO' | 'MEDIO' | 'ALTO_DESP';

export type ExternalConductionStatus =
  | 'RASCUNHO'
  | 'AUTORIZADA'
  | 'EM_CONDUCAO'
  | 'INTERNADO_HOSPITAL'
  | 'CONCLUIDA'
  | 'EVADIDO_PERCURSO'
  | 'CANCELADA';

export type DailyConductionBadge =
  | 'RASCUNHO'
  | 'AGUARDANDO_SAIDA'
  | 'NA_RUA'
  | 'HOSPITALIZADO'
  | 'ATRASO_RETORNO'
  | 'CONCLUIDA'
  | 'EVADIDO_PERCURSO'
  | 'CANCELADA';

export interface ExternalConductionVehicle {
  matricula: string;
  tipo: string;
}

export interface ExternalConductionEquipment {
  armas: string;
  algemas: number;
  radios: string;
  coletes?: number;
  k9?: boolean;
  notas?: string;
}

export interface ExternalConductionFurSnapshot {
  inmateId: string;
  internamentoId: string;
  fullName: string;
  matricula: string;
  biNumber?: string;
  photoUrl?: string;
  cellId: string;
  pavilionId: string;
  blockId: string;
  legalStatus: LegalStatus;
  crimeCategory?: string;
}

export interface HospitalGuardShiftEntry {
  shiftId: string;
  turnoLabel: string;
  startedAt: string;
  agentesIds: string[];
  agentesNames: string[];
  recordedByUid: string;
  recordedByName: string;
  notes?: string;
}

export interface ExternalConductionIncompatibilityConflict {
  inmateAId: string;
  inmateAName: string;
  inmateBId: string;
  inmateBName: string;
  reason: 'COARGUIDOS' | 'INIMIGOS_DECLARADOS';
}

export interface ExternalConductionRecord {
  conducaoId: string;
  guideNumber?: string;
  furId: string; // FK FUR principal
  furIds: string[]; // Todas as FURs agrupadas na mesma condução/viatura
  fursSummary: ExternalConductionFurSnapshot[];
  internamentoId: string; // FK ciclo/admissão principal
  internamentoIds?: Record<string, string>;
  provinceId: ProvinceId;
  establishmentId: string;
  tipo: ExternalConductionType;
  urgencia: boolean; // true = dispensa SLA 24h (e em SAUDE_EXTERNA atestada dispensa guia prévia)
  medicalPostAttestedBy?: string;
  medicalPostAttestedAt?: string;
  destinoEntidade: string;
  documentoRequisitorioRef?: string;
  documentoRequisitorioFileUrl?: string;
  dataHoraSaidaPrevista: string;
  dataHoraRetornoPrevista: string;
  nivelRiscoEscolta: EscortRiskLevel;
  despAcionada?: boolean;
  chefeEscoltaId: string;
  chefeEscoltaName: string;
  agentesEscoltaIds: string[];
  agentesEscoltaNames: string[];
  viaturas: ExternalConductionVehicle[];
  armamentoEquipamento: ExternalConductionEquipment;
  separacaoViaturaConfirmada?: boolean;
  incompatibilityConflicts?: ExternalConductionIncompatibilityConflict[];
  escortAlerts?: string[];
  status: ExternalConductionStatus;
  createdAt: string;
  createdByUid: string;
  createdByName: string;
  authorizedAt?: string;
  authorizedByUid?: string;
  authorizedByName?: string;
  authorizedByRole?: UserRole;
  authorizationNotes?: string;
  departedAt?: string;
  departedByUid?: string;
  departedByName?: string;
  hospitalizedAt?: string;
  hospitalizedByUid?: string;
  hospitalizedByName?: string;
  hospitalUnitName?: string;
  hospitalAdmissionRef?: string;
  agentesGuardaHospitalIds?: string[];
  agentesGuardaHospitalNames?: string[];
  hospitalShiftHistory?: HospitalGuardShiftEntry[];
  returnedAt?: string;
  returnedByUid?: string;
  returnedByName?: string;
  resultadoDiligencia?: string;
  judicialSituationChanged?: boolean;
  personalSearchOnReturnConfirmed?: boolean;
  returnNotes?: string;
  escapeRegisteredAt?: string;
  escapeEscapedFurIds?: string[];
  escapeInquiryNumber?: string;
  escapeWarrantNumbers?: string[];
  escapeReleaseIds?: string[];
  escapeCircumstances?: string;
  cancelledAt?: string;
  cancelledByUid?: string;
  cancelledByName?: string;
  cancellationReason?: string;
  updatedAt: string;
  version: number;
}
