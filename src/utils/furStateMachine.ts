import type { CustodyState, Inmate } from '../types/pnap';

export type FurStatus =
  | 'NEW_OR_LIBERTADO'
  | 'INTERNADO_ATIVO'
  | 'EM_CONDUCAO_EXTERNA'
  | 'EM_LICENCA_SAIDA'
  | 'ATRASO_LICENCA'
  | 'EM_TRANSITO_TRANSFERENCIA'
  | 'EVADIDO'
  | 'LIBERTADO'
  | 'FALECIDO';

export type FurEvent =
  | 'REGISTAR_INTERNAMENTO'
  | 'MOVER_INTERNA'
  | 'INICIAR_CONDUCAO'
  | 'SAIR_LICENCA'
  | 'SAIR_TRANSFERENCIA'
  | 'REGISTAR_EVASAO'
  | 'EXECUTAR_SOLTURA'
  | 'REGISTAR_OBITO'
  | 'RETORNAR_CONDUCAO'
  | 'EVADIR_PERCURSO'
  | 'RETORNAR_LICENCA'
  | 'CRON_EXPIRAR_LICENCA'
  | 'CONVERTER_EVASAO'
  | 'CONFIRMAR_RECEPCAO'
  | 'CAPTURAR_REINGRESSAR';

export interface FurTransitionRule {
  event: FurEvent;
  to: FurStatus;
  guard: string;
}

export interface FurStatusMetadata {
  furStatus: Exclude<FurStatus, 'NEW_OR_LIBERTADO'>;
  label: string;
  countsInEffectiveRoster: boolean;
  effectiveRosterLabel: string;
  occupiesPhysicalCell: boolean;
  physicalCellLabel: string;
  countsSentenceTime: boolean;
  sentenceTimeLabel: string;
  operationalDescription: string;
}

export const FUR_STATUS_METADATA: Record<
  Exclude<FurStatus, 'NEW_OR_LIBERTADO'>,
  FurStatusMetadata
> = {
  INTERNADO_ATIVO: {
    furStatus: 'INTERNADO_ATIVO',
    label: 'Internado Ativo',
    countsInEffectiveRoster: true,
    effectiveRosterLabel: 'SIM',
    occupiesPhysicalCell: true,
    physicalCellLabel: 'SIM',
    countsSentenceTime: true,
    sentenceTimeLabel: 'SIM',
    operationalDescription: 'Estado base. Recluso presente no estabelecimento.'
  },
  EM_CONDUCAO_EXTERNA: {
    furStatus: 'EM_CONDUCAO_EXTERNA',
    label: 'Em Condução Externa',
    countsInEffectiveRoster: true,
    effectiveRosterLabel: 'SIM (Ausente Temp.)',
    occupiesPhysicalCell: true,
    physicalCellLabel: 'SIM (Reservada)',
    countsSentenceTime: true,
    sentenceTimeLabel: 'SIM',
    operationalDescription: 'Sob escolta externa (Tribunal, PGR, Hospital, Ato Civil).'
  },
  EM_LICENCA_SAIDA: {
    furStatus: 'EM_LICENCA_SAIDA',
    label: 'Em Licença de Saída',
    countsInEffectiveRoster: true,
    effectiveRosterLabel: 'SIM (Ausente Temp.)',
    occupiesPhysicalCell: true,
    physicalCellLabel: 'SIM (Reservada)',
    countsSentenceTime: true,
    sentenceTimeLabel: 'SIM',
    operationalDescription: 'Ausência autorizada (Ordinária 48h, Prolongada, Extraordinária).'
  },
  ATRASO_LICENCA: {
    furStatus: 'ATRASO_LICENCA',
    label: 'Atraso de Licença',
    countsInEffectiveRoster: true,
    effectiveRosterLabel: 'SIM (Alerta)',
    occupiesPhysicalCell: true,
    physicalCellLabel: 'SIM (Reservada)',
    countsSentenceTime: true,
    sentenceTimeLabel: 'SIM (Provisório)',
    operationalDescription:
      'Ultrapassou data/hora limite de regresso (janela de tolerância).'
  },
  EM_TRANSITO_TRANSFERENCIA: {
    furStatus: 'EM_TRANSITO_TRANSFERENCIA',
    label: 'Em Trânsito de Transferência',
    countsInEffectiveRoster: true,
    effectiveRosterLabel: 'SIM (Origem)',
    occupiesPhysicalCell: false,
    physicalCellLabel: 'NÃO (Libertada)',
    countsSentenceTime: true,
    sentenceTimeLabel: 'SIM',
    operationalDescription:
      'Saiu da portaria de origem e aguarda check-in no EP de destino.'
  },
  EVADIDO: {
    furStatus: 'EVADIDO',
    label: 'Evadido',
    countsInEffectiveRoster: false,
    effectiveRosterLabel: 'NÃO (Baixa Anómala)',
    occupiesPhysicalCell: false,
    physicalCellLabel: 'NÃO (Libertada)',
    countsSentenceTime: false,
    sentenceTimeLabel: 'NÃO (Pausado)',
    operationalDescription:
      'Fuga confirmada ou licença revogada. Ativo para captura nacional.'
  },
  LIBERTADO: {
    furStatus: 'LIBERTADO',
    label: 'Libertado',
    countsInEffectiveRoster: false,
    effectiveRosterLabel: 'NÃO (Histórico)',
    occupiesPhysicalCell: false,
    physicalCellLabel: 'NÃO',
    countsSentenceTime: false,
    sentenceTimeLabel: 'NÃO (Encerrado)',
    operationalDescription:
      'Soltura legal executada (Cumprimento, LC, Absolvição, Indulto).'
  },
  FALECIDO: {
    furStatus: 'FALECIDO',
    label: 'Falecido',
    countsInEffectiveRoster: false,
    effectiveRosterLabel: 'NÃO (Arquivo Morto)',
    occupiesPhysicalCell: false,
    physicalCellLabel: 'NÃO',
    countsSentenceTime: false,
    sentenceTimeLabel: 'NÃO (Encerrado)',
    operationalDescription: 'Óbito atestado. Bloqueia qualquer reativação futura.'
  }
};

export const FUR_STATE_MACHINE: Record<FurStatus, readonly FurTransitionRule[]> = {
  // 1. ESTADO INICIAL / REINGRESSO NA FUR
  NEW_OR_LIBERTADO: [
    {
      event: 'REGISTAR_INTERNAMENTO',
      to: 'INTERNADO_ATIVO',
      guard: 'idade >= 16 && hasMandado()'
    }
  ],

  // 2. ESTADO BASE (ÚNICO QUE PERMITE INICIAR MOVIMENTAÇÕES)
  INTERNADO_ATIVO: [
    { event: 'MOVER_INTERNA', to: 'INTERNADO_ATIVO', guard: 'validaRegrasCela()' },
    {
      event: 'INICIAR_CONDUCAO',
      to: 'EM_CONDUCAO_EXTERNA',
      guard: "conducao.status == 'AUTORIZADA'"
    },
    {
      event: 'SAIR_LICENCA',
      to: 'EM_LICENCA_SAIDA',
      guard: "licenca.status == 'AUTORIZADA'"
    },
    {
      event: 'SAIR_TRANSFERENCIA',
      to: 'EM_TRANSITO_TRANSFERENCIA',
      guard: "transferencia.status == 'AUTORIZADA'"
    },
    { event: 'REGISTAR_EVASAO', to: 'EVADIDO', guard: 'hasAutoEvasao()' },
    {
      event: 'EXECUTAR_SOLTURA',
      to: 'LIBERTADO',
      guard: '!hasOutrosProcessosAtivos() && hasMandadoSoltura()'
    },
    { event: 'REGISTAR_OBITO', to: 'FALECIDO', guard: 'hasCertificadoObito()' }
  ],

  // 3. AUSÊNCIAS TEMPORÁRIAS
  EM_CONDUCAO_EXTERNA: [
    {
      event: 'RETORNAR_CONDUCAO',
      to: 'INTERNADO_ATIVO',
      guard: 'revistaPortariaConcluida()'
    },
    {
      event: 'EVADIR_PERCURSO',
      to: 'EVADIDO',
      guard: 'hasAutoEvasao() && abreInqueritoEscolta()'
    },
    { event: 'REGISTAR_OBITO', to: 'FALECIDO', guard: 'hasCertificadoObito()' }
  ],

  EM_LICENCA_SAIDA: [
    { event: 'RETORNAR_LICENCA', to: 'INTERNADO_ATIVO', guard: 'dentroDoPrazo()' },
    {
      event: 'CRON_EXPIRAR_LICENCA',
      to: 'ATRASO_LICENCA',
      guard: 'now() > data_hora_limite_regresso'
    },
    {
      event: 'CONVERTER_EVASAO',
      to: 'EVADIDO',
      guard: 'decisaoDiretorRevogacao()'
    },
    { event: 'REGISTAR_OBITO', to: 'FALECIDO', guard: 'hasCertificadoObito()' }
  ],

  ATRASO_LICENCA: [
    {
      event: 'RETORNAR_LICENCA',
      to: 'INTERNADO_ATIVO',
      guard: 'apresentouJustificativoValido() || recapturaOuVoluntario()'
    },
    {
      event: 'CONVERTER_EVASAO',
      to: 'EVADIDO',
      guard: 'janelaToleranciaExpirou()'
    },
    { event: 'REGISTAR_OBITO', to: 'FALECIDO', guard: 'hasCertificadoObito()' }
  ],

  // 4. TRÂNSITO
  EM_TRANSITO_TRANSFERENCIA: [
    {
      event: 'CONFIRMAR_RECEPCAO',
      to: 'INTERNADO_ATIVO',
      guard: 'checkInDestinoOK()'
    },
    { event: 'EVADIR_PERCURSO', to: 'EVADIDO', guard: 'hasAutoEvasao()' },
    { event: 'REGISTAR_OBITO', to: 'FALECIDO', guard: 'hasCertificadoObito()' }
  ],

  // 5. ANÓMALO & TERMINAIS
  EVADIDO: [
    {
      event: 'CAPTURAR_REINGRESSAR',
      to: 'INTERNADO_ATIVO',
      guard: 'abreProcessoDisciplinar()'
    },
    { event: 'REGISTAR_OBITO', to: 'FALECIDO', guard: 'hasCertificadoObito()' }
  ],

  LIBERTADO: [
    {
      event: 'REGISTAR_INTERNAMENTO',
      to: 'INTERNADO_ATIVO',
      guard: 'idade >= 16 && hasMandado()'
    }
  ],

  FALECIDO: [] // Bloqueio absoluto no backend e BD
};

/**
 * Estados de custódia que contam no efetivo oficial do estabelecimento (Modelo 4).
 * Inclui EM_TRANSITO_TRANSFERENCIA (na origem) e ATRASO_LICENCA (em alerta).
 */
export const ROSTER_EFFECTIVE_CUSTODY_STATES: readonly CustodyState[] = [
  'ATIVO_NA_UNIDADE',
  'EM_DILIGENCIA_EXTERNA',
  'HOSPITALIZADO_EXTERNO',
  'EM_ATIVIDADE_PRODUTIVA_EXTERNA',
  'EM_PASSE_EXTRAPENAL',
  'NAO_RETORNADO_PASSE',
  'EM_TRANSITO_TRANSFERENCIA'
];

/**
 * Estados de custódia que mantêm uma cela física ocupada/reservada no EP.
 * EM_TRANSITO_TRANSFERENCIA liberta a cela na saída física da origem.
 * NAO_RETORNADO_PASSE (ATRASO_LICENCA) reserva a cela durante a janela de tolerância.
 */
export const PHYSICAL_CELL_HOLDING_STATES: readonly CustodyState[] = [
  'ATIVO_NA_UNIDADE',
  'EM_DILIGENCIA_EXTERNA',
  'HOSPITALIZADO_EXTERNO',
  'EM_ATIVIDADE_PRODUTIVA_EXTERNA',
  'EM_PASSE_EXTRAPENAL',
  'NAO_RETORNADO_PASSE'
];

export function resolveCustodyFromInmate(
  inmate?: Pick<Inmate, 'custodyState' | 'currentStatus'> | null
): CustodyState {
  if (!inmate) return 'PRE_ADMISSAO';
  if (inmate.custodyState) return inmate.custodyState;
  switch (inmate.currentStatus) {
    case 'ATIVO':
      return 'ATIVO_NA_UNIDADE';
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

export function toCanonicalFurStatus(
  custodyState?: CustodyState | null
): FurStatus {
  switch (custodyState) {
    case undefined:
    case null:
    case 'PRE_ADMISSAO':
      return 'NEW_OR_LIBERTADO';
    case 'ATIVO_NA_UNIDADE':
      return 'INTERNADO_ATIVO';
    case 'EM_DILIGENCIA_EXTERNA':
    case 'HOSPITALIZADO_EXTERNO':
    case 'EM_ATIVIDADE_PRODUTIVA_EXTERNA':
      return 'EM_CONDUCAO_EXTERNA';
    case 'EM_PASSE_EXTRAPENAL':
      return 'EM_LICENCA_SAIDA';
    case 'NAO_RETORNADO_PASSE':
      return 'ATRASO_LICENCA';
    case 'EM_TRANSITO_TRANSFERENCIA':
      return 'EM_TRANSITO_TRANSFERENCIA';
    case 'EVADIDO':
      return 'EVADIDO';
    case 'LIBERTADO':
      return 'LIBERTADO';
    case 'FALECIDO':
      return 'FALECIDO';
    default:
      return 'INTERNADO_ATIVO';
  }
}

export function getFurStatusMetadata(
  custodyState?: CustodyState | null
): FurStatusMetadata {
  const status = toCanonicalFurStatus(custodyState);
  if (status === 'NEW_OR_LIBERTADO') {
    return FUR_STATUS_METADATA.INTERNADO_ATIVO;
  }
  return FUR_STATUS_METADATA[status];
}

export interface FurTransitionEvaluation {
  allowed: boolean;
  fromStatus: FurStatus;
  toStatus?: FurStatus;
  event: FurEvent;
  guard?: string;
  reason?: string;
}

export function evaluateFurTransition(
  currentCustodyState: CustodyState | undefined | null,
  event: FurEvent
): FurTransitionEvaluation {
  const fromStatus = toCanonicalFurStatus(currentCustodyState);
  if (fromStatus === 'FALECIDO') {
    return {
      allowed: false,
      fromStatus,
      event,
      reason:
        'Transição bloqueada (Estado Terminal): FUR possui ÓBITO confirmado e não aceita nenhuma operação.'
    };
  }
  const rules = FUR_STATE_MACHINE[fromStatus] || [];
  const matched = rules.find((r) => r.event === event);
  if (!matched) {
    const allowedList =
      rules.length > 0 ? rules.map((r) => r.event).join(', ') : 'nenhuma';
    return {
      allowed: false,
      fromStatus,
      event,
      reason: `Transição inválida na State Machine da FUR: evento "${event}" não é permitido a partir do estado "${fromStatus}" (eventos válidos: ${allowedList}).`
    };
  }
  return {
    allowed: true,
    fromStatus,
    toStatus: matched.to,
    event,
    guard: matched.guard
  };
}

export interface FurCapabilities {
  custodyState: CustodyState;
  furStatus: FurStatus;
  metadata: FurStatusMetadata;
  isTerminalDeceased: boolean;
  isBaseInternadoAtivo: boolean;
  canMoveInternal: boolean;
  canStartConduction: boolean;
  canRequestLicense: boolean;
  canStartTransfer: boolean;
  canExecuteRelease: boolean;
  canReturnConduction: boolean;
  canEscapeInRoute: boolean;
  canReturnLicense: boolean;
  canFlagLicenseOverdue: boolean;
  canConvertLicenseToEscape: boolean;
  canReceiveTransfer: boolean;
  canRecapture: boolean;
  canRegisterEscape: boolean;
  canRegisterDeath: boolean;
  canReenterFromLiberty: boolean;
  blockedActionReason: string | null;
}

export function getAllowedFurCapabilities(
  inmate?: Pick<Inmate, 'custodyState' | 'currentStatus' | 'isTerminalClosure'> | null
): FurCapabilities {
  const custodyState: CustodyState = inmate?.isTerminalClosure
    ? 'FALECIDO'
    : resolveCustodyFromInmate(inmate);
  const furStatus = toCanonicalFurStatus(custodyState);
  const metadata = getFurStatusMetadata(custodyState);

  const can = (ev: FurEvent) => evaluateFurTransition(custodyState, ev).allowed;
  const isBaseInternadoAtivo = furStatus === 'INTERNADO_ATIVO';

  let blockedActionReason: string | null = null;
  if (!isBaseInternadoAtivo) {
    blockedActionReason = `Recluso no estado ${furStatus} (${custodyState}). Transferências, Conduções, Licenças, Movimentação Interna e Solturas só podem ser iniciadas em INTERNADO_ATIVO.`;
  }

  return {
    custodyState,
    furStatus,
    metadata,
    isTerminalDeceased: furStatus === 'FALECIDO',
    isBaseInternadoAtivo,
    canMoveInternal: can('MOVER_INTERNA'),
    canStartConduction: can('INICIAR_CONDUCAO'),
    canRequestLicense: can('SAIR_LICENCA'),
    canStartTransfer: can('SAIR_TRANSFERENCIA'),
    canExecuteRelease: can('EXECUTAR_SOLTURA'),
    canReturnConduction: can('RETORNAR_CONDUCAO'),
    canEscapeInRoute: can('EVADIR_PERCURSO'),
    canReturnLicense: can('RETORNAR_LICENCA'),
    canFlagLicenseOverdue: can('CRON_EXPIRAR_LICENCA'),
    canConvertLicenseToEscape: can('CONVERTER_EVASAO'),
    canReceiveTransfer: can('CONFIRMAR_RECEPCAO'),
    canRecapture: can('CAPTURAR_REINGRESSAR'),
    canRegisterEscape: can('REGISTAR_EVASAO'),
    canRegisterDeath: can('REGISTAR_OBITO'),
    canReenterFromLiberty: can('REGISTAR_INTERNAMENTO'),
    blockedActionReason
  };
}
