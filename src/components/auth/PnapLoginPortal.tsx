import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Delete,
  DoorClosed,
  KeyRound,
  Landmark,
  Layers,
  LayoutGrid,
  Lock,
  LogIn,
  LogOut,
  RefreshCw,
  Scale,
  Shield,
  ShieldCheck,
  Star,
  UserRound
} from 'lucide-react';
import type { HierarchyScopeLevel, PnapUser, ProvinceId } from '../../types/pnap';
import type { BoundOfficerVaultProfile } from '../../utils/pinClientVault';
import { ANGOLA_PROJECTED_PROVINCES } from '../../data/angolaVectorMapData';
import { MOCK_USERS, PROVINCES_DATA, buildProvincialCommandUser } from '../../data/mockPnapData';
import {
  getDefaultOperationalViewForRole,
  getRoleWorkspacePolicy,
  resolveScopeEnvelope,
  validatePinFormat
} from '../../utils/scopePolicy';
import { isDevLabEnvironment } from '../../utils/envGuard';
import { PinDigitBoxes } from './PinDigitBoxes';

export type LoginPortalMode =
  | 'BOOTING'
  | 'GOOGLE_FIRST'
  | 'PIN_SETUP'
  | 'PIN_LOCKED'
  | 'PROVISIONING_DENIED';

interface PnapLoginPortalProps {
  mode: LoginPortalMode;
  busy?: boolean;
  errorMessage?: string | null;
  infoMessage?: string | null;
  googleReauthSuggested?: boolean;
  boundProfile?: BoundOfficerVaultProfile | null;
  authenticatedUser?: PnapUser | null;
  firebaseEmail?: string | null;
  firebaseUid?: string | null;
  isChangingExistingPin?: boolean;
  onSignInWithGoogle: () => Promise<void> | void;
  onSubmitPinUnlock: (pin: string) => Promise<void> | void;
  onSubmitPinSetup: (newPin: string, currentPin?: string) => Promise<void> | void;
  onCancelPinChange?: () => void;
  onSwitchAccount: () => Promise<void> | void;
  onRetryProvisioning?: () => Promise<void> | void;
  onReturnToPinLock?: () => void;
  onEnterDevDemoUser?: (user: PnapUser) => void;
}

interface CommandChainStep {
  id: string;
  label: string;
  scopeLevel?: HierarchyScopeLevel;
  icon: React.ComponentType<{ className?: string }>;
  dividerAfter?: boolean;
}

const COMMAND_CHAIN_STEPS: CommandChainStep[] = [
  {
    id: 'ministro',
    label: 'Ministro do Interior',
    icon: Star,
    dividerAfter: true
  },
  {
    id: 'direcao_geral',
    label: 'Direcção Geral do Serviço Penitenciário',
    scopeLevel: 'AVO_NACIONAL',
    icon: Landmark,
    dividerAfter: true
  },
  {
    id: 'direcao_provincial',
    label: 'Direcção Provincial dos Serviços Penitenciários',
    scopeLevel: 'PAI_PROVINCIA',
    icon: Shield,
    dividerAfter: true
  },
  {
    id: 'estabelecimento',
    label: 'Estabelecimento Prisional',
    scopeLevel: 'FILHO_ESTABELECIMENTO',
    icon: Building2
  },
  {
    id: 'pavilhao',
    label: 'Pavilhão / Secção',
    scopeLevel: 'NETO_PAVILHAO',
    icon: LayoutGrid
  },
  {
    id: 'bloco',
    label: 'Bloco',
    scopeLevel: 'BISNETO_BLOCO',
    icon: Layers
  },
  {
    id: 'cela',
    label: 'Cela',
    scopeLevel: 'TRINETO_CELA',
    icon: DoorClosed
  }
];

const LANDING_LABELS: Record<string, string> = {
  home: 'Mapa Operacional',
  movimentacao: 'Movimentação Prisional',
  visitas: 'Portaria & Visitas',
  ocorrencias: 'Ocorrências',
  saude: 'Saúde Prisional (Sigilo Clínico)',
  reabilitacao: 'Reabilitação Penal',
  controlo_penal: 'Controlo Penal',
  relatorios: 'Auditoria & Relatórios',
  agenda: 'Agenda Operacional'
};

export const PnapLoginPortal: React.FC<PnapLoginPortalProps> = ({
  mode,
  busy = false,
  errorMessage = null,
  infoMessage = null,
  googleReauthSuggested = false,
  boundProfile = null,
  authenticatedUser = null,
  firebaseEmail = null,
  firebaseUid = null,
  isChangingExistingPin = false,
  onSignInWithGoogle,
  onSubmitPinUnlock,
  onSubmitPinSetup,
  onCancelPinChange,
  onSwitchAccount,
  onRetryProvisioning,
  onReturnToPinLock,
  onEnterDevDemoUser
}) => {
  const [pinInput, setPinInput] = useState('');
  const [setupCurrentPin, setSetupCurrentPin] = useState('');
  const [setupPin, setSetupPin] = useState('');
  const [setupConfirmPin, setSetupConfirmPin] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [copiedUid, setCopiedUid] = useState(false);
  const [showDevLab, setShowDevLab] = useState(false);
  const [showTouchKeypad, setShowTouchKeypad] = useState(false);
  const [hoveredProvinceId, setHoveredProvinceId] = useState<ProvinceId | null>(null);

  const showDevSandbox = isDevLabEnvironment() && Boolean(onEnterDevDemoUser);

  useEffect(() => {
    setLocalError(null);
    if (mode === 'PIN_LOCKED') {
      setPinInput('');
    } else if (mode === 'PIN_SETUP') {
      setSetupCurrentPin('');
      setSetupPin('');
      setSetupConfirmPin('');
    }
  }, [mode]);

  const activeSubject = useMemo(() => {
    if (authenticatedUser) {
      const env = resolveScopeEnvelope(authenticatedUser);
      const policy = getRoleWorkspacePolicy(authenticatedUser.assignments.role);
      const defaultView = getDefaultOperationalViewForRole(authenticatedUser.assignments.role);
      const provName =
        env.assignedProvinceId === 'all'
          ? 'Angola (21 Províncias)'
          : PROVINCES_DATA[env.assignedProvinceId as ProvinceId]?.name ||
            env.assignedProvinceId.toUpperCase();
      return {
        fullName: authenticatedUser.profile.fullName,
        rank: authenticatedUser.profile.rank,
        badgeNumber: authenticatedUser.profile.badgeNumber,
        email: authenticatedUser.profile.email || firebaseEmail || '',
        roleTitle: policy.roleTitle,
        landingLabel: LANDING_LABELS[defaultView] || policy.roleTitle,
        provinceId: env.assignedProvinceId,
        provinceName: provName,
        hierarchyLevel: env.level,
        hierarchyLevelLabel: env.levelLabel,
        inheritanceMode: env.inheritanceMode
      };
    }

    if (boundProfile) {
      const policy = getRoleWorkspacePolicy(boundProfile.role);
      const defaultView = getDefaultOperationalViewForRole(boundProfile.role);
      const provName =
        boundProfile.assignedProvinceId === 'all'
          ? 'Angola (21 Províncias)'
          : PROVINCES_DATA[boundProfile.assignedProvinceId as ProvinceId]?.name ||
            boundProfile.assignedProvinceId.toUpperCase();
      return {
        fullName: boundProfile.fullName,
        rank: boundProfile.rank,
        badgeNumber: boundProfile.badgeNumber,
        email: boundProfile.email,
        roleTitle: policy.roleTitle,
        landingLabel: LANDING_LABELS[defaultView] || policy.roleTitle,
        provinceId: boundProfile.assignedProvinceId,
        provinceName: provName,
        hierarchyLevel: boundProfile.hierarchyLevel,
        hierarchyLevelLabel: boundProfile.hierarchyLevelLabel,
        inheritanceMode: boundProfile.scopeInheritanceMode
      };
    }

    return null;
  }, [authenticatedUser, boundProfile, firebaseEmail]);

  const activeScopeIndex = useMemo(() => {
    if (!activeSubject) return -1;
    return COMMAND_CHAIN_STEPS.findIndex((s) => s.scopeLevel === activeSubject.hierarchyLevel);
  }, [activeSubject]);

  const targetAutoSubmitLength = useMemo(() => {
    const savedLen = boundProfile?.pinLength;
    if (savedLen && savedLen >= 4 && savedLen <= 6) return savedLen;
    return 6;
  }, [boundProfile?.pinLength]);

  const submitPinCandidate = useCallback(
    (candidate: string) => {
      if (busy) return;
      const fmt = validatePinFormat(candidate);
      if (!fmt.valid) {
        setLocalError(fmt.message || 'Introduza o PIN numérico (4 a 6 dígitos).');
        return;
      }
      setLocalError(null);
      void onSubmitPinUnlock(fmt.normalized);
    },
    [busy, onSubmitPinUnlock]
  );

  const handleSubmitUnlock = (e?: React.FormEvent) => {
    e?.preventDefault();
    submitPinCandidate(pinInput);
  };

  const handleSubmitSetup = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (busy) return;
    const fmt = validatePinFormat(setupPin);
    if (!fmt.valid) {
      setLocalError(fmt.message || 'PIN inválido.');
      return;
    }
    if (fmt.normalized !== setupConfirmPin.trim()) {
      setLocalError('A confirmação do PIN não coincide.');
      return;
    }
    if (isChangingExistingPin && setupCurrentPin.trim()) {
      const currFmt = validatePinFormat(setupCurrentPin);
      if (!currFmt.valid) {
        setLocalError('O PIN atual deve conter 4 a 6 dígitos numéricos.');
        return;
      }
      if (currFmt.normalized === fmt.normalized) {
        setLocalError('Escolha um novo PIN diferente do atual.');
        return;
      }
      setLocalError(null);
      void onSubmitPinSetup(fmt.normalized, currFmt.normalized);
      return;
    }
    setLocalError(null);
    void onSubmitPinSetup(fmt.normalized);
  };

  const handleCopyUid = async () => {
    if (!firebaseUid) return;
    try {
      await navigator.clipboard.writeText(firebaseUid);
      setCopiedUid(true);
      setTimeout(() => setCopiedUid(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleTouchDigit = (digit: string) => {
    if (busy || mode !== 'PIN_LOCKED') return;
    setLocalError(null);
    setPinInput((prev) => (prev.length >= 6 ? prev : `${prev}${digit}`));
  };

  const handleTouchBackspace = () => {
    if (busy || mode !== 'PIN_LOCKED') return;
    setLocalError(null);
    setPinInput((prev) => prev.slice(0, -1));
  };

  const highlightedProvinceId: ProvinceId = useMemo(() => {
    if (hoveredProvinceId && (!activeSubject || activeSubject.provinceId === 'all')) {
      return hoveredProvinceId;
    }
    if (activeSubject && activeSubject.provinceId !== 'all') {
      return activeSubject.provinceId as ProvinceId;
    }
    return 'luanda';
  }, [activeSubject, hoveredProvinceId]);

  const highlightedProvinceMeta = useMemo(
    () => ANGOLA_PROJECTED_PROVINCES.find((p) => p.provinceId === highlightedProvinceId),
    [highlightedProvinceId]
  );

  const displayedError = localError || errorMessage;

  return (
    <div className="pnap-portal-canvas min-h-[100dvh] w-full text-slate-100 relative overflow-x-hidden flex flex-col justify-between selection:bg-blue-600 selection:text-white">
      {/* Faixa decorativa cromática discreta no canto superior direito (sem brasões inventados) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 right-0 w-[440px] h-[190px] opacity-65 overflow-hidden"
      >
        <div
          className="absolute -top-16 -right-12 w-[480px] h-36 -rotate-12 blur-[1px]"
          style={{
            background:
              'linear-gradient(180deg, rgba(185,28,28,0.85) 0%, rgba(153,27,27,0.7) 48%, rgba(7,10,18,0.92) 52%, rgba(7,10,18,0.2) 100%)'
          }}
        />
      </div>

      {/* Conteúdo Principal Centrado */}
      <div className="relative z-10 w-full max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6 pb-3 flex-1 flex flex-col justify-between gap-4 sm:gap-5">
        {/* Cabeçalho Institucional */}
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-3.5 sm:gap-5">
            {/* Selo Institucional Oficial Reutilizado (Lucide Shield sem inventar brasão) */}
            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-gradient-to-b from-amber-300/20 via-blue-900/60 to-[#06142b] border-2 border-[#f5b82e]/75 shadow-[0_0_24px_rgba(245,184,46,0.22)] flex items-center justify-center shrink-0">
              <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-[#09224a] border border-sky-400/35 flex items-center justify-center text-[#f5b82e]">
                <Shield className="w-6 h-6 sm:w-7 sm:h-7 stroke-[2]" />
              </div>
            </div>

            {/* Designação Oficial */}
            <div className="min-w-0 leading-tight">
              <div className="font-pnap-serif text-xs sm:text-sm font-bold tracking-[0.12em] text-white uppercase">
                República de Angola
              </div>
              <div className="font-pnap-serif text-xs sm:text-sm font-semibold tracking-[0.08em] text-slate-100 uppercase mt-0.5">
                Ministério do Interior
              </div>
              <div className="font-pnap-serif text-sm sm:text-base font-bold tracking-[0.09em] text-[#f5b82e] uppercase mt-0.5">
                Serviço Penitenciário
              </div>
            </div>

            {/* Separador Vertical Dourado */}
            <div
              aria-hidden="true"
              className="hidden sm:block w-[1.5px] h-14 bg-gradient-to-b from-[#f5b82e]/30 via-[#f5b82e] to-[#f5b82e]/30"
            />

            {/* Marca PNAP */}
            <div className="min-w-0">
              <div className="font-pnap-serif text-3xl sm:text-4xl font-extrabold tracking-[0.08em] text-white leading-none">
                PNAP
              </div>
              <div className="text-xs sm:text-[13px] text-slate-200 leading-snug mt-1">
                Plataforma Nacional de
                <span className="block">Administração Prisional</span>
              </div>
            </div>
          </div>
        </header>

        {/* Grelha Principal de Dois Painéis */}
        <main className="grid grid-cols-1 lg:grid-cols-[1.14fr_0.86fr] gap-5 xl:gap-7 items-stretch my-auto">
          {/* Painel Esquerdo: Mapa Vetorial de Angola + Cadeia de Comando + Indicadores de Segurança */}
          <section
            aria-label="Mapa territorial e cadeia de comando"
            className="pnap-glass-panel rounded-2xl p-4 sm:p-6 flex flex-col justify-between gap-4"
          >
            <div className="grid grid-cols-1 md:grid-cols-[1.03fr_0.97fr] gap-4 sm:gap-5 items-center flex-1">
              {/* Sub-coluna Mapa SVG de Angola (21 Províncias RDPA 2024) */}
              <div className="flex flex-col items-center justify-center relative">
                <div className="w-full max-w-[330px] aspect-[500/540] relative flex items-center justify-center">
                  <svg
                    viewBox="0 0 500 550"
                    className="w-full h-full select-none overflow-visible"
                    role="img"
                    aria-label="Mapa vectorial das 21 províncias de Angola"
                  >
                    <defs>
                      <filter id="pnap-map-glow" x="-15%" y="-15%" width="130%" height="130%">
                        <feDropShadow
                          dx="0"
                          dy="0"
                          stdDeviation="4.5"
                          floodColor="#38bdf8"
                          floodOpacity="0.45"
                        />
                      </filter>
                      <linearGradient id="pnap-province-gold" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#fde047" />
                        <stop offset="52%" stopColor="#f59e0b" />
                        <stop offset="100%" stopColor="#d97706" />
                      </linearGradient>
                      <radialGradient id="pnap-beacon-glow" cx="50%" cy="50%" r="50%">
                        <stop offset="0%" stopColor="#fef9c3" stopOpacity="1" />
                        <stop offset="45%" stopColor="#fbbf24" stopOpacity="0.65" />
                        <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
                      </radialGradient>
                    </defs>

                    <g filter="url(#pnap-map-glow)">
                      {ANGOLA_PROJECTED_PROVINCES.map((prov) => {
                        const isHighlighted = prov.provinceId === highlightedProvinceId;
                        const canHover = !activeSubject || activeSubject.provinceId === 'all';
                        return (
                          <path
                            key={prov.code}
                            d={prov.pathD}
                            fill={isHighlighted ? 'url(#pnap-province-gold)' : '#0a2b5e'}
                            fillOpacity={isHighlighted ? 0.96 : 0.84}
                            stroke={isHighlighted ? '#fef08a' : '#60a5fa'}
                            strokeWidth={isHighlighted ? 1.8 : 0.95}
                            strokeLinejoin="round"
                            className={
                              canHover
                                ? 'cursor-pointer transition-colors duration-150 hover:fill-[#14448f]'
                                : 'transition-colors duration-150'
                            }
                            onMouseEnter={() => {
                              if (canHover) setHoveredProvinceId(prov.provinceId);
                            }}
                            onMouseLeave={() => {
                              if (canHover) setHoveredProvinceId(null);
                            }}
                          />
                        );
                      })}
                    </g>

                    {highlightedProvinceMeta && (
                      <g className="pointer-events-none">
                        <circle
                          cx={highlightedProvinceMeta.center[0]}
                          cy={highlightedProvinceMeta.center[1]}
                          r="22"
                          fill="url(#pnap-beacon-glow)"
                        />
                        <circle
                          cx={highlightedProvinceMeta.center[0]}
                          cy={highlightedProvinceMeta.center[1]}
                          r="3.6"
                          fill="#fef9c3"
                          stroke="#f59e0b"
                          strokeWidth="1.5"
                        />
                      </g>
                    )}
                  </svg>
                </div>
                <div className="text-[11px] font-medium text-sky-200/90 text-center tracking-wide">
                  {activeSubject
                    ? activeSubject.provinceId === 'all'
                      ? `Âmbito Nacional · 21 Províncias · Foco: ${highlightedProvinceMeta?.name || 'Luanda'}`
                      : `Jurisdição Ativa · ${activeSubject.provinceName}`
                    : `RDPA 2024 · ${highlightedProvinceMeta?.name || 'Luanda'} (21 Províncias)`}
                </div>
              </div>

              {/* Sub-coluna Cadeia de Comando (7 níveis institucionais) */}
              <div className="space-y-2">
                <h2 className="text-sm sm:text-[15px] font-extrabold tracking-[0.06em] text-[#f5b82e] uppercase mb-2.5">
                  Cadeia de Comando
                </h2>

                <div className="space-y-0.5">
                  {COMMAND_CHAIN_STEPS.map((step, idx) => {
                    const IconComponent = step.icon;
                    const isExactScope =
                      activeSubject && step.scopeLevel === activeSubject.hierarchyLevel;
                    const isInherited =
                      activeSubject &&
                      activeScopeIndex !== -1 &&
                      idx > activeScopeIndex &&
                      activeSubject.inheritanceMode === 'INHERIT_NEW_CHILDREN';
                    const isOutOfLowerScope =
                      activeSubject && activeScopeIndex !== -1 && idx < activeScopeIndex;

                    return (
                      <React.Fragment key={step.id}>
                        <div
                          className={`flex items-center gap-3 py-1.5 px-2 rounded-lg transition-colors ${
                            isExactScope
                              ? 'bg-[#f5b82e]/14 ring-1 ring-[#f5b82e]/50'
                              : isInherited
                              ? 'bg-emerald-500/8'
                              : ''
                          }`}
                        >
                          {/* Ícone Dourado */}
                          <div className="w-7 h-7 flex items-center justify-center shrink-0">
                            <IconComponent
                              className={`w-5 h-5 ${
                                isExactScope
                                  ? 'text-[#fde047]'
                                  : isOutOfLowerScope
                                  ? 'text-[#f5b82e]/55'
                                  : 'text-[#f5b82e]'
                              }`}
                            />
                          </div>

                          {/* Haste vertical dourada com ponto conector */}
                          <div className="relative flex flex-col items-center justify-center w-3 h-7 shrink-0">
                            <span
                              aria-hidden="true"
                              className="w-[1.5px] h-full bg-gradient-to-b from-[#f5b82e]/30 via-[#f5b82e]/90 to-[#f5b82e]/30"
                            />
                            <span
                              aria-hidden="true"
                              className={`absolute w-1.5 h-1.5 rounded-full ${
                                isExactScope ? 'bg-[#fde047]' : 'bg-[#f5b82e]'
                              }`}
                            />
                          </div>

                          {/* Rótulo da Hierarquia */}
                          <div className="min-w-0 flex-1 flex items-center justify-between gap-2">
                            <span
                              className={`text-xs sm:text-[13px] leading-snug ${
                                isExactScope
                                  ? 'font-bold text-white'
                                  : isOutOfLowerScope
                                  ? 'font-medium text-slate-300/75'
                                  : 'font-medium text-slate-100'
                              }`}
                            >
                              {step.label}
                            </span>
                            {isExactScope && (
                              <span className="text-[10px] font-semibold text-[#fde047] shrink-0 whitespace-nowrap">
                                Ativo
                              </span>
                            )}
                            {isInherited && (
                              <span className="text-[10px] font-medium text-emerald-300 shrink-0 whitespace-nowrap">
                                Herdado
                              </span>
                            )}
                          </div>
                        </div>

                        {step.dividerAfter && (
                          <div className="pl-12 pr-2 py-0.5">
                            <div className="h-px bg-gradient-to-r from-[#f5b82e]/50 via-[#f5b82e]/25 to-transparent" />
                          </div>
                        )}
                      </React.Fragment>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Faixa Inferior de Indicadores de Segurança */}
            <div className="pt-3.5 border-t border-sky-400/20 grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-0 items-center">
              <div className="flex items-center justify-center sm:justify-start gap-2.5 sm:pr-3">
                <div className="w-7 h-7 rounded-lg bg-[#f5b82e]/12 border border-[#f5b82e]/35 flex items-center justify-center text-[#f5b82e] shrink-0">
                  <Lock className="w-3.5 h-3.5" />
                </div>
                <span className="text-[11px] font-bold tracking-[0.06em] text-slate-100 uppercase whitespace-nowrap">
                  Sessão Protegida
                </span>
              </div>

              <div className="flex items-center justify-center gap-2.5 sm:px-3 sm:border-x sm:border-[#f5b82e]/35">
                <div className="w-7 h-7 rounded-lg bg-emerald-500/15 border border-emerald-400/40 flex items-center justify-center text-emerald-400 shrink-0">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <span className="text-[11px] font-bold tracking-[0.06em] text-slate-100 uppercase whitespace-nowrap">
                  Auditoria Ativa
                </span>
              </div>

              <div className="flex items-center justify-center sm:justify-end gap-2.5 sm:pl-3">
                <div className="w-7 h-7 rounded-lg bg-[#f5b82e]/12 border border-[#f5b82e]/35 flex items-center justify-center text-[#f5b82e] shrink-0">
                  <Scale className="w-4 h-4" />
                </div>
                <span className="text-[11px] font-bold tracking-[0.06em] text-slate-100 uppercase whitespace-nowrap">
                  Jurisdição Isolada
                </span>
              </div>
            </div>
          </section>

          {/* Painel Direito: Terminal de Autenticação */}
          <section
            aria-label="Terminal de autenticação PNAP"
            className="pnap-terminal-card rounded-2xl p-5 sm:p-7 flex flex-col justify-between"
          >
            {/* Cabeçalho do Terminal */}
            <div>
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-gradient-to-b from-blue-500/25 to-blue-800/20 border border-blue-400/40 flex items-center justify-center text-blue-400 shrink-0 shadow-[0_0_20px_rgba(37,99,235,0.28)]">
                  <UserRound className="w-8 h-8 sm:w-9 sm:h-9 stroke-[1.9]" />
                </div>
                <div className="min-w-0 flex-1">
                  <h1 className="text-xl sm:text-[26px] font-extrabold tracking-tight text-white leading-tight">
                    Acesso ao PNAP
                  </h1>
                  {activeSubject ? (
                    <div className="mt-1 space-y-0.5">
                      <p className="text-xs sm:text-sm font-medium text-slate-200 truncate">
                        Utilizador: {activeSubject.fullName}
                        {activeSubject.badgeNumber ? ` · ${activeSubject.badgeNumber}` : ''}
                      </p>
                      <p className="text-[11px] text-sky-300/90 truncate">
                        {activeSubject.hierarchyLevelLabel} · {activeSubject.landingLabel}
                      </p>
                    </div>
                  ) : (
                    <p className="text-xs sm:text-sm text-slate-300 mt-1 truncate">
                      Autenticação Institucional · Acesso Zero-Trust
                    </p>
                  )}
                </div>
              </div>

              <div className="h-px pnap-gold-divider my-5" />
            </div>

            {/* Corpo Adaptativo conforme o estado real de autenticação */}
            <div className="flex-1 flex flex-col justify-center">
              {mode === 'BOOTING' && (
                <div className="py-10 flex flex-col items-center justify-center text-center space-y-3">
                  <RefreshCw className="w-7 h-7 text-sky-400 animate-spin" />
                  <div className="text-sm font-bold text-white">
                    A validar credenciais do terminal...
                  </div>
                  <div className="text-xs text-slate-300">
                    A verificar identidade institucional e envelope hierárquico.
                  </div>
                </div>
              )}

              {mode === 'PIN_LOCKED' && activeSubject && (
                <form onSubmit={handleSubmitUnlock} className="space-y-5">
                  <p className="text-center text-sm sm:text-[15px] text-slate-100 leading-relaxed max-w-sm mx-auto">
                    Introduza o seu PIN numérico de {targetAutoSubmitLength} dígitos para aceder ao
                    sistema.
                  </p>

                  {displayedError && (
                    <div
                      role="alert"
                      className="p-3 rounded-xl bg-rose-950/80 border border-rose-500/60 text-rose-100 text-xs flex items-start gap-2"
                    >
                      <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                      <span className="leading-snug">{displayedError}</span>
                    </div>
                  )}

                  {infoMessage && !displayedError && (
                    <div className="p-3 rounded-xl bg-blue-950/75 border border-sky-500/45 text-sky-100 text-xs text-center">
                      {infoMessage}
                    </div>
                  )}

                  {/* Seis campos individuais de PIN com autofocus e submissão automática */}
                  <PinDigitBoxes
                    value={pinInput}
                    onChange={(val) => {
                      setLocalError(null);
                      setPinInput(val);
                    }}
                    onAutoSubmit={submitPinCandidate}
                    onEnterSubmit={handleSubmitUnlock}
                    autoSubmitLength={targetAutoSubmitLength}
                    autoFocus
                    disabled={busy}
                    idPrefix="pnap-unlock-pin"
                  />

                  <button
                    type="submit"
                    disabled={busy || pinInput.length < 4}
                    className="w-full py-3.5 px-6 rounded-xl bg-gradient-to-b from-[#1f75ff] to-[#1150cc] hover:from-[#3383ff] hover:to-[#185ce0] text-white text-base font-bold flex items-center justify-center gap-2.5 shadow-[0_12px_28px_-8px_rgba(24,102,242,0.75)] transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
                  >
                    {busy ? (
                      <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
                    ) : (
                      <Lock className="w-4 h-4 shrink-0" />
                    )}
                    <span>{busy ? 'A validar...' : 'Aceder'}</span>
                  </button>

                  {showTouchKeypad && (
                    <div className="grid grid-cols-3 gap-1.5 pt-1 tabular-nums">
                      {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                        <button
                          key={digit}
                          type="button"
                          disabled={busy}
                          onClick={() => handleTouchDigit(digit)}
                          className="h-9 rounded-lg bg-[#0d2752] hover:bg-[#153973] border border-sky-500/30 text-sm font-bold text-white transition-colors cursor-pointer disabled:opacity-50"
                        >
                          {digit}
                        </button>
                      ))}
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setLocalError(null);
                          setPinInput('');
                        }}
                        className="h-9 rounded-lg bg-[#071836] hover:bg-slate-800 border border-sky-500/20 text-[11px] font-semibold text-slate-300 cursor-pointer disabled:opacity-50"
                      >
                        Limpar
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleTouchDigit('0')}
                        className="h-9 rounded-lg bg-[#0d2752] hover:bg-[#153973] border border-sky-500/30 text-sm font-bold text-white transition-colors cursor-pointer disabled:opacity-50"
                      >
                        0
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={handleTouchBackspace}
                        aria-label="Apagar dígito"
                        className="h-9 rounded-lg bg-[#071836] hover:bg-slate-800 border border-sky-500/20 text-slate-300 flex items-center justify-center cursor-pointer disabled:opacity-50"
                      >
                        <Delete className="w-4 h-4" />
                      </button>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-1">
                    <button
                      type="button"
                      onClick={() => setShowTouchKeypad((v) => !v)}
                      className="text-slate-300 hover:text-white underline-offset-4 hover:underline cursor-pointer whitespace-nowrap"
                    >
                      {showTouchKeypad ? 'Ocultar teclado tátil' : 'Teclado tátil'}
                    </button>

                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void onSignInWithGoogle()}
                        className={`font-semibold cursor-pointer whitespace-nowrap disabled:opacity-50 ${
                          googleReauthSuggested
                            ? 'text-amber-300 hover:text-amber-200 underline'
                            : 'text-sky-300 hover:text-white'
                        }`}
                      >
                        Confirmar Google
                      </button>
                      <span aria-hidden="true" className="text-slate-600">
                        ·
                      </span>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void onSwitchAccount()}
                        className="text-slate-300 hover:text-rose-200 cursor-pointer whitespace-nowrap disabled:opacity-50"
                      >
                        Trocar Conta
                      </button>
                    </div>
                  </div>
                </form>
              )}

              {mode === 'GOOGLE_FIRST' && (
                <div className="space-y-4">
                  <p className="text-xs sm:text-sm text-slate-200 leading-relaxed text-center">
                    No primeiro acesso neste terminal, autentique-se com a sua conta Google
                    institucional. Nos acessos seguintes, o sistema exige apenas o seu PIN numérico
                    de até 6 dígitos.
                  </p>

                  {displayedError && (
                    <div
                      role="alert"
                      className="p-3 rounded-xl bg-rose-950/80 border border-rose-500/60 text-rose-100 text-xs flex items-start gap-2"
                    >
                      <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                      <span className="leading-snug">{displayedError}</span>
                    </div>
                  )}

                  {infoMessage && !displayedError && (
                    <div className="p-3 rounded-xl bg-blue-950/75 border border-sky-500/45 text-sky-100 text-xs text-center">
                      {infoMessage}
                    </div>
                  )}

                  <div className="space-y-2.5 pt-1">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void onSignInWithGoogle()}
                      className="w-full py-3.5 px-6 rounded-xl bg-gradient-to-b from-[#1f75ff] to-[#1150cc] hover:from-[#3383ff] hover:to-[#185ce0] text-white text-sm sm:text-base font-bold flex items-center justify-center gap-2.5 shadow-[0_12px_28px_-8px_rgba(24,102,242,0.75)] transition-all cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      {busy ? (
                        <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
                      ) : (
                        <LogIn className="w-4 h-4 shrink-0" />
                      )}
                      <span>Autenticar com Google Institucional</span>
                    </button>

                    {boundProfile && onReturnToPinLock && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={onReturnToPinLock}
                        className="w-full py-2.5 px-4 rounded-xl bg-[#0c244b] hover:bg-[#123266] border border-sky-400/35 text-slate-100 text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <KeyRound className="w-3.5 h-3.5 text-[#f5b82e] shrink-0" />
                        <span>Desbloquear com PIN ({boundProfile.fullName.split(' ')[0]})</span>
                      </button>
                    )}
                  </div>

                  <div className="pt-3 border-t border-sky-400/20 grid grid-cols-3 gap-2 text-[11px] text-slate-300 text-center">
                    <div>
                      <div className="font-bold text-white">1. Google</div>
                      <div>Vínculo inicial</div>
                    </div>
                    <div>
                      <div className="font-bold text-white">2. PIN (4–6)</div>
                      <div>Acesso diário</div>
                    </div>
                    <div>
                      <div className="font-bold text-white">3. Escopo</div>
                      <div>Entrada direta</div>
                    </div>
                  </div>

                  {showDevSandbox && (
                    <div className="pt-2 border-t border-sky-400/15">
                      <button
                        type="button"
                        onClick={() => setShowDevLab((v) => !v)}
                        className="w-full flex items-center justify-between text-[11px] text-amber-300 hover:text-amber-200 py-1 cursor-pointer"
                      >
                        <span>Simulador Local de Perfis (DEV)</span>
                        <ChevronDown
                          className={`w-3.5 h-3.5 transition-transform ${
                            showDevLab ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                      {showDevLab && (
                        <div className="mt-2 space-y-1.5 max-h-40 overflow-y-auto pr-0.5">
                          <button
                            type="button"
                            onClick={() => onEnterDevDemoUser?.(buildProvincialCommandUser('luanda'))}
                            className="w-full text-left px-2.5 py-1.5 rounded-lg bg-[#051226] hover:bg-[#0d274e] border border-sky-500/25 text-[11px] text-slate-200 cursor-pointer"
                          >
                            Comando Provincial Luanda · Entrada em Mapa
                          </button>
                          {MOCK_USERS.filter((u) => u.assignments.role !== 'CENTRAL_ADMIN').map(
                            (u) => (
                              <button
                                key={u.uid}
                                type="button"
                                onClick={() => onEnterDevDemoUser?.(u)}
                                className="w-full text-left px-2.5 py-1.5 rounded-lg bg-[#051226] hover:bg-[#0d274e] border border-sky-500/25 text-[11px] text-slate-200 flex items-center justify-between gap-2 cursor-pointer"
                              >
                                <span className="truncate">{u.profile.fullName}</span>
                                <span className="text-[10px] text-sky-300 shrink-0">
                                  {u.assignments.role}
                                </span>
                              </button>
                            )
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {mode === 'PIN_SETUP' && (
                <form onSubmit={handleSubmitSetup} className="space-y-4">
                  <div className="text-center">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[#f5b82e]">
                      {isChangingExistingPin
                        ? 'Atualização de PIN Operacional'
                        : 'Configuração Obrigatória de PIN'}
                    </div>
                    <p className="text-xs text-slate-300 mt-1">
                      Defina um PIN de 4 a 6 dígitos numéricos para os próximos acessos neste
                      terminal.
                    </p>
                  </div>

                  {displayedError && (
                    <div
                      role="alert"
                      className="p-2.5 rounded-xl bg-rose-950/80 border border-rose-500/60 text-rose-100 text-xs flex items-start gap-2"
                    >
                      <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                      <span className="leading-snug">{displayedError}</span>
                    </div>
                  )}

                  <div className="space-y-3">
                    {isChangingExistingPin && (
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-200 mb-1.5">
                          PIN Atual (opcional se autenticou com Google há &lt;15 min)
                        </label>
                        <input
                          type="password"
                          inputMode="numeric"
                          maxLength={6}
                          value={setupCurrentPin}
                          disabled={busy}
                          onChange={(e) => {
                            setLocalError(null);
                            setSetupCurrentPin(e.target.value.replace(/\D/g, '').slice(0, 6));
                          }}
                          placeholder="4 a 6 dígitos"
                          className="pnap-pin-input w-full rounded-xl px-3 py-2.5 text-sm text-white text-center tracking-[0.25em] font-pnap-mono tabular-nums"
                        />
                      </div>
                    )}

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-200 mb-1.5">
                        Novo PIN (até 6 dígitos numéricos)
                      </label>
                      <PinDigitBoxes
                        value={setupPin}
                        onChange={(val) => {
                          setLocalError(null);
                          setSetupPin(val);
                        }}
                        autoFocus
                        disabled={busy}
                        idPrefix="pnap-setup-pin"
                        label="Novo PIN"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-200 mb-1.5">
                        Confirmar Novo PIN
                      </label>
                      <PinDigitBoxes
                        value={setupConfirmPin}
                        onChange={(val) => {
                          setLocalError(null);
                          setSetupConfirmPin(val);
                        }}
                        onEnterSubmit={handleSubmitSetup}
                        disabled={busy}
                        idPrefix="pnap-confirm-pin"
                        label="Confirmar novo PIN"
                      />
                    </div>
                  </div>

                  <div className="space-y-2 pt-1">
                    <button
                      type="submit"
                      disabled={busy || setupPin.length < 4 || setupConfirmPin.length < 4}
                      className="w-full py-3 px-6 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      {busy ? (
                        <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                      )}
                      <span>{isChangingExistingPin ? 'Atualizar PIN' : 'Guardar PIN e Aceder'}</span>
                    </button>

                    {isChangingExistingPin && onCancelPinChange ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={onCancelPinChange}
                        className="w-full py-2 px-4 rounded-xl bg-[#071836] hover:bg-slate-800 border border-sky-500/25 text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span>Voltar à Área Operacional</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void onSwitchAccount()}
                        className="w-full py-2 px-4 rounded-xl bg-[#071836] hover:bg-rose-950/60 border border-sky-500/25 text-slate-300 hover:text-rose-200 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>Cancelar e Trocar Conta</span>
                      </button>
                    )}
                  </div>
                </form>
              )}

              {mode === 'PROVISIONING_DENIED' && (
                <div className="space-y-4">
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-rose-400">
                      Acesso Institucional Recusado
                    </div>
                    <h2 className="text-lg font-extrabold text-white mt-0.5">
                      Credencial Sem Provisionamento Ativo
                    </h2>
                    <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
                      {displayedError ||
                        'A conta Google autenticada não possui registo ativo ou foi suspensa na matriz PNAP.'}
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-[#05142d] border border-sky-500/30 space-y-2 text-xs">
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-slate-400">
                        E-mail Google
                      </div>
                      <div className="text-white font-semibold truncate">{firebaseEmail || 'N/D'}</div>
                    </div>
                    {firebaseUid && (
                      <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-sky-500/20">
                        <div className="min-w-0">
                          <div className="text-[10px] uppercase tracking-wider text-slate-400">
                            UID Firebase
                          </div>
                          <div className="text-[11px] font-pnap-mono text-sky-300 truncate">
                            {firebaseUid}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleCopyUid()}
                          className="shrink-0 px-2.5 py-1 rounded-lg bg-[#0d2752] hover:bg-[#153973] border border-sky-400/35 text-[11px] text-slate-100 flex items-center gap-1 cursor-pointer"
                        >
                          {copiedUid ? (
                            <Check className="w-3 h-3 text-emerald-400" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          <span>{copiedUid ? 'Copiado' : 'Copiar'}</span>
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {onRetryProvisioning && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void onRetryProvisioning()}
                        className="py-2.5 px-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
                        <span>Verificar Novamente</span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void onSwitchAccount()}
                      className="py-2.5 px-3 rounded-xl bg-[#071836] hover:bg-rose-950/60 border border-sky-500/30 text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Trocar Conta Google</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Rodapé do Terminal */}
            <div className="pt-4 mt-5 border-t border-sky-400/20 flex items-center justify-center gap-3 text-slate-200">
              <ShieldCheck className="w-5 h-5 text-slate-300 shrink-0" />
              <p className="text-xs italic text-slate-300 leading-snug">
                Acesso monitorizado. Todas as operações são registadas com rastreabilidade
                institucional.
              </p>
            </div>
          </section>
        </main>

        {/* Rodapé Arquitetónico & Lema Institucional */}
        <footer className="pt-1 pb-2 flex items-end justify-between gap-4">
          {/* Silhueta vetorial institucional minimalista */}
          <div className="hidden md:flex items-end gap-3 flex-1 min-w-0">
            <svg
              viewBox="0 0 280 56"
              className="w-60 h-11 shrink-0 text-[#f5b82e]/70"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.2"
              aria-hidden="true"
            >
              <path d="M6 52 H274" strokeOpacity="0.6" />
              <rect x="34" y="24" width="66" height="28" strokeOpacity="0.7" />
              <rect x="100" y="14" width="80" height="38" strokeOpacity="0.9" />
              <rect x="180" y="24" width="66" height="28" strokeOpacity="0.7" />
              <path d="M96 14 L140 4 L184 14" strokeOpacity="0.9" />
              <path d="M126 52 V34 A14 14 0 0 1 154 34 V52" strokeOpacity="0.9" />
              <path d="M112 22 V46 M122 22 V46 M158 22 V46 M168 22 V46" strokeOpacity="0.55" />
              <path d="M46 30 H88 M46 38 H88 M192 30 H234 M192 38 H234" strokeOpacity="0.45" />
              <path d="M14 52 C14 42, 26 42, 28 52 M252 52 C254 42, 266 42, 266 52" strokeOpacity="0.45" />
            </svg>
            <div className="h-[1.5px] flex-1 bg-gradient-to-r from-[#f5b82e]/70 via-[#f5b82e]/40 to-[#f5b82e]/15 mb-2" />
          </div>

          <div className="w-full md:w-auto text-center md:text-right text-[11px] sm:text-xs font-semibold tracking-[0.26em] text-[#f5b82e] uppercase mb-1 shrink-0">
            Disciplina <span className="mx-1.5">•</span> Segurança{' '}
            <span className="mx-1.5">•</span> Reinserção Social
          </div>
        </footer>
      </div>
    </div>
  );
};
