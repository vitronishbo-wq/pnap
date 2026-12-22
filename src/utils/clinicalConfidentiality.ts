import type {
  ClinicalReferralPriority,
  HealthAlertSummary,
  Inmate,
  InitialScreeningStatus,
  UserRole,
  WorkFitnessProjection
} from '../types/pnap';

export const OPERATIONAL_DIET_OPTIONS: Array<{ code: string; label: string }> = [
  { code: '', label: 'Regime Alimentar Comum (Sem restrição)' },
  {
    code: 'DIETA_HIPOSSODICA_CONTROLADA',
    label: 'Dieta Controlada — Redução de Sal (Código Operacional)'
  },
  {
    code: 'DIETA_CONTROLADA_SEM_ACUCAR',
    label: 'Dieta Controlada — Sem Açúcar (Código Operacional)'
  },
  {
    code: 'DIETA_PASTOSA_ASSISTIDA',
    label: 'Dieta Pastosa / Mastigação Assistida'
  },
  {
    code: 'DIETA_RELIGIOSA_CULTURAL',
    label: 'Restrição Alimentar Cultural / Religiosa'
  }
];

export const OPERATIONAL_ALLERGY_OPTIONS: Array<{ code: string; label: string }> = [
  { code: '', label: 'Nenhuma alergia grave sinalizada na entrada' },
  {
    code: 'ALERGIA_ALIMENTAR_SINTOMATICA',
    label: 'Alergia Alimentar Sinalizada (Cozinha / Alojamento)'
  },
  {
    code: 'ALERGIA_MEDICAMENTOSA_RESERVADA',
    label: 'Alergia Medicamentosa Sinalizada (Detalhe em Sigilo Clínico)'
  },
  {
    code: 'RISCO_ANAFILAXIA_IMEDIATA',
    label: 'Risco Anafilático Crítico (Encaminhamento Saúde Imediato)'
  }
];

export const CLINICAL_REFERRAL_LABELS: Record<ClinicalReferralPriority, string> = {
  ROTINA_24H: 'Rotina — Exame Médico Obrigatório (até 72h NEP)',
  PRIORITARIO_6H: 'Prioritário — Avaliação de Saúde (< 6h)',
  URGENTE_IMEDIATO: 'Urgente Imediato — Encaminhamento Direto à Enfermaria'
};

export const INITIAL_SCREENING_STATUS_LABELS: Record<InitialScreeningStatus, string> = {
  PENDENTE_AVALIACAO_CLINICA: 'Pendente Exame Médico (SLA 72h)',
  TRIAGEM_OPERACIONAL_CONCLUIDA: 'Triagem Operacional Concluída',
  AVALIADO_SAUDE: 'Avaliado pela Equipa de Saúde'
};

/**
 * Defesa em profundidade (DLP operacional): bloqueia termos clínicos/psiquiátricos explícitos e medicação
 * em campos textuais operacionais não-clínicos.
 *
 * Limitações conhecidas (não expandir regexes indiscriminadamente):
 * - Falsos negativos: abreviaturas não listadas, erros ortográficos intencionais, códigos CID sem prefixo
 *   "CID-10" ou fármacos raros podem não ser capturados pelo padrão regex.
 * - Falsos positivos: expressões contextuais raras fora das construções negadas ("sem/não diagnóstico")
 *   podem ser sinalizadas se usarem vocabulário clínico reservado.
 * - A segregação clínica primária permanece garantida por RBAC e redação de visualização
 *   (`redactAdmissionForViewer` / `redactHealthSummaryForViewer` e subcoleção `health_records`).
 */
const PROHIBITED_CLINICAL_PATTERNS: Array<{ regex: RegExp; label: string }> = [
  { regex: /\b(hiv|vih|sida|aids|soropositiv[oa]?)\b/i, label: 'VIH/SIDA' },
  { regex: /\b(tuberculose|bacilo|bk|escarro)\b/i, label: 'Tuberculose' },
  { regex: /\b(hepatite|sifilis|sífilis|gonorreia)\b/i, label: 'Doença infecciosa' },
  { regex: /\b(esquizofreni[ae]|psicose|bipolar|depress[aã]o|psiquiatr\w*)\b/i, label: 'Diagnóstico psiquiátrico' },
  { regex: /\b(epilepsia|convuls[oõ]es|diabetes|hipertens[aã]o|cancro|tumor|leucemia|cardiopati\w*|asma)\b/i, label: 'Patologia clínica' },
  { regex: /\b(insulina|antiretrovir\w*|antirretrovir\w*|arv|haloperidol|diazepam|benzodiazep\w*|psicotr[oó]pic\w*|penicilina)\b/i, label: 'Medicação/Terapêutica' },
  { regex: /\b(cd4|carga\s*viral|cid[\s-]*10|diagn[oó]stic[oa]|patologia)\b/i, label: 'Termo clínico reservado' }
];

const SPECIFIC_CLINICAL_PATTERNS = PROHIBITED_CLINICAL_PATTERNS.slice(0, 6);
const RESERVED_CLINICAL_TERM_PATTERN = PROHIBITED_CLINICAL_PATTERNS[6];
const NEGATED_GENERIC_CLINICAL_PHRASES = /\b(sem|n[aã]o)\s+(?:qualquer\s+)?(diagn[oó]stic[oa]|patologia)s?\b/gi;

export function detectClinicalConfidentialityViolation(
  inputs: Array<string | undefined>
): { violated: boolean; matchedLabels: string[] } {
  const combined = inputs
    .map((s) => String(s || '').trim())
    .filter(Boolean)
    .join(' ');
  if (!combined) {
    return { violated: false, matchedLabels: [] };
  }
  const matchedLabels: string[] = [];
  for (const rule of SPECIFIC_CLINICAL_PATTERNS) {
    if (rule.regex.test(combined)) {
      matchedLabels.push(rule.label);
    }
  }
  const sanitizedForGenericTerms = combined.replace(NEGATED_GENERIC_CLINICAL_PHRASES, ' ');
  if (RESERVED_CLINICAL_TERM_PATTERN.regex.test(sanitizedForGenericTerms)) {
    matchedLabels.push(RESERVED_CLINICAL_TERM_PATTERN.label);
  }
  return {
    violated: matchedLabels.length > 0,
    matchedLabels: Array.from(new Set(matchedLabels))
  };
}

export const OPERATIONAL_TEXT_LIMITS = {
  SHORT_REASON_MAX: 500,
  NOTES_MAX: 2000,
  OPERATION_ID_MAX: 128
} as const;

export const SAFE_OPERATION_ID_REGEX = /^[A-Za-z0-9._:@-]+$/;

export function validateOperationIdFormat(rawOpId: unknown):
  | { ok: true; operationId: string }
  | { ok: false; code: 'INVALID_OPERATION_ID' | 'PAYLOAD_FIELD_TOO_LARGE'; message: string } {
  if (rawOpId === undefined || rawOpId === null || rawOpId === '') {
    return { ok: true, operationId: '' };
  }
  if (typeof rawOpId !== 'string') {
    return {
      ok: false,
      code: 'INVALID_OPERATION_ID',
      message: 'operationId deve ser uma string válida.'
    };
  }
  const normalized = rawOpId.trim();
  if (!normalized) {
    return {
      ok: false,
      code: 'INVALID_OPERATION_ID',
      message: 'operationId não pode conter apenas espaços em branco.'
    };
  }
  if (normalized.length > OPERATIONAL_TEXT_LIMITS.OPERATION_ID_MAX) {
    return {
      ok: false,
      code: 'PAYLOAD_FIELD_TOO_LARGE',
      message: `Campo "operationId" excede o limite máximo permitido (${normalized.length}/${OPERATIONAL_TEXT_LIMITS.OPERATION_ID_MAX} caracteres).`
    };
  }
  if (!SAFE_OPERATION_ID_REGEX.test(normalized)) {
    return {
      ok: false,
      code: 'INVALID_OPERATION_ID',
      message: 'Formato de operationId inválido: utilize apenas [A-Za-z0-9._:@-] sem espaços ou caracteres de controlo.'
    };
  }
  return { ok: true, operationId: normalized };
}

export function canonicalizeForHash(value: unknown): unknown {
  if (value === undefined) return undefined;
  if (value === null || typeof value === 'boolean' || typeof value === 'number') {
    return value;
  }
  if (typeof value === 'string') {
    return value.trim();
  }
  if (Array.isArray(value)) {
    return value.map((item) => canonicalizeForHash(item)).filter((item) => item !== undefined);
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    const keys = Object.keys(value as Record<string, unknown>).sort();
    for (const key of keys) {
      const normalizedVal = canonicalizeForHash((value as Record<string, unknown>)[key]);
      if (normalizedVal !== undefined && normalizedVal !== '') {
        out[key] = normalizedVal;
      }
    }
    return out;
  }
  return String(value).trim();
}

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
]);

export function computeSha256HexSync(input: string): string {
  const utf8 = new TextEncoder().encode(input);
  const bitLen = utf8.length * 8;
  const paddedLen = Math.ceil((utf8.length + 9) / 64) * 64;
  const bytes = new Uint8Array(paddedLen);
  bytes.set(utf8);
  bytes[utf8.length] = 0x80;
  const view = new DataView(bytes.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const h = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19
  ]);
  const w = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i += 1) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (hh + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      hh = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }
    h[0] = (h[0] + a) >>> 0;
    h[1] = (h[1] + b) >>> 0;
    h[2] = (h[2] + c) >>> 0;
    h[3] = (h[3] + d) >>> 0;
    h[4] = (h[4] + e) >>> 0;
    h[5] = (h[5] + f) >>> 0;
    h[6] = (h[6] + g) >>> 0;
    h[7] = (h[7] + hh) >>> 0;
  }

  return Array.from(h, (val) => val.toString(16).padStart(8, '0')).join('');
}

export function buildCanonicalPayloadHash(
  operationType: string,
  uid: string,
  targetId: string,
  canonicalPayload: unknown
): string {
  const envelope = {
    operationType: String(operationType || '').trim(),
    uid: String(uid || '').trim(),
    targetId: String(targetId || '').trim(),
    payload: canonicalizeForHash(canonicalPayload) ?? {}
  };
  return computeSha256HexSync(JSON.stringify(envelope));
}

export function buildAdmitInmatePayloadHash(
  uid: string,
  input: Record<string, unknown>
): string {
  const profile = (input.profile && typeof input.profile === 'object' ? input.profile : {}) as Record<string, unknown>;
  const admission = (input.admission && typeof input.admission === 'object' ? input.admission : {}) as Record<string, unknown>;
  const legal = (input.legal && typeof input.legal === 'object' ? input.legal : {}) as Record<string, unknown>;
  const integrityCheck = (input.integrityCheck && typeof input.integrityCheck === 'object' ? input.integrityCheck : {}) as Record<string, unknown>;
  const intakeProperty = (input.intakeProperty && typeof input.intakeProperty === 'object' ? input.intakeProperty : null) as Record<string, unknown> | null;
  const reentry = Boolean(input.reentry);
  const targetId = reentry
    ? String(input.inmateId || input.existingInmateId || '').trim()
    : '';
  return buildCanonicalPayloadHash('ADMIT_INMATE', uid, targetId, {
    provinceId: input.provinceId,
    establishmentId: input.establishmentId,
    reentry,
    reentryReason: input.reentryReason,
    fullName: profile.fullName ?? input.fullName,
    alias: profile.alias ?? input.alias,
    matricula: profile.matricula ?? input.matricula,
    idDocumentType: profile.idDocumentType ?? input.idDocumentType,
    idDocumentNumber: profile.idDocumentNumber ?? input.idDocumentNumber,
    biNumber: profile.biNumber ?? input.biNumber,
    dateOfBirth: profile.dateOfBirth ?? input.dateOfBirth,
    declaredAgeYears: profile.ageYearsAtEntry ?? input.declaredAgeYears,
    ageVerificationStatus: profile.ageVerificationStatus ?? input.ageVerificationStatus,
    gender: profile.gender ?? input.gender,
    nationality: profile.nationality ?? input.nationality,
    fatherName: profile.fatherName ?? input.fatherName,
    motherName: profile.motherName ?? input.motherName,
    neighborhood: profile.neighborhood ?? input.neighborhood,
    residenceAddress: profile.residenceAddress ?? input.residenceAddress,
    admissionModality: admission.admissionModality ?? input.admissionModality,
    intakeFraming: admission.intakeFraming ?? input.intakeFraming,
    mandateNumber: admission.mandateNumber ?? input.mandateNumber,
    executionOrderNumber: admission.executionOrderNumber ?? input.executionOrderNumber,
    sentenceAcordaoNumber: admission.sentenceAcordaoNumber ?? input.sentenceAcordaoNumber,
    courtName: admission.courtName ?? input.courtName,
    disposalAuthority: admission.disposalAuthority ?? input.disposalAuthority,
    processNumber: admission.processNumber ?? input.processNumber,
    admissionDate: admission.admissionDate ?? input.admissionDate,
    crimeCategory: legal.crimeCategory ?? input.crimeCategory,
    penalCodeArticle: legal.penalCodeArticle ?? input.penalCodeArticle,
    legalStatus: legal.legalStatus ?? input.legalStatus,
    titleValidationStatus: admission.titleValidationStatus ?? legal.titleValidationStatus ?? input.titleValidationStatus,
    penalClassificationStatus: admission.penalClassificationStatus ?? legal.penalClassificationStatus ?? input.penalClassificationStatus,
    integrityStatus: integrityCheck.integrityStatus,
    injuryNotes: integrityCheck.injuryNotes,
    integrityNotes: integrityCheck.integrityNotes,
    originEntity: integrityCheck.originEntity,
    escortingOfficerName: integrityCheck.escortingOfficerName,
    escortingOfficerRank: integrityCheck.escortingOfficerRank,
    escortingOfficerOrgan: integrityCheck.escortingOfficerOrgan,
    pavilionId: admission.initialPavilionId ?? input.pavilionId,
    blockId: input.blockId,
    cellId: input.cellId,
    allocationType: admission.allocationType ?? input.allocationType,
    provisionalLocationLabel: admission.provisionalLocationLabel ?? input.provisionalLocationLabel,
    provisionalReason: admission.provisionalReason ?? input.provisionalReason,
    linkedParoleProcessId: input.linkedParoleProcessId,
    revocationOrderNumber: input.revocationOrderNumber,
    notes: input.notes,
    ...(intakeProperty
      ? {
          intakeProperty: {
            clothingItems: intakeProperty.clothingItems,
            personalObjects: intakeProperty.personalObjects,
            mobilePhones: intakeProperty.mobilePhones,
            cashAoa: intakeProperty.cashAoa,
            distinguishingMarks: intakeProperty.distinguishingMarks
          }
        }
      : {})
  });
}

export function buildJuvenileReferralPayloadHash(
  uid: string,
  input: Record<string, unknown>
): string {
  const targetId = `${String(input.provinceId || '').trim()}:${String(input.establishmentId || '').trim()}`;
  return buildCanonicalPayloadHash('JUVENILE_REFERRAL', uid, targetId, {
    provinceId: input.provinceId,
    establishmentId: input.establishmentId,
    fullName: input.fullName,
    dateOfBirth: input.dateOfBirth,
    declaredAgeYears: input.declaredAgeYears,
    ageVerificationStatus: input.ageVerificationStatus,
    admissionModality: input.admissionModality,
    legalBasisSummary: input.legalBasisSummary,
    originEntity: input.originEntity,
    escortingOfficerName: input.escortingOfficerName,
    recipientEntityOverride: input.recipientEntityOverride
  });
}

export function buildOriginReturnPayloadHash(
  uid: string,
  input: Record<string, unknown>
): string {
  const targetId = `${String(input.provinceId || '').trim()}:${String(input.establishmentId || '').trim()}`;
  return buildCanonicalPayloadHash('RETURN_ORIGIN', uid, targetId, {
    provinceId: input.provinceId,
    establishmentId: input.establishmentId,
    fullName: input.fullName,
    matricula: input.matricula,
    mandateNumber: input.mandateNumber,
    courtName: input.courtName,
    escortingOfficerName: input.escortingOfficerName,
    escortingOfficerRank: input.escortingOfficerRank,
    escortingOfficerOrgan: input.escortingOfficerOrgan,
    originEntity: input.originEntity,
    directorReturnOrderRef: input.directorReturnOrderRef,
    returnReason: input.returnReason,
    integrityStatus: input.integrityStatus,
    injuryNotes: input.injuryNotes,
    integrityNotes: input.integrityNotes
  });
}

export function buildResolvePendencyPayloadHash(
  uid: string,
  admissionId: string,
  resolvedPendencyId: string,
  input: Record<string, unknown>
): string {
  const targetId = `${String(admissionId || '').trim()}:${String(resolvedPendencyId || '').trim()}`;
  return buildCanonicalPayloadHash('RESOLVE_PENDENCY', uid, targetId, {
    resolutionNote: input.resolutionNote,
    idDocumentType: input.idDocumentType,
    idDocumentNumber: input.idDocumentNumber,
    biNumber: input.biNumber,
    idDocumentValidity: input.idDocumentValidity,
    dateOfBirth: input.dateOfBirth,
    declaredAgeYears: input.declaredAgeYears,
    ageVerificationStatus: input.ageVerificationStatus,
    crimeCategory: input.crimeCategory,
    penalCodeArticle: input.penalCodeArticle,
    titleValidationStatus: input.titleValidationStatus,
    mandateNumber: input.mandateNumber,
    courtName: input.courtName,
    mandateIssueDate: input.mandateIssueDate,
    disposalAuthority: input.disposalAuthority,
    integrityStatus: input.integrityStatus,
    integrityNotes: input.integrityNotes,
    confidentialityAcknowledged: input.confidentialityAcknowledged,
    warrantEndorsementStatus: input.warrantEndorsementStatus,
    fatherName: input.fatherName,
    motherName: input.motherName,
    filiationStatus: input.filiationStatus,
    residenceAddress: input.residenceAddress,
    neighborhood: input.neighborhood,
    residenceStatus: input.residenceStatus,
    emergencyContactName: input.emergencyContactName,
    emergencyContactRelationship: input.emergencyContactRelationship,
    emergencyContactPhone: input.emergencyContactPhone,
    contactStatus: input.contactStatus
  });
}

export function validateOperationalTextFields(
  fields: Array<{ label: string; value?: unknown; maxLength?: number; skipDlp?: boolean }>
):
  | { ok: true }
  | { ok: false; code: 'PAYLOAD_FIELD_TOO_LARGE' | 'CLINICAL_SECRECY_VIOLATION'; message: string } {
  const dlpCandidates: string[] = [];

  for (const field of fields) {
    if (field.value === undefined || field.value === null) continue;
    const strVal = typeof field.value === 'string' ? field.value.trim() : String(field.value).trim();
    if (!strVal) continue;
    const maxLen = field.maxLength ?? OPERATIONAL_TEXT_LIMITS.NOTES_MAX;
    if (strVal.length > maxLen) {
      return {
        ok: false,
        code: 'PAYLOAD_FIELD_TOO_LARGE',
        message: `Campo "${field.label}" excede o limite máximo permitido (${strVal.length}/${maxLen} caracteres).`
      };
    }
    if (!field.skipDlp) {
      dlpCandidates.push(strVal);
    }
  }

  const dlp = detectClinicalConfidentialityViolation(dlpCandidates);
  if (dlp.violated) {
    return {
      ok: false,
      code: 'CLINICAL_SECRECY_VIOLATION',
      message: `Violação de Sigilo Clínico bloqueada (DLP): campos operacionais não podem conter diagnósticos clínicos, patologias ou medicação (${dlp.matchedLabels.join(', ')}). Registe em área clínica reservada a HEALTH_SPECIALIST.`
    };
  }

  return { ok: true };
}

export function formatOperationalAlertLabel(codeOrValue: string): string {
  const trimmed = String(codeOrValue || '').trim();
  if (!trimmed) return '';
  const dietHit = OPERATIONAL_DIET_OPTIONS.find((o) => o.code === trimmed);
  if (dietHit) return dietHit.label;
  const allergyHit = OPERATIONAL_ALLERGY_OPTIONS.find((o) => o.code === trimmed);
  if (allergyHit) return allergyHit.label;
  return trimmed;
}

export function computeRecommendedReferralPriority(params: {
  suicideRisk?: boolean;
  infectiousRisk?: boolean;
  mobilityRestricted?: boolean;
  allergyFlags?: string[];
  requested?: ClinicalReferralPriority;
}): ClinicalReferralPriority {
  const allergies = params.allergyFlags || [];
  const hasCriticalRisk =
    Boolean(params.suicideRisk) ||
    Boolean(params.infectiousRisk) ||
    allergies.includes('RISCO_ANAFILAXIA_IMEDIATA');
  if (hasCriticalRisk) {
    return 'URGENTE_IMEDIATO';
  }
  if (
    params.requested === 'URGENTE_IMEDIATO' ||
    params.requested === 'PRIORITARIO_6H' ||
    Boolean(params.mobilityRestricted) ||
    allergies.includes('ALERGIA_MEDICAMENTOSA_RESERVADA')
  ) {
    return params.requested === 'URGENTE_IMEDIATO' ? 'URGENTE_IMEDIATO' : 'PRIORITARIO_6H';
  }
  return params.requested || 'ROTINA_24H';
}

export function validateAndBuildOperationalHealthAlerts(
  raw: Partial<HealthAlertSummary> | undefined,
  options: {
    requireConfidentialityAck?: boolean;
    callerRole?: UserRole;
    nowIso?: string;
  } = {}
):
  | { ok: true; alerts: HealthAlertSummary }
  | { ok: false; code: string; message: string } {
  const allergyFlags = Array.isArray(raw?.allergyFlags)
    ? raw.allergyFlags.map((s) => String(s).trim()).filter(Boolean).slice(0, 5)
    : [];
  const dietFlags = Array.isArray(raw?.dietFlags)
    ? raw.dietFlags.map((s) => String(s).trim()).filter(Boolean).slice(0, 5)
    : [];

  const dlp = detectClinicalConfidentialityViolation([...allergyFlags, ...dietFlags]);
  if (dlp.violated) {
    return {
      ok: false,
      code: 'CLINICAL_SECRECY_VIOLATION',
      message: `Violação de Sigilo Clínico bloqueada: os campos operacionais de triagem não podem conter diagnósticos, patologias ou medicação (${dlp.matchedLabels.join(', ')}). Registe apenas códigos operacionais e encaminhe à Equipa de Saúde (HEALTH_SPECIALIST).`
    };
  }

  if (options.requireConfidentialityAck && raw?.confidentialityAcknowledged !== true) {
    return {
      ok: false,
      code: 'CONFIDENTIALITY_ACK_REQUIRED',
      message:
        'Confirme a declaração obrigatória de sigilo clínico antes de finalizar a triagem operacional inicial.'
    };
  }

  const infectiousRisk = Boolean(raw?.infectiousRisk);
  const suicideRisk = Boolean(raw?.suicideRisk);
  const mobilityRestricted = Boolean(raw?.mobilityRestricted);
  const priority = computeRecommendedReferralPriority({
    suicideRisk,
    infectiousRisk,
    mobilityRestricted,
    allergyFlags,
    requested: raw?.clinicalReferralPriority
  });
  const dateOnly = (options.nowIso || new Date().toISOString()).split('T')[0];
  const ackConfirmed = raw?.confidentialityAcknowledged === true;

  return {
    ok: true,
    alerts: {
      hasActiveAlerts:
        infectiousRisk ||
        suicideRisk ||
        mobilityRestricted ||
        allergyFlags.length > 0 ||
        dietFlags.length > 0,
      infectiousRisk,
      suicideRisk,
      mobilityRestricted,
      allergyFlags,
      dietFlags,
      specialUnitRecommended: Boolean(raw?.specialUnitRecommended || infectiousRisk),
      clinicalReferralPriority: priority,
      initialScreeningStatus:
        raw?.initialScreeningStatus ||
        (options.callerRole === 'HEALTH_SPECIALIST'
          ? 'AVALIADO_SAUDE'
          : 'PENDENTE_AVALIACAO_CLINICA'),
      confidentialityAcknowledged: ackConfirmed,
      confidentialityAckStatus: ackConfirmed ? 'CONFIRMADO' : 'PENDENTE',
      lastTriagedAt: raw?.lastTriagedAt || dateOnly
    }
  };
}

export function redactHealthSummaryForViewer(
  inmate: Inmate,
  viewerRole: UserRole
): {
  isClinician: boolean;
  bloodTypeDisplay: string;
  chronicDiseases: string[];
  dailyMedication: string[];
  mentalHealthDisplay: string;
  isolationProtocolLabel: string;
  allergyDisplayList: string[];
  dietDisplayList: string[];
  screeningStatusLabel: string;
  referralPriorityLabel: string;
} {
  const isClinician = viewerRole === 'HEALTH_SPECIALIST';
  const rawAllergies = inmate.healthAlerts?.allergyFlags || (isClinician ? inmate.health?.allergies : []) || [];
  const rawDiet = inmate.healthAlerts?.dietFlags || (inmate.health?.dietaryRestrictions ? [inmate.health.dietaryRestrictions] : []);
  const screeningStatus =
    inmate.healthAlerts?.initialScreeningStatus || 'PENDENTE_AVALIACAO_CLINICA';
  const referralPriority =
    inmate.healthAlerts?.clinicalReferralPriority || 'ROTINA_24H';

  return {
    isClinician,
    bloodTypeDisplay: isClinician ? inmate.health?.bloodType || 'N/D' : '[Reservado a Saúde]',
    chronicDiseases: isClinician ? inmate.health?.chronicDiseases || [] : [],
    dailyMedication: isClinician ? inmate.health?.dailyMedication || [] : [],
    mentalHealthDisplay: isClinician
      ? inmate.health?.mentalHealthStatus || 'Sem notas psiquiátricas'
      : '[SIGILO CLÍNICO — ACESSO RESTRITO A HEALTH_SPECIALIST]',
    isolationProtocolLabel: inmate.healthAlerts?.infectiousRisk
      ? 'Isolamento Preventivo (Protocolo Alojamento)'
      : 'Alojamento Comum',
    allergyDisplayList: rawAllergies.map(formatOperationalAlertLabel).filter(Boolean),
    dietDisplayList: rawDiet.map(formatOperationalAlertLabel).filter(Boolean),
    screeningStatusLabel: INITIAL_SCREENING_STATUS_LABELS[screeningStatus],
    referralPriorityLabel: CLINICAL_REFERRAL_LABELS[referralPriority]
  };
}

export function redactInmateClinicalData(inmate: Inmate, callerRole: UserRole): Inmate {
  if (callerRole === 'HEALTH_SPECIALIST') {
    return inmate;
  }
  const rawWf = inmate.healthAlerts?.workFitness;
  const sanitizedWorkFitness: WorkFitnessProjection | undefined = rawWf
    ? {
        status: rawWf.status,
        ...(rawWf.functionalRestrictions ? { functionalRestrictions: rawWf.functionalRestrictions } : {}),
        ...(rawWf.evaluatedAt ? { evaluatedAt: rawWf.evaluatedAt } : {}),
        ...(rawWf.nextReviewAt ? { nextReviewAt: rawWf.nextReviewAt } : {}),
        evaluatedByRole: 'HEALTH_SPECIALIST',
        updatedAt: rawWf.updatedAt,
        ...(rawWf.historyCount !== undefined ? { historyCount: rawWf.historyCount } : {})
      }
    : undefined;
  const nextHealthAlerts = inmate.healthAlerts
    ? {
        ...inmate.healthAlerts,
        ...(sanitizedWorkFitness ? { workFitness: sanitizedWorkFitness } : {})
      }
    : undefined;
  if (nextHealthAlerts && !sanitizedWorkFitness) {
    delete nextHealthAlerts.workFitness;
  }

  return {
    ...inmate,
    ...(nextHealthAlerts ? { healthAlerts: nextHealthAlerts } : {}),
    health: {
      bloodType: '[Reservado a Saúde]',
      chronicDiseases: [],
      allergies: inmate.healthAlerts?.allergyFlags || [],
      dailyMedication: [],
      mentalHealthStatus: '[SIGILO CLÍNICO — ACESSO RESTRITO A HEALTH_SPECIALIST]',
      lastMedicalCheckup: inmate.health?.lastMedicalCheckup || '',
      dietaryRestrictions:
        (inmate.healthAlerts?.dietFlags || []).join(', ') || 'Comum'
    }
  };
}
