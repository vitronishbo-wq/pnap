import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  X,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Gavel,
  ShieldAlert
} from 'lucide-react';
import type {
  Inmate,
  InmateIncident,
  NationalInmateIndexItem,
  PnapUser,
  ProvinceId
} from '../types/pnap';
import { pnapStore } from '../services/pnapStore';
import {
  createDisciplinaryCaseViaApi,
  fetchDisciplinaryCasesViaApi,
  fetchInmateByIdViaApi,
  registerIncidentViaApi
} from '../services/apiClient';
import {
  DISCIPLINARY_SEVERITY_LABELS,
  DISCIPLINARY_STATE_LABELS,
  mapIncidentSeverityToDisciplinary
} from '../utils/disciplinaryWorkflow';
import { InmateSmartFinder } from './shared/InmateSmartFinder';
import { ModalBackButton } from './shared/ModalBackButton';

interface OcorrenciasModalProps {
  provinceId: ProvinceId;
  currentUser: PnapUser;
  apiActive?: boolean;
  onClose: () => void;
  onOpenInmateDossierTab: (
    inmateId: string,
    tab: 'profile' | 'legal' | 'health' | 'rehabilitation' | 'disciplinary'
  ) => void;
  onOpenDisciplinaryCase?: (caseId: string) => void;
}

export const OcorrenciasModal: React.FC<OcorrenciasModalProps> = ({
  provinceId,
  currentUser,
  apiActive = false,
  onClose,
  onOpenInmateDossierTab,
  onOpenDisciplinaryCase
}) => {
  const [, setStoreTick] = useState(0);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [selectedItem, setSelectedItem] = useState<NationalInmateIndexItem | null>(null);
  const [hydratedInmate, setHydratedInmate] = useState<Inmate | null>(null);
  const [incType, setIncType] = useState<InmateIncident['type']>('DESOBEDIENCIA');
  const [incSeverity, setIncSeverity] = useState<InmateIncident['severity']>('MEDIA');
  const [incDesc, setIncDesc] = useState('');
  const [incActions, setIncActions] = useState('');
  const [incSanction, setIncSanction] = useState('');
  const [incBlockVisitsUntil, setIncBlockVisitsUntil] = useState('');

  const selectSeqRef = useRef(0);

  // Conversão para Auto Disciplinar (AUTO_NOTICIA)
  const [convertingIncidentId, setConvertingIncidentId] = useState<string | null>(null);
  const [convertLocalFatos, setConvertLocalFatos] = useState('Unidade Prisional');

  useEffect(() => {
    return pnapStore.subscribe(() => setStoreTick((t) => t + 1));
  }, []);

  const operationalProvinceId: ProvinceId =
    currentUser.assignments.role === 'CENTRAL_ADMIN'
      ? provinceId
      : (currentUser.assignments.assignedProvinceId as ProvinceId) || provinceId;

  useEffect(() => {
    if (!apiActive || currentUser.assignments.role === 'HEALTH_SPECIALIST') return;
    let cancelled = false;
    fetchDisciplinaryCasesViaApi({ provinceId: operationalProvinceId })
      .then((res) => {
        if (!cancelled) pnapStore.upsertDisciplinaryCases(res.cases || []);
      })
      .catch((err) => {
        if (!cancelled) {
          setFeedback({
            type: 'err',
            text:
              err instanceof Error
                ? err.message
                : 'Falha ao sincronizar processos disciplinares.'
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [apiActive, operationalProvinceId, currentUser.assignments.role]);

  const incidentsFeed = pnapStore.getIncidentsAcrossFurs(currentUser);
  const disciplinaryCases = pnapStore.getDisciplinaryCases(currentUser, operationalProvinceId);
  const canConvertToDisciplinary =
    currentUser.assignments.role !== 'AUDITOR_INSPECTOR' &&
    currentUser.assignments.role !== 'HEALTH_SPECIALIST';

  const handleSelectInmate = async (item: NationalInmateIndexItem) => {
    const seq = ++selectSeqRef.current;
    setSelectedItem(item);
    setHydratedInmate(null);
    setFeedback(null);
    if (apiActive) {
      try {
        const res = await fetchInmateByIdViaApi(item.inmateId);
        if (seq !== selectSeqRef.current) return;
        setHydratedInmate(res.inmate);
        pnapStore.upsertLiveInmate(res.inmate);
      } catch {
        if (seq === selectSeqRef.current) setHydratedInmate(null);
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItem || !incDesc.trim() || !incActions.trim()) {
      setFeedback({ type: 'err', text: 'Selecione a FUR e preencha descrição e providências.' });
      return;
    }

    const meritPenalty = incSeverity === 'CRITICA' ? 20 : incSeverity === 'ALTA' ? 10 : 5;
    const localInm =
      hydratedInmate && hydratedInmate.inmateId === selectedItem.inmateId
        ? hydratedInmate
        : pnapStore.getInmates().find((i) => i.inmateId === selectedItem.inmateId);

    if (!apiActive) {
      const res = pnapStore.registerIncidentOnFurOffline(currentUser, selectedItem.inmateId, {
        type: incType,
        severity: incSeverity,
        description: incDesc.trim(),
        actionsTaken: incActions.trim(),
        sanctionMeasure: incSanction.trim() || undefined,
        visitsBlockedUntil: incBlockVisitsUntil.trim() || undefined,
        meritPenaltyPoints: meritPenalty,
        source: 'INTERNO'
      });
      setFeedback({ type: res.success ? 'ok' : 'err', text: res.message });
      if (res.success) {
        setSelectedItem(null);
        setHydratedInmate(null);
        setIncDesc('');
        setIncActions('');
        setIncSanction('');
        setIncBlockVisitsUntil('');
      }
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      const res = await registerIncidentViaApi(selectedItem.inmateId, {
        type: incType,
        severity: incSeverity,
        description: incDesc.trim(),
        actionsTaken: incActions.trim(),
        sanctionMeasure: incSanction.trim() || undefined,
        visitsBlockedUntil: incBlockVisitsUntil.trim() || undefined,
        meritPenaltyPoints: meritPenalty,
        source: 'INTERNO',
        expectedVersion: localInm?.version ?? selectedItem.version
      });
      pnapStore.upsertLiveInmate(res.inmate);
      setFeedback({
        type: 'ok',
        text: `Ocorrência gravada diretamente na FUR de ${res.inmate.profile.fullName}.`
      });
      setSelectedItem(null);
      setHydratedInmate(null);
      setIncDesc('');
      setIncActions('');
      setIncSanction('');
      setIncBlockVisitsUntil('');
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao registar ocorrência.'
      });
    } finally {
      setBusy(false);
    }
  };

  const handleConvertIncident = async (row: (typeof incidentsFeed)[number]) => {
    const gravidade = mapIncidentSeverityToDisciplinary(row.incident.severity);
    const localFatos = convertLocalFatos.trim() || 'Unidade Prisional';
    const descricaoFatos = `${row.incident.type}: ${row.incident.description}`;

    if (!apiActive) {
      const res = pnapStore.createDisciplinaryCaseOffline(currentUser, {
        furId: row.inmateId,
        ocorrenciaId: row.incident.incidentId,
        gravidade,
        descricaoFatos,
        dataFatos: row.incident.date,
        localFatos
      });
      setFeedback({ type: res.success ? 'ok' : 'err', text: res.message });
      if (res.success) setConvertingIncidentId(null);
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      const res = await createDisciplinaryCaseViaApi({
        furId: row.inmateId,
        ocorrenciaId: row.incident.incidentId,
        gravidade,
        descricaoFatos,
        dataFatos: row.incident.date,
        localFatos
      });
      pnapStore.upsertDisciplinaryCases([res.processo]);
      pnapStore.upsertLiveInmate(res.inmate);
      setConvertingIncidentId(null);
      setFeedback({
        type: 'ok',
        text: `Auto Disciplinar ${res.processo.caseNumber} (${DISCIPLINARY_SEVERITY_LABELS[gravidade]}) aberto a partir da ocorrência.`
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao converter ocorrência em auto disciplinar.'
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/80 backdrop-blur-sm"
    >
      <div className="bg-[#0b192c] text-white w-full max-w-3xl rounded-2xl sm:rounded-3xl shadow-2xl border border-blue-900/60 overflow-hidden flex flex-col max-h-[92dvh]">
        <div className="bg-[#10233f] px-4 py-3.5 sm:px-5 sm:py-4 border-b border-blue-800/60 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="bg-amber-500/20 border border-amber-500/40 text-amber-400 p-2 rounded-xl shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-white truncate">
                Ocorrências Operacionais e Disciplinares
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                Registo integrado diretamente na Ficha Única do Recluso (FUR)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <ModalBackButton onClick={onClose} label="Voltar" />
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar"
              className="text-slate-400 hover:text-white bg-slate-800/70 p-2 rounded-xl cursor-pointer shrink-0"
            >
              <X className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>
          </div>
        </div>

        <div className="p-3.5 sm:p-5 overflow-y-auto flex-1 space-y-4 text-xs">
          {feedback && (
            <div
              className={`px-3 py-2 rounded-xl text-xs flex items-center justify-between gap-2 border ${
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

          {/* Registo de nova ocorrência vinculada à FUR */}
          <form
            onSubmit={handleSubmit}
            className="bg-[#10233f] border border-amber-800/40 rounded-2xl p-4 space-y-3"
          >
            <div className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4" />
              <span>Participar Nova Ocorrência na FUR</span>
            </div>

            <InmateSmartFinder
              currentUser={currentUser}
              provinceId={operationalProvinceId}
              apiActive={apiActive}
              custodyScope="ALL"
              restrictToOperableJurisdiction={currentUser.assignments.role !== 'CENTRAL_ADMIN'}
              selectedItem={selectedItem}
              onSelect={handleSelectInmate}
              onClear={() => {
                setSelectedItem(null);
                setHydratedInmate(null);
              }}
              placeholder="Localizar recluso envolvido (matrícula, nome, BI, cela)..."
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <select
                value={incType}
                onChange={(e) => setIncType(e.target.value as InmateIncident['type'])}
                aria-label="Tipo de ocorrência"
                className="bg-[#0b192c] border border-blue-800/80 rounded-xl px-3 py-2 text-white cursor-pointer"
              >
                <option value="DESOBEDIENCIA">Desobediência / Indisciplina</option>
                <option value="AGRESSAO">Agressão / Rixa</option>
                <option value="TENTATIVA_FUGA">Tentativa de Fuga / Evasão</option>
                <option value="POSSE_CONTRABANDO">Posse de Objeto Proibido / Contrabando</option>
                <option value="DANOS_MATERIAIS">Danos Materiais à Unidade</option>
                <option value="OUTRO">Outra Ocorrência Operacional</option>
              </select>

              <select
                value={incSeverity}
                onChange={(e) => setIncSeverity(e.target.value as InmateIncident['severity'])}
                aria-label="Gravidade"
                className="bg-[#0b192c] border border-blue-800/80 rounded-xl px-3 py-2 text-white cursor-pointer"
              >
                <option value="BAIXA">Gravidade BAIXA (-5 pts mérito)</option>
                <option value="MEDIA">Gravidade MÉDIA (-5 pts mérito)</option>
                <option value="ALTA">Gravidade ALTA (-10 pts mérito)</option>
                <option value="CRITICA">Gravidade CRÍTICA (-20 pts mérito)</option>
              </select>
            </div>

            <input
              type="text"
              value={incDesc}
              onChange={(e) => setIncDesc(e.target.value)}
              placeholder="Descrição factual da ocorrência *"
              className="w-full bg-[#0b192c] border border-blue-800/80 rounded-xl px-3 py-2 text-white placeholder:text-slate-500"
              required
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                value={incActions}
                onChange={(e) => setIncActions(e.target.value)}
                placeholder="Providências imediatas tomadas *"
                className="bg-[#0b192c] border border-blue-800/80 rounded-xl px-3 py-2 text-white placeholder:text-slate-500"
                required
              />
              <input
                type="text"
                value={incSanction}
                onChange={(e) => setIncSanction(e.target.value)}
                placeholder="Medida disciplinar (opcional)"
                className="bg-[#0b192c] border border-blue-800/80 rounded-xl px-3 py-2 text-white placeholder:text-slate-500"
              />
              <input
                type="date"
                value={incBlockVisitsUntil}
                onChange={(e) => setIncBlockVisitsUntil(e.target.value)}
                title="Bloquear visitas até (opcional)"
                aria-label="Bloquear visitas até"
                className="bg-[#0b192c] border border-blue-800/80 rounded-xl px-2.5 py-2 text-white font-mono"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={busy || !selectedItem}
                className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold px-4 py-2 rounded-xl cursor-pointer disabled:opacity-50"
              >
                Registar Ocorrência na FUR
              </button>
            </div>
          </form>

          {/* Feed de ocorrências existentes nas FURs */}
          <div className="bg-[#10233f] border border-blue-900/60 rounded-2xl p-4 space-y-2.5">
            <div className="text-xs font-bold text-white">
              Ocorrências Registadas nas FURs ({incidentsFeed.length})
            </div>

            {incidentsFeed.length === 0 ? (
              <div className="text-center py-5 text-slate-400 bg-[#0b192c] rounded-xl border border-blue-900/40">
                Sem ocorrências registadas nesta jurisdição.
              </div>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto pr-0.5">
                {incidentsFeed.slice(0, 40).map((row) => {
                  const linkedCase = disciplinaryCases.find(
                    (c) => c.ocorrenciaId === row.incident.incidentId
                  );
                  const isConverting = convertingIncidentId === row.incident.incidentId;

                  return (
                    <div
                      key={row.incident.incidentId}
                      className="bg-[#0b192c] border border-blue-900/50 rounded-xl p-3 space-y-2"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <strong className="text-white">{row.inmateName}</strong>
                            <span className="text-[10px] bg-blue-950 text-blue-300 border border-blue-800 px-1.5 py-0.5 rounded font-mono">
                              {row.matricula}
                            </span>
                            <span
                              className={`text-[9px] font-bold px-1.5 py-0.5 rounded border ${
                                row.incident.severity === 'CRITICA'
                                  ? 'bg-rose-950 text-rose-300 border-rose-700'
                                  : row.incident.severity === 'ALTA'
                                  ? 'bg-amber-950 text-amber-300 border-amber-700'
                                  : 'bg-slate-800 text-slate-300 border-slate-700'
                              }`}
                            >
                              {row.incident.type} · {row.incident.severity}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-300">{row.incident.description}</div>
                          <div className="text-[10px] text-slate-400">
                            Providência: {row.incident.actionsTaken} · {row.incident.date} ·{' '}
                            {row.incident.reportedBy}
                          </div>
                        </div>

                        <div className="shrink-0 flex flex-wrap items-center gap-1.5">
                          {linkedCase ? (
                            <button
                              type="button"
                              onClick={() => onOpenDisciplinaryCase?.(linkedCase.id)}
                              className="flex items-center gap-1 bg-amber-950/80 hover:bg-amber-900/80 text-amber-300 border border-amber-700 px-2.5 py-1.5 rounded-lg text-[10px] font-bold cursor-pointer"
                            >
                              <Gavel className="w-3 h-3" />
                              <span>
                                {linkedCase.caseNumber} ({DISCIPLINARY_STATE_LABELS[linkedCase.estado]})
                              </span>
                            </button>
                          ) : (
                            canConvertToDisciplinary && (
                              <button
                                type="button"
                                onClick={() => {
                                  setConvertingIncidentId(
                                    isConverting ? null : row.incident.incidentId
                                  );
                                  setConvertLocalFatos('Unidade Prisional');
                                }}
                                className="flex items-center gap-1 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-700/70 px-2.5 py-1.5 rounded-lg text-[10px] font-bold cursor-pointer"
                              >
                                <Gavel className="w-3 h-3" />
                                <span>Converter em Auto Disciplinar</span>
                              </button>
                            )
                          )}

                          <button
                            type="button"
                            onClick={() => onOpenInmateDossierTab(row.inmateId, 'disciplinary')}
                            className="flex items-center gap-1 bg-slate-800 hover:bg-slate-700 text-blue-300 px-2.5 py-1.5 rounded-lg text-[10px] font-semibold cursor-pointer"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>Ver FUR</span>
                          </button>
                        </div>
                      </div>

                      {isConverting && (
                        <div className="bg-[#10233f] border border-amber-700/60 rounded-lg p-2.5 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                          <span className="text-[10px] font-bold text-amber-300 shrink-0">
                            Gravidade: {DISCIPLINARY_SEVERITY_LABELS[mapIncidentSeverityToDisciplinary(row.incident.severity)]}
                          </span>
                          <input
                            type="text"
                            value={convertLocalFatos}
                            onChange={(e) => setConvertLocalFatos(e.target.value)}
                            placeholder="Local dos factos *"
                            className="flex-1 bg-[#0b192c] border border-blue-800 rounded-lg px-2.5 py-1 text-white"
                          />
                          <div className="flex gap-1.5 justify-end">
                            <button
                              type="button"
                              onClick={() => setConvertingIncidentId(null)}
                              className="bg-slate-800 text-slate-300 px-2.5 py-1 rounded-lg text-[10px] cursor-pointer"
                            >
                              Cancelar
                            </button>
                            <button
                              type="button"
                              disabled={busy || !convertLocalFatos.trim()}
                              onClick={() => void handleConvertIncident(row)}
                              className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold px-3 py-1 rounded-lg text-[10px] cursor-pointer disabled:opacity-50"
                            >
                              Abrir Auto de Notícia
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
