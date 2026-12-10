import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Ambulance,
  CheckCircle2,
  ClipboardPlus,
  ExternalLink,
  FileWarning,
  Hospital,
  Pill,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Stethoscope,
  X
} from 'lucide-react';
import type {
  AtendimentoClinico,
  DeathApparentCause,
  HealthOperationalCounters,
  HealthRecord,
  Inmate,
  IsolationHealthTask,
  NationalInmateIndexItem,
  PnapUser,
  Prescricao,
  ProvinceId,
  ReleaseRecord,
  SolicitacaoSaidaMedica,
  TipoAtendimentoClinico,
  TipoSolicitacaoSaidaMedica,
  TriagemEntradaSaude
} from '../../types/pnap';
import { pnapStore } from '../../services/pnapStore';
import {
  ApiClientError,
  completeHealthTriage72hViaApi,
  createHealthConsultationViaApi,
  createMedicalExitRequestViaApi,
  dispensePrescriptionViaApi,
  fetchHealthOperationalCountersViaApi,
  fetchHealthWorkspaceViaApi,
  fetchInmateByIdViaApi,
  recordIsolationHealthTaskViaApi,
  registerHealthDeathCertificateViaApi
} from '../../services/apiClient';
import {
  FARMACIA_ESTADO_LABELS,
  SAIDA_MEDICA_ESTADO_LABELS,
  TIPO_ATENDIMENTO_LABELS,
  computeHealthOperationalCounters,
  computeTriagemSlaHoursLeft,
  isClinicalHealthRole
} from '../../utils/healthWorkflow';
import { InmateSmartFinder } from '../shared/InmateSmartFinder';

type HealthTab = 'TRIAGEM_72H' | 'ISOLAMENTO_DIARIO' | 'CONSULTAS_FARMACIA' | 'ENCAMINHAMENTO_EXTERNO';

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
  const [, setStoreTick] = useState(0);
  const [activeTab, setActiveTab] = useState<HealthTab>('TRIAGEM_72H');
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [searchTerm, setSearchTerm] = useState('');

  // Contadores estritamente operacionais (usado por não-clínicos e pelo resumo clínico)
  const [liveCounters, setLiveCounters] = useState<HealthOperationalCounters | null>(null);
  const [pendingDeaths, setPendingDeaths] = useState<ReleaseRecord[]>([]);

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

  useEffect(() => {
    return pnapStore.subscribe(() => setStoreTick((t) => t + 1));
  }, []);

  const loadData = useCallback(async () => {
    if (!apiActive) {
      if (isClinician) {
        setPendingDeaths(pnapStore.getPendingHealthDeaths(currentUser, provinceId));
      }
      return;
    }
    setLoading(true);
    try {
      if (!isClinician) {
        const res = await fetchHealthOperationalCountersViaApi(provinceId);
        setLiveCounters(res.counters);
      } else {
        const res = await fetchHealthWorkspaceViaApi(provinceId);
        pnapStore.syncLiveHealthWorkspace(res);
        setLiveCounters(res.counters);
        setPendingDeaths(res.pendingDeaths || []);
      }
    } catch {
      // fallback transparente para cache local
    } finally {
      setLoading(false);
    }
  }, [apiActive, isClinician, provinceId, currentUser]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Dados locais/sincronizados — estritamente vazios para perfis não-clínicos
  const triagens72h = useMemo(
    () => (isClinician ? pnapStore.getHealthTriages(currentUser, provinceId) : []),
    [isClinician, currentUser, provinceId]
  );
  const isolationTasks = useMemo(
    () => (isClinician ? pnapStore.getIsolationHealthTasks(currentUser) : []),
    [isClinician, currentUser]
  );
  const atendimentos = useMemo(
    () => (isClinician ? pnapStore.getHealthConsultations(currentUser, provinceId) : []),
    [isClinician, currentUser, provinceId]
  );
  const prescricoes = useMemo(
    () => (isClinician ? pnapStore.getHealthPrescriptions(currentUser, provinceId) : []),
    [isClinician, currentUser, provinceId]
  );
  const saidasMedicas = useMemo(
    () => (isClinician ? pnapStore.getHealthExitRequests(currentUser, provinceId) : []),
    [isClinician, currentUser, provinceId]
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

  // Contagem específica do KPI "Em Enfermaria / Hospital"
  const inCareCount = useMemo(() => {
    if (!isClinician) return counters.internadosHospitalExterno;
    const ids = new Set<string>();
    atendimentos
      .filter((a) => a.regimeInternamento === 'ENFERMARIA' || a.regimeInternamento === 'HOSPITAL_EXTERNO')
      .forEach((a) => ids.add(a.furId));
    saidasMedicas
      .filter((s) => s.estado === 'INTERNADO_HOSPITAL')
      .forEach((s) => ids.add(s.furId));
    pnapStore
      .getInmates()
      .filter(
        (i) =>
          i.provinceId === provinceId &&
          (i.healthAlerts?.hospitalExternoAtivo || i.custodyState === 'HOSPITALIZADO_EXTERNO')
      )
      .forEach((i) => ids.add(i.inmateId));
    return Math.max(counters.internadosHospitalExterno, ids.size);
  }, [isClinician, counters.internadosHospitalExterno, atendimentos, saidasMedicas, provinceId]);

  const visitasHojeCount = useMemo(() => {
    if (!isClinician) return counters.visitasIsolamentoPendentes;
    return isolationTasks.filter((t) => t.status === 'PENDENTE' && t.dataPrevista <= todayIso).length;
  }, [isClinician, counters.visitasIsolamentoPendentes, isolationTasks, todayIso]);

  // =========================================================================
  // VISTA ESTRITA PARA PERFIS NÃO-CLÍNICOS (APENAS 4 CONTADORES OPERACIONAIS)
  // =========================================================================
  if (!isClinician) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-[#081220] border border-blue-900/60 rounded-xl p-3.5">
            <div className="text-[11px] text-slate-400">Triagens 72h Pendentes</div>
            <div className="text-2xl font-bold text-amber-300 mt-1 tabular-nums">
              {counters.triagens72hPendentes}
            </div>
          </div>
          <div className="bg-[#081220] border border-blue-900/60 rounded-xl p-3.5">
            <div className="text-[11px] text-slate-400">Visitas Isolamento Pendentes</div>
            <div className="text-2xl font-bold text-rose-300 mt-1 tabular-nums">
              {counters.visitasIsolamentoPendentes}
            </div>
          </div>
          <div className="bg-[#081220] border border-blue-900/60 rounded-xl p-3.5">
            <div className="text-[11px] text-slate-400">Internados Hospital Externo</div>
            <div className="text-2xl font-bold text-sky-300 mt-1 tabular-nums">
              {counters.internadosHospitalExterno}
            </div>
          </div>
          <div className="bg-[#081220] border border-blue-900/60 rounded-xl p-3.5">
            <div className="text-[11px] text-slate-400">Alertas Isolamento Sanitário</div>
            <div className="text-2xl font-bold text-orange-300 mt-1 tabular-nums">
              {counters.alertasIsolamentoSanitario}
            </div>
          </div>
        </div>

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

  const filteredTriages = triagens72h.filter((t) => matchesSearch(t.furId, t.matricula, t.inmateName));
  const filteredTasks = isolationTasks.filter((t) => matchesSearch(t.furId, t.matricula, t.inmateName));
  const filteredAtendimentos = atendimentos.filter((a) => matchesSearch(a.furId, a.matricula, a.inmateName));
  const filteredPrescricoes = prescricoes.filter((p) => matchesSearch(p.furId, p.matricula, p.inmateName));
  const filteredSaidas = saidasMedicas.filter((s) => matchesSearch(s.furId, s.matricula, s.inmateName));

  return (
    <div className="space-y-4">
      {/* KPIs do HEALTH_SPECIALIST */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-[#081220] border border-blue-900/60 rounded-xl p-3.5">
          <div className="text-[11px] text-slate-400">Triagens 72h Pendentes</div>
          <div className="text-2xl font-bold text-amber-300 mt-1 tabular-nums">
            {counters.triagens72hPendentes}
          </div>
        </div>
        <div className="bg-[#081220] border border-blue-900/60 rounded-xl p-3.5">
          <div className="text-[11px] text-slate-400">Visitas Isolamento Hoje</div>
          <div className="text-2xl font-bold text-rose-300 mt-1 tabular-nums">
            {visitasHojeCount}
          </div>
        </div>
        <div className="bg-[#081220] border border-blue-900/60 rounded-xl p-3.5">
          <div className="text-[11px] text-slate-400">Em Enfermaria / Hospital</div>
          <div className="text-2xl font-bold text-sky-300 mt-1 tabular-nums">{inCareCount}</div>
        </div>
        <div className="bg-[#081220] border border-blue-900/60 rounded-xl p-3.5">
          <div className="text-[11px] text-slate-400">Pedidos Saída Médica</div>
          <div className="text-2xl font-bold text-emerald-300 mt-1 tabular-nums">
            {saidasMedicas.filter((s) => s.estado !== 'CONCLUIDA' && s.estado !== 'CANCELADA').length}
          </div>
        </div>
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
              label: `Triagem Entrada (72h) (${triagens72h.filter((t) => t.status !== 'CONCLUIDA').length})`
            },
            {
              id: 'ISOLAMENTO_DIARIO',
              label: `Isolamento Disciplinar (Diário) (${isolationTasks.filter((t) => t.status === 'PENDENTE').length})`
            },
            {
              id: 'CONSULTAS_FARMACIA',
              label: `Consultas & Medicação (${atendimentos.length})`
            },
            {
              id: 'ENCAMINHAMENTO_EXTERNO',
              label: `Encaminhamento Externo (${saidasMedicas.length})`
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
              <input
                type="datetime-local"
                value={exitSaidaAt}
                onChange={(e) => setExitSaidaAt(e.target.value)}
                aria-label="Data/hora sugerida saída"
                className="bg-[#081220] border border-blue-900 rounded-lg px-2.5 py-2 text-white"
              />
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
    </div>
  );
};
