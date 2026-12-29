import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  Building2,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  FileCheck,
  Hospital,
  Lock,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Truck,
  UserPlus,
  Users,
  X
} from 'lucide-react';
import type {
  DailyConductionBadge,
  EscortRiskLevel,
  ExternalConductionEquipment,
  ExternalConductionRecord,
  ExternalConductionType,
  ExternalConductionVehicle,
  Inmate,
  NationalInmateIndexItem,
  PnapUser,
  ProvinceId
} from '../../types/pnap';
import { pnapStore } from '../../services/pnapStore';
import {
  ApiClientError,
  assignEscortExternalConductionViaApi,
  authorizeExternalConductionViaApi,
  cancelExternalConductionViaApi,
  concludeExternalConductionViaApi,
  createExternalConductionViaApi,
  departExternalConductionViaApi,
  fetchExternalConductionsViaApi,
  fetchInmateByIdViaApi,
  hospitalizeExternalConductionViaApi,
  registerExternalConductionEscapeViaApi,
  registerHospitalGuardShiftViaApi
} from '../../services/apiClient';
import {
  DAILY_CONDUCTION_BADGE_LABELS,
  DILIGENCE_RESULT_PRESETS,
  ESCORT_RISK_LABELS,
  EXTERNAL_CONDUCTION_STATUS_LABELS,
  EXTERNAL_CONDUCTION_TYPE_LABELS,
  canAuthorizeExternalConduction,
  canCreateExternalConduction,
  computeDailyConductionBadge,
  validateExternalConductionSubmission
} from '../../utils/externalConductionEngine';
import { canRegisterEscapeAndAlert } from '../../utils/exitWorkflow';
import { getAllowedFurCapabilities } from '../../utils/furStateMachine';
import { InmateSmartFinder } from '../shared/InmateSmartFinder';

interface ExternalConductionsPanelProps {
  provinceId: ProvinceId;
  currentUser: PnapUser;
  apiActive?: boolean;
  onOpenInmateDossierTab?: (
    inmateId: string,
    tab: 'profile' | 'legal' | 'health' | 'rehabilitation' | 'disciplinary'
  ) => void;
  onConductionChanged?: () => void;
}

type ConductionSubTab = 'daily' | 'create';
type DailyFilter = 'TODAY_ACTIVE' | 'ALL' | 'PENDING_OUT' | 'ON_ROAD' | 'CLOSED';

function toLocalDateTimeInput(offsetHours: number): string {
  const d = new Date(Date.now() + offsetHours * 3600000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

function formatDateTimeShort(iso?: string): string {
  if (!iso) return '—';
  const clean = iso.replace('T', ' ');
  return clean.length >= 16 ? clean.slice(0, 16) : clean;
}

function getDailyBadgeClasses(badge: DailyConductionBadge): string {
  switch (badge) {
    case 'RASCUNHO':
      return 'bg-slate-900 text-slate-200 border-slate-700';
    case 'AGUARDANDO_SAIDA':
      return 'bg-sky-950 text-sky-300 border-sky-700/80';
    case 'NA_RUA':
      return 'bg-amber-950 text-amber-300 border-amber-700/80';
    case 'HOSPITALIZADO':
      return 'bg-violet-950 text-violet-300 border-violet-700/80';
    case 'ATRASO_RETORNO':
      return 'bg-rose-950 text-rose-300 border-rose-600';
    case 'CONCLUIDA':
      return 'bg-emerald-950 text-emerald-300 border-emerald-700/80';
    case 'EVADIDO_PERCURSO':
      return 'bg-rose-950 text-rose-200 border-rose-500';
    case 'CANCELADA':
      return 'bg-slate-900 text-slate-400 border-slate-700';
  }
}

export const ExternalConductionsPanel: React.FC<ExternalConductionsPanelProps> = ({
  provinceId,
  currentUser,
  apiActive = false,
  onOpenInmateDossierTab,
  onConductionChanged
}) => {
  const [subTab, setSubTab] = useState<ConductionSubTab>('daily');
  const [dailyFilter, setDailyFilter] = useState<DailyFilter>('TODAY_ACTIVE');
  const [storeTick, setStoreTick] = useState(0);
  const refreshSeqRef = useRef(0);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Formulário Nova Condução Externa
  const [selectedInmates, setSelectedInmates] = useState<Inmate[]>([]);
  const [hydratingInmate, setHydratingInmate] = useState(false);
  const [tipo, setTipo] = useState<ExternalConductionType>('DILIGENCIA_JUDICIAL');
  const [urgencia, setUrgencia] = useState(false);
  const [medicalPostAttestedBy, setMedicalPostAttestedBy] = useState('');
  const [destinoEntidade, setDestinoEntidade] = useState('');
  const [documentoRequisitorioRef, setDocumentoRequisitorioRef] = useState('');
  const [documentoRequisitorioFileUrl, setDocumentoRequisitorioFileUrl] = useState('');
  const [dataHoraSaidaPrevista, setDataHoraSaidaPrevista] = useState(() => toLocalDateTimeInput(26));
  const [dataHoraRetornoPrevista, setDataHoraRetornoPrevista] = useState(() =>
    toLocalDateTimeInput(31)
  );
  const [nivelRiscoEscolta, setNivelRiscoEscolta] = useState<EscortRiskLevel>('MEDIO');
  const [despAcionada, setDespAcionada] = useState(false);
  const [chefeEscoltaId, setChefeEscoltaId] = useState('');
  const [chefeEscoltaCustomName, setChefeEscoltaCustomName] = useState('');
  const [agentesEscoltaIds, setAgentesEscoltaIds] = useState<string[]>([]);
  const [customAgentName, setCustomAgentName] = useState('');
  const [viaturas, setViaturas] = useState<ExternalConductionVehicle[]>([
    { matricula: '', tipo: 'Carrinha Celular PNAP' }
  ]);
  const [equipamento, setEquipamento] = useState<ExternalConductionEquipment>({
    armas: 'Pistola regulamentar 9mm + coletes balísticos',
    algemas: 1,
    radios: 'Canal Tático PNAP-02',
    coletes: 2,
    k9: false,
    notas: ''
  });
  const [separacaoViaturaConfirmada, setSeparacaoViaturaConfirmada] = useState(false);

  // Overlays operacionais da Portaria / Ordem Interna
  const [hospitalizeTarget, setHospitalizeTarget] = useState<ExternalConductionRecord | null>(null);
  const [hospUnitName, setHospUnitName] = useState('');
  const [hospRef, setHospRef] = useState('');
  const [hospTurnoLabel, setHospTurnoLabel] = useState('Turno 1 (08h00–20h00)');
  const [hospAgentIds, setHospAgentIds] = useState<string[]>([]);
  const [hospCustomAgent, setHospCustomAgent] = useState('');
  const [hospNotes, setHospNotes] = useState('');

  const [shiftTarget, setShiftTarget] = useState<ExternalConductionRecord | null>(null);
  const [shiftTurnoLabel, setShiftTurnoLabel] = useState('Turno Noturno (20h00–08h00)');
  const [shiftAgentIds, setShiftAgentIds] = useState<string[]>([]);
  const [shiftCustomAgent, setShiftCustomAgent] = useState('');
  const [shiftNotes, setShiftNotes] = useState('');

  const [returnTarget, setReturnTarget] = useState<ExternalConductionRecord | null>(null);
  const [resultadoDiligencia, setResultadoDiligencia] = useState(DILIGENCE_RESULT_PRESETS[0]);
  const [personalSearchConfirmed, setPersonalSearchConfirmed] = useState(false);
  const [judicialSituationChanged, setJudicialSituationChanged] = useState(false);
  const [returnNotes, setReturnNotes] = useState('');

  const [escapeTarget, setEscapeTarget] = useState<ExternalConductionRecord | null>(null);
  const [escapedFurIds, setEscapedFurIds] = useState<string[]>([]);
  const [escapeLocation, setEscapeLocation] = useState('');
  const [escapeCircumstances, setEscapeCircumstances] = useState('');

  const [cancelTarget, setCancelTarget] = useState<ExternalConductionRecord | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  const [assignEscortTarget, setAssignEscortTarget] = useState<ExternalConductionRecord | null>(null);
  const [assignChiefId, setAssignChiefId] = useState('');
  const [assignAgentIds, setAssignAgentIds] = useState<string[]>([]);
  const [assignVehiclePlate, setAssignVehiclePlate] = useState('');
  const [assignVehicleType, setAssignVehicleType] = useState('Ambulância / Viatura PNAP');

  const [printGuideTarget, setPrintGuideTarget] = useState<ExternalConductionRecord | null>(null);

  useEffect(() => {
    return pnapStore.subscribe(() => setStoreTick((t) => t + 1));
  }, []);

  const refreshConductions = async () => {
    const seq = ++refreshSeqRef.current;
    if (!apiActive) return;
    setLoading(true);
    try {
      const res = await fetchExternalConductionsViaApi({
        ...(currentUser.assignments.role === 'CENTRAL_ADMIN' ? { provinceId } : {})
      });
      if (seq !== refreshSeqRef.current) return;
      pnapStore.syncLiveExternalConductions(res.conductions);
    } catch (err) {
      if (seq !== refreshSeqRef.current) return;
      setFeedback({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : 'Falha ao carregar conduções externas do servidor.'
      });
    } finally {
      if (seq === refreshSeqRef.current) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    void refreshConductions();
  }, [apiActive, provinceId, currentUser.uid]);

  const effectiveEstablishmentId =
    selectedInmates[0]?.establishmentId || currentUser.assignments.assignedEstablishmentId;

  const staffCandidates = useMemo(
    () => pnapStore.getEscortStaffCandidates(provinceId, effectiveEstablishmentId),
    [provinceId, effectiveEstablishmentId, storeTick]
  );

  useEffect(() => {
    if (!chefeEscoltaId && staffCandidates.length > 0) {
      setChefeEscoltaId(staffCandidates[0].uid);
    }
  }, [staffCandidates, chefeEscoltaId]);

  const allConductions = pnapStore.getExternalConductions(currentUser, provinceId);

  const todayPrefix = new Date().toISOString().split('T')[0];

  const filteredConductions = useMemo(() => {
    return allConductions.filter((c) => {
      if (dailyFilter === 'ALL') return true;
      if (dailyFilter === 'PENDING_OUT') {
        return c.status === 'RASCUNHO' || c.status === 'AUTORIZADA';
      }
      if (dailyFilter === 'ON_ROAD') {
        return c.status === 'EM_CONDUCAO' || c.status === 'INTERNADO_HOSPITAL';
      }
      if (dailyFilter === 'CLOSED') {
        return (
          c.status === 'CONCLUIDA' ||
          c.status === 'EVADIDO_PERCURSO' ||
          c.status === 'CANCELADA'
        );
      }
      // TODAY_ACTIVE: todas ativas + as de hoje
      const isOpen =
        c.status === 'RASCUNHO' ||
        c.status === 'AUTORIZADA' ||
        c.status === 'EM_CONDUCAO' ||
        c.status === 'INTERNADO_HOSPITAL';
      const isToday = c.dataHoraSaidaPrevista.startsWith(todayPrefix);
      return isOpen || isToday;
    });
  }, [allConductions, dailyFilter, todayPrefix]);

  const counts = useMemo(() => {
    let aguardam = 0;
    let naRua = 0;
    let hospital = 0;
    let atraso = 0;
    allConductions.forEach((c) => {
      const b = computeDailyConductionBadge(c);
      if (b === 'RASCUNHO' || b === 'AGUARDANDO_SAIDA') aguardam += 1;
      if (b === 'NA_RUA') naRua += 1;
      if (b === 'HOSPITALIZADO') hospital += 1;
      if (b === 'ATRASO_RETORNO') atraso += 1;
    });
    return { aguardam, naRua, hospital, atraso };
  }, [allConductions]);

  const createPermission = useMemo(
    () => canCreateExternalConduction(currentUser, provinceId, effectiveEstablishmentId),
    [currentUser, provinceId, effectiveEstablishmentId]
  );

  const resolveStaffLabel = (idOrName: string): string => {
    const found = staffCandidates.find((s) => s.uid === idOrName);
    return found ? `${found.rank} ${found.fullName}` : idOrName;
  };

  const validationPreview = useMemo(() => {
    return validateExternalConductionSubmission({
      inmates: selectedInmates,
      existingConductions: allConductions,
      input: {
        tipo,
        urgencia,
        medicalPostAttestedBy: medicalPostAttestedBy.trim() || undefined,
        destinoEntidade,
        documentoRequisitorioRef: documentoRequisitorioRef.trim() || undefined,
        dataHoraSaidaPrevista,
        dataHoraRetornoPrevista,
        nivelRiscoEscolta,
        despAcionada,
        chefeEscoltaId:
          chefeEscoltaId === '__CUSTOM__' ? chefeEscoltaCustomName.trim() : chefeEscoltaId,
        agentesEscoltaIds,
        viaturas,
        armamentoEquipamento: equipamento,
        separacaoViaturaConfirmada
      }
    });
  }, [
    selectedInmates,
    allConductions,
    tipo,
    urgencia,
    medicalPostAttestedBy,
    destinoEntidade,
    documentoRequisitorioRef,
    dataHoraSaidaPrevista,
    dataHoraRetornoPrevista,
    nivelRiscoEscolta,
    despAcionada,
    chefeEscoltaId,
    chefeEscoltaCustomName,
    agentesEscoltaIds,
    viaturas,
    equipamento,
    separacaoViaturaConfirmada
  ]);

  const handleAddInmate = async (item: NationalInmateIndexItem) => {
    if (selectedInmates.some((s) => s.inmateId === item.inmateId)) {
      setFeedback({ type: 'err', text: `${item.fullName} já foi adicionado ao grupo da escolta.` });
      return;
    }
    setFeedback(null);
    let resolved: Inmate | undefined = pnapStore
      .getInmates()
      .find((i) => i.inmateId === item.inmateId);

    if (apiActive) {
      setHydratingInmate(true);
      try {
        const res = await fetchInmateByIdViaApi(item.inmateId);
        resolved = res.inmate;
      } catch {
        // usa cópia local se falhar
      } finally {
        setHydratingInmate(false);
      }
    }

    if (!resolved) {
      setFeedback({
        type: 'err',
        text: `Não foi possível carregar os dados completos da FUR ${item.matricula}.`
      });
      return;
    }

    const furCaps = getAllowedFurCapabilities(resolved);
    if (!furCaps.canStartConduction) {
      setFeedback({
        type: 'err',
        text:
          furCaps.blockedActionReason ||
          `Recluso ${item.matricula} em estado ${furCaps.furStatus} não pode iniciar condução externa.`
      });
      return;
    }

    setSelectedInmates((prev) => {
      const next = [...prev, resolved!];
      setEquipamento((eq) => ({
        ...eq,
        algemas: Math.max(eq.algemas, next.length)
      }));
      return next;
    });
  };

  const handleRemoveInmate = (inmateId: string) => {
    setSelectedInmates((prev) => prev.filter((i) => i.inmateId !== inmateId));
  };

  const toggleAgentId = (
    id: string,
    list: string[],
    setter: React.Dispatch<React.SetStateAction<string[]>>
  ) => {
    setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  const handleAddCustomAgent = () => {
    const clean = customAgentName.trim();
    if (!clean) return;
    if (!agentesEscoltaIds.includes(clean)) {
      setAgentesEscoltaIds((prev) => [...prev, clean]);
    }
    setCustomAgentName('');
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createPermission.allowed) {
      setFeedback({ type: 'err', text: createPermission.reason });
      return;
    }
    if (!validationPreview.valid) {
      setFeedback({ type: 'err', text: validationPreview.blockedReasons[0] });
      return;
    }

    const effectiveChiefId =
      chefeEscoltaId === '__CUSTOM__' ? chefeEscoltaCustomName.trim() : chefeEscoltaId;
    const effectiveChiefName =
      chefeEscoltaId === '__CUSTOM__'
        ? chefeEscoltaCustomName.trim()
        : resolveStaffLabel(effectiveChiefId);
    const agentNames = agentesEscoltaIds.map(resolveStaffLabel);

    const payload = {
      furIds: selectedInmates.map((i) => i.inmateId),
      tipo,
      urgencia,
      medicalPostAttestedBy:
        tipo === 'SAUDE_EXTERNA' && urgencia ? medicalPostAttestedBy.trim() || undefined : undefined,
      destinoEntidade: destinoEntidade.trim(),
      documentoRequisitorioRef: documentoRequisitorioRef.trim() || undefined,
      documentoRequisitorioFileUrl: documentoRequisitorioFileUrl.trim() || undefined,
      dataHoraSaidaPrevista,
      dataHoraRetornoPrevista,
      nivelRiscoEscolta,
      despAcionada: nivelRiscoEscolta === 'ALTO_DESP' ? despAcionada : false,
      chefeEscoltaId: effectiveChiefId,
      chefeEscoltaName: effectiveChiefName,
      agentesEscoltaIds,
      agentesEscoltaNames: agentNames,
      viaturas: viaturas
        .filter((v) => v.matricula.trim() && v.tipo.trim())
        .map((v) => ({ matricula: v.matricula.trim().toUpperCase(), tipo: v.tipo.trim() })),
      armamentoEquipamento: equipamento,
      separacaoViaturaConfirmada
    };

    setBusy(true);
    setFeedback(null);
    try {
      if (apiActive) {
        const res = await createExternalConductionViaApi(payload);
        pnapStore.upsertLiveExternalConduction(res.conduction);
        setFeedback({
          type: 'ok',
          text: `Ordem de condução criada em RASCUNHO (${res.conduction.furIds.length} FUR). Aguarda homologação da Segurança/Direção.`
        });
      } else {
        const res = pnapStore.createExternalConductionOffline(currentUser, payload);
        if (!res.success) {
          setFeedback({ type: 'err', text: res.message });
          return;
        }
        setFeedback({ type: 'ok', text: res.message });
      }
      setSelectedInmates([]);
      setDestinoEntidade('');
      setDocumentoRequisitorioRef('');
      setDocumentoRequisitorioFileUrl('');
      setMedicalPostAttestedBy('');
      setSeparacaoViaturaConfirmada(false);
      setSubTab('daily');
      onConductionChanged?.();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Erro ao criar ordem de condução externa.'
      });
    } finally {
      setBusy(false);
    }
  };

  const handleAuthorize = async (cond: ExternalConductionRecord) => {
    const authPerm = canAuthorizeExternalConduction(currentUser, cond.provinceId, cond.establishmentId);
    if (!authPerm.allowed) {
      setFeedback({ type: 'err', text: authPerm.reason });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      if (apiActive) {
        const res = await authorizeExternalConductionViaApi(cond.conducaoId);
        pnapStore.upsertLiveExternalConduction(res.conduction);
        setFeedback({
          type: 'ok',
          text: `Escolta homologada (${cond.destinoEntidade}). Pronta para saída na Portaria.`
        });
      } else {
        const res = pnapStore.authorizeExternalConductionOffline(currentUser, cond.conducaoId);
        if (!res.success) {
          setFeedback({ type: 'err', text: res.message });
          return;
        }
        setFeedback({ type: 'ok', text: res.message });
      }
      onConductionChanged?.();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Erro ao autorizar escolta.'
      });
    } finally {
      setBusy(false);
    }
  };

  const handleDepart = async (cond: ExternalConductionRecord) => {
    setBusy(true);
    setFeedback(null);
    try {
      if (apiActive) {
        const res = await departExternalConductionViaApi(cond.conducaoId);
        pnapStore.upsertLiveExternalConduction(res.conduction);
        res.inmates.forEach((inm) => pnapStore.upsertLiveInmate(inm));
        setFeedback({
          type: 'ok',
          text: `Saída na Portaria registada (${res.conduction.guideNumber || cond.conducaoId}). Cela reservada e efetivo preservado.`
        });
      } else {
        const res = pnapStore.departExternalConductionOffline(currentUser, cond.conducaoId);
        if (!res.success) {
          setFeedback({ type: 'err', text: res.message });
          return;
        }
        setFeedback({ type: 'ok', text: res.message });
      }
      onConductionChanged?.();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Erro ao registar saída na Portaria.'
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitHospitalize = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hospitalizeTarget) return;
    const allIds = Array.from(
      new Set([
        ...hospAgentIds,
        ...(hospCustomAgent.trim() ? [hospCustomAgent.trim()] : [])
      ])
    );
    if (allIds.length === 0) {
      setFeedback({
        type: 'err',
        text: 'Atribua pelo menos um agente para a guarda hospitalar permanente.'
      });
      return;
    }
    const payload = {
      hospitalUnitName: hospUnitName.trim() || hospitalizeTarget.destinoEntidade,
      hospitalAdmissionRef: hospRef.trim() || undefined,
      agentesGuardaHospitalIds: allIds,
      agentesGuardaHospitalNames: allIds.map(resolveStaffLabel),
      turnoLabel: hospTurnoLabel.trim() || 'Turno Inicial de Guarda Hospitalar',
      notes: hospNotes.trim() || undefined
    };

    setBusy(true);
    setFeedback(null);
    try {
      if (apiActive) {
        const res = await hospitalizeExternalConductionViaApi(hospitalizeTarget.conducaoId, payload);
        pnapStore.upsertLiveExternalConduction(res.conduction);
        res.inmates.forEach((inm) => pnapStore.upsertLiveInmate(inm));
      } else {
        const res = pnapStore.hospitalizeExternalConductionOffline(
          currentUser,
          hospitalizeTarget.conducaoId,
          payload
        );
        if (!res.success) {
          setFeedback({ type: 'err', text: res.message });
          return;
        }
      }
      setFeedback({
        type: 'ok',
        text: `Internamento hospitalar registado em ${payload.hospitalUnitName} com guarda permanente ativa.`
      });
      setHospitalizeTarget(null);
      setHospAgentIds([]);
      setHospCustomAgent('');
      setHospNotes('');
      onConductionChanged?.();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Erro ao registar internamento hospitalar.'
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shiftTarget) return;
    const allIds = Array.from(
      new Set([
        ...shiftAgentIds,
        ...(shiftCustomAgent.trim() ? [shiftCustomAgent.trim()] : [])
      ])
    );
    if (!shiftTurnoLabel.trim() || allIds.length === 0) {
      setFeedback({ type: 'err', text: 'Indique o turno e os agentes de rendição.' });
      return;
    }
    const payload = {
      turnoLabel: shiftTurnoLabel.trim(),
      agentesGuardaHospitalIds: allIds,
      agentesGuardaHospitalNames: allIds.map(resolveStaffLabel),
      notes: shiftNotes.trim() || undefined
    };
    setBusy(true);
    setFeedback(null);
    try {
      if (apiActive) {
        const res = await registerHospitalGuardShiftViaApi(shiftTarget.conducaoId, payload);
        pnapStore.upsertLiveExternalConduction(res.conduction);
      } else {
        const res = pnapStore.registerHospitalGuardShiftOffline(
          currentUser,
          shiftTarget.conducaoId,
          payload
        );
        if (!res.success) {
          setFeedback({ type: 'err', text: res.message });
          return;
        }
      }
      setFeedback({ type: 'ok', text: `Turno de rendição (${payload.turnoLabel}) registado.` });
      setShiftTarget(null);
      setShiftAgentIds([]);
      setShiftCustomAgent('');
      setShiftNotes('');
      onConductionChanged?.();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Erro ao registar turno de rendição.'
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!returnTarget) return;
    if (!personalSearchConfirmed) {
      setFeedback({
        type: 'err',
        text: 'Bloqueio Portaria: Confirme a revista pessoal à reentrada para concluir o regresso.'
      });
      return;
    }
    if (!resultadoDiligencia.trim()) {
      setFeedback({ type: 'err', text: 'Indique o resultado da diligência ou consulta.' });
      return;
    }
    const payload = {
      resultadoDiligencia: resultadoDiligencia.trim(),
      personalSearchOnReturnConfirmed: true,
      judicialSituationChanged,
      returnNotes: returnNotes.trim() || undefined
    };

    setBusy(true);
    setFeedback(null);
    try {
      if (apiActive) {
        const res = await concludeExternalConductionViaApi(returnTarget.conducaoId, payload);
        pnapStore.upsertLiveExternalConduction(res.conduction);
        res.inmates.forEach((inm) => pnapStore.upsertLiveInmate(inm));
      } else {
        const res = pnapStore.concludeExternalConductionOffline(
          currentUser,
          returnTarget.conducaoId,
          payload
        );
        if (!res.success) {
          setFeedback({ type: 'err', text: res.message });
          return;
        }
      }
      setFeedback({
        type: 'ok',
        text: `Regresso confirmado na Portaria (${returnTarget.guideNumber || returnTarget.conducaoId}). FUR(s) repostas em ATIVO_NA_UNIDADE.`
      });
      setReturnTarget(null);
      setPersonalSearchConfirmed(false);
      setJudicialSituationChanged(false);
      setReturnNotes('');
      onConductionChanged?.();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Erro ao confirmar regresso na Portaria.'
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitEscape = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!escapeTarget) return;
    if (escapedFurIds.length === 0) {
      setFeedback({ type: 'err', text: 'Selecione pelo menos uma FUR evadida no percurso.' });
      return;
    }
    if (!escapeLocation.trim() || !escapeCircumstances.trim()) {
      setFeedback({
        type: 'err',
        text: 'Informe o local exato do percurso e as circunstâncias da evasão.'
      });
      return;
    }
    const payload = {
      escapedFurIds,
      occurredAt: new Date().toISOString().slice(0, 16),
      exactLocation: escapeLocation.trim(),
      circumstancesAndMeans: escapeCircumstances.trim()
    };

    setBusy(true);
    setFeedback(null);
    try {
      if (apiActive) {
        const res = await registerExternalConductionEscapeViaApi(escapeTarget.conducaoId, payload);
        pnapStore.upsertLiveExternalConduction(res.conduction);
        res.inmates.forEach((inm) => pnapStore.upsertLiveInmate(inm));
        setFeedback({
          type: 'ok',
          text: `Evasão no percurso registada · Alerta PGR/SIC/PN emitido · Inquérito à Escolta: ${res.conduction.escapeInquiryNumber || 'aberto'}.`
        });
      } else {
        const res = pnapStore.registerExternalConductionEscapeOffline(
          currentUser,
          escapeTarget.conducaoId,
          payload
        );
        if (!res.success) {
          setFeedback({ type: 'err', text: res.message });
          return;
        }
        setFeedback({ type: 'ok', text: res.message });
      }
      setEscapeTarget(null);
      setEscapeLocation('');
      setEscapeCircumstances('');
      onConductionChanged?.();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Erro ao registar evasão no percurso.'
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelTarget) return;
    if (!cancelReason.trim()) {
      setFeedback({ type: 'err', text: 'Indique o motivo do cancelamento.' });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      if (apiActive) {
        const res = await cancelExternalConductionViaApi(
          cancelTarget.conducaoId,
          cancelReason.trim()
        );
        pnapStore.upsertLiveExternalConduction(res.conduction);
      } else {
        const res = pnapStore.cancelExternalConductionOffline(
          currentUser,
          cancelTarget.conducaoId,
          cancelReason.trim()
        );
        if (!res.success) {
          setFeedback({ type: 'err', text: res.message });
          return;
        }
      }
      setFeedback({ type: 'ok', text: 'Ordem de condução externa cancelada.' });
      setCancelTarget(null);
      setCancelReason('');
      onConductionChanged?.();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Erro ao cancelar condução externa.'
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitAssignEscort = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignEscortTarget) return;
    if (!assignChiefId.trim() || !assignVehiclePlate.trim()) {
      setFeedback({ type: 'err', text: 'Selecione o chefe da escolta e a matrícula da viatura.' });
      return;
    }
    const payload = {
      chefeEscoltaId: assignChiefId.trim(),
      chefeEscoltaName: resolveStaffLabel(assignChiefId.trim()),
      agentesEscoltaIds: assignAgentIds,
      agentesEscoltaNames: assignAgentIds.map(resolveStaffLabel),
      viaturas: [
        {
          matricula: assignVehiclePlate.trim().toUpperCase(),
          tipo: assignVehicleType.trim() || 'Ambulância / Viatura PNAP'
        }
      ]
    };
    setBusy(true);
    setFeedback(null);
    try {
      if (apiActive) {
        const res = await assignEscortExternalConductionViaApi(assignEscortTarget.conducaoId, payload);
        pnapStore.upsertLiveExternalConduction(res.conduction);
      } else {
        const res = pnapStore.assignEscortExternalConductionOffline(
          currentUser,
          assignEscortTarget.conducaoId,
          payload
        );
        if (!res.success) {
          setFeedback({ type: 'err', text: res.message });
          return;
        }
      }
      setFeedback({ type: 'ok', text: 'Escolta e viatura atribuídas à condução externa.' });
      setAssignEscortTarget(null);
      onConductionChanged?.();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Erro ao atribuir escolta e viatura.'
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Cabeçalho Operacional + Navegação de Sub-separadores */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-blue-900/50">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Truck className="w-4 h-4 text-sky-400 shrink-0" />
            <h3 className="text-sm font-bold text-white">
              Conduções do Dia — Portaria / Ordem Interna
            </h3>
          </div>
          <p className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
            {counts.aguardam} a aguardar saída · {counts.naRua} na rua · {counts.hospital}{' '}
            hospitalizados · {counts.atraso} em atraso de retorno
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#081220] border border-blue-900/60">
            <button
              type="button"
              onClick={() => {
                setFeedback(null);
                setSubTab('daily');
              }}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                subTab === 'daily'
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Conduções do Dia
            </button>
            <button
              type="button"
              onClick={() => {
                setFeedback(null);
                setSubTab('create');
              }}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors flex items-center gap-1 ${
                subTab === 'create'
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nova Condução</span>
            </button>
          </div>

          {apiActive && subTab === 'daily' && (
            <button
              type="button"
              onClick={() => void refreshConductions()}
              disabled={loading}
              aria-label="Atualizar lista de conduções"
              className="px-2.5 py-2 rounded-xl bg-[#081220] hover:bg-[#132847] border border-blue-900/60 text-slate-300 hover:text-white cursor-pointer disabled:opacity-50"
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
          <span className="flex items-center gap-2 min-w-0">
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
            aria-label="Fechar aviso"
            className="text-slate-300 hover:text-white font-bold cursor-pointer shrink-0"
          >
            ✕
          </button>
        </div>
      )}

      {/* SUB-ABA 1: LISTA OPERACIONAL CRONOLÓGICA */}
      {subTab === 'daily' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'TODAY_ACTIVE', label: 'Ativas / Hoje' },
                { id: 'PENDING_OUT', label: 'Aguardam Saída' },
                { id: 'ON_ROAD', label: 'Na Rua / Hospital' },
                { id: 'CLOSED', label: 'Concluídas / Ocorrências' },
                { id: 'ALL', label: 'Todas' }
              ] as Array<{ id: DailyFilter; label: string }>
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setDailyFilter(f.id)}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer border transition-colors ${
                  dailyFilter === f.id
                    ? 'bg-blue-600 border-blue-400 text-white font-semibold'
                    : 'bg-[#081220] border-blue-900/50 text-slate-300 hover:text-white'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {filteredConductions.length === 0 ? (
            <div className="bg-[#081220] border border-blue-900/50 rounded-2xl p-6 text-center space-y-2">
              <p className="text-xs text-slate-300">
                Nenhuma condução externa encontrada para este filtro.
              </p>
              <button
                type="button"
                onClick={() => setSubTab('create')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Instruir Nova Condução Externa</span>
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredConductions.map((cond) => {
                const badge = computeDailyConductionBadge(cond);
                const authCheck = canAuthorizeExternalConduction(
                  currentUser,
                  cond.provinceId,
                  cond.establishmentId
                );
                const escPerm = canRegisterEscapeAndAlert(
                  currentUser,
                  cond.provinceId,
                  cond.establishmentId
                );
                const lastShift =
                  cond.hospitalShiftHistory && cond.hospitalShiftHistory.length > 0
                    ? cond.hospitalShiftHistory[cond.hospitalShiftHistory.length - 1]
                    : null;

                return (
                  <div
                    key={cond.conducaoId}
                    className="bg-[#081220] border border-blue-900/60 rounded-2xl p-3.5 space-y-3"
                  >
                    {/* Linha 1: Título & Badge de Estado Dinâmico */}
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${getDailyBadgeClasses(
                              badge
                            )}`}
                          >
                            {DAILY_CONDUCTION_BADGE_LABELS[badge]}
                          </span>
                          <h4 className="text-xs sm:text-sm font-bold text-white truncate">
                            {cond.destinoEntidade}
                          </h4>
                          {cond.urgencia && (
                            <span className="text-[10px] font-semibold text-rose-300">
                              · URGÊNCIA
                            </span>
                          )}
                        </div>

                        <div className="text-[11px] text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
                          <span>{EXTERNAL_CONDUCTION_TYPE_LABELS[cond.tipo]}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            Saída prev.:{' '}
                            <strong className="text-slate-200">
                              {formatDateTimeShort(cond.dataHoraSaidaPrevista)}
                            </strong>
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            Retorno prev.:{' '}
                            <strong className="text-slate-200">
                              {formatDateTimeShort(cond.dataHoraRetornoPrevista)}
                            </strong>
                          </span>
                          {cond.guideNumber && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono text-sky-300">{cond.guideNumber}</span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="text-right text-[11px] text-slate-400 tabular-nums shrink-0">
                        <div>{ESCORT_RISK_LABELS[cond.nivelRiscoEscolta]}</div>
                        <div className="font-mono text-[10px] text-slate-500">
                          {cond.documentoRequisitorioRef ||
                            (cond.medicalPostAttestedBy
                              ? `Posto Médico: ${cond.medicalPostAttestedBy}`
                              : cond.conducaoId)}
                        </div>
                      </div>
                    </div>

                    {/* Linha 2: FURs Conduzidas */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {cond.fursSummary.map((fur) => (
                        <div
                          key={fur.inmateId}
                          className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-[#0b192c] border border-blue-900/40"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {fur.photoUrl ? (
                              <img
                                src={fur.photoUrl}
                                alt={fur.fullName}
                                className="w-8 h-8 rounded-lg object-cover border border-slate-700 shrink-0"
                              />
                            ) : (
                              <div className="w-8 h-8 rounded-lg bg-slate-800 border border-slate-700 shrink-0" />
                            )}
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-white truncate">
                                {fur.fullName}
                              </div>
                              <div className="text-[10px] text-slate-400 font-mono truncate tabular-nums">
                                {fur.matricula} · Cela {fur.cellId} · {fur.legalStatus}
                              </div>
                            </div>
                          </div>

                          {cond.status === 'CONCLUIDA' &&
                            (cond.judicialSituationChanged ||
                              cond.tipo === 'DILIGENCIA_JUDICIAL') &&
                            onOpenInmateDossierTab && (
                              <button
                                type="button"
                                onClick={() => onOpenInmateDossierTab(fur.inmateId, 'legal')}
                                className="px-2 py-1 rounded-lg bg-violet-950/80 hover:bg-violet-900 border border-violet-600/60 text-violet-200 text-[10px] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                Registar Novo Mandado/Sentença
                              </button>
                            )}
                        </div>
                      ))}
                    </div>

                    {/* Linha 3: Escolta, Viaturas, Alertas & Guarda Hospitalar */}
                    <div className="text-[11px] text-slate-300 flex flex-wrap items-center gap-x-3 gap-y-1 tabular-nums">
                      <span>
                        Chefe Escolta:{' '}
                        <strong className="text-white">{cond.chefeEscoltaName}</strong>
                      </span>
                      <span aria-hidden="true" className="text-slate-600">
                        ·
                      </span>
                      <span>
                        Agentes ({cond.agentesEscoltaIds.length}):{' '}
                        {cond.agentesEscoltaNames.join(', ') || 'Sem agentes auxiliares'}
                      </span>
                      <span aria-hidden="true" className="text-slate-600">
                        ·
                      </span>
                      <span>
                        Viaturas:{' '}
                        <span className="font-mono text-slate-200">
                          {cond.viaturas.map((v) => `${v.matricula} (${v.tipo})`).join(', ')}
                        </span>
                      </span>
                      {cond.separacaoViaturaConfirmada && (
                        <>
                          <span aria-hidden="true" className="text-slate-600">
                            ·
                          </span>
                          <span className="text-amber-300 font-semibold">
                            Separação em viatura confirmada
                          </span>
                        </>
                      )}
                    </div>

                    {cond.escortAlerts && cond.escortAlerts.length > 0 && (
                      <div className="px-3 py-2 rounded-xl bg-amber-950/50 border border-amber-700/50 text-[11px] text-amber-200 space-y-0.5">
                        {cond.escortAlerts.map((al, i) => (
                          <div key={i} className="flex items-start gap-1.5">
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                            <span>{al}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    {cond.status === 'INTERNADO_HOSPITAL' && (
                      <div className="px-3 py-2 rounded-xl bg-violet-950/40 border border-violet-700/50 text-[11px] text-violet-200 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <strong>Guarda Hospitalar Ativa</strong> · {cond.hospitalUnitName}
                          {cond.hospitalAdmissionRef ? ` · Guia ${cond.hospitalAdmissionRef}` : ''}
                          {lastShift && (
                            <span className="text-slate-300">
                              {' '}
                              · {lastShift.turnoLabel} ({lastShift.agentesNames.join(', ')})
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] text-slate-400 tabular-nums">
                          {(cond.hospitalShiftHistory || []).length} turno(s) registado(s)
                        </span>
                      </div>
                    )}

                    {cond.status === 'CONCLUIDA' && cond.resultadoDiligencia && (
                      <div className="px-3 py-2 rounded-xl bg-emerald-950/40 border border-emerald-700/50 text-[11px] text-emerald-200 tabular-nums">
                        <strong>Resultado ({formatDateTimeShort(cond.returnedAt)}):</strong>{' '}
                        {cond.resultadoDiligencia} · Revista pessoal confirmada
                      </div>
                    )}

                    {cond.status === 'EVADIDO_PERCURSO' && (
                      <div className="px-3 py-2 rounded-xl bg-rose-950/60 border border-rose-600/60 text-[11px] text-rose-200 space-y-0.5">
                        <div>
                          <strong>Evasão no Percurso:</strong> {cond.escapeCircumstances}
                        </div>
                        <div className="font-mono text-[10px]">
                          Inquérito Escolta: {cond.escapeInquiryNumber} · Mandados Captura:{' '}
                          {(cond.escapeWarrantNumbers || []).join(', ')}
                        </div>
                      </div>
                    )}

                    {/* Linha 4: Botões Condicionais */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-blue-900/40">
                      <div className="text-[10px] text-slate-500">
                        Instruída por {cond.createdByName}
                        {cond.authorizedByName
                          ? ` · Homologada por ${cond.authorizedByName}`
                          : ''}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {cond.status === 'RASCUNHO' && (
                          <>
                            {authCheck.allowed ? (
                              <>
                                {(cond.chefeEscoltaId === 'AGUARDA_ESCALA_SEGURANCA' ||
                                  cond.tipo === 'SAUDE_EXTERNA') && (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => {
                                      setAssignEscortTarget(cond);
                                      setAssignChiefId(
                                        cond.chefeEscoltaId !== 'AGUARDA_ESCALA_SEGURANCA'
                                          ? cond.chefeEscoltaId
                                          : staffCandidates[0]?.uid || ''
                                      );
                                      setAssignAgentIds(cond.agentesEscoltaIds || []);
                                      setAssignVehiclePlate(
                                        cond.viaturas?.[0]?.matricula === 'A DESIGNAR'
                                          ? ''
                                          : cond.viaturas?.[0]?.matricula || ''
                                      );
                                      setAssignVehicleType(
                                        cond.viaturas?.[0]?.tipo || 'Ambulância / Viatura PNAP'
                                      );
                                    }}
                                    className="px-2.5 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-600 text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1"
                                  >
                                    <Users className="w-3.5 h-3.5" />
                                    <span>Atribuir Escolta / Viatura</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleAuthorize(cond)}
                                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0 flex items-center gap-1"
                                >
                                  <ClipboardCheck className="w-3.5 h-3.5" />
                                  <span>Autorizar Escolta</span>
                                </button>
                              </>
                            ) : (
                              <span className="text-[10px] text-amber-300 flex items-center gap-1 px-2">
                                <Lock className="w-3 h-3 shrink-0" />
                                <span>Aguarda Homologação (Ordem Interna / Diretor)</span>
                              </span>
                            )}
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => {
                                setCancelTarget(cond);
                                setCancelReason('');
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
                            >
                              Cancelar
                            </button>
                          </>
                        )}

                        {cond.status === 'AUTORIZADA' && (
                          <>
                            <button
                              type="button"
                              onClick={() => setPrintGuideTarget(cond)}
                              className="px-2.5 py-1.5 rounded-lg bg-[#0b192c] hover:bg-slate-800 border border-blue-800/70 text-sky-300 text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1"
                            >
                              <Printer className="w-3.5 h-3.5" />
                              <span>Guia de Condução</span>
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleDepart(cond)}
                              className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0 flex items-center gap-1"
                            >
                              <Truck className="w-3.5 h-3.5" />
                              <span>Registar Saída Portaria</span>
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => {
                                setCancelTarget(cond);
                                setCancelReason('');
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
                            >
                              Cancelar
                            </button>
                          </>
                        )}

                        {cond.status === 'EM_CONDUCAO' && (
                          <>
                            <button
                              type="button"
                              onClick={() => setPrintGuideTarget(cond)}
                              className="px-2.5 py-1.5 rounded-lg bg-[#0b192c] hover:bg-slate-800 border border-blue-800/70 text-sky-300 text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1"
                            >
                              <Printer className="w-3.5 h-3.5" />
                              <span>Guia de Condução</span>
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => {
                                setHospitalizeTarget(cond);
                                setHospUnitName(cond.destinoEntidade);
                                setHospRef('');
                                setHospAgentIds(cond.agentesEscoltaIds.slice(0, 2));
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-violet-700 hover:bg-violet-600 text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1"
                            >
                              <Hospital className="w-3.5 h-3.5" />
                              <span>Internamento Hospitalar</span>
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => {
                                setReturnTarget(cond);
                                setResultadoDiligencia(DILIGENCE_RESULT_PRESETS[0]);
                                setPersonalSearchConfirmed(false);
                                setJudicialSituationChanged(false);
                                setReturnNotes('');
                              }}
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>Confirmar Regresso</span>
                            </button>
                            {escPerm.allowed && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => {
                                  setEscapeTarget(cond);
                                  setEscapedFurIds([...cond.furIds]);
                                  setEscapeLocation('');
                                  setEscapeCircumstances('');
                                }}
                                className="px-2.5 py-1.5 rounded-lg bg-rose-900 hover:bg-rose-800 border border-rose-600/70 text-rose-100 text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1"
                              >
                                <ShieldAlert className="w-3.5 h-3.5" />
                                <span>Registar Evasão</span>
                              </button>
                            )}
                          </>
                        )}

                        {cond.status === 'INTERNADO_HOSPITAL' && (
                          <>
                            <button
                              type="button"
                              onClick={() => setPrintGuideTarget(cond)}
                              className="px-2.5 py-1.5 rounded-lg bg-[#0b192c] hover:bg-slate-800 border border-blue-800/70 text-sky-300 text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1"
                            >
                              <Printer className="w-3.5 h-3.5" />
                              <span>Guia de Condução</span>
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => {
                                setShiftTarget(cond);
                                setShiftAgentIds(cond.agentesGuardaHospitalIds || []);
                                setShiftTurnoLabel('Turno Rendição (20h00–08h00)');
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-violet-700 hover:bg-violet-600 text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1"
                            >
                              <Users className="w-3.5 h-3.5" />
                              <span>Turno Rendição</span>
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => {
                                setReturnTarget(cond);
                                setResultadoDiligencia(DILIGENCE_RESULT_PRESETS[3]);
                                setPersonalSearchConfirmed(false);
                                setJudicialSituationChanged(false);
                                setReturnNotes('');
                              }}
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>Confirmar Regresso</span>
                            </button>
                            {escPerm.allowed && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => {
                                  setEscapeTarget(cond);
                                  setEscapedFurIds([...cond.furIds]);
                                  setEscapeLocation(cond.hospitalUnitName || cond.destinoEntidade);
                                  setEscapeCircumstances('');
                                }}
                                className="px-2.5 py-1.5 rounded-lg bg-rose-900 hover:bg-rose-800 border border-rose-600/70 text-rose-100 text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1"
                              >
                                <ShieldAlert className="w-3.5 h-3.5" />
                                <span>Registar Evasão</span>
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SUB-ABA 2: INSTRUIR NOVA CONDUÇÃO EXTERNA */}
      {subTab === 'create' && (
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          {!createPermission.allowed && (
            <div className="px-3.5 py-2.5 rounded-xl bg-rose-950/60 border border-rose-600/50 text-xs text-rose-200 flex items-center gap-2">
              <Lock className="w-4 h-4 shrink-0" />
              <span>{createPermission.reason}</span>
            </div>
          )}

          {/* 1. Seleção Multi-FUR */}
          <div className="bg-[#081220] border border-blue-900/60 rounded-2xl p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-white flex items-center gap-1.5">
                <UserPlus className="w-4 h-4 text-sky-400" />
                <span>1. Reclusos a Conduzir (FUR · Seleção Individual ou Agrupada)</span>
              </span>
              {hydratingInmate && (
                <span className="text-[11px] text-sky-300">A validar incompatibilidades...</span>
              )}
            </div>

            <InmateSmartFinder
              currentUser={currentUser}
              provinceId={provinceId}
              apiActive={apiActive}
              custodyScope="ACTIVE_IN_UNIT"
              restrictToOperableJurisdiction={true}
              selectedItem={null}
              onSelect={(item) => void handleAddInmate(item)}
              placeholder="Adicionar FUR ativa na unidade (nome, matrícula, BI, cela)..."
              maxResults={8}
            />

            {selectedInmates.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {selectedInmates.map((inm) => (
                  <div
                    key={inm.inmateId}
                    className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-[#10233f] border border-sky-700/60 text-xs"
                  >
                    <span className="font-semibold text-white">{inm.profile.fullName}</span>
                    <span className="font-mono text-[10px] text-sky-300">
                      {inm.profile.matricula} · Cela {inm.cellId}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveInmate(inm.inmateId)}
                      aria-label={`Remover ${inm.profile.fullName}`}
                      className="text-slate-400 hover:text-rose-300 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Regra 3: Incompatibilidade na Viatura */}
            {validationPreview.conflicts.length > 0 && (
              <div className="p-3 rounded-xl bg-rose-950/70 border border-rose-500/60 space-y-2 text-xs text-rose-100">
                <div className="font-bold flex items-center gap-1.5 text-rose-200">
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>
                    Incompatibilidade na Viatura Detetada (Coarguidos / Inimigos Declarados)
                  </span>
                </div>
                <ul className="list-disc pl-5 text-[11px] space-y-0.5 text-rose-200">
                  {validationPreview.conflicts.map((c, idx) => (
                    <li key={idx}>
                      <strong>{c.inmateAName}</strong> vs <strong>{c.inmateBName}</strong> (
                      {c.reason === 'COARGUIDOS' ? 'Coarguidos' : 'Inimigos Declarados'})
                    </li>
                  ))}
                </ul>
                <label className="flex items-center gap-2 text-[11px] font-semibold text-white cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={separacaoViaturaConfirmada}
                    onChange={(e) => setSeparacaoViaturaConfirmada(e.target.checked)}
                    className="rounded border-rose-400"
                  />
                  <span>
                    Confirmo separação física obrigatória em viaturas / compartimentos celulares
                    distintos (separacao_viatura_confirmada)
                  </span>
                </label>
              </div>
            )}
          </div>

          {/* 2. Tipo, Título Requisitório e Horários */}
          <div className="bg-[#081220] border border-blue-900/60 rounded-2xl p-3.5 space-y-3">
            <div className="text-xs font-bold text-white flex items-center gap-1.5">
              <FileCheck className="w-4 h-4 text-sky-400" />
              <span>2. Enquadramento Legal, Destino &amp; Prazos</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Tipo de Condução Externa
                </label>
                <select
                  value={tipo}
                  onChange={(e) => setTipo(e.target.value as ExternalConductionType)}
                  className="w-full bg-[#0b192c] border border-blue-800/80 rounded-xl px-3 py-2 text-white cursor-pointer"
                >
                  {(Object.keys(EXTERNAL_CONDUCTION_TYPE_LABELS) as ExternalConductionType[]).map(
                    (k) => (
                      <option key={k} value={k}>
                        {EXTERNAL_CONDUCTION_TYPE_LABELS[k]}
                      </option>
                    )
                  )}
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Entidade de Destino *
                </label>
                <input
                  type="text"
                  value={destinoEntidade}
                  onChange={(e) => setDestinoEntidade(e.target.value)}
                  placeholder="Ex: Tribunal da Comarca de Luanda / Hospital Josina Machel"
                  className="w-full bg-[#0b192c] border border-blue-800/80 rounded-xl px-3 py-2 text-white placeholder:text-slate-500"
                />
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Título Requisitório (Mandado / Requisição / Guia Médica)
                  {!(tipo === 'SAUDE_EXTERNA' && urgencia) ? ' *' : ''}
                </label>
                <input
                  type="text"
                  value={documentoRequisitorioRef}
                  onChange={(e) => setDocumentoRequisitorioRef(e.target.value)}
                  placeholder="Ex: Mandado n.º 418/2026-TC"
                  className="w-full bg-[#0b192c] border border-blue-800/80 rounded-xl px-3 py-2 text-white font-mono placeholder:text-slate-500"
                />
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  URL / Ref. Anexo Digital (opcional)
                </label>
                <input
                  type="text"
                  value={documentoRequisitorioFileUrl}
                  onChange={(e) => setDocumentoRequisitorioFileUrl(e.target.value)}
                  placeholder="https://... ou ref. arquivo"
                  className="w-full bg-[#0b192c] border border-blue-800/80 rounded-xl px-3 py-2 text-white placeholder:text-slate-500"
                />
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Data/Hora Saída Prevista *
                </label>
                <input
                  type="datetime-local"
                  value={dataHoraSaidaPrevista}
                  onChange={(e) => setDataHoraSaidaPrevista(e.target.value)}
                  className="w-full bg-[#0b192c] border border-blue-800/80 rounded-xl px-3 py-2 text-white tabular-nums"
                />
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Data/Hora Retorno Prevista *
                </label>
                <input
                  type="datetime-local"
                  value={dataHoraRetornoPrevista}
                  onChange={(e) => setDataHoraRetornoPrevista(e.target.value)}
                  className="w-full bg-[#0b192c] border border-blue-800/80 rounded-xl px-3 py-2 text-white tabular-nums"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-1">
              <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={urgencia}
                  onChange={(e) => setUrgencia(e.target.checked)}
                />
                <span>
                  Caráter de Urgência (dispensa antecedência mínima SLA 24h)
                </span>
              </label>

              {tipo === 'SAUDE_EXTERNA' && urgencia && (
                <div className="flex-1 min-w-[240px]">
                  <input
                    type="text"
                    value={medicalPostAttestedBy}
                    onChange={(e) => setMedicalPostAttestedBy(e.target.value)}
                    placeholder="Atestação Nominal do Posto Médico (dispensa guia prévia)"
                    className="w-full bg-[#0b192c] border border-violet-700/70 rounded-xl px-3 py-1.5 text-xs text-white placeholder:text-slate-400"
                  />
                </div>
              )}
            </div>
          </div>

          {/* 3. Escolta, Viaturas e Armamento */}
          <div className="bg-[#081220] border border-blue-900/60 rounded-2xl p-3.5 space-y-3">
            <div className="text-xs font-bold text-white flex items-center gap-1.5">
              <Users className="w-4 h-4 text-sky-400" />
              <span>3. Escolta Penitenciária, Viaturas &amp; Armamento</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Nível de Risco da Escolta
                </label>
                <select
                  value={nivelRiscoEscolta}
                  onChange={(e) => setNivelRiscoEscolta(e.target.value as EscortRiskLevel)}
                  className="w-full bg-[#0b192c] border border-blue-800/80 rounded-xl px-3 py-2 text-white cursor-pointer"
                >
                  {(Object.keys(ESCORT_RISK_LABELS) as EscortRiskLevel[]).map((r) => (
                    <option key={r} value={r}>
                      {ESCORT_RISK_LABELS[r]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Chefe da Escolta *
                </label>
                <select
                  value={chefeEscoltaId}
                  onChange={(e) => setChefeEscoltaId(e.target.value)}
                  className="w-full bg-[#0b192c] border border-blue-800/80 rounded-xl px-3 py-2 text-white cursor-pointer"
                >
                  {staffCandidates.map((s) => (
                    <option key={s.uid} value={s.uid}>
                      {s.rank} {s.fullName} ({s.badgeNumber})
                    </option>
                  ))}
                  <option value="__CUSTOM__">Outro efetivo nominal...</option>
                </select>
              </div>
            </div>

            {chefeEscoltaId === '__CUSTOM__' && (
              <input
                type="text"
                value={chefeEscoltaCustomName}
                onChange={(e) => setChefeEscoltaCustomName(e.target.value)}
                placeholder="Nome completo e posto do Chefe da Escolta *"
                className="w-full bg-[#0b192c] border border-blue-800/80 rounded-xl px-3 py-2 text-xs text-white"
              />
            )}

            {nivelRiscoEscolta === 'ALTO_DESP' && (
              <label className="flex items-center gap-2 text-xs text-amber-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={despAcionada}
                  onChange={(e) => setDespAcionada(e.target.checked)}
                />
                <span>
                  Acionamento formal da DESP (Divisão Especial de Segurança Penitenciária)
                  confirmado
                </span>
              </label>
            )}

            {/* Agentes de Escolta */}
            <div className="space-y-1.5">
              <div className="text-[11px] text-slate-400 flex items-center justify-between">
                <span>
                  Agentes da Escolta Selecionados ({agentesEscoltaIds.length}) · Mínimo
                  recomendado 1:1 com FURs
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {staffCandidates.map((s) => {
                  const active = agentesEscoltaIds.includes(s.uid);
                  return (
                    <button
                      key={s.uid}
                      type="button"
                      onClick={() => toggleAgentId(s.uid, agentesEscoltaIds, setAgentesEscoltaIds)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] border cursor-pointer transition-colors ${
                        active
                          ? 'bg-sky-600 border-sky-400 text-white font-semibold'
                          : 'bg-[#0b192c] border-blue-900/60 text-slate-300 hover:text-white'
                      }`}
                    >
                      {s.rank} {s.fullName}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="text"
                  value={customAgentName}
                  onChange={(e) => setCustomAgentName(e.target.value)}
                  placeholder="Adicionar agente nominal (ex: Agente 1.ª Classe João Luís)"
                  className="flex-1 bg-[#0b192c] border border-blue-800/80 rounded-xl px-3 py-1.5 text-xs text-white placeholder:text-slate-500"
                />
                <button
                  type="button"
                  onClick={handleAddCustomAgent}
                  className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                >
                  + Adicionar Agente
                </button>
              </div>

              {agentesEscoltaIds.filter((id) => !staffCandidates.some((s) => s.uid === id)).length >
                0 && (
                <div className="flex flex-wrap gap-1.5">
                  {agentesEscoltaIds
                    .filter((id) => !staffCandidates.some((s) => s.uid === id))
                    .map((customId) => (
                      <span
                        key={customId}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-sky-950 border border-sky-700 text-[11px] text-sky-200"
                      >
                        {customId}
                        <button
                          type="button"
                          onClick={() =>
                            setAgentesEscoltaIds((prev) => prev.filter((x) => x !== customId))
                          }
                          className="cursor-pointer hover:text-white"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                </div>
              )}
            </div>

            {/* Viaturas */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-slate-400">Viaturas Designadas *</span>
                <button
                  type="button"
                  onClick={() =>
                    setViaturas((prev) => [
                      ...prev,
                      { matricula: '', tipo: 'Carrinha Celular PNAP' }
                    ])
                  }
                  className="text-[11px] text-sky-300 hover:text-white font-semibold cursor-pointer"
                >
                  + Adicionar Viatura
                </button>
              </div>
              {viaturas.map((v, idx) => (
                <div key={idx} className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                  <input
                    type="text"
                    value={v.matricula}
                    onChange={(e) =>
                      setViaturas((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, matricula: e.target.value } : row
                        )
                      )
                    }
                    placeholder="Matrícula (ex: LD-44-18-PN)"
                    className="sm:col-span-2 bg-[#0b192c] border border-blue-800/80 rounded-xl px-3 py-2 text-xs text-white font-mono uppercase placeholder:text-slate-500"
                  />
                  <input
                    type="text"
                    value={v.tipo}
                    onChange={(e) =>
                      setViaturas((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, tipo: e.target.value } : row))
                      )
                    }
                    placeholder="Tipo (ex: Carrinha Celular / Ambulância)"
                    className="sm:col-span-2 bg-[#0b192c] border border-blue-800/80 rounded-xl px-3 py-2 text-xs text-white placeholder:text-slate-500"
                  />
                  {viaturas.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setViaturas((prev) => prev.filter((_, i) => i !== idx))}
                      className="px-2.5 py-2 rounded-xl bg-slate-800 hover:bg-rose-900 text-slate-300 hover:text-white text-xs cursor-pointer"
                    >
                      Remover
                    </button>
                  )}
                </div>
              ))}
            </div>

            {/* Armamento e Equipamento */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs">
              <div className="sm:col-span-2">
                <label className="block text-[11px] text-slate-400 mb-1">Armamento</label>
                <input
                  type="text"
                  value={equipamento.armas}
                  onChange={(e) => setEquipamento((eq) => ({ ...eq, armas: e.target.value }))}
                  className="w-full bg-[#0b192c] border border-blue-800/80 rounded-xl px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">N.º Algemas</label>
                <input
                  type="number"
                  min={0}
                  value={equipamento.algemas}
                  onChange={(e) =>
                    setEquipamento((eq) => ({ ...eq, algemas: Number(e.target.value) || 0 }))
                  }
                  className="w-full bg-[#0b192c] border border-blue-800/80 rounded-xl px-3 py-2 text-white tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Rádios / Canal</label>
                <input
                  type="text"
                  value={equipamento.radios}
                  onChange={(e) => setEquipamento((eq) => ({ ...eq, radios: e.target.value }))}
                  className="w-full bg-[#0b192c] border border-blue-800/80 rounded-xl px-3 py-2 text-white"
                />
              </div>
            </div>
          </div>

          {/* Alertas Regra 4 (Não-bloqueantes) e Travas Regra 1-3 (Bloqueantes) */}
          {validationPreview.alerts.length > 0 && (
            <div className="p-3 rounded-xl bg-amber-950/60 border border-amber-700/60 text-xs text-amber-200 space-y-1">
              {validationPreview.alerts.map((al, i) => (
                <div key={i} className="flex items-start gap-2">
                  <CalendarClock className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <span>{al}</span>
                </div>
              ))}
            </div>
          )}

          {!validationPreview.valid && selectedInmates.length > 0 && (
            <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-700/60 text-xs text-rose-200 space-y-1">
              {validationPreview.blockedReasons.map((err, i) => (
                <div key={i} className="flex items-start gap-2">
                  <Ban className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{err}</span>
                </div>
              ))}
            </div>
          )}

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setSubTab('daily')}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={busy || !createPermission.allowed || !validationPreview.valid}
              className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              Criar Ordem de Condução (Rascunho)
            </button>
          </div>
        </form>
      )}

      {/* OVERLAY: CONVERTER EM INTERNAMENTO HOSPITALAR */}
      {hospitalizeTarget && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setHospitalizeTarget(null);
          }}
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
        >
          <form
            onSubmit={handleSubmitHospitalize}
            className="bg-[#0b192c] border border-violet-700/70 rounded-2xl p-5 w-full max-w-lg space-y-3 text-xs text-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-blue-900/60 pb-2.5">
              <div className="font-bold text-sm flex items-center gap-2">
                <Hospital className="w-4 h-4 text-violet-400" />
                <span>Converter em Internamento Hospitalar</span>
              </div>
              <button
                type="button"
                onClick={() => setHospitalizeTarget(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-[11px] text-slate-400">
              Exige atribuição de guarda permanente ativa (Art. 23.º Lei n.º 8/08). A vaga/cela
              na unidade prisional mantém-se reservada.
            </p>
            <input
              type="text"
              value={hospUnitName}
              onChange={(e) => setHospUnitName(e.target.value)}
              placeholder="Unidade Hospitalar *"
              className="w-full bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
              required
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={hospRef}
                onChange={(e) => setHospRef(e.target.value)}
                placeholder="Guia de Baixa Hospitalar"
                className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white font-mono"
              />
              <input
                type="text"
                value={hospTurnoLabel}
                onChange={(e) => setHospTurnoLabel(e.target.value)}
                placeholder="Designação do Turno *"
                className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
                required
              />
            </div>
            <div>
              <div className="text-[11px] text-slate-400 mb-1">Agentes de Guarda Permanente *</div>
              <div className="flex flex-wrap gap-1.5">
                {staffCandidates.map((s) => (
                  <button
                    key={s.uid}
                    type="button"
                    onClick={() => toggleAgentId(s.uid, hospAgentIds, setHospAgentIds)}
                    className={`px-2 py-1 rounded-lg text-[11px] border cursor-pointer ${
                      hospAgentIds.includes(s.uid)
                        ? 'bg-violet-600 border-violet-400 text-white'
                        : 'bg-[#10233f] border-blue-900 text-slate-300'
                    }`}
                  >
                    {s.rank} {s.fullName}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={hospCustomAgent}
                onChange={(e) => setHospCustomAgent(e.target.value)}
                placeholder="Ou nome de agente adicional..."
                className="w-full mt-2 bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
              />
            </div>
            <input
              type="text"
              value={hospNotes}
              onChange={(e) => setHospNotes(e.target.value)}
              placeholder="Notas clínicas / segurança (opcional)"
              className="w-full bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setHospitalizeTarget(null)}
                className="px-3.5 py-2 rounded-xl bg-slate-800 text-slate-200 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-bold cursor-pointer disabled:opacity-50"
              >
                Confirmar Internamento
              </button>
            </div>
          </form>
        </div>
      )}

      {/* OVERLAY: REGISTAR TURNO DE RENDIÇÃO HOSPITALAR */}
      {shiftTarget && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setShiftTarget(null);
          }}
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
        >
          <form
            onSubmit={handleSubmitShift}
            className="bg-[#0b192c] border border-violet-700/70 rounded-2xl p-5 w-full max-w-md space-y-3 text-xs text-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-blue-900/60 pb-2.5">
              <div className="font-bold text-sm">Registar Turno de Rendição Hospitalar</div>
              <button
                type="button"
                onClick={() => setShiftTarget(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              value={shiftTurnoLabel}
              onChange={(e) => setShiftTurnoLabel(e.target.value)}
              placeholder="Identificação do Turno *"
              className="w-full bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
              required
            />
            <div className="flex flex-wrap gap-1.5">
              {staffCandidates.map((s) => (
                <button
                  key={s.uid}
                  type="button"
                  onClick={() => toggleAgentId(s.uid, shiftAgentIds, setShiftAgentIds)}
                  className={`px-2 py-1 rounded-lg text-[11px] border cursor-pointer ${
                    shiftAgentIds.includes(s.uid)
                      ? 'bg-violet-600 border-violet-400 text-white'
                      : 'bg-[#10233f] border-blue-900 text-slate-300'
                  }`}
                >
                  {s.rank} {s.fullName}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={shiftCustomAgent}
              onChange={(e) => setShiftCustomAgent(e.target.value)}
              placeholder="Ou agente adicional..."
              className="w-full bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
            />
            <input
              type="text"
              value={shiftNotes}
              onChange={(e) => setShiftNotes(e.target.value)}
              placeholder="Ocorrências na rendição (opcional)"
              className="w-full bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShiftTarget(null)}
                className="px-3.5 py-2 rounded-xl bg-slate-800 text-slate-200 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-bold cursor-pointer disabled:opacity-50"
              >
                Registar Rendição
              </button>
            </div>
          </form>
        </div>
      )}

      {/* OVERLAY: CONFIRMAR REGRESSO NA PORTARIA */}
      {returnTarget && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setReturnTarget(null);
          }}
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
        >
          <form
            onSubmit={handleSubmitReturn}
            className="bg-[#0b192c] border border-emerald-700/70 rounded-2xl p-5 w-full max-w-lg space-y-3 text-xs text-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-blue-900/60 pb-2.5">
              <div className="font-bold text-sm flex items-center gap-2">
                <RotateCcw className="w-4 h-4 text-emerald-400" />
                <span>Confirmar Regresso na Portaria</span>
              </div>
              <button
                type="button"
                onClick={() => setReturnTarget(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">
                Resultado da Diligência / Consulta *
              </label>
              <select
                value={
                  DILIGENCE_RESULT_PRESETS.includes(resultadoDiligencia)
                    ? resultadoDiligencia
                    : '__CUSTOM__'
                }
                onChange={(e) => {
                  if (e.target.value !== '__CUSTOM__') setResultadoDiligencia(e.target.value);
                }}
                className="w-full bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white mb-2 cursor-pointer"
              >
                {DILIGENCE_RESULT_PRESETS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
                <option value="__CUSTOM__">Outro resultado especificado...</option>
              </select>
              <input
                type="text"
                value={resultadoDiligencia}
                onChange={(e) => setResultadoDiligencia(e.target.value)}
                placeholder="Descreva o resultado da diligência..."
                className="w-full bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
                required
              />
            </div>

            <label className="flex items-center gap-2 p-2.5 rounded-xl bg-emerald-950/50 border border-emerald-700/60 cursor-pointer">
              <input
                type="checkbox"
                checked={personalSearchConfirmed}
                onChange={(e) => setPersonalSearchConfirmed(e.target.checked)}
              />
              <span className="font-semibold text-emerald-200">
                Confirmo revista pessoal regulamentar à reentrada na Portaria (obrigatório)
              </span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer text-slate-300">
              <input
                type="checkbox"
                checked={judicialSituationChanged}
                onChange={(e) => setJudicialSituationChanged(e.target.checked)}
              />
              <span>
                Houve alteração da situação penal em audiência (habilitar [Registar Novo
                Mandado/Sentença])
              </span>
            </label>

            <input
              type="text"
              value={returnNotes}
              onChange={(e) => setReturnNotes(e.target.value)}
              placeholder="Observações da Portaria (opcional)"
              className="w-full bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
            />

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setReturnTarget(null)}
                className="px-3.5 py-2 rounded-xl bg-slate-800 text-slate-200 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busy || !personalSearchConfirmed}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer disabled:opacity-50"
              >
                Concluir Regresso
              </button>
            </div>
          </form>
        </div>
      )}

      {/* OVERLAY: EVASÃO NO PERCURSO */}
      {escapeTarget && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setEscapeTarget(null);
          }}
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
        >
          <form
            onSubmit={handleSubmitEscape}
            className="bg-[#0b192c] border border-rose-600/80 rounded-2xl p-5 w-full max-w-lg space-y-3 text-xs text-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-rose-900/60 pb-2.5">
              <div className="font-bold text-sm text-rose-300 flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-rose-400" />
                <span>Registar Evasão no Percurso / Hospital</span>
              </div>
              <button
                type="button"
                onClick={() => setEscapeTarget(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-[11px] text-rose-200/90">
              Pausa todos os processos penais ativos (SUSPENSO_EVASAO), liberta a cela, emite
              alerta imediato à PGR/SIC/PN e abre inquérito à escolta ({escapeTarget.chefeEscoltaName}).
            </p>
            <div className="space-y-1">
              <div className="text-[11px] text-slate-400">FUR(s) Evadida(s) *</div>
              {escapeTarget.fursSummary.map((fur) => (
                <label key={fur.inmateId} className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={escapedFurIds.includes(fur.inmateId)}
                    onChange={() =>
                      setEscapedFurIds((prev) =>
                        prev.includes(fur.inmateId)
                          ? prev.filter((x) => x !== fur.inmateId)
                          : [...prev, fur.inmateId]
                      )
                    }
                  />
                  <span>
                    {fur.fullName} ({fur.matricula})
                  </span>
                </label>
              ))}
            </div>
            <input
              type="text"
              value={escapeLocation}
              onChange={(e) => setEscapeLocation(e.target.value)}
              placeholder="Local exato do incidente no percurso *"
              className="w-full bg-[#10233f] border border-rose-800 rounded-xl px-3 py-2 text-white"
              required
            />
            <textarea
              value={escapeCircumstances}
              onChange={(e) => setEscapeCircumstances(e.target.value)}
              rows={3}
              placeholder="Circunstâncias, meios e responsabilidades da escolta *"
              className="w-full bg-[#10233f] border border-rose-800 rounded-xl px-3 py-2 text-white"
              required
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEscapeTarget(null)}
                className="px-3.5 py-2 rounded-xl bg-slate-800 text-slate-200 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold cursor-pointer disabled:opacity-50"
              >
                Confirmar Evasão &amp; Emitir Alerta
              </button>
            </div>
          </form>
        </div>
      )}

      {/* OVERLAY: CANCELAR CONDUÇÃO */}
      {cancelTarget && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setCancelTarget(null);
          }}
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
        >
          <form
            onSubmit={handleSubmitCancel}
            className="bg-[#0b192c] border border-blue-800 rounded-2xl p-5 w-full max-w-md space-y-3 text-xs text-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-blue-900/60 pb-2.5">
              <div className="font-bold text-sm">Cancelar Ordem de Condução Externa</div>
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Motivo regulamentar do cancelamento *"
              className="w-full bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
              required
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                className="px-3.5 py-2 rounded-xl bg-slate-800 text-slate-200 cursor-pointer"
              >
                Fechar
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold cursor-pointer disabled:opacity-50"
              >
                Confirmar Cancelamento
              </button>
            </div>
          </form>
        </div>
      )}

      {/* OVERLAY: ATRIBUIR ESCOLTA / VIATURA (PEDIDO SAÚDE EXTERNA) */}
      {assignEscortTarget && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setAssignEscortTarget(null);
          }}
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
        >
          <form
            onSubmit={handleSubmitAssignEscort}
            className="bg-[#0b192c] border border-sky-700 rounded-2xl p-5 w-full max-w-md space-y-3 text-xs text-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-blue-900/60 pb-2.5">
              <div className="font-bold text-sm">
                Atribuir Escolta &amp; Viatura — {assignEscortTarget.destinoEntidade}
              </div>
              <button
                type="button"
                onClick={() => setAssignEscortTarget(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <select
              value={assignChiefId}
              onChange={(e) => setAssignChiefId(e.target.value)}
              className="w-full bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
              required
            >
              <option value="">Selecionar Chefe da Escolta *</option>
              {staffCandidates.map((s) => (
                <option key={s.uid} value={s.uid}>
                  {s.rank} {s.fullName}
                </option>
              ))}
            </select>

            <div className="space-y-1">
              <div className="text-[11px] text-slate-400">Agentes Auxiliares</div>
              <div className="flex flex-wrap gap-1.5">
                {staffCandidates.map((s) => (
                  <button
                    key={s.uid}
                    type="button"
                    onClick={() => toggleAgentId(s.uid, assignAgentIds, setAssignAgentIds)}
                    className={`px-2 py-1 rounded-lg border text-[10px] cursor-pointer ${
                      assignAgentIds.includes(s.uid)
                        ? 'bg-sky-700 border-sky-400 text-white'
                        : 'bg-[#081220] border-blue-900 text-slate-300'
                    }`}
                  >
                    {s.rank} {s.fullName}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={assignVehiclePlate}
                onChange={(e) => setAssignVehiclePlate(e.target.value)}
                placeholder="Matrícula Viatura *"
                className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white font-mono"
                required
              />
              <input
                type="text"
                value={assignVehicleType}
                onChange={(e) => setAssignVehicleType(e.target.value)}
                placeholder="Tipo Viatura"
                className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAssignEscortTarget(null)}
                className="px-3.5 py-2 rounded-xl bg-slate-800 text-slate-200 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold cursor-pointer disabled:opacity-50"
              >
                Guardar Escolta
              </button>
            </div>
          </form>
        </div>
      )}

      {/* OVERLAY IMPRIMÍVEL: GUIA DE CONDUÇÃO EXTERNA */}
      {printGuideTarget && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setPrintGuideTarget(null);
          }}
          className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm overflow-y-auto"
        >
          <div className="bg-white text-slate-900 w-full max-w-2xl rounded-2xl shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 print:hidden">
              <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Building2 className="w-4 h-4 text-blue-700" />
                <span>Pré-visualização — Guia de Condução Externa</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3.5 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold cursor-pointer flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Imprimir Guia</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPrintGuideTarget(null)}
                  className="px-3 py-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-semibold cursor-pointer"
                >
                  Fechar
                </button>
              </div>
            </div>

            <div className="space-y-4 text-xs">
              <div className="text-center border-b border-slate-300 pb-3">
                <div className="font-bold uppercase tracking-wide text-slate-700">
                  República de Angola · Serviço Penitenciário (PNAP)
                </div>
                <h2 className="text-base font-extrabold text-slate-950 mt-0.5">
                  GUIA OFICIAL DE CONDUÇÃO EXTERNA E ESCOLTA
                </h2>
                <div className="text-[11px] text-slate-600 font-mono mt-0.5 tabular-nums">
                  Guia N.º: {printGuideTarget.guideNumber || printGuideTarget.conducaoId} ·{' '}
                  {EXTERNAL_CONDUCTION_STATUS_LABELS[printGuideTarget.status]}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3 tabular-nums">
                <div>
                  <span className="text-slate-500">Unidade Prisional:</span>{' '}
                  <strong>{printGuideTarget.establishmentId}</strong> ({printGuideTarget.provinceId.toUpperCase()})
                </div>
                <div>
                  <span className="text-slate-500">Finalidade:</span>{' '}
                  <strong>{EXTERNAL_CONDUCTION_TYPE_LABELS[printGuideTarget.tipo]}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Destino:</span>{' '}
                  <strong>{printGuideTarget.destinoEntidade}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Documento Requisitório:</span>{' '}
                  <strong>
                    {printGuideTarget.documentoRequisitorioRef ||
                      `Posto Médico: ${printGuideTarget.medicalPostAttestedBy || 'Urgência'}`}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500">Saída Prevista:</span>{' '}
                  <strong>{formatDateTimeShort(printGuideTarget.dataHoraSaidaPrevista)}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Retorno Previsto:</span>{' '}
                  <strong>{formatDateTimeShort(printGuideTarget.dataHoraRetornoPrevista)}</strong>
                </div>
              </div>

              <div>
                <div className="font-bold text-slate-800 mb-1.5">
                  Reclusos Conduzidos (FUR — Cela Preservada)
                </div>
                <div className="space-y-1.5">
                  {printGuideTarget.fursSummary.map((f) => (
                    <div
                      key={f.inmateId}
                      className="flex items-center justify-between border border-slate-200 rounded-lg px-3 py-2"
                    >
                      <div className="flex items-center gap-2.5">
                        {f.photoUrl && (
                          <img
                            src={f.photoUrl}
                            alt={f.fullName}
                            className="w-8 h-8 rounded object-cover border border-slate-300"
                          />
                        )}
                        <div>
                          <div className="font-bold text-slate-900">{f.fullName}</div>
                          <div className="text-[11px] text-slate-600 font-mono tabular-nums">
                            {f.matricula} · BI {f.biNumber || 'N/D'} · {f.legalStatus}
                          </div>
                        </div>
                      </div>
                      <div className="text-[11px] font-mono text-slate-700">
                        Cela {f.cellId}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 border border-slate-200 rounded-xl p-3">
                <div>
                  <div className="text-slate-500">Chefe de Escolta</div>
                  <div className="font-bold text-slate-900">{printGuideTarget.chefeEscoltaName}</div>
                  <div className="text-[11px] text-slate-600 mt-1">
                    Agentes: {printGuideTarget.agentesEscoltaNames.join(', ') || '—'}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Viaturas &amp; Equipamento</div>
                  <div className="font-mono font-bold text-slate-900">
                    {printGuideTarget.viaturas
                      .map((v) => `${v.matricula} (${v.tipo})`)
                      .join(', ')}
                  </div>
                  <div className="text-[11px] text-slate-600 mt-1 tabular-nums">
                    Armas: {printGuideTarget.armamentoEquipamento.armas} · Algemas:{' '}
                    {printGuideTarget.armamentoEquipamento.algemas} · Rádio:{' '}
                    {printGuideTarget.armamentoEquipamento.radios}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4 pt-6 text-center text-[11px] text-slate-600">
                <div className="border-t border-slate-400 pt-1.5">
                  Ordem Interna / Direção
                  <div className="text-[10px] text-slate-500">
                    {printGuideTarget.authorizedByName || 'Homologação'}
                  </div>
                </div>
                <div className="border-t border-slate-400 pt-1.5">
                  Portaria (Saída / Regresso)
                  <div className="text-[10px] text-slate-500">
                    {printGuideTarget.departedByName || 'Controlo Portaria'}
                  </div>
                </div>
                <div className="border-t border-slate-400 pt-1.5">
                  Chefe da Escolta
                  <div className="text-[10px] text-slate-500">
                    {printGuideTarget.chefeEscoltaName}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
