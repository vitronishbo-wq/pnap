import { createHash } from 'node:crypto';

export type LogLevel = 'info' | 'warn' | 'error';

const REDACTED_KEY_PATTERN =
  /(fullName|fatherName|motherName|alias|otherNames|biNumber|idDocumentNumber|passport|nif|phone|email|residenceAddress|neighborhood|emergencyContact|visitorName|escortingOfficerName|clinicalDiagnosis|chronicDiseases|prescribedMedication|mentalHealthNotes|clinicalObservations|bloodType|bloodPressure|vitalSigns|personalFamilyHistory|infectiousScreeningResult|physicalMentalAnomalies|diagnosis|queixa|exameObjetivo|conduta|medicamento|injuryNotes|integrityNotes|observations|psychicState|actionNote|pinHash|offlinePinHash|offlinePinSalt|pin|password|secret|token|idToken|customToken|authorization|privateKey|apiKey|searchQuery|queryTerm)/i;

const OPERATION_ID_KEY_PATTERN = /^(operationId|lastOperationId|processedOperationIds|opId)$/i;

export function redactOperationId(opId?: string | null): string {
  const raw = typeof opId === 'string' ? opId.trim() : '';
  if (!raw) return '[NONE]';
  const digest = createHash('sha256').update(raw).digest('hex').slice(0, 12);
  return `op-sha:${digest}`;
}

export function maskUid(uid?: string | null): string {
  const raw = typeof uid === 'string' ? uid.trim() : '';
  if (!raw) return '[ANON]';
  if (raw.length <= 8) return `${raw.slice(0, 2)}***`;
  return `${raw.slice(0, 4)}***${raw.slice(-3)}`;
}

export function sanitizeTextForLog(value: string, maxLength = 300): string {
  if (!value) return '';
  const singleLine = value
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const scrubbed = singleLine
    // Redact raw operationId tokens (e.g. op-adm-..., op-ret-..., op-pend-...)
    .replace(/\bop-[a-zA-Z0-9_-]{4,}\b/g, '[REDACTED_OP]')
    // Redact emails
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[REDACTED_EMAIL]')
    // Redact Angolan BI patterns (9 digits + 2 letters + 3 digits)
    .replace(/\b\d{9}[A-Z]{2}\d{3}\b/gi, '[REDACTED_BI]')
    // Redact phone patterns (+244 9xx... or 9xxxxxxxx)
    .replace(/(?:\+?244[\s-]?)?9\d{2}[\s-]?\d{3}[\s-]?\d{3}\b/g, '[REDACTED_PHONE]')
    // Redact Bearer tokens if accidentally embedded
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED_TOKEN]');

  return scrubbed.length > maxLength ? `${scrubbed.slice(0, maxLength)}...` : scrubbed;
}

export function sanitizeErrorMessage(message?: string | null, fallback = 'Erro na operação PNAP.'): string {
  if (typeof message !== 'string' || !message.trim()) {
    return fallback;
  }
  return sanitizeTextForLog(message, 400);
}

export function redactLogPayload(input: unknown, depth = 0): unknown {
  if (input === null || input === undefined) return input;
  if (depth > 5) return '[TRUNCATED_DEPTH]';
  if (typeof input === 'string') return sanitizeTextForLog(input);
  if (typeof input === 'number' || typeof input === 'boolean') return input;
  if (input instanceof Error) {
    return {
      name: input.name,
      message: sanitizeErrorMessage(input.message)
    };
  }
  if (Array.isArray(input)) {
    return input.slice(0, 25).map((item) => redactLogPayload(item, depth + 1));
  }
  if (typeof input === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
      if (OPERATION_ID_KEY_PATTERN.test(k)) {
        if (Array.isArray(v)) {
          out[k] = v.slice(0, 10).map((item) =>
            typeof item === 'string' ? redactOperationId(item) : '[REDACTED_OP]'
          );
        } else if (typeof v === 'string') {
          out[k] = redactOperationId(v);
        } else {
          out[k] = '[REDACTED_OP]';
        }
        continue;
      }
      if (REDACTED_KEY_PATTERN.test(k)) {
        out[k] = '[REDACTED]';
        continue;
      }
      if (k === 'uid' || k === 'userId' || k === 'actorUid' || k === 'targetUid') {
        out[k] = typeof v === 'string' ? maskUid(v) : '[REDACTED]';
        continue;
      }
      out[k] = redactLogPayload(v, depth + 1);
    }
    return out;
  }
  return String(input);
}

export function sanitizeHttpErrorDetails(details: unknown): unknown {
  if (details === undefined || details === null) return undefined;
  return redactLogPayload(details, 0);
}

export function logStructured(
  level: LogLevel,
  event: string,
  meta?: Record<string, unknown>
): void {
  const payload = {
    timestamp: new Date().toISOString(),
    level,
    service: 'pnap-backend-api',
    event,
    ...(meta ? (redactLogPayload(meta) as Record<string, unknown>) : {})
  };
  const line = JSON.stringify(payload);
  if (level === 'error') {
    console.error(line);
  } else if (level === 'warn') {
    console.warn(line);
  } else {
    console.info(line);
  }
}
