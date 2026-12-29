import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { pnapStore } from '../../src/services/pnapStore';
import {
  OfflineSyncWorker,
  type OfflineMutationExecutionResult,
  type OfflineSyncWorkerStoreBinding
} from '../../src/services/offlineSyncWorker';
import {
  buildNonPiiOfflineSummaryLabel,
  buildOfflineQueueStorageKey,
  classifyOfflineSyncError,
  computeOfflineRetryDelayMs,
  minimizeOfflineMutationPayload,
  sanitizeOfflineSyncSummaryLabel,
  validateOfflineMutationResponseContract,
  type OfflineQueueStorageAdapter
} from '../../src/utils/offlineSyncPolicy';
import {
  createMemoryAsyncOfflineQueueAdapter,
  type LockManagerLike
} from '../../src/utils/offlineQueueIndexedDb';
import type {
  EstablishmentProfile,
  OfflineSerializedMutationPayload,
  PnapUser,
  ProvinceId
} from '../../src/types/pnap';

function makeActor(
  role: PnapUser['assignments']['role'],
  provinceId: ProvinceId = 'luanda',
  establishmentId = 'est-lua-b1',
  uidSuffix = 'faseb'
): { user: PnapUser } {
  const uid = `usr-${uidSuffix}`;
  return {
    user: {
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
    }
  };
}

function makeEstablishment(overrides?: {
  establishmentId?: string;
  provinceId?: ProvinceId;
}): EstablishmentProfile {
  return {
    establishmentId: overrides?.establishmentId || 'est-lua-b1',
    provinceId: overrides?.provinceId || 'luanda',
    name: 'Estabelecimento Prisional de Teste',
    code: 'EPT',
    type: 'PENITENCIARIA',
    securityLevel: 'ALTA',
    directorName: 'Director Teste',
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

function createMemoryLegacyStorage(): {
  adapter: OfflineQueueStorageAdapter;
  rawMap: Map<string, string>;
} {
  const rawMap = new Map<string, string>();
  return {
    rawMap,
    adapter: {
      getItem: (k) => (rawMap.has(k) ? rawMap.get(k)! : null),
      setItem: (k, v) => {
        rawMap.set(k, v);
      },
      removeItem: (k) => {
        rawMap.delete(k);
      }
    }
  };
}

test('Fase B.1: Persistência migra para IndexedDB sem escrever novas filas em localStorage, minimiza imagens/PII e preserva entre sessões', async () => {
  const { adapter: idbAdapter, queues } = createMemoryAsyncOfflineQueueAdapter();
  const { adapter: legacyAdapter, rawMap: legacyRawMap } = createMemoryLegacyStorage();
  pnapStore.setOfflineQueueAsyncAdapter(idbAdapter);
  pnapStore.setOfflineQueueStorageAdapter(legacyAdapter);

  try {
    pnapStore.resetSessionState({ clearOfflineQueues: true });
    await pnapStore.flushOfflineQueuePersistence();

    const est = makeEstablishment({ establishmentId: 'est-lua-b1', provinceId: 'luanda' });
    pnapStore.syncLiveEstablishments('luanda', [est]);

    const actorA = makeActor('PENAL_CONTROL', 'luanda', 'est-lua-b1', 'uid-faseb-a').user;
    const actorB = makeActor('PENAL_CONTROL', 'luanda', 'est-lua-b1', 'uid-faseb-b').user;
    const dirA = makeActor('ESTABLISHMENT_DIRECTOR', 'luanda', 'est-lua-b1', 'uid-faseb-a').user;

    pnapStore.setActiveSessionUid(actorA.uid);
    await pnapStore.ensureOfflineQueueHydrated(actorA.uid);

    const ts = Date.now();
    const opAdm = `op-faseb-adm-${ts}`;
    const admRes = pnapStore.admitInmateOffline(actorA, {
      operationId: opAdm,
      provinceId: 'luanda',
      establishmentId: 'est-lua-b1',
      fullName: 'Detido Confidencial Offline',
      matricula: `2026-FB-${ts}`,
      biNumber: `0082${String(ts).slice(-5)}LA041`,
      dateOfBirth: '1993-04-12',
      gender: 'M',
      photoUrl: 'data:image/png;base64,AAAA_SENSITIVE_PHOTO_BLOB',
      admissionModality: 'MANDADO_JUDICIAL_MP',
      mandateNumber: `MND-FB-${ts}`,
      mandateIssueDate: '2026-04-10',
      courtName: 'Tribunal de Luanda',
      processNumber: `PROC-FB-${ts}`,
      crimeCategory: 'Furto',
      fatherName: '',
      motherName: '',
      neighborhood: '',
      emergencyContact: { name: '', relationship: '', phone: '' },
      integrityCheck: {
        integrityStatus: 'SEM_FERIMENTOS_VISIVEIS',
        escortingOfficerName: 'Agente Silva',
        escortingOfficerOrgan: 'SIC'
      },
      intakeProperty: {
        clothingItems: 'Camisa',
        biometricsCaptured: true,
        fingerprintCaptured: true
      }
    });
    assert.equal(admRes.success, true);

    const opRet = `op-faseb-ret-${ts}`;
    const retRes = pnapStore.registerOriginReturnAdmissionOffline(dirA, {
      operationId: opRet,
      provinceId: 'luanda',
      establishmentId: 'est-lua-b1',
      fullName: 'Conduzido Devolvido Secreto',
      escortingOfficerName: 'Agente Sousa',
      escortingOfficerOrgan: 'PNA',
      directorReturnOrderRef: `DESP-FB-${ts}`,
      returnReason: 'Mandado sem assinatura judicial.',
      integrityStatus: 'SEM_FERIMENTOS_VISIVEIS'
    });
    assert.equal(retRes.success, true);

    await pnapStore.flushOfflineQueuePersistence(actorA.uid);

    // Zero escritas em localStorage; persistência está exclusivamente no adaptador IndexedDB
    assert.equal(legacyRawMap.size, 0);
    assert.equal(queues.has(actorA.uid), true);

    const idbRecords = queues.get(actorA.uid) || [];
    assert.equal(idbRecords.length, 2);
    const serializedJson = JSON.stringify(idbRecords);
    // Minimização: nunca persiste DataURLs/imagens nem nomes completos no summaryLabel
    assert.equal(serializedJson.includes('data:image/'), false);
    assert.equal(serializedJson.includes('AAAA_SENSITIVE_PHOTO_BLOB'), false);
    assert.equal(idbRecords[0].summaryLabel?.includes('Detido Confidencial Offline'), false);
    assert.equal(idbRecords[1].summaryLabel?.includes('Conduzido Devolvido Secreto'), false);
    assert.equal(
      (idbRecords[0].requestPayload?.body?.intakeProperty as Record<string, unknown>)?.fingerprintCaptured,
      true
    );

    // Simular logout/bloqueio + reload (limpa RAM mas preserva IndexedDB por UID)
    pnapStore.resetSessionState({ clearOfflineQueues: false });
    assert.equal(queues.has(actorA.uid), true);
    assert.deepEqual(pnapStore.getOfflineSyncRecords(), []);

    // Outro UID inicia sessão: não vê nem lê nada da fila de A
    pnapStore.setActiveSessionUid(actorB.uid);
    await pnapStore.ensureOfflineQueueHydrated(actorB.uid);
    assert.deepEqual(pnapStore.getOfflineSyncRecords(), []);
    assert.equal(pnapStore.getOfflineSyncStatus(opAdm), undefined);

    // UID A autentica-se novamente após reload total -> hidrata de IndexedDB com operationId preservado
    pnapStore.resetSessionState({ clearOfflineQueues: false });
    pnapStore.setActiveSessionUid(actorA.uid);
    await pnapStore.ensureOfflineQueueHydrated(actorA.uid);

    const restored = pnapStore.getOfflineSyncRecords();
    assert.equal(restored.length, 2);
    const restoredAdm = restored.find((r) => r.operationId === opAdm);
    assert.ok(restoredAdm);
    assert.equal(restoredAdm.syncStatus, 'PENDING_SYNC');
    assert.equal(restoredAdm.requestPayload?.kind, 'ADMIT_INMATE');
    assert.equal(restoredAdm.requestPayload?.body.operationId, opAdm);

    const guard = pnapStore.getOfflineQueueWarningSummary();
    assert.equal(guard.hasWarning, true);
    assert.equal(guard.pendingCount, 2);
    assert.equal(guard.failedCount, 0);
  } finally {
    pnapStore.resetSessionState({ clearOfflineQueues: true });
    await pnapStore.flushOfflineQueuePersistence();
    pnapStore.setOfflineQueueAsyncAdapter(null);
    pnapStore.setOfflineQueueStorageAdapter(null);
    pnapStore.restoreLocalTestDemoSeed();
  }
});

test('Fase B.2: Minimização profunda de DataURLs/biometria e sanitização sem PII de resumos', () => {
  const minimized = minimizeOfflineMutationPayload({
    kind: 'ADMIT_INMATE',
    body: {
      operationId: 'op-min-1',
      profile: {
        fullName: 'Fulano Secreto',
        photoUrl: 'data:image/svg+xml;utf8,<svg/>',
        leftProfilePhotoUrl: 'data:image/jpeg;base64,BBB',
        rightProfilePhotoUrl: 'data:image/jpeg;base64,CCC',
        distinguishingMarksPhotoUrl: 'data:image/png;base64,DDD',
        fingerprintRef: 'data:application/octet-stream;base64,EEE',
        rawBiometricTemplate: 'A'.repeat(300),
        fingerprintCaptured: true
      }
    }
  });
  const str = JSON.stringify(minimized);
  assert.equal(str.includes('data:image'), false);
  assert.equal(str.includes('data:application'), false);
  assert.equal(str.includes('leftProfilePhotoUrl'), false);
  assert.equal(str.includes('rightProfilePhotoUrl'), false);
  assert.equal(str.includes('fingerprintRef'), false);
  assert.equal(str.includes('rawBiometricTemplate'), false);
  const profileOut = minimized.body.profile as Record<string, unknown>;
  assert.equal(profileOut.photoUrl, '');
  assert.equal(profileOut.fingerprintCaptured, true);

  assert.equal(
    buildNonPiiOfflineSummaryLabel('ADMIT_INMATE', {
      isReentry: false,
      provinceId: 'luanda',
      matricula: '2026-001'
    }),
    'Admissão FUR · 2026-001'
  );
  assert.equal(
    sanitizeOfflineSyncSummaryLabel(
      'ADMIT_INMATE',
      'Admissão · 2026-001 (Nome Completo Pessoal)'
    ),
    'Admissão · 2026-001'
  );
  assert.equal(
    sanitizeOfflineSyncSummaryLabel('JUVENILE_REFERRAL', 'Encaminhamento <16 · Menor Nome'),
    'Encaminhamento Jurisdicional (<16)'
  );

  // Classificação + Backoff
  assert.equal(
    classifyOfflineSyncError({ status: 502, code: 'INVALID_SERVER_RESPONSE' }).kind,
    'TRANSIENT'
  );
  assert.equal(
    classifyOfflineSyncError({ status: 401, code: 'FIREBASE_AUTH_REQUIRED' }).kind,
    'AUTH_PAUSED'
  );
  assert.equal(
    classifyOfflineSyncError({ status: 422, code: 'INCOMPLETE_ADMISSION_CONFIRMATION' }).kind,
    'DEFINITIVE'
  );
  assert.equal(computeOfflineRetryDelayMs(1, { baseMs: 2000, maxMs: 60000, randomFn: () => 0 }), 2000);
  assert.equal(computeOfflineRetryDelayMs(3, { baseMs: 2000, maxMs: 60000, randomFn: () => 0 }), 8000);
});

test('Fase B.3: Contratos estritos de confirmação rejeitam 2xx vazio, HTML, incompleto ou operationId trocado; SYNCED elimina payload e histórico local', async () => {
  const { adapter: idbAdapter, queues } = createMemoryAsyncOfflineQueueAdapter();
  pnapStore.setOfflineQueueAsyncAdapter(idbAdapter);

  // 1) Validação unitária de contratos para os 4 tipos
  assert.equal(validateOfflineMutationResponseContract('ADMIT_INMATE', 'op-1', {}).valid, false);
  assert.equal(
    validateOfflineMutationResponseContract('ADMIT_INMATE', 'op-1', '<html>200</html>').valid,
    false
  );
  assert.equal(
    validateOfflineMutationResponseContract('ADMIT_INMATE', 'op-1', { success: true }).valid,
    false
  );
  assert.equal(
    validateOfflineMutationResponseContract('ADMIT_INMATE', 'op-1', {
      success: true,
      inmate: { inmateId: 'inm-1' },
      admission: { admissionId: 'adm-1', inmateId: 'inm-1', lastOperationId: 'op-DIFERENTE' },
      process: { processId: 'proc-1' }
    }).valid,
    false
  );
  assert.equal(
    validateOfflineMutationResponseContract('RETURN_ORIGIN', 'op-r1', {
      success: true,
      admission: {
        admissionId: 'adm-r1',
        stage: 'HOMOLOGADO',
        lastOperationId: 'op-r1'
      }
    }).valid,
    false
  );
  assert.equal(
    validateOfflineMutationResponseContract('JUVENILE_REFERRAL', 'op-j1', {
      success: true,
      admission: { admissionId: 'adm-j1', stage: 'DEVOLVIDO_PROCEDENCIA', lastOperationId: 'op-j1' }
      // referral ausente
    }).valid,
    false
  );
  assert.equal(
    validateOfflineMutationResponseContract(
      'RESOLVE_PENDENCY',
      'op-p1',
      {
        success: true,
        inmate: { inmateId: 'inm-1' },
        admission: {
          admissionId: 'adm-1',
          inmateId: 'inm-1',
          lastOperationId: 'op-p1',
          pendingDocumentations: [{ pendencyId: 'pend-1', status: 'ABERTA' }]
        }
      },
      { admissionId: 'adm-1', pendencyId: 'pend-1' }
    ).valid,
    false
  );

  try {
    pnapStore.resetSessionState({ clearOfflineQueues: true });
    await pnapStore.flushOfflineQueuePersistence();

    const uid = 'uid-worker-b3';
    pnapStore.setActiveSessionUid(uid);
    await pnapStore.ensureOfflineQueueHydrated(uid);

    const opId = 'op-adm-worker-1';
    pnapStore.enqueueOfflineMutation({
      uid,
      operationId: opId,
      operationType: 'ADMIT_INMATE',
      summaryLabel: buildNonPiiOfflineSummaryLabel('ADMIT_INMATE', { matricula: '2026-W1' }),
      requestPayload: {
        kind: 'ADMIT_INMATE',
        body: { operationId: opId, provinceId: 'luanda', establishmentId: 'est-1' }
      }
    });

    let tokenValue: string | null = null;
    let currentTime = 1_700_000_000_000;
    let mode: 'BAD_2XX' | 'TIMEOUT_504' | 'VALID_REPLAY' = 'BAD_2XX';

    const worker = new OfflineSyncWorker({
      store: pnapStore,
      refreshIdToken: async () => tokenValue,
      isOnline: () => true,
      isApiReady: () => true,
      nowMs: () => currentTime,
      scheduleTimeout: () => setTimeout(() => {}, 100_000),
      clearScheduledTimeout: (h) => clearTimeout(h),
      executeMutation: async (payload: OfflineSerializedMutationPayload): Promise<OfflineMutationExecutionResult> => {
        assert.equal(payload.body.operationId, opId);
        if (mode === 'BAD_2XX') {
          // Resposta 2xx incompleta (ex.: apenas { success: true } sem FUR/Admissão/Processo)
          return { success: true };
        }
        if (mode === 'TIMEOUT_504') {
          throw Object.assign(new Error('Cold start Render 504'), {
            status: 504,
            code: 'HTTP_504'
          });
        }
        return {
          success: true,
          idempotentReplay: true,
          inmate: {
            inmateId: 'inm-w1',
            provinceId: 'luanda',
            establishmentId: 'est-1',
            pavilionId: 'pav-rec',
            blockId: 'blk-rec-1',
            cellId: 'cell-rec-01',
            currentStatus: 'ATIVO',
            custodyState: 'ATIVO_NA_UNIDADE',
            profile: {
              matricula: '2026-W1',
              fullName: 'Recluso Worker B3',
              biNumber: '009988776LA041',
              dateOfBirth: '1990-01-01',
              gender: 'M',
              fatherName: '',
              motherName: '',
              neighborhood: '',
              emergencyContact: { name: '', relationship: '', phone: '' }
            },
            legal: {
              legalStatus: 'PREVENTIVO',
              crimeCategory: 'Furto',
              totalSentenceYears: 0,
              totalSentenceMonths: 0
            },
            health: {},
            rehabilitation: {}
          } as unknown as OfflineMutationExecutionResult['inmate'],
          admission: {
            admissionId: 'adm-w1',
            inmateId: 'inm-w1',
            lastOperationId: opId,
            processedOperationIds: [opId]
          } as unknown as OfflineMutationExecutionResult['admission'],
          process: {
            processId: 'proc-w1'
          } as unknown as OfflineMutationExecutionResult['process']
        };
      }
    });

    // 1) Token nulo -> pausa para reautenticação sem SYNC_FAILED
    const pauseRes = await worker.drainQueue({ forceDue: true });
    assert.equal(pauseRes.pausedForAuth, true);
    assert.equal(pnapStore.getOfflineSyncStatus(opId), 'PENDING_SYNC');

    // 2) Token válido + resposta 2xx incompleta -> NUNCA marca SYNCED; vai para SYNC_FAILED preservando payload & operationId
    tokenValue = 'valid-token';
    const bad2xxRes = await worker.resumeAfterAuth();
    assert.equal(bad2xxRes.synced, 0);
    assert.equal(pnapStore.getOfflineSyncStatus(opId), 'SYNC_FAILED');
    const failedRec = pnapStore.getOfflineSyncRecords()[0];
    assert.equal(failedRec.errorCode, 'INCOMPLETE_ADMISSION_CONFIRMATION');
    assert.equal(failedRec.requestPayload?.body.operationId, opId);

    // 3) Retry manual mantendo o MESMO operationId -> falha 504 -> volta a PENDING_SYNC com backoff
    mode = 'TIMEOUT_504';
    const fail504Res = await worker.retryOperationNow(opId, { regenerateOperationId: false });
    assert.equal(fail504Res.synced, 0);
    assert.equal(pnapStore.getOfflineSyncStatus(opId), 'PENDING_SYNC');
    const after504 = pnapStore.getOfflineSyncRecords()[0];
    assert.equal(after504.failureKind, 'TRANSIENT');
    assert.equal(after504.operationId, opId);
    assert.ok(after504.nextRetryAt);

    // 4) Contrato completo válido -> SYNCED -> elimina completamente registo e payload da fila e do IndexedDB
    currentTime += 20_000;
    mode = 'VALID_REPLAY';
    const okRes = await worker.drainQueue({ forceDue: false });
    assert.equal(okRes.synced, 1);
    await pnapStore.flushOfflineQueuePersistence(uid);

    assert.equal(pnapStore.getOfflineSyncStatus(opId), 'SYNCED');
    assert.equal(pnapStore.getOfflineSyncRecords().length, 0);
    assert.equal(pnapStore.getActionableOfflineSyncRecords().length, 0);
    assert.equal(queues.has(uid), false);
    assert.equal(pnapStore.getOfflineQueueWarningSummary().hasWarning, false);
    worker.resetWorkerState();
  } finally {
    pnapStore.resetSessionState({ clearOfflineQueues: true });
    await pnapStore.flushOfflineQueuePersistence();
    pnapStore.setOfflineQueueAsyncAdapter(null);
    pnapStore.restoreLocalTestDemoSeed();
  }
});

test('Fase B.4: Concorrência entre abas (navigator.locks + fallback lease IndexedDB) e dupla confirmação obrigatória no 409', async () => {
  const { adapter: sharedIdbAdapter, leases } = createMemoryAsyncOfflineQueueAdapter();
  pnapStore.setOfflineQueueAsyncAdapter(sharedIdbAdapter);

  try {
    pnapStore.resetSessionState({ clearOfflineQueues: true });
    await pnapStore.flushOfflineQueuePersistence();

    const uid = 'uid-worker-b4';
    pnapStore.setActiveSessionUid(uid);
    await pnapStore.ensureOfflineQueueHydrated(uid);

    const opConflict = 'op-legacy-conflict-409';
    pnapStore.enqueueOfflineMutation({
      uid,
      operationId: opConflict,
      operationType: 'RETURN_ORIGIN',
      summaryLabel: buildNonPiiOfflineSummaryLabel('RETURN_ORIGIN', { orderRef: 'DESP-LEGADO' }),
      requestPayload: {
        kind: 'RETURN_ORIGIN',
        body: { operationId: opConflict, directorReturnOrderRef: 'DESP-LEGADO' }
      }
    });

    // A) Testar navigator.locks exclusivo entre duas instâncias/abas simultâneas
    const heldWebLocks = new Set<string>();
    const mockNavLocks: LockManagerLike = {
      async request(name, opts, cb) {
        if (opts.ifAvailable && heldWebLocks.has(name)) {
          return cb(null);
        }
        heldWebLocks.add(name);
        try {
          return await cb({ name });
        } finally {
          heldWebLocks.delete(name);
        }
      }
    };

    const sentFromWebLocks: string[] = [];
    const executeWithDelay = async (
      payload: OfflineSerializedMutationPayload
    ): Promise<OfflineMutationExecutionResult> => {
      const sentId = String(payload.body.operationId || '');
      sentFromWebLocks.push(sentId);
      await new Promise((r) => setTimeout(r, 25));
      if (sentId === opConflict) {
        throw Object.assign(new Error('Registo legado sem payloadHash exige conferência manual.'), {
          status: 409,
          code: 'LEGACY_OPERATION_REQUIRES_REVIEW'
        });
      }
      return {
        success: true,
        admission: {
          admissionId: 'adm-ret-ok',
          stage: 'DEVOLVIDO_PROCEDENCIA',
          lastOperationId: sentId,
          processedOperationIds: [sentId],
          integrityCheck: { returnedToOrigin: true, directorReturnOrderRef: 'DESP-LEGADO' }
        } as unknown as OfflineMutationExecutionResult['admission']
      };
    };

    const tab1 = new OfflineSyncWorker({
      store: pnapStore,
      refreshIdToken: async () => 'valid-token',
      isOnline: () => true,
      isApiReady: () => true,
      navigatorLocks: mockNavLocks,
      workerInstanceId: 'tab-1',
      scheduleTimeout: () => setTimeout(() => {}, 100_000),
      clearScheduledTimeout: (h) => clearTimeout(h),
      executeMutation: executeWithDelay
    });
    const tab2 = new OfflineSyncWorker({
      store: pnapStore,
      refreshIdToken: async () => 'valid-token',
      isOnline: () => true,
      isApiReady: () => true,
      navigatorLocks: mockNavLocks,
      workerInstanceId: 'tab-2',
      scheduleTimeout: () => setTimeout(() => {}, 100_000),
      clearScheduledTimeout: (h) => clearTimeout(h),
      executeMutation: executeWithDelay
    });

    await Promise.all([tab1.drainQueue({ forceDue: true }), tab2.drainQueue({ forceDue: true })]);
    assert.equal(sentFromWebLocks.length, 1);
    assert.equal(pnapStore.getOfflineSyncStatus(opConflict), 'SYNC_FAILED');

    // B) Testar fallback de lease via IndexedDB quando navigator.locks está ausente
    leases.clear();
    const opLease = 'op-lease-concurrency-1';
    pnapStore.enqueueOfflineMutation({
      uid,
      operationId: opLease,
      operationType: 'RETURN_ORIGIN',
      summaryLabel: buildNonPiiOfflineSummaryLabel('RETURN_ORIGIN', { orderRef: 'DESP-LEASE' }),
      requestPayload: {
        kind: 'RETURN_ORIGIN',
        body: { operationId: opLease, directorReturnOrderRef: 'DESP-LEASE' }
      }
    });
    const sentFromLease: string[] = [];
    const executeLease = async (
      payload: OfflineSerializedMutationPayload
    ): Promise<OfflineMutationExecutionResult> => {
      const sentId = String(payload.body.operationId || '');
      sentFromLease.push(sentId);
      await new Promise((r) => setTimeout(r, 25));
      return {
        success: true,
        admission: {
          admissionId: 'adm-lease-ok',
          stage: 'DEVOLVIDO_PROCEDENCIA',
          lastOperationId: sentId,
          processedOperationIds: [sentId],
          integrityCheck: { returnedToOrigin: true, directorReturnOrderRef: 'DESP-LEASE' }
        } as unknown as OfflineMutationExecutionResult['admission']
      };
    };
    const leaseTabA = new OfflineSyncWorker({
      store: pnapStore,
      refreshIdToken: async () => 'valid-token',
      isOnline: () => true,
      isApiReady: () => true,
      navigatorLocks: null,
      workerInstanceId: 'lease-tab-a',
      scheduleTimeout: () => setTimeout(() => {}, 100_000),
      clearScheduledTimeout: (h) => clearTimeout(h),
      executeMutation: executeLease
    });
    const leaseTabB = new OfflineSyncWorker({
      store: pnapStore,
      refreshIdToken: async () => 'valid-token',
      isOnline: () => true,
      isApiReady: () => true,
      navigatorLocks: null,
      workerInstanceId: 'lease-tab-b',
      scheduleTimeout: () => setTimeout(() => {}, 100_000),
      clearScheduledTimeout: (h) => clearTimeout(h),
      executeMutation: executeLease
    });
    await Promise.all([
      leaseTabA.drainQueue({ forceDue: true }),
      leaseTabB.drainQueue({ forceDue: true })
    ]);
    assert.equal(sentFromLease.length, 1);
    assert.equal(leases.has(uid), false); // Lease libertado após conclusão

    // C) Guard de dupla confirmação em 409: tentar regenerar operationId SEM conflictReviewConfirmed falha (fail-closed)
    const unconfirmedRetry = await tab1.retryOperationNow(opConflict, {
      regenerateOperationId: true
    });
    assert.equal(unconfirmedRetry.processed, 0);
    assert.equal(pnapStore.getOfflineSyncStatus(opConflict), 'SYNC_FAILED');

    // Com revisão + segunda confirmação explícita -> gera novo operationId e conclui
    const confirmedRetry = await tab1.retryOperationNow(opConflict, {
      regenerateOperationId: true,
      conflictReviewConfirmed: true
    });
    assert.equal(confirmedRetry.synced, 1);
    assert.equal(sentFromWebLocks.length, 2);
    assert.notEqual(sentFromWebLocks[1], opConflict);
    assert.equal(pnapStore.getOfflineSyncStatus(opConflict), undefined);

    tab1.resetWorkerState();
    tab2.resetWorkerState();
    leaseTabA.resetWorkerState();
    leaseTabB.resetWorkerState();
  } finally {
    pnapStore.resetSessionState({ clearOfflineQueues: true });
    await pnapStore.flushOfflineQueuePersistence();
    pnapStore.setOfflineQueueAsyncAdapter(null);
    pnapStore.restoreLocalTestDemoSeed();
  }
});

test('Fase B.5: Migração segura localStorage -> IndexedDB (sucesso com verificação vs. bloqueio com recuperação guiada sem perda de dados)', async () => {
  const uid = 'uid-mig-b5';
  const legacyKey = buildOfflineQueueStorageKey(uid);

  // Caso 1: Migração bem-sucedida remove DataURL/PII, verifica leitura no IndexedDB e só então apaga localStorage
  {
    const { adapter: idbAdapter, queues } = createMemoryAsyncOfflineQueueAdapter();
    const { adapter: legacyAdapter, rawMap } = createMemoryLegacyStorage();
    rawMap.set(
      legacyKey,
      JSON.stringify([
        {
          operationId: 'op-mig-1',
          operationType: 'ADMIT_INMATE',
          uid,
          syncStatus: 'PENDING_SYNC',
          summaryLabel: 'Admissão · MAT-99 (Nome Confidencial)',
          requestPayload: {
            kind: 'ADMIT_INMATE',
            body: {
              operationId: 'op-mig-1',
              profile: {
                fullName: 'Nome Confidencial',
                photoUrl: 'data:image/png;base64,OLD_PHOTO'
              }
            }
          },
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
          attempts: 1
        },
        {
          operationId: 'op-mig-old-synced',
          operationType: 'RETURN_ORIGIN',
          uid,
          syncStatus: 'SYNCED',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
          attempts: 1
        }
      ])
    );

    pnapStore.setOfflineQueueAsyncAdapter(idbAdapter);
    pnapStore.setOfflineQueueStorageAdapter(legacyAdapter);
    pnapStore.setActiveSessionUid(uid);
    const migStatus = await pnapStore.ensureOfflineQueueHydrated(uid);

    assert.equal(migStatus?.state, 'MIGRATED');
    assert.equal(pnapStore.isOfflineQueueMigrationBlocked(uid), false);
    assert.equal(rawMap.has(legacyKey), false); // Removida apenas após verificação
    const idbItems = queues.get(uid) || [];
    assert.equal(idbItems.length, 1); // Histórico SYNCED legado descartado; PENDING_SYNC preservado
    assert.equal(idbItems[0].operationId, 'op-mig-1');
    assert.equal(idbItems[0].summaryLabel, 'Admissão · MAT-99');
    assert.equal(JSON.stringify(idbItems).includes('OLD_PHOTO'), false);

    pnapStore.resetSessionState({ clearOfflineQueues: true });
    await pnapStore.flushOfflineQueuePersistence();
  }

  // Caso 2: Falha de escrita no IndexedDB -> bloqueia migração, preserva localStorage intacto e exige recuperação explícita
  {
    const { adapter: failingWriteAdapter } = createMemoryAsyncOfflineQueueAdapter({
      failWrites: true
    });
    const { adapter: legacyAdapter, rawMap } = createMemoryLegacyStorage();
    const legacyJson = JSON.stringify([
      {
        operationId: 'op-mig-blocked-1',
        operationType: 'RETURN_ORIGIN',
        uid,
        syncStatus: 'PENDING_SYNC',
        summaryLabel: 'Devolução · DESP-1 (Pessoa X)',
        requestPayload: {
          kind: 'RETURN_ORIGIN',
          body: { operationId: 'op-mig-blocked-1', directorReturnOrderRef: 'DESP-1' }
        },
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
        attempts: 0
      }
    ]);
    rawMap.set(legacyKey, legacyJson);

    pnapStore.setOfflineQueueAsyncAdapter(failingWriteAdapter);
    pnapStore.setOfflineQueueStorageAdapter(legacyAdapter);
    pnapStore.setActiveSessionUid(uid);
    const migStatus = await pnapStore.ensureOfflineQueueHydrated(uid);

    assert.equal(migStatus?.state, 'BLOCKED');
    assert.equal(migStatus?.code, 'INDEXEDDB_MIGRATION_FAILED');
    assert.ok((migStatus?.recoverySteps?.length || 0) >= 4);
    assert.equal(pnapStore.isOfflineQueueMigrationBlocked(uid), true);
    assert.equal(rawMap.get(legacyKey), legacyJson); // Dados preservados!

    // Worker recusa drenar enquanto migração estiver bloqueada
    let workerCalled = false;
    const blockedWorker = new OfflineSyncWorker({
      store: pnapStore,
      refreshIdToken: async () => 'valid-token',
      isOnline: () => true,
      isApiReady: () => true,
      executeMutation: async () => {
        workerCalled = true;
        return { success: true };
      }
    });
    const drainBlocked = await blockedWorker.drainQueue({ forceDue: true });
    assert.equal(drainBlocked.processed, 0);
    assert.equal(workerCalled, false);
    assert.equal(blockedWorker.getSnapshot().migrationBlocked, true);

    // Exportação segura remove PII de resumo e exige confirmação booleana explícita antes de libertar
    const exported = pnapStore.exportBlockedLegacyQueueJson(uid) || '';
    assert.equal(exported.includes('Pessoa X'), false);
    assert.equal(pnapStore.acknowledgeBackupAndReleaseLegacyQueue(uid, false), false);
    assert.equal(rawMap.has(legacyKey), true);
    assert.equal(pnapStore.acknowledgeBackupAndReleaseLegacyQueue(uid, true), true);
    assert.equal(rawMap.has(legacyKey), false);

    pnapStore.resetSessionState({ clearOfflineQueues: true });
    await pnapStore.flushOfflineQueuePersistence();
  }

  // Caso 3: JSON corrompido em localStorage -> bloqueia sem apagar
  try {
    const { adapter: idbAdapter } = createMemoryAsyncOfflineQueueAdapter();
    const { adapter: legacyAdapter, rawMap } = createMemoryLegacyStorage();
    rawMap.set(legacyKey, '{corrupt-legacy-json');

    pnapStore.setOfflineQueueAsyncAdapter(idbAdapter);
    pnapStore.setOfflineQueueStorageAdapter(legacyAdapter);
    pnapStore.setActiveSessionUid(uid);
    const migStatus = await pnapStore.ensureOfflineQueueHydrated(uid);

    assert.equal(migStatus?.state, 'BLOCKED');
    assert.equal(migStatus?.code, 'LEGACY_QUEUE_CORRUPT_JSON');
    assert.equal(rawMap.get(legacyKey), '{corrupt-legacy-json');
  } finally {
    pnapStore.resetSessionState({ clearOfflineQueues: true });
    await pnapStore.flushOfflineQueuePersistence();
    pnapStore.setOfflineQueueAsyncAdapter(null);
    pnapStore.setOfflineQueueStorageAdapter(null);
    pnapStore.restoreLocalTestDemoSeed();
  }
});

test('Fase B.6: Servidor HTTP devolvendo 200 HTML/vazio não passa silenciosamente por confirmação JSON', async () => {
  const server = createServer((req, res) => {
    if (req.url === '/empty-200') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end('');
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end('<html><body>Captive Portal</body></html>');
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const { port } = server.address() as AddressInfo;
    const parse2xxStrict = async (path: string) => {
      const response = await fetch(`http://127.0.0.1:${port}${path}`, { method: 'POST' });
      const rawText = await response.text();
      if (!rawText.trim()) {
        throw Object.assign(new Error('Resposta vazia'), {
          status: 502,
          code: 'INVALID_SERVER_RESPONSE'
        });
      }
      try {
        return JSON.parse(rawText);
      } catch {
        throw Object.assign(new Error('Conteúdo HTML inesperado'), {
          status: 502,
          code: 'INVALID_SERVER_RESPONSE'
        });
      }
    };

    await assert.rejects(() => parse2xxStrict('/empty-200'), (err: { code?: string }) => {
      assert.equal(err.code, 'INVALID_SERVER_RESPONSE');
      return true;
    });
    await assert.rejects(() => parse2xxStrict('/html-200'), (err: { code?: string }) => {
      assert.equal(err.code, 'INVALID_SERVER_RESPONSE');
      return true;
    });
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('Fase B.7: OfflineSyncWorker coalesce chamadas pré-lock (isAcquirePending) e aborta re-drain após troca de UID', async () => {
  const { adapter: idbAdapter } = createMemoryAsyncOfflineQueueAdapter();
  pnapStore.setOfflineQueueAsyncAdapter(idbAdapter);

  try {
    pnapStore.resetSessionState({ clearOfflineQueues: true });
    await pnapStore.flushOfflineQueuePersistence();

    const uidA = 'uid-prelock-a';
    const uidB = 'uid-prelock-b';
    pnapStore.setActiveSessionUid(uidA);
    await pnapStore.ensureOfflineQueueHydrated(uidA);

    const op1 = 'op-prelock-1';
    pnapStore.enqueueOfflineMutation({
      uid: uidA,
      operationId: op1,
      operationType: 'RETURN_ORIGIN',
      summaryLabel: buildNonPiiOfflineSummaryLabel('RETURN_ORIGIN', { orderRef: 'DESP-PRE-1' }),
      requestPayload: {
        kind: 'RETURN_ORIGIN',
        body: { operationId: op1, directorReturnOrderRef: 'DESP-PRE-1' }
      }
    });

    const originalHydrate = pnapStore.ensureOfflineQueueHydrated.bind(pnapStore);
    let releaseHydrate!: () => void;
    const hydrateGate = new Promise<void>((resolve) => {
      releaseHydrate = resolve;
    });

    let activeUid: string | null = uidA;
    let hydrateCalls = 0;
    const wrappedStore: OfflineSyncWorkerStoreBinding = {
      getActiveSessionUid: () => activeUid,
      getOfflineSyncRecords: (u) => pnapStore.getOfflineSyncRecords(u),
      ensureOfflineQueueHydrated: async (u) => {
        hydrateCalls += 1;
        if (hydrateCalls === 1) {
          await hydrateGate;
        }
        return originalHydrate(u);
      },
      isOfflineQueueMigrationBlocked: (u) => pnapStore.isOfflineQueueMigrationBlocked(u),
      getOfflineQueueMigrationStatus: (u) => pnapStore.getOfflineQueueMigrationStatus(u),
      getOfflineQueueAsyncAdapter: () => pnapStore.getOfflineQueueAsyncAdapter(),
      markOfflineOperationSynced: (id, target, u) =>
        pnapStore.markOfflineOperationSynced(id, target, u),
      recordApiMutationOutcomeFailure: (params) =>
        pnapStore.recordApiMutationOutcomeFailure(params),
      prepareOfflineOperationForManualRetry: (id, opts, u) =>
        pnapStore.prepareOfflineOperationForManualRetry(id, opts, u),
      discardOfflineOperation: (id, u) => pnapStore.discardOfflineOperation(id, u),
      upsertLiveInmate: (inm) => pnapStore.upsertLiveInmate(inm),
      upsertLiveAdmission: (adm) => pnapStore.upsertLiveAdmission(adm)
    };

    let executedCount = 0;
    const executedOps: string[] = [];
    const worker = new OfflineSyncWorker({
      store: wrappedStore,
      refreshIdToken: async () => 'valid-token',
      isOnline: () => true,
      isApiReady: () => true,
      scheduleTimeout: () => setTimeout(() => {}, 100_000),
      clearScheduledTimeout: (h) => clearTimeout(h),
      executeMutation: async (payload: OfflineSerializedMutationPayload) => {
        executedCount += 1;
        const opId = String(payload.body.operationId || '');
        executedOps.push(opId);
        // While executing op1, switch session to uidB so any pending drainRequestedWhileBusy aborts cleanly
        if (executedCount === 1) {
          activeUid = uidB;
          pnapStore.setActiveSessionUid(uidB);
        }
        return {
          success: true,
          admission: {
            admissionId: `adm-${opId}`,
            stage: 'DEVOLVIDO_PROCEDENCIA',
            lastOperationId: opId,
            processedOperationIds: [opId],
            integrityCheck: { returnedToOrigin: true, directorReturnOrderRef: 'DESP-PRE-1' }
          } as unknown as OfflineMutationExecutionResult['admission']
        };
      }
    });

    // Two overlapping drainQueue calls before hydration finishes
    const p1 = worker.drainQueue({ forceDue: true });
    const p2 = worker.drainQueue({ forceDue: true });
    await Promise.resolve();
    releaseHydrate();
    await Promise.all([p1, p2]);
    // Flush queued microtask from drainRequestedWhileBusy
    await new Promise((r) => setTimeout(r, 15));

    assert.equal(hydrateCalls, 1);
    assert.equal(executedCount, 1);
    assert.deepEqual(executedOps, [op1]);
    assert.equal(pnapStore.getOfflineSyncStatus(op1, uidA), 'SYNCED');
    worker.resetWorkerState();
  } finally {
    pnapStore.resetSessionState({ clearOfflineQueues: true });
    await pnapStore.flushOfflineQueuePersistence();
    pnapStore.setOfflineQueueAsyncAdapter(null);
    pnapStore.restoreLocalTestDemoSeed();
  }
});

