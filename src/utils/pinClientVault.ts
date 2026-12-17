import type {
  HierarchyScopeLevel,
  PnapUser,
  ScopeInheritanceMode,
  UserRole
} from '../types/pnap';
import { cleanScopeIdArray, resolveScopeEnvelope, validatePinFormat } from './scopePolicy';
import { isApiConfigured } from '../services/apiClient';

export interface BoundOfficerVaultProfile {
  uid: string;
  email: string;
  fullName: string;
  rank: string;
  badgeNumber: string;
  role: UserRole;
  assignedProvinceId: string;
  assignedEstablishmentId?: string;
  assignedPavilionIds: string[];
  assignedBlockIds: string[];
  assignedCellIds: string[];
  scopeInheritanceMode: ScopeInheritanceMode;
  hierarchyLevel: HierarchyScopeLevel;
  hierarchyLevelLabel: string;
  pinLength: number;
  offlinePinHash?: string;
  offlinePinSalt?: string;
  offlineFailedAttempts?: number;
  offlineLockedUntil?: string;
  isDemoBinding?: boolean;
  expiresAt?: string;
  updatedAt: string;
}

const VAULT_STORAGE_KEY = 'pnap_device_bound_profile_v1';
const PIN_MAX_OFFLINE_ATTEMPTS = 5;
const PIN_LOCKOUT_MS = 15 * 60 * 1000;

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim();
  const out = new Uint8Array(Math.floor(clean.length / 2));
  for (let i = 0; i < out.length; i += 1) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16) || 0;
  }
  return out;
}

export async function hashPinForOfflineVault(
  uid: string,
  pin: string
): Promise<{ hash: string; salt: string; pinLength: number }> {
  const fmt = validatePinFormat(pin);
  if (!fmt.valid) {
    throw new Error(fmt.message || 'PIN inválido.');
  }
  const saltBytes = new Uint8Array(16);
  crypto.getRandomValues(saltBytes);
  const salt = bytesToHex(saltBytes);

  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(`${uid}:${fmt.normalized}`),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations: 120_000,
      hash: 'SHA-256'
    },
    keyMaterial,
    256
  );
  return {
    hash: bytesToHex(new Uint8Array(derivedBits)),
    salt,
    pinLength: fmt.normalized.length
  };
}

export async function verifyPinAgainstOfflineVault(
  profile: BoundOfficerVaultProfile,
  pin: string
): Promise<{ verified: boolean; lockedUntil?: string; remainingAttempts?: number; error?: string }> {
  if (!profile.offlinePinHash || !profile.offlinePinSalt) {
    return { verified: false, error: 'PIN local ainda não configurado neste terminal.' };
  }
  if (profile.offlineLockedUntil && new Date(profile.offlineLockedUntil).getTime() > Date.now()) {
    return {
      verified: false,
      lockedUntil: profile.offlineLockedUntil,
      error: 'Terminal temporariamente bloqueado após tentativas inválidas.'
    };
  }
  const fmt = validatePinFormat(pin);
  if (!fmt.valid) {
    return { verified: false, error: fmt.message || 'Formato de PIN inválido.' };
  }

  const enc = new TextEncoder();
  const saltBytes = hexToBytes(profile.offlinePinSalt);
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(`${profile.uid}:${fmt.normalized}`),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes as BufferSource,
      iterations: 120_000,
      hash: 'SHA-256'
    },
    keyMaterial,
    256
  );
  const candidateHex = bytesToHex(new Uint8Array(derivedBits));
  const expectedHex = profile.offlinePinHash;

  let diff = candidateHex.length ^ expectedHex.length;
  const maxLen = Math.max(candidateHex.length, expectedHex.length);
  for (let i = 0; i < maxLen; i += 1) {
    diff |= (candidateHex.charCodeAt(i) || 0) ^ (expectedHex.charCodeAt(i) || 0);
  }

  if (diff === 0) {
    saveBoundOfficerProfile({
      ...profile,
      offlineFailedAttempts: 0,
      offlineLockedUntil: undefined,
      updatedAt: new Date().toISOString()
    });
    return { verified: true };
  }

  const failed = (profile.offlineFailedAttempts || 0) + 1;
  const locked = failed >= PIN_MAX_OFFLINE_ATTEMPTS;
  const lockedUntil = locked ? new Date(Date.now() + PIN_LOCKOUT_MS).toISOString() : undefined;
  saveBoundOfficerProfile({
    ...profile,
    offlineFailedAttempts: failed,
    offlineLockedUntil: lockedUntil,
    updatedAt: new Date().toISOString()
  });

  return {
    verified: false,
    ...(lockedUntil ? { lockedUntil } : {}),
    remainingAttempts: Math.max(0, PIN_MAX_OFFLINE_ATTEMPTS - failed),
    error: locked
      ? 'PIN bloqueado por 15 minutos após 5 tentativas incorretas.'
      : `PIN incorreto. Restam ${Math.max(0, PIN_MAX_OFFLINE_ATTEMPTS - failed)} tentativa(s).`
  };
}

export function loadBoundOfficerProfile(): BoundOfficerVaultProfile | null {
  try {
    const raw = window.localStorage.getItem(VAULT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as BoundOfficerVaultProfile;
    if (!parsed || !parsed.uid || !parsed.role) return null;
    if (parsed.expiresAt && new Date(parsed.expiresAt).getTime() <= Date.now()) {
      clearBoundOfficerProfile();
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveBoundOfficerProfile(profile: BoundOfficerVaultProfile): void {
  try {
    window.localStorage.setItem(VAULT_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // ignore storage quota failures
  }
}

export function clearBoundOfficerProfile(): void {
  try {
    window.localStorage.removeItem(VAULT_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function buildBoundProfileFromPnapUser(
  user: PnapUser,
  options?: {
    pinLength?: number;
    offlinePinHash?: string;
    offlinePinSalt?: string;
    isDemoBinding?: boolean;
  }
): BoundOfficerVaultProfile {
  const existing = loadBoundOfficerProfile();
  const sameUser = existing && existing.uid === user.uid ? existing : null;
  const env = resolveScopeEnvelope(user);
  const apiActive = isApiConfigured();

  return {
    uid: user.uid,
    email: user.profile.email || '',
    fullName: user.profile.fullName,
    rank: user.profile.rank,
    badgeNumber: user.profile.badgeNumber,
    role: user.assignments.role,
    assignedProvinceId: env.assignedProvinceId,
    ...(env.assignedEstablishmentId ? { assignedEstablishmentId: env.assignedEstablishmentId } : {}),
    assignedPavilionIds: cleanScopeIdArray(user.assignments.assignedPavilionIds),
    assignedBlockIds: cleanScopeIdArray(user.assignments.assignedBlockIds),
    assignedCellIds: cleanScopeIdArray(user.assignments.assignedCellIds),
    scopeInheritanceMode: env.inheritanceMode,
    hierarchyLevel: env.level,
    hierarchyLevelLabel: env.levelLabel,
    pinLength: options?.pinLength ?? user.pinStatus?.pinLength ?? sameUser?.pinLength ?? 6,
    ...(!apiActive && (options?.offlinePinHash || sameUser?.offlinePinHash) ? {
      offlinePinHash: options?.offlinePinHash || sameUser?.offlinePinHash,
      offlinePinSalt: options?.offlinePinSalt || sameUser?.offlinePinSalt
    } : {}),
    ...(typeof options?.isDemoBinding === 'boolean'
      ? { isDemoBinding: options.isDemoBinding }
      : sameUser?.isDemoBinding
      ? { isDemoBinding: true }
      : {}),
    expiresAt: new Date(Date.now() + 12 * 3600 * 1000).toISOString(),
    updatedAt: new Date().toISOString()
  };
}
