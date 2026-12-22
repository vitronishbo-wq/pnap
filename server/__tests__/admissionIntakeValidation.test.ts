import test from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { DecodedIdToken } from 'firebase-admin/auth';
import type { Firestore } from 'firebase-admin/firestore';
import { createApp } from '../../server';
import {
  admitInmateTransactional,
  assignAdmissionTriageCellOrIsolationTransactional,
  authorizeObservationExtensionTransactional,
  buildAlternativeDocLockKey,
  buildDeterministicOperationHash,
  buildDeterministicOperationLockId,
  buildIdentityLockKey,
  collectAdmissionBiometricsPropertyTransactional,
  createAdmissionIndividualPlanTransactional,
  executeInternalMovementTransactional,
  homologateAdmissionProcessTransactional,
  manageAdmissionCourtOficioTransactional,
  normalizeCanonicalIdentityCode,
  precheckInmateConsultation,
  proposeObservationExtensionTransactional,
  receiveTransferTransactional,
  recordAdmissionMedicalExam72hTransactional,
  recordAdmissionPsychologyOrRehabTransactional,
  registerJuvenileJurisdictionalReferralTransactional,
  registerOriginReturnAdmissionTransactional,
  resolveAdmissionPendencyTransactional,
  signObservationConclusionActTransactional,
  StateMachineError,
  validateAndNormalizeOperationId,
  type ActorContext
} from '../stateMachine';
import { pnapStore } from '../../src/services/pnapStore';
import {
  canRegisterAdmissionAndWarrant,
  canResolveAdmissionPendency,
  isValidIdDocumentType,
  resolvePhysicalIntegrityStatus,
  validateAdmissionTitleByModality
} from '../../src/utils/admissionWorkflow';
import {
  previewCellAllocationCompatibility
} from '../../src/utils/cellAllocation';
import {
  OPERATIONAL_TEXT_LIMITS,
  buildOriginReturnPayloadHash,
  buildResolvePendencyPayloadHash,
  detectClinicalConfidentialityViolation,
  validateAndBuildOperationalHealthAlerts,
  validateOperationalTextFields
} from '../../src/utils/clinicalConfidentiality';
import type {
  AdmissionModality,
  AdmissionRecord,
  EstablishmentProfile,
  Inmate,
  InmateProfile,
  PnapUser,
  ProvinceId,
  ProvinceStatistics,
  TransferRecord,
  UserRole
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
  role: UserRole,
  provinceId: ProvinceId = 'luanda',
  establishmentId = 'est-lua-1',
  uidSuffix = role.toLowerCase()
): ActorContext {
  const user: PnapUser = {
    uid: `usr-${uidSuffix}`,
    profile: {
      uid: `usr-${uidSuffix}`,
      fullName: `Utilizador ${role}`,
      email: `${uidSuffix}@pnap.ao`,
      status: 'active',
      badgeNumber: `PNAP-${uidSuffix.toUpperCase()}`,
      rank: 'Oficial Prisional',
      phone: '+244923000100'
    },
    assignments: {
      role,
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

function makeRichEstablishment(
  provinceId: ProvinceId = 'luanda',
  establishmentId = 'est-lua-1'
): EstablishmentProfile {
  return {
    establishmentId,
    provinceId,
    name: 'Estabelecimento Prisional Central de Luanda',
    code: 'EPCL',
    type: 'PENITENCIARIA',
    securityLevel: 'ALTA',
    directorName: 'Director Carlos Mendes',
    address: 'Luanda',
    provisioningStatus: 'HOMOLOGATED',
    pavilions: [
      {
        pavilionId: 'pav-rec',
        name: 'Pavilhão de Receção & Observação',
        code: 'REC',
        genderScope: 'M',
        ageScope: 'ADULTO',
        genderProfile: 'M',
        ageProfile: 'ADULTO',
        pavilionCategory: 'RECEPCAO_OBSERVACAO',
        blocks: [
          {
            blockId: 'blk-rec-1',
            name: 'Triagem Inicial',
            code: 'REC-BL1',
            securityLevel: 'MEDIA',
            cells: [
              {
                cellId: 'cell-rec-01',
                code: 'REC-01',
                capacity: 6,
                currentOccupants: 0,
                inmateIds: []
              }
            ]
          }
        ]
      },
      {
        pavilionId: 'pav-adulto',
        name: 'Pavilhão Comum Adultos M',
        code: 'PAV-A',
        genderScope: 'M',
        ageScope: 'ADULTO',
        genderProfile: 'M',
        ageProfile: 'ADULTO',
        pavilionCategory: 'COMUM_DEFINITIVO',
        blocks: [
          {
            blockId: 'blk-a-1',
            name: 'Bloco B Propriedade',
            code: 'BL-B',
            definitiveBlockCode: 'BLOCO_B_PROPRIEDADE',
            securityLevel: 'MEDIA',
            cells: [
              {
                cellId: 'cell-a-01',
                code: 'A-101',
                capacity: 4,
                currentOccupants: 0,
                inmateIds: []
              }
            ]
          }
        ]
      },
      {
        pavilionId: 'pav-menor',
        name: 'Pavilhão Jovens (<18)',
        code: 'PAV-M',
        genderScope: 'M',
        ageScope: 'JOVEM_16_21',
        genderProfile: 'M',
        ageProfile: 'MENORES',
        pavilionCategory: 'MENORES_SEPARADO',
        blocks: [
          {
            blockId: 'blk-m-1',
            name: 'Bloco Separação Etária',
            code: 'BL-M',
            securityLevel: 'MEDIA',
            cells: [
              {
                cellId: 'cell-m-01',
                code: 'M-101',
                capacity: 4,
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

function makeStats(provinceId: ProvinceId = 'luanda'): ProvinceStatistics {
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

function baseValidAdmissionPayload(overrides: {
  inmateId?: string;
  recipientEntityOverride?: string;
  profile?: Partial<InmateProfile>;
  legal?: Record<string, unknown>;
  admission?: Record<string, unknown>;
  integrityCheck?: Record<string, unknown>;
} = {}): Parameters<typeof admitInmateTransactional>[2] {
  const inmateId = overrides.inmateId || 'inm-test-default';
  return {
    inmateId,
    ...(overrides.recipientEntityOverride ? { recipientEntityOverride: overrides.recipientEntityOverride } : {}),
    provinceId: 'luanda' as ProvinceId,
    establishmentId: 'est-lua-1',
    isInitialTriage: true,
    profile: {
      inmateId,
      fullName: 'António Baptista Neto',
      matricula: '2026-LUA-0001',
      gender: 'M',
      dateOfBirth: '1992-05-14',
      idDocumentType: 'BI',
      idDocumentNumber: '004411223LA041',
      biNumber: '004411223LA041',
      fatherName: '',
      motherName: '',
      neighborhood: '',
      provinceOfOrigin: 'Luanda',
      photoUrl: '',
      emergencyContact: { name: '', relationship: '', phone: '' },
      filiationStatus: 'NAO_DECLARADO',
      residenceStatus: 'SEM_MORADA_FIXA',
      contactStatus: 'SEM_CONTACTO',
      ageVerificationStatus: 'CONFIRMADA',
      ...(overrides.profile || {})
    } as InmateProfile,
    legal: {
      legalStatus: 'PREVENTIVO',
      crimeCategory: 'Furto Qualificado',
      penalCodeArticle: 'Art. 393.º CPA',
      penalClassificationStatus: 'CLASSIFICADA_CPA',
      processNumber: 'PROC-2026/001',
      prisonTimeEntryDate: '2026-04-10',
      preventiveStartDate: '2026-04-10',
      titleValidationStatus: 'VALIDO',
      ...(overrides.legal || {})
    } as unknown as Inmate['legal'],
    admission: {
      admissionId: 'adm-seed',
      admissionDate: '2026-04-10',
      processNumber: 'PROC-2026/001',
      custodyReason: 'Prisão Preventiva',
      initialPavilionId: 'pav-rec',
      intakeOfficer: 'Portaria PNAP',
      admissionModality: 'MANDADO_JUDICIAL_MP' as AdmissionModality,
      mandateNumber: 'MAND-2026/100',
      courtName: 'Tribunal da Comarca de Luanda',
      mandateIssueDate: '2026-04-09',
      disposalAuthority: 'Tribunal da Comarca de Luanda',
      penalRegime: 'FECHADO',
      titleValidationStatus: 'VALIDO',
      penalClassificationStatus: 'CLASSIFICADA_CPA',
      pavilionId: 'pav-rec',
      blockId: 'blk-rec-1',
      cellId: 'cell-rec-01',
      allocationType: 'DEFINITIVA',
      ...(overrides.admission || {})
    } as unknown as Inmate['admission'],
    integrityCheck: {
      integrityStatus: 'SEM_FERIMENTOS_VISIVEIS',
      escortingOfficerName: 'Insp. Mateus Domingos',
      escortingOfficerOrgan: 'SIC Luanda',
      originEntity: 'SIC Luanda',
      portariaDocumentType: 'MANDADO_JUDICIAL',
      portariaDocumentNumber: 'MAND-2026/100',
      warrantEndorsementStatus: 'AVERBADO',
      ...(overrides.integrityCheck || {})
    }
  };
}

// =========================================================================
// 1. RBAC GRANULAR E SIGILO CLÍNICO
// =========================================================================
test('1. RBAC Granular & Sigilo Clínico: bloqueios por papel e DLP não-bloqueante para confirmação', () => {
  const gateUser = makeActor('GATE_SECURITY').user;
  const healthUser = makeActor('HEALTH_SPECIALIST').user;
  const rehabUser = makeActor('REHABILITATION').user;
  const penalUser = makeActor('PENAL_CONTROL').user;

  const sampleAdm: AdmissionRecord = {
    admissionId: 'adm-1',
    inmateId: 'inm-1',
    fullName: 'Teste RBAC',
    matricula: '2026-01',
    provinceId: 'luanda',
    establishmentId: 'est-lua-1',
    courtName: 'Tribunal Luanda',
    crime: 'Furto',
    timestamp: new Date().toISOString(),
    registeredBy: 'Portaria',
    stage: 'ENTRADA_REGISTADA'
  };

  // GATE_SECURITY resolve portaria/averbamento/identificação, mas é bloqueado em clínico e título penal
  assert.equal(canResolveAdmissionPendency(gateUser, sampleAdm, 'AVERBAMENTO_MANDADO').allowed, true);
  assert.equal(canResolveAdmissionPendency(gateUser, sampleAdm, 'INTEGRIDADE_AVALIACAO').allowed, false);
  assert.equal(canResolveAdmissionPendency(gateUser, sampleAdm, 'SIGILO_CLINICO').allowed, false);
  assert.equal(canResolveAdmissionPendency(gateUser, sampleAdm, 'DOCUMENTACAO_PENAL').allowed, false);

  // HEALTH_SPECIALIST resolve clínico, mas é bloqueado em título e tipificação penal
  assert.equal(canResolveAdmissionPendency(healthUser, sampleAdm, 'INTEGRIDADE_AVALIACAO').allowed, true);
  assert.equal(canResolveAdmissionPendency(healthUser, sampleAdm, 'SIGILO_CLINICO').allowed, true);
  assert.equal(canResolveAdmissionPendency(healthUser, sampleAdm, 'TITULO_LEGITIMADOR').allowed, false);
  assert.equal(canResolveAdmissionPendency(healthUser, sampleAdm, 'IDENTIFICACAO').allowed, false);

  // REHABILITATION não pode registar entrada nem resolver título penal
  assert.equal(canRegisterAdmissionAndWarrant(rehabUser, 'luanda').allowed, false);
  assert.equal(canResolveAdmissionPendency(rehabUser, sampleAdm, 'TITULO_LEGITIMADOR').allowed, false);

  // PENAL_CONTROL resolve documentação penal e título legitimador
  assert.equal(canResolveAdmissionPendency(penalUser, sampleAdm, 'DOCUMENTACAO_PENAL').allowed, true);
  assert.equal(canResolveAdmissionPendency(penalUser, sampleAdm, 'TITULO_LEGITIMADOR').allowed, true);

  // DLP continua a bloquear exposição clínica, mas ausência de checkbox sigilo não bloqueia quando requireConfidentialityAck=false
  const dlpBlocked = detectClinicalConfidentialityViolation([
    'Paciente com hepatite e medicação antirretroviral'
  ]);
  assert.equal(dlpBlocked.violated, true);

  const nonBlockingAck = validateAndBuildOperationalHealthAlerts(
    {
      allergyFlags: ['ALERGIA_ALIMENTAR_SINTOMATICA'],
      confidentialityAcknowledged: false
    },
    { requireConfidentialityAck: false, callerRole: 'GATE_SECURITY' }
  );
  assert.equal(nonBlockingAck.ok, true);
  if (nonBlockingAck.ok) {
    assert.equal(nonBlockingAck.alerts.confidentialityAckStatus, 'PENDENTE');
  }
});

// =========================================================================
// 2. DUPLICAÇÃO, DOCUMENTO ALTERNATIVO & PROMOÇÃO ATÓMICA (mat -> bi)
// =========================================================================
test('2. Identidade: documento alternativo cria lock único, SEM_DOCUMENTO exige justificativo e promove mat->bi sem duplicar FUR', async () => {
  const { db, store } = createMemoryFirestore({
    pnap_establishments: { 'est-lua-1': makeRichEstablishment() as unknown as Record<string, unknown> },
    pnap_province_stats: { luanda: makeStats() as unknown as Record<string, unknown> }
  });
  const penalActor = makeActor('PENAL_CONTROL');
  const gateActor = makeActor('GATE_SECURITY');

  // A) Documento alternativo (PASSAPORTE) cria doc-PASSAPORTE-... e bloqueia duplicado com 409
  const altRes = await admitInmateTransactional(
    db,
    penalActor,
    baseValidAdmissionPayload({
      inmateId: 'inm-pass-1',
      profile: {
        ...baseValidAdmissionPayload().profile,
        matricula: '2026-LUA-ALT1',
        idDocumentType: 'PASSAPORTE',
        idDocumentNumber: 'N1234567',
        biNumber: ''
      }
    })
  );
  assert.equal(altRes.inmate.alternativeDocLockKey, 'doc-PASSAPORTE-N1234567');
  assert.ok(store.pnap_identity_locks['doc-PASSAPORTE-N1234567']);

  await assert.rejects(
    () =>
      admitInmateTransactional(
        db,
        penalActor,
        baseValidAdmissionPayload({
          inmateId: 'inm-pass-2',
          profile: {
            ...baseValidAdmissionPayload().profile,
            fullName: 'Outra Pessoa Mesmo Passaporte',
            matricula: '2026-LUA-ALT2',
            idDocumentType: 'PASSAPORTE',
            idDocumentNumber: 'N1234567',
            biNumber: ''
          }
        })
      ),
    (err: unknown) => err instanceof StateMachineError && err.statusCode === 409 && err.code === 'IDENTITY_CONFLICT'
  );

  // Precheck encontra candidato por documento alternativo
  const precheckRes = await precheckInmateConsultation(db, penalActor, {
    idDocumentType: 'PASSAPORTE',
    idDocumentNumber: 'N1234567'
  });
  assert.equal(precheckRes.found, true);
  assert.equal(precheckRes.inmate?.inmateId, 'inm-pass-1');

  // B) SEM_DOCUMENTO exige motivo + método provisório
  await assert.rejects(
    () =>
      admitInmateTransactional(
        db,
        penalActor,
        baseValidAdmissionPayload({
          inmateId: 'inm-sem-err',
          profile: {
            ...baseValidAdmissionPayload().profile,
            matricula: '2026-LUA-NODOC0',
            idDocumentType: 'SEM_DOCUMENTO',
            idDocumentNumber: '',
            biNumber: ''
          }
        })
      ),
    (err: unknown) =>
      err instanceof StateMachineError && err.statusCode === 400 && err.code === 'MISSING_NO_DOCUMENT_VERIFICATION'
  );

  // C) SEM_DOCUMENTO válido cria mat-... + pendência IDENTIFICACAO; promoção atómica mat -> bi sem duplicar FUR
  const noDocRes = await admitInmateTransactional(
    db,
    penalActor,
    baseValidAdmissionPayload({
      inmateId: 'inm-nodoc-1',
      profile: {
        ...baseValidAdmissionPayload().profile,
        matricula: '2026-LUA-NODOC1',
        idDocumentType: 'SEM_DOCUMENTO',
        idDocumentNumber: '',
        biNumber: '',
        noDocumentReason: 'Indocumentado na captura',
        provisionalVerificationMethod: 'Declaração oral confirmada por agente condutor'
      }
    })
  );
  assert.equal(noDocRes.inmate.identityLockKey, 'mat-2026LUA-NODOC1'.replace('2026LUA', '2026-LUA') === 'mat-2026-LUA-NODOC1' ? 'mat-2026-LUA-NODOC1' : noDocRes.inmate.identityLockKey);
  assert.ok(noDocRes.inmate.identityLockKey?.startsWith('mat-'));
  const oldMatLockKey = noDocRes.inmate.identityLockKey!;
  assert.ok(store.pnap_identity_locks[oldMatLockKey]);
  const idPend = noDocRes.admission.pendingDocumentations?.find((p) => p.category === 'IDENTIFICACAO');
  assert.ok(idPend && idPend.status === 'ABERTA');

  // GATE_SECURITY é bloqueado (403) ao tentar regularizar IDENTIFICACAO civil
  await assert.rejects(
    () =>
      resolveAdmissionPendencyTransactional(
        db,
        gateActor,
        noDocRes.admission.admissionId,
        idPend!.pendencyId,
        { idDocumentType: 'BI', biNumber: '009998881LA045' }
      ),
    (err: unknown) => err instanceof StateMachineError && err.statusCode === 403 && err.code === 'FORBIDDEN'
  );

  const furCountBefore = Object.keys(store.pnap_inmates).length;
  const promoted = await resolveAdmissionPendencyTransactional(
    db,
    penalActor,
    noDocRes.admission.admissionId,
    idPend!.pendencyId,
    {
      idDocumentType: 'BI',
      idDocumentNumber: '009998881LA045',
      biNumber: '009998881LA045',
      resolutionNote: 'BI apresentado pela família'
    }
  );
  const furCountAfter = Object.keys(store.pnap_inmates).length;
  assert.equal(furCountAfter, furCountBefore);
  assert.equal(promoted.inmate.inmateId, 'inm-nodoc-1');
  assert.equal(promoted.inmate.identityLockKey, 'bi-009998881LA045');
  assert.equal(store.pnap_identity_locks[oldMatLockKey], undefined);
  assert.ok(store.pnap_identity_locks['bi-009998881LA045']);

  // Conflito ao tentar promover BI já pertencente a outra FUR
  const dupNoDoc = await admitInmateTransactional(
    db,
    penalActor,
    baseValidAdmissionPayload({
      inmateId: 'inm-nodoc-2',
      profile: {
        ...baseValidAdmissionPayload().profile,
        fullName: 'Segundo Indocumentado',
        matricula: '2026-LUA-NODOC2',
        idDocumentType: 'SEM_DOCUMENTO',
        idDocumentNumber: '',
        biNumber: '',
        noDocumentReason: 'Indocumentado',
        provisionalVerificationMethod: 'Auto de verificação provisória'
      }
    })
  );
  const idPend2 = dupNoDoc.admission.pendingDocumentations!.find((p) => p.category === 'IDENTIFICACAO')!;
  await assert.rejects(
    () =>
      resolveAdmissionPendencyTransactional(
        db,
        penalActor,
        dupNoDoc.admission.admissionId,
        idPend2.pendencyId,
        { idDocumentType: 'BI', biNumber: '009998881LA045' }
      ),
    (err: unknown) => err instanceof StateMachineError && err.statusCode === 409 && err.code === 'IDENTITY_CONFLICT'
  );
});

// =========================================================================
// 3. MODALIDADES DE ENTRADA (LEI N.º 8/08 ART. 13.º) E BLOQUEIO DE HOMOLOGAÇÃO
// =========================================================================
test('3. Modalidades art. 13.º: validação por modalidade e bloqueio de homologação quando título irregular', async () => {
  // Validador puro por modalidade
  assert.equal(
    validateAdmissionTitleByModality({ modality: 'APRESENTACAO_VOLUNTARIA_ESPONTANEA' }).ok,
    false
  );
  assert.equal(
    validateAdmissionTitleByModality({
      modality: 'APRESENTACAO_VOLUNTARIA_COM_ORDEM',
      mandateNumber: 'ORD-01',
      courtName: 'MP Luanda',
      mandateIssueDate: '2026-04-10'
    }).ok,
    true
  );
  assert.equal(
    validateAdmissionTitleByModality({
      modality: 'CAPTURA_FLAGRANTE_DELITO',
      portariaDocumentNumber: 'AUTO-FD-99',
      originEntity: 'Polícia Nacional - 3.ª Esquadra',
      mandateIssueDate: '2026-04-10',
      escortingOfficerName: 'Agente Silva'
    }).ok,
    true
  );
  assert.equal(
    validateAdmissionTitleByModality({
      modality: 'EM_TRANSITO',
      portariaDocumentNumber: 'GUIA-TR-77',
      originEntity: 'EP Benguela',
      mandateIssueDate: '2026-04-10',
      escortingOfficerName: 'Subinsp. Costa'
    }).ok,
    true
  );

  // Servidor bloqueia TRANSFERENCIA direta e APRESENTACAO_VOLUNTARIA_ESPONTANEA
  const { db } = createMemoryFirestore({
    pnap_establishments: { 'est-lua-1': makeRichEstablishment() as unknown as Record<string, unknown> },
    pnap_province_stats: { luanda: makeStats() as unknown as Record<string, unknown> }
  });
  const penalActor = makeActor('PENAL_CONTROL');
  const directorActor = makeActor('ESTABLISHMENT_DIRECTOR');
  const healthActor = makeActor('HEALTH_SPECIALIST');

  await assert.rejects(
    () =>
      admitInmateTransactional(
        db,
        penalActor,
        baseValidAdmissionPayload({
          admission: {
            ...baseValidAdmissionPayload().admission,
            admissionModality: 'TRANSFERENCIA'
          }
        })
      ),
    (err: unknown) => err instanceof StateMachineError && err.code === 'TRANSFERENCIA_USE_TRANSFER_WORKFLOW'
  );

  await assert.rejects(
    () =>
      admitInmateTransactional(
        db,
        penalActor,
        baseValidAdmissionPayload({
          admission: {
            ...baseValidAdmissionPayload().admission,
            admissionModality: 'APRESENTACAO_VOLUNTARIA_ESPONTANEA',
            mandateNumber: '',
            mandateIssueDate: ''
          },
          integrityCheck: {
            ...baseValidAdmissionPayload().integrityCheck,
            portariaDocumentNumber: ''
          }
        })
      ),
    (err: unknown) => err instanceof StateMachineError && err.statusCode === 422
  );

  // Título sem data de emissão em mandado judicial fica IRREGULAR_EM_REVISAO e bloqueia HOMOLOGADO até regularização
  const irregRes = await admitInmateTransactional(
    db,
    penalActor,
    baseValidAdmissionPayload({
      inmateId: 'inm-irreg-1',
      profile: {
        ...baseValidAdmissionPayload().profile,
        matricula: '2026-LUA-IRREG1',
        biNumber: '004411223LA099',
        idDocumentNumber: '004411223LA099'
      },
      legal: {
        ...baseValidAdmissionPayload().legal,
        titleValidationStatus: 'IRREGULAR_EM_REVISAO'
      },
      admission: {
        ...baseValidAdmissionPayload().admission,
        mandateIssueDate: '',
        titleValidationStatus: 'IRREGULAR_EM_REVISAO'
      }
    })
  );
  assert.equal(irregRes.admission.titleValidationStatus, 'IRREGULAR_EM_REVISAO');
  const titlePend = irregRes.admission.pendingDocumentations!.find(
    (p) => p.category === 'TITULO_LEGITIMADOR'
  );
  assert.ok(titlePend && titlePend.blockingHomologation);

  await collectAdmissionBiometricsPropertyTransactional(db, penalActor, irregRes.admission.admissionId, {
    clothingItems: 'Vestuário civil',
    personalObjects: 'Nenhum',
    mobilePhones: 'Nenhum',
    cashAoa: 0,
    biometricsCaptured: true
  });
  await assignAdmissionTriageCellOrIsolationTransactional(db, penalActor, irregRes.admission.admissionId, {
    mode: 'ASSIGN_CELL',
    allocationType: 'PROVISORIA',
    provisionalLocationLabel: 'Ala Receção'
  });
  await recordAdmissionMedicalExam72hTransactional(db, healthActor, irregRes.admission.admissionId, {
    triageOutcome: 'APTO_COMUM',
    clinicalObservations: 'Exame de entrada concluído.'
  });

  await assert.rejects(
    () =>
      homologateAdmissionProcessTransactional(db, directorActor, irregRes.admission.admissionId, {
        action: 'HOMOLOGATE',
        initialRegime: 'FECHADO'
      }),
    (err: unknown) => err instanceof StateMachineError && err.statusCode === 422
  );

  // Regulariza título e consegue homologar
  await resolveAdmissionPendencyTransactional(
    db,
    penalActor,
    irregRes.admission.admissionId,
    titlePend!.pendencyId,
    {
      titleValidationStatus: 'VALIDO',
      mandateIssueDate: '2026-04-09',
      mandateNumber: 'MAND-2026/100',
      courtName: 'Tribunal da Comarca de Luanda'
    }
  );
  const homRes = await homologateAdmissionProcessTransactional(
    db,
    directorActor,
    irregRes.admission.admissionId,
    { action: 'HOMOLOGATE', initialRegime: 'FECHADO' }
  );
  assert.equal(homRes.admission.stage, 'HOMOLOGADO');
});

// =========================================================================
// 4. INTEGRIDADE FÍSICA & FERIMENTOS (SEM DEVOLUÇÃO AUTOMÁTICA 422)
// =========================================================================
test('4. Integridade física: COM_FERIMENTOS admite sem 422, dispara comunicação urgente e legado preserva LEGADO_SEM_TRI_ESTADO', async () => {
  const { db, store } = createMemoryFirestore({
    pnap_establishments: { 'est-lua-1': makeRichEstablishment() as unknown as Record<string, unknown> },
    pnap_province_stats: { luanda: makeStats() as unknown as Record<string, unknown> }
  });
  const penalActor = makeActor('PENAL_CONTROL');

  const injuredRes = await admitInmateTransactional(
    db,
    penalActor,
    baseValidAdmissionPayload({
      inmateId: 'inm-inj-1',
      recipientEntityOverride: 'Comissão Provincial de Direitos Humanos',
      profile: {
        ...baseValidAdmissionPayload().profile,
        matricula: '2026-LUA-INJ1',
        biNumber: '004411223LA055',
        idDocumentNumber: '004411223LA055'
      },
      integrityCheck: {
        ...baseValidAdmissionPayload().integrityCheck,
        integrityStatus: 'COM_FERIMENTOS',
        injuryNotes: 'Escoriação visível no braço direito',
        escortingOfficerName: 'Agente P. António',
        escortingOfficerOrgan: 'SIC Luanda'
      }
    })
  );

  assert.equal(injuredRes.admission.integrityCheck?.integrityStatus, 'COM_FERIMENTOS');
  assert.equal(injuredRes.admission.medicalTriage72h?.immediateRequired, true);
  assert.equal(injuredRes.admission.stage, 'ENTRADA_REGISTADA');
  const injuryComm = injuredRes.admission.urgentCommunications?.find((c) => c.trigger === 'COM_FERIMENTOS');
  assert.ok(injuryComm);
  assert.equal(injuryComm?.recipientEntity, 'Comissão Provincial de Direitos Humanos');

  const auditEntries = Object.values(store.pnap_audit_logs || {});
  assert.ok(
    auditEntries.some((log) => log.action === 'ADMISSION_INJURY_URGENT_PROTOCOL')
  );

  // NAO_AVALIADO admite e abre pendência INTEGRIDADE_AVALIACAO
  const notEvalRes = await admitInmateTransactional(
    db,
    penalActor,
    baseValidAdmissionPayload({
      inmateId: 'inm-neval-1',
      profile: {
        ...baseValidAdmissionPayload().profile,
        matricula: '2026-LUA-NEV1',
        biNumber: '004411223LA056',
        idDocumentNumber: '004411223LA056'
      },
      integrityCheck: {
        ...baseValidAdmissionPayload().integrityCheck,
        integrityStatus: 'NAO_AVALIADO'
      }
    })
  );
  assert.ok(
    notEvalRes.admission.pendingDocumentations?.some(
      (p) => p.category === 'INTEGRIDADE_AVALIACAO' && p.status === 'ABERTA'
    )
  );

  // Registo legado com hasVisibleInjuries: false sem integrityStatus NUNCA afirma SEM_FERIMENTOS_VISIVEIS
  const legacyRes = resolvePhysicalIntegrityStatus({ hasVisibleInjuries: false });
  assert.equal(legacyRes, 'LEGADO_SEM_TRI_ESTADO');
});

// =========================================================================
// 5. MENORES (<16 ENCAMINHAMENTO, 16-17 SEPARADO, 18-20 PERMITIDO EM ADULTO)
// =========================================================================
test('5. Idade (Lei 38/20 art. 17.º): <16 encaminhamento sem cela, 16-17 bloqueado de ADULTO, 18-20 permitido em ADULTO, DESCONHECIDA abre pendência', async () => {
  const { db, store } = createMemoryFirestore({
    pnap_establishments: { 'est-lua-1': makeRichEstablishment() as unknown as Record<string, unknown> },
    pnap_province_stats: { luanda: makeStats() as unknown as Record<string, unknown> }
  });
  const penalActor = makeActor('PENAL_CONTROL');
  const est = makeRichEstablishment();

  // <16 anos bloqueado de internamento prisional
  await assert.rejects(
    () =>
      admitInmateTransactional(
        db,
        penalActor,
        baseValidAdmissionPayload({
          inmateId: 'inm-m15',
          profile: {
            ...baseValidAdmissionPayload().profile,
            matricula: '2026-LUA-M15',
            biNumber: '004411223LA015',
            idDocumentNumber: '004411223LA015',
            dateOfBirth: '2012-01-10'
          }
        })
      ),
    (err: unknown) =>
      err instanceof StateMachineError && err.code === 'MINOR_UNDER_16_JURISDICTIONAL_REFERRAL'
  );

  // Registo de Encaminhamento Jurisdicional <16 anos sem alocar cela prisional
  const refRes = await registerJuvenileJurisdictionalReferralTransactional(db, penalActor, {
    provinceId: 'luanda',
    establishmentId: 'est-lua-1',
    fullName: 'Jovem Quinze Anos',
    declaredAgeYears: 15,
    ageVerificationStatus: 'CONFIRMADA',
    admissionModality: 'CAPTURA_FLAGRANTE_DELITO',
    legalBasisSummary: 'Apresentado em esquadra com 15 anos apurados',
    originEntity: 'Esquadra Sambizanga'
  });
  assert.equal(refRes.admission.stage, 'DEVOLVIDO_PROCEDENCIA');
  assert.equal(Object.keys(store.pnap_inmates || {}).length, 0);
  assert.ok(refRes.referral.urgentCommunications.some((c) => c.trigger === 'MENOR_16'));

  // 16-17 anos (menor18: true) bloqueado em pavilhão ADULTO
  const minor17AdultCompat = previewCellAllocationCompatibility(est, {
    gender: 'M',
    ageYears: 17,
    allocationType: 'DEFINITIVA',
    pavilionId: 'pav-adulto',
    blockId: 'blk-a-1',
    cellId: 'cell-a-01'
  });
  assert.equal(minor17AdultCompat.valid, false);

  // 18-20 anos PERMITIDO em pavilhão ADULTO (sem bloqueio ilegal de 18-20)
  const youngAdult19Compat = previewCellAllocationCompatibility(est, {
    gender: 'M',
    ageYears: 19,
    allocationType: 'DEFINITIVA',
    pavilionId: 'pav-adulto',
    blockId: 'blk-a-1',
    cellId: 'cell-a-01'
  });
  assert.equal(youngAdult19Compat.valid, true);

  // Idade DESCONHECIDA abre pendência IDADE_APURAMENTO
  const unknownAgeRes = await admitInmateTransactional(
    db,
    penalActor,
    baseValidAdmissionPayload({
      inmateId: 'inm-age-unk',
      profile: {
        ...baseValidAdmissionPayload().profile,
        matricula: '2026-LUA-UNKAGE',
        biNumber: '004411223LA071',
        idDocumentNumber: '004411223LA071',
        dateOfBirth: '',
        ageYearsAtEntry: undefined,
        ageVerificationStatus: 'DESCONHECIDA'
      }
    })
  );
  assert.ok(
    unknownAgeRes.admission.pendingDocumentations?.some(
      (p) => p.category === 'IDADE_APURAMENTO' && p.status === 'ABERTA'
    )
  );
});

// =========================================================================
// 6. CLASSIFICAÇÃO CPA PENDENTE DE DOCUMENTAÇÃO (DEC. EXEC. 272/16 ART. 7.º)
// =========================================================================
test('6. CPA Dec. Exec. 272/16: PENDENTE_DE_DOCUMENTACAO admite sem inventar artigo e permite regularização posterior', async () => {
  const { db } = createMemoryFirestore({
    pnap_establishments: { 'est-lua-1': makeRichEstablishment() as unknown as Record<string, unknown> },
    pnap_province_stats: { luanda: makeStats() as unknown as Record<string, unknown> }
  });
  const penalActor = makeActor('PENAL_CONTROL');

  const res = await admitInmateTransactional(
    db,
    penalActor,
    baseValidAdmissionPayload({
      inmateId: 'inm-cpa-pend',
      profile: {
        ...baseValidAdmissionPayload().profile,
        matricula: '2026-LUA-CPA1',
        biNumber: '004411223LA081',
        idDocumentNumber: '004411223LA081'
      },
      legal: {
        ...baseValidAdmissionPayload().legal,
        crimeCategory: '',
        penalCodeArticle: '',
        penalClassificationStatus: 'PENDENTE_DE_DOCUMENTACAO'
      },
      admission: {
        ...baseValidAdmissionPayload().admission,
        penalClassificationStatus: 'PENDENTE_DE_DOCUMENTACAO'
      }
    })
  );

  assert.equal(res.inmate.legal.penalClassificationStatus, 'PENDENTE_DE_DOCUMENTACAO');
  assert.equal(res.inmate.legal.penalCodeArticle, '');
  const cpaPend = res.admission.pendingDocumentations?.find(
    (p) => p.category === 'DOCUMENTACAO_PENAL' && p.status === 'ABERTA'
  );
  assert.ok(cpaPend);

  const resolved = await resolveAdmissionPendencyTransactional(
    db,
    penalActor,
    res.admission.admissionId,
    cpaPend!.pendencyId,
    {
      crimeCategory: 'Roubo Qualificado',
      penalCodeArticle: 'Art. 401.º CPA'
    }
  );
  assert.equal(resolved.inmate.legal.penalClassificationStatus, 'CLASSIFICADA_CPA');
  assert.equal(resolved.inmate.legal.crimeCategory, 'Roubo Qualificado');
  assert.equal(resolved.inmate.legal.penalCodeArticle, 'Art. 401.º CPA');
});

// =========================================================================
// 7. PENDÊNCIAS ADMINISTRATIVAS & AVERBAMENTO CONDICIONAL DE PORTARIA
// =========================================================================
test('7. Pendências administrativas explícitas e averbamento condicional sem default true', async () => {
  const { db } = createMemoryFirestore({
    pnap_establishments: { 'est-lua-1': makeRichEstablishment() as unknown as Record<string, unknown> },
    pnap_province_stats: { luanda: makeStats() as unknown as Record<string, unknown> }
  });
  const penalActor = makeActor('PENAL_CONTROL');

  const res = await admitInmateTransactional(
    db,
    penalActor,
    baseValidAdmissionPayload({
      inmateId: 'inm-admin-pend',
      profile: {
        ...baseValidAdmissionPayload().profile,
        matricula: '2026-LUA-ADM1',
        biNumber: '004411223LA088',
        idDocumentNumber: '004411223LA088',
        fatherName: '',
        motherName: '',
        filiationStatus: 'NAO_DECLARADO',
        residenceStatus: 'SEM_MORADA_FIXA',
        contactStatus: 'SEM_CONTACTO'
      },
      integrityCheck: {
        ...baseValidAdmissionPayload().integrityCheck,
        warrantEndorsementStatus: 'PENDENTE'
      }
    })
  );

  // Sem strings fantasmas "Não declarado" ou "Pendente" em campos de nome/telefone
  assert.equal(res.inmate.profile.filiationStatus, 'NAO_DECLARADO');
  assert.equal(res.inmate.profile.residenceStatus, 'SEM_MORADA_FIXA');
  assert.equal(res.inmate.profile.contactStatus, 'SEM_CONTACTO');
  assert.equal(res.inmate.profile.fatherName, '');
  assert.equal(res.inmate.profile.emergencyContact?.phone, '');
  assert.equal(res.admission.integrityCheck?.warrantEndorsementStatus, 'PENDENTE');

  const cats = new Set((res.admission.pendingDocumentations || []).map((p) => p.category));
  assert.ok(cats.has('ADMINISTRATIVO_FILIACAO'));
  assert.ok(cats.has('ADMINISTRATIVO_MORADA'));
  assert.ok(cats.has('ADMINISTRATIVO_CONTACTO'));
  assert.ok(cats.has('AVERBAMENTO_MANDADO'));
});

// =========================================================================
// 8. ALOCAÇÃO ORTOGONAL EM 3 DIMENSÕES (RECEÇÃO PROVISÓRIA -> AFETACAO_DEFINITIVA)
// =========================================================================
test('8. Alocação 3D: Receção persiste PROVISORIA_TRIAGEM (pendingDefinitiveCell=true) e só muda para DEFINITIVA via AFETACAO_DEFINITIVA', () => {
  const est = makeRichEstablishment();

  // Preview para cela de Receção mesmo quando payload pede DEFINITIVA força PROVISORIA_TRIAGEM
  const previewRec = previewCellAllocationCompatibility(est, {
    gender: 'M',
    ageYears: 30,
    pavilionId: 'pav-rec',
    blockId: 'blk-rec-1',
    cellId: 'cell-rec-01',
    allocationType: 'DEFINITIVA',
    isInitialTriage: true
  });
  assert.equal(previewRec.valid, true);
  assert.equal(previewRec.physicalPlacementStatus, 'PROVISORIA_TRIAGEM');
});

test('8b. Transição transacional de PROVISORIA_TRIAGEM para DEFINITIVA apenas via AFETACAO_DEFINITIVA', async () => {
  const { db } = createMemoryFirestore({
    pnap_establishments: { 'est-lua-1': makeRichEstablishment() as unknown as Record<string, unknown> },
    pnap_province_stats: { luanda: makeStats() as unknown as Record<string, unknown> }
  });
  const penalActor = makeActor('PENAL_CONTROL');
  const rehabActor = makeActor('REHABILITATION');
  const directorActor = makeActor('ESTABLISHMENT_DIRECTOR');

  const admRes = await admitInmateTransactional(
    db,
    penalActor,
    baseValidAdmissionPayload({
      inmateId: 'inm-3d-1',
      profile: {
        ...baseValidAdmissionPayload().profile,
        matricula: '2026-LUA-3D1',
        biNumber: '004411223LA066',
        idDocumentNumber: '004411223LA066'
      }
    })
  );

  // Receção inicial força PROVISORIA_TRIAGEM + pendingDefinitiveCell: true
  assert.equal(admRes.inmate.admission.physicalPlacementStatus, 'PROVISORIA_TRIAGEM');
  assert.equal(admRes.inmate.admission.allocationType, 'PROVISORIA');
  assert.equal(admRes.inmate.admission.pendingDefinitiveCell, true);
  assert.equal(admRes.admission.physicalPlacementStatus, 'PROVISORIA_TRIAGEM');

  // Conclui Acta de 30d e Plano Individual para permitir AFETACAO_DEFINITIVA
  await signObservationConclusionActTransactional(db, directorActor, admRes.admission.admissionId, {
    summaryNotes: 'Período de observação concluído.',
    signedBySpecialists: true,
    signedByInmate: true,
    sentToProvincialDirectorate: true
  });
  const planRes = await createAdmissionIndividualPlanTransactional(db, rehabActor, admRes.admission.admissionId, {
    recommendedRegime: 'FECHADO',
    workshopOrWork: 'Marcenaria',
    schoolingGradeOrCourse: 'Ensino Secundário',
    trainingActivities: 'Carpintaria',
    leisureOccupation: 'Futebol',
    inmateSignedOrFingerprint: true
  });

  const movRes = await executeInternalMovementTransactional(db, directorActor, 'inm-3d-1', {
    movInternaTipo: 'AFETACAO_DEFINITIVA',
    targetPavilionId: 'pav-adulto',
    targetBlockId: 'blk-a-1',
    targetCellId: 'cell-a-01',
    documentNumber: 'DESP-AFET-2026/01',
    authorityOrEscort: 'Director Carlos Mendes',
    expectedVersion: planRes.inmate.version
  });

  assert.equal(movRes.inmate.admission.allocationType, 'DEFINITIVA');
  assert.equal(movRes.inmate.admission.pendingDefinitiveCell, false);
  assert.equal(movRes.inmate.cellId, 'cell-a-01');
});

// =========================================================================
// SECÇÃO A — TESTES UNITÁRIOS (P1 / P2)
// =========================================================================
test('Unitário P1/P2: Enum IdDocumentType, DLP + limites de payload e normalização canónica idêntica', () => {
  // 1. Enum canónico IdDocumentType
  assert.equal(isValidIdDocumentType('BI'), true);
  assert.equal(isValidIdDocumentType('PASSAPORTE'), true);
  assert.equal(isValidIdDocumentType('CEDULA_PESSOAL'), true);
  assert.equal(isValidIdDocumentType('CARTAO_RESIDENTE'), true);
  assert.equal(isValidIdDocumentType('OUTRO'), true);
  assert.equal(isValidIdDocumentType('SEM_DOCUMENTO'), true);
  assert.equal(isValidIdDocumentType('OUTRO_DOCUMENTO'), false);
  assert.equal(isValidIdDocumentType(''), false);

  // 2. Normalização canónica idêntica (hífens, barras, espaços e minúsculas)
  assert.equal(normalizeCanonicalIdentityCode(' 004-411/223 la 041 '), '004411223LA041');
  assert.equal(
    buildIdentityLockKey('004-411/223 la 041', '2026/lua-001'),
    buildIdentityLockKey('004411223LA041', '2026 LUA 001')
  );
  assert.equal(
    buildAlternativeDocLockKey('OUTRO', 'doc 99/88-ab'),
    'doc-OUTRO-DOC9988AB'
  );

  // 3. DLP + limites de tamanho mantendo códigos operacionais legítimos
  const validOperational = validateOperationalTextFields([
    { label: 'notes', value: 'DIETA_HIPOSSODICA_CONTROLADA e ALERGIA_ALIMENTAR_SINTOMATICA', maxLength: OPERATIONAL_TEXT_LIMITS.NOTES_MAX }
  ]);
  assert.equal(validOperational.ok, true);

  const dlpBlocked = validateOperationalTextFields([
    { label: 'notes', value: 'Diagnostico confirmado de tuberculose e toma de antirretroviral', maxLength: OPERATIONAL_TEXT_LIMITS.NOTES_MAX }
  ]);
  assert.equal(dlpBlocked.ok, false);
  if (!dlpBlocked.ok) {
    assert.equal(dlpBlocked.code, 'CLINICAL_SECRECY_VIOLATION');
  }

  const oversize = validateOperationalTextFields([
    { label: 'notes', value: 'A'.repeat(OPERATIONAL_TEXT_LIMITS.NOTES_MAX + 1), maxLength: OPERATIONAL_TEXT_LIMITS.NOTES_MAX }
  ]);
  assert.equal(oversize.ok, false);
  if (!oversize.ok) {
    assert.equal(oversize.code, 'PAYLOAD_FIELD_TOO_LARGE');
  }
});

// =========================================================================
// SECÇÃO B — TESTES HTTP (createApp + fetch)
// =========================================================================
async function startHttpTestApp(seed: Record<string, DocMap>) {
  const { db, store, subcollections } = createMemoryFirestore(seed);
  const usersByUid: Record<string, PnapUser> = {
    'usr-penal': makeActor('PENAL_CONTROL', 'luanda', 'est-lua-1', 'penal').user,
    'usr-penal-2': makeActor('PENAL_CONTROL', 'luanda', 'est-lua-1', 'penal-2').user,
    'usr-gate': makeActor('GATE_SECURITY', 'luanda', 'est-lua-1', 'gate').user,
    'usr-health': makeActor('HEALTH_SPECIALIST', 'luanda', 'est-lua-1', 'health').user,
    'usr-director': makeActor('ESTABLISHMENT_DIRECTOR', 'luanda', 'est-lua-1', 'director').user,
    'usr-other-prov': makeActor('PENAL_CONTROL', 'benguela', 'est-bgu-1', 'other-prov').user,
    'usr-other-est': makeActor('PENAL_CONTROL', 'luanda', 'est-lua-2', 'other-est').user
  };
  const blockedLogs: Array<Record<string, unknown>> = [];

  const app = createApp({
    getDb: () => db,
    getVerifier: () => ({
      verifyIdToken: async (token: string) => {
        const uid = token.trim();
        const now = Math.floor(Date.now() / 1000);
        return {
          aud: 'pnap-test',
          auth_time: now - 10,
          exp: now + 3600,
          firebase: { identities: {}, sign_in_provider: 'password' },
          iat: now - 10,
          iss: 'https://securetoken.google.com/pnap-test',
          sub: uid,
          uid,
          email: `${uid}@pnap.ao`,
          email_verified: true
        } as DecodedIdToken;
      }
    }),
    getUserDirectory: () => ({
      getPnapUserByUid: async (uid) => usersByUid[uid] || null
    }),
    writeAuditLog: async (evt) => {
      blockedLogs.push(evt as unknown as Record<string, unknown>);
    },
    checkFirestore: async () => ({ connected: true, collectionsCount: 5 }),
    getAllowedOrigins: () => ['http://localhost:3000'],
    getMasterAdminEmails: () => []
  });

  const { server, port } = await new Promise<{ server: Server; port: number }>((resolve, reject) => {
    const s = app.listen(0, '127.0.0.1');
    s.once('listening', () => resolve({ server: s, port: (s.address() as AddressInfo).port }));
    s.once('error', reject);
  });

  const post = async (uid: string, path: string, body: unknown, headers: Record<string, string> = {}) => {
    const res = await fetch(`http://127.0.0.1:${port}${path}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${uid}`,
        'Content-Type': 'application/json',
        ...headers
      },
      body: JSON.stringify(body)
    });
    const json = (await res.json()) as Record<string, unknown>;
    return { status: res.status, body: json };
  };

  return {
    db,
    store,
    subcollections,
    blockedLogs,
    usersByUid,
    post,
    close: () => new Promise<void>((resolve) => server.close(() => resolve()))
  };
}

test('HTTP P1/P2: RBAC GATE_SECURITY & jurisdição, validação enum, DLP HTTP, triagem provisória forçada, bloqueios de pendências e idempotência por operationId', async () => {
  const ctx = await startHttpTestApp({
    pnap_establishments: { 'est-lua-1': makeRichEstablishment() as unknown as Record<string, unknown> },
    pnap_province_stats: { luanda: makeStats() as unknown as Record<string, unknown> }
  });

  try {
    // 1. GATE_SECURITY bloqueado (403) em /api/pnap/inmates/admission e /api/pnap/admissions/juvenile-referral
    const gateAdmRes = await ctx.post(
      'usr-gate',
      '/api/pnap/inmates/admission',
      baseValidAdmissionPayload({ inmateId: 'inm-http-gate' })
    );
    assert.equal(gateAdmRes.status, 403);
    assert.equal(gateAdmRes.body.error, 'FORBIDDEN');

    const gateJurRes = await ctx.post('usr-gate', '/api/pnap/admissions/juvenile-referral', {
      provinceId: 'luanda',
      establishmentId: 'est-lua-1',
      fullName: 'Menor HTTP Gate',
      declaredAgeYears: 14,
      legalBasisSummary: 'Apresentação < 16'
    });
    assert.equal(gateJurRes.status, 403);
    assert.equal(gateJurRes.body.error, 'FORBIDDEN');

    // Cross-province e cross-establishment bloqueados (403)
    const crossProvRes = await ctx.post(
      'usr-other-prov',
      '/api/pnap/inmates/admission',
      baseValidAdmissionPayload({ inmateId: 'inm-http-xprov' })
    );
    assert.equal(crossProvRes.status, 403);

    const crossEstRes = await ctx.post(
      'usr-other-est',
      '/api/pnap/inmates/admission',
      baseValidAdmissionPayload({ inmateId: 'inm-http-xest' })
    );
    assert.equal(crossEstRes.status, 403);

    // 2. Rejeição de OUTRO_DOCUMENTO (400 INVALID_IDENTITY_DOCUMENT) via HTTP
    const invalidEnumRes = await ctx.post(
      'usr-penal',
      '/api/pnap/inmates/admission',
      baseValidAdmissionPayload({
        inmateId: 'inm-http-badenum',
        profile: {
          ...baseValidAdmissionPayload().profile,
          matricula: '2026-HTTP-BAD1',
          idDocumentType: 'OUTRO_DOCUMENTO' as unknown as InmateProfile['idDocumentType'],
          idDocumentNumber: 'OD-123'
        }
      })
    );
    assert.equal(invalidEnumRes.status, 400);
    assert.equal(invalidEnumRes.body.error, 'INVALID_IDENTITY_DOCUMENT');

    // 3. Bloqueio DLP via HTTP em notes/integrityNotes
    const dlpHttpRes = await ctx.post(
      'usr-penal',
      '/api/pnap/inmates/admission',
      {
        ...baseValidAdmissionPayload({
          inmateId: 'inm-http-dlp',
          profile: {
            ...baseValidAdmissionPayload().profile,
            matricula: '2026-HTTP-DLP1',
            biNumber: '004411223LA701',
            idDocumentNumber: '004411223LA701'
          }
        }),
        notes: 'Paciente seropositivo HIV em tratamento antirretroviral'
      }
    );
    assert.equal(dlpHttpRes.status, 400);
    assert.equal(dlpHttpRes.body.error, 'CLINICAL_SECRECY_VIOLATION');

    // 4. Cliente envia isInitialTriage=false + DEFINITIVA em pavilhão COMUM_DEFINITIVO -> servidor força PROVISORIA_TRIAGEM
    // + inclui alertas operacionais legítimos sem ack e pendências administrativas/identificação para testar /resolve
    const forceProvPayload = {
      ...baseValidAdmissionPayload({
        inmateId: 'inm-http-ok1',
        profile: {
          ...baseValidAdmissionPayload().profile,
          matricula: '2026-HTTP-OK1',
          idDocumentType: 'SEM_DOCUMENTO',
          idDocumentNumber: '',
          biNumber: '',
          noDocumentReason: 'Indocumentado',
          provisionalVerificationMethod: 'Auto na portaria',
          fatherName: '',
          motherName: '',
          filiationStatus: 'NAO_DECLARADO',
          residenceStatus: 'SEM_MORADA_FIXA',
          contactStatus: 'SEM_CONTACTO'
        },
        admission: {
          ...baseValidAdmissionPayload().admission,
          pavilionId: 'pav-adulto',
          blockId: 'blk-a-1',
          cellId: 'cell-a-01',
          allocationType: 'DEFINITIVA'
        }
      }),
      isInitialTriage: false,
      operationId: 'op-http-adm-1',
      notes: 'DIETA_HIPOSSODICA_CONTROLADA e ALERGIA_ALIMENTAR_SINTOMATICA',
      healthAlerts: {
        hasActiveAlerts: true,
        infectiousRisk: false,
        suicideRisk: false,
        mobilityRestricted: false,
        allergyFlags: ['ALERGIA_ALIMENTAR_SINTOMATICA'],
        dietFlags: ['DIETA_HIPOSSODICA_CONTROLADA'],
        confidentialityAcknowledged: false
      }
    };
    const admOk1 = await ctx.post('usr-penal', '/api/pnap/inmates/admission', forceProvPayload);
    assert.equal(admOk1.status, 201);
    const createdInmate = admOk1.body.inmate as Inmate;
    const createdAdm = admOk1.body.admission as AdmissionRecord;
    assert.equal(createdInmate.admission.allocationType, 'PROVISORIA');
    assert.equal(createdInmate.admission.pendingDefinitiveCell, true);
    assert.equal(createdInmate.admission.physicalPlacementStatus, 'PROVISORIA_TRIAGEM');
    assert.equal(createdAdm.physicalPlacementStatus, 'PROVISORIA_TRIAGEM');

    const countInmatesBeforeReplay = Object.keys(ctx.store.pnap_inmates || {}).length;
    const countAdmsBeforeReplay = Object.keys(ctx.store.pnap_admissions || {}).length;
    const countAuditBeforeReplay = Object.keys(ctx.store.pnap_audit_logs || {}).length;

    // 5. Replay idempotente HTTP em /api/pnap/inmates/admission
    const admReplay = await ctx.post('usr-penal', '/api/pnap/inmates/admission', forceProvPayload);
    assert.equal(admReplay.status, 200);
    assert.equal(admReplay.body.idempotentReplay, true);
    assert.equal((admReplay.body.admission as AdmissionRecord).admissionId, createdAdm.admissionId);
    assert.equal(Object.keys(ctx.store.pnap_inmates || {}).length, countInmatesBeforeReplay);
    assert.equal(Object.keys(ctx.store.pnap_admissions || {}).length, countAdmsBeforeReplay);
    assert.equal(Object.keys(ctx.store.pnap_audit_logs || {}).length, countAuditBeforeReplay);

    // 6. Idempotência HTTP em /api/pnap/admissions/juvenile-referral
    const jurPayload = {
      operationId: 'op-http-jur-1',
      provinceId: 'luanda',
      establishmentId: 'est-lua-1',
      fullName: 'Menor HTTP 15',
      declaredAgeYears: 15,
      ageVerificationStatus: 'CONFIRMADA',
      legalBasisSummary: 'Apresentação 15 anos sem processo'
    };
    const jur1 = await ctx.post('usr-penal', '/api/pnap/admissions/juvenile-referral', jurPayload);
    assert.equal(jur1.status, 201);
    const jurReplay = await ctx.post('usr-penal', '/api/pnap/admissions/juvenile-referral', jurPayload);
    assert.equal(jurReplay.status, 200);
    assert.equal(jurReplay.body.idempotentReplay, true);
    assert.equal(
      (jurReplay.body.admission as AdmissionRecord).admissionId,
      (jur1.body.admission as AdmissionRecord).admissionId
    );

    // 7. Validações HTTP em /api/pnap/admissions/:admissionId/pendencies/:pendencyId/resolve
    const idPend = createdAdm.pendingDocumentations!.find((p) => p.category === 'IDENTIFICACAO')!;
    const sigPend = createdAdm.pendingDocumentations!.find((p) => p.category === 'SIGILO_CLINICO')!;
    const filPend = createdAdm.pendingDocumentations!.find((p) => p.category === 'ADMINISTRATIVO_FILIACAO')!;

    // 7a. SIGILO_CLINICO sem confidentialityAcknowledged=true -> 400 CONFIDENTIALITY_ACK_REQUIRED
    const sigFail = await ctx.post(
      'usr-health',
      `/api/pnap/admissions/${createdAdm.admissionId}/pendencies/${sigPend.pendencyId}/resolve`,
      { operationId: 'op-sig-bad', confidentialityAcknowledged: false }
    );
    assert.equal(sigFail.status, 400);
    assert.equal(sigFail.body.error, 'CONFIDENTIALITY_ACK_REQUIRED');

    // 7b. ADMINISTRATIVO_FILIACAO com {} -> 400 MISSING_FILIATION_DATA
    const filEmpty = await ctx.post(
      'usr-penal',
      `/api/pnap/admissions/${createdAdm.admissionId}/pendencies/${filPend.pendencyId}/resolve`,
      {}
    );
    assert.equal(filEmpty.status, 400);
    assert.equal(filEmpty.body.error, 'MISSING_FILIATION_DATA');

    // 7c. DLP em resolutionNote -> 400 CLINICAL_SECRECY_VIOLATION
    const dlpNoteRes = await ctx.post(
      'usr-penal',
      `/api/pnap/admissions/${createdAdm.admissionId}/pendencies/${idPend.pendencyId}/resolve`,
      {
        idDocumentType: 'OUTRO',
        idDocumentNumber: 'DOC-HTTP-11',
        resolutionNote: 'Tem hepatite B crónica em tratamento'
      }
    );
    assert.equal(dlpNoteRes.status, 400);
    assert.equal(dlpNoteRes.body.error, 'CLINICAL_SECRECY_VIOLATION');

    // 7d. Regularização válida com operationId + expectedVersion -> replay HTTP -> re-resolução 409
    const idResolvePayload = {
      operationId: 'op-http-res-id-1',
      expectedVersion: createdInmate.version,
      idDocumentType: 'OUTRO',
      idDocumentNumber: 'DOC-HTTP-11',
      resolutionNote: 'Documento alternativo conferido'
    };
    const resId1 = await ctx.post(
      'usr-penal',
      `/api/pnap/admissions/${createdAdm.admissionId}/pendencies/${idPend.pendencyId}/resolve`,
      idResolvePayload
    );
    assert.equal(resId1.status, 200);
    const updatedAdmAfterId = resId1.body.admission as AdmissionRecord;
    const updatedInmateAfterId = resId1.body.inmate as Inmate;
    assert.equal(updatedAdmAfterId.idDocumentType, 'OUTRO');
    assert.equal(updatedAdmAfterId.idDocumentNumber, 'DOC-HTTP-11');

    // Replay com mesmo operationId (mesmo enviando expectedVersion anterior) devolve 200 idempotentReplay sem incrementar versão
    const resIdReplay = await ctx.post(
      'usr-penal',
      `/api/pnap/admissions/${createdAdm.admissionId}/pendencies/${idPend.pendencyId}/resolve`,
      idResolvePayload
    );
    assert.equal(resIdReplay.status, 200);
    assert.equal(resIdReplay.body.idempotentReplay, true);
    assert.equal((resIdReplay.body.inmate as Inmate).version, updatedInmateAfterId.version);

    // Re-resolução da pendência já RESOLVIDA com novo operationId devolve 409 PENDENCY_ALREADY_RESOLVED
    const resIdAgain = await ctx.post(
      'usr-penal',
      `/api/pnap/admissions/${createdAdm.admissionId}/pendencies/${idPend.pendencyId}/resolve`,
      {
        operationId: 'op-http-res-id-2',
        idDocumentType: 'BI',
        biNumber: '004411223LA799'
      }
    );
    assert.equal(resIdAgain.status, 409);
    assert.equal(resIdAgain.body.error, 'PENDENCY_ALREADY_RESOLVED');
  } finally {
    await ctx.close();
  }
});

// =========================================================================
// SECÇÃO C — TESTES TRANSACIONAIS COMPLEMENTARES P1/P2 (MOCK IN-MEMORY)
// =========================================================================
test('Transacional C1 (P1.1 & P2.3): rejeita OUTRO_DOCUMENTO antes de ler pnap_identity_locks, promove mat -> doc-OUTRO -> bi sem duplicar FUR e sincroniza AdmissionRecord', async () => {
  const { db, store } = createMemoryFirestore({
    pnap_establishments: { 'est-lua-1': makeRichEstablishment() as unknown as Record<string, unknown> },
    pnap_province_stats: { luanda: makeStats() as unknown as Record<string, unknown> }
  });
  const penalActor = makeActor('PENAL_CONTROL');

  // Espião para provar zero acesso a pnap_identity_locks em enum inválido
  let lockReadsDuringInvalidCall = 0;
  const spiedDb = {
    collection(colName: string) {
      const col = (db as unknown as { collection: (c: string) => Record<string, unknown> }).collection(colName);
      if (colName !== 'pnap_identity_locks') return col;
      return {
        ...col,
        doc(id?: string) {
          const d = (col.doc as (x?: string) => Record<string, unknown>)(id);
          return {
            ...d,
            async get() {
              lockReadsDuringInvalidCall += 1;
              return (d.get as () => Promise<unknown>)();
            }
          };
        }
      };
    },
    runTransaction: (db as unknown as { runTransaction: <T>(fn: (tx: unknown) => Promise<T>) => Promise<T> }).runTransaction
  } as unknown as Firestore;

  await assert.rejects(
    () =>
      admitInmateTransactional(
        spiedDb,
        penalActor,
        baseValidAdmissionPayload({
          inmateId: 'inm-enum-bad',
          profile: {
            ...baseValidAdmissionPayload().profile,
            matricula: '2026-TX-ENUM0',
            idDocumentType: 'OUTRO_DOCUMENTO' as unknown as InmateProfile['idDocumentType'],
            idDocumentNumber: 'OD-900'
          }
        })
      ),
    (err: unknown) => err instanceof StateMachineError && err.statusCode === 400 && err.code === 'INVALID_IDENTITY_DOCUMENT'
  );
  assert.equal(lockReadsDuringInvalidCall, 0);

  // Admissão SEM_DOCUMENTO -> regularização IDENTIFICACAO via OUTRO -> posterior promoção para BI
  const noDoc = await admitInmateTransactional(
    db,
    penalActor,
    baseValidAdmissionPayload({
      inmateId: 'inm-prom-seq',
      profile: {
        ...baseValidAdmissionPayload().profile,
        matricula: '2026-TX-PROM1',
        idDocumentType: 'SEM_DOCUMENTO',
        idDocumentNumber: '',
        biNumber: '',
        noDocumentReason: 'Indocumentado na detenção',
        provisionalVerificationMethod: 'Auto de verificação na portaria'
      }
    })
  );
  const initialMatLock = noDoc.inmate.identityLockKey!;
  assert.ok(initialMatLock.startsWith('mat-'));
  const idPend = noDoc.admission.pendingDocumentations!.find((p) => p.category === 'IDENTIFICACAO')!;

  // Rejeita enum OUTRO_DOCUMENTO também na resolução sem tocar locks
  lockReadsDuringInvalidCall = 0;
  await assert.rejects(
    () =>
      resolveAdmissionPendencyTransactional(
        spiedDb,
        penalActor,
        noDoc.admission.admissionId,
        idPend.pendencyId,
        {
          idDocumentType: 'OUTRO_DOCUMENTO' as unknown as InmateProfile['idDocumentType'],
          idDocumentNumber: 'OD-100'
        }
      ),
    (err: unknown) => err instanceof StateMachineError && err.statusCode === 400 && err.code === 'INVALID_IDENTITY_DOCUMENT'
  );
  assert.equal(lockReadsDuringInvalidCall, 0);

  // Regulariza IDENTIFICACAO com OUTRO (aceite e cria doc-OUTRO-...)
  const resOutro = await resolveAdmissionPendencyTransactional(
    db,
    penalActor,
    noDoc.admission.admissionId,
    idPend.pendencyId,
    {
      idDocumentType: 'OUTRO',
      idDocumentNumber: 'guia-consular/99-ab'
    }
  );
  assert.equal(resOutro.inmate.alternativeDocLockKey, 'doc-OUTRO-GUIACONSULAR99AB');
  assert.equal(resOutro.admission.idDocumentType, 'OUTRO');
  assert.equal(resOutro.admission.idDocumentNumber, 'guia-consular/99-ab');
  assert.ok(store.pnap_identity_locks['doc-OUTRO-GUIACONSULAR99AB']);
  assert.equal(Object.keys(store.pnap_inmates).length, 1);

  // Abre nova pendência IDENTIFICACAO sintética para testar promoção doc-OUTRO -> bi-...
  const admDoc = store.pnap_admissions[noDoc.admission.admissionId] as unknown as AdmissionRecord;
  admDoc.pendingDocumentations!.push({
    pendencyId: 'pend-id-bi-promote',
    category: 'IDENTIFICACAO',
    status: 'ABERTA',
    title: 'Atualização para BI Nacional',
    description: 'Substituição de documento alternativo por BI',
    blockingHomologation: false,
    openedAt: new Date().toISOString(),
    openedByUid: penalActor.user.uid,
    openedByName: penalActor.user.profile.fullName,
    openedByRole: penalActor.user.assignments.role
  });

  const resBi = await resolveAdmissionPendencyTransactional(
    db,
    penalActor,
    noDoc.admission.admissionId,
    'pend-id-bi-promote',
    {
      idDocumentType: 'BI',
      biNumber: '009911223 LA 044'
    }
  );
  assert.equal(resBi.inmate.identityLockKey, 'bi-009911223LA044');
  assert.equal(resBi.inmate.alternativeDocLockKey, undefined);
  assert.equal(resBi.admission.idDocumentType, 'BI');
  assert.equal(resBi.admission.biNumber, '009911223 LA 044');
  assert.equal(store.pnap_identity_locks['doc-OUTRO-GUIACONSULAR99AB'], undefined);
  assert.equal(store.pnap_identity_locks[initialMatLock], undefined);
  assert.ok(store.pnap_identity_locks['bi-009911223LA044']);
  assert.equal(Object.keys(store.pnap_inmates).length, 1);
});

test('Transacional C2 (P1.2 & P1.3): bloqueia re-resolução 409, SIGILO_CLINICO sem ack, {} administrativo e DLP em chamada direta', async () => {
  const { db } = createMemoryFirestore({
    pnap_establishments: { 'est-lua-1': makeRichEstablishment() as unknown as Record<string, unknown> },
    pnap_province_stats: { luanda: makeStats() as unknown as Record<string, unknown> }
  });
  const penalActor = makeActor('PENAL_CONTROL');
  const healthActor = makeActor('HEALTH_SPECIALIST');

  // DLP bloqueia legalBasisSummary em encaminhamento juvenil direto
  await assert.rejects(
    () =>
      registerJuvenileJurisdictionalReferralTransactional(db, penalActor, {
        provinceId: 'luanda',
        establishmentId: 'est-lua-1',
        fullName: 'Jovem DLP',
        declaredAgeYears: 14,
        legalBasisSummary: 'Menor com diabetes tipo 1 e esquizofrenia'
      }),
    (err: unknown) => err instanceof StateMachineError && err.statusCode === 400 && err.code === 'CLINICAL_SECRECY_VIOLATION'
  );

  // DLP bloqueia integrityNotes na admissão direta
  await assert.rejects(
    () =>
      admitInmateTransactional(
        db,
        penalActor,
        baseValidAdmissionPayload({
          inmateId: 'inm-dlp-tx',
          profile: {
            ...baseValidAdmissionPayload().profile,
            matricula: '2026-TX-DLP1',
            biNumber: '004411223LA601',
            idDocumentNumber: '004411223LA601'
          },
          integrityCheck: {
            ...baseValidAdmissionPayload().integrityCheck,
            integrityNotes: 'Portador de tuberculose ativa'
          }
        })
      ),
    (err: unknown) => err instanceof StateMachineError && err.statusCode === 400 && err.code === 'CLINICAL_SECRECY_VIOLATION'
  );

  const admRes = await admitInmateTransactional(
    db,
    penalActor,
    {
      ...baseValidAdmissionPayload({
        inmateId: 'inm-tx-pend-guards',
        profile: {
          ...baseValidAdmissionPayload().profile,
          matricula: '2026-TX-PG1',
          biNumber: '004411223LA602',
          idDocumentNumber: '004411223LA602',
          fatherName: '',
          motherName: '',
          filiationStatus: 'NAO_DECLARADO',
          residenceStatus: 'SEM_MORADA_FIXA',
          contactStatus: 'SEM_CONTACTO'
        }
      }),
      healthAlerts: {
        hasActiveAlerts: true,
        infectiousRisk: false,
        suicideRisk: false,
        mobilityRestricted: false,
        allergyFlags: ['ALERGIA_ALIMENTAR_SINTOMATICA'],
        dietFlags: ['DIETA_HIPOSSODICA_CONTROLADA'],
        confidentialityAcknowledged: false
      }
    }
  );

  const sigPend = admRes.admission.pendingDocumentations!.find((p) => p.category === 'SIGILO_CLINICO')!;
  const filPend = admRes.admission.pendingDocumentations!.find((p) => p.category === 'ADMINISTRATIVO_FILIACAO')!;
  const morPend = admRes.admission.pendingDocumentations!.find((p) => p.category === 'ADMINISTRATIVO_MORADA')!;
  const cntPend = admRes.admission.pendingDocumentations!.find((p) => p.category === 'ADMINISTRATIVO_CONTACTO')!;

  await assert.rejects(
    () => resolveAdmissionPendencyTransactional(db, healthActor, admRes.admission.admissionId, sigPend.pendencyId, {}),
    (err: unknown) => err instanceof StateMachineError && err.statusCode === 400 && err.code === 'CONFIDENTIALITY_ACK_REQUIRED'
  );
  await assert.rejects(
    () => resolveAdmissionPendencyTransactional(db, penalActor, admRes.admission.admissionId, filPend.pendencyId, {}),
    (err: unknown) => err instanceof StateMachineError && err.statusCode === 400 && err.code === 'MISSING_FILIATION_DATA'
  );
  await assert.rejects(
    () => resolveAdmissionPendencyTransactional(db, penalActor, admRes.admission.admissionId, morPend.pendencyId, {}),
    (err: unknown) => err instanceof StateMachineError && err.statusCode === 400 && err.code === 'MISSING_RESIDENCE_DATA'
  );
  await assert.rejects(
    () => resolveAdmissionPendencyTransactional(db, penalActor, admRes.admission.admissionId, cntPend.pendencyId, {}),
    (err: unknown) => err instanceof StateMachineError && err.statusCode === 400 && err.code === 'MISSING_CONTACT_DATA'
  );

  await resolveAdmissionPendencyTransactional(db, healthActor, admRes.admission.admissionId, sigPend.pendencyId, {
    confidentialityAcknowledged: true,
    resolutionNote: 'Sigilo operacional confirmado'
  });

  // Re-resolução da mesma pendência sem operationId repetido -> 409 PENDENCY_ALREADY_RESOLVED
  await assert.rejects(
    () =>
      resolveAdmissionPendencyTransactional(db, healthActor, admRes.admission.admissionId, sigPend.pendencyId, {
        confidentialityAcknowledged: true
      }),
    (err: unknown) => err instanceof StateMachineError && err.statusCode === 409 && err.code === 'PENDENCY_ALREADY_RESOLVED'
  );
});

test('Transacional C3 (P1.4, P2.1 & P2.2): bloqueia GATE_SECURITY em chamada direta, força 1.ª admissão provisória e bloqueia menor 16-17 em ADULTO na receção de transferência', async () => {
  const { db } = createMemoryFirestore({
    pnap_establishments: {
      'est-lua-1': makeRichEstablishment('luanda', 'est-lua-1') as unknown as Record<string, unknown>,
      'est-bgu-1': makeRichEstablishment('benguela', 'est-bgu-1') as unknown as Record<string, unknown>
    },
    pnap_province_stats: {
      luanda: makeStats('luanda') as unknown as Record<string, unknown>,
      benguela: makeStats('benguela') as unknown as Record<string, unknown>
    }
  });
  const gateActor = makeActor('GATE_SECURITY');
  const penalActor = makeActor('PENAL_CONTROL');

  // GATE_SECURITY bloqueado (403) em chamada direta
  await assert.rejects(
    () =>
      admitInmateTransactional(
        db,
        gateActor,
        baseValidAdmissionPayload({ inmateId: 'inm-gate-blk' })
      ),
    (err: unknown) => err instanceof StateMachineError && err.statusCode === 403 && err.code === 'FORBIDDEN'
  );
  await assert.rejects(
    () =>
      registerJuvenileJurisdictionalReferralTransactional(db, gateActor, {
        provinceId: 'luanda',
        establishmentId: 'est-lua-1',
        fullName: 'Menor Gate Direto',
        declaredAgeYears: 14,
        legalBasisSummary: 'Apresentação < 16'
      }),
    (err: unknown) => err instanceof StateMachineError && err.statusCode === 403 && err.code === 'FORBIDDEN'
  );

  // Cliente envia isInitialTriage: false + DEFINITIVA em pavilhão COMUM_DEFINITIVO -> força PROVISORIA
  const forcedProv = await admitInmateTransactional(
    db,
    penalActor,
    {
      ...baseValidAdmissionPayload({
        inmateId: 'inm-force-prov',
        profile: {
          ...baseValidAdmissionPayload().profile,
          matricula: '2026-TX-FPROV1',
          biNumber: '004411223LA610',
          idDocumentNumber: '004411223LA610'
        },
        admission: {
          ...baseValidAdmissionPayload().admission,
          pavilionId: 'pav-adulto',
          blockId: 'blk-a-1',
          cellId: 'cell-a-01',
          allocationType: 'DEFINITIVA'
        }
      }),
      isInitialTriage: false
    }
  );
  assert.equal(forcedProv.inmate.admission.allocationType, 'PROVISORIA');
  assert.equal(forcedProv.inmate.admission.pendingDefinitiveCell, true);
  assert.equal(forcedProv.inmate.admission.physicalPlacementStatus, 'PROVISORIA_TRIAGEM');

  // P2.2: Receção de transferência de menor 16-17 anos para pavilhão ADULTO bloqueada com 409 INCOMPATIBLE_AGE_SEPARATION_MINOR18
  const minorDob = `${new Date().getFullYear() - 17}-03-10`;
  const minorInmate: Inmate = {
    ...(forcedProv.inmate as Inmate),
    inmateId: 'inm-trf-minor17',
    custodyState: 'EM_TRANSITO_TRANSFERENCIA',
    currentStatus: 'TRANSFERIDO',
    provinceId: 'benguela',
    establishmentId: 'est-bgu-1',
    pendingTransferId: 'trf-minor-17',
    version: 3,
    profile: {
      ...forcedProv.inmate.profile,
      inmateId: 'inm-trf-minor17',
      matricula: '2026-TX-M17',
      dateOfBirth: minorDob,
      ageYearsAtEntry: 17,
      menor18: true
    }
  };
  const pendingTrf: TransferRecord = {
    transferId: 'trf-minor-17',
    inmateId: 'inm-trf-minor17',
    inmateName: minorInmate.profile.fullName,
    matricula: minorInmate.profile.matricula,
    originProvinceId: 'benguela',
    originEstablishmentId: 'est-bgu-1',
    destinationProvinceId: 'luanda',
    destinationEstablishmentId: 'est-lua-1',
    justification: 'Transferência interprovincial',
    securityEscort: 'Escolta PNAP Benguela',
    authorizedBy: 'Diretor Geral',
    requestDate: '2026-04-10T10:00:00.000Z',
    stage: 'DISPATCHED',
    status: 'EM_TRANSITO'
  };

  await (db as unknown as { collection: (c: string) => { doc: (id: string) => { set: (d: unknown) => Promise<void> } } })
    .collection('pnap_inmates')
    .doc('inm-trf-minor17')
    .set(minorInmate);
  await (db as unknown as { collection: (c: string) => { doc: (id: string) => { set: (d: unknown) => Promise<void> } } })
    .collection('pnap_transfers')
    .doc('trf-minor-17')
    .set(pendingTrf);

  // Destino aponta explicitamente para pav-adulto -> rejeitado com 409 INCOMPATIBLE_AGE_SEPARATION_MINOR18
  await assert.rejects(
    () =>
      receiveTransferTransactional(db, penalActor, 'trf-minor-17', {
        targetPavilionId: 'pav-adulto',
        targetBlockId: 'blk-a-1',
        targetCellId: 'cell-a-01',
        expectedVersion: 3
      }),
    (err: unknown) =>
      err instanceof StateMachineError &&
      err.statusCode === 409 &&
      err.code === 'INCOMPATIBLE_AGE_SEPARATION_MINOR18'
  );

  // Auto-seleção sem pavilhão preferencial omite pav-adulto / pav-rec (ADULTO) e aloca em pav-menor
  const trfOk = await receiveTransferTransactional(db, penalActor, 'trf-minor-17', {
    expectedVersion: 3
  });
  assert.equal(trfOk.inmate.pavilionId, 'pav-menor');
  assert.equal(trfOk.inmate.cellId, 'cell-m-01');
});

test('Transacional C4 (P2.3 & P2.4): normalização canónica no precheck/lock e idempotência por operationId (distinta de expectedVersion)', async () => {
  const { db, store } = createMemoryFirestore({
    pnap_establishments: { 'est-lua-1': makeRichEstablishment() as unknown as Record<string, unknown> },
    pnap_province_stats: { luanda: makeStats() as unknown as Record<string, unknown> }
  });
  const penalActor = makeActor('PENAL_CONTROL');

  // Admissão inicial com formatação irregular em BI, matrícula e operationId
  const adm1 = await admitInmateTransactional(
    db,
    penalActor,
    {
      ...baseValidAdmissionPayload({
        inmateId: 'inm-norm-1',
        profile: {
          ...baseValidAdmissionPayload().profile,
          matricula: ' 2026 / lua - norm 01 ',
          idDocumentType: 'BI',
          idDocumentNumber: '004-411/223 la 901',
          biNumber: '004-411/223 la 901',
          fatherName: '',
          filiationStatus: 'NAO_DECLARADO'
        }
      }),
      operationId: 'op-tx-adm-norm-1'
    }
  );

  // Precheck encontra com variação de espaços, barras, hífens e minúsculas
  const preByMat = await precheckInmateConsultation(db, penalActor, {
    matricula: '2026LUANORM01'
  });
  assert.equal(preByMat.found, true);
  assert.equal(preByMat.inmate?.inmateId, 'inm-norm-1');

  const preByBi = await precheckInmateConsultation(db, penalActor, {
    idDocumentType: 'BI',
    biNumber: '004411223LA901'
  });
  assert.equal(preByBi.found, true);
  assert.equal(preByBi.inmate?.inmateId, 'inm-norm-1');

  // Replay direto por operationId em admitInmateTransactional sem duplicar registos nem auditoria
  const admCountBefore = Object.keys(store.pnap_admissions || {}).length;
  const auditCountBefore = Object.keys(store.pnap_audit_logs || {}).length;
  const admReplay = await admitInmateTransactional(
    db,
    penalActor,
    {
      ...baseValidAdmissionPayload({
        inmateId: 'inm-norm-duplicate-attempt',
        profile: {
          ...baseValidAdmissionPayload().profile,
          matricula: '2026 / lua - norm 01',
          idDocumentType: 'BI',
          idDocumentNumber: '004-411/223 la 901',
          biNumber: '004-411/223 la 901',
          fatherName: '',
          filiationStatus: 'NAO_DECLARADO'
        }
      }),
      operationId: 'op-tx-adm-norm-1'
    }
  );
  assert.equal(admReplay.idempotentReplay, true);
  assert.equal(admReplay.admission.admissionId, adm1.admission.admissionId);
  assert.equal(Object.keys(store.pnap_admissions || {}).length, admCountBefore);
  assert.equal(Object.keys(store.pnap_audit_logs || {}).length, auditCountBefore);

  // Replay direto em registerJuvenileJurisdictionalReferralTransactional
  const jur1 = await registerJuvenileJurisdictionalReferralTransactional(db, penalActor, {
    operationId: 'op-tx-jur-1',
    provinceId: 'luanda',
    establishmentId: 'est-lua-1',
    fullName: 'Menor Idempotente TX',
    declaredAgeYears: 14,
    legalBasisSummary: 'Apresentação < 16'
  });
  const jurAdmsBefore = Object.keys(store.pnap_admissions || {}).length;
  const jurAuditsBefore = Object.keys(store.pnap_audit_logs || {}).length;
  const jurReplay = await registerJuvenileJurisdictionalReferralTransactional(db, penalActor, {
    operationId: 'op-tx-jur-1',
    provinceId: 'luanda',
    establishmentId: 'est-lua-1',
    fullName: 'Menor Idempotente TX',
    declaredAgeYears: 14,
    legalBasisSummary: 'Apresentação < 16'
  });
  assert.equal(jurReplay.idempotentReplay, true);
  assert.equal(jurReplay.referral.referralId, jur1.referral.referralId);
  assert.equal(Object.keys(store.pnap_admissions || {}).length, jurAdmsBefore);
  assert.equal(Object.keys(store.pnap_audit_logs || {}).length, jurAuditsBefore);

  // Replay direto em resolveAdmissionPendencyTransactional com expectedVersion distinto de operationId
  const filPend = adm1.admission.pendingDocumentations!.find((p) => p.category === 'ADMINISTRATIVO_FILIACAO')!;
  const res1 = await resolveAdmissionPendencyTransactional(
    db,
    penalActor,
    adm1.admission.admissionId,
    filPend.pendencyId,
    {
      operationId: 'op-tx-fil-1',
      expectedVersion: adm1.inmate.version,
      fatherName: 'Manuel Agostinho',
      motherName: 'Rosa Agostinho',
      filiationStatus: 'PREENCHIDO'
    }
  );
  const resAuditBefore = Object.keys(store.pnap_audit_logs || {}).length;
  const resReplay = await resolveAdmissionPendencyTransactional(
    db,
    penalActor,
    adm1.admission.admissionId,
    filPend.pendencyId,
    {
      operationId: 'op-tx-fil-1',
      expectedVersion: adm1.inmate.version,
      fatherName: 'Manuel Agostinho',
      motherName: 'Rosa Agostinho',
      filiationStatus: 'PREENCHIDO'
    }
  );
  assert.equal(resReplay.idempotentReplay, true);
  assert.equal(resReplay.inmate.version, res1.inmate.version);
  assert.equal(Object.keys(store.pnap_audit_logs || {}).length, resAuditBefore);

  // Novo operationId com expectedVersion desatualizado em outra pendência falha por VERSION_CONFLICT (separação operationId vs expectedVersion)
  const morPend = adm1.admission.pendingDocumentations!.find((p) => p.category === 'ADMINISTRATIVO_MORADA')!;
  await assert.rejects(
    () =>
      resolveAdmissionPendencyTransactional(
        db,
        penalActor,
        adm1.admission.admissionId,
        morPend.pendencyId,
        {
          operationId: 'op-tx-mor-stale',
          expectedVersion: 1,
          neighborhood: 'Maianga',
          residenceStatus: 'PREENCHIDO'
        }
      ),
    (err: unknown) => err instanceof StateMachineError && err.statusCode === 409 && err.code === 'VERSION_CONFLICT'
  );
});

// =========================================================================
// SECÇÃO D — OPERATION_ID DETERMINÍSTICO & DLP RESIDUAL
// =========================================================================
test('Secção D1: operationId determinístico por hash SHA-256 (operationType + uid + operationId), validação estrita e isolamento cruzado', async () => {
  // 1. Derivação determinística namespaced sem expor operationId bruto como doc ID
  const rawSecretOpId = 'op-secret-adm-2026:uuid-001';
  const lockA = buildDeterministicOperationLockId('ADMIT_INMATE', 'usr-penal', rawSecretOpId);
  const lockA2 = buildDeterministicOperationLockId('ADMIT_INMATE', 'usr-penal', ` ${rawSecretOpId} `);
  const lockUserB = buildDeterministicOperationLockId('ADMIT_INMATE', 'usr-penal-2', rawSecretOpId);
  const lockOtherOp = buildDeterministicOperationLockId('JUVENILE_REFERRAL', 'usr-penal', rawSecretOpId);

  assert.equal(lockA.lockId, lockA2.lockId);
  assert.match(lockA.lockId, /^op-[0-9a-f]{64}$/);
  assert.equal(lockA.lockId.includes(rawSecretOpId), false);
  assert.notEqual(lockA.lockId, lockUserB.lockId);
  assert.notEqual(lockA.lockId, lockOtherOp.lockId);
  assert.equal(
    buildDeterministicOperationHash('ADMIT_INMATE', 'usr-penal', rawSecretOpId),
    lockA.opHash
  );

  // 2. Validação de formato e limite máximo antes de construir chave ou ler Firestore
  assert.equal(validateAndNormalizeOperationId(undefined), '');
  assert.equal(validateAndNormalizeOperationId(''), '');
  assert.equal(validateAndNormalizeOperationId(' op-adm_1.2:ok '), 'op-adm_1.2:ok');
  assert.throws(
    () => validateAndNormalizeOperationId('   '),
    (err: unknown) => err instanceof StateMachineError && err.statusCode === 400 && err.code === 'INVALID_OPERATION_ID'
  );
  assert.throws(
    () => validateAndNormalizeOperationId('op com espaco'),
    (err: unknown) => err instanceof StateMachineError && err.statusCode === 400 && err.code === 'INVALID_OPERATION_ID'
  );
  assert.throws(
    () => validateAndNormalizeOperationId('../op/traversal'),
    (err: unknown) => err instanceof StateMachineError && err.statusCode === 400 && err.code === 'INVALID_OPERATION_ID'
  );
  assert.throws(
    () => validateAndNormalizeOperationId('op\x00ctrl'),
    (err: unknown) => err instanceof StateMachineError && err.statusCode === 400 && err.code === 'INVALID_OPERATION_ID'
  );
  assert.throws(
    () => validateAndNormalizeOperationId(12345),
    (err: unknown) => err instanceof StateMachineError && err.statusCode === 400 && err.code === 'INVALID_OPERATION_ID'
  );
  assert.throws(
    () => validateAndNormalizeOperationId('X'.repeat(OPERATIONAL_TEXT_LIMITS.OPERATION_ID_MAX + 1)),
    (err: unknown) => err instanceof StateMachineError && err.statusCode === 400 && err.code === 'PAYLOAD_FIELD_TOO_LARGE'
  );

  // 3. Persistência atómica na mesma transação em pnap_identity_locks (sem PII nem dados clínicos)
  const { db, store } = createMemoryFirestore({
    pnap_establishments: { 'est-lua-1': makeRichEstablishment() as unknown as Record<string, unknown> },
    pnap_province_stats: { luanda: makeStats() as unknown as Record<string, unknown> }
  });
  const actorA = makeActor('PENAL_CONTROL', 'luanda', 'est-lua-1', 'penal');
  const actorB = makeActor('PENAL_CONTROL', 'luanda', 'est-lua-1', 'penal-2');

  // Falha de validação prévia / conflito não cria lock nem admissão
  await assert.rejects(
    () =>
      admitInmateTransactional(db, actorA, {
        ...baseValidAdmissionPayload({ inmateId: 'inm-op-badfmt' }),
        operationId: 'op invalid/bad'
      }),
    (err: unknown) => err instanceof StateMachineError && err.statusCode === 400 && err.code === 'INVALID_OPERATION_ID'
  );
  assert.equal(Object.keys(store.pnap_identity_locks || {}).length, 0);
  assert.equal(Object.keys(store.pnap_admissions || {}).length, 0);

  // Falha transacional dentro de runTransaction (ex.: estabelecimento inexistente 404) também não grava op-* lock nem audit logs
  const actorAbort = makeActor('PENAL_CONTROL', 'luanda', 'est-nao-existe', 'penal');
  await assert.rejects(
    () =>
      admitInmateTransactional(db, actorAbort, {
        ...baseValidAdmissionPayload({ inmateId: 'inm-op-abort' }),
        establishmentId: 'est-nao-existe',
        operationId: 'op-aborted-001'
      }),
    (err: unknown) => err instanceof StateMachineError && err.statusCode === 404 && err.code === 'ESTABLISHMENT_NOT_FOUND'
  );
  const abortedLock = buildDeterministicOperationLockId('ADMIT_INMATE', actorAbort.user.uid, 'op-aborted-001');
  assert.equal(store.pnap_identity_locks?.[abortedLock.lockId], undefined);
  assert.equal(Object.keys(store.pnap_audit_logs || {}).length, 0);

  // Admissão válida com operationId persiste lock determinístico mínimo no mesmo commit
  const created = await admitInmateTransactional(db, actorA, {
    ...baseValidAdmissionPayload({
      inmateId: 'inm-op-det-1',
      profile: {
        ...baseValidAdmissionPayload().profile,
        matricula: '2026-DET-001',
        biNumber: '004411223LA701',
        idDocumentNumber: '004411223LA701'
      }
    }),
    operationId: rawSecretOpId
  });
  const storedLock = store.pnap_identity_locks[lockA.lockId] as Record<string, unknown>;
  assert.ok(storedLock);
  assert.equal(storedLock.recordKind, 'OPERATION_LOCK');
  assert.equal(storedLock.operationType, 'ADMIT_INMATE');
  assert.equal(storedLock.uid, actorA.user.uid);
  assert.equal(storedLock.opHash, lockA.opHash);
  assert.equal(storedLock.admissionId, created.admission.admissionId);
  assert.equal(storedLock.inmateId, created.inmate.inmateId);
  // Zero PII ou clínica no documento de controlo
  assert.equal(storedLock.fullName, undefined);
  assert.equal(storedLock.biNumber, undefined);
  assert.equal(storedLock.operationId, undefined);
  assert.equal(storedLock.healthAlerts, undefined);
  assert.equal(storedLock.injuryNotes, undefined);

  // 4. Isolamento entre utilizadores: Utilizador B com o mesmo operationId bruto não recebe replay de A
  await assert.rejects(
    () =>
      admitInmateTransactional(db, actorB, {
        ...baseValidAdmissionPayload({
          inmateId: 'inm-op-det-hijack',
          profile: {
            ...baseValidAdmissionPayload().profile,
            matricula: '2026-DET-001',
            biNumber: '004411223LA701',
            idDocumentNumber: '004411223LA701'
          }
        }),
        operationId: rawSecretOpId
      }),
    (err: unknown) => err instanceof StateMachineError && err.statusCode === 409 && err.code === 'IDENTITY_CONFLICT'
  );

  // 5. Isolamento entre operationTypes: o mesmo utilizador e operationId bruto em JUVENILE_REFERRAL não faz replay de ADMIT_INMATE
  const jurRes = await registerJuvenileJurisdictionalReferralTransactional(db, actorA, {
    operationId: rawSecretOpId,
    provinceId: 'luanda',
    establishmentId: 'est-lua-1',
    fullName: 'Menor Cross-Op',
    declaredAgeYears: 14,
    legalBasisSummary: 'Apresentação inicial < 16 anos'
  });
  assert.equal(jurRes.idempotentReplay, undefined);
  assert.notEqual(jurRes.admission.admissionId, created.admission.admissionId);
  assert.ok(store.pnap_identity_locks[lockOtherOp.lockId]);

  // 6. Documento de controlo adulterado (uid / operationType / alvo em falta) é rejeitado sem duplicar
  const tamperedId = buildDeterministicOperationLockId('ADMIT_INMATE', actorA.user.uid, 'op-tampered-uid').lockId;
  store.pnap_identity_locks[tamperedId] = {
    lockKey: tamperedId,
    recordKind: 'OPERATION_LOCK',
    operationType: 'ADMIT_INMATE',
    uid: actorB.user.uid, // mismatch intencional
    opHash: buildDeterministicOperationHash('ADMIT_INMATE', actorA.user.uid, 'op-tampered-uid'),
    provinceId: 'luanda',
    establishmentId: 'est-lua-1',
    admissionId: created.admission.admissionId,
    inmateId: created.inmate.inmateId,
    createdAt: new Date().toISOString()
  };
  await assert.rejects(
    () =>
      admitInmateTransactional(db, actorA, {
        ...baseValidAdmissionPayload({
          inmateId: 'inm-tampered-check',
          profile: {
            ...baseValidAdmissionPayload().profile,
            matricula: '2026-DET-TAMP',
            biNumber: '004411223LA702',
            idDocumentNumber: '004411223LA702'
          }
        }),
        operationId: 'op-tampered-uid'
      }),
    (err: unknown) => err instanceof StateMachineError && err.statusCode === 403 && err.code === 'OPERATION_ID_OWNER_MISMATCH'
  );

  // Documento sem alvo consistente -> 409 OPERATION_LOCK_INCONSISTENT sem criar nova admissão
  const admCountBeforeInconsistent = Object.keys(store.pnap_admissions).length;
  const orphanLockSpec = buildDeterministicOperationLockId('ADMIT_INMATE', actorA.user.uid, 'op-orphan-lock');
  store.pnap_identity_locks[orphanLockSpec.lockId] = {
    lockKey: orphanLockSpec.lockId,
    recordKind: 'OPERATION_LOCK',
    operationType: 'ADMIT_INMATE',
    uid: actorA.user.uid,
    opHash: orphanLockSpec.opHash,
    provinceId: 'luanda',
    establishmentId: 'est-lua-1',
    admissionId: 'adm-missing-999',
    inmateId: 'inm-missing-999',
    createdAt: new Date().toISOString()
  };
  await assert.rejects(
    () =>
      admitInmateTransactional(db, actorA, {
        ...baseValidAdmissionPayload({
          inmateId: 'inm-orphan-check',
          profile: {
            ...baseValidAdmissionPayload().profile,
            matricula: '2026-DET-ORPH',
            biNumber: '004411223LA703',
            idDocumentNumber: '004411223LA703'
          }
        }),
        operationId: 'op-orphan-lock'
      }),
    (err: unknown) => err instanceof StateMachineError && err.statusCode === 409 && err.code === 'OPERATION_LOCK_INCONSISTENT'
  );
  assert.equal(Object.keys(store.pnap_admissions).length, admCountBeforeInconsistent);
});

test('Secção D2: Revalidação RBAC/escopo no replay (transacional e HTTP) e validação HTTP de operationId', async () => {
  const ctx = await startHttpTestApp({
    pnap_establishments: { 'est-lua-1': makeRichEstablishment() as unknown as Record<string, unknown> },
    pnap_province_stats: { luanda: makeStats() as unknown as Record<string, unknown> }
  });

  try {
    // 1. HTTP rejeita operationId com espaços ou excessivo com 400
    const badHttpOp = await ctx.post('usr-penal', '/api/pnap/inmates/admission', {
      ...baseValidAdmissionPayload({ inmateId: 'inm-http-badop' }),
      operationId: 'op com espaco'
    });
    assert.equal(badHttpOp.status, 400);
    assert.equal(badHttpOp.body.error, 'INVALID_OPERATION_ID');

    const badHttpJurOp = await ctx.post('usr-penal', '/api/pnap/admissions/juvenile-referral', {
      operationId: '   ',
      provinceId: 'luanda',
      establishmentId: 'est-lua-1',
      fullName: 'Menor Bad Op',
      declaredAgeYears: 14,
      legalBasisSummary: 'Apresentação < 16'
    });
    assert.equal(badHttpJurOp.status, 400);
    assert.equal(badHttpJurOp.body.error, 'INVALID_OPERATION_ID');

    // 2. Criação válida com operationId via HTTP (admissão e encaminhamento juvenil)
    const admPayload = {
      ...baseValidAdmissionPayload({
        inmateId: 'inm-http-rbac-replay',
        profile: {
          ...baseValidAdmissionPayload().profile,
          matricula: '2026-HTTP-RBAC-1',
          biNumber: '004411223LA711',
          idDocumentNumber: '004411223LA711'
        }
      }),
      operationId: 'op-http-rbac-adm-1'
    };
    const admCreate = await ctx.post('usr-penal', '/api/pnap/inmates/admission', admPayload);
    assert.equal(admCreate.status, 201);

    const jurPayload = {
      operationId: 'op-http-rbac-jur-1',
      provinceId: 'luanda' as ProvinceId,
      establishmentId: 'est-lua-1',
      fullName: 'Menor RBAC Replay',
      declaredAgeYears: 15,
      legalBasisSummary: 'Apresentação 15 anos'
    };
    const jurCreate = await ctx.post('usr-penal', '/api/pnap/admissions/juvenile-referral', jurPayload);
    assert.equal(jurCreate.status, 201);

    // Política do ESTABLISHMENT_DIRECTOR mantida: bloqueado em HTTP 1.ª admissão (403)
    const dirBlocked = await ctx.post('usr-director', '/api/pnap/inmates/admission', admPayload);
    assert.equal(dirBlocked.status, 403);

    // 3. Rebaixa perfil do utilizador (ou altera escopo) -> replay DEVE ser bloqueado com 403 FORBIDDEN
    ctx.usersByUid['usr-penal'].assignments.role = 'AUDITOR_INSPECTOR';

    const replayAfterDowngrade = await ctx.post('usr-penal', '/api/pnap/inmates/admission', admPayload);
    assert.equal(replayAfterDowngrade.status, 403);
    assert.equal(replayAfterDowngrade.body.error, 'FORBIDDEN');

    const jurReplayAfterDowngrade = await ctx.post(
      'usr-penal',
      '/api/pnap/admissions/juvenile-referral',
      jurPayload
    );
    assert.equal(jurReplayAfterDowngrade.status, 403);
    assert.equal(jurReplayAfterDowngrade.body.error, 'FORBIDDEN');

    // Teste direto transacional de revalidação de escopo no replay (mesmo uid movido para outra província)
    const movedActor: ActorContext = {
      user: {
        ...ctx.usersByUid['usr-penal'],
        assignments: {
          role: 'PENAL_CONTROL',
          assignedProvinceId: 'benguela',
          assignedEstablishmentId: 'est-bgu-1',
          permissions: []
        }
      },
      ipAddress: '127.0.0.1'
    };
    await assert.rejects(
      () => admitInmateTransactional(ctx.db, movedActor, admPayload),
      (err: unknown) => err instanceof StateMachineError && err.statusCode === 403 && err.code === 'FORBIDDEN'
    );
    await assert.rejects(
      () => registerJuvenileJurisdictionalReferralTransactional(ctx.db, movedActor, jurPayload),
      (err: unknown) => err instanceof StateMachineError && err.statusCode === 403 && err.code === 'FORBIDDEN'
    );
  } finally {
    await ctx.close();
  }
});

test('Secção D3: DLP residual e limites de tamanho em triage-cell (HTTP + transacional) e pnapStore.admitInmateOffline + injuryNotes sem falsos positivos', async () => {
  const ctx = await startHttpTestApp({
    pnap_establishments: { 'est-lua-1': makeRichEstablishment() as unknown as Record<string, unknown> },
    pnap_province_stats: { luanda: makeStats() as unknown as Record<string, unknown> }
  });

  try {
    // 1. Admissão com injuryNotes operacionais legítimos (inclui "sem diagnóstico clínico na portaria" sem falso positivo)
    const legitInjuryNotes =
      'Escoriação no antebraço esquerdo e hematoma frontal na condução pela esquadra; encaminhado ao posto médico sem diagnóstico clínico na portaria';
    const admRes = await ctx.post('usr-penal', '/api/pnap/inmates/admission', {
      ...baseValidAdmissionPayload({
        inmateId: 'inm-dlp-triage-1',
        profile: {
          ...baseValidAdmissionPayload().profile,
          matricula: '2026-DLP-TRI-1',
          biNumber: '004411223LA721',
          idDocumentNumber: '004411223LA721'
        },
        integrityCheck: {
          integrityStatus: 'COM_FERIMENTOS',
          injuryNotes: legitInjuryNotes,
          originEntity: 'Esquadra da Maianga',
          escortingOfficerName: 'Agente João'
        }
      }),
      operationId: 'op-dlp-tri-1'
    });
    assert.equal(admRes.status, 201);
    const admId = (admRes.body.admission as AdmissionRecord).admissionId;

    // Negação com doença real ("sem diagnóstico de VIH") continua bloqueada
    const maskedLeak = validateOperationalTextFields([
      { label: 'injuryNotes', value: 'Ferimento no braço; sem diagnóstico de VIH confirmado', maxLength: OPERATIONAL_TEXT_LIMITS.NOTES_MAX }
    ]);
    assert.equal(maskedLeak.ok, false);
    if (!maskedLeak.ok) assert.equal(maskedLeak.code, 'CLINICAL_SECRECY_VIOLATION');

    const auditCountBeforeDlp = Object.keys(ctx.store.pnap_audit_logs || {}).length;

    // 2. HTTP /triage-cell bloqueia DLP em isolationReason, provisionalReason, provisionalLocationLabel, directorOverrideReason
    const isoDlpHttp = await ctx.post('usr-health', `/api/pnap/admissions/${admId}/triage-cell`, {
      mode: 'REQUEST_ISOLATION',
      isolationReason: 'Suspeita de tuberculose BK positiva com escarro'
    });
    assert.equal(isoDlpHttp.status, 400);
    assert.equal(isoDlpHttp.body.error, 'CLINICAL_SECRECY_VIOLATION');

    const provReasonDlpHttp = await ctx.post('usr-penal', `/api/pnap/admissions/${admId}/triage-cell`, {
      mode: 'ASSIGN_CELL',
      allocationType: 'PROVISORIA',
      provisionalReason: 'Recluso dependente de insulina e diabetes',
      provisionalLocationLabel: 'Ala Receção'
    });
    assert.equal(provReasonDlpHttp.status, 400);
    assert.equal(provReasonDlpHttp.body.error, 'CLINICAL_SECRECY_VIOLATION');

    const provLabelDlpHttp = await ctx.post('usr-penal', `/api/pnap/admissions/${admId}/triage-cell`, {
      mode: 'ASSIGN_CELL',
      allocationType: 'PROVISORIA',
      provisionalReason: 'Lotação temporária',
      provisionalLocationLabel: 'Ala de isolamento VIH'
    });
    assert.equal(provLabelDlpHttp.status, 400);
    assert.equal(provLabelDlpHttp.body.error, 'CLINICAL_SECRECY_VIOLATION');

    const overrideDlpHttp = await ctx.post('usr-director', `/api/pnap/admissions/${admId}/triage-cell`, {
      mode: 'ASSIGN_CELL',
      pavilionId: 'pav-rec',
      blockId: 'blk-rec-1',
      cellId: 'cell-rec-01',
      allocationType: 'PROVISORIA',
      directorOverrideReason: 'Quadro de esquizofrenia sob haloperidol'
    });
    assert.equal(overrideDlpHttp.status, 400);
    assert.equal(overrideDlpHttp.body.error, 'CLINICAL_SECRECY_VIOLATION');

    // Limite > 500 caracteres também rejeitado sem gravar
    const longReasonDirect = await assert.rejects(
      () =>
        assignAdmissionTriageCellOrIsolationTransactional(
          ctx.db,
          makeActor('ESTABLISHMENT_DIRECTOR'),
          admId,
          {
            mode: 'ASSIGN_CELL',
            pavilionId: 'pav-rec',
            blockId: 'blk-rec-1',
            cellId: 'cell-rec-01',
            directorOverrideReason: 'R'.repeat(OPERATIONAL_TEXT_LIMITS.SHORT_REASON_MAX + 1)
          }
        ),
      (err: unknown) => err instanceof StateMachineError && err.statusCode === 400 && err.code === 'PAYLOAD_FIELD_TOO_LARGE'
    );
    void longReasonDirect;
    assert.equal(Object.keys(ctx.store.pnap_audit_logs || {}).length, auditCountBeforeDlp);

    // 3. Área clínica autorizada (HEALTH_SPECIALIST) continua a aceitar termos clínicos no exame 72h
    const healthActor = makeActor('HEALTH_SPECIALIST');
    const examRes = await recordAdmissionMedicalExam72hTransactional(ctx.db, healthActor, admId, {
      clinicalDiagnosis: 'Hipertensão controlada (CID-10 I10) e seguimento clínico registado em sigilo.',
      chronicDiseases: ['Hipertensão arterial'],
      prescribedMedication: ['Antihipertensivo clínico'],
      clinicalObservations: 'Avaliação clínica reservada à equipa de saúde.',
      infectiousRisk: false,
      suicideRisk: false,
      mobilityRestricted: false
    });
    assert.equal(examRes.admission.medicalTriage72h?.status, 'CONCLUIDO');
    assert.equal(examRes.inmate.health.chronicDiseases?.[0], 'Hipertensão arterial');

    // 4. pnapStore.admitInmateOffline bloqueia DLP em custodyReason, injuryNotes, residenceUnavailableReason, contactUnavailableReason
    const offlineEstId = pnapStore.getEstablishments('luanda')[0]?.establishmentId || 'est-lua-viana';
    const penalUser = makeActor('PENAL_CONTROL', 'luanda', offlineEstId, 'offline-penal').user;
    const offlineBeforeCount = pnapStore.getInmates().length;
    const baseOfflineInput = {
      provinceId: 'luanda' as ProvinceId,
      establishmentId: offlineEstId,
      fullName: 'Cidadão Offline DLP',
      matricula: `2026-OFF-DLP-${Date.now()}`,
      biNumber: '004411223LA790',
      idDocumentType: 'BI' as const,
      idDocumentNumber: '004411223LA790',
      dateOfBirth: '1991-04-12',
      gender: 'M' as const,
      admissionModality: 'MANDADO_JUDICIAL_MP' as const,
      mandateNumber: 'MND-OFF-10',
      mandateIssueDate: '2026-04-10',
      courtName: 'Tribunal de Luanda',
      crimeCategory: 'Furto',
      processNumber: 'PROC-OFF-10/2026',
      fatherName: 'Pai Teste',
      motherName: 'Mãe Teste',
      neighborhood: 'Maianga',
      emergencyContact: { name: 'Ana Teste', relationship: 'Irmã', phone: '+244923000111' }
    };

    const dlpOfflineCases = [
      { custodyReason: 'Prisão preventiva — paciente com tuberculose ativa' },
      { integrityCheck: { integrityStatus: 'COM_FERIMENTOS' as const, injuryNotes: 'Tratamento com antirretroviral ARV' } },
      { residenceStatus: 'DESCONHECIDO' as const, residenceUnavailableReason: 'Internado antes por psicose bipolar' },
      { contactStatus: 'SEM_CONTACTO' as const, contactUnavailableReason: 'Sem família; toma insulina diária' }
    ];
    for (const badFields of dlpOfflineCases) {
      const res = pnapStore.admitInmateOffline(penalUser, { ...baseOfflineInput, ...badFields });
      assert.equal(res.success, false);
      assert.match(res.message, /Sigilo Clínico|DLP/i);
    }
    assert.equal(pnapStore.getInmates().length, offlineBeforeCount);

    // Offline com injuryNotes operacionais legítimos prossegue normalmente
    const offlineOk = pnapStore.admitInmateOffline(penalUser, {
      ...baseOfflineInput,
      custodyReason: 'Cumprimento de mandado judicial',
      integrityCheck: {
        integrityStatus: 'COM_FERIMENTOS',
        injuryNotes: legitInjuryNotes,
        originEntity: 'Esquadra da Maianga',
        escortingOfficerName: 'Agente João'
      }
    });
    assert.equal(offlineOk.success, true);
    assert.ok(offlineOk.admission);

    const offlineTriageBad = pnapStore.assignAdmissionTriageCellOrIsolationOffline(
      penalUser,
      offlineOk.admission!.admissionId,
      {
        mode: 'ASSIGN_CELL',
        allocationType: 'PROVISORIA',
        provisionalLocationLabel: 'Ala Receção',
        provisionalReason: 'Paciente com epilepsia e convulsões'
      }
    );
    assert.equal(offlineTriageBad.success, false);
    assert.match(offlineTriageBad.message, /Sigilo Clínico|DLP/i);
  } finally {
    await ctx.close();
  }
});

// =========================================================================
// SECÇÃO E — VAGA FINAL P1/P2 (A4–A8: RETURN-ORIGIN, REPLAY CANÓNICO, DLP RESIDUAL & PARIDADE OFFLINE)
// =========================================================================
test('Secção E1 (A4/A5): PayloadHash canónico no replay, conflito em payload/alvo distinto, tipo errado e resolução repetida de pendência', async () => {
  const { db, store } = createMemoryFirestore({
    pnap_establishments: { 'est-lua-1': makeRichEstablishment() as unknown as Record<string, unknown> },
    pnap_province_stats: { luanda: makeStats() as unknown as Record<string, unknown> }
  });
  const penalActor = makeActor('PENAL_CONTROL', 'luanda', 'est-lua-1', 'penal');
  const actorB = makeActor('PENAL_CONTROL', 'luanda', 'est-lua-1', 'penal-2');

  // 1. Admissão com operationId grava payloadHash e targetId no lock
  const admOpId = 'op-e1-adm-hash-1';
  const admCreated = await admitInmateTransactional(db, penalActor, {
    ...baseValidAdmissionPayload({
      inmateId: 'inm-e1-1',
      profile: {
        ...baseValidAdmissionPayload().profile,
        matricula: '2026-E1-001',
        biNumber: '004411223LA801',
        idDocumentNumber: '004411223LA801',
        fatherName: '',
        filiationStatus: 'NAO_DECLARADO'
      }
    }),
    operationId: admOpId
  });
  const admLockSpec = buildDeterministicOperationLockId('ADMIT_INMATE', penalActor.user.uid, admOpId);
  const storedAdmLock = store.pnap_identity_locks[admLockSpec.lockId] as Record<string, unknown>;
  assert.ok(storedAdmLock.payloadHash);
  assert.match(String(storedAdmLock.payloadHash), /^[0-9a-f]{64}$/);

  // 1a. Replay com espaços extras / campos operacionais irrelevantes ao hash (ex.: expectedVersion / tokens / timestamps) devolve replay 200
  const admReplayNorm = await admitInmateTransactional(db, penalActor, {
    ...baseValidAdmissionPayload({
      inmateId: 'inm-e1-other-synthetic-id',
      profile: {
        ...baseValidAdmissionPayload().profile,
        fullName: '  António Baptista Neto  ',
        matricula: ' 2026-E1-001 ',
        biNumber: ' 004411223LA801 ',
        idDocumentNumber: ' 004411223LA801 ',
        fatherName: '',
        filiationStatus: 'NAO_DECLARADO'
      },
      admission: {
        ...baseValidAdmissionPayload().admission,
        intakeOfficer: 'Outro Oficial Timestamp Distinto'
      }
    }),
    operationId: admOpId
  });
  assert.equal(admReplayNorm.idempotentReplay, true);
  assert.equal(admReplayNorm.admission.admissionId, admCreated.admission.admissionId);

  // 1b. Mesmo operationId + payload alterado (crime diferente) -> 409 OPERATION_ID_CONFLICT
  await assert.rejects(
    () =>
      admitInmateTransactional(db, penalActor, {
        ...baseValidAdmissionPayload({
          inmateId: 'inm-e1-conflict',
          profile: {
            ...baseValidAdmissionPayload().profile,
            matricula: '2026-E1-001',
            biNumber: '004411223LA801',
            idDocumentNumber: '004411223LA801',
            fatherName: '',
            filiationStatus: 'NAO_DECLARADO'
          },
          legal: {
            ...baseValidAdmissionPayload().legal,
            crimeCategory: 'Homicídio Qualificado'
          }
        }),
        operationId: admOpId
      }),
    (err: unknown) => err instanceof StateMachineError && err.statusCode === 409 && err.code === 'OPERATION_ID_CONFLICT'
  );

  // 2. Encaminhamento juvenil: replay idêntico devolve replay; legalBasisSummary alterado devolve 409
  const jurOpId = 'op-e1-jur-hash-1';
  const jurCreated = await registerJuvenileJurisdictionalReferralTransactional(db, penalActor, {
    operationId: jurOpId,
    provinceId: 'luanda',
    establishmentId: 'est-lua-1',
    fullName: 'Menor E1',
    declaredAgeYears: 14,
    legalBasisSummary: 'Apresentação < 16 anos'
  });
  const jurReplay = await registerJuvenileJurisdictionalReferralTransactional(db, penalActor, {
    operationId: jurOpId,
    provinceId: 'luanda',
    establishmentId: 'est-lua-1',
    fullName: '  Menor E1  ',
    declaredAgeYears: 14,
    legalBasisSummary: 'Apresentação < 16 anos'
  });
  assert.equal(jurReplay.idempotentReplay, true);
  assert.equal(jurReplay.admission.admissionId, jurCreated.admission.admissionId);

  await assert.rejects(
    () =>
      registerJuvenileJurisdictionalReferralTransactional(db, penalActor, {
        operationId: jurOpId,
        provinceId: 'luanda',
        establishmentId: 'est-lua-1',
        fullName: 'Menor E1',
        declaredAgeYears: 14,
        legalBasisSummary: 'Fundamento alterado'
      }),
    (err: unknown) => err instanceof StateMachineError && err.statusCode === 409 && err.code === 'OPERATION_ID_CONFLICT'
  );

  // 3. Resolução de pendência: payloadHash persistido, replay idêntico 200, payload/alvo distinto 409, owner mismatch 403, remoção da FUR -> 409 OPERATION_LOCK_INCONSISTENT
  const filPend = admCreated.admission.pendingDocumentations!.find((p) => p.category === 'ADMINISTRATIVO_FILIACAO')!;
  const morPend = admCreated.admission.pendingDocumentations!.find((p) => p.category === 'ADMINISTRATIVO_MORADA')!;
  const resOpId = 'op-e1-res-fil-1';

  const resPayload = {
    operationId: resOpId,
    expectedVersion: admCreated.inmate.version,
    fatherName: 'João E1',
    motherName: 'Maria E1',
    filiationStatus: 'PREENCHIDO' as const,
    resolutionNote: 'Filiação validada'
  };
  const res1 = await resolveAdmissionPendencyTransactional(
    db,
    penalActor,
    admCreated.admission.admissionId,
    filPend.pendencyId,
    resPayload
  );
  const resPendLockSpec = buildDeterministicOperationLockId('RESOLVE_PENDENCY', penalActor.user.uid, resOpId);
  const storedResLock = store.pnap_identity_locks[resPendLockSpec.lockId] as Record<string, unknown>;
  assert.ok(storedResLock);
  assert.equal(storedResLock.operationType, 'RESOLVE_PENDENCY');
  assert.equal(storedResLock.payloadHash, buildResolvePendencyPayloadHash(penalActor.user.uid, admCreated.admission.admissionId, filPend.pendencyId, resPayload));
  const resolvedPendItem = res1.admission.pendingDocumentations!.find((p) => p.pendencyId === filPend.pendencyId)!;
  assert.equal(resolvedPendItem.payloadHash, storedResLock.payloadHash);

  // Replay idêntico (mesmo com expectedVersion anterior e espaços extras)
  const resReplay = await resolveAdmissionPendencyTransactional(
    db,
    penalActor,
    admCreated.admission.admissionId,
    filPend.pendencyId,
    { ...resPayload, fatherName: ' João E1 ' }
  );
  assert.equal(resReplay.idempotentReplay, true);
  assert.equal(resReplay.inmate.version, res1.inmate.version);

  // Reutilizar mesmo operationId com fatherName alterado -> 409 OPERATION_ID_CONFLICT
  await assert.rejects(
    () =>
      resolveAdmissionPendencyTransactional(
        db,
        penalActor,
        admCreated.admission.admissionId,
        filPend.pendencyId,
        { ...resPayload, fatherName: 'Pai Diferente' }
      ),
    (err: unknown) => err instanceof StateMachineError && err.statusCode === 409 && err.code === 'OPERATION_ID_CONFLICT'
  );

  // Reutilizar mesmo operationId em outra pendência -> 409 OPERATION_ID_CONFLICT
  await assert.rejects(
    () =>
      resolveAdmissionPendencyTransactional(
        db,
        penalActor,
        admCreated.admission.admissionId,
        morPend.pendencyId,
        {
          operationId: resOpId,
          neighborhood: 'Ingombota',
          residenceStatus: 'PREENCHIDO'
        }
      ),
    (err: unknown) => err instanceof StateMachineError && err.statusCode === 409 && err.code === 'OPERATION_ID_CONFLICT'
  );

  // Re-resolução da pendência já resolvida com novo operationId -> 409 PENDENCY_ALREADY_RESOLVED
  await assert.rejects(
    () =>
      resolveAdmissionPendencyTransactional(
        db,
        penalActor,
        admCreated.admission.admissionId,
        filPend.pendencyId,
        { ...resPayload, operationId: 'op-e1-res-fil-2' }
      ),
    (err: unknown) => err instanceof StateMachineError && err.statusCode === 409 && err.code === 'PENDENCY_ALREADY_RESOLVED'
  );

  // Lock adulterado para outro uid -> 403 OPERATION_ID_OWNER_MISMATCH
  const tamperedResLockId = buildDeterministicOperationLockId('RESOLVE_PENDENCY', penalActor.user.uid, 'op-e1-res-tamp').lockId;
  store.pnap_identity_locks[tamperedResLockId] = {
    lockKey: tamperedResLockId,
    recordKind: 'OPERATION_LOCK',
    operationType: 'RESOLVE_PENDENCY',
    uid: actorB.user.uid,
    opHash: buildDeterministicOperationHash('RESOLVE_PENDENCY', penalActor.user.uid, 'op-e1-res-tamp'),
    provinceId: 'luanda',
    establishmentId: 'est-lua-1',
    admissionId: admCreated.admission.admissionId,
    inmateId: admCreated.inmate.inmateId,
    targetId: `${admCreated.admission.admissionId}:${morPend.pendencyId}`,
    createdAt: new Date().toISOString()
  };
  await assert.rejects(
    () =>
      resolveAdmissionPendencyTransactional(db, penalActor, admCreated.admission.admissionId, morPend.pendencyId, {
        operationId: 'op-e1-res-tamp',
        neighborhood: 'Ingombota',
        residenceStatus: 'PREENCHIDO'
      }),
    (err: unknown) => err instanceof StateMachineError && err.statusCode === 403 && err.code === 'OPERATION_ID_OWNER_MISMATCH'
  );

  // Lock órfão sem FUR -> 409 OPERATION_LOCK_INCONSISTENT
  const orphanAdmSpec = buildDeterministicOperationLockId('ADMIT_INMATE', penalActor.user.uid, 'op-e1-orphan');
  store.pnap_identity_locks[orphanAdmSpec.lockId] = {
    lockKey: orphanAdmSpec.lockId,
    recordKind: 'OPERATION_LOCK',
    operationType: 'ADMIT_INMATE',
    uid: penalActor.user.uid,
    opHash: orphanAdmSpec.opHash,
    provinceId: 'luanda',
    establishmentId: 'est-lua-1',
    admissionId: admCreated.admission.admissionId,
    inmateId: 'inm-inexistente',
    createdAt: new Date().toISOString()
  };
  await assert.rejects(
    () =>
      admitInmateTransactional(db, penalActor, {
        ...baseValidAdmissionPayload({
          inmateId: 'inm-e1-orphan-try',
          profile: {
            ...baseValidAdmissionPayload().profile,
            matricula: '2026-E1-ORPH',
            biNumber: '004411223LA802',
            idDocumentNumber: '004411223LA802'
          }
        }),
        operationId: 'op-e1-orphan'
      }),
    (err: unknown) => err instanceof StateMachineError && err.statusCode === 409 && err.code === 'OPERATION_LOCK_INCONSISTENT'
  );
});

test('Secção E2 (A6): RETURN-ORIGIN exige operationId/returnReason, aplica DLP e RBAC + redactAdmissionForViewer, respeita integrityStatus e evita duplicação em retry', async () => {
  const ctx = await startHttpTestApp({
    pnap_establishments: { 'est-lua-1': makeRichEstablishment() as unknown as Record<string, unknown> },
    pnap_province_stats: { luanda: makeStats() as unknown as Record<string, unknown> }
  });

  try {
    const baseReturnPayload = {
      provinceId: 'luanda' as ProvinceId,
      establishmentId: 'est-lua-1',
      fullName: 'Cidadão Devolvido E2',
      matricula: 'DEV-E2-01',
      mandateNumber: 'MND-E2-99',
      courtName: 'Tribunal da Comarca de Luanda',
      escortingOfficerName: 'Insp. Mateus Manuel',
      escortingOfficerOrgan: 'SIC Luanda',
      originEntity: 'SIC Luanda',
      directorReturnOrderRef: 'DESP-DIR-2026/015',
      returnReason: 'Competência territorial diversa determinada por despacho formal da Direção.',
      integrityStatus: 'SEM_FERIMENTOS_VISIVEIS' as const
    };

    // 1. Sem operationId -> 400 INVALID_OPERATION_ID
    const missingOpRes = await ctx.post('usr-director', '/api/pnap/admissions/return-origin', baseReturnPayload);
    assert.equal(missingOpRes.status, 400);
    assert.equal(missingOpRes.body.error, 'INVALID_OPERATION_ID');

    // 2. Sem returnReason -> 400 MISSING_RETURN_REASON
    const missingReasonRes = await ctx.post('usr-director', '/api/pnap/admissions/return-origin', {
      ...baseReturnPayload,
      operationId: 'op-ret-no-reason',
      returnReason: '   '
    });
    assert.equal(missingReasonRes.status, 400);
    assert.equal(missingReasonRes.body.error, 'MISSING_RETURN_REASON');

    // 3. DLP bloqueia conteúdo clínico em returnReason / injuryNotes / integrityNotes -> 400 CLINICAL_SECRECY_VIOLATION
    const dlpRetRes = await ctx.post('usr-director', '/api/pnap/admissions/return-origin', {
      ...baseReturnPayload,
      operationId: 'op-ret-dlp-1',
      returnReason: 'Paciente diagnosticado com tuberculose pulmonar ativa e VIH'
    });
    assert.equal(dlpRetRes.status, 400);
    assert.equal(dlpRetRes.body.error, 'CLINICAL_SECRECY_VIOLATION');

    // 4. Perfil sem competência (HEALTH_SPECIALIST) -> 403 FORBIDDEN
    const forbiddenRetRes = await ctx.post('usr-health', '/api/pnap/admissions/return-origin', {
      ...baseReturnPayload,
      operationId: 'op-ret-forb-1'
    });
    assert.equal(forbiddenRetRes.status, 403);
    assert.equal(forbiddenRetRes.body.error, 'FORBIDDEN');

    // 5. Criação válida com SEM_FERIMENTOS_VISIVEIS NÃO fabrica COM_FERIMENTOS / hasVisibleInjuries=true
    const opSemFer = 'op-ret-sem-1';
    const semRes = await ctx.post('usr-director', '/api/pnap/admissions/return-origin', {
      ...baseReturnPayload,
      operationId: opSemFer
    });
    assert.equal(semRes.status, 201);
    const semAdm = semRes.body.admission as AdmissionRecord;
    assert.equal(semAdm.stage, 'DEVOLVIDO_PROCEDENCIA');
    assert.equal(semAdm.integrityCheck?.integrityStatus, 'SEM_FERIMENTOS_VISIVEIS');
    assert.equal(semAdm.integrityCheck?.hasVisibleInjuries, false);
    assert.equal(semAdm.medicalTriage72h, undefined);
    assert.equal(semAdm.urgentCommunications, undefined);

    // 6. Criação válida com COM_FERIMENTOS via header x-operation-id aciona alerta médico imediato + comunicação urgente e redactAdmissionForViewer na resposta
    const opComFer = 'op-ret-com-2';
    const comPayload = {
      ...baseReturnPayload,
      fullName: 'Cidadão Com Lesão E2',
      directorReturnOrderRef: 'DESP-DIR-2026/016',
      integrityStatus: 'COM_FERIMENTOS' as const,
      injuryNotes: 'Escoriação superficial visível no joelho esquerdo à apresentação'
    };
    const admCountBefore = Object.keys(ctx.store.pnap_admissions || {}).length;
    const comRes = await ctx.post('usr-penal', '/api/pnap/admissions/return-origin', comPayload, {
      'x-operation-id': opComFer
    });
    assert.equal(comRes.status, 201);
    const comAdm = comRes.body.admission as AdmissionRecord;
    assert.equal(comAdm.integrityCheck?.integrityStatus, 'COM_FERIMENTOS');
    assert.equal(comAdm.integrityCheck?.hasVisibleInjuries, true);
    assert.equal(comAdm.medicalTriage72h?.immediateRequired, true);
    assert.equal(comAdm.medicalTriage72h?.operationalRiskAlerts, undefined);
    const storedComAdm = ctx.store.pnap_admissions[comAdm.admissionId] as unknown as AdmissionRecord;
    assert.ok(storedComAdm.medicalTriage72h?.operationalRiskAlerts?.length);
    assert.ok(comAdm.urgentCommunications?.some((c) => c.trigger === 'COM_FERIMENTOS'));
    assert.equal(Object.keys(ctx.store.pnap_admissions || {}).length, admCountBefore + 1);

    // Confirma ação de auditoria canónica ADMISSION_RETURNED_TO_ORIGIN (sem regra obsoleta de lesão)
    const auditLogs = Object.values(ctx.store.pnap_audit_logs || {});
    assert.ok(auditLogs.some((l) => l.action === 'ADMISSION_RETURNED_TO_ORIGIN'));

    // 7. Retry idempotente devolve 200 idempotentReplay: true sem duplicar registo
    const comRetry = await ctx.post('usr-penal', '/api/pnap/admissions/return-origin', {
      ...comPayload,
      operationId: opComFer
    });
    assert.equal(comRetry.status, 200);
    assert.equal(comRetry.body.idempotentReplay, true);
    assert.equal((comRetry.body.admission as AdmissionRecord).admissionId, comAdm.admissionId);
    assert.equal(Object.keys(ctx.store.pnap_admissions || {}).length, admCountBefore + 1);

    // 8. Mesmo operationId com returnReason diferente -> 409 OPERATION_ID_CONFLICT
    const comConflict = await ctx.post('usr-penal', '/api/pnap/admissions/return-origin', {
      ...comPayload,
      operationId: opComFer,
      returnReason: 'Motivo totalmente diferente em replay'
    });
    assert.equal(comConflict.status, 409);
    assert.equal(comConflict.body.error, 'OPERATION_ID_CONFLICT');

    // 9. Revalidação RBAC no replay após remoção de permissão de usr-penal -> 403 FORBIDDEN (verifica .allowed!)
    ctx.usersByUid['usr-penal'].assignments.role = 'AUDITOR_INSPECTOR';
    const replayAfterDowngrade = await ctx.post('usr-penal', '/api/pnap/admissions/return-origin', {
      ...comPayload,
      operationId: opComFer
    });
    assert.equal(replayAfterDowngrade.status, 403);
    assert.equal(replayAfterDowngrade.body.error, 'FORBIDDEN');
    ctx.usersByUid['usr-penal'].assignments.role = 'PENAL_CONTROL';

    // 10. Omissão de integrityStatus defaulta para NAO_AVALIADO (nunca fabrica COM_FERIMENTOS)
    const defaultIntegrityRes = await registerOriginReturnAdmissionTransactional(
      ctx.db,
      { user: ctx.usersByUid['usr-director'], ipAddress: '127.0.0.1' },
      {
        operationId: 'op-ret-default-int',
        provinceId: 'luanda',
        establishmentId: 'est-lua-1',
        fullName: 'Cidadão Sem Tri-Estado',
        escortingOfficerName: 'Insp. Mateus',
        directorReturnOrderRef: 'DESP-DIR-2026/017',
        returnReason: 'Ordem formal do diretor por jurisdição diversa.'
      }
    );
    assert.equal(defaultIntegrityRes.admission.integrityCheck?.integrityStatus, 'NAO_AVALIADO');
    assert.equal(defaultIntegrityRes.admission.integrityCheck?.hasVisibleInjuries, false);
  } finally {
    await ctx.close();
  }
});

test('Secção E3 (A8): DLP residual e limites de tamanho em todos os fluxos de entrada e pós-entrada (online e offline)', async () => {
  const { db } = createMemoryFirestore({
    pnap_establishments: { 'est-lua-1': makeRichEstablishment() as unknown as Record<string, unknown> },
    pnap_province_stats: { luanda: makeStats() as unknown as Record<string, unknown> }
  });
  const penalActor = makeActor('PENAL_CONTROL');
  const healthActor = makeActor('HEALTH_SPECIALIST');
  const directorActor = makeActor('ESTABLISHMENT_DIRECTOR');
  const provActor = makeActor('PROVINCIAL_COMMAND');
  const rehabActor = makeActor('REHABILITATION');

  // 1. Admissão online com DLP em fatherName / residenceAddress / intakeProperty.clothingItems
  await assert.rejects(
    () =>
      admitInmateTransactional(
        db,
        penalActor,
        baseValidAdmissionPayload({
          inmateId: 'inm-dlp-a8-1',
          profile: {
            ...baseValidAdmissionPayload().profile,
            matricula: '2026-A8-001',
            biNumber: '004411223LA811',
            idDocumentNumber: '004411223LA811',
            fatherName: 'Pai (recluso com esquizofrenia)'
          }
        })
      ),
    (err: unknown) => err instanceof StateMachineError && err.statusCode === 400 && err.code === 'CLINICAL_SECRECY_VIOLATION'
  );

  // Admissão limpa para testar os estágios pós-entrada online
  const created = await admitInmateTransactional(
    db,
    penalActor,
    baseValidAdmissionPayload({
      inmateId: 'inm-dlp-a8-ok',
      profile: {
        ...baseValidAdmissionPayload().profile,
        matricula: '2026-A8-OK',
        biNumber: '004411223LA812',
        idDocumentNumber: '004411223LA812',
        fatherName: '',
        filiationStatus: 'NAO_DECLARADO'
      }
    })
  );
  const admId = created.admission.admissionId;
  const filPend = created.admission.pendingDocumentations!.find((p) => p.category === 'ADMINISTRATIVO_FILIACAO')!;

  // 2. Pendência com DLP em fatherName
  await assert.rejects(
    () =>
      resolveAdmissionPendencyTransactional(db, penalActor, admId, filPend.pendencyId, {
        fatherName: 'Tratamento com antirretroviral',
        filiationStatus: 'PREENCHIDO'
      }),
    (err: unknown) => err instanceof StateMachineError && err.statusCode === 400 && err.code === 'CLINICAL_SECRECY_VIOLATION'
  );

  // 3. Biometria / espólio com DLP em distinguishingMarks e propertyItems
  await assert.rejects(
    () =>
      collectAdmissionBiometricsPropertyTransactional(db, penalActor, admId, {
        clothingItems: 'Calça ganga',
        personalObjects: 'Relógio',
        mobilePhones: 'Nenhum',
        cashAoa: 0,
        biometricsCaptured: true,
        distinguishingMarks: 'Cicatriz associada a tuberculose pulmonar'
      }),
    (err: unknown) => err instanceof StateMachineError && err.statusCode === 400 && err.code === 'CLINICAL_SECRECY_VIOLATION'
  );
  await collectAdmissionBiometricsPropertyTransactional(db, penalActor, admId, {
    clothingItems: 'Calça ganga',
    personalObjects: 'Relógio',
    mobilePhones: 'Nenhum',
    cashAoa: 0,
    biometricsCaptured: true
  });

  // Prepara triagem e exame 72h limpos para poder homologar
  await assignAdmissionTriageCellOrIsolationTransactional(db, penalActor, admId, {
    mode: 'ASSIGN_CELL',
    allocationType: 'PROVISORIA',
    provisionalLocationLabel: 'Ala Receção'
  });
  await recordAdmissionMedicalExam72hTransactional(db, healthActor, admId, {
    triageOutcome: 'APTO_COMUM',
    clinicalObservations: 'Sem restrições operacionais.'
  });

  // 4. Homologação com DLP em notes / initialOpinionSummary
  await assert.rejects(
    () =>
      homologateAdmissionProcessTransactional(db, directorActor, admId, {
        action: 'HOMOLOGATE',
        initialRegime: 'FECHADO',
        notes: 'Diagnóstico confirmado CID-10 F20'
      }),
    (err: unknown) => err instanceof StateMachineError && err.statusCode === 400 && err.code === 'CLINICAL_SECRECY_VIOLATION'
  );
  await homologateAdmissionProcessTransactional(db, directorActor, admId, {
    action: 'HOMOLOGATE',
    initialRegime: 'FECHADO',
    notes: 'Homologação regular concluída.'
  });

  // 5. Psicologia e Reabilitação (DLP + limite de caracteres)
  await assert.rejects(
    () =>
      recordAdmissionPsychologyOrRehabTransactional(db, healthActor, admId, {
        mode: 'PSYCHOLOGY',
        psychicState: 'ORIENTADO',
        selfHarmRisk: false,
        withdrawalSigns: false,
        psychoticEpisodeSigns: false,
        observations: 'Medicação prescrita: insulina diária para diabetes',
        referredToRehabilitation: true
      }),
    (err: unknown) => err instanceof StateMachineError && err.statusCode === 400 && err.code === 'CLINICAL_SECRECY_VIOLATION'
  );
  await assert.rejects(
    () =>
      recordAdmissionPsychologyOrRehabTransactional(db, rehabActor, admId, {
        mode: 'REHABILITATION',
        familyEnvironment: 'Estável',
        effectiveEducation: 'Ensino Médio',
        workAptitude: 'Carpintaria',
        socioEconomicStatus: 'Médio',
        necessidadesLaborais: 'Paciente com hepatite B crónica',
        observationPavilion30DaysConfirmed: true
      }),
    (err: unknown) => err instanceof StateMachineError && err.statusCode === 400 && err.code === 'CLINICAL_SECRECY_VIOLATION'
  );

  // 6. Ofício ao Juiz (courtConfirmationNotes)
  await assert.rejects(
    () =>
      manageAdmissionCourtOficioTransactional(db, penalActor, admId, {
        action: 'RECORD_RESPONSE',
        courtConfirmationNotes: 'Solicita internamento psiquiátrico por esquizofrenia'
      }),
    (err: unknown) => err instanceof StateMachineError && err.statusCode === 400 && err.code === 'CLINICAL_SECRECY_VIOLATION'
  );

  // 7. Prorrogação e autorização de observação + Acta 30d + Plano Individual (online DLP)
  await assert.rejects(
    () =>
      proposeObservationExtensionTransactional(db, directorActor, admId, {
        diasAdicionais: 10,
        motivo: 'Tratamento clínico de VIH com antirretrovirais'
      }),
    (err: unknown) => err instanceof StateMachineError && err.statusCode === 400 && err.code === 'CLINICAL_SECRECY_VIOLATION'
  );
  await proposeObservationExtensionTransactional(db, directorActor, admId, {
    diasAdicionais: 10,
    motivo: 'Aprofundar avaliação social e familiar de adaptação.'
  });
  await assert.rejects(
    () =>
      authorizeObservationExtensionTransactional(db, provActor, admId, {
        aprovar: true,
        decisaoNotas: 'Confirmar tuberculose multirresistente'
      }),
    (err: unknown) => err instanceof StateMachineError && err.statusCode === 400 && err.code === 'CLINICAL_SECRECY_VIOLATION'
  );
  await assert.rejects(
    () =>
      signObservationConclusionActTransactional(db, directorActor, admId, {
        summaryNotes: 'Quadro confirmado de hepatite C',
        signedBySpecialists: true,
        signedByInmate: true,
        sentToProvincialDirectorate: true
      }),
    (err: unknown) => err instanceof StateMachineError && err.statusCode === 400 && err.code === 'CLINICAL_SECRECY_VIOLATION'
  );
  await assert.rejects(
    () =>
      createAdmissionIndividualPlanTransactional(db, rehabActor, admId, {
        recommendedRegime: 'FECHADO',
        workshopOrWork: 'Marcenaria',
        schoolingGradeOrCourse: 'Alfabetização',
        trainingActivities: 'Curso de informática e psicose aguda',
        leisureOccupation: 'Leitura',
        inmateSignedOrFingerprint: true
      }),
    (err: unknown) => err instanceof StateMachineError && err.statusCode === 400 && err.code === 'CLINICAL_SECRECY_VIOLATION'
  );

  // 8. Paridade offline DLP nos fluxos equivalentes do pnapStore
  const offlineEstId = pnapStore.getEstablishments('luanda')[0]?.establishmentId || 'est-lua-viana';
  const offPenal = makeActor('PENAL_CONTROL', 'luanda', offlineEstId, 'off-a8-penal').user;
  const offDirector = makeActor('ESTABLISHMENT_DIRECTOR', 'luanda', offlineEstId, 'off-a8-dir').user;
  const offRehab = makeActor('REHABILITATION', 'luanda', offlineEstId, 'off-a8-rehab').user;
  const offUnique = Date.now();
  const offCreated = pnapStore.admitInmateOffline(offPenal, {
    provinceId: 'luanda',
    establishmentId: offlineEstId,
    fullName: 'Cidadão Offline A8',
    matricula: `2026-OFF-A8-${offUnique}`,
    biNumber: `0044${String(offUnique).slice(-5)}LA801`,
    idDocumentType: 'BI',
    idDocumentNumber: `0044${String(offUnique).slice(-5)}LA801`,
    dateOfBirth: '1990-02-02',
    gender: 'M',
    admissionModality: 'MANDADO_JUDICIAL_MP',
    mandateNumber: `MND-A8-${offUnique}`,
    mandateIssueDate: '2026-04-10',
    courtName: 'Tribunal Luanda',
    crimeCategory: 'Furto',
    processNumber: `PROC-A8-${offUnique}`
  });
  assert.equal(offCreated.success, true);
  const offAdmId = offCreated.admission!.admissionId;

  const offBioDlp = pnapStore.collectAdmissionBiometricsPropertyOffline(offPenal, offAdmId, {
    clothingItems: 'Camisola contaminada com tuberculose',
    personalObjects: 'Nenhum',
    mobilePhones: 'Nenhum',
    cashAoa: 0,
    biometricsCaptured: true
  });
  assert.equal(offBioDlp.success, false);
  assert.match(offBioDlp.message, /Sigilo Clínico|DLP/i);

  const offRehabDlp = pnapStore.recordAdmissionPsychRehabOffline(offRehab, offAdmId, {
    mode: 'REHABILITATION',
    familyEnvironment: 'Normal',
    effectiveEducation: 'Básico',
    workAptitude: 'Agricultura',
    socioEconomicStatus: 'Médio',
    necessidadesLaborais: 'Evitar esforço por cardiopatia e VIH',
    observationPavilion30DaysConfirmed: true
  });
  assert.equal(offRehabDlp.success, false);
  assert.match(offRehabDlp.message, /Sigilo Clínico|DLP/i);

  const offOficioDlp = pnapStore.manageAdmissionCourtOficioOffline(offPenal, offAdmId, {
    action: 'RECORD_RESPONSE',
    courtConfirmationNotes: 'Diagnóstico psiquiátrico de esquizofrenia'
  });
  assert.equal(offOficioDlp.success, false);
  assert.match(offOficioDlp.message, /Sigilo Clínico|DLP/i);

  const offActDlp = pnapStore.signObservationConclusionActOffline(offDirector, offAdmId, {
    summaryNotes: 'CID-10 B20 declarado na acta',
    signedBySpecialists: true,
    signedByInmate: true,
    sentToProvincialDirectorate: true
  });
  assert.equal(offActDlp.success, false);
  assert.match(offActDlp.message, /Sigilo Clínico|DLP/i);

  const offExtDlp = pnapStore.proposeObservationExtensionOffline(offDirector, offAdmId, {
    diasAdicionais: 10,
    motivo: 'Paciente toma insulina e antirretrovirais'
  });
  assert.equal(offExtDlp.success, false);
  assert.match(offExtDlp.message, /Sigilo Clínico|DLP/i);
});

test('Secção E4 (A7): Paridade offline no precheck RBAC, isolamento de operationId/payloadHash e ciclo explícito PENDING_SYNC -> SYNC_FAILED / SYNCED', () => {
  const offlineEstId = pnapStore.getEstablishments('luanda')[0]?.establishmentId || 'est-lua-viana';
  const userA = makeActor('PENAL_CONTROL', 'luanda', offlineEstId, 'off-a7-userA').user;
  const userB = makeActor('PENAL_CONTROL', 'luanda', offlineEstId, 'off-a7-userB').user;
  const directorA = makeActor('ESTABLISHMENT_DIRECTOR', 'luanda', offlineEstId, 'off-a7-dirA').user;
  const healthUser = makeActor('HEALTH_SPECIALIST', 'luanda', offlineEstId, 'off-a7-health').user;
  const rehabUser = makeActor('REHABILITATION', 'luanda', offlineEstId, 'off-a7-rehab').user;

  const ts = Date.now();
  const opAdm = `op-a7-adm-${ts}`;
  const admInput = {
    operationId: opAdm,
    provinceId: 'luanda' as ProvinceId,
    establishmentId: offlineEstId,
    fullName: 'Cidadão Paridade Offline A7',
    matricula: `2026-A7-${ts}`,
    biNumber: `0077${String(ts).slice(-5)}LA701`,
    idDocumentType: 'BI' as const,
    idDocumentNumber: `0077${String(ts).slice(-5)}LA701`,
    dateOfBirth: '1989-08-19',
    gender: 'M' as const,
    admissionModality: 'MANDADO_JUDICIAL_MP' as const,
    mandateNumber: `MND-A7-${ts}`,
    mandateIssueDate: '2026-04-10',
    courtName: 'Tribunal Provincial de Luanda',
    crimeCategory: 'Burla Qualificada',
    processNumber: `PROC-A7-${ts}`,
    fatherName: '',
    filiationStatus: 'NAO_DECLARADO' as const
  };

  // 1. Formato inválido de operationId bloqueado offline
  const badOpRes = pnapStore.admitInmateOffline(userA, {
    ...admInput,
    operationId: 'op offline com espaco'
  });
  assert.equal(badOpRes.success, false);
  assert.match(badOpRes.message, /operationId/i);

  // 2. Admissão offline grava status explícito PENDING_SYNC e permite precheck por perfil autorizado
  const admOk = pnapStore.admitInmateOffline(userA, admInput);
  assert.equal(admOk.success, true);
  assert.equal(admOk.admission?.syncStatus, 'PENDING_SYNC');
  assert.equal(pnapStore.getOfflineSyncStatus(opAdm), 'PENDING_SYNC');

  // 3. RBAC estrito em precheckInmateOffline: HEALTH_SPECIALIST e REHABILITATION bloqueados com log de auditoria e zero fugas
  const auditLenBeforePrecheck = pnapStore.getAuditLogs().length;
  for (const deniedUser of [healthUser, rehabUser]) {
    const deniedPre = pnapStore.precheckInmateOffline(deniedUser, {
      idDocumentType: 'BI',
      biNumber: admInput.biNumber
    });
    assert.equal(deniedPre.found, false);
    assert.equal(deniedPre.allowOperationalReentry, false);
    assert.ok(deniedPre.blockedReason);
    assert.equal((deniedPre.candidateMatches || []).length, 0);
  }
  const latestAudits = pnapStore.getAuditLogs().slice(0, pnapStore.getAuditLogs().length - auditLenBeforePrecheck);
  assert.ok(latestAudits.some((l) => l.action === 'BLOCKED_PRECHECK_INMATE'));

  // 4. Isolamento entre utilizadores e deteção de conflito no mesmo utilizador
  const replaySameUser = pnapStore.admitInmateOffline(userA, admInput);
  assert.equal(replaySameUser.success, true);
  assert.equal(replaySameUser.idempotentReplay, true);
  assert.equal(replaySameUser.admission?.admissionId, admOk.admission?.admissionId);

  const conflictSameUser = pnapStore.admitInmateOffline(userA, {
    ...admInput,
    crimeCategory: 'Crime Alterado Offline'
  });
  assert.equal(conflictSameUser.success, false);
  assert.equal(conflictSameUser.conflict, true);

  // Outro utilizador (userB) não herda o lock/replay de userA (falha por unicidade de identidade BI/matrícula)
  const crossUserAttempt = pnapStore.admitInmateOffline(userB, admInput);
  assert.equal(crossUserAttempt.success, false);
  assert.equal(crossUserAttempt.idempotentReplay, undefined);

  // 5. Falha de sincronização marca SYNC_FAILED (nunca SYNCED) e confirmação posterior transita para SYNCED
  pnapStore.markOfflineOperationSyncFailed(opAdm, 'HTTP 503 Serviço Indisponível');
  assert.equal(pnapStore.getOfflineSyncStatus(opAdm), 'SYNC_FAILED');
  const failedAdmRef = pnapStore.getAdmissions().find((a) => a.admissionId === admOk.admission!.admissionId);
  assert.equal(failedAdmRef?.syncStatus, 'SYNC_FAILED');
  assert.equal(failedAdmRef?.syncError, 'HTTP 503 Serviço Indisponível');

  pnapStore.markOfflineOperationSynced(opAdm, {
    admissionId: admOk.admission!.admissionId,
    inmateId: admOk.inmate!.inmateId
  });
  assert.equal(pnapStore.getOfflineSyncStatus(opAdm), 'SYNCED');
  const syncedAdmRef = pnapStore.getAdmissions().find((a) => a.admissionId === admOk.admission!.admissionId);
  assert.equal(syncedAdmRef?.syncStatus, 'SYNCED');

  // 6. Pendência offline e return-origin offline com operationId + payloadHash + syncStatus
  const filPend = admOk.admission!.pendingDocumentations!.find((p) => p.category === 'ADMINISTRATIVO_FILIACAO')!;
  const opPend = `op-a7-pend-${ts}`;
  const resPendOff = pnapStore.resolveAdmissionPendencyOffline(userA, admOk.admission!.admissionId, filPend.pendencyId, {
    operationId: opPend,
    fatherName: 'António Offline',
    motherName: 'Teresa Offline',
    filiationStatus: 'PREENCHIDO'
  });
  assert.equal(resPendOff.success, true);
  assert.equal(pnapStore.getOfflineSyncStatus(opPend), 'PENDING_SYNC');

  const resPendReplay = pnapStore.resolveAdmissionPendencyOffline(userA, admOk.admission!.admissionId, filPend.pendencyId, {
    operationId: opPend,
    fatherName: 'António Offline',
    motherName: 'Teresa Offline',
    filiationStatus: 'PREENCHIDO'
  });
  assert.equal(resPendReplay.success, true);
  assert.equal(resPendReplay.idempotentReplay, true);

  const resPendConflict = pnapStore.resolveAdmissionPendencyOffline(userA, admOk.admission!.admissionId, filPend.pendencyId, {
    operationId: opPend,
    fatherName: 'Outro Pai',
    filiationStatus: 'PREENCHIDO'
  });
  assert.equal(resPendConflict.success, false);
  assert.equal(resPendConflict.conflict, true);

  // Return-origin offline: exige returnReason/operationId, respeita integrityStatus e verifica sync lifecycle
  const opRetOff = `op-a7-ret-${ts}`;
  const retMissingReason = pnapStore.registerOriginReturnAdmissionOffline(directorA, {
    operationId: opRetOff,
    provinceId: 'luanda',
    establishmentId: offlineEstId,
    fullName: 'Devolvido Offline A7',
    escortingOfficerName: 'Agente Silva',
    directorReturnOrderRef: 'DESP-OFF-01',
    returnReason: ''
  });
  assert.equal(retMissingReason.success, false);

  const retOffOk = pnapStore.registerOriginReturnAdmissionOffline(directorA, {
    operationId: opRetOff,
    provinceId: 'luanda',
    establishmentId: offlineEstId,
    fullName: 'Devolvido Offline A7',
    escortingOfficerName: 'Agente Silva',
    originEntity: 'Esquadra 5',
    directorReturnOrderRef: 'DESP-OFF-01',
    returnReason: 'Mandado de jurisdição provincial distinta.',
    integrityStatus: 'NAO_AVALIADO'
  });
  assert.equal(retOffOk.success, true);
  assert.equal(retOffOk.admission?.syncStatus, 'PENDING_SYNC');
  assert.equal(retOffOk.admission?.integrityCheck?.integrityStatus, 'NAO_AVALIADO');
  assert.equal(retOffOk.admission?.integrityCheck?.hasVisibleInjuries, false);
  assert.equal(pnapStore.getOfflineSyncStatus(opRetOff), 'PENDING_SYNC');

  const retOffReplay = pnapStore.registerOriginReturnAdmissionOffline(directorA, {
    operationId: opRetOff,
    provinceId: 'luanda',
    establishmentId: offlineEstId,
    fullName: 'Devolvido Offline A7',
    escortingOfficerName: 'Agente Silva',
    originEntity: 'Esquadra 5',
    directorReturnOrderRef: 'DESP-OFF-01',
    returnReason: 'Mandado de jurisdição provincial distinta.',
    integrityStatus: 'NAO_AVALIADO'
  });
  assert.equal(retOffReplay.success, true);
  assert.equal(retOffReplay.idempotentReplay, true);

  const retOffConflict = pnapStore.registerOriginReturnAdmissionOffline(directorA, {
    operationId: opRetOff,
    provinceId: 'luanda',
    establishmentId: offlineEstId,
    fullName: 'Devolvido Offline A7',
    escortingOfficerName: 'Agente Silva',
    originEntity: 'Esquadra 5',
    directorReturnOrderRef: 'DESP-OFF-01',
    returnReason: 'Motivo alterado na segunda tentativa',
    integrityStatus: 'NAO_AVALIADO'
  });
  assert.equal(retOffConflict.success, false);
  assert.equal(retOffConflict.conflict, true);

  // Confirma consistência do hash calculado diretamente
  assert.match(
    buildOriginReturnPayloadHash(directorA.uid, {
      provinceId: 'luanda',
      establishmentId: offlineEstId,
      fullName: 'Devolvido Offline A7',
      escortingOfficerName: 'Agente Silva',
      originEntity: 'Esquadra 5',
      directorReturnOrderRef: 'DESP-OFF-01',
      returnReason: 'Mandado de jurisdição provincial distinta.',
      integrityStatus: 'NAO_AVALIADO'
    }),
    /^[0-9a-f]{64}$/
  );
});

// =========================================================================
// SECÇÃO F: FECHO DE FALHAS CONCRETAS FUR (BI FALLBACK, PRECHECK DIRETO & DLP 72H)
// =========================================================================
test('Secção F1: BI sem biNumber usa idDocumentNumber no lock nacional e rejeita BI sem número válido (transacional + offline)', async () => {
  const est = makeRichEstablishment('luanda', 'est-lua-1');
  const { db, store } = createMemoryFirestore({
    pnap_establishments: { 'est-lua-1': est as unknown as Record<string, unknown> },
    pnap_province_stats: { luanda: makeStats('luanda') as unknown as Record<string, unknown> }
  });
  const penalActor = makeActor('PENAL_CONTROL', 'luanda', 'est-lua-1', 'f1-penal');

  // 1. Rejeita idDocumentType: 'BI' sem número documental válido (400 INVALID_IDENTITY_DOCUMENT) antes de gravar locks
  const emptyBiPayload = baseValidAdmissionPayload({
    inmateId: 'inm-f1-empty-bi',
    profile: {
      matricula: '2026-LUA-F1-01',
      idDocumentType: 'BI',
      idDocumentNumber: '',
      biNumber: 'PENDENTE'
    }
  });
  await assert.rejects(
    () =>
      admitInmateTransactional(db, penalActor, {
        ...emptyBiPayload,
        operationId: 'op-f1-empty-bi'
      }),
    (err: unknown) =>
      err instanceof StateMachineError &&
      err.statusCode === 400 &&
      err.code === 'INVALID_IDENTITY_DOCUMENT'
  );
  assert.equal(Object.keys(store.pnap_identity_locks || {}).length, 0);

  // 2. Aceita idDocumentType: 'BI' com idDocumentNumber preenchido e biNumber vazio, criando lock bi-... e bloqueando duplicado
  const docNumBiPayload = baseValidAdmissionPayload({
    inmateId: 'inm-f1-bi-docnum',
    profile: {
      fullName: 'Mateus Kiala Domingos',
      matricula: '2026-LUA-F1-02',
      idDocumentType: 'BI',
      idDocumentNumber: '009988776LA041',
      biNumber: ''
    }
  });
  const created = await admitInmateTransactional(db, penalActor, {
    ...docNumBiPayload,
    operationId: 'op-f1-bi-docnum-1'
  });
  assert.equal(created.inmate.identityLockKey, 'bi-009988776LA041');
  assert.equal(created.inmate.profile.biNumber, '009988776LA041');

  // Precheck via idDocumentType: 'BI' + idDocumentNumber encontra a FUR
  const preBi = await precheckInmateConsultation(db, penalActor, {
    idDocumentType: 'BI',
    idDocumentNumber: '009988776LA041'
  });
  assert.equal(preBi.found, true);
  assert.equal(preBi.inmate?.inmateId, 'inm-f1-bi-docnum');

  // Tentativa duplicada com o mesmo BI (mesmo noutra matrícula e biNumber preenchido) é bloqueada com 409
  const dupBiPayload = baseValidAdmissionPayload({
    inmateId: 'inm-f1-bi-dup',
    profile: {
      fullName: 'Mateus Kiala Domingos',
      matricula: '2026-LUA-F1-99',
      idDocumentType: 'BI',
      idDocumentNumber: '009988776LA041',
      biNumber: '009988776LA041'
    }
  });
  await assert.rejects(
    () =>
      admitInmateTransactional(db, penalActor, {
        ...dupBiPayload,
        operationId: 'op-f1-bi-dup'
      }),
    (err: unknown) => err instanceof StateMachineError && err.statusCode === 409
  );

  // 3. Paridade offline em pnapStore.admitInmateOffline
  const offEstId = pnapStore.getEstablishments('luanda')[0].establishmentId;
  const offPenal = makeActor('PENAL_CONTROL', 'luanda', offEstId, 'f1-off-penal').user;
  const ts = Date.now();
  const offBiNum = `0088${String(ts).slice(-5)}LA041`;
  const offCreated = pnapStore.admitInmateOffline(offPenal, {
    operationId: `op-f1-off-${ts}`,
    provinceId: 'luanda',
    establishmentId: offEstId,
    fullName: 'Sebastião Offline BI',
    matricula: `2026-OFF-F1-${ts}`,
    biNumber: '',
    idDocumentType: 'BI',
    idDocumentNumber: offBiNum,
    dateOfBirth: '1991-03-10',
    gender: 'M',
    admissionModality: 'MANDADO_JUDICIAL_MP',
    mandateNumber: `MND-F1-${ts}`,
    mandateIssueDate: '2026-04-10',
    courtName: 'Tribunal de Luanda',
    processNumber: `PROC-F1-${ts}`,
    crimeCategory: 'Furto simples',
    fatherName: '',
    motherName: '',
    neighborhood: '',
    emergencyContact: { name: '', relationship: '', phone: '' },
    integrityCheck: {
      integrityStatus: 'SEM_FERIMENTOS_VISIVEIS',
      escortingOfficerName: 'Agente F1',
      escortingOfficerOrgan: 'SIC'
    }
  });
  assert.equal(offCreated.success, true);
  assert.equal(offCreated.inmate?.profile.biNumber, offBiNum);

  const offDup = pnapStore.admitInmateOffline(offPenal, {
    operationId: `op-f1-off-dup-${ts}`,
    provinceId: 'luanda',
    establishmentId: offEstId,
    fullName: 'Sebastião Offline BI',
    matricula: `2026-OFF-F1-DUP-${ts}`,
    biNumber: offBiNum,
    idDocumentType: 'BI',
    idDocumentNumber: offBiNum,
    dateOfBirth: '1991-03-10',
    gender: 'M',
    admissionModality: 'MANDADO_JUDICIAL_MP',
    mandateNumber: `MND-F1-DUP-${ts}`,
    mandateIssueDate: '2026-04-10',
    courtName: 'Tribunal de Luanda',
    processNumber: `PROC-F1-DUP-${ts}`,
    crimeCategory: 'Furto simples',
    fatherName: '',
    motherName: '',
    neighborhood: '',
    emergencyContact: { name: '', relationship: '', phone: '' },
    integrityCheck: {
      integrityStatus: 'SEM_FERIMENTOS_VISIVEIS',
      escortingOfficerName: 'Agente F1',
      escortingOfficerOrgan: 'SIC'
    }
  });
  assert.equal(offDup.success, false);
});

test('Secção F2: precheckInmateConsultation direto e offline aplicam RBAC, DLP, IdDocumentType e redação clínica', async () => {
  const est = makeRichEstablishment('luanda', 'est-lua-1');
  const seedInmate: Record<string, unknown> = {
    inmateId: 'inm-f2-clinical',
    provinceId: 'luanda',
    establishmentId: 'est-lua-1',
    pavilionId: 'pav-rec',
    blockId: 'blk-rec-1',
    cellId: 'cell-rec-01',
    currentStatus: 'ATIVO',
    custodyState: 'ATIVO_NA_UNIDADE',
    profile: {
      inmateId: 'inm-f2-clinical',
      fullName: 'João Clínico Sigiloso',
      matricula: '2026-LUA-F2-CLIN',
      biNumber: '005544332LA041',
      idDocumentType: 'BI',
      idDocumentNumber: '005544332LA041',
      dateOfBirth: '1988-01-20',
      gender: 'M',
      nationality: 'Angolana',
      provinceOfOrigin: 'Luanda',
      fatherName: 'Pedro Sigiloso',
      motherName: 'Ana Sigilosa',
      neighborhood: 'Maianga',
      photoUrl: '',
      emergencyContact: { name: 'Ana', phone: '923000000', relationship: 'Mãe' }
    },
    legal: {
      legalStatus: 'PREVENTIVO',
      crimeCategory: 'Furto',
      penalCodeArticle: 'Art. 393.º CPA',
      processNumber: 'PROC-F2-01',
      prisonTimeEntryDate: '2026-04-01'
    },
    health: {
      bloodType: 'O+',
      chronicDiseases: ['Tuberculose Pulmonar'],
      allergies: [],
      dailyMedication: ['Insulina'],
      mentalHealthStatus: 'Depressão severa',
      lastMedicalCheckup: '2026-04-02',
      dietaryRestrictions: 'Comum'
    },
    admission: {
      admissionId: 'adm-f2-01',
      admissionDate: '2026-04-01',
      courtName: 'Tribunal de Luanda',
      processNumber: 'PROC-F2-01',
      mandateNumber: 'MND-F2-01',
      initialPavilionId: 'pav-rec',
      intakeOfficer: 'Operador F2'
    },
    rehabilitation: { riskLevel: 'BAIXO', vocationalTraining: [], educationEnrolled: false, workAssignment: '' },
    disciplinary: { infractionsCount: 0, sanctionHistory: [] },
    incidents: [],
    postInstitutional: { familyContactActive: false, housingConfirmed: false, vocationalRecommendation: '' },
    documents: [],
    visitors: [],
    visits: [],
    version: 1
  };
  const { db, store } = createMemoryFirestore({
    pnap_establishments: { 'est-lua-1': est as unknown as Record<string, unknown> },
    pnap_inmates: { 'inm-f2-clinical': seedInmate },
    pnap_identity_locks: {
      'bi-005544332LA041': {
        lockKey: 'bi-005544332LA041',
        inmateId: 'inm-f2-clinical',
        matricula: '2026-LUA-F2-CLIN',
        normalizedMatricula: '2026LUAF2CLIN',
        normalizedBiNumber: '005544332LA041',
        fullNameNormalized: 'JOÃO CLÍNICO SIGILOSO',
        activeCustodyState: 'ATIVO_NA_UNIDADE',
        lastUpdated: '2026-04-01T10:00:00Z'
      }
    }
  });

  const penalActor = makeActor('PENAL_CONTROL', 'luanda', 'est-lua-1', 'f2-penal');
  const healthActor = makeActor('HEALTH_SPECIALIST', 'luanda', 'est-lua-1', 'f2-health');
  const gateActor = makeActor('GATE_SECURITY', 'luanda', 'est-lua-1', 'f2-gate');

  // 1. RBAC direto em precheckInmateConsultation bloqueia perfis não autorizados (403 + auditoria)
  for (const denied of [healthActor, gateActor]) {
    await assert.rejects(
      () => precheckInmateConsultation(db, denied, { biNumber: '005544332LA041' }),
      (err: unknown) => err instanceof StateMachineError && err.statusCode === 403 && err.code === 'FORBIDDEN'
    );
  }
  const blockedLogs = Object.values(store.pnap_audit_logs || {}).filter(
    (l) => l.action === 'BLOCKED_PRECHECK_INMATE'
  );
  assert.equal(blockedLogs.length, 2);

  // 2. Validação de idDocumentType e DLP em query de precheckInmateConsultation
  await assert.rejects(
    () =>
      precheckInmateConsultation(db, penalActor, {
        idDocumentType: 'OUTRO_DOCUMENTO' as unknown as 'OUTRO',
        idDocumentNumber: 'DOC-123'
      }),
    (err: unknown) =>
      err instanceof StateMachineError &&
      err.statusCode === 400 &&
      err.code === 'INVALID_IDENTITY_DOCUMENT'
  );
  await assert.rejects(
    () =>
      precheckInmateConsultation(db, penalActor, {
        fullName: 'Suspeito VIH SIDA'
      }),
    (err: unknown) =>
      err instanceof StateMachineError &&
      err.statusCode === 400 &&
      err.code === 'CLINICAL_SECRECY_VIOLATION'
  );

  // 3. Resposta de precheckInmateConsultation redige sigilo clínico para PENAL_CONTROL
  const preRes = await precheckInmateConsultation(db, penalActor, { biNumber: '005544332LA041' });
  assert.equal(preRes.found, true);
  assert.deepEqual(preRes.inmate?.health?.chronicDiseases, []);
  assert.deepEqual(preRes.inmate?.health?.dailyMedication, []);
  assert.equal(preRes.inmate?.health?.bloodType, '[Reservado a Saúde]');

  // 4. Paridade offline em pnapStore.precheckInmateOffline (DLP + idDocumentType + redação clínica)
  const offInvalidDoc = pnapStore.precheckInmateOffline(penalActor.user, {
    idDocumentType: 'OUTRO_DOCUMENTO' as unknown as 'OUTRO',
    idDocumentNumber: 'DOC-123'
  });
  assert.equal(offInvalidDoc.found, false);
  assert.equal(offInvalidDoc.allowOperationalReentry, false);

  const offDlp = pnapStore.precheckInmateOffline(penalActor.user, {
    fullName: 'Paciente com Tuberculose'
  });
  assert.equal(offDlp.found, false);
  assert.equal(offDlp.allowOperationalReentry, false);

  const existingOffInmate = pnapStore.getInmates()[0];
  existingOffInmate.health.chronicDiseases = ['Hepatite B'];
  existingOffInmate.health.dailyMedication = ['Haloperidol'];
  const offExact = pnapStore.precheckInmateOffline(penalActor.user, {
    inmateId: existingOffInmate.inmateId
  });
  assert.equal(offExact.found, true);
  assert.deepEqual(offExact.inmate?.health?.chronicDiseases, []);
  assert.deepEqual(offExact.inmate?.health?.dailyMedication, []);
  assert.equal(offExact.inmate?.health?.bloodType, '[Reservado a Saúde]');
});

test('Secção F3: Exame 72h bloqueia fuga clínica (DLP) para REHABILITATION e preserva escrita clínica para HEALTH_SPECIALIST', async () => {
  const est = makeRichEstablishment('luanda', 'est-lua-1');
  const { db, store } = createMemoryFirestore({
    pnap_establishments: { 'est-lua-1': est as unknown as Record<string, unknown> },
    pnap_province_stats: { luanda: makeStats('luanda') as unknown as Record<string, unknown> }
  });
  const penalActor = makeActor('PENAL_CONTROL', 'luanda', 'est-lua-1', 'f3-penal');
  const rehabActor = makeActor('REHABILITATION', 'luanda', 'est-lua-1', 'f3-rehab');
  const healthActor = makeActor('HEALTH_SPECIALIST', 'luanda', 'est-lua-1', 'f3-health');

  const admRes = await admitInmateTransactional(db, penalActor, {
    ...baseValidAdmissionPayload({
      inmateId: 'inm-f3-72h',
      profile: {
        matricula: '2026-LUA-F3-01',
        biNumber: '003322110LA041',
        idDocumentType: 'BI',
        idDocumentNumber: '003322110LA041'
      }
    }),
    operationId: 'op-f3-adm-1'
  });

  // 1. REHABILITATION não pode gravar diagnóstico/medicação em criminologicalNotes ou initialOpinionSummary
  await assert.rejects(
    () =>
      recordAdmissionMedicalExam72hTransactional(db, rehabActor, admRes.admission.admissionId, {
        riskLevel: 'MEDIO',
        criminologicalNotes: 'Recluso em tratamento com Haloperidol e diagnóstico de psicose.'
      }),
    (err: unknown) =>
      err instanceof StateMachineError &&
      err.statusCode === 400 &&
      err.code === 'CLINICAL_SECRECY_VIOLATION'
  );
  assert.equal(
    (store.pnap_admissions[admRes.admission.admissionId] as unknown as AdmissionRecord)?.medicalTriage72h?.status,
    'PENDENTE'
  );

  // 2. HEALTH_SPECIALIST continua livre para registar dados clínicos reais em health_records
  const healthOk = await recordAdmissionMedicalExam72hTransactional(
    db,
    healthActor,
    admRes.admission.admissionId,
    {
      clinicalDiagnosis: 'Tuberculose em acompanhamento reservado',
      chronicDiseases: ['Tuberculose'],
      prescribedMedication: ['Insulina'],
      triageOutcome: 'APTO_COMUM'
    }
  );
  assert.equal(healthOk.admission.medicalTriage72h?.status, 'CONCLUIDO');
  assert.equal(healthOk.healthRecord?.clinicalDiagnosis, 'Tuberculose em acompanhamento reservado');

  // 3. Paridade offline em pnapStore.recordAdmissionMedicalExam72hOffline
  const offEstId = pnapStore.getEstablishments('luanda')[0].establishmentId;
  const offRehab = makeActor('REHABILITATION', 'luanda', offEstId, 'f3-off-rehab').user;
  const offPenal = makeActor('PENAL_CONTROL', 'luanda', offEstId, 'f3-off-penal').user;
  const ts = Date.now();
  const offAdm = pnapStore.admitInmateOffline(offPenal, {
    operationId: `op-f3-off-${ts}`,
    provinceId: 'luanda',
    establishmentId: offEstId,
    fullName: 'Carlos Offline 72h',
    matricula: `2026-OFF-F3-${ts}`,
    biNumber: `0066${String(ts).slice(-5)}LA041`,
    idDocumentType: 'BI',
    idDocumentNumber: `0066${String(ts).slice(-5)}LA041`,
    dateOfBirth: '1993-07-07',
    gender: 'M',
    admissionModality: 'MANDADO_JUDICIAL_MP',
    mandateNumber: `MND-F3-${ts}`,
    mandateIssueDate: '2026-04-10',
    courtName: 'Tribunal de Luanda',
    processNumber: `PROC-F3-${ts}`,
    crimeCategory: 'Furto simples',
    fatherName: '',
    motherName: '',
    neighborhood: '',
    emergencyContact: { name: '', relationship: '', phone: '' },
    integrityCheck: {
      integrityStatus: 'SEM_FERIMENTOS_VISIVEIS',
      escortingOfficerName: 'Agente F3',
      escortingOfficerOrgan: 'SIC'
    }
  });
  assert.equal(offAdm.success, true);

  const offRehabDlp = pnapStore.recordAdmissionMedicalExam72hOffline(
    offRehab,
    offAdm.admission!.admissionId,
    {
      riskLevel: 'BAIXO',
      initialOpinionSummary: 'Paciente VIH positivo com indicação de antirretrovirais.'
    }
  );
  assert.equal(offRehabDlp.success, false);
  assert.match(offRehabDlp.message, /Sigilo Clínico/i);
});



