import type {
  Block,
  EstablishmentProfile,
  Pavilion,
  PnapUser,
  ProvinceId,
  ProvinceProfile,
  UserRole
} from '../types/pnap';
import { ESTABLISHMENTS_DATA, PROVINCES_DATA } from '../data/mockPnapData';
import { pnapStore } from '../services/pnapStore';

/**
 * Chaves de perfil permitidas no modo Avaliação Técnica.
 * O perfil CENTRAL_ADMIN (Portal Administrativo) está estritamente excluído.
 */
export type EvaluationRoleKey =
  | 'PROVINCIAL_COMMAND'
  | 'ESTABLISHMENT_DIRECTOR'
  | 'HEALTH_SPECIALIST'
  | 'PENAL_CONTROL'
  | 'REHABILITATION'
  | 'PAVILION_CHIEF'
  | 'BLOCK_CHIEF'
  | 'GATE_SECURITY'
  | 'AUDITOR_INSPECTOR';

export type EvaluationCascadeDepth = 'PROVINCE' | 'ESTABLISHMENT' | 'PAVILION' | 'BLOCK';

export interface EvaluationRoleDefinition {
  key: EvaluationRoleKey;
  userRole: Exclude<UserRole, 'CENTRAL_ADMIN'>;
  label: string;
  shortTag: string;
  rankTitle: string;
  scopeDepth: EvaluationCascadeDepth;
  hierarchyBadge: string;
  permissions: string[];
}

export const EVALUATION_ROLE_DEFINITIONS: EvaluationRoleDefinition[] = [
  {
    key: 'PROVINCIAL_COMMAND',
    userRole: 'PROVINCIAL_COMMAND',
    label: 'Direção Provincial',
    shortTag: 'DP',
    rankTitle: 'Direção Provincial dos Serviços Penitenciários',
    scopeDepth: 'PROVINCE',
    hierarchyBadge: 'Direção Provincial',
    permissions: [
      'view_province_establishments',
      'manage_province_inmates',
      'admit_release_province',
      'query_national_index',
      'view_province_logs'
    ]
  },
  {
    key: 'ESTABLISHMENT_DIRECTOR',
    userRole: 'ESTABLISHMENT_DIRECTOR',
    label: 'Diretor de Estabelecimento',
    shortTag: 'DIR',
    rankTitle: 'Diretor do Estabelecimento Prisional',
    scopeDepth: 'ESTABLISHMENT',
    hierarchyBadge: 'Estabelecimento Prisional',
    permissions: [
      'manage_intake_release',
      'approve_release',
      'manage_rehabilitation',
      'manage_visitors',
      'view_pavilion_cells',
      'query_national_index'
    ]
  },
  {
    key: 'HEALTH_SPECIALIST',
    userRole: 'HEALTH_SPECIALIST',
    label: 'Médico / Saúde Prisional',
    shortTag: 'MED',
    rankTitle: 'Médico Prisional · Especialidade Clínica',
    scopeDepth: 'ESTABLISHMENT',
    hierarchyBadge: 'Especialidade · Saúde',
    permissions: ['read_clinical_records', 'write_clinical_records']
  },
  {
    key: 'PENAL_CONTROL',
    userRole: 'PENAL_CONTROL',
    label: 'Controlo Penal',
    shortTag: 'PEN',
    rankTitle: 'Chefe de Controlo Penal e Secretaria Judicial',
    scopeDepth: 'ESTABLISHMENT',
    hierarchyBadge: 'Especialidade · Controlo Penal',
    permissions: ['manage_intake_release', 'manage_legal_processes', 'query_national_index']
  },
  {
    key: 'REHABILITATION',
    userRole: 'REHABILITATION',
    label: 'Reabilitação Penal',
    shortTag: 'REH',
    rankTitle: 'Especialista de Reabilitação Penal',
    scopeDepth: 'ESTABLISHMENT',
    hierarchyBadge: 'Especialidade · Reabilitação',
    permissions: ['manage_rehabilitation', 'allocate_cell']
  },
  {
    key: 'PAVILION_CHIEF',
    userRole: 'OPERATIONAL_OFFICER',
    label: 'Chefe de Pavilhão',
    shortTag: 'PAV',
    rankTitle: 'Chefe de Pavilhão / Secção Prisional',
    scopeDepth: 'PAVILION',
    hierarchyBadge: 'Pavilhão / Secção',
    permissions: ['view_pavilion_cells', 'register_movements', 'manage_incidents']
  },
  {
    key: 'BLOCK_CHIEF',
    userRole: 'OPERATIONAL_OFFICER',
    label: 'Chefe de Bloco',
    shortTag: 'BLK',
    rankTitle: 'Chefe de Bloco Prisional',
    scopeDepth: 'BLOCK',
    hierarchyBadge: 'Bloco',
    permissions: ['view_pavilion_cells', 'register_movements']
  },
  {
    key: 'GATE_SECURITY',
    userRole: 'GATE_SECURITY',
    label: 'Portaria & Escolta',
    shortTag: 'PRT',
    rankTitle: 'Oficial de Portaria, Visitas & Escolta',
    scopeDepth: 'ESTABLISHMENT',
    hierarchyBadge: 'Especialidade · Portaria',
    permissions: ['manage_visitors', 'register_movements']
  },
  {
    key: 'AUDITOR_INSPECTOR',
    userRole: 'AUDITOR_INSPECTOR',
    label: 'Auditor / Inspector Provincial',
    shortTag: 'AUD',
    rankTitle: 'Inspector & Auditor Provincial',
    scopeDepth: 'PROVINCE',
    hierarchyBadge: 'Direção Provincial · Auditoria',
    permissions: ['view_province_establishments', 'view_province_logs', 'query_national_index']
  }
];

export const EVALUATION_ESTABLISHMENT_ROLES: EvaluationRoleDefinition[] =
  EVALUATION_ROLE_DEFINITIONS.filter((def) => def.scopeDepth === 'ESTABLISHMENT');

export function getEvaluationRoleDefinition(key: EvaluationRoleKey): EvaluationRoleDefinition {
  return (
    EVALUATION_ROLE_DEFINITIONS.find((def) => def.key === key) || EVALUATION_ROLE_DEFINITIONS[0]
  );
}

export function getEvaluationProvincesList(): ProvinceProfile[] {
  return Object.values(PROVINCES_DATA).sort((a, b) => a.name.localeCompare(b.name, 'pt'));
}

export function getEvaluationEstablishments(provinceId: ProvinceId): EstablishmentProfile[] {
  const fromStore = pnapStore.getEstablishments(provinceId);
  return fromStore.length > 0 ? fromStore : ESTABLISHMENTS_DATA[provinceId] || [];
}

export function getEvaluationPavilions(est: EstablishmentProfile | null): Pavilion[] {
  return est?.pavilions || [];
}

export function getEvaluationBlocks(pav: Pavilion | null): Block[] {
  return pav?.blocks || [];
}

export interface BuildEvaluationUserInput {
  provinceId: ProvinceId;
  roleKey: EvaluationRoleKey;
  establishmentId?: string;
  pavilionId?: string;
  blockId?: string;
}

/**
 * Constrói um perfil institucional em memória para Avaliação Técnica.
 * Garante que CENTRAL_ADMIN nunca pode ser instanciado por este caminho.
 */
export function buildEvaluationPnapUser(input: BuildEvaluationUserInput): PnapUser {
  const roleDef = getEvaluationRoleDefinition(input.roleKey);
  const prov = PROVINCES_DATA[input.provinceId] || PROVINCES_DATA.luanda;
  const provId = prov.id as ProvinceId;
  const establishments = getEvaluationEstablishments(provId);
  const selectedEst =
    establishments.find((e) => e.establishmentId === input.establishmentId) ||
    establishments[0] ||
    null;

  const pavilions = getEvaluationPavilions(selectedEst);
  const selectedPav =
    pavilions.find((p) => p.pavilionId === input.pavilionId) || pavilions[0] || null;

  const blocks = getEvaluationBlocks(selectedPav);
  const selectedBlk =
    blocks.find((b) => b.blockId === input.blockId) || blocks[0] || null;

  const isProvinceLevel = roleDef.scopeDepth === 'PROVINCE';
  const isPavilionLevel = roleDef.scopeDepth === 'PAVILION';
  const isBlockLevel = roleDef.scopeDepth === 'BLOCK';

  const assignedEstId = !isProvinceLevel && selectedEst ? selectedEst.establishmentId : undefined;
  const assignedPavIds =
    (isPavilionLevel || isBlockLevel) && selectedPav ? [selectedPav.pavilionId] : undefined;
  const assignedBlkIds = isBlockLevel && selectedBlk ? [selectedBlk.blockId] : undefined;

  const scopeSuffix = isBlockLevel && selectedBlk
    ? ` (${selectedBlk.name})`
    : isPavilionLevel && selectedPav
    ? ` (${selectedPav.name})`
    : !isProvinceLevel && selectedEst
    ? ` (${selectedEst.code})`
    : ` (${prov.name})`;

  const uid = [
    'eval',
    provId,
    roleDef.key.toLowerCase(),
    assignedEstId || 'prov',
    assignedPavIds?.[0] || '',
    assignedBlkIds?.[0] || ''
  ]
    .filter(Boolean)
    .join('-');

  return {
    uid,
    profile: {
      uid,
      fullName: roleDef.label,
      badgeNumber: `EVAL-${prov.shortCode}-${roleDef.shortTag}`,
      rank: `${roleDef.rankTitle}${scopeSuffix}`,
      phone: prov.contactEmergency,
      email: `avaliacao.${provId}.${roleDef.shortTag.toLowerCase()}@pnap.gov.ao`,
      status: 'active'
    },
    assignments: {
      role: roleDef.userRole,
      assignedProvinceId: provId,
      ...(assignedEstId ? { assignedEstablishmentId: assignedEstId } : {}),
      ...(assignedPavIds ? { assignedPavilionIds: assignedPavIds } : {}),
      ...(assignedBlkIds ? { assignedBlockIds: assignedBlkIds } : {}),
      scopeInheritanceMode:
        isPavilionLevel || isBlockLevel ? 'EXPLICIT_ONLY' : 'INHERIT_NEW_CHILDREN',
      permissions: [...roleDef.permissions]
    },
    pinStatus: {
      hasPinConfigured: false
    }
  };
}
