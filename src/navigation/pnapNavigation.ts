import { isDevLabEnvironment } from '../utils/envGuard';
import type { UserRole } from '../types/pnap';

export type PrimaryOperationalId = 'movimentacao' | 'visitas' | 'ocorrencias';

export type SecondaryOperationalId =
  | 'espolio'
  | 'saude'
  | 'reabilitacao'
  | 'controlo_penal'
  | 'disciplina'
  | 'relatorios'
  | 'alertas'
  | 'agenda'
  | 'documentos'
  | 'laboratorio_arquivos';

export type OperationalViewId = 'home' | PrimaryOperationalId | SecondaryOperationalId;

export type SecondaryGroupId =
  | 'operacoes_complementares'
  | 'gestao_especializada'
  | 'informacao_acompanhamento';

export type AdminSectionId =
  | 'visao_nacional'
  | 'estrutura_prisional'
  | 'utilizadores'
  | 'funcoes_permissoes'
  | 'homologacoes'
  | 'catalogos_institucionais'
  | 'auditoria_historico'
  | 'seguranca_sessoes'
  | 'integracoes'
  | 'sistema_manutencao';

export type AdminGroupId = 'navegacao';

export interface PrimaryModuleMeta {
  id: PrimaryOperationalId;
  label: string;
  shortLabel: string;
  description: string;
}

export interface SecondaryModuleMeta {
  id: SecondaryOperationalId;
  group: SecondaryGroupId;
  label: string;
  subtitle: string;
  status: 'PREPARATION' | 'INTEGRATED_FUR' | 'INTEGRATED_FLOW';
  responsibilities: string[];
}

export interface AdminSectionMeta {
  id: AdminSectionId;
  group: AdminGroupId;
  order: number;
  label: string;
  subtitle: string;
  status: 'ACTIVE';
  minScope: 'CENTRAL_ONLY';
}

export const PRIMARY_OPERATIONAL_MODULES: PrimaryModuleMeta[] = [
  {
    id: 'movimentacao',
    label: 'Movimentação',
    shortLabel: 'Movimentação',
    description:
      'Entradas, saídas, transferências, deslocações externas, movimentos internos, passes, retornos e situação jurídico-penal.'
  },
  {
    id: 'visitas',
    label: 'Visitas',
    shortLabel: 'Visitas',
    description: 'Visitantes autorizados, portaria, check-in/out e restrições.'
  },
  {
    id: 'ocorrencias',
    label: 'Ocorrências',
    shortLabel: 'Ocorrências',
    description: 'Participação de incidentes operacionais, segurança e encaminhamento disciplinar na FUR.'
  }
];

export const SECONDARY_GROUP_LABELS: Record<SecondaryGroupId, string> = {
  operacoes_complementares: 'COMPLEMENTAR',
  gestao_especializada: 'ESPECIALIDADES',
  informacao_acompanhamento: 'ACOMPANHAMENTO'
};

export const SECONDARY_OPERATIONAL_MODULES: SecondaryModuleMeta[] = [
  // Grupo A — Operações Complementares
  {
    id: 'espolio',
    group: 'operacoes_complementares',
    label: 'Espólio',
    subtitle: 'Bens e valores dos reclusos',
    status: 'PREPARATION',
    responsibilities: [
      'Inventário de entrada e termo de depósito',
      'Custódia de valores e objetos retidos',
      'Devolução em caso de transferência ou soltura'
    ]
  },

  // Grupo B — Gestão Prisional Especializada
  {
    id: 'saude',
    group: 'gestao_especializada',
    label: 'Saúde',
    subtitle: 'Triagem 72h, isolamento, consultas e encaminhamentos',
    status: 'INTEGRATED_FLOW',
    responsibilities: [
      'Triagem de entrada (Art. 14.º NEP · 72h) e visitas diárias em isolamento (Art. 135.º)',
      'Atendimentos clínicos, prescrições de farmácia e encaminhamento externo',
      'Sigilo clínico estrito ao perfil HEALTH_SPECIALIST (apenas contadores para não-clínicos)'
    ]
  },
  {
    id: 'reabilitacao',
    group: 'gestao_especializada',
    label: 'Reabilitação',
    subtitle: 'Observação 30d, PIR/PIA, ensino, trabalho e pareceres',
    status: 'INTEGRATED_FLOW',
    responsibilities: [
      'Entrevista primária, observação 30d (Art. 16.º–20.º NEP) e prorrogação SP',
      'Planos Individuais (PIR/PIA) com versionamento e histórico por internamento',
      'Ensino/formação, trabalho/pecúlio e pareceres informativos na FUR'
    ]
  },
  {
    id: 'controlo_penal',
    group: 'gestao_especializada',
    label: 'Controlo Penal',
    subtitle: 'Prazos preventivos Art. 283.º, liquidação CPA, LC e comunicações judiciais',
    status: 'INTEGRATED_FLOW',
    responsibilities: [
      'Prazos preventivos (4/6/12/18m, complexidade, +4m, suspensões e detração)',
      'Liquidação de pena, LC (1/2, 2/3, 5/6, revogação) e execução sucessiva',
      'Trava de soltura cadeia-a-cadeia e ofícios protocolados ao Tribunal/PGR'
    ]
  },
  {
    id: 'disciplina',
    group: 'gestao_especializada',
    label: 'Disciplina',
    subtitle: 'Infrações, defesa, decisão, recurso e isolamento (Lei 8/08)',
    status: 'INTEGRATED_FLOW',
    responsibilities: [
      'Autos de infração, instrução/audição e decisão sancionatória',
      'Matriz legal Art. 88.º, recurso de 7 dias úteis e cela disciplinar',
      'Bloqueio automático de licenças, visitas e tarefas diárias na Saúde'
    ]
  },

  // Grupo C — Informação e Acompanhamento
  {
    id: 'relatorios',
    group: 'informacao_acompanhamento',
    label: 'Relatórios',
    subtitle: 'Mapas estatísticos e extratos',
    status: 'PREPARATION',
    responsibilities: [
      'Relatórios diários de população e lotação da unidade',
      'Mapas comparativos por estatuto jurídico e género',
      'Exportação institucional validada'
    ]
  },
  {
    id: 'alertas',
    group: 'informacao_acompanhamento',
    label: 'Alertas',
    subtitle: 'Prazos, restrições e avisos',
    status: 'PREPARATION',
    responsibilities: [
      'Vencimento de prazos de prisão preventiva',
      'Reclusos com restrição sanitária ou bloqueio de visitas',
      'Transferências pendentes de receção'
    ]
  },
  {
    id: 'agenda',
    group: 'informacao_acompanhamento',
    label: 'Agenda',
    subtitle: 'Vista agregada read-only · Prazos, escoltas e alertas',
    status: 'INTEGRATED_FLOW',
    responsibilities: [
      'Calendário de apresentações em Tribunal e PGR',
      'Consultas hospitalares externas agendadas',
      'Escalas de escolta e portaria'
    ]
  },
  {
    id: 'documentos',
    group: 'informacao_acompanhamento',
    label: 'Documentos',
    subtitle: 'Alvarás, guias e certidões',
    status: 'INTEGRATED_FUR',
    responsibilities: [
      'Repositório documental anexado à Ficha Única',
      'Mandados de condução, acórdãos e alvarás de soltura',
      'Rastreabilidade de emissão e registo'
    ]
  },
  {
    id: 'laboratorio_arquivos',
    group: 'informacao_acompanhamento',
    label: 'Lab. Arquivos (DEV)',
    subtitle: 'Sandbox de testes 9 categorias e 12 cenários',
    status: 'INTEGRATED_FLOW',
    responsibilities: [
      'Massa sintética isolada em memória (50 FURs nas 21 províncias)',
      'Consulta prévia nacional com classificação EXATA/PROVÁVEL/DUVIDOSA',
      'Execução dos 12 cenários sem impacto na base oficial'
    ]
  }
];

export function getVisibleSecondaryModules(): SecondaryModuleMeta[] {
  const showDevLab = isDevLabEnvironment();
  return SECONDARY_OPERATIONAL_MODULES.filter(
    (m) => m.id !== 'laboratorio_arquivos' || showDevLab
  );
}

export const ADMIN_GROUP_LABELS: Record<AdminGroupId, string> = {
  navegacao: 'NAVEGAÇÃO'
};

export const ADMIN_SECTIONS: AdminSectionMeta[] = [
  {
    id: 'visao_nacional',
    group: 'navegacao',
    order: 1,
    label: 'Visão Nacional',
    subtitle: 'Indicadores gerais das 21 províncias (RDPA 2024), estabelecimentos, população prisional e alertas',
    status: 'ACTIVE',
    minScope: 'CENTRAL_ONLY'
  },
  {
    id: 'estrutura_prisional',
    group: 'navegacao',
    order: 2,
    label: 'Estrutura Prisional',
    subtitle: 'Províncias, estabelecimentos, pavilhões, blocos, celas e capacidades instaladas',
    status: 'ACTIVE',
    minScope: 'CENTRAL_ONLY'
  },
  {
    id: 'utilizadores',
    group: 'navegacao',
    order: 3,
    label: 'Utilizadores',
    subtitle: 'Criar contas, associar funcionários a províncias e estabelecimentos, suspender e reactivar acessos',
    status: 'ACTIVE',
    minScope: 'CENTRAL_ONLY'
  },
  {
    id: 'funcoes_permissoes',
    group: 'navegacao',
    order: 4,
    label: 'Funções e Permissões',
    subtitle: 'Perfis institucionais, matriz RBAC, módulos permitidos e limites territoriais',
    status: 'ACTIVE',
    minScope: 'CENTRAL_ONLY'
  },
  {
    id: 'homologacoes',
    group: 'navegacao',
    order: 5,
    label: 'Homologações',
    subtitle: 'Aprovar estruturas, alterações institucionais e capacidade instalada submetidas pelas províncias',
    status: 'ACTIVE',
    minScope: 'CENTRAL_ONLY'
  },
  {
    id: 'catalogos_institucionais',
    group: 'navegacao',
    order: 6,
    label: 'Catálogos Institucionais',
    subtitle: 'Tipos de admissão, modalidades de saída, regimes, categorias e parâmetros institucionais',
    status: 'ACTIVE',
    minScope: 'CENTRAL_ONLY'
  },
  {
    id: 'auditoria_historico',
    group: 'navegacao',
    order: 7,
    label: 'Auditoria e Histórico',
    subtitle: 'Registo imutável de acessos, alterações, bloqueios e rastreabilidade por instituição',
    status: 'ACTIVE',
    minScope: 'CENTRAL_ONLY'
  },
  {
    id: 'seguranca_sessoes',
    group: 'navegacao',
    order: 8,
    label: 'Segurança e Sessões',
    subtitle: 'MFA, segunda verificação individual, sessões activas, tentativas bloqueadas e revogação',
    status: 'ACTIVE',
    minScope: 'CENTRAL_ONLY'
  },
  {
    id: 'integracoes',
    group: 'navegacao',
    order: 9,
    label: 'Integrações',
    subtitle: 'Firebase Auth, Cloud Firestore Enterprise, API oficial PNAP e estado das integrações',
    status: 'ACTIVE',
    minScope: 'CENTRAL_ONLY'
  },
  {
    id: 'sistema_manutencao',
    group: 'navegacao',
    order: 10,
    label: 'Sistema e Manutenção',
    subtitle: 'Parâmetros gerais, estado dos serviços, esquema FUR e diagnóstico institucional',
    status: 'ACTIVE',
    minScope: 'CENTRAL_ONLY'
  }
];

export function canEnterAdminPanel(role: UserRole): boolean {
  return role === 'CENTRAL_ADMIN';
}

export function canAccessAdminSection(role: UserRole, section: AdminSectionMeta): boolean {
  if (!canEnterAdminPanel(role)) return false;
  if (section.minScope === 'CENTRAL_ONLY') {
    return role === 'CENTRAL_ADMIN';
  }
  return true;
}

