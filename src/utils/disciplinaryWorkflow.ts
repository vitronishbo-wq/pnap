import type {
  DisciplinaryProcessState,
  DisciplinarySanctionType,
  DisciplinarySeverity,
  EstablishmentProfile,
  Inmate,
  InmateIncident,
  IsolationHealthTask,
  ProcessoDisciplinar
} from '../types/pnap';
import {
  listCompatibleDestinationCells,
  validateInternalCellCompatibility,
  type CompatibleCellOption
} from './internalMovementEngine';

export interface SanctionLegalSpec {
  sancaoTipo: DisciplinarySanctionType;
  label: string;
  legalArticle: string;
  minDays: number;
  maxDays: number;
  unitLabel: string;
  allowsSummaryNoFormalProcess?: boolean;
}

export const DISCIPLINARY_SEVERITY_LABELS: Record<DisciplinarySeverity, string> = {
  LEVE: 'Leve',
  GRAVE: 'Grave',
  MUITO_GRAVE: 'Muito Grave'
};

export const DISCIPLINARY_STATE_LABELS: Record<DisciplinaryProcessState, string> = {
  AUTO_NOTICIA: 'Auto de Notícia',
  INSTRUCAO_DEFESA: 'Instrução / Defesa',
  AGUARDANDO_DECISAO: 'Aguardando Decisão',
  AGUARDANDO_RECURSO: 'Aguardando Recurso (7d úteis)',
  SANCAO_EM_EXECUCAO: 'Sanção em Execução',
  CONCLUIDO: 'Concluído',
  ARQUIVADO: 'Arquivado',
  REVOGADO: 'Revogado'
};

export const DISCIPLINARY_SANCTION_LABELS: Record<DisciplinarySanctionType, string> = {
  ADMOESTACAO: 'Admoestação',
  PRIVACAO_ATOS_RECREATIVOS: 'Privação de Atos Recreativos',
  ISOLAMENTO_CELA: 'Internamento em Cela Disciplinar',
  PRIVACAO_SAIDA: 'Privação de Licença de Saída',
  PRIVACAO_COMUNICACOES_VISITAS: 'Privação de Comunicações e Visitas',
  PRIVACAO_ATIVIDADES_CULTURAIS_DESPORTIVAS: 'Privação de Atividades Culturais/Desportivas'
};

/**
 * Matriz Legal Estrita — Art. 88.º Lei n.º 8/08 (Hard Validation)
 * - LEVE: ADMOESTACAO (Art. 85.º n.º 2) | PRIVACAO_ATOS_RECREATIVOS (1 a 8 dias)
 * - GRAVE: ISOLAMENTO_CELA (1 a 5 dias) | PRIVACAO_SAIDA (até 3 meses = 90d) | PRIVACAO_COMUNICACOES_VISITAS (até 2 meses = 60d) | PRIVACAO_ATIVIDADES_CULTURAIS_DESPORTIVAS (até 2 meses = 60d)
 * - MUITO_GRAVE: ISOLAMENTO_CELA (6 a 21 dias seguidos)
 */
export const DISCIPLINARY_SANCTION_MATRIX: Record<
  DisciplinarySeverity,
  Record<string, SanctionLegalSpec>
> = {
  LEVE: {
    ADMOESTACAO: {
      sancaoTipo: 'ADMOESTACAO',
      label: DISCIPLINARY_SANCTION_LABELS.ADMOESTACAO,
      legalArticle: 'Art. 85.º n.º 2 / Art. 88.º Lei 8/08',
      minDays: 0,
      maxDays: 0,
      unitLabel: 'ato imediato',
      allowsSummaryNoFormalProcess: true
    },
    PRIVACAO_ATOS_RECREATIVOS: {
      sancaoTipo: 'PRIVACAO_ATOS_RECREATIVOS',
      label: DISCIPLINARY_SANCTION_LABELS.PRIVACAO_ATOS_RECREATIVOS,
      legalArticle: 'Art. 88.º Lei 8/08',
      minDays: 1,
      maxDays: 8,
      unitLabel: '1 a 8 dias'
    }
  },
  GRAVE: {
    ISOLAMENTO_CELA: {
      sancaoTipo: 'ISOLAMENTO_CELA',
      label: DISCIPLINARY_SANCTION_LABELS.ISOLAMENTO_CELA,
      legalArticle: 'Art. 88.º / Art. 90.º Lei 8/08',
      minDays: 1,
      maxDays: 5,
      unitLabel: '1 a 5 dias'
    },
    PRIVACAO_SAIDA: {
      sancaoTipo: 'PRIVACAO_SAIDA',
      label: DISCIPLINARY_SANCTION_LABELS.PRIVACAO_SAIDA,
      legalArticle: 'Art. 88.º Lei 8/08',
      minDays: 1,
      maxDays: 90,
      unitLabel: 'até 3 meses (1 a 90 dias)'
    },
    PRIVACAO_COMUNICACOES_VISITAS: {
      sancaoTipo: 'PRIVACAO_COMUNICACOES_VISITAS',
      label: DISCIPLINARY_SANCTION_LABELS.PRIVACAO_COMUNICACOES_VISITAS,
      legalArticle: 'Art. 88.º Lei 8/08',
      minDays: 1,
      maxDays: 60,
      unitLabel: 'até 2 meses (1 a 60 dias)'
    },
    PRIVACAO_ATIVIDADES_CULTURAIS_DESPORTIVAS: {
      sancaoTipo: 'PRIVACAO_ATIVIDADES_CULTURAIS_DESPORTIVAS',
      label: DISCIPLINARY_SANCTION_LABELS.PRIVACAO_ATIVIDADES_CULTURAIS_DESPORTIVAS,
      legalArticle: 'Art. 88.º Lei 8/08',
      minDays: 1,
      maxDays: 60,
      unitLabel: 'até 2 meses (1 a 60 dias)'
    }
  },
  MUITO_GRAVE: {
    ISOLAMENTO_CELA: {
      sancaoTipo: 'ISOLAMENTO_CELA',
      label: DISCIPLINARY_SANCTION_LABELS.ISOLAMENTO_CELA,
      legalArticle: 'Art. 88.º / Art. 90.º Lei 8/08',
      minDays: 6,
      maxDays: 21,
      unitLabel: '6 a 21 dias seguidos'
    }
  }
};

export function getAllowedSanctionsForSeverity(
  gravidade: DisciplinarySeverity
): SanctionLegalSpec[] {
  return Object.values(DISCIPLINARY_SANCTION_MATRIX[gravidade] || {});
}

export function validateSanctionByLegalMatrix(
  gravidade: DisciplinarySeverity,
  sancaoTipo?: DisciplinarySanctionType,
  duracaoDias?: number
): { valid: boolean; spec?: SanctionLegalSpec; message?: string } {
  if (!sancaoTipo) {
    return { valid: false, message: 'Selecione o tipo de sanção disciplinar.' };
  }
  const allowedMap = DISCIPLINARY_SANCTION_MATRIX[gravidade];
  const spec = allowedMap?.[sancaoTipo];
  if (!spec) {
    return {
      valid: false,
      message: `Sanção ${DISCIPLINARY_SANCTION_LABELS[sancaoTipo]} é legalmente incompatível com infração ${DISCIPLINARY_SEVERITY_LABELS[gravidade]} (Art. 88.º Lei 8/08).`
    };
  }

  if (sancaoTipo === 'ADMOESTACAO') {
    if (duracaoDias !== undefined && duracaoDias !== 0) {
      return {
        valid: false,
        message: 'ADMOESTACAO não admite duração em dias.'
      };
    }
    return { valid: true, spec };
  }

  const days = Number(duracaoDias);
  if (!Number.isInteger(days) || days < spec.minDays || days > spec.maxDays) {
    return {
      valid: false,
      message: `Duração fora do limite legal (Art. 88.º Lei 8/08): ${spec.label} em gravidade ${DISCIPLINARY_SEVERITY_LABELS[gravidade]} exige ${spec.unitLabel}.`
    };
  }

  return { valid: true, spec };
}

/**
 * Soma N dias úteis (segunda a sexta) a partir de uma data ISO para prazo de recurso (Art. 95.º Lei 8/08: 7 dias úteis).
 */
export function addBusinessDaysIso(startIso: string, businessDays = 7): string {
  const base = new Date(startIso || Date.now());
  const d = Number.isNaN(base.getTime()) ? new Date() : new Date(base.getTime());
  let remaining = Math.max(0, Math.trunc(businessDays));
  while (remaining > 0) {
    d.setUTCDate(d.getUTCDate() + 1);
    const dayOfWeek = d.getUTCDay();
    if (dayOfWeek !== 0 && dayOfWeek !== 6) {
      remaining -= 1;
    }
  }
  return d.toISOString();
}

export function addCalendarDaysIso(startIso: string, days: number): string {
  const base = new Date(startIso || Date.now());
  const d = Number.isNaN(base.getTime()) ? new Date() : new Date(base.getTime());
  d.setUTCDate(d.getUTCDate() + Math.max(0, Math.trunc(days)));
  return d.toISOString();
}

export function mapIncidentSeverityToDisciplinary(
  sev: InmateIncident['severity']
): DisciplinarySeverity {
  if (sev === 'CRITICA') return 'MUITO_GRAVE';
  if (sev === 'ALTA') return 'GRAVE';
  return 'LEVE';
}

/**
 * Art. 85.º, 91.º e 92.º Lei 8/08:
 * Bloqueia decisão sancionatória sem audição do recluso (declaração assinada ou auto de recusa documentado)
 * e sem provas/testemunhas registadas.
 */
export function evaluateDefenseReadiness(proc: ProcessoDisciplinar): {
  ready: boolean;
  missing: string[];
} {
  const missing: string[] = [];
  const hearing = proc.audicaoRecluso;
  if (!hearing || !hearing.declaracaoTexto?.trim()) {
    missing.push('audição do recluso (declaração escrita/assinada ou auto de recusa)');
  } else if (
    hearing.modalidade === 'DECLARACAO_ASSINADA' &&
    !hearing.assinadoRecluso
  ) {
    missing.push('assinatura do recluso na declaração escrita');
  } else if (
    hearing.modalidade === 'AUTO_RECUSA' &&
    !hearing.testemunhaRecusa?.trim()
  ) {
    missing.push('identificação de testemunha no auto de recusa');
  }

  const hasEvidenceOrWitness =
    (proc.testemunhas && proc.testemunhas.length > 0) ||
    (proc.meiosApreendidos && proc.meiosApreendidos.length > 0) ||
    (proc.documentos && proc.documentos.length > 0);
  if (!hasEvidenceOrWitness) {
    missing.push('testemunhas, meios apreendidos ou prova documental na instrução');
  }

  return { ready: missing.length === 0, missing };
}

export function canStartSanctionExecution(
  proc: ProcessoDisciplinar,
  nowIso = new Date().toISOString()
): { allowed: boolean; reason?: string } {
  if (proc.estado === 'SANCAO_EM_EXECUCAO') {
    return { allowed: false, reason: 'Sanção já se encontra em execução.' };
  }
  if (proc.estado === 'CONCLUIDO' || proc.estado === 'ARQUIVADO' || proc.estado === 'REVOGADO') {
    return { allowed: false, reason: `Processo já encerrado no estado ${proc.estado}.` };
  }
  if (proc.estado !== 'AGUARDANDO_RECURSO' && proc.estado !== 'AGUARDANDO_DECISAO') {
    return {
      allowed: false,
      reason: 'A execução exige decisão sancionatória prévia do Diretor.'
    };
  }
  if (!proc.decisao || proc.decisao.resultado !== 'SANCIONADO') {
    return {
      allowed: false,
      reason: 'Decisão sancionatória ausente.'
    };
  }
  if (!proc.decisao.comunicacaoRecluso?.comunicada) {
    return {
      allowed: false,
      reason: 'Obrigatório registar comunicação da decisão ao recluso antes da execução.'
    };
  }

  if (proc.estado === 'AGUARDANDO_RECURSO') {
    const rec = proc.recurso;
    if (rec?.interposto && (!rec.decisaoRecurso || rec.decisaoRecurso === 'PENDENTE')) {
      return {
        allowed: false,
        reason: 'Execução suspensa por recurso interposto pendente de decisão (Art. 95.º Lei 8/08).'
      };
    }
    if (rec?.decisaoRecurso === 'PROVIDO_REVOGADO') {
      return {
        allowed: false,
        reason: 'Sanção revogada em sede de recurso.'
      };
    }
    const deadlineMs = rec?.prazoLimite7DiasUteis ? Date.parse(rec.prazoLimite7DiasUteis) : NaN;
    const nowMs = Date.parse(nowIso);
    const hasCautelar =
      Boolean(proc.decisao.medidaCautelar) &&
      Boolean(proc.decisao.medidaCautelarJustificacao?.trim());
    if (
      !hasCautelar &&
      !Number.isNaN(deadlineMs) &&
      nowMs < deadlineMs &&
      rec?.decisaoRecurso !== 'IMPROCEDENTE' &&
      rec?.decisaoRecurso !== 'PROVIDO_ATENUADO'
    ) {
      return {
        allowed: false,
        reason: `Prazo legal de recurso (7 dias úteis) vigente até ${rec?.prazoLimite7DiasUteis.slice(0, 10)} (Art. 95.º Lei 8/08).`
      };
    }
  }

  return { allowed: true };
}

export function listAvailableDisciplinaryCells(params: {
  est: EstablishmentProfile | undefined;
  inmate: Inmate | undefined;
  allInmatesInUnit: Inmate[];
}): CompatibleCellOption[] {
  if (!params.est || !params.inmate) return [];
  const res = listCompatibleDestinationCells({
    est: params.est,
    inmate: params.inmate,
    allInmatesInUnit: params.allInmatesInUnit,
    movInternaTipo: 'ISOLAMENTO_CAUTELAR_DISCIPLINAR'
  });
  // Exigir pavilhão ISOLAMENTO_DISCIPLINAR com vaga livre
  return res.compatibleCells.filter(
    (c) => c.pavilionTipo === 'ISOLAMENTO_DISCIPLINAR' && !c.isAtOrOverCapacity && c.freeSpots > 0
  );
}

export function verifyDisciplinaryCellAvailability(params: {
  est: EstablishmentProfile | undefined;
  inmate: Inmate;
  allInmatesInUnit: Inmate[];
  pavilionId: string;
  blockId: string;
  cellId: string;
}): { valid: boolean; pavilionName?: string; cellCode?: string; message?: string } {
  if (!params.est) {
    return { valid: false, message: 'Estabelecimento não encontrado para alocar cela disciplinar.' };
  }
  const pav = (params.est.pavilions || []).find((p) => p.pavilionId === params.pavilionId);
  if (!pav || pav.pavilhaoTipo !== 'ISOLAMENTO_DISCIPLINAR') {
    return {
      valid: false,
      message: 'A execução de ISOLAMENTO_CELA exige pavilhão configurado como ISOLAMENTO_DISCIPLINAR (Art. 90.º Lei 8/08).'
    };
  }
  const blk = (pav.blocks || []).find((b) => b.blockId === params.blockId);
  const cell = blk?.cells.find((c) => c.cellId === params.cellId);
  if (!blk || !cell) {
    return { valid: false, message: 'Cela disciplinar selecionada não localizada na estrutura da unidade.' };
  }
  const compat = validateInternalCellCompatibility({
    est: params.est,
    inmate: params.inmate,
    allInmatesInUnit: params.allInmatesInUnit,
    targetPavilion: pav,
    targetBlock: blk,
    targetCell: cell,
    movInternaTipo: 'ISOLAMENTO_CAUTELAR_DISCIPLINAR'
  });
  if (!compat.valid) {
    return { valid: false, message: compat.message || `Cela ${cell.code} incompatível para isolamento.` };
  }
  if (compat.capacity <= 0 || compat.occupied >= compat.capacity) {
    return {
      valid: false,
      message: `Cela disciplinar ${cell.code} sem vaga disponível (${compat.occupied}/${compat.capacity}).`
    };
  }
  return { valid: true, pavilionName: pav.name, cellCode: cell.code };
}

/**
 * Art. 135.º Dec. Exec. 272/16 (NEP):
 * Cria tarefas diárias obrigatórias na Saúde para assistência médica e medicamentosa durante todo o isolamento
 * sem bloquear o início do isolamento por parecer médico prévio.
 */
export function generateIsolationHealthTasks(proc: ProcessoDisciplinar): IsolationHealthTask[] {
  if (proc.sancaoTipo !== 'ISOLAMENTO_CELA' || !proc.sancaoInicio || !proc.sancaoDuracaoDias) {
    return [];
  }
  const days = Math.max(1, Math.trunc(proc.sancaoDuracaoDias));
  const startBase = new Date(proc.sancaoInicio);
  const baseMs = Number.isNaN(startBase.getTime()) ? Date.now() : startBase.getTime();
  const tasks: IsolationHealthTask[] = [];
  for (let i = 0; i < days; i += 1) {
    const dayDate = new Date(baseMs + i * 86_400_000).toISOString().slice(0, 10);
    tasks.push({
      taskId: `isht-${proc.id}-d${i + 1}`,
      processoId: proc.id,
      caseNumber: proc.caseNumber,
      furId: proc.furId,
      matricula: proc.matricula,
      inmateName: proc.inmateName,
      provinceId: proc.provinceId,
      estabelecimentoId: proc.estabelecimentoId,
      diaNumero: i + 1,
      dataPrevista: dayDate,
      status: 'PENDENTE'
    });
  }
  return tasks;
}

/**
 * Projeta o estado disciplinar dos processos formais na FUR para bloquear Licenças e Visitas.
 */
export function computeDisciplinaryFurProjection(
  inmate: Inmate,
  allCasesForInmate: ProcessoDisciplinar[]
): Inmate['disciplinary'] {
  const base = { ...(inmate.disciplinary || { infractionsCount: 0, sanctionHistory: [] }) };
  const activeExec = allCasesForInmate.filter((c) => c.estado === 'SANCAO_EM_EXECUCAO');
  const activeOpen = allCasesForInmate.filter(
    (c) =>
      c.estado === 'AUTO_NOTICIA' ||
      c.estado === 'INSTRUCAO_DEFESA' ||
      c.estado === 'AGUARDANDO_DECISAO' ||
      c.estado === 'AGUARDANDO_RECURSO' ||
      c.estado === 'SANCAO_EM_EXECUCAO'
  );

  let privacaoSaidaUntil: string | undefined;
  let visitsBlockedUntil: string | undefined = base.visitsBlockedUntil;
  let privacaoAtividadesUntil: string | undefined;
  const activeLabels: string[] = [];

  for (const c of activeExec) {
    const endDateOnly = (c.sancaoFimPrevisto || '').slice(0, 10);
    if (c.sancaoTipo) {
      activeLabels.push(`${c.caseNumber}: ${DISCIPLINARY_SANCTION_LABELS[c.sancaoTipo]}`);
    }
    if (c.sancaoTipo === 'PRIVACAO_SAIDA' && endDateOnly) {
      if (!privacaoSaidaUntil || endDateOnly > privacaoSaidaUntil) {
        privacaoSaidaUntil = endDateOnly;
      }
    }
    if (c.sancaoTipo === 'PRIVACAO_COMUNICACOES_VISITAS' && endDateOnly) {
      if (!visitsBlockedUntil || endDateOnly > visitsBlockedUntil) {
        visitsBlockedUntil = endDateOnly;
      }
    }
    if (
      (c.sancaoTipo === 'PRIVACAO_ATIVIDADES_CULTURAIS_DESPORTIVAS' ||
        c.sancaoTipo === 'PRIVACAO_ATOS_RECREATIVOS') &&
      endDateOnly
    ) {
      if (!privacaoAtividadesUntil || endDateOnly > privacaoAtividadesUntil) {
        privacaoAtividadesUntil = endDateOnly;
      }
    }
  }

  return {
    ...base,
    activeDisciplinaryCaseIds: activeOpen.map((c) => c.id),
    activeSanction: activeLabels.length > 0 ? activeLabels.join(' · ') : undefined,
    visitsBlockedUntil,
    privacaoSaidaUntil,
    privacaoAtividadesUntil
  };
}
