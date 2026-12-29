import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  LogIn,
  LogOut,
  Building2,
  Truck,
  CalendarClock,
  RotateCcw,
  Scale,
  X,
  CheckCircle2,
  AlertCircle,
  Search,
  RefreshCw,
  ArrowRight,
  FileText,
  ExternalLink,
  Lock
} from 'lucide-react';
import type {
  AdmissionRecord,
  ExitModality,
  Inmate,
  InternalMovementType,
  MovementOperationCategory,
  MovementRecord,
  MovementType,
  NationalInmateIndexItem,
  PnapUser,
  PrisonRegime,
  ProvinceId
} from '../types/pnap';
import { pnapStore } from '../services/pnapStore';
import {
  ApiClientError,
  executeInternalMovementViaApi,
  fetchAdmissionsViaApi,
  fetchInmateByIdViaApi,
  fetchMovementsViaApi,
  fetchProvinceEstablishmentsViaApi,
  fetchProvinceInmatesViaApi,
  registerMovementViaApi,
  relocateInmateCellViaApi
} from '../services/apiClient';
import { InmateSmartFinder } from './shared/InmateSmartFinder';
import { ModalBackButton } from './shared/ModalBackButton';
import { ExternalConductionsPanel } from './conductions/ExternalConductionsPanel';
import {
  calculateAgeYears,
  previewCellAllocationCompatibility,
  resolveLocationDisplay
} from '../utils/cellAllocation';
import {
  MOVEMENT_CATEGORY_LABELS,
  MOVEMENT_TYPE_LABELS,
  TRANSFER_MODALITY_LABELS,
  inferMovementCategory
} from '../utils/movementLedger';
import { resolveIndexCustodyState } from '../utils/inmateSearch';
import {
  evaluateFurTransition,
  getAllowedFurCapabilities,
  resolveCustodyFromInmate,
  toCanonicalFurStatus,
  type FurEvent,
  type FurTransitionEvaluation
} from '../utils/furStateMachine';
import {
  BLOCO_FAMILIA_LABELS,
  DEFAULT_DISCIPLINARY_ISOLATION_DAYS,
  MAX_LEGAL_DISCIPLINARY_ISOLATION_DAYS,
  PAVILION_TIPO_LABELS,
  PRISON_REGIME_LABELS,
  PRISON_REGIME_ORDER,
  evaluateDisciplinaryIsolationSla,
  evaluateRegimeChangeEligibility,
  evaluateRegimeRegressionTrigger,
  evaluateTriage30dSla,
  listCompatibleDestinationCells,
  normalizePrisonRegime
} from '../utils/internalMovementEngine';

interface MovimentacaoPrisionalModalProps {
  provinceId: ProvinceId;
  currentUser: PnapUser;
  apiActive?: boolean;
  initialFocusPanel?: HubFocusPanel;
  onClose: () => void;
  onOpenEntradaSaida: (
    tab: 'admissions' | 'releases' | 'transfers' | 'recapture' | 'passes' | 'new_admission' | 'new_exit',
    exitModality?: ExitModality
  ) => void;
  onOpenTransicao: () => void;
  onOpenInmateDossierTab: (
    inmateId: string,
    tab: 'profile' | 'legal' | 'health' | 'rehabilitation' | 'disciplinary'
  ) => void;
}

type HubFocusPanel =
  | 'ledger'
  | 'external_escort'
  | 'internal_relocation'
  | 'temporary_passes'
  | 'returns_regularization'
  | 'juridico_penal';

export const MovimentacaoPrisionalModal: React.FC<MovimentacaoPrisionalModalProps> = ({
  provinceId,
  currentUser,
  apiActive = false,
  initialFocusPanel = 'ledger',
  onClose,
  onOpenEntradaSaida,
  onOpenTransicao,
  onOpenInmateDossierTab
}) => {
  const [focusPanel, setFocusPanel] = useState<HubFocusPanel>(initialFocusPanel);
  const [, setStoreTick] = useState(0);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Base Única de Movimentações
  const movementsSeqRef = useRef(0);
  const extSelectSeqRef = useRef(0);
  const relocSelectSeqRef = useRef(0);
  const [apiMovements, setApiMovements] = useState<MovementRecord[] | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<MovementOperationCategory | 'ALL'>('ALL');
  const [ledgerQuery, setLedgerQuery] = useState('');

  // Grupo C · Condução Externa / E · Actividade Produtiva / F · Retorno Temporário
  const [extSelectedItem, setExtSelectedItem] = useState<NationalInmateIndexItem | null>(null);
  const [extHydratedInmate, setExtHydratedInmate] = useState<Inmate | null>(null);
  const [extType, setExtType] = useState<
    Extract<
      MovementType,
      | 'SAIDA_DILIGENCIA'
      | 'HOSPITALIZACAO_EXTERNA'
      | 'SAIDA_ATIVIDADE_PRODUTIVA'
      | 'RETORNO_DILIGENCIA'
      | 'RETORNO_HOSPITAL'
      | 'RETORNO_ATIVIDADE_PRODUTIVA'
    >
  >('SAIDA_DILIGENCIA');
  const [extDoc, setExtDoc] = useState('');
  const [extAuthority, setExtAuthority] = useState('');
  const [extDestinationLabel, setExtDestinationLabel] = useState('');
  const [extNotes, setExtNotes] = useState('');

  // Grupo D · Movimentação Interna de Cela / Pavilhão / Bloco & Regimes
  const [relocSelectedItem, setRelocSelectedItem] = useState<NationalInmateIndexItem | null>(null);
  const [relocHydratedInmate, setRelocHydratedInmate] = useState<Inmate | null>(null);
  const [relocUnitPeers, setRelocUnitPeers] = useState<Inmate[]>([]);
  const [relocUnitAdmissions, setRelocUnitAdmissions] = useState<AdmissionRecord[]>([]);
  const [movInternaTipo, setMovInternaTipo] =
    useState<InternalMovementType>('MUDANCA_CELA_PAVILHAO');
  const [relocAllocType, setRelocAllocType] = useState<'DEFINITIVA' | 'PROVISORIA'>('DEFINITIVA');
  const [relocCellId, setRelocCellId] = useState('');
  const [relocTargetRegime, setRelocTargetRegime] = useState<PrisonRegime>('ORDINARIO');
  const [relocRehabOpinion, setRelocRehabOpinion] = useState<
    'FAVORAVEL' | 'NEUTRO' | 'DESFAVORAVEL' | ''
  >('');
  const [relocDispatchRef, setRelocDispatchRef] = useState('');
  const [relocDirectorOverride, setRelocDirectorOverride] = useState(false);
  const [relocDirectorOverrideReason, setRelocDirectorOverrideReason] = useState('');
  const [isolationAction, setIsolationAction] = useState<'ENTRADA' | 'SAIDA'>('ENTRADA');
  const [isolationCaseRef, setIsolationCaseRef] = useState('');
  const [isolationMaxDays, setIsolationMaxDays] = useState<number>(
    DEFAULT_DISCIPLINARY_ISOLATION_DAYS
  );
  const [relocProvLabel, setRelocProvLabel] = useState('');
  const [relocProvReason, setRelocProvReason] = useState('Reclassificação / Triagem Interna');
  const [relocDocNumber, setRelocDocNumber] = useState('');
  const [relocReason, setRelocReason] = useState('');

  // Grupo Transversal · Pesquisa rápida para abrir separador Jurídico na FUR
  const [legalLookupItem, setLegalLookupItem] = useState<NationalInmateIndexItem | null>(null);

  useEffect(() => {
    return pnapStore.subscribe(() => setStoreTick((t) => t + 1));
  }, []);

  const loadApiMovements = async () => {
    const seq = ++movementsSeqRef.current;
    if (!apiActive) return;
    try {
      const res = await fetchMovementsViaApi({
        ...(currentUser.assignments.role === 'CENTRAL_ADMIN' ? { provinceId } : {}),
        limit: 120
      });
      if (seq !== movementsSeqRef.current) return;
      setApiMovements(res.movements);
    } catch (err) {
      if (seq !== movementsSeqRef.current) return;
      setApiMovements(null);
      setFeedback({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : 'Falha ao carregar movimentações do servidor (a apresentar cache local).'
      });
    }
  };

  useEffect(() => {
    void loadApiMovements();
    return () => {
      movementsSeqRef.current += 1;
    };
  }, [apiActive, provinceId]);

  const operationalProvinceId: ProvinceId =
    currentUser.assignments.role === 'CENTRAL_ADMIN'
      ? provinceId
      : (currentUser.assignments.assignedProvinceId as ProvinceId) || provinceId;

  const activeConductionsCount = pnapStore
    .getExternalConductions(currentUser, operationalProvinceId)
    .filter((c) =>
      ['RASCUNHO', 'AUTORIZADA', 'EM_CONDUCAO', 'INTERNADO_HOSPITAL'].includes(c.status)
    ).length;

  const storeMovements = pnapStore.getMovements(currentUser);
  const allMovements = apiActive && apiMovements ? apiMovements : storeMovements;

  const filteredMovements = useMemo(() => {
    const q = ledgerQuery.trim().toLowerCase();
    return allMovements.filter((m) => {
      const cat = m.operationCategory || inferMovementCategory(m.type);
      if (categoryFilter !== 'ALL' && cat !== categoryFilter) return false;
      if (!q) return true;
      const hay = [
        m.inmateName,
        m.matricula,
        m.inmateId,
        m.documentNumber,
        m.authorityOrEscort,
        m.originEstablishmentId,
        m.targetEstablishmentId,
        m.destinationLabel,
        m.legalBasis,
        MOVEMENT_TYPE_LABELS[m.type]
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [allMovements, categoryFilter, ledgerQuery]);

  // Dados dinâmicos de estabelecimento para Grupo D (Movimentação Interna)
  const extInmate: Inmate | undefined =
    extHydratedInmate && extHydratedInmate.inmateId === extSelectedItem?.inmateId
      ? extHydratedInmate
      : pnapStore.getInmates().find((i) => i.inmateId === extSelectedItem?.inmateId);

  const extTransitionEval = useMemo<FurTransitionEvaluation | null>(() => {
    const targetInm = extInmate;
    const rawCustody = targetInm
      ? targetInm.isTerminalClosure
        ? 'FALECIDO'
        : resolveCustodyFromInmate(targetInm)
      : extSelectedItem
      ? resolveIndexCustodyState(extSelectedItem)
      : null;
    if (!rawCustody) return null;
    if (extType === 'HOSPITALIZACAO_EXTERNA' && rawCustody === 'EM_DILIGENCIA_EXTERNA') {
      return {
        allowed: true,
        fromStatus: toCanonicalFurStatus(rawCustody),
        toStatus: 'EM_CONDUCAO_EXTERNA',
        event: 'INICIAR_CONDUCAO'
      };
    }
    const ev: FurEvent = extType.startsWith('RETORNO_') ? 'RETORNAR_CONDUCAO' : 'INICIAR_CONDUCAO';
    return evaluateFurTransition(rawCustody, ev);
  }, [extInmate, extSelectedItem, extType]);

  const relocInmate: Inmate | undefined =
    relocHydratedInmate && relocHydratedInmate.inmateId === relocSelectedItem?.inmateId
      ? relocHydratedInmate
      : pnapStore.getInmates().find((i) => i.inmateId === relocSelectedItem?.inmateId);

  const relocFurCaps = useMemo(
    () => (relocInmate ? getAllowedFurCapabilities(relocInmate) : null),
    [relocInmate]
  );

  const relocEst = useMemo(() => {
    if (!relocInmate) return undefined;
    return pnapStore
      .getEstablishments(relocInmate.provinceId)
      .find((e) => e.establishmentId === relocInmate.establishmentId);
  }, [relocInmate]);

  const unitInmatesForFilter = useMemo(() => {
    if (!relocInmate) return [];
    const byId = new Map<string, Inmate>();
    pnapStore
      .getInmates()
      .filter((i) => i.establishmentId === relocInmate.establishmentId)
      .forEach((i) => byId.set(i.inmateId, i));
    relocUnitPeers
      .filter((i) => i.establishmentId === relocInmate.establishmentId)
      .forEach((i) => byId.set(i.inmateId, i));
    byId.set(relocInmate.inmateId, relocInmate);
    return Array.from(byId.values());
  }, [relocInmate, relocUnitPeers]);

  const effectiveRegimeForValidation: PrisonRegime =
    movInternaTipo === 'ALTERACAO_REGIME'
      ? relocTargetRegime
      : normalizePrisonRegime(relocInmate?.admission?.penalRegime);

  const validationMovTypeForCells: InternalMovementType =
    movInternaTipo === 'ISOLAMENTO_CAUTELAR_DISCIPLINAR' && isolationAction === 'SAIDA'
      ? 'MUDANCA_CELA_PAVILHAO'
      : movInternaTipo;

  const compatibleCellLookup = useMemo(
    () =>
      listCompatibleDestinationCells({
        est: relocEst,
        inmate: relocInmate,
        allInmatesInUnit: unitInmatesForFilter,
        effectiveRegime: effectiveRegimeForValidation,
        movInternaTipo: validationMovTypeForCells,
        directorYoungAdultOverride: relocDirectorOverride,
        directorOverrideReason: relocDirectorOverrideReason
      }),
    [
      relocEst,
      relocInmate,
      unitInmatesForFilter,
      effectiveRegimeForValidation,
      validationMovTypeForCells,
      relocDirectorOverride,
      relocDirectorOverrideReason
    ]
  );

  const compatibleCells = compatibleCellLookup.compatibleCells;
  const selectedCompatibleCell = useMemo(
    () => compatibleCells.find((c) => c.cellId === relocCellId),
    [compatibleCells, relocCellId]
  );

  useEffect(() => {
    if (compatibleCells.length === 0) {
      setRelocCellId('');
      return;
    }
    if (!compatibleCells.some((c) => c.cellId === relocCellId)) {
      setRelocCellId(compatibleCells[0].cellId);
    }
  }, [compatibleCells, relocCellId]);

  const relocAdmissionRecord = useMemo(() => {
    if (!relocInmate?.admission?.admissionId) return undefined;
    const fromApi = relocUnitAdmissions.find(
      (a) => a.admissionId === relocInmate.admission.admissionId
    );
    if (fromApi) return fromApi;
    return pnapStore
      .getAdmissions()
      .find((a) => a.admissionId === relocInmate.admission.admissionId);
  }, [relocInmate, relocUnitAdmissions]);

  const triageEval = useMemo(
    () =>
      relocInmate ? evaluateTriage30dSla(relocInmate, relocAdmissionRecord, relocEst) : null,
    [relocInmate, relocAdmissionRecord, relocEst]
  );

  const regressionEval = useMemo(
    () => (relocInmate ? evaluateRegimeRegressionTrigger(relocInmate) : null),
    [relocInmate]
  );

  const isolationSlaEval = useMemo(
    () =>
      relocInmate
        ? evaluateDisciplinaryIsolationSla(relocInmate.disciplinary?.disciplinaryIsolation)
        : null,
    [relocInmate]
  );

  const regimeChangeEval = useMemo(() => {
    if (!relocInmate || movInternaTipo !== 'ALTERACAO_REGIME') return null;
    return evaluateRegimeChangeEligibility(relocInmate, relocTargetRegime, {
      dispatchRef: relocDispatchRef.trim() || relocDocNumber.trim(),
      rehabOpinion:
        (relocRehabOpinion || relocInmate.rehabilitation?.rehabOpinion) as
          | 'FAVORAVEL'
          | 'NEUTRO'
          | 'DESFAVORAVEL'
          | undefined
    });
  }, [
    relocInmate,
    movInternaTipo,
    relocTargetRegime,
    relocDispatchRef,
    relocDocNumber,
    relocRehabOpinion
  ]);

  const relocPreview = useMemo(
    () =>
      previewCellAllocationCompatibility(relocEst, {
        inmateId: relocInmate?.inmateId,
        gender: relocInmate?.profile.gender || 'M',
        legalStatus:
          relocInmate?.consolidatedLegalStatus || relocInmate?.legal.legalStatus || 'PREVENTIVO',
        allocationType: relocAllocType,
        provisionalLocationLabel: relocProvLabel,
        provisionalReason: relocProvReason,
        pavilionId: selectedCompatibleCell?.pavilionId,
        blockId: selectedCompatibleCell?.blockId,
        cellId: selectedCompatibleCell?.cellId
      }),
    [
      relocEst,
      relocInmate,
      relocAllocType,
      relocProvLabel,
      relocProvReason,
      selectedCompatibleCell
    ]
  );

  const handleSelectExternalInmate = async (item: NationalInmateIndexItem) => {
    const seq = ++extSelectSeqRef.current;
    setExtSelectedItem(item);
    setExtHydratedInmate(null);
    setFeedback(null);
    if (focusPanel === 'returns_regularization') {
      const st = resolveIndexCustodyState(item);
      if (st === 'HOSPITALIZADO_EXTERNO') {
        setExtType('RETORNO_HOSPITAL');
      } else if (st === 'EM_DILIGENCIA_EXTERNA') {
        setExtType('RETORNO_DILIGENCIA');
      } else if (st === 'EM_ATIVIDADE_PRODUTIVA_EXTERNA') {
        setExtType('RETORNO_ATIVIDADE_PRODUTIVA');
      }
    }
    if (apiActive) {
      try {
        const res = await fetchInmateByIdViaApi(item.inmateId);
        if (seq !== extSelectSeqRef.current) return;
        setExtHydratedInmate(res.inmate);
        pnapStore.upsertLiveInmate(res.inmate);
      } catch {
        if (seq === extSelectSeqRef.current) setExtHydratedInmate(null);
      }
    }
  };

  const handleSelectRelocInmate = async (item: NationalInmateIndexItem) => {
    const seq = ++relocSelectSeqRef.current;
    setRelocSelectedItem(item);
    setRelocHydratedInmate(null);
    setFeedback(null);
    if (apiActive) {
      try {
        const [inmRes, peersRes, estsRes, admsRes] = await Promise.all([
          fetchInmateByIdViaApi(item.inmateId),
          fetchProvinceInmatesViaApi(item.provinceId).catch(() => ({ inmates: [] })),
          fetchProvinceEstablishmentsViaApi(item.provinceId).catch(() => ({ establishments: [] })),
          fetchAdmissionsViaApi().catch(() => ({ admissions: [] }))
        ]);
        if (seq !== relocSelectSeqRef.current) return;
        const hydrated = inmRes.inmate;
        setRelocHydratedInmate(hydrated);
        pnapStore.upsertLiveInmate(hydrated);
        setRelocUnitPeers(peersRes.inmates || []);
        setRelocUnitAdmissions(admsRes.admissions || []);
        if (estsRes.establishments?.length) {
          pnapStore.syncLiveEstablishments(item.provinceId, estsRes.establishments);
        }
        setRelocTargetRegime(normalizePrisonRegime(hydrated.admission?.penalRegime));
        setRelocRehabOpinion(hydrated.rehabilitation?.rehabOpinion || '');
        if (hydrated.disciplinary?.disciplinaryIsolation?.active) {
          setIsolationAction('SAIDA');
        } else {
          setIsolationAction('ENTRADA');
        }
      } catch {
        if (seq === relocSelectSeqRef.current) setRelocHydratedInmate(null);
      }
    } else {
      const localInm = pnapStore.getInmates().find((i) => i.inmateId === item.inmateId);
      if (localInm) {
        setRelocTargetRegime(normalizePrisonRegime(localInm.admission?.penalRegime));
        setRelocRehabOpinion(localInm.rehabilitation?.rehabOpinion || '');
        setIsolationAction(
          localInm.disciplinary?.disciplinaryIsolation?.active ? 'SAIDA' : 'ENTRADA'
        );
      }
    }
  };

  const handleSubmitTempMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (extTransitionEval && !extTransitionEval.allowed) {
      setFeedback({
        type: 'err',
        text:
          extTransitionEval.reason ||
          'Movimentação bloqueada pelo estado atual na State Machine da FUR.'
      });
      return;
    }
    if (!extSelectedItem || !extDoc.trim() || !extAuthority.trim()) {
      setFeedback({ type: 'err', text: 'Selecione o recluso e preencha documento e escolta/autoridade.' });
      return;
    }
    const targetInm =
      extHydratedInmate && extHydratedInmate.inmateId === extSelectedItem.inmateId
        ? extHydratedInmate
        : pnapStore.getInmates().find((i) => i.inmateId === extSelectedItem.inmateId);

    if (!apiActive) {
      const res = pnapStore.registerTemporaryMovementOffline(currentUser, extSelectedItem.inmateId, {
        type: extType,
        documentNumber: extDoc.trim(),
        authorityOrEscort: extAuthority.trim(),
        destinationLabel: extDestinationLabel.trim() || undefined,
        notes: extNotes.trim() || undefined
      });
      setFeedback({ type: res.success ? 'ok' : 'err', text: res.message });
      if (res.success) {
        setExtSelectedItem(null);
        setExtHydratedInmate(null);
        setExtDoc('');
        setExtAuthority('');
        setExtDestinationLabel('');
        setExtNotes('');
      }
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      const res = await registerMovementViaApi(extSelectedItem.inmateId, {
        type: extType,
        documentNumber: extDoc.trim(),
        authorityOrEscort: extAuthority.trim(),
        destinationLabel: extDestinationLabel.trim() || undefined,
        notes: extNotes.trim() || undefined,
        expectedVersion: targetInm?.version ?? extSelectedItem.version
      });
      pnapStore.upsertLiveInmate(res.inmate);
      setApiMovements((prev) => (prev ? [res.movement, ...prev] : [res.movement]));
      setFeedback({
        type: 'ok',
        text: `${MOVEMENT_TYPE_LABELS[extType]} registada · Custódia: ${res.inmate.custodyState}.`
      });
      setExtSelectedItem(null);
      setExtHydratedInmate(null);
      setExtDoc('');
      setExtAuthority('');
      setExtDestinationLabel('');
      setExtNotes('');
    } catch (err) {
      setFeedback({
        type: 'err',
        text:
          err instanceof ApiClientError || err instanceof Error
            ? err.message
            : 'Erro ao registar movimentação.'
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitInternalRelocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (relocFurCaps && !relocFurCaps.canMoveInternal) {
      setFeedback({
        type: 'err',
        text:
          relocFurCaps.blockedActionReason ||
          'Movimentação interna bloqueada pelo estado atual na State Machine da FUR.'
      });
      return;
    }
    if (!relocSelectedItem || !relocReason.trim()) {
      setFeedback({
        type: 'err',
        text: 'Selecione o recluso e informe o motivo da movimentação interna.'
      });
      return;
    }

    // Fluxo legado de localização provisória (sem cela definitiva)
    if (relocAllocType === 'PROVISORIA') {
      if (!relocPreview.valid) {
        setFeedback({ type: 'err', text: relocPreview.message || 'Alocação provisória inválida.' });
        return;
      }
      if (!apiActive) {
        const res = pnapStore.relocateInmateCellOffline(currentUser, relocSelectedItem.inmateId, {
          pavilionId: 'PROVISORIA',
          blockId: 'TRIAGEM',
          cellId: 'SEM_CELA_DEFINITIVA',
          allocationType: 'PROVISORIA',
          provisionalLocationLabel: relocProvLabel.trim(),
          provisionalReason: relocProvReason.trim(),
          reason: relocReason.trim(),
          documentNumber: relocDocNumber.trim() || undefined
        });
        setFeedback({ type: res.success ? 'ok' : 'err', text: res.message });
        if (res.success) {
          setRelocSelectedItem(null);
          setRelocHydratedInmate(null);
          setRelocDocNumber('');
          setRelocReason('');
        }
        return;
      }
      setBusy(true);
      setFeedback(null);
      try {
        const res = await relocateInmateCellViaApi(relocSelectedItem.inmateId, {
          targetPavilionId: 'PROVISORIA',
          targetBlockId: 'TRIAGEM',
          targetCellId: 'SEM_CELA_DEFINITIVA',
          allocationType: 'PROVISORIA',
          provisionalLocationLabel: relocProvLabel.trim(),
          provisionalReason: relocProvReason.trim(),
          documentNumber: relocDocNumber.trim() || `ORD-INT-${Date.now().toString().slice(-4)}`,
          authorityOrEscort: currentUser.profile.fullName,
          reason: relocReason.trim(),
          expectedVersion: relocInmate?.version ?? relocSelectedItem.version
        });
        pnapStore.upsertLiveInmate(res.inmate);
        setApiMovements((prev) => (prev ? [res.movement, ...prev] : [res.movement]));
        setFeedback({
          type: 'ok',
          text: `Alocação provisória registada: ${res.inmate.profile.fullName}.`
        });
        setRelocSelectedItem(null);
        setRelocHydratedInmate(null);
        setRelocDocNumber('');
        setRelocReason('');
      } catch (err) {
        setFeedback({
          type: 'err',
          text: err instanceof Error ? err.message : 'Erro ao registar alocação provisória.'
        });
      } finally {
        setBusy(false);
      }
      return;
    }

    if (movInternaTipo !== 'ALTERACAO_REGIME' && !selectedCompatibleCell) {
      setFeedback({
        type: 'err',
        text: 'Nenhuma cela compatível selecionada para esta movimentação.'
      });
      return;
    }

    const docNum =
      relocDocNumber.trim() ||
      relocDispatchRef.trim() ||
      `ORD-INT-${Date.now().toString().slice(-4)}`;

    if (!apiActive) {
      const res = pnapStore.executeInternalMovementOffline(currentUser, relocSelectedItem.inmateId, {
        movInternaTipo,
        targetPavilionId: selectedCompatibleCell?.pavilionId,
        targetBlockId: selectedCompatibleCell?.blockId,
        targetCellId: selectedCompatibleCell?.cellId,
        ...(movInternaTipo === 'ALTERACAO_REGIME'
          ? {
              targetRegime: relocTargetRegime,
              rehabOpinion: relocRehabOpinion || undefined,
              dispatchRef: relocDispatchRef.trim() || docNum
            }
          : {}),
        ...(relocDirectorOverride
          ? {
              directorYoungAdultOverride: true,
              directorOverrideReason: relocDirectorOverrideReason.trim()
            }
          : {}),
        ...(movInternaTipo === 'ISOLAMENTO_CAUTELAR_DISCIPLINAR'
          ? {
              isolationAction,
              isolationCaseRef: isolationCaseRef.trim() || undefined,
              isolationMaxDays
            }
          : {}),
        allocationType: 'DEFINITIVA',
        reason: relocReason.trim(),
        documentNumber: docNum
      });
      setFeedback({
        type: res.success ? 'ok' : 'err',
        text: res.capacityWarning ? `${res.message} · ${res.capacityWarning}` : res.message
      });
      if (res.success) {
        setRelocSelectedItem(null);
        setRelocHydratedInmate(null);
        setRelocDocNumber('');
        setRelocDispatchRef('');
        setRelocReason('');
        setIsolationCaseRef('');
      }
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      const res = await executeInternalMovementViaApi(relocSelectedItem.inmateId, {
        movInternaTipo,
        targetPavilionId: selectedCompatibleCell?.pavilionId,
        targetBlockId: selectedCompatibleCell?.blockId,
        targetCellId: selectedCompatibleCell?.cellId,
        ...(movInternaTipo === 'ALTERACAO_REGIME'
          ? {
              targetRegime: relocTargetRegime,
              rehabOpinion: relocRehabOpinion || undefined,
              dispatchRef: relocDispatchRef.trim() || docNum
            }
          : {}),
        ...(relocDirectorOverride
          ? {
              directorYoungAdultOverride: true,
              directorOverrideReason: relocDirectorOverrideReason.trim()
            }
          : {}),
        ...(movInternaTipo === 'ISOLAMENTO_CAUTELAR_DISCIPLINAR'
          ? {
              isolationAction,
              isolationCaseRef: isolationCaseRef.trim() || undefined,
              isolationMaxDays
            }
          : {}),
        allocationType: 'DEFINITIVA',
        documentNumber: docNum,
        authorityOrEscort: currentUser.profile.fullName,
        reason: relocReason.trim(),
        expectedVersion: relocInmate?.version ?? relocSelectedItem.version
      });
      pnapStore.upsertLiveInmate(res.inmate);
      setApiMovements((prev) => (prev ? [res.movement, ...prev] : [res.movement]));
      setFeedback({
        type: 'ok',
        text: `Movimentação interna concluída: ${res.inmate.profile.fullName} ➔ ${resolveLocationDisplay(res.inmate).label}${res.capacityWarning ? ` (${res.capacityWarning})` : ''}.`
      });
      setRelocSelectedItem(null);
      setRelocHydratedInmate(null);
      setRelocDocNumber('');
      setRelocDispatchRef('');
      setRelocReason('');
      setIsolationCaseRef('');
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao executar movimentação interna.'
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/80 backdrop-blur-sm"
    >
      <div className="bg-[#0b192c] text-white w-full max-w-4xl rounded-2xl sm:rounded-3xl shadow-2xl border border-blue-900/60 overflow-hidden flex flex-col max-h-[92dvh]">
        {/* Cabeçalho Oficial MOVIMENTAÇÃO PRISIONAL */}
        <div className="bg-[#10233f] px-4 py-3.5 sm:px-5 sm:py-4 border-b border-blue-800/60 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="bg-emerald-700 text-white p-2 rounded-xl shrink-0 shadow">
              <ArrowLeftRight className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm sm:text-base font-extrabold tracking-tight text-white">
                  MOVIMENTAÇÃO PRISIONAL
                </h2>
                <span className="text-[10px] bg-blue-950 text-blue-300 border border-blue-800 px-2 py-0.5 rounded uppercase font-semibold">
                  {currentUser.assignments.role === 'CENTRAL_ADMIN'
                    ? 'Nacional'
                    : operationalProvinceId.replace('_', ' ')}
                </span>
              </div>
              <p className="text-[11px] text-slate-300 truncate">
                Gestão integrada de entradas, saídas, deslocações e alterações de situação
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <ModalBackButton onClick={onClose} label="Voltar" />
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar"
              className="text-slate-400 hover:text-white bg-slate-800/70 p-2 rounded-xl cursor-pointer shrink-0"
            >
              <X className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>
          </div>
        </div>

        {/* Corpo com scroll */}
        <div className="p-3.5 sm:p-5 overflow-y-auto flex-1 space-y-4 text-xs">
          {/* Grelha Unificada dos 6 Grupos Funcionais (A-F) + Grupo Transversal */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onOpenEntradaSaida('new_admission')}
              className="flex items-center gap-3 px-3.5 py-3 rounded-xl bg-[#10233f] hover:bg-[#163055] border border-blue-900/60 text-left transition-all cursor-pointer"
            >
              <LogIn className="w-4 h-4 text-emerald-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-bold text-white">Entradas e internamentos</div>
                <div className="text-[10px] text-slate-400 truncate">
                  Grupo A · 1.º internamento, reinternamento ou ingresso por transferência – Processo Individual
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onOpenEntradaSaida('new_exit')}
              className="flex items-center gap-3 px-3.5 py-3 rounded-xl bg-[#10233f] hover:bg-[#163055] border border-blue-900/60 text-left transition-all cursor-pointer"
            >
              <LogOut className="w-4 h-4 text-amber-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-bold text-white">Libertações (Solturas)</div>
                <div className="text-[10px] text-slate-400 truncate">
                  Grupo A · Cumprimento de pena, liberdade condicional/provisória, indulto ou amnistia
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onOpenEntradaSaida('transfers')}
              className="flex items-center gap-3 px-3.5 py-3 rounded-xl bg-[#10233f] hover:bg-[#163055] border border-blue-900/60 text-left transition-all cursor-pointer"
            >
              <Building2 className="w-4 h-4 text-purple-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-bold text-white">Transferências</div>
                <div className="text-[10px] text-slate-400 truncate">
                  Grupo B · Definitiva, temporária ou precária (Origem ➔ Trânsito ➔ Receção)
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setFeedback(null);
                setExtType('SAIDA_DILIGENCIA');
                setFocusPanel(focusPanel === 'external_escort' ? 'ledger' : 'external_escort');
              }}
              className={`flex items-center gap-3 px-3.5 py-3 rounded-xl border text-left transition-all cursor-pointer ${
                focusPanel === 'external_escort'
                  ? 'bg-sky-950/70 border-sky-500/70'
                  : 'bg-[#10233f] hover:bg-[#163055] border-blue-900/60'
              }`}
            >
              <Truck className="w-4 h-4 text-sky-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-bold text-white tabular-nums">
                  Conduções externas
                  {activeConductionsCount > 0 ? (
                    <span className="text-[11px] font-semibold text-sky-300">
                      {' '}
                      · {activeConductionsCount} ativa(s)
                    </span>
                  ) : null}
                </div>
                <div className="text-[10px] text-slate-400 truncate">
                  Grupo C · Tribunal, PGR, hospitalização externa, escoltas e Portaria
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setFeedback(null);
                setFocusPanel(focusPanel === 'internal_relocation' ? 'ledger' : 'internal_relocation');
              }}
              className={`flex items-center gap-3 px-3.5 py-3 rounded-xl border text-left transition-all cursor-pointer ${
                focusPanel === 'internal_relocation'
                  ? 'bg-indigo-950/70 border-indigo-500/70'
                  : 'bg-[#10233f] hover:bg-[#163055] border-blue-900/60'
              }`}
            >
              <ArrowLeftRight className="w-4 h-4 text-indigo-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-bold text-white">Movimentações internas</div>
                <div className="text-[10px] text-slate-400 truncate">
                  Grupo D · Mudança de pavilhão, bloco, cela ou alojamento provisório
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setFeedback(null);
                setExtType('SAIDA_ATIVIDADE_PRODUTIVA');
                setFocusPanel(focusPanel === 'temporary_passes' ? 'ledger' : 'temporary_passes');
              }}
              className={`flex items-center gap-3 px-3.5 py-3 rounded-xl border text-left transition-all cursor-pointer ${
                focusPanel === 'temporary_passes'
                  ? 'bg-amber-950/60 border-amber-500/70'
                  : 'bg-[#10233f] hover:bg-[#163055] border-blue-900/60'
              }`}
            >
              <CalendarClock className="w-4 h-4 text-amber-300 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-bold text-white">Licenças de saída</div>
                <div className="text-[10px] text-slate-400 truncate">
                  Grupo E · Licenças jurisdicionais, administrativas e saídas em regime aberto/semiaberto
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setFeedback(null);
                setExtType('RETORNO_HOSPITAL');
                setFocusPanel(
                  focusPanel === 'returns_regularization' ? 'ledger' : 'returns_regularization'
                );
              }}
              className={`flex items-center gap-3 px-3.5 py-3 rounded-xl border text-left transition-all cursor-pointer ${
                focusPanel === 'returns_regularization'
                  ? 'bg-teal-950/60 border-teal-500/70'
                  : 'bg-[#10233f] hover:bg-[#163055] border-blue-900/60'
              }`}
            >
              <RotateCcw className="w-4 h-4 text-teal-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-bold text-white">Retornos e capturas</div>
                <div className="text-[10px] text-slate-400 truncate">
                  Grupo F · Regresso de condução externa, retorno de licença de saída e captura de evadido
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setFeedback(null);
                setFocusPanel(focusPanel === 'juridico_penal' ? 'ledger' : 'juridico_penal');
              }}
              className={`flex items-center gap-3 px-3.5 py-3 rounded-xl border text-left transition-all cursor-pointer ${
                focusPanel === 'juridico_penal'
                  ? 'bg-violet-950/70 border-violet-500/70'
                  : 'bg-[#10233f] hover:bg-[#163055] border-violet-800/50'
              }`}
            >
              <Scale className="w-4 h-4 text-violet-300 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-bold text-white">Situação jurídico-penal</div>
                <div className="text-[10px] text-violet-200/80 truncate">
                  Grupo Transversal · Sem deslocação física (transição, processos, LC)
                </div>
              </div>
            </button>

            <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3 px-3.5 py-3 rounded-xl bg-[#10233f] border border-rose-900/60">
              <div className="flex items-center gap-3 min-w-0">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white">Evasões e Óbitos</div>
                  <div className="text-[10px] text-slate-400 truncate">
                    Ocorrências extraordinárias de saída · Registo de evasão/fuga ou certificação de óbito
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenEntradaSaida('new_exit', 'EVASAO')}
                  className="px-2.5 py-1.5 rounded-lg bg-rose-950/80 hover:bg-rose-900 text-rose-200 border border-rose-700/60 text-[11px] font-semibold cursor-pointer"
                >
                  Registar Evasão
                </button>
                <button
                  type="button"
                  onClick={() => onOpenEntradaSaida('new_exit', 'OBITO')}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-600/60 text-[11px] font-semibold cursor-pointer"
                >
                  Registar Óbito
                </button>
              </div>
            </div>
          </div>

          {feedback && (
            <div
              className={`px-3 py-2 rounded-xl text-xs flex items-center justify-between gap-2 border ${
                feedback.type === 'ok'
                  ? 'bg-emerald-950/80 border-emerald-600/50 text-emerald-200'
                  : 'bg-rose-950/80 border-rose-600/50 text-rose-200'
              }`}
            >
              <span className="flex items-center gap-1.5 min-w-0">
                {feedback.type === 'ok' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span className="break-words">{feedback.text}</span>
              </span>
              <button
                type="button"
                onClick={() => setFeedback(null)}
                className="text-slate-300 hover:text-white font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>
          )}

          {/* PAINEL GRUPO C: CONDUÇÕES EXTERNAS & ESCOLTAS */}
          {focusPanel === 'external_escort' && (
            <div className="bg-[#10233f] border border-sky-800/60 rounded-2xl p-4 space-y-3">
              <div className="flex items-start justify-between gap-2 flex-wrap">
                <div className="min-w-0 flex-1">
                  <h3 className="text-xs font-bold text-white">
                    Grupo C · Conduções Externas &amp; Escoltas (Lei n.º 8/08 · Dec. Exec. 272/16)
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Reserva automaticamente a vaga/cela na unidade de origem enquanto o recluso se encontra em condução externa (Ausente Temporariamente).
                  </p>
                </div>
                <ModalBackButton
                  onClick={() => {
                    setFeedback(null);
                    setFocusPanel('ledger');
                  }}
                  label="Voltar aos Grupos"
                  title="Fechar painel de conduções externas"
                />
              </div>

              <ExternalConductionsPanel
                provinceId={operationalProvinceId}
                currentUser={currentUser}
                apiActive={apiActive}
                onOpenInmateDossierTab={onOpenInmateDossierTab}
                onConductionChanged={() => void loadApiMovements()}
              />
            </div>
          )}

          {/* PAINEL GRUPO E / F: LICENÇAS DE SAÍDA, ACTIVIDADE PRODUTIVA E RETORNOS */}
          {(focusPanel === 'temporary_passes' ||
            focusPanel === 'returns_regularization') && (
            <div className="bg-[#10233f] border border-blue-800/60 rounded-2xl p-4 space-y-3">
              <div className="flex items-start justify-between gap-2 flex-wrap">
                <div className="min-w-0 flex-1">
                  <h3 className="text-xs font-bold text-white">
                    {focusPanel === 'temporary_passes'
                      ? 'Grupo E · Licenças de Saída (Jurisdicionais, Administrativas e Regime Aberto/Semiaberto)'
                      : 'Grupo F · Retornos de Condução Externa, Licenças e Capturas'}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    {focusPanel === 'temporary_passes'
                      ? 'Emita licença de saída / passe autorizado (com prazo limite) ou destaque em atividade produtiva externa.'
                      : 'Registe o retorno de condução externa, retorno de licença de saída ou captura de evadido.'}
                  </p>
                </div>

                <ModalBackButton
                  onClick={() => {
                    setFeedback(null);
                    setFocusPanel('ledger');
                  }}
                  label="Voltar aos Grupos"
                  title="Fechar este painel de movimentação"
                />

                {focusPanel === 'temporary_passes' && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenEntradaSaida('new_exit', 'PASSE_EXTRAPENAL')}
                      className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold px-3 py-1.5 rounded-xl text-[11px] cursor-pointer"
                    >
                      Emitir Licença / Passe
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenEntradaSaida('passes')}
                      className="bg-[#0b192c] hover:bg-slate-800 text-amber-300 border border-amber-700/60 font-semibold px-3 py-1.5 rounded-xl text-[11px] cursor-pointer"
                    >
                      Gerir Licenças / Passes
                    </button>
                  </div>
                )}

                {focusPanel === 'returns_regularization' && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onOpenEntradaSaida('passes')}
                      className="bg-amber-600 hover:bg-amber-500 text-white font-bold px-2.5 py-1.5 rounded-xl text-[11px] cursor-pointer"
                    >
                      Retorno de Licença / Passe
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenEntradaSaida('recapture')}
                      className="bg-rose-600 hover:bg-rose-500 text-white font-bold px-2.5 py-1.5 rounded-xl text-[11px] cursor-pointer"
                    >
                      Captura de Evadido
                    </button>
                  </div>
                )}
              </div>

              <form onSubmit={handleSubmitTempMovement} className="space-y-2.5">
                <InmateSmartFinder
                  currentUser={currentUser}
                  provinceId={operationalProvinceId}
                  apiActive={apiActive}
                  custodyScope={
                    focusPanel === 'returns_regularization' ? 'EXTERNAL_ESCORT_OUT' : 'ACTIVE_IN_UNIT'
                  }
                  restrictToOperableJurisdiction={true}
                  selectedItem={extSelectedItem}
                  onSelect={handleSelectExternalInmate}
                  onClear={() => {
                    setExtSelectedItem(null);
                    setExtHydratedInmate(null);
                  }}
                  placeholder={
                    focusPanel === 'returns_regularization'
                      ? 'Procurar recluso em condução externa, hospital ou atividade externa...'
                      : 'Procurar recluso pela FUR (nome, matrícula, BI, cela)...'
                  }
                  emptyHint={
                    focusPanel === 'returns_regularization'
                      ? 'Nenhum recluso em diligência externa, hospitalização ou atividade produtiva externa.'
                      : undefined
                  }
                />

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <select
                    value={extType}
                    onChange={(e) => setExtType(e.target.value as typeof extType)}
                    aria-label="Tipo de operação"
                    className="bg-[#0b192c] border border-blue-800/80 rounded-xl px-3 py-2 text-white cursor-pointer"
                  >
                    {focusPanel === 'temporary_passes' && (
                      <option value="SAIDA_ATIVIDADE_PRODUTIVA">
                        Destaque p/ Actividade Produtiva Externa
                      </option>
                    )}
                    {focusPanel === 'returns_regularization' && (
                      <>
                        <option value="RETORNO_HOSPITAL">Regresso de Hospitalização</option>
                        <option value="RETORNO_DILIGENCIA">Regresso de Diligência / Tribunal</option>
                        <option value="RETORNO_ATIVIDADE_PRODUTIVA">
                          Regresso de Actividade Produtiva
                        </option>
                      </>
                    )}
                  </select>

                  <input
                    type="text"
                    value={extDoc}
                    onChange={(e) => setExtDoc(e.target.value)}
                    placeholder="N.º Guia / Ofício / Mandado *"
                    className="bg-[#0b192c] border border-blue-800/80 rounded-xl px-3 py-2 text-white font-mono placeholder:text-slate-500"
                    required
                  />

                  <input
                    type="text"
                    value={extAuthority}
                    onChange={(e) => setExtAuthority(e.target.value)}
                    placeholder="Autoridade / Escolta Responsável *"
                    className="bg-[#0b192c] border border-blue-800/80 rounded-xl px-3 py-2 text-white placeholder:text-slate-500"
                    required
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={extDestinationLabel}
                    onChange={(e) => setExtDestinationLabel(e.target.value)}
                    placeholder="Local / Hospital / Tribunal / Entidade de destino"
                    className="bg-[#0b192c] border border-blue-800/80 rounded-xl px-3 py-2 text-white placeholder:text-slate-500"
                  />
                  <input
                    type="text"
                    value={extNotes}
                    onChange={(e) => setExtNotes(e.target.value)}
                    placeholder="Fundamento jurídico / observações (opcional)"
                    className="bg-[#0b192c] border border-blue-800/80 rounded-xl px-3 py-2 text-white placeholder:text-slate-500"
                  />
                </div>

                {extTransitionEval && !extTransitionEval.allowed && (
                  <div className="bg-rose-950/70 border border-rose-700/70 rounded-xl px-3 py-2 text-[11px] text-rose-200 flex items-center gap-2">
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                    <span>{extTransitionEval.reason}</span>
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={
                      busy ||
                      !extSelectedItem ||
                      Boolean(extTransitionEval && !extTransitionEval.allowed)
                    }
                    className="bg-blue-600 hover:bg-blue-500 text-white font-bold px-4 py-2 rounded-xl cursor-pointer disabled:opacity-50"
                  >
                    Registar Movimentação na Base Única
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* PAINEL GRUPO D: MOVIMENTAÇÃO INTERNA & REGIMES (ART. 17.º–18.º NEP & 62.º–71.º LEI 8/08) */}
          {focusPanel === 'internal_relocation' && (
            <form
              onSubmit={handleSubmitInternalRelocation}
              className="bg-[#10233f] border border-indigo-700/60 rounded-2xl p-4 space-y-3"
            >
              <div className="flex items-start justify-between gap-2 flex-wrap">
                <div className="min-w-0 flex-1">
                  <h3 className="text-xs font-bold text-white">
                    Grupo D · Movimentações Internas &amp; Regimes (FUR)
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Aplica as 7 travas rígidas de separação (sexo, idade, estatuto, família delitiva, incompatibilidades, maternidade e contágio) e mantém o efetivo global inalterado.
                  </p>
                </div>
                <ModalBackButton
                  onClick={() => {
                    setFeedback(null);
                    setFocusPanel('ledger');
                  }}
                  label="Voltar aos Grupos"
                  title="Fechar painel de movimentação interna"
                />
              </div>

              {/* 4 Botões Operacionais Diretos */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setRelocAllocType('DEFINITIVA');
                    setMovInternaTipo('MUDANCA_CELA_PAVILHAO');
                  }}
                  className={`px-3 py-2 rounded-xl text-[11px] font-semibold border text-left transition-colors cursor-pointer ${
                    movInternaTipo === 'MUDANCA_CELA_PAVILHAO' && relocAllocType === 'DEFINITIVA'
                      ? 'bg-indigo-600 border-indigo-400 text-white'
                      : 'bg-[#0b192c] border-blue-900/70 text-slate-300 hover:text-white'
                  }`}
                >
                  Mover Cela/Pavilhão
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRelocAllocType('DEFINITIVA');
                    setMovInternaTipo('AFETACAO_DEFINITIVA');
                  }}
                  className={`px-3 py-2 rounded-xl text-[11px] font-semibold border text-left transition-colors cursor-pointer ${
                    movInternaTipo === 'AFETACAO_DEFINITIVA'
                      ? 'bg-emerald-700 border-emerald-500 text-white'
                      : 'bg-[#0b192c] border-blue-900/70 text-slate-300 hover:text-white'
                  }`}
                >
                  Concluir Triagem 30d &rarr; Afetar Bloco
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRelocAllocType('DEFINITIVA');
                    setMovInternaTipo('ALTERACAO_REGIME');
                  }}
                  className={`px-3 py-2 rounded-xl text-[11px] font-semibold border text-left transition-colors cursor-pointer ${
                    movInternaTipo === 'ALTERACAO_REGIME'
                      ? 'bg-violet-700 border-violet-500 text-white'
                      : 'bg-[#0b192c] border-blue-900/70 text-slate-300 hover:text-white'
                  }`}
                >
                  Alterar Regime
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRelocAllocType('DEFINITIVA');
                    setMovInternaTipo('ISOLAMENTO_CAUTELAR_DISCIPLINAR');
                  }}
                  className={`px-3 py-2 rounded-xl text-[11px] font-semibold border text-left transition-colors cursor-pointer ${
                    movInternaTipo === 'ISOLAMENTO_CAUTELAR_DISCIPLINAR'
                      ? 'bg-rose-700 border-rose-500 text-white'
                      : 'bg-[#0b192c] border-blue-900/70 text-slate-300 hover:text-white'
                  }`}
                >
                  Registar Isolamento
                </button>
              </div>

              <InmateSmartFinder
                currentUser={currentUser}
                provinceId={operationalProvinceId}
                apiActive={apiActive}
                custodyScope="ACTIVE_IN_UNIT"
                restrictToOperableJurisdiction={true}
                selectedItem={relocSelectedItem}
                onSelect={handleSelectRelocInmate}
                onClear={() => {
                  setRelocSelectedItem(null);
                  setRelocHydratedInmate(null);
                }}
                placeholder="Selecionar recluso ativo na unidade para movimentação interna / regime..."
              />

              {relocInmate && (
                <div className="bg-[#0b192c] p-3 rounded-xl border border-blue-900/60 space-y-2 text-[11px]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-slate-300">
                      <span>
                        Alocação atual:{' '}
                        <strong className="text-indigo-300 font-mono">
                          {resolveLocationDisplay(relocInmate, relocEst).label}
                        </strong>
                      </span>
                      <span className="text-slate-600">&middot;</span>
                      <span>
                        Regime:{' '}
                        <strong className="text-white">
                          {PRISON_REGIME_LABELS[normalizePrisonRegime(relocInmate.admission?.penalRegime)]}
                        </strong>
                      </span>
                      <span className="text-slate-600">&middot;</span>
                      <span className="tabular-nums">
                        Estatuto:{' '}
                        <strong className="text-white">
                          {relocInmate.consolidatedLegalStatus || relocInmate.legal.legalStatus}
                        </strong>
                      </span>
                    </div>

                    {movInternaTipo === 'MUDANCA_CELA_PAVILHAO' && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setRelocAllocType('DEFINITIVA')}
                          className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                            relocAllocType === 'DEFINITIVA'
                              ? 'bg-indigo-600 text-white'
                              : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          Cela Compatível
                        </button>
                        <button
                          type="button"
                          onClick={() => setRelocAllocType('PROVISORIA')}
                          className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                            relocAllocType === 'PROVISORIA'
                              ? 'bg-amber-600 text-slate-950'
                              : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          Provisória
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Alerta Automático de Regressão de Regime (Evasão/Recaptura ou Infração Grave) */}
                  {regressionEval?.triggered && (
                    <div className="bg-rose-950/70 border border-rose-700/70 rounded-lg px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-rose-200">
                      <div className="min-w-0 flex-1">
                        <div className="font-bold">
                          Alerta de Regressão de Regime Obrigatória
                        </div>
                        <div className="text-[10px] text-rose-200/90">
                          {regressionEval.reasons.join(' ')}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setRelocAllocType('DEFINITIVA');
                          setMovInternaTipo('ALTERACAO_REGIME');
                          setRelocTargetRegime(
                            normalizePrisonRegime(relocInmate.admission?.penalRegime) === 'ABERTO'
                              ? 'SEMIABERTO'
                              : 'FECHADO'
                          );
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold text-[10px] shrink-0 cursor-pointer"
                      >
                        Reavaliar Regressão de Regime
                      </button>
                    </div>
                  )}

                  {/* SLA de Triagem 30 Dias */}
                  {(movInternaTipo === 'AFETACAO_DEFINITIVA' || triageEval?.inTriage) && triageEval && (
                    <div
                      className={`rounded-lg px-3 py-2 border text-[11px] ${
                        triageEval.canConcludeTriageToDefinitiveBlock
                          ? 'bg-emerald-950/40 border-emerald-700/60 text-emerald-200'
                          : 'bg-amber-950/50 border-amber-700/60 text-amber-200'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold">
                          SLA Triagem 30d &middot;{' '}
                          <span className="tabular-nums">
                            {triageEval.daysElapsed}d decorridos ({triageEval.daysRemaining >= 0 ? `${triageEval.daysRemaining}d restantes` : `excedido há ${Math.abs(triageEval.daysRemaining)}d`})
                          </span>
                        </span>
                        <span className="text-[10px]">
                          Acta 30d Diretor: {triageEval.hasDirectorInterviewAct ? 'OK' : 'Pendente'} &middot; Plano Individual: {triageEval.hasIndividualPlan ? 'OK' : 'Pendente'}
                        </span>
                      </div>
                      {!triageEval.canConcludeTriageToDefinitiveBlock &&
                        movInternaTipo === 'AFETACAO_DEFINITIVA' && (
                          <div className="text-[10px] mt-1 text-rose-300 font-semibold">
                            Bloqueado (HTTP 422): {triageEval.missingRequirements.join(' · ')}. Conclua no processo de Admissão antes de afetar ao bloco definitivo.
                          </div>
                        )}
                    </div>
                  )}

                  {/* Estado de Isolamento Disciplinar Ativo */}
                  {isolationSlaEval?.active && (
                    <div className="bg-amber-950/50 border border-amber-700/60 rounded-lg px-3 py-2 text-amber-200 flex flex-wrap items-center justify-between gap-2">
                      <span className="tabular-nums">
                        Isolamento Disciplinar ativo (Auto{' '}
                        <strong className="font-mono">
                          {relocInmate.disciplinary?.disciplinaryIsolation?.caseRef}
                        </strong>
                        ) &middot; {isolationSlaEval.daysElapsed}d decorridos &middot; Limite:{' '}
                        {isolationSlaEval.maxLegalEndDate?.split('T')[0]}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Painel específico de Alteração de Regime (Art. 62.º–71.º Lei 8/08) */}
              {relocInmate && movInternaTipo === 'ALTERACAO_REGIME' && (
                <div className="bg-[#0b192c] p-3 rounded-xl border border-violet-800/60 space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[10px] text-slate-400 mb-1">
                        Regime Prisional de Destino *
                      </label>
                      <select
                        value={relocTargetRegime}
                        onChange={(e) => setRelocTargetRegime(e.target.value as PrisonRegime)}
                        className="w-full bg-[#10233f] border border-violet-700/70 rounded-xl px-2.5 py-2 text-white cursor-pointer"
                      >
                        {PRISON_REGIME_ORDER.map((r) => (
                          <option key={r} value={r}>
                            {PRISON_REGIME_LABELS[r]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-400 mb-1">
                        Parecer de Reabilitação
                      </label>
                      <select
                        value={relocRehabOpinion}
                        onChange={(e) =>
                          setRelocRehabOpinion(
                            e.target.value as 'FAVORAVEL' | 'NEUTRO' | 'DESFAVORAVEL' | ''
                          )
                        }
                        className="w-full bg-[#10233f] border border-blue-800/80 rounded-xl px-2.5 py-2 text-white cursor-pointer"
                      >
                        <option value="">Usar atual da FUR</option>
                        <option value="FAVORAVEL">FAVORÁVEL</option>
                        <option value="NEUTRO">NEUTRO</option>
                        <option value="DESFAVORAVEL">DESFAVORÁVEL</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-400 mb-1">
                        Despacho Diretor / Conselho Técnico *
                      </label>
                      <input
                        type="text"
                        value={relocDispatchRef}
                        onChange={(e) => setRelocDispatchRef(e.target.value)}
                        placeholder="Ex: DESP-CT-042/2026"
                        className="w-full bg-[#10233f] border border-blue-800/80 rounded-xl px-2.5 py-2 text-white font-mono placeholder:text-slate-500"
                      />
                    </div>
                  </div>
                  {regimeChangeEval && !regimeChangeEval.allowed && (
                    <div className="bg-rose-950/70 border border-rose-700/70 rounded-lg px-3 py-2 text-[11px] text-rose-200 space-y-0.5">
                      {regimeChangeEval.blockedReasons.map((r, i) => (
                        <div key={i}>{r}</div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Painel específico de Isolamento Cautelar / Disciplinar */}
              {relocInmate && movInternaTipo === 'ISOLAMENTO_CAUTELAR_DISCIPLINAR' && (
                <div className="bg-[#0b192c] p-3 rounded-xl border border-rose-800/60 space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[10px] text-slate-400 mb-1">Operação *</label>
                      <select
                        value={isolationAction}
                        onChange={(e) =>
                          setIsolationAction(e.target.value as 'ENTRADA' | 'SAIDA')
                        }
                        className="w-full bg-[#10233f] border border-rose-700/70 rounded-xl px-2.5 py-2 text-white cursor-pointer"
                      >
                        <option value="ENTRADA">Entrada em Cela Disciplinar</option>
                        <option value="SAIDA">Saída / Levantamento de Isolamento</option>
                      </select>
                    </div>
                    {isolationAction === 'ENTRADA' && (
                      <>
                        <div>
                          <label className="block text-[10px] text-slate-400 mb-1">
                            N.º Auto Disciplinar Vinculado *
                          </label>
                          <input
                            type="text"
                            value={isolationCaseRef}
                            onChange={(e) => setIsolationCaseRef(e.target.value)}
                            placeholder="Ex: PD-2026/018"
                            className="w-full bg-[#10233f] border border-rose-700/70 rounded-xl px-2.5 py-2 text-white font-mono placeholder:text-slate-500"
                            required
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-400 mb-1">
                            SLA Máximo Legal (1–{MAX_LEGAL_DISCIPLINARY_ISOLATION_DAYS} dias)
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={MAX_LEGAL_DISCIPLINARY_ISOLATION_DAYS}
                            value={isolationMaxDays}
                            onChange={(e) =>
                              setIsolationMaxDays(
                                Math.min(
                                  MAX_LEGAL_DISCIPLINARY_ISOLATION_DAYS,
                                  Math.max(1, Number(e.target.value) || 1)
                                )
                              )
                            }
                            className="w-full bg-[#10233f] border border-blue-800/80 rounded-xl px-2.5 py-2 text-white tabular-nums"
                          />
                        </div>
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* Dropdown Pré-Filtrado de Celas Compatíveis + Badge de Ocupação + Alerta Âmbar */}
              {relocInmate && relocAllocType === 'DEFINITIVA' && (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-[11px] font-semibold text-slate-200">
                      Cela de Destino Compatível ({compatibleCells.length} elegíveis)
                    </label>
                    {compatibleCellLookup.blockedCount > 0 && (
                      <span className="text-[10px] text-slate-400 tabular-nums">
                        {compatibleCellLookup.blockedCount} celas ocultadas pelas 7 travas legais
                      </span>
                    )}
                  </div>

                  <select
                    value={relocCellId}
                    onChange={(e) => setRelocCellId(e.target.value)}
                    aria-label="Cela de destino compatível"
                    className="w-full bg-[#0b192c] border border-blue-800/80 rounded-xl px-3 py-2 text-white font-mono cursor-pointer tabular-nums"
                  >
                    {compatibleCells.length === 0 ? (
                      <option value="">
                        Nenhuma cela compatível encontrada na unidade
                      </option>
                    ) : (
                      compatibleCells.map((c) => (
                        <option key={c.cellId} value={c.cellId}>
                          {c.pavilionName} · {c.blockName} ({BLOCO_FAMILIA_LABELS[c.blockCrimeFamily]}) · {c.cellCode} [{c.occupancyBadge}]{c.isAtOrOverCapacity ? ' [LOTAÇÃO MÁXIMA]' : ''}
                        </option>
                      ))
                    )}
                  </select>

                  {selectedCompatibleCell && (
                    <div className="flex flex-wrap items-center justify-between gap-2 bg-[#0b192c] px-3 py-2 rounded-xl border border-blue-900/60 text-[11px]">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-slate-300">
                          {PAVILION_TIPO_LABELS[selectedCompatibleCell.pavilionTipo]}
                        </span>
                        <span className="text-slate-600">&middot;</span>
                        <span className="font-mono font-bold text-emerald-300 tabular-nums">
                          {selectedCompatibleCell.occupancyBadge}
                        </span>
                      </div>
                      {selectedCompatibleCell.isAtOrOverCapacity && (
                        <span className="bg-amber-950/80 border border-amber-600/60 text-amber-200 px-2 py-0.5 rounded font-semibold tabular-nums">
                          Alerta Lotação: {selectedCompatibleCell.occupancyBadge} (capacidade atingida)
                        </span>
                      )}
                    </div>
                  )}

                  {compatibleCells.length === 0 && compatibleCellLookup.blockedReasonsSample.length > 0 && (
                    <div className="bg-rose-950/60 border border-rose-700/70 rounded-xl px-3 py-2 text-[11px] text-rose-200 space-y-0.5">
                      {compatibleCellLookup.blockedReasonsSample.map((reason, idx) => (
                        <div key={idx}>{reason}</div>
                      ))}
                    </div>
                  )}

                  {/* Exceção de Diretor para Jovem Adulto 16-20 anos */}
                  {(() => {
                    const age = calculateAgeYears(relocInmate.profile.dateOfBirth);
                    const isDirOrCmd =
                      currentUser.assignments.role === 'ESTABLISHMENT_DIRECTOR' ||
                      currentUser.assignments.role === 'PROVINCIAL_COMMAND' ||
                      currentUser.assignments.role === 'CENTRAL_ADMIN';
                    if (age !== null && age >= 16 && age < 21 && isDirOrCmd) {
                      return (
                        <div className="bg-[#0b192c] p-2.5 rounded-xl border border-amber-800/50 space-y-1.5">
                          <label className="flex items-center gap-2 text-[11px] text-amber-200 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={relocDirectorOverride}
                              onChange={(e) => setRelocDirectorOverride(e.target.checked)}
                              className="rounded cursor-pointer"
                            />
                            <span>
                              Autorização expressa do Diretor (Jovem Adulto {age} anos &rarr; cela comum fundamentada no Plano Individual)
                            </span>
                          </label>
                          {relocDirectorOverride && (
                            <input
                              type="text"
                              value={relocDirectorOverrideReason}
                              onChange={(e) => setRelocDirectorOverrideReason(e.target.value)}
                              placeholder="Fundamentação do Diretor vinculada ao Plano Individual *"
                              className="w-full bg-[#10233f] border border-amber-700/70 rounded-lg px-2.5 py-1.5 text-white text-[11px] placeholder:text-slate-500"
                              required
                            />
                          )}
                        </div>
                      );
                    }
                    return null;
                  })()}
                </div>
              )}

              {relocInmate && relocAllocType === 'PROVISORIA' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={relocProvLabel}
                    onChange={(e) => setRelocProvLabel(e.target.value)}
                    placeholder="Localização Provisória (ex: Ala de Triagem B) *"
                    className="bg-[#0b192c] border border-amber-700/70 rounded-xl px-3 py-2 text-white placeholder:text-slate-500"
                    required
                  />
                  <input
                    type="text"
                    value={relocProvReason}
                    onChange={(e) => setRelocProvReason(e.target.value)}
                    placeholder="Motivo da alocação provisória *"
                    className="bg-[#0b192c] border border-amber-700/70 rounded-xl px-3 py-2 text-white placeholder:text-slate-500"
                    required
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  value={relocReason}
                  onChange={(e) => setRelocReason(e.target.value)}
                  placeholder="Motivo / Fundamento da movimentação interna *"
                  className="bg-[#0b192c] border border-blue-800/80 rounded-xl px-3 py-2 text-white placeholder:text-slate-500"
                  required
                />
                <input
                  type="text"
                  value={relocDocNumber}
                  onChange={(e) => setRelocDocNumber(e.target.value)}
                  placeholder="N.º Ordem / Despacho Interno (opcional)"
                  className="bg-[#0b192c] border border-blue-800/80 rounded-xl px-3 py-2 text-white font-mono placeholder:text-slate-500"
                />
              </div>

              {relocFurCaps && !relocFurCaps.canMoveInternal && (
                <div className="bg-rose-950/70 border border-rose-700/70 rounded-xl px-3 py-2 text-[11px] text-rose-200 flex items-center gap-2">
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                  <span>{relocFurCaps.blockedActionReason}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="submit"
                  disabled={
                    busy ||
                    !relocSelectedItem ||
                    Boolean(relocFurCaps && !relocFurCaps.canMoveInternal) ||
                    (relocAllocType === 'PROVISORIA'
                      ? !relocPreview.valid
                      : (movInternaTipo !== 'ALTERACAO_REGIME' && !selectedCompatibleCell) ||
                        (movInternaTipo === 'AFETACAO_DEFINITIVA' &&
                          !triageEval?.canConcludeTriageToDefinitiveBlock) ||
                        (movInternaTipo === 'ALTERACAO_REGIME' &&
                          Boolean(regimeChangeEval && !regimeChangeEval.allowed)))
                  }
                  className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold px-4 py-2 rounded-xl cursor-pointer ml-auto disabled:opacity-50"
                >
                  Confirmar Movimentação Interna
                </button>
              </div>
            </form>
          )}

          {/* PAINEL TRANSVERSAL: GESTÃO DA SITUAÇÃO JURÍDICO-PENAL (SEM DESLOCAÇÃO FÍSICA) */}
          {focusPanel === 'juridico_penal' && (
            <div className="bg-[#10233f] border border-violet-700/60 rounded-2xl p-4 space-y-3">
              <div className="flex items-start justify-between gap-2 flex-wrap">
                <div className="min-w-0 flex-1">
                  <h3 className="text-xs font-bold text-white flex items-center gap-2">
                    <Scale className="w-4 h-4 text-violet-300" />
                    Gestão da Situação Jurídico-Penal (Sem Deslocação Física)
                  </h3>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Transição preventivo ➔ condenado, alteração processual, revogação de liberdade condicional, decisões judiciais e associação de novos processos à FUR.
                  </p>
                </div>
                <ModalBackButton
                  onClick={() => {
                    setFeedback(null);
                    setFocusPanel('ledger');
                  }}
                  label="Voltar aos Grupos"
                  title="Fechar painel jurídico-penal"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={onOpenTransicao}
                  className="p-3 rounded-xl bg-[#0b192c] hover:bg-violet-950/60 border border-violet-700/60 text-left transition-all cursor-pointer"
                >
                  <div className="text-xs font-bold text-violet-200">
                    Transição Preventivo ➔ Condenado
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">
                    Registar acórdão, trânsito em julgado e cálculo automático de pena e liberdade condicional.
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onOpenEntradaSaida('new_admission')}
                  className="p-3 rounded-xl bg-[#0b192c] hover:bg-blue-950/60 border border-blue-800/60 text-left transition-all cursor-pointer"
                >
                  <div className="text-xs font-bold text-blue-200">
                    Revogação de Liberdade Condicional / Reingresso
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">
                    Restaurar ciclo de pena sobre a FUR existente mantendo o vínculo à sentença anterior.
                  </div>
                </button>
              </div>

              <div className="bg-[#0b192c] p-3 rounded-xl border border-blue-900/60 space-y-2">
                <div className="text-[10px] font-bold uppercase tracking-wider text-violet-300">
                  Associar Novo Processo, Atualizar Decisões ou Extinguir Processo na FUR
                </div>
                <InmateSmartFinder
                  currentUser={currentUser}
                  provinceId={operationalProvinceId}
                  apiActive={apiActive}
                  custodyScope="ALL"
                  restrictToOperableJurisdiction={currentUser.assignments.role !== 'CENTRAL_ADMIN'}
                  selectedItem={legalLookupItem}
                  onSelect={(item) => setLegalLookupItem(item)}
                  onClear={() => setLegalLookupItem(null)}
                  placeholder="Procurar FUR para abrir diretamente na aba 2. Jurídico..."
                />
                {legalLookupItem && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => onOpenInmateDossierTab(legalLookupItem.inmateId, 'legal')}
                      className="flex items-center gap-1.5 bg-violet-600 hover:bg-violet-500 text-white font-bold px-3.5 py-2 rounded-xl cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Abrir Aba Jurídica da FUR ({legalLookupItem.matricula})</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* BASE ÚNICA DE MOVIMENTAÇÕES (TODA A CADEIA DE CUSTÓDIA CENTRALIZADA) */}
          <div className="bg-[#10233f] border border-blue-900/60 rounded-2xl p-3.5 sm:p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold text-white flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-emerald-400" />
                  Base Única de Movimentações ({filteredMovements.length})
                </h3>
                <p className="text-[10px] text-slate-400">
                  Cada deslocação, entrada, saída, transferência e alocação gera registo auditável vinculado à FUR.
                </p>
              </div>
              {apiActive && (
                <button
                  type="button"
                  onClick={() => void loadApiMovements()}
                  className="flex items-center gap-1 bg-[#0b192c] hover:bg-slate-800 border border-blue-800 text-blue-300 px-2.5 py-1.5 rounded-lg text-[10px] font-semibold cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Atualizar</span>
                </button>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={ledgerQuery}
                  onChange={(e) => setLedgerQuery(e.target.value)}
                  placeholder="Filtrar por nome, matrícula, guia/mandado, unidade ou autoridade..."
                  className="w-full bg-[#0b192c] border border-blue-900/70 rounded-xl pl-8 pr-3 py-1.5 text-white text-[11px] placeholder:text-slate-500"
                />
              </div>

              <select
                value={categoryFilter}
                onChange={(e) =>
                  setCategoryFilter(e.target.value as MovementOperationCategory | 'ALL')
                }
                aria-label="Filtrar por grupo funcional"
                className="bg-[#0b192c] border border-blue-900/70 rounded-xl px-2.5 py-1.5 text-white text-[11px] cursor-pointer"
              >
                <option value="ALL">Todos os Grupos (A–F)</option>
                {(Object.keys(MOVEMENT_CATEGORY_LABELS) as MovementOperationCategory[]).map(
                  (catKey) => (
                    <option key={catKey} value={catKey}>
                      {MOVEMENT_CATEGORY_LABELS[catKey]}
                    </option>
                  )
                )}
              </select>
            </div>

            <div className="space-y-2 max-h-64 overflow-y-auto pr-0.5">
              {filteredMovements.length === 0 ? (
                <div className="text-center py-6 text-slate-400 bg-[#0b192c] rounded-xl border border-blue-900/40">
                  Nenhuma movimentação encontrada para os filtros selecionados.
                </div>
              ) : (
                filteredMovements.slice(0, 60).map((mov) => {
                  const cat = mov.operationCategory || inferMovementCategory(mov.type);
                  const status = mov.operationStatus || 'CONCLUIDA';
                  const originStr = [
                    mov.originProvinceId?.toUpperCase(),
                    mov.originEstablishmentId,
                    mov.originCellId
                  ]
                    .filter(Boolean)
                    .join(' / ');
                  const targetStr =
                    mov.destinationLabel ||
                    [
                      mov.targetProvinceId?.toUpperCase(),
                      mov.targetEstablishmentId,
                      mov.targetCellId
                    ]
                      .filter(Boolean)
                      .join(' / ');

                  return (
                    <div
                      key={mov.movementId}
                      className="bg-[#0b192c] border border-blue-900/50 rounded-xl p-2.5 space-y-1 text-[11px]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                          <span className="font-bold text-white truncate">
                            {mov.inmateName || mov.inmateId}
                          </span>
                          {mov.matricula && (
                            <button
                              type="button"
                              onClick={() => onOpenInmateDossierTab(mov.inmateId, 'rehabilitation')}
                              className="text-[10px] bg-blue-950 hover:bg-blue-900 text-blue-300 border border-blue-800 px-1.5 py-0.5 rounded font-mono cursor-pointer"
                            >
                              {mov.matricula}
                            </button>
                          )}
                          <span className="text-[10px] bg-slate-800 text-slate-200 px-1.5 py-0.5 rounded font-semibold">
                            {MOVEMENT_TYPE_LABELS[mov.type] || mov.type}
                          </span>
                          {mov.transferModality && (
                            <span className="text-[10px] bg-purple-950 text-purple-200 border border-purple-700/60 px-1.5 py-0.5 rounded">
                              {TRANSFER_MODALITY_LABELS[mov.transferModality]}
                            </span>
                          )}
                        </div>

                        <span
                          className={`text-[9px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${
                            status === 'EM_TRANSITO'
                              ? 'bg-purple-950 text-purple-200 border-purple-600'
                              : status === 'EM_CURSO'
                              ? 'bg-amber-950 text-amber-200 border-amber-600'
                              : 'bg-emerald-950 text-emerald-300 border-emerald-700'
                          }`}
                        >
                          {status}
                        </span>
                      </div>

                      {(originStr || targetStr) && (
                        <div className="flex items-center gap-1.5 text-[10px] text-slate-300 font-mono flex-wrap">
                          <span>{originStr || mov.establishmentId}</span>
                          {targetStr && (
                            <>
                              <ArrowRight className="w-3 h-3 text-emerald-400 shrink-0" />
                              <strong className="text-emerald-300">{targetStr}</strong>
                            </>
                          )}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-400">
                        <span className="truncate">
                          {MOVEMENT_CATEGORY_LABELS[cat]} · Doc:{' '}
                          <span className="font-mono text-slate-300">{mov.documentNumber}</span> ·{' '}
                          {mov.authorityOrEscort}
                          {mov.receptionConfirmedByName
                            ? ` · Receção: ${mov.receptionConfirmedByName}`
                            : ''}
                        </span>
                        <span className="font-mono shrink-0">
                          {(mov.startedAt || mov.timestamp).replace('T', ' ').slice(0, 16)} ·{' '}
                          {mov.registeredByName}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
