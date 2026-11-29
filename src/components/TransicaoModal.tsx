import React, { useState, useEffect } from 'react';
import { ProvinceId, PnapUser, Inmate, NationalInmateIndexItem } from '../types/pnap';
import { pnapStore } from '../services/pnapStore';
import {
  ApiClientError,
  fetchInmateByIdViaApi,
  registerLegalTransitionViaApi
} from '../services/apiClient';
import { InmateSmartFinder } from './shared/InmateSmartFinder';
import { ModalBackButton } from './shared/ModalBackButton';
import { computeSentenceLiquidation } from '../utils/penalDeadlinesEngine';
import { Scale, X, CheckCircle2, Clock, AlertCircle, UserCheck, RefreshCw } from 'lucide-react';

interface TransicaoModalProps {
  currentProvinceId: ProvinceId;
  currentUser: PnapUser;
  apiActive?: boolean;
  onClose: () => void;
  onBack?: () => void;
  backLabel?: string;
}

export const TransicaoModal: React.FC<TransicaoModalProps> = ({
  currentProvinceId,
  currentUser,
  apiActive = false,
  onClose,
  onBack,
  backLabel
}) => {
  const [, setStoreTick] = useState(0);
  const [selectedInmate, setSelectedInmate] = useState<Inmate | null>(null);
  const [hydrating, setHydrating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [conflictRefreshNeeded, setConflictRefreshNeeded] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    return pnapStore.subscribe(() => setStoreTick((t) => t + 1));
  }, []);

  // Apenas dados novos constantes no mandado / acórdão (nunca repete dados da ficha)
  const [sentenceAcordao, setSentenceAcordao] = useState('');
  const [courtName, setCourtName] = useState('');
  const [sentenceDate, setSentenceDate] = useState('');
  const [transitDate, setTransitDate] = useState('');
  const [years, setYears] = useState('');
  const [months, setMonths] = useState('');
  const [diasDetracao, setDiasDetracao] = useState('');
  const [diasPerdao, setDiasPerdao] = useState('');
  const [crimeInadmissivelLc, setCrimeInadmissivelLc] = useState(false);
  const [crimeGraveTwoThirds, setCrimeGraveTwoThirds] = useState(false);
  const [regime, setRegime] = useState<'FECHADO' | 'SEMI_ABERTO'>('FECHADO');
  const [judgeName, setJudgeName] = useState('');

  const transitionsList = pnapStore.getLegalTransitions();
  const allInmates = pnapStore.getInmates();

  const handleSelectIndexItem = async (item: NationalInmateIndexItem) => {
    setConflictRefreshNeeded(false);
    setFeedback(null);

    if (!apiActive) {
      const found = allInmates.find((i) => i.inmateId === item.inmateId);
      if (!found) {
        setFeedback({ type: 'err', text: 'Ficha Única completa não encontrada na cache local.' });
        return;
      }
      setSelectedInmate(found);
      setCourtName(found.admission.courtName);
      return;
    }

    setHydrating(true);
    try {
      const res = await fetchInmateByIdViaApi(item.inmateId);
      pnapStore.upsertLiveInmate(res.inmate);
      setSelectedInmate(res.inmate);
      setCourtName(res.inmate.admission.courtName);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao carregar Ficha Única.'
      });
    } finally {
      setHydrating(false);
    }
  };

  const handleReloadInmate = async () => {
    if (!apiActive || !selectedInmate) return;
    setBusy(true);
    try {
      const res = await fetchInmateByIdViaApi(selectedInmate.inmateId);
      pnapStore.upsertLiveInmate(res.inmate);
      setSelectedInmate(res.inmate);
      setConflictRefreshNeeded(false);
      setFeedback({ type: 'ok', text: 'Versão mais recente da Ficha Única carregada.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao recarregar.' });
    } finally {
      setBusy(false);
    }
  };

  const parsedYears = Math.max(0, parseInt(years || '0', 10) || 0);
  const parsedMonths = Math.max(0, Math.min(11, parseInt(months || '0', 10) || 0));
  const totalSentenceMonths = parsedYears * 12 + parsedMonths;
  const parsedDetracao = Math.max(0, parseInt(diasDetracao || '0', 10) || 0);
  const parsedPerdao = Math.max(0, parseInt(diasPerdao || '0', 10) || 0);

  const liquidationPreview = selectedInmate && totalSentenceMonths > 0
    ? computeSentenceLiquidation({
        startDate:
          selectedInmate.admission.sentenceCountStartDate ||
          selectedInmate.admission.admissionDate,
        penaAnos: parsedYears,
        penaMeses: parsedMonths,
        diasDetracao: parsedDetracao,
        diasPerdao: parsedPerdao,
        crimeInadmissivelLc,
        crimeGraveTwoThirds
      })
    : null;

  const computedEndDate = liquidationPreview?.dataTermoPena || '—';
  const computedParoleDate = liquidationPreview
    ? liquidationPreview.lcRuleApplied === 'VEDADA_ART_63'
      ? 'VEDADA (ART. 63)'
      : liquidationPreview.dataLc || '—'
    : '—';
  const computedLicenseDate = liquidationPreview?.dataLicenca14 || '—';
  const remainingMonths = selectedInmate
    ? Math.max(0, totalSentenceMonths - selectedInmate.legal.timeServedMonths)
    : 0;

  const resetForm = () => {
    setSelectedInmate(null);
    setSentenceAcordao('');
    setCourtName('');
    setSentenceDate('');
    setTransitDate('');
    setYears('');
    setMonths('');
    setDiasDetracao('');
    setDiasPerdao('');
    setCrimeInadmissivelLc(false);
    setCrimeGraveTwoThirds(false);
    setJudgeName('');
  };

  const handleSubmitTransition = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInmate) {
      setFeedback({ type: 'err', text: 'Selecione a Ficha Única do recluso.' });
      return;
    }

    if (!apiActive) {
      const result = pnapStore.registerLegalTransition(currentUser, {
        inmateId: selectedInmate.inmateId,
        courtName,
        sentenceAcordaoNumber: sentenceAcordao,
        sentenceDate,
        transitDate,
        totalSentenceYears: parsedYears,
        totalSentenceMonths: parsedMonths,
        regime,
        judgeName,
        crimeInadmissivelLc,
        crimeGraveTwoThirds,
        diasDetracao: parsedDetracao || undefined,
        diasPerdao: parsedPerdao || undefined,
        endOfSentenceDate: liquidationPreview?.dataTermoPena || undefined,
        eligibleParoleDate: liquidationPreview?.dataLc || undefined
      });

      if (result.success) {
        setFeedback({ type: 'ok', text: result.message });
        resetForm();
      } else {
        setFeedback({ type: 'err', text: result.message });
      }
      return;
    }

    setBusy(true);
    setConflictRefreshNeeded(false);
    try {
      const res = await registerLegalTransitionViaApi(selectedInmate.inmateId, {
        courtName,
        sentenceAcordaoNumber: sentenceAcordao,
        sentenceDate,
        transitDate,
        totalSentenceYears: parsedYears,
        totalSentenceMonths: parsedMonths,
        regime,
        judgeName,
        crimeInadmissivelLc,
        crimeGraveTwoThirds,
        diasDetracao: parsedDetracao || undefined,
        diasPerdao: parsedPerdao || undefined,
        expectedVersion: selectedInmate.version
      });
      if (res.inmate) pnapStore.upsertLiveInmate(res.inmate);
      setFeedback({ type: 'ok', text: res.message });
      resetForm();
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'VERSION_CONFLICT') {
        setConflictRefreshNeeded(true);
      }
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao registar transição penal.'
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) (onBack || onClose)();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/85 backdrop-blur-sm"
    >
      <div className="bg-[#0b192c] text-white w-full max-w-3xl rounded-2xl sm:rounded-3xl shadow-2xl border border-blue-900/80 overflow-hidden flex flex-col max-h-[92dvh]">
        {/* HEADER */}
        <div className="bg-[#10233f] px-3 py-3 sm:px-5 sm:py-4 border-b border-blue-800 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-xl bg-amber-500 text-slate-950 shrink-0">
              <Scale className="w-5 h-5 stroke-[2.2]" />
            </div>
            <div className="flex items-center gap-2 min-w-0 flex-wrap">
              <h2 className="text-sm sm:text-base font-bold tracking-tight text-white truncate">
                Transição Penal · Ficha Única
              </h2>
              <span className="text-[10px] bg-blue-900 text-blue-200 border border-blue-700 px-2 py-0.5 rounded font-mono uppercase">
                {currentUser.assignments.role === 'CENTRAL_ADMIN'
                  ? 'Nacional'
                  : currentProvinceId}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <ModalBackButton
              onClick={onBack || onClose}
              label={onBack ? (backLabel ? `Voltar · ${backLabel}` : 'Voltar') : 'Voltar'}
              title={onBack ? `Regressar a ${backLabel || 'ecrã anterior'}` : 'Voltar ao ecrã anterior'}
            />
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar"
              className="w-8 h-8 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer transition-colors shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* FEEDBACK */}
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
            <div className="flex items-center gap-2 shrink-0">
              {conflictRefreshNeeded && apiActive && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleReloadInmate}
                  className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold px-2.5 py-1 rounded-lg flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Recarregar</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setFeedback(null)}
                className="text-slate-300 hover:text-white font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>
          </div>
        )}

        {/* CORPO */}
        <div className="p-3 sm:p-5 overflow-y-auto flex-1 space-y-4 text-xs">
          {/* 1. PROCURA INTELIGENTE DA FICHA ÚNICA DO RECLUSO PREVENTIVO */}
          {!selectedInmate ? (
            <div className="bg-[#10233f] p-3.5 rounded-2xl border border-blue-900/60 space-y-2.5">
              <div className="text-[11px] text-slate-300">
                Localize o recluso em estado <strong>PREVENTIVO</strong> ou <strong>RECORRENTE</strong> para atualizar a mesma FUR sem duplicar dados pessoais.
              </div>
              {hydrating ? (
                <div className="p-5 text-center text-blue-300">A carregar Ficha Única do servidor...</div>
              ) : (
                <InmateSmartFinder
                  currentUser={currentUser}
                  provinceId={currentProvinceId}
                  apiActive={apiActive}
                  custodyScope="PREVENTIVO"
                  restrictToOperableJurisdiction={true}
                  onSelect={handleSelectIndexItem}
                  placeholder="Procurar Ficha Única (matrícula, nome, BI, processo, cela, parente)..."
                  emptyHint="Sem reclusos preventivos elegíveis nesta jurisdição."
                />
              )}
            </div>
          ) : (
            /* 2. FICHA ÚNICA CARREGADA + ATUALIZAÇÃO PELO MANDADO / SENTENÇA */
            <form onSubmit={handleSubmitTransition} className="space-y-3">
              {/* Cartão Read-Only da Ficha Única (Zero Redundância) */}
              <div className="bg-[#10233f] p-3 rounded-2xl border border-blue-700/60 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <img
                      src={selectedInmate.profile.photoUrl}
                      alt={selectedInmate.profile.fullName}
                      className="w-10 h-10 rounded-xl object-cover border border-blue-400/60 shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="font-bold text-sm text-white truncate flex items-center gap-1.5">
                        <UserCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        <span className="truncate">{selectedInmate.profile.fullName}</span>
                      </div>
                      <div className="text-[11px] text-blue-300 font-mono truncate">
                        {selectedInmate.profile.matricula} · BI {selectedInmate.profile.biNumber || 'N/D'} · v{selectedInmate.version || 1}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedInmate(null)}
                    className="text-[11px] bg-slate-800 hover:bg-slate-700 text-slate-300 px-2.5 py-1 rounded-lg cursor-pointer shrink-0"
                  >
                    Trocar
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[11px] bg-[#0b192c] p-2.5 rounded-xl border border-blue-900/50">
                  <div>
                    <span className="text-slate-500 block">Estado Atual</span>
                    <strong className="text-amber-300">{selectedInmate.legal.legalStatus} ➔ CONDENADO</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Processo</span>
                    <strong className="text-slate-200 truncate block">{selectedInmate.admission.processNumber}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Admissão</span>
                    <strong className="text-slate-200 font-mono">{selectedInmate.admission.admissionDate}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Preventiva Cumprida</span>
                    <strong className="text-emerald-400">{selectedInmate.legal.timeServedMonths} meses</strong>
                  </div>
                </div>
              </div>

              {/* Apenas Dados Novos Constantes do Mandado / Acórdão */}
              <div className="bg-[#10233f] p-3.5 rounded-2xl border border-amber-600/40 space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={sentenceAcordao}
                    onChange={(e) => setSentenceAcordao(e.target.value)}
                    placeholder="N.º Mandado / Acórdão / Sentença *"
                    aria-label="Número do Mandado ou Acórdão"
                    className="w-full bg-[#0b192c] border border-blue-800/80 rounded-xl px-3 py-2 text-white font-mono placeholder:text-slate-500"
                    required
                  />

                  <input
                    type="text"
                    value={courtName}
                    onChange={(e) => setCourtName(e.target.value)}
                    placeholder="Tribunal Prolator"
                    aria-label="Tribunal"
                    className="w-full bg-[#0b192c] border border-blue-800/80 rounded-xl px-3 py-2 text-white placeholder:text-slate-500"
                  />

                  <input
                    type="date"
                    value={sentenceDate}
                    onChange={(e) => setSentenceDate(e.target.value)}
                    aria-label="Data da sentença"
                    className="w-full bg-[#0b192c] border border-blue-800/80 rounded-xl px-3 py-2 text-white"
                  />

                  <input
                    type="date"
                    value={transitDate}
                    onChange={(e) => setTransitDate(e.target.value)}
                    aria-label="Data do trânsito em julgado"
                    className="w-full bg-[#0b192c] border border-blue-800/80 rounded-xl px-3 py-2 text-white"
                    required
                  />

                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      min={0}
                      max={40}
                      value={years}
                      onChange={(e) => setYears(e.target.value)}
                      placeholder="Pena (Anos) *"
                      aria-label="Anos de pena"
                      className="w-full bg-[#0b192c] border border-blue-800/80 rounded-xl px-3 py-2 text-white text-center font-bold placeholder:text-slate-500"
                    />
                    <input
                      type="number"
                      min={0}
                      max={11}
                      value={months}
                      onChange={(e) => setMonths(e.target.value)}
                      placeholder="Meses"
                      aria-label="Meses de pena"
                      className="w-full bg-[#0b192c] border border-blue-800/80 rounded-xl px-3 py-2 text-white text-center font-bold placeholder:text-slate-500"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={regime}
                      onChange={(e) => setRegime(e.target.value as 'FECHADO' | 'SEMI_ABERTO')}
                      aria-label="Regime"
                      className="w-full bg-[#0b192c] border border-blue-800/80 rounded-xl px-2.5 py-2 text-white cursor-pointer"
                    >
                      <option value="FECHADO">Fechado</option>
                      <option value="SEMI_ABERTO">Semi-Aberto</option>
                    </select>
                    <input
                      type="text"
                      value={judgeName}
                      onChange={(e) => setJudgeName(e.target.value)}
                      placeholder="Juiz (opcional)"
                      aria-label="Juiz"
                      className="w-full bg-[#0b192c] border border-blue-800/80 rounded-xl px-2.5 py-2 text-white placeholder:text-slate-500"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      min={0}
                      value={diasDetracao}
                      onChange={(e) => setDiasDetracao(e.target.value)}
                      placeholder="Detração (dias)"
                      aria-label="Dias de detração"
                      className="w-full bg-[#0b192c] border border-blue-800/80 rounded-xl px-2.5 py-2 text-white placeholder:text-slate-500"
                    />
                    <input
                      type="number"
                      min={0}
                      value={diasPerdao}
                      onChange={(e) => setDiasPerdao(e.target.value)}
                      placeholder="Perdão / Indulto (dias)"
                      aria-label="Dias de perdão"
                      className="w-full bg-[#0b192c] border border-blue-800/80 rounded-xl px-2.5 py-2 text-white placeholder:text-slate-500"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-4 flex-wrap text-[11px] bg-[#0b192c] px-3 py-2 rounded-xl border border-blue-900/50">
                  <label className="flex items-center gap-1.5 text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={crimeInadmissivelLc}
                      onChange={(e) => {
                        setCrimeInadmissivelLc(e.target.checked);
                        if (e.target.checked) setCrimeGraveTwoThirds(false);
                      }}
                      className="accent-rose-500"
                    />
                    <span>Crime Inadmissível LC (Art. 63.º CP)</span>
                  </label>
                  <label className="flex items-center gap-1.5 text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={crimeGraveTwoThirds}
                      disabled={crimeInadmissivelLc}
                      onChange={(e) => setCrimeGraveTwoThirds(e.target.checked)}
                      className="accent-amber-500"
                    />
                    <span>Crime Grave 2/3 (Art. 59.º, n.º 4 CP)</span>
                  </label>
                </div>

                {/* Cálculo Automático do Tempo de Cumprimento na Ficha Única */}
                {totalSentenceMonths > 0 && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-[#0b192c] p-2.5 rounded-xl border border-emerald-700/40 text-[11px]">
                    <div>
                      <span className="text-slate-500 block">Restante</span>
                      <strong className="text-amber-300 font-mono">{remainingMonths} meses</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">
                        LC ({crimeGraveTwoThirds ? '2/3' : '1/2'})
                      </span>
                      <strong
                        className={`font-mono ${
                          liquidationPreview?.lcRuleApplied === 'VEDADA_ART_63'
                            ? 'text-rose-400'
                            : 'text-blue-300'
                        }`}
                      >
                        {computedParoleDate}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Licença (1/4)</span>
                      <strong className="text-cyan-300 font-mono">{computedLicenseDate}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Termo da Pena</span>
                      <strong className="text-emerald-400 font-mono">{computedEndDate}</strong>
                    </div>
                  </div>
                )}

                <div className="pt-1 flex justify-end">
                  <button
                    type="submit"
                    disabled={busy}
                    className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold px-4 py-2 rounded-xl text-xs flex items-center gap-1.5 cursor-pointer shadow disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Actualizar Ficha Única ➔ CONDENADO</span>
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* Histórico de Atualizações */}
          <div>
            <h4 className="font-bold text-slate-300 uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-amber-400" />
              <span>Histórico ({transitionsList.length})</span>
            </h4>

            <div className="space-y-1.5">
              {transitionsList.map((t) => (
                <div
                  key={t.transitionId}
                  className="bg-[#10233f] p-2.5 rounded-xl border border-blue-900/40 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-white flex items-center gap-2 flex-wrap">
                      <span className="truncate">{t.inmateName}</span>
                      <span className="text-[10px] bg-slate-900 text-amber-300 px-2 py-0.5 rounded font-mono">
                        {t.matricula}
                      </span>
                      <span className="text-[10px] bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded-full font-bold">
                        {t.totalSentenceYears}a {t.totalSentenceMonths}m
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                      {t.sentenceAcordaoNumber} · {t.courtName}
                    </div>
                  </div>
                  <div className="text-right text-[10px] text-slate-400 shrink-0 font-mono">
                    {t.transitDate}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
