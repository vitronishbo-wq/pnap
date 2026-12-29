import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  getFirebaseAdminEnvStatus,
  getFirebaseAdminServices,
  isFirebaseEmulatorConfigured,
  resetCachedFirebaseAdminServicesForTests
} from '../firebaseAdmin';

const ROOT_DIR = path.resolve(import.meta.dirname, '../..');

function readRootJson<T>(relPath: string): T {
  const fullPath = path.join(ROOT_DIR, relPath);
  return JSON.parse(fs.readFileSync(fullPath, 'utf8')) as T;
}

function readRootText(relPath: string): string {
  return fs.readFileSync(path.join(ROOT_DIR, relPath), 'utf8');
}

test('Fase C.1: firebase.emulator.json configura Firestore nomeado, Rules, 5 Índices e Emulators Auth/Firestore sem alterar firebase.json', () => {
  const prodFirebase = readRootJson<{
    firestore: { database: string; rules: string; indexes: string };
  }>('firebase.json');
  const emuConfig = readRootJson<{
    firestore: { database: string; rules: string; indexes: string };
    emulators: {
      auth: { host: string; port: number };
      firestore: { host: string; port: number };
      ui: { enabled: boolean };
      singleProjectMode: boolean;
    };
  }>('firebase.emulator.json');

  assert.equal(emuConfig.firestore.database, prodFirebase.firestore.database);
  assert.equal(emuConfig.firestore.rules, 'firestore.rules');
  assert.equal(emuConfig.firestore.indexes, 'firestore.indexes.json');
  assert.equal(emuConfig.emulators.auth.host, '127.0.0.1');
  assert.equal(emuConfig.emulators.auth.port, 9099);
  assert.equal(emuConfig.emulators.firestore.host, '127.0.0.1');
  assert.equal(emuConfig.emulators.firestore.port, 8080);
  assert.equal(emuConfig.emulators.singleProjectMode, true);

  const indexes = readRootJson<{ indexes: Array<{ collectionGroup: string }> }>('firestore.indexes.json');
  const collections = indexes.indexes.map((i) => i.collectionGroup).sort();
  assert.deepEqual(collections, [
    'pnap_admissions',
    'pnap_agenda_acks',
    'pnap_audit_logs',
    'pnap_inmates',
    'pnap_national_inmate_index'
  ]);
});

test('Fase C.2: server/firebaseAdmin.ts é fail-closed sem credenciais e só aceita Emulator fora de NODE_ENV=production', () => {
  const prevNodeEnv = process.env.NODE_ENV;
  const prevFsEmu = process.env.FIRESTORE_EMULATOR_HOST;
  const prevProj = process.env.FIREBASE_PROJECT_ID;
  const prevEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const prevKey = process.env.FIREBASE_PRIVATE_KEY;
  const prevSa = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;

  try {
    delete process.env.FIRESTORE_EMULATOR_HOST;
    delete process.env.FIREBASE_PROJECT_ID;
    delete process.env.FIREBASE_CLIENT_EMAIL;
    delete process.env.FIREBASE_PRIVATE_KEY;
    delete process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    process.env.NODE_ENV = 'test';
    resetCachedFirebaseAdminServicesForTests();

    assert.equal(isFirebaseEmulatorConfigured(), false);
    assert.equal(getFirebaseAdminEnvStatus().configured, false);
    assert.throws(() => getFirebaseAdminServices(), /FIREBASE_ADMIN_NOT_CONFIGURED/);

    // Em NODE_ENV=production, mesmo com FIRESTORE_EMULATOR_HOST definido, permanece fail-closed
    process.env.NODE_ENV = 'production';
    process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080';
    resetCachedFirebaseAdminServicesForTests();
    assert.equal(isFirebaseEmulatorConfigured(), false);
    assert.equal(getFirebaseAdminEnvStatus().configured, false);
    assert.throws(() => getFirebaseAdminServices(), /FIREBASE_ADMIN_NOT_CONFIGURED/);

    // Em ambiente não produtivo com FIRESTORE_EMULATOR_HOST, inicializa em modo Emulator
    process.env.NODE_ENV = 'test';
    process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080';
    resetCachedFirebaseAdminServicesForTests();
    assert.equal(isFirebaseEmulatorConfigured(), true);
    const emuStatus = getFirebaseAdminEnvStatus();
    assert.equal(emuStatus.configured, true);
    assert.equal(emuStatus.emulatorMode, true);
  } finally {
    resetCachedFirebaseAdminServicesForTests();
    if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNodeEnv;
    if (prevFsEmu === undefined) delete process.env.FIRESTORE_EMULATOR_HOST;
    else process.env.FIRESTORE_EMULATOR_HOST = prevFsEmu;
    if (prevProj === undefined) delete process.env.FIREBASE_PROJECT_ID;
    else process.env.FIREBASE_PROJECT_ID = prevProj;
    if (prevEmail === undefined) delete process.env.FIREBASE_CLIENT_EMAIL;
    else process.env.FIREBASE_CLIENT_EMAIL = prevEmail;
    if (prevKey === undefined) delete process.env.FIREBASE_PRIVATE_KEY;
    else process.env.FIREBASE_PRIVATE_KEY = prevKey;
    if (prevSa === undefined) delete process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    else process.env.FIREBASE_SERVICE_ACCOUNT_JSON = prevSa;
  }
});

test('Fase D.1: .github/workflows/deploy.yml alinha todos os gates obrigatórios, Emulator CI e deploy de rules+indexes', () => {
  const workflow = readRootText('.github/workflows/deploy.yml');

  const requiredGates = [
    'bun install --frozen-lockfile',
    'npx eslint firestore.rules',
    'npx tsc --noEmit',
    'bun test',
    'bun audit',
    'bun run build',
    'bun run build:render',
    'actions/setup-java@v4',
    'bash scripts/run-firebase-emulator-tests.sh',
    'firestore:rules,firestore:indexes',
    '"firebaseAdmin":true',
    'VITE_ENABLE_EVALUATION_MODE',
    'VITE_USE_FIREBASE_EMULATOR'
  ];

  for (const gate of requiredGates) {
    assert.equal(workflow.includes(gate), true, `Workflow CI/CD deve conter: ${gate}`);
  }
});

test('Fase D.2: .env.example e scripts/run-firebase-emulator-tests.sh mantêm fail-closed sem segredos', () => {
  const envExample = readRootText('.env.example');
  assert.equal(envExample.includes('VITE_ENABLE_EVALUATION_MODE="false"'), true);
  assert.equal(envExample.includes('VITE_USE_FIREBASE_EMULATOR="false"'), true);
  assert.equal(envExample.includes('ai-studio-pnapadministraop-4ed3b5c9-d5e9-4068-a657-b2cf6b136980'), true);
  assert.equal(envExample.includes('BEGIN PRIVATE KEY-----\nMII'), false);

  const script = readRootText('scripts/run-firebase-emulator-tests.sh');
  assert.equal(script.includes('BLOCKED — SEM JRE/JDK'), true);
  assert.equal(script.includes('--config firebase.emulator.json'), true);
  assert.equal(script.includes('bun server/emulator/runEmulatorSuite.ts'), true);
});
