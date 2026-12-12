import type {
  AdmissionRecord,
  AgendaTimeWindow,
  ExternalConductionRecord,
  Inmate,
  IsolationHealthTask,
  JudicialProcess,
  MatriculaEnsinoFormacao,
  OperationalEvent,
  OperationalEventAck,
  OperationalEventCategory,
  OperationalEventPriority,
  ParecerReabilitacao,
  PlanoIndividualReabilitacao,
  PnapUser,
  PriorityClinicalFollowUp,
  ProcessoDisciplinar,
  ProvinceId,
  RegistoTrabalhoOficina,
  ReleaseRecord,
  SanitaryInspectionRecord,
  SolicitacaoSaidaMedica,
  TransferRecord,
  TriagemEntradaSaude,
  UserRole,
  VisitRecord
} from '../types/pnap';
import { computeObservationMetrics } from './rehabilitationWorkflow';
import { computeDailyConductionBadge } from './externalConductionEngine';
import { resolveCustodyFromInmate } from './furStateMachine';
import {
  PROCESS_PHASE_LABELS,
  diffDaysIso,
  evaluateInmatePenalDeadlinesSummary,
  normalizeIsoDateOnly
} from './penalDeadlinesEngine';

const MS_PER_HOUR = 3_600_000;
const MS_PER_DAY = 86_400_000;

export const AGENDA_TIME_WINDOWS: Array<{ id: AgendaTimeWindow; label: string }> = [
  { id: 'HOJE', label: 'Hoje' },
  { id: 'AMANHA', label: 'Amanhã' },
  { id: '72H', label: '72 Horas' },
  { id: '7D', label: '7 Dias' },
  { id: 'MES', label: 'Mês' }
];

export const AGENDA_CATEGORIES: Array<{
  id: OperationalEventCategory | 'ALL';
  label: string;
}> = [
  { id: 'ALL', label: 'Todos' },
  { id: 'ESCOLTAS_AUDIENCIAS', label: 'Escoltas e Audiências' },
  { id: 'LICENCAS', label: 'Licenças' },
  { id: 'PRAZOS_PENAIS', label: 'Prazos Penais' },
  { id: 'SAUDE_TRIAGEM', label: 'Saúde e Triagem' },
  { id: 'VISITAS', label: 'Visitas' }
];

const PRIORITY_RANK: Record<OperationalEventPriority, number> = {
  CRITICA: 0,
  ALTA: 1,
  NORMAL: 2
};

function parseTimestampMs(raw?: string): number | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? `${trimmed}T09:00:00Z` : trimmed;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? null : ms;
}

function isClosedCustody(inmate: Inmate): boolean {
  const custody = resolveCustodyFromInmate(inmate);
  return custody === 'LIBERTADO' || custody === 'FALECIDO' || Boolean(inmate.isTerminalClosure);
}

function isSecurityOrGateRole(role: UserRole): boolean {
  return role === 'GATE_SECURITY' || role === 'OPERATIONAL_OFFICER';
}

function isClinicalRole(role: UserRole): boolean {
  return role === 'HEALTH_SPECIALIST';
}

function canUserAccessProvinceEstablishment(
  user: PnapUser,
  provinceId: ProvinceId,
  establishmentId: string,
  requestedProvinceId?: ProvinceId
): boolean {
  const role = user.assignments.role;
  const isGlobal =
    role === 'CENTRAL_ADMIN' ||
    (role === 'AUDITOR_INSPECTOR' && user.assignments.assignedProvinceId === 'all');

  if (isGlobal) {
    return requestedProvinceId ? provinceId === requestedProvinceId : true;
  }

  if (provinceId !== user.assignments.assignedProvinceId) {
    return false;
  }

  if (
    user.assignments.assignedEstablishmentId &&
    role !== 'PROVINCIAL_COMMAND' &&
    role !== 'AUDITOR_INSPECTOR'
  ) {
    return establishmentId === user.assignments.assignedEstablishmentId;
  }

  return true;
}

export interface AgendaAggregationInput {
  inmates: Inmate[];
  conductions: ExternalConductionRecord[];
  releases: ReleaseRecord[];
  transfers: TransferRecord[];
  visits: VisitRecord[];
  disciplinaryCases?: ProcessoDisciplinar[];
  isolationHealthTasks?: IsolationHealthTask[];
  healthTriages?: TriagemEntradaSaude[];
  healthExitRequests?: SolicitacaoSaidaMedica[];
  admissions?: AdmissionRecord[];
  rehabPlans?: PlanoIndividualReabilitacao[];
  rehabEducations?: MatriculaEnsinoFormacao[];
  rehabWorks?: RegistoTrabalhoOficina[];
  rehabOpinions?: ParecerReabilitacao[];
  priorityFollowUps?: PriorityClinicalFollowUp[];
  sanitaryInspections?: SanitaryInspectionRecord[];
  processesByInmateId?: Record<string, JudicialProcess[]>;
  acksByEventId?: Record<string, OperationalEventAck>;
  nowIso?: string;
}

/**
 * Agregador read-only de eventos operacionais a partir dos módulos oficiais (zero duplicação).
 * Aplica exclusivamente prazos previstos na legislação angolana (NEP / Lei n.º 8/08):
 * - 72h (Art. 177.º NEP): audiências/julgamentos
 * - 48h (Art. 41.º NEP): escala de guarda/escolta
 * - 60 dias (Art. 43.º Lei 8/08): ofício de soltura antes do termo da pena
 * - Trava de Soltura: termo atingido exige mandado/ordem judicial (não conclui automaticamente)
 */
export function buildOperationalAgendaEvents(
  input: AgendaAggregationInput
): OperationalEvent[] {
  const nowMs = parseTimestampMs(input.nowIso) ?? Date.now();
  const todayIso = new Date(nowMs).toISOString().slice(0, 10);
  const acks = input.acksByEventId || {};
  const byKey = new Map<string, OperationalEvent>();
  const inmateById = new Map<string, Inmate>();
  input.inmates.forEach((i) => inmateById.set(i.inmateId, i));

  const putEvent = (ev: OperationalEvent) => {
    const key = `${ev.sourceModule}:${ev.sourceRecordId}:${ev.id}`;
    if (!byKey.has(key)) {
      byKey.set(key, {
        ...ev,
        ackBy: acks[ev.id] || ev.ackBy
      });
    }
  };

  // 1. Conduções Externas (MOVIMENTACAO ou SAUDE)
  for (const cond of input.conductions) {
    const badge = computeDailyConductionBadge(cond, input.nowIso);
    const startMs = parseTimestampMs(cond.dataHoraSaidaPrevista) ?? nowMs;
    const hoursUntilStart = (startMs - nowMs) / MS_PER_HOUR;

    const isHealthConduction = cond.tipo === 'SAUDE_EXTERNA';
    const sourceModule = isHealthConduction ? 'SAUDE' : 'MOVIMENTACAO';
    const category: OperationalEventCategory = isHealthConduction
      ? 'SAUDE_TRIAGEM'
      : 'ESCOLTAS_AUDIENCIAS';

    let status: OperationalEvent['status'] = 'PENDENTE';
    if (cond.status === 'CONCLUIDA' || cond.status === 'CANCELADA') {
      status = 'CONCLUIDO';
    } else if (cond.status === 'EVADIDO_PERCURSO' || badge === 'ATRASO_RETORNO') {
      status = 'ATRASADO';
    } else if (
      cond.status === 'AUTORIZADA' ||
      cond.status === 'EM_CONDUCAO' ||
      cond.status === 'INTERNADO_HOSPITAL'
    ) {
      status = 'CONFIRMADO';
    }

    const is72hHearing =
      cond.tipo === 'DILIGENCIA_JUDICIAL' &&
      status !== 'CONCLUIDO' &&
      hoursUntilStart >= -24 &&
      hoursUntilStart <= 72;

    const is48hEscort =
      status !== 'CONCLUIDO' &&
      hoursUntilStart >= -12 &&
      hoursUntilStart <= 48 &&
      (cond.status === 'RASCUNHO' || cond.status === 'AUTORIZADA');

    let priority: OperationalEventPriority = 'NORMAL';
    if (status === 'ATRASADO' || cond.urgencia) {
      priority = status === 'ATRASADO' ? 'CRITICA' : 'ALTA';
    } else if (status !== 'CONCLUIDO') {
      priority = 'ALTA';
    }

    const legalAlertTag = is72hHearing
      ? 'AUDIENCIA_72H'
      : is48hEscort
      ? 'ESCOLTA_48H'
      : undefined;

    const legalBasisLabel = is72hHearing
      ? 'Art. 177.º NEP · 72h'
      : is48hEscort
      ? 'Art. 41.º NEP · Escolta 48h'
      : undefined;

    const firstFur = cond.fursSummary?.[0];
    const furIds = Array.isArray(cond.furIds)
      ? cond.furIds
      : cond.furId
      ? [cond.furId]
      : [];
    const furLabel =
      furIds.length > 1
        ? `${firstFur?.matricula || cond.furId || furIds[0]} (+${furIds.length - 1})`
        : firstFur
        ? `${firstFur.fullName} (${firstFur.matricula})`
        : cond.furId || '';

    const title = isHealthConduction
      ? `Saída Externa: Saúde · ${cond.destinoEntidade}`
      : `${cond.tipo === 'DILIGENCIA_JUDICIAL' ? 'Audiência / Diligência' : 'Escolta Externa'} · ${cond.destinoEntidade}`;

    putEvent({
      id: `cond:${cond.conducaoId}`,
      sourceModule,
      sourceRecordId: cond.conducaoId,
      furId: cond.furId,
      category,
      priority,
      startAt: cond.dataHoraSaidaPrevista,
      status,
      title,
      subtitle: cond.guideNumber
        ? `Guia ${cond.guideNumber}`
        : cond.documentoRequisitorioRef || undefined,
      furLabel,
      provinceId: cond.provinceId,
      establishmentId: cond.establishmentId,
      legalAlertTag,
      legalBasisLabel
    });
  }

  // 2. Licenças de Saída (deduplicadas entre Inmate.activePass/pendingExitLicense e ReleaseRecord)
  const seenPassIds = new Set<string>();
  for (const inm of input.inmates) {
    if (isClosedCustody(inm)) continue;
    const custody = resolveCustodyFromInmate(inm);

    if (inm.activePass) {
      seenPassIds.add(inm.activePass.passId);
      const dueIso = inm.activePass.returnDueAt;
      const dueMs = parseTimestampMs(dueIso);
      const isLate =
        custody === 'NAO_RETORNADO_PASSE' ||
        inm.activePass.status === 'ATRASADO_NAO_RETORNADO' ||
        (dueMs !== null && dueMs < nowMs);
      const hoursToDue = dueMs !== null ? (dueMs - nowMs) / MS_PER_HOUR : 999;

      putEvent({
        id: `pass:${inm.activePass.passId}`,
        sourceModule: 'MOVIMENTACAO',
        sourceRecordId: inm.activePass.passId,
        furId: inm.inmateId,
        category: 'LICENCAS',
        priority: isLate ? 'CRITICA' : hoursToDue <= 48 ? 'ALTA' : 'NORMAL',
        startAt: dueIso,
        status: isLate ? 'ATRASADO' : 'CONFIRMADO',
        title: isLate ? 'Licença de Saída em Atraso' : 'Regresso Previsto de Licença',
        subtitle: inm.activePass.documentNumber,
        furLabel: `${inm.profile.fullName} (${inm.profile.matricula})`,
        provinceId: inm.provinceId,
        establishmentId: inm.establishmentId,
        legalAlertTag: isLate ? 'ATRASO_LICENCA' : undefined,
        legalBasisLabel: isLate ? 'Não Regresso de Licença' : undefined
      });
    } else if (inm.pendingExitLicense) {
      const pendingLicId = inm.pendingExitLicense.passId;
      const pendingExitStart =
        inm.pendingExitLicense.licenseData?.exitDateTime || inm.pendingExitLicense.issuedAt;
      seenPassIds.add(pendingLicId);
      putEvent({
        id: `lic:${pendingLicId}`,
        sourceModule: 'MOVIMENTACAO',
        sourceRecordId: pendingLicId,
        furId: inm.inmateId,
        category: 'LICENCAS',
        priority: 'ALTA',
        startAt: pendingExitStart,
        status: 'PENDENTE',
        title: 'Licença de Saída · Despacho Diretor',
        subtitle: inm.pendingExitLicense.documentNumber,
        furLabel: `${inm.profile.fullName} (${inm.profile.matricula})`,
        provinceId: inm.provinceId,
        establishmentId: inm.establishmentId
      });
    }
  }

  for (const rel of input.releases) {
    if (rel.reason !== 'PASSE_EXTRAPENAL' || !rel.returnDueAt) continue;
    if (seenPassIds.has(rel.releaseId)) continue;
    const inm = inmateById.get(rel.inmateId);
    if (inm && inm.activePass) continue;

    const isPendingDir =
      rel.workflowStage === 'SOLTURA_INSTRUIDA_AGUARDA_ASSINATURA' ||
      rel.resultingStatus === 'PENDENTE_ASSINATURA';
    const isConcluded =
      rel.workflowStage === 'SOLTURA_HOMOLOGADA_CONCLUIDA' &&
      rel.resultingStatus !== 'EM_PASSE_EXTRAPENAL';
    const dueMs = parseTimestampMs(rel.returnDueAt);
    const isLate = !isConcluded && dueMs !== null && dueMs < nowMs;

    putEvent({
      id: `rel:${rel.releaseId}`,
      sourceModule: 'MOVIMENTACAO',
      sourceRecordId: rel.releaseId,
      furId: rel.inmateId,
      category: 'LICENCAS',
      priority: isLate ? 'CRITICA' : isPendingDir ? 'ALTA' : 'NORMAL',
      startAt: rel.returnDueAt,
      status: isConcluded ? 'CONCLUIDO' : isLate ? 'ATRASADO' : isPendingDir ? 'PENDENTE' : 'CONFIRMADO',
      title: isPendingDir ? 'Licença Pendente de Assinatura' : 'Regresso de Licença de Saída',
      subtitle: rel.alvaraNumber,
      furLabel: `${rel.fullName} (${rel.matricula})`,
      provinceId: rel.provinceId,
      establishmentId: rel.establishmentId,
      legalAlertTag: isLate ? 'ATRASO_LICENCA' : undefined
    });
  }

  // 3. Transferências em Aberto / Trânsito (MOVIMENTACAO)
  for (const trf of input.transfers) {
    if (trf.status === 'CONCLUIDO' || trf.status === 'REJEITADO') continue;
    const isTransit = trf.status === 'EM_TRANSITO' || trf.status === 'GUIA_EMITIDA';
    const startAt = trf.dispatchedAt || trf.requestDate;
    const startMs = parseTimestampMs(startAt);
    const is48h = startMs !== null && Math.abs(startMs - nowMs) <= 48 * MS_PER_HOUR;

    putEvent({
      id: `trf:${trf.transferId}`,
      sourceModule: 'MOVIMENTACAO',
      sourceRecordId: trf.transferId,
      furId: trf.inmateId,
      category: 'ESCOLTAS_AUDIENCIAS',
      priority: 'ALTA',
      startAt,
      status: isTransit ? 'CONFIRMADO' : 'PENDENTE',
      title: isTransit
        ? `Transferência em Trânsito → ${trf.destinationProvinceId.toUpperCase()}`
        : `Transferência Pendente → ${trf.destinationProvinceId.toUpperCase()}`,
      subtitle: trf.securityEscort || undefined,
      furLabel: `${trf.inmateName} (${trf.matricula})`,
      provinceId: trf.originProvinceId,
      establishmentId: trf.originEstablishmentId,
      legalAlertTag: is48h ? 'ESCOLTA_48H' : undefined,
      legalBasisLabel: is48h ? 'Art. 41.º NEP · Escolta 48h' : undefined
    });
  }

  // 4. Prazos Penais & Saúde/Triagem a partir das FURs Ativas
  for (const inm of input.inmates) {
    if (isClosedCustody(inm)) continue;
    const procs = input.processesByInmateId?.[inm.inmateId] || [];
    const summary = evaluateInmatePenalDeadlinesSummary(inm, procs, todayIso);

    // 4a. Excesso ou alerta de Prisão Preventiva
    for (const pp of summary.preventiveEvaluations) {
      if (
        pp.alertLevel === 'EXCESSO_PRAZO' ||
        pp.alertLevel === 'ALERTA_5D' ||
        pp.alertLevel === 'ALERTA_15D'
      ) {
        const isExceeded = pp.alertLevel === 'EXCESSO_PRAZO';
        putEvent({
          id: `pp:${inm.inmateId}:${pp.processId}`,
          sourceModule: 'CONTROLO_PENAL',
          sourceRecordId: pp.processId,
          furId: inm.inmateId,
          category: 'PRAZOS_PENAIS',
          priority: isExceeded ? 'CRITICA' : 'ALTA',
          startAt: pp.dataVencimentoPp,
          status: isExceeded ? 'ATRASADO' : 'PENDENTE',
          title: isExceeded
            ? `Excesso de Prisão Preventiva (${pp.processNumber})`
            : `Vencimento de Prisão Preventiva (${pp.processNumber})`,
          subtitle: PROCESS_PHASE_LABELS[pp.phaseStatus] || pp.phaseStatus,
          furLabel: `${inm.profile.fullName} (${inm.profile.matricula})`,
          provinceId: inm.provinceId,
          establishmentId: inm.establishmentId,
          legalAlertTag: isExceeded ? 'EXCESSO_PP' : undefined,
          legalBasisLabel: isExceeded ? 'Excesso PP' : 'Prazo PP'
        });
      }
    }

    // 4b. Termo da Pena: 60 dias antes (Art. 43.º Lei 8/08) e Trava de Soltura ao atingir termo
    const termIso =
      (summary.primaryLiquidation && summary.primaryLiquidation.totalDiasPena > 0
        ? summary.primaryLiquidation.dataTermoPena
        : '') ||
      (inm.legal.endOfSentenceDate ? normalizeIsoDateOnly(inm.legal.endOfSentenceDate) : '');

    if (
      termIso &&
      (inm.consolidatedLegalStatus === 'CONDENADO' ||
        inm.consolidatedLegalStatus === 'TRANSITO_EM_JULGADO' ||
        inm.legal.legalStatus === 'CONDENADO' ||
        inm.legal.legalStatus === 'TRANSITO_EM_JULGADO')
    ) {
      const daysToTerm = diffDaysIso(todayIso, termIso);
      if (daysToTerm <= 0) {
        // Trava de Soltura: NUNCA auto-conclui ao chegar à data_termo_pena
        putEvent({
          id: `termo:${inm.inmateId}`,
          sourceModule: 'CONTROLO_PENAL',
          sourceRecordId: inm.inmateId,
          furId: inm.inmateId,
          category: 'PRAZOS_PENAIS',
          priority: 'CRITICA',
          startAt: termIso,
          status: daysToTerm < 0 ? 'ATRASADO' : 'PENDENTE',
          title: 'Termo da Pena · Aguarda Mandado de Soltura',
          furLabel: `${inm.profile.fullName} (${inm.profile.matricula})`,
          provinceId: inm.provinceId,
          establishmentId: inm.establishmentId,
          legalAlertTag: 'TRAVA_SOLTURA',
          legalBasisLabel: 'Trava Soltura · Exige Mandado'
        });
      } else if (daysToTerm <= 60) {
        putEvent({
          id: `soltura60d:${inm.inmateId}`,
          sourceModule: 'CONTROLO_PENAL',
          sourceRecordId: inm.inmateId,
          furId: inm.inmateId,
          category: 'PRAZOS_PENAIS',
          priority: daysToTerm <= 15 ? 'ALTA' : 'NORMAL',
          startAt: termIso,
          status: 'PENDENTE',
          title: `Ofício Pedido de Soltura (${daysToTerm}d p/ termo)`,
          furLabel: `${inm.profile.fullName} (${inm.profile.matricula})`,
          provinceId: inm.provinceId,
          establishmentId: inm.establishmentId,
          legalAlertTag: 'SOLTURA_60D',
          legalBasisLabel: 'Art. 43.º Lei 8/08 · 60d'
        });
      }
    }

    // 4b-bis. Janela Operacional Configurável para Instrução de LC (não prazo estatutário)
    if (
      summary.primaryLiquidation?.inLcPrepWindow &&
      summary.primaryLiquidation.dataLc &&
      summary.primaryLiquidation.decisaoJudicialLcEstado !== 'CONCEDIDA'
    ) {
      const targetProcId = summary.primaryLiquidation.processId || inm.inmateId;
      putEvent({
        id: `CONTROLO_PENAL:${targetProcId}:LC_PREP_WINDOW`,
        sourceModule: 'CONTROLO_PENAL',
        sourceRecordId: targetProcId,
        furId: inm.inmateId,
        category: 'PRAZOS_PENAIS',
        priority: summary.primaryLiquidation.eligibleLcToday ? 'ALTA' : 'NORMAL',
        startAt: summary.primaryLiquidation.dataLc,
        status: summary.primaryLiquidation.eligibleLcToday ? 'CONFIRMADO' : 'PENDENTE',
        title: `Instrução Liberdade Condicional (${summary.primaryLiquidation.marcoLcAplicavel})`,
        subtitle: `Regra operacional interna (${summary.primaryLiquidation.lcPrepWindowDays}d)`,
        furLabel: `${inm.profile.fullName} (${inm.profile.matricula})`,
        provinceId: inm.provinceId,
        establishmentId: inm.establishmentId,
        legalBasisLabel: `Regra Operacional (${summary.primaryLiquidation.lcPrepWindowDays}d)`
      });
    }

    // 4b-ter. Processos em Recurso / Aguardando Guia de Execução ou Trânsito
    for (const proc of procs) {
      if (
        proc.isActive &&
        (proc.legalStatus === 'RECORRENTE' || proc.hasPendingAppeal || proc.transitoEmJulgado?.hasPendingAppeal)
      ) {
        putEvent({
          id: `CONTROLO_PENAL:${proc.processId}:AGUARDA_TRANSITO`,
          sourceModule: 'CONTROLO_PENAL',
          sourceRecordId: proc.processId,
          furId: inm.inmateId,
          category: 'PRAZOS_PENAIS',
          priority: 'NORMAL',
          startAt: proc.sentenceDate || proc.updatedAt || todayIso,
          status: 'PENDENTE',
          title: `Recurso Pendente · Aguarda Trânsito (${proc.processNumber})`,
          subtitle: proc.courtName,
          furLabel: `${inm.profile.fullName} (${inm.profile.matricula})`,
          provinceId: inm.provinceId,
          establishmentId: inm.establishmentId,
          legalBasisLabel: 'Sem Trânsito / Guia'
        });
      }
    }

    // 4c. Saúde e Triagem (pendente ou prioritária)
    const ha = inm.healthAlerts;
    if (
      ha &&
      (ha.initialScreeningStatus === 'PENDENTE_AVALIACAO_CLINICA' ||
        ha.clinicalReferralPriority === 'URGENTE_IMEDIATO' ||
        ha.clinicalReferralPriority === 'PRIORITARIO_6H')
    ) {
      const isUrgent = ha.clinicalReferralPriority === 'URGENTE_IMEDIATO';
      putEvent({
        id: `saude_triagem:${inm.inmateId}`,
        sourceModule: 'SAUDE',
        sourceRecordId: inm.inmateId,
        furId: inm.inmateId,
        category: 'SAUDE_TRIAGEM',
        priority: isUrgent ? 'ALTA' : 'NORMAL',
        startAt: inm.admission?.admissionDate || inm.lastMovementAt || todayIso,
        status: 'PENDENTE',
        title: isUrgent ? 'Triagem Clínica Urgente' : 'Avaliação Clínica Inicial Pendente',
        subtitle: ha.clinicalReferralPriority || undefined,
        furLabel: `${inm.profile.fullName} (${inm.profile.matricula})`,
        provinceId: inm.provinceId,
        establishmentId: inm.establishmentId
      });
    }
  }

  // 5. Visitas (VISITAS)
  for (const vst of input.visits) {
    const startAt = vst.date;
    const visitDay = normalizeIsoDateOnly(vst.date);
    const isPast = diffDaysIso(visitDay, todayIso) > 0;
    putEvent({
      id: `vst:${vst.visitId}`,
      sourceModule: 'VISITAS',
      sourceRecordId: vst.visitId,
      furId: vst.inmateId,
      category: 'VISITAS',
      priority: 'NORMAL',
      startAt,
      status:
        vst.exitAt || vst.status === 'CONCLUIDA' || isPast
          ? 'CONCLUIDO'
          : vst.inspectionPassed
          ? 'CONFIRMADO'
          : 'PENDENTE',
      title: `Visita · ${vst.visitorName}`,
      subtitle: vst.timeSlot,
      furLabel: vst.inmateName,
      provinceId: vst.provinceId || 'luanda',
      establishmentId: vst.establishmentId
    });
  }

  // 6. Fim de Isolamento Disciplinar (DISCIPLINA -> CRITICA na Agenda, exige confirmação manual de saída)
  for (const pd of input.disciplinaryCases || []) {
    if (
      pd.estado === 'SANCAO_EM_EXECUCAO' &&
      pd.sancaoTipo === 'ISOLAMENTO_CELA' &&
      pd.sancaoFimPrevisto
    ) {
      const endMs = parseTimestampMs(pd.sancaoFimPrevisto);
      const isLate = endMs !== null && endMs < nowMs;
      putEvent({
        id: `iso_end:${pd.id}`,
        sourceModule: 'DISCIPLINA',
        sourceRecordId: pd.id,
        furId: pd.furId,
        category: 'PRAZOS_PENAIS',
        priority: 'CRITICA',
        startAt: pd.sancaoFimPrevisto,
        status: isLate ? 'ATRASADO' : 'PENDENTE',
        title: `Fim de Isolamento Disciplinar (${pd.caseNumber})`,
        subtitle: pd.isolamentoCela?.cellCode
          ? `Cela ${pd.isolamentoCela.cellCode} · Saída manual obrigatória`
          : 'Confirmação manual de saída obrigatória',
        furLabel: `${pd.inmateName} (${pd.matricula})`,
        provinceId: pd.provinceId,
        establishmentId: pd.estabelecimentoId,
        legalAlertTag: 'FIM_ISOLAMENTO',
        legalBasisLabel: 'Art. 90.º Lei 8/08 · Isolamento'
      });
    }
  }

  // 7. Tarefas Diárias Obrigatórias na Saúde durante Isolamento Disciplinar (Art. 135.º NEP)
  const tomorrowIso = new Date(nowMs + MS_PER_DAY).toISOString().slice(0, 10);
  for (const task of input.isolationHealthTasks || []) {
    if (task.status !== 'PENDENTE') continue;
    if (task.dataPrevista > tomorrowIso) continue;
    const isDueTodayOrLate = task.dataPrevista <= todayIso;
    putEvent({
      id: `iso_health:${task.taskId}`,
      sourceModule: 'SAUDE',
      sourceRecordId: task.furId,
      furId: task.furId,
      category: 'SAUDE_TRIAGEM',
      priority: isDueTodayOrLate ? 'ALTA' : 'NORMAL',
      startAt: task.dataPrevista,
      status: task.dataPrevista < todayIso ? 'ATRASADO' : 'PENDENTE',
      title: `Assistência Diária Isolamento (Dia ${task.diaNumero})`,
      subtitle: `${task.caseNumber} · Art. 135.º NEP`,
      furLabel: `${task.inmateName} (${task.matricula})`,
      provinceId: task.provinceId,
      establishmentId: task.estabelecimentoId
    });
  }

  // 8. Triagens de Entrada 72h Pendentes (Art. 14.º NEP — exclusivas ao HEALTH_SPECIALIST)
  for (const tri of input.healthTriages || []) {
    if (tri.status === 'CONCLUIDA') continue;
    const dueMs = parseTimestampMs(tri.prazo72hAt);
    const isOverdue = dueMs !== null && dueMs < nowMs;
    const isUrgent = Boolean(tri.urgenteEntrada || isOverdue);
    putEvent({
      id: `health_tri:${tri.id}`,
      sourceModule: 'SAUDE',
      sourceRecordId: tri.id,
      furId: tri.furId,
      category: 'SAUDE_TRIAGEM',
      priority: isOverdue ? 'CRITICA' : isUrgent ? 'ALTA' : 'NORMAL',
      startAt: tri.prazo72hAt || tri.geradaEm,
      status: isOverdue ? 'ATRASADO' : 'PENDENTE',
      title: 'Triagem Clínica de Entrada (72h)',
      subtitle: 'Art. 14.º NEP · Avaliação de Admissão',
      furLabel: `${tri.inmateName} (${tri.matricula})`,
      provinceId: tri.provinceId,
      establishmentId: tri.estabelecimentoId,
      legalAlertTag: 'TRIAGEM_SAUDE_72H',
      legalBasisLabel: 'Art. 14.º NEP · SLA 72h'
    });
  }

  // 9. Solicitações de Saída Médica sem condução externa vinculada ainda (deduplicadas por conducaoId)
  const linkedConductionIds = new Set(input.conductions.map((c) => c.conducaoId));
  for (const ssm of input.healthExitRequests || []) {
    if (ssm.estado === 'CONCLUIDA' || ssm.estado === 'CANCELADA') continue;
    if (ssm.conducaoId && linkedConductionIds.has(ssm.conducaoId)) continue;
    putEvent({
      id: `cond_health_req:${ssm.id}`,
      sourceModule: 'SAUDE',
      sourceRecordId: ssm.id,
      furId: ssm.furId,
      category: 'SAUDE_TRIAGEM',
      priority: ssm.urgencia ? 'ALTA' : 'NORMAL',
      startAt: ssm.dataHoraSugerida || ssm.solicitadoEm,
      status: ssm.estado === 'PENDENTE_ESCOLTA' ? 'PENDENTE' : 'CONFIRMADO',
      title: `Saída Externa: Saúde · ${ssm.unidadeHospitalarDestino}`,
      subtitle: ssm.guiaMedicaRef ? `Guia ${ssm.guiaMedicaRef}` : undefined,
      furLabel: `${ssm.inmateName} (${ssm.matricula})`,
      provinceId: ssm.provinceId,
      establishmentId: ssm.estabelecimentoId
    });
  }

  // 10. Módulo Reabilitação (IDs estritamente determinísticos por sourceModule + sourceRecordId + eventType)
  for (const adm of input.admissions || []) {
    const inm = inmateById.get(adm.inmateId);
    if (inm && isClosedCustody(inm)) continue;
    const furLabel = `${adm.fullName} (${adm.matricula})`;

    // 10a. Observação 30 dias / Prorrogação / Entrevista Diretor (Art. 16.º–19.º NEP)
    const obsMetrics = computeObservationMetrics(adm, new Date(nowMs).toISOString());
    if (!obsMetrics.isConcluded) {
      const obsStatus: OperationalEvent['status'] = obsMetrics.isOverdue
        ? 'ATRASADO'
        : obsMetrics.hasAuthorizedExtension
        ? 'CONFIRMADO'
        : 'PENDENTE';
      putEvent({
        id: `REABILITACAO:${adm.admissionId}:OBS_30D`,
        sourceModule: 'REABILITACAO',
        sourceRecordId: adm.admissionId,
        furId: adm.inmateId,
        category: 'PRAZOS_PENAIS',
        priority: obsMetrics.isOverdue ? 'CRITICA' : obsMetrics.daysRemaining <= 5 ? 'ALTA' : 'NORMAL',
        startAt: obsMetrics.dueAt,
        status: obsStatus,
        title: obsMetrics.hasPendingExtension
          ? 'Observação 30d · Prorrogação Aguarda Diretor SP'
          : obsMetrics.hasAuthorizedExtension
          ? 'Observação Prorrogada (Art. 18.º/19.º NEP)'
          : 'Fim de Observação 30d (Pavilhão de Receção)',
        subtitle: `${obsMetrics.daysElapsed}d decorridos`,
        furLabel,
        provinceId: adm.provinceId,
        establishmentId: adm.establishmentId,
        legalBasisLabel: 'Art. 16.º–19.º NEP'
      });

      if (obsMetrics.daysRemaining <= 7) {
        putEvent({
          id: `REABILITACAO:${adm.admissionId}:ENTREVISTA_DIRETOR`,
          sourceModule: 'REABILITACAO',
          sourceRecordId: adm.admissionId,
          furId: adm.inmateId,
          category: 'PRAZOS_PENAIS',
          priority: obsMetrics.isOverdue ? 'CRITICA' : 'ALTA',
          startAt: obsMetrics.dueAt,
          status: obsMetrics.isOverdue ? 'ATRASADO' : 'PENDENTE',
          title: 'Entrevista Diretor EP · Acta Observação (Art. 19.º n.º 2)',
          subtitle: obsMetrics.daysRemaining <= 0 ? 'Vencida · Requer assinatura' : `Em ${obsMetrics.daysRemaining}d`,
          furLabel,
          provinceId: adm.provinceId,
          establishmentId: adm.establishmentId,
          legalBasisLabel: 'Art. 19.º n.º 2 NEP'
        });
      }
    }

    // 10b. Pedido de Sentença/Acórdão ao Juiz (Art. 20.º NEP — 30d & Insistência única 15d)
    const courtTask = adm.courtRequestTask;
    if (courtTask && courtTask.status !== 'RESPONDIDO') {
      const due30Ms = parseTimestampMs(courtTask.dueAt30Days);
      const is30Late = due30Ms !== null && due30Ms < nowMs;
      putEvent({
        id: `REABILITACAO:${adm.admissionId}:OFICIO_JUIZ_30D`,
        sourceModule: 'REABILITACAO',
        sourceRecordId: adm.admissionId,
        furId: adm.inmateId,
        category: 'PRAZOS_PENAIS',
        priority: is30Late ? 'CRITICA' : 'ALTA',
        startAt: courtTask.dueAt30Days,
        status: is30Late ? 'ATRASADO' : courtTask.status === 'PENDENTE' ? 'PENDENTE' : 'CONFIRMADO',
        title: `Ofício Juiz da Causa (${courtTask.status})`,
        subtitle: courtTask.oficioNumber || 'Art. 20.º NEP · 30 dias',
        furLabel,
        provinceId: adm.provinceId,
        establishmentId: adm.establishmentId,
        legalBasisLabel: 'Art. 20.º NEP · 30d'
      });

      if (courtTask.status === 'ENVIADO' && !courtTask.reiterationAt && courtTask.dueAt15Days) {
        const due15Ms = parseTimestampMs(courtTask.dueAt15Days);
        const is15Late = due15Ms !== null && due15Ms < nowMs;
        putEvent({
          id: `REABILITACAO:${adm.admissionId}:INSISTENCIA_JUIZ_15D`,
          sourceModule: 'REABILITACAO',
          sourceRecordId: adm.admissionId,
          furId: adm.inmateId,
          category: 'PRAZOS_PENAIS',
          priority: is15Late ? 'ALTA' : 'NORMAL',
          startAt: courtTask.dueAt15Days,
          status: is15Late ? 'ATRASADO' : 'PENDENTE',
          title: 'Insistência Única ao Juiz (15 dias)',
          subtitle: courtTask.oficioNumber || 'Art. 20.º NEP',
          furLabel,
          provinceId: adm.provinceId,
          establishmentId: adm.establishmentId,
          legalBasisLabel: 'Art. 20.º NEP · 15d'
        });
      }
    }
  }

  for (const plan of input.rehabPlans || []) {
    if (!plan.proximaRevisaoAt || plan.estado === 'CONCLUIDO') continue;
    const revMs = parseTimestampMs(plan.proximaRevisaoAt);
    const isLate = revMs !== null && revMs < nowMs;
    putEvent({
      id: `REABILITACAO:${plan.id}:REVISAO_PLANO`,
      sourceModule: 'REABILITACAO',
      sourceRecordId: plan.id,
      furId: plan.furId,
      category: 'PRAZOS_PENAIS',
      priority: isLate ? 'ALTA' : 'NORMAL',
      startAt: plan.proximaRevisaoAt,
      status: isLate ? 'ATRASADO' : 'PENDENTE',
      title: `Revisão ${plan.tipo} (${plan.planNumber})`,
      subtitle: `Versão v${plan.version} · ${plan.estado}`,
      furLabel: `${plan.inmateName} (${plan.matricula})`,
      provinceId: plan.provinceId,
      establishmentId: plan.estabelecimentoId,
      legalBasisLabel: 'Art. 21.º NEP · PIR/PIA'
    });
  }

  for (const edu of input.rehabEducations || []) {
    if (!edu.proximaAvaliacaoAt || edu.estado !== 'ATIVA') continue;
    const evalMs = parseTimestampMs(edu.proximaAvaliacaoAt);
    const isLate = evalMs !== null && evalMs < nowMs;
    putEvent({
      id: `REABILITACAO:${edu.id}:AVALIACAO_ENSINO`,
      sourceModule: 'REABILITACAO',
      sourceRecordId: edu.id,
      furId: edu.furId,
      category: 'PRAZOS_PENAIS',
      priority: isLate ? 'ALTA' : 'NORMAL',
      startAt: edu.proximaAvaliacaoAt,
      status: isLate ? 'ATRASADO' : 'PENDENTE',
      title: `Avaliação Ensino · ${edu.curso}`,
      subtitle: edu.instituicaoFormador,
      furLabel: `${edu.inmateName} (${edu.matricula})`,
      provinceId: edu.provinceId,
      establishmentId: edu.estabelecimentoId,
      legalBasisLabel: 'Art. 59.º Lei 8/08'
    });
  }

  for (const wrk of input.rehabWorks || []) {
    if (!wrk.proximaAvaliacaoAt || wrk.estado !== 'ATIVO') continue;
    const evalMs = parseTimestampMs(wrk.proximaAvaliacaoAt);
    const isLate = evalMs !== null && evalMs < nowMs;
    putEvent({
      id: `REABILITACAO:${wrk.id}:AVALIACAO_TRABALHO`,
      sourceModule: 'REABILITACAO',
      sourceRecordId: wrk.id,
      furId: wrk.furId,
      category: 'PRAZOS_PENAIS',
      priority: isLate ? 'ALTA' : 'NORMAL',
      startAt: wrk.proximaAvaliacaoAt,
      status: isLate ? 'ATRASADO' : 'PENDENTE',
      title: `Avaliação Laboral · ${wrk.atividade}`,
      subtitle: wrk.entidade,
      furLabel: `${wrk.inmateName} (${wrk.matricula})`,
      provinceId: wrk.provinceId,
      establishmentId: wrk.estabelecimentoId,
      legalBasisLabel: 'Art. 60.º–62.º Lei 8/08'
    });
  }

  for (const op of input.rehabOpinions || []) {
    if (op.estado !== 'PENDENTE') continue;
    putEvent({
      id: `REABILITACAO:${op.id}:PARECER_PENDENTE`,
      sourceModule: 'REABILITACAO',
      sourceRecordId: op.id,
      furId: op.furId,
      category: 'PRAZOS_PENAIS',
      priority: 'ALTA',
      startAt: op.dataParecer,
      status: 'PENDENTE',
      title: `Parecer Reabilitação Pendente (${op.parecerNumber})`,
      subtitle: op.finalidade || 'Informativo',
      furLabel: `${op.inmateName} (${op.matricula})`,
      provinceId: op.provinceId,
      establishmentId: op.estabelecimentoId,
      legalBasisLabel: 'Parecer Técnico'
    });
  }

  // 11. Saúde Complemento Legal (Art. 57.º/60.º Lei 8/08 — revisão de aptidão laboral, acompanhamento prioritário e inspeções sanitárias)
  for (const inm of input.inmates) {
    if (isClosedCustody(inm)) continue;
    const wf = inm.healthAlerts?.workFitness;
    if (wf?.nextReviewAt) {
      const daysToReview = diffDaysIso(todayIso, normalizeIsoDateOnly(wf.nextReviewAt));
      if (daysToReview <= 15) {
        const isLate = daysToReview < 0;
        putEvent({
          id: `SAUDE:${inm.inmateId}:APTIDAO_TRABALHO`,
          sourceModule: 'SAUDE',
          sourceRecordId: inm.inmateId,
          furId: inm.inmateId,
          category: 'SAUDE_TRIAGEM',
          priority: isLate ? 'ALTA' : 'NORMAL',
          startAt: wf.nextReviewAt,
          status: isLate ? 'ATRASADO' : 'PENDENTE',
          title: 'Revisão Aptidão Trabalho Prisional',
          subtitle: `${wf.status}${wf.functionalRestrictions ? ` · ${wf.functionalRestrictions}` : ''}`,
          furLabel: `${inm.profile.fullName} (${inm.profile.matricula})`,
          provinceId: inm.provinceId,
          establishmentId: inm.establishmentId,
          legalAlertTag: 'APTIDAO_TRABALHO',
          legalBasisLabel: 'Art. 57.º/1/c & 60.º Lei 8/08'
        });
      }
    }
  }

  for (const pf of input.priorityFollowUps || []) {
    if (pf.status !== 'ATIVO' || !pf.nextEvaluationAt) continue;
    const isLate = normalizeIsoDateOnly(pf.nextEvaluationAt) < todayIso;
    putEvent({
      id: `SAUDE:${pf.id}:ACOMPANHAMENTO_PRIORITARIO`,
      sourceModule: 'SAUDE',
      sourceRecordId: pf.id,
      furId: pf.furId,
      category: 'SAUDE_TRIAGEM',
      priority: isLate || pf.priority === 'CRITICA' ? 'CRITICA' : 'ALTA',
      startAt: pf.nextEvaluationAt,
      status: isLate ? 'ATRASADO' : 'PENDENTE',
      title: `Acompanhamento Clínico Prioritário (${pf.category})`,
      subtitle: pf.referral || pf.priority,
      furLabel: `${pf.inmateName} (${pf.matricula})`,
      provinceId: pf.provinceId,
      establishmentId: pf.establishmentId,
      legalAlertTag: 'ACOMPANHAMENTO_PRIORITARIO',
      legalBasisLabel: 'Saúde Prioritária'
    });
  }

  for (const insp of input.sanitaryInspections || []) {
    if (insp.status !== 'PENDENTE_RECOMENDACOES' || !insp.prazoCumprimento) continue;
    const isLate = normalizeIsoDateOnly(insp.prazoCumprimento) < todayIso;
    putEvent({
      id: `SAUDE:${insp.id}:INSPECAO_SANITARIA`,
      sourceModule: 'SAUDE',
      sourceRecordId: insp.id,
      category: 'SAUDE_TRIAGEM',
      priority: isLate ? 'ALTA' : 'NORMAL',
      startAt: insp.prazoCumprimento,
      status: isLate ? 'ATRASADO' : 'PENDENTE',
      title: `Inspeção Sanitária · ${insp.unitOrLocation}`,
      subtitle: `${insp.reportNumber} · Recomendações ao Diretor`,
      provinceId: insp.provinceId,
      establishmentId: insp.establishmentId,
      legalAlertTag: 'INSPECAO_SANITARIA',
      legalBasisLabel: 'Art. 57.º/2 Lei 8/08'
    });
  }

  return sortOperationalEvents(Array.from(byKey.values()));
}

/**
 * Segurança & Privacidade (Camada de Dados):
 * - Filtra eventos por jurisdição e perfil do utilizador.
 * - Para perfis PORTARIA e SEGURANCA (GATE_SECURITY / OPERATIONAL_OFFICER),
 *   mascara eventos de SAUDE estritamente como 'Saída Externa: Saúde' (zero dados clínicos).
 */
export function filterAndMaskEventsForRole(
  events: OperationalEvent[],
  user: PnapUser,
  requestedProvinceId?: ProvinceId
): OperationalEvent[] {
  const role = user.assignments.role;
  const maskHealthStrict = isSecurityOrGateRole(role);
  const clinicalAllowed = isClinicalRole(role);

  const visible = events
    .filter((ev) => {
      if (
        !canUserAccessProvinceEstablishment(
          user,
          ev.provinceId,
          ev.establishmentId,
          requestedProvinceId
        )
      ) {
        return false;
      }

      // Alinhado com firestore.rules: HEALTH_SPECIALIST não acede a processos penais nem Reabilitação
      if (
        clinicalAllowed &&
        (ev.sourceModule === 'CONTROLO_PENAL' || ev.sourceModule === 'REABILITACAO')
      ) {
        return false;
      }

      // PORTARIA / SEGURANCA não recebe triagens clínicas internas (apenas saídas externas mascaradas)
      if (
        maskHealthStrict &&
        ev.sourceModule === 'SAUDE' &&
        !ev.id.startsWith('cond:') &&
        !ev.id.startsWith('cond_health_req:')
      ) {
        return false;
      }

      // Sigilo Clínico: perfis não-clínicos nunca recebem eventos de Acompanhamento Prioritário ou Aptidão clínica na Agenda
      if (
        !clinicalAllowed &&
        ev.sourceModule === 'SAUDE' &&
        (ev.legalAlertTag === 'ACOMPANHAMENTO_PRIORITARIO' || ev.legalAlertTag === 'APTIDAO_TRABALHO')
      ) {
        return false;
      }

      return true;
    })
    .map((ev): OperationalEvent => {
      if (ev.sourceModule === 'SAUDE' && maskHealthStrict) {
        return {
          ...ev,
          title: 'Saída Externa: Saúde',
          subtitle: undefined,
          legalBasisLabel: undefined
        };
      }
      if (ev.sourceModule === 'SAUDE' && !clinicalAllowed) {
        // Perfis não-clínicos (Direção / Controlo Penal) veem apenas indicação operacional sem detalhes clínicos
        return {
          ...ev,
          subtitle: undefined
        };
      }
      return ev;
    });

  return sortOperationalEvents(visible);
}

export function filterEventsByTimeWindow(
  events: OperationalEvent[],
  window: AgendaTimeWindow,
  nowIso?: string
): OperationalEvent[] {
  const nowMs = parseTimestampMs(nowIso) ?? Date.now();
  const todayIso = new Date(nowMs).toISOString().slice(0, 10);
  const tomorrowIso = new Date(nowMs + MS_PER_DAY).toISOString().slice(0, 10);
  const todayStartMs = Date.parse(`${todayIso}T00:00:00Z`);
  const todayEndMs = Date.parse(`${todayIso}T23:59:59Z`);
  const tomorrowStartMs = Date.parse(`${tomorrowIso}T00:00:00Z`);
  const tomorrowEndMs = Date.parse(`${tomorrowIso}T23:59:59Z`);

  return events.filter((ev) => {
    const isCriticalOpen =
      ev.status !== 'CONCLUIDO' && (ev.priority === 'CRITICA' || ev.status === 'ATRASADO');
    const ms = parseTimestampMs(ev.startAt);
    if (ms === null) return isCriticalOpen;

    switch (window) {
      case 'HOJE':
        return isCriticalOpen || (ms >= todayStartMs && ms <= todayEndMs);
      case 'AMANHA':
        return ms >= tomorrowStartMs && ms <= tomorrowEndMs;
      case '72H':
        return isCriticalOpen || (ms >= todayStartMs && ms <= nowMs + 72 * MS_PER_HOUR);
      case '7D':
        return isCriticalOpen || (ms >= todayStartMs && ms <= todayStartMs + 7 * MS_PER_DAY);
      case 'MES':
        // Inclui janela de 60 dias para alertas Art. 43.º Lei 8/08
        return (
          isCriticalOpen ||
          ev.legalAlertTag === 'SOLTURA_60D' ||
          (ms >= todayStartMs && ms <= todayStartMs + 31 * MS_PER_DAY)
        );
    }
  });
}

export function sortOperationalEvents(events: OperationalEvent[]): OperationalEvent[] {
  return [...events].sort((a, b) => {
    const pDiff = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
    if (pDiff !== 0) return pDiff;

    const aConcluded = a.status === 'CONCLUIDO' ? 1 : 0;
    const bConcluded = b.status === 'CONCLUIDO' ? 1 : 0;
    if (aConcluded !== bConcluded) return aConcluded - bConcluded;

    const aAck = a.ackBy ? 1 : 0;
    const bAck = b.ackBy ? 1 : 0;
    if (aAck !== bAck) return aAck - bAck;

    return a.startAt.localeCompare(b.startAt);
  });
}
