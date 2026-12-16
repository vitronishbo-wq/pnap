import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CPA_ANGOLA_2020_CATALOG,
  getCpaArticleByNumber,
  getCpaCatalogStats,
} from '../../data/cpaAngola2020';
import {
  CPA_FAMILY_TO_OPERATIONAL_GROUP,
  findCpaEntryFromFreeText,
  getOperationalCrimeClassification,
  mapCpaFamilyToOperationalGroup,
} from '../penalClassification';
import {
  createEstablishmentBlockPolicy,
  evaluateBlockCrimeCompatibility,
  filterCpaCrimesForBlock,
  getCompatibleDefinitiveBlocksForCrime,
  getSelectableCpaOptions,
  resolveOperationalGroupFromBlock,
} from '../blockAllocation';

test('Módulo 1 mantém integridade (126 VERIFIED / 0 PENDING) e todas as famílias jurídicas mapeiam para Grupos A/B/C', () => {
  const stats = getCpaCatalogStats();
  assert.equal(stats.totalArticles, 126);
  assert.equal(stats.verifiedCount, 126);
  assert.equal(stats.pendingCount, 0);
  assert.deepEqual(stats.pendingArticleNumbers, []);
  assert.ok(stats.selectableImputationCount >= 99);

  for (const entry of CPA_ANGOLA_2020_CATALOG) {
    assert.ok(CPA_FAMILY_TO_OPERATIONAL_GROUP[entry.crimeFamilyCode]);
    const group = mapCpaFamilyToOperationalGroup(entry.crimeFamilyCode);
    if (entry.catalogBlock === 'BLOCO_A_PESSOAS') assert.equal(group, 'GRUPO_A_PESSOAS');
    if (entry.catalogBlock === 'BLOCO_B_PROPRIEDADE') assert.equal(group, 'GRUPO_B_PATRIMONIO');
    if (entry.catalogBlock === 'BLOCO_C_ORDEM_PUBLICA') assert.equal(group, 'GRUPO_C_ORDEM_PUBLICA');
  }
});

test('Bloco A + "Rou" retorna exatamente 0 resultados (lógico e físico)', () => {
  const logicalRes = filterCpaCrimesForBlock('Rou', { block: 'BLOCO_A_PESSOAS' });
  assert.equal(logicalRes.length, 0);

  const physicalRes = filterCpaCrimesForBlock('Rou', {
    block: { blockId: 'est-blk-a1', name: 'Bloco A (Crimes contra Pessoas)' },
  });
  assert.equal(physicalRes.length, 0);
});

test('Bloco A + "Hom" retorna apenas homicídios selecionáveis (normalização acentos/maiúsculas)', () => {
  const res = filterCpaCrimesForBlock('hom', { block: 'BLOCO_A_PESSOAS' });
  const articles = res.map((o) => o.articleNumber);
  assert.deepEqual(articles, [147, 148, 149, 150, 152]);
  assert.ok(res.every((o) => o.operationalGroup === 'GRUPO_A_PESSOAS'));
  assert.ok(res.every((o) => o.entry.selectableAsImputation));
  assert.equal(res[0].displayLabel, 'Homicídio simples — Art. 147.º');

  const accented = filterCpaCrimesForBlock('HOMICIDIO', { block: 'BLOCO_A_PESSOAS' });
  assert.deepEqual(
    accented.map((o) => o.articleNumber),
    [147, 148, 149, 150, 152]
  );
});

test('Bloco B + "Rou" inclui Art. 401.º e Art. 402.º ambos VERIFIED após fecho documental', () => {
  const res = filterCpaCrimesForBlock('Rou', {
    block: { blockId: 'est-blk-b2', name: 'Bloco B (Propriedade / Património)' },
  });
  const art401 = res.find((o) => o.articleNumber === 401);
  const art402 = res.find((o) => o.articleNumber === 402);

  assert.ok(art401);
  assert.equal(art401.isPendingQuarantined, false);
  assert.equal(art401.pendingBadgeText, undefined);

  assert.ok(art402);
  assert.equal(art402.isPendingQuarantined, false);
  assert.equal(art402.pendingBadgeText, undefined);
});

test('Artigos promovidos (296.º, 392.º, 401.º e 406.º) deixam de disparar quarentena [Conferência Pendente]', () => {
  const selectable = getSelectableCpaOptions();

  for (const num of [296, 392, 401, 406]) {
    const matches = selectable.filter((o) => o.articleNumber === num);
    assert.ok(matches.length >= 1, `Art. ${num}.º promovido deve ter opções selecionáveis`);
    for (const opt of matches) {
      assert.equal(opt.isPendingQuarantined, false);
      assert.equal(opt.pendingBadgeText, undefined);
      const evalSame = evaluateBlockCrimeCompatibility({
        block: opt.compatibleDefinitiveBlocks[0],
        selectedOption: opt,
      });
      assert.equal(evalSame.hardBlocked, false);
      assert.equal(evalSame.isPendingQuarantined, false);
      assert.equal(evalSame.pendingNotice, undefined);

      const evalOther = evaluateBlockCrimeCompatibility({
        block: opt.operationalGroup === 'GRUPO_A_PESSOAS' ? 'BLOCO_B_PROPRIEDADE' : 'BLOCO_A_PESSOAS',
        selectedOption: opt,
      });
      assert.equal(evalOther.hardBlocked, false);
      assert.equal(evalOther.status, 'INCOMPATIBILITY_ALERT');
    }
  }
});

test('Regras granulares não selecionáveis (297.º, 296.º n.os 4–6 e 406.º n.º 3) ficam fora do autocomplete; 392.º expõe alíneas a, b, c', () => {
  const selectable = getSelectableCpaOptions();
  assert.equal(selectable.some((o) => o.articleNumber === 297), false);

  const art296Options = selectable.filter((o) => o.articleNumber === 296);
  assert.deepEqual(
    art296Options.map((o) => o.rule?.numberRef),
    ['1', '2', '3']
  );

  const art392Options = selectable.filter((o) => o.articleNumber === 392);
  assert.deepEqual(
    art392Options.map((o) => o.rule?.paragraphRef),
    ['a', 'b', 'c']
  );

  const art406Options = selectable.filter((o) => o.articleNumber === 406);
  assert.deepEqual(
    art406Options.map((o) => o.rule?.numberRef),
    ['1', '2']
  );
});

test('Fluxo bidirecional Crime -> Bloco e segurança não-determinística com política configurável', () => {
  const homOpt = filterCpaCrimesForBlock('147')[0];
  assert.deepEqual(
    getCompatibleDefinitiveBlocksForCrime({ selectedOption: homOpt }),
    ['BLOCO_A_PESSOAS']
  );

  const mismatch = evaluateBlockCrimeCompatibility({
    block: { blockId: 'blk-b1', name: 'Bloco B (Propriedade)' },
    selectedOption: homOpt,
  });
  assert.equal(mismatch.status, 'INCOMPATIBILITY_ALERT');
  assert.equal(mismatch.compatible, false);
  assert.equal(mismatch.hardBlocked, false);
  assert.equal(mismatch.requiresJustificationForException, true);
  assert.deepEqual(mismatch.exceptionReasonsAllowed, [
    'SEGURANCA',
    'VULNERABILIDADE',
    'REGIME',
    'AVALIACAO_TECNICA_INDIVIDUAL',
  ]);

  const customPolicy = createEstablishmentBlockPolicy({
    establishmentId: 'est-custom',
    groupCompatibility: {
      GRUPO_A_PESSOAS: ['BLOCO_A_PESSOAS', 'BLOCO_C_ORDEM_PUBLICA'],
      GRUPO_B_PATRIMONIO: ['BLOCO_B_PROPRIEDADE'],
      GRUPO_C_ORDEM_PUBLICA: ['BLOCO_C_ORDEM_PUBLICA'],
    },
  });
  const customCompat = evaluateBlockCrimeCompatibility({
    block: 'BLOCO_C_ORDEM_PUBLICA',
    selectedOption: homOpt,
    policy: customPolicy,
  });
  assert.equal(customCompat.status, 'COMPATIBLE');
  assert.equal(customCompat.compatible, true);
});

test('Blocos especializados (Sanitário, Triagem, Misto) são neutros e texto livre mantém retrocompatibilidade', () => {
  assert.equal(resolveOperationalGroupFromBlock({ name: 'Bloco A (Internamento Sanitário)' }), null);
  assert.equal(resolveOperationalGroupFromBlock({ name: 'Bloco Triagem (30 dias)' }), null);
  assert.equal(resolveOperationalGroupFromBlock({ name: 'Bloco B (Misto / Reinserção)' }), null);

  const legacyCompat = evaluateBlockCrimeCompatibility({
    block: 'BLOCO_B_PROPRIEDADE',
    freeTextCrime: 'Processo histórico sem artigo CPA catalogado',
    freeTextArticle: 'Legislação Avulsa',
  });
  assert.equal(legacyCompat.status, 'NEUTRAL_SCREENING');
  assert.equal(legacyCompat.compatible, true);
  assert.equal(legacyCompat.hardBlocked, false);

  const freeTextArt401 = findCpaEntryFromFreeText('Roubo', 'Art. 401.º CPA');
  assert.equal(freeTextArt401?.articleNumber, 401);
  const art147 = getCpaArticleByNumber(147);
  assert.ok(art147);
  assert.equal(getOperationalCrimeClassification(art147).defaultDefinitiveBlock, 'BLOCO_A_PESSOAS');
});
