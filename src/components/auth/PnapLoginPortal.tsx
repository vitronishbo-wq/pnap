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
import { isDevLabEnvironment, isEvaluationModeEnabled } from '../../utils/envGuard';
import {
  buildEvaluationPnapUser,
  EVALUATION_ESTABLISHMENT_ROLES,
  getEvaluationBlocks,
  getEvaluationEstablishments,
  getEvaluationPavilions,
  getEvaluationProvincesList,
  getEvaluationRoleDefinition,
  type EvaluationCascadeDepth,
  type EvaluationRoleKey
} from '../../utils/evaluationPersona';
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
  onEnterEvaluationUser?: (user: PnapUser) => void;
}

interface CommandChainStep {
  id: string;
  label: string;
  scopeLevel?: HierarchyScopeLevel;
  icon: React.ComponentType<{ className?: string }>;
  dividerAfter?: boolean;
  filledIcon?: boolean;
}

const COMMAND_CHAIN_STEPS: CommandChainStep[] = [
  {
    id: 'ministro',
    label: 'Ministro do Interior',
    icon: Star,
    dividerAfter: true,
    filledIcon: true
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

/**
 * Gera os dentes da meia roda dentada oficial da Bandeira de Angola em coordenadas SVG.
 */
function buildHalfGearPath(cx: number, cy: number, rInner: number, rOuter: number, rTeeth: number): string {
  const startDeg = -85;
  const endDeg = 128;
  const teethCount = 9;
  const step = (endDeg - startDeg) / teethCount;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const pt = (r: number, deg: number) =>
    `${(cx + r * Math.cos(toRad(deg))).toFixed(2)} ${(cy + r * Math.sin(toRad(deg))).toFixed(2)}`;

  const parts: string[] = [`M ${pt(rOuter, startDeg)}`];
  for (let i = 0; i < teethCount; i += 1) {
    const a0 = startDeg + i * step;
    const a1 = a0 + step * 0.25;
    const a2 = a0 + step * 0.58;
    const a3 = a0 + step * 0.82;
    const a4 = a0 + step;
    parts.push(`L ${pt(rOuter, a1)}`);
    parts.push(`L ${pt(rTeeth, a1 + 1.2)}`);
    parts.push(`L ${pt(rTeeth, a2)}`);
    parts.push(`L ${pt(rOuter, a3)}`);
    parts.push(`L ${pt(rOuter, a4)}`);
  }
  parts.push(`L ${pt(rInner, endDeg)}`);
  parts.push(`A ${rInner} ${rInner} 0 0 0 ${pt(rInner, startDeg)}`);
  parts.push('Z');
  return parts.join(' ');
}

const ANGOLA_HALF_GEAR_D = buildHalfGearPath(416, 86, 29, 36, 42);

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
  onEnterDevDemoUser,
  onEnterEvaluationUser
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
  const [brasaoLoadFailed, setBrasaoLoadFailed] = useState(false);

  const evaluationEnabled = isEvaluationModeEnabled() && Boolean(onEnterEvaluationUser);
  const [terminalTab, setTerminalTab] = useState<'OFFICIAL' | 'EVALUATION'>(() =>
    evaluationEnabled ? 'EVALUATION' : 'OFFICIAL'
  );
  useEffect(() => {
    if (!evaluationEnabled) {
      setTerminalTab('OFFICIAL');
    } else if (mode === 'PIN_SETUP' || mode === 'PROVISIONING_DENIED') {
      setTerminalTab('OFFICIAL');
    }
  }, [evaluationEnabled, mode]);

  const isEvaluationTab =
    evaluationEnabled && mode !== 'BOOTING' && !isChangingExistingPin && terminalTab === 'EVALUATION';

  const provincesList = useMemo(() => getEvaluationProvincesList(), []);
  const [evalDrillLevel, setEvalDrillLevel] = useState<EvaluationCascadeDepth>('PROVINCE');
  const [evalProvinceId, setEvalProvinceId] = useState<ProvinceId>('luanda');
  const [evalEstablishmentRoleKey, setEvalEstablishmentRoleKey] =
    useState<EvaluationRoleKey>('ESTABLISHMENT_DIRECTOR');
  const [evalEstablishmentId, setEvalEstablishmentId] = useState<string>('');
  const [evalPavilionId, setEvalPavilionId] = useState<string>('');
  const [evalBlockId, setEvalBlockId] = useState<string>('');

  const effectiveEvalRoleKey: EvaluationRoleKey = useMemo(() => {
    if (evalDrillLevel === 'BLOCK') return 'BLOCK_CHIEF';
    if (evalDrillLevel === 'PAVILION') return 'PAVILION_CHIEF';
    if (evalDrillLevel === 'ESTABLISHMENT') return evalEstablishmentRoleKey;
    return 'PROVINCIAL_COMMAND';
  }, [evalDrillLevel, evalEstablishmentRoleKey]);

  const evalRoleDef = useMemo(
    () => getEvaluationRoleDefinition(effectiveEvalRoleKey),
    [effectiveEvalRoleKey]
  );
  const evalEstablishments = useMemo(
    () => getEvaluationEstablishments(evalProvinceId),
    [evalProvinceId]
  );
  const resolvedEvalEstablishment = useMemo(
    () =>
      evalEstablishments.find((e) => e.establishmentId === evalEstablishmentId) ||
      evalEstablishments[0] ||
      null,
    [evalEstablishments, evalEstablishmentId]
  );
  const evalPavilions = useMemo(
    () => getEvaluationPavilions(resolvedEvalEstablishment),
    [resolvedEvalEstablishment]
  );
  const resolvedEvalPavilion = useMemo(
    () =>
      evalPavilions.find((p) => p.pavilionId === evalPavilionId) || evalPavilions[0] || null,
    [evalPavilions, evalPavilionId]
  );
  const evalBlocks = useMemo(
    () => getEvaluationBlocks(resolvedEvalPavilion),
    [resolvedEvalPavilion]
  );
  const resolvedEvalBlock = useMemo(
    () => evalBlocks.find((b) => b.blockId === evalBlockId) || evalBlocks[0] || null,
    [evalBlocks, evalBlockId]
  );

  const evaluationPreviewUser = useMemo(() => {
    if (!isEvaluationTab) return null;
    return buildEvaluationPnapUser({
      provinceId: evalProvinceId,
      roleKey: effectiveEvalRoleKey,
      establishmentId: resolvedEvalEstablishment?.establishmentId,
      pavilionId: resolvedEvalPavilion?.pavilionId,
      blockId: resolvedEvalBlock?.blockId
    });
  }, [
    isEvaluationTab,
    evalProvinceId,
    effectiveEvalRoleKey,
    resolvedEvalEstablishment?.establishmentId,
    resolvedEvalPavilion?.pavilionId,
    resolvedEvalBlock?.blockId
  ]);

  const showDevSandbox =
    !evaluationEnabled && isDevLabEnvironment() && Boolean(onEnterDevDemoUser);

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
    if (evaluationPreviewUser) {
      const env = resolveScopeEnvelope(evaluationPreviewUser);
      const policy = getRoleWorkspacePolicy(evaluationPreviewUser.assignments.role);
      const defaultView = getDefaultOperationalViewForRole(evaluationPreviewUser.assignments.role);
      const provName =
        PROVINCES_DATA[env.assignedProvinceId as ProvinceId]?.name ||
        env.assignedProvinceId.toUpperCase();
      return {
        fullName: evaluationPreviewUser.profile.fullName,
        rank: evaluationPreviewUser.profile.rank,
        badgeNumber: evaluationPreviewUser.profile.badgeNumber,
        email: evaluationPreviewUser.profile.email,
        roleTitle: policy.roleTitle,
        landingLabel: LANDING_LABELS[defaultView] || policy.roleTitle,
        provinceId: env.assignedProvinceId,
        provinceName: provName,
        hierarchyLevel: env.level,
        hierarchyLevelLabel: env.levelLabel,
        inheritanceMode: env.inheritanceMode
      };
    }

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
  }, [evaluationPreviewUser, authenticatedUser, boundProfile, firebaseEmail]);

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
    if (isEvaluationTab) {
      return hoveredProvinceId || evalProvinceId;
    }
    if (hoveredProvinceId && (!activeSubject || activeSubject.provinceId === 'all')) {
      return hoveredProvinceId;
    }
    if (activeSubject && activeSubject.provinceId !== 'all') {
      return activeSubject.provinceId as ProvinceId;
    }
    return 'luanda';
  }, [isEvaluationTab, evalProvinceId, activeSubject, hoveredProvinceId]);

  const highlightedProvinceMeta = useMemo(
    () => ANGOLA_PROJECTED_PROVINCES.find((p) => p.provinceId === highlightedProvinceId),
    [highlightedProvinceId]
  );

  const displayedError = localError || errorMessage;

  return (
    <div className="pnap-portal-canvas min-h-[100dvh] w-full text-slate-100 relative overflow-x-hidden flex flex-col justify-center py-4 sm:py-6 selection:bg-blue-600 selection:text-white">
      {/* Bandeira Nacional de Angola em SVG vetorial ondulada no canto superior direito */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 right-0 w-[210px] sm:w-[490px] lg:w-[560px] h-[112px] sm:h-[215px] overflow-hidden"
      >
        <svg viewBox="0 0 560 220" className="w-full h-full" preserveAspectRatio="xMaxYMin slice">
          <defs>
            <linearGradient id="angola-flag-red" x1="0%" y1="0%" x2="100%" y2="55%">
              <stop offset="0%" stopColor="#881317" stopOpacity="0.2" />
              <stop offset="35%" stopColor="#c81e1e" stopOpacity="0.88" />
              <stop offset="72%" stopColor="#dc2626" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#7f1d1d" stopOpacity="0.9" />
            </linearGradient>
            <linearGradient id="angola-flag-black" x1="0%" y1="0%" x2="100%" y2="40%">
              <stop offset="0%" stopColor="#020817" stopOpacity="0.1" />
              <stop offset="40%" stopColor="#070b14" stopOpacity="0.9" />
              <stop offset="80%" stopColor="#05070d" stopOpacity="0.96" />
              <stop offset="100%" stopColor="#020611" stopOpacity="0.85" />
            </linearGradient>
            <linearGradient id="angola-flag-sheen" x1="15%" y1="0%" x2="85%" y2="100%">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0" />
              <stop offset="45%" stopColor="#ffffff" stopOpacity="0.14" />
              <stop offset="68%" stopColor="#000000" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#000000" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="angola-flag-gold" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="45%" stopColor="#facc15" />
              <stop offset="100%" stopColor="#ca8a04" />
            </linearGradient>
            <radialGradient id="angola-flag-fade" cx="84%" cy="22%" r="70%">
              <stop offset="0%" stopColor="white" stopOpacity="1" />
              <stop offset="68%" stopColor="white" stopOpacity="0.85" />
              <stop offset="100%" stopColor="white" stopOpacity="0" />
            </radialGradient>
            <mask id="angola-flag-mask">
              <rect width="560" height="220" fill="url(#angola-flag-fade)" />
            </mask>
          </defs>

          <g mask="url(#angola-flag-mask)">
            {/* Faixa Superior Vermelha */}
            <path
              d="M 110 -12 C 235 28, 365 -26, 568 18 L 568 106 C 420 74, 278 122, 145 58 Z"
              fill="url(#angola-flag-red)"
            />
            {/* Faixa Inferior Preta */}
            <path
              d="M 145 58 C 278 122, 420 74, 568 106 L 568 205 C 405 162, 275 198, 178 118 Z"
              fill="url(#angola-flag-black)"
            />
            {/* Luz e Dobra de Tecido */}
            <path
              d="M 125 0 C 265 44, 390 -10, 568 35 L 568 190 C 405 150, 285 182, 175 104 Z"
              fill="url(#angola-flag-sheen)"
            />

            {/* Insígnia Dourada da Bandeira (Meia Roda Dentada + Catana + Estrela) */}
            <g transform="translate(8, 2) rotate(-8 416 86)">
              <path d={ANGOLA_HALF_GEAR_D} fill="url(#angola-flag-gold)" />
              {/* Estrela de 5 pontas */}
              <polygon
                points="401,56 404.6,66.2 415.4,66.4 406.8,72.9 409.9,83.2 401,77.1 392.1,83.2 395.2,72.9 386.6,66.4 397.4,66.2"
                fill="url(#angola-flag-gold)"
              />
              {/* Catana (lâmina curva + cabo) */}
              <path
                d="M 378 82 C 380 95, 392 103, 412 114 L 424 122 L 429 116 L 417 107 C 398 96, 387 89, 378 82 Z"
                fill="url(#angola-flag-gold)"
              />
              <path
                d="M 425 121 L 442 135 C 446 138, 444 144, 439 142 L 422 126 Z"
                fill="url(#angola-flag-gold)"
              />
            </g>
          </g>
        </svg>
      </div>

      {/* Container Principal Compacto e Coeso */}
      <div className="relative z-10 w-full max-w-[1300px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-4 sm:gap-5">
        {/* Cabeçalho Institucional (próximo aos dois painéis) */}
        <header className="flex flex-wrap items-center gap-3 sm:gap-5 pr-14 sm:pr-44">
          {/* Brasão Institucional Autorizado (public/assets/brasao-oficial.png com fallback limpo) */}
          <div className="shrink-0 flex items-center justify-center">
            {!brasaoLoadFailed ? (
              <img
                src="/assets/brasao-oficial.png"
                alt="Brasão Oficial da República de Angola"
                referrerPolicy="no-referrer"
                onError={() => setBrasaoLoadFailed(true)}
                className="h-12 sm:h-[68px] w-auto object-contain drop-shadow-[0_6px_14px_rgba(0,0,0,0.65)] select-none"
              />
            ) : (
              <div className="w-12 h-12 sm:w-16 sm:h-16 rounded-full bg-[#09224a] border-2 border-[#f5b82e]/75 flex items-center justify-center text-[#f5b82e]">
                <Shield className="w-6 h-6 sm:w-7 sm:h-7 stroke-[2]" />
              </div>
            )}
          </div>

          {/* Designação Oficial */}
          <div className="min-w-0 leading-[1.18]">
            <div className="font-pnap-serif text-[11px] sm:text-[15px] font-bold tracking-[0.07em] text-white uppercase">
              República de Angola
            </div>
            <div className="font-pnap-serif text-[11px] sm:text-[15px] font-bold tracking-[0.06em] text-slate-100 uppercase">
              Ministério do Interior
            </div>
            <div className="font-pnap-serif text-xs sm:text-[18px] font-bold tracking-[0.06em] text-[#f5b82e] uppercase mt-0.5">
              Serviço Penitenciário
            </div>
          </div>

          {/* Separador Vertical Dourado */}
          <div
            aria-hidden="true"
            className="hidden sm:block w-[2px] h-14 bg-gradient-to-b from-[#f5b82e]/30 via-[#f5b82e] to-[#f5b82e]/30 shrink-0"
          />

          {/* Marca PNAP */}
          <div className="min-w-0">
            <div className="font-pnap-serif text-2xl sm:text-[42px] font-extrabold tracking-[0.06em] text-white leading-[0.92]">
              PNAP
            </div>
            <div className="text-[11px] sm:text-[13px] text-slate-200 leading-tight mt-0.5 sm:mt-1">
              Plataforma Nacional de
              <span className="block">Administração Prisional</span>
            </div>
          </div>
        </header>

        {/* Grelha Principal de Dois Painéis (no mobile, Terminal aparece primeiro para QR Code rápido) */}
        <main className="grid grid-cols-1 lg:grid-cols-[1.22fr_0.86fr] gap-5 xl:gap-7 items-stretch">
          {/* Painel Esquerdo: Mapa Geográfico RDPA 2024 + Cadeia de Comando + Indicadores de Segurança */}
          <section
            aria-label="Mapa territorial e cadeia de comando"
            className="order-2 lg:order-1 min-w-0 pnap-glass-panel rounded-2xl p-4 sm:p-6 flex flex-col justify-between gap-4"
          >
            <div className="grid grid-cols-1 md:grid-cols-[1.06fr_0.94fr] gap-4 sm:gap-5 items-center flex-1">
              {/* Sub-coluna Mapa SVG Geográfico Real das 21 Províncias */}
              <div className="flex flex-col items-center justify-center">
                <div className="w-full max-w-[345px] aspect-[500/540] relative flex items-center justify-center">
                  <svg
                    viewBox="0 0 500 550"
                    className="w-full h-full select-none overflow-visible"
                    role="img"
                    aria-label="Mapa geográfico oficial das 21 províncias de Angola (RDPA 2024)"
                  >
                    <defs>
                      <filter id="pnap-coast-glow" x="-18%" y="-18%" width="136%" height="136%">
                        <feDropShadow
                          dx="0"
                          dy="0"
                          stdDeviation="5"
                          floodColor="#38bdf8"
                          floodOpacity="0.65"
                        />
                      </filter>
                      <filter id="pnap-gold-glow" x="-25%" y="-25%" width="150%" height="150%">
                        <feDropShadow
                          dx="0"
                          dy="0"
                          stdDeviation="6"
                          floodColor="#fbbf24"
                          floodOpacity="0.7"
                        />
                      </filter>
                      <linearGradient id="pnap-province-navy" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#0f3f85" />
                        <stop offset="100%" stopColor="#07214a" />
                      </linearGradient>
                      <linearGradient id="pnap-province-gold" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#fef08a" />
                        <stop offset="48%" stopColor="#f59e0b" />
                        <stop offset="100%" stopColor="#d97706" />
                      </linearGradient>
                      <radialGradient id="pnap-beacon-flare" cx="50%" cy="50%" r="50%">
                        <stop offset="0%" stopColor="#ffffff" stopOpacity="1" />
                        <stop offset="28%" stopColor="#fef08a" stopOpacity="0.9" />
                        <stop offset="62%" stopColor="#f59e0b" stopOpacity="0.4" />
                        <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
                      </radialGradient>
                    </defs>

                    {/* Contorno externo ciano luminoso */}
                    <g filter="url(#pnap-coast-glow)" aria-hidden="true">
                      {ANGOLA_PROJECTED_PROVINCES.map((prov) => (
                        <path
                          key={`glow-${prov.code}`}
                          d={prov.pathD}
                          fill="#082857"
                          stroke="#38bdf8"
                          strokeWidth="2.2"
                          strokeLinejoin="round"
                        />
                      ))}
                    </g>

                    {/* Polígonos geográficos nítidos das 21 províncias */}
                    <g>
                      {ANGOLA_PROJECTED_PROVINCES.map((prov) => {
                        const isHighlighted = prov.provinceId === highlightedProvinceId;
                        const canHover =
                          isEvaluationTab || !activeSubject || activeSubject.provinceId === 'all';
                        if (isHighlighted) return null;
                        return (
                          <path
                            key={prov.code}
                            d={prov.pathD}
                            fill="url(#pnap-province-navy)"
                            fillOpacity={0.92}
                            stroke="#7dd3fc"
                            strokeOpacity={0.62}
                            strokeWidth={0.9}
                            strokeLinejoin="round"
                            className={
                              canHover
                                ? 'cursor-pointer transition-colors duration-150 hover:fill-[#1752a6]'
                                : 'transition-colors duration-150'
                            }
                            onMouseEnter={() => {
                              if (canHover) setHoveredProvinceId(prov.provinceId);
                            }}
                            onMouseLeave={() => {
                              if (canHover) setHoveredProvinceId(null);
                            }}
                            onClick={() => {
                              if (isEvaluationTab) {
                                setEvalProvinceId(prov.provinceId);
                                setEvalEstablishmentId('');
                                setEvalPavilionId('');
                                setEvalBlockId('');
                              }
                            }}
                          >
                            <title>{prov.name}</title>
                          </path>
                        );
                      })}
                    </g>

                    {/* Província em Destaque Dinâmico (Dourado + Ponto Luminoso) */}
                    {highlightedProvinceMeta && (
                      <g className="pointer-events-none">
                        <path
                          d={highlightedProvinceMeta.pathD}
                          fill="url(#pnap-province-gold)"
                          stroke="#fef9c3"
                          strokeWidth="1.5"
                          strokeLinejoin="round"
                          filter="url(#pnap-gold-glow)"
                        />
                        <circle
                          cx={highlightedProvinceMeta.center[0]}
                          cy={highlightedProvinceMeta.center[1] - 6}
                          r="22"
                          fill="url(#pnap-beacon-flare)"
                        />
                        <path
                          d={`M ${highlightedProvinceMeta.center[0]} ${
                            highlightedProvinceMeta.center[1] - 15
                          } L ${highlightedProvinceMeta.center[0] + 2} ${
                            highlightedProvinceMeta.center[1] - 8
                          } L ${highlightedProvinceMeta.center[0] + 9} ${
                            highlightedProvinceMeta.center[1] - 6
                          } L ${highlightedProvinceMeta.center[0] + 2} ${
                            highlightedProvinceMeta.center[1] - 4
                          } L ${highlightedProvinceMeta.center[0]} ${
                            highlightedProvinceMeta.center[1] + 3
                          } L ${highlightedProvinceMeta.center[0] - 2} ${
                            highlightedProvinceMeta.center[1] - 4
                          } L ${highlightedProvinceMeta.center[0] - 9} ${
                            highlightedProvinceMeta.center[1] - 6
                          } L ${highlightedProvinceMeta.center[0] - 2} ${
                            highlightedProvinceMeta.center[1] - 8
                          } Z`}
                          fill="#ffffff"
                        />
                      </g>
                    )}
                  </svg>
                </div>

                <div className="text-[11px] font-medium text-sky-200/90 text-center tracking-wide -mt-1">
                  {activeSubject
                    ? activeSubject.provinceId === 'all'
                      ? `Âmbito Nacional · 21 Províncias · Foco: ${highlightedProvinceMeta?.name || 'Luanda'}`
                      : `Jurisdição Ativa · ${activeSubject.provinceName}`
                    : `RDPA 2024 · ${highlightedProvinceMeta?.name || 'Luanda'} (21 Províncias)`}
                </div>
              </div>

              {/* Sub-coluna Cadeia de Comando (7 níveis corrigidos) */}
              <div className="space-y-1.5">
                <h2 className="text-[15px] sm:text-base font-extrabold tracking-[0.06em] text-[#f5b82e] uppercase mb-2.5">
                  Cadeia de Comando
                </h2>

                <div className="space-y-0.5">
                  {COMMAND_CHAIN_STEPS.map((step, idx) => {
                    const IconComponent = step.icon;
                    const isExactScope =
                      activeSubject && step.scopeLevel === activeSubject.hierarchyLevel;
                    const isSubordinate =
                      activeSubject &&
                      activeScopeIndex !== -1 &&
                      idx > activeScopeIndex &&
                      activeSubject.inheritanceMode === 'INHERIT_NEW_CHILDREN';
                    const isIsolatedChild =
                      activeSubject &&
                      activeScopeIndex !== -1 &&
                      idx > activeScopeIndex &&
                      activeSubject.inheritanceMode === 'EXPLICIT_ONLY';
                    const isOutOfLowerScope =
                      activeSubject && activeScopeIndex !== -1 && idx < activeScopeIndex;

                    return (
                      <React.Fragment key={step.id}>
                        <div
                          title={
                            isExactScope
                              ? 'Nível selecionado para entrada direta'
                              : isSubordinate
                              ? 'Subestrutura acessível sob a jurisdição selecionada'
                              : isIsolatedChild
                              ? 'Secção confinada ao nível operacional ativo'
                              : isOutOfLowerScope
                              ? 'Escalão superior fora do âmbito deste perfil'
                              : undefined
                          }
                          className={`flex items-center gap-3 py-1.5 px-2 rounded-lg transition-colors ${
                            isExactScope
                              ? 'bg-[#f5b82e]/14 ring-1 ring-[#f5b82e]/50'
                              : isSubordinate
                              ? 'bg-emerald-500/8'
                              : isIsolatedChild
                              ? 'bg-sky-500/8'
                              : ''
                          }`}
                        >
                          <div className="w-7 h-7 flex items-center justify-center shrink-0">
                            <IconComponent
                              className={`w-5 h-5 ${
                                step.filledIcon ? 'fill-[#f5b82e] ' : ''
                              }${
                                isExactScope
                                  ? 'text-[#fde047]'
                                  : isOutOfLowerScope
                                  ? 'text-[#f5b82e]/55'
                                  : 'text-[#f5b82e]'
                              }`}
                            />
                          </div>

                          <div className="relative flex flex-col items-center justify-center w-3 h-7 shrink-0">
                            <span
                              aria-hidden="true"
                              className="w-[1.5px] h-full bg-gradient-to-b from-[#f5b82e]/30 via-[#f5b82e]/95 to-[#f5b82e]/30"
                            />
                            <span
                              aria-hidden="true"
                              className={`absolute w-1.5 h-1.5 rounded-full ${
                                isExactScope ? 'bg-[#fde047]' : 'bg-[#f5b82e]'
                              }`}
                            />
                          </div>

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
                            {isSubordinate && (
                              <span className="text-[10px] font-medium text-emerald-300 shrink-0 whitespace-nowrap">
                                Subordinado
                              </span>
                            )}
                            {isIsolatedChild && (
                              <span className="text-[10px] font-medium text-sky-300 shrink-0 whitespace-nowrap">
                                Isolado
                              </span>
                            )}
                          </div>
                        </div>

                        {step.dividerAfter && (
                          <div className="pl-12 pr-2 py-0.5">
                            <div className="h-px bg-gradient-to-r from-[#f5b82e]/55 via-[#f5b82e]/25 to-transparent" />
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
            className="order-1 lg:order-2 min-w-0 pnap-terminal-card rounded-2xl p-4 sm:p-7 flex flex-col justify-between"
          >
            {/* Cabeçalho do Terminal */}
            <div>
              <div className="flex items-center gap-3.5 sm:gap-4">
                {/* Silhueta limpa do utilizador sem caixa quadrada à volta */}
                <div className="relative w-12 h-12 sm:w-14 sm:h-14 flex items-center justify-center shrink-0">
                  <div
                    aria-hidden="true"
                    className="absolute inset-1 rounded-full bg-blue-500/20 blur-md"
                  />
                  <UserRound className="relative w-10 h-10 sm:w-12 sm:h-12 text-[#2563eb] fill-[#2563eb]/90 stroke-[1.6]" />
                </div>

                <div className="min-w-0 flex-1">
                  <h1 className="text-xl sm:text-[28px] font-extrabold tracking-tight text-white leading-tight">
                    Acesso ao PNAP
                  </h1>
                  {isEvaluationTab && activeSubject ? (
                    <p
                      title="Modo de avaliação técnica com dados demonstrativos locais; Administração Central indisponível."
                      className="text-xs sm:text-sm font-medium text-sky-200/90 mt-1 truncate"
                    >
                      {evalRoleDef.label} · {activeSubject.provinceName}
                    </p>
                  ) : activeSubject ? (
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
                      {evaluationEnabled
                        ? 'Acesso direto sem palavra-passe · Período de testes DGSP'
                        : '1.º vínculo com Google · Acesso seguinte por PIN'}
                    </p>
                  )}
                </div>
              </div>

              <div className="h-px pnap-gold-divider my-4 sm:my-5" />
            </div>

            {/* Corpo Adaptativo conforme seleção progressiva ou autenticação oficial */}
            <div className="flex-1 flex flex-col justify-center min-w-0">
              {isEvaluationTab && evaluationPreviewUser && (
                <div className="space-y-4 min-w-0">
                  {/* PASSO 1: PROVÍNCIA */}
                  {(evalDrillLevel === 'PROVINCE' || evalDrillLevel === 'ESTABLISHMENT') && (
                    <div className="min-w-0">
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <label
                          htmlFor="pnap-eval-province"
                          title="Selecione a província no seletor ou diretamente no mapa de Angola"
                          className="text-xs font-semibold text-slate-200"
                        >
                          Província
                        </label>
                        {evalDrillLevel === 'ESTABLISHMENT' && (
                          <button
                            type="button"
                            onClick={() => setEvalDrillLevel('PROVINCE')}
                            title="Regressar ao nível de Direção Provincial"
                            className="text-[11px] font-medium text-sky-300 hover:text-white flex items-center gap-1 cursor-pointer"
                          >
                            <ArrowLeft className="w-3 h-3" />
                            <span>Direção Provincial</span>
                          </button>
                        )}
                      </div>
                      <div className="relative">
                        <select
                          id="pnap-eval-province"
                          title="Selecione uma das 21 províncias (ou clique diretamente no mapa)"
                          value={evalProvinceId}
                          onChange={(e) => {
                            setEvalProvinceId(e.target.value as ProvinceId);
                            setEvalEstablishmentId('');
                            setEvalPavilionId('');
                            setEvalBlockId('');
                          }}
                          className="pnap-pin-input w-full appearance-none rounded-xl px-3.5 pr-9 py-2.5 text-xs sm:text-sm font-medium text-white bg-[#07193a] cursor-pointer text-ellipsis"
                        >
                          {provincesList.map((prov) => (
                            <option key={prov.id} value={prov.id} className="bg-[#061736] text-white">
                              {prov.name} ({prov.shortCode})
                            </option>
                          ))}
                        </select>
                        <ChevronDown className="w-4 h-4 text-sky-300 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
                      </div>
                    </div>
                  )}

                  {/* PASSO 2: ESTABELECIMENTO PRISIONAL E ESPECIALIDADE */}
                  {evalDrillLevel === 'ESTABLISHMENT' && (
                    <div className="space-y-3 min-w-0">
                      <div className="min-w-0">
                        <label
                          htmlFor="pnap-eval-establishment"
                          title="Escolha o estabelecimento prisional dentro da província selecionada"
                          className="block text-xs font-semibold text-slate-200 mb-1.5"
                        >
                          Estabelecimento Prisional
                        </label>
                        <div className="relative">
                          <select
                            id="pnap-eval-establishment"
                            title="Estabelecimento Prisional da jurisdição"
                            value={resolvedEvalEstablishment?.establishmentId || ''}
                            onChange={(e) => {
                              setEvalEstablishmentId(e.target.value);
                              setEvalPavilionId('');
                              setEvalBlockId('');
                            }}
                            className="pnap-pin-input w-full appearance-none rounded-xl px-3.5 pr-9 py-2.5 text-xs sm:text-sm font-medium text-white bg-[#07193a] cursor-pointer text-ellipsis"
                          >
                            {evalEstablishments.map((est) => (
                              <option
                                key={est.establishmentId}
                                value={est.establishmentId}
                                className="bg-[#061736] text-white"
                              >
                                {est.name} ({est.code})
                              </option>
                            ))}
                          </select>
                          <ChevronDown className="w-4 h-4 text-sky-300 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
                        </div>
                      </div>

                      <div className="min-w-0">
                        <label
                          htmlFor="pnap-eval-specialty"
                          title="Cada especialidade acede apenas aos módulos e dados da sua competência"
                          className="block text-xs font-semibold text-slate-200 mb-1.5"
                        >
                          Especialidade
                        </label>
                        <div className="relative">
                          <select
                            id="pnap-eval-specialty"
                            title="Selecione o cargo ou especialidade técnica dentro do estabelecimento"
                            value={evalEstablishmentRoleKey}
                            onChange={(e) =>
                              setEvalEstablishmentRoleKey(e.target.value as EvaluationRoleKey)
                            }
                            className="pnap-pin-input w-full appearance-none rounded-xl px-3.5 pr-9 py-2.5 text-xs sm:text-sm font-medium text-white bg-[#07193a] cursor-pointer text-ellipsis"
                          >
                            {EVALUATION_ESTABLISHMENT_ROLES.map((roleDef) => (
                              <option
                                key={roleDef.key}
                                value={roleDef.key}
                                className="bg-[#061736] text-white"
                              >
                                {roleDef.label}
                              </option>
                            ))}
                          </select>
                          <ChevronDown className="w-4 h-4 text-sky-300 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* PASSO 3: PAVILHÃO / SECÇÃO */}
                  {evalDrillLevel === 'PAVILION' && (
                    <div className="space-y-3 min-w-0">
                      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-300 min-w-0">
                        <span className="truncate">
                          {PROVINCES_DATA[evalProvinceId]?.name} › {resolvedEvalEstablishment?.name}
                        </span>
                        <button
                          type="button"
                          onClick={() => setEvalDrillLevel('ESTABLISHMENT')}
                          title="Regressar ao nível de Estabelecimento Prisional"
                          className="text-sky-300 hover:text-white font-medium flex items-center gap-1 shrink-0 cursor-pointer"
                        >
                          <ArrowLeft className="w-3 h-3" />
                          <span>Estabelecimento</span>
                        </button>
                      </div>

                      <div className="min-w-0">
                        <label
                          htmlFor="pnap-eval-pavilion"
                          title="O acesso fica restrito exclusivamente a este pavilhão e às suas secções internas"
                          className="block text-xs font-semibold text-slate-200 mb-1.5"
                        >
                          Pavilhão / Secção
                        </label>
                        <div className="relative">
                          <select
                            id="pnap-eval-pavilion"
                            title="Selecione o Pavilhão ou Secção"
                            value={resolvedEvalPavilion?.pavilionId || ''}
                            onChange={(e) => {
                              setEvalPavilionId(e.target.value);
                              setEvalBlockId('');
                            }}
                            className="pnap-pin-input w-full appearance-none rounded-xl px-3.5 pr-9 py-2.5 text-xs sm:text-sm font-medium text-white bg-[#07193a] cursor-pointer text-ellipsis"
                          >
                            {evalPavilions.map((pav) => (
                              <option
                                key={pav.pavilionId}
                                value={pav.pavilionId}
                                className="bg-[#061736] text-white"
                              >
                                {pav.name}
                              </option>
                            ))}
                          </select>
                          <ChevronDown className="w-4 h-4 text-sky-300 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* PASSO 4: BLOCO */}
                  {evalDrillLevel === 'BLOCK' && (
                    <div className="space-y-3 min-w-0">
                      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-300 min-w-0">
                        <span className="truncate">
                          {resolvedEvalEstablishment?.code} › {resolvedEvalPavilion?.name}
                        </span>
                        <button
                          type="button"
                          onClick={() => setEvalDrillLevel('PAVILION')}
                          title="Regressar à seleção de Pavilhão / Secção"
                          className="text-sky-300 hover:text-white font-medium flex items-center gap-1 shrink-0 cursor-pointer"
                        >
                          <ArrowLeft className="w-3 h-3" />
                          <span>Pavilhão</span>
                        </button>
                      </div>

                      <div className="min-w-0">
                        <label
                          htmlFor="pnap-eval-block"
                          title="O acesso fica restrito exclusivamente às celas pertencentes a este bloco"
                          className="block text-xs font-semibold text-slate-200 mb-1.5"
                        >
                          Bloco
                        </label>
                        <div className="relative">
                          <select
                            id="pnap-eval-block"
                            title="Selecione o Bloco"
                            value={resolvedEvalBlock?.blockId || ''}
                            onChange={(e) => setEvalBlockId(e.target.value)}
                            className="pnap-pin-input w-full appearance-none rounded-xl px-3.5 pr-9 py-2.5 text-xs sm:text-sm font-medium text-white bg-[#07193a] cursor-pointer text-ellipsis"
                          >
                            {evalBlocks.map((blk) => (
                              <option
                                key={blk.blockId}
                                value={blk.blockId}
                                className="bg-[#061736] text-white"
                              >
                                {blk.name}
                              </option>
                            ))}
                          </select>
                          <ChevronDown className="w-4 h-4 text-sky-300 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* AÇÃO PRINCIPAL POR NÍVEL + APROFUNDAMENTO PROGRESSIVO */}
                  <div className="space-y-2.5 pt-1">
                    <button
                      type="button"
                      disabled={busy}
                      title="Acesso direto em modo Login/Teste para validação técnica (sem palavra-passe)"
                      onClick={() => onEnterEvaluationUser?.(evaluationPreviewUser)}
                      className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-b from-[#fde047] via-[#f5b82e] to-[#d97706] hover:from-[#fef08a] hover:via-[#facc15] hover:to-[#ea8c00] border border-[#fef08a]/65 text-[#041229] text-sm sm:text-base font-extrabold flex items-center justify-center gap-2 shadow-[0_12px_28px_-8px_rgba(245,184,46,0.6)] transition-all cursor-pointer disabled:opacity-50"
                    >
                      <LogIn className="w-4 h-4 shrink-0 stroke-[2.4]" />
                      <span className="truncate">
                        {evalDrillLevel === 'PROVINCE'
                          ? 'Login/Teste · Direção Provincial'
                          : evalDrillLevel === 'ESTABLISHMENT'
                          ? 'Login/Teste · Estabelecimento'
                          : evalDrillLevel === 'PAVILION'
                          ? 'Login/Teste · Pavilhão'
                          : 'Login/Teste · Bloco'}
                      </span>
                    </button>

                    {evalDrillLevel === 'PROVINCE' && evalEstablishments.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setEvalDrillLevel('ESTABLISHMENT')}
                        title="Aprofundar para um Estabelecimento Prisional e Especialidade específica"
                        className="w-full py-2.5 px-4 rounded-xl bg-[#071a3b] hover:bg-[#0d2754] border border-sky-400/30 text-sky-200 hover:text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <span className="truncate">+ Selecionar Estabelecimento / Especialidade</span>
                      </button>
                    )}

                    {evalDrillLevel === 'ESTABLISHMENT' && evalPavilions.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setEvalDrillLevel('PAVILION')}
                        title="Aprofundar para um Pavilhão / Secção específico"
                        className="w-full py-2.5 px-4 rounded-xl bg-[#071a3b] hover:bg-[#0d2754] border border-sky-400/30 text-sky-200 hover:text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <span className="truncate">+ Selecionar Pavilhão</span>
                      </button>
                    )}

                    {evalDrillLevel === 'PAVILION' && evalBlocks.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setEvalDrillLevel('BLOCK')}
                        title="Aprofundar para um Bloco específico"
                        className="w-full py-2.5 px-4 rounded-xl bg-[#071a3b] hover:bg-[#0d2754] border border-sky-400/30 text-sky-200 hover:text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <span className="truncate">+ Selecionar Bloco</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {!isEvaluationTab && mode === 'BOOTING' && (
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

              {!isEvaluationTab && mode === 'PIN_LOCKED' && activeSubject && (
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

                  {evaluationEnabled && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setLocalError(null);
                        setTerminalTab('EVALUATION');
                      }}
                      className="w-full py-3 px-4 rounded-xl bg-gradient-to-b from-[#fde047] via-[#f5b82e] to-[#d97706] hover:from-[#fef08a] hover:via-[#facc15] hover:to-[#ea8c00] border border-[#fef08a]/65 text-[#041229] text-sm font-extrabold flex items-center justify-center gap-2 shadow-[0_10px_24px_-8px_rgba(245,184,46,0.55)] transition-all cursor-pointer disabled:opacity-50"
                    >
                      <LogIn className="w-4 h-4 shrink-0 stroke-[2.4]" />
                      <span>Login/Teste (Sem Credencial)</span>
                    </button>
                  )}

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

              {!isEvaluationTab && mode === 'GOOGLE_FIRST' && (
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

                    {evaluationEnabled && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setLocalError(null);
                          setTerminalTab('EVALUATION');
                        }}
                        className="w-full py-3 px-4 rounded-xl bg-gradient-to-b from-[#fde047] via-[#f5b82e] to-[#d97706] hover:from-[#fef08a] hover:via-[#facc15] hover:to-[#ea8c00] border border-[#fef08a]/65 text-[#041229] text-sm font-extrabold flex items-center justify-center gap-2 shadow-[0_10px_24px_-8px_rgba(245,184,46,0.55)] transition-all cursor-pointer disabled:opacity-50"
                      >
                        <LogIn className="w-4 h-4 shrink-0 stroke-[2.4]" />
                        <span>Login/Teste (Sem Credencial)</span>
                      </button>
                    )}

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

              {!isEvaluationTab && mode === 'PIN_SETUP' && (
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

              {!isEvaluationTab && mode === 'PROVISIONING_DENIED' && (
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
            <div className="pt-4 mt-5 border-t border-sky-400/20 flex items-center justify-between gap-3 text-slate-200">
              <div className="flex items-center gap-2.5 min-w-0">
                <ShieldCheck className="w-5 h-5 text-slate-300 shrink-0" />
                <p className="text-xs italic text-slate-300 leading-snug">
                  Acesso monitorizado. Todas as operações são registadas com rastreabilidade
                  institucional.
                </p>
              </div>
              {evaluationEnabled && mode !== 'BOOTING' && !isChangingExistingPin && (
                <button
                  type="button"
                  onClick={() => {
                    setLocalError(null);
                    setTerminalTab((prev) => (prev === 'EVALUATION' ? 'OFFICIAL' : 'EVALUATION'));
                  }}
                  title={
                    isEvaluationTab
                      ? 'Alternar para autenticação institucional com Google e PIN'
                      : 'Regressar à seleção direta de avaliação técnica'
                  }
                  className="text-[11px] text-slate-500/80 hover:text-slate-300 transition-colors shrink-0 cursor-pointer whitespace-nowrap"
                >
                  {isEvaluationTab ? 'Acesso Oficial' : 'Avaliação'}
                </button>
              )}
            </div>
          </section>
        </main>

        {/* Rodapé Arquitetónico & Lema Institucional */}
        <footer className="relative pt-1 flex flex-col md:flex-row md:items-end justify-between gap-2">
          <div className="hidden md:flex items-end flex-1 min-w-0">
            {/* Silhueta arquitetónica institucional detalhada em traço dourado */}
            <svg
              viewBox="0 0 430 74"
              className="w-[340px] xl:w-[400px] h-[58px] shrink-0 text-[#f5b82e]"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.15"
              aria-hidden="true"
            >
              {/* Degraus e linha de solo */}
              <path d="M 4 68 H 426" strokeOpacity="0.8" />
              <path d="M 142 64 H 288 M 150 61 H 280" strokeOpacity="0.55" />

              {/* Vegetação / Arvoredo lateral esquerdo */}
              <path
                d="M 16 68 C 12 58, 22 48, 34 52 C 39 43, 55 44, 58 55 C 66 53, 74 60, 70 68"
                strokeOpacity="0.72"
              />
              <path d="M 28 68 V 56 M 48 68 V 53" strokeOpacity="0.45" />

              {/* Ala Esquerda */}
              <rect x="74" y="29" width="88" height="39" strokeOpacity="0.82" />
              <path d="M 70 29 H 164 M 74 26 H 162" strokeOpacity="0.6" />
              {[82, 95, 108, 121, 134, 147].map((wx) => (
                <g key={`lw-${wx}`} strokeOpacity="0.65">
                  <rect x={wx} y="34" width="7" height="10" rx="1" />
                  <rect x={wx} y="49" width="7" height="11" rx="1" />
                </g>
              ))}

              {/* Corpo Central Monumental com Frontão */}
              <rect x="162" y="19" width="106" height="49" strokeOpacity="0.95" />
              <path d="M 157 19 L 215 4 L 273 19 Z" strokeOpacity="0.95" />
              <path d="M 171 17 L 215 7 L 259 17" strokeOpacity="0.5" />
              {/* Colunas e Portal em Arco */}
              {[172, 184, 246, 258].map((cx) => (
                <path key={`col-${cx}`} d={`M ${cx} 22 V 62`} strokeOpacity="0.72" />
              ))}
              <path d="M 203 64 V 44 A 12 12 0 0 1 227 44 V 64" strokeOpacity="0.95" />
              <path d="M 193 64 V 47 A 8 8 0 0 1 200 39 M 237 64 V 47 A 8 8 0 0 0 230 39" strokeOpacity="0.65" />
              <rect x="208" y="24" width="14" height="9" rx="1" strokeOpacity="0.65" />

              {/* Ala Direita */}
              <rect x="268" y="29" width="88" height="39" strokeOpacity="0.82" />
              <path d="M 266 29 H 360 M 268 26 H 356" strokeOpacity="0.6" />
              {[276, 289, 302, 315, 328, 341].map((wx) => (
                <g key={`rw-${wx}`} strokeOpacity="0.65">
                  <rect x={wx} y="34" width="7" height="10" rx="1" />
                  <rect x={wx} y="49" width="7" height="11" rx="1" />
                </g>
              ))}

              {/* Vegetação / Arvoredo lateral direito */}
              <path
                d="M 360 68 C 357 58, 366 52, 374 54 C 378 44, 394 45, 398 54 C 408 50, 418 58, 414 68"
                strokeOpacity="0.72"
              />
              <path d="M 384 68 V 54 M 404 68 V 57" strokeOpacity="0.45" />
            </svg>

            {/* Linha Dourada Contínua até à Extremidade Direita */}
            <div className="flex-1 flex flex-col justify-end mb-[5px]">
              <div className="w-full text-right text-[11px] sm:text-xs font-semibold tracking-[0.28em] text-[#f5b82e] uppercase pb-2 pl-4">
                Disciplina <span className="mx-2 text-[#f5b82e]/80">•</span> Segurança{' '}
                <span className="mx-2 text-[#f5b82e]/80">•</span> Reinserção Social
              </div>
              <div className="h-[1.5px] w-full bg-gradient-to-r from-[#f5b82e]/85 via-[#f5b82e]/65 to-[#f5b82e]/15" />
            </div>
          </div>

          {/* Mobile Motto */}
          <div className="md:hidden w-full text-center text-[11px] font-semibold tracking-[0.22em] text-[#f5b82e] uppercase pt-2 border-t border-[#f5b82e]/30">
            Disciplina · Segurança · Reinserção Social
          </div>
        </footer>
      </div>
    </div>
  );
};
