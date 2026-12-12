import type {
  AdmissionRecord,
  CrimeFamilyCode,
  DefinitiveBlockCode,
  IndividualPlanKind,
  Inmate,
  MatriculaEnsinoFormacao,
  ModalidadeEnsinoFormacao,
  ParecerReabilitacao,
  PlanoIndividualReabilitacao,
  PnapUser,
  ProvinceId,
  RegistoTrabalhoOficina,
  RehabilitationCrimeFamilyBucket,
  RehabilitationWorkspaceKpis,
  TipoEntidadeTrabalho
} from '../types/pnap';
import { calculateAgeYearsAtDate, computeSlaDaysDeadline } from './admissionWorkflow';
import { resolveCustodyFromInmate } from './furStateMachine';
import { isPhysicalLocationInUserScope } from './scopePolicy';

export const REHAB_CRIME_BUCKET_LABELS: Record<RehabilitationCrimeFamilyBucket, string> = {
  PESSOAS: 'Pessoas -> Bloco A',
  PROPRIEDADE: 'Propriedade -> Bloco B',
  ORDEM_TRANQUILIDADE: 'Ordem e Tranquilidade -> Bloco C'
};

export const MODALIDADE_ENSINO_LABELS: Record<ModalidadeEnsinoFormacao, string> = {
  ALFABETIZACAO: 'Alfabetização',
  ESCOLARIDADE: 'Escolaridade Geral',
  FORMACAO_PROFISSIONAL: 'Formação Profissional'
};

export const TIPO_ENTIDADE_TRABALHO_LABELS: Record<TipoEntidadeTrabalho, string> = {
  PUBLICA_EP: 'Estabelecimento / Entidade Pública',
  PRIVADA: 'Entidade Privada (Consentimento Expresso Art. 60.º n.º 4)'
};

export function canUserScopeRehab(
  user: PnapUser,
  provinceId: ProvinceId | string,
  establishmentId?: string,
  requestedProvinceId?: ProvinceId,
  subUnit?: { pavilionId?: string; blockId?: string; cellId?: string }
): boolean {
  const role = user.assignments.role;
  const isGlobal =
    role === 'CENTRAL_ADMIN' ||
    (role === 'AUDITOR_INSPECTOR' && user.assignments.assignedProvinceId === 'all');

  if (isGlobal) {
    return !requestedProvinceId || provinceId === requestedProvinceId;
  }
  if (provinceId !== user.assignments.assignedProvinceId) return false;
  if (
    role !== 'PROVINCIAL_COMMAND' &&
    role !== 'AUDITOR_INSPECTOR' &&
    user.assignments.assignedEstablishmentId &&
    establishmentId
  ) {
    if (establishmentId !== user.assignments.assignedEstablishmentId) {
      return false;
    }
  }
  if (subUnit) {
    return isPhysicalLocationInUserScope(user, {
      provinceId,
      establishmentId,
      ...subUnit
    });
  }
  return true;
}

export interface RehabPermissionResult {
  allowed: boolean;
  reason: string;
}

export function canConsultRehabRecords(
  user: PnapUser,
  provinceId: ProvinceId | string,
  establishmentId?: string
): RehabPermissionResult {
  if (!canUserScopeRehab(user, provinceId, establishmentId)) {
    return { allowed: false, reason: 'Unidade fora da sua jurisdição territorial.' };
  }
  return { allowed: true, reason: 'Consulta técnica autorizada no âmbito da unidade.' };
}

export function canRecordRehabPrimaryInterview(
  user: PnapUser,
  provinceId: ProvinceId | string,
  establishmentId?: string
): RehabPermissionResult {
  if (!canUserScopeRehab(user, provinceId, establishmentId)) {
    return { allowed: false, reason: 'Unidade fora da sua jurisdição territorial.' };
  }
  const role = user.assignments.role;
  if (role === 'REHABILITATION' || role === 'CENTRAL_ADMIN') {
    return { allowed: true, reason: 'Especialista de Reabilitação autorizado.' };
  }
  return {
    allowed: false,
    reason: 'Competência Legal (Art. 16.º NEP): Entrevista Primária reservada ao Reabilitador.'
  };
}

export function canProposeObservationExtension(
  user: PnapUser,
  provinceId: ProvinceId | string,
  establishmentId?: string
): RehabPermissionResult {
  if (!canUserScopeRehab(user, provinceId, establishmentId)) {
    return { allowed: false, reason: 'Unidade fora da sua jurisdição territorial.' };
  }
  const role = user.assignments.role;
  if (role === 'ESTABLISHMENT_DIRECTOR' || role === 'CENTRAL_ADMIN') {
    return { allowed: true, reason: 'Diretor do EP autorizado a propor prorrogação da observação.' };
  }
  return {
    allowed: false,
    reason: 'Competência Legal: apenas o Diretor do EP pode propor prorrogação da observação.'
  };
}

export function canAuthorizeObservationExtension(
  user: PnapUser,
  provinceId: ProvinceId | string
): RehabPermissionResult {
  if (!canUserScopeRehab(user, provinceId)) {
    return { allowed: false, reason: 'Província fora da sua jurisdição.' };
  }
  const role = user.assignments.role;
  // Separação de poderes: Diretor do EP propõe; Diretor Local/Provincial SP (ou Direção Geral) autoriza
  if (role === 'PROVINCIAL_COMMAND' || role === 'CENTRAL_ADMIN') {
    return {
      allowed: true,
      reason: 'Diretor Local SP / Direção Geral autorizado a homologar prorrogação da observação.'
    };
  }
  return {
    allowed: false,
    reason:
      'Competência Legal: prorrogação dos 30 dias exige autorização do Diretor Local SP (Comando Provincial / Direção Geral).'
  };
}

export function canSignDirectorObservationAct(
  user: PnapUser,
  provinceId: ProvinceId | string,
  establishmentId?: string
): RehabPermissionResult {
  if (!canUserScopeRehab(user, provinceId, establishmentId)) {
    return { allowed: false, reason: 'Unidade fora da sua jurisdição territorial.' };
  }
  const role = user.assignments.role;
  if (
    role === 'ESTABLISHMENT_DIRECTOR' ||
    role === 'PROVINCIAL_COMMAND' ||
    role === 'CENTRAL_ADMIN'
  ) {
    return { allowed: true, reason: 'Direção autorizada a concluir a Acta (Art. 19.º n.º 2 NEP).' };
  }
  return {
    allowed: false,
    reason: 'Competência Legal (Art. 19.º n.º 2 NEP): Acta reservada ao Diretor do EP.'
  };
}

export function canManageRehabCourtRequest(
  user: PnapUser,
  provinceId: ProvinceId | string,
  establishmentId?: string
): RehabPermissionResult {
  if (!canUserScopeRehab(user, provinceId, establishmentId)) {
    return { allowed: false, reason: 'Unidade fora da sua jurisdição territorial.' };
  }
  const role = user.assignments.role;
  if (
    role === 'PENAL_CONTROL' ||
    role === 'OPERATIONAL_OFFICER' ||
    role === 'ESTABLISHMENT_DIRECTOR' ||
    role === 'PROVINCIAL_COMMAND' ||
    role === 'CENTRAL_ADMIN' ||
    role === 'REHABILITATION'
  ) {
    return { allowed: true, reason: 'Autorizado para gestão do pedido judicial (Art. 20.º NEP).' };
  }
  return {
    allowed: false,
    reason: 'Sem competência para instruir pedido de sentença/acórdão (Art. 20.º NEP).'
  };
}

export function canManageRehabPlan(
  user: PnapUser,
  provinceId: ProvinceId | string,
  establishmentId?: string
): RehabPermissionResult {
  if (!canUserScopeRehab(user, provinceId, establishmentId)) {
    return { allowed: false, reason: 'Unidade fora da sua jurisdição territorial.' };
  }
  const role = user.assignments.role;
  if (
    role === 'REHABILITATION' ||
    role === 'ESTABLISHMENT_DIRECTOR' ||
    role === 'PROVINCIAL_COMMAND' ||
    role === 'CENTRAL_ADMIN'
  ) {
    return { allowed: true, reason: 'Autorizado a elaborar/rever Plano Individual (PIR/PIA).' };
  }
  return {
    allowed: false,
    reason: 'Competência Legal (Art. 21.º NEP): PIR/PIA reservado à Reabilitação e Direção.'
  };
}

export function canManageRehabActivitiesAndOpinions(
  user: PnapUser,
  provinceId: ProvinceId | string,
  establishmentId?: string
): RehabPermissionResult {
  if (!canUserScopeRehab(user, provinceId, establishmentId)) {
    return { allowed: false, reason: 'Unidade fora da sua jurisdição territorial.' };
  }
  const role = user.assignments.role;
  if (
    role === 'REHABILITATION' ||
    role === 'ESTABLISHMENT_DIRECTOR' ||
    role === 'PROVINCIAL_COMMAND' ||
    role === 'CENTRAL_ADMIN'
  ) {
    return { allowed: true, reason: 'Autorizado para ensino, trabalho e parecer técnico.' };
  }
  return {
    allowed: false,
    reason: 'Apenas Reabilitação ou Direção pode registar atividades e pareceres técnicos.'
  };
}

export function mapCrimeFamilyCodeToRehabBucket(
  crimeFamily?: CrimeFamilyCode | string
): RehabilitationCrimeFamilyBucket {
  if (crimeFamily === 'CONTRA_PESSOAS' || crimeFamily === 'PESSOAS') return 'PESSOAS';
  if (
    crimeFamily === 'CONTRA_PATRIMONIO' ||
    crimeFamily === 'ECONOMICO_FINANCEIRO' ||
    crimeFamily === 'PROPRIEDADE'
  ) {
    return 'PROPRIEDADE';
  }
  return 'ORDEM_TRANQUILIDADE';
}

export function resolveTechnicalBlockRecommendation(
  bucket: RehabilitationCrimeFamilyBucket
): {
  bloco: 'BLOCO_A' | 'BLOCO_B' | 'BLOCO_C';
  definitiveCode: DefinitiveBlockCode;
  label: string;
} {
  if (bucket === 'PESSOAS') {
    return {
      bloco: 'BLOCO_A',
      definitiveCode: 'BLOCO_A_PESSOAS',
      label: 'Bloco A (Crimes contra as Pessoas)'
    };
  }
  if (bucket === 'PROPRIEDADE') {
    return {
      bloco: 'BLOCO_B',
      definitiveCode: 'BLOCO_B_PROPRIEDADE',
      label: 'Bloco B (Crimes contra a Propriedade)'
    };
  }
  return {
    bloco: 'BLOCO_C',
    definitiveCode: 'BLOCO_C_ORDEM_PUBLICA',
    label: 'Bloco C (Ordem e Tranquilidade Pública)'
  };
}

export function resolvePlanKindForInmate(inmate: Inmate): IndividualPlanKind {
  const status = inmate.consolidatedLegalStatus || inmate.legal?.legalStatus;
  if (status === 'CONDENADO' || status === 'TRANSITO_EM_JULGADO') {
    return 'PIR';
  }
  return 'PIA';
}

export function computeObservationMetrics(
  admission: Pick<
    AdmissionRecord,
    'timestamp' | 'triageStartedAt' | 'rehabilitationIntake' | 'observationConclusionAct'
  > | undefined,
  nowIso?: string
): {
  startedAt: string;
  dueAt: string;
  daysElapsed: number;
  daysRemaining: number;
  isOverdue: boolean;
  isConcluded: boolean;
  hasAuthorizedExtension: boolean;
  hasPendingExtension: boolean;
} {
  const nowMs = nowIso ? Date.parse(nowIso) : Date.now();
  const act = admission?.observationConclusionAct;
  const startedAt =
    act?.startedAtReception ||
    admission?.rehabilitationIntake?.observationStartedAt ||
    admission?.triageStartedAt ||
    admission?.timestamp ||
    new Date(nowMs).toISOString();

  const startMs = Date.parse(startedAt);
  const safeStartMs = Number.isFinite(startMs) ? startMs : nowMs;
  const baseDueAt = act?.dueAt30Days || computeSlaDaysDeadline(startedAt, 30);
  const ext = act?.prorrogacao;
  const hasAuthorizedExtension = ext?.estado === 'AUTORIZADA';
  const hasPendingExtension = ext?.estado === 'PENDENTE_AUTORIZACAO_SP';
  const effectiveDueAt =
    (hasAuthorizedExtension && ext?.novoPrazoAt) || act?.effectiveDueAt || baseDueAt;
  const dueMs = Date.parse(effectiveDueAt);
  const safeDueMs = Number.isFinite(dueMs) ? dueMs : safeStartMs + 30 * 86_400_000;

  const daysElapsed = Math.max(0, Math.floor((nowMs - safeStartMs) / 86_400_000));
  const daysRemaining = Math.ceil((safeDueMs - nowMs) / 86_400_000);
  const isConcluded = act?.status === 'CONCLUIDA';

  return {
    startedAt,
    dueAt: effectiveDueAt,
    daysElapsed,
    daysRemaining,
    isOverdue: !isConcluded && nowMs > safeDueMs,
    isConcluded,
    hasAuthorizedExtension,
    hasPendingExtension
  };
}

export function computeEducationPriorityFlags(params: {
  inmate: Inmate;
  leituraEscrita?: 'DOMINA' | 'ELEMENTAR' | 'ANALFABETO';
  modalidade: ModalidadeEnsinoFormacao;
  nowIso?: string;
}): { prioridadeAplicada: boolean; prioridadeMotivos: string[] } {
  const motivos: string[] = [];
  const age = calculateAgeYearsAtDate(params.inmate.profile.dateOfBirth, params.nowIso);
  const edu = (params.inmate.rehabilitation?.educationLevel || '').toLowerCase();
  const isIlliterate =
    params.leituraEscrita === 'ANALFABETO' ||
    edu.includes('analfabet') ||
    edu.includes('sem escolaridade');

  if (params.modalidade === 'ALFABETIZACAO' || params.modalidade === 'ESCOLARIDADE') {
    if (isIlliterate) motivos.push('Prioridade Legal: Analfabetismo (Art. 59.º)');
    if (age !== null && age < 25) motivos.push(`Prioridade Legal: Idade ${age} < 25 anos (Art. 59.º)`);
  } else if (params.modalidade === 'FORMACAO_PROFISSIONAL') {
    if (age !== null && age < 25) {
      motivos.push(`Prioridade Legal: Formação Profissional < 25 anos (${age} anos)`);
    }
  }

  return {
    prioridadeAplicada: motivos.length > 0,
    prioridadeMotivos: motivos
  };
}

export function validateWorkRegistrationPayload(input: {
  atividade?: string;
  entidade?: string;
  tipoEntidade?: TipoEntidadeTrabalho;
  local?: string;
  consentimentoExpresso?: boolean;
  assiduidadePercent?: number;
  remuneracaoPeculio?: number;
}): { valid: boolean; message?: string } {
  if (!input.atividade?.trim() || !input.entidade?.trim() || !input.local?.trim()) {
    return { valid: false, message: 'Atividade, entidade e local são obrigatórios.' };
  }
  if (input.tipoEntidade === 'PRIVADA' && input.consentimentoExpresso !== true) {
    return {
      valid: false,
      message:
        'Bloqueio Legal (Art. 60.º n.º 4 Lei 8/08): trabalho prestado a entidade privada exige consentimento expresso do recluso.'
    };
  }
  if (
    input.assiduidadePercent !== undefined &&
    (Number(input.assiduidadePercent) < 0 || Number(input.assiduidadePercent) > 100)
  ) {
    return { valid: false, message: 'Assiduidade deve estar entre 0% e 100%.' };
  }
  if (input.remuneracaoPeculio !== undefined && Number(input.remuneracaoPeculio) < 0) {
    return { valid: false, message: 'Remuneração / pecúlio não pode ser negativo.' };
  }
  return { valid: true };
}

export function validateCourtRequest15dInsistence(
  task: AdmissionRecord['courtRequestTask'] | undefined,
  nowIso?: string
): { allowed: boolean; isDue15d: boolean; message?: string } {
  if (!task || task.status === 'PENDENTE') {
    return {
      allowed: false,
      isDue15d: false,
      message: 'Envie primeiro o Ofício inicial ao Juiz da Causa (Art. 20.º NEP).'
    };
  }
  if (task.status === 'RESPONDIDO') {
    return {
      allowed: false,
      isDue15d: false,
      message: 'Pedido judicial já respondido pelo Tribunal.'
    };
  }
  if (task.status === 'REITERADO_15D' || task.reiterationAt) {
    return {
      allowed: false,
      isDue15d: false,
      message: 'Insistência única dos 15 dias já emitida para este internamento (Art. 20.º NEP).'
    };
  }
  const nowMs = nowIso ? Date.parse(nowIso) : Date.now();
  const due15Ms = Date.parse(task.dueAt15Days);
  const isDue15d = Number.isFinite(due15Ms) ? nowMs >= due15Ms : true;
  return { allowed: true, isDue15d };
}

export function computeRehabWorkspaceKpis(params: {
  inmates: Inmate[];
  admissions: AdmissionRecord[];
  plans: PlanoIndividualReabilitacao[];
  educations: MatriculaEnsinoFormacao[];
  works: RegistoTrabalhoOficina[];
}): RehabilitationWorkspaceKpis {
  const activeInmates = params.inmates.filter((inm) => {
    const c = resolveCustodyFromInmate(inm);
    return c !== 'LIBERTADO' && c !== 'FALECIDO' && !inm.isTerminalClosure;
  });

  const latestAdmByFur = new Map<string, AdmissionRecord>();
  for (const adm of params.admissions) {
    const prev = latestAdmByFur.get(adm.inmateId);
    if (!prev || adm.timestamp > prev.timestamp) {
      latestAdmByFur.set(adm.inmateId, adm);
    }
  }

  let emObservacao = 0;
  let semPlanoIndividual = 0;

  for (const inm of activeInmates) {
    const adm = latestAdmByFur.get(inm.inmateId);
    const act = adm?.observationConclusionAct;
    if (act && act.status !== 'CONCLUIDA') {
      emObservacao += 1;
    }

    const internamentoId = adm?.admissionId || inm.admission?.admissionId;
    const activePlan = params.plans.find(
      (p) =>
        p.furId === inm.inmateId &&
        (!internamentoId || p.internamentoId === internamentoId) &&
        (p.estado === 'ATIVO' || p.estado === 'REVISAO')
    );
    const hasAdmPlan = adm?.individualPlan?.status === 'ATIVO' || adm?.individualPlan?.status === 'REVISAO';
    if (!activePlan && !hasAdmPlan) {
      semPlanoIndividual += 1;
    }
  }

  const activeFurSet = new Set(activeInmates.map((i) => i.inmateId));
  const emEnsinoFormacao = new Set(
    params.educations
      .filter((e) => e.estado === 'ATIVA' && activeFurSet.has(e.furId))
      .map((e) => e.furId)
  ).size;

  const emTrabalhoOficinas = new Set(
    params.works
      .filter((w) => w.estado === 'ATIVO' && activeFurSet.has(w.furId))
      .map((w) => w.furId)
  ).size;

  return {
    emObservacao,
    semPlanoIndividual,
    emEnsinoFormacao,
    emTrabalhoOficinas
  };
}

export function buildBoundedOperationIds(existing: string[] | undefined, operationId?: string): string[] {
  const list = Array.isArray(existing) ? existing.filter(Boolean) : [];
  const trimmed = operationId?.trim();
  if (!trimmed) return list.slice(-25);
  if (list.includes(trimmed)) return list.slice(-25);
  return [...list, trimmed].slice(-25);
}

export function getLatestOpinionForInmate(
  opinions: ParecerReabilitacao[],
  furId: string,
  internamentoId?: string
): ParecerReabilitacao | undefined {
  return opinions
    .filter((o) => o.furId === furId && (!internamentoId || o.internamentoId === internamentoId))
    .sort((a, b) => b.dataParecer.localeCompare(a.dataParecer))[0];
}
