import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Briefcase,
  ClipboardCheck,
  Clock,
  ExternalLink,
  FileSignature,
  FileText,
  GraduationCap,
  Hammer,
  History,
  Lock,
  Plus,
  RefreshCw,
  Scale,
  Search,
  X
} from 'lucide-react';
import type {
  AdmissionRecord,
  Inmate,
  MatriculaEnsinoFormacao,
  ModalidadeEnsinoFormacao,
  NationalInmateIndexItem,
  ParecerReabilitacaoEstado,
  PlanoIndividualReabilitacao,
  PnapUser,
  PrisonRegime,
  ProvinceId,
  RegistoTrabalhoOficina,
  RehabilitationCrimeFamilyBucket,
  RehabilitationWorkspaceKpis,
  TipoEntidadeTrabalho
} from '../../types/pnap';
import { pnapStore } from '../../services/pnapStore';
import {
  ApiClientError,
  authorizeObservationExtensionViaApi,
  fetchAdmissionsViaApi,
  fetchInmateByIdViaApi,
  fetchProvinceInmatesViaApi,
  fetchRehabilitationWorkspaceViaApi,
  manageAdmissionCourtOficioViaApi,
  proposeObservationExtensionViaApi,
  recordAdmissionPsychRehabViaApi,
  signObservationConclusionActViaApi,
  upsertRehabEducationViaApi,
  upsertRehabOpinionViaApi,
  upsertRehabPlanViaApi,
  upsertRehabWorkViaApi
} from '../../services/apiClient';
import {
  MODALIDADE_ENSINO_LABELS,
  REHAB_CRIME_BUCKET_LABELS,
  TIPO_ENTIDADE_TRABALHO_LABELS,
  canAuthorizeObservationExtension,
  canConsultRehabRecords,
  canManageRehabActivitiesAndOpinions,
  canManageRehabCourtRequest,
  canManageRehabPlan,
  canProposeObservationExtension,
  canRecordRehabPrimaryInterview,
  canSignDirectorObservationAct,
  computeEducationPriorityFlags,
  computeObservationMetrics,
  computeRehabWorkspaceKpis,
  mapCrimeFamilyCodeToRehabBucket,
  resolvePlanKindForInmate,
  resolveTechnicalBlockRecommendation,
  validateCourtRequest15dInsistence,
  validateWorkRegistrationPayload
} from '../../utils/rehabilitationWorkflow';
import { resolveCustodyFromInmate } from '../../utils/furStateMachine';
import { WORK_FITNESS_CONCLUSION_LABELS } from '../../utils/healthWorkflow';
import { inmateToNationalIndexItem } from '../../utils/inmateSearch';
import { InmateSmartFinder } from '../shared/InmateSmartFinder';

export type RehabWorkspaceTab =
  | 'OBSERVACAO'
  | 'PLANOS'
  | 'ENSINO'
  | 'TRABALHO'
  | 'PARECERES';

interface RehabilitationWorkspacePanelProps {
  provinceId: ProvinceId;
  currentUser: PnapUser;
  apiActive?: boolean;
  initialTab?: RehabWorkspaceTab;
  initialRecordId?: string;
  initialFurId?: string;
  onOpenConsultar: () => void;
  onOpenInmateDossierTab?: (
    inmateId: string,
    tab: 'profile' | 'legal' | 'health' | 'rehabilitation' | 'disciplinary'
  ) => void;
}

function makeOpId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export const RehabilitationWorkspacePanel: React.FC<RehabilitationWorkspacePanelProps> = ({
  provinceId,
  currentUser,
  apiActive = false,
  initialTab,
  initialRecordId,
  initialFurId,
  onOpenConsultar,
  onOpenInmateDossierTab
}) => {
  const role = currentUser.assignments.role;
  const isHealthBlocked = role === 'HEALTH_SPECIALIST';

  const [storeTick, setStoreTick] = useState(0);
  const loadSeqRef = useRef(0);
  const [activeTab, setActiveTab] = useState<RehabWorkspaceTab>(initialTab || 'OBSERVACAO');
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [onlyNoPlan, setOnlyNoPlan] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [liveKpis, setLiveKpis] = useState<RehabilitationWorkspaceKpis | null>(null);
  const [highlightedId, setHighlightedId] = useState<string | null>(initialRecordId || null);

  // Modal: Entrevista Primária (Art. 16.º NEP)
  const [interviewTarget, setInterviewTarget] = useState<{
    inmate: Inmate;
    admission: AdmissionRecord;
  } | null>(null);
  const [intEscolaridade, setIntEscolaridade] = useState('');
  const [intLeitura, setIntLeitura] = useState<'DOMINA' | 'ELEMENTAR' | 'ANALFABETO'>('ELEMENTAR');
  const [intProfissao, setIntProfissao] = useState('');
  const [intAptidoes, setIntAptidoes] = useState('');
  const [intAmbienteFamiliar, setIntAmbienteFamiliar] = useState('');
  const [intContactosFam, setIntContactosFam] = useState('');
  const [intNecEscolares, setIntNecEscolares] = useState('');
  const [intNecLaborais, setIntNecLaborais] = useState('');
  const [intFamiliaDelitiva, setIntFamiliaDelitiva] =
    useState<RehabilitationCrimeFamilyBucket>('PROPRIEDADE');
  const [intConflitos, setIntConflitos] = useState('');

  // Modal: Prorrogação / Acta Diretor / Ofício Juiz
  const [obsModal, setObsModal] = useState<{
    mode: 'PROPOSE_EXT' | 'AUTHORIZE_EXT' | 'DIRECTOR_ACT' | 'COURT_OFICIO';
    inmate: Inmate;
    admission: AdmissionRecord;
  } | null>(null);
  const [extDias, setExtDias] = useState(15);
  const [extMotivo, setExtMotivo] = useState('');
  const [extDocRef, setExtDocRef] = useState('');
  const [authAprovar, setAuthAprovar] = useState(true);
  const [authDespachoRef, setAuthDespachoRef] = useState('');
  const [authNotas, setAuthNotas] = useState('');
  const [actSummary, setActSummary] = useState('');
  const [actSignedSpec, setActSignedSpec] = useState(true);
  const [actSignedInmate, setActSignedInmate] = useState(true);
  const [actSentProv, setActSentProv] = useState(true);
  const [actProvRef, setActProvRef] = useState('');
  const [courtAction, setCourtAction] = useState<'SEND_OFICIO' | 'REITERATE_15D' | 'RECORD_RESPONSE'>('SEND_OFICIO');
  const [courtOficioNum, setCourtOficioNum] = useState('');
  const [courtDirProvRef, setCourtDirProvRef] = useState('');
  const [courtMinintRef, setCourtMinintRef] = useState('');
  const [courtDgRef, setCourtDgRef] = useState('');
  const [courtObs, setCourtObs] = useState('');
  const [courtRespNotes, setCourtRespNotes] = useState('');

  // Modal: Elaborar / Rever PIR ou PIA
  const [showPlanModal, setShowPlanModal] = useState(false);
  const [editingPlan, setEditingPlan] = useState<PlanoIndividualReabilitacao | null>(null);
  const [planSelectedIndex, setPlanSelectedIndex] = useState<NationalInmateIndexItem | null>(null);
  const [planInmate, setPlanInmate] = useState<Inmate | null>(null);
  const [planEstado, setPlanEstado] = useState<'RASCUNHO' | 'ATIVO' | 'REVISAO' | 'CONCLUIDO'>('ATIVO');
  const [planRegime, setPlanRegime] = useState<PrisonRegime>('FECHADO');
  const [planTrabalho, setPlanTrabalho] = useState('');
  const [planFormacao, setPlanFormacao] = useState('');
  const [planEscolaridade, setPlanEscolaridade] = useState('');
  const [planAtividades, setPlanAtividades] = useState('');
  const [planTemposLivres, setPlanTemposLivres] = useState('');
  const [planNecEspeciais, setPlanNecEspeciais] = useState('');
  const [planFlexibilidade, setPlanFlexibilidade] = useState('');
  const [planAssinatura, setPlanAssinatura] = useState(true);
  const [planResponsaveis, setPlanResponsaveis] = useState('');
  const [planProximaRev, setPlanProximaRev] = useState('');
  const [planMotivoAlt, setPlanMotivoAlt] = useState('');
  const [historyPlan, setHistoryPlan] = useState<PlanoIndividualReabilitacao | null>(null);

  // Modal: Ensino e Formação
  const [showEduModal, setShowEduModal] = useState(false);
  const [editingEdu, setEditingEdu] = useState<MatriculaEnsinoFormacao | null>(null);
  const [eduSelectedIndex, setEduSelectedIndex] = useState<NationalInmateIndexItem | null>(null);
  const [eduInmate, setEduInmate] = useState<Inmate | null>(null);
  const [eduModalidade, setEduModalidade] = useState<ModalidadeEnsinoFormacao>('ESCOLARIDADE');
  const [eduCurso, setEduCurso] = useState('');
  const [eduInstituicao, setEduInstituicao] = useState('');
  const [eduLeitura, setEduLeitura] = useState<'DOMINA' | 'ELEMENTAR' | 'ANALFABETO'>('ELEMENTAR');
  const [eduInicio, setEduInicio] = useState(() => new Date().toISOString().slice(0, 10));
  const [eduFimPrev, setEduFimPrev] = useState('');
  const [eduFrequencia, setEduFrequencia] = useState('Diária (2.ª–6.ª)');
  const [eduAssiduidade, setEduAssiduidade] = useState(100);
  const [eduAproveitamento, setEduAproveitamento] =
    useState<'APROVADO' | 'EM_CURSO' | 'REPROVADO' | 'DESISTENCIA'>('EM_CURSO');
  const [eduCertificacao, setEduCertificacao] = useState('');
  const [eduProxAval, setEduProxAval] = useState('');
  const [eduEstado, setEduEstado] = useState<'ATIVA' | 'CONCLUIDA' | 'INTERROMPIDA'>('ATIVA');

  // Modal: Trabalho e Oficinas
  const [showWorkModal, setShowWorkModal] = useState(false);
  const [editingWork, setEditingWork] = useState<RegistoTrabalhoOficina | null>(null);
  const [workSelectedIndex, setWorkSelectedIndex] = useState<NationalInmateIndexItem | null>(null);
  const [workInmate, setWorkInmate] = useState<Inmate | null>(null);
  const [workAtividade, setWorkAtividade] = useState('');
  const [workEntidade, setWorkEntidade] = useState('');
  const [workTipoEntidade, setWorkTipoEntidade] = useState<TipoEntidadeTrabalho>('PUBLICA_EP');
  const [workLocal, setWorkLocal] = useState('');
  const [workTipo, setWorkTipo] = useState<
    'OFICINA_EP' | 'SERVICOS_INTERNOS' | 'AGROPECUARIA' | 'EXTERNO_PROTOCOLADO'
  >('OFICINA_EP');
  const [workAptidao, setWorkAptidao] = useState<'APTO' | 'APTO_COM_ADAPTACAO' | 'INAPTO_TEMPORARIO'>('APTO');
  const [workConsentimento, setWorkConsentimento] = useState(false);
  const [workConsentRef, setWorkConsentRef] = useState('');
  const [workHorario, setWorkHorario] = useState('08h00–12h00');
  const [workAssiduidade, setWorkAssiduidade] = useState(100);
  const [workProducao, setWorkProducao] = useState('');
  const [workPeculio, setWorkPeculio] = useState(0);
  const [workAcidentes, setWorkAcidentes] = useState('');
  const [workProxAval, setWorkProxAval] = useState('');
  const [workEstado, setWorkEstado] = useState<'ATIVO' | 'CONCLUIDO' | 'SUSPENSO'>('ATIVO');

  // Modal: Parecer Técnico (Estritamente Informativo)
  const [showOpinionModal, setShowOpinionModal] = useState(false);
  const [opSelectedIndex, setOpSelectedIndex] = useState<NationalInmateIndexItem | null>(null);
  const [opInmate, setOpInmate] = useState<Inmate | null>(null);
  const [opFinalidade, setOpFinalidade] =
    useState<'GERAL' | 'REGIME' | 'LICENCA_SAIDA' | 'LIBERDADE_CONDICIONAL'>('GERAL');
  const [opEstado, setOpEstado] = useState<ParecerReabilitacaoEstado>('FAVORAVEL');
  const [opEvolucao, setOpEvolucao] = useState('');
  const [opEscolaridade, setOpEscolaridade] = useState('');
  const [opParticipacao, setOpParticipacao] = useState('');
  const [opAssiduidade, setOpAssiduidade] = useState('');
  const [opAproveitamento, setOpAproveitamento] = useState('');
  const [opTrabalho, setOpTrabalho] = useState('');
  const [opComportamento, setOpComportamento] = useState('');
  const [opAmbienteFam, setOpAmbienteFam] = useState('');
  const [opRecomendacoes, setOpRecomendacoes] = useState('');

  useEffect(() => {
    return pnapStore.subscribe(() => setStoreTick((t) => t + 1));
  }, []);

  useEffect(() => {
    if (initialTab) setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (initialRecordId) setHighlightedId(initialRecordId);
  }, [initialRecordId]);

  useEffect(() => {
    if (initialFurId) setSearchTerm(initialFurId);
  }, [initialFurId]);

  const loadData = useCallback(async () => {
    const seq = ++loadSeqRef.current;
    if (isHealthBlocked || !apiActive) return;
    setLoading(true);
    try {
      const [wsRes, admRes, inmRes] = await Promise.allSettled([
        fetchRehabilitationWorkspaceViaApi(provinceId),
        fetchAdmissionsViaApi(),
        fetchProvinceInmatesViaApi(provinceId)
      ]);
      if (seq !== loadSeqRef.current) return;
      if (wsRes.status !== 'fulfilled') {
        throw wsRes.reason;
      }
      pnapStore.syncLiveRehabWorkspace(wsRes.value);
      setLiveKpis(wsRes.value.kpis);
      if (admRes.status === 'fulfilled' && admRes.value?.admissions) {
        pnapStore.syncLiveAdmissions(admRes.value.admissions);
      }
      if (inmRes.status === 'fulfilled' && inmRes.value?.inmates) {
        pnapStore.syncLiveInmates(provinceId, inmRes.value.inmates);
      }
    } catch (err) {
      if (seq !== loadSeqRef.current) return;
      setFeedback({
        type: 'err',
        text:
          err instanceof ApiClientError
            ? err.message
            : 'Falha ao sincronizar painel de reabilitação com o servidor.'
      });
    } finally {
      if (seq === loadSeqRef.current) {
        setLoading(false);
      }
    }
  }, [apiActive, isHealthBlocked, provinceId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const workspace = useMemo(
    () => pnapStore.getRehabilitationWorkspaceOffline(currentUser, provinceId),
    [currentUser, provinceId, storeTick]
  );

  const scopedInmates = useMemo(() => {
    if (isHealthBlocked) return [];
    return pnapStore
      .getInmates()
      .filter((inm) => inm.provinceId === provinceId)
      .filter((inm) => {
        const custody = resolveCustodyFromInmate(inm);
        return custody !== 'LIBERTADO' && custody !== 'FALECIDO' && !inm.isTerminalClosure;
      })
      .filter((inm) => canConsultRehabRecords(currentUser, inm.provinceId, inm.establishmentId).allowed);
  }, [currentUser, provinceId, isHealthBlocked, storeTick]);

  const scopedAdmissions = useMemo(() => {
    if (isHealthBlocked) return [];
    return pnapStore
      .getAdmissions()
      .filter((a) => canConsultRehabRecords(currentUser, a.provinceId, a.establishmentId).allowed);
  }, [currentUser, isHealthBlocked, storeTick]);

  const latestAdmissionByFur = useMemo(() => {
    const map = new Map<string, AdmissionRecord>();
    for (const adm of scopedAdmissions) {
      const prev = map.get(adm.inmateId);
      if (!prev || adm.timestamp > prev.timestamp) {
        map.set(adm.inmateId, adm);
      }
    }
    return map;
  }, [scopedAdmissions]);

  const kpis: RehabilitationWorkspaceKpis = useMemo(() => {
    if (apiActive && liveKpis) return liveKpis;
    return computeRehabWorkspaceKpis({
      inmates: scopedInmates,
      admissions: scopedAdmissions,
      plans: workspace.plans,
      educations: workspace.educations,
      works: workspace.works
    });
  }, [apiActive, liveKpis, scopedInmates, scopedAdmissions, workspace]);

  const resolveInmateByIndex = async (item: NationalInmateIndexItem): Promise<Inmate | null> => {
    const local = pnapStore.getInmates().find((i) => i.inmateId === item.inmateId);
    if (local) return local;
    if (apiActive) {
      try {
        const res = await fetchInmateByIdViaApi(item.inmateId);
        pnapStore.upsertLiveInmate(res.inmate);
        return res.inmate;
      } catch {
        return null;
      }
    }
    return null;
  };

  const handleApiError = (err: unknown, fallback: string) => {
    if (err instanceof ApiClientError && err.status === 409) {
      void loadData();
      setFeedback({
        type: 'err',
        text: `${err.message} Dados atualizados automaticamente — confirme e submeta novamente.`
      });
      return;
    }
    setFeedback({ type: 'err', text: err instanceof Error ? err.message : fallback });
  };

  const normSearch = searchTerm.trim().toLowerCase();
  const matchesTerm = (vals: Array<string | undefined>) => {
    if (!normSearch) return true;
    return vals.some((v) => v && v.toLowerCase().includes(normSearch));
  };

  // Linhas principais consolidadas (FURs ativas na unidade)
  const consolidatedRows = useMemo(() => {
    return scopedInmates
      .map((inm) => {
        const adm = latestAdmissionByFur.get(inm.inmateId);
        const internamentoId = adm?.admissionId || inm.admission?.admissionId;
        const plan = workspace.plans.find(
          (p) =>
            p.furId === inm.inmateId &&
            (!internamentoId || p.internamentoId === internamentoId) &&
            (p.estado === 'ATIVO' || p.estado === 'REVISAO')
        );
        const activeEdu = workspace.educations.find(
          (e) => e.furId === inm.inmateId && e.estado === 'ATIVA'
        );
        const activeWork = workspace.works.find(
          (w) => w.furId === inm.inmateId && w.estado === 'ATIVO'
        );
        const obsMetrics = adm ? computeObservationMetrics(adm) : null;
        const hasPlan = Boolean(plan || adm?.individualPlan?.planNumber);
        return {
          inmate: inm,
          admission: adm,
          plan,
          activeEdu,
          activeWork,
          obsMetrics,
          hasPlan
        };
      })
      .filter((r) => {
        if (onlyNoPlan && r.hasPlan) return false;
        return matchesTerm([
          r.inmate.inmateId,
          r.inmate.profile.matricula,
          r.inmate.profile.fullName,
          r.plan?.planNumber,
          r.admission?.admissionId
        ]);
      });
  }, [scopedInmates, latestAdmissionByFur, workspace.plans, workspace.educations, workspace.works, onlyNoPlan, normSearch]);

  // Abrir modal de Entrevista Primária
  const openPrimaryInterviewModal = (inmate: Inmate, admission: AdmissionRecord) => {
    const intake = admission.rehabilitationIntake;
    setInterviewTarget({ inmate, admission });
    setIntEscolaridade(intake?.effectiveEducation || inmate.rehabilitation.educationLevel || '');
    setIntLeitura(intake?.leituraEscrita || 'ELEMENTAR');
    setIntProfissao(intake?.profissaoAnterior || inmate.profile.profession || '');
    setIntAptidoes((intake?.aptidoes || []).join(', ') || intake?.workAptitude || '');
    setIntAmbienteFamiliar(intake?.familyEnvironment || '');
    setIntContactosFam(
      intake?.contactosFamiliares ||
        (inmate.profile.emergencyContact?.name
          ? `${inmate.profile.emergencyContact.name} (${inmate.profile.emergencyContact.phone})`
          : '')
    );
    setIntNecEscolares(intake?.necessidadesEscolares || '');
    setIntNecLaborais(intake?.necessidadesLaborais || '');
    setIntFamiliaDelitiva(
      intake?.familiaDelitiva || mapCrimeFamilyCodeToRehabBucket(admission.crimeFamily)
    );
    setIntConflitos(intake?.internalConflictsOrCoDefendants || '');
  };

  const handleSubmitPrimaryInterview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!interviewTarget) return;
    const { inmate, admission } = interviewTarget;
    const payload = {
      mode: 'REHABILITATION' as const,
      familyEnvironment: intAmbienteFamiliar.trim() || 'Levantamento em curso',
      effectiveEducation: intEscolaridade.trim() || inmate.rehabilitation.educationLevel || 'Ensino Geral',
      leituraEscrita: intLeitura,
      profissaoAnterior: intProfissao.trim() || undefined,
      workAptitude: intAptidoes.trim() || 'Aptidão em avaliação',
      aptidoes: intAptidoes
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      contactosFamiliares: intContactosFam.trim() || undefined,
      necessidadesEscolares: intNecEscolares.trim() || undefined,
      necessidadesLaborais: intNecLaborais.trim() || undefined,
      familiaDelitiva: intFamiliaDelitiva,
      socioEconomicStatus: 'Registado em entrevista primária',
      internalConflictsOrCoDefendants: intConflitos.trim() || undefined,
      observationPavilion30DaysConfirmed: true,
      recommendedDefinitiveBlock: resolveTechnicalBlockRecommendation(intFamiliaDelitiva).definitiveCode,
      operationId: makeOpId('int'),
      expectedVersion: inmate.version
    };

    if (!apiActive) {
      const res = pnapStore.recordAdmissionPsychRehabOffline(currentUser, admission.admissionId, payload);
      if (!res.success) {
        setFeedback({ type: 'err', text: res.message });
        return;
      }
      setFeedback({ type: 'ok', text: res.message });
      setInterviewTarget(null);
      return;
    }

    setBusy(true);
    try {
      const res = await recordAdmissionPsychRehabViaApi(admission.admissionId, payload);
      pnapStore.upsertLiveAdmission(res.admission);
      pnapStore.upsertLiveInmate(res.inmate);
      setFeedback({
        type: 'ok',
        text: `Entrevista primária registada (${res.admission.rehabilitationIntake?.blocoRecomendado || 'Recomendação Técnica'}).`
      });
      setInterviewTarget(null);
      void loadData();
    } catch (err) {
      handleApiError(err, 'Erro ao registar entrevista primária.');
    } finally {
      setBusy(false);
    }
  };

  // Abrir Modal de Elaborar / Rever PIR ou PIA
  const openCreatePlanModal = (targetInmate?: Inmate, existing?: PlanoIndividualReabilitacao) => {
    setEditingPlan(existing || null);
    setPlanInmate(targetInmate || null);
    setPlanSelectedIndex(
      targetInmate
        ? inmateToNationalIndexItem(targetInmate, targetInmate.establishmentId, targetInmate.provinceId)
        : null
    );
    setPlanEstado(existing ? 'REVISAO' : 'ATIVO');
    setPlanRegime(
      existing?.regimeProposto ||
        (targetInmate?.admission.penalRegime as PrisonRegime) ||
        'FECHADO'
    );
    setPlanTrabalho(existing?.trabalho || targetInmate?.rehabilitation.jobAssignment || '');
    setPlanFormacao(existing?.formacao || '');
    setPlanEscolaridade(existing?.escolaridade || targetInmate?.rehabilitation.educationLevel || '');
    setPlanAtividades(existing?.atividadesFormativas || '');
    setPlanTemposLivres(existing?.temposLivres || '');
    setPlanNecEspeciais(existing?.necessidadesEspeciais || '');
    setPlanFlexibilidade(existing?.medidasFlexibilidade || '');
    setPlanAssinatura(existing?.assinaturaOuDigitalRecluso ?? true);
    setPlanResponsaveis((existing?.responsaveisTecnicos || [currentUser.profile.fullName]).join(', '));
    setPlanProximaRev(existing?.proximaRevisaoAt || '');
    setPlanMotivoAlt('');
    setShowPlanModal(true);
  };

  const handleSubmitPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!planInmate) {
      setFeedback({ type: 'err', text: 'Selecione a FUR do recluso.' });
      return;
    }
    const adm = latestAdmissionByFur.get(planInmate.inmateId);
    const payload = {
      ...(editingPlan ? { planId: editingPlan.id } : {}),
      furId: planInmate.inmateId,
      internamentoId: editingPlan?.internamentoId || adm?.admissionId || planInmate.admission?.admissionId,
      estado: planEstado,
      regimeProposto: planRegime,
      trabalho: planTrabalho.trim() || 'Oficina geral do EP',
      formacao: planFormacao.trim() || 'Formação profissional e cívica',
      escolaridade: planEscolaridade.trim() || planInmate.rehabilitation.educationLevel || 'Ensino Geral',
      atividadesFormativas: planAtividades.trim() || 'Desporto, leitura e formação',
      temposLivres: planTemposLivres.trim() || 'Biblioteca e atividade cultural',
      ...(planNecEspeciais.trim() ? { necessidadesEspeciais: planNecEspeciais.trim() } : {}),
      ...(planFlexibilidade.trim() ? { medidasFlexibilidade: planFlexibilidade.trim() } : {}),
      assinaturaOuDigitalRecluso: planAssinatura,
      responsaveisTecnicos: planResponsaveis
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      ...(planProximaRev.trim() ? { proximaRevisaoAt: planProximaRev.trim() } : {}),
      ...(planMotivoAlt.trim() ? { motivoAlteracao: planMotivoAlt.trim() } : {}),
      operationId: makeOpId('pir'),
      ...(editingPlan ? { expectedVersion: editingPlan.version } : {})
    };

    if (!apiActive) {
      const res = pnapStore.upsertRehabPlanOffline(currentUser, payload);
      if (!res.success) {
        setFeedback({ type: 'err', text: res.message });
        return;
      }
      setFeedback({ type: 'ok', text: res.message });
      setShowPlanModal(false);
      return;
    }

    setBusy(true);
    try {
      const res = await upsertRehabPlanViaApi(payload);
      pnapStore.upsertLiveInmate(res.inmate);
      if (res.admission) pnapStore.upsertLiveAdmission(res.admission);
      await loadData();
      setFeedback({
        type: 'ok',
        text: `${res.plan.tipo} ${res.plan.planNumber} v${res.plan.version} gravado.`
      });
      setShowPlanModal(false);
    } catch (err) {
      handleApiError(err, 'Erro ao gravar Plano Individual.');
    } finally {
      setBusy(false);
    }
  };

  // Submeter Prorrogação / Acta Diretor / Ofício Juiz
  const handleSubmitObsModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!obsModal) return;
    const { inmate, admission, mode } = obsModal;

    if (mode === 'PROPOSE_EXT') {
      const payload = {
        diasAdicionais: extDias,
        motivo: extMotivo.trim(),
        ...(extDocRef.trim() ? { propostaDocRef: extDocRef.trim() } : {}),
        operationId: makeOpId('extp'),
        expectedVersion: inmate.version
      };
      if (!apiActive) {
        const res = pnapStore.proposeObservationExtensionOffline(currentUser, admission.admissionId, payload);
        if (!res.success) {
          setFeedback({ type: 'err', text: res.message });
          return;
        }
        setFeedback({ type: 'ok', text: res.message });
        setObsModal(null);
        return;
      }
      setBusy(true);
      try {
        const res = await proposeObservationExtensionViaApi(admission.admissionId, payload);
        pnapStore.upsertLiveAdmission(res.admission);
        pnapStore.upsertLiveInmate(res.inmate);
        setFeedback({ type: 'ok', text: 'Proposta de prorrogação enviada ao Diretor Local SP.' });
        setObsModal(null);
        void loadData();
      } catch (err) {
        handleApiError(err, 'Erro ao propor prorrogação.');
      } finally {
        setBusy(false);
      }
      return;
    }

    if (mode === 'AUTHORIZE_EXT') {
      const payload = {
        aprovar: authAprovar,
        ...(authDespachoRef.trim() ? { despachoSpRef: authDespachoRef.trim() } : {}),
        ...(authNotas.trim() ? { decisaoNotas: authNotas.trim() } : {}),
        operationId: makeOpId('exta'),
        expectedVersion: inmate.version
      };
      if (!apiActive) {
        const res = pnapStore.authorizeObservationExtensionOffline(
          currentUser,
          admission.admissionId,
          payload
        );
        if (!res.success) {
          setFeedback({ type: 'err', text: res.message });
          return;
        }
        setFeedback({ type: 'ok', text: res.message });
        setObsModal(null);
        return;
      }
      setBusy(true);
      try {
        const res = await authorizeObservationExtensionViaApi(admission.admissionId, payload);
        pnapStore.upsertLiveAdmission(res.admission);
        pnapStore.upsertLiveInmate(res.inmate);
        setFeedback({
          type: 'ok',
          text: authAprovar ? 'Prorrogação homologada pelo Diretor Local SP.' : 'Prorrogação rejeitada.'
        });
        setObsModal(null);
        void loadData();
      } catch (err) {
        handleApiError(err, 'Erro ao decidir prorrogação.');
      } finally {
        setBusy(false);
      }
      return;
    }

    if (mode === 'DIRECTOR_ACT') {
      const payload = {
        summaryNotes: actSummary.trim() || 'Entrevista presencial de conclusão de observação (Art. 19.º n.º 2 NEP).',
        signedBySpecialists: actSignedSpec,
        signedByInmate: actSignedInmate,
        sentToProvincialDirectorate: actSentProv,
        ...(actProvRef.trim() ? { provincialDispatchRef: actProvRef.trim() } : {}),
        operationId: makeOpId('act'),
        expectedVersion: inmate.version
      };
      if (!apiActive) {
        const res = pnapStore.signObservationConclusionActOffline(currentUser, admission.admissionId, payload);
        if (!res.success) {
          setFeedback({ type: 'err', text: res.message });
          return;
        }
        setFeedback({ type: 'ok', text: res.message });
        setObsModal(null);
        return;
      }
      setBusy(true);
      try {
        const res = await signObservationConclusionActViaApi(admission.admissionId, payload);
        pnapStore.upsertLiveAdmission(res.admission);
        pnapStore.upsertLiveInmate(res.inmate);
        setFeedback({
          type: 'ok',
          text: `Acta ${res.admission.observationConclusionAct?.actNumber || ''} assinada.`
        });
        setObsModal(null);
        void loadData();
      } catch (err) {
        handleApiError(err, 'Erro ao assinar Acta do Diretor.');
      } finally {
        setBusy(false);
      }
      return;
    }

    // COURT_OFICIO
    const payload = {
      action: courtAction,
      ...(courtOficioNum.trim() ? { oficioNumber: courtOficioNum.trim() } : {}),
      ...(courtAction === 'REITERATE_15D'
        ? {
            enviadoDiretorProvincial: true,
            ...(courtDirProvRef.trim() ? { diretorProvincialRef: courtDirProvRef.trim() } : {}),
            enviadoDelegadoMinint: true,
            ...(courtMinintRef.trim() ? { delegadoMinintRef: courtMinintRef.trim() } : {}),
            copiaDiretorGeral: true,
            ...(courtDgRef.trim() ? { copiaDiretorGeralRef: courtDgRef.trim() } : {}),
            ...(courtObs.trim() ? { observacoes: courtObs.trim() } : {})
          }
        : {}),
      ...(courtAction === 'RECORD_RESPONSE'
        ? { courtConfirmationNotes: courtRespNotes.trim() || 'Sentença/Acórdão recebido.' }
        : {}),
      operationId: makeOpId('crt'),
      expectedVersion: inmate.version
    };

    if (!apiActive) {
      const res = pnapStore.manageAdmissionCourtOficioOffline(currentUser, admission.admissionId, payload);
      if (!res.success) {
        setFeedback({ type: 'err', text: res.message });
        return;
      }
      setFeedback({ type: 'ok', text: res.message });
      setObsModal(null);
      return;
    }
    setBusy(true);
    try {
      const res = await manageAdmissionCourtOficioViaApi(admission.admissionId, payload);
      pnapStore.upsertLiveAdmission(res.admission);
      pnapStore.upsertLiveInmate(res.inmate);
      setFeedback({
        type: 'ok',
        text: `Ofício Judicial atualizado (${res.admission.courtRequestTask?.status || ''}).`
      });
      setObsModal(null);
      void loadData();
    } catch (err) {
      handleApiError(err, 'Erro na tramitação do Ofício ao Juiz.');
    } finally {
      setBusy(false);
    }
  };

  // Submeter Ensino e Formação
  const eduPriorityPreview = useMemo(() => {
    if (!eduInmate) return { prioridadeAplicada: false, prioridadeMotivos: [] as string[] };
    return computeEducationPriorityFlags({
      inmate: eduInmate,
      leituraEscrita: eduLeitura,
      modalidade: eduModalidade
    });
  }, [eduInmate, eduLeitura, eduModalidade]);

  const handleSubmitEducation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eduInmate) {
      setFeedback({ type: 'err', text: 'Selecione o recluso (FUR).' });
      return;
    }
    const adm = latestAdmissionByFur.get(eduInmate.inmateId);
    const payload = {
      ...(editingEdu ? { educationId: editingEdu.id } : {}),
      furId: eduInmate.inmateId,
      internamentoId: editingEdu?.internamentoId || adm?.admissionId || eduInmate.admission?.admissionId,
      modalidade: eduModalidade,
      curso: eduCurso.trim(),
      instituicaoFormador: eduInstituicao.trim(),
      dataInicio: eduInicio,
      ...(eduFimPrev.trim() ? { dataFimPrevista: eduFimPrev.trim() } : {}),
      frequencia: eduFrequencia.trim() || 'Regular',
      assiduidadePercent: eduAssiduidade,
      aproveitamento: eduAproveitamento,
      ...(eduCertificacao.trim() ? { certificacao: eduCertificacao.trim() } : {}),
      estado: eduEstado,
      ...(eduProxAval.trim() ? { proximaAvaliacaoAt: eduProxAval.trim() } : {}),
      leituraEscrita: eduLeitura,
      operationId: makeOpId('edu'),
      ...(editingEdu ? { expectedVersion: editingEdu.version } : {})
    };

    if (!apiActive) {
      const res = pnapStore.upsertRehabEducationOffline(currentUser, payload);
      if (!res.success) {
        setFeedback({ type: 'err', text: res.message });
        return;
      }
      setFeedback({ type: 'ok', text: res.message });
      setShowEduModal(false);
      return;
    }

    setBusy(true);
    try {
      const res = await upsertRehabEducationViaApi(payload);
      pnapStore.upsertLiveInmate(res.inmate);
      await loadData();
      setFeedback({ type: 'ok', text: `Matrícula "${res.education.curso}" gravada.` });
      setShowEduModal(false);
    } catch (err) {
      handleApiError(err, 'Erro ao gravar matrícula em Ensino/Formação.');
    } finally {
      setBusy(false);
    }
  };

  // Submeter Trabalho e Oficinas
  const workValidationPreview = useMemo(
    () =>
      validateWorkRegistrationPayload({
        atividade: workAtividade,
        entidade: workEntidade,
        tipoEntidade: workTipoEntidade,
        local: workLocal,
        consentimentoExpresso: workConsentimento,
        assiduidadePercent: workAssiduidade,
        remuneracaoPeculio: workPeculio
      }),
    [workAtividade, workEntidade, workTipoEntidade, workLocal, workConsentimento, workAssiduidade, workPeculio]
  );

  const handleSubmitWork = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workInmate) {
      setFeedback({ type: 'err', text: 'Selecione o recluso (FUR).' });
      return;
    }
    if (!workValidationPreview.valid) {
      setFeedback({ type: 'err', text: workValidationPreview.message || 'Dados inválidos.' });
      return;
    }
    const adm = latestAdmissionByFur.get(workInmate.inmateId);
    const payload = {
      ...(editingWork ? { workId: editingWork.id } : {}),
      furId: workInmate.inmateId,
      internamentoId: editingWork?.internamentoId || adm?.admissionId || workInmate.admission?.admissionId,
      atividade: workAtividade.trim(),
      entidade: workEntidade.trim(),
      tipoEntidade: workTipoEntidade,
      local: workLocal.trim(),
      tipoTrabalho: workTipo,
      aptidaoFisicoMental: workAptidao,
      consentimentoExpresso: workTipoEntidade === 'PRIVADA' ? workConsentimento : workConsentimento || undefined,
      ...(workConsentRef.trim() ? { consentimentoDocRef: workConsentRef.trim() } : {}),
      horario: workHorario.trim(),
      assiduidadePercent: workAssiduidade,
      ...(workProducao.trim() ? { producao: workProducao.trim() } : {}),
      remuneracaoPeculio: Number(workPeculio) || 0,
      ...(workAcidentes.trim() ? { acidentes: workAcidentes.trim() } : {}),
      ...(workProxAval.trim() ? { proximaAvaliacaoAt: workProxAval.trim() } : {}),
      dataInicio: editingWork?.dataInicio || new Date().toISOString().slice(0, 10),
      estado: workEstado,
      operationId: makeOpId('wrk'),
      ...(editingWork ? { expectedVersion: editingWork.version } : {})
    };

    if (!apiActive) {
      const res = pnapStore.upsertRehabWorkOffline(currentUser, payload);
      if (!res.success) {
        setFeedback({ type: 'err', text: res.message });
        return;
      }
      setFeedback({ type: 'ok', text: res.message });
      setShowWorkModal(false);
      return;
    }

    setBusy(true);
    try {
      const res = await upsertRehabWorkViaApi(payload);
      pnapStore.upsertLiveInmate(res.inmate);
      await loadData();
      setFeedback({ type: 'ok', text: `Registo laboral "${res.work.atividade}" gravado.` });
      setShowWorkModal(false);
    } catch (err) {
      handleApiError(err, 'Erro ao gravar registo laboral.');
    } finally {
      setBusy(false);
    }
  };

  // Submeter Parecer Técnico
  const handleSubmitOpinion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!opInmate) {
      setFeedback({ type: 'err', text: 'Selecione o recluso (FUR).' });
      return;
    }
    const adm = latestAdmissionByFur.get(opInmate.inmateId);
    const payload = {
      furId: opInmate.inmateId,
      internamentoId: adm?.admissionId || opInmate.admission?.admissionId,
      finalidade: opFinalidade,
      estado: opEstado,
      evolucao: opEvolucao.trim(),
      escolaridadeFormacao: opEscolaridade.trim() || 'Acompanhamento escolar/formativo',
      participacao: opParticipacao.trim() || 'Regular',
      assiduidade: opAssiduidade.trim() || 'Conforme registo',
      aproveitamento: opAproveitamento.trim() || 'Em avaliação',
      trabalho: opTrabalho.trim() || opInmate.rehabilitation.jobAssignment || 'Sem afetação laboral',
      comportamento: opComportamento.trim() || opInmate.rehabilitation.conductClassification,
      ambienteFamiliar: opAmbienteFam.trim() || 'Contactos regulares',
      recomendacoes: opRecomendacoes.trim(),
      operationId: makeOpId('par')
    };

    if (!apiActive) {
      const res = pnapStore.upsertRehabOpinionOffline(currentUser, payload);
      if (!res.success) {
        setFeedback({ type: 'err', text: res.message });
        return;
      }
      setFeedback({ type: 'ok', text: res.message });
      setShowOpinionModal(false);
      return;
    }

    setBusy(true);
    try {
      const res = await upsertRehabOpinionViaApi(payload);
      pnapStore.upsertLiveInmate(res.inmate);
      await loadData();
      setFeedback({ type: 'ok', text: `Parecer ${res.opinion.parecerNumber} emitido (informativo).` });
      setShowOpinionModal(false);
    } catch (err) {
      handleApiError(err, 'Erro ao emitir parecer técnico.');
    } finally {
      setBusy(false);
    }
  };

  if (isHealthBlocked) {
    return (
      <div className="bg-rose-950/50 border border-rose-500/40 rounded-2xl p-5 flex items-center gap-3 text-sm text-rose-200">
        <Lock className="w-5 h-5 text-rose-400 shrink-0" />
        <span>Sigilo clínico ativo: o perfil HEALTH_SPECIALIST não opera o módulo Reabilitação.</span>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <button
          type="button"
          onClick={() => {
            setActiveTab('OBSERVACAO');
            setOnlyNoPlan(false);
          }}
          className="text-left bg-[#10233f] hover:border-blue-500/60 border border-blue-900/60 rounded-xl p-3 cursor-pointer"
        >
          <div className="text-[11px] text-slate-400 flex items-center justify-between">
            <span>Em Observação</span>
            <Clock className="w-3.5 h-3.5 text-amber-400" />
          </div>
          <div className="text-xl font-black text-white tabular-nums mt-1">{kpis.emObservacao}</div>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('OBSERVACAO');
            setOnlyNoPlan((prev) => !prev);
          }}
          className={`text-left bg-[#10233f] border rounded-xl p-3 cursor-pointer ${
            onlyNoPlan ? 'border-amber-400' : 'border-blue-900/60 hover:border-amber-500/60'
          }`}
        >
          <div className="text-[11px] text-slate-400 flex items-center justify-between">
            <span>Sem Plano Individual</span>
            <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
          </div>
          <div className="text-xl font-black text-amber-300 tabular-nums mt-1">
            {kpis.semPlanoIndividual}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('ENSINO')}
          className="text-left bg-[#10233f] hover:border-emerald-500/60 border border-blue-900/60 rounded-xl p-3 cursor-pointer"
        >
          <div className="text-[11px] text-slate-400 flex items-center justify-between">
            <span>Em Ensino/Formação</span>
            <BookOpen className="w-3.5 h-3.5 text-emerald-400" />
          </div>
          <div className="text-xl font-black text-emerald-300 tabular-nums mt-1">
            {kpis.emEnsinoFormacao}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('TRABALHO')}
          className="text-left bg-[#10233f] hover:border-blue-400/60 border border-blue-900/60 rounded-xl p-3 cursor-pointer"
        >
          <div className="text-[11px] text-slate-400 flex items-center justify-between">
            <span>Em Trabalho/Oficinas</span>
            <Hammer className="w-3.5 h-3.5 text-blue-400" />
          </div>
          <div className="text-xl font-black text-blue-300 tabular-nums mt-1">
            {kpis.emTrabalhoOficinas}
          </div>
        </button>
      </div>

      {/* Barra de Ações & Pesquisa */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {canManageRehabPlan(currentUser, provinceId).allowed && (
            <button
              type="button"
              onClick={() => openCreatePlanModal()}
              className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-3.5 py-2 rounded-xl text-xs cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Elaborar Plano Individual</span>
            </button>
          )}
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
            onClick={() => void loadData()}
            disabled={loading}
            className="flex items-center gap-1 bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 py-2 rounded-xl text-xs cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Atualizar</span>
          </button>
        </div>

        <div className="relative min-w-[220px] flex-1 max-w-xs">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Filtrar FUR, matrícula ou recluso..."
            className="w-full bg-[#10233f] border border-blue-800/70 rounded-xl pl-8 pr-7 py-2 text-xs text-white"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div
          className={`px-3.5 py-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 ${
            feedback.type === 'ok'
              ? 'bg-emerald-950/60 border-emerald-600/60 text-emerald-200'
              : 'bg-rose-950/60 border-rose-600/60 text-rose-200'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-blue-900/60 pb-2">
        {(
          [
            { id: 'OBSERVACAO', label: 'Triagem e Observação', icon: ClipboardCheck },
            { id: 'PLANOS', label: `Planos Individuais (${workspace.plans.length})`, icon: FileText },
            { id: 'ENSINO', label: `Ensino e Formação (${workspace.educations.length})`, icon: BookOpen },
            { id: 'TRABALHO', label: `Trabalho e Oficinas (${workspace.works.length})`, icon: Briefcase },
            { id: 'PARECERES', label: `Pareceres (${workspace.opinions.length})`, icon: FileSignature }
          ] as Array<{ id: RehabWorkspaceTab; label: string; icon: React.ComponentType<{ className?: string }> }>
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                active
                  ? 'bg-blue-600 text-white'
                  : 'bg-[#10233f] text-slate-300 hover:bg-blue-900/50'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: TRIAGEM E OBSERVAÇÃO (Art. 16.º–20.º NEP) */}
      {activeTab === 'OBSERVACAO' && (
        <div className="bg-[#10233f] border border-blue-900/50 rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#081322] text-slate-400 uppercase text-[10px]">
                <tr>
                  <th className="px-3 py-2.5">FUR</th>
                  <th className="px-3 py-2.5">Recluso</th>
                  <th className="px-3 py-2.5">Estatuto</th>
                  <th className="px-3 py-2.5">Dias Observação</th>
                  <th className="px-3 py-2.5">PIR/PIA</th>
                  <th className="px-3 py-2.5">Atividade Atual</th>
                  <th className="px-3 py-2.5">Estado</th>
                  <th className="px-3 py-2.5 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-blue-950/80">
                {consolidatedRows.map(({ inmate, admission, plan, activeEdu, activeWork, obsMetrics, hasPlan }) => {
                  const isHighlighted =
                    highlightedId &&
                    (highlightedId === inmate.inmateId || highlightedId === admission?.admissionId);
                  const canInterview =
                    admission &&
                    canRecordRehabPrimaryInterview(currentUser, inmate.provinceId, inmate.establishmentId)
                      .allowed;
                  const canProposeExt =
                    admission &&
                    !obsMetrics?.isConcluded &&
                    !obsMetrics?.hasPendingExtension &&
                    canProposeObservationExtension(currentUser, inmate.provinceId, inmate.establishmentId)
                      .allowed;
                  const canAuthExt =
                    admission &&
                    obsMetrics?.hasPendingExtension &&
                    canAuthorizeObservationExtension(currentUser, inmate.provinceId).allowed;
                  const canAct =
                    admission &&
                    !obsMetrics?.isConcluded &&
                    canSignDirectorObservationAct(currentUser, inmate.provinceId, inmate.establishmentId)
                      .allowed;
                  const canCourt =
                    admission &&
                    canManageRehabCourtRequest(currentUser, inmate.provinceId, inmate.establishmentId).allowed;
                  const canPlan = canManageRehabPlan(
                    currentUser,
                    inmate.provinceId,
                    inmate.establishmentId
                  ).allowed;

                  const activityLabel = activeWork
                    ? `Trabalho: ${activeWork.atividade}`
                    : activeEdu
                    ? `Ensino: ${activeEdu.curso}`
                    : inmate.rehabilitation.jobAssignment || 'Sem atividade';

                  return (
                    <tr
                      key={inmate.inmateId}
                      className={isHighlighted ? 'bg-blue-900/30' : 'hover:bg-[#0d1e36]'}
                    >
                      <td className="px-3 py-2.5 font-mono text-blue-300 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onOpenInmateDossierTab?.(inmate.inmateId, 'rehabilitation')}
                          className="hover:underline flex items-center gap-1 cursor-pointer"
                        >
                          <span>{inmate.profile.matricula}</span>
                          <ExternalLink className="w-3 h-3" />
                        </button>
                      </td>
                      <td className="px-3 py-2.5 text-white font-semibold">
                        <div>{inmate.profile.fullName}</div>
                        {admission?.rehabilitationIntake?.blocoRecomendado && (
                          <div className="text-[10px] text-emerald-300 font-normal">
                            Recomendação técnica: {admission.rehabilitationIntake.blocoRecomendado.replace('_', ' ')} (não auto-aloca)
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap text-slate-300">
                        {inmate.consolidatedLegalStatus || inmate.legal.legalStatus}
                      </td>
                      <td className="px-3 py-2.5 tabular-nums whitespace-nowrap">
                        {obsMetrics ? (
                          <div>
                            <span
                              className={`font-bold ${
                                obsMetrics.isOverdue
                                  ? 'text-rose-300'
                                  : obsMetrics.isConcluded
                                  ? 'text-emerald-300'
                                  : 'text-amber-300'
                              }`}
                            >
                              {obsMetrics.daysElapsed}d / {obsMetrics.hasAuthorizedExtension ? 'Prorr.' : '30d'}
                            </span>
                            {obsMetrics.hasPendingExtension && (
                              <span className="ml-1 text-[10px] bg-amber-950 text-amber-300 px-1.5 py-0.5 rounded">
                                Prorr. pendente SP
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-500">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        {hasPlan ? (
                          <span className="text-[11px] bg-emerald-950/70 text-emerald-300 border border-emerald-700/60 px-2 py-0.5 rounded font-mono">
                            {plan ? `${plan.tipo} v${plan.version}` : admOrRef(admission)}
                          </span>
                        ) : (
                          <span className="text-[11px] bg-amber-950/60 text-amber-300 border border-amber-700/60 px-2 py-0.5 rounded">
                            Sem PIR/PIA
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-slate-300 max-w-[190px] truncate">{activityLabel}</td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        {obsMetrics?.isConcluded ? (
                          <span className="text-[10px] bg-emerald-950 text-emerald-300 px-2 py-0.5 rounded font-semibold">
                            Acta OK · {admission?.courtRequestTask?.status || 'PENDENTE'}
                          </span>
                        ) : (
                          <span className="text-[10px] bg-blue-950 text-blue-200 px-2 py-0.5 rounded">
                            Em Observação · Juiz: {admission?.courtRequestTask?.status || 'PENDENTE'}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <div className="flex flex-wrap items-center justify-end gap-1">
                          {canInterview && admission && (
                            <button
                              type="button"
                              onClick={() => openPrimaryInterviewModal(inmate, admission)}
                              className="bg-blue-700 hover:bg-blue-600 text-white px-2 py-1 rounded text-[10px] font-semibold cursor-pointer"
                            >
                              {admission.rehabilitationIntake ? 'Rever Entrevista' : 'Entrevista 1.ª'}
                            </button>
                          )}
                          {canProposeExt && admission && (
                            <button
                              type="button"
                              onClick={() => {
                                setExtDias(15);
                                setExtMotivo('');
                                setExtDocRef('');
                                setObsModal({ mode: 'PROPOSE_EXT', inmate, admission });
                              }}
                              className="bg-amber-700 hover:bg-amber-600 text-white px-2 py-1 rounded text-[10px] font-semibold cursor-pointer"
                            >
                              Prorrogar
                            </button>
                          )}
                          {canAuthExt && admission && (
                            <button
                              type="button"
                              onClick={() => {
                                setAuthAprovar(true);
                                setAuthDespachoRef('');
                                setAuthNotas('');
                                setObsModal({ mode: 'AUTHORIZE_EXT', inmate, admission });
                              }}
                              className="bg-violet-700 hover:bg-violet-600 text-white px-2 py-1 rounded text-[10px] font-semibold cursor-pointer"
                            >
                              Autorizar SP
                            </button>
                          )}
                          {canAct && admission && (
                            <button
                              type="button"
                              onClick={() => {
                                setActSummary('');
                                setActSignedSpec(true);
                                setActSignedInmate(true);
                                setActSentProv(true);
                                setActProvRef('');
                                setObsModal({ mode: 'DIRECTOR_ACT', inmate, admission });
                              }}
                              className="bg-emerald-700 hover:bg-emerald-600 text-white px-2 py-1 rounded text-[10px] font-semibold cursor-pointer"
                            >
                              Acta Diretor
                            </button>
                          )}
                          {canCourt && admission && (
                            <button
                              type="button"
                              onClick={() => {
                                const task = admission.courtRequestTask;
                                setCourtAction(
                                  !task || task.status === 'PENDENTE'
                                    ? 'SEND_OFICIO'
                                    : task.status === 'ENVIADO'
                                    ? 'REITERATE_15D'
                                    : 'RECORD_RESPONSE'
                                );
                                setCourtOficioNum(task?.oficioNumber || '');
                                setCourtDirProvRef('');
                                setCourtMinintRef('');
                                setCourtDgRef('');
                                setCourtObs('');
                                setCourtRespNotes('');
                                setObsModal({ mode: 'COURT_OFICIO', inmate, admission });
                              }}
                              className="bg-slate-700 hover:bg-slate-600 text-slate-100 px-2 py-1 rounded text-[10px] font-semibold cursor-pointer"
                            >
                              Ofício Juiz
                            </button>
                          )}
                          {canPlan && (
                            <button
                              type="button"
                              onClick={() => openCreatePlanModal(inmate, plan)}
                              className="bg-teal-700 hover:bg-teal-600 text-white px-2 py-1 rounded text-[10px] font-semibold cursor-pointer"
                            >
                              {plan ? 'Rever Plano' : '+ PIR/PIA'}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {consolidatedRows.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-4 py-6 text-center text-slate-400">
                      Sem reclusos correspondentes na unidade.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: PLANOS INDIVIDUAIS (PIR / PIA) */}
      {activeTab === 'PLANOS' && (
        <div className="space-y-3">
          <div className="bg-[#10233f] border border-blue-900/50 rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#081322] text-slate-400 uppercase text-[10px]">
                  <tr>
                    <th className="px-3 py-2.5">FUR</th>
                    <th className="px-3 py-2.5">Recluso</th>
                    <th className="px-3 py-2.5">Tipo / N.º</th>
                    <th className="px-3 py-2.5">Regime Proposto</th>
                    <th className="px-3 py-2.5">Escolaridade / Trabalho</th>
                    <th className="px-3 py-2.5">Revisão</th>
                    <th className="px-3 py-2.5">Estado</th>
                    <th className="px-3 py-2.5 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-blue-950/80">
                  {workspace.plans
                    .filter((p) =>
                      matchesTerm([p.furId, p.matricula, p.inmateName, p.planNumber, p.trabalho, p.escolaridade])
                    )
                    .map((p) => {
                      const inm = scopedInmates.find((i) => i.inmateId === p.furId);
                      return (
                        <tr
                          key={p.id}
                          className={highlightedId === p.id ? 'bg-blue-900/30' : 'hover:bg-[#0d1e36]'}
                        >
                          <td className="px-3 py-2.5 font-mono text-blue-300 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => onOpenInmateDossierTab?.(p.furId, 'rehabilitation')}
                              className="hover:underline cursor-pointer"
                            >
                              {p.matricula}
                            </button>
                          </td>
                          <td className="px-3 py-2.5 text-white font-semibold">{p.inmateName}</td>
                          <td className="px-3 py-2.5 whitespace-nowrap">
                            <span className="font-mono text-emerald-300 font-bold">{p.tipo}</span>{' '}
                            <span className="text-slate-400">· {p.planNumber} (v{p.version})</span>
                          </td>
                          <td className="px-3 py-2.5 text-slate-200">{p.regimeProposto}</td>
                          <td className="px-3 py-2.5 text-slate-300">
                            {p.escolaridade} · {p.trabalho}
                          </td>
                          <td className="px-3 py-2.5 font-mono text-slate-300 whitespace-nowrap">
                            {p.proximaRevisaoAt ? p.proximaRevisaoAt.slice(0, 10) : '—'}
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap">
                            <span className="text-[10px] bg-blue-950 text-blue-200 px-2 py-0.5 rounded font-semibold">
                              {p.estado}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-right whitespace-nowrap space-x-1">
                            <button
                              type="button"
                              onClick={() => setHistoryPlan(p)}
                              className="bg-slate-800 hover:bg-slate-700 text-slate-200 px-2 py-1 rounded text-[10px] cursor-pointer"
                            >
                              <History className="w-3 h-3 inline mr-1" />
                              Versões ({p.versoes.length})
                            </button>
                            {canManageRehabPlan(currentUser, p.provinceId, p.estabelecimentoId).allowed &&
                              inm && (
                                <button
                                  type="button"
                                  onClick={() => openCreatePlanModal(inm, p)}
                                  className="bg-emerald-700 hover:bg-emerald-600 text-white px-2 py-1 rounded text-[10px] font-semibold cursor-pointer"
                                >
                                  Rever
                                </button>
                              )}
                          </td>
                        </tr>
                      );
                    })}
                  {workspace.plans.length === 0 && (
                    <tr>
                      <td colSpan={8} className="px-4 py-6 text-center text-slate-400">
                        Nenhum Plano Individual (PIR/PIA) registado.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: ENSINO E FORMAÇÃO */}
      {activeTab === 'ENSINO' && (
        <div className="space-y-3">
          {canManageRehabActivitiesAndOpinions(currentUser, provinceId).allowed && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setEditingEdu(null);
                  setEduSelectedIndex(null);
                  setEduInmate(null);
                  setEduModalidade('ESCOLARIDADE');
                  setEduCurso('');
                  setEduInstituicao('');
                  setEduLeitura('ELEMENTAR');
                  setEduAssiduidade(100);
                  setEduAproveitamento('EM_CURSO');
                  setEduCertificacao('');
                  setEduProxAval('');
                  setEduEstado('ATIVA');
                  setShowEduModal(true);
                }}
                className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-3.5 py-2 rounded-xl text-xs cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Matricular Ensino/Formação</span>
              </button>
            </div>
          )}
          <div className="bg-[#10233f] border border-blue-900/50 rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#081322] text-slate-400 uppercase text-[10px]">
                  <tr>
                    <th className="px-3 py-2.5">FUR</th>
                    <th className="px-3 py-2.5">Recluso</th>
                    <th className="px-3 py-2.5">Modalidade / Curso</th>
                    <th className="px-3 py-2.5">Prioridade Legal</th>
                    <th className="px-3 py-2.5">Assiduidade</th>
                    <th className="px-3 py-2.5">Aproveitamento</th>
                    <th className="px-3 py-2.5">Estado</th>
                    <th className="px-3 py-2.5 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-blue-950/80">
                  {workspace.educations
                    .filter((e) => matchesTerm([e.furId, e.matricula, e.inmateName, e.curso, e.instituicaoFormador]))
                    .map((edu) => {
                      const inm = scopedInmates.find((i) => i.inmateId === edu.furId);
                      return (
                        <tr
                          key={edu.id}
                          className={highlightedId === edu.id ? 'bg-blue-900/30' : 'hover:bg-[#0d1e36]'}
                        >
                          <td className="px-3 py-2.5 font-mono text-blue-300 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => onOpenInmateDossierTab?.(edu.furId, 'rehabilitation')}
                              className="hover:underline cursor-pointer"
                            >
                              {edu.matricula}
                            </button>
                          </td>
                          <td className="px-3 py-2.5 text-white font-semibold">{edu.inmateName}</td>
                          <td className="px-3 py-2.5">
                            <div className="text-white font-semibold">{edu.curso}</div>
                            <div className="text-[10px] text-slate-400">
                              {MODALIDADE_ENSINO_LABELS[edu.modalidade]} · {edu.instituicaoFormador}
                            </div>
                          </td>
                          <td className="px-3 py-2.5">
                            {edu.prioridadeAplicada ? (
                              <span className="text-[10px] bg-amber-950 text-amber-300 border border-amber-700/60 px-2 py-0.5 rounded font-semibold">
                                {edu.prioridadeMotivos[0] || 'Prioritário'}
                              </span>
                            ) : (
                              <span className="text-[10px] text-slate-400">Padrão</span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 tabular-nums text-slate-200">{edu.assiduidadePercent}%</td>
                          <td className="px-3 py-2.5 text-slate-300">{edu.aproveitamento || 'EM_CURSO'}</td>
                          <td className="px-3 py-2.5 whitespace-nowrap">
                            <span className="text-[10px] bg-blue-950 text-blue-200 px-2 py-0.5 rounded">
                              {edu.estado}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            {canManageRehabActivitiesAndOpinions(
                              currentUser,
                              edu.provinceId,
                              edu.estabelecimentoId
                            ).allowed &&
                              inm && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingEdu(edu);
                                    setEduInmate(inm);
                                    setEduModalidade(edu.modalidade);
                                    setEduCurso(edu.curso);
                                    setEduInstituicao(edu.instituicaoFormador);
                                    setEduInicio(edu.dataInicio);
                                    setEduFimPrev(edu.dataFimPrevista || '');
                                    setEduFrequencia(edu.frequencia);
                                    setEduAssiduidade(edu.assiduidadePercent);
                                    setEduAproveitamento(edu.aproveitamento || 'EM_CURSO');
                                    setEduCertificacao(edu.certificacao || '');
                                    setEduProxAval(edu.proximaAvaliacaoAt || '');
                                    setEduEstado(edu.estado);
                                    setShowEduModal(true);
                                  }}
                                  className="bg-blue-700 hover:bg-blue-600 text-white px-2 py-1 rounded text-[10px] cursor-pointer"
                                >
                                  Atualizar
                                </button>
                              )}
                          </td>
                        </tr>
                      );
                    })}
                  {workspace.educations.length === 0 && (
                    <tr>
                      <td colSpan={8} className="px-4 py-6 text-center text-slate-400">
                        Sem matrículas em Ensino e Formação.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: TRABALHO E OFICINAS */}
      {activeTab === 'TRABALHO' && (
        <div className="space-y-3">
          {canManageRehabActivitiesAndOpinions(currentUser, provinceId).allowed && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setEditingWork(null);
                  setWorkSelectedIndex(null);
                  setWorkInmate(null);
                  setWorkAtividade('');
                  setWorkEntidade('');
                  setWorkTipoEntidade('PUBLICA_EP');
                  setWorkLocal('');
                  setWorkTipo('OFICINA_EP');
                  setWorkAptidao('APTO');
                  setWorkConsentimento(false);
                  setWorkConsentRef('');
                  setWorkHorario('08h00–12h00');
                  setWorkAssiduidade(100);
                  setWorkProducao('');
                  setWorkPeculio(0);
                  setWorkAcidentes('');
                  setWorkProxAval('');
                  setWorkEstado('ATIVO');
                  setShowWorkModal(true);
                }}
                className="flex items-center gap-1.5 bg-blue-600 hover:bg-blue-500 text-white font-bold px-3.5 py-2 rounded-xl text-xs cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Registar Trabalho/Oficina</span>
              </button>
            </div>
          )}
          <div className="bg-[#10233f] border border-blue-900/50 rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#081322] text-slate-400 uppercase text-[10px]">
                  <tr>
                    <th className="px-3 py-2.5">FUR</th>
                    <th className="px-3 py-2.5">Recluso</th>
                    <th className="px-3 py-2.5">Atividade / Entidade</th>
                    <th className="px-3 py-2.5">Aptidão / Regime</th>
                    <th className="px-3 py-2.5">Consentimento</th>
                    <th className="px-3 py-2.5">Pecúlio (Kz)</th>
                    <th className="px-3 py-2.5">Estado</th>
                    <th className="px-3 py-2.5 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-blue-950/80">
                  {workspace.works
                    .filter((w) => matchesTerm([w.furId, w.matricula, w.inmateName, w.atividade, w.entidade]))
                    .map((w) => {
                      const inm = scopedInmates.find((i) => i.inmateId === w.furId);
                      return (
                        <tr
                          key={w.id}
                          className={highlightedId === w.id ? 'bg-blue-900/30' : 'hover:bg-[#0d1e36]'}
                        >
                          <td className="px-3 py-2.5 font-mono text-blue-300 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => onOpenInmateDossierTab?.(w.furId, 'rehabilitation')}
                              className="hover:underline cursor-pointer"
                            >
                              {w.matricula}
                            </button>
                          </td>
                          <td className="px-3 py-2.5 text-white font-semibold">{w.inmateName}</td>
                          <td className="px-3 py-2.5">
                            <div className="text-white font-semibold">{w.atividade}</div>
                            <div className="text-[10px] text-slate-400">
                              {w.entidade} · {w.local}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-slate-300 space-y-0.5">
                            <div>
                              {w.aptidaoFisicoMental} · {w.horario}
                            </div>
                            {(() => {
                              const wf = inm?.healthAlerts?.workFitness;
                              const wfStatus = wf?.status || 'PENDENTE';
                              return (
                                <div className="text-[10px] text-slate-400">
                                  Saúde:{' '}
                                  <span
                                    className={
                                      wfStatus === 'APTO'
                                        ? 'text-emerald-300 font-semibold'
                                        : wfStatus === 'APTO_COM_RESTRICOES'
                                        ? 'text-amber-300 font-semibold'
                                        : wfStatus === 'INAPTO_TEMPORARIO'
                                        ? 'text-rose-300 font-semibold'
                                        : 'text-slate-300'
                                    }
                                  >
                                    {WORK_FITNESS_CONCLUSION_LABELS[wfStatus]}
                                  </span>
                                  {wf?.functionalRestrictions ? ` · ${wf.functionalRestrictions}` : ''}
                                  {wf?.nextReviewAt ? ` · Rev.: ${wf.nextReviewAt}` : ''}
                                </div>
                              );
                            })()}
                          </td>
                          <td className="px-3 py-2.5">
                            {w.tipoEntidade === 'PRIVADA' ? (
                              <span className="text-[10px] bg-emerald-950 text-emerald-300 px-2 py-0.5 rounded font-semibold">
                                Privada · Consent. OK
                              </span>
                            ) : (
                              <span className="text-[10px] text-slate-400">Pública EP</span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 font-mono tabular-nums text-emerald-300 font-bold">
                            {Number(w.remuneracaoPeculio || 0).toLocaleString('pt-AO')} Kz
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap">
                            <span className="text-[10px] bg-blue-950 text-blue-200 px-2 py-0.5 rounded">
                              {w.estado}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            {canManageRehabActivitiesAndOpinions(
                              currentUser,
                              w.provinceId,
                              w.estabelecimentoId
                            ).allowed &&
                              inm && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingWork(w);
                                    setWorkInmate(inm);
                                    setWorkAtividade(w.atividade);
                                    setWorkEntidade(w.entidade);
                                    setWorkTipoEntidade(w.tipoEntidade);
                                    setWorkLocal(w.local);
                                    setWorkTipo(w.tipoTrabalho);
                                    setWorkAptidao(w.aptidaoFisicoMental);
                                    setWorkConsentimento(Boolean(w.consentimentoExpresso));
                                    setWorkConsentRef(w.consentimentoDocRef || '');
                                    setWorkHorario(w.horario);
                                    setWorkAssiduidade(w.assiduidadePercent);
                                    setWorkProducao(w.producao || '');
                                    setWorkPeculio(w.remuneracaoPeculio);
                                    setWorkAcidentes(w.acidentes || '');
                                    setWorkProxAval(w.proximaAvaliacaoAt || '');
                                    setWorkEstado(w.estado);
                                    setShowWorkModal(true);
                                  }}
                                  className="bg-blue-700 hover:bg-blue-600 text-white px-2 py-1 rounded text-[10px] cursor-pointer"
                                >
                                  Atualizar
                                </button>
                              )}
                          </td>
                        </tr>
                      );
                    })}
                  {workspace.works.length === 0 && (
                    <tr>
                      <td colSpan={8} className="px-4 py-6 text-center text-slate-400">
                        Sem registos em Trabalho e Oficinas.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: PARECERES TÉCNICOS (INFORMATIVOS / NÃO VINCULATIVOS) */}
      {activeTab === 'PARECERES' && (
        <div className="space-y-3">
          {canManageRehabActivitiesAndOpinions(currentUser, provinceId).allowed && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setOpSelectedIndex(null);
                  setOpInmate(null);
                  setOpFinalidade('GERAL');
                  setOpEstado('FAVORAVEL');
                  setOpEvolucao('');
                  setOpEscolaridade('');
                  setOpParticipacao('');
                  setOpAssiduidade('');
                  setOpAproveitamento('');
                  setOpTrabalho('');
                  setOpComportamento('');
                  setOpAmbienteFam('');
                  setOpRecomendacoes('');
                  setShowOpinionModal(true);
                }}
                className="flex items-center gap-1.5 bg-teal-600 hover:bg-teal-500 text-white font-bold px-3.5 py-2 rounded-xl text-xs cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Emitir Parecer Técnico</span>
              </button>
            </div>
          )}
          <div className="bg-[#10233f] border border-blue-900/50 rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#081322] text-slate-400 uppercase text-[10px]">
                  <tr>
                    <th className="px-3 py-2.5">N.º Parecer</th>
                    <th className="px-3 py-2.5">FUR</th>
                    <th className="px-3 py-2.5">Recluso</th>
                    <th className="px-3 py-2.5">Finalidade</th>
                    <th className="px-3 py-2.5">Evolução & Recomendações</th>
                    <th className="px-3 py-2.5">Natureza</th>
                    <th className="px-3 py-2.5">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-blue-950/80">
                  {workspace.opinions
                    .filter((o) =>
                      matchesTerm([o.furId, o.matricula, o.inmateName, o.parecerNumber, o.recomendacoes])
                    )
                    .map((op) => (
                      <tr
                        key={op.id}
                        className={highlightedId === op.id ? 'bg-blue-900/30' : 'hover:bg-[#0d1e36]'}
                      >
                        <td className="px-3 py-2.5 font-mono text-white whitespace-nowrap">{op.parecerNumber}</td>
                        <td className="px-3 py-2.5 font-mono text-blue-300 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => onOpenInmateDossierTab?.(op.furId, 'rehabilitation')}
                            className="hover:underline cursor-pointer"
                          >
                            {op.matricula}
                          </button>
                        </td>
                        <td className="px-3 py-2.5 text-white font-semibold">{op.inmateName}</td>
                        <td className="px-3 py-2.5 text-slate-300">{op.finalidade || 'GERAL'}</td>
                        <td className="px-3 py-2.5 text-slate-200 max-w-xs">
                          <div className="truncate font-medium">{op.evolucao}</div>
                          <div className="text-[10px] text-slate-400 truncate">{op.recomendacoes}</div>
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <span className="text-[10px] bg-slate-800 text-slate-300 border border-slate-700 px-2 py-0.5 rounded">
                            Informativo / Não Vinculativo
                          </span>
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <span
                            className={`text-[10px] px-2 py-0.5 rounded font-bold ${
                              op.estado === 'FAVORAVEL'
                                ? 'bg-emerald-950 text-emerald-300'
                                : op.estado === 'DESFAVORAVEL'
                                ? 'bg-rose-950 text-rose-300'
                                : 'bg-amber-950 text-amber-300'
                            }`}
                          >
                            {op.estado}
                          </span>
                        </td>
                      </tr>
                    ))}
                  {workspace.opinions.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-4 py-6 text-center text-slate-400">
                        Sem pareceres técnicos emitidos.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ENTREVISTA PRIMÁRIA (Art. 16.º NEP) */}
      {interviewTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitPrimaryInterview}
            className="bg-[#0b192c] border border-blue-800 rounded-2xl w-full max-w-2xl p-5 space-y-3 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-blue-900/60 pb-2.5">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <GraduationCap className="w-4 h-4 text-emerald-400" />
                  Entrevista Primária de Reabilitação (Art. 16.º NEP)
                </h3>
                <div className="text-[11px] text-slate-400">
                  {interviewTarget.inmate.profile.fullName} · {interviewTarget.inmate.profile.matricula}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInterviewTarget(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Escolaridade Efetiva *</label>
                <input
                  type="text"
                  value={intEscolaridade}
                  onChange={(e) => setIntEscolaridade(e.target.value)}
                  className="w-full bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
                  required
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Leitura / Escrita *</label>
                <select
                  value={intLeitura}
                  onChange={(e) => setIntLeitura(e.target.value as typeof intLeitura)}
                  className="w-full bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
                >
                  <option value="DOMINA">Domina Leitura e Escrita</option>
                  <option value="ELEMENTAR">Elementar</option>
                  <option value="ANALFABETO">Analfabeto (Prioridade Legal)</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Profissão Anterior</label>
                <input
                  type="text"
                  value={intProfissao}
                  onChange={(e) => setIntProfissao(e.target.value)}
                  className="w-full bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Aptidões (separadas por vírgula)</label>
                <input
                  type="text"
                  value={intAptidoes}
                  onChange={(e) => setIntAptidoes(e.target.value)}
                  className="w-full bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Ambiente Familiar *</label>
                <input
                  type="text"
                  value={intAmbienteFamiliar}
                  onChange={(e) => setIntAmbienteFamiliar(e.target.value)}
                  className="w-full bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
                  required
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Contactos Familiares</label>
                <input
                  type="text"
                  value={intContactosFam}
                  onChange={(e) => setIntContactosFam(e.target.value)}
                  className="w-full bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Necessidades Escolares</label>
                <input
                  type="text"
                  value={intNecEscolares}
                  onChange={(e) => setIntNecEscolares(e.target.value)}
                  className="w-full bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Necessidades Laborais</label>
                <input
                  type="text"
                  value={intNecLaborais}
                  onChange={(e) => setIntNecLaborais(e.target.value)}
                  className="w-full bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">
                  Família Delitiva (Recomendação Técnica)
                </label>
                <select
                  value={intFamiliaDelitiva}
                  onChange={(e) =>
                    setIntFamiliaDelitiva(e.target.value as RehabilitationCrimeFamilyBucket)
                  }
                  className="w-full bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
                >
                  {(Object.keys(REHAB_CRIME_BUCKET_LABELS) as RehabilitationCrimeFamilyBucket[]).map(
                    (k) => (
                      <option key={k} value={k}>
                        {REHAB_CRIME_BUCKET_LABELS[k]}
                      </option>
                    )
                  )}
                </select>
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Conflitos / Coarguidos</label>
                <input
                  type="text"
                  value={intConflitos}
                  onChange={(e) => setIntConflitos(e.target.value)}
                  className="w-full bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
                />
              </div>
            </div>

            <div className="bg-emerald-950/40 border border-emerald-700/50 rounded-xl px-3 py-2 text-[11px] text-emerald-200">
              Recomendação técnica: <strong>{resolveTechnicalBlockRecommendation(intFamiliaDelitiva).label}</strong> (sem alteração automática de cela).
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setInterviewTarget(null)}
                className="bg-slate-800 hover:bg-slate-700 text-slate-300 px-3 py-1.5 rounded-xl text-xs cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busy}
                className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-4 py-1.5 rounded-xl text-xs cursor-pointer"
              >
                Registar Entrevista
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: PRORROGAÇÃO / ACTA DIRETOR / OFÍCIO JUIZ */}
      {obsModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitObsModal}
            className="bg-[#0b192c] border border-blue-800 rounded-2xl w-full max-w-lg p-5 space-y-3"
          >
            <div className="flex items-center justify-between border-b border-blue-900/60 pb-2.5">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Scale className="w-4 h-4 text-amber-400" />
                  {obsModal.mode === 'PROPOSE_EXT'
                    ? 'Propor Prorrogação da Observação (Diretor EP)'
                    : obsModal.mode === 'AUTHORIZE_EXT'
                    ? 'Homologar Prorrogação (Diretor Local SP)'
                    : obsModal.mode === 'DIRECTOR_ACT'
                    ? 'Acta de Conclusão de Observação (Art. 19.º n.º 2)'
                    : 'Pedido de Certidão / Sentença ao Juiz (Art. 20.º)'}
                </h3>
                <div className="text-[11px] text-slate-400">
                  {obsModal.inmate.profile.fullName} · {obsModal.inmate.profile.matricula}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setObsModal(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {obsModal.mode === 'PROPOSE_EXT' && (
              <div className="space-y-2.5 text-xs">
                <div>
                  <label className="block text-[10px] text-slate-400 mb-1">Dias Adicionais (1–30) *</label>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={extDias}
                    onChange={(e) => setExtDias(Number(e.target.value))}
                    className="w-full bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-400 mb-1">Fundamentação *</label>
                  <textarea
                    value={extMotivo}
                    onChange={(e) => setExtMotivo(e.target.value)}
                    rows={3}
                    className="w-full bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-400 mb-1">Ref. Proposta</label>
                  <input
                    type="text"
                    value={extDocRef}
                    onChange={(e) => setExtDocRef(e.target.value)}
                    className="w-full bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white font-mono"
                  />
                </div>
              </div>
            )}

            {obsModal.mode === 'AUTHORIZE_EXT' && (
              <div className="space-y-2.5 text-xs">
                <div className="bg-[#10233f] border border-blue-900 rounded-xl p-2.5 text-[11px] text-slate-200">
                  Proposta: +{obsModal.admission.observationConclusionAct?.prorrogacao?.diasAdicionais}d ·{' '}
                  {obsModal.admission.observationConclusionAct?.prorrogacao?.motivo}
                </div>
                <select
                  value={authAprovar ? 'APROVAR' : 'REJEITAR'}
                  onChange={(e) => setAuthAprovar(e.target.value === 'APROVAR')}
                  className="w-full bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
                >
                  <option value="APROVAR">Autorizar Prorrogação</option>
                  <option value="REJEITAR">Rejeitar Proposta</option>
                </select>
                <input
                  type="text"
                  value={authDespachoRef}
                  onChange={(e) => setAuthDespachoRef(e.target.value)}
                  placeholder="Ref. Despacho Diretor Local SP"
                  className="w-full bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white font-mono"
                />
                <input
                  type="text"
                  value={authNotas}
                  onChange={(e) => setAuthNotas(e.target.value)}
                  placeholder="Notas da decisão"
                  className="w-full bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
                />
              </div>
            )}

            {obsModal.mode === 'DIRECTOR_ACT' && (
              <div className="space-y-2.5 text-xs">
                <textarea
                  value={actSummary}
                  onChange={(e) => setActSummary(e.target.value)}
                  rows={3}
                  placeholder="Síntese da entrevista presencial (Art. 19.º n.º 2) *"
                  className="w-full bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
                  required
                />
                <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={actSignedSpec}
                    onChange={(e) => setActSignedSpec(e.target.checked)}
                  />
                  <span>Assinada por Especialistas de Reabilitação</span>
                </label>
                <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={actSignedInmate}
                    onChange={(e) => setActSignedInmate(e.target.checked)}
                  />
                  <span>Assinatura / Impressão Digital do Recluso</span>
                </label>
                <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={actSentProv}
                    onChange={(e) => setActSentProv(e.target.checked)}
                  />
                  <span>Enviar cópia à Direção Provincial SP</span>
                </label>
                {actSentProv && (
                  <input
                    type="text"
                    value={actProvRef}
                    onChange={(e) => setActProvRef(e.target.value)}
                    placeholder="Ref. Ofício à Direção Provincial"
                    className="w-full bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white font-mono"
                  />
                )}
              </div>
            )}

            {obsModal.mode === 'COURT_OFICIO' && (
              <div className="space-y-2.5 text-xs">
                {(() => {
                  const check15 = validateCourtRequest15dInsistence(obsModal.admission.courtRequestTask);
                  return (
                    <>
                      <select
                        value={courtAction}
                        onChange={(e) => setCourtAction(e.target.value as typeof courtAction)}
                        className="w-full bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
                      >
                        <option value="SEND_OFICIO">Enviar Ofício Inicial ao Juiz (30d)</option>
                        <option value="REITERATE_15D" disabled={!check15.allowed}>
                          Registar Insistência Única 15d {check15.allowed ? '' : '(Bloqueada)'}
                        </option>
                        <option value="RECORD_RESPONSE">Registar Resposta do Tribunal</option>
                      </select>
                      {!check15.allowed && courtAction === 'REITERATE_15D' && (
                        <div className="text-[11px] text-rose-300">{check15.message}</div>
                      )}
                    </>
                  );
                })()}
                <input
                  type="text"
                  value={courtOficioNum}
                  onChange={(e) => setCourtOficioNum(e.target.value)}
                  placeholder="N.º Ofício (auto se vazio)"
                  className="w-full bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white font-mono"
                />
                {courtAction === 'REITERATE_15D' && (
                  <div className="space-y-2 p-2.5 rounded-xl bg-[#10233f] border border-blue-900/60">
                    <div className="text-[10px] font-bold text-amber-300">
                      Comunicação Obrigatória na Insistência (15d)
                    </div>
                    <input
                      type="text"
                      value={courtDirProvRef}
                      onChange={(e) => setCourtDirProvRef(e.target.value)}
                      placeholder="Ref. Diretor Provincial SP"
                      className="w-full bg-[#0b192c] border border-blue-800 rounded-lg px-2.5 py-1.5 text-white font-mono"
                    />
                    <input
                      type="text"
                      value={courtMinintRef}
                      onChange={(e) => setCourtMinintRef(e.target.value)}
                      placeholder="Ref. Delegado Provincial MININT"
                      className="w-full bg-[#0b192c] border border-blue-800 rounded-lg px-2.5 py-1.5 text-white font-mono"
                    />
                    <input
                      type="text"
                      value={courtDgRef}
                      onChange={(e) => setCourtDgRef(e.target.value)}
                      placeholder="Ref. Cópia Diretor Geral SP"
                      className="w-full bg-[#0b192c] border border-blue-800 rounded-lg px-2.5 py-1.5 text-white font-mono"
                    />
                    <input
                      type="text"
                      value={courtObs}
                      onChange={(e) => setCourtObs(e.target.value)}
                      placeholder="Observações"
                      className="w-full bg-[#0b192c] border border-blue-800 rounded-lg px-2.5 py-1.5 text-white"
                    />
                  </div>
                )}
                {courtAction === 'RECORD_RESPONSE' && (
                  <textarea
                    value={courtRespNotes}
                    onChange={(e) => setCourtRespNotes(e.target.value)}
                    rows={2}
                    placeholder="Notas de confirmação / certidão recebida *"
                    className="w-full bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
                    required
                  />
                )}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setObsModal(null)}
                className="bg-slate-800 hover:bg-slate-700 text-slate-300 px-3 py-1.5 rounded-xl text-xs cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busy}
                className="bg-blue-600 hover:bg-blue-500 text-white font-bold px-4 py-1.5 rounded-xl text-xs cursor-pointer"
              >
                Confirmar
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: ELABORAR / REVER PLANO INDIVIDUAL (PIR / PIA) */}
      {showPlanModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitPlan}
            className="bg-[#0b192c] border border-blue-800 rounded-2xl w-full max-w-2xl p-5 space-y-3 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-blue-900/60 pb-2.5">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <FileText className="w-4 h-4 text-emerald-400" />
                  {editingPlan
                    ? `Rever ${editingPlan.tipo} (${editingPlan.planNumber} · v${editingPlan.version})`
                    : `Elaborar Plano Individual (${planInmate ? resolvePlanKindForInmate(planInmate) : 'PIR / PIA'})`}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowPlanModal(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!editingPlan && (
              <InmateSmartFinder
                currentUser={currentUser}
                provinceId={provinceId}
                apiActive={apiActive}
                custodyScope="ACTIVE"
                restrictToOperableJurisdiction
                selectedItem={planSelectedIndex}
                onSelect={async (item) => {
                  setPlanSelectedIndex(item);
                  const found = await resolveInmateByIndex(item);
                  setPlanInmate(found);
                  if (found) {
                    setPlanEscolaridade(found.rehabilitation.educationLevel || '');
                    setPlanTrabalho(found.rehabilitation.jobAssignment || '');
                  }
                }}
                onClear={() => {
                  setPlanSelectedIndex(null);
                  setPlanInmate(null);
                }}
              />
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Estado do Plano</label>
                <select
                  value={planEstado}
                  onChange={(e) => setPlanEstado(e.target.value as typeof planEstado)}
                  className="w-full bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
                >
                  <option value="RASCUNHO">Rascunho</option>
                  <option value="ATIVO">Ativo</option>
                  <option value="REVISAO">Em Revisão</option>
                  <option value="CONCLUIDO">Concluído</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Regime Proposto</label>
                <select
                  value={planRegime}
                  onChange={(e) => setPlanRegime(e.target.value as PrisonRegime)}
                  className="w-full bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
                >
                  <option value="FECHADO">Fechado</option>
                  <option value="SEMIABERTO">Semiaberto</option>
                  <option value="ABERTO">Aberto</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Próxima Revisão</label>
                <input
                  type="date"
                  value={planProximaRev}
                  onChange={(e) => setPlanProximaRev(e.target.value)}
                  className="w-full bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <input
                type="text"
                value={planTrabalho}
                onChange={(e) => setPlanTrabalho(e.target.value)}
                placeholder="Trabalho / Oficina *"
                className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
                required
              />
              <input
                type="text"
                value={planFormacao}
                onChange={(e) => setPlanFormacao(e.target.value)}
                placeholder="Formação Profissional *"
                className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
                required
              />
              <input
                type="text"
                value={planEscolaridade}
                onChange={(e) => setPlanEscolaridade(e.target.value)}
                placeholder="Escolaridade / Alfabetização *"
                className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
                required
              />
              <input
                type="text"
                value={planAtividades}
                onChange={(e) => setPlanAtividades(e.target.value)}
                placeholder="Atividades Formativas"
                className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
              />
              <input
                type="text"
                value={planTemposLivres}
                onChange={(e) => setPlanTemposLivres(e.target.value)}
                placeholder="Ocupação de Tempos Livres"
                className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
              />
              <input
                type="text"
                value={planResponsaveis}
                onChange={(e) => setPlanResponsaveis(e.target.value)}
                placeholder="Responsáveis Técnicos (vírgula)"
                className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
              />
              <input
                type="text"
                value={planNecEspeciais}
                onChange={(e) => setPlanNecEspeciais(e.target.value)}
                placeholder="Necessidades Especiais"
                className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
              />
              <input
                type="text"
                value={planFlexibilidade}
                onChange={(e) => setPlanFlexibilidade(e.target.value)}
                placeholder="Medidas de Flexibilidade"
                className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
              />
            </div>

            {editingPlan && (
              <input
                type="text"
                value={planMotivoAlt}
                onChange={(e) => setPlanMotivoAlt(e.target.value)}
                placeholder="Motivo da revisão *"
                className="w-full bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-xs text-white"
                required
              />
            )}

            <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={planAssinatura}
                onChange={(e) => setPlanAssinatura(e.target.checked)}
              />
              <span>Assinatura / Impressão Digital do Recluso recolhida</span>
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowPlanModal(false)}
                className="bg-slate-800 hover:bg-slate-700 text-slate-300 px-3 py-1.5 rounded-xl text-xs cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busy || !planInmate}
                className="bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold px-4 py-1.5 rounded-xl text-xs cursor-pointer"
              >
                Gravar Plano
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: HISTÓRICO IMUTÁVEL DE VERSÕES PIR/PIA */}
      {historyPlan && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 flex items-center justify-center p-4">
          <div className="bg-[#0b192c] border border-blue-800 rounded-2xl w-full max-w-xl p-5 space-y-3 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-blue-900/60 pb-2.5">
              <div className="text-sm font-bold text-white">
                Histórico de Versões · {historyPlan.tipo} {historyPlan.planNumber}
              </div>
              <button
                type="button"
                onClick={() => setHistoryPlan(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 text-xs">
              {historyPlan.versoes.map((v) => (
                <div
                  key={v.versaoNumero}
                  className="bg-[#10233f] border border-blue-900/50 rounded-xl p-3 space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <strong className="text-emerald-300">
                      v{v.versaoNumero} · {v.estado} · {v.regimeProposto}
                    </strong>
                    <span className="font-mono text-[10px] text-slate-400">
                      {v.registadoAt.slice(0, 16).replace('T', ' ')} · {v.registadoPorNome}
                    </span>
                  </div>
                  <div className="text-slate-200">
                    Escolaridade: {v.escolaridade} · Formação: {v.formacao} · Trabalho: {v.trabalho}
                  </div>
                  {v.motivoAlteracao && (
                    <div className="text-[11px] text-amber-300">Motivo: {v.motivoAlteracao}</div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ENSINO E FORMAÇÃO */}
      {showEduModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitEducation}
            className="bg-[#0b192c] border border-blue-800 rounded-2xl w-full max-w-xl p-5 space-y-3 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-blue-900/60 pb-2.5">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-emerald-400" />
                {editingEdu ? 'Atualizar Matrícula Ensino/Formação' : 'Matricular em Ensino/Formação'}
              </h3>
              <button
                type="button"
                onClick={() => setShowEduModal(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!editingEdu && (
              <InmateSmartFinder
                currentUser={currentUser}
                provinceId={provinceId}
                apiActive={apiActive}
                custodyScope="ACTIVE"
                restrictToOperableJurisdiction
                selectedItem={eduSelectedIndex}
                onSelect={async (item) => {
                  setEduSelectedIndex(item);
                  setEduInmate(await resolveInmateByIndex(item));
                }}
                onClear={() => {
                  setEduSelectedIndex(null);
                  setEduInmate(null);
                }}
              />
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <select
                value={eduModalidade}
                onChange={(e) => setEduModalidade(e.target.value as ModalidadeEnsinoFormacao)}
                className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
              >
                {(Object.keys(MODALIDADE_ENSINO_LABELS) as ModalidadeEnsinoFormacao[]).map((k) => (
                  <option key={k} value={k}>
                    {MODALIDADE_ENSINO_LABELS[k]}
                  </option>
                ))}
              </select>
              <select
                value={eduLeitura}
                onChange={(e) => setEduLeitura(e.target.value as typeof eduLeitura)}
                className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
              >
                <option value="DOMINA">Domina Leitura/Escrita</option>
                <option value="ELEMENTAR">Leitura Elementar</option>
                <option value="ANALFABETO">Analfabeto (Prioridade Legal)</option>
              </select>
              <input
                type="text"
                value={eduCurso}
                onChange={(e) => setEduCurso(e.target.value)}
                placeholder="Curso / Nível Escolar *"
                className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
                required
              />
              <input
                type="text"
                value={eduInstituicao}
                onChange={(e) => setEduInstituicao(e.target.value)}
                placeholder="Instituição / Formador *"
                className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
                required
              />
              <input
                type="date"
                value={eduInicio}
                onChange={(e) => setEduInicio(e.target.value)}
                className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
                required
              />
              <input
                type="date"
                value={eduProxAval}
                onChange={(e) => setEduProxAval(e.target.value)}
                title="Próxima Avaliação"
                className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
              />
              <input
                type="number"
                min={0}
                max={100}
                value={eduAssiduidade}
                onChange={(e) => setEduAssiduidade(Number(e.target.value))}
                placeholder="Assiduidade (%)"
                className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
              />
              <select
                value={eduAproveitamento}
                onChange={(e) => setEduAproveitamento(e.target.value as typeof eduAproveitamento)}
                className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
              >
                <option value="EM_CURSO">Em Curso</option>
                <option value="APROVADO">Aprovado</option>
                <option value="REPROVADO">Reprovado</option>
                <option value="DESISTENCIA">Desistência</option>
              </select>
              <input
                type="text"
                value={eduCertificacao}
                onChange={(e) => setEduCertificacao(e.target.value)}
                placeholder="Certificação (se emitida)"
                className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
              />
              <select
                value={eduEstado}
                onChange={(e) => setEduEstado(e.target.value as typeof eduEstado)}
                className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
              >
                <option value="ATIVA">Ativa</option>
                <option value="CONCLUIDA">Concluída</option>
                <option value="INTERROMPIDA">Interrompida</option>
              </select>
            </div>

            {eduPriorityPreview.prioridadeAplicada && (
              <div className="bg-amber-950/50 border border-amber-700/60 rounded-xl px-3 py-2 text-[11px] text-amber-200">
                {eduPriorityPreview.prioridadeMotivos.join(' · ')}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowEduModal(false)}
                className="bg-slate-800 hover:bg-slate-700 text-slate-300 px-3 py-1.5 rounded-xl text-xs cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busy || !eduInmate}
                className="bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold px-4 py-1.5 rounded-xl text-xs cursor-pointer"
              >
                Gravar Matrícula
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: TRABALHO E OFICINAS (Consentimento Art. 60.º n.º 4) */}
      {showWorkModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitWork}
            className="bg-[#0b192c] border border-blue-800 rounded-2xl w-full max-w-xl p-5 space-y-3 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-blue-900/60 pb-2.5">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Hammer className="w-4 h-4 text-blue-400" />
                {editingWork ? 'Atualizar Registo Laboral' : 'Registar Trabalho / Oficina'}
              </h3>
              <button
                type="button"
                onClick={() => setShowWorkModal(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!editingWork && (
              <InmateSmartFinder
                currentUser={currentUser}
                provinceId={provinceId}
                apiActive={apiActive}
                custodyScope="ACTIVE"
                restrictToOperableJurisdiction
                selectedItem={workSelectedIndex}
                onSelect={async (item) => {
                  setWorkSelectedIndex(item);
                  setWorkInmate(await resolveInmateByIndex(item));
                }}
                onClear={() => {
                  setWorkSelectedIndex(null);
                  setWorkInmate(null);
                }}
              />
            )}

            {workInmate && (() => {
              const wf = workInmate.healthAlerts?.workFitness;
              const wfStatus = wf?.status || 'PENDENTE';
              return (
                <div className="bg-[#10233f] border border-emerald-800/50 rounded-xl px-3 py-2 text-[11px] space-y-0.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-emerald-300">
                      Aptidão Médica Laboral (Projeção Sanitizada — Saúde):
                    </span>
                    <span className="font-semibold text-white">
                      {WORK_FITNESS_CONCLUSION_LABELS[wfStatus]}
                    </span>
                  </div>
                  <div className="text-slate-300">
                    {wf?.evaluatedAt
                      ? `Avaliação: ${wf.evaluatedAt} · Próxima revisão: ${wf.nextReviewAt || '—'}`
                      : 'Aptidão médica laboral pendente de avaliação clínica pelo serviço de Saúde.'}
                    {wf?.functionalRestrictions ? ` · Restrições: ${wf.functionalRestrictions}` : ''}
                  </div>
                </div>
              );
            })()}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <input
                type="text"
                value={workAtividade}
                onChange={(e) => setWorkAtividade(e.target.value)}
                placeholder="Atividade / Oficina *"
                className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
                required
              />
              <input
                type="text"
                value={workEntidade}
                onChange={(e) => setWorkEntidade(e.target.value)}
                placeholder="Entidade *"
                className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
                required
              />
              <select
                value={workTipoEntidade}
                onChange={(e) => setWorkTipoEntidade(e.target.value as TipoEntidadeTrabalho)}
                className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
              >
                {(Object.keys(TIPO_ENTIDADE_TRABALHO_LABELS) as TipoEntidadeTrabalho[]).map((k) => (
                  <option key={k} value={k}>
                    {TIPO_ENTIDADE_TRABALHO_LABELS[k]}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={workLocal}
                onChange={(e) => setWorkLocal(e.target.value)}
                placeholder="Local / Oficina *"
                className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
                required
              />
              <select
                value={workTipo}
                onChange={(e) => setWorkTipo(e.target.value as typeof workTipo)}
                className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
              >
                <option value="OFICINA_EP">Oficina do EP</option>
                <option value="SERVICOS_INTERNOS">Serviços Internos</option>
                <option value="AGROPECUARIA">Agropecuária</option>
                <option value="EXTERNO_PROTOCOLADO">Externo Protocolado</option>
              </select>
              <select
                value={workAptidao}
                onChange={(e) => setWorkAptidao(e.target.value as typeof workAptidao)}
                className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
              >
                <option value="APTO">Apto</option>
                <option value="APTO_COM_ADAPTACAO">Apto com Adaptação</option>
                <option value="INAPTO_TEMPORARIO">Inapto Temporário</option>
              </select>
              <input
                type="text"
                value={workHorario}
                onChange={(e) => setWorkHorario(e.target.value)}
                placeholder="Horário *"
                className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
                required
              />
              <input
                type="number"
                min={0}
                value={workPeculio}
                onChange={(e) => setWorkPeculio(Number(e.target.value))}
                placeholder="Remuneração / Pecúlio (Kz)"
                className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
              />
              <input
                type="number"
                min={0}
                max={100}
                value={workAssiduidade}
                onChange={(e) => setWorkAssiduidade(Number(e.target.value))}
                placeholder="Assiduidade (%)"
                className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
              />
              <select
                value={workEstado}
                onChange={(e) => setWorkEstado(e.target.value as typeof workEstado)}
                className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
              >
                <option value="ATIVO">Ativo</option>
                <option value="CONCLUIDO">Concluído</option>
                <option value="SUSPENSO">Suspenso</option>
              </select>
              <input
                type="date"
                value={workProxAval}
                onChange={(e) => setWorkProxAval(e.target.value)}
                title="Próxima Avaliação"
                className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
              />
              <input
                type="text"
                value={workAcidentes}
                onChange={(e) => setWorkAcidentes(e.target.value)}
                placeholder="Ocorrências / Acidentes laborais"
                className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
              />
            </div>

            {workTipoEntidade === 'PRIVADA' && (
              <div className="p-3 rounded-xl bg-amber-950/40 border border-amber-700/60 space-y-2 text-xs">
                <label className="flex items-center gap-2 text-amber-200 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={workConsentimento}
                    onChange={(e) => setWorkConsentimento(e.target.checked)}
                  />
                  <span>Consentimento Expresso do Recluso Confirmado (Art. 60.º n.º 4 Lei 8/08) *</span>
                </label>
                <input
                  type="text"
                  value={workConsentRef}
                  onChange={(e) => setWorkConsentRef(e.target.value)}
                  placeholder="Ref. Termo de Consentimento"
                  className="w-full bg-[#0b192c] border border-amber-700/60 rounded-lg px-2.5 py-1.5 text-white font-mono"
                />
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowWorkModal(false)}
                className="bg-slate-800 hover:bg-slate-700 text-slate-300 px-3 py-1.5 rounded-xl text-xs cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busy || !workInmate || !workValidationPreview.valid}
                className="bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-bold px-4 py-1.5 rounded-xl text-xs cursor-pointer"
              >
                Gravar Trabalho
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: PARECER TÉCNICO (INFORMATIVO / NÃO VINCULATIVO) */}
      {showOpinionModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitOpinion}
            className="bg-[#0b192c] border border-blue-800 rounded-2xl w-full max-w-xl p-5 space-y-3 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-blue-900/60 pb-2.5">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <FileSignature className="w-4 h-4 text-teal-400" />
                  Emitir Parecer Técnico de Reabilitação
                </h3>
                <div className="text-[10px] text-slate-400">
                  Registo informativo/histórico na FUR (não altera regime nem concede licença).
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowOpinionModal(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <InmateSmartFinder
              currentUser={currentUser}
              provinceId={provinceId}
              apiActive={apiActive}
              custodyScope="ACTIVE"
              restrictToOperableJurisdiction
              selectedItem={opSelectedIndex}
              onSelect={async (item) => {
                setOpSelectedIndex(item);
                setOpInmate(await resolveInmateByIndex(item));
              }}
              onClear={() => {
                setOpSelectedIndex(null);
                setOpInmate(null);
              }}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <select
                value={opFinalidade}
                onChange={(e) => setOpFinalidade(e.target.value as typeof opFinalidade)}
                className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
              >
                <option value="GERAL">Finalidade: Geral</option>
                <option value="REGIME">Finalidade: Regime</option>
                <option value="LICENCA_SAIDA">Finalidade: Licença de Saída</option>
                <option value="LIBERDADE_CONDICIONAL">Finalidade: Liberdade Condicional</option>
              </select>
              <select
                value={opEstado}
                onChange={(e) => setOpEstado(e.target.value as ParecerReabilitacaoEstado)}
                className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
              >
                <option value="FAVORAVEL">Favorável</option>
                <option value="NEUTRO">Neutro</option>
                <option value="DESFAVORAVEL">Desfavorável</option>
              </select>
              <input
                type="text"
                value={opEscolaridade}
                onChange={(e) => setOpEscolaridade(e.target.value)}
                placeholder="Escolaridade / Formação"
                className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
              />
              <input
                type="text"
                value={opTrabalho}
                onChange={(e) => setOpTrabalho(e.target.value)}
                placeholder="Trabalho / Oficina"
                className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
              />
              <input
                type="text"
                value={opParticipacao}
                onChange={(e) => setOpParticipacao(e.target.value)}
                placeholder="Participação"
                className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
              />
              <input
                type="text"
                value={opAssiduidade}
                onChange={(e) => setOpAssiduidade(e.target.value)}
                placeholder="Assiduidade"
                className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
              />
              <input
                type="text"
                value={opComportamento}
                onChange={(e) => setOpComportamento(e.target.value)}
                placeholder="Comportamento"
                className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
              />
              <input
                type="text"
                value={opAmbienteFam}
                onChange={(e) => setOpAmbienteFam(e.target.value)}
                placeholder="Ambiente Familiar"
                className="bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-white"
              />
            </div>

            <textarea
              value={opEvolucao}
              onChange={(e) => setOpEvolucao(e.target.value)}
              rows={2}
              placeholder="Evolução técnica observada *"
              className="w-full bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-xs text-white"
              required
            />
            <textarea
              value={opRecomendacoes}
              onChange={(e) => setOpRecomendacoes(e.target.value)}
              rows={2}
              placeholder="Recomendações técnicas *"
              className="w-full bg-[#10233f] border border-blue-800 rounded-xl px-3 py-2 text-xs text-white"
              required
            />

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowOpinionModal(false)}
                className="bg-slate-800 hover:bg-slate-700 text-slate-300 px-3 py-1.5 rounded-xl text-xs cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busy || !opInmate}
                className="bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-white font-bold px-4 py-1.5 rounded-xl text-xs cursor-pointer"
              >
                Emitir Parecer
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

function admOrRef(adm?: AdmissionRecord): string {
  return adm?.individualPlan?.planNumber || 'PIR/PIA OK';
}
