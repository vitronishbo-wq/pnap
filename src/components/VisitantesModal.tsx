import React, { useState, useEffect, useMemo } from 'react';
import type {
  Inmate,
  InmateIncident,
  InmateVisitor,
  NationalInmateIndexItem,
  PnapUser,
  ProvinceId,
  VisitRecord,
  VisitorRecord
} from '../types/pnap';
import { pnapStore } from '../services/pnapStore';
import {
  fetchInmateByIdViaApi,
  fetchVisitorsViaApi,
  fetchVisitsViaApi,
  registerIncidentViaApi,
  registerInmateVisitViaApi,
  registerInmateVisitorViaApi,
  updateInmateVisitorStatusViaApi
} from '../services/apiClient';
import { InmateSmartFinder } from './shared/InmateSmartFinder';
import { ModalBackButton } from './shared/ModalBackButton';
import {
  Users,
  X,
  ShieldCheck,
  Phone,
  Calendar,
  Search,
  UserPlus,
  CheckCircle2,
  AlertCircle,
  Ban,
  AlertTriangle,
  ClipboardCheck
} from 'lucide-react';

interface VisitantesModalProps {
  currentUser: PnapUser;
  provinceId: ProvinceId;
  apiActive?: boolean;
  onClose: () => void;
}

export const VisitantesModal: React.FC<VisitantesModalProps> = ({
  currentUser,
  provinceId,
  apiActive = false,
  onClose
}) => {
  const [, setStoreTick] = useState(0);
  const [viewMode, setViewMode] = useState<'fur' | 'unidade'>('fur');
  const [selectedIndexItem, setSelectedIndexItem] = useState<NationalInmateIndexItem | null>(null);
  const [selectedInmate, setSelectedInmate] = useState<Inmate | null>(null);
  const [hydratingFur, setHydratingFur] = useState(false);

  // Listas agregadas diretamente das FURs para visão geral da unidade
  const [unitVisitors, setUnitVisitors] = useState<VisitorRecord[]>([]);
  const [unitVisits, setUnitVisits] = useState<VisitRecord[]>([]);
  const [unitSearch, setUnitSearch] = useState('');

  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Sub-formulário inline: adicionar visitante na FUR
  const [showAddVisitor, setShowAddVisitor] = useState(false);
  const [visName, setVisName] = useState('');
  const [visBi, setVisBi] = useState('');
  const [visPhone, setVisPhone] = useState('');
  const [visRel, setVisRel] = useState('Familiar');

  // Check-in de portaria diretamente sobre visitante da FUR
  const [checkInVisitor, setCheckInVisitor] = useState<InmateVisitor | null>(null);
  const [checkDate, setCheckDate] = useState(new Date().toISOString().split('T')[0]);
  const [checkSlot, setCheckSlot] = useState('09:00 - 11:00');
  const [inspectionPassed, setInspectionPassed] = useState(true);
  const [checkNotes, setCheckNotes] = useState('');

  // Incidente com visitante migrado diretamente para inmate.incidents na FUR
  const [incidentVisitor, setIncidentVisitor] = useState<InmateVisitor | null>(null);
  const [incType, setIncType] = useState<InmateIncident['type']>('POSSE_ILICITA');
  const [incSeverity, setIncSeverity] = useState<InmateIncident['severity']>('ALTA');
  const [incDesc, setIncDesc] = useState('');
  const [incActions, setIncActions] = useState('');
  const [incSanction, setIncSanction] = useState('');
  const [incBlockUntil, setIncBlockUntil] = useState('');
  const [suspendVisitorOnIncident, setSuspendVisitorOnIncident] = useState(true);

  useEffect(() => {
    return pnapStore.subscribe(() => setStoreTick((t) => t + 1));
  }, []);

  const refreshUnitAggregates = () => {
    if (!apiActive) {
      setUnitVisitors(pnapStore.getVisitorsFromFursOffline(currentUser));
      setUnitVisits(pnapStore.getVisitsFromFursOffline(currentUser));
      return;
    }
    Promise.all([fetchVisitorsViaApi(), fetchVisitsViaApi()])
      .then(([vRes, vstRes]) => {
        setUnitVisitors(vRes.visitors);
        setUnitVisits(vstRes.visits);
      })
      .catch(() => {});
  };

  useEffect(() => {
    refreshUnitAggregates();
  }, [apiActive, provinceId, currentUser.uid]);

  const role = currentUser.assignments.role;
  const canGateOperate = [
    'CENTRAL_ADMIN',
    'PROVINCIAL_COMMAND',
    'ESTABLISHMENT_DIRECTOR',
    'PENAL_CONTROL',
    'GATE_SECURITY',
    'OPERATIONAL_OFFICER'
  ].includes(role);
  const canSuspendVisitor = [
    'CENTRAL_ADMIN',
    'PROVINCIAL_COMMAND',
    'ESTABLISHMENT_DIRECTOR',
    'PENAL_CONTROL'
  ].includes(role);

  const handleSelectFur = async (item: NationalInmateIndexItem) => {
    setSelectedIndexItem(item);
    setFeedback(null);
    setShowAddVisitor(false);
    setCheckInVisitor(null);
    setIncidentVisitor(null);

    if (!apiActive) {
      const local = pnapStore.getInmates().find((i) => i.inmateId === item.inmateId) || null;
      setSelectedInmate(local);
      return;
    }

    setHydratingFur(true);
    try {
      const res = await fetchInmateByIdViaApi(item.inmateId);
      setSelectedInmate(res.inmate);
      pnapStore.upsertLiveInmate(res.inmate);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao carregar FUR para portaria.'
      });
    } finally {
      setHydratingFur(false);
    }
  };

  const handleOpenFurById = async (inmateId: string) => {
    setViewMode('fur');
    setFeedback(null);
    if (!apiActive) {
      const local = pnapStore.getInmates().find((i) => i.inmateId === inmateId);
      if (local) {
        setSelectedInmate(local);
        setSelectedIndexItem({
          inmateId: local.inmateId,
          matricula: local.profile.matricula,
          fullName: local.profile.fullName,
          biNumber: local.profile.biNumber,
          provinceId: local.provinceId,
          provinceName: local.provinceId.toUpperCase(),
          establishmentId: local.establishmentId,
          establishmentName: local.establishmentId,
          pavilionName: local.pavilionId,
          cellCode: local.cellId,
          legalStatus: local.legal.legalStatus,
          crimeCategory: local.legal.crimeCategory,
          penalCodeArticle: local.legal.penalCodeArticle,
          parentName: local.profile.fatherName,
          emergencyContactName: local.profile.emergencyContact.name,
          emergencyPhone: local.profile.emergencyContact.phone,
          neighborhood: local.profile.neighborhood,
          photoUrl: local.profile.photoUrl,
          lastUpdated: local.updatedAt || '',
          custodyStatus: local.currentStatus,
          custodyState: local.custodyState
        });
      }
      return;
    }

    setHydratingFur(true);
    try {
      const res = await fetchInmateByIdViaApi(inmateId);
      setSelectedInmate(res.inmate);
      pnapStore.upsertLiveInmate(res.inmate);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao carregar FUR.'
      });
    } finally {
      setHydratingFur(false);
    }
  };

  const handleRegisterVisitorOnFur = async (
    e?: React.FormEvent,
    preset?: { fullName: string; biNumber: string; phone: string; relationship: string }
  ) => {
    if (e) e.preventDefault();
    if (!selectedInmate) return;

    const payload = preset || {
      fullName: visName.trim(),
      biNumber: visBi.trim(),
      phone: visPhone.trim(),
      relationship: visRel.trim() || 'Familiar'
    };

    if (!payload.fullName || !payload.biNumber) {
      setFeedback({ type: 'err', text: 'Nome e N.º BI do visitante são obrigatórios.' });
      return;
    }

    if (!apiActive) {
      const res = pnapStore.registerVisitorOnFurOffline(currentUser, selectedInmate.inmateId, payload);
      setFeedback({ type: res.success ? 'ok' : 'err', text: res.message });
      if (res.success && res.inmate) {
        setSelectedInmate({ ...res.inmate });
        setVisName('');
        setVisBi('');
        setVisPhone('');
        setShowAddVisitor(false);
        refreshUnitAggregates();
      }
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      const res = await registerInmateVisitorViaApi(selectedInmate.inmateId, {
        ...payload,
        expectedVersion: selectedInmate.version
      });
      setSelectedInmate(res.inmate);
      pnapStore.upsertLiveInmate(res.inmate);
      refreshUnitAggregates();
      setVisName('');
      setVisBi('');
      setVisPhone('');
      setShowAddVisitor(false);
      setFeedback({
        type: 'ok',
        text: `${res.visitor.fullName} gravado diretamente na FUR (${res.inmate.profile.matricula}).`
      });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao vincular visitante na FUR.' });
    } finally {
      setBusy(false);
    }
  };

  const handleToggleVisitorStatus = async (vis: InmateVisitor) => {
    if (!selectedInmate) return;
    const nextStatus = vis.status === 'AUTORIZADO' ? 'SUSPENSO' : 'AUTORIZADO';

    if (!apiActive) {
      const res = pnapStore.toggleVisitorStatusOnFurOffline(
        currentUser,
        selectedInmate.inmateId,
        vis.visitorId,
        nextStatus,
        'Alteração administrativa na portaria'
      );
      setFeedback({ type: res.success ? 'ok' : 'err', text: res.message });
      if (res.success && res.inmate) {
        setSelectedInmate({ ...res.inmate });
        refreshUnitAggregates();
      }
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      const res = await updateInmateVisitorStatusViaApi(selectedInmate.inmateId, vis.visitorId, {
        status: nextStatus,
        reason: 'Alteração administrativa na portaria'
      });
      setSelectedInmate(res.inmate);
      pnapStore.upsertLiveInmate(res.inmate);
      refreshUnitAggregates();
      setFeedback({ type: 'ok', text: `${vis.fullName} atualizado para ${nextStatus} na FUR.` });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao atualizar estado.' });
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInmate || !checkInVisitor) return;

    if (!apiActive) {
      const res = pnapStore.registerVisitCheckInOnFurOffline(currentUser, selectedInmate.inmateId, {
        visitorId: checkInVisitor.visitorId,
        date: checkDate,
        timeSlot: checkSlot,
        inspectionPassed,
        notes: checkNotes
      });
      setFeedback({ type: res.success ? 'ok' : 'err', text: res.message });
      if (res.success && res.inmate) {
        setSelectedInmate({ ...res.inmate });
        setCheckInVisitor(null);
        setCheckNotes('');
        refreshUnitAggregates();
      }
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      const res = await registerInmateVisitViaApi(selectedInmate.inmateId, {
        visitorId: checkInVisitor.visitorId,
        date: checkDate,
        timeSlot: checkSlot,
        inspectionPassed,
        notes: checkNotes,
        expectedVersion: selectedInmate.version
      });
      setSelectedInmate(res.inmate);
      pnapStore.upsertLiveInmate(res.inmate);
      refreshUnitAggregates();
      setCheckInVisitor(null);
      setCheckNotes('');
      setFeedback({
        type: 'ok',
        text: `Entrada na portaria gravada na FUR: ${res.visit.visitorName} ➔ ${res.visit.inmateName}.`
      });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Visita bloqueada na portaria.' });
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitVisitorIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInmate || !incidentVisitor || !incDesc.trim() || !incActions.trim()) return;

    const payload = {
      type: incType,
      severity: incSeverity,
      description: incDesc.trim(),
      actionsTaken: incActions.trim(),
      sanctionMeasure: incSanction.trim() || undefined,
      visitsBlockedUntil: incBlockUntil.trim() || undefined,
      meritPenaltyPoints: incSeverity === 'CRITICA' ? 20 : incSeverity === 'ALTA' ? 10 : 5,
      source: 'VISITA' as const,
      visitorId: incidentVisitor.visitorId,
      visitorName: incidentVisitor.fullName,
      visitorBi: incidentVisitor.biNumber,
      suspendVisitorId: suspendVisitorOnIncident ? incidentVisitor.visitorId : undefined,
      expectedVersion: selectedInmate.version
    };

    if (!apiActive) {
      const res = pnapStore.registerIncidentOnFurOffline(currentUser, selectedInmate.inmateId, payload);
      setFeedback({ type: res.success ? 'ok' : 'err', text: res.message });
      if (res.success && res.inmate) {
        setSelectedInmate({ ...res.inmate });
        setIncidentVisitor(null);
        setIncDesc('');
        setIncActions('');
        setIncSanction('');
        setIncBlockUntil('');
        refreshUnitAggregates();
      }
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      const res = await registerIncidentViaApi(selectedInmate.inmateId, payload);
      setSelectedInmate(res.inmate);
      pnapStore.upsertLiveInmate(res.inmate);
      refreshUnitAggregates();
      setIncidentVisitor(null);
      setIncDesc('');
      setIncActions('');
      setIncSanction('');
      setIncBlockUntil('');
      setFeedback({
        type: 'ok',
        text: `Incidente com visitante migrado diretamente para Incidentes da FUR de ${res.inmate.profile.fullName}.`
      });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao registar incidente na FUR.' });
    } finally {
      setBusy(false);
    }
  };

  const furVisitors = selectedInmate?.visitors || [];
  const furVisits = selectedInmate?.visits || [];
  const furVisitIncidents = (selectedInmate?.incidents || []).filter((i) => i.source === 'VISITA');

  const todayIso = new Date().toISOString().split('T')[0];
  const visitsBlocked = Boolean(
    selectedInmate?.disciplinary?.visitsBlockedUntil &&
      todayIso <= selectedInmate.disciplinary.visitsBlockedUntil
  );
  const selectedCustody = selectedInmate
    ? selectedInmate.custodyState ||
      (selectedInmate.currentStatus === 'ATIVO' ? 'ATIVO_NA_UNIDADE' : selectedInmate.currentStatus)
    : null;
  const custodyAllowsVisit = selectedCustody === 'ATIVO_NA_UNIDADE';

  const emergency = selectedInmate?.profile?.emergencyContact;
  const canImportEmergency = Boolean(
    emergency?.name &&
      !['Pendente', 'Contacto pendente', 'Não declarado'].includes(emergency.name) &&
      !furVisitors.some((v) => v.fullName.toLowerCase() === emergency.name.toLowerCase())
  );

  const filteredUnitVisitors = useMemo(() => {
    const q = unitSearch.trim().toLowerCase();
    if (!q) return unitVisitors;
    return unitVisitors.filter(
      (v) =>
        v.fullName.toLowerCase().includes(q) ||
        v.biNumber.toLowerCase().includes(q) ||
        v.inmateName.toLowerCase().includes(q)
    );
  }, [unitVisitors, unitSearch]);

  const filteredUnitVisits = useMemo(() => {
    const q = unitSearch.trim().toLowerCase();
    if (!q) return unitVisits;
    return unitVisits.filter(
      (v) => v.visitorName.toLowerCase().includes(q) || v.inmateName.toLowerCase().includes(q)
    );
  }, [unitVisits, unitSearch]);

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/80 backdrop-blur-sm"
    >
      <div className="bg-[#0b192c] text-white w-full max-w-3xl rounded-2xl sm:rounded-3xl shadow-2xl border border-blue-900/60 overflow-hidden flex flex-col max-h-[92dvh]">
        {/* Header */}
        <div className="bg-[#10233f] px-4 py-3 sm:px-5 sm:py-4 border-b border-blue-800/60 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="bg-emerald-600 text-white p-2 rounded-xl shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-white truncate">
                Visitas & Portaria (Integrado na FUR)
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                Visitantes, entradas e incidentes são gravados diretamente na Ficha Única do Recluso
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <ModalBackButton onClick={onClose} label="Voltar" />
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar"
              className="text-slate-400 hover:text-white bg-slate-800/60 p-2 rounded-xl cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modos */}
        <div className="flex bg-[#081220] p-2 border-b border-blue-900/60 gap-1.5 text-xs shrink-0">
          <button
            type="button"
            onClick={() => setViewMode('fur')}
            className={`px-3 py-1.5 rounded-xl font-semibold cursor-pointer ${
              viewMode === 'fur' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Atendimento na FUR
          </button>
          <button
            type="button"
            onClick={() => {
              setViewMode('unidade');
              refreshUnitAggregates();
            }}
            className={`px-3 py-1.5 rounded-xl font-medium cursor-pointer ${
              viewMode === 'unidade' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Histórico da Unidade ({unitVisitors.length} vis. · {unitVisits.length} reg.)
          </button>
        </div>

        {/* Feedback */}
        {feedback && (
          <div
            className={`mx-3 mt-2.5 px-3 py-2 rounded-xl text-xs flex items-center justify-between gap-2 shrink-0 border ${
              feedback.type === 'ok'
                ? 'bg-emerald-950/80 border-emerald-600/50 text-emerald-200'
                : 'bg-rose-950/80 border-rose-600/50 text-rose-200'
            }`}
          >
            <span className="flex items-center gap-1.5 min-w-0">
              {feedback.type === 'ok' ? (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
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

        {/* Conteúdo */}
        <div className="p-3 sm:p-5 overflow-y-auto flex-1 text-xs space-y-3">
          {viewMode === 'fur' && (
            <>
              {/* Pesquisa da FUR (procura recluso ou visitante já registado na FUR) */}
              <div className="bg-[#10233f] p-3.5 rounded-2xl border border-blue-900/50 space-y-2">
                <div className="text-[11px] font-bold text-emerald-300 flex items-center gap-1.5">
                  <Search className="w-3.5 h-3.5" />
                  <span>Pesquisar Recluso ou Visitante na FUR</span>
                </div>
                <InmateSmartFinder
                  currentUser={currentUser}
                  provinceId={provinceId}
                  apiActive={apiActive}
                  custodyScope="ALL"
                  restrictToOperableJurisdiction={true}
                  selectedItem={selectedIndexItem}
                  onSelect={handleSelectFur}
                  onClear={() => {
                    setSelectedIndexItem(null);
                    setSelectedInmate(null);
                    setShowAddVisitor(false);
                    setCheckInVisitor(null);
                    setIncidentVisitor(null);
                  }}
                  placeholder="Procurar por visitante, parente, matrícula, nome do recluso, BI ou cela..."
                  emptyHint="Nenhuma FUR encontrada nesta jurisdição."
                />
              </div>

              {hydratingFur && (
                <div className="p-6 text-center text-blue-300 bg-[#10233f] rounded-2xl border border-blue-900/40">
                  A sincronizar visitantes e restrições da FUR...
                </div>
              )}

              {selectedInmate && !hydratingFur && (
                <div className="space-y-3">
                  {/* Alertas automáticos da FUR */}
                  {!custodyAllowsVisit && (
                    <div className="bg-rose-950/80 border border-rose-700 p-3 rounded-xl text-rose-200 flex items-center gap-2">
                      <Ban className="w-4 h-4 shrink-0" />
                      <span>
                        <strong>Visita Bloqueada:</strong> Custódia atual é <strong>{selectedCustody}</strong> (exige ATIVO_NA_UNIDADE).
                      </span>
                    </div>
                  )}

                  {visitsBlocked && (
                    <div className="bg-amber-950/80 border border-amber-700 p-3 rounded-xl text-amber-200 flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>
                        <strong>Sanção Disciplinar Ativa:</strong> Visitas suspensas na FUR até{' '}
                        <strong className="font-mono">{selectedInmate.disciplinary.visitsBlockedUntil}</strong>
                        {selectedInmate.disciplinary.activeSanction
                          ? ` (${selectedInmate.disciplinary.activeSanction})`
                          : ''}
                        .
                      </span>
                    </div>
                  )}

                  {/* Barra de ações na FUR */}
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-[#10233f] p-3 rounded-2xl border border-blue-900/50">
                    <div>
                      <strong className="text-white text-sm">
                        Visitantes na FUR ({furVisitors.length})
                      </strong>
                      <div className="text-[11px] text-slate-400">
                        Contacto familiar na ficha: {emergency?.name || 'N/D'} ({emergency?.phone || '—'})
                      </div>
                    </div>
                    {canGateOperate && (
                      <div className="flex items-center gap-2 flex-wrap">
                        {canImportEmergency && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              handleRegisterVisitorOnFur(undefined, {
                                fullName: emergency!.name,
                                biNumber: `FAM-${selectedInmate.profile.matricula}`,
                                phone: emergency!.phone || '',
                                relationship: emergency!.relationship || 'Familiar'
                              })
                            }
                            className="bg-blue-900/80 hover:bg-blue-800 text-blue-200 border border-blue-700 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold cursor-pointer"
                          >
                            + Importar Contacto da FUR
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setShowAddVisitor((v) => !v);
                            setCheckInVisitor(null);
                            setIncidentVisitor(null);
                          }}
                          className="bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-1.5 rounded-xl font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          <span>+ Validar Visitante na FUR</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Form inline de adicionar visitante diretamente na FUR */}
                  {showAddVisitor && canGateOperate && (
                    <form
                      onSubmit={(e) => handleRegisterVisitorOnFur(e)}
                      className="bg-[#10233f] p-3.5 rounded-2xl border border-emerald-700/60 space-y-2.5"
                    >
                      <div className="font-bold text-emerald-300">
                        Validar Visitante (Grava diretamente na FUR de {selectedInmate.profile.fullName})
                      </div>
                      <input
                        type="text"
                        value={visName}
                        onChange={(e) => setVisName(e.target.value)}
                        placeholder="Nome completo do visitante *"
                        className="w-full bg-[#0b192c] border border-blue-800 rounded-xl px-3 py-2 text-white"
                        required
                      />
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input
                          type="text"
                          value={visBi}
                          onChange={(e) => setVisBi(e.target.value)}
                          placeholder="N.º BI *"
                          className="bg-[#0b192c] border border-blue-800 rounded-xl px-3 py-2 text-white font-mono"
                          required
                        />
                        <input
                          type="text"
                          value={visPhone}
                          onChange={(e) => setVisPhone(e.target.value)}
                          placeholder="Telefone"
                          className="bg-[#0b192c] border border-blue-800 rounded-xl px-3 py-2 text-white"
                        />
                        <input
                          type="text"
                          value={visRel}
                          onChange={(e) => setVisRel(e.target.value)}
                          placeholder="Parentesco"
                          className="bg-[#0b192c] border border-blue-800 rounded-xl px-3 py-2 text-white"
                        />
                      </div>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setShowAddVisitor(false)}
                          className="bg-slate-800 text-slate-300 px-3 py-1.5 rounded-xl cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="submit"
                          disabled={busy}
                          className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-4 py-1.5 rounded-xl cursor-pointer"
                        >
                          Gravar na FUR
                        </button>
                      </div>
                    </form>
                  )}

                  {/* Check-in de portaria para visitante selecionado */}
                  {checkInVisitor && canGateOperate && (
                    <form
                      onSubmit={handleConfirmCheckIn}
                      className="bg-[#10233f] p-3.5 rounded-2xl border border-amber-600/60 space-y-2.5"
                    >
                      <div className="font-bold text-amber-300 flex items-center gap-1.5">
                        <ClipboardCheck className="w-4 h-4" />
                        <span>Registar Entrada na Portaria: {checkInVisitor.fullName}</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input
                          type="date"
                          value={checkDate}
                          onChange={(e) => setCheckDate(e.target.value)}
                          className="bg-[#0b192c] border border-blue-800 rounded-xl px-3 py-2 text-white"
                          required
                        />
                        <input
                          type="text"
                          value={checkSlot}
                          onChange={(e) => setCheckSlot(e.target.value)}
                          placeholder="Turno"
                          className="bg-[#0b192c] border border-blue-800 rounded-xl px-3 py-2 text-white"
                        />
                        <input
                          type="text"
                          value={checkNotes}
                          onChange={(e) => setCheckNotes(e.target.value)}
                          placeholder="Observações (opcional)"
                          className="bg-[#0b192c] border border-blue-800 rounded-xl px-3 py-2 text-white"
                        />
                      </div>
                      <label className="flex items-center gap-2 bg-[#0b192c] p-2.5 rounded-xl border border-blue-900/50 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={inspectionPassed}
                          onChange={(e) => setInspectionPassed(e.target.checked)}
                        />
                        <span>Revista e inspeção obrigatória de portaria aprovada</span>
                      </label>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setCheckInVisitor(null)}
                          className="bg-slate-800 text-slate-300 px-3 py-1.5 rounded-xl cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="submit"
                          disabled={busy || !custodyAllowsVisit || visitsBlocked}
                          className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold px-4 py-1.5 rounded-xl cursor-pointer disabled:opacity-50"
                        >
                          Confirmar Entrada
                        </button>
                      </div>
                    </form>
                  )}

                  {/* Incidente com visitante (migra diretamente para inmate.incidents na FUR) */}
                  {incidentVisitor && canGateOperate && (
                    <form
                      onSubmit={handleSubmitVisitorIncident}
                      className="bg-[#10233f] p-3.5 rounded-2xl border border-rose-600/60 space-y-2.5"
                    >
                      <div className="font-bold text-rose-300 flex items-center gap-1.5">
                        <AlertTriangle className="w-4 h-4" />
                        <span>
                          Incidente com Visitante ({incidentVisitor.fullName}) ➔ Incidentes da FUR
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <select
                          value={incType}
                          onChange={(e) => setIncType(e.target.value as InmateIncident['type'])}
                          className="bg-[#0b192c] border border-blue-800 rounded-xl px-2.5 py-2 text-white"
                        >
                          <option value="POSSE_ILICITA">Posse Ilícita</option>
                          <option value="DESOBEDIENCIA">Desobediência</option>
                          <option value="AGRESSAO">Agressão</option>
                          <option value="TENTATIVA_FUGA">Tentativa de Fuga</option>
                          <option value="OUTRO">Outro</option>
                        </select>
                        <select
                          value={incSeverity}
                          onChange={(e) => setIncSeverity(e.target.value as InmateIncident['severity'])}
                          className="bg-[#0b192c] border border-blue-800 rounded-xl px-2.5 py-2 text-white"
                        >
                          <option value="BAIXA">Gravidade BAIXA</option>
                          <option value="MEDIA">Gravidade MEDIA</option>
                          <option value="ALTA">Gravidade ALTA</option>
                          <option value="CRITICA">Gravidade CRITICA</option>
                        </select>
                        <input
                          type="date"
                          value={incBlockUntil}
                          onChange={(e) => setIncBlockUntil(e.target.value)}
                          aria-label="Bloquear visitas ao recluso até"
                          className="bg-[#0b192c] border border-blue-800 rounded-xl px-2.5 py-2 text-white"
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input
                          type="text"
                          value={incDesc}
                          onChange={(e) => setIncDesc(e.target.value)}
                          placeholder="Ocorrência verificada na portaria *"
                          className="bg-[#0b192c] border border-blue-800 rounded-xl px-3 py-2 text-white"
                          required
                        />
                        <input
                          type="text"
                          value={incActions}
                          onChange={(e) => setIncActions(e.target.value)}
                          placeholder="Providências tomadas *"
                          className="bg-[#0b192c] border border-blue-800 rounded-xl px-3 py-2 text-white"
                          required
                        />
                        <input
                          type="text"
                          value={incSanction}
                          onChange={(e) => setIncSanction(e.target.value)}
                          placeholder="Sanção / Medida (opcional)"
                          className="bg-[#0b192c] border border-blue-800 rounded-xl px-3 py-2 text-white"
                        />
                      </div>
                      <label className="flex items-center gap-2 text-rose-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={suspendVisitorOnIncident}
                          onChange={(e) => setSuspendVisitorOnIncident(e.target.checked)}
                        />
                        <span>Suspender automaticamente este visitante na FUR</span>
                      </label>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setIncidentVisitor(null)}
                          className="bg-slate-800 text-slate-300 px-3 py-1.5 rounded-xl cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="submit"
                          disabled={busy}
                          className="bg-rose-600 hover:bg-rose-500 text-white font-bold px-4 py-1.5 rounded-xl cursor-pointer"
                        >
                          Gravar Incidente na FUR
                        </button>
                      </div>
                    </form>
                  )}

                  {/* Lista de visitantes embebidos na FUR */}
                  {furVisitors.length === 0 ? (
                    <div className="bg-[#10233f] p-4 rounded-2xl border border-blue-900/40 text-slate-400 text-center">
                      Nenhum visitante validado nesta FUR ainda. Use «+ Validar Visitante na FUR».
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {furVisitors.map((v) => (
                        <div
                          key={v.visitorId}
                          className="bg-[#10233f] p-3.5 rounded-2xl border border-blue-900/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <strong className="text-white text-sm">{v.fullName}</strong>
                              <span className="text-[10px] bg-slate-800 text-slate-300 px-2 py-0.5 rounded font-mono">
                                BI: {v.biNumber}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold border flex items-center gap-1 ${
                                  v.status === 'AUTORIZADO'
                                    ? 'bg-emerald-950 text-emerald-300 border-emerald-800'
                                    : 'bg-rose-950 text-rose-300 border-rose-800'
                                }`}
                              >
                                {v.status === 'AUTORIZADO' ? (
                                  <ShieldCheck className="w-3 h-3" />
                                ) : (
                                  <Ban className="w-3 h-3" />
                                )}
                                {v.status}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-400 mt-1 flex items-center gap-3 flex-wrap">
                              <span>
                                Parentesco: <strong className="text-amber-300">{v.relationship}</strong>
                              </span>
                              <span className="flex items-center gap-1">
                                <Phone className="w-3 h-3" /> {v.phone || '—'}
                              </span>
                              <span className="flex items-center gap-1">
                                <Calendar className="w-3 h-3" /> Última: {v.lastVisitDate || 'N/D'}
                              </span>
                            </div>
                            {v.suspendedReason && (
                              <div className="text-[10px] text-rose-300 mt-0.5">
                                Motivo suspensão: {v.suspendedReason}
                              </div>
                            )}
                          </div>

                          {canGateOperate && (
                            <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                              <button
                                type="button"
                                disabled={busy || v.status !== 'AUTORIZADO' || !custodyAllowsVisit || visitsBlocked}
                                onClick={() => {
                                  setCheckInVisitor(v);
                                  setIncidentVisitor(null);
                                  setShowAddVisitor(false);
                                }}
                                className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold px-2.5 py-1.5 rounded-lg text-[11px] cursor-pointer disabled:opacity-40"
                              >
                                Registar Entrada
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => {
                                  setIncidentVisitor(v);
                                  setCheckInVisitor(null);
                                  setShowAddVisitor(false);
                                }}
                                className="bg-rose-950 hover:bg-rose-900 text-rose-200 border border-rose-700/70 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer"
                              >
                                Incidente
                              </button>
                              {canSuspendVisitor && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleToggleVisitorStatus(v)}
                                  className="bg-slate-800 hover:bg-slate-700 text-slate-200 px-2.5 py-1.5 rounded-lg text-[11px] cursor-pointer"
                                >
                                  {v.status === 'AUTORIZADO' ? 'Suspender' : 'Reautorizar'}
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Histórico de Visitas e Incidentes de Visita desta FUR */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                    <div className="bg-[#10233f] p-3 rounded-2xl border border-blue-900/40 space-y-2">
                      <div className="font-bold text-slate-200">
                        Visitas na FUR ({furVisits.length})
                      </div>
                      {furVisits.length === 0 ? (
                        <div className="text-slate-400 text-[11px]">Sem visitas registadas.</div>
                      ) : (
                        furVisits.slice(0, 5).map((vst) => (
                          <div
                            key={vst.visitId}
                            className="bg-[#0b192c] p-2.5 rounded-xl border border-emerald-900/40 flex justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-white truncate">{vst.visitorName}</div>
                              <div className="text-[10px] text-slate-400">
                                {vst.date} ({vst.timeSlot}) · {vst.dutyOfficer}
                              </div>
                            </div>
                            <span className="text-[9px] bg-emerald-950 text-emerald-300 border border-emerald-800 px-2 py-0.5 rounded-full h-fit shrink-0">
                              OK
                            </span>
                          </div>
                        ))
                      )}
                    </div>

                    <div className="bg-[#10233f] p-3 rounded-2xl border border-rose-900/40 space-y-2">
                      <div className="font-bold text-rose-300">
                        Incidentes de Visita na FUR ({furVisitIncidents.length})
                      </div>
                      {furVisitIncidents.length === 0 ? (
                        <div className="text-slate-400 text-[11px]">
                          Sem incidentes de visita registados nesta FUR.
                        </div>
                      ) : (
                        furVisitIncidents.slice(0, 5).map((inc) => (
                          <div
                            key={inc.incidentId}
                            className="bg-[#0b192c] p-2.5 rounded-xl border border-rose-900/50 space-y-0.5"
                          >
                            <div className="flex justify-between gap-2">
                              <strong className="text-white truncate">
                                {inc.visitorName || 'Visitante'} · {inc.type}
                              </strong>
                              <span className="text-[10px] text-amber-300 font-mono shrink-0">
                                {inc.date}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-300">{inc.description}</div>
                            <div className="text-[10px] text-slate-400">
                              Providência: {inc.actionsTaken}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

          {viewMode === 'unidade' && (
            <div className="space-y-3">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={unitSearch}
                  onChange={(e) => setUnitSearch(e.target.value)}
                  placeholder="Filtrar visitantes ou reclusos nesta unidade..."
                  className="w-full bg-[#10233f] border border-blue-900/60 rounded-xl pl-9 pr-3 py-2 text-xs text-white"
                />
              </div>

              <div className="space-y-2">
                <div className="font-bold text-slate-300">
                  Visitantes Consolidados das FURs ({filteredUnitVisitors.length})
                </div>
                {filteredUnitVisitors.map((v) => (
                  <button
                    key={v.visitorId}
                    type="button"
                    onClick={() => handleOpenFurById(v.inmateId)}
                    className="w-full text-left bg-[#10233f] hover:bg-[#142c50] p-3 rounded-2xl border border-blue-900/40 flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <strong className="text-white">{v.fullName}</strong>
                        <span className="text-[10px] bg-slate-800 text-slate-300 px-2 py-0.5 rounded font-mono">
                          BI {v.biNumber}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        {v.relationship} de <strong className="text-blue-300">{v.inmateName}</strong>
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${
                        v.status === 'AUTORIZADO'
                          ? 'bg-emerald-950 text-emerald-300 border-emerald-800'
                          : 'bg-rose-950 text-rose-300 border-rose-800'
                      }`}
                    >
                      {v.status}
                    </span>
                  </button>
                ))}
              </div>

              <div className="space-y-2 pt-2">
                <div className="font-bold text-slate-300">
                  Entradas na Portaria ({filteredUnitVisits.length})
                </div>
                {filteredUnitVisits.map((vst) => (
                  <button
                    key={vst.visitId}
                    type="button"
                    onClick={() => handleOpenFurById(vst.inmateId)}
                    className="w-full text-left bg-[#10233f] hover:bg-[#142c50] p-3 rounded-2xl border border-emerald-900/40 flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <div>
                      <div className="font-bold text-white">
                        {vst.visitorName} ➔ <span className="text-blue-300">{vst.inmateName}</span>
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {vst.date} ({vst.timeSlot}) · {vst.dutyOfficer}
                      </div>
                    </div>
                    <span className="text-[10px] text-emerald-300 font-semibold shrink-0">
                      Ver FUR ➔
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
