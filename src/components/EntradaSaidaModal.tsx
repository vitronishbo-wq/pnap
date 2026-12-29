import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  AdministrativeFieldStatus,
  ProvinceId,
  PnapUser,
  ExitModality,
  NationalInmateIndexItem,
  Inmate,
  InmatePrecheckResult,
  AdmissionCycleEntryReason,
  IdDocumentType,
  LegitimatingTitleStatus,
  MaritalStatus,
  EducationLevelCode,
  JudicialIntakeFraming,
  PenalClassificationStatus,
  PhysicalIntegrityStatus,
  PreventiveDetentionBasis,
  ClinicalReferralPriority,
  AdmissionModality,
  AgeVerificationStatus,
  WarrantEndorsementStatus,
  WarrantIssuerType,
  CrimeFamilyCode,
  DetentionLegalCategory,
  DeathApparentCause,
  EscapeModality,
  ExitChecklistData,
  JudicialProcess,
  ExitLicenseRequestData,
  ExtrapenalPassInfo,
  RecaptureCapturingOrgan,
  RecaptureDocumentsBundle,
  RecaptureReentryMode,
  RecaptureStructuredPayload
} from '../types/pnap';
import { PROVINCES_DATA } from '../data/mockPnapData';
import { PROVINCE_MUNICIPALITIES } from '../data/angolaGeography';
import { pnapStore } from '../services/pnapStore';
import { offlineSyncWorker } from '../services/offlineSyncWorker';
import {
  ApiClientError,
  admitInmateViaApi,
  approvePendingExitLicenseViaApi,
  expireExitLicensesSweepViaApi,
  fetchAdmissionsViaApi,
  fetchInmateByIdViaApi,
  fetchInmateProcessesViaApi,
  fetchProvinceInmatesViaApi,
  fetchReleasesViaApi,
  fetchTransfersViaApi,
  flagExtrapenalPassOverdueViaApi,
  precheckInmateViaApi,
  recaptureInmateViaApi,
  registerInmateExitViaApi,
  registerJuvenileJurisdictionalReferralViaApi,
  registerOriginReturnAdmissionViaApi,
  returnFromExtrapenalPassViaApi,
  revokeExitLicenseToEscapeViaApi
} from '../services/apiClient';
import {
  buildNonPiiOfflineSummaryLabel,
  validateOfflineMutationResponseContract
} from '../utils/offlineSyncPolicy';
import {
  evaluateFurTransition,
  resolveCustodyFromInmate,
  type FurEvent
} from '../utils/furStateMachine';
import { InmateSmartFinder } from './shared/InmateSmartFinder';
import { CpaCrimeCombobox } from './shared/CpaCrimeCombobox';
import { ModalBackButton } from './shared/ModalBackButton';
import { TransferWorkflowPanel } from './transfers/TransferWorkflowPanel';
import {
  BLOCK_EXCEPTION_REASON_LABELS,
  DEFINITIVE_BLOCK_SHORT_LABELS,
  evaluateBlockCrimeCompatibility,
  isPhysicalBlockCompatibleWithCrime,
  resolveOperationalGroupFromBlock,
  type BlockCompatibilityExceptionReason,
  type CpaSelectableOption,
} from '../domain/blockAllocation';
import { AdmissionWorkflowPanel } from './admissions/AdmissionWorkflowPanel';
import { ReleaseWorkflowPanel } from './releases/ReleaseWorkflowPanel';
import { ExitLicenseFormSection } from './licenses/ExitLicenseFormSection';
import { ExitLicenseGuidePrintModal } from './licenses/ExitLicenseGuidePrintModal';
import { RecaptureDocumentsModal } from './returns/RecaptureDocumentsModal';
import { isTransferOpenStatus } from '../utils/transferWorkflow';
import {
  RECAPTURE_ORGAN_LABELS,
  RECAPTURE_REENTRY_MODE_LABELS,
  calculatePenaltyLiquidationOnRecapture,
  resolveEscapeDateForInmate,
  validateRecapturePayload
} from '../utils/returnRecaptureWorkflow';
import {
  DEATH_CAUSE_LABELS,
  DEFINITIVE_SOLTURA_MODALITIES,
  ESCAPE_MODALITY_LABELS,
  canAttestDeathMedical,
  canFinalizeDeathCommunications,
  canInstructLegalRelease,
  canRegisterEscapeAndAlert,
  detectOtherActiveProcesses,
  evaluatePreventiveDetentionSla,
  isAutopsyMandatoryForDeath,
  validateChainReleaseLock,
  validateConditionalParoleEligibilityForExit
} from '../utils/exitWorkflow';
import { evaluateInmatePenalDeadlinesSummary } from '../utils/penalDeadlinesEngine';
import {
  EXIT_LICENSE_SHORT_LABELS,
  EXIT_LICENSE_STATUS_LABELS,
  ExitLicenseValidationResult,
  canApproveExitLicenseAsDirector,
  canManageLicenseOverdueOrRevoke,
  canRequestExitLicense,
  generateExitLicenseGuideNumber,
  isExitLicenseOverdue
} from '../utils/exitLicenseWorkflow';
import {
  ADMISSION_MODALITY_LABELS,
  CRIME_FAMILY_LABELS,
  DETENTION_CATEGORY_LABELS,
  WARRANT_ISSUER_LABELS,
  canIssueOriginReturnOrder,
  canRegisterAdmissionAndWarrant,
  computeSentenceMilestones,
  evaluateAdmissionAge,
  isForeignNationality,
  isWarrantEndorsementApplicable,
  normalizeAdmissionModality,
  validateAdmissionTitleByModality
} from '../utils/admissionWorkflow';
import {
  inmateToNationalIndexItem,
  isPassOverdue,
  resolveIndexCustodyState
} from '../utils/inmateSearch';
import {
  getCellEffectiveOccupancy,
  getCellFreeSpots,
  previewCellAllocationCompatibility,
  resolveEstablishmentGenderPolicy,
  resolvePavilionAllowedLegalStatus,
  resolvePavilionGenderScope,
  suggestCompatibleTriageCells
} from '../utils/cellAllocation';
import {
  CLINICAL_REFERRAL_LABELS,
  OPERATIONAL_ALLERGY_OPTIONS,
  OPERATIONAL_DIET_OPTIONS,
  computeRecommendedReferralPriority,
  detectClinicalConfidentialityViolation,
  validateAndBuildOperationalHealthAlerts
} from '../utils/clinicalConfidentiality';
import {
  UserPlus,
  UserMinus,
  X,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Truck,
  RotateCcw,
  RefreshCw,
  Search,
  UserCheck,
  Clock,
  Printer,
  Lock,
  FileText,
  Scale
} from 'lucide-react';

interface EntradaSaidaModalProps {
  provinceId: ProvinceId;
  currentUser: PnapUser;
  apiActive?: boolean;
  onClose: () => void;
  onBack?: () => void;
  backLabel?: string;
  presetExitTransferInmate?: NationalInmateIndexItem | null;
  initialTab?: 'admissions' | 'releases' | 'transfers' | 'recapture' | 'passes' | 'new_admission' | 'new_exit';
  initialExitModality?: ExitModality;
  onOpenDossier?: (inmateId: string) => void;
}

const EXIT_MODALITIES: Array<{
  id: ExitModality;
  label: string;
  docPlaceholder: string;
  authorityPlaceholder: string;
  resultingStatus: 'LIBERTADO' | 'FALECIDO' | 'EVADIDO' | 'TRANSFERIDO' | 'EM_PASSE_EXTRAPENAL';
}> = [
  {
    id: 'CUMPRIMENTO_PENA',
    label: 'Cumprimento de Pena',
    docPlaceholder: 'N.º Alvará de Soltura',
    authorityPlaceholder: 'Juiz / Tribunal',
    resultingStatus: 'LIBERTADO'
  },
  {
    id: 'LIBERDADE_CONDICIONAL',
    label: 'Liberdade Condicional',
    docPlaceholder: 'N.º Alvará Condicional',
    authorityPlaceholder: 'Juiz / Tribunal',
    resultingStatus: 'LIBERTADO'
  },
  {
    id: 'LIBERDADE_PROVISORIA',
    label: 'Liberdade Provisória',
    docPlaceholder: 'N.º Mandado / Termo',
    authorityPlaceholder: 'Juiz / Magistrado',
    resultingStatus: 'LIBERTADO'
  },
  {
    id: 'ABSOLVICAO',
    label: 'Absolvição / Arquivamento',
    docPlaceholder: 'N.º Mandado de Soltura',
    authorityPlaceholder: 'Juiz / Ministério Público',
    resultingStatus: 'LIBERTADO'
  },
  {
    id: 'INDULTO',
    label: 'Indulto, Comutação ou Amnistia',
    docPlaceholder: 'N.º Decreto Presidencial / Diploma',
    authorityPlaceholder: 'Órgão Emissor',
    resultingStatus: 'LIBERTADO'
  },
  {
    id: 'PAGAMENTO_MULTA',
    label: 'Pagamento de Multa / Indemnização',
    docPlaceholder: 'N.º Guia de Pagamento / Despacho',
    authorityPlaceholder: 'Juiz / Tribunal',
    resultingStatus: 'LIBERTADO'
  },
  {
    id: 'EXPULSAO_JUDICIAL',
    label: 'Expulsão Judicial (Entrega ao SME)',
    docPlaceholder: 'N.º Mandado de Expulsão',
    authorityPlaceholder: 'Juiz / Tribunal',
    resultingStatus: 'LIBERTADO'
  },
  {
    id: 'PASSE_EXTRAPENAL',
    label: 'Licença de Saída (Lei n.º 8/08 · Art. 72.º–76.º)',
    docPlaceholder: 'N.º Guia / Despacho',
    authorityPlaceholder: 'Autoridade / Direção',
    resultingStatus: 'EM_PASSE_EXTRAPENAL'
  },
  {
    id: 'TRANSFERENCIA',
    label: 'Transferência Física (Despacho)',
    docPlaceholder: 'N.º Guia de Condução / Transferência',
    authorityPlaceholder: 'Brigada de Escolta / Autoridade',
    resultingStatus: 'TRANSFERIDO'
  },
  {
    id: 'OBITO',
    label: 'Óbito Confirmado',
    docPlaceholder: 'N.º Certidão / Registo de Óbito',
    authorityPlaceholder: 'Médico / Unidade Sanitária',
    resultingStatus: 'FALECIDO'
  },
  {
    id: 'EVASAO',
    label: 'Evasão / Fuga',
    docPlaceholder: 'N.º Auto de Ocorrência',
    authorityPlaceholder: 'Oficial de Dia / Chefe de Escolta',
    resultingStatus: 'EVADIDO'
  }
];

function buildDefaultExitLicenseData(
  provinceId: ProvinceId,
  specialistName: string
): ExitLicenseRequestData {
  const start = new Date();
  const due = new Date(start.getTime() + 48 * 3600000);
  return {
    licenseType: 'ORDINARIA',
    detailedReason: '',
    destProvinceId: provinceId,
    destMunicipality: '',
    destNeighborhood: '',
    destStreet: '',
    destPhone: '',
    hostFamilyName: '',
    hostFamilyRelationship: '',
    hostFamilyBi: '',
    exitDateTime: start.toISOString().slice(0, 16),
    returnDueAt: due.toISOString().slice(0, 16),
    durationHours: 48,
    durationDays: 2,
    preventiveCreditDays: 0,
    technicalOpinions: {
      rehabPsychOpinion: '',
      rehabEvolutionRating: 'POSITIVA',
      rehabRiskLevel: 'BAIXO',
      rehabSpecialistName: specialistName,
      internalOrderOpinion: '',
      disciplinaryClearConfirmed: true,
      internalOrderOfficerName: specialistName
    },
    underEscort: false,
    escortCommanderName: '',
    escortAgents: ''
  };
}

export const EntradaSaidaModal: React.FC<EntradaSaidaModalProps> = ({
  provinceId,
  currentUser,
  apiActive = false,
  onClose,
  onBack,
  backLabel,
  presetExitTransferInmate,
  initialTab,
  initialExitModality,
  onOpenDossier
}) => {
  const [activeTab, setActiveTab] = useState<
    'admissions' | 'releases' | 'transfers' | 'recapture' | 'passes' | 'new_admission' | 'new_exit'
  >(presetExitTransferInmate ? 'transfers' : initialTab || 'admissions');
  const [transferPresetOverride, setTransferPresetOverride] =
    useState<NationalInmateIndexItem | null>(presetExitTransferInmate || null);
  const [, setStoreTick] = useState(0);
  const [busy, setBusy] = useState(false);
  const [conflictRefreshNeeded, setConflictRefreshNeeded] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const admissionOpIdRef = useRef<string | null>(null);
  const juvenileOpIdRef = useRef<string | null>(null);
  const returnOriginOpIdRef = useRef<string | null>(null);

  const getStableAdmissionOpId = () => {
    if (!admissionOpIdRef.current) {
      admissionOpIdRef.current = `op-adm-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    }
    return admissionOpIdRef.current;
  };

  const getStableJuvenileOpId = () => {
    if (!juvenileOpIdRef.current) {
      juvenileOpIdRef.current = `op-jur-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    }
    return juvenileOpIdRef.current;
  };

  const getStableReturnOriginOpId = () => {
    if (!returnOriginOpIdRef.current) {
      returnOriginOpIdRef.current = `op-ret-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    }
    return returnOriginOpIdRef.current;
  };

  useEffect(() => {
    return pnapStore.subscribe(() => setStoreTick((t) => t + 1));
  }, []);

  useEffect(() => {
    if (!apiActive) return;
    let active = true;
    Promise.allSettled([
      fetchTransfersViaApi(),
      fetchAdmissionsViaApi(),
      fetchReleasesViaApi()
    ]).then(([trfRes, admRes, relRes]) => {
      if (!active) return;
      if (trfRes.status === 'fulfilled') pnapStore.syncLiveTransfers(trfRes.value.transfers);
      if (admRes.status === 'fulfilled') pnapStore.syncLiveAdmissions(admRes.value.admissions);
      if (relRes.status === 'fulfilled') pnapStore.syncLiveReleases(relRes.value.releases);
    });
    return () => {
      active = false;
    };
  }, [apiActive]);

  const admissions = pnapStore.getAdmissions();
  const releases = pnapStore.getReleases();
  const transfers = pnapStore.getPhysicalTransfers();
  const allInmates = pnapStore.getInmates();
  const operationalProvinceId: ProvinceId =
    currentUser.assignments.role === 'CENTRAL_ADMIN'
      ? provinceId
      : (currentUser.assignments.assignedProvinceId as ProvinceId) || provinceId;
  const provinceEstablishments = pnapStore.getEstablishments(operationalProvinceId);
  const canCreateAdmission = canRegisterAdmissionAndWarrant(
    currentUser,
    operationalProvinceId
  );

  const evadedInmatesCount = useMemo(() => {
    return allInmates.filter(
      (inm) => inm.custodyState === 'EVADIDO' || inm.currentStatus === 'EVADIDO'
    ).length;
  }, [allInmates]);

  const pendingLicenseInmates = useMemo(() => {
    return allInmates.filter(
      (inm) => inm.pendingExitLicense?.workflowStatus === 'AGUARDA_DESPACHO_DIRETOR'
    );
  }, [allInmates]);

  const activePassInmates = useMemo(() => {
    return allInmates.filter(
      (inm) =>
        inm.custodyState === 'EM_PASSE_EXTRAPENAL' ||
        inm.custodyState === 'NAO_RETORNADO_PASSE'
    );
  }, [allInmates]);

  const passesInmatesCount = activePassInmates.length + pendingLicenseInmates.length;

  // Verificação nacional prévia na admissão (evitar duplicação da FUR)
  const [admissionLookupItem, setAdmissionLookupItem] = useState<NationalInmateIndexItem | null>(null);
  const [precheckResult, setPrecheckResult] = useState<InmatePrecheckResult | null>(null);
  const [reentryInmate, setReentryInmate] = useState<Inmate | null>(null);
  const [showNewPersonForm, setShowNewPersonForm] = useState(false);
  const [dismissedHomonymIds, setDismissedHomonymIds] = useState<string[]>([]);

  // Form nova admissão / reentrada (Arquitetura Completa da FUR)
  const [newName, setNewName] = useState('');
  const [newOtherNames, setNewOtherNames] = useState('');
  const [newMatricula, setNewMatricula] = useState('');
  const [newIdDocType, setNewIdDocType] = useState<IdDocumentType>('BI');
  const [newBiNumber, setNewBiNumber] = useState('');
  const [newIdDocValidity, setNewIdDocValidity] = useState('');
  const [newNoDocumentReason, setNewNoDocumentReason] = useState('');
  const [newProvisionalVerificationMethod, setNewProvisionalVerificationMethod] = useState('');
  const [newDateOfBirth, setNewDateOfBirth] = useState('');
  const [newDeclaredAgeYears, setNewDeclaredAgeYears] = useState('');
  const [newAgeVerificationStatus, setNewAgeVerificationStatus] =
    useState<AgeVerificationStatus>('CONFIRMADA');
  const [newGender, setNewGender] = useState<'M' | 'F'>('M');
  const [newNationality, setNewNationality] = useState('Angolana');
  const [newMaritalStatus, setNewMaritalStatus] = useState<MaritalStatus>('SOLTEIRO');
  const [newProfession, setNewProfession] = useState('');
  const [newEducationLevel, setNewEducationLevel] = useState<EducationLevelCode>('II_CICLO_MEDIO');

  const [newProvinceOfOrigin, setNewProvinceOfOrigin] = useState<string>(
    PROVINCES_DATA[operationalProvinceId]?.name || 'Huambo'
  );
  const [newBirthMunicipality, setNewBirthMunicipality] = useState('');
  const [newBirthCommune, setNewBirthCommune] = useState('');
  const [newBirthCountryOrDetail, setNewBirthCountryOrDetail] = useState('');

  const [newFiliationStatus, setNewFiliationStatus] = useState<
    Extract<AdministrativeFieldStatus, 'PREENCHIDO' | 'NAO_DECLARADO' | 'DESCONHECIDO'>
  >('PREENCHIDO');
  const [newFatherName, setNewFatherName] = useState('');
  const [newMotherName, setNewMotherName] = useState('');

  const [newResidenceStatus, setNewResidenceStatus] = useState<
    Extract<AdministrativeFieldStatus, 'PREENCHIDO' | 'NAO_DECLARADO' | 'DESCONHECIDO' | 'SEM_MORADA_FIXA'>
  >('PREENCHIDO');
  const [newResidenceProvince, setNewResidenceProvince] = useState<string>(
    PROVINCES_DATA[operationalProvinceId]?.name || 'Huambo'
  );
  const [newResidenceMunicipality, setNewResidenceMunicipality] = useState('');
  const [newResidenceCommune, setNewResidenceCommune] = useState('');
  const [newNeighborhood, setNewNeighborhood] = useState('');
  const [newResidenceAddress, setNewResidenceAddress] = useState('');

  const [newContactStatus, setNewContactStatus] = useState<
    Extract<AdministrativeFieldStatus, 'PREENCHIDO' | 'NAO_DECLARADO' | 'DESCONHECIDO' | 'SEM_CONTACTO'>
  >('PREENCHIDO');
  const [newEmergencyName, setNewEmergencyName] = useState('');
  const [newEmergencyRel, setNewEmergencyRel] = useState('Mãe');
  const [newEmergencyPhone, setNewEmergencyPhone] = useState('');
  const [newSecEmergencyName, setNewSecEmergencyName] = useState('');
  const [newSecEmergencyRel, setNewSecEmergencyRel] = useState('Irmão/Irmã');
  const [newSecEmergencyPhone, setNewSecEmergencyPhone] = useState('');

  const [newPhotoDataUrl, setNewPhotoDataUrl] = useState('');
  const [newLeftProfilePhotoUrl, setNewLeftProfilePhotoUrl] = useState('');
  const [newRightProfilePhotoUrl, setNewRightProfilePhotoUrl] = useState('');
  const [newFingerprintCaptured, setNewFingerprintCaptured] = useState(false);
  const [newDistinguishingMarks, setNewDistinguishingMarks] = useState('');
  const [newVerifiedByName, setNewVerifiedByName] = useState(
    `${currentUser.profile.fullName}${currentUser.profile.badgeNumber ? ` (${currentUser.profile.badgeNumber})` : ''}`
  );
  const [newVerificationMethod, setNewVerificationMethod] = useState('Documento Físico (BI / Passaporte)');

  const [newEstablishmentId, setNewEstablishmentId] = useState(
    currentUser.assignments.assignedEstablishmentId ||
      provinceEstablishments[0]?.establishmentId ||
      ''
  );
  const [newPavilionId, setNewPavilionId] = useState('');
  const [newBlockId, setNewBlockId] = useState('');
  const [newCellId, setNewCellId] = useState('');
  const [newAllocationType, setNewAllocationType] = useState<'DEFINITIVA' | 'PROVISORIA'>('PROVISORIA');
  const [newProvisionalLocation, setNewProvisionalLocation] = useState('Triagem / Receção');
  const [newProvisionalReason, setNewProvisionalReason] = useState(
    'Receção e Observação inicial (aguarda afetação definitiva)'
  );

  // Grupo A (Lei n.º 8/08 Art. 13.º): Modalidade, Emissor, Família Delitiva, Contagem & Prazos
  const [newAdmissionModality, setNewAdmissionModality] =
    useState<AdmissionModality>('MANDADO_JUDICIAL_MP');
  const [newTitleValidationStatus, setNewTitleValidationStatus] =
    useState<LegitimatingTitleStatus>('VALIDO');
  const [newPenalClassificationStatus, setNewPenalClassificationStatus] =
    useState<PenalClassificationStatus>('CLASSIFICADA_CPA');
  const [newWarrantIssuerType, setNewWarrantIssuerType] = useState<WarrantIssuerType>('TRIBUNAL');
  const [newMandateIssueDate, setNewMandateIssueDate] = useState('');
  const [newCrimeFamily, setNewCrimeFamily] = useState<CrimeFamilyCode>('CONTRA_PATRIMONIO');
  const [newSentenceCountStartDate, setNewSentenceCountStartDate] = useState('');
  const [newPreventiveDetentionDeadline, setNewPreventiveDetentionDeadline] = useState('');
  const [newLegalPresentationDeadline, setNewLegalPresentationDeadline] = useState('');

  // Secção 2: Enquadramento Judicial (distinção rigorosa de situações e documentos)
  const [newIntakeFraming, setNewIntakeFraming] =
    useState<JudicialIntakeFraming>('DETIDO_PREVENTIVO');
  const [newPreventiveBasis, setNewPreventiveBasis] =
    useState<PreventiveDetentionBasis>('MANDADO_PRISAO_PREVENTIVA_JUIZ');
  const [newMandateNumber, setNewMandateNumber] = useState('');
  const [newSentenceAcordaoNumber, setNewSentenceAcordaoNumber] = useState('');
  const [newExecutionOrderNumber, setNewExecutionOrderNumber] = useState('');
  const [newSentenceDate, setNewSentenceDate] = useState('');
  const [newTransitDate, setNewTransitDate] = useState('');
  const [newExecutingCourtName, setNewExecutingCourtName] = useState('');
  const [newPenalRegime, setNewPenalRegime] = useState<'FECHADO' | 'SEMI_ABERTO' | 'ABERTO'>('FECHADO');
  const [newProcessNumber, setNewProcessNumber] = useState('');
  const [newCourt, setNewCourt] = useState('');
  const [newCrime, setNewCrime] = useState('');
  const [newPenalArticle, setNewPenalArticle] = useState('');
  const [selectedCpaCrimeOption, setSelectedCpaCrimeOption] =
    useState<CpaSelectableOption | null>(null);
  const [crimeBlockFilterEnabled, setCrimeBlockFilterEnabled] = useState(false);
  const [blockExceptionReason, setBlockExceptionReason] =
    useState<BlockCompatibilityExceptionReason | ''>('');
  const [blockExceptionJustification, setBlockExceptionJustification] = useState('');
  const [newSentenceYears, setNewSentenceYears] = useState(0);
  const [newSentenceMonths, setNewSentenceMonths] = useState(0);
  const [newAdmissionDate, setNewAdmissionDate] = useState(
    new Date().toISOString().split('T')[0]
  );

  // Momento Zero (Portaria/Receção) & Bloco A NEP (Art. 4.º–16.º & 89.º)
  const [physicalIntegrityStatus, setPhysicalIntegrityStatus] = useState<PhysicalIntegrityStatus | ''>('');
  const [integrityNotes, setIntegrityNotes] = useState('');
  const [medicalOriginCertNumber, setMedicalOriginCertNumber] = useState('');
  const [escortingOfficerName, setEscortingOfficerName] = useState('');
  const [escortingOfficerRank, setEscortingOfficerRank] = useState('');
  const [escortingOfficerOrgan, setEscortingOfficerOrgan] = useState('');
  const [originEntity, setOriginEntity] = useState('');
  const [portariaDocumentType, setPortariaDocumentType] = useState('');
  const [portariaDocumentNumber, setPortariaDocumentNumber] = useState('');
  const [warrantEndorsementStatus, setWarrantEndorsementStatus] =
    useState<WarrantEndorsementStatus>('PENDENTE');
  const [showOriginReturnDrawer, setShowOriginReturnDrawer] = useState(false);
  const [returnOriginOrderRef, setReturnOriginOrderRef] = useState('');
  const [returnOriginReason, setReturnOriginReason] = useState('');
  const [newDisposalAuthority, setNewDisposalAuthority] = useState('');
  const [newDetentionCategory, setNewDetentionCategory] =
    useState<DetentionLegalCategory>('DETIDO_PREVENTIVO');
  const [newHeightCm, setNewHeightCm] = useState('');
  const [newBuildType, setNewBuildType] = useState('');
  const [newEyeColor, setNewEyeColor] = useState('');
  const [newHairColor, setNewHairColor] = useState('');
  const [newDistinguishingMarksPhotoUrl, setNewDistinguishingMarksPhotoUrl] = useState('');
  const [newCriminalRecordRequested, setNewCriminalRecordRequested] = useState(true);
  const [newConsularNotificationSent, setNewConsularNotificationSent] = useState(false);
  const [newConsularMissionName, setNewConsularMissionName] = useState('');
  const [newFamilyNotifiedBy, setNewFamilyNotifiedBy] = useState<'RECLUSO' | 'DIRECAO'>('RECLUSO');

  // Grupo C: Check-in de Espólio & Valores (opcional no ingresso ou Etapa 2)
  const [newClothingItems, setNewClothingItems] = useState('');
  const [newPersonalObjects, setNewPersonalObjects] = useState('');
  const [newMobilePhones, setNewMobilePhones] = useState('');
  const [newCashAoa, setNewCashAoa] = useState('0');
  const [newPropertySigned, setNewPropertySigned] = useState(true);

  // Triagem Operacional Inicial (Sigilo Clínico Estrito — sem diagnósticos ou medicação na raiz)
  const [triageSuicideRisk, setTriageSuicideRisk] = useState(false);
  const [triageInfectiousRisk, setTriageInfectiousRisk] = useState(false);
  const [triageMobilityRestricted, setTriageMobilityRestricted] = useState(false);
  const [triageDietFlag, setTriageDietFlag] = useState('');
  const [triageAllergyFlag, setTriageAllergyFlag] = useState('');
  const [triageAllergyFoodDetail, setTriageAllergyFoodDetail] = useState('');
  const [triageReferralPriority, setTriageReferralPriority] =
    useState<ClinicalReferralPriority>('ROTINA_24H');
  const [triageConfidentialityAck, setTriageConfidentialityAck] = useState(false);

  // Campos atualizáveis na restauração da FUR (com trilha de auditoria)
  const [reentryUpdateNeighborhood, setReentryUpdateNeighborhood] = useState('');
  const [reentryUpdatePhone, setReentryUpdatePhone] = useState('');
  const [reentryUpdateBi, setReentryUpdateBi] = useState('');

  const [reentryReason, setReentryReason] = useState<
    Extract<
      AdmissionCycleEntryReason,
      | 'REINTERNAMENTO_APOS_LIBERTACAO'
      | 'NOVO_CRIME_NOVO_PROCESSO'
      | 'REVOGACAO_LIBERDADE_CONDICIONAL'
    >
  >('REINTERNAMENTO_APOS_LIBERTACAO');
  const [linkedParoleProcessId, setLinkedParoleProcessId] = useState('');
  const [revocationOrderNumber, setRevocationOrderNumber] = useState('');
  const [identityValidated, setIdentityValidated] = useState(false);
  const [judicialRecidivismDeclared, setJudicialRecidivismDeclared] = useState(false);
  const [judicialRecidivismSentenceRef, setJudicialRecidivismSentenceRef] = useState('');

  const selectedAdmissionEst = useMemo(
    () => provinceEstablishments.find((e) => e.establishmentId === newEstablishmentId),
    [provinceEstablishments, newEstablishmentId]
  );
  const admissionPavilions = selectedAdmissionEst?.pavilions || [];
  const selectedAdmPav = admissionPavilions.find((p) => p.pavilionId === newPavilionId);
  const admissionBlocks = selectedAdmPav?.blocks || [];
  const selectedAdmBlk = admissionBlocks.find((b) => b.blockId === newBlockId);
  const admissionCells = selectedAdmBlk?.cells || [];

  const birthProvinceEntry = useMemo(
    () => Object.values(PROVINCES_DATA).find((p) => p.name === newProvinceOfOrigin),
    [newProvinceOfOrigin]
  );
  const birthMunicipalities = birthProvinceEntry
    ? PROVINCE_MUNICIPALITIES[birthProvinceEntry.id as ProvinceId] || []
    : [];

  const residenceProvinceEntry = useMemo(
    () => Object.values(PROVINCES_DATA).find((p) => p.name === newResidenceProvince),
    [newResidenceProvince]
  );
  const residenceMunicipalities = residenceProvinceEntry
    ? PROVINCE_MUNICIPALITIES[residenceProvinceEntry.id as ProvinceId] || []
    : [];

  const previewAdmissionLegalStatus: Inmate['legal']['legalStatus'] =
    newIntakeFraming === 'CONDENADO_EXECUCAO_PENA' ||
    newIntakeFraming === 'REVOGACAO_LIBERDADE_CONDICIONAL'
      ? 'CONDENADO'
      : 'PREVENTIVO';
  const previewAdmissionGender: 'M' | 'F' = reentryInmate?.profile.gender || newGender;

  const previewAdmissionAgeEval = useMemo(
    () =>
      evaluateAdmissionAge({
        dateOfBirth: reentryInmate?.profile.dateOfBirth || newDateOfBirth,
        declaredAgeYears: newDeclaredAgeYears.trim() ? Number(newDeclaredAgeYears) : undefined,
        ageVerificationStatus: newAgeVerificationStatus,
        referenceDate: newAdmissionDate
      }),
    [
      reentryInmate?.profile.dateOfBirth,
      newDateOfBirth,
      newDeclaredAgeYears,
      newAgeVerificationStatus,
      newAdmissionDate
    ]
  );

  const allocationPreview = useMemo(
    () =>
      previewCellAllocationCompatibility(selectedAdmissionEst, {
        inmateId: reentryInmate?.inmateId || admissionLookupItem?.inmateId,
        gender: previewAdmissionGender,
        dateOfBirth: reentryInmate?.profile.dateOfBirth || newDateOfBirth || undefined,
        ageYears: previewAdmissionAgeEval.ageYears,
        legalStatus: previewAdmissionLegalStatus,
        allocationType: newAllocationType,
        isInitialTriage: true,
        provisionalLocationLabel: newProvisionalLocation,
        provisionalReason: newProvisionalReason,
        pavilionId: newPavilionId || undefined,
        blockId: newBlockId || undefined,
        cellId: newCellId || undefined
      }),
    [
      selectedAdmissionEst,
      reentryInmate?.inmateId,
      reentryInmate?.profile.dateOfBirth,
      admissionLookupItem?.inmateId,
      previewAdmissionGender,
      newDateOfBirth,
      previewAdmissionAgeEval.ageYears,
      previewAdmissionLegalStatus,
      newAllocationType,
      newProvisionalLocation,
      newProvisionalReason,
      newPavilionId,
      newBlockId,
      newCellId
    ]
  );

  const activeBlockFilterForCombobox =
    crimeBlockFilterEnabled && newAllocationType === 'DEFINITIVA' ? selectedAdmBlk : undefined;

  const crimeBlockCompatibility = useMemo(
    () =>
      evaluateBlockCrimeCompatibility({
        block: newAllocationType === 'DEFINITIVA' ? selectedAdmBlk : null,
        selectedOption: selectedCpaCrimeOption,
        freeTextCrime: newCrime,
        freeTextArticle: newPenalArticle,
        legacyCrimeFamily: newCrimeFamily,
      }),
    [
      newAllocationType,
      selectedAdmBlk,
      selectedCpaCrimeOption,
      newCrime,
      newPenalArticle,
      newCrimeFamily,
    ]
  );

  useEffect(() => {
    if (!selectedAdmissionEst && provinceEstablishments.length > 0) {
      setNewEstablishmentId(provinceEstablishments[0].establishmentId);
      return;
    }
    if (admissionPavilions.length === 0) {
      if (newPavilionId) setNewPavilionId('');
      if (newBlockId) setNewBlockId('');
      if (newCellId) setNewCellId('');
      return;
    }
    if (!admissionPavilions.some((p) => p.pavilionId === newPavilionId)) {
      const firstPav = admissionPavilions[0];
      const firstBlk = firstPav.blocks?.[0];
      const firstFreeCell =
        firstBlk?.cells?.find((c) => getCellFreeSpots(c) > 0) || firstBlk?.cells?.[0];
      setNewPavilionId(firstPav.pavilionId);
      setNewBlockId(firstBlk?.blockId || '');
      setNewCellId(firstFreeCell?.cellId || '');
      return;
    }
    if (admissionBlocks.length > 0 && !admissionBlocks.some((b) => b.blockId === newBlockId)) {
      const firstBlk = admissionBlocks[0];
      const firstFreeCell =
        firstBlk.cells?.find((c) => getCellFreeSpots(c) > 0) || firstBlk.cells?.[0];
      setNewBlockId(firstBlk.blockId);
      setNewCellId(firstFreeCell?.cellId || '');
      return;
    }
    if (admissionCells.length > 0 && !admissionCells.some((c) => c.cellId === newCellId)) {
      const firstFreeCell =
        admissionCells.find((c) => getCellFreeSpots(c) > 0) || admissionCells[0];
      setNewCellId(firstFreeCell?.cellId || '');
    }
  }, [
    selectedAdmissionEst,
    provinceEstablishments,
    admissionPavilions,
    admissionBlocks,
    admissionCells,
    newPavilionId,
    newBlockId,
    newCellId
  ]);

  // Form saída / despacho / passe / evasão / óbito (NEP)
  const [exitSelectedItem, setExitSelectedItem] = useState<NationalInmateIndexItem | null>(null);
  const [exitHydratedInmate, setExitHydratedInmate] = useState<Inmate | null>(null);
  const [exitInmateProcesses, setExitInmateProcesses] = useState<JudicialProcess[]>([]);
  const [exitModality, setExitModality] = useState<ExitModality | ''>(initialExitModality || '');
  const [exitDocNumber, setExitDocNumber] = useState('');
  const [exitAuthority, setExitAuthority] = useState('');
  const [exitReturnDueAt, setExitReturnDueAt] = useState('');
  const [exitDestAddress, setExitDestAddress] = useState('');
  const [keepProcessActiveOnProvisional, setKeepProcessActiveOnProvisional] = useState(false);
  const [exitDate, setExitDate] = useState(new Date().toISOString().split('T')[0]);
  const [exitNotes, setExitNotes] = useState('');
  const [approvedByDirector, setApprovedByDirector] = useState(false);

  // Licenças de Saída (Lei n.º 8/08, Art. 72.º–76.º)
  const [licenseData, setLicenseData] = useState<ExitLicenseRequestData>(() =>
    buildDefaultExitLicenseData(operationalProvinceId, currentUser.profile.fullName)
  );
  const [licenseValidation, setLicenseValidation] = useState<ExitLicenseValidationResult | null>(null);
  const [printLicenseTarget, setPrintLicenseTarget] = useState<{
    inmate: Inmate;
    pass: ExtrapenalPassInfo;
  } | null>(null);
  const [pendingRejectionReasons, setPendingRejectionReasons] = useState<Record<string, string>>({});
  const [revokeTargetInmateId, setRevokeTargetInmateId] = useState<string | null>(null);
  const [revokeEscapeReason, setRevokeEscapeReason] = useState('');
  const [revokeBanDays, setRevokeBanDays] = useState('180');

  // Campos NEP Solturas (Cadeia a Cadeia, Mandado Autenticado, Checklist, SME, Indulto)
  const [extinguishProcessId, setExtinguishProcessId] = useState('');
  const [chainNextProcess, setChainNextProcess] = useState(false);
  const [warrantSignedAndStamped, setWarrantSignedAndStamped] = useState(true);
  const [warrantAttachmentRef, setWarrantAttachmentRef] = useState('');
  const [excessPreventiveDeclared, setExcessPreventiveDeclared] = useState(false);
  const [legalDiplomaRef, setLegalDiplomaRef] = useState('');
  const [smeHandoverUnit, setSmeHandoverUnit] = useState('');
  const [smeDeliveryOfficer, setSmeDeliveryOfficer] = useState('');
  const [orderIssueDate, setOrderIssueDate] = useState(new Date().toISOString().split('T')[0]);
  const [portariaBiometricVerified, setPortariaBiometricVerified] = useState(true);
  const [propertyReturnSigned, setPropertyReturnSigned] = useState(true);
  const [peculioBalanceAoa, setPeculioBalanceAoa] = useState('0');
  const [peculioClosedAndDelivered, setPeculioClosedAndDelivered] = useState(true);
  const [stateUniformReturned, setStateUniformReturned] = useState(true);

  // Campos NEP Evasão
  const [escapeMode, setEscapeMode] = useState<EscapeModality>('INTERIOR_ESTABELECIMENTO');
  const [escapeOccurredAt, setEscapeOccurredAt] = useState(new Date().toISOString().slice(0, 16));
  const [escapeExactLocation, setEscapeExactLocation] = useState('');
  const [escapeCircumstances, setEscapeCircumstances] = useState('');
  const [escapeDutyOfficers, setEscapeDutyOfficers] = useState('');
  const [escapeToleranceConfirmed, setEscapeToleranceConfirmed] = useState(false);

  // Campos NEP Óbito (Split Saúde vs Controlo Penal)
  const [exitDeathCause, setExitDeathCause] = useState<DeathApparentCause>('MORTE_NATURAL');
  const [exitDeathDateTime, setExitDeathDateTime] = useState(new Date().toISOString().slice(0, 16));
  const [exitDeathLocType, setExitDeathLocType] = useState<
    'ESTABELECIMENTO_PRISIONAL' | 'HOSPITAL_EXTERNO'
  >('ESTABELECIMENTO_PRISIONAL');
  const [exitDeathLocDetail, setExitDeathLocDetail] = useState('');
  const [exitDeathDoctorOrder, setExitDeathDoctorOrder] = useState('OM-AO-');
  const [exitDeathHealthUnit, setExitDeathHealthUnit] = useState('Posto Médico do Estabelecimento');
  const [exitDeathProlongedHospital, setExitDeathProlongedHospital] = useState(false);
  const [exitDeathAutopsyRef, setExitDeathAutopsyRef] = useState('');

  useEffect(() => {
    if (presetExitTransferInmate) {
      setActiveTab('transfers');
      setTransferPresetOverride(presetExitTransferInmate);
      return;
    }
    if (initialTab) setActiveTab(initialTab);
    setExitModality(initialExitModality || '');
  }, [initialTab, initialExitModality, presetExitTransferInmate]);

  // Form recaptura (21 províncias — Blocos A, B, C + Liquidação Penal)
  const [recapSelectedItem, setRecapSelectedItem] = useState<NationalInmateIndexItem | null>(null);
  const [recapHydratedInmate, setRecapHydratedInmate] = useState<Inmate | null>(null);
  const [recapInmateProcesses, setRecapInmateProcesses] = useState<JudicialProcess[]>([]);
  const [recapTargetEstId, setRecapTargetEstId] = useState(
    currentUser.assignments.assignedEstablishmentId ||
      provinceEstablishments[0]?.establishmentId ||
      ''
  );
  const [recapReentryMode, setRecapReentryMode] = useState<RecaptureReentryMode>('CAPTURA_FORCA');
  const [recapCapturedAt, setRecapCapturedAt] = useState(() => new Date().toISOString().slice(0, 16));
  const [recapCaptureProvince, setRecapCaptureProvince] = useState(
    PROVINCES_DATA[operationalProvinceId]?.name || operationalProvinceId
  );
  const [recapCaptureMunicipality, setRecapCaptureMunicipality] = useState('');
  const [recapCapturingOrgan, setRecapCapturingOrgan] =
    useState<RecaptureCapturingOrgan>('POLICIA_NACIONAL');
  const [recapDoc, setRecapDoc] = useState('');
  const [recapEscort, setRecapEscort] = useState('');
  const [recapAttachmentRef, setRecapAttachmentRef] = useState('');
  const [recapCommittedNewCrime, setRecapCommittedNewCrime] = useState(false);
  const [recapNewProcNumber, setRecapNewProcNumber] = useState('');
  const [recapNewProcCourt, setRecapNewProcCourt] = useState('');
  const [recapNewProcCrime, setRecapNewProcCrime] = useState('');
  const [recapNewProcWarrantRef, setRecapNewProcWarrantRef] = useState('');
  const [recapPersonalSearchCompleted, setRecapPersonalSearchCompleted] = useState(false);
  const [recapSeizedPropertySummary, setRecapSeizedPropertySummary] =
    useState('Sem bens apreendidos');
  const [recapMedicalExamCompleted, setRecapMedicalExamCompleted] = useState(false);
  const [recapInjuriesDetected, setRecapInjuriesDetected] = useState(false);
  const [recapMedicalReportNumber, setRecapMedicalReportNumber] = useState('');
  const [recapMedicalFindings, setRecapMedicalFindings] = useState(
    'Sem lesões visíveis à inspeção clínica'
  );
  const [recapDisciplinaryCaseRef, setRecapDisciplinaryCaseRef] = useState(
    () => `PD-EVA-${new Date().getUTCFullYear()}-${String(Date.now()).slice(-4)}`
  );
  const [recapRegimePlaced, setRecapRegimePlaced] = useState<'FECHADO' | 'OBSERVACAO_SEGURANCA'>(
    'OBSERVACAO_SEGURANCA'
  );
  const [recapLicenseBlockedUntilCouncil, setRecapLicenseBlockedUntilCouncil] = useState(true);
  const [recapIdentityValidated, setRecapIdentityValidated] = useState(false);
  const [recaptureDocsBundle, setRecaptureDocsBundle] = useState<RecaptureDocumentsBundle | null>(
    null
  );
  const [lastRecapDocsArchive, setLastRecapDocsArchive] = useState<RecaptureDocumentsBundle | null>(
    null
  );

  // Form passes extrapenais / licenças de saída
  const [passSelectedItem, setPassSelectedItem] = useState<NationalInmateIndexItem | null>(null);
  const [passHydratedInmate, setPassHydratedInmate] = useState<Inmate | null>(null);
  const [passOutcome, setPassOutcome] = useState<
    'NO_PRAZO' | 'ATRASO_JUSTIFICADO' | 'APRESENTACAO_VOLUNTARIA' | 'CAPTURA'
  >('NO_PRAZO');
  const [passTargetEstId, setPassTargetEstId] = useState(
    currentUser.assignments.assignedEstablishmentId ||
      provinceEstablishments[0]?.establishmentId ||
      ''
  );

  useEffect(() => {
    if (
      provinceEstablishments.length > 0 &&
      (!recapTargetEstId || !provinceEstablishments.some((e) => e.establishmentId === recapTargetEstId))
    ) {
      setRecapTargetEstId(provinceEstablishments[0].establishmentId);
    }
    if (
      provinceEstablishments.length > 0 &&
      (!passTargetEstId || !provinceEstablishments.some((e) => e.establishmentId === passTargetEstId))
    ) {
      setPassTargetEstId(provinceEstablishments[0].establishmentId);
    }
  }, [provinceEstablishments, recapTargetEstId, passTargetEstId]);
  const [passDoc, setPassDoc] = useState('');
  const [passAuthority, setPassAuthority] = useState('');
  const [passIdentityValidated, setPassIdentityValidated] = useState(false);
  const [passJustReason, setPassJustReason] = useState('');
  const [passJustProofRef, setPassJustProofRef] = useState('');
  const [passDirectorApproved, setPassDirectorApproved] = useState(false);
  const [passNewProcNumber, setPassNewProcNumber] = useState('');
  const [passNewProcCourt, setPassNewProcCourt] = useState('');
  const [passNewProcCrime, setPassNewProcCrime] = useState('');

  useEffect(() => {
    if (!presetExitTransferInmate) return;
    setExitSelectedItem(presetExitTransferInmate);
    if (!apiActive) return;
    let cancelled = false;
    fetchInmateByIdViaApi(presetExitTransferInmate.inmateId)
      .then((res) => {
        if (!cancelled) setExitHydratedInmate(res.inmate);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [presetExitTransferInmate, apiActive]);

  const selectedModalityMeta = EXIT_MODALITIES.find((m) => m.id === exitModality);
  const exitInmateId = exitSelectedItem?.inmateId || '';
  const selectedExitInmate: Inmate | undefined =
    exitHydratedInmate && exitHydratedInmate.inmateId === exitInmateId
      ? exitHydratedInmate
      : allInmates.find((i) => i.inmateId === exitInmateId);

  const resolveExitFurEvent = (
    inmate: Inmate | undefined,
    modality: ExitModality | ''
  ): FurEvent | null => {
    if (!modality) return null;
    if (modality === 'PASSE_EXTRAPENAL') return 'SAIR_LICENCA';
    if (modality === 'TRANSFERENCIA') return 'SAIR_TRANSFERENCIA';
    if (modality === 'OBITO') return 'REGISTAR_OBITO';
    if (modality === 'EVASAO') {
      const custody = inmate ? resolveCustodyFromInmate(inmate) : 'ATIVO_NA_UNIDADE';
      if (custody === 'EM_PASSE_EXTRAPENAL' || custody === 'NAO_RETORNADO_PASSE') {
        return 'CONVERTER_EVASAO';
      }
      if (
        custody === 'EM_DILIGENCIA_EXTERNA' ||
        custody === 'HOSPITALIZADO_EXTERNO' ||
        custody === 'EM_ATIVIDADE_PRODUTIVA_EXTERNA' ||
        custody === 'EM_TRANSITO_TRANSFERENCIA'
      ) {
        return 'EVADIR_PERCURSO';
      }
      return 'REGISTAR_EVASAO';
    }
    return 'EXECUTAR_SOLTURA';
  };

  const selectedPassInmate: Inmate | undefined =
    passHydratedInmate && passHydratedInmate.inmateId === passSelectedItem?.inmateId
      ? passHydratedInmate
      : allInmates.find((i) => i.inmateId === passSelectedItem?.inmateId);

  const selectedRecapInmate: Inmate | undefined =
    recapHydratedInmate && recapHydratedInmate.inmateId === recapSelectedItem?.inmateId
      ? recapHydratedInmate
      : allInmates.find((i) => i.inmateId === recapSelectedItem?.inmateId);

  const recapIsTransferReentry = Boolean(
    selectedRecapInmate &&
      (recapTargetEstId !== selectedRecapInmate.establishmentId ||
        operationalProvinceId !== selectedRecapInmate.provinceId)
  );

  const recapStructuredDraft: Partial<RecaptureStructuredPayload> = useMemo(
    () => ({
      reentryMode: recapReentryMode,
      capturedAt: recapCapturedAt,
      captureProvince: recapCaptureProvince.trim(),
      captureMunicipality: recapCaptureMunicipality.trim(),
      capturingOrgan: recapCapturingOrgan,
      escortOfficer: recapEscort.trim(),
      documentNumber: recapDoc.trim(),
      attachmentRef: recapAttachmentRef.trim(),
      committedNewCrime: recapCommittedNewCrime,
      ...(recapCommittedNewCrime
        ? {
            newCrimeProcessNumber: recapNewProcNumber.trim(),
            newCrimeCourt: recapNewProcCourt.trim(),
            newCrimeCategory: recapNewProcCrime.trim(),
            newCrimePreventiveWarrantRef: recapNewProcWarrantRef.trim()
          }
        : {}),
      isTransferReentry: recapIsTransferReentry,
      originEscapeEstablishmentId: selectedRecapInmate?.establishmentId,
      personalSearchCompleted: recapPersonalSearchCompleted,
      seizedPropertySummary: recapSeizedPropertySummary.trim(),
      medicalExamCompleted: recapMedicalExamCompleted,
      injuriesDetected: recapInjuriesDetected,
      medicalReportNumber: recapMedicalReportNumber.trim(),
      medicalFindings: recapMedicalFindings.trim(),
      disciplinaryCaseRef: recapDisciplinaryCaseRef.trim(),
      regimePlaced: recapRegimePlaced,
      licenseBlockedUntilCouncilDecision: recapLicenseBlockedUntilCouncil
    }),
    [
      recapReentryMode,
      recapCapturedAt,
      recapCaptureProvince,
      recapCaptureMunicipality,
      recapCapturingOrgan,
      recapEscort,
      recapDoc,
      recapAttachmentRef,
      recapCommittedNewCrime,
      recapNewProcNumber,
      recapNewProcCourt,
      recapNewProcCrime,
      recapNewProcWarrantRef,
      recapIsTransferReentry,
      selectedRecapInmate?.establishmentId,
      recapPersonalSearchCompleted,
      recapSeizedPropertySummary,
      recapMedicalExamCompleted,
      recapInjuriesDetected,
      recapMedicalReportNumber,
      recapMedicalFindings,
      recapDisciplinaryCaseRef,
      recapRegimePlaced,
      recapLicenseBlockedUntilCouncil
    ]
  );

  const recapValidation = useMemo(() => {
    if (!selectedRecapInmate) return null;
    return validateRecapturePayload(selectedRecapInmate, operationalProvinceId, recapTargetEstId, {
      ...recapStructuredDraft,
      identityValidated: recapIdentityValidated
    });
  }, [
    selectedRecapInmate,
    operationalProvinceId,
    recapTargetEstId,
    recapStructuredDraft,
    recapIdentityValidated
  ]);

  const recapLiquidationPreview = useMemo(() => {
    if (!selectedRecapInmate) return null;
    const procs =
      recapInmateProcesses.length > 0
        ? recapInmateProcesses
        : pnapStore.getProcessesForInmateOffline(selectedRecapInmate.inmateId);
    const escapeDateIso = resolveEscapeDateForInmate(selectedRecapInmate);
    return calculatePenaltyLiquidationOnRecapture(
      selectedRecapInmate,
      procs,
      escapeDateIso,
      recapCapturedAt || new Date().toISOString(),
      currentUser.profile.fullName
    );
  }, [selectedRecapInmate, recapInmateProcesses, recapCapturedAt, currentUser.profile.fullName]);

  const isDirectorOrAbove =
    currentUser.assignments.role === 'CENTRAL_ADMIN' ||
    currentUser.assignments.role === 'PROVINCIAL_COMMAND' ||
    currentUser.assignments.role === 'ESTABLISHMENT_DIRECTOR';

  const applyPrecheckState = (res: InmatePrecheckResult, fallbackItem?: NationalInmateIndexItem) => {
    setPrecheckResult(res);
    setReentryInmate(res.inmate || null);
    if (res.found && res.inmate && !fallbackItem) {
      const estList = pnapStore.getEstablishments(res.inmate.provinceId);
      const estName =
        estList.find((e) => e.establishmentId === res.inmate!.establishmentId)?.name ||
        res.inmate.establishmentId;
      const provName = PROVINCES_DATA[res.inmate.provinceId]?.name || res.inmate.provinceId;
      setAdmissionLookupItem(inmateToNationalIndexItem(res.inmate, estName, provName));
    }
    if (res.recommendedFlow === 'REVOKE_PAROLE_OR_NEW_CRIME') {
      setReentryReason('REVOGACAO_LIBERDADE_CONDICIONAL');
      setLinkedParoleProcessId(res.paroleSuspendedProcesses[0]?.processId || '');
    } else {
      setReentryReason('REINTERNAMENTO_APOS_LIBERTACAO');
      setLinkedParoleProcessId('');
    }
    setRevocationOrderNumber('');
    setIdentityValidated(false);
    setJudicialRecidivismDeclared(false);
    setJudicialRecidivismSentenceRef('');
    setReentryUpdateNeighborhood(res.inmate?.profile.neighborhood || fallbackItem?.neighborhood || '');
    setReentryUpdatePhone(
      res.inmate?.profile.emergencyContact?.phone || fallbackItem?.emergencyPhone || ''
    );
    setReentryUpdateBi(res.inmate?.profile.biNumber || fallbackItem?.biNumber || '');
  };

  const handleSelectAdmissionMatch = async (item: NationalInmateIndexItem) => {
    setAdmissionLookupItem(item);
    setFeedback(null);
    setShowNewPersonForm(false);

    if (apiActive) {
      setBusy(true);
      try {
        const res = await precheckInmateViaApi({ inmateId: item.inmateId });
        applyPrecheckState(res, item);
      } catch (err) {
        setFeedback({
          type: 'err',
          text: err instanceof Error ? err.message : 'Erro na consulta nacional prévia.'
        });
        setPrecheckResult(null);
        setReentryInmate(null);
      } finally {
        setBusy(false);
      }
    } else {
      const res = pnapStore.precheckInmateOffline(currentUser, { inmateId: item.inmateId });
      applyPrecheckState(res, item);
    }
  };

  const handleSelectExitInmate = async (item: NationalInmateIndexItem) => {
    setExitSelectedItem(item);
    setFeedback(null);
    setConflictRefreshNeeded(false);
    setChainNextProcess(false);
    setLicenseData((prev) => ({
      ...prev,
      destProvinceId: item.provinceId
    }));
    if (apiActive) {
      try {
        const [inmRes, procRes] = await Promise.all([
          fetchInmateByIdViaApi(item.inmateId, 'reentry'),
          fetchInmateProcessesViaApi(item.inmateId).catch(() => ({ inmateId: item.inmateId, processes: [] }))
        ]);
        setExitHydratedInmate(inmRes.inmate);
        pnapStore.upsertLiveInmate(inmRes.inmate);
        setExitInmateProcesses(procRes.processes || []);
        const firstActive = (procRes.processes || []).find((p) => p.isActive && p.legalStatus !== 'EXTINTO');
        setExtinguishProcessId(firstActive?.processId || '');
      } catch (err) {
        setFeedback({
          type: 'err',
          text: err instanceof Error ? err.message : 'Erro ao carregar versão atual da FUR.'
        });
      }
    } else {
      const procs = pnapStore.getProcessesForInmateOffline(item.inmateId);
      setExitInmateProcesses(procs);
      const firstActive = procs.find((p) => p.isActive && p.legalStatus !== 'EXTINTO');
      setExtinguishProcessId(firstActive?.processId || '');
    }
  };

  const handleSelectRecapInmate = async (item: NationalInmateIndexItem) => {
    setRecapSelectedItem(item);
    setRecapIdentityValidated(false);
    setRecapDisciplinaryCaseRef(
      `PD-EVA-${new Date().getUTCFullYear()}-${String(Date.now()).slice(-4)}`
    );
    setFeedback(null);
    setConflictRefreshNeeded(false);
    if (apiActive) {
      try {
        const [inmRes, procRes] = await Promise.all([
          fetchInmateByIdViaApi(item.inmateId, 'reentry'),
          fetchInmateProcessesViaApi(item.inmateId).catch(() => ({
            inmateId: item.inmateId,
            processes: []
          }))
        ]);
        setRecapHydratedInmate(inmRes.inmate);
        pnapStore.upsertLiveInmate(inmRes.inmate);
        setRecapInmateProcesses(procRes.processes || []);
      } catch (err) {
        setFeedback({
          type: 'err',
          text: err instanceof Error ? err.message : 'Erro ao carregar FUR do evadido.'
        });
      }
    } else {
      setRecapInmateProcesses(pnapStore.getProcessesForInmateOffline(item.inmateId));
    }
  };

  const handleSelectPassInmate = async (item: NationalInmateIndexItem) => {
    setPassSelectedItem(item);
    setPassIdentityValidated(false);
    setPassJustReason('');
    setPassJustProofRef('');
    setPassDirectorApproved(false);
    const st = resolveIndexCustodyState(item);
    setPassOutcome(st === 'NAO_RETORNADO_PASSE' ? 'CAPTURA' : 'NO_PRAZO');
    setFeedback(null);
    setConflictRefreshNeeded(false);
    if (apiActive) {
      try {
        const res = await fetchInmateByIdViaApi(item.inmateId, 'reentry');
        setPassHydratedInmate(res.inmate);
        pnapStore.upsertLiveInmate(res.inmate);
      } catch (err) {
        setFeedback({
          type: 'err',
          text: err instanceof Error ? err.message : 'Erro ao carregar FUR do passe extrapenal.'
        });
      }
    }
  };

  const handleRefreshProvinceData = async () => {
    if (!apiActive) return;
    setBusy(true);
    try {
      const [inmRes, trfRes, admRes, relRes] = await Promise.all([
        fetchProvinceInmatesViaApi(provinceId),
        fetchTransfersViaApi(),
        fetchAdmissionsViaApi(),
        fetchReleasesViaApi()
      ]);
      pnapStore.syncLiveInmates(provinceId, inmRes.inmates);
      pnapStore.syncLiveTransfers(trfRes.transfers);
      pnapStore.syncLiveAdmissions(admRes.admissions);
      pnapStore.syncLiveReleases(relRes.releases);
      if (exitInmateId) {
        const latestExit = await fetchInmateByIdViaApi(exitInmateId).catch(() => null);
        if (latestExit?.inmate) setExitHydratedInmate(latestExit.inmate);
      }
      if (recapSelectedItem?.inmateId) {
        const latestRecap = await fetchInmateByIdViaApi(recapSelectedItem.inmateId).catch(() => null);
        if (latestRecap?.inmate) setRecapHydratedInmate(latestRecap.inmate);
      }
      setConflictRefreshNeeded(false);
      setFeedback({ type: 'ok', text: 'Fichas recarregadas com a versão mais recente do servidor.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Falha ao sincronizar fichas.'
      });
    } finally {
      setBusy(false);
    }
  };

  const resetAdmissionForms = () => {
    admissionOpIdRef.current = null;
    juvenileOpIdRef.current = null;
    returnOriginOpIdRef.current = null;
    setAdmissionLookupItem(null);
    setPrecheckResult(null);
    setReentryInmate(null);
    setShowNewPersonForm(false);
    setDismissedHomonymIds([]);
    setNewName('');
    setNewOtherNames('');
    setNewMatricula('');
    setNewIdDocType('BI');
    setNewBiNumber('');
    setNewIdDocValidity('');
    setNewNoDocumentReason('');
    setNewProvisionalVerificationMethod('');
    setNewDateOfBirth('');
    setNewDeclaredAgeYears('');
    setNewAgeVerificationStatus('CONFIRMADA');
    setNewNationality('Angolana');
    setNewMaritalStatus('SOLTEIRO');
    setNewProfession('');
    setNewEducationLevel('II_CICLO_MEDIO');
    setNewBirthMunicipality('');
    setNewBirthCommune('');
    setNewBirthCountryOrDetail('');
    setNewFiliationStatus('PREENCHIDO');
    setNewFatherName('');
    setNewMotherName('');
    setNewResidenceStatus('PREENCHIDO');
    setNewResidenceProvince(PROVINCES_DATA[operationalProvinceId]?.name || 'Huambo');
    setNewResidenceMunicipality('');
    setNewResidenceCommune('');
    setNewNeighborhood('');
    setNewResidenceAddress('');
    setNewContactStatus('PREENCHIDO');
    setNewEmergencyName('');
    setNewEmergencyRel('Mãe');
    setNewEmergencyPhone('');
    setNewSecEmergencyName('');
    setNewSecEmergencyRel('Irmão/Irmã');
    setNewSecEmergencyPhone('');
    setNewPhotoDataUrl('');
    setNewLeftProfilePhotoUrl('');
    setNewRightProfilePhotoUrl('');
    setNewFingerprintCaptured(false);
    setNewDistinguishingMarks('');
    setNewVerifiedByName(
      `${currentUser.profile.fullName}${currentUser.profile.badgeNumber ? ` (${currentUser.profile.badgeNumber})` : ''}`
    );
    setNewVerificationMethod('Documento Físico (BI / Passaporte)');
    setNewPavilionId(admissionPavilions[0]?.pavilionId || '');
    setNewBlockId(admissionPavilions[0]?.blocks?.[0]?.blockId || '');
    setNewCellId(admissionPavilions[0]?.blocks?.[0]?.cells?.[0]?.cellId || '');
    setNewAllocationType('PROVISORIA');
    setNewProvisionalLocation('Triagem / Receção');
    setNewProvisionalReason('Receção e Observação inicial (aguarda afetação definitiva)');
    setNewAdmissionModality('MANDADO_JUDICIAL_MP');
    setNewTitleValidationStatus('VALIDO');
    setNewPenalClassificationStatus('CLASSIFICADA_CPA');
    setNewWarrantIssuerType('TRIBUNAL');
    setNewMandateIssueDate('');
    setNewCrimeFamily('CONTRA_PATRIMONIO');
    setNewSentenceCountStartDate('');
    setNewPreventiveDetentionDeadline('');
    setNewLegalPresentationDeadline('');
    setNewIntakeFraming('DETIDO_PREVENTIVO');
    setNewPreventiveBasis('MANDADO_PRISAO_PREVENTIVA_JUIZ');
    setNewMandateNumber('');
    setNewSentenceAcordaoNumber('');
    setNewExecutionOrderNumber('');
    setNewSentenceDate('');
    setNewTransitDate('');
    setNewExecutingCourtName('');
    setNewPenalRegime('FECHADO');
    setNewProcessNumber('');
    setNewCourt('');
    setNewCrime('');
    setNewPenalArticle('');
    setSelectedCpaCrimeOption(null);
    setCrimeBlockFilterEnabled(true);
    setBlockExceptionReason('');
    setBlockExceptionJustification('');
    setNewSentenceYears(0);
    setNewSentenceMonths(0);
    setNewClothingItems('');
    setNewPersonalObjects('');
    setNewMobilePhones('');
    setNewCashAoa('0');
    setNewPropertySigned(true);
    setPhysicalIntegrityStatus('');
    setIntegrityNotes('');
    setMedicalOriginCertNumber('');
    setEscortingOfficerName('');
    setEscortingOfficerRank('');
    setEscortingOfficerOrgan('');
    setOriginEntity('');
    setPortariaDocumentType('');
    setPortariaDocumentNumber('');
    setWarrantEndorsementStatus('PENDENTE');
    setShowOriginReturnDrawer(false);
    setReturnOriginOrderRef('');
    setReturnOriginReason('');
    setNewDisposalAuthority('');
    setNewDetentionCategory('DETIDO_PREVENTIVO');
    setNewHeightCm('');
    setNewBuildType('');
    setNewEyeColor('');
    setNewHairColor('');
    setNewDistinguishingMarksPhotoUrl('');
    setNewCriminalRecordRequested(true);
    setNewConsularNotificationSent(false);
    setNewConsularMissionName('');
    setNewFamilyNotifiedBy('RECLUSO');
    setTriageSuicideRisk(false);
    setTriageInfectiousRisk(false);
    setTriageMobilityRestricted(false);
    setTriageDietFlag('');
    setTriageAllergyFlag('');
    setTriageAllergyFoodDetail('');
    setTriageReferralPriority('ROTINA_24H');
    setTriageConfidentialityAck(false);
    setReentryUpdateNeighborhood('');
    setReentryUpdatePhone('');
    setReentryUpdateBi('');
    setReentryReason('REINTERNAMENTO_APOS_LIBERTACAO');
    setLinkedParoleProcessId('');
    setRevocationOrderNumber('');
    setIdentityValidated(false);
    setJudicialRecidivismDeclared(false);
    setJudicialRecidivismSentenceRef('');
    admissionOpIdRef.current = null;
    juvenileOpIdRef.current = null;
  };

  const handleInstitutionalPhotoUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'front' | 'left' | 'right' | 'marks' = 'front'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 180;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const scale = Math.max(size / img.width, size / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
        const outUrl = canvas.toDataURL('image/jpeg', 0.72);
        if (target === 'left') setNewLeftProfilePhotoUrl(outUrl);
        else if (target === 'right') setNewRightProfilePhotoUrl(outUrl);
        else if (target === 'marks') setNewDistinguishingMarksPhotoUrl(outUrl);
        else setNewPhotoDataUrl(outUrl);
      };
      if (typeof reader.result === 'string') img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  const buildInlinePortrait = (fullName: string) => {
    const parts = fullName.trim().split(/\s+/);
    const initials = `${parts[0]?.[0] || 'R'}${parts[parts.length - 1]?.[0] || 'P'}`.toUpperCase();
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><rect width="120" height="120" rx="18" fill="#0b192c"/><circle cx="60" cy="60" r="48" fill="#1d4ed8" fill-opacity="0.22" stroke="#1d4ed8" stroke-width="2"/><text x="60" y="68" text-anchor="middle" font-family="ui-sans-serif, system-ui, sans-serif" font-size="34" font-weight="700" fill="#e2e8f0">${initials}</text></svg>`;
    return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  };

  const handleRegisterOriginReturn = async () => {
    const estId = newEstablishmentId || provinceEstablishments[0]?.establishmentId || '';
    const candidateName =
      reentryInmate?.profile.fullName || admissionLookupItem?.fullName || newName.trim();
    if (
      !candidateName ||
      !returnOriginOrderRef.trim() ||
      !escortingOfficerName.trim() ||
      !returnOriginReason.trim()
    ) {
      setFeedback({
        type: 'err',
        text: 'Para devolução à procedência informe Nome do conduzido, Agente Condutor, Ref. Despacho do Diretor e Motivo formal da devolução.'
      });
      return;
    }

    const opId = getStableReturnOriginOpId();
    const payload = {
      operationId: opId,
      provinceId: operationalProvinceId,
      establishmentId: estId,
      fullName: candidateName,
      matricula: reentryInmate?.profile.matricula || admissionLookupItem?.matricula || undefined,
      mandateNumber:
        newMandateNumber.trim() ||
        newExecutionOrderNumber.trim() ||
        newSentenceAcordaoNumber.trim() ||
        'N/D',
      courtName: newCourt.trim() || 'Autoridade Condutora',
      escortingOfficerName: escortingOfficerName.trim(),
      escortingOfficerRank: escortingOfficerRank.trim() || undefined,
      escortingOfficerOrgan: escortingOfficerOrgan.trim() || undefined,
      originEntity: originEntity.trim() || escortingOfficerOrgan.trim() || undefined,
      directorReturnOrderRef: returnOriginOrderRef.trim(),
      returnReason: returnOriginReason.trim(),
      ...(physicalIntegrityStatus ? { integrityStatus: physicalIntegrityStatus } : {}),
      ...(integrityNotes.trim() ? { integrityNotes: integrityNotes.trim() } : {})
    };

    if (!apiActive) {
      const res = pnapStore.registerOriginReturnAdmissionOffline(currentUser, payload);
      setFeedback({ type: res.success ? 'ok' : 'err', text: res.message });
      if (res.success) {
        resetAdmissionForms();
        setActiveTab('admissions');
      }
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      const res = await registerOriginReturnAdmissionViaApi(payload);
      const contract = validateOfflineMutationResponseContract(
        'RETURN_ORIGIN',
        opId,
        res
      );
      if (!contract.valid) {
        throw new ApiClientError(
          422,
          contract.code || 'INVALID_SERVER_CONFIRMATION',
          contract.message || 'Confirmação inválida do servidor para devolução.'
        );
      }
      pnapStore.upsertLiveAdmission(res.admission);
      pnapStore.markOfflineOperationSynced(opId, {
        admissionId: contract.admissionId || res.admission.admissionId
      });
      setFeedback({
        type: 'ok',
        text: `Devolução à procedência registada (${res.admission.integrityCheck?.directorReturnOrderRef || returnOriginOrderRef}).`
      });
      resetAdmissionForms();
      setActiveTab('admissions');
    } catch (err) {
      const outcome = pnapStore.recordApiMutationOutcomeFailure({
        uid: currentUser.uid,
        operationId: opId,
        operationType: 'RETURN_ORIGIN',
        targetId: `${operationalProvinceId}:${estId}`,
        summaryLabel: buildNonPiiOfflineSummaryLabel('RETURN_ORIGIN', {
          provinceId: operationalProvinceId,
          orderRef: returnOriginOrderRef.trim()
        }),
        requestPayload: {
          kind: 'RETURN_ORIGIN',
          body: payload as unknown as Record<string, unknown>
        },
        error: err
      });
      if (outcome.kind === 'TRANSIENT') {
        offlineSyncWorker.scheduleNextBackoffCheck(currentUser.uid);
        setFeedback({
          type: 'ok',
          text: `Sem ligação estável ao servidor: devolução guardada na fila offline (${opId}) para reenvio automático ao recuperar rede.`
        });
        resetAdmissionForms();
        setActiveTab('admissions');
      } else if (outcome.kind === 'AUTH_PAUSED') {
        setFeedback({
          type: 'err',
          text: `Sessão expirada: devolução preservada na fila offline (${opId}). Reautentique-se para enviar.`
        });
      } else {
        setFeedback({
          type: 'err',
          text: outcome.message
        });
      }
    } finally {
      setBusy(false);
    }
  };

  const handleRegisterJuvenileReferral = async () => {
    const estId = newEstablishmentId || provinceEstablishments[0]?.establishmentId || '';
    const candidateName =
      reentryInmate?.profile.fullName || admissionLookupItem?.fullName || newName.trim();
    if (!candidateName) {
      setFeedback({ type: 'err', text: 'Indique o nome completo para registar o encaminhamento jurisdicional (<16 anos).' });
      return;
    }
    const opId = getStableJuvenileOpId();
    const payload = {
      operationId: opId,
      provinceId: operationalProvinceId,
      establishmentId: estId,
      fullName: candidateName,
      dateOfBirth: newDateOfBirth.trim() || undefined,
      declaredAgeYears: newDeclaredAgeYears.trim() ? Number(newDeclaredAgeYears) : undefined,
      ageVerificationStatus: newAgeVerificationStatus,
      admissionModality: normalizeAdmissionModality(newAdmissionModality),
      legalBasisSummary:
        newMandateNumber.trim() ||
        portariaDocumentNumber.trim() ||
        'Apresentação inicial < 16 anos (Lei n.º 38/20, art. 17.º)',
      originEntity: originEntity.trim() || escortingOfficerOrgan.trim() || undefined,
      escortingOfficerName: escortingOfficerName.trim() || undefined
    };

    if (!apiActive) {
      const res = pnapStore.registerJuvenileJurisdictionalReferralOffline(currentUser, payload);
      setFeedback({ type: res.success ? 'ok' : 'err', text: res.message });
      if (res.success) {
        resetAdmissionForms();
        setActiveTab('admissions');
      }
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      const res = await registerJuvenileJurisdictionalReferralViaApi(payload);
      const contract = validateOfflineMutationResponseContract(
        'JUVENILE_REFERRAL',
        opId,
        res
      );
      if (!contract.valid) {
        throw new ApiClientError(
          422,
          contract.code || 'INVALID_SERVER_CONFIRMATION',
          contract.message || 'Confirmação inválida do servidor para encaminhamento jurisdicional.'
        );
      }
      pnapStore.upsertLiveAdmission(res.admission);
      pnapStore.markOfflineOperationSynced(opId, {
        admissionId: contract.admissionId || res.admission.admissionId
      });
      setFeedback({
        type: 'ok',
        text: `Encaminhamento jurisdicional registado (${res.referral.protocolNumber}) para ${res.referral.recipientCourtOrOrgan}. Nenhuma cela alocada.`
      });
      resetAdmissionForms();
      setActiveTab('admissions');
    } catch (err) {
      const outcome = pnapStore.recordApiMutationOutcomeFailure({
        uid: currentUser.uid,
        operationId: opId,
        operationType: 'JUVENILE_REFERRAL',
        targetId: `${operationalProvinceId}:${estId}`,
        summaryLabel: buildNonPiiOfflineSummaryLabel('JUVENILE_REFERRAL', {
          provinceId: operationalProvinceId
        }),
        requestPayload: {
          kind: 'JUVENILE_REFERRAL',
          body: payload as unknown as Record<string, unknown>
        },
        error: err
      });
      if (outcome.kind === 'TRANSIENT') {
        offlineSyncWorker.scheduleNextBackoffCheck(currentUser.uid);
        setFeedback({
          type: 'ok',
          text: `Sem ligação estável ao servidor: encaminhamento guardado na fila offline (${opId}) para reenvio automático.`
        });
        resetAdmissionForms();
        setActiveTab('admissions');
      } else if (outcome.kind === 'AUTH_PAUSED') {
        setFeedback({
          type: 'err',
          text: `Sessão expirada: encaminhamento preservado na fila offline (${opId}). Reautentique-se para retomar.`
        });
      } else {
        setFeedback({
          type: 'err',
          text: outcome.message
        });
      }
    } finally {
      setBusy(false);
    }
  };

  const handleRegisterAdmission = async (e: React.FormEvent) => {
    e.preventDefault();
    const isReentry = Boolean(
      admissionLookupItem &&
        (precheckResult?.custodyState || resolveIndexCustodyState(admissionLookupItem)) === 'LIBERTADO'
    );

    if (!physicalIntegrityStatus) {
      setFeedback({
        type: 'err',
        text: 'Momento Zero (Portaria): selecione obrigatoriamente o estado de integridade física à entrada (Sem ferimentos visíveis, Com ferimentos ou Não avaliado).'
      });
      return;
    }

    const dobToCheck = isReentry ? reentryInmate?.profile.dateOfBirth : newDateOfBirth.trim();
    const ageEval = evaluateAdmissionAge({
      dateOfBirth: dobToCheck,
      declaredAgeYears: newDeclaredAgeYears.trim() ? Number(newDeclaredAgeYears) : undefined,
      ageVerificationStatus: isReentry ? 'CONFIRMADA' : newAgeVerificationStatus,
      referenceDate: newAdmissionDate
    });
    if (ageEval.isUnder16) {
      setFeedback({
        type: 'err',
        text: `Encaminhamento Jurisdicional Obrigatório (Lei n.º 38/20, art. 17.º): idade apurada (${ageEval.ageYears} anos) inferior a 16 anos. Utilize «Registar Encaminhamento Jurisdicional (<16)» sem alocar cela prisional.`
      });
      return;
    }

    const normModality = normalizeAdmissionModality(newAdmissionModality);
    if (normModality === 'TRANSFERENCIA') {
      setFeedback({
        type: 'err',
        text: 'Transferência vinda de outra unidade utiliza o fluxo de Receção em Transferências (sem duplicar FUR).'
      });
      return;
    }

    if (
      newIntakeFraming === 'RECAPTURA_APOS_EVASAO' ||
      newIntakeFraming === 'REGRESSO_PASSE_EXTRAPENAL' ||
      newIntakeFraming === 'RECEBIDO_TRANSFERENCIA'
    ) {
      setFeedback({
        type: 'err',
        text: 'Este enquadramento jurídico exige o fluxo específico sobre a FUR existente (Recaptura, Passes Extrapenais ou Receção de Trânsito). Use os botões de encaminhamento abaixo.'
      });
      return;
    }

    if (!isReentry && newIntakeFraming === 'REVOGACAO_LIBERDADE_CONDICIONAL') {
      setFeedback({
        type: 'err',
        text: 'A revogação da liberdade condicional deve ser registada sobre a FUR anterior do cidadão. Localize o recluso na Consulta Nacional Prévia acima.'
      });
      return;
    }

    if (isReentry && !identityValidated) {
      setFeedback({
        type: 'err',
        text: 'Confirme a validação de identidade antes de restaurar a FUR.'
      });
      return;
    }

    const effectiveRevocationFraming =
      isReentry &&
      (reentryReason === 'REVOGACAO_LIBERDADE_CONDICIONAL' ||
        newIntakeFraming === 'REVOGACAO_LIBERDADE_CONDICIONAL');

    if (effectiveRevocationFraming && !revocationOrderNumber.trim()) {
      setFeedback({
        type: 'err',
        text: 'Informe o N.º do Despacho Judicial de Revogação da Liberdade Condicional.'
      });
      return;
    }

    if (
      !isReentry &&
      (!newName.trim() ||
        !newNationality.trim() ||
        !newVerifiedByName.trim() ||
        (newAgeVerificationStatus === 'CONFIRMADA' && !newDateOfBirth.trim()) ||
        (newFiliationStatus === 'PREENCHIDO' && !newMotherName.trim()) ||
        (newResidenceStatus === 'PREENCHIDO' &&
          (!newResidenceMunicipality.trim() || !newNeighborhood.trim() || !newResidenceAddress.trim())) ||
        (newIdDocType === 'SEM_DOCUMENTO' &&
          (!newNoDocumentReason.trim() || !newProvisionalVerificationMethod.trim())))
    ) {
      setFeedback({
        type: 'err',
        text: 'Na 1ª Admissão preencha os campos obrigatórios (Nome, Nacionalidade, Verificador, Data Nasc. se confirmada, Filiação/Morada se declaradas e motivo/meio provisório caso Sem Documento).'
      });
      return;
    }

    const titleCheck = validateAdmissionTitleByModality({
      modality: normModality,
      mandateNumber: newMandateNumber.trim(),
      executionOrderNumber: newExecutionOrderNumber.trim(),
      sentenceAcordaoNumber: newSentenceAcordaoNumber.trim(),
      portariaDocumentNumber: portariaDocumentNumber.trim(),
      courtName: newCourt.trim(),
      disposalAuthority: newDisposalAuthority.trim(),
      originEntity: originEntity.trim(),
      mandateIssueDate: newMandateIssueDate.trim(),
      escortingOfficerName: escortingOfficerName.trim(),
      escortingOfficerOrgan: escortingOfficerOrgan.trim(),
      requestedTitleStatus: newTitleValidationStatus
    });
    if (!titleCheck.ok) {
      setFeedback({
        type: 'err',
        text: titleCheck.message || 'Título legitimador incompatível com a modalidade selecionada.'
      });
      return;
    }

    if (
      newIntakeFraming === 'CONDENADO_EXECUCAO_PENA' &&
      titleCheck.resolvedTitleStatus === 'VALIDO' &&
      (!newSentenceAcordaoNumber.trim() || !newExecutionOrderNumber.trim())
    ) {
      setFeedback({
        type: 'err',
        text: 'Condenado em Execução da Pena com título VÁLIDO requer N.º da Sentença/Acórdão e Guia de Execução da Pena.'
      });
      return;
    }

    if (newPenalClassificationStatus === 'CLASSIFICADA_CPA' && !newCrime.trim()) {
      setFeedback({
        type: 'err',
        text: 'Preencha a Tipologia de Crime (CPA) ou selecione Classificação Penal: PENDENTE_DE_DOCUMENTACAO.'
      });
      return;
    }

    // Regra Inegociável #1: Consulta nacional obrigatória (inclui BI, Doc Alternativo, Filiação e Data Nasc.)
    if (!isReentry) {
      const checkPayload = {
        biNumber: newIdDocType === 'BI' ? newBiNumber.trim() || undefined : undefined,
        idDocumentType: newIdDocType,
        idDocumentNumber: newIdDocType !== 'SEM_DOCUMENTO' ? newBiNumber.trim() || undefined : undefined,
        matricula: newMatricula.trim() || undefined,
        fullName: newName.trim() || undefined,
        dateOfBirth: newDateOfBirth.trim() || undefined,
        fatherName: newFatherName.trim() || undefined,
        motherName: newMotherName.trim() || undefined
      };
      try {
        const precheck = apiActive
          ? await precheckInmateViaApi(checkPayload)
          : pnapStore.precheckInmateOffline(currentUser, checkPayload);
        const candidateIds = [
          ...(precheck.candidateMatches?.map((c) => c.inmateId) || []),
          ...(precheck.inmate?.inmateId ? [precheck.inmate.inmateId] : [])
        ];
        const allHomonymsDismissed =
          precheck.requiresHumanValidation &&
          candidateIds.length > 0 &&
          candidateIds.every((id) => dismissedHomonymIds.includes(id));

        if (precheck.found && precheck.inmate && !allHomonymsDismissed) {
          applyPrecheckState(precheck);
          setShowNewPersonForm(false);
          setFeedback({
            type: 'err',
            text: precheck.requiresHumanValidation
              ? `Possível homónimo/correspondência (${precheck.matchConfidence}) detetada: ${precheck.inmate.profile.fullName} (${precheck.inmate.profile.matricula}). Valide abaixo ou rejeite o homónimo.`
              : `Identidade localizada no índice nacional (${precheck.inmate.profile.matricula} · ${precheck.custodyState}). Criação duplicada bloqueada.`
          });
          return;
        }
      } catch {
        // segue se falha transitória de rede; transação no servidor ainda impõe IdentityLock
      }
    }

    const estId = newEstablishmentId || provinceEstablishments[0]?.establishmentId || '';
    if (!estId) {
      setFeedback({
        type: 'err',
        text: 'Nenhum estabelecimento prisional configurado para esta província no Painel de Administração.'
      });
      return;
    }

    if (!allocationPreview.valid) {
      setFeedback({
        type: 'err',
        text: allocationPreview.message || 'Alocação prisional inválida ou incompatível.'
      });
      return;
    }

    const procNum = newProcessNumber.trim() || '';
    const genMatricula = isReentry
      ? reentryInmate?.profile.matricula || admissionLookupItem!.matricula
      : newMatricula.trim() ||
        `PNAP-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

    const parsedKnownNames = newOtherNames
      .split(/[,;]/)
      .map((s) => s.trim())
      .filter(Boolean);
    const primaryAlias = parsedKnownNames[0] || undefined;

    const resolvedLegalStatus: Exclude<Inmate['legal']['legalStatus'], 'EXTINTO'> =
      newIntakeFraming === 'CONDENADO_EXECUCAO_PENA'
        ? newTransitDate.trim()
          ? 'TRANSITO_EM_JULGADO'
          : 'CONDENADO'
        : newIntakeFraming === 'REVOGACAO_LIBERDADE_CONDICIONAL'
        ? 'CONDENADO'
        : 'PREVENTIVO';

    const resolvedDocType =
      newIntakeFraming === 'CONDENADO_EXECUCAO_PENA'
        ? 'GUIA_EXECUCAO_PENA'
        : newIntakeFraming === 'REVOGACAO_LIBERDADE_CONDICIONAL'
        ? 'DESPACHO_REVOGACAO_LC'
        : normModality === 'EM_TRANSITO'
        ? 'GUIA_TRANSITO_CONDUCAO'
        : normModality === 'CAPTURA_FLAGRANTE_DELITO' || newPreventiveBasis === 'FLAGRANTE_DELITO'
        ? 'AUTO_DETENCAO_FLAGRANTE'
        : 'MANDADO_DETENCAO_PREVENTIVA';

    const resolvedDocNumber =
      newIntakeFraming === 'CONDENADO_EXECUCAO_PENA'
        ? newExecutionOrderNumber.trim() || newSentenceAcordaoNumber.trim() || portariaDocumentNumber.trim()
        : newIntakeFraming === 'REVOGACAO_LIBERDADE_CONDICIONAL'
        ? revocationOrderNumber.trim()
        : newMandateNumber.trim() || portariaDocumentNumber.trim();

    const allergyList = [
      ...(triageAllergyFlag ? [triageAllergyFlag] : []),
      ...(triageAllergyFlag === 'ALERGIA_ALIMENTAR_SINTOMATICA' && triageAllergyFoodDetail.trim()
        ? [`Alergia Alimentar: ${triageAllergyFoodDetail.trim()}`]
        : [])
    ];
    const alertValidation = validateAndBuildOperationalHealthAlerts(
      {
        suicideRisk: triageSuicideRisk,
        infectiousRisk: triageInfectiousRisk,
        mobilityRestricted: triageMobilityRestricted,
        dietFlags: triageDietFlag ? [triageDietFlag] : [],
        allergyFlags: allergyList,
        clinicalReferralPriority: triageReferralPriority,
        confidentialityAcknowledged: triageConfidentialityAck,
        lastTriagedAt: newAdmissionDate
      },
      {
        requireConfidentialityAck: false,
        callerRole: currentUser.assignments.role
      }
    );

    if (!alertValidation.ok) {
      setFeedback({ type: 'err', text: alertValidation.message });
      return;
    }

    const healthAlertsPayload = alertValidation.alerts;

    const reentryFieldUpdates = isReentry
      ? [
          ...(reentryUpdateNeighborhood.trim() &&
          reentryUpdateNeighborhood.trim() !== (reentryInmate?.profile.neighborhood || '')
            ? [
                {
                  fieldPath: 'profile.neighborhood',
                  fieldLabel: 'Bairro / Residência',
                  previousValue: reentryInmate?.profile.neighborhood || '',
                  newValue: reentryUpdateNeighborhood.trim(),
                  origin: 'RESTAURACAO_FUR'
                }
              ]
            : []),
          ...(reentryUpdatePhone.trim() &&
          reentryUpdatePhone.trim() !== (reentryInmate?.profile.emergencyContact?.phone || '')
            ? [
                {
                  fieldPath: 'profile.emergencyContact.phone',
                  fieldLabel: 'Telefone de Contacto',
                  previousValue: reentryInmate?.profile.emergencyContact?.phone || '',
                  newValue: reentryUpdatePhone.trim(),
                  origin: 'RESTAURACAO_FUR'
                }
              ]
            : []),
          ...(reentryUpdateBi.trim() &&
          reentryUpdateBi.trim() !== (reentryInmate?.profile.biNumber || '')
            ? [
                {
                  fieldPath: 'profile.biNumber',
                  fieldLabel: 'BI Nacional',
                  previousValue: reentryInmate?.profile.biNumber || '',
                  newValue: reentryUpdateBi.trim(),
                  origin: 'RESTAURACAO_FUR'
                }
              ]
            : [])
        ]
      : [];

    const identityVerificationPayload = !isReentry
      ? {
          verifiedByUid: currentUser.uid,
          verifiedByName: newVerifiedByName.trim(),
          verifiedByBadge: currentUser.profile.badgeNumber,
          verifiedAt: new Date().toISOString(),
          method: newVerificationMethod,
          photoCaptured: Boolean(newPhotoDataUrl)
        }
      : undefined;

    const hasIntakePropertyInput = Boolean(
      newClothingItems.trim() ||
        newPersonalObjects.trim() ||
        newMobilePhones.trim() ||
        Number(newCashAoa) > 0
    );

    const intakePropertyPayload = hasIntakePropertyInput
      ? {
          clothingItems: newClothingItems.trim() || 'Vestuário civil de ingresso',
          personalObjects: newPersonalObjects.trim() || 'Nenhum',
          mobilePhones: newMobilePhones.trim() || 'Nenhum',
          cashAoa: Math.max(0, Number(newCashAoa) || 0),
          signedByInmate: newPropertySigned,
          biometricsCaptured: Boolean(
            newPhotoDataUrl ||
              newLeftProfilePhotoUrl ||
              newRightProfilePhotoUrl ||
              newFingerprintCaptured
          ),
          leftProfileCaptured: Boolean(newLeftProfilePhotoUrl),
          rightProfileCaptured: Boolean(newRightProfilePhotoUrl),
          fingerprintCaptured: newFingerprintCaptured,
          ...(newDistinguishingMarks.trim()
            ? { distinguishingMarks: newDistinguishingMarks.trim() }
            : {})
        }
      : undefined;

    const parsedHeightCm = Number(newHeightCm);
    const effectiveEndorsementStatus: WarrantEndorsementStatus = isWarrantEndorsementApplicable(
      normModality
    )
      ? warrantEndorsementStatus === 'NAO_APLICAVEL'
        ? 'PENDENTE'
        : warrantEndorsementStatus
      : 'NAO_APLICAVEL';
    const integrityPayload = {
      integrityStatus: physicalIntegrityStatus,
      hasVisibleInjuries: physicalIntegrityStatus === 'COM_FERIMENTOS',
      ...(integrityNotes.trim() ? { integrityNotes: integrityNotes.trim() } : {}),
      ...(medicalOriginCertNumber.trim()
        ? {
            medicalOriginCertificateNumber: medicalOriginCertNumber.trim(),
            medicalOriginCertificateAttached: true
          }
        : { medicalOriginCertificateAttached: false }),
      ...(escortingOfficerName.trim() ? { escortingOfficerName: escortingOfficerName.trim() } : {}),
      ...(escortingOfficerRank.trim() ? { escortingOfficerRank: escortingOfficerRank.trim() } : {}),
      ...(escortingOfficerOrgan.trim()
        ? { escortingOfficerOrgan: escortingOfficerOrgan.trim() }
        : {}),
      ...(originEntity.trim() ? { originEntity: originEntity.trim() } : {}),
      ...(portariaDocumentType.trim()
        ? { portariaDocumentType: portariaDocumentType.trim() }
        : {}),
      ...(portariaDocumentNumber.trim()
        ? { portariaDocumentNumber: portariaDocumentNumber.trim() }
        : {}),
      warrantEndorsementStatus: effectiveEndorsementStatus,
      warrantReverseEndorsed: effectiveEndorsementStatus === 'AVERBADO'
    };
    const isForeign = isForeignNationality(newNationality);

    const parsedDeclaredAge = newDeclaredAgeYears.trim() ? Number(newDeclaredAgeYears) : undefined;
    const effectiveCrimeCategory =
      newPenalClassificationStatus === 'PENDENTE_DE_DOCUMENTACAO'
        ? newCrime.trim()
        : newCrime.trim();

    const stableAdmissionOpId = getStableAdmissionOpId();

    if (!apiActive) {
      const res = pnapStore.admitInmateOffline(currentUser, {
        operationId: stableAdmissionOpId,
        isInitialTriage: true,
        provinceId: operationalProvinceId,
        establishmentId: estId,
        pavilionId: newAllocationType === 'PROVISORIA' ? 'PROVISORIA' : newPavilionId,
        blockId: newAllocationType === 'PROVISORIA' ? 'TRIAGEM' : newBlockId,
        cellId:
          newAllocationType === 'PROVISORIA'
            ? 'SEM_CELA_DEFINITIVA'
            : newCellId.trim() || undefined,
        allocationType: newAllocationType,
        ...(newAllocationType === 'PROVISORIA'
          ? {
              provisionalLocationLabel: newProvisionalLocation.trim(),
              provisionalReason: newProvisionalReason.trim()
            }
          : {}),
        fullName: isReentry
          ? reentryInmate?.profile.fullName || admissionLookupItem!.fullName
          : newName,
        alias: !isReentry ? primaryAlias : undefined,
        otherKnownNames: !isReentry && parsedKnownNames.length > 0 ? parsedKnownNames : undefined,
        matricula: genMatricula,
        idDocumentType: !isReentry ? newIdDocType : undefined,
        idDocumentNumber:
          !isReentry && newIdDocType !== 'SEM_DOCUMENTO' ? newBiNumber.trim() : undefined,
        idDocumentValidity:
          !isReentry && newIdDocType !== 'SEM_DOCUMENTO' && newIdDocValidity.trim()
            ? newIdDocValidity.trim()
            : undefined,
        noDocumentReason:
          !isReentry && newIdDocType === 'SEM_DOCUMENTO'
            ? newNoDocumentReason.trim() || undefined
            : undefined,
        provisionalVerificationMethod:
          !isReentry && newIdDocType === 'SEM_DOCUMENTO'
            ? newProvisionalVerificationMethod.trim() || undefined
            : undefined,
        biNumber: isReentry
          ? reentryUpdateBi.trim() || reentryInmate?.profile.biNumber || admissionLookupItem!.biNumber
          : newIdDocType === 'BI'
          ? newBiNumber.trim()
          : '',
        dateOfBirth: !isReentry ? newDateOfBirth.trim() || undefined : undefined,
        declaredAgeYears: !isReentry ? parsedDeclaredAge : undefined,
        ageVerificationStatus: !isReentry ? newAgeVerificationStatus : undefined,
        gender: isReentry ? reentryInmate?.profile.gender || 'M' : newGender,
        nationality: !isReentry ? newNationality.trim() : undefined,
        maritalStatus: !isReentry ? newMaritalStatus : undefined,
        profession: !isReentry ? newProfession.trim() || undefined : undefined,
        educationLevel: !isReentry ? newEducationLevel : undefined,
        provinceOfOrigin: !isReentry ? newProvinceOfOrigin : undefined,
        birthMunicipality: !isReentry ? newBirthMunicipality.trim() || undefined : undefined,
        birthCommune: !isReentry ? newBirthCommune.trim() || undefined : undefined,
        birthCountryOrDetail: !isReentry ? newBirthCountryOrDetail.trim() || undefined : undefined,
        filiationStatus: !isReentry ? newFiliationStatus : undefined,
        fatherName: !isReentry ? newFatherName.trim() : undefined,
        motherName: !isReentry ? newMotherName.trim() : undefined,
        residenceStatus: !isReentry ? newResidenceStatus : undefined,
        neighborhood: !isReentry ? newNeighborhood.trim() : undefined,
        residenceProvince: !isReentry ? newResidenceProvince : undefined,
        residenceMunicipality: !isReentry ? newResidenceMunicipality.trim() : undefined,
        residenceCommune: !isReentry ? newResidenceCommune.trim() || undefined : undefined,
        residenceAddress: !isReentry ? newResidenceAddress.trim() : undefined,
        contactStatus: !isReentry ? newContactStatus : undefined,
        photoUrl: !isReentry ? newPhotoDataUrl || undefined : undefined,
        leftProfilePhotoUrl: !isReentry ? newLeftProfilePhotoUrl || undefined : undefined,
        rightProfilePhotoUrl: !isReentry ? newRightProfilePhotoUrl || undefined : undefined,
        distinguishingMarksPhotoUrl: !isReentry
          ? newDistinguishingMarksPhotoUrl || undefined
          : undefined,
        fingerprintCaptured: newFingerprintCaptured,
        distinguishingMarks: newDistinguishingMarks.trim() || undefined,
        ...(parsedHeightCm > 0 ? { heightCm: parsedHeightCm } : {}),
        ...(newBuildType.trim() ? { buildType: newBuildType.trim() } : {}),
        ...(newEyeColor.trim() ? { eyeColor: newEyeColor.trim() } : {}),
        ...(newHairColor.trim() ? { hairColor: newHairColor.trim() } : {}),
        criminalRecordRequested: newCriminalRecordRequested,
        consularNotificationSent: isForeign ? newConsularNotificationSent : false,
        ...(isForeign && newConsularMissionName.trim()
          ? { consularMissionName: newConsularMissionName.trim() }
          : {}),
        disposalAuthority: newDisposalAuthority.trim() || undefined,
        detentionCategory: newDetentionCategory,
        familyNotifiedBy: newFamilyNotifiedBy,
        integrityCheck: integrityPayload,
        intakeProperty: intakePropertyPayload,
        emergencyContact: !isReentry
          ? {
              name: newEmergencyName.trim() || (newFiliationStatus === 'PREENCHIDO' ? newMotherName.trim() : ''),
              relationship: newEmergencyRel,
              phone: newEmergencyPhone.trim()
            }
          : undefined,
        secondaryEmergencyContact:
          !isReentry && newSecEmergencyName.trim()
            ? {
                name: newSecEmergencyName.trim(),
                relationship: newSecEmergencyRel,
                phone: newSecEmergencyPhone.trim()
              }
            : undefined,
        identityVerification: identityVerificationPayload,
        admissionDate: newAdmissionDate,
        admissionModality: normModality,
        titleValidationStatus: titleCheck.resolvedTitleStatus,
        penalClassificationStatus: newPenalClassificationStatus,
        warrantIssuerType: newWarrantIssuerType,
        mandateIssueDate: newMandateIssueDate.trim() || undefined,
        crimeFamily: newCrimeFamily,
        sentenceCountStartDate: newSentenceCountStartDate.trim() || undefined,
        preventiveDetentionDeadline: newPreventiveDetentionDeadline.trim() || undefined,
        legalPresentationDeadline: newLegalPresentationDeadline.trim() || undefined,
        intakeFraming: newIntakeFraming,
        preventiveBasis:
          newIntakeFraming === 'DETIDO_PREVENTIVO' ? newPreventiveBasis : undefined,
        supportingDocumentType: resolvedDocType,
        supportingDocumentNumber: resolvedDocNumber,
        mandateNumber: resolvedDocNumber,
        executionOrderNumber:
          newIntakeFraming === 'CONDENADO_EXECUCAO_PENA'
            ? newExecutionOrderNumber.trim()
            : undefined,
        sentenceAcordaoNumber:
          newIntakeFraming === 'CONDENADO_EXECUCAO_PENA'
            ? newSentenceAcordaoNumber.trim()
            : undefined,
        sentenceDate:
          newIntakeFraming === 'CONDENADO_EXECUCAO_PENA' && newSentenceDate.trim()
            ? newSentenceDate.trim()
            : undefined,
        transitDate:
          newIntakeFraming === 'CONDENADO_EXECUCAO_PENA' && newTransitDate.trim()
            ? newTransitDate.trim()
            : undefined,
        executingCourtName:
          newIntakeFraming === 'CONDENADO_EXECUCAO_PENA' && newExecutingCourtName.trim()
            ? newExecutingCourtName.trim()
            : undefined,
        penalRegime:
          newIntakeFraming === 'CONDENADO_EXECUCAO_PENA' ? newPenalRegime : undefined,
        courtName: newCourt,
        crimeCategory: effectiveCrimeCategory,
        penalCodeArticle: newPenalArticle.trim() || undefined,
        processNumber: procNum,
        legalStatus: resolvedLegalStatus,
        totalSentenceYears:
          newIntakeFraming === 'CONDENADO_EXECUCAO_PENA' ? newSentenceYears : 0,
        totalSentenceMonths:
          newIntakeFraming === 'CONDENADO_EXECUCAO_PENA' ? newSentenceMonths : 0,
        healthAlerts: healthAlertsPayload,
        reentry: isReentry,
        reentryReason: isReentry
          ? effectiveRevocationFraming
            ? 'REVOGACAO_LIBERDADE_CONDICIONAL'
            : reentryReason
          : undefined,
        identityValidated: isReentry ? identityValidated : true,
        linkedParoleProcessId: effectiveRevocationFraming
          ? linkedParoleProcessId || undefined
          : undefined,
        revocationOrderNumber: effectiveRevocationFraming
          ? revocationOrderNumber.trim()
          : undefined,
        judicialRecidivismDeclared: isReentry ? judicialRecidivismDeclared : false,
        judicialRecidivismSentenceRef:
          isReentry && judicialRecidivismDeclared
            ? judicialRecidivismSentenceRef.trim() || undefined
            : undefined,
        existingInmateId: isReentry ? admissionLookupItem!.inmateId : undefined,
        fieldUpdates: reentryFieldUpdates
      });
      if (!res.success) {
        setFeedback({ type: 'err', text: res.message });
        return;
      }
      setFeedback({ type: 'ok', text: res.message });
      resetAdmissionForms();
      setActiveTab('admissions');
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      const targetInmateId = isReentry ? admissionLookupItem!.inmateId : `inm-${Date.now()}`;
      const existingPro = reentryInmate?.profile;
      const updatedProfile = isReentry
        ? {
            ...(existingPro || {
              inmateId: targetInmateId,
              fullName: admissionLookupItem!.fullName,
              matricula: admissionLookupItem!.matricula,
              biNumber: admissionLookupItem!.biNumber,
              dateOfBirth: '',
              gender: 'M' as const,
              provinceOfOrigin: PROVINCES_DATA[operationalProvinceId]?.name || operationalProvinceId,
              fatherName: '',
              motherName: '',
              neighborhood: admissionLookupItem!.neighborhood || '',
              photoUrl: admissionLookupItem!.photoUrl || buildInlinePortrait(admissionLookupItem!.fullName),
              emergencyContact: {
                name: admissionLookupItem!.emergencyContactName || '',
                phone: admissionLookupItem!.emergencyPhone || '',
                relationship: 'Familiar'
              }
            }),
            ...(reentryUpdateBi.trim() ? { biNumber: reentryUpdateBi.trim() } : {}),
            ...(reentryUpdateNeighborhood.trim()
              ? { neighborhood: reentryUpdateNeighborhood.trim() }
              : {}),
            ...(reentryUpdatePhone.trim()
              ? {
                  emergencyContact: {
                    ...(existingPro?.emergencyContact || {
                      name: admissionLookupItem!.emergencyContactName || '',
                      relationship: 'Familiar',
                      phone: ''
                    }),
                    phone: reentryUpdatePhone.trim()
                  }
                }
              : {})
          }
        : {
            inmateId: targetInmateId,
            fullName: newName.trim(),
            ...(primaryAlias ? { alias: primaryAlias } : {}),
            ...(parsedKnownNames.length > 0 ? { otherKnownNames: parsedKnownNames } : {}),
            matricula: genMatricula,
            idDocumentType: newIdDocType,
            idDocumentNumber: newIdDocType === 'SEM_DOCUMENTO' ? '' : newBiNumber.trim(),
            ...(newIdDocType !== 'SEM_DOCUMENTO' && newIdDocValidity.trim()
              ? { idDocumentValidity: newIdDocValidity.trim() }
              : {}),
            ...(newIdDocType === 'SEM_DOCUMENTO' && newNoDocumentReason.trim()
              ? { noDocumentReason: newNoDocumentReason.trim() }
              : {}),
            ...(newIdDocType === 'SEM_DOCUMENTO' && newProvisionalVerificationMethod.trim()
              ? { provisionalVerificationMethod: newProvisionalVerificationMethod.trim() }
              : {}),
            biNumber: newIdDocType === 'BI' ? newBiNumber.trim() : '',
            dateOfBirth: newDateOfBirth.trim(),
            ...(parsedDeclaredAge !== undefined ? { ageYearsAtEntry: parsedDeclaredAge } : {}),
            ageVerificationStatus: ageEval.ageVerificationStatus,
            menor18: ageEval.menor18,
            gender: newGender,
            nationality: newNationality.trim(),
            maritalStatus: newMaritalStatus,
            ...(newProfession.trim() ? { profession: newProfession.trim() } : {}),
            educationLevel: newEducationLevel,
            provinceOfOrigin: newProvinceOfOrigin,
            ...(newBirthMunicipality.trim() ? { birthMunicipality: newBirthMunicipality.trim() } : {}),
            ...(newBirthCommune.trim() ? { birthCommune: newBirthCommune.trim() } : {}),
            ...(newBirthCountryOrDetail.trim()
              ? { birthCountryOrDetail: newBirthCountryOrDetail.trim() }
              : {}),
            filiationStatus: newFiliationStatus,
            fatherName: newFatherName.trim(),
            motherName: newMotherName.trim(),
            residenceStatus: newResidenceStatus,
            neighborhood: newNeighborhood.trim(),
            residenceProvince: newResidenceProvince,
            residenceMunicipality: newResidenceMunicipality.trim(),
            ...(newResidenceCommune.trim() ? { residenceCommune: newResidenceCommune.trim() } : {}),
            residenceAddress: newResidenceAddress.trim(),
            contactStatus: newContactStatus,
            photoUrl: newPhotoDataUrl || buildInlinePortrait(newName),
            ...(newLeftProfilePhotoUrl ? { leftProfilePhotoUrl: newLeftProfilePhotoUrl } : {}),
            ...(newRightProfilePhotoUrl ? { rightProfilePhotoUrl: newRightProfilePhotoUrl } : {}),
            ...(newDistinguishingMarksPhotoUrl
              ? { distinguishingMarksPhotoUrl: newDistinguishingMarksPhotoUrl }
              : {}),
            fingerprintCaptured: newFingerprintCaptured,
            ...(newDistinguishingMarks.trim()
              ? { distinguishingMarks: newDistinguishingMarks.trim() }
              : {}),
            ...(parsedHeightCm > 0 ? { heightCm: parsedHeightCm } : {}),
            ...(newBuildType.trim() ? { buildType: newBuildType.trim() } : {}),
            ...(newEyeColor.trim() ? { eyeColor: newEyeColor.trim() } : {}),
            ...(newHairColor.trim() ? { hairColor: newHairColor.trim() } : {}),
            criminalRecordRequested: newCriminalRecordRequested,
            isForeigner: isForeign,
            consularNotificationSent: isForeign ? newConsularNotificationSent : false,
            ...(isForeign && newConsularMissionName.trim()
              ? { consularMissionName: newConsularMissionName.trim() }
              : {}),
            emergencyContact: {
              name:
                newEmergencyName.trim() ||
                (newFiliationStatus === 'PREENCHIDO' ? newMotherName.trim() : ''),
              phone: newEmergencyPhone.trim(),
              relationship: newEmergencyRel
            },
            ...(newSecEmergencyName.trim()
              ? {
                  secondaryEmergencyContact: {
                    name: newSecEmergencyName.trim(),
                    relationship: newSecEmergencyRel,
                    phone: newSecEmergencyPhone.trim()
                  }
                }
              : {}),
            identityVerification: identityVerificationPayload
          };

      const admissionApiBody = {
        operationId: stableAdmissionOpId,
        isInitialTriage: true,
        inmateId: targetInmateId,
        provinceId: operationalProvinceId,
        establishmentId: estId,
        pavilionId: newAllocationType === 'PROVISORIA' ? 'PROVISORIA' : newPavilionId,
        blockId: newAllocationType === 'PROVISORIA' ? 'TRIAGEM' : newBlockId,
        ...(newAllocationType === 'PROVISORIA'
          ? { cellId: 'SEM_CELA_DEFINITIVA' }
          : newCellId.trim()
          ? { cellId: newCellId.trim() }
          : {}),
        reentry: isReentry,
        ...(parsedDeclaredAge !== undefined ? { declaredAgeYears: parsedDeclaredAge } : {}),
        ageVerificationStatus: ageEval.ageVerificationStatus,
        titleValidationStatus: titleCheck.resolvedTitleStatus,
        penalClassificationStatus: newPenalClassificationStatus,
        ...(isReentry
          ? {
              reentryReason: effectiveRevocationFraming
                ? ('REVOGACAO_LIBERDADE_CONDICIONAL' as const)
                : reentryReason,
              identityValidated
            }
          : {}),
        ...(effectiveRevocationFraming
          ? {
              linkedParoleProcessId: linkedParoleProcessId || undefined,
              revocationOrderNumber: revocationOrderNumber.trim()
            }
          : {}),
        ...(isReentry
          ? {
              judicialRecidivismDeclared,
              ...(judicialRecidivismDeclared && judicialRecidivismSentenceRef.trim()
                ? { judicialRecidivismSentenceRef: judicialRecidivismSentenceRef.trim() }
                : {})
            }
          : {}),
        ...(isReentry && reentryInmate?.version ? { version: reentryInmate.version } : {}),
        healthAlerts: healthAlertsPayload,
        integrityCheck: integrityPayload,
        ...(intakePropertyPayload ? { intakeProperty: intakePropertyPayload } : {}),
        ...(reentryFieldUpdates.length > 0
          ? {
              fieldAuditTrail: reentryFieldUpdates.map((u, idx) => ({
                auditId: `fa-${Date.now()}-${idx}`,
                fieldPath: u.fieldPath,
                fieldLabel: u.fieldLabel,
                action: 'UPDATED' as const,
                previousValue: u.previousValue,
                newValue: u.newValue,
                origin: 'RESTAURACAO_FUR',
                changedAt: new Date().toISOString(),
                changedByUid: currentUser.uid,
                changedByName: currentUser.profile.fullName
              }))
            }
          : {}),
        profile: updatedProfile,
        admission: {
          admissionId: `adm-${Date.now()}`,
          admissionDate: newAdmissionDate,
          admissionModality: normModality,
          warrantIssuerType: newWarrantIssuerType,
          ...(newDisposalAuthority.trim() ? { disposalAuthority: newDisposalAuthority.trim() } : {}),
          detentionCategory: newDetentionCategory,
          familyNotifiedBy: newFamilyNotifiedBy,
          ...(newMandateIssueDate.trim() ? { mandateIssueDate: newMandateIssueDate.trim() } : {}),
          crimeFamily: newCrimeFamily,
          ...(newSentenceCountStartDate.trim()
            ? { sentenceCountStartDate: newSentenceCountStartDate.trim() }
            : {}),
          ...(newPreventiveDetentionDeadline.trim()
            ? { preventiveDetentionDeadline: newPreventiveDetentionDeadline.trim() }
            : {}),
          ...(newLegalPresentationDeadline.trim()
            ? { legalPresentationDeadline: newLegalPresentationDeadline.trim() }
            : {}),
          courtName: newCourt.trim(),
          processNumber: procNum,
          mandateNumber: resolvedDocNumber,
          titleValidationStatus: titleCheck.resolvedTitleStatus,
          penalClassificationStatus: newPenalClassificationStatus,
          intakeFraming: newIntakeFraming,
          ...(newIntakeFraming === 'DETIDO_PREVENTIVO'
            ? { preventiveBasis: newPreventiveBasis }
            : {}),
          supportingDocumentType: resolvedDocType,
          supportingDocumentNumber: resolvedDocNumber,
          ...(newIntakeFraming === 'CONDENADO_EXECUCAO_PENA'
            ? {
                executionOrderNumber: newExecutionOrderNumber.trim(),
                sentenceAcordaoNumber: newSentenceAcordaoNumber.trim(),
                ...(newSentenceDate.trim() ? { sentenceDate: newSentenceDate.trim() } : {}),
                ...(newTransitDate.trim() ? { transitDate: newTransitDate.trim() } : {}),
                ...(newExecutingCourtName.trim()
                  ? { executingCourtName: newExecutingCourtName.trim() }
                  : {}),
                penalRegime: newPenalRegime
              }
            : {}),
          custodyReason:
            newPenalClassificationStatus === 'PENDENTE_DE_DOCUMENTACAO'
              ? effectiveCrimeCategory || 'Classificação penal pendente de documentação'
              : newIntakeFraming === 'CONDENADO_EXECUCAO_PENA'
              ? `Execução de Pena · Sentença ${newSentenceAcordaoNumber.trim()} (${effectiveCrimeCategory})`
              : effectiveCrimeCategory,
          initialPavilionId: newAllocationType === 'PROVISORIA' ? 'PROVISORIA' : newPavilionId,
          allocationType: newAllocationType,
          pendingDefinitiveCell: true,
          ...(newAllocationType === 'PROVISORIA'
            ? {
                provisionalLocationLabel: newProvisionalLocation.trim(),
                provisionalReason: newProvisionalReason.trim()
              }
            : {}),
          intakeOfficer: currentUser.profile.fullName
        },
        legal: {
          legalStatus: resolvedLegalStatus,
          crimeCategory: effectiveCrimeCategory,
          penalCodeArticle: newPenalArticle.trim(),
          titleValidationStatus: titleCheck.resolvedTitleStatus,
          penalClassificationStatus: newPenalClassificationStatus,
          totalSentenceYears:
            newIntakeFraming === 'CONDENADO_EXECUCAO_PENA' ? newSentenceYears : 0,
          totalSentenceMonths:
            newIntakeFraming === 'CONDENADO_EXECUCAO_PENA'
              ? newSentenceYears * 12 + newSentenceMonths
              : 0,
          timeServedMonths: 0,
          remissionEarnedMonths: 0,
          eligibleParoleDate: '',
          endOfSentenceDate: ''
        }
      };

      let outcomeRequestPayload: Record<string, unknown> = admissionApiBody as unknown as Record<string, unknown>;
      try {
        const res = await admitInmateViaApi(admissionApiBody);
        const contract = validateOfflineMutationResponseContract(
          'ADMIT_INMATE',
          stableAdmissionOpId,
          res
        );
        if (!contract.valid) {
          throw new ApiClientError(
            422,
            contract.code || 'INVALID_SERVER_CONFIRMATION',
            contract.message || 'Confirmação inválida do servidor para admissão FUR.'
          );
        }
        pnapStore.upsertLiveInmate(res.inmate);
        if (res.admission) {
          pnapStore.upsertLiveAdmission(res.admission);
        }
        pnapStore.markOfflineOperationSynced(stableAdmissionOpId, {
          admissionId: contract.admissionId || res.admission?.admissionId,
          inmateId: contract.inmateId || res.inmate.inmateId
        });
        setFeedback({
          type: 'ok',
          text: isReentry
            ? `Ciclo restaurado na mesma FUR (${res.inmate.profile.matricula}) · Livro ${res.admission?.livroEntradaNumber || '—'} · PI ${res.admission?.processoIndividualNumber || res.process.processNumber}.`
            : `FUR criada (${res.inmate.profile.matricula}) · Livro ${res.admission?.livroEntradaNumber || '—'} · PI ${res.admission?.processoIndividualNumber || res.process.processNumber}.`
        });
        resetAdmissionForms();
        setActiveTab('admissions');
      } catch (innerErr) {
        const outcome = pnapStore.recordApiMutationOutcomeFailure({
          uid: currentUser.uid,
          operationId: stableAdmissionOpId,
          operationType: 'ADMIT_INMATE',
          targetId: targetInmateId,
          inmateId: targetInmateId,
          summaryLabel: buildNonPiiOfflineSummaryLabel('ADMIT_INMATE', {
            isReentry,
            provinceId: operationalProvinceId,
            matricula: updatedProfile.matricula
          }),
          requestPayload: {
            kind: 'ADMIT_INMATE',
            body: outcomeRequestPayload
          },
          error: innerErr
        });
        if (outcome.kind === 'TRANSIENT') {
          offlineSyncWorker.scheduleNextBackoffCheck(currentUser.uid);
          setFeedback({
            type: 'ok',
            text: `Sem ligação estável ao servidor: admissão guardada na fila offline (${stableAdmissionOpId}) para reenvio automático ao recuperar rede.`
          });
          resetAdmissionForms();
          setActiveTab('admissions');
        } else if (outcome.kind === 'AUTH_PAUSED') {
          setFeedback({
            type: 'err',
            text: `Sessão expirada: admissão preservada na fila offline (${stableAdmissionOpId}). Reautentique-se para enviar.`
          });
        } else if (
          innerErr instanceof ApiClientError &&
          innerErr.code === 'IDENTITY_EVADED_USE_RECAPTURE'
        ) {
          setFeedback({ type: 'err', text: `${innerErr.message} Utilize o separador Recaptura.` });
        } else {
          setFeedback({
            type: 'err',
            text: outcome.message
          });
        }
      }
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Erro ao admitir recluso.';
      pnapStore.markOfflineOperationSyncFailed(stableAdmissionOpId, errMsg);
      setFeedback({
        type: 'err',
        text: errMsg
      });
    } finally {
      setBusy(false);
    }
  };

  const handleRegisterExit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedExitInmate && exitModality) {
      const targetEvent = resolveExitFurEvent(selectedExitInmate, exitModality);
      if (targetEvent) {
        const effCustody = selectedExitInmate.isTerminalClosure
          ? 'FALECIDO'
          : resolveCustodyFromInmate(selectedExitInmate);
        const transitionCheck = evaluateFurTransition(effCustody, targetEvent);
        if (!transitionCheck.allowed) {
          setFeedback({
            type: 'err',
            text:
              transitionCheck.reason ||
              'Operação bloqueada pelo estado atual na State Machine da FUR.'
          });
          return;
        }
      }
    }
    if (exitModality === 'TRANSFERENCIA') {
      setTransferPresetOverride(exitSelectedItem || null);
      setActiveTab('transfers');
      setFeedback(null);
      return;
    }
    if (!exitInmateId || !exitModality) {
      setFeedback({ type: 'err', text: 'Localize e selecione o recluso e a modalidade.' });
      return;
    }

    const isExitLicense = exitModality === 'PASSE_EXTRAPENAL';
    if (isExitLicense) {
      if (!licenseValidation?.valid) {
        setFeedback({
          type: 'err',
          text:
            licenseValidation?.errors[0] ||
            'Preencha todos os requisitos e pareceres obrigatórios da Licença de Saída.'
        });
        return;
      }
    }

    const effectiveDocNumber = isExitLicense
      ? exitDocNumber.trim() ||
        licenseData.judicialDispatchNumber?.trim() ||
        generateExitLicenseGuideNumber(selectedExitInmate?.provinceId || operationalProvinceId)
      : exitDocNumber.trim();
    const effectiveAuthority = isExitLicense
      ? exitAuthority.trim() ||
        licenseData.judicialAuthorityName?.trim() ||
        currentUser.profile.fullName
      : exitAuthority.trim();
    const effectiveExitDate = isExitLicense
      ? licenseData.exitDateTime.slice(0, 10) || exitDate
      : exitDate;
    const effectiveReturnDueAt = isExitLicense
      ? licenseData.returnDueAt.trim()
      : exitReturnDueAt.trim();
    const effectiveDestAddress = isExitLicense
      ? [
          licenseData.destStreet,
          licenseData.destNeighborhood,
          licenseData.destMunicipality,
          licenseData.destPhone ? `Tel: ${licenseData.destPhone}` : ''
        ]
          .filter(Boolean)
          .join(', ')
      : exitDestAddress.trim() || undefined;
    const effectiveNotes = isExitLicense
      ? exitNotes.trim() || licenseData.detailedReason.trim()
      : exitNotes;
    const licensePayload: ExitLicenseRequestData | undefined =
      isExitLicense && licenseValidation
        ? {
            ...licenseData,
            durationHours: licenseValidation.computedHours,
            durationDays: licenseValidation.computedDays
          }
        : undefined;

    const isJudicialRelease = DEFINITIVE_SOLTURA_MODALITIES.includes(exitModality);
    const exitChecklistPayload: ExitChecklistData | undefined = isJudicialRelease
      ? {
          warrantSignedAndStamped,
          warrantAttachmentRef: warrantAttachmentRef.trim() || undefined,
          excessPreventiveDetentionDeclared: excessPreventiveDeclared,
          legalDiplomaRef:
            exitModality === 'INDULTO'
              ? legalDiplomaRef.trim() || undefined
              : exitModality === 'LIBERDADE_PROVISORIA' && keepProcessActiveOnProvisional
              ? 'MANTER_ATIVO'
              : undefined,
          smeHandoverUnit:
            exitModality === 'EXPULSAO_JUDICIAL' ? smeHandoverUnit.trim() || undefined : undefined,
          smeDeliveryOfficer:
            exitModality === 'EXPULSAO_JUDICIAL' ? smeDeliveryOfficer.trim() || undefined : undefined,
          orderIssueDate: orderIssueDate || exitDate,
          issuingAuthorityOrgan: exitAuthority.trim(),
          magistrateName: exitAuthority.trim(),
          portariaBiometricVerified,
          propertyLiquidated: propertyReturnSigned,
          propertyReturnTermSignedByInmate: propertyReturnSigned,
          peculioBalanceAoa: Number(peculioBalanceAoa) || 0,
          peculioClosedAndDelivered,
          stateUniformAndBeddingReturned: stateUniformReturned
        }
      : undefined;

    if (isJudicialRelease && exitChecklistPayload) {
      const chainLock = validateChainReleaseLock(exitInmateProcesses, {
        modality: exitModality,
        extinguishProcessId,
        checklist: exitChecklistPayload,
        warrantNumber: exitDocNumber.trim(),
        warrantIssuerAuthority: exitAuthority.trim(),
        warrantValidUntil: exitChecklistPayload.warrantValidUntil,
        warrantTargetProcessId: exitChecklistPayload.warrantTargetProcessId,
        warrantTargetInmateId: exitChecklistPayload.warrantTargetInmateId,
        warrantRevoked: exitChecklistPayload.warrantRevoked,
        warrantStatus: exitChecklistPayload.warrantStatus,
        inmateId: selectedExitInmate?.inmateId,
        referenceDateIso: effectiveExitDate
      });
      if (!chainLock.allowedForProcessExtinction) {
        setFeedback({
          type: 'err',
          text: chainLock.blockingReason || 'Mandado autenticado obrigatório ou processo bloqueado.'
        });
        return;
      }
      if (
        chainLock.resultingMode === 'MANTIDO_OUTRO_PROCESSO' &&
        !chainNextProcess &&
        !(exitModality === 'LIBERDADE_PROVISORIA' && keepProcessActiveOnProvisional)
      ) {
        setFeedback({
          type: 'err',
          text:
            chainLock.blockingReason ||
            'Trava Cadeia-a-Cadeia: confirme manutenção à ordem de outro processo ativo.'
        });
        return;
      }
      if (exitModality === 'LIBERDADE_CONDICIONAL' && selectedExitInmate) {
        const lcCheck = validateConditionalParoleEligibilityForExit(
          selectedExitInmate,
          exitInmateProcesses,
          effectiveExitDate,
          extinguishProcessId
        );
        if (!lcCheck.valid) {
          setFeedback({
            type: 'err',
            text: lcCheck.reason || 'Liberdade Condicional bloqueada pelos requisitos legais.'
          });
          return;
        }
      }
    }

    if (exitModality === 'EVASAO' && escapeMode === 'NAO_REGRESSO_LICENCA' && !escapeToleranceConfirmed) {
      setFeedback({
        type: 'err',
        text: 'Confirme que o prazo de tolerância da licença de saída expirou antes de registar evasão.'
      });
      return;
    }

    const instructOnlyFlag = isJudicialRelease && !isDirectorOrAbove;
    const isHealthActor = currentUser.assignments.role === 'HEALTH_SPECIALIST';
    const isDeathSplit = exitModality === 'OBITO';

    const escapePayload =
      exitModality === 'EVASAO'
        ? {
            escapeMode,
            occurredAt: escapeOccurredAt,
            exactLocation: escapeExactLocation.trim() || selectedExitInmate?.establishmentId || '',
            circumstancesAndMeans:
              escapeCircumstances.trim() || exitNotes.trim() || 'Evasão comunicada no terminal PNAP.',
            dutyOfficersOrEscort: escapeDutyOfficers.trim() || exitAuthority.trim(),
            licenseToleranceExpiredConfirmed: escapeToleranceConfirmed
          }
        : undefined;

    const deathPayload = isDeathSplit
      ? {
          apparentCause: exitDeathCause,
          deathDateTime: exitDeathDateTime,
          deathLocationType: exitDeathLocType,
          deathLocationDetail:
            exitDeathLocDetail.trim() || selectedExitInmate?.establishmentId || '',
          ...(isHealthActor
            ? {
                attestingDoctorName: exitAuthority.trim() || currentUser.profile.fullName,
                attestingDoctorOrderNumber: exitDeathDoctorOrder.trim(),
                healthUnitName: exitDeathHealthUnit.trim(),
                deathCertificateNumber: exitDocNumber.trim(),
                prolongedHospitalNaturalDeathConfirmed: exitDeathProlongedHospital,
                autopsyDispatchedRef: exitDeathAutopsyRef.trim() || undefined
              }
            : {})
        }
      : undefined;

    const resetExitStates = () => {
      setExitSelectedItem(null);
      setExitHydratedInmate(null);
      setExitInmateProcesses([]);
      setExitModality('');
      setExitDocNumber('');
      setExitAuthority('');
      setExitReturnDueAt('');
      setExitDestAddress('');
      setKeepProcessActiveOnProvisional(false);
      setExitDate(new Date().toISOString().split('T')[0]);
      setExitNotes('');
      setApprovedByDirector(false);
      setExtinguishProcessId('');
      setChainNextProcess(false);
      setWarrantAttachmentRef('');
      setExcessPreventiveDeclared(false);
      setLegalDiplomaRef('');
      setSmeHandoverUnit('');
      setSmeDeliveryOfficer('');
      setEscapeCircumstances('');
      setEscapeExactLocation('');
      setEscapeDutyOfficers('');
      setEscapeToleranceConfirmed(false);
      setExitDeathAutopsyRef('');
      setLicenseData(buildDefaultExitLicenseData(operationalProvinceId, currentUser.profile.fullName));
      setLicenseValidation(null);
    };

    if (!apiActive) {
      const result = pnapStore.registerInmateExit(currentUser, {
        inmateId: exitInmateId,
        modality: exitModality,
        documentNumber: effectiveDocNumber,
        authorityOrDetail: effectiveAuthority,
        exitDate: effectiveExitDate,
        destinationAddress: isExitLicense ? effectiveDestAddress : undefined,
        returnDueAt: isExitLicense ? effectiveReturnDueAt : undefined,
        keepProcessActiveOnProvisional:
          exitModality === 'LIBERDADE_PROVISORIA' ? keepProcessActiveOnProvisional : undefined,
        notes: effectiveNotes,
        approvedByDirector: isDirectorOrAbove ? true : approvedByDirector,
        extinguishProcessId: extinguishProcessId || undefined,
        chainNextProcess,
        instructOnly: instructOnlyFlag,
        workflowMode: isDeathSplit ? 'NEP_SPLIT' : undefined,
        exitChecklist: exitChecklistPayload,
        escapeData: escapePayload,
        deathData: deathPayload,
        licenseData: licensePayload
      });
      if (result.success) {
        setFeedback({ type: 'ok', text: result.message });
        resetExitStates();
        setActiveTab(isExitLicense ? 'passes' : 'releases');
      } else {
        setFeedback({ type: 'err', text: result.message });
      }
      return;
    }

    setBusy(true);
    setFeedback(null);
    setConflictRefreshNeeded(false);
    try {
      const res = await registerInmateExitViaApi(exitInmateId, {
        modality: exitModality,
        documentNumber: effectiveDocNumber,
        authorityOrDetail: effectiveAuthority,
        exitDate: effectiveExitDate,
        destinationAddress: isExitLicense ? effectiveDestAddress : undefined,
        returnDueAt: isExitLicense ? effectiveReturnDueAt : undefined,
        keepProcessActiveOnProvisional:
          exitModality === 'LIBERDADE_PROVISORIA' ? keepProcessActiveOnProvisional : undefined,
        notes: effectiveNotes,
        approvedByDirector: isDirectorOrAbove ? true : approvedByDirector,
        extinguishProcessId: extinguishProcessId || undefined,
        chainNextProcess,
        instructOnly: instructOnlyFlag,
        workflowMode: isDeathSplit ? 'NEP_SPLIT' : undefined,
        exitChecklist: exitChecklistPayload,
        escapeData: escapePayload,
        deathData: deathPayload,
        licenseData: licensePayload,
        expectedVersion: selectedExitInmate?.version ?? exitSelectedItem?.version
      });
      if (res.inmate) pnapStore.upsertLiveInmate(res.inmate);
      if (res.record) pnapStore.upsertLiveRelease(res.record);
      if (res.transfer) {
        pnapStore.syncLiveTransfers([
          res.transfer,
          ...transfers.filter((t) => t.transferId !== res.transfer!.transferId)
        ]);
      }
      setFeedback({ type: 'ok', text: res.message });
      resetExitStates();
      setActiveTab(isExitLicense ? 'passes' : 'releases');
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'VERSION_CONFLICT') {
        setConflictRefreshNeeded(true);
      }
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao registar saída.' });
    } finally {
      setBusy(false);
    }
  };

  const handleRecapture = async (e: React.FormEvent) => {
    e.preventDefault();
    const recapInmateId = recapSelectedItem?.inmateId || '';
    if (!recapInmateId) {
      setFeedback({ type: 'err', text: 'Localize primeiro o recluso EVADIDO na consulta nacional.' });
      return;
    }
    const estId = recapTargetEstId || provinceEstablishments[0]?.establishmentId || '';
    if (!estId) {
      setFeedback({
        type: 'err',
        text: 'Nenhum estabelecimento configurado nesta província no Painel de Administração.'
      });
      return;
    }
    if (recapValidation && !recapValidation.valid) {
      setFeedback({ type: 'err', text: recapValidation.errors[0] });
      return;
    }
    const newProcPayload =
      recapCommittedNewCrime && recapNewProcNumber.trim()
        ? {
            processNumber: recapNewProcNumber.trim(),
            courtName: recapNewProcCourt.trim() || 'Tribunal da Comarca',
            crimeCategory: recapNewProcCrime.trim() || 'Evasão / Crime Conexo',
            preventiveWarrantRef: recapNewProcWarrantRef.trim()
          }
        : undefined;

    const resetRecapFields = () => {
      setRecapSelectedItem(null);
      setRecapHydratedInmate(null);
      setRecapInmateProcesses([]);
      setRecapDoc('');
      setRecapEscort('');
      setRecapAttachmentRef('');
      setRecapCaptureMunicipality('');
      setRecapCommittedNewCrime(false);
      setRecapNewProcNumber('');
      setRecapNewProcCourt('');
      setRecapNewProcCrime('');
      setRecapNewProcWarrantRef('');
      setRecapPersonalSearchCompleted(false);
      setRecapMedicalExamCompleted(false);
      setRecapInjuriesDetected(false);
      setRecapMedicalReportNumber('');
      setRecapIdentityValidated(false);
    };

    if (!apiActive) {
      const res = pnapStore.recaptureInmateOffline(currentUser, recapInmateId, recapDoc, recapEscort, {
        provinceId: operationalProvinceId,
        establishmentId: estId,
        identityValidated: recapIdentityValidated,
        recaptureData: recapStructuredDraft,
        newProcess: newProcPayload
      });
      setFeedback({ type: res.success ? 'ok' : 'err', text: res.message });
      if (res.success) {
        if (res.documents) {
          setLastRecapDocsArchive(res.documents);
          setRecaptureDocsBundle(res.documents);
        }
        resetRecapFields();
      }
      return;
    }

    setBusy(true);
    setFeedback(null);
    const localRecap =
      recapHydratedInmate && recapHydratedInmate.inmateId === recapInmateId
        ? recapHydratedInmate
        : allInmates.find((i) => i.inmateId === recapInmateId);
    try {
      const res = await recaptureInmateViaApi(recapInmateId, {
        provinceId: operationalProvinceId,
        establishmentId: estId,
        documentNumber: recapDoc.trim(),
        authorityOrEscort: recapEscort.trim(),
        identityValidated: recapIdentityValidated,
        recaptureData: recapStructuredDraft,
        ...(newProcPayload ? { newProcess: newProcPayload } : {}),
        expectedVersion: localRecap?.version ?? recapSelectedItem?.version
      });
      pnapStore.upsertLiveInmate(res.inmate);
      setFeedback({
        type: 'ok',
        text: `Recaptura concluída em ${operationalProvinceId.toUpperCase()}: ${res.inmate.profile.fullName} restaurado na FUR ${res.inmate.profile.matricula} (+${res.liquidation.daysInEscape}d descontados).`
      });
      if (res.documents) {
        setLastRecapDocsArchive(res.documents);
        setRecaptureDocsBundle(res.documents);
      }
      resetRecapFields();
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'VERSION_CONFLICT') {
        setConflictRefreshNeeded(true);
      }
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Erro na recaptura.' });
    } finally {
      setBusy(false);
    }
  };

  const handleFlagPassOverdue = async () => {
    const inmateId = passSelectedItem?.inmateId || '';
    if (!inmateId) return;

    if (!apiActive) {
      const res = pnapStore.flagExtrapenalPassOverdueOffline(currentUser, inmateId);
      setFeedback({ type: res.success ? 'ok' : 'err', text: res.message });
      if (res.inmate) {
        setPassHydratedInmate(res.inmate);
        setPassOutcome('CAPTURA');
      }
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      const res = await flagExtrapenalPassOverdueViaApi(inmateId, {
        expectedVersion: selectedPassInmate?.version ?? passSelectedItem?.version
      });
      pnapStore.upsertLiveInmate(res.inmate);
      setPassHydratedInmate(res.inmate);
      setPassOutcome('CAPTURA');
      setFeedback({
        type: 'ok',
        text: `Não regresso registado: ${res.inmate.profile.fullName} marcado em NAO_RETORNADO_PASSE.`
      });
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'VERSION_CONFLICT') {
        setConflictRefreshNeeded(true);
      }
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao marcar não regresso de passe.'
      });
    } finally {
      setBusy(false);
    }
  };

  const handleReturnFromPass = async (e: React.FormEvent) => {
    e.preventDefault();
    const inmateId = passSelectedItem?.inmateId || '';
    if (!inmateId || !passDoc.trim() || !passAuthority.trim()) {
      setFeedback({
        type: 'err',
        text: 'Selecione o recluso em licença/passe e preencha termo e oficial/escolta.'
      });
      return;
    }
    const passCustody =
      selectedPassInmate?.custodyState ||
      (passSelectedItem ? resolveIndexCustodyState(passSelectedItem) : undefined);
    if (passCustody === 'EVADIDO') {
      setFeedback({
        type: 'err',
        text: 'Licença já convertida em EVASÃO (Art. 76.º). Utilize o separador Recaptura (Captura de Evadido).'
      });
      return;
    }
    if (!passIdentityValidated) {
      setFeedback({
        type: 'err',
        text: 'Confirme a validação de identidade antes de concluir o regresso de licença.'
      });
      return;
    }

    const estId = passTargetEstId || provinceEstablishments[0]?.establishmentId || '';
    if (!estId) {
      setFeedback({
        type: 'err',
        text: 'Nenhum estabelecimento configurado nesta província no Painel de Administração.'
      });
      return;
    }

    if (passOutcome === 'ATRASO_JUSTIFICADO') {
      if (!passJustReason.trim() || !passJustProofRef.trim()) {
        setFeedback({
          type: 'err',
          text: 'Indique o motivo de força maior e o número do comprovativo para Atraso Justificado.'
        });
        return;
      }
      const dirPerm = canApproveExitLicenseAsDirector(
        currentUser,
        selectedPassInmate?.provinceId || operationalProvinceId,
        selectedPassInmate?.establishmentId || estId
      );
      if (!dirPerm.allowed || !passDirectorApproved) {
        setFeedback({
          type: 'err',
          text: 'Atraso Justificado exige despacho expresso do Diretor do Estabelecimento Prisional.'
        });
        return;
      }
    }

    const newProcPayload =
      passOutcome !== 'NO_PRAZO' &&
      passOutcome !== 'ATRASO_JUSTIFICADO' &&
      passNewProcNumber.trim()
        ? {
            processNumber: passNewProcNumber.trim(),
            courtName: passNewProcCourt.trim() || 'Tribunal da Comarca',
            crimeCategory: passNewProcCrime.trim() || 'Incumprimento de Passe Extrapenal'
          }
        : undefined;

    const resetPassFields = () => {
      setPassSelectedItem(null);
      setPassHydratedInmate(null);
      setPassDoc('');
      setPassAuthority('');
      setPassIdentityValidated(false);
      setPassJustReason('');
      setPassJustProofRef('');
      setPassDirectorApproved(false);
      setPassNewProcNumber('');
      setPassNewProcCourt('');
      setPassNewProcCrime('');
    };

    if (!apiActive) {
      const res = pnapStore.returnFromExtrapenalPassOffline(currentUser, inmateId, {
        outcome: passOutcome,
        provinceId: operationalProvinceId,
        establishmentId: estId,
        documentNumber: passDoc.trim(),
        authorityOrEscort: passAuthority.trim(),
        identityValidated: passIdentityValidated,
        ...(passOutcome === 'ATRASO_JUSTIFICADO'
          ? {
              justificationReason: passJustReason.trim(),
              justificationProofRef: passJustProofRef.trim(),
              directorApproved: passDirectorApproved
            }
          : {}),
        newProcess: newProcPayload
      });
      setFeedback({ type: res.success ? 'ok' : 'err', text: res.message });
      if (res.success) resetPassFields();
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      const res = await returnFromExtrapenalPassViaApi(inmateId, {
        outcome: passOutcome,
        provinceId: operationalProvinceId,
        establishmentId: estId,
        documentNumber: passDoc.trim(),
        authorityOrEscort: passAuthority.trim(),
        identityValidated: passIdentityValidated,
        ...(passOutcome === 'ATRASO_JUSTIFICADO'
          ? {
              justificationReason: passJustReason.trim(),
              justificationProofRef: passJustProofRef.trim(),
              directorApproved: passDirectorApproved
            }
          : {}),
        ...(newProcPayload ? { newProcess: newProcPayload } : {}),
        expectedVersion: selectedPassInmate?.version ?? passSelectedItem?.version
      });
      pnapStore.upsertLiveInmate(res.inmate);
      setFeedback({
        type: 'ok',
        text: `Regresso de licença [${passOutcome}] concluído na FUR ${res.inmate.profile.matricula}.`
      });
      resetPassFields();
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'VERSION_CONFLICT') {
        setConflictRefreshNeeded(true);
      }
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao registar regresso de licença.'
      });
    } finally {
      setBusy(false);
    }
  };

  const handleApprovePendingLicense = async (inmate: Inmate, decision: 'APPROVE' | 'REJECT') => {
    const rejectionReason = (pendingRejectionReasons[inmate.inmateId] || '').trim();
    if (decision === 'REJECT' && !rejectionReason) {
      setFeedback({ type: 'err', text: 'Indique o motivo da rejeição antes de devolver o pedido.' });
      return;
    }

    if (!apiActive) {
      const res = pnapStore.approvePendingExitLicenseOffline(currentUser, inmate.inmateId, {
        decision,
        rejectionReason: decision === 'REJECT' ? rejectionReason : undefined
      });
      setFeedback({ type: res.success ? 'ok' : 'err', text: res.message });
      if (res.success) {
        setPendingRejectionReasons((prev) => {
          const copy = { ...prev };
          delete copy[inmate.inmateId];
          return copy;
        });
      }
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      const res = await approvePendingExitLicenseViaApi(inmate.inmateId, {
        decision,
        rejectionReason: decision === 'REJECT' ? rejectionReason : undefined,
        expectedVersion: inmate.version
      });
      pnapStore.upsertLiveInmate(res.inmate);
      if (res.record) pnapStore.upsertLiveRelease(res.record);
      setPendingRejectionReasons((prev) => {
        const copy = { ...prev };
        delete copy[inmate.inmateId];
        return copy;
      });
      setFeedback({ type: 'ok', text: res.message });
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'VERSION_CONFLICT') {
        setConflictRefreshNeeded(true);
      }
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao despachar pedido de licença.'
      });
    } finally {
      setBusy(false);
    }
  };

  const handleFlagSpecificPassOverdue = async (inmate: Inmate) => {
    if (!apiActive) {
      const res = pnapStore.flagExtrapenalPassOverdueOffline(currentUser, inmate.inmateId);
      setFeedback({ type: res.success ? 'ok' : 'err', text: res.message });
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      const res = await flagExtrapenalPassOverdueViaApi(inmate.inmateId, {
        expectedVersion: inmate.version
      });
      pnapStore.upsertLiveInmate(res.inmate);
      setFeedback({
        type: 'ok',
        text: `Não regresso registado (Art. 76.º): ${res.inmate.profile.fullName}.`
      });
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'VERSION_CONFLICT') {
        setConflictRefreshNeeded(true);
      }
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao marcar atraso na licença.'
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSweepExpiredLicenses = async () => {
    const scope =
      currentUser.assignments.role === 'CENTRAL_ADMIN'
        ? { provinceId: operationalProvinceId }
        : {
            provinceId: operationalProvinceId,
            establishmentId: currentUser.assignments.assignedEstablishmentId
          };
    if (!apiActive) {
      const res = pnapStore.sweepExpiredExitLicensesOffline(currentUser, scope);
      setFeedback({
        type: res.success ? 'ok' : 'err',
        text: res.message
      });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const res = await expireExitLicensesSweepViaApi(scope);
      const provRes = await fetchProvinceInmatesViaApi(operationalProvinceId).catch(() => null);
      if (provRes?.inmates) {
        pnapStore.syncLiveInmates(operationalProvinceId, provRes.inmates);
      }
      setFeedback({
        type: 'ok',
        text:
          res.transitionedCount > 0
            ? `Varredura automática concluída: ${res.transitionedCount} licença(s) vencida(s) marcada(s) em ATRASO_LICENCA (cela e efetivo preservados).`
            : `Varredura automática concluída (${res.checkedCount} licença(s) verificada(s)): nenhuma licença vencida pendente.`
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao executar varredura de licenças vencidas.'
      });
    } finally {
      setBusy(false);
    }
  };

  const handleRevokeLicenseToEscape = async (inmate: Inmate) => {
    const cleanReason = revokeEscapeReason.trim();
    if (cleanReason.length < 3) {
      setFeedback({
        type: 'err',
        text: 'Informe a fundamentação/motivo da revogação e conversão em Evasão.'
      });
      return;
    }
    const banDays = Math.max(30, Math.min(730, Number(revokeBanDays) || 180));

    if (!apiActive) {
      const res = pnapStore.revokeExitLicenseToEscapeOffline(currentUser, inmate.inmateId, {
        reason: cleanReason,
        revocationBanDays: banDays
      });
      setFeedback({ type: res.success ? 'ok' : 'err', text: res.message });
      if (res.success) {
        setRevokeTargetInmateId(null);
        setRevokeEscapeReason('');
        if (passSelectedItem?.inmateId === inmate.inmateId) {
          setPassSelectedItem(null);
          setPassHydratedInmate(null);
        }
      }
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      const res = await revokeExitLicenseToEscapeViaApi(inmate.inmateId, {
        reason: cleanReason,
        revocationBanDays: banDays,
        expectedVersion: inmate.version
      });
      pnapStore.upsertLiveInmate(res.inmate);
      pnapStore.upsertLiveRelease(res.record);
      setRevokeTargetInmateId(null);
      setRevokeEscapeReason('');
      if (passSelectedItem?.inmateId === inmate.inmateId) {
        setPassSelectedItem(null);
        setPassHydratedInmate(null);
      }
      setFeedback({ type: 'ok', text: res.message });
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'VERSION_CONFLICT') {
        setConflictRefreshNeeded(true);
      }
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao converter licença em evasão.'
      });
    } finally {
      setBusy(false);
    }
  };

  const admissionMatchCustody =
    precheckResult?.custodyState ||
    (admissionLookupItem ? resolveIndexCustodyState(admissionLookupItem) : null);

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) (onBack || onClose)();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/80 backdrop-blur-sm"
    >
      <div className="bg-[#0b192c] text-white w-full max-w-3xl rounded-2xl sm:rounded-3xl shadow-2xl border border-blue-900/60 overflow-hidden flex flex-col max-h-[92dvh]">
        {/* Topo */}
        <div className="bg-[#10233f] px-3 py-3 sm:px-5 sm:py-4 border-b border-blue-800/60 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="bg-blue-600 text-white p-1.5 sm:p-2 rounded-xl shrink-0">
              <UserPlus className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="flex items-center gap-2 min-w-0 flex-wrap">
              <h2 className="text-sm sm:text-base font-bold text-white truncate">Entrada, Saída e Custódia</h2>
              <span className="text-[10px] bg-blue-950 text-blue-300 border border-blue-800 px-2 py-0.5 rounded uppercase font-semibold">
                {currentUser.assignments.role === 'CENTRAL_ADMIN'
                  ? 'Nacional'
                  : currentUser.assignments.assignedProvinceId.replace('_', ' ')}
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
              className="text-slate-400 hover:text-white bg-slate-800/60 p-1.5 sm:p-2 rounded-xl cursor-pointer shrink-0"
            >
              <X className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>
          </div>
        </div>

        {/* Abas Mobile-First */}
        <div className="flex bg-[#081220] p-2 border-b border-blue-900/60 gap-1.5 text-xs overflow-x-auto shrink-0">
          <button
            type="button"
            onClick={() => {
              setFeedback(null);
              setActiveTab('admissions');
            }}
            className={`px-3 py-1.5 rounded-xl font-medium transition-all whitespace-nowrap cursor-pointer ${
              activeTab === 'admissions' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Entradas ({admissions.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setFeedback(null);
              setActiveTab('releases');
            }}
            className={`px-3 py-1.5 rounded-xl font-medium transition-all whitespace-nowrap cursor-pointer ${
              activeTab === 'releases' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Saídas ({releases.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setFeedback(null);
              setActiveTab('transfers');
            }}
            className={`px-3 py-1.5 rounded-xl font-medium transition-all whitespace-nowrap cursor-pointer flex items-center gap-1 ${
              activeTab === 'transfers' ? 'bg-purple-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Truck className="w-3.5 h-3.5" />
            <span>
              Transferências ({transfers.filter((t) => isTransferOpenStatus(t.status)).length})
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setFeedback(null);
              setActiveTab('recapture');
            }}
            className={`px-3 py-1.5 rounded-xl font-medium transition-all whitespace-nowrap cursor-pointer flex items-center gap-1 ${
              activeTab === 'recapture' ? 'bg-rose-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Recaptura ({evadedInmatesCount})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setFeedback(null);
              setActiveTab('passes');
            }}
            className={`px-3 py-1.5 rounded-xl font-medium transition-all whitespace-nowrap cursor-pointer flex items-center gap-1 ${
              activeTab === 'passes' ? 'bg-amber-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Licenças / Passes ({passesInmatesCount})</span>
          </button>
          {canCreateAdmission.allowed && (
            <button
              type="button"
              onClick={() => {
                setFeedback(null);
                setActiveTab('new_admission');
              }}
              className={`px-3 py-1.5 rounded-xl font-semibold transition-all whitespace-nowrap cursor-pointer ml-auto ${
                activeTab === 'new_admission'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-emerald-950/60 text-emerald-300 border border-emerald-800 hover:bg-emerald-900/60'
              }`}
            >
              + Entrada
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setFeedback(null);
              setActiveTab('new_exit');
            }}
            className={`px-3 py-1.5 rounded-xl font-semibold transition-all whitespace-nowrap cursor-pointer flex items-center gap-1 ${
              !canCreateAdmission.allowed ? 'ml-auto ' : ''
            }${
              activeTab === 'new_exit'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-amber-950/50 text-amber-300 border border-amber-700/60 hover:bg-amber-900/50'
            }`}
          >
            <UserMinus className="w-3.5 h-3.5" />
            <span>+ Saída</span>
          </button>
        </div>

        {/* Feedback Inline + Botão de Recarregar em Conflito de Versão */}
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
                  onClick={handleRefreshProvinceData}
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
        <div className="p-3 sm:p-5 overflow-y-auto flex-1 text-xs">
          {activeTab === 'admissions' && (
            <AdmissionWorkflowPanel
              currentUser={currentUser}
              operationalProvinceId={operationalProvinceId}
              apiActive={apiActive}
              admissions={admissions}
              allInmates={allInmates}
              busy={busy}
              setBusy={setBusy}
              setFeedback={setFeedback}
              onOpenNewAdmission={() => {
                setFeedback(null);
                setActiveTab('new_admission');
              }}
              onOpenDossier={onOpenDossier}
            />
          )}

          {activeTab === 'releases' && (
            <ReleaseWorkflowPanel
              currentUser={currentUser}
              operationalProvinceId={operationalProvinceId}
              apiActive={apiActive}
              releases={releases}
              allInmates={allInmates}
              busy={busy}
              setBusy={setBusy}
              setFeedback={setFeedback}
              onStartNewExit={(presetInmate, presetReason) => {
                setFeedback(null);
                if (presetInmate) {
                  const estName =
                    provinceEstablishments.find((e) => e.establishmentId === presetInmate.establishmentId)?.name ||
                    presetInmate.establishmentId;
                  const provName = PROVINCES_DATA[presetInmate.provinceId]?.name || presetInmate.provinceId;
                  handleSelectExitInmate(inmateToNationalIndexItem(presetInmate, estName, provName));
                }
                if (presetReason) setExitModality(presetReason);
                setActiveTab('new_exit');
              }}
              onOpenDossier={onOpenDossier}
            />
          )}

          {activeTab === 'transfers' && (
            <TransferWorkflowPanel
              currentUser={currentUser}
              operationalProvinceId={operationalProvinceId}
              apiActive={apiActive}
              transfers={transfers}
              allInmates={allInmates}
              presetInmate={transferPresetOverride}
              busy={busy}
              setBusy={setBusy}
              setFeedback={setFeedback}
            />
          )}

          {activeTab === 'recapture' && (
            <form
              onSubmit={handleRecapture}
              className="space-y-3 max-w-2xl mx-auto bg-[#10233f] p-4 rounded-2xl border border-rose-800/40"
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="text-xs font-bold text-rose-200 flex items-center gap-1.5">
                  <RotateCcw className="w-4 h-4 text-rose-400" />
                  <span>Captura / Apresentação de Evadido (Mesma FUR)</span>
                </div>
                {lastRecapDocsArchive && (
                  <button
                    type="button"
                    onClick={() => setRecaptureDocsBundle(lastRecapDocsArchive)}
                    className="bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-600 px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5 text-rose-300" />
                    <span>Último Pacote (4 Docs)</span>
                  </button>
                )}
              </div>

              <InmateSmartFinder
                currentUser={currentUser}
                provinceId={operationalProvinceId}
                apiActive={apiActive}
                custodyScope="EVADIDO"
                restrictToOperableJurisdiction={false}
                selectedItem={recapSelectedItem}
                onSelect={handleSelectRecapInmate}
                onClear={() => {
                  setRecapSelectedItem(null);
                  setRecapHydratedInmate(null);
                  setRecapInmateProcesses([]);
                  setRecapIdentityValidated(false);
                }}
                placeholder="Procurar EVADIDO nas 21 províncias (nome, matrícula, BI, parente)..."
                emptyHint="Nenhum recluso em estado EVADIDO encontrado no índice nacional."
              />

              {/* Reingresso com Transferência Automática */}
              {selectedRecapInmate && recapIsTransferReentry && (
                <div className="bg-amber-950/70 border border-amber-600/70 rounded-xl px-3 py-2 text-[11px] text-amber-200 flex items-center justify-between gap-2">
                  <span className="font-semibold">
                    Reingresso com Transferência Automática ({selectedRecapInmate.provinceId.toUpperCase()} ➔{' '}
                    {operationalProvinceId.toUpperCase()}) · Mesma FUR mantida
                  </span>
                  <span className="font-mono text-[10px] bg-amber-900/70 px-2 py-0.5 rounded">
                    AUTO-TRANSFERÊNCIA
                  </span>
                </div>
              )}

              {/* Pré-visualização da Liquidação Matemática da Pena */}
              {recapLiquidationPreview && (
                <div className="bg-[#0b192c] border border-blue-800/70 rounded-xl p-3 space-y-2 text-[11px]">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="font-bold text-sky-200 flex items-center gap-1.5">
                      <Scale className="w-3.5 h-3.5 text-sky-400" />
                      <span>Recálculo Penal · Dias_fuga = D_cap − D_ev</span>
                    </span>
                    <span className="font-mono bg-rose-950 text-rose-200 border border-rose-700/70 px-2 py-0.5 rounded font-bold tabular-nums">
                      D_ev {recapLiquidationPreview.escapeDate} ➔ D_cap {recapLiquidationPreview.captureDate} (+
                      {recapLiquidationPreview.daysInEscape}d)
                    </span>
                  </div>

                  {recapLiquidationPreview.isCondemnedSentence ? (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-[10px] tabular-nums">
                      <div className="bg-[#10233f] border border-blue-900/60 rounded-lg p-2">
                        <span className="text-slate-400 font-sans block">1/4 Pena</span>
                        <span className="text-slate-400 line-through block">
                          {recapLiquidationPreview.previousQuarterDate || '—'}
                        </span>
                        <strong className="text-white">{recapLiquidationPreview.newQuarterDate || '—'}</strong>
                      </div>
                      <div className="bg-[#10233f] border border-blue-900/60 rounded-lg p-2">
                        <span className="text-slate-400 font-sans block">1/2 Pena (LC)</span>
                        <span className="text-slate-400 line-through block">
                          {recapLiquidationPreview.previousHalfDate || '—'}
                        </span>
                        <strong className="text-white">{recapLiquidationPreview.newHalfDate || '—'}</strong>
                      </div>
                      <div className="bg-[#10233f] border border-blue-900/60 rounded-lg p-2">
                        <span className="text-slate-400 font-sans block">2/3 Pena (LC)</span>
                        <span className="text-slate-400 line-through block">
                          {recapLiquidationPreview.previousTwoThirdsDate || '—'}
                        </span>
                        <strong className="text-white">{recapLiquidationPreview.newTwoThirdsDate || '—'}</strong>
                      </div>
                      <div className="bg-[#10233f] border border-rose-800/60 rounded-lg p-2">
                        <span className="text-rose-300 font-sans font-semibold block">Termo da Pena</span>
                        <span className="text-slate-400 line-through block">
                          {recapLiquidationPreview.previousEndDate || '—'}
                        </span>
                        <strong className="text-rose-200">{recapLiquidationPreview.newEndDate || '—'}</strong>
                      </div>
                    </div>
                  ) : (
                    <div className="text-slate-300 font-mono text-[10px]">
                      Situação Preventiva · Suspensão de custódia registada (+{recapLiquidationPreview.daysInEscape} dia(s)).
                    </div>
                  )}
                </div>
              )}

              {/* BLOCO A — Identificação & Dados da Captura */}
              <div className="bg-[#0b192c] p-3 rounded-xl border border-blue-900/60 space-y-2">
                <div className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
                  Bloco A · Captura / Apresentação &amp; Estabelecimento Recetor
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <select
                    value={recapReentryMode}
                    onChange={(e) => setRecapReentryMode(e.target.value as RecaptureReentryMode)}
                    aria-label="Modalidade de reingresso"
                    className="bg-[#10233f] border border-blue-800/80 rounded-lg px-2.5 py-2 text-white cursor-pointer"
                  >
                    {(Object.keys(RECAPTURE_REENTRY_MODE_LABELS) as RecaptureReentryMode[]).map(
                      (mode) => (
                        <option key={mode} value={mode}>
                          {RECAPTURE_REENTRY_MODE_LABELS[mode]}
                        </option>
                      )
                    )}
                  </select>

                  <input
                    type="datetime-local"
                    value={recapCapturedAt}
                    onChange={(e) => setRecapCapturedAt(e.target.value)}
                    aria-label="Data e hora da captura"
                    className="bg-[#10233f] border border-blue-800/80 rounded-lg px-2.5 py-2 text-white font-mono"
                    required
                  />

                  <select
                    value={recapCapturingOrgan}
                    onChange={(e) =>
                      setRecapCapturingOrgan(e.target.value as RecaptureCapturingOrgan)
                    }
                    aria-label="Órgão captor"
                    className="bg-[#10233f] border border-blue-800/80 rounded-lg px-2.5 py-2 text-white cursor-pointer"
                  >
                    {(Object.keys(RECAPTURE_ORGAN_LABELS) as RecaptureCapturingOrgan[]).map(
                      (organ) => (
                        <option key={organ} value={organ}>
                          {RECAPTURE_ORGAN_LABELS[organ]}
                        </option>
                      )
                    )}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={recapCaptureProvince}
                    onChange={(e) => setRecapCaptureProvince(e.target.value)}
                    placeholder="Província da Captura *"
                    className="bg-[#10233f] border border-blue-800/80 rounded-lg px-2.5 py-2 text-white placeholder:text-slate-500"
                    required
                  />
                  <input
                    type="text"
                    value={recapCaptureMunicipality}
                    onChange={(e) => setRecapCaptureMunicipality(e.target.value)}
                    placeholder="Município / Local *"
                    className="bg-[#10233f] border border-blue-800/80 rounded-lg px-2.5 py-2 text-white placeholder:text-slate-500"
                    required
                  />
                  {provinceEstablishments.length > 0 && (
                    <select
                      value={recapTargetEstId}
                      onChange={(e) => setRecapTargetEstId(e.target.value)}
                      aria-label="Estabelecimento de receção da recaptura"
                      className="bg-[#10233f] border border-blue-800/80 rounded-lg px-2.5 py-2 text-white cursor-pointer"
                    >
                      {provinceEstablishments.map((est) => (
                        <option key={est.establishmentId} value={est.establishmentId}>
                          Recetor ({operationalProvinceId.toUpperCase()}): {est.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={recapDoc}
                    onChange={(e) => setRecapDoc(e.target.value)}
                    placeholder="N.º Auto Captura / Ofício *"
                    aria-label="Auto de recaptura"
                    className="bg-[#10233f] border border-blue-800/80 rounded-lg px-2.5 py-2 text-white font-mono placeholder:text-slate-500"
                    required
                  />
                  <input
                    type="text"
                    value={recapEscort}
                    onChange={(e) => setRecapEscort(e.target.value)}
                    placeholder="Oficial / Escolta Entrega *"
                    aria-label="Escolta de recaptura"
                    className="bg-[#10233f] border border-blue-800/80 rounded-lg px-2.5 py-2 text-white placeholder:text-slate-500"
                    required
                  />
                  <input
                    type="text"
                    value={recapAttachmentRef}
                    onChange={(e) => setRecapAttachmentRef(e.target.value)}
                    placeholder="Ref. Anexo Digital do Auto *"
                    className="bg-[#10233f] border border-blue-800/80 rounded-lg px-2.5 py-2 text-white font-mono placeholder:text-slate-500"
                    required
                  />
                </div>

                <label className="flex items-center gap-2 text-[11px] text-amber-200 pt-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={recapCommittedNewCrime}
                    onChange={(e) => setRecapCommittedNewCrime(e.target.checked)}
                    className="rounded accent-amber-500"
                  />
                  <span>Cometeu novo crime durante a evasão? (Ligação «Cadeia a Cadeia»)</span>
                </label>

                {recapCommittedNewCrime && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                    <input
                      type="text"
                      value={recapNewProcNumber}
                      onChange={(e) => setRecapNewProcNumber(e.target.value)}
                      placeholder="N.º Novo Processo *"
                      className="bg-[#10233f] border border-amber-700/70 rounded-lg px-2.5 py-1.5 text-white font-mono"
                      required
                    />
                    <input
                      type="text"
                      value={recapNewProcWarrantRef}
                      onChange={(e) => setRecapNewProcWarrantRef(e.target.value)}
                      placeholder="N.º Mandado Prisão Preventiva *"
                      className="bg-[#10233f] border border-amber-700/70 rounded-lg px-2.5 py-1.5 text-white font-mono"
                      required
                    />
                    <input
                      type="text"
                      value={recapNewProcCourt}
                      onChange={(e) => setRecapNewProcCourt(e.target.value)}
                      placeholder="Tribunal / PGR *"
                      className="bg-[#10233f] border border-amber-700/70 rounded-lg px-2.5 py-1.5 text-white"
                      required
                    />
                    <input
                      type="text"
                      value={recapNewProcCrime}
                      onChange={(e) => setRecapNewProcCrime(e.target.value)}
                      placeholder="Tipologia Criminal *"
                      className="bg-[#10233f] border border-amber-700/70 rounded-lg px-2.5 py-1.5 text-white"
                      required
                    />
                  </div>
                )}
              </div>

              {/* BLOCO B — Ordem Interna + Saúde (Art. 13.º NEP) */}
              <div className="bg-[#0b192c] p-3 rounded-xl border border-blue-900/60 space-y-2">
                <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                  Bloco B · Revista Pessoal &amp; Exame Médico Imediato (Art. 13.º NEP)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                  <label className="flex items-center gap-2 bg-[#10233f] px-2.5 py-2 rounded-lg border border-blue-900/60 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={recapPersonalSearchCompleted}
                      onChange={(e) => setRecapPersonalSearchCompleted(e.target.checked)}
                      className="rounded accent-emerald-500"
                    />
                    <span>Revista pessoal concluída *</span>
                  </label>
                  <label className="flex items-center gap-2 bg-[#10233f] px-2.5 py-2 rounded-lg border border-blue-900/60 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={recapMedicalExamCompleted}
                      onChange={(e) => setRecapMedicalExamCompleted(e.target.checked)}
                      className="rounded accent-emerald-500"
                    />
                    <span>Exame médico imediato *</span>
                  </label>
                  <label className="flex items-center gap-2 bg-[#10233f] px-2.5 py-2 rounded-lg border border-blue-900/60 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={recapInjuriesDetected}
                      onChange={(e) => setRecapInjuriesDetected(e.target.checked)}
                      className="rounded accent-rose-500"
                    />
                    <span>Lesões detetadas</span>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={recapSeizedPropertySummary}
                    onChange={(e) => setRecapSeizedPropertySummary(e.target.value)}
                    placeholder="Espólio / bens apreendidos *"
                    className="bg-[#10233f] border border-blue-800/80 rounded-lg px-2.5 py-2 text-white placeholder:text-slate-500"
                    required
                  />
                  <input
                    type="text"
                    value={recapMedicalReportNumber}
                    onChange={(e) => setRecapMedicalReportNumber(e.target.value)}
                    placeholder="N.º Boletim Clínico *"
                    className="bg-[#10233f] border border-blue-800/80 rounded-lg px-2.5 py-2 text-white font-mono placeholder:text-slate-500"
                    required
                  />
                  <input
                    type="text"
                    value={recapMedicalFindings}
                    onChange={(e) => setRecapMedicalFindings(e.target.value)}
                    placeholder="Integridade física / observações *"
                    className="bg-[#10233f] border border-blue-800/80 rounded-lg px-2.5 py-2 text-white placeholder:text-slate-500"
                    required
                  />
                </div>
              </div>

              {/* BLOCO C — Disciplina, Regime & Licenças (Art. 171.º–175.º NEP) */}
              <div className="bg-[#0b192c] p-3 rounded-xl border border-rose-800/60 space-y-2">
                <div className="text-[10px] font-bold uppercase tracking-wider text-rose-300">
                  Bloco C · Disciplina (Falta Grave), Regime Fechado &amp; Bloqueio de Licenças
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={recapDisciplinaryCaseRef}
                    onChange={(e) => setRecapDisciplinaryCaseRef(e.target.value)}
                    placeholder="N.º Processo Disciplinar (Falta Grave) *"
                    className="bg-[#10233f] border border-rose-800/70 rounded-lg px-2.5 py-2 text-white font-mono"
                    required
                  />
                  <select
                    value={recapRegimePlaced}
                    onChange={(e) =>
                      setRecapRegimePlaced(e.target.value as 'FECHADO' | 'OBSERVACAO_SEGURANCA')
                    }
                    aria-label="Regime de segurança na reentrada"
                    className="bg-[#10233f] border border-rose-800/70 rounded-lg px-2.5 py-2 text-white cursor-pointer"
                  >
                    <option value="OBSERVACAO_SEGURANCA">
                      Pavilhão Segurança / Observação (Regime Fechado)
                    </option>
                    <option value="FECHADO">Regime Fechado Estrito (Sem Aberto/Semiaberto)</option>
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                  <label className="flex items-center gap-2 bg-[#10233f] px-2.5 py-2 rounded-lg border border-rose-700/50 text-rose-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={recapLicenseBlockedUntilCouncil}
                      onChange={(e) => setRecapLicenseBlockedUntilCouncil(e.target.checked)}
                      className="rounded accent-rose-500"
                    />
                    <span>Bloquear licenças até deliberação do Conselho Técnico *</span>
                  </label>
                  <label className="flex items-center gap-2 bg-[#10233f] px-2.5 py-2 rounded-lg border border-rose-700/50 text-rose-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={recapIdentityValidated}
                      onChange={(e) => setRecapIdentityValidated(e.target.checked)}
                      className="rounded accent-rose-500"
                    />
                    <span>Identidade biométrica/FUR validada *</span>
                  </label>
                </div>
              </div>

              {recapValidation && !recapValidation.valid && (
                <div className="bg-rose-950/60 border border-rose-700/60 rounded-xl px-3 py-2 text-[11px] text-rose-200">
                  Pendência legal: {recapValidation.errors[0]}
                </div>
              )}

              <div className="pt-1 flex justify-end">
                <button
                  type="submit"
                  disabled={busy || !recapSelectedItem || Boolean(recapValidation && !recapValidation.valid)}
                  className="bg-rose-600 hover:bg-rose-500 text-white font-bold px-5 py-2 rounded-xl cursor-pointer disabled:opacity-50"
                >
                  Confirmar Reingresso &amp; Gerar 4 Documentos
                </button>
              </div>
            </form>
          )}

          {activeTab === 'passes' && (
            <div className="space-y-4 max-w-2xl mx-auto">
              {canManageLicenseOverdueOrRevoke(currentUser, operationalProvinceId).allowed && (
                <div className="bg-[#10233f] px-3.5 py-2.5 rounded-2xl border border-amber-700/40 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="text-slate-300">
                    <span className="font-bold text-amber-200">Controlo Automático de Prazos (Art. 76.º)</span>
                    <span className="text-[11px] text-slate-400 block">
                      Marca automaticamente licenças expiradas para ATRASO_LICENCA mantendo cela e efetivo reservados.
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleSweepExpiredLicenses}
                    className="bg-orange-700 hover:bg-orange-600 text-white font-bold px-3 py-1.5 rounded-xl text-[11px] cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    Expirar Atrasos (Cron)
                  </button>
                </div>
              )}

              {/* 1. Pedidos a Aguardar Despacho do Diretor */}
              {pendingLicenseInmates.length > 0 && (
                <div className="bg-[#10233f] p-3.5 rounded-2xl border border-blue-700/60 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-blue-200 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-blue-400" />
                      <span>Pedidos a Aguardar Despacho do Diretor ({pendingLicenseInmates.length})</span>
                    </span>
                  </div>
                  <div className="space-y-2">
                    {pendingLicenseInmates.map((inm) => {
                      const pend = inm.pendingExitLicense!;
                      const lic = pend.licenseData;
                      const dirPerm = canApproveExitLicenseAsDirector(
                        currentUser,
                        inm.provinceId,
                        inm.establishmentId
                      );
                      return (
                        <div
                          key={inm.inmateId}
                          className="bg-[#0b192c] border border-blue-900/70 rounded-xl p-3 space-y-2 text-[11px]"
                        >
                          <div className="flex items-start justify-between gap-2 flex-wrap">
                            <div>
                              <div className="font-bold text-white">
                                {inm.profile.fullName}{' '}
                                <span className="font-mono text-slate-400 font-normal">
                                  ({inm.profile.matricula})
                                </span>
                              </div>
                              <div className="text-slate-300 font-mono mt-0.5">
                                {lic ? EXIT_LICENSE_SHORT_LABELS[lic.licenseType] : 'Licença'} · Guia{' '}
                                {pend.guideNumber || pend.documentNumber} ·{' '}
                                {pend.issuedAt.replace('T', ' ').slice(0, 16)} ➔{' '}
                                {pend.returnDueAt.replace('T', ' ').slice(0, 16)}
                              </div>
                              {pend.destinationAddress && (
                                <div className="text-slate-400 mt-0.5">{pend.destinationAddress}</div>
                              )}
                              {lic?.technicalOpinions && (
                                <div className="text-slate-400 mt-0.5">
                                  Pareceres: Reab. ({lic.technicalOpinions.rehabEvolutionRating}) · Ordem Int. (
                                  {lic.technicalOpinions.disciplinaryClearConfirmed ? 'Regular' : 'Irregular'})
                                </div>
                              )}
                            </div>
                            <span className="px-2 py-0.5 rounded bg-blue-950 text-blue-200 border border-blue-700 font-bold text-[10px]">
                              {EXIT_LICENSE_STATUS_LABELS.AGUARDA_DESPACHO_DIRETOR}
                            </span>
                          </div>

                          {dirPerm.allowed ? (
                            <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-blue-900/50">
                              <input
                                type="text"
                                value={pendingRejectionReasons[inm.inmateId] || ''}
                                onChange={(e) =>
                                  setPendingRejectionReasons((prev) => ({
                                    ...prev,
                                    [inm.inmateId]: e.target.value
                                  }))
                                }
                                placeholder="Motivo de rejeição (obrigatório p/ rejeitar)"
                                className="flex-1 min-w-[180px] bg-[#10233f] border border-blue-800/80 rounded-lg px-2.5 py-1.5 text-white text-[11px]"
                              />
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleApprovePendingLicense(inm, 'REJECT')}
                                className="bg-rose-900/70 hover:bg-rose-800 text-rose-100 font-bold px-3 py-1.5 rounded-lg cursor-pointer disabled:opacity-50"
                              >
                                Rejeitar
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleApprovePendingLicense(inm, 'APPROVE')}
                                className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-3 py-1.5 rounded-lg cursor-pointer disabled:opacity-50"
                              >
                                Aprovar &amp; Emitir Guia
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1.5 text-[10px] text-amber-300">
                              <Lock className="w-3 h-3 shrink-0" />
                              <span>{dirPerm.reason}</span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 2. Licenças Ativas e Alarmes de Atraso (Art. 76.º) */}
              {activePassInmates.length > 0 && (
                <div className="bg-[#10233f] p-3.5 rounded-2xl border border-amber-700/50 space-y-2.5">
                  <div className="text-xs font-bold text-amber-200 flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                    <span>Licenças Ativas &amp; Alarmes de Regresso ({activePassInmates.length})</span>
                  </div>
                  <div className="space-y-2">
                    {activePassInmates.map((inm) => {
                      const pass = inm.activePass;
                      const overdue =
                        inm.custodyState === 'NAO_RETORNADO_PASSE' || isExitLicenseOverdue(pass);
                      const revPerm = canManageLicenseOverdueOrRevoke(
                        currentUser,
                        inm.provinceId,
                        inm.establishmentId
                      );
                      const isRevokingThis = revokeTargetInmateId === inm.inmateId;
                      return (
                        <div
                          key={inm.inmateId}
                          className={`bg-[#0b192c] rounded-xl p-3 space-y-2 text-[11px] border ${
                            overdue ? 'border-rose-700/70' : 'border-amber-800/60'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2 flex-wrap">
                            <div>
                              <div className="font-bold text-white flex items-center gap-1.5 flex-wrap">
                                <span>{inm.profile.fullName}</span>
                                <span className="font-mono text-slate-400 font-normal">
                                  ({inm.profile.matricula})
                                </span>
                                {overdue && (
                                  <span className="bg-rose-950 text-rose-200 border border-rose-600 px-1.5 py-0.5 rounded font-bold text-[9px]">
                                    EM ATRASO · ART. 76.º
                                  </span>
                                )}
                              </div>
                              <div className="text-slate-300 font-mono mt-0.5">
                                {pass?.licenseData
                                  ? EXIT_LICENSE_SHORT_LABELS[pass.licenseData.licenseType]
                                  : 'Passe Extrapenal'}{' '}
                                · Guia {pass?.guideNumber || pass?.documentNumber || '—'} · Limite:{' '}
                                {(pass?.returnDueAt || '—').replace('T', ' ').slice(0, 16)}
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {pass && (
                                <button
                                  type="button"
                                  onClick={() => setPrintLicenseTarget({ inmate: inm, pass })}
                                  className="bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold px-2.5 py-1 rounded-lg flex items-center gap-1 cursor-pointer"
                                >
                                  <Printer className="w-3 h-3" />
                                  <span>Guia</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  const estName =
                                    provinceEstablishments.find(
                                      (e) => e.establishmentId === inm.establishmentId
                                    )?.name || inm.establishmentId;
                                  const provName =
                                    PROVINCES_DATA[inm.provinceId]?.name || inm.provinceId;
                                  handleSelectPassInmate(
                                    inmateToNationalIndexItem(inm, estName, provName)
                                  );
                                }}
                                className="bg-amber-600 hover:bg-amber-500 text-slate-950 font-bold px-2.5 py-1 rounded-lg cursor-pointer"
                              >
                                Registo Regresso
                              </button>
                              {revPerm.allowed && inm.custodyState === 'EM_PASSE_EXTRAPENAL' && overdue && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleFlagSpecificPassOverdue(inm)}
                                  className="bg-orange-700 hover:bg-orange-600 text-white font-bold px-2.5 py-1 rounded-lg cursor-pointer disabled:opacity-50"
                                >
                                  Marcar Atraso
                                </button>
                              )}
                              {revPerm.allowed && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setRevokeTargetInmateId(isRevokingThis ? null : inm.inmateId)
                                  }
                                  className="bg-rose-900/80 hover:bg-rose-800 text-rose-100 font-bold px-2.5 py-1 rounded-lg cursor-pointer"
                                >
                                  Converter em Evasão
                                </button>
                              )}
                            </div>
                          </div>

                          {isRevokingThis && (
                            <div className="pt-2 border-t border-rose-800/60 grid grid-cols-1 sm:grid-cols-[1fr_110px_auto] gap-2 items-center">
                              <input
                                type="text"
                                value={revokeEscapeReason}
                                onChange={(e) => setRevokeEscapeReason(e.target.value)}
                                placeholder="Fundamentação (atraso injustificado / incumprimento) *"
                                className="bg-[#10233f] border border-rose-700/70 rounded-lg px-2.5 py-1.5 text-white text-[11px]"
                              />
                              <input
                                type="number"
                                min={30}
                                max={730}
                                value={revokeBanDays}
                                onChange={(e) => setRevokeBanDays(e.target.value)}
                                placeholder="Interdição (d)"
                                aria-label="Dias de interdição"
                                className="bg-[#10233f] border border-rose-700/70 rounded-lg px-2.5 py-1.5 text-white font-mono text-[11px]"
                              />
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleRevokeLicenseToEscape(inm)}
                                className="bg-rose-600 hover:bg-rose-500 text-white font-bold px-3 py-1.5 rounded-lg cursor-pointer disabled:opacity-50"
                              >
                                Confirmar Evasão
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 3. Formulário de Regresso / Captura de Licença */}
              <form
                onSubmit={handleReturnFromPass}
                className="space-y-3 bg-[#10233f] p-4 rounded-2xl border border-amber-700/50"
              >
                <InmateSmartFinder
                  currentUser={currentUser}
                  provinceId={operationalProvinceId}
                  apiActive={apiActive}
                  custodyScope="PASSE_EXTRAPENAL"
                  restrictToOperableJurisdiction={false}
                  selectedItem={passSelectedItem}
                  onSelect={handleSelectPassInmate}
                  onClear={() => {
                    setPassSelectedItem(null);
                    setPassHydratedInmate(null);
                    setPassIdentityValidated(false);
                  }}
                  placeholder="Procurar recluso EM LICENÇA DE SAÍDA ou EM ATRASO (21 províncias)..."
                  emptyHint="Nenhuma licença ativa ou vencida encontrada."
                />

                {passSelectedItem && (
                  <div className="bg-[#0b192c] p-3 rounded-xl border border-amber-800/60 flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-0.5 text-[11px]">
                      <div className="font-bold text-amber-300">
                        {resolveIndexCustodyState(passSelectedItem)}
                        {(selectedPassInmate?.activePass?.returnDueAt || passSelectedItem.passDueAt) && (
                          <span className="ml-2 font-mono text-white">
                            · Limite:{' '}
                            {(
                              selectedPassInmate?.activePass?.returnDueAt ||
                              passSelectedItem.passDueAt ||
                              ''
                            ).replace('T', ' ')}
                          </span>
                        )}
                        {isPassOverdue(
                          selectedPassInmate?.activePass?.returnDueAt || passSelectedItem.passDueAt
                        ) && (
                          <span className="ml-2 bg-orange-950 text-orange-300 border border-orange-600 px-1.5 py-0.5 rounded font-bold text-[9px]">
                            PRAZO EXPIRADO
                          </span>
                        )}
                      </div>
                      {selectedPassInmate?.activePass && (
                        <div className="text-slate-400 font-mono">
                          Guia {selectedPassInmate.activePass.guideNumber || selectedPassInmate.activePass.documentNumber} · Cela reservada:{' '}
                          {selectedPassInmate.activePass.reservedCellId}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      {selectedPassInmate?.activePass && (
                        <button
                          type="button"
                          onClick={() =>
                            setPrintLicenseTarget({
                              inmate: selectedPassInmate,
                              pass: selectedPassInmate.activePass!
                            })
                          }
                          className="bg-slate-800 hover:bg-slate-700 text-white font-semibold px-3 py-1.5 rounded-xl text-[11px] flex items-center gap-1 cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>Imprimir Guia</span>
                        </button>
                      )}
                      {resolveIndexCustodyState(passSelectedItem) === 'EM_PASSE_EXTRAPENAL' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={handleFlagPassOverdue}
                          className="bg-orange-600 hover:bg-orange-500 text-white font-bold px-3 py-1.5 rounded-xl text-[11px] cursor-pointer disabled:opacity-50"
                        >
                          Registar Não Regresso
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {passSelectedItem &&
                  (selectedPassInmate?.custodyState === 'EVADIDO' ||
                    resolveIndexCustodyState(passSelectedItem) === 'EVADIDO') && (
                    <div className="bg-rose-950/80 border border-rose-600 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-rose-100">
                      <span>
                        Licença já convertida em <strong>EVASÃO (Art. 76.º)</strong>. Reingresso exige fluxo completo de Captura de Evadido.
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setRecapSelectedItem(passSelectedItem);
                          if (selectedPassInmate) setRecapHydratedInmate(selectedPassInmate);
                          setActiveTab('recapture');
                        }}
                        className="bg-rose-600 hover:bg-rose-500 text-white font-bold px-3 py-1.5 rounded-lg cursor-pointer"
                      >
                        Abrir Captura de Evadido
                      </button>
                    </div>
                  )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select
                    value={passOutcome}
                    onChange={(e) =>
                      setPassOutcome(
                        e.target.value as
                          | 'NO_PRAZO'
                          | 'ATRASO_JUSTIFICADO'
                          | 'APRESENTACAO_VOLUNTARIA'
                          | 'CAPTURA'
                      )
                    }
                    aria-label="Modalidade de regresso de licença"
                    className="w-full bg-[#0b192c] border border-blue-800/80 rounded-xl px-3 py-2 text-white cursor-pointer"
                  >
                    <option value="NO_PRAZO">Regresso Dentro do Prazo</option>
                    <option value="ATRASO_JUSTIFICADO">
                      Atraso Justificado (Força Maior · Despacho Diretor)
                    </option>
                    <option value="APRESENTACAO_VOLUNTARIA">Apresentação Voluntária</option>
                    <option value="CAPTURA">Captura (Qualquer Província)</option>
                  </select>

                  {provinceEstablishments.length > 0 && (
                    <select
                      value={passTargetEstId}
                      onChange={(e) => setPassTargetEstId(e.target.value)}
                      aria-label="Estabelecimento recetor"
                      className="w-full bg-[#0b192c] border border-blue-800/80 rounded-xl px-3 py-2 text-white cursor-pointer"
                    >
                      {provinceEstablishments.map((est) => (
                        <option key={est.establishmentId} value={est.establishmentId}>
                          Recetor ({operationalProvinceId.toUpperCase()}): {est.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {passOutcome === 'ATRASO_JUSTIFICADO' && (
                  <div className="bg-[#0b192c] p-3 rounded-xl border border-amber-700/60 space-y-2">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                      Força Maior Comprovada (Sem Desconto Penal · Art. 76.º)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={passJustReason}
                        onChange={(e) => setPassJustReason(e.target.value)}
                        placeholder="Motivo comprovado (ex.: internamento urgência) *"
                        className="bg-[#10233f] border border-amber-800/80 rounded-lg px-2.5 py-2 text-white placeholder:text-slate-500"
                        required
                      />
                      <input
                        type="text"
                        value={passJustProofRef}
                        onChange={(e) => setPassJustProofRef(e.target.value)}
                        placeholder="N.º Documento Justificativo (Boletim / Atestado) *"
                        className="bg-[#10233f] border border-amber-800/80 rounded-lg px-2.5 py-2 text-white font-mono placeholder:text-slate-500"
                        required
                      />
                    </div>
                    {canApproveExitLicenseAsDirector(
                      currentUser,
                      selectedPassInmate?.provinceId || operationalProvinceId,
                      selectedPassInmate?.establishmentId || passTargetEstId
                    ).allowed ? (
                      <label className="flex items-center gap-2 text-[11px] text-emerald-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={passDirectorApproved}
                          onChange={(e) => setPassDirectorApproved(e.target.checked)}
                          className="rounded accent-emerald-500"
                        />
                        <span>Despacho do Diretor do EP validando a justificação *</span>
                      </label>
                    ) : (
                      <div className="flex items-center gap-1.5 text-[11px] text-rose-300">
                        <Lock className="w-3.5 h-3.5 shrink-0" />
                        <span>Bloqueado: Atraso Justificado exige despacho do Diretor do EP.</span>
                      </div>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={passDoc}
                    onChange={(e) => setPassDoc(e.target.value)}
                    placeholder="N.º Termo / Auto de Regresso *"
                    className="w-full bg-[#0b192c] border border-blue-800/80 rounded-xl px-3 py-2 text-white font-mono placeholder:text-slate-500"
                    required
                  />
                  <input
                    type="text"
                    value={passAuthority}
                    onChange={(e) => setPassAuthority(e.target.value)}
                    placeholder="Oficial / Escolta *"
                    className="w-full bg-[#0b192c] border border-blue-800/80 rounded-xl px-3 py-2 text-white placeholder:text-slate-500"
                    required
                  />
                </div>

                {passOutcome !== 'NO_PRAZO' && passOutcome !== 'ATRASO_JUSTIFICADO' && (
                  <div className="bg-[#0b192c] p-2.5 rounded-xl border border-blue-900/50 space-y-2">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Novo Processo por Incumprimento (opcional)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="text"
                        value={passNewProcNumber}
                        onChange={(e) => setPassNewProcNumber(e.target.value)}
                        placeholder="N.º Processo"
                        className="bg-[#10233f] border border-blue-900 rounded-lg px-2.5 py-1.5 text-white font-mono"
                      />
                      <input
                        type="text"
                        value={passNewProcCourt}
                        onChange={(e) => setPassNewProcCourt(e.target.value)}
                        placeholder="Tribunal"
                        className="bg-[#10233f] border border-blue-900 rounded-lg px-2.5 py-1.5 text-white"
                      />
                      <input
                        type="text"
                        value={passNewProcCrime}
                        onChange={(e) => setPassNewProcCrime(e.target.value)}
                        placeholder="Tipologia"
                        className="bg-[#10233f] border border-blue-900 rounded-lg px-2.5 py-1.5 text-white"
                      />
                    </div>
                  </div>
                )}

                <label className="flex items-center gap-2 bg-[#0b192c] p-2.5 rounded-xl border border-amber-700/50 text-[11px] text-amber-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={passIdentityValidated}
                    onChange={(e) => setPassIdentityValidated(e.target.checked)}
                    className="rounded accent-amber-500"
                  />
                  <span>Identidade confirmada na consulta nacional para reintegração da FUR *</span>
                </label>

                <div className="pt-1 flex justify-end">
                  <button
                    type="submit"
                    disabled={
                      busy ||
                      !passSelectedItem ||
                      !passIdentityValidated ||
                      selectedPassInmate?.custodyState === 'EVADIDO' ||
                      (passSelectedItem ? resolveIndexCustodyState(passSelectedItem) === 'EVADIDO' : false)
                    }
                    className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold px-5 py-2 rounded-xl cursor-pointer disabled:opacity-50"
                  >
                    Confirmar Regresso de Licença
                  </button>
                </div>
              </form>
            </div>
          )}

          {activeTab === 'new_admission' && (
            <div className="space-y-3 max-w-xl mx-auto">
              {/* Passo 1: Verificação Nacional Prévia (1 Pessoa = 1 FUR) */}
              <div className="bg-[#10233f] p-4 rounded-2xl border border-blue-800/60 space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 text-blue-300 font-bold">
                    <Search className="w-4 h-4" />
                    <span>1. Consulta Nacional Prévia (21 Províncias)</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAdmissionLookupItem(null);
                      setPrecheckResult(null);
                      setReentryInmate(null);
                      setShowNewPersonForm((v) => !v);
                    }}
                    className="text-[11px] bg-emerald-950/80 hover:bg-emerald-900 text-emerald-300 border border-emerald-700/70 px-2.5 py-1 rounded-lg font-semibold cursor-pointer"
                  >
                    {showNewPersonForm ? 'Ocultar Formulário Novo' : 'Sem registo · Nova 1ª Admissão'}
                  </button>
                </div>

                <InmateSmartFinder
                  currentUser={currentUser}
                  provinceId={operationalProvinceId}
                  apiActive={apiActive}
                  custodyScope="ALL"
                  restrictToOperableJurisdiction={false}
                  selectedItem={admissionLookupItem}
                  onSelect={handleSelectAdmissionMatch}
                  onClear={() => {
                    setAdmissionLookupItem(null);
                    setPrecheckResult(null);
                    setReentryInmate(null);
                  }}
                  placeholder="Verificar cidadão antes de criar FUR (nome, BI, matrícula, parente, tel)..."
                  emptyHint="Nenhum registo nacional encontrado. Clique em «Sem registo · Nova 1ª Admissão»."
                />

                {precheckResult?.found && (
                  <div className="bg-[#0b192c] border border-blue-800/70 rounded-xl p-2.5 space-y-1.5 text-[11px]">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-slate-300 font-semibold">
                        Estado: <strong className="text-white">{admissionMatchCustody}</strong>
                      </span>
                      <span className="text-blue-300 font-mono">
                        Ativos: {precheckResult.activeProcesses.length} · Condicional:{' '}
                        {precheckResult.paroleSuspendedProcesses.length}
                      </span>
                    </div>
                    {precheckResult.activeProcesses.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {precheckResult.activeProcesses.map((p) => (
                          <span
                            key={p.processId}
                            className="bg-amber-950/70 text-amber-200 border border-amber-800 px-2 py-0.5 rounded font-mono text-[10px]"
                          >
                            {p.processNumber} ({p.legalStatus})
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Revisão Humana Obrigatória (Correspondência PROVÁVEL / DUVIDOSA) */}
              {precheckResult?.requiresHumanValidation &&
                precheckResult.recommendedFlow === 'HUMAN_REVIEW_DOUBTFUL_MATCH' && (
                  <div className="bg-amber-950/70 border border-amber-600/80 p-4 rounded-2xl space-y-2.5">
                    <div className="font-bold text-amber-200 flex items-center justify-between gap-2 flex-wrap">
                      <span className="flex items-center gap-2">
                        <AlertCircle className="w-4 h-4" />
                        Validação Humana Obrigatória · Correspondência {precheckResult.matchConfidence}
                      </span>
                      <span className="text-[10px] font-mono bg-amber-900/70 px-2 py-0.5 rounded">
                        {(precheckResult.matchedReasons || []).join(' · ') || 'Análise nominal'}
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      {(precheckResult.candidateMatches && precheckResult.candidateMatches.length > 0
                        ? precheckResult.candidateMatches
                        : precheckResult.inmate
                        ? [
                            {
                              inmateId: precheckResult.inmate.inmateId,
                              matricula: precheckResult.inmate.profile.matricula,
                              fullName: precheckResult.inmate.profile.fullName,
                              biNumber: precheckResult.inmate.profile.biNumber,
                              provinceId: precheckResult.inmate.provinceId,
                              establishmentId: precheckResult.inmate.establishmentId,
                              custodyState: precheckResult.custodyState || 'ATIVO_NA_UNIDADE',
                              confidence: precheckResult.matchConfidence || 'DUVIDOSA',
                              matchedReasons: precheckResult.matchedReasons || []
                            }
                          ]
                        : []
                      ).map((cand) => (
                        <div
                          key={cand.inmateId}
                          className="bg-[#0b192c] border border-amber-800/60 rounded-xl p-2.5 flex items-center justify-between gap-2 flex-wrap text-[11px]"
                        >
                          <div>
                            <div className="font-bold text-white">
                              {cand.fullName}{' '}
                              <span className="font-mono text-amber-300">({cand.matricula})</span>
                            </div>
                            <div className="text-slate-400 font-mono text-[10px]">
                              BI: {cand.biNumber || 'N/D'} · {cand.custodyState} ·{' '}
                              {PROVINCES_DATA[cand.provinceId]?.name || cand.provinceId}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              const idxItem = inmateToNationalIndexItem(
                                precheckResult.inmate && precheckResult.inmate.inmateId === cand.inmateId
                                  ? precheckResult.inmate
                                  : ({
                                      inmateId: cand.inmateId,
                                      provinceId: cand.provinceId,
                                      establishmentId: cand.establishmentId,
                                      custodyState: cand.custodyState,
                                      profile: {
                                        fullName: cand.fullName,
                                        matricula: cand.matricula,
                                        biNumber: cand.biNumber || '',
                                        photoUrl: ''
                                      }
                                    } as Inmate),
                                cand.establishmentId,
                                PROVINCES_DATA[cand.provinceId]?.name || cand.provinceId
                              );
                              handleSelectAdmissionMatch(idxItem);
                            }}
                            className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold px-3 py-1.5 rounded-lg text-[11px] cursor-pointer"
                          >
                            Confirmar Mesma Pessoa
                          </button>
                        </div>
                      ))}
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          const ids = [
                            ...(precheckResult.candidateMatches?.map((c) => c.inmateId) || []),
                            ...(precheckResult.inmate?.inmateId ? [precheckResult.inmate.inmateId] : [])
                          ];
                          setDismissedHomonymIds((prev) => Array.from(new Set([...prev, ...ids])));
                          setAdmissionLookupItem(null);
                          setPrecheckResult(null);
                          setReentryInmate(null);
                          setShowNewPersonForm(true);
                          setFeedback({
                            type: 'ok',
                            text: 'Homónimo rejeitado pelo operador. Pode concluir a 1ª Admissão como cidadão distinto.'
                          });
                        }}
                        className="bg-emerald-700 hover:bg-emerald-600 text-white font-semibold px-3.5 py-1.5 rounded-xl text-[11px] cursor-pointer"
                      >
                        É outra pessoa (Rejeitar Homónimo · Prosseguir 1ª Admissão)
                      </button>
                    </div>
                  </div>
                )}

              {/* Bloqueio Terminal: FALECIDO */}
              {!precheckResult?.requiresHumanValidation &&
                admissionLookupItem &&
                admissionMatchCustody === 'FALECIDO' && (
                <div className="bg-slate-900 border border-rose-700/70 p-4 rounded-2xl space-y-1">
                  <div className="font-bold text-rose-300 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4" />
                    ÓBITO CONFIRMADO · ARQUIVO ENCERRADO · REINTERNAMENTO BLOQUEADO
                  </div>
                  <div className="text-[11px] text-slate-300 font-mono">
                    {admissionLookupItem.matricula}
                    {reentryInmate?.deceasedConfirmedAt
                      ? ` · Óbito: ${reentryInmate.deceasedConfirmedAt}`
                      : ''}
                    {reentryInmate?.deceasedCertificateNumber
                      ? ` · Certidão: ${reentryInmate.deceasedCertificateNumber}`
                      : ''}
                  </div>
                </div>
              )}

              {/* Encaminhamento EVADIDO -> Recaptura */}
              {!precheckResult?.requiresHumanValidation &&
                admissionLookupItem &&
                admissionMatchCustody === 'EVADIDO' && (
                <div className="bg-rose-950/70 border border-rose-700/70 p-4 rounded-2xl space-y-2">
                  <div className="font-bold text-rose-200 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4" />
                    Recluso EVADIDO — Utilizar Recaptura na Mesma FUR
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setRecapSelectedItem(admissionLookupItem);
                      if (reentryInmate) setRecapHydratedInmate(reentryInmate);
                      setActiveTab('recapture');
                    }}
                    className="bg-rose-600 hover:bg-rose-500 text-white font-bold px-3.5 py-1.5 rounded-xl cursor-pointer"
                  >
                    Ir para Recaptura desta FUR
                  </button>
                </div>
              )}

              {/* Encaminhamento PASSE EXTRAPENAL -> Passes */}
              {!precheckResult?.requiresHumanValidation &&
                admissionLookupItem &&
                (admissionMatchCustody === 'EM_PASSE_EXTRAPENAL' ||
                  admissionMatchCustody === 'NAO_RETORNADO_PASSE') && (
                  <div className="bg-amber-950/70 border border-amber-700/70 p-4 rounded-2xl space-y-2">
                    <div className="font-bold text-amber-200 flex items-center gap-2">
                      <Clock className="w-4 h-4" />
                      Recluso em Passe Extrapenal ({admissionMatchCustody})
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setPassSelectedItem(admissionLookupItem);
                        if (reentryInmate) setPassHydratedInmate(reentryInmate);
                        setPassOutcome(
                          admissionMatchCustody === 'NAO_RETORNADO_PASSE' ? 'CAPTURA' : 'NO_PRAZO'
                        );
                        setActiveTab('passes');
                      }}
                      className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold px-3.5 py-1.5 rounded-xl cursor-pointer"
                    >
                      Ir para Regresso / Captura de Passe
                    </button>
                  </div>
                )}

              {/* Encaminhamento EM_TRANSITO_TRANSFERENCIA -> Trânsito */}
              {!precheckResult?.requiresHumanValidation &&
                admissionLookupItem &&
                admissionMatchCustody === 'EM_TRANSITO_TRANSFERENCIA' && (
                <div className="bg-purple-950/70 border border-purple-700/70 p-4 rounded-2xl space-y-2">
                  <div className="font-bold text-purple-200 flex items-center gap-2">
                    <Truck className="w-4 h-4" />
                    Transferência em Trânsito — Concluir Receção (Etapa 2)
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('transfers')}
                    className="bg-purple-600 hover:bg-purple-500 text-white font-bold px-3.5 py-1.5 rounded-xl cursor-pointer"
                  >
                    Ir para Trânsito
                  </button>
                </div>
              )}

              {/* Encaminhamento EM_ATIVIDADE_PRODUTIVA_EXTERNA / HOSPITALIZADO / DILIGENCIA -> Regresso na Mesma FUR */}
              {!precheckResult?.requiresHumanValidation &&
                admissionLookupItem &&
                (admissionMatchCustody === 'HOSPITALIZADO_EXTERNO' ||
                  admissionMatchCustody === 'EM_ATIVIDADE_PRODUTIVA_EXTERNA' ||
                  admissionMatchCustody === 'EM_DILIGENCIA_EXTERNA') && (
                  <div className="bg-sky-950/70 border border-sky-700/70 p-4 rounded-2xl space-y-2">
                    <div className="font-bold text-sky-200 flex items-center gap-2">
                      <AlertCircle className="w-4 h-4" />
                      Recluso em Saída Temporária ({admissionMatchCustody}) — Registar Retorno sem Novo Ciclo
                    </div>
                    <div className="text-sky-200/90 text-[11px]">
                      {admissionLookupItem.fullName} ({admissionLookupItem.matricula}) mantém custódia ativa e vaga reservada em{' '}
                      {admissionLookupItem.establishmentName} ({admissionLookupItem.provinceName}). Utilize a guia de retorno no dossier (FUR).
                    </div>
                  </div>
                )}

              {/* Bloqueio Duplicidade: Custódia Ativa */}
              {!precheckResult?.requiresHumanValidation &&
                admissionLookupItem &&
                (admissionMatchCustody === 'ATIVO_NA_UNIDADE' ||
                  admissionMatchCustody === 'PRE_ADMISSAO') && (
                  <div className="bg-amber-950/70 border border-amber-700/70 p-4 rounded-2xl space-y-2">
                    <div className="font-bold text-amber-200 flex items-center gap-2">
                      <AlertCircle className="w-4 h-4" />
                      Duplicação Bloqueada — FUR Já Ativa ({admissionMatchCustody})
                    </div>
                    <div className="text-amber-200/90 text-[11px]">
                      {admissionLookupItem.fullName} ({admissionLookupItem.matricula}) ·{' '}
                      {admissionLookupItem.establishmentName} ({admissionLookupItem.provinceName})
                    </div>
                  </div>
                )}

              {/* Formulário de Restauração na mesma FUR (LIBERTADO) OU 1ª Admissão */}
              {((!precheckResult?.requiresHumanValidation &&
                admissionLookupItem &&
                admissionMatchCustody === 'LIBERTADO') ||
                (!admissionLookupItem && showNewPersonForm)) && (
                <form
                  onSubmit={handleRegisterAdmission}
                  className="space-y-3 bg-[#10233f] p-4 rounded-2xl border border-emerald-800/50"
                >
                  {/* MOMENTO ZERO (PORTARIA / RECEÇÃO): INTEGRIDADE FÍSICA (TRI-ESTADO) & CONDUTOR */}
                  <div className="bg-[#0b192c] p-3 rounded-xl border border-amber-800/50 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                        Momento Zero · Portaria, Integridade Física &amp; Condutor *
                      </span>
                      <span className="text-[10px] text-slate-400">
                        Tri-estado explícito (sem omissão)
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {(
                        [
                          {
                            id: 'SEM_FERIMENTOS_VISIVEIS' as const,
                            label: 'Sem ferimentos visíveis',
                            activeClass: 'bg-emerald-900/50 border-emerald-400 text-emerald-200'
                          },
                          {
                            id: 'COM_FERIMENTOS' as const,
                            label: 'Com ferimentos (Urgente)',
                            activeClass: 'bg-rose-900/60 border-rose-400 text-rose-100'
                          },
                          {
                            id: 'NAO_AVALIADO' as const,
                            label: 'Não avaliado (Pendência)',
                            activeClass: 'bg-amber-900/50 border-amber-400 text-amber-100'
                          }
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setPhysicalIntegrityStatus(opt.id)}
                          className={`px-2.5 py-2 rounded-xl border text-[11px] font-semibold text-left cursor-pointer transition-colors ${
                            physicalIntegrityStatus === opt.id
                              ? opt.activeClass
                              : 'bg-[#10233f] border-blue-900/60 text-slate-300 hover:border-blue-600'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    {physicalIntegrityStatus === 'COM_FERIMENTOS' && (
                      <div className="bg-rose-950/60 border border-rose-700/70 p-2.5 rounded-xl space-y-1.5 text-[11px] text-rose-100">
                        <div className="font-semibold">
                          Protocolo Obrigatório (Sem Devolução Automática): admite com assistência médica imediata (SLA imediato), comunicação urgente às autoridades competentes e auditoria crítica.
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={medicalOriginCertNumber}
                            onChange={(e) => setMedicalOriginCertNumber(e.target.value)}
                            placeholder="N.º Certificado Médico de Procedência (se houver)"
                            className="bg-[#10233f] border border-rose-700/70 rounded-lg px-2.5 py-1.5 text-white font-mono text-[11px] placeholder:text-slate-400"
                          />
                          <input
                            type="text"
                            value={integrityNotes}
                            onChange={(e) => setIntegrityNotes(e.target.value)}
                            placeholder="Observações visuais da portaria (sem diagnóstico)"
                            className="bg-[#10233f] border border-rose-700/70 rounded-lg px-2.5 py-1.5 text-white text-[11px] placeholder:text-slate-400"
                          />
                        </div>
                      </div>
                    )}

                    {physicalIntegrityStatus === 'NAO_AVALIADO' && (
                      <div className="bg-amber-950/40 border border-amber-700/60 p-2 rounded-xl text-[11px] text-amber-200">
                        Registo admitido com pendência operacional de avaliação física posterior (INTEGRIDADE_AVALIACAO) · requer verificação pela Saúde/Controlo Penal.
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                      <input
                        type="text"
                        value={escortingOfficerName}
                        onChange={(e) => setEscortingOfficerName(e.target.value)}
                        placeholder="Agente condutor / escolta"
                        className="bg-[#10233f] border border-blue-800/60 rounded-lg px-2.5 py-1.5 text-white text-[11px] placeholder:text-slate-500"
                      />
                      <input
                        type="text"
                        value={escortingOfficerRank}
                        onChange={(e) => setEscortingOfficerRank(e.target.value)}
                        placeholder="Posto / Grau"
                        className="bg-[#10233f] border border-blue-800/60 rounded-lg px-2.5 py-1.5 text-white text-[11px] placeholder:text-slate-500"
                      />
                      <input
                        type="text"
                        value={escortingOfficerOrgan}
                        onChange={(e) => setEscortingOfficerOrgan(e.target.value)}
                        placeholder="Órgão (PN / SIC)"
                        className="bg-[#10233f] border border-blue-800/60 rounded-lg px-2.5 py-1.5 text-white text-[11px] placeholder:text-slate-500"
                      />
                      <input
                        type="text"
                        value={originEntity}
                        onChange={(e) => setOriginEntity(e.target.value)}
                        placeholder="Entidade de procedência"
                        className="bg-[#10233f] border border-blue-800/60 rounded-lg px-2.5 py-1.5 text-white text-[11px] placeholder:text-slate-500"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center">
                      <input
                        type="text"
                        value={portariaDocumentType}
                        onChange={(e) => setPortariaDocumentType(e.target.value)}
                        placeholder="Doc. Portaria (Guia / Auto)"
                        className="bg-[#10233f] border border-blue-800/60 rounded-lg px-2.5 py-1.5 text-white text-[11px] placeholder:text-slate-500"
                      />
                      <input
                        type="text"
                        value={portariaDocumentNumber}
                        onChange={(e) => setPortariaDocumentNumber(e.target.value)}
                        placeholder="N.º Documento na Portaria"
                        className="bg-[#10233f] border border-blue-800/60 rounded-lg px-2.5 py-1.5 text-white font-mono text-[11px] placeholder:text-slate-500"
                      />
                      {isWarrantEndorsementApplicable(newAdmissionModality) ? (
                        <select
                          value={
                            warrantEndorsementStatus === 'NAO_APLICAVEL'
                              ? 'PENDENTE'
                              : warrantEndorsementStatus
                          }
                          onChange={(e) =>
                            setWarrantEndorsementStatus(e.target.value as WarrantEndorsementStatus)
                          }
                          aria-label="Estado do averbamento / endosso no mandado"
                          className="bg-[#10233f] border border-blue-800/60 rounded-lg px-2.5 py-1.5 text-white text-[11px] cursor-pointer"
                        >
                          <option value="PENDENTE">Endosso no Mandado: Pendente</option>
                          <option value="AVERBADO">Endosso no Mandado: Averbado / Assinado</option>
                        </select>
                      ) : (
                        <div className="text-[10px] text-slate-400 px-2 py-1.5 bg-[#10233f] border border-blue-900/50 rounded-lg">
                          Endosso em verso de mandado: Não aplicável à modalidade
                        </div>
                      )}
                    </div>

                    {canIssueOriginReturnOrder(
                      currentUser,
                      operationalProvinceId,
                      newEstablishmentId
                    ).allowed && (
                      <div className="pt-1 border-t border-blue-900/40">
                        <button
                          type="button"
                          onClick={() => setShowOriginReturnDrawer((prev) => !prev)}
                          className="text-[10px] text-slate-400 hover:text-amber-300 underline cursor-pointer"
                        >
                          {showOriginReturnDrawer
                            ? 'Ocultar registo excecional de devolução à procedência'
                            : 'Registo excecional de devolução à procedência (por despacho expresso da Direção)'}
                        </button>
                        {showOriginReturnDrawer && (
                          <div className="mt-2 bg-[#10233f] border border-amber-700/60 p-2.5 rounded-lg space-y-2 text-[11px]">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <input
                                type="text"
                                value={returnOriginOrderRef}
                                onChange={(e) => setReturnOriginOrderRef(e.target.value)}
                                placeholder="Ref. Despacho Diretor (Devolução) *"
                                className="bg-[#0b192c] border border-amber-700/70 rounded-lg px-2.5 py-1.5 text-white font-mono text-[11px]"
                              />
                              <input
                                type="text"
                                value={returnOriginReason}
                                onChange={(e) => setReturnOriginReason(e.target.value)}
                                placeholder="Motivo jurídico expresso do despacho"
                                className="bg-[#0b192c] border border-amber-700/70 rounded-lg px-2.5 py-1.5 text-white text-[11px]"
                              />
                            </div>
                            <div className="flex justify-end">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={handleRegisterOriginReturn}
                                className="bg-amber-600 hover:bg-amber-500 text-slate-950 font-bold px-3 py-1.5 rounded-lg text-[11px] cursor-pointer disabled:opacity-50"
                              >
                                Registar Devolução por Despacho
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                  {admissionLookupItem && admissionMatchCustody === 'LIBERTADO' ? (
                    <div className="space-y-2.5">
                      <div className="bg-[#0b192c] p-3 rounded-xl border border-emerald-700/60 space-y-1.5">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="font-bold text-emerald-300 flex items-center gap-1.5">
                            <UserCheck className="w-4 h-4" />
                            Restauração da Mesma FUR (Ciclo #{(reentryInmate?.admissionCycles?.length || 1) + 1})
                          </span>
                          <span className="text-[10px] font-mono bg-emerald-950 text-emerald-300 border border-emerald-700 px-2 py-0.5 rounded">
                            {reentryInmate?.profile.matricula || admissionLookupItem.matricula}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-300">
                          <div>
                            Nome:{' '}
                            <strong className="text-white">
                              {reentryInmate?.profile.fullName || admissionLookupItem.fullName}
                            </strong>
                          </div>
                          <div>
                            BI:{' '}
                            <strong className="font-mono text-white">
                              {reentryInmate?.profile.biNumber || admissionLookupItem.biNumber || 'N/D'}
                            </strong>
                          </div>
                          <div>
                            Última saída:{' '}
                            <strong className="text-amber-300">
                              {reentryInmate?.lastExitModality ||
                                admissionLookupItem.lastExitModality ||
                                'LIBERTADO'}
                            </strong>
                          </div>
                          <div>
                            Ciclos anteriores:{' '}
                            <strong className="text-blue-300">
                              {reentryInmate?.admissionCycles?.length || 1}
                            </strong>
                          </div>
                        </div>
                      </div>

                      <select
                        value={reentryReason}
                        onChange={(e) => {
                          const val = e.target.value as typeof reentryReason;
                          setReentryReason(val);
                          if (val === 'REVOGACAO_LIBERDADE_CONDICIONAL') {
                            setNewIntakeFraming('REVOGACAO_LIBERDADE_CONDICIONAL');
                          } else if (newIntakeFraming === 'REVOGACAO_LIBERDADE_CONDICIONAL') {
                            setNewIntakeFraming('DETIDO_PREVENTIVO');
                          }
                        }}
                        aria-label="Motivo de reinternamento"
                        className="w-full bg-[#0b192c] border border-emerald-700/70 rounded-xl px-3 py-2 text-white cursor-pointer"
                      >
                        <option value="REINTERNAMENTO_APOS_LIBERTACAO">
                          Reinternamento após Liberdade Definitiva
                        </option>
                        <option value="NOVO_CRIME_NOVO_PROCESSO">
                          Reinternamento por Novo Crime / Novo Processo
                        </option>
                        <option value="REVOGACAO_LIBERDADE_CONDICIONAL">
                          Revogação de Liberdade Condicional
                        </option>
                      </select>

                      {reentryReason === 'REVOGACAO_LIBERDADE_CONDICIONAL' && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 bg-[#0b192c] p-2.5 rounded-xl border border-amber-700/60">
                          <select
                            value={linkedParoleProcessId}
                            onChange={(e) => setLinkedParoleProcessId(e.target.value)}
                            aria-label="Processo da liberdade condicional revogada"
                            className="bg-[#10233f] border border-amber-700 rounded-lg px-2.5 py-2 text-white cursor-pointer"
                          >
                            <option value="">Processo em Condicional (auto)</option>
                            {(precheckResult?.paroleSuspendedProcesses || []).map((p) => (
                              <option key={p.processId} value={p.processId}>
                                {p.processNumber} · {p.crimeCategory}
                              </option>
                            ))}
                          </select>
                          <input
                            type="text"
                            value={revocationOrderNumber}
                            onChange={(e) => setRevocationOrderNumber(e.target.value)}
                            placeholder="N.º Despacho Revogação LC *"
                            className="bg-[#10233f] border border-amber-700 rounded-lg px-2.5 py-2 text-white font-mono"
                            required
                          />
                        </div>
                      )}
                      {/* Campos atualizáveis na restauração da mesma FUR */}
                      <div className="bg-[#0b192c] p-2.5 rounded-xl border border-blue-900/60 space-y-2">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-blue-300">
                          Atualização Opcional de Dados na Restauração (Com Auditoria)
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <input
                            type="text"
                            value={reentryUpdateBi}
                            onChange={(e) => setReentryUpdateBi(e.target.value)}
                            placeholder="BI Nacional (se atualizado)"
                            className="bg-[#10233f] border border-blue-800/60 rounded-lg px-2.5 py-1.5 text-white font-mono text-[11px]"
                          />
                          <input
                            type="text"
                            value={reentryUpdateNeighborhood}
                            onChange={(e) => setReentryUpdateNeighborhood(e.target.value)}
                            placeholder="Residência / Bairro Atual"
                            className="bg-[#10233f] border border-blue-800/60 rounded-lg px-2.5 py-1.5 text-white text-[11px]"
                          />
                          <input
                            type="text"
                            value={reentryUpdatePhone}
                            onChange={(e) => setReentryUpdatePhone(e.target.value)}
                            placeholder="Tel. Familiar / Emergência"
                            className="bg-[#10233f] border border-blue-800/60 rounded-lg px-2.5 py-1.5 text-white font-mono text-[11px]"
                          />
                        </div>
                      </div>
                    </div>
                  ) : (
                    /* SECÇÃO 1: IDENTIFICAÇÃO CIVIL COMPLETA (1ª ADMISSÃO) */
                    <div className="space-y-2.5 bg-[#0b192c] p-3 rounded-xl border border-blue-900/60">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-blue-300">
                        1. Identificação Civil, Naturalidade, Residência e Verificação
                      </div>

                      {/* Nome + Alcunhas e outros nomes */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={newName}
                          onChange={(e) => setNewName(e.target.value)}
                          placeholder="Nome completo oficial *"
                          aria-label="Nome completo"
                          className="w-full bg-[#10233f] border border-blue-800/60 rounded-xl px-3 py-2 text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
                          required
                        />
                        <input
                          type="text"
                          value={newOtherNames}
                          onChange={(e) => setNewOtherNames(e.target.value)}
                          placeholder="Alcunhas / outros nomes (separados por vírgula)"
                          aria-label="Alcunhas e outros nomes conhecidos"
                          className="w-full bg-[#10233f] border border-blue-800/60 rounded-xl px-3 py-2 text-white text-[11px] placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
                        />
                      </div>

                      {/* Documento de Identificação + Validade + Matrícula */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        <select
                          value={newIdDocType}
                          onChange={(e) => setNewIdDocType(e.target.value as IdDocumentType)}
                          aria-label="Tipo de documento de identificação"
                          className="w-full bg-[#10233f] border border-blue-800/60 rounded-xl px-2.5 py-2 text-white text-[11px] cursor-pointer"
                        >
                          <option value="BI">Doc: BI Nacional</option>
                          <option value="PASSAPORTE">Doc: Passaporte</option>
                          <option value="CEDULA_PESSOAL">Doc: Cédula Pessoal</option>
                          <option value="CARTAO_RESIDENTE">Doc: Cartão Residente</option>
                          <option value="OUTRO">Doc: Outro Oficial</option>
                          <option value="SEM_DOCUMENTO">Sem Documento</option>
                        </select>
                        <input
                          type="text"
                          value={newBiNumber}
                          onChange={(e) => setNewBiNumber(e.target.value)}
                          disabled={newIdDocType === 'SEM_DOCUMENTO'}
                          placeholder={
                            newIdDocType === 'SEM_DOCUMENTO' ? 'Sem documento' : 'N.º do Documento'
                          }
                          aria-label="Número do documento"
                          className="w-full bg-[#10233f] border border-blue-800/60 rounded-xl px-2.5 py-2 text-white font-mono text-[11px] placeholder:text-slate-500 disabled:opacity-50"
                        />
                        <input
                          type="date"
                          value={newIdDocValidity}
                          onChange={(e) => setNewIdDocValidity(e.target.value)}
                          disabled={newIdDocType === 'SEM_DOCUMENTO'}
                          aria-label="Validade do documento"
                          title="Validade do documento (quando aplicável)"
                          className="w-full bg-[#10233f] border border-blue-800/60 rounded-xl px-2.5 py-2 text-white font-mono text-[11px] disabled:opacity-50"
                        />
                        <input
                          type="text"
                          value={newMatricula}
                          onChange={(e) => setNewMatricula(e.target.value)}
                          placeholder="Matrícula (auto se vazio)"
                          aria-label="Matrícula"
                          className="w-full bg-[#10233f] border border-blue-800/60 rounded-xl px-2.5 py-2 text-white font-mono text-[11px] placeholder:text-slate-500"
                        />
                      </div>

                      {newIdDocType === 'SEM_DOCUMENTO' && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 bg-amber-950/35 border border-amber-700/60 p-2 rounded-xl">
                          <input
                            type="text"
                            value={newNoDocumentReason}
                            onChange={(e) => setNewNoDocumentReason(e.target.value)}
                            placeholder="Motivo da ausência de documento *"
                            aria-label="Motivo da ausência de documento"
                            className="bg-[#10233f] border border-amber-700/60 rounded-lg px-2.5 py-1.5 text-white text-[11px] placeholder:text-slate-400"
                            required
                          />
                          <input
                            type="text"
                            value={newProvisionalVerificationMethod}
                            onChange={(e) => setNewProvisionalVerificationMethod(e.target.value)}
                            placeholder="Meio provisório de identificação (Dactiloscópica / Auto) *"
                            aria-label="Meio provisório de identificação"
                            className="bg-[#10233f] border border-amber-700/60 rounded-lg px-2.5 py-1.5 text-white text-[11px] placeholder:text-slate-400"
                            required
                          />
                        </div>
                      )}

                      {/* Data Nasc, Estado Idade, Sexo, Nacionalidade, Estado Civil */}
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        <input
                          type="date"
                          value={newDateOfBirth}
                          onChange={(e) => setNewDateOfBirth(e.target.value)}
                          aria-label="Data de nascimento"
                          title="Data de nascimento"
                          className="w-full bg-[#10233f] border border-blue-800/60 rounded-xl px-2.5 py-2 text-white font-mono text-[11px]"
                          required={newAgeVerificationStatus === 'CONFIRMADA'}
                        />
                        <select
                          value={newAgeVerificationStatus}
                          onChange={(e) =>
                            setNewAgeVerificationStatus(e.target.value as AgeVerificationStatus)
                          }
                          aria-label="Estado de verificação da idade"
                          className="w-full bg-[#10233f] border border-blue-800/60 rounded-xl px-2.5 py-2 text-white text-[11px] cursor-pointer"
                        >
                          <option value="CONFIRMADA">Idade: Confirmada Documentalmente</option>
                          <option value="PRESUMIDA_DOCUMENTADA">Idade: Presumida Documentada</option>
                          <option value="DESCONHECIDA">Idade: Desconhecida (Pendência)</option>
                        </select>
                        <input
                          type="number"
                          min={0}
                          max={120}
                          value={newDeclaredAgeYears}
                          onChange={(e) => setNewDeclaredAgeYears(e.target.value)}
                          placeholder="Idade apurada / presumida (anos)"
                          aria-label="Idade apurada em anos"
                          className="w-full bg-[#10233f] border border-blue-800/60 rounded-xl px-2.5 py-2 text-white font-mono text-[11px] placeholder:text-slate-500"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <select
                          value={newGender}
                          onChange={(e) => setNewGender(e.target.value as 'M' | 'F')}
                          aria-label="Sexo"
                          className="w-full bg-[#10233f] border border-blue-800/60 rounded-xl px-2.5 py-2 text-white text-[11px] cursor-pointer"
                        >
                          <option value="M">Sexo: Masculino</option>
                          <option value="F">Sexo: Feminino</option>
                        </select>
                        <input
                          type="text"
                          value={newNationality}
                          onChange={(e) => setNewNationality(e.target.value)}
                          placeholder="Nacionalidade *"
                          aria-label="Nacionalidade"
                          className="w-full bg-[#10233f] border border-blue-800/60 rounded-xl px-2.5 py-2 text-white text-[11px] placeholder:text-slate-500"
                          required
                        />
                        <select
                          value={newMaritalStatus}
                          onChange={(e) => setNewMaritalStatus(e.target.value as MaritalStatus)}
                          aria-label="Estado Civil"
                          className="w-full bg-[#10233f] border border-blue-800/60 rounded-xl px-2.5 py-2 text-white text-[11px] cursor-pointer"
                        >
                          <option value="SOLTEIRO">Estado Civil: Solteiro(a)</option>
                          <option value="CASADO">Estado Civil: Casado(a)</option>
                          <option value="UNIAO_FACTO">Estado Civil: União de Facto</option>
                          <option value="DIVORCIADO">Estado Civil: Divorciado(a)</option>
                          <option value="VIUVO">Estado Civil: Viúvo(a)</option>
                        </select>
                      </div>

                      {previewAdmissionAgeEval.isUnder16 && (
                        <div className="bg-rose-950/70 border border-rose-600/80 rounded-xl p-2.5 space-y-2 text-[11px] text-rose-100">
                          <div className="font-bold">
                            Encaminhamento Jurisdicional Obrigatório (Lei n.º 38/20, art. 17.º): idade apurada ({previewAdmissionAgeEval.ageYears} anos) inferior a 16 anos. Proibido internamento em estabelecimento prisional comum e alocação de cela.
                          </div>
                          <div className="flex justify-end">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={handleRegisterJuvenileReferral}
                              className="bg-rose-600 hover:bg-rose-500 text-white font-bold px-3 py-1.5 rounded-lg cursor-pointer disabled:opacity-50"
                            >
                              Registar Encaminhamento Jurisdicional (&lt;16 Anos)
                            </button>
                          </div>
                        </div>
                      )}

                      {!previewAdmissionAgeEval.isUnder16 && previewAdmissionAgeEval.menor18 && (
                        <div className="bg-amber-950/45 border border-amber-700/60 rounded-lg px-2.5 py-1.5 text-[11px] text-amber-200 font-semibold">
                          Adolescente ({previewAdmissionAgeEval.ageYears} anos · 16–17 anos · menor18): separação física obrigatória de pavilhões de adultos (ADULTO bloqueado).
                        </div>
                      )}

                      {isForeignNationality(newNationality) && (
                        <div className="grid grid-cols-1 sm:grid-cols-[auto_1fr] gap-2 items-center bg-sky-950/40 border border-sky-800/60 rounded-lg px-2.5 py-1.5">
                          <label className="flex items-center gap-1.5 text-[11px] text-sky-200 cursor-pointer whitespace-nowrap">
                            <input
                              type="checkbox"
                              checked={newConsularNotificationSent}
                              onChange={(e) => setNewConsularNotificationSent(e.target.checked)}
                              className="rounded accent-sky-500"
                            />
                            <span>Notificação Consular</span>
                          </label>
                          <input
                            type="text"
                            value={newConsularMissionName}
                            onChange={(e) => setNewConsularMissionName(e.target.value)}
                            placeholder="Embaixada / Consulado contactado"
                            className="bg-[#0b192c] border border-sky-800/60 rounded-lg px-2 py-1 text-white text-[11px]"
                          />
                        </div>
                      )}

                      {/* Profissão / Ocupação + Habilitações Literárias */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={newProfession}
                          onChange={(e) => setNewProfession(e.target.value)}
                          placeholder="Profissão / Ocupação anterior"
                          aria-label="Profissão e ocupação"
                          className="w-full bg-[#10233f] border border-blue-800/60 rounded-xl px-3 py-2 text-white text-[11px] placeholder:text-slate-500"
                        />
                        <select
                          value={newEducationLevel}
                          onChange={(e) => setNewEducationLevel(e.target.value as EducationLevelCode)}
                          aria-label="Habilitações literárias"
                          className="w-full bg-[#10233f] border border-blue-800/60 rounded-xl px-3 py-2 text-white text-[11px] cursor-pointer"
                        >
                          <option value="SEM_ESCOLARIDADE">Habilitações: Sem Escolaridade</option>
                          <option value="ENSINO_PRIMARIO">Habilitações: Ensino Primário</option>
                          <option value="I_CICLO">Habilitações: I Ciclo (7ª–9ª)</option>
                          <option value="II_CICLO_MEDIO">Habilitações: II Ciclo / Ensino Médio</option>
                          <option value="ENSINO_SUPERIOR">Habilitações: Ensino Superior</option>
                          <option value="NAO_DECLARADO">Habilitações: Não Declarado</option>
                        </select>
                      </div>

                      {/* Filiação com estado administrativo explícito */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <select
                          value={newFiliationStatus}
                          onChange={(e) =>
                            setNewFiliationStatus(
                              e.target.value as Extract<
                                AdministrativeFieldStatus,
                                'PREENCHIDO' | 'NAO_DECLARADO' | 'DESCONHECIDO'
                              >
                            )
                          }
                          aria-label="Estado da filiação"
                          className="w-full bg-[#10233f] border border-blue-800/60 rounded-xl px-2.5 py-2 text-white text-[11px] cursor-pointer"
                        >
                          <option value="PREENCHIDO">Filiação: Preenchida</option>
                          <option value="NAO_DECLARADO">Filiação: Não Declarada</option>
                          <option value="DESCONHECIDO">Filiação: Desconhecida</option>
                        </select>
                        <input
                          type="text"
                          value={newFatherName}
                          onChange={(e) => setNewFatherName(e.target.value)}
                          placeholder="Filiação: Nome do Pai"
                          aria-label="Nome do Pai"
                          disabled={newFiliationStatus !== 'PREENCHIDO'}
                          className="w-full bg-[#10233f] border border-blue-800/60 rounded-xl px-3 py-2 text-white text-[11px] placeholder:text-slate-500 disabled:opacity-50"
                        />
                        <input
                          type="text"
                          value={newMotherName}
                          onChange={(e) => setNewMotherName(e.target.value)}
                          placeholder={
                            newFiliationStatus === 'PREENCHIDO'
                              ? 'Filiação: Nome da Mãe *'
                              : 'Filiação não declarada / desconhecida'
                          }
                          aria-label="Nome da Mãe"
                          disabled={newFiliationStatus !== 'PREENCHIDO'}
                          className="w-full bg-[#10233f] border border-blue-800/60 rounded-xl px-3 py-2 text-white text-[11px] placeholder:text-slate-500 disabled:opacity-50"
                          required={newFiliationStatus === 'PREENCHIDO'}
                        />
                      </div>

                      {/* Naturalidade: Província / Estrangeiro + Município + Comuna */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <select
                          value={newProvinceOfOrigin}
                          onChange={(e) => {
                            setNewProvinceOfOrigin(e.target.value);
                            setNewBirthMunicipality('');
                            setNewBirthCommune('');
                          }}
                          aria-label="Naturalidade / Província de nascimento"
                          className="w-full bg-[#10233f] border border-blue-800/60 rounded-xl px-2.5 py-2 text-white text-[11px] cursor-pointer"
                        >
                          {Object.values(PROVINCES_DATA).map((p) => (
                            <option key={p.id} value={p.name}>
                              Naturalidade: {p.name}
                            </option>
                          ))}
                          <option value="Estrangeiro / Outra">Naturalidade: Estrangeiro / Outra</option>
                        </select>

                        {newProvinceOfOrigin === 'Estrangeiro / Outra' ? (
                          <input
                            type="text"
                            value={newBirthCountryOrDetail}
                            onChange={(e) => setNewBirthCountryOrDetail(e.target.value)}
                            placeholder="País / Cidade de Nascimento"
                            aria-label="País ou cidade de nascimento"
                            className="w-full bg-[#10233f] border border-blue-800/60 rounded-xl px-2.5 py-2 text-white text-[11px] placeholder:text-slate-500"
                          />
                        ) : (
                          <>
                            <input
                              type="text"
                              list="birth-municipalities-list"
                              value={newBirthMunicipality}
                              onChange={(e) => setNewBirthMunicipality(e.target.value)}
                              placeholder="Município de Nascimento"
                              aria-label="Município de Nascimento"
                              className="w-full bg-[#10233f] border border-blue-800/60 rounded-xl px-2.5 py-2 text-white text-[11px] placeholder:text-slate-500"
                            />
                            <datalist id="birth-municipalities-list">
                              {birthMunicipalities.map((m) => (
                                <option key={m} value={m} />
                              ))}
                            </datalist>
                          </>
                        )}

                        <input
                          type="text"
                          value={newBirthCommune}
                          onChange={(e) => setNewBirthCommune(e.target.value)}
                          placeholder="Comuna / Distrito de Nasc."
                          aria-label="Comuna de nascimento"
                          className="w-full bg-[#10233f] border border-blue-800/60 rounded-xl px-2.5 py-2 text-white text-[11px] placeholder:text-slate-500"
                        />
                      </div>

                      {/* Residência Atual com estado explícito */}
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                        <select
                          value={newResidenceStatus}
                          onChange={(e) =>
                            setNewResidenceStatus(
                              e.target.value as Extract<
                                AdministrativeFieldStatus,
                                'PREENCHIDO' | 'NAO_DECLARADO' | 'DESCONHECIDO' | 'SEM_MORADA_FIXA'
                              >
                            )
                          }
                          aria-label="Estado da residência"
                          className="w-full bg-[#10233f] border border-blue-800/60 rounded-xl px-2.5 py-2 text-white text-[11px] cursor-pointer"
                        >
                          <option value="PREENCHIDO">Morada: Preenchida</option>
                          <option value="NAO_DECLARADO">Morada: Não Declarada</option>
                          <option value="DESCONHECIDO">Morada: Desconhecida</option>
                          <option value="SEM_MORADA_FIXA">Morada: Sem Morada Fixa</option>
                        </select>
                        <select
                          value={newResidenceProvince}
                          onChange={(e) => {
                            setNewResidenceProvince(e.target.value);
                            setNewResidenceMunicipality('');
                          }}
                          disabled={newResidenceStatus !== 'PREENCHIDO'}
                          aria-label="Província de residência"
                          className="w-full bg-[#10233f] border border-blue-800/60 rounded-xl px-2.5 py-2 text-white text-[11px] cursor-pointer disabled:opacity-50"
                        >
                          {Object.values(PROVINCES_DATA).map((p) => (
                            <option key={p.id} value={p.name}>
                              Residência: {p.name}
                            </option>
                          ))}
                          <option value="Estrangeiro / Sem Fixa">Residência: Estrangeiro / Sem Fixa</option>
                        </select>
                        <input
                          type="text"
                          list="res-municipalities-list"
                          value={newResidenceMunicipality}
                          onChange={(e) => setNewResidenceMunicipality(e.target.value)}
                          disabled={newResidenceStatus !== 'PREENCHIDO'}
                          placeholder={
                            newResidenceStatus === 'PREENCHIDO'
                              ? 'Município de Residência *'
                              : 'Município (se aplicável)'
                          }
                          aria-label="Município de residência"
                          className="w-full bg-[#10233f] border border-blue-800/60 rounded-xl px-2.5 py-2 text-white text-[11px] placeholder:text-slate-500 disabled:opacity-50"
                          required={newResidenceStatus === 'PREENCHIDO'}
                        />
                        <datalist id="res-municipalities-list">
                          {residenceMunicipalities.map((m) => (
                            <option key={m} value={m} />
                          ))}
                        </datalist>
                        <input
                          type="text"
                          value={newResidenceCommune}
                          onChange={(e) => setNewResidenceCommune(e.target.value)}
                          disabled={newResidenceStatus !== 'PREENCHIDO'}
                          placeholder="Comuna / Distrito Urbano"
                          aria-label="Comuna de residência"
                          className="w-full bg-[#10233f] border border-blue-800/60 rounded-xl px-2.5 py-2 text-white text-[11px] placeholder:text-slate-500 disabled:opacity-50"
                        />
                      </div>

                      {newResidenceStatus === 'PREENCHIDO' && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={newNeighborhood}
                            onChange={(e) => setNewNeighborhood(e.target.value)}
                            placeholder="Bairro de Residência *"
                            aria-label="Bairro"
                            className="w-full bg-[#10233f] border border-blue-800/60 rounded-xl px-3 py-2 text-white text-[11px] placeholder:text-slate-500"
                            required
                          />
                          <input
                            type="text"
                            value={newResidenceAddress}
                            onChange={(e) => setNewResidenceAddress(e.target.value)}
                            placeholder="Endereço (Rua, Casa, Ponto de Referência) *"
                            aria-label="Endereço detalhado"
                            className="w-full bg-[#10233f] border border-blue-800/60 rounded-xl px-3 py-2 text-white text-[11px] placeholder:text-slate-500"
                            required
                          />
                        </div>
                      )}

                      {/* 1.º Contacto Familiar / Emergência com estado explícito */}
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                        <select
                          value={newContactStatus}
                          onChange={(e) =>
                            setNewContactStatus(
                              e.target.value as Extract<
                                AdministrativeFieldStatus,
                                'PREENCHIDO' | 'NAO_DECLARADO' | 'DESCONHECIDO' | 'SEM_CONTACTO'
                              >
                            )
                          }
                          aria-label="Estado do contacto familiar"
                          className="w-full bg-[#10233f] border border-blue-800/60 rounded-xl px-2.5 py-1.5 text-white text-[11px] cursor-pointer"
                        >
                          <option value="PREENCHIDO">Contacto: Preenchido</option>
                          <option value="NAO_DECLARADO">Contacto: Não Declarado</option>
                          <option value="DESCONHECIDO">Contacto: Desconhecido</option>
                          <option value="SEM_CONTACTO">Contacto: Sem Contacto</option>
                        </select>
                        <input
                          type="text"
                          value={newEmergencyName}
                          onChange={(e) => setNewEmergencyName(e.target.value)}
                          disabled={newContactStatus !== 'PREENCHIDO'}
                          placeholder="1º Contacto Familiar (Nome)"
                          aria-label="1º Contacto familiar nome"
                          className="w-full bg-[#10233f] border border-blue-800/60 rounded-xl px-2.5 py-1.5 text-white text-[11px] placeholder:text-slate-500 disabled:opacity-50"
                        />
                        <select
                          value={newEmergencyRel}
                          onChange={(e) => setNewEmergencyRel(e.target.value)}
                          disabled={newContactStatus !== 'PREENCHIDO'}
                          aria-label="Parentesco 1º contacto"
                          className="w-full bg-[#10233f] border border-blue-800/60 rounded-xl px-2.5 py-1.5 text-white text-[11px] cursor-pointer disabled:opacity-50"
                        >
                          <option value="Mãe">1º Parentesco: Mãe</option>
                          <option value="Pai">1º Parentesco: Pai</option>
                          <option value="Cônjuge">1º Parentesco: Cônjuge</option>
                          <option value="Irmão/Irmã">1º Parentesco: Irmão/Irmã</option>
                          <option value="Filho/Filha">1º Parentesco: Filho/Filha</option>
                          <option value="Outro">1º Parentesco: Outro</option>
                        </select>
                        <input
                          type="text"
                          value={newEmergencyPhone}
                          onChange={(e) => setNewEmergencyPhone(e.target.value)}
                          disabled={newContactStatus !== 'PREENCHIDO'}
                          placeholder="1º Telefone (+244...)"
                          aria-label="1º Telefone familiar"
                          className="w-full bg-[#10233f] border border-blue-800/60 rounded-xl px-2.5 py-1.5 text-white font-mono text-[11px] placeholder:text-slate-500 disabled:opacity-50"
                        />
                      </div>

                      {/* 2.º Contacto Familiar / Emergência */}
                      {newContactStatus === 'PREENCHIDO' && (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <input
                            type="text"
                            value={newSecEmergencyName}
                            onChange={(e) => setNewSecEmergencyName(e.target.value)}
                            placeholder="2º Contacto Familiar / Emergência"
                            aria-label="2º Contacto familiar nome"
                            className="w-full bg-[#10233f] border border-blue-800/60 rounded-xl px-2.5 py-1.5 text-white text-[11px] placeholder:text-slate-500"
                          />
                          <select
                            value={newSecEmergencyRel}
                            onChange={(e) => setNewSecEmergencyRel(e.target.value)}
                            aria-label="Parentesco 2º contacto"
                            className="w-full bg-[#10233f] border border-blue-800/60 rounded-xl px-2.5 py-1.5 text-white text-[11px] cursor-pointer"
                          >
                            <option value="Irmão/Irmã">2º Parentesco: Irmão/Irmã</option>
                            <option value="Cônjuge">2º Parentesco: Cônjuge</option>
                            <option value="Pai">2º Parentesco: Pai</option>
                            <option value="Mãe">2º Parentesco: Mãe</option>
                            <option value="Tio/Tia">2º Parentesco: Tio/Tia</option>
                            <option value="Advogado/Tutor">2º Parentesco: Advogado / Tutor</option>
                            <option value="Outro">2º Parentesco: Outro</option>
                          </select>
                          <input
                            type="text"
                            value={newSecEmergencyPhone}
                            onChange={(e) => setNewSecEmergencyPhone(e.target.value)}
                            placeholder="2º Telefone (+244...)"
                            aria-label="2º Telefone familiar"
                            className="w-full bg-[#10233f] border border-blue-800/60 rounded-xl px-2.5 py-1.5 text-white font-mono text-[11px] placeholder:text-slate-500"
                          />
                        </div>
                      )}

                      {/* Fotografia Institucional (Frontal + Perfis) & Biometria / Sinais */}
                      <div className="bg-[#10233f] p-2.5 rounded-xl border border-blue-800/60 space-y-2">
                        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
                          <div className="flex items-center gap-2 shrink-0 flex-wrap">
                            <img
                              src={newPhotoDataUrl || buildInlinePortrait(newName || 'RP')}
                              alt="Foto frontal"
                              className="w-11 h-11 rounded-xl object-cover border border-blue-700/70 bg-[#0b192c]"
                            />
                            <label className="bg-blue-950 hover:bg-blue-900 text-blue-200 border border-blue-700/70 px-2 py-1 rounded-lg text-[10px] font-semibold cursor-pointer">
                              {newPhotoDataUrl ? 'Frontal OK' : 'Foto Frontal'}
                              <input
                                type="file"
                                accept="image/*"
                                onChange={(e) => handleInstitutionalPhotoUpload(e, 'front')}
                                className="hidden"
                              />
                            </label>
                            <label className="bg-blue-950 hover:bg-blue-900 text-blue-200 border border-blue-700/70 px-2 py-1 rounded-lg text-[10px] font-semibold cursor-pointer">
                              {newLeftProfilePhotoUrl ? 'Perfil Esq. OK' : 'Perfil Esq.'}
                              <input
                                type="file"
                                accept="image/*"
                                onChange={(e) => handleInstitutionalPhotoUpload(e, 'left')}
                                className="hidden"
                              />
                            </label>
                            <label className="bg-blue-950 hover:bg-blue-900 text-blue-200 border border-blue-700/70 px-2 py-1 rounded-lg text-[10px] font-semibold cursor-pointer">
                              {newRightProfilePhotoUrl ? 'Perfil Dir. OK' : 'Perfil Dir.'}
                              <input
                                type="file"
                                accept="image/*"
                                onChange={(e) => handleInstitutionalPhotoUpload(e, 'right')}
                                className="hidden"
                              />
                            </label>
                            <label className="bg-blue-950 hover:bg-blue-900 text-blue-200 border border-blue-700/70 px-2 py-1 rounded-lg text-[10px] font-semibold cursor-pointer">
                              {newDistinguishingMarksPhotoUrl ? 'Marcas OK' : 'Sinais/Marcas'}
                              <input
                                type="file"
                                accept="image/*"
                                onChange={(e) => handleInstitutionalPhotoUpload(e, 'marks')}
                                className="hidden"
                              />
                            </label>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 flex-1 w-full">
                            <input
                              type="text"
                              value={newVerifiedByName}
                              onChange={(e) => setNewVerifiedByName(e.target.value)}
                              placeholder="Identidade confirmada por (Nome + CIP) *"
                              aria-label="Pessoa que confirmou a identidade"
                              className="w-full bg-[#0b192c] border border-blue-800/60 rounded-lg px-2.5 py-1.5 text-white text-[11px]"
                              required
                            />
                            <select
                              value={newVerificationMethod}
                              onChange={(e) => setNewVerificationMethod(e.target.value)}
                              aria-label="Método de confirmação da identidade"
                              className="w-full bg-[#0b192c] border border-blue-800/60 rounded-lg px-2.5 py-1.5 text-white text-[11px] cursor-pointer"
                            >
                              <option value="Documento Físico (BI / Passaporte)">
                                Confirmação: Documento Físico
                              </option>
                              <option value="Registo Dactiloscópico / Biométrico">
                                Confirmação: Dactiloscópica / Biométrica
                              </option>
                              <option value="Auto Judicial / Identificação Policial">
                                Confirmação: Auto Judicial / Policial
                              </option>
                              <option value="Declaração + Reconhecimento Familiar">
                                Confirmação: Declaração + Testemunho
                              </option>
                            </select>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          <input
                            type="number"
                            min={100}
                            max={240}
                            value={newHeightCm}
                            onChange={(e) => setNewHeightCm(e.target.value)}
                            placeholder="Altura (cm)"
                            className="bg-[#0b192c] border border-blue-800/60 rounded-lg px-2 py-1 text-white font-mono text-[11px]"
                          />
                          <input
                            type="text"
                            value={newBuildType}
                            onChange={(e) => setNewBuildType(e.target.value)}
                            placeholder="Compleição física"
                            className="bg-[#0b192c] border border-blue-800/60 rounded-lg px-2 py-1 text-white text-[11px]"
                          />
                          <input
                            type="text"
                            value={newEyeColor}
                            onChange={(e) => setNewEyeColor(e.target.value)}
                            placeholder="Cor dos olhos"
                            className="bg-[#0b192c] border border-blue-800/60 rounded-lg px-2 py-1 text-white text-[11px]"
                          />
                          <input
                            type="text"
                            value={newHairColor}
                            onChange={(e) => setNewHairColor(e.target.value)}
                            placeholder="Cor do cabelo"
                            className="bg-[#0b192c] border border-blue-800/60 rounded-lg px-2 py-1 text-white text-[11px]"
                          />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_auto] gap-2 items-center">
                          <input
                            type="text"
                            value={newDistinguishingMarks}
                            onChange={(e) => setNewDistinguishingMarks(e.target.value)}
                            placeholder="Sinais particulares (cicatrizes, tatuagens, marcas)"
                            aria-label="Sinais particulares"
                            className="w-full bg-[#0b192c] border border-blue-800/60 rounded-lg px-2.5 py-1.5 text-white text-[11px] placeholder:text-slate-500"
                          />
                          <label className="flex items-center gap-1.5 text-[11px] text-slate-200 cursor-pointer whitespace-nowrap px-1">
                            <input
                              type="checkbox"
                              checked={newFingerprintCaptured}
                              onChange={(e) => setNewFingerprintCaptured(e.target.checked)}
                              className="rounded accent-emerald-500"
                            />
                            <span>Dactiloscópica</span>
                          </label>
                          <label className="flex items-center gap-1.5 text-[11px] text-slate-200 cursor-pointer whitespace-nowrap px-1">
                            <input
                              type="checkbox"
                              checked={newCriminalRecordRequested}
                              onChange={(e) => setNewCriminalRecordRequested(e.target.checked)}
                              className="rounded accent-blue-500"
                            />
                            <span>Reg. Criminal (Mod. 4)</span>
                          </label>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* SECÇÃO 2: TÍTULO LEGITIMADOR, MODALIDADE E ENQUADRAMENTO (ART. 13.º LEI N.º 8/08) */}
                  <div className="space-y-2.5 bg-[#0b192c] p-3 rounded-xl border border-blue-900/60">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-blue-300">
                      2. Título Legitimador, Modalidade e Mandado (Lei n.º 8/08)
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <select
                        value={newAdmissionModality}
                        onChange={(e) => setNewAdmissionModality(e.target.value as AdmissionModality)}
                        aria-label="Modalidade de Internamento"
                        className="w-full bg-[#10233f] border border-blue-700/80 rounded-xl px-2.5 py-2 text-white text-[11px] font-semibold cursor-pointer"
                      >
                        {(
                          [
                            'MANDADO_JUDICIAL_MP',
                            'APRESENTACAO_VOLUNTARIA_COM_ORDEM',
                            'APRESENTACAO_VOLUNTARIA_ESPONTANEA',
                            'EM_TRANSITO',
                            'CAPTURA_FLAGRANTE_DELITO',
                            'CAPTURA_EVADIDO',
                            'TRANSFERENCIA'
                          ] as AdmissionModality[]
                        ).map((m) => (
                          <option key={m} value={m}>
                            Modalidade: {ADMISSION_MODALITY_LABELS[m]}
                          </option>
                        ))}
                      </select>

                      <select
                        value={newIntakeFraming}
                        onChange={(e) => {
                          const val = e.target.value as JudicialIntakeFraming;
                          setNewIntakeFraming(val);
                          if (val === 'REVOGACAO_LIBERDADE_CONDICIONAL' && admissionLookupItem) {
                            setReentryReason('REVOGACAO_LIBERDADE_CONDICIONAL');
                          }
                        }}
                        aria-label="Enquadramento Jurídico à Entrada"
                        className="w-full bg-[#10233f] border border-blue-700/80 rounded-xl px-2.5 py-2 text-white text-[11px] font-semibold cursor-pointer"
                      >
                        <option value="DETIDO_PREVENTIVO">Detido / Prisão Preventiva</option>
                        <option value="CONDENADO_EXECUCAO_PENA">Condenado (Execução da Pena)</option>
                        <option value="REVOGACAO_LIBERDADE_CONDICIONAL">
                          Revogação de Liberdade Condicional
                        </option>
                        <option value="RECAPTURA_APOS_EVASAO">Recapturado após Evasão</option>
                        <option value="REGRESSO_PASSE_EXTRAPENAL">Regresso de Passe Extrapenal</option>
                        <option value="RECEBIDO_TRANSFERENCIA">Recebido por Transferência</option>
                      </select>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <select
                        value={newTitleValidationStatus}
                        onChange={(e) =>
                          setNewTitleValidationStatus(e.target.value as LegitimatingTitleStatus)
                        }
                        aria-label="Estado do título legitimador"
                        className="w-full bg-[#10233f] border border-blue-800/60 rounded-xl px-2.5 py-2 text-white text-[11px] cursor-pointer"
                      >
                        <option value="VALIDO">Título Legitimador: Válido e Completo</option>
                        <option value="PENDENTE_ESCLARECIMENTO">
                          Título Legitimador: Pendente de Esclarecimento
                        </option>
                        <option value="IRREGULAR_EM_REVISAO">
                          Título Legitimador: Irregular / Em Revisão
                        </option>
                      </select>
                      <select
                        value={newPenalClassificationStatus}
                        onChange={(e) =>
                          setNewPenalClassificationStatus(
                            e.target.value as PenalClassificationStatus
                          )
                        }
                        aria-label="Estado da classificação penal CPA"
                        className="w-full bg-[#10233f] border border-blue-800/60 rounded-xl px-2.5 py-2 text-white text-[11px] cursor-pointer"
                      >
                        <option value="CLASSIFICADA_CPA">Tipificação Penal: Classificada (CPA)</option>
                        <option value="PENDENTE_DE_DOCUMENTACAO">
                          Tipificação Penal: Pendente de Documentação (Dec. Exec. 272/16)
                        </option>
                      </select>
                    </div>

                    {newAdmissionModality === 'APRESENTACAO_VOLUNTARIA_ESPONTANEA' && (
                      <div className="bg-rose-950/60 border border-rose-700/70 p-2.5 rounded-xl text-[11px] text-rose-200 font-semibold">
                        Lei n.º 8/08, art. 13.º: apresentação espontânea sem ordem ou mandado competente não permite internamento direto. Encaminhe à autoridade judicial/MP ou altere para «Apresentação Voluntária c/ Ordem Competente».
                      </div>
                    )}

                    {newAdmissionModality === 'TRANSFERENCIA' && (
                      <div className="bg-purple-950/60 border border-purple-700/60 p-2.5 rounded-xl flex items-center justify-between gap-2 text-[11px]">
                        <span className="text-purple-200">
                          Transferência de outro estabelecimento utiliza a mesma FUR via Check-in.
                        </span>
                        <button
                          type="button"
                          onClick={() => setActiveTab('transfers')}
                          className="bg-purple-600 hover:bg-purple-500 text-white font-bold px-3 py-1 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Ir para Transferências
                        </button>
                      </div>
                    )}

                    {(newAdmissionModality === 'CAPTURA_EVADIDO' ||
                      newAdmissionModality === 'CAPTURA_FLAGRANTE_DELITO') && (
                      <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-2 items-center bg-rose-950/40 border border-rose-800/50 p-2 rounded-xl">
                        <input
                          type="datetime-local"
                          value={newLegalPresentationDeadline}
                          onChange={(e) => setNewLegalPresentationDeadline(e.target.value)}
                          aria-label="Prazo de apresentação à autoridade (48h)"
                          title="Prazo legal de apresentação à autoridade competente"
                          className="bg-[#10233f] border border-rose-700/60 rounded-lg px-2.5 py-1.5 text-white font-mono text-[11px]"
                        />
                        {newAdmissionModality === 'CAPTURA_EVADIDO' && (
                          <button
                            type="button"
                            onClick={() => setActiveTab('recapture')}
                            className="bg-rose-600 hover:bg-rose-500 text-white font-bold px-3 py-1.5 rounded-lg text-[11px] whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            Evadido com FUR? Abrir Recaptura
                          </button>
                        )}
                      </div>
                    )}

                    {/* Encaminhamento automático se o utilizador selecionar fluxo que opera sobre FUR existente */}
                    {(newIntakeFraming === 'RECAPTURA_APOS_EVASAO' ||
                      newIntakeFraming === 'REGRESSO_PASSE_EXTRAPENAL' ||
                      newIntakeFraming === 'RECEBIDO_TRANSFERENCIA' ||
                      (!admissionLookupItem &&
                        newIntakeFraming === 'REVOGACAO_LIBERDADE_CONDICIONAL')) && (
                      <div className="bg-amber-950/70 border border-amber-700/70 p-3 rounded-xl space-y-2 text-[11px]">
                        <div className="text-amber-200 font-semibold">
                          {newIntakeFraming === 'RECAPTURA_APOS_EVASAO' &&
                            'Recaptura após evasão reativa o ciclo interrompido na mesma FUR com Auto de Recaptura (sem criar segunda ficha).'}
                          {newIntakeFraming === 'REGRESSO_PASSE_EXTRAPENAL' &&
                            'Regresso de passe extrapenal exige o Termo/Guia de Regresso sobre a FUR em saída temporária.'}
                          {newIntakeFraming === 'RECEBIDO_TRANSFERENCIA' &&
                            'Receção por transferência utiliza a Guia de Transferência PNAP emitida na província/unidade de origem.'}
                          {newIntakeFraming === 'REVOGACAO_LIBERDADE_CONDICIONAL' &&
                            'Revogação de liberdade condicional preserva o vínculo à sentença anterior. Pesquise e selecione a FUR do cidadão no Passo 1 acima.'}
                        </div>
                        {newIntakeFraming !== 'REVOGACAO_LIBERDADE_CONDICIONAL' && (
                          <button
                            type="button"
                            onClick={() =>
                              setActiveTab(
                                newIntakeFraming === 'RECAPTURA_APOS_EVASAO'
                                  ? 'recapture'
                                  : newIntakeFraming === 'REGRESSO_PASSE_EXTRAPENAL'
                                  ? 'passes'
                                  : 'transfers'
                              )
                            }
                            className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold px-3 py-1.5 rounded-lg cursor-pointer"
                          >
                            {newIntakeFraming === 'RECAPTURA_APOS_EVASAO'
                              ? 'Abrir Fluxo Oficial de Recaptura'
                              : newIntakeFraming === 'REGRESSO_PASSE_EXTRAPENAL'
                              ? 'Abrir Fluxo de Passes Extrapenais'
                              : 'Abrir Receção de Transferências (Trânsito)'}
                          </button>
                        )}
                      </div>
                    )}

                    {/* Documentos específicos: DETIDO PREVENTIVO */}
                    {newIntakeFraming === 'DETIDO_PREVENTIVO' && (
                      <div className="space-y-2">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <select
                            value={newPreventiveBasis}
                            onChange={(e) =>
                              setNewPreventiveBasis(e.target.value as PreventiveDetentionBasis)
                            }
                            aria-label="Fundamento da prisão preventiva"
                            className="w-full bg-[#10233f] border border-blue-800/60 rounded-xl px-2.5 py-2 text-white text-[11px] cursor-pointer"
                          >
                            <option value="MANDADO_PRISAO_PREVENTIVA_JUIZ">
                              Fundamento: Mandado Prisão Preventiva (Juiz)
                            </option>
                            <option value="MANDADO_DETENCAO_MINISTERIO_PUBLICO">
                              Fundamento: Mandado de Detenção (Ministério Público)
                            </option>
                            <option value="FLAGRANTE_DELITO">
                              Fundamento: Flagrante Delito + Validação
                            </option>
                            <option value="APRESENTACAO_VOLUNTARIA_MANDADO">
                              Fundamento: Apresentação Voluntária com Mandado
                            </option>
                          </select>
                          <input
                            type="text"
                            value={newMandateNumber}
                            onChange={(e) => setNewMandateNumber(e.target.value)}
                            placeholder={
                              newAdmissionModality === 'EM_TRANSITO'
                                ? 'N.º Guia de Trânsito / Condução'
                                : newAdmissionModality === 'CAPTURA_FLAGRANTE_DELITO' ||
                                  newPreventiveBasis === 'FLAGRANTE_DELITO'
                                ? 'N.º Auto de Captura / Notícia'
                                : 'N.º Mandado de Detenção / Preventiva'
                            }
                            aria-label="Documento de detenção preventiva"
                            className="w-full bg-[#10233f] border border-blue-800/60 rounded-xl px-3 py-2 text-white font-mono text-[11px] placeholder:text-slate-500"
                          />
                        </div>
                      </div>
                    )}

                    {/* Documentos específicos: CONDENADO EM EXECUÇÃO DA PENA */}
                    {newIntakeFraming === 'CONDENADO_EXECUCAO_PENA' && (
                      <div className="space-y-2 bg-[#10233f]/60 p-2.5 rounded-xl border border-indigo-800/60">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={newSentenceAcordaoNumber}
                            onChange={(e) => setNewSentenceAcordaoNumber(e.target.value)}
                            placeholder="N.º da Sentença / Acórdão *"
                            aria-label="Número da sentença ou acórdão"
                            className="w-full bg-[#0b192c] border border-indigo-700/70 rounded-xl px-3 py-2 text-white font-mono text-[11px] placeholder:text-slate-500"
                            required={newTitleValidationStatus === 'VALIDO'}
                          />
                          <input
                            type="text"
                            value={newExecutionOrderNumber}
                            onChange={(e) => setNewExecutionOrderNumber(e.target.value)}
                            placeholder="N.º Guia / Ordem de Execução da Pena *"
                            aria-label="Guia de execução da pena"
                            className="w-full bg-[#0b192c] border border-indigo-700/70 rounded-xl px-3 py-2 text-white font-mono text-[11px] placeholder:text-slate-500"
                            required={newTitleValidationStatus === 'VALIDO'}
                          />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <label className="text-[10px] text-slate-400">
                            Data da Sentença
                            <input
                              type="date"
                              value={newSentenceDate}
                              onChange={(e) => setNewSentenceDate(e.target.value)}
                              className="w-full mt-0.5 bg-[#0b192c] border border-indigo-800/60 rounded-lg px-2 py-1.5 text-white font-mono text-[11px]"
                            />
                          </label>
                          <label className="text-[10px] text-slate-400">
                            Trânsito em Julgado
                            <input
                              type="date"
                              value={newTransitDate}
                              onChange={(e) => setNewTransitDate(e.target.value)}
                              className="w-full mt-0.5 bg-[#0b192c] border border-indigo-800/60 rounded-lg px-2 py-1.5 text-white font-mono text-[11px]"
                            />
                          </label>
                          <label className="text-[10px] text-slate-400">
                            Regime de Pena
                            <select
                              value={newPenalRegime}
                              onChange={(e) =>
                                setNewPenalRegime(
                                  e.target.value as 'FECHADO' | 'SEMI_ABERTO' | 'ABERTO'
                                )
                              }
                              className="w-full mt-0.5 bg-[#0b192c] border border-indigo-800/60 rounded-lg px-2 py-1.5 text-white text-[11px] cursor-pointer"
                            >
                              <option value="FECHADO">Regime Fechado</option>
                              <option value="SEMI_ABERTO">Regime Semi-Aberto</option>
                              <option value="ABERTO">Regime Aberto</option>
                            </select>
                          </label>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <input
                            type="text"
                            value={newExecutingCourtName}
                            onChange={(e) => setNewExecutingCourtName(e.target.value)}
                            placeholder="Juízo Execução Penas (se distinto)"
                            className="w-full bg-[#0b192c] border border-indigo-800/60 rounded-lg px-2.5 py-1.5 text-white text-[11px] placeholder:text-slate-500"
                          />
                          <label className="text-[10px] text-slate-400">
                            Pena (Anos)
                            <input
                              type="number"
                              min={0}
                              max={40}
                              value={newSentenceYears}
                              onChange={(e) => setNewSentenceYears(Number(e.target.value) || 0)}
                              className="w-full mt-0.5 bg-[#0b192c] border border-indigo-800/60 rounded-lg px-2.5 py-1.5 text-white font-mono text-[11px]"
                            />
                          </label>
                          <label className="text-[10px] text-slate-400">
                            Meses Adicionais
                            <input
                              type="number"
                              min={0}
                              max={11}
                              value={newSentenceMonths}
                              onChange={(e) => setNewSentenceMonths(Number(e.target.value) || 0)}
                              className="w-full mt-0.5 bg-[#0b192c] border border-indigo-800/60 rounded-lg px-2.5 py-1.5 text-white font-mono text-[11px]"
                            />
                          </label>
                        </div>
                        {(() => {
                          const ms = computeSentenceMilestones(
                            newSentenceCountStartDate || newAdmissionDate,
                            newSentenceYears,
                            newSentenceMonths
                          );
                          if (!ms) return null;
                          return (
                            <div className="text-[10px] font-mono text-indigo-200 bg-[#0b192c] border border-indigo-800/50 rounded-lg px-2.5 py-1">
                              Marcos Penais: 1/4 {ms.quarterDate} · 1/2 {ms.halfDate} · Termo{' '}
                              {ms.endOfSentenceDate}
                            </div>
                          );
                        })()}
                      </div>
                    )}

                    {/* Campos transversais de processo, tribunal, tipologia de crime e artigo CPA */}
                    {(newIntakeFraming === 'DETIDO_PREVENTIVO' ||
                      newIntakeFraming === 'CONDENADO_EXECUCAO_PENA' ||
                      (Boolean(admissionLookupItem) &&
                        newIntakeFraming === 'REVOGACAO_LIBERDADE_CONDICIONAL')) && (
                      <>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <select
                            value={newDetentionCategory}
                            onChange={(e) =>
                              setNewDetentionCategory(e.target.value as DetentionLegalCategory)
                            }
                            aria-label="Categoria legal de internamento"
                            className="w-full bg-[#10233f] border border-blue-800/60 rounded-xl px-2.5 py-2 text-white text-[11px] cursor-pointer"
                          >
                            {(Object.keys(DETENTION_CATEGORY_LABELS) as DetentionLegalCategory[]).map(
                              (c) => (
                                <option key={c} value={c}>
                                  {DETENTION_CATEGORY_LABELS[c]}
                                </option>
                              )
                            )}
                          </select>
                          <input
                            type="text"
                            value={newDisposalAuthority}
                            onChange={(e) => setNewDisposalAuthority(e.target.value)}
                            placeholder="À ordem de (Juízo / Procurador)"
                            aria-label="Autoridade à ordem de quem fica preso"
                            className="w-full bg-[#10233f] border border-blue-800/60 rounded-xl px-3 py-2 text-white text-[11px] placeholder:text-slate-500"
                          />
                          <select
                            value={newFamilyNotifiedBy}
                            onChange={(e) =>
                              setNewFamilyNotifiedBy(e.target.value as 'RECLUSO' | 'DIRECAO')
                            }
                            aria-label="Meio de notificação familiar"
                            className="w-full bg-[#10233f] border border-blue-800/60 rounded-xl px-2.5 py-2 text-white text-[11px] cursor-pointer"
                          >
                            <option value="RECLUSO">Notificação Familiar: Pelo Recluso</option>
                            <option value="DIRECAO">Notificação Familiar: Pela Direção</option>
                          </select>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <select
                            value={newWarrantIssuerType}
                            onChange={(e) =>
                              setNewWarrantIssuerType(e.target.value as WarrantIssuerType)
                            }
                            aria-label="Entidade emissora do mandado"
                            className="w-full bg-[#10233f] border border-blue-800/60 rounded-xl px-2.5 py-2 text-white text-[11px] cursor-pointer"
                          >
                            {(Object.keys(WARRANT_ISSUER_LABELS) as WarrantIssuerType[]).map((k) => (
                              <option key={k} value={k}>
                                Emissor: {WARRANT_ISSUER_LABELS[k]}
                              </option>
                            ))}
                          </select>
                          <input
                            type="text"
                            value={newCourt}
                            onChange={(e) => setNewCourt(e.target.value)}
                            placeholder="Tribunal / PGR / Órgão Emissor"
                            aria-label="Tribunal"
                            className="w-full bg-[#10233f] border border-blue-800/60 rounded-xl px-3 py-2 text-white text-[11px] placeholder:text-slate-500"
                          />
                          <input
                            type="date"
                            value={newMandateIssueDate}
                            onChange={(e) => setNewMandateIssueDate(e.target.value)}
                            aria-label="Data de emissão do mandado"
                            title="Data de emissão do mandado"
                            className="w-full bg-[#10233f] border border-blue-800/60 rounded-xl px-2.5 py-2 text-white font-mono text-[11px]"
                          />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <input
                            type="text"
                            value={newProcessNumber}
                            onChange={(e) => setNewProcessNumber(e.target.value)}
                            placeholder="N.º Processo-Crime"
                            aria-label="Processo"
                            className="w-full bg-[#10233f] border border-blue-800/60 rounded-xl px-3 py-2 text-white font-mono text-[11px] placeholder:text-slate-500"
                          />
                          <select
                            value={newCrimeFamily}
                            onChange={(e) => setNewCrimeFamily(e.target.value as CrimeFamilyCode)}
                            aria-label="Família Delitiva"
                            className="w-full bg-[#10233f] border border-blue-800/60 rounded-xl px-2.5 py-2 text-white text-[11px] cursor-pointer"
                          >
                            {(Object.keys(CRIME_FAMILY_LABELS) as CrimeFamilyCode[]).map((k) => (
                              <option key={k} value={k}>
                                Família: {CRIME_FAMILY_LABELS[k]}
                              </option>
                            ))}
                          </select>
                          <input
                            type="date"
                            value={newAdmissionDate}
                            onChange={(e) => setNewAdmissionDate(e.target.value)}
                            aria-label="Data de Admissão"
                            title="Data de Ingresso"
                            className="w-full bg-[#10233f] border border-blue-800/60 rounded-xl px-2.5 py-2 text-white font-mono text-[11px]"
                          />
                        </div>

                        {newPenalClassificationStatus === 'PENDENTE_DE_DOCUMENTACAO' ? (
                          <div className="bg-amber-950/40 border border-amber-700/60 rounded-xl p-2.5 text-[11px] text-amber-200">
                            Decreto Executivo n.º 272/16, art. 7.º: tipificação penal em PENDENTE_DE_DOCUMENTACAO. Nenhuma infração CPA será inventada à entrada; abre pendência DOCUMENTACAO_PENAL sem confundir com título irregular.
                          </div>
                        ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-start">
                          <div className="space-y-1">
                            <CpaCrimeCombobox
                              value={newCrime}
                              articleValue={newPenalArticle}
                              selectedBlock={activeBlockFilterForCombobox}
                              selectedOption={selectedCpaCrimeOption}
                              ariaLabel="Crime"
                              placeholder="Tipificação do Crime (Catálogo CPA ou texto) *"
                              required={newPenalClassificationStatus === 'CLASSIFICADA_CPA'}
                              onChangeText={(text) => {
                                setNewCrime(text);
                                if (selectedCpaCrimeOption && text !== selectedCpaCrimeOption.officialName) {
                                  setSelectedCpaCrimeOption(null);
                                }
                              }}
                              onClearSelection={() => {
                                setSelectedCpaCrimeOption(null);
                                setNewPenalArticle('');
                              }}
                              onSelectOption={(opt) => {
                                setSelectedCpaCrimeOption(opt);
                                setNewCrime(opt.officialName);
                                setNewPenalArticle(opt.articleValue);
                                setNewCrimeFamily(opt.legacyCrimeFamily);
                                setBlockExceptionReason('');
                                setBlockExceptionJustification('');
                              }}
                            />
                            {newAllocationType === 'DEFINITIVA' &&
                              resolveOperationalGroupFromBlock(selectedAdmBlk) && (
                                <div className="flex items-center justify-between gap-2 text-[10px] text-slate-400 px-1">
                                  <span>
                                    {crimeBlockFilterEnabled
                                      ? `Filtro operacional ativo (${selectedAdmBlk?.name}) — não exclui outros blocos`
                                      : 'Catálogo completo visível (sem filtro de bloco)'}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => setCrimeBlockFilterEnabled((prev) => !prev)}
                                    className="text-blue-300 hover:text-blue-200 underline cursor-pointer shrink-0"
                                  >
                                    {crimeBlockFilterEnabled
                                      ? 'Ver todos os crimes'
                                      : 'Sugerir do bloco'}
                                  </button>
                                </div>
                              )}
                          </div>
                          <input
                            type="text"
                            value={newPenalArticle}
                            onChange={(e) => setNewPenalArticle(e.target.value)}
                            placeholder="Artigo Penal (ex: Art. 402.º CPA)"
                            aria-label="Artigo Penal"
                            className="w-full bg-[#10233f] border border-blue-800/60 rounded-xl px-3 py-2 text-white text-[11px] placeholder:text-slate-500"
                          />
                          <input
                            type="date"
                            value={
                              newIntakeFraming === 'CONDENADO_EXECUCAO_PENA'
                                ? newSentenceCountStartDate
                                : newPreventiveDetentionDeadline
                            }
                            onChange={(e) =>
                              newIntakeFraming === 'CONDENADO_EXECUCAO_PENA'
                                ? setNewSentenceCountStartDate(e.target.value)
                                : setNewPreventiveDetentionDeadline(e.target.value)
                            }
                            aria-label={
                              newIntakeFraming === 'CONDENADO_EXECUCAO_PENA'
                                ? 'Início contagem da pena'
                                : 'Prazo máximo prisão preventiva'
                            }
                            title={
                              newIntakeFraming === 'CONDENADO_EXECUCAO_PENA'
                                ? 'Início contagem da pena'
                                : 'Prazo máximo prisão preventiva'
                            }
                            className="w-full bg-[#10233f] border border-blue-800/60 rounded-xl px-2.5 py-2 text-white font-mono text-[11px]"
                          />
                        </div>
                        )}
                      </>
                    )}
                  </div>

                  {/* SECÇÃO 3: ALOCAÇÃO PRISIONAL EM 3 DIMENSÕES ORTOGONAIS */}
                  <div className="space-y-2.5 bg-[#0b192c] p-3 rounded-xl border border-blue-900/60">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-blue-300">
                        3. Alocação Prisional em 3 Dimensões
                      </div>
                      <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-950/70 border border-emerald-700/50 text-emerald-300 font-semibold font-mono">
                        Penal: {previewAdmissionLegalStatus} · Custódia: ATIVO_NA_UNIDADE · Física:{' '}
                        {allocationPreview.physicalPlacementStatus ||
                          (newAllocationType === 'PROVISORIA'
                            ? 'PROVISORIA_SEM_CELA'
                            : 'PROVISORIA_TRIAGEM')}
                      </span>
                    </div>

                    {provinceEstablishments.length > 0 ? (
                      <div className="space-y-1">
                        <select
                          value={newEstablishmentId}
                          onChange={(e) => {
                            const nextId = e.target.value;
                            setNewEstablishmentId(nextId);
                            const est = provinceEstablishments.find(
                              (x) => x.establishmentId === nextId
                            );
                            const firstPav = est?.pavilions?.[0];
                            const firstBlk = firstPav?.blocks?.[0];
                            const firstFreeCell =
                              firstBlk?.cells?.find((c) => getCellFreeSpots(c) > 0) ||
                              firstBlk?.cells?.[0];
                            setNewPavilionId(firstPav?.pavilionId || '');
                            setNewBlockId(firstBlk?.blockId || '');
                            setNewCellId(firstFreeCell?.cellId || '');
                          }}
                          aria-label="Estabelecimento"
                          className="w-full bg-[#10233f] border border-blue-800/60 rounded-xl px-3 py-2 text-white text-[11px] cursor-pointer"
                        >
                          {provinceEstablishments.map((est) => (
                            <option key={est.establishmentId} value={est.establishmentId}>
                              {est.name} ({est.code}) · Regime {resolveEstablishmentGenderPolicy(est)} ·{' '}
                              {est.activeInmatesCount}/{est.totalCapacity} vagas
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : (
                      <div className="p-2.5 rounded-xl bg-rose-950/50 border border-rose-700/60 text-[11px] text-rose-200">
                        Nenhum estabelecimento homologado encontrado nesta província. Configure unidades no Painel de Administração.
                      </div>
                    )}

                    {/* Sugestões automáticas de Cela de Triagem (Sexo · Idade <16/menor18 · Estatuto · Família Delitiva) */}
                    {(() => {
                      const triageSug = suggestCompatibleTriageCells(selectedAdmissionEst, {
                        inmateId: reentryInmate?.inmateId || admissionLookupItem?.inmateId,
                        gender: previewAdmissionGender,
                        dateOfBirth: reentryInmate?.profile.dateOfBirth || newDateOfBirth || undefined,
                        ageYears: previewAdmissionAgeEval.ageYears,
                        legalStatus: previewAdmissionLegalStatus,
                        crimeFamily: newCrimeFamily,
                        isForeigner: isForeignNationality(reentryInmate?.profile.nationality || newNationality)
                      });
                      if (
                        triageSug.compatibleCells.length === 0 &&
                        triageSug.separationWarnings.length === 0
                      ) {
                        return null;
                      }
                      return (
                        <div className="bg-[#10233f] border border-blue-800/50 rounded-xl p-2 space-y-1.5 text-[11px]">
                          {triageSug.separationWarnings.length > 0 && (
                            <div className="text-amber-300 font-medium">
                              {triageSug.separationWarnings.join(' · ')}
                            </div>
                          )}
                          {triageSug.compatibleCells.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-[10px] text-slate-400">Sugestões:</span>
                              {triageSug.compatibleCells.slice(0, 3).map((s) => (
                                <button
                                  key={s.cellId}
                                  type="button"
                                  onClick={() => {
                                    setNewAllocationType('DEFINITIVA');
                                    setNewPavilionId(s.pavilionId);
                                    setNewBlockId(s.blockId);
                                    setNewCellId(s.cellId);
                                  }}
                                  className={`px-2 py-0.5 rounded-lg border font-mono text-[10px] cursor-pointer ${
                                    newAllocationType === 'DEFINITIVA' && newCellId === s.cellId
                                      ? 'bg-blue-600 text-white border-blue-400'
                                      : 'bg-[#0b192c] text-blue-200 border-blue-800/60'
                                  }`}
                                >
                                  {s.pavilionName} · {s.cellCode} ({s.freeSpots} liv.)
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    {/* Modo de Alocação Física (Definitiva vs Provisória sem cela definitiva) */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setNewAllocationType('DEFINITIVA')}
                        className={`px-3 py-2 rounded-xl border text-[11px] font-semibold text-left transition-colors cursor-pointer ${
                          newAllocationType === 'DEFINITIVA'
                            ? 'bg-blue-700/30 border-blue-400 text-white'
                            : 'bg-[#10233f] border-blue-900/60 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        Cela Definitiva (Pavilhão · Bloco · Cela)
                      </button>

                      <button
                        type="button"
                        onClick={() => setNewAllocationType('PROVISORIA')}
                        className={`px-3 py-2 rounded-xl border text-[11px] font-semibold text-left transition-colors cursor-pointer ${
                          newAllocationType === 'PROVISORIA'
                            ? 'bg-amber-600/20 border-amber-400 text-amber-200'
                            : 'bg-[#10233f] border-blue-900/60 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        Localização Provisória (Sem Cela Definitiva)
                      </button>
                    </div>

                    {newAllocationType === 'DEFINITIVA' ? (
                      admissionPavilions.length > 0 ? (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <select
                            value={newPavilionId}
                            onChange={(e) => {
                              setNewPavilionId(e.target.value);
                              const p = admissionPavilions.find(
                                (x) => x.pavilionId === e.target.value
                              );
                              const b = p?.blocks?.[0];
                              const firstFree =
                                b?.cells?.find((c) => getCellFreeSpots(c) > 0) || b?.cells?.[0];
                              setNewBlockId(b?.blockId || '');
                              setNewCellId(firstFree?.cellId || '');
                            }}
                            aria-label="Pavilhão"
                            className="bg-[#10233f] border border-blue-800/60 rounded-xl px-2.5 py-2 text-white text-[11px] cursor-pointer"
                          >
                            {admissionPavilions.map((p) => {
                              const gScope = resolvePavilionGenderScope(p, selectedAdmissionEst);
                              const lRule = resolvePavilionAllowedLegalStatus(p);
                              return (
                                <option key={p.pavilionId} value={p.pavilionId}>
                                  {p.name} [{gScope} · {lRule}]
                                </option>
                              );
                            })}
                          </select>

                          <select
                            value={newBlockId}
                            onChange={(e) => {
                              setNewBlockId(e.target.value);
                              const b = admissionBlocks.find((x) => x.blockId === e.target.value);
                              const firstFree =
                                b?.cells?.find((c) => getCellFreeSpots(c) > 0) || b?.cells?.[0];
                              setNewCellId(firstFree?.cellId || '');
                            }}
                            aria-label="Bloco"
                            className="bg-[#10233f] border border-blue-800/60 rounded-xl px-2.5 py-2 text-white text-[11px] cursor-pointer"
                            disabled={admissionBlocks.length === 0}
                          >
                            {admissionBlocks.length > 0 ? (
                              admissionBlocks.map((b) => {
                                const hasCrimeSignal = Boolean(
                                  selectedCpaCrimeOption || newCrime.trim() || newPenalArticle.trim()
                                );
                                const blkGroup = resolveOperationalGroupFromBlock(b);
                                const isCompatible =
                                  !hasCrimeSignal ||
                                  !blkGroup ||
                                  isPhysicalBlockCompatibleWithCrime(b, {
                                    selectedOption: selectedCpaCrimeOption,
                                    freeTextCrime: newCrime,
                                    freeTextArticle: newPenalArticle,
                                    legacyCrimeFamily: newCrimeFamily,
                                  });
                                const tag =
                                  hasCrimeSignal && blkGroup
                                    ? isCompatible
                                      ? ' · Compatível'
                                      : ' · Alerta Triagem'
                                    : '';
                                return (
                                  <option key={b.blockId} value={b.blockId}>
                                    {b.name}
                                    {tag}
                                  </option>
                                );
                              })
                            ) : (
                              <option value="">Sem blocos no pavilhão</option>
                            )}
                          </select>

                          <select
                            value={newCellId}
                            onChange={(e) => setNewCellId(e.target.value)}
                            aria-label="Cela"
                            className="bg-[#10233f] border border-blue-800/60 rounded-xl px-2.5 py-2 text-white font-mono text-[11px] cursor-pointer"
                            disabled={admissionCells.length === 0}
                          >
                            {admissionCells.length > 0 ? (
                              admissionCells.map((c) => {
                                const occ = getCellEffectiveOccupancy(
                                  c,
                                  reentryInmate?.inmateId || admissionLookupItem?.inmateId
                                );
                                const free = getCellFreeSpots(
                                  c,
                                  reentryInmate?.inmateId || admissionLookupItem?.inmateId
                                );
                                return (
                                  <option key={c.cellId} value={c.cellId}>
                                    Cela {c.code} ({occ}/{c.capacity} ·{' '}
                                    {free > 0 ? `${free} livres` : 'LOTADA'})
                                  </option>
                                );
                              })
                            ) : (
                              <option value="">Sem celas no bloco</option>
                            )}
                          </select>
                        </div>
                      ) : (
                        <div className="p-2.5 rounded-xl bg-amber-950/40 border border-amber-700/60 flex flex-wrap items-center justify-between gap-2 text-[11px] text-amber-200">
                          <span>
                            Unidade sem pavilhões/celas configurados no Painel de Administração.
                          </span>
                          <button
                            type="button"
                            onClick={() => setNewAllocationType('PROVISORIA')}
                            className="px-2.5 py-1 rounded-lg bg-amber-500 text-slate-950 font-bold text-[10px] cursor-pointer hover:bg-amber-400"
                          >
                            Usar Localização Provisória
                          </button>
                        </div>
                      )
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={newProvisionalLocation}
                          onChange={(e) => setNewProvisionalLocation(e.target.value)}
                          placeholder="Localização Física Provisória * (ex: Camarata de Triagem)"
                          aria-label="Localização Física Provisória"
                          className="w-full bg-[#10233f] border border-amber-700/70 rounded-xl px-3 py-2 text-white text-[11px] placeholder:text-slate-500"
                          required
                        />
                        <input
                          type="text"
                          value={newProvisionalReason}
                          onChange={(e) => setNewProvisionalReason(e.target.value)}
                          placeholder="Motivo operacional (ex: Lotação / Classificação)"
                          aria-label="Motivo de alocação provisória"
                          className="w-full bg-[#10233f] border border-blue-800/60 rounded-xl px-3 py-2 text-white text-[11px] placeholder:text-slate-500"
                        />
                      </div>
                    )}

                    {crimeBlockCompatibility.status === 'NEUTRAL_SCREENING' &&
                      (newCrime.trim() || newPenalArticle.trim()) && (
                        <div className="p-2 rounded-xl bg-slate-900/70 border border-slate-700/60 text-[10px] text-slate-300">
                          Registo sem correspondência direta no catálogo CPA (texto livre retrocompatível) — alocação operacional avaliada sem exclusão jurídica.
                        </div>
                      )}

                    {(crimeBlockCompatibility.status === 'INCOMPATIBILITY_ALERT' ||
                      crimeBlockCompatibility.isPendingQuarantined) && (
                      <div className="p-2.5 rounded-xl bg-amber-950/40 border border-amber-700/60 space-y-2 text-[11px] text-amber-200">
                        <div className="text-[10px] uppercase tracking-wider font-semibold text-amber-300">
                          Apoio Operacional Não Vinculativo (sem exclusão jurídica · hardBlocked: false)
                        </div>
                        {crimeBlockCompatibility.isPendingQuarantined &&
                          crimeBlockCompatibility.pendingNotice && (
                            <div>{crimeBlockCompatibility.pendingNotice}</div>
                          )}
                        {crimeBlockCompatibility.status === 'INCOMPATIBILITY_ALERT' && (
                          <>
                            <div>{crimeBlockCompatibility.alertMessage}</div>
                            {crimeBlockCompatibility.recommendedDefinitiveBlocks.length > 0 && (() => {
                              const suggestedBlockInPav =
                                newAllocationType === 'DEFINITIVA'
                                  ? admissionBlocks.find((b) =>
                                      isPhysicalBlockCompatibleWithCrime(b, {
                                        selectedOption: selectedCpaCrimeOption,
                                        freeTextCrime: newCrime,
                                        freeTextArticle: newPenalArticle,
                                        legacyCrimeFamily: newCrimeFamily,
                                      })
                                    )
                                  : undefined;
                              return (
                                <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-amber-300/90">
                                  <span>
                                    Sugestão operacional de bloco:{' '}
                                    {crimeBlockCompatibility.recommendedDefinitiveBlocks
                                      .map((b) => DEFINITIVE_BLOCK_SHORT_LABELS[b])
                                      .join(', ')}
                                  </span>
                                  {suggestedBlockInPav && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const firstFree =
                                          suggestedBlockInPav.cells?.find(
                                            (c) => getCellFreeSpots(c) > 0
                                          ) || suggestedBlockInPav.cells?.[0];
                                        setNewBlockId(suggestedBlockInPav.blockId);
                                        setNewCellId(firstFree?.cellId || '');
                                        setBlockExceptionReason('');
                                        setBlockExceptionJustification('');
                                      }}
                                      className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-500/60 text-amber-200 hover:bg-amber-500/30 font-semibold cursor-pointer"
                                    >
                                      Aplicar sugestão ({suggestedBlockInPav.name})
                                    </button>
                                  )}
                                </div>
                              );
                            })()}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <select
                                value={blockExceptionReason}
                                onChange={(e) =>
                                  setBlockExceptionReason(
                                    e.target.value as BlockCompatibilityExceptionReason | ''
                                  )
                                }
                                aria-label="Motivo de exceção de bloco"
                                className="bg-[#10233f] border border-amber-700/60 rounded-xl px-2.5 py-1.5 text-white text-[11px] cursor-pointer"
                              >
                                <option value="">
                                  Exceção operacional (opcional): selecionar motivo
                                </option>
                                {crimeBlockCompatibility.exceptionReasonsAllowed.map((reason) => (
                                  <option key={reason} value={reason}>
                                    {BLOCK_EXCEPTION_REASON_LABELS[reason]}
                                  </option>
                                ))}
                              </select>
                              <input
                                type="text"
                                value={blockExceptionJustification}
                                onChange={(e) => setBlockExceptionJustification(e.target.value)}
                                placeholder="Justificação técnica / segurança (opcional)"
                                aria-label="Justificação da exceção de bloco"
                                className="bg-[#10233f] border border-amber-700/60 rounded-xl px-2.5 py-1.5 text-white text-[11px] placeholder:text-slate-400"
                              />
                            </div>
                          </>
                        )}
                      </div>
                    )}

                    {/* Validação em tempo real da capacidade, sexo e regra institucional */}
                    <div
                      className={`p-2 rounded-xl border text-[11px] flex items-start gap-2 ${
                        allocationPreview.valid
                          ? 'bg-emerald-950/35 border-emerald-700/50 text-emerald-200'
                          : 'bg-rose-950/45 border-rose-700/60 text-rose-200'
                      }`}
                    >
                      {allocationPreview.valid ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      ) : (
                        <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                      )}
                      <div>
                        {allocationPreview.valid ? (
                          newAllocationType === 'PROVISORIA' ? (
                            <span>
                              Alocação provisória validada ({selectedAdmissionEst?.name}): custódia{' '}
                              <strong>ATIVO_NA_UNIDADE</strong> sem cela definitiva em{' '}
                              <strong>{newProvisionalLocation.trim()}</strong>.
                            </span>
                          ) : (
                            <span>
                              Alocação definitiva validada em{' '}
                              <strong>
                                {selectedAdmPav?.name} · {selectedAdmBlk?.name} · Cela{' '}
                                {admissionCells.find((c) => c.cellId === newCellId)?.code || newCellId}
                              </strong>{' '}
                              ({allocationPreview.freeSpots ?? 0} vagas livres de{' '}
                              {allocationPreview.capacity ?? 0} · Compatível com sexo{' '}
                              {previewAdmissionGender === 'F' ? 'Feminino' : 'Masculino'} e regra{' '}
                              {selectedAdmPav
                                ? resolvePavilionAllowedLegalStatus(selectedAdmPav)
                                : 'MISTO'}
                              ).
                            </span>
                          )
                        ) : (
                          <span>{allocationPreview.message}</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* SECÇÃO 4: TRIAGEM OPERACIONAL INICIAL & CONFIDENCIALIDADE RIGOROSA (1ª ADMISSÃO & REENTRADA) */}
                  {(() => {
                    const dlpCheck = detectClinicalConfidentialityViolation([
                      triageDietFlag,
                      triageAllergyFlag,
                      triageAllergyFoodDetail
                    ]);
                    const recommendedPriority = computeRecommendedReferralPriority({
                      suicideRisk: triageSuicideRisk,
                      infectiousRisk: triageInfectiousRisk,
                      mobilityRestricted: triageMobilityRestricted,
                      allergyFlags: triageAllergyFlag ? [triageAllergyFlag] : [],
                      requested: triageReferralPriority
                    });
                    return (
                      <div className="space-y-2.5 bg-[#0b192c] p-3 rounded-xl border border-blue-900/60">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-blue-300">
                            4. Espólio Check-in, Triagem SLA 72h &amp; Sigilo Clínico
                          </div>
                          <span className="text-[10px] text-amber-300 font-mono">
                            {currentUser.assignments.role === 'HEALTH_SPECIALIST'
                              ? 'Prontuário Clínico na Etapa 4'
                              : 'Sem diagnósticos / medicação'}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          <input
                            type="text"
                            value={newClothingItems}
                            onChange={(e) => setNewClothingItems(e.target.value)}
                            placeholder="Espólio: Roupas (opcional)"
                            className="bg-[#10233f] border border-blue-800/60 rounded-xl px-2.5 py-1.5 text-white text-[11px] placeholder:text-slate-500"
                          />
                          <input
                            type="text"
                            value={newPersonalObjects}
                            onChange={(e) => setNewPersonalObjects(e.target.value)}
                            placeholder="Objetos pessoais"
                            className="bg-[#10233f] border border-blue-800/60 rounded-xl px-2.5 py-1.5 text-white text-[11px] placeholder:text-slate-500"
                          />
                          <input
                            type="text"
                            value={newMobilePhones}
                            onChange={(e) => setNewMobilePhones(e.target.value)}
                            placeholder="Telemóvel / SIM"
                            className="bg-[#10233f] border border-blue-800/60 rounded-xl px-2.5 py-1.5 text-white text-[11px] placeholder:text-slate-500"
                          />
                          <input
                            type="number"
                            min={0}
                            value={newCashAoa}
                            onChange={(e) => setNewCashAoa(e.target.value)}
                            placeholder="Valores (Kz)"
                            className="bg-[#10233f] border border-blue-800/60 rounded-xl px-2.5 py-1.5 text-white font-mono text-[11px] placeholder:text-slate-500"
                          />
                        </div>

                        <div className="flex flex-wrap gap-3 text-[11px] text-slate-200">
                          <label className="flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={triageSuicideRisk}
                              onChange={(e) => setTriageSuicideRisk(e.target.checked)}
                              className="rounded accent-rose-500"
                            />
                            <span>Vigilância Anti-Autoagressão (24h)</span>
                          </label>
                          <label className="flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={triageInfectiousRisk}
                              onChange={(e) => setTriageInfectiousRisk(e.target.checked)}
                              className="rounded accent-amber-500"
                            />
                            <span>Protocolo de Isolamento Preventivo (Triagem Sanitária)</span>
                          </label>
                          <label className="flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={triageMobilityRestricted}
                              onChange={(e) => setTriageMobilityRestricted(e.target.checked)}
                              className="rounded accent-sky-500"
                            />
                            <span>Acessibilidade / Piso Térreo Obrigatório</span>
                          </label>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[10px] text-slate-400 mb-1">
                              Regime Alimentar Operacional (Código Padronizado)
                            </label>
                            <select
                              value={triageDietFlag}
                              onChange={(e) => setTriageDietFlag(e.target.value)}
                              aria-label="Regime Alimentar Operacional"
                              className="w-full bg-[#10233f] border border-blue-800/60 rounded-xl px-2.5 py-2 text-white text-[11px] cursor-pointer"
                            >
                              {OPERATIONAL_DIET_OPTIONS.map((opt) => (
                                <option key={opt.code || 'comum'} value={opt.code}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="block text-[10px] text-slate-400 mb-1">
                              Sinalização de Alergia (Código Sem Diagnóstico)
                            </label>
                            <select
                              value={triageAllergyFlag}
                              onChange={(e) => {
                                setTriageAllergyFlag(e.target.value);
                                if (e.target.value !== 'ALERGIA_ALIMENTAR_SINTOMATICA') {
                                  setTriageAllergyFoodDetail('');
                                }
                              }}
                              aria-label="Sinalização de Alergia"
                              className="w-full bg-[#10233f] border border-blue-800/60 rounded-xl px-2.5 py-2 text-white text-[11px] cursor-pointer"
                            >
                              {OPERATIONAL_ALLERGY_OPTIONS.map((opt) => (
                                <option key={opt.code || 'none'} value={opt.code}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        {triageAllergyFlag === 'ALERGIA_ALIMENTAR_SINTOMATICA' && (
                          <div>
                            <input
                              type="text"
                              value={triageAllergyFoodDetail}
                              onChange={(e) => setTriageAllergyFoodDetail(e.target.value)}
                              placeholder="Alimento a evitar na cozinha (ex: Amendoim, Marisco — NÃO inserir doenças)"
                              aria-label="Alimento a evitar"
                              className="w-full bg-[#10233f] border border-amber-700/60 rounded-xl px-3 py-2 text-white text-[11px] placeholder:text-slate-500"
                            />
                          </div>
                        )}

                        {dlpCheck.violated && (
                          <div className="p-2 rounded-xl bg-rose-950/60 border border-rose-600/70 text-[11px] text-rose-200 flex items-start gap-2">
                            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                            <span>
                              Bloqueio de Sigilo Clínico: termo sensível detetado ({dlpCheck.matchedLabels.join(', ')}). Remova informações médicas da ficha operacional e utilize o encaminhamento à Equipa de Saúde abaixo.
                            </span>
                          </div>
                        )}

                        <div>
                          <label className="block text-[10px] text-slate-400 mb-1">
                            Encaminhamento Obrigatório à Equipa de Saúde (Avaliação Inicial 24h) *
                          </label>
                          <select
                            value={recommendedPriority}
                            onChange={(e) =>
                              setTriageReferralPriority(e.target.value as ClinicalReferralPriority)
                            }
                            aria-label="Prioridade de encaminhamento clínico"
                            className="w-full bg-[#10233f] border border-blue-800/60 rounded-xl px-2.5 py-2 text-white text-[11px] cursor-pointer"
                          >
                            {(Object.keys(CLINICAL_REFERRAL_LABELS) as ClinicalReferralPriority[]).map(
                              (key) => (
                                <option key={key} value={key}>
                                  {CLINICAL_REFERRAL_LABELS[key]}
                                </option>
                              )
                            )}
                          </select>
                        </div>

                        <label className="flex items-start gap-2 pt-1 text-[11px] text-amber-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={triageConfidentialityAck}
                            onChange={(e) => setTriageConfidentialityAck(e.target.checked)}
                            className="rounded accent-emerald-500 mt-0.5"
                          />
                          <span>
                            Declaração de Sigilo Clínico: confirmo que nenhum diagnóstico médico, patologia ou medicação foi registado nos campos operacionais da FUR (se não confirmada agora, a receção prossegue com pendência SIGILO_CLINICO; o filtro DLP bloqueia termos clínicos).
                          </span>
                        </label>
                      </div>
                    );
                  })()}

                  {admissionLookupItem && admissionMatchCustody === 'LIBERTADO' && (
                    <div className="space-y-2 bg-[#0b192c] p-3 rounded-xl border border-blue-900/60">
                      <label className="flex items-center gap-2 text-[11px] text-emerald-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={identityValidated}
                          onChange={(e) => setIdentityValidated(e.target.checked)}
                          className="rounded accent-emerald-500"
                        />
                        <span>Identidade confirmada na consulta nacional para restaurar FUR *</span>
                      </label>

                      <label className="flex items-center gap-2 text-[11px] text-amber-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={judicialRecidivismDeclared}
                          onChange={(e) => setJudicialRecidivismDeclared(e.target.checked)}
                          className="rounded accent-amber-500"
                        />
                        <span>Reincidência jurídica declarada em sentença (não automática)</span>
                      </label>

                      {judicialRecidivismDeclared && (
                        <input
                          type="text"
                          value={judicialRecidivismSentenceRef}
                          onChange={(e) => setJudicialRecidivismSentenceRef(e.target.value)}
                          placeholder="Ref. Acórdão / Sentença que declara reincidência"
                          className="w-full bg-[#10233f] border border-amber-700/70 rounded-lg px-2.5 py-1.5 text-white font-mono"
                        />
                      )}
                    </div>
                  )}

                  <div className="pt-1 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveTab('admissions')}
                      className="bg-slate-800 text-slate-300 px-4 py-2 rounded-xl cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={
                        busy ||
                        Boolean(
                          admissionLookupItem &&
                            admissionMatchCustody === 'LIBERTADO' &&
                            !identityValidated
                        )
                      }
                      className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-5 py-2 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {admissionLookupItem ? 'Confirmar Reentrada na Mesma FUR' : 'Registar 1ª Entrada'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {activeTab === 'new_exit' && (() => {
            const isSoltura = Boolean(exitModality && DEFINITIVE_SOLTURA_MODALITIES.includes(exitModality));
            const activeProcesses = exitInmateProcesses.filter(
              (p) => p.isActive && p.legalStatus !== 'EXTINTO'
            );
            const activePreventiveProc = activeProcesses.find(
              (p) => p.legalStatus === 'PREVENTIVO' || p.legalStatus === 'RECORRENTE'
            );
            const slaEval = selectedExitInmate
              ? evaluatePreventiveDetentionSla(
                  selectedExitInmate.admission?.preventiveDetentionDeadline,
                  selectedExitInmate.consolidatedLegalStatus || selectedExitInmate.legal.legalStatus,
                  activePreventiveProc,
                  selectedExitInmate
                )
              : null;
            const lcEligibility =
              exitModality === 'LIBERDADE_CONDICIONAL' && selectedExitInmate
                ? validateConditionalParoleEligibilityForExit(
                    selectedExitInmate,
                    exitInmateProcesses,
                    exitDate,
                    extinguishProcessId
                  )
                : { valid: true };
            const exitPenalSummary =
              exitModality === 'LIBERDADE_CONDICIONAL' && selectedExitInmate
                ? evaluateInmatePenalDeadlinesSummary(
                    selectedExitInmate,
                    exitInmateProcesses,
                    exitDate
                  )
                : null;
            const targetLcProcess =
              exitModality === 'LIBERDADE_CONDICIONAL'
                ? activeProcesses.find((p) => p.processId === extinguishProcessId) ||
                  activeProcesses[0] ||
                  null
                : null;
            const { remainingActive: chainedProcesses } = detectOtherActiveProcesses(
              exitInmateProcesses,
              extinguishProcessId
            );
            const isHealthActor = currentUser.assignments.role === 'HEALTH_SPECIALIST';
            const deathAutopsyRequired = isAutopsyMandatoryForDeath({
              apparentCause: exitDeathCause,
              deathLocationType: exitDeathLocType,
              prolongedHospitalNaturalDeathConfirmed: exitDeathProlongedHospital
            });

            const actionPerm = !exitModality
              ? { allowed: true, reason: '' }
              : exitModality === 'PASSE_EXTRAPENAL'
              ? canRequestExitLicense(
                  currentUser,
                  operationalProvinceId,
                  selectedExitInmate?.establishmentId
                )
              : exitModality === 'EVASAO'
              ? canRegisterEscapeAndAlert(currentUser, operationalProvinceId)
              : exitModality === 'OBITO'
              ? isHealthActor
                ? canAttestDeathMedical(currentUser, operationalProvinceId)
                : canFinalizeDeathCommunications(currentUser, operationalProvinceId)
              : isSoltura
              ? canInstructLegalRelease(currentUser, operationalProvinceId)
              : { allowed: true, reason: '' };
            const exitInmateEstablishment = selectedExitInmate
              ? pnapStore
                  .getEstablishments(selectedExitInmate.provinceId)
                  .find((e) => e.establishmentId === selectedExitInmate.establishmentId) || null
              : null;
            const exitFurEvent = resolveExitFurEvent(selectedExitInmate, exitModality);
            const exitTransitionEval =
              selectedExitInmate && exitFurEvent
                ? evaluateFurTransition(
                    selectedExitInmate.isTerminalClosure
                      ? 'FALECIDO'
                      : resolveCustodyFromInmate(selectedExitInmate),
                    exitFurEvent
                  )
                : null;

            return (
              <form
                onSubmit={handleRegisterExit}
                className="space-y-3 max-w-2xl mx-auto bg-[#10233f] p-4 rounded-2xl border border-amber-700/40"
              >
                <InmateSmartFinder
                  currentUser={currentUser}
                  provinceId={operationalProvinceId}
                  apiActive={apiActive}
                  custodyScope={exitModality === 'OBITO' ? 'ALL' : 'ACTIVE_IN_UNIT'}
                  restrictToOperableJurisdiction={
                    exitModality === 'OBITO'
                      ? currentUser.assignments.role !== 'CENTRAL_ADMIN'
                      : true
                  }
                  selectedItem={exitSelectedItem}
                  onSelect={handleSelectExitInmate}
                  onClear={() => {
                    setExitSelectedItem(null);
                    setExitHydratedInmate(null);
                    setExitInmateProcesses([]);
                  }}
                  placeholder="Procurar recluso para baixa/saída (matrícula, nome, BI, cela, parente)..."
                  emptyHint="Nenhum recluso elegível encontrado."
                />

                {/* Alerta de Prazo de Prisão Preventiva do Recluso Selecionado */}
                {slaEval && slaEval.alertRequired && (
                  <div className="bg-amber-950/40 border border-amber-600/60 rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-bold text-amber-200">{slaEval.label}</span>
                    <span className="text-amber-300 font-mono tabular-nums">
                      Prazo: {selectedExitInmate?.admission?.preventiveDetentionDeadline}
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-2 items-center">
                  <select
                    value={exitModality}
                    onChange={(e) => setExitModality(e.target.value as ExitModality | '')}
                    aria-label="Modalidade de saída"
                    className="w-full bg-[#0b192c] border border-blue-800/80 rounded-xl px-3 py-2 text-white cursor-pointer focus:outline-none focus:border-amber-500"
                    required
                  >
                    <option value="">Modalidade de Saída *</option>
                    {EXIT_MODALITIES.map((mod) => (
                      <option key={mod.id} value={mod.id}>
                        {mod.label}
                      </option>
                    ))}
                  </select>

                  {selectedModalityMeta && (
                    <span className="text-[10px] font-bold px-2.5 py-2 rounded-xl bg-[#0b192c] border border-slate-700 text-amber-300 text-center shrink-0">
                      ➔{' '}
                      {exitModality === 'PASSE_EXTRAPENAL'
                        ? licenseValidation?.requiresDirectorApproval && !isDirectorOrAbove
                          ? 'DESPACHO DIRETOR'
                          : 'GUIA LICENÇA'
                        : isSoltura && !isDirectorOrAbove
                        ? 'INSTRUÇÃO (DIR.)'
                        : isSoltura && chainNextProcess && chainedProcesses.length > 0
                        ? 'CADEIA A CADEIA'
                        : selectedModalityMeta.resultingStatus}
                    </span>
                  )}
                </div>

                {!actionPerm.allowed && (
                  <div className="bg-rose-950/60 border border-rose-700/60 rounded-xl p-3 text-[11px] text-rose-200">
                    {actionPerm.reason}
                  </div>
                )}

                {exitModality === 'LIBERDADE_CONDICIONAL' && selectedExitInmate && exitPenalSummary && (() => {
                  const targetRaw = targetLcProcess as
                    | (JudicialProcess & { vitimaMenor14Anos?: boolean })
                    | null;
                  const judicialGrantState =
                    targetLcProcess?.decisaoJudicialLc?.estado ||
                    targetLcProcess?.liberdadeCondicional?.decisaoJudicialEstado ||
                    'PENDENTE';
                  const hasConsent = Boolean(
                    targetLcProcess?.consentimentoReclusoLc === true ||
                      targetLcProcess?.liberdadeCondicional?.consentimentoRecluso === true
                  );
                  const warnings = exitPenalSummary.primaryLiquidation?.eligibilityWarnings || [];
                  const hasAgeWarning = warnings.some((w) => w.code === 'AGE_VERIFICATION_UNDER_14');
                  return (
                    <div className="bg-[#0b192c] border border-blue-800/70 rounded-xl p-3 space-y-2 text-[11px]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-blue-200">
                          Separação Cálculo vs. Concessão Judicial (Arts. 59.º–63.º CPA)
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`px-2 py-0.5 rounded font-bold text-[10px] border ${
                              exitPenalSummary.primaryLiquidation?.lcRuleApplied === 'VEDADA_ART_63'
                                ? 'bg-rose-950/70 border-rose-600/70 text-rose-200'
                                : exitPenalSummary.canInstructLc
                                ? 'bg-cyan-950/70 border-cyan-600/70 text-cyan-200'
                                : 'bg-slate-800 border-slate-600 text-slate-300'
                            }`}
                          >
                            {exitPenalSummary.primaryLiquidation?.lcRuleApplied === 'VEDADA_ART_63'
                              ? 'Vedada no Cálculo (Art. 63.º)'
                              : exitPenalSummary.canInstructLc
                              ? `Elegível no Cálculo (${exitPenalSummary.primaryLiquidation?.marcoLcAplicavel || 'LC'})`
                              : 'Não Elegível no Cálculo'}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded font-bold text-[10px] border ${
                              judicialGrantState === 'CONCEDIDA'
                                ? 'bg-emerald-950/70 border-emerald-600/70 text-emerald-200'
                                : 'bg-amber-950/70 border-amber-600/70 text-amber-200'
                            }`}
                          >
                            {judicialGrantState === 'CONCEDIDA'
                              ? 'Concessão Judicial: CONCEDIDA'
                              : `Aguardando Concessão Judicial (${judicialGrantState})`}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-3 text-[10px] text-slate-300">
                        <span>
                          Consentimento Recluso (Art. 59.º, n.º 1):{' '}
                          <strong className={hasConsent ? 'text-emerald-300' : 'text-amber-300'}>
                            {hasConsent ? 'REGISTADO' : 'PENDENTE'}
                          </strong>
                        </span>
                        {(targetRaw?.vitimaMenor14Anos !== undefined || hasAgeWarning) && (
                          <span>
                            Vítima &lt; 14 anos (leitura processual):{' '}
                            <strong
                              className={
                                targetRaw?.vitimaMenor14Anos ? 'text-rose-300' : 'text-amber-300'
                              }
                            >
                              {targetRaw?.vitimaMenor14Anos === true
                                ? 'CONFIRMADO NOS AUTOS (Art. 63.º, n.º 1, al. d))'
                                : 'Verificação etária pendente nos autos'}
                            </strong>
                          </span>
                        )}
                        {exitPenalSummary.legacyTextCrime && (
                          <span className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-600 text-slate-200">
                            Texto livre retrocompatível (sem código CPA)
                          </span>
                        )}
                      </div>

                      <div className="text-[10px] text-slate-400">
                        Cálculo técnico (Elegível no Cálculo) nunca autoriza saída por si só: exige decisão judicial CONCEDIDA, consentimento expresso e validação do fluxo de soltura.
                      </div>

                      {warnings.length > 0 && (
                        <div className="space-y-1 pt-1 border-t border-blue-900/50">
                          {warnings.map((w, idx) => (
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
                  );
                })()}

                {exitModality === 'LIBERDADE_CONDICIONAL' && !lcEligibility.valid && (
                  <div className="bg-rose-950/60 border border-rose-700/60 rounded-xl p-3 text-[11px] text-rose-200 font-semibold">
                    {lcEligibility.reason}
                  </div>
                )}

                {selectedModalityMeta && exitModality === 'TRANSFERENCIA' && (
                  <div className="bg-purple-950/40 border border-purple-700/60 rounded-2xl p-4 space-y-2.5 text-xs">
                    <div className="font-bold text-purple-200 flex items-center gap-1.5">
                      <Truck className="w-4 h-4 text-purple-400" />
                      <span>Transferência Regida pelo Decreto Executivo n.º 272/16 (6 Ações)</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setTransferPresetOverride(exitSelectedItem || null);
                        setFeedback(null);
                        setActiveTab('transfers');
                      }}
                      className="w-full sm:w-auto bg-purple-600 hover:bg-purple-500 text-white font-bold px-4 py-2 rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Truck className="w-3.5 h-3.5" />
                      <span>Abrir Fluxo Oficial de Transferência</span>
                    </button>
                  </div>
                )}

                {selectedModalityMeta && exitModality !== 'TRANSFERENCIA' && actionPerm.allowed && (
                  <>
                    {/* Trava 1 ("Cadeia a Cadeia") para Solturas */}
                    {isSoltura && activeProcesses.length > 0 && (
                      <div className="bg-[#0b192c] border border-blue-800/70 rounded-xl p-3 space-y-2">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="text-[11px] font-bold text-blue-200">
                            Processo Alvo da Soltura ({activeProcesses.length} ativo(s) na FUR)
                          </span>
                        </div>
                        <select
                          value={extinguishProcessId}
                          onChange={(e) => setExtinguishProcessId(e.target.value)}
                          className="w-full bg-[#10233f] border border-blue-800/70 rounded-xl px-3 py-1.5 text-white text-xs font-mono"
                        >
                          {activeProcesses.map((p) => (
                            <option key={p.processId} value={p.processId}>
                              {p.processNumber} · {p.legalStatus}
                              {p.processRole === 'A_ORDEM' ? ' [À ORDEM]' : ''} · {p.crimeCategory}
                            </option>
                          ))}
                        </select>
                        {chainedProcesses.length > 0 && (
                          <label className="flex items-start gap-2 bg-blue-950/60 border border-blue-700/60 rounded-xl p-2 text-[11px] text-blue-200 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={chainNextProcess}
                              onChange={(e) => setChainNextProcess(e.target.checked)}
                              className="mt-0.5 accent-blue-500"
                            />
                            <span>
                              <strong>Cadeia a Cadeia:</strong> Recluso mantém {chainedProcesses.length} outro(s) processo(s) ativo(s) (
                              {chainedProcesses
                                .map((p) => `${p.processNumber}${p.processRole === 'A_ORDEM' ? ' [À ORDEM]' : ''}`)
                                .join(', ')}
                              ). Extinção apenas do processo selecionado; liberdade física bloqueada à ordem do processo seguinte.
                            </span>
                          </label>
                        )}
                      </div>
                    )}

                    {exitModality !== 'PASSE_EXTRAPENAL' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={exitDocNumber}
                          onChange={(e) => setExitDocNumber(e.target.value)}
                          placeholder={`${selectedModalityMeta.docPlaceholder} *`}
                          aria-label={selectedModalityMeta.docPlaceholder}
                          className="w-full bg-[#0b192c] border border-blue-800/80 rounded-xl px-3 py-2 text-white placeholder:text-slate-500 font-mono focus:outline-none focus:border-amber-500"
                          required
                        />
                        <input
                          type="text"
                          value={exitAuthority}
                          onChange={(e) => setExitAuthority(e.target.value)}
                          placeholder={`${selectedModalityMeta.authorityPlaceholder} *`}
                          aria-label={selectedModalityMeta.authorityPlaceholder}
                          className="w-full bg-[#0b192c] border border-blue-800/80 rounded-xl px-3 py-2 text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
                          required
                        />
                      </div>
                    )}

                    {/* Campos Específicos das 7 Modalidades de Soltura */}
                    {isSoltura && (
                      <div className="bg-[#0b192c] border border-blue-900/60 rounded-xl p-3 space-y-2">
                        {exitModality === 'INDULTO' && (
                          <input
                            type="text"
                            value={legalDiplomaRef}
                            onChange={(e) => setLegalDiplomaRef(e.target.value)}
                            placeholder="Diploma Legal / Decreto Presidencial / Lei de Amnistia *"
                            className="w-full bg-[#10233f] border border-blue-800/80 rounded-xl px-3 py-1.5 text-white font-mono text-xs"
                          />
                        )}
                        {exitModality === 'EXPULSAO_JUDICIAL' && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={smeHandoverUnit}
                              onChange={(e) => setSmeHandoverUnit(e.target.value)}
                              placeholder="Unidade / Posto do SME (Entrega) *"
                              className="bg-[#10233f] border border-blue-800/80 rounded-xl px-3 py-1.5 text-white text-xs"
                              required
                            />
                            <input
                              type="text"
                              value={smeDeliveryOfficer}
                              onChange={(e) => setSmeDeliveryOfficer(e.target.value)}
                              placeholder="Agente do SME Recetor"
                              className="bg-[#10233f] border border-blue-800/80 rounded-xl px-3 py-1.5 text-white text-xs"
                            />
                          </div>
                        )}
                        {exitModality === 'LIBERDADE_PROVISORIA' && (
                          <label className="flex items-center gap-2 text-[11px] text-slate-200 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={keepProcessActiveOnProvisional}
                              onChange={(e) => setKeepProcessActiveOnProvisional(e.target.checked)}
                              className="accent-blue-500"
                            />
                            <span>Manter processo judicial ativo (responde em liberdade / TIR)</span>
                          </label>
                        )}

                        {/* Trava 2: Autenticação do Mandado de Soltura */}
                        {exitModality !== 'CUMPRIMENTO_PENA' && (
                          <div className="space-y-1.5 pt-1 border-t border-blue-900/50">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-center">
                              <input
                                type="text"
                                value={warrantAttachmentRef}
                                onChange={(e) => setWarrantAttachmentRef(e.target.value)}
                                placeholder="Ref./Ficheiro do Mandado Carimbado *"
                                className="bg-[#10233f] border border-blue-800/80 rounded-xl px-3 py-1.5 text-white font-mono text-xs"
                              />
                              <input
                                type="date"
                                value={orderIssueDate}
                                onChange={(e) => setOrderIssueDate(e.target.value)}
                                aria-label="Data de emissão da ordem"
                                className="bg-[#10233f] border border-blue-800/80 rounded-xl px-3 py-1.5 text-white text-xs"
                              />
                            </div>
                            <div className="flex items-center gap-4 flex-wrap text-[11px]">
                              <label className="flex items-center gap-1.5 text-slate-200 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={warrantSignedAndStamped}
                                  onChange={(e) => setWarrantSignedAndStamped(e.target.checked)}
                                  className="accent-emerald-500"
                                />
                                <span>Mandado assinado e carimbado verificado</span>
                              </label>
                              <label className="flex items-center gap-1.5 text-amber-300 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={excessPreventiveDeclared}
                                  onChange={(e) => setExcessPreventiveDeclared(e.target.checked)}
                                  className="accent-amber-500"
                                />
                                <span>Excesso de Prisão Preventiva declarado</span>
                              </label>
                            </div>
                          </div>
                        )}

                        {/* Checklist de Saída (Portaria, Espólio, Pecúlio, Uniforme) */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 border-t border-blue-900/50 text-[11px]">
                          <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={portariaBiometricVerified}
                              onChange={(e) => setPortariaBiometricVerified(e.target.checked)}
                              className="accent-emerald-500"
                            />
                            <span>Identidade / biometria Portaria</span>
                          </label>
                          <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={propertyReturnSigned}
                              onChange={(e) => setPropertyReturnSigned(e.target.checked)}
                              className="accent-emerald-500"
                            />
                            <span>Termo entrega de Espólio assinado</span>
                          </label>
                          <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={stateUniformReturned}
                              onChange={(e) => setStateUniformReturned(e.target.checked)}
                              className="accent-emerald-500"
                            />
                            <span>Uniforme e enxoval devolvidos</span>
                          </label>
                          <div className="flex items-center gap-2">
                            <label className="flex items-center gap-1.5 text-slate-200 cursor-pointer shrink-0">
                              <input
                                type="checkbox"
                                checked={peculioClosedAndDelivered}
                                onChange={(e) => setPeculioClosedAndDelivered(e.target.checked)}
                                className="accent-emerald-500"
                              />
                              <span>Pecúlio (AOA):</span>
                            </label>
                            <input
                              type="number"
                              min={0}
                              value={peculioBalanceAoa}
                              onChange={(e) => setPeculioBalanceAoa(e.target.value)}
                              className="w-24 bg-[#10233f] border border-blue-800/80 rounded-lg px-2 py-1 text-white font-mono text-xs tabular-nums"
                            />
                          </div>
                        </div>

                        {!isDirectorOrAbove && (
                          <div className="text-[11px] text-amber-300 pt-1">
                            Fluxo Matriz RBAC: Controlo Penal instrui o processo e envia ao Diretor do Estabelecimento para validar e assinar a Guia de Soltura.
                          </div>
                        )}
                      </div>
                    )}

                    {/* Campos NEP de Evasão */}
                    {exitModality === 'EVASAO' && (
                      <div className="bg-[#0b192c] border border-rose-800/60 rounded-xl p-3 space-y-2 text-xs">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <select
                            value={escapeMode}
                            onChange={(e) => setEscapeMode(e.target.value as EscapeModality)}
                            className="bg-[#10233f] border border-blue-800/80 rounded-xl px-3 py-1.5 text-white"
                          >
                            {Object.entries(ESCAPE_MODALITY_LABELS).map(([k, lbl]) => (
                              <option key={k} value={k}>
                                {lbl}
                              </option>
                            ))}
                          </select>
                          <input
                            type="datetime-local"
                            value={escapeOccurredAt}
                            onChange={(e) => setEscapeOccurredAt(e.target.value)}
                            className="bg-[#10233f] border border-blue-800/80 rounded-xl px-3 py-1.5 text-white"
                          />
                          <input
                            type="text"
                            value={escapeExactLocation}
                            onChange={(e) => setEscapeExactLocation(e.target.value)}
                            placeholder="Local exato da evasão *"
                            className="bg-[#10233f] border border-blue-800/80 rounded-xl px-3 py-1.5 text-white"
                            required
                          />
                          <input
                            type="text"
                            value={escapeDutyOfficers}
                            onChange={(e) => setEscapeDutyOfficers(e.target.value)}
                            placeholder="Agentes de serviço / equipa de escolta *"
                            className="bg-[#10233f] border border-blue-800/80 rounded-xl px-3 py-1.5 text-white"
                            required
                          />
                        </div>
                        <input
                          type="text"
                          value={escapeCircumstances}
                          onChange={(e) => setEscapeCircumstances(e.target.value)}
                          placeholder="Circunstâncias e meios utilizados *"
                          className="w-full bg-[#10233f] border border-blue-800/80 rounded-xl px-3 py-1.5 text-white"
                          required
                        />
                        {escapeMode === 'NAO_REGRESSO_LICENCA' && (
                          <label className="flex items-center gap-2 text-[11px] text-amber-200 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={escapeToleranceConfirmed}
                              onChange={(e) => setEscapeToleranceConfirmed(e.target.checked)}
                              className="accent-rose-500"
                            />
                            <span>Confirmar que o prazo de tolerância da licença expirou</span>
                          </label>
                        )}
                      </div>
                    )}

                    {/* Campos NEP de Óbito (Split Saúde vs Controlo Penal) */}
                    {exitModality === 'OBITO' && (
                      <div className="bg-[#0b192c] border border-cyan-800/60 rounded-xl p-3 space-y-2 text-xs">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <select
                            value={exitDeathCause}
                            onChange={(e) => setExitDeathCause(e.target.value as DeathApparentCause)}
                            className="bg-[#10233f] border border-blue-800/80 rounded-xl px-3 py-1.5 text-white"
                          >
                            {Object.entries(DEATH_CAUSE_LABELS).map(([k, lbl]) => (
                              <option key={k} value={k}>
                                {lbl}
                              </option>
                            ))}
                          </select>
                          <input
                            type="datetime-local"
                            value={exitDeathDateTime}
                            onChange={(e) => setExitDeathDateTime(e.target.value)}
                            className="bg-[#10233f] border border-blue-800/80 rounded-xl px-3 py-1.5 text-white"
                          />
                          <select
                            value={exitDeathLocType}
                            onChange={(e) =>
                              setExitDeathLocType(
                                e.target.value as 'ESTABELECIMENTO_PRISIONAL' | 'HOSPITAL_EXTERNO'
                              )
                            }
                            className="bg-[#10233f] border border-blue-800/80 rounded-xl px-3 py-1.5 text-white"
                          >
                            <option value="ESTABELECIMENTO_PRISIONAL">No Estabelecimento Prisional</option>
                            <option value="HOSPITAL_EXTERNO">Em Hospital Externo</option>
                          </select>
                          <input
                            type="text"
                            value={exitDeathLocDetail}
                            onChange={(e) => setExitDeathLocDetail(e.target.value)}
                            placeholder="Local / Unidade hospitalar"
                            className="bg-[#10233f] border border-blue-800/80 rounded-xl px-3 py-1.5 text-white"
                          />
                        </div>

                        {isHealthActor ? (
                          <div className="space-y-2 pt-1 border-t border-cyan-900/50">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <input
                                type="text"
                                value={exitDeathDoctorOrder}
                                onChange={(e) => setExitDeathDoctorOrder(e.target.value)}
                                placeholder="N.º Ordem dos Médicos *"
                                className="bg-[#10233f] border border-blue-800/80 rounded-xl px-3 py-1.5 text-white font-mono"
                                required
                              />
                              <input
                                type="text"
                                value={exitDeathHealthUnit}
                                onChange={(e) => setExitDeathHealthUnit(e.target.value)}
                                placeholder="Unidade Sanitária *"
                                className="bg-[#10233f] border border-blue-800/80 rounded-xl px-3 py-1.5 text-white"
                                required
                              />
                            </div>
                            {exitDeathCause === 'MORTE_NATURAL' &&
                              exitDeathLocType === 'HOSPITAL_EXTERNO' && (
                                <label className="flex items-center gap-2 text-[11px] text-slate-200 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={exitDeathProlongedHospital}
                                    onChange={(e) => setExitDeathProlongedHospital(e.target.checked)}
                                    className="accent-cyan-500"
                                  />
                                  <span>Morte natural em internamento hospitalar prolongado</span>
                                </label>
                              )}
                            {deathAutopsyRequired && (
                              <input
                                type="text"
                                value={exitDeathAutopsyRef}
                                onChange={(e) => setExitDeathAutopsyRef(e.target.value)}
                                placeholder="Guia de Envio para Autópsia Médico-Legal (obrigatória) *"
                                className="w-full bg-[#10233f] border border-amber-700/60 rounded-xl px-3 py-1.5 text-white font-mono"
                                required
                              />
                            )}
                          </div>
                        ) : (
                          <div className="text-[11px] text-amber-300 pt-1">
                            Fluxo Matriz RBAC: Ao abrir este registo, o Posto Médico/Saúde atestará o óbito antes dos ofícios ao Tribunal, PGR, Registo Civil e Família.
                          </div>
                        )}
                      </div>
                    )}

                    {exitModality === 'PASSE_EXTRAPENAL' && (
                      <ExitLicenseFormSection
                        inmate={selectedExitInmate}
                        establishment={exitInmateEstablishment}
                        processes={exitInmateProcesses}
                        currentUser={currentUser}
                        value={licenseData}
                        onChange={setLicenseData}
                        onValidationChange={setLicenseValidation}
                      />
                    )}
                  </>
                )}

                {exitModality !== 'TRANSFERENCIA' && (
                  <>
                    {exitModality !== 'PASSE_EXTRAPENAL' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="date"
                          value={exitDate}
                          onChange={(e) => setExitDate(e.target.value)}
                          aria-label="Data da saída"
                          className="w-full bg-[#0b192c] border border-blue-800/80 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-amber-500"
                          required
                        />

                        <input
                          type="text"
                          value={exitNotes}
                          onChange={(e) => setExitNotes(e.target.value)}
                          placeholder="Observações (opcional)"
                          aria-label="Observações"
                          className="w-full bg-[#0b192c] border border-blue-800/80 rounded-xl px-3 py-2 text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
                        />
                      </div>
                    )}

                    {exitTransitionEval && !exitTransitionEval.allowed && (
                      <div className="bg-rose-950/70 border border-rose-700/70 rounded-xl px-3 py-2 text-[11px] text-rose-200 flex items-center gap-2">
                        <Lock className="w-3.5 h-3.5 shrink-0" />
                        <span>{exitTransitionEval.reason}</span>
                      </div>
                    )}

                    <div className="pt-1 flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveTab('releases')}
                        className="bg-slate-800 text-slate-300 px-4 py-2 rounded-xl cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        disabled={
                          busy ||
                          !exitSelectedItem ||
                          !actionPerm.allowed ||
                          Boolean(exitTransitionEval && !exitTransitionEval.allowed) ||
                          (exitModality === 'LIBERDADE_CONDICIONAL' && !lcEligibility.valid) ||
                          (exitModality === 'PASSE_EXTRAPENAL' && !licenseValidation?.valid)
                        }
                        className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold px-5 py-2 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {exitModality === 'PASSE_EXTRAPENAL'
                          ? licenseValidation?.requiresDirectorApproval && !isDirectorOrAbove
                            ? 'Submeter Pedido ao Diretor'
                            : 'Emitir Guia de Licença de Saída'
                          : isSoltura && !isDirectorOrAbove
                          ? 'Instruir Soltura (Enviar p/ Diretor)'
                          : exitModality === 'OBITO' && !isHealthActor
                          ? 'Abrir Registo (Aguarda Saúde)'
                          : exitModality === 'OBITO' && isHealthActor
                          ? 'Atestar Óbito (Saúde)'
                          : 'Confirmar Registo'}
                      </button>
                    </div>
                  </>
                )}
              </form>
            );
          })()}
        </div>
      </div>

      {printLicenseTarget && (
        <ExitLicenseGuidePrintModal
          inmate={printLicenseTarget.inmate}
          pass={printLicenseTarget.pass}
          establishmentName={
            pnapStore
              .getEstablishments(printLicenseTarget.inmate.provinceId)
              .find((e) => e.establishmentId === printLicenseTarget.inmate.establishmentId)?.name
          }
          onClose={() => setPrintLicenseTarget(null)}
        />
      )}

      {recaptureDocsBundle && (
        <RecaptureDocumentsModal
          bundle={recaptureDocsBundle}
          onClose={() => setRecaptureDocsBundle(null)}
        />
      )}
    </div>
  );
};
