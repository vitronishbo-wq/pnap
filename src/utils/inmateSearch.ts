import type {
  ArchiveCategoryId,
  CustodyState,
  Inmate,
  LegalStatus,
  MatchConfidenceLevel,
  NationalInmateIndexItem,
  PrecheckCandidateMatch,
  ProvinceId
} from '../types/pnap';

export type SearchCategory =
  | 'all'
  | 'name'
  | 'matricula'
  | 'bi'
  | 'parent'
  | 'phone'
  | 'neighborhood'
  | 'province'
  | 'crime'
  | 'pavilion'
  | 'process'
  | 'visitor';

export type SearchCustodyScope =
  | 'ALL'
  | 'ACTIVE'
  | 'ACTIVE_IN_UNIT'
  | 'EXTERNAL_ESCORT_OUT'
  | 'LIBERTADO'
  | 'EVADIDO'
  | 'PASSE_EXTRAPENAL'
  | 'RESTORABLE'
  | 'PREVENTIVO';

export function isPassOverdue(passDueAt?: string, nowIso?: string): boolean {
  if (!passDueAt) return false;
  const dueMs = new Date(passDueAt).getTime();
  if (Number.isNaN(dueMs)) return false;
  const refMs = nowIso ? new Date(nowIso).getTime() : Date.now();
  return dueMs < refMs;
}

export function normalizeSearchText(value?: string | null): string {
  if (!value) return '';
  return String(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s/_-]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeCompactCode(value?: string | null): string {
  return normalizeSearchText(value).replace(/[\s/_-]+/g, '');
}

export function tokenizeSearchQuery(query: string): string[] {
  const norm = normalizeSearchText(query);
  if (!norm) return [];
  return norm.split(' ').filter(Boolean);
}

export function resolveIndexCustodyState(item: NationalInmateIndexItem): CustodyState {
  if (item.custodyState) return item.custodyState;
  switch (item.custodyStatus) {
    case 'TRANSFERIDO':
      return 'EM_TRANSITO_TRANSFERENCIA';
    case 'LIBERTADO':
      return 'LIBERTADO';
    case 'EVADIDO':
      return 'EVADIDO';
    case 'FALECIDO':
      return 'FALECIDO';
    default:
      return 'ATIVO_NA_UNIDADE';
  }
}

export function matchesCustodyScope(
  item: NationalInmateIndexItem,
  scope: SearchCustodyScope = 'ALL'
): boolean {
  if (scope === 'ALL') return true;
  const state = resolveIndexCustodyState(item);
  if (scope === 'ACTIVE_IN_UNIT') {
    return state === 'ATIVO_NA_UNIDADE';
  }
  if (scope === 'EXTERNAL_ESCORT_OUT') {
    return (
      state === 'EM_DILIGENCIA_EXTERNA' ||
      state === 'HOSPITALIZADO_EXTERNO' ||
      state === 'EM_ATIVIDADE_PRODUTIVA_EXTERNA'
    );
  }
  if (scope === 'ACTIVE') {
    return (
      state === 'ATIVO_NA_UNIDADE' ||
      state === 'EM_DILIGENCIA_EXTERNA' ||
      state === 'HOSPITALIZADO_EXTERNO' ||
      state === 'EM_ATIVIDADE_PRODUTIVA_EXTERNA' ||
      state === 'EM_PASSE_EXTRAPENAL'
    );
  }
  if (scope === 'LIBERTADO') {
    return state === 'LIBERTADO';
  }
  if (scope === 'EVADIDO') {
    return state === 'EVADIDO';
  }
  if (scope === 'PASSE_EXTRAPENAL') {
    return state === 'EM_PASSE_EXTRAPENAL' || state === 'NAO_RETORNADO_PASSE';
  }
  if (scope === 'RESTORABLE') {
    return (
      state === 'LIBERTADO' ||
      state === 'EVADIDO' ||
      state === 'EM_PASSE_EXTRAPENAL' ||
      state === 'NAO_RETORNADO_PASSE' ||
      state === 'EM_TRANSITO_TRANSFERENCIA'
    );
  }
  if (scope === 'PREVENTIVO') {
    const isPresent =
      state === 'ATIVO_NA_UNIDADE' ||
      state === 'EM_DILIGENCIA_EXTERNA' ||
      state === 'HOSPITALIZADO_EXTERNO' ||
      state === 'EM_ATIVIDADE_PRODUTIVA_EXTERNA' ||
      state === 'EM_PASSE_EXTRAPENAL';
    return (
      isPresent &&
      (item.legalStatus === 'DETIDO' ||
        item.legalStatus === 'PREVENTIVO' ||
        item.legalStatus === 'RECORRENTE')
    );
  }
  return true;
}

export function buildVisitorKeywords(inmate: Inmate): string {
  const parts: string[] = [];
  if (inmate.profile.emergencyContact?.name) {
    parts.push(inmate.profile.emergencyContact.name);
  }
  if (inmate.profile.emergencyContact?.phone) {
    parts.push(inmate.profile.emergencyContact.phone);
  }
  (inmate.visitors || []).forEach((v) => {
    if (v.fullName) parts.push(v.fullName);
    if (v.biNumber) parts.push(v.biNumber);
    if (v.phone) parts.push(v.phone);
  });
  return Array.from(new Set(parts.map((p) => p.trim()).filter(Boolean)))
    .join(' · ')
    .slice(0, 600);
}

export function buildIndexSearchText(item: Partial<NationalInmateIndexItem>): string {
  const rawFields = [
    item.matricula,
    item.fullName,
    item.alias,
    item.biNumber,
    item.idDocumentNumber,
    item.idDocumentType,
    item.processNumber,
    item.parentName,
    item.emergencyContactName,
    item.emergencyPhone,
    item.neighborhood,
    item.provinceId,
    item.provinceName,
    item.establishmentId,
    item.establishmentName,
    item.pavilionName,
    item.cellCode,
    item.crimeCategory,
    item.penalCodeArticle,
    item.visitorKeywords
  ];
  return normalizeSearchText(rawFields.filter(Boolean).join(' ')).slice(0, 1500);
}

export function inmateToNationalIndexItem(
  inmate: Inmate,
  estName?: string,
  provinceName?: string
): NationalInmateIndexItem {
  const visitorKeywords = buildVisitorKeywords(inmate);
  const item: NationalInmateIndexItem = {
    inmateId: inmate.inmateId,
    matricula: inmate.profile.matricula,
    fullName: inmate.profile.fullName,
    alias: inmate.profile.alias,
    biNumber: inmate.profile.biNumber,
    ...(inmate.profile.idDocumentType ? { idDocumentType: inmate.profile.idDocumentType } : {}),
    ...(inmate.profile.idDocumentNumber
      ? { idDocumentNumber: inmate.profile.idDocumentNumber }
      : {}),
    ...(inmate.profile.ageVerificationStatus
      ? { ageVerificationStatus: inmate.profile.ageVerificationStatus }
      : {}),
    ...(inmate.profile.menor18 !== undefined ? { menor18: inmate.profile.menor18 } : {}),
    ...(inmate.physicalPlacementStatus || inmate.admission?.physicalPlacementStatus
      ? {
          physicalPlacementStatus:
            inmate.physicalPlacementStatus || inmate.admission?.physicalPlacementStatus
        }
      : {}),
    provinceId: inmate.provinceId,
    provinceName: provinceName || inmate.provinceId.toUpperCase(),
    establishmentId: inmate.establishmentId,
    establishmentName: estName || inmate.establishmentId,
    pavilionId: inmate.pavilionId,
    pavilionName: inmate.pavilionId,
    blockId: inmate.blockId,
    cellId: inmate.cellId,
    cellCode: inmate.cellId,
    processNumber: inmate.admission?.processNumber || '',
    legalStatus: inmate.legal.legalStatus,
    crimeCategory: inmate.legal.crimeCategory,
    penalCodeArticle: inmate.legal.penalCodeArticle,
    parentName: [inmate.profile.fatherName, inmate.profile.motherName]
      .filter((n) => n && n !== 'Não declarado' && n !== 'Não declarada' && n !== 'Desconhecido')
      .join(' / '),
    emergencyContactName: inmate.profile.emergencyContact?.name || '',
    emergencyPhone: inmate.profile.emergencyContact?.phone || '',
    neighborhood: inmate.profile.neighborhood || '',
    photoUrl: inmate.profile.photoUrl || '',
    lastUpdated: inmate.updatedAt || new Date().toISOString(),
    custodyStatus: inmate.currentStatus,
    custodyState: inmate.custodyState,
    version: inmate.version,
    visitorKeywords,
    ...(inmate.lastExitModality ? { lastExitModality: inmate.lastExitModality } : {}),
    ...(inmate.activePass?.returnDueAt &&
    (inmate.custodyState === 'EM_PASSE_EXTRAPENAL' ||
      inmate.custodyState === 'NAO_RETORNADO_PASSE')
      ? { passDueAt: inmate.activePass.returnDueAt }
      : {}),
    ...(typeof inmate.reentryCount === 'number' ? { reentryCount: inmate.reentryCount } : {}),
    ...(typeof inmate.activeProcessesCount === 'number'
      ? { activeProcessesCount: inmate.activeProcessesCount }
      : {})
  };
  item.searchText = buildIndexSearchText(item);
  return item;
}

function getCategoryFieldTexts(
  item: NationalInmateIndexItem,
  category: SearchCategory
): string[] {
  switch (category) {
    case 'name':
      return [item.fullName, item.alias || ''];
    case 'matricula':
      return [item.matricula];
    case 'bi':
      return [item.biNumber, item.idDocumentNumber || ''];
    case 'parent':
      return [item.parentName, item.emergencyContactName];
    case 'phone':
      return [item.emergencyPhone, item.visitorKeywords || ''];
    case 'neighborhood':
      return [item.neighborhood];
    case 'province':
      return [item.provinceName, item.provinceId];
    case 'crime':
      return [item.crimeCategory, item.penalCodeArticle];
    case 'pavilion':
      return [item.pavilionName, item.cellCode, item.establishmentName, item.establishmentId];
    case 'process':
      return [item.processNumber || ''];
    case 'visitor':
      return [item.visitorKeywords || '', item.emergencyContactName, item.parentName];
    case 'all':
    default:
      return [
        item.matricula,
        item.fullName,
        item.alias || '',
        item.biNumber,
        item.processNumber || '',
        item.parentName,
        item.emergencyContactName,
        item.emergencyPhone,
        item.neighborhood,
        item.provinceName,
        item.provinceId,
        item.establishmentName,
        item.establishmentId,
        item.pavilionName,
        item.cellCode,
        item.crimeCategory,
        item.penalCodeArticle,
        item.visitorKeywords || '',
        item.searchText || ''
      ];
  }
}

export function scoreNationalIndexMatch(
  item: NationalInmateIndexItem,
  tokens: string[],
  rawNormQuery: string,
  category: SearchCategory = 'all'
): number {
  if (tokens.length === 0) return 1;

  const fieldTexts = getCategoryFieldTexts(item, category).map((f) => normalizeSearchText(f));
  const combinedNorm = fieldTexts.join(' ');
  const combinedCompact = combinedNorm.replace(/[\s/_-]+/g, '');

  // Todos os tokens devem existir (AND flexível entre campos)
  for (const tok of tokens) {
    const compactTok = tok.replace(/[\s/_-]+/g, '');
    const matched =
      combinedNorm.includes(tok) ||
      (compactTok.length >= 2 && combinedCompact.includes(compactTok));
    if (!matched) {
      return 0;
    }
  }

  let score = 10;
  const compactQuery = rawNormQuery.replace(/[\s/_-]+/g, '');
  const normMatricula = normalizeSearchText(item.matricula);
  const compactMatricula = normalizeCompactCode(item.matricula);
  const normBi = normalizeSearchText(item.biNumber);
  const compactBi = normalizeCompactCode(item.biNumber);
  const normName = normalizeSearchText(item.fullName);
  const normAlias = normalizeSearchText(item.alias);
  const normProcess = normalizeSearchText(item.processNumber);
  const compactCell = normalizeCompactCode(item.cellCode);

  if (
    (compactBi && compactQuery && compactBi === compactQuery) ||
    (compactMatricula && compactQuery && compactMatricula === compactQuery) ||
    (normProcess && rawNormQuery && normalizeCompactCode(normProcess) === compactQuery)
  ) {
    score += 1000;
  } else if (
    (compactBi && compactQuery && compactBi.startsWith(compactQuery)) ||
    (compactMatricula && compactQuery && compactMatricula.startsWith(compactQuery))
  ) {
    score += 600;
  }

  if (normName.startsWith(rawNormQuery) || (normAlias && normAlias.startsWith(rawNormQuery))) {
    score += 420;
  }

  for (const tok of tokens) {
    const compactTok = tok.replace(/[\s/_-]+/g, '');
    if (normName.includes(tok) || normAlias.includes(tok)) score += 160;
    if (normMatricula.includes(tok) || (compactTok && compactMatricula.includes(compactTok))) {
      score += 180;
    }
    if (normBi.includes(tok) || (compactTok && compactBi.includes(compactTok))) {
      score += 180;
    }
    if (normProcess.includes(tok)) score += 140;
    if (compactCell && compactTok && compactCell.includes(compactTok)) score += 120;
    if (normalizeSearchText(item.emergencyPhone).includes(tok)) score += 110;
    if (
      normalizeSearchText(item.parentName).includes(tok) ||
      normalizeSearchText(item.emergencyContactName).includes(tok) ||
      normalizeSearchText(item.visitorKeywords).includes(tok)
    ) {
      score += 95;
    }
  }

  return score;
}

export function filterAndRankNationalIndex(
  items: NationalInmateIndexItem[],
  options: {
    q?: string;
    category?: SearchCategory;
    custodyScope?: SearchCustodyScope;
    provinceId?: ProvinceId | '' | 'all';
    preferredProvinceId?: ProvinceId;
    limit?: number;
  } = {}
): { total: number; results: NationalInmateIndexItem[] } {
  const category = options.category || 'all';
  const custodyScope = options.custodyScope || 'ALL';
  const rawNormQuery = normalizeSearchText(options.q || '');
  const tokens = tokenizeSearchQuery(options.q || '');
  const limit = Math.max(1, Math.min(100, options.limit || 25));

  const scored: Array<{ item: NationalInmateIndexItem; score: number }> = [];

  for (const item of items) {
    if (
      options.provinceId &&
      options.provinceId !== 'all' &&
      item.provinceId !== options.provinceId
    ) {
      continue;
    }
    if (!matchesCustodyScope(item, custodyScope)) {
      continue;
    }
    const baseScore = scoreNationalIndexMatch(item, tokens, rawNormQuery, category);
    if (baseScore <= 0) continue;

    const provinceBoost =
      options.preferredProvinceId && item.provinceId === options.preferredProvinceId ? 25 : 0;
    scored.push({ item, score: baseScore + provinceBoost });
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.item.fullName.localeCompare(b.item.fullName);
  });

  return {
    total: scored.length,
    results: scored.slice(0, limit).map((s) => s.item)
  };
}

// --- 9 CATEGORIAS COERENTES SOBRE A MESMA BASE NACIONAL DE FUR ---

export const ARCHIVE_CATEGORIES_META: Array<{
  id: ArchiveCategoryId;
  label: string;
  description: string;
}> = [
  { id: 'ALL', label: 'Todos os Arquivos (FUR)', description: 'Base nacional unificada sem duplicação' },
  { id: 'DETIDOS_SOLTOS', label: 'Detidos Soltos', description: 'Preventivos com libertação registada' },
  { id: 'CONDENADOS_SOLTOS', label: 'Condenados Soltos', description: 'Condenados com saída definitiva ou condicional' },
  { id: 'FORAGIDOS', label: 'Evadidos', description: 'Ocorrência de evasão ativa pendente' },
  { id: 'HOSPITALIZADOS', label: 'Hospitalizados', description: 'Internamento hospitalar externo com vaga reservada' },
  { id: 'PASSE_EXTRAPENAL', label: 'Em Licença de Saída', description: 'Autorização temporária ou não regresso de licença de saída' },
  { id: 'ATIVIDADE_PRODUTIVA', label: 'Atividade Produtiva Externa', description: 'Destacamento laboral externo autorizado' },
  { id: 'ACTIVOS', label: 'Ativos na Unidade', description: 'Presentes na unidade ou em diligência' },
  { id: 'TRANSFERENCIA', label: 'Em Transferência / Trânsito', description: 'Guia despachada aguardando receção' },
  { id: 'OBITOS', label: 'Óbitos Confirmados', description: 'Arquivo com encerramento terminal permanente' }
];

export function resolveArchiveCategoryForInmate(inmate: Inmate): Exclude<ArchiveCategoryId, 'ALL'> {
  const custody = inmate.custodyState || (inmate.currentStatus === 'ATIVO' ? 'ATIVO_NA_UNIDADE' : inmate.currentStatus === 'TRANSFERIDO' ? 'EM_TRANSITO_TRANSFERENCIA' : inmate.currentStatus);
  if (custody === 'FALECIDO' || inmate.isTerminalClosure) return 'OBITOS';
  if (custody === 'EM_TRANSITO_TRANSFERENCIA') return 'TRANSFERENCIA';
  if (custody === 'EVADIDO') return 'FORAGIDOS';
  if (custody === 'HOSPITALIZADO_EXTERNO') return 'HOSPITALIZADOS';
  if (custody === 'EM_PASSE_EXTRAPENAL' || custody === 'NAO_RETORNADO_PASSE') return 'PASSE_EXTRAPENAL';
  if (custody === 'EM_ATIVIDADE_PRODUTIVA_EXTERNA') return 'ATIVIDADE_PRODUTIVA';
  if (custody === 'LIBERTADO') {
    const legal = inmate.consolidatedLegalStatus || inmate.legal.legalStatus;
    const isCond =
      legal === 'CONDENADO' ||
      legal === 'TRANSITO_EM_JULGADO' ||
      inmate.lastExitModality === 'CUMPRIMENTO_PENA' ||
      inmate.lastExitModality === 'LIBERDADE_CONDICIONAL' ||
      inmate.lastExitModality === 'INDULTO';
    return isCond ? 'CONDENADOS_SOLTOS' : 'DETIDOS_SOLTOS';
  }
  return 'ACTIVOS';
}

export function matchesArchiveCategory(inmate: Inmate, category: ArchiveCategoryId): boolean {
  if (category === 'ALL') return true;
  return resolveArchiveCategoryForInmate(inmate) === category;
}

export function computeArchiveCategoryCounts(
  inmates: Inmate[]
): Record<ArchiveCategoryId, number> {
  const counts: Record<ArchiveCategoryId, number> = {
    ALL: inmates.length,
    DETIDOS_SOLTOS: 0,
    CONDENADOS_SOLTOS: 0,
    FORAGIDOS: 0,
    HOSPITALIZADOS: 0,
    PASSE_EXTRAPENAL: 0,
    ATIVIDADE_PRODUTIVA: 0,
    ACTIVOS: 0,
    TRANSFERENCIA: 0,
    OBITOS: 0
  };
  for (const inm of inmates) {
    const cat = resolveArchiveCategoryForInmate(inm);
    counts[cat] += 1;
  }
  return counts;
}

// --- CLASSIFICAÇÃO DE CORRESPONDÊNCIA NACIONAL EM 3 NÍVEIS (EXATA / PROVÁVEL / DUVIDOSA) ---

function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const dp: number[] = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = i - 1;
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const temp = dp[j];
      if (a[i - 1] === b[j - 1]) {
        dp[j] = prev;
      } else {
        dp[j] = 1 + Math.min(prev, dp[j], dp[j - 1]);
      }
      prev = temp;
    }
  }
  return dp[b.length];
}

function stringSimilarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const maxLen = Math.max(a.length, b.length);
  if (maxLen === 0) return 0;
  return Math.max(0, 1 - levenshteinDistance(a, b) / maxLen);
}

const NON_MEANINGFUL_BI = new Set([
  'PENDENTE',
  'ND',
  'SBI',
  'SEMBI',
  'NAODECLARADO',
  'SEMNUMERO',
  'UNKNOWN'
]);

function hasValidBi(bi?: string): boolean {
  const c = normalizeCompactCode(bi).toUpperCase();
  return c.length >= 4 && !NON_MEANINGFUL_BI.has(c);
}

export function classifyPrecheckCandidates(
  inmates: Inmate[],
  query: {
    inmateId?: string;
    biNumber?: string;
    idDocumentType?: string;
    idDocumentNumber?: string;
    matricula?: string;
    fullName?: string;
    dateOfBirth?: string;
    fatherName?: string;
    motherName?: string;
    biometricTemplateHash?: string;
  }
): {
  bestConfidence: MatchConfidenceLevel | null;
  requiresHumanValidation: boolean;
  candidates: PrecheckCandidateMatch[];
} {
  const qId = (query.inmateId || '').trim();
  const qAltDocType = (query.idDocumentType || '').trim().toUpperCase();
  const qAltDocNum = hasValidBi(query.idDocumentNumber) ? normalizeCompactCode(query.idDocumentNumber) : '';
  const qBi = hasValidBi(query.biNumber)
    ? normalizeCompactCode(query.biNumber)
    : !qAltDocType || qAltDocType === 'BI'
    ? qAltDocNum
    : '';
  const qMat = normalizeCompactCode(query.matricula);
  const qName = normalizeSearchText(query.fullName);
  const qNameTokens = tokenizeSearchQuery(query.fullName || '');
  const qFather = normalizeSearchText(query.fatherName);
  const qMother = normalizeSearchText(query.motherName);
  const qDob = (query.dateOfBirth || '').trim();
  const qBio = (query.biometricTemplateHash || '').trim().toUpperCase();

  const matches: PrecheckCandidateMatch[] = [];

  for (const inmate of inmates) {
    const reasons: string[] = [];
    let confidence: MatchConfidenceLevel | null = null;
    let score = 0;

    const iAltDocType = (inmate.profile.idDocumentType || 'BI').trim().toUpperCase();
    const iAltDocNum = hasValidBi(inmate.profile.idDocumentNumber)
      ? normalizeCompactCode(inmate.profile.idDocumentNumber)
      : '';
    const iBi = hasValidBi(inmate.profile.biNumber)
      ? normalizeCompactCode(inmate.profile.biNumber)
      : iAltDocType === 'BI'
      ? iAltDocNum
      : '';
    const iMat = normalizeCompactCode(inmate.profile.matricula);
    const iName = normalizeSearchText(inmate.profile.fullName);
    const iFather = normalizeSearchText(inmate.profile.fatherName);
    const iMother = normalizeSearchText(inmate.profile.motherName);
    const iBio = (inmate.biometricRef?.templateHash || '').trim().toUpperCase();

    if (qId && inmate.inmateId === qId) {
      confidence = 'EXATA';
      score = 1000;
      reasons.push('ID permanente da FUR coincidente');
    } else if (qBi && iBi && qBi === iBi) {
      confidence = 'EXATA';
      score = 980;
      reasons.push('BI normalizado exato');
    } else if (
      qAltDocNum &&
      iAltDocNum &&
      qAltDocNum === iAltDocNum &&
      (!qAltDocType || qAltDocType === iAltDocType)
    ) {
      confidence = 'EXATA';
      score = 975;
      reasons.push(`Documento alternativo (${iAltDocType}) exato`);
    } else if (qMat && qMat.length >= 4 && iMat === qMat) {
      confidence = 'EXATA';
      score = 960;
      reasons.push('Matrícula nacional exata');
    } else if (qBio && iBio && qBio === iBio) {
      confidence = 'EXATA';
      score = 970;
      reasons.push('Referência biométrica exata');
    } else if (qName.length >= 3) {
      const nameSim = stringSimilarity(qName, iName);
      const iTokens = tokenizeSearchQuery(inmate.profile.fullName);
      const sharedTokens = qNameTokens.filter((t) =>
        iTokens.some((it) => it === t || stringSimilarity(t, it) >= 0.85)
      );
      const tokenOverlap = qNameTokens.length > 0 ? sharedTokens.length / qNameTokens.length : 0;

      const fatherMatch =
        qFather.length >= 3 && iFather.length >= 3 && stringSimilarity(qFather, iFather) >= 0.78;
      const motherMatch =
        qMother.length >= 3 && iMother.length >= 3 && stringSimilarity(qMother, iMother) >= 0.78;
      const dobMatch = Boolean(qDob && inmate.profile.dateOfBirth && qDob === inmate.profile.dateOfBirth);

      if (qName === iName && (fatherMatch || motherMatch || dobMatch)) {
        confidence = 'PROVAVEL';
        score = 840;
        reasons.push('Nome completo idêntico');
        if (fatherMatch) reasons.push('Filiação paterna compatível');
        if (motherMatch) reasons.push('Filiação materna compatível');
        if (dobMatch) reasons.push('Data de nascimento coincidente');
      } else if (qName === iName && !qBi) {
        confidence = 'DUVIDOSA';
        score = 680;
        reasons.push('Homónimo completo sem BI/matrícula confirmada');
      } else if (nameSim >= 0.84 && (fatherMatch || motherMatch || dobMatch)) {
        confidence = 'PROVAVEL';
        score = Math.round(740 + nameSim * 50);
        reasons.push(`Grafia nominal muito próxima (${Math.round(nameSim * 100)}%)`);
        if (fatherMatch || motherMatch) reasons.push('Filiação compatível');
        if (dobMatch) reasons.push('Data de nascimento coincidente');
      } else if (nameSim >= 0.68 || (tokenOverlap >= 0.6 && sharedTokens.length >= 2)) {
        confidence = 'DUVIDOSA';
        score = Math.round(450 + Math.max(nameSim, tokenOverlap) * 150);
        reasons.push(`Semelhança nominal parcial (${Math.round(Math.max(nameSim, tokenOverlap) * 100)}%)`);
        if (fatherMatch || motherMatch) reasons.push('Indício na filiação');
      }
    }

    if (confidence) {
      const custodyState: CustodyState =
        inmate.custodyState ||
        (inmate.currentStatus === 'ATIVO'
          ? 'ATIVO_NA_UNIDADE'
          : inmate.currentStatus === 'TRANSFERIDO'
          ? 'EM_TRANSITO_TRANSFERENCIA'
          : (inmate.currentStatus as CustodyState));
      const consolidatedLegalStatus: LegalStatus =
        inmate.consolidatedLegalStatus || inmate.legal.legalStatus;
      matches.push({
        inmateId: inmate.inmateId,
        matricula: inmate.profile.matricula,
        fullName: inmate.profile.fullName,
        biNumber: inmate.profile.biNumber,
        fatherName: inmate.profile.fatherName,
        motherName: inmate.profile.motherName,
        dateOfBirth: inmate.profile.dateOfBirth,
        provinceId: inmate.provinceId,
        establishmentId: inmate.establishmentId,
        photoUrl: inmate.profile.photoUrl,
        custodyState,
        consolidatedLegalStatus,
        confidence,
        score,
        matchedReasons: reasons
      });
    }
  }

  matches.sort((a, b) => b.score - a.score);
  const top = matches[0] || null;
  const bestConfidence = top ? top.confidence : null;
  const requiresHumanValidation = Boolean(
    top && (top.confidence === 'DUVIDOSA' || top.confidence === 'PROVAVEL')
  );

  return {
    bestConfidence,
    requiresHumanValidation,
    candidates: matches.slice(0, 8)
  };
}
