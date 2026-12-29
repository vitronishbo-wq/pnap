import React, { useEffect, useMemo, useState } from 'react';
import {
  Inmate,
  NationalInmateIndexItem,
  PnapUser,
  ProvinceId,
  TransferDeterminingAuthority,
  TransferEscortPlan,
  TransferLegalReason,
  TransferModality,
  TransferOriginCheckoutData,
  TransferRecord,
  TransferRouteIncident
} from '../../types/pnap';
import { PROVINCES_DATA } from '../../data/mockPnapData';
import { pnapStore } from '../../services/pnapStore';
import {
  approveTransferViaApi,
  fetchInmateByIdViaApi,
  fetchTransfersViaApi,
  issueMarchingOrderViaApi,
  physicalExitTransferViaApi,
  receiveTransferViaApi,
  registerTransferIncidentViaApi,
  requestTransferViaApi
} from '../../services/apiClient';
import { InmateSmartFinder } from '../shared/InmateSmartFinder';
import { getCellFreeSpots } from '../../utils/cellAllocation';
import {
  TRANSFER_AUTHORITY_LABELS,
  TRANSFER_LEGAL_REASON_LABELS,
  canApproveTransfer,
  canConfirmTransferReception,
  canInitiateTransferRequest,
  canIssueMarchingOrder,
  canRegisterPhysicalTransferExit,
  canRegisterTransferIncident,
  evaluateEscortAdvanceNoticeHours,
  formatTransferStatusLabel,
  getTransferStepIndex,
  isTransferOpenStatus
} from '../../utils/transferWorkflow';
import { getAllowedFurCapabilities } from '../../utils/furStateMachine';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Eye,
  FileCheck2,
  FileText,
  Lock,
  Plus,
  Printer,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Truck,
  Upload,
  Wallet,
  X
} from 'lucide-react';

interface TransferWorkflowPanelProps {
  currentUser: PnapUser;
  operationalProvinceId: ProvinceId;
  apiActive: boolean;
  transfers: TransferRecord[];
  allInmates: Inmate[];
  presetInmate?: NationalInmateIndexItem | null;
  busy: boolean;
  setBusy: (b: boolean) => void;
  setFeedback: (fb: { type: 'ok' | 'err'; text: string } | null) => void;
}

type TransferFilter = 'OPEN' | 'PENDENTE' | 'AUTORIZADA' | 'EM_TRANSITO' | 'CONCLUIDO' | 'ALL';

type ActiveCardAction = {
  transferId: string;
  mode: 'APPROVE' | 'REJECT' | 'MARCHING_ORDER' | 'PHYSICAL_EXIT' | 'CHECKIN' | 'INCIDENT' | 'PRINT_GUIA';
} | null;

function default26HoursAheadLocal(): string {
  const d = new Date(Date.now() + 26 * 3600 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const TransferWorkflowPanel: React.FC<TransferWorkflowPanelProps> = ({
  currentUser,
  operationalProvinceId,
  apiActive,
  transfers,
  allInmates,
  presetInmate,
  busy,
  setBusy,
  setFeedback
}) => {
  const [filter, setFilter] = useState<TransferFilter>('OPEN');
  const [showNewForm, setShowNewForm] = useState<boolean>(Boolean(presetInmate));
  const [expandedCardIds, setExpandedCardIds] = useState<Record<string, boolean>>({});
  const [activeAction, setActiveAction] = useState<ActiveCardAction>(null);

  // Ação 1: Seleção da FUR + Grupo A (Admin/Legal) + Grupo B (Escolta NEP)
  const [trfInmateItem, setTrfInmateItem] = useState<NationalInmateIndexItem | null>(
    presetInmate || null
  );
  const [trfHydratedInmate, setTrfHydratedInmate] = useState<Inmate | null>(null);
  const [trfModality, setTrfModality] = useState<TransferModality>('DEFINITIVA');
  const [trfLegalReason, setTrfLegalReason] = useState<TransferLegalReason>('ORDEM_SEGURANCA');
  const [trfAuthority, setTrfAuthority] =
    useState<TransferDeterminingAuthority>('DIRETOR_PROVINCIAL');
  const [trfDispatchRef, setTrfDispatchRef] = useState('');
  const [trfDispatchDocName, setTrfDispatchDocName] = useState('');
  const [trfDispatchDocUrl, setTrfDispatchDocUrl] = useState('');
  const [trfDestProvince, setTrfDestProvince] = useState<ProvinceId | ''>('');
  const [trfDestEstablishment, setTrfDestEstablishment] = useState('');
  const [trfJustification, setTrfJustification] = useState('');
  const [trfBulletinAttached, setTrfBulletinAttached] = useState(true);

  const [trfLeaderRank, setTrfLeaderRank] = useState('Subinspetor Prisional');
  const [trfLeaderName, setTrfLeaderName] = useState(currentUser.profile.fullName);
  const [trfLeaderBadge, setTrfLeaderBadge] = useState(currentUser.profile.badgeNumber || '');
  const [trfEscortTeam, setTrfEscortTeam] = useState('Equipa de Escolta Prisional PNAP');
  const [trfDespActivated, setTrfDespActivated] = useState(false);
  const [trfVehicleCount, setTrfVehicleCount] = useState(1);
  const [trfVehicleType, setTrfVehicleType] = useState('Viatura Celular Blindada');
  const [trfVehiclePlate, setTrfVehiclePlate] = useState('');
  const [trfVehicleCapacity, setTrfVehicleCapacity] = useState(6);
  const [trfArmaments, setTrfArmaments] = useState('');
  const [trfHandcuffs, setTrfHandcuffs] = useState(2);
  const [trfBatons, setTrfBatons] = useState(2);
  const [trfComms, setTrfComms] = useState('Rádio TETRA PNAP');
  const [trfK9Used, setTrfK9Used] = useState(false);
  const [trfPlannedDeparture, setTrfPlannedDeparture] = useState(default26HoursAheadLocal);
  const [trfPlannedArrival, setTrfPlannedArrival] = useState('');
  const [trfIsUrgent, setTrfIsUrgent] = useState(false);
  const [trfUrgencyJustification, setTrfUrgencyJustification] = useState('');
  const [trfRouteNotes, setTrfRouteNotes] = useState('');

  // Ação 2: Homologação
  const [approveDispatchRef, setApproveDispatchRef] = useState('');
  const [rejectReason, setRejectReason] = useState('');

  // Ação 3 + Grupo C: Guia de Marcha + Espólio & Controlo Penal
  const [guiaNumberInput, setGuiaNumberInput] = useState('');
  const [guiaRouteNotes, setGuiaRouteNotes] = useState('');
  const [chkProcess, setChkProcess] = useState(true);
  const [chkDisciplinary, setChkDisciplinary] = useState(true);
  const [chkMedical, setChkMedical] = useState(true);
  const [belongingsText, setBelongingsText] = useState('');
  const [balanceAoa, setBalanceAoa] = useState('0');
  const [financialConfirmed, setFinancialConfirmed] = useState(true);

  // Ação 4: Saída Física Portaria
  const [gateExitDate, setGateExitDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [gateLeaderOverride, setGateLeaderOverride] = useState('');
  const [gateNotes, setGateNotes] = useState('');

  // Ação 5: Confirmar Receção Check-in no Destino
  const [chkInIdentity, setChkInIdentity] = useState(true);
  const [chkInGuia, setChkInGuia] = useState(true);
  const [chkInProcess, setChkInProcess] = useState(true);
  const [chkInBelongings, setChkInBelongings] = useState(true);
  const [chkInBalance, setChkInBalance] = useState(true);
  const [chkInNotes, setChkInNotes] = useState('');
  const [chkInPavilionId, setChkInPavilionId] = useState('');
  const [chkInBlockId, setChkInBlockId] = useState('');
  const [chkInCellId, setChkInCellId] = useState('');

  // Ação 6: Auto de Notícia / Ocorrência de Percurso
  const [incType, setIncType] = useState<TransferRouteIncident['type']>('ATRASO_ESCOLTA');
  const [incSeverity, setIncSeverity] = useState<TransferRouteIncident['severity']>('MEDIA');
  const [incLocation, setIncLocation] = useState('');
  const [incDesc, setIncDesc] = useState('');
  const [incActions, setIncActions] = useState('');

  useEffect(() => {
    if (!presetInmate) return;
    setTrfInmateItem(presetInmate);
    setShowNewForm(true);
    if (!apiActive) return;
    let cancelled = false;
    fetchInmateByIdViaApi(presetInmate.inmateId)
      .then((res) => {
        if (!cancelled) setTrfHydratedInmate(res.inmate);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [presetInmate, apiActive]);

  const resolvedInmate: Inmate | undefined = useMemo(() => {
    if (!trfInmateItem) return undefined;
    if (trfHydratedInmate && trfHydratedInmate.inmateId === trfInmateItem.inmateId) {
      return trfHydratedInmate;
    }
    return allInmates.find((i) => i.inmateId === trfInmateItem.inmateId);
  }, [trfInmateItem, trfHydratedInmate, allInmates]);

  const inmateTransferCaps = useMemo(
    () => (resolvedInmate ? getAllowedFurCapabilities(resolvedInmate) : null),
    [resolvedInmate]
  );

  const originEstForUser =
    currentUser.assignments.assignedEstablishmentId ||
    pnapStore.getEstablishments(operationalProvinceId)[0]?.establishmentId ||
    '';

  const userCanStartAnyHere = useMemo(
    () =>
      canInitiateTransferRequest(
        currentUser,
        trfInmateItem?.provinceId || operationalProvinceId,
        trfInmateItem?.establishmentId || originEstForUser
      ),
    [currentUser, trfInmateItem, operationalProvinceId, originEstForUser]
  );

  const destEstOptions = useMemo(() => {
    if (!trfDestProvince) return [];
    return pnapStore
      .getEstablishments(trfDestProvince)
      .filter((e) => e.establishmentId !== (trfInmateItem?.establishmentId || ''));
  }, [trfDestProvince, trfInmateItem]);

  const noticeEval = useMemo(
    () => evaluateEscortAdvanceNoticeHours(trfPlannedDeparture),
    [trfPlannedDeparture]
  );

  const counts = useMemo(() => {
    return {
      OPEN: transfers.filter((t) => isTransferOpenStatus(t.status)).length,
      PENDENTE: transfers.filter((t) => t.status === 'PENDENTE').length,
      AUTORIZADA: transfers.filter(
        (t) => t.status === 'AUTORIZADA' || t.status === 'AUTORIZADO_CENTRAL' || t.status === 'GUIA_EMITIDA'
      ).length,
      EM_TRANSITO: transfers.filter((t) => t.status === 'EM_TRANSITO').length,
      CONCLUIDO: transfers.filter((t) => t.status === 'CONCLUIDO' || t.status === 'REJEITADO').length,
      ALL: transfers.length
    };
  }, [transfers]);

  const filteredTransfers = useMemo(() => {
    switch (filter) {
      case 'OPEN':
        return transfers.filter((t) => isTransferOpenStatus(t.status));
      case 'PENDENTE':
        return transfers.filter((t) => t.status === 'PENDENTE');
      case 'AUTORIZADA':
        return transfers.filter(
          (t) => t.status === 'AUTORIZADA' || t.status === 'AUTORIZADO_CENTRAL' || t.status === 'GUIA_EMITIDA'
        );
      case 'EM_TRANSITO':
        return transfers.filter((t) => t.status === 'EM_TRANSITO');
      case 'CONCLUIDO':
        return transfers.filter((t) => t.status === 'CONCLUIDO' || t.status === 'REJEITADO');
      default:
        return transfers;
    }
  }, [transfers, filter]);

  const syncAfterAction = async (updated?: TransferRecord, updatedInmate?: Inmate) => {
    if (updatedInmate) {
      pnapStore.upsertLiveInmate(updatedInmate);
    }
    if (apiActive) {
      try {
        const list = await fetchTransfersViaApi();
        pnapStore.syncLiveTransfers(list.transfers);
      } catch {
        if (updated) {
          pnapStore.syncLiveTransfers([
            updated,
            ...transfers.filter((t) => t.transferId !== updated.transferId)
          ]);
        }
      }
    }
  };

  const handleDispatchFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setTrfDispatchDocName(file.name);
    if (file.size <= 300 * 1024) {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setTrfDispatchDocUrl(reader.result);
        }
      };
      reader.readAsDataURL(file);
    } else {
      setTrfDispatchDocUrl('');
    }
  };

  const handleSelectTrfInmate = async (item: NationalInmateIndexItem) => {
    setTrfInmateItem(item);
    setFeedback(null);
    if (apiActive) {
      try {
        const res = await fetchInmateByIdViaApi(item.inmateId);
        setTrfHydratedInmate(res.inmate);
      } catch {
        setTrfHydratedInmate(null);
      }
    }
  };

  const resetNewForm = () => {
    setTrfInmateItem(null);
    setTrfHydratedInmate(null);
    setTrfDispatchRef('');
    setTrfDispatchDocName('');
    setTrfDispatchDocUrl('');
    setTrfDestProvince('');
    setTrfDestEstablishment('');
    setTrfJustification('');
    setTrfVehiclePlate('');
    setTrfArmaments('');
    setTrfIsUrgent(false);
    setTrfUrgencyJustification('');
    setTrfRouteNotes('');
    setTrfPlannedDeparture(default26HoursAheadLocal());
    setTrfPlannedArrival('');
    setShowNewForm(false);
  };

  // AÇÃO 1: Submeter Pedido + Plano de Escolta
  const handleCreateTransferRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trfInmateItem) {
      setFeedback({ type: 'err', text: 'Localize e selecione o recluso ativo na unidade.' });
      return;
    }
    if (inmateTransferCaps && !inmateTransferCaps.canStartTransfer) {
      setFeedback({
        type: 'err',
        text:
          inmateTransferCaps.blockedActionReason ||
          'Transferência bloqueada pelo estado atual na State Machine da FUR.'
      });
      return;
    }
    if (!userCanStartAnyHere.allowed) {
      setFeedback({ type: 'err', text: `Acesso Negado: ${userCanStartAnyHere.reason}` });
      return;
    }
    if (!trfDestProvince || !trfDestEstablishment || !trfJustification.trim()) {
      setFeedback({
        type: 'err',
        text: 'Província/Estabelecimento de destino e justificação legal são obrigatórios.'
      });
      return;
    }
    if (!noticeEval.meets24hRule && (!trfIsUrgent || !trfUrgencyJustification.trim())) {
      setFeedback({
        type: 'err',
        text: 'NEP Art. 47.º/50.º: Saída com menos de 24h exige marcação de Urgência Fundamentada e respetiva justificação.'
      });
      return;
    }

    const escortPlan: TransferEscortPlan = {
      escortLeaderRank: trfLeaderRank.trim() || undefined,
      escortLeaderName: trfLeaderName.trim() || currentUser.profile.fullName,
      escortLeaderBadge: trfLeaderBadge.trim() || undefined,
      escortTeam: trfEscortTeam.trim() || 'Escolta Prisional PNAP',
      despActivated: trfDespActivated,
      vehicleCount: trfVehicleCount,
      vehicleType: trfVehicleType.trim() || 'Viatura Celular',
      vehiclePlate: trfVehiclePlate.trim() || undefined,
      vehicleCapacity: trfVehicleCapacity,
      vehicleOrMode:
        [trfVehicleType.trim(), trfVehiclePlate.trim()].filter(Boolean).join(' · ') ||
        'Viatura Celular PNAP',
      armamentsAndSecurity: trfArmaments.trim() || undefined,
      handcuffsCount: trfHandcuffs,
      batonsCount: trfBatons,
      commsEquipment: trfComms.trim() || undefined,
      k9UnitUsed: trfK9Used,
      plannedDepartureDate: trfPlannedDeparture,
      plannedArrivalDate: trfPlannedArrival.trim() || undefined,
      isUrgentTransfer: trfIsUrgent,
      urgencyJustification: trfIsUrgent ? trfUrgencyJustification.trim() : undefined,
      routeNotes: trfRouteNotes.trim() || undefined
    };

    const payload = {
      inmateId: trfInmateItem.inmateId,
      destinationProvinceId: trfDestProvince,
      destinationEstablishmentId: trfDestEstablishment,
      transferModality: trfModality,
      legalReason: trfLegalReason,
      determiningAuthority: trfAuthority,
      dispatchReferenceNumber: trfDispatchRef.trim() || undefined,
      dispatchDocumentName: trfDispatchDocName.trim() || undefined,
      dispatchDocumentUrl: trfDispatchDocUrl || undefined,
      justification: trfJustification.trim(),
      bulletinAttached: trfBulletinAttached,
      bulletinSummary: `FUR ${trfInmateItem.matricula} · Proc. ${trfInmateItem.processNumber || 'N/D'} · ${trfInmateItem.crimeCategory}`,
      escortPlan
    };

    if (!apiActive) {
      const res = pnapStore.createTransferRequestOffline(currentUser, payload);
      setFeedback({ type: res.success ? 'ok' : 'err', text: res.message });
      if (res.success) resetNewForm();
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      const res = await requestTransferViaApi(payload);
      await syncAfterAction(res.transfer, res.inmate);
      setFeedback({
        type: 'ok',
        text: `Pedido ${res.transfer.transferId} submetido para homologação da Direção. Efetivo de origem mantido.`
      });
      resetNewForm();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao submeter pedido de transferência.'
      });
    } finally {
      setBusy(false);
    }
  };

  // AÇÃO 2: Homologar ou Rejeitar (Exclusivo Diretor)
  const handleApproveOrReject = async (transferId: string, decision: 'APPROVE' | 'REJECT') => {
    const payload = {
      decision,
      dispatchOrderNumber: decision === 'APPROVE' ? approveDispatchRef.trim() || undefined : undefined,
      rejectedReason: decision === 'REJECT' ? rejectReason.trim() || 'Indeferido pela Direção.' : undefined
    };

    if (!apiActive) {
      const res = pnapStore.approveTransferOffline(currentUser, transferId, payload);
      setFeedback({ type: res.success ? 'ok' : 'err', text: res.message });
      if (res.success) {
        setActiveAction(null);
        setApproveDispatchRef('');
        setRejectReason('');
      }
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      const res = await approveTransferViaApi(transferId, payload);
      await syncAfterAction(res.transfer, res.inmate);
      setFeedback({
        type: 'ok',
        text:
          decision === 'APPROVE'
            ? `Transferência homologada (${res.transfer.dispatchOrderNumber}) · Assinatura ${res.transfer.digitalSignatureHash}.`
            : `Transferência ${transferId} indeferida pela Direção.`
      });
      setActiveAction(null);
      setApproveDispatchRef('');
      setRejectReason('');
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro na homologação da transferência.'
      });
    } finally {
      setBusy(false);
    }
  };

  // AÇÃO 3: Emitir Guia de Marcha + Grupo C (Controlo Penal e Espólio)
  const handleIssueMarchingOrder = async (transferId: string) => {
    if (!chkProcess || !chkDisciplinary || !chkMedical) {
      setFeedback({
        type: 'err',
        text: 'Conferência obrigatória do Processo Individual: confirme processo, registo disciplinar e prontuário médico.'
      });
      return;
    }

    const originCheckout: TransferOriginCheckoutData = {
      physicalDigitalProcessChecked: chkProcess,
      disciplinaryRecordChecked: chkDisciplinary,
      medicalChartChecked: chkMedical,
      personalBelongings: belongingsText.trim() || 'Sem bens pessoais declarados',
      inmateAccountBalanceAoa: Number(balanceAoa) || 0,
      financialTransferConfirmed: financialConfirmed
    };

    const payload = {
      guiaMarchaNumber: guiaNumberInput.trim() || undefined,
      routeNotes: guiaRouteNotes.trim() || undefined,
      originCheckout
    };

    if (!apiActive) {
      const res = pnapStore.issueMarchingOrderOffline(currentUser, transferId, payload);
      setFeedback({ type: res.success ? 'ok' : 'err', text: res.message });
      if (res.success) {
        setActiveAction(null);
        setGuiaNumberInput('');
        setGuiaRouteNotes('');
      }
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      const res = await issueMarchingOrderViaApi(transferId, payload);
      await syncAfterAction(res.transfer, res.inmate);
      setFeedback({
        type: 'ok',
        text: `Guia de Marcha ${res.transfer.guiaMarchaNumber} emitida com conferência de processo e espólio.`
      });
      setActiveAction(null);
      setGuiaNumberInput('');
      setGuiaRouteNotes('');
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao emitir Guia de Marcha.'
      });
    } finally {
      setBusy(false);
    }
  };

  // AÇÃO 4: Registar Saída Física Portaria -> Em Trânsito (preserva efetivo origem!)
  const handlePhysicalExit = async (transferId: string) => {
    const trf = transfers.find((t) => t.transferId === transferId);
    const inmate = trf ? allInmates.find((i) => i.inmateId === trf.inmateId) : undefined;
    const payload = {
      exitDate: gateExitDate,
      escortLeaderName: gateLeaderOverride.trim() || undefined,
      gateNotes: gateNotes.trim() || undefined,
      expectedVersion: inmate?.version
    };

    if (!apiActive) {
      const res = pnapStore.physicalExitTransferOffline(currentUser, transferId, payload);
      setFeedback({ type: res.success ? 'ok' : 'err', text: res.message });
      if (res.success) {
        setActiveAction(null);
        setGateNotes('');
      }
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      const res = await physicalExitTransferViaApi(transferId, payload);
      await syncAfterAction(res.transfer, res.inmate);
      setFeedback({
        type: 'ok',
        text: `Saída física registada na Portaria: ${res.inmate.profile.fullName} está EM TRÂNSITO (efetivo de origem mantido até Check-in).`
      });
      setActiveAction(null);
      setGateNotes('');
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao registar saída física na Portaria.'
      });
    } finally {
      setBusy(false);
    }
  };

  // AÇÃO 5: Confirmar Receção Check-in no Estabelecimento de Destino
  const handleConfirmReception = async (transferId: string) => {
    if (!chkInIdentity || !chkInGuia || !chkInBelongings || !chkInProcess || !chkInBalance) {
      setFeedback({
        type: 'err',
        text: 'Check-in exige conferência completa: Identidade, Guia de Marcha, Processo Individual, Espólio e Saldo.'
      });
      return;
    }

    const trf = transfers.find((t) => t.transferId === transferId);
    const inmate = trf ? allInmates.find((i) => i.inmateId === trf.inmateId) : undefined;
    const payload = {
      ...(chkInPavilionId ? { targetPavilionId: chkInPavilionId } : {}),
      ...(chkInBlockId ? { targetBlockId: chkInBlockId } : {}),
      ...(chkInCellId ? { targetCellId: chkInCellId } : {}),
      checkInVerification: {
        identityVerified: chkInIdentity,
        guiaMarchaChecked: chkInGuia,
        belongingsChecked: chkInBelongings,
        individualProcessChecked: chkInProcess,
        accountBalanceVerified: chkInBalance,
        belongingsNotes: chkInNotes.trim() || undefined
      },
      notes: chkInNotes.trim() || undefined,
      expectedVersion: inmate?.version
    };

    if (!apiActive) {
      const res = pnapStore.receiveTransferOffline(currentUser, transferId, payload);
      setFeedback({ type: res.success ? 'ok' : 'err', text: res.message });
      if (res.success) {
        setActiveAction(null);
        setChkInNotes('');
      }
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      const res = await receiveTransferViaApi(transferId, payload);
      await syncAfterAction(res.transfer, res.inmate);
      setFeedback({
        type: 'ok',
        text: `Check-in confirmado no destino: ${res.inmate.profile.fullName} baixado da origem e ativo em ${res.inmate.establishmentId}.`
      });
      setActiveAction(null);
      setChkInNotes('');
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao confirmar receção no destino.'
      });
    } finally {
      setBusy(false);
    }
  };

  // AÇÃO 6: Registar Ocorrência / Auto de Notícia de Percurso
  const handleRegisterIncident = async (transferId: string) => {
    if (!incDesc.trim() || !incActions.trim()) {
      setFeedback({
        type: 'err',
        text: 'Preencha a descrição da ocorrência e as medidas tomadas para lavrar o Auto de Notícia.'
      });
      return;
    }

    const payload = {
      type: incType,
      severity: incSeverity,
      location: incLocation.trim() || undefined,
      description: incDesc.trim(),
      actionsTaken: incActions.trim()
    };

    if (!apiActive) {
      const res = pnapStore.registerTransferIncidentOffline(currentUser, transferId, payload);
      setFeedback({ type: res.success ? 'ok' : 'err', text: res.message });
      if (res.success) {
        setActiveAction(null);
        setIncLocation('');
        setIncDesc('');
        setIncActions('');
      }
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      const res = await registerTransferIncidentViaApi(transferId, payload);
      await syncAfterAction(res.transfer, res.inmate);
      setFeedback({
        type: 'ok',
        text: `Auto de Notícia ${res.incident.incidentId} averbado na transferência e na FUR.`
      });
      setActiveAction(null);
      setIncLocation('');
      setIncDesc('');
      setIncActions('');
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao registar ocorrência de percurso.'
      });
    } finally {
      setBusy(false);
    }
  };

  const printGuiaTransfer = useMemo(
    () =>
      activeAction?.mode === 'PRINT_GUIA'
        ? transfers.find((t) => t.transferId === activeAction.transferId) || null
        : null,
    [activeAction, transfers]
  );

  return (
    <div className="space-y-3">
      {/* Regra Crítica & Enquadramento Legal */}
      <div className="bg-purple-950/35 border border-purple-700/50 rounded-2xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-start gap-2 text-[11px] text-purple-100 leading-relaxed">
          <Scale className="w-4 h-4 text-purple-300 shrink-0 mt-0.5" />
          <div>
            <strong className="text-purple-200">
              Regra Crítica PNAP (Dec. Exec. 272/16 &amp; NEP Art. 47.º/50.º):
            </strong>{' '}
            Em <span className="font-mono text-amber-300">EM_TRANSITO</span>, o recluso mantém-se no
            efetivo da unidade de origem. A baixa na origem e alocação no destino ocorrem apenas
            quando o <strong>Estabelecimento de Destino</strong> confirmar a{' '}
            <strong>Receção (Check-in)</strong>.
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            if (!showNewForm && !userCanStartAnyHere.allowed && !trfInmateItem) {
              setFeedback({ type: 'err', text: userCanStartAnyHere.reason });
              return;
            }
            setShowNewForm((v) => !v);
          }}
          className={`px-3 py-2 rounded-xl font-bold text-xs flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors ${
            showNewForm
              ? 'bg-slate-800 text-slate-200 border border-slate-600'
              : userCanStartAnyHere.allowed
              ? 'bg-purple-600 hover:bg-purple-500 text-white'
              : 'bg-slate-800/70 text-slate-400 border border-slate-700'
          }`}
        >
          {showNewForm ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
          <span>{showNewForm ? 'Fechar Formulário' : 'Iniciar Pedido / Preencher Plano'}</span>
        </button>
      </div>

      {/* Filtros do Pipeline */}
      <div className="flex gap-1.5 overflow-x-auto pb-0.5 text-[11px]">
        {(
          [
            { id: 'OPEN', label: `Em Curso (${counts.OPEN})` },
            { id: 'PENDENTE', label: `Pendentes (${counts.PENDENTE})` },
            { id: 'AUTORIZADA', label: `Autorizadas / Guia (${counts.AUTORIZADA})` },
            { id: 'EM_TRANSITO', label: `Em Trânsito (${counts.EM_TRANSITO})` },
            { id: 'CONCLUIDO', label: `Concluídas (${counts.CONCLUIDO})` },
            { id: 'ALL', label: `Todas (${counts.ALL})` }
          ] as Array<{ id: TransferFilter; label: string }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`px-2.5 py-1 rounded-xl font-semibold whitespace-nowrap cursor-pointer border transition-colors ${
              filter === tab.id
                ? 'bg-purple-600 text-white border-purple-400'
                : 'bg-[#10233f] text-slate-300 border-blue-900/50 hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* AÇÃO 1: FORMULÁRIO COMPLETO (GRUPO A + GRUPO B) */}
      {showNewForm && (
        <form
          onSubmit={handleCreateTransferRequest}
          className="bg-[#10233f] p-4 rounded-2xl border border-purple-700/60 space-y-4"
        >
          <div className="flex items-center justify-between gap-2 border-b border-purple-900/50 pb-2">
            <div>
              <h3 className="text-xs sm:text-sm font-bold text-white flex items-center gap-1.5">
                <Truck className="w-4 h-4 text-purple-400" />
                Ação 1 — Iniciar Pedido de Transferência e Plano de Escolta
              </h3>
              <p className="text-[10px] text-slate-400">
                Competência: Operador (Controlo Penal/Secretaria) ou Diretor na unidade de origem.
              </p>
            </div>
          </div>

          {/* Seleção da FUR */}
          <InmateSmartFinder
            currentUser={currentUser}
            provinceId={operationalProvinceId}
            apiActive={apiActive}
            custodyScope="ACTIVE_IN_UNIT"
            restrictToOperableJurisdiction={currentUser.assignments.role !== 'CENTRAL_ADMIN'}
            selectedItem={trfInmateItem}
            onSelect={handleSelectTrfInmate}
            onClear={() => {
              setTrfInmateItem(null);
              setTrfHydratedInmate(null);
            }}
            placeholder="Localizar recluso ATIVO_NA_UNIDADE (nome, matrícula, BI, processo)..."
            emptyHint="Nenhum recluso ativo encontrado nesta jurisdição."
          />

          {trfInmateItem && !userCanStartAnyHere.allowed && (
            <div className="bg-rose-950/60 border border-rose-700/70 rounded-xl p-2.5 text-[11px] text-rose-200 flex items-center gap-2">
              <Lock className="w-4 h-4 shrink-0 text-rose-400" />
              <span>{userCanStartAnyHere.reason}</span>
            </div>
          )}

          {/* Boletim Biográfico Anexado Automaticamente */}
          {trfInmateItem && (
            <div className="bg-[#0b192c] border border-blue-800/60 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src={resolvedInmate?.profile.photoUrl || trfInmateItem.photoUrl}
                  alt={trfInmateItem.fullName}
                  className="w-11 h-11 rounded-xl object-cover border border-blue-700/70 shrink-0 bg-slate-900"
                />
                <div className="min-w-0 text-[11px]">
                  <div className="font-bold text-white truncate">
                    Boletim Biográfico: {trfInmateItem.fullName}
                  </div>
                  <div className="text-slate-300 font-mono text-[10px]">
                    Matrícula: {trfInmateItem.matricula} · BI: {trfInmateItem.biNumber} · Proc.:{' '}
                    {trfInmateItem.processNumber || resolvedInmate?.admission.processNumber || 'N/D'}
                  </div>
                  <div className="text-slate-400 text-[10px] truncate">
                    Unidade Origem: {trfInmateItem.establishmentName} ({trfInmateItem.provinceName}) ·
                    Situação: {trfInmateItem.legalStatus}
                  </div>
                </div>
              </div>
              <label className="flex items-center gap-1.5 text-[11px] text-emerald-300 font-semibold shrink-0 cursor-pointer">
                <input
                  type="checkbox"
                  checked={trfBulletinAttached}
                  onChange={(e) => setTrfBulletinAttached(e.target.checked)}
                  className="rounded accent-emerald-500"
                />
                <span>Boletim FUR anexado</span>
              </label>
            </div>
          )}

          {/* GRUPO A — Dados Administrativos e Fundamento Legal */}
          <div className="bg-[#0b192c] border border-blue-900/60 rounded-xl p-3 space-y-2.5">
            <div className="text-[11px] font-bold text-blue-300 uppercase tracking-wide flex items-center gap-1.5">
              <Scale className="w-3.5 h-3.5" />
              Grupo A — Dados Administrativos e Fundamento Legal (Dec. Exec. 272/16)
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">
                  Tipo de Movimentação *
                </label>
                <select
                  value={trfModality}
                  onChange={(e) => setTrfModality(e.target.value as TransferModality)}
                  className="w-full bg-[#10233f] border border-blue-800/80 rounded-xl px-2.5 py-2 text-xs text-white cursor-pointer"
                >
                  <option value="DEFINITIVA">Transferência Definitiva</option>
                  <option value="TEMPORARIA">Transferência Temporária (Diligência / Tratamento)</option>
                  <option value="PRECARIA">Transferência Precária</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] text-slate-400 mb-1">
                  Fundamento Legal (Motivo) *
                </label>
                <select
                  value={trfLegalReason}
                  onChange={(e) => setTrfLegalReason(e.target.value as TransferLegalReason)}
                  className="w-full bg-[#10233f] border border-blue-800/80 rounded-xl px-2.5 py-2 text-xs text-white cursor-pointer"
                >
                  {(Object.keys(TRANSFER_LEGAL_REASON_LABELS) as TransferLegalReason[]).map((k) => (
                    <option key={k} value={k}>
                      {TRANSFER_LEGAL_REASON_LABELS[k]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] text-slate-400 mb-1">
                  Entidade Determinante / Autorizadora *
                </label>
                <select
                  value={trfAuthority}
                  onChange={(e) => setTrfAuthority(e.target.value as TransferDeterminingAuthority)}
                  className="w-full bg-[#10233f] border border-blue-800/80 rounded-xl px-2.5 py-2 text-xs text-white cursor-pointer"
                >
                  {(Object.keys(TRANSFER_AUTHORITY_LABELS) as TransferDeterminingAuthority[]).map(
                    (k) => (
                      <option key={k} value={k}>
                        {TRANSFER_AUTHORITY_LABELS[k]}
                      </option>
                    )
                  )}
                </select>
              </div>

              <div>
                <label className="block text-[10px] text-slate-400 mb-1">
                  Referência do Despacho / Mandado
                </label>
                <input
                  type="text"
                  value={trfDispatchRef}
                  onChange={(e) => setTrfDispatchRef(e.target.value)}
                  placeholder="Ex: OF-DGSP-1402/2026 ou Mandado n.º ..."
                  className="w-full bg-[#10233f] border border-blue-800/80 rounded-xl px-2.5 py-2 text-xs text-white font-mono placeholder:text-slate-500"
                />
              </div>

              <div>
                <label className="block text-[10px] text-slate-400 mb-1">
                  Província de Destino *
                </label>
                <select
                  value={trfDestProvince}
                  onChange={(e) => {
                    const nextProv = e.target.value as ProvinceId | '';
                    setTrfDestProvince(nextProv);
                    const ests = nextProv
                      ? pnapStore
                          .getEstablishments(nextProv)
                          .filter((est) => est.establishmentId !== (trfInmateItem?.establishmentId || ''))
                      : [];
                    setTrfDestEstablishment(ests[0]?.establishmentId || '');
                  }}
                  required
                  className="w-full bg-[#10233f] border border-blue-800/80 rounded-xl px-2.5 py-2 text-xs text-white cursor-pointer"
                >
                  <option value="">Selecionar Província...</option>
                  {Object.values(PROVINCES_DATA).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] text-slate-400 mb-1">
                  Estabelecimento de Destino *
                </label>
                <select
                  value={trfDestEstablishment}
                  onChange={(e) => setTrfDestEstablishment(e.target.value)}
                  required
                  className="w-full bg-[#10233f] border border-blue-800/80 rounded-xl px-2.5 py-2 text-xs text-white cursor-pointer"
                >
                  <option value="">Selecionar Estabelecimento...</option>
                  {destEstOptions.map((est) => (
                    <option key={est.establishmentId} value={est.establishmentId}>
                      {est.name} ({est.code})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <label className="inline-flex items-center gap-1.5 bg-[#10233f] hover:bg-blue-950/60 border border-blue-800/70 rounded-xl px-3 py-1.5 text-[11px] text-blue-200 cursor-pointer shrink-0">
                <Upload className="w-3.5 h-3.5" />
                <span>
                  {trfDispatchDocName
                    ? `Anexo: ${trfDispatchDocName}`
                    : 'Carregar Despacho / Mandado Assinado (PDF/IMG)'}
                </span>
                <input
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg"
                  onChange={handleDispatchFileChange}
                  className="hidden"
                />
              </label>
              {trfDispatchDocName && (
                <button
                  type="button"
                  onClick={() => {
                    setTrfDispatchDocName('');
                    setTrfDispatchDocUrl('');
                  }}
                  className="text-[10px] text-rose-300 underline cursor-pointer self-start sm:self-center"
                >
                  Remover anexo
                </button>
              )}
            </div>

            <div>
              <label className="block text-[10px] text-slate-400 mb-1">
                Fundamentação / Observações do Pedido *
              </label>
              <textarea
                rows={2}
                value={trfJustification}
                onChange={(e) => setTrfJustification(e.target.value)}
                placeholder="Descreva o fundamento legal e razões operacionais da transferência..."
                required
                className="w-full bg-[#10233f] border border-blue-800/80 rounded-xl px-2.5 py-2 text-xs text-white placeholder:text-slate-500"
              />
            </div>
          </div>

          {/* GRUPO B — Plano de Transferência e Escolta (NEP Art. 47.º/50.º) */}
          <div className="bg-[#0b192c] border border-purple-900/60 rounded-xl p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[11px] font-bold text-purple-300 uppercase tracking-wide flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5" />
                Grupo B — Plano de Transferência e Escolta (NEP Art. 47.º/50.º)
              </div>
              <span
                className={`text-[10px] px-2 py-0.5 rounded-full font-bold border ${
                  noticeEval.meets24hRule
                    ? 'bg-emerald-950 text-emerald-300 border-emerald-700'
                    : 'bg-amber-950 text-amber-300 border-amber-700'
                }`}
              >
                {noticeEval.meets24hRule
                  ? `Antecedência ${noticeEval.hoursAhead}h (≥ 24h conforme NEP)`
                  : `Antecedência ${Math.max(0, noticeEval.hoursAhead)}h (< 24h · Requer Urgência)`}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">
                  Grau do Chefe da Missão *
                </label>
                <input
                  type="text"
                  value={trfLeaderRank}
                  onChange={(e) => setTrfLeaderRank(e.target.value)}
                  placeholder="Ex: Inspetor / Subinspetor"
                  required
                  className="w-full bg-[#10233f] border border-blue-800/80 rounded-xl px-2.5 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">
                  Nome Completo do Chefe da Missão *
                </label>
                <input
                  type="text"
                  value={trfLeaderName}
                  onChange={(e) => setTrfLeaderName(e.target.value)}
                  required
                  className="w-full bg-[#10233f] border border-blue-800/80 rounded-xl px-2.5 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">
                  N.º Mecanográfico (Chefe Missão) *
                </label>
                <input
                  type="text"
                  value={trfLeaderBadge}
                  onChange={(e) => setTrfLeaderBadge(e.target.value)}
                  placeholder="Ex: PNAP-PRT-419"
                  required
                  className="w-full bg-[#10233f] border border-blue-800/80 rounded-xl px-2.5 py-2 text-xs text-white font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-center">
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">
                  Efetivo Envolvido (Agentes da Escolta) *
                </label>
                <input
                  type="text"
                  value={trfEscortTeam}
                  onChange={(e) => setTrfEscortTeam(e.target.value)}
                  placeholder="Nomes/efetivo da escolta..."
                  required
                  className="w-full bg-[#10233f] border border-blue-800/80 rounded-xl px-2.5 py-2 text-xs text-white"
                />
              </div>
              <label className="flex items-center gap-2 bg-[#10233f] p-2.5 rounded-xl border border-amber-700/50 text-[11px] text-amber-200 cursor-pointer mt-3 sm:mt-4">
                <input
                  type="checkbox"
                  checked={trfDespActivated}
                  onChange={(e) => setTrfDespActivated(e.target.checked)}
                  className="rounded accent-amber-500"
                />
                <span>Acionar DESP (Divisão Especial de Segurança Penitenciária)</span>
              </label>
            </div>

            {/* Meios Rolantes */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Qtd. Viaturas</label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={trfVehicleCount}
                  onChange={(e) => setTrfVehicleCount(Number(e.target.value) || 1)}
                  className="w-full bg-[#10233f] border border-blue-800/80 rounded-xl px-2.5 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Tipo de Viatura *</label>
                <input
                  type="text"
                  value={trfVehicleType}
                  onChange={(e) => setTrfVehicleType(e.target.value)}
                  required
                  className="w-full bg-[#10233f] border border-blue-800/80 rounded-xl px-2.5 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Matrícula(s) *</label>
                <input
                  type="text"
                  value={trfVehiclePlate}
                  onChange={(e) => setTrfVehiclePlate(e.target.value)}
                  placeholder="LD-44-89-PN"
                  required
                  className="w-full bg-[#10233f] border border-blue-800/80 rounded-xl px-2.5 py-2 text-xs text-white font-mono"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Capacidade (Lugares)</label>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={trfVehicleCapacity}
                  onChange={(e) => setTrfVehicleCapacity(Number(e.target.value) || 1)}
                  className="w-full bg-[#10233f] border border-blue-800/80 rounded-xl px-2.5 py-2 text-xs text-white"
                />
              </div>
            </div>

            {/* Meios de Segurança e Armamento */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 items-end">
              <div className="col-span-2">
                <label className="block text-[10px] text-slate-400 mb-1">
                  Armamento e Equipamento Tático *
                </label>
                <input
                  type="text"
                  value={trfArmaments}
                  onChange={(e) => setTrfArmaments(e.target.value)}
                  placeholder="Ex: 4x Espingardas AKM, 2x Pistolas 9mm"
                  required
                  className="w-full bg-[#10233f] border border-blue-800/80 rounded-xl px-2.5 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Algemas (Qtd)</label>
                <input
                  type="number"
                  min={0}
                  value={trfHandcuffs}
                  onChange={(e) => setTrfHandcuffs(Number(e.target.value) || 0)}
                  className="w-full bg-[#10233f] border border-blue-800/80 rounded-xl px-2.5 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Bastões (Qtd)</label>
                <input
                  type="number"
                  min={0}
                  value={trfBatons}
                  onChange={(e) => setTrfBatons(Number(e.target.value) || 0)}
                  className="w-full bg-[#10233f] border border-blue-800/80 rounded-xl px-2.5 py-2 text-xs text-white"
                />
              </div>
              <label className="flex items-center gap-1.5 bg-[#10233f] p-2 rounded-xl border border-blue-800/70 text-[11px] text-slate-200 cursor-pointer h-[34px]">
                <input
                  type="checkbox"
                  checked={trfK9Used}
                  onChange={(e) => setTrfK9Used(e.target.checked)}
                  className="rounded accent-purple-500"
                />
                <span>Técnica Canina</span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">
                  Equipamentos de Comunicação
                </label>
                <input
                  type="text"
                  value={trfComms}
                  onChange={(e) => setTrfComms(e.target.value)}
                  className="w-full bg-[#10233f] border border-blue-800/80 rounded-xl px-2.5 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">
                  Data/Hora Prevista de Saída *
                </label>
                <input
                  type="datetime-local"
                  value={trfPlannedDeparture}
                  onChange={(e) => setTrfPlannedDeparture(e.target.value)}
                  required
                  className="w-full bg-[#10233f] border border-blue-800/80 rounded-xl px-2.5 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">
                  Data/Hora Prevista de Chegada
                </label>
                <input
                  type="datetime-local"
                  value={trfPlannedArrival}
                  onChange={(e) => setTrfPlannedArrival(e.target.value)}
                  className="w-full bg-[#10233f] border border-blue-800/80 rounded-xl px-2.5 py-2 text-xs text-white"
                />
              </div>
            </div>

            {(!noticeEval.meets24hRule || trfIsUrgent) && (
              <div className="bg-amber-950/45 border border-amber-700/70 rounded-xl p-2.5 space-y-2">
                <label className="flex items-center gap-2 text-[11px] text-amber-200 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={trfIsUrgent}
                    onChange={(e) => setTrfIsUrgent(e.target.checked)}
                    className="rounded accent-amber-500"
                  />
                  <span>
                    Declarar Urgência Fundamentada (dispensa antecedência de 24h, sujeita a
                    confirmação superior)
                  </span>
                </label>
                {trfIsUrgent && (
                  <input
                    type="text"
                    value={trfUrgencyJustification}
                    onChange={(e) => setTrfUrgencyJustification(e.target.value)}
                    placeholder="Justificação da urgência operacional/segurança/médica *"
                    required
                    className="w-full bg-[#10233f] border border-amber-700/70 rounded-xl px-2.5 py-1.5 text-xs text-white"
                  />
                )}
              </div>
            )}

            <input
              type="text"
              value={trfRouteNotes}
              onChange={(e) => setTrfRouteNotes(e.target.value)}
              placeholder="Itinerário previsto / postos de controlo rodoviário (opcional)"
              className="w-full bg-[#10233f] border border-blue-800/80 rounded-xl px-2.5 py-2 text-xs text-white placeholder:text-slate-500"
            />
          </div>

          {inmateTransferCaps && !inmateTransferCaps.canStartTransfer && (
            <div className="bg-rose-950/70 border border-rose-700/70 rounded-xl px-3 py-2 text-[11px] text-rose-200 flex items-center gap-2">
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>{inmateTransferCaps.blockedActionReason}</span>
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={resetNewForm}
              className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={
                busy ||
                !trfInmateItem ||
                !userCanStartAnyHere.allowed ||
                Boolean(inmateTransferCaps && !inmateTransferCaps.canStartTransfer)
              }
              className="px-5 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs cursor-pointer disabled:opacity-50"
            >
              Submeter Pedido &amp; Plano de Escolta
            </button>
          </div>
        </form>
      )}

      {/* LISTA DE PROCESSOS DE TRANSFERÊNCIA */}
      {filteredTransfers.length === 0 ? (
        <div className="p-6 text-center text-slate-400 bg-[#10233f] rounded-2xl border border-blue-900/40 text-xs">
          Nenhuma transferência neste filtro.
        </div>
      ) : (
        <div className="space-y-3">
          {filteredTransfers.map((trf) => {
            const stepIdx = getTransferStepIndex(trf);
            const isExpanded = Boolean(expandedCardIds[trf.transferId]);
            const approvePerm = canApproveTransfer(currentUser, trf);
            const guiaPerm = canIssueMarchingOrder(currentUser, trf);
            const exitPerm = canRegisterPhysicalTransferExit(currentUser, trf);
            const recvPerm = canConfirmTransferReception(currentUser, trf);
            const incPerm = canRegisterTransferIncident(currentUser, trf);

            const isEditingThis = activeAction?.transferId === trf.transferId;
            const destEstObj = pnapStore
              .getEstablishments(trf.destinationProvinceId)
              .find((e) => e.establishmentId === trf.destinationEstablishmentId);
            const destPavilions = destEstObj?.pavilions || [];
            const selectedDestPav = destPavilions.find((p) => p.pavilionId === chkInPavilionId);
            const selectedDestBlk = selectedDestPav?.blocks.find((b) => b.blockId === chkInBlockId);

            return (
              <div
                key={trf.transferId}
                className="bg-[#10233f] p-3.5 sm:p-4 rounded-2xl border border-purple-900/50 space-y-3"
              >
                {/* Cabeçalho */}
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <strong className="text-white text-xs sm:text-sm">{trf.inmateName}</strong>
                      <span className="text-[10px] bg-slate-900 text-purple-300 border border-purple-800 px-2 py-0.5 rounded font-mono">
                        {trf.matricula}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                          trf.status === 'CONCLUIDO'
                            ? 'bg-emerald-950 text-emerald-300 border-emerald-700'
                            : trf.status === 'REJEITADO'
                            ? 'bg-rose-950 text-rose-300 border-rose-700'
                            : trf.status === 'EM_TRANSITO'
                            ? 'bg-amber-950 text-amber-300 border-amber-600'
                            : 'bg-purple-950 text-purple-200 border-purple-700'
                        }`}
                      >
                        {formatTransferStatusLabel(trf.status)}
                      </span>
                      {trf.transferModality && (
                        <span className="text-[10px] bg-blue-950 text-blue-200 border border-blue-800 px-2 py-0.5 rounded font-semibold">
                          {trf.transferModality}
                        </span>
                      )}
                      {trf.escortPlan?.despActivated && (
                        <span className="text-[10px] bg-rose-950 text-rose-300 border border-rose-700 px-2 py-0.5 rounded font-bold">
                          DESP
                        </span>
                      )}
                      {trf.escortPlan?.isUrgentTransfer && (
                        <span className="text-[10px] bg-amber-950 text-amber-300 border border-amber-700 px-2 py-0.5 rounded font-bold">
                          URGÊNCIA
                        </span>
                      )}
                    </div>

                    <div className="text-xs text-slate-200">
                      {trf.originProvinceId.toUpperCase()} ({trf.originEstablishmentId}) ➔{' '}
                      <strong className="text-purple-300">
                        {trf.destinationProvinceId.toUpperCase()} ({trf.destinationEstablishmentId})
                      </strong>
                    </div>

                    <div className="text-[11px] text-slate-400 flex flex-wrap gap-x-3 gap-y-0.5">
                      {trf.legalReason && (
                        <span>Motivo: {TRANSFER_LEGAL_REASON_LABELS[trf.legalReason]}</span>
                      )}
                      {trf.dispatchReferenceNumber && (
                        <span className="font-mono text-slate-300">
                          Ref: {trf.dispatchReferenceNumber}
                        </span>
                      )}
                      {trf.dispatchOrderNumber && (
                        <span className="font-mono text-emerald-300">
                          Despacho: {trf.dispatchOrderNumber} ({trf.digitalSignatureHash})
                        </span>
                      )}
                      {trf.guiaMarchaNumber && (
                        <span className="font-mono text-amber-300">
                          Guia: {trf.guiaMarchaNumber}
                        </span>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setExpandedCardIds((prev) => ({
                        ...prev,
                        [trf.transferId]: !prev[trf.transferId]
                      }))
                    }
                    className="text-[11px] text-slate-300 hover:text-white bg-[#0b192c] border border-blue-900/60 px-2.5 py-1 rounded-xl flex items-center gap-1 self-start cursor-pointer shrink-0"
                  >
                    <span>{isExpanded ? 'Ocultar Dossiê' : 'Ver Dossiê Completo'}</span>
                    {isExpanded ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>

                {/* Pipeline Visual de 5 Etapas */}
                {trf.status !== 'REJEITADO' ? (
                  <div className="grid grid-cols-5 gap-1 text-[9px] sm:text-[10px]">
                    {[
                      { n: 1, label: 'Pedido & Plano' },
                      { n: 2, label: 'Homologação' },
                      { n: 3, label: 'Guia & Espólio' },
                      { n: 4, label: 'Saída Portaria' },
                      { n: 5, label: 'Check-in Destino' }
                    ].map((s) => {
                      const done = stepIdx >= s.n;
                      const current = stepIdx === s.n;
                      return (
                        <div
                          key={s.n}
                          className={`px-1.5 py-1 rounded-lg text-center border truncate ${
                            done
                              ? current && trf.status !== 'CONCLUIDO'
                                ? 'bg-purple-900/60 border-purple-500 text-white font-bold'
                                : 'bg-emerald-950/60 border-emerald-700/70 text-emerald-300 font-semibold'
                              : 'bg-[#0b192c] border-slate-800 text-slate-500'
                          }`}
                        >
                          {s.n}. {s.label}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="bg-rose-950/40 border border-rose-800/60 rounded-xl px-3 py-1.5 text-[11px] text-rose-200">
                    Indeferida por {trf.rejectedBy}: {trf.rejectedReason}
                  </div>
                )}

                {/* Dossiê Expandido (Dados A, B, C & Ocorrências) */}
                {isExpanded && (
                  <div className="bg-[#0b192c] rounded-xl border border-blue-900/50 p-3 space-y-2.5 text-[11px] text-slate-300">
                    <div>
                      <strong className="text-blue-300">Fundamento:</strong> {trf.justification}
                    </div>
                    {trf.determiningAuthority && (
                      <div>
                        <strong className="text-blue-300">Entidade Determinante:</strong>{' '}
                        {TRANSFER_AUTHORITY_LABELS[trf.determiningAuthority]}
                        {trf.dispatchDocumentName && ` · Anexo: ${trf.dispatchDocumentName}`}
                      </div>
                    )}
                    {trf.escortPlan && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 bg-[#10233f] p-2.5 rounded-xl border border-purple-900/40">
                        <div>
                          <strong className="text-purple-300">Chefe Missão:</strong>{' '}
                          {[trf.escortPlan.escortLeaderRank, trf.escortPlan.escortLeaderName]
                            .filter(Boolean)
                            .join(' ')}{' '}
                          {trf.escortPlan.escortLeaderBadge
                            ? `(${trf.escortPlan.escortLeaderBadge})`
                            : ''}
                        </div>
                        <div>
                          <strong className="text-purple-300">Efetivo:</strong>{' '}
                          {trf.escortPlan.escortTeam}
                        </div>
                        <div>
                          <strong className="text-purple-300">Viaturas:</strong>{' '}
                          {trf.escortPlan.vehicleCount || 1}x {trf.escortPlan.vehicleOrMode}
                          {trf.escortPlan.vehicleCapacity
                            ? ` (${trf.escortPlan.vehicleCapacity} lug.)`
                            : ''}
                        </div>
                        <div>
                          <strong className="text-purple-300">Meios Segurança:</strong>{' '}
                          {trf.escortPlan.armamentsAndSecurity || 'Padrão PNAP'} · Algemas:{' '}
                          {trf.escortPlan.handcuffsCount ?? 2} · K9:{' '}
                          {trf.escortPlan.k9UnitUsed ? 'Sim' : 'Não'}
                        </div>
                        <div>
                          <strong className="text-purple-300">Saída Prevista:</strong>{' '}
                          {trf.escortPlan.plannedDepartureDate?.replace('T', ' ')}
                        </div>
                        {trf.escortPlan.routeNotes && (
                          <div>
                            <strong className="text-purple-300">Itinerário:</strong>{' '}
                            {trf.escortPlan.routeNotes}
                          </div>
                        )}
                      </div>
                    )}

                    {trf.originCheckout && (
                      <div className="bg-emerald-950/25 p-2.5 rounded-xl border border-emerald-800/40 flex flex-wrap gap-x-4 gap-y-1">
                        <span>
                          <strong className="text-emerald-300">Processo Individual:</strong>{' '}
                          {trf.originCheckout.physicalDigitalProcessChecked &&
                          trf.originCheckout.disciplinaryRecordChecked &&
                          trf.originCheckout.medicalChartChecked
                            ? 'Físico + Disciplinar + Médico conferidos'
                            : 'Parcial'}
                        </span>
                        <span>
                          <strong className="text-emerald-300">Espólio:</strong>{' '}
                          {trf.originCheckout.personalBelongings}
                        </span>
                        <span>
                          <strong className="text-emerald-300">Saldo Utente:</strong>{' '}
                          {trf.originCheckout.inmateAccountBalanceAoa.toLocaleString('pt-AO')} Kz{' '}
                          {trf.originCheckout.financialTransferConfirmed
                            ? '(Transf. Financeira OK)'
                            : ''}
                        </span>
                      </div>
                    )}

                    {trf.checkInVerification && (
                      <div className="text-emerald-300">
                        <strong>Check-in Destino ({trf.receivedBy}):</strong> Identidade, Guia e
                        Espólio conferidos em {trf.receivedAt?.slice(0, 16).replace('T', ' ')}.{' '}
                        {trf.checkInVerification.belongingsNotes}
                      </div>
                    )}

                    {trf.routeIncidents && trf.routeIncidents.length > 0 && (
                      <div className="space-y-1 pt-1">
                        <div className="font-bold text-rose-300 flex items-center gap-1">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          Autos de Notícia / Ocorrências de Percurso ({trf.routeIncidents.length}):
                        </div>
                        {trf.routeIncidents.map((inc) => (
                          <div
                            key={inc.incidentId}
                            className="bg-rose-950/35 border border-rose-800/50 rounded-lg p-2 text-[10px]"
                          >
                            <div className="font-bold text-rose-200">
                              [{inc.severity}] {inc.type} · {inc.date.slice(0, 16).replace('T', ' ')}
                              {inc.location ? ` · ${inc.location}` : ''}
                            </div>
                            <div>{inc.description}</div>
                            <div className="text-slate-400">
                              Medidas: {inc.actionsTaken} · Por {inc.reportedByName}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* BARRA DE AÇÕES CONTEXTUAIS POR PERFIL (MATRIZ DE COMPETÊNCIAS) */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {/* AÇÃO 2: Homologar (Diretor) */}
                  {trf.status === 'PENDENTE' &&
                    (approvePerm.allowed ? (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            setActiveAction(
                              isEditingThis && activeAction?.mode === 'APPROVE'
                                ? null
                                : { transferId: trf.transferId, mode: 'APPROVE' }
                            )
                          }
                          className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-3 py-1.5 rounded-xl text-[11px] flex items-center gap-1.5 cursor-pointer"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>Homologar Despacho (Ação 2)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setActiveAction(
                              isEditingThis && activeAction?.mode === 'REJECT'
                                ? null
                                : { transferId: trf.transferId, mode: 'REJECT' }
                            )
                          }
                          className="bg-rose-900/70 hover:bg-rose-800 text-rose-100 font-semibold px-3 py-1.5 rounded-xl text-[11px] cursor-pointer"
                        >
                          Indeferir
                        </button>
                      </>
                    ) : (
                      <span className="text-[10px] bg-slate-900 text-slate-300 border border-slate-700 px-2.5 py-1 rounded-xl flex items-center gap-1">
                        <Eye className="w-3 h-3 text-slate-400" />
                        <span>{approvePerm.reason}</span>
                      </span>
                    ))}

                  {/* AÇÃO 3: Emitir Guia de Marcha + Espólio (Operador/Diretor Origem após Autorizada) */}
                  {(trf.status === 'AUTORIZADA' || trf.status === 'AUTORIZADO_CENTRAL') &&
                    (guiaPerm.allowed ? (
                      <button
                        type="button"
                        onClick={() => {
                          setGuiaRouteNotes(trf.escortPlan?.routeNotes || '');
                          setActiveAction(
                            isEditingThis && activeAction?.mode === 'MARCHING_ORDER'
                              ? null
                              : { transferId: trf.transferId, mode: 'MARCHING_ORDER' }
                          );
                        }}
                        className="bg-blue-600 hover:bg-blue-500 text-white font-bold px-3 py-1.5 rounded-xl text-[11px] flex items-center gap-1.5 cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>Emitir Guia de Marcha &amp; Espólio (Ação 3)</span>
                      </button>
                    ) : (
                      <span className="text-[10px] bg-slate-900 text-slate-300 border border-slate-700 px-2.5 py-1 rounded-xl flex items-center gap-1">
                        <Eye className="w-3 h-3 text-slate-400" />
                        <span>{guiaPerm.reason}</span>
                      </span>
                    ))}

                  {/* Pré-visualizar / Imprimir Guia emitida */}
                  {trf.guiaMarchaNumber && (
                    <button
                      type="button"
                      onClick={() =>
                        setActiveAction({ transferId: trf.transferId, mode: 'PRINT_GUIA' })
                      }
                      className="bg-[#0b192c] hover:bg-slate-800 text-amber-300 border border-amber-700/60 font-semibold px-3 py-1.5 rounded-xl text-[11px] flex items-center gap-1.5 cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Ver / Imprimir Guia ({trf.guiaMarchaNumber})</span>
                    </button>
                  )}

                  {/* AÇÃO 4: Saída Física Portaria -> Em Trânsito */}
                  {trf.status === 'GUIA_EMITIDA' &&
                    (exitPerm.allowed ? (
                      <button
                        type="button"
                        onClick={() => {
                          setGateLeaderOverride(trf.escortPlan?.escortLeaderName || '');
                          setActiveAction(
                            isEditingThis && activeAction?.mode === 'PHYSICAL_EXIT'
                              ? null
                              : { transferId: trf.transferId, mode: 'PHYSICAL_EXIT' }
                          );
                        }}
                        className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold px-3 py-1.5 rounded-xl text-[11px] flex items-center gap-1.5 cursor-pointer"
                      >
                        <Truck className="w-3.5 h-3.5" />
                        <span>Registar Saída Física Portaria (Ação 4)</span>
                      </button>
                    ) : (
                      <span className="text-[10px] bg-slate-900 text-amber-200 border border-amber-800/60 px-2.5 py-1 rounded-xl flex items-center gap-1">
                        <Eye className="w-3 h-3 text-amber-400" />
                        <span>Visualiza · {exitPerm.reason}</span>
                      </span>
                    ))}

                  {/* AÇÃO 5: Confirmar Receção Check-in no Destino */}
                  {trf.status === 'EM_TRANSITO' &&
                    (recvPerm.allowed ? (
                      <button
                        type="button"
                        onClick={() => {
                          setChkInPavilionId('');
                          setChkInBlockId('');
                          setChkInCellId('');
                          setActiveAction(
                            isEditingThis && activeAction?.mode === 'CHECKIN'
                              ? null
                              : { transferId: trf.transferId, mode: 'CHECKIN' }
                          );
                        }}
                        className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-3 py-1.5 rounded-xl text-[11px] flex items-center gap-1.5 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Confirmar Receção Check-in (Ação 5)</span>
                      </button>
                    ) : (
                      <span className="text-[10px] bg-amber-950/60 text-amber-200 border border-amber-700/60 px-2.5 py-1 rounded-xl flex items-center gap-1">
                        <Clock className="w-3 h-3 text-amber-400" />
                        <span>
                          {recvPerm.viewOnly ? 'Visualiza · ' : ''}
                          {recvPerm.reason}
                        </span>
                      </span>
                    ))}

                  {/* AÇÃO 6: Auto de Notícia / Ocorrência */}
                  {incPerm.allowed && trf.status !== 'REJEITADO' && (
                    <button
                      type="button"
                      onClick={() =>
                        setActiveAction(
                          isEditingThis && activeAction?.mode === 'INCIDENT'
                            ? null
                            : { transferId: trf.transferId, mode: 'INCIDENT' }
                        )
                      }
                      className="bg-rose-950/60 hover:bg-rose-900/70 text-rose-200 border border-rose-800/60 font-semibold px-3 py-1.5 rounded-xl text-[11px] flex items-center gap-1.5 cursor-pointer ml-auto"
                    >
                      <ShieldAlert className="w-3.5 h-3.5" />
                      <span>Auto de Notícia (Ação 6)</span>
                    </button>
                  )}
                </div>

                {/* PAINÉIS INLINE DAS AÇÕES 2 A 6 */}
                {isEditingThis && activeAction?.mode === 'APPROVE' && (
                  <div className="bg-[#0b192c] p-3 rounded-xl border border-emerald-700/60 space-y-2 text-xs">
                    <div className="font-bold text-emerald-300">
                      Homologação e Assinatura Digital do Diretor
                    </div>
                    <input
                      type="text"
                      value={approveDispatchRef}
                      onChange={(e) => setApproveDispatchRef(e.target.value)}
                      placeholder="N.º Despacho de Homologação (opcional, gera automático se vazio)"
                      className="w-full bg-[#10233f] border border-blue-800/80 rounded-xl px-2.5 py-1.5 text-white font-mono text-xs"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveAction(null)}
                        className="px-3 py-1.5 rounded-xl bg-slate-800 text-slate-300 cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleApproveOrReject(trf.transferId, 'APPROVE')}
                        className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer disabled:opacity-50"
                      >
                        Validar e Assinar Digitalmente
                      </button>
                    </div>
                  </div>
                )}

                {isEditingThis && activeAction?.mode === 'REJECT' && (
                  <div className="bg-[#0b192c] p-3 rounded-xl border border-rose-700/60 space-y-2 text-xs">
                    <div className="font-bold text-rose-300">Indeferimento pela Direção</div>
                    <input
                      type="text"
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                      placeholder="Motivo do indeferimento..."
                      className="w-full bg-[#10233f] border border-rose-800/80 rounded-xl px-2.5 py-1.5 text-white text-xs"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveAction(null)}
                        className="px-3 py-1.5 rounded-xl bg-slate-800 text-slate-300 cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleApproveOrReject(trf.transferId, 'REJECT')}
                        className="px-4 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold cursor-pointer disabled:opacity-50"
                      >
                        Confirmar Indeferimento
                      </button>
                    </div>
                  </div>
                )}

                {isEditingThis && activeAction?.mode === 'MARCHING_ORDER' && (
                  <div className="bg-[#0b192c] p-3 rounded-xl border border-blue-700/70 space-y-2.5 text-xs">
                    <div className="font-bold text-blue-300 flex items-center gap-1.5">
                      <FileCheck2 className="w-4 h-4" />
                      Grupo C — Controlo Penal, Espólio e Emissão da Guia de Marcha
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <label className="flex items-center gap-2 bg-[#10233f] p-2 rounded-xl border border-blue-900/60 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={chkProcess}
                          onChange={(e) => setChkProcess(e.target.checked)}
                          className="rounded accent-blue-500"
                        />
                        <span>Processo físico/digital segue</span>
                      </label>
                      <label className="flex items-center gap-2 bg-[#10233f] p-2 rounded-xl border border-blue-900/60 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={chkDisciplinary}
                          onChange={(e) => setChkDisciplinary(e.target.checked)}
                          className="rounded accent-blue-500"
                        />
                        <span>Registo disciplinar conferido</span>
                      </label>
                      <label className="flex items-center gap-2 bg-[#10233f] p-2 rounded-xl border border-blue-900/60 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={chkMedical}
                          onChange={(e) => setChkMedical(e.target.checked)}
                          className="rounded accent-blue-500"
                        />
                        <span>Prontuário médico anexado</span>
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] text-slate-400 mb-1">
                          Inventário de Espólio / Bens Pessoais
                        </label>
                        <input
                          type="text"
                          value={belongingsText}
                          onChange={(e) => setBelongingsText(e.target.value)}
                          placeholder="Ex: Relógio, documentos pessoais, roupa civil..."
                          className="w-full bg-[#10233f] border border-blue-800/80 rounded-xl px-2.5 py-1.5 text-white text-xs"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2 items-end">
                        <div>
                          <label className="block text-[10px] text-slate-400 mb-1">
                            Saldo Conta Utente (AOA/Kz)
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={balanceAoa}
                            onChange={(e) => setBalanceAoa(e.target.value)}
                            className="w-full bg-[#10233f] border border-blue-800/80 rounded-xl px-2.5 py-1.5 text-white font-mono text-xs"
                          />
                        </div>
                        <label className="flex items-center gap-1.5 bg-[#10233f] p-2 rounded-xl border border-emerald-800/60 text-[11px] text-emerald-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={financialConfirmed}
                            onChange={(e) => setFinancialConfirmed(e.target.checked)}
                            className="rounded accent-emerald-500"
                          />
                          <span>Transf. saldo</span>
                        </label>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={guiaNumberInput}
                        onChange={(e) => setGuiaNumberInput(e.target.value)}
                        placeholder="N.º Guia de Marcha (automático se vazio)"
                        className="w-full bg-[#10233f] border border-blue-800/80 rounded-xl px-2.5 py-1.5 text-white font-mono text-xs"
                      />
                      <input
                        type="text"
                        value={guiaRouteNotes}
                        onChange={(e) => setGuiaRouteNotes(e.target.value)}
                        placeholder="Observações / Pontos de Controlo na Guia"
                        className="w-full bg-[#10233f] border border-blue-800/80 rounded-xl px-2.5 py-1.5 text-white text-xs"
                      />
                    </div>

                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveAction(null)}
                        className="px-3 py-1.5 rounded-xl bg-slate-800 text-slate-300 cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleIssueMarchingOrder(trf.transferId)}
                        className="px-4 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold cursor-pointer disabled:opacity-50"
                      >
                        Emitir Guia de Marcha
                      </button>
                    </div>
                  </div>
                )}

                {isEditingThis && activeAction?.mode === 'PHYSICAL_EXIT' && (
                  <div className="bg-[#0b192c] p-3 rounded-xl border border-amber-600/70 space-y-2 text-xs">
                    <div className="font-bold text-amber-300">
                      Registo de Saída Física (Portaria) — Efetivo Mantido em Trânsito
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="date"
                        value={gateExitDate}
                        onChange={(e) => setGateExitDate(e.target.value)}
                        className="w-full bg-[#10233f] border border-blue-800/80 rounded-xl px-2.5 py-1.5 text-white text-xs"
                      />
                      <input
                        type="text"
                        value={gateLeaderOverride}
                        onChange={(e) => setGateLeaderOverride(e.target.value)}
                        placeholder="Chefe da Missão na Portaria"
                        className="w-full bg-[#10233f] border border-blue-800/80 rounded-xl px-2.5 py-1.5 text-white text-xs"
                      />
                      <input
                        type="text"
                        value={gateNotes}
                        onChange={(e) => setGateNotes(e.target.value)}
                        placeholder="Hora / Viatura / Observações Portaria"
                        className="w-full bg-[#10233f] border border-blue-800/80 rounded-xl px-2.5 py-1.5 text-white text-xs"
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveAction(null)}
                        className="px-3 py-1.5 rounded-xl bg-slate-800 text-slate-300 cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handlePhysicalExit(trf.transferId)}
                        className="px-4 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold cursor-pointer disabled:opacity-50"
                      >
                        Confirmar Saída para Em Trânsito
                      </button>
                    </div>
                  </div>
                )}

                {isEditingThis && activeAction?.mode === 'CHECKIN' && (
                  <div className="bg-[#0b192c] p-3 rounded-xl border border-emerald-600/70 space-y-2.5 text-xs">
                    <div className="font-bold text-emerald-300 flex items-center gap-1.5">
                      <Wallet className="w-4 h-4" />
                      Conferência de Receção no Destino (Check-in &amp; Alocação de Vaga)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      <label className="flex items-center gap-2 bg-[#10233f] p-2 rounded-xl border border-emerald-900/50 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={chkInIdentity}
                          onChange={(e) => setChkInIdentity(e.target.checked)}
                          className="rounded accent-emerald-500"
                        />
                        <span>Identidade biométrica / boletim conferida</span>
                      </label>
                      <label className="flex items-center gap-2 bg-[#10233f] p-2 rounded-xl border border-emerald-900/50 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={chkInGuia}
                          onChange={(e) => setChkInGuia(e.target.checked)}
                          className="rounded accent-emerald-500"
                        />
                        <span>Guia de Marcha ({trf.guiaMarchaNumber || trf.transferId}) validada</span>
                      </label>
                      <label className="flex items-center gap-2 bg-[#10233f] p-2 rounded-xl border border-emerald-900/50 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={chkInProcess}
                          onChange={(e) => setChkInProcess(e.target.checked)}
                          className="rounded accent-emerald-500"
                        />
                        <span>Processo individual, disciplinar e médico recebidos</span>
                      </label>
                      <label className="flex items-center gap-2 bg-[#10233f] p-2 rounded-xl border border-emerald-900/50 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={chkInBelongings}
                          onChange={(e) => setChkInBelongings(e.target.checked)}
                          className="rounded accent-emerald-500"
                        />
                        <span>
                          Espólio conferido (
                          {trf.originCheckout?.personalBelongings || 'Sem bens listados'})
                        </span>
                      </label>
                      <label className="flex items-center gap-2 bg-[#10233f] p-2 rounded-xl border border-emerald-900/50 cursor-pointer sm:col-span-2">
                        <input
                          type="checkbox"
                          checked={chkInBalance}
                          onChange={(e) => setChkInBalance(e.target.checked)}
                          className="rounded accent-emerald-500"
                        />
                        <span>
                          Saldo da conta utente conferido:{' '}
                          {(trf.originCheckout?.inmateAccountBalanceAoa ?? 0).toLocaleString(
                            'pt-AO'
                          )}{' '}
                          Kz
                        </span>
                      </label>
                    </div>

                    {destPavilions.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <select
                          value={chkInPavilionId}
                          onChange={(e) => {
                            setChkInPavilionId(e.target.value);
                            setChkInBlockId('');
                            setChkInCellId('');
                          }}
                          className="w-full bg-[#10233f] border border-blue-800/80 rounded-xl px-2.5 py-1.5 text-white text-xs"
                        >
                          <option value="">Pavilhão (Automático)</option>
                          {destPavilions.map((p) => (
                            <option key={p.pavilionId} value={p.pavilionId}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                        <select
                          value={chkInBlockId}
                          onChange={(e) => {
                            setChkInBlockId(e.target.value);
                            setChkInCellId('');
                          }}
                          disabled={!selectedDestPav}
                          className="w-full bg-[#10233f] border border-blue-800/80 rounded-xl px-2.5 py-1.5 text-white text-xs disabled:opacity-50"
                        >
                          <option value="">Bloco (Automático)</option>
                          {(selectedDestPav?.blocks || []).map((b) => (
                            <option key={b.blockId} value={b.blockId}>
                              {b.name}
                            </option>
                          ))}
                        </select>
                        <select
                          value={chkInCellId}
                          onChange={(e) => setChkInCellId(e.target.value)}
                          disabled={!selectedDestBlk}
                          className="w-full bg-[#10233f] border border-blue-800/80 rounded-xl px-2.5 py-1.5 text-white text-xs disabled:opacity-50"
                        >
                          <option value="">Cela (Automática)</option>
                          {(selectedDestBlk?.cells || []).map((c) => (
                            <option key={c.cellId} value={c.cellId}>
                              {c.code} ({getCellFreeSpots(c)} vagas)
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <input
                      type="text"
                      value={chkInNotes}
                      onChange={(e) => setChkInNotes(e.target.value)}
                      placeholder="Observações do Check-in e estado do espólio..."
                      className="w-full bg-[#10233f] border border-blue-800/80 rounded-xl px-2.5 py-1.5 text-white text-xs"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveAction(null)}
                        className="px-3 py-1.5 rounded-xl bg-slate-800 text-slate-300 cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleConfirmReception(trf.transferId)}
                        className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer disabled:opacity-50"
                      >
                        Concluir Check-in e Ativar Vaga (-1 Origem / +1 Destino)
                      </button>
                    </div>
                  </div>
                )}

                {isEditingThis && activeAction?.mode === 'INCIDENT' && (
                  <div className="bg-[#0b192c] p-3 rounded-xl border border-rose-700/60 space-y-2 text-xs">
                    <div className="font-bold text-rose-300">
                      Lavrar Auto de Notícia / Ocorrência de Percurso
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <select
                        value={incType}
                        onChange={(e) =>
                          setIncType(e.target.value as TransferRouteIncident['type'])
                        }
                        className="w-full bg-[#10233f] border border-rose-800/80 rounded-xl px-2.5 py-1.5 text-white text-xs"
                      >
                        <option value="ATRASO_ESCOLTA">Atraso de Escolta</option>
                        <option value="DESVIO_ROTA">Desvio de Rota</option>
                        <option value="EMERGENCIA_MEDICA">Emergência Médica</option>
                        <option value="INCIDENTE_SEGURANCA">Incidente de Segurança</option>
                        <option value="TENTATIVA_FUGA">Tentativa de Fuga</option>
                        <option value="OUTRO">Outra Ocorrência</option>
                      </select>
                      <select
                        value={incSeverity}
                        onChange={(e) =>
                          setIncSeverity(e.target.value as TransferRouteIncident['severity'])
                        }
                        className="w-full bg-[#10233f] border border-rose-800/80 rounded-xl px-2.5 py-1.5 text-white text-xs"
                      >
                        <option value="BAIXA">Gravidade Baixa</option>
                        <option value="MEDIA">Gravidade Média</option>
                        <option value="ALTA">Gravidade Alta</option>
                        <option value="CRITICA">Gravidade Crítica</option>
                      </select>
                      <input
                        type="text"
                        value={incLocation}
                        onChange={(e) => setIncLocation(e.target.value)}
                        placeholder="Local / Estrada / Km"
                        className="w-full bg-[#10233f] border border-rose-800/80 rounded-xl px-2.5 py-1.5 text-white text-xs"
                      />
                    </div>
                    <textarea
                      rows={2}
                      value={incDesc}
                      onChange={(e) => setIncDesc(e.target.value)}
                      placeholder="Descrição factual dos acontecimentos *"
                      className="w-full bg-[#10233f] border border-rose-800/80 rounded-xl px-2.5 py-1.5 text-white text-xs"
                    />
                    <input
                      type="text"
                      value={incActions}
                      onChange={(e) => setIncActions(e.target.value)}
                      placeholder="Medidas operacionais adotadas pelo Chefe da Missão *"
                      className="w-full bg-[#10233f] border border-rose-800/80 rounded-xl px-2.5 py-1.5 text-white text-xs"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveAction(null)}
                        className="px-3 py-1.5 rounded-xl bg-slate-800 text-slate-300 cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleRegisterIncident(trf.transferId)}
                        className="px-4 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold cursor-pointer disabled:opacity-50"
                      >
                        Averbamento do Auto de Notícia
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* PRÉ-VISUALIZAÇÃO IMPRIMÍVEL DA GUIA DE MARCHA */}
      {printGuiaTransfer && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveAction(null);
          }}
          className="fixed inset-0 z-[70] bg-black/80 flex items-center justify-center p-3"
        >
          <div className="bg-white text-slate-900 w-full max-w-2xl rounded-2xl shadow-2xl p-6 space-y-4 max-h-[90dvh] overflow-y-auto">
            <div className="flex items-start justify-between border-b-2 border-slate-900 pb-3">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  República de Angola · Ministério do Interior · Serviço Penitenciário
                </div>
                <h3 className="text-lg font-extrabold text-slate-900">
                  GUIA DE MARCHA / TRANSFERÊNCIA PRISIONAL
                </h3>
                <div className="text-xs font-mono text-slate-700 mt-0.5">
                  Guia N.º {printGuiaTransfer.guiaMarchaNumber} · Despacho{' '}
                  {printGuiaTransfer.dispatchOrderNumber || printGuiaTransfer.dispatchReferenceNumber || 'N/D'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveAction(null)}
                className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer print:hidden"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs border border-slate-300 rounded-xl p-3 bg-slate-50">
              <div>
                <div className="text-[10px] text-slate-500 uppercase font-bold">Recluso / FUR</div>
                <div className="font-bold text-slate-900">{printGuiaTransfer.inmateName}</div>
                <div className="font-mono">{printGuiaTransfer.matricula}</div>
                {printGuiaTransfer.biographicBulletinSnapshot?.biNumber && (
                  <div className="text-[11px]">
                    BI: {printGuiaTransfer.biographicBulletinSnapshot.biNumber} · Proc.:{' '}
                    {printGuiaTransfer.biographicBulletinSnapshot.processNumber || 'N/D'}
                  </div>
                )}
              </div>
              <div>
                <div className="text-[10px] text-slate-500 uppercase font-bold">
                  Itinerário Oficial
                </div>
                <div>
                  <strong>Origem:</strong> {printGuiaTransfer.originEstablishmentId} (
                  {printGuiaTransfer.originProvinceId.toUpperCase()})
                </div>
                <div>
                  <strong>Destino:</strong> {printGuiaTransfer.destinationEstablishmentId} (
                  {printGuiaTransfer.destinationProvinceId.toUpperCase()})
                </div>
                <div>
                  <strong>Modalidade:</strong> {printGuiaTransfer.transferModality || 'DEFINITIVA'}
                </div>
              </div>
            </div>

            <div className="text-xs space-y-1.5 border border-slate-300 rounded-xl p-3">
              <div>
                <strong>Fundamento Legal:</strong>{' '}
                {printGuiaTransfer.legalReason
                  ? TRANSFER_LEGAL_REASON_LABELS[printGuiaTransfer.legalReason]
                  : printGuiaTransfer.justification}
              </div>
              <div>
                <strong>Entidade Determinante:</strong>{' '}
                {printGuiaTransfer.determiningAuthority
                  ? TRANSFER_AUTHORITY_LABELS[printGuiaTransfer.determiningAuthority]
                  : printGuiaTransfer.authorizedBy}
              </div>
              <div>
                <strong>Assinatura Digital Direção:</strong>{' '}
                <span className="font-mono">
                  {printGuiaTransfer.digitalSignatureHash || 'Em curso'}
                </span>{' '}
                ({printGuiaTransfer.approvedBy || printGuiaTransfer.authorizedBy})
              </div>
              <div>
                <strong>Escolta / Chefe Missão:</strong> {printGuiaTransfer.securityEscort} ·{' '}
                {printGuiaTransfer.escortPlan?.vehicleOrMode}
              </div>
              <div>
                <strong>Armamento e Segurança:</strong>{' '}
                {printGuiaTransfer.escortPlan?.armamentsAndSecurity || 'Regulamento PNAP'}
              </div>
              {printGuiaTransfer.originCheckout && (
                <div className="pt-1 border-t border-slate-200">
                  <strong>Controlo Penal e Espólio:</strong> Processo individual, disciplinar e
                  médico conferidos · Espólio: {printGuiaTransfer.originCheckout.personalBelongings} ·
                  Saldo: {printGuiaTransfer.originCheckout.inmateAccountBalanceAoa.toLocaleString('pt-AO')}{' '}
                  AOA
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 print:hidden">
              <button
                type="button"
                onClick={() => setActiveAction(null)}
                className="px-4 py-2 rounded-xl bg-slate-200 text-slate-800 text-xs font-semibold cursor-pointer"
              >
                Fechar
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Imprimir Guia de Marcha</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
