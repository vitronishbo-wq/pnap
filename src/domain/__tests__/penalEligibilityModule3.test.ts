import test from 'node:test';
import assert from 'node:assert/strict';
import { getCpaCatalogStats } from '../../data/cpaAngola2020';
import {
  classifyCrimeForParoleEligibility,
  evaluateProcessParoleEligibility,
  evaluateRevokedParoleEffect,
  evaluateSuccessiveParoleEligibility,
} from '../penalEligibility';

test('Art. 59.º, n.os 1 e 2: 1/2 da pena, piso mínimo de 6 meses e separação estrita calculatedEligibility vs requiresJudicialGrant', () => {
  // Pena <= 6 meses não comporta LC
  const shortSentence = evaluateProcessParoleEligibility(
    {
      articleNumber: 392,
      startDate: '2025-01-01',
      penaAnos: 0,
      penaMeses: 6,
      consentimentoReclusoLc: true,
    },
    '2025-05-01'
  );
  assert.equal(shortSentence.calculatedEligibility.earliestEligibleFraction, 'NAO_APLICA');
  assert.equal(shortSentence.calculatedEligibility.activeRuleApplied, 'PENA_ATE_6M_NAO_APLICA');
  assert.equal(shortSentence.calculatedEligibility.isTechnicallyEligible, false);
  assert.equal(shortSentence.requiresJudicialGrant, true);

  // Pena de 10 meses: 1/2 (~5m) é ajustado para o piso mínimo obrigatório de 6 meses
  const tenMonths = evaluateProcessParoleEligibility(
    {
      articleNumber: 392,
      startDate: '2025-01-01',
      penaAnos: 0,
      penaMeses: 10,
      consentimentoReclusoLc: true,
    },
    '2025-07-05'
  );
  assert.equal(tenMonths.calculatedEligibility.earliestEligibleFraction, '1/2');
  assert.equal(tenMonths.milestones.dateHalf, tenMonths.floor6mDate);
  assert.equal(tenMonths.calculatedEligibility.floor6MonthsMet, true);
  assert.equal(tenMonths.calculatedEligibility.isTechnicallyEligible, true);
  assert.equal(tenMonths.requiresJudicialGrant, true);

  // Pena de 4 anos atingida a 1/2 mas SEM consentimento do condenado (Art. 59.º, n.º 1)
  const noConsent = evaluateProcessParoleEligibility(
    {
      articleNumber: 392,
      startDate: '2024-01-01',
      penaAnos: 4,
      penaMeses: 0,
      consentimentoReclusoLc: false,
    },
    '2026-02-01'
  );
  assert.equal(noConsent.calculatedEligibility.earliestEligibleFraction, '1/2');
  assert.equal(noConsent.calculatedEligibility.temporalThresholdReached, true);
  assert.equal(noConsent.calculatedEligibility.consentRegistered, false);
  assert.equal(noConsent.calculatedEligibility.isTechnicallyEligible, false);
  assert.match(noConsent.calculatedEligibility.blockedReason || '', /Art\. 59\.º, n\.º 1/);
  assert.equal(noConsent.requiresJudicialGrant, true);
});

test('Art. 59.º, n.º 3: 2/3 dispensa a alínea b) do n.º 2 quando mantida prognose favorável', () => {
  const res = evaluateProcessParoleEligibility(
    {
      articleNumber: 393, // Furto qualificado (Bloco B)
      startDate: '2023-01-01',
      penaAnos: 3,
      penaMeses: 0,
      consentimentoReclusoLc: true,
      prognoseFavoravel: true,
      defesaOrdemPazSocialCompativel: false, // Falha al. b) aos 1/2
    },
    '2025-02-01' // > 2 anos (2/3 de 3 anos)
  );
  assert.equal(res.requiresTwoThirdsByArt59_4, false);
  assert.equal(res.calculatedEligibility.earliestEligibleFraction, '2/3');
  assert.equal(res.calculatedEligibility.activeRuleApplied, 'ART_59_3_DOIS_TERCOS_PROGNOSIS');
  assert.equal(res.calculatedEligibility.isTechnicallyEligible, true);
});

test('Art. 59.º, n.º 4: 2/3 obrigatório APENAS quando pena > 5 anos E crime contra as pessoas/perigo comum; reincidente é auxiliar', () => {
  // Homicídio simples (Art. 147.º - crime contra pessoas) com EXATAMENTE 5 anos -> NÃO dispara Art. 59.º, n.º 4
  const exact5YearsPersons = evaluateProcessParoleEligibility(
    {
      articleNumber: 147,
      startDate: '2023-01-01',
      penaAnos: 5,
      penaMeses: 0,
      reincidente: true, // Parâmetro auxiliar de prognose, não dispara Art. 59.º, n.º 4
      consentimentoReclusoLc: true,
    },
    '2025-08-01'
  );
  assert.equal(exact5YearsPersons.penaSuperior5Anos, false);
  assert.equal(exact5YearsPersons.requiresTwoThirdsByArt59_4, false);
  assert.equal(exact5YearsPersons.milestones.halfAllowed, true);
  assert.equal(exact5YearsPersons.calculatedEligibility.earliestEligibleFraction, '1/2');
  assert.equal(exact5YearsPersons.auxiliaryPrognosisFactors.reincidente, true);
  assert.ok(
    exact5YearsPersons.warnings.some((w) => w.code === 'AUXILIARY_REINCIDENTE_PROGNOSIS')
  );

  // Homicídio simples (Art. 147.º) com 6 anos (> 5 anos) -> DISPARA Art. 59.º, n.º 4 e exclui 1/2
  const over5YearsPersons = evaluateProcessParoleEligibility(
    {
      articleNumber: 147,
      startDate: '2022-01-01',
      penaAnos: 6,
      penaMeses: 0,
      consentimentoReclusoLc: true,
    },
    '2026-03-01'
  );
  assert.equal(over5YearsPersons.penaSuperior5Anos, true);
  assert.equal(over5YearsPersons.requiresTwoThirdsByArt59_4, true);
  assert.equal(over5YearsPersons.milestones.halfAllowed, false);
  assert.equal(over5YearsPersons.milestones.dateHalf, null);
  assert.equal(over5YearsPersons.milestones.twoThirdsRule, 'ART_59_4_OBRIGATORIO');
  assert.equal(
    over5YearsPersons.calculatedEligibility.activeRuleApplied,
    'ART_59_4_DOIS_TERCOS_CRIME_PESSOAS_OU_PERIGO_GT_5A'
  );
  assert.equal(over5YearsPersons.calculatedEligibility.earliestEligibleFraction, '2/3');

  // Furto qualificado (Art. 393.º - Bloco B, património) com 6 anos (> 5 anos) -> NÃO é crime contra pessoas/perigo comum
  const over5YearsProperty = evaluateProcessParoleEligibility(
    {
      articleNumber: 393,
      startDate: '2022-01-01',
      penaAnos: 6,
      penaMeses: 0,
      consentimentoReclusoLc: true,
    },
    '2025-03-01'
  );
  assert.equal(over5YearsProperty.penaSuperior5Anos, true);
  assert.equal(over5YearsProperty.requiresTwoThirdsByArt59_4, false);
  assert.equal(over5YearsProperty.milestones.halfAllowed, true);
  assert.equal(over5YearsProperty.calculatedEligibility.earliestEligibleFraction, '1/2');
});

test('Art. 59.º, n.º 5 e Art. 60.º, n.os 3 e 4: 5/6 (> 6 anos), execução sucessiva, bloqueio por fruição prévia e exclusão pós-revogação', () => {
  // Pena individual > 6 anos sem fruição prévia -> 5/6 permitido e aviso de conferência literal complementar
  const over6Ind = evaluateProcessParoleEligibility(
    {
      articleNumber: 393,
      startDate: '2020-01-01',
      penaAnos: 8,
      penaMeses: 0,
      consentimentoReclusoLc: true,
    },
    '2025-09-01'
  );
  assert.equal(over6Ind.penaSuperior6Anos, true);
  assert.equal(over6Ind.milestones.fiveSixthsAllowed, true);
  assert.ok(over6Ind.milestones.dateFiveSixths);
  assert.ok(over6Ind.warnings.some((w) => w.code === 'ART_59_5_PENDING_LITERAL_CLAUSE'));

  // Pena individual > 6 anos COM fruição prévia -> 5/6 bloqueado (Art. 60.º, n.º 3)
  const over6Prior = evaluateProcessParoleEligibility(
    {
      articleNumber: 393,
      startDate: '2020-01-01',
      penaAnos: 8,
      penaMeses: 0,
      jaBeneficiouLcAntes: true,
      consentimentoReclusoLc: true,
    },
    '2025-09-01'
  );
  assert.equal(over6Prior.milestones.fiveSixthsAllowed, false);
  assert.equal(over6Prior.milestones.dateFiveSixths, null);
  assert.match(over6Prior.milestones.fiveSixthsBlockedReason || '', /Art\. 60\.º, n\.º 3/);

  // Execução sucessiva (Art. 60.º): 4 anos (património) + 6 anos (pessoas -> 2/3 no Art. 60.º, n.º 1, al. b), soma = 10 anos > 6a -> teto 5/6
  const succOk = evaluateSuccessiveParoleEligibility(
    [
      {
        processId: 'p1',
        articleNumber: 393,
        startDate: '2020-01-01',
        penaAnos: 4,
        penaMeses: 0,
        consentimentoReclusoLc: true,
      },
      {
        processId: 'p2',
        articleNumber: 147,
        startDate: '2021-01-01',
        penaAnos: 6,
        penaMeses: 0,
        consentimentoReclusoLc: true,
      },
    ],
    '2028-06-01'
  );
  assert.equal(succOk.isSuccessive, true);
  assert.equal(succOk.successiveRegimeApplicable, true);
  assert.equal(succOk.steps[0].stopReason, 'INTERRUPCAO_1_2_ART_60_1_A');
  assert.equal(succOk.steps[1].stopReason, 'INTERRUPCAO_2_3_ART_60_1_B');
  assert.equal(succOk.sumExceeds6Years, true);
  assert.equal(succOk.fiveSixthsCapAllowed, true);
  assert.ok(succOk.fiveSixthsCapDate);
  assert.equal(succOk.requiresJudicialGrant, true);

  // Execução sucessiva bloqueada nos 5/6 se já aproveitou de LC antes (Art. 60.º, n.º 3)
  const succPriorBlocked = evaluateSuccessiveParoleEligibility(
    [
      {
        processId: 'p1',
        articleNumber: 393,
        startDate: '2020-01-01',
        penaAnos: 4,
        penaMeses: 0,
        jaBeneficiouLcAntes: true,
        consentimentoReclusoLc: true,
      },
      {
        processId: 'p2',
        articleNumber: 393,
        startDate: '2021-01-01',
        penaAnos: 4,
        penaMeses: 0,
        consentimentoReclusoLc: true,
      },
    ],
    '2026-10-01'
  );
  assert.equal(succPriorBlocked.fiveSixthsCapAllowed, false);
  assert.equal(succPriorBlocked.fiveSixthsCapDate, null);
  assert.match(succPriorBlocked.fiveSixthsCapBlockedReason || '', /Art\. 60\.º, n\.º 3/);

  // Execução sucessiva EXCLUÍDA quando resulta de revogação (Art. 60.º, n.º 4 e Art. 62.º)
  const succRevokedExcluded = evaluateSuccessiveParoleEligibility(
    [
      {
        processId: 'p1',
        articleNumber: 393,
        startDate: '2020-01-01',
        penaAnos: 4,
        penaMeses: 0,
        execucaoResultaDeRevogacaoLc: true,
      },
      {
        processId: 'p2',
        articleNumber: 393,
        startDate: '2022-01-01',
        penaAnos: 4,
        penaMeses: 0,
      },
    ],
    '2026-10-01'
  );
  assert.equal(succRevokedExcluded.successiveRegimeApplicable, false);
  assert.equal(succRevokedExcluded.blockedByArt60_4, true);
  assert.equal(
    succRevokedExcluded.calculatedEligibility.activeRuleApplied,
    'ART_60_4_EXCLUIDA_POS_REVOGACAO'
  );
  assert.match(succRevokedExcluded.blockedByArt60_4Reason || '', /Art\. 62\.º CPA/);
});

test('Art. 62.º CPA (e nunca Art. 64.º): revogação não desconta tempo passado em liberdade condicional', () => {
  const rev = evaluateRevokedParoleEffect({
    startDate: '2020-01-01',
    penaAnos: 4,
    penaMeses: 0,
    paroleExitDate: '2022-01-01', // ~731 dias cumpridos
    paroleRevokedAt: '2022-07-01', // 181 dias fora em LC que não contam
  });
  assert.equal(rev.legalBasis, 'Art. 62.º CPA e Art. 60.º, n.º 4 CPA');
  assert.equal(rev.daysOutOnParoleNotCounted, 181);
  assert.equal(rev.blocksFiveSixthsByPriorParole, true);
  assert.equal(rev.blocksSuccessiveExecutionByArt60_4, true);
  assert.ok(rev.remainingDaysToServe > 700);
  assert.match(rev.summaryNote, /Art\. 62\.º CPA/);
  assert.equal(/Art\. 64\.º/.test(rev.summaryNote), false);
});

test('Art. 63.º, n.º 1 CPA: Arts. 148.º, 149.º, 150.º e 192.º bloqueiam elegibilidade diretamente via cpaAngola2020.ts', () => {
  for (const article of [148, 149, 150, 192]) {
    const ev = evaluateProcessParoleEligibility(
      {
        articleNumber: article,
        startDate: '2020-01-01',
        penaAnos: 12,
        penaMeses: 0,
        consentimentoReclusoLc: true,
        crimeInadmissivelLcManual: false, // Mesmo com conflito manual, Art. 63.º n.º 1 prevalece
      },
      '2030-01-01'
    );
    assert.equal(ev.crimeClassification.inadmissibleArt63, true);
    assert.equal(ev.crimeClassification.inadmissibilityStatus, 'INADMISSIBLE_ART_63');
    assert.equal(ev.calculatedEligibility.earliestEligibleFraction, 'VEDADA_ART_63');
    assert.equal(ev.calculatedEligibility.activeRuleApplied, 'ART_63_INADMISSIVEL');
    assert.equal(ev.calculatedEligibility.isTechnicallyEligible, false);
    assert.equal(ev.requiresJudicialGrant, true);
    assert.ok(ev.warnings.some((w) => w.code === 'MANUAL_FLAG_CONFLICT'));
  }
});

test('Alerta etário obrigatório (Arts. 182.º, 183.º e 194.º–199.º) sem bloqueio cego e bloqueio quando vitimaMenor14Anos = true', () => {
  const art183NoCheck = evaluateProcessParoleEligibility(
    {
      articleNumber: 183, // Agressão sexual com penetração
      startDate: '2021-01-01',
      penaAnos: 8,
      penaMeses: 0,
      consentimentoReclusoLc: true,
    },
    '2027-01-01'
  );
  assert.equal(art183NoCheck.crimeClassification.requiresAgeVerificationUnder14, true);
  assert.equal(
    art183NoCheck.crimeClassification.inadmissibilityStatus,
    'REQUIRES_FACTUAL_OR_LITERAL_CHECK'
  );
  assert.equal(art183NoCheck.crimeClassification.inadmissibleArt63, false);
  assert.ok(art183NoCheck.warnings.some((w) => w.code === 'AGE_VERIFICATION_UNDER_14'));
  assert.equal(art183NoCheck.calculatedEligibility.earliestEligibleFraction, '2/3');

  const art183Under14 = evaluateProcessParoleEligibility(
    {
      articleNumber: 183,
      vitimaMenor14Anos: true,
      startDate: '2021-01-01',
      penaAnos: 8,
      penaMeses: 0,
      consentimentoReclusoLc: true,
    },
    '2027-01-01'
  );
  assert.equal(art183Under14.crimeClassification.inadmissibleArt63, true);
  assert.equal(art183Under14.calculatedEligibility.earliestEligibleFraction, 'VEDADA_ART_63');
  assert.equal(art183Under14.calculatedEligibility.isTechnicallyEligible, false);
});

test('Catálogo fechado (126/126 VERIFIED — 296.º e 401.º promovidos) e Art. 297.º sem pena apurada', () => {
  const stats = getCpaCatalogStats();
  assert.equal(stats.verifiedCount, 126);
  assert.equal(stats.pendingCount, 0);

  for (const verifiedArt of [296, 401]) {
    const cls = classifyCrimeForParoleEligibility({ articleNumber: verifiedArt });
    assert.equal(cls.isPendingQuarantined, false);
    assert.equal(cls.inadmissibleArt63, false);
    assert.equal(cls.warnings.some((w) => w.code === 'CPA_ARTICLE_PENDING'), false);
  }

  const art297SemPena = classifyCrimeForParoleEligibility({ articleNumber: 297 });
  assert.equal(art297SemPena.inadmissibleArt63, false);
  assert.equal(art297SemPena.requiresPendingConference, true);
  assert.equal(art297SemPena.inadmissibilityStatus, 'REQUIRES_FACTUAL_OR_LITERAL_CHECK');
  assert.ok(art297SemPena.warnings.some((w) => w.code === 'ART_297_SPECIAL_LAW'));
});

test('Art. 63.º, n.º 2, als. a) e b): Art. 331.º (vida vs. integridade) e Art. 310.º (alta traição vs. preparação)', () => {
  // al. a) Art. 331.º com confirmação factual de atentado à VIDA -> bloqueia LC
  const art331VidaFlag = evaluateProcessParoleEligibility(
    {
      crimeText: 'Atentado contra altas entidades do Estado',
      penalArticleText: 'Art. 331.º CPA',
      art331AtentadoVida: true,
      startDate: '2020-01-01',
      penaAnos: 10,
      penaMeses: 0,
      consentimentoReclusoLc: true,
    },
    '2028-01-01'
  );
  assert.equal(art331VidaFlag.crimeClassification.isOutOfCatalog, true);
  assert.equal(art331VidaFlag.crimeClassification.inadmissibleArt63, true);
  assert.equal(art331VidaFlag.crimeClassification.inadmissibilityStatus, 'INADMISSIBLE_ART_63');
  assert.equal(art331VidaFlag.calculatedEligibility.earliestEligibleFraction, 'VEDADA_ART_63');
  assert.equal(art331VidaFlag.calculatedEligibility.isTechnicallyEligible, false);
  assert.equal(art331VidaFlag.requiresJudicialGrant, true);

  // al. a) Art. 331.º sem distinguir vida vs. integridade -> emite alerta factual sem bloqueio automático
  const art331Ambiguo = classifyCrimeForParoleEligibility({
    crimeText: 'Atentado contra o Presidente da República',
    penalArticleText: 'Art. 331.º CPA',
    penaAplicadaAnos: 10,
  });
  assert.equal(art331Ambiguo.inadmissibleArt63, false);
  assert.equal(art331Ambiguo.inadmissibilityStatus, 'REQUIRES_FACTUAL_OR_LITERAL_CHECK');
  assert.ok(art331Ambiguo.warnings.some((w) => w.code === 'ART_63_2_FACTUAL_OR_THRESHOLD_CHECK'));

  // al. a) Art. 331.º confirmado como ofensa à integridade física -> NÃO bloqueia LC
  const art331Integridade = classifyCrimeForParoleEligibility({
    crimeText: 'Atentado contra entidade soberana',
    penalArticleText: 'Art. 331.º CPA',
    art331AtentadoVida: false,
    penaAplicadaAnos: 9,
  });
  assert.equal(art331Integridade.inadmissibleArt63, false);
  assert.equal(art331Integridade.inadmissibilityStatus, 'ADMISSIBLE');

  // al. b) Art. 310.º Alta traição -> bloqueio automático independente do limiar de pena
  const art310AltaTraicao = evaluateProcessParoleEligibility(
    {
      crimeText: 'Alta traição contra a segurança do Estado',
      penalArticleText: 'Art. 310.º CPA',
      crimeContraSegurancaEstadoManual: true,
      startDate: '2020-01-01',
      penaAnos: 10,
      penaMeses: 0,
      consentimentoReclusoLc: true,
    },
    '2028-01-01'
  );
  assert.equal(art310AltaTraicao.crimeClassification.isOutOfCatalog, true);
  assert.equal(art310AltaTraicao.crimeClassification.inadmissibleArt63, true);
  assert.equal(art310AltaTraicao.crimeClassification.inadmissibilityStatus, 'INADMISSIBLE_ART_63');
  assert.equal(art310AltaTraicao.calculatedEligibility.earliestEligibleFraction, 'VEDADA_ART_63');
  assert.equal(art310AltaTraicao.requiresJudicialGrant, true);

  // Preparação de alta traição (Arts. 311.º–313.º) NÃO é alta traição do Art. 310.º
  const art312Prep = classifyCrimeForParoleEligibility({
    crimeText: 'Preparação de alta traição',
    penalArticleText: 'Art. 312.º CPA',
    penaAplicadaAnos: 5,
  });
  assert.equal(art312Prep.inadmissibleArt63, false);
});

test('Art. 63.º, n.º 2, als. c)–f): limiares de pena aplicada, requisito factual da al. e)/al. d) e proteção de cúmulo jurídico', () => {
  // al. c) Terrorismo (Art. 297.º / Lei 19/17): >= 8 anos bloqueia; < 8 anos não bloqueia; cúmulo não bloqueia automaticamente
  const terr8Anos = evaluateProcessParoleEligibility(
    {
      articleNumber: 297,
      startDate: '2020-01-01',
      penaAnos: 8,
      penaMeses: 0,
      consentimentoReclusoLc: true,
    },
    '2026-06-01'
  );
  assert.equal(terr8Anos.crimeClassification.inadmissibleArt63, true);
  assert.equal(terr8Anos.crimeClassification.inadmissibilityStatus, 'INADMISSIBLE_ART_63');
  assert.equal(terr8Anos.calculatedEligibility.earliestEligibleFraction, 'VEDADA_ART_63');

  const terr6Anos = evaluateProcessParoleEligibility(
    {
      articleNumber: 297,
      startDate: '2020-01-01',
      penaAnos: 6,
      penaMeses: 0,
      consentimentoReclusoLc: true,
    },
    '2024-06-01'
  );
  assert.equal(terr6Anos.crimeClassification.inadmissibleArt63, false);
  assert.equal(terr6Anos.calculatedEligibility.earliestEligibleFraction, '1/2');
  assert.ok(terr6Anos.warnings.some((w) => w.code === 'ART_297_SPECIAL_LAW'));

  const terrCumulo12Anos = classifyCrimeForParoleEligibility({
    articleNumber: 297,
    penaAplicadaAnos: 12,
    penaEmCumuloJuridico: true,
  });
  assert.equal(terrCumulo12Anos.inadmissibleArt63, false);
  assert.equal(terrCumulo12Anos.inadmissibilityStatus, 'REQUIRES_FACTUAL_OR_LITERAL_CHECK');

  // al. d) Rebelião armada (Art. 329.º, n.º 2): armada + >= 15 anos bloqueia; armada + 12a ou simples não bloqueia
  const rebArmada15 = classifyCrimeForParoleEligibility({
    penalArticleText: 'Art. 329.º, n.º 2 CPA',
    crimeText: 'Rebelião armada',
    art329RebeliaoArmada: true,
    penaAplicadaAnos: 15,
  });
  assert.equal(rebArmada15.isOutOfCatalog, true);
  assert.equal(rebArmada15.inadmissibleArt63, true);
  assert.equal(rebArmada15.inadmissibilityStatus, 'INADMISSIBLE_ART_63');

  const rebArmada12 = classifyCrimeForParoleEligibility({
    penalArticleText: 'Art. 329.º, n.º 2 CPA',
    crimeText: 'Rebelião armada',
    art329RebeliaoArmada: true,
    penaAplicadaAnos: 12,
  });
  assert.equal(rebArmada12.inadmissibleArt63, false);

  const rebSimples15 = classifyCrimeForParoleEligibility({
    penalArticleText: 'Art. 329.º, n.º 1 CPA',
    crimeText: 'Rebelião',
    art329RebeliaoArmada: false,
    penaAplicadaAnos: 15,
  });
  assert.equal(rebSimples15.inadmissibleArt63, false);

  // al. e) Sabotagem (Art. 330.º, n.º 2): exige perigo territorial/independência + >= 10 anos
  const sabPerigo10 = classifyCrimeForParoleEligibility({
    penalArticleText: 'Art. 330.º, n.º 2 CPA',
    crimeText: 'Sabotagem',
    art330SabotagemPerigoTerritorialIndependencia: true,
    penaAplicadaAnos: 10,
  });
  assert.equal(sabPerigo10.isOutOfCatalog, true);
  assert.equal(sabPerigo10.inadmissibleArt63, true);
  assert.equal(sabPerigo10.inadmissibilityStatus, 'INADMISSIBLE_ART_63');

  const sabSemPerigoFlag12 = classifyCrimeForParoleEligibility({
    penalArticleText: 'Art. 330.º, n.º 2 CPA',
    crimeText: 'Sabotagem',
    penaAplicadaAnos: 12,
  });
  assert.equal(sabSemPerigoFlag12.inadmissibleArt63, false);
  assert.equal(sabSemPerigoFlag12.inadmissibilityStatus, 'REQUIRES_FACTUAL_OR_LITERAL_CHECK');
  assert.ok(
    sabSemPerigoFlag12.warnings.some((w) => w.code === 'ART_63_2_FACTUAL_OR_THRESHOLD_CHECK')
  );

  const sabPerigo9 = classifyCrimeForParoleEligibility({
    penalArticleText: 'Art. 330.º, n.º 2 CPA',
    crimeText: 'Sabotagem',
    art330SabotagemPerigoTerritorialIndependencia: true,
    penaAplicadaAnos: 9,
  });
  assert.equal(sabPerigo9.inadmissibleArt63, false);

  // al. f) Espionagem (Art. 317.º): >= 16 anos bloqueia (não cúmulo); 15 anos não bloqueia; 18a em cúmulo não bloqueia
  const esp16 = classifyCrimeForParoleEligibility({
    penalArticleText: 'Art. 317.º CPA',
    crimeText: 'Espionagem',
    penaAplicadaAnos: 16,
  });
  assert.equal(esp16.isOutOfCatalog, true);
  assert.equal(esp16.inadmissibleArt63, true);
  assert.equal(esp16.inadmissibilityStatus, 'INADMISSIBLE_ART_63');

  const esp15 = classifyCrimeForParoleEligibility({
    penalArticleText: 'Art. 317.º CPA',
    crimeText: 'Espionagem',
    penaAplicadaAnos: 15,
  });
  assert.equal(esp15.inadmissibleArt63, false);

  const esp18Cumulo = classifyCrimeForParoleEligibility({
    penalArticleText: 'Art. 317.º CPA',
    crimeText: 'Espionagem',
    penaAplicadaAnos: 18,
    penaEmCumuloJuridico: true,
  });
  assert.equal(esp18Cumulo.inadmissibleArt63, false);
  assert.equal(esp18Cumulo.inadmissibilityStatus, 'REQUIRES_FACTUAL_OR_LITERAL_CHECK');
});

