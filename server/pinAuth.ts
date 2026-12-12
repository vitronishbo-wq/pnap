import crypto from 'node:crypto';
import type { UserSecurityRecord } from '../src/types/pnap';
import { validatePinFormat } from '../src/utils/scopePolicy';

export const PIN_MAX_FAILED_ATTEMPTS = 5;
export const PIN_LOCKOUT_DURATION_MS = 15 * 60 * 1000;

export function hashOperationalPin(
  rawPin: string,
  nowIso = new Date().toISOString()
): UserSecurityRecord {
  const check = validatePinFormat(rawPin);
  if (!check.valid) {
    throw new Error(check.message || 'PIN operacional inválido.');
  }

  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(check.normalized, salt, 64).toString('hex');

  return {
    pinHash: derived,
    pinSalt: salt,
    pinLength: check.normalized.length,
    pinUpdatedAt: nowIso,
    failedAttempts: 0
  };
}

export function verifyOperationalPin(
  rawPin: string,
  security: UserSecurityRecord | undefined | null
): boolean {
  if (!security || !security.pinHash || !security.pinSalt) {
    return false;
  }
  const normalized = String(rawPin || '').trim();
  if (!/^\d{4,6}$/.test(normalized)) {
    return false;
  }
  try {
    const candidate = crypto.scryptSync(normalized, security.pinSalt, 64);
    const stored = Buffer.from(security.pinHash, 'hex');
    if (candidate.length !== stored.length) {
      return false;
    }
    return crypto.timingSafeEqual(candidate, stored);
  } catch {
    return false;
  }
}

export function isPinCurrentlyLocked(
  security: UserSecurityRecord | undefined | null,
  nowMs = Date.now()
): { locked: boolean; lockedUntil?: string; remainingSeconds?: number } {
  if (!security?.lockedUntil) {
    return { locked: false };
  }
  const untilMs = Date.parse(security.lockedUntil);
  if (!Number.isFinite(untilMs) || untilMs <= nowMs) {
    return { locked: false };
  }
  return {
    locked: true,
    lockedUntil: security.lockedUntil,
    remainingSeconds: Math.max(1, Math.ceil((untilMs - nowMs) / 1000))
  };
}
