import type {
  DeathApparentCause,
  EscapeModality,
  ExitChecklistData,
  ExitModality,
  Inmate,
  JudicialProcess,
  LegalStatus,
  PnapUser,
  ProvinceId,
  ReleaseRecord,
  ReleaseWorkflowStage,
  UserRole
} from '../types/pnap';
import {
  PREVENTIVE_PHASE_LIMITS,
  computePreventiveDetentionEvaluation,
  diffDaysIso,
  evaluateInmatePenalDeadlinesSummary,
  todayIsoDate
} from './penalDeadlinesEngine';
import { classifyCrimeForParoleEligibility } from '../domain/penalEligibility';

export interface ExitActionPermission {
  allowed: boolean;
  viewOnly?: boolean;
  reason: string;
}

export const DEFINITIVE_SOLTURA_MODALITIES: readonly ExitModality[] = [
  'CUMPRIMENTO_PENA',
  'LIBERDADE_CONDICIONAL',
  'LIBERDADE_PROVISORIA',
  'ABSOLVICAO',
  'INDULTO',
  'PAGAMENTO_MULTA',
  'EXPULSAO_JUDICIAL'
];

export const EXIT_MODALITY_LABELS: Record<ExitModality, string> = {
  CUMPRIMENTO_PENA: 'Cumprimento Integral da Pena',
  LIBERDADE_CONDICIONAL: 'Liberdade Condicional',
  LIBERDADE_PROVISORIA: 'Liberdade Provisória / Revogação Preventiva',
  ABSOLVICAO: 'Absolvição / Arquivamento',
  INDULTO: 'Indulto, Comutação ou Amnistia',
  PAGAMENTO_MULTA: 'Pagamento de Multa / Indemnização',
  EXPULSAO_JUDICIAL: 'Expulsão Judicial (Entrega ao SME)',
  PASSE_EXTRAPENAL: 'Licença / Passe Extrapenal (Saída Temporária)',
  TRANSFERENCIA: 'Transferência Física',
  EVASAO: 'Evasão / Fuga',
  OBITO: 'Óbito Confirmado'
};

export const RELEASE_WORKFLOW_STAGE_LABELS: Record<ReleaseWorkflowStage, string> = {
  SOLTURA_INSTRUIDA_AGUARDA_ASSINATURA: 'Instruída · Aguarda Assinatura do Diretor',
  LIBERTADO_MANTIDO_OUTRO_PROCESSO: 'Cadeia a Cadeia · Mantido noutro Processo',
  SOLTURA_HOMOLOGADA_CONCLUIDA: 'Guia Assinada · Soltura Concluída',
  EVASAO_REGISTADA_AGUARDA_HOMOLOGACAO: 'Evasão Registada · Aguarda Homologação PGR/PN',
  EVASAO_HOMOLOGADA: 'Evasão Homologada · Ativo p/ Captura',
  OBITO_ATESTADO_SAUDE_PENDENTE: 'Aguarda Atestado Médico (Saúde)',
  OBITO_ATESTADO_AGUARDA_OFICIOS: 'Atestado Médico OK · Aguarda Ofícios & Espólio',
  OBITO_CONCLUIDO: 'Óbito Encerrado (Tribunal / Registo Civil)'
};

export const ESCAPE_MODALITY_LABELS: Record<EscapeModality, string> = {
  INTERIOR_ESTABELECIMENTO: 'Interior do Estabelecimento Prisional',
  CONDUCAO_EXTERNA: 'Durante Condução Externa (Tribunal / Hospital / Transferência)',
  NAO_REGRESSO_LICENCA: 'Não Regresso de Licença de Saída (após prazo de tolerância)'
};

export const DEATH_CAUSE_LABELS: Record<DeathApparentCause, string> = {
  MORTE_NATURAL: 'Morte Natural / Doença',
  ACIDENTE: 'Acidente (Laboral ou Fortuito)',
  SUICIDIO: 'Suicídio / Autoagressão',
  HOMICIDIO: 'Homicídio / Agressão por Terceiros'
};

const PENAL_CONTROL_ROLES: readonly UserRole[] = [
  'PENAL_CONTROL',
  'OPERATIONAL_OFFICER',
  'CENTRAL_ADMIN'
];

const INTERNAL_ORDER_AND_PENAL_ROLES: readonly UserRole[] = [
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

function matchesReleaseScope(
  user: PnapUser,
  provinceId?: ProvinceId | string,
  establishmentId?: string
): boolean {
  const role = user.assignments.role;
  if (role === 'CENTRAL_ADMIN') return true;
  if (provinceId && user.assignments.assignedProvinceId !== provinceId) return false;
  if (
    (role === 'PROVINCIAL_COMMAND' || role === 'AUDITOR_INSPECTOR') &&
    !user.assignments.assignedEstablishmentId
  ) {
    return true;
  }
  if (
    establishmentId &&
    user.assignments.assignedEstablishmentId &&
    user.assignments.assignedEstablishmentId !== establishmentId
  ) {
    return false;
  }
  return true;
}

/**
 * Matriz de Permissões:
 * 1) Instruir Soltura (Anexar Mandado): Controlo Penal / Secretaria = Sim; Diretor = Sim; Saúde = Não.
 */
export function canInstructLegalRelease(
  user: PnapUser,
  provinceId?: ProvinceId | string,
  establishmentId?: string
): ExitActionPermission {
  const role = user.assignments.role;
  if (!matchesReleaseScope(user, provinceId, establishmentId)) {
    return { allowed: false, reason: 'Sem jurisdição territorial nesta unidade.' };
  }
  if (PENAL_CONTROL_ROLES.includes(role) || DIRECTOR_ROLES.includes(role)) {
    return { allowed: true, reason: 'Controlo Penal / Direção habilitado a instruir soltura.' };
  }
  return {
    allowed: false,
    reason: 'Apenas Controlo Penal / Secretaria ou Direção podem instruir solturas.'
  };
}

/**
 * Matriz de Permissões:
 * 2) Validar e Assinar Guia de Soltura: Diretor = Sim (ou Chefe de Controlo Penal com delegação explícita); Controlo Penal comum = Não (apenas prepara).
 */
export function canValidateAndSignReleaseGuide(
  user: PnapUser,
  provinceId?: ProvinceId | string,
  establishmentId?: string,
  delegatedByDirectorRef?: string
): ExitActionPermission {
  const role = user.assignments.role;
  if (!matchesReleaseScope(user, provinceId, establishmentId)) {
    return { allowed: false, reason: 'Sem jurisdição territorial nesta unidade.' };
  }
  if (DIRECTOR_ROLES.includes(role)) {
    return {
      allowed: true,
      reason: 'Diretor / Comando autorizado a validar e assinar Guia de Soltura.'
    };
  }
  if (role === 'PENAL_CONTROL' && Boolean(delegatedByDirectorRef?.trim())) {
    return {
      allowed: true,
      reason: `Chefe de Controlo Penal autorizado por delegação (${delegatedByDirectorRef?.trim()}).`
    };
  }
  return {
    allowed: false,
    reason: 'Validar e assinar Guia de Soltura é exclusivo do Diretor do Estabelecimento (ou delegação expressa).'
  };
}

/**
 * Matriz de Permissões:
 * 3) Registar Evasão & Emitir Alerta: Ordem Interna / Controlo Penal = Sim; Diretor = Sim; Saúde = Não.
 */
export function canRegisterEscapeAndAlert(
  user: PnapUser,
  provinceId?: ProvinceId | string,
  establishmentId?: string
): ExitActionPermission {
  const role = user.assignments.role;
  if (!matchesReleaseScope(user, provinceId, establishmentId)) {
    return { allowed: false, reason: 'Sem jurisdição territorial nesta unidade.' };
  }
  if (INTERNAL_ORDER_AND_PENAL_ROLES.includes(role) || DIRECTOR_ROLES.includes(role)) {
    return {
      allowed: true,
      reason: 'Ordem Interna / Controlo Penal / Direção autorizado a registar evasão e emitir alerta.'
    };
  }
  return {
    allowed: false,
    reason: 'Registo de evasão reservado à Ordem Interna, Controlo Penal ou Direção.'
  };
}

/**
 * Matriz de Permissões:
 * 4) Homologar Comunicação à PGR / PN (Evasão): Diretor = Sim.
 */
export function canHomologateEscapeCommunication(
  user: PnapUser,
  provinceId?: ProvinceId | string,
  establishmentId?: string
): ExitActionPermission {
  const role = user.assignments.role;
  if (!matchesReleaseScope(user, provinceId, establishmentId)) {
    return { allowed: false, reason: 'Sem jurisdição territorial nesta unidade.' };
  }
  if (DIRECTOR_ROLES.includes(role)) {
    return {
      allowed: true,
      reason: 'Direção autorizada a homologar comunicação de evasão à PGR / Polícia Nacional.'
    };
  }
  return {
    allowed: false,
    reason: 'Homologação de comunicação à PGR/PN exclusiva do Diretor do Estabelecimento.'
  };
}

/**
 * Matriz de Permissões:
 * 5) Atestar Óbito & Dados Clínicos: Saúde / Médico = Sim (anexa certificado médico); Diretor = Visualiza; Controlo Penal = Não.
 */
export function canAttestDeathMedical(
  user: PnapUser,
  provinceId?: ProvinceId | string,
  establishmentId?: string
): ExitActionPermission {
  const role = user.assignments.role;
  if (!matchesReleaseScope(user, provinceId, establishmentId)) {
    return { allowed: false, reason: 'Sem jurisdição territorial nesta unidade.' };
  }
  if (role === 'HEALTH_SPECIALIST') {
    return {
      allowed: true,
      reason: 'Médico / Saúde autorizado a atestar óbito e anexar certificado clínico.'
    };
  }
  if (DIRECTOR_ROLES.includes(role) || role === 'AUDITOR_INSPECTOR') {
    return {
      allowed: false,
      viewOnly: true,
      reason: 'Direção visualiza o atestado médico de óbito (emissão exclusiva de Saúde/Médico).'
    };
  }
  return {
    allowed: false,
    reason: 'Atestado de óbito e dados clínicos são exclusivos de Saúde / Médico.'
  };
}

/**
 * Matriz de Permissões:
 * 6) Comunicar Óbito ao Tribunal, PGR, Registo Civil e Família / Auto Espólio: Controlo Penal = Sim; Diretor = Sim; Saúde = Não.
 */
export function canFinalizeDeathCommunications(
  user: PnapUser,
  provinceId?: ProvinceId | string,
  establishmentId?: string
): ExitActionPermission {
  const role = user.assignments.role;
  if (!matchesReleaseScope(user, provinceId, establishmentId)) {
    return { allowed: false, reason: 'Sem jurisdição territorial nesta unidade.' };
  }
  if (PENAL_CONTROL_ROLES.includes(role) || DIRECTOR_ROLES.includes(role)) {
    return {
      allowed: true,
      reason: 'Controlo Penal / Direção habilitado para ofícios judiciais, família e auto de espólio.'
    };
  }
  return {
    allowed: false,
    reason: 'Comunicação oficial e auto de espólio de óbito são competência do Controlo Penal / Direção.'
  };
}

/**
 * Trava 2: Autenticação do Mandado de Soltura
 * Exige mandado assinado e carimbado anexado (salvo Cumprimento Integral da Pena ou Excesso de Prisão Preventiva declarado).
 */
export function validateWarrantRequirementForRelease(
  modality: ExitModality,
  checklist?: ExitChecklistData
): { valid: boolean; message?: string } {
  if (!DEFINITIVE_SOLTURA_MODALITIES.includes(modality)) {
    return { valid: true };
  }
  if (modality === 'CUMPRIMENTO_PENA' || checklist?.excessPreventiveDetentionDeclared) {
    return { valid: true };
  }
  if (!checklist?.warrantSignedAndStamped || !checklist?.warrantAttachmentRef?.trim()) {
    return {
      valid: false,
      message:
        'Bloqueio Legal: anexe e confirme o Mandado de Soltura assinado e carimbado pela autoridade competente (dispensado apenas em cumprimento integral ou excesso declarado de prisão preventiva).'
    };
  }
  if (modality === 'EXPULSAO_JUDICIAL' && !checklist?.smeHandoverUnit?.trim()) {
    return {
      valid: false,
      message:
        'Expulsão Judicial exige identificação da unidade/posto do SME para entrega do cidadão estrangeiro.'
    };
  }
  return { valid: true };
}

/**
 * Trava 1 ("Cadeia a Cadeia"): verifica outros processos ativos na mesma FUR.
 */
export function detectOtherActiveProcesses(
  processes: JudicialProcess[],
  extinguishProcessId?: string
): {
  targetProcess?: JudicialProcess;
  remainingActive: JudicialProcess[];
} {
  const active = processes.filter((p) => p.isActive && p.legalStatus !== 'EXTINTO');
  const targetProcess =
    (extinguishProcessId ? active.find((p) => p.processId === extinguishProcessId) : active[0]) ||
    active[0];
  const remainingActive = targetProcess
    ? active.filter((p) => p.processId !== targetProcess.processId)
    : active;
  return { targetProcess, remainingActive };
}

export interface ChainReleaseLockResult {
  allowedForProcessExtinction: boolean;
  allowedForFullFreedom: boolean;
  resultingMode: 'NON_DEFINITIVE' | 'SOLTURA_DEFINITIVA' | 'MANTIDO_OUTRO_PROCESSO';
  targetProcess?: JudicialProcess;
  remainingActive: JudicialProcess[];
  aOrdemBlockingProcesses: JudicialProcess[];
  blockingReason?: string;
}

/**
 * Distingue "processo ativo" de "título de detenção prisional válido" (mandado, guia de execução ou despacho de preventiva).
 * Processos com TIR/Caução ou sem título privativo de liberdade não mantêm custódia física isoladamente.
 */
export function hasValidDetentionTitle(proc: JudicialProcess): {
  valid: boolean;
  titleType?: 'MANDADO_DETENCAO' | 'GUIA_EXECUCAO' | 'DESPACHO_PREVENTIVA';
  reason?: string;
} {
  if (!proc.isActive || proc.legalStatus === 'EXTINTO' || proc.processPhaseStatus === 'ABSORVIDO_CUMULO') {
    return { valid: false, reason: 'Processo extinto ou absorvido em cúmulo.' };
  }
  if (proc.medidaCoacao === 'TERMO_IDENTIDADE_RESIDENCIA' || proc.medidaCoacao === 'CAUCAO') {
    return {
      valid: false,
      reason: `Medida de coação (${proc.medidaCoacao}) não privativa de liberdade — sem título de detenção prisional.`
    };
  }
  if (proc.legalStatus === 'CONDENADO' || proc.legalStatus === 'TRANSITO_EM_JULGADO') {
    const hasExecTitle = Boolean(
      proc.guiaExecucaoRef?.trim() ||
        proc.transitoEmJulgado?.guiaExecucaoRef?.trim() ||
        proc.sentenceAcordaoNumber?.trim() ||
        proc.detentionTitleRef?.trim() ||
        proc.transitDate?.trim() ||
        proc.decisionsHistory?.some((d) =>
          ['TRANSITO', 'SENTENCA_1A', 'MANDADO', 'REGISTO_INICIAL'].includes(d.kind)
        )
    );
    if (!hasExecTitle) {
      return {
        valid: false,
        reason: 'Processo condenatório ativo sem guia de execução, acórdão ou título de detenção válido.'
      };
    }
    return { valid: true, titleType: 'GUIA_EXECUCAO' };
  }
  const hasPreventiveTitle = Boolean(
    proc.detentionTitleRef?.trim() ||
      proc.maintenanceDispatchRef?.trim() ||
      proc.excessJudgeDecisionRef?.trim() ||
      proc.complexityDispatchRef?.trim() ||
      proc.initialDetentionDate?.trim() ||
      proc.decisionsHistory?.some((d) =>
        ['MANDADO', 'REGISTO_INICIAL', 'DESPACHO_FASE', 'DECISAO_FASE'].includes(d.kind)
      )
  );
  if (!hasPreventiveTitle) {
    return {
      valid: false,
      reason: 'Processo preventivo ativo sem mandado de detenção ou despacho judicial de prisão preventiva.'
    };
  }
  return {
    valid: true,
    titleType: proc.medidaCoacao === 'PRISAO_PREVENTIVA' ? 'DESPACHO_PREVENTIVA' : 'MANDADO_DETENCAO'
  };
}

/**
 * Trava de Soltura Cadeia-a-Cadeia:
 * Valida mandado (não revogação, vigência, autoridade emissora, compatibilidade com recluso/processo alvo),
 * recurso pendente e existência de outros processos ativos com título de detenção válido (especialmente 'À Ordem').
 * Impede soltura para liberdade plena enquanto subsistirem títulos de detenção ativos não extintos.
 */
export function validateChainReleaseLock(
  processes: JudicialProcess[],
  input: {
    modality: ExitModality;
    inmateId?: string;
    extinguishProcessId?: string;
    checklist?: ExitChecklistData;
    warrantNumber?: string;
    warrantIssuerAuthority?: string;
    warrantValidUntil?: string;
    warrantTargetProcessId?: string;
    warrantTargetInmateId?: string;
    warrantRevoked?: boolean;
    warrantStatus?: 'VALIDO' | 'REVOGADO';
    referenceDateIso?: string;
  }
): ChainReleaseLockResult {
  if (!DEFINITIVE_SOLTURA_MODALITIES.includes(input.modality)) {
    return {
      allowedForProcessExtinction: true,
      allowedForFullFreedom: false,
      resultingMode: 'NON_DEFINITIVE',
      remainingActive: processes.filter((p) => p.isActive && p.legalStatus !== 'EXTINTO'),
      aOrdemBlockingProcesses: []
    };
  }

  const active = processes.filter((p) => p.isActive && p.legalStatus !== 'EXTINTO');
  if (input.extinguishProcessId && active.length > 0) {
    const matched = active.find((p) => p.processId === input.extinguishProcessId);
    if (!matched) {
      return {
        allowedForProcessExtinction: false,
        allowedForFullFreedom: false,
        resultingMode: 'MANTIDO_OUTRO_PROCESSO',
        remainingActive: active,
        aOrdemBlockingProcesses: active.filter(
          (p) => p.processRole === 'A_ORDEM' && hasValidDetentionTitle(p).valid
        ),
        blockingReason: `Processo alvo (${input.extinguishProcessId}) não se encontra ativo nesta FUR para extinção.`
      };
    }
  }

  const { targetProcess, remainingActive } = detectOtherActiveProcesses(
    processes,
    input.extinguishProcessId
  );
  const remainingCustodialTitles = remainingActive.filter((p) => hasValidDetentionTitle(p).valid);
  const aOrdemBlockingProcesses = remainingCustodialTitles.filter(
    (p) => p.processRole === 'A_ORDEM'
  );
  const blockResultMode: ChainReleaseLockResult['resultingMode'] =
    remainingCustodialTitles.length > 0 ? 'MANTIDO_OUTRO_PROCESSO' : 'SOLTURA_DEFINITIVA';

  // Validar não revogação do mandado
  if (
    input.warrantRevoked === true ||
    input.warrantStatus === 'REVOGADO' ||
    input.checklist?.warrantRevoked === true ||
    input.checklist?.warrantStatus === 'REVOGADO'
  ) {
    return {
      allowedForProcessExtinction: false,
      allowedForFullFreedom: false,
      resultingMode: blockResultMode,
      targetProcess,
      remainingActive: remainingCustodialTitles,
      aOrdemBlockingProcesses,
      blockingReason:
        'Bloqueio Legal: mandado/ordem de soltura REVOGADO não autoriza extinção nem soltura.'
    };
  }

  // Validar compatibilidade com recluso alvo
  const warrantTargetInmate = (
    input.warrantTargetInmateId ||
    input.checklist?.warrantTargetInmateId ||
    ''
  ).trim();
  const expectedInmateId = (input.inmateId || targetProcess?.inmateId || '').trim();
  if (warrantTargetInmate && expectedInmateId && warrantTargetInmate !== expectedInmateId) {
    return {
      allowedForProcessExtinction: false,
      allowedForFullFreedom: false,
      resultingMode: blockResultMode,
      targetProcess,
      remainingActive: remainingCustodialTitles,
      aOrdemBlockingProcesses,
      blockingReason: `Bloqueio Legal: mandado emitido para a FUR ${warrantTargetInmate}, incompatível com o recluso ${expectedInmateId}.`
    };
  }

  // Validar compatibilidade de mandado x processo alvo
  const warrantTargetProc = (
    input.warrantTargetProcessId ||
    input.checklist?.warrantTargetProcessId ||
    ''
  ).trim();
  if (warrantTargetProc && targetProcess && warrantTargetProc !== targetProcess.processId) {
    return {
      allowedForProcessExtinction: false,
      allowedForFullFreedom: false,
      resultingMode: blockResultMode,
      targetProcess,
      remainingActive: remainingCustodialTitles,
      aOrdemBlockingProcesses,
      blockingReason: `Bloqueio de Cadeia: o mandado apresentado refere-se ao processo ${warrantTargetProc}, incompatível com o processo alvo (${targetProcess.processNumber}).`
    };
  }

  // Validar vigência do mandado se informada
  const refIso = (input.referenceDateIso || todayIsoDate()).slice(0, 10);
  const validUntilRaw = (input.warrantValidUntil || input.checklist?.warrantValidUntil || '').trim();
  if (validUntilRaw) {
    const validUntilIso = validUntilRaw.slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(validUntilIso) && validUntilIso < refIso) {
      return {
        allowedForProcessExtinction: false,
        allowedForFullFreedom: false,
        resultingMode: blockResultMode,
        targetProcess,
        remainingActive: remainingCustodialTitles,
        aOrdemBlockingProcesses,
        blockingReason: `Bloqueio Legal: ordem/mandado de soltura caducado em ${validUntilIso} (referência ${refIso}).`
      };
    }
  }

  // Validar autenticidade do mandado/ordem judicial e entidade emissora
  const warrantCheck = validateWarrantRequirementForRelease(input.modality, input.checklist);
  if (!warrantCheck.valid) {
    return {
      allowedForProcessExtinction: false,
      allowedForFullFreedom: false,
      resultingMode: blockResultMode,
      targetProcess,
      remainingActive: remainingCustodialTitles,
      aOrdemBlockingProcesses,
      blockingReason: warrantCheck.message
    };
  }

  const effectiveAuthority = (
    input.warrantIssuerAuthority ??
    input.checklist?.issuingAuthorityOrgan ??
    ''
  ).trim();
  if (
    input.modality !== 'CUMPRIMENTO_PENA' &&
    !input.checklist?.excessPreventiveDetentionDeclared &&
    !effectiveAuthority
  ) {
    return {
      allowedForProcessExtinction: false,
      allowedForFullFreedom: false,
      resultingMode: blockResultMode,
      targetProcess,
      remainingActive: remainingCustodialTitles,
      aOrdemBlockingProcesses,
      blockingReason: 'Bloqueio Legal: especifique a autoridade judiciária emissora da ordem de soltura.'
    };
  }

  // Bloquear cumprimento integral / LC sobre processo ainda em recurso sem trânsito
  if (
    targetProcess &&
    (input.modality === 'CUMPRIMENTO_PENA' || input.modality === 'LIBERDADE_CONDICIONAL') &&
    (targetProcess.legalStatus === 'RECORRENTE' || targetProcess.hasPendingAppeal)
  ) {
    return {
      allowedForProcessExtinction: false,
      allowedForFullFreedom: false,
      resultingMode: blockResultMode,
      targetProcess,
      remainingActive: remainingCustodialTitles,
      aOrdemBlockingProcesses,
      blockingReason: `Processo ${targetProcess.processNumber} encontra-se em recurso pendente sem trânsito em julgado; soltura só via Liberdade Provisória ou Absolvição com mandado.`
    };
  }

  if (remainingCustodialTitles.length > 0) {
    const activeNums = remainingCustodialTitles
      .map((p) => `${p.processNumber}${p.processRole === 'A_ORDEM' ? ' [À ORDEM]' : ''}`)
      .join(', ');
    return {
      allowedForProcessExtinction: true,
      allowedForFullFreedom: false,
      resultingMode: 'MANTIDO_OUTRO_PROCESSO',
      targetProcess,
      remainingActive: remainingCustodialTitles,
      aOrdemBlockingProcesses,
      blockingReason: `Trava Cadeia-a-Cadeia: o recluso permanece preso à ordem de ${remainingCustodialTitles.length} outro(s) título(s) de detenção ativo(s): ${activeNums}. A liberdade física é bloqueada e a custódia mantém-se ativa.`
    };
  }

  return {
    allowedForProcessExtinction: true,
    allowedForFullFreedom: true,
    resultingMode: 'SOLTURA_DEFINITIVA',
    targetProcess,
    remainingActive: [],
    aOrdemBlockingProcesses: []
  };
}

/**
 * Trava 3: Alertas automáticos de Excesso de Prisão Preventiva (15 dias e 5 dias antes do vencimento)
 */
export interface PreventiveDetentionAlertItem {
  inmateId: string;
  fullName: string;
  matricula: string;
  provinceId: ProvinceId;
  establishmentId: string;
  processId?: string;
  processNumber: string;
  phaseLabel?: string;
  deadlineDate: string;
  daysRemaining: number;
  severity: 'CRITICO_VENCIDO' | 'CRITICO_5D' | 'AVISO_15D' | 'NORMAL';
  label: string;
  tacitMaintenanceBlocked?: boolean;
}

export function evaluatePreventiveDetentionSla(
  deadlineIso: string | undefined,
  legalStatus?: LegalStatus,
  process?: JudicialProcess,
  inmate?: Inmate
): {
  daysRemaining: number | null;
  severity: 'CRITICO_VENCIDO' | 'CRITICO_5D' | 'AVISO_15D' | 'NORMAL';
  label: string;
  alertRequired: boolean;
  computedDeadlineDate?: string;
  tacitMaintenanceBlocked?: boolean;
} {
  if (process) {
    const evalProc = computePreventiveDetentionEvaluation(process, inmate);
    if (evalProc) {
      const severity =
        evalProc.alertLevel === 'EXCESSO_PRAZO'
          ? 'CRITICO_VENCIDO'
          : evalProc.alertLevel === 'ALERTA_5D'
          ? 'CRITICO_5D'
          : evalProc.alertLevel === 'ALERTA_15D'
          ? 'AVISO_15D'
          : 'NORMAL';
      const label =
        evalProc.alertLevel === 'EXCESSO_PRAZO'
          ? `EXCESSO PP (${Math.abs(evalProc.daysRemaining)}d vencido · ${PREVENTIVE_PHASE_LIMITS[evalProc.phaseStatus as keyof typeof PREVENTIVE_PHASE_LIMITS]?.targetLabel || evalProc.targetMilestone})`
          : evalProc.alertLevel === 'ALERTA_5D'
          ? `ALERTA 5D · Vence em ${evalProc.daysRemaining}d`
          : evalProc.alertLevel === 'ALERTA_15D'
          ? `ALERTA 15D · Vence em ${evalProc.daysRemaining}d`
          : `NO PRAZO (${evalProc.daysRemaining}d)`;
      return {
        daysRemaining: evalProc.daysRemaining,
        severity,
        label,
        alertRequired: evalProc.canGenerateExcessOficio,
        computedDeadlineDate: evalProc.dataVencimentoPp,
        tacitMaintenanceBlocked: evalProc.tacitMaintenanceBlocked
      };
    }
  }

  if (!deadlineIso?.trim() || (legalStatus && legalStatus !== 'PREVENTIVO' && legalStatus !== 'RECORRENTE')) {
    return { daysRemaining: null, severity: 'NORMAL', label: 'Sem prazo preventivo ativo', alertRequired: false };
  }
  const cleanDeadline = deadlineIso.trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDeadline) || Number.isNaN(Date.parse(`${cleanDeadline}T00:00:00Z`))) {
    return { daysRemaining: null, severity: 'NORMAL', label: 'Prazo inválido', alertRequired: false };
  }
  const daysRemaining = diffDaysIso(todayIsoDate(), cleanDeadline);
  if (daysRemaining < 0) {
    return {
      daysRemaining,
      severity: 'CRITICO_VENCIDO',
      label: `EXCESSO PP (${Math.abs(daysRemaining)}d vencido)`,
      alertRequired: true,
      computedDeadlineDate: cleanDeadline,
      tacitMaintenanceBlocked: true
    };
  }
  if (daysRemaining <= 5) {
    return {
      daysRemaining,
      severity: 'CRITICO_5D',
      label: `ALERTA 5D · Vence em ${daysRemaining}d`,
      alertRequired: true,
      computedDeadlineDate: cleanDeadline
    };
  }
  if (daysRemaining <= 15) {
    return {
      daysRemaining,
      severity: 'AVISO_15D',
      label: `ALERTA 15D · Vence em ${daysRemaining}d`,
      alertRequired: true,
      computedDeadlineDate: cleanDeadline
    };
  }
  return {
    daysRemaining,
    severity: 'NORMAL',
    label: `NO PRAZO (${daysRemaining}d)`,
    alertRequired: false,
    computedDeadlineDate: cleanDeadline
  };
}

export function scanPreventiveDetentionAlerts(
  inmates: Inmate[],
  processesByInmate?: Record<string, JudicialProcess[]>
): PreventiveDetentionAlertItem[] {
  const items: PreventiveDetentionAlertItem[] = [];
  for (const inm of inmates) {
    if (
      inm.custodyState &&
      !['ATIVO_NA_UNIDADE', 'EM_DILIGENCIA_EXTERNA', 'HOSPITALIZADO_EXTERNO', 'EM_ATIVIDADE_PRODUTIVA_EXTERNA', 'EM_PASSE_EXTRAPENAL'].includes(
        inm.custodyState
      )
    ) {
      continue;
    }
    const procs = processesByInmate?.[inm.inmateId] || [];
    const activeProc = procs.find(
      (p) => p.isActive && (p.legalStatus === 'PREVENTIVO' || p.legalStatus === 'RECORRENTE')
    );
    const status = inm.consolidatedLegalStatus || inm.legal.legalStatus;

    if (activeProc) {
      const evalProc = computePreventiveDetentionEvaluation(activeProc, inm);
      if (evalProc && evalProc.canGenerateExcessOficio) {
        items.push({
          inmateId: inm.inmateId,
          fullName: inm.profile.fullName,
          matricula: inm.profile.matricula,
          provinceId: inm.provinceId,
          establishmentId: inm.establishmentId,
          processId: activeProc.processId,
          processNumber: activeProc.processNumber,
          phaseLabel: PREVENTIVE_PHASE_LIMITS[evalProc.phaseStatus as keyof typeof PREVENTIVE_PHASE_LIMITS]?.label,
          deadlineDate: evalProc.dataVencimentoPp,
          daysRemaining: evalProc.daysRemaining,
          severity:
            evalProc.alertLevel === 'EXCESSO_PRAZO'
              ? 'CRITICO_VENCIDO'
              : evalProc.alertLevel === 'ALERTA_5D'
              ? 'CRITICO_5D'
              : 'AVISO_15D',
          label:
            evalProc.alertLevel === 'EXCESSO_PRAZO'
              ? `EXCESSO PP (${Math.abs(evalProc.daysRemaining)}d vencido)`
              : evalProc.alertLevel === 'ALERTA_5D'
              ? `ALERTA 5D · Vence em ${evalProc.daysRemaining}d`
              : `ALERTA 15D · Vence em ${evalProc.daysRemaining}d`,
          tacitMaintenanceBlocked: evalProc.tacitMaintenanceBlocked
        });
        continue;
      }
    }

    if (status !== 'PREVENTIVO' && status !== 'RECORRENTE') continue;
    const deadline =
      inm.admission?.preventiveDetentionDeadline ||
      (inm.legal?.initialDetentionDate || inm.admission?.admissionDate
        ? computePreventiveDetentionEvaluation(
            {
              processId: `virtual-${inm.inmateId}`,
              inmateId: inm.inmateId,
              provinceId: inm.provinceId,
              establishmentId: inm.establishmentId,
              processNumber: inm.admission?.processNumber || inm.profile.matricula,
              courtName: inm.admission?.courtName || 'Tribunal',
              crimeCategory: inm.legal.crimeCategory,
              penalCodeArticle: inm.legal.penalCodeArticle,
              legalStatus: status,
              processPhaseStatus: status === 'RECORRENTE' ? 'PREVENTIVO_RECURSO' : 'PREVENTIVO_INSTRUCAO',
              initialDetentionDate: inm.legal?.initialDetentionDate || inm.admission?.admissionDate,
              diasFuga: inm.legal?.diasFuga,
              totalSentenceYears: 0,
              totalSentenceMonths: 0,
              startDate: inm.admission?.admissionDate || todayIsoDate(),
              isActive: true,
              updatedAt: inm.updatedAt || todayIsoDate(),
              updatedBy: 'Sistema'
            },
            inm
          )?.dataVencimentoPp
        : undefined);
    const evalRes = evaluatePreventiveDetentionSla(deadline, status);
    if (!evalRes.alertRequired || evalRes.daysRemaining === null) continue;
    items.push({
      inmateId: inm.inmateId,
      fullName: inm.profile.fullName,
      matricula: inm.profile.matricula,
      provinceId: inm.provinceId,
      establishmentId: inm.establishmentId,
      processNumber: activeProc?.processNumber || inm.admission?.processNumber || inm.profile.matricula,
      deadlineDate: evalRes.computedDeadlineDate || deadline!,
      daysRemaining: evalRes.daysRemaining,
      severity: evalRes.severity,
      label: evalRes.label,
      tacitMaintenanceBlocked: evalRes.tacitMaintenanceBlocked
    });
  }
  items.sort((a, b) => a.daysRemaining - b.daysRemaining);
  return items;
}

/**
 * Validação estrita para instrução/execução de Liberdade Condicional (Arts. 59.º, 60.º, 62.º e 63.º CPA):
 * - Bloqueia crimes inadmissíveis (Art. 63.º CPA via catálogo CPA e sinalização factual/manual)
 * - Bloqueia se houver revogação ativa de LC (Art. 62.º CPA e Art. 60.º, n.º 4 CPA)
 * - Garante piso efetivo mínimo de 6 meses (já descontada a detração) e fração legal atingida
 * - Respeita `requiresJudicialGrant: true` (nunca autoriza saída apenas por cálculo automático)
 * - Exige consentimento expresso do recluso E decisão judicial concessória (CONCEDIDA)
 */
export function validateConditionalParoleEligibilityForExit(
  inmate: Inmate,
  processes: JudicialProcess[],
  referenceDateIso?: string,
  targetProcessId?: string
): {
  valid: boolean;
  reason?: string;
  requiresJudicialGrant?: true;
  legacyTextCrime?: boolean;
  aOrdemCustodyHoldCount?: number;
} {
  const activeCondemned = processes.filter(
    (p) =>
      p.isActive &&
      p.legalStatus !== 'EXTINTO' &&
      p.processPhaseStatus !== 'ABSORVIDO_CUMULO' &&
      (p.legalStatus === 'CONDENADO' || p.legalStatus === 'TRANSITO_EM_JULGADO')
  );

  const summary = evaluateInmatePenalDeadlinesSummary(inmate, processes, referenceDateIso);
  const requiresJudicialGrant = summary.requiresJudicialGrant;

  if (
    activeCondemned.some(
      (p) => p.decisaoJudicialLc?.estado === 'REVOGADA' || p.estadoLc === 'REVOGADA'
    )
  ) {
    return {
      valid: false,
      requiresJudicialGrant,
      legacyTextCrime: summary.legacyTextCrime,
      reason:
        'Bloqueio Art. 62.º CPA (e Art. 60.º, n.º 4): existe revogação de Liberdade Condicional ativa; o tempo passado em liberdade condicional não é descontado e nova concessão depende de cumprimento do remanescente e nova decisão judicial.'
    };
  }

  const targetProc =
    (targetProcessId ? activeCondemned.find((p) => p.processId === targetProcessId) : undefined) ||
    activeCondemned[0];

  if (targetProc) {
    const rawTarget = targetProc as JudicialProcess & {
      cpaArticleNumber?: number;
      vitimaMenor14Anos?: boolean;
      penaEmCumuloJuridico?: boolean;
      art331AtentadoVida?: boolean;
      art329RebeliaoArmada?: boolean;
      art330SabotagemPerigoTerritorialIndependencia?: boolean;
      crimeContraSegurancaEstadoManual?: boolean;
      crimeTerrorismoEspecial?: boolean;
    };
    const isTargetCumulo = Boolean(
      rawTarget.penaEmCumuloJuridico ||
        (targetProc.absorbedProcessIds && targetProc.absorbedProcessIds.length > 0)
    );
    const targetCrimeClass = classifyCrimeForParoleEligibility({
      articleNumber: rawTarget.cpaArticleNumber ?? null,
      crimeText: targetProc.crimeCategory || inmate.legal?.crimeCategory,
      penalArticleText: targetProc.penalCodeArticle || inmate.legal?.penalCodeArticle,
      legacyCrimeFamily: inmate.admission?.crimeFamily,
      penaAplicadaAnos: targetProc.totalSentenceYears ?? inmate.legal?.totalSentenceYears,
      penaAplicadaMeses: targetProc.totalSentenceMonths ?? inmate.legal?.totalSentenceMonths,
      penaAplicadaDias: targetProc.totalSentenceDays ?? inmate.legal?.totalSentenceDays,
      penaEmCumuloJuridico: isTargetCumulo,
      art331AtentadoVida: rawTarget.art331AtentadoVida,
      art329RebeliaoArmada: rawTarget.art329RebeliaoArmada,
      art330SabotagemPerigoTerritorialIndependencia:
        rawTarget.art330SabotagemPerigoTerritorialIndependencia,
      crimeContraSegurancaEstadoManual: rawTarget.crimeContraSegurancaEstadoManual,
      crimeTerrorismoEspecial: rawTarget.crimeTerrorismoEspecial,
      vitimaMenor14Anos: rawTarget.vitimaMenor14Anos,
      crimeInadmissivelLcManual: targetProc.crimeInadmissivelLc ?? inmate.legal?.crimeInadmissivelLc
    });
    if (targetCrimeClass.inadmissibleArt63) {
      return {
        valid: false,
        requiresJudicialGrant,
        legacyTextCrime: targetCrimeClass.isOutOfCatalog,
        reason:
          targetCrimeClass.art63Basis ||
          'Liberdade Condicional vedada pelo Art. 63.º CPA.'
      };
    }
  }

  if (summary.primaryLiquidation) {
    if (summary.primaryLiquidation.lcRuleApplied === 'VEDADA_ART_63') {
      return {
        valid: false,
        requiresJudicialGrant,
        legacyTextCrime: summary.legacyTextCrime,
        reason:
          summary.primaryLiquidation.lcBlockedReason ||
          'Liberdade Condicional vedada pelo Art. 63.º CPA.'
      };
    }
    if (summary.primaryLiquidation.totalDiasPena > 0 && !summary.canInstructLc) {
      return {
        valid: false,
        requiresJudicialGrant,
        legacyTextCrime: summary.legacyTextCrime,
        reason:
          summary.lcBlockReason ||
          'Requisitos legais da Liberdade Condicional (Art. 59.º CPA / piso mínimo de 6 meses) ainda não atingidos.'
      };
    }
  } else if (inmate.legal.crimeInadmissivelLc) {
    return {
      valid: false,
      requiresJudicialGrant,
      legacyTextCrime: summary.legacyTextCrime,
      reason: 'Liberdade Condicional vedada pelo Art. 63.º CP.'
    };
  }

  // Separação obrigatória: cálculo técnico nunca autoriza soltura sem decisão judicial expressa
  if (requiresJudicialGrant && !targetProc) {
    return {
      valid: false,
      requiresJudicialGrant: true,
      legacyTextCrime: summary.legacyTextCrime,
      reason:
        'Bloqueio Art. 59.º CPA (requiresJudicialGrant): saída em Liberdade Condicional exige processo condenatório ativo com decisão judicial concessória (CONCEDIDA) registada; cálculo técnico não autoriza soltura.'
    };
  }

  if (targetProc) {
    const hasConsent =
      targetProc.consentimentoReclusoLc === true ||
      targetProc.liberdadeCondicional?.consentimentoRecluso === true;
    if (!hasConsent) {
      return {
        valid: false,
        requiresJudicialGrant,
        legacyTextCrime: summary.legacyTextCrime,
        reason:
          'Bloqueio Art. 59.º, n.º 1 CPA: saída em Liberdade Condicional exige consentimento expresso do recluso registado no processo.'
      };
    }
    const judicialDecisionState =
      targetProc.decisaoJudicialLc?.estado ||
      targetProc.liberdadeCondicional?.decisaoJudicialEstado ||
      'PENDENTE';
    if (requiresJudicialGrant && judicialDecisionState !== 'CONCEDIDA') {
      return {
        valid: false,
        requiresJudicialGrant: true,
        legacyTextCrime: summary.legacyTextCrime,
        reason: `Bloqueio Art. 59.º CPA (requiresJudicialGrant): saída em Liberdade Condicional exige decisão judicial concessória (CONCEDIDA) do Tribunal; estado atual: ${judicialDecisionState}.`
      };
    }
  }

  const aOrdemCustodyHoldCount = processes.filter(
    (p) =>
      p.isActive &&
      p.legalStatus !== 'EXTINTO' &&
      p.processId !== targetProc?.processId &&
      p.processRole === 'A_ORDEM' &&
      hasValidDetentionTitle(p).valid
  ).length;

  return {
    valid: true,
    requiresJudicialGrant: true,
    legacyTextCrime: summary.legacyTextCrime,
    aOrdemCustodyHoldCount
  };
}

/**
 * Autópsia médico-legal obrigatória salvo morte natural comprovada em internamento hospitalar prolongado
 */
export function isAutopsyMandatoryForDeath(input: {
  apparentCause?: DeathApparentCause;
  deathLocationType?: 'ESTABELECIMENTO_PRISIONAL' | 'HOSPITAL_EXTERNO';
  prolongedHospitalNaturalDeathConfirmed?: boolean;
}): boolean {
  if (
    input.apparentCause === 'MORTE_NATURAL' &&
    input.deathLocationType === 'HOSPITAL_EXTERNO' &&
    input.prolongedHospitalNaturalDeathConfirmed === true
  ) {
    return false;
  }
  return true;
}

export function resolveReleaseStage(rel: ReleaseRecord): ReleaseWorkflowStage {
  if (rel.workflowStage) return rel.workflowStage;
  if (rel.reason === 'EVASAO') {
    return rel.escapeData?.homologatedAt ? 'EVASAO_HOMOLOGADA' : 'EVASAO_REGISTADA_AGUARDA_HOMOLOGACAO';
  }
  if (rel.reason === 'OBITO') {
    return rel.deathData?.courtPgrNoticeRef ? 'OBITO_CONCLUIDO' : 'OBITO_ATESTADO_AGUARDA_OFICIOS';
  }
  if (rel.resultingStatus === 'MANTIDO_OUTRO_PROCESSO') return 'LIBERTADO_MANTIDO_OUTRO_PROCESSO';
  if (rel.resultingStatus === 'PENDENTE_ASSINATURA') return 'SOLTURA_INSTRUIDA_AGUARDA_ASSINATURA';
  return 'SOLTURA_HOMOLOGADA_CONCLUIDA';
}

export function generateReleaseGuideNumber(provinceId: ProvinceId | string): string {
  const code = String(provinceId || 'AO').slice(0, 3).toUpperCase();
  const yr = new Date().getUTCFullYear();
  const seq = Math.floor(10000 + Math.random() * 89999);
  return `GS-${code}-${yr}-${seq}`;
}

export function generateFreedomCertNumber(provinceId: ProvinceId | string): string {
  const code = String(provinceId || 'AO').slice(0, 3).toUpperCase();
  const yr = new Date().getUTCFullYear();
  const seq = Math.floor(10000 + Math.random() * 89999);
  return `CL-${code}-${yr}-${seq}`;
}

export function generateCaptureBulletinNumber(provinceId: ProvinceId | string): string {
  const code = String(provinceId || 'AO').slice(0, 3).toUpperCase();
  const yr = new Date().getUTCFullYear();
  const seq = Math.floor(1000 + Math.random() * 8999);
  return `MCAP-${code}-${yr}-${seq}`;
}

export function generateInternalInquiryNumber(provinceId: ProvinceId | string): string {
  const code = String(provinceId || 'AO').slice(0, 3).toUpperCase();
  const yr = new Date().getUTCFullYear();
  const seq = Math.floor(1000 + Math.random() * 8999);
  return `INQ-${code}-${yr}-${seq}`;
}

export function generateDeathNoticeNumber(prefix: 'OFC-OB' | 'AUTO-OB', provinceId: ProvinceId | string): string {
  const code = String(provinceId || 'AO').slice(0, 3).toUpperCase();
  const yr = new Date().getUTCFullYear();
  const seq = Math.floor(1000 + Math.random() * 8999);
  return `${prefix}-${code}-${yr}-${seq}`;
}
