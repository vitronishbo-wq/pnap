import type {
  OfflineOperationSyncRecord,
  OfflineQueueMigrationStatus,
  OfflineSerializedMutationPayload,
  OperationIdempotencyType
} from '../types/pnap';

export const OFFLINE_QUEUE_STORAGE_PREFIX = 'pnap_offline_queue_v1::';
export const DEFAULT_OFFLINE_BACKOFF_BASE_MS = 2000;
export const DEFAULT_OFFLINE_BACKOFF_MAX_MS = 60_000;

export interface OfflineQueueStorageAdapter {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface ClassifiedOfflineSyncError {
  kind: 'TRANSIENT' | 'DEFINITIVE' | 'AUTH_PAUSED';
  httpStatus?: number;
  errorCode: string;
  message: string;
}

export interface OfflineQueueWarningSummary {
  hasWarning: boolean;
  pendingCount: number;
  failedCount: number;
  totalActionable: number;
  summaryText: string;
}

export interface OfflineResponseContractValidationResult {
  valid: boolean;
  code?: string;
  message?: string;
  admissionId?: string;
  inmateId?: string;
  referralId?: string;
  processId?: string;
}

export const LEGACY_QUEUE_RECOVERY_STEPS: string[] = [
  'Não limpe os dados de navegação nem encerre esta sessão antes de concluir a recuperação.',
  'Verifique se o navegador não está em modo privado restrito e clique em «Tentar Migrar Novamente».',
  'Se o bloqueio persistir, exporte a cópia JSON minimizada desta fila local e confira os operationId no Livro de Entrada / FUR.',
  'Apenas após confirmar a situação no sistema oficial (ou guardar o ficheiro exportado), autorize a libertação manual da fila legada.'
];

export function getBrowserLocalStorageAdapter(): OfflineQueueStorageAdapter | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Storage disabled / private browsing
  }
  return null;
}

export function buildOfflineQueueStorageKey(uid: string): string {
  return `${OFFLINE_QUEUE_STORAGE_PREFIX}${uid.trim()}`;
}

const BINARY_MEDIA_KEY_REGEX =
  /^(photoUrl|leftProfilePhotoUrl|rightProfilePhotoUrl|postHaircutPhotoUrl|distinguishingMarksPhotoUrl|avatarUrl|fingerprintRef|.*PhotoUrl|.*Biometric.*|.*Template.*|.*Signature.*|.*ImageData.*|.*PhotoData.*)$/i;

function isBinaryOrDataUrlString(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (/^data:/i.test(trimmed)) return true;
  if (
    trimmed.length > 256 &&
    /^[A-Za-z0-9+/=_-]+$/.test(trimmed.replace(/\s+/g, ''))
  ) {
    return true;
  }
  return false;
}

function sanitizeJsonValueForQueue(value: unknown, keyName?: string): unknown {
  if (value === null || value === undefined) return value;

  if (typeof value === 'string') {
    if (keyName === 'photoUrl') {
      return '';
    }
    if (keyName && BINARY_MEDIA_KEY_REGEX.test(keyName)) {
      return undefined;
    }
    if (isBinaryOrDataUrlString(value)) {
      return undefined;
    }
    return value;
  }

  if (typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }

  if (Array.isArray(value)) {
    return value
      .map((item) => sanitizeJsonValueForQueue(item))
      .filter((item) => item !== undefined);
  }

  if (typeof value === 'object') {
    const src = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(src)) {
      if (k === 'photoUrl') {
        out[k] = '';
        continue;
      }
      if (BINARY_MEDIA_KEY_REGEX.test(k)) {
        continue;
      }
      const sanitized = sanitizeJsonValueForQueue(v, k);
      if (sanitized !== undefined) {
        out[k] = sanitized;
      }
    }
    return out;
  }

  return undefined;
}

/**
 * Minimiza o payload antes de persistir na fila local (IndexedDB):
 * - Nunca persiste DataURLs, imagens de perfil, fotos de marcas, assinaturas ou templates biométricos.
 * - Preserva flags booleanas não-binárias (fingerprintCaptured, biometricsCaptured, etc.) e metadados operacionais necessários para replay/idempotência.
 */
export function minimizeOfflineMutationPayload(
  payload: OfflineSerializedMutationPayload
): OfflineSerializedMutationPayload {
  const cleanBody =
    (sanitizeJsonValueForQueue(payload.body || {}) as Record<string, unknown>) || {};
  return {
    kind: payload.kind,
    ...(payload.endpointContext
      ? {
          endpointContext: {
            ...(payload.endpointContext.admissionId
              ? { admissionId: String(payload.endpointContext.admissionId).trim() }
              : {}),
            ...(payload.endpointContext.pendencyId
              ? { pendencyId: String(payload.endpointContext.pendencyId).trim() }
              : {})
          }
        }
      : {}),
    body: cleanBody
  };
}

/**
 * Constrói um resumo operacional estritamente sem PII (nunca inclui nomes completos, B.I., filiação, contactos ou texto clínico).
 */
export function buildNonPiiOfflineSummaryLabel(
  operationType: OperationIdempotencyType | 'STAGE_ACTION',
  context?: {
    isReentry?: boolean;
    provinceId?: string;
    matricula?: string;
    orderRef?: string;
    pendencyCategory?: string;
    admissionId?: string;
  }
): string {
  const prov = context?.provinceId?.trim()
    ? context.provinceId.trim().toUpperCase()
    : '';
  switch (operationType) {
    case 'ADMIT_INMATE': {
      const base = context?.isReentry ? 'Reentrada FUR' : 'Admissão FUR';
      const suffix = context?.matricula?.trim() || prov;
      return suffix ? `${base} · ${suffix}` : base;
    }
    case 'RETURN_ORIGIN': {
      const ref = context?.orderRef?.trim() || prov;
      return ref ? `Devolução à Procedência · ${ref}` : 'Devolução à Procedência';
    }
    case 'JUVENILE_REFERRAL': {
      return prov
        ? `Encaminhamento Jurisdicional (<16) · ${prov}`
        : 'Encaminhamento Jurisdicional (<16)';
    }
    case 'RESOLVE_PENDENCY': {
      const cat = context?.pendencyCategory?.trim() || 'FUR';
      const admRef = context?.admissionId?.trim() || context?.matricula?.trim();
      return admRef ? `Pendência (${cat}) · ${admRef}` : `Pendência (${cat})`;
    }
    default:
      return 'Operação Offline PNAP';
  }
}

/**
 * Sanitiza rótulos pré-existentes (ex.: registos legados migrados) removendo trechos entre parênteses (onde havia nomes) e números de BI/contactos.
 */
export function sanitizeOfflineSyncSummaryLabel(
  operationType: OperationIdempotencyType | 'STAGE_ACTION',
  rawLabel?: string
): string {
  if (!rawLabel) {
    return buildNonPiiOfflineSummaryLabel(operationType);
  }
  const stripped = rawLabel
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\([^)]*\)/g, '') // Remove nomes entre parênteses (ex.: "Admissão · MAT (Nome Completo)")
    .replace(/\b\d{6,}[A-Z]{0,3}\d*\b/gi, '[DOC]')
    .replace(/\s+·\s*$/g, '')
    .trim();

  // Encaminhamento legado continha "Encaminhamento <16 · Nome Completo" -> reduzir para resumo sem nome
  if (operationType === 'JUVENILE_REFERRAL' && /^Encaminhamento\s+<16\s*·/i.test(stripped)) {
    return buildNonPiiOfflineSummaryLabel('JUVENILE_REFERRAL');
  }

  const bounded = stripped.slice(0, 72).trim();
  return bounded || buildNonPiiOfflineSummaryLabel(operationType);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function collectReturnedOperationIds(
  response: Record<string, unknown>,
  extraEndpointPendencyId?: string
): string[] {
  const found = new Set<string>();
  const addIfString = (v: unknown) => {
    if (typeof v === 'string' && v.trim()) found.add(v.trim());
  };

  addIfString(response.operationId);

  if (isPlainObject(response.admission)) {
    const adm = response.admission;
    addIfString(adm.operationId);
    addIfString(adm.lastOperationId);
    if (Array.isArray(adm.processedOperationIds)) {
      adm.processedOperationIds.forEach(addIfString);
    }
    if (
      Array.isArray(adm.pendingDocumentations) &&
      extraEndpointPendencyId
    ) {
      const matched = adm.pendingDocumentations.find(
        (p) =>
          isPlainObject(p) &&
          (p.pendencyId === extraEndpointPendencyId || p.category === extraEndpointPendencyId)
      );
      if (isPlainObject(matched)) {
        addIfString(matched.operationId);
      }
    }
  }

  if (isPlainObject(response.inmate)) {
    const inm = response.inmate;
    addIfString(inm.lastOperationId);
    if (Array.isArray(inm.processedOperationIds)) {
      inm.processedOperationIds.forEach(addIfString);
    }
  }

  if (isPlainObject(response.process)) {
    const proc = response.process;
    addIfString(proc.lastOperationId);
    if (Array.isArray(proc.processedOperationIds)) {
      proc.processedOperationIds.forEach(addIfString);
    }
  }

  if (isPlainObject(response.referral)) {
    addIfString(response.referral.operationId);
  }

  return Array.from(found);
}

/**
 * Contrato estrito de confirmação por tipo de mutação PNAP.
 * Nunca aceita HTTP 2xx vazio, HTML, JSON incompleto/incompatível ou sem correspondência do registo/operationId.
 */
export function validateOfflineMutationResponseContract(
  kind: OfflineSerializedMutationPayload['kind'],
  expectedOperationId: string,
  rawResponse: unknown,
  endpointContext?: OfflineSerializedMutationPayload['endpointContext']
): OfflineResponseContractValidationResult {
  const expectedOp = expectedOperationId.trim();
  if (!expectedOp) {
    return {
      valid: false,
      code: 'INVALID_OPERATION_CONTEXT',
      message: 'operationId esperado em falta para validar confirmação do servidor.'
    };
  }

  if (!isPlainObject(rawResponse)) {
    return {
      valid: false,
      code: 'INVALID_SERVER_CONFIRMATION',
      message: 'Resposta do servidor inválida ou não estruturada (JSON esperado).'
    };
  }

  if (rawResponse.success !== true) {
    return {
      valid: false,
      code: 'INVALID_SERVER_CONFIRMATION',
      message: 'Servidor não confirmou semanticamente a conclusão da operação (success !== true).'
    };
  }

  // Verificar correspondência explícita de operationId se o servidor devolveu operação ou lista processada
  if (
    typeof rawResponse.operationId === 'string' &&
    rawResponse.operationId.trim() &&
    rawResponse.operationId.trim() !== expectedOp
  ) {
    return {
      valid: false,
      code: 'OPERATION_CONFIRMATION_MISMATCH',
      message: 'Confirmação do servidor devolveu um operationId distinto da operação enviada.'
    };
  }

  const returnedOpIds = collectReturnedOperationIds(
    rawResponse,
    endpointContext?.pendencyId
  );
  if (returnedOpIds.length > 0 && !returnedOpIds.includes(expectedOp)) {
    return {
      valid: false,
      code: 'OPERATION_CONFIRMATION_MISMATCH',
      message: 'O registo devolvido pelo servidor não referencia o operationId desta mutação.'
    };
  }

  switch (kind) {
    case 'ADMIT_INMATE': {
      const inmate = isPlainObject(rawResponse.inmate) ? rawResponse.inmate : null;
      const admission = isPlainObject(rawResponse.admission) ? rawResponse.admission : null;
      const proc = isPlainObject(rawResponse.process) ? rawResponse.process : null;
      const inmateId = typeof inmate?.inmateId === 'string' ? inmate.inmateId.trim() : '';
      const admissionId =
        typeof admission?.admissionId === 'string' ? admission.admissionId.trim() : '';
      const processId = typeof proc?.processId === 'string' ? proc.processId.trim() : '';

      if (!inmate || !inmateId || !admission || !admissionId || !proc || !processId) {
        return {
          valid: false,
          code: 'INCOMPLETE_ADMISSION_CONFIRMATION',
          message:
            'Resposta 2xx incompleta para ADMIT_INMATE: referências de FUR, internamento ou processo ausentes.'
        };
      }
      if (
        typeof admission.inmateId === 'string' &&
        admission.inmateId.trim() &&
        admission.inmateId.trim() !== inmateId
      ) {
        return {
          valid: false,
          code: 'INCONSISTENT_ADMISSION_CONFIRMATION',
          message: 'Confirmação inconsistente: admission.inmateId não corresponde a inmate.inmateId.'
        };
      }
      if (!returnedOpIds.includes(expectedOp)) {
        return {
          valid: false,
          code: 'MISSING_OPERATION_CORRESPONDENCE',
          message:
            'Confirmação ADMIT_INMATE sem correspondência rastreável do operationId no registo persistido.'
        };
      }
      return {
        valid: true,
        inmateId,
        admissionId,
        processId
      };
    }

    case 'RETURN_ORIGIN': {
      const admission = isPlainObject(rawResponse.admission) ? rawResponse.admission : null;
      const admissionId =
        typeof admission?.admissionId === 'string' ? admission.admissionId.trim() : '';
      const integrity =
        admission && isPlainObject(admission.integrityCheck) ? admission.integrityCheck : null;
      if (
        !admission ||
        !admissionId ||
        admission.stage !== 'DEVOLVIDO_PROCEDENCIA' ||
        integrity?.returnedToOrigin !== true
      ) {
        return {
          valid: false,
          code: 'INCOMPLETE_RETURN_ORIGIN_CONFIRMATION',
          message:
            'Resposta 2xx incompatível para RETURN_ORIGIN: confirmação de devolução à procedência ausente.'
        };
      }
      if (!returnedOpIds.includes(expectedOp)) {
        return {
          valid: false,
          code: 'MISSING_OPERATION_CORRESPONDENCE',
          message:
            'Confirmação RETURN_ORIGIN sem correspondência do operationId no registo persistido.'
        };
      }
      return { valid: true, admissionId };
    }

    case 'JUVENILE_REFERRAL': {
      const admission = isPlainObject(rawResponse.admission) ? rawResponse.admission : null;
      const referral = isPlainObject(rawResponse.referral) ? rawResponse.referral : null;
      const admissionId =
        typeof admission?.admissionId === 'string' ? admission.admissionId.trim() : '';
      const referralId =
        typeof referral?.referralId === 'string' ? referral.referralId.trim() : '';
      if (
        !admission ||
        !admissionId ||
        admission.stage !== 'DEVOLVIDO_PROCEDENCIA' ||
        !referral ||
        !referralId ||
        referral.status !== 'ENCAMINHAMENTO_JURISDICIONAL_REGISTADO'
      ) {
        return {
          valid: false,
          code: 'INCOMPLETE_JUVENILE_REFERRAL_CONFIRMATION',
          message:
            'Resposta 2xx incompatível para JUVENILE_REFERRAL: guia de encaminhamento ou estágio ausente.'
        };
      }
      if (!returnedOpIds.includes(expectedOp)) {
        return {
          valid: false,
          code: 'MISSING_OPERATION_CORRESPONDENCE',
          message:
            'Confirmação JUVENILE_REFERRAL sem correspondência do operationId no registo persistido.'
        };
      }
      return { valid: true, admissionId, referralId };
    }

    case 'RESOLVE_PENDENCY': {
      const admission = isPlainObject(rawResponse.admission) ? rawResponse.admission : null;
      const inmate = isPlainObject(rawResponse.inmate) ? rawResponse.inmate : null;
      const admissionId =
        typeof admission?.admissionId === 'string' ? admission.admissionId.trim() : '';
      const inmateId = typeof inmate?.inmateId === 'string' ? inmate.inmateId.trim() : '';
      if (!admission || !admissionId || !inmate || !inmateId) {
        return {
          valid: false,
          code: 'INCOMPLETE_PENDENCY_CONFIRMATION',
          message:
            'Resposta 2xx incompatível para RESOLVE_PENDENCY: internamento ou FUR ausente.'
        };
      }
      if (
        endpointContext?.admissionId &&
        admissionId !== endpointContext.admissionId.trim()
      ) {
        return {
          valid: false,
          code: 'PENDENCY_ADMISSION_MISMATCH',
          message: 'Confirmação RESOLVE_PENDENCY refere um admissionId diferente do esperado.'
        };
      }
      if (
        endpointContext?.pendencyId &&
        Array.isArray(admission.pendingDocumentations)
      ) {
        const targetPend = endpointContext.pendencyId.trim();
        const foundPend = admission.pendingDocumentations.find(
          (p) =>
            isPlainObject(p) &&
            (p.pendencyId === targetPend || p.category === targetPend)
        );
        if (!isPlainObject(foundPend) || foundPend.status !== 'RESOLVIDA') {
          return {
            valid: false,
            code: 'PENDENCY_NOT_CONFIRMED_RESOLVED',
            message:
              'Servidor devolveu 2xx sem confirmar o estado RESOLVIDA para a pendência alvo.'
          };
        }
      }
      if (!returnedOpIds.includes(expectedOp)) {
        return {
          valid: false,
          code: 'MISSING_OPERATION_CORRESPONDENCE',
          message:
            'Confirmação RESOLVE_PENDENCY sem correspondência do operationId no registo persistido.'
        };
      }
      return { valid: true, admissionId, inmateId };
    }
  }
}

export function validateLegacyQueueMigrationPayload(
  uid: string,
  rawJson: string
):
  | { ok: true; actionableRecords: OfflineOperationSyncRecord[]; totalLegacyItems: number }
  | { ok: false; code: string; message: string; blockedOperationIds: string[] } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return {
      ok: false,
      code: 'LEGACY_QUEUE_CORRUPT_JSON',
      message:
        'A fila legada em localStorage contém JSON inválido e foi bloqueada sem remoção automática para evitar perda silenciosa.',
      blockedOperationIds: []
    };
  }

  if (!Array.isArray(parsed)) {
    return {
      ok: false,
      code: 'LEGACY_QUEUE_INVALID_SCHEMA',
      message:
        'A estrutura da fila legada em localStorage não é uma lista válida; migração bloqueada com dados preservados.',
      blockedOperationIds: []
    };
  }

  const actionableRecords: OfflineOperationSyncRecord[] = [];
  const blockedOpIds: string[] = [];

  for (const item of parsed) {
    if (!isPlainObject(item) || typeof item.operationId !== 'string' || !item.operationId.trim()) {
      return {
        ok: false,
        code: 'LEGACY_QUEUE_INVALID_ITEM',
        message:
          'Um item da fila legada em localStorage está incompleto ou sem operationId válido.',
        blockedOperationIds: blockedOpIds
      };
    }
    const opId = item.operationId.trim();
    if (typeof item.uid !== 'string' || item.uid.trim() !== uid) {
      blockedOpIds.push(opId);
      return {
        ok: false,
        code: 'LEGACY_QUEUE_UID_MISMATCH',
        message:
          'A fila legada contém um registo com UID incompatível com a sessão atual; migração bloqueada por segurança.',
        blockedOperationIds: blockedOpIds
      };
    }

    const rec = item as unknown as OfflineOperationSyncRecord;
    if (rec.syncStatus === 'PENDING_SYNC' || rec.syncStatus === 'SYNC_FAILED') {
      blockedOpIds.push(opId);
      actionableRecords.push({
        ...rec,
        summaryLabel: sanitizeOfflineSyncSummaryLabel(rec.operationType, rec.summaryLabel),
        ...(rec.requestPayload
          ? { requestPayload: minimizeOfflineMutationPayload(rec.requestPayload) }
          : {})
      });
    }
  }

  return {
    ok: true,
    actionableRecords,
    totalLegacyItems: parsed.length
  };
}

export function buildBlockedMigrationStatus(params: {
  uid: string;
  code: string;
  message: string;
  legacyKey: string;
  legacyItemCount?: number;
  blockedOperationIds?: string[];
}): OfflineQueueMigrationStatus {
  return {
    uid: params.uid,
    state: 'BLOCKED',
    code: params.code,
    message: params.message,
    legacyKey: params.legacyKey,
    ...(params.legacyItemCount !== undefined ? { legacyItemCount: params.legacyItemCount } : {}),
    ...(params.blockedOperationIds?.length
      ? { blockedOperationIds: params.blockedOperationIds }
      : {}),
    recoverySteps: [...LEGACY_QUEUE_RECOVERY_STEPS],
    updatedAt: new Date().toISOString()
  };
}

export function classifyOfflineSyncError(err: unknown): ClassifiedOfflineSyncError {
  const errObj =
    typeof err === 'object' && err !== null ? (err as Record<string, unknown>) : null;
  const rawStatus =
    errObj && typeof errObj.status === 'number' && Number.isFinite(errObj.status)
      ? errObj.status
      : undefined;
  const rawCode =
    errObj && typeof errObj.code === 'string' && errObj.code.trim()
      ? errObj.code.trim()
      : '';
  const rawMsg =
    err instanceof Error && err.message
      ? err.message
      : errObj && typeof errObj.message === 'string'
      ? errObj.message
      : 'Erro de sincronização com o servidor PNAP.';

  const normalizedCode = rawCode || (rawMsg.match(/auth\/[a-z0-9-]+/i)?.[0] ?? '');

  // Network hiccup while Firebase Auth attempts getIdToken(true) must remain transient, not lock session.
  if (normalizedCode === 'auth/network-request-failed') {
    return {
      kind: 'TRANSIENT',
      httpStatus: 503,
      errorCode: 'AUTH_NETWORK_ERROR',
      message: 'Sem ligação ao serviço de autenticação. A aguardar recuperação de rede.'
    };
  }

  // Expired / missing / revoked auth session -> pause queue cleanly without marking SYNC_FAILED.
  if (
    rawStatus === 401 ||
    normalizedCode === 'FIREBASE_AUTH_REQUIRED' ||
    normalizedCode === 'UNAUTHORIZED' ||
    normalizedCode === 'TOKEN_EXPIRED' ||
    normalizedCode === 'TOKEN_REVOKED' ||
    normalizedCode === 'auth/user-token-expired' ||
    normalizedCode === 'auth/invalid-user-token' ||
    normalizedCode === 'auth/id-token-expired' ||
    normalizedCode === 'auth/id-token-revoked' ||
    normalizedCode === 'auth/user-disabled' ||
    normalizedCode === 'auth/requires-recent-login'
  ) {
    return {
      kind: 'AUTH_PAUSED',
      httpStatus: rawStatus ?? 401,
      errorCode: normalizedCode || 'FIREBASE_AUTH_REQUIRED',
      message:
        rawMsg ||
        'Sessão expirada. Reautentique-se ou desbloqueie com PIN para retomar a sincronização.'
    };
  }

  // Transient transport / cold-start / captive-portal HTML / rate-limit errors -> stay PENDING_SYNC with backoff.
  const isNetworkTypeError =
    err instanceof TypeError &&
    /fetch|network|offline|load failed|connection/i.test(err.message || '');
  if (
    normalizedCode === 'NETWORK_ERROR' ||
    normalizedCode === 'REQUEST_TIMEOUT' ||
    normalizedCode === 'INVALID_SERVER_RESPONSE' ||
    normalizedCode === 'VITE_API_BASE_URL_NOT_CONFIGURED' ||
    rawStatus === 408 ||
    rawStatus === 429 ||
    rawStatus === 502 ||
    rawStatus === 503 ||
    rawStatus === 504 ||
    isNetworkTypeError
  ) {
    return {
      kind: 'TRANSIENT',
      ...(rawStatus !== undefined ? { httpStatus: rawStatus } : {}),
      errorCode: normalizedCode || (rawStatus ? `HTTP_${rawStatus}` : 'NETWORK_ERROR'),
      message: rawMsg
    };
  }

  // Definitive rejections (400, 403, 404, 409, 422, schema confirmation mismatches, etc.) -> actionable SYNC_FAILED.
  return {
    kind: 'DEFINITIVE',
    ...(rawStatus !== undefined ? { httpStatus: rawStatus } : {}),
    errorCode: normalizedCode || (rawStatus ? `HTTP_${rawStatus}` : 'SYNC_REJECTED'),
    message: rawMsg
  };
}

export function computeOfflineRetryDelayMs(
  attempts: number,
  options?: {
    baseMs?: number;
    maxMs?: number;
    jitterRatio?: number;
    randomFn?: () => number;
  }
): number {
  const baseMs = Math.max(250, options?.baseMs ?? DEFAULT_OFFLINE_BACKOFF_BASE_MS);
  const maxMs = Math.max(baseMs, options?.maxMs ?? DEFAULT_OFFLINE_BACKOFF_MAX_MS);
  const jitterRatio = Math.min(0.5, Math.max(0, options?.jitterRatio ?? 0.1));
  const randomFn = options?.randomFn ?? Math.random;

  const exponent = Math.max(0, Math.min(16, Math.floor(attempts) - 1));
  const raw = Math.min(maxMs, baseMs * Math.pow(2, exponent));
  const jitter = Math.round(raw * jitterRatio * randomFn());
  return Math.min(maxMs, raw + jitter);
}

export function summarizeOfflineQueueForSessionGuard(
  records: OfflineOperationSyncRecord[]
): OfflineQueueWarningSummary {
  let pendingCount = 0;
  let failedCount = 0;
  for (const rec of records) {
    if (rec.syncStatus === 'PENDING_SYNC') pendingCount += 1;
    else if (rec.syncStatus === 'SYNC_FAILED') failedCount += 1;
  }
  const totalActionable = pendingCount + failedCount;
  if (totalActionable === 0) {
    return {
      hasWarning: false,
      pendingCount: 0,
      failedCount: 0,
      totalActionable: 0,
      summaryText: ''
    };
  }
  const parts: string[] = [];
  if (pendingCount > 0) {
    parts.push(
      `${pendingCount} ${pendingCount === 1 ? 'operação pendente de envio' : 'operações pendentes de envio'}`
    );
  }
  if (failedCount > 0) {
    parts.push(
      `${failedCount} ${failedCount === 1 ? 'operação com erro/conflito' : 'operações com erro/conflito'}`
    );
  }
  return {
    hasWarning: true,
    pendingCount,
    failedCount,
    totalActionable,
    summaryText: `Existem ${parts.join(' e ')} na sua fila offline.`
  };
}
