import { getFirebaseIdToken } from '../firebase';
import type {
  AdmissionIntakeProperty,
  AdmissionModality,
  AdmissionPhysicalIntegrityCheck,
  AdmissionPropertyItem,
  AdmissionRecord,
  AdmissionSpecialMedicalCondition,
  AdmissionStateIssuance,
  AdministrativeFieldStatus,
  AgeVerificationStatus,
  AgendaTimeWindow,
  AtendimentoClinico,
  AuditLogEvent,
  DeathApparentCause,
  DeathRecordData,
  DefinitiveBlockCode,
  DetentionInterval,
  DisciplinaryDocumentRef,
  DisciplinaryReclusoHearing,
  DisciplinarySanctionType,
  DisciplinarySeverity,
  EscapeIncidentData,
  EstablishmentProfile,
  EscortRiskLevel,
  ExitChecklistData,
  ExitLicenseRequestData,
  ExitModality,
  ExternalConductionEquipment,
  ExternalConductionRecord,
  ExternalConductionStatus,
  ExternalConductionType,
  ExternalConductionVehicle,
  HealthAlertSummary,
  HealthOperationalCounters,
  HealthRecord,
  HealthWorkspaceInmateSummary,
  IdDocumentType,
  Inmate,
  InmateIncident,
  InmatePrecheckResult,
  InmateVisit,
  InmateVisitor,
  InternalMovementType,
  IsolationHealthTask,
  JudicialCommunicationRecord,
  JudicialCommunicationStatus,
  JudicialCommunicationType,
  JudicialProcess,
  JuvenileJurisdictionalReferralRecord,
  LegalStatus,
  LegalTransitionRecord,
  LegitimatingTitleStatus,
  MatriculaEnsinoFormacao,
  MedidaCoacaoType,
  ModalidadeEnsinoFormacao,
  MovementOperationCategory,
  MovementRecord,
  MovementType,
  NationalInmateIndexItem,
  OperationalEvent,
  OperationalEventAck,
  OperationalEventCategory,
  OperationalEventSourceModule,
  ParecerReabilitacao,
  ParecerReabilitacaoEstado,
  PenalControlWorkspaceKpis,
  PlanoIndividualReabilitacao,
  PnapCatalog,
  PnapUser,
  Prescricao,
  PreventiveSuspensionInterval,
  PriorityClinicalFollowUp,
  PriorityFollowUpCategory,
  PriorityFollowUpLevel,
  PriorityFollowUpStatus,
  PrisonRegime,
  ProcessMilestoneTarget,
  ProcessoDisciplinar,
  ProcessPhaseStatus,
  ProcessRole,
  ProvinceId,
  ProvinceStatistics,
  PsychicStateClassification,
  RecaptureDocumentsBundle,
  RecaptureStructuredPayload,
  RegistoTrabalhoOficina,
  RehabilitationCrimeFamilyBucket,
  RehabilitationWorkspaceKpis,
  ReleaseRecord,
  SanitaryInspectionChecklist,
  SanitaryInspectionRecord,
  ScopeInheritanceMode,
  SentenceLiquidationRecalculation,
  SolicitacaoSaidaMedica,
  TipoAtendimentoClinico,
  TipoEntidadeTrabalho,
  TipoSolicitacaoSaidaMedica,
  TransferCheckInVerification,
  TransferDeterminingAuthority,
  TransferEscortPlan,
  TransferLegalReason,
  TransferModality,
  TransferOriginCheckoutData,
  TransferRecord,
  TransferRouteIncident,
  PenalClassificationStatus,
  PhysicalIntegrityStatus,
  TriagemEntradaSaude,
  VisitRecord,
  VisitorRecord,
  WarrantEndorsementStatus,
  WorkFitnessConclusion,
  WorkFitnessEvaluationRecord,
  WorkFitnessQueueItem
} from '../types/pnap';
import type { SearchCategory, SearchCustodyScope } from '../utils/inmateSearch';

const RAW_API_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined) || '';

export class ApiClientError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function getApiBaseUrl(): string {
  return RAW_API_BASE_URL.trim().replace(/\/+$/, '');
}

export function isApiConfigured(): boolean {
  return getApiBaseUrl().length > 0;
}

type UnauthorizedListener = (message: string) => void;
const unauthorizedListeners = new Set<UnauthorizedListener>();

export function subscribeApiUnauthorized(listener: UnauthorizedListener): () => void {
  unauthorizedListeners.add(listener);
  return () => {
    unauthorizedListeners.delete(listener);
  };
}

function notifyUnauthorized(message: string) {
  unauthorizedListeners.forEach((fn) => {
    try {
      fn(message);
    } catch {
      // ignore listener errors
    }
  });
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    body?: unknown;
    requireAuth?: boolean;
    timeoutMs?: number;
  } = {}
): Promise<T> {
  const baseUrl = getApiBaseUrl();
  if (!baseUrl) {
    throw new ApiClientError(
      503,
      'VITE_API_BASE_URL_NOT_CONFIGURED',
      'Endpoint da API não configurado neste terminal.'
    );
  }

  const headers: Record<string, string> = {};
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  if (options.requireAuth !== false) {
    const token = await getFirebaseIdToken();
    if (!token) {
      const msg = 'Sessão expirada ou autenticação Firebase necessária para operar com a API oficial.';
      notifyUnauthorized(msg);
      throw new ApiClientError(401, 'FIREBASE_AUTH_REQUIRED', msg);
    }
    headers['Authorization'] = `Bearer ${token}`;
  }

  const timeoutMs = options.timeoutMs ?? 15000;
  const controller = new AbortController();
  const timeoutHandle = setTimeout(() => controller.abort(), timeoutMs);

  let response: Response;
  try {
    response = await fetch(`${baseUrl}${path}`, {
      method: options.method || 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ApiClientError(
        408,
        'REQUEST_TIMEOUT',
        'Tempo limite de resposta da API excedido. Verifique a ligação.'
      );
    }
    throw new ApiClientError(
      503,
      'NETWORK_ERROR',
      'Falha de rede ao contactar o servidor PNAP.'
    );
  } finally {
    clearTimeout(timeoutHandle);
  }

  const rawText = await response.text().catch(() => '');
  let parsedPayload: unknown = {};
  if (rawText.trim()) {
    try {
      parsedPayload = JSON.parse(rawText);
    } catch {
      if (response.ok) {
        throw new ApiClientError(
          502,
          'INVALID_SERVER_RESPONSE',
          'O servidor devolveu uma resposta não-JSON inesperada (possível HTML/proxy).'
        );
      }
      parsedPayload = {};
    }
  } else if (response.ok) {
    throw new ApiClientError(
      502,
      'INVALID_SERVER_RESPONSE',
      'O servidor devolveu HTTP 2xx com corpo vazio (confirmação ausente).'
    );
  }

  if (
    response.ok &&
    (typeof parsedPayload !== 'object' ||
      parsedPayload === null ||
      Array.isArray(parsedPayload))
  ) {
    throw new ApiClientError(
      502,
      'INVALID_SERVER_RESPONSE',
      'O servidor devolveu um formato JSON incompatível na resposta 2xx.'
    );
  }

  const payload =
    typeof parsedPayload === 'object' && parsedPayload !== null && !Array.isArray(parsedPayload)
      ? (parsedPayload as Record<string, unknown>)
      : {};
  if (!response.ok) {
    const code = typeof payload.error === 'string' ? payload.error : `HTTP_${response.status}`;
    const message = typeof payload.message === 'string' ? payload.message : code;
    if (response.status === 401) {
      notifyUnauthorized('Sessão oficial expirada ou inválida. Autentique-se novamente.');
    }
    throw new ApiClientError(response.status, code, message, payload.details);
  }

  return payload as T;
}

export async function checkApiHealth() {
  return apiRequest<{
    status: string;
    service: string;
    rdpa: string;
    timestamp: string;
    configured: {
      firebaseAdmin: boolean;
      gemini: boolean;
      corsOriginsCount: number;
    };
  }>('/health', { requireAuth: false });
}

export async function fetchCurrentApiUser(): Promise<PnapUser> {
  const res = await apiRequest<{ user: PnapUser }>('/api/pnap/me');
  return res.user;
}

export async function setupOperationalPinViaApi(payload: {
  pin: string;
  currentPin?: string;
}) {
  return apiRequest<{ success: boolean; user: PnapUser }>('/api/pnap/auth/pin/setup', {
    method: 'POST',
    body: payload
  });
}

export async function verifyOperationalPinViaApi(pin: string) {
  return apiRequest<{ verified: boolean; user: PnapUser }>('/api/pnap/auth/pin/verify', {
    method: 'POST',
    body: { pin }
  });
}

export async function unlockSessionWithPinViaApi(uid: string, pin: string) {
  return apiRequest<{ verified: boolean; customToken?: string; user: PnapUser }>(
    '/api/pnap/auth/pin/unlock-session',
    {
      method: 'POST',
      requireAuth: false,
      body: { uid, pin }
    }
  );
}

export async function fetchApiProvinceStats() {
  return apiRequest<{ scope: string; stats: Record<string, ProvinceStatistics> }>(
    '/api/pnap/provinces/stats'
  );
}

export async function fetchProvinceEstablishmentsViaApi(provinceId: ProvinceId) {
  return apiRequest<{ provinceId: ProvinceId; establishments: EstablishmentProfile[] }>(
    `/api/pnap/provinces/${provinceId}/establishments`
  );
}

export async function fetchProvinceInmatesViaApi(provinceId: ProvinceId) {
  return apiRequest<{ provinceId: ProvinceId; inmates: Inmate[] }>(
    `/api/pnap/provinces/${provinceId}/inmates`
  );
}

export async function fetchNationalIndexViaApi(
  qOrOptions:
    | string
    | {
        q?: string;
        category?: SearchCategory;
        custodyScope?: SearchCustodyScope;
        provinceId?: ProvinceId | '' | 'all';
        limit?: number;
      } = '',
  category: SearchCategory = 'all'
) {
  const opts =
    typeof qOrOptions === 'string'
      ? { q: qOrOptions, category }
      : qOrOptions;
  const params = new URLSearchParams();
  if (opts.q?.trim()) params.set('q', opts.q.trim());
  if (opts.category && opts.category !== 'all') params.set('category', opts.category);
  if (opts.custodyScope && opts.custodyScope !== 'ALL') {
    params.set('custodyScope', opts.custodyScope);
  }
  if (opts.provinceId && opts.provinceId !== 'all') {
    params.set('provinceId', opts.provinceId);
  }
  if (opts.limit) params.set('limit', String(opts.limit));
  const qs = params.toString();
  return apiRequest<{ query: string; total: number; results: NationalInmateIndexItem[] }>(
    `/api/pnap/national-index/search${qs ? `?${qs}` : ''}`
  );
}

export async function precheckInmateViaApi(query: {
  inmateId?: string;
  biNumber?: string;
  idDocumentType?: IdDocumentType;
  idDocumentNumber?: string;
  matricula?: string;
  fullName?: string;
  dateOfBirth?: string;
  fatherName?: string;
  motherName?: string;
}) {
  return apiRequest<InmatePrecheckResult>('/api/pnap/inmates/precheck', {
    method: 'POST',
    body: query
  });
}

export async function fetchInmateByIdViaApi(
  inmateId: string,
  mode: 'default' | 'reentry' = 'default'
) {
  const qs = mode === 'reentry' ? '?mode=reentry' : '';
  return apiRequest<{
    inmate: Inmate;
    mode?: string;
    processes?: JudicialProcess[];
    pendingTransfer?: TransferRecord | null;
  }>(`/api/pnap/inmates/${encodeURIComponent(inmateId)}${qs}`);
}

export interface OfficerBindingPayload {
  uid: string;
  level: 'ESTABLISHMENT' | 'PAVILION' | 'BLOCK' | 'CELL';
  targetIds?: string[];
  scopeInheritanceMode?: ScopeInheritanceMode;
}

export async function saveDraftEstablishmentViaApi(
  establishment: Partial<EstablishmentProfile> & { officerBindings?: OfficerBindingPayload[] }
) {
  return apiRequest<{ success: boolean; message: string; establishment: EstablishmentProfile }>(
    '/api/pnap/establishments/draft',
    { method: 'POST', body: establishment }
  );
}

export async function homologateEstablishmentViaApi(
  provinceId: ProvinceId,
  establishmentId: string,
  decreeNumber: string,
  officerBindings?: OfficerBindingPayload[]
) {
  return apiRequest<{
    success: boolean;
    message: string;
    establishment: EstablishmentProfile;
    provinceStats: ProvinceStatistics;
  }>(`/api/pnap/establishments/${provinceId}/${establishmentId}/homologate`, {
    method: 'POST',
    body: {
      decreeNumber,
      ...(officerBindings && officerBindings.length > 0 ? { officerBindings } : {})
    }
  });
}

// --- ADMISSÃO, SAÍDA, RECAPTURA & TRANSIÇÃO (FASE 2) ---

export async function admitInmateViaApi(
  payload: Partial<Inmate> & {
    operationId?: string;
    isInitialTriage?: boolean;
    reentry?: boolean;
    reentryReason?:
      | 'REINTERNAMENTO_APOS_LIBERTACAO'
      | 'NOVO_CRIME_NOVO_PROCESSO'
      | 'REVOGACAO_LIBERDADE_CONDICIONAL';
    identityValidated?: boolean;
    identityValidationMethod?: string;
    linkedParoleProcessId?: string;
    revocationOrderNumber?: string;
    judicialRecidivismDeclared?: boolean;
    judicialRecidivismSentenceRef?: string;
    intakeProperty?: Partial<AdmissionIntakeProperty>;
    integrityCheck?: Partial<AdmissionPhysicalIntegrityCheck>;
    declaredAgeYears?: number;
    ageVerificationStatus?: AgeVerificationStatus;
    titleValidationStatus?: LegitimatingTitleStatus;
    penalClassificationStatus?: PenalClassificationStatus;
    notes?: string;
  }
) {
  return apiRequest<{
    success: boolean;
    inmate: Inmate;
    admission: AdmissionRecord;
    process: JudicialProcess;
    idempotentReplay?: boolean;
  }>('/api/pnap/inmates/admission', { method: 'POST', body: payload });
}

export async function fetchAdmissionsViaApi() {
  return apiRequest<{ admissions: AdmissionRecord[] }>('/api/pnap/admissions');
}

export async function collectAdmissionBiometricsPropertyViaApi(
  admissionId: string,
  payload: {
    clothingItems: string;
    personalObjects?: string;
    mobilePhones?: string;
    cashAoa?: number;
    propertyItems?: AdmissionPropertyItem[];
    stateIssuance?: AdmissionStateIssuance;
    haircutCompleted?: boolean;
    postHaircutPhotoCaptured?: boolean;
    rightsBookletDelivered?: boolean;
    isIlliterateOrNonPortuguese?: boolean;
    oralTranslationReadConfirmed?: boolean;
    signedByInmate?: boolean;
    biometricsCaptured?: boolean;
    leftProfileCaptured?: boolean;
    rightProfileCaptured?: boolean;
    fingerprintCaptured?: boolean;
    distinguishingMarks?: string;
    leftProfilePhotoUrl?: string;
    rightProfilePhotoUrl?: string;
    postHaircutPhotoUrl?: string;
  }
) {
  return apiRequest<{
    success: boolean;
    admission: AdmissionRecord;
    inmate: Inmate;
  }>(`/api/pnap/admissions/${encodeURIComponent(admissionId)}/biometrics-property`, {
    method: 'POST',
    body: payload
  });
}

export async function assignAdmissionTriageCellViaApi(
  admissionId: string,
  payload: {
    mode: 'ASSIGN_CELL' | 'REQUEST_ISOLATION';
    pavilionId?: string;
    blockId?: string;
    cellId?: string;
    allocationType?: 'DEFINITIVA' | 'PROVISORIA';
    provisionalLocationLabel?: string;
    provisionalReason?: string;
    directorOverrideReason?: string;
    isolationReason?: string;
  }
) {
  return apiRequest<{
    success: boolean;
    admission: AdmissionRecord;
    inmate: Inmate;
  }>(`/api/pnap/admissions/${encodeURIComponent(admissionId)}/triage-cell`, {
    method: 'POST',
    body: payload
  });
}

export async function recordAdmissionMedicalExam72hViaApi(
  admissionId: string,
  payload: {
    bloodType?: string;
    bloodPressure?: string;
    vitalSigns?: string;
    personalFamilyHistory?: string;
    infectiousScreeningResult?: string;
    physicalMentalAnomalies?: string;
    pharmacyMedicationDeposited?: boolean;
    clinicalDiagnosis?: string;
    chronicDiseases?: string[];
    prescribedMedication?: string[];
    mentalHealthNotes?: string;
    clinicalObservations?: string;
    triageOutcome?: HealthRecord['triageOutcome'];
    specialCondition?: AdmissionSpecialMedicalCondition;
    infectiousRisk?: boolean;
    suicideRisk?: boolean;
    mobilityRestricted?: boolean;
    criminologicalNotes?: string;
    riskLevel?: 'BAIXO' | 'MEDIO' | 'ALTO' | 'MAXIMO';
    initialOpinionSummary?: string;
  }
) {
  return apiRequest<{
    success: boolean;
    admission: AdmissionRecord;
    inmate: Inmate;
    healthRecord?: HealthRecord;
  }>(`/api/pnap/admissions/${encodeURIComponent(admissionId)}/medical-exam`, {
    method: 'POST',
    body: payload
  });
}

export async function homologateAdmissionProcessViaApi(
  admissionId: string,
  payload: {
    action: 'PREPARE_PROCESS' | 'ATTACH_OPINION' | 'HOMOLOGATE';
    initialOpinionSummary?: string;
    initialRegime?: 'FECHADO' | 'SEMI_ABERTO' | 'ABERTO';
    notes?: string;
  }
) {
  return apiRequest<{
    success: boolean;
    admission: AdmissionRecord;
    inmate: Inmate;
  }>(`/api/pnap/admissions/${encodeURIComponent(admissionId)}/homologate`, {
    method: 'POST',
    body: payload
  });
}

export async function registerOriginReturnAdmissionViaApi(payload: {
  operationId?: string;
  provinceId: ProvinceId;
  establishmentId: string;
  fullName: string;
  matricula?: string;
  mandateNumber?: string;
  courtName?: string;
  escortingOfficerName: string;
  escortingOfficerRank?: string;
  escortingOfficerOrgan?: string;
  originEntity?: string;
  directorReturnOrderRef: string;
  returnReason: string;
  integrityStatus?: PhysicalIntegrityStatus;
  injuryNotes?: string;
  integrityNotes?: string;
}) {
  return apiRequest<{ success: boolean; admission: AdmissionRecord; idempotentReplay?: boolean }>(
    '/api/pnap/admissions/return-origin',
    { method: 'POST', body: payload }
  );
}

export async function registerJuvenileJurisdictionalReferralViaApi(payload: {
  operationId?: string;
  provinceId: ProvinceId;
  establishmentId: string;
  fullName: string;
  dateOfBirth?: string;
  declaredAgeYears?: number;
  ageVerificationStatus?: AgeVerificationStatus;
  admissionModality?: AdmissionModality;
  legalBasisSummary: string;
  originEntity?: string;
  escortingOfficerName?: string;
  recipientEntityOverride?: string;
}) {
  return apiRequest<{
    success: boolean;
    referral: JuvenileJurisdictionalReferralRecord;
    admission: AdmissionRecord;
    idempotentReplay?: boolean;
  }>('/api/pnap/admissions/juvenile-referral', { method: 'POST', body: payload });
}

export async function resolveAdmissionPendencyViaApi(
  admissionId: string,
  pendencyId: string,
  payload: {
    operationId?: string;
    expectedVersion?: number;
    resolutionNote?: string;
    idDocumentType?: IdDocumentType;
    idDocumentNumber?: string;
    biNumber?: string;
    idDocumentValidity?: string;
    dateOfBirth?: string;
    declaredAgeYears?: number;
    ageVerificationStatus?: AgeVerificationStatus;
    crimeCategory?: string;
    penalCodeArticle?: string;
    titleValidationStatus?: LegitimatingTitleStatus;
    mandateNumber?: string;
    courtName?: string;
    mandateIssueDate?: string;
    disposalAuthority?: string;
    integrityStatus?: PhysicalIntegrityStatus;
    integrityNotes?: string;
    confidentialityAcknowledged?: boolean;
    warrantEndorsementStatus?: WarrantEndorsementStatus;
    fatherName?: string;
    motherName?: string;
    filiationStatus?: Extract<AdministrativeFieldStatus, 'PREENCHIDO' | 'NAO_DECLARADO' | 'DESCONHECIDO'>;
    residenceAddress?: string;
    neighborhood?: string;
    residenceStatus?: Extract<
      AdministrativeFieldStatus,
      'PREENCHIDO' | 'NAO_DECLARADO' | 'DESCONHECIDO' | 'SEM_MORADA_FIXA'
    >;
    emergencyContactName?: string;
    emergencyContactRelationship?: string;
    emergencyContactPhone?: string;
    contactStatus?: Extract<
      AdministrativeFieldStatus,
      'PREENCHIDO' | 'NAO_DECLARADO' | 'DESCONHECIDO' | 'SEM_CONTACTO'
    >;
  }
) {
  return apiRequest<{
    success: boolean;
    admission: AdmissionRecord;
    inmate: Inmate;
    idempotentReplay?: boolean;
  }>(
    `/api/pnap/admissions/${encodeURIComponent(admissionId)}/pendencies/${encodeURIComponent(
      pendencyId
    )}/resolve`,
    { method: 'POST', body: payload }
  );
}

export async function recordAdmissionPsychRehabViaApi(
  admissionId: string,
  payload:
    | {
        mode: 'PSYCHOLOGY';
        psychicState: PsychicStateClassification;
        selfHarmRisk: boolean;
        withdrawalSigns: boolean;
        psychoticEpisodeSigns: boolean;
        observations: string;
        referredToRehabilitation: boolean;
      }
    | {
        mode: 'REHABILITATION';
        familyEnvironment: string;
        effectiveEducation: string;
        leituraEscrita?: 'DOMINA' | 'ELEMENTAR' | 'ANALFABETO';
        profissaoAnterior?: string;
        workAptitude: string;
        aptidoes?: string[];
        contactosFamiliares?: string;
        necessidadesEscolares?: string;
        necessidadesLaborais?: string;
        familiaDelitiva?: RehabilitationCrimeFamilyBucket;
        socioEconomicStatus: string;
        internalConflictsOrCoDefendants?: string;
        observationPavilion30DaysConfirmed: boolean;
        recommendedDefinitiveBlock?: DefinitiveBlockCode;
        isPrimaryOffender?: boolean;
        isPregnant8thMonth?: boolean;
        hasChildUnder3Years?: boolean;
        mandatorySeparationsApplied?: string[];
        operationId?: string;
        expectedVersion?: number;
      }
) {
  return apiRequest<{
    success: boolean;
    idempotentReplay?: boolean;
    admission: AdmissionRecord;
    inmate: Inmate;
  }>(`/api/pnap/admissions/${encodeURIComponent(admissionId)}/psych-rehab`, {
    method: 'POST',
    body: payload
  });
}

export async function manageAdmissionCourtOficioViaApi(
  admissionId: string,
  payload: {
    action: 'SEND_OFICIO' | 'REITERATE_15D' | 'RECORD_RESPONSE';
    oficioNumber?: string;
    courtConfirmationNotes?: string;
    enviadoDiretorProvincial?: boolean;
    diretorProvincialRef?: string;
    enviadoDelegadoMinint?: boolean;
    delegadoMinintRef?: string;
    copiaDiretorGeral?: boolean;
    copiaDiretorGeralRef?: string;
    observacoes?: string;
    operationId?: string;
    expectedVersion?: number;
  }
) {
  return apiRequest<{
    success: boolean;
    idempotentReplay?: boolean;
    admission: AdmissionRecord;
    inmate: Inmate;
  }>(`/api/pnap/admissions/${encodeURIComponent(admissionId)}/court-oficio`, {
    method: 'POST',
    body: payload
  });
}

export async function signObservationConclusionActViaApi(
  admissionId: string,
  payload: {
    summaryNotes: string;
    signedBySpecialists: boolean;
    signedByInmate: boolean;
    sentToProvincialDirectorate: boolean;
    provincialDispatchRef?: string;
    operationId?: string;
    expectedVersion?: number;
  }
) {
  return apiRequest<{
    success: boolean;
    idempotentReplay?: boolean;
    admission: AdmissionRecord;
    inmate: Inmate;
  }>(`/api/pnap/admissions/${encodeURIComponent(admissionId)}/observation-act`, {
    method: 'POST',
    body: payload
  });
}

export async function createAdmissionIndividualPlanViaApi(
  admissionId: string,
  payload: {
    recommendedRegime: 'FECHADO' | 'SEMI_ABERTO' | 'ABERTO';
    workshopOrWork: string;
    schoolingGradeOrCourse: string;
    trainingActivities: string;
    leisureOccupation: string;
    inmateSignedOrFingerprint: boolean;
    operationId?: string;
    expectedVersion?: number;
  }
) {
  return apiRequest<{
    success: boolean;
    idempotentReplay?: boolean;
    admission: AdmissionRecord;
    inmate: Inmate;
  }>(`/api/pnap/admissions/${encodeURIComponent(admissionId)}/individual-plan`, {
    method: 'POST',
    body: payload
  });
}

export async function fetchReleasesViaApi() {
  return apiRequest<{ releases: ReleaseRecord[] }>('/api/pnap/releases');
}

export async function registerInmateExitViaApi(
  inmateId: string,
  exitData: {
    modality: ExitModality;
    documentNumber: string;
    authorityOrDetail: string;
    exitDate: string;
    destinationProvinceId?: ProvinceId;
    destinationEstablishmentId?: string;
    transferModality?: TransferModality;
    destinationAddress?: string;
    returnDueAt?: string;
    keepProcessActiveOnProvisional?: boolean;
    notes?: string;
    approvedByDirector?: boolean | string;
    extinguishProcessId?: string;
    chainNextProcess?: boolean;
    instructOnly?: boolean;
    workflowMode?: 'NEP_SPLIT' | 'DIRECT';
    exitChecklist?: ExitChecklistData;
    escapeData?: Partial<EscapeIncidentData>;
    deathData?: Partial<DeathRecordData>;
    licenseData?: ExitLicenseRequestData;
    expectedVersion?: number;
  }
) {
  return apiRequest<{
    success: boolean;
    message: string;
    record?: ReleaseRecord;
    pendingApproval?: boolean;
    inmate: Inmate;
    transfer?: TransferRecord;
    movement?: MovementRecord;
  }>(`/api/pnap/inmates/${inmateId}/exit`, { method: 'POST', body: exitData });
}

export async function signReleaseGuideViaApi(
  releaseId: string,
  payload: {
    exitChecklist?: ExitChecklistData;
    delegatedByDirectorRef?: string;
    chainNextProcess?: boolean;
    notes?: string;
    expectedVersion?: number;
  }
) {
  return apiRequest<{
    success: boolean;
    message: string;
    record: ReleaseRecord;
    inmate: Inmate;
    movement: MovementRecord;
  }>(`/api/pnap/releases/${encodeURIComponent(releaseId)}/sign-guide`, {
    method: 'POST',
    body: payload
  });
}

export async function homologateEscapeViaApi(
  releaseId: string,
  payload: { pgrPnNoticeRef?: string; notes?: string }
) {
  return apiRequest<{
    success: boolean;
    message: string;
    record: ReleaseRecord;
  }>(`/api/pnap/releases/${encodeURIComponent(releaseId)}/homologate-escape`, {
    method: 'POST',
    body: payload
  });
}

export async function attestDeathMedicalViaApi(
  releaseId: string,
  payload: {
    apparentCause: DeathApparentCause;
    deathDateTime: string;
    deathLocationType: 'ESTABELECIMENTO_PRISIONAL' | 'HOSPITAL_EXTERNO';
    deathLocationDetail: string;
    attestingDoctorName: string;
    attestingDoctorOrderNumber: string;
    healthUnitName: string;
    deathCertificateNumber: string;
    prolongedHospitalNaturalDeathConfirmed?: boolean;
    autopsyDispatchedRef?: string;
  }
) {
  return apiRequest<{
    success: boolean;
    message: string;
    record: ReleaseRecord;
  }>(`/api/pnap/releases/${encodeURIComponent(releaseId)}/death-attestation`, {
    method: 'POST',
    body: payload
  });
}

export async function finalizeDeathCommunicationsViaApi(
  releaseId: string,
  payload: {
    familyNotifiedAt: string;
    familyNotificationChannel: string;
    familyRecipientName: string;
    familyRecipientBi: string;
    familyRecipientSigned: boolean;
    bodyAndPropertyHandoverRef?: string;
    courtPgrNoticeRef?: string;
    civilRegistryNoticeRef?: string;
    provincialNationalNoticeRef?: string;
  }
) {
  return apiRequest<{
    success: boolean;
    message: string;
    record: ReleaseRecord;
    inmate: Inmate;
    movement: MovementRecord;
  }>(`/api/pnap/releases/${encodeURIComponent(releaseId)}/death-communications`, {
    method: 'POST',
    body: payload
  });
}

export async function registerLegalTransitionViaApi(
  inmateId: string,
  transitionData: {
    processId?: string;
    courtName?: string;
    sentenceAcordaoNumber: string;
    sentenceDate?: string;
    transitDate: string;
    totalSentenceYears: number;
    totalSentenceMonths: number;
    totalSentenceDays?: number;
    crimeInadmissivelLc?: boolean;
    crimeGraveTwoThirds?: boolean;
    diasDetracao?: number;
    diasPerdao?: number;
    regime: 'FECHADO' | 'SEMI_ABERTO';
    judgeName?: string;
    notes?: string;
    expectedVersion?: number;
  }
) {
  return apiRequest<{
    success: boolean;
    message: string;
    record: LegalTransitionRecord;
    inmate: Inmate;
  }>(`/api/pnap/inmates/${inmateId}/legal-transition`, {
    method: 'POST',
    body: transitionData
  });
}

export async function recaptureInmateViaApi(
  inmateId: string,
  payload: {
    provinceId: ProvinceId;
    establishmentId: string;
    pavilionId?: string;
    blockId?: string;
    cellId?: string;
    documentNumber: string;
    authorityOrEscort: string;
    identityValidated?: boolean;
    notes?: string;
    recaptureData?: Partial<RecaptureStructuredPayload>;
    newProcess?: {
      processNumber: string;
      courtName: string;
      crimeCategory: string;
      penalCodeArticle?: string;
      legalStatus?: Exclude<LegalStatus, 'EXTINTO'>;
      preventiveWarrantRef?: string;
    };
    expectedVersion?: number;
  }
) {
  return apiRequest<{
    success: boolean;
    inmate: Inmate;
    movement: MovementRecord;
    liquidation: SentenceLiquidationRecalculation;
    documents: RecaptureDocumentsBundle;
  }>(`/api/pnap/inmates/${inmateId}/recapture`, { method: 'POST', body: payload });
}

export async function flagExtrapenalPassOverdueViaApi(
  inmateId: string,
  payload: { notes?: string; expectedVersion?: number } = {}
) {
  return apiRequest<{
    success: boolean;
    inmate: Inmate;
    movement: MovementRecord;
  }>(`/api/pnap/inmates/${encodeURIComponent(inmateId)}/extrapenal-pass/overdue`, {
    method: 'POST',
    body: payload
  });
}

export async function approvePendingExitLicenseViaApi(
  inmateId: string,
  payload: {
    decision: 'APPROVE' | 'REJECT';
    rejectionReason?: string;
    expectedVersion?: number;
  }
) {
  return apiRequest<{
    success: boolean;
    message: string;
    inmate: Inmate;
    record?: ReleaseRecord;
    movement?: MovementRecord;
  }>(`/api/pnap/inmates/${encodeURIComponent(inmateId)}/extrapenal-pass/approve-pending`, {
    method: 'POST',
    body: payload
  });
}

export async function revokeExitLicenseToEscapeViaApi(
  inmateId: string,
  payload: {
    reason: string;
    revocationBanDays?: number;
    expectedVersion?: number;
  }
) {
  return apiRequest<{
    success: boolean;
    message: string;
    inmate: Inmate;
    record: ReleaseRecord;
    movement: MovementRecord;
  }>(`/api/pnap/inmates/${encodeURIComponent(inmateId)}/extrapenal-pass/revoke-to-escape`, {
    method: 'POST',
    body: payload
  });
}

export async function expireExitLicensesSweepViaApi(payload?: {
  provinceId?: ProvinceId;
  establishmentId?: string;
}) {
  return apiRequest<{
    success: boolean;
    message: string;
    checkedCount: number;
    transitionedCount: number;
    transitionedInmateIds: string[];
    errors: Array<{ inmateId: string; message: string }>;
  }>('/api/pnap/cron/expire-exit-licenses', {
    method: 'POST',
    body: payload || {}
  });
}

export async function returnFromExtrapenalPassViaApi(
  inmateId: string,
  payload: {
    outcome: 'NO_PRAZO' | 'ATRASO_JUSTIFICADO' | 'APRESENTACAO_VOLUNTARIA' | 'CAPTURA';
    provinceId: ProvinceId;
    establishmentId: string;
    pavilionId?: string;
    blockId?: string;
    cellId?: string;
    documentNumber: string;
    authorityOrEscort: string;
    identityValidated?: boolean;
    justificationReason?: string;
    justificationProofRef?: string;
    directorApproved?: boolean;
    notes?: string;
    newProcess?: {
      processNumber: string;
      courtName: string;
      crimeCategory: string;
      penalCodeArticle?: string;
      legalStatus?: Exclude<LegalStatus, 'EXTINTO'>;
    };
    expectedVersion?: number;
  }
) {
  return apiRequest<{
    success: boolean;
    inmate: Inmate;
    movement: MovementRecord;
  }>(`/api/pnap/inmates/${encodeURIComponent(inmateId)}/extrapenal-pass/return`, {
    method: 'POST',
    body: payload
  });
}

// --- PROCESSOS JUDICIAIS MÚLTIPLOS ---

export async function fetchInmateProcessesViaApi(inmateId: string) {
  return apiRequest<{ inmateId: string; processes: JudicialProcess[] }>(
    `/api/pnap/inmates/${inmateId}/processes`
  );
}

export async function addJudicialProcessViaApi(
  inmateId: string,
  payload: {
    processNumber: string;
    courtName: string;
    judgeName?: string;
    crimeCategory: string;
    penalCodeArticle?: string;
    legalStatus?: Exclude<LegalStatus, 'EXTINTO'>;
    processRole?: ProcessRole;
    medidaCoacao?: MedidaCoacaoType;
    detentionTitleRef?: string;
    processPhaseStatus?: ProcessPhaseStatus;
    initialDetentionDate?: string;
    especialComplexidade?: boolean;
    maxAbstractPenaltyYears?: number;
    complexityDispatchRef?: string;
    acrescimo4Meses?: boolean;
    acrescimo4MesesDispatchRef?: string;
    suspensaoPreventivaIntervals?: PreventiveSuspensionInterval[];
    crimeInadmissivelLc?: boolean;
    crimeGraveTwoThirds?: boolean;
    jaBeneficiouLcAntes?: boolean;
    reincidente?: boolean;
    hasPendingAppeal?: boolean;
    sentenceAcordaoNumber?: string;
    sentenceDate?: string;
    transitDate?: string;
    guiaExecucaoRef?: string;
    totalSentenceYears?: number;
    totalSentenceMonths?: number;
    totalSentenceDays?: number;
    diasDetracao?: number;
    detractionIntervals?: DetentionInterval[];
    diasPerdao?: number;
    startDate?: string;
    operationId?: string;
    expectedVersion?: number;
  }
) {
  return apiRequest<{
    success: boolean;
    idempotentReplay?: boolean;
    process: JudicialProcess;
    inmate: Inmate;
  }>(`/api/pnap/inmates/${inmateId}/processes`, { method: 'POST', body: payload });
}

export async function extinguishJudicialProcessViaApi(
  inmateId: string,
  processId: string,
  payload: {
    extintionReason: string;
    extintionDate?: string;
    expectedVersion?: number;
  }
) {
  return apiRequest<{
    success: boolean;
    process: JudicialProcess;
    inmate: Inmate;
  }>(`/api/pnap/inmates/${inmateId}/processes/${processId}/extinguish`, {
    method: 'POST',
    body: payload
  });
}

export async function advanceProcessPhaseViaApi(
  inmateId: string,
  processId: string,
  payload: {
    targetMilestone?: ProcessMilestoneTarget;
    legalStatus?: 'DETIDO' | 'PREVENTIVO' | 'RECORRENTE';
    processRole?: ProcessRole;
    medidaCoacao?: MedidaCoacaoType;
    maintenanceDispatchRef?: string;
    excessJudgeDecisionRef?: string;
    excessOficioRef?: string;
    especialComplexidade?: boolean;
    maxAbstractPenaltyYears?: number;
    complexityDispatchRef?: string;
    acrescimo4Meses?: boolean;
    acrescimo4MesesDispatchRef?: string;
    addSuspensionInterval?: PreventiveSuspensionInterval;
    closeSuspensionStartDate?: string;
    closeSuspensionEndDate?: string;
    initialDetentionDate?: string;
    motivoAlteracao?: string;
    documentoSuporteRef?: string;
    operationId?: string;
    expectedVersion?: number;
  }
) {
  return apiRequest<{
    success: boolean;
    idempotentReplay?: boolean;
    inmate: Inmate;
    process: JudicialProcess;
    message: string;
  }>(
    `/api/pnap/inmates/${encodeURIComponent(inmateId)}/processes/${encodeURIComponent(processId)}/advance-phase`,
    { method: 'POST', body: payload }
  );
}

export async function applySentenceAdjustmentViaApi(
  inmateId: string,
  processId: string,
  payload: {
    addPerdaoDays?: number;
    addDetractionDays?: number;
    detractionInterval?: DetentionInterval;
    crimeInadmissivelLc?: boolean;
    crimeGraveTwoThirds?: boolean;
    jaBeneficiouLcAntes?: boolean;
    reincidente?: boolean;
    dispatchRef: string;
    motivoAlteracao?: string;
    operationId?: string;
    expectedVersion?: number;
  }
) {
  return apiRequest<{
    success: boolean;
    idempotentReplay?: boolean;
    inmate: Inmate;
    process: JudicialProcess;
    message: string;
  }>(
    `/api/pnap/inmates/${encodeURIComponent(inmateId)}/processes/${encodeURIComponent(processId)}/adjust-liquidation`,
    { method: 'POST', body: payload }
  );
}

export async function registerCumuloJuridicoViaApi(
  inmateId: string,
  payload: {
    selectedProcessIds: string[];
    newProcessNumber: string;
    courtName: string;
    judgeName?: string;
    acordaoNumber: string;
    penaUnicaAnos: number;
    penaUnicaMeses: number;
    penaUnicaDias?: number;
    crimeInadmissivelLc?: boolean;
    crimeGraveTwoThirds?: boolean;
    startDate?: string;
    expectedVersion?: number;
  }
) {
  return apiRequest<{
    success: boolean;
    inmate: Inmate;
    cumuloProcess: JudicialProcess;
    message: string;
  }>(`/api/pnap/inmates/${encodeURIComponent(inmateId)}/processes/cumulo`, {
    method: 'POST',
    body: payload
  });
}

// --- TRANSFERÊNCIA EM DUAS ETAPAS & MOVIMENTAÇÕES TEMPORÁRIAS ---

export async function fetchTransfersViaApi() {
  return apiRequest<{ transfers: TransferRecord[] }>('/api/pnap/transfers');
}

export async function requestTransferViaApi(payload: {
  inmateId: string;
  destinationProvinceId: ProvinceId;
  destinationEstablishmentId: string;
  transferModality?: TransferModality;
  legalReason?: TransferLegalReason;
  determiningAuthority?: TransferDeterminingAuthority;
  dispatchReferenceNumber?: string;
  dispatchDocumentName?: string;
  dispatchDocumentUrl?: string;
  justification: string;
  bulletinAttached: boolean;
  bulletinSummary?: string;
  escortPlan: TransferEscortPlan;
}) {
  return apiRequest<{
    success: boolean;
    transfer: TransferRecord;
    inmate: Inmate;
  }>('/api/pnap/transfers/request', {
    method: 'POST',
    body: payload
  });
}

export async function approveTransferViaApi(
  transferId: string,
  payload: {
    decision: 'APPROVE' | 'REJECT';
    dispatchOrderNumber?: string;
    rejectedReason?: string;
  }
) {
  return apiRequest<{
    success: boolean;
    transfer: TransferRecord;
    inmate?: Inmate;
  }>(`/api/pnap/transfers/${encodeURIComponent(transferId)}/approve`, {
    method: 'POST',
    body: payload
  });
}

export async function issueMarchingOrderViaApi(
  transferId: string,
  payload: {
    guiaMarchaNumber?: string;
    routeNotes?: string;
    originCheckout?: TransferOriginCheckoutData;
  }
) {
  return apiRequest<{
    success: boolean;
    transfer: TransferRecord;
    inmate?: Inmate;
  }>(`/api/pnap/transfers/${encodeURIComponent(transferId)}/marching-order`, {
    method: 'POST',
    body: payload
  });
}

export async function physicalExitTransferViaApi(
  transferId: string,
  payload: {
    exitDate?: string;
    gateNotes?: string;
    escortLeaderName?: string;
    expectedVersion?: number;
  }
) {
  return apiRequest<{
    success: boolean;
    inmate: Inmate;
    transfer: TransferRecord;
    movement: MovementRecord;
  }>(`/api/pnap/transfers/${encodeURIComponent(transferId)}/physical-exit`, {
    method: 'POST',
    body: payload
  });
}

export async function registerTransferIncidentViaApi(
  transferId: string,
  payload: {
    type: TransferRouteIncident['type'];
    severity: TransferRouteIncident['severity'];
    location?: string;
    description: string;
    actionsTaken: string;
  }
) {
  return apiRequest<{
    success: boolean;
    transfer: TransferRecord;
    incident: TransferRouteIncident;
    inmate?: Inmate;
  }>(`/api/pnap/transfers/${encodeURIComponent(transferId)}/incident`, {
    method: 'POST',
    body: payload
  });
}

export async function dispatchTransferViaApi(payload: {
  inmateId: string;
  destinationProvinceId: ProvinceId;
  destinationEstablishmentId: string;
  transferModality?: TransferModality;
  documentNumber: string;
  securityEscort: string;
  justification: string;
  expectedVersion?: number;
}) {
  return apiRequest<{
    success: boolean;
    inmate: Inmate;
    transfer: TransferRecord;
    movement: MovementRecord;
  }>(`/api/pnap/inmates/${encodeURIComponent(payload.inmateId)}/transfer/dispatch`, {
    method: 'POST',
    body: payload
  });
}

export async function receiveTransferViaApi(
  transferId: string,
  payload: {
    targetPavilionId?: string;
    targetBlockId?: string;
    targetCellId?: string;
    checkInVerification?: TransferCheckInVerification;
    notes?: string;
    expectedVersion?: number;
  }
) {
  return apiRequest<{
    success: boolean;
    inmate: Inmate;
    transfer: TransferRecord;
    movement: MovementRecord;
  }>(`/api/pnap/transfers/${encodeURIComponent(transferId)}/receive`, {
    method: 'POST',
    body: payload
  });
}

export async function fetchMovementsViaApi(params?: {
  inmateId?: string;
  provinceId?: ProvinceId;
  category?: MovementOperationCategory;
  limit?: number;
}) {
  const qs = new URLSearchParams();
  if (params?.inmateId) qs.set('inmateId', params.inmateId);
  if (params?.provinceId) qs.set('provinceId', params.provinceId);
  if (params?.category) qs.set('category', params.category);
  if (params?.limit) qs.set('limit', String(params.limit));
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiRequest<{ movements: MovementRecord[] }>(`/api/pnap/movements${suffix}`);
}

export async function fetchInmateMovementsViaApi(inmateId: string) {
  return apiRequest<{ inmateId: string; movements: MovementRecord[] }>(
    `/api/pnap/inmates/${inmateId}/movements`
  );
}

export async function registerMovementViaApi(
  inmateId: string,
  payload: {
    type: Extract<
      MovementType,
      | 'SAIDA_DILIGENCIA'
      | 'RETORNO_DILIGENCIA'
      | 'HOSPITALIZACAO_EXTERNA'
      | 'RETORNO_HOSPITAL'
      | 'SAIDA_ATIVIDADE_PRODUTIVA'
      | 'RETORNO_ATIVIDADE_PRODUTIVA'
    >;
    documentNumber: string;
    authorityOrEscort: string;
    destinationLabel?: string;
    notes?: string;
    expectedVersion?: number;
  }
) {
  return apiRequest<{
    success: boolean;
    inmate: Inmate;
    movement: MovementRecord;
  }>(`/api/pnap/inmates/${inmateId}/movements`, { method: 'POST', body: payload });
}

export async function relocateInmateCellViaApi(
  inmateId: string,
  payload: {
    targetPavilionId?: string;
    targetBlockId?: string;
    targetCellId?: string;
    allocationType?: 'DEFINITIVA' | 'PROVISORIA';
    provisionalLocationLabel?: string;
    provisionalReason?: string;
    documentNumber: string;
    authorityOrEscort: string;
    reason?: string;
    notes?: string;
    expectedVersion?: number;
  }
) {
  return apiRequest<{
    success: boolean;
    inmate: Inmate;
    movement: MovementRecord;
    capacityWarning?: string;
  }>(`/api/pnap/inmates/${encodeURIComponent(inmateId)}/relocate-cell`, {
    method: 'POST',
    body: payload
  });
}

export async function executeInternalMovementViaApi(
  inmateId: string,
  payload: {
    movInternaTipo: InternalMovementType;
    targetPavilionId?: string;
    targetBlockId?: string;
    targetCellId?: string;
    targetRegime?: PrisonRegime;
    rehabOpinion?: 'FAVORAVEL' | 'NEUTRO' | 'DESFAVORAVEL';
    dispatchRef?: string;
    directorYoungAdultOverride?: boolean;
    directorOverrideReason?: string;
    isolationAction?: 'ENTRADA' | 'SAIDA';
    isolationCaseRef?: string;
    isolationMaxDays?: number;
    isolationEndReason?: string;
    allocationType?: 'DEFINITIVA' | 'PROVISORIA';
    provisionalLocationLabel?: string;
    provisionalReason?: string;
    documentNumber: string;
    authorityOrEscort: string;
    reason?: string;
    notes?: string;
    expectedVersion?: number;
  }
) {
  return apiRequest<{
    success: boolean;
    inmate: Inmate;
    movement: MovementRecord;
    capacityWarning?: string;
  }>(`/api/pnap/inmates/${encodeURIComponent(inmateId)}/internal-movement`, {
    method: 'POST',
    body: payload
  });
}

// --- MÓDULO CONDUÇÕES EXTERNAS & ESCOLTAS (LEI N.º 8/08 & DEC. EXEC. 272/16) ---

export async function fetchExternalConductionsViaApi(params?: {
  provinceId?: ProvinceId;
  establishmentId?: string;
  date?: string;
  status?: ExternalConductionStatus;
}) {
  const qs = new URLSearchParams();
  if (params?.provinceId) qs.set('provinceId', params.provinceId);
  if (params?.establishmentId) qs.set('establishmentId', params.establishmentId);
  if (params?.date) qs.set('date', params.date);
  if (params?.status) qs.set('status', params.status);
  const query = qs.toString();
  return apiRequest<{ conductions: ExternalConductionRecord[] }>(
    `/api/pnap/conducoes-externas${query ? `?${query}` : ''}`
  );
}

export async function createExternalConductionViaApi(payload: {
  furIds: string[];
  tipo: ExternalConductionType;
  urgencia: boolean;
  medicalPostAttestedBy?: string;
  destinoEntidade: string;
  documentoRequisitorioRef?: string;
  documentoRequisitorioFileUrl?: string;
  dataHoraSaidaPrevista: string;
  dataHoraRetornoPrevista: string;
  nivelRiscoEscolta: EscortRiskLevel;
  despAcionada?: boolean;
  chefeEscoltaId: string;
  chefeEscoltaName?: string;
  agentesEscoltaIds: string[];
  agentesEscoltaNames?: string[];
  viaturas: ExternalConductionVehicle[];
  armamentoEquipamento?: Partial<ExternalConductionEquipment>;
  separacaoViaturaConfirmada?: boolean;
}) {
  return apiRequest<{
    success: boolean;
    conduction: ExternalConductionRecord;
    alerts: string[];
  }>('/api/pnap/conducoes-externas', {
    method: 'POST',
    body: payload
  });
}

export async function authorizeExternalConductionViaApi(
  conducaoId: string,
  notes?: string
) {
  return apiRequest<{
    success: boolean;
    conduction: ExternalConductionRecord;
  }>(`/api/pnap/conducoes-externas/${encodeURIComponent(conducaoId)}/authorize`, {
    method: 'POST',
    body: { notes }
  });
}

export async function departExternalConductionViaApi(conducaoId: string) {
  return apiRequest<{
    success: boolean;
    conduction: ExternalConductionRecord;
    inmates: Inmate[];
    movements: MovementRecord[];
  }>(`/api/pnap/conducoes-externas/${encodeURIComponent(conducaoId)}/depart`, {
    method: 'POST',
    body: {}
  });
}

export async function hospitalizeExternalConductionViaApi(
  conducaoId: string,
  payload: {
    hospitalUnitName?: string;
    hospitalAdmissionRef?: string;
    agentesGuardaHospitalIds: string[];
    agentesGuardaHospitalNames?: string[];
    turnoLabel?: string;
    notes?: string;
  }
) {
  return apiRequest<{
    success: boolean;
    conduction: ExternalConductionRecord;
    inmates: Inmate[];
    movements: MovementRecord[];
  }>(`/api/pnap/conducoes-externas/${encodeURIComponent(conducaoId)}/hospitalize`, {
    method: 'POST',
    body: payload
  });
}

export async function registerHospitalGuardShiftViaApi(
  conducaoId: string,
  payload: {
    turnoLabel: string;
    agentesGuardaHospitalIds: string[];
    agentesGuardaHospitalNames?: string[];
    notes?: string;
  }
) {
  return apiRequest<{
    success: boolean;
    conduction: ExternalConductionRecord;
  }>(`/api/pnap/conducoes-externas/${encodeURIComponent(conducaoId)}/hospital-shift`, {
    method: 'POST',
    body: payload
  });
}

export async function concludeExternalConductionViaApi(
  conducaoId: string,
  payload: {
    resultadoDiligencia: string;
    personalSearchOnReturnConfirmed: boolean;
    judicialSituationChanged?: boolean;
    returnNotes?: string;
  }
) {
  return apiRequest<{
    success: boolean;
    conduction: ExternalConductionRecord;
    inmates: Inmate[];
    movements: MovementRecord[];
  }>(`/api/pnap/conducoes-externas/${encodeURIComponent(conducaoId)}/return`, {
    method: 'POST',
    body: payload
  });
}

export async function registerExternalConductionEscapeViaApi(
  conducaoId: string,
  payload: {
    escapedFurIds?: string[];
    occurredAt?: string;
    exactLocation: string;
    circumstancesAndMeans: string;
  }
) {
  return apiRequest<{
    success: boolean;
    conduction: ExternalConductionRecord;
    inmates: Inmate[];
    releases: ReleaseRecord[];
    movements: MovementRecord[];
  }>(`/api/pnap/conducoes-externas/${encodeURIComponent(conducaoId)}/escape`, {
    method: 'POST',
    body: payload
  });
}

export async function cancelExternalConductionViaApi(
  conducaoId: string,
  reason: string
) {
  return apiRequest<{
    success: boolean;
    conduction: ExternalConductionRecord;
  }>(`/api/pnap/conducoes-externas/${encodeURIComponent(conducaoId)}/cancel`, {
    method: 'POST',
    body: { reason }
  });
}

// --- AGENDA OPERACIONAL UNIFICADA (READ-ONLY AGREGADA) ---

export async function fetchOperationalAgendaEventsViaApi(params?: {
  provinceId?: ProvinceId;
  window?: AgendaTimeWindow;
  category?: OperationalEventCategory | 'ALL';
}) {
  const qs = new URLSearchParams();
  if (params?.provinceId) qs.set('provinceId', params.provinceId);
  if (params?.window) qs.set('window', params.window);
  if (params?.category && params.category !== 'ALL') qs.set('category', params.category);
  const query = qs.toString();
  return apiRequest<{ events: OperationalEvent[] }>(
    `/api/pnap/agenda/events${query ? `?${query}` : ''}`
  );
}

export async function acknowledgeOperationalEventViaApi(payload: {
  eventId: string;
  sourceModule: OperationalEventSourceModule;
  sourceRecordId: string;
  furId?: string;
  provinceId?: ProvinceId;
  establishmentId?: string;
  actionNote: string;
}) {
  return apiRequest<{
    success: boolean;
    eventId: string;
    ackBy: OperationalEventAck;
  }>('/api/pnap/agenda/ack', {
    method: 'POST',
    body: payload
  });
}

// --- MÓDULOS SETORIAIS (FASE 3: SAÚDE, REABILITAÇÃO, INCIDENTES, VISITAS, CATÁLOGOS) ---

export async function fetchHealthRecordsViaApi(inmateId: string) {
  return apiRequest<{
    inmateId: string;
    records: HealthRecord[];
    healthAlerts?: HealthAlertSummary;
    workFitnessRecords?: WorkFitnessEvaluationRecord[];
    priorityFollowUps?: PriorityClinicalFollowUp[];
  }>(`/api/pnap/inmates/${inmateId}/health-records`);
}

export async function recordClinicalEvaluationViaApi(
  inmateId: string,
  payload: {
    bloodType?: string;
    clinicalDiagnosis: string;
    chronicDiseases?: string[];
    prescribedMedication?: string[];
    mentalHealthNotes?: string;
    clinicalObservations?: string;
    triageOutcome: HealthRecord['triageOutcome'];
    infectiousRisk?: boolean;
    suicideRisk?: boolean;
    mobilityRestricted?: boolean;
    allergyFlags?: string[];
    dietFlags?: string[];
    expectedVersion?: number;
  }
) {
  return apiRequest<{
    success: boolean;
    record: HealthRecord;
    healthAlerts: HealthAlertSummary;
    version: number;
  }>(`/api/pnap/inmates/${inmateId}/health-records`, { method: 'POST', body: payload });
}

export async function updateRehabilitationViaApi(
  inmateId: string,
  payload: {
    educationLevel?: string;
    coursesEnrolled?: string[];
    jobAssignment?: string;
    meritPoints?: number;
    conductClassification?: Inmate['rehabilitation']['conductClassification'];
    riskLevel?: Inmate['rehabilitation']['riskLevel'];
    cellCompatibilityFlags?: string[];
    rehabOpinion?: Inmate['rehabilitation']['rehabOpinion'];
    rehabOpinionNotes?: string;
    coarguidosIds?: string[];
    inimigosDeclaradosIds?: string[];
    youngAdultAdultCellOverride?: boolean;
    youngAdultOverrideReason?: string;
    reintegrationPlanStatus?: Inmate['postInstitutional']['reintegrationPlanStatus'];
    familyShelterConfirmed?: boolean;
    assignedSocialWorker?: string;
    vocationalRecommendation?: string;
    targetPavilionId?: string;
    targetBlockId?: string;
    targetCellId?: string;
    securityOverride?: boolean;
    expectedVersion?: number;
  }
) {
  return apiRequest<{ success: boolean; inmate: Inmate }>(
    `/api/pnap/inmates/${inmateId}/rehabilitation`,
    { method: 'POST', body: payload }
  );
}

export async function registerIncidentViaApi(
  inmateId: string,
  payload: {
    type: InmateIncident['type'];
    severity: InmateIncident['severity'];
    description: string;
    actionsTaken: string;
    date?: string;
    sanctionMeasure?: string;
    visitsBlockedUntil?: string;
    meritPenaltyPoints?: number;
    source?: 'INTERNO' | 'VISITA';
    visitorId?: string;
    visitorName?: string;
    visitorBi?: string;
    suspendVisitorId?: string;
    expectedVersion?: number;
  }
) {
  return apiRequest<{
    success: boolean;
    incident: InmateIncident;
    inmate: Inmate;
  }>(`/api/pnap/inmates/${inmateId}/incidents`, { method: 'POST', body: payload });
}

export async function fetchDisciplinaryCasesViaApi(params?: {
  provinceId?: ProvinceId;
  furId?: string;
}) {
  const qs = new URLSearchParams();
  if (params?.provinceId) qs.set('provinceId', params.provinceId);
  if (params?.furId) qs.set('furId', params.furId);
  const query = qs.toString();
  return apiRequest<{ cases: ProcessoDisciplinar[] }>(
    `/api/pnap/disciplinary${query ? `?${query}` : ''}`
  );
}

export async function createDisciplinaryCaseViaApi(payload: {
  furId: string;
  ocorrenciaId?: string;
  gravidade: DisciplinarySeverity;
  descricaoFatos: string;
  dataFatos?: string;
  localFatos: string;
  testemunhas?: Array<{ nome: string; vinculo?: 'AGENTE' | 'RECLUSO' | 'TERCEIRO'; declaracao: string }>;
  meiosApreendidos?: string[];
  dispensaProcessoFormalAdmoestacao?: boolean;
  despachoAdmoestacaoSumaria?: string;
  expectedVersion?: number;
}) {
  return apiRequest<{ success: boolean; processo: ProcessoDisciplinar; inmate: Inmate }>(
    '/api/pnap/disciplinary',
    { method: 'POST', body: payload }
  );
}

export async function instructDisciplinaryCaseViaApi(
  caseId: string,
  payload: {
    advanceTo?: 'INSTRUCAO_DEFESA' | 'AGUARDANDO_DECISAO';
    addWitness?: { nome: string; vinculo?: 'AGENTE' | 'RECLUSO' | 'TERCEIRO'; declaracao: string };
    addMeioApreendido?: string;
    addDocument?: { titulo: string; tipo: DisciplinaryDocumentRef['tipo']; ref: string };
    audicaoRecluso?: {
      modalidade: DisciplinaryReclusoHearing['modalidade'];
      declaracaoTexto: string;
      assinadoRecluso: boolean;
      testemunhaRecusa?: string;
      docRef?: string;
    };
    motivo?: string;
  }
) {
  return apiRequest<{ success: boolean; processo: ProcessoDisciplinar }>(
    `/api/pnap/disciplinary/${encodeURIComponent(caseId)}/instruct`,
    { method: 'PATCH', body: payload }
  );
}

export async function decideDisciplinaryCaseViaApi(
  caseId: string,
  payload: {
    resultado: 'ARQUIVADO' | 'SANCIONADO';
    despachoDiretor: string;
    fundamentacao: string;
    sancaoTipo?: DisciplinarySanctionType;
    sancaoDuracaoDias?: number;
    comunicadaAoRecluso: boolean;
    comunicacaoDocRef?: string;
    recusaAssinaturaComunicacao?: boolean;
    medidaCautelar?: boolean;
    medidaCautelarJustificacao?: string;
  }
) {
  return apiRequest<{ success: boolean; processo: ProcessoDisciplinar; inmate: Inmate }>(
    `/api/pnap/disciplinary/${encodeURIComponent(caseId)}/decide`,
    { method: 'POST', body: payload }
  );
}

export async function appealDisciplinaryCaseViaApi(
  caseId: string,
  payload: {
    action: 'INTERPOR' | 'DECIDIR';
    fundamentacao?: string;
    docRef?: string;
    decisaoRecurso?: 'IMPROCEDENTE' | 'PROVIDO_REVOGADO' | 'PROVIDO_ATENUADO';
    novaSancaoTipo?: DisciplinarySanctionType;
    novaDuracaoDias?: number;
  }
) {
  return apiRequest<{ success: boolean; processo: ProcessoDisciplinar; inmate: Inmate }>(
    `/api/pnap/disciplinary/${encodeURIComponent(caseId)}/appeal`,
    { method: 'POST', body: payload }
  );
}

export async function startDisciplinaryExecutionViaApi(
  caseId: string,
  payload?: {
    targetPavilionId?: string;
    targetBlockId?: string;
    targetCellId?: string;
  }
) {
  return apiRequest<{
    success: boolean;
    processo: ProcessoDisciplinar;
    inmate: Inmate;
    isolationHealthTasksCount: number;
  }>(`/api/pnap/disciplinary/${encodeURIComponent(caseId)}/start-execution`, {
    method: 'POST',
    body: payload || {}
  });
}

export async function completeDisciplinaryExecutionViaApi(
  caseId: string,
  payload: {
    motivoSaida: string;
    returnPavilionId?: string;
    returnBlockId?: string;
    returnCellId?: string;
  }
) {
  return apiRequest<{ success: boolean; processo: ProcessoDisciplinar; inmate: Inmate }>(
    `/api/pnap/disciplinary/${encodeURIComponent(caseId)}/complete-execution`,
    { method: 'POST', body: payload }
  );
}

export async function fetchIsolationHealthTasksViaApi(params?: {
  furId?: string;
  processoId?: string;
}) {
  const qs = new URLSearchParams();
  if (params?.furId) qs.set('furId', params.furId);
  if (params?.processoId) qs.set('processoId', params.processoId);
  const query = qs.toString();
  return apiRequest<{ tasks: IsolationHealthTask[] }>(
    `/api/pnap/disciplinary/health-tasks${query ? `?${query}` : ''}`
  );
}

export async function recordIsolationHealthTaskViaApi(
  taskId: string,
  payload: {
    tipoAssistencia: 'AVALIACAO_MEDICA' | 'MEDICACAO' | 'AMBOS';
    medicacaoAdministrada?: string;
    observacaoClinica?: string;
  }
) {
  return apiRequest<{ success: boolean; task: IsolationHealthTask }>(
    `/api/pnap/disciplinary/health-tasks/${encodeURIComponent(taskId)}/complete`,
    { method: 'POST', body: payload }
  );
}

export async function registerInmateVisitorViaApi(
  inmateId: string,
  payload: {
    fullName: string;
    biNumber: string;
    phone?: string;
    relationship?: string;
    expectedVersion?: number;
  }
) {
  return apiRequest<{
    success: boolean;
    visitor: VisitorRecord;
    embeddedVisitor: InmateVisitor;
    inmate: Inmate;
    deduplicated: boolean;
  }>(`/api/pnap/inmates/${encodeURIComponent(inmateId)}/visitors`, {
    method: 'POST',
    body: payload
  });
}

export async function updateInmateVisitorStatusViaApi(
  inmateId: string,
  visitorId: string,
  payload: {
    status: 'AUTORIZADO' | 'SUSPENSO';
    reason?: string;
  }
) {
  return apiRequest<{
    success: boolean;
    visitor: VisitorRecord;
    inmate: Inmate;
  }>(
    `/api/pnap/inmates/${encodeURIComponent(inmateId)}/visitors/${encodeURIComponent(visitorId)}/status`,
    { method: 'PATCH', body: payload }
  );
}

export async function registerInmateVisitViaApi(
  inmateId: string,
  payload: {
    visitorId: string;
    date?: string;
    timeSlot?: string;
    inspectionPassed: boolean;
    notes?: string;
    expectedVersion?: number;
  }
) {
  return apiRequest<{
    success: boolean;
    visit: VisitRecord;
    embeddedVisit: InmateVisit;
    inmate: Inmate;
  }>(`/api/pnap/inmates/${encodeURIComponent(inmateId)}/visits`, {
    method: 'POST',
    body: payload
  });
}

export async function registerInmateVisitExitViaApi(
  inmateId: string,
  visitId: string,
  payload?: { operationId?: string; notes?: string }
) {
  return apiRequest<{
    success: boolean;
    idempotentReplay?: boolean;
    visit: VisitRecord;
    embeddedVisit: InmateVisit;
    inmate: Inmate;
  }>(
    `/api/pnap/inmates/${encodeURIComponent(inmateId)}/visits/${encodeURIComponent(visitId)}/exit`,
    {
      method: 'POST',
      body: payload || {}
    }
  );
}

export async function fetchVisitorsViaApi(inmateId?: string) {
  const qs = inmateId ? `?inmateId=${encodeURIComponent(inmateId)}` : '';
  return apiRequest<{ visitors: VisitorRecord[] }>(`/api/pnap/visitors${qs}`);
}

export async function registerVisitorViaApi(payload: {
  inmateId: string;
  fullName: string;
  biNumber: string;
  phone?: string;
  relationship: string;
  expectedVersion?: number;
}) {
  return apiRequest<{
    success: boolean;
    visitor: VisitorRecord;
    inmate?: Inmate;
    deduplicated?: boolean;
  }>('/api/pnap/visitors', { method: 'POST', body: payload });
}

export async function updateVisitorStatusViaApi(
  visitorId: string,
  status: 'AUTORIZADO' | 'SUSPENSO',
  reason?: string,
  inmateId?: string
) {
  return apiRequest<{ success: boolean; visitor: VisitorRecord; inmate?: Inmate }>(
    `/api/pnap/visitors/${encodeURIComponent(visitorId)}/status`,
    { method: 'PATCH', body: { status, reason, ...(inmateId ? { inmateId } : {}) } }
  );
}

export async function fetchVisitsViaApi(inmateId?: string) {
  const qs = inmateId ? `?inmateId=${encodeURIComponent(inmateId)}` : '';
  return apiRequest<{ visits: VisitRecord[] }>(`/api/pnap/visits${qs}`);
}

export async function registerVisitCheckInViaApi(payload: {
  visitorId: string;
  inmateId?: string;
  date?: string;
  timeSlot?: string;
  inspectionPassed: boolean;
  notes?: string;
  expectedVersion?: number;
}) {
  return apiRequest<{ success: boolean; visit: VisitRecord; inmate?: Inmate }>(
    '/api/pnap/visits',
    { method: 'POST', body: payload }
  );
}

export async function fetchCatalogsViaApi() {
  return apiRequest<{ catalogs: PnapCatalog[] }>('/api/pnap/catalogs');
}

export async function upsertCatalogViaApi(
  catalogId: string,
  payload: { category: PnapCatalog['category']; items: PnapCatalog['items'] }
) {
  return apiRequest<{ success: boolean; catalog: PnapCatalog }>(
    `/api/pnap/catalogs/${catalogId}`,
    { method: 'PUT', body: payload }
  );
}

export async function fetchAuditLogsViaApi() {
  return apiRequest<{ scope: string; logs: AuditLogEvent[] }>('/api/pnap/audit-logs');
}

// --- PAINEL ADMINISTRATIVO (FASE 2: PORTA DE ENTRADA, VISÃO REAL, UTILIZADORES & SESSÕES) ---

export type AdminVerificationMethod = 'REAUTH_GOOGLE' | 'WEBAUTHN_PASSKEY' | 'FIREBASE_MFA';

export interface AdminChallengeResponse {
  challengeId: string;
  challenge: string;
  expiresAt: string;
  uid: string;
  email: string;
  isMasterAllowlisted: boolean;
  hasAdminDoc: boolean;
  hasMfaClaim: boolean;
  recentAuthValid: boolean;
}

export interface AdminVerifyAccessResponse {
  verified: boolean;
  verifiedAt: string;
  expiresAt: string;
  verificationMethod: AdminVerificationMethod;
  admin: {
    uid: string;
    email: string;
    role: string;
    isMasterAllowlisted: boolean;
    hasAdminDoc: boolean;
  };
}

export interface AdminOverviewResponse {
  generatedAt: string;
  metrics: {
    provincesConfigured: number;
    totalProvinces: number;
    establishmentsCount: number;
    homologatedCount: number;
    draftCount: number;
    activeInmates: number;
    totalCapacity: number;
    occupancyRate: number | null;
    usersCount: number;
    activeUsersCount: number;
    adminsCount: number;
  };
  statsByProvince: Record<string, ProvinceStatistics>;
  establishments: EstablishmentProfile[];
  users: PnapUser[];
  admins: Array<{ uid?: string; email?: string; role?: string; createdAt?: unknown }>;
  recentAuditLogs: AuditLogEvent[];
  systemInfo: {
    dpaVersion: string;
    firebaseAdminConfigured: boolean;
    databaseId: string;
    geminiConfigured: boolean;
    masterAllowlistCount: number;
  };
}

export async function requestAdminChallengeViaApi() {
  return apiRequest<AdminChallengeResponse>('/api/pnap/admin/challenge', {
    method: 'POST',
    body: {}
  });
}

export async function verifyAdminAccessViaApi(payload: {
  challengeId: string;
  verificationMethod: AdminVerificationMethod;
  credentialId?: string;
}) {
  return apiRequest<AdminVerifyAccessResponse>('/api/pnap/admin/verify-access', {
    method: 'POST',
    body: payload
  });
}

export async function fetchAdminOverviewViaApi() {
  return apiRequest<AdminOverviewResponse>('/api/pnap/admin/overview');
}

export async function checkFirestoreHealthViaApi() {
  return apiRequest<{ connected: boolean; collectionsCount?: number; error?: string }>(
    '/api/pnap/health/firestore'
  );
}

export async function upsertAdminUserViaApi(payload: {
  uid?: string;
  fullName: string;
  email: string;
  badgeNumber?: string;
  rank?: string;
  phone?: string;
  role: PnapUser['assignments']['role'];
  assignedProvinceId: string;
  assignedEstablishmentId?: string;
  assignedPavilionIds?: string[];
  assignedBlockIds?: string[];
  assignedCellIds?: string[];
  scopeInheritanceMode?: ScopeInheritanceMode;
}) {
  return apiRequest<{ success: boolean; user: PnapUser }>('/api/pnap/admin/users', {
    method: 'POST',
    body: payload
  });
}

export async function updateAdminUserStatusViaApi(
  uid: string,
  status: 'active' | 'suspended'
) {
  return apiRequest<{ success: boolean; user: PnapUser }>(`/api/pnap/admin/users/${uid}/status`, {
    method: 'PATCH',
    body: { status }
  });
}

export async function revokeUserSessionsViaApi(uid: string) {
  return apiRequest<{ success: boolean; revokedUid: string; revokedAt: string }>(
    `/api/pnap/admin/sessions/${uid}/revoke`,
    { method: 'POST', body: {} }
  );
}

// --- MÓDULO SAÚDE OPERACIONAL & ESCOLTA MÉDICA ---

export async function assignEscortExternalConductionViaApi(
  conducaoId: string,
  payload: {
    chefeEscoltaId: string;
    chefeEscoltaName: string;
    agentesEscoltaIds: string[];
    agentesEscoltaNames?: string[];
    viaturas: ExternalConductionVehicle[];
    armamentoEquipamento?: ExternalConductionEquipment;
    nivelRiscoEscolta?: EscortRiskLevel;
    dataHoraSaidaPrevista?: string;
    dataHoraRetornoPrevista?: string;
  }
) {
  return apiRequest<{ success: boolean; conduction: ExternalConductionRecord }>(
    `/api/pnap/conducoes-externas/${encodeURIComponent(conducaoId)}/assign-escort`,
    { method: 'PATCH', body: payload }
  );
}

export async function fetchHealthOperationalCountersViaApi(provinceId?: ProvinceId) {
  const qs = provinceId ? `?provinceId=${encodeURIComponent(provinceId)}` : '';
  return apiRequest<{ counters: HealthOperationalCounters }>(
    `/api/pnap/health/operational-counters${qs}`
  );
}

export interface HealthWorkspaceApiResponse {
  triagens72h: TriagemEntradaSaude[];
  isolationTasks: IsolationHealthTask[];
  atendimentos: AtendimentoClinico[];
  prescricoes: Prescricao[];
  saidasMedicas: SolicitacaoSaidaMedica[];
  pendingDeaths: ReleaseRecord[];
  counters: HealthOperationalCounters;
  workFitnessQueue?: WorkFitnessQueueItem[];
  workFitnessEvaluations?: WorkFitnessEvaluationRecord[];
  priorityFollowUps?: PriorityClinicalFollowUp[];
  sanitaryInspections?: SanitaryInspectionRecord[];
  inmateClinicalSummaries?: HealthWorkspaceInmateSummary[];
}

export async function fetchHealthWorkspaceViaApi(provinceId?: ProvinceId) {
  const qs = provinceId ? `?provinceId=${encodeURIComponent(provinceId)}` : '';
  return apiRequest<HealthWorkspaceApiResponse>(`/api/pnap/health/workspace${qs}`);
}

export async function completeHealthTriage72hViaApi(
  triageId: string,
  payload: {
    furId?: string;
    admissionId?: string;
    sinaisVitais: TriagemEntradaSaude['sinaisVitais'];
    lesoesEntrada: TriagemEntradaSaude['lesoesEntrada'];
    doencasCronicas?: string[];
    doencasTransmissiveis?: string[];
    grupoSanguineo?: string;
    alertaContagio?: boolean;
    gestanteMes?: number;
    restricaoCela?: string;
    riscoSuicidio?: boolean;
    mobilidadeReduzida?: boolean;
    alergias?: string[];
    dietas?: string[];
    triageOutcome?: HealthRecord['triageOutcome'];
    observacoesClinicas?: string;
  }
) {
  return apiRequest<{
    success: boolean;
    triage: TriagemEntradaSaude;
    healthRecord: HealthRecord;
    inmate: Inmate;
  }>(`/api/pnap/health/triagens/${encodeURIComponent(triageId)}/complete`, {
    method: 'POST',
    body: payload
  });
}

export async function createHealthConsultationViaApi(payload: {
  furId: string;
  tipoAtendimento: TipoAtendimentoClinico;
  queixa: string;
  exameObjetivo: string;
  diagnostico: string;
  conduta?: string;
  alertaContagio?: boolean;
  gestanteMes?: number;
  restricaoCela?: string;
  regimeInternamento?: 'AMBULATORIO' | 'ENFERMARIA' | 'HOSPITAL_EXTERNO';
  prescricoes?: Array<{
    medicamento: string;
    dosagem: string;
    posologia: string;
    duracaoDias: number;
    viaAdministracao?: string;
  }>;
}) {
  return apiRequest<{
    success: boolean;
    atendimento: AtendimentoClinico;
    prescricoes: Prescricao[];
    healthRecord: HealthRecord;
    inmate: Inmate;
  }>('/api/pnap/health/atendimentos', {
    method: 'POST',
    body: payload
  });
}

export async function dispensePrescriptionViaApi(
  prescricaoId: string,
  payload: {
    farmaciaEstado: 'DISPENSADA_PARCIAL' | 'DISPENSADA_TOTAL' | 'SUSPENSA';
    loteFarmacia?: string;
    quantidadeDispensada?: string;
  }
) {
  return apiRequest<{ success: boolean; prescricao: Prescricao }>(
    `/api/pnap/health/prescricoes/${encodeURIComponent(prescricaoId)}/dispense`,
    { method: 'POST', body: payload }
  );
}

export async function createMedicalExitRequestViaApi(payload: {
  furId: string;
  tipoSolicitacao: TipoSolicitacaoSaidaMedica;
  urgencia: boolean;
  especialidade?: string;
  unidadeHospitalarDestino: string;
  justificativaClinica: string;
  guiaMedicaRef?: string;
  dataHoraSugerida?: string;
  retornoPrevisto?: string;
}) {
  return apiRequest<{
    success: boolean;
    solicitacao: SolicitacaoSaidaMedica;
    conduction: ExternalConductionRecord;
  }>('/api/pnap/health/saidas-medicas', {
    method: 'POST',
    body: payload
  });
}

export async function registerHealthDeathCertificateViaApi(payload: {
  furId: string;
  apparentCause: DeathApparentCause;
  deathDateTime: string;
  deathLocationType: 'ESTABELECIMENTO_PRISIONAL' | 'HOSPITAL_EXTERNO';
  deathLocationDetail: string;
  attestingDoctorName: string;
  attestingDoctorOrderNumber: string;
  healthUnitName: string;
  deathCertificateNumber: string;
  prolongedHospitalNaturalDeathConfirmed?: boolean;
  autopsyDispatchedRef?: string;
  notes?: string;
}) {
  return apiRequest<{
    success: boolean;
    release: ReleaseRecord;
    inmate?: Inmate;
  }>('/api/pnap/health/deaths', {
    method: 'POST',
    body: payload
  });
}

export async function recordWorkFitnessEvaluationViaApi(
  inmateId: string,
  payload: {
    evaluatedAt: string;
    nextReviewAt: string;
    conclusion: WorkFitnessConclusion;
    functionalRestrictions?: string;
    pregnancyPuerperiumProtection?: boolean;
    clinicalJustification?: string;
    expectedVersion?: number;
    operationId?: string;
  }
) {
  return apiRequest<{
    success: boolean;
    evaluation: WorkFitnessEvaluationRecord;
    healthRecord: HealthRecord;
    inmate: Inmate;
    idempotentReplay?: boolean;
  }>(`/api/pnap/health/work-fitness/${encodeURIComponent(inmateId)}`, {
    method: 'POST',
    body: payload
  });
}

export async function upsertPriorityFollowUpViaApi(
  inmateId: string,
  payload: {
    followUpId?: string;
    category: PriorityFollowUpCategory;
    priority: PriorityFollowUpLevel;
    nextEvaluationAt: string;
    referral?: string;
    status?: PriorityFollowUpStatus;
    clinicalNotes?: string;
    expectedVersion?: number;
    operationId?: string;
  }
) {
  return apiRequest<{
    success: boolean;
    followUp: PriorityClinicalFollowUp;
    healthRecord: HealthRecord;
    idempotentReplay?: boolean;
  }>(`/api/pnap/health/priority-followups/${encodeURIComponent(inmateId)}`, {
    method: 'POST',
    body: payload
  });
}

export async function fetchSanitaryInspectionsViaApi(provinceId?: ProvinceId) {
  const qs = provinceId ? `?provinceId=${encodeURIComponent(provinceId)}` : '';
  return apiRequest<{ inspections: SanitaryInspectionRecord[] }>(
    `/api/pnap/health/sanitary-inspections${qs}`
  );
}

export async function createSanitaryInspectionViaApi(payload: {
  establishmentId?: string;
  inspectedAt: string;
  unitOrLocation: string;
  checklist: SanitaryInspectionChecklist;
  constatacoes: string;
  recomendacoesDiretor: string;
  medidasCorretivas: string;
  prazoCumprimento: string;
  status?: 'PENDENTE_RECOMENDACOES' | 'CONCLUIDA';
  operationId?: string;
}) {
  return apiRequest<{
    success: boolean;
    inspection: SanitaryInspectionRecord;
    idempotentReplay?: boolean;
  }>('/api/pnap/health/sanitary-inspections', {
    method: 'POST',
    body: payload
  });
}

export async function updateSanitaryInspectionViaApi(
  establishmentId: string,
  inspectionId: string,
  payload: {
    status?: 'PENDENTE_RECOMENDACOES' | 'CONCLUIDA';
    medidasCorretivas?: string;
    recomendacoesDiretor?: string;
    prazoCumprimento?: string;
    directorResponseNote?: string;
    expectedVersion?: number;
    operationId?: string;
  }
) {
  return apiRequest<{
    success: boolean;
    inspection: SanitaryInspectionRecord;
    idempotentReplay?: boolean;
  }>(
    `/api/pnap/health/sanitary-inspections/${encodeURIComponent(establishmentId)}/${encodeURIComponent(inspectionId)}`,
    {
      method: 'PATCH',
      body: payload
    }
  );
}

// --- MÓDULO REABILITAÇÃO INTEGRADO NA FUR ---

export interface RehabilitationWorkspaceApiResponse {
  plans: PlanoIndividualReabilitacao[];
  educations: MatriculaEnsinoFormacao[];
  works: RegistoTrabalhoOficina[];
  opinions: ParecerReabilitacao[];
  kpis: RehabilitationWorkspaceKpis;
}

export async function fetchRehabilitationWorkspaceViaApi(provinceId?: ProvinceId) {
  const qs = provinceId ? `?provinceId=${encodeURIComponent(provinceId)}` : '';
  return apiRequest<RehabilitationWorkspaceApiResponse>(
    `/api/pnap/rehabilitation/workspace${qs}`
  );
}

export async function proposeObservationExtensionViaApi(
  admissionId: string,
  payload: {
    diasAdicionais: number;
    motivo: string;
    propostaDocRef?: string;
    operationId?: string;
    expectedVersion?: number;
  }
) {
  return apiRequest<{
    success: boolean;
    idempotentReplay?: boolean;
    admission: AdmissionRecord;
    inmate: Inmate;
  }>(`/api/pnap/rehabilitation/observation/${encodeURIComponent(admissionId)}/propose-extension`, {
    method: 'POST',
    body: payload
  });
}

export async function authorizeObservationExtensionViaApi(
  admissionId: string,
  payload: {
    aprovar: boolean;
    despachoSpRef?: string;
    decisaoNotas?: string;
    operationId?: string;
    expectedVersion?: number;
  }
) {
  return apiRequest<{
    success: boolean;
    idempotentReplay?: boolean;
    admission: AdmissionRecord;
    inmate: Inmate;
  }>(`/api/pnap/rehabilitation/observation/${encodeURIComponent(admissionId)}/authorize-extension`, {
    method: 'POST',
    body: payload
  });
}

export async function upsertRehabPlanViaApi(payload: {
  planId?: string;
  furId: string;
  internamentoId?: string;
  estado?: 'RASCUNHO' | 'ATIVO' | 'REVISAO' | 'CONCLUIDO';
  regimeProposto: PrisonRegime;
  trabalho: string;
  formacao: string;
  escolaridade: string;
  atividadesFormativas: string;
  temposLivres: string;
  necessidadesEspeciais?: string;
  medidasFlexibilidade?: string;
  assinaturaOuDigitalRecluso: boolean;
  responsaveisTecnicos?: string[];
  proximaRevisaoAt?: string;
  motivoAlteracao?: string;
  operationId?: string;
  expectedVersion?: number;
}) {
  return apiRequest<{
    success: boolean;
    idempotentReplay?: boolean;
    plan: PlanoIndividualReabilitacao;
    inmate: Inmate;
    admission?: AdmissionRecord;
  }>('/api/pnap/rehabilitation/plans', { method: 'POST', body: payload });
}

export async function upsertRehabEducationViaApi(payload: {
  educationId?: string;
  furId: string;
  internamentoId?: string;
  modalidade: ModalidadeEnsinoFormacao;
  curso: string;
  instituicaoFormador: string;
  dataInicio: string;
  dataFimPrevista?: string;
  dataFimEfetiva?: string;
  frequencia: string;
  assiduidadePercent: number;
  avaliacao?: string;
  aproveitamento?: 'APROVADO' | 'EM_CURSO' | 'REPROVADO' | 'DESISTENCIA';
  certificacao?: string;
  estado?: 'ATIVA' | 'CONCLUIDA' | 'INTERROMPIDA';
  proximaAvaliacaoAt?: string;
  leituraEscrita?: 'DOMINA' | 'ELEMENTAR' | 'ANALFABETO';
  operationId?: string;
  expectedVersion?: number;
}) {
  return apiRequest<{
    success: boolean;
    idempotentReplay?: boolean;
    education: MatriculaEnsinoFormacao;
    inmate: Inmate;
  }>('/api/pnap/rehabilitation/education', { method: 'POST', body: payload });
}

export async function upsertRehabWorkViaApi(payload: {
  workId?: string;
  furId: string;
  internamentoId?: string;
  atividade: string;
  entidade: string;
  tipoEntidade: TipoEntidadeTrabalho;
  local: string;
  tipoTrabalho: 'OFICINA_EP' | 'SERVICOS_INTERNOS' | 'AGROPECUARIA' | 'EXTERNO_PROTOCOLADO';
  aptidaoFisicoMental: 'APTO' | 'APTO_COM_ADAPTACAO' | 'INAPTO_TEMPORARIO';
  consentimentoExpresso?: boolean;
  consentimentoDocRef?: string;
  horario: string;
  assiduidadePercent: number;
  producao?: string;
  remuneracaoPeculio: number;
  acidentes?: string;
  avaliacao?: string;
  dataInicio: string;
  dataFim?: string;
  proximaAvaliacaoAt?: string;
  estado?: 'ATIVO' | 'CONCLUIDO' | 'SUSPENSO';
  operationId?: string;
  expectedVersion?: number;
}) {
  return apiRequest<{
    success: boolean;
    idempotentReplay?: boolean;
    work: RegistoTrabalhoOficina;
    inmate: Inmate;
  }>('/api/pnap/rehabilitation/work', { method: 'POST', body: payload });
}

export async function upsertRehabOpinionViaApi(payload: {
  opinionId?: string;
  furId: string;
  internamentoId?: string;
  finalidade?: 'GERAL' | 'REGIME' | 'LICENCA_SAIDA' | 'LIBERDADE_CONDICIONAL';
  evolucao: string;
  escolaridadeFormacao: string;
  participacao: string;
  assiduidade: string;
  aproveitamento: string;
  trabalho: string;
  comportamento: string;
  ambienteFamiliar: string;
  recomendacoes: string;
  anexos?: string[];
  estado?: ParecerReabilitacaoEstado;
  operationId?: string;
  expectedVersion?: number;
}) {
  return apiRequest<{
    success: boolean;
    idempotentReplay?: boolean;
    opinion: ParecerReabilitacao;
    inmate: Inmate;
  }>('/api/pnap/rehabilitation/opinions', { method: 'POST', body: payload });
}

// --- MÓDULO CONTROLO PENAL ---

export async function fetchPenalControlWorkspaceViaApi(
  provinceId?: ProvinceId,
  lcPrepWindowDays?: number
) {
  const qs = new URLSearchParams();
  if (provinceId) qs.set('provinceId', provinceId);
  if (lcPrepWindowDays !== undefined) qs.set('lcPrepWindowDays', String(lcPrepWindowDays));
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiRequest<{
    inmates: Inmate[];
    processesByInmate: Record<string, JudicialProcess[]>;
    communications: JudicialCommunicationRecord[];
    rehabOpinions: ParecerReabilitacao[];
    kpis: PenalControlWorkspaceKpis;
    lcPrepWindowDays: number;
  }>(`/api/pnap/penal-control/workspace${suffix}`);
}

export async function recordJudicialDecisionViaApi(
  inmateId: string,
  processId: string,
  payload: {
    decisionType:
      | 'SENTENCA_1A'
      | 'RECURSO'
      | 'TRANSITO'
      | 'INDULTO_PERDAO'
      | 'MANDADO'
      | 'LC_CONSENTIMENTO'
      | 'LC_DECISAO'
      | 'REVOGACAO_LC';
    referenceDoc: string;
    courtOrAuthority?: string;
    decisionDate?: string;
    reason: string;
    hasPendingAppeal?: boolean;
    totalSentenceYears?: number;
    totalSentenceMonths?: number;
    totalSentenceDays?: number;
    guiaExecucaoRef?: string;
    addPerdaoDays?: number;
    consentimentoReclusoLc?: boolean;
    lcDecisionEstado?: 'PENDENTE' | 'CONCEDIDA' | 'NEGADA' | 'REVOGADA';
    paroleExitDate?: string;
    revokedAt?: string;
    operationId?: string;
    expectedVersion?: number;
  }
) {
  return apiRequest<{
    success: boolean;
    idempotentReplay?: boolean;
    inmate: Inmate;
    process: JudicialProcess;
    message: string;
  }>(
    `/api/pnap/inmates/${encodeURIComponent(inmateId)}/processes/${encodeURIComponent(processId)}/decisions`,
    { method: 'POST', body: payload }
  );
}

export async function registerJudicialCommunicationViaApi(
  inmateId: string,
  processId: string,
  payload: {
    documentType: JudicialCommunicationType;
    recipientEntity: string;
    issuingEntity?: string;
    protocolNumber?: string;
    summary: string;
    legalBasis?: string;
    sentAt?: string;
    receiptProofRef?: string;
    status?: JudicialCommunicationStatus;
    operationId?: string;
  }
) {
  return apiRequest<{
    success: boolean;
    idempotentReplay?: boolean;
    communication: JudicialCommunicationRecord;
  }>(
    `/api/pnap/inmates/${encodeURIComponent(inmateId)}/processes/${encodeURIComponent(processId)}/communications`,
    { method: 'POST', body: payload }
  );
}

export async function updateJudicialCommunicationStatusViaApi(
  commId: string,
  payload: {
    status: JudicialCommunicationStatus;
    sentAt?: string;
    receiptConfirmedAt?: string;
    receiptProofRef?: string;
    expectedVersion?: number;
    operationId?: string;
  }
) {
  return apiRequest<{
    success: boolean;
    idempotentReplay?: boolean;
    communication: JudicialCommunicationRecord;
  }>(`/api/pnap/penal-control/communications/${encodeURIComponent(commId)}`, {
    method: 'PATCH',
    body: payload
  });
}
