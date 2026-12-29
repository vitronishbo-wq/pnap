import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { DecodedIdToken } from 'firebase-admin/auth';
import type { Firestore } from 'firebase-admin/firestore';
import { createApp } from '../../server';
import { hashOperationalPin } from '../pinAuth';
import {
  recordJudicialDecisionTransactional,
  signAndExecuteReleaseTransactional
} from '../stateMachine';
import type {
  EstablishmentProfile,
  Inmate,
  JudicialProcess,
  PnapUser,
  ProvinceId,
  ProvinceStatistics,
  ReleaseRecord,
  UserSecurityRecord
} from '../../src/types/pnap';

type DocMap = Record<string, Record<string, unknown>>;

interface FakeFirestoreOptions {
  failOnTxWriteCollection?: string;
}

function deepClone<T>(val: T): T {
  return JSON.parse(JSON.stringify(val)) as T;
}

function createMemoryFirestore(
  seed: Record<string, DocMap> = {},
  options: FakeFirestoreOptions = {}
) {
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
            return { docs: all.docs.slice(0, count), empty: all.docs.length === 0 };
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
    const docRef = {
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
    return docRef;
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
      get: baseQuery.get
    };
  }

  const db = {
    collection(colName: string) {
      if (!store[colName]) store[colName] = {};
      return makeCollectionRef(store[colName], colName, colName);
    },
    async runTransaction<T>(fn: (tx: unknown) => Promise<T>): Promise<T> {
      const pendingOps: Array<{
        colName: string;
        colMap: DocMap;
        docId: string;
        payload: Record<string, unknown>;
        merge?: boolean;
      }> = [];

      const tx = {
        async get(refOrQuery: {
          __colMap?: DocMap;
          __docId?: string;
          get: () => Promise<unknown>;
        }) {
          return refOrQuery.get();
        },
        set(
          docRef: { __colName: string; __colMap: DocMap; __docId: string },
          payload: Record<string, unknown>,
          opts?: { merge?: boolean }
        ) {
          pendingOps.push({
            colName: docRef.__colName,
            colMap: docRef.__colMap,
            docId: docRef.__docId,
            payload: deepClone(payload),
            merge: opts?.merge
          });
        },
        update(
          docRef: { __colName: string; __colMap: DocMap; __docId: string },
          payload: Record<string, unknown>
        ) {
          pendingOps.push({
            colName: docRef.__colName,
            colMap: docRef.__colMap,
            docId: docRef.__docId,
            payload: deepClone(payload),
            merge: true
          });
        },
        create(
          docRef: { __colName: string; __colMap: DocMap; __docId: string },
          payload: Record<string, unknown>
        ) {
          pendingOps.push({
            colName: docRef.__colName,
            colMap: docRef.__colMap,
            docId: docRef.__docId,
            payload: deepClone(payload)
          });
        },
        delete(docRef: { __colName: string; __colMap: DocMap; __docId: string }) {
          delete docRef.__colMap[docRef.__docId];
        }
      };

      const result = await fn(tx);

      // Validação atómica: se qualquer escrita falhar antes do commit, nada é aplicado ao store
      for (const op of pendingOps) {
        if (options.failOnTxWriteCollection && op.colName === options.failOnTxWriteCollection) {
          throw new Error(`SIMULATED_TX_WRITE_FAILURE_ON_${op.colName}`);
        }
      }

      for (const op of pendingOps) {
        if (op.merge && op.colMap[op.docId]) {
          op.colMap[op.docId] = { ...op.colMap[op.docId], ...op.payload };
        } else {
          op.colMap[op.docId] = op.payload;
        }
      }
      return result;
    }
  };

  return {
    db: db as unknown as Firestore,
    store,
    subcollections,
    seedSubcollection(parentCol: string, parentId: string, subCol: string, docId: string, data: unknown) {
      const subMap = getSubMap(`${parentCol}/${parentId}`, subCol);
      subMap[docId] = deepClone(data as Record<string, unknown>);
    }
  };
}

function makeDecodedToken(uid: string, email: string): DecodedIdToken {
  const now = Math.floor(Date.now() / 1000);
  return {
    aud: 'pnap-test',
    auth_time: now - 15,
    exp: now + 3600,
    firebase: { identities: {}, sign_in_provider: 'google.com' },
    iat: now - 15,
    iss: 'https://securetoken.google.com/pnap-test',
    sub: uid,
    uid,
    email,
    email_verified: true
  } as DecodedIdToken;
}

function makeUser(
  uid: string,
  role: PnapUser['assignments']['role'],
  opts: {
    provinceId?: ProvinceId | 'all';
    establishmentId?: string;
    assignedPavilionIds?: string[];
    assignedBlockIds?: string[];
    assignedCellIds?: string[];
    status?: 'active' | 'suspended';
    security?: UserSecurityRecord;
  } = {}
): PnapUser & { security?: UserSecurityRecord } {
  return {
    uid,
    profile: {
      uid,
      fullName: `Agente ${uid}`,
      email: `${uid}@pnap.gov.ao`,
      status: opts.status ?? 'active',
      badgeNumber: `AG-${uid}`,
      rank: role === 'CENTRAL_ADMIN' ? 'Comissário Prisional' : 'Inspetor Prisional',
      phone: '923000111'
    },
    assignments: {
      role,
      assignedProvinceId: opts.provinceId ?? 'luanda',
      ...(opts.establishmentId ? { assignedEstablishmentId: opts.establishmentId } : {}),
      ...(opts.assignedPavilionIds ? { assignedPavilionIds: opts.assignedPavilionIds } : {}),
      ...(opts.assignedBlockIds ? { assignedBlockIds: opts.assignedBlockIds } : {}),
      ...(opts.assignedCellIds ? { assignedCellIds: opts.assignedCellIds } : {}),
      permissions: []
    },
    ...(opts.security ? { security: opts.security } : {})
  };
}

function makeInmateFixture(overrides: Partial<Inmate> = {}): Inmate {
  const inmateId = overrides.inmateId || 'inm-wave2-1';
  const provinceId: ProvinceId = (overrides.provinceId as ProvinceId) || 'luanda';
  const establishmentId = overrides.establishmentId || 'est-viana';
  return {
    inmateId,
    provinceId,
    establishmentId,
    pavilionId: overrides.pavilionId || 'pav-a',
    blockId: overrides.blockId || 'blk-1',
    cellId: overrides.cellId || 'cel-101',
    currentStatus: 'CONDENADO',
    custodyState: 'ATIVO_NA_UNIDADE',
    consolidatedLegalStatus: 'CONDENADO',
    activeProcessesCount: 1,
    version: 3,
    profile: {
      fullName: 'Manuel António Domingos',
      matricula: 'PNAP-LUA-2026-0001',
      birthDate: '1990-05-12',
      gender: 'M',
      nationality: 'Angolana',
      biNumber: '004512988LA041'
    },
    admission: {
      admissionDate: '2024-01-10',
      entryReason: 'Mandado de Captura e Condução',
      arrestWarrantNumber: 'MC-100/2024',
      crimeFamily: 'ROUBO_FURTO',
      crimeCategory: 'Furto Qualificado',
      penalCodeArticle: 'Art. 393.º CPA',
      cpaArticleNumber: 393,
      totalSentenceYears: 4,
      totalSentenceMonths: 0
    },
    legal: {
      legalStatus: 'CONDENADO',
      courtName: 'Tribunal da Comarca de Belas',
      processNumber: 'PROC-2024-101',
      sentenceStartDate: '2024-01-10',
      totalSentenceYears: 4,
      totalSentenceMonths: 0,
      eligibleParoleDate: '2026-01-10',
      endOfSentenceDate: '2028-01-10'
    },
    health: {
      bloodType: 'O+',
      chronicDiseases: ['Hipertensão Arterial Crónica (Sigilo)'],
      allergies: ['Penicilina'],
      dailyMedication: ['Losartan 50mg'],
      mentalHealthStatus: 'Acompanhamento psiquiátrico reservado (F32)',
      lastMedicalCheckup: '2026-02-01',
      dietaryRestrictions: 'Hipossódica'
    },
    healthAlerts: {
      criticalAllergies: true,
      allergyFlags: ['Penicilina'],
      dietFlags: ['Hipossódica'],
      hasHighContagionRisk: false,
      requiresIsolation: false,
      workFitness: {
        status: 'APTO_COM_RESTRICOES',
        functionalRestrictions: 'Sem esforço físico intenso',
        evaluatedByRole: 'HEALTH_SPECIALIST',
        updatedAt: '2026-02-01T10:00:00.000Z'
      },
      updatedAt: '2026-02-01T10:00:00.000Z'
    },
    rehabilitation: {
      educationLevel: 'Ensino Secundário',
      enrolledPrograms: [],
      workAssignment: 'Nenhum',
      behaviorScore: 85
    },
    disciplinary: {
      currentConduct: 'BOM',
      infractionsCount: 0,
      sanctionsActive: false,
      history: []
    },
    incidents: [],
    postInstitutional: { reintegrationStatus: 'PENDENTE' },
    documents: [],
    ...overrides
  } as Inmate;
}

type ExtendedProcess = JudicialProcess & {
  cpaArticleNumber?: number | null;
  penaEmCumuloJuridico?: boolean;
  art331AtentadoVida?: boolean;
  art329RebeliaoArmada?: boolean;
  art330SabotagemPerigoTerritorialIndependencia?: boolean;
  crimeContraSegurancaEstadoManual?: boolean;
  crimeTerrorismoEspecial?: boolean;
  vitimaMenor14Anos?: boolean;
};

function makeProcessFixture(overrides: Partial<ExtendedProcess> = {}): ExtendedProcess {
  return {
    processId: 'proc-1',
    inmateId: 'inm-wave2-1',
    provinceId: 'luanda',
    establishmentId: 'est-viana',
    processNumber: 'PROC-2024-101',
    courtName: 'Tribunal da Comarca de Belas',
    isActive: true,
    legalStatus: 'TRANSITO_EM_JULGADO',
    situacaoJuridica: 'TRANSITO_EM_JULGADO',
    processPhaseStatus: 'CONDENADO_ATIVO',
    faseProcessual: 'CONDENADO_ATIVO',
    medidaCoacao: 'EXECUCAO_PENA',
    startDate: '2024-01-10',
    transitDate: '2024-03-01',
    crimeCategory: 'Furto Qualificado',
    penalCodeArticle: 'Art. 393.º CPA',
    cpaArticleNumber: 393,
    totalSentenceYears: 4,
    totalSentenceMonths: 0,
    totalSentenceDays: 0,
    updatedAt: '2026-03-01T10:00:00.000Z',
    updatedBy: 'Sistema Teste',
    ...overrides
  };
}

function makeEstablishmentFixture(overrides: Partial<EstablishmentProfile> = {}): EstablishmentProfile {
  return {
    establishmentId: 'est-viana',
    provinceId: 'luanda',
    name: 'Estabelecimento Prisional de Viana',
    code: 'EP-LUA-01',
    type: 'PENITENCIARIA',
    securityLevel: 'MEDIA',
    directorName: 'Comissário João Paulo',
    address: 'Estrada de Catete Km 22, Viana',
    totalCapacity: 40,
    activeInmatesCount: 1,
    provisioningStatus: 'DRAFT',
    pavilions: [
      {
        pavilionId: 'pav-a',
        name: 'Pavilhão A',
        securityType: 'ORDINARIO',
        blocks: [
          {
            blockId: 'blk-1',
            name: 'Bloco 1',
            cells: [
              {
                cellId: 'cel-101',
                code: 'C-101',
                capacity: 20,
                currentOccupants: 1,
                securityLevel: 'MEDIA',
                inmateIds: ['inm-wave2-1']
              }
            ]
          }
        ]
      },
      {
        pavilionId: 'pav-b',
        name: 'Pavilhão B',
        securityType: 'ORDINARIO',
        blocks: [
          {
            blockId: 'blk-2',
            name: 'Bloco 2',
            cells: [
              {
                cellId: 'cel-201',
                code: 'C-201',
                capacity: 20,
                currentOccupants: 0,
                securityLevel: 'MEDIA',
                inmateIds: []
              }
            ]
          }
        ]
      }
    ],
    ...overrides
  };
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

function buildAppForTest(
  mem: ReturnType<typeof createMemoryFirestore>,
  usersByUid: Record<string, PnapUser & { security?: UserSecurityRecord }>,
  extraDeps: {
    pinUnlockRateLimit?: { windowMs?: number; maxAttemptsPerIp?: number };
    mintCustomToken?: (uid: string) => Promise<string>;
  } = {}
) {
  return createApp({
    getDb: () => mem.db,
    getVerifier: () => ({
      verifyIdToken: async (token: string) => {
        const uid = token.replace(/^token-/, '');
        const u = usersByUid[uid];
        if (!u) throw new Error('UNKNOWN_TOKEN');
        return makeDecodedToken(u.uid, u.profile.email);
      }
    }),
    getUserDirectory: () => ({
      getPnapUserByUid: async (uid: string) => usersByUid[uid] || null
    }),
    writeAuditLog: async () => undefined,
    checkFirestore: async () => ({ connected: true, collectionsCount: 5 }),
    getAllowedOrigins: () => ['http://localhost:3000'],
    getMasterAdminEmails: () => ['admin@pnap.gov.ao'],
    ...(extraDeps.pinUnlockRateLimit ? { pinUnlockRateLimit: extraDeps.pinUnlockRateLimit } : {}),
    ...(extraDeps.mintCustomToken ? { mintCustomToken: extraDeps.mintCustomToken } : {})
  });
}

function extractMatchBlock(rulesSource: string, collectionPattern: string): string {
  const start = rulesSource.indexOf(collectionPattern);
  assert.notEqual(start, -1, `Bloco não encontrado em firestore.rules: ${collectionPattern}`);
  const bodyOpenIdx = rulesSource.indexOf('{', start + collectionPattern.length);
  assert.notEqual(bodyOpenIdx, -1, `Chave de abertura não encontrada para ${collectionPattern}`);
  let depth = 0;
  for (let i = bodyOpenIdx; i < rulesSource.length; i++) {
    const ch = rulesSource[i];
    if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        return rulesSource.slice(start, i + 1);
      }
    }
  }
  throw new Error(`Bloco não fechado em firestore.rules: ${collectionPattern}`);
}

// =============================================================================
// 1. FIRESTORE.RULES (ONDA 2.1)
// =============================================================================
test('Onda 2.1 (firestore.rules): pnap_province_stats, locks, índice nacional e pnap_agenda_acks com escopo estrito', () => {
  const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
  const rules = fs.readFileSync(rulesPath, 'utf8');

  // 1a. pnap_province_stats: list usa {provinceId} e nunca resource.data.provinceId
  const statsBlock = extractMatchBlock(rules, 'match /pnap_province_stats/{provinceId}');
  assert.match(
    statsBlock,
    /allow list:\s*if\s*isAdmin\(\)\s*\|\|\s*isGlobalAuditor\(\)\s*\|\|\s*\(isActivePnapUser\(\)\s*&&\s*isValidProvince\(provinceId\)\s*&&\s*getUserProvince\(\)\s*==\s*provinceId\)/
  );
  assert.equal(statsBlock.includes('resource.data.provinceId'), false);

  // 1b. pnap_identity_locks: get confinado à unidade da FUR associada + papéis operacionais autorizados; list restrito a admin/auditor global
  const locksBlock = extractMatchBlock(rules, 'match /pnap_identity_locks/{lockKey}');
  assert.match(locksBlock, /allow get:.*matchesUnitScope\(/s);
  assert.match(
    locksBlock,
    /getUserRole\(\)\s+in\s+\['PROVINCIAL_COMMAND',\s*'ESTABLISHMENT_DIRECTOR',\s*'OPERATIONAL_OFFICER',\s*'PENAL_CONTROL'\]/
  );
  assert.match(
    locksBlock,
    /allow list:\s*if\s*\(isAdmin\(\)\s*\|\|\s*isGlobalAuditor\(\)\)\s*&&\s*!lockKey\.matches\('\^op-\.\*'\)\s*&&\s*\(!\('recordKind' in resource\.data\)\s*\|\|\s*resource\.data\.recordKind != 'OPERATION_LOCK'\);/
  );
  assert.match(locksBlock, /allow create,\s*update,\s*delete:\s*if\s*false;/);

  // 1c. pnap_national_inmate_index: leitura restrita a escopo da unidade + exclusão clínica de HEALTH_SPECIALIST
  const indexBlock = extractMatchBlock(rules, 'match /pnap_national_inmate_index/{inmateId}');
  assert.match(indexBlock, /allow get:.*getUserRole\(\)\s*!=\s*'HEALTH_SPECIALIST'\s*&&\s*matchesUnitScope\(/s);
  assert.match(indexBlock, /allow list:.*getUserRole\(\)\s*!=\s*'HEALTH_SPECIALIST'\s*&&\s*matchesUnitScope\(/s);
  assert.match(indexBlock, /allow create,\s*update,\s*delete:\s*if\s*false;/);

  // 1d. pnap_agenda_acks: regra explícita, segregação SAUDE, AUDITOR_INSPECTOR read-only, imutabilidade no update e delete: if false
  assert.match(rules, /function isValidAgendaAck\(data\)/);
  const ackBlock = extractMatchBlock(rules, 'match /pnap_agenda_acks/{ackId}');
  assert.match(ackBlock, /allow get:/);
  assert.match(ackBlock, /allow list:/);
  assert.match(ackBlock, /getUserRole\(\)\s*!=\s*'AUDITOR_INSPECTOR'/);
  assert.match(ackBlock, /sourceModule\s*==\s*'SAUDE'/);
  assert.match(ackBlock, /isHealthSpecialist\(\)\s*&&\s*matchesHealthScope\(/);
  assert.match(ackBlock, /incoming\(\)\.diff\(existing\(\)\)\.affectedKeys\(\)\.hasOnly\(\['ackBy',\s*'updatedAt'\]\)/);
  assert.match(ackBlock, /allow delete:\s*if\s*false;/);
});

// =============================================================================
// 2. RBAC DE SUB-UNIDADE E SIGILO CLÍNICO EM SERVER.TS (ONDA 2.2)
// =============================================================================
test('Onda 2.2 (server.ts): Chefe de Pavilhão A é bloqueado (403) no Pavilhão B e respostas redigem dados clínicos', async () => {
  const officerPavA = makeUser('officer-pav-a', 'OPERATIONAL_OFFICER', {
    provinceId: 'luanda',
    establishmentId: 'est-viana',
    assignedPavilionIds: ['pav-a']
  });
  const penalPavA = makeUser('penal-pav-a', 'PENAL_CONTROL', {
    provinceId: 'luanda',
    establishmentId: 'est-viana',
    assignedPavilionIds: ['pav-a']
  });

  const inmatePavA = makeInmateFixture({
    inmateId: 'inm-pav-a',
    pavilionId: 'pav-a',
    blockId: 'blk-1',
    cellId: 'cel-101'
  });
  const inmatePavB = makeInmateFixture({
    inmateId: 'inm-pav-b',
    pavilionId: 'pav-b',
    blockId: 'blk-2',
    cellId: 'cel-201'
  });
  const releasePavA: ReleaseRecord = {
    releaseId: 'rel-pav-a',
    inmateId: 'inm-pav-a',
    fullName: inmatePavA.profile.fullName,
    matricula: inmatePavA.profile.matricula,
    provinceId: 'luanda',
    establishmentId: 'est-viana',
    alvaraNumber: 'ALV-2026-01',
    judgeName: 'Juiz Direito Belas',
    releaseDate: '2026-03-10',
    reason: 'CUMPRIMENTO_PENA',
    workflowStage: 'SOLTURA_INSTRUIDA_AGUARDA_ASSINATURA',
    extinguishProcessId: 'proc-pav-a',
    registeredBy: 'Director EP',
    exitChecklist: {
      warrantSignedAndStamped: true,
      warrantAttachmentRef: 'MAND-2026-01'
    }
  };
  const directorEP = makeUser('dir-viana', 'ESTABLISHMENT_DIRECTOR', {
    provinceId: 'luanda',
    establishmentId: 'est-viana'
  });
  const est = makeEstablishmentFixture();
  const stats: ProvinceStatistics = {
    periodId: '2026-03',
    activeInmates: 2,
    totalCapacity: 40,
    occupancyRate: 5,
    availableSpots: 38,
    establishmentsCount: 1,
    preventiveCount: 0,
    convictedCount: 2,
    maleCount: 2,
    femaleCount: 0
  };

  const mem = createMemoryFirestore({
    pnap_inmates: {
      'inm-pav-a': inmatePavA as unknown as Record<string, unknown>,
      'inm-pav-b': inmatePavB as unknown as Record<string, unknown>
    },
    pnap_establishments: {
      'est-viana': est as unknown as Record<string, unknown>
    },
    pnap_province_stats: {
      luanda: stats as unknown as Record<string, unknown>
    },
    pnap_releases: {
      'rel-pav-a': releasePavA as unknown as Record<string, unknown>
    }
  });
  mem.seedSubcollection('pnap_inmates', 'inm-pav-a', 'judicial_processes', 'proc-pav-a', makeProcessFixture({
    processId: 'proc-pav-a',
    inmateId: 'inm-pav-a'
  }));
  mem.seedSubcollection('pnap_inmates', 'inm-pav-b', 'judicial_processes', 'proc-pav-b', makeProcessFixture({
    processId: 'proc-pav-b',
    inmateId: 'inm-pav-b'
  }));

  const app = buildAppForTest(mem, {
    'officer-pav-a': officerPavA,
    'penal-pav-a': penalPavA,
    'dir-viana': directorEP
  });

  const { server, port } = await startTestServer(app);
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 2a. Chefe de Pavilhão A bloqueado em recluso do Pavilhão B (movements, exit, processes, decisions, transfers/request)
    const blockedMovement = await fetch(`${baseUrl}/api/pnap/inmates/inm-pav-b/movements`, {
      method: 'POST',
      headers: { Authorization: 'Bearer token-officer-pav-a', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'SAIDA_DILIGENCIA_TRIBUNAL',
        documentNumber: 'OF-10',
        authorityOrEscort: 'Escolta Bravo',
        expectedVersion: 3
      })
    });
    assert.equal(blockedMovement.status, 403);

    const blockedExit = await fetch(`${baseUrl}/api/pnap/inmates/inm-pav-b/exit`, {
      method: 'POST',
      headers: { Authorization: 'Bearer token-penal-pav-a', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        modality: 'EVASAO',
        documentNumber: 'AUTO-EV-1',
        authorityOrDetail: 'Guarnição',
        exitDate: '2026-03-10',
        expectedVersion: 3
      })
    });
    assert.equal(blockedExit.status, 403);

    const blockedProcessesGet = await fetch(`${baseUrl}/api/pnap/inmates/inm-pav-b/processes`, {
      headers: { Authorization: 'Bearer token-penal-pav-a' }
    });
    assert.equal(blockedProcessesGet.status, 403);

    const blockedDecision = await fetch(`${baseUrl}/api/pnap/inmates/inm-pav-b/processes/proc-pav-b/decisions`, {
      method: 'POST',
      headers: { Authorization: 'Bearer token-penal-pav-a', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        decisionType: 'LC_CONSENTIMENTO',
        referenceDoc: 'TERM-1',
        reason: 'Termo assinado',
        consentimentoReclusoLc: true,
        expectedVersion: 3
      })
    });
    assert.equal(blockedDecision.status, 403);

    const blockedTransfer = await fetch(`${baseUrl}/api/pnap/transfers/request`, {
      method: 'POST',
      headers: { Authorization: 'Bearer token-officer-pav-a', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        inmateId: 'inm-pav-b',
        destinationProvinceId: 'benguela',
        destinationEstablishmentId: 'est-bgl',
        justification: 'Lotação'
      })
    });
    assert.equal(blockedTransfer.status, 403);

    // 2b. Chefe de Pavilhão A autorizado no Pavilhão A + redação clínica aplicada na resposta
    const okDecision = await fetch(`${baseUrl}/api/pnap/inmates/inm-pav-a/processes/proc-pav-a/decisions`, {
      method: 'POST',
      headers: { Authorization: 'Bearer token-penal-pav-a', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        decisionType: 'LC_CONSENTIMENTO',
        referenceDoc: 'TERM-2026-01',
        reason: 'Consentimento formal averbado',
        consentimentoReclusoLc: true,
        expectedVersion: 3
      })
    });
    assert.equal(okDecision.status, 200);
    const decBody = (await okDecision.json()) as { inmate: Inmate };
    assert.equal(decBody.inmate.health.bloodType, '[Reservado a Saúde]');
    assert.deepEqual(decBody.inmate.health.chronicDiseases, []);
    assert.deepEqual(decBody.inmate.health.dailyMedication, []);
    assert.match(decBody.inmate.health.mentalHealthStatus, /SIGILO CLÍNICO/);

    const okMovement = await fetch(`${baseUrl}/api/pnap/inmates/inm-pav-a/movements`, {
      method: 'POST',
      headers: { Authorization: 'Bearer token-officer-pav-a', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'SAIDA_DILIGENCIA',
        documentNumber: 'OF-TRIB-2026',
        authorityOrEscort: 'Escolta Alfa',
        destinationLabel: 'Tribunal de Belas',
        expectedVersion: 4
      })
    });
    assert.equal(okMovement.status, 200);
    const movBody = (await okMovement.json()) as { inmate: Inmate };
    assert.equal(movBody.inmate.health.bloodType, '[Reservado a Saúde]');
    assert.deepEqual(movBody.inmate.health.chronicDiseases, []);

    // Repor custodyState para ATIVO_NA_UNIDADE para testar sign-guide com redação clínica
    (mem.store.pnap_inmates['inm-pav-a'] as Record<string, unknown>).custodyState = 'ATIVO_NA_UNIDADE';
    (mem.store.pnap_inmates['inm-pav-a'] as Record<string, unknown>).version = 5;

    const okSignGuide = await fetch(`${baseUrl}/api/pnap/releases/rel-pav-a/sign-guide`, {
      method: 'POST',
      headers: { Authorization: 'Bearer token-dir-viana', 'Content-Type': 'application/json' },
      body: JSON.stringify({ expectedVersion: 5 })
    });
    assert.equal(okSignGuide.status, 200);
    const signBody = (await okSignGuide.json()) as { inmate: Inmate };
    assert.equal(signBody.inmate.health.bloodType, '[Reservado a Saúde]');
    assert.deepEqual(signBody.inmate.health.dailyMedication, []);
    assert.match(signBody.inmate.health.mentalHealthStatus, /SIGILO CLÍNICO/);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

// =============================================================================
// 3. PIN UNLOCK: ANTI-ENUMERAÇÃO DE UID E RATE LIMIT POR IP (ONDA 2.2)
// =============================================================================
test('Onda 2.2 (server.ts): /auth/pin/unlock-session impede enumeração de UID e aplica rate limit por IP (429 + Retry-After)', async () => {
  const activeWithPin = makeUser('pin-active-1', 'OPERATIONAL_OFFICER', {
    provinceId: 'luanda',
    establishmentId: 'est-viana',
    status: 'active',
    security: hashOperationalPin('4829', new Date().toISOString())
  });
  const suspendedWithPin = makeUser('pin-suspended-1', 'OPERATIONAL_OFFICER', {
    provinceId: 'luanda',
    establishmentId: 'est-viana',
    status: 'suspended',
    security: hashOperationalPin('4829', new Date().toISOString())
  });
  const activeWithoutPin = makeUser('pin-empty-1', 'OPERATIONAL_OFFICER', {
    provinceId: 'luanda',
    establishmentId: 'est-viana',
    status: 'active'
  });

  const mem = createMemoryFirestore({
    pnap_users: {
      'pin-active-1': activeWithPin as unknown as Record<string, unknown>,
      'pin-suspended-1': suspendedWithPin as unknown as Record<string, unknown>,
      'pin-empty-1': activeWithoutPin as unknown as Record<string, unknown>
    }
  });

  const app = buildAppForTest(
    mem,
    {
      'pin-active-1': activeWithPin,
      'pin-suspended-1': suspendedWithPin,
      'pin-empty-1': activeWithoutPin
    },
    {
      pinUnlockRateLimit: { windowMs: 60_000, maxAttemptsPerIp: 3 }
    }
  );

  const { server, port } = await startTestServer(app);
  const url = `http://127.0.0.1:${port}/api/pnap/auth/pin/unlock-session`;

  try {
    // 1.ª tentativa: UID inexistente (PIN com formato válido para não parar no validador de formato)
    const rMissing = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ uid: 'uid-nao-existe', pin: '7391' })
    });
    const bMissing = (await rMissing.json()) as { error: string; message: string };

    // 2.ª tentativa: Utilizador suspenso
    const rSuspended = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ uid: 'pin-suspended-1', pin: '4829' })
    });
    const bSuspended = (await rSuspended.json()) as { error: string; message: string };

    // 3.ª tentativa: Utilizador ativo sem PIN
    const rNoPin = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ uid: 'pin-empty-1', pin: '4829' })
    });
    const bNoPin = (await rNoPin.json()) as { error: string; message: string };

    assert.equal(rMissing.status, 401);
    assert.equal(rSuspended.status, 401);
    assert.equal(rNoPin.status, 401);
    assert.equal(bMissing.error, 'PIN_UNLOCK_DENIED');
    assert.equal(bSuspended.error, 'PIN_UNLOCK_DENIED');
    assert.equal(bNoPin.error, 'PIN_UNLOCK_DENIED');
    assert.equal(bMissing.message, bSuspended.message);
    assert.equal(bMissing.message, bNoPin.message);

    // 4.ª tentativa do mesmo IP ultrapassa maxAttemptsPerIp=3 -> 429 + Retry-After
    const rRateLimited = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ uid: 'pin-active-1', pin: '4829' })
    });
    assert.equal(rRateLimited.status, 429);
    assert.ok(Number(rRateLimited.headers.get('retry-after')) >= 1);
    const bRate = (await rRateLimited.json()) as { error: string };
    assert.equal(bRate.error, 'PIN_RATE_LIMIT_EXCEEDED');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

// =============================================================================
// 4. AGENDA ACK: RBAC, ESCOPO TERRITORIAL/SUB-UNIDADE E SEGREGAÇÃO CLÍNICA (ONDA 2.2)
// =============================================================================
test('Onda 2.2 (server.ts): /api/pnap/agenda/ack valida escopo, segregação SAUDE e persiste provinceId/establishmentId', async () => {
  const officerViana = makeUser('ack-officer', 'OPERATIONAL_OFFICER', {
    provinceId: 'luanda',
    establishmentId: 'est-viana',
    assignedPavilionIds: ['pav-a']
  });
  const healthViana = makeUser('ack-health', 'HEALTH_SPECIALIST', {
    provinceId: 'luanda',
    establishmentId: 'est-viana'
  });
  const auditor = makeUser('ack-auditor', 'AUDITOR_INSPECTOR', {
    provinceId: 'luanda'
  });
  const inmateViana = makeInmateFixture({ inmateId: 'inm-viana', pavilionId: 'pav-a' });
  const inmatePavB = makeInmateFixture({ inmateId: 'inm-viana-b', pavilionId: 'pav-b' });

  const mem = createMemoryFirestore({
    pnap_inmates: {
      'inm-viana': inmateViana as unknown as Record<string, unknown>,
      'inm-viana-b': inmatePavB as unknown as Record<string, unknown>
    }
  });
  const app = buildAppForTest(mem, {
    'ack-officer': officerViana,
    'ack-health': healthViana,
    'ack-auditor': auditor
  });

  const { server, port } = await startTestServer(app);
  const url = `http://127.0.0.1:${port}/api/pnap/agenda/ack`;

  try {
    // 4a. Auditor em modo leitura bloqueado
    const rAud = await fetch(url, {
      method: 'POST',
      headers: { Authorization: 'Bearer token-ack-auditor', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        eventId: 'evt-1',
        sourceModule: 'MOVIMENTACAO',
        sourceRecordId: 'rec-1',
        furId: 'inm-viana'
      })
    });
    assert.equal(rAud.status, 403);

    // 4b. Oficial não clínico bloqueado em evento clínico SAUDE
    const rNonClinSaude = await fetch(url, {
      method: 'POST',
      headers: { Authorization: 'Bearer token-ack-officer', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        eventId: 'evt-saude-1',
        sourceModule: 'SAUDE',
        sourceRecordId: 'rec-saude-1',
        furId: 'inm-viana'
      })
    });
    assert.equal(rNonClinSaude.status, 403);

    // 4c. HEALTH_SPECIALIST bloqueado em módulo não clínico
    const rClinOther = await fetch(url, {
      method: 'POST',
      headers: { Authorization: 'Bearer token-ack-health', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        eventId: 'evt-penal-1',
        sourceModule: 'CONTROLO_PENAL',
        sourceRecordId: 'rec-penal-1',
        furId: 'inm-viana'
      })
    });
    assert.equal(rClinOther.status, 403);

    // 4d. Oficial do Pavilhão A bloqueado em evento de recluso do Pavilhão B e em unidade externa
    const rWrongPav = await fetch(url, {
      method: 'POST',
      headers: { Authorization: 'Bearer token-ack-officer', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        eventId: 'evt-pav-b',
        sourceModule: 'MOVIMENTACAO',
        sourceRecordId: 'rec-mov-b',
        furId: 'inm-viana-b'
      })
    });
    assert.equal(rWrongPav.status, 403);

    const rCrossUnit = await fetch(url, {
      method: 'POST',
      headers: { Authorization: 'Bearer token-ack-officer', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        eventId: 'evt-benguela',
        sourceModule: 'MOVIMENTACAO',
        sourceRecordId: 'rec-bgl-1',
        provinceId: 'benguela',
        establishmentId: 'est-bgl'
      })
    });
    assert.equal(rCrossUnit.status, 403);

    // 4e. Sucesso e persistência de provinceId + establishmentId
    const rOkSaude = await fetch(url, {
      method: 'POST',
      headers: { Authorization: 'Bearer token-ack-health', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        eventId: 'evt-saude-ok',
        sourceModule: 'SAUDE',
        sourceRecordId: 'rec-saude-ok',
        furId: 'inm-viana',
        actionNote: 'Consulta confirmada'
      })
    });
    assert.equal(rOkSaude.status, 200);
    const savedAck = mem.store.pnap_agenda_acks?.['ack_evt-saude-ok'] as Record<string, unknown>;
    assert.ok(savedAck);
    assert.equal(savedAck.provinceId, 'luanda');
    assert.equal(savedAck.establishmentId, 'est-viana');
    assert.equal(savedAck.sourceModule, 'SAUDE');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

// =============================================================================
// 5. STATEMACHINE: EXPECTEDVERSION OBRIGATÓRIO + ART. 63.º (N.º 1 E N.º 2) (ONDA 2.3)
// =============================================================================
test('Onda 2.3 (stateMachine.ts): signAndExecuteReleaseTransactional exige expectedVersion (409 VERSION_CONFLICT)', async () => {
  const director = makeUser('dir-1', 'ESTABLISHMENT_DIRECTOR', {
    provinceId: 'luanda',
    establishmentId: 'est-viana'
  });
  const inmate = makeInmateFixture({ inmateId: 'inm-rel-1', version: 4 });
  const proc = makeProcessFixture({ processId: 'proc-rel-1', inmateId: 'inm-rel-1' });
  const release: ReleaseRecord = {
    releaseId: 'rel-1',
    inmateId: 'inm-rel-1',
    fullName: inmate.profile.fullName,
    matricula: inmate.profile.matricula,
    provinceId: 'luanda',
    establishmentId: 'est-viana',
    alvaraNumber: 'ALV-2026-99',
    judgeName: 'Juiz Belas',
    releaseDate: '2026-03-10',
    reason: 'CUMPRIMENTO_PENA',
    workflowStage: 'SOLTURA_INSTRUIDA_AGUARDA_ASSINATURA',
    extinguishProcessId: 'proc-rel-1',
    registeredBy: 'Controlo Penal',
    exitChecklist: { warrantSignedAndStamped: true, warrantAttachmentRef: 'MND-99' }
  };

  const mem = createMemoryFirestore({
    pnap_inmates: { 'inm-rel-1': inmate as unknown as Record<string, unknown> },
    pnap_releases: { 'rel-1': release as unknown as Record<string, unknown> },
    pnap_establishments: { 'est-viana': makeEstablishmentFixture() as unknown as Record<string, unknown> }
  });
  mem.seedSubcollection('pnap_inmates', 'inm-rel-1', 'judicial_processes', 'proc-rel-1', proc);

  // Sem expectedVersion -> 409 VERSION_CONFLICT
  await assert.rejects(
    () =>
      signAndExecuteReleaseTransactional(mem.db, { user: director, ipAddress: '127.0.0.1' }, 'rel-1', {
        exitChecklist: { warrantSignedAndStamped: true, warrantAttachmentRef: 'MND-99' }
      }),
    (err: unknown) => {
      const e = err as { statusCode?: number; code?: string };
      return e.statusCode === 409 && e.code === 'VERSION_CONFLICT';
    }
  );

  // Com expectedVersion obsoleta -> 409 VERSION_CONFLICT
  await assert.rejects(
    () =>
      signAndExecuteReleaseTransactional(mem.db, { user: director, ipAddress: '127.0.0.1' }, 'rel-1', {
        expectedVersion: 2
      }),
    (err: unknown) => {
      const e = err as { statusCode?: number; code?: string };
      return e.statusCode === 409 && e.code === 'VERSION_CONFLICT';
    }
  );

  // Com expectedVersion exata -> conclui e incrementa versão
  const ok = await signAndExecuteReleaseTransactional(
    mem.db,
    { user: director, ipAddress: '127.0.0.1' },
    'rel-1',
    {
      expectedVersion: 4
    }
  );
  assert.equal(ok.inmate.version, 5);
  assert.equal(ok.inmate.custodyState, 'LIBERTADO');
});

test('Onda 2.3 (stateMachine.ts): LC_DECISAO = CONCEDIDA bloqueia crimes vedados pelo Art. 63.º n.º 1 e n.º 2 CPA', async () => {
  const penalCtrl = makeUser('penal-1', 'PENAL_CONTROL', {
    provinceId: 'luanda',
    establishmentId: 'est-viana'
  });

  const casosProibidos: Array<{ label: string; proc: Partial<ExtendedProcess> }> = [
    {
      label: 'Art. 63.º n.º 1 (Vítima < 14 anos, Art. 182.º)',
      proc: {
        cpaArticleNumber: 182,
        penalCodeArticle: 'Art. 182.º CPA',
        crimeCategory: 'Agressão sexual',
        vitimaMenor14Anos: true,
        totalSentenceYears: 6
      }
    },
    {
      label: 'Art. 63.º n.º 2 al. a) (Art. 331.º atentado à vida)',
      proc: {
        cpaArticleNumber: 331,
        penalCodeArticle: 'Art. 331.º CPA',
        crimeCategory: 'Atentado contra o Presidente da República',
        art331AtentadoVida: true,
        totalSentenceYears: 15
      }
    },
    {
      label: 'Art. 63.º n.º 2 al. b) (Art. 310.º Alta Traição)',
      proc: {
        cpaArticleNumber: 310,
        penalCodeArticle: 'Art. 310.º CPA',
        crimeCategory: 'Alta traição',
        totalSentenceYears: 12
      }
    },
    {
      label: 'Art. 63.º, n.º 2 al. c) (Art. 297.º Terrorismo >= 8 anos)',
      proc: {
        cpaArticleNumber: 297,
        penalCodeArticle: 'Art. 297.º CPA',
        crimeCategory: 'Terrorismo',
        crimeTerrorismoEspecial: true,
        totalSentenceYears: 8
      }
    },
    {
      label: 'Art. 63.º, n.º 2 al. d) (Art. 329.º rebelião armada >= 15 anos)',
      proc: {
        cpaArticleNumber: 329,
        penalCodeArticle: 'Art. 329.º, n.º 2 CPA',
        crimeCategory: 'Rebelião armada',
        art329RebeliaoArmada: true,
        totalSentenceYears: 15
      }
    },
    {
      label: 'Art. 63.º, n.º 2 al. f) (Art. 317.º espionagem >= 16 anos)',
      proc: {
        cpaArticleNumber: 317,
        penalCodeArticle: 'Art. 317.º CPA',
        crimeCategory: 'Espionagem',
        totalSentenceYears: 16
      }
    }
  ];

  for (const caso of casosProibidos) {
    const inmate = makeInmateFixture({ inmateId: 'inm-art63', version: 2 });
    const proc = makeProcessFixture({
      processId: 'proc-art63',
      inmateId: 'inm-art63',
      consentimentoReclusoLc: true,
      ...caso.proc
    });
    const mem = createMemoryFirestore({
      pnap_inmates: { 'inm-art63': inmate as unknown as Record<string, unknown> }
    });
    mem.seedSubcollection('pnap_inmates', 'inm-art63', 'judicial_processes', 'proc-art63', proc);

    await assert.rejects(
      () =>
        recordJudicialDecisionTransactional(
          mem.db,
          { user: penalCtrl, ipAddress: '127.0.0.1' },
          'inm-art63',
          'proc-art63',
          {
            decisionType: 'LC_DECISAO',
            lcDecisionEstado: 'CONCEDIDA',
            consentimentoReclusoLc: true,
            referenceDoc: 'DESP-TEP-2026',
            reason: `Tentativa de averbamento indevido (${caso.label})`,
            expectedVersion: 2
          }
        ),
      (err: unknown) => {
        const e = err as { statusCode?: number; code?: string };
        return e.statusCode === 409 && e.code === 'LC_VEDADA_ART_63';
      },
      `Esperava bloqueio LC_VEDADA_ART_63 para ${caso.label}`
    );
  }
});

// =============================================================================
// 6. HOMOLOGAÇÃO DE ESTABELECIMENTO ATÓMICA VIA RUNTRANSACTION (ONDA 2.3)
// =============================================================================
test('Onda 2.3 (server.ts): homologação de estabelecimento é atómica em runTransaction (tudo ou nada)', async () => {
  const admin = makeUser('admin-1', 'CENTRAL_ADMIN', { provinceId: 'all' });
  const officerToBind = makeUser('officer-bind', 'ESTABLISHMENT_DIRECTOR', {
    provinceId: 'luanda'
  });
  const draftEst = makeEstablishmentFixture({
    establishmentId: 'est-draft-1',
    provisioningStatus: 'DRAFT',
    activeInmatesCount: 0
  });
  const initialStats: ProvinceStatistics = {
    periodId: '2026-03',
    activeInmates: 0,
    totalCapacity: 0,
    occupancyRate: 0,
    availableSpots: 0,
    establishmentsCount: 0,
    preventiveCount: 0,
    convictedCount: 0,
    maleCount: 0,
    femaleCount: 0
  };

  // Cenário A: Falha na escrita de pnap_province_stats dentro da transação -> rollback total (zero escritas parciais)
  const failingMem = createMemoryFirestore(
    {
      pnap_establishments: { 'est-draft-1': draftEst as unknown as Record<string, unknown> },
      pnap_users: { 'officer-bind': officerToBind as unknown as Record<string, unknown> },
      pnap_province_stats: { luanda: initialStats as unknown as Record<string, unknown> }
    },
    { failOnTxWriteCollection: 'pnap_province_stats' }
  );

  const failingApp = buildAppForTest(failingMem, { 'admin-1': admin });
  const s1 = await startTestServer(failingApp);
  try {
    const resFail = await fetch(
      `http://127.0.0.1:${s1.port}/api/pnap/establishments/luanda/est-draft-1/homologate`,
      {
        method: 'POST',
        headers: { Authorization: 'Bearer token-admin-1', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          decreeNumber: 'DESP-MININT-01/2026',
          officerBindings: [{ uid: 'officer-bind', level: 'ESTABLISHMENT' }]
        })
      }
    );
    assert.equal(resFail.status, 500);
    // Garantir rollback atómico: estabelecimento continua DRAFT, stats=0, officer sem vínculo
    assert.equal(
      (failingMem.store.pnap_establishments['est-draft-1'] as unknown as EstablishmentProfile)
        .provisioningStatus,
      'DRAFT'
    );
    assert.equal(
      (failingMem.store.pnap_province_stats.luanda as unknown as ProvinceStatistics)
        .establishmentsCount,
      0
    );
    assert.equal(
      (failingMem.store.pnap_users['officer-bind'] as unknown as PnapUser).assignments
        .assignedEstablishmentId,
      undefined
    );
  } finally {
    await new Promise<void>((resolve) => s1.server.close(() => resolve()));
  }

  // Cenário B: Transação saudável -> commit simultâneo de estabelecimento, utilizador, estatísticas e auditoria
  const okMem = createMemoryFirestore({
    pnap_establishments: { 'est-draft-1': draftEst as unknown as Record<string, unknown> },
    pnap_users: { 'officer-bind': officerToBind as unknown as Record<string, unknown> },
    pnap_province_stats: { luanda: initialStats as unknown as Record<string, unknown> }
  });

  const okApp = buildAppForTest(okMem, { 'admin-1': admin });
  const s2 = await startTestServer(okApp);
  try {
    const resOk = await fetch(
      `http://127.0.0.1:${s2.port}/api/pnap/establishments/luanda/est-draft-1/homologate`,
      {
        method: 'POST',
        headers: { Authorization: 'Bearer token-admin-1', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          decreeNumber: 'DESP-MININT-01/2026',
          officerBindings: [{ uid: 'officer-bind', level: 'ESTABLISHMENT' }]
        })
      }
    );
    assert.equal(resOk.status, 200);
    const estAfter = okMem.store.pnap_establishments[
      'est-draft-1'
    ] as unknown as EstablishmentProfile;
    const statsAfter = okMem.store.pnap_province_stats.luanda as unknown as ProvinceStatistics;
    const officerAfter = okMem.store.pnap_users['officer-bind'] as unknown as PnapUser;

    assert.equal(estAfter.provisioningStatus, 'HOMOLOGATED');
    assert.equal(estAfter.homologationDecreeNumber, 'DESP-MININT-01/2026');
    assert.equal(statsAfter.establishmentsCount, 1);
    assert.equal(statsAfter.totalCapacity, 40);
    assert.equal(officerAfter.assignments.assignedEstablishmentId, 'est-draft-1');
    assert.ok(Object.keys(okMem.store.pnap_audit_logs || {}).length >= 2);
  } finally {
    await new Promise<void>((resolve) => s2.server.close(() => resolve()));
  }
});
