import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  Clock,
  RefreshCw,
  ShieldAlert
} from 'lucide-react';
import type {
  AgendaTimeWindow,
  OperationalEvent,
  OperationalEventCategory,
  OperationalEventPriority,
  OperationalEventStatus,
  PnapUser,
  ProvinceId
} from '../../types/pnap';
import {
  AGENDA_CATEGORIES,
  AGENDA_TIME_WINDOWS
} from '../../utils/operationalAgendaEngine';
import { pnapStore } from '../../services/pnapStore';
import {
  ApiClientError,
  acknowledgeOperationalEventViaApi,
  fetchOperationalAgendaEventsViaApi
} from '../../services/apiClient';

interface OperationalAgendaPanelProps {
  provinceId: ProvinceId;
  currentUser: PnapUser;
  apiActive?: boolean;
  onNavigateToSource: (event: OperationalEvent) => void;
}

const PRIORITY_STYLES: Record<OperationalEventPriority, string> = {
  CRITICA: 'bg-rose-950 text-rose-300 border-rose-600/80',
  ALTA: 'bg-amber-950 text-amber-300 border-amber-600/80',
  NORMAL: 'bg-slate-900 text-slate-300 border-slate-700'
};

const STATUS_STYLES: Record<OperationalEventStatus, string> = {
  ATRASADO: 'text-rose-300 border-rose-700/70 bg-rose-950/60',
  PENDENTE: 'text-amber-200 border-amber-700/60 bg-amber-950/50',
  CONFIRMADO: 'text-sky-300 border-sky-700/60 bg-sky-950/50',
  CONCLUIDO: 'text-emerald-300 border-emerald-700/60 bg-emerald-950/40'
};

const STATUS_LABELS: Record<OperationalEventStatus, string> = {
  ATRASADO: 'Atrasado',
  PENDENTE: 'Pendente',
  CONFIRMADO: 'Confirmado',
  CONCLUIDO: 'Concluído'
};

function formatCompactStartAt(raw: string): string {
  if (!raw) return '—';
  const clean = raw.trim().replace('T', ' ');
  return clean.length >= 16 ? clean.slice(0, 16) : clean.slice(0, 10);
}

export const OperationalAgendaPanel: React.FC<OperationalAgendaPanelProps> = ({
  provinceId,
  currentUser,
  apiActive = false,
  onNavigateToSource
}) => {
  const [timeWindow, setTimeWindow] = useState<AgendaTimeWindow>('HOJE');
  const [category, setCategory] = useState<OperationalEventCategory | 'ALL'>('ALL');
  const [liveEvents, setLiveEvents] = useState<OperationalEvent[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [storeTick, setStoreTick] = useState(0);

  const [ackTargetId, setAckTargetId] = useState<string | null>(null);
  const [ackNote, setAckNote] = useState('');
  const [ackBusy, setAckBusy] = useState(false);

  const isReadOnlyAuditor = currentUser.assignments.role === 'AUDITOR_INSPECTOR';

  useEffect(() => {
    return pnapStore.subscribe(() => setStoreTick((t) => t + 1));
  }, []);

  const loadLiveAgenda = useCallback(async () => {
    if (!apiActive) {
      setLiveEvents(null);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const scopedProvince =
        currentUser.assignments.role === 'CENTRAL_ADMIN' ? provinceId : undefined;
      const res = await fetchOperationalAgendaEventsViaApi({
        provinceId: scopedProvince,
        window: timeWindow,
        category
      });
      setLiveEvents(res.events);
    } catch (err) {
      setLiveEvents(null);
      setErrorMsg(
        err instanceof ApiClientError
          ? err.message
          : 'Indisponibilidade temporária da Agenda no servidor.'
      );
    } finally {
      setLoading(false);
    }
  }, [apiActive, provinceId, timeWindow, category, currentUser.assignments.role]);

  useEffect(() => {
    void loadLiveAgenda();
  }, [loadLiveAgenda]);

  const offlineEvents = useMemo(() => {
    if (apiActive && liveEvents !== null) return [];
    const scopedProvince =
      currentUser.assignments.role === 'CENTRAL_ADMIN' ? provinceId : undefined;
    return pnapStore.getOperationalAgendaEvents(currentUser, {
      provinceId: scopedProvince,
      window: timeWindow,
      category
    });
  }, [apiActive, liveEvents, currentUser, provinceId, timeWindow, category, storeTick]);

  const events = apiActive && liveEvents !== null ? liveEvents : offlineEvents;

  const summaryCounts = useMemo(() => {
    let criticas = 0;
    let pendentesAck = 0;
    for (const ev of events) {
      if (ev.priority === 'CRITICA' && ev.status !== 'CONCLUIDO') criticas += 1;
      if (ev.status !== 'CONCLUIDO' && !ev.ackBy) pendentesAck += 1;
    }
    return { total: events.length, criticas, pendentesAck };
  }, [events]);

  const handleConfirmAck = async (ev: OperationalEvent) => {
    if (isReadOnlyAuditor) return;
    const note = ackNote.trim() || 'Ciência e providência confirmadas';
    setAckBusy(true);
    setErrorMsg(null);
    try {
      if (apiActive) {
        const res = await acknowledgeOperationalEventViaApi({
          eventId: ev.id,
          sourceModule: ev.sourceModule,
          sourceRecordId: ev.sourceRecordId,
          furId: ev.furId,
          provinceId: ev.provinceId,
          establishmentId: ev.establishmentId,
          actionNote: note
        });
        setLiveEvents((prev) =>
          prev
            ? prev.map((item) => (item.id === ev.id ? { ...item, ackBy: res.ackBy } : item))
            : prev
        );
      } else {
        const res = pnapStore.acknowledgeAgendaEventOffline(currentUser, {
          eventId: ev.id,
          sourceModule: ev.sourceModule,
          sourceRecordId: ev.sourceRecordId,
          furId: ev.furId,
          actionNote: note
        });
        if (!res.success) {
          setErrorMsg(res.message);
          return;
        }
      }
      setAckTargetId(null);
      setAckNote('');
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError ? err.message : 'Erro ao registar confirmação de ciência.'
      );
    } finally {
      setAckBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      {/* Barra Superior Compacta: Tabs Temporais + Indicadores + Atualizar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-blue-900/50">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#081220] border border-blue-900/60 overflow-x-auto max-w-full">
          {AGENDA_TIME_WINDOWS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setTimeWindow(tab.id)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                timeWindow === tab.id
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 shrink-0 text-[11px] tabular-nums">
          <span className="px-2 py-1 rounded-lg bg-[#081220] border border-blue-900/60 text-slate-300">
            {summaryCounts.total} eventos
          </span>
          {summaryCounts.criticas > 0 && (
            <span className="px-2 py-1 rounded-lg bg-rose-950/80 border border-rose-700/70 text-rose-300 font-semibold">
              {summaryCounts.criticas} críticos
            </span>
          )}
          {apiActive && (
            <button
              type="button"
              onClick={() => void loadLiveAgenda()}
              disabled={loading}
              aria-label="Atualizar Agenda"
              className="p-1.5 rounded-lg bg-[#081220] hover:bg-[#132847] border border-blue-900/60 text-slate-300 hover:text-white cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          )}
        </div>
      </div>

      {/* Filtros de Categoria */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none">
        {AGENDA_CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setCategory(cat.id)}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer border transition-colors ${
              category === cat.id
                ? 'bg-sky-600 border-sky-400 text-white font-semibold'
                : 'bg-[#081220] border-blue-900/50 text-slate-300 hover:text-white'
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {errorMsg && (
        <div className="px-3 py-2 rounded-xl bg-rose-950/70 border border-rose-700/60 text-rose-200 text-xs flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 min-w-0">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{errorMsg}</span>
          </span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-slate-300 hover:text-white font-bold cursor-pointer shrink-0"
          >
            ✕
          </button>
        </div>
      )}

      {/* Lista Read-Only Ordenada por Prioridade (CRITICA -> ALTA -> NORMAL) */}
      {loading && events.length === 0 ? (
        <div className="py-10 text-center text-xs text-slate-400">
          A carregar eventos operacionais...
        </div>
      ) : events.length === 0 ? (
        <div className="bg-[#081220] border border-blue-900/50 rounded-2xl py-8 px-4 text-center text-xs text-slate-400">
          <CalendarClock className="w-6 h-6 text-slate-500 mx-auto mb-1.5" />
          Sem eventos para a janela e categoria selecionadas.
        </div>
      ) : (
        <div className="space-y-2">
          {events.map((ev) => {
            const isAckOpen = ackTargetId === ev.id;
            const canAck = !isReadOnlyAuditor && ev.status !== 'CONCLUIDO' && !ev.ackBy;

            return (
              <div
                key={ev.id}
                className="bg-[#081220] border border-blue-900/60 hover:border-blue-600/70 rounded-xl p-3 transition-colors space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {/* Bloco clicável que abre o registo original (sourceModule + sourceRecordId) */}
                  <button
                    type="button"
                    onClick={() => onNavigateToSource(ev)}
                    className="flex-1 min-w-0 text-left flex items-start gap-2.5 cursor-pointer group"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${PRIORITY_STYLES[ev.priority]}`}
                        >
                          {ev.priority}
                        </span>
                        <span
                          className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${STATUS_STYLES[ev.status]}`}
                        >
                          {STATUS_LABELS[ev.status]}
                        </span>
                        {ev.legalBasisLabel && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded border border-amber-600/60 bg-amber-950/60 text-amber-200 flex items-center gap-1">
                            <ShieldAlert className="w-3 h-3 shrink-0" />
                            {ev.legalBasisLabel}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-xs sm:text-sm font-bold text-white group-hover:text-sky-300 transition-colors truncate">
                          {ev.title}
                        </span>
                        <ChevronRight className="w-3.5 h-3.5 text-slate-500 group-hover:text-sky-300 shrink-0" />
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-400 tabular-nums">
                        <span className="inline-flex items-center gap-1 text-slate-200 font-mono">
                          <Clock className="w-3 h-3 text-sky-400" />
                          {formatCompactStartAt(ev.startAt)}
                        </span>
                        {ev.furLabel && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-slate-300 truncate">{ev.furLabel}</span>
                          </>
                        )}
                        {ev.subtitle && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono text-slate-400 truncate">{ev.subtitle}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </button>

                  {/* Rastreabilidade / Botão [Confirmar Ciência / Providência] */}
                  <div className="shrink-0 flex items-center gap-2">
                    {ev.ackBy ? (
                      <span
                        title={`${ev.ackBy.actionNote} (${ev.ackBy.at})`}
                        className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-300 bg-emerald-950/50 border border-emerald-700/50 px-2 py-1 rounded-lg tabular-nums"
                      >
                        <CheckCircle2 className="w-3 h-3 shrink-0" />
                        <span>Ciência · {formatCompactStartAt(ev.ackBy.at).slice(11) || ev.ackBy.at.slice(0, 10)}</span>
                      </span>
                    ) : (
                      canAck &&
                      !isAckOpen && (
                        <button
                          type="button"
                          onClick={() => {
                            setAckTargetId(ev.id);
                            setAckNote('');
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-blue-700/80 hover:bg-blue-600 text-white text-[11px] font-semibold whitespace-nowrap cursor-pointer"
                        >
                          Confirmar Ciência / Providência
                        </button>
                      )
                    )}
                  </div>
                </div>

                {isAckOpen && (
                  <div className="pt-2 border-t border-blue-900/50 flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={ackNote}
                      onChange={(e) => setAckNote(e.target.value)}
                      placeholder="Nota de providência / escala / ofício..."
                      className="flex-1 min-w-[180px] bg-[#0b192c] border border-blue-800/70 rounded-lg px-2.5 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                    <button
                      type="button"
                      disabled={ackBusy}
                      onClick={() => void handleConfirmAck(ev)}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                    >
                      {ackBusy ? 'A gravar...' : 'Gravar Ciência'}
                    </button>
                    <button
                      type="button"
                      disabled={ackBusy}
                      onClick={() => {
                        setAckTargetId(null);
                        setAckNote('');
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-semibold cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
