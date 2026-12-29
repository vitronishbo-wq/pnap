import React, { useState, useEffect, useMemo } from 'react';
import type {
  AdmissionRecord,
  AtendimentoClinico,
  EstablishmentProfile,
  HealthRecord,
  Inmate,
  InmateIncident,
  IsolationHealthTask,
  JudicialProcess,
  MatriculaEnsinoFormacao,
  MovementRecord,
  MovementType,
  ParecerReabilitacao,
  PlanoIndividualReabilitacao,
  PnapUser,
  Prescricao,
  PriorityClinicalFollowUp,
  PriorityFollowUpCategory,
  PriorityFollowUpLevel,
  PriorityFollowUpStatus,
  PrisonRegime,
  ProcessMilestoneTarget,
  ProcessoDisciplinar,
  ProcessPhaseStatus,
  RegistoTrabalhoOficina,
  TriagemEntradaSaude,
  WorkFitnessConclusion,
  WorkFitnessEvaluationRecord
} from '../types/pnap';
import { pnapStore } from '../services/pnapStore';
import {
  DISCIPLINARY_SANCTION_LABELS,
  DISCIPLINARY_SEVERITY_LABELS,
  DISCIPLINARY_STATE_LABELS
} from '../utils/disciplinaryWorkflow';
import { isPassOverdue } from '../utils/inmateSearch';
import { calculateAgeYears, resolveLocationDisplay } from '../utils/cellAllocation';
import { redactHealthSummaryForViewer } from '../utils/clinicalConfidentiality';
import { isTemporarilyAbsentInExternalConduction } from '../utils/externalConductionEngine';
import {
  evaluateFurTransition,
  getAllowedFurCapabilities,
  type FurEvent
} from '../utils/furStateMachine';
import {
  BLOCO_FAMILIA_LABELS,
  INTERNAL_MOVEMENT_LABELS,
  PRISON_REGIME_LABELS,
  PRISON_REGIME_ORDER,
  evaluateDisciplinaryIsolationSla,
  evaluateRegimeChangeEligibility,
  evaluateRegimeRegressionTrigger,
  listCompatibleDestinationCells,
  normalizePrisonRegime
} from '../utils/internalMovementEngine';
import {
  NEXT_PHASE_BY_MILESTONE,
  PREVENTIVE_PHASE_LIMITS,
  PROCESS_PHASE_LABELS,
  computePreventiveDetentionEvaluation,
  evaluateInmatePenalDeadlinesSummary,
  todayIsoDate,
  validateCumuloJuridico
} from '../utils/penalDeadlinesEngine';
import { ModalBackButton } from './shared/ModalBackButton';
import {
  ApiClientError,
  addJudicialProcessViaApi,
  advanceProcessPhaseViaApi,
  applySentenceAdjustmentViaApi,
  executeInternalMovementViaApi,
  extinguishJudicialProcessViaApi,
  fetchAdmissionsViaApi,
  fetchDisciplinaryCasesViaApi,
  fetchHealthRecordsViaApi,
  fetchHealthWorkspaceViaApi,
  fetchInmateByIdViaApi,
  fetchInmateMovementsViaApi,
  fetchInmateProcessesViaApi,
  fetchIsolationHealthTasksViaApi,
  fetchProvinceEstablishmentsViaApi,
  fetchProvinceInmatesViaApi,
  fetchRehabilitationWorkspaceViaApi,
  recordClinicalEvaluationViaApi,
  recordIsolationHealthTaskViaApi,
  recordWorkFitnessEvaluationViaApi,
  registerCumuloJuridicoViaApi,
  registerIncidentViaApi,
  registerInmateExitViaApi,
  registerMovementViaApi,
  updateRehabilitationViaApi,
  upsertPriorityFollowUpViaApi
} from '../services/apiClient';
import {
  PRIORITY_FOLLOWUP_CATEGORY_LABELS,
  PRIORITY_FOLLOWUP_LEVEL_LABELS,
  PRIORITY_FOLLOWUP_STATUS_LABELS,
  WORK_FITNESS_CONCLUSION_LABELS,
  validatePriorityFollowUpPayload,
  validateWorkFitnessPayload
} from '../utils/healthWorkflow';
import {
  MODALIDADE_ENSINO_LABELS,
  computeObservationMetrics,
  resolveTechnicalBlockRecommendation
} from '../utils/rehabilitationWorkflow';
import {
  X,
  User,
  Scale,
  HeartPulse,
  GraduationCap,
  AlertOctagon,
  FileCheck,
  MapPin,
  Download,
  BadgeCheck,
  Lock,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  Plus,
  ArrowRightLeft
} from 'lucide-react';

interface InmateDossierModalProps {
  inmate: Inmate;
  currentUser: PnapUser;
  apiActive?: boolean;
  initialTab?: 'profile' | 'legal' | 'health' | 'rehabilitation' | 'disciplinary' | 'post' | 'documents';
  onInmateUpdated?: (updated: Inmate) => void;
  onOpenDisciplinaryModule?: (caseId?: string) => void;
  onClose: () => void;
}

export const InmateDossierModal: React.FC<InmateDossierModalProps> = ({
  inmate: initialInmate,
  currentUser,
  apiActive = false,
  initialTab = 'profile',
  onInmateUpdated,
  onOpenDisciplinaryModule,
  onClose
}) => {
  const [inmate, setInmate] = useState<Inmate>(initialInmate);
  const [activeTab, setActiveTab] = useState<
    'profile' | 'legal' | 'health' | 'rehabilitation' | 'disciplinary' | 'post' | 'documents'
  >(initialTab);
  const [busy, setBusy] = useState(false);
  const [conflictRefreshNeeded, setConflictRefreshNeeded] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Dados setoriais carregados via API
  const [processes, setProcesses] = useState<JudicialProcess[]>([]);
  const [healthRecords, setHealthRecords] = useState<HealthRecord[]>([]);
  const [clinicalDenied, setClinicalDenied] = useState(false);
  const [movements, setMovements] = useState<MovementRecord[]>([]);
  const [formalDisciplinaryCases, setFormalDisciplinaryCases] = useState<ProcessoDisciplinar[]>([]);
  const [isolationHealthTasks, setIsolationHealthTasks] = useState<IsolationHealthTask[]>([]);
  const [isoAssistType, setIsoAssistType] = useState<'AVALIACAO_MEDICA' | 'MEDICACAO' | 'AMBOS'>('AMBOS');
  const [isoAssistMed, setIsoAssistMed] = useState('');
  const [isoAssistObs, setIsoAssistObs] = useState('');
  const [clinicalTriages, setClinicalTriages] = useState<TriagemEntradaSaude[]>([]);
  const [clinicalConsults, setClinicalConsults] = useState<AtendimentoClinico[]>([]);
  const [clinicalPrescriptions, setClinicalPrescriptions] = useState<Prescricao[]>([]);
  const [rehabPlans, setRehabPlans] = useState<PlanoIndividualReabilitacao[]>([]);
  const [rehabEducations, setRehabEducations] = useState<MatriculaEnsinoFormacao[]>([]);
  const [rehabWorks, setRehabWorks] = useState<RegistoTrabalhoOficina[]>([]);
  const [rehabOpinions, setRehabOpinions] = useState<ParecerReabilitacao[]>([]);
  const [furAdmissions, setFurAdmissions] = useState<AdmissionRecord[]>([]);

  // Form novo processo
  const [showAddProcess, setShowAddProcess] = useState(false);
  const [procNumber, setProcNumber] = useState('');
  const [procCourt, setProcCourt] = useState('');
  const [procCrime, setProcCrime] = useState('');
  const [procLegalStatus, setProcLegalStatus] = useState<
    'DETIDO' | 'PREVENTIVO' | 'RECORRENTE' | 'CONDENADO' | 'TRANSITO_EM_JULGADO'
  >('PREVENTIVO');
  const [procInitialDate, setProcInitialDate] = useState(todayIsoDate());
  const [procYears, setProcYears] = useState('');
  const [procMonths, setProcMonths] = useState('');
  const [procCrimeInadmissivel, setProcCrimeInadmissivel] = useState(false);
  const [procCrimeGrave, setProcCrimeGrave] = useState(false);

  // Motor de Prazos Penais: Painel de ação ativo no separador jurídico
  const [legalActionPanel, setLegalActionPanel] = useState<
    null | 'MARCO' | 'DESPACHO_EXCESSO' | 'COMPLEXIDADE' | 'AJUSTE' | 'CUMULO' | 'INSTRUIR_LC' | 'OFICIO_PRINT'
  >(null);
  const [targetProcId, setTargetProcId] = useState('');
  const [nextMilestone, setNextMilestone] = useState<ProcessMilestoneTarget>('ACUSACAO');
  const [milestoneDispatchRef, setMilestoneDispatchRef] = useState('');
  const [excessJudgeRef, setExcessJudgeRef] = useState('');
  const [oficioPreviewText, setOficioPreviewText] = useState('');

  // Especial Complexidade
  const [complexEnabled, setComplexEnabled] = useState(true);
  const [complexMaxYears, setComplexMaxYears] = useState('8');
  const [complexDispatchRef, setComplexDispatchRef] = useState('');

  // Perdão / Detração / Tipificação Art. 63 & 59.4
  const [adjPerdaoDays, setAdjPerdaoDays] = useState('');
  const [adjDetractionStart, setAdjDetractionStart] = useState('');
  const [adjDetractionEnd, setAdjDetractionEnd] = useState('');
  const [adjDetractionDays, setAdjDetractionDays] = useState('');
  const [adjInadmissivelLc, setAdjInadmissivelLc] = useState(false);
  const [adjGraveTwoThirds, setAdjGraveTwoThirds] = useState(false);
  const [adjDispatchRef, setAdjDispatchRef] = useState('');
  const [adjMotivo, setAdjMotivo] = useState('');

  // Cúmulo Jurídico (Art. 78.º CP)
  const [cumuloSelectedIds, setCumuloSelectedIds] = useState<string[]>([]);
  const [cumuloProcNumber, setCumuloProcNumber] = useState('');
  const [cumuloCourtName, setCumuloCourtName] = useState('');
  const [cumuloAcordao, setCumuloAcordao] = useState('');
  const [cumuloYears, setCumuloYears] = useState('');
  const [cumuloMonths, setCumuloMonths] = useState('');
  const [cumuloDays, setCumuloDays] = useState('');

  // Instruir LC (Liberdade Condicional)
  const [lcAlvaraNumber, setLcAlvaraNumber] = useState('');
  const [lcJudgeName, setLcJudgeName] = useState('');
  const [lcWarrantRef, setLcWarrantRef] = useState('');
  const [lcExitDate, setLcExitDate] = useState(todayIsoDate());

  // Form triagem clínica (exclusivo HEALTH_SPECIALIST)
  const [clinDiagnosis, setClinDiagnosis] = useState('');
  const [clinOutcome, setClinOutcome] = useState<HealthRecord['triageOutcome']>('APTO_COMUM');
  const [clinInfectious, setClinInfectious] = useState(false);
  const [clinSuicide, setClinSuicide] = useState(false);
  const [clinAllergies, setClinAllergies] = useState('');
  const [clinDiet, setClinDiet] = useState('');

  // Aptidão Trabalho Prisional & Acompanhamento Clínico Prioritário (exclusivo HEALTH_SPECIALIST)
  const [workFitnessRecords, setWorkFitnessRecords] = useState<WorkFitnessEvaluationRecord[]>([]);
  const [priorityFollowUps, setPriorityFollowUps] = useState<PriorityClinicalFollowUp[]>([]);
  const [wfEvalDate, setWfEvalDate] = useState(todayIsoDate());
  const [wfNextReview, setWfNextReview] = useState('');
  const [wfConclusion, setWfConclusion] = useState<WorkFitnessConclusion>('APTO');
  const [wfRestrictions, setWfRestrictions] = useState('');
  const [wfPregnancyProt, setWfPregnancyProt] = useState(false);
  const [wfJustification, setWfJustification] = useState('');
  const [pfEditingId, setPfEditingId] = useState<string | null>(null);
  const [pfCategory, setPfCategory] = useState<PriorityFollowUpCategory>('OUTRA_VULNERABILIDADE');
  const [pfPriority, setPfPriority] = useState<PriorityFollowUpLevel>('ALTA');
  const [pfNextEval, setPfNextEval] = useState('');
  const [pfStatus, setPfStatus] = useState<PriorityFollowUpStatus>('ATIVO');
  const [pfReferral, setPfReferral] = useState('');
  const [pfNotes, setPfNotes] = useState('');
  const [pfExpandedHistoryId, setPfExpandedHistoryId] = useState<string | null>(null);

  // Form reabilitação + cela + incompatibilidades + regime
  const [unitEstablishment, setUnitEstablishment] = useState<EstablishmentProfile | undefined>(
    undefined
  );
  const [unitInmates, setUnitInmates] = useState<Inmate[]>([]);
  const [rehabRisk, setRehabRisk] = useState<NonNullable<Inmate['rehabilitation']['riskLevel']>>(
    initialInmate.rehabilitation.riskLevel || 'MEDIO'
  );
  const [rehabConduct, setRehabConduct] = useState(initialInmate.rehabilitation.conductClassification);
  const [rehabJob, setRehabJob] = useState(initialInmate.rehabilitation.jobAssignment || '');
  const [rehabTargetCell, setRehabTargetCell] = useState('');
  const [rehabOverride, setRehabOverride] = useState(false);
  const [rehabOpinion, setRehabOpinion] = useState<'FAVORAVEL' | 'NEUTRO' | 'DESFAVORAVEL'>(
    initialInmate.rehabilitation.rehabOpinion || 'NEUTRO'
  );
  const [rehabOpinionNotes, setRehabOpinionNotes] = useState(
    initialInmate.rehabilitation.rehabOpinionNotes || ''
  );
  const [coarguidosIds, setCoarguidosIds] = useState<string[]>(
    initialInmate.rehabilitation.coarguidosIds || []
  );
  const [inimigosDeclaradosIds, setInimigosDeclaradosIds] = useState<string[]>(
    initialInmate.rehabilitation.inimigosDeclaradosIds || []
  );
  const [incompSearch, setIncompSearch] = useState('');
  const [youngAdultOverride, setYoungAdultOverride] = useState(
    Boolean(initialInmate.rehabilitation.youngAdultAdultCellOverride)
  );
  const [youngAdultOverrideReason, setYoungAdultOverrideReason] = useState(
    initialInmate.rehabilitation.youngAdultOverrideReason || ''
  );

  // Painel inline Alteração de Regime
  const [showRegimePanel, setShowRegimePanel] = useState(false);
  const [targetRegime, setTargetRegime] = useState<PrisonRegime>(
    normalizePrisonRegime(initialInmate.admission?.penalRegime)
  );
  const [regimeDispatchRef, setRegimeDispatchRef] = useState('');
  const [regimeReason, setRegimeReason] = useState('');

  // Form movimentação temporária
  const [movType, setMovType] = useState<
    Extract<
      MovementType,
      | 'SAIDA_DILIGENCIA'
      | 'RETORNO_DILIGENCIA'
      | 'HOSPITALIZACAO_EXTERNA'
      | 'RETORNO_HOSPITAL'
      | 'SAIDA_ATIVIDADE_PRODUTIVA'
      | 'RETORNO_ATIVIDADE_PRODUTIVA'
    >
  >('SAIDA_DILIGENCIA');
  const [movDoc, setMovDoc] = useState('');
  const [movEscort, setMovEscort] = useState('');

  // Form incidente disciplinar
  const [incType, setIncType] = useState<InmateIncident['type']>('DESOBEDIENCIA');
  const [incSeverity, setIncSeverity] = useState<InmateIncident['severity']>('MEDIA');
  const [incDesc, setIncDesc] = useState('');
  const [incActions, setIncActions] = useState('');
  const [incSanction, setIncSanction] = useState('');
  const [incBlockVisitsUntil, setIncBlockVisitsUntil] = useState('');

  useEffect(() => {
    setInmate(initialInmate);
    setRehabRisk(initialInmate.rehabilitation.riskLevel || 'MEDIO');
    setRehabConduct(initialInmate.rehabilitation.conductClassification);
    setRehabJob(initialInmate.rehabilitation.jobAssignment || '');
    setRehabOpinion(initialInmate.rehabilitation.rehabOpinion || 'NEUTRO');
    setRehabOpinionNotes(initialInmate.rehabilitation.rehabOpinionNotes || '');
    setCoarguidosIds(initialInmate.rehabilitation.coarguidosIds || []);
    setInimigosDeclaradosIds(initialInmate.rehabilitation.inimigosDeclaradosIds || []);
    setYoungAdultOverride(Boolean(initialInmate.rehabilitation.youngAdultAdultCellOverride));
    setYoungAdultOverrideReason(initialInmate.rehabilitation.youngAdultOverrideReason || '');
    setTargetRegime(normalizePrisonRegime(initialInmate.admission?.penalRegime));
  }, [initialInmate]);

  const role = currentUser.assignments.role;
  const isHealthSpecialist = role === 'HEALTH_SPECIALIST';
  const canPenalControl = [
    'CENTRAL_ADMIN',
    'PROVINCIAL_COMMAND',
    'ESTABLISHMENT_DIRECTOR',
    'PENAL_CONTROL',
    'OPERATIONAL_OFFICER'
  ].includes(role);
  const canRehab = [
    'CENTRAL_ADMIN',
    'PROVINCIAL_COMMAND',
    'ESTABLISHMENT_DIRECTOR',
    'REHABILITATION'
  ].includes(role);
  const canMovePhysical = [
    'CENTRAL_ADMIN',
    'PROVINCIAL_COMMAND',
    'ESTABLISHMENT_DIRECTOR',
    'PENAL_CONTROL',
    'GATE_SECURITY',
    'OPERATIONAL_OFFICER'
  ].includes(role);
  const canOverrideSecurity = [
    'CENTRAL_ADMIN',
    'PROVINCIAL_COMMAND',
    'ESTABLISHMENT_DIRECTOR'
  ].includes(role);

  const furCapabilities = useMemo(() => getAllowedFurCapabilities(inmate), [inmate]);
  const movTransitionEval = useMemo(() => {
    if (furCapabilities.isTerminalDeceased) {
      return evaluateFurTransition('FALECIDO', 'INICIAR_CONDUCAO');
    }
    if (
      movType === 'HOSPITALIZACAO_EXTERNA' &&
      furCapabilities.custodyState === 'EM_DILIGENCIA_EXTERNA'
    ) {
      return {
        allowed: true,
        fromStatus: furCapabilities.furStatus,
        toStatus: 'EM_CONDUCAO_EXTERNA' as const,
        event: 'INICIAR_CONDUCAO' as const
      };
    }
    const ev: FurEvent = movType.startsWith('RETORNO_') ? 'RETORNAR_CONDUCAO' : 'INICIAR_CONDUCAO';
    return evaluateFurTransition(furCapabilities.custodyState, ev);
  }, [furCapabilities, movType]);

  const syncUpdatedInmate = (updated: Inmate) => {
    setInmate(updated);
    pnapStore.upsertLiveInmate(updated);
    if (onInmateUpdated) onInmateUpdated(updated);
  };

  const handleReloadInmate = async () => {
    if (!apiActive) return;
    setBusy(true);
    try {
      const res = await fetchInmateByIdViaApi(inmate.inmateId);
      syncUpdatedInmate(res.inmate);
      setConflictRefreshNeeded(false);
      setFeedback({ type: 'ok', text: 'Ficha Única recarregada com a última versão do servidor.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao recarregar FUR.' });
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab, initialInmate.inmateId]);

  useEffect(() => {
    const loadOfflineUnitContext = () => {
      const est = pnapStore
        .getEstablishments(inmate.provinceId)
        .find((e) => e.establishmentId === inmate.establishmentId);
      setUnitEstablishment(est);
      setUnitInmates(
        pnapStore
          .getInmates()
          .filter(
            (item) =>
              item.provinceId === inmate.provinceId &&
              item.establishmentId === inmate.establishmentId
          )
      );
    };

    if (!apiActive) {
      if (activeTab === 'legal' && !isHealthSpecialist) {
        setProcesses(pnapStore.getProcessesForInmateOffline(inmate.inmateId));
      } else if (activeTab === 'health' && isHealthSpecialist) {
        setIsolationHealthTasks(
          pnapStore.getIsolationHealthTasks(currentUser, inmate.inmateId)
        );
        setClinicalTriages(pnapStore.getHealthTriages(currentUser, undefined, inmate.inmateId));
        setClinicalConsults(
          pnapStore.getHealthConsultations(currentUser, undefined, inmate.inmateId)
        );
        setClinicalPrescriptions(
          pnapStore.getHealthPrescriptions(currentUser, undefined, inmate.inmateId)
        );
        setWorkFitnessRecords(
          pnapStore.getWorkFitnessEvaluations(currentUser, undefined, inmate.inmateId)
        );
        setPriorityFollowUps(
          pnapStore.getPriorityFollowUps(currentUser, undefined, inmate.inmateId)
        );
      } else if (activeTab === 'health' && !isHealthSpecialist) {
        setWorkFitnessRecords([]);
        setPriorityFollowUps([]);
      } else if (activeTab === 'rehabilitation' && !isHealthSpecialist) {
        setMovements(pnapStore.getMovementsForInmate(inmate.inmateId));
        const r = pnapStore.getRehabRecordsForFur(inmate.inmateId);
        setRehabPlans(r.plans);
        setRehabEducations(r.educations);
        setRehabWorks(r.works);
        setRehabOpinions(r.opinions);
        setFurAdmissions(
          pnapStore
            .getAdmissions()
            .filter((a) => a.inmateId === inmate.inmateId)
            .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
        );
        loadOfflineUnitContext();
      } else if (activeTab === 'disciplinary') {
        loadOfflineUnitContext();
        setFormalDisciplinaryCases(
          pnapStore.getDisciplinaryCases(currentUser, undefined, inmate.inmateId)
        );
      }
      return;
    }

    let cancelled = false;

    if (activeTab === 'legal' && !isHealthSpecialist) {
      fetchInmateProcessesViaApi(inmate.inmateId)
        .then((res) => {
          if (!cancelled) setProcesses(res.processes);
        })
        .catch(() => {
          if (!cancelled) {
            setProcesses(pnapStore.getProcessesForInmateOffline(inmate.inmateId));
          }
        });
    } else if (activeTab === 'health') {
      if (!isHealthSpecialist) {
        setClinicalDenied(true);
        setHealthRecords([]);
        setIsolationHealthTasks([]);
        setClinicalTriages([]);
        setClinicalConsults([]);
        setClinicalPrescriptions([]);
        setWorkFitnessRecords([]);
        setPriorityFollowUps([]);
      } else {
        fetchHealthRecordsViaApi(inmate.inmateId)
          .then((res) => {
            if (cancelled) return;
            setClinicalDenied(false);
            setHealthRecords(res.records);
            const wfList = res.workFitnessRecords || [];
            const pfList = res.priorityFollowUps || [];
            wfList.forEach((ev) => pnapStore.upsertLiveWorkFitnessEvaluation(ev));
            pfList.forEach((pf) => pnapStore.upsertLivePriorityFollowUp(pf));
            setWorkFitnessRecords(
              wfList.length > 0
                ? wfList
                : pnapStore.getWorkFitnessEvaluations(currentUser, undefined, inmate.inmateId)
            );
            setPriorityFollowUps(
              pfList.length > 0
                ? pfList
                : pnapStore.getPriorityFollowUps(currentUser, undefined, inmate.inmateId)
            );
          })
          .catch((err) => {
            if (cancelled) return;
            if (err instanceof ApiClientError && err.status === 403) {
              setClinicalDenied(true);
            } else {
              setWorkFitnessRecords(
                pnapStore.getWorkFitnessEvaluations(currentUser, undefined, inmate.inmateId)
              );
              setPriorityFollowUps(
                pnapStore.getPriorityFollowUps(currentUser, undefined, inmate.inmateId)
              );
            }
          });
        fetchHealthWorkspaceViaApi(inmate.provinceId)
          .then((res) => {
            if (cancelled) return;
            pnapStore.syncLiveHealthWorkspace(res);
            setClinicalTriages(res.triagens72h.filter((t) => t.furId === inmate.inmateId));
            setClinicalConsults(res.atendimentos.filter((a) => a.furId === inmate.inmateId));
            setClinicalPrescriptions(res.prescricoes.filter((p) => p.furId === inmate.inmateId));
          })
          .catch(() => {
            if (cancelled) return;
            setClinicalTriages(pnapStore.getHealthTriages(currentUser, undefined, inmate.inmateId));
            setClinicalConsults(
              pnapStore.getHealthConsultations(currentUser, undefined, inmate.inmateId)
            );
            setClinicalPrescriptions(
              pnapStore.getHealthPrescriptions(currentUser, undefined, inmate.inmateId)
            );
          });
        fetchIsolationHealthTasksViaApi({ furId: inmate.inmateId })
          .then((res) => {
            if (!cancelled) setIsolationHealthTasks(res.tasks || []);
          })
          .catch(() => {
            if (!cancelled) {
              setIsolationHealthTasks(
                pnapStore.getIsolationHealthTasks(currentUser, inmate.inmateId)
              );
            }
          });
      }
    } else if (activeTab === 'rehabilitation' && !isHealthSpecialist) {
      fetchInmateMovementsViaApi(inmate.inmateId)
        .then((res) => {
          if (!cancelled) setMovements(res.movements);
        })
        .catch(() => {
          if (!cancelled) setMovements(pnapStore.getMovementsForInmate(inmate.inmateId));
        });
      fetchRehabilitationWorkspaceViaApi(inmate.provinceId)
        .then((res) => {
          if (cancelled) return;
          pnapStore.syncLiveRehabWorkspace(res);
          const r = pnapStore.getRehabRecordsForFur(inmate.inmateId);
          setRehabPlans(r.plans);
          setRehabEducations(r.educations);
          setRehabWorks(r.works);
          setRehabOpinions(r.opinions);
        })
        .catch(() => {
          if (cancelled) return;
          const r = pnapStore.getRehabRecordsForFur(inmate.inmateId);
          setRehabPlans(r.plans);
          setRehabEducations(r.educations);
          setRehabWorks(r.works);
          setRehabOpinions(r.opinions);
        });
      fetchAdmissionsViaApi()
        .then((res) => {
          if (cancelled) return;
          pnapStore.syncLiveAdmissions(res.admissions);
          setFurAdmissions(
            res.admissions
              .filter((a) => a.inmateId === inmate.inmateId)
              .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
          );
        })
        .catch(() => {
          if (cancelled) return;
          setFurAdmissions(
            pnapStore
              .getAdmissions()
              .filter((a) => a.inmateId === inmate.inmateId)
              .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
          );
        });
      Promise.all([
        fetchProvinceEstablishmentsViaApi(inmate.provinceId),
        fetchProvinceInmatesViaApi(inmate.provinceId)
      ])
        .then(([estRes, inmRes]) => {
          if (cancelled) return;
          const foundEst = estRes.establishments.find(
            (e) => e.establishmentId === inmate.establishmentId
          );
          setUnitEstablishment(foundEst);
          setUnitInmates(
            inmRes.inmates.filter((item) => item.establishmentId === inmate.establishmentId)
          );
        })
        .catch(() => {
          if (!cancelled) loadOfflineUnitContext();
        });
    } else if (activeTab === 'disciplinary' && !isHealthSpecialist) {
      fetchDisciplinaryCasesViaApi({ furId: inmate.inmateId })
        .then((res) => {
          if (!cancelled) setFormalDisciplinaryCases(res.cases || []);
        })
        .catch(() => {
          if (!cancelled) {
            setFormalDisciplinaryCases(
              pnapStore.getDisciplinaryCases(currentUser, undefined, inmate.inmateId)
            );
          }
        });
    }

    return () => {
      cancelled = true;
    };
  }, [activeTab, apiActive, inmate.inmateId, inmate.provinceId, inmate.establishmentId, isHealthSpecialist, currentUser]);

  const handleError = (err: unknown, fallback: string) => {
    if (err instanceof ApiClientError && err.code === 'VERSION_CONFLICT') {
      setConflictRefreshNeeded(true);
    }
    setFeedback({ type: 'err', text: err instanceof Error ? err.message : fallback });
  };

  const handleAddProcess = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!procNumber.trim() || !procCourt.trim() || !procCrime.trim()) return;
    const payload = {
      processNumber: procNumber.trim(),
      courtName: procCourt.trim(),
      crimeCategory: procCrime.trim(),
      legalStatus: procLegalStatus,
      initialDetentionDate: procInitialDate || todayIsoDate(),
      startDate: procInitialDate || todayIsoDate(),
      ...(procLegalStatus === 'CONDENADO'
        ? {
            totalSentenceYears: Math.max(0, parseInt(procYears || '0', 10) || 0),
            totalSentenceMonths: Math.max(0, parseInt(procMonths || '0', 10) || 0),
            crimeInadmissivelLc: procCrimeInadmissivel,
            crimeGraveTwoThirds: procCrimeGrave
          }
        : {}),
      expectedVersion: inmate.version
    };
    if (!apiActive) {
      const res = pnapStore.addJudicialProcessOffline(currentUser, inmate.inmateId, payload);
      if (!res.success || !res.inmate || !res.process) {
        setFeedback({ type: 'err', text: res.message });
        return;
      }
      syncUpdatedInmate(res.inmate);
      setProcesses(pnapStore.getProcessesForInmateOffline(inmate.inmateId));
      setProcNumber('');
      setProcCourt('');
      setProcCrime('');
      setShowAddProcess(false);
      setFeedback({ type: 'ok', text: res.message });
      return;
    }
    setBusy(true);
    setConflictRefreshNeeded(false);
    try {
      const res = await addJudicialProcessViaApi(inmate.inmateId, payload);
      syncUpdatedInmate(res.inmate);
      setProcesses((prev) => [res.process, ...prev]);
      setProcNumber('');
      setProcCourt('');
      setProcCrime('');
      setShowAddProcess(false);
      setFeedback({ type: 'ok', text: `Processo ${res.process.processNumber} vinculado à FUR.` });
    } catch (err) {
      handleError(err, 'Erro ao vincular processo judicial.');
    } finally {
      setBusy(false);
    }
  };

  const handleExtinguishProcess = async (processId: string) => {
    if (!apiActive) {
      const res = pnapStore.extinguishJudicialProcessOffline(currentUser, inmate.inmateId, processId, {
        extintionReason: 'Extinção por decisão judicial / cumprimento'
      });
      if (!res.success || !res.inmate) {
        setFeedback({ type: 'err', text: res.message });
        return;
      }
      syncUpdatedInmate(res.inmate);
      setProcesses(pnapStore.getProcessesForInmateOffline(inmate.inmateId));
      setFeedback({ type: 'ok', text: res.message });
      return;
    }
    setBusy(true);
    setConflictRefreshNeeded(false);
    try {
      const res = await extinguishJudicialProcessViaApi(inmate.inmateId, processId, {
        extintionReason: 'Extinção por decisão judicial / cumprimento',
        expectedVersion: inmate.version
      });
      syncUpdatedInmate(res.inmate);
      setProcesses((prev) => prev.map((p) => (p.processId === processId ? res.process : p)));
      setFeedback({ type: 'ok', text: `Processo ${res.process.processNumber} extinto.` });
    } catch (err) {
      handleError(err, 'Erro ao extinguir processo.');
    } finally {
      setBusy(false);
    }
  };

  const penalSummary = useMemo(
    () => evaluateInmatePenalDeadlinesSummary(inmate, processes),
    [inmate, processes]
  );

  const activePreventiveProcs = useMemo(
    () =>
      processes.filter(
        (p) =>
          p.isActive &&
          p.legalStatus !== 'EXTINTO' &&
          p.processPhaseStatus !== 'ABSORVIDO_CUMULO' &&
          (p.legalStatus === 'PREVENTIVO' || p.legalStatus === 'RECORRENTE')
      ),
    [processes]
  );

  const activeCondemnedProcs = useMemo(
    () =>
      processes.filter(
        (p) =>
          p.isActive &&
          p.legalStatus !== 'EXTINTO' &&
          p.processPhaseStatus !== 'ABSORVIDO_CUMULO' &&
          (p.legalStatus === 'CONDENADO' || p.legalStatus === 'TRANSITO_EM_JULGADO')
      ),
    [processes]
  );

  const activeAnyProcs = useMemo(
    () =>
      processes.filter(
        (p) => p.isActive && p.legalStatus !== 'EXTINTO' && p.processPhaseStatus !== 'ABSORVIDO_CUMULO'
      ),
    [processes]
  );

  const cumuloValidationPreview = useMemo(() => {
    if (legalActionPanel !== 'CUMULO') return null;
    return validateCumuloJuridico(processes, cumuloSelectedIds, {
      penaAnos: Math.max(0, parseInt(cumuloYears || '0', 10) || 0),
      penaMeses: Math.max(0, parseInt(cumuloMonths || '0', 10) || 0),
      penaDias: Math.max(0, parseInt(cumuloDays || '0', 10) || 0)
    });
  }, [legalActionPanel, processes, cumuloSelectedIds, cumuloYears, cumuloMonths, cumuloDays]);

  const executePhaseUpdate = async (
    processId: string,
    payload: {
      targetMilestone?: ProcessMilestoneTarget;
      maintenanceDispatchRef?: string;
      excessJudgeDecisionRef?: string;
      excessOficioRef?: string;
      especialComplexidade?: boolean;
      maxAbstractPenaltyYears?: number;
      complexityDispatchRef?: string;
    }
  ) => {
    if (!apiActive) {
      const res = pnapStore.advanceProcessPhaseOffline(currentUser, inmate.inmateId, processId, payload);
      if (!res.success || !res.inmate) {
        setFeedback({ type: 'err', text: res.message });
        return false;
      }
      syncUpdatedInmate(res.inmate);
      setProcesses(pnapStore.getProcessesForInmateOffline(inmate.inmateId));
      setFeedback({ type: 'ok', text: res.message });
      return true;
    }
    setBusy(true);
    setConflictRefreshNeeded(false);
    try {
      const res = await advanceProcessPhaseViaApi(inmate.inmateId, processId, {
        ...payload,
        expectedVersion: inmate.version
      });
      syncUpdatedInmate(res.inmate);
      setProcesses((prev) => prev.map((p) => (p.processId === processId ? res.process : p)));
      setFeedback({ type: 'ok', text: res.message });
      return true;
    } catch (err) {
      handleError(err, 'Erro ao atualizar processo preventivo.');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    const pid = targetProcId || activePreventiveProcs[0]?.processId;
    if (!pid) return;
    const ok = await executePhaseUpdate(pid, {
      targetMilestone: nextMilestone,
      maintenanceDispatchRef: milestoneDispatchRef.trim()
    });
    if (ok) {
      setMilestoneDispatchRef('');
      setLegalActionPanel(null);
    }
  };

  const handleSubmitExcessJudgeDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    const pid = targetProcId || activePreventiveProcs[0]?.processId;
    if (!pid || !excessJudgeRef.trim()) return;
    const ok = await executePhaseUpdate(pid, {
      excessJudgeDecisionRef: excessJudgeRef.trim()
    });
    if (ok) {
      setExcessJudgeRef('');
      setLegalActionPanel(null);
    }
  };

  const handleOpenAndRecordExcessOficio = async () => {
    const targetProc = activePreventiveProcs[0];
    if (!targetProc) return;
    const ev = computePreventiveDetentionEvaluation(targetProc, inmate);
    const ref = `OFC-PP-${inmate.provinceId.slice(0, 3).toUpperCase()}-${Date.now().toString().slice(-5)}`;
    const spec = ev ? PREVENTIVE_PHASE_LIMITS[ev.phaseStatus as keyof typeof PREVENTIVE_PHASE_LIMITS] : null;
    const text = [
      `REPÚBLICA DE ANGOLA · SERVIÇO PENITENCIÁRIO (${inmate.provinceId.toUpperCase()})`,
      `OFÍCIO DE REEXAME / EXCEÇÃO DE PRISÃO PREVENTIVA (Art. 283.º CPPA)`,
      `Ref.ª: ${ref} · Data: ${todayIsoDate()}`,
      `Exmo. Sr. Juiz de Direito / Procurador da República (${targetProc.courtName})`,
      `Recluso: ${inmate.profile.fullName} · Matrícula FUR: ${inmate.profile.matricula}`,
      `Processo: ${targetProc.processNumber} · Fase: ${spec?.label || ev?.phaseStatus || 'Preventivo'}`,
      `Início Privação Liberdade: ${ev?.initialDetentionDate || inmate.admission.admissionDate} · Limite Legal: ${ev?.mesesLimite || 4}m`,
      `Vencimento Legal PP: ${ev?.dataVencimentoPp || '—'} · Situação: ${ev?.alertLevel || 'ALERTA'} (${ev ? ev.daysRemaining : 0}d)`,
      `Solicita-se pronunciamento urgente sobre manutenção ou substituição da medida de coação.`
    ].join('\n');
    setOficioPreviewText(text);
    setLegalActionPanel('OFICIO_PRINT');
    await executePhaseUpdate(targetProc.processId, { excessOficioRef: ref });
  };

  const handleSubmitComplexidade = async (e: React.FormEvent) => {
    e.preventDefault();
    const pid = targetProcId || activePreventiveProcs[0]?.processId;
    if (!pid) return;
    const ok = await executePhaseUpdate(pid, {
      especialComplexidade: complexEnabled,
      maxAbstractPenaltyYears: Number(complexMaxYears) || 0,
      complexityDispatchRef: complexDispatchRef.trim()
    });
    if (ok) {
      setComplexDispatchRef('');
      setLegalActionPanel(null);
    }
  };

  const handleSubmitSentenceAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    const pid = targetProcId || activeAnyProcs[0]?.processId;
    if (!pid || !adjDispatchRef.trim() || !adjMotivo.trim()) {
      setFeedback({
        type: 'err',
        text: 'Informe a referência do despacho/diploma e o motivo fundamentado da alteração.'
      });
      return;
    }
    const payload = {
      addPerdaoDays: Math.max(0, parseInt(adjPerdaoDays || '0', 10) || 0),
      addDetractionDays: Math.max(0, parseInt(adjDetractionDays || '0', 10) || 0),
      ...(adjDetractionStart && adjDetractionEnd
        ? {
            detractionInterval: {
              startDate: adjDetractionStart,
              endDate: adjDetractionEnd,
              kind: 'PREVENTIVA' as const
            }
          }
        : {}),
      crimeInadmissivelLc: adjInadmissivelLc,
      crimeGraveTwoThirds: adjGraveTwoThirds,
      dispatchRef: adjDispatchRef.trim(),
      motivoAlteracao: adjMotivo.trim()
    };
    if (!apiActive) {
      const res = pnapStore.applySentenceAdjustmentOffline(currentUser, inmate.inmateId, pid, payload);
      if (!res.success || !res.inmate) {
        setFeedback({ type: 'err', text: res.message });
        return;
      }
      syncUpdatedInmate(res.inmate);
      setProcesses(pnapStore.getProcessesForInmateOffline(inmate.inmateId));
      setFeedback({ type: 'ok', text: res.message });
      setAdjPerdaoDays('');
      setAdjDetractionDays('');
      setAdjDetractionStart('');
      setAdjDetractionEnd('');
      setAdjDispatchRef('');
      setAdjMotivo('');
      setLegalActionPanel(null);
      return;
    }
    setBusy(true);
    setConflictRefreshNeeded(false);
    try {
      const res = await applySentenceAdjustmentViaApi(inmate.inmateId, pid, {
        ...payload,
        expectedVersion: inmate.version
      });
      syncUpdatedInmate(res.inmate);
      setProcesses((prev) => prev.map((p) => (p.processId === pid ? res.process : p)));
      setFeedback({ type: 'ok', text: res.message });
      setAdjPerdaoDays('');
      setAdjDetractionDays('');
      setAdjDetractionStart('');
      setAdjDetractionEnd('');
      setAdjDispatchRef('');
      setAdjMotivo('');
      setLegalActionPanel(null);
    } catch (err) {
      handleError(err, 'Erro ao ajustar liquidação da pena.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitCumulo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cumuloProcNumber.trim() || !cumuloCourtName.trim() || !cumuloAcordao.trim()) return;
    const payload = {
      selectedProcessIds: cumuloSelectedIds,
      newProcessNumber: cumuloProcNumber.trim(),
      courtName: cumuloCourtName.trim(),
      acordaoNumber: cumuloAcordao.trim(),
      penaUnicaAnos: Math.max(0, parseInt(cumuloYears || '0', 10) || 0),
      penaUnicaMeses: Math.max(0, parseInt(cumuloMonths || '0', 10) || 0),
      penaUnicaDias: Math.max(0, parseInt(cumuloDays || '0', 10) || 0)
    };
    if (!apiActive) {
      const res = pnapStore.registerCumuloJuridicoOffline(currentUser, inmate.inmateId, payload);
      if (!res.success || !res.inmate) {
        setFeedback({ type: 'err', text: res.message });
        return;
      }
      syncUpdatedInmate(res.inmate);
      setProcesses(pnapStore.getProcessesForInmateOffline(inmate.inmateId));
      setFeedback({ type: 'ok', text: res.message });
      setCumuloProcNumber('');
      setCumuloAcordao('');
      setLegalActionPanel(null);
      return;
    }
    setBusy(true);
    setConflictRefreshNeeded(false);
    try {
      const res = await registerCumuloJuridicoViaApi(inmate.inmateId, {
        ...payload,
        expectedVersion: inmate.version
      });
      syncUpdatedInmate(res.inmate);
      const refreshed = await fetchInmateProcessesViaApi(inmate.inmateId);
      setProcesses(refreshed.processes);
      setFeedback({ type: 'ok', text: res.message });
      setCumuloProcNumber('');
      setCumuloAcordao('');
      setLegalActionPanel(null);
    } catch (err) {
      handleError(err, 'Erro ao registar cúmulo jurídico.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitInstructLc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!penalSummary.canInstructLc || !lcAlvaraNumber.trim() || !lcJudgeName.trim()) return;
    const leadCond = activeCondemnedProcs[0];
    const isDirector = ['CENTRAL_ADMIN', 'PROVINCIAL_COMMAND', 'ESTABLISHMENT_DIRECTOR'].includes(role);
    const exitPayload = {
      modality: 'LIBERDADE_CONDICIONAL' as const,
      documentNumber: lcAlvaraNumber.trim(),
      authorityOrDetail: lcJudgeName.trim(),
      exitDate: lcExitDate || todayIsoDate(),
      extinguishProcessId: leadCond?.processId,
      instructOnly: !isDirector,
      exitChecklist: {
        warrantSignedAndStamped: true,
        warrantAttachmentRef: lcWarrantRef.trim() || lcAlvaraNumber.trim(),
        portariaBiometricVerified: true,
        propertyReturnSigned: true,
        peculioClosedAndDelivered: true,
        stateUniformReturned: true
      },
      expectedVersion: inmate.version
    };
    if (!apiActive) {
      const res = pnapStore.registerInmateExit(currentUser, { inmateId: inmate.inmateId, ...exitPayload });
      if (!res.success) {
        setFeedback({ type: 'err', text: res.message });
        return;
      }
      if (res.inmate) syncUpdatedInmate(res.inmate);
      setProcesses(pnapStore.getProcessesForInmateOffline(inmate.inmateId));
      setFeedback({ type: 'ok', text: res.message });
      setLcAlvaraNumber('');
      setLcJudgeName('');
      setLcWarrantRef('');
      setLegalActionPanel(null);
      return;
    }
    setBusy(true);
    setConflictRefreshNeeded(false);
    try {
      const res = await registerInmateExitViaApi(inmate.inmateId, exitPayload);
      syncUpdatedInmate(res.inmate);
      const refreshed = await fetchInmateProcessesViaApi(inmate.inmateId);
      setProcesses(refreshed.processes);
      setFeedback({ type: 'ok', text: res.message });
      setLcAlvaraNumber('');
      setLcJudgeName('');
      setLcWarrantRef('');
      setLegalActionPanel(null);
    } catch (err) {
      handleError(err, 'Erro ao instruir Liberdade Condicional.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveClinical = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!apiActive || !clinDiagnosis.trim()) return;
    setBusy(true);
    setConflictRefreshNeeded(false);
    try {
      const res = await recordClinicalEvaluationViaApi(inmate.inmateId, {
        clinicalDiagnosis: clinDiagnosis.trim(),
        triageOutcome: clinOutcome,
        infectiousRisk: clinInfectious,
        suicideRisk: clinSuicide,
        allergyFlags: clinAllergies.split(',').map((s) => s.trim()).filter(Boolean),
        dietFlags: clinDiet.split(',').map((s) => s.trim()).filter(Boolean),
        expectedVersion: inmate.version
      });
      setHealthRecords((prev) => [res.record, ...prev]);
      syncUpdatedInmate({
        ...inmate,
        healthAlerts: res.healthAlerts,
        version: res.version
      });
      setClinDiagnosis('');
      setFeedback({ type: 'ok', text: 'Triagem clínica registada em subcoleção isolada.' });
    } catch (err) {
      handleError(err, 'Erro ao registar avaliação clínica.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveWorkFitness = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isHealthSpecialist) return;
    const validation = validateWorkFitnessPayload({
      evaluatedAt: wfEvalDate,
      nextReviewAt: wfNextReview,
      conclusion: wfConclusion,
      functionalRestrictions: wfRestrictions,
      pregnancyPuerperiumProtection: wfPregnancyProt,
      inmateGender: inmate.profile.gender
    });
    if (!validation.valid) {
      setFeedback({ type: 'err', text: validation.message || 'Avaliação laboral inválida.' });
      return;
    }
    const payload = {
      evaluatedAt: wfEvalDate.trim().slice(0, 10),
      nextReviewAt: wfNextReview.trim().slice(0, 10),
      conclusion: wfConclusion,
      functionalRestrictions: wfRestrictions.trim() || undefined,
      pregnancyPuerperiumProtection: wfPregnancyProt || undefined,
      clinicalJustification: wfJustification.trim() || undefined,
      expectedVersion: inmate.version,
      operationId: `wf-${Date.now()}`
    };

    if (!apiActive) {
      const res = pnapStore.recordWorkFitnessEvaluationOffline(currentUser, inmate.inmateId, payload);
      setFeedback({ type: res.success ? 'ok' : 'err', text: res.message });
      if (res.success && res.evaluation && res.inmate) {
        setWorkFitnessRecords((prev) => [res.evaluation!, ...prev]);
        if (res.healthRecord) setHealthRecords((prev) => [res.healthRecord!, ...prev]);
        syncUpdatedInmate(res.inmate);
        setWfRestrictions('');
        setWfJustification('');
      }
      return;
    }

    setBusy(true);
    setConflictRefreshNeeded(false);
    try {
      const res = await recordWorkFitnessEvaluationViaApi(inmate.inmateId, payload);
      pnapStore.upsertLiveWorkFitnessEvaluation(res.evaluation, res.healthRecord);
      setWorkFitnessRecords((prev) => [
        res.evaluation,
        ...prev.filter((item) => item.id !== res.evaluation.id)
      ]);
      setHealthRecords((prev) => [
        res.healthRecord,
        ...prev.filter((item) => item.recordId !== res.healthRecord.recordId)
      ]);
      syncUpdatedInmate(res.inmate);
      setWfRestrictions('');
      setWfJustification('');
      setFeedback({
        type: 'ok',
        text: 'Aptidão laboral registada em sigilo clínico com projeção sanitizada na FUR.'
      });
    } catch (err) {
      handleError(err, 'Erro ao registar aptidão física e mental para trabalho prisional.');
    } finally {
      setBusy(false);
    }
  };

  const handleSavePriorityFollowUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isHealthSpecialist) return;
    const validation = validatePriorityFollowUpPayload({
      category: pfCategory,
      priority: pfPriority,
      nextEvaluationAt: pfNextEval,
      status: pfStatus,
      inmateGender: inmate.profile.gender
    });
    if (!validation.valid) {
      setFeedback({ type: 'err', text: validation.message || 'Dados de acompanhamento inválidos.' });
      return;
    }
    const existing = pfEditingId
      ? priorityFollowUps.find((item) => item.id === pfEditingId)
      : undefined;
    const payload = {
      ...(pfEditingId ? { followUpId: pfEditingId } : {}),
      category: pfCategory,
      priority: pfPriority,
      nextEvaluationAt: pfNextEval.trim().slice(0, 10),
      referral: pfReferral.trim() || undefined,
      status: pfStatus,
      clinicalNotes: pfNotes.trim() || undefined,
      ...(existing ? { expectedVersion: existing.version } : {}),
      operationId: `pf-${Date.now()}`
    };

    if (!apiActive) {
      const res = pnapStore.upsertPriorityFollowUpOffline(currentUser, inmate.inmateId, payload);
      setFeedback({ type: res.success ? 'ok' : 'err', text: res.message });
      if (res.success && res.followUp) {
        setPriorityFollowUps((prev) => [
          res.followUp!,
          ...prev.filter((item) => item.id !== res.followUp!.id)
        ]);
        if (res.healthRecord) {
          setHealthRecords((prev) => [
            res.healthRecord!,
            ...prev.filter((item) => item.recordId !== res.healthRecord!.recordId)
          ]);
        }
        setPfEditingId(null);
        setPfReferral('');
        setPfNotes('');
      }
      return;
    }

    setBusy(true);
    setConflictRefreshNeeded(false);
    try {
      const res = await upsertPriorityFollowUpViaApi(inmate.inmateId, payload);
      pnapStore.upsertLivePriorityFollowUp(res.followUp, res.healthRecord);
      setPriorityFollowUps((prev) => [
        res.followUp,
        ...prev.filter((item) => item.id !== res.followUp.id)
      ]);
      setHealthRecords((prev) => [
        res.healthRecord,
        ...prev.filter((item) => item.recordId !== res.healthRecord.recordId)
      ]);
      setPfEditingId(null);
      setPfReferral('');
      setPfNotes('');
      setFeedback({
        type: 'ok',
        text: 'Acompanhamento clínico prioritário registado em sigilo estrito.'
      });
    } catch (err) {
      handleError(err, 'Erro ao registar acompanhamento clínico prioritário.');
    } finally {
      setBusy(false);
    }
  };

  const currentRegime = normalizePrisonRegime(inmate.admission?.penalRegime);
  const regressionTrigger = useMemo(() => evaluateRegimeRegressionTrigger(inmate), [inmate]);
  const isolationSla = useMemo(
    () => evaluateDisciplinaryIsolationSla(inmate.disciplinary?.disciplinaryIsolation),
    [inmate.disciplinary?.disciplinaryIsolation]
  );
  const inmateAgeYears = useMemo(
    () => calculateAgeYears(inmate.profile.dateOfBirth),
    [inmate.profile.dateOfBirth]
  );
  const isYoungAdult16To20 =
    inmateAgeYears !== null && inmateAgeYears >= 16 && inmateAgeYears < 21;

  const previewInmateForCellFilter = useMemo<Inmate>(
    () => ({
      ...inmate,
      rehabilitation: {
        ...inmate.rehabilitation,
        coarguidosIds,
        inimigosDeclaradosIds,
        youngAdultAdultCellOverride: youngAdultOverride,
        youngAdultOverrideReason
      }
    }),
    [inmate, coarguidosIds, inimigosDeclaradosIds, youngAdultOverride, youngAdultOverrideReason]
  );

  const compatibleCellResult = useMemo(
    () =>
      listCompatibleDestinationCells({
        est: unitEstablishment,
        inmate: previewInmateForCellFilter,
        allInmatesInUnit: unitInmates,
        effectiveRegime: currentRegime,
        movInternaTipo: 'MUDANCA_CELA_PAVILHAO',
        directorYoungAdultOverride: youngAdultOverride,
        directorOverrideReason: youngAdultOverrideReason,
        hasIndividualPlan: Boolean(
          inmate.admission?.triageIndividualPlanRef ||
            (inmate.documents || []).some((d) => d.type === 'PLANO_INDIVIDUAL')
        )
      }),
    [
      unitEstablishment,
      previewInmateForCellFilter,
      unitInmates,
      currentRegime,
      youngAdultOverride,
      youngAdultOverrideReason,
      inmate.admission?.triageIndividualPlanRef,
      inmate.documents
    ]
  );

  const selectedCellOption = useMemo(
    () => compatibleCellResult.compatibleCells.find((c) => c.cellId === rehabTargetCell),
    [compatibleCellResult.compatibleCells, rehabTargetCell]
  );

  const regimeEligibility = useMemo(
    () =>
      evaluateRegimeChangeEligibility(inmate, targetRegime, {
        dispatchRef: regimeDispatchRef,
        rehabOpinion
      }),
    [inmate, targetRegime, regimeDispatchRef, rehabOpinion]
  );

  const handleSaveRehab = async (e: React.FormEvent) => {
    e.preventDefault();
    if (youngAdultOverride && isYoungAdult16To20 && !youngAdultOverrideReason.trim()) {
      setFeedback({
        type: 'err',
        text: 'Exceção etária (16–21 anos) exige fundamentação no Plano Individual pelo Diretor.'
      });
      return;
    }

    if (!apiActive) {
      const updateRes = pnapStore.updateRehabilitationOffline(currentUser, inmate.inmateId, {
        riskLevel: rehabRisk,
        conductClassification: rehabConduct,
        jobAssignment: rehabJob.trim(),
        rehabOpinion,
        rehabOpinionNotes: rehabOpinionNotes.trim(),
        coarguidosIds,
        inimigosDeclaradosIds,
        youngAdultAdultCellOverride: youngAdultOverride,
        youngAdultOverrideReason: youngAdultOverrideReason.trim() || undefined
      });
      if (!updateRes.success || !updateRes.inmate) {
        setFeedback({ type: 'err', text: updateRes.message });
        return;
      }

      let baseInmate = updateRes.inmate;
      if (rehabTargetCell.trim()) {
        const relocRes = pnapStore.executeInternalMovementOffline(currentUser, inmate.inmateId, {
          movInternaTipo: 'MUDANCA_CELA_PAVILHAO',
          targetPavilionId: selectedCellOption?.pavilionId,
          targetBlockId: selectedCellOption?.blockId,
          targetCellId: rehabTargetCell.trim(),
          directorYoungAdultOverride: youngAdultOverride,
          directorOverrideReason: youngAdultOverrideReason.trim() || undefined,
          reason: 'Reclassificação / Alteração de Alojamento (Reabilitação)'
        });
        if (!relocRes.success || !relocRes.inmate) {
          syncUpdatedInmate({ ...baseInmate });
          setFeedback({ type: 'err', text: relocRes.message });
          return;
        }
        baseInmate = relocRes.inmate;
        if (relocRes.movement) setMovements((prev) => [relocRes.movement!, ...prev]);
        setRehabTargetCell('');
        setFeedback({
          type: 'ok',
          text: relocRes.capacityWarning
            ? `Classificação e alojamento atualizados (${relocRes.capacityWarning}).`
            : 'Classificação e alojamento atualizados com validação das 7 travas.'
        });
      } else {
        setFeedback({ type: 'ok', text: 'Classificação, parecer e incompatibilidades atualizados.' });
      }
      syncUpdatedInmate({ ...baseInmate });
      return;
    }

    setBusy(true);
    setConflictRefreshNeeded(false);
    try {
      const res = await updateRehabilitationViaApi(inmate.inmateId, {
        riskLevel: rehabRisk,
        conductClassification: rehabConduct,
        jobAssignment: rehabJob.trim(),
        rehabOpinion,
        rehabOpinionNotes: rehabOpinionNotes.trim(),
        coarguidosIds,
        inimigosDeclaradosIds,
        youngAdultAdultCellOverride: youngAdultOverride,
        youngAdultOverrideReason: youngAdultOverrideReason.trim() || undefined,
        ...(rehabTargetCell.trim()
          ? {
              targetPavilionId: selectedCellOption?.pavilionId,
              targetBlockId: selectedCellOption?.blockId,
              targetCellId: rehabTargetCell.trim()
            }
          : {}),
        securityOverride: rehabOverride,
        expectedVersion: inmate.version
      });
      syncUpdatedInmate(res.inmate);
      setRehabTargetCell('');
      setFeedback({ type: 'ok', text: 'Reabilitação, parecer e incompatibilidades atualizados.' });
    } catch (err) {
      handleError(err, 'Erro ao atualizar reabilitação.');
    } finally {
      setBusy(false);
    }
  };

  const handleExecuteRegimeChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!furCapabilities.canMoveInternal) {
      setFeedback({
        type: 'err',
        text:
          furCapabilities.blockedActionReason ||
          'Alteração de regime bloqueada pelo estado atual na State Machine da FUR.'
      });
      return;
    }
    if (!regimeEligibility.allowed) {
      setFeedback({
        type: 'err',
        text: regimeEligibility.message || 'Alteração de regime bloqueada pelas regras legais.'
      });
      return;
    }
    const effectiveDispatch = regimeDispatchRef.trim();
    const effectiveReason =
      regimeReason.trim() ||
      `Alteração de regime (${PRISON_REGIME_LABELS[currentRegime]} ➔ ${PRISON_REGIME_LABELS[targetRegime]})`;

    if (!apiActive) {
      const res = pnapStore.executeInternalMovementOffline(currentUser, inmate.inmateId, {
        movInternaTipo: 'ALTERACAO_REGIME',
        targetRegime,
        rehabOpinion,
        dispatchRef: effectiveDispatch,
        documentNumber: effectiveDispatch,
        authorityOrEscort: currentUser.profile.fullName,
        reason: effectiveReason
      });
      if (!res.success || !res.inmate) {
        setFeedback({ type: 'err', text: res.message });
        return;
      }
      syncUpdatedInmate({ ...res.inmate });
      if (res.movement) setMovements((prev) => [res.movement!, ...prev]);
      setShowRegimePanel(false);
      setRegimeDispatchRef('');
      setRegimeReason('');
      setFeedback({ type: 'ok', text: res.message });
      return;
    }

    setBusy(true);
    setConflictRefreshNeeded(false);
    try {
      const res = await executeInternalMovementViaApi(inmate.inmateId, {
        movInternaTipo: 'ALTERACAO_REGIME',
        targetRegime,
        rehabOpinion,
        dispatchRef: effectiveDispatch,
        documentNumber: effectiveDispatch,
        authorityOrEscort: currentUser.profile.fullName,
        reason: effectiveReason,
        expectedVersion: inmate.version
      });
      syncUpdatedInmate(res.inmate);
      setMovements((prev) => [res.movement, ...prev]);
      setShowRegimePanel(false);
      setRegimeDispatchRef('');
      setRegimeReason('');
      setFeedback({
        type: 'ok',
        text: `Regime atualizado para ${PRISON_REGIME_LABELS[targetRegime]} (${effectiveDispatch}).`
      });
    } catch (err) {
      handleError(err, 'Erro ao alterar regime prisional.');
    } finally {
      setBusy(false);
    }
  };

  const handleRegisterMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!movTransitionEval.allowed) {
      setFeedback({
        type: 'err',
        text:
          movTransitionEval.reason ||
          'Movimentação bloqueada pelo estado atual na State Machine da FUR.'
      });
      return;
    }
    if (!movDoc.trim() || !movEscort.trim()) return;
    if (!apiActive) {
      const res = pnapStore.registerTemporaryMovementOffline(currentUser, inmate.inmateId, {
        type: movType,
        documentNumber: movDoc.trim(),
        authorityOrEscort: movEscort.trim()
      });
      if (!res.success || !res.inmate || !res.movement) {
        setFeedback({ type: 'err', text: res.message });
        return;
      }
      syncUpdatedInmate({ ...res.inmate });
      setMovements((prev) => [res.movement!, ...prev]);
      setMovDoc('');
      setMovEscort('');
      setFeedback({ type: 'ok', text: res.message });
      return;
    }
    setBusy(true);
    setConflictRefreshNeeded(false);
    try {
      const res = await registerMovementViaApi(inmate.inmateId, {
        type: movType,
        documentNumber: movDoc.trim(),
        authorityOrEscort: movEscort.trim(),
        expectedVersion: inmate.version
      });
      syncUpdatedInmate(res.inmate);
      setMovements((prev) => [res.movement, ...prev]);
      setMovDoc('');
      setMovEscort('');
      setFeedback({
        type: 'ok',
        text: `Movimentação [${movType}] registada · Custódia: ${res.inmate.custodyState}.`
      });
    } catch (err) {
      handleError(err, 'Erro ao registar movimentação.');
    } finally {
      setBusy(false);
    }
  };

  const handleRegisterIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!incDesc.trim() || !incActions.trim()) return;
    if (!apiActive) {
      const res = pnapStore.registerIncidentOnFurOffline(currentUser, inmate.inmateId, {
        type: incType,
        severity: incSeverity,
        description: incDesc.trim(),
        actionsTaken: incActions.trim(),
        sanctionMeasure: incSanction.trim() || undefined,
        visitsBlockedUntil: incBlockVisitsUntil.trim() || undefined,
        meritPenaltyPoints: incSeverity === 'CRITICA' ? 20 : incSeverity === 'ALTA' ? 10 : 5,
        source: 'INTERNO'
      });
      if (!res.success || !res.inmate) {
        setFeedback({ type: 'err', text: res.message });
        return;
      }
      syncUpdatedInmate({ ...res.inmate });
      setIncDesc('');
      setIncActions('');
      setIncSanction('');
      setIncBlockVisitsUntil('');
      setFeedback({ type: 'ok', text: res.message });
      return;
    }
    setBusy(true);
    setConflictRefreshNeeded(false);
    try {
      const res = await registerIncidentViaApi(inmate.inmateId, {
        type: incType,
        severity: incSeverity,
        description: incDesc.trim(),
        actionsTaken: incActions.trim(),
        sanctionMeasure: incSanction.trim() || undefined,
        visitsBlockedUntil: incBlockVisitsUntil.trim() || undefined,
        meritPenaltyPoints: incSeverity === 'CRITICA' ? 20 : incSeverity === 'ALTA' ? 10 : 5,
        source: 'INTERNO',
        expectedVersion: inmate.version
      });
      syncUpdatedInmate(res.inmate);
      setIncDesc('');
      setIncActions('');
      setIncSanction('');
      setIncBlockVisitsUntil('');
      setFeedback({ type: 'ok', text: 'Ocorrência e sanção registadas na Ficha Única.' });
    } catch (err) {
      handleError(err, 'Erro ao registar ocorrência disciplinar.');
    } finally {
      setBusy(false);
    }
  };

  const custodyBadge = inmate.custodyState || inmate.currentStatus;

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/80 backdrop-blur-sm"
    >
      <div className="bg-[#0b192c] text-white w-full max-w-4xl rounded-3xl shadow-2xl border border-blue-900/60 overflow-hidden flex flex-col max-h-[92dvh]">
        {/* Cabeçalho */}
        <div className="bg-gradient-to-r from-[#10233f] to-[#152e55] p-4 sm:p-5 border-b border-blue-800/60 flex items-start justify-between gap-2 shrink-0">
          <div className="flex items-center gap-3.5 min-w-0">
            <img
              src={inmate.profile.photoUrl}
              alt={inmate.profile.fullName}
              className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl object-cover border-2 border-blue-400 shadow-md shrink-0"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-xs bg-blue-600 text-white font-mono px-2 py-0.5 rounded-md font-bold">
                  {inmate.profile.matricula}
                </span>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                    custodyBadge === 'ATIVO_NA_UNIDADE' || custodyBadge === 'ATIVO'
                      ? 'bg-emerald-950 text-emerald-300 border-emerald-700'
                      : custodyBadge === 'EVADIDO'
                      ? 'bg-rose-950 text-rose-300 border-rose-700'
                      : custodyBadge === 'EM_PASSE_EXTRAPENAL'
                      ? 'bg-amber-950 text-amber-300 border-amber-700'
                      : custodyBadge === 'NAO_RETORNADO_PASSE'
                      ? 'bg-orange-950 text-orange-300 border-orange-600'
                      : custodyBadge === 'LIBERTADO'
                      ? 'bg-blue-950 text-blue-300 border-blue-700'
                      : custodyBadge === 'FALECIDO'
                      ? 'bg-slate-900 text-slate-300 border-slate-600'
                      : 'bg-purple-950 text-purple-300 border-purple-700'
                  }`}
                >
                  {custodyBadge}
                </span>
                <span
                  title={furCapabilities.metadata.operationalDescription}
                  className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-slate-900/90 text-slate-200 border border-slate-700"
                >
                  {furCapabilities.furStatus} · Efetivo: {furCapabilities.metadata.effectiveRosterLabel} · Cela:{' '}
                  {furCapabilities.metadata.physicalCellLabel} · Pena:{' '}
                  {furCapabilities.metadata.sentenceTimeLabel}
                </span>
                {isTemporarilyAbsentInExternalConduction(inmate.custodyState) && (
                  <span className="text-[11px] font-semibold text-sky-300">
                    <span aria-hidden="true">· </span>
                    Ausente Temporariamente (Condução Externa · vaga preservada)
                  </span>
                )}
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                    inmate.legal.legalStatus === 'CONDENADO'
                      ? 'bg-emerald-950 text-emerald-300 border border-emerald-700'
                      : 'bg-amber-950 text-amber-300 border border-amber-700'
                  }`}
                >
                  {inmate.legal.legalStatus}
                </span>
                {(inmate.reentryCount || 0) > 0 && (
                  <span className="text-[10px] text-blue-200 bg-blue-950 px-2 py-0.5 rounded border border-blue-700 font-semibold">
                    Ciclo #{(inmate.admissionCycles?.length || (inmate.reentryCount || 0) + 1)}
                  </span>
                )}
                <span className="text-[10px] text-slate-300 bg-slate-900/80 px-2 py-0.5 rounded border border-slate-700 font-mono">
                  v{inmate.version || 1}
                </span>
                <span className="text-[10px] text-blue-300 bg-blue-950 px-2 py-0.5 rounded border border-blue-800">
                  {inmate.provinceId.toUpperCase()}
                </span>
                <span className="text-[11px] text-slate-300">
                  <span aria-hidden="true">· </span>
                  Regime {PRISON_REGIME_LABELS[currentRegime]}
                </span>
              </div>
              <h2 className="text-lg sm:text-xl font-bold text-white mt-1 truncate">
                {inmate.profile.fullName}
              </h2>
              {inmate.profile.alias && (
                <p className="text-xs text-amber-400">Alcunha: &quot;{inmate.profile.alias}&quot;</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <ModalBackButton onClick={onClose} label="Voltar" />
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar"
              className="text-slate-400 hover:text-white bg-slate-800/60 p-2 rounded-xl transition-colors cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Abas */}
        <div className="flex items-center gap-1 overflow-x-auto bg-[#081220] p-2 border-b border-blue-900/60 text-xs shrink-0">
          {[
            { id: 'profile', label: '1. Perfil', icon: User },
            { id: 'legal', label: '2. Jurídico', icon: Scale },
            { id: 'health', label: '3. Saúde', icon: HeartPulse },
            { id: 'rehabilitation', label: '4. Reabilitação & Mov.', icon: GraduationCap },
            { id: 'disciplinary', label: '5. Disciplinar', icon: AlertOctagon },
            { id: 'post', label: '6. Pós-Institucional', icon: BadgeCheck },
            { id: 'documents', label: '7. Documentos', icon: FileCheck }
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setFeedback(null);
                  setActiveTab(tab.id as typeof activeTab);
                }}
                className={`px-3 py-2 rounded-xl whitespace-nowrap flex items-center gap-1.5 transition-all font-medium cursor-pointer ${
                  isActive
                    ? 'bg-blue-600 text-white shadow-md'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Alerta de Gatilho de Regressão de Regime (Evasão / Infração Grave) */}
        {regressionTrigger.triggered && (
          <div className="mx-4 mt-3 px-3.5 py-2.5 rounded-xl bg-amber-950/60 border border-amber-600/60 text-amber-100 text-xs flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="min-w-0 space-y-0.5">
              <div className="font-semibold text-amber-300">
                Alerta Legal · Regressão de Regime Exigida{regressionTrigger.mustLeaveOpenRegime ? ' (Saída obrigatória do regime ABERTO)' : ''}
              </div>
              <div className="text-[11px] text-amber-100/90 break-words">
                {regressionTrigger.reasons.join(' ')}
              </div>
            </div>
            {(canRehab || canPenalControl) && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('rehabilitation');
                  setTargetRegime(currentRegime === 'ABERTO' ? 'SEMIABERTO' : 'FECHADO');
                  setShowRegimePanel(true);
                }}
                className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold px-3 py-1.5 rounded-lg text-[11px] whitespace-nowrap shrink-0 cursor-pointer"
              >
                Reavaliar Regressão de Regime
              </button>
            )}
          </div>
        )}

        {/* Feedback & Conflito de Versão */}
        {feedback && (
          <div
            className={`mx-4 mt-3 px-3 py-2 rounded-xl text-xs flex items-center justify-between gap-2 shrink-0 border ${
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

        {/* Conteúdo */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-4 text-xs">
          {/* TAB 1: PERFIL */}
          {activeTab === 'profile' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {(inmate.isTerminalClosure || custodyBadge === 'FALECIDO') && (
                <div className="md:col-span-2 bg-slate-900 border border-rose-700/70 p-3 rounded-2xl flex flex-wrap items-center justify-between gap-2">
                  <strong className="text-rose-300">
                    ÓBITO CONFIRMADO · ARQUIVO TERMINAL (REINTERNAMENTO BLOQUEADO)
                  </strong>
                  <span className="font-mono text-slate-300">
                    {inmate.deceasedConfirmedAt || inmate.lastExitDate || ''}
                    {inmate.deceasedCertificateNumber
                      ? ` · Certidão ${inmate.deceasedCertificateNumber}`
                      : ''}
                  </span>
                </div>
              )}

              {inmate.activePass &&
                (custodyBadge === 'EM_PASSE_EXTRAPENAL' ||
                  custodyBadge === 'NAO_RETORNADO_PASSE') && (
                  <div className="md:col-span-2 bg-amber-950/60 border border-amber-700/70 p-3 rounded-2xl flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <strong className="text-amber-300">
                        Passe Extrapenal {inmate.activePass.documentNumber} · {custodyBadge}
                      </strong>
                      <div className="text-[11px] text-slate-300 font-mono">
                        Prazo: {inmate.activePass.returnDueAt.replace('T', ' ')} · Cela reservada:{' '}
                        {inmate.activePass.reservedCellId}
                      </div>
                    </div>
                    {isPassOverdue(inmate.activePass.returnDueAt) && (
                      <span className="text-[10px] font-bold bg-orange-950 text-orange-300 border border-orange-600 px-2 py-0.5 rounded">
                        PRAZO EXPIRADO
                      </span>
                    )}
                  </div>
                )}

              <div className="bg-[#10233f] p-4 rounded-2xl border border-blue-900/50 space-y-1.5 text-[11px]">
                <h3 className="text-xs font-bold uppercase tracking-wider text-blue-400 mb-2 flex items-center gap-2">
                  <User className="w-4 h-4" /> Dados Pessoais & Família
                </h3>
                {inmate.profile.otherKnownNames && inmate.profile.otherKnownNames.length > 0 && (
                  <div>
                    <span className="text-slate-400">Alcunhas / Outros Nomes: </span>
                    <strong className="text-amber-300">{inmate.profile.otherKnownNames.join(', ')}</strong>
                  </div>
                )}
                <div>
                  <span className="text-slate-400">
                    {inmate.profile.idDocumentType ? `Doc. (${inmate.profile.idDocumentType}): ` : 'BI Nacional: '}
                  </span>
                  <strong className="text-white font-mono">
                    {inmate.profile.idDocumentNumber || inmate.profile.biNumber || 'Sem Documento'}
                  </strong>
                  {inmate.profile.idDocumentValidity && (
                    <span className="text-slate-400 font-mono ml-2">
                      (Val.: {inmate.profile.idDocumentValidity})
                    </span>
                  )}
                </div>
                <div>
                  <span className="text-slate-400">Nascimento / Nacionalidade: </span>
                  <strong className="text-white">
                    {inmate.profile.dateOfBirth} · {inmate.profile.nationality || 'Angolana'}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-400">Naturalidade: </span>
                  <strong className="text-white">
                    {[
                      inmate.profile.provinceOfOrigin,
                      inmate.profile.birthCountryOrDetail,
                      inmate.profile.birthMunicipality,
                      inmate.profile.birthCommune
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-400">Estado Civil / Profissão / Habilitações: </span>
                  <strong className="text-white">
                    {[
                      inmate.profile.maritalStatus,
                      inmate.profile.profession,
                      inmate.profile.educationLevel
                    ]
                      .filter(Boolean)
                      .join(' · ') || 'N/D'}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-400">Filiação: </span>
                  <strong className="text-white">
                    {inmate.profile.fatherName} / {inmate.profile.motherName}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-400">Residência Atual: </span>
                  <strong className="text-white">
                    {[
                      inmate.profile.residenceProvince,
                      inmate.profile.residenceMunicipality,
                      inmate.profile.residenceCommune,
                      inmate.profile.neighborhood,
                      inmate.profile.residenceAddress
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-400">1º Contacto de Emergência: </span>
                  <strong className="text-amber-300 font-mono">
                    {inmate.profile.emergencyContact.name} ({inmate.profile.emergencyContact.relationship}) · {inmate.profile.emergencyContact.phone || 'S/Tel'}
                  </strong>
                </div>
                {inmate.profile.secondaryEmergencyContact?.name && (
                  <div>
                    <span className="text-slate-400">2º Contacto Familiar: </span>
                    <strong className="text-amber-200 font-mono">
                      {inmate.profile.secondaryEmergencyContact.name} ({inmate.profile.secondaryEmergencyContact.relationship}) · {inmate.profile.secondaryEmergencyContact.phone || 'S/Tel'}
                    </strong>
                  </div>
                )}
                {inmate.profile.identityVerification?.verifiedByName && (
                  <div className="pt-1 border-t border-blue-900/40 text-[10px] text-emerald-300">
                    Identidade confirmada por: <strong>{inmate.profile.identityVerification.verifiedByName}</strong> ({inmate.profile.identityVerification.method})
                  </div>
                )}
              </div>

              <div className="bg-[#10233f] p-4 rounded-2xl border border-blue-900/50 space-y-1.5 text-[11px]">
                <h3 className="text-xs font-bold uppercase tracking-wider text-blue-400 mb-2 flex items-center gap-2">
                  <MapPin className="w-4 h-4" /> Localização & Enquadramento Judicial
                </h3>
                {(() => {
                  const estObj = pnapStore
                    .getEstablishments(inmate.provinceId)
                    .find((e) => e.establishmentId === inmate.establishmentId);
                  const locDisplay = resolveLocationDisplay(inmate, estObj);
                  const custodyLabel = inmate.custodyState || inmate.currentStatus;
                  return (
                    <>
                      <div>
                        <span className="text-slate-400">Estabelecimento: </span>
                        <strong className="text-white">
                          {estObj ? `${estObj.name} (${estObj.code})` : inmate.establishmentId}
                        </strong>
                      </div>
                      <div>
                        <span className="text-slate-400">Situação de Custódia: </span>
                        <strong className="text-blue-200 font-mono">{custodyLabel}</strong>
                      </div>
                      <div>
                        <span className="text-slate-400">Localização Física: </span>
                        {locDisplay.isProvisional ? (
                          <span className="inline-flex flex-wrap items-center gap-1.5">
                            <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-500/50 text-amber-300 font-bold text-[10px]">
                              PROVISÓRIA · Sem Cela Definitiva
                            </span>
                            <strong className="text-amber-200">{locDisplay.label}</strong>
                          </span>
                        ) : (
                          <strong className="text-emerald-400 font-semibold">
                            {locDisplay.label}
                          </strong>
                        )}
                      </div>
                      {locDisplay.isProvisional && locDisplay.provisionalReason && (
                        <div className="text-[10px] text-amber-300/90">
                          Motivo provisório: {locDisplay.provisionalReason}
                        </div>
                      )}
                    </>
                  );
                })()}
                <div className="pt-2 border-t border-blue-900/40">
                  <span className="text-slate-400">Admissão: </span>
                  <strong className="text-white">{inmate.admission.admissionDate}</strong>
                </div>
                {inmate.admission.intakeFraming && (
                  <div>
                    <span className="text-slate-400">Enquadramento: </span>
                    <strong className="text-blue-300">{inmate.admission.intakeFraming}</strong>
                  </div>
                )}
                {inmate.admission.preventiveBasis && (
                  <div>
                    <span className="text-slate-400">Fundamento Preventivo: </span>
                    <strong className="text-white">{inmate.admission.preventiveBasis}</strong>
                  </div>
                )}
                {inmate.admission.sentenceAcordaoNumber && (
                  <div>
                    <span className="text-slate-400">Sentença / Acórdão: </span>
                    <strong className="text-white font-mono">
                      {inmate.admission.sentenceAcordaoNumber}
                      {inmate.admission.transitDate ? ` · Trânsito: ${inmate.admission.transitDate}` : ''}
                    </strong>
                  </div>
                )}
                {inmate.admission.executionOrderNumber && (
                  <div>
                    <span className="text-slate-400">Guia de Execução de Pena: </span>
                    <strong className="text-white font-mono">
                      {inmate.admission.executionOrderNumber}
                      {inmate.admission.penalRegime ? ` (${inmate.admission.penalRegime})` : ''}
                    </strong>
                  </div>
                )}
                <div>
                  <span className="text-slate-400">Documento Principal: </span>
                  <strong className="text-white font-mono">
                    {inmate.admission.supportingDocumentNumber || inmate.admission.mandateNumber}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-400">Oficial de Recepção: </span>
                  <strong className="text-white">{inmate.admission.intakeOfficer}</strong>
                </div>
              </div>

              <div className="md:col-span-2 bg-[#10233f] p-4 rounded-2xl border border-blue-900/50 space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-blue-400">
                    Ciclos Vitalícios na FUR ({inmate.admissionCycles?.length || 1} ciclo(s) · {inmate.reentryCount || 0} reinternamento(s))
                  </h3>
                  {inmate.judicialRecidivismStatus && (
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                        inmate.judicialRecidivismStatus === 'REINCIDENCIA_DECLARADA_SENTENCA'
                          ? 'bg-rose-950 text-rose-300 border-rose-700'
                          : 'bg-slate-900 text-slate-300 border-slate-700'
                      }`}
                    >
                      {inmate.judicialRecidivismStatus}
                    </span>
                  )}
                </div>
                {inmate.admissionCycles && inmate.admissionCycles.length > 0 ? (
                  <div className="space-y-1.5">
                    {inmate.admissionCycles.map((cyc) => (
                      <div
                        key={cyc.cycleId}
                        className="bg-[#0b192c] p-2.5 rounded-xl border border-blue-900/40 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-white">
                            Ciclo #{cyc.cycleNumber} · {cyc.entryReason}
                          </div>
                          <div className="text-[10px] text-slate-400 font-mono">
                            {cyc.provinceId.toUpperCase()} ({cyc.establishmentId}) · {cyc.entryDate}
                            {cyc.exitDate ? ` ➔ ${cyc.exitDate} (${cyc.exitReason || ''})` : ' · Em curso'}
                            {cyc.processNumbers.length > 0
                              ? ` · Proc: ${cyc.processNumbers.join(', ')}`
                              : ''}
                          </div>
                        </div>
                        <span
                          className={`text-[9px] font-bold px-2 py-0.5 rounded border shrink-0 ${
                            cyc.status === 'ATIVO'
                              ? 'bg-emerald-950 text-emerald-300 border-emerald-700'
                              : cyc.status === 'SUSPENSO_PASSE'
                              ? 'bg-amber-950 text-amber-300 border-amber-700'
                              : cyc.status === 'INTERROMPIDO_EVASAO'
                              ? 'bg-rose-950 text-rose-300 border-rose-700'
                              : 'bg-slate-900 text-slate-300 border-slate-700'
                          }`}
                        >
                          {cyc.status}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-[11px] text-slate-400 font-mono">
                    Ciclo #1 · PRIMEIRA_ADMISSAO · {inmate.admission.admissionDate} · Proc.{' '}
                    {inmate.admission.processNumber}
                  </div>
                )}
              </div>

              <div className="md:col-span-2 bg-[#10233f] p-4 rounded-2xl border border-blue-900/50 space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                    Visitantes Autorizados & Visitas na FUR ({inmate.visitors?.length || 0} visitantes · {inmate.visits?.length || 0} entradas)
                  </h3>
                </div>
                {!inmate.visitors || inmate.visitors.length === 0 ? (
                  <div className="text-slate-400 text-[11px]">
                    Nenhum visitante cadastrado nesta FUR.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {inmate.visitors.map((v) => (
                      <div
                        key={v.visitorId}
                        className="bg-[#0b192c] p-2.5 rounded-xl border border-blue-900/40 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-white truncate">{v.fullName}</div>
                          <div className="text-[10px] text-slate-400 font-mono truncate">
                            BI {v.biNumber} · {v.relationship}
                            {v.lastVisitDate ? ` · Última: ${v.lastVisitDate}` : ''}
                          </div>
                        </div>
                        <span
                          className={`text-[9px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${
                            v.status === 'AUTORIZADO'
                              ? 'bg-emerald-950 text-emerald-300 border-emerald-700'
                              : 'bg-rose-950 text-rose-300 border-rose-700'
                          }`}
                        >
                          {v.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: JURÍDICO & MOTOR DE PRAZOS PENAIS */}
          {activeTab === 'legal' && (
            <div className="space-y-3">
              {/* Cabeçalho + Badges Sintéticos */}
              <div className="bg-[#10233f] p-4 rounded-2xl border border-blue-900/50 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm font-bold text-white flex items-center gap-2">
                      <Scale className="w-4 h-4 text-amber-400" /> Prazos Penais & Processos
                    </h3>
                    {penalSummary.badges.map((b) => (
                      <span
                        key={b.code}
                        className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                          b.tone === 'danger'
                            ? 'bg-rose-950/80 text-rose-300 border-rose-700'
                            : b.tone === 'warn'
                            ? 'bg-amber-950/80 text-amber-300 border-amber-700'
                            : b.tone === 'ok'
                            ? 'bg-emerald-950/80 text-emerald-300 border-emerald-700'
                            : 'bg-sky-950/80 text-sky-300 border-sky-700'
                        }`}
                      >
                        {b.label}
                      </span>
                    ))}
                  </div>
                  {canPenalControl && (
                    <button
                      type="button"
                      onClick={() => setShowAddProcess((v) => !v)}
                      className="bg-blue-600 hover:bg-blue-500 text-white px-2.5 py-1 rounded-lg font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Novo Processo</span>
                    </button>
                  )}
                </div>

                {/* Datas Read-Only de Liquidação & Prisão Preventiva */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                  <div className="bg-[#0b192c] p-2.5 rounded-xl border border-blue-900/40">
                    <span className="text-slate-400 block text-[10px]">Termo da Pena</span>
                    <strong className="text-white font-mono tabular-nums">
                      {penalSummary.primaryLiquidation?.dataTermoPena || inmate.legal.endOfSentenceDate || '—'}
                    </strong>
                  </div>
                  <div className="bg-[#0b192c] p-2.5 rounded-xl border border-blue-900/40">
                    <span className="text-slate-400 block text-[10px]">Licença 1/4</span>
                    <strong className="text-sky-300 font-mono tabular-nums">
                      {penalSummary.primaryLiquidation?.dataLicenca14 || 'N.A.'}
                    </strong>
                  </div>
                  <div className="bg-[#0b192c] p-2.5 rounded-xl border border-blue-900/40">
                    <span className="text-slate-400 block text-[10px]">Condicional (LC)</span>
                    <strong
                      className={`font-mono tabular-nums ${
                        penalSummary.primaryLiquidation?.lcRuleApplied === 'VEDADA_ART_63'
                          ? 'text-rose-400'
                          : 'text-amber-300'
                      }`}
                    >
                      {penalSummary.primaryLiquidation?.lcRuleApplied === 'VEDADA_ART_63'
                        ? 'VEDADA ART. 63'
                        : penalSummary.primaryLiquidation?.dataLc || inmate.legal.eligibleParoleDate || '—'}
                    </strong>
                  </div>
                  <div className="bg-[#0b192c] p-2.5 rounded-xl border border-blue-900/40">
                    <span className="text-slate-400 block text-[10px]">Vencimento PP</span>
                    <strong
                      className={`font-mono tabular-nums ${
                        penalSummary.primaryPreventive?.alertLevel === 'EXCESSO_PRAZO' ||
                        penalSummary.primaryPreventive?.alertLevel === 'ALERTA_5D'
                          ? 'text-rose-400'
                          : penalSummary.primaryPreventive?.alertLevel === 'ALERTA_15D'
                          ? 'text-amber-300'
                          : 'text-emerald-300'
                      }`}
                    >
                      {penalSummary.primaryPreventive
                        ? `${penalSummary.primaryPreventive.dataVencimentoPp} (${penalSummary.primaryPreventive.daysRemaining}d)`
                        : '—'}
                    </strong>
                  </div>
                  <div className="bg-[#0b192c] p-2.5 rounded-xl border border-blue-900/40">
                    <span className="text-slate-400 block text-[10px]">Detração Única / Perdão</span>
                    <strong className="text-emerald-300 font-mono tabular-nums">
                      {penalSummary.uniqueDetractionDays}d / {penalSummary.totalPardonDays}d
                    </strong>
                  </div>
                  <div className="bg-[#0b192c] p-2.5 rounded-xl border border-blue-900/40">
                    <span className="text-slate-400 block text-[10px]">Fuga (Susp.)</span>
                    <strong className="text-rose-300 font-mono tabular-nums">
                      {penalSummary.totalEscapeDays}d
                    </strong>
                  </div>
                </div>

                {penalSummary.successiveEvaluation?.isSuccessive && (
                  <div className="bg-[#0b192c] px-3 py-2 rounded-xl border border-sky-800/60 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="font-bold text-sky-300">
                      Execução Sucessiva ({penalSummary.successiveEvaluation.steps.length} penas)
                    </span>
                    <span className="font-mono text-slate-200 tabular-nums">
                      Teto 5/6: {penalSummary.successiveEvaluation.fiveSixthsCapDate || '—'} · Termo Combinado:{' '}
                      {penalSummary.successiveEvaluation.combinedEndDate || '—'}
                    </span>
                  </div>
                )}

                {/* Botões de Ação Condicionais (Zero Texto Explicativo) */}
                {canPenalControl && (
                  <div className="pt-2 border-t border-blue-900/50 flex flex-wrap gap-1.5">
                    {activePreventiveProcs.length > 0 && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            const p = activePreventiveProcs[0];
                            setTargetProcId(p.processId);
                            const ev = computePreventiveDetentionEvaluation(p, inmate);
                            if (ev) setNextMilestone(ev.targetMilestone);
                            setLegalActionPanel((cur) => (cur === 'MARCO' ? null : 'MARCO'));
                          }}
                          className="bg-slate-800 hover:bg-blue-700 text-slate-100 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer"
                        >
                          + Marco Processual
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setTargetProcId(activePreventiveProcs[0].processId);
                            setLegalActionPanel((cur) => (cur === 'COMPLEXIDADE' ? null : 'COMPLEXIDADE'));
                          }}
                          className="bg-slate-800 hover:bg-indigo-700 text-slate-100 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer"
                        >
                          Complexidade
                        </button>
                        {penalSummary.mustGenerateExcessPpOficio && (
                          <button
                            type="button"
                            onClick={handleOpenAndRecordExcessOficio}
                            className="bg-amber-600 hover:bg-amber-500 text-slate-950 px-2.5 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer"
                          >
                            Gerar Ofício Excesso PP
                          </button>
                        )}
                        {penalSummary.excessPpBlocked && (
                          <button
                            type="button"
                            onClick={() => {
                              setTargetProcId(activePreventiveProcs[0].processId);
                              setLegalActionPanel((cur) =>
                                cur === 'DESPACHO_EXCESSO' ? null : 'DESPACHO_EXCESSO'
                              );
                            }}
                            className="bg-rose-600 hover:bg-rose-500 text-white px-2.5 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer"
                          >
                            Registar Despacho Juiz
                          </button>
                        )}
                      </>
                    )}

                    {activeAnyProcs.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          const p = activeCondemnedProcs[0] || activeAnyProcs[0];
                          setTargetProcId(p.processId);
                          setAdjInadmissivelLc(Boolean(p.crimeInadmissivelLc));
                          setAdjGraveTwoThirds(Boolean(p.crimeGraveTwoThirds));
                          setLegalActionPanel((cur) => (cur === 'AJUSTE' ? null : 'AJUSTE'));
                        }}
                        className="bg-slate-800 hover:bg-emerald-700 text-slate-100 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer"
                      >
                        + Perdão/Detração
                      </button>
                    )}

                    {activeCondemnedProcs.length >= 2 && (
                      <button
                        type="button"
                        onClick={() => {
                          setCumuloSelectedIds(activeCondemnedProcs.map((p) => p.processId));
                          setCumuloCourtName(activeCondemnedProcs[0]?.courtName || '');
                          setLegalActionPanel((cur) => (cur === 'CUMULO' ? null : 'CUMULO'));
                        }}
                        className="bg-purple-700 hover:bg-purple-600 text-white px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer"
                      >
                        + Cúmulo Jurídico
                      </button>
                    )}

                    {activeCondemnedProcs.length > 0 && (
                      <button
                        type="button"
                        disabled={!penalSummary.canInstructLc}
                        title={penalSummary.lcBlockReason || 'Instruir Liberdade Condicional'}
                        onClick={() => {
                          setLcJudgeName(activeCondemnedProcs[0]?.judgeName || '');
                          setLegalActionPanel((cur) => (cur === 'INSTRUIR_LC' ? null : 'INSTRUIR_LC'));
                        }}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold ${
                          penalSummary.canInstructLc
                            ? 'bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer'
                            : 'bg-slate-800/60 text-slate-500 border border-slate-700 cursor-not-allowed'
                        }`}
                      >
                        Instruir LC
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Painéis Compactos de Ação */}
              {legalActionPanel === 'MARCO' && activePreventiveProcs.length > 0 && (
                <form
                  onSubmit={handleSubmitMilestone}
                  className="bg-[#10233f] p-3.5 rounded-2xl border border-blue-700/60 space-y-2"
                >
                  <div className="font-bold text-blue-300 text-xs">Avançar Marco Processual (Art. 283.º CPPA)</div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <select
                      value={targetProcId || activePreventiveProcs[0]?.processId}
                      onChange={(e) => setTargetProcId(e.target.value)}
                      className="bg-[#0b192c] border border-blue-800 rounded-xl px-2.5 py-2 text-white font-mono text-xs"
                    >
                      {activePreventiveProcs.map((p) => (
                        <option key={p.processId} value={p.processId}>
                          {p.processNumber}
                        </option>
                      ))}
                    </select>
                    <select
                      value={nextMilestone}
                      onChange={(e) => setNextMilestone(e.target.value as ProcessMilestoneTarget)}
                      className="bg-[#0b192c] border border-blue-800 rounded-xl px-2.5 py-2 text-white text-xs"
                    >
                      {(Object.keys(NEXT_PHASE_BY_MILESTONE) as ProcessMilestoneTarget[]).map((m) => (
                        <option key={m} value={m}>
                          {NEXT_PHASE_BY_MILESTONE[m].label}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={milestoneDispatchRef}
                      onChange={(e) => setMilestoneDispatchRef(e.target.value)}
                      placeholder="Ref. Despacho Manutenção *"
                      className="bg-[#0b192c] border border-blue-800 rounded-xl px-3 py-2 text-white font-mono text-xs"
                      required
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setLegalActionPanel(null)}
                      className="bg-slate-800 text-slate-300 px-3 py-1 rounded-lg cursor-pointer"
                    >
                      Fechar
                    </button>
                    <button
                      type="submit"
                      disabled={busy}
                      className="bg-blue-600 hover:bg-blue-500 text-white font-bold px-3.5 py-1 rounded-lg cursor-pointer"
                    >
                      Confirmar Marco
                    </button>
                  </div>
                </form>
              )}

              {legalActionPanel === 'DESPACHO_EXCESSO' && activePreventiveProcs.length > 0 && (
                <form
                  onSubmit={handleSubmitExcessJudgeDecision}
                  className="bg-[#10233f] p-3.5 rounded-2xl border border-rose-700/60 space-y-2"
                >
                  <div className="font-bold text-rose-300 text-xs">Registar Despacho Judicial (Excesso PP)</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={excessJudgeRef}
                      onChange={(e) => setExcessJudgeRef(e.target.value)}
                      placeholder="N.º Despacho / Decisão Judicial *"
                      className="bg-[#0b192c] border border-rose-800 rounded-xl px-3 py-2 text-white font-mono text-xs"
                      required
                    />
                    <div className="flex justify-end gap-2 items-center">
                      <button
                        type="button"
                        onClick={() => setLegalActionPanel(null)}
                        className="bg-slate-800 text-slate-300 px-3 py-1.5 rounded-lg cursor-pointer"
                      >
                        Fechar
                      </button>
                      <button
                        type="submit"
                        disabled={busy}
                        className="bg-rose-600 hover:bg-rose-500 text-white font-bold px-3.5 py-1.5 rounded-lg cursor-pointer"
                      >
                        Registar Despacho
                      </button>
                    </div>
                  </div>
                </form>
              )}

              {legalActionPanel === 'OFICIO_PRINT' && oficioPreviewText && (
                <div className="bg-[#0b192c] p-3.5 rounded-2xl border border-amber-600/60 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-amber-300 text-xs">Ofício de Reexame / Excesso PP</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => window.print()}
                        className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold px-2.5 py-1 rounded-lg text-[11px] cursor-pointer"
                      >
                        Imprimir
                      </button>
                      <button
                        type="button"
                        onClick={() => setLegalActionPanel(null)}
                        className="bg-slate-800 text-slate-300 px-2.5 py-1 rounded-lg text-[11px] cursor-pointer"
                      >
                        Fechar
                      </button>
                    </div>
                  </div>
                  <pre className="text-[11px] font-mono text-slate-200 whitespace-pre-wrap bg-[#10233f] p-3 rounded-xl border border-blue-900/50">
                    {oficioPreviewText}
                  </pre>
                </div>
              )}

              {legalActionPanel === 'COMPLEXIDADE' && activePreventiveProcs.length > 0 && (
                <form
                  onSubmit={handleSubmitComplexidade}
                  className="bg-[#10233f] p-3.5 rounded-2xl border border-indigo-700/60 space-y-2"
                >
                  <div className="font-bold text-indigo-300 text-xs">Especial Complexidade (Art. 283.º, n.º 2 CPPA)</div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center">
                    <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={complexEnabled}
                        onChange={(e) => setComplexEnabled(e.target.checked)}
                        className="accent-indigo-500"
                      />
                      <span>Ativar Especial Complexidade</span>
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={35}
                      value={complexMaxYears}
                      onChange={(e) => setComplexMaxYears(e.target.value)}
                      placeholder="Pena Máx. Abstrata (Anos > 5) *"
                      className="bg-[#0b192c] border border-indigo-800 rounded-xl px-3 py-1.5 text-white font-mono text-xs"
                    />
                    <input
                      type="text"
                      value={complexDispatchRef}
                      onChange={(e) => setComplexDispatchRef(e.target.value)}
                      placeholder="Ref. Despacho Fundamentado *"
                      className="bg-[#0b192c] border border-indigo-800 rounded-xl px-3 py-1.5 text-white font-mono text-xs"
                      required={complexEnabled}
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setLegalActionPanel(null)}
                      className="bg-slate-800 text-slate-300 px-3 py-1 rounded-lg cursor-pointer"
                    >
                      Fechar
                    </button>
                    <button
                      type="submit"
                      disabled={busy}
                      className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold px-3.5 py-1 rounded-lg cursor-pointer"
                    >
                      Aplicar
                    </button>
                  </div>
                </form>
              )}

              {legalActionPanel === 'AJUSTE' && activeAnyProcs.length > 0 && (
                <form
                  onSubmit={handleSubmitSentenceAdjustment}
                  className="bg-[#10233f] p-3.5 rounded-2xl border border-emerald-700/60 space-y-2"
                >
                  <div className="font-bold text-emerald-300 text-xs">Perdão / Detração Sem Sobreposição / Tipificação LC</div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <select
                      value={targetProcId || activeAnyProcs[0]?.processId}
                      onChange={(e) => setTargetProcId(e.target.value)}
                      className="bg-[#0b192c] border border-blue-800 rounded-xl px-2.5 py-1.5 text-white font-mono text-xs"
                    >
                      {activeAnyProcs.map((p) => (
                        <option key={p.processId} value={p.processId}>
                          {p.processNumber}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={0}
                      value={adjPerdaoDays}
                      onChange={(e) => setAdjPerdaoDays(e.target.value)}
                      placeholder="+ Dias Perdão (Indulto)"
                      className="bg-[#0b192c] border border-blue-800 rounded-xl px-3 py-1.5 text-white font-mono text-xs"
                    />
                    <input
                      type="text"
                      value={adjDispatchRef}
                      onChange={(e) => setAdjDispatchRef(e.target.value)}
                      placeholder="Ref. Diploma / Despacho *"
                      className="bg-[#0b192c] border border-blue-800 rounded-xl px-3 py-1.5 text-white font-mono text-xs"
                      required
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="date"
                      value={adjDetractionStart}
                      onChange={(e) => setAdjDetractionStart(e.target.value)}
                      aria-label="Início detração"
                      className="bg-[#0b192c] border border-blue-800 rounded-xl px-2.5 py-1.5 text-white font-mono text-xs"
                    />
                    <input
                      type="date"
                      value={adjDetractionEnd}
                      onChange={(e) => setAdjDetractionEnd(e.target.value)}
                      aria-label="Fim detração"
                      className="bg-[#0b192c] border border-blue-800 rounded-xl px-2.5 py-1.5 text-white font-mono text-xs"
                    />
                    <input
                      type="number"
                      min={0}
                      value={adjDetractionDays}
                      onChange={(e) => setAdjDetractionDays(e.target.value)}
                      placeholder="Ou + Dias Detração avulsos"
                      className="bg-[#0b192c] border border-blue-800 rounded-xl px-3 py-1.5 text-white font-mono text-xs"
                    />
                  </div>
                  <input
                    type="text"
                    value={adjMotivo}
                    onChange={(e) => setAdjMotivo(e.target.value)}
                    placeholder="Motivo fundamentado da alteração *"
                    className="w-full bg-[#0b192c] border border-blue-800 rounded-xl px-3 py-1.5 text-white text-xs"
                    required
                  />
                  <div className="flex flex-wrap gap-4 text-[11px]">
                    <label className="flex items-center gap-1.5 text-rose-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={adjInadmissivelLc}
                        onChange={(e) => setAdjInadmissivelLc(e.target.checked)}
                        className="accent-rose-500"
                      />
                      <span>Crime Inadmissível LC (Art. 63.º CP)</span>
                    </label>
                    <label className="flex items-center gap-1.5 text-amber-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={adjGraveTwoThirds}
                        onChange={(e) => setAdjGraveTwoThirds(e.target.checked)}
                        className="accent-amber-500"
                      />
                      <span>Crime Grave 2/3 (Art. 59.º, n.º 4 CP)</span>
                    </label>
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setLegalActionPanel(null)}
                      className="bg-slate-800 text-slate-300 px-3 py-1 rounded-lg cursor-pointer"
                    >
                      Fechar
                    </button>
                    <button
                      type="submit"
                      disabled={busy}
                      className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-3.5 py-1 rounded-lg cursor-pointer"
                    >
                      Recalcular Liquidação
                    </button>
                  </div>
                </form>
              )}

              {legalActionPanel === 'CUMULO' && activeCondemnedProcs.length >= 2 && (
                <form
                  onSubmit={handleSubmitCumulo}
                  className="bg-[#10233f] p-3.5 rounded-2xl border border-purple-700/60 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="font-bold text-purple-300 text-xs">Cúmulo Jurídico (Art. 78.º CP)</span>
                    {cumuloValidationPreview && (
                      <span className="text-[10px] font-mono text-slate-300 tabular-nums">
                        Limites: [{cumuloValidationPreview.minAllowedDays}d, {cumuloValidationPreview.maxAllowedDays}d] · Detração Única: {cumuloValidationPreview.uniqueDetractionDays}d
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {activeCondemnedProcs.map((p) => {
                      const checked = cumuloSelectedIds.includes(p.processId);
                      return (
                        <label
                          key={p.processId}
                          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-mono cursor-pointer ${
                            checked
                              ? 'bg-purple-950/70 border-purple-500 text-white'
                              : 'bg-[#0b192c] border-blue-900 text-slate-400'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setCumuloSelectedIds((prev) =>
                                e.target.checked
                                  ? [...prev, p.processId]
                                  : prev.filter((id) => id !== p.processId)
                              )
                            }
                            className="accent-purple-500"
                          />
                          <span>
                            {p.processNumber} ({p.totalSentenceYears}a {p.totalSentenceMonths}m)
                          </span>
                        </label>
                      );
                    })}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={cumuloProcNumber}
                      onChange={(e) => setCumuloProcNumber(e.target.value)}
                      placeholder="N.º Processo Cúmulo *"
                      className="bg-[#0b192c] border border-purple-800 rounded-xl px-3 py-1.5 text-white font-mono text-xs"
                      required
                    />
                    <input
                      type="text"
                      value={cumuloCourtName}
                      onChange={(e) => setCumuloCourtName(e.target.value)}
                      placeholder="Tribunal *"
                      className="bg-[#0b192c] border border-purple-800 rounded-xl px-3 py-1.5 text-white text-xs"
                      required
                    />
                    <input
                      type="text"
                      value={cumuloAcordao}
                      onChange={(e) => setCumuloAcordao(e.target.value)}
                      placeholder="N.º Acórdão *"
                      className="bg-[#0b192c] border border-purple-800 rounded-xl px-3 py-1.5 text-white font-mono text-xs"
                      required
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="number"
                      min={0}
                      max={35}
                      value={cumuloYears}
                      onChange={(e) => setCumuloYears(e.target.value)}
                      placeholder="Pena Única Anos *"
                      className="bg-[#0b192c] border border-purple-800 rounded-xl px-3 py-1.5 text-white font-mono text-xs"
                    />
                    <input
                      type="number"
                      min={0}
                      max={11}
                      value={cumuloMonths}
                      onChange={(e) => setCumuloMonths(e.target.value)}
                      placeholder="Meses"
                      className="bg-[#0b192c] border border-purple-800 rounded-xl px-3 py-1.5 text-white font-mono text-xs"
                    />
                    <input
                      type="number"
                      min={0}
                      max={30}
                      value={cumuloDays}
                      onChange={(e) => setCumuloDays(e.target.value)}
                      placeholder="Dias"
                      className="bg-[#0b192c] border border-purple-800 rounded-xl px-3 py-1.5 text-white font-mono text-xs"
                    />
                  </div>
                  {cumuloValidationPreview && !cumuloValidationPreview.valid && (
                    <div className="text-[11px] text-rose-300 font-semibold">
                      {cumuloValidationPreview.errors[0]}
                    </div>
                  )}
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setLegalActionPanel(null)}
                      className="bg-slate-800 text-slate-300 px-3 py-1 rounded-lg cursor-pointer"
                    >
                      Fechar
                    </button>
                    <button
                      type="submit"
                      disabled={busy || !cumuloValidationPreview?.valid}
                      className="bg-purple-600 hover:bg-purple-500 text-white font-bold px-3.5 py-1 rounded-lg cursor-pointer disabled:opacity-50"
                    >
                      Executar Cúmulo Jurídico
                    </button>
                  </div>
                </form>
              )}

              {legalActionPanel === 'INSTRUIR_LC' && penalSummary.canInstructLc && (
                <form
                  onSubmit={handleSubmitInstructLc}
                  className="bg-[#10233f] p-3.5 rounded-2xl border border-emerald-600/70 space-y-2"
                >
                  <div className="font-bold text-emerald-300 text-xs">Instruir Liberdade Condicional (Art. 59.º CP)</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={lcAlvaraNumber}
                      onChange={(e) => setLcAlvaraNumber(e.target.value)}
                      placeholder="N.º Alvará de Liberdade Condicional *"
                      className="bg-[#0b192c] border border-emerald-800 rounded-xl px-3 py-1.5 text-white font-mono text-xs"
                      required
                    />
                    <input
                      type="text"
                      value={lcJudgeName}
                      onChange={(e) => setLcJudgeName(e.target.value)}
                      placeholder="Juiz / Tribunal Decisor *"
                      className="bg-[#0b192c] border border-emerald-800 rounded-xl px-3 py-1.5 text-white text-xs"
                      required
                    />
                    <input
                      type="text"
                      value={lcWarrantRef}
                      onChange={(e) => setLcWarrantRef(e.target.value)}
                      placeholder="Ref. Mandado Carimbado"
                      className="bg-[#0b192c] border border-emerald-800 rounded-xl px-3 py-1.5 text-white font-mono text-xs"
                    />
                    <input
                      type="date"
                      value={lcExitDate}
                      onChange={(e) => setLcExitDate(e.target.value)}
                      className="bg-[#0b192c] border border-emerald-800 rounded-xl px-3 py-1.5 text-white font-mono text-xs"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setLegalActionPanel(null)}
                      className="bg-slate-800 text-slate-300 px-3 py-1 rounded-lg cursor-pointer"
                    >
                      Fechar
                    </button>
                    <button
                      type="submit"
                      disabled={busy}
                      className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-3.5 py-1 rounded-lg cursor-pointer"
                    >
                      Confirmar Instrução LC
                    </button>
                  </div>
                </form>
              )}

              {showAddProcess && (
                <form
                  onSubmit={handleAddProcess}
                  className="bg-[#10233f] p-4 rounded-2xl border border-blue-700/60 space-y-2.5"
                >
                  <div className="font-bold text-blue-300">Vincular Processo Adicional à FUR</div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={procNumber}
                      onChange={(e) => setProcNumber(e.target.value)}
                      placeholder="N.º Processo *"
                      className="bg-[#0b192c] border border-blue-800 rounded-xl px-3 py-2 text-white font-mono"
                      required
                    />
                    <input
                      type="text"
                      value={procCourt}
                      onChange={(e) => setProcCourt(e.target.value)}
                      placeholder="Tribunal *"
                      className="bg-[#0b192c] border border-blue-800 rounded-xl px-3 py-2 text-white"
                      required
                    />
                    <input
                      type="text"
                      value={procCrime}
                      onChange={(e) => setProcCrime(e.target.value)}
                      placeholder="Tipologia de Crime *"
                      className="bg-[#0b192c] border border-blue-800 rounded-xl px-3 py-2 text-white"
                      required
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-center">
                    <select
                      value={procLegalStatus}
                      onChange={(e) =>
                        setProcLegalStatus(
                          e.target.value as
                            | 'DETIDO'
                            | 'PREVENTIVO'
                            | 'RECORRENTE'
                            | 'CONDENADO'
                            | 'TRANSITO_EM_JULGADO'
                        )
                      }
                      className="bg-[#0b192c] border border-blue-800 rounded-xl px-2.5 py-2 text-white text-xs"
                    >
                      <option value="DETIDO">DETIDO</option>
                      <option value="PREVENTIVO">PREVENTIVO</option>
                      <option value="RECORRENTE">RECORRENTE</option>
                      <option value="CONDENADO">CONDENADO</option>
                      <option value="TRANSITO_EM_JULGADO">TRÂNSITO EM JULGADO</option>
                    </select>
                    <input
                      type="date"
                      value={procInitialDate}
                      onChange={(e) => setProcInitialDate(e.target.value)}
                      className="bg-[#0b192c] border border-blue-800 rounded-xl px-2.5 py-2 text-white font-mono text-xs"
                    />
                    {(procLegalStatus === 'CONDENADO' || procLegalStatus === 'TRANSITO_EM_JULGADO') && (
                      <>
                        <input
                          type="number"
                          min={0}
                          max={35}
                          value={procYears}
                          onChange={(e) => setProcYears(e.target.value)}
                          placeholder="Anos Pena"
                          className="bg-[#0b192c] border border-blue-800 rounded-xl px-3 py-2 text-white font-mono text-xs"
                        />
                        <input
                          type="number"
                          min={0}
                          max={11}
                          value={procMonths}
                          onChange={(e) => setProcMonths(e.target.value)}
                          placeholder="Meses Pena"
                          className="bg-[#0b192c] border border-blue-800 rounded-xl px-3 py-2 text-white font-mono text-xs"
                        />
                      </>
                    )}
                  </div>
                  {(procLegalStatus === 'CONDENADO' || procLegalStatus === 'TRANSITO_EM_JULGADO') && (
                    <div className="flex flex-wrap gap-4 text-[11px]">
                      <label className="flex items-center gap-1.5 text-rose-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={procCrimeInadmissivel}
                          onChange={(e) => setProcCrimeInadmissivel(e.target.checked)}
                          className="accent-rose-500"
                        />
                        <span>Crime Inadmissível LC (Art. 63.º CP)</span>
                      </label>
                      <label className="flex items-center gap-1.5 text-amber-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={procCrimeGrave}
                          onChange={(e) => setProcCrimeGrave(e.target.checked)}
                          className="accent-amber-500"
                        />
                        <span>Crime Grave 2/3 (Art. 59.º, n.º 4 CP)</span>
                      </label>
                    </div>
                  )}
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowAddProcess(false)}
                      className="bg-slate-800 text-slate-300 px-3 py-1.5 rounded-xl cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={busy}
                      className="bg-blue-600 hover:bg-blue-500 text-white font-bold px-4 py-1.5 rounded-xl cursor-pointer"
                    >
                      Vincular Processo
                    </button>
                  </div>
                </form>
              )}

              {processes.length > 0 && (
                <div className="bg-[#10233f] p-4 rounded-2xl border border-blue-900/50 space-y-2">
                  <div className="font-bold text-slate-300">
                    Processos Vinculados ({processes.filter((p) => p.isActive).length} ativos)
                  </div>
                  {processes.map((proc) => {
                    const ppEval = computePreventiveDetentionEvaluation(proc, inmate);
                    const phaseBadge: ProcessPhaseStatus | undefined = proc.processPhaseStatus;
                    return (
                      <div
                        key={proc.processId}
                        className="bg-[#0b192c] p-3 rounded-xl border border-blue-900/50 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-white font-mono flex items-center gap-1.5 flex-wrap">
                            <span>{proc.processNumber}</span>
                            <span className={proc.isActive ? 'text-amber-300' : 'text-slate-400'}>
                              · {proc.legalStatus}
                            </span>
                            {phaseBadge && (
                              <span className="text-[9px] bg-slate-800 text-slate-200 border border-slate-700 px-1.5 py-0.5 rounded">
                                {PROCESS_PHASE_LABELS[phaseBadge]}
                              </span>
                            )}
                            {proc.processRole === 'A_ORDEM' && (
                              <span className="text-[9px] bg-amber-950 text-amber-300 border border-amber-700 px-1.5 py-0.5 rounded">
                                À ORDEM
                              </span>
                            )}
                            {proc.especialComplexidade && (
                              <span className="text-[9px] bg-indigo-950 text-indigo-300 border border-indigo-700 px-1.5 py-0.5 rounded">
                                COMPLEXO (+2m)
                              </span>
                            )}
                            {proc.acrescimo4Meses && (
                              <span className="text-[9px] bg-purple-950 text-purple-300 border border-purple-700 px-1.5 py-0.5 rounded">
                                +4M (ART. 283)
                              </span>
                            )}
                            {proc.crimeInadmissivelLc && (
                              <span className="text-[9px] bg-rose-950 text-rose-300 border border-rose-700 px-1.5 py-0.5 rounded">
                                ART. 63 (S/ LC)
                              </span>
                            )}
                            {proc.crimeGraveTwoThirds && !proc.crimeInadmissivelLc && (
                              <span className="text-[9px] bg-amber-950 text-amber-300 border border-amber-700 px-1.5 py-0.5 rounded">
                                2/3 (ART. 59.4)
                              </span>
                            )}
                            {proc.suspendedForParole && (
                              <span className="text-[9px] bg-blue-950 text-blue-300 border border-blue-700 px-1.5 py-0.5 rounded">
                                SUSPENSO · LIB. CONDICIONAL ({proc.paroleAlvaraNumber || ''})
                              </span>
                            )}
                            {proc.revocationOrderNumber && (
                              <span className="text-[9px] bg-rose-950 text-rose-300 border border-rose-700 px-1.5 py-0.5 rounded">
                                REVOGADO LC ({proc.revocationOrderNumber})
                              </span>
                            )}
                          </div>
                          <div className="text-slate-400 text-[11px] flex flex-wrap gap-2 mt-0.5">
                            <span>{proc.crimeCategory} · {proc.courtName}</span>
                            {ppEval && (
                              <span className="font-mono text-amber-300">
                                Venc. PP: {ppEval.dataVencimentoPp} ({ppEval.daysRemaining}d)
                              </span>
                            )}
                            {proc.endOfSentenceDate && (
                              <span className="font-mono text-emerald-300">
                                Termo: {proc.endOfSentenceDate}
                                {proc.eligibleParoleDate ? ` · LC: ${proc.eligibleParoleDate}` : ''}
                              </span>
                            )}
                          </div>
                        </div>
                        {proc.isActive && canPenalControl && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleExtinguishProcess(proc.processId)}
                            className="bg-slate-800 hover:bg-emerald-700 text-slate-200 hover:text-white px-2.5 py-1 rounded-lg font-semibold cursor-pointer shrink-0"
                          >
                            Extinguir
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: SAÚDE & SIGILO CLÍNICO */}
          {activeTab === 'health' && (() => {
            const safeHealth = redactHealthSummaryForViewer(inmate, role);
            return (
            <div className="space-y-4">
              {/* Projeção operacional não-clínica visível para segurança/alojamento */}
              <div className="bg-[#10233f] p-4 rounded-2xl border border-blue-900/50 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <HeartPulse className="w-4 h-4 text-rose-400" />
                    Sinalizadores Operacionais de Custódia (Não-Clínicos)
                  </h3>
                  <span className="text-[10px] px-2 py-0.5 rounded bg-blue-950 border border-blue-800 text-blue-300 font-semibold">
                    {safeHealth.screeningStatusLabel}
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div className="bg-[#0b192c] p-2.5 rounded-xl border border-blue-900/40">
                    <span className="text-slate-400 block text-[10px]">Grupo Sanguíneo</span>
                    <strong className={safeHealth.isClinician ? 'text-rose-400' : 'text-slate-300'}>
                      {safeHealth.bloodTypeDisplay}
                    </strong>
                  </div>
                  <div className="bg-[#0b192c] p-2.5 rounded-xl border border-blue-900/40">
                    <span className="text-slate-400 block text-[10px]">Protocolo Alojamento</span>
                    <strong className={inmate.healthAlerts?.infectiousRisk ? 'text-amber-300' : 'text-emerald-400'}>
                      {safeHealth.isolationProtocolLabel}
                    </strong>
                  </div>
                  <div className="bg-[#0b192c] p-2.5 rounded-xl border border-blue-900/40">
                    <span className="text-slate-400 block text-[10px]">Alergias Sinalizadas</span>
                    <strong className="text-amber-300">
                      {safeHealth.allergyDisplayList.join(', ') || 'Nenhuma'}
                    </strong>
                  </div>
                  <div className="bg-[#0b192c] p-2.5 rounded-xl border border-blue-900/40">
                    <span className="text-slate-400 block text-[10px]">Dieta Operacional</span>
                    <strong className="text-white">
                      {safeHealth.dietDisplayList.join(', ') || 'Comum'}
                    </strong>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] bg-[#0b192c] px-3 py-2 rounded-xl border border-blue-900/40">
                  <span className="text-slate-400">
                    Encaminhamento Clínico:{' '}
                    <strong className="text-sky-300">{safeHealth.referralPriorityLabel}</strong>
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {inmate.healthAlerts?.suicideRisk && (
                      <span className="px-2 py-0.5 rounded bg-rose-950/70 border border-rose-700/60 text-rose-300 text-[10px] font-bold">
                        Vigilância Especial 24h
                      </span>
                    )}
                    {inmate.healthAlerts?.mobilityRestricted && (
                      <span className="px-2 py-0.5 rounded bg-sky-950/70 border border-sky-700/60 text-sky-300 text-[10px] font-bold">
                        Acessibilidade Piso Térreo
                      </span>
                    )}
                    {inmate.admission?.gestanteMes !== undefined && inmate.admission.gestanteMes >= 8 && (
                      <span className="px-2 py-0.5 rounded bg-fuchsia-950/70 border border-fuchsia-700/60 text-fuchsia-300 text-[10px] font-bold">
                        Ala Materno-Infantil Obrigatória
                      </span>
                    )}
                    {inmate.healthAlerts?.hospitalExternoAtivo && (
                      <span className="px-2 py-0.5 rounded bg-violet-950/70 border border-violet-700/60 text-violet-300 text-[10px] font-bold">
                        Internado Hospital Externo
                      </span>
                    )}
                    {inmate.healthAlerts?.restricaoCela && (
                      <span className="px-2 py-0.5 rounded bg-amber-950/70 border border-amber-700/60 text-amber-300 text-[10px] font-bold">
                        Cela: {inmate.healthAlerts.restricaoCela}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {!isHealthSpecialist || clinicalDenied ? (
                <div className="bg-[#10233f] p-5 rounded-2xl border border-amber-700/50 flex items-start gap-3">
                  <Lock className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-amber-300 text-sm">
                      Sigilo Clínico Ativo (Acesso Exclusivo HEALTH_SPECIALIST)
                    </div>
                    <p className="text-slate-300 mt-1">
                      Diagnósticos médicos, patologias crónicas, medicação e notas psiquiátricas permanecem isolados na subcoleção clínica e bloqueados para o perfil{' '}
                      <strong className="text-white">{role}</strong>.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {apiActive && (
                    <form
                      onSubmit={handleSaveClinical}
                      className="bg-[#10233f] p-4 rounded-2xl border border-rose-800/40 space-y-2.5"
                    >
                      <div className="font-bold text-rose-300">Nova Triagem / Avaliação Clínica</div>
                      <input
                        type="text"
                        value={clinDiagnosis}
                        onChange={(e) => setClinDiagnosis(e.target.value)}
                        placeholder="Diagnóstico / Avaliação Clínica *"
                        className="w-full bg-[#0b192c] border border-blue-800 rounded-xl px-3 py-2 text-white"
                        required
                      />
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <select
                          value={clinOutcome}
                          onChange={(e) => setClinOutcome(e.target.value as HealthRecord['triageOutcome'])}
                          className="bg-[#0b192c] border border-blue-800 rounded-xl px-3 py-2 text-white"
                        >
                          <option value="APTO_COMUM">Apto Alojamento Comum</option>
                          <option value="ISOLAMENTO_SANITARIO">Isolamento Sanitário</option>
                          <option value="ENFERMARIA">Enfermaria</option>
                          <option value="HOSPITAL_EXTERNO">Hospital Externo</option>
                        </select>
                        <input
                          type="text"
                          value={clinAllergies}
                          onChange={(e) => setClinAllergies(e.target.value)}
                          placeholder="Alergias (vírgula)"
                          className="bg-[#0b192c] border border-blue-800 rounded-xl px-3 py-2 text-white"
                        />
                        <input
                          type="text"
                          value={clinDiet}
                          onChange={(e) => setClinDiet(e.target.value)}
                          placeholder="Dieta especial (vírgula)"
                          className="bg-[#0b192c] border border-blue-800 rounded-xl px-3 py-2 text-white"
                        />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-4">
                          <label className="flex items-center gap-1.5 cursor-pointer text-slate-200">
                            <input
                              type="checkbox"
                              checked={clinInfectious}
                              onChange={(e) => setClinInfectious(e.target.checked)}
                            />
                            <span>Risco Infeccioso</span>
                          </label>
                          <label className="flex items-center gap-1.5 cursor-pointer text-slate-200">
                            <input
                              type="checkbox"
                              checked={clinSuicide}
                              onChange={(e) => setClinSuicide(e.target.checked)}
                            />
                            <span>Vigilância Psicológica</span>
                          </label>
                        </div>
                        <button
                          type="submit"
                          disabled={busy}
                          className="bg-rose-600 hover:bg-rose-500 text-white font-bold px-4 py-1.5 rounded-xl cursor-pointer"
                        >
                          Gravar Prontuário
                        </button>
                      </div>
                    </form>
                  )}

                  <div className="bg-[#10233f] p-4 rounded-2xl border border-blue-900/50 space-y-2">
                    <div className="font-bold text-slate-200">
                      Prontuário Clínico Isolado ({healthRecords.length})
                    </div>
                    {healthRecords.length === 0 ? (
                      <div className="text-slate-400">
                        Doenças crónicas: {inmate.health.chronicDiseases.join(', ') || 'Nenhuma'} ·{' '}
                        Medicação: {inmate.health.dailyMedication.join(', ') || 'Nenhuma'} ·{' '}
                        Saúde mental: {inmate.health.mentalHealthStatus}
                      </div>
                    ) : (
                      healthRecords.map((hr) => (
                        <div
                          key={hr.recordId}
                          className="bg-[#0b192c] p-3 rounded-xl border border-rose-900/40"
                        >
                          <div className="flex justify-between text-slate-400">
                            <strong className="text-white">{hr.clinicalDiagnosis}</strong>
                            <span>{hr.triageOutcome}</span>
                          </div>
                          <div className="text-[11px] text-slate-400 mt-1">
                            {hr.recordedByName} · {hr.recordedAt}
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  {/* Aptidão Física e Mental para o Trabalho Prisional (Art. 57.º/1/c & Art. 60.º/1-3 Lei 8/08) */}
                  <div className="bg-[#10233f] p-4 rounded-2xl border border-emerald-800/50 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="font-bold text-emerald-300 text-xs">
                          Aptidão Física e Mental para Trabalho Prisional (Art. 57.º/1/c &amp; Art. 60.º)
                        </div>
                        <div className="text-[10px] text-slate-400">
                          Reabilitação recebe apenas o estado de aptidão, restrições funcionais não-clínicas e datas.
                        </div>
                      </div>
                      <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-950 border border-emerald-700 text-emerald-200 font-semibold">
                        {WORK_FITNESS_CONCLUSION_LABELS[inmate.healthAlerts?.workFitness?.status || 'PENDENTE']}
                        {inmate.healthAlerts?.workFitness?.nextReviewAt
                          ? ` · Rev. ${inmate.healthAlerts.workFitness.nextReviewAt}`
                          : ''}
                      </span>
                    </div>

                    <form onSubmit={handleSaveWorkFitness} className="space-y-2.5">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <div>
                          <label className="text-[10px] text-slate-400 block mb-0.5">
                            Data da Avaliação *
                          </label>
                          <input
                            type="date"
                            value={wfEvalDate}
                            onChange={(e) => setWfEvalDate(e.target.value)}
                            className="w-full bg-[#0b192c] border border-blue-800 rounded-xl px-3 py-1.5 text-white text-xs"
                            required
                          />
                        </div>
                        <div>
                          <label className="text-[10px] text-slate-400 block mb-0.5">
                            Próxima Revisão Médica *
                          </label>
                          <input
                            type="date"
                            value={wfNextReview}
                            onChange={(e) => setWfNextReview(e.target.value)}
                            className="w-full bg-[#0b192c] border border-blue-800 rounded-xl px-3 py-1.5 text-white text-xs"
                            required
                          />
                        </div>
                        <div>
                          <label className="text-[10px] text-slate-400 block mb-0.5">
                            Conclusão Clínica *
                          </label>
                          <select
                            value={wfConclusion}
                            onChange={(e) => setWfConclusion(e.target.value as WorkFitnessConclusion)}
                            className="w-full bg-[#0b192c] border border-blue-800 rounded-xl px-3 py-1.5 text-white text-xs"
                          >
                            <option value="APTO">Apto para Trabalho</option>
                            <option value="APTO_COM_RESTRICOES">Apto com Restrições Funcionais</option>
                            <option value="INAPTO_TEMPORARIO">Inapto Temporário</option>
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={wfRestrictions}
                          onChange={(e) => setWfRestrictions(e.target.value)}
                          placeholder="Restrições funcionais não-clínicas (ex: sem esforço físico pesado)"
                          className="w-full bg-[#0b192c] border border-blue-800 rounded-xl px-3 py-1.5 text-white text-xs"
                        />
                        <input
                          type="text"
                          value={wfJustification}
                          onChange={(e) => setWfJustification(e.target.value)}
                          placeholder="Justificação clínica confidencial (sigilo médico)"
                          className="w-full bg-[#0b192c] border border-blue-800 rounded-xl px-3 py-1.5 text-white text-xs"
                        />
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="flex items-center gap-1.5 cursor-pointer text-[11px] text-fuchsia-200">
                          <input
                            type="checkbox"
                            checked={wfPregnancyProt}
                            disabled={inmate.profile.gender === 'M'}
                            onChange={(e) => setWfPregnancyProt(e.target.checked)}
                          />
                          <span>
                            Proteção legal gravidez / puerpério (Art. 60.º n.º 1-3 — oculta causa na Reabilitação)
                          </span>
                        </label>
                        <button
                          type="submit"
                          disabled={busy}
                          className="bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold px-3.5 py-1.5 rounded-xl text-xs cursor-pointer"
                        >
                          Registar Aptidão
                        </button>
                      </div>
                    </form>

                    {workFitnessRecords.length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Histórico de Avaliações Laborais ({workFitnessRecords.length})
                        </div>
                        {workFitnessRecords.map((wf) => (
                          <div
                            key={wf.id}
                            className="bg-[#0b192c] p-2.5 rounded-xl border border-emerald-900/40 text-[11px] space-y-0.5"
                          >
                            <div className="flex flex-wrap justify-between gap-2 text-white font-semibold">
                              <span>
                                {WORK_FITNESS_CONCLUSION_LABELS[wf.conclusion]}
                                {wf.pregnancyPuerperiumProtection ? ' · [Proteção Materna Sigilosa]' : ''}
                              </span>
                              <span className="text-slate-400 font-mono">
                                Aval.: {wf.evaluatedAt} · Próx. rev.: {wf.nextReviewAt}
                              </span>
                            </div>
                            {wf.functionalRestrictions && (
                              <div className="text-emerald-200">
                                Restrições funcionais: {wf.functionalRestrictions}
                              </div>
                            )}
                            {wf.clinicalJustification && (
                              <div className="text-slate-400">
                                Nota clínica (sigilo): {wf.clinicalJustification}
                              </div>
                            )}
                            <div className="text-[10px] text-slate-500">
                              {wf.recordedByName} · v{wf.version}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Acompanhamento Clínico Prioritário — Grupos Vulneráveis (Sigilo Estrito) */}
                  <div className="bg-[#10233f] p-4 rounded-2xl border border-fuchsia-800/50 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="font-bold text-fuchsia-300 text-xs">
                          Acompanhamento Clínico Prioritário — Grupos Vulneráveis (Sigilo Estrito)
                        </div>
                        <div className="text-[10px] text-slate-400">
                          Invisível fora do perfil HEALTH_SPECIALIST · Dec. Exec. n.º 225/19 (psiquiatria distinta de internamento externo).
                        </div>
                      </div>
                      {pfEditingId && (
                        <button
                          type="button"
                          onClick={() => {
                            setPfEditingId(null);
                            setPfReferral('');
                            setPfNotes('');
                          }}
                          className="text-[10px] text-slate-300 hover:text-white underline cursor-pointer"
                        >
                          Cancelar edição
                        </button>
                      )}
                    </div>

                    <form onSubmit={handleSavePriorityFollowUp} className="space-y-2.5">
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                        <div>
                          <label className="text-[10px] text-slate-400 block mb-0.5">Grupo *</label>
                          <select
                            value={pfCategory}
                            onChange={(e) => setPfCategory(e.target.value as PriorityFollowUpCategory)}
                            className="w-full bg-[#0b192c] border border-blue-800 rounded-xl px-2.5 py-1.5 text-white text-xs"
                          >
                            {Object.entries(PRIORITY_FOLLOWUP_CATEGORY_LABELS).map(([k, lbl]) => (
                              <option key={k} value={k}>
                                {lbl}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="text-[10px] text-slate-400 block mb-0.5">Prioridade *</label>
                          <select
                            value={pfPriority}
                            onChange={(e) => setPfPriority(e.target.value as PriorityFollowUpLevel)}
                            className="w-full bg-[#0b192c] border border-blue-800 rounded-xl px-2.5 py-1.5 text-white text-xs"
                          >
                            {Object.entries(PRIORITY_FOLLOWUP_LEVEL_LABELS).map(([k, lbl]) => (
                              <option key={k} value={k}>
                                {lbl}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="text-[10px] text-slate-400 block mb-0.5">
                            Próxima Avaliação *
                          </label>
                          <input
                            type="date"
                            value={pfNextEval}
                            onChange={(e) => setPfNextEval(e.target.value)}
                            className="w-full bg-[#0b192c] border border-blue-800 rounded-xl px-2.5 py-1.5 text-white text-xs"
                            required
                          />
                        </div>
                        <div>
                          <label className="text-[10px] text-slate-400 block mb-0.5">Estado *</label>
                          <select
                            value={pfStatus}
                            onChange={(e) => setPfStatus(e.target.value as PriorityFollowUpStatus)}
                            className="w-full bg-[#0b192c] border border-blue-800 rounded-xl px-2.5 py-1.5 text-white text-xs"
                          >
                            {Object.entries(PRIORITY_FOLLOWUP_STATUS_LABELS).map(([k, lbl]) => (
                              <option key={k} value={k}>
                                {lbl}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {pfCategory === 'PSIQUIATRICO' && (
                        <div className="bg-violet-950/50 border border-violet-700/60 rounded-xl px-3 py-1.5 text-[10px] text-violet-200">
                          Dec. Exec. n.º 225/19: este registo identifica acompanhamento psiquiátrico clínico na unidade, distinto de internamento hospitalar externo.
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={pfReferral}
                          onChange={(e) => setPfReferral(e.target.value)}
                          placeholder="Encaminhamento clínico (ex: Psiquiatria / Obstetrícia)"
                          className="w-full bg-[#0b192c] border border-blue-800 rounded-xl px-3 py-1.5 text-white text-xs"
                        />
                        <input
                          type="text"
                          value={pfNotes}
                          onChange={(e) => setPfNotes(e.target.value)}
                          placeholder="Notas clínicas confidenciais (sigilo médico)"
                          className="w-full bg-[#0b192c] border border-blue-800 rounded-xl px-3 py-1.5 text-white text-xs"
                        />
                      </div>

                      <div className="flex justify-end">
                        <button
                          type="submit"
                          disabled={busy}
                          className="bg-fuchsia-700 hover:bg-fuchsia-600 disabled:opacity-50 text-white font-bold px-3.5 py-1.5 rounded-xl text-xs cursor-pointer"
                        >
                          {pfEditingId ? 'Atualizar Acompanhamento' : 'Registar Acompanhamento Prioritário'}
                        </button>
                      </div>
                    </form>

                    {priorityFollowUps.length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        {priorityFollowUps.map((pf) => (
                          <div
                            key={pf.id}
                            className="bg-[#0b192c] p-2.5 rounded-xl border border-fuchsia-900/40 text-[11px] space-y-1"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="text-white font-semibold">
                                {PRIORITY_FOLLOWUP_CATEGORY_LABELS[pf.category]} ·{' '}
                                <span className="text-fuchsia-300">
                                  {PRIORITY_FOLLOWUP_LEVEL_LABELS[pf.priority]}
                                </span>{' '}
                                · <span className="text-slate-300">{PRIORITY_FOLLOWUP_STATUS_LABELS[pf.status]}</span>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="text-slate-400 font-mono text-[10px]">
                                  Próx.: {pf.nextEvaluationAt}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPfEditingId(pf.id);
                                    setPfCategory(pf.category);
                                    setPfPriority(pf.priority);
                                    setPfNextEval(pf.nextEvaluationAt);
                                    setPfStatus(pf.status);
                                    setPfReferral(pf.referral || '');
                                    setPfNotes(pf.clinicalNotes || '');
                                  }}
                                  className="bg-blue-700 hover:bg-blue-600 text-white px-2 py-0.5 rounded text-[10px] cursor-pointer"
                                >
                                  Editar
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPfExpandedHistoryId((cur) => (cur === pf.id ? null : pf.id))
                                  }
                                  className="text-slate-300 hover:text-white underline text-[10px] cursor-pointer"
                                >
                                  Histórico ({pf.history.length})
                                </button>
                              </div>
                            </div>
                            {pf.referral && (
                              <div className="text-sky-300">Encaminhamento: {pf.referral}</div>
                            )}
                            {pf.clinicalNotes && (
                              <div className="text-slate-400">Notas: {pf.clinicalNotes}</div>
                            )}
                            {pfExpandedHistoryId === pf.id && pf.history.length > 0 && (
                              <div className="mt-1.5 pt-1.5 border-t border-fuchsia-950/60 space-y-1">
                                {pf.history.map((h, idx) => (
                                  <div key={`${pf.id}-h-${idx}`} className="text-[10px] text-slate-400">
                                    • {h.at.slice(0, 16).replace('T', ' ')} · {h.recordedByName} ·{' '}
                                    {PRIORITY_FOLLOWUP_LEVEL_LABELS[h.priority]} ·{' '}
                                    {PRIORITY_FOLLOWUP_STATUS_LABELS[h.status]} · Próx.: {h.nextEvaluationAt}
                                    {h.clinicalNotes ? ` · ${h.clinicalNotes}` : ''}
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {clinicalTriages.length > 0 && (
                    <div className="bg-[#10233f] p-4 rounded-2xl border border-blue-900/50 space-y-2">
                      <div className="font-bold text-amber-300 text-xs">
                        Triagens de Entrada 72h ({clinicalTriages.length})
                      </div>
                      {clinicalTriages.map((tri) => (
                        <div
                          key={tri.id}
                          className="bg-[#0b192c] p-2.5 rounded-xl border border-blue-900/40 text-[11px] flex flex-wrap justify-between gap-2"
                        >
                          <span className="text-white font-semibold">
                            {tri.status} {tri.triageOutcome ? `(${tri.triageOutcome})` : ''} · TA{' '}
                            {tri.sinaisVitais?.pressaoArterial || '—'} · Temp{' '}
                            {tri.sinaisVitais?.temperaturaC || '—'}
                          </span>
                          <span className="text-slate-400">
                            {tri.concluidaEm
                              ? tri.concluidaEm.slice(0, 16).replace('T', ' ')
                              : `Prazo ${tri.prazo72hAt.slice(0, 16).replace('T', ' ')}`}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {clinicalConsults.length > 0 && (
                    <div className="bg-[#10233f] p-4 rounded-2xl border border-blue-900/50 space-y-2">
                      <div className="font-bold text-rose-300 text-xs">
                        Consultas Clínicas Imutáveis ({clinicalConsults.length}) &amp; Prescrições ({clinicalPrescriptions.length})
                      </div>
                      {clinicalConsults.map((c) => (
                        <div
                          key={c.id}
                          className="bg-[#0b192c] p-2.5 rounded-xl border border-rose-900/40 text-[11px] space-y-0.5"
                        >
                          <div className="flex justify-between text-white font-semibold">
                            <span>
                              {c.tipoAtendimento} — {c.diagnostico}
                            </span>
                            <span className="text-slate-400">
                              {c.atendimentoAt.slice(0, 16).replace('T', ' ')}
                            </span>
                          </div>
                          <div className="text-slate-400">
                            Queixa: {c.queixa} | Exame: {c.exameObjetivo}
                            {c.conduta ? ` | Conduta: ${c.conduta}` : ''}
                          </div>
                        </div>
                      ))}
                      {clinicalPrescriptions.length > 0 && (
                        <div className="pt-1 space-y-1">
                          {clinicalPrescriptions.map((pr) => (
                            <div
                              key={pr.id}
                              className="bg-[#081220] px-2.5 py-1.5 rounded-lg border border-blue-900/30 flex justify-between text-[11px]"
                            >
                              <span className="text-slate-200">
                                {pr.medicamento} {pr.dosagem} · {pr.posologia}
                              </span>
                              <span className="text-emerald-300 font-semibold">
                                {pr.farmaciaEstado}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {isolationHealthTasks.length > 0 && (
                    <div className="bg-[#10233f] p-4 rounded-2xl border border-rose-700/50 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <div className="font-bold text-rose-200">
                          Assistência Diária Obrigatória em Isolamento (Art. 135.º NEP · {isolationHealthTasks.length})
                        </div>
                        <div className="flex items-center gap-1.5">
                          <select
                            value={isoAssistType}
                            onChange={(e) =>
                              setIsoAssistType(
                                e.target.value as 'AVALIACAO_MEDICA' | 'MEDICACAO' | 'AMBOS'
                              )
                            }
                            aria-label="Tipo de assistência diária"
                            className="bg-[#0b192c] border border-rose-700/60 rounded-lg px-2 py-1 text-[11px] text-white"
                          >
                            <option value="AMBOS">Avaliação + Medicação</option>
                            <option value="AVALIACAO_MEDICA">Avaliação Médica</option>
                            <option value="MEDICACAO">Medicação</option>
                          </select>
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={isoAssistMed}
                          onChange={(e) => setIsoAssistMed(e.target.value)}
                          placeholder="Medicação administrada (opcional)"
                          className="w-full bg-[#0b192c] border border-blue-900 rounded-lg px-2.5 py-1.5 text-[11px] text-white"
                        />
                        <input
                          type="text"
                          value={isoAssistObs}
                          onChange={(e) => setIsoAssistObs(e.target.value)}
                          placeholder="Observação clínica (sigilo médico)"
                          className="w-full bg-[#0b192c] border border-blue-900 rounded-lg px-2.5 py-1.5 text-[11px] text-white"
                        />
                      </div>
                      <div className="space-y-1.5">
                        {isolationHealthTasks.map((t) => (
                          <div
                            key={t.taskId}
                            className="bg-[#0b192c] border border-blue-900/40 rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                          >
                            <div>
                              <strong className="text-white font-mono">
                                {t.caseNumber} · Dia {t.diaNumero} ({t.dataPrevista})
                              </strong>
                              {t.status === 'REALIZADA' && (
                                <div className="text-emerald-300 text-[10px]">
                                  {t.tipoAssistencia} · {t.profissionalNome} ·{' '}
                                  {t.assistenciaAt?.slice(0, 16).replace('T', ' ')}
                                  {t.medicacaoAdministrada ? ` · Med.: ${t.medicacaoAdministrada}` : ''}
                                  {t.observacaoClinica ? ` · ${t.observacaoClinica}` : ''}
                                </div>
                              )}
                            </div>
                            {t.status === 'PENDENTE' ? (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={async () => {
                                  if (!apiActive) {
                                    const res = pnapStore.recordIsolationHealthTaskOffline(
                                      currentUser,
                                      t.taskId,
                                      {
                                        tipoAssistencia: isoAssistType,
                                        medicacaoAdministrada: isoAssistMed.trim() || undefined,
                                        observacaoClinica: isoAssistObs.trim() || undefined
                                      }
                                    );
                                    setFeedback({ type: res.success ? 'ok' : 'err', text: res.message });
                                    if (res.success && res.task) {
                                      setIsolationHealthTasks((prev) =>
                                        prev.map((x) => (x.taskId === res.task!.taskId ? res.task! : x))
                                      );
                                      setIsoAssistMed('');
                                      setIsoAssistObs('');
                                    }
                                    return;
                                  }
                                  setBusy(true);
                                  try {
                                    const res = await recordIsolationHealthTaskViaApi(t.taskId, {
                                      tipoAssistencia: isoAssistType,
                                      medicacaoAdministrada: isoAssistMed.trim() || undefined,
                                      observacaoClinica: isoAssistObs.trim() || undefined
                                    });
                                    setIsolationHealthTasks((prev) =>
                                      prev.map((x) => (x.taskId === res.task.taskId ? res.task : x))
                                    );
                                    pnapStore.upsertIsolationHealthTasks([res.task]);
                                    setIsoAssistMed('');
                                    setIsoAssistObs('');
                                    setFeedback({ type: 'ok', text: 'Assistência diária registada.' });
                                  } catch (err) {
                                    handleError(err, 'Erro ao registar assistência em isolamento.');
                                  } finally {
                                    setBusy(false);
                                  }
                                }}
                                className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-3 py-1 rounded-lg text-[10px] cursor-pointer disabled:opacity-50"
                              >
                                Registar Assistência
                              </button>
                            ) : (
                              <span className="text-[10px] font-bold bg-emerald-950 text-emerald-300 border border-emerald-700 px-2 py-0.5 rounded">
                                REALIZADA
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
            );
          })()}

          {/* TAB 4: REABILITAÇÃO & MOVIMENTAÇÕES INTERNAS / TEMPORÁRIAS */}
          {activeTab === 'rehabilitation' && (
            <div className="space-y-4">
              {(() => {
                const currentAdm = furAdmissions[0];
                const currentInternamentoId = currentAdm?.admissionId || inmate.admission?.admissionId;
                const obsMetrics = currentAdm ? computeObservationMetrics(currentAdm) : null;
                const currentPlans = rehabPlans.filter(
                  (p) => !currentInternamentoId || p.internamentoId === currentInternamentoId
                );
                const historicalPlans = rehabPlans.filter(
                  (p) => currentInternamentoId && p.internamentoId !== currentInternamentoId
                );
                const currentEdus = rehabEducations.filter(
                  (e) => !currentInternamentoId || e.internamentoId === currentInternamentoId
                );
                const currentWorks = rehabWorks.filter(
                  (w) => !currentInternamentoId || w.internamentoId === currentInternamentoId
                );
                const currentOpinions = rehabOpinions.filter(
                  (o) => !currentInternamentoId || o.internamentoId === currentInternamentoId
                );
                const activePlan = currentPlans[0];
                const totalPeculioKz = currentWorks.reduce(
                  (acc, w) => acc + Number(w.remuneracaoPeculio || 0),
                  0
                );
                const hasAnyPlan = Boolean(activePlan || inmate.admission?.triageIndividualPlanRef);

                return (
                  <div className="bg-[#10233f] p-4 rounded-2xl border border-emerald-900/50 space-y-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-white flex items-center gap-2">
                        <GraduationCap className="w-4 h-4 text-emerald-400" />
                        Reabilitação Integrada na FUR (Ciclo {currentInternamentoId || 'Atual'})
                      </h3>
                      {!hasAnyPlan ? (
                        <span className="text-[11px] bg-amber-950/70 text-amber-300 border border-amber-700/60 px-2.5 py-0.5 rounded-lg font-semibold">
                          Sem PIR/PIA (pendente · não bloqueia movimentações/licenças)
                        </span>
                      ) : (
                        <span className="text-[11px] bg-emerald-950/70 text-emerald-300 border border-emerald-700/60 px-2.5 py-0.5 rounded-lg font-mono">
                          {activePlan
                            ? `${activePlan.tipo} ${activePlan.planNumber} · v${activePlan.version} (${activePlan.estado})`
                            : inmate.admission?.triageIndividualPlanRef}
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 bg-[#0b192c] p-3 rounded-xl border border-blue-900/50">
                      <div>
                        <div className="text-[10px] text-slate-400">Observação (30d)</div>
                        <div className="text-white font-semibold mt-0.5">
                          {obsMetrics
                            ? `${obsMetrics.daysElapsed}d · ${
                                obsMetrics.isConcluded
                                  ? 'Acta Concluída'
                                  : obsMetrics.hasAuthorizedExtension
                                  ? 'Prorrogada SP'
                                  : 'Em Curso'
                              }`
                            : 'Sem registo ativo'}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-400">Recomendação Técnica (Não Auto-Aloca)</div>
                        <div className="text-emerald-300 font-semibold mt-0.5">
                          {currentAdm?.rehabilitationIntake?.familiaDelitiva
                            ? resolveTechnicalBlockRecommendation(
                                currentAdm.rehabilitationIntake.familiaDelitiva
                              ).label
                            : inmate.rehabilitation.recommendedBlockTechnical || 'A definir'}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-400">Pecúlio Laboral Acumulado</div>
                        <div className="text-emerald-300 font-mono font-bold mt-0.5 tabular-nums">
                          {Number(inmate.rehabilitation.totalPeculioKz ?? totalPeculioKz).toLocaleString('pt-AO')} Kz
                        </div>
                      </div>
                    </div>

                    {activePlan && (
                      <div className="bg-[#0b192c] p-3 rounded-xl border border-blue-900/50 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <strong className="text-emerald-300">
                            {activePlan.tipo} {activePlan.planNumber} · Regime {activePlan.regimeProposto}
                          </strong>
                          <span className="text-[10px] text-slate-400">
                            {activePlan.versoes.length} versão(ões) registada(s)
                          </span>
                        </div>
                        <div className="text-slate-200">
                          Escolaridade: {activePlan.escolaridade} · Formação: {activePlan.formacao} · Trabalho:{' '}
                          {activePlan.trabalho}
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      <div className="bg-[#0b192c] p-3 rounded-xl border border-blue-900/40 space-y-1">
                        <div className="text-[11px] font-bold text-blue-300">
                          Ensino & Formação ({currentEdus.length})
                        </div>
                        {currentEdus.length === 0 ? (
                          <div className="text-[11px] text-slate-400">Sem matrículas no ciclo atual.</div>
                        ) : (
                          currentEdus.map((e) => (
                            <div key={e.id} className="text-[11px] text-slate-200">
                              • <strong>{e.curso}</strong> ({MODALIDADE_ENSINO_LABELS[e.modalidade]}) ·{' '}
                              {e.assiduidadePercent}% · {e.estado}
                              {e.prioridadeAplicada && (
                                <span className="ml-1 text-amber-300">[Prioritário]</span>
                              )}
                            </div>
                          ))
                        )}
                      </div>

                      <div className="bg-[#0b192c] p-3 rounded-xl border border-blue-900/40 space-y-1">
                        <div className="text-[11px] font-bold text-blue-300">
                          Trabalho & Oficinas ({currentWorks.length})
                        </div>
                        {currentWorks.length === 0 ? (
                          <div className="text-[11px] text-slate-400">Sem atividades laborais no ciclo atual.</div>
                        ) : (
                          currentWorks.map((w) => (
                            <div key={w.id} className="text-[11px] text-slate-200">
                              • <strong>{w.atividade}</strong> ({w.entidade}) ·{' '}
                              {w.remuneracaoPeculio.toLocaleString('pt-AO')} Kz · {w.estado}
                            </div>
                          ))
                        )}
                      </div>
                    </div>

                    {currentOpinions.length > 0 && (
                      <div className="bg-[#0b192c] p-3 rounded-xl border border-blue-900/40 space-y-1">
                        <div className="text-[11px] font-bold text-teal-300">
                          Pareceres Técnicos — Informativos / Não Vinculativos ({currentOpinions.length})
                        </div>
                        {currentOpinions.slice(0, 3).map((op) => (
                          <div key={op.id} className="text-[11px] text-slate-200">
                            • <strong className="font-mono">{op.parecerNumber}</strong> ({op.estado}):{' '}
                            {op.evolucao}
                          </div>
                        ))}
                      </div>
                    )}

                    {historicalPlans.length > 0 && (
                      <div className="bg-[#081322] p-2.5 rounded-xl border border-slate-800 space-y-1">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Histórico de Ciclos Anteriores ({historicalPlans.length} PIR/PIA preservados)
                        </div>
                        {historicalPlans.map((hp) => (
                          <div key={hp.id} className="text-[11px] text-slate-400">
                            • Ciclo {hp.internamentoId}: {hp.tipo} {hp.planNumber} (v{hp.version} · {hp.estado})
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Projeção Sanitizada de Aptidão Médica Laboral (Art. 57.º/60.º — zero diagnósticos/sigilo) */}
                    {(() => {
                      const wfProj = inmate.healthAlerts?.workFitness;
                      const wfStatus = wfProj?.status || 'PENDENTE';
                      const wfOverdue = Boolean(
                        wfProj?.nextReviewAt && wfProj.nextReviewAt.slice(0, 10) < todayIsoDate()
                      );
                      return (
                        <div className="bg-[#0b192c] p-3 rounded-xl border border-emerald-800/50 space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11px] font-bold text-emerald-300">
                              Aptidão Médica Laboral (Projeção Sanitizada — Art. 57.º/60.º)
                            </span>
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                                wfStatus === 'APTO'
                                  ? 'bg-emerald-950 text-emerald-300 border-emerald-700'
                                  : wfStatus === 'APTO_COM_RESTRICOES'
                                  ? 'bg-amber-950 text-amber-300 border-amber-700'
                                  : wfStatus === 'INAPTO_TEMPORARIO'
                                  ? 'bg-rose-950 text-rose-300 border-rose-700'
                                  : 'bg-slate-900 text-slate-300 border-slate-700'
                              }`}
                            >
                              {WORK_FITNESS_CONCLUSION_LABELS[wfStatus]}
                              {wfOverdue ? ' · REVISÃO VENCIDA' : ''}
                            </span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                            <div>
                              <span className="text-slate-400">Restrições funcionais: </span>
                              <span className="text-slate-200">
                                {wfProj?.functionalRestrictions || 'Nenhuma registada'}
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-400">Data avaliação: </span>
                              <span className="text-slate-200 font-mono">
                                {wfProj?.evaluatedAt || 'Pendente'}
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-400">Próxima revisão: </span>
                              <span
                                className={`font-mono ${
                                  wfOverdue ? 'text-rose-300 font-bold' : 'text-slate-200'
                                }`}
                              >
                                {wfProj?.nextReviewAt || '—'}
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                );
              })()}

              <div className="bg-[#10233f] p-4 rounded-2xl border border-blue-900/50 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <GraduationCap className="w-4 h-4 text-emerald-400" />
                    Classificação Criminológica, Regime & Alojamento
                  </h3>
                  {(canRehab || canPenalControl) && (
                    <button
                      type="button"
                      disabled={!furCapabilities.canMoveInternal}
                      title={
                        furCapabilities.canMoveInternal
                          ? undefined
                          : furCapabilities.blockedActionReason || undefined
                      }
                      onClick={() => setShowRegimePanel((prev) => !prev)}
                      className="bg-blue-700 hover:bg-blue-600 disabled:opacity-45 disabled:cursor-not-allowed text-white text-[11px] font-semibold px-3 py-1.5 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {showRegimePanel ? 'Fechar Regime' : 'Alterar Regime'}
                    </button>
                  )}
                </div>
                {!furCapabilities.canMoveInternal && (canRehab || canPenalControl) && (
                  <div className="bg-rose-950/60 border border-rose-700/60 rounded-xl px-3 py-2 text-[11px] text-rose-200 flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                    <span>{furCapabilities.blockedActionReason}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                  <div>
                    <span className="text-slate-400">Regime Prisional: </span>
                    <strong className="text-white">{PRISON_REGIME_LABELS[currentRegime]}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400">Parecer Técnico: </span>
                    <strong className="text-emerald-300">
                      {inmate.rehabilitation.rehabOpinion || 'PENDENTE'}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-400">Alojamento Atual: </span>
                    <strong className="text-blue-200 font-mono tabular-nums">
                      {resolveLocationDisplay(inmate).label}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-400">Ofício / Trabalho: </span>
                    <strong className="text-white">
                      {inmate.rehabilitation.jobAssignment || 'Sem atribuição'}
                    </strong>
                  </div>
                  <div className="md:col-span-2">
                    <span className="text-slate-400">Conduta & Mérito: </span>
                    <strong className="text-blue-300 tabular-nums">
                      {inmate.rehabilitation.conductClassification} ({inmate.rehabilitation.meritPoints} pts) · Risco{' '}
                      {inmate.rehabilitation.riskLevel || 'MEDIO'}
                    </strong>
                  </div>
                </div>

                {/* Painel Inline de Alteração de Regime Prisional (Art. 62.º–71.º Lei 8/08) */}
                {showRegimePanel && (canRehab || canPenalControl) && (
                  <form
                    onSubmit={handleExecuteRegimeChange}
                    className="p-3.5 rounded-xl bg-[#0b192c] border border-blue-700/60 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-blue-200">
                        Alteração de Regime Prisional (Art. 62.º–71.º Lei 8/08)
                      </span>
                      <span className="text-[11px] text-slate-400 tabular-nums">
                        Atual: {PRISON_REGIME_LABELS[currentRegime]}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <select
                        value={targetRegime}
                        onChange={(e) => setTargetRegime(e.target.value as PrisonRegime)}
                        aria-label="Novo Regime Prisional"
                        className="bg-[#10233f] border border-blue-800 rounded-xl px-2.5 py-2 text-white"
                      >
                        {PRISON_REGIME_ORDER.map((r) => (
                          <option key={r} value={r}>
                            {PRISON_REGIME_LABELS[r]}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={regimeDispatchRef}
                        onChange={(e) => setRegimeDispatchRef(e.target.value)}
                        placeholder="Ref. Despacho Diretor / Conselho *"
                        className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white font-mono"
                        required
                      />
                      <input
                        type="text"
                        value={regimeReason}
                        onChange={(e) => setRegimeReason(e.target.value)}
                        placeholder="Fundamentação da alteração"
                        className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
                      />
                    </div>
                    {!regimeEligibility.allowed && (
                      <div className="p-2.5 rounded-lg bg-rose-950/70 border border-rose-700/60 text-rose-200 text-[11px] space-y-1">
                        {regimeEligibility.blockedReasons.map((reason, idx) => (
                          <div key={idx}>• {reason}</div>
                        ))}
                      </div>
                    )}
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowRegimePanel(false)}
                        className="bg-slate-800 hover:bg-slate-700 text-slate-300 px-3 py-1.5 rounded-xl cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        disabled={busy || !regimeEligibility.allowed || !regimeDispatchRef.trim()}
                        className="bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-semibold px-4 py-1.5 rounded-xl cursor-pointer"
                      >
                        Confirmar Alteração de Regime
                      </button>
                    </div>
                  </form>
                )}

                {canRehab && (
                  <form onSubmit={handleSaveRehab} className="pt-3 border-t border-blue-900/50 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                      <select
                        value={rehabRisk}
                        onChange={(e) =>
                          setRehabRisk(e.target.value as NonNullable<Inmate['rehabilitation']['riskLevel']>)
                        }
                        aria-label="Nível de Risco"
                        className="bg-[#0b192c] border border-blue-800 rounded-xl px-2.5 py-2 text-white"
                      >
                        <option value="BAIXO">Risco BAIXO</option>
                        <option value="MEDIO">Risco MEDIO</option>
                        <option value="ALTO">Risco ALTO</option>
                        <option value="MAXIMO">Risco MAXIMO</option>
                      </select>
                      <select
                        value={rehabConduct}
                        onChange={(e) =>
                          setRehabConduct(e.target.value as Inmate['rehabilitation']['conductClassification'])
                        }
                        aria-label="Classificação de Conduta"
                        className="bg-[#0b192c] border border-blue-800 rounded-xl px-2.5 py-2 text-white"
                      >
                        <option value="MUITO_BOM">Conduta MUITO BOM</option>
                        <option value="BOM">Conduta BOM</option>
                        <option value="REGULAR">Conduta REGULAR</option>
                        <option value="MAU">Conduta MAU</option>
                      </select>
                      <select
                        value={rehabOpinion}
                        onChange={(e) =>
                          setRehabOpinion(e.target.value as 'FAVORAVEL' | 'NEUTRO' | 'DESFAVORAVEL')
                        }
                        aria-label="Parecer de Reabilitação"
                        className="bg-[#0b192c] border border-blue-800 rounded-xl px-2.5 py-2 text-white"
                      >
                        <option value="FAVORAVEL">Parecer: Favorável</option>
                        <option value="NEUTRO">Parecer: Neutro</option>
                        <option value="DESFAVORAVEL">Parecer: Desfavorável</option>
                      </select>
                      <input
                        type="text"
                        value={rehabJob}
                        onChange={(e) => setRehabJob(e.target.value)}
                        placeholder="Ofício / Trabalho"
                        className="bg-[#0b192c] border border-blue-800 rounded-xl px-3 py-2 text-white"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <select
                        value={rehabTargetCell}
                        onChange={(e) => setRehabTargetCell(e.target.value)}
                        aria-label="Cela de Destino Compatível"
                        className="bg-[#0b192c] border border-blue-800 rounded-xl px-3 py-2 text-white font-mono tabular-nums"
                      >
                        <option value="">
                          Manter cela atual ({compatibleCellResult.compatibleCells.length} compatíveis ·{' '}
                          {compatibleCellResult.blockedCount} bloqueadas)
                        </option>
                        {compatibleCellResult.compatibleCells.map((cell) => (
                          <option key={cell.cellId} value={cell.cellId}>
                            {cell.pavilionName} · {cell.blockName} ({BLOCO_FAMILIA_LABELS[cell.blockCrimeFamily]}) ·{' '}
                            {cell.cellCode} ({cell.occupancyBadge}
                            {cell.isAtOrOverCapacity ? ' · LOTAÇÃO' : ''})
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={rehabOpinionNotes}
                        onChange={(e) => setRehabOpinionNotes(e.target.value)}
                        placeholder="Notas do parecer técnico / Plano Individual"
                        className="bg-[#0b192c] border border-blue-800 rounded-xl px-3 py-2 text-white"
                      />
                    </div>

                    {selectedCellOption?.isAtOrOverCapacity && (
                      <div className="p-2 rounded-xl bg-amber-950/70 border border-amber-600/60 text-amber-200 text-[11px] tabular-nums">
                        Alerta de Sobrelotação: {selectedCellOption.capacityAlert}
                      </div>
                    )}

                    {/* Incompatibilidades Ativas (Coarguidos & Inimigos Declarados — Regra 5 NEP) */}
                    <div className="p-3 rounded-xl bg-[#0b192c] border border-blue-900/60 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-slate-200">
                          Incompatibilidades Ativas na Unidade (Regra 5 NEP · Celas e Pavilhões)
                        </span>
                        <input
                          type="text"
                          value={incompSearch}
                          onChange={(e) => setIncompSearch(e.target.value)}
                          placeholder="Filtrar reclusos da unidade..."
                          className="bg-[#10233f] border border-blue-800 rounded-lg px-2.5 py-1 text-[11px] text-white"
                        />
                      </div>
                      <div className="max-h-36 overflow-y-auto divide-y divide-blue-950">
                        {unitInmates
                          .filter((other) => other.inmateId !== inmate.inmateId)
                          .filter((other) => {
                            if (!incompSearch.trim()) return true;
                            const q = incompSearch.toLowerCase();
                            return (
                              other.profile.fullName.toLowerCase().includes(q) ||
                              other.profile.matricula.toLowerCase().includes(q)
                            );
                          })
                          .slice(0, 20)
                          .map((other) => {
                            const isCo = coarguidosIds.includes(other.inmateId);
                            const isIn = inimigosDeclaradosIds.includes(other.inmateId);
                            return (
                              <div
                                key={other.inmateId}
                                className="py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                              >
                                <span className="text-slate-200 truncate">
                                  {other.profile.fullName}{' '}
                                  <span className="text-slate-400 font-mono tabular-nums">
                                    · {other.profile.matricula}
                                  </span>
                                </span>
                                <div className="flex items-center gap-3 shrink-0">
                                  <label className="flex items-center gap-1 text-blue-300 cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={isCo}
                                      onChange={(e) =>
                                        setCoarguidosIds((prev) =>
                                          e.target.checked
                                            ? [...prev, other.inmateId]
                                            : prev.filter((id) => id !== other.inmateId)
                                        )
                                      }
                                    />
                                    <span>Coarguido</span>
                                  </label>
                                  <label className="flex items-center gap-1 text-rose-300 cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={isIn}
                                      onChange={(e) =>
                                        setInimigosDeclaradosIds((prev) =>
                                          e.target.checked
                                            ? [...prev, other.inmateId]
                                            : prev.filter((id) => id !== other.inmateId)
                                        )
                                      }
                                    />
                                    <span>Inimigo</span>
                                  </label>
                                </div>
                              </div>
                            );
                          })}
                        {unitInmates.filter((other) => other.inmateId !== inmate.inmateId).length === 0 && (
                          <div className="py-2 text-slate-400">Sem outros reclusos carregados nesta unidade.</div>
                        )}
                      </div>
                    </div>

                    {isYoungAdult16To20 && canOverrideSecurity && (
                      <div className="p-2.5 rounded-xl bg-amber-950/40 border border-amber-700/50 space-y-2">
                        <label className="flex items-center gap-1.5 text-amber-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={youngAdultOverride}
                            onChange={(e) => setYoungAdultOverride(e.target.checked)}
                          />
                          <span>
                            Exceção etária do Diretor (16–21 anos em ala adulta, fundamentada no Plano Individual)
                          </span>
                        </label>
                        {youngAdultOverride && (
                          <input
                            type="text"
                            value={youngAdultOverrideReason}
                            onChange={(e) => setYoungAdultOverrideReason(e.target.value)}
                            placeholder="Fundamentação expressa do Diretor no Plano Individual *"
                            className="w-full bg-[#0b192c] border border-amber-700/60 rounded-lg px-3 py-1.5 text-white"
                          />
                        )}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {canOverrideSecurity && (
                        <label className="flex items-center gap-1.5 text-amber-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={rehabOverride}
                            onChange={(e) => setRehabOverride(e.target.checked)}
                          />
                          <span>Autorização excecional de Direção para classificação</span>
                        </label>
                      )}
                      <button
                        type="submit"
                        disabled={busy}
                        className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-4 py-1.5 rounded-xl cursor-pointer ml-auto"
                      >
                        Atualizar Classificação
                      </button>
                    </div>
                  </form>
                )}
              </div>

              {/* Histórico de Alocações Internas (Celas & Regimes) */}
              <div className="bg-[#10233f] p-4 rounded-2xl border border-blue-900/50 space-y-2.5">
                <div className="font-bold text-white flex items-center justify-between gap-2">
                  <span>Histórico de Alocações (Celas & Regimes)</span>
                  <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                    {(inmate.admission?.allocationHistory || []).length} registos
                  </span>
                </div>
                {(inmate.admission?.allocationHistory || []).length === 0 ? (
                  <div className="text-slate-400 text-xs">
                    Sem histórico estruturado de alocações anteriores nesta unidade.
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {(inmate.admission?.allocationHistory || []).map((entry) => (
                      <div
                        key={entry.allocationId}
                        className="bg-[#0b192c] px-3 py-2 rounded-xl border border-blue-900/40 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="text-slate-100 font-medium">
                            {INTERNAL_MOVEMENT_LABELS[entry.movInternaTipo] || entry.movInternaTipo} ·{' '}
                            <span className="font-mono text-blue-300">
                              {entry.pavilionName || entry.pavilionId} / {entry.cellCode || entry.cellId}
                            </span>
                            {entry.regime && (
                              <span className="text-slate-400"> · Regime {entry.regime}</span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {entry.reason}
                            {entry.documentNumber ? ` · Doc. ${entry.documentNumber}` : ''}
                            {entry.authorizedByName ? ` · Por ${entry.authorizedByName}` : ''}
                          </div>
                        </div>
                        <div className="text-[11px] font-mono text-slate-300 tabular-nums shrink-0">
                          {entry.startedAt.slice(0, 10)} ➔ {entry.endedAt ? entry.endedAt.slice(0, 10) : 'Atual'}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {canMovePhysical && (
                <div className="bg-[#10233f] p-4 rounded-2xl border border-purple-900/40 space-y-2.5">
                  <div className="font-bold text-purple-300 flex items-center gap-1.5">
                    <ArrowRightLeft className="w-4 h-4" /> Movimentação Temporária (Diligência / Hospital)
                  </div>
                  {!movTransitionEval.allowed && (
                    <div className="bg-rose-950/60 border border-rose-700/60 rounded-xl px-3 py-2 text-[11px] text-rose-200 flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 shrink-0" />
                      <span>{movTransitionEval.reason}</span>
                    </div>
                  )}
                  <form onSubmit={handleRegisterMovement} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                    <select
                      value={movType}
                      onChange={(e) => setMovType(e.target.value as typeof movType)}
                      className="bg-[#0b192c] border border-blue-800 rounded-xl px-2.5 py-2 text-white"
                    >
                      <option value="SAIDA_DILIGENCIA">Saída p/ Diligência</option>
                      <option value="RETORNO_DILIGENCIA">Retorno de Diligência</option>
                      <option value="HOSPITALIZACAO_EXTERNA">Hospitalização Externa</option>
                      <option value="RETORNO_HOSPITAL">Retorno Hospitalar</option>
                      <option value="SAIDA_ATIVIDADE_PRODUTIVA">Saída p/ Atividade Produtiva</option>
                      <option value="RETORNO_ATIVIDADE_PRODUTIVA">Retorno de Atividade Produtiva</option>
                    </select>
                    <input
                      type="text"
                      value={movDoc}
                      onChange={(e) => setMovDoc(e.target.value)}
                      placeholder="N.º Ofício / Guia *"
                      className="bg-[#0b192c] border border-blue-800 rounded-xl px-3 py-2 text-white font-mono"
                      required
                    />
                    <input
                      type="text"
                      value={movEscort}
                      onChange={(e) => setMovEscort(e.target.value)}
                      placeholder="Escolta / Destino *"
                      className="bg-[#0b192c] border border-blue-800 rounded-xl px-3 py-2 text-white"
                      required
                    />
                    <button
                      type="submit"
                      disabled={busy || !movTransitionEval.allowed}
                      className="bg-purple-600 hover:bg-purple-500 text-white font-bold px-3 py-2 rounded-xl cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      Registar
                    </button>
                  </form>

                  {movements.length > 0 && (
                    <div className="space-y-1.5 pt-2">
                      {movements.slice(0, 5).map((m) => (
                        <div
                          key={m.movementId}
                          className="bg-[#0b192c] px-3 py-2 rounded-xl border border-blue-900/40 flex justify-between"
                        >
                          <span>
                            <strong className="text-purple-300">{m.type}</strong> · {m.documentNumber} ({m.authorityOrEscort})
                          </span>
                          <span className="text-slate-400 font-mono">{m.timestamp.split('T')[0]}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* TAB 5: DISCIPLINAR & BLOQUEIO DE VISITAS */}
          {activeTab === 'disciplinary' && (
            <div className="space-y-4">
              {inmate.disciplinary.disciplinaryIsolation && (
                <div
                  className={`p-3.5 rounded-2xl border space-y-1 ${
                    inmate.disciplinary.disciplinaryIsolation.active
                      ? isolationSla.overdue
                        ? 'bg-rose-950/60 border-rose-600/70'
                        : 'bg-amber-950/50 border-amber-600/60'
                      : 'bg-[#10233f] border-blue-900/50'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <strong className="text-white">
                      {inmate.disciplinary.disciplinaryIsolation.active
                        ? 'Isolamento Cautelar / Disciplinar Ativo'
                        : 'Último Isolamento Disciplinar Encerrado'}
                    </strong>
                    <span className="font-mono text-[11px] text-amber-300 tabular-nums">
                      Auto {inmate.disciplinary.disciplinaryIsolation.caseRef} · Limite legal:{' '}
                      {inmate.disciplinary.disciplinaryIsolation.maxLegalEndDate.slice(0, 10)}
                    </span>
                  </div>
                  {inmate.disciplinary.disciplinaryIsolation.active ? (
                    <div className="text-[11px] text-slate-200 tabular-nums">
                      Decorridos: {isolationSla.daysElapsed}d / {inmate.disciplinary.disciplinaryIsolation.maxLegalDays}d ·{' '}
                      {isolationSla.overdue
                        ? `PRAZO LEGAL EXCEDIDO (${Math.abs(isolationSla.daysRemaining)}d em atraso)`
                        : `Restam ${isolationSla.daysRemaining}d`}
                    </div>
                  ) : (
                    <div className="text-[11px] text-slate-400">
                      Encerrado em {inmate.disciplinary.disciplinaryIsolation.endedAt?.slice(0, 10)} ·{' '}
                      {inmate.disciplinary.disciplinaryIsolation.closedReason}
                    </div>
                  )}
                </div>
              )}

              {inmate.disciplinary.graveInfractionTrigger && (
                <div className="p-3 rounded-2xl bg-amber-950/50 border border-amber-600/60 flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs text-amber-200">
                    <strong>Gatilho de Infração Disciplinar Grave Ativo:</strong>{' '}
                    {inmate.disciplinary.graveInfractionTriggerReason ||
                      'Exige reavaliação obrigatória de regressão de regime.'}
                  </div>
                  {(canRehab || canPenalControl) && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('rehabilitation');
                        setTargetRegime(currentRegime === 'ABERTO' ? 'SEMIABERTO' : 'FECHADO');
                        setShowRegimePanel(true);
                      }}
                      className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold px-3 py-1 rounded-lg text-[11px] cursor-pointer"
                    >
                      Reavaliar Regressão
                    </button>
                  )}
                </div>
              )}

              <div className="bg-[#10233f] p-4 rounded-2xl border border-blue-900/50">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <AlertOctagon className="w-4 h-4 text-amber-400" />
                    Registo Disciplinar ({inmate.disciplinary.infractionsCount} infrações)
                  </h3>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {inmate.disciplinary.privacaoSaidaUntil && (
                      <span className="text-[11px] bg-amber-950 text-amber-300 border border-amber-700 px-2.5 py-1 rounded-full font-bold">
                        Licenças bloqueadas até {inmate.disciplinary.privacaoSaidaUntil}
                      </span>
                    )}
                    {inmate.disciplinary.visitsBlockedUntil && (
                      <span className="text-[11px] bg-rose-950 text-rose-300 border border-rose-700 px-2.5 py-1 rounded-full font-bold">
                        Visitas bloqueadas até {inmate.disciplinary.visitsBlockedUntil}
                      </span>
                    )}
                    {onOpenDisciplinaryModule && !isHealthSpecialist && (
                      <button
                        type="button"
                        onClick={() => onOpenDisciplinaryModule(formalDisciplinaryCases[0]?.id)}
                        className="text-[11px] bg-blue-600 hover:bg-blue-500 text-white px-2.5 py-1 rounded-lg font-bold cursor-pointer"
                      >
                        Abrir Módulo Disciplina
                      </button>
                    )}
                  </div>
                </div>

                {formalDisciplinaryCases.length > 0 && (
                  <div className="space-y-2 mb-4">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-blue-300">
                      Processos Disciplinares Formais ({formalDisciplinaryCases.length})
                    </div>
                    {formalDisciplinaryCases.map((proc) => (
                      <div
                        key={proc.id}
                        className="bg-[#0b192c] p-3 rounded-xl border border-blue-800/60 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <strong className="font-mono text-white">{proc.caseNumber}</strong>
                            <span className="text-[10px] text-amber-300 font-bold">
                              {DISCIPLINARY_SEVERITY_LABELS[proc.gravidade]}
                            </span>
                            <span className="text-[10px] bg-blue-950 text-blue-200 border border-blue-800 px-1.5 py-0.5 rounded">
                              {DISCIPLINARY_STATE_LABELS[proc.estado]}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-300 mt-0.5">
                            {proc.sancaoTipo
                              ? `${DISCIPLINARY_SANCTION_LABELS[proc.sancaoTipo]}${
                                  proc.sancaoDuracaoDias ? ` (${proc.sancaoDuracaoDias}d)` : ''
                                }`
                              : proc.descricaoFatos}
                          </div>
                        </div>
                        {onOpenDisciplinaryModule && (
                          <button
                            type="button"
                            onClick={() => onOpenDisciplinaryModule(proc.id)}
                            className="bg-slate-800 hover:bg-slate-700 text-blue-300 px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer"
                          >
                            Tramitar Processo
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {canPenalControl && apiActive && (
                  <form
                    onSubmit={handleRegisterIncident}
                    className="mb-4 p-3 rounded-xl bg-[#0b192c] border border-amber-800/40 space-y-2"
                  >
                    <div className="font-bold text-amber-300">Registar Ocorrência & Sanção</div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <select
                        value={incType}
                        onChange={(e) => setIncType(e.target.value as InmateIncident['type'])}
                        className="bg-[#10233f] border border-blue-800 rounded-xl px-2.5 py-2 text-white"
                      >
                        <option value="DESOBEDIENCIA">Desobediência</option>
                        <option value="AGRESSAO">Agressão</option>
                        <option value="POSSE_ILICITA">Posse Ilícita</option>
                        <option value="TENTATIVA_FUGA">Tentativa de Fuga</option>
                        <option value="OUTRO">Outro</option>
                      </select>
                      <select
                        value={incSeverity}
                        onChange={(e) => setIncSeverity(e.target.value as InmateIncident['severity'])}
                        className="bg-[#10233f] border border-blue-800 rounded-xl px-2.5 py-2 text-white"
                      >
                        <option value="BAIXA">Gravidade BAIXA</option>
                        <option value="MEDIA">Gravidade MEDIA</option>
                        <option value="ALTA">Gravidade ALTA</option>
                        <option value="CRITICA">Gravidade CRITICA</option>
                      </select>
                      <input
                        type="date"
                        value={incBlockVisitsUntil}
                        onChange={(e) => setIncBlockVisitsUntil(e.target.value)}
                        aria-label="Bloquear visitas até"
                        className="bg-[#10233f] border border-blue-800 rounded-xl px-2.5 py-2 text-white"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="text"
                        value={incDesc}
                        onChange={(e) => setIncDesc(e.target.value)}
                        placeholder="Descrição da ocorrência *"
                        className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
                        required
                      />
                      <input
                        type="text"
                        value={incActions}
                        onChange={(e) => setIncActions(e.target.value)}
                        placeholder="Providências tomadas *"
                        className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
                        required
                      />
                      <input
                        type="text"
                        value={incSanction}
                        onChange={(e) => setIncSanction(e.target.value)}
                        placeholder="Medida/Sanção (opcional)"
                        className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
                      />
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={busy}
                        className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold px-4 py-1.5 rounded-xl cursor-pointer"
                      >
                        Registar Sanção
                      </button>
                    </div>
                  </form>
                )}

                {inmate.incidents.length > 0 && (
                  <div className="space-y-2 mb-4">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-rose-300">
                      Ocorrências Registadas na FUR ({inmate.incidents.length})
                    </div>
                    {inmate.incidents.map((inc) => (
                      <div
                        key={inc.incidentId}
                        className={`bg-[#0b192c] p-3 rounded-xl border ${
                          inc.source === 'VISITA' ? 'border-rose-700/60' : 'border-blue-900/50'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`text-[9px] font-bold px-2 py-0.5 rounded border ${
                                inc.source === 'VISITA'
                                  ? 'bg-rose-950 text-rose-300 border-rose-700'
                                  : 'bg-blue-950 text-blue-300 border-blue-700'
                              }`}
                            >
                              {inc.source === 'VISITA' ? 'VISITA' : 'INTERNO'}
                            </span>
                            <strong className="text-white">{inc.type}</strong>
                            <span className="text-[10px] text-amber-300 font-semibold">
                              ({inc.severity})
                            </span>
                          </div>
                          <span className="text-[10px] text-slate-400 font-mono">
                            {inc.date} · {inc.reportedBy}
                          </span>
                        </div>
                        {inc.source === 'VISITA' && inc.visitorName && (
                          <div className="text-[11px] text-rose-300 mb-1">
                            Visitante envolvido: <strong>{inc.visitorName}</strong>
                            {inc.visitorBi ? ` (BI ${inc.visitorBi})` : ''}
                          </div>
                        )}
                        <p className="text-slate-200">{inc.description}</p>
                        <p className="text-[11px] text-slate-400 mt-1">
                          Providências: {inc.actionsTaken}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                {inmate.disciplinary.sanctionHistory.length === 0 && inmate.incidents.length === 0 ? (
                  <p className="text-emerald-400">Registo disciplinar limpo. Sem sanções aplicadas.</p>
                ) : (
                  inmate.disciplinary.sanctionHistory.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                        Sanções Disciplinares ({inmate.disciplinary.sanctionHistory.length})
                      </div>
                      {inmate.disciplinary.sanctionHistory.map((s, idx) => (
                        <div key={idx} className="bg-[#0b192c] p-3 rounded-xl border border-amber-900/40">
                          <div className="flex justify-between text-slate-400 mb-1">
                            <span>Data: {s.date}</span>
                            <span className="text-amber-400 font-semibold">{s.signedBy}</span>
                          </div>
                          <p className="text-white font-medium">{s.description}</p>
                          <p className="text-amber-300 text-[11px] mt-1">Medida: {s.measure}</p>
                        </div>
                      ))}
                    </div>
                  )
                )}
              </div>
            </div>
          )}

          {/* TAB 6: PÓS-INSTITUCIONAL */}
          {activeTab === 'post' && (
            <div className="bg-[#10233f] p-5 rounded-2xl border border-blue-900/50 space-y-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <BadgeCheck className="w-4 h-4 text-blue-400" />
                Plano de Acompanhamento Pós-Institucional
              </h3>
              <div>
                <span className="text-slate-400">Estado do Plano: </span>
                <strong className="text-emerald-400">{inmate.postInstitutional.reintegrationPlanStatus}</strong>
              </div>
              <div>
                <span className="text-slate-400">Assistente Social: </span>
                <strong className="text-white">
                  {inmate.postInstitutional.assignedSocialWorker || 'Aguardando atribuição'}
                </strong>
              </div>
              <div>
                <span className="text-slate-400">Recomendação Vocacional: </span>
                <strong className="text-white">{inmate.postInstitutional.vocationalRecommendation}</strong>
              </div>
            </div>
          )}

          {/* TAB 7: DOCUMENTOS OFICIAIS */}
          {activeTab === 'documents' && (
            <div className="bg-[#10233f] p-5 rounded-2xl border border-blue-900/50 space-y-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <FileCheck className="w-4 h-4 text-blue-400" />
                Documentos Cartorários & Alvarás Anexados
              </h3>
              {inmate.documents.length === 0 ? (
                <p className="text-slate-400">Nenhum documento digitalizado anexado.</p>
              ) : (
                <div className="space-y-2">
                  {inmate.documents.map((doc) => (
                    <div
                      key={doc.documentId}
                      className="bg-[#0b192c] p-3 rounded-xl border border-blue-900/40 flex items-center justify-between gap-2"
                    >
                      <div>
                        <div className="font-semibold text-white">{doc.title}</div>
                        <div className="text-[11px] text-slate-400">
                          Tipo: {doc.type} · Data: {doc.uploadDate} · {doc.fileSize}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setFeedback({ type: 'ok', text: `Documento selecionado para exportação: ${doc.title}` })
                        }
                        className="bg-blue-600 hover:bg-blue-500 text-white px-2.5 py-1.5 rounded-lg flex items-center gap-1 text-[11px] font-medium cursor-pointer shrink-0"
                      >
                        <Download className="w-3 h-3" /> Exportar
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Rodapé */}
        <div className="p-3 sm:p-4 bg-[#081220] border-t border-blue-900/60 flex items-center justify-between text-xs shrink-0">
          <span className="text-slate-400">
            Ficha Única Nacional · Versão {inmate.version || 1}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="bg-slate-800 hover:bg-slate-700 text-white px-4 py-2 rounded-xl font-medium cursor-pointer"
          >
            Fechar Dossier
          </button>
        </div>
      </div>
    </div>
  );
};
