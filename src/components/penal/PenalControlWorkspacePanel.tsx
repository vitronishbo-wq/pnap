import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Calculator,
  ExternalLink,
  Gavel,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  X
} from 'lucide-react';
import type {
  DetentionInterval,
  Inmate,
  JudicialCommunicationRecord,
  JudicialCommunicationStatus,
  JudicialCommunicationType,
  JudicialProcess,
  LegalStatus,
  MedidaCoacaoType,
  NationalInmateIndexItem,
  ParecerReabilitacao,
  PenalControlWorkspaceKpis,
  PnapUser,
  PreventiveSuspensionReason,
  ProcessMilestoneTarget,
  ProcessRole,
  ProvinceId
} from '../../types/pnap';
import { pnapStore } from '../../services/pnapStore';
import {
  ApiClientError,
  addJudicialProcessViaApi,
  advanceProcessPhaseViaApi,
  applySentenceAdjustmentViaApi,
  fetchPenalControlWorkspaceViaApi,
  recordJudicialDecisionViaApi,
  registerJudicialCommunicationViaApi,
  updateJudicialCommunicationStatusViaApi
} from '../../services/apiClient';
import {
  DEFAULT_LC_OPERATIONAL_PREP_DAYS,
  PREVENTIVE_PHASE_LIMITS,
  computePreventiveDetentionEvaluation,
  computeSentenceLiquidation,
  computeSuccessiveExecutionPlan,
  evaluateInmatePenalDeadlinesSummary,
  isPreventivePhaseStatus,
  todayIsoDate
} from '../../utils/penalDeadlinesEngine';
import { resolveCustodyFromInmate } from '../../utils/furStateMachine';
import { normalizeSearchText } from '../../utils/inmateSearch';
import { InmateSmartFinder } from '../shared/InmateSmartFinder';
import { CpaCrimeCombobox } from '../shared/CpaCrimeCombobox';
import {
  DEFINITIVE_BLOCK_SHORT_LABELS,
  evaluateBlockCrimeCompatibility,
  type CpaSelectableOption,
} from '../../domain/blockAllocation';
import { classifyCrimeForParoleEligibility } from '../../domain/penalEligibility';
import type { DefinitiveBlockCode } from '../../types/pnap';

type ProcessWithClassificationFields = JudicialProcess & {
  cpaArticleNumber?: number | null;
  art331AtentadoVida?: boolean;
  art329RebeliaoArmada?: boolean;
  art330SabotagemPerigoTerritorialIndependencia?: boolean;
  crimeContraSegurancaEstadoManual?: boolean;
  crimeTerrorismoEspecial?: boolean;
  vitimaMenor14Anos?: boolean;
  penaEmCumuloJuridico?: boolean;
  estadoLc?: string;
};

export type PenalControlTab =
  | 'PREVENTIVOS'
  | 'EXECUCAO_LC'
  | 'RECURSOS_MANDADOS'
  | 'COMUNICACOES';

interface PenalControlWorkspacePanelProps {
  provinceId: ProvinceId;
  currentUser: PnapUser;
  apiActive?: boolean;
  initialTab?: PenalControlTab;
  initialFurId?: string;
  initialRecordId?: string;
  onOpenConsultar: () => void;
  onOpenInmateDossierTab?: (
    inmateId: string,
    tab: 'profile' | 'legal' | 'health' | 'rehabilitation' | 'disciplinary'
  ) => void;
}

function makeOpId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

const LEGAL_STATUS_LABELS: Record<LegalStatus, string> = {
  DETIDO: 'Detido',
  PREVENTIVO: 'Preventivo',
  RECORRENTE: 'Recorrente',
  CONDENADO: 'Condenado',
  TRANSITO_EM_JULGADO: 'Trânsito em Julgado',
  EXTINTO: 'Extinto'
};

const COMM_TYPE_LABELS: Record<JudicialCommunicationType, string> = {
  OFICIO_EXCESSO_PP: 'Ofício Excesso PP (Art. 283.º)',
  OFICIO_REEXAME_PRAZO: 'Ofício Reexame Prazo PP',
  OFICIO_INSTRUCAO_LC_TEP: 'Instrução LC ao TEP',
  OFICIO_PEDIDO_ORDEM_SOLTURA: 'Pedido Ordem de Soltura',
  REMESSA_RECURSO: 'Comunicação / Remessa de Recurso',
  COMUNICACAO_TRANSITO_GUIA: 'Pedido Guia / Trânsito',
  MANDADO_CAPTURA_SOLTURA: 'Protocolo Mandado Captura/Soltura'
};

const COMM_STATUS_LABELS: Record<JudicialCommunicationStatus, string> = {
  EMITIDO: 'Emitido',
  PROTOCOLADO: 'Protocolado',
  RECEBIDO_TRIBUNAL: 'Recebido Tribunal/PGR'
};

export const PenalControlWorkspacePanel: React.FC<PenalControlWorkspacePanelProps> = ({
  provinceId,
  currentUser,
  apiActive = false,
  initialTab,
  initialFurId,
  initialRecordId,
  onOpenConsultar,
  onOpenInmateDossierTab
}) => {
  const role = currentUser.assignments.role;
  const isHealthBlocked = role === 'HEALTH_SPECIALIST';
  const canEdit = [
    'CENTRAL_ADMIN',
    'PROVINCIAL_COMMAND',
    'ESTABLISHMENT_DIRECTOR',
    'OPERATIONAL_OFFICER',
    'PENAL_CONTROL'
  ].includes(role);

  const [storeTick, setStoreTick] = useState(0);
  const loadSeqRef = useRef(0);
  const [activeTab, setActiveTab] = useState<PenalControlTab>(initialTab || 'PREVENTIVOS');
  const [searchTerm, setSearchTerm] = useState('');
  const [onlyCritical, setOnlyCritical] = useState(false);
  const [lcPrepDays, setLcPrepDays] = useState<number>(() => pnapStore.getLcPrepWindowDays());
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [liveKpis, setLiveKpis] = useState<PenalControlWorkspaceKpis | null>(null);
  const [focusedFurId, setFocusedFurId] = useState<string | null>(initialFurId || null);
  const [focusedProcessId, setFocusedProcessId] = useState<string | null>(initialRecordId || null);

  // Modal: Registar Novo Processo / Sentença
  const [showAddProcModal, setShowAddProcModal] = useState(false);
  const [addSelectedIdx, setAddSelectedIdx] = useState<NationalInmateIndexItem | null>(null);
  const [addInmate, setAddInmate] = useState<Inmate | null>(null);
  const [addProcNum, setAddProcNum] = useState('');
  const [addCourt, setAddCourt] = useState('Tribunal da Comarca do Huambo');
  const [addJudge, setAddJudge] = useState('');
  const [addCrime, setAddCrime] = useState('');
  const [addArticle, setAddArticle] = useState('');
  const [addSelectedCpaOption, setAddSelectedCpaOption] =
    useState<CpaSelectableOption | null>(null);
  const [addScreenBlock, setAddScreenBlock] = useState<DefinitiveBlockCode | ''>('');
  const [addStatus, setAddStatus] = useState<Exclude<LegalStatus, 'EXTINTO'>>('PREVENTIVO');
  const [addRole, setAddRole] = useState<ProcessRole>('PRINCIPAL');
  const [addMedida, setAddMedida] = useState<MedidaCoacaoType>('PRISAO_PREVENTIVA');
  const [addDetentionTitleRef, setAddDetentionTitleRef] = useState('');
  const [addInitialDate, setAddInitialDate] = useState(() => todayIsoDate());
  const [addComplex, setAddComplex] = useState(false);
  const [addMaxPenalty, setAddMaxPenalty] = useState('8');
  const [addComplexRef, setAddComplexRef] = useState('');
  const [addAcrescimo4m, setAddAcrescimo4m] = useState(false);
  const [addAcrescimo4mRef, setAddAcrescimo4mRef] = useState('');
  const [addPendingAppeal, setAddPendingAppeal] = useState(false);
  const [addYears, setAddYears] = useState('0');
  const [addMonths, setAddMonths] = useState('0');
  const [addDays, setAddDays] = useState('0');
  const [addDetStart, setAddDetStart] = useState('');
  const [addDetEnd, setAddDetEnd] = useState('');
  const [addDetKind, setAddDetKind] = useState<NonNullable<DetentionInterval['kind']>>('DETENCAO');
  const [addJaBeneficiou, setAddJaBeneficiou] = useState(false);
  const [addReincidente, setAddReincidente] = useState(false);
  const [addGuiaRef, setAddGuiaRef] = useState('');
  const [addTransitDate, setAddTransitDate] = useState('');

  // Modal: Fase Preventiva / +4m / Suspensão / Ajuste Retroativo
  const [phaseTarget, setPhaseTarget] = useState<{ inmate: Inmate; proc: JudicialProcess } | null>(null);
  const [phaseMode, setPhaseMode] = useState<'MARCO' | 'COMPLEXO_4M' | 'SUSPENSAO' | 'RETROATIVO'>('MARCO');
  const [phaseMilestone, setPhaseMilestone] = useState<ProcessMilestoneTarget>('ACUSACAO');
  const [phaseDispatchRef, setPhaseDispatchRef] = useState('');
  const [phaseAcrescimo, setPhaseAcrescimo] = useState(false);
  const [phaseAcrescimoRef, setPhaseAcrescimoRef] = useState('');
  const [phaseComplex, setPhaseComplex] = useState(false);
  const [phaseMaxYears, setPhaseMaxYears] = useState('8');
  const [phaseComplexRef, setPhaseComplexRef] = useState('');
  const [suspAction, setSuspAction] = useState<'OPEN' | 'CLOSE'>('OPEN');
  const [suspReason, setSuspReason] = useState<PreventiveSuspensionReason>('INTERNAMENTO_HOSPITALAR');
  const [suspStart, setSuspStart] = useState(() => todayIsoDate());
  const [suspEnd, setSuspEnd] = useState('');
  const [suspFundamento, setSuspFundamento] = useState('');
  const [suspDocRef, setSuspDocRef] = useState('');
  const [retroDate, setRetroDate] = useState('');
  const [retroReason, setRetroReason] = useState('');
  const [retroDocRef, setRetroDocRef] = useState('');
  const [phaseRole, setPhaseRole] = useState<ProcessRole>('PRINCIPAL');

  // Modal: Simulador / Liquidação de Pena & Ajustes (Arts. 59–63 CPA)
  const [liqTarget, setLiqTarget] = useState<{ inmate: Inmate; proc: JudicialProcess } | null>(null);
  const [adjPerdao, setAdjPerdao] = useState('');
  const [adjDetStart, setAdjDetStart] = useState('');
  const [adjDetEnd, setAdjDetEnd] = useState('');
  const [adjDetKind, setAdjDetKind] = useState<NonNullable<DetentionInterval['kind']>>('DOMICILIARIA');
  const [adjDetDays, setAdjDetDays] = useState('');
  const [adjJaBeneficiou, setAdjJaBeneficiou] = useState(false);
  const [adjReincidente, setAdjReincidente] = useState(false);
  const [adjDispatchRef, setAdjDispatchRef] = useState('');
  const [adjMotivo, setAdjMotivo] = useState('');

  // Modal: Decisão Judicial / Recurso / Trânsito / Consentimento & Decisão LC / Revogação
  const [decTarget, setDecTarget] = useState<{ inmate: Inmate; proc: JudicialProcess } | null>(null);
  const [decType, setDecType] = useState<
    | 'SENTENCA_1A'
    | 'RECURSO'
    | 'TRANSITO'
    | 'INDULTO_PERDAO'
    | 'MANDADO'
    | 'LC_CONSENTIMENTO'
    | 'LC_DECISAO'
    | 'REVOGACAO_LC'
  >('TRANSITO');
  const [decRefDoc, setDecRefDoc] = useState('');
  const [decCourt, setDecCourt] = useState('');
  const [decDate, setDecDate] = useState(() => todayIsoDate());
  const [decReason, setDecReason] = useState('');
  const [decPendingAppeal, setDecPendingAppeal] = useState(false);
  const [decYears, setDecYears] = useState('');
  const [decMonths, setDecMonths] = useState('');
  const [decGuiaRef, setDecGuiaRef] = useState('');
  const [decPerdaoDays, setDecPerdaoDays] = useState('');
  const [decLcConsent, setDecLcConsent] = useState(true);
  const [decLcEstado, setDecLcEstado] = useState<'PENDENTE' | 'CONCEDIDA' | 'NEGADA' | 'REVOGADA'>('CONCEDIDA');
  const [decParoleExitDate, setDecParoleExitDate] = useState('');

  // Modal: Comunicação Judicial & Comprovação de Protocolo
  const [commModalTarget, setCommModalTarget] = useState<{ inmate: Inmate; proc: JudicialProcess } | null>(null);
  const [commDocType, setCommDocType] = useState<JudicialCommunicationType>('OFICIO_EXCESSO_PP');
  const [commRecipient, setCommRecipient] = useState('Juiz de Direito / Procurador da República');
  const [commProtocol, setCommProtocol] = useState('');
  const [commSummary, setCommSummary] = useState('');
  const [commProofRef, setCommProofRef] = useState('');
  const [receiptTarget, setReceiptTarget] = useState<JudicialCommunicationRecord | null>(null);
  const [receiptProofInput, setReceiptProofInput] = useState('');

  useEffect(() => {
    const unsub = pnapStore.subscribe(() => setStoreTick((t) => t + 1));
    return unsub;
  }, []);

  useEffect(() => {
    if (initialTab) setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    setFocusedFurId(initialFurId || null);
    setFocusedProcessId(initialRecordId || null);

    const allInmates = pnapStore.getInmates();
    const candidateInmates = initialFurId
      ? allInmates.filter((i) => i.inmateId === initialFurId)
      : allInmates;

    let matchedInmate: Inmate | undefined;
    let matchedProc: JudicialProcess | undefined;

    if (initialRecordId) {
      for (const inm of candidateInmates) {
        const procs = pnapStore.getProcessesForInmateOffline(inm.inmateId);
        const foundProc = procs.find(
          (p) => p.processId === initialRecordId || p.processNumber === initialRecordId
        );
        if (foundProc) {
          matchedInmate = inm;
          matchedProc = foundProc;
          break;
        }
      }
    }

    if (matchedProc && matchedInmate) {
      setFocusedFurId(matchedInmate.inmateId);
      setFocusedProcessId(matchedProc.processId);
      setSearchTerm(matchedProc.processNumber || matchedInmate.profile.matricula);
      if (!initialTab) {
        if (matchedProc.legalStatus === 'RECORRENTE' || matchedProc.hasPendingAppeal) {
          setActiveTab('RECURSOS_MANDADOS');
        } else if (
          matchedProc.legalStatus === 'CONDENADO' ||
          matchedProc.legalStatus === 'TRANSITO_EM_JULGADO'
        ) {
          setActiveTab('EXECUCAO_LC');
        } else {
          setActiveTab('PREVENTIVOS');
        }
      }
      return;
    }

    if (initialFurId) {
      const found = allInmates.find((i) => i.inmateId === initialFurId);
      if (found) setSearchTerm(found.profile.matricula);
    } else if (initialRecordId) {
      setSearchTerm(initialRecordId);
    }
  }, [initialFurId, initialRecordId, initialTab]);

  const loadWorkspace = useCallback(
    async (customPrepDays?: number) => {
      const seq = ++loadSeqRef.current;
      if (isHealthBlocked) return;
      const effectiveDays = customPrepDays ?? lcPrepDays;
      if (!apiActive) {
        pnapStore.setLcPrepWindowDays(effectiveDays);
        const off = pnapStore.getPenalControlWorkspaceOffline(currentUser, provinceId, effectiveDays);
        setLiveKpis(off.kpis);
        return;
      }
      setLoading(true);
      try {
        const res = await fetchPenalControlWorkspaceViaApi(provinceId, effectiveDays);
        if (seq !== loadSeqRef.current) return;
        pnapStore.hydratePenalControlWorkspaceFromApi(res);
        setLiveKpis(res.kpis);
      } catch (err) {
        if (seq !== loadSeqRef.current) return;
        handleApiError(err, 'Erro ao carregar painel de controlo penal.');
      } finally {
        if (seq === loadSeqRef.current) {
          setLoading(false);
        }
      }
    },
    [apiActive, currentUser, isHealthBlocked, lcPrepDays, provinceId]
  );

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const workspace = useMemo(() => {
    return pnapStore.getPenalControlWorkspaceOffline(currentUser, provinceId, lcPrepDays);
  }, [currentUser, provinceId, lcPrepDays, storeTick]);

  const kpis = liveKpis || workspace.kpis;
  const todayIso = todayIsoDate();

  const handleApiError = (err: unknown, fallback: string) => {
    if (err instanceof ApiClientError) {
      setFeedback({ type: 'err', text: err.message });
      return;
    }
    setFeedback({ type: 'err', text: err instanceof Error ? err.message : fallback });
  };

  // Linhas de processos consolidados (FUR -> Processos)
  const processRows = useMemo(() => {
    const q = normalizeSearchText(searchTerm);
    const rows: Array<{
      inmate: Inmate;
      proc: JudicialProcess;
      summary: ReturnType<typeof evaluateInmatePenalDeadlinesSummary>;
      ppEval: ReturnType<typeof computePreventiveDetentionEvaluation>;
      liqEval: ReturnType<typeof computeSentenceLiquidation> | null;
      rehabOpinion?: ParecerReabilitacao;
      isCritical: boolean;
    }> = [];

    for (const inm of workspace.inmates) {
      const custody = resolveCustodyFromInmate(inm);
      if (custody === 'LIBERTADO' || custody === 'FALECIDO' || inm.isTerminalClosure) continue;
      const procs = workspace.processesByInmate[inm.inmateId] || [];
      const summary = evaluateInmatePenalDeadlinesSummary(inm, procs, todayIso, lcPrepDays);
      const activeProcs = procs.filter((p) => p.isActive && p.legalStatus !== 'EXTINTO');

      for (const proc of activeProcs) {
        const ppEval = computePreventiveDetentionEvaluation(proc, inm, todayIso);
        const isCondOrTrans =
          proc.legalStatus === 'CONDENADO' || proc.legalStatus === 'TRANSITO_EM_JULGADO';
        const rawProc = proc as ProcessWithClassificationFields;
        const liqEval =
          isCondOrTrans &&
          (proc.totalSentenceYears > 0 || proc.totalSentenceMonths > 0 || (proc.totalSentenceDays || 0) > 0)
            ? computeSentenceLiquidation(
                {
                  processId: proc.processId,
                  processNumber: proc.processNumber,
                  startDate: proc.startDate || inm.admission.admissionDate,
                  penaAnos: proc.totalSentenceYears,
                  penaMeses: proc.totalSentenceMonths,
                  penaDias: proc.totalSentenceDays,
                  penaAplicadaAnos: proc.totalSentenceYears,
                  penaAplicadaMeses: proc.totalSentenceMonths,
                  penaAplicadaDias: proc.totalSentenceDays,
                  penaEmCumuloJuridico: Boolean(
                    rawProc.penaEmCumuloJuridico || (proc.absorbedProcessIds && proc.absorbedProcessIds.length > 0)
                  ),
                  diasDetracao: proc.diasDetracao,
                  detractionIntervals: proc.detractionIntervals,
                  diasFuga: proc.diasFuga,
                  diasPerdao: proc.diasPerdao,
                  cpaArticleNumber: rawProc.cpaArticleNumber ?? null,
                  crimeText: proc.crimeCategory || inm.legal?.crimeCategory,
                  penalArticleText: proc.penalCodeArticle || inm.legal?.penalCodeArticle,
                  legacyCrimeFamily: inm.admission?.crimeFamily,
                  art331AtentadoVida: rawProc.art331AtentadoVida,
                  art329RebeliaoArmada: rawProc.art329RebeliaoArmada,
                  art330SabotagemPerigoTerritorialIndependencia:
                    rawProc.art330SabotagemPerigoTerritorialIndependencia,
                  crimeContraSegurancaEstadoManual: rawProc.crimeContraSegurancaEstadoManual,
                  crimeTerrorismoEspecial: rawProc.crimeTerrorismoEspecial,
                  vitimaMenor14Anos: rawProc.vitimaMenor14Anos,
                  crimeInadmissivelLc: proc.crimeInadmissivelLc,
                  crimeGraveTwoThirds: proc.crimeGraveTwoThirds,
                  jaBeneficiouLcAntes: proc.jaBeneficiouLcAntes,
                  execucaoResultaDeRevogacaoLc: Boolean(
                    proc.decisaoJudicialLc?.estado === 'REVOGADA' || rawProc.estadoLc === 'REVOGADA'
                  ),
                  reincidente: proc.reincidente,
                  consentimentoReclusoLc: proc.consentimentoReclusoLc,
                  decisaoJudicialLcEstado: proc.decisaoJudicialLc?.estado,
                  paroleExitDate: proc.paroleDate,
                  paroleRevokedAt: proc.revokedAt,
                  lcPrepWindowDays: lcPrepDays
                },
                todayIso
              )
            : null;

        const rehabOp = workspace.rehabOpinions.find(
          (o) => o.furId === inm.inmateId && o.finalidade === 'LIBERDADE_CONDICIONAL' && (!o.processId || o.processId === proc.processId)
        );
        const isCritical = Boolean(
          ppEval?.alertLevel === 'EXCESSO_PRAZO' ||
            ppEval?.alertLevel === 'ALERTA_5D' ||
            ppEval?.alertLevel === 'ALERTA_15D' ||
            liqEval?.inLcPrepWindow ||
            liqEval?.eligibleLcToday ||
            proc.legalStatus === 'RECORRENTE' ||
            proc.hasPendingAppeal
        );

        if (onlyCritical && !isCritical) continue;

        if (q) {
          const hay = normalizeSearchText(
            `${inm.inmateId} ${inm.profile.matricula} ${inm.profile.fullName} ${proc.processId} ${proc.processNumber} ${proc.courtName} ${proc.crimeCategory} ${proc.legalStatus}`
          );
          if (!hay.includes(q)) continue;
        }

        rows.push({
          inmate: inm,
          proc,
          summary,
          ppEval,
          liqEval,
          rehabOpinion: rehabOp,
          isCritical
        });
      }
    }

    return rows;
  }, [workspace, searchTerm, onlyCritical, todayIso, lcPrepDays]);

  const preventiveRows = useMemo(
    () =>
      processRows
        .filter((r) => Boolean(r.ppEval) || r.proc.legalStatus === 'DETIDO' || r.proc.legalStatus === 'PREVENTIVO')
        .sort((a, b) => (a.ppEval?.daysRemaining ?? 9999) - (b.ppEval?.daysRemaining ?? 9999)),
    [processRows]
  );

  const executionRows = useMemo(
    () =>
      processRows
        .filter((r) => r.proc.legalStatus === 'CONDENADO' || r.proc.legalStatus === 'TRANSITO_EM_JULGADO')
        .sort((a, b) => (a.liqEval?.dataLc || a.liqEval?.dataTermoPena || '9999').localeCompare(b.liqEval?.dataLc || b.liqEval?.dataTermoPena || '9999')),
    [processRows]
  );

  const appealAndWarrantRows = useMemo(
    () =>
      processRows.filter(
        (r) =>
          r.proc.legalStatus === 'RECORRENTE' ||
          r.proc.hasPendingAppeal ||
          (r.proc.legalStatus === 'CONDENADO' && !r.proc.transitDate && !r.proc.guiaExecucaoRef) ||
          (r.proc.decisionsHistory?.length || 0) > 0
      ),
    [processRows]
  );

  const filteredComms = useMemo(() => {
    const q = normalizeSearchText(searchTerm);
    return workspace.communications.filter((c) => {
      if (!q) return true;
      const hay = normalizeSearchText(
        `${c.id} ${c.furId} ${c.processId} ${c.protocolNumber} ${c.matricula} ${c.inmateName} ${c.processNumber} ${c.recipientEntity} ${c.documentType}`
      );
      return hay.includes(q);
    });
  }, [workspace.communications, searchTerm]);

  // Handlers de Ação
  const handleSelectAddInmate = (item: NationalInmateIndexItem) => {
    setAddSelectedIdx(item);
    const full = pnapStore.getInmates().find((i) => i.inmateId === item.inmateId) || null;
    setAddInmate(full);
  };

  const addCrimeBlockAssessment = useMemo(
    () =>
      evaluateBlockCrimeCompatibility({
        block: addScreenBlock || null,
        selectedOption: addSelectedCpaOption,
        freeTextCrime: addCrime,
        freeTextArticle: addArticle,
      }),
    [addScreenBlock, addSelectedCpaOption, addCrime, addArticle]
  );

  const addParoleClassification = useMemo(
    () =>
      classifyCrimeForParoleEligibility({
        articleNumber: addSelectedCpaOption?.articleNumber ?? null,
        entry: addSelectedCpaOption?.entry ?? null,
        rule: addSelectedCpaOption?.rule ?? null,
        crimeText: addCrime,
        penalArticleText: addArticle,
        legacyCrimeFamily: addSelectedCpaOption?.legacyCrimeFamily ?? addInmate?.admission?.crimeFamily,
        penaAplicadaAnos: Math.max(0, parseInt(addYears || '0', 10) || 0),
        penaAplicadaMeses: Math.max(0, parseInt(addMonths || '0', 10) || 0),
        penaAplicadaDias: Math.max(0, parseInt(addDays || '0', 10) || 0),
      }),
    [addSelectedCpaOption, addCrime, addArticle, addInmate?.admission?.crimeFamily, addYears, addMonths, addDays]
  );

  const handleCreateProcess = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addInmate) {
      setFeedback({ type: 'err', text: 'Selecione a FUR do recluso.' });
      return;
    }
    const detractionIntervals =
      addDetStart && addDetEnd
        ? [
            {
              startDate: addDetStart,
              endDate: addDetEnd,
              kind: addDetKind,
              label: `${addDetKind} (${addDetStart}–${addDetEnd})`
            }
          ]
        : undefined;

    const payload = {
      processNumber: addProcNum.trim(),
      courtName: addCourt.trim(),
      judgeName: addJudge.trim() || undefined,
      crimeCategory: addCrime.trim(),
      penalCodeArticle: addArticle.trim() || undefined,
      legalStatus: addStatus,
      processRole: addRole,
      medidaCoacao: addMedida,
      ...(addDetentionTitleRef.trim() ? { detentionTitleRef: addDetentionTitleRef.trim() } : {}),
      initialDetentionDate: addInitialDate,
      especialComplexidade: addComplex,
      maxAbstractPenaltyYears: addComplex ? Number(addMaxPenalty) || 0 : undefined,
      complexityDispatchRef: addComplex ? addComplexRef.trim() : undefined,
      acrescimo4Meses: addAcrescimo4m,
      acrescimo4MesesDispatchRef: addAcrescimo4m ? addAcrescimo4mRef.trim() : undefined,
      hasPendingAppeal: addPendingAppeal,
      totalSentenceYears: Math.max(0, parseInt(addYears || '0', 10) || 0),
      totalSentenceMonths: Math.max(0, parseInt(addMonths || '0', 10) || 0),
      totalSentenceDays: Math.max(0, parseInt(addDays || '0', 10) || 0),
      detractionIntervals,
      jaBeneficiouLcAntes: addJaBeneficiou,
      reincidente: addReincidente,
      guiaExecucaoRef: addGuiaRef.trim() || undefined,
      transitDate: addTransitDate.trim() || undefined,
      operationId: makeOpId('proc'),
      expectedVersion: addInmate.version
    };

    const resetAddProcessModal = () => {
      setShowAddProcModal(false);
      setAddSelectedIdx(null);
      setAddInmate(null);
      setAddProcNum('');
      setAddJudge('');
      setAddCrime('');
      setAddArticle('');
      setAddSelectedCpaOption(null);
      setAddScreenBlock('');
      setAddDetentionTitleRef('');
      setAddComplexRef('');
      setAddAcrescimo4mRef('');
      setAddGuiaRef('');
      setAddTransitDate('');
    };

    if (!apiActive) {
      const res = pnapStore.addJudicialProcessOffline(currentUser, addInmate.inmateId, payload);
      setFeedback({ type: res.success ? 'ok' : 'err', text: res.message });
      if (res.success) resetAddProcessModal();
      return;
    }

    setBusy(true);
    try {
      const res = await addJudicialProcessViaApi(addInmate.inmateId, payload);
      pnapStore.upsertLiveInmate(res.inmate);
      await loadWorkspace();
      setFeedback({ type: 'ok', text: `Processo ${res.process.processNumber} registado.` });
      resetAddProcessModal();
    } catch (err) {
      handleApiError(err, 'Erro ao registar processo.');
    } finally {
      setBusy(false);
    }
  };

  const openPhaseModal = (
    inmate: Inmate,
    proc: JudicialProcess,
    mode: 'MARCO' | 'COMPLEXO_4M' | 'SUSPENSAO' | 'RETROATIVO'
  ) => {
    setPhaseTarget({ inmate, proc });
    setPhaseMode(mode);
    setPhaseDispatchRef('');
    setPhaseComplex(Boolean(proc.especialComplexidade));
    setPhaseMaxYears(String(proc.maxAbstractPenaltyYears || 8));
    setPhaseComplexRef(proc.complexityDispatchRef || '');
    setPhaseAcrescimo(Boolean(proc.acrescimo4Meses));
    setPhaseAcrescimoRef(proc.acrescimo4MesesDispatchRef || '');
    setPhaseRole(proc.processRole || 'PRINCIPAL');
    setRetroDate(proc.initialDetentionDate || inmate.admission.admissionDate);
    setRetroReason('');
    setRetroDocRef('');
    const openSusp = (proc.suspensaoPreventivaIntervals || []).find((iv) => !iv.endDate);
    setSuspAction(openSusp && mode === 'SUSPENSAO' ? 'CLOSE' : 'OPEN');
    setSuspReason('INTERNAMENTO_HOSPITALAR');
    setSuspStart(openSusp && mode === 'SUSPENSAO' ? openSusp.startDate : todayIsoDate());
    setSuspEnd('');
    setSuspFundamento('');
    setSuspDocRef('');
  };

  const handleSubmitPhase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phaseTarget) return;
    const { inmate, proc } = phaseTarget;
    const payload: Parameters<typeof advanceProcessPhaseViaApi>[2] = {
      operationId: makeOpId('phase'),
      expectedVersion: inmate.version
    };

    if (phaseMode === 'MARCO') {
      payload.targetMilestone = phaseMilestone;
      payload.maintenanceDispatchRef = phaseDispatchRef.trim();
      payload.processRole = phaseRole;
    } else if (phaseMode === 'COMPLEXO_4M') {
      payload.especialComplexidade = phaseComplex;
      payload.maxAbstractPenaltyYears = Number(phaseMaxYears) || 0;
      payload.complexityDispatchRef = phaseComplexRef.trim();
      payload.acrescimo4Meses = phaseAcrescimo;
      payload.acrescimo4MesesDispatchRef = phaseAcrescimoRef.trim();
    } else if (phaseMode === 'SUSPENSAO') {
      if (!suspFundamento.trim() || !suspDocRef.trim()) {
        setFeedback({
          type: 'err',
          text: 'Suspensão preventiva exige fundamento legal e referência do documento/guia de suporte.'
        });
        return;
      }
      if (suspAction === 'CLOSE') {
        if (!suspStart || !suspEnd) {
          setFeedback({ type: 'err', text: 'Informe data de início da suspensão aberta e data de fim.' });
          return;
        }
        payload.closeSuspensionStartDate = suspStart;
        payload.closeSuspensionEndDate = suspEnd;
        payload.motivoAlteracao = suspFundamento.trim();
        payload.documentoSuporteRef = suspDocRef.trim();
      } else {
        payload.addSuspensionInterval = {
          startDate: suspStart,
          ...(suspEnd ? { endDate: suspEnd } : {}),
          reason: suspReason,
          fundamentoLegal: suspFundamento.trim(),
          documentRef: suspDocRef.trim()
        };
        payload.motivoAlteracao = suspFundamento.trim();
        payload.documentoSuporteRef = suspDocRef.trim();
      }
    } else if (phaseMode === 'RETROATIVO') {
      payload.initialDetentionDate = retroDate;
      payload.motivoAlteracao = retroReason.trim();
      payload.documentoSuporteRef = retroDocRef.trim();
    }

    if (!apiActive) {
      const res = pnapStore.advanceProcessPhaseOffline(currentUser, inmate.inmateId, proc.processId, payload);
      setFeedback({ type: res.success ? 'ok' : 'err', text: res.message });
      if (res.success) setPhaseTarget(null);
      return;
    }

    setBusy(true);
    try {
      const res = await advanceProcessPhaseViaApi(inmate.inmateId, proc.processId, payload);
      pnapStore.upsertLiveInmate(res.inmate);
      await loadWorkspace();
      setFeedback({ type: 'ok', text: res.message });
      setPhaseTarget(null);
    } catch (err) {
      handleApiError(err, 'Erro ao atualizar processo.');
    } finally {
      setBusy(false);
    }
  };

  const openLiquidationModal = (inmate: Inmate, proc: JudicialProcess) => {
    setLiqTarget({ inmate, proc });
    setAdjPerdao('');
    setAdjDetStart('');
    setAdjDetEnd('');
    setAdjDetDays('');
    setAdjJaBeneficiou(Boolean(proc.jaBeneficiouLcAntes));
    setAdjReincidente(Boolean(proc.reincidente));
    setAdjDispatchRef('');
    setAdjMotivo('');
  };

  const handleSubmitLiquidationAdj = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!liqTarget) return;
    if (!adjDispatchRef.trim() || !adjMotivo.trim()) {
      setFeedback({
        type: 'err',
        text: 'Informe a referência do despacho/diploma e o motivo fundamentado da alteração.'
      });
      return;
    }
    const { inmate, proc } = liqTarget;
    const payload = {
      addPerdaoDays: Math.max(0, parseInt(adjPerdao || '0', 10) || 0),
      addDetractionDays: Math.max(0, parseInt(adjDetDays || '0', 10) || 0),
      ...(adjDetStart && adjDetEnd
        ? {
            detractionInterval: {
              startDate: adjDetStart,
              endDate: adjDetEnd,
              kind: adjDetKind,
              label: `${adjDetKind} (${adjDispatchRef.trim()})`
            }
          }
        : {}),
      jaBeneficiouLcAntes: adjJaBeneficiou,
      reincidente: adjReincidente,
      dispatchRef: adjDispatchRef.trim(),
      motivoAlteracao: adjMotivo.trim(),
      operationId: makeOpId('adj'),
      expectedVersion: inmate.version
    };

    if (!apiActive) {
      const res = pnapStore.applySentenceAdjustmentOffline(currentUser, inmate.inmateId, proc.processId, payload);
      setFeedback({ type: res.success ? 'ok' : 'err', text: res.message });
      if (res.success) setLiqTarget(null);
      return;
    }

    setBusy(true);
    try {
      const res = await applySentenceAdjustmentViaApi(inmate.inmateId, proc.processId, payload);
      pnapStore.upsertLiveInmate(res.inmate);
      await loadWorkspace();
      setFeedback({ type: 'ok', text: res.message });
      setLiqTarget(null);
    } catch (err) {
      handleApiError(err, 'Erro ao recalcular liquidação.');
    } finally {
      setBusy(false);
    }
  };

  const openDecisionModal = (
    inmate: Inmate,
    proc: JudicialProcess,
    preset: typeof decType = 'TRANSITO'
  ) => {
    setDecTarget({ inmate, proc });
    setDecType(preset);
    setDecRefDoc('');
    setDecCourt(proc.courtName);
    setDecDate(todayIsoDate());
    setDecReason('');
    setDecPendingAppeal(Boolean(proc.hasPendingAppeal));
    setDecYears(String(proc.totalSentenceYears || 0));
    setDecMonths(String(proc.totalSentenceMonths || 0));
    setDecGuiaRef(proc.guiaExecucaoRef || '');
    setDecPerdaoDays('');
    setDecLcConsent(proc.consentimentoReclusoLc ?? true);
    setDecLcEstado('CONCEDIDA');
    setDecParoleExitDate(proc.paroleDate || todayIsoDate());
  };

  const handleSubmitDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!decTarget) return;
    const { inmate, proc } = decTarget;
    const payload = {
      decisionType: decType,
      referenceDoc: decRefDoc.trim(),
      courtOrAuthority: decCourt.trim() || undefined,
      decisionDate: decDate,
      reason: decReason.trim(),
      ...(decType === 'SENTENCA_1A'
        ? {
            hasPendingAppeal: decPendingAppeal,
            totalSentenceYears: Math.max(0, parseInt(decYears || '0', 10) || 0),
            totalSentenceMonths: Math.max(0, parseInt(decMonths || '0', 10) || 0),
            guiaExecucaoRef: decGuiaRef.trim() || undefined
          }
        : {}),
      ...(decType === 'TRANSITO' ? { guiaExecucaoRef: decGuiaRef.trim() || undefined } : {}),
      ...(decType === 'INDULTO_PERDAO'
        ? { addPerdaoDays: Math.max(0, parseInt(decPerdaoDays || '0', 10) || 0) }
        : {}),
      ...(decType === 'LC_CONSENTIMENTO' ? { consentimentoReclusoLc: decLcConsent } : {}),
      ...(decType === 'LC_DECISAO' ? { lcDecisionEstado: decLcEstado } : {}),
      ...(decType === 'REVOGACAO_LC'
        ? { paroleExitDate: decParoleExitDate, revokedAt: decDate }
        : {}),
      operationId: makeOpId('dec'),
      expectedVersion: inmate.version
    };

    if (!apiActive) {
      const res = pnapStore.recordJudicialDecisionOffline(currentUser, inmate.inmateId, proc.processId, payload);
      setFeedback({ type: res.success ? 'ok' : 'err', text: res.message });
      if (res.success) setDecTarget(null);
      return;
    }

    setBusy(true);
    try {
      const res = await recordJudicialDecisionViaApi(inmate.inmateId, proc.processId, payload);
      pnapStore.upsertLiveInmate(res.inmate);
      await loadWorkspace();
      setFeedback({ type: 'ok', text: res.message });
      setDecTarget(null);
    } catch (err) {
      handleApiError(err, 'Erro ao registar decisão judicial.');
    } finally {
      setBusy(false);
    }
  };

  const openCommModal = (
    inmate: Inmate,
    proc: JudicialProcess,
    docType: JudicialCommunicationType = 'OFICIO_EXCESSO_PP'
  ) => {
    setCommModalTarget({ inmate, proc });
    setCommDocType(docType);
    setCommRecipient(
      docType === 'OFICIO_INSTRUCAO_LC_TEP'
        ? `Tribunal de Execução das Penas / ${proc.courtName}`
        : `Juiz de Direito / PGR · ${proc.courtName}`
    );
    setCommProtocol('');
    setCommProofRef('');
    setCommSummary(
      docType === 'OFICIO_EXCESSO_PP'
        ? `Comunicação obrigatória de esgotamento de prazo preventivo (Art. 283.º CPPA) — Proc. ${proc.processNumber}.`
        : docType === 'OFICIO_INSTRUCAO_LC_TEP'
        ? `Remessa de instrução de Liberdade Condicional (Arts. 59.º–63.º CPA) — Proc. ${proc.processNumber}.`
        : `Comunicação oficial PNAP referente ao Processo ${proc.processNumber}.`
    );
  };

  const handleSubmitCommunication = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commModalTarget) return;
    const { inmate, proc } = commModalTarget;
    const payload = {
      documentType: commDocType,
      recipientEntity: commRecipient.trim(),
      protocolNumber: commProtocol.trim() || undefined,
      summary: commSummary.trim(),
      receiptProofRef: commProofRef.trim() || undefined,
      operationId: makeOpId('jcom')
    };

    if (!apiActive) {
      const res = pnapStore.registerJudicialCommunicationOffline(
        currentUser,
        inmate.inmateId,
        proc.processId,
        payload
      );
      setFeedback({ type: res.success ? 'ok' : 'err', text: res.message });
      if (res.success) setCommModalTarget(null);
      return;
    }

    setBusy(true);
    try {
      const res = await registerJudicialCommunicationViaApi(inmate.inmateId, proc.processId, payload);
      await loadWorkspace();
      setFeedback({ type: 'ok', text: `Ofício ${res.communication.protocolNumber} protocolado.` });
      setCommModalTarget(null);
    } catch (err) {
      handleApiError(err, 'Erro ao registar comunicação judicial.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmCommReceipt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!receiptTarget) return;
    const payload = {
      status: 'RECEBIDO_TRIBUNAL' as const,
      receiptProofRef: receiptProofInput.trim(),
      expectedVersion: receiptTarget.version,
      operationId: makeOpId('rcpt')
    };

    if (!apiActive) {
      const res = pnapStore.updateJudicialCommunicationStatusOffline(
        currentUser,
        receiptTarget.id,
        payload
      );
      setFeedback({ type: res.success ? 'ok' : 'err', text: res.message });
      if (res.success) setReceiptTarget(null);
      return;
    }

    setBusy(true);
    try {
      const res = await updateJudicialCommunicationStatusViaApi(receiptTarget.id, payload);
      await loadWorkspace();
      setFeedback({
        type: 'ok',
        text: `Recebimento confirmado: ${res.communication.protocolNumber}.`
      });
      setReceiptTarget(null);
    } catch (err) {
      handleApiError(err, 'Erro ao confirmar recebimento.');
    } finally {
      setBusy(false);
    }
  };

  // Breakdown de Liquidação no Modal
  const liqModalPreview = useMemo(() => {
    if (!liqTarget) return null;
    const { inmate, proc } = liqTarget;
    const rawProc = proc as ProcessWithClassificationFields;
    const allProcs = workspace.processesByInmate[inmate.inmateId] || [proc];
    const single = computeSentenceLiquidation(
      {
        processId: proc.processId,
        processNumber: proc.processNumber,
        startDate: proc.startDate || inmate.admission.admissionDate,
        penaAnos: proc.totalSentenceYears,
        penaMeses: proc.totalSentenceMonths,
        penaDias: proc.totalSentenceDays,
        penaAplicadaAnos: proc.totalSentenceYears,
        penaAplicadaMeses: proc.totalSentenceMonths,
        penaAplicadaDias: proc.totalSentenceDays,
        penaEmCumuloJuridico: Boolean(
          rawProc.penaEmCumuloJuridico || (proc.absorbedProcessIds && proc.absorbedProcessIds.length > 0)
        ),
        diasDetracao: proc.diasDetracao,
        detractionIntervals: proc.detractionIntervals,
        diasFuga: proc.diasFuga,
        diasPerdao: proc.diasPerdao,
        cpaArticleNumber: rawProc.cpaArticleNumber ?? null,
        crimeText: proc.crimeCategory || inmate.legal?.crimeCategory,
        penalArticleText: proc.penalCodeArticle || inmate.legal?.penalCodeArticle,
        legacyCrimeFamily: inmate.admission?.crimeFamily,
        art331AtentadoVida: rawProc.art331AtentadoVida,
        art329RebeliaoArmada: rawProc.art329RebeliaoArmada,
        art330SabotagemPerigoTerritorialIndependencia:
          rawProc.art330SabotagemPerigoTerritorialIndependencia,
        crimeContraSegurancaEstadoManual: rawProc.crimeContraSegurancaEstadoManual,
        crimeTerrorismoEspecial: rawProc.crimeTerrorismoEspecial,
        vitimaMenor14Anos: rawProc.vitimaMenor14Anos,
        crimeInadmissivelLc: proc.crimeInadmissivelLc,
        crimeGraveTwoThirds: proc.crimeGraveTwoThirds,
        jaBeneficiouLcAntes: proc.jaBeneficiouLcAntes,
        execucaoResultaDeRevogacaoLc: Boolean(
          proc.decisaoJudicialLc?.estado === 'REVOGADA' || rawProc.estadoLc === 'REVOGADA'
        ),
        reincidente: proc.reincidente,
        consentimentoReclusoLc: proc.consentimentoReclusoLc,
        decisaoJudicialLcEstado: proc.decisaoJudicialLc?.estado,
        paroleExitDate: proc.paroleDate,
        paroleRevokedAt: proc.revokedAt,
        lcPrepWindowDays: lcPrepDays
      },
      todayIso
    );
    const successive = computeSuccessiveExecutionPlan(allProcs, inmate, todayIso);
    return { single, successive };
  }, [liqTarget, workspace.processesByInmate, todayIso, lcPrepDays]);

  if (isHealthBlocked) {
    return (
      <div className="bg-rose-950/50 border border-rose-500/40 rounded-2xl p-4 flex items-center gap-3 text-xs text-rose-200">
        <Lock className="w-5 h-5 text-rose-400 shrink-0" />
        <span>Sigilo clínico ativo: o perfil HEALTH_SPECIALIST não acede ao Controlo Penal.</span>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-[#10233f] border border-blue-900/50 rounded-2xl p-3">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Preventivos Ativos
          </div>
          <div className="flex items-baseline justify-between mt-1">
            <span className="text-xl font-bold text-white tabular-nums">{kpis.preventivosAtivos}</span>
            <span className="text-[11px] font-semibold text-amber-300 tabular-nums">
              {kpis.preventivosEmAlerta} em alerta
            </span>
          </div>
        </div>

        <div
          className={`rounded-2xl p-3 border ${
            kpis.prazosCriticosExcesso > 0
              ? 'bg-rose-950/50 border-rose-500/50'
              : 'bg-[#10233f] border-blue-900/50'
          }`}
        >
          <div className="text-[10px] font-bold uppercase tracking-wider text-rose-300">
            Prazos Críticos / Excesso
          </div>
          <div className="flex items-baseline justify-between mt-1">
            <span className="text-xl font-bold text-white tabular-nums">
              {kpis.prazosCriticosExcesso}
            </span>
            <span className="text-[10px] font-semibold text-rose-200">Art. 283.º CPPA</span>
          </div>
        </div>

        <div className="bg-[#10233f] border border-blue-900/50 rounded-2xl p-3">
          <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
            Elegíveis no Cálculo (LC)
          </div>
          <div className="flex items-baseline justify-between mt-1">
            <span className="text-xl font-bold text-white tabular-nums">{kpis.elegiveisLc}</span>
            <span className="text-[10px] font-semibold text-slate-400">
              Aguardam Concessão Judicial · {lcPrepDays}d
            </span>
          </div>
        </div>

        <div className="bg-[#10233f] border border-blue-900/50 rounded-2xl p-3">
          <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
            Aguardando Guia / Trânsito
          </div>
          <div className="flex items-baseline justify-between mt-1">
            <span className="text-xl font-bold text-white tabular-nums">
              {kpis.aguardandoGuiaTransito}
            </span>
            <span className="text-[10px] font-semibold text-slate-400">Recursos / Guias</span>
          </div>
        </div>
      </div>

      {feedback && (
        <div
          className={`px-3.5 py-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 ${
            feedback.type === 'ok'
              ? 'bg-emerald-950/60 border-emerald-500/50 text-emerald-200'
              : 'bg-rose-950/60 border-rose-500/50 text-rose-200'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Barra de Ações & Filtros */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 bg-[#10233f] border border-blue-900/50 rounded-2xl p-3">
        <div className="flex flex-wrap items-center gap-2">
          {canEdit && (
            <button
              type="button"
              onClick={() => {
                setAddSelectedIdx(null);
                setAddInmate(null);
                setAddProcNum('');
                setAddCrime('');
                setAddArticle('');
                setAddSelectedCpaOption(null);
                setAddScreenBlock('');
                setAddDetentionTitleRef('');
                setShowAddProcModal(true);
              }}
              className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-3 py-2 rounded-xl text-xs cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Registar Processo / Sentença</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenConsultar}
            className="flex items-center gap-1.5 bg-blue-600 hover:bg-blue-500 text-white font-bold px-3 py-2 rounded-xl text-xs cursor-pointer"
          >
            <Search className="w-4 h-4" />
            <span>Abrir FUR via Consulta</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const firstCond = executionRows[0] || processRows[0];
              if (firstCond) openLiquidationModal(firstCond.inmate, firstCond.proc);
              else setFeedback({ type: 'err', text: 'Sem processos ativos para liquidação.' });
            }}
            className="flex items-center gap-1.5 bg-[#0b192c] hover:bg-blue-950 border border-blue-800 text-blue-200 font-semibold px-3 py-2 rounded-xl text-xs cursor-pointer"
          >
            <Calculator className="w-4 h-4" />
            <span>Liquidação de Pena</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label
            className="flex items-center gap-1.5 bg-[#0b192c] border border-blue-900/70 rounded-xl px-2.5 py-1.5 text-[11px] text-slate-300"
            title="Regra Operacional Interna configurável (não prazo legal)"
          >
            <span className="text-slate-400">Janela LC (Regra Operacional):</span>
            <input
              type="number"
              min={1}
              max={180}
              value={lcPrepDays}
              onChange={(e) => {
                const v = Math.max(1, Math.min(180, Number(e.target.value) || DEFAULT_LC_OPERATIONAL_PREP_DAYS));
                setLcPrepDays(v);
                void loadWorkspace(v);
              }}
              className="w-12 bg-[#10233f] border border-blue-800 rounded px-1.5 py-0.5 text-white font-mono text-center tabular-nums"
            />
            <span>d</span>
          </label>

          <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer px-2">
            <input
              type="checkbox"
              checked={onlyCritical}
              onChange={(e) => setOnlyCritical(e.target.checked)}
              className="accent-rose-500"
            />
            <span>Só Críticos/LC</span>
          </label>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => {
                setFocusedFurId(null);
                setFocusedProcessId(null);
                setSearchTerm(e.target.value);
              }}
              placeholder="FUR, nome, processo..."
              className="bg-[#0b192c] border border-blue-900/70 rounded-xl pl-8 pr-3 py-1.5 text-xs text-white placeholder:text-slate-500 w-44 sm:w-52"
            />
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => void loadWorkspace()}
            className="p-2 rounded-xl bg-[#0b192c] border border-blue-900/70 text-slate-300 hover:text-white cursor-pointer"
            title="Atualizar"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-blue-900/60 pb-2">
        {(
          [
            { id: 'PREVENTIVOS', label: 'Prisão Preventiva & Prazos', count: preventiveRows.length },
            { id: 'EXECUCAO_LC', label: 'Execução de Penas & LC', count: executionRows.length },
            { id: 'RECURSOS_MANDADOS', label: 'Recursos, Indultos & Mandados', count: appealAndWarrantRows.length },
            { id: 'COMUNICACOES', label: 'Comunicações Judiciais', count: filteredComms.length }
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
              activeTab === t.id
                ? 'bg-blue-600 text-white'
                : 'bg-[#10233f] text-slate-300 hover:bg-blue-950/80 border border-blue-900/50'
            }`}
          >
            <span>{t.label}</span>
            <span className="text-[10px] font-mono bg-black/25 px-1.5 py-0.5 rounded tabular-nums">
              {t.count}
            </span>
          </button>
        ))}
      </div>

      {/* Tabela Principal (Tabs 1, 2, 3) */}
      {activeTab !== 'COMUNICACOES' ? (
        <div className="bg-[#10233f] border border-blue-900/50 rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#0b192c] text-[10px] font-bold uppercase tracking-wider text-slate-400 border-b border-blue-900/60">
                  <th className="py-2.5 px-3">FUR</th>
                  <th className="py-2.5 px-3">Recluso</th>
                  <th className="py-2.5 px-3">Estatuto</th>
                  <th className="py-2.5 px-3">Processo / Tribunal</th>
                  <th className="py-2.5 px-3">Contagem / Marco Legal</th>
                  <th className="py-2.5 px-3">Estado do Prazo</th>
                  <th className="py-2.5 px-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-blue-900/40">
                {(activeTab === 'PREVENTIVOS'
                  ? preventiveRows
                  : activeTab === 'EXECUCAO_LC'
                  ? executionRows
                  : appealAndWarrantRows
                ).map(({ inmate, proc, summary, ppEval, liqEval, rehabOpinion }) => {
                  const isProcFocused = focusedProcessId === proc.processId;
                  const isFocused = isProcFocused || focusedFurId === inmate.inmateId;
                  return (
                    <tr
                      key={`${inmate.inmateId}-${proc.processId}`}
                      className={`hover:bg-blue-950/35 ${
                        isProcFocused
                          ? 'bg-blue-900/50 ring-1 ring-inset ring-cyan-400/60'
                          : isFocused
                          ? 'bg-blue-950/60'
                          : ''
                      }`}
                    >
                      <td className="py-2.5 px-3 font-mono text-emerald-300 whitespace-nowrap">
                        {inmate.profile.matricula}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-white">{inmate.profile.fullName}</div>
                        <div className="text-[10px] text-slate-400">{inmate.establishmentId}</div>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded bg-[#0b192c] border border-blue-800/70 text-[10px] font-bold text-slate-200">
                          {LEGAL_STATUS_LABELS[proc.legalStatus]}
                        </span>
                        {proc.processRole === 'A_ORDEM' && (
                          <span className="ml-1 px-1.5 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-700/70 text-[9px] font-bold">
                            À ORDEM
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-mono font-bold text-white flex items-center gap-1.5 flex-wrap">
                          <span>{proc.processNumber}</span>
                          {proc.especialComplexidade && (
                            <span className="text-[9px] bg-indigo-950 text-indigo-300 border border-indigo-700/60 px-1 rounded">
                              COMPLEXO
                            </span>
                          )}
                          {proc.acrescimo4Meses && (
                            <span className="text-[9px] bg-purple-950 text-purple-300 border border-purple-700/60 px-1 rounded">
                              +4M
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-400 truncate max-w-[220px]">
                          {proc.courtName} · {proc.crimeCategory}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 tabular-nums">
                        {activeTab === 'PREVENTIVOS' && ppEval ? (
                          <div className="space-y-0.5">
                            <div className="text-slate-200 font-semibold">
                              {(isPreventivePhaseStatus(ppEval.phaseStatus)
                                ? PREVENTIVE_PHASE_LIMITS[ppEval.phaseStatus].label
                                : ppEval.phaseStatus)}{' '}
                              ({ppEval.mesesLimite}m)
                            </div>
                            <div className="text-[10px] text-slate-400">
                              Venc.: <span className="font-mono text-white">{ppEval.dataVencimentoPp}</span>
                              {ppEval.detencaoPreviaEDomiciliariaDias > 0 && ` · Detr. ${ppEval.detencaoPreviaEDomiciliariaDias}d`}
                              {ppEval.diasSuspensaoLegal > 0 && ` · Susp. ${ppEval.diasSuspensaoLegal}d`}
                            </div>
                          </div>
                        ) : liqEval ? (
                          <div className="space-y-0.5">
                            <div className="text-slate-200 font-semibold">
                              Termo: <span className="font-mono text-white">{liqEval.dataTermoPena}</span>
                            </div>
                            <div className="text-[10px] text-slate-400">
                              {liqEval.dataLc ? (
                                <>
                                  LC ({liqEval.marcoLcAplicavel}):{' '}
                                  <span className="font-mono text-emerald-300">{liqEval.dataLc}</span>
                                </>
                              ) : (
                                <span className="text-rose-300">LC Vedada (Art. 63.º)</span>
                              )}
                              {summary.successiveEvaluation?.sumExceeds6Years &&
                                ` · Sucess. 5/6: ${summary.successiveEvaluation.fiveSixthsCapDate}`}
                            </div>
                            {rehabOpinion && (
                              <div className="text-[10px] text-cyan-300">
                                Parecer Reab. LC: {rehabOpinion.estado}
                              </div>
                            )}
                            {liqEval.legacyTextCrime && (
                              <div className="text-[10px] text-slate-400">
                                Texto livre retrocompatível (sem CPA)
                              </div>
                            )}
                            {liqEval.eligibilityWarnings.some((w) => w.severity === 'CRITICAL_CHECK') && (
                              <div className="text-[10px] text-amber-300">
                                Requer verificação factual/etária nos autos
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="text-[10px] text-slate-400">
                            {proc.hasPendingAppeal
                              ? 'Recurso pendente · Aguarda decisão superior'
                              : proc.transitDate
                              ? `Trânsito ${proc.transitDate}`
                              : 'Aguarda sentença / guia'}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {activeTab === 'PREVENTIVOS' && ppEval ? (
                          ppEval.alertLevel === 'EXCESSO_PRAZO' ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-950 text-rose-200 border border-rose-500/70 text-[10px] font-bold animate-pulse">
                              <ShieldAlert className="w-3 h-3" />
                              EXCESSO DE PRAZO ({Math.abs(ppEval.daysRemaining)}d)
                            </span>
                          ) : ppEval.alertLevel === 'ALERTA_5D' ? (
                            <span className="px-2 py-0.5 rounded bg-rose-950/80 text-rose-300 border border-rose-600/60 text-[10px] font-bold">
                              CRÍTICO {ppEval.daysRemaining}d
                            </span>
                          ) : ppEval.alertLevel === 'ALERTA_15D' ? (
                            <span className="px-2 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-600/60 text-[10px] font-bold">
                              ALERTA 15D ({ppEval.daysRemaining}d)
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded bg-emerald-950/60 text-emerald-300 border border-emerald-700/60 text-[10px] font-bold">
                              NO PRAZO ({ppEval.daysRemaining}d)
                            </span>
                          )
                        ) : liqEval?.paroleEligibility.crimeClassification.inadmissibleArt63 ||
                          liqEval?.lcRuleApplied === 'VEDADA_ART_63' ? (
                          <span className="px-2 py-0.5 rounded bg-rose-950 text-rose-300 border border-rose-600/70 text-[10px] font-bold">
                            VEDADA ART. 63.º
                          </span>
                        ) : liqEval?.decisaoJudicialLcEstado === 'REVOGADA' ? (
                          <span className="px-2 py-0.5 rounded bg-rose-950 text-rose-300 border border-rose-600/70 text-[10px] font-bold">
                            LC REVOGADA (ART. 62.º)
                          </span>
                        ) : liqEval?.decisaoJudicialLcEstado === 'CONCEDIDA' ? (
                          <span className="px-2 py-0.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-600/70 text-[10px] font-bold">
                            CONCESSÃO JUDICIAL: CONCEDIDA
                          </span>
                        ) : liqEval?.eligibleLcToday ? (
                          <span className="px-2 py-0.5 rounded bg-cyan-950 text-cyan-200 border border-cyan-600/70 text-[10px] font-bold">
                            ELEGÍVEL NO CÁLCULO · AGUARDANDO CONCESSÃO
                          </span>
                        ) : liqEval?.inLcPrepWindow ? (
                          <span className="px-2 py-0.5 rounded bg-amber-950 text-amber-200 border border-amber-600/70 text-[10px] font-bold">
                            JANELA PREP. · AGUARDANDO CONCESSÃO
                          </span>
                        ) : summary.awaitingTransitOrGuide ? (
                          <span className="px-2 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-600/70 text-[10px] font-bold">
                            AGUARDA TRÂNSITO
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 text-[10px] font-bold">
                            EM EXECUÇÃO
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {activeTab === 'PREVENTIVOS' && canEdit && (
                            <>
                              <button
                                type="button"
                                onClick={() => openPhaseModal(inmate, proc, 'MARCO')}
                                className="px-2 py-1 rounded-lg bg-[#0b192c] hover:bg-blue-950 border border-blue-800 text-[10px] text-blue-200 cursor-pointer"
                              >
                                Marco
                              </button>
                              <button
                                type="button"
                                onClick={() => openPhaseModal(inmate, proc, 'COMPLEXO_4M')}
                                className="px-2 py-1 rounded-lg bg-[#0b192c] hover:bg-purple-950 border border-purple-800/70 text-[10px] text-purple-200 cursor-pointer"
                              >
                                +4m/Compl.
                              </button>
                              <button
                                type="button"
                                onClick={() => openPhaseModal(inmate, proc, 'SUSPENSAO')}
                                className="px-2 py-1 rounded-lg bg-[#0b192c] hover:bg-amber-950 border border-amber-800/70 text-[10px] text-amber-200 cursor-pointer"
                              >
                                Susp.
                              </button>
                            </>
                          )}
                          {activeTab === 'EXECUCAO_LC' && canEdit && (
                            <>
                              <button
                                type="button"
                                onClick={() => openLiquidationModal(inmate, proc)}
                                className="px-2 py-1 rounded-lg bg-[#0b192c] hover:bg-blue-950 border border-blue-800 text-[10px] text-blue-200 cursor-pointer"
                              >
                                Liquidação
                              </button>
                              <button
                                type="button"
                                onClick={() => openDecisionModal(inmate, proc, 'LC_DECISAO')}
                                className="px-2 py-1 rounded-lg bg-[#0b192c] hover:bg-emerald-950 border border-emerald-800/70 text-[10px] text-emerald-200 cursor-pointer"
                              >
                                LC / Consent.
                              </button>
                            </>
                          )}
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => openDecisionModal(inmate, proc, activeTab === 'RECURSOS_MANDADOS' ? 'TRANSITO' : 'SENTENCA_1A')}
                              className="px-2 py-1 rounded-lg bg-[#0b192c] hover:bg-slate-800 border border-blue-900 text-[10px] text-slate-200 cursor-pointer"
                            >
                              Decisão
                            </button>
                          )}
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() =>
                                openCommModal(
                                  inmate,
                                  proc,
                                  activeTab === 'EXECUCAO_LC'
                                    ? 'OFICIO_INSTRUCAO_LC_TEP'
                                    : 'OFICIO_EXCESSO_PP'
                                )
                              }
                              className="px-2 py-1 rounded-lg bg-[#0b192c] hover:bg-rose-950 border border-rose-800/60 text-[10px] text-rose-200 cursor-pointer"
                            >
                              Ofício
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onOpenInmateDossierTab?.(inmate.inmateId, 'legal')}
                            className="p-1 rounded-lg bg-[#0b192c] hover:bg-blue-900 text-slate-300 hover:text-white cursor-pointer"
                            title="Abrir separador jurídico na FUR"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {(activeTab === 'PREVENTIVOS'
                  ? preventiveRows
                  : activeTab === 'EXECUCAO_LC'
                  ? executionRows
                  : appealAndWarrantRows
                ).length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-400 text-xs">
                      Sem registos correspondentes neste separador.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* Tab 4: Comunicações Judiciais */
        <div className="bg-[#10233f] border border-blue-900/50 rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#0b192c] text-[10px] font-bold uppercase tracking-wider text-slate-400 border-b border-blue-900/60">
                  <th className="py-2.5 px-3">Protocolo</th>
                  <th className="py-2.5 px-3">FUR / Recluso</th>
                  <th className="py-2.5 px-3">Tipo de Ofício</th>
                  <th className="py-2.5 px-3">Entidade Destinatária</th>
                  <th className="py-2.5 px-3">Emissão / Comprovativo</th>
                  <th className="py-2.5 px-3">Estado</th>
                  <th className="py-2.5 px-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-blue-900/40">
                {filteredComms.map((c) => (
                  <tr key={c.id} className="hover:bg-blue-950/35">
                    <td className="py-2.5 px-3 font-mono font-bold text-white">{c.protocolNumber}</td>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-white">{c.inmateName}</div>
                      <div className="text-[10px] font-mono text-emerald-300">
                        {c.matricula} · Proc. {c.processNumber}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-slate-200">
                      {COMM_TYPE_LABELS[c.documentType] || c.documentType}
                    </td>
                    <td className="py-2.5 px-3 text-slate-300">{c.recipientEntity}</td>
                    <td className="py-2.5 px-3 text-[11px] text-slate-300 tabular-nums">
                      <div>{(c.issuedAt || '').slice(0, 10)} · {c.responsibleName}</div>
                      {c.receiptProofRef && (
                        <div className="text-[10px] text-emerald-300 font-mono">
                          Recibo: {c.receiptProofRef}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          c.status === 'RECEBIDO_TRIBUNAL'
                            ? 'bg-emerald-950 text-emerald-300 border border-emerald-700/70'
                            : 'bg-amber-950 text-amber-300 border border-amber-700/70'
                        }`}
                      >
                        {COMM_STATUS_LABELS[c.status]}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      {canEdit && c.status !== 'RECEBIDO_TRIBUNAL' && (
                        <button
                          type="button"
                          onClick={() => {
                            setReceiptTarget(c);
                            setReceiptProofInput(c.receiptProofRef || '');
                          }}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600/80 hover:bg-emerald-500 text-white text-[10px] font-bold cursor-pointer"
                        >
                          Confirmar Recebimento
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {filteredComms.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-400 text-xs">
                      Nenhuma comunicação judicial registada neste âmbito.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL 1: REGISTAR PROCESSO / SENTENÇA */}
      {showAddProcModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-3">
          <form
            onSubmit={handleCreateProcess}
            className="bg-[#0b192c] border border-blue-800/80 rounded-2xl w-full max-w-2xl max-h-[92vh] overflow-y-auto p-4 space-y-3"
          >
            <div className="flex items-center justify-between border-b border-blue-900/60 pb-2">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Gavel className="w-4 h-4 text-emerald-400" />
                <span>Registar Processo Judicial / Sentença</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowAddProcModal(false)}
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
              selectedItem={addSelectedIdx}
              onSelect={handleSelectAddInmate}
              onClear={() => {
                setAddSelectedIdx(null);
                setAddInmate(null);
              }}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <input
                type="text"
                value={addProcNum}
                onChange={(e) => setAddProcNum(e.target.value)}
                placeholder="N.º Processo Judicial *"
                className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white font-mono"
                required
              />
              <input
                type="text"
                value={addCourt}
                onChange={(e) => setAddCourt(e.target.value)}
                placeholder="Tribunal / Secção *"
                className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
                required
              />
              <input
                type="text"
                value={addJudge}
                onChange={(e) => setAddJudge(e.target.value)}
                placeholder="Juiz / Magistrado Titular (opcional)"
                aria-label="Juiz ou Magistrado Titular"
                className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white sm:col-span-2"
              />
              <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-2 items-start">
                <select
                  value={addScreenBlock}
                  onChange={(e) =>
                    setAddScreenBlock(e.target.value as DefinitiveBlockCode | '')
                  }
                  aria-label="Filtro de sugestão por bloco (opcional)"
                  className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white text-xs cursor-pointer"
                >
                  <option value="">Filtro Bloco: Todos (Catálogo CPA)</option>
                  {(Object.keys(DEFINITIVE_BLOCK_SHORT_LABELS) as DefinitiveBlockCode[]).map(
                    (blk) => {
                      const recommended =
                        addCrimeBlockAssessment.recommendedDefinitiveBlocks.includes(blk);
                      return (
                        <option key={blk} value={blk}>
                          {DEFINITIVE_BLOCK_SHORT_LABELS[blk]}
                          {recommended ? ' (Sugestão Op.)' : ''}
                        </option>
                      );
                    }
                  )}
                </select>
                <div className="sm:col-span-2">
                  <CpaCrimeCombobox
                    value={addCrime}
                    articleValue={addArticle}
                    selectedBlock={addScreenBlock || null}
                    selectedOption={addSelectedCpaOption}
                    ariaLabel="Tipologia Criminal"
                    placeholder="Tipologia Criminal (Catálogo CPA ou texto livre) *"
                    required
                    inputClassName="w-full bg-[#10233f] border border-blue-800 rounded-xl pl-8 pr-14 py-2 text-white text-xs placeholder:text-slate-500 focus:outline-none focus:border-blue-400"
                    onChangeText={(text) => {
                      setAddCrime(text);
                      if (addSelectedCpaOption && text !== addSelectedCpaOption.officialName) {
                        setAddSelectedCpaOption(null);
                      }
                    }}
                    onClearSelection={() => {
                      setAddSelectedCpaOption(null);
                      setAddArticle('');
                    }}
                    onSelectOption={(opt) => {
                      setAddSelectedCpaOption(opt);
                      setAddCrime(opt.officialName);
                      setAddArticle(opt.articleValue);
                    }}
                  />
                </div>
              </div>
              <input
                type="text"
                value={addArticle}
                onChange={(e) => setAddArticle(e.target.value)}
                placeholder="Artigo CPA / Legislação"
                className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white sm:col-span-2"
              />
              {addCrimeBlockAssessment.status === 'INCOMPATIBILITY_ALERT' && (
                <div className="sm:col-span-2 px-3 py-2 rounded-xl bg-amber-950/40 border border-amber-700/60 text-[11px] text-amber-200">
                  Apoio operacional não vinculativo (hardBlocked: false — não impede registo): {addCrimeBlockAssessment.alertMessage}
                </div>
              )}
              <select
                value={addStatus}
                onChange={(e) => setAddStatus(e.target.value as Exclude<LegalStatus, 'EXTINTO'>)}
                className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
              >
                <option value="DETIDO">DETIDO</option>
                <option value="PREVENTIVO">PREVENTIVO</option>
                <option value="RECORRENTE">RECORRENTE</option>
                <option value="CONDENADO">CONDENADO</option>
                <option value="TRANSITO_EM_JULGADO">TRANSITO_EM_JULGADO</option>
              </select>
              <select
                value={addRole}
                onChange={(e) => setAddRole(e.target.value as ProcessRole)}
                className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
              >
                <option value="PRINCIPAL">Processo Principal</option>
                <option value="A_ORDEM">Processo À Ordem</option>
                <option value="CONEXO">Conexo</option>
                <option value="CUMULO">Cúmulo</option>
              </select>
              <select
                value={addMedida}
                onChange={(e) => setAddMedida(e.target.value as MedidaCoacaoType)}
                className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
              >
                <option value="PRISAO_PREVENTIVA">Prisão Preventiva</option>
                <option value="DETENCAO_PROVISORIA">Detenção Provisória</option>
                <option value="PRISAO_DOMICILIARIA">Prisão Domiciliária</option>
                <option value="EXECUCAO_PENA">Execução de Pena</option>
              </select>
              <input
                type="date"
                value={addInitialDate}
                onChange={(e) => setAddInitialDate(e.target.value)}
                className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white font-mono"
              />
              <input
                type="text"
                value={addDetentionTitleRef}
                onChange={(e) => setAddDetentionTitleRef(e.target.value)}
                placeholder="Título Custodial / Mandado Detenção (opc.)"
                className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white font-mono sm:col-span-2"
              />
            </div>

            {(addStatus === 'DETIDO' || addStatus === 'PREVENTIVO' || addStatus === 'RECORRENTE') && (
              <div className="bg-[#10233f] border border-blue-900/60 rounded-xl p-2.5 space-y-2 text-xs">
                <div className="flex flex-wrap gap-4">
                  <label className="flex items-center gap-1.5 text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={addComplex}
                      onChange={(e) => setAddComplex(e.target.checked)}
                      className="accent-indigo-500"
                    />
                    <span>Especial Complexidade (6/8/14/20m)</span>
                  </label>
                  <label className="flex items-center gap-1.5 text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={addAcrescimo4m}
                      onChange={(e) => setAddAcrescimo4m(e.target.checked)}
                      className="accent-purple-500"
                    />
                    <span>Acréscimo Legal +4 Meses (Art. 283.º)</span>
                  </label>
                </div>
                {addComplex && (
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      min={1}
                      value={addMaxPenalty}
                      onChange={(e) => setAddMaxPenalty(e.target.value)}
                      placeholder="Pena máx. abstrata (>5 anos)"
                      className="bg-[#0b192c] border border-blue-800 rounded-xl px-2.5 py-1.5 text-white font-mono"
                    />
                    <input
                      type="text"
                      value={addComplexRef}
                      onChange={(e) => setAddComplexRef(e.target.value)}
                      placeholder="Despacho fundamentado *"
                      className="bg-[#0b192c] border border-blue-800 rounded-xl px-2.5 py-1.5 text-white"
                      required
                    />
                  </div>
                )}
                {addAcrescimo4m && (
                  <input
                    type="text"
                    value={addAcrescimo4mRef}
                    onChange={(e) => setAddAcrescimo4mRef(e.target.value)}
                    placeholder="Ref.ª Despacho Judicial de Acréscimo +4 meses *"
                    className="w-full bg-[#0b192c] border border-blue-800 rounded-xl px-2.5 py-1.5 text-white"
                    required
                  />
                )}
              </div>
            )}

            {(addStatus === 'CONDENADO' || addStatus === 'TRANSITO_EM_JULGADO' || addStatus === 'RECORRENTE') && (
              <div className="bg-[#10233f] border border-blue-900/60 rounded-xl p-2.5 space-y-2 text-xs">
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="number"
                    min={0}
                    value={addYears}
                    onChange={(e) => setAddYears(e.target.value)}
                    placeholder="Anos Pena"
                    className="bg-[#0b192c] border border-blue-800 rounded-xl px-2.5 py-1.5 text-white font-mono"
                  />
                  <input
                    type="number"
                    min={0}
                    max={11}
                    value={addMonths}
                    onChange={(e) => setAddMonths(e.target.value)}
                    placeholder="Meses Pena"
                    className="bg-[#0b192c] border border-blue-800 rounded-xl px-2.5 py-1.5 text-white font-mono"
                  />
                  <input
                    type="number"
                    min={0}
                    max={30}
                    value={addDays}
                    onChange={(e) => setAddDays(e.target.value)}
                    placeholder="Dias Pena"
                    className="bg-[#0b192c] border border-blue-800 rounded-xl px-2.5 py-1.5 text-white font-mono"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={addGuiaRef}
                    onChange={(e) => setAddGuiaRef(e.target.value)}
                    placeholder="Guia de Execução / Acórdão"
                    className="bg-[#0b192c] border border-blue-800 rounded-xl px-2.5 py-1.5 text-white font-mono"
                  />
                  <input
                    type="date"
                    value={addTransitDate}
                    onChange={(e) => setAddTransitDate(e.target.value)}
                    className="bg-[#0b192c] border border-blue-800 rounded-xl px-2.5 py-1.5 text-white font-mono"
                  />
                </div>
                <div className="flex flex-wrap gap-3 text-[11px]">
                  <label className="flex items-center gap-1.5 text-amber-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={addPendingAppeal}
                      onChange={(e) => setAddPendingAppeal(e.target.checked)}
                      className="accent-amber-500"
                    />
                    <span>Recurso Pendente (mantém RECORRENTE)</span>
                  </label>
                  <label className="flex items-center gap-1.5 text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={addJaBeneficiou}
                      onChange={(e) => setAddJaBeneficiou(e.target.checked)}
                    />
                    <span>Já beneficiou de LC antes</span>
                  </label>
                  <label className="flex items-center gap-1.5 text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={addReincidente}
                      onChange={(e) => setAddReincidente(e.target.checked)}
                    />
                    <span>Reincidente (prognose auxiliar)</span>
                  </label>
                </div>

                {(addCrime.trim() || addArticle.trim()) && (
                  <div className="bg-[#0b192c] border border-blue-900/70 rounded-xl p-2.5 space-y-1.5 text-[10px]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-blue-200">
                        Enquadramento Automático CPA (Somente Leitura)
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded font-bold border ${
                          addParoleClassification.inadmissibleArt63
                            ? 'bg-rose-950/70 border-rose-600/70 text-rose-200'
                            : addParoleClassification.inadmissibilityStatus === 'REQUIRES_FACTUAL_OR_LITERAL_CHECK'
                            ? 'bg-amber-950/70 border-amber-600/70 text-amber-200'
                            : 'bg-emerald-950/70 border-emerald-600/70 text-emerald-200'
                        }`}
                      >
                        {addParoleClassification.inadmissibleArt63
                          ? 'Vedado LC (Art. 63.º CPA)'
                          : addParoleClassification.inadmissibilityStatus === 'REQUIRES_FACTUAL_OR_LITERAL_CHECK'
                          ? 'Verificação Factual / Etária Pendente'
                          : addParoleClassification.isCrimeAgainstPersonsOrCommonDanger
                          ? 'Admissível · Fração Base 2/3 (Art. 59.º, n.º 4)'
                          : 'Admissível · Fração Base 1/2 (Art. 59.º, n.º 2)'}
                      </span>
                    </div>
                    {addParoleClassification.isOutOfCatalog && (
                      <div className="text-slate-300">
                        Modo retrocompatível: tipificação em texto livre fora do catálogo CPA — sem qualificação automática arbitrária.
                      </div>
                    )}
                    {addParoleClassification.requiresAgeVerificationUnder14 && (
                      <div className="text-amber-300">
                        Vítima &lt; 14 anos: leitura exclusiva de prova factual validada nos autos (Art. 63.º, n.º 1, al. d) CPA).
                      </div>
                    )}
                    {addParoleClassification.warnings.map((w, idx) => (
                      <div key={`${w.code}-${idx}`} className="text-amber-200/90">
                        {w.legalRef ? <strong>[{w.legalRef}] </strong> : null}
                        {w.message}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="bg-[#10233f] border border-blue-900/60 rounded-xl p-2.5 grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
              <select
                value={addDetKind}
                onChange={(e) => setAddDetKind(e.target.value as NonNullable<DetentionInterval['kind']>)}
                className="bg-[#0b192c] border border-blue-800 rounded-xl px-2.5 py-1.5 text-white"
              >
                <option value="DETENCAO">Detenção Prévia (Detração)</option>
                <option value="PREVENTIVA">Prisão Preventiva (Detração)</option>
                <option value="DOMICILIARIA">Prisão Domiciliária (Detração)</option>
              </select>
              <input
                type="date"
                value={addDetStart}
                onChange={(e) => setAddDetStart(e.target.value)}
                className="bg-[#0b192c] border border-blue-800 rounded-xl px-2.5 py-1.5 text-white font-mono"
              />
              <input
                type="date"
                value={addDetEnd}
                onChange={(e) => setAddDetEnd(e.target.value)}
                className="bg-[#0b192c] border border-blue-800 rounded-xl px-2.5 py-1.5 text-white font-mono"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowAddProcModal(false)}
                className="px-3 py-1.5 rounded-xl bg-slate-800 text-slate-300 text-xs cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs cursor-pointer disabled:opacity-50"
              >
                Gravar Processo
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 2: FASE PREVENTIVA / +4M / SUSPENSÃO / AJUSTE RETROATIVO */}
      {phaseTarget && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-3">
          <form
            onSubmit={handleSubmitPhase}
            className="bg-[#0b192c] border border-blue-800/80 rounded-2xl w-full max-w-lg p-4 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between border-b border-blue-900/60 pb-2">
              <h3 className="text-sm font-bold text-white">
                Processo {phaseTarget.proc.processNumber} · {phaseTarget.inmate.profile.fullName}
              </h3>
              <button
                type="button"
                onClick={() => setPhaseTarget(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'MARCO', label: 'Avançar Marco' },
                  { id: 'COMPLEXO_4M', label: 'Complexidade & +4m' },
                  { id: 'SUSPENSAO', label: 'Suspensão Legal' },
                  { id: 'RETROATIVO', label: 'Ajuste Retroativo' }
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setPhaseMode(m.id)}
                  className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                    phaseMode === m.id ? 'bg-blue-600 text-white' : 'bg-[#10233f] text-slate-300'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {phaseMode === 'MARCO' && (
              <div className="space-y-2">
                <select
                  value={phaseMilestone}
                  onChange={(e) => setPhaseMilestone(e.target.value as ProcessMilestoneTarget)}
                  className="w-full bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
                >
                  <option value="ACUSACAO">Acusação deduzida (6m)</option>
                  <option value="PRONUNCIA">Pronúncia proferida (12m)</option>
                  <option value="CONDENACAO_1A">Condenação 1.ª Instância (18m)</option>
                  <option value="TRANSITO_JULGADO">Trânsito em Julgado</option>
                </select>
                <select
                  value={phaseRole}
                  onChange={(e) => setPhaseRole(e.target.value as ProcessRole)}
                  className="w-full bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
                >
                  <option value="PRINCIPAL">Principal</option>
                  <option value="A_ORDEM">À Ordem (Trava Soltura)</option>
                  <option value="CONEXO">Conexo</option>
                </select>
                <input
                  type="text"
                  value={phaseDispatchRef}
                  onChange={(e) => setPhaseDispatchRef(e.target.value)}
                  placeholder="Ref.ª Despacho Judicial de Manutenção *"
                  className="w-full bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
                  required
                />
              </div>
            )}

            {phaseMode === 'COMPLEXO_4M' && (
              <div className="space-y-2">
                <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={phaseComplex}
                    onChange={(e) => setPhaseComplex(e.target.checked)}
                    className="accent-indigo-500"
                  />
                  <span>Especial Complexidade (6m / 8m / 14m / 20m)</span>
                </label>
                {phaseComplex && (
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      min={1}
                      value={phaseMaxYears}
                      onChange={(e) => setPhaseMaxYears(e.target.value)}
                      placeholder="Pena máx. abstrata (>5)"
                      className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-1.5 text-white font-mono"
                    />
                    <input
                      type="text"
                      value={phaseComplexRef}
                      onChange={(e) => setPhaseComplexRef(e.target.value)}
                      placeholder="Despacho fundamentado *"
                      className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-1.5 text-white"
                      required
                    />
                  </div>
                )}
                <label className="flex items-center gap-2 text-slate-200 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={phaseAcrescimo}
                    onChange={(e) => setPhaseAcrescimo(e.target.checked)}
                    className="accent-purple-500"
                  />
                  <span>Acréscimo Legal +4 Meses (Art. 283.º CPPA)</span>
                </label>
                {phaseAcrescimo && (
                  <input
                    type="text"
                    value={phaseAcrescimoRef}
                    onChange={(e) => setPhaseAcrescimoRef(e.target.value)}
                    placeholder="Ref.ª Despacho Judicial de Acréscimo +4m *"
                    className="w-full bg-[#10233f] border border-blue-800 rounded-xl px-3 py-1.5 text-white"
                    required
                  />
                )}
              </div>
            )}

            {phaseMode === 'SUSPENSAO' && (
              <div className="space-y-2">
                {(phaseTarget.proc.suspensaoPreventivaIntervals || []).some((iv) => !iv.endDate) && (
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const openIv = (phaseTarget.proc.suspensaoPreventivaIntervals || []).find(
                          (iv) => !iv.endDate
                        );
                        setSuspAction('CLOSE');
                        if (openIv) setSuspStart(openIv.startDate);
                      }}
                      className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                        suspAction === 'CLOSE' ? 'bg-amber-600 text-white' : 'bg-[#10233f] text-slate-300'
                      }`}
                    >
                      Encerrar Suspensão Aberta
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSuspAction('OPEN');
                        setSuspStart(todayIsoDate());
                      }}
                      className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                        suspAction === 'OPEN' ? 'bg-amber-600 text-white' : 'bg-[#10233f] text-slate-300'
                      }`}
                    >
                      Nova Suspensão
                    </button>
                  </div>
                )}
                {suspAction === 'OPEN' ? (
                  <select
                    value={suspReason}
                    onChange={(e) => setSuspReason(e.target.value as PreventiveSuspensionReason)}
                    className="w-full bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
                  >
                    <option value="INTERNAMENTO_HOSPITALAR">Internamento Hospitalar</option>
                    <option value="PERICIA_MEDICO_LEGAL">Perícia Médico-Legal / Psiquiátrica</option>
                    <option value="EVASAO">Evasão</option>
                    <option value="CARTA_ROGATORIA_DILIGENCIA_EXTERIOR">Carta Rogatória / Diligência Exterior</option>
                    <option value="INCIDENTE_SUSPENSIVO_JUDICIAL">Incidente Suspensivo Judicial</option>
                  </select>
                ) : (
                  <select
                    value={suspStart}
                    onChange={(e) => setSuspStart(e.target.value)}
                    className="w-full bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white font-mono"
                  >
                    {(phaseTarget.proc.suspensaoPreventivaIntervals || [])
                      .filter((iv) => !iv.endDate)
                      .map((iv) => (
                        <option key={iv.startDate} value={iv.startDate}>
                          Aberta desde {iv.startDate} ({iv.reason})
                        </option>
                      ))}
                  </select>
                )}
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="date"
                    value={suspStart}
                    onChange={(e) => setSuspStart(e.target.value)}
                    disabled={suspAction === 'CLOSE'}
                    className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-1.5 text-white font-mono disabled:opacity-60"
                    required
                  />
                  <input
                    type="date"
                    value={suspEnd}
                    onChange={(e) => setSuspEnd(e.target.value)}
                    className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-1.5 text-white font-mono"
                    required={suspAction === 'CLOSE'}
                  />
                </div>
                <input
                  type="text"
                  value={suspFundamento}
                  onChange={(e) => setSuspFundamento(e.target.value)}
                  placeholder="Fundamento Legal / Despacho *"
                  className="w-full bg-[#10233f] border border-blue-800 rounded-xl px-3 py-1.5 text-white"
                  required
                />
                <input
                  type="text"
                  value={suspDocRef}
                  onChange={(e) => setSuspDocRef(e.target.value)}
                  placeholder="Ref.ª Despacho / Guia Hospitalar *"
                  className="w-full bg-[#10233f] border border-blue-800 rounded-xl px-3 py-1.5 text-white font-mono"
                  required
                />
              </div>
            )}

            {phaseMode === 'RETROATIVO' && (
              <div className="space-y-2">
                <input
                  type="date"
                  value={retroDate}
                  onChange={(e) => setRetroDate(e.target.value)}
                  className="w-full bg-[#10233f] border border-blue-800 rounded-xl px-3 py-1.5 text-white font-mono"
                  required
                />
                <input
                  type="text"
                  value={retroReason}
                  onChange={(e) => setRetroReason(e.target.value)}
                  placeholder="Motivo fundamentado da retificação retroativa *"
                  className="w-full bg-[#10233f] border border-blue-800 rounded-xl px-3 py-1.5 text-white"
                  required
                />
                <input
                  type="text"
                  value={retroDocRef}
                  onChange={(e) => setRetroDocRef(e.target.value)}
                  placeholder="Documento de suporte / Despacho *"
                  className="w-full bg-[#10233f] border border-blue-800 rounded-xl px-3 py-1.5 text-white font-mono"
                  required
                />
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPhaseTarget(null)}
                className="px-3 py-1.5 rounded-xl bg-slate-800 text-slate-300 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold cursor-pointer"
              >
                Aplicar Atualização
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 3: LIQUIDAÇÃO DE PENA & AJUSTES (Arts. 59.º–63.º CPA) */}
      {liqTarget && liqModalPreview && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-3">
          <form
            onSubmit={handleSubmitLiquidationAdj}
            className="bg-[#0b192c] border border-blue-800/80 rounded-2xl w-full max-w-2xl max-h-[92vh] overflow-y-auto p-4 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between border-b border-blue-900/60 pb-2">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Calculator className="w-4 h-4 text-blue-400" />
                <span>
                  Liquidação de Pena · {liqTarget.proc.processNumber} ({liqTarget.inmate.profile.matricula})
                </span>
              </h3>
              <button
                type="button"
                onClick={() => setLiqTarget(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-[#10233f] p-3 rounded-xl border border-blue-900/60 tabular-nums">
              <div>
                <div className="text-[10px] text-slate-400">1/2 Pena (min 6m)</div>
                <div className="font-mono font-bold text-white">
                  {liqModalPreview.single.dataLc12 || 'N/A'}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400">2/3 Pena (Art. 59.º/4)</div>
                <div className="font-mono font-bold text-amber-300">
                  {liqModalPreview.single.dataLc23 || 'N/A'}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400">5/6 Pena (&gt;6a)</div>
                <div className="font-mono font-bold text-cyan-300">
                  {liqModalPreview.single.dataLc56Individual || 'N/A'}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400">Termo da Pena</div>
                <div className="font-mono font-bold text-emerald-300">
                  {liqModalPreview.single.dataTermoPena}
                </div>
              </div>
            </div>

            <div className="bg-[#10233f] p-2.5 rounded-xl border border-blue-900/60 flex flex-wrap gap-3 text-[11px] tabular-nums">
              <span>
                Detração única: <strong className="text-white">{liqModalPreview.single.diasDetracao}d</strong>
              </span>
              <span>
                Domiciliária: <strong className="text-white">{liqModalPreview.single.diasDomiciliaria}d</strong>
              </span>
              <span>
                Perdão: <strong className="text-white">{liqModalPreview.single.diasPerdao}d</strong>
              </span>
              <span>
                Fuga: <strong className="text-rose-300">{liqModalPreview.single.diasFuga}d</strong>
              </span>
              <span>
                Consentimento Recluso:{' '}
                <strong className="text-white">
                  {liqModalPreview.single.consentimentoReclusoRegistado ? 'SIM' : 'PENDENTE'}
                </strong>
              </span>
              <span>
                Decisão Judicial LC:{' '}
                <strong className="text-emerald-300">
                  {liqModalPreview.single.decisaoJudicialLcEstado}
                </strong>
              </span>
            </div>

            <div className="bg-[#10233f] p-2.5 rounded-xl border border-blue-900/60 space-y-1.5 text-[11px]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-blue-200">
                  Separação Cálculo vs. Concessão Judicial (requiresJudicialGrant)
                </span>
                <div className="flex flex-wrap gap-1.5">
                  <span
                    className={`px-2 py-0.5 rounded font-bold text-[10px] border ${
                      liqModalPreview.single.paroleEligibility.crimeClassification.inadmissibleArt63 ||
                      liqModalPreview.single.lcRuleApplied === 'VEDADA_ART_63'
                        ? 'bg-rose-950/70 border-rose-600/70 text-rose-200'
                        : liqModalPreview.single.eligibleLcToday
                        ? 'bg-cyan-950/70 border-cyan-600/70 text-cyan-200'
                        : 'bg-slate-800 border-slate-600 text-slate-300'
                    }`}
                  >
                    {liqModalPreview.single.paroleEligibility.crimeClassification.inadmissibleArt63 ||
                    liqModalPreview.single.lcRuleApplied === 'VEDADA_ART_63'
                      ? 'Vedada no Cálculo (Art. 63.º)'
                      : liqModalPreview.single.eligibleLcToday
                      ? `Elegível no Cálculo (${liqModalPreview.single.marcoLcAplicavel})`
                      : 'Não Elegível no Cálculo'}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded font-bold text-[10px] border ${
                      liqModalPreview.single.decisaoJudicialLcEstado === 'CONCEDIDA'
                        ? 'bg-emerald-950/70 border-emerald-600/70 text-emerald-200'
                        : liqModalPreview.single.decisaoJudicialLcEstado === 'REVOGADA'
                        ? 'bg-rose-950/70 border-rose-600/70 text-rose-200'
                        : 'bg-amber-950/70 border-amber-600/70 text-amber-200'
                    }`}
                  >
                    {liqModalPreview.single.decisaoJudicialLcEstado === 'CONCEDIDA'
                      ? 'Concessão Judicial: CONCEDIDA'
                      : `Aguardando Concessão Judicial (${liqModalPreview.single.decisaoJudicialLcEstado})`}
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap gap-3 text-[10px] text-slate-300">
                <span>
                  Vítima &lt; 14 anos (leitura processual):{' '}
                  <strong
                    className={
                      (liqTarget.proc as ProcessWithClassificationFields).vitimaMenor14Anos
                        ? 'text-rose-300'
                        : 'text-slate-200'
                    }
                  >
                    {(liqTarget.proc as ProcessWithClassificationFields).vitimaMenor14Anos === true
                      ? 'CONFIRMADO NOS AUTOS'
                      : 'Não declarado nos autos'}
                  </strong>
                </span>
                {liqModalPreview.single.legacyTextCrime && (
                  <span className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-600 text-slate-200">
                    Texto livre retrocompatível (sem CPA)
                  </span>
                )}
              </div>
              <div className="text-[10px] text-slate-400">
                O cálculo técnico nunca autoriza soltura: requer decisão judicial CONCEDIDA, consentimento expresso (Art. 59.º, n.º 1) e validação no fluxo de saída.
              </div>
              {liqModalPreview.single.eligibilityWarnings.length > 0 && (
                <div className="space-y-1 pt-1 border-t border-blue-900/50">
                  {liqModalPreview.single.eligibilityWarnings.map((w, idx) => (
                    <div
                      key={`${w.code}-${idx}`}
                      className={`px-2 py-1 rounded text-[10px] border ${
                        w.severity === 'CRITICAL_CHECK'
                          ? 'bg-rose-950/40 border-rose-700/60 text-rose-200'
                          : w.severity === 'WARNING'
                          ? 'bg-amber-950/40 border-amber-700/60 text-amber-200'
                          : 'bg-slate-900/70 border-slate-700 text-slate-300'
                      }`}
                    >
                      {w.legalRef ? <strong>[{w.legalRef}] </strong> : null}
                      {w.message}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {liqModalPreview.successive.isSuccessive && (
              <div className="bg-indigo-950/50 border border-indigo-700/60 rounded-xl p-2.5 text-[11px] text-indigo-200 tabular-nums space-y-1">
                <div>
                  Execução Sucessiva (Art. 60.º CPA): {liqModalPreview.successive.steps.length} penas · Soma{' '}
                  {liqModalPreview.successive.sumTotalDiasPena}d
                  {liqModalPreview.successive.sumExceeds6Years &&
                    ` (>6 anos) · Marco 5/6 acumulado: ${liqModalPreview.successive.fiveSixthsCapDate}`}{' '}
                  · Termo Final: {liqModalPreview.successive.combinedEndDate}
                </div>
                {liqModalPreview.successive.blockedByArt60_4Reason && (
                  <div className="text-rose-200 text-[10px]">
                    {liqModalPreview.successive.blockedByArt60_4Reason}
                  </div>
                )}
              </div>
            )}

            {liqTarget.proc.revokedParoleRemainingDays !== undefined && (
              <div className="bg-rose-950/50 border border-rose-700/60 rounded-xl p-2.5 text-[11px] text-rose-200 tabular-nums">
                LC Revogada ({liqTarget.proc.revocationOrderNumber}): tempo fora não descontado · Remanescente{' '}
                <strong>{liqTarget.proc.revokedParoleRemainingDays}d</strong> · Termo {liqTarget.proc.endOfSentenceDate}
              </div>
            )}

            {canEdit && (
              <div className="bg-[#10233f] p-3 rounded-xl border border-blue-900/60 space-y-2">
                <div className="font-bold text-slate-200">Ajustar Detração / Perdão / Histórico LC (Auditável)</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="number"
                    min={0}
                    value={adjPerdao}
                    onChange={(e) => setAdjPerdao(e.target.value)}
                    placeholder="+ Dias Perdão"
                    className="bg-[#0b192c] border border-blue-800 rounded-xl px-2.5 py-1.5 text-white font-mono"
                  />
                  <input
                    type="number"
                    min={0}
                    value={adjDetDays}
                    onChange={(e) => setAdjDetDays(e.target.value)}
                    placeholder="+ Dias Detração Manual"
                    className="bg-[#0b192c] border border-blue-800 rounded-xl px-2.5 py-1.5 text-white font-mono"
                  />
                  <select
                    value={adjDetKind}
                    onChange={(e) => setAdjDetKind(e.target.value as NonNullable<DetentionInterval['kind']>)}
                    className="bg-[#0b192c] border border-blue-800 rounded-xl px-2.5 py-1.5 text-white"
                  >
                    <option value="DOMICILIARIA">Prisão Domiciliária</option>
                    <option value="DETENCAO">Detenção Prévia</option>
                    <option value="PREVENTIVA">Prisão Preventiva</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="date"
                    value={adjDetStart}
                    onChange={(e) => setAdjDetStart(e.target.value)}
                    className="bg-[#0b192c] border border-blue-800 rounded-xl px-2.5 py-1.5 text-white font-mono"
                  />
                  <input
                    type="date"
                    value={adjDetEnd}
                    onChange={(e) => setAdjDetEnd(e.target.value)}
                    className="bg-[#0b192c] border border-blue-800 rounded-xl px-2.5 py-1.5 text-white font-mono"
                  />
                </div>
                <div className="flex flex-wrap gap-3 text-[11px]">
                  <label className="flex items-center gap-1.5 text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={adjJaBeneficiou}
                      onChange={(e) => setAdjJaBeneficiou(e.target.checked)}
                    />
                    <span>Já beneficiou LC antes</span>
                  </label>
                  <label className="flex items-center gap-1.5 text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={adjReincidente}
                      onChange={(e) => setAdjReincidente(e.target.checked)}
                    />
                    <span>Reincidente (prognose auxiliar)</span>
                  </label>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={adjDispatchRef}
                    onChange={(e) => setAdjDispatchRef(e.target.value)}
                    placeholder="Ref.ª Diploma / Despacho Judicial *"
                    className="bg-[#0b192c] border border-blue-800 rounded-xl px-2.5 py-1.5 text-white font-mono"
                    required
                  />
                  <input
                    type="text"
                    value={adjMotivo}
                    onChange={(e) => setAdjMotivo(e.target.value)}
                    placeholder="Motivo fundamentado *"
                    className="bg-[#0b192c] border border-blue-800 rounded-xl px-2.5 py-1.5 text-white"
                    required
                  />
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setLiqTarget(null)}
                className="px-3 py-1.5 rounded-xl bg-slate-800 text-slate-300 cursor-pointer"
              >
                Fechar
              </button>
              {canEdit && (
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold cursor-pointer"
                >
                  Recalcular & Gravar
                </button>
              )}
            </div>
          </form>
        </div>
      )}

      {/* MODAL 4: DECISÃO JUDICIAL / RECURSO / TRÂNSITO / LC / REVOGAÇÃO */}
      {decTarget && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-3">
          <form
            onSubmit={handleSubmitDecision}
            className="bg-[#0b192c] border border-blue-800/80 rounded-2xl w-full max-w-lg p-4 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between border-b border-blue-900/60 pb-2">
              <h3 className="text-sm font-bold text-white">
                Decisão Judicial · {decTarget.proc.processNumber}
              </h3>
              <button
                type="button"
                onClick={() => setDecTarget(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <select
              value={decType}
              onChange={(e) => setDecType(e.target.value as typeof decType)}
              className="w-full bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
            >
              <option value="SENTENCA_1A">Sentença 1.ª Instância</option>
              <option value="RECURSO">Registar Recurso Pendente (RECORRENTE)</option>
              <option value="TRANSITO">Certificar Trânsito em Julgado & Guia</option>
              <option value="INDULTO_PERDAO">Indulto / Perdão de Pena</option>
              <option value="MANDADO">Mandado / Ordem Judicial</option>
              <option value="LC_CONSENTIMENTO">Consentimento Expresso do Recluso (LC)</option>
              <option value="LC_DECISAO">Decisão Judicial sobre LC (TEP)</option>
              <option value="REVOGACAO_LC">Revogação de Liberdade Condicional</option>
            </select>

            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={decRefDoc}
                onChange={(e) => setDecRefDoc(e.target.value)}
                placeholder="N.º Acórdão / Despacho / Termo *"
                className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-1.5 text-white font-mono"
                required
              />
              <input
                type="date"
                value={decDate}
                onChange={(e) => setDecDate(e.target.value)}
                className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-1.5 text-white font-mono"
              />
            </div>

            {decType === 'SENTENCA_1A' && (
              <div className="space-y-2 bg-[#10233f] p-2.5 rounded-xl border border-blue-900/60">
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    min={0}
                    value={decYears}
                    onChange={(e) => setDecYears(e.target.value)}
                    placeholder="Anos Pena"
                    className="bg-[#0b192c] border border-blue-800 rounded-xl px-2.5 py-1.5 text-white font-mono"
                  />
                  <input
                    type="number"
                    min={0}
                    max={11}
                    value={decMonths}
                    onChange={(e) => setDecMonths(e.target.value)}
                    placeholder="Meses Pena"
                    className="bg-[#0b192c] border border-blue-800 rounded-xl px-2.5 py-1.5 text-white font-mono"
                  />
                </div>
                <label className="flex items-center gap-2 text-amber-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={decPendingAppeal}
                    onChange={(e) => setDecPendingAppeal(e.target.checked)}
                    className="accent-amber-500"
                  />
                  <span>Com Recurso Pendente (mantém estatuto RECORRENTE)</span>
                </label>
              </div>
            )}

            {(decType === 'TRANSITO' || (decType === 'SENTENCA_1A' && !decPendingAppeal)) && (
              <input
                type="text"
                value={decGuiaRef}
                onChange={(e) => setDecGuiaRef(e.target.value)}
                placeholder="Referência da Guia de Execução"
                className="w-full bg-[#10233f] border border-blue-800 rounded-xl px-3 py-1.5 text-white font-mono"
              />
            )}

            {decType === 'INDULTO_PERDAO' && (
              <input
                type="number"
                min={1}
                value={decPerdaoDays}
                onChange={(e) => setDecPerdaoDays(e.target.value)}
                placeholder="Dias de Perdão / Indulto *"
                className="w-full bg-[#10233f] border border-blue-800 rounded-xl px-3 py-1.5 text-white font-mono"
                required
              />
            )}

            {decType === 'LC_CONSENTIMENTO' && (
              <label className="flex items-center gap-2 text-emerald-200 cursor-pointer bg-[#10233f] p-2.5 rounded-xl">
                <input
                  type="checkbox"
                  checked={decLcConsent}
                  onChange={(e) => setDecLcConsent(e.target.checked)}
                  className="accent-emerald-500"
                />
                <span>Recluso declara consentimento expresso para Liberdade Condicional (Art. 59.º CPA)</span>
              </label>
            )}

            {decType === 'LC_DECISAO' && (() => {
              const decRaw = decTarget.proc as ProcessWithClassificationFields;
              const decClass = classifyCrimeForParoleEligibility({
                articleNumber: decRaw.cpaArticleNumber ?? null,
                crimeText: decTarget.proc.crimeCategory || decTarget.inmate.legal?.crimeCategory,
                penalArticleText: decTarget.proc.penalCodeArticle || decTarget.inmate.legal?.penalCodeArticle,
                legacyCrimeFamily: decTarget.inmate.admission?.crimeFamily,
                penaAplicadaAnos: decTarget.proc.totalSentenceYears,
                penaAplicadaMeses: decTarget.proc.totalSentenceMonths,
                penaAplicadaDias: decTarget.proc.totalSentenceDays,
                penaEmCumuloJuridico: Boolean(
                  decRaw.penaEmCumuloJuridico || (decTarget.proc.absorbedProcessIds && decTarget.proc.absorbedProcessIds.length > 0)
                ),
                art331AtentadoVida: decRaw.art331AtentadoVida,
                art329RebeliaoArmada: decRaw.art329RebeliaoArmada,
                art330SabotagemPerigoTerritorialIndependencia:
                  decRaw.art330SabotagemPerigoTerritorialIndependencia,
                crimeContraSegurancaEstadoManual: decRaw.crimeContraSegurancaEstadoManual,
                crimeTerrorismoEspecial: decRaw.crimeTerrorismoEspecial,
                vitimaMenor14Anos: decRaw.vitimaMenor14Anos,
                crimeInadmissivelLcManual: decTarget.proc.crimeInadmissivelLc,
              });
              return (
                <div className="space-y-1.5">
                  {decClass.inadmissibleArt63 && (
                    <div className="text-[11px] text-rose-200 bg-rose-950/60 border border-rose-700/70 rounded-xl px-2.5 py-1.5">
                      Inadmissibilidade Art. 63.º CPA: {decClass.art63Basis || 'Crime vedado para Liberdade Condicional'}.
                    </div>
                  )}
                  {!decTarget.proc.consentimentoReclusoLc && decLcEstado === 'CONCEDIDA' && (
                    <div className="text-[11px] text-amber-200 bg-amber-950/60 border border-amber-700/70 rounded-xl px-2.5 py-1.5">
                      Art. 59.º, n.º 1 CPA: registe o consentimento expresso do recluso antes de homologar LC concedida.
                    </div>
                  )}
                  <select
                    value={decLcEstado}
                    onChange={(e) => setDecLcEstado(e.target.value as typeof decLcEstado)}
                    className="w-full bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
                  >
                    <option value="CONCEDIDA">Concedida pelo Tribunal (TEP)</option>
                    <option value="NEGADA">Negada pelo Tribunal</option>
                    <option value="PENDENTE">Pendente no TEP (Aguardando Concessão)</option>
                  </select>
                </div>
              );
            })()}

            {decType === 'REVOGACAO_LC' && (
              <div className="space-y-1">
                <div className="text-[10px] text-rose-300">
                  Data de saída anterior em LC (dias em liberdade não contam para a pena):
                </div>
                <input
                  type="date"
                  value={decParoleExitDate}
                  onChange={(e) => setDecParoleExitDate(e.target.value)}
                  className="w-full bg-[#10233f] border border-blue-800 rounded-xl px-3 py-1.5 text-white font-mono"
                  required
                />
              </div>
            )}

            <input
              type="text"
              value={decReason}
              onChange={(e) => setDecReason(e.target.value)}
              placeholder="Fundamentação / Síntese da Decisão *"
              className="w-full bg-[#10233f] border border-blue-800 rounded-xl px-3 py-1.5 text-white"
              required
            />

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDecTarget(null)}
                className="px-3 py-1.5 rounded-xl bg-slate-800 text-slate-300 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer"
              >
                Averbamento Imutável
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 5: COMUNICAÇÃO JUDICIAL */}
      {commModalTarget && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-3">
          <form
            onSubmit={handleSubmitCommunication}
            className="bg-[#0b192c] border border-blue-800/80 rounded-2xl w-full max-w-lg p-4 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between border-b border-blue-900/60 pb-2">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Send className="w-4 h-4 text-rose-400" />
                <span>Emitir Comunicação / Ofício Judicial</span>
              </h3>
              <button
                type="button"
                onClick={() => setCommModalTarget(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <select
              value={commDocType}
              onChange={(e) => setCommDocType(e.target.value as JudicialCommunicationType)}
              className="w-full bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
            >
              {Object.entries(COMM_TYPE_LABELS).map(([k, lbl]) => (
                <option key={k} value={k}>
                  {lbl}
                </option>
              ))}
            </select>

            <input
              type="text"
              value={commRecipient}
              onChange={(e) => setCommRecipient(e.target.value)}
              placeholder="Entidade Destinatária (Tribunal / PGR / TEP) *"
              className="w-full bg-[#10233f] border border-blue-800 rounded-xl px-3 py-1.5 text-white"
              required
            />

            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={commProtocol}
                onChange={(e) => setCommProtocol(e.target.value)}
                placeholder="N.º Protocolo (auto se vazio)"
                className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-1.5 text-white font-mono"
              />
              <input
                type="text"
                value={commProofRef}
                onChange={(e) => setCommProofRef(e.target.value)}
                placeholder="Comprovativo Recebimento (opc.)"
                className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-1.5 text-white font-mono"
              />
            </div>

            <textarea
              rows={3}
              value={commSummary}
              onChange={(e) => setCommSummary(e.target.value)}
              placeholder="Síntese / Conteúdo Oficial *"
              className="w-full bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
              required
            />

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCommModalTarget(null)}
                className="px-3 py-1.5 rounded-xl bg-slate-800 text-slate-300 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold cursor-pointer"
              >
                Registar Protocolo
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 6: CONFIRMAR RECEBIMENTO TRIBUNAL/PGR */}
      {receiptTarget && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-3">
          <form
            onSubmit={handleConfirmCommReceipt}
            className="bg-[#0b192c] border border-emerald-700/70 rounded-2xl w-full max-w-md p-4 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between border-b border-blue-900/60 pb-2">
              <h3 className="text-sm font-bold text-white">
                Confirmar Recebimento · {receiptTarget.protocolNumber}
              </h3>
              <button
                type="button"
                onClick={() => setReceiptTarget(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              value={receiptProofInput}
              onChange={(e) => setReceiptProofInput(e.target.value)}
              placeholder="N.º Guia / Protocolo Receção Tribunal ou PGR *"
              className="w-full bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white font-mono"
              required
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReceiptTarget(null)}
                className="px-3 py-1.5 rounded-xl bg-slate-800 text-slate-300 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer"
              >
                Confirmar Recebimento
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
