import type {
  Block,
  Cell,
  EstablishmentProfile,
  HierarchyScopeLevel,
  Inmate,
  NationalInmateIndexItem,
  Pavilion,
  PnapUser,
  ProvinceId,
  ScopeInheritanceMode,
  UserAssignment,
  UserPinStatus,
  UserRole,
  UserSecurityRecord
} from '../types/pnap';
import type {
  OperationalViewId,
  PrimaryOperationalId,
  SecondaryOperationalId
} from '../navigation/pnapNavigation';

export type PrimaryAreaId = 'home' | PrimaryOperationalId | 'more';

export interface RoleWorkspacePolicy {
  role: UserRole;
  roleTitle: string;
  defaultArea: PrimaryAreaId;
  defaultModule?: SecondaryOperationalId;
  allowedPrimaryAreas: PrimaryAreaId[];
  allowedSecondaryModules: SecondaryOperationalId[];
  canAccessOperationalHome: boolean;
  canAccessNationalIndexCrossProvince: boolean;
  canAccessAdminGate: boolean;
  readOnlyMode: boolean;
}

export const ROLE_WORKSPACE_POLICY: Record<UserRole, RoleWorkspacePolicy> = {
  CENTRAL_ADMIN: {
    role: 'CENTRAL_ADMIN',
    roleTitle: 'Direcção Geral PNAP (Administração Central)',
    defaultArea: 'home',
    allowedPrimaryAreas: ['home', 'movimentacao', 'visitas', 'ocorrencias', 'more'],
    allowedSecondaryModules: [
      'agenda',
      'controlo_penal',
      'reabilitacao',
      'disciplina',
      'documentos',
      'relatorios',
      'espolio',
      'alertas',
      'laboratorio_arquivos'
    ],
    canAccessOperationalHome: true,
    canAccessNationalIndexCrossProvince: true,
    canAccessAdminGate: true,
    readOnlyMode: false
  },
  PROVINCIAL_COMMAND: {
    role: 'PROVINCIAL_COMMAND',
    roleTitle: 'Comando Provincial',
    defaultArea: 'home',
    allowedPrimaryAreas: ['home', 'movimentacao', 'visitas', 'ocorrencias', 'more'],
    allowedSecondaryModules: ['agenda', 'controlo_penal', 'reabilitacao', 'disciplina', 'documentos', 'relatorios'],
    canAccessOperationalHome: true,
    canAccessNationalIndexCrossProvince: true,
    canAccessAdminGate: false,
    readOnlyMode: false
  },
  ESTABLISHMENT_DIRECTOR: {
    role: 'ESTABLISHMENT_DIRECTOR',
    roleTitle: 'Direcção do Estabelecimento Prisional',
    defaultArea: 'home',
    allowedPrimaryAreas: ['home', 'movimentacao', 'visitas', 'ocorrencias', 'more'],
    allowedSecondaryModules: ['agenda', 'controlo_penal', 'reabilitacao', 'disciplina', 'documentos', 'relatorios'],
    canAccessOperationalHome: true,
    canAccessNationalIndexCrossProvince: true,
    canAccessAdminGate: false,
    readOnlyMode: false
  },
  OPERATIONAL_OFFICER: {
    role: 'OPERATIONAL_OFFICER',
    roleTitle: 'Oficial Operacional',
    defaultArea: 'movimentacao',
    allowedPrimaryAreas: ['home', 'movimentacao', 'visitas', 'ocorrencias', 'more'],
    allowedSecondaryModules: ['agenda', 'controlo_penal', 'disciplina'],
    canAccessOperationalHome: true,
    canAccessNationalIndexCrossProvince: true,
    canAccessAdminGate: false,
    readOnlyMode: false
  },
  PENAL_CONTROL: {
    role: 'PENAL_CONTROL',
    roleTitle: 'Controlo Penal & Secretaria Judicial',
    defaultArea: 'more',
    defaultModule: 'controlo_penal',
    allowedPrimaryAreas: ['more', 'movimentacao', 'home', 'ocorrencias'],
    allowedSecondaryModules: ['controlo_penal', 'agenda', 'disciplina', 'documentos', 'relatorios'],
    canAccessOperationalHome: true,
    canAccessNationalIndexCrossProvince: true,
    canAccessAdminGate: false,
    readOnlyMode: false
  },
  HEALTH_SPECIALIST: {
    role: 'HEALTH_SPECIALIST',
    roleTitle: 'Saúde Prisional (Sigilo Clínico)',
    defaultArea: 'more',
    defaultModule: 'saude',
    allowedPrimaryAreas: ['more'],
    allowedSecondaryModules: ['saude', 'agenda'],
    canAccessOperationalHome: false,
    canAccessNationalIndexCrossProvince: false,
    canAccessAdminGate: false,
    readOnlyMode: false
  },
  REHABILITATION: {
    role: 'REHABILITATION',
    roleTitle: 'Reabilitação Penal & Classificação',
    defaultArea: 'more',
    defaultModule: 'reabilitacao',
    allowedPrimaryAreas: ['more', 'home'],
    allowedSecondaryModules: ['reabilitacao', 'agenda'],
    canAccessOperationalHome: true,
    canAccessNationalIndexCrossProvince: false,
    canAccessAdminGate: false,
    readOnlyMode: false
  },
  GATE_SECURITY: {
    role: 'GATE_SECURITY',
    roleTitle: 'Portaria, Visitas & Escolta',
    defaultArea: 'visitas',
    allowedPrimaryAreas: ['visitas', 'movimentacao', 'ocorrencias', 'more'],
    allowedSecondaryModules: ['agenda'],
    canAccessOperationalHome: false,
    canAccessNationalIndexCrossProvince: false,
    canAccessAdminGate: false,
    readOnlyMode: false
  },
  AUDITOR_INSPECTOR: {
    role: 'AUDITOR_INSPECTOR',
    roleTitle: 'Inspecção & Auditoria Institucional',
    defaultArea: 'more',
    defaultModule: 'relatorios',
    allowedPrimaryAreas: ['home', 'more'],
    allowedSecondaryModules: ['agenda', 'relatorios', 'disciplina', 'documentos'],
    canAccessOperationalHome: true,
    canAccessNationalIndexCrossProvince: true,
    canAccessAdminGate: false,
    readOnlyMode: true
  }
};

export function getRoleWorkspacePolicy(role: UserRole): RoleWorkspacePolicy {
  return ROLE_WORKSPACE_POLICY[role] || ROLE_WORKSPACE_POLICY.OPERATIONAL_OFFICER;
}

export function getDefaultOperationalViewForRole(
  role: UserRole
): OperationalViewId {
  const policy = getRoleWorkspacePolicy(role);
  if (policy.defaultModule) return policy.defaultModule;
  return policy.defaultArea === 'more' ? 'agenda' : policy.defaultArea;
}

export function isRoleAllowedInPrimaryArea(role: UserRole, area: PrimaryAreaId): boolean {
  return getRoleWorkspacePolicy(role).allowedPrimaryAreas.includes(area);
}

export function isRoleAllowedInSecondaryModule(
  role: UserRole,
  moduleId: SecondaryOperationalId
): boolean {
  if (moduleId === 'saude') {
    return role === 'HEALTH_SPECIALIST';
  }
  if (moduleId === 'controlo_penal' && role === 'HEALTH_SPECIALIST') {
    return false;
  }
  return getRoleWorkspacePolicy(role).allowedSecondaryModules.includes(moduleId);
}

export function cleanScopeIdArray(values: unknown): string[] {
  if (!Array.isArray(values)) return [];
  return Array.from(
    new Set(
      values
        .map((v) => String(v || '').trim())
        .filter(Boolean)
    )
  );
}

export interface ScopeEnvelope {
  level: HierarchyScopeLevel;
  levelLabel: string;
  isGlobal: boolean;
  isProvincialCommand: boolean;
  assignedProvinceId: string;
  assignedEstablishmentId?: string;
  assignedPavilionIds: string[];
  assignedBlockIds: string[];
  assignedCellIds: string[];
  inheritanceMode: ScopeInheritanceMode;
  hasSubEstablishmentConfinement: boolean;
}

export function resolveScopeInheritanceMode(assignments: UserAssignment): ScopeInheritanceMode {
  if (assignments.scopeInheritanceMode === 'EXPLICIT_ONLY') return 'EXPLICIT_ONLY';
  if (assignments.scopeInheritanceMode === 'INHERIT_NEW_CHILDREN') return 'INHERIT_NEW_CHILDREN';
  const hasLowerNodes =
    cleanScopeIdArray(assignments.assignedPavilionIds).length > 0 ||
    cleanScopeIdArray(assignments.assignedBlockIds).length > 0 ||
    cleanScopeIdArray(assignments.assignedCellIds).length > 0;
  return hasLowerNodes ? 'EXPLICIT_ONLY' : 'INHERIT_NEW_CHILDREN';
}

export function resolveScopeEnvelope(user: PnapUser | null | undefined): ScopeEnvelope {
  if (!user) {
    return {
      level: 'TRINETO_CELA',
      levelLabel: 'Sem Sessão',
      isGlobal: false,
      isProvincialCommand: false,
      assignedProvinceId: '',
      assignedPavilionIds: [],
      assignedBlockIds: [],
      assignedCellIds: [],
      inheritanceMode: 'EXPLICIT_ONLY',
      hasSubEstablishmentConfinement: true
    };
  }

  const a = user.assignments;
  const role = a.role;
  const isGlobal =
    role === 'CENTRAL_ADMIN' ||
    (role === 'AUDITOR_INSPECTOR' && a.assignedProvinceId === 'all');
  const isProvincialCommand =
    role === 'PROVINCIAL_COMMAND' ||
    (role === 'AUDITOR_INSPECTOR' && a.assignedProvinceId !== 'all' && !a.assignedEstablishmentId);

  const pavIds = cleanScopeIdArray(a.assignedPavilionIds);
  const blkIds = cleanScopeIdArray(a.assignedBlockIds);
  const cellIds = cleanScopeIdArray(a.assignedCellIds);
  const inheritanceMode = resolveScopeInheritanceMode(a);
  const hasSubEstablishmentConfinement =
    !isGlobal &&
    !isProvincialCommand &&
    (pavIds.length > 0 || blkIds.length > 0 || cellIds.length > 0);

  let level: HierarchyScopeLevel = 'PAI_PROVINCIA';
  let levelLabel = 'Direção Provincial';

  if (isGlobal) {
    level = 'AVO_NACIONAL';
    levelLabel = 'Direcção Geral · 21 Províncias';
  } else if (cellIds.length > 0) {
    level = 'TRINETO_CELA';
    levelLabel = cellIds.length === 1 ? 'Cela Prisional' : `Celas (${cellIds.length})`;
  } else if (blkIds.length > 0) {
    level = 'BISNETO_BLOCO';
    levelLabel = blkIds.length === 1 ? 'Bloco Prisional' : `Blocos (${blkIds.length})`;
  } else if (pavIds.length > 0) {
    level = 'NETO_PAVILHAO';
    levelLabel =
      pavIds.length === 1 ? 'Pavilhão / Secção' : `Pavilhões / Secções (${pavIds.length})`;
  } else if (a.assignedEstablishmentId) {
    level = 'FILHO_ESTABELECIMENTO';
    levelLabel = 'Estabelecimento Prisional';
  }

  return {
    level,
    levelLabel,
    isGlobal,
    isProvincialCommand,
    assignedProvinceId: a.assignedProvinceId,
    ...(a.assignedEstablishmentId ? { assignedEstablishmentId: a.assignedEstablishmentId } : {}),
    assignedPavilionIds: pavIds,
    assignedBlockIds: blkIds,
    assignedCellIds: cellIds,
    inheritanceMode,
    hasSubEstablishmentConfinement
  };
}

export function formatScopeBreadcrumb(
  user: PnapUser,
  provinceName?: string,
  establishment?: EstablishmentProfile | null
): string {
  const env = resolveScopeEnvelope(user);
  if (env.isGlobal) return 'Angola (21 Províncias · RDPA 2024)';

  const parts: string[] = [provinceName || env.assignedProvinceId.toUpperCase()];
  if (env.isProvincialCommand || !env.assignedEstablishmentId) {
    return `${parts[0]} · Comando Provincial`;
  }

  parts.push(establishment?.name || env.assignedEstablishmentId);

  if (env.assignedPavilionIds.length > 0) {
    const pavNames = env.assignedPavilionIds.map((pid) => {
      const match = establishment?.pavilions?.find((p) => p.pavilionId === pid);
      return match?.name || pid;
    });
    parts.push(pavNames.length === 1 ? pavNames[0] : `${pavNames.length} Pavilhões`);
  }

  if (env.assignedBlockIds.length > 0) {
    parts.push(
      env.assignedBlockIds.length === 1
        ? env.assignedBlockIds[0]
        : `${env.assignedBlockIds.length} Blocos`
    );
  }

  if (env.assignedCellIds.length > 0) {
    parts.push(
      env.assignedCellIds.length === 1
        ? env.assignedCellIds[0]
        : `${env.assignedCellIds.length} Celas`
    );
  }

  return parts.join(' › ');
}

export interface PhysicalLocationTarget {
  provinceId: ProvinceId | string;
  establishmentId?: string;
  pavilionId?: string;
  blockId?: string;
  cellId?: string;
}

/**
 * Avalia estritamente a regra hierárquica Avô -> Pai -> Filho -> Neto -> Bisneto -> Trineto.
 * Estruturas futuras (ex: novo pavilhão/bloco/cela criado na cadeia):
 * - Se o utilizador herda o nível pai (sem confinamento explícito abaixo) e modo != EXPLICIT_ONLY sem seleção: herda automaticamente.
 * - Se o utilizador está confinado a Netos/Bisnetos/Trinetos específicos: novas estruturas irmãs ficam ISOLADAS/INVISÍVEIS até designação expressa.
 */
export function isPhysicalLocationInUserScope(
  user: PnapUser | null | undefined,
  target: PhysicalLocationTarget,
  options?: { allowUnallocatedEstablishment?: boolean }
): boolean {
  if (!user || user.profile?.status !== 'active') return false;
  const env = resolveScopeEnvelope(user);

  // Avô (Nacional)
  if (env.isGlobal) return true;

  // Pai (Província)
  if (target.provinceId !== env.assignedProvinceId) return false;
  if (env.isProvincialCommand) return true;

  // Filho (Estabelecimento)
  if (env.assignedEstablishmentId) {
    if (!target.establishmentId) {
      return Boolean(options?.allowUnallocatedEstablishment);
    }
    if (target.establishmentId !== env.assignedEstablishmentId) return false;
  }

  // Sem confinamento de subestrutura abaixo do Estabelecimento: herda todos os filhos/netos/bisnetos/trinetos futuros
  if (!env.hasSubEstablishmentConfinement) {
    return true;
  }

  // Trineto (Celas específicas) — prevalece como menor grão
  if (env.assignedCellIds.length > 0) {
    if (!target.cellId) return false;
    return env.assignedCellIds.includes(target.cellId);
  }

  // Bisneto (Blocos específicos) — herda todas as celas (incluindo futuras) dentro dos blocos atribuídos
  if (env.assignedBlockIds.length > 0) {
    if (!target.blockId) return false;
    return env.assignedBlockIds.includes(target.blockId);
  }

  // Neto (Pavilhões específicos) — herda todos os blocos e celas (incluindo futuros) dentro dos pavilhões atribuídos
  if (env.assignedPavilionIds.length > 0) {
    if (!target.pavilionId) return false;
    return env.assignedPavilionIds.includes(target.pavilionId);
  }

  return true;
}

export function isEstablishmentInUserScope(
  user: PnapUser | null | undefined,
  est: Pick<EstablishmentProfile, 'provinceId' | 'establishmentId'>
): boolean {
  if (!user || user.profile?.status !== 'active') return false;
  const env = resolveScopeEnvelope(user);
  if (env.isGlobal) return true;
  if (est.provinceId !== env.assignedProvinceId) return false;
  if (env.isProvincialCommand) return true;
  if (env.assignedEstablishmentId) {
    return est.establishmentId === env.assignedEstablishmentId;
  }
  return true;
}

export function filterEstablishmentSubtreeForUser(
  user: PnapUser | null | undefined,
  est: EstablishmentProfile
): EstablishmentProfile | null {
  if (!user || !isEstablishmentInUserScope(user, est)) return null;
  const env = resolveScopeEnvelope(user);

  if (!env.hasSubEstablishmentConfinement || !est.pavilions) {
    return est;
  }

  const filterBlockCells = (pav: Pavilion, blk: Block): Cell[] => {
    if (env.assignedCellIds.length > 0) {
      return (blk.cells || []).filter((c) => env.assignedCellIds.includes(c.cellId));
    }
    if (env.assignedBlockIds.length > 0) {
      return env.assignedBlockIds.includes(blk.blockId) ? blk.cells || [] : [];
    }
    if (env.assignedPavilionIds.length > 0) {
      return env.assignedPavilionIds.includes(pav.pavilionId) ? blk.cells || [] : [];
    }
    return blk.cells || [];
  };

  const prunedPavilions: Pavilion[] = [];
  for (const pav of est.pavilions) {
    if (
      env.assignedPavilionIds.length > 0 &&
      env.assignedBlockIds.length === 0 &&
      env.assignedCellIds.length === 0 &&
      !env.assignedPavilionIds.includes(pav.pavilionId)
    ) {
      continue;
    }

    const prunedBlocks: Block[] = [];
    for (const blk of pav.blocks || []) {
      if (
        env.assignedBlockIds.length > 0 &&
        env.assignedCellIds.length === 0 &&
        !env.assignedBlockIds.includes(blk.blockId)
      ) {
        continue;
      }
      const allowedCells = filterBlockCells(pav, blk);
      if (env.assignedCellIds.length > 0 && allowedCells.length === 0) {
        continue;
      }
      prunedBlocks.push({
        ...blk,
        cells: allowedCells
      });
    }

    if (prunedBlocks.length > 0 || (env.assignedPavilionIds.includes(pav.pavilionId) && env.assignedBlockIds.length === 0 && env.assignedCellIds.length === 0)) {
      prunedPavilions.push({
        ...pav,
        blocks: prunedBlocks
      });
    }
  }

  return {
    ...est,
    pavilions: prunedPavilions
  };
}

export function isInmateInUserScope(
  user: PnapUser | null | undefined,
  inmate: Pick<Inmate, 'provinceId' | 'establishmentId' | 'pavilionId' | 'blockId' | 'cellId'>
): boolean {
  return isPhysicalLocationInUserScope(user, {
    provinceId: inmate.provinceId,
    establishmentId: inmate.establishmentId,
    pavilionId: inmate.pavilionId,
    blockId: inmate.blockId,
    cellId: inmate.cellId
  });
}

export function isIndexItemInUserScope(
  user: PnapUser | null | undefined,
  item: Pick<
    NationalInmateIndexItem,
    'provinceId' | 'establishmentId' | 'pavilionId' | 'pavilionName' | 'blockId' | 'cellId' | 'cellCode'
  >
): boolean {
  return isPhysicalLocationInUserScope(user, {
    provinceId: item.provinceId,
    establishmentId: item.establishmentId,
    pavilionId: item.pavilionId || item.pavilionName,
    blockId: item.blockId,
    cellId: item.cellId || item.cellCode
  });
}

export function validatePinFormat(rawPin: string): { valid: boolean; normalized: string; message?: string } {
  const normalized = String(rawPin || '').trim();
  if (!/^\d+$/.test(normalized)) {
    return {
      valid: false,
      normalized,
      message: 'O PIN operacional deve conter apenas dígitos numéricos (0–9).'
    };
  }
  if (normalized.length < 4 || normalized.length > 6) {
    return {
      valid: false,
      normalized,
      message: 'O PIN operacional deve ter entre 4 e 6 dígitos numéricos.'
    };
  }
  if (/^(\d)\1{3,5}$/.test(normalized)) {
    return {
      valid: false,
      normalized,
      message: 'Escolha um PIN sem todos os dígitos repetidos (ex: evite 1111 ou 000000).'
    };
  }
  return { valid: true, normalized };
}

export function toSafePinStatus(security?: UserSecurityRecord | null): UserPinStatus {
  if (!security || !security.pinHash) {
    return { hasPinConfigured: false };
  }
  return {
    hasPinConfigured: true,
    pinLength: security.pinLength || 6,
    pinUpdatedAt: security.pinUpdatedAt,
    ...(security.lockedUntil ? { lockedUntil: security.lockedUntil } : {}),
    ...(typeof security.failedAttempts === 'number'
      ? { failedAttempts: security.failedAttempts }
      : {})
  };
}

export function sanitizePnapUserForClient(
  rawUser: PnapUser & { security?: UserSecurityRecord }
): PnapUser {
  const { security, ...rest } = rawUser;
  return {
    ...rest,
    pinStatus: rest.pinStatus ?? toSafePinStatus(security)
  };
}
