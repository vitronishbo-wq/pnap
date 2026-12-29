import test from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { DecodedIdToken } from 'firebase-admin/auth';
import type { Firestore } from 'firebase-admin/firestore';
import { createApp } from '../../server';
import { createFirestoreAuditLogger } from '../audit';
import {
  maskUid,
  redactLogPayload,
  redactOperationId,
  sanitizeErrorMessage,
  sanitizeHttpErrorDetails,
  sanitizeTextForLog
} from '../logger';
import {
  admitInmateTransactional,
  buildDeterministicOperationLockId,
  registerJuvenileJurisdictionalReferralTransactional,
  registerOriginReturnAdmissionTransactional,
  resolveAdmissionPendencyTransactional,
  StateMachineError,
  type ActorContext
} from '../stateMachine';
import { pnapStore } from '../../src/services/pnapStore';
import type {
  AdmissionModality,
  EstablishmentProfile,
  Inmate,
  InmateProfile,
  PnapUser,
  ProvinceId,
  ProvinceStatistics
} from '../../src/types/pnap';

type DocMap = Record<string, Record<string, unknown>>;

function deepClone<T>(val: T): T {
  return JSON.parse(JSON.stringify(val)) as T;
}

function createMemoryFirestore(seed: Record<string, DocMap> = {}) {
  const store: Record<string, DocMap> = deepClone(seed);
  const subcollections: Record<string, Record<string, DocMap>> = {};

  function getSubMap(parentPath: string, subName: string): DocMap {
    const key = `${parentPath}/${subName}`;
    if (!subcollections[key]) subcollections[key] = {};
    return subcollections[key];
  }

  function makeQuery(
    getEntries: () => Array<[string, Record<string, unknown>]>,
    colName: string,
    filters: Array<{ field: string; op: string; value: unknown }> = []
  ) {
    const queryObj = {
      where(field: string, op: string, value: unknown) {
        return makeQuery(getEntries, colName, [...filters, { field, op, value }]);
      },
      limit(count: number) {
        return {
          async get() {
            const all = await queryObj.get();
            const sliced = all.docs.slice(0, count);
            return { docs: sliced, empty: sliced.length === 0, size: sliced.length };
          }
        };
      },
      async get() {
        const matched = getEntries()
          .filter(([, doc]) =>
            filters.every((f) => {
              const actual = (doc as Record<string, unknown>)[f.field];
              if (f.op === '==') return actual === f.value;
              if (f.op === 'in' && Array.isArray(f.value)) return f.value.includes(actual);
              return false;
            })
          )
          .map(([id, doc]) => ({
            id,
            ref: null as unknown,
            exists: true,
            data: () => deepClone(doc)
          }));
        return {
          docs: matched,
          empty: matched.length === 0,
          size: matched.length
        };
      }
    };
    return queryObj;
  }

  function makeDocRef(colMap: DocMap, colName: string, docId: string, fullPath: string) {
    return {
      id: docId,
      path: fullPath,
      __colName: colName,
      __docId: docId,
      __colMap: colMap,
      async get() {
        const data = colMap[docId];
        return {
          id: docId,
          exists: Boolean(data),
          data: () => (data ? deepClone(data) : undefined)
        };
      },
      async set(payload: Record<string, unknown>, opts?: { merge?: boolean }) {
        if (opts?.merge && colMap[docId]) {
          colMap[docId] = { ...colMap[docId], ...deepClone(payload) };
        } else {
          colMap[docId] = deepClone(payload);
        }
      },
      async update(payload: Record<string, unknown>) {
        colMap[docId] = { ...(colMap[docId] || {}), ...deepClone(payload) };
      },
      collection(subName: string) {
        const subMap = getSubMap(fullPath, subName);
        return makeCollectionRef(subMap, `${colName}/${subName}`, `${fullPath}/${subName}`);
      }
    };
  }

  function makeCollectionRef(colMap: DocMap, colName: string, parentPath: string) {
    const baseQuery = makeQuery(() => Object.entries(colMap), colName);
    return {
      __colName: colName,
      __colMap: colMap,
      doc(docId?: string) {
        const resolvedId = docId || `auto-${Math.random().toString(36).slice(2, 9)}`;
        return makeDocRef(colMap, colName, resolvedId, `${parentPath}/${resolvedId}`);
      },
      where: baseQuery.where,
      limit: baseQuery.limit,
      async get() {
        const res = await baseQuery.get();
        res.docs = res.docs.map((d) => ({
          ...d,
          ref: makeDocRef(colMap, colName, d.id, `${parentPath}/${d.id}`)
        }));
        return res;
      }
    };
  }

  const db = {
    collection(colName: string) {
      if (!store[colName]) store[colName] = {};
      return makeCollectionRef(store[colName], colName, colName);
    },
    async runTransaction<T>(fn: (tx: unknown) => Promise<T>): Promise<T> {
      const pendingOps: Array<{
        kind: 'set' | 'update' | 'delete';
        colMap: DocMap;
        docId: string;
        payload?: Record<string, unknown>;
        merge?: boolean;
      }> = [];

      const tx = {
        async get(refOrQuery: { get: () => Promise<unknown> }) {
          return refOrQuery.get();
        },
        set(
          docRef: { __colMap: DocMap; __docId: string },
          payload: Record<string, unknown>,
          opts?: { merge?: boolean }
        ) {
          pendingOps.push({
            kind: 'set',
            colMap: docRef.__colMap,
            docId: docRef.__docId,
            payload: deepClone(payload),
            merge: opts?.merge
          });
        },
        update(
          docRef: { __colMap: DocMap; __docId: string },
          payload: Record<string, unknown>
        ) {
          pendingOps.push({
            kind: 'update',
            colMap: docRef.__colMap,
            docId: docRef.__docId,
            payload: deepClone(payload),
            merge: true
          });
        },
        create(
          docRef: { __colMap: DocMap; __docId: string },
          payload: Record<string, unknown>
        ) {
          pendingOps.push({
            kind: 'set',
            colMap: docRef.__colMap,
            docId: docRef.__docId,
            payload: deepClone(payload)
          });
        },
        delete(docRef: { __colMap: DocMap; __docId: string }) {
          pendingOps.push({
            kind: 'delete',
            colMap: docRef.__colMap,
            docId: docRef.__docId
          });
        }
      };

      const result = await fn(tx);
      for (const op of pendingOps) {
        if (op.kind === 'delete') {
          delete op.colMap[op.docId];
        } else if (op.merge && op.colMap[op.docId]) {
          op.colMap[op.docId] = { ...op.colMap[op.docId], ...(op.payload || {}) };
        } else {
          op.colMap[op.docId] = op.payload || {};
        }
      }
      return result;
    }
  };

  return {
    db: db as unknown as Firestore,
    store,
    subcollections
  };
}

function makeActor(
  role: PnapUser['assignments']['role'],
  provinceId: ProvinceId = 'luanda',
  establishmentId = 'est-lua-1',
  uidSuffix = 'phasea'
): ActorContext {
  const uid = `usr-${uidSuffix}`;
  const user: PnapUser = {
    uid,
    profile: {
      uid,
      fullName: `Oficial ${uidSuffix}`,
      email: `${uidSuffix}@pnap.gov.ao`,
      status: 'active',
      badgeNumber: `PNAP-${uidSuffix.toUpperCase()}`,
      rank: 'Inspector',
      phone: '+244923111222'
    },
    assignments: {
      role,
      assignedProvinceId: provinceId,
      assignedEstablishmentId: establishmentId,
      permissions: []
    }
  };
  return { user, ipAddress: '127.0.0.1' };
}

function makeEstablishment(): EstablishmentProfile {
  return {
    establishmentId: 'est-lua-1',
    provinceId: 'luanda',
    name: 'Estabelecimento Prisional Central de Luanda',
    code: 'EPCL',
    type: 'PENITENCIARIA',
    securityLevel: 'ALTA',
    directorName: 'Director Luanda',
    address: 'Luanda',
    provisioningStatus: 'HOMOLOGATED',
    pavilions: [
      {
        pavilionId: 'pav-rec',
        name: 'Pavilhão de Receção',
        code: 'REC',
        genderScope: 'M',
        ageScope: 'ADULTO',
        genderProfile: 'M',
        ageProfile: 'ADULTO',
        pavilionCategory: 'RECEPCAO_OBSERVACAO',
        blocks: [
          {
            blockId: 'blk-rec-1',
            name: 'Triagem',
            code: 'REC-BL1',
            securityLevel: 'MEDIA',
            cells: [
              {
                cellId: 'cell-rec-01',
                code: 'REC-01',
                capacity: 8,
                currentOccupants: 0,
                inmateIds: []
              }
            ]
          }
        ]
      }
    ]
  } as unknown as EstablishmentProfile;
}

function makeStats(): ProvinceStatistics {
  return {
    periodId: 'luanda',
    activeInmates: 0,
    totalCapacity: 100,
    occupancyRate: 0,
    availableSpots: 100,
    establishmentsCount: 1,
    preventiveCount: 0,
    convictedCount: 0,
    maleCount: 0,
    femaleCount: 0
  };
}

function makeValidAdmissionInput(inmateId: string, operationId: string, biNumber: string) {
  return {
    operationId,
    inmateId,
    provinceId: 'luanda' as ProvinceId,
    establishmentId: 'est-lua-1',
    isInitialTriage: true,
    profile: {
      inmateId,
      fullName: 'João Manuel Kiala',
      matricula: `2026-LUA-${inmateId.slice(-4).toUpperCase()}`,
      gender: 'M',
      dateOfBirth: '1990-04-12',
      idDocumentType: 'BI',
      idDocumentNumber: biNumber,
      biNumber,
      fatherName: '',
      motherName: '',
      neighborhood: '',
      provinceOfOrigin: 'Luanda',
      photoUrl: '',
      emergencyContact: { name: '', relationship: '', phone: '' },
      filiationStatus: 'NAO_DECLARADO',
      residenceStatus: 'SEM_MORADA_FIXA',
      contactStatus: 'SEM_CONTACTO',
      ageVerificationStatus: 'CONFIRMADA'
    } as InmateProfile,
    legal: {
      legalStatus: 'PREVENTIVO',
      crimeCategory: 'Furto Qualificado',
      penalCodeArticle: 'Art. 393.º CPA',
      penalClassificationStatus: 'CLASSIFICADA_CPA',
      processNumber: `PROC-${inmateId}`,
      prisonTimeEntryDate: '2026-04-10',
      preventiveStartDate: '2026-04-10',
      titleValidationStatus: 'VALIDO'
    } as unknown as Inmate['legal'],
    admission: {
      admissionId: `adm-${inmateId}`,
      admissionDate: '2026-04-12',
      processNumber: `PROC-${inmateId}`,
      custodyReason: 'Prisão Preventiva',
      initialPavilionId: 'pav-rec',
      intakeOfficer: 'Portaria PNAP',
      admissionModality: 'MANDADO_JUDICIAL_MP' as AdmissionModality,
      mandateNumber: `MND-${inmateId}`,
      courtName: 'Tribunal da Comarca de Luanda',
      mandateIssueDate: '2026-04-10',
      disposalAuthority: 'Tribunal da Comarca de Luanda',
      penalRegime: 'FECHADO',
      titleValidationStatus: 'VALIDO',
      penalClassificationStatus: 'CLASSIFICADA_CPA',
      pavilionId: 'pav-rec',
      blockId: 'blk-rec-1',
      cellId: 'cell-rec-01',
      allocationType: 'DEFINITIVA'
    } as unknown as Inmate['admission'],
    integrityCheck: {
      integrityStatus: 'SEM_FERIMENTOS_VISIVEIS',
      escortingOfficerName: 'Agente Silva',
      escortingOfficerOrgan: 'SIC',
      originEntity: 'SIC Luanda',
      portariaDocumentType: 'MANDADO_JUDICIAL',
      portariaDocumentNumber: `MND-${inmateId}`,
      warrantEndorsementStatus: 'AVERBADO'
    }
  } as Parameters<typeof admitInmateTransactional>[2];
}

test('Fase A.1: server/logger.ts redige PII, dados clínicos, segredos e operationId bruto', () => {
  const opDigest = redactOperationId('op-adm-secreto-20260412-001');
  assert.match(opDigest, /^op-sha:[0-9a-f]{12}$/);
  assert.equal(opDigest.includes('secreto'), false);
  assert.equal(redactOperationId(undefined), '[NONE]');

  assert.equal(maskUid('usr-admin-998877'), 'usr-***877');
  assert.equal(maskUid(''), '[ANON]');

  const scrubbed = sanitizeTextForLog(
    'Recluso com BI 004411223LA041 email recluso@pnap.gov.ao tel +244 923-444-555 op-ret-123456 Bearer abcDEF.123\nlinha2'
  );
  assert.equal(scrubbed.includes('004411223LA041'), false);
  assert.equal(scrubbed.includes('recluso@pnap.gov.ao'), false);
  assert.equal(scrubbed.includes('923-444-555'), false);
  assert.equal(scrubbed.includes('op-ret-123456'), false);
  assert.equal(scrubbed.includes('abcDEF.123'), false);
  assert.equal(scrubbed.includes('\n'), false);
  assert.ok(scrubbed.includes('[REDACTED_BI]'));
  assert.ok(scrubbed.includes('[REDACTED_EMAIL]'));
  assert.ok(scrubbed.includes('[REDACTED_PHONE]'));
  assert.ok(scrubbed.includes('[REDACTED_OP]'));
  assert.ok(scrubbed.includes('Bearer [REDACTED_TOKEN]'));

  const redacted = redactLogPayload({
    uid: 'usr-oficial-12345',
    operationId: 'op-adm-xyz-999',
    fullName: 'Pedro Afonso Confidencial',
    clinicalDiagnosis: 'Tuberculose pulmonar ativa',
    pinHash: 'hash-super-secreto',
    nested: {
      biNumber: '004411223LA041',
      okCode: 'ERRO_CONTROLADO'
    }
  }) as Record<string, unknown>;

  assert.equal(redacted.uid, 'usr-***345');
  assert.match(String(redacted.operationId), /^op-sha:/);
  assert.equal(redacted.fullName, '[REDACTED]');
  assert.equal(redacted.clinicalDiagnosis, '[REDACTED]');
  assert.equal(redacted.pinHash, '[REDACTED]');
  assert.equal((redacted.nested as Record<string, unknown>).biNumber, '[REDACTED]');
  assert.equal((redacted.nested as Record<string, unknown>).okCode, 'ERRO_CONTROLADO');

  const safeHttpDetails = sanitizeHttpErrorDetails({
    fullName: 'Segredo Nome',
    operationId: 'op-adm-2026-888',
    reason: 'Conflito no BI 004411223LA041'
  }) as Record<string, unknown>;
  assert.equal(safeHttpDetails.fullName, '[REDACTED]');
  assert.match(String(safeHttpDetails.operationId), /^op-sha:/);
  assert.equal(String(safeHttpDetails.reason).includes('004411223LA041'), false);
});

test('Fase A.1 (HTTP & Audit): writeAuditLog e respostas de erro HTTP nunca expõem PII, BI nem operationId bruto', async () => {
  const { db, store } = createMemoryFirestore();
  const writeAuditLog = createFirestoreAuditLogger(() => db);
  await writeAuditLog({
    userId: 'usr-aud-01',
    userName: 'Inspector Teste',
    userRole: 'PENAL_CONTROL',
    userScopeProvince: 'luanda',
    action: 'TEST_AUDIT_SCRUB',
    targetResource: 'pnap/admissions/adm-1',
    details: 'Falha para BI 004411223LA041 email dev@pnap.gov.ao opId op-adm-raw-9999',
    ipAddress: '127.0.0.1',
    jurisdictionStatus: 'AUTHORIZED'
  });

  const logs = Object.values(store.pnap_audit_logs || {});
  assert.equal(logs.length, 1);
  const savedDetails = String(logs[0].details || '');
  assert.equal(savedDetails.includes('004411223LA041'), false);
  assert.equal(savedDetails.includes('dev@pnap.gov.ao'), false);
  assert.equal(savedDetails.includes('op-adm-raw-9999'), false);
  assert.ok(savedDetails.includes('[REDACTED_BI]'));
  assert.ok(savedDetails.includes('[REDACTED_EMAIL]'));
  assert.ok(savedDetails.includes('[REDACTED_OP]'));

  const userDoc: PnapUser = {
    uid: 'usr-http-1',
    profile: {
      uid: 'usr-http-1',
      fullName: 'Operador HTTP',
      email: 'http@pnap.gov.ao',
      status: 'active',
      badgeNumber: 'OP-1',
      rank: 'Inspector',
      phone: '923000111'
    },
    assignments: {
      role: 'PENAL_CONTROL',
      assignedProvinceId: 'luanda',
      assignedEstablishmentId: 'est-lua-1',
      permissions: []
    }
  };
  const nowSec = Math.floor(Date.now() / 1000);
  const app = createApp({
    getDb: () => db,
    getVerifier: () => ({
      verifyIdToken: async () =>
        ({
          uid: userDoc.uid,
          sub: userDoc.uid,
          email: userDoc.profile.email,
          email_verified: true,
          auth_time: nowSec - 10,
          iat: nowSec - 10,
          exp: nowSec + 3600,
          aud: 'pnap-test',
          iss: 'https://securetoken.google.com/pnap-test',
          firebase: { identities: {}, sign_in_provider: 'google.com' }
        }) as DecodedIdToken
    }),
    getUserDirectory: () => ({
      getPnapUserByUid: async (uid) => (uid === userDoc.uid ? userDoc : null)
    }),
    writeAuditLog: async () => undefined
  });

  const server: Server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  try {
    const { port } = server.address() as AddressInfo;
    const res = await fetch(`http://127.0.0.1:${port}/api/pnap/admissions/admit`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer fake-token'
      },
      body: JSON.stringify({
        operationId: 'op-http-pii-1234',
        provinceId: 'luanda',
        establishmentId: 'est-lua-nao-existe',
        profile: {
          inmateId: 'inm-http-1',
          fullName: 'Segredo Nome HTTP',
          biNumber: '004411223LA041'
        }
      })
    });
    const bodyText = await res.text();
    assert.equal(res.ok, false);
    assert.equal(bodyText.includes('004411223LA041'), false);
    assert.equal(bodyText.includes('Segredo Nome HTTP'), false);
    assert.equal(bodyText.includes('op-http-pii-1234'), false);
    assert.equal(sanitizeErrorMessage('Erro op-adm-12345'), 'Erro [REDACTED_OP]');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('Fase A.2: resetSessionState() limpa RAM entre sessões e isola fila offline por UID', () => {
  const prevEvalMode = process.env.VITE_ENABLE_EVALUATION_MODE;
  const prevNodeEnv = process.env.NODE_ENV;
  try {
    // Em runtime sem DEV/Eval ativo, enterSandboxDemoMode não semeia dados mock
    delete process.env.VITE_ENABLE_EVALUATION_MODE;
    process.env.NODE_ENV = 'test';
    pnapStore.resetSessionState({ clearOfflineQueues: true });
    pnapStore.enterSandboxDemoMode('usr-uid-a');
    assert.equal(pnapStore.getInmates().length, 0);

    const estId = 'est-lua-fasea-1';
    pnapStore.syncLiveEstablishments('luanda', [makeEstablishment()]);
    const syncedEstId = pnapStore.getEstablishments('luanda')[0]?.establishmentId || estId;
    const actorA = makeActor('PENAL_CONTROL', 'luanda', syncedEstId, 'uid-a').user;
    const actorB = makeActor('PENAL_CONTROL', 'luanda', syncedEstId, 'uid-b').user;
    pnapStore.setActiveSessionUid(actorA.uid);

    const ts = Date.now();
    const opA = `op-fasea-iso-a-${ts}`;
    const resA = pnapStore.admitInmateOffline(actorA, {
      operationId: opA,
      provinceId: 'luanda',
      establishmentId: syncedEstId,
      fullName: 'Recluso Isolado UID A',
      matricula: `2026-FASA-A-${ts}`,
      biNumber: `0071${String(ts).slice(-5)}LA041`,
      dateOfBirth: '1991-02-10',
      gender: 'M',
      admissionModality: 'MANDADO_JUDICIAL_MP',
      mandateNumber: `MND-FA-${ts}`,
      mandateIssueDate: '2026-04-10',
      courtName: 'Tribunal de Luanda',
      processNumber: `PROC-FA-${ts}`,
      crimeCategory: 'Furto',
      fatherName: '',
      motherName: '',
      neighborhood: '',
      emergencyContact: { name: '', relationship: '', phone: '' },
      integrityCheck: {
        integrityStatus: 'SEM_FERIMENTOS_VISIVEIS',
        escortingOfficerName: 'Agente A',
        escortingOfficerOrgan: 'SIC'
      }
    });
    assert.equal(resA.success, true);
    assert.equal(pnapStore.getOfflineSyncStatus(opA), 'PENDING_SYNC');
    assert.equal(pnapStore.getOfflineSyncRecords().some((r) => r.operationId === opA), true);

    // Simular logout / bloqueio / troca de UID
    pnapStore.resetSessionState({ clearOfflineQueues: false });
    assert.equal(pnapStore.getInmates().length, 0);
    assert.equal(pnapStore.getAdmissions().length, 0);
    assert.equal(pnapStore.getAuditLogs().length, 0);
    assert.equal(pnapStore.getEstablishments('luanda').length, 0);
    assert.equal(pnapStore.getActiveSessionUid(), null);
    assert.deepEqual(pnapStore.getOfflineSyncRecords(), []);
    assert.equal(pnapStore.getOfflineSyncStatus(opA), undefined);

    // UID B autentica-se: não vê filas de UID A e não pode marcar operação de UID A como synced
    pnapStore.setActiveSessionUid(actorB.uid);
    assert.deepEqual(pnapStore.getOfflineSyncRecords(), []);
    assert.equal(pnapStore.getOfflineSyncStatus(opA), undefined);
    pnapStore.markOfflineOperationSynced(opA, { admissionId: resA.admission?.admissionId });
    assert.equal(pnapStore.getOfflineSyncStatus(opA, actorA.uid), 'PENDING_SYNC');

    // UID A volta a autenticar-se: recupera apenas a sua fila preservada
    pnapStore.setActiveSessionUid(actorA.uid);
    const recordsA = pnapStore.getOfflineSyncRecords();
    assert.equal(recordsA.some((r) => r.operationId === opA && r.uid === actorA.uid), true);
    assert.equal(pnapStore.getOfflineSyncStatus(opA), 'PENDING_SYNC');
  } finally {
    if (prevEvalMode === undefined) delete process.env.VITE_ENABLE_EVALUATION_MODE;
    else process.env.VITE_ENABLE_EVALUATION_MODE = prevEvalMode;
    if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNodeEnv;
    pnapStore.resetSessionState({ clearOfflineQueues: true });
    pnapStore.restoreLocalTestDemoSeed();
  }
});

test('Fase A.3: Política fail-closed 409 LEGACY_OPERATION_REQUIRES_REVIEW para registos sem payloadHash (sem mutação e permitindo novo operationId)', async () => {
  const actor = makeActor('PENAL_CONTROL', 'luanda', 'est-lua-1', 'legacy-penal');
  const dirActor = makeActor('ESTABLISHMENT_DIRECTOR', 'luanda', 'est-lua-1', 'legacy-dir');

  // 1) ADMIT_INMATE legado sem payloadHash
  {
    const legacyOpId = 'op-legacy-admit-001';
    const { lockId, opHash } = buildDeterministicOperationLockId(
      'ADMIT_INMATE',
      actor.user.uid,
      legacyOpId
    );
    const admId = 'adm-legacy-1';
    const { db, store } = createMemoryFirestore({
      pnap_establishments: { 'est-lua-1': makeEstablishment() as unknown as Record<string, unknown> },
      pnap_province_stats: { luanda: makeStats() as unknown as Record<string, unknown> },
      pnap_identity_locks: {
        [lockId]: {
          recordKind: 'OPERATION_LOCK',
          operationType: 'ADMIT_INMATE',
          opHash,
          uid: actor.user.uid,
          operationId: legacyOpId,
          admissionId: admId,
          inmateId: 'inm-legacy-1',
          provinceId: 'luanda',
          establishmentId: 'est-lua-1',
          createdAt: '2025-01-10T10:00:00Z'
        }
      },
      pnap_inmates: {
        'inm-legacy-1': {
          inmateId: 'inm-legacy-1',
          provinceId: 'luanda',
          establishmentId: 'est-lua-1',
          profile: {
            inmateId: 'inm-legacy-1',
            fullName: 'Registo Legado Admissão',
            matricula: '2025-LUA-LEG-1',
            biNumber: '005511223LA040',
            idDocumentType: 'BI',
            idDocumentNumber: '005511223LA040'
          },
          legal: { legalStatus: 'PREVENTIVO', crimeCategory: 'Furto', penalCodeArticle: 'Art. 393.º' },
          admission: { admissionId: admId, mandateNumber: 'MND-LEG-0', courtName: 'Tribunal Luanda' }
        }
      },
      pnap_admissions: {
        [admId]: {
          admissionId: admId,
          inmateId: 'inm-legacy-1',
          provinceId: 'luanda',
          establishmentId: 'est-lua-1',
          fullName: 'Registo Legado Admissão',
          matricula: '2025-LUA-LEG-1',
          timestamp: '2025-01-10T10:00:00Z'
        }
      }
    });

    await assert.rejects(
      () =>
        admitInmateTransactional(
          db,
          actor,
          makeValidAdmissionInput('inm-legacy-new-1', legacyOpId, '005511223LA041')
        ),
      (err: unknown) =>
        err instanceof StateMachineError &&
        err.statusCode === 409 &&
        err.code === 'LEGACY_OPERATION_REQUIRES_REVIEW'
    );
    // Lock legado preservado intacto (sem payloadHash retroativo nem eliminação)
    assert.equal(store.pnap_identity_locks[lockId].payloadHash, undefined);
    assert.equal(Object.keys(store.pnap_admissions).length, 1);

    // Após revisão, novo operationId executa normalmente
    const freshRes = await admitInmateTransactional(
      db,
      actor,
      makeValidAdmissionInput('inm-legacy-new-1', 'op-fresh-admit-002', '005511223LA041')
    );
    assert.equal(freshRes.inmate.inmateId, 'inm-legacy-new-1');
  }

  // 2) RETURN_ORIGIN legado sem payloadHash
  {
    const legacyOpId = 'op-legacy-return-001';
    const { lockId, opHash } = buildDeterministicOperationLockId(
      'RETURN_ORIGIN',
      dirActor.user.uid,
      legacyOpId
    );
    const admId = 'adm-dev-legacy-1';
    const { db, store } = createMemoryFirestore({
      pnap_establishments: { 'est-lua-1': makeEstablishment() as unknown as Record<string, unknown> },
      pnap_identity_locks: {
        [lockId]: {
          recordKind: 'OPERATION_LOCK',
          operationType: 'RETURN_ORIGIN',
          opHash,
          uid: dirActor.user.uid,
          admissionId: admId,
          provinceId: 'luanda',
          establishmentId: 'est-lua-1',
          createdAt: '2025-01-10T10:00:00Z'
        }
      },
      pnap_admissions: {
        [admId]: {
          admissionId: admId,
          inmateId: 'DEV-LEGACY-1',
          provinceId: 'luanda',
          establishmentId: 'est-lua-1',
          stage: 'DEVOLVIDO_PROCEDENCIA',
          timestamp: '2025-01-10T10:00:00Z'
        }
      }
    });

    await assert.rejects(
      () =>
        registerOriginReturnAdmissionTransactional(db, dirActor, {
          operationId: legacyOpId,
          provinceId: 'luanda',
          establishmentId: 'est-lua-1',
          fullName: 'Conduzido Legado Devolução',
          escortingOfficerName: 'Agente Escolta',
          directorReturnOrderRef: 'DESP-DEV-2026-01',
          returnReason: 'Mandado irregular sem assinatura judicial.'
        }),
      (err: unknown) =>
        err instanceof StateMachineError &&
        err.statusCode === 409 &&
        err.code === 'LEGACY_OPERATION_REQUIRES_REVIEW'
    );
    assert.equal(store.pnap_identity_locks[lockId].payloadHash, undefined);
    assert.equal(Object.keys(store.pnap_admissions).length, 1);

    const freshRet = await registerOriginReturnAdmissionTransactional(db, dirActor, {
      operationId: 'op-fresh-return-002',
      provinceId: 'luanda',
      establishmentId: 'est-lua-1',
      fullName: 'Conduzido Legado Devolução',
      escortingOfficerName: 'Agente Escolta',
      directorReturnOrderRef: 'DESP-DEV-2026-01',
      returnReason: 'Mandado irregular sem assinatura judicial.'
    });
    assert.equal(freshRet.admission.stage, 'DEVOLVIDO_PROCEDENCIA');
  }

  // 3) JUVENILE_REFERRAL legado sem payloadHash
  {
    const legacyOpId = 'op-legacy-juv-001';
    const { lockId, opHash } = buildDeterministicOperationLockId(
      'JUVENILE_REFERRAL',
      actor.user.uid,
      legacyOpId
    );
    const admId = 'jur-m16-legacy-1';
    const { db, store } = createMemoryFirestore({
      pnap_establishments: { 'est-lua-1': makeEstablishment() as unknown as Record<string, unknown> },
      pnap_identity_locks: {
        [lockId]: {
          recordKind: 'OPERATION_LOCK',
          operationType: 'JUVENILE_REFERRAL',
          opHash,
          uid: actor.user.uid,
          admissionId: admId,
          referralId: admId,
          provinceId: 'luanda',
          establishmentId: 'est-lua-1',
          createdAt: '2025-01-10T10:00:00Z'
        }
      },
      pnap_admissions: {
        [admId]: {
          admissionId: admId,
          inmateId: 'MENOR16-LEGACY-1',
          provinceId: 'luanda',
          establishmentId: 'est-lua-1',
          stage: 'DEVOLVIDO_PROCEDENCIA',
          juvenileReferral: {
            referralId: admId,
            fullName: 'Menor Legado',
            ageYears: 14
          },
          timestamp: '2025-01-10T10:00:00Z'
        }
      }
    });

    await assert.rejects(
      () =>
        registerJuvenileJurisdictionalReferralTransactional(db, actor, {
          operationId: legacyOpId,
          provinceId: 'luanda',
          establishmentId: 'est-lua-1',
          fullName: 'Menor Legado',
          declaredAgeYears: 14,
          legalBasisSummary: 'Apresentação inicial < 16 anos'
        }),
      (err: unknown) =>
        err instanceof StateMachineError &&
        err.statusCode === 409 &&
        err.code === 'LEGACY_OPERATION_REQUIRES_REVIEW'
    );
    assert.equal(store.pnap_identity_locks[lockId].payloadHash, undefined);
    assert.equal(Object.keys(store.pnap_admissions).length, 1);

    const freshJuv = await registerJuvenileJurisdictionalReferralTransactional(db, actor, {
      operationId: 'op-fresh-juv-002',
      provinceId: 'luanda',
      establishmentId: 'est-lua-1',
      fullName: 'Menor Legado',
      declaredAgeYears: 14,
      legalBasisSummary: 'Apresentação inicial < 16 anos'
    });
    assert.equal(freshJuv.referral.ageYears, 14);
  }

  // 4) RESOLVE_PENDENCY legado sem payloadHash (tanto em opLock como no fallback da lista de pendências)
  {
    const legacyOpWithLock = 'op-legacy-pend-lock-001';
    const legacyOpNoLock = 'op-legacy-pend-nolock-001';
    const { lockId, opHash } = buildDeterministicOperationLockId(
      'RESOLVE_PENDENCY',
      actor.user.uid,
      legacyOpWithLock
    );
    const admId = 'adm-pend-legacy';
    const inmateId = 'inm-pend-legacy';

    const { db, store } = createMemoryFirestore({
      pnap_establishments: { 'est-lua-1': makeEstablishment() as unknown as Record<string, unknown> },
      pnap_identity_locks: {
        [lockId]: {
          recordKind: 'OPERATION_LOCK',
          operationType: 'RESOLVE_PENDENCY',
          opHash,
          uid: actor.user.uid,
          admissionId: admId,
          inmateId,
          targetId: 'pend-leg-1',
          provinceId: 'luanda',
          establishmentId: 'est-lua-1',
          createdAt: '2025-01-10T10:00:00Z'
        }
      },
      pnap_inmates: {
        [inmateId]: {
          inmateId,
          provinceId: 'luanda',
          establishmentId: 'est-lua-1',
          version: 1,
          profile: {
            inmateId,
            fullName: 'Recluso Pendência Legada',
            matricula: '2025-LUA-PEND-1',
            biNumber: '009911223LA041',
            idDocumentType: 'BI',
            idDocumentNumber: '009911223LA041'
          },
          legal: { legalStatus: 'PREVENTIVO', crimeCategory: 'Furto', penalCodeArticle: 'Art. 393.º' },
          admission: { admissionId: admId, mandateNumber: 'MND-LEG-1', courtName: 'Tribunal Luanda' }
        }
      },
      pnap_admissions: {
        [admId]: {
          admissionId: admId,
          inmateId,
          provinceId: 'luanda',
          establishmentId: 'est-lua-1',
          fullName: 'Recluso Pendência Legada',
          matricula: '2025-LUA-PEND-1',
          pendingDocumentations: [
            {
              pendencyId: 'pend-leg-1',
              category: 'ADMINISTRATIVO_FILIACAO',
              status: 'RESOLVIDA',
              resolvedByUid: actor.user.uid,
              operationId: legacyOpWithLock
            },
            {
              pendencyId: 'pend-leg-2',
              category: 'ADMINISTRATIVO_MORADA',
              status: 'RESOLVIDA',
              resolvedByUid: actor.user.uid,
              operationId: legacyOpNoLock
            },
            {
              pendencyId: 'pend-open-3',
              category: 'ADMINISTRATIVO_CONTACTO',
              status: 'PENDENTE'
            }
          ]
        }
      }
    });

    await assert.rejects(
      () =>
        resolveAdmissionPendencyTransactional(db, actor, admId, 'pend-leg-1', {
          operationId: legacyOpWithLock,
          fatherName: 'António Pai',
          motherName: 'Maria Mãe'
        }),
      (err: unknown) =>
        err instanceof StateMachineError &&
        err.statusCode === 409 &&
        err.code === 'LEGACY_OPERATION_REQUIRES_REVIEW'
    );
    assert.equal(store.pnap_identity_locks[lockId].payloadHash, undefined);

    await assert.rejects(
      () =>
        resolveAdmissionPendencyTransactional(db, actor, admId, 'pend-leg-2', {
          operationId: legacyOpNoLock,
          neighborhood: 'Maianga',
          residenceAddress: 'Rua 1'
        }),
      (err: unknown) =>
        err instanceof StateMachineError &&
        err.statusCode === 409 &&
        err.code === 'LEGACY_OPERATION_REQUIRES_REVIEW'
    );

    // Novo operationId regulariza pendência aberta normalmente
    const resolvedFresh = await resolveAdmissionPendencyTransactional(db, actor, admId, 'pend-open-3', {
      operationId: 'op-fresh-pend-003',
      emergencyContactName: 'Ana Familiar',
      emergencyContactRelationship: 'Irmã',
      emergencyContactPhone: '923111000',
      contactStatus: 'PREENCHIDO'
    });
    const resolvedItem = (resolvedFresh.admission.pendingDocumentations || []).find(
      (p) => p.pendencyId === 'pend-open-3'
    );
    assert.equal(resolvedItem?.status, 'RESOLVIDA');
    assert.ok(resolvedItem?.payloadHash);
  }
});
