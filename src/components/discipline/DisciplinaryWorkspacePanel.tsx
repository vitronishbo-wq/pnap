import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  FileText,
  Gavel,
  HeartPulse,
  Lock,
  Plus,
  Search,
  ShieldAlert,
  X
} from 'lucide-react';
import type {
  DisciplinaryDocumentRef,
  DisciplinaryReclusoHearing,
  DisciplinarySanctionType,
  DisciplinarySeverity,
  EstablishmentProfile,
  Inmate,
  IsolationHealthTask,
  NationalInmateIndexItem,
  PnapUser,
  ProvinceId
} from '../../types/pnap';
import { pnapStore } from '../../services/pnapStore';
import {
  appealDisciplinaryCaseViaApi,
  completeDisciplinaryExecutionViaApi,
  createDisciplinaryCaseViaApi,
  decideDisciplinaryCaseViaApi,
  fetchDisciplinaryCasesViaApi,
  fetchInmateByIdViaApi,
  fetchIsolationHealthTasksViaApi,
  fetchProvinceEstablishmentsViaApi,
  fetchProvinceInmatesViaApi,
  instructDisciplinaryCaseViaApi,
  startDisciplinaryExecutionViaApi
} from '../../services/apiClient';
import {
  DISCIPLINARY_SANCTION_LABELS,
  DISCIPLINARY_SEVERITY_LABELS,
  DISCIPLINARY_STATE_LABELS,
  canStartSanctionExecution,
  evaluateDefenseReadiness,
  getAllowedSanctionsForSeverity,
  listAvailableDisciplinaryCells
} from '../../utils/disciplinaryWorkflow';
import { InmateSmartFinder } from '../shared/InmateSmartFinder';

type DisciplinaryTab = 'INSTRUCAO' | 'DECISAO' | 'EXECUCAO' | 'HISTORICO';
type DetailSubTab = 'TRAMITACAO' | 'EXECUCAO_SAUDE' | 'HISTORICO_DOCS';

interface DisciplinaryWorkspacePanelProps {
  provinceId: ProvinceId;
  currentUser: PnapUser;
  apiActive?: boolean;
  initialCaseId?: string;
  onOpenConsultar: () => void;
  onOpenInmateDossierTab?: (
    inmateId: string,
    tab: 'profile' | 'legal' | 'health' | 'rehabilitation' | 'disciplinary'
  ) => void;
}

export const DisciplinaryWorkspacePanel: React.FC<DisciplinaryWorkspacePanelProps> = ({
  provinceId,
  currentUser,
  apiActive = false,
  initialCaseId,
  onOpenConsultar,
  onOpenInmateDossierTab
}) => {
  const [, setStoreTick] = useState(0);
  const [activeTab, setActiveTab] = useState<DisciplinaryTab>('INSTRUCAO');
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(initialCaseId || null);
  const [detailSubTab, setDetailSubTab] = useState<DetailSubTab>('TRAMITACAO');

  // Novo Auto Modal
  const [showNewModal, setShowNewModal] = useState(false);
  const [newInmateItem, setNewInmateItem] = useState<NationalInmateIndexItem | null>(null);
  const [newGravidade, setNewGravidade] = useState<DisciplinarySeverity>('LEVE');
  const [newDataFatos, setNewDataFatos] = useState(() => new Date().toISOString().slice(0, 16));
  const [newLocalFatos, setNewLocalFatos] = useState('');
  const [newDescricao, setNewDescricao] = useState('');
  const [newWitnessNome, setNewWitnessNome] = useState('');
  const [newWitnessVinculo, setNewWitnessVinculo] = useState<'AGENTE' | 'RECLUSO' | 'TERCEIRO'>('AGENTE');
  const [newWitnessDecl, setNewWitnessDecl] = useState('');
  const [newMeioApreendido, setNewMeioApreendido] = useState('');
  const [newSummaryAdmoestacao, setNewSummaryAdmoestacao] = useState(false);
  const [newSummaryDespacho, setNewSummaryDespacho] = useState('');

  // Form Instrução & Audição
  const [witNome, setWitNome] = useState('');
  const [witVinculo, setWitVinculo] = useState<'AGENTE' | 'RECLUSO' | 'TERCEIRO'>('AGENTE');
  const [witDecl, setWitDecl] = useState('');
  const [seizedInput, setSeizedInput] = useState('');
  const [docTitulo, setDocTitulo] = useState('');
  const [docTipo, setDocTipo] = useState<DisciplinaryDocumentRef['tipo']>('PROVA');
  const [docRef, setDocRef] = useState('');
  const [hearingMode, setHearingMode] = useState<DisciplinaryReclusoHearing['modalidade']>('DECLARACAO_ASSINADA');
  const [hearingTexto, setHearingTexto] = useState('');
  const [hearingSigned, setHearingSigned] = useState(true);
  const [hearingRefusalWit, setHearingRefusalWit] = useState('');
  const [hearingDocRef, setHearingDocRef] = useState('');

  // Form Decisão Diretor
  const [decResultado, setDecResultado] = useState<'SANCIONADO' | 'ARQUIVADO'>('SANCIONADO');
  const [decSancaoTipo, setDecSancaoTipo] = useState<DisciplinarySanctionType>('ISOLAMENTO_CELA');
  const [decDuracaoDias, setDecDuracaoDias] = useState<number>(3);
  const [decDespacho, setDecDespacho] = useState('');
  const [decFundamentacao, setDecFundamentacao] = useState('');
  const [decComunicada, setDecComunicada] = useState(false);
  const [decComunicacaoRef, setDecComunicacaoRef] = useState('');
  const [decRecusaAssinatura, setDecRecusaAssinatura] = useState(false);
  const [decCautelar, setDecCautelar] = useState(false);
  const [decCautelarJust, setDecCautelarJust] = useState('');

  // Form Recurso
  const [appealText, setAppealText] = useState('');
  const [appealDocRef, setAppealDocRef] = useState('');
  const [appealRuling, setAppealRuling] = useState<'IMPROCEDENTE' | 'PROVIDO_REVOGADO' | 'PROVIDO_ATENUADO'>('IMPROCEDENTE');
  const [appealNewType, setAppealNewType] = useState<DisciplinarySanctionType>('PRIVACAO_ATOS_RECREATIVOS');
  const [appealNewDays, setAppealNewDays] = useState<number>(3);

  // Form Execução / Cela / Encerramento Manual
  const [unitEstablishments, setUnitEstablishments] = useState<EstablishmentProfile[]>([]);
  const [unitInmates, setUnitInmates] = useState<Inmate[]>([]);
  const [selectedIsoCellKey, setSelectedIsoCellKey] = useState('');
  const [completeReason, setCompleteReason] = useState('');
  const [healthTasks, setHealthTasks] = useState<IsolationHealthTask[]>([]);

  const role = currentUser.assignments.role;
  const isHealthBlocked = role === 'HEALTH_SPECIALIST';
  const isReadOnly = role === 'AUDITOR_INSPECTOR';
  const isDirector =
    role === 'CENTRAL_ADMIN' || role === 'PROVINCIAL_COMMAND' || role === 'ESTABLISHMENT_DIRECTOR';

  useEffect(() => {
    return pnapStore.subscribe(() => setStoreTick((t) => t + 1));
  }, []);

  useEffect(() => {
    if (initialCaseId) setSelectedCaseId(initialCaseId);
  }, [initialCaseId]);

  const loadData = useCallback(async () => {
    if (isHealthBlocked) return;
    if (!apiActive) return;
    setLoading(true);
    try {
      const [discRes, tasksRes] = await Promise.all([
        fetchDisciplinaryCasesViaApi({ provinceId }),
        fetchIsolationHealthTasksViaApi()
      ]);
      pnapStore.upsertDisciplinaryCases(discRes.cases || []);
      pnapStore.upsertIsolationHealthTasks(tasksRes.tasks || []);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao carregar processos disciplinares.'
      });
    } finally {
      setLoading(false);
    }
  }, [apiActive, isHealthBlocked, provinceId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const cases = pnapStore.getDisciplinaryCases(currentUser, provinceId);

  const selectedCase = useMemo(
    () => cases.find((c) => c.id === selectedCaseId) || null,
    [cases, selectedCaseId]
  );

  // Carregar contexto de celas & tarefas de saúde quando abre detalhe
  useEffect(() => {
    if (!selectedCase) return;
    setDetailSubTab('TRAMITACAO');
    setSelectedIsoCellKey('');
    setCompleteReason('');

    const allowedForCase = getAllowedSanctionsForSeverity(selectedCase.gravidade);
    if (allowedForCase.length > 0) {
      setDecSancaoTipo(allowedForCase[0].sancaoTipo);
      setDecDuracaoDias(Math.max(allowedForCase[0].minDays, 1));
      setAppealNewType(allowedForCase[0].sancaoTipo);
      setAppealNewDays(Math.max(allowedForCase[0].minDays, 1));
    }

    if (!apiActive) {
      setUnitEstablishments(pnapStore.getEstablishments(selectedCase.provinceId));
      setUnitInmates(
        pnapStore.getInmates().filter((i) => i.establishmentId === selectedCase.estabelecimentoId)
      );
      setHealthTasks(pnapStore.getIsolationHealthTasks(currentUser, selectedCase.furId, selectedCase.id));
      return;
    }

    let cancelled = false;
    Promise.all([
      fetchProvinceEstablishmentsViaApi(selectedCase.provinceId),
      fetchProvinceInmatesViaApi(selectedCase.provinceId),
      fetchIsolationHealthTasksViaApi({ processoId: selectedCase.id })
    ])
      .then(([estRes, inmRes, tRes]) => {
        if (cancelled) return;
        setUnitEstablishments(estRes.establishments || []);
        setUnitInmates(
          (inmRes.inmates || []).filter((i) => i.establishmentId === selectedCase.estabelecimentoId)
        );
        setHealthTasks(tRes.tasks || []);
      })
      .catch(() => {
        if (cancelled) return;
        setUnitEstablishments(pnapStore.getEstablishments(selectedCase.provinceId));
        setUnitInmates(
          pnapStore.getInmates().filter((i) => i.establishmentId === selectedCase.estabelecimentoId)
        );
        setHealthTasks(pnapStore.getIsolationHealthTasks(currentUser, selectedCase.furId, selectedCase.id));
      });
    return () => {
      cancelled = true;
    };
  }, [selectedCase?.id, apiActive, currentUser]);

  // KPIs exatos da spec
  const kpiEmInstrucao = useMemo(
    () => cases.filter((c) => c.estado === 'AUTO_NOTICIA' || c.estado === 'INSTRUCAO_DEFESA').length,
    [cases]
  );
  const kpiAguardandoDecisao = useMemo(
    () => cases.filter((c) => c.estado === 'AGUARDANDO_DECISAO' || c.estado === 'AGUARDANDO_RECURSO').length,
    [cases]
  );
  const kpiIsolamentoAtivo = useMemo(
    () =>
      cases.filter(
        (c) => c.estado === 'SANCAO_EM_EXECUCAO' && c.sancaoTipo === 'ISOLAMENTO_CELA'
      ).length,
    [cases]
  );

  const filteredCases = useMemo(() => {
    switch (activeTab) {
      case 'INSTRUCAO':
        return cases.filter((c) => c.estado === 'AUTO_NOTICIA' || c.estado === 'INSTRUCAO_DEFESA');
      case 'DECISAO':
        return cases.filter(
          (c) => c.estado === 'AGUARDANDO_DECISAO' || c.estado === 'AGUARDANDO_RECURSO'
        );
      case 'EXECUCAO':
        return cases.filter((c) => c.estado === 'SANCAO_EM_EXECUCAO');
      case 'HISTORICO':
        return cases.filter(
          (c) => c.estado === 'CONCLUIDO' || c.estado === 'ARQUIVADO' || c.estado === 'REVOGADO'
        );
    }
  }, [cases, activeTab]);

  const compatibleIsolationCells = useMemo(() => {
    if (!selectedCase || selectedCase.sancaoTipo !== 'ISOLAMENTO_CELA') return [];
    const est = unitEstablishments.find((e) => e.establishmentId === selectedCase.estabelecimentoId);
    const inm =
      unitInmates.find((i) => i.inmateId === selectedCase.furId) ||
      pnapStore.getInmates().find((i) => i.inmateId === selectedCase.furId);
    return listAvailableDisciplinaryCells({ est, inmate: inm, allInmatesInUnit: unitInmates });
  }, [selectedCase, unitEstablishments, unitInmates]);

  if (isHealthBlocked) {
    return (
      <div className="bg-rose-950/60 border border-rose-500/40 rounded-xl px-3.5 py-3 flex items-center gap-2.5 text-xs text-rose-200">
        <Lock className="w-4 h-4 text-rose-400 shrink-0" />
        <span>Segregação de funções: perfil HEALTH_SPECIALIST acede às tarefas de isolamento na aba Saúde da FUR.</span>
      </div>
    );
  }

  const handleCreateAuto = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newInmateItem || !newDescricao.trim() || !newLocalFatos.trim()) {
      setFeedback({ type: 'err', text: 'Selecione a FUR e preencha local e factos.' });
      return;
    }

    const witnesses =
      newWitnessNome.trim() && newWitnessDecl.trim()
        ? [{ nome: newWitnessNome.trim(), vinculo: newWitnessVinculo, declaracao: newWitnessDecl.trim() }]
        : [];
    const seized = newMeioApreendido
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    if (!apiActive) {
      const res = pnapStore.createDisciplinaryCaseOffline(currentUser, {
        furId: newInmateItem.inmateId,
        gravidade: newGravidade,
        descricaoFatos: newDescricao.trim(),
        dataFatos: newDataFatos,
        localFatos: newLocalFatos.trim(),
        testemunhas: witnesses,
        meiosApreendidos: seized,
        dispensaProcessoFormalAdmoestacao: newGravidade === 'LEVE' && newSummaryAdmoestacao,
        despachoAdmoestacaoSumaria: newSummaryDespacho.trim() || undefined
      });
      setFeedback({ type: res.success ? 'ok' : 'err', text: res.message });
      if (res.success && res.processo) {
        setShowNewModal(false);
        setNewInmateItem(null);
        setNewDescricao('');
        setNewLocalFatos('');
        setNewWitnessNome('');
        setNewWitnessDecl('');
        setNewMeioApreendido('');
        setNewSummaryAdmoestacao(false);
        setNewSummaryDespacho('');
        setSelectedCaseId(res.processo.id);
      }
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      const res = await createDisciplinaryCaseViaApi({
        furId: newInmateItem.inmateId,
        gravidade: newGravidade,
        descricaoFatos: newDescricao.trim(),
        dataFatos: newDataFatos,
        localFatos: newLocalFatos.trim(),
        testemunhas: witnesses,
        meiosApreendidos: seized,
        dispensaProcessoFormalAdmoestacao: newGravidade === 'LEVE' && newSummaryAdmoestacao,
        despachoAdmoestacaoSumaria: newSummaryDespacho.trim() || undefined,
        expectedVersion: newInmateItem.version
      });
      pnapStore.upsertDisciplinaryCases([res.processo]);
      pnapStore.upsertLiveInmate(res.inmate);
      setShowNewModal(false);
      setNewInmateItem(null);
      setNewDescricao('');
      setNewLocalFatos('');
      setNewWitnessNome('');
      setNewWitnessDecl('');
      setNewMeioApreendido('');
      setNewSummaryAdmoestacao(false);
      setNewSummaryDespacho('');
      setSelectedCaseId(res.processo.id);
      setFeedback({ type: 'ok', text: `Auto ${res.processo.caseNumber} registado.` });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao registar auto.' });
    } finally {
      setBusy(false);
    }
  };

  const handleInstructAction = async (
    payload: Parameters<typeof instructDisciplinaryCaseViaApi>[1]
  ) => {
    if (!selectedCase) return;
    if (!apiActive) {
      const res = pnapStore.instructDisciplinaryCaseOffline(currentUser, selectedCase.id, payload);
      setFeedback({ type: res.success ? 'ok' : 'err', text: res.message });
      if (res.success) {
        setWitNome('');
        setWitDecl('');
        setSeizedInput('');
        setDocTitulo('');
        setDocRef('');
      }
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const res = await instructDisciplinaryCaseViaApi(selectedCase.id, payload);
      pnapStore.upsertDisciplinaryCases([res.processo]);
      setWitNome('');
      setWitDecl('');
      setSeizedInput('');
      setDocTitulo('');
      setDocRef('');
      setFeedback({ type: 'ok', text: 'Instrução disciplinar atualizada.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Erro na instrução.' });
    } finally {
      setBusy(false);
    }
  };

  const handleDecide = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCase) return;
    const payload = {
      resultado: decResultado,
      despachoDiretor: decDespacho.trim(),
      fundamentacao: decFundamentacao.trim(),
      ...(decResultado === 'SANCIONADO'
        ? {
            sancaoTipo: decSancaoTipo,
            sancaoDuracaoDias: decSancaoTipo === 'ADMOESTACAO' ? 0 : Number(decDuracaoDias),
            medidaCautelar: decCautelar,
            ...(decCautelar ? { medidaCautelarJustificacao: decCautelarJust.trim() } : {})
          }
        : {}),
      comunicadaAoRecluso: decComunicada,
      comunicacaoDocRef: decComunicacaoRef.trim() || undefined,
      recusaAssinaturaComunicacao: decRecusaAssinatura
    };

    if (!apiActive) {
      const res = pnapStore.decideDisciplinaryCaseOffline(currentUser, selectedCase.id, payload);
      setFeedback({ type: res.success ? 'ok' : 'err', text: res.message });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const res = await decideDisciplinaryCaseViaApi(selectedCase.id, payload);
      pnapStore.upsertDisciplinaryCases([res.processo]);
      pnapStore.upsertLiveInmate(res.inmate);
      setFeedback({ type: 'ok', text: `Decisão registada (${res.processo.estado}).` });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao decidir processo.' });
    } finally {
      setBusy(false);
    }
  };

  const handleAppealAction = async (action: 'INTERPOR' | 'DECIDIR') => {
    if (!selectedCase) return;
    const payload =
      action === 'INTERPOR'
        ? { action, fundamentacao: appealText.trim(), docRef: appealDocRef.trim() || undefined }
        : {
            action,
            decisaoRecurso: appealRuling,
            ...(appealRuling === 'PROVIDO_ATENUADO'
              ? { novaSancaoTipo: appealNewType, novaDuracaoDias: appealNewDays }
              : {})
          };

    if (!apiActive) {
      const res = pnapStore.appealDisciplinaryCaseOffline(currentUser, selectedCase.id, payload);
      setFeedback({ type: res.success ? 'ok' : 'err', text: res.message });
      if (res.success) {
        setAppealText('');
        setAppealDocRef('');
      }
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const res = await appealDisciplinaryCaseViaApi(selectedCase.id, payload);
      pnapStore.upsertDisciplinaryCases([res.processo]);
      pnapStore.upsertLiveInmate(res.inmate);
      setAppealText('');
      setAppealDocRef('');
      setFeedback({ type: 'ok', text: 'Recurso atualizado.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao tramitar recurso.' });
    } finally {
      setBusy(false);
    }
  };

  const handleStartExecution = async () => {
    if (!selectedCase) return;
    const [targetPavilionId, targetBlockId, targetCellId] = selectedIsoCellKey
      ? selectedIsoCellKey.split('::')
      : [undefined, undefined, undefined];

    if (!apiActive) {
      const res = pnapStore.startDisciplinaryExecutionOffline(currentUser, selectedCase.id, {
        targetPavilionId,
        targetBlockId,
        targetCellId
      });
      setFeedback({ type: res.success ? 'ok' : 'err', text: res.message });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const res = await startDisciplinaryExecutionViaApi(selectedCase.id, {
        targetPavilionId,
        targetBlockId,
        targetCellId
      });
      pnapStore.upsertDisciplinaryCases([res.processo]);
      pnapStore.upsertLiveInmate(res.inmate);
      if (res.isolationHealthTasksCount > 0) {
        const tRes = await fetchIsolationHealthTasksViaApi({ processoId: res.processo.id });
        setHealthTasks(tRes.tasks || []);
        pnapStore.upsertIsolationHealthTasks(tRes.tasks || []);
      }
      setFeedback({
        type: 'ok',
        text:
          res.isolationHealthTasksCount > 0
            ? `Isolamento iniciado · ${res.isolationHealthTasksCount} tarefas diárias geradas na Saúde.`
            : 'Execução da sanção iniciada.'
      });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao iniciar execução.' });
    } finally {
      setBusy(false);
    }
  };

  const handleCompleteExecution = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCase || !completeReason.trim()) return;
    if (!apiActive) {
      const res = pnapStore.completeDisciplinaryExecutionOffline(currentUser, selectedCase.id, {
        motivoSaida: completeReason.trim()
      });
      setFeedback({ type: res.success ? 'ok' : 'err', text: res.message });
      if (res.success) setCompleteReason('');
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const res = await completeDisciplinaryExecutionViaApi(selectedCase.id, {
        motivoSaida: completeReason.trim()
      });
      pnapStore.upsertDisciplinaryCases([res.processo]);
      pnapStore.upsertLiveInmate(res.inmate);
      setCompleteReason('');
      setFeedback({ type: 'ok', text: `Execução concluída (${res.processo.caseNumber}).` });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao encerrar execução.' });
    } finally {
      setBusy(false);
    }
  };

  const handleOpenFur = async (furId: string) => {
    if (apiActive) {
      try {
        const res = await fetchInmateByIdViaApi(furId);
        pnapStore.upsertLiveInmate(res.inmate);
      } catch {
        // segue com dados locais se falhar rede
      }
    }
    onOpenInmateDossierTab?.(furId, 'disciplinary');
  };

  const allowedSanctionsForSelected = selectedCase
    ? getAllowedSanctionsForSeverity(selectedCase.gravidade)
    : [];
  const activeSanctionSpec = allowedSanctionsForSelected.find((s) => s.sancaoTipo === decSancaoTipo);
  const appealAttenuateSpec = allowedSanctionsForSelected.find((s) => s.sancaoTipo === appealNewType);
  const readinessForSelected = selectedCase ? evaluateDefenseReadiness(selectedCase) : null;
  const execGateForSelected = selectedCase ? canStartSanctionExecution(selectedCase) : null;

  return (
    <div className="space-y-4 text-xs">
      {feedback && (
        <div
          className={`px-3 py-2 rounded-xl flex items-center justify-between gap-2 border ${
            feedback.type === 'ok'
              ? 'bg-emerald-950/80 border-emerald-600/50 text-emerald-200'
              : 'bg-rose-950/80 border-rose-600/50 text-rose-200'
          }`}
        >
          <span className="flex items-center gap-1.5 min-w-0">
            {feedback.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span className="break-words">{feedback.text}</span>
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-slate-300 hover:text-white font-bold cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* KPIs + Ações */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="grid grid-cols-3 gap-2.5 flex-1">
          <div className="bg-[#10233f] border border-blue-900/60 rounded-xl px-3 py-2.5">
            <div className="text-[10px] font-bold uppercase text-slate-400">Em Instrução</div>
            <div className="text-lg font-extrabold text-white tabular-nums mt-0.5">{kpiEmInstrucao}</div>
          </div>
          <div className="bg-[#10233f] border border-amber-800/50 rounded-xl px-3 py-2.5">
            <div className="text-[10px] font-bold uppercase text-amber-300">Aguardando Decisão</div>
            <div className="text-lg font-extrabold text-amber-200 tabular-nums mt-0.5">
              {kpiAguardandoDecisao}
            </div>
          </div>
          <div className="bg-[#10233f] border border-rose-800/50 rounded-xl px-3 py-2.5">
            <div className="text-[10px] font-bold uppercase text-rose-300">Isolamento Ativo</div>
            <div className="text-lg font-extrabold text-rose-200 tabular-nums mt-0.5">
              {kpiIsolamentoAtivo}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!isReadOnly && (
            <button
              type="button"
              onClick={() => setShowNewModal(true)}
              className="flex items-center gap-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold px-3.5 py-2.5 rounded-xl cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Registar Auto de Infração</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenConsultar}
            className="flex items-center gap-1.5 bg-blue-600 hover:bg-blue-500 text-white font-bold px-3.5 py-2.5 rounded-xl cursor-pointer"
          >
            <Search className="w-4 h-4" />
            <span>Abrir FUR via Consulta</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-blue-900/60 pb-2">
        {(
          [
            { id: 'INSTRUCAO', label: `Em Instrução (${kpiEmInstrucao})` },
            { id: 'DECISAO', label: `Aguardando Decisão (${kpiAguardandoDecisao})` },
            {
              id: 'EXECUCAO',
              label: `Sanções em Execução (${cases.filter((c) => c.estado === 'SANCAO_EM_EXECUCAO').length})`
            },
            {
              id: 'HISTORICO',
              label: `Histórico (${cases.filter((c) => c.estado === 'CONCLUIDO' || c.estado === 'ARQUIVADO' || c.estado === 'REVOGADO').length})`
            }
          ] as Array<{ id: DisciplinaryTab; label: string }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-3 py-1.5 rounded-lg font-bold transition-colors cursor-pointer ${
              activeTab === tab.id
                ? 'bg-blue-600 text-white'
                : 'bg-[#10233f] text-slate-300 hover:bg-blue-950'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tabela Compacta */}
      <div className="bg-[#10233f] border border-blue-900/60 rounded-2xl overflow-hidden">
        {loading && cases.length === 0 ? (
          <div className="p-6 text-center text-slate-400">A carregar processos disciplinares...</div>
        ) : filteredCases.length === 0 ? (
          <div className="p-6 text-center text-slate-400">Sem processos disciplinares neste separador.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-blue-900/60 text-[10px] uppercase tracking-wider text-slate-400 bg-[#0b192c]/60">
                  <th className="py-2.5 px-3">Número</th>
                  <th className="py-2.5 px-3">FUR</th>
                  <th className="py-2.5 px-3">Recluso</th>
                  <th className="py-2.5 px-3">Gravidade</th>
                  <th className="py-2.5 px-3">Data</th>
                  <th className="py-2.5 px-3">Estado</th>
                  <th className="py-2.5 px-3">Responsável</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-blue-900/40">
                {filteredCases.map((proc) => (
                  <tr
                    key={proc.id}
                    onClick={() => setSelectedCaseId(proc.id)}
                    className={`cursor-pointer hover:bg-blue-950/60 transition-colors ${
                      selectedCaseId === proc.id ? 'bg-blue-950/80' : ''
                    }`}
                  >
                    <td className="py-2.5 px-3 font-mono font-bold text-blue-300 whitespace-nowrap">
                      {proc.caseNumber}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-200 whitespace-nowrap">
                      {proc.matricula}
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-white">{proc.inmateName}</td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                          proc.gravidade === 'MUITO_GRAVE'
                            ? 'bg-rose-950 text-rose-300 border-rose-700'
                            : proc.gravidade === 'GRAVE'
                            ? 'bg-amber-950 text-amber-300 border-amber-700'
                            : 'bg-slate-800 text-slate-200 border-slate-700'
                        }`}
                      >
                        {DISCIPLINARY_SEVERITY_LABELS[proc.gravidade]}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-300 whitespace-nowrap">
                      {proc.dataFatos.slice(0, 10)}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span className="text-[10px] font-semibold bg-[#0b192c] border border-blue-800/80 text-blue-200 px-2 py-0.5 rounded">
                        {DISCIPLINARY_STATE_LABELS[proc.estado]}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-slate-300">{proc.responsavelInstrucao.nome}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal: Novo Auto de Infração */}
      {showNewModal && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowNewModal(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/80 backdrop-blur-sm"
        >
          <form
            onSubmit={handleCreateAuto}
            className="bg-[#0b192c] border border-blue-900/60 rounded-2xl w-full max-w-2xl max-h-[90dvh] overflow-y-auto p-4 sm:p-5 space-y-3"
          >
            <div className="flex items-center justify-between border-b border-blue-900/60 pb-2.5">
              <div className="font-bold text-sm text-white flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-amber-400" />
                <span>Registar Auto de Infração Disciplinar</span>
              </div>
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="text-slate-400 hover:text-white p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <InmateSmartFinder
              currentUser={currentUser}
              provinceId={provinceId}
              apiActive={apiActive}
              custodyScope="ALL"
              restrictToOperableJurisdiction={role !== 'CENTRAL_ADMIN'}
              selectedItem={newInmateItem}
              onSelect={setNewInmateItem}
              onClear={() => setNewInmateItem(null)}
              placeholder="Localizar FUR (matrícula, nome, BI)..."
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <select
                value={newGravidade}
                onChange={(e) => {
                  const val = e.target.value as DisciplinarySeverity;
                  setNewGravidade(val);
                  if (val !== 'LEVE') setNewSummaryAdmoestacao(false);
                }}
                aria-label="Gravidade da infração"
                className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
              >
                <option value="LEVE">Leve</option>
                <option value="GRAVE">Grave</option>
                <option value="MUITO_GRAVE">Muito Grave</option>
              </select>
              <input
                type="datetime-local"
                value={newDataFatos}
                onChange={(e) => setNewDataFatos(e.target.value)}
                aria-label="Data e hora dos factos"
                className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white font-mono"
                required
              />
              <input
                type="text"
                value={newLocalFatos}
                onChange={(e) => setNewLocalFatos(e.target.value)}
                placeholder="Local dos factos *"
                className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
                required
              />
            </div>

            <textarea
              value={newDescricao}
              onChange={(e) => setNewDescricao(e.target.value)}
              rows={3}
              placeholder="Descrição objetiva dos factos *"
              className="w-full bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
              required
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                value={newWitnessNome}
                onChange={(e) => setNewWitnessNome(e.target.value)}
                placeholder="Testemunha inicial (opcional)"
                className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
              />
              <select
                value={newWitnessVinculo}
                onChange={(e) =>
                  setNewWitnessVinculo(e.target.value as 'AGENTE' | 'RECLUSO' | 'TERCEIRO')
                }
                aria-label="Vínculo da testemunha"
                className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
              >
                <option value="AGENTE">Agente</option>
                <option value="RECLUSO">Recluso</option>
                <option value="TERCEIRO">Terceiro</option>
              </select>
              <input
                type="text"
                value={newWitnessDecl}
                onChange={(e) => setNewWitnessDecl(e.target.value)}
                placeholder="Síntese do depoimento"
                className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
              />
            </div>

            <input
              type="text"
              value={newMeioApreendido}
              onChange={(e) => setNewMeioApreendido(e.target.value)}
              placeholder="Meios apreendidos separados por vírgula (opcional)"
              className="w-full bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
            />

            {newGravidade === 'LEVE' && (
              <div className="bg-[#10233f] border border-blue-800/70 rounded-xl p-3 space-y-2">
                <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newSummaryAdmoestacao}
                    onChange={(e) => setNewSummaryAdmoestacao(e.target.checked)}
                  />
                  <span>Admoestação imediata sem processo formal (Art. 85.º n.º 2)</span>
                </label>
                {newSummaryAdmoestacao && (
                  <input
                    type="text"
                    value={newSummaryDespacho}
                    onChange={(e) => setNewSummaryDespacho(e.target.value)}
                    placeholder="Nota de admoestação verbal/sumária"
                    className="w-full bg-[#0b192c] border border-blue-800 rounded-xl px-3 py-2 text-white"
                  />
                )}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="bg-slate-800 text-slate-300 px-3.5 py-2 rounded-xl cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busy || !newInmateItem}
                className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold px-4 py-2 rounded-xl cursor-pointer disabled:opacity-50"
              >
                Lavrar Auto
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Detalhe do Processo Disciplinar */}
      {selectedCase && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedCaseId(null);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/80 backdrop-blur-sm"
        >
          <div className="bg-[#0b192c] border border-blue-900/60 rounded-2xl w-full max-w-4xl max-h-[92dvh] overflow-hidden flex flex-col">
            {/* Header Detalhe */}
            <div className="bg-[#10233f] px-4 py-3 border-b border-blue-900/60 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 flex-wrap">
                <strong className="text-sm text-white font-mono">{selectedCase.caseNumber}</strong>
                <span className="text-slate-300 font-semibold">{selectedCase.inmateName}</span>
                <span className="text-[10px] font-mono bg-[#0b192c] border border-blue-800 px-2 py-0.5 rounded text-blue-300">
                  {selectedCase.matricula}
                </span>
                <span className="text-[10px] font-bold bg-amber-950 border border-amber-700 text-amber-300 px-2 py-0.5 rounded">
                  {DISCIPLINARY_SEVERITY_LABELS[selectedCase.gravidade]}
                </span>
                <span className="text-[10px] font-bold bg-blue-950 border border-blue-700 text-blue-200 px-2 py-0.5 rounded">
                  {DISCIPLINARY_STATE_LABELS[selectedCase.estado]}
                </span>
              </div>

              <div className="flex items-center gap-2">
                {onOpenInmateDossierTab && (
                  <button
                    type="button"
                    onClick={() => void handleOpenFur(selectedCase.furId)}
                    className="flex items-center gap-1 bg-slate-800 hover:bg-slate-700 text-blue-300 px-2.5 py-1.5 rounded-lg font-semibold cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Abrir FUR</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedCaseId(null)}
                  className="bg-slate-800 hover:bg-slate-700 text-slate-300 p-1.5 rounded-lg cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Sub-tabs */}
            <div className="px-4 py-2 border-b border-blue-900/50 flex gap-2 bg-[#0b192c]">
              {(
                [
                  { id: 'TRAMITACAO', label: 'Instrução, Decisão e Recurso' },
                  { id: 'EXECUCAO_SAUDE', label: 'Execução e Assistência Diária' },
                  { id: 'HISTORICO_DOCS', label: `Histórico e Documentos (${selectedCase.documentos.length})` }
                ] as Array<{ id: DetailSubTab; label: string }>
              ).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setDetailSubTab(st.id)}
                  className={`px-3 py-1 rounded-lg font-bold cursor-pointer ${
                    detailSubTab === st.id
                      ? 'bg-blue-600 text-white'
                      : 'bg-[#10233f] text-slate-300 hover:bg-blue-950'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>

            <div className="p-4 overflow-y-auto space-y-4">
              {/* Resumo dos Factos */}
              <div className="bg-[#10233f] border border-blue-900/50 rounded-xl p-3 grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <span className="text-[10px] text-slate-400">Data / Local:</span>
                  <div className="text-white font-semibold">
                    {selectedCase.dataFatos.replace('T', ' ')} · {selectedCase.localFatos}
                  </div>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400">Auto de Notícia / Origem:</span>
                  <div className="text-slate-200 font-mono">
                    {selectedCase.autoNoticia.numeroAuto}
                    {selectedCase.ocorrenciaId ? ` · Ocorrência ${selectedCase.ocorrenciaId}` : ''}
                  </div>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400">Instrutor Responsável:</span>
                  <div className="text-slate-200">{selectedCase.responsavelInstrucao.nome}</div>
                </div>
                <div className="sm:col-span-3 text-slate-200 pt-1 border-t border-blue-900/40">
                  {selectedCase.descricaoFatos}
                </div>
              </div>

              {detailSubTab === 'TRAMITACAO' && (
                <div className="space-y-4">
                  {/* Provas & Testemunhas */}
                  <div className="bg-[#10233f] border border-blue-900/50 rounded-xl p-3 space-y-2.5">
                    <div className="font-bold text-white">
                      Testemunhas ({selectedCase.testemunhas.length}) & Meios Apreendidos (
                      {selectedCase.meiosApreendidos.length})
                    </div>
                    {selectedCase.testemunhas.length > 0 && (
                      <div className="space-y-1.5">
                        {selectedCase.testemunhas.map((w) => (
                          <div key={w.id} className="bg-[#0b192c] rounded-lg px-2.5 py-2 border border-blue-900/40">
                            <span className="font-bold text-white">{w.nome}</span>{' '}
                            <span className="text-[10px] text-blue-300">({w.vinculo})</span>
                            <div className="text-slate-300 mt-0.5">{w.declaracao}</div>
                          </div>
                        ))}
                      </div>
                    )}
                    {selectedCase.meiosApreendidos.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {selectedCase.meiosApreendidos.map((m, idx) => (
                          <span
                            key={idx}
                            className="bg-amber-950/70 border border-amber-700/60 text-amber-200 px-2 py-0.5 rounded"
                          >
                            {m}
                          </span>
                        ))}
                      </div>
                    )}

                    {(selectedCase.estado === 'AUTO_NOTICIA' ||
                      selectedCase.estado === 'INSTRUCAO_DEFESA') &&
                      !isReadOnly && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-blue-900/40">
                          <div className="flex gap-1.5">
                            <input
                              type="text"
                              value={witNome}
                              onChange={(e) => setWitNome(e.target.value)}
                              placeholder="Nome testemunha"
                              className="bg-[#0b192c] border border-blue-800 rounded-lg px-2 py-1.5 text-white flex-1"
                            />
                            <select
                              value={witVinculo}
                              onChange={(e) =>
                                setWitVinculo(e.target.value as 'AGENTE' | 'RECLUSO' | 'TERCEIRO')
                              }
                              className="bg-[#0b192c] border border-blue-800 rounded-lg px-2 py-1.5 text-white"
                            >
                              <option value="AGENTE">Agente</option>
                              <option value="RECLUSO">Recluso</option>
                              <option value="TERCEIRO">Terceiro</option>
                            </select>
                          </div>
                          <div className="flex gap-1.5">
                            <input
                              type="text"
                              value={witDecl}
                              onChange={(e) => setWitDecl(e.target.value)}
                              placeholder="Declaração da testemunha"
                              className="bg-[#0b192c] border border-blue-800 rounded-lg px-2 py-1.5 text-white flex-1"
                            />
                            <button
                              type="button"
                              disabled={busy || !witNome.trim() || !witDecl.trim()}
                              onClick={() =>
                                void handleInstructAction({
                                  addWitness: {
                                    nome: witNome.trim(),
                                    vinculo: witVinculo,
                                    declaracao: witDecl.trim()
                                  }
                                })
                              }
                              className="bg-blue-600 hover:bg-blue-500 text-white font-bold px-3 rounded-lg cursor-pointer disabled:opacity-50"
                            >
                              + Testemunha
                            </button>
                          </div>

                          <div className="flex gap-1.5 sm:col-span-2">
                            <input
                              type="text"
                              value={seizedInput}
                              onChange={(e) => setSeizedInput(e.target.value)}
                              placeholder="Meio apreendido"
                              className="bg-[#0b192c] border border-blue-800 rounded-lg px-2 py-1.5 text-white flex-1"
                            />
                            <button
                              type="button"
                              disabled={busy || !seizedInput.trim()}
                              onClick={() =>
                                void handleInstructAction({ addMeioApreendido: seizedInput.trim() })
                              }
                              className="bg-slate-800 hover:bg-slate-700 text-amber-300 font-bold px-3 rounded-lg cursor-pointer disabled:opacity-50"
                            >
                              + Meio Apreendido
                            </button>
                          </div>
                        </div>
                      )}
                  </div>

                  {/* Audição / Defesa do Recluso (Art. 91.º–92.º) */}
                  <div className="bg-[#10233f] border border-blue-900/50 rounded-xl p-3 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-white">
                        Audição e Defesa do Recluso (Art. 91.º–92.º)
                      </span>
                      {selectedCase.audicaoRecluso && (
                        <span className="text-[10px] font-bold bg-emerald-950 border border-emerald-700 text-emerald-300 px-2 py-0.5 rounded">
                          {selectedCase.audicaoRecluso.modalidade === 'AUTO_RECUSA'
                            ? 'Auto de Recusa'
                            : 'Declaração Assinada'}
                        </span>
                      )}
                    </div>

                    {selectedCase.audicaoRecluso && (
                      <div className="bg-[#0b192c] rounded-lg p-2.5 border border-blue-900/40 text-slate-200">
                        <div>{selectedCase.audicaoRecluso.declaracaoTexto}</div>
                        <div className="text-[10px] text-slate-400 mt-1">
                          Registado por {selectedCase.audicaoRecluso.registadoPorNome} ·{' '}
                          {selectedCase.audicaoRecluso.registadoAt.slice(0, 16).replace('T', ' ')}
                          {selectedCase.audicaoRecluso.testemunhaRecusa
                            ? ` · Testemunha recusa: ${selectedCase.audicaoRecluso.testemunhaRecusa}`
                            : ''}
                        </div>
                      </div>
                    )}

                    {(selectedCase.estado === 'AUTO_NOTICIA' ||
                      selectedCase.estado === 'INSTRUCAO_DEFESA') &&
                      !isReadOnly && (
                        <div className="space-y-2 pt-1 border-t border-blue-900/40">
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <select
                              value={hearingMode}
                              onChange={(e) =>
                                setHearingMode(e.target.value as DisciplinaryReclusoHearing['modalidade'])
                              }
                              className="bg-[#0b192c] border border-blue-800 rounded-lg px-2.5 py-1.5 text-white"
                            >
                              <option value="DECLARACAO_ASSINADA">Declaração Escrita Assinada</option>
                              <option value="AUTO_RECUSA">Auto de Recusa Documentado</option>
                            </select>
                            {hearingMode === 'DECLARACAO_ASSINADA' ? (
                              <label className="flex items-center gap-1.5 text-slate-200">
                                <input
                                  type="checkbox"
                                  checked={hearingSigned}
                                  onChange={(e) => setHearingSigned(e.target.checked)}
                                />
                                <span>Assinada pelo recluso</span>
                              </label>
                            ) : (
                              <input
                                type="text"
                                value={hearingRefusalWit}
                                onChange={(e) => setHearingRefusalWit(e.target.value)}
                                placeholder="Testemunha da recusa *"
                                className="bg-[#0b192c] border border-blue-800 rounded-lg px-2.5 py-1.5 text-white"
                              />
                            )}
                            <input
                              type="text"
                              value={hearingDocRef}
                              onChange={(e) => setHearingDocRef(e.target.value)}
                              placeholder="Ref. anexo (opcional)"
                              className="bg-[#0b192c] border border-blue-800 rounded-lg px-2.5 py-1.5 text-white"
                            />
                          </div>
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={hearingTexto}
                              onChange={(e) => setHearingTexto(e.target.value)}
                              placeholder="Declaração ou termo de recusa do recluso *"
                              className="bg-[#0b192c] border border-blue-800 rounded-lg px-2.5 py-1.5 text-white flex-1"
                            />
                            <button
                              type="button"
                              disabled={busy || !hearingTexto.trim()}
                              onClick={() =>
                                void handleInstructAction({
                                  audicaoRecluso: {
                                    modalidade: hearingMode,
                                    declaracaoTexto: hearingTexto.trim(),
                                    assinadoRecluso:
                                      hearingMode === 'DECLARACAO_ASSINADA' ? hearingSigned : false,
                                    testemunhaRecusa:
                                      hearingMode === 'AUTO_RECUSA'
                                        ? hearingRefusalWit.trim()
                                        : undefined,
                                    docRef: hearingDocRef.trim() || undefined
                                  }
                                })
                              }
                              className="bg-blue-600 hover:bg-blue-500 text-white font-bold px-3 py-1.5 rounded-lg cursor-pointer disabled:opacity-50"
                            >
                              Gravar Audição
                            </button>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-blue-900/40">
                            <div className="text-[11px] text-slate-300">
                              {readinessForSelected?.ready ? (
                                <span className="text-emerald-300 font-semibold">
                                  Pronto para submissão à decisão do Diretor.
                                </span>
                              ) : (
                                <span className="text-amber-300">
                                  Pendente: {readinessForSelected?.missing.join(' + ')}
                                </span>
                              )}
                            </div>
                            <button
                              type="button"
                              disabled={busy || !readinessForSelected?.ready}
                              onClick={() =>
                                void handleInstructAction({ advanceTo: 'AGUARDANDO_DECISAO' })
                              }
                              className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-3.5 py-1.5 rounded-lg cursor-pointer disabled:opacity-40"
                            >
                              Submeter a Decisão do Diretor
                            </button>
                          </div>
                        </div>
                      )}
                  </div>

                  {/* Decisão do Diretor */}
                  {selectedCase.decisao ? (
                    <div className="bg-[#10233f] border border-blue-900/50 rounded-xl p-3 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-white flex items-center gap-1.5">
                          <Gavel className="w-4 h-4 text-amber-400" />
                          <span>Decisão do Diretor: {selectedCase.decisao.resultado}</span>
                        </span>
                        <span className="text-[10px] text-slate-400">
                          {selectedCase.decisao.decididoPorNome} ·{' '}
                          {selectedCase.decisao.decididoAt.slice(0, 16).replace('T', ' ')}
                        </span>
                      </div>
                      {selectedCase.sancaoTipo && (
                        <div className="text-amber-300 font-bold">
                          {DISCIPLINARY_SANCTION_LABELS[selectedCase.sancaoTipo]}
                          {selectedCase.sancaoDuracaoDias
                            ? ` (${selectedCase.sancaoDuracaoDias} dias)`
                            : ''}
                          {selectedCase.decisao.medidaCautelar ? ' · Medida Cautelar' : ''}
                        </div>
                      )}
                      <div className="text-slate-200">{selectedCase.decisao.despachoDiretor}</div>
                      <div className="text-slate-400 text-[11px]">
                        Fundamentação: {selectedCase.decisao.fundamentacao} · Comunicado ao recluso em{' '}
                        {selectedCase.decisao.comunicacaoRecluso.comunicadaAt?.slice(0, 10) || '—'}
                      </div>
                    </div>
                  ) : (
                    (selectedCase.estado === 'AGUARDANDO_DECISAO' ||
                      selectedCase.estado === 'INSTRUCAO_DEFESA') && (
                      <div className="bg-[#10233f] border border-amber-800/50 rounded-xl p-3 space-y-2.5">
                        <div className="font-bold text-amber-300 flex items-center justify-between">
                          <span>Decisão do Diretor (Art. 88.º Lei 8/08)</span>
                          {!isDirector && (
                            <span className="text-[10px] text-rose-300 flex items-center gap-1">
                              <Lock className="w-3 h-3" /> Exclusivo Direção/Comando
                            </span>
                          )}
                        </div>

                        {isDirector && (
                          <form onSubmit={handleDecide} className="space-y-2.5">
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                              <select
                                value={decResultado}
                                onChange={(e) =>
                                  setDecResultado(e.target.value as 'SANCIONADO' | 'ARQUIVADO')
                                }
                                className="bg-[#0b192c] border border-blue-800 rounded-lg px-2.5 py-1.5 text-white"
                              >
                                <option value="SANCIONADO">Sancionar</option>
                                <option value="ARQUIVADO">Arquivar Processo</option>
                              </select>

                              {decResultado === 'SANCIONADO' && (
                                <>
                                  <select
                                    value={decSancaoTipo}
                                    onChange={(e) => {
                                      const t = e.target.value as DisciplinarySanctionType;
                                      setDecSancaoTipo(t);
                                      const sp = allowedSanctionsForSelected.find(
                                        (x) => x.sancaoTipo === t
                                      );
                                      if (sp) setDecDuracaoDias(sp.minDays);
                                    }}
                                    className="bg-[#0b192c] border border-blue-800 rounded-lg px-2.5 py-1.5 text-white"
                                  >
                                    {allowedSanctionsForSelected.map((sp) => (
                                      <option key={sp.sancaoTipo} value={sp.sancaoTipo}>
                                        {sp.label} ({sp.unitLabel})
                                      </option>
                                    ))}
                                  </select>

                                  {decSancaoTipo !== 'ADMOESTACAO' && activeSanctionSpec && (
                                    <div className="flex items-center gap-1.5">
                                      <input
                                        type="number"
                                        min={activeSanctionSpec.minDays}
                                        max={activeSanctionSpec.maxDays}
                                        value={decDuracaoDias}
                                        onChange={(e) => setDecDuracaoDias(Number(e.target.value))}
                                        className="bg-[#0b192c] border border-blue-800 rounded-lg px-2.5 py-1.5 text-white w-24 font-mono"
                                        required
                                      />
                                      <span className="text-slate-400 text-[10px]">
                                        dias ({activeSanctionSpec.unitLabel})
                                      </span>
                                    </div>
                                  )}
                                </>
                              )}
                            </div>

                            <input
                              type="text"
                              value={decDespacho}
                              onChange={(e) => setDecDespacho(e.target.value)}
                              placeholder="Despacho do Diretor *"
                              className="w-full bg-[#0b192c] border border-blue-800 rounded-lg px-2.5 py-1.5 text-white"
                              required
                            />
                            <input
                              type="text"
                              value={decFundamentacao}
                              onChange={(e) => setDecFundamentacao(e.target.value)}
                              placeholder="Fundamentação factual e legal *"
                              className="w-full bg-[#0b192c] border border-blue-800 rounded-lg px-2.5 py-1.5 text-white"
                              required
                            />

                            {decResultado === 'SANCIONADO' && (
                              <div className="space-y-1.5">
                                <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={decCautelar}
                                    onChange={(e) => setDecCautelar(e.target.checked)}
                                  />
                                  <span>Execução imediata por medida cautelar</span>
                                </label>
                                {decCautelar && (
                                  <input
                                    type="text"
                                    value={decCautelarJust}
                                    onChange={(e) => setDecCautelarJust(e.target.value)}
                                    placeholder="Fundamentação da medida cautelar *"
                                    className="w-full bg-[#0b192c] border border-blue-800 rounded-lg px-2.5 py-1.5 text-white"
                                    required
                                  />
                                )}
                              </div>
                            )}

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center pt-1">
                              <label className="flex items-center gap-1.5 text-emerald-300 font-semibold cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={decComunicada}
                                  onChange={(e) => setDecComunicada(e.target.checked)}
                                />
                                <span>Comunicação ao recluso *</span>
                              </label>
                              <input
                                type="text"
                                value={decComunicacaoRef}
                                onChange={(e) => setDecComunicacaoRef(e.target.value)}
                                placeholder="Ref. notificação (opcional)"
                                className="bg-[#0b192c] border border-blue-800 rounded-lg px-2.5 py-1.5 text-white"
                              />
                              <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={decRecusaAssinatura}
                                  onChange={(e) => setDecRecusaAssinatura(e.target.checked)}
                                />
                                <span>Recusou assinar notificação</span>
                              </label>
                            </div>

                            <div className="flex justify-end">
                              <button
                                type="submit"
                                disabled={
                                  busy ||
                                  !decComunicada ||
                                  (decResultado === 'SANCIONADO' && !readinessForSelected?.ready)
                                }
                                className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold px-4 py-1.5 rounded-lg cursor-pointer disabled:opacity-40"
                              >
                                Proferir Decisão
                              </button>
                            </div>
                          </form>
                        )}
                      </div>
                    )
                  )}

                  {/* Recurso (Art. 95.º — 7 dias úteis) */}
                  {selectedCase.estado === 'AGUARDANDO_RECURSO' && selectedCase.recurso && (
                    <div className="bg-[#10233f] border border-blue-800/70 rounded-xl p-3 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-blue-200">
                          Prazo de Recurso (Art. 95.º · 7 dias úteis até{' '}
                          {selectedCase.recurso.prazoLimite7DiasUteis.slice(0, 10)})
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#0b192c] border border-blue-700 text-blue-300">
                          {selectedCase.recurso.interposto
                            ? `Recurso: ${selectedCase.recurso.decisaoRecurso || 'PENDENTE'}`
                            : 'Sem recurso interposto'}
                        </span>
                      </div>

                      {selectedCase.recurso.interposto && selectedCase.recurso.fundamentacao && (
                        <div className="bg-[#0b192c] p-2.5 rounded-lg border border-blue-900/40 text-slate-200">
                          {selectedCase.recurso.fundamentacao}
                        </div>
                      )}

                      {!selectedCase.recurso.interposto && !isReadOnly && (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <input
                            type="text"
                            value={appealText}
                            onChange={(e) => setAppealText(e.target.value)}
                            placeholder="Fundamentação do recurso *"
                            className="sm:col-span-2 bg-[#0b192c] border border-blue-800 rounded-lg px-2.5 py-1.5 text-white"
                          />
                          <div className="flex gap-1.5">
                            <input
                              type="text"
                              value={appealDocRef}
                              onChange={(e) => setAppealDocRef(e.target.value)}
                              placeholder="Ref. petição"
                              className="bg-[#0b192c] border border-blue-800 rounded-lg px-2 py-1.5 text-white flex-1"
                            />
                            <button
                              type="button"
                              disabled={busy || !appealText.trim()}
                              onClick={() => void handleAppealAction('INTERPOR')}
                              className="bg-blue-600 hover:bg-blue-500 text-white font-bold px-3 rounded-lg cursor-pointer disabled:opacity-50"
                            >
                              Interpor Recurso
                            </button>
                          </div>
                        </div>
                      )}

                      {selectedCase.recurso.interposto &&
                        selectedCase.recurso.decisaoRecurso === 'PENDENTE' &&
                        isDirector && (
                          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-1 border-t border-blue-900/40">
                            <select
                              value={appealRuling}
                              onChange={(e) =>
                                setAppealRuling(
                                  e.target.value as
                                    | 'IMPROCEDENTE'
                                    | 'PROVIDO_REVOGADO'
                                    | 'PROVIDO_ATENUADO'
                                )
                              }
                              className="bg-[#0b192c] border border-blue-800 rounded-lg px-2 py-1.5 text-white"
                            >
                              <option value="IMPROCEDENTE">Improcedente (Mantém)</option>
                              <option value="PROVIDO_ATENUADO">Provido · Atenuar</option>
                              <option value="PROVIDO_REVOGADO">Provido · Revogar</option>
                            </select>
                            {appealRuling === 'PROVIDO_ATENUADO' && (
                              <>
                                <select
                                  value={appealNewType}
                                  onChange={(e) => {
                                    const t = e.target.value as DisciplinarySanctionType;
                                    setAppealNewType(t);
                                    const sp = allowedSanctionsForSelected.find(
                                      (x) => x.sancaoTipo === t
                                    );
                                    if (sp) setAppealNewDays(sp.minDays);
                                  }}
                                  className="bg-[#0b192c] border border-blue-800 rounded-lg px-2 py-1.5 text-white"
                                >
                                  {allowedSanctionsForSelected.map((sp) => (
                                    <option key={sp.sancaoTipo} value={sp.sancaoTipo}>
                                      {sp.label}
                                    </option>
                                  ))}
                                </select>
                                {appealNewType !== 'ADMOESTACAO' && appealAttenuateSpec && (
                                  <input
                                    type="number"
                                    min={appealAttenuateSpec.minDays}
                                    max={appealAttenuateSpec.maxDays}
                                    value={appealNewDays}
                                    onChange={(e) => setAppealNewDays(Number(e.target.value))}
                                    className="bg-[#0b192c] border border-blue-800 rounded-lg px-2 py-1.5 text-white font-mono"
                                  />
                                )}
                              </>
                            )}
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleAppealAction('DECIDIR')}
                              className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold px-3 py-1.5 rounded-lg cursor-pointer"
                            >
                              Deliberar Recurso
                            </button>
                          </div>
                        )}
                    </div>
                  )}
                </div>
              )}

              {detailSubTab === 'EXECUCAO_SAUDE' && (
                <div className="space-y-4">
                  {/* Iniciar Execução */}
                  {selectedCase.estado === 'AGUARDANDO_RECURSO' && !isReadOnly && (
                    <div className="bg-[#10233f] border border-blue-900/50 rounded-xl p-3 space-y-2.5">
                      <div className="font-bold text-white">Execução da Sanção</div>
                      {!execGateForSelected?.allowed && (
                        <div className="text-amber-300 bg-amber-950/60 border border-amber-800/60 rounded-lg px-3 py-2">
                          {execGateForSelected?.reason}
                        </div>
                      )}

                      {selectedCase.sancaoTipo === 'ISOLAMENTO_CELA' && (
                        <div className="space-y-1.5">
                          <label className="text-[11px] font-bold text-slate-300 block">
                            Cela de Isolamento Disciplinar (ISOLAMENTO_DISCIPLINAR c/ vaga) *
                          </label>
                          {compatibleIsolationCells.length === 0 ? (
                            <div className="text-rose-300">
                              Sem cela de isolamento disciplinar com vaga disponível nesta unidade.
                            </div>
                          ) : (
                            <select
                              value={selectedIsoCellKey}
                              onChange={(e) => setSelectedIsoCellKey(e.target.value)}
                              className="w-full bg-[#0b192c] border border-blue-800 rounded-lg px-2.5 py-1.5 text-white"
                            >
                              <option value="">Selecionar cela disciplinar...</option>
                              {compatibleIsolationCells.map((c) => (
                                <option
                                  key={`${c.pavilionId}::${c.blockId}::${c.cellId}`}
                                  value={`${c.pavilionId}::${c.blockId}::${c.cellId}`}
                                >
                                  {c.pavilionName} · {c.blockName} · Cela {c.cellCode} ({c.freeSpots} vaga(s))
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                      )}

                      <div className="flex justify-end">
                        <button
                          type="button"
                          disabled={
                            busy ||
                            !execGateForSelected?.allowed ||
                            (selectedCase.sancaoTipo === 'ISOLAMENTO_CELA' && !selectedIsoCellKey)
                          }
                          onClick={() => void handleStartExecution()}
                          className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-4 py-1.5 rounded-lg cursor-pointer disabled:opacity-40"
                        >
                          Iniciar Execução da Sanção
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Sanção em Execução + Saída Manual Obrigatória */}
                  {selectedCase.estado === 'SANCAO_EM_EXECUCAO' && (
                    <div className="bg-[#10233f] border border-rose-800/50 rounded-xl p-3 space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <div>
                          <span className="text-[10px] text-slate-400">Sanção:</span>
                          <div className="text-white font-bold">
                            {selectedCase.sancaoTipo
                              ? DISCIPLINARY_SANCTION_LABELS[selectedCase.sancaoTipo]
                              : '—'}
                          </div>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400">Início / Fim Previsto:</span>
                          <div className="font-mono text-amber-300">
                            {selectedCase.sancaoInicio?.slice(0, 10)} →{' '}
                            {selectedCase.sancaoFimPrevisto?.slice(0, 10)}
                          </div>
                        </div>
                        {selectedCase.isolamentoCela && (
                          <div>
                            <span className="text-[10px] text-slate-400">Cela Disciplinar:</span>
                            <div className="text-white font-semibold">
                              {selectedCase.isolamentoCela.pavilionName} · Cela{' '}
                              {selectedCase.isolamentoCela.cellCode}
                            </div>
                          </div>
                        )}
                      </div>

                      {!isReadOnly && (
                        <form
                          onSubmit={handleCompleteExecution}
                          className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-blue-900/40"
                        >
                          <input
                            type="text"
                            value={completeReason}
                            onChange={(e) => setCompleteReason(e.target.value)}
                            placeholder="Termo/motivo de conclusão ou saída da cela disciplinar *"
                            className="flex-1 bg-[#0b192c] border border-blue-800 rounded-lg px-2.5 py-1.5 text-white"
                            required
                          />
                          <button
                            type="submit"
                            disabled={busy || !completeReason.trim()}
                            className="bg-blue-600 hover:bg-blue-500 text-white font-bold px-4 py-1.5 rounded-lg cursor-pointer disabled:opacity-50"
                          >
                            Confirmar Conclusão / Saída
                          </button>
                        </form>
                      )}
                    </div>
                  )}

                  {/* Tarefas Diárias Obrigatórias da Saúde (Art. 135.º NEP) — sem expor notas clínicas */}
                  {selectedCase.sancaoTipo === 'ISOLAMENTO_CELA' && (
                    <div className="bg-[#10233f] border border-blue-900/50 rounded-xl p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-white flex items-center gap-1.5">
                          <HeartPulse className="w-4 h-4 text-rose-400" />
                          <span>Assistência Diária Obrigatória em Isolamento (Art. 135.º NEP)</span>
                        </span>
                        <span className="font-mono text-slate-300">
                          {healthTasks.filter((t) => t.status === 'REALIZADA').length}/
                          {healthTasks.length} concluídas
                        </span>
                      </div>
                      {healthTasks.length === 0 ? (
                        <div className="text-slate-400">
                          Tarefas diárias criadas automaticamente no início da execução do isolamento.
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          {healthTasks.map((t) => (
                            <div
                              key={t.taskId}
                              className="bg-[#0b192c] border border-blue-900/40 rounded-lg px-2.5 py-2 flex items-center justify-between gap-2"
                            >
                              <div>
                                <span className="font-mono font-bold text-white">
                                  Dia {t.diaNumero} · {t.dataPrevista}
                                </span>
                                {t.status === 'REALIZADA' && (
                                  <div className="text-[10px] text-emerald-300">
                                    {t.profissionalNome} · {t.assistenciaAt?.slice(0, 16).replace('T', ' ')}
                                  </div>
                                )}
                              </div>
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                                  t.status === 'REALIZADA'
                                    ? 'bg-emerald-950 text-emerald-300 border border-emerald-700'
                                    : 'bg-amber-950 text-amber-300 border border-amber-700'
                                }`}
                              >
                                {t.status}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {detailSubTab === 'HISTORICO_DOCS' && (
                <div className="space-y-4">
                  {/* Anexar Documento */}
                  {(selectedCase.estado === 'AUTO_NOTICIA' ||
                    selectedCase.estado === 'INSTRUCAO_DEFESA') &&
                    !isReadOnly && (
                      <div className="bg-[#10233f] border border-blue-900/50 rounded-xl p-3 flex flex-wrap gap-2">
                        <input
                          type="text"
                          value={docTitulo}
                          onChange={(e) => setDocTitulo(e.target.value)}
                          placeholder="Título documento"
                          className="bg-[#0b192c] border border-blue-800 rounded-lg px-2.5 py-1.5 text-white flex-1 min-w-[140px]"
                        />
                        <select
                          value={docTipo}
                          onChange={(e) => setDocTipo(e.target.value as DisciplinaryDocumentRef['tipo'])}
                          className="bg-[#0b192c] border border-blue-800 rounded-lg px-2.5 py-1.5 text-white"
                        >
                          <option value="PROVA">Prova</option>
                          <option value="AUDICAO">Audição</option>
                          <option value="AUTO_RECUSA">Auto Recusa</option>
                          <option value="DESPACHO">Despacho</option>
                          <option value="RECURSO">Recurso</option>
                        </select>
                        <input
                          type="text"
                          value={docRef}
                          onChange={(e) => setDocRef(e.target.value)}
                          placeholder="Referência"
                          className="bg-[#0b192c] border border-blue-800 rounded-lg px-2.5 py-1.5 text-white w-36"
                        />
                        <button
                          type="button"
                          disabled={busy || !docTitulo.trim() || !docRef.trim()}
                          onClick={() =>
                            void handleInstructAction({
                              addDocument: {
                                titulo: docTitulo.trim(),
                                tipo: docTipo,
                                ref: docRef.trim()
                              }
                            })
                          }
                          className="bg-blue-600 hover:bg-blue-500 text-white font-bold px-3 py-1.5 rounded-lg cursor-pointer disabled:opacity-50"
                        >
                          Anexar
                        </button>
                      </div>
                    )}

                  <div className="bg-[#10233f] border border-blue-900/50 rounded-xl p-3 space-y-2">
                    <div className="font-bold text-white flex items-center gap-1.5">
                      <FileText className="w-4 h-4 text-blue-300" />
                      <span>Documentos ({selectedCase.documentos.length})</span>
                    </div>
                    {selectedCase.documentos.map((d) => (
                      <div
                        key={d.docId}
                        className="bg-[#0b192c] rounded-lg px-2.5 py-2 border border-blue-900/40 flex items-center justify-between gap-2"
                      >
                        <div>
                          <strong className="text-white">{d.titulo}</strong>{' '}
                          <span className="text-[10px] text-blue-300">[{d.tipo}]</span>
                        </div>
                        <span className="font-mono text-[10px] text-slate-400">
                          {d.ref} · {d.criadoPorNome}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="bg-[#10233f] border border-blue-900/50 rounded-xl p-3 space-y-2">
                    <div className="font-bold text-white">
                      Histórico de Estados ({selectedCase.historicoEstados.length})
                    </div>
                    {selectedCase.historicoEstados.map((h, idx) => (
                      <div
                        key={idx}
                        className="bg-[#0b192c] rounded-lg px-2.5 py-2 border border-blue-900/40"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-blue-200">
                            {h.estadoAnterior ? `${h.estadoAnterior} → ` : ''}
                            {h.estadoNovo}
                          </span>
                          <span className="font-mono text-[10px] text-slate-400">
                            {h.at.slice(0, 16).replace('T', ' ')} · {h.userName}
                          </span>
                        </div>
                        <div className="text-slate-300 mt-0.5">
                          {h.motivo}
                          {h.docRef ? ` · Ref: ${h.docRef}` : ''}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
