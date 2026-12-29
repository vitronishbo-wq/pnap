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

export type ScopeInheritanceMode = 'INHERIT_NEW_CHILDREN' | 'EXPLICIT_ONLY';

export type HierarchyScopeLevel =
  | 'AVO_NACIONAL'
  | 'PAI_PROVINCIA'
  | 'FILHO_ESTABELECIMENTO'
  | 'NETO_PAVILHAO'
  | 'BISNETO_BLOCO'
  | 'TRINETO_CELA';

export interface UserAssignment {
  role: UserRole;
  assignedProvinceId: string; // ex: 'luanda' ou 'all' (Avô / Pai)
  assignedEstablishmentId?: string; // ex: 'comarca-viana' (Filho)
  assignedPavilionIds?: string[]; // ex: ['pav-1'] (Neto)
  assignedBlockIds?: string[]; // ex: ['blk-a'] (Bisneto)
  assignedCellIds?: string[]; // ex: ['cell-101'] (Trineto)
  scopeInheritanceMode?: ScopeInheritanceMode;
  permissions: string[];
}

export interface UserPinStatus {
  hasPinConfigured: boolean;
  pinLength?: number;
  pinUpdatedAt?: string;
  lockedUntil?: string;
  failedAttempts?: number;
}

export interface UserSecurityRecord {
  pinHash: string;
  pinSalt: string;
  pinLength: number;
  pinUpdatedAt: string;
  failedAttempts: number;
  lockedUntil?: string;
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
  pinStatus?: UserPinStatus;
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
  // Inspeções Sanitárias da Unidade (Art. 57.º/2 Lei n.º 8/08)
  sanitaryInspections?: SanitaryInspectionRecord[];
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
  | 'DETIDO'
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
  lockKey: string; // ex: bi-..., mat-..., doc-<TIPO>-...
  inmateId: string;
  matricula: string;
  normalizedMatricula?: string;
  normalizedBiNumber: string;
  idDocumentType?: IdDocumentType;
  normalizedDocumentNumber?: string;
  migratedToLockKey?: string;
  fullNameNormalized: string;
  activeCustodyState: CustodyState;
  lastUpdated: string;
}

export type OperationIdempotencyType =
  | 'ADMIT_INMATE'
  | 'JUVENILE_REFERRAL'
  | 'RETURN_ORIGIN'
  | 'RESOLVE_PENDENCY';

export interface OperationIdempotencyLock {
  lockKey: string; // ex: op-<sha256>
  recordKind: 'OPERATION_LOCK';
  operationType: OperationIdempotencyType;
  uid: string;
  opHash: string;
  payloadHash?: string;
  targetId?: string;
  provinceId: ProvinceId;
  establishmentId: string;
  admissionId: string;
  inmateId?: string;
  referralId?: string;
  processNumber?: string;
  createdAt: string;
}

export type OfflineSyncStatus = 'PENDING_SYNC' | 'SYNCED' | 'SYNC_FAILED';

export type OfflineSyncFailureKind = 'TRANSIENT' | 'DEFINITIVE' | 'AUTH_PAUSED';

export interface OfflineSerializedMutationPayload {
  kind: 'ADMIT_INMATE' | 'RETURN_ORIGIN' | 'JUVENILE_REFERRAL' | 'RESOLVE_PENDENCY';
  endpointContext?: {
    admissionId?: string;
    pendencyId?: string;
  };
  body: Record<string, unknown>;
}

export interface OfflineOperationSyncRecord {
  operationId: string;
  operationType: OperationIdempotencyType | 'STAGE_ACTION';
  uid: string;
  syncStatus: OfflineSyncStatus;
  failureKind?: OfflineSyncFailureKind;
  targetId?: string;
  admissionId?: string;
  inmateId?: string;
  pendencyId?: string;
  payloadHash?: string;
  summaryLabel?: string;
  requestPayload?: OfflineSerializedMutationPayload;
  httpStatus?: number;
  errorCode?: string;
  lastError?: string;
  nextRetryAt?: string;
  lastAttemptAt?: string;
  createdAt: string;
  updatedAt: string;
  syncedAt?: string;
  attempts: number;
}

export type OfflineQueueMigrationState = 'IDLE' | 'MIGRATED' | 'BLOCKED';

export interface OfflineQueueMigrationStatus {
  uid: string;
  state: OfflineQueueMigrationState;
  code?: string;
  message?: string;
  legacyKey?: string;
  legacyItemCount?: number;
  recoverySteps?: string[];
  blockedOperationIds?: string[];
  updatedAt: string;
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

export type ProcessRole = 'PRINCIPAL' | 'CONEXO' | 'A_ORDEM';

export type MedidaCoacaoType =
  | 'PRISAO_PREVENTIVA'
  | 'PRISAO_DOMICILIARIA'
  | 'TERMO_IDENTIDADE_RESIDENCIA'
  | 'CAUCAO'
  | 'EXECUCAO_PENA';

export type PreventiveSuspensionReason =
  | 'INTERNAMENTO_HOSPITALAR'
  | 'PERICIA_MEDICO_LEGAL'
  | 'EVASAO'
  | 'CARTA_ROGATORIA_DILIGENCIA_EXTERIOR'
  | 'INCIDENTE_SUSPENSIVO_JUDICIAL';

export interface PreventiveSuspensionInterval {
  startDate: string; // YYYY-MM-DD
  endDate?: string; // YYYY-MM-DD (ausente se suspensão ainda em curso)
  reason: PreventiveSuspensionReason;
  fundamentoLegal?: string;
  documentRef?: string;
}

export type LcInstructionState =
  | 'NAO_APLICAVEL'
  | 'PENDENTE_INSTRUCAO'
  | 'EM_INSTRUCAO_REABILITACAO'
  | 'PARECER_EMITIDO'
  | 'ENVIADO_TEP'
  | 'CONCEDIDA'
  | 'NEGADA'
  | 'REVOGADA'
  | 'VEDADA_ART_63';

export interface PreventiveDeadlineEvaluation {
  processId: string;
  processNumber: string;
  phaseStatus: ProcessPhaseStatus;
  targetMilestone: ProcessMilestoneTarget;
  initialDetentionDate: string;
  effectiveAnchorDate: string;
  detencaoPreviaEDomiciliariaDias: number;
  especialComplexidade: boolean;
  especialComplexidadeAllowed: boolean;
  acrescimo4Meses: boolean;
  acrescimo4MesesAllowed: boolean;
  baseMesesLimite: number;
  mesesLimite: number;
  diasFuga: number;
  diasSuspensaoLegal: number;
  dataVencimentoPp: string;
  daysRemaining: number;
  alertLevel: PreventiveSlaAlertLevel;
  pausedForEscape: boolean;
  suspendedLegalNow: boolean;
  suspendedLegalReason?: string;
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
  diasDomiciliaria: number;
  diasFuga: number;
  effectiveServedDays: number;
  sixMonthFloorDays: number;
  dataTermoPena: string;
  dataLicenca14: string | null;
  eligibleLicense14Today: boolean;
  dataLc12: string | null;
  dataLc23: string | null;
  dataLc56Individual: string | null;
  marcoLcAplicavel: '1/2' | '2/3' | '5/6' | 'VEDADA_ART_63' | 'NAO_APLICA';
  dataLc: string | null;
  eligibleLcToday: boolean;
  inLcPrepWindow: boolean;
  lcPrepWindowDays: number;
  daysToLc: number | null;
  consentimentoReclusoExigido: boolean;
  consentimentoReclusoRegistado: boolean;
  decisaoJudicialLcEstado: 'PENDENTE' | 'CONCEDIDA' | 'NEGADA' | 'REVOGADA';
  revokedParoleRemainingDays?: number;
  lcRuleApplied:
    | 'VEDADA_ART_63'
    | 'GRAVE_2_3'
    | 'FIVE_SIXTHS_GT_6Y'
    | 'NORMAL_MAX_HALF_6M'
    | 'PENA_ATE_6M_NAO_APLICA';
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
  sumExceeds6Years: boolean;
  uniqueDetractionDays: number;
  totalEscapeDays: number;
  totalPardonDays: number;
  fiveSixthsCapDate: string | null;
  fiveSixthsCapReached: boolean;
  combinedEndDate: string | null;
  hasInadmissibleLcCrime: boolean;
  hasActiveLcRevocation?: boolean;
  totalRevokedParoleDaysOut?: number;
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
      | 'AGUARDA_TRANSITO'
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
  awaitingTransitOrGuide: boolean;
  mustGenerateExcessPpOficio: boolean;
  excessPpBlocked: boolean;
  needsDirectorRedAlert: boolean;
}

/**
 * Melhoria 2 & 3: Processo Judicial Individual (1 recluso pode ter N processos simultâneos).
 * A soltura definitiva é bloqueada se existir qualquer processo com isActive === true.
 */
export interface JudicialDecisionHistoryEntry {
  id: string;
  kind:
    | 'REGISTO_INICIAL'
    | 'DESPACHO_FASE'
    | 'DECISAO_FASE'
    | 'ACRESCIMO_4M'
    | 'SUSPENSAO_PP'
    | 'SENTENCA_1A'
    | 'TRANSITO'
    | 'MANDADO'
    | 'RECURSO'
    | 'INDULTO_PERDAO'
    | 'LC_DECISAO'
    | 'REVOGACAO_LC'
    | 'AJUSTE_LIQUIDACAO'
    | 'EXTINCAO';
  referenceDoc: string;
  courtOrAuthority: string;
  reason: string;
  date: string;
  recordedAt: string;
  recordedByUid: string;
  recordedByName: string;
  previousState?: string;
  newState?: string;
}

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
  processRole?: ProcessRole;
  medidaCoacao?: MedidaCoacaoType;
  processPhaseStatus?: ProcessPhaseStatus;
  situacaoJuridica?: LegalStatus;
  faseProcessual?: ProcessPhaseStatus;
  initialDetentionDate?: string; // data_detencao_inicial (YYYY-MM-DD)
  especialComplexidade?: boolean;
  maxAbstractPenaltyYears?: number;
  complexityDispatchRef?: string;
  acrescimo4Meses?: boolean; // Art. 283.º n.º 3 CPPA
  acrescimo4MesesDispatchRef?: string;
  suspensaoPreventivaIntervals?: PreventiveSuspensionInterval[];
  diasSuspensaoPreventiva?: number;
  maintenanceDispatchRef?: string;
  excessJudgeDecisionRef?: string;
  excessOficioHistory?: Array<{ issuedAt: string; reference: string; issuedBy: string }>;
  crimeInadmissivelLc?: boolean; // Art. 63 CP
  crimeGraveTwoThirds?: boolean; // Art. 59.4 CP
  jaBeneficiouLcAntes?: boolean; // Art. 59/60 CP (afasta 1/2 e exige 5/6 > 6a)
  reincidente?: boolean;
  consentimentoReclusoLc?: boolean;
  consentimentoReclusoRef?: string;
  consentimentoReclusoAt?: string;
  estadoLc?: LcInstructionState;
  decisaoJudicialLc?: {
    estado: 'PENDENTE' | 'CONCEDIDA' | 'NEGADA' | 'REVOGADA';
    tribunal?: string;
    despachoRef?: string;
    dataDecisao?: string;
    observacoes?: string;
  };
  transitoEmJulgado?: {
    transitado: boolean;
    transitDate?: string;
    hasPendingAppeal?: boolean;
    appealRef?: string;
    appealFiledAt?: string;
    guiaExecucaoRef?: string;
  };
  execucaoPena?: {
    startDate?: string;
    penaAnos: number;
    penaMeses: number;
    penaDias?: number;
    diasDetracao: number;
    diasDomiciliaria?: number;
    diasFuga: number;
    diasPerdao: number;
    dataTermoPena?: string;
    revokedParoleRemainingDays?: number;
  };
  liberdadeCondicional?: {
    marcoAplicavel?: '1/2' | '2/3' | '5/6' | 'VEDADA_ART_63' | 'NAO_APLICA';
    data12?: string;
    data23?: string;
    data56?: string;
    consentimentoRecluso?: boolean;
    consentimentoRef?: string;
    estadoInstrucao: LcInstructionState;
    decisaoJudicialEstado?: 'PENDENTE' | 'CONCEDIDA' | 'NEGADA' | 'REVOGADA';
    decisaoJudicialRef?: string;
  };
  regime?: LegacyPrisonRegime;
  sentenceAcordaoNumber?: string;
  sentenceDate?: string;
  transitDate?: string;
  hasPendingAppeal?: boolean;
  guiaExecucaoRef?: string;
  detentionTitleRef?: string;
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
  fiveSixthsDate?: string;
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
  revokedParoleRemainingDays?: number;
  judicialRecidivismDeclared?: boolean;
  decisionsHistory?: JudicialDecisionHistoryEntry[];
  cycleId?: string;
  version?: number;
  lastOperationId?: string;
  processedOperationIds?: string[];
  updatedAt: string;
  updatedBy: string;
}

export type JudicialCommunicationType =
  | 'OFICIO_EXCESSO_PP'
  | 'OFICIO_REEXAME_PRAZO'
  | 'OFICIO_INSTRUCAO_LC_TEP'
  | 'OFICIO_PEDIDO_ORDEM_SOLTURA'
  | 'REMESSA_RECURSO'
  | 'COMUNICACAO_TRANSITO_GUIA'
  | 'MANDADO_CAPTURA_SOLTURA';

export type JudicialCommunicationStatus = 'EMITIDO' | 'PROTOCOLADO' | 'RECEBIDO_TRIBUNAL';

export interface JudicialCommunicationRecord {
  id: string;
  protocolNumber: string;
  furId: string;
  matricula: string;
  inmateName: string;
  processId: string;
  processNumber: string;
  provinceId: ProvinceId;
  establishmentId: string;
  documentType: JudicialCommunicationType;
  recipientEntity: string; // Tribunal / PGR / SIC / TEP
  issuingEntity: string; // Estabelecimento Prisional / Comando Provincial
  issuedAt: string;
  sentAt?: string;
  receiptConfirmedAt?: string;
  receiptProofRef?: string;
  status: JudicialCommunicationStatus;
  summary: string;
  legalBasis?: string;
  responsibleUid: string;
  responsibleName: string;
  version: number;
  lastOperationId?: string;
  processedOperationIds?: string[];
  updatedAt: string;
}

export interface PenalControlWorkspaceKpis {
  preventivosAtivos: number;
  preventivosEmAlerta: number;
  prazosCriticosExcesso: number;
  elegiveisLc: number;
  aguardandoGuiaTransito: number;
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

export type ConfidentialityAckStatus = 'CONFIRMADO' | 'PENDENTE';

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
  confidentialityAckStatus?: ConfidentialityAckStatus;
  lastTriagedAt?: string;
  gestanteMes?: number;
  restricaoCela?: string;
  hospitalExternoAtivo?: boolean;
  /**
   * Projeção estritamente não-clínica da aptidão física/mental para trabalho prisional (Art. 57.º/1/c & 60.º).
   * Expõe apenas conclusão, restrições funcionais sanitizadas e datas — nunca diagnósticos/medicação.
   */
  workFitness?: WorkFitnessProjection;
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
  recordKind?: 'CLINICAL_EVALUATION' | 'WORK_FITNESS' | 'PRIORITY_FOLLOWUP';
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
  workFitnessData?: WorkFitnessEvaluationRecord;
  priorityFollowUpData?: PriorityClinicalFollowUp;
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

export type AdministrativeFieldStatus =
  | 'PREENCHIDO'
  | 'NAO_DECLARADO'
  | 'DESCONHECIDO'
  | 'SEM_MORADA_FIXA'
  | 'SEM_CONTACTO';

export type AgeVerificationStatus =
  | 'CONFIRMADA'
  | 'PRESUMIDA_DOCUMENTADA'
  | 'DESCONHECIDA';

export interface InmateProfile {
  inmateId: string;
  matricula: string; // ex: LA-2024-0012
  biNumber: string;   // Bilhete de Identidade ou número de documento principal
  idDocumentType?: IdDocumentType;
  idDocumentNumber?: string;
  idDocumentValidity?: string; // YYYY-MM-DD (quando aplicável)
  noDocumentReason?: string;
  provisionalVerificationMethod?: string;
  fullName: string;
  alias?: string;     // Alcunha principal
  otherKnownNames?: string[]; // Alcunhas e outros nomes conhecidos
  dateOfBirth: string;
  ageYearsAtEntry?: number;
  ageVerificationStatus?: AgeVerificationStatus;
  ageEvidenceNote?: string;
  menor18?: boolean;
  gender: 'M' | 'F';
  nationality?: string;
  maritalStatus?: MaritalStatus;
  profession?: string;
  educationLevel?: EducationLevelCode;
  fatherName: string;
  motherName: string;
  filiationStatus?: Extract<AdministrativeFieldStatus, 'PREENCHIDO' | 'NAO_DECLARADO' | 'DESCONHECIDO'>;
  emergencyContact: {
    name: string;
    relationship: string; // Parente (ex: Mãe, Irmão, Esposa)
    phone: string;
  };
  contactStatus?: Extract<AdministrativeFieldStatus, 'PREENCHIDO' | 'NAO_DECLARADO' | 'DESCONHECIDO' | 'SEM_CONTACTO'>;
  contactUnavailableReason?: string;
  secondaryEmergencyContact?: {
    name: string;
    relationship: string;
    phone: string;
  };
  neighborhood: string; // Bairro de residência
  residenceStatus?: Extract<AdministrativeFieldStatus, 'PREENCHIDO' | 'NAO_DECLARADO' | 'DESCONHECIDO' | 'SEM_MORADA_FIXA'>;
  residenceUnavailableReason?: string;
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
  | 'APRESENTACAO_VOLUNTARIA_COM_ORDEM'
  | 'APRESENTACAO_VOLUNTARIA_ESPONTANEA'
  | 'APRESENTACAO_VOLUNTARIA' // legado retrocompatível
  | 'TRANSFERENCIA'
  | 'EM_TRANSITO'
  | 'CAPTURA_FLAGRANTE_DELITO'
  | 'CAPTURA_EVADIDO'
  | 'CAPTURA_FLAGRANTE_EVADIDO'; // legado retrocompatível

export type LegitimatingTitleStatus =
  | 'VALIDO'
  | 'PENDENTE_ESCLARECIMENTO'
  | 'IRREGULAR_EM_REVISAO';

export type PenalClassificationStatus =
  | 'CLASSIFICADA_CPA'
  | 'PENDENTE_DE_DOCUMENTACAO';

export type PhysicalIntegrityStatus =
  | 'SEM_FERIMENTOS_VISIVEIS'
  | 'COM_FERIMENTOS'
  | 'NAO_AVALIADO';

export type PhysicalIntegrityLegacyDisplayStatus =
  | PhysicalIntegrityStatus
  | 'LEGADO_SEM_TRI_ESTADO';

export type WarrantEndorsementStatus =
  | 'AVERBADO'
  | 'PENDENTE'
  | 'NAO_APLICAVEL';

export type PhysicalPlacementStatus =
  | 'PROVISORIA_TRIAGEM'
  | 'PROVISORIA_SEM_CELA'
  | 'DEFINITIVA';

export type AdmissionPendencyCategory =
  | 'IDENTIFICACAO'
  | 'IDADE_APURAMENTO'
  | 'DOCUMENTACAO_PENAL'
  | 'TITULO_LEGITIMADOR'
  | 'INTEGRIDADE_AVALIACAO'
  | 'TRIAGEM_CLINICA'
  | 'SIGILO_CLINICO'
  | 'ADMINISTRATIVO_FILIACAO'
  | 'ADMINISTRATIVO_MORADA'
  | 'ADMINISTRATIVO_CONTACTO'
  | 'ALOCACAO_DEFINITIVA'
  | 'AVERBAMENTO_MANDADO';

export type AdmissionPendencyStatus = 'ABERTA' | 'EM_REVISAO' | 'RESOLVIDA';

export interface AdmissionPendencyItem {
  pendencyId: string;
  category: AdmissionPendencyCategory;
  status: AdmissionPendencyStatus;
  title: string;
  description: string;
  blockingHomologation?: boolean;
  legalRef?: string;
  openedAt: string;
  openedByUid: string;
  openedByName: string;
  openedByRole: UserRole;
  resolvedAt?: string;
  resolvedByUid?: string;
  resolvedByName?: string;
  resolvedByRole?: UserRole;
  resolutionNote?: string;
  operationId?: string;
  payloadHash?: string;
}

export type UrgentCommunicationTrigger =
  | 'COM_FERIMENTOS'
  | 'MENOR_16'
  | 'TITULO_IRREGULAR'
  | 'TIPIFICACAO_PENDENTE';

export interface UrgentCommunicationRecord {
  communicationId: string;
  trigger: UrgentCommunicationTrigger;
  modality?: AdmissionModality;
  recipientRole: string;
  recipientEntity: string;
  protocolNumber: string;
  summary: string;
  sentAt: string;
  sentByUid: string;
  sentByName: string;
  sentByRole: UserRole;
  status: 'REGISTADA' | 'ENVIADA' | 'CONFIRMADA';
}

export interface JuvenileJurisdictionalReferralRecord {
  referralId: string;
  fullName: string;
  ageYears?: number;
  ageVerificationStatus: AgeVerificationStatus;
  provinceId: ProvinceId;
  establishmentId: string;
  admissionModality: AdmissionModality;
  legalBasisSummary: string;
  originEntity?: string;
  escortingOfficerName?: string;
  recipientCourtOrOrgan: string;
  protocolNumber: string;
  referredAt: string;
  referredByUid: string;
  referredByName: string;
  urgentCommunications: UrgentCommunicationRecord[];
  status: 'ENCAMINHAMENTO_JURISDICIONAL_REGISTADO';
  operationId?: string;
}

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
  integrityStatus?: PhysicalIntegrityStatus;
  hasVisibleInjuries?: boolean; // derivado/retrocompatível — nunca usar ausência de integrityStatus como SEM_FERIMENTOS_VISIVEIS
  integrityNotes?: string;
  injuryNotes?: string;
  medicalOriginCertificateNumber?: string;
  medicalOriginCertificateAttached?: boolean;
  acuteHealthFlag?: boolean;
  returnedToOrigin?: boolean;
  directorReturnOrderRef?: string;
  returnReason?: string;
  escortingOfficerName?: string;
  escortingOfficerRank?: string;
  escortingOfficerOrgan?: string;
  originEntity?: string;
  portariaDocumentType?: string;
  portariaDocumentNumber?: string;
  warrantEndorsementStatus?: WarrantEndorsementStatus;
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

export type RehabilitationCrimeFamilyBucket =
  | 'PESSOAS'
  | 'PROPRIEDADE'
  | 'ORDEM_TRANQUILIDADE';

export interface AdmissionRehabilitationIntake {
  familyEnvironment: string;
  effectiveEducation: string;
  leituraEscrita?: 'DOMINA' | 'ELEMENTAR' | 'ANALFABETO';
  profissaoAnterior?: string;
  workAptitude: string;
  aptidoes?: string[];
  contactosFamiliares?: string;
  necessidadesEscolares?: string;
  necessidadesLaborais?: string;
  familiaDelitiva?: RehabilitationCrimeFamilyBucket;
  blocoRecomendado?: 'BLOCO_A' | 'BLOCO_B' | 'BLOCO_C';
  socioEconomicStatus: string;
  internalConflictsOrCoDefendants?: string;
  observationPavilion30DaysConfirmed: boolean;
  observationStartedAt?: string;
  observationEndDate: string;
  recommendedDefinitiveBlock: DefinitiveBlockCode;
  isPrimaryOffender?: boolean;
  isPregnant8thMonth?: boolean;
  hasChildUnder3Years?: boolean;
  mandatorySeparationsApplied: string[];
  recordedAt: string;
  recordedByUid: string;
  recordedByName: string;
  version?: number;
  lastOperationId?: string;
}

export interface CourtInsistenceEscalation {
  enviadoDiretorProvincial: boolean;
  diretorProvincialRef?: string;
  enviadoDelegadoMinint: boolean;
  delegadoMinintRef?: string;
  copiaDiretorGeral: boolean;
  copiaDiretorGeralRef?: string;
  comunicadaEm: string;
  comunicadaPorUid: string;
  comunicadaPorNome: string;
  observacoes?: string;
}

export interface AdmissionCourtRequestTask {
  status: 'PENDENTE' | 'ENVIADO' | 'REITERADO_15D' | 'RESPONDIDO';
  dueAt15Days: string;
  dueAt30Days: string;
  oficioNumber?: string;
  sentAt?: string;
  reiterationAt?: string;
  insistenciaComunicacao?: CourtInsistenceEscalation;
  courtResponseReceivedAt?: string;
  courtConfirmationNotes?: string;
  handledByName?: string;
  version?: number;
  lastOperationId?: string;
}

export interface ObservationExtensionRequest {
  estado: 'PENDENTE_AUTORIZACAO_SP' | 'AUTORIZADA' | 'REJEITADA';
  diasAdicionais: number;
  motivo: string;
  novoPrazoAt: string;
  propostoEm: string;
  propostoPorUid: string;
  propostoPorNome: string;
  propostaDocRef?: string;
  autorizadoEm?: string;
  autorizadoPorUid?: string;
  autorizadoPorNome?: string;
  despachoSpRef?: string;
  decisaoNotas?: string;
}

export interface AdmissionObservationAct {
  status: 'PENDENTE' | 'PRORROGADA' | 'CONCLUIDA';
  startedAtReception?: string;
  dueAt30Days: string;
  effectiveDueAt?: string;
  prorrogacao?: ObservationExtensionRequest;
  actNumber?: string;
  interviewDate?: string;
  summaryNotes?: string;
  signedByDirector?: boolean;
  signedBySpecialists?: boolean;
  signedByInmate?: boolean;
  sentToProvincialDirectorate?: boolean;
  provincialDispatchRef?: string;
  provincialSentAt?: string;
  completedAt?: string;
  completedByUid?: string;
  completedByName?: string;
  version?: number;
  lastOperationId?: string;
}

export type IndividualPlanKind = 'PIR' | 'PIA';
export type IndividualPlanLifecycleState =
  | 'PENDENTE'
  | 'RASCUNHO'
  | 'ATIVO'
  | 'REVISAO'
  | 'CONCLUIDO';

export interface AdmissionIndividualPlan {
  planId?: string;
  planKind?: IndividualPlanKind;
  planType: 'REABILITACAO_CONDENADO' | 'ACOMPANHAMENTO_DETIDO';
  status: IndividualPlanLifecycleState;
  planNumber: string;
  recommendedRegime: LegacyPrisonRegime;
  workshopOrWork: string;
  mandatorySchoolingRequired: boolean;
  schoolingGradeOrCourse: string;
  trainingActivities: string;
  leisureOccupation: string;
  necessidadesEspeciais?: string;
  medidasFlexibilidade?: string;
  inmateSignedOrFingerprint: boolean;
  responsaveisTecnicos?: string[];
  datasRevisao?: string[];
  nextReviewDate?: string;
  version?: number;
  createdAt: string;
  createdByUid: string;
  createdByName: string;
  createdByRole: UserRole;
  updatedAt?: string;
  lastOperationId?: string;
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
  physicalPlacementStatus?: PhysicalPlacementStatus;
  provisionalLocationLabel?: string;
  provisionalReason?: string;
  pendingDefinitiveCell?: boolean;
  physicalLocationLabel?: string;
  titleValidationStatus?: LegitimatingTitleStatus;
  penalClassificationStatus?: PenalClassificationStatus;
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
  penalClassificationStatus?: PenalClassificationStatus;
  titleValidationStatus?: LegitimatingTitleStatus;
  titleValidationNotes?: string;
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
  activePlanId?: string;
  activePlanKind?: IndividualPlanKind;
  activePlanStatus?: IndividualPlanLifecycleState;
  activePlanVersion?: number;
  lastOpinionId?: string;
  lastOpinionState?: 'PENDENTE' | 'FAVORAVEL' | 'NEUTRO' | 'DESFAVORAVEL';
  lastOpinionDate?: string;
  recommendedBlockTechnical?: 'BLOCO_A' | 'BLOCO_B' | 'BLOCO_C';
  totalPeculioKz?: number;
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
  privacaoSaidaUntil?: string;
  privacaoAtividadesUntil?: string;
  activeDisciplinaryCaseIds?: string[];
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

export type VisitStatus = 'NO_INTERIOR' | 'CONCLUIDA' | 'CANCELADA';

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
  status?: VisitStatus;
  enteredAt?: string;
  entryRecordedBy?: string;
  exitAt?: string;
  exitRecordedBy?: string;
  exitRecordedByName?: string;
  exitOperationId?: string;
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
  physicalPlacementStatus?: PhysicalPlacementStatus; // 3.ª dimensão ortogonal: colocação física (provisória triagem / sem cela / definitiva)
  consolidatedLegalStatus?: LegalStatus; // Consolidação automática dos N processos judiciais
  activeProcessesCount?: number; // Bloqueia soltura definitiva se > 0
  identityLockKey?: string; // Referência para /pnap_identity_locks/{lockKey}
  alternativeDocLockKey?: string; // Referência secundária para documento alternativo (/pnap_identity_locks/{docLockKey})
  healthAlerts?: HealthAlertSummary; // Projeção operacional não-clínica
  pendingTransferId?: string; // Guia de transferência ativa em trânsito
  pendingDocumentations?: AdmissionPendencyItem[]; // Pendências operacionais/jurídicas/clínicas embutidas na FUR
  urgentCommunications?: UrgentCommunicationRecord[]; // Registo auditado de comunicações urgentes na admissão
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
  pavilionId?: string;
  pavilionName: string;
  blockId?: string;
  cellId?: string;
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
  idDocumentType?: IdDocumentType;
  idDocumentNumber?: string;
  ageVerificationStatus?: AgeVerificationStatus;
  menor18?: boolean;
  physicalPlacementStatus?: PhysicalPlacementStatus;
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
  titleValidationStatus?: LegitimatingTitleStatus;
  penalClassificationStatus?: PenalClassificationStatus;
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
  idDocumentType?: IdDocumentType;
  idDocumentNumber?: string;
  biNumber?: string;
  inmateDateOfBirth?: string;
  inmateAgeAtEntry?: number;
  ageVerificationStatus?: AgeVerificationStatus;
  menor18?: boolean;
  nationality?: string;
  isForeigner?: boolean;
  consularNotificationSent?: boolean;
  consularMissionName?: string;
  familyNotifiedBy?: 'RECLUSO' | 'DIRECAO';
  familyContactSummary?: string;
  integrityCheck?: AdmissionPhysicalIntegrityCheck;
  stage?: AdmissionWorkflowStage;
  stageHistory?: AdmissionStageHistoryEntry[];
  physicalPlacementStatus?: PhysicalPlacementStatus;
  triageAllocation?: {
    pavilionId: string;
    pavilionName?: string;
    blockId: string;
    cellId: string;
    allocationType: 'DEFINITIVA' | 'PROVISORIA';
    physicalPlacementStatus?: PhysicalPlacementStatus;
    pendingDefinitiveCell?: boolean;
    physicalLocationLabel?: string;
    directorOverrideReason?: string;
    updatedAt?: string;
    updatedBy?: string;
  };
  intakeProperty?: AdmissionIntakeProperty;
  psychologyInterview?: AdmissionPsychologyInterview;
  rehabilitationIntake?: AdmissionRehabilitationIntake;
  medicalTriage72h?: AdmissionMedicalTriage72h;
  triageStartedAt?: string;
  triageSlaDueAt?: string;
  courtRequestTask?: AdmissionCourtRequestTask;
  observationConclusionAct?: AdmissionObservationAct;
  individualPlan?: AdmissionIndividualPlan;
  processPreparedByOperator?: boolean;
  processPreparedAt?: string;
  processPreparedByName?: string;
  homologation?: AdmissionProcessHomologation;
  pendingDocumentations?: AdmissionPendencyItem[];
  urgentCommunications?: UrgentCommunicationRecord[];
  lastOperationId?: string;
  processedOperationIds?: string[];
  syncStatus?: OfflineSyncStatus;
  operationId?: string;
  syncError?: string;
  juvenileReferral?: JuvenileJurisdictionalReferralRecord;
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
  warrantValidUntil?: string;
  warrantTargetProcessId?: string;
  warrantTargetInmateId?: string;
  warrantRevoked?: boolean;
  warrantStatus?: 'VALIDO' | 'REVOGADO';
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
  visitorBi?: string;
  inmateId: string;
  inmateName: string;
  provinceId?: ProvinceId;
  establishmentId: string;
  date: string;
  timeSlot: string;
  inspectionPassed: boolean;
  dutyOfficer: string;
  notes?: string;
  status?: VisitStatus;
  enteredAt?: string;
  entryRecordedBy?: string;
  exitAt?: string;
  exitRecordedBy?: string;
  exitRecordedByName?: string;
  exitOperationId?: string;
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
  solicitacaoSaidaMedicaId?: string;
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

export type OperationalEventSourceModule =
  | 'MOVIMENTACAO'
  | 'CONTROLO_PENAL'
  | 'SAUDE'
  | 'REABILITACAO'
  | 'VISITAS'
  | 'DISCIPLINA';

export type OperationalEventCategory =
  | 'ESCOLTAS_AUDIENCIAS'
  | 'LICENCAS'
  | 'PRAZOS_PENAIS'
  | 'SAUDE_TRIAGEM'
  | 'REABILITACAO'
  | 'VISITAS';

export type OperationalEventPriority = 'CRITICA' | 'ALTA' | 'NORMAL';

export type OperationalEventStatus =
  | 'PENDENTE'
  | 'ATRASADO'
  | 'CONFIRMADO'
  | 'CONCLUIDO';

export type AgendaTimeWindow = 'HOJE' | 'AMANHA' | '72H' | '7D' | 'MES';

export interface OperationalEventAck {
  userId: string;
  at: string;
  actionNote: string;
}

export interface OperationalEvent {
  id: string;
  sourceModule: OperationalEventSourceModule;
  sourceRecordId: string;
  furId?: string;
  category: OperationalEventCategory;
  priority: OperationalEventPriority;
  startAt: string;
  status: OperationalEventStatus;
  ackBy?: OperationalEventAck;
  title: string;
  subtitle?: string;
  furLabel?: string;
  provinceId: ProvinceId;
  establishmentId: string;
  legalAlertTag?:
    | 'AUDIENCIA_72H'
    | 'ESCOLTA_48H'
    | 'SOLTURA_60D'
    | 'TRAVA_SOLTURA'
    | 'EXCESSO_PP'
    | 'ATRASO_LICENCA'
    | 'FIM_ISOLAMENTO'
    | 'TRIAGEM_SAUDE_72H'
    | 'OBSERVACAO_30D'
    | 'ENTREVISTA_DIRETOR'
    | 'PEDIDO_SENTENCA_30D'
    | 'INSISTENCIA_15D'
    | 'REVISAO_PLANO'
    | 'AVALIACAO_REAB'
    | 'PARECER_PENDENTE'
    | 'APTIDAO_TRABALHO'
    | 'ACOMPANHAMENTO_PRIORITARIO'
    | 'INSPECAO_SANITARIA';
  legalBasisLabel?: string;
}

// --- MÓDULO DISCIPLINA (LEI N.º 8/08 ART. 85.º–97.º & DEC. EXEC. N.º 272/16 ART. 135.º–136.º) ---
export type DisciplinarySeverity = 'LEVE' | 'GRAVE' | 'MUITO_GRAVE';

export type DisciplinaryProcessState =
  | 'AUTO_NOTICIA'
  | 'INSTRUCAO_DEFESA'
  | 'AGUARDANDO_DECISAO'
  | 'AGUARDANDO_RECURSO'
  | 'SANCAO_EM_EXECUCAO'
  | 'CONCLUIDO'
  | 'ARQUIVADO'
  | 'REVOGADO';

export type DisciplinarySanctionType =
  | 'ADMOESTACAO'
  | 'PRIVACAO_ATOS_RECREATIVOS'
  | 'ISOLAMENTO_CELA'
  | 'PRIVACAO_SAIDA'
  | 'PRIVACAO_COMUNICACOES_VISITAS'
  | 'PRIVACAO_ATIVIDADES_CULTURAIS_DESPORTIVAS';

export interface DisciplinaryWitness {
  id: string;
  nome: string;
  vinculo: 'AGENTE' | 'RECLUSO' | 'TERCEIRO';
  declaracao: string;
  registadoAt: string;
  registadoPorNome: string;
}

export interface DisciplinaryReclusoHearing {
  modalidade: 'DECLARACAO_ASSINADA' | 'AUTO_RECUSA';
  declaracaoTexto: string;
  assinadoRecluso: boolean;
  testemunhaRecusa?: string;
  docRef?: string;
  registadoAt: string;
  registadoPorUid: string;
  registadoPorNome: string;
}

export interface DisciplinaryAutoNoticia {
  numeroAuto: string;
  registadoPorUid: string;
  registadoPorNome: string;
  registadoAt: string;
  origemOcorrenciaId?: string;
  dispensaProcessoFormal?: boolean; // Art. 85.º n.º 2 (Admoestação em falta leve)
}

export interface DisciplinaryInstructor {
  uid: string;
  nome: string;
  role: UserRole;
  designadoAt: string;
}

export interface DisciplinaryDirectorDecision {
  resultado: 'ARQUIVADO' | 'SANCIONADO';
  despachoDiretor: string;
  fundamentacao: string;
  decididoPorUid: string;
  decididoPorNome: string;
  decididoAt: string;
  medidaCautelar?: boolean;
  medidaCautelarJustificacao?: string;
  comunicacaoRecluso: {
    comunicada: boolean;
    comunicadaAt?: string;
    comunicadaPorNome?: string;
    recusaAssinatura?: boolean;
    docRef?: string;
  };
}

export interface DisciplinaryAppeal {
  prazoLimite7DiasUteis: string;
  interposto: boolean;
  interpostoAt?: string;
  fundamentacao?: string;
  docRef?: string;
  decisaoRecurso?: 'PENDENTE' | 'IMPROCEDENTE' | 'PROVIDO_REVOGADO' | 'PROVIDO_ATENUADO';
  decididoRecursoAt?: string;
  decididoRecursoPor?: string;
}

export interface DisciplinaryDocumentRef {
  docId: string;
  titulo: string;
  tipo: 'AUTO_NOTICIA' | 'AUDICAO' | 'PROVA' | 'DESPACHO' | 'RECURSO' | 'TERMO_ISOLAMENTO' | 'OUTRO';
  ref: string;
  criadoAt: string;
  criadoPorNome: string;
}

export interface DisciplinaryStateHistoryEntry {
  estadoAnterior?: DisciplinaryProcessState;
  estadoNovo: DisciplinaryProcessState;
  userId: string;
  userName?: string;
  at: string;
  motivo: string;
  docRef?: string;
}

export interface DisciplinaryIsolationCellLink {
  pavilionId: string;
  pavilionName?: string;
  blockId: string;
  cellId: string;
  cellCode?: string;
  previousPavilionId: string;
  previousBlockId: string;
  previousCellId: string;
  movementIdEntrada?: string;
  movementIdSaida?: string;
  saidaConfirmadaAt?: string;
  saidaConfirmadaPorNome?: string;
}

export interface ProcessoDisciplinar {
  id: string;
  caseNumber: string;
  furId: string;
  matricula: string;
  inmateName: string;
  provinceId: ProvinceId;
  estabelecimentoId: string;
  ocorrenciaId?: string;
  gravidade: DisciplinarySeverity;
  descricaoFatos: string;
  dataFatos: string;
  localFatos: string;
  testemunhas: DisciplinaryWitness[];
  meiosApreendidos: string[];
  autoNoticia: DisciplinaryAutoNoticia;
  responsavelInstrucao: DisciplinaryInstructor;
  audicaoRecluso?: DisciplinaryReclusoHearing;
  decisao?: DisciplinaryDirectorDecision;
  sancaoTipo?: DisciplinarySanctionType;
  sancaoDuracaoDias?: number;
  sancaoInicio?: string;
  sancaoFimPrevisto?: string;
  sancaoFimEfetivo?: string;
  isolamentoCela?: DisciplinaryIsolationCellLink;
  recurso?: DisciplinaryAppeal;
  estado: DisciplinaryProcessState;
  documentos: DisciplinaryDocumentRef[];
  historicoEstados: DisciplinaryStateHistoryEntry[];
  createdAt: string;
  updatedAt: string;
  version: number;
}

export interface IsolationHealthTask {
  taskId: string;
  processoId: string;
  caseNumber: string;
  furId: string;
  matricula: string;
  inmateName: string;
  provinceId: ProvinceId;
  estabelecimentoId: string;
  diaNumero: number;
  dataPrevista: string; // YYYY-MM-DD
  status: 'PENDENTE' | 'REALIZADA';
  profissionalUid?: string;
  profissionalNome?: string;
  assistenciaAt?: string;
  tipoAssistencia?: 'AVALIACAO_MEDICA' | 'MEDICACAO' | 'AMBOS';
  medicacaoAdministrada?: string;
  observacaoClinica?: string; // Redigido/lido exclusivamente por HEALTH_SPECIALIST
}

// ============================================================================
// MÓDULO SAÚDE (LEI N.º 8/08 ART. 51.º–58.º & DEC. EXEC. N.º 272/16 ART. 14.º, 120.º–137.º)
// ============================================================================

export type TriagemEntradaSaudeStatus = 'PENDENTE' | 'EM_OBSERVACAO' | 'CONCLUIDA';

export interface TriagemSinaisVitais {
  pressaoArterial?: string;
  temperaturaC?: string;
  frequenciaCardiaca?: string;
  saturacaoO2?: string;
  resumo?: string;
}

export interface TriagemLesoesEntrada {
  possuiLesoes: boolean;
  descricao?: string;
  autoClinicoRef?: string;
  autoFotograficoRef?: string;
  fotoUrl?: string;
}

export interface TriagemEntradaSaude {
  id: string;
  furId: string;
  admissionId: string;
  matricula: string;
  inmateName: string;
  provinceId: ProvinceId;
  estabelecimentoId: string;
  status: TriagemEntradaSaudeStatus;
  geradaEm: string;
  prazo72hAt: string;
  concluidaEm?: string;
  urgenteEntrada?: boolean;
  sinaisVitais: TriagemSinaisVitais;
  lesoesEntrada: TriagemLesoesEntrada;
  doencasCronicas: string[];
  doencasTransmissiveis: string[];
  grupoSanguineo?: string;
  alertaContagio: boolean;
  gestanteMes?: number;
  restricaoCela?: string;
  riscoSuicidio?: boolean;
  mobilidadeReduzida?: boolean;
  alergias?: string[];
  dietas?: string[];
  triageOutcome?: HealthRecord['triageOutcome'];
  observacoesClinicas?: string;
  profissionalUid?: string;
  profissionalNome?: string;
  updatedAt: string;
}

/** Alias de domínio para Visita Médica em Isolamento (consolidado com IsolationHealthTask) */
export type VisitaMedicaIsolamento = IsolationHealthTask;

export type TipoAtendimentoClinico =
  | 'CONSULTA_ROTINA'
  | 'URGENCIA'
  | 'ENFERMARIA'
  | 'ACOMPANHAMENTO_CRONICO'
  | 'ALTA_ENFERMARIA';

export interface AtendimentoClinico {
  id: string;
  furId: string;
  matricula: string;
  inmateName: string;
  provinceId: ProvinceId;
  estabelecimentoId: string;
  atendimentoAt: string;
  tipoAtendimento: TipoAtendimentoClinico;
  queixa: string;
  exameObjetivo: string;
  diagnostico: string;
  conduta?: string;
  alertaContagio: boolean;
  gestanteMes?: number;
  restricaoCela?: string;
  regimeInternamento: 'AMBULATORIO' | 'ENFERMARIA' | 'HOSPITAL_EXTERNO';
  prescricaoIds: string[];
  healthRecordId?: string;
  profissionalUid: string;
  profissionalNome: string;
  immutable: true;
  createdAt: string;
}

export type PrescricaoFarmaciaEstado =
  | 'PRESCRITA'
  | 'DISPENSADA_PARCIAL'
  | 'DISPENSADA_TOTAL'
  | 'SUSPENSA';

export interface Prescricao {
  id: string;
  atendimentoId: string;
  furId: string;
  matricula: string;
  inmateName: string;
  provinceId: ProvinceId;
  estabelecimentoId: string;
  medicamento: string;
  dosagem: string;
  posologia: string;
  duracaoDias: number;
  viaAdministracao?: string;
  farmaciaEstado: PrescricaoFarmaciaEstado;
  loteFarmacia?: string;
  quantidadeDispensada?: string;
  dispensadaEm?: string;
  dispensadaPorUid?: string;
  dispensadaPorNome?: string;
  prescritoEm: string;
  prescritoPorUid: string;
  prescritoPorNome: string;
  updatedAt: string;
}

export type TipoSolicitacaoSaidaMedica =
  | 'CONSULTA_ESPECIALIZADA'
  | 'INTERNAMENTO_HOSPITALAR';

export type EstadoSolicitacaoSaidaMedica =
  | 'PENDENTE_ESCOLTA'
  | 'EM_CONDUCAO'
  | 'INTERNADO_HOSPITAL'
  | 'CONCLUIDA'
  | 'CANCELADA';

export interface SolicitacaoSaidaMedica {
  id: string;
  furId: string;
  matricula: string;
  inmateName: string;
  provinceId: ProvinceId;
  estabelecimentoId: string;
  tipoSolicitacao: TipoSolicitacaoSaidaMedica;
  urgencia: boolean;
  especialidade?: string;
  unidadeHospitalarDestino: string;
  justificativaClinica: string;
  guiaMedicaRef?: string;
  dataHoraSugerida: string;
  retornoPrevisto?: string;
  estado: EstadoSolicitacaoSaidaMedica;
  conducaoId?: string;
  solicitadoEm: string;
  solicitadoPorUid: string;
  solicitadoPorNome: string;
  updatedAt: string;
}

/**
 * Projeção estritamente operacional (não-clínica) visível a perfis não-clínicos.
 * Contém zero diagnósticos, CID, queixas ou prescrições.
 */
export interface HealthOperationalCounters {
  triagens72hPendentes: number;
  visitasIsolamentoPendentes: number;
  internadosHospitalExterno: number;
  alertasIsolamentoSanitario: number;
}

// --- COMPLEMENTO LEGAL SAÚDE (LEI N.º 8/08 ARTS. 57.º E 60.º; DEC. EXEC. 272/16 E 225/19) ---

export type WorkFitnessConclusion =
  | 'APTO'
  | 'INAPTO_TEMPORARIO'
  | 'APTO_COM_RESTRICOES';

export interface WorkFitnessProjection {
  status: WorkFitnessConclusion | 'PENDENTE';
  functionalRestrictions?: string;
  evaluatedAt?: string;
  nextReviewAt?: string;
  evaluatedByRole?: 'HEALTH_SPECIALIST';
  updatedAt?: string;
  historyCount?: number;
}

export interface WorkFitnessEvaluationRecord {
  id: string;
  furId: string;
  matricula: string;
  inmateName: string;
  provinceId: ProvinceId;
  establishmentId: string;
  evaluatedAt: string;
  nextReviewAt: string;
  conclusion: WorkFitnessConclusion;
  functionalRestrictions?: string;
  pregnancyPuerperiumProtection?: boolean;
  clinicalJustification?: string;
  recordedByUid: string;
  recordedByName: string;
  recordedAt: string;
  version: number;
  operationId?: string;
}

export interface WorkFitnessQueueItem {
  furId: string;
  matricula: string;
  inmateName: string;
  provinceId: ProvinceId;
  establishmentId: string;
  workActivity: string;
  workEntity?: string;
  workState: 'ATIVO' | 'DESTINADO_PLANO';
  currentConclusion: WorkFitnessConclusion | 'PENDENTE';
  functionalRestrictions?: string;
  evaluatedAt?: string;
  nextReviewAt?: string;
  queueReason: 'AVALIACAO_PENDENTE' | 'REVISAO_VENCIDA' | 'INAPTO_TEMPORARIO' | 'EM_DIA';
  overdueDays?: number;
}

export type PriorityFollowUpCategory =
  | 'GRAVIDA'
  | 'PUERPERA'
  | 'LACTANTE'
  | 'PSIQUIATRICO'
  | 'MENOR_JOVEM_ADULTO'
  | 'OUTRA_VULNERABILIDADE';

export type PriorityFollowUpLevel = 'MEDIA' | 'ALTA' | 'CRITICA';

export type PriorityFollowUpStatus = 'ATIVO' | 'SUSPENSO' | 'ENCERRADO';

export interface PriorityClinicalFollowUpHistoryEntry {
  at: string;
  status: PriorityFollowUpStatus;
  priority: PriorityFollowUpLevel;
  nextEvaluationAt: string;
  referral?: string;
  clinicalNotes?: string;
  recordedByUid: string;
  recordedByName: string;
}

export interface PriorityClinicalFollowUp {
  id: string;
  furId: string;
  matricula: string;
  inmateName: string;
  provinceId: ProvinceId;
  establishmentId: string;
  category: PriorityFollowUpCategory;
  priority: PriorityFollowUpLevel;
  nextEvaluationAt: string;
  referral?: string;
  status: PriorityFollowUpStatus;
  clinicalNotes?: string;
  distinctFromExternalHospitalization: true;
  recordedByUid: string;
  recordedByName: string;
  recordedAt: string;
  updatedAt: string;
  version: number;
  operationId?: string;
  lastOperationId?: string;
  processedOperationIds?: string[];
  history: PriorityClinicalFollowUpHistoryEntry[];
}

export type SanitaryInspectionChecklistItemStatus = 'CONFORME' | 'PARCIAL' | 'NAO_CONFORME';

export interface SanitaryInspectionChecklistEntry {
  status: SanitaryInspectionChecklistItemStatus;
  notes?: string;
}

export interface SanitaryInspectionChecklist {
  alimentacao: SanitaryInspectionChecklistEntry;
  higieneGeralPessoal: SanitaryInspectionChecklistEntry;
  instalacoesSanitarias: SanitaryInspectionChecklistEntry;
  iluminacaoVentilacao: SanitaryInspectionChecklistEntry;
  educacaoFisica: SanitaryInspectionChecklistEntry;
}

export interface SanitaryInspectionRecord {
  id: string;
  reportNumber: string;
  provinceId: ProvinceId;
  establishmentId: string;
  establishmentName: string;
  inspectedAt: string;
  unitOrLocation: string;
  inspectorUid: string;
  inspectorName: string;
  checklist: SanitaryInspectionChecklist;
  constatacoes: string;
  recomendacoesDiretor: string;
  medidasCorretivas: string;
  prazoCumprimento: string;
  status: 'PENDENTE_RECOMENDACOES' | 'CONCLUIDA';
  directorResponseNote?: string;
  directorRespondedAt?: string;
  directorRespondedByName?: string;
  concludedAt?: string;
  concludedByName?: string;
  version: number;
  operationId?: string;
  processedOperationIds?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface HealthWorkspaceInmateSummary {
  inmateId: string;
  matricula: string;
  fullName: string;
  gender: 'M' | 'F';
  dateOfBirth: string;
  provinceId: ProvinceId;
  establishmentId: string;
  custodyState?: CustodyState;
  currentStatus: LegacyCustodyStatus;
  healthAlerts?: HealthAlertSummary;
  jobAssignment?: string;
  admissionDate?: string;
}

// --- MÓDULO REABILITAÇÃO (LEI N.º 8/08 ART. 59.º–62.º, 65.º–68.º, 73.º & DEC. EXEC. N.º 272/16 ART. 16.º–21.º) ---
export interface PlanoIndividualVersao {
  versaoNumero: number;
  estado: Exclude<IndividualPlanLifecycleState, 'PENDENTE'>;
  regimeProposto: PrisonRegime;
  trabalho: string;
  formacao: string;
  escolaridade: string;
  atividadesFormativas: string;
  temposLivres: string;
  necessidadesEspeciais?: string;
  medidasFlexibilidade?: string;
  assinaturaOuDigitalRecluso: boolean;
  responsaveisTecnicos: string[];
  datasRevisao: string[];
  motivoAlteracao?: string;
  registadoAt: string;
  registadoPorUid: string;
  registadoPorNome: string;
}

export interface PlanoIndividualReabilitacao {
  id: string;
  planNumber: string;
  furId: string;
  internamentoId: string;
  matricula: string;
  inmateName: string;
  provinceId: ProvinceId;
  estabelecimentoId: string;
  tipo: IndividualPlanKind; // PIR (Condenado) | PIA (Detido)
  estado: Exclude<IndividualPlanLifecycleState, 'PENDENTE'>;
  regimeProposto: PrisonRegime;
  trabalho: string;
  formacao: string;
  escolaridade: string;
  atividadesFormativas: string;
  temposLivres: string;
  necessidadesEspeciais?: string;
  medidasFlexibilidade?: string;
  assinaturaOuDigitalRecluso: boolean;
  responsaveisTecnicos: string[];
  datasRevisao: string[];
  proximaRevisaoAt?: string;
  versoes: PlanoIndividualVersao[];
  version: number;
  lastOperationId?: string;
  processedOperationIds?: string[];
  criadoEm: string;
  criadoPorUid: string;
  criadoPorNome: string;
  updatedAt: string;
}

export type ModalidadeEnsinoFormacao =
  | 'ALFABETIZACAO'
  | 'ESCOLARIDADE'
  | 'FORMACAO_PROFISSIONAL';

export interface MatriculaEnsinoFormacao {
  id: string;
  furId: string;
  internamentoId: string;
  matricula: string;
  inmateName: string;
  provinceId: ProvinceId;
  estabelecimentoId: string;
  modalidade: ModalidadeEnsinoFormacao;
  curso: string;
  instituicaoFormador: string;
  dataInicio: string;
  dataFimPrevista?: string;
  dataFimEfetiva?: string;
  frequencia: string;
  assiduidadePercent: number;
  avaliacao?: string;
  aproveitamento?: 'APROVADO' | 'EM_CURSO' | 'REPROVADO' | 'DESISTENCIA';
  certificacao?: string;
  prioridadeAplicada: boolean;
  prioridadeMotivos: string[]; // ex: ['Idade < 25 anos', 'Analfabeto'] (nunca exclui outros)
  estado: 'ATIVA' | 'CONCLUIDA' | 'INTERROMPIDA';
  proximaAvaliacaoAt?: string;
  registadoPorUid: string;
  registadoPorNome: string;
  version: number;
  lastOperationId?: string;
  processedOperationIds?: string[];
  criadoEm: string;
  updatedAt: string;
}

export type TipoEntidadeTrabalho = 'PUBLICA_EP' | 'PRIVADA';

export interface RegistoTrabalhoOficina {
  id: string;
  furId: string;
  internamentoId: string;
  matricula: string;
  inmateName: string;
  provinceId: ProvinceId;
  estabelecimentoId: string;
  atividade: string;
  entidade: string;
  tipoEntidade: TipoEntidadeTrabalho;
  local: string;
  tipoTrabalho: 'OFICINA_EP' | 'SERVICOS_INTERNOS' | 'AGROPECUARIA' | 'EXTERNO_PROTOCOLADO';
  aptidaoFisicoMental: 'APTO' | 'APTO_COM_ADAPTACAO' | 'INAPTO_TEMPORARIO';
  consentimentoExpresso?: boolean; // Obrigatório === true se tipoEntidade === 'PRIVADA' (Art. 60.º n.º 4)
  consentimentoDocRef?: string;
  horario: string;
  assiduidadePercent: number;
  producao?: string;
  remuneracaoPeculio: number; // Kz acumulados/registados em pecúlio
  acidentes?: string;
  avaliacao?: string;
  dataInicio: string;
  dataFim?: string;
  proximaAvaliacaoAt?: string;
  estado: 'ATIVO' | 'CONCLUIDO' | 'SUSPENSO';
  registadoPorUid: string;
  registadoPorNome: string;
  version: number;
  lastOperationId?: string;
  processedOperationIds?: string[];
  criadoEm: string;
  updatedAt: string;
}

export type ParecerReabilitacaoEstado = 'PENDENTE' | 'FAVORAVEL' | 'DESFAVORAVEL';

export interface ParecerReabilitacao {
  id: string;
  parecerNumber: string;
  furId: string;
  internamentoId: string;
  processId?: string;
  matricula: string;
  inmateName: string;
  provinceId: ProvinceId;
  estabelecimentoId: string;
  finalidade?: 'GERAL' | 'REGIME' | 'LICENCA_SAIDA' | 'LIBERDADE_CONDICIONAL';
  evolucao: string;
  escolaridadeFormacao: string;
  participacao: string;
  assiduidade: string;
  aproveitamento: string;
  trabalho: string;
  comportamento: string;
  ambienteFamiliar: string;
  recomendacoes: string;
  anexos: string[];
  tecnicoUid: string;
  tecnicoNome: string;
  dataParecer: string;
  estado: ParecerReabilitacaoEstado;
  informativoNaoVinculativo: true;
  version: number;
  lastOperationId?: string;
  processedOperationIds?: string[];
  criadoEm: string;
  updatedAt: string;
}

export interface RehabilitationWorkspaceKpis {
  emObservacao: number;
  semPlanoIndividual: number;
  emEnsinoFormacao: number;
  emTrabalhoOficinas: number;
}




