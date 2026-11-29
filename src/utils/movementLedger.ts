import type {
  InternalMovementType,
  MovementOperationCategory,
  MovementOperationStatus,
  MovementRecord,
  MovementType,
  PrisonRegime,
  ProvinceId,
  TransferModality
} from '../types/pnap';

export const MOVEMENT_CATEGORY_LABELS: Record<MovementOperationCategory, string> = {
  ENTRADA_SAIDA: 'A · Entrada e saída',
  TRANSFERENCIA: 'B · Transferências',
  DESLOCACAO_EXTERNA: 'C · Deslocações externas',
  MOVIMENTACAO_INTERNA: 'D · Movimentações internas',
  SAIDA_TEMPORARIA: 'E · Saídas temporárias',
  RETORNO_REGULARIZACAO: 'F · Retornos e regularizações'
};

export const MOVEMENT_TYPE_LABELS: Record<MovementType, string> = {
  PRIMEIRA_ADMISSAO: 'Primeiro Internamento',
  REINTERNAMENTO_POS_LIBERTACAO: 'Reinternamento na FUR',
  REVOGACAO_LIBERDADE_CONDICIONAL: 'Revogação de Liberdade Condicional',
  SOLTURA_DEFINITIVA: 'Libertação / Saída Legal',
  OBITO: 'Óbito Confirmado',
  EVASAO: 'Evasão / Fuga',
  TRANSFERENCIA_DESPACHO: 'Transferência · Despacho (Origem)',
  TRANSFERENCIA_RECEPCAO: 'Transferência · Recepção (Destino)',
  SAIDA_DILIGENCIA: 'Condução Externa (Tribunal / PGR)',
  RETORNO_DILIGENCIA: 'Regresso de Diligência Externa',
  HOSPITALIZACAO_EXTERNA: 'Condução Hospitalar Externa',
  RETORNO_HOSPITAL: 'Regresso de Hospitalização',
  MUDANCA_CELA_INTERNA: 'Movimentação Interna de Cela/Pavilhão',
  ALOCACAO_INICIAL_TRIAGEM: 'Alocação Inicial de Triagem (30d)',
  AFETACAO_DEFINITIVA: 'Afetação Definitiva de Bloco (Pós-Triagem)',
  MUDANCA_CELA_PAVILHAO: 'Mudança Interna de Cela / Pavilhão',
  ALTERACAO_REGIME: 'Alteração de Regime Prisional',
  ISOLAMENTO_CAUTELAR_DISCIPLINAR: 'Isolamento Cautelar / Disciplinar',
  SAIDA_PASSE_EXTRAPENAL: 'Saída em Passe Extrapenal',
  RETORNO_PASSE_NO_PRAZO: 'Regresso de Passe no Prazo',
  RETORNO_PASSE_ATRASO_JUSTIFICADO: 'Regresso de Licença · Atraso Justificado (Diretor)',
  MARCACAO_NAO_REGRESSO_PASSE: 'Marcação de Não Regresso de Passe',
  APRESENTACAO_VOLUNTARIA_PASSE: 'Apresentação Voluntária (Passe)',
  CAPTURA_NAO_REGRESSO_PASSE: 'Captura por Não Regresso de Passe',
  SAIDA_ATIVIDADE_PRODUTIVA: 'Saída p/ Actividade Produtiva Externa',
  RETORNO_ATIVIDADE_PRODUTIVA: 'Regresso de Actividade Produtiva',
  RECAPTURA: 'Recaptura Pós-Evasão',
  LIBERTACAO_MANTIDO_OUTRO_PROCESSO: 'Libertado no Processo / Mantido à Ordem de Outro'
};

export const TRANSFER_MODALITY_LABELS: Record<TransferModality, string> = {
  DEFINITIVA: 'Transferência Definitiva',
  TEMPORARIA: 'Transferência Temporária',
  PRECARIA: 'Transferência Precária'
};

export function inferMovementCategory(type: MovementType): MovementOperationCategory {
  switch (type) {
    case 'PRIMEIRA_ADMISSAO':
    case 'REINTERNAMENTO_POS_LIBERTACAO':
    case 'REVOGACAO_LIBERDADE_CONDICIONAL':
    case 'SOLTURA_DEFINITIVA':
    case 'LIBERTACAO_MANTIDO_OUTRO_PROCESSO':
    case 'OBITO':
    case 'EVASAO':
      return 'ENTRADA_SAIDA';
    case 'TRANSFERENCIA_DESPACHO':
      return 'TRANSFERENCIA';
    case 'TRANSFERENCIA_RECEPCAO':
    case 'RETORNO_DILIGENCIA':
    case 'RETORNO_HOSPITAL':
    case 'RETORNO_PASSE_NO_PRAZO':
    case 'RETORNO_PASSE_ATRASO_JUSTIFICADO':
    case 'MARCACAO_NAO_REGRESSO_PASSE':
    case 'APRESENTACAO_VOLUNTARIA_PASSE':
    case 'CAPTURA_NAO_REGRESSO_PASSE':
    case 'RETORNO_ATIVIDADE_PRODUTIVA':
    case 'RECAPTURA':
      return 'RETORNO_REGULARIZACAO';
    case 'SAIDA_DILIGENCIA':
    case 'HOSPITALIZACAO_EXTERNA':
      return 'DESLOCACAO_EXTERNA';
    case 'MUDANCA_CELA_INTERNA':
    case 'ALOCACAO_INICIAL_TRIAGEM':
    case 'AFETACAO_DEFINITIVA':
    case 'MUDANCA_CELA_PAVILHAO':
    case 'ALTERACAO_REGIME':
    case 'ISOLAMENTO_CAUTELAR_DISCIPLINAR':
      return 'MOVIMENTACAO_INTERNA';
    case 'SAIDA_PASSE_EXTRAPENAL':
    case 'SAIDA_ATIVIDADE_PRODUTIVA':
      return 'SAIDA_TEMPORARIA';
  }
}

export interface BuildUnifiedMovementInput {
  movementId: string;
  inmateId: string;
  inmateName?: string;
  matricula?: string;
  provinceId: ProvinceId;
  establishmentId: string;
  type: MovementType;
  operationCategory?: MovementOperationCategory;
  internalMovementType?: InternalMovementType;
  previousRegime?: PrisonRegime;
  newRegime?: PrisonRegime;
  isolationCaseRef?: string;
  isolationAction?: 'ENTRADA' | 'SAIDA';
  isolationMaxEndDate?: string;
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
  conducaoId?: string;
  resultadoDiligencia?: string;
  auditRefId?: string;
  registeredByUid: string;
  registeredByName: string;
  notes?: string;
}

export function buildUnifiedMovementRecord(input: BuildUnifiedMovementInput): MovementRecord {
  const operationCategory = input.operationCategory || inferMovementCategory(input.type);
  const startedAt = input.startedAt || input.timestamp;
  const defaultStatus: MovementOperationStatus =
    input.type === 'TRANSFERENCIA_DESPACHO'
      ? 'EM_TRANSITO'
      : input.type === 'SAIDA_DILIGENCIA' ||
        input.type === 'HOSPITALIZACAO_EXTERNA' ||
        input.type === 'SAIDA_PASSE_EXTRAPENAL' ||
        input.type === 'SAIDA_ATIVIDADE_PRODUTIVA'
      ? 'EM_CURSO'
      : 'CONCLUIDA';
  const operationStatus = input.operationStatus || defaultStatus;
  const completedAt =
    input.completedAt !== undefined
      ? input.completedAt
      : operationStatus === 'CONCLUIDA'
      ? input.timestamp
      : undefined;

  return {
    movementId: input.movementId,
    inmateId: input.inmateId,
    ...(input.inmateName ? { inmateName: input.inmateName } : {}),
    ...(input.matricula ? { matricula: input.matricula } : {}),
    provinceId: input.provinceId,
    establishmentId: input.establishmentId,
    type: input.type,
    operationCategory,
    ...(input.internalMovementType ? { internalMovementType: input.internalMovementType } : {}),
    ...(input.previousRegime ? { previousRegime: input.previousRegime } : {}),
    ...(input.newRegime ? { newRegime: input.newRegime } : {}),
    ...(input.isolationCaseRef ? { isolationCaseRef: input.isolationCaseRef } : {}),
    ...(input.isolationAction ? { isolationAction: input.isolationAction } : {}),
    ...(input.isolationMaxEndDate ? { isolationMaxEndDate: input.isolationMaxEndDate } : {}),
    ...(input.legalBasis ? { legalBasis: input.legalBasis } : {}),
    ...(input.originProvinceId ? { originProvinceId: input.originProvinceId } : {}),
    ...(input.originEstablishmentId ? { originEstablishmentId: input.originEstablishmentId } : {}),
    ...(input.originPavilionId ? { originPavilionId: input.originPavilionId } : {}),
    ...(input.originBlockId ? { originBlockId: input.originBlockId } : {}),
    ...(input.originCellId ? { originCellId: input.originCellId } : {}),
    documentNumber: input.documentNumber,
    authorityOrEscort: input.authorityOrEscort,
    ...(input.destinationLabel ? { destinationLabel: input.destinationLabel } : {}),
    ...(input.targetProvinceId ? { targetProvinceId: input.targetProvinceId } : {}),
    ...(input.targetEstablishmentId ? { targetEstablishmentId: input.targetEstablishmentId } : {}),
    ...(input.targetPavilionId ? { targetPavilionId: input.targetPavilionId } : {}),
    ...(input.targetBlockId ? { targetBlockId: input.targetBlockId } : {}),
    ...(input.targetCellId ? { targetCellId: input.targetCellId } : {}),
    reserveOriginCell: input.reserveOriginCell,
    timestamp: input.timestamp,
    startedAt,
    ...(completedAt ? { completedAt } : {}),
    operationStatus,
    ...(input.receptionConfirmedAt ? { receptionConfirmedAt: input.receptionConfirmedAt } : {}),
    ...(input.receptionConfirmedByUid
      ? { receptionConfirmedByUid: input.receptionConfirmedByUid }
      : {}),
    ...(input.receptionConfirmedByName
      ? { receptionConfirmedByName: input.receptionConfirmedByName }
      : {}),
    ...(input.transferModality ? { transferModality: input.transferModality } : {}),
    ...(input.conducaoId ? { conducaoId: input.conducaoId } : {}),
    ...(input.resultadoDiligencia ? { resultadoDiligencia: input.resultadoDiligencia } : {}),
    ...(input.auditRefId ? { auditRefId: input.auditRefId } : {}),
    registeredByUid: input.registeredByUid,
    registeredByName: input.registeredByName,
    ...(input.notes ? { notes: input.notes } : {})
  };
}
