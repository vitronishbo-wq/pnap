import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Ambulance,
  Briefcase,
  CheckCircle2,
  ClipboardCheck,
  ClipboardPlus,
  ExternalLink,
  FileWarning,
  HeartHandshake,
  Hospital,
  Lock,
  Pill,
  Plus,
  Printer,
  RefreshCw,
  Search,
  ShieldAlert,
  Stethoscope,
  X
} from 'lucide-react';
import type {
  DeathApparentCause,
  HealthOperationalCounters,
  HealthRecord,
  HealthWorkspaceInmateSummary,
  Inmate,
  IsolationHealthTask,
  NationalInmateIndexItem,
  PnapUser,
  Prescricao,
  PriorityClinicalFollowUp,
  PriorityFollowUpCategory,
  PriorityFollowUpLevel,
  PriorityFollowUpStatus,
  ProvinceId,
  ReleaseRecord,
  SanitaryInspectionChecklist,
  SanitaryInspectionChecklistItemStatus,
  SanitaryInspectionRecord,
  TipoAtendimentoClinico,
  TipoSolicitacaoSaidaMedica,
  TriagemEntradaSaude,
  WorkFitnessConclusion,
  WorkFitnessQueueItem
} from '../../types/pnap';
import { pnapStore } from '../../services/pnapStore';
import {
  ApiClientError,
  completeHealthTriage72hViaApi,
  createHealthConsultationViaApi,
  createMedicalExitRequestViaApi,
  createSanitaryInspectionViaApi,
  dispensePrescriptionViaApi,
  fetchHealthOperationalCountersViaApi,
  fetchHealthWorkspaceViaApi,
  fetchInmateByIdViaApi,
  fetchSanitaryInspectionsViaApi,
  recordIsolationHealthTaskViaApi,
  recordWorkFitnessEvaluationViaApi,
  registerHealthDeathCertificateViaApi,
  updateSanitaryInspectionViaApi,
  upsertPriorityFollowUpViaApi
} from '../../services/apiClient';
import {
  FARMACIA_ESTADO_LABELS,
  PRIORITY_FOLLOWUP_CATEGORY_LABELS,
  PRIORITY_FOLLOWUP_LEVEL_LABELS,
  PRIORITY_FOLLOWUP_STATUS_LABELS,
  SAIDA_MEDICA_ESTADO_LABELS,
  SANITARY_CHECKLIST_ITEMS,
  TIPO_ATENDIMENTO_LABELS,
  WORK_FITNESS_CONCLUSION_LABELS,
  computeTriagemSlaHoursLeft,
  isClinicalHealthRole,
  validatePriorityFollowUpPayload,
  validateSanitaryInspectionPayload,
  validateWorkFitnessPayload
} from '../../utils/healthWorkflow';
import { inmateToNationalIndexItem } from '../../utils/inmateSearch';
import { InmateSmartFinder } from '../shared/InmateSmartFinder';

type HealthTab =
  | 'TRIAGEM_72H'
  | 'ISOLAMENTO_DIARIO'
  | 'HOSPITAL_E_ISOLAMENTO'
  | 'APTIDAO_TRABALHO'
  | 'ACOMPANHAMENTO_PRIORITARIO'
  | 'INSPECOES_SANITARIAS'
  | 'CONSULTAS_FARMACIA'
  | 'ENCAMINHAMENTO_EXTERNO';

function buildQuickNationalIndexItem(params: {
  inmateId: string;
  matricula: string;
  fullName: string;
  provinceId: ProvinceId;
  establishmentId: string;
}): NationalInmateIndexItem {
  return {
    inmateId: params.inmateId,
    matricula: params.matricula,
    fullName: params.fullName,
    biNumber: '',
    provinceId: params.provinceId,
    provinceName: params.provinceId,
    establishmentId: params.establishmentId,
    establishmentName: params.establishmentId,
    pavilionName: '',
    cellCode: '',
    legalStatus: 'PREVENTIVO',
    crimeCategory: '',
    penalCodeArticle: '',
    parentName: '',
    emergencyContactName: '',
    emergencyPhone: '',
    neighborhood: '',
    photoUrl: '',
    lastUpdated: new Date().toISOString(),
    custodyStatus: 'ATIVO'
  };
}

function buildDefaultSanitaryChecklist(): SanitaryInspectionChecklist {
  return {
    alimentacao: { status: 'CONFORME', notes: '' },
    higieneGeralPessoal: { status: 'CONFORME', notes: '' },
    instalacoesSanitarias: { status: 'CONFORME', notes: '' },
    iluminacaoVentilacao: { status: 'CONFORME', notes: '' },
    educacaoFisica: { status: 'CONFORME', notes: '' }
  };
}

interface HealthWorkspacePanelProps {
  provinceId: ProvinceId;
  currentUser: PnapUser;
  apiActive?: boolean;
  onOpenConsultar: () => void;
  onOpenInmateDossierTab?: (
    inmateId: string,
    tab: 'profile' | 'legal' | 'health' | 'rehabilitation' | 'disciplinary'
  ) => void;
}

export const HealthWorkspacePanel: React.FC<HealthWorkspacePanelProps> = ({
  provinceId,
  currentUser,
  apiActive = false,
  onOpenConsultar,
  onOpenInmateDossierTab
}) => {
  const isClinician = isClinicalHealthRole(currentUser);
  const [storeTick, setStoreTick] = useState(0);
  const loadSeqRef = useRef(0);
  const [activeTab, setActiveTab] = useState<HealthTab>('TRIAGEM_72H');
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [searchTerm, setSearchTerm] = useState('');

  // Contadores estritamente operacionais (usado por não-clínicos e pelo resumo clínico)
  const [liveCounters, setLiveCounters] = useState<HealthOperationalCounters | null>(null);
  const [pendingDeaths, setPendingDeaths] = useState<ReleaseRecord[]>([]);
  const [liveWorkFitnessQueue, setLiveWorkFitnessQueue] = useState<WorkFitnessQueueItem[] | null>(null);

  // Filtros das filas clicáveis
  const [triageFilter, setTriageFilter] = useState<'ALL' | 'PENDENTE'>('PENDENTE');
  const [isoFilter, setIsoFilter] = useState<'ALL' | 'PENDENTE'>('PENDENTE');
  const [hospIsoFilter, setHospIsoFilter] = useState<'ALL' | 'HOSPITAL' | 'CONTAGIO'>('HOSPITAL');
  const [workFitnessFilter, setWorkFitnessFilter] = useState<'PENDENTES' | 'TODOS'>('PENDENTES');
  const [priorityCategoryFilter, setPriorityCategoryFilter] = useState<'ALL' | PriorityFollowUpCategory>('ALL');
  const [expandedPriorityHistoryId, setExpandedPriorityHistoryId] = useState<string | null>(null);
  const [inspectionSubTab, setInspectionSubTab] = useState<'PENDENTES' | 'REALIZADAS' | 'TODAS'>('PENDENTES');
  const [nonClinicalSecrecyNotice, setNonClinicalSecrecyNotice] = useState<string | null>(null);

  // Modal: Triagem Entrada 72h
  const [triageTarget, setTriageTarget] = useState<TriagemEntradaSaude | null>(null);
  const [triageTargetInmate, setTriageTargetInmate] = useState<Inmate | null>(null);
  const [triTA, setTriTA] = useState('120/80');
  const [triTemp, setTriTemp] = useState('36.6');
  const [triFC, setTriFC] = useState('76');
  const [triSpo2, setTriSpo2] = useState('98%');
  const [triResumoSinais, setTriResumoSinais] = useState('');
  const [triPossuiLesoes, setTriPossuiLesoes] = useState(false);
  const [triLesoesDesc, setTriLesoesDesc] = useState('');
  const [triAutoClinicoRef, setTriAutoClinicoRef] = useState('');
  const [triAutoFotoRef, setTriAutoFotoRef] = useState('');
  const [triCronicas, setTriCronicas] = useState('');
  const [triTransmissiveis, setTriTransmissiveis] = useState('');
  const [triGrupoSang, setTriGrupoSang] = useState('');
  const [triAlertaContagio, setTriAlertaContagio] = useState(false);
  const [triGestanteMes, setTriGestanteMes] = useState<string>('');
  const [triRestricaoCela, setTriRestricaoCela] = useState('');
  const [triRiscoSuicidio, setTriRiscoSuicidio] = useState(false);
  const [triMobilidade, setTriMobilidade] = useState(false);
  const [triAlergias, setTriAlergias] = useState('');
  const [triDietas, setTriDietas] = useState('');
  const [triOutcome, setTriOutcome] = useState<HealthRecord['triageOutcome']>('APTO_COMUM');
  const [triObs, setTriObs] = useState('');

  // Assistência Diária Isolamento (Art. 135.º NEP)
  const [isoAssistType, setIsoAssistType] = useState<'AMBOS' | 'AVALIACAO_MEDICA' | 'MEDICACAO'>('AMBOS');
  const [isoMedicacao, setIsoMedicacao] = useState('');
  const [isoObs, setIsoObs] = useState('');

  // Modal: Novo Atendimento Clínico & Prescrições
  const [showConsultModal, setShowConsultModal] = useState(false);
  const [consSelectedIndex, setConsSelectedIndex] = useState<NationalInmateIndexItem | null>(null);
  const [consInmate, setConsInmate] = useState<Inmate | null>(null);
  const [consTipo, setConsTipo] = useState<TipoAtendimentoClinico>('CONSULTA_ROTINA');
  const [consRegime, setConsRegime] = useState<'AMBULATORIO' | 'ENFERMARIA' | 'HOSPITAL_EXTERNO'>('AMBULATORIO');
  const [consQueixa, setConsQueixa] = useState('');
  const [consExame, setConsExame] = useState('');
  const [consDiagnostico, setConsDiagnostico] = useState('');
  const [consConduta, setConsConduta] = useState('');
  const [consContagio, setConsContagio] = useState(false);
  const [consGestanteMes, setConsGestanteMes] = useState('');
  const [consRestricaoCela, setConsRestricaoCela] = useState('');
  const [consPrescs, setConsPrescs] = useState<
    Array<{ medicamento: string; dosagem: string; posologia: string; duracaoDias: number }>
  >([]);
  const [draftMed, setDraftMed] = useState('');
  const [draftDos, setDraftDos] = useState('');
  const [draftPos, setDraftPos] = useState('');
  const [draftDays, setDraftDays] = useState(5);

  // Dispensa Farmácia EP
  const [dispenseTarget, setDispenseTarget] = useState<Prescricao | null>(null);
  const [dispEstado, setDispEstado] = useState<'DISPENSADA_TOTAL' | 'DISPENSADA_PARCIAL' | 'SUSPENSA'>(
    'DISPENSADA_TOTAL'
  );
  const [dispLote, setDispLote] = useState('');
  const [dispQtd, setDispQtd] = useState('');

  // Modal: Pedido Saída Médica Externa
  const [showExitReqModal, setShowExitReqModal] = useState(false);
  const [exitSelectedIndex, setExitSelectedIndex] = useState<NationalInmateIndexItem | null>(null);
  const [exitTipo, setExitTipo] = useState<TipoSolicitacaoSaidaMedica>('CONSULTA_ESPECIALIZADA');
  const [exitUrgencia, setExitUrgencia] = useState(false);
  const [exitEspecialidade, setExitEspecialidade] = useState('');
  const [exitHospital, setExitHospital] = useState('');
  const [exitGuiaRef, setExitGuiaRef] = useState('');
  const [exitJustificativa, setExitJustificativa] = useState('');
  const [exitSaidaAt, setExitSaidaAt] = useState('');
  const [exitRetornoAt, setExitRetornoAt] = useState('');

  // Modal: Registo / Atestado Óbito (Posto Médico)
  const [showDeathModal, setShowDeathModal] = useState(false);
  const [deathSelectedIndex, setDeathSelectedIndex] = useState<NationalInmateIndexItem | null>(null);
  const [deathCause, setDeathCause] = useState<DeathApparentCause>('MORTE_NATURAL');
  const [deathDateTime, setDeathDateTime] = useState(() => new Date().toISOString().slice(0, 16));
  const [deathLocationType, setDeathLocationType] = useState<'ESTABELECIMENTO_PRISIONAL' | 'HOSPITAL_EXTERNO'>(
    'ESTABELECIMENTO_PRISIONAL'
  );
  const [deathLocationDetail, setDeathLocationDetail] = useState('');
  const [deathDoctorName, setDeathDoctorName] = useState(currentUser.profile.fullName);
  const [deathDoctorOrder, setDeathDoctorOrder] = useState('');
  const [deathHealthUnit, setDeathHealthUnit] = useState('Posto Médico do EP');
  const [deathCertNumber, setDeathCertNumber] = useState('');
  const [deathProlongedHosp, setDeathProlongedHosp] = useState(false);
  const [deathAutopsyRef, setDeathAutopsyRef] = useState('');

  // Modal: Aptidão Física e Mental para o Trabalho Prisional (Art. 57.º/1/c & Art. 60.º)
  const [showWorkFitnessModal, setShowWorkFitnessModal] = useState(false);
  const [wfTargetIndex, setWfTargetIndex] = useState<NationalInmateIndexItem | null>(null);
  const [wfTargetGender, setWfTargetGender] = useState<'M' | 'F' | undefined>(undefined);
  const [wfEvaluatedAt, setWfEvaluatedAt] = useState(() => new Date().toISOString().slice(0, 10));
  const [wfNextReviewAt, setWfNextReviewAt] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 90);
    return d.toISOString().slice(0, 10);
  });
  const [wfConclusion, setWfConclusion] = useState<WorkFitnessConclusion>('APTO');
  const [wfRestrictions, setWfRestrictions] = useState('');
  const [wfPregnancyProt, setWfPregnancyProt] = useState(false);
  const [wfJustification, setWfJustification] = useState('');

  // Modal: Acompanhamento Clínico Prioritário (Grupos Vulneráveis)
  const [showPriorityModal, setShowPriorityModal] = useState(false);
  const [pfEditing, setPfEditing] = useState<PriorityClinicalFollowUp | null>(null);
  const [pfSelectedIndex, setPfSelectedIndex] = useState<NationalInmateIndexItem | null>(null);
  const [pfTargetGender, setPfTargetGender] = useState<'M' | 'F' | undefined>(undefined);
  const [pfCategory, setPfCategory] = useState<PriorityFollowUpCategory>('GRAVIDA');
  const [pfPriority, setPfPriority] = useState<PriorityFollowUpLevel>('ALTA');
  const [pfNextEvalAt, setPfNextEvalAt] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 14);
    return d.toISOString().slice(0, 10);
  });
  const [pfStatus, setPfStatus] = useState<PriorityFollowUpStatus>('ATIVO');
  const [pfReferral, setPfReferral] = useState('');
  const [pfNotes, setPfNotes] = useState('');

  // Modal: Registo & Relatório de Inspeção Sanitária (Art. 57.º/2)
  const [showSanitaryModal, setShowSanitaryModal] = useState(false);
  const [sanEstablishmentId, setSanEstablishmentId] = useState(
    currentUser.assignments.assignedEstablishmentId || ''
  );
  const [sanInspectedAt, setSanInspectedAt] = useState(() => new Date().toISOString().slice(0, 16));
  const [sanLocation, setSanLocation] = useState('');
  const [sanChecklist, setSanChecklist] = useState<SanitaryInspectionChecklist>(
    buildDefaultSanitaryChecklist
  );
  const [sanConstatacoes, setSanConstatacoes] = useState('');
  const [sanRecomendacoes, setSanRecomendacoes] = useState('');
  const [sanMedidas, setSanMedidas] = useState('');
  const [sanPrazo, setSanPrazo] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 15);
    return d.toISOString().slice(0, 10);
  });
  const [reportInspection, setReportInspection] = useState<SanitaryInspectionRecord | null>(null);
  const [directorNoteDraft, setDirectorNoteDraft] = useState('');

  useEffect(() => {
    return pnapStore.subscribe(() => setStoreTick((t) => t + 1));
  }, []);

  const canViewSanitaryInspections = [
    'HEALTH_SPECIALIST',
    'ESTABLISHMENT_DIRECTOR',
    'PROVINCIAL_COMMAND',
    'CENTRAL_ADMIN',
    'AUDITOR_INSPECTOR'
  ].includes(currentUser.assignments.role);

  const loadData = useCallback(async () => {
    const seq = ++loadSeqRef.current;
    if (!apiActive) {
      if (isClinician) {
        setPendingDeaths(pnapStore.getPendingHealthDeaths(currentUser, provinceId));
      }
      return;
    }
    setLoading(true);
    try {
      if (!isClinician) {
        const [countersRes, inspectionsRes] = await Promise.all([
          fetchHealthOperationalCountersViaApi(provinceId),
          canViewSanitaryInspections
            ? fetchSanitaryInspectionsViaApi(provinceId)
            : Promise.resolve({ inspections: [] as SanitaryInspectionRecord[] })
        ]);
        if (seq !== loadSeqRef.current) return;
        setLiveCounters(countersRes.counters);
        if (canViewSanitaryInspections) {
          pnapStore.syncLiveSanitaryInspections(inspectionsRes.inspections || []);
        }
      } else {
        const res = await fetchHealthWorkspaceViaApi(provinceId);
        if (seq !== loadSeqRef.current) return;
        pnapStore.syncLiveHealthWorkspace(res);
        setLiveCounters(res.counters);
        setPendingDeaths(res.pendingDeaths || []);
        setLiveWorkFitnessQueue(res.workFitnessQueue || null);
      }
    } catch (err) {
      if (seq !== loadSeqRef.current) return;
      setFeedback({
        type: 'err',
        text:
          err instanceof ApiClientError
            ? err.message
            : 'Falha ao sincronizar painel clínico com o servidor.'
      });
    } finally {
      if (seq === loadSeqRef.current) {
        setLoading(false);
      }
    }
  }, [apiActive, isClinician, canViewSanitaryInspections, provinceId, currentUser]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Dados locais/sincronizados — estritamente vazios para perfis não-clínicos
  const triagens72h = useMemo(
    () => (isClinician ? pnapStore.getHealthTriages(currentUser, provinceId) : []),
    [isClinician, currentUser, provinceId, storeTick]
  );
  const isolationTasks = useMemo(
    () => (isClinician ? pnapStore.getIsolationHealthTasks(currentUser) : []),
    [isClinician, currentUser, storeTick]
  );
  const atendimentos = useMemo(
    () => (isClinician ? pnapStore.getHealthConsultations(currentUser, provinceId) : []),
    [isClinician, currentUser, provinceId, storeTick]
  );
  const prescricoes = useMemo(
    () => (isClinician ? pnapStore.getHealthPrescriptions(currentUser, provinceId) : []),
    [isClinician, currentUser, provinceId, storeTick]
  );
  const saidasMedicas = useMemo(
    () => (isClinician ? pnapStore.getHealthExitRequests(currentUser, provinceId) : []),
    [isClinician, currentUser, provinceId, storeTick]
  );
  const clinicalSummaries = useMemo(
    () => (isClinician ? pnapStore.getHealthClinicalSummaries(currentUser, provinceId) : []),
    [isClinician, currentUser, provinceId, storeTick]
  );
  const priorityFollowUps = useMemo(
    () => (isClinician ? pnapStore.getPriorityFollowUps(currentUser, provinceId) : []),
    [isClinician, currentUser, provinceId, storeTick]
  );
  const sanitaryInspections = useMemo(
    () =>
      canViewSanitaryInspections
        ? pnapStore.getSanitaryInspections(currentUser, provinceId)
        : [],
    [canViewSanitaryInspections, currentUser, provinceId, storeTick]
  );

  const unitEstablishments = useMemo(
    () => pnapStore.getEstablishments(provinceId),
    [provinceId, storeTick]
  );

  const workFitnessQueue = useMemo<WorkFitnessQueueItem[]>(() => {
    if (!isClinician) return [];
    if (apiActive && liveWorkFitnessQueue) return liveWorkFitnessQueue;
    return pnapStore.getWorkFitnessQueueOffline(currentUser, provinceId);
  }, [isClinician, apiActive, liveWorkFitnessQueue, currentUser, provinceId, storeTick]);

  const workFitnessPendingCount = useMemo(
    () =>
      workFitnessQueue.filter(
        (q) =>
          q.queueReason === 'AVALIACAO_PENDENTE' ||
          q.queueReason === 'REVISAO_VENCIDA' ||
          q.queueReason === 'INAPTO_TEMPORARIO'
      ).length,
    [workFitnessQueue]
  );

  const offlineCounters = pnapStore.getHealthOperationalCountersOffline(currentUser, provinceId);
  const counters: HealthOperationalCounters =
    apiActive && liveCounters ? liveCounters : offlineCounters;

  const todayIso = new Date().toISOString().slice(0, 10);
  const normSearch = searchTerm.trim().toLowerCase();

  const matchesSearch = (furId: string, matricula: string, name: string) => {
    if (!normSearch) return true;
    return (
      furId.toLowerCase().includes(normSearch) ||
      matricula.toLowerCase().includes(normSearch) ||
      name.toLowerCase().includes(normSearch)
    );
  };

  // Filas específicas de Hospital Externo & Isolamento Sanitário (apenas clínico)
  const hospitalExternoQueue = useMemo(() => {
    if (!isClinician) return [] as Array<HealthWorkspaceInmateSummary & { hospitalDetail?: string }>;
    const byFur = new Map<string, HealthWorkspaceInmateSummary & { hospitalDetail?: string }>();
    clinicalSummaries
      .filter(
        (i) =>
          i.healthAlerts?.hospitalExternoAtivo || i.custodyState === 'HOSPITALIZADO_EXTERNO'
      )
      .forEach((i) => byFur.set(i.inmateId, { ...i }));
    saidasMedicas
      .filter((s) => s.estado === 'INTERNADO_HOSPITAL')
      .forEach((s) => {
        const existing = byFur.get(s.furId);
        if (existing) {
          existing.hospitalDetail = `${s.unidadeHospitalarDestino}${s.especialidade ? ` · ${s.especialidade}` : ''}`;
        } else {
          byFur.set(s.furId, {
            inmateId: s.furId,
            matricula: s.matricula,
            fullName: s.inmateName,
            gender: 'M',
            dateOfBirth: '',
            provinceId: s.provinceId,
            establishmentId: s.estabelecimentoId,
            currentStatus: 'ATIVO',
            custodyState: 'HOSPITALIZADO_EXTERNO',
            hospitalDetail: `${s.unidadeHospitalarDestino}${s.especialidade ? ` · ${s.especialidade}` : ''}`
          });
        }
      });
    return Array.from(byFur.values());
  }, [isClinician, clinicalSummaries, saidasMedicas]);

  const isolamentoSanitarioQueue = useMemo(() => {
    if (!isClinician) return [] as HealthWorkspaceInmateSummary[];
    return clinicalSummaries.filter(
      (i) =>
        i.healthAlerts?.infectiousRisk &&
        i.currentStatus !== 'LIBERTADO' &&
        i.currentStatus !== 'FALECIDO'
    );
  }, [isClinician, clinicalSummaries]);

  const inCareCount = useMemo(() => {
    if (!isClinician) return counters.internadosHospitalExterno;
    return Math.max(counters.internadosHospitalExterno, hospitalExternoQueue.length);
  }, [isClinician, counters.internadosHospitalExterno, hospitalExternoQueue.length]);

  const visitasHojeCount = useMemo(() => {
    if (!isClinician) return counters.visitasIsolamentoPendentes;
    return isolationTasks.filter((t) => t.status === 'PENDENTE' && t.dataPrevista <= todayIso).length;
  }, [isClinician, counters.visitasIsolamentoPendentes, isolationTasks, todayIso]);

  const handleSubmitDirectorInspectionResponse = async (
    insp: SanitaryInspectionRecord
  ) => {
    if (!directorNoteDraft.trim()) {
      setFeedback({ type: 'err', text: 'Indique a nota de despacho / medida adotada.' });
      return;
    }
    setBusy(true);
    setFeedback(null);
    const opId = `san-dir-${Date.now()}`;
    try {
      if (apiActive) {
        const res = await updateSanitaryInspectionViaApi(insp.establishmentId, insp.id, {
          directorResponseNote: directorNoteDraft.trim(),
          expectedVersion: insp.version,
          operationId: opId
        });
        pnapStore.upsertLiveSanitaryInspection(res.inspection);
        setReportInspection(res.inspection);
      } else {
        const res = pnapStore.updateSanitaryInspectionOffline(
          currentUser,
          insp.establishmentId,
          insp.id,
          { directorResponseNote: directorNoteDraft.trim(), operationId: opId }
        );
        if (!res.success) {
          setFeedback({ type: 'err', text: res.message });
          return;
        }
        if (res.inspection) setReportInspection(res.inspection);
      }
      setDirectorNoteDraft('');
      setFeedback({ type: 'ok', text: 'Despacho do Diretor registado na inspeção sanitária.' });
      void loadData();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Erro ao registar despacho na inspeção.'
      });
    } finally {
      setBusy(false);
    }
  };

  // =========================================================================
  // VISTA ESTRITA PARA PERFIS NÃO-CLÍNICOS (4 CONTADORES CLICÁVEIS + INSPEÇÕES)
  // =========================================================================
  if (!isClinician) {
    const nonClinicalSecrecyReasons: Record<string, string> = {
      TRIAGEM:
        'Sigilo Clínico (Art. 14.º NEP & Lei 8/08): a lista nominal de triagens de entrada, sinais vitais e lesões é visível exclusivamente por HEALTH_SPECIALIST.',
      ISOLAMENTO:
        'Sigilo Clínico (Art. 135.º NEP): o prontuário de visitas médicas diárias e medicação em isolamento é restrito ao pessoal clínico.',
      HOSPITAL:
        'Sigilo Clínico: o motivo clínico de internamento hospitalar externo é reservado a HEALTH_SPECIALIST (a segurança acompanha apenas escoltas sem diagnósticos).',
      CONTAGIO:
        'Sigilo Clínico: patologias infeciosas permanecem isoladas; a segurança recebe apenas sinalizadores operacionais não-clínicos na FUR.'
    };
    const filteredNonClinInspections = sanitaryInspections.filter((insp) => {
      if (inspectionSubTab === 'PENDENTES') return insp.status === 'PENDENTE_RECOMENDACOES';
      if (inspectionSubTab === 'REALIZADAS') return insp.status === 'CONCLUIDA';
      return true;
    });

    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => setNonClinicalSecrecyNotice(nonClinicalSecrecyReasons.TRIAGEM)}
            className="text-left bg-[#081220] hover:bg-[#0d1c33] border border-blue-900/60 hover:border-amber-500/60 rounded-xl p-3.5 transition-colors cursor-pointer"
          >
            <div className="text-[11px] text-slate-400">Triagens 72h Pendentes</div>
            <div className="text-2xl font-bold text-amber-300 mt-1 tabular-nums">
              {counters.triagens72hPendentes}
            </div>
          </button>
          <button
            type="button"
            onClick={() => setNonClinicalSecrecyNotice(nonClinicalSecrecyReasons.ISOLAMENTO)}
            className="text-left bg-[#081220] hover:bg-[#0d1c33] border border-blue-900/60 hover:border-rose-500/60 rounded-xl p-3.5 transition-colors cursor-pointer"
          >
            <div className="text-[11px] text-slate-400">Visitas Isolamento Pendentes</div>
            <div className="text-2xl font-bold text-rose-300 mt-1 tabular-nums">
              {counters.visitasIsolamentoPendentes}
            </div>
          </button>
          <button
            type="button"
            onClick={() => setNonClinicalSecrecyNotice(nonClinicalSecrecyReasons.HOSPITAL)}
            className="text-left bg-[#081220] hover:bg-[#0d1c33] border border-blue-900/60 hover:border-sky-500/60 rounded-xl p-3.5 transition-colors cursor-pointer"
          >
            <div className="text-[11px] text-slate-400">Internados Hospital Externo</div>
            <div className="text-2xl font-bold text-sky-300 mt-1 tabular-nums">
              {counters.internadosHospitalExterno}
            </div>
          </button>
          <button
            type="button"
            onClick={() => setNonClinicalSecrecyNotice(nonClinicalSecrecyReasons.CONTAGIO)}
            className="text-left bg-[#081220] hover:bg-[#0d1c33] border border-blue-900/60 hover:border-orange-500/60 rounded-xl p-3.5 transition-colors cursor-pointer"
          >
            <div className="text-[11px] text-slate-400">Alertas Isolamento Sanitário</div>
            <div className="text-2xl font-bold text-orange-300 mt-1 tabular-nums">
              {counters.alertasIsolamentoSanitario}
            </div>
          </button>
        </div>

        {nonClinicalSecrecyNotice && (
          <div className="bg-[#081220] border border-amber-700/60 rounded-xl p-3.5 flex items-start justify-between gap-3 text-xs">
            <div className="flex items-start gap-2.5">
              <Lock className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold text-amber-300">Sigilo Clínico Ativo</div>
                <p className="text-slate-300 mt-0.5">{nonClinicalSecrecyNotice}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setNonClinicalSecrecyNotice(null)}
              className="text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={onOpenConsultar}
            className="flex items-center gap-2 bg-blue-600 hover:bg-blue-500 text-white font-bold px-4 py-2 rounded-xl text-xs cursor-pointer"
          >
            <Search className="w-4 h-4" />
            <span>Abrir FUR via Consulta</span>
          </button>
          {apiActive && (
            <button
              type="button"
              onClick={() => void loadData()}
              disabled={loading}
              className="px-3 py-2 rounded-xl bg-[#081220] border border-blue-900/60 text-xs text-slate-300 hover:text-white flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Atualizar</span>
            </button>
          )}
        </div>

        {feedback && (
          <div
            className={`px-3.5 py-2.5 rounded-xl text-xs flex items-center justify-between gap-2 border ${
              feedback.type === 'ok'
                ? 'bg-emerald-950/80 border-emerald-600/50 text-emerald-200'
                : 'bg-rose-950/80 border-rose-600/50 text-rose-200'
            }`}
          >
            <span>{feedback.text}</span>
            <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {canViewSanitaryInspections && (
          <div className="bg-[#081220] border border-blue-900/60 rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ClipboardCheck className="w-4 h-4 text-teal-400" />
                <h4 className="text-xs font-bold text-white">
                  Inspeções Sanitárias da Unidade (Art. 57.º n.º 2 Lei 8/08)
                </h4>
              </div>
              <div className="flex items-center gap-1.5 text-[11px]">
                {(
                  [
                    { id: 'PENDENTES', label: 'Recomendações Pendentes' },
                    { id: 'REALIZADAS', label: 'Realizadas' },
                    { id: 'TODAS', label: 'Todas' }
                  ] as const
                ).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setInspectionSubTab(st.id)}
                    className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                      inspectionSubTab === st.id
                        ? 'bg-teal-600 text-white'
                        : 'bg-[#0b192c] text-slate-300 border border-blue-900/50'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredNonClinInspections.length === 0 ? (
              <div className="text-xs text-slate-400 py-4 text-center">
                Sem inspeções sanitárias nesta categoria.
              </div>
            ) : (
              <div className="space-y-2">
                {filteredNonClinInspections.map((insp) => (
                  <div
                    key={insp.id}
                    className="bg-[#0b192c] border border-blue-900/50 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                            insp.status === 'CONCLUIDA'
                              ? 'bg-emerald-950 text-emerald-300 border-emerald-700'
                              : 'bg-amber-950 text-amber-300 border-amber-700'
                          }`}
                        >
                          {insp.status === 'CONCLUIDA' ? 'CONCLUÍDA' : 'RECOMENDAÇÕES PENDENTES'}
                        </span>
                        <span className="font-mono text-teal-300 font-bold">{insp.reportNumber}</span>
                        <strong className="text-white">{insp.unitOrLocation}</strong>
                      </div>
                      <div className="text-[11px] text-slate-300">
                        Recomendações ao Diretor: {insp.recomendacoesDiretor} · Prazo:{' '}
                        <span className="font-mono text-amber-300">{insp.prazoCumprimento}</span>
                      </div>
                      {insp.directorResponseNote && (
                        <div className="text-[11px] text-emerald-300">
                          Despacho Diretor: {insp.directorResponseNote}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setDirectorNoteDraft(insp.directorResponseNote || '');
                        setReportInspection(insp);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-600 text-white text-[11px] font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Relatório / Despacho</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {reportInspection && (
          <SanitaryInspectionReportModal
            inspection={reportInspection}
            canDirectorRespond={currentUser.assignments.role === 'ESTABLISHMENT_DIRECTOR'}
            directorNoteDraft={directorNoteDraft}
            onChangeDirectorNote={setDirectorNoteDraft}
            onSubmitDirectorNote={() => void handleSubmitDirectorInspectionResponse(reportInspection)}
            busy={busy}
            onClose={() => setReportInspection(null)}
          />
        )}
      </div>
    );
  }

  // =========================================================================
  // HANDLERS CLÍNICOS (HEALTH_SPECIALIST)
  // =========================================================================

  const openTriageModal = async (tri: TriagemEntradaSaude) => {
    setFeedback(null);
    setTriageTarget(tri);
    let inm = pnapStore.getInmates().find((i) => i.inmateId === tri.furId) || null;
    if (!inm && apiActive) {
      try {
        const res = await fetchInmateByIdViaApi(tri.furId);
        inm = res.inmate;
      } catch {
        // segue com null se indisponível
      }
    }
    setTriageTargetInmate(inm);
    setTriTA(tri.sinaisVitais?.pressaoArterial || '120/80');
    setTriTemp(tri.sinaisVitais?.temperaturaC || '36.6');
    setTriFC(tri.sinaisVitais?.frequenciaCardiaca || '76');
    setTriSpo2(tri.sinaisVitais?.saturacaoO2 || '98%');
    setTriResumoSinais(tri.sinaisVitais?.resumo || '');
    setTriPossuiLesoes(Boolean(tri.lesoesEntrada?.possuiLesoes));
    setTriLesoesDesc(tri.lesoesEntrada?.descricao || '');
    setTriAutoClinicoRef(tri.lesoesEntrada?.autoClinicoRef || '');
    setTriAutoFotoRef(tri.lesoesEntrada?.autoFotograficoRef || '');
    setTriCronicas((tri.doencasCronicas || []).join(', '));
    setTriTransmissiveis((tri.doencasTransmissiveis || []).join(', '));
    setTriGrupoSang(tri.grupoSanguineo || inm?.health?.bloodType || '');
    setTriAlertaContagio(Boolean(tri.alertaContagio));
    setTriGestanteMes(tri.gestanteMes ? String(tri.gestanteMes) : '');
    setTriRestricaoCela(tri.restricaoCela || '');
    setTriRiscoSuicidio(Boolean(tri.riscoSuicidio));
    setTriMobilidade(Boolean(tri.mobilidadeReduzida));
    setTriAlergias((tri.alergias || []).join(', '));
    setTriDietas((tri.dietas || []).join(', '));
    setTriOutcome(tri.triageOutcome || (tri.alertaContagio ? 'ISOLAMENTO_SANITARIO' : 'APTO_COMUM'));
    setTriObs(tri.observacoesClinicas || '');
  };

  const handleSubmitTriage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!triageTarget) return;
    const payload = {
      furId: triageTarget.furId,
      admissionId: triageTarget.admissionId,
      sinaisVitais: {
        pressaoArterial: triTA.trim() || undefined,
        temperaturaC: triTemp.trim() || undefined,
        frequenciaCardiaca: triFC.trim() || undefined,
        saturacaoO2: triSpo2.trim() || undefined,
        resumo: triResumoSinais.trim() || undefined
      },
      lesoesEntrada: {
        possuiLesoes: triPossuiLesoes,
        descricao: triPossuiLesoes ? triLesoesDesc.trim() : undefined,
        autoClinicoRef: triAutoClinicoRef.trim() || undefined,
        autoFotograficoRef: triAutoFotoRef.trim() || undefined
      },
      doencasCronicas: triCronicas
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      doencasTransmissiveis: triTransmissiveis
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      grupoSanguineo: triGrupoSang.trim() || undefined,
      alertaContagio: triAlertaContagio,
      ...(triGestanteMes.trim() ? { gestanteMes: Number(triGestanteMes) } : {}),
      restricaoCela: triRestricaoCela.trim() || undefined,
      riscoSuicidio: triRiscoSuicidio,
      mobilidadeReduzida: triMobilidade,
      alergias: triAlergias
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      dietas: triDietas
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      triageOutcome: triOutcome,
      observacoesClinicas: triObs.trim() || undefined
    };

    setBusy(true);
    setFeedback(null);
    try {
      if (apiActive) {
        const res = await completeHealthTriage72hViaApi(triageTarget.id, payload);
        pnapStore.upsertLiveHealthTriage(res.triage);
        pnapStore.upsertLiveInmate(res.inmate);
        setFeedback({ type: 'ok', text: `Triagem 72h concluída (${res.triage.matricula}).` });
      } else {
        const res = pnapStore.completeHealthTriage72hOffline(currentUser, triageTarget.id, payload);
        if (!res.success) {
          setFeedback({ type: 'err', text: res.message });
          return;
        }
        setFeedback({ type: 'ok', text: res.message });
      }
      setTriageTarget(null);
      void loadData();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Erro ao gravar triagem de entrada.'
      });
    } finally {
      setBusy(false);
    }
  };

  const handleCompleteIsolationTask = async (task: IsolationHealthTask) => {
    setBusy(true);
    setFeedback(null);
    const payload = {
      tipoAssistencia: isoAssistType,
      medicacaoAdministrada: isoMedicacao.trim() || undefined,
      observacaoClinica: isoObs.trim() || undefined
    };
    try {
      if (apiActive) {
        const res = await recordIsolationHealthTaskViaApi(task.taskId, payload);
        pnapStore.upsertIsolationHealthTasks([res.task]);
        setFeedback({
          type: 'ok',
          text: `Visita médica (Dia ${res.task.diaNumero} · ${res.task.caseNumber}) registada.`
        });
      } else {
        const res = pnapStore.recordIsolationHealthTaskOffline(currentUser, task.taskId, payload);
        setFeedback({ type: res.success ? 'ok' : 'err', text: res.message });
      }
      setIsoMedicacao('');
      setIsoObs('');
      void loadData();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Erro ao registar visita diária.'
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSelectConsultInmate = async (item: NationalInmateIndexItem) => {
    setConsSelectedIndex(item);
    let inm = pnapStore.getInmates().find((i) => i.inmateId === item.inmateId) || null;
    if (!inm && apiActive) {
      try {
        const res = await fetchInmateByIdViaApi(item.inmateId);
        inm = res.inmate;
      } catch {
        inm = null;
      }
    }
    setConsInmate(inm);
  };

  const handleAddPrescriptionDraft = () => {
    if (!draftMed.trim() || !draftDos.trim() || !draftPos.trim()) return;
    setConsPrescs((prev) => [
      ...prev,
      {
        medicamento: draftMed.trim(),
        dosagem: draftDos.trim(),
        posologia: draftPos.trim(),
        duracaoDias: Math.max(1, Number(draftDays) || 5)
      }
    ]);
    setDraftMed('');
    setDraftDos('');
    setDraftPos('');
    setDraftDays(5);
  };

  const handleSubmitConsultation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!consSelectedIndex) {
      setFeedback({ type: 'err', text: 'Selecione a FUR do recluso.' });
      return;
    }
    const payload = {
      furId: consSelectedIndex.inmateId,
      tipoAtendimento: consTipo,
      regimeInternamento: consRegime,
      queixa: consQueixa.trim(),
      exameObjetivo: consExame.trim(),
      diagnostico: consDiagnostico.trim(),
      conduta: consConduta.trim() || undefined,
      alertaContagio: consContagio,
      ...(consGestanteMes.trim() ? { gestanteMes: Number(consGestanteMes) } : {}),
      restricaoCela: consRestricaoCela.trim() || undefined,
      prescricoes: consPrescs
    };
    setBusy(true);
    setFeedback(null);
    try {
      if (apiActive) {
        const res = await createHealthConsultationViaApi(payload);
        pnapStore.upsertLiveHealthConsultation(res.atendimento, res.prescricoes);
        pnapStore.upsertLiveInmate(res.inmate);
        setFeedback({
          type: 'ok',
          text: `Atendimento registado com ${res.prescricoes.length} prescrição(ões).`
        });
      } else {
        const res = pnapStore.createHealthConsultationOffline(currentUser, payload);
        if (!res.success) {
          setFeedback({ type: 'err', text: res.message });
          return;
        }
        setFeedback({ type: 'ok', text: res.message });
      }
      setShowConsultModal(false);
      setConsSelectedIndex(null);
      setConsInmate(null);
      setConsQueixa('');
      setConsExame('');
      setConsDiagnostico('');
      setConsConduta('');
      setConsContagio(false);
      setConsGestanteMes('');
      setConsRestricaoCela('');
      setConsPrescs([]);
      setActiveTab('CONSULTAS_FARMACIA');
      void loadData();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Erro ao gravar atendimento clínico.'
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitDispense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dispenseTarget) return;
    const payload = {
      farmaciaEstado: dispEstado,
      loteFarmacia: dispLote.trim() || undefined,
      quantidadeDispensada: dispQtd.trim() || undefined
    };
    setBusy(true);
    setFeedback(null);
    try {
      if (apiActive) {
        const res = await dispensePrescriptionViaApi(dispenseTarget.id, payload);
        pnapStore.upsertLiveHealthPrescription(res.prescricao);
        setFeedback({ type: 'ok', text: `Farmácia EP: ${res.prescricao.medicamento} -> ${dispEstado}.` });
      } else {
        const res = pnapStore.dispensePrescriptionOffline(currentUser, dispenseTarget.id, payload);
        if (!res.success) {
          setFeedback({ type: 'err', text: res.message });
          return;
        }
        setFeedback({ type: 'ok', text: res.message });
      }
      setDispenseTarget(null);
      setDispLote('');
      setDispQtd('');
      void loadData();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Erro ao atualizar farmácia do EP.'
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitExitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!exitSelectedIndex) {
      setFeedback({ type: 'err', text: 'Selecione a FUR do recluso.' });
      return;
    }
    const payload = {
      furId: exitSelectedIndex.inmateId,
      tipoSolicitacao: exitTipo,
      urgencia: exitUrgencia,
      especialidade: exitEspecialidade.trim() || undefined,
      unidadeHospitalarDestino: exitHospital.trim(),
      justificativaClinica: exitJustificativa.trim(),
      guiaMedicaRef: exitGuiaRef.trim() || undefined,
      dataHoraSugerida: exitSaidaAt.trim() || undefined,
      retornoPrevisto: exitRetornoAt.trim() || undefined
    };
    setBusy(true);
    setFeedback(null);
    try {
      if (apiActive) {
        const res = await createMedicalExitRequestViaApi(payload);
        pnapStore.upsertLiveHealthExitRequest(res.solicitacao, res.conduction);
        setFeedback({
          type: 'ok',
          text: `Pedido enviado para Movimentação -> Conduções Externas (${res.conduction.conducaoId}).`
        });
      } else {
        const res = pnapStore.createMedicalExitRequestOffline(currentUser, payload);
        if (!res.success) {
          setFeedback({ type: 'err', text: res.message });
          return;
        }
        setFeedback({ type: 'ok', text: res.message });
      }
      setShowExitReqModal(false);
      setExitSelectedIndex(null);
      setExitHospital('');
      setExitEspecialidade('');
      setExitGuiaRef('');
      setExitSaidaAt('');
      setExitRetornoAt('');
      setExitJustificativa('');
      setExitUrgencia(false);
      setActiveTab('ENCAMINHAMENTO_EXTERNO');
      void loadData();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Erro ao instruir saída médica externa.'
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitDeath = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deathSelectedIndex) {
      setFeedback({ type: 'err', text: 'Selecione a FUR do recluso.' });
      return;
    }
    const payload = {
      furId: deathSelectedIndex.inmateId,
      apparentCause: deathCause,
      deathDateTime,
      deathLocationType,
      deathLocationDetail: deathLocationDetail.trim() || deathHealthUnit.trim(),
      attestingDoctorName: deathDoctorName.trim() || currentUser.profile.fullName,
      attestingDoctorOrderNumber: deathDoctorOrder.trim() || 'OM-AO',
      healthUnitName: deathHealthUnit.trim() || 'Posto Médico do EP',
      deathCertificateNumber: deathCertNumber.trim(),
      prolongedHospitalNaturalDeathConfirmed: deathProlongedHosp,
      autopsyDispatchedRef: deathAutopsyRef.trim() || undefined
    };
    setBusy(true);
    setFeedback(null);
    try {
      if (apiActive) {
        const res = await registerHealthDeathCertificateViaApi(payload);
        pnapStore.upsertLiveRelease(res.release);
        if (res.inmate) pnapStore.upsertLiveInmate(res.inmate);
        setFeedback({
          type: 'ok',
          text: `Certidão de óbito (${res.release.alvaraNumber}) encaminhada para Movimentação -> Óbito.`
        });
      } else {
        const res = pnapStore.registerHealthDeathCertificateOffline(currentUser, payload);
        if (!res.success) {
          setFeedback({ type: 'err', text: res.message });
          return;
        }
        setFeedback({ type: 'ok', text: res.message });
      }
      setShowDeathModal(false);
      setDeathSelectedIndex(null);
      setDeathCertNumber('');
      setDeathAutopsyRef('');
      void loadData();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Erro ao emitir certidão médica de óbito.'
      });
    } finally {
      setBusy(false);
    }
  };

  const openWorkFitnessModalForFur = async (furId: string, matricula: string, inmateName: string) => {
    setFeedback(null);
    let inm =
      clinicalSummaries.find((s) => s.inmateId === furId) ||
      pnapStore.getInmates().find((i) => i.inmateId === furId) ||
      null;
    if (!inm && apiActive) {
      try {
        const res = await fetchInmateByIdViaApi(furId);
        inm = res.inmate;
      } catch {
        // segue com resumo disponível
      }
    }
    const gender = inm ? ('profile' in inm ? inm.profile.gender : inm.gender) : undefined;
    const wf = inm?.healthAlerts?.workFitness;
    setWfTargetIndex(
      inm && 'profile' in inm
        ? inmateToNationalIndexItem(inm)
        : buildQuickNationalIndexItem({
            inmateId: furId,
            matricula,
            fullName: inmateName,
            provinceId,
            establishmentId: inm?.establishmentId || currentUser.assignments.assignedEstablishmentId || ''
          })
    );
    setWfTargetGender(gender);
    setWfEvaluatedAt(todayIso);
    const nextD = new Date();
    nextD.setDate(nextD.getDate() + 90);
    setWfNextReviewAt(nextD.toISOString().slice(0, 10));
    setWfConclusion(wf && wf.status !== 'PENDENTE' ? wf.status : 'APTO');
    setWfRestrictions(wf?.functionalRestrictions || '');
    setWfPregnancyProt(false);
    setWfJustification('');
    setShowWorkFitnessModal(true);
  };

  const handleSubmitWorkFitness = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wfTargetIndex) {
      setFeedback({ type: 'err', text: 'Selecione a FUR do recluso.' });
      return;
    }
    const check = validateWorkFitnessPayload({
      evaluatedAt: wfEvaluatedAt,
      nextReviewAt: wfNextReviewAt,
      conclusion: wfConclusion,
      functionalRestrictions: wfRestrictions,
      pregnancyPuerperiumProtection: wfPregnancyProt,
      inmateGender: wfTargetGender
    });
    if (!check.valid) {
      setFeedback({ type: 'err', text: check.message || 'Avaliação de aptidão inválida.' });
      return;
    }
    const opId = `wf-${Date.now()}`;
    const payload = {
      evaluatedAt: wfEvaluatedAt,
      nextReviewAt: wfNextReviewAt,
      conclusion: wfConclusion,
      functionalRestrictions: wfRestrictions.trim() || undefined,
      pregnancyPuerperiumProtection: wfPregnancyProt,
      clinicalJustification: wfJustification.trim() || undefined,
      operationId: opId
    };
    setBusy(true);
    setFeedback(null);
    try {
      if (apiActive) {
        const res = await recordWorkFitnessEvaluationViaApi(wfTargetIndex.inmateId, payload);
        pnapStore.upsertLiveWorkFitnessEvaluation(res.evaluation, res.healthRecord);
        pnapStore.upsertLiveInmate(res.inmate);
        setFeedback({
          type: 'ok',
          text: `Aptidão laboral (${res.evaluation.conclusion}) registada para ${res.evaluation.inmateName}.`
        });
      } else {
        const res = pnapStore.recordWorkFitnessEvaluationOffline(
          currentUser,
          wfTargetIndex.inmateId,
          payload
        );
        if (!res.success) {
          setFeedback({ type: 'err', text: res.message });
          return;
        }
        setFeedback({ type: 'ok', text: res.message });
      }
      setShowWorkFitnessModal(false);
      setActiveTab('APTIDAO_TRABALHO');
      void loadData();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Erro ao registar aptidão laboral.'
      });
    } finally {
      setBusy(false);
    }
  };

  const openPriorityFollowUpModal = (existing?: PriorityClinicalFollowUp) => {
    setFeedback(null);
    setPfEditing(existing || null);
    if (existing) {
      setPfSelectedIndex(
        buildQuickNationalIndexItem({
          inmateId: existing.furId,
          matricula: existing.matricula,
          fullName: existing.inmateName,
          provinceId: existing.provinceId,
          establishmentId: existing.establishmentId
        })
      );
      setPfCategory(existing.category);
      setPfPriority(existing.priority);
      setPfNextEvalAt(existing.nextEvaluationAt.slice(0, 10));
      setPfStatus(existing.status);
      setPfReferral(existing.referral || '');
      setPfNotes(existing.clinicalNotes || '');
    } else {
      setPfSelectedIndex(null);
      setPfTargetGender(undefined);
      setPfCategory('GRAVIDA');
      setPfPriority('ALTA');
      const d = new Date();
      d.setDate(d.getDate() + 14);
      setPfNextEvalAt(d.toISOString().slice(0, 10));
      setPfStatus('ATIVO');
      setPfReferral('');
      setPfNotes('');
    }
    setShowPriorityModal(true);
  };

  const handleSubmitPriorityFollowUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pfSelectedIndex) {
      setFeedback({ type: 'err', text: 'Selecione a FUR do recluso.' });
      return;
    }
    const check = validatePriorityFollowUpPayload({
      category: pfCategory,
      priority: pfPriority,
      nextEvaluationAt: pfNextEvalAt,
      status: pfStatus,
      inmateGender: pfTargetGender
    });
    if (!check.valid) {
      setFeedback({ type: 'err', text: check.message || 'Dados inválidos.' });
      return;
    }
    const opId = `pf-${Date.now()}`;
    const payload = {
      ...(pfEditing ? { followUpId: pfEditing.id } : {}),
      category: pfCategory,
      priority: pfPriority,
      nextEvaluationAt: pfNextEvalAt,
      referral: pfReferral.trim() || undefined,
      status: pfStatus,
      clinicalNotes: pfNotes.trim() || undefined,
      ...(pfEditing ? { expectedVersion: pfEditing.version } : {}),
      operationId: opId
    };
    setBusy(true);
    setFeedback(null);
    try {
      if (apiActive) {
        const res = await upsertPriorityFollowUpViaApi(pfSelectedIndex.inmateId, payload);
        pnapStore.upsertLivePriorityFollowUp(res.followUp, res.healthRecord);
        setFeedback({
          type: 'ok',
          text: `Acompanhamento prioritário (${PRIORITY_FOLLOWUP_CATEGORY_LABELS[res.followUp.category]}) gravado.`
        });
      } else {
        const res = pnapStore.upsertPriorityFollowUpOffline(
          currentUser,
          pfSelectedIndex.inmateId,
          payload
        );
        if (!res.success) {
          setFeedback({ type: 'err', text: res.message });
          return;
        }
        setFeedback({ type: 'ok', text: res.message });
      }
      setShowPriorityModal(false);
      setActiveTab('ACOMPANHAMENTO_PRIORITARIO');
      void loadData();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Erro ao gravar acompanhamento prioritário.'
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitSanitaryInspection = async (e: React.FormEvent) => {
    e.preventDefault();
    const estId =
      sanEstablishmentId ||
      currentUser.assignments.assignedEstablishmentId ||
      unitEstablishments[0]?.establishmentId ||
      '';
    const check = validateSanitaryInspectionPayload({
      inspectedAt: sanInspectedAt,
      unitOrLocation: sanLocation,
      checklist: sanChecklist,
      constatacoes: sanConstatacoes,
      recomendacoesDiretor: sanRecomendacoes,
      medidasCorretivas: sanMedidas,
      prazoCumprimento: sanPrazo
    });
    if (!check.valid) {
      setFeedback({ type: 'err', text: check.message || 'Checklist sanitário incompleto.' });
      return;
    }
    const opId = `san-${Date.now()}`;
    const payload = {
      establishmentId: estId,
      inspectedAt: sanInspectedAt,
      unitOrLocation: sanLocation.trim(),
      checklist: sanChecklist,
      constatacoes: sanConstatacoes.trim(),
      recomendacoesDiretor: sanRecomendacoes.trim(),
      medidasCorretivas: sanMedidas.trim(),
      prazoCumprimento: sanPrazo,
      operationId: opId
    };
    setBusy(true);
    setFeedback(null);
    try {
      if (apiActive) {
        const res = await createSanitaryInspectionViaApi(payload);
        pnapStore.upsertLiveSanitaryInspection(res.inspection);
        setFeedback({
          type: 'ok',
          text: `Inspeção sanitária ${res.inspection.reportNumber} registada.`
        });
      } else {
        const res = pnapStore.createSanitaryInspectionOffline(currentUser, estId, payload);
        if (!res.success) {
          setFeedback({ type: 'err', text: res.message });
          return;
        }
        setFeedback({ type: 'ok', text: res.message });
      }
      setShowSanitaryModal(false);
      setSanLocation('');
      setSanChecklist(buildDefaultSanitaryChecklist());
      setSanConstatacoes('');
      setSanRecomendacoes('');
      setSanMedidas('');
      setActiveTab('INSPECOES_SANITARIAS');
      void loadData();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Erro ao registar inspeção sanitária.'
      });
    } finally {
      setBusy(false);
    }
  };

  const handleConcludeSanitaryInspection = async (insp: SanitaryInspectionRecord) => {
    setBusy(true);
    setFeedback(null);
    const opId = `san-done-${Date.now()}`;
    try {
      if (apiActive) {
        const res = await updateSanitaryInspectionViaApi(insp.establishmentId, insp.id, {
          status: 'CONCLUIDA',
          expectedVersion: insp.version,
          operationId: opId
        });
        pnapStore.upsertLiveSanitaryInspection(res.inspection);
      } else {
        const res = pnapStore.updateSanitaryInspectionOffline(
          currentUser,
          insp.establishmentId,
          insp.id,
          { status: 'CONCLUIDA', operationId: opId }
        );
        if (!res.success) {
          setFeedback({ type: 'err', text: res.message });
          return;
        }
      }
      setFeedback({ type: 'ok', text: `Inspeção ${insp.reportNumber} marcada como concluída.` });
      void loadData();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Erro ao concluir inspeção.'
      });
    } finally {
      setBusy(false);
    }
  };

  const filteredTriages = triagens72h
    .filter((t) => (triageFilter === 'PENDENTE' ? t.status !== 'CONCLUIDA' : true))
    .filter((t) => matchesSearch(t.furId, t.matricula, t.inmateName));
  const filteredTasks = isolationTasks
    .filter((t) => (isoFilter === 'PENDENTE' ? t.status === 'PENDENTE' : true))
    .filter((t) => matchesSearch(t.furId, t.matricula, t.inmateName));
  const filteredAtendimentos = atendimentos.filter((a) => matchesSearch(a.furId, a.matricula, a.inmateName));
  const filteredPrescricoes = prescricoes.filter((p) => matchesSearch(p.furId, p.matricula, p.inmateName));
  const filteredSaidas = saidasMedicas.filter((s) => matchesSearch(s.furId, s.matricula, s.inmateName));
  const filteredHospitalQueue = hospitalExternoQueue.filter((i) =>
    matchesSearch(i.inmateId, i.matricula, i.fullName)
  );
  const filteredIsolamentoSanitarioQueue = isolamentoSanitarioQueue.filter((i) =>
    matchesSearch(i.inmateId, i.matricula, i.fullName)
  );
  const filteredWorkFitnessQueue = workFitnessQueue
    .filter((q) =>
      workFitnessFilter === 'PENDENTES'
        ? q.queueReason === 'AVALIACAO_PENDENTE' ||
          q.queueReason === 'REVISAO_VENCIDA' ||
          q.queueReason === 'INAPTO_TEMPORARIO'
        : true
    )
    .filter((q) => matchesSearch(q.furId, q.matricula, q.inmateName));
  const filteredPriorityFollowUps = priorityFollowUps
    .filter((pf) => (priorityCategoryFilter === 'ALL' ? true : pf.category === priorityCategoryFilter))
    .filter((pf) => matchesSearch(pf.furId, pf.matricula, pf.inmateName));
  const filteredInspections = sanitaryInspections.filter((insp) => {
    if (inspectionSubTab === 'PENDENTES') return insp.status === 'PENDENTE_RECOMENDACOES';
    if (inspectionSubTab === 'REALIZADAS') return insp.status === 'CONCLUIDA';
    return true;
  });

  const openSaidasCount = saidasMedicas.filter(
    (s) => s.estado !== 'CONCLUIDA' && s.estado !== 'CANCELADA'
  ).length;
  const activePriorityCount = priorityFollowUps.filter((pf) => pf.status === 'ATIVO').length;

  return (
    <div className="space-y-4">
      {/* KPIs Clicáveis do HEALTH_SPECIALIST (Filas de Trabalho) */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2.5">
        <button
          type="button"
          onClick={() => {
            setTriageFilter('PENDENTE');
            setActiveTab('TRIAGEM_72H');
          }}
          className={`text-left bg-[#081220] border rounded-xl p-3 transition-colors cursor-pointer ${
            activeTab === 'TRIAGEM_72H'
              ? 'border-amber-500 ring-1 ring-amber-500/40'
              : 'border-blue-900/60 hover:border-amber-500/60'
          }`}
        >
          <div className="text-[11px] text-slate-400">Triagens 72h Pendentes</div>
          <div className="text-2xl font-bold text-amber-300 mt-1 tabular-nums">
            {counters.triagens72hPendentes}
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setIsoFilter('PENDENTE');
            setActiveTab('ISOLAMENTO_DIARIO');
          }}
          className={`text-left bg-[#081220] border rounded-xl p-3 transition-colors cursor-pointer ${
            activeTab === 'ISOLAMENTO_DIARIO'
              ? 'border-rose-500 ring-1 ring-rose-500/40'
              : 'border-blue-900/60 hover:border-rose-500/60'
          }`}
        >
          <div className="text-[11px] text-slate-400">Visitas Isolamento Pendentes</div>
          <div className="text-2xl font-bold text-rose-300 mt-1 tabular-nums">
            {visitasHojeCount}
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setHospIsoFilter('HOSPITAL');
            setActiveTab('HOSPITAL_E_ISOLAMENTO');
          }}
          className={`text-left bg-[#081220] border rounded-xl p-3 transition-colors cursor-pointer ${
            activeTab === 'HOSPITAL_E_ISOLAMENTO' && hospIsoFilter === 'HOSPITAL'
              ? 'border-sky-500 ring-1 ring-sky-500/40'
              : 'border-blue-900/60 hover:border-sky-500/60'
          }`}
        >
          <div className="text-[11px] text-slate-400">Internados Hospital Externo</div>
          <div className="text-2xl font-bold text-sky-300 mt-1 tabular-nums">{inCareCount}</div>
        </button>

        <button
          type="button"
          onClick={() => {
            setHospIsoFilter('CONTAGIO');
            setActiveTab('HOSPITAL_E_ISOLAMENTO');
          }}
          className={`text-left bg-[#081220] border rounded-xl p-3 transition-colors cursor-pointer ${
            activeTab === 'HOSPITAL_E_ISOLAMENTO' && hospIsoFilter === 'CONTAGIO'
              ? 'border-orange-500 ring-1 ring-orange-500/40'
              : 'border-blue-900/60 hover:border-orange-500/60'
          }`}
        >
          <div className="text-[11px] text-slate-400">Alertas Isolamento Sanitário</div>
          <div className="text-2xl font-bold text-orange-300 mt-1 tabular-nums">
            {Math.max(counters.alertasIsolamentoSanitario, isolamentoSanitarioQueue.length)}
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setWorkFitnessFilter('PENDENTES');
            setActiveTab('APTIDAO_TRABALHO');
          }}
          className={`text-left bg-[#081220] border rounded-xl p-3 transition-colors cursor-pointer ${
            activeTab === 'APTIDAO_TRABALHO'
              ? 'border-emerald-500 ring-1 ring-emerald-500/40'
              : 'border-blue-900/60 hover:border-emerald-500/60'
          }`}
        >
          <div className="text-[11px] text-slate-400">Aptidão Trabalho Prisional</div>
          <div className="text-2xl font-bold text-emerald-300 mt-1 tabular-nums">
            {workFitnessPendingCount}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('ACOMPANHAMENTO_PRIORITARIO')}
          className={`text-left bg-[#081220] border rounded-xl p-3 transition-colors cursor-pointer ${
            activeTab === 'ACOMPANHAMENTO_PRIORITARIO'
              ? 'border-fuchsia-500 ring-1 ring-fuchsia-500/40'
              : 'border-blue-900/60 hover:border-fuchsia-500/60'
          }`}
        >
          <div className="text-[11px] text-slate-400">Acompanhamento Prioritário</div>
          <div className="text-2xl font-bold text-fuchsia-300 mt-1 tabular-nums">
            {activePriorityCount}
          </div>
        </button>
      </div>

      {/* Ações Principais + Pesquisa Rápida */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setFeedback(null);
              setShowConsultModal(true);
            }}
            className="flex items-center gap-1.5 bg-rose-600 hover:bg-rose-500 text-white font-bold px-3.5 py-2 rounded-xl text-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Registar Atendimento / Consulta</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setFeedback(null);
              setSanEstablishmentId(
                currentUser.assignments.assignedEstablishmentId ||
                  unitEstablishments[0]?.establishmentId ||
                  ''
              );
              setSanInspectedAt(new Date().toISOString().slice(0, 16));
              setShowSanitaryModal(true);
            }}
            className="flex items-center gap-1.5 bg-teal-700 hover:bg-teal-600 text-white font-bold px-3.5 py-2 rounded-xl text-xs cursor-pointer"
          >
            <ClipboardCheck className="w-4 h-4" />
            <span>Registar Inspeção Sanitária</span>
          </button>
          <button
            type="button"
            onClick={onOpenConsultar}
            className="flex items-center gap-1.5 bg-blue-600 hover:bg-blue-500 text-white font-bold px-3.5 py-2 rounded-xl text-xs cursor-pointer"
          >
            <Search className="w-4 h-4" />
            <span>Abrir FUR via Consulta</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setFeedback(null);
              setShowDeathModal(true);
            }}
            className="flex items-center gap-1.5 bg-[#081220] hover:bg-slate-800 border border-rose-800/70 text-rose-200 font-semibold px-3 py-2 rounded-xl text-xs cursor-pointer"
          >
            <FileWarning className="w-3.5 h-3.5" />
            <span>
              Óbito / Certidão{pendingDeaths.length > 0 ? ` (${pendingDeaths.length})` : ''}
            </span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Filtrar FUR, matrícula ou nome..."
            className="bg-[#081220] border border-blue-900/60 rounded-xl px-3 py-1.5 text-xs text-white placeholder-slate-500 w-52"
          />
          {apiActive && (
            <button
              type="button"
              onClick={() => void loadData()}
              disabled={loading}
              aria-label="Atualizar módulo Saúde"
              className="p-2 rounded-xl bg-[#081220] border border-blue-900/60 text-slate-300 hover:text-white cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div
          className={`px-3.5 py-2.5 rounded-xl text-xs flex items-center justify-between gap-2 border ${
            feedback.type === 'ok'
              ? 'bg-emerald-950/80 border-emerald-600/50 text-emerald-200'
              : 'bg-rose-950/80 border-rose-600/50 text-rose-200'
          }`}
        >
          <span className="flex items-center gap-2">
            {feedback.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Tabs Clínicas */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-blue-900/60 pb-2.5">
        {(
          [
            {
              id: 'TRIAGEM_72H',
              label: `Triagem 72h (${triagens72h.filter((t) => t.status !== 'CONCLUIDA').length})`
            },
            {
              id: 'ISOLAMENTO_DIARIO',
              label: `Isolamento Diário (${isolationTasks.filter((t) => t.status === 'PENDENTE').length})`
            },
            {
              id: 'HOSPITAL_E_ISOLAMENTO',
              label: `Hospital / Sanitário (${hospitalExternoQueue.length + isolamentoSanitarioQueue.length})`
            },
            {
              id: 'APTIDAO_TRABALHO',
              label: `Aptidão Trabalho (${workFitnessPendingCount}/${workFitnessQueue.length})`
            },
            {
              id: 'ACOMPANHAMENTO_PRIORITARIO',
              label: `Acomp. Prioritário (${activePriorityCount})`
            },
            {
              id: 'INSPECOES_SANITARIAS',
              label: `Inspeções Sanitárias (${sanitaryInspections.length})`
            },
            {
              id: 'CONSULTAS_FARMACIA',
              label: `Consultas & Farmácia (${atendimentos.length})`
            },
            {
              id: 'ENCAMINHAMENTO_EXTERNO',
              label: `Saídas Médicas (${openSaidasCount}/${saidasMedicas.length})`
            }
          ] as Array<{ id: HealthTab; label: string }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
              activeTab === tab.id
                ? 'bg-blue-600 text-white'
                : 'bg-[#081220] text-slate-300 hover:text-white border border-blue-900/50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: TRIAGEM ENTRADA (72H) */}
      {activeTab === 'TRIAGEM_72H' && (
        <div className="space-y-2.5">
          <div className="flex items-center gap-1.5 text-[11px]">
            <button
              type="button"
              onClick={() => setTriageFilter('PENDENTE')}
              className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                triageFilter === 'PENDENTE'
                  ? 'bg-amber-600 text-white'
                  : 'bg-[#081220] text-slate-300 border border-blue-900/60'
              }`}
            >
              Pendentes ({triagens72h.filter((t) => t.status !== 'CONCLUIDA').length})
            </button>
            <button
              type="button"
              onClick={() => setTriageFilter('ALL')}
              className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                triageFilter === 'ALL'
                  ? 'bg-amber-600 text-white'
                  : 'bg-[#081220] text-slate-300 border border-blue-900/60'
              }`}
            >
              Todas ({triagens72h.length})
            </button>
          </div>
          {filteredTriages.length === 0 ? (
            <div className="bg-[#081220] border border-blue-900/50 rounded-xl p-6 text-center text-xs text-slate-400">
              Sem triagens de entrada (Art. 14.º NEP) para este filtro.
            </div>
          ) : (
            filteredTriages.map((tri) => {
              const sla = computeTriagemSlaHoursLeft(tri.prazo72hAt);
              const done = tri.status === 'CONCLUIDA';
              return (
                <div
                  key={tri.id}
                  className="bg-[#081220] border border-blue-900/60 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                          done
                            ? 'bg-emerald-950 text-emerald-300 border-emerald-700'
                            : sla.overdue
                            ? 'bg-rose-950 text-rose-300 border-rose-600'
                            : 'bg-amber-950 text-amber-300 border-amber-700'
                        }`}
                      >
                        {done
                          ? `CONCLUÍDA (${tri.triageOutcome || 'APTO'})`
                          : sla.overdue
                          ? `SLA 72H EXCEDIDO (${Math.abs(sla.hoursLeft)}h)`
                          : `PENDENTE · ${sla.hoursLeft}h restantes`}
                      </span>
                      <span className="text-xs font-bold text-white">{tri.inmateName}</span>
                      <span className="text-[11px] font-mono text-sky-300">{tri.matricula}</span>
                      {tri.alertaContagio && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-orange-950 text-orange-300 border border-orange-700">
                          Alerta Contágio
                        </span>
                      )}
                      {tri.gestanteMes && tri.gestanteMes >= 8 && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-fuchsia-950 text-fuchsia-300 border border-fuchsia-700">
                          Gestante {tri.gestanteMes}.º mês
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-400 tabular-nums">
                      Entrada: {tri.geradaEm.slice(0, 16).replace('T', ' ')} · Prazo 72h:{' '}
                      {tri.prazo72hAt.slice(0, 16).replace('T', ' ')}
                      {tri.sinaisVitais?.pressaoArterial
                        ? ` · TA ${tri.sinaisVitais.pressaoArterial} · ${tri.sinaisVitais.temperaturaC || '—'}°C`
                        : ''}
                      {tri.restricaoCela ? ` · Cela: ${tri.restricaoCela}` : ''}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {onOpenInmateDossierTab && (
                      <button
                        type="button"
                        onClick={() => onOpenInmateDossierTab(tri.furId, 'health')}
                        className="px-2.5 py-1.5 rounded-lg bg-[#0b192c] border border-blue-900/60 text-[11px] text-sky-300 hover:text-white flex items-center gap-1 cursor-pointer"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>FUR</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void openTriageModal(tri)}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                        done
                          ? 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                          : 'bg-amber-600 hover:bg-amber-500 text-white'
                      }`}
                    >
                      {done ? 'Rever / Atualizar' : 'Realizar Triagem 72h'}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 2: ISOLAMENTO DISCIPLINAR (DIÁRIO - ART. 135.º NEP) */}
      {activeTab === 'ISOLAMENTO_DIARIO' && (
        <div className="space-y-3">
          <div className="flex items-center gap-1.5 text-[11px]">
            <button
              type="button"
              onClick={() => setIsoFilter('PENDENTE')}
              className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                isoFilter === 'PENDENTE'
                  ? 'bg-rose-600 text-white'
                  : 'bg-[#081220] text-slate-300 border border-blue-900/60'
              }`}
            >
              Pendentes ({isolationTasks.filter((t) => t.status === 'PENDENTE').length})
            </button>
            <button
              type="button"
              onClick={() => setIsoFilter('ALL')}
              className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                isoFilter === 'ALL'
                  ? 'bg-rose-600 text-white'
                  : 'bg-[#081220] text-slate-300 border border-blue-900/60'
              }`}
            >
              Todas ({isolationTasks.length})
            </button>
          </div>
          <div className="bg-[#081220] border border-blue-900/60 rounded-xl p-3 grid grid-cols-1 md:grid-cols-3 gap-2">
            <select
              value={isoAssistType}
              onChange={(e) =>
                setIsoAssistType(e.target.value as 'AMBOS' | 'AVALIACAO_MEDICA' | 'MEDICACAO')
              }
              aria-label="Tipo de assistência diária em isolamento"
              className="bg-[#0b192c] border border-blue-900 rounded-lg px-2.5 py-1.5 text-xs text-white"
            >
              <option value="AMBOS">Avaliação Médica + Medicação</option>
              <option value="AVALIACAO_MEDICA">Avaliação Médica</option>
              <option value="MEDICACAO">Administração de Medicação</option>
            </select>
            <input
              type="text"
              value={isoMedicacao}
              onChange={(e) => setIsoMedicacao(e.target.value)}
              placeholder="Medicação administrada (opcional)..."
              className="bg-[#0b192c] border border-blue-900 rounded-lg px-2.5 py-1.5 text-xs text-white"
            />
            <input
              type="text"
              value={isoObs}
              onChange={(e) => setIsoObs(e.target.value)}
              placeholder="Observação clínica diária..."
              className="bg-[#0b192c] border border-blue-900 rounded-lg px-2.5 py-1.5 text-xs text-white"
            />
          </div>

          {filteredTasks.length === 0 ? (
            <div className="bg-[#081220] border border-blue-900/50 rounded-xl p-6 text-center text-xs text-slate-400">
              Sem tarefas diárias de isolamento disciplinar (ISOLAMENTO_CELA) ativas.
            </div>
          ) : (
            <div className="space-y-2">
              {filteredTasks.map((t) => (
                <div
                  key={t.taskId}
                  className="bg-[#081220] border border-blue-900/60 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2.5"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                          t.status === 'REALIZADA'
                            ? 'bg-emerald-950 text-emerald-300 border-emerald-700'
                            : t.dataPrevista <= todayIso
                            ? 'bg-rose-950 text-rose-300 border-rose-600'
                            : 'bg-slate-900 text-slate-300 border-slate-700'
                        }`}
                      >
                        {t.status === 'REALIZADA'
                          ? 'REALIZADA'
                          : t.dataPrevista === todayIso
                          ? 'HOJE'
                          : t.dataPrevista < todayIso
                          ? 'ATRASADA'
                          : 'AGENDADA'}
                      </span>
                      <span className="text-xs font-bold text-white">{t.inmateName}</span>
                      <span className="text-[11px] font-mono text-sky-300">
                        {t.matricula} · {t.caseNumber} · Dia {t.diaNumero} ({t.dataPrevista})
                      </span>
                    </div>
                    {t.status === 'REALIZADA' && (
                      <div className="text-[11px] text-emerald-300">
                        {t.tipoAssistencia} · {t.profissionalNome} ·{' '}
                        {t.assistenciaAt?.slice(0, 16).replace('T', ' ')}
                        {t.medicacaoAdministrada ? ` · Med.: ${t.medicacaoAdministrada}` : ''}
                        {t.observacaoClinica ? ` · Obs.: ${t.observacaoClinica}` : ''}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {onOpenInmateDossierTab && (
                      <button
                        type="button"
                        onClick={() => onOpenInmateDossierTab(t.furId, 'health')}
                        className="px-2.5 py-1.5 rounded-lg bg-[#0b192c] border border-blue-900/60 text-[11px] text-sky-300 hover:text-white cursor-pointer"
                      >
                        FUR
                      </button>
                    )}
                    {t.status === 'PENDENTE' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleCompleteIsolationTask(t)}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                      >
                        Registar Visita Diária
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: CONSULTAS & MEDICAÇÃO (FARMÁCIA DO EP) */}
      {activeTab === 'CONSULTAS_FARMACIA' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Coluna Esquerda: Histórico Clínico Imutável (Art. 120.º NEP) */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-white flex items-center gap-1.5">
                <Stethoscope className="w-4 h-4 text-rose-400" />
                <span>Consultas &amp; Registos Imutáveis ({filteredAtendimentos.length})</span>
              </h4>
            </div>

            {filteredAtendimentos.length === 0 ? (
              <div className="bg-[#081220] border border-blue-900/50 rounded-xl p-5 text-center text-xs text-slate-400">
                Sem atendimentos clínicos registados.
              </div>
            ) : (
              filteredAtendimentos.map((atend) => (
                <div
                  key={atend.id}
                  className="bg-[#081220] border border-blue-900/60 rounded-xl p-3 space-y-1.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="px-2 py-0.5 rounded bg-rose-950 text-rose-300 border border-rose-800 text-[10px] font-bold">
                        {TIPO_ATENDIMENTO_LABELS[atend.tipoAtendimento]}
                      </span>
                      <strong className="text-white truncate">{atend.inmateName}</strong>
                      <span className="font-mono text-[11px] text-sky-300">{atend.matricula}</span>
                    </div>
                    <span className="text-[10px] font-mono text-slate-400 tabular-nums">
                      {atend.atendimentoAt.slice(0, 16).replace('T', ' ')}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-300">
                    <strong>Diagnóstico:</strong> {atend.diagnostico} ·{' '}
                    <span className="text-slate-400">Regime: {atend.regimeInternamento}</span>
                  </div>
                  <div className="text-[11px] text-slate-400">
                    <strong>Queixa:</strong> {atend.queixa} | <strong>Exame:</strong> {atend.exameObjetivo}
                    {atend.conduta ? ` | Conduta: ${atend.conduta}` : ''}
                  </div>
                  <div className="flex items-center justify-between pt-1 text-[10px] text-slate-500">
                    <span>
                      {atend.profissionalNome} · Registo Imutável
                      {atend.alertaContagio ? ' · Alerta Contágio' : ''}
                    </span>
                    {onOpenInmateDossierTab && (
                      <button
                        type="button"
                        onClick={() => onOpenInmateDossierTab(atend.furId, 'health')}
                        className="text-sky-300 hover:text-white cursor-pointer"
                      >
                        Abrir FUR
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Coluna Direita: Controlo da Farmácia do EP sobre Prescrições */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-white flex items-center gap-1.5">
                <Pill className="w-4 h-4 text-emerald-400" />
                <span>Farmácia do EP — Prescrições ({filteredPrescricoes.length})</span>
              </h4>
            </div>

            {filteredPrescricoes.length === 0 ? (
              <div className="bg-[#081220] border border-blue-900/50 rounded-xl p-5 text-center text-xs text-slate-400">
                Sem prescrições na farmácia do EP.
              </div>
            ) : (
              filteredPrescricoes.map((p) => (
                <div
                  key={p.id}
                  className="bg-[#081220] border border-blue-900/60 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                          p.farmaciaEstado === 'DISPENSADA_TOTAL'
                            ? 'bg-emerald-950 text-emerald-300 border-emerald-700'
                            : p.farmaciaEstado === 'DISPENSADA_PARCIAL'
                            ? 'bg-sky-950 text-sky-300 border-sky-700'
                            : p.farmaciaEstado === 'SUSPENSA'
                            ? 'bg-rose-950 text-rose-300 border-rose-700'
                            : 'bg-amber-950 text-amber-300 border-amber-700'
                        }`}
                      >
                        {FARMACIA_ESTADO_LABELS[p.farmaciaEstado]}
                      </span>
                      <strong className="text-white">
                        {p.medicamento} {p.dosagem}
                      </strong>
                    </div>
                    <div className="text-[11px] text-slate-300">
                      {p.inmateName} ({p.matricula}) · {p.posologia} · {p.duracaoDias}d
                    </div>
                    {p.dispensadaEm && (
                      <div className="text-[10px] text-slate-400">
                        Farmácia: {p.dispensadaPorNome} ({p.dispensadaEm.slice(0, 16).replace('T', ' ')})
                        {p.loteFarmacia ? ` · Lote ${p.loteFarmacia}` : ''}
                        {p.quantidadeDispensada ? ` · Qtd ${p.quantidadeDispensada}` : ''}
                      </div>
                    )}
                  </div>

                  {p.farmaciaEstado !== 'DISPENSADA_TOTAL' && p.farmaciaEstado !== 'SUSPENSA' && (
                    <button
                      type="button"
                      onClick={() => {
                        setDispenseTarget(p);
                        setDispEstado('DISPENSADA_TOTAL');
                        setDispLote('');
                        setDispQtd('');
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold cursor-pointer shrink-0"
                    >
                      Dispensar Farmácia
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 4: ENCAMINHAMENTO EXTERNO (CONSULTA / INTERNAMENTO HOSPITALAR -> CONDUÇÕES EXTERNAS) */}
      {activeTab === 'ENCAMINHAMENTO_EXTERNO' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold text-white flex items-center gap-1.5">
              <Ambulance className="w-4 h-4 text-sky-400" />
              <span>Solicitações de Saída Médica ({filteredSaidas.length})</span>
            </h4>
            <button
              type="button"
              onClick={() => {
                setFeedback(null);
                setShowExitReqModal(true);
              }}
              className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Novo Pedido Saída Médica</span>
            </button>
          </div>

          {filteredSaidas.length === 0 ? (
            <div className="bg-[#081220] border border-blue-900/50 rounded-xl p-6 text-center text-xs text-slate-400">
              Sem pedidos de saída médica externa registados.
            </div>
          ) : (
            <div className="space-y-2">
              {filteredSaidas.map((s) => (
                <div
                  key={s.id}
                  className="bg-[#081220] border border-blue-900/60 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-sky-950 text-sky-300 border border-sky-700 text-[10px] font-bold">
                        {SAIDA_MEDICA_ESTADO_LABELS[s.estado]}
                      </span>
                      {s.urgencia && (
                        <span className="px-2 py-0.5 rounded bg-rose-950 text-rose-300 border border-rose-700 text-[10px] font-bold">
                          URGÊNCIA
                        </span>
                      )}
                      <strong className="text-white">{s.unidadeHospitalarDestino}</strong>
                      {s.especialidade && (
                        <span className="text-[11px] text-slate-400">· {s.especialidade}</span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-300">
                      {s.inmateName} ({s.matricula}) · {s.tipoSolicitacao}
                      {s.guiaMedicaRef ? ` · Guia ${s.guiaMedicaRef}` : ''}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {s.justificativaClinica} · Condução:{' '}
                      <span className="font-mono text-sky-300">{s.conducaoId || '—'}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB: HOSPITAL EXTERNO & ISOLAMENTO SANITÁRIO */}
      {activeTab === 'HOSPITAL_E_ISOLAMENTO' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <button
              type="button"
              onClick={() => setHospIsoFilter('HOSPITAL')}
              className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                hospIsoFilter === 'HOSPITAL'
                  ? 'bg-sky-600 text-white'
                  : 'bg-[#081220] text-slate-300 border border-blue-900/60'
              }`}
            >
              Internados Hospital Externo ({filteredHospitalQueue.length})
            </button>
            <button
              type="button"
              onClick={() => setHospIsoFilter('CONTAGIO')}
              className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                hospIsoFilter === 'CONTAGIO'
                  ? 'bg-orange-600 text-white'
                  : 'bg-[#081220] text-slate-300 border border-blue-900/60'
              }`}
            >
              Alertas Isolamento Sanitário ({filteredIsolamentoSanitarioQueue.length})
            </button>
            <button
              type="button"
              onClick={() => setHospIsoFilter('ALL')}
              className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                hospIsoFilter === 'ALL'
                  ? 'bg-blue-600 text-white'
                  : 'bg-[#081220] text-slate-300 border border-blue-900/60'
              }`}
            >
              Todos
            </button>
          </div>

          {(hospIsoFilter === 'HOSPITAL' || hospIsoFilter === 'ALL') && (
            <div className="space-y-2">
              <h4 className="text-xs font-bold text-sky-300 flex items-center gap-1.5">
                <Hospital className="w-4 h-4" />
                <span>Internados em Hospital Externo ({filteredHospitalQueue.length})</span>
              </h4>
              {filteredHospitalQueue.length === 0 ? (
                <div className="bg-[#081220] border border-blue-900/50 rounded-xl p-4 text-center text-xs text-slate-400">
                  Sem reclusos atualmente internados em hospital externo.
                </div>
              ) : (
                filteredHospitalQueue.map((item) => (
                  <div
                    key={`hosp-${item.inmateId}`}
                    className="bg-[#081220] border border-sky-900/60 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-sky-950 text-sky-300 border border-sky-700 text-[10px] font-bold">
                          HOSPITAL EXTERNO
                        </span>
                        <strong className="text-white">{item.fullName}</strong>
                        <span className="font-mono text-sky-300">{item.matricula}</span>
                      </div>
                      {item.hospitalDetail && (
                        <div className="text-[11px] text-slate-400 mt-0.5">{item.hospitalDetail}</div>
                      )}
                    </div>
                    {onOpenInmateDossierTab && (
                      <button
                        type="button"
                        onClick={() => onOpenInmateDossierTab(item.inmateId, 'health')}
                        className="px-3 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-600 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>Abrir FUR</span>
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {(hospIsoFilter === 'CONTAGIO' || hospIsoFilter === 'ALL') && (
            <div className="space-y-2">
              <h4 className="text-xs font-bold text-orange-300 flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4" />
                <span>Alertas de Isolamento Sanitário ({filteredIsolamentoSanitarioQueue.length})</span>
              </h4>
              {filteredIsolamentoSanitarioQueue.length === 0 ? (
                <div className="bg-[#081220] border border-blue-900/50 rounded-xl p-4 text-center text-xs text-slate-400">
                  Sem alertas ativos de isolamento sanitário.
                </div>
              ) : (
                filteredIsolamentoSanitarioQueue.map((item) => (
                  <div
                    key={`iso-${item.inmateId}`}
                    className="bg-[#081220] border border-orange-900/60 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-orange-950 text-orange-300 border border-orange-700 text-[10px] font-bold">
                          ISOLAMENTO SANITÁRIO
                        </span>
                        <strong className="text-white">{item.fullName}</strong>
                        <span className="font-mono text-sky-300">{item.matricula}</span>
                      </div>
                      {item.healthAlerts?.restricaoCela && (
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          Restrição alojamento: {item.healthAlerts.restricaoCela}
                        </div>
                      )}
                    </div>
                    {onOpenInmateDossierTab && (
                      <button
                        type="button"
                        onClick={() => onOpenInmateDossierTab(item.inmateId, 'health')}
                        className="px-3 py-1.5 rounded-lg bg-orange-700 hover:bg-orange-600 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>Abrir FUR</span>
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB: APTIDÃO FÍSICA E MENTAL PARA O TRABALHO PRISIONAL (ART. 57.º/1/C & ART. 60.º) */}
      {activeTab === 'APTIDAO_TRABALHO' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px]">
              <button
                type="button"
                onClick={() => setWorkFitnessFilter('PENDENTES')}
                className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                  workFitnessFilter === 'PENDENTES'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-[#081220] text-slate-300 border border-blue-900/60'
                }`}
              >
                Pendentes / Vencidas ({workFitnessPendingCount})
              </button>
              <button
                type="button"
                onClick={() => setWorkFitnessFilter('TODOS')}
                className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                  workFitnessFilter === 'TODOS'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-[#081220] text-slate-300 border border-blue-900/60'
                }`}
              >
                Todos em Trabalho ({workFitnessQueue.length})
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                setWfTargetIndex(null);
                setWfTargetGender(undefined);
                setWfEvaluatedAt(todayIso);
                setWfConclusion('APTO');
                setWfRestrictions('');
                setWfPregnancyProt(false);
                setWfJustification('');
                setShowWorkFitnessModal(true);
              }}
              className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Briefcase className="w-3.5 h-3.5" />
              <span>Avaliar Aptidão Laboral</span>
            </button>
          </div>

          {filteredWorkFitnessQueue.length === 0 ? (
            <div className="bg-[#081220] border border-blue-900/50 rounded-xl p-6 text-center text-xs text-slate-400">
              Sem reclusos destinados a trabalho prisional neste filtro.
            </div>
          ) : (
            <div className="space-y-2">
              {filteredWorkFitnessQueue.map((item) => (
                <div
                  key={item.furId}
                  className="bg-[#081220] border border-blue-900/60 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                          item.queueReason === 'REVISAO_VENCIDA'
                            ? 'bg-rose-950 text-rose-300 border-rose-600'
                            : item.queueReason === 'AVALIACAO_PENDENTE'
                            ? 'bg-amber-950 text-amber-300 border-amber-700'
                            : item.currentConclusion === 'INAPTO_TEMPORARIO'
                            ? 'bg-orange-950 text-orange-300 border-orange-700'
                            : item.currentConclusion === 'APTO_COM_RESTRICOES'
                            ? 'bg-sky-950 text-sky-300 border-sky-700'
                            : 'bg-emerald-950 text-emerald-300 border-emerald-700'
                        }`}
                      >
                        {item.queueReason === 'REVISAO_VENCIDA'
                          ? `REVISÃO VENCIDA (${item.overdueDays || 1}d)`
                          : WORK_FITNESS_CONCLUSION_LABELS[item.currentConclusion]}
                      </span>
                      <strong className="text-white">{item.inmateName}</strong>
                      <span className="font-mono text-sky-300">{item.matricula}</span>
                    </div>
                    <div className="text-[11px] text-slate-300">
                      Atividade: <strong>{item.workActivity}</strong>
                      {item.workEntity ? ` (${item.workEntity})` : ''}
                      {item.functionalRestrictions
                        ? ` · Restrições: ${item.functionalRestrictions}`
                        : ''}
                    </div>
                    <div className="text-[10px] text-slate-400 tabular-nums">
                      Avaliação: {item.evaluatedAt || '—'} · Próxima Revisão: {item.nextReviewAt || '—'}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {onOpenInmateDossierTab && (
                      <button
                        type="button"
                        onClick={() => onOpenInmateDossierTab(item.furId, 'health')}
                        className="px-2.5 py-1.5 rounded-lg bg-[#0b192c] border border-blue-900/60 text-[11px] text-sky-300 hover:text-white flex items-center gap-1 cursor-pointer"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>FUR</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void openWorkFitnessModalForFur(item.furId, item.matricula, item.inmateName)}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold cursor-pointer"
                    >
                      Avaliar Aptidão
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB: ACOMPANHAMENTO CLÍNICO PRIORITÁRIO (GRUPOS VULNERÁVEIS) */}
      {activeTab === 'ACOMPANHAMENTO_PRIORITARIO' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <button
                type="button"
                onClick={() => setPriorityCategoryFilter('ALL')}
                className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                  priorityCategoryFilter === 'ALL'
                    ? 'bg-fuchsia-600 text-white'
                    : 'bg-[#081220] text-slate-300 border border-blue-900/60'
                }`}
              >
                Todos ({priorityFollowUps.length})
              </button>
              {(Object.keys(PRIORITY_FOLLOWUP_CATEGORY_LABELS) as PriorityFollowUpCategory[]).map(
                (cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setPriorityCategoryFilter(cat)}
                    className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                      priorityCategoryFilter === cat
                        ? 'bg-fuchsia-600 text-white'
                        : 'bg-[#081220] text-slate-300 border border-blue-900/60'
                    }`}
                  >
                    {cat === 'PSIQUIATRICO'
                      ? 'Psiquiátrico (Sem Internamento)'
                      : PRIORITY_FOLLOWUP_CATEGORY_LABELS[cat]}
                  </button>
                )
              )}
            </div>
            <button
              type="button"
              onClick={() => openPriorityFollowUpModal()}
              className="px-3 py-1.5 rounded-xl bg-fuchsia-600 hover:bg-fuchsia-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <HeartHandshake className="w-3.5 h-3.5" />
              <span>Novo Acompanhamento Prioritário</span>
            </button>
          </div>

          {filteredPriorityFollowUps.length === 0 ? (
            <div className="bg-[#081220] border border-blue-900/50 rounded-xl p-6 text-center text-xs text-slate-400">
              Sem acompanhamentos clínicos prioritários registados para este filtro.
            </div>
          ) : (
            <div className="space-y-2">
              {filteredPriorityFollowUps.map((pf) => {
                const overdue = pf.status === 'ATIVO' && pf.nextEvaluationAt.slice(0, 10) < todayIso;
                const isHistoryOpen = expandedPriorityHistoryId === pf.id;
                return (
                  <div
                    key={pf.id}
                    className="bg-[#081220] border border-blue-900/60 rounded-xl p-3 space-y-2 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-fuchsia-950 text-fuchsia-300 border border-fuchsia-700 text-[10px] font-bold">
                          {PRIORITY_FOLLOWUP_CATEGORY_LABELS[pf.category]}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                            pf.priority === 'CRITICA'
                              ? 'bg-rose-950 text-rose-300 border-rose-700'
                              : pf.priority === 'ALTA'
                              ? 'bg-amber-950 text-amber-300 border-amber-700'
                              : 'bg-sky-950 text-sky-300 border-sky-700'
                          }`}
                        >
                          Prioridade {PRIORITY_FOLLOWUP_LEVEL_LABELS[pf.priority]}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-900 text-slate-200 border border-slate-700 text-[10px] font-semibold">
                          {PRIORITY_FOLLOWUP_STATUS_LABELS[pf.status]}
                        </span>
                        <strong className="text-white">{pf.inmateName}</strong>
                        <span className="font-mono text-sky-300">{pf.matricula}</span>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {onOpenInmateDossierTab && (
                          <button
                            type="button"
                            onClick={() => onOpenInmateDossierTab(pf.furId, 'health')}
                            className="px-2.5 py-1 rounded-lg bg-[#0b192c] border border-blue-900/60 text-[11px] text-sky-300 hover:text-white cursor-pointer"
                          >
                            FUR
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedPriorityHistoryId(isHistoryOpen ? null : pf.id)
                          }
                          className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] cursor-pointer"
                        >
                          Histórico ({pf.history.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => openPriorityFollowUpModal(pf)}
                          className="px-2.5 py-1 rounded-lg bg-fuchsia-700 hover:bg-fuchsia-600 text-white text-[11px] font-bold cursor-pointer"
                        >
                          Atualizar
                        </button>
                      </div>
                    </div>

                    <div className="text-[11px] text-slate-300">
                      Próxima Avaliação:{' '}
                      <strong className={overdue ? 'text-rose-300' : 'text-emerald-300'}>
                        {pf.nextEvaluationAt.slice(0, 10)}
                        {overdue ? ' (Vencida)' : ''}
                      </strong>
                      {pf.referral ? ` · Encaminhamento: ${pf.referral}` : ''}
                      {pf.clinicalNotes ? ` · Notas: ${pf.clinicalNotes}` : ''}
                    </div>
                    {pf.category === 'PSIQUIATRICO' && (
                      <div className="text-[10px] text-amber-300">
                        Dec. Exec. n.º 225/19: acompanhamento psiquiátrico clínico na unidade, distinto do internamento hospitalar externo.
                      </div>
                    )}

                    {isHistoryOpen && (
                      <div className="bg-[#0b192c] border border-blue-900/40 rounded-lg p-2.5 space-y-1">
                        {pf.history.map((h, i) => (
                          <div key={i} className="text-[10px] text-slate-300 flex flex-wrap justify-between gap-2">
                            <span>
                              {h.status} ({h.priority}) · Próx. {h.nextEvaluationAt}
                              {h.clinicalNotes ? ` · ${h.clinicalNotes}` : ''}
                            </span>
                            <span className="text-slate-400">
                              {h.recordedByName} · {h.at.slice(0, 16).replace('T', ' ')}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB: INSPEÇÕES SANITÁRIAS DA UNIDADE (ART. 57.º/2) */}
      {activeTab === 'INSPECOES_SANITARIAS' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px]">
              <button
                type="button"
                onClick={() => setInspectionSubTab('PENDENTES')}
                className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                  inspectionSubTab === 'PENDENTES'
                    ? 'bg-amber-600 text-white'
                    : 'bg-[#081220] text-slate-300 border border-blue-900/60'
                }`}
              >
                Recomendações Pendentes (
                {sanitaryInspections.filter((i) => i.status === 'PENDENTE_RECOMENDACOES').length})
              </button>
              <button
                type="button"
                onClick={() => setInspectionSubTab('REALIZADAS')}
                className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                  inspectionSubTab === 'REALIZADAS'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-[#081220] text-slate-300 border border-blue-900/60'
                }`}
              >
                Realizadas ({sanitaryInspections.filter((i) => i.status === 'CONCLUIDA').length})
              </button>
              <button
                type="button"
                onClick={() => setInspectionSubTab('TODAS')}
                className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                  inspectionSubTab === 'TODAS'
                    ? 'bg-teal-600 text-white'
                    : 'bg-[#081220] text-slate-300 border border-blue-900/60'
                }`}
              >
                Todas ({sanitaryInspections.length})
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setSanEstablishmentId(
                  currentUser.assignments.assignedEstablishmentId ||
                    unitEstablishments[0]?.establishmentId ||
                    ''
                );
                setSanInspectedAt(new Date().toISOString().slice(0, 16));
                setShowSanitaryModal(true);
              }}
              className="px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Registar Inspeção Sanitária</span>
            </button>
          </div>

          {filteredInspections.length === 0 ? (
            <div className="bg-[#081220] border border-blue-900/50 rounded-xl p-6 text-center text-xs text-slate-400">
              Sem inspeções sanitárias registadas para este filtro.
            </div>
          ) : (
            <div className="space-y-2">
              {filteredInspections.map((insp) => (
                <div
                  key={insp.id}
                  className="bg-[#081220] border border-blue-900/60 rounded-xl p-3.5 space-y-2 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                          insp.status === 'CONCLUIDA'
                            ? 'bg-emerald-950 text-emerald-300 border-emerald-700'
                            : 'bg-amber-950 text-amber-300 border-amber-700'
                        }`}
                      >
                        {insp.status === 'CONCLUIDA' ? 'CONCLUÍDA' : 'RECOMENDAÇÕES PENDENTES'}
                      </span>
                      <span className="font-mono text-teal-300 font-bold">{insp.reportNumber}</span>
                      <strong className="text-white">{insp.unitOrLocation}</strong>
                      <span className="text-[11px] text-slate-400">
                        · {insp.inspectedAt.slice(0, 16).replace('T', ' ')} · {insp.inspectorName}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setDirectorNoteDraft(insp.directorResponseNote || '');
                          setReportInspection(insp);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-teal-700 hover:bg-teal-600 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Printer className="w-3 h-3" />
                        <span>Relatório Diretor</span>
                      </button>
                      {insp.status === 'PENDENTE_RECOMENDACOES' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleConcludeSanitaryInspection(insp)}
                          className="px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                        >
                          Concluir
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {SANITARY_CHECKLIST_ITEMS.map((item) => {
                      const entry = insp.checklist[item.key];
                      return (
                        <span
                          key={item.key}
                          className={`px-2 py-0.5 rounded text-[10px] border ${
                            entry.status === 'CONFORME'
                              ? 'bg-emerald-950/60 text-emerald-300 border-emerald-800/70'
                              : entry.status === 'PARCIAL'
                              ? 'bg-amber-950/60 text-amber-300 border-amber-800/70'
                              : 'bg-rose-950/60 text-rose-300 border-rose-800/70'
                          }`}
                        >
                          {item.label}: {entry.status}
                        </span>
                      );
                    })}
                  </div>
                  <div className="text-[11px] text-slate-300">
                    <strong>Constatações:</strong> {insp.constatacoes} ·{' '}
                    <strong>Recomendações ao Diretor:</strong> {insp.recomendacoesDiretor} ·{' '}
                    <strong>Prazo:</strong>{' '}
                    <span className="font-mono text-amber-300">{insp.prazoCumprimento}</span>
                  </div>
                  {insp.directorResponseNote && (
                    <div className="text-[11px] text-emerald-300">
                      <strong>Despacho Diretor:</strong> {insp.directorResponseNote}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* MODAL: CONCLUIR TRIAGEM ENTRADA 72H */}
      {triageTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitTriage}
            className="bg-[#0b192c] border border-blue-800/80 rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-5 space-y-3"
          >
            <div className="flex items-center justify-between pb-2 border-b border-blue-900/60">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-amber-400" />
                <h3 className="text-sm font-bold text-white">
                  Triagem Clínica de Entrada (Art. 14.º NEP) — {triageTarget.inmateName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setTriageTarget(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <label className="space-y-1">
                <span className="text-[11px] text-slate-400">Tensão Arterial</span>
                <input
                  type="text"
                  value={triTA}
                  onChange={(e) => setTriTA(e.target.value)}
                  className="w-full bg-[#081220] border border-blue-900 rounded-lg px-2.5 py-1.5 text-white"
                  required
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-slate-400">Temperatura (°C)</span>
                <input
                  type="text"
                  value={triTemp}
                  onChange={(e) => setTriTemp(e.target.value)}
                  className="w-full bg-[#081220] border border-blue-900 rounded-lg px-2.5 py-1.5 text-white"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-slate-400">Freq. Cardíaca</span>
                <input
                  type="text"
                  value={triFC}
                  onChange={(e) => setTriFC(e.target.value)}
                  className="w-full bg-[#081220] border border-blue-900 rounded-lg px-2.5 py-1.5 text-white"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-slate-400">SpO2 / Resumo</span>
                <input
                  type="text"
                  value={triSpo2}
                  onChange={(e) => setTriSpo2(e.target.value)}
                  className="w-full bg-[#081220] border border-blue-900 rounded-lg px-2.5 py-1.5 text-white"
                />
              </label>
            </div>

            <div className="bg-[#081220] border border-blue-900/50 rounded-xl p-3 space-y-2 text-xs">
              <label className="flex items-center gap-2 text-white font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={triPossuiLesoes}
                  onChange={(e) => setTriPossuiLesoes(e.target.checked)}
                />
                <span>Lesões ou hematomas visíveis à entrada</span>
              </label>
              {triPossuiLesoes && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={triLesoesDesc}
                    onChange={(e) => setTriLesoesDesc(e.target.value)}
                    placeholder="Descrição das lesões *"
                    className="sm:col-span-3 bg-[#0b192c] border border-blue-900 rounded-lg px-2.5 py-1.5 text-white"
                    required
                  />
                  <input
                    type="text"
                    value={triAutoClinicoRef}
                    onChange={(e) => setTriAutoClinicoRef(e.target.value)}
                    placeholder="Ref. Auto Clínico"
                    className="bg-[#0b192c] border border-blue-900 rounded-lg px-2.5 py-1.5 text-white"
                  />
                  <input
                    type="text"
                    value={triAutoFotoRef}
                    onChange={(e) => setTriAutoFotoRef(e.target.value)}
                    placeholder="Ref. Auto Fotográfico"
                    className="sm:col-span-2 bg-[#0b192c] border border-blue-900 rounded-lg px-2.5 py-1.5 text-white"
                  />
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <input
                type="text"
                value={triCronicas}
                onChange={(e) => setTriCronicas(e.target.value)}
                placeholder="Doenças crónicas (separadas por vírgula)"
                className="bg-[#081220] border border-blue-900 rounded-lg px-2.5 py-1.5 text-white"
              />
              <input
                type="text"
                value={triTransmissiveis}
                onChange={(e) => setTriTransmissiveis(e.target.value)}
                placeholder="Doenças transmissíveis (separadas por vírgula)"
                className="bg-[#081220] border border-blue-900 rounded-lg px-2.5 py-1.5 text-white"
              />
              <input
                type="text"
                value={triGrupoSang}
                onChange={(e) => setTriGrupoSang(e.target.value)}
                placeholder="Grupo sanguíneo (ex.: O+)"
                className="bg-[#081220] border border-blue-900 rounded-lg px-2.5 py-1.5 text-white"
              />
              <select
                value={triOutcome}
                onChange={(e) => setTriOutcome(e.target.value as HealthRecord['triageOutcome'])}
                className="bg-[#081220] border border-blue-900 rounded-lg px-2.5 py-1.5 text-white"
              >
                <option value="APTO_COMUM">Apto Alojamento Comum</option>
                <option value="ISOLAMENTO_SANITARIO">Isolamento Sanitário / Enfermaria</option>
                <option value="ENFERMARIA">Baixa Enfermaria</option>
                <option value="HOSPITAL_EXTERNO">Encaminhar Hospital Externo</option>
              </select>
              <input
                type="text"
                value={triRestricaoCela}
                onChange={(e) => setTriRestricaoCela(e.target.value)}
                placeholder="Restrição operacional de cela (ex.: Piso Térreo)"
                className="bg-[#081220] border border-blue-900 rounded-lg px-2.5 py-1.5 text-white"
              />
              {(!triageTargetInmate || triageTargetInmate.profile.gender === 'F') && (
                <input
                  type="number"
                  min={0}
                  max={10}
                  value={triGestanteMes}
                  onChange={(e) => setTriGestanteMes(e.target.value)}
                  placeholder="Gestação (mês 1–10; >=8 exige Materno-Infantil)"
                  className="bg-[#081220] border border-blue-900 rounded-lg px-2.5 py-1.5 text-white"
                />
              )}
              <input
                type="text"
                value={triAlergias}
                onChange={(e) => setTriAlergias(e.target.value)}
                placeholder="Códigos operacionais alergia"
                className="bg-[#081220] border border-blue-900 rounded-lg px-2.5 py-1.5 text-white"
              />
              <input
                type="text"
                value={triDietas}
                onChange={(e) => setTriDietas(e.target.value)}
                placeholder="Códigos operacionais dieta"
                className="bg-[#081220] border border-blue-900 rounded-lg px-2.5 py-1.5 text-white"
              />
            </div>

            <div className="flex flex-wrap gap-4 text-xs text-slate-200">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={triAlertaContagio}
                  onChange={(e) => setTriAlertaContagio(e.target.checked)}
                />
                <span>Alerta Contágio (exige Enfermaria / Isolamento Sanitário)</span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={triRiscoSuicidio}
                  onChange={(e) => setTriRiscoSuicidio(e.target.checked)}
                />
                <span>Risco Autoagressão</span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={triMobilidade}
                  onChange={(e) => setTriMobilidade(e.target.checked)}
                />
                <span>Mobilidade Reduzida</span>
              </label>
            </div>

            <textarea
              value={triObs}
              onChange={(e) => setTriObs(e.target.value)}
              rows={2}
              placeholder="Observações clínicas reservadas..."
              className="w-full bg-[#081220] border border-blue-900 rounded-lg px-2.5 py-1.5 text-xs text-white"
            />

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setTriageTarget(null)}
                className="px-3.5 py-2 rounded-xl bg-slate-800 text-slate-200 text-xs font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                Concluir Triagem 72h
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: NOVO ATENDIMENTO CLÍNICO + PRESCRIÇÕES */}
      {showConsultModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitConsultation}
            className="bg-[#0b192c] border border-blue-800/80 rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-5 space-y-3"
          >
            <div className="flex items-center justify-between pb-2 border-b border-blue-900/60">
              <div className="flex items-center gap-2">
                <ClipboardPlus className="w-4 h-4 text-rose-400" />
                <h3 className="text-sm font-bold text-white">
                  Registar Atendimento Clínico &amp; Prescrições (Art. 120.º NEP)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowConsultModal(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <InmateSmartFinder
              currentUser={currentUser}
              provinceId={provinceId}
              apiActive={apiActive}
              custodyScope="ACTIVE_IN_UNIT"
              restrictToOperableJurisdiction={true}
              selectedItem={consSelectedIndex}
              onSelect={(it) => void handleSelectConsultInmate(it)}
              placeholder="Selecionar FUR ativa na unidade..."
              maxResults={6}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <select
                value={consTipo}
                onChange={(e) => setConsTipo(e.target.value as TipoAtendimentoClinico)}
                className="bg-[#081220] border border-blue-900 rounded-lg px-2.5 py-2 text-white"
              >
                <option value="CONSULTA_ROTINA">Consulta de Rotina</option>
                <option value="URGENCIA">Urgência Clínica</option>
                <option value="ENFERMARIA">Baixa / Enfermaria</option>
                <option value="ACOMPANHAMENTO_CRONICO">Acompanhamento Crónico</option>
                <option value="ALTA_ENFERMARIA">Alta de Enfermaria</option>
              </select>
              <select
                value={consRegime}
                onChange={(e) =>
                  setConsRegime(e.target.value as 'AMBULATORIO' | 'ENFERMARIA' | 'HOSPITAL_EXTERNO')
                }
                className="bg-[#081220] border border-blue-900 rounded-lg px-2.5 py-2 text-white"
              >
                <option value="AMBULATORIO">Regime Ambulatório</option>
                <option value="ENFERMARIA">Internamento em Enfermaria do EP</option>
                <option value="HOSPITAL_EXTERNO">Encaminhamento Hospital Externo</option>
              </select>
            </div>

            <div className="space-y-2 text-xs">
              <input
                type="text"
                value={consQueixa}
                onChange={(e) => setConsQueixa(e.target.value)}
                placeholder="Queixa principal *"
                className="w-full bg-[#081220] border border-blue-900 rounded-lg px-2.5 py-2 text-white"
                required
              />
              <input
                type="text"
                value={consExame}
                onChange={(e) => setConsExame(e.target.value)}
                placeholder="Exame objetivo / sinais vitais *"
                className="w-full bg-[#081220] border border-blue-900 rounded-lg px-2.5 py-2 text-white"
                required
              />
              <input
                type="text"
                value={consDiagnostico}
                onChange={(e) => setConsDiagnostico(e.target.value)}
                placeholder="Diagnóstico / CID *"
                className="w-full bg-[#081220] border border-blue-900 rounded-lg px-2.5 py-2 text-white"
                required
              />
              <input
                type="text"
                value={consConduta}
                onChange={(e) => setConsConduta(e.target.value)}
                placeholder="Conduta clínica"
                className="w-full bg-[#081220] border border-blue-900 rounded-lg px-2.5 py-2 text-white"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <input
                type="text"
                value={consRestricaoCela}
                onChange={(e) => setConsRestricaoCela(e.target.value)}
                placeholder="Restrição operacional cela (opcional)"
                className="bg-[#081220] border border-blue-900 rounded-lg px-2.5 py-1.5 text-white"
              />
              {(!consInmate || consInmate.profile.gender === 'F') && (
                <input
                  type="number"
                  min={0}
                  max={10}
                  value={consGestanteMes}
                  onChange={(e) => setConsGestanteMes(e.target.value)}
                  placeholder="Gestante mês (1–10)"
                  className="bg-[#081220] border border-blue-900 rounded-lg px-2.5 py-1.5 text-white"
                />
              )}
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={consContagio}
                onChange={(e) => setConsContagio(e.target.checked)}
              />
              <span>Ativar Alerta Contágio (Isolamento Sanitário / Enfermaria)</span>
            </label>

            {/* Prescrições Farmácia EP */}
            <div className="bg-[#081220] border border-blue-900/50 rounded-xl p-3 space-y-2 text-xs">
              <div className="font-bold text-emerald-300">Prescrições (Farmácia do EP)</div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                <input
                  type="text"
                  value={draftMed}
                  onChange={(e) => setDraftMed(e.target.value)}
                  placeholder="Medicamento"
                  className="sm:col-span-2 bg-[#0b192c] border border-blue-900 rounded-lg px-2 py-1 text-white"
                />
                <input
                  type="text"
                  value={draftDos}
                  onChange={(e) => setDraftDos(e.target.value)}
                  placeholder="Dosagem"
                  className="bg-[#0b192c] border border-blue-900 rounded-lg px-2 py-1 text-white"
                />
                <input
                  type="text"
                  value={draftPos}
                  onChange={(e) => setDraftPos(e.target.value)}
                  placeholder="Posologia"
                  className="bg-[#0b192c] border border-blue-900 rounded-lg px-2 py-1 text-white"
                />
                <button
                  type="button"
                  onClick={handleAddPrescriptionDraft}
                  className="bg-emerald-700 hover:bg-emerald-600 text-white font-bold rounded-lg px-2 py-1 cursor-pointer"
                >
                  + Adicionar
                </button>
              </div>
              {consPrescs.length > 0 && (
                <div className="space-y-1">
                  {consPrescs.map((pr, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between bg-[#0b192c] px-2.5 py-1 rounded-lg text-[11px] text-slate-200"
                    >
                      <span>
                        {pr.medicamento} {pr.dosagem} — {pr.posologia} ({pr.duracaoDias}d)
                      </span>
                      <button
                        type="button"
                        onClick={() => setConsPrescs((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-rose-300 hover:text-white cursor-pointer"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowConsultModal(false)}
                className="px-3.5 py-2 rounded-xl bg-slate-800 text-slate-200 text-xs font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                Gravar Atendimento
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: DISPENSA FARMÁCIA DO EP */}
      {dispenseTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitDispense}
            className="bg-[#0b192c] border border-blue-800/80 rounded-2xl w-full max-w-md p-5 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between pb-2 border-b border-blue-900/60">
              <h3 className="text-sm font-bold text-white">
                Farmácia do EP — {dispenseTarget.medicamento} {dispenseTarget.dosagem}
              </h3>
              <button
                type="button"
                onClick={() => setDispenseTarget(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <select
              value={dispEstado}
              onChange={(e) =>
                setDispEstado(e.target.value as 'DISPENSADA_TOTAL' | 'DISPENSADA_PARCIAL' | 'SUSPENSA')
              }
              className="w-full bg-[#081220] border border-blue-900 rounded-lg px-2.5 py-2 text-white"
            >
              <option value="DISPENSADA_TOTAL">Dispensada Totalmente</option>
              <option value="DISPENSADA_PARCIAL">Dispensada Parcialmente</option>
              <option value="SUSPENSA">Suspensa Clinicamente</option>
            </select>
            <input
              type="text"
              value={dispLote}
              onChange={(e) => setDispLote(e.target.value)}
              placeholder="Lote Farmácia EP (opcional)"
              className="w-full bg-[#081220] border border-blue-900 rounded-lg px-2.5 py-2 text-white"
            />
            <input
              type="text"
              value={dispQtd}
              onChange={(e) => setDispQtd(e.target.value)}
              placeholder="Quantidade dispensada (ex.: 15 comprimidos)"
              className="w-full bg-[#081220] border border-blue-900 rounded-lg px-2.5 py-2 text-white"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDispenseTarget(null)}
                className="px-3.5 py-2 rounded-xl bg-slate-800 text-slate-200 font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer disabled:opacity-50"
              >
                Confirmar Farmácia
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: NOVO PEDIDO SAÍDA MÉDICA EXTERNA */}
      {showExitReqModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitExitRequest}
            className="bg-[#0b192c] border border-blue-800/80 rounded-2xl w-full max-w-xl p-5 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between pb-2 border-b border-blue-900/60">
              <div className="flex items-center gap-2">
                <Hospital className="w-4 h-4 text-sky-400" />
                <h3 className="text-sm font-bold text-white">
                  Pedido de Saída Médica Externa → Conduções
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowExitReqModal(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <InmateSmartFinder
              currentUser={currentUser}
              provinceId={provinceId}
              apiActive={apiActive}
              custodyScope="ACTIVE_IN_UNIT"
              restrictToOperableJurisdiction={true}
              selectedItem={exitSelectedIndex}
              onSelect={(it) => setExitSelectedIndex(it)}
              placeholder="Selecionar FUR ativa na unidade..."
              maxResults={6}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <select
                value={exitTipo}
                onChange={(e) => setExitTipo(e.target.value as TipoSolicitacaoSaidaMedica)}
                className="bg-[#081220] border border-blue-900 rounded-lg px-2.5 py-2 text-white"
              >
                <option value="CONSULTA_ESPECIALIZADA">Consulta Especializada</option>
                <option value="INTERNAMENTO_HOSPITALAR">Internamento Hospitalar</option>
              </select>
              <label className="flex items-center gap-2 px-3 py-2 bg-[#081220] border border-blue-900 rounded-lg text-rose-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={exitUrgencia}
                  onChange={(e) => setExitUrgencia(e.target.checked)}
                />
                <span>Urgência Clínica (dispensa 24h)</span>
              </label>
              <input
                type="text"
                value={exitHospital}
                onChange={(e) => setExitHospital(e.target.value)}
                placeholder="Unidade Hospitalar Destino *"
                className="bg-[#081220] border border-blue-900 rounded-lg px-2.5 py-2 text-white"
                required
              />
              <input
                type="text"
                value={exitEspecialidade}
                onChange={(e) => setExitEspecialidade(e.target.value)}
                placeholder="Especialidade médica"
                className="bg-[#081220] border border-blue-900 rounded-lg px-2.5 py-2 text-white"
              />
              <input
                type="text"
                value={exitGuiaRef}
                onChange={(e) => setExitGuiaRef(e.target.value)}
                placeholder="Ref. Guia Médica (auto se vazio)"
                className="bg-[#081220] border border-blue-900 rounded-lg px-2.5 py-2 text-white"
              />
              <label className="space-y-1 text-[11px] text-slate-300">
                <span className="block">Data/Hora Sugerida de Saída</span>
                <input
                  type="datetime-local"
                  value={exitSaidaAt}
                  onChange={(e) => setExitSaidaAt(e.target.value)}
                  aria-label="Data/hora sugerida saída"
                  className="w-full bg-[#081220] border border-blue-900 rounded-lg px-2.5 py-2 text-white"
                />
              </label>
              <label className="space-y-1 text-[11px] text-slate-300">
                <span className="block">Retorno Previsto (opcional)</span>
                <input
                  type="datetime-local"
                  value={exitRetornoAt}
                  onChange={(e) => setExitRetornoAt(e.target.value)}
                  aria-label="Data/hora prevista de retorno"
                  className="w-full bg-[#081220] border border-blue-900 rounded-lg px-2.5 py-2 text-white"
                />
              </label>
            </div>

            <textarea
              value={exitJustificativa}
              onChange={(e) => setExitJustificativa(e.target.value)}
              rows={2}
              placeholder="Justificativa clínica (sigilo preservado face à portaria) *"
              className="w-full bg-[#081220] border border-blue-900 rounded-lg px-2.5 py-2 text-white"
              required
            />

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowExitReqModal(false)}
                className="px-3.5 py-2 rounded-xl bg-slate-800 text-slate-200 font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold cursor-pointer disabled:opacity-50"
              >
                Solicitar Saída Médica
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: CERTIDÃO MÉDICA DE ÓBITO (POSTO MÉDICO -> FLUXO ÓBITO MOVIMENTAÇÃO) */}
      {showDeathModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitDeath}
            className="bg-[#0b192c] border border-rose-800/80 rounded-2xl w-full max-w-xl p-5 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between pb-2 border-b border-rose-900/60">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-rose-400" />
                <h3 className="text-sm font-bold text-white">
                  Certidão Médica de Óbito (Posto Médico → Movimentação)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowDeathModal(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <InmateSmartFinder
              currentUser={currentUser}
              provinceId={provinceId}
              apiActive={apiActive}
              custodyScope="ACTIVE_IN_UNIT"
              restrictToOperableJurisdiction={true}
              selectedItem={deathSelectedIndex}
              onSelect={(it) => setDeathSelectedIndex(it)}
              placeholder="Selecionar FUR..."
              maxResults={6}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <select
                value={deathCause}
                onChange={(e) => setDeathCause(e.target.value as DeathApparentCause)}
                className="bg-[#081220] border border-blue-900 rounded-lg px-2.5 py-2 text-white"
              >
                <option value="MORTE_NATURAL">Morte Natural</option>
                <option value="ACIDENTE">Acidente</option>
                <option value="SUICIDIO">Suicídio</option>
                <option value="AGRESSAO_HOMICIDIO">Agressão / Homicídio</option>
                <option value="INDETERMINADA">Causa Indeterminada</option>
              </select>
              <input
                type="datetime-local"
                value={deathDateTime}
                onChange={(e) => setDeathDateTime(e.target.value)}
                className="bg-[#081220] border border-blue-900 rounded-lg px-2.5 py-2 text-white"
                required
              />
              <select
                value={deathLocationType}
                onChange={(e) =>
                  setDeathLocationType(
                    e.target.value as 'ESTABELECIMENTO_PRISIONAL' | 'HOSPITAL_EXTERNO'
                  )
                }
                className="bg-[#081220] border border-blue-900 rounded-lg px-2.5 py-2 text-white"
              >
                <option value="ESTABELECIMENTO_PRISIONAL">Estabelecimento Prisional</option>
                <option value="HOSPITAL_EXTERNO">Hospital Externo</option>
              </select>
              <input
                type="text"
                value={deathLocationDetail}
                onChange={(e) => setDeathLocationDetail(e.target.value)}
                placeholder="Local detalhado *"
                className="bg-[#081220] border border-blue-900 rounded-lg px-2.5 py-2 text-white"
                required
              />
              <input
                type="text"
                value={deathCertNumber}
                onChange={(e) => setDeathCertNumber(e.target.value)}
                placeholder="N.º Certificado de Óbito *"
                className="bg-[#081220] border border-blue-900 rounded-lg px-2.5 py-2 text-white"
                required
              />
              <input
                type="text"
                value={deathDoctorName}
                onChange={(e) => setDeathDoctorName(e.target.value)}
                placeholder="Médico atestante *"
                className="bg-[#081220] border border-blue-900 rounded-lg px-2.5 py-2 text-white"
                required
              />
              <input
                type="text"
                value={deathDoctorOrder}
                onChange={(e) => setDeathDoctorOrder(e.target.value)}
                placeholder="N.º Ordem dos Médicos *"
                className="bg-[#081220] border border-blue-900 rounded-lg px-2.5 py-2 text-white"
                required
              />
              <input
                type="text"
                value={deathHealthUnit}
                onChange={(e) => setDeathHealthUnit(e.target.value)}
                placeholder="Unidade de Saúde *"
                className="bg-[#081220] border border-blue-900 rounded-lg px-2.5 py-2 text-white"
                required
              />
              <input
                type="text"
                value={deathAutopsyRef}
                onChange={(e) => setDeathAutopsyRef(e.target.value)}
                placeholder="Guia Medicina Legal / Autópsia (se aplicável)"
                className="bg-[#081220] border border-blue-900 rounded-lg px-2.5 py-2 text-white"
              />
            </div>

            {deathLocationType === 'HOSPITAL_EXTERNO' && deathCause === 'MORTE_NATURAL' && (
              <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={deathProlongedHosp}
                  onChange={(e) => setDeathProlongedHosp(e.target.checked)}
                />
                <span>Internamento hospitalar prolongado confirmado (dispensa autópsia)</span>
              </label>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowDeathModal(false)}
                className="px-3.5 py-2 rounded-xl bg-slate-800 text-slate-200 font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold cursor-pointer disabled:opacity-50"
              >
                Emitir Certidão → Fluxo Óbito
              </button>
            </div>
          </form>
        </div>
      )}
      {/* MODAL: APTIDÃO FÍSICA E MENTAL PARA O TRABALHO PRISIONAL (ART. 57.º/1/C & ART. 60.º) */}
      {showWorkFitnessModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitWorkFitness}
            className="bg-[#0b192c] border border-emerald-800/80 rounded-2xl w-full max-w-xl max-h-[90vh] overflow-y-auto p-5 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between pb-2 border-b border-emerald-900/60">
              <div className="flex items-center gap-2">
                <Briefcase className="w-4 h-4 text-emerald-400" />
                <h3 className="text-sm font-bold text-white">
                  Aptidão Física e Mental para Trabalho Prisional (Art. 57.º/60.º Lei 8/08)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowWorkFitnessModal(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <InmateSmartFinder
              currentUser={currentUser}
              provinceId={provinceId}
              apiActive={apiActive}
              custodyScope="ACTIVE_IN_UNIT"
              restrictToOperableJurisdiction={true}
              selectedItem={wfTargetIndex}
              onSelect={async (it) => {
                setWfTargetIndex(it);
                let inm = pnapStore.getInmates().find((i) => i.inmateId === it.inmateId) || null;
                if (!inm && apiActive) {
                  try {
                    const res = await fetchInmateByIdViaApi(it.inmateId);
                    inm = res.inmate;
                  } catch {
                    inm = null;
                  }
                }
                setWfTargetGender(inm?.profile.gender);
              }}
              placeholder="Selecionar FUR ativa na unidade..."
              maxResults={6}
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <label className="space-y-1">
                <span className="text-[11px] text-slate-400">Data Avaliação *</span>
                <input
                  type="date"
                  value={wfEvaluatedAt}
                  onChange={(e) => setWfEvaluatedAt(e.target.value)}
                  className="w-full bg-[#081220] border border-blue-900 rounded-lg px-2.5 py-2 text-white"
                  required
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-slate-400">Próxima Revisão (Médico) *</span>
                <input
                  type="date"
                  value={wfNextReviewAt}
                  onChange={(e) => setWfNextReviewAt(e.target.value)}
                  className="w-full bg-[#081220] border border-blue-900 rounded-lg px-2.5 py-2 text-white"
                  required
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-slate-400">Conclusão Médica *</span>
                <select
                  value={wfConclusion}
                  onChange={(e) => setWfConclusion(e.target.value as WorkFitnessConclusion)}
                  className="w-full bg-[#081220] border border-blue-900 rounded-lg px-2.5 py-2 text-white"
                >
                  <option value="APTO">Apto</option>
                  <option value="APTO_COM_RESTRICOES">Apto com Restrições Funcionais</option>
                  <option value="INAPTO_TEMPORARIO">Inapto Temporário</option>
                </select>
              </label>
            </div>

            {wfTargetGender !== 'M' && (
              <label className="flex items-center gap-2 text-fuchsia-200 bg-fuchsia-950/30 border border-fuchsia-800/50 rounded-lg px-3 py-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={wfPregnancyProt}
                  onChange={(e) => setWfPregnancyProt(e.target.checked)}
                />
                <span>
                  Proteção Legal Gravidez / Puerpério (Art. 60.º n.º 1-3 · sigilo preservado face a Reabilitação)
                </span>
              </label>
            )}

            <label className="block space-y-1">
              <span className="text-[11px] text-slate-300">
                Restrições Funcionais (Partilhado com Reabilitação — apenas limitação laboral, sem diagnósticos/gravidez)
              </span>
              <input
                type="text"
                value={wfRestrictions}
                onChange={(e) => setWfRestrictions(e.target.value)}
                placeholder="Ex: Apenas tarefa ligeira sentada; evitar esforço físico ou exposição solar"
                className="w-full bg-[#081220] border border-blue-900 rounded-lg px-2.5 py-2 text-white"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] text-slate-400">
                Justificação Clínica Reservada (Fica apenas no Prontuário Clínico)
              </span>
              <textarea
                value={wfJustification}
                onChange={(e) => setWfJustification(e.target.value)}
                rows={2}
                placeholder="Notas clínicas reservadas ao sigilo médico..."
                className="w-full bg-[#081220] border border-blue-900 rounded-lg px-2.5 py-2 text-white"
              />
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowWorkFitnessModal(false)}
                className="px-3.5 py-2 rounded-xl bg-slate-800 text-slate-200 font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer disabled:opacity-50"
              >
                Gravar Aptidão Laboral
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: ACOMPANHAMENTO CLÍNICO PRIORITÁRIO */}
      {showPriorityModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitPriorityFollowUp}
            className="bg-[#0b192c] border border-fuchsia-800/80 rounded-2xl w-full max-w-xl max-h-[90vh] overflow-y-auto p-5 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between pb-2 border-b border-fuchsia-900/60">
              <div className="flex items-center gap-2">
                <HeartHandshake className="w-4 h-4 text-fuchsia-400" />
                <h3 className="text-sm font-bold text-white">
                  {pfEditing ? 'Atualizar Acompanhamento Prioritário' : 'Novo Acompanhamento Clínico Prioritário'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowPriorityModal(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!pfEditing && (
              <InmateSmartFinder
                currentUser={currentUser}
                provinceId={provinceId}
                apiActive={apiActive}
                custodyScope="ACTIVE_IN_UNIT"
                restrictToOperableJurisdiction={true}
                selectedItem={pfSelectedIndex}
                onSelect={async (it) => {
                  setPfSelectedIndex(it);
                  let inm = pnapStore.getInmates().find((i) => i.inmateId === it.inmateId) || null;
                  if (!inm && apiActive) {
                    try {
                      const res = await fetchInmateByIdViaApi(it.inmateId);
                      inm = res.inmate;
                    } catch {
                      inm = null;
                    }
                  }
                  setPfTargetGender(inm?.profile.gender);
                }}
                placeholder="Selecionar FUR ativa na unidade..."
                maxResults={6}
              />
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="space-y-1">
                <span className="text-[11px] text-slate-400">Grupo Vulnerável *</span>
                <select
                  value={pfCategory}
                  onChange={(e) => setPfCategory(e.target.value as PriorityFollowUpCategory)}
                  className="w-full bg-[#081220] border border-blue-900 rounded-lg px-2.5 py-2 text-white"
                >
                  {(Object.keys(PRIORITY_FOLLOWUP_CATEGORY_LABELS) as PriorityFollowUpCategory[]).map(
                    (cat) => (
                      <option key={cat} value={cat}>
                        {PRIORITY_FOLLOWUP_CATEGORY_LABELS[cat]}
                      </option>
                    )
                  )}
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-slate-400">Prioridade *</span>
                <select
                  value={pfPriority}
                  onChange={(e) => setPfPriority(e.target.value as PriorityFollowUpLevel)}
                  className="w-full bg-[#081220] border border-blue-900 rounded-lg px-2.5 py-2 text-white"
                >
                  <option value="MEDIA">Média</option>
                  <option value="ALTA">Alta</option>
                  <option value="CRITICA">Crítica</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-slate-400">Próxima Avaliação (Médico) *</span>
                <input
                  type="date"
                  value={pfNextEvalAt}
                  onChange={(e) => setPfNextEvalAt(e.target.value)}
                  className="w-full bg-[#081220] border border-blue-900 rounded-lg px-2.5 py-2 text-white"
                  required
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-slate-400">Estado *</span>
                <select
                  value={pfStatus}
                  onChange={(e) => setPfStatus(e.target.value as PriorityFollowUpStatus)}
                  className="w-full bg-[#081220] border border-blue-900 rounded-lg px-2.5 py-2 text-white"
                >
                  <option value="ATIVO">Ativo</option>
                  <option value="SUSPENSO">Suspenso</option>
                  <option value="ENCERRADO">Encerrado</option>
                </select>
              </label>
            </div>

            {pfCategory === 'PSIQUIATRICO' && (
              <div className="bg-amber-950/40 border border-amber-700/60 rounded-lg px-3 py-2 text-[11px] text-amber-200">
                Dec. Exec. n.º 225/19: registo de acompanhamento psiquiátrico clínico (não equivale a internamento hospitalar externo).
              </div>
            )}

            <input
              type="text"
              value={pfReferral}
              onChange={(e) => setPfReferral(e.target.value)}
              placeholder="Encaminhamento clínico / especialidade (opcional)"
              className="w-full bg-[#081220] border border-blue-900 rounded-lg px-2.5 py-2 text-white"
            />
            <textarea
              value={pfNotes}
              onChange={(e) => setPfNotes(e.target.value)}
              rows={2}
              placeholder="Notas clínicas reservadas (sigilo exclusivo HEALTH_SPECIALIST)"
              className="w-full bg-[#081220] border border-blue-900 rounded-lg px-2.5 py-2 text-white"
            />

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowPriorityModal(false)}
                className="px-3.5 py-2 rounded-xl bg-slate-800 text-slate-200 font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-xl bg-fuchsia-600 hover:bg-fuchsia-500 text-white font-bold cursor-pointer disabled:opacity-50"
              >
                Gravar Acompanhamento
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: REGISTAR INSPEÇÃO SANITÁRIA (ART. 57.º/2 LEI 8/08) */}
      {showSanitaryModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitSanitaryInspection}
            className="bg-[#0b192c] border border-teal-800/80 rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-5 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between pb-2 border-b border-teal-900/60">
              <div className="flex items-center gap-2">
                <ClipboardCheck className="w-4 h-4 text-teal-400" />
                <h3 className="text-sm font-bold text-white">
                  Inspeção Sanitária do Estabelecimento (Art. 57.º n.º 2 Lei 8/08)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowSanitaryModal(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {unitEstablishments.length > 0 && !currentUser.assignments.assignedEstablishmentId && (
                <label className="space-y-1">
                  <span className="text-[11px] text-slate-400">Estabelecimento *</span>
                  <select
                    value={sanEstablishmentId}
                    onChange={(e) => setSanEstablishmentId(e.target.value)}
                    className="w-full bg-[#081220] border border-blue-900 rounded-lg px-2.5 py-2 text-white"
                  >
                    {unitEstablishments.map((est) => (
                      <option key={est.establishmentId} value={est.establishmentId}>
                        {est.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label className="space-y-1">
                <span className="text-[11px] text-slate-400">Data / Hora Inspeção *</span>
                <input
                  type="datetime-local"
                  value={sanInspectedAt}
                  onChange={(e) => setSanInspectedAt(e.target.value)}
                  className="w-full bg-[#081220] border border-blue-900 rounded-lg px-2.5 py-2 text-white"
                  required
                />
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="text-[11px] text-slate-400">Unidade / Local Inspecionado *</span>
                <input
                  type="text"
                  value={sanLocation}
                  onChange={(e) => setSanLocation(e.target.value)}
                  placeholder="Ex: Cozinha Geral, Pavilhão B e Instalações Sanitárias"
                  className="w-full bg-[#081220] border border-blue-900 rounded-lg px-2.5 py-2 text-white"
                  required
                />
              </label>
            </div>

            <div className="bg-[#081220] border border-blue-900/50 rounded-xl p-3 space-y-2">
              <div className="font-bold text-teal-300">Checklist Legal Obrigatório (Art. 57.º n.º 2)</div>
              {SANITARY_CHECKLIST_ITEMS.map((item) => {
                const entry = sanChecklist[item.key];
                return (
                  <div
                    key={item.key}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-[#0b192c] p-2 rounded-lg"
                  >
                    <div className="sm:col-span-5">
                      <div className="font-semibold text-white">{item.label}</div>
                      <div className="text-[10px] text-slate-400">{item.legalRef}</div>
                    </div>
                    <select
                      value={entry.status}
                      onChange={(e) =>
                        setSanChecklist((prev) => ({
                          ...prev,
                          [item.key]: {
                            ...prev[item.key],
                            status: e.target.value as SanitaryInspectionChecklistItemStatus
                          }
                        }))
                      }
                      className="sm:col-span-3 bg-[#081220] border border-blue-900 rounded-lg px-2 py-1.5 text-white"
                    >
                      <option value="CONFORME">Conforme</option>
                      <option value="PARCIAL">Parcial</option>
                      <option value="NAO_CONFORME">Não Conforme</option>
                    </select>
                    <input
                      type="text"
                      value={entry.notes || ''}
                      onChange={(e) =>
                        setSanChecklist((prev) => ({
                          ...prev,
                          [item.key]: { ...prev[item.key], notes: e.target.value }
                        }))
                      }
                      placeholder="Observação do item (opcional)"
                      className="sm:col-span-4 bg-[#081220] border border-blue-900 rounded-lg px-2 py-1.5 text-white"
                    />
                  </div>
                );
              })}
            </div>

            <textarea
              value={sanConstatacoes}
              onChange={(e) => setSanConstatacoes(e.target.value)}
              rows={2}
              placeholder="Constatações sanitárias *"
              className="w-full bg-[#081220] border border-blue-900 rounded-lg px-2.5 py-2 text-white"
              required
            />
            <textarea
              value={sanRecomendacoes}
              onChange={(e) => setSanRecomendacoes(e.target.value)}
              rows={2}
              placeholder="Recomendações formais dirigidas ao Diretor do Estabelecimento Prisional *"
              className="w-full bg-[#081220] border border-blue-900 rounded-lg px-2.5 py-2 text-white"
              required
            />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <textarea
                value={sanMedidas}
                onChange={(e) => setSanMedidas(e.target.value)}
                rows={2}
                placeholder="Medidas corretivas propostas *"
                className="sm:col-span-2 bg-[#081220] border border-blue-900 rounded-lg px-2.5 py-2 text-white"
                required
              />
              <label className="space-y-1">
                <span className="text-[11px] text-slate-400">Prazo de Cumprimento *</span>
                <input
                  type="date"
                  value={sanPrazo}
                  onChange={(e) => setSanPrazo(e.target.value)}
                  className="w-full bg-[#081220] border border-blue-900 rounded-lg px-2.5 py-2 text-white"
                  required
                />
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowSanitaryModal(false)}
                className="px-3.5 py-2 rounded-xl bg-slate-800 text-slate-200 font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-bold cursor-pointer disabled:opacity-50"
              >
                Emitir Relatório Sanitário
              </button>
            </div>
          </form>
        </div>
      )}

      {reportInspection && (
        <SanitaryInspectionReportModal
          inspection={reportInspection}
          canDirectorRespond={false}
          directorNoteDraft={directorNoteDraft}
          onChangeDirectorNote={setDirectorNoteDraft}
          onSubmitDirectorNote={() => void handleSubmitDirectorInspectionResponse(reportInspection)}
          busy={busy}
          onClose={() => setReportInspection(null)}
        />
      )}
    </div>
  );
};

interface SanitaryInspectionReportModalProps {
  inspection: SanitaryInspectionRecord;
  canDirectorRespond: boolean;
  directorNoteDraft: string;
  onChangeDirectorNote: (val: string) => void;
  onSubmitDirectorNote: () => void;
  busy: boolean;
  onClose: () => void;
}

const SanitaryInspectionReportModal: React.FC<SanitaryInspectionReportModalProps> = ({
  inspection,
  canDirectorRespond,
  directorNoteDraft,
  onChangeDirectorNote,
  onSubmitDirectorNote,
  busy,
  onClose
}) => (
  <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4 print:static print:bg-white print:p-0">
    <div className="bg-white text-slate-900 rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 space-y-4 shadow-2xl print:max-h-none print:shadow-none print:rounded-none print:w-full">
      <div className="flex items-start justify-between border-b border-slate-300 pb-3">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
            República de Angola · Serviço Penitenciário · Inspeção Sanitária (Art. 57.º n.º 2 Lei 8/08)
          </div>
          <h3 className="text-base font-bold text-slate-900 mt-1">
            Relatório Sanitário {inspection.reportNumber}
          </h3>
          <div className="text-xs text-slate-700 mt-0.5">
            Destinatário: <strong>Exmo. Senhor Diretor do Estabelecimento Prisional ({inspection.establishmentName})</strong>
          </div>
        </div>
        <div className="flex items-center gap-2 print:hidden">
          <button
            type="button"
            onClick={() => window.print()}
            className="px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Imprimir</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 text-xs bg-slate-100 p-3 rounded-xl">
        <div>
          <span className="text-slate-500">Unidade / Local:</span>{' '}
          <strong>{inspection.unitOrLocation}</strong>
        </div>
        <div>
          <span className="text-slate-500">Data Inspeção:</span>{' '}
          <strong>{inspection.inspectedAt.slice(0, 16).replace('T', ' ')}</strong>
        </div>
        <div>
          <span className="text-slate-500">Inspetor Clínico:</span>{' '}
          <strong>{inspection.inspectorName}</strong>
        </div>
        <div>
          <span className="text-slate-500">Prazo Cumprimento:</span>{' '}
          <strong>{inspection.prazoCumprimento}</strong>
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="text-xs font-bold uppercase text-slate-700">Verificação Sanitária</div>
        <table className="w-full text-xs border border-slate-300">
          <thead className="bg-slate-100">
            <tr>
              <th className="text-left p-2 border-b border-slate-300">Item Legal</th>
              <th className="text-left p-2 border-b border-slate-300">Estado</th>
              <th className="text-left p-2 border-b border-slate-300">Observações</th>
            </tr>
          </thead>
          <tbody>
            {SANITARY_CHECKLIST_ITEMS.map((item) => {
              const entry = inspection.checklist[item.key];
              return (
                <tr key={item.key} className="border-b border-slate-200">
                  <td className="p-2 font-semibold">{item.label}</td>
                  <td className="p-2">{entry.status}</td>
                  <td className="p-2 text-slate-600">{entry.notes || '—'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="space-y-2 text-xs">
        <div>
          <div className="font-bold text-slate-800">Constatações</div>
          <p className="text-slate-700 whitespace-pre-wrap">{inspection.constatacoes}</p>
        </div>
        <div>
          <div className="font-bold text-slate-800">Recomendações ao Diretor do EP</div>
          <p className="text-slate-700 whitespace-pre-wrap">{inspection.recomendacoesDiretor}</p>
        </div>
        <div>
          <div className="font-bold text-slate-800">Medidas Corretivas</div>
          <p className="text-slate-700 whitespace-pre-wrap">{inspection.medidasCorretivas}</p>
        </div>
        {inspection.directorResponseNote && (
          <div className="bg-emerald-50 border border-emerald-300 rounded-lg p-2.5">
            <div className="font-bold text-emerald-900">
              Despacho / Resposta da Direção ({inspection.directorRespondedByName || 'Diretor EP'})
            </div>
            <p className="text-emerald-900 mt-0.5">{inspection.directorResponseNote}</p>
          </div>
        )}
      </div>

      {canDirectorRespond && (
        <div className="border-t border-slate-300 pt-3 space-y-2 print:hidden">
          <div className="text-xs font-bold text-slate-800">
            Registar Despacho do Diretor do Estabelecimento
          </div>
          <textarea
            value={directorNoteDraft}
            onChange={(e) => onChangeDirectorNote(e.target.value)}
            rows={2}
            placeholder="Despacho e providências determinadas..."
            className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900"
          />
          <div className="flex justify-end">
            <button
              type="button"
              disabled={busy}
              onClick={onSubmitDirectorNote}
              className="px-4 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              Gravar Despacho do Diretor
            </button>
          </div>
        </div>
      )}
    </div>
  </div>
);
