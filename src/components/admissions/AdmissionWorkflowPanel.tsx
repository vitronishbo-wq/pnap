import React, { useMemo, useRef, useState } from 'react';
import {
  AdmissionPendencyItem,
  AdmissionPropertyItem,
  AdmissionRecord,
  AdmissionSpecialMedicalCondition,
  AgeVerificationStatus,
  DefinitiveBlockCode,
  HealthRecord,
  IdDocumentType,
  Inmate,
  LegitimatingTitleStatus,
  PhysicalIntegrityStatus,
  PnapUser,
  ProvinceId,
  PsychicStateClassification,
  WarrantEndorsementStatus
} from '../../types/pnap';
import { pnapStore } from '../../services/pnapStore';
import { offlineSyncWorker } from '../../services/offlineSyncWorker';
import {
  ApiClientError,
  assignAdmissionTriageCellViaApi,
  collectAdmissionBiometricsPropertyViaApi,
  createAdmissionIndividualPlanViaApi,
  fetchAdmissionsViaApi,
  homologateAdmissionProcessViaApi,
  manageAdmissionCourtOficioViaApi,
  recordAdmissionMedicalExam72hViaApi,
  recordAdmissionPsychRehabViaApi,
  resolveAdmissionPendencyViaApi,
  signObservationConclusionActViaApi
} from '../../services/apiClient';
import {
  buildNonPiiOfflineSummaryLabel,
  validateOfflineMutationResponseContract
} from '../../utils/offlineSyncPolicy';
import {
  ADMISSION_MODALITY_LABELS,
  ADMISSION_STAGE_LABELS,
  CRIME_FAMILY_LABELS,
  DEFINITIVE_BLOCK_LABELS,
  PSYCHIC_STATE_LABELS,
  SPECIAL_MEDICAL_CONDITION_LABELS,
  calculateAgeYearsAtDate,
  canAssignOrUpdateTriageCell,
  canAttachInitialOpinion,
  canCollectBiometricsAndProperty,
  canCreateIndividualPlan,
  canHomologateIndividualProcess,
  canManageCourtRequestOficio,
  canPerformMedicalExam72h,
  canPrepareIndividualProcess,
  canRecordPsychologyInterview,
  canRecordRehabilitationIntake,
  canRegisterAdmissionAndWarrant,
  canRequestClinicalIsolation,
  canResolveAdmissionPendency,
  canSignObservationConclusionAct,
  evaluateDaysCountdown,
  evaluateSla72hStatus,
  getAdmissionStepIndex,
  redactAdmissionForViewer,
  resolveAdmissionStage,
  resolveDefinitiveBlockByCrimeFamily,
  resolvePhysicalIntegrityStatus
} from '../../utils/admissionWorkflow';
import {
  getCellEffectiveOccupancy,
  getCellFreeSpots,
  suggestCompatibleTriageCells
} from '../../utils/cellAllocation';
import { evaluateBlockCrimeCompatibility } from '../../domain/blockAllocation';
import {
  AlertTriangle,
  Brain,
  Building2,
  ClipboardCheck,
  Eye,
  FileCheck2,
  FileText,
  Fingerprint,
  GraduationCap,
  Lock,
  Plus,
  Printer,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Stethoscope
} from 'lucide-react';

interface AdmissionWorkflowPanelProps {
  currentUser: PnapUser;
  operationalProvinceId: ProvinceId;
  apiActive: boolean;
  admissions: AdmissionRecord[];
  allInmates: Inmate[];
  busy: boolean;
  setBusy: (b: boolean) => void;
  setFeedback: (fb: { type: 'ok' | 'err'; text: string } | null) => void;
  onOpenNewAdmission: () => void;
  onOpenDossier?: (inmateId: string) => void;
}

type AdmissionFilter =
  | 'EM_CURSO'
  | 'ENTRADA_REGISTADA'
  | 'AGUARDA_72H'
  | 'PRONTO_HOMOLOGACAO'
  | 'HOMOLOGADO'
  | 'DEVOLVIDO_PROCEDENCIA'
  | 'ALL';

type ActiveCardAction = {
  admissionId: string;
  pendencyId?: string;
  mode:
    | 'BIOMETRICS_PROPERTY'
    | 'TRIAGE_CELL'
    | 'REQUEST_ISOLATION'
    | 'PSYCHOLOGY'
    | 'REHABILITATION'
    | 'MEDICAL_EXAM'
    | 'ATTACH_OPINION'
    | 'COURT_OFICIO'
    | 'OBSERVATION_ACT'
    | 'INDIVIDUAL_PLAN'
    | 'HOMOLOGATE'
    | 'PENDENCY_RESOLVE'
    | 'PRINT_DOCS';
} | null;

export const AdmissionWorkflowPanel: React.FC<AdmissionWorkflowPanelProps> = ({
  currentUser,
  operationalProvinceId,
  apiActive,
  admissions,
  allInmates,
  busy,
  setBusy,
  setFeedback,
  onOpenNewAdmission,
  onOpenDossier
}) => {
  const [filter, setFilter] = useState<AdmissionFilter>('EM_CURSO');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [activeAction, setActiveAction] = useState<ActiveCardAction>(null);

  // Etapa 2 / Bloco B: Ordem Interna (Espólio, Mod. 12/17, Uniforme, Corte, Cartilha)
  const [clothingItems, setClothingItems] = useState('');
  const [personalObjects, setPersonalObjects] = useState('');
  const [mobilePhones, setMobilePhones] = useState('');
  const [cashAoa, setCashAoa] = useState('0');
  const [propertyItems, setPropertyItems] = useState<AdmissionPropertyItem[]>([]);
  const [newPropDesc, setNewPropDesc] = useState('');
  const [newPropQty, setNewPropQty] = useState('1');
  const [newPropCond, setNewPropCond] = useState('Bom estado');
  const [newPropDest, setNewPropDest] = useState<'ARRECADO' | 'ENTREGA_FAMILIA'>('ARRECADO');
  const [uniformDelivered, setUniformDelivered] = useState(true);
  const [uniformSetsCount, setUniformSetsCount] = useState('2');
  const [beddingDelivered, setBeddingDelivered] = useState(true);
  const [hygieneKitDelivered, setHygieneKitDelivered] = useState(true);
  const [stateGoodsSigned, setStateGoodsSigned] = useState(true);
  const [haircutCompleted, setHaircutCompleted] = useState(true);
  const [postHaircutPhotoCaptured, setPostHaircutPhotoCaptured] = useState(true);
  const [rightsBookletDelivered, setRightsBookletDelivered] = useState(true);
  const [isIlliterateOrNonPortuguese, setIsIlliterateOrNonPortuguese] = useState(false);
  const [oralTranslationReadConfirmed, setOralTranslationReadConfirmed] = useState(false);
  const [signedByInmate, setSignedByInmate] = useState(true);
  const [leftProfileCaptured, setLeftProfileCaptured] = useState(true);
  const [rightProfileCaptured, setRightProfileCaptured] = useState(true);
  const [fingerprintCaptured, setFingerprintCaptured] = useState(true);
  const [distinguishingMarks, setDistinguishingMarks] = useState('');

  // Etapa 3: Cela de Triagem / Isolamento Clínico
  const [triageAllocType, setTriageAllocType] = useState<'DEFINITIVA' | 'PROVISORIA'>('DEFINITIVA');
  const [triagePavilionId, setTriagePavilionId] = useState('');
  const [triageBlockId, setTriageBlockId] = useState('');
  const [triageCellId, setTriageCellId] = useState('');
  const [triageProvLocation, setTriageProvLocation] = useState('');
  const [triageProvReason, setTriageProvReason] = useState('');
  const [directorOverrideReason, setDirectorOverrideReason] = useState('');
  const [isolationReason, setIsolationReason] = useState('');

  // Bloco C & D: Psicologia & Reabilitação
  const [psychicState, setPsychicState] = useState<PsychicStateClassification>('ORIENTADO');
  const [psychSelfHarmRisk, setPsychSelfHarmRisk] = useState(false);
  const [psychWithdrawalSigns, setPsychWithdrawalSigns] = useState(false);
  const [psychoticEpisodeSigns, setPsychoticEpisodeSigns] = useState(false);
  const [psychObservations, setPsychObservations] = useState('');
  const [referredToRehab, setReferredToRehab] = useState(true);

  const [familyEnvironment, setFamilyEnvironment] = useState('');
  const [effectiveEducation, setEffectiveEducation] = useState('');
  const [workAptitude, setWorkAptitude] = useState('');
  const [socioEconomicStatus, setSocioEconomicStatus] = useState('');
  const [internalConflicts, setInternalConflicts] = useState('');
  const [obs30DaysConfirmed, setObs30DaysConfirmed] = useState(true);
  const [recommendedDefBlock, setRecommendedDefBlock] =
    useState<DefinitiveBlockCode>('BLOCO_B_PROPRIEDADE');
  const [isPrimaryOffender, setIsPrimaryOffender] = useState(true);
  const [isPregnant8thMonth, setIsPregnant8thMonth] = useState(false);
  const [hasChildUnder3Years, setHasChildUnder3Years] = useState(false);

  // Etapa 4 / Bloco E1: Exame Médico-Sanitário / Criminológico (72h NEP)
  const [bloodType, setBloodType] = useState('');
  const [bloodPressure, setBloodPressure] = useState('');
  const [vitalSigns, setVitalSigns] = useState('');
  const [personalFamilyHistory, setPersonalFamilyHistory] = useState('');
  const [infectiousScreeningResult, setInfectiousScreeningResult] = useState('');
  const [physicalMentalAnomalies, setPhysicalMentalAnomalies] = useState('');
  const [pharmacyMedicationDeposited, setPharmacyMedicationDeposited] = useState(false);
  const [clinicalDiagnosis, setClinicalDiagnosis] = useState('');
  const [chronicDiseasesText, setChronicDiseasesText] = useState('');
  const [prescribedMedText, setPrescribedMedText] = useState('');
  const [mentalHealthNotes, setMentalHealthNotes] = useState('');
  const [clinicalObservations, setClinicalObservations] = useState('');
  const [triageOutcome, setTriageOutcome] =
    useState<HealthRecord['triageOutcome']>('APTO_COMUM');
  const [specialCondition, setSpecialCondition] =
    useState<AdmissionSpecialMedicalCondition>('NENHUMA');
  const [infectiousRisk, setInfectiousRisk] = useState(false);
  const [suicideRisk, setSuicideRisk] = useState(false);
  const [mobilityRestricted, setMobilityRestricted] = useState(false);
  const [riskLevel, setRiskLevel] = useState<'BAIXO' | 'MEDIO' | 'ALTO' | 'MAXIMO'>('MEDIO');
  const [criminologicalNotes, setCriminologicalNotes] = useState('');
  const [initialOpinionInput, setInitialOpinionInput] = useState('');

  // Bloco E2, E3 & E4: Ofício Juiz (15–30d), Acta 30d & Plano Individual (Art. 21.º)
  const [oficioNumber, setOficioNumber] = useState('');
  const [courtConfirmNotes, setCourtConfirmNotes] = useState('');
  const [actSummaryNotes, setActSummaryNotes] = useState('');
  const [actSignedSpecialists, setActSignedSpecialists] = useState(true);
  const [actSignedInmate, setActSignedInmate] = useState(true);
  const [actSentProvincial, setActSentProvincial] = useState(true);
  const [actDispatchRef, setActDispatchRef] = useState('');
  const [planRegime, setPlanRegime] = useState<'FECHADO' | 'SEMI_ABERTO' | 'ABERTO'>('FECHADO');
  const [planWorkshop, setPlanWorkshop] = useState('');
  const [planSchooling, setPlanSchooling] = useState('');
  const [planTraining, setPlanTraining] = useState('');
  const [planLeisure, setPlanLeisure] = useState('');
  const [planInmateSigned, setPlanInmateSigned] = useState(true);

  // Etapa 5: Homologação (Diretor)
  const [initialRegime, setInitialRegime] = useState<'FECHADO' | 'SEMI_ABERTO' | 'ABERTO'>('FECHADO');
  const [homologNotes, setHomologNotes] = useState('');

  // Regularização de Pendências da Ficha de Primeira Entrada
  const [pendResolutionNote, setPendResolutionNote] = useState('');
  const [pendDocType, setPendDocType] = useState<IdDocumentType>('BI');
  const [pendDocNumber, setPendDocNumber] = useState('');
  const [pendCrimeCategory, setPendCrimeCategory] = useState('');
  const [pendPenalArticle, setPendPenalArticle] = useState('');
  const [pendMandateNumber, setPendMandateNumber] = useState('');
  const [pendCourtName, setPendCourtName] = useState('');
  const [pendMandateIssueDate, setPendMandateIssueDate] = useState('');
  const [pendTitleStatus, setPendTitleStatus] = useState<LegitimatingTitleStatus>('VALIDO');
  const [pendIntegrityStatus, setPendIntegrityStatus] =
    useState<PhysicalIntegrityStatus>('SEM_FERIMENTOS_VISIVEIS');
  const [pendIntegrityNotes, setPendIntegrityNotes] = useState('');
  const [pendEndorsementStatus, setPendEndorsementStatus] =
    useState<WarrantEndorsementStatus>('AVERBADO');
  const [pendDateOfBirth, setPendDateOfBirth] = useState('');
  const [pendDeclaredAge, setPendDeclaredAge] = useState('');
  const [pendAgeVerifStatus, setPendAgeVerifStatus] =
    useState<AgeVerificationStatus>('CONFIRMADA');
  const [pendFatherName, setPendFatherName] = useState('');
  const [pendMotherName, setPendMotherName] = useState('');
  const [pendNeighborhood, setPendNeighborhood] = useState('');
  const [pendResidenceAddress, setPendResidenceAddress] = useState('');
  const [pendEmergencyName, setPendEmergencyName] = useState('');
  const [pendEmergencyPhone, setPendEmergencyPhone] = useState('');
  const pendencyOpIdRef = useRef<{ key: string; operationId: string } | null>(null);

  const getStablePendencyOpId = (admissionId: string, pendencyId: string) => {
    const key = `${admissionId}:${pendencyId}`;
    if (!pendencyOpIdRef.current || pendencyOpIdRef.current.key !== key) {
      pendencyOpIdRef.current = {
        key,
        operationId: `op-pend-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
      };
    }
    return pendencyOpIdRef.current.operationId;
  };

  const role = currentUser.assignments.role;
  const registerPerm = useMemo(
    () => canRegisterAdmissionAndWarrant(currentUser, operationalProvinceId),
    [currentUser, operationalProvinceId]
  );

  const visibleAdmissions = useMemo(() => {
    const scoped = admissions.filter((a) => {
      if (role === 'CENTRAL_ADMIN') return true;
      if (role === 'AUDITOR_INSPECTOR' && currentUser.assignments.assignedProvinceId === 'all') {
        return true;
      }
      if (a.provinceId !== currentUser.assignments.assignedProvinceId) return false;
      if (
        currentUser.assignments.assignedEstablishmentId &&
        role !== 'PROVINCIAL_COMMAND' &&
        role !== 'AUDITOR_INSPECTOR'
      ) {
        return a.establishmentId === currentUser.assignments.assignedEstablishmentId;
      }
      return true;
    });
    return scoped.map((adm) => redactAdmissionForViewer(adm, role));
  }, [admissions, role, currentUser.assignments]);

  const counts = useMemo(() => {
    const emCurso = visibleAdmissions.filter((a) => {
      const st = resolveAdmissionStage(a);
      return st !== 'HOMOLOGADO' && st !== 'DEVOLVIDO_PROCEDENCIA';
    }).length;
    const entrada = visibleAdmissions.filter(
      (a) =>
        resolveAdmissionStage(a) === 'ENTRADA_REGISTADA' ||
        resolveAdmissionStage(a) === 'BIOMETRIA_ESPOLIO_OK'
    ).length;
    const aguarda72h = visibleAdmissions.filter(
      (a) =>
        resolveAdmissionStage(a) !== 'DEVOLVIDO_PROCEDENCIA' &&
        (resolveAdmissionStage(a) === 'CELA_TRIAGEM_ATRIBUIDA' ||
          a.medicalTriage72h?.status === 'PENDENTE')
    ).length;
    const prontoHomolog = visibleAdmissions.filter(
      (a) => resolveAdmissionStage(a) === 'EXAME_MEDICO_CONCLUIDO'
    ).length;
    const homologado = visibleAdmissions.filter(
      (a) => resolveAdmissionStage(a) === 'HOMOLOGADO'
    ).length;
    const devolvido = visibleAdmissions.filter(
      (a) => resolveAdmissionStage(a) === 'DEVOLVIDO_PROCEDENCIA'
    ).length;
    return {
      EM_CURSO: emCurso,
      ENTRADA_REGISTADA: entrada,
      AGUARDA_72H: aguarda72h,
      PRONTO_HOMOLOGACAO: prontoHomolog,
      HOMOLOGADO: homologado,
      DEVOLVIDO_PROCEDENCIA: devolvido,
      ALL: visibleAdmissions.length
    };
  }, [visibleAdmissions]);

  const filteredAdmissions = useMemo(() => {
    switch (filter) {
      case 'EM_CURSO':
        return visibleAdmissions.filter((a) => {
          const st = resolveAdmissionStage(a);
          return st !== 'HOMOLOGADO' && st !== 'DEVOLVIDO_PROCEDENCIA';
        });
      case 'ENTRADA_REGISTADA':
        return visibleAdmissions.filter((a) => {
          const st = resolveAdmissionStage(a);
          return st === 'ENTRADA_REGISTADA' || st === 'BIOMETRIA_ESPOLIO_OK';
        });
      case 'AGUARDA_72H':
        return visibleAdmissions.filter(
          (a) =>
            resolveAdmissionStage(a) !== 'DEVOLVIDO_PROCEDENCIA' &&
            (resolveAdmissionStage(a) === 'CELA_TRIAGEM_ATRIBUIDA' ||
              a.medicalTriage72h?.status === 'PENDENTE')
        );
      case 'PRONTO_HOMOLOGACAO':
        return visibleAdmissions.filter(
          (a) => resolveAdmissionStage(a) === 'EXAME_MEDICO_CONCLUIDO'
        );
      case 'HOMOLOGADO':
        return visibleAdmissions.filter((a) => resolveAdmissionStage(a) === 'HOMOLOGADO');
      case 'DEVOLVIDO_PROCEDENCIA':
        return visibleAdmissions.filter((a) => resolveAdmissionStage(a) === 'DEVOLVIDO_PROCEDENCIA');
      default:
        return visibleAdmissions;
    }
  }, [visibleAdmissions, filter]);

  const syncAfterAdmissionAction = async (updated?: AdmissionRecord, updatedInmate?: Inmate) => {
    if (updatedInmate) {
      pnapStore.upsertLiveInmate(updatedInmate);
    }
    if (apiActive) {
      try {
        const res = await fetchAdmissionsViaApi();
        pnapStore.syncLiveAdmissions(res.admissions);
      } catch {
        if (updated) pnapStore.upsertLiveAdmission(updated);
      }
    } else if (updated) {
      pnapStore.upsertLiveAdmission(updated);
    }
  };

  // ETAPA 2 / BLOCO B: Ordem Interna (Espólio, Mod. 12/17, Uniforme, Corte, Cartilha)
  const handleSaveBiometricsProperty = async (adm: AdmissionRecord, inmate?: Inmate) => {
    if (isIlliterateOrNonPortuguese && !oralTranslationReadConfirmed) {
      setFeedback({
        type: 'err',
        text: 'Art. 16.º NEP: confirme a leitura/tradução oral da Cartilha de Direitos e Deveres.'
      });
      return;
    }
    const isFemale = (inmate?.profile.gender || adm.inmateGender) === 'F';
    const isDetained =
      (adm.legalStatusAtEntry || inmate?.legal.legalStatus || 'PREVENTIVO') === 'PREVENTIVO' ||
      adm.legalStatusAtEntry === 'RECORRENTE';
    const payload = {
      clothingItems: clothingItems.trim() || 'Vestuário civil de ingresso',
      personalObjects: personalObjects.trim() || 'Nenhum',
      mobilePhones: mobilePhones.trim() || 'Nenhum',
      cashAoa: Math.max(0, Number(cashAoa) || 0),
      ...(propertyItems.length > 0 ? { propertyItems } : {}),
      stateIssuance: {
        uniformDelivered,
        uniformColor: isDetained ? 'Castanho' : 'Regulamentar',
        uniformSetsCount: Math.max(1, Number(uniformSetsCount) || 2),
        beddingDelivered,
        hygieneKitDelivered,
        stateGoodsSignedByInmate: stateGoodsSigned
      },
      haircutCompleted: isFemale ? false : haircutCompleted,
      postHaircutPhotoCaptured: isFemale ? false : postHaircutPhotoCaptured,
      rightsBookletDelivered,
      isIlliterateOrNonPortuguese,
      oralTranslationReadConfirmed,
      signedByInmate,
      biometricsCaptured: leftProfileCaptured || rightProfileCaptured || fingerprintCaptured,
      leftProfileCaptured,
      rightProfileCaptured,
      fingerprintCaptured,
      distinguishingMarks: distinguishingMarks.trim() || undefined
    };

    if (!apiActive) {
      const res = pnapStore.collectAdmissionBiometricsPropertyOffline(
        currentUser,
        adm.admissionId,
        payload
      );
      setFeedback({ type: res.success ? 'ok' : 'err', text: res.message });
      if (res.success) setActiveAction(null);
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      const res = await collectAdmissionBiometricsPropertyViaApi(adm.admissionId, payload);
      await syncAfterAdmissionAction(res.admission, res.inmate);
      setFeedback({
        type: 'ok',
        text: `Guia ${res.admission.intakeProperty?.receiptNumber} · ${res.admission.intakeProperty?.modelo12_17Number || res.admission.intakeProperty?.internalIdCardNumber} emitidos.`
      });
      setActiveAction(null);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao registar Ordem Interna e espólio.'
      });
    } finally {
      setBusy(false);
    }
  };

  // ETAPA 3A: Atribuir / Alterar Cela de Triagem
  const handleAssignTriageCell = async (adm: AdmissionRecord) => {
    if (triageAllocType === 'PROVISORIA' && !triageProvLocation.trim()) {
      setFeedback({ type: 'err', text: 'Indique a localização provisória.' });
      return;
    }
    const payload = {
      mode: 'ASSIGN_CELL' as const,
      allocationType: triageAllocType,
      ...(triageAllocType === 'DEFINITIVA'
        ? {
            pavilionId: triagePavilionId || undefined,
            blockId: triageBlockId || undefined,
            cellId: triageCellId || undefined
          }
        : {
            provisionalLocationLabel: triageProvLocation.trim(),
            provisionalReason: triageProvReason.trim() || 'Triagem de ingresso'
          }),
      ...(directorOverrideReason.trim()
        ? { directorOverrideReason: directorOverrideReason.trim() }
        : {})
    };

    if (!apiActive) {
      const res = pnapStore.assignAdmissionTriageCellOrIsolationOffline(
        currentUser,
        adm.admissionId,
        payload
      );
      setFeedback({ type: res.success ? 'ok' : 'err', text: res.message });
      if (res.success) setActiveAction(null);
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      const res = await assignAdmissionTriageCellViaApi(adm.admissionId, payload);
      await syncAfterAdmissionAction(res.admission, res.inmate);
      setFeedback({
        type: 'ok',
        text: `Cela de triagem: ${res.admission.triageAllocation?.physicalLocationLabel || 'Atualizada'}.`
      });
      setActiveAction(null);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao atribuir cela de triagem.'
      });
    } finally {
      setBusy(false);
    }
  };

  // ETAPA 3B: Solicitar Isolamento Clínico (Posto Médico / Psicossocial)
  const handleRequestIsolation = async (adm: AdmissionRecord) => {
    if (!isolationReason.trim()) {
      setFeedback({ type: 'err', text: 'Indique o motivo clínico do isolamento.' });
      return;
    }
    const payload = {
      mode: 'REQUEST_ISOLATION' as const,
      isolationReason: isolationReason.trim()
    };

    if (!apiActive) {
      const res = pnapStore.assignAdmissionTriageCellOrIsolationOffline(
        currentUser,
        adm.admissionId,
        payload
      );
      setFeedback({ type: res.success ? 'ok' : 'err', text: res.message });
      if (res.success) {
        setActiveAction(null);
        setIsolationReason('');
      }
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      const res = await assignAdmissionTriageCellViaApi(adm.admissionId, payload);
      await syncAfterAdmissionAction(res.admission, res.inmate);
      setFeedback({ type: 'ok', text: 'Pedido de isolamento clínico registado.' });
      setActiveAction(null);
      setIsolationReason('');
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao solicitar isolamento clínico.'
      });
    } finally {
      setBusy(false);
    }
  };

  // BLOCO C: Entrevista Primária Psicológica
  const handleSubmitPsychology = async (adm: AdmissionRecord) => {
    const payload = {
      mode: 'PSYCHOLOGY' as const,
      psychicState,
      selfHarmRisk: psychSelfHarmRisk,
      withdrawalSigns: psychWithdrawalSigns,
      psychoticEpisodeSigns,
      observations: psychObservations.trim() || 'Entrevista psicológica primária concluída.',
      referredToRehabilitation: referredToRehab
    };

    if (!apiActive) {
      const res = pnapStore.recordAdmissionPsychRehabOffline(currentUser, adm.admissionId, payload);
      setFeedback({ type: res.success ? 'ok' : 'err', text: res.message });
      if (res.success) setActiveAction(null);
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      const res = await recordAdmissionPsychRehabViaApi(adm.admissionId, payload);
      await syncAfterAdmissionAction(res.admission, res.inmate);
      setFeedback({ type: 'ok', text: `Entrevista psicológica (${psychicState}) registada.` });
      setActiveAction(null);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao gravar entrevista psicológica.'
      });
    } finally {
      setBusy(false);
    }
  };

  // BLOCO D: Entrevista Primária Reabilitativa & Compartimentação 30 dias
  const handleSubmitRehabilitation = async (adm: AdmissionRecord) => {
    const seps = [
      isPrimaryOffender ? 'Primário (separado de reincidentes)' : 'Reincidente (separado de primários)',
      ...(isPregnant8thMonth ? ['Gestante >= 8.º mês'] : []),
      ...(hasChildUnder3Years ? ['Mãe c/ filho <= 3 anos'] : []),
      ...(adm.isForeigner ? ['Estrangeiro'] : [])
    ];
    const payload = {
      mode: 'REHABILITATION' as const,
      familyEnvironment: familyEnvironment.trim() || 'Em levantamento social',
      effectiveEducation: effectiveEducation.trim() || 'Declarado à entrada',
      workAptitude: workAptitude.trim() || 'A definir na observação',
      socioEconomicStatus: socioEconomicStatus.trim() || 'Declarado à entrada',
      internalConflictsOrCoDefendants: internalConflicts.trim() || undefined,
      observationPavilion30DaysConfirmed: obs30DaysConfirmed,
      recommendedDefinitiveBlock: recommendedDefBlock,
      isPrimaryOffender,
      isPregnant8thMonth,
      hasChildUnder3Years,
      mandatorySeparationsApplied: seps
    };

    if (!apiActive) {
      const res = pnapStore.recordAdmissionPsychRehabOffline(currentUser, adm.admissionId, payload);
      setFeedback({ type: res.success ? 'ok' : 'err', text: res.message });
      if (res.success) setActiveAction(null);
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      const res = await recordAdmissionPsychRehabViaApi(adm.admissionId, payload);
      await syncAfterAdmissionAction(res.admission, res.inmate);
      setFeedback({
        type: 'ok',
        text: `Reabilitação gravada (${DEFINITIVE_BLOCK_LABELS[recommendedDefBlock]}).`
      });
      setActiveAction(null);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao gravar entrevista reabilitativa.'
      });
    } finally {
      setBusy(false);
    }
  };

  // ETAPA 4 / BLOCO E1: Exame Médico / Criminológico 72h
  const handleSubmitMedicalExam = async (adm: AdmissionRecord) => {
    const isClinician = role === 'HEALTH_SPECIALIST';
    const payload = isClinician
      ? {
          bloodType: bloodType.trim() || undefined,
          bloodPressure: bloodPressure.trim() || undefined,
          vitalSigns: vitalSigns.trim() || undefined,
          personalFamilyHistory: personalFamilyHistory.trim() || undefined,
          infectiousScreeningResult: infectiousScreeningResult.trim() || undefined,
          physicalMentalAnomalies: physicalMentalAnomalies.trim() || undefined,
          pharmacyMedicationDeposited,
          clinicalDiagnosis: clinicalDiagnosis.trim() || 'Exame clínico de ingresso (72h NEP)',
          chronicDiseases: chronicDiseasesText
            .split(/[,;]/)
            .map((s) => s.trim())
            .filter(Boolean),
          prescribedMedication: prescribedMedText
            .split(/[,;]/)
            .map((s) => s.trim())
            .filter(Boolean),
          mentalHealthNotes: mentalHealthNotes.trim() || undefined,
          clinicalObservations: clinicalObservations.trim() || undefined,
          triageOutcome,
          specialCondition,
          infectiousRisk,
          suicideRisk,
          mobilityRestricted,
          initialOpinionSummary: initialOpinionInput.trim() || undefined
        }
      : {
          riskLevel,
          criminologicalNotes: criminologicalNotes.trim() || undefined,
          initialOpinionSummary: initialOpinionInput.trim() || undefined
        };

    if (!apiActive) {
      const res = pnapStore.recordAdmissionMedicalExam72hOffline(
        currentUser,
        adm.admissionId,
        payload
      );
      setFeedback({ type: res.success ? 'ok' : 'err', text: res.message });
      if (res.success) setActiveAction(null);
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      const res = await recordAdmissionMedicalExam72hViaApi(adm.admissionId, payload);
      await syncAfterAdmissionAction(res.admission, res.inmate);
      setFeedback({
        type: 'ok',
        text: isClinician
          ? 'Exame médico 72h gravado em prontuário isolado.'
          : 'Exame criminológico/social registado.'
      });
      setActiveAction(null);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao registar exame 72h.'
      });
    } finally {
      setBusy(false);
    }
  };

  // BLOCO E2: Ofício ao Juiz da Causa / MP (15 a 30 dias)
  const handleManageCourtOficio = async (
    adm: AdmissionRecord,
    action: 'SEND_OFICIO' | 'REITERATE_15D' | 'RECORD_RESPONSE'
  ) => {
    const payload = {
      action,
      oficioNumber: oficioNumber.trim() || undefined,
      courtConfirmationNotes: courtConfirmNotes.trim() || undefined
    };

    if (!apiActive) {
      const res = pnapStore.manageAdmissionCourtOficioOffline(currentUser, adm.admissionId, payload);
      setFeedback({ type: res.success ? 'ok' : 'err', text: res.message });
      if (res.success) setActiveAction(null);
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      const res = await manageAdmissionCourtOficioViaApi(adm.admissionId, payload);
      await syncAfterAdmissionAction(res.admission, res.inmate);
      setFeedback({
        type: 'ok',
        text: `Ofício ${res.admission.courtRequestTask?.oficioNumber || ''} atualizado (${res.admission.courtRequestTask?.status}).`
      });
      setActiveAction(null);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao gerir Ofício ao Juiz.'
      });
    } finally {
      setBusy(false);
    }
  };

  // BLOCO E3: Acta de Conclusão de Observação (30 dias — Diretor)
  const handleSignObservationAct = async (adm: AdmissionRecord) => {
    const payload = {
      summaryNotes:
        actSummaryNotes.trim() || 'Entrevista presencial de conclusão de observação (30 dias).',
      signedBySpecialists: actSignedSpecialists,
      signedByInmate: actSignedInmate,
      sentToProvincialDirectorate: actSentProvincial,
      provincialDispatchRef: actDispatchRef.trim() || undefined
    };

    if (!apiActive) {
      const res = pnapStore.signObservationConclusionActOffline(currentUser, adm.admissionId, payload);
      setFeedback({ type: res.success ? 'ok' : 'err', text: res.message });
      if (res.success) setActiveAction(null);
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      const res = await signObservationConclusionActViaApi(adm.admissionId, payload);
      await syncAfterAdmissionAction(res.admission, res.inmate);
      setFeedback({
        type: 'ok',
        text: `Acta 30d (${res.admission.observationConclusionAct?.actNumber}) concluída.`
      });
      setActiveAction(null);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao assinar Acta de Observação.'
      });
    } finally {
      setBusy(false);
    }
  };

  // BLOCO E4: Plano Individual de Reabilitação / Acompanhamento (pós-30d — Art. 21.º)
  const handleCreateIndividualPlan = async (adm: AdmissionRecord) => {
    const payload = {
      recommendedRegime: planRegime,
      workshopOrWork: planWorkshop.trim() || 'Oficina / Laborterapia',
      schoolingGradeOrCourse: planSchooling.trim() || 'Alfabetização / Escolaridade',
      trainingActivities: planTraining.trim() || 'Formação profissional e cívica',
      leisureOccupation: planLeisure.trim() || 'Desporto e leitura',
      inmateSignedOrFingerprint: planInmateSigned
    };

    if (!apiActive) {
      const res = pnapStore.createAdmissionIndividualPlanOffline(currentUser, adm.admissionId, payload);
      setFeedback({ type: res.success ? 'ok' : 'err', text: res.message });
      if (res.success) setActiveAction(null);
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      const res = await createAdmissionIndividualPlanViaApi(adm.admissionId, payload);
      await syncAfterAdmissionAction(res.admission, res.inmate);
      setFeedback({
        type: 'ok',
        text: `Plano Individual ${res.admission.individualPlan?.planNumber} emitido.`
      });
      setActiveAction(null);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao criar Plano Individual.'
      });
    } finally {
      setBusy(false);
    }
  };

  // ETAPA 5A/5B/5C: Preparar Processo, Anexar Parecer ou Homologar (Diretor)
  const handleStage5Action = async (
    adm: AdmissionRecord,
    action: 'PREPARE_PROCESS' | 'ATTACH_OPINION' | 'HOMOLOGATE'
  ) => {
    if (action === 'ATTACH_OPINION' && !initialOpinionInput.trim()) {
      setFeedback({ type: 'err', text: 'Preencha o parecer inicial não-diagnóstico.' });
      return;
    }

    const payload =
      action === 'PREPARE_PROCESS'
        ? { action }
        : action === 'ATTACH_OPINION'
        ? { action, initialOpinionSummary: initialOpinionInput.trim() }
        : { action, initialRegime, notes: homologNotes.trim() || undefined };

    if (!apiActive) {
      const res = pnapStore.homologateAdmissionProcessOffline(currentUser, adm.admissionId, payload);
      setFeedback({ type: res.success ? 'ok' : 'err', text: res.message });
      if (res.success) setActiveAction(null);
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      const res = await homologateAdmissionProcessViaApi(adm.admissionId, payload);
      await syncAfterAdmissionAction(res.admission, res.inmate);
      setFeedback({
        type: 'ok',
        text:
          action === 'HOMOLOGATE'
            ? `Processo homologado (${res.admission.homologation?.initialRegime}) · ${res.admission.homologation?.digitalSignatureHash}.`
            : action === 'ATTACH_OPINION'
            ? 'Parecer inicial anexado ao Processo Individual.'
            : 'Processo individual preparado.'
      });
      setActiveAction(null);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro na etapa de homologação.'
      });
    } finally {
      setBusy(false);
    }
  };

  // REGULARIZAÇÃO DE PENDÊNCIAS DA FICHA DE PRIMEIRA ENTRADA
  const handleResolvePendency = async (adm: AdmissionRecord, pend: AdmissionPendencyItem) => {
    if (pend.category === 'IDENTIFICACAO' && !pendDocNumber.trim()) {
      setFeedback({ type: 'err', text: 'Informe o número do documento oficial para regularizar a identificação.' });
      return;
    }
    if (
      pend.category === 'DOCUMENTACAO_PENAL' &&
      (!pendCrimeCategory.trim() || !pendPenalArticle.trim())
    ) {
      setFeedback({ type: 'err', text: 'Informe a categoria criminal e o artigo do CPA.' });
      return;
    }
    if (
      pend.category === 'ADMINISTRATIVO_FILIACAO' &&
      !pendFatherName.trim() &&
      !pendMotherName.trim()
    ) {
      setFeedback({ type: 'err', text: 'Informe pelo menos o nome do pai ou da mãe para regularizar a filiação.' });
      return;
    }
    if (
      pend.category === 'ADMINISTRATIVO_MORADA' &&
      !pendNeighborhood.trim() &&
      !pendResidenceAddress.trim()
    ) {
      setFeedback({ type: 'err', text: 'Informe o bairro ou a morada completa para regularizar a residência.' });
      return;
    }
    if (
      pend.category === 'ADMINISTRATIVO_CONTACTO' &&
      (!pendEmergencyName.trim() || !pendEmergencyPhone.trim())
    ) {
      setFeedback({ type: 'err', text: 'Informe o nome e o telefone do contacto familiar.' });
      return;
    }

    const linkedInmate = allInmates.find((i) => i.inmateId === adm.inmateId);
    const basePayload: Parameters<typeof resolveAdmissionPendencyViaApi>[2] = {
      operationId: getStablePendencyOpId(adm.admissionId, pend.pendencyId),
      ...(linkedInmate?.version !== undefined ? { expectedVersion: linkedInmate.version } : {}),
      resolutionNote: pendResolutionNote.trim() || undefined
    };

    if (pend.category === 'IDENTIFICACAO') {
      basePayload.idDocumentType = pendDocType;
      basePayload.idDocumentNumber = pendDocNumber.trim();
      if (pendDocType === 'BI') {
        basePayload.biNumber = pendDocNumber.trim();
      }
    } else if (pend.category === 'DOCUMENTACAO_PENAL') {
      basePayload.crimeCategory = pendCrimeCategory.trim();
      basePayload.penalCodeArticle = pendPenalArticle.trim();
    } else if (pend.category === 'TITULO_LEGITIMADOR') {
      basePayload.titleValidationStatus = pendTitleStatus;
      if (pendMandateNumber.trim()) basePayload.mandateNumber = pendMandateNumber.trim();
      if (pendCourtName.trim()) basePayload.courtName = pendCourtName.trim();
      if (pendMandateIssueDate.trim()) basePayload.mandateIssueDate = pendMandateIssueDate.trim();
    } else if (pend.category === 'INTEGRIDADE_AVALIACAO') {
      basePayload.integrityStatus = pendIntegrityStatus;
      if (pendIntegrityNotes.trim()) basePayload.integrityNotes = pendIntegrityNotes.trim();
    } else if (pend.category === 'SIGILO_CLINICO') {
      basePayload.confidentialityAcknowledged = true;
    } else if (pend.category === 'AVERBAMENTO_MANDADO') {
      basePayload.warrantEndorsementStatus = pendEndorsementStatus;
    } else if (pend.category === 'IDADE_APURAMENTO') {
      if (pendDateOfBirth.trim()) basePayload.dateOfBirth = pendDateOfBirth.trim();
      if (pendDeclaredAge.trim()) basePayload.declaredAgeYears = Number(pendDeclaredAge);
      basePayload.ageVerificationStatus = pendAgeVerifStatus;
    } else if (pend.category === 'ADMINISTRATIVO_FILIACAO') {
      basePayload.fatherName = pendFatherName.trim();
      basePayload.motherName = pendMotherName.trim();
      basePayload.filiationStatus = 'PREENCHIDO';
    } else if (pend.category === 'ADMINISTRATIVO_MORADA') {
      basePayload.neighborhood = pendNeighborhood.trim();
      basePayload.residenceAddress = pendResidenceAddress.trim();
      basePayload.residenceStatus = 'PREENCHIDO';
    } else if (pend.category === 'ADMINISTRATIVO_CONTACTO') {
      basePayload.emergencyContactName = pendEmergencyName.trim();
      basePayload.emergencyContactPhone = pendEmergencyPhone.trim();
      basePayload.contactStatus = 'PREENCHIDO';
    }

    if (!apiActive) {
      const res = pnapStore.resolveAdmissionPendencyOffline(
        currentUser,
        adm.admissionId,
        pend.pendencyId,
        basePayload
      );
      setFeedback({ type: res.success ? 'ok' : 'err', text: res.message });
      if (res.success) {
        pendencyOpIdRef.current = null;
        setActiveAction(null);
      }
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      const res = await resolveAdmissionPendencyViaApi(adm.admissionId, pend.pendencyId, basePayload);
      if (basePayload.operationId) {
        const contract = validateOfflineMutationResponseContract(
          'RESOLVE_PENDENCY',
          basePayload.operationId,
          res,
          { admissionId: adm.admissionId, pendencyId: pend.pendencyId }
        );
        if (!contract.valid) {
          throw new ApiClientError(
            422,
            contract.code || 'INVALID_SERVER_CONFIRMATION',
            contract.message || 'Confirmação inválida do servidor para regularização de pendência.'
          );
        }
      }
      await syncAfterAdmissionAction(res.admission, res.inmate);
      if (basePayload.operationId) {
        pnapStore.markOfflineOperationSynced(basePayload.operationId, {
          admissionId: res.admission.admissionId,
          inmateId: res.inmate.inmateId
        });
      }
      pendencyOpIdRef.current = null;
      setFeedback({
        type: 'ok',
        text: `Pendência (${pend.category}) regularizada na FUR ${adm.matricula}.`
      });
      setActiveAction(null);
    } catch (err) {
      if (basePayload.operationId) {
        const outcome = pnapStore.recordApiMutationOutcomeFailure({
          uid: currentUser.uid,
          operationId: basePayload.operationId,
          operationType: 'RESOLVE_PENDENCY',
          targetId: pend.pendencyId,
          admissionId: adm.admissionId,
          inmateId: adm.inmateId,
          pendencyId: pend.pendencyId,
          summaryLabel: buildNonPiiOfflineSummaryLabel('RESOLVE_PENDENCY', {
            pendencyCategory: pend.category,
            admissionId: adm.admissionId,
            matricula: adm.matricula
          }),
          requestPayload: {
            kind: 'RESOLVE_PENDENCY',
            endpointContext: {
              admissionId: adm.admissionId,
              pendencyId: pend.pendencyId
            },
            body: basePayload as unknown as Record<string, unknown>
          },
          error: err
        });
        if (outcome.kind === 'TRANSIENT') {
          offlineSyncWorker.scheduleNextBackoffCheck(currentUser.uid);
          pendencyOpIdRef.current = null;
          setFeedback({
            type: 'ok',
            text: `Sem ligação estável ao servidor: regularização guardada na fila offline (${basePayload.operationId}) para envio automático.`
          });
          setActiveAction(null);
          return;
        }
        if (outcome.kind === 'AUTH_PAUSED') {
          setFeedback({
            type: 'err',
            text: `Sessão expirada: regularização preservada na fila offline (${basePayload.operationId}). Reautentique-se para enviar.`
          });
          return;
        }
        setFeedback({
          type: 'err',
          text: outcome.message
        });
      } else {
        setFeedback({
          type: 'err',
          text: err instanceof Error ? err.message : 'Erro ao regularizar pendência.'
        });
      }
    } finally {
      setBusy(false);
    }
  };

  const printDocAdm = useMemo(
    () =>
      activeAction?.mode === 'PRINT_DOCS'
        ? visibleAdmissions.find((a) => a.admissionId === activeAction.admissionId) || null
        : null,
    [activeAction, visibleAdmissions]
  );

  return (
    <div className="space-y-3">
      {/* Barra superior compacta + Filtros de pipeline */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-[#10233f] border border-blue-900/50 rounded-2xl px-3.5 py-2.5">
        <div className="text-[11px] text-slate-300 flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-bold text-blue-300 uppercase tracking-wide">
            Internamentos · Lei n.º 8/08
          </span>
          <span className="text-slate-500">·</span>
          <span>SLA Exame Médico 72h</span>
          <span className="text-slate-500">·</span>
          <span>Sigilo Clínico Estrito</span>
        </div>

        {registerPerm.allowed ? (
          <button
            type="button"
            onClick={onOpenNewAdmission}
            className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Novo Internamento</span>
          </button>
        ) : (
          <span className="text-[11px] text-slate-400 flex items-center gap-1 whitespace-nowrap shrink-0">
            <Eye className="w-3.5 h-3.5" />
            <span>{registerPerm.viewOnly ? 'Modo Visualização' : registerPerm.reason}</span>
          </span>
        )}
      </div>

      {/* Filtros segmentados */}
      <div className="flex gap-1.5 overflow-x-auto pb-0.5 text-[11px]">
        {(
          [
            { id: 'EM_CURSO', label: `Em Curso (${counts.EM_CURSO})` },
            { id: 'ENTRADA_REGISTADA', label: `Entrada / Ordem Int. (${counts.ENTRADA_REGISTADA})` },
            { id: 'AGUARDA_72H', label: `Exame 72h (${counts.AGUARDA_72H})` },
            { id: 'PRONTO_HOMOLOGACAO', label: `Homologar (${counts.PRONTO_HOMOLOGACAO})` },
            { id: 'HOMOLOGADO', label: `Homologados (${counts.HOMOLOGADO})` },
            { id: 'DEVOLVIDO_PROCEDENCIA', label: `Devolvidos (${counts.DEVOLVIDO_PROCEDENCIA})` },
            { id: 'ALL', label: `Todos (${counts.ALL})` }
          ] as Array<{ id: AdmissionFilter; label: string }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`px-2.5 py-1 rounded-xl font-semibold whitespace-nowrap shrink-0 tabular-nums cursor-pointer border transition-colors ${
              filter === tab.id
                ? 'bg-blue-600 text-white border-blue-400'
                : 'bg-[#10233f] text-slate-300 border-blue-900/50 hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Lista de Internamentos */}
      {filteredAdmissions.length === 0 ? (
        <div className="p-6 text-center text-slate-400 bg-[#10233f] rounded-2xl border border-blue-900/40 text-xs">
          Nenhum internamento nesta etapa.
        </div>
      ) : (
        <div className="space-y-3">
          {filteredAdmissions.map((adm) => {
            const stage = resolveAdmissionStage(adm);
            const stepIdx = getAdmissionStepIndex(adm);
            const isExpanded = Boolean(expandedIds[adm.admissionId]);
            const isEditing = activeAction?.admissionId === adm.admissionId;
            const isReturnedOrigin = stage === 'DEVOLVIDO_PROCEDENCIA';

            const inmate = allInmates.find((i) => i.inmateId === adm.inmateId);
            const estObj = pnapStore
              .getEstablishments(adm.provinceId)
              .find((e) => e.establishmentId === adm.establishmentId);

            const slaEval = evaluateSla72hStatus(
              adm.medicalTriage72h?.dueAt,
              adm.medicalTriage72h?.status,
              adm.medicalTriage72h?.immediateRequired
            );
            const courtEval = evaluateDaysCountdown(
              adm.courtRequestTask?.dueAt15Days,
              adm.courtRequestTask?.status === 'RESPONDIDO',
              adm.courtRequestTask?.oficioNumber ? `Respondido (${adm.courtRequestTask.oficioNumber})` : 'Respondido'
            );
            const actEval = evaluateDaysCountdown(
              adm.observationConclusionAct?.dueAt30Days,
              adm.observationConclusionAct?.status === 'CONCLUIDA',
              adm.observationConclusionAct?.actNumber || 'Concluída'
            );

            const bioPerm = canCollectBiometricsAndProperty(currentUser, adm);
            const cellPerm = canAssignOrUpdateTriageCell(currentUser, adm);
            const isoPerm = canRequestClinicalIsolation(currentUser, adm);
            const psychPerm = canRecordPsychologyInterview(currentUser, adm);
            const rehabPerm = canRecordRehabilitationIntake(currentUser, adm);
            const medPerm = canPerformMedicalExam72h(currentUser, adm);
            const courtPerm = canManageCourtRequestOficio(currentUser, adm);
            const actPerm = canSignObservationConclusionAct(currentUser, adm);
            const planPerm = canCreateIndividualPlan(currentUser, adm);
            const prepPerm = canPrepareIndividualProcess(currentUser, adm);
            const opPerm = canAttachInitialOpinion(currentUser, adm);
            const homPerm = canHomologateIndividualProcess(currentUser, adm);

            const triageSuggestions = suggestCompatibleTriageCells(estObj, {
              inmateId: adm.inmateId,
              gender: inmate?.profile.gender || adm.inmateGender || 'M',
              dateOfBirth: inmate?.profile.dateOfBirth || adm.inmateDateOfBirth,
              legalStatus: adm.legalStatusAtEntry || inmate?.legal.legalStatus,
              crimeFamily: adm.crimeFamily,
              riskLevel: inmate?.rehabilitation.riskLevel,
              isForeigner: adm.isForeigner ?? inmate?.profile.isForeigner,
              isPrimaryOffender: adm.rehabilitationIntake?.isPrimaryOffender,
              isPregnant8thMonth:
                adm.rehabilitationIntake?.isPregnant8thMonth ||
                adm.medicalTriage72h?.specialCondition === 'GESTANTE_8_MES',
              hasChildUnder3Years:
                adm.rehabilitationIntake?.hasChildUnder3Years ||
                adm.medicalTriage72h?.specialCondition === 'MAE_FILHO_ATE_3_ANOS'
            });

            const selectedPav = estObj?.pavilions?.find((p) => p.pavilionId === triagePavilionId);
            const selectedBlk = selectedPav?.blocks?.find((b) => b.blockId === triageBlockId);

            const canPrintDocs =
              role !== 'HEALTH_SPECIALIST' &&
              (Boolean(adm.intakeProperty) ||
                Boolean(adm.livroEntradaNumber) ||
                Boolean(adm.integrityCheck?.returnedToOrigin));

            const integrityDisplay = resolvePhysicalIntegrityStatus(adm.integrityCheck);
            const allPendencies = adm.pendingDocumentations || [];
            const openPendencies = allPendencies.filter((p) => p.status !== 'RESOLVIDA');
            const placementStatus =
              adm.physicalPlacementStatus || adm.triageAllocation?.physicalPlacementStatus;
            const hasBlockingHomologation =
              adm.titleValidationStatus === 'IRREGULAR_EM_REVISAO' ||
              openPendencies.some((p) => p.blockingHomologation);

            return (
              <div
                key={adm.admissionId}
                className="bg-[#10233f] p-3.5 sm:p-4 rounded-2xl border border-blue-900/50 space-y-2.5"
              >
                {/* Cabeçalho sintético sem pílulas decorativas */}
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <strong className="text-white text-xs sm:text-sm">{adm.fullName}</strong>
                      <span className="text-[11px] font-mono text-blue-300 tabular-nums">
                        {adm.matricula}
                      </span>
                      <span className="text-slate-600">·</span>
                      <span
                        className={`text-[11px] font-bold ${
                          stage === 'HOMOLOGADO'
                            ? 'text-emerald-300'
                            : isReturnedOrigin
                            ? 'text-rose-400'
                            : adm.medicalTriage72h?.status === 'RESTRICAO_CLINICA'
                            ? 'text-rose-300'
                            : 'text-amber-300'
                        }`}
                      >
                        {ADMISSION_STAGE_LABELS[stage]}
                      </span>
                    </div>

                    <div className="text-[11px] text-slate-300 font-mono tabular-nums flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      {adm.livroEntradaNumber && <span>Livro: {adm.livroEntradaNumber}</span>}
                      {adm.processoIndividualNumber && (
                        <>
                          <span className="text-slate-600">·</span>
                          <span>PI: {adm.processoIndividualNumber}</span>
                        </>
                      )}
                      {adm.boletimBiograficoNumber && (
                        <>
                          <span className="text-slate-600">·</span>
                          <span>BB: {adm.boletimBiograficoNumber}</span>
                        </>
                      )}
                      {adm.mandateNumber && (
                        <>
                          <span className="text-slate-600">·</span>
                          <span>Doc: {adm.mandateNumber}</span>
                        </>
                      )}
                    </div>

                    {!isReturnedOrigin && (
                      <div className="text-[10px] text-slate-300 font-mono tabular-nums flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span>
                          Saúde:{' '}
                          <strong
                            className={
                              slaEval.isOverdue
                                ? 'text-rose-400'
                                : adm.medicalTriage72h?.status === 'RESTRICAO_CLINICA'
                                ? 'text-amber-300'
                                : adm.medicalTriage72h?.status === 'CONCLUIDO'
                                ? 'text-emerald-300'
                                : 'text-sky-300'
                            }
                          >
                            {slaEval.label}
                          </strong>
                        </span>
                        <span className="text-slate-600">·</span>
                        <span>
                          Ofício Juiz:{' '}
                          <strong
                            className={
                              courtEval.isOverdue
                                ? 'text-rose-400'
                                : adm.courtRequestTask?.status === 'RESPONDIDO'
                                ? 'text-emerald-300'
                                : 'text-amber-300'
                            }
                          >
                            {adm.courtRequestTask?.status === 'ENVIADO'
                              ? `Enviado (${adm.courtRequestTask.oficioNumber})`
                              : adm.courtRequestTask?.status === 'REITERADO_15D'
                              ? `Reiterado (${adm.courtRequestTask.oficioNumber})`
                              : courtEval.label}
                          </strong>
                        </span>
                        <span className="text-slate-600">·</span>
                        <span>
                          Acta 30d:{' '}
                          <strong
                            className={
                              actEval.isOverdue
                                ? 'text-rose-400'
                                : adm.observationConclusionAct?.status === 'CONCLUIDA'
                                ? 'text-emerald-300'
                                : 'text-sky-300'
                            }
                          >
                            {actEval.label}
                          </strong>
                        </span>
                        <span className="text-slate-600">·</span>
                        <span>
                          Plano Ind.:{' '}
                          <strong
                            className={
                              adm.individualPlan ? 'text-emerald-300' : 'text-slate-400'
                            }
                          >
                            {adm.individualPlan ? adm.individualPlan.planNumber : 'Pendente'}
                          </strong>
                        </span>
                      </div>
                    )}

                    <div className="text-[11px] text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span>{estObj?.name || adm.establishmentId}</span>
                      <span className="text-slate-600">·</span>
                      <span
                        className={
                          adm.penalClassificationStatus === 'PENDENTE_DE_DOCUMENTACAO'
                            ? 'text-amber-300 font-semibold'
                            : 'text-amber-300'
                        }
                      >
                        {adm.penalClassificationStatus === 'PENDENTE_DE_DOCUMENTACAO'
                          ? 'CPA Pendente (Dec. 272/16)'
                          : adm.crime}
                      </span>
                      {adm.admissionModality && (
                        <>
                          <span className="text-slate-600">·</span>
                          <span>{ADMISSION_MODALITY_LABELS[adm.admissionModality]}</span>
                        </>
                      )}
                      {adm.titleValidationStatus && (
                        <>
                          <span className="text-slate-600">·</span>
                          <span
                            className={
                              adm.titleValidationStatus === 'IRREGULAR_EM_REVISAO'
                                ? 'text-rose-400 font-semibold'
                                : adm.titleValidationStatus === 'PENDENTE_ESCLARECIMENTO'
                                ? 'text-amber-300 font-semibold'
                                : 'text-emerald-300'
                            }
                          >
                            Título: {adm.titleValidationStatus}
                          </span>
                        </>
                      )}
                      <span className="text-slate-600">·</span>
                      <span
                        className={
                          integrityDisplay === 'COM_FERIMENTOS'
                            ? 'text-rose-400 font-semibold'
                            : integrityDisplay === 'NAO_AVALIADO'
                            ? 'text-amber-300 font-semibold'
                            : integrityDisplay === 'SEM_FERIMENTOS_VISIVEIS'
                            ? 'text-emerald-300'
                            : 'text-slate-400'
                        }
                      >
                        {integrityDisplay === 'COM_FERIMENTOS'
                          ? 'Com Ferimentos (Urgente)'
                          : integrityDisplay === 'SEM_FERIMENTOS_VISIVEIS'
                          ? 'Sem Ferimentos Visíveis'
                          : integrityDisplay === 'NAO_AVALIADO'
                          ? 'Integridade Não Avaliada'
                          : 'Registo Legado (Sem Tri-Estado)'}
                      </span>
                      {placementStatus && (
                        <>
                          <span className="text-slate-600">·</span>
                          <span className="text-sky-300 font-mono text-[10px]">
                            Alocação: {placementStatus}
                          </span>
                        </>
                      )}
                      {openPendencies.length > 0 && (
                        <>
                          <span className="text-slate-600">·</span>
                          <span className="text-amber-300 font-semibold">
                            {openPendencies.length} pendência(s)
                          </span>
                        </>
                      )}
                    </div>

                    {adm.urgentCommunications && adm.urgentCommunications.length > 0 && (
                      <div className="text-[10px] text-rose-200 font-mono flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        {adm.urgentCommunications.slice(0, 2).map((uc) => (
                          <span key={uc.communicationId}>
                            Com. Urgente {uc.protocolNumber} · {uc.recipientEntity}
                          </span>
                        ))}
                      </div>
                    )}

                    {isReturnedOrigin && adm.integrityCheck && (
                      <div className="text-[11px] text-rose-300 bg-rose-950/50 border border-rose-800/60 rounded-lg px-2.5 py-1.5 font-mono">
                        Despacho {adm.integrityCheck.directorReturnOrderRef} · Condutor:{' '}
                        {adm.integrityCheck.escortingOfficerName} · {adm.integrityCheck.returnReason}
                      </div>
                    )}

                    {/* Alerta de separação / isolamento visível sem diagnóstico */}
                    {(adm.medicalTriage72h?.isolationRequested ||
                      adm.medicalTriage72h?.specialCondition === 'GESTANTE_8_MES' ||
                      adm.medicalTriage72h?.specialCondition === 'MAE_FILHO_ATE_3_ANOS') && (
                      <div className="text-[11px] text-rose-300 font-semibold flex items-center gap-1.5 pt-0.5">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {adm.medicalTriage72h?.specialCondition === 'GESTANTE_8_MES'
                            ? SPECIAL_MEDICAL_CONDITION_LABELS.GESTANTE_8_MES
                            : adm.medicalTriage72h?.specialCondition === 'MAE_FILHO_ATE_3_ANOS'
                            ? SPECIAL_MEDICAL_CONDITION_LABELS.MAE_FILHO_ATE_3_ANOS
                            : `Isolamento clínico solicitado${
                                adm.medicalTriage72h?.isolationRequestedReason
                                  ? ` · ${adm.medicalTriage72h.isolationRequestedReason}`
                                  : ''
                              }`}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {onOpenDossier && !isReturnedOrigin && (
                      <button
                        type="button"
                        onClick={() => onOpenDossier(adm.inmateId)}
                        className="text-[11px] text-blue-200 hover:text-white bg-[#0b192c] border border-blue-900/60 px-2.5 py-1 rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        FUR
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedIds((prev) => ({
                          ...prev,
                          [adm.admissionId]: !prev[adm.admissionId]
                        }))
                      }
                      className="text-[11px] text-slate-300 hover:text-white bg-[#0b192c] border border-blue-900/60 px-2.5 py-1 rounded-xl flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <span>{isExpanded ? 'Ocultar' : 'Detalhes'}</span>
                    </button>
                  </div>
                </div>

                {/* Pipeline Visual de 5 Etapas */}
                {!isReturnedOrigin && (
                  <div className="grid grid-cols-5 gap-1 text-[9px] sm:text-[10px]">
                    {[
                      { n: 1, label: 'Controlo Penal' },
                      { n: 2, label: 'Ordem Interna' },
                      { n: 3, label: 'Psico / Reab' },
                      { n: 4, label: 'Saúde 72h' },
                      { n: 5, label: 'Homologação' }
                    ].map((s) => {
                      const done = stepIdx >= s.n;
                      const current = stepIdx === s.n && stage !== 'HOMOLOGADO';
                      return (
                        <div
                          key={s.n}
                          className={`px-1.5 py-1 rounded-lg text-center border truncate ${
                            done
                              ? current
                                ? 'bg-blue-900/60 border-blue-400 text-white font-bold'
                                : 'bg-emerald-950/60 border-emerald-700/70 text-emerald-300 font-semibold'
                              : 'bg-[#0b192c] border-slate-800 text-slate-500'
                          }`}
                        >
                          {s.n}. {s.label}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Dossiê Expandido (com sigilo estrito via redactAdmissionForViewer) */}
                {isExpanded && (
                  <div className="bg-[#0b192c] rounded-xl border border-blue-900/50 p-3 space-y-2 text-[11px] text-slate-300">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      <div>
                        <span className="text-slate-400">Tribunal/Emissor:</span> {adm.courtName}
                        {adm.warrantIssuerType ? ` (${adm.warrantIssuerType})` : ''}
                        {adm.disposalAuthority ? ` · À ordem: ${adm.disposalAuthority}` : ''}
                      </div>
                      <div>
                        <span className="text-slate-400">Situação Penal:</span>{' '}
                        {adm.legalStatusAtEntry || inmate?.legal.legalStatus || 'PREVENTIVO'}
                        {adm.crimeFamily &&
                          ` · ${CRIME_FAMILY_LABELS[adm.crimeFamily as keyof typeof CRIME_FAMILY_LABELS] || adm.crimeFamily}`}
                      </div>
                      <div>
                        <span className="text-slate-400">Modelos NEP:</span>{' '}
                        {[adm.boletimBiograficoNumber, adm.modelo4Number, adm.modelo4ANumber]
                          .filter(Boolean)
                          .join(' · ') || 'Pendente'}
                      </div>
                      <div>
                        <span className="text-slate-400">Alocação Triagem:</span>{' '}
                        {adm.triageAllocation?.physicalLocationLabel || 'Pendente'}
                        {adm.triageAllocation?.directorOverrideReason
                          ? ` · Alt. Direção: ${adm.triageAllocation.directorOverrideReason}`
                          : ''}
                      </div>
                      {(adm.penaltyQuarterDate || adm.penaltyHalfDate || adm.endOfSentenceDate) && (
                        <div className="sm:col-span-2 font-mono text-[10px] text-indigo-200">
                          Marcos Penais: 1/4 {adm.penaltyQuarterDate || '—'} · 1/2{' '}
                          {adm.penaltyHalfDate || '—'} · Termo {adm.endOfSentenceDate || '—'}
                        </div>
                      )}
                    </div>

                    {adm.intakeProperty && (
                      <div className="border-t border-blue-900/40 pt-2 font-mono text-[10px] text-emerald-300 space-y-0.5">
                        <div>
                          Espólio {adm.intakeProperty.receiptNumber} ·{' '}
                          {adm.intakeProperty.modelo12_17Number || 'Mod. 12/17'} ·{' '}
                          {adm.intakeProperty.uniformAutoNumber || 'Uniforme'} · Cartão{' '}
                          {adm.intakeProperty.internalIdCardNumber}
                        </div>
                        <div className="text-slate-300">
                          Vestuário: {adm.intakeProperty.clothingItems} · Numerário:{' '}
                          {adm.intakeProperty.cashAoa.toLocaleString('pt-AO')} Kz
                          {adm.intakeProperty.haircutWaivedFemale
                            ? ' · Corte dispensado (sexo F)'
                            : adm.intakeProperty.haircutCompleted
                            ? ' · Corte <= 3mm OK'
                            : ''}
                          {adm.intakeProperty.rightsBookletDelivered ? ' · Cartilha entregue' : ''}
                        </div>
                      </div>
                    )}

                    {(adm.psychologyInterview || adm.rehabilitationIntake) && (
                      <div className="border-t border-blue-900/40 pt-2 space-y-1 text-[10px]">
                        {adm.psychologyInterview && (
                          <div className="text-sky-200">
                            Psicologia ({PSYCHIC_STATE_LABELS[adm.psychologyInterview.psychicState]}):{' '}
                            {adm.psychologyInterview.observations}
                          </div>
                        )}
                        {adm.rehabilitationIntake && (
                          <div className="text-indigo-200">
                            Reabilitação: {DEFINITIVE_BLOCK_LABELS[adm.rehabilitationIntake.recommendedDefinitiveBlock]}{' '}
                            · Receção 30d até {adm.rehabilitationIntake.observationEndDate} ·{' '}
                            {adm.rehabilitationIntake.workAptitude}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Secção 4 respeitando RBAC */}
                    {!isReturnedOrigin && (
                      <div className="border-t border-blue-900/40 pt-2 space-y-1">
                        <div>
                          <span className="text-slate-400">Estado Exame Médico (72h):</span>{' '}
                          <strong className="text-white">
                            {adm.medicalTriage72h?.status || 'PENDENTE'}
                          </strong>
                          {medPerm.viewStatusOnly && (
                            <span className="text-slate-500"> · Sigilo clínico preservado</span>
                          )}
                        </div>
                        {!medPerm.viewStatusOnly &&
                          adm.medicalTriage72h?.operationalRiskAlerts &&
                          adm.medicalTriage72h.operationalRiskAlerts.length > 0 && (
                            <div className="text-amber-300">
                              Alertas de Risco:{' '}
                              {adm.medicalTriage72h.operationalRiskAlerts.join(' · ')}
                            </div>
                          )}
                        {!medPerm.viewStatusOnly && adm.medicalTriage72h?.initialOpinionSummary && (
                          <div className="text-sky-200">
                            Parecer Inicial: {adm.medicalTriage72h.initialOpinionSummary}
                          </div>
                        )}
                      </div>
                    )}

                    {(adm.courtRequestTask?.oficioNumber ||
                      adm.observationConclusionAct?.actNumber ||
                      adm.individualPlan) && (
                      <div className="border-t border-blue-900/40 pt-2 font-mono text-[10px] text-slate-300 space-y-0.5">
                        {adm.courtRequestTask?.oficioNumber && (
                          <div>
                            Ofício Juiz: {adm.courtRequestTask.oficioNumber} (
                            {adm.courtRequestTask.status})
                            {adm.courtRequestTask.courtConfirmationNotes
                              ? ` · ${adm.courtRequestTask.courtConfirmationNotes}`
                              : ''}
                          </div>
                        )}
                        {adm.observationConclusionAct?.actNumber && (
                          <div>
                            Acta 30d: {adm.observationConclusionAct.actNumber} (
                            {adm.observationConclusionAct.completedAt?.split('T')[0]})
                            {adm.observationConclusionAct.provincialDispatchRef
                              ? ` · Dir. Prov.: ${adm.observationConclusionAct.provincialDispatchRef}`
                              : ''}
                          </div>
                        )}
                        {adm.individualPlan && (
                          <div className="text-emerald-300">
                            Plano Individual: {adm.individualPlan.planNumber} ·{' '}
                            {adm.individualPlan.recommendedRegime} · {adm.individualPlan.workshopOrWork} ·{' '}
                            {adm.individualPlan.schoolingGradeOrCourse}
                          </div>
                        )}
                      </div>
                    )}

                    {adm.homologation && (
                      <div className="border-t border-emerald-900/40 pt-2 text-emerald-300 font-mono text-[10px]">
                        Homologado · Regime {adm.homologation.initialRegime} ·{' '}
                        {adm.homologation.homologatedByName} · {adm.homologation.digitalSignatureHash}
                      </div>
                    )}

                    {/* Comunicações Urgentes Configuráveis */}
                    {adm.urgentCommunications && adm.urgentCommunications.length > 0 && (
                      <div className="border-t border-rose-900/40 pt-2 space-y-1 text-[10px]">
                        <div className="font-bold text-rose-300 uppercase">
                          Comunicações Urgentes Registadas
                        </div>
                        {adm.urgentCommunications.map((uc) => (
                          <div key={uc.communicationId} className="text-rose-200 font-mono">
                            {uc.protocolNumber} · {uc.recipientEntity} ({uc.trigger}) · {uc.sentAt.split('T')[0]}
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Lista de Pendências Documentais & Operacionais com RBAC Granular */}
                    {allPendencies.length > 0 && (
                      <div className="border-t border-amber-900/40 pt-2 space-y-1.5 text-[10px]">
                        <div className="font-bold text-amber-300 uppercase">
                          Pendências da Ficha de Primeira Entrada ({openPendencies.length} abertas)
                        </div>
                        {allPendencies.map((p) => {
                          const pPerm = canResolveAdmissionPendency(currentUser, adm, p.category);
                          return (
                            <div
                              key={p.pendencyId}
                              className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 bg-[#10233f] border border-blue-900/50 rounded-lg px-2.5 py-1.5"
                            >
                              <div className="space-y-0.5">
                                <div className="font-semibold text-slate-200">
                                  [{p.status}] {p.category}
                                  {p.blockingHomologation && p.status !== 'RESOLVIDA' && (
                                    <span className="text-rose-400 ml-1.5">· Bloqueia Homologação</span>
                                  )}
                                </div>
                                <div className="text-slate-400">{p.description}</div>
                                {p.status === 'RESOLVIDA' && p.resolvedByName && (
                                  <div className="text-emerald-300 font-mono">
                                    Resolvida por {p.resolvedByName} em {p.resolvedAt?.split('T')[0]}
                                    {p.resolutionNote ? ` · ${p.resolutionNote}` : ''}
                                  </div>
                                )}
                              </div>
                              {p.status !== 'RESOLVIDA' && !isReturnedOrigin && (
                                pPerm.allowed ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setPendResolutionNote('');
                                      setPendDocType(adm.idDocumentType || 'BI');
                                      setPendDocNumber('');
                                      setPendCrimeCategory(
                                        adm.penalClassificationStatus === 'PENDENTE_DE_DOCUMENTACAO'
                                          ? ''
                                          : adm.crime || ''
                                      );
                                      setPendPenalArticle(inmate?.legal.penalCodeArticle || '');
                                      setPendMandateNumber(adm.mandateNumber || '');
                                      setPendCourtName(adm.courtName || '');
                                      setPendMandateIssueDate(adm.mandateIssueDate || '');
                                      setPendTitleStatus('VALIDO');
                                      setPendIntegrityStatus('SEM_FERIMENTOS_VISIVEIS');
                                      setPendIntegrityNotes('');
                                      setPendEndorsementStatus('AVERBADO');
                                      setPendDateOfBirth(adm.inmateDateOfBirth || '');
                                      setPendDeclaredAge(
                                        adm.inmateAgeAtEntry !== undefined
                                          ? String(adm.inmateAgeAtEntry)
                                          : ''
                                      );
                                      setPendAgeVerifStatus('CONFIRMADA');
                                      setPendFatherName(inmate?.profile.fatherName || '');
                                      setPendMotherName(inmate?.profile.motherName || '');
                                      setPendNeighborhood(inmate?.profile.neighborhood || '');
                                      setPendResidenceAddress(inmate?.profile.residenceAddress || '');
                                      setPendEmergencyName(inmate?.profile.emergencyContact?.name || '');
                                      setPendEmergencyPhone(inmate?.profile.emergencyContact?.phone || '');
                                      setActiveAction(
                                        isEditing &&
                                          activeAction?.mode === 'PENDENCY_RESOLVE' &&
                                          activeAction?.pendencyId === p.pendencyId
                                          ? null
                                          : {
                                              admissionId: adm.admissionId,
                                              pendencyId: p.pendencyId,
                                              mode: 'PENDENCY_RESOLVE'
                                            }
                                      );
                                    }}
                                    className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-500 text-slate-950 font-bold text-[10px] whitespace-nowrap shrink-0 cursor-pointer"
                                  >
                                    Regularizar
                                  </button>
                                ) : (
                                  <span
                                    title={pPerm.reason}
                                    className="text-[10px] text-slate-500 flex items-center gap-1 shrink-0"
                                  >
                                    <Lock className="w-3 h-3" />
                                    <span>Restrito</span>
                                  </span>
                                )
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* Barra de Ações RBAC */}
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  {/* Etapa 2 / Bloco B: Ordem Interna (Espólio, Uniforme, Corte, Cartilha) */}
                  {!isReturnedOrigin && stage !== 'HOMOLOGADO' && bioPerm.allowed && (
                    <button
                      type="button"
                      onClick={() => {
                        setClothingItems(adm.intakeProperty?.clothingItems || '');
                        setPersonalObjects(adm.intakeProperty?.personalObjects || '');
                        setMobilePhones(adm.intakeProperty?.mobilePhones || '');
                        setCashAoa(String(adm.intakeProperty?.cashAoa ?? 0));
                        setPropertyItems(adm.intakeProperty?.propertyItems || []);
                        setUniformDelivered(
                          adm.intakeProperty?.stateIssuance?.uniformDelivered ?? true
                        );
                        setUniformSetsCount(
                          String(adm.intakeProperty?.stateIssuance?.uniformSetsCount ?? 2)
                        );
                        setBeddingDelivered(
                          adm.intakeProperty?.stateIssuance?.beddingDelivered ?? true
                        );
                        setHygieneKitDelivered(
                          adm.intakeProperty?.stateIssuance?.hygieneKitDelivered ?? true
                        );
                        setStateGoodsSigned(
                          adm.intakeProperty?.stateIssuance?.stateGoodsSignedByInmate ?? true
                        );
                        setHaircutCompleted(adm.intakeProperty?.haircutCompleted ?? true);
                        setPostHaircutPhotoCaptured(
                          adm.intakeProperty?.postHaircutPhotoCaptured ?? true
                        );
                        setRightsBookletDelivered(
                          adm.intakeProperty?.rightsBookletDelivered ?? true
                        );
                        setIsIlliterateOrNonPortuguese(
                          adm.intakeProperty?.isIlliterateOrNonPortuguese ?? false
                        );
                        setOralTranslationReadConfirmed(
                          adm.intakeProperty?.oralTranslationReadConfirmed ?? false
                        );
                        setDistinguishingMarks(
                          adm.intakeProperty?.distinguishingMarks ||
                            inmate?.profile.distinguishingMarks ||
                            ''
                        );
                        setActiveAction(
                          isEditing && activeAction?.mode === 'BIOMETRICS_PROPERTY'
                            ? null
                            : { admissionId: adm.admissionId, mode: 'BIOMETRICS_PROPERTY' }
                        );
                      }}
                      className="bg-blue-700 hover:bg-blue-600 text-white font-semibold px-2.5 py-1.5 rounded-xl text-[11px] flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Fingerprint className="w-3.5 h-3.5" />
                      <span>
                        {adm.intakeProperty ? 'Ordem Interna (Atualizar)' : '2. Ordem Interna & Espólio'}
                      </span>
                    </button>
                  )}

                  {/* Etapa 3A: Cela de Triagem (Operador, Reabilitação & Diretor) */}
                  {!isReturnedOrigin && stage !== 'HOMOLOGADO' && cellPerm.allowed && (
                    <button
                      type="button"
                      onClick={() => {
                        const firstSug = triageSuggestions.compatibleCells[0];
                        setTriageAllocType(adm.triageAllocation?.allocationType || 'PROVISORIA');
                        setTriagePavilionId(
                          adm.triageAllocation?.pavilionId || firstSug?.pavilionId || ''
                        );
                        setTriageBlockId(adm.triageAllocation?.blockId || firstSug?.blockId || '');
                        setTriageCellId(adm.triageAllocation?.cellId || firstSug?.cellId || '');
                        setTriageProvLocation('');
                        setDirectorOverrideReason('');
                        setActiveAction(
                          isEditing && activeAction?.mode === 'TRIAGE_CELL'
                            ? null
                            : { admissionId: adm.admissionId, mode: 'TRIAGE_CELL' }
                        );
                      }}
                      className="bg-indigo-700 hover:bg-indigo-600 text-white font-semibold px-2.5 py-1.5 rounded-xl text-[11px] flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Building2 className="w-3.5 h-3.5" />
                      <span>3. Cela Triagem</span>
                    </button>
                  )}

                  {/* Bloco C: Entrevista Primária Psicológica */}
                  {!isReturnedOrigin && psychPerm.allowed && (
                    <button
                      type="button"
                      onClick={() => {
                        setPsychicState(adm.psychologyInterview?.psychicState || 'ORIENTADO');
                        setPsychSelfHarmRisk(adm.psychologyInterview?.selfHarmRisk ?? false);
                        setPsychWithdrawalSigns(adm.psychologyInterview?.withdrawalSigns ?? false);
                        setPsychoticEpisodeSigns(
                          adm.psychologyInterview?.psychoticEpisodeSigns ?? false
                        );
                        setPsychObservations(adm.psychologyInterview?.observations || '');
                        setReferredToRehab(
                          adm.psychologyInterview?.referredToRehabilitation ?? true
                        );
                        setActiveAction(
                          isEditing && activeAction?.mode === 'PSYCHOLOGY'
                            ? null
                            : { admissionId: adm.admissionId, mode: 'PSYCHOLOGY' }
                        );
                      }}
                      className="bg-violet-700 hover:bg-violet-600 text-white font-semibold px-2.5 py-1.5 rounded-xl text-[11px] flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Brain className="w-3.5 h-3.5" />
                      <span>{adm.psychologyInterview ? 'Psicologia OK' : '3A. Psicologia'}</span>
                    </button>
                  )}

                  {/* Bloco D: Entrevista Primária Reabilitativa */}
                  {!isReturnedOrigin && rehabPerm.allowed && (
                    <button
                      type="button"
                      onClick={() => {
                        setFamilyEnvironment(adm.rehabilitationIntake?.familyEnvironment || '');
                        setEffectiveEducation(
                          adm.rehabilitationIntake?.effectiveEducation ||
                            inmate?.rehabilitation.educationLevel ||
                            ''
                        );
                        setWorkAptitude(adm.rehabilitationIntake?.workAptitude || '');
                        setSocioEconomicStatus(adm.rehabilitationIntake?.socioEconomicStatus || '');
                        setInternalConflicts(
                          adm.rehabilitationIntake?.internalConflictsOrCoDefendants || ''
                        );
                        setObs30DaysConfirmed(
                          adm.rehabilitationIntake?.observationPavilion30DaysConfirmed ?? true
                        );
                        setRecommendedDefBlock(
                          adm.rehabilitationIntake?.recommendedDefinitiveBlock ||
                            resolveDefinitiveBlockByCrimeFamily(adm.crimeFamily)
                        );
                        setIsPrimaryOffender(adm.rehabilitationIntake?.isPrimaryOffender ?? true);
                        setIsPregnant8thMonth(adm.rehabilitationIntake?.isPregnant8thMonth ?? false);
                        setHasChildUnder3Years(
                          adm.rehabilitationIntake?.hasChildUnder3Years ?? false
                        );
                        setActiveAction(
                          isEditing && activeAction?.mode === 'REHABILITATION'
                            ? null
                            : { admissionId: adm.admissionId, mode: 'REHABILITATION' }
                        );
                      }}
                      className="bg-purple-700 hover:bg-purple-600 text-white font-semibold px-2.5 py-1.5 rounded-xl text-[11px] flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <ClipboardCheck className="w-3.5 h-3.5" />
                      <span>
                        {adm.rehabilitationIntake ? 'Reabilitação OK' : '3B. Reabilitação'}
                      </span>
                    </button>
                  )}

                  {/* Etapa 3B: Solicitar Isolamento Clínico (Posto Médico / Psicossocial) */}
                  {!isReturnedOrigin && stage !== 'HOMOLOGADO' && isoPerm.allowed && (
                    <button
                      type="button"
                      onClick={() =>
                        setActiveAction(
                          isEditing && activeAction?.mode === 'REQUEST_ISOLATION'
                            ? null
                            : { admissionId: adm.admissionId, mode: 'REQUEST_ISOLATION' }
                        )
                      }
                      className="bg-amber-600 hover:bg-amber-500 text-slate-950 font-bold px-2.5 py-1.5 rounded-xl text-[11px] flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <ShieldAlert className="w-3.5 h-3.5" />
                      <span>Isolamento</span>
                    </button>
                  )}

                  {/* Etapa 4 / Bloco E1: Exame Médico / Criminológico 72h */}
                  {!isReturnedOrigin && medPerm.allowed && (
                    <button
                      type="button"
                      onClick={() => {
                        setBloodType(inmate?.health.bloodType || '');
                        setInitialOpinionInput(adm.medicalTriage72h?.initialOpinionSummary || '');
                        setSpecialCondition(adm.medicalTriage72h?.specialCondition || 'NENHUMA');
                        setPharmacyMedicationDeposited(
                          adm.medicalTriage72h?.pharmacyMedicationDeposited ?? false
                        );
                        setActiveAction(
                          isEditing && activeAction?.mode === 'MEDICAL_EXAM'
                            ? null
                            : { admissionId: adm.admissionId, mode: 'MEDICAL_EXAM' }
                        );
                      }}
                      className="bg-teal-600 hover:bg-teal-500 text-white font-bold px-2.5 py-1.5 rounded-xl text-[11px] flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Stethoscope className="w-3.5 h-3.5" />
                      <span>
                        {role === 'HEALTH_SPECIALIST'
                          ? '4. Saúde (72h)'
                          : '4. Exame Criminológico'}
                      </span>
                    </button>
                  )}

                  {/* Bloco E2: Ofício ao Juiz (15–30d) */}
                  {!isReturnedOrigin && courtPerm.allowed && (
                    <button
                      type="button"
                      onClick={() => {
                        setOficioNumber(adm.courtRequestTask?.oficioNumber || '');
                        setCourtConfirmNotes(adm.courtRequestTask?.courtConfirmationNotes || '');
                        setActiveAction(
                          isEditing && activeAction?.mode === 'COURT_OFICIO'
                            ? null
                            : { admissionId: adm.admissionId, mode: 'COURT_OFICIO' }
                        );
                      }}
                      className="bg-slate-700 hover:bg-slate-600 text-white font-semibold px-2.5 py-1.5 rounded-xl text-[11px] flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Scale className="w-3.5 h-3.5" />
                      <span>Ofício Juiz</span>
                    </button>
                  )}

                  {/* Bloco E3: Acta de Conclusão de Observação (30d — Diretor) */}
                  {!isReturnedOrigin && actPerm.allowed && (
                    <button
                      type="button"
                      onClick={() => {
                        setActSummaryNotes(adm.observationConclusionAct?.summaryNotes || '');
                        setActDispatchRef(
                          adm.observationConclusionAct?.provincialDispatchRef || ''
                        );
                        setActiveAction(
                          isEditing && activeAction?.mode === 'OBSERVATION_ACT'
                            ? null
                            : { admissionId: adm.admissionId, mode: 'OBSERVATION_ACT' }
                        );
                      }}
                      className="bg-amber-700 hover:bg-amber-600 text-white font-semibold px-2.5 py-1.5 rounded-xl text-[11px] flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Acta 30d</span>
                    </button>
                  )}

                  {/* Bloco E4: Plano Individual (Art. 21.º) */}
                  {!isReturnedOrigin && planPerm.allowed && (
                    <button
                      type="button"
                      onClick={() => {
                        const rawPlanRegime =
                          adm.individualPlan?.recommendedRegime ||
                          adm.homologation?.initialRegime ||
                          'FECHADO';
                        setPlanRegime(
                          rawPlanRegime === 'ABERTO'
                            ? 'ABERTO'
                            : rawPlanRegime === 'SEMI_ABERTO' || rawPlanRegime === 'SEMIABERTO'
                            ? 'SEMI_ABERTO'
                            : 'FECHADO'
                        );
                        setPlanWorkshop(adm.individualPlan?.workshopOrWork || '');
                        setPlanSchooling(adm.individualPlan?.schoolingGradeOrCourse || '');
                        setPlanTraining(adm.individualPlan?.trainingActivities || '');
                        setPlanLeisure(adm.individualPlan?.leisureOccupation || '');
                        setPlanInmateSigned(adm.individualPlan?.inmateSignedOrFingerprint ?? true);
                        setActiveAction(
                          isEditing && activeAction?.mode === 'INDIVIDUAL_PLAN'
                            ? null
                            : { admissionId: adm.admissionId, mode: 'INDIVIDUAL_PLAN' }
                        );
                      }}
                      className="bg-emerald-800 hover:bg-emerald-700 text-white font-semibold px-2.5 py-1.5 rounded-xl text-[11px] flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <GraduationCap className="w-3.5 h-3.5" />
                      <span>{adm.individualPlan ? 'Plano Ind. OK' : 'Plano Individual'}</span>
                    </button>
                  )}

                  {/* Etapa 5A: Preparar Processo (Operador) */}
                  {!isReturnedOrigin &&
                    stage !== 'HOMOLOGADO' &&
                    prepPerm.allowed &&
                    !adm.processPreparedByOperator && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleStage5Action(adm, 'PREPARE_PROCESS')}
                        className="bg-sky-700 hover:bg-sky-600 text-white font-semibold px-2.5 py-1.5 rounded-xl text-[11px] flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                      >
                        <FileCheck2 className="w-3.5 h-3.5" />
                        <span>5. Preparar Processo</span>
                      </button>
                    )}

                  {/* Etapa 5B: Anexar Parecer Inicial (Posto Médico / Psicossocial) */}
                  {!isReturnedOrigin && stage !== 'HOMOLOGADO' && opPerm.allowed && (
                    <button
                      type="button"
                      onClick={() => {
                        setInitialOpinionInput(adm.medicalTriage72h?.initialOpinionSummary || '');
                        setActiveAction(
                          isEditing && activeAction?.mode === 'ATTACH_OPINION'
                            ? null
                            : { admissionId: adm.admissionId, mode: 'ATTACH_OPINION' }
                        );
                      }}
                      className="bg-cyan-700 hover:bg-cyan-600 text-white font-semibold px-2.5 py-1.5 rounded-xl text-[11px] flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <FileCheck2 className="w-3.5 h-3.5" />
                      <span>Parecer</span>
                    </button>
                  )}

                  {/* Etapa 5C: Homologar Processo Individual (Exclusivo Diretor) */}
                  {!isReturnedOrigin && stage !== 'HOMOLOGADO' && homPerm.allowed && (
                    <button
                      type="button"
                      onClick={() =>
                        setActiveAction(
                          isEditing && activeAction?.mode === 'HOMOLOGATE'
                            ? null
                            : { admissionId: adm.admissionId, mode: 'HOMOLOGATE' }
                        )
                      }
                      className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-2.5 py-1.5 rounded-xl text-[11px] flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>5. Homologar</span>
                    </button>
                  )}

                  {/* Imprimir Documentos Oficiais */}
                  {canPrintDocs && (
                    <button
                      type="button"
                      onClick={() =>
                        setActiveAction(
                          isEditing && activeAction?.mode === 'PRINT_DOCS'
                            ? null
                            : { admissionId: adm.admissionId, mode: 'PRINT_DOCS' }
                        )
                      }
                      className="bg-[#0b192c] hover:bg-slate-800 text-amber-300 border border-amber-700/50 font-semibold px-2.5 py-1.5 rounded-xl text-[11px] flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer ml-auto"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Docs / Talão</span>
                    </button>
                  )}
                </div>

                {/* DRAWER ETAPA 2 / BLOCO B: ORDEM INTERNA, ESPÓLIO, UNIFORME, CORTE, CARTILHA */}
                {isEditing && activeAction?.mode === 'BIOMETRICS_PROPERTY' && (() => {
                  const isFemale = (inmate?.profile.gender || adm.inmateGender) === 'F';
                  return (
                    <div className="bg-[#0b192c] p-3 rounded-xl border border-blue-700/60 space-y-2.5 text-xs">
                      <div className="font-bold text-blue-300">
                        Etapa 2 — Ordem Interna (Espólio, Uniforme, Corte &amp; Mod. 12/17)
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={clothingItems}
                          onChange={(e) => setClothingItems(e.target.value)}
                          placeholder="Vestuário civil recolhido *"
                          className="bg-[#10233f] border border-blue-800/70 rounded-xl px-2.5 py-2 text-white text-[11px] placeholder:text-slate-500"
                        />
                        <input
                          type="text"
                          value={personalObjects}
                          onChange={(e) => setPersonalObjects(e.target.value)}
                          placeholder="Objetos pessoais (relógio, carteira, chaves)"
                          className="bg-[#10233f] border border-blue-800/70 rounded-xl px-2.5 py-2 text-white text-[11px] placeholder:text-slate-500"
                        />
                        <input
                          type="text"
                          value={mobilePhones}
                          onChange={(e) => setMobilePhones(e.target.value)}
                          placeholder="Telemóveis (marca / IMEI / SIM)"
                          className="bg-[#10233f] border border-blue-800/70 rounded-xl px-2.5 py-2 text-white text-[11px] placeholder:text-slate-500"
                        />
                        <input
                          type="number"
                          min={0}
                          value={cashAoa}
                          onChange={(e) => setCashAoa(e.target.value)}
                          placeholder="Numerário depositado (Kz)"
                          className="bg-[#10233f] border border-blue-800/70 rounded-xl px-2.5 py-2 text-white font-mono text-[11px] placeholder:text-slate-500"
                        />
                      </div>

                      {/* Itens discriminados de espólio */}
                      <div className="space-y-1.5 border border-blue-900/50 rounded-xl p-2 bg-[#10233f]/50">
                        <div className="grid grid-cols-2 sm:grid-cols-[1fr_64px_1fr_auto_auto] gap-1.5">
                          <input
                            type="text"
                            value={newPropDesc}
                            onChange={(e) => setNewPropDesc(e.target.value)}
                            placeholder="Item espólio (ex: Aliança)"
                            className="bg-[#0b192c] border border-blue-800/60 rounded-lg px-2 py-1 text-white text-[11px]"
                          />
                          <input
                            type="number"
                            min={1}
                            value={newPropQty}
                            onChange={(e) => setNewPropQty(e.target.value)}
                            placeholder="Qtd"
                            className="bg-[#0b192c] border border-blue-800/60 rounded-lg px-2 py-1 text-white font-mono text-[11px]"
                          />
                          <input
                            type="text"
                            value={newPropCond}
                            onChange={(e) => setNewPropCond(e.target.value)}
                            placeholder="Estado"
                            className="bg-[#0b192c] border border-blue-800/60 rounded-lg px-2 py-1 text-white text-[11px]"
                          />
                          <select
                            value={newPropDest}
                            onChange={(e) =>
                              setNewPropDest(e.target.value as 'ARRECADO' | 'ENTREGA_FAMILIA')
                            }
                            className="bg-[#0b192c] border border-blue-800/60 rounded-lg px-2 py-1 text-white text-[11px]"
                          >
                            <option value="ARRECADO">Arrecadação</option>
                            <option value="ENTREGA_FAMILIA">Entregar Família</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => {
                              if (!newPropDesc.trim()) return;
                              setPropertyItems((prev) => [
                                ...prev,
                                {
                                  description: newPropDesc.trim(),
                                  quantity: Math.max(1, Number(newPropQty) || 1),
                                  condition: newPropCond.trim() || 'Bom',
                                  destination: newPropDest
                                }
                              ]);
                              setNewPropDesc('');
                              setNewPropQty('1');
                            }}
                            className="px-2.5 py-1 rounded-lg bg-blue-700 text-white text-[11px] font-semibold cursor-pointer"
                          >
                            + Item
                          </button>
                        </div>
                        {propertyItems.length > 0 && (
                          <div className="space-y-1 text-[10px] font-mono text-slate-300">
                            {propertyItems.map((it, idx) => (
                              <div key={idx} className="flex items-center justify-between gap-2">
                                <span>
                                  {it.quantity}x {it.description} ({it.condition}) · {it.destination}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPropertyItems((prev) => prev.filter((_, i) => i !== idx))
                                  }
                                  className="text-rose-400 cursor-pointer"
                                >
                                  Remover
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <input
                        type="text"
                        value={distinguishingMarks}
                        onChange={(e) => setDistinguishingMarks(e.target.value)}
                        placeholder="Sinais particulares (cicatrizes, tatuagens, marcas)"
                        className="w-full bg-[#10233f] border border-blue-800/70 rounded-xl px-2.5 py-2 text-white text-[11px] placeholder:text-slate-500"
                      />

                      {/* Entrega de bens do Estado (Mod. 12/17) & Uniforme */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] text-slate-200 items-center">
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={uniformDelivered}
                            onChange={(e) => setUniformDelivered(e.target.checked)}
                            className="rounded accent-amber-500"
                          />
                          <span>Uniforme ({adm.legalStatusAtEntry === 'CONDENADO' ? 'Regul.' : 'Castanho'})</span>
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={5}
                          value={uniformSetsCount}
                          onChange={(e) => setUniformSetsCount(e.target.value)}
                          placeholder="Mudas"
                          title="Quantidade de mudas"
                          className="bg-[#10233f] border border-blue-800/70 rounded-lg px-2 py-1 text-white font-mono text-[11px]"
                        />
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={beddingDelivered}
                            onChange={(e) => setBeddingDelivered(e.target.checked)}
                            className="rounded accent-emerald-500"
                          />
                          <span>Roupa cama</span>
                        </label>
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={hygieneKitDelivered}
                            onChange={(e) => setHygieneKitDelivered(e.target.checked)}
                            className="rounded accent-emerald-500"
                          />
                          <span>Kit higiene</span>
                        </label>
                      </div>

                      {/* Corte de cabelo, Cartilha Art. 16.º e Biometria */}
                      <div className="flex flex-wrap gap-3 text-[11px] text-slate-200">
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            disabled={isFemale}
                            checked={isFemale ? false : haircutCompleted}
                            onChange={(e) => setHaircutCompleted(e.target.checked)}
                            className="rounded accent-blue-500"
                          />
                          <span className={isFemale ? 'text-slate-400' : ''}>
                            {isFemale
                              ? 'Corte <= 3mm dispensado (Sexo F)'
                              : 'Corte cabelo <= 3mm'}
                          </span>
                        </label>
                        {!isFemale && (
                          <label className="flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={postHaircutPhotoCaptured}
                              onChange={(e) => setPostHaircutPhotoCaptured(e.target.checked)}
                              className="rounded accent-blue-500"
                            />
                            <span>Foto pós-corte</span>
                          </label>
                        )}
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={rightsBookletDelivered}
                            onChange={(e) => setRightsBookletDelivered(e.target.checked)}
                            className="rounded accent-emerald-500"
                          />
                          <span>Cartilha Direitos/Deveres</span>
                        </label>
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={isIlliterateOrNonPortuguese}
                            onChange={(e) => setIsIlliterateOrNonPortuguese(e.target.checked)}
                            className="rounded accent-amber-500"
                          />
                          <span>Analfabeto / não fala PT</span>
                        </label>
                        {isIlliterateOrNonPortuguese && (
                          <label className="flex items-center gap-1.5 cursor-pointer text-amber-300 font-semibold">
                            <input
                              type="checkbox"
                              checked={oralTranslationReadConfirmed}
                              onChange={(e) => setOralTranslationReadConfirmed(e.target.checked)}
                              className="rounded accent-amber-500"
                            />
                            <span>Leitura / tradução oral confirmada (Art. 16.º) *</span>
                          </label>
                        )}
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={leftProfileCaptured}
                            onChange={(e) => setLeftProfileCaptured(e.target.checked)}
                            className="rounded accent-blue-500"
                          />
                          <span>Perfil Esq.</span>
                        </label>
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={rightProfileCaptured}
                            onChange={(e) => setRightProfileCaptured(e.target.checked)}
                            className="rounded accent-blue-500"
                          />
                          <span>Perfil Dir.</span>
                        </label>
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={fingerprintCaptured}
                            onChange={(e) => setFingerprintCaptured(e.target.checked)}
                            className="rounded accent-blue-500"
                          />
                          <span>Dactiloscópica</span>
                        </label>
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={signedByInmate}
                            onChange={(e) => setSignedByInmate(e.target.checked)}
                            className="rounded accent-emerald-500"
                          />
                          <span>Recibo assinado</span>
                        </label>
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={stateGoodsSigned}
                            onChange={(e) => setStateGoodsSigned(e.target.checked)}
                            className="rounded accent-emerald-500"
                          />
                          <span>Termo bens Estado assinado</span>
                        </label>
                      </div>

                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setActiveAction(null)}
                          className="px-3 py-1.5 rounded-xl bg-slate-800 text-slate-300 cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleSaveBiometricsProperty(adm, inmate)}
                          className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold cursor-pointer disabled:opacity-50"
                        >
                          Emitir Guia, Mod. 12/17 &amp; Cartão
                        </button>
                      </div>
                    </div>
                  );
                })()}

                {/* DRAWER ETAPA 3A: CELA DE TRIAGEM (SEPARAÇÃO POR SEXO, IDADE, ESTATUTO, FAMÍLIA DELITIVA) */}
                {isEditing && activeAction?.mode === 'TRIAGE_CELL' && (
                  <div className="bg-[#0b192c] p-3 rounded-xl border border-indigo-700/60 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="font-bold text-indigo-300">
                        Etapa 3 — Alocação de Cela de Triagem
                      </span>
                      {triageSuggestions.ageYears !== null && (
                        <span className="text-[11px] font-mono text-slate-300">
                          {triageSuggestions.ageYears} anos
                          {triageSuggestions.isYoungAdult16To21 ? ' · Jovem Adulto (16–21)' : ''}
                        </span>
                      )}
                    </div>

                    {triageSuggestions.separationWarnings.length > 0 && (
                      <div className="text-[11px] text-amber-300 space-y-0.5">
                        {triageSuggestions.separationWarnings.map((w, idx) => (
                          <div key={idx}>· {w}</div>
                        ))}
                      </div>
                    )}

                    {triageSuggestions.compatibleCells.length > 0 && (
                      <div className="space-y-1">
                        <div className="text-[10px] text-slate-400 uppercase font-semibold">
                          Sugestões Operacionais de Triagem (apoio não vinculativo — sem exclusão jurídica)
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {triageSuggestions.compatibleCells.slice(0, 4).map((s) => (
                            <button
                              key={s.cellId}
                              type="button"
                              onClick={() => {
                                setTriageAllocType('DEFINITIVA');
                                setTriagePavilionId(s.pavilionId);
                                setTriageBlockId(s.blockId);
                                setTriageCellId(s.cellId);
                              }}
                              className={`px-2.5 py-1 rounded-lg border text-[10px] font-mono cursor-pointer ${
                                triageAllocType === 'DEFINITIVA' && triageCellId === s.cellId
                                  ? 'bg-indigo-600 text-white border-indigo-400'
                                  : 'bg-[#10233f] text-indigo-200 border-indigo-800/60 hover:border-indigo-500'
                              }`}
                            >
                              {s.pavilionName} · {s.cellCode} ({s.freeSpots} livres)
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setTriageAllocType('DEFINITIVA')}
                        className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                          triageAllocType === 'DEFINITIVA'
                            ? 'bg-indigo-600 text-white border-indigo-400'
                            : 'bg-[#10233f] text-slate-300 border-blue-900/60'
                        }`}
                      >
                        Cela Definitiva
                      </button>
                      <button
                        type="button"
                        onClick={() => setTriageAllocType('PROVISORIA')}
                        className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                          triageAllocType === 'PROVISORIA'
                            ? 'bg-amber-600 text-slate-950 border-amber-400'
                            : 'bg-[#10233f] text-slate-300 border-blue-900/60'
                        }`}
                      >
                        Provisória (Triagem / Isolamento)
                      </button>
                    </div>

                    {triageAllocType === 'DEFINITIVA' ? (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <select
                          value={triagePavilionId}
                          onChange={(e) => {
                            const pavId = e.target.value;
                            setTriagePavilionId(pavId);
                            const p = estObj?.pavilions?.find((x) => x.pavilionId === pavId);
                            const b = p?.blocks?.[0];
                            const c = b?.cells?.find((x) => getCellFreeSpots(x, adm.inmateId) > 0) || b?.cells?.[0];
                            setTriageBlockId(b?.blockId || '');
                            setTriageCellId(c?.cellId || '');
                          }}
                          className="bg-[#10233f] border border-blue-800/70 rounded-xl px-2.5 py-1.5 text-white text-[11px]"
                        >
                          {(estObj?.pavilions || []).map((p) => (
                            <option key={p.pavilionId} value={p.pavilionId}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                        <select
                          value={triageBlockId}
                          onChange={(e) => {
                            const blkId = e.target.value;
                            setTriageBlockId(blkId);
                            const b = selectedPav?.blocks?.find((x) => x.blockId === blkId);
                            const c = b?.cells?.find((x) => getCellFreeSpots(x, adm.inmateId) > 0) || b?.cells?.[0];
                            setTriageCellId(c?.cellId || '');
                          }}
                          className="bg-[#10233f] border border-blue-800/70 rounded-xl px-2.5 py-1.5 text-white text-[11px]"
                        >
                          {(selectedPav?.blocks || []).map((b) => (
                            <option key={b.blockId} value={b.blockId}>
                              {b.name}
                            </option>
                          ))}
                        </select>
                        <select
                          value={triageCellId}
                          onChange={(e) => setTriageCellId(e.target.value)}
                          className="bg-[#10233f] border border-blue-800/70 rounded-xl px-2.5 py-1.5 text-white font-mono text-[11px]"
                        >
                          {(selectedBlk?.cells || []).map((c) => {
                            const occ = getCellEffectiveOccupancy(c, adm.inmateId);
                            return (
                              <option key={c.cellId} value={c.cellId}>
                                Cela {c.code} ({occ}/{c.capacity})
                              </option>
                            );
                          })}
                        </select>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={triageProvLocation}
                          onChange={(e) => setTriageProvLocation(e.target.value)}
                          placeholder="Local provisório (ex: Enfermaria / Ala Isolamento) *"
                          className="bg-[#10233f] border border-amber-700/70 rounded-xl px-2.5 py-1.5 text-white text-[11px]"
                        />
                        <input
                          type="text"
                          value={triageProvReason}
                          onChange={(e) => setTriageProvReason(e.target.value)}
                          placeholder="Motivo operacional / clínico"
                          className="bg-[#10233f] border border-blue-800/70 rounded-xl px-2.5 py-1.5 text-white text-[11px]"
                        />
                      </div>
                    )}

                    {(role === 'ESTABLISHMENT_DIRECTOR' ||
                      role === 'PROVINCIAL_COMMAND' ||
                      role === 'CENTRAL_ADMIN') && (
                      <input
                        type="text"
                        value={directorOverrideReason}
                        onChange={(e) => setDirectorOverrideReason(e.target.value)}
                        placeholder="Justificação da Direção (se alteração por razões de segurança)"
                        className="w-full bg-[#10233f] border border-indigo-800/70 rounded-xl px-2.5 py-1.5 text-white text-[11px]"
                      />
                    )}

                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveAction(null)}
                        className="px-3 py-1.5 rounded-xl bg-slate-800 text-slate-300 cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleAssignTriageCell(adm)}
                        className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold cursor-pointer disabled:opacity-50"
                      >
                        Confirmar Cela Triagem
                      </button>
                    </div>
                  </div>
                )}

                {/* DRAWER ETAPA 3B: SOLICITAR ISOLAMENTO CLÍNICO */}
                {isEditing && activeAction?.mode === 'REQUEST_ISOLATION' && (
                  <div className="bg-[#0b192c] p-3 rounded-xl border border-amber-700/60 space-y-2 text-xs">
                    <div className="font-bold text-amber-300">
                      Solicitação de Isolamento Clínico (Posto Médico / Psicossocial)
                    </div>
                    <input
                      type="text"
                      value={isolationReason}
                      onChange={(e) => setIsolationReason(e.target.value)}
                      placeholder="Indicação operacional (ex: Isolamento sanitário 72h / Proteção)"
                      className="w-full bg-[#10233f] border border-amber-700/70 rounded-xl px-2.5 py-2 text-white text-[11px]"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveAction(null)}
                        className="px-3 py-1.5 rounded-xl bg-slate-800 text-slate-300 cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleRequestIsolation(adm)}
                        className="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold cursor-pointer disabled:opacity-50"
                      >
                        Enviar Pedido
                      </button>
                    </div>
                  </div>
                )}

                {/* DRAWER ETAPA 4: EXAME MÉDICO / CRIMINOLÓGICO (72H NEP) */}
                {isEditing && activeAction?.mode === 'MEDICAL_EXAM' && (
                  <div className="bg-[#0b192c] p-3 rounded-xl border border-teal-700/60 space-y-2.5 text-xs">
                    <div className="font-bold text-teal-300">
                      {role === 'HEALTH_SPECIALIST'
                        ? 'Etapa 4 — Ficha Clínica de Ingresso (Prontuário Isolado · 72h)'
                        : 'Etapa 4 — Exame Criminológico / Psicossocial'}
                    </div>

                    {role === 'HEALTH_SPECIALIST' ? (
                      <>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <input
                            type="text"
                            value={bloodType}
                            onChange={(e) => setBloodType(e.target.value)}
                            placeholder="Grupo sanguíneo (ex: O+)"
                            className="bg-[#10233f] border border-teal-800/70 rounded-xl px-2.5 py-1.5 text-white font-mono text-[11px]"
                          />
                          <select
                            value={triageOutcome}
                            onChange={(e) =>
                              setTriageOutcome(e.target.value as HealthRecord['triageOutcome'])
                            }
                            className="bg-[#10233f] border border-teal-800/70 rounded-xl px-2.5 py-1.5 text-white text-[11px]"
                          >
                            <option value="APTO_COMUM">Apto Regime Comum</option>
                            <option value="ISOLAMENTO_SANITARIO">Isolamento Sanitário</option>
                            <option value="ENFERMARIA">Baixa à Enfermaria</option>
                            <option value="HOSPITAL_EXTERNO">Transferência Hospitalar</option>
                          </select>
                          <select
                            value={specialCondition}
                            onChange={(e) =>
                              setSpecialCondition(e.target.value as AdmissionSpecialMedicalCondition)
                            }
                            className="bg-[#10233f] border border-teal-800/70 rounded-xl px-2.5 py-1.5 text-white text-[11px]"
                          >
                            {(
                              Object.keys(
                                SPECIAL_MEDICAL_CONDITION_LABELS
                              ) as AdmissionSpecialMedicalCondition[]
                            ).map((k) => (
                              <option key={k} value={k}>
                                {SPECIAL_MEDICAL_CONDITION_LABELS[k]}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={bloodPressure}
                            onChange={(e) => setBloodPressure(e.target.value)}
                            placeholder="Tensão Arterial (ex: 120/80 mmHg)"
                            className="bg-[#10233f] border border-teal-800/70 rounded-xl px-2.5 py-1.5 text-white font-mono text-[11px]"
                          />
                          <input
                            type="text"
                            value={vitalSigns}
                            onChange={(e) => setVitalSigns(e.target.value)}
                            placeholder="Sinais vitais (FC, Temp, SpO2)"
                            className="bg-[#10233f] border border-teal-800/70 rounded-xl px-2.5 py-1.5 text-white font-mono text-[11px]"
                          />
                        </div>
                        <input
                          type="text"
                          value={clinicalDiagnosis}
                          onChange={(e) => setClinicalDiagnosis(e.target.value)}
                          placeholder="Avaliação / Diagnóstico clínico (sigilo absoluto) *"
                          className="w-full bg-[#10233f] border border-teal-800/70 rounded-xl px-2.5 py-1.5 text-white text-[11px]"
                        />
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <input
                            type="text"
                            value={personalFamilyHistory}
                            onChange={(e) => setPersonalFamilyHistory(e.target.value)}
                            placeholder="Antecedentes pessoais/familiares"
                            className="bg-[#10233f] border border-teal-800/70 rounded-xl px-2.5 py-1.5 text-white text-[11px]"
                          />
                          <input
                            type="text"
                            value={infectiousScreeningResult}
                            onChange={(e) => setInfectiousScreeningResult(e.target.value)}
                            placeholder="Rastreio infetocontagiosas"
                            className="bg-[#10233f] border border-teal-800/70 rounded-xl px-2.5 py-1.5 text-white text-[11px]"
                          />
                          <input
                            type="text"
                            value={physicalMentalAnomalies}
                            onChange={(e) => setPhysicalMentalAnomalies(e.target.value)}
                            placeholder="Anomalias físicas/mentais"
                            className="bg-[#10233f] border border-teal-800/70 rounded-xl px-2.5 py-1.5 text-white text-[11px]"
                          />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={chronicDiseasesText}
                            onChange={(e) => setChronicDiseasesText(e.target.value)}
                            placeholder="Doenças crónicas (separar por vírgula)"
                            className="bg-[#10233f] border border-teal-800/70 rounded-xl px-2.5 py-1.5 text-white text-[11px]"
                          />
                          <input
                            type="text"
                            value={prescribedMedText}
                            onChange={(e) => setPrescribedMedText(e.target.value)}
                            placeholder="Medicação prescrita (separar por vírgula)"
                            className="bg-[#10233f] border border-teal-800/70 rounded-xl px-2.5 py-1.5 text-white text-[11px]"
                          />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={mentalHealthNotes}
                            onChange={(e) => setMentalHealthNotes(e.target.value)}
                            placeholder="Estado psicológico / emocional"
                            className="bg-[#10233f] border border-teal-800/70 rounded-xl px-2.5 py-1.5 text-white text-[11px]"
                          />
                          <input
                            type="text"
                            value={clinicalObservations}
                            onChange={(e) => setClinicalObservations(e.target.value)}
                            placeholder="Observações clínicas / alergias"
                            className="bg-[#10233f] border border-teal-800/70 rounded-xl px-2.5 py-1.5 text-white text-[11px]"
                          />
                        </div>
                        <div className="flex flex-wrap gap-3 text-[11px] text-slate-200">
                          <label className="flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={infectiousRisk}
                              onChange={(e) => setInfectiousRisk(e.target.checked)}
                              className="rounded accent-amber-500"
                            />
                            <span>Risco Infecioso</span>
                          </label>
                          <label className="flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={suicideRisk}
                              onChange={(e) => setSuicideRisk(e.target.checked)}
                              className="rounded accent-rose-500"
                            />
                            <span>Vigilância Anti-Autoagressão</span>
                          </label>
                          <label className="flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={mobilityRestricted}
                              onChange={(e) => setMobilityRestricted(e.target.checked)}
                              className="rounded accent-sky-500"
                            />
                            <span>Mobilidade Reduzida</span>
                          </label>
                          <label className="flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={pharmacyMedicationDeposited}
                              onChange={(e) => setPharmacyMedicationDeposited(e.target.checked)}
                              className="rounded accent-emerald-500"
                            />
                            <span>Medicação depositada farmácia (Art. 120.º)</span>
                          </label>
                        </div>
                      </>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <select
                          value={riskLevel}
                          onChange={(e) =>
                            setRiskLevel(
                              e.target.value as 'BAIXO' | 'MEDIO' | 'ALTO' | 'MAXIMO'
                            )
                          }
                          className="bg-[#10233f] border border-teal-800/70 rounded-xl px-2.5 py-1.5 text-white text-[11px]"
                        >
                          <option value="BAIXO">Risco: Baixo</option>
                          <option value="MEDIO">Risco: Médio</option>
                          <option value="ALTO">Risco: Alto</option>
                          <option value="MAXIMO">Risco: Máximo</option>
                        </select>
                        <input
                          type="text"
                          value={criminologicalNotes}
                          onChange={(e) => setCriminologicalNotes(e.target.value)}
                          placeholder="Notas criminológicas / sociais"
                          className="bg-[#10233f] border border-teal-800/70 rounded-xl px-2.5 py-1.5 text-white text-[11px]"
                        />
                      </div>
                    )}

                    <input
                      type="text"
                      value={initialOpinionInput}
                      onChange={(e) => setInitialOpinionInput(e.target.value)}
                      placeholder="Parecer inicial não-diagnóstico para a Direção (opcional)"
                      className="w-full bg-[#10233f] border border-teal-800/70 rounded-xl px-2.5 py-1.5 text-white text-[11px]"
                    />

                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveAction(null)}
                        className="px-3 py-1.5 rounded-xl bg-slate-800 text-slate-300 cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleSubmitMedicalExam(adm)}
                        className="px-3.5 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-bold cursor-pointer disabled:opacity-50"
                      >
                        Gravar Exame 72h
                      </button>
                    </div>
                  </div>
                )}

                {/* DRAWER BLOCO C: ENTREVISTA PSICOLÓGICA */}
                {isEditing && activeAction?.mode === 'PSYCHOLOGY' && (
                  <div className="bg-[#0b192c] p-3 rounded-xl border border-violet-700/60 space-y-2.5 text-xs">
                    <div className="font-bold text-violet-300">
                      Bloco C — Entrevista Primária Psicológica
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <select
                        value={psychicState}
                        onChange={(e) =>
                          setPsychicState(e.target.value as PsychicStateClassification)
                        }
                        className="bg-[#10233f] border border-violet-800/70 rounded-xl px-2.5 py-2 text-white text-[11px]"
                      >
                        {(Object.keys(PSYCHIC_STATE_LABELS) as PsychicStateClassification[]).map(
                          (k) => (
                            <option key={k} value={k}>
                              Estado Psíquico: {PSYCHIC_STATE_LABELS[k]}
                            </option>
                          )
                        )}
                      </select>
                      <input
                        type="text"
                        value={psychObservations}
                        onChange={(e) => setPsychObservations(e.target.value)}
                        placeholder="Observações da entrevista psicológica *"
                        className="bg-[#10233f] border border-violet-800/70 rounded-xl px-2.5 py-2 text-white text-[11px]"
                      />
                    </div>
                    <div className="flex flex-wrap gap-3 text-[11px] text-slate-200">
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={psychSelfHarmRisk}
                          onChange={(e) => setPsychSelfHarmRisk(e.target.checked)}
                          className="rounded accent-rose-500"
                        />
                        <span>Risco autoagressão</span>
                      </label>
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={psychWithdrawalSigns}
                          onChange={(e) => setPsychWithdrawalSigns(e.target.checked)}
                          className="rounded accent-amber-500"
                        />
                        <span>Sinais de abstinência</span>
                      </label>
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={psychoticEpisodeSigns}
                          onChange={(e) => setPsychoticEpisodeSigns(e.target.checked)}
                          className="rounded accent-rose-500"
                        />
                        <span>Surtos / desorientação aguda</span>
                      </label>
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={referredToRehab}
                          onChange={(e) => setReferredToRehab(e.target.checked)}
                          className="rounded accent-emerald-500"
                        />
                        <span>Encaminhar à Reabilitação</span>
                      </label>
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveAction(null)}
                        className="px-3 py-1.5 rounded-xl bg-slate-800 text-slate-300 cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleSubmitPsychology(adm)}
                        className="px-3.5 py-1.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-bold cursor-pointer disabled:opacity-50"
                      >
                        Gravar Psicologia
                      </button>
                    </div>
                  </div>
                )}

                {/* DRAWER BLOCO D: ENTREVISTA REABILITATIVA & COMPARTIMENTAÇÃO */}
                {isEditing && activeAction?.mode === 'REHABILITATION' && (
                  <div className="bg-[#0b192c] p-3 rounded-xl border border-purple-700/60 space-y-2.5 text-xs">
                    <div className="font-bold text-purple-300">
                      Bloco D — Reabilitação, Observação 30d &amp; Compartimentação
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={familyEnvironment}
                        onChange={(e) => setFamilyEnvironment(e.target.value)}
                        placeholder="Enquadramento familiar *"
                        className="bg-[#10233f] border border-purple-800/70 rounded-xl px-2.5 py-1.5 text-white text-[11px]"
                      />
                      <input
                        type="text"
                        value={effectiveEducation}
                        onChange={(e) => setEffectiveEducation(e.target.value)}
                        placeholder="Escolaridade efetiva"
                        className="bg-[#10233f] border border-purple-800/70 rounded-xl px-2.5 py-1.5 text-white text-[11px]"
                      />
                      <input
                        type="text"
                        value={workAptitude}
                        onChange={(e) => setWorkAptitude(e.target.value)}
                        placeholder="Aptidão laboral / ofício"
                        className="bg-[#10233f] border border-purple-800/70 rounded-xl px-2.5 py-1.5 text-white text-[11px]"
                      />
                      <input
                        type="text"
                        value={socioEconomicStatus}
                        onChange={(e) => setSocioEconomicStatus(e.target.value)}
                        placeholder="Condição socioeconómica"
                        className="bg-[#10233f] border border-purple-800/70 rounded-xl px-2.5 py-1.5 text-white text-[11px]"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <select
                        value={recommendedDefBlock}
                        onChange={(e) =>
                          setRecommendedDefBlock(e.target.value as DefinitiveBlockCode)
                        }
                        className="bg-[#10233f] border border-purple-800/70 rounded-xl px-2.5 py-1.5 text-white text-[11px]"
                      >
                        {(Object.keys(DEFINITIVE_BLOCK_LABELS) as DefinitiveBlockCode[]).map(
                          (b) => (
                            <option key={b} value={b}>
                              Destino pós-30d: {DEFINITIVE_BLOCK_LABELS[b]}
                            </option>
                          )
                        )}
                      </select>
                      <input
                        type="text"
                        value={internalConflicts}
                        onChange={(e) => setInternalConflicts(e.target.value)}
                        placeholder="Corréus / conflitos internos a separar"
                        className="bg-[#10233f] border border-purple-800/70 rounded-xl px-2.5 py-1.5 text-white text-[11px]"
                      />
                    </div>
                    {(() => {
                      const rehabCompat = evaluateBlockCrimeCompatibility({
                        block: recommendedDefBlock,
                        freeTextCrime: inmate?.legal.crimeCategory,
                        freeTextArticle: inmate?.legal.penalCodeArticle,
                        legacyCrimeFamily: adm.crimeFamily,
                      });
                      if (
                        rehabCompat.status === 'NEUTRAL_SCREENING' &&
                        (inmate?.legal.crimeCategory || inmate?.legal.penalCodeArticle)
                      ) {
                        return (
                          <div className="rounded-xl bg-slate-900/70 border border-slate-700/60 px-2.5 py-1.5 text-[10px] text-slate-300">
                            Registo histórico em texto livre (retrocompatível, sem correspondência CPA) — bloco pós-30d definido sem exclusão jurídica.
                          </div>
                        );
                      }
                      if (
                        rehabCompat.status !== 'INCOMPATIBILITY_ALERT' &&
                        !rehabCompat.isPendingQuarantined
                      ) {
                        return null;
                      }
                      return (
                        <div className="rounded-xl bg-amber-950/40 border border-amber-700/60 px-2.5 py-1.5 text-[10px] text-amber-200 space-y-0.5">
                          <div className="font-semibold text-amber-300">
                            Apoio Operacional Não Vinculativo (sem exclusão jurídica · hardBlocked: false)
                          </div>
                          {rehabCompat.isPendingQuarantined && rehabCompat.pendingNotice && (
                            <div>{rehabCompat.pendingNotice}</div>
                          )}
                          {rehabCompat.status === 'INCOMPATIBILITY_ALERT' &&
                            rehabCompat.alertMessage && <div>{rehabCompat.alertMessage}</div>}
                        </div>
                      );
                    })()}
                    <div className="flex flex-wrap gap-3 text-[11px] text-slate-200">
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={obs30DaysConfirmed}
                          onChange={(e) => setObs30DaysConfirmed(e.target.checked)}
                          className="rounded accent-purple-500"
                        />
                        <span>Pavilhão Receção/Observação (30 dias)</span>
                      </label>
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isPrimaryOffender}
                          onChange={(e) => setIsPrimaryOffender(e.target.checked)}
                          className="rounded accent-emerald-500"
                        />
                        <span>Primário (separar de reincidentes)</span>
                      </label>
                      {(inmate?.profile.gender || adm.inmateGender) === 'F' && (
                        <>
                          <label className="flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={isPregnant8thMonth}
                              onChange={(e) => setIsPregnant8thMonth(e.target.checked)}
                              className="rounded accent-rose-500"
                            />
                            <span>Gestante &gt;= 8.º mês</span>
                          </label>
                          <label className="flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={hasChildUnder3Years}
                              onChange={(e) => setHasChildUnder3Years(e.target.checked)}
                              className="rounded accent-rose-500"
                            />
                            <span>Mãe c/ filho &lt;= 3 anos</span>
                          </label>
                        </>
                      )}
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveAction(null)}
                        className="px-3 py-1.5 rounded-xl bg-slate-800 text-slate-300 cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleSubmitRehabilitation(adm)}
                        className="px-3.5 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold cursor-pointer disabled:opacity-50"
                      >
                        Gravar Reabilitação
                      </button>
                    </div>
                  </div>
                )}

                {/* DRAWER BLOCO E2: OFÍCIO AO JUIZ (15–30 DIAS) */}
                {isEditing && activeAction?.mode === 'COURT_OFICIO' && (
                  <div className="bg-[#0b192c] p-3 rounded-xl border border-slate-600/70 space-y-2.5 text-xs">
                    <div className="font-bold text-slate-200">
                      Bloco E2 — Ofício ao Juiz da Causa / MP (15–30 dias · Art. 20.º NEP)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={oficioNumber}
                        onChange={(e) => setOficioNumber(e.target.value)}
                        placeholder="N.º do Ofício (auto se vazio)"
                        className="bg-[#10233f] border border-blue-800/70 rounded-xl px-2.5 py-1.5 text-white font-mono text-[11px]"
                      />
                      <input
                        type="text"
                        value={courtConfirmNotes}
                        onChange={(e) => setCourtConfirmNotes(e.target.value)}
                        placeholder="Resposta judicial / confirmação prazo"
                        className="bg-[#10233f] border border-blue-800/70 rounded-xl px-2.5 py-1.5 text-white text-[11px]"
                      />
                    </div>
                    <div className="flex flex-wrap justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveAction(null)}
                        className="px-3 py-1.5 rounded-xl bg-slate-800 text-slate-300 cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleManageCourtOficio(adm, 'SEND_OFICIO')}
                        className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold cursor-pointer disabled:opacity-50"
                      >
                        Emitir Ofício
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleManageCourtOficio(adm, 'REITERATE_15D')}
                        className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-slate-950 font-bold cursor-pointer disabled:opacity-50"
                      >
                        Reiterar (15d)
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleManageCourtOficio(adm, 'RECORD_RESPONSE')}
                        className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer disabled:opacity-50"
                      >
                        Registar Resposta
                      </button>
                    </div>
                  </div>
                )}

                {/* DRAWER BLOCO E3: ACTA DE CONCLUSÃO DE OBSERVAÇÃO (30 DIAS — DIRETOR) */}
                {isEditing && activeAction?.mode === 'OBSERVATION_ACT' && (
                  <div className="bg-[#0b192c] p-3 rounded-xl border border-amber-700/60 space-y-2.5 text-xs">
                    <div className="font-bold text-amber-300">
                      Bloco E3 — Acta de Entrevista de Conclusão de Observação (30 dias · Art. 19.º n.º 2)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={actSummaryNotes}
                        onChange={(e) => setActSummaryNotes(e.target.value)}
                        placeholder="Síntese da entrevista presencial (direitos/deveres) *"
                        className="bg-[#10233f] border border-amber-800/70 rounded-xl px-2.5 py-1.5 text-white text-[11px]"
                      />
                      <input
                        type="text"
                        value={actDispatchRef}
                        onChange={(e) => setActDispatchRef(e.target.value)}
                        placeholder="Ref. envio cópia à Direção Provincial"
                        className="bg-[#10233f] border border-amber-800/70 rounded-xl px-2.5 py-1.5 text-white font-mono text-[11px]"
                      />
                    </div>
                    <div className="flex flex-wrap gap-3 text-[11px] text-slate-200">
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={actSignedSpecialists}
                          onChange={(e) => setActSignedSpecialists(e.target.checked)}
                          className="rounded accent-amber-500"
                        />
                        <span>Assinada pelos Especialistas</span>
                      </label>
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={actSignedInmate}
                          onChange={(e) => setActSignedInmate(e.target.checked)}
                          className="rounded accent-amber-500"
                        />
                        <span>Assinada pelo Recluso</span>
                      </label>
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={actSentProvincial}
                          onChange={(e) => setActSentProvincial(e.target.checked)}
                          className="rounded accent-emerald-500"
                        />
                        <span>Cópia enviada à Direção Provincial</span>
                      </label>
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveAction(null)}
                        className="px-3 py-1.5 rounded-xl bg-slate-800 text-slate-300 cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleSignObservationAct(adm)}
                        className="px-3.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-slate-950 font-bold cursor-pointer disabled:opacity-50"
                      >
                        Concluir &amp; Assinar Acta 30d
                      </button>
                    </div>
                  </div>
                )}

                {/* DRAWER BLOCO E4: PLANO INDIVIDUAL DE REABILITAÇÃO / ACOMPANHAMENTO (ART. 21.º) */}
                {isEditing && activeAction?.mode === 'INDIVIDUAL_PLAN' && (() => {
                  const ageYears = calculateAgeYearsAtDate(
                    inmate?.profile.dateOfBirth || adm.inmateDateOfBirth
                  );
                  const isUnder25 = ageYears !== null && ageYears < 25;
                  const isDet =
                    (adm.legalStatusAtEntry || inmate?.legal.legalStatus) === 'PREVENTIVO' ||
                    adm.legalStatusAtEntry === 'RECORRENTE';
                  return (
                    <div className="bg-[#0b192c] p-3 rounded-xl border border-emerald-700/60 space-y-2.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-emerald-300">
                          Bloco E4 — {isDet ? 'Plano de Acompanhamento (Detido)' : 'Plano Individual de Reabilitação (Condenado)'} · Art. 21.º
                        </span>
                        {isUnder25 && (
                          <span className="text-[10px] font-semibold text-amber-300">
                            {ageYears} anos (&lt; 25): Escolaridade obrigatória
                          </span>
                        )}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <select
                          value={planRegime}
                          onChange={(e) =>
                            setPlanRegime(
                              e.target.value as 'FECHADO' | 'SEMI_ABERTO' | 'ABERTO'
                            )
                          }
                          className="bg-[#10233f] border border-emerald-800/70 rounded-xl px-2.5 py-1.5 text-white text-[11px]"
                        >
                          <option value="FECHADO">Regime: Fechado</option>
                          <option value="SEMI_ABERTO">Regime: Semi-Aberto</option>
                          <option value="ABERTO">Regime: Aberto</option>
                        </select>
                        <input
                          type="text"
                          value={planWorkshop}
                          onChange={(e) => setPlanWorkshop(e.target.value)}
                          placeholder="Trabalho / Oficina atribuída *"
                          className="bg-[#10233f] border border-emerald-800/70 rounded-xl px-2.5 py-1.5 text-white text-[11px]"
                        />
                        <input
                          type="text"
                          value={planSchooling}
                          onChange={(e) => setPlanSchooling(e.target.value)}
                          placeholder={
                            isUnder25
                              ? 'Nível escolar obrigatório (<25 anos) *'
                              : 'Escolaridade / Alfabetização'
                          }
                          className="bg-[#10233f] border border-emerald-800/70 rounded-xl px-2.5 py-1.5 text-white text-[11px]"
                        />
                        <input
                          type="text"
                          value={planTraining}
                          onChange={(e) => setPlanTraining(e.target.value)}
                          placeholder="Atividades formativas / profissionais"
                          className="bg-[#10233f] border border-emerald-800/70 rounded-xl px-2.5 py-1.5 text-white text-[11px]"
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-2 items-center">
                        <input
                          type="text"
                          value={planLeisure}
                          onChange={(e) => setPlanLeisure(e.target.value)}
                          placeholder="Ocupação de tempos livres (desporto, leitura)"
                          className="bg-[#10233f] border border-emerald-800/70 rounded-xl px-2.5 py-1.5 text-white text-[11px]"
                        />
                        <label className="flex items-center gap-1.5 text-[11px] text-slate-200 cursor-pointer whitespace-nowrap px-1">
                          <input
                            type="checkbox"
                            checked={planInmateSigned}
                            onChange={(e) => setPlanInmateSigned(e.target.checked)}
                            className="rounded accent-emerald-500"
                          />
                          <span>Assinatura / Impressão digital recluso</span>
                        </label>
                      </div>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setActiveAction(null)}
                          className="px-3 py-1.5 rounded-xl bg-slate-800 text-slate-300 cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleCreateIndividualPlan(adm)}
                          className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer disabled:opacity-50"
                        >
                          Emitir Plano Individual
                        </button>
                      </div>
                    </div>
                  );
                })()}

                {/* DRAWER ETAPA 5B: PARECER INICIAL (POSTO MÉDICO / PSICOSSOCIAL) */}
                {isEditing && activeAction?.mode === 'ATTACH_OPINION' && (
                  <div className="bg-[#0b192c] p-3 rounded-xl border border-cyan-700/60 space-y-2 text-xs">
                    <div className="font-bold text-cyan-300">
                      Parecer Inicial para Homologação (Sem Diagnósticos Clínicos)
                    </div>
                    <input
                      type="text"
                      value={initialOpinionInput}
                      onChange={(e) => setInitialOpinionInput(e.target.value)}
                      placeholder="Recomendação operacional de alojamento / regime inicial *"
                      className="w-full bg-[#10233f] border border-cyan-800/70 rounded-xl px-2.5 py-2 text-white text-[11px]"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveAction(null)}
                        className="px-3 py-1.5 rounded-xl bg-slate-800 text-slate-300 cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleStage5Action(adm, 'ATTACH_OPINION')}
                        className="px-3.5 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold cursor-pointer disabled:opacity-50"
                      >
                        Anexar Parecer
                      </button>
                    </div>
                  </div>
                )}

                {/* DRAWER REGULARIZAÇÃO DE PENDÊNCIAS */}
                {isEditing &&
                  activeAction?.mode === 'PENDENCY_RESOLVE' &&
                  (() => {
                    const targetPend = allPendencies.find(
                      (x) => x.pendencyId === activeAction.pendencyId && x.status !== 'RESOLVIDA'
                    );
                    if (!targetPend) return null;
                    return (
                      <div className="bg-[#0b192c] p-3 rounded-xl border border-amber-700/60 space-y-2.5 text-xs">
                        <div className="font-bold text-amber-300">
                          Regularizar Pendência · {targetPend.category}
                        </div>
                        <div className="text-[11px] text-slate-300">{targetPend.description}</div>

                        {targetPend.category === 'IDENTIFICACAO' && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <select
                              value={pendDocType}
                              onChange={(e) => setPendDocType(e.target.value as IdDocumentType)}
                              className="bg-[#10233f] border border-amber-700/70 rounded-xl px-2.5 py-1.5 text-white text-[11px]"
                            >
                              <option value="BI">Bilhete de Identidade (BI)</option>
                              <option value="PASSAPORTE">Passaporte</option>
                              <option value="CEDULA_PESSOAL">Cédula Pessoal</option>
                              <option value="CARTAO_RESIDENTE">Cartão de Residente</option>
                              <option value="OUTRO">Outro Documento Oficial</option>
                            </select>
                            <input
                              type="text"
                              value={pendDocNumber}
                              onChange={(e) => setPendDocNumber(e.target.value)}
                              placeholder="Número do documento oficial *"
                              className="bg-[#10233f] border border-amber-700/70 rounded-xl px-2.5 py-1.5 text-white font-mono text-[11px]"
                            />
                          </div>
                        )}

                        {targetPend.category === 'DOCUMENTACAO_PENAL' && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={pendCrimeCategory}
                              onChange={(e) => setPendCrimeCategory(e.target.value)}
                              placeholder="Tipificação / Crime CPA *"
                              className="bg-[#10233f] border border-amber-700/70 rounded-xl px-2.5 py-1.5 text-white text-[11px]"
                            />
                            <input
                              type="text"
                              value={pendPenalArticle}
                              onChange={(e) => setPendPenalArticle(e.target.value)}
                              placeholder="Artigo do CPA (ex: Art. 391.º CPA) *"
                              className="bg-[#10233f] border border-amber-700/70 rounded-xl px-2.5 py-1.5 text-white text-[11px]"
                            />
                          </div>
                        )}

                        {targetPend.category === 'TITULO_LEGITIMADOR' && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <select
                              value={pendTitleStatus}
                              onChange={(e) =>
                                setPendTitleStatus(e.target.value as LegitimatingTitleStatus)
                              }
                              className="bg-[#10233f] border border-amber-700/70 rounded-xl px-2.5 py-1.5 text-white text-[11px]"
                            >
                              <option value="VALIDO">Título Válido e Regularizado</option>
                              <option value="PENDENTE_ESCLARECIMENTO">Pendente de Esclarecimento</option>
                              <option value="IRREGULAR_EM_REVISAO">Irregular em Revisão</option>
                            </select>
                            <input
                              type="text"
                              value={pendMandateNumber}
                              onChange={(e) => setPendMandateNumber(e.target.value)}
                              placeholder="N.º do Mandado / Ordem Escrita"
                              className="bg-[#10233f] border border-amber-700/70 rounded-xl px-2.5 py-1.5 text-white font-mono text-[11px]"
                            />
                            <input
                              type="text"
                              value={pendCourtName}
                              onChange={(e) => setPendCourtName(e.target.value)}
                              placeholder="Autoridade / Tribunal Emissor"
                              className="bg-[#10233f] border border-amber-700/70 rounded-xl px-2.5 py-1.5 text-white text-[11px]"
                            />
                            <input
                              type="date"
                              value={pendMandateIssueDate}
                              onChange={(e) => setPendMandateIssueDate(e.target.value)}
                              className="bg-[#10233f] border border-amber-700/70 rounded-xl px-2.5 py-1.5 text-white text-[11px]"
                            />
                          </div>
                        )}

                        {targetPend.category === 'INTEGRIDADE_AVALIACAO' && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <select
                              value={pendIntegrityStatus}
                              onChange={(e) =>
                                setPendIntegrityStatus(e.target.value as PhysicalIntegrityStatus)
                              }
                              className="bg-[#10233f] border border-amber-700/70 rounded-xl px-2.5 py-1.5 text-white text-[11px]"
                            >
                              <option value="SEM_FERIMENTOS_VISIVEIS">Sem Ferimentos Visíveis</option>
                              <option value="COM_FERIMENTOS">Com Ferimentos (Protocolo Urgente)</option>
                            </select>
                            <input
                              type="text"
                              value={pendIntegrityNotes}
                              onChange={(e) => setPendIntegrityNotes(e.target.value)}
                              placeholder="Registo clínico / lesões observadas"
                              className="bg-[#10233f] border border-amber-700/70 rounded-xl px-2.5 py-1.5 text-white text-[11px]"
                            />
                          </div>
                        )}

                        {targetPend.category === 'AVERBAMENTO_MANDADO' && (
                          <select
                            value={pendEndorsementStatus}
                            onChange={(e) =>
                              setPendEndorsementStatus(e.target.value as WarrantEndorsementStatus)
                            }
                            className="w-full bg-[#10233f] border border-amber-700/70 rounded-xl px-2.5 py-1.5 text-white text-[11px]"
                          >
                            <option value="AVERBADO">Averbado pelo Condutor na Portaria</option>
                            <option value="NAO_APLICAVEL">Não Aplicável à Modalidade</option>
                          </select>
                        )}

                        {targetPend.category === 'IDADE_APURAMENTO' && (
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <input
                              type="date"
                              value={pendDateOfBirth}
                              onChange={(e) => setPendDateOfBirth(e.target.value)}
                              className="bg-[#10233f] border border-amber-700/70 rounded-xl px-2.5 py-1.5 text-white text-[11px]"
                            />
                            <input
                              type="number"
                              min={0}
                              max={110}
                              value={pendDeclaredAge}
                              onChange={(e) => setPendDeclaredAge(e.target.value)}
                              placeholder="Idade apurada (anos)"
                              className="bg-[#10233f] border border-amber-700/70 rounded-xl px-2.5 py-1.5 text-white text-[11px]"
                            />
                            <select
                              value={pendAgeVerifStatus}
                              onChange={(e) =>
                                setPendAgeVerifStatus(e.target.value as AgeVerificationStatus)
                              }
                              className="bg-[#10233f] border border-amber-700/70 rounded-xl px-2.5 py-1.5 text-white text-[11px]"
                            >
                              <option value="CONFIRMADA">Idade Confirmada</option>
                              <option value="PRESUMIDA_DOCUMENTADA">Presumida Documentada</option>
                            </select>
                          </div>
                        )}

                        {targetPend.category === 'ADMINISTRATIVO_FILIACAO' && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={pendFatherName}
                              onChange={(e) => setPendFatherName(e.target.value)}
                              placeholder="Nome do Pai"
                              className="bg-[#10233f] border border-amber-700/70 rounded-xl px-2.5 py-1.5 text-white text-[11px]"
                            />
                            <input
                              type="text"
                              value={pendMotherName}
                              onChange={(e) => setPendMotherName(e.target.value)}
                              placeholder="Nome da Mãe"
                              className="bg-[#10233f] border border-amber-700/70 rounded-xl px-2.5 py-1.5 text-white text-[11px]"
                            />
                          </div>
                        )}

                        {targetPend.category === 'ADMINISTRATIVO_MORADA' && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={pendNeighborhood}
                              onChange={(e) => setPendNeighborhood(e.target.value)}
                              placeholder="Bairro / Município"
                              className="bg-[#10233f] border border-amber-700/70 rounded-xl px-2.5 py-1.5 text-white text-[11px]"
                            />
                            <input
                              type="text"
                              value={pendResidenceAddress}
                              onChange={(e) => setPendResidenceAddress(e.target.value)}
                              placeholder="Morada completa"
                              className="bg-[#10233f] border border-amber-700/70 rounded-xl px-2.5 py-1.5 text-white text-[11px]"
                            />
                          </div>
                        )}

                        {targetPend.category === 'ADMINISTRATIVO_CONTACTO' && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={pendEmergencyName}
                              onChange={(e) => setPendEmergencyName(e.target.value)}
                              placeholder="Contacto familiar / representante"
                              className="bg-[#10233f] border border-amber-700/70 rounded-xl px-2.5 py-1.5 text-white text-[11px]"
                            />
                            <input
                              type="text"
                              value={pendEmergencyPhone}
                              onChange={(e) => setPendEmergencyPhone(e.target.value)}
                              placeholder="Telefone (+244...)"
                              className="bg-[#10233f] border border-amber-700/70 rounded-xl px-2.5 py-1.5 text-white text-[11px]"
                            />
                          </div>
                        )}

                        <input
                          type="text"
                          value={pendResolutionNote}
                          onChange={(e) => setPendResolutionNote(e.target.value)}
                          placeholder="Nota / referência documental da regularização (opcional)"
                          className="w-full bg-[#10233f] border border-amber-700/70 rounded-xl px-2.5 py-1.5 text-white text-[11px]"
                        />

                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setActiveAction(null)}
                            className="px-3 py-1.5 rounded-xl bg-slate-800 text-slate-300 cursor-pointer"
                          >
                            Cancelar
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleResolvePendency(adm, targetPend)}
                            className="px-3.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-slate-950 font-bold cursor-pointer disabled:opacity-50"
                          >
                            Confirmar Regularização
                          </button>
                        </div>
                      </div>
                    );
                  })()}

                {/* DRAWER ETAPA 5C: HOMOLOGAR PROCESSO INDIVIDUAL (EXCLUSIVO DIRETOR) */}
                {isEditing && activeAction?.mode === 'HOMOLOGATE' && (
                  <div className="bg-[#0b192c] p-3 rounded-xl border border-emerald-700/60 space-y-2.5 text-xs">
                    <div className="font-bold text-emerald-300">
                      Etapa 5 — Homologar Processo Individual e Definir Regime Inicial
                    </div>
                    {hasBlockingHomologation && (
                      <div className="text-[11px] text-rose-300 bg-rose-950/50 border border-rose-800/60 rounded-lg px-2.5 py-1.5">
                        Homologação bloqueada: existem pendências impeditivas abertas ou título legitimador em revisão ({adm.titleValidationStatus}). Regularize antes de homologar.
                      </div>
                    )}
                    {adm.medicalTriage72h?.operationalRiskAlerts &&
                      adm.medicalTriage72h.operationalRiskAlerts.length > 0 && (
                        <div className="text-[11px] text-amber-300">
                          Alertas de Risco: {adm.medicalTriage72h.operationalRiskAlerts.join(' · ')}
                        </div>
                      )}
                    {adm.medicalTriage72h?.initialOpinionSummary && (
                      <div className="text-[11px] text-sky-200">
                        Parecer Inicial: {adm.medicalTriage72h.initialOpinionSummary}
                      </div>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <select
                        value={initialRegime}
                        onChange={(e) =>
                          setInitialRegime(
                            e.target.value as 'FECHADO' | 'SEMI_ABERTO' | 'ABERTO'
                          )
                        }
                        className="bg-[#10233f] border border-emerald-700/70 rounded-xl px-2.5 py-2 text-white text-[11px]"
                      >
                        <option value="FECHADO">Regime Inicial: Fechado</option>
                        <option value="SEMI_ABERTO">Regime Inicial: Semi-Aberto</option>
                        <option value="ABERTO">Regime Inicial: Aberto</option>
                      </select>
                      <input
                        type="text"
                        value={homologNotes}
                        onChange={(e) => setHomologNotes(e.target.value)}
                        placeholder="Despacho de homologação (opcional)"
                        className="bg-[#10233f] border border-emerald-700/70 rounded-xl px-2.5 py-2 text-white text-[11px]"
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveAction(null)}
                        className="px-3 py-1.5 rounded-xl bg-slate-800 text-slate-300 cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        disabled={busy || hasBlockingHomologation}
                        onClick={() => handleStage5Action(adm, 'HOMOLOGATE')}
                        className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer disabled:opacity-50"
                      >
                        Validar &amp; Homologar
                      </button>
                    </div>
                  </div>
                )}

                {/* DRAWER BLOQUEIO INFORMATIVO SE PERFIL SEM ACESSO DE ESCRITA */}
                {!bioPerm.allowed &&
                  !cellPerm.allowed &&
                  !psychPerm.allowed &&
                  !rehabPerm.allowed &&
                  !medPerm.allowed &&
                  !courtPerm.allowed &&
                  !actPerm.allowed &&
                  !planPerm.allowed &&
                  !homPerm.allowed &&
                  openPendencies.every((p) => !canResolveAdmissionPendency(currentUser, adm, p.category).allowed) &&
                  !isReturnedOrigin &&
                  stage !== 'HOMOLOGADO' && (
                    <div className="text-[10px] text-slate-400 flex items-center gap-1 pt-0.5">
                      <Lock className="w-3 h-3" />
                      <span>Etapa em curso sob competência de outro perfil operacional.</span>
                    </div>
                  )}
              </div>
            );
          })}
        </div>
      )}

      {/* PRÉ-VISUALIZAÇÃO / IMPRESSÃO: DOCUMENTOS OFICIAIS NEP (DEC. EXEC. 272/16) */}
      {printDocAdm && (
        <div className="bg-white text-slate-900 rounded-2xl p-5 border-2 border-slate-300 space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-slate-300 pb-3 print:hidden">
            <div className="font-bold text-sm">
              Documentos Oficiais NEP · Decreto Executivo n.º 272/16
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="bg-blue-700 hover:bg-blue-600 text-white px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Imprimir</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveAction(null)}
                className="bg-slate-200 hover:bg-slate-300 text-slate-800 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>

          {printDocAdm.stage === 'DEVOLVIDO_PROCEDENCIA' && printDocAdm.integrityCheck ? (
            <div className="border border-rose-400 rounded-xl p-4 space-y-1.5 text-xs">
              <div className="font-bold uppercase text-[11px] text-rose-700">
                Guia de Devolução à Procedência · Art. 13.º al. h) e Art. 89.º al. e)
              </div>
              <div className="font-bold text-sm">{printDocAdm.fullName}</div>
              <div className="font-mono">
                Despacho Diretor: {printDocAdm.integrityCheck.directorReturnOrderRef}
              </div>
              <div>Autoridade / Mandado: {printDocAdm.courtName} · {printDocAdm.mandateNumber}</div>
              <div>
                Agente Condutor: {printDocAdm.integrityCheck.escortingOfficerName}{' '}
                {printDocAdm.integrityCheck.escortingOfficerRank || ''}{' '}
                {printDocAdm.integrityCheck.escortingOfficerOrgan || ''}
              </div>
              <div>Motivo: {printDocAdm.integrityCheck.returnReason}</div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="border border-slate-300 rounded-xl p-3 space-y-1">
                <div className="font-bold uppercase text-[11px] text-slate-700">
                  Boletim Biográfico, Mod. 4 / 4A &amp; Cartão Interno
                </div>
                <div className="font-bold text-sm">{printDocAdm.fullName}</div>
                <div className="font-mono">FUR: {printDocAdm.matricula}</div>
                <div className="font-mono">
                  Cartão: {printDocAdm.intakeProperty?.internalIdCardNumber || 'Pendente Etapa 2'}
                </div>
                <div className="font-mono">
                  Livro: {printDocAdm.livroEntradaNumber || 'N/D'} · PI:{' '}
                  {printDocAdm.processoIndividualNumber || 'N/D'}
                </div>
                <div className="font-mono">
                  BB: {printDocAdm.boletimBiograficoNumber || 'N/D'} ·{' '}
                  {printDocAdm.modelo4Number || 'Mod. 4'} · {printDocAdm.modelo4ANumber || 'Mod. 4A'}
                </div>
                <div>
                  Cela Triagem: {printDocAdm.triageAllocation?.physicalLocationLabel || 'Pendente'}
                </div>
              </div>

              <div className="border border-slate-300 rounded-xl p-3 space-y-1">
                <div className="font-bold uppercase text-[11px] text-slate-700">
                  Guia de Espólio, Auto Uniforme &amp; Ficha Mod. 12/17
                </div>
                <div className="font-mono font-bold">
                  Espólio: {printDocAdm.intakeProperty?.receiptNumber || 'Pendente'} ·{' '}
                  {printDocAdm.intakeProperty?.modelo12_17Number || 'Mod. 12/17'}
                </div>
                <div className="font-mono">
                  Auto Uniforme: {printDocAdm.intakeProperty?.uniformAutoNumber || 'Pendente'}
                </div>
                <div>Vestuário: {printDocAdm.intakeProperty?.clothingItems || '—'}</div>
                <div>Objetos: {printDocAdm.intakeProperty?.personalObjects || '—'}</div>
                <div className="font-mono">
                  Numerário: {(printDocAdm.intakeProperty?.cashAoa ?? 0).toLocaleString('pt-AO')} Kz
                </div>
                <div className="text-[10px] text-slate-500 pt-1">
                  Conferido por: {printDocAdm.intakeProperty?.collectedByName || printDocAdm.registeredBy}
                </div>
              </div>

              {(printDocAdm.courtRequestTask?.oficioNumber ||
                printDocAdm.observationConclusionAct?.actNumber ||
                printDocAdm.individualPlan) && (
                <div className="sm:col-span-2 border border-slate-300 rounded-xl p-3 space-y-1 font-mono text-[11px]">
                  <div className="font-sans font-bold uppercase text-[11px] text-slate-700">
                    Registos Complementares (Ofício Judicial, Acta 30d &amp; Plano Individual)
                  </div>
                  {printDocAdm.courtRequestTask?.oficioNumber && (
                    <div>
                      Ofício Juiz: {printDocAdm.courtRequestTask.oficioNumber} (
                      {printDocAdm.courtRequestTask.status})
                    </div>
                  )}
                  {printDocAdm.observationConclusionAct?.actNumber && (
                    <div>
                      Acta Conclusão 30d: {printDocAdm.observationConclusionAct.actNumber} ·{' '}
                      {printDocAdm.observationConclusionAct.summaryNotes}
                    </div>
                  )}
                  {printDocAdm.individualPlan && (
                    <div>
                      Plano Individual ({printDocAdm.individualPlan.planNumber}):{' '}
                      {printDocAdm.individualPlan.recommendedRegime} ·{' '}
                      {printDocAdm.individualPlan.workshopOrWork} ·{' '}
                      {printDocAdm.individualPlan.schoolingGradeOrCourse}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
