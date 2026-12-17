import test from 'node:test';
import assert from 'node:assert/strict';
import type { Firestore } from 'firebase-admin/firestore';
import {
  addJudicialProcessTransactional,
  admitInmateTransactional,
  extinguishJudicialProcessTransactional,
  finalizeDeathCommunicationsTransactional,
  legalTransitionTransactional,
  receiveTransferTransactional,
  recordJudicialDecisionTransactional,
  registerExitTransactional,
  registerExternalConductionEscapeTransactional,
  signAndExecuteReleaseTransactional,
  type ActorContext
} from '../stateMachine';
import type {
  EstablishmentProfile,
  ExternalConductionRecord,
  IdentityLock,
  Inmate,
  JudicialProcess,
  LegalStatus,
  PnapUser,
  ProvinceId,
  ProvinceStatistics,
  ReleaseRecord,
  TransferRecord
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
    subcollections,
    seedSubcollection(
      parentCol: string,
      parentId: string,
      subCol: string,
      docId: string,
      data: unknown
    ) {
      const subMap = getSubMap(`${parentCol}/${parentId}`, subCol);
      subMap[docId] = deepClone(data as Record<string, unknown>);
    }
  };
}

function makeDirectorActor(
  provinceId: ProvinceId = 'luanda',
  establishmentId = 'est-lua-1'
): ActorContext {
  const user: PnapUser = {
    uid: 'dir-1',
    profile: {
      uid: 'dir-1',
      fullName: 'Director Carlos Mendes',
      email: 'director@pnap.ao',
      status: 'active',
      badgeNumber: 'PNAP-001',
      rank: 'Comissário Prisional',
      phone: '+244923000001'
    },
    assignments: {
      role: 'ESTABLISHMENT_DIRECTOR',
      assignedProvinceId: provinceId,
      assignedEstablishmentId: establishmentId,
      permissions: []
    }
  };
  return {
    user,
    ipAddress: '127.0.0.1'
  };
}

function makeEstablishment(
  provinceId: ProvinceId = 'luanda',
  establishmentId = 'est-lua-1',
  occupiedIds: string[] = []
): EstablishmentProfile {
  return {
    establishmentId,
    provinceId,
    name: `Estabelecimento ${establishmentId}`,
    code: establishmentId.toUpperCase(),
    type: 'PENITENCIARIA',
    securityLevel: 'MEDIA',
    directorName: 'Director Carlos Mendes',
    address: 'Luanda',
    totalCapacity: 500,
    activeInmatesCount: occupiedIds.length,
    provisioningStatus: 'HOMOLOGATED',
    pavilions: [
      {
        pavilionId: 'pav-1',
        name: 'Pavilhão A',
        securityType: 'ORDINARIO',
        genderScope: 'M',
        allowedLegalStatus: 'MISTO',
        blocks: [
          {
            blockId: 'blk-1',
            name: 'Bloco 1',
            cells: [
              {
                cellId: 'cell-1',
                code: 'C-101',
                capacity: 20,
                currentOccupants: occupiedIds.length,
                securityLevel: 'MEDIA',
                inmateIds: [...occupiedIds]
              }
            ]
          }
        ]
      }
    ]
  };
}

function makeStats(
  partial: Partial<ProvinceStatistics> = {}
): ProvinceStatistics {
  return {
    periodId: '2026-Q4',
    activeInmates: 0,
    totalCapacity: 500,
    occupancyRate: 0,
    availableSpots: 500,
    establishmentsCount: 1,
    preventiveCount: 0,
    convictedCount: 0,
    maleCount: 0,
    femaleCount: 0,
    ...partial
  };
}

function makeInmateProfileFixture(
  inmateId: string,
  matricula: string,
  fullName: string,
  biNumber: string
): Inmate['profile'] {
  return {
    inmateId,
    matricula,
    fullName,
    biNumber,
    dateOfBirth: '1992-04-10',
    gender: 'M',
    nationality: 'Angolana',
    fatherName: 'Pai Teste',
    motherName: 'Mãe Teste',
    neighborhood: 'Maianga',
    provinceOfOrigin: 'luanda',
    photoUrl: '',
    emergencyContact: {
      name: 'Familia Teste',
      relationship: 'IRMÃO',
      phone: '+244923000000'
    }
  };
}

function makeInmateAdmissionFixture(
  admissionId: string,
  processNumber: string,
  mandateNumber: string,
  admissionDate = '2026-01-10'
): Inmate['admission'] {
  return {
    admissionId,
    admissionDate,
    mandateNumber,
    courtName: 'Tribunal da Comarca de Luanda',
    processNumber,
    custodyReason: 'Mandado Judicial',
    initialPavilionId: 'pav-1',
    intakeOfficer: 'Director Carlos Mendes'
  };
}

function makeInmateLegalFixture(
  legalStatus: Exclude<LegalStatus, 'EXTINTO'>,
  years = 0
): Inmate['legal'] {
  return {
    legalStatus,
    crimeCategory: 'FURTO',
    penalCodeArticle: 'Art. 392.º CPA',
    totalSentenceYears: years,
    totalSentenceMonths: 0,
    timeServedMonths: 0,
    remissionEarnedMonths: 0,
    endOfSentenceDate: '',
    eligibleParoleDate: ''
  };
}

function makeRehabFixture(educationLevel = 'Básico'): Inmate['rehabilitation'] {
  return {
    educationLevel,
    coursesEnrolled: [],
    jobAssignment: 'Nenhum',
    meritPoints: 80,
    conductClassification: 'BOM'
  };
}

function makePostInstitutionalFixture(): Inmate['postInstitutional'] {
  return {
    reintegrationPlanStatus: 'EM_ANALISE',
    familyShelterConfirmed: false,
    vocationalRecommendation: 'Nenhuma'
  };
}

function makeInmateFixture(
  inmateId: string,
  provinceId: ProvinceId,
  establishmentId: string,
  legalStatus: Exclude<LegalStatus, 'EXTINTO'>,
  consolidatedLegalStatus: LegalStatus,
  overrides: Partial<Inmate> = {}
): Inmate {
  return {
    inmateId,
    provinceId,
    establishmentId,
    pavilionId: 'pav-1',
    blockId: 'blk-1',
    cellId: 'cell-1',
    profile: makeInmateProfileFixture(
      inmateId,
      `MAT-${inmateId.toUpperCase()}`,
      `Recluso ${inmateId}`,
      ''
    ),
    admission: makeInmateAdmissionFixture(
      `adm-${inmateId}`,
      `PROC-${inmateId}-1`,
      `MND-${inmateId}`
    ),
    legal: makeInmateLegalFixture(
      legalStatus,
      consolidatedLegalStatus === 'CONDENADO' ? 4 : 0
    ),
    health: {
      bloodType: 'O+',
      chronicDiseases: [],
      allergies: [],
      dailyMedication: [],
      mentalHealthStatus: 'Estável',
      lastMedicalCheckup: '2026-01-10',
      dietaryRestrictions: 'Comum'
    },
    rehabilitation: makeRehabFixture('Médio'),
    disciplinary: { infractionsCount: 0, sanctionHistory: [] },
    incidents: [],
    postInstitutional: makePostInstitutionalFixture(),
    documents: [],
    visitors: [],
    visits: [],
    currentStatus: 'ATIVO',
    custodyState: 'ATIVO_NA_UNIDADE',
    consolidatedLegalStatus,
    activeProcessesCount: 1,
    identityLockKey: `mat-MAT-${inmateId.toUpperCase()}`,
    version: 1,
    ...overrides
  };
}

function makeNationalIndexFixture(inmate: Inmate): Record<string, unknown> {
  return {
    inmateId: inmate.inmateId,
    matricula: inmate.profile.matricula,
    fullName: inmate.profile.fullName,
    biNumber: inmate.profile.biNumber,
    provinceId: inmate.provinceId,
    provinceName: inmate.provinceId.toUpperCase(),
    establishmentId: inmate.establishmentId,
    establishmentName: `Estabelecimento ${inmate.establishmentId}`,
    pavilionId: inmate.pavilionId,
    pavilionName: 'Pavilhão A',
    blockId: inmate.blockId,
    cellId: inmate.cellId,
    cellCode: 'C-101',
    processNumber: inmate.admission.processNumber,
    legalStatus: inmate.legal.legalStatus,
    consolidatedLegalStatus: inmate.consolidatedLegalStatus,
    crimeCategory: inmate.legal.crimeCategory,
    penalCodeArticle: inmate.legal.penalCodeArticle,
    parentName: 'Pai Teste / Mãe Teste',
    emergencyContactName: 'Familia Teste',
    emergencyPhone: '+244923000000',
    neighborhood: '',
    photoUrl: '',
    lastUpdated: '2026-01-10T00:00:00.000Z',
    custodyStatus: inmate.currentStatus,
    custodyState: inmate.custodyState,
    activeProcessesCount: inmate.activeProcessesCount,
    version: inmate.version,
    searchText: `${inmate.profile.matricula} ${inmate.profile.fullName}`.toLowerCase()
  };
}

test('Subfase 3A.1: DETIDO contabiliza em preventiveCount (nunca convictedCount) na admissão e na saída e sincroniza índice nacional', async () => {
  const actor = makeDirectorActor('luanda', 'est-lua-1');
  const mem = createMemoryFirestore({
    pnap_establishments: {
      'est-lua-1': makeEstablishment('luanda', 'est-lua-1') as unknown as Record<string, unknown>
    },
    pnap_province_stats: {
      luanda: makeStats() as unknown as Record<string, unknown>
    }
  });

  const adm = await admitInmateTransactional(mem.db, actor, {
    inmateId: 'inm-det-1',
    provinceId: 'luanda',
    establishmentId: 'est-lua-1',
    profile: makeInmateProfileFixture('inm-det-1', 'DET-001', 'João Detido', ''),
    admission: makeInmateAdmissionFixture('adm-det-1', 'PROC-DET-01', 'MND-DET-01', '2026-02-01'),
    legal: makeInmateLegalFixture('DETIDO', 0),
    rehabilitation: makeRehabFixture('Básico'),
    postInstitutional: makePostInstitutionalFixture()
  });

  const statsAfterAdm = mem.store.pnap_province_stats.luanda as unknown as ProvinceStatistics;
  assert.equal(statsAfterAdm.activeInmates, 1);
  assert.equal(statsAfterAdm.preventiveCount, 1);
  assert.equal(statsAfterAdm.convictedCount, 0);

  const idxAfterAdm = mem.store.pnap_national_inmate_index['inm-det-1'];
  assert.equal(idxAfterAdm.consolidatedLegalStatus, 'DETIDO');
  assert.equal(idxAfterAdm.legalStatus, 'DETIDO');
  assert.equal(idxAfterAdm.custodyState, 'ATIVO_NA_UNIDADE');
  assert.equal(idxAfterAdm.activeProcessesCount, 1);

  await registerExitTransactional(mem.db, actor, 'inm-det-1', {
    modality: 'LIBERDADE_PROVISORIA',
    documentNumber: 'ALV-DET-01',
    authorityOrDetail: 'Juiz de Turno',
    exitDate: '2026-02-05',
    exitChecklist: {
      warrantSignedAndStamped: true,
      warrantAttachmentRef: 'ALV-DET-01'
    },
    expectedVersion: adm.inmate.version
  });

  const statsAfterExit = mem.store.pnap_province_stats.luanda as unknown as ProvinceStatistics;
  assert.equal(statsAfterExit.activeInmates, 0);
  assert.equal(statsAfterExit.preventiveCount, 0);
  assert.equal(statsAfterExit.convictedCount, 0);

  const idxAfterExit = mem.store.pnap_national_inmate_index['inm-det-1'];
  assert.equal(idxAfterExit.consolidatedLegalStatus, 'EXTINTO');
  assert.equal(idxAfterExit.custodyState, 'LIBERTADO');
  assert.equal(idxAfterExit.activeProcessesCount, 0);
});

test('Subfase 3A.2: addJudicialProcess, extinguishJudicialProcess, recordJudicialDecision e legalTransition sincronizam stats e índice', async () => {
  const actor = makeDirectorActor('luanda', 'est-lua-1');
  const inmate = makeInmateFixture('inm-proc-1', 'luanda', 'est-lua-1', 'DETIDO', 'DETIDO');
  const procDet: JudicialProcess = {
    processId: 'proc-1',
    inmateId: 'inm-proc-1',
    provinceId: 'luanda',
    establishmentId: 'est-lua-1',
    processNumber: 'PROC-1/2026',
    courtName: 'Tribunal de Luanda',
    crimeCategory: 'FURTO',
    penalCodeArticle: 'Art. 392.º CPA',
    legalStatus: 'DETIDO',
    totalSentenceYears: 0,
    totalSentenceMonths: 0,
    startDate: '2026-01-10',
    endOfSentenceDate: '',
    eligibleParoleDate: '',
    isActive: true,
    updatedAt: '2026-01-10T00:00:00.000Z',
    updatedBy: 'Sistema'
  };

  const mem = createMemoryFirestore({
    pnap_establishments: {
      'est-lua-1': makeEstablishment('luanda', 'est-lua-1', ['inm-proc-1']) as unknown as Record<string, unknown>
    },
    pnap_province_stats: {
      luanda: makeStats({
        activeInmates: 1,
        availableSpots: 499,
        preventiveCount: 1,
        convictedCount: 0,
        maleCount: 1
      }) as unknown as Record<string, unknown>
    },
    pnap_inmates: { 'inm-proc-1': inmate as unknown as Record<string, unknown> },
    pnap_national_inmate_index: { 'inm-proc-1': makeNationalIndexFixture(inmate) }
  });
  mem.seedSubcollection('pnap_inmates', 'inm-proc-1', 'judicial_processes', 'proc-1', procDet);

  // 1) legalTransition DETIDO -> CONDENADO deve mover preventiveCount -1 / convictedCount +1
  const tr = await legalTransitionTransactional(mem.db, actor, 'inm-proc-1', {
    processId: 'proc-1',
    sentenceAcordaoNumber: 'AC-100/2026',
    transitDate: '2026-02-01',
    totalSentenceYears: 3,
    totalSentenceMonths: 0,
    expectedVersion: 1
  });
  let stats = mem.store.pnap_province_stats.luanda as unknown as ProvinceStatistics;
  assert.equal(stats.preventiveCount, 0);
  assert.equal(stats.convictedCount, 1);
  assert.equal(mem.store.pnap_national_inmate_index['inm-proc-1'].consolidatedLegalStatus, 'CONDENADO');
  assert.equal(mem.store.pnap_national_inmate_index['inm-proc-1'].activeProcessesCount, 1);

  // 2) Adicionar segundo processo PREVENTIVO: já existe CONDENADO, não altera contadores mas atualiza activeProcessesCount
  const addedPrev = await addJudicialProcessTransactional(mem.db, actor, 'inm-proc-1', {
    processNumber: 'PROC-2/2026',
    courtName: 'Tribunal de Luanda',
    crimeCategory: 'ROUBO',
    legalStatus: 'PREVENTIVO',
    expectedVersion: tr.inmate.version
  });
  stats = mem.store.pnap_province_stats.luanda as unknown as ProvinceStatistics;
  assert.equal(stats.preventiveCount, 0);
  assert.equal(stats.convictedCount, 1);
  assert.equal(mem.store.pnap_national_inmate_index['inm-proc-1'].consolidatedLegalStatus, 'CONDENADO');
  assert.equal(mem.store.pnap_national_inmate_index['inm-proc-1'].activeProcessesCount, 2);

  // 3) Recurso no 2.º processo (PREVENTIVO -> RECORRENTE, mantendo proc-1 como CONDENADO)
  const decRev = await recordJudicialDecisionTransactional(mem.db, actor, 'inm-proc-1', addedPrev.process.processId, {
    decisionType: 'RECURSO',
    referenceDoc: 'REC-200/2026',
    courtOrAuthority: 'Tribunal da Relação',
    reason: 'Recurso admitido',
    decisionDate: '2026-02-15',
    expectedVersion: addedPrev.inmate.version
  });
  assert.equal((mem.store.pnap_province_stats.luanda as unknown as ProvinceStatistics).convictedCount, 1);

  // 4) Extinguir proc-1 (CONDENADO) ficando apenas proc-2 (RECORRENTE): move convictedCount -1 / preventiveCount +1
  const ext1 = await extinguishJudicialProcessTransactional(mem.db, actor, 'inm-proc-1', 'proc-1', {
    extintionReason: 'Amnistia',
    expectedVersion: decRev.inmate.version
  });
  stats = mem.store.pnap_province_stats.luanda as unknown as ProvinceStatistics;
  assert.equal(stats.convictedCount, 0);
  assert.equal(stats.preventiveCount, 1);
  assert.equal(ext1.inmate.consolidatedLegalStatus, 'RECORRENTE');
  assert.equal(mem.store.pnap_national_inmate_index['inm-proc-1'].consolidatedLegalStatus, 'RECORRENTE');
  assert.equal(mem.store.pnap_national_inmate_index['inm-proc-1'].legalStatus, 'RECORRENTE');
  assert.equal(mem.store.pnap_national_inmate_index['inm-proc-1'].activeProcessesCount, 1);

  // 5) Trânsito em julgado em proc-2 (RECORRENTE -> TRANSITO_EM_JULGADO): move preventiveCount -1 / convictedCount +1
  const decTrans = await recordJudicialDecisionTransactional(mem.db, actor, 'inm-proc-1', addedPrev.process.processId, {
    decisionType: 'TRANSITO',
    referenceDoc: 'GUIA-200/2026',
    guiaExecucaoRef: 'GUIA-200/2026',
    courtOrAuthority: 'Tribunal Supremo',
    reason: 'Trânsito certificado',
    decisionDate: '2026-02-20',
    expectedVersion: ext1.inmate.version
  });
  stats = mem.store.pnap_province_stats.luanda as unknown as ProvinceStatistics;
  assert.equal(stats.preventiveCount, 0);
  assert.equal(stats.convictedCount, 1);
  assert.equal(decTrans.inmate.consolidatedLegalStatus, 'TRANSITO_EM_JULGADO');
  assert.equal(mem.store.pnap_national_inmate_index['inm-proc-1'].consolidatedLegalStatus, 'TRANSITO_EM_JULGADO');
  assert.equal(mem.store.pnap_national_inmate_index['inm-proc-1'].legalStatus, 'TRANSITO_EM_JULGADO');
  assert.equal(mem.store.pnap_national_inmate_index['inm-proc-1'].activeProcessesCount, 1);
});

test('Subfase 3A.3: Transferência interprovincial, óbito e evasão em grupo usam consolidatedLegalStatus (mesmo quando legal.legalStatus legado diverge)', async () => {
  const actorLua = makeDirectorActor('luanda', 'est-lua-1');
  const actorBengo = makeDirectorActor('bengo', 'est-bgo-1');

  const trfInmate = makeInmateFixture('inm-trf', 'luanda', 'est-lua-1', 'PREVENTIVO', 'CONDENADO', {
    currentStatus: 'TRANSFERIDO',
    custodyState: 'EM_TRANSITO_TRANSFERENCIA',
    pendingTransferId: 'trf-1'
  });
  const trfRecord: TransferRecord = {
    transferId: 'trf-1',
    inmateId: 'inm-trf',
    inmateName: trfInmate.profile.fullName,
    matricula: trfInmate.profile.matricula,
    originProvinceId: 'luanda',
    originEstablishmentId: 'est-lua-1',
    destinationProvinceId: 'bengo',
    destinationEstablishmentId: 'est-bgo-1',
    justification: 'Segurança',
    securityEscort: 'Escolta Central',
    authorizedBy: 'Director Geral',
    status: 'EM_TRANSITO',
    stage: 'DISPATCHED',
    requestDate: '2026-02-01T10:00:00.000Z',
    requestedByName: 'Dir'
  };

  const deathInmate = makeInmateFixture('inm-die', 'luanda', 'est-lua-1', 'PREVENTIVO', 'CONDENADO');
  const deathRel: ReleaseRecord = {
    releaseId: 'rel-die-1',
    inmateId: 'inm-die',
    fullName: deathInmate.profile.fullName,
    matricula: deathInmate.profile.matricula,
    provinceId: 'luanda',
    establishmentId: 'est-lua-1',
    alvaraNumber: 'OBT-001',
    judgeName: 'Dr. Médico',
    releaseDate: '2026-02-12',
    reason: 'OBITO',
    resultingStatus: 'FALECIDO',
    workflowStage: 'OBITO_ATESTADO_AGUARDA_OFICIOS',
    deathData: {
      deathDateTime: '2026-02-12T08:00:00Z',
      deathLocationType: 'ESTABELECIMENTO_PRISIONAL',
      apparentCause: 'MORTE_NATURAL',
      attestingDoctorName: 'Dr. Médico',
      attestingDoctorOrderNumber: 'OM-123',
      deathCertificateNumber: 'OBT-001',
      medicalAttestedAt: '2026-02-12T08:30:00Z'
    },
    registeredBy: 'Dir',
    registeredAt: '2026-02-12T09:00:00Z'
  };

  const escDetido = makeInmateFixture('inm-esc-1', 'luanda', 'est-lua-1', 'DETIDO', 'DETIDO', {
    custodyState: 'EM_DILIGENCIA_EXTERNA',
    activeExternalConductionId: 'cond-1'
  });
  const escCond = makeInmateFixture('inm-esc-2', 'luanda', 'est-lua-1', 'PREVENTIVO', 'CONDENADO', {
    custodyState: 'EM_DILIGENCIA_EXTERNA',
    activeExternalConductionId: 'cond-1'
  });
  const conduction: ExternalConductionRecord = {
    conducaoId: 'cond-1',
    provinceId: 'luanda',
    establishmentId: 'est-lua-1',
    furId: 'inm-esc-1',
    furIds: ['inm-esc-1', 'inm-esc-2'],
    fursSummary: [],
    internamentoId: 'cyc-1',
    tipo: 'DILIGENCIA_JUDICIAL',
    urgencia: false,
    destinoEntidade: 'Tribunal Provincial',
    dataHoraSaidaPrevista: '2026-02-12T09:00:00Z',
    dataHoraRetornoPrevista: '2026-02-12T17:00:00Z',
    nivelRiscoEscolta: 'MEDIO',
    chefeEscoltaId: 'esc-1',
    chefeEscoltaName: 'Chefe Escolta',
    agentesEscoltaIds: ['ag-1'],
    agentesEscoltaNames: ['Agente 1'],
    viaturas: [{ matricula: 'LD-01-AA', tipo: 'Carrinha' }],
    armamentoEquipamento: { armas: 'Padrão', algemas: 2, radios: 'VHF-1' },
    status: 'EM_CONDUCAO',
    createdAt: '2026-02-12T08:00:00Z',
    createdByUid: 'dir-1',
    createdByName: 'Dir',
    updatedAt: '2026-02-12T08:00:00Z',
    version: 1
  };

  const mem = createMemoryFirestore({
    pnap_establishments: {
      'est-lua-1': makeEstablishment('luanda', 'est-lua-1', [
        'inm-trf',
        'inm-die',
        'inm-esc-1',
        'inm-esc-2'
      ]) as unknown as Record<string, unknown>,
      'est-bgo-1': makeEstablishment('bengo', 'est-bgo-1', []) as unknown as Record<string, unknown>
    },
    pnap_province_stats: {
      luanda: makeStats({
        activeInmates: 4,
        availableSpots: 496,
        preventiveCount: 1,
        convictedCount: 3,
        maleCount: 4
      }) as unknown as Record<string, unknown>,
      bengo: makeStats() as unknown as Record<string, unknown>
    },
    pnap_inmates: {
      'inm-trf': trfInmate as unknown as Record<string, unknown>,
      'inm-die': deathInmate as unknown as Record<string, unknown>,
      'inm-esc-1': escDetido as unknown as Record<string, unknown>,
      'inm-esc-2': escCond as unknown as Record<string, unknown>
    },
    pnap_national_inmate_index: {
      'inm-trf': makeNationalIndexFixture(trfInmate),
      'inm-die': makeNationalIndexFixture(deathInmate),
      'inm-esc-1': makeNationalIndexFixture(escDetido),
      'inm-esc-2': makeNationalIndexFixture(escCond)
    },
    pnap_transfers: { 'trf-1': trfRecord as unknown as Record<string, unknown> },
    pnap_releases: { 'rel-die-1': deathRel as unknown as Record<string, unknown> },
    pnap_conducoes_externas: { 'cond-1': conduction as unknown as Record<string, unknown> },
    pnap_identity_locks: {
      [trfInmate.identityLockKey!]: {
        lockKey: trfInmate.identityLockKey!,
        inmateId: 'inm-trf',
        matricula: trfInmate.profile.matricula,
        normalizedBiNumber: trfInmate.profile.matricula,
        fullNameNormalized: trfInmate.profile.fullName.toUpperCase(),
        activeCustodyState: 'EM_TRANSITO_TRANSFERENCIA',
        lastUpdated: '2026-02-01T10:00:00.000Z'
      }
    }
  });
  mem.seedSubcollection('pnap_inmates', 'inm-die', 'judicial_processes', 'p-die', {
    processId: 'p-die',
    inmateId: 'inm-die',
    provinceId: 'luanda',
    establishmentId: 'est-lua-1',
    processNumber: 'PROC-DIE',
    courtName: 'Tribunal',
    crimeCategory: 'HOMICIDIO',
    penalCodeArticle: 'Art. 147.º CPA',
    legalStatus: 'CONDENADO',
    totalSentenceYears: 10,
    totalSentenceMonths: 0,
    startDate: '2026-01-10',
    endOfSentenceDate: '',
    eligibleParoleDate: '',
    isActive: true,
    updatedAt: '2026-01-10T00:00:00Z',
    updatedBy: 'Sys'
  });

  // 1) Recepção da transferência no Bengo
  await receiveTransferTransactional(mem.db, actorBengo, 'trf-1', { expectedVersion: 1 });
  let luandaStats = mem.store.pnap_province_stats.luanda as unknown as ProvinceStatistics;
  const bengoStats = mem.store.pnap_province_stats.bengo as unknown as ProvinceStatistics;
  assert.equal(luandaStats.convictedCount, 2);
  assert.equal(luandaStats.preventiveCount, 1);
  assert.equal(bengoStats.convictedCount, 1);
  assert.equal(bengoStats.preventiveCount, 0);
  assert.equal(mem.store.pnap_national_inmate_index['inm-trf'].consolidatedLegalStatus, 'CONDENADO');

  // 2) Óbito encerrado em Luanda
  await finalizeDeathCommunicationsTransactional(mem.db, actorLua, 'rel-die-1', {
    familyNotifiedAt: '2026-02-12T10:00',
    familyNotificationChannel: 'Presencial',
    familyRecipientName: 'Familia Teste',
    familyRecipientBi: '009998887LA010',
    familyRecipientSigned: true
  });
  luandaStats = mem.store.pnap_province_stats.luanda as unknown as ProvinceStatistics;
  assert.equal(luandaStats.convictedCount, 1);
  assert.equal(luandaStats.preventiveCount, 1);
  assert.equal(mem.store.pnap_national_inmate_index['inm-die'].consolidatedLegalStatus, 'EXTINTO');
  assert.equal(mem.store.pnap_national_inmate_index['inm-die'].custodyState, 'FALECIDO');
  assert.equal(mem.store.pnap_national_inmate_index['inm-die'].activeProcessesCount, 0);

  // 3) Evasão em condução externa em grupo
  await registerExternalConductionEscapeTransactional(mem.db, actorLua, 'cond-1', {
    escapedFurIds: ['inm-esc-1', 'inm-esc-2'],
    exactLocation: 'Rotunda da Camama',
    circumstancesAndMeans: 'Fuga durante engarrafamento'
  });
  luandaStats = mem.store.pnap_province_stats.luanda as unknown as ProvinceStatistics;
  assert.equal(luandaStats.activeInmates, 0);
  assert.equal(luandaStats.preventiveCount, 0);
  assert.equal(luandaStats.convictedCount, 0);
  assert.equal(mem.store.pnap_national_inmate_index['inm-esc-1'].consolidatedLegalStatus, 'DETIDO');
  assert.equal(mem.store.pnap_national_inmate_index['inm-esc-2'].consolidatedLegalStatus, 'CONDENADO');
});

test('Subfase 3A.4: signAndExecuteReleaseTransactional sincroniza cadeia-a-cadeia e soltura total no índice e estatísticas', async () => {
  const actor = makeDirectorActor('luanda', 'est-lua-1');
  const inmate = makeInmateFixture('inm-rel-1', 'luanda', 'est-lua-1', 'CONDENADO', 'CONDENADO', {
    activeProcessesCount: 2
  });
  const procCond: JudicialProcess = {
    processId: 'p-cond',
    inmateId: 'inm-rel-1',
    provinceId: 'luanda',
    establishmentId: 'est-lua-1',
    processNumber: 'PROC-COND',
    courtName: 'Tribunal',
    crimeCategory: 'FURTO',
    penalCodeArticle: 'Art. 392.º CPA',
    legalStatus: 'CONDENADO',
    guiaExecucaoRef: 'GUIA-COND-01',
    totalSentenceYears: 2,
    totalSentenceMonths: 0,
    startDate: '2026-01-10',
    endOfSentenceDate: '',
    eligibleParoleDate: '',
    isActive: true,
    updatedAt: '2026-01-10T00:00:00Z',
    updatedBy: 'Sys'
  };
  const procPrev: JudicialProcess = {
    ...procCond,
    processId: 'p-prev',
    processNumber: 'PROC-PREV',
    legalStatus: 'PREVENTIVO',
    guiaExecucaoRef: undefined,
    detentionTitleRef: 'MND-PREV-01',
    initialDetentionDate: '2026-01-10',
    totalSentenceYears: 0
  };
  const chainedRel: ReleaseRecord = {
    releaseId: 'rel-chain-1',
    inmateId: 'inm-rel-1',
    fullName: inmate.profile.fullName,
    matricula: inmate.profile.matricula,
    provinceId: 'luanda',
    establishmentId: 'est-lua-1',
    alvaraNumber: 'ALV-CHAIN-1',
    judgeName: 'Juiz A',
    releaseDate: '2026-02-20',
    reason: 'CUMPRIMENTO_PENA',
    resultingStatus: 'MANTIDO_OUTRO_PROCESSO',
    workflowStage: 'SOLTURA_INSTRUIDA_AGUARDA_ASSINATURA',
    extinguishProcessId: 'p-cond',
    exitChecklist: {
      warrantSignedAndStamped: true,
      warrantAttachmentRef: 'ALV-CHAIN-1'
    },
    registeredBy: 'Secretário',
    registeredAt: '2026-02-20T09:00:00Z'
  };
  const totalRel: ReleaseRecord = {
    releaseId: 'rel-total-1',
    inmateId: 'inm-rel-1',
    fullName: inmate.profile.fullName,
    matricula: inmate.profile.matricula,
    provinceId: 'luanda',
    establishmentId: 'est-lua-1',
    alvaraNumber: 'ALV-TOTAL-1',
    judgeName: 'Juiz B',
    releaseDate: '2026-02-25',
    reason: 'LIBERDADE_PROVISORIA',
    resultingStatus: 'PENDENTE_ASSINATURA',
    workflowStage: 'SOLTURA_INSTRUIDA_AGUARDA_ASSINATURA',
    extinguishProcessId: 'p-prev',
    exitChecklist: {
      warrantSignedAndStamped: true,
      warrantAttachmentRef: 'ALV-TOTAL-1'
    },
    registeredBy: 'Secretário',
    registeredAt: '2026-02-25T09:00:00Z'
  };

  const mem = createMemoryFirestore({
    pnap_establishments: {
      'est-lua-1': makeEstablishment('luanda', 'est-lua-1', ['inm-rel-1']) as unknown as Record<string, unknown>
    },
    pnap_province_stats: {
      luanda: makeStats({
        activeInmates: 1,
        availableSpots: 499,
        preventiveCount: 0,
        convictedCount: 1,
        maleCount: 1
      }) as unknown as Record<string, unknown>
    },
    pnap_inmates: { 'inm-rel-1': inmate as unknown as Record<string, unknown> },
    pnap_national_inmate_index: { 'inm-rel-1': makeNationalIndexFixture(inmate) },
    pnap_releases: {
      'rel-chain-1': chainedRel as unknown as Record<string, unknown>,
      'rel-total-1': totalRel as unknown as Record<string, unknown>
    }
  });
  mem.seedSubcollection('pnap_inmates', 'inm-rel-1', 'judicial_processes', 'p-cond', procCond);
  mem.seedSubcollection('pnap_inmates', 'inm-rel-1', 'judicial_processes', 'p-prev', procPrev);

  const chainRes = await signAndExecuteReleaseTransactional(mem.db, actor, 'rel-chain-1', {
    expectedVersion: 1,
    chainNextProcess: true
  });
  const statsAfterChain = mem.store.pnap_province_stats.luanda as unknown as ProvinceStatistics;
  assert.equal(statsAfterChain.activeInmates, 1);
  assert.equal(statsAfterChain.convictedCount, 0);
  assert.equal(statsAfterChain.preventiveCount, 1);
  assert.equal(mem.store.pnap_national_inmate_index['inm-rel-1'].consolidatedLegalStatus, 'PREVENTIVO');
  assert.equal(mem.store.pnap_national_inmate_index['inm-rel-1'].legalStatus, 'PREVENTIVO');
  assert.equal(mem.store.pnap_national_inmate_index['inm-rel-1'].activeProcessesCount, 1);
  assert.equal(mem.store.pnap_national_inmate_index['inm-rel-1'].custodyState, 'ATIVO_NA_UNIDADE');

  await signAndExecuteReleaseTransactional(mem.db, actor, 'rel-total-1', {
    expectedVersion: chainRes.inmate.version
  });
  const statsAfterTotal = mem.store.pnap_province_stats.luanda as unknown as ProvinceStatistics;
  assert.equal(statsAfterTotal.activeInmates, 0);
  assert.equal(statsAfterTotal.convictedCount, 0);
  assert.equal(statsAfterTotal.preventiveCount, 0);
  assert.equal(mem.store.pnap_national_inmate_index['inm-rel-1'].consolidatedLegalStatus, 'EXTINTO');
  assert.equal(mem.store.pnap_national_inmate_index['inm-rel-1'].activeProcessesCount, 0);
  assert.equal(mem.store.pnap_national_inmate_index['inm-rel-1'].custodyState, 'LIBERTADO');
});

test('Subfase 3A.5: pnap_identity_locks transição mat-... -> bi-... em reentrada não deixa órfãos e preserva unicidade', async () => {
  const actor = makeDirectorActor('luanda', 'est-lua-1');
  const mem = createMemoryFirestore({
    pnap_establishments: {
      'est-lua-1': makeEstablishment('luanda', 'est-lua-1') as unknown as Record<string, unknown>
    },
    pnap_province_stats: { luanda: makeStats() as unknown as Record<string, unknown> },
    pnap_identity_locks: {
      'bi-999888777LA001': {
        lockKey: 'bi-999888777LA001',
        inmateId: 'inm-other',
        matricula: 'MAT-OTHER',
        normalizedBiNumber: '999888777LA001',
        fullNameNormalized: 'OUTRO RECLUSO',
        activeCustodyState: 'ATIVO_NA_UNIDADE',
        lastUpdated: '2026-01-01T00:00:00.000Z'
      } as unknown as Record<string, unknown>
    }
  });

  // 1) Admissão provisória sem BI -> cria mat-MAT-PROV-01
  const firstAdm = await admitInmateTransactional(mem.db, actor, {
    inmateId: 'inm-prov-1',
    provinceId: 'luanda',
    establishmentId: 'est-lua-1',
    profile: makeInmateProfileFixture('inm-prov-1', 'MAT-PROV-01', 'Pedro Sem BI', ''),
    admission: makeInmateAdmissionFixture('adm-prov-1', 'PROC-PROV-1', 'MND-PROV-1', '2026-01-10'),
    legal: makeInmateLegalFixture('PREVENTIVO', 0),
    rehabilitation: makeRehabFixture('Básico'),
    postInstitutional: makePostInstitutionalFixture()
  });

  assert.equal(firstAdm.inmate.identityLockKey, 'mat-MAT-PROV-01');
  assert.ok(mem.store.pnap_identity_locks['mat-MAT-PROV-01']);

  // 2) Libertação para permitir reentrada
  await registerExitTransactional(mem.db, actor, 'inm-prov-1', {
    modality: 'LIBERDADE_PROVISORIA',
    documentNumber: 'ALV-PROV-1',
    authorityOrDetail: 'Juiz',
    exitDate: '2026-01-20',
    exitChecklist: {
      warrantSignedAndStamped: true,
      warrantAttachmentRef: 'ALV-PROV-1'
    },
    expectedVersion: firstAdm.inmate.version
  });
  assert.equal(
    (mem.store.pnap_identity_locks['mat-MAT-PROV-01'] as unknown as IdentityLock).activeCustodyState,
    'LIBERTADO'
  );

  // 3) Tentativa de reentrada com BI já ocupado por outro recluso deve falhar com IDENTITY_CONFLICT
  await assert.rejects(
    admitInmateTransactional(mem.db, actor, {
      inmateId: 'inm-prov-1',
      reentry: true,
      identityValidated: true,
      provinceId: 'luanda',
      establishmentId: 'est-lua-1',
      profile: makeInmateProfileFixture('inm-prov-1', 'MAT-PROV-01', 'Pedro Sem BI', '999888777LA001'),
      admission: makeInmateAdmissionFixture('adm-prov-fail', 'PROC-PROV-2', 'MND-PROV-2', '2026-02-01'),
      legal: makeInmateLegalFixture('PREVENTIVO', 0),
      rehabilitation: makeRehabFixture('Básico'),
      postInstitutional: makePostInstitutionalFixture()
    }),
    (err: { code?: string }) => err.code === 'IDENTITY_CONFLICT'
  );

  // 4) Reentrada válida fornecendo BI novo: promove lock para bi-..., remove mat-... sem deixar órfãos
  const reentryOk = await admitInmateTransactional(mem.db, actor, {
    inmateId: 'inm-prov-1',
    reentry: true,
    identityValidated: true,
    provinceId: 'luanda',
    establishmentId: 'est-lua-1',
    profile: makeInmateProfileFixture('inm-prov-1', 'MAT-PROV-01', 'Pedro Sem BI', '001122334LA045'),
    admission: makeInmateAdmissionFixture('adm-prov-2', 'PROC-PROV-3', 'MND-PROV-3', '2026-02-05'),
    legal: makeInmateLegalFixture('PREVENTIVO', 0),
    rehabilitation: makeRehabFixture('Básico'),
    postInstitutional: makePostInstitutionalFixture()
  });

  assert.equal(reentryOk.inmate.identityLockKey, 'bi-001122334LA045');
  assert.equal(mem.store.pnap_identity_locks['mat-MAT-PROV-01'], undefined);
  assert.equal(
    (mem.store.pnap_identity_locks['bi-001122334LA045'] as unknown as IdentityLock).activeCustodyState,
    'ATIVO_NA_UNIDADE'
  );

  // 5) Tentativa de nova admissão duplicada usando apenas a matrícula antiga (sem BI) ainda é bloqueada pelo lock bi-...
  await assert.rejects(
    admitInmateTransactional(mem.db, actor, {
      inmateId: 'inm-dup-attempt',
      provinceId: 'luanda',
      establishmentId: 'est-lua-1',
      profile: makeInmateProfileFixture('inm-dup-attempt', 'MAT-PROV-01', 'Pedro Sem BI', ''),
      admission: makeInmateAdmissionFixture('adm-dup-1', 'PROC-DUP-1', 'MND-DUP-1', '2026-02-06'),
      legal: makeInmateLegalFixture('PREVENTIVO', 0),
      rehabilitation: makeRehabFixture('Básico'),
      postInstitutional: makePostInstitutionalFixture()
    }),
    (err: { code?: string }) => err.code === 'IDENTITY_CONFLICT'
  );
});
