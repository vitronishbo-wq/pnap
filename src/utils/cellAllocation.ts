import type {
  Block,
  Cell,
  EstablishmentProfile,
  Inmate,
  LegalStatus,
  Pavilion
} from '../types/pnap';

export type AllocationValidationResult =
  | {
      ok: true;
      allocationType: 'DEFINITIVA' | 'PROVISORIA';
      pendingDefinitiveCell: boolean;
      pavilionId: string;
      pavilionName: string;
      blockId: string;
      blockName: string;
      cellId: string;
      cellCode: string;
      physicalLocationLabel: string;
      provisionalLocationLabel?: string;
      provisionalReason?: string;
      updatedEst: EstablishmentProfile;
    }
  | {
      ok: false;
      statusCode: number;
      code:
        | 'INCOMPATIBLE_GENDER_ESTABLISHMENT'
        | 'INCOMPATIBLE_GENDER_ALLOCATION'
        | 'INCOMPATIBLE_LEGAL_ALLOCATION'
        | 'CELL_CAPACITY_EXCEEDED'
        | 'SIMULTANEOUS_CELL_OCCUPATION_BLOCKED'
        | 'NO_STRUCTURAL_CELLS_CONFIGURED'
        | 'CELL_NOT_FOUND'
        | 'ESTABLISHMENT_AT_FULL_CAPACITY'
        | 'MISSING_PROVISIONAL_LOCATION';
      message: string;
    };

export function resolveEstablishmentGenderPolicy(
  est: EstablishmentProfile
): 'MASCULINO' | 'FEMININO' | 'MISTO' {
  if (est.genderPolicy) return est.genderPolicy;
  if (/feminin|mulher/i.test(est.name || '')) return 'FEMININO';
  return 'MISTO';
}

export function resolvePavilionGenderScope(
  pav: Pavilion,
  est?: EstablishmentProfile
): 'M' | 'F' | 'MISTO' {
  if (pav.genderScope) return pav.genderScope;
  if (/feminin|mulher/i.test(pav.name || '')) return 'F';
  if (/masculin|homem/i.test(pav.name || '')) return 'M';
  if (est) {
    const estPolicy = resolveEstablishmentGenderPolicy(est);
    if (estPolicy === 'FEMININO') return 'F';
    if (estPolicy === 'MASCULINO') return 'M';
  }
  return 'MISTO';
}

export function resolvePavilionAllowedLegalStatus(
  pav: Pavilion
): 'PREVENTIVO' | 'CONDENADO' | 'MISTO' {
  if (pav.allowedLegalStatus) return pav.allowedLegalStatus;
  if (/preventiv/i.test(pav.name || '')) return 'PREVENTIVO';
  if (/condenad/i.test(pav.name || '')) return 'CONDENADO';
  return 'MISTO';
}

export function isGenderCompatibleWithEstablishment(
  gender: 'M' | 'F',
  est: EstablishmentProfile
): boolean {
  const policy = resolveEstablishmentGenderPolicy(est);
  if (policy === 'FEMININO' && gender === 'M') return false;
  if (policy === 'MASCULINO' && gender === 'F') return false;
  return true;
}

export function isGenderCompatibleWithPavilion(
  gender: 'M' | 'F',
  pav: Pavilion,
  est?: EstablishmentProfile
): boolean {
  const scope = resolvePavilionGenderScope(pav, est);
  if (scope === 'F' && gender === 'M') return false;
  if (scope === 'M' && gender === 'F') return false;
  return true;
}

export function isLegalStatusCompatibleWithPavilion(
  legalStatus: LegalStatus | undefined,
  pav: Pavilion
): boolean {
  if (!legalStatus || legalStatus === 'EXTINTO') return true;
  const rule = resolvePavilionAllowedLegalStatus(pav);
  if (rule === 'MISTO') return true;
  const isPreventive =
    legalStatus === 'DETIDO' || legalStatus === 'PREVENTIVO' || legalStatus === 'RECORRENTE';
  if (rule === 'PREVENTIVO') return isPreventive;
  if (rule === 'CONDENADO') return !isPreventive;
  return true;
}

export function calculateAgeYears(dateOfBirth?: string, referenceDate?: string): number | null {
  if (!dateOfBirth?.trim()) return null;
  const dob = new Date(dateOfBirth);
  if (Number.isNaN(dob.getTime())) return null;
  const ref = referenceDate ? new Date(referenceDate) : new Date();
  let age = ref.getUTCFullYear() - dob.getUTCFullYear();
  const m = ref.getUTCMonth() - dob.getUTCMonth();
  if (m < 0 || (m === 0 && ref.getUTCDate() < dob.getUTCDate())) {
    age -= 1;
  }
  return age >= 0 && age <= 120 ? age : null;
}

export function resolvePavilionAgeScope(
  pav: Pavilion
): 'JOVEM_16_21' | 'ADULTO' | 'MISTO' {
  if (pav.ageScope) return pav.ageScope;
  if (/jovem|juvenil|16[\s-]*21|menor/i.test(pav.name || '')) return 'JOVEM_16_21';
  if (/adult/i.test(pav.name || '')) return 'ADULTO';
  return 'MISTO';
}

export function resolvePavilionRiskScope(
  pav: Pavilion
): 'BAIXO_MEDIO' | 'ALTO_MAXIMO' | 'MISTO' {
  if (pav.riskScope) return pav.riskScope;
  if (/disciplinar|m[áa]xima|alta\s*perigosidade|alto\s*risco/i.test(pav.name || '')) return 'ALTO_MAXIMO';
  if (/aberto|semi[\s-]*aberto|prim[áa]rio|baixo/i.test(pav.name || '')) return 'BAIXO_MEDIO';
  return 'MISTO';
}

export function isAgeCompatibleWithPavilion(
  dateOfBirth: string | undefined,
  pav: Pavilion
): boolean {
  const age = calculateAgeYears(dateOfBirth);
  if (age === null) return true;
  const ageScope = resolvePavilionAgeScope(pav);
  if (ageScope === 'MISTO') return true;
  const isYoung = age >= 16 && age <= 21;
  if (ageScope === 'JOVEM_16_21') return isYoung;
  if (ageScope === 'ADULTO') return age >= 22;
  return true;
}

export function isRiskOrCrimeFamilyCompatibleWithPavilion(
  crimeFamily: string | undefined,
  riskLevel: 'BAIXO' | 'MEDIO' | 'ALTO' | 'MAXIMO' | undefined,
  pav: Pavilion
): boolean {
  const scope = resolvePavilionRiskScope(pav);
  if (scope === 'MISTO') return true;
  const highCrime =
    crimeFamily === 'CRIMINALIDADE_ORGANIZADA' ||
    crimeFamily === 'TRAFICO_ESTUPEFACIENTES';
  const isHighRisk = riskLevel === 'ALTO' || riskLevel === 'MAXIMO' || highCrime;
  if (scope === 'ALTO_MAXIMO') return isHighRisk;
  if (scope === 'BAIXO_MEDIO') return !isHighRisk;
  return true;
}

export interface TriageCellSuggestion {
  pavilionId: string;
  pavilionName: string;
  blockId: string;
  blockName: string;
  cellId: string;
  cellCode: string;
  freeSpots: number;
  capacity: number;
  matchScore: number;
  tags: string[];
}

export function suggestCompatibleTriageCells(
  est: EstablishmentProfile | undefined,
  params: {
    inmateId?: string;
    gender: 'M' | 'F';
    dateOfBirth?: string;
    legalStatus?: LegalStatus;
    crimeFamily?: string;
    riskLevel?: 'BAIXO' | 'MEDIO' | 'ALTO' | 'MAXIMO';
    isForeigner?: boolean;
    isPrimaryOffender?: boolean;
    isPregnant8thMonth?: boolean;
    hasChildUnder3Years?: boolean;
  }
): {
  compatibleCells: TriageCellSuggestion[];
  separationWarnings: string[];
  ageYears: number | null;
  isYoungAdult16To21: boolean;
  recommendedDefinitiveBlock: 'BLOCO_A_PESSOAS' | 'BLOCO_B_PROPRIEDADE' | 'BLOCO_C_ORDEM_PUBLICA';
} {
  const ageYears = calculateAgeYears(params.dateOfBirth);
  const isYoungAdult16To21 = ageYears !== null && ageYears >= 16 && ageYears <= 21;
  const separationWarnings: string[] = [];

  const recommendedDefinitiveBlock =
    params.crimeFamily === 'CONTRA_PESSOAS'
      ? 'BLOCO_A_PESSOAS'
      : params.crimeFamily === 'CONTRA_PATRIMONIO' || params.crimeFamily === 'ECONOMICO_FINANCEIRO'
      ? 'BLOCO_B_PROPRIEDADE'
      : 'BLOCO_C_ORDEM_PUBLICA';

  if (isYoungAdult16To21) {
    separationWarnings.push(`Jovem Adulto (${ageYears} anos · 16–21): separar de adultos (Art. 15.º/16.º).`);
  }
  if (
    params.legalStatus === 'DETIDO' ||
    params.legalStatus === 'PREVENTIVO' ||
    params.legalStatus === 'RECORRENTE'
  ) {
    separationWarnings.push('Detido/Preventivo: separar de condenados.');
  }
  if (params.isPrimaryOffender === true) {
    separationWarnings.push('Primário: separar de reincidentes (Art. 15.º).');
  } else if (params.isPrimaryOffender === false) {
    separationWarnings.push('Reincidente: separar de primários (Art. 15.º).');
  }
  if (params.isForeigner) {
    separationWarnings.push('Estrangeiro: aplicar separação/acompanhamento consular.');
  }
  if (params.gender === 'F' && params.isPregnant8thMonth) {
    separationWarnings.push('Gestante >= 8.º mês: ala reservada obrigatória (Art. 15.º).');
  }
  if (params.gender === 'F' && params.hasChildUnder3Years) {
    separationWarnings.push('Mãe c/ filho <= 3 anos: cela materno-infantil separada (Art. 15.º).');
  }
  if (
    params.crimeFamily === 'CRIMINALIDADE_ORGANIZADA' ||
    params.riskLevel === 'ALTO' ||
    params.riskLevel === 'MAXIMO'
  ) {
    separationWarnings.push('Risco elevado: segurança reforçada.');
  }

  if (!est || !isGenderCompatibleWithEstablishment(params.gender, est)) {
    return {
      compatibleCells: [],
      separationWarnings,
      ageYears,
      isYoungAdult16To21,
      recommendedDefinitiveBlock
    };
  }

  const compatibleCells: TriageCellSuggestion[] = [];
  for (const pav of est.pavilions || []) {
    if (!isGenderCompatibleWithPavilion(params.gender, pav, est)) continue;
    const legalOk = isLegalStatusCompatibleWithPavilion(params.legalStatus, pav);
    if (!legalOk) continue;

    const ageScope = resolvePavilionAgeScope(pav);
    const riskScope = resolvePavilionRiskScope(pav);
    const ageExact = isAgeCompatibleWithPavilion(params.dateOfBirth, pav);
    const riskExact = isRiskOrCrimeFamilyCompatibleWithPavilion(
      params.crimeFamily,
      params.riskLevel,
      pav
    );

    if (isYoungAdult16To21 && ageScope === 'ADULTO') continue;
    if (!isYoungAdult16To21 && ageYears !== null && ageYears >= 22 && ageScope === 'JOVEM_16_21') continue;

    for (const blk of pav.blocks || []) {
      for (const cell of blk.cells || []) {
        const freeSpots = getCellFreeSpots(cell, params.inmateId);
        if (freeSpots <= 0) continue;

        let matchScore = 100;
        const tags: string[] = [
          resolvePavilionGenderScope(pav, est),
          resolvePavilionAllowedLegalStatus(pav)
        ];
        if (ageExact && ageScope !== 'MISTO') {
          matchScore += 30;
          tags.push(ageScope);
        }
        if (riskExact && riskScope !== 'MISTO') {
          matchScore += 20;
          tags.push(riskScope);
        }
        if (/recep|rece[çc][ãa]o|triagem|observ/i.test(pav.name) || /triagem|observ/i.test(blk.name)) {
          matchScore += 30;
          tags.push('RECEPÇÃO 30D');
        }
        if (
          (recommendedDefinitiveBlock === 'BLOCO_A_PESSOAS' && /bloco\s*a|pessoas/i.test(blk.name)) ||
          (recommendedDefinitiveBlock === 'BLOCO_B_PROPRIEDADE' && /bloco\s*b|propriedade|patrim/i.test(blk.name)) ||
          (recommendedDefinitiveBlock === 'BLOCO_C_ORDEM_PUBLICA' && /bloco\s*c|ordem/i.test(blk.name))
        ) {
          matchScore += 15;
        }

        compatibleCells.push({
          pavilionId: pav.pavilionId,
          pavilionName: pav.name,
          blockId: blk.blockId,
          blockName: blk.name,
          cellId: cell.cellId,
          cellCode: cell.code,
          freeSpots,
          capacity: cell.capacity,
          matchScore,
          tags
        });
      }
    }
  }

  compatibleCells.sort((a, b) => b.matchScore - a.matchScore || b.freeSpots - a.freeSpots);
  return {
    compatibleCells,
    separationWarnings,
    ageYears,
    isYoungAdult16To21,
    recommendedDefinitiveBlock
  };
}

export function getCellEffectiveOccupancy(cell: Cell, ignoreInmateId?: string): number {
  const inmateIds = Array.isArray(cell.inmateIds) ? cell.inmateIds : [];
  const rawOccupants = Number(cell.currentOccupants) || 0;
  const baseMax = Math.max(rawOccupants, inmateIds.length);
  if (ignoreInmateId && inmateIds.includes(ignoreInmateId)) {
    return Math.max(0, baseMax - 1);
  }
  return baseMax;
}

export function getCellFreeSpots(cell: Cell, ignoreInmateId?: string): number {
  const cap = Math.max(0, Number(cell.capacity) || 0);
  return Math.max(0, cap - getCellEffectiveOccupancy(cell, ignoreInmateId));
}

export function allocateCellOrProvisional(
  est: EstablishmentProfile,
  params: {
    inmateId: string;
    gender: 'M' | 'F';
    legalStatus?: LegalStatus;
    allocationType?: 'DEFINITIVA' | 'PROVISORIA';
    provisionalLocationLabel?: string;
    provisionalReason?: string;
    preferredPavilionId?: string;
    preferredBlockId?: string;
    preferredCellId?: string;
    blockIfAlreadyOccupyingAnyCell?: boolean;
  }
): AllocationValidationResult {
  const estPolicy = resolveEstablishmentGenderPolicy(est);
  if (!isGenderCompatibleWithEstablishment(params.gender, est)) {
    return {
      ok: false,
      statusCode: 409,
      code: 'INCOMPATIBLE_GENDER_ESTABLISHMENT',
      message: `Incompatibilidade de sexo: ${est.name} possui regime exclusivo ${estPolicy} e não permite internamento de sexo ${params.gender === 'F' ? 'Feminino' : 'Masculino'}.`
    };
  }

  const pavilions = est.pavilions || [];
  const alreadyHoldingCell = pavilions.some((p) =>
    (p.blocks || []).some((b) =>
      (b.cells || []).some((c) => Array.isArray(c.inmateIds) && c.inmateIds.includes(params.inmateId))
    )
  );

  if (alreadyHoldingCell && params.blockIfAlreadyOccupyingAnyCell) {
    return {
      ok: false,
      statusCode: 409,
      code: 'SIMULTANEOUS_CELL_OCCUPATION_BLOCKED',
      message: `Dupla ocupação bloqueada: a FUR ${params.inmateId} já ocupa uma vaga simultânea em ${est.name}.`
    };
  }

  // Limpa eventual referência residual do mesmo inmateId noutra cela (em reentradas/transferências)
  const cleanEstPavilions: Pavilion[] = pavilions.map((p) => ({
    ...p,
    blocks: (p.blocks || []).map((b) => ({
      ...b,
      cells: (b.cells || []).map((c) => {
        const ids = Array.isArray(c.inmateIds) ? c.inmateIds : [];
        if (!ids.includes(params.inmateId)) return { ...c, inmateIds: ids };
        return {
          ...c,
          inmateIds: ids.filter((id) => id !== params.inmateId),
          currentOccupants: Math.max(0, (Number(c.currentOccupants) || 0) - 1)
        };
      })
    }))
  }));

  if (params.allocationType === 'PROVISORIA') {
    const provLoc = (params.provisionalLocationLabel || '').trim();
    if (!provLoc) {
      return {
        ok: false,
        statusCode: 400,
        code: 'MISSING_PROVISIONAL_LOCATION',
        message: 'Informe a localização provisória registada (ex: Camarata de Triagem / Ala de Entrada).'
      };
    }
    const reason = (params.provisionalReason || 'Aguardar classificação e disponibilidade de cela definitiva').trim();
    return {
      ok: true,
      allocationType: 'PROVISORIA',
      pendingDefinitiveCell: true,
      pavilionId: 'PROVISORIA',
      pavilionName: 'Alocação Provisória',
      blockId: 'TRIAGEM',
      blockName: 'Triagem / Observação',
      cellId: 'SEM_CELA_DEFINITIVA',
      cellCode: provLoc,
      physicalLocationLabel: `Provisória (Sem Cela Definitiva): ${provLoc}`,
      provisionalLocationLabel: provLoc,
      provisionalReason: reason,
      updatedEst: {
        ...est,
        activeInmatesCount: alreadyHoldingCell
          ? Math.max(1, Number(est.activeInmatesCount) || 1)
          : (Number(est.activeInmatesCount) || 0) + 1,
        ...(pavilions.length > 0 ? { pavilions: cleanEstPavilions } : {})
      }
    };
  }

  const allCellsCount = cleanEstPavilions.reduce(
    (sum, p) => sum + (p.blocks || []).reduce((bSum, b) => bSum + (b.cells || []).length, 0),
    0
  );

  if (cleanEstPavilions.length === 0 || allCellsCount === 0) {
    return {
      ok: false,
      statusCode: 409,
      code: 'NO_STRUCTURAL_CELLS_CONFIGURED',
      message: `${est.name} ainda não possui pavilhões/celas configurados no Painel de Administração. Configure a estrutura ou registe Admissão Provisória (Sem Cela Definitiva).`
    };
  }

  let targetPav: Pavilion | null = null;
  let targetBlk: Block | null = null;
  let targetCell: Cell | null = null;

  if (params.preferredCellId?.trim()) {
    const wanted = params.preferredCellId.trim();
    const candidates: Array<{ pav: Pavilion; blk: Block; cell: Cell }> = [];
    for (const pav of cleanEstPavilions) {
      for (const blk of pav.blocks || []) {
        for (const cell of blk.cells || []) {
          if (cell.cellId === wanted || cell.code === wanted) {
            candidates.push({ pav, blk, cell });
          }
        }
      }
    }

    const exactMatch =
      candidates.find(
        (m) =>
          (!params.preferredPavilionId || m.pav.pavilionId === params.preferredPavilionId) &&
          (!params.preferredBlockId || m.blk.blockId === params.preferredBlockId)
      ) ||
      candidates.find(
        (m) => !params.preferredPavilionId || m.pav.pavilionId === params.preferredPavilionId
      ) ||
      candidates[0];

    if (exactMatch) {
      targetPav = exactMatch.pav;
      targetBlk = exactMatch.blk;
      targetCell = exactMatch.cell;
    }

    if (!targetPav || !targetBlk || !targetCell) {
      return {
        ok: false,
        statusCode: 400,
        code: 'CELL_NOT_FOUND',
        message: `Cela "${wanted}" não encontrada na estrutura configurada de ${est.name}.`
      };
    }

    if (!isGenderCompatibleWithPavilion(params.gender, targetPav, est)) {
      const scope = resolvePavilionGenderScope(targetPav, est);
      return {
        ok: false,
        statusCode: 409,
        code: 'INCOMPATIBLE_GENDER_ALLOCATION',
        message: `Incompatibilidade de sexo: recluso (${params.gender === 'F' ? 'Feminino' : 'Masculino'}) não pode ser alocado ao pavilhão "${targetPav.name}" (escopo: ${scope}).`
      };
    }

    if (!isLegalStatusCompatibleWithPavilion(params.legalStatus, targetPav)) {
      const rule = resolvePavilionAllowedLegalStatus(targetPav);
      return {
        ok: false,
        statusCode: 409,
        code: 'INCOMPATIBLE_LEGAL_ALLOCATION',
        message: `Regra institucional: pavilhão "${targetPav.name}" destina-se apenas a ${rule} (situação do recluso: ${params.legalStatus || 'PREVENTIVO'}).`
      };
    }

    const effOcc = getCellEffectiveOccupancy(targetCell);
    if (targetCell.capacity <= 0 || effOcc >= targetCell.capacity) {
      return {
        ok: false,
        statusCode: 409,
        code: 'CELL_CAPACITY_EXCEEDED',
        message: `Cela ${targetCell.code} (${targetPav.name} · ${targetBlk.name}) atingiu a lotação máxima (${effOcc}/${targetCell.capacity}). Impossível duplicar ocupação da mesma vaga.`
      };
    }
  } else {
    // Seleção automática compatível (ex.: recepção de transferência ou recaptura sem cela explícita)
    const findCompatible = (strictLegal: boolean) => {
      for (const pav of cleanEstPavilions) {
        if (params.preferredPavilionId && pav.pavilionId !== params.preferredPavilionId) continue;
        if (!isGenderCompatibleWithPavilion(params.gender, pav, est)) continue;
        if (strictLegal && !isLegalStatusCompatibleWithPavilion(params.legalStatus, pav)) continue;
        for (const blk of pav.blocks || []) {
          if (params.preferredBlockId && blk.blockId !== params.preferredBlockId) continue;
          for (const cell of blk.cells || []) {
            if (cell.capacity > 0 && getCellEffectiveOccupancy(cell) < cell.capacity) {
              return { pav, blk, cell };
            }
          }
        }
      }
      return null;
    };

    const match = findCompatible(true) || findCompatible(false);
    if (!match) {
      return {
        ok: false,
        statusCode: 409,
        code: 'ESTABLISHMENT_AT_FULL_CAPACITY',
        message: `${est.name} não possui vagas livres compatíveis com sexo ${params.gender === 'F' ? 'Feminino' : 'Masculino'}. Registe Alocação Provisória se operacionalmente exigido.`
      };
    }
    targetPav = match.pav;
    targetBlk = match.blk;
    targetCell = match.cell;
  }

  const chosenPavId = targetPav.pavilionId;
  const chosenBlkId = targetBlk.blockId;
  const chosenCellId = targetCell.cellId;

  const updatedPavilions = cleanEstPavilions.map((pav) => {
    if (pav.pavilionId !== chosenPavId) return pav;
    return {
      ...pav,
      blocks: (pav.blocks || []).map((blk) => {
        if (blk.blockId !== chosenBlkId) return blk;
        return {
          ...blk,
          cells: (blk.cells || []).map((cell) => {
            if (cell.cellId !== chosenCellId) return cell;
            const ids = Array.isArray(cell.inmateIds) ? cell.inmateIds : [];
            return {
              ...cell,
              currentOccupants: Math.max(Number(cell.currentOccupants) || 0, ids.length) + 1,
              inmateIds: [...ids, params.inmateId]
            };
          })
        };
      })
    };
  });

  return {
    ok: true,
    allocationType: 'DEFINITIVA',
    pendingDefinitiveCell: false,
    pavilionId: targetPav.pavilionId,
    pavilionName: targetPav.name,
    blockId: targetBlk.blockId,
    blockName: targetBlk.name,
    cellId: targetCell.cellId,
    cellCode: targetCell.code,
    physicalLocationLabel: `${targetPav.name} · ${targetBlk.name} · Cela ${targetCell.code}`,
    updatedEst: {
      ...est,
      activeInmatesCount: alreadyHoldingCell
        ? Math.max(1, Number(est.activeInmatesCount) || 1)
        : (Number(est.activeInmatesCount) || 0) + 1,
      pavilions: updatedPavilions
    }
  };
}

export function previewCellAllocationCompatibility(
  est: EstablishmentProfile | undefined,
  params: {
    inmateId?: string;
    gender: 'M' | 'F';
    legalStatus?: LegalStatus;
    allocationType: 'DEFINITIVA' | 'PROVISORIA';
    provisionalLocationLabel?: string;
    provisionalReason?: string;
    pavilionId?: string;
    blockId?: string;
    cellId?: string;
  }
): { valid: boolean; code?: string; message?: string; freeSpots?: number; capacity?: number } {
  if (!est) {
    return { valid: false, code: 'NO_ESTABLISHMENT', message: 'Selecione um estabelecimento homologado.' };
  }
  const res = allocateCellOrProvisional(est, {
    inmateId: params.inmateId || '__preview__',
    gender: params.gender,
    legalStatus: params.legalStatus,
    allocationType: params.allocationType,
    provisionalLocationLabel: params.provisionalLocationLabel,
    provisionalReason: params.provisionalReason,
    preferredPavilionId: params.pavilionId,
    preferredBlockId: params.blockId,
    preferredCellId: params.cellId
  });
  if (!res.ok) {
    return { valid: false, code: res.code, message: res.message };
  }
  if (params.allocationType === 'DEFINITIVA') {
    const pav = est.pavilions?.find((p) => p.pavilionId === res.pavilionId);
    const blk = pav?.blocks?.find((b) => b.blockId === res.blockId);
    const cell = blk?.cells?.find((c) => c.cellId === res.cellId);
    if (cell) {
      return {
        valid: true,
        freeSpots: getCellFreeSpots(cell, params.inmateId),
        capacity: cell.capacity
      };
    }
  }
  return { valid: true };
}

export function resolveLocationDisplay(
  inmate: Pick<Inmate, 'pavilionId' | 'blockId' | 'cellId' | 'admission'>,
  est?: EstablishmentProfile
): {
  isProvisional: boolean;
  label: string;
  provisionalReason?: string;
} {
  if (
    inmate.admission?.allocationType === 'PROVISORIA' ||
    inmate.cellId === 'SEM_CELA_DEFINITIVA' ||
    inmate.pavilionId === 'PROVISORIA'
  ) {
    const space =
      inmate.admission?.provisionalLocationLabel ||
      inmate.admission?.physicalLocationLabel ||
      'Espaço Provisório / Triagem';
    return {
      isProvisional: true,
      label: space,
      provisionalReason: inmate.admission?.provisionalReason
    };
  }
  if (inmate.admission?.physicalLocationLabel) {
    return { isProvisional: false, label: inmate.admission.physicalLocationLabel };
  }
  const pav = est?.pavilions?.find((p) => p.pavilionId === inmate.pavilionId);
  const blk = pav?.blocks?.find((b) => b.blockId === inmate.blockId);
  const cell = blk?.cells?.find((c) => c.cellId === inmate.cellId || c.code === inmate.cellId);
  if (pav && blk && cell) {
    return {
      isProvisional: false,
      label: `${pav.name} · ${blk.name} · Cela ${cell.code}`
    };
  }
  return {
    isProvisional: false,
    label: `${inmate.pavilionId} · ${inmate.blockId} · ${inmate.cellId}`
  };
}
