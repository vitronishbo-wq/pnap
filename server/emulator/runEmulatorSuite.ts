import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { initializeApp as initializeClientApp, deleteApp as deleteClientApp } from 'firebase/app';
import {
  connectAuthEmulator,
  getAuth as getClientAuth,
  signInWithCustomToken,
  signOut as clientSignOut
} from 'firebase/auth';
import {
  collection,
  connectFirestoreEmulator,
  doc,
  getDoc,
  getDocs,
  getFirestore as getClientFirestore,
  limit,
  query,
  setDoc
} from 'firebase/firestore';
import firebaseAppletConfig from '../../firebase-applet-config.json';
import { createApp } from '../../server';
import { getFirebaseAdminServices, resetCachedFirebaseAdminServicesForTests } from '../firebaseAdmin';
import {
  admitInmateTransactional,
  resolveAdmissionPendencyTransactional,
  StateMachineError,
  type ActorContext
} from '../stateMachine';
import type {
  EstablishmentProfile,
  Inmate,
  PnapUser,
  ProvinceId,
  ProvinceStatistics
} from '../../src/types/pnap';

function requireEmulatorEnv(): { fsHost: string; authHost: string; databaseId: string; projectId: string } {
  const fsHost = process.env.FIRESTORE_EMULATOR_HOST?.trim() || '';
  const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST?.trim() || '';
  if (!fsHost || !authHost) {
    throw new Error(
      'EMULATOR_ENV_REQUIRED: Defina FIRESTORE_EMULATOR_HOST e FIREBASE_AUTH_EMULATOR_HOST (ex.: via scripts/run-firebase-emulator-tests.sh).'
    );
  }
  const databaseId =
    process.env.FIREBASE_DATABASE_ID?.trim() ||
    firebaseAppletConfig.firestoreDatabaseId ||
    'ai-studio-pnapadministraop-4ed3b5c9-d5e9-4068-a657-b2cf6b136980';
  const projectId =
    process.env.FIREBASE_PROJECT_ID?.trim() ||
    firebaseAppletConfig.projectId ||
    'gen-lang-client-0559607571';

  process.env.FIREBASE_DATABASE_ID = databaseId;
  process.env.FIREBASE_PROJECT_ID = projectId;
  return { fsHost, authHost, databaseId, projectId };
}

function makeEstablishmentFixture(estId: string, provinceId: ProvinceId): EstablishmentProfile {
  return {
    establishmentId: estId,
    provinceId,
    name: `Estabelecimento Teste ${provinceId.toUpperCase()}`,
    code: estId.toUpperCase(),
    type: 'CENTRAL',
    securityLevel: 'MEDIA',
    genderPolicy: 'MASCULINO',
    directorName: 'Diretor Teste',
    address: 'Luanda',
    totalCapacity: 100,
    activeInmatesCount: 0,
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
            name: 'Bloco Receção',
            code: 'REC-1',
            securityLevel: 'MEDIA',
            cells: [
              {
                cellId: 'cell-rec-01',
                code: 'REC-01',
                capacity: 20,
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

function makeStatsFixture(provinceId: ProvinceId): ProvinceStatistics {
  return {
    periodId: provinceId,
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

function makePnapUserFixture(
  uid: string,
  role: PnapUser['assignments']['role'],
  provinceId: ProvinceId | 'all',
  estId?: string
): PnapUser {
  return {
    uid,
    profile: {
      uid,
      fullName: `Operador ${uid}`,
      email: `${uid}@pnap.gov.ao`,
      status: 'active',
      badgeNumber: `PNAP-${uid}`,
      rank: role,
      phone: '+244923000000'
    },
    assignments: {
      role,
      assignedProvinceId: provinceId,
      ...(estId ? { assignedEstablishmentId: estId } : {}),
      permissions: []
    }
  };
}

function makeAdmissionPayload(overrides: {
  inmateId: string;
  matricula: string;
  biNumber?: string;
  idDocumentType?: 'BI' | 'SEM_DOCUMENTO';
  idDocumentNumber?: string;
  operationId: string;
}): Parameters<typeof admitInmateTransactional>[2] {
  return {
    inmateId: overrides.inmateId,
    operationId: overrides.operationId,
    provinceId: 'luanda',
    establishmentId: 'est-emu-lua-1',
    isInitialTriage: true,
    profile: {
      inmateId: overrides.inmateId,
      fullName: `Recluso Emulator ${overrides.inmateId}`,
      matricula: overrides.matricula,
      gender: 'M',
      dateOfBirth: '1991-03-15',
      idDocumentType: overrides.idDocumentType ?? 'BI',
      ...(overrides.idDocumentNumber !== undefined
        ? { idDocumentNumber: overrides.idDocumentNumber }
        : overrides.idDocumentType === 'SEM_DOCUMENTO'
        ? {
            noDocumentReason: 'Indocumentado na captura',
            provisionalVerificationMethod: 'Auto de verificação provisória'
          }
        : { idDocumentNumber: overrides.biNumber || '004499112LA041' }),
      ...(overrides.biNumber !== undefined
        ? { biNumber: overrides.biNumber }
        : overrides.idDocumentType === 'SEM_DOCUMENTO'
        ? {}
        : { biNumber: '004499112LA041' }),
      fatherName: '',
      motherName: '',
      neighborhood: '',
      provinceOfOrigin: 'Luanda',
      photoUrl: '',
      emergencyContact: { name: '', relationship: '', phone: '' }
    } as Inmate['profile'],
    legal: {
      legalStatus: 'DETIDO',
      crimeCategory: 'Furto',
      penalCodeArticle: 'Artigo 392.º (Furto)',
      totalSentenceYears: 0,
      totalSentenceMonths: 0
    } as Inmate['legal'],
    admission: {
      admissionModality: 'MANDADO_JUDICIAL_MP',
      mandateNumber: `MND-EMU-${overrides.inmateId}`,
      mandateIssueDate: '2026-05-01',
      courtName: 'Tribunal Provincial de Luanda',
      processNumber: `PROC-EMU-${overrides.inmateId}`,
      custodyReason: 'Cumprimento de mandado judicial em fase de emulador.'
    } as NonNullable<Inmate['admission']>,
    integrityCheck: {
      integrityStatus: 'SEM_FERIMENTOS_VISIVEIS',
      originEntity: 'Esquadra da Maianga',
      escortingOfficerName: 'Agente Emulator',
      escortingOfficerOrgan: 'SIC'
    }
  };
}

async function assertPermissionDenied(fn: () => Promise<unknown>, label: string): Promise<void> {
  let denied = false;
  try {
    await fn();
  } catch (err: unknown) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : '';
    const msg = err instanceof Error ? err.message : String(err);
    if (/permission-denied|PERMISSION_DENIED|insufficient permissions/i.test(`${code} ${msg}`)) {
      denied = true;
    } else {
      throw err;
    }
  }
  assert.equal(denied, true, `Esperado PERMISSION_DENIED para: ${label}`);
}

async function clearEmulatorFirestore(fsHost: string, projectId: string, databaseId: string): Promise<void> {
  const url = `http://${fsHost}/emulator/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(databaseId)}/documents`;
  const res = await fetch(url, { method: 'DELETE' });
  if (!res.ok) {
    throw new Error(`Falha ao limpar Firestore Emulator (${res.status})`);
  }
}

async function clearEmulatorAuth(authHost: string, projectId: string): Promise<void> {
  const url = `http://${authHost}/emulator/v1/projects/${encodeURIComponent(projectId)}/accounts`;
  const res = await fetch(url, { method: 'DELETE' });
  if (!res.ok) {
    throw new Error(`Falha ao limpar Auth Emulator (${res.status})`);
  }
}

async function main() {
  const { fsHost, authHost, databaseId, projectId } = requireEmulatorEnv();
  resetCachedFirebaseAdminServicesForTests();
  const { auth: adminAuth, db } = getFirebaseAdminServices();

  await clearEmulatorFirestore(fsHost, projectId, databaseId);
  await clearEmulatorAuth(authHost, projectId);

  const clientApp = initializeClientApp(
    {
      apiKey: firebaseAppletConfig.apiKey,
      authDomain: firebaseAppletConfig.authDomain,
      projectId,
      storageBucket: firebaseAppletConfig.storageBucket,
      messagingSenderId: firebaseAppletConfig.messagingSenderId,
      appId: firebaseAppletConfig.appId
    },
    `emu-client-${Date.now()}`
  );
  const clientAuth = getClientAuth(clientApp);
  const clientDb = getClientFirestore(clientApp, databaseId);
  const [fsHostname, fsPortStr] = fsHost.split(':');
  connectFirestoreEmulator(clientDb, fsHostname || '127.0.0.1', Number(fsPortStr) || 8080);
  connectAuthEmulator(clientAuth, authHost.startsWith('http') ? authHost : `http://${authHost}`, {
    disableWarnings: true
  });

  try {
    // Seed base entities in Emulator
    const adminUid = 'emu-central-admin';
    const penalLuaUid = 'emu-penal-lua';
    const healthLuaUid = 'emu-health-lua';
    const penalHuaUid = 'emu-penal-hua';

    const users: PnapUser[] = [
      makePnapUserFixture(adminUid, 'CENTRAL_ADMIN', 'all'),
      makePnapUserFixture(penalLuaUid, 'PENAL_CONTROL', 'luanda', 'est-emu-lua-1'),
      makePnapUserFixture(healthLuaUid, 'HEALTH_SPECIALIST', 'luanda', 'est-emu-lua-1'),
      makePnapUserFixture(penalHuaUid, 'PENAL_CONTROL', 'huambo', 'est-emu-hua-1')
    ];

    for (const u of users) {
      await adminAuth.createUser({
        uid: u.uid,
        email: u.profile.email,
        emailVerified: true,
        displayName: u.profile.fullName
      });
      await db.collection('pnap_users').doc(u.uid).set(u);
    }

    await db.collection('pnap_admins').doc(adminUid).set({
      uid: adminUid,
      email: `${adminUid}@pnap.gov.ao`,
      role: 'CENTRAL_ADMIN',
      createdAt: new Date()
    });

    await db
      .collection('pnap_establishments')
      .doc('est-emu-lua-1')
      .set(makeEstablishmentFixture('est-emu-lua-1', 'luanda'));
    await db
      .collection('pnap_establishments')
      .doc('est-emu-hua-1')
      .set(makeEstablishmentFixture('est-emu-hua-1', 'huambo'));
    await db.collection('pnap_province_stats').doc('luanda').set(makeStatsFixture('luanda'));
    await db.collection('pnap_province_stats').doc('huambo').set(makeStatsFixture('huambo'));

    // =========================================================================
    // 1. REAL FIRESTORE MVCC TRANSACTIONS (BI Locks, Promotion, Replay, Pendency)
    // =========================================================================
    const penalActor: ActorContext = {
      user: users[1],
      ipAddress: '127.0.0.1'
    };

    const sharedBi = '005577889LA042';
    const [concA, concB] = await Promise.allSettled([
      admitInmateTransactional(
        db,
        penalActor,
        makeAdmissionPayload({
          inmateId: 'inm-emu-conc-1',
          matricula: '2026-EMU-C1',
          biNumber: sharedBi,
          operationId: 'op-emu-conc-1'
        })
      ),
      admitInmateTransactional(
        db,
        penalActor,
        makeAdmissionPayload({
          inmateId: 'inm-emu-conc-2',
          matricula: '2026-EMU-C2',
          biNumber: sharedBi,
          operationId: 'op-emu-conc-2'
        })
      )
    ]);
    const fulfilledCount = [concA, concB].filter((r) => r.status === 'fulfilled').length;
    const rejectedCount = [concA, concB].filter((r) => r.status === 'rejected').length;
    assert.equal(fulfilledCount, 1, 'MVCC deve permitir exatamente 1 admissão concorrente com mesmo BI');
    assert.equal(rejectedCount, 1, 'Segunda admissão concorrente com mesmo BI deve abortar');

    // Replay idêntico vs conflito 409
    const winner = concA.status === 'fulfilled' ? concA.value : (concB as PromiseFulfilledResult<Awaited<ReturnType<typeof admitInmateTransactional>>>).value;
    const winningOpId = winner.admission.lastOperationId!;
    const winningInmateId = winner.inmate.inmateId;
    const winningMat = winner.inmate.profile.matricula;

    const replaySame = await admitInmateTransactional(
      db,
      penalActor,
      makeAdmissionPayload({
        inmateId: winningInmateId,
        matricula: winningMat,
        biNumber: sharedBi,
        operationId: winningOpId
      })
    );
    assert.equal(replaySame.idempotentReplay, true);

    await assert.rejects(
      () =>
        admitInmateTransactional(
          db,
          penalActor,
          makeAdmissionPayload({
            inmateId: winningInmateId,
            matricula: winningMat,
            biNumber: '005577889LA099',
            operationId: winningOpId
          })
        ),
      (err: unknown) => err instanceof StateMachineError && err.statusCode === 409
    );

    // Admissão SEM_DOCUMENTO -> promoção mat-... -> bi-...
    const semDocAdm = await admitInmateTransactional(
      db,
      penalActor,
      makeAdmissionPayload({
        inmateId: 'inm-emu-semdoc-1',
        matricula: '2026-EMU-SD1',
        idDocumentType: 'SEM_DOCUMENTO',
        operationId: 'op-emu-semdoc-1'
      })
    );
    const idPend = semDocAdm.admission.pendingDocumentations?.find(
      (p) => p.category === 'IDENTIFICACAO'
    );
    assert.ok(idPend, 'Admissão sem documento deve gerar pendência IDENTIFICACAO');

    const promotedBi = '006688110LA043';
    const [pendA, pendB] = await Promise.allSettled([
      resolveAdmissionPendencyTransactional(
        db,
        penalActor,
        semDocAdm.admission.admissionId,
        idPend.pendencyId,
        {
          operationId: 'op-emu-pend-1',
          idDocumentType: 'BI',
          idDocumentNumber: promotedBi,
          biNumber: promotedBi
        }
      ),
      resolveAdmissionPendencyTransactional(
        db,
        penalActor,
        semDocAdm.admission.admissionId,
        idPend.pendencyId,
        {
          operationId: 'op-emu-pend-2',
          idDocumentType: 'BI',
          idDocumentNumber: '006688110LA044',
          biNumber: '006688110LA044'
        }
      )
    ]);
    assert.equal([pendA, pendB].filter((r) => r.status === 'fulfilled').length, 1);
    assert.equal([pendA, pendB].filter((r) => r.status === 'rejected').length, 1);

    // =========================================================================
    // 2. REAL FIRESTORE RULES (Auth Tokens, Isolation, Clinical, op-* Lock List)
    // =========================================================================
    const huamboInmateId = 'inm-emu-hua-1';
    await db.collection('pnap_inmates').doc(huamboInmateId).set({
      inmateId: huamboInmateId,
      provinceId: 'huambo',
      establishmentId: 'est-emu-hua-1',
      pavilionId: 'pav-rec',
      blockId: 'blk-rec-1',
      cellId: 'cell-rec-01',
      currentStatus: 'ATIVO',
      custodyState: 'ATIVO_NA_UNIDADE',
      version: 1,
      profile: {
        inmateId: huamboInmateId,
        matricula: '2026-EMU-HUA-1',
        fullName: 'Recluso Huambo',
        gender: 'M',
        dateOfBirth: '1990-01-01',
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
    });

    await db
      .collection('pnap_inmates')
      .doc(winningInmateId)
      .collection('health_records')
      .doc('hr-emu-lua-1')
      .set({
        recordId: 'hr-emu-lua-1',
        inmateId: winningInmateId,
        provinceId: 'luanda',
        establishmentId: 'est-emu-lua-1',
        clinicalDiagnosis: 'Hipertensão reservada',
        triageOutcome: 'APTO_COMUM',
        recordedByUid: healthLuaUid,
        recordedAt: new Date().toISOString()
      });

    // Unauthenticated denied
    await clientSignOut(clientAuth).catch(() => undefined);
    await assertPermissionDenied(
      () => getDoc(doc(clientDb, 'pnap_inmates', winningInmateId)),
      'leitura anónima de FUR'
    );

    // Luanda PENAL_CONTROL: reads Luanda FUR, DENIED Huambo FUR, DENIED health_records, DENIED audit write
    const penalTok = await adminAuth.createCustomToken(penalLuaUid);
    await signInWithCustomToken(clientAuth, penalTok);
    const luaSnap = await getDoc(doc(clientDb, 'pnap_inmates', winningInmateId));
    assert.equal(luaSnap.exists(), true);
    await assertPermissionDenied(
      () => getDoc(doc(clientDb, 'pnap_inmates', huamboInmateId)),
      'leitura interprovincial (Luanda -> Huambo)'
    );
    await assertPermissionDenied(
      () => getDoc(doc(clientDb, 'pnap_inmates', winningInmateId, 'health_records', 'hr-emu-lua-1')),
      'PENAL_CONTROL ler registo clínico'
    );
    await assertPermissionDenied(
      () =>
        setDoc(doc(clientDb, 'pnap_audit_logs', 'evt-forged-1'), {
          eventId: 'evt-forged-1',
          action: 'FORGED'
        }),
      'client SDK forjar pnap_audit_logs'
    );

    // CENTRAL_ADMIN: DENIED health_records & DENIED listing op-* in pnap_identity_locks
    const adminTok = await adminAuth.createCustomToken(adminUid);
    await signInWithCustomToken(clientAuth, adminTok);
    await assertPermissionDenied(
      () => getDoc(doc(clientDb, 'pnap_inmates', winningInmateId, 'health_records', 'hr-emu-lua-1')),
      'CENTRAL_ADMIN ler registo clínico'
    );
    await assertPermissionDenied(
      () => getDocs(query(collection(clientDb, 'pnap_identity_locks'), limit(20))),
      'listagem irrestrita de pnap_identity_locks contendo op-*'
    );

    // HEALTH_SPECIALIST Luanda: ALLOWED on Luanda health_records, DENIED on Huambo FUR
    const healthTok = await adminAuth.createCustomToken(healthLuaUid);
    await signInWithCustomToken(clientAuth, healthTok);
    const hrSnap = await getDoc(
      doc(clientDb, 'pnap_inmates', winningInmateId, 'health_records', 'hr-emu-lua-1')
    );
    assert.equal(hrSnap.exists(), true);
    await assertPermissionDenied(
      () => getDoc(doc(clientDb, 'pnap_inmates', huamboInmateId)),
      'HEALTH_SPECIALIST ler FUR raiz ou outra província'
    );

    // =========================================================================
    // 3. ALL 5 COMPOSITE INDEXES FROM firestore.indexes.json
    // =========================================================================
    await db
      .collection('pnap_agenda_acks')
      .doc('ack-emu-1')
      .set({
        eventId: 'evt-emu-1',
        sourceModule: 'CONTROLO_PENAL',
        sourceRecordId: 'src-emu-1',
        provinceId: 'luanda',
        establishmentId: 'est-emu-lua-1',
        ackBy: {
          userId: penalLuaUid,
          at: new Date().toISOString(),
          actionNote: 'Verificado em Emulator'
        },
        updatedAt: new Date().toISOString()
      });

    await Promise.all([
      db
        .collection('pnap_inmates')
        .where('provinceId', '==', 'luanda')
        .where('establishmentId', '==', 'est-emu-lua-1')
        .orderBy('updatedAt', 'desc')
        .limit(5)
        .get(),
      db
        .collection('pnap_national_inmate_index')
        .where('provinceId', '==', 'luanda')
        .where('status', '==', 'ATIVO')
        .limit(5)
        .get(),
      db
        .collection('pnap_audit_logs')
        .where('userScopeProvince', '==', 'luanda')
        .orderBy('timestamp', 'desc')
        .limit(5)
        .get(),
      db
        .collection('pnap_admissions')
        .where('provinceId', '==', 'luanda')
        .where('establishmentId', '==', 'est-emu-lua-1')
        .orderBy('timestamp', 'desc')
        .limit(5)
        .get(),
      db
        .collection('pnap_agenda_acks')
        .where('provinceId', '==', 'luanda')
        .where('establishmentId', '==', 'est-emu-lua-1')
        .orderBy('updatedAt', 'desc')
        .limit(5)
        .get()
    ]);

    // =========================================================================
    // 4. REAL EXPRESS HTTP API WIRED TO REAL AUTH + FIRESTORE EMULATOR
    // =========================================================================
    const penalCred = await signInWithCustomToken(clientAuth, penalTok);
    const penalBearer = await penalCred.user.getIdToken(true);

    const app = createApp();
    const server = await new Promise<ReturnType<typeof app.listen>>((resolve, reject) => {
      const srv = app.listen(0, '127.0.0.1');
      srv.once('listening', () => resolve(srv));
      srv.once('error', reject);
    });

    try {
      const port = (server.address() as AddressInfo).port;
      const baseUrl = `http://127.0.0.1:${port}`;

      const meRes = await fetch(`${baseUrl}/api/pnap/me`, {
        headers: { Authorization: `Bearer ${penalBearer}` }
      });
      assert.equal(meRes.status, 200);
      const meJson = (await meRes.json()) as { user: PnapUser };
      assert.equal(meJson.user.uid, penalLuaUid);

      const httpOpId = 'op-emu-http-adm-1';
      const httpAdmRes = await fetch(`${baseUrl}/api/pnap/inmates/admission`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${penalBearer}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(
          makeAdmissionPayload({
            inmateId: 'inm-emu-http-1',
            matricula: '2026-EMU-HTTP-1',
            biNumber: '007788990LA044',
            operationId: httpOpId
          })
        )
      });
      assert.equal(httpAdmRes.status, 201);
      const httpAdmJson = (await httpAdmRes.json()) as {
        success: boolean;
        inmate: Inmate;
        admission: { admissionId: string; lastOperationId?: string };
      };
      assert.equal(httpAdmJson.success, true);
      assert.equal(httpAdmJson.admission.lastOperationId, httpOpId);

      // Listagem HTTP pelo operador penal devolve zero dados clínicos sensíveis
      const listRes = await fetch(`${baseUrl}/api/pnap/provinces/luanda/inmates`, {
        headers: { Authorization: `Bearer ${penalBearer}` }
      });
      assert.equal(listRes.status, 200);
      const listJson = (await listRes.json()) as { inmates: Inmate[] };
      const targetInm = listJson.inmates.find((i) => i.inmateId === winningInmateId);
      assert.ok(targetInm);
      assert.equal(Boolean(targetInm.health?.chronicDiseases?.length), false);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }

    console.log(
      `[PNAP Emulator Suite] PASS — Rules, MVCC (BI Locks + Pendency), 5 Índices Compostos e HTTP Auth verificados em Emulator Real (${databaseId}).`
    );
  } finally {
    await clientSignOut(clientAuth).catch(() => undefined);
    await deleteClientApp(clientApp).catch(() => undefined);
    await clearEmulatorFirestore(fsHost, projectId, databaseId).catch(() => undefined);
    await clearEmulatorAuth(authHost, projectId).catch(() => undefined);
  }
}

void main().catch((err) => {
  console.error('[PNAP Emulator Suite] FAIL:', err);
  process.exit(1);
});
