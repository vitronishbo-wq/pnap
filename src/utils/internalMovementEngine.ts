import type {
  AllocationHistoryEntry,
  BlocoFamiliaDelitiva,
  Cell,
  CustodyState,
  DisciplinaryIsolationState,
  EstablishmentProfile,
  EstatutoPermitido,
  FaixaEtariaScope,
  Inmate,
  InternalMovementType,
  LegalStatus,
  Pavilion,
  PavilionTipo,
  PrisonRegime,
  Block
} from '../types/pnap';
import {
  calculateAgeYears,
  getCellEffectiveOccupancy,
  isGenderCompatibleWithEstablishment
} from './cellAllocation';

export const PRISON_REGIME_ORDER: PrisonRegime[] = [
  'FECHADO',
  'ORDINARIO',
  'SEMIABERTO',
  'ABERTO'
];

export const PRISON_REGIME_LABELS: Record<PrisonRegime, string> = {
  FECHADO: 'Fechado (Segurança)',
  ORDINARIO: 'Ordinário (Comum)',
  SEMIABERTO: 'Semiaberto',
  ABERTO: 'Aberto'
};

export const PAVILION_TIPO_LABELS: Record<PavilionTipo, string> = {
  RECEPCAO_OBSERVACAO: 'Recepção e Observação (Triagem 30d)',
  ORDINARIO: 'Ordinário (Classificado por Bloco)',
  SEGURANCA: 'Segurança / Regime Fechado',
  SEMIABERTO: 'Semiaberto',
  ABERTO: 'Aberto',
  ENFERMARIA: 'Enfermaria / Isolamento Sanitário',
  ISOLAMENTO_DISCIPLINAR: 'Isolamento Disciplinar',
  MATERNO_INFANTIL: 'Materno-Infantil (Art. 15.º)'
};

export const BLOCO_FAMILIA_LABELS: Record<BlocoFamiliaDelitiva, string> = {
  PESSOAS: 'Crimes contra as Pessoas',
  PROPRIEDADE: 'Crimes contra a Propriedade',
  ORDEM_TRANQUILIDADE: 'Ordem e Tranquilidade Pública',
  MISTO_PROTECAO: 'Misto / Proteção Especial'
};

export const INTERNAL_MOVEMENT_LABELS: Record<InternalMovementType, string> = {
  ALOCACAO_INICIAL_TRIAGEM: 'Alocação Inicial (Triagem 30d)',
  AFETACAO_DEFINITIVA: 'Afetação Definitiva (Pós-30d)',
  MUDANCA_CELA_PAVILHAO: 'Mudança de Cela / Pavilhão',
  ALTERACAO_REGIME: 'Alteração de Regime Prisional',
  ISOLAMENTO_CAUTELAR_DISCIPLINAR: 'Isolamento Cautelar / Disciplinar'
};

export const DEFAULT_DISCIPLINARY_ISOLATION_DAYS = 15;
export const MAX_LEGAL_DISCIPLINARY_ISOLATION_DAYS = 30;
export const TRIAGE_SLA_DAYS = 30;

export function normalizePrisonRegime(regime?: string): PrisonRegime {
  const upper = (regime || '').trim().toUpperCase();
  if (upper === 'ORDINARIO') return 'ORDINARIO';
  if (upper === 'SEMIABERTO' || upper === 'SEMI_ABERTO') return 'SEMIABERTO';
  if (upper === 'ABERTO') return 'ABERTO';
  return 'FECHADO';
}

export function resolveEffectiveCustodyForUnit(inmate: Inmate): CustodyState {
  if (inmate.custodyState) return inmate.custodyState;
  switch (inmate.currentStatus) {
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

export function resolvePavilionTipo(pav: Pavilion): PavilionTipo {
  if (pav.pavilhaoTipo) return pav.pavilhaoTipo;
  const n = (pav.name || '').toLowerCase();
  if (/materno|infantil|gestante/i.test(n)) return 'MATERNO_INFANTIL';
  if (/disciplinar|isolamento\s*disciplinar|reflex/i.test(n)) return 'ISOLAMENTO_DISCIPLINAR';
  if (pav.securityType === 'HOSPITALAR' || /enfermaria|hospitalar|sanit[aá]r/i.test(n)) {
    return 'ENFERMARIA';
  }
  if (/recep|observa|triagem/i.test(n)) return 'RECEPCAO_OBSERVACAO';
  if (pav.securityType === 'ABERTO' || /aberto/i.test(n) && !/semi/i.test(n)) return 'ABERTO';
  if (pav.securityType === 'SEMIABERTO' || pav.securityType === 'SEMI_ABERTO' || /semi[\s-]*aberto/i.test(n)) {
    return 'SEMIABERTO';
  }
  if (/seguran[çc]a|m[áa]xima/i.test(n)) return 'SEGURANCA';
  if (pav.securityType === 'ORDINARIO' || /ordin[áa]ri/i.test(n)) return 'ORDINARIO';
  return 'ORDINARIO';
}

export function resolveBlockCrimeFamily(blk: Block): BlocoFamiliaDelitiva {
  if (blk.blocoFamiliaDelitiva) return blk.blocoFamiliaDelitiva;
  const n = (blk.name || '').toLowerCase();
  if (/pessoas|bloco\s*a\b/i.test(n)) return 'PESSOAS';
  if (/propriedade|patrim|bloco\s*b\b/i.test(n)) return 'PROPRIEDADE';
  if (/ordem|tranquilidade|bloco\s*c\b/i.test(n)) return 'ORDEM_TRANQUILIDADE';
  return 'MISTO_PROTECAO';
}

export function mapInmateCrimeFamily(
  crimeFamily?: string,
  crimeCategory?: string
): Exclude<BlocoFamiliaDelitiva, 'MISTO_PROTECAO'> {
  if (crimeFamily === 'CONTRA_PESSOAS') return 'PESSOAS';
  if (crimeFamily === 'CONTRA_PATRIMONIO' || crimeFamily === 'ECONOMICO_FINANCEIRO') {
    return 'PROPRIEDADE';
  }
  if (
    crimeFamily === 'TRAFICO_ESTUPEFACIENTES' ||
    crimeFamily === 'CRIMINALIDADE_ORGANIZADA' ||
    crimeFamily === 'ORDEM_PUBLICA'
  ) {
    return 'ORDEM_TRANQUILIDADE';
  }
  const cat = (crimeCategory || '').toLowerCase();
  if (/homic[íi]d|ofensa|agress|viola[çc]|sequestr|rapto|roubo\s+com\s+viol/i.test(cat)) {
    return 'PESSOAS';
  }
  if (/furto|roubo|burla|peculato|patrim|dano|fraude|extors/i.test(cat)) {
    return 'PROPRIEDADE';
  }
  return 'ORDEM_TRANQUILIDADE';
}

export function resolveCellAllowedSex(
  cell: Cell,
  pav: Pavilion,
  est?: EstablishmentProfile
): 'M' | 'F' | 'MISTO' {
  if (cell.sexoPermitido) return cell.sexoPermitido;
  if (pav.sexoPermitido) return pav.sexoPermitido;
  if (pav.genderScope && pav.genderScope !== 'MISTO') return pav.genderScope;
  if (/feminin|mulher|materno/i.test(pav.name || '')) return 'F';
  if (/masculin|homem/i.test(pav.name || '')) return 'M';
  if (est?.genderPolicy === 'FEMININO') return 'F';
  if (est?.genderPolicy === 'MASCULINO') return 'M';
  return 'MISTO';
}

export function resolveCellAgeRange(
  cell: Cell,
  pav: Pavilion
): FaixaEtariaScope | 'MISTO' {
  if (cell.faixaEtaria) return cell.faixaEtaria;
  if (pav.faixaEtaria) return pav.faixaEtaria;
  if (pav.ageScope === 'JOVEM_16_21') return 'JOVEM_ADULTO_16_21';
  if (pav.ageScope === 'ADULTO') return 'ADULTO_21_MAIS';
  if (/jovem|juvenil|16[\s-]*21|menor/i.test(pav.name || '')) return 'JOVEM_ADULTO_16_21';
  if (/adult/i.test(pav.name || '')) return 'ADULTO_21_MAIS';
  return 'MISTO';
}

export function resolveCellAllowedStatute(
  cell: Cell,
  pav: Pavilion
): EstatutoPermitido | 'MISTO' {
  if (cell.estatutoPermitido) return cell.estatutoPermitido;
  if (pav.estatutoPermitido) return pav.estatutoPermitido;
  if (pav.allowedLegalStatus && pav.allowedLegalStatus !== 'MISTO') {
    return pav.allowedLegalStatus;
  }
  if (/preventiv/i.test(pav.name || '')) return 'PREVENTIVO';
  if (/condenad/i.test(pav.name || '')) return 'CONDENADO';
  return 'MISTO';
}

export function resolveInmatePenalStatute(
  legalStatus: LegalStatus | undefined
): EstatutoPermitido {
  if (legalStatus === 'PREVENTIVO' || legalStatus === 'RECORRENTE') {
    return 'PREVENTIVO';
  }
  return 'CONDENADO';
}

export function hasInmateContagionAlert(inmate: Inmate): boolean {
  return Boolean(inmate.healthAlerts?.infectiousRisk);
}

export function resolveMaternalProtection(inmate: Inmate): {
  required: boolean;
  reason?: string;
} {
  if (inmate.profile.gender !== 'F') return { required: false };
  const gestanteMes = Number(inmate.admission?.gestanteMes || 0);
  const filhoIdade = inmate.admission?.filhoConsigoIdadeAnos;

  if (gestanteMes >= 8) {
    return {
      required: true,
      reason: 'Art. 15.º Lei 8/08: Gestante >= 8.º mês exige pavilhão MATERNO_INFANTIL.'
    };
  }
  if (filhoIdade !== undefined && filhoIdade !== null && Number(filhoIdade) <= 3) {
    return {
      required: true,
      reason: 'Art. 15.º Lei 8/08: Mãe com filho até 3 anos exige pavilhão MATERNO_INFANTIL.'
    };
  }
  return { required: false };
}

export function hasActiveDisciplinarySanction(inmate: Inmate, referenceIso?: string): {
  active: boolean;
  reason?: string;
} {
  const today = (referenceIso || new Date().toISOString()).split('T')[0];
  const rawSanction = (inmate.disciplinary?.activeSanction || '').trim();
  if (
    rawSanction &&
    !/^(nenhuma|cumprida|sem\s*san[çc][ãa]o|encerrada|n\/a)$/i.test(rawSanction)
  ) {
    return { active: true, reason: rawSanction };
  }
  if (inmate.disciplinary?.disciplinaryIsolation?.active) {
    return {
      active: true,
      reason: `Isolamento disciplinar ativo (Auto ${inmate.disciplinary.disciplinaryIsolation.caseRef})`
    };
  }
  if (
    inmate.disciplinary?.visitsBlockedUntil &&
    inmate.disciplinary.visitsBlockedUntil >= today
  ) {
    return {
      active: true,
      reason: `Suspensão disciplinar em vigor até ${inmate.disciplinary.visitsBlockedUntil}`
    };
  }
  const openGraveCase = (inmate.disciplinary?.pendingCases || []).find(
    (c) => c.status !== 'CONCLUIDO'
  );
  if (openGraveCase) {
    return {
      active: true,
      reason: `Processo disciplinar pendente (${openGraveCase.caseId})`
    };
  }
  return { active: false };
}

export type HardBlockRuleCode =
  | 'RULE_1_SEX_MISMATCH'
  | 'RULE_2_AGE_GROUP_VIOLATION'
  | 'RULE_3_PENAL_STATUTE_MIXING'
  | 'RULE_4_CRIME_FAMILY_MISMATCH'
  | 'RULE_5_ACTIVE_INCOMPATIBILITY'
  | 'RULE_6_MATERNAL_PAVILION_REQUIRED'
  | 'RULE_7_CLINICAL_ISOLATION_REQUIRED'
  | 'DISCIPLINARY_ISOLATION_PAVILION_REQUIRED'
  | 'ESTABLISHMENT_GENDER_POLICY_BLOCK';

export interface CellCompatibilityValidationResult {
  valid: boolean;
  statusCode: 200 | 422;
  violatedRules: Array<{
    ruleNumber: number;
    code: HardBlockRuleCode;
    message: string;
  }>;
  message?: string;
  occupied: number;
  capacity: number;
  isAtOrOverCapacity: boolean;
  capacityWarning?: string;
}

export function validateInternalCellCompatibility(params: {
  est: EstablishmentProfile;
  inmate: Inmate;
  allInmatesInUnit: Inmate[];
  targetPavilion: Pavilion;
  targetBlock: Block;
  targetCell: Cell;
  effectiveRegime?: PrisonRegime;
  movInternaTipo?: InternalMovementType;
  directorYoungAdultOverride?: boolean;
  directorOverrideReason?: string;
  hasIndividualPlan?: boolean;
}): CellCompatibilityValidationResult {
  const {
    est,
    inmate,
    allInmatesInUnit,
    targetPavilion,
    targetBlock,
    targetCell
  } = params;
  const violatedRules: CellCompatibilityValidationResult['violatedRules'] = [];
  const pavTipo = resolvePavilionTipo(targetPavilion);
  const inmateStatute = resolveInmatePenalStatute(
    inmate.consolidatedLegalStatus || inmate.legal?.legalStatus
  );
  const effectiveRegime =
    params.effectiveRegime || normalizePrisonRegime(inmate.admission?.penalRegime);

  // Regra 1 (Sexo): fur.sexo == cela.sexo_permitido
  if (!isGenderCompatibleWithEstablishment(inmate.profile.gender, est)) {
    violatedRules.push({
      ruleNumber: 1,
      code: 'RULE_1_SEX_MISMATCH',
      message: `Regra 1 (Sexo): ${est.name} possui política exclusiva ${est.genderPolicy} incompatível com recluso (${inmate.profile.gender}).`
    });
  } else {
    const allowedSex = resolveCellAllowedSex(targetCell, targetPavilion, est);
    if (allowedSex !== 'MISTO' && allowedSex !== inmate.profile.gender) {
      violatedRules.push({
        ruleNumber: 1,
        code: 'RULE_1_SEX_MISMATCH',
        message: `Regra 1 (Sexo): cela ${targetCell.code} (${targetPavilion.name}) destina-se apenas ao sexo ${allowedSex}; FUR é ${inmate.profile.gender}.`
      });
    }
  }

  // Regra 2 (Idade): 16 <= idade < 21 exige JOVEM_ADULTO_16_21 (salvo autorização expressa do Diretor fundamentada no Plano Individual)
  const age = calculateAgeYears(inmate.profile.dateOfBirth);
  const cellAge = resolveCellAgeRange(targetCell, targetPavilion);
  const isClinicalOrIsolation =
    pavTipo === 'ENFERMARIA' ||
    pavTipo === 'ISOLAMENTO_DISCIPLINAR' ||
    pavTipo === 'MATERNO_INFANTIL';

  if (age !== null && age >= 16 && age < 21 && !isClinicalOrIsolation) {
    if (cellAge !== 'JOVEM_ADULTO_16_21') {
      const hasOverride = Boolean(
        (params.directorYoungAdultOverride || inmate.rehabilitation?.youngAdultAdultCellOverride) &&
          (params.directorOverrideReason?.trim() ||
            inmate.rehabilitation?.youngAdultOverrideReason?.trim())
      );
      if (!hasOverride) {
        violatedRules.push({
          ruleNumber: 2,
          code: 'RULE_2_AGE_GROUP_VIOLATION',
          message: `Regra 2 (Idade · Art. 17.º/18.º NEP): recluso jovem adulto (${age} anos, 16–20) exige cela JOVEM_ADULTO_16_21, salvo autorização expressa do Diretor fundamentada no Plano Individual.`
        });
      }
    }
  } else if (age !== null && age >= 21 && cellAge === 'JOVEM_ADULTO_16_21') {
    violatedRules.push({
      ruleNumber: 2,
      code: 'RULE_2_AGE_GROUP_VIOLATION',
      message: `Regra 2 (Idade): recluso adulto (${age} anos) não pode ser alocado em cela JOVEM_ADULTO_16_21.`
    });
  }

  // Regra 3 (Estatuto Penal): PREVENTIVO nunca mistura com CONDENADO
  const cellStatute = resolveCellAllowedStatute(targetCell, targetPavilion);
  if (cellStatute !== 'MISTO' && cellStatute !== inmateStatute) {
    violatedRules.push({
      ruleNumber: 3,
      code: 'RULE_3_PENAL_STATUTE_MIXING',
      message: `Regra 3 (Estatuto Penal): cela ${targetCell.code} (${targetPavilion.name}) aceita apenas ${cellStatute}; FUR possui estatuto ${inmateStatute}.`
    });
  } else {
    const activeCellPeers = allInmatesInUnit.filter(
      (other) =>
        other.inmateId !== inmate.inmateId &&
        resolveEffectiveCustodyForUnit(other) === 'ATIVO_NA_UNIDADE' &&
        (other.cellId === targetCell.cellId ||
          (Array.isArray(targetCell.inmateIds) &&
            targetCell.inmateIds.includes(other.inmateId)))
    );
    const conflictingPeer = activeCellPeers.find(
      (other) =>
        resolveInmatePenalStatute(
          other.consolidatedLegalStatus || other.legal?.legalStatus
        ) !== inmateStatute
    );
    if (conflictingPeer) {
      const peerStatute = resolveInmatePenalStatute(
        conflictingPeer.consolidatedLegalStatus || conflictingPeer.legal?.legalStatus
      );
      violatedRules.push({
        ruleNumber: 3,
        code: 'RULE_3_PENAL_STATUTE_MIXING',
        message: `Regra 3 (Estatuto Penal): cela ${targetCell.code} já aloja ${conflictingPeer.profile.fullName} (${peerStatute}); PREVENTIVO nunca mistura com CONDENADO.`
      });
    }
  }

  // Regra 4 (Família Delitiva — Art. 17.º NEP): Em regime/pavilhão ordinário, fur.familia_delitiva == bloco_familia_delitiva
  if (
    pavTipo === 'ORDINARIO' ||
    (effectiveRegime === 'ORDINARIO' &&
      pavTipo !== 'RECEPCAO_OBSERVACAO' &&
      pavTipo !== 'ENFERMARIA' &&
      pavTipo !== 'ISOLAMENTO_DISCIPLINAR' &&
      pavTipo !== 'MATERNO_INFANTIL')
  ) {
    const blockFam = resolveBlockCrimeFamily(targetBlock);
    const inmateFam = mapInmateCrimeFamily(
      inmate.admission?.crimeFamily,
      inmate.legal?.crimeCategory
    );
    if (blockFam !== 'MISTO_PROTECAO' && blockFam !== inmateFam) {
      violatedRules.push({
        ruleNumber: 4,
        code: 'RULE_4_CRIME_FAMILY_MISMATCH',
        message: `Regra 4 (Família Delitiva · Art. 17.º NEP): em regime ordinário, recluso (${BLOCO_FAMILIA_LABELS[inmateFam]}) exige bloco ${inmateFam}; bloco destino "${targetBlock.name}" é ${blockFam}.`
      });
    }
  }

  // Regra 5 (Incompatibilidades Ativas): bloqueia se cela_destino OU pavilhao_destino contém qualquer FUR em coarguidos_ids ou inimigos_declarados_ids
  const myCoarguidos = new Set(inmate.rehabilitation?.coarguidosIds || []);
  const myInimigos = new Set(inmate.rehabilitation?.inimigosDeclaradosIds || []);
  const activePavilionPeers = allInmatesInUnit.filter((other) => {
    if (other.inmateId === inmate.inmateId) return false;
    if (resolveEffectiveCustodyForUnit(other) !== 'ATIVO_NA_UNIDADE') return false;
    const inTargetPav = other.pavilionId === targetPavilion.pavilionId;
    const inTargetPavCells = (targetPavilion.blocks || []).some((b) =>
      (b.cells || []).some(
        (c) => Array.isArray(c.inmateIds) && c.inmateIds.includes(other.inmateId)
      )
    );
    return inTargetPav || inTargetPavCells;
  });

  for (const peer of activePavilionPeers) {
    const peerCoarguidos = new Set(peer.rehabilitation?.coarguidosIds || []);
    const peerInimigos = new Set(peer.rehabilitation?.inimigosDeclaradosIds || []);
    const isCoarguido =
      myCoarguidos.has(peer.inmateId) || peerCoarguidos.has(inmate.inmateId);
    const isInimigo =
      myInimigos.has(peer.inmateId) || peerInimigos.has(inmate.inmateId);

    if (isCoarguido || isInimigo) {
      const sameCell =
        peer.cellId === targetCell.cellId ||
        (Array.isArray(targetCell.inmateIds) &&
          targetCell.inmateIds.includes(peer.inmateId));
      const scopeLabel = sameCell
        ? `cela ${targetCell.code}`
        : `pavilhão ${targetPavilion.name}`;
      const relationLabel =
        isCoarguido && isInimigo
          ? 'coarguido / inimigo declarado'
          : isCoarguido
          ? 'coarguido'
          : 'inimigo declarado';
      violatedRules.push({
        ruleNumber: 5,
        code: 'RULE_5_ACTIVE_INCOMPATIBILITY',
        message: `Regra 5 (Incompatibilidade Ativa): ${peer.profile.fullName} (${peer.profile.matricula}, ${relationLabel}) encontra-se no(a) ${scopeLabel}.`
      });
      break;
    }
  }

  // Regra 7 (Isolamento Clínico): saude.alerta_contagio == true bloqueia celas comuns; exige ENFERMARIA ou isolamento sanitário
  const hasContagion = hasInmateContagionAlert(inmate);
  const isSanitaryCell =
    pavTipo === 'ENFERMARIA' ||
    (targetCell.securityLevel === 'DISCIPLINAR' &&
      /^(san|iso)/i.test(targetCell.code || '') &&
      pavTipo === 'ISOLAMENTO_DISCIPLINAR');

  if (hasContagion && !isSanitaryCell) {
    violatedRules.push({
      ruleNumber: 7,
      code: 'RULE_7_CLINICAL_ISOLATION_REQUIRED',
      message:
        'Regra 7 (Isolamento Clínico): alerta de contágio ativo (saude.alerta_contagio) bloqueia celas comuns e exige pavilhão ENFERMARIA ou cela de isolamento sanitário.'
    });
  }

  // Regra 6 (Gestantes / Mães — Art. 15.º Lei 8/08): gestante >= 8º mês ou filho <= 3 anos exige MATERNO_INFANTIL (salvo isolamento clínico por contágio)
  const maternal = resolveMaternalProtection(inmate);
  if (maternal.required && !hasContagion && pavTipo !== 'MATERNO_INFANTIL') {
    violatedRules.push({
      ruleNumber: 6,
      code: 'RULE_6_MATERNAL_PAVILION_REQUIRED',
      message: `Regra 6 (Materno-Infantil · Art. 15.º Lei 8/08): ${maternal.reason}`
    });
  }

  // Regra específica de Isolamento Disciplinar (quando movInternaTipo == ISOLAMENTO_CAUTELAR_DISCIPLINAR)
  if (
    params.movInternaTipo === 'ISOLAMENTO_CAUTELAR_DISCIPLINAR' &&
    pavTipo !== 'ISOLAMENTO_DISCIPLINAR'
  ) {
    violatedRules.push({
      ruleNumber: 7,
      code: 'DISCIPLINARY_ISOLATION_PAVILION_REQUIRED',
      message:
        'Isolamento Cautelar/Disciplinar exige cela em pavilhão do tipo ISOLAMENTO_DISCIPLINAR.'
    });
  }

  const occupied = getCellEffectiveOccupancy(targetCell, inmate.inmateId);
  const capacity = Math.max(0, Number(targetCell.capacity) || 0);
  const isAtOrOverCapacity = capacity <= 0 || occupied >= capacity;

  return {
    valid: violatedRules.length === 0,
    statusCode: violatedRules.length === 0 ? 200 : 422,
    violatedRules,
    ...(violatedRules.length > 0 ? { message: violatedRules[0].message } : {}),
    occupied,
    capacity,
    isAtOrOverCapacity,
    ...(isAtOrOverCapacity
      ? {
          capacityWarning: `Lotação máxima/excedida (${occupied}/${capacity} camas) na cela ${targetCell.code}.`
        }
      : {})
  };
}

export interface CompatibleCellOption {
  pavilionId: string;
  pavilionName: string;
  pavilionTipo: PavilionTipo;
  blockId: string;
  blockName: string;
  blockCrimeFamily: BlocoFamiliaDelitiva;
  cellId: string;
  cellCode: string;
  occupied: number;
  capacity: number;
  freeSpots: number;
  isAtOrOverCapacity: boolean;
  occupancyBadge: string;
  capacityAlert?: string;
}

export function listCompatibleDestinationCells(params: {
  est: EstablishmentProfile | undefined;
  inmate: Inmate | undefined;
  allInmatesInUnit: Inmate[];
  effectiveRegime?: PrisonRegime;
  movInternaTipo?: InternalMovementType;
  directorYoungAdultOverride?: boolean;
  directorOverrideReason?: string;
  hasIndividualPlan?: boolean;
}): {
  compatibleCells: CompatibleCellOption[];
  blockedCount: number;
  blockedReasonsSample: string[];
} {
  if (!params.est || !params.inmate) {
    return { compatibleCells: [], blockedCount: 0, blockedReasonsSample: [] };
  }

  const compatibleCells: CompatibleCellOption[] = [];
  const blockedReasonsSample: string[] = [];
  let blockedCount = 0;

  for (const pav of params.est.pavilions || []) {
    const pavTipo = resolvePavilionTipo(pav);
    for (const blk of pav.blocks || []) {
      const blkFam = resolveBlockCrimeFamily(blk);
      for (const cell of blk.cells || []) {
        const validation = validateInternalCellCompatibility({
          est: params.est,
          inmate: params.inmate,
          allInmatesInUnit: params.allInmatesInUnit,
          targetPavilion: pav,
          targetBlock: blk,
          targetCell: cell,
          effectiveRegime: params.effectiveRegime,
          movInternaTipo: params.movInternaTipo,
          directorYoungAdultOverride: params.directorYoungAdultOverride,
          directorOverrideReason: params.directorOverrideReason,
          hasIndividualPlan: params.hasIndividualPlan
        });

        if (!validation.valid) {
          blockedCount += 1;
          if (validation.message && blockedReasonsSample.length < 4 && !blockedReasonsSample.includes(validation.message)) {
            blockedReasonsSample.push(validation.message);
          }
          continue;
        }

        const freeSpots = Math.max(0, validation.capacity - validation.occupied);
        compatibleCells.push({
          pavilionId: pav.pavilionId,
          pavilionName: pav.name,
          pavilionTipo: pavTipo,
          blockId: blk.blockId,
          blockName: blk.name,
          blockCrimeFamily: blkFam,
          cellId: cell.cellId,
          cellCode: cell.code,
          occupied: validation.occupied,
          capacity: validation.capacity,
          freeSpots,
          isAtOrOverCapacity: validation.isAtOrOverCapacity,
          occupancyBadge: `${validation.occupied}/${validation.capacity} camas`,
          ...(validation.capacityWarning ? { capacityAlert: validation.capacityWarning } : {})
        });
      }
    }
  }

  // Ordenar: celas com vagas livres primeiro, alinhadas com o tipo de movimentação
  compatibleCells.sort((a, b) => {
    if (a.isAtOrOverCapacity !== b.isAtOrOverCapacity) {
      return a.isAtOrOverCapacity ? 1 : -1;
    }
    if (params.movInternaTipo === 'ALOCACAO_INICIAL_TRIAGEM') {
      const aRec = a.pavilionTipo === 'RECEPCAO_OBSERVACAO' ? 1 : 0;
      const bRec = b.pavilionTipo === 'RECEPCAO_OBSERVACAO' ? 1 : 0;
      if (aRec !== bRec) return bRec - aRec;
    }
    if (params.movInternaTipo === 'AFETACAO_DEFINITIVA') {
      const aOrd = a.pavilionTipo === 'ORDINARIO' ? 1 : 0;
      const bOrd = b.pavilionTipo === 'ORDINARIO' ? 1 : 0;
      if (aOrd !== bOrd) return bOrd - aOrd;
    }
    return b.freeSpots - a.freeSpots || a.cellCode.localeCompare(b.cellCode);
  });

  return { compatibleCells, blockedCount, blockedReasonsSample };
}

export interface RegimeRegressionTriggerEvaluation {
  triggered: boolean;
  mustLeaveOpenRegime: boolean;
  reasons: string[];
  escortOrEscapeTriggered: boolean;
  graveInfractionTriggered: boolean;
}

export function evaluateRegimeRegressionTrigger(
  inmate: Inmate
): RegimeRegressionTriggerEvaluation {
  const currentRegime = normalizePrisonRegime(inmate.admission?.penalRegime);
  const reasons: string[] = [];

  const escortOrEscapeTriggered = Boolean(
    inmate.admission?.pendingRegimeReviewAfterEscape ||
      inmate.lastRecaptureData ||
      inmate.custodyState === 'EVADIDO'
  );
  if (escortOrEscapeTriggered) {
    reasons.push(
      inmate.admission?.pendingRegimeReviewReason ||
        'Evasão / Recaptura registada exige reavaliação de regressão de regime.'
    );
  }

  const hasGraveIncident = (inmate.incidents || []).some(
    (inc) =>
      (inc.severity === 'CRITICA' || inc.type === 'TENTATIVA_FUGA') &&
      Boolean(inmate.disciplinary?.graveInfractionTrigger)
  );
  const graveInfractionTriggered = Boolean(
    inmate.disciplinary?.graveInfractionTrigger || hasGraveIncident
  );
  if (graveInfractionTriggered) {
    reasons.push(
      inmate.disciplinary?.graveInfractionTriggerReason ||
        'Infração disciplinar grave desencadeia reavaliação obrigatória de regressão de regime.'
    );
  }

  const triggered = escortOrEscapeTriggered || graveInfractionTriggered;
  return {
    triggered,
    mustLeaveOpenRegime: triggered && currentRegime === 'ABERTO',
    reasons,
    escortOrEscapeTriggered,
    graveInfractionTriggered
  };
}

export interface RegimeChangeEvaluationResult {
  allowed: boolean;
  statusCode: 200 | 422;
  currentRegime: PrisonRegime;
  targetRegime: PrisonRegime;
  direction: 'PROGRESSAO' | 'REGRESSAO' | 'MANUTENCAO';
  blockedReasons: string[];
  message?: string;
}

export function evaluateRegimeChangeEligibility(
  inmate: Inmate,
  targetRegimeRaw: string,
  options?: {
    dispatchRef?: string;
    rehabOpinion?: 'FAVORAVEL' | 'NEUTRO' | 'DESFAVORAVEL';
    referenceIso?: string;
  }
): RegimeChangeEvaluationResult {
  const currentRegime = normalizePrisonRegime(inmate.admission?.penalRegime);
  const targetRegime = normalizePrisonRegime(targetRegimeRaw);
  const currentIdx = PRISON_REGIME_ORDER.indexOf(currentRegime);
  const targetIdx = PRISON_REGIME_ORDER.indexOf(targetRegime);
  const direction: 'PROGRESSAO' | 'REGRESSAO' | 'MANUTENCAO' =
    targetIdx > currentIdx
      ? 'PROGRESSAO'
      : targetIdx < currentIdx
      ? 'REGRESSAO'
      : 'MANUTENCAO';

  const blockedReasons: string[] = [];
  const statute = resolveInmatePenalStatute(
    inmate.consolidatedLegalStatus || inmate.legal?.legalStatus
  );
  const regressionTrigger = evaluateRegimeRegressionTrigger(inmate);

  // Bloqueio 1: PREVENTIVO bloqueia SEMIABERTO e ABERTO
  if (
    statute === 'PREVENTIVO' &&
    (targetRegime === 'SEMIABERTO' || targetRegime === 'ABERTO')
  ) {
    blockedReasons.push(
      `Art. 62.º–71.º Lei 8/08: recluso PREVENTIVO está impedido de aceder ao regime ${targetRegime}.`
    );
  }

  // Bloqueio 2: Gatilho ativo de regressão (evasao_recaptura ou infracao_disciplinar_grave) bloqueia manter/entrar em ABERTO
  if (regressionTrigger.triggered && targetRegime === 'ABERTO') {
    blockedReasons.push(
      `Regressão obrigatória: ${regressionTrigger.reasons.join(' ')} Bloqueado permanecer ou progredir para regime ABERTO.`
    );
  }

  // Bloqueio 3: Progressão para SEMIABERTO / ABERTO exige CONDENADO + sem sanção disciplinar ativa + parecer FAVORAVEL + despacho
  if (
    (targetRegime === 'SEMIABERTO' || targetRegime === 'ABERTO') &&
    direction === 'PROGRESSAO'
  ) {
    if (statute !== 'CONDENADO') {
      blockedReasons.push(
        `Regime ${targetRegime} exige estatuto jurídico CONDENADO.`
      );
    }
    const sanction = hasActiveDisciplinarySanction(inmate, options?.referenceIso);
    if (sanction.active) {
      blockedReasons.push(
        `Progressão para ${targetRegime} bloqueada: sanção disciplinar ativa (${sanction.reason}).`
      );
    }
    const effectiveOpinion =
      options?.rehabOpinion || inmate.rehabilitation?.rehabOpinion;
    if (effectiveOpinion !== 'FAVORAVEL') {
      blockedReasons.push(
        `Progressão para ${targetRegime} exige parecer de reabilitação FAVORAVEL (atual: ${effectiveOpinion || 'PENDENTE'}).`
      );
    }
    if (!options?.dispatchRef?.trim()) {
      blockedReasons.push(
        `Progressão para ${targetRegime} exige despacho do Diretor ou do Conselho Técnico.`
      );
    }
  } else if (
    (targetRegime === 'SEMIABERTO' || targetRegime === 'ABERTO') &&
    direction === 'MANUTENCAO' &&
    regressionTrigger.triggered
  ) {
    blockedReasons.push(
      `Regime ${targetRegime} bloqueado enquanto existir gatilho ativo de reavaliação disciplinar/evasão.`
    );
  }

  if (direction === 'REGRESSAO' && !options?.dispatchRef?.trim()) {
    blockedReasons.push(
      'Regressão de regime exige referência de despacho do Diretor ou Conselho Técnico.'
    );
  }

  return {
    allowed: blockedReasons.length === 0,
    statusCode: blockedReasons.length === 0 ? 200 : 422,
    currentRegime,
    targetRegime,
    direction,
    blockedReasons,
    ...(blockedReasons.length > 0 ? { message: blockedReasons[0] } : {})
  };
}

export interface Triage30dSlaEvaluation {
  inTriage: boolean;
  completed: boolean;
  startedAt: string;
  dueAt: string;
  daysElapsed: number;
  daysRemaining: number;
  overdue: boolean;
  hasDirectorInterviewAct: boolean;
  hasIndividualPlan: boolean;
  canConcludeTriageToDefinitiveBlock: boolean;
  missingRequirements: string[];
}

export function evaluateTriage30dSla(
  inmate: Inmate,
  admissionRecord?: {
    timestamp?: string;
    observationConclusionAct?: { status?: string; actNumber?: string };
    individualPlan?: { status?: string; planNumber?: string };
  },
  est?: EstablishmentProfile,
  referenceIso?: string
): Triage30dSlaEvaluation {
  const now = referenceIso ? new Date(referenceIso) : new Date();
  const startedAt =
    inmate.admission?.triageStartedAt ||
    admissionRecord?.timestamp ||
    inmate.admission?.admissionDate ||
    now.toISOString();
  const startDate = new Date(startedAt);
  const dueAt =
    inmate.admission?.triageSlaDueAt ||
    new Date(startDate.getTime() + TRIAGE_SLA_DAYS * 86400000).toISOString();
  const dueDate = new Date(dueAt);

  const daysElapsed = Math.max(
    0,
    Math.floor((now.getTime() - startDate.getTime()) / 86400000)
  );
  const daysRemaining = Math.ceil((dueDate.getTime() - now.getTime()) / 86400000);

  const currentPav = est?.pavilions?.find((p) => p.pavilionId === inmate.pavilionId);
  const pavTipo = currentPav ? resolvePavilionTipo(currentPav) : undefined;
  const completed = Boolean(inmate.admission?.triageCompletedAt);
  const inTriage =
    !completed &&
    (pavTipo === 'RECEPCAO_OBSERVACAO' ||
      Boolean(inmate.admission?.pendingDefinitiveCell));

  const hasDirectorInterviewAct = Boolean(
    admissionRecord?.observationConclusionAct?.status === 'CONCLUIDA' ||
      inmate.admission?.triageObservationActRef ||
      (inmate.documents || []).some((d) => d.type === 'ACTA_OBSERVACAO')
  );
  const hasIndividualPlan = Boolean(
    admissionRecord?.individualPlan?.status === 'ATIVO' ||
      inmate.admission?.triageIndividualPlanRef ||
      (inmate.documents || []).some((d) => d.type === 'PLANO_INDIVIDUAL')
  );

  const missingRequirements: string[] = [];
  if (!hasDirectorInterviewAct) {
    missingRequirements.push('Acta de Entrevista de Conclusão (Diretor) pendente');
  }
  if (!hasIndividualPlan) {
    missingRequirements.push('Plano Individual de Reabilitação/Acompanhamento pendente');
  }

  return {
    inTriage,
    completed,
    startedAt,
    dueAt,
    daysElapsed,
    daysRemaining,
    overdue: inTriage && daysRemaining < 0,
    hasDirectorInterviewAct,
    hasIndividualPlan,
    canConcludeTriageToDefinitiveBlock:
      hasDirectorInterviewAct && hasIndividualPlan,
    missingRequirements
  };
}

export function evaluateDisciplinaryIsolationSla(
  isolation?: DisciplinaryIsolationState,
  referenceIso?: string
): {
  active: boolean;
  daysElapsed: number;
  daysRemaining: number;
  overdue: boolean;
  maxLegalEndDate?: string;
} {
  if (!isolation || !isolation.active) {
    return { active: false, daysElapsed: 0, daysRemaining: 0, overdue: false };
  }
  const now = referenceIso ? new Date(referenceIso) : new Date();
  const start = new Date(isolation.startedAt);
  const end = new Date(isolation.maxLegalEndDate);
  const daysElapsed = Math.max(0, Math.floor((now.getTime() - start.getTime()) / 86400000));
  const daysRemaining = Math.ceil((end.getTime() - now.getTime()) / 86400000);
  return {
    active: true,
    daysElapsed,
    daysRemaining,
    overdue: daysRemaining < 0,
    maxLegalEndDate: isolation.maxLegalEndDate
  };
}

/**
 * Transação física atómica de movimentação de cela no estabelecimento:
 * origem -1, destino +1, mantendo activeInmatesCount global inalterado.
 */
export function moveInmateBetweenCellsAtomic(params: {
  est: EstablishmentProfile;
  inmateId: string;
  targetPavilionId: string;
  targetBlockId: string;
  targetCellId: string;
}): {
  updatedEst: EstablishmentProfile;
  originPavilionId?: string;
  originBlockId?: string;
  originCellId?: string;
  targetPavilion: Pavilion;
  targetBlock: Block;
  targetCell: Cell;
  physicalLocationLabel: string;
} | null {
  const { est, inmateId, targetPavilionId, targetBlockId, targetCellId } = params;
  const originalActiveCount = Number(est.activeInmatesCount) || 0;

  let originPavilionId: string | undefined;
  let originBlockId: string | undefined;
  let originCellId: string | undefined;
  let targetPav: Pavilion | undefined;
  let targetBlk: Block | undefined;
  let targetCel: Cell | undefined;

  for (const pav of est.pavilions || []) {
    for (const blk of pav.blocks || []) {
      for (const cell of blk.cells || []) {
        const ids = Array.isArray(cell.inmateIds) ? cell.inmateIds : [];
        if (ids.includes(inmateId)) {
          originPavilionId = pav.pavilionId;
          originBlockId = blk.blockId;
          originCellId = cell.cellId;
        }
        if (
          pav.pavilionId === targetPavilionId &&
          blk.blockId === targetBlockId &&
          (cell.cellId === targetCellId || cell.code === targetCellId)
        ) {
          targetPav = pav;
          targetBlk = blk;
          targetCel = cell;
        }
      }
    }
  }

  if (!targetPav || !targetBlk || !targetCel) return null;

  const chosenCellId = targetCel.cellId;
  const nextPavilions: Pavilion[] = (est.pavilions || []).map((pav) => ({
    ...pav,
    blocks: (pav.blocks || []).map((blk) => ({
      ...blk,
      cells: (blk.cells || []).map((cell) => {
        const ids = Array.isArray(cell.inmateIds) ? cell.inmateIds : [];
        const hasInmate = ids.includes(inmateId);
        const isDest =
          pav.pavilionId === targetPavilionId &&
          blk.blockId === targetBlockId &&
          cell.cellId === chosenCellId;

        if (isDest && hasInmate) {
          return {
            ...cell,
            inmateIds: ids,
            currentOccupants: Math.max(Number(cell.currentOccupants) || 0, ids.length)
          };
        }
        if (isDest) {
          return {
            ...cell,
            inmateIds: [...ids, inmateId],
            currentOccupants: Math.max(Number(cell.currentOccupants) || 0, ids.length) + 1
          };
        }
        if (hasInmate) {
          return {
            ...cell,
            inmateIds: ids.filter((id) => id !== inmateId),
            currentOccupants: Math.max(0, (Number(cell.currentOccupants) || 0) - 1)
          };
        }
        return { ...cell, inmateIds: ids };
      })
    }))
  }));

  return {
    updatedEst: {
      ...est,
      activeInmatesCount: originalActiveCount,
      pavilions: nextPavilions
    },
    originPavilionId,
    originBlockId,
    originCellId,
    targetPavilion: targetPav,
    targetBlock: targetBlk,
    targetCell: targetCel,
    physicalLocationLabel: `${targetPav.name} · ${targetBlk.name} · Cela ${targetCel.code}`
  };
}

export function applyAtomicAllocationHistoryCloseAndOpen(params: {
  existingHistory?: AllocationHistoryEntry[];
  inmate: Inmate;
  movInternaTipo: InternalMovementType;
  pavilionId: string;
  pavilionName?: string;
  blockId: string;
  blockName?: string;
  cellId: string;
  cellCode?: string;
  regime?: PrisonRegime;
  startedAt: string;
  reason: string;
  documentNumber?: string;
  authorizedByUid: string;
  authorizedByName: string;
  directorOverrideReason?: string;
  allocationId?: string;
}): AllocationHistoryEntry[] {
  const prevList = Array.isArray(params.existingHistory)
    ? params.existingHistory
    : [];

  // Fecha o histórico aberto anterior (ou sintetiza o estado anterior se ainda não existia histórico)
  const closedList: AllocationHistoryEntry[] =
    prevList.length > 0
      ? prevList.map((entry) =>
          !entry.endedAt ? { ...entry, endedAt: params.startedAt } : entry
        )
      : [
          {
            allocationId: `alloc-init-${params.inmate.inmateId}`,
            inmateId: params.inmate.inmateId,
            admissionId: params.inmate.admission?.admissionId,
            movInternaTipo: 'ALOCACAO_INICIAL_TRIAGEM',
            pavilionId: params.inmate.pavilionId,
            blockId: params.inmate.blockId,
            cellId: params.inmate.cellId,
            regime: normalizePrisonRegime(params.inmate.admission?.penalRegime),
            startedAt:
              params.inmate.admission?.triageStartedAt ||
              params.inmate.admission?.admissionDate ||
              params.startedAt,
            endedAt: params.startedAt,
            reason: 'Alocação anterior encerrada na transição interna',
            authorizedByUid: params.authorizedByUid,
            authorizedByName: params.authorizedByName
          }
        ];

  const newEntry: AllocationHistoryEntry = {
    allocationId:
      params.allocationId ||
      `alloc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    inmateId: params.inmate.inmateId,
    ...(params.inmate.admission?.admissionId
      ? { admissionId: params.inmate.admission.admissionId }
      : {}),
    movInternaTipo: params.movInternaTipo,
    pavilionId: params.pavilionId,
    ...(params.pavilionName ? { pavilionName: params.pavilionName } : {}),
    blockId: params.blockId,
    ...(params.blockName ? { blockName: params.blockName } : {}),
    cellId: params.cellId,
    ...(params.cellCode ? { cellCode: params.cellCode } : {}),
    regime: params.regime || normalizePrisonRegime(params.inmate.admission?.penalRegime),
    startedAt: params.startedAt,
    reason: params.reason,
    ...(params.documentNumber ? { documentNumber: params.documentNumber } : {}),
    authorizedByUid: params.authorizedByUid,
    authorizedByName: params.authorizedByName,
    ...(params.directorOverrideReason
      ? { directorOverrideReason: params.directorOverrideReason }
      : {})
  };

  return [newEntry, ...closedList];
}
