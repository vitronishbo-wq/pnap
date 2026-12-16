import test from 'node:test';
import assert from 'node:assert/strict';
import type { Inmate, JudicialProcess } from '../../types/pnap';
import {
  computeRevokedParoleLiquidation,
  computeSentenceLiquidation,
  computeSuccessiveExecutionPlan,
  evaluateInmatePenalDeadlinesSummary
} from '../../utils/penalDeadlinesEngine';
import {
  validateChainReleaseLock,
  validateConditionalParoleEligibilityForExit
} from '../../utils/exitWorkflow';

function makeBaseInmate(overrides: Partial<Inmate> = {}): Inmate {
  return {
    inmateId: 'inm-test-1',
    provinceId: 'luanda',
    establishmentId: 'est-test-1',
    pavilionId: 'pav-1',
    blockId: 'bloco-b',
    cellId: 'cela-1',
    custodyState: 'ATIVO_NA_UNIDADE',
    currentStatus: 'ATIVO',
    consolidatedLegalStatus: 'TRANSITO_EM_JULGADO',
    profile: {
      inmateId: 'inm-test-1',
      fullName: 'Recluso Teste Integração',
      matricula: 'MAT-2026-001',
      dateOfBirth: '1990-05-10',
      gender: 'M',
      nationality: 'Angolana',
      biNumber: '000000000LA000',
      maritalStatus: 'SOLTEIRO',
      fatherName: 'Pai Teste',
      motherName: 'Mãe Teste',
      neighborhood: 'Maianga',
      provinceOfOrigin: 'luanda',
      residenceProvince: 'luanda',
      residenceMunicipality: 'Luanda',
      emergencyContact: {
        name: 'Contacto Teste',
        relationship: 'Familiar',
        phone: '923000000'
      },
      photoUrl: ''
    },
    admission: {
      admissionId: 'adm-1',
      admissionDate: '2022-01-01',
      sentenceCountStartDate: '2022-01-01',
      processNumber: 'PROC-001/2022',
      courtName: 'Tribunal da Comarca de Luanda',
      mandateNumber: 'MND-001/2022',
      custodyReason: 'Execução de pena',
      initialPavilionId: 'pav-1',
      intakeOfficer: 'Oficial Teste'
    },
    legal: {
      legalStatus: 'TRANSITO_EM_JULGADO',
      crimeCategory: 'Furto',
      penalCodeArticle: 'Art. 392.º, al. b) CPA',
      totalSentenceYears: 4,
      totalSentenceMonths: 0,
      timeServedMonths: 24,
      remissionEarnedMonths: 0,
      eligibleParoleDate: '2024-01-01',
      endOfSentenceDate: '2026-01-01'
    },
    health: {
      bloodType: 'O+',
      chronicDiseases: [],
      allergies: [],
      dailyMedication: [],
      mentalHealthStatus: 'Estável',
      lastMedicalCheckup: '2026-01-01',
      dietaryRestrictions: 'Nenhuma'
    },
    rehabilitation: {
      educationLevel: 'Ensino Médio',
      coursesEnrolled: [],
      meritPoints: 10,
      conductClassification: 'BOM'
    },
    disciplinary: {
      infractionsCount: 0,
      sanctionHistory: []
    },
    incidents: [],
    postInstitutional: {
      reintegrationPlanStatus: 'EM_ANALISE',
      familyShelterConfirmed: true,
      vocationalRecommendation: 'Marcenaria'
    },
    documents: [],
    updatedAt: '2026-01-01T00:00:00.000Z',
    updatedBy: 'Sistema',
    ...overrides
  };
}

function makeCondemnedProcess(overrides: Partial<JudicialProcess> = {}): JudicialProcess {
  return {
    processId: 'proc-1',
    inmateId: 'inm-test-1',
    provinceId: 'luanda',
    establishmentId: 'est-test-1',
    processNumber: 'PROC-001/2022',
    courtName: 'Tribunal da Comarca de Luanda',
    crimeCategory: 'Furto',
    penalCodeArticle: 'Art. 392.º, al. b) CPA',
    legalStatus: 'TRANSITO_EM_JULGADO',
    processPhaseStatus: 'CONDENADO_ATIVO',
    totalSentenceYears: 4,
    totalSentenceMonths: 0,
    startDate: '2022-01-01',
    guiaExecucaoRef: 'GUIA-001/2022',
    isActive: true,
    updatedAt: '2026-01-01',
    updatedBy: 'Sistema',
    ...overrides
  };
}

test('Integração CPA: artigo VERIFIED (148.º e 147.º) vs artigo PENDING (401.º / 296.º)', () => {
  // Art. 148.º CPA (VERIFIED) -> Art. 63.º bloqueia LC mesmo sem flag manual
  const liq148 = computeSentenceLiquidation(
    {
      startDate: '2020-01-01',
      penaAnos: 15,
      penaMeses: 0,
      penalArticleText: 'Art. 148.º CPA',
      crimeText: 'Homicídio qualificado em razão dos meios'
    },
    '2028-01-01'
  );
  assert.equal(liq148.legacyTextCrime, false);
  assert.equal(liq148.cpaPendingQuarantine, false);
  assert.equal(liq148.resolvedCpaArticleNumber, 148);
  assert.equal(liq148.lcRuleApplied, 'VEDADA_ART_63');
  assert.equal(liq148.marcoLcAplicavel, 'VEDADA_ART_63');
  assert.equal(liq148.eligibleLcToday, false);
  assert.equal(liq148.requiresJudicialGrant, true);

  // Art. 147.º CPA (VERIFIED) com 6 anos -> Art. 59.º, n.º 4 exige 2/3
  const liq147 = computeSentenceLiquidation(
    {
      startDate: '2021-01-01',
      penaAnos: 6,
      penaMeses: 0,
      penalArticleText: 'Art. 147.º CPA',
      crimeText: 'Homicídio simples'
    },
    '2025-06-01'
  );
  assert.equal(liq147.legacyTextCrime, false);
  assert.equal(liq147.requiresTwoThirdsByArt59_4, true);
  assert.equal(liq147.marcoLcAplicavel, '2/3');
  assert.equal(liq147.dataLc12, null);

  // Art. 401.º CPA (VERIFIED no fecho documental 126/126) -> sem quarentena
  const liq401 = computeSentenceLiquidation(
    {
      startDate: '2022-01-01',
      penaAnos: 4,
      penaMeses: 0,
      penalArticleText: 'Art. 401.º CPA',
      crimeText: 'Roubo'
    },
    '2024-06-01'
  );
  assert.equal(liq401.legacyTextCrime, false);
  assert.equal(liq401.cpaPendingQuarantine, false);
  assert.equal(liq401.resolvedCpaArticleNumber, 401);
  assert.equal(liq401.marcoLcAplicavel, '1/2');
  assert.equal(liq401.eligibleLcToday, true);
  assert.equal(liq401.eligibilityWarnings.some((w) => w.code === 'CPA_ARTICLE_PENDING'), false);
});

test('Retrocompatibilidade obrigatória: processo histórico em texto livre sinaliza legacyTextCrime = true sem quebrar cálculo base', () => {
  const inmate = makeBaseInmate({
    legal: {
      legalStatus: 'TRANSITO_EM_JULGADO',
      crimeCategory: 'Crime histórico de burla documental antiga',
      penalCodeArticle: 'Código Penal Anterior / Legislação Avulsa',
      totalSentenceYears: 4,
      totalSentenceMonths: 0,
      timeServedMonths: 30,
      remissionEarnedMonths: 0,
      eligibleParoleDate: '2024-01-01',
      endOfSentenceDate: '2026-01-01'
    }
  });
  const legacyProc = makeCondemnedProcess({
    crimeCategory: 'Crime histórico de burla documental antiga',
    penalCodeArticle: 'Código Penal Anterior / Legislação Avulsa',
    totalSentenceYears: 4,
    totalSentenceMonths: 0,
    startDate: '2022-01-01',
    consentimentoReclusoLc: true,
    decisaoJudicialLc: { estado: 'CONCEDIDA', despachoRef: 'PROC-LC-2024' }
  });

  const summary = evaluateInmatePenalDeadlinesSummary(inmate, [legacyProc], '2024-06-01');
  assert.equal(summary.legacyTextCrime, true);
  assert.equal(summary.requiresJudicialGrant, true);
  assert.ok(summary.primaryLiquidation);
  assert.equal(summary.primaryLiquidation.legacyTextCrime, true);
  assert.equal(summary.primaryLiquidation.resolvedCpaArticleNumber, null);
  assert.equal(summary.primaryLiquidation.marcoLcAplicavel, '1/2');
  assert.equal(summary.canInstructLc, true);

  const exitCheck = validateConditionalParoleEligibilityForExit(
    inmate,
    [legacyProc],
    '2024-06-01',
    legacyProc.processId
  );
  assert.equal(exitCheck.valid, true);
  assert.equal(exitCheck.legacyTextCrime, true);
  assert.equal(exitCheck.requiresJudicialGrant, true);
});

test('Revogação de LC referencia Art. 62.º CPA (e nunca Art. 64.º) no motor de liquidação, sucessiva e saída', () => {
  const revCalc = computeRevokedParoleLiquidation(
    {
      startDate: '2020-01-01',
      penaAnos: 4,
      penaMeses: 0,
      penalArticleText: 'Art. 392.º, al. b) CPA',
      crimeText: 'Furto'
    },
    '2022-01-01',
    '2022-07-01'
  );
  assert.equal(revCalc.legalBasis, 'Art. 62.º CPA e Art. 60.º, n.º 4 CPA');
  assert.equal(revCalc.daysOutOnParoleNotCounted, 181);
  assert.match(revCalc.evaluation.lcBlockedReason || '', /Art\. 62\.º CPA/);
  assert.equal(/Art\. 64\.º/.test(revCalc.evaluation.lcBlockedReason || ''), false);

  const inmate = makeBaseInmate();
  const revokedProc = makeCondemnedProcess({
    processId: 'proc-rev',
    decisaoJudicialLc: { estado: 'REVOGADA', despachoRef: 'DESP-REV-01' },
    estadoLc: 'REVOGADA',
    paroleDate: '2022-01-01',
    revokedAt: '2022-07-01'
  });
  const secondProc = makeCondemnedProcess({
    processId: 'proc-2',
    processNumber: 'PROC-002/2023',
    startDate: '2023-01-01'
  });

  const succ = computeSuccessiveExecutionPlan([revokedProc, secondProc], inmate, '2025-01-01');
  assert.equal(succ.blockedByArt60_4, true);
  assert.equal(succ.fiveSixthsCapAllowed, false);
  assert.match(succ.blockedByArt60_4Reason || '', /Art\. 62\.º CPA/);

  const summary = evaluateInmatePenalDeadlinesSummary(inmate, [revokedProc], '2025-01-01');
  assert.match(summary.lcBlockReason || '', /Art\. 62\.º CPA/);
  assert.equal(/Art\. 64\.º/.test(summary.lcBlockReason || ''), false);

  const exitCheck = validateConditionalParoleEligibilityForExit(
    inmate,
    [revokedProc],
    '2025-01-01',
    revokedProc.processId
  );
  assert.equal(exitCheck.valid, false);
  assert.equal(exitCheck.requiresJudicialGrant, true);
  assert.match(exitCheck.reason || '', /Art\. 62\.º CPA/);
  assert.equal(/Art\. 64\.º/.test(exitCheck.reason || ''), false);
});

test('exitWorkflow.ts bloqueia saída sem requiresJudicialGrant efetivado (CONCEDIDA) e preserva trava Cadeia-a-Cadeia À Ordem', () => {
  const inmate = makeBaseInmate();
  const procEligibleNoGrant = makeCondemnedProcess({
    processId: 'proc-no-grant',
    startDate: '2022-01-01',
    consentimentoReclusoLc: true,
    decisaoJudicialLc: { estado: 'PENDENTE' }
  });

  // 1. Mesmo com marco atingido e consentimento, sem decisão CONCEDIDA bloqueia por requiresJudicialGrant
  const blockedNoGrant = validateConditionalParoleEligibilityForExit(
    inmate,
    [procEligibleNoGrant],
    '2024-06-01',
    procEligibleNoGrant.processId
  );
  assert.equal(blockedNoGrant.valid, false);
  assert.equal(blockedNoGrant.requiresJudicialGrant, true);
  assert.match(blockedNoGrant.reason || '', /requiresJudicialGrant/);

  // 2. Sem processo condenatório ativo registado também bloqueia (não confia apenas no cálculo abstrato)
  const blockedNoProc = validateConditionalParoleEligibilityForExit(inmate, [], '2024-06-01');
  assert.equal(blockedNoProc.valid, false);
  assert.equal(blockedNoProc.requiresJudicialGrant, true);
  assert.match(blockedNoProc.reason || '', /requiresJudicialGrant/);

  // 3. Com CONCEDIDA + processo À ORDEM ativo paralelo: LC do processo alvo é válida,
  //    mas a trava Cadeia-a-Cadeia mantém custódia física (MANTIDO_OUTRO_PROCESSO)
  const procGranted = makeCondemnedProcess({
    processId: 'proc-granted',
    startDate: '2022-01-01',
    consentimentoReclusoLc: true,
    decisaoJudicialLc: { estado: 'CONCEDIDA', despachoRef: 'ALV-LC-2024' }
  });
  const procAOrdem = makeCondemnedProcess({
    processId: 'proc-a-ordem',
    processNumber: 'PROC-ORD-099/2023',
    processRole: 'A_ORDEM',
    legalStatus: 'PREVENTIVO',
    processPhaseStatus: 'PREVENTIVO_JULGAMENTO',
    medidaCoacao: 'PRISAO_PREVENTIVA',
    detentionTitleRef: 'MAND-PP-099/2023',
    guiaExecucaoRef: undefined
  });

  const lcExitGranted = validateConditionalParoleEligibilityForExit(
    inmate,
    [procGranted, procAOrdem],
    '2024-06-01',
    procGranted.processId
  );
  assert.equal(lcExitGranted.valid, true);
  assert.equal(lcExitGranted.requiresJudicialGrant, true);
  assert.equal(lcExitGranted.aOrdemCustodyHoldCount, 1);

  const chainLock = validateChainReleaseLock([procGranted, procAOrdem], {
    modality: 'LIBERDADE_CONDICIONAL',
    inmateId: inmate.inmateId,
    extinguishProcessId: procGranted.processId,
    warrantIssuerAuthority: 'Tribunal da Comarca de Luanda',
    checklist: {
      warrantSignedAndStamped: true,
      warrantAttachmentRef: 'DOC-ALV-LC-2024',
      warrantTargetProcessId: procGranted.processId,
      warrantTargetInmateId: inmate.inmateId
    },
    referenceDateIso: '2024-06-01'
  });
  assert.equal(chainLock.allowedForProcessExtinction, true);
  assert.equal(chainLock.allowedForFullFreedom, false);
  assert.equal(chainLock.resultingMode, 'MANTIDO_OUTRO_PROCESSO');
  assert.equal(chainLock.aOrdemBlockingProcesses.length, 1);
});

test('Integração Art. 63.º, n.º 2 CPA: propagação da pena aplicada, flags factuais e cúmulo em penalDeadlinesEngine.ts e exitWorkflow.ts', () => {
  const inmate = makeBaseInmate();

  // 1. Terrorismo (Art. 297.º) com 10 anos (>= 8a) -> bloqueio Art. 63.º n.º 2 al. c) mesmo com decisão CONCEDIDA
  const procTerr10 = makeCondemnedProcess({
    processId: 'proc-terr-10',
    crimeCategory: 'Terrorismo',
    penalCodeArticle: 'Art. 297.º CPA',
    totalSentenceYears: 10,
    totalSentenceMonths: 0,
    startDate: '2020-01-01',
    consentimentoReclusoLc: true,
    decisaoJudicialLc: { estado: 'CONCEDIDA', despachoRef: 'DESP-ERR-01' }
  });
  const sumTerr10 = evaluateInmatePenalDeadlinesSummary(inmate, [procTerr10], '2026-06-01');
  assert.equal(sumTerr10.primaryLiquidation?.lcRuleApplied, 'VEDADA_ART_63');
  assert.equal(sumTerr10.canInstructLc, false);

  const exitTerr10 = validateConditionalParoleEligibilityForExit(
    inmate,
    [procTerr10],
    '2026-06-01',
    procTerr10.processId
  );
  assert.equal(exitTerr10.valid, false);
  assert.match(exitTerr10.reason || '', /Art\. 63\.º, n\.º 2, al\. c\)/);

  // 2. Sabotagem (Art. 330.º, n.º 2) com 12 anos SEM flag factual de perigo territorial -> não auto-bloqueia
  const procSabSemFlag = makeCondemnedProcess({
    processId: 'proc-sab-noflag',
    crimeCategory: 'Sabotagem',
    penalCodeArticle: 'Art. 330.º, n.º 2 CPA',
    totalSentenceYears: 12,
    totalSentenceMonths: 0,
    startDate: '2018-01-01',
    consentimentoReclusoLc: true,
    decisaoJudicialLc: { estado: 'CONCEDIDA', despachoRef: 'DESP-SAB-01' }
  });
  const exitSabSemFlag = validateConditionalParoleEligibilityForExit(
    inmate,
    [procSabSemFlag],
    '2026-06-01',
    procSabSemFlag.processId
  );
  assert.equal(exitSabSemFlag.valid, true);

  // Sabotagem COM flag factual art330SabotagemPerigoTerritorialIndependencia = true + 12a -> bloqueia al. e)
  const procSabComFlag = makeCondemnedProcess({
    ...procSabSemFlag,
    processId: 'proc-sab-flag',
    art330SabotagemPerigoTerritorialIndependencia: true
  } as JudicialProcess & { art330SabotagemPerigoTerritorialIndependencia: boolean });
  const exitSabComFlag = validateConditionalParoleEligibilityForExit(
    inmate,
    [procSabComFlag],
    '2026-06-01',
    procSabComFlag.processId
  );
  assert.equal(exitSabComFlag.valid, false);
  assert.match(exitSabComFlag.reason || '', /Art\. 63\.º, n\.º 2, al\. e\)/);

  // 3. Art. 331.º (Atentado à vida vs. integridade) na saída
  const proc331Vida = makeCondemnedProcess({
    processId: 'proc-331-vida',
    crimeCategory: 'Atentado contra altas entidades',
    penalCodeArticle: 'Art. 331.º CPA',
    totalSentenceYears: 10,
    totalSentenceMonths: 0,
    startDate: '2019-01-01',
    consentimentoReclusoLc: true,
    decisaoJudicialLc: { estado: 'CONCEDIDA', despachoRef: 'DESP-331-01' },
    art331AtentadoVida: true
  } as JudicialProcess & { art331AtentadoVida: boolean });
  const exit331Vida = validateConditionalParoleEligibilityForExit(
    inmate,
    [proc331Vida],
    '2026-06-01',
    proc331Vida.processId
  );
  assert.equal(exit331Vida.valid, false);
  assert.match(exit331Vida.reason || '', /Art\. 63\.º, n\.º 2, al\. a\)/);

  // 4. Espionagem (Art. 317.º) com 18 anos em cúmulo jurídico (absorbedProcessIds) -> não auto-bloqueia al. f)
  const procEspCumulo = makeCondemnedProcess({
    processId: 'proc-esp-cumulo',
    crimeCategory: 'Espionagem',
    penalCodeArticle: 'Art. 317.º CPA',
    totalSentenceYears: 18,
    totalSentenceMonths: 0,
    startDate: '2016-01-01',
    absorbedProcessIds: ['proc-abs-99'],
    consentimentoReclusoLc: true,
    decisaoJudicialLc: { estado: 'CONCEDIDA', despachoRef: 'DESP-ESP-01' }
  });
  const sumEspCumulo = evaluateInmatePenalDeadlinesSummary(inmate, [procEspCumulo], '2026-06-01');
  assert.notEqual(sumEspCumulo.primaryLiquidation?.lcRuleApplied, 'VEDADA_ART_63');
  const exitEspCumulo = validateConditionalParoleEligibilityForExit(
    inmate,
    [procEspCumulo],
    '2026-06-01',
    procEspCumulo.processId
  );
  assert.equal(exitEspCumulo.valid, true);
});

