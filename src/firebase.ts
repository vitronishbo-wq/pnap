import { initializeApp } from 'firebase/app';
import {
  connectAuthEmulator,
  getAuth,
  GoogleAuthProvider,
  multiFactor,
  reauthenticateWithPopup,
  signInWithCustomToken,
  signInWithPopup,
  signOut,
  type User
} from 'firebase/auth';
import {
  connectFirestoreEmulator,
  doc,
  getDoc,
  getDocFromServer,
  getFirestore
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import type { PnapUser, UserSecurityRecord } from './types/pnap';
import { sanitizePnapUserForClient } from './utils/scopePolicy';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

if (
  import.meta.env?.PROD !== true &&
  String(import.meta.env?.VITE_USE_FIREBASE_EMULATOR || '').trim().toLowerCase() === 'true'
) {
  const firestoreHostRaw =
    String(import.meta.env?.VITE_FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080').trim();
  const [fsHost, fsPortStr] = firestoreHostRaw.split(':');
  const fsPort = Number(fsPortStr) || 8080;
  const authHostRaw =
    String(import.meta.env?.VITE_FIREBASE_AUTH_EMULATOR_HOST || '127.0.0.1:9099').trim();
  const authUrl = authHostRaw.startsWith('http') ? authHostRaw : `http://${authHostRaw}`;
  try {
    connectFirestoreEmulator(db, fsHost || '127.0.0.1', fsPort);
    connectAuthEmulator(auth, authUrl, { disableWarnings: true });
  } catch {
    // Already connected during HMR/re-evaluation
  }
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write'
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email
        })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

export async function signInWithGoogle(): Promise<User> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const result = await signInWithPopup(auth, provider);
  return result.user;
}

export async function reauthenticateWithGoogle(): Promise<User> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'login' });
  if (!auth.currentUser) {
    const result = await signInWithPopup(auth, provider);
    return result.user;
  }
  const result = await reauthenticateWithPopup(auth.currentUser, provider);
  return result.user;
}

export async function signInWithFirebaseCustomToken(customToken: string): Promise<User> {
  const result = await signInWithCustomToken(auth, customToken);
  return result.user;
}

export function formatFirebaseAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  const msg = err instanceof Error ? err.message : '';

  const matchCode = code || (msg.match(/auth\/[a-z0-9-]+/i)?.[0] ?? '');

  switch (matchCode) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Sessão não iniciada. A janela de autenticação foi fechada.';
    case 'auth/popup-blocked':
      return 'Janela de autenticação bloqueada pelo navegador. Permita pop-ups para continuar.';
    case 'auth/network-request-failed':
      return 'Falha de ligação ao serviço de autenticação. Verifique a internet.';
    case 'auth/unauthorized-domain':
      return 'Domínio não autorizado para autenticação institucional.';
    case 'auth/user-mismatch':
    case 'auth/requires-recent-login':
      return 'Confirme a autenticação utilizando a mesma conta institucional ativa.';
    case 'auth/user-disabled':
      return 'Esta conta institucional encontra-se suspensa.';
    case 'auth/too-many-requests':
      return 'Demasiadas tentativas seguidas. Aguarde alguns instantes e tente novamente.';
    default:
      if (!msg || /firebase:/i.test(msg) || /auth\//i.test(msg)) {
        return 'Sessão não iniciada. Tente novamente.';
      }
      return msg;
  }
}

export function getEnrolledMfaInfo(user: User | null): { count: number; factors: Array<{ uid: string; factorId: string; displayName?: string | null }> } {
  if (!user) return { count: 0, factors: [] };
  try {
    const enrolled = multiFactor(user).enrolledFactors || [];
    return {
      count: enrolled.length,
      factors: enrolled.map((f) => ({
        uid: f.uid,
        factorId: f.factorId,
        displayName: f.displayName
      }))
    };
  } catch {
    return { count: 0, factors: [] };
  }
}

export async function signOutFirebase(): Promise<void> {
  await signOut(auth);
}

export async function getFirebaseIdToken(forceRefresh = false): Promise<string | null> {
  if (!auth.currentUser) return null;
  return auth.currentUser.getIdToken(forceRefresh);
}

export async function fetchAuthenticatedPnapUser(uid: string): Promise<PnapUser | null> {
  const path = `pnap_users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'pnap_users', uid));
    if (!snap.exists()) return null;
    return sanitizePnapUserForClient(
      snap.data() as PnapUser & { security?: UserSecurityRecord }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function checkAdminGateFirestore(uid: string): Promise<{
  hasAdminDoc: boolean;
  adminRole?: string;
  pnapUser: PnapUser | null;
}> {
  const adminPath = `pnap_admins/${uid}`;
  let hasAdminDoc = false;
  let adminRole: string | undefined;

  try {
    const adminSnap = await getDoc(doc(db, 'pnap_admins', uid));
    if (adminSnap.exists()) {
      hasAdminDoc = true;
      const data = adminSnap.data() as { role?: string };
      adminRole = data.role;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, adminPath);
  }

  const pnapUser = await fetchAuthenticatedPnapUser(uid);
  return {
    hasAdminDoc,
    adminRole,
    pnapUser
  };
}

