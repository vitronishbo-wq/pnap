import type {
  PnapUser,
  ProvinceId,
  TransferDeterminingAuthority,
  TransferLegalReason,
  TransferRecord,
  TransferStage,
  TransferStatus,
  UserRole
} from '../types/pnap';

export const TRANSFER_LEGAL_REASON_LABELS: Record<TransferLegalReason, string> = {
  ORDEM_SEGURANCA: 'Ordem e Segurança Penitenciária',
  SOBRELOTACAO: 'Sobrelotação / Equilíbrio de Lotação',
  TRATAMENTO_REINSERCAO: 'Tratamento e Reinserção Social',
  RAZOES_MEDICAS: 'Razões Médicas / Assistência Hospitalar',
  PEDIDO_RECLUSO: 'Pedido Fundamentado do Recluso',
  ORDEM_JUDICIAL: 'Ordem / Mandado Judicial'
};

export const TRANSFER_AUTHORITY_LABELS: Record<TransferDeterminingAuthority, string> = {
  DIRETOR_GERAL: 'Diretor-Geral do Serviço Penitenciário',
  DIRETOR_PROVINCIAL: 'Diretor Provincial do Serviço Penitenciário',
  DIRETOR_ESTABELECIMENTO: 'Diretor do Estabelecimento (Urgência · Sujeito a Confirmação Superior)',
  MAGISTRADO_JUDICIAL: 'Magistrado Judicial / Tribunal Competente'
};

/**
 * NEP Art. 47.º/50.º: Verifica se a saída prevista cumpre a antecedência mínima de 24 horas
 */
export function evaluateEscortAdvanceNoticeHours(plannedDepartureIsoOrLocal: string): {
  hoursAhead: number;
  meets24hRule: boolean;
} {
  if (!plannedDepartureIsoOrLocal?.trim()) {
    return { hoursAhead: 0, meets24hRule: false };
  }
  const parsed = new Date(plannedDepartureIsoOrLocal);
  if (Number.isNaN(parsed.getTime())) {
    return { hoursAhead: 0, meets24hRule: false };
  }
  const diffMs = parsed.getTime() - Date.now();
  const hoursAhead = Number((diffMs / (1000 * 60 * 60)).toFixed(1));
  return {
    hoursAhead,
    meets24hRule: hoursAhead >= 24
  };
}

export interface TransferActionPermission {
  allowed: boolean;
  viewOnly: boolean;
  reason: string;
}

const DIRECTOR_ROLES: readonly UserRole[] = [
  'ESTABLISHMENT_DIRECTOR',
  'PROVINCIAL_COMMAND',
  'CENTRAL_ADMIN'
];

const PENAL_OPERATOR_ROLES: readonly UserRole[] = [
  'PENAL_CONTROL',
  'OPERATIONAL_OFFICER'
];

const GATE_AND_OPERATOR_ROLES: readonly UserRole[] = [
  'GATE_SECURITY',
  'PENAL_CONTROL',
  'OPERATIONAL_OFFICER'
];

export function isTransferApprovedStatus(status: TransferStatus): boolean {
  return status === 'AUTORIZADA' || status === 'AUTORIZADO_CENTRAL';
}

export function isTransferOpenStatus(status: TransferStatus): boolean {
  return status !== 'CONCLUIDO' && status !== 'REJEITADO';
}

export function resolveTransferStage(trf: Pick<TransferRecord, 'status' | 'stage'>): TransferStage {
  if (trf.stage) return trf.stage;
  switch (trf.status) {
    case 'PENDENTE':
      return 'REQUESTED';
    case 'AUTORIZADA':
    case 'AUTORIZADO_CENTRAL':
      return 'APPROVED';
    case 'GUIA_EMITIDA':
      return 'MARCHING_ORDER_ISSUED';
    case 'EM_TRANSITO':
      return 'DISPATCHED';
    case 'CONCLUIDO':
      return 'RECEIVED';
    case 'REJEITADO':
      return 'REJECTED';
    default:
      return 'REQUESTED';
  }
}

export function getTransferStepIndex(trf: Pick<TransferRecord, 'status' | 'stage'>): number {
  const stage = resolveTransferStage(trf);
  switch (stage) {
    case 'REQUESTED':
      return 1;
    case 'APPROVED':
      return 2;
    case 'MARCHING_ORDER_ISSUED':
      return 3;
    case 'DISPATCHED':
      return 4;
    case 'RECEIVED':
      return 5;
    case 'REJECTED':
    case 'CANCELLED':
    default:
      return 0;
  }
}

export function formatTransferStatusLabel(status: TransferStatus): string {
  switch (status) {
    case 'PENDENTE':
      return 'Pendente Homologação';
    case 'AUTORIZADA':
    case 'AUTORIZADO_CENTRAL':
      return 'Autorizada';
    case 'GUIA_EMITIDA':
      return 'Guia de Marcha Emitida';
    case 'EM_TRANSITO':
      return 'Em Trânsito (Efetivo Origem Mantido)';
    case 'CONCLUIDO':
      return 'Receção Confirmada';
    case 'REJEITADO':
      return 'Rejeitada';
    default:
      return status;
  }
}

function matchesEstablishmentScope(
  user: PnapUser,
  provinceId: ProvinceId | string,
  establishmentId?: string
): boolean {
  const role = user.assignments.role;
  if (role === 'CENTRAL_ADMIN') return true;
  if (role === 'AUDITOR_INSPECTOR' || role === 'HEALTH_SPECIALIST' || role === 'REHABILITATION') {
    return false;
  }
  if (user.assignments.assignedProvinceId !== provinceId) return false;
  if (role === 'PROVINCIAL_COMMAND' && !user.assignments.assignedEstablishmentId) {
    return true;
  }
  if (user.assignments.assignedEstablishmentId && establishmentId) {
    return user.assignments.assignedEstablishmentId === establishmentId;
  }
  return true;
}

function isUserAtDestinationOnly(
  user: PnapUser,
  trf: Pick<
    TransferRecord,
    'originProvinceId' | 'originEstablishmentId' | 'destinationProvinceId' | 'destinationEstablishmentId'
  >
): boolean {
  const role = user.assignments.role;
  if (role === 'CENTRAL_ADMIN') return false;

  const assignedProv = user.assignments.assignedProvinceId;
  const assignedEst = user.assignments.assignedEstablishmentId;

  if (assignedEst) {
    return (
      assignedEst === trf.destinationEstablishmentId &&
      assignedEst !== trf.originEstablishmentId
    );
  }

  return (
    assignedProv === trf.destinationProvinceId &&
    assignedProv !== trf.originProvinceId
  );
}

function isUserAuthorizedAtDestination(
  user: PnapUser,
  trf: Pick<
    TransferRecord,
    'originProvinceId' | 'originEstablishmentId' | 'destinationProvinceId' | 'destinationEstablishmentId'
  >
): boolean {
  const role = user.assignments.role;
  if (role === 'AUDITOR_INSPECTOR' || role === 'HEALTH_SPECIALIST' || role === 'REHABILITATION') {
    return false;
  }
  if (role === 'CENTRAL_ADMIN') return true;

  const assignedProv = user.assignments.assignedProvinceId;
  const assignedEst = user.assignments.assignedEstablishmentId;

  // Qualquer utilizador operacional ou diretor vinculado especificamente à unidade de origem NÃO é o destino
  if (assignedEst && assignedEst === trf.originEstablishmentId) {
    return false;
  }

  // Utilizador vinculado à unidade de destino (Diretor, Controlo Penal, Portaria, Oficial)
  if (assignedEst) {
    return (
      assignedProv === trf.destinationProvinceId &&
      assignedEst === trf.destinationEstablishmentId
    );
  }

  // Comando Provincial (sem estabelecimento específico):
  // - Transferência interprovincial: Comando da província de destino representa o destino
  // - Transferência intraprovincial: apenas Visualiza (confirmação exclusiva da unidade de destino)
  if (role === 'PROVINCIAL_COMMAND') {
    return (
      assignedProv === trf.destinationProvinceId &&
      trf.originProvinceId !== trf.destinationProvinceId
    );
  }

  return false;
}

/**
 * 1. Iniciar Pedido / Preencher Plano
 * Operador (Controlo Penal / Secretaria): Sim | Diretor Estabelecimento / Provincial: Sim | Destino: Não
 */
export function canInitiateTransferRequest(
  user: PnapUser,
  originProvinceId: ProvinceId | string,
  originEstablishmentId: string
): TransferActionPermission {
  const role = user.assignments.role;
  if (![...PENAL_OPERATOR_ROLES, ...DIRECTOR_ROLES].includes(role)) {
    return {
      allowed: false,
      viewOnly: role === 'AUDITOR_INSPECTOR',
      reason: 'Perfil sem competência para instruir pedido de transferência na origem.'
    };
  }
  if (!matchesEstablishmentScope(user, originProvinceId, originEstablishmentId)) {
    return {
      allowed: false,
      viewOnly: false,
      reason: 'Apenas o Operador ou Diretor da unidade de origem podem iniciar o pedido.'
    };
  }
  return {
    allowed: true,
    viewOnly: false,
    reason: 'Permitido na unidade de origem.'
  };
}

/**
 * 2. Aprovar / Homologar Transferência
 * Operador: Não (apenas instrui) | Diretor do Estabelecimento / Provincial: Sim | Destino: Não
 */
export function canApproveTransfer(
  user: PnapUser,
  trf: TransferRecord
): TransferActionPermission {
  const role = user.assignments.role;
  if (isUserAtDestinationOnly(user, trf)) {
    return {
      allowed: false,
      viewOnly: true,
      reason: 'O Estabelecimento de Destino não aprova a transferência de origem.'
    };
  }
  if (!DIRECTOR_ROLES.includes(role)) {
    return {
      allowed: false,
      viewOnly: true,
      reason: 'Operador apenas instrui o processo; homologação exclusiva do Diretor.'
    };
  }
  if (!matchesEstablishmentScope(user, trf.originProvinceId, trf.originEstablishmentId)) {
    return {
      allowed: false,
      viewOnly: true,
      reason: 'Homologação reservada à Direção da unidade/província de origem ou Direção Geral.'
    };
  }
  return {
    allowed: true,
    viewOnly: false,
    reason: 'Direção autorizada a validar e assinar digitalmente o despacho.'
  };
}

/**
 * 3. Emitir Guia de Marcha (apenas após estado = Autorizada)
 * Operador (Controlo Penal / Secretaria): Sim | Diretor: Sim | Destino: Não
 */
export function canIssueMarchingOrder(
  user: PnapUser,
  trf: TransferRecord
): TransferActionPermission {
  const role = user.assignments.role;
  if (isUserAtDestinationOnly(user, trf)) {
    return {
      allowed: false,
      viewOnly: true,
      reason: 'Guia de Marcha é emitida exclusivamente pela unidade de origem.'
    };
  }
  if (![...PENAL_OPERATOR_ROLES, ...DIRECTOR_ROLES].includes(role)) {
    return {
      allowed: false,
      viewOnly: true,
      reason: 'Apenas Controlo Penal/Secretaria ou Direção de origem emitem a Guia de Marcha.'
    };
  }
  if (!matchesEstablishmentScope(user, trf.originProvinceId, trf.originEstablishmentId)) {
    return {
      allowed: false,
      viewOnly: true,
      reason: 'Sem competência na unidade de origem para emitir a Guia de Marcha.'
    };
  }
  if (!isTransferApprovedStatus(trf.status)) {
    return {
      allowed: false,
      viewOnly: true,
      reason: 'A Guia de Marcha só pode ser emitida após estado = Autorizada.'
    };
  }
  return {
    allowed: true,
    viewOnly: false,
    reason: 'Permitido emitir Guia de Marcha.'
  };
}

/**
 * 4. Registar Saída Física (Portaria) — altera estado para Em Trânsito sem baixar efetivo
 * Operador (Portaria / Controlo Penal / Secretaria): Sim | Diretor: Visualiza | Destino: Visualiza (Aguardando Receção)
 */
export function canRegisterPhysicalTransferExit(
  user: PnapUser,
  trf: TransferRecord
): TransferActionPermission {
  const role = user.assignments.role;
  if (isUserAtDestinationOnly(user, trf)) {
    return {
      allowed: false,
      viewOnly: true,
      reason: 'Visualiza · Aguardando saída da origem e receção no destino.'
    };
  }
  if (DIRECTOR_ROLES.includes(role) && role !== 'CENTRAL_ADMIN') {
    return {
      allowed: false,
      viewOnly: true,
      reason: 'Diretor apenas visualiza esta etapa; execução operacional da Portaria / Operador.'
    };
  }
  if (!GATE_AND_OPERATOR_ROLES.includes(role) && role !== 'CENTRAL_ADMIN') {
    return {
      allowed: false,
      viewOnly: true,
      reason: 'Registo físico de portaria reservado a Portaria / Controlo Penal.'
    };
  }
  if (!matchesEstablishmentScope(user, trf.originProvinceId, trf.originEstablishmentId)) {
    return {
      allowed: false,
      viewOnly: true,
      reason: 'Saída física só pode ser registada na portaria da unidade de origem.'
    };
  }
  if (trf.status !== 'GUIA_EMITIDA') {
    return {
      allowed: false,
      viewOnly: true,
      reason: 'Exige emissão prévia da Guia de Marcha antes da saída física na Portaria.'
    };
  }
  return {
    allowed: true,
    viewOnly: false,
    reason: 'Portaria/Operador autorizado a registar saída física para Em Trânsito.'
  };
}

/**
 * 5. Confirmar Receção (Check-in) — único ato que transfere efetivo da origem para o destino
 * Operador (origem): Não | Diretor (origem/provincial): Visualiza | Estabelecimento de Destino: Sim
 */
export function canConfirmTransferReception(
  user: PnapUser,
  trf: TransferRecord
): TransferActionPermission {
  const role = user.assignments.role;
  if (isUserAuthorizedAtDestination(user, trf)) {
    if (trf.status !== 'EM_TRANSITO' && trf.stage !== 'DISPATCHED') {
      return {
        allowed: false,
        viewOnly: true,
        reason: 'Visualiza · Aguardando saída física da unidade de origem (Em Trânsito).'
      };
    }
    return {
      allowed: true,
      viewOnly: false,
      reason: 'Estabelecimento de Destino autorizado a conferir identidade, guia, espólio e ativar vaga.'
    };
  }

  if (DIRECTOR_ROLES.includes(role)) {
    return {
      allowed: false,
      viewOnly: true,
      reason: 'Direção/Comando de origem apenas visualiza; Check-in exclusivo do Estabelecimento de Destino.'
    };
  }

  return {
    allowed: false,
    viewOnly: false,
    reason: 'Operador da unidade de origem não pode confirmar receção no destino.'
  };
}

/**
 * 6. Registar Ocorrência / Auto de Notícia
 * Operador (Chefe da Missão): Sim | Diretor: Sim | Estabelecimento de Destino: Sim
 */
export function canRegisterTransferIncident(
  user: PnapUser,
  trf: TransferRecord
): TransferActionPermission {
  const role = user.assignments.role;
  if (role === 'CENTRAL_ADMIN') {
    return { allowed: true, viewOnly: false, reason: 'Permitido (Direção Geral).' };
  }
  if (role === 'AUDITOR_INSPECTOR' || role === 'HEALTH_SPECIALIST' || role === 'REHABILITATION') {
    return {
      allowed: false,
      viewOnly: role === 'AUDITOR_INSPECTOR',
      reason: 'Perfil sem competência para lavrar Auto de Notícia de escolta.'
    };
  }
  const atOrigin = matchesEstablishmentScope(user, trf.originProvinceId, trf.originEstablishmentId);
  const atDest = matchesEstablishmentScope(
    user,
    trf.destinationProvinceId,
    trf.destinationEstablishmentId
  );
  if (atOrigin || atDest) {
    return {
      allowed: true,
      viewOnly: false,
      reason: 'Operador/Chefe da Missão, Diretor e Destino podem registar ocorrências de percurso.'
    };
  }
  return {
    allowed: false,
    viewOnly: false,
    reason: 'Utilizador fora do eixo origem-destino desta transferência.'
  };
}

export function generateDigitalSignatureHash(
  user: PnapUser,
  transferId: string,
  timestampIso: string
): string {
  const seed = `${user.uid}|${user.profile.badgeNumber || 'PNAP'}|${transferId}|${timestampIso}`;
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return `ASS-PNAP-${hash.toString(16).toUpperCase().padStart(8, '0')}`;
}

export function generateGuiaMarchaNumber(originProvinceId: string, now = new Date()): string {
  const year = now.getFullYear();
  const code = originProvinceId.slice(0, 3).toUpperCase();
  const seq = String(now.getTime()).slice(-4);
  return `GM-${code}-${year}-${seq}`;
}

export function generateDispatchOrderNumber(originProvinceId: string, now = new Date()): string {
  const year = now.getFullYear();
  const code = originProvinceId.slice(0, 3).toUpperCase();
  const seq = String(now.getTime()).slice(-4);
  return `DESP-${code}-${year}-${seq}`;
}
