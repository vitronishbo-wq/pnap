import test from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { DecodedIdToken } from 'firebase-admin/auth';
import type { Firestore } from 'firebase-admin/firestore';
import { isEvaluationModeEnabled } from '../../src/utils/envGuard';
import {
  isRecentAuthentication,
  validateAdminSecondFactorProof
} from '../adminAuth';
import { hashOperationalPin } from '../pinAuth';
import { createApp } from '../../server';
import { generatePnapOperationalBrief } from '../geminiService';
import type { PnapUser, UserSecurityRecord } from '../../src/types/pnap';

function makeDecodedToken(overrides: Partial<DecodedIdToken> = {}): DecodedIdToken {
  const now = Math.floor(Date.now() / 1000);
  return {
    aud: 'pnap-test',
    auth_time: now - 30,
    exp: now + 3600,
    firebase: {
      identities: {},
      sign_in_provider: 'google.com'
    },
    iat: now - 30,
    iss: 'https://securetoken.google.com/pnap-test',
    sub: 'uid-admin-1',
    uid: 'uid-admin-1',
    email: 'admin@pnap.gov.ao',
    email_verified: true,
    ...overrides
  } as DecodedIdToken;
}

function makeAdminUser(security?: UserSecurityRecord): PnapUser & { security?: UserSecurityRecord } {
  return {
    uid: 'uid-admin-1',
    profile: {
      uid: 'uid-admin-1',
      fullName: 'Administrador Central Teste',
      email: 'admin@pnap.gov.ao',
      status: 'active',
      badgeNumber: 'ADM-001',
      rank: 'Diretor Geral',
      phone: '923000000'
    },
    assignments: {
      role: 'CENTRAL_ADMIN',
      assignedProvinceId: 'all',
      permissions: []
    },
    ...(security ? { security } : {})
  };
}

function createFakeFirestoreForAuthTests(
  userDoc: PnapUser & { security?: UserSecurityRecord }
): Firestore {
  const store: Record<string, Record<string, unknown>> = {
    pnap_users: {
      [userDoc.uid]: userDoc
    },
    pnap_admins: {
      [userDoc.uid]: {
        uid: userDoc.uid,
        email: userDoc.profile.email,
        role: 'CENTRAL_ADMIN'
      }
    }
  };

  return {
    collection(colName: string) {
      return {
        doc(docId: string) {
          return {
            async get() {
              const data = store[colName]?.[docId];
              return {
                exists: Boolean(data),
                data: () => data
              };
            },
            async set(payload: Record<string, unknown>, opts?: { merge?: boolean }) {
              if (!store[colName]) store[colName] = {};
              if (opts?.merge && store[colName][docId]) {
                store[colName][docId] = {
                  ...(store[colName][docId] as Record<string, unknown>),
                  ...payload
                };
              } else {
                store[colName][docId] = payload;
              }
            }
          };
        }
      };
    }
  } as unknown as Firestore;
}

async function startTestServer(app: ReturnType<typeof createApp>): Promise<{ server: Server; port: number }> {
  return new Promise((resolve, reject) => {
    const server = app.listen(0, '127.0.0.1');
    server.once('listening', () => {
      resolve({ server, port: (server.address() as AddressInfo).port });
    });
    server.once('error', reject);
  });
}

test('Onda 1.1: isEvaluationModeEnabled() permanece ativa por omissão e só desativa com "false" explícito', () => {
  assert.equal(isEvaluationModeEnabled(), true);
  assert.equal(isEvaluationModeEnabled(undefined), true);
  assert.equal(isEvaluationModeEnabled(null), true);
  assert.equal(isEvaluationModeEnabled(''), true);
  assert.equal(isEvaluationModeEnabled('   '), true);
  assert.equal(isEvaluationModeEnabled('true'), true);
  assert.equal(isEvaluationModeEnabled(' TRUE '), true);
  assert.equal(isEvaluationModeEnabled('false'), false);
  assert.equal(isEvaluationModeEnabled('FALSE'), false);
  assert.equal(isEvaluationModeEnabled(' false '), false);
});

test('Onda 1.2: isRecentAuthentication rejeita tokens com auth_time > 15 min e rejeita nowSeconds inválido', () => {
  const nowSeconds = Math.floor(Date.now() / 1000);

  const freshToken = makeDecodedToken({ auth_time: nowSeconds - 120 });
  assert.equal(isRecentAuthentication(freshToken, nowSeconds, 900), true);

  const boundaryToken = makeDecodedToken({ auth_time: nowSeconds - 900 });
  assert.equal(isRecentAuthentication(boundaryToken, nowSeconds, 900), true);

  const expiredToken = makeDecodedToken({ auth_time: nowSeconds - 901 });
  assert.equal(isRecentAuthentication(expiredToken, nowSeconds, 900), false);

  const staleHourToken = makeDecodedToken({ auth_time: nowSeconds - 3600 });
  assert.equal(isRecentAuthentication(staleHourToken, nowSeconds, 900), false);

  // Regressão: passar 900 como nowSeconds (bug anterior) nunca pode validar token Unix real
  assert.equal(isRecentAuthentication(staleHourToken, 15 * 60, 900), false);
});

test('Onda 1.2 (HTTP): POST /api/pnap/auth/pin/setup bloqueia redefinição sem currentPin quando auth_time > 15 min', async () => {
  const nowSeconds = Math.floor(Date.now() / 1000);
  const userWithPin = makeAdminUser(hashOperationalPin('1234', new Date().toISOString()));
  const fakeDb = createFakeFirestoreForAuthTests(userWithPin);
  const staleDecoded = makeDecodedToken({ auth_time: nowSeconds - 1800 });

  const app = createApp({
    getDb: () => fakeDb,
    getVerifier: () => ({
      verifyIdToken: async () => staleDecoded
    }),
    getUserDirectory: () => ({
      getPnapUserByUid: async (uid) => (uid === userWithPin.uid ? userWithPin : null)
    }),
    writeAuditLog: async () => undefined,
    checkFirestore: async () => ({ connected: true, collectionsCount: 2 }),
    getAllowedOrigins: () => ['http://localhost:3000'],
    getMasterAdminEmails: () => ['admin@pnap.gov.ao']
  });

  const { server, port } = await startTestServer(app);
  try {
    const res = await fetch(`http://127.0.0.1:${port}/api/pnap/auth/pin/setup`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer fake-token',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ pin: '5678' })
    });

    assert.equal(res.status, 403);
    const body = (await res.json()) as { error?: string };
    assert.equal(body.error, 'CURRENT_PIN_OR_REAUTH_REQUIRED');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('Onda 1.3: WEBAUTHN_PASSKEY rejeita payload apenas com credentialId sem prova criptográfica', async () => {
  const nowSeconds = Math.floor(Date.now() / 1000);
  const freshDecoded = makeDecodedToken({ auth_time: nowSeconds - 10 });

  const unitCheck = validateAdminSecondFactorProof({
    verificationMethod: 'WEBAUTHN_PASSKEY',
    decoded: freshDecoded,
    credentialId: 'isolated-credential-id-only',
    nowSeconds
  });
  assert.equal(unitCheck.valid, false);
  if (!unitCheck.valid) {
    assert.equal(unitCheck.statusCode, 403);
    assert.equal(unitCheck.code, 'WEBAUTHN_CRYPTO_PROOF_REQUIRED');
  }

  const adminUser = makeAdminUser();
  const fakeDb = createFakeFirestoreForAuthTests(adminUser);

  const app = createApp({
    getDb: () => fakeDb,
    getVerifier: () => ({
      verifyIdToken: async () => freshDecoded
    }),
    getUserDirectory: () => ({
      getPnapUserByUid: async (uid) => (uid === adminUser.uid ? adminUser : null)
    }),
    writeAuditLog: async () => undefined,
    checkFirestore: async () => ({ connected: true, collectionsCount: 2 }),
    getAllowedOrigins: () => ['http://localhost:3000'],
    getMasterAdminEmails: () => ['admin@pnap.gov.ao']
  });

  const { server, port } = await startTestServer(app);
  try {
    const challengeRes = await fetch(`http://127.0.0.1:${port}/api/pnap/admin/challenge`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer fake-token',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({})
    });
    assert.equal(challengeRes.status, 200);
    const challengePayload = (await challengeRes.json()) as { challengeId: string };

    const verifyRes = await fetch(`http://127.0.0.1:${port}/api/pnap/admin/verify-access`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer fake-token',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        challengeId: challengePayload.challengeId,
        verificationMethod: 'WEBAUTHN_PASSKEY',
        credentialId: 'isolated-credential-id-only'
      })
    });
    assert.equal(verifyRes.status, 403);
    const verifyBody = (await verifyRes.json()) as { error?: string };
    assert.equal(verifyBody.error, 'WEBAUTHN_CRYPTO_PROOF_REQUIRED');

    // Fluxo criptograficamente válido via REAUTH_GOOGLE continua autorizado
    const challengeRes2 = await fetch(`http://127.0.0.1:${port}/api/pnap/admin/challenge`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer fake-token',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({})
    });
    const challengePayload2 = (await challengeRes2.json()) as { challengeId: string };

    const verifyGoogleRes = await fetch(`http://127.0.0.1:${port}/api/pnap/admin/verify-access`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer fake-token',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        challengeId: challengePayload2.challengeId,
        verificationMethod: 'REAUTH_GOOGLE'
      })
    });
    assert.equal(verifyGoogleRes.status, 200);
    const okBody = (await verifyGoogleRes.json()) as { verified?: boolean; verificationMethod?: string };
    assert.equal(okBody.verified, true);
    assert.equal(okBody.verificationMethod, 'REAUTH_GOOGLE');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('Subfase 3D (HTTP): POST /api/ai/analyze bloqueia com 403 acesso fora da província, regista auditoria e aceita âmbito autorizado', async () => {
  const nowSeconds = Math.floor(Date.now() / 1000);
  const provincialUser: PnapUser = {
    uid: 'uid-luanda-1',
    profile: {
      uid: 'uid-luanda-1',
      fullName: 'Diretor Provincial Luanda',
      email: 'luanda@pnap.gov.ao',
      status: 'active',
      badgeNumber: 'LUA-001',
      rank: 'Comissário',
      phone: '923111111'
    },
    assignments: {
      role: 'PROVINCIAL_COMMAND',
      assignedProvinceId: 'luanda',
      permissions: []
    }
  };
  const fakeDb = createFakeFirestoreForAuthTests(provincialUser);
  const decoded = makeDecodedToken({
    uid: provincialUser.uid,
    sub: provincialUser.uid,
    email: provincialUser.profile.email,
    auth_time: nowSeconds - 15
  });

  const auditEntries: Array<{ action: string; targetResource: string; jurisdictionStatus: string }> = [];
  let aiCallCount = 0;

  const app = createApp({
    getDb: () => fakeDb,
    getVerifier: () => ({
      verifyIdToken: async () => decoded
    }),
    getUserDirectory: () => ({
      getPnapUserByUid: async (uid) => (uid === provincialUser.uid ? provincialUser : null)
    }),
    writeAuditLog: async (entry) => {
      auditEntries.push({
        action: entry.action,
        targetResource: entry.targetResource,
        jurisdictionStatus: entry.jurisdictionStatus
      });
    },
    generateAiBrief: async ({ provinceScope }) => {
      aiCallCount += 1;
      return { text: `Resumo autorizado (${provinceScope})`, model: 'gemini-4-hydrogen' };
    },
    checkFirestore: async () => ({ connected: true, collectionsCount: 2 }),
    getAllowedOrigins: () => ['http://localhost:3000'],
    getMasterAdminEmails: () => ['admin@pnap.gov.ao']
  });

  const { server, port } = await startTestServer(app);
  try {
    // 1. Bloqueio cross-province via provinceScope ou provinceId
    const crossRes = await fetch(`http://127.0.0.1:${port}/api/ai/analyze`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer fake-token',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        prompt: 'Resumo de efetivos',
        provinceScope: 'benguela'
      })
    });
    assert.equal(crossRes.status, 403);
    const crossBody = (await crossRes.json()) as { error?: string };
    assert.equal(crossBody.error, 'FORBIDDEN');
    assert.equal(aiCallCount, 0);
    assert.equal(auditEntries.length, 1);
    assert.equal(auditEntries[0].action, 'BLOCKED_AI_CROSS_PROVINCE_ANALYSIS');
    assert.equal(auditEntries[0].jurisdictionStatus, 'BLOCKED_ATTEMPT');

    // 2. Autorizado na própria província
    const okRes = await fetch(`http://127.0.0.1:${port}/api/ai/analyze`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer fake-token',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        prompt: 'Resumo de efetivos',
        provinceScope: 'luanda'
      })
    });
    assert.equal(okRes.status, 200);
    const okBody = (await okRes.json()) as {
      success?: boolean;
      model?: string;
      provinceScope?: string;
      text?: string;
      analysis?: string;
    };
    assert.equal(okBody.success, true);
    assert.equal(okBody.model, 'gemini-4-hydrogen');
    assert.equal(okBody.provinceScope, 'luanda');
    assert.equal(okBody.text, 'Resumo autorizado (luanda)');
    assert.equal(okBody.analysis, 'Resumo autorizado (luanda)');
    assert.equal(aiCallCount, 1);
    assert.equal(auditEntries.length, 2);
    assert.equal(auditEntries[1].action, 'GEMINI_OPERATIONAL_ANALYSIS');
    assert.equal(auditEntries[1].jurisdictionStatus, 'AUTHORIZED');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('Subfase 3D (SDK): generatePnapOperationalBrief envia input, system_instruction, store: false e AbortSignal em RequestOptions', async () => {
  let capturedParams: Record<string, unknown> | undefined;
  let capturedOptions: { signal?: AbortSignal } | undefined;

  const result = await generatePnapOperationalBrief(
    {
      prompt: 'Consolidar lotação semanal',
      provinceScope: 'luanda',
      contextSummary: 'Capacidade total: 1200'
    },
    {
      client: {
        interactions: {
          create: (async (params: Record<string, unknown>, options?: { signal?: AbortSignal }) => {
            capturedParams = params;
            capturedOptions = options;
            return { id: 'int-1', output_text: 'Relatório operacional consolidado.' };
          }) as never
        }
      }
    }
  );

  assert.equal(result.model, 'gemini-4-hydrogen');
  assert.equal(result.text, 'Relatório operacional consolidado.');
  assert.ok(capturedParams);
  assert.equal(capturedParams.model, 'gemini-4-hydrogen');
  assert.equal(capturedParams.store, false);
  assert.equal(typeof capturedParams.input, 'string');
  assert.equal(typeof capturedParams.system_instruction, 'string');
  assert.equal('contents' in capturedParams, false);
  assert.equal('config' in capturedParams, false);
  assert.equal('signal' in capturedParams, false);
  assert.ok(capturedOptions?.signal instanceof AbortSignal);
  assert.equal(capturedOptions.signal.aborted, false);

  await assert.rejects(
    () =>
      generatePnapOperationalBrief(
        { prompt: 'Teste timeout', provinceScope: 'luanda' },
        {
          timeoutMs: 15,
          client: {
            interactions: {
              create: ((_: unknown, options?: { signal?: AbortSignal }) =>
                new Promise((_resolve, reject) => {
                  options?.signal?.addEventListener('abort', () => {
                    reject(new Error('Aborted'));
                  });
                })) as never
            }
          }
        }
      ),
    /GEMINI_TIMEOUT/
  );
});
