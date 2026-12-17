import React, { useMemo, useState } from 'react';
import {
  DeathApparentCause,
  ExitChecklistData,
  Inmate,
  JudicialProcess,
  PnapUser,
  ProvinceId,
  ReleaseRecord
} from '../../types/pnap';
import { PROVINCES_DATA } from '../../data/mockPnapData';
import { pnapStore } from '../../services/pnapStore';
import {
  ApiClientError,
  attestDeathMedicalViaApi,
  finalizeDeathCommunicationsViaApi,
  homologateEscapeViaApi,
  signReleaseGuideViaApi
} from '../../services/apiClient';
import {
  DEATH_CAUSE_LABELS,
  ESCAPE_MODALITY_LABELS,
  EXIT_MODALITY_LABELS,
  RELEASE_WORKFLOW_STAGE_LABELS,
  canAttestDeathMedical,
  canFinalizeDeathCommunications,
  canHomologateEscapeCommunication,
  canValidateAndSignReleaseGuide,
  detectOtherActiveProcesses,
  isAutopsyMandatoryForDeath,
  resolveReleaseStage,
  scanPreventiveDetentionAlerts,
  validateChainReleaseLock
} from '../../utils/exitWorkflow';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Eye,
  FileCheck2,
  Lock,
  Plus,
  Printer,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  X
} from 'lucide-react';

interface ReleaseWorkflowPanelProps {
  currentUser: PnapUser;
  operationalProvinceId: ProvinceId;
  apiActive: boolean;
  releases: ReleaseRecord[];
  allInmates: Inmate[];
  busy: boolean;
  setBusy: (b: boolean) => void;
  setFeedback: (fb: { type: 'ok' | 'err'; text: string } | null) => void;
  onStartNewExit: (presetInmate?: Inmate, presetReason?: 'CUMPRIMENTO_PENA' | 'LIBERDADE_PROVISORIA' | 'EVASAO' | 'OBITO') => void;
  onOpenDossier?: (inmateId: string) => void;
}

type ReleaseFilter = 'PENDING' | 'SOLTURAS' | 'CADEIA' | 'EVASAO' | 'OBITO' | 'ALL';

type ActiveAction = {
  releaseId: string;
  mode: 'SIGN_GUIDE' | 'HOMOLOGATE_ESCAPE' | 'DEATH_ATTEST' | 'DEATH_COMMS' | 'PRINT_DOCS';
} | null;

export const ReleaseWorkflowPanel: React.FC<ReleaseWorkflowPanelProps> = ({
  currentUser,
  operationalProvinceId,
  apiActive,
  releases,
  allInmates,
  busy,
  setBusy,
  setFeedback,
  onStartNewExit,
  onOpenDossier
}) => {
  const [filter, setFilter] = useState<ReleaseFilter>('PENDING');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [activeAction, setActiveAction] = useState<ActiveAction>(null);

  // Action states: Assinar Guia de Soltura
  const [signDelegationRef, setSignDelegationRef] = useState('');
  const [signPortariaBiometric, setSignPortariaBiometric] = useState(true);
  const [signPropertySigned, setSignPropertySigned] = useState(true);
  const [signPeculioClosed, setSignPeculioClosed] = useState(true);
  const [signUniformReturned, setSignUniformReturned] = useState(true);
  const [signChainNextProcess, setSignChainNextProcess] = useState(false);
  const [signNotes, setSignNotes] = useState('');

  // Action states: Homologar Evasão
  const [homologateNoticeRef, setHomologateNoticeRef] = useState('');
  const [homologateNotes, setHomologateNotes] = useState('');

  // Action states: Atestado Médico de Óbito (Saúde)
  const [deathCause, setDeathCause] = useState<DeathApparentCause>('MORTE_NATURAL');
  const [deathDateTime, setDeathDateTime] = useState(new Date().toISOString().slice(0, 16));
  const [deathLocType, setDeathLocType] = useState<'ESTABELECIMENTO_PRISIONAL' | 'HOSPITAL_EXTERNO'>('ESTABELECIMENTO_PRISIONAL');
  const [deathLocDetail, setDeathLocDetail] = useState('');
  const [deathDoctorName, setDeathDoctorName] = useState(currentUser.profile.fullName);
  const [deathDoctorOrder, setDeathDoctorOrder] = useState('OM-AO-');
  const [deathHealthUnit, setDeathHealthUnit] = useState('Posto Médico do Estabelecimento');
  const [deathCertNumber, setDeathCertNumber] = useState('');
  const [deathProlongedHospital, setDeathProlongedHospital] = useState(false);
  const [deathAutopsyRef, setDeathAutopsyRef] = useState('');

  // Action states: Comunicar Óbito & Auto de Espólio (Controlo Penal / Direção)
  const [familyNotifiedAt, setFamilyNotifiedAt] = useState(new Date().toISOString().slice(0, 16));
  const [familyChannel, setFamilyChannel] = useState('Chamada telefónica registada e ofício presencial');
  const [familyRecipientName, setFamilyRecipientName] = useState('');
  const [familyRecipientBi, setFamilyRecipientBi] = useState('');
  const [familyRecipientSigned, setFamilyRecipientSigned] = useState(true);
  const [handoverRef, setHandoverRef] = useState('');
  const [courtNoticeRef, setCourtNoticeRef] = useState('');
  const [civilRegistryRef, setCivilRegistryRef] = useState('');

  const scopedReleases = useMemo(() => {
    const role = currentUser.assignments.role;
    const isGlobal =
      role === 'CENTRAL_ADMIN' ||
      (role === 'AUDITOR_INSPECTOR' && currentUser.assignments.assignedProvinceId === 'all');
    return releases.filter((rel) => {
      if (isGlobal) return true;
      if (rel.provinceId !== operationalProvinceId) return false;
      if (
        role !== 'PROVINCIAL_COMMAND' &&
        role !== 'AUDITOR_INSPECTOR' &&
        currentUser.assignments.assignedEstablishmentId &&
        rel.establishmentId !== currentUser.assignments.assignedEstablishmentId
      ) {
        return false;
      }
      return true;
    });
  }, [releases, currentUser, operationalProvinceId]);

  const preventiveAlerts = useMemo(() => {
    const role = currentUser.assignments.role;
    const isGlobal = role === 'CENTRAL_ADMIN';
    const scopedInmates = allInmates.filter((inm) => {
      if (isGlobal) return inm.provinceId === operationalProvinceId || true;
      if (inm.provinceId !== operationalProvinceId) return false;
      if (
        role !== 'PROVINCIAL_COMMAND' &&
        role !== 'AUDITOR_INSPECTOR' &&
        currentUser.assignments.assignedEstablishmentId &&
        inm.establishmentId !== currentUser.assignments.assignedEstablishmentId
      ) {
        return false;
      }
      return true;
    });
    const processesByInmate: Record<string, JudicialProcess[]> = {};
    scopedInmates.forEach((inm) => {
      processesByInmate[inm.inmateId] = pnapStore.getProcessesForInmateOffline(inm.inmateId);
    });
    return scanPreventiveDetentionAlerts(scopedInmates, processesByInmate);
  }, [allInmates, currentUser, operationalProvinceId]);

  const counts = useMemo(() => {
    let pending = 0;
    let solturas = 0;
    let cadeia = 0;
    let evasao = 0;
    let obito = 0;
    scopedReleases.forEach((rel) => {
      const stage = resolveReleaseStage(rel);
      if (
        stage === 'SOLTURA_INSTRUIDA_AGUARDA_ASSINATURA' ||
        stage === 'EVASAO_REGISTADA_AGUARDA_HOMOLOGACAO' ||
        stage === 'OBITO_ATESTADO_SAUDE_PENDENTE' ||
        stage === 'OBITO_ATESTADO_AGUARDA_OFICIOS'
      ) {
        pending += 1;
      }
      if (rel.reason === 'EVASAO') evasao += 1;
      else if (rel.reason === 'OBITO') obito += 1;
      else if (rel.reason !== 'PASSE_EXTRAPENAL' && rel.reason !== 'TRANSFERENCIA') solturas += 1;
      if (stage === 'LIBERTADO_MANTIDO_OUTRO_PROCESSO') cadeia += 1;
    });
    return { pending, solturas, cadeia, evasao, obito, all: scopedReleases.length };
  }, [scopedReleases]);

  const filteredReleases = useMemo(() => {
    return scopedReleases.filter((rel) => {
      const stage = resolveReleaseStage(rel);
      if (filter === 'PENDING') {
        return (
          stage === 'SOLTURA_INSTRUIDA_AGUARDA_ASSINATURA' ||
          stage === 'EVASAO_REGISTADA_AGUARDA_HOMOLOGACAO' ||
          stage === 'OBITO_ATESTADO_SAUDE_PENDENTE' ||
          stage === 'OBITO_ATESTADO_AGUARDA_OFICIOS'
        );
      }
      if (filter === 'SOLTURAS') {
        return !['EVASAO', 'OBITO', 'PASSE_EXTRAPENAL', 'TRANSFERENCIA'].includes(rel.reason);
      }
      if (filter === 'CADEIA') return stage === 'LIBERTADO_MANTIDO_OUTRO_PROCESSO';
      if (filter === 'EVASAO') return rel.reason === 'EVASAO';
      if (filter === 'OBITO') return rel.reason === 'OBITO';
      return true;
    });
  }, [scopedReleases, filter]);

  const openSignDrawer = (rel: ReleaseRecord) => {
    const procs = pnapStore.getProcessesForInmateOffline(rel.inmateId);
    const { remainingActive } = detectOtherActiveProcesses(procs, rel.extinguishProcessId);
    setSignDelegationRef('');
    setSignPortariaBiometric(rel.exitChecklist?.portariaBiometricVerified ?? true);
    setSignPropertySigned(rel.exitChecklist?.propertyReturnTermSignedByInmate ?? true);
    setSignPeculioClosed(rel.exitChecklist?.peculioClosedAndDelivered ?? true);
    setSignUniformReturned(rel.exitChecklist?.stateUniformAndBeddingReturned ?? true);
    setSignChainNextProcess(remainingActive.length > 0);
    setSignNotes('');
    setActiveAction({ releaseId: rel.releaseId, mode: 'SIGN_GUIDE' });
  };

  const openDeathAttestDrawer = (rel: ReleaseRecord) => {
    setDeathCause(rel.deathData?.apparentCause || 'MORTE_NATURAL');
    setDeathDateTime(rel.deathData?.deathDateTime || `${rel.releaseDate}T12:00`);
    setDeathLocType(rel.deathData?.deathLocationType || 'ESTABELECIMENTO_PRISIONAL');
    setDeathLocDetail(rel.deathData?.deathLocationDetail || rel.establishmentId);
    setDeathDoctorName(currentUser.profile.fullName);
    setDeathDoctorOrder(rel.deathData?.attestingDoctorOrderNumber || 'OM-AO-');
    setDeathHealthUnit(rel.deathData?.healthUnitName || 'Posto Médico do Estabelecimento');
    setDeathCertNumber(rel.deathData?.deathCertificateNumber || rel.alvaraNumber || '');
    setDeathProlongedHospital(Boolean(rel.deathData?.prolongedHospitalNaturalDeathConfirmed));
    setDeathAutopsyRef(rel.deathData?.autopsyDispatchedRef || '');
    setActiveAction({ releaseId: rel.releaseId, mode: 'DEATH_ATTEST' });
  };

  const openDeathCommsDrawer = (rel: ReleaseRecord) => {
    const inmate = allInmates.find((i) => i.inmateId === rel.inmateId);
    setFamilyNotifiedAt(new Date().toISOString().slice(0, 16));
    setFamilyChannel('Chamada telefónica e termo presencial');
    setFamilyRecipientName(inmate?.profile.emergencyContact?.name || '');
    setFamilyRecipientBi('');
    setFamilyRecipientSigned(true);
    setHandoverRef('');
    setCourtNoticeRef('');
    setCivilRegistryRef('');
    setActiveAction({ releaseId: rel.releaseId, mode: 'DEATH_COMMS' });
  };

  const handleSignReleaseGuide = async (rel: ReleaseRecord) => {
    const checklistPayload: ExitChecklistData = {
      ...(rel.exitChecklist || {}),
      portariaBiometricVerified: signPortariaBiometric,
      propertyReturnTermSignedByInmate: signPropertySigned,
      propertyLiquidated: signPropertySigned,
      peculioClosedAndDelivered: signPeculioClosed,
      stateUniformAndBeddingReturned: signUniformReturned
    };
    const procsForLock = pnapStore.getProcessesForInmateOffline(rel.inmateId);
    const chainLock = validateChainReleaseLock(procsForLock, {
      modality: rel.reason,
      extinguishProcessId: rel.extinguishProcessId,
      checklist: checklistPayload,
      warrantNumber: rel.alvaraNumber,
      warrantIssuerAuthority: rel.judgeName,
      warrantValidUntil: checklistPayload.warrantValidUntil,
      warrantTargetProcessId: checklistPayload.warrantTargetProcessId,
      warrantTargetInmateId: checklistPayload.warrantTargetInmateId,
      warrantRevoked: checklistPayload.warrantRevoked,
      warrantStatus: checklistPayload.warrantStatus,
      inmateId: rel.inmateId,
      referenceDateIso: rel.releaseDate
    });
    if (!chainLock.allowedForProcessExtinction) {
      setFeedback({
        type: 'err',
        text: chainLock.blockingReason || 'Mandado inválido ou bloqueio legal ativo.'
      });
      return;
    }
    if (chainLock.resultingMode === 'MANTIDO_OUTRO_PROCESSO' && !signChainNextProcess) {
      setFeedback({
        type: 'err',
        text:
          chainLock.blockingReason ||
          'Trava Cadeia-a-Cadeia: confirme manutenção à ordem do processo seguinte.'
      });
      return;
    }
    if (!apiActive) {
      const res = pnapStore.signReleaseGuideOffline(currentUser, rel.releaseId, {
        exitChecklist: checklistPayload,
        delegatedByDirectorRef: signDelegationRef.trim() || undefined,
        chainNextProcess: signChainNextProcess,
        notes: signNotes.trim() || undefined
      });
      setFeedback({ type: res.success ? 'ok' : 'err', text: res.message });
      if (res.success) setActiveAction(null);
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      const targetInmate = allInmates.find((i) => i.inmateId === rel.inmateId);
      const res = await signReleaseGuideViaApi(rel.releaseId, {
        exitChecklist: checklistPayload,
        delegatedByDirectorRef: signDelegationRef.trim() || undefined,
        chainNextProcess: signChainNextProcess,
        notes: signNotes.trim() || undefined,
        expectedVersion: targetInmate?.version
      });
      if (res.record) pnapStore.upsertLiveRelease(res.record);
      if (res.inmate) pnapStore.upsertLiveInmate(res.inmate);
      setFeedback({ type: 'ok', text: res.message });
      setActiveAction(null);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Erro ao assinar Guia de Soltura.'
      });
    } finally {
      setBusy(false);
    }
  };

  const handleHomologateEscape = async (rel: ReleaseRecord) => {
    if (!apiActive) {
      const res = pnapStore.homologateEscapeOffline(currentUser, rel.releaseId, {
        pgrPnNoticeRef: homologateNoticeRef.trim() || undefined,
        notes: homologateNotes.trim() || undefined
      });
      setFeedback({ type: res.success ? 'ok' : 'err', text: res.message });
      if (res.success) setActiveAction(null);
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const res = await homologateEscapeViaApi(rel.releaseId, {
        pgrPnNoticeRef: homologateNoticeRef.trim() || undefined,
        notes: homologateNotes.trim() || undefined
      });
      if (res.record) pnapStore.upsertLiveRelease(res.record);
      setFeedback({ type: 'ok', text: res.message });
      setActiveAction(null);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao homologar evasão.'
      });
    } finally {
      setBusy(false);
    }
  };

  const handleAttestDeath = async (rel: ReleaseRecord) => {
    if (!deathCertNumber.trim() || !deathDoctorName.trim() || !deathDoctorOrder.trim()) {
      setFeedback({
        type: 'err',
        text: 'Informe número do certificado de óbito, médico atestante e n.º Ordem.'
      });
      return;
    }
    const payload = {
      apparentCause: deathCause,
      deathDateTime,
      deathLocationType: deathLocType,
      deathLocationDetail: deathLocDetail.trim() || rel.establishmentId,
      attestingDoctorName: deathDoctorName.trim(),
      attestingDoctorOrderNumber: deathDoctorOrder.trim(),
      healthUnitName: deathHealthUnit.trim(),
      deathCertificateNumber: deathCertNumber.trim(),
      prolongedHospitalNaturalDeathConfirmed: deathProlongedHospital,
      autopsyDispatchedRef: deathAutopsyRef.trim() || undefined
    };
    if (!apiActive) {
      const res = pnapStore.attestDeathMedicalOffline(currentUser, rel.releaseId, payload);
      setFeedback({ type: res.success ? 'ok' : 'err', text: res.message });
      if (res.success) setActiveAction(null);
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const res = await attestDeathMedicalViaApi(rel.releaseId, payload);
      if (res.record) pnapStore.upsertLiveRelease(res.record);
      setFeedback({ type: 'ok', text: res.message });
      setActiveAction(null);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao atestar óbito.'
      });
    } finally {
      setBusy(false);
    }
  };

  const handleFinalizeDeathComms = async (rel: ReleaseRecord) => {
    if (!familyRecipientName.trim() || !familyRecipientBi.trim()) {
      setFeedback({
        type: 'err',
        text: 'Informe nome e BI do familiar/representante recetor no Auto de Entrega.'
      });
      return;
    }
    const payload = {
      familyNotifiedAt,
      familyNotificationChannel: familyChannel,
      familyRecipientName: familyRecipientName.trim(),
      familyRecipientBi: familyRecipientBi.trim(),
      familyRecipientSigned,
      bodyAndPropertyHandoverRef: handoverRef.trim() || undefined,
      courtPgrNoticeRef: courtNoticeRef.trim() || undefined,
      civilRegistryNoticeRef: civilRegistryRef.trim() || undefined
    };
    if (!apiActive) {
      const res = pnapStore.finalizeDeathCommunicationsOffline(currentUser, rel.releaseId, payload);
      setFeedback({ type: res.success ? 'ok' : 'err', text: res.message });
      if (res.success) setActiveAction(null);
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const res = await finalizeDeathCommunicationsViaApi(rel.releaseId, payload);
      if (res.record) pnapStore.upsertLiveRelease(res.record);
      if (res.inmate) pnapStore.upsertLiveInmate(res.inmate);
      setFeedback({ type: 'ok', text: res.message });
      setActiveAction(null);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao comunicar óbito e encerrar processo.'
      });
    } finally {
      setBusy(false);
    }
  };

  const printRel = useMemo(
    () =>
      activeAction?.mode === 'PRINT_DOCS'
        ? scopedReleases.find((r) => r.releaseId === activeAction.releaseId) || null
        : null,
    [activeAction, scopedReleases]
  );

  const autopsyRequiredInDrawer = isAutopsyMandatoryForDeath({
    apparentCause: deathCause,
    deathLocationType: deathLocType,
    prolongedHospitalNaturalDeathConfirmed: deathProlongedHospital
  });

  return (
    <div className="space-y-3">
      {/* Alertas Automáticos de Excesso de Prisão Preventiva (15d / 5d / Vencido) */}
      {preventiveAlerts.length > 0 && (
        <div className="bg-amber-950/25 border border-amber-700/50 rounded-2xl p-3 space-y-2">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 text-xs font-bold text-amber-200">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                Vigilância de Prisão Preventiva · {preventiveAlerts.length} alerta(s) de prazo legal (15d / 5d)
              </span>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {preventiveAlerts.slice(0, 4).map((al) => {
              const targetInm = allInmates.find((i) => i.inmateId === al.inmateId);
              return (
                <div
                  key={al.inmateId}
                  className="bg-[#0b192c] border border-amber-800/40 rounded-xl px-3 py-2 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white truncate">{al.fullName}</div>
                    <div className="text-[11px] text-slate-400 font-mono truncate tabular-nums">
                      {al.matricula} · {al.processNumber} · Limite {al.deadlineDate}
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                      <span
                        className={`text-[11px] font-bold tabular-nums ${
                          al.severity === 'CRITICO_VENCIDO' || al.severity === 'CRITICO_5D'
                            ? 'text-rose-400'
                            : 'text-amber-300'
                        }`}
                      >
                        {al.label}
                      </span>
                      {al.tacitMaintenanceBlocked && (
                        <span className="text-[10px] font-bold bg-rose-950 text-rose-200 border border-rose-700/70 px-1.5 py-0.5 rounded">
                          EXCESSO PP
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {onOpenDossier && (
                      <button
                        type="button"
                        onClick={() => onOpenDossier(al.inmateId)}
                        className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] cursor-pointer"
                      >
                        FUR
                      </button>
                    )}
                    {targetInm && (
                      <button
                        type="button"
                        onClick={() => onStartNewExit(targetInm, 'LIBERDADE_PROVISORIA')}
                        className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200 text-[11px] font-semibold cursor-pointer"
                      >
                        Instruir Soltura
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Barra de Filtros + Acção Nova Saída */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1.5 flex-wrap">
          {(
            [
              { id: 'PENDING', label: `Pendentes (${counts.pending})` },
              { id: 'SOLTURAS', label: `Solturas (${counts.solturas})` },
              { id: 'CADEIA', label: `Cadeia a Cadeia (${counts.cadeia})` },
              { id: 'EVASAO', label: `Evasões (${counts.evasao})` },
              { id: 'OBITO', label: `Óbitos (${counts.obito})` },
              { id: 'ALL', label: `Todos (${counts.all})` }
            ] as Array<{ id: ReleaseFilter; label: string }>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                filter === tab.id
                  ? 'bg-blue-600 text-white'
                  : 'bg-[#10233f] text-slate-300 border border-blue-900/50 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => onStartNewExit()}
          className="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Registar Saída / Baixa</span>
        </button>
      </div>

      {/* Lista de Registos NEP */}
      {filteredReleases.length === 0 ? (
        <div className="bg-[#10233f] border border-blue-900/40 rounded-2xl p-6 text-center text-xs text-slate-400">
          Nenhum registo encontrado neste filtro para a jurisdição selecionada.
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredReleases.map((rel) => {
            const stage = resolveReleaseStage(rel);
            const isExpanded = Boolean(expandedIds[rel.releaseId]);
            const isSignOpen =
              activeAction?.releaseId === rel.releaseId && activeAction.mode === 'SIGN_GUIDE';
            const isEscapeOpen =
              activeAction?.releaseId === rel.releaseId && activeAction.mode === 'HOMOLOGATE_ESCAPE';
            const isDeathAttestOpen =
              activeAction?.releaseId === rel.releaseId && activeAction.mode === 'DEATH_ATTEST';
            const isDeathCommsOpen =
              activeAction?.releaseId === rel.releaseId && activeAction.mode === 'DEATH_COMMS';

            const provName = PROVINCES_DATA[rel.provinceId]?.name || rel.provinceId.toUpperCase();
            const signPerm = canValidateAndSignReleaseGuide(
              currentUser,
              rel.provinceId,
              rel.establishmentId,
              signDelegationRef
            );
            const isPenalChiefCandidate = currentUser.assignments.role === 'PENAL_CONTROL';
            const escapeHomPerm = canHomologateEscapeCommunication(
              currentUser,
              rel.provinceId,
              rel.establishmentId
            );
            const deathMedPerm = canAttestDeathMedical(
              currentUser,
              rel.provinceId,
              rel.establishmentId
            );
            const deathFinPerm = canFinalizeDeathCommunications(
              currentUser,
              rel.provinceId,
              rel.establishmentId
            );

            const relatedProcs = pnapStore.getProcessesForInmateOffline(rel.inmateId);
            const { remainingActive: signRemainingProcs } = detectOtherActiveProcesses(
              relatedProcs,
              rel.extinguishProcessId
            );

            const stageColor =
              stage === 'SOLTURA_HOMOLOGADA_CONCLUIDA' || stage === 'OBITO_CONCLUIDO'
                ? 'text-emerald-300'
                : stage === 'LIBERTADO_MANTIDO_OUTRO_PROCESSO'
                ? 'text-blue-300'
                : stage === 'EVASAO_REGISTADA_AGUARDA_HOMOLOGACAO' || stage === 'EVASAO_HOMOLOGADA'
                ? 'text-rose-300'
                : 'text-amber-300';

            return (
              <div
                key={rel.releaseId}
                className="bg-[#10233f] border border-blue-900/50 rounded-2xl p-3.5 space-y-2.5"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <strong className="text-white text-sm truncate">{rel.fullName}</strong>
                      <span className="text-[11px] font-mono text-emerald-300 tabular-nums">
                        {rel.matricula}
                      </span>
                      <span className={`text-[11px] font-semibold ${stageColor}`}>
                        · {RELEASE_WORKFLOW_STAGE_LABELS[stage]}
                      </span>
                    </div>

                    <div className="text-[11px] text-slate-300 flex items-center gap-1.5 flex-wrap">
                      <span className="font-semibold text-slate-200">
                        {EXIT_MODALITY_LABELS[rel.reason] || rel.reason}
                      </span>
                      <span>·</span>
                      <span className="font-mono">{rel.alvaraNumber}</span>
                      <span>·</span>
                      <span>{rel.judgeName}</span>
                    </div>

                    <div className="text-[11px] text-slate-400 flex items-center gap-1.5 flex-wrap tabular-nums">
                      <span>{provName}</span>
                      <span>·</span>
                      <span>{rel.establishmentId}</span>
                      <span>·</span>
                      <span>{rel.releaseDate}</span>
                      {rel.releaseGuideNumber && (
                        <>
                          <span>·</span>
                          <span className="text-emerald-300 font-mono">Guia {rel.releaseGuideNumber}</span>
                        </>
                      )}
                      {rel.nextActiveProcessNumber && (
                        <>
                          <span>·</span>
                          <span className="text-blue-300 font-mono">
                            Mantido à ordem: {rel.nextActiveProcessNumber}
                          </span>
                        </>
                      )}
                      {rel.escapeData?.captureWarrantBulletinNumber && (
                        <>
                          <span>·</span>
                          <span className="text-rose-300 font-mono">
                            {rel.escapeData.captureWarrantBulletinNumber} · {rel.escapeData.internalInquiryNumber}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Ações de Fluxo por Perfil (Matriz de Permissões) */}
                  <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                    {stage === 'SOLTURA_INSTRUIDA_AGUARDA_ASSINATURA' &&
                      (signPerm.allowed || isPenalChiefCandidate) && (
                        <button
                          type="button"
                          onClick={() => openSignDrawer(rel)}
                          className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] flex items-center gap-1.5 cursor-pointer"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>
                            {signPerm.allowed ? 'Validar e Assinar Guia' : 'Assinar p/ Delegação'}
                          </span>
                        </button>
                      )}

                    {stage === 'EVASAO_REGISTADA_AGUARDA_HOMOLOGACAO' && escapeHomPerm.allowed && (
                      <button
                        type="button"
                        onClick={() => {
                          setHomologateNoticeRef('');
                          setHomologateNotes('');
                          setActiveAction({ releaseId: rel.releaseId, mode: 'HOMOLOGATE_ESCAPE' });
                        }}
                        className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-[11px] flex items-center gap-1.5 cursor-pointer"
                      >
                        <ShieldAlert className="w-3.5 h-3.5" />
                        <span>Homologar PGR / PN</span>
                      </button>
                    )}

                    {stage === 'OBITO_ATESTADO_SAUDE_PENDENTE' &&
                      (deathMedPerm.allowed ? (
                        <button
                          type="button"
                          onClick={() => openDeathAttestDrawer(rel)}
                          className="px-3 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-[11px] flex items-center gap-1.5 cursor-pointer"
                        >
                          <Stethoscope className="w-3.5 h-3.5" />
                          <span>Atestar Óbito (Médico)</span>
                        </button>
                      ) : (
                        <span className="text-[11px] text-amber-300 flex items-center gap-1 px-2 py-1">
                          <Lock className="w-3 h-3" />
                          <span>Aguarda Médico/Saúde</span>
                        </span>
                      ))}

                    {stage === 'OBITO_ATESTADO_AGUARDA_OFICIOS' &&
                      (deathFinPerm.allowed ? (
                        <button
                          type="button"
                          onClick={() => openDeathCommsDrawer(rel)}
                          className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-[11px] flex items-center gap-1.5 cursor-pointer"
                        >
                          <FileCheck2 className="w-3.5 h-3.5" />
                          <span>Ofícios & Auto de Espólio</span>
                        </button>
                      ) : (
                        <span className="text-[11px] text-slate-400 flex items-center gap-1 px-2 py-1">
                          <Eye className="w-3 h-3" />
                          <span>Aguarda Controlo Penal / Direção</span>
                        </span>
                      ))}

                    <button
                      type="button"
                      onClick={() =>
                        setActiveAction({ releaseId: rel.releaseId, mode: 'PRINT_DOCS' })
                      }
                      className="px-2.5 py-1.5 rounded-xl bg-[#0b192c] border border-blue-900/60 hover:border-blue-600 text-slate-200 text-[11px] flex items-center gap-1 cursor-pointer"
                      title="Imprimir Documentos Oficiais"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Documentos</span>
                    </button>

                    {onOpenDossier && (
                      <button
                        type="button"
                        onClick={() => onOpenDossier(rel.inmateId)}
                        className="px-2.5 py-1.5 rounded-xl bg-[#0b192c] border border-blue-900/60 hover:border-blue-600 text-slate-300 text-[11px] cursor-pointer"
                      >
                        FUR
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        setExpandedIds((prev) => ({
                          ...prev,
                          [rel.releaseId]: !prev[rel.releaseId]
                        }))
                      }
                      className="p-1.5 rounded-xl bg-[#0b192c] border border-blue-900/50 text-slate-300 hover:text-white cursor-pointer"
                      aria-label="Expandir detalhes"
                    >
                      {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* Drawer 1: Validar e Assinar Guia de Soltura */}
                {isSignOpen && (
                  <div className="bg-[#0b192c] border border-emerald-700/50 rounded-xl p-3 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-emerald-300">
                        Validação Final e Assinatura da Guia de Soltura
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveAction(null)}
                        className="text-slate-400 hover:text-white cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    {signRemainingProcs.length > 0 && (
                      <div className="bg-blue-950/50 border border-blue-700/60 rounded-xl p-2.5 space-y-1.5">
                        <div className="text-xs font-bold text-blue-200 flex items-center gap-1.5">
                          <Scale className="w-4 h-4 text-blue-400" />
                          <span>
                            Trava Cadeia a Cadeia: {signRemainingProcs.length} processo(s) ativo(s) (
                            {signRemainingProcs
                              .map((p) => `${p.processNumber}${p.processRole === 'A_ORDEM' ? ' [À ORDEM]' : ''}`)
                              .join(', ')})
                          </span>
                        </div>
                        <label className="flex items-center gap-2 text-[11px] text-slate-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={signChainNextProcess}
                            onChange={(e) => setSignChainNextProcess(e.target.checked)}
                            className="accent-blue-500"
                          />
                          <span>
                            Extinto apenas o processo atual · manter recluso fisicamente à ordem do processo seguinte (liberdade física bloqueada)
                          </span>
                        </label>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                      <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={signPortariaBiometric}
                          onChange={(e) => setSignPortariaBiometric(e.target.checked)}
                          className="accent-emerald-500"
                        />
                        <span>Identidade e biometria confirmadas na Portaria</span>
                      </label>
                      <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={signPropertySigned}
                          onChange={(e) => setSignPropertySigned(e.target.checked)}
                          className="accent-emerald-500"
                        />
                        <span>Termo de entrega do Espólio assinado</span>
                      </label>
                      <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={signPeculioClosed}
                          onChange={(e) => setSignPeculioClosed(e.target.checked)}
                          className="accent-emerald-500"
                        />
                        <span>Saldo do Pecúlio encerrado e entregue</span>
                      </label>
                      <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={signUniformReturned}
                          onChange={(e) => setSignUniformReturned(e.target.checked)}
                          className="accent-emerald-500"
                        />
                        <span>Uniforme e enxoval do Estado devolvidos</span>
                      </label>
                    </div>

                    {isPenalChiefCandidate && (
                      <input
                        type="text"
                        value={signDelegationRef}
                        onChange={(e) => setSignDelegationRef(e.target.value)}
                        placeholder="Referência do Despacho de Delegação do Diretor (obrigatória para Controlo Penal) *"
                        className="w-full bg-[#10233f] border border-amber-700/60 rounded-xl px-3 py-1.5 text-xs text-white placeholder:text-slate-400"
                      />
                    )}

                    <input
                      type="text"
                      value={signNotes}
                      onChange={(e) => setSignNotes(e.target.value)}
                      placeholder="Observações finais da Direção (opcional)"
                      className="w-full bg-[#10233f] border border-blue-900/60 rounded-xl px-3 py-1.5 text-xs text-white placeholder:text-slate-500"
                    />

                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveAction(null)}
                        className="px-3 py-1.5 rounded-xl bg-slate-800 text-slate-300 text-xs cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        disabled={busy || (isPenalChiefCandidate && !signDelegationRef.trim())}
                        onClick={() => handleSignReleaseGuide(rel)}
                        className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs cursor-pointer disabled:opacity-50"
                      >
                        Assinar Guia e Executar Saída
                      </button>
                    </div>
                  </div>
                )}

                {/* Drawer 2: Homologar Comunicação de Evasão à PGR / PN */}
                {isEscapeOpen && (
                  <div className="bg-[#0b192c] border border-rose-700/50 rounded-xl p-3 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-rose-300">
                        Homologação de Evasão e Comunicação Oficial à PGR / Polícia Nacional / SIC
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveAction(null)}
                        className="text-slate-400 hover:text-white cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={homologateNoticeRef}
                        onChange={(e) => setHomologateNoticeRef(e.target.value)}
                        placeholder="N.º Ofício PGR / PN / SIC (auto se vazio)"
                        className="w-full bg-[#10233f] border border-blue-900/60 rounded-xl px-3 py-1.5 text-xs text-white font-mono"
                      />
                      <input
                        type="text"
                        value={homologateNotes}
                        onChange={(e) => setHomologateNotes(e.target.value)}
                        placeholder="Despacho / diretiva de averiguação interna"
                        className="w-full bg-[#10233f] border border-blue-900/60 rounded-xl px-3 py-1.5 text-xs text-white"
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveAction(null)}
                        className="px-3 py-1.5 rounded-xl bg-slate-800 text-slate-300 text-xs cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleHomologateEscape(rel)}
                        className="px-4 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs cursor-pointer disabled:opacity-50"
                      >
                        Homologar Comunicação PGR / PN
                      </button>
                    </div>
                  </div>
                )}

                {/* Drawer 3: Atestar Óbito & Dados Clínicos (Exclusivo Saúde / Médico) */}
                {isDeathAttestOpen && (
                  <div className="bg-[#0b192c] border border-cyan-700/50 rounded-xl p-3 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-cyan-300">
                        Atestado Médico de Óbito e Registo Clínico (Art. 176.º NEP)
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveAction(null)}
                        className="text-slate-400 hover:text-white cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      <select
                        value={deathCause}
                        onChange={(e) => setDeathCause(e.target.value as DeathApparentCause)}
                        className="bg-[#10233f] border border-blue-900/60 rounded-xl px-3 py-1.5 text-white"
                      >
                        {Object.entries(DEATH_CAUSE_LABELS).map(([k, lbl]) => (
                          <option key={k} value={k}>
                            {lbl}
                          </option>
                        ))}
                      </select>
                      <input
                        type="datetime-local"
                        value={deathDateTime}
                        onChange={(e) => setDeathDateTime(e.target.value)}
                        className="bg-[#10233f] border border-blue-900/60 rounded-xl px-3 py-1.5 text-white"
                      />
                      <select
                        value={deathLocType}
                        onChange={(e) =>
                          setDeathLocType(
                            e.target.value as 'ESTABELECIMENTO_PRISIONAL' | 'HOSPITAL_EXTERNO'
                          )
                        }
                        className="bg-[#10233f] border border-blue-900/60 rounded-xl px-3 py-1.5 text-white"
                      >
                        <option value="ESTABELECIMENTO_PRISIONAL">No Estabelecimento Prisional</option>
                        <option value="HOSPITAL_EXTERNO">Em Hospital Externo</option>
                      </select>
                      <input
                        type="text"
                        value={deathLocDetail}
                        onChange={(e) => setDeathLocDetail(e.target.value)}
                        placeholder="Local exato / Unidade hospitalar *"
                        className="bg-[#10233f] border border-blue-900/60 rounded-xl px-3 py-1.5 text-white"
                      />
                      <input
                        type="text"
                        value={deathDoctorName}
                        onChange={(e) => setDeathDoctorName(e.target.value)}
                        placeholder="Nome do Médico Atestante *"
                        className="bg-[#10233f] border border-blue-900/60 rounded-xl px-3 py-1.5 text-white"
                      />
                      <input
                        type="text"
                        value={deathDoctorOrder}
                        onChange={(e) => setDeathDoctorOrder(e.target.value)}
                        placeholder="N.º Ordem dos Médicos *"
                        className="bg-[#10233f] border border-blue-900/60 rounded-xl px-3 py-1.5 text-white font-mono"
                      />
                      <input
                        type="text"
                        value={deathHealthUnit}
                        onChange={(e) => setDeathHealthUnit(e.target.value)}
                        placeholder="Unidade Sanitária *"
                        className="bg-[#10233f] border border-blue-900/60 rounded-xl px-3 py-1.5 text-white"
                      />
                      <input
                        type="text"
                        value={deathCertNumber}
                        onChange={(e) => setDeathCertNumber(e.target.value)}
                        placeholder="N.º Certificado Médico de Óbito *"
                        className="bg-[#10233f] border border-blue-900/60 rounded-xl px-3 py-1.5 text-white font-mono"
                      />
                    </div>

                    {deathCause === 'MORTE_NATURAL' && deathLocType === 'HOSPITAL_EXTERNO' && (
                      <label className="flex items-center gap-2 text-[11px] text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={deathProlongedHospital}
                          onChange={(e) => setDeathProlongedHospital(e.target.checked)}
                          className="accent-cyan-500"
                        />
                        <span>Morte natural confirmada após internamento hospitalar prolongado (dispensa autópsia)</span>
                      </label>
                    )}

                    {autopsyRequiredInDrawer && (
                      <div className="bg-amber-950/30 border border-amber-700/50 rounded-xl p-2 space-y-1.5">
                        <div className="text-[11px] font-bold text-amber-300">
                          Autópsia Médico-Legal Obrigatória (Art. 177.º NEP)
                        </div>
                        <input
                          type="text"
                          value={deathAutopsyRef}
                          onChange={(e) => setDeathAutopsyRef(e.target.value)}
                          placeholder="Guia / Ofício de Envio ao Instituto de Medicina Legal *"
                          className="w-full bg-[#10233f] border border-amber-700/60 rounded-xl px-3 py-1.5 text-xs text-white font-mono"
                        />
                      </div>
                    )}

                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveAction(null)}
                        className="px-3 py-1.5 rounded-xl bg-slate-800 text-slate-300 text-xs cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        disabled={busy || (autopsyRequiredInDrawer && !deathAutopsyRef.trim())}
                        onClick={() => handleAttestDeath(rel)}
                        className="px-4 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs cursor-pointer disabled:opacity-50"
                      >
                        Registar Atestado Médico
                      </button>
                    </div>
                  </div>
                )}

                {/* Drawer 4: Comunicar Óbito ao Tribunal / Registo Civil & Auto Espólio (Controlo Penal / Direção) */}
                {isDeathCommsOpen && (
                  <div className="bg-[#0b192c] border border-blue-700/50 rounded-xl p-3 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-blue-300">
                        Ofícios (Tribunal / PGR / Registo Civil) e Auto de Entrega do Corpo e Espólio
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveAction(null)}
                        className="text-slate-400 hover:text-white cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      <input
                        type="datetime-local"
                        value={familyNotifiedAt}
                        onChange={(e) => setFamilyNotifiedAt(e.target.value)}
                        className="bg-[#10233f] border border-blue-900/60 rounded-xl px-3 py-1.5 text-white"
                      />
                      <input
                        type="text"
                        value={familyChannel}
                        onChange={(e) => setFamilyChannel(e.target.value)}
                        placeholder="Canal de comunicação à família *"
                        className="bg-[#10233f] border border-blue-900/60 rounded-xl px-3 py-1.5 text-white"
                      />
                      <input
                        type="text"
                        value={familyRecipientName}
                        onChange={(e) => setFamilyRecipientName(e.target.value)}
                        placeholder="Nome do familiar recetor (Corpo/Espólio) *"
                        className="bg-[#10233f] border border-blue-900/60 rounded-xl px-3 py-1.5 text-white"
                      />
                      <input
                        type="text"
                        value={familyRecipientBi}
                        onChange={(e) => setFamilyRecipientBi(e.target.value)}
                        placeholder="BI do familiar recetor *"
                        className="bg-[#10233f] border border-blue-900/60 rounded-xl px-3 py-1.5 text-white font-mono"
                      />
                      <input
                        type="text"
                        value={courtNoticeRef}
                        onChange={(e) => setCourtNoticeRef(e.target.value)}
                        placeholder="Ofício Tribunal / PGR (auto se vazio)"
                        className="bg-[#10233f] border border-blue-900/60 rounded-xl px-3 py-1.5 text-white font-mono"
                      />
                      <input
                        type="text"
                        value={civilRegistryRef}
                        onChange={(e) => setCivilRegistryRef(e.target.value)}
                        placeholder="Ofício Registo Civil (auto se vazio)"
                        className="bg-[#10233f] border border-blue-900/60 rounded-xl px-3 py-1.5 text-white font-mono"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-center text-xs">
                      <input
                        type="text"
                        value={handoverRef}
                        onChange={(e) => setHandoverRef(e.target.value)}
                        placeholder="N.º Auto de Entrega Corpo/Espólio (auto se vazio)"
                        className="bg-[#10233f] border border-blue-900/60 rounded-xl px-3 py-1.5 text-white font-mono"
                      />
                      <label className="flex items-center gap-2 text-[11px] text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={familyRecipientSigned}
                          onChange={(e) => setFamilyRecipientSigned(e.target.checked)}
                          className="accent-blue-500"
                        />
                        <span>Auto assinado pelo familiar / representante</span>
                      </label>
                    </div>

                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveAction(null)}
                        className="px-3 py-1.5 rounded-xl bg-slate-800 text-slate-300 text-xs cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        disabled={busy || !familyRecipientName.trim() || !familyRecipientBi.trim()}
                        onClick={() => handleFinalizeDeathComms(rel)}
                        className="px-4 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs cursor-pointer disabled:opacity-50"
                      >
                        Emitir Ofícios e Encerrar FUR (Óbito)
                      </button>
                    </div>
                  </div>
                )}

                {/* Detalhes Expandidos */}
                {isExpanded && (
                  <div className="bg-[#0b192c] border border-blue-900/40 rounded-xl p-3 space-y-2 text-[11px]">
                    {rel.exitChecklist && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-slate-300">
                        <div>
                          <span className="text-slate-500 block">Mandado / Ordem</span>
                          <span>
                            {rel.exitChecklist.issuingAuthorityOrgan || rel.judgeName}
                            {rel.exitChecklist.warrantAttachmentRef ? ` · ${rel.exitChecklist.warrantAttachmentRef}` : ''}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 block">Espólio & Pecúlio</span>
                          <span className="tabular-nums">
                            Espólio: {rel.exitChecklist.propertyReturnTermSignedByInmate ? 'Devolvido' : 'Pendente'} ·{' '}
                            Pecúlio: {(rel.exitChecklist.peculioBalanceAoa || 0).toLocaleString('pt-AO')} AOA
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 block">Documentos Gerados</span>
                          <span className="font-mono">
                            {[
                              rel.releaseGuideNumber,
                              rel.exitChecklist.freedomCertificateNumber,
                              rel.exitChecklist.courtExecutionNoticeNumber
                            ]
                              .filter(Boolean)
                              .join(' · ') || 'Pendente'}
                          </span>
                        </div>
                      </div>
                    )}

                    {rel.escapeData && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-slate-300">
                        <div>
                          <span className="text-slate-500 block">Modalidade & Local da Evasão</span>
                          <span>
                            {ESCAPE_MODALITY_LABELS[rel.escapeData.escapeMode]} · {rel.escapeData.exactLocation}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 block">Alertas e Averiguação</span>
                          <span className="font-mono">
                            Suspensão Pena: {rel.escapeData.sentenceCountSuspendedAt} ·{' '}
                            {rel.escapeData.captureWarrantBulletinNumber} · {rel.escapeData.internalInquiryNumber}
                            {rel.escapeData.pgrPnNoticeRef ? ` · ${rel.escapeData.pgrPnNoticeRef}` : ''}
                          </span>
                        </div>
                      </div>
                    )}

                    {rel.deathData && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-slate-300">
                        <div>
                          <span className="text-slate-500 block">Atestado Médico & Autópsia</span>
                          <span>
                            {(rel.deathData.apparentCause && DEATH_CAUSE_LABELS[rel.deathData.apparentCause]) ||
                              'Causa em apuramento'}{' '}
                            ·{' '}
                            {rel.deathData.attestingDoctorName || 'Pendente'} (
                            {rel.deathData.attestingDoctorOrderNumber || '-'})
                            {rel.deathData.autopsyMandatoryRequired
                              ? ` · Autópsia Obrigatória (${rel.deathData.autopsyDispatchedRef || 'Pendente'})`
                              : ' · Autópsia Dispensada'}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 block">Ofícios & Entrega Familiar</span>
                          <span className="font-mono">
                            {[
                              rel.deathData.courtPgrNoticeRef,
                              rel.deathData.civilRegistryNoticeRef,
                              rel.deathData.bodyAndPropertyHandoverRef
                            ]
                              .filter(Boolean)
                              .join(' · ') || 'Aguarda emissão'}
                          </span>
                        </div>
                      </div>
                    )}

                    {rel.stageHistory && rel.stageHistory.length > 0 && (
                      <div className="pt-1.5 border-t border-blue-900/40 space-y-1">
                        <span className="text-slate-500 font-semibold block">Cronologia</span>
                        {rel.stageHistory.map((h, idx) => (
                          <div key={idx} className="flex items-center gap-2 text-slate-400">
                            <Clock className="w-3 h-3 text-slate-500 shrink-0" />
                            <span className="font-mono tabular-nums">
                              {h.timestamp.replace('T', ' ').slice(0, 16)}
                            </span>
                            <span className="text-slate-200">{h.actorName}</span>
                            <span>·</span>
                            <span className="truncate">{h.detail}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Folha de Impressão Oficial */}
      {printRel && (
        <div className="fixed inset-0 z-[70] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white text-slate-900 w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="bg-slate-900 text-white px-5 py-3 flex items-center justify-between print:hidden">
              <div className="text-xs font-bold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <span>Pré-visualização Oficial · {printRel.fullName}</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Imprimir</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveAction(null)}
                  className="p-1 text-slate-300 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-6 overflow-y-auto space-y-4 text-xs leading-relaxed">
              <div className="text-center border-b border-slate-300 pb-3">
                <div className="font-bold uppercase tracking-wider text-slate-700">
                  República de Angola · Ministério do Interior
                </div>
                <div className="font-extrabold text-sm uppercase">
                  Serviço Penitenciário · {PROVINCES_DATA[printRel.provinceId]?.name || printRel.provinceId}
                </div>
                <div className="text-slate-600 mt-0.5">
                  Unidade: {printRel.establishmentId} ·{' '}
                  {printRel.reason === 'EVASAO'
                    ? 'MANDADO DE CAPTURA & AUTO DE AVERIGUAÇÕES (EVASÃO)'
                    : printRel.reason === 'OBITO'
                    ? 'OFÍCIO DE ÓBITO & AUTO DE ENTREGA DE ESPÓLIO'
                    : printRel.resultingStatus === 'MANTIDO_OUTRO_PROCESSO'
                    ? 'CERTIDÃO CADEIA A CADEIA (EXTINÇÃO PARCIAL / MANUTENÇÃO)'
                    : 'GUIA DE SOLTURA & CERTIFICADO DE LIBERDADE'}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200">
                <div>
                  <span className="text-slate-500 block">Recluso (FUR)</span>
                  <strong className="text-slate-900">{printRel.fullName}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Matrícula</span>
                  <strong className="font-mono">{printRel.matricula}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Modalidade / Motivo</span>
                  <strong>{EXIT_MODALITY_LABELS[printRel.reason]}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Documento / Referência</span>
                  <strong className="font-mono">{printRel.alvaraNumber}</strong>
                </div>
              </div>

              {printRel.reason === 'EVASAO' && printRel.escapeData && (
                <div className="space-y-2 border border-slate-200 p-3 rounded-xl">
                  <div>
                    <strong>Mandado de Captura:</strong> {printRel.escapeData.captureWarrantBulletinNumber} ·{' '}
                    <strong>Inquérito:</strong> {printRel.escapeData.internalInquiryNumber}
                  </div>
                  <div>
                    <strong>Suspensão de Contagem de Pena:</strong> {printRel.escapeData.sentenceCountSuspendedAt}
                  </div>
                  <div>
                    <strong>Circunstâncias:</strong> {printRel.escapeData.circumstancesAndMeans}
                  </div>
                  <div>
                    <strong>Destinatários do Alerta:</strong>{' '}
                    {printRel.escapeData.alertsDispatchedTo.join(', ')}
                  </div>
                </div>
              )}

              {printRel.reason === 'OBITO' && printRel.deathData && (
                <div className="space-y-2 border border-slate-200 p-3 rounded-xl">
                  <div>
                    <strong>Causa Aparente:</strong>{' '}
                    {(printRel.deathData.apparentCause && DEATH_CAUSE_LABELS[printRel.deathData.apparentCause]) ||
                      'Em apuramento'}{' '}
                    ·{' '}
                    <strong>Certificado:</strong> {printRel.deathData.deathCertificateNumber || printRel.alvaraNumber}
                  </div>
                  <div>
                    <strong>Médico Atestante:</strong> {printRel.deathData.attestingDoctorName} (
                    {printRel.deathData.attestingDoctorOrderNumber}) · {printRel.deathData.healthUnitName}
                  </div>
                  <div>
                    <strong>Ofícios:</strong> Tribunal/PGR {printRel.deathData.courtPgrNoticeRef || 'Pendente'} ·{' '}
                    Registo Civil {printRel.deathData.civilRegistryNoticeRef || 'Pendente'}
                  </div>
                  <div>
                    <strong>Auto de Entrega Corpo/Espólio:</strong>{' '}
                    {printRel.deathData.bodyAndPropertyHandoverRef || 'Pendente'} · Recetor:{' '}
                    {printRel.deathData.familyRecipientName || '-'} (BI {printRel.deathData.familyRecipientBi || '-'})
                  </div>
                </div>
              )}

              {!['EVASAO', 'OBITO', 'PASSE_EXTRAPENAL', 'TRANSFERENCIA'].includes(printRel.reason) && (
                <div className="space-y-2 border border-slate-200 p-3 rounded-xl">
                  <div>
                    <strong>Guia de Soltura:</strong> {printRel.releaseGuideNumber || 'Aguarda Assinatura'} ·{' '}
                    <strong>Certificado de Liberdade:</strong>{' '}
                    {printRel.exitChecklist?.freedomCertificateNumber ||
                      (printRel.resultingStatus === 'MANTIDO_OUTRO_PROCESSO'
                        ? 'Não aplicável (Mantido à ordem de outro processo)'
                        : 'Aguarda Assinatura')}
                  </div>
                  {printRel.nextActiveProcessNumber && (
                    <div className="text-blue-800 font-semibold">
                      Cadeia a Cadeia: Libertado no processo {printRel.extinguishedProcessNumber || '-'} · Mantido em custódia à ordem de {printRel.nextActiveProcessNumber}.
                    </div>
                  )}
                  <div>
                    <strong>Conferência Portaria / Espólio / Pecúlio:</strong> Biometria{' '}
                    {printRel.exitChecklist?.portariaBiometricVerified ? 'OK' : 'Pendente'} · Espólio{' '}
                    {printRel.exitChecklist?.propertyReturnTermSignedByInmate ? 'Assinado' : 'Pendente'} · Pecúlio{' '}
                    {(printRel.exitChecklist?.peculioBalanceAoa || 0).toLocaleString('pt-AO')} AOA · Uniforme{' '}
                    {printRel.exitChecklist?.stateUniformAndBeddingReturned ? 'Devolvido' : 'Pendente'}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-6 pt-6 text-center">
                <div>
                  <div className="border-t border-slate-400 pt-1 font-semibold">
                    {printRel.registeredBy}
                  </div>
                  <div className="text-[10px] text-slate-500">Instrução / Registo</div>
                </div>
                <div>
                  <div className="border-t border-slate-400 pt-1 font-semibold">
                    {printRel.approvedByDirector || 'Aguarda Homologação da Direção'}
                  </div>
                  <div className="text-[10px] text-slate-500">Diretor do Estabelecimento</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
