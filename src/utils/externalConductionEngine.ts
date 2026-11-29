import type {
  CustodyState,
  DailyConductionBadge,
  EscortRiskLevel,
  ExternalConductionEquipment,
  ExternalConductionFurSnapshot,
  ExternalConductionIncompatibilityConflict,
  ExternalConductionRecord,
  ExternalConductionStatus,
  ExternalConductionType,
  ExternalConductionVehicle,
  Inmate,
  MovementType,
  PnapUser,
  ProvinceId,
  UserRole
} from '../types/pnap';

export const EXTERNAL_CONDUCTION_TYPE_LABELS: Record<ExternalConductionType, string> = {
  DILIGENCIA_JUDICIAL: 'Diligência Judicial (Tribunal / PGR / SIC)',
  SAUDE_EXTERNA: 'Saúde Externa (Consulta / Exames / Hospital)',
  ATO_CIVIL_URGENTE: 'Ato Civil Urgente (Registo / Funeral / Familiar)',
  TRABALHO_EXTERNO_CUSTODIA: 'Trabalho Externo sob Custódia (Brigada Laboral)'
};

export const ESCORT_RISK_LABELS: Record<EscortRiskLevel, string> = {
  BAIXO: 'Baixo Risco (Escolta Padrão)',
  MEDIO: 'Médio Risco (Escolta Reforçada)',
  ALTO_DESP: 'Alto Risco (DESP · Divisão Especial Segurança Penitenciária)'
};

export const EXTERNAL_CONDUCTION_STATUS_LABELS: Record<ExternalConductionStatus, string> = {
  RASCUNHO: 'Rascunho (Aguarda Homologação)',
  AUTORIZADA: 'Autorizada (Aguarda Saída Portaria)',
  EM_CONDUCAO: 'Em Condução Externa (Na Rua)',
  INTERNADO_HOSPITAL: 'Internado em Hospital Externo',
  CONCLUIDA: 'Concluída (Regresso Confirmado)',
  EVADIDO_PERCURSO: 'Evadido no Percurso (Incidente Crítico)',
  CANCELADA: 'Cancelada'
};

export const DAILY_CONDUCTION_BADGE_LABELS: Record<DailyConductionBadge, string> = {
  RASCUNHO: 'RASCUNHO',
  AGUARDANDO_SAIDA: 'AGUARDANDO SAÍDA',
  NA_RUA: 'NA RUA',
  HOSPITALIZADO: 'HOSPITALIZADO',
  ATRASO_RETORNO: 'ATRASO RETORNO',
  CONCLUIDA: 'CONCLUÍDA',
  EVADIDO_PERCURSO: 'EVADIDO NO PERCURSO',
  CANCELADA: 'CANCELADA'
};

export const DILIGENCE_RESULT_PRESETS: readonly string[] = [
  'Diligência realizada · Sem alteração processual',
  'Audiência / diligência adiada',
  'Consulta / exames concluídos · Regresso à unidade',
  'Alta médica hospitalar concedida',
  'Alteração da situação penal em audiência (Novo Mandado / Sentença)',
  'Jornada de trabalho externo concluída sem incidentes'
];

export interface ConductionPermissionResult {
  allowed: boolean;
  reason: string;
}

const CREATE_CONDUCTION_ROLES: readonly UserRole[] = [
  'PENAL_CONTROL',
  'HEALTH_SPECIALIST',
  'GATE_SECURITY',
  'OPERATIONAL_OFFICER',
  'ESTABLISHMENT_DIRECTOR',
  'PROVINCIAL_COMMAND',
  'CENTRAL_ADMIN'
];

/**
 * Regra 5 (Homologação):
 * RASCUNHO -> AUTORIZADA exige aprovação do Chefe de Segurança / Ordem Interna ou Diretor do EP.
 */
const AUTHORIZE_CONDUCTION_ROLES: readonly UserRole[] = [
  'GATE_SECURITY',
  'OPERATIONAL_OFFICER',
  'ESTABLISHMENT_DIRECTOR',
  'PROVINCIAL_COMMAND',
  'CENTRAL_ADMIN'
];

function matchesConductionScope(
  user: PnapUser,
  provinceId: ProvinceId | string,
  establishmentId?: string
): boolean {
  const role = user.assignments.role;
  if (role === 'CENTRAL_ADMIN') return true;
  if (user.assignments.assignedProvinceId !== provinceId) return false;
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

export function canCreateExternalConduction(
  user: PnapUser,
  provinceId: ProvinceId | string,
  establishmentId?: string
): ConductionPermissionResult {
  if (!matchesConductionScope(user, provinceId, establishmentId)) {
    return { allowed: false, reason: 'Sem jurisdição territorial nesta unidade prisional.' };
  }
  if (!CREATE_CONDUCTION_ROLES.includes(user.assignments.role)) {
    return {
      allowed: false,
      reason: 'Perfil sem competência para instruir pedido de condução externa.'
    };
  }
  return { allowed: true, reason: 'Autorizado a instruir condução externa.' };
}

export function canAuthorizeExternalConduction(
  user: PnapUser,
  provinceId: ProvinceId | string,
  establishmentId?: string
): ConductionPermissionResult {
  if (!matchesConductionScope(user, provinceId, establishmentId)) {
    return { allowed: false, reason: 'Sem jurisdição territorial nesta unidade prisional.' };
  }
  if (!AUTHORIZE_CONDUCTION_ROLES.includes(user.assignments.role)) {
    return {
      allowed: false,
      reason:
        'Trava Legal (Homologação): Apenas o Chefe de Segurança / Ordem Interna ou o Diretor do EP pode autorizar escolta (RASCUNHO -> AUTORIZADA).'
    };
  }
  return {
    allowed: true,
    reason: 'Homologação permitida por Ordem Interna / Direção.'
  };
}

export function resolveEffectiveCustodyForConduction(inmate: Inmate): CustodyState {
  if (inmate.custodyState) return inmate.custodyState;
  switch (inmate.currentStatus) {
    case 'TRANSFERIDO':
      return 'EM_TRANSITO_TRANSFERENCIA';
    case 'LIBERTADO':
      return 'LIBERTADO';
    case 'EVADIDO':
      return 'EVADIDO';
    case 'FALECIDO':
      return 'FALECIDO';
    default:
      return 'ATIVO_NA_UNIDADE';
  }
}

export function isTemporarilyAbsentInExternalConduction(custodyState?: CustodyState): boolean {
  return (
    custodyState === 'EM_DILIGENCIA_EXTERNA' ||
    custodyState === 'HOSPITALIZADO_EXTERNO' ||
    custodyState === 'EM_ATIVIDADE_PRODUTIVA_EXTERNA'
  );
}

export function buildConductionFurSnapshot(inmate: Inmate): ExternalConductionFurSnapshot {
  const activeCycle =
    (inmate.admissionCycles || []).find((c) => c.status === 'ATIVO') ||
    (inmate.admissionCycles || [])[0];
  const internamentoId =
    activeCycle?.cycleId || inmate.admission?.admissionId || `INT-${inmate.inmateId}`;
  return {
    inmateId: inmate.inmateId,
    internamentoId,
    fullName: inmate.profile.fullName,
    matricula: inmate.profile.matricula,
    biNumber: inmate.profile.biNumber,
    photoUrl: inmate.profile.photoUrl,
    cellId: inmate.cellId,
    pavilionId: inmate.pavilionId,
    blockId: inmate.blockId,
    legalStatus: inmate.consolidatedLegalStatus || inmate.legal.legalStatus,
    crimeCategory: inmate.legal.crimeCategory
  };
}

/**
 * Regra 3 (Incompatibilidade na Viatura):
 * Verifica coarguidosIds e inimigosDeclaradosIds entre múltiplas FURs na mesma viatura/condução.
 */
export function checkVehicleIncompatibility(
  inmates: Inmate[]
): {
  hasConflict: boolean;
  conflicts: ExternalConductionIncompatibilityConflict[];
} {
  const conflicts: ExternalConductionIncompatibilityConflict[] = [];
  for (let i = 0; i < inmates.length; i++) {
    for (let j = i + 1; j < inmates.length; j++) {
      const a = inmates[i];
      const b = inmates[j];
      const aCoarg = a.rehabilitation?.coarguidosIds || [];
      const bCoarg = b.rehabilitation?.coarguidosIds || [];
      if (aCoarg.includes(b.inmateId) || bCoarg.includes(a.inmateId)) {
        conflicts.push({
          inmateAId: a.inmateId,
          inmateAName: a.profile.fullName,
          inmateBId: b.inmateId,
          inmateBName: b.profile.fullName,
          reason: 'COARGUIDOS'
        });
      }
      const aEnem = a.rehabilitation?.inimigosDeclaradosIds || [];
      const bEnem = b.rehabilitation?.inimigosDeclaradosIds || [];
      if (aEnem.includes(b.inmateId) || bEnem.includes(a.inmateId)) {
        conflicts.push({
          inmateAId: a.inmateId,
          inmateAName: a.profile.fullName,
          inmateBId: b.inmateId,
          inmateBName: b.profile.fullName,
          reason: 'INIMIGOS_DECLARADOS'
        });
      }
    }
  }
  return { hasConflict: conflicts.length > 0, conflicts };
}

/**
 * Regra 4 (Cálculo de Efetivo Mínimo & SLA 24h):
 * - Alerta se COUNT(agentes_escolta_ids) < COUNT(furs_conduzidas)
 * - Alerta se nivel_risco_escolta == ALTO_DESP sem acionamento da escolta especial (DESP)
 * - Alerta se !urgencia e antecedência < 24h
 */
export function evaluateEscortStrength(params: {
  furCount: number;
  agentesEscoltaIds: string[];
  nivelRiscoEscolta: EscortRiskLevel;
  despAcionada?: boolean;
  urgencia: boolean;
  dataHoraSaidaPrevista?: string;
  nowIso?: string;
}): {
  alerts: string[];
  insufficientAgents: boolean;
  missingDespActivation: boolean;
  sla24hAlert: boolean;
} {
  const alerts: string[] = [];
  const cleanAgents = Array.from(new Set(params.agentesEscoltaIds.map((id) => id.trim()).filter(Boolean)));
  const insufficientAgents = params.furCount > 0 && cleanAgents.length < params.furCount;
  if (insufficientAgents) {
    alerts.push(
      `Alerta de Efetivo Mínimo: ${cleanAgents.length} agente(s) para ${params.furCount} recluso(s) conduzido(s) (recomenda-se rácio mínimo 1:1).`
    );
  }
  const missingDespActivation =
    params.nivelRiscoEscolta === 'ALTO_DESP' && !params.despAcionada;
  if (missingDespActivation) {
    alerts.push(
      'Alerta ALTO_DESP: Nível de risco ALTO exige acionamento formal da Divisão Especial de Segurança Penitenciária (DESP).'
    );
  }

  let sla24hAlert = false;
  if (!params.urgencia && params.dataHoraSaidaPrevista) {
    const nowMs = params.nowIso ? Date.parse(params.nowIso) : Date.now();
    const depMs = Date.parse(params.dataHoraSaidaPrevista);
    if (Number.isFinite(nowMs) && Number.isFinite(depMs)) {
      const hoursAhead = (depMs - nowMs) / 3600000;
      if (hoursAhead < 24) {
        sla24hAlert = true;
        alerts.push(
          'SLA 24h (NEP Art. 47.º/50.º): Saída prevista com menos de 24h de antecedência sem marcação de Urgência.'
        );
      }
    }
  }

  return { alerts, insufficientAgents, missingDespActivation, sla24hAlert };
}

export interface ValidateExternalConductionInput {
  tipo: ExternalConductionType;
  urgencia: boolean;
  medicalPostAttestedBy?: string;
  destinoEntidade: string;
  documentoRequisitorioRef?: string;
  dataHoraSaidaPrevista: string;
  dataHoraRetornoPrevista: string;
  nivelRiscoEscolta: EscortRiskLevel;
  despAcionada?: boolean;
  chefeEscoltaId: string;
  agentesEscoltaIds: string[];
  viaturas: ExternalConductionVehicle[];
  armamentoEquipamento?: Partial<ExternalConductionEquipment>;
  separacaoViaturaConfirmada?: boolean;
}

export interface ExternalConductionValidationResult {
  valid: boolean;
  blockedReasons: string[];
  alerts: string[];
  conflicts: ExternalConductionIncompatibilityConflict[];
}

const OPEN_CONDUCTION_STATUSES: readonly ExternalConductionStatus[] = [
  'RASCUNHO',
  'AUTORIZADA',
  'EM_CONDUCAO',
  'INTERNADO_HOSPITAL'
];

/**
 * Executa todas as Travas Legais (Hard Blocks 1, 2, 3) e alertas operacionais (Regra 4).
 */
export function validateExternalConductionSubmission(params: {
  inmates: Inmate[];
  existingConductions?: ExternalConductionRecord[];
  excludeConducaoId?: string;
  input: ValidateExternalConductionInput;
  nowIso?: string;
}): ExternalConductionValidationResult {
  const { inmates, input } = params;
  const blockedReasons: string[] = [];

  if (!inmates || inmates.length === 0) {
    blockedReasons.push('Selecione pelo menos uma FUR para a condução externa.');
  } else {
    const estIds = Array.from(new Set(inmates.map((i) => i.establishmentId)));
    if (estIds.length > 1) {
      blockedReasons.push(
        'Todas as FURs agrupadas na mesma condução devem pertencer ao mesmo estabelecimento prisional.'
      );
    }

    // Hard Block 1: Estado da FUR == INTERNADO_ATIVO (ATIVO_NA_UNIDADE)
    for (const inm of inmates) {
      const custody = resolveEffectiveCustodyForConduction(inm);
      if (custody !== 'ATIVO_NA_UNIDADE') {
        blockedReasons.push(
          `Bloqueio Legal (Regra 1 · Estado da FUR): ${inm.profile.fullName} (${inm.profile.matricula}) encontra-se em "${custody}". Apenas reclusos em ATIVO_NA_UNIDADE (INTERNADO_ATIVO) podem ser conduzidos.`
        );
      }

      if (params.existingConductions && params.existingConductions.length > 0) {
        const conflictOpen = params.existingConductions.find(
          (c) =>
            c.conducaoId !== params.excludeConducaoId &&
            OPEN_CONDUCTION_STATUSES.includes(c.status) &&
            (c.furIds?.includes(inm.inmateId) || c.furId === inm.inmateId)
        );
        if (conflictOpen) {
          blockedReasons.push(
            `Bloqueio Legal (Regra 1): ${inm.profile.fullName} já possui condução externa em aberto (${conflictOpen.conducaoId} · ${conflictOpen.status}).`
          );
        }
      }
    }
  }

  // Hard Block 2: Título Requisitório Obrigatório (exceto SAUDE_EXTERNA com urgencia == TRUE atestada pelo Posto Médico)
  const hasDocRef = Boolean(input.documentoRequisitorioRef?.trim());
  const isEmergencyMedicalExemption =
    input.tipo === 'SAUDE_EXTERNA' &&
    input.urgencia === true &&
    Boolean(input.medicalPostAttestedBy?.trim());
  if (!hasDocRef && !isEmergencyMedicalExemption) {
    if (input.tipo === 'SAUDE_EXTERNA' && input.urgencia) {
      blockedReasons.push(
        'Bloqueio Legal (Regra 2): Saúde Externa de Urgência sem Guia/Requisição exige atestação nominal pelo Posto Médico.'
      );
    } else {
      blockedReasons.push(
        'Bloqueio Legal (Regra 2): Título requisitório (Mandado / Requisição / Guia Médica) é obrigatório.'
      );
    }
  }

  // Hard Block 3: Regra de Incompatibilidade na Viatura (Coarguidos / Inimigos Declarados)
  const { hasConflict, conflicts } = checkVehicleIncompatibility(inmates);
  if (hasConflict && !input.separacaoViaturaConfirmada) {
    const pairSummary = conflicts
      .map((c) => `${c.inmateAName} vs ${c.inmateBName} (${c.reason})`)
      .join('; ');
    blockedReasons.push(
      `Bloqueio Legal (Regra 3 · Incompatibilidade na Viatura): Conflito detetado entre FURs agrupadas [${pairSummary}]. Exige confirmação de separação física em viatura (separacao_viatura_confirmada = TRUE).`
    );
  }

  // Campos estruturais mínimos do modelo
  if (!input.destinoEntidade?.trim()) {
    blockedReasons.push('Informe a entidade de destino (ex: Tribunal da Comarca / Hospital Central).');
  }
  if (!input.dataHoraSaidaPrevista?.trim() || !input.dataHoraRetornoPrevista?.trim()) {
    blockedReasons.push('Informe a data/hora prevista de saída e de retorno.');
  } else {
    const depMs = Date.parse(input.dataHoraSaidaPrevista);
    const retMs = Date.parse(input.dataHoraRetornoPrevista);
    if (Number.isFinite(depMs) && Number.isFinite(retMs) && retMs < depMs) {
      blockedReasons.push('A data/hora prevista de retorno não pode ser anterior à saída prevista.');
    }
  }
  if (!input.chefeEscoltaId?.trim()) {
    blockedReasons.push('Selecione ou identifique o Chefe da Escolta.');
  }
  const cleanVehicles = (input.viaturas || []).filter(
    (v) => v.matricula?.trim() && v.tipo?.trim()
  );
  if (cleanVehicles.length === 0) {
    blockedReasons.push('Informe pelo menos uma viatura (matrícula e tipo) para a escolta.');
  }

  // Regra 4: Cálculo de Efetivo Mínimo + SLA 24h (Alertas operacionais)
  const strength = evaluateEscortStrength({
    furCount: inmates.length,
    agentesEscoltaIds: input.agentesEscoltaIds || [],
    nivelRiscoEscolta: input.nivelRiscoEscolta,
    despAcionada: input.despAcionada,
    urgencia: input.urgencia,
    dataHoraSaidaPrevista: input.dataHoraSaidaPrevista,
    nowIso: params.nowIso
  });

  return {
    valid: blockedReasons.length === 0,
    blockedReasons,
    alerts: strength.alerts,
    conflicts
  };
}

export function computeDailyConductionBadge(
  conduction: ExternalConductionRecord,
  nowIso?: string
): DailyConductionBadge {
  switch (conduction.status) {
    case 'RASCUNHO':
      return 'RASCUNHO';
    case 'AUTORIZADA':
      return 'AGUARDANDO_SAIDA';
    case 'INTERNADO_HOSPITAL':
      return 'HOSPITALIZADO';
    case 'CONCLUIDA':
      return 'CONCLUIDA';
    case 'EVADIDO_PERCURSO':
      return 'EVADIDO_PERCURSO';
    case 'CANCELADA':
      return 'CANCELADA';
    case 'EM_CONDUCAO': {
      const nowMs = nowIso ? Date.parse(nowIso) : Date.now();
      const dueMs = Date.parse(conduction.dataHoraRetornoPrevista);
      if (Number.isFinite(nowMs) && Number.isFinite(dueMs) && nowMs > dueMs) {
        return 'ATRASO_RETORNO';
      }
      return 'NA_RUA';
    }
  }
}

export function resolveCustodyStateOnConductionDepart(tipo: ExternalConductionType): CustodyState {
  if (tipo === 'TRABALHO_EXTERNO_CUSTODIA') {
    return 'EM_ATIVIDADE_PRODUTIVA_EXTERNA';
  }
  return 'EM_DILIGENCIA_EXTERNA';
}

export function resolveMovementTypeOnConductionDepart(tipo: ExternalConductionType): MovementType {
  if (tipo === 'TRABALHO_EXTERNO_CUSTODIA') {
    return 'SAIDA_ATIVIDADE_PRODUTIVA';
  }
  return 'SAIDA_DILIGENCIA';
}

export function resolveMovementTypeOnConductionReturn(
  conduction: ExternalConductionRecord
): MovementType {
  if (conduction.status === 'INTERNADO_HOSPITAL') {
    return 'RETORNO_HOSPITAL';
  }
  if (conduction.tipo === 'TRABALHO_EXTERNO_CUSTODIA') {
    return 'RETORNO_ATIVIDADE_PRODUTIVA';
  }
  return 'RETORNO_DILIGENCIA';
}

export function generateConductionGuideNumber(provinceId: string): string {
  const prefix = provinceId.slice(0, 3).toUpperCase();
  const year = new Date().getFullYear();
  const seq = String(Math.floor(1000 + Math.random() * 9000));
  return `GC-${prefix}-${year}-${seq}`;
}
