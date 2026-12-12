import React, { useEffect, useState } from 'react';
import {
  ProvinceId,
  PnapUser,
  EstablishmentProfile,
  Pavilion,
  PavilionTipo,
  Block,
  BlocoFamiliaDelitiva,
  Cell,
  FaixaEtariaScope,
  EstatutoPermitido
} from '../types/pnap';
import { PROVINCES_DATA } from '../data/mockPnapData';
import { pnapStore } from '../services/pnapStore';
import {
  BLOCO_FAMILIA_LABELS,
  PAVILION_TIPO_LABELS,
  resolveBlockCrimeFamily,
  resolvePavilionTipo
} from '../utils/internalMovementEngine';
import {
  fetchAdminOverviewViaApi,
  fetchApiProvinceStats,
  fetchProvinceEstablishmentsViaApi,
  homologateEstablishmentViaApi,
  saveDraftEstablishmentViaApi,
  type OfficerBindingPayload
} from '../services/apiClient';
import { ModalBackButton } from './shared/ModalBackButton';
import {
  Building2,
  Plus,
  CheckCircle2,
  FileCheck2,
  X,
  Trash2,
  Save,
  FileEdit,
  AlertCircle
} from 'lucide-react';

interface ProvisionamentoModalProps {
  currentUser: PnapUser;
  apiActive?: boolean;
  onClose: () => void;
  presetProvinceId?: ProvinceId;
}

const createEmptyCell = (): Cell => ({
  cellId: `cel-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  code: '',
  capacity: 0,
  currentOccupants: 0,
  securityLevel: 'MEDIA',
  inmateIds: []
});

const createEmptyBlock = (): Block => ({
  blockId: `blk-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  name: '',
  blocoFamiliaDelitiva: 'MISTO_PROTECAO',
  cells: [createEmptyCell()],
  calculatedCapacity: 0
});

const createEmptyPavilion = (): Pavilion => ({
  pavilionId: `pav-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  name: '',
  pavilhaoTipo: 'ORDINARIO',
  securityType: 'ORDINARIO',
  genderScope: 'MISTO',
  allowedLegalStatus: 'MISTO',
  ageScope: 'MISTO',
  blocks: [createEmptyBlock()],
  calculatedCapacity: 0
});

export const ProvisionamentoModal: React.FC<ProvisionamentoModalProps> = ({
  currentUser,
  apiActive = false,
  onClose,
  presetProvinceId
}) => {
  const [selectedProvince, setSelectedProvince] = useState<ProvinceId | ''>(presetProvinceId || '');
  const [activeTab, setActiveTab] = useState<'create' | 'list'>('create');
  const [editingEstId, setEditingEstId] = useState<string | null>(null);
  const [estName, setEstName] = useState('');
  const [estType, setEstType] = useState<EstablishmentProfile['type']>('PENITENCIARIA');
  const [estSecurityLevel, setEstSecurityLevel] = useState<EstablishmentProfile['securityLevel']>('MEDIA');
  const [estGenderPolicy, setEstGenderPolicy] = useState<'MISTO' | 'MASCULINO' | 'FEMININO'>('MISTO');
  const [pavilions, setPavilions] = useState<Pavilion[]>(() => [createEmptyPavilion()]);

  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [targetEstForHomologation, setTargetEstForHomologation] = useState<EstablishmentProfile | null>(null);
  const [decreeNumber, setDecreeNumber] = useState('');
  const [busy, setBusy] = useState(false);

  // Vinculação hierárquica imediata de responsáveis ao criar Cadeia/Pavilhão/Bloco/Cela
  const [directoryUsers, setDirectoryUsers] = useState<PnapUser[]>([]);
  const [estOfficerUid, setEstOfficerUid] = useState('');
  const [pavilionOfficerMap, setPavilionOfficerMap] = useState<Record<string, string>>({});
  const [blockOfficerMap, setBlockOfficerMap] = useState<Record<string, string>>({});
  const [cellOfficerMap, setCellOfficerMap] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!apiActive || currentUser.assignments.role !== 'CENTRAL_ADMIN') return;
    fetchAdminOverviewViaApi()
      .then((res) => setDirectoryUsers(res.users || []))
      .catch(() => setDirectoryUsers([]));
  }, [apiActive, currentUser.assignments.role]);

  const assignableOfficers = directoryUsers.filter(
    (u) => u.profile?.status === 'active' && u.assignments.role !== 'CENTRAL_ADMIN'
  );

  const collectOfficerBindings = (): OfficerBindingPayload[] => {
    const bindings: OfficerBindingPayload[] = [];
    if (estOfficerUid) {
      bindings.push({
        uid: estOfficerUid,
        level: 'ESTABLISHMENT',
        scopeInheritanceMode: 'INHERIT_NEW_CHILDREN'
      });
    }
    for (const [pavId, uid] of Object.entries(pavilionOfficerMap)) {
      if (uid) {
        bindings.push({
          uid,
          level: 'PAVILION',
          targetIds: [pavId],
          scopeInheritanceMode: 'EXPLICIT_ONLY'
        });
      }
    }
    for (const [blkId, uid] of Object.entries(blockOfficerMap)) {
      if (uid) {
        bindings.push({
          uid,
          level: 'BLOCK',
          targetIds: [blkId],
          scopeInheritanceMode: 'EXPLICIT_ONLY'
        });
      }
    }
    for (const [cellId, uid] of Object.entries(cellOfficerMap)) {
      if (uid) {
        bindings.push({
          uid,
          level: 'CELL',
          targetIds: [cellId],
          scopeInheritanceMode: 'EXPLICIT_ONLY'
        });
      }
    }
    return bindings;
  };

  const getBlockCapacity = (blk: Block) =>
    blk.cells.reduce((sum, c) => sum + (Number(c.capacity) || 0), 0);

  const getPavilionCapacity = (pav: Pavilion) =>
    pav.blocks.reduce((sum, blk) => sum + getBlockCapacity(blk), 0);

  const totalCalculated = pavilions.reduce((sum, pav) => sum + getPavilionCapacity(pav), 0);

  const handleAddPavilion = () => {
    setPavilions((prev) => [...prev, createEmptyPavilion()]);
  };

  const handleRemovePavilion = (pavilionId: string) => {
    setPavilions((prev) => prev.filter((p) => p.pavilionId !== pavilionId));
  };

  const handlePavilionFieldChange = <K extends keyof Pavilion>(
    pavilionId: string,
    field: K,
    value: Pavilion[K]
  ) => {
    setPavilions((prev) =>
      prev.map((p) => (p.pavilionId === pavilionId ? { ...p, [field]: value } : p))
    );
  };

  const handleAddBlock = (pavilionId: string) => {
    setPavilions((prev) =>
      prev.map((p) =>
        p.pavilionId === pavilionId
          ? { ...p, blocks: [...p.blocks, createEmptyBlock()] }
          : p
      )
    );
  };

  const handleRemoveBlock = (pavilionId: string, blockId: string) => {
    setPavilions((prev) =>
      prev.map((p) =>
        p.pavilionId === pavilionId
          ? { ...p, blocks: p.blocks.filter((b) => b.blockId !== blockId) }
          : p
      )
    );
  };

  const handleBlockNameChange = (pavilionId: string, blockId: string, name: string) => {
    const inferredFamily: BlocoFamiliaDelitiva =
      name === 'Bloco A'
        ? 'PESSOAS'
        : name === 'Bloco B'
        ? 'PROPRIEDADE'
        : name === 'Bloco C'
        ? 'ORDEM_TRANQUILIDADE'
        : 'MISTO_PROTECAO';
    setPavilions((prev) =>
      prev.map((p) =>
        p.pavilionId === pavilionId
          ? {
              ...p,
              blocks: p.blocks.map((b) =>
                b.blockId === blockId
                  ? { ...b, name, blocoFamiliaDelitiva: b.blocoFamiliaDelitiva || inferredFamily }
                  : b
              )
            }
          : p
      )
    );
  };

  const handleBlockFamilyChange = (
    pavilionId: string,
    blockId: string,
    blocoFamiliaDelitiva: BlocoFamiliaDelitiva
  ) => {
    setPavilions((prev) =>
      prev.map((p) =>
        p.pavilionId === pavilionId
          ? {
              ...p,
              blocks: p.blocks.map((b) =>
                b.blockId === blockId ? { ...b, blocoFamiliaDelitiva } : b
              )
            }
          : p
      )
    );
  };

  const handleAddCell = (pavilionId: string, blockId: string) => {
    setPavilions((prev) =>
      prev.map((p) =>
        p.pavilionId === pavilionId
          ? {
              ...p,
              blocks: p.blocks.map((b) =>
                b.blockId === blockId ? { ...b, cells: [...b.cells, createEmptyCell()] } : b
              )
            }
          : p
      )
    );
  };

  const handleRemoveCell = (pavilionId: string, blockId: string, cellId: string) => {
    setPavilions((prev) =>
      prev.map((p) =>
        p.pavilionId === pavilionId
          ? {
              ...p,
              blocks: p.blocks.map((b) =>
                b.blockId === blockId
                  ? { ...b, cells: b.cells.filter((c) => c.cellId !== cellId) }
                  : b
              )
            }
          : p
      )
    );
  };

  const handleCellChange = (
    pavilionId: string,
    blockId: string,
    cellId: string,
    field: 'code' | 'capacity' | 'securityLevel' | 'sexoPermitido' | 'faixaEtaria' | 'estatutoPermitido',
    value: string
  ) => {
    setPavilions((prev) =>
      prev.map((p) =>
        p.pavilionId === pavilionId
          ? {
              ...p,
              blocks: p.blocks.map((b) =>
                b.blockId === blockId
                  ? {
                      ...b,
                      cells: b.cells.map((c) => {
                        if (c.cellId !== cellId) return c;
                        if (field === 'capacity') {
                          return { ...c, capacity: Math.max(0, parseInt(value || '0', 10) || 0) };
                        }
                        if (field === 'sexoPermitido' || field === 'faixaEtaria' || field === 'estatutoPermitido') {
                          return { ...c, [field]: value ? value : undefined };
                        }
                        return { ...c, [field]: value };
                      })
                    }
                  : b
              )
            }
          : p
      )
    );
  };

  const buildEstablishmentPayload = (provinceId: ProvinceId) => {
    const estId = editingEstId || `est-${provinceId}-${Date.now()}`;
    const generatedCode = estName.trim()
      ? estName
          .trim()
          .split(/\s+/)
          .slice(0, 3)
          .map((w) => w[0]?.toUpperCase() || '')
          .join('')
      : 'RASC';

    const officerBindings = collectOfficerBindings();
    return {
      establishmentId: estId,
      provinceId,
      name: estName.trim(),
      code: generatedCode,
      type: estType,
      securityLevel: estSecurityLevel,
      genderPolicy: estGenderPolicy,
      directorName: '',
      address: '',
      activeInmatesCount: 0,
      pavilions,
      ...(officerBindings.length > 0 ? { officerBindings } : {})
    };
  };

  // FASE 1: Rascunho (permite estado incompleto)
  const handleSaveDraft = async () => {
    if (!selectedProvince) {
      setFeedback({ type: 'err', text: 'Selecione a província.' });
      return;
    }

    const payload = buildEstablishmentPayload(selectedProvince);
    if (!apiActive) {
      const result = pnapStore.saveDraftEstablishment(currentUser, payload);
      if (result.success && result.establishment) {
        setEditingEstId(result.establishment.establishmentId);
        setFeedback({ type: 'ok', text: result.message });
      } else {
        setFeedback({ type: 'err', text: result.message });
      }
      return;
    }

    setBusy(true);
    try {
      const res = await saveDraftEstablishmentViaApi(payload);
      const listRes = await fetchProvinceEstablishmentsViaApi(selectedProvince);
      pnapStore.syncLiveEstablishments(selectedProvince, listRes.establishments);
      setEditingEstId(res.establishment.establishmentId);
      setFeedback({ type: 'ok', text: res.message });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao gravar rascunho.' });
    } finally {
      setBusy(false);
    }
  };

  // Pré-validação para abrir despacho de homologação
  const handleOpenHomologation = async () => {
    if (!selectedProvince) {
      setFeedback({ type: 'err', text: 'Selecione a província.' });
      return;
    }
    if (!estName.trim()) {
      setFeedback({ type: 'err', text: 'Preencha o nome oficial da estrutura.' });
      return;
    }
    if (pavilions.length === 0) {
      setFeedback({ type: 'err', text: 'Adicione pelo menos 1 pavilhão.' });
      return;
    }
    for (const pav of pavilions) {
      if (!pav.name.trim()) {
        setFeedback({ type: 'err', text: 'Preencha o nome de todos os pavilhões.' });
        return;
      }
      if (pav.blocks.length === 0) {
        setFeedback({ type: 'err', text: `Adicione um bloco em ${pav.name}.` });
        return;
      }
      for (const blk of pav.blocks) {
        if (!blk.name.trim()) {
          setFeedback({ type: 'err', text: `Selecione o bloco (A, B ou C) em ${pav.name}.` });
          return;
        }
        if (blk.cells.length === 0) {
          setFeedback({ type: 'err', text: `Adicione celas em ${blk.name}.` });
          return;
        }
        for (const cell of blk.cells) {
          if (!cell.code.trim() || cell.capacity <= 0) {
            setFeedback({ type: 'err', text: `Preencha código e vagas em todas as celas de ${blk.name}.` });
            return;
          }
        }
      }
    }

    const payload = buildEstablishmentPayload(selectedProvince);
    if (!apiActive) {
      const saved = pnapStore.saveDraftEstablishment(currentUser, payload);
      if (!saved.success || !saved.establishment) {
        setFeedback({ type: 'err', text: saved.message });
        return;
      }
      setEditingEstId(saved.establishment.establishmentId);
      setFeedback(null);
      setDecreeNumber('');
      setTargetEstForHomologation(saved.establishment);
      return;
    }

    setBusy(true);
    try {
      const saved = await saveDraftEstablishmentViaApi(payload);
      setEditingEstId(saved.establishment.establishmentId);
      setFeedback(null);
      setDecreeNumber('');
      setTargetEstForHomologation(saved.establishment);
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao preparar homologação.' });
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmHomologation = async () => {
    if (!targetEstForHomologation) return;

    if (!apiActive) {
      const result = pnapStore.homologateEstablishment(
        currentUser,
        targetEstForHomologation.provinceId,
        targetEstForHomologation.establishmentId,
        decreeNumber
      );

      if (result.success) {
        setTargetEstForHomologation(null);
        setEditingEstId(null);
        setEstName('');
        setPavilions([createEmptyPavilion()]);
        setFeedback({ type: 'ok', text: result.message });
        setActiveTab('list');
      } else {
        setFeedback({ type: 'err', text: result.message });
      }
      return;
    }

    setBusy(true);
    try {
      const officerBindings = collectOfficerBindings();
      const res = await homologateEstablishmentViaApi(
        targetEstForHomologation.provinceId,
        targetEstForHomologation.establishmentId,
        decreeNumber,
        officerBindings
      );
      const [listRes, statsRes] = await Promise.all([
        fetchProvinceEstablishmentsViaApi(targetEstForHomologation.provinceId),
        fetchApiProvinceStats()
      ]);
      pnapStore.syncLiveEstablishments(targetEstForHomologation.provinceId, listRes.establishments);
      pnapStore.syncLiveProvinceStats(statsRes.stats);
      setTargetEstForHomologation(null);
      setEditingEstId(null);
      setEstName('');
      setEstOfficerUid('');
      setPavilionOfficerMap({});
      setBlockOfficerMap({});
      setCellOfficerMap({});
      setPavilions([createEmptyPavilion()]);
      setFeedback({ type: 'ok', text: res.message });
      setActiveTab('list');
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao homologar estabelecimento.' });
    } finally {
      setBusy(false);
    }
  };

  const handleLoadDraft = (est: EstablishmentProfile) => {
    setSelectedProvince(est.provinceId);
    setEditingEstId(est.establishmentId);
    setEstName(est.name);
    setEstType(est.type || 'PENITENCIARIA');
    setEstSecurityLevel(est.securityLevel || 'MEDIA');
    setEstGenderPolicy(est.genderPolicy || 'MISTO');
    setPavilions(
      est.pavilions && est.pavilions.length > 0
        ? est.pavilions.map((p) => ({
            ...p,
            pavilhaoTipo: p.pavilhaoTipo || resolvePavilionTipo(p),
            genderScope: p.genderScope || 'MISTO',
            allowedLegalStatus: p.allowedLegalStatus || 'MISTO',
            blocks: (p.blocks || []).map((b) => ({
              ...b,
              blocoFamiliaDelitiva: b.blocoFamiliaDelitiva || resolveBlockCrimeFamily(b)
            }))
          }))
        : [createEmptyPavilion()]
    );
    setFeedback(null);
    setActiveTab('create');
  };

  const existingEstablishments = selectedProvince
    ? pnapStore.getEstablishments(selectedProvince)
    : [];

  useEffect(() => {
    if (!targetEstForHomologation) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopImmediatePropagation();
        setTargetEstForHomologation(null);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [targetEstForHomologation]);

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/85 backdrop-blur-sm"
    >
      <div className="bg-[#0b192c] text-white w-full max-w-3xl rounded-2xl sm:rounded-3xl shadow-2xl border border-blue-800/70 overflow-hidden flex flex-col max-h-[94dvh]">
        {/* HEADER ULTRA-SINTÉTICO */}
        <div className="bg-[#10233f] px-3 py-2.5 sm:px-5 sm:py-3.5 border-b border-blue-800/70 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <div className="bg-amber-500 text-slate-950 p-1.5 rounded-lg shrink-0">
              <Building2 className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <h2 className="text-sm sm:text-base font-bold truncate">Provisionamento</h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <select
              value={selectedProvince}
              onChange={(e) => {
                setSelectedProvince(e.target.value as ProvinceId | '');
                setFeedback(null);
              }}
              aria-label="Província"
              className="bg-[#132847] text-white border border-blue-700/70 px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer max-w-[130px] sm:max-w-none"
            >
              <option value="">Província</option>
              {Object.values(PROVINCES_DATA).map((prov) => (
                <option key={prov.id} value={prov.id}>
                  {prov.name}
                </option>
              ))}
            </select>

            <ModalBackButton onClick={onClose} label="Voltar" />

            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar"
              className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* ABAS COMPACTAS */}
        <div className="bg-[#0e2038] px-3 py-2 border-b border-blue-900/60 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1 bg-[#132847] p-1 rounded-xl text-xs">
            <button
              type="button"
              onClick={() => setActiveTab('create')}
              className={`px-3 py-1 rounded-lg font-semibold cursor-pointer transition-all ${
                activeTab === 'create' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Formulário
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('list')}
              className={`px-3 py-1 rounded-lg font-semibold cursor-pointer transition-all ${
                activeTab === 'list' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Lista ({existingEstablishments.length})
            </button>
          </div>

          <div className="text-xs font-mono font-bold text-amber-400 bg-amber-500/10 border border-amber-500/30 px-2.5 py-1 rounded-lg">
            {totalCalculated} vagas
          </div>
        </div>

        {/* FEEDBACK INLINE */}
        {feedback && (
          <div
            className={`mx-3 mt-2.5 px-3 py-2 rounded-xl text-xs flex items-center justify-between gap-2 shrink-0 border ${
              feedback.type === 'ok'
                ? 'bg-emerald-950/80 border-emerald-600/50 text-emerald-200'
                : 'bg-rose-950/80 border-rose-600/50 text-rose-200'
            }`}
          >
            <span className="flex items-center gap-1.5 truncate">
              {feedback.type === 'ok' ? (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              )}
              <span className="truncate">{feedback.text}</span>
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

        {/* CORPO */}
        <div className="p-3 sm:p-4 overflow-y-auto flex-1 space-y-3">
          {activeTab === 'create' ? (
            <>
              {/* 1. ESTRUTURA / CAPACIDADE / REGRAS INSTITUCIONAIS */}
              <div className="bg-[#10233f] p-3 rounded-xl border border-blue-900/60 space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-[1fr_110px] gap-2 items-center">
                  <input
                    type="text"
                    value={estName}
                    onChange={(e) => setEstName(e.target.value)}
                    placeholder="Nome oficial da estrutura"
                    aria-label="Nome oficial da estrutura"
                    className="w-full bg-[#0b192c] border border-blue-800/80 rounded-lg px-3 py-2 text-xs sm:text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
                  />
                  <div className="bg-[#0b192c] border border-blue-900/60 rounded-lg px-3 py-2 text-xs font-mono font-bold text-amber-400 text-center">
                    {totalCalculated} vagas
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <select
                    value={estType}
                    onChange={(e) => setEstType(e.target.value as EstablishmentProfile['type'])}
                    aria-label="Tipologia do estabelecimento"
                    className="bg-[#0b192c] border border-blue-800/80 rounded-lg px-2.5 py-1.5 text-[11px] text-white cursor-pointer"
                  >
                    <option value="PENITENCIARIA">Penitenciária</option>
                    <option value="COMARCA">Comarca</option>
                    <option value="CENTRO_JUVENIL">Centro Juvenil</option>
                    <option value="HOSPITAL_PRISIONAL">Hospital Prisional</option>
                  </select>
                  <select
                    value={estSecurityLevel}
                    onChange={(e) =>
                      setEstSecurityLevel(e.target.value as EstablishmentProfile['securityLevel'])
                    }
                    aria-label="Nível de segurança"
                    className="bg-[#0b192c] border border-blue-800/80 rounded-lg px-2.5 py-1.5 text-[11px] text-white cursor-pointer"
                  >
                    <option value="MAXIMA">Segurança Máxima</option>
                    <option value="MEDIA">Segurança Média</option>
                    <option value="COMUM">Segurança Comum</option>
                  </select>
                  <select
                    value={estGenderPolicy}
                    onChange={(e) =>
                      setEstGenderPolicy(e.target.value as 'MISTO' | 'MASCULINO' | 'FEMININO')
                    }
                    aria-label="Regime de sexo do estabelecimento"
                    className="bg-[#0b192c] border border-blue-800/80 rounded-lg px-2.5 py-1.5 text-[11px] text-white cursor-pointer"
                  >
                    <option value="MISTO">Sexo: Misto (Alas Separadas)</option>
                    <option value="MASCULINO">Sexo: Exclusivo Masculino</option>
                    <option value="FEMININO">Sexo: Exclusivo Feminino</option>
                  </select>
                </div>
                {assignableOfficers.length > 0 && (
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-1 border-t border-blue-900/40">
                    <span className="text-[11px] text-slate-400 shrink-0">
                      Responsável da Unidade (Filho):
                    </span>
                    <select
                      value={estOfficerUid}
                      onChange={(e) => setEstOfficerUid(e.target.value)}
                      className="flex-1 bg-[#0b192c] border border-blue-900/80 rounded-lg px-2.5 py-1 text-[11px] text-slate-200 cursor-pointer"
                    >
                      <option value="">Sem vinculação automática ao gravar</option>
                      {assignableOfficers.map((u) => (
                        <option key={u.uid} value={u.uid}>
                          {u.profile.fullName} ({u.assignments.role})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {/* 2. PAVILHÕES -> 3. BLOCOS (A/B/C) -> 4. CELAS */}
              <div className="space-y-3">
                {pavilions.map((pav) => {
                  const pavCap = getPavilionCapacity(pav);

                  return (
                    <div
                      key={pav.pavilionId}
                      className="bg-[#10233f] p-3 rounded-xl border border-blue-900/60 space-y-2.5"
                    >
                      {/* Linha do Pavilhão / Regras Institucionais / Capacidade */}
                      <div className="space-y-2">
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={pav.name}
                            onChange={(e) =>
                              handlePavilionFieldChange(pav.pavilionId, 'name', e.target.value)
                            }
                            placeholder="Nome do Pavilhão (ex: Pavilhão A - Preventivos)"
                            aria-label="Pavilhão"
                            className="flex-1 min-w-0 bg-[#0b192c] border border-blue-800/80 rounded-lg px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
                          />
                          <span className="text-xs font-mono font-bold text-emerald-400 bg-[#0b192c] border border-blue-900/60 px-2.5 py-1.5 rounded-lg shrink-0">
                            {pavCap} v
                          </span>
                          <button
                            type="button"
                            onClick={() => handleAddBlock(pav.pavilionId)}
                            className="bg-[#132847] hover:bg-[#1a3863] text-blue-300 border border-blue-700/60 px-2 py-1.5 rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer shrink-0"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Bloco</span>
                          </button>
                          {pavilions.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemovePavilion(pav.pavilionId)}
                              aria-label="Remover pavilhão"
                              className="p-1.5 rounded-lg bg-slate-800/80 hover:bg-rose-900/60 text-slate-400 hover:text-rose-300 cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-1.5">
                          <select
                            value={pav.pavilhaoTipo || resolvePavilionTipo(pav)}
                            onChange={(e) => {
                              const nextTipo = e.target.value as PavilionTipo;
                              const mappedSecurity: Pavilion['securityType'] =
                                nextTipo === 'ABERTO'
                                  ? 'ABERTO'
                                  : nextTipo === 'SEMIABERTO'
                                  ? 'SEMIABERTO'
                                  : nextTipo === 'ENFERMARIA'
                                  ? 'HOSPITALAR'
                                  : nextTipo === 'ORDINARIO'
                                  ? 'ORDINARIO'
                                  : 'FECHADO';
                              setPavilions((prev) =>
                                prev.map((p) =>
                                  p.pavilionId === pav.pavilionId
                                    ? { ...p, pavilhaoTipo: nextTipo, securityType: mappedSecurity }
                                    : p
                                )
                              );
                            }}
                            aria-label="Tipologia legal do pavilhão"
                            className="bg-[#0b192c] border border-blue-900/80 rounded-lg px-2 py-1 text-[11px] text-slate-200 cursor-pointer"
                          >
                            {(Object.keys(PAVILION_TIPO_LABELS) as PavilionTipo[]).map((tipo) => (
                              <option key={tipo} value={tipo}>
                                {PAVILION_TIPO_LABELS[tipo]}
                              </option>
                            ))}
                          </select>
                          <select
                            value={pav.sexoPermitido || (pav.genderScope === 'M' || pav.genderScope === 'F' ? pav.genderScope : '')}
                            onChange={(e) => {
                              const val = e.target.value as 'M' | 'F' | '';
                              setPavilions((prev) =>
                                prev.map((p) =>
                                  p.pavilionId === pav.pavilionId
                                    ? {
                                        ...p,
                                        sexoPermitido: val || undefined,
                                        genderScope: val || 'MISTO'
                                      }
                                    : p
                                )
                              );
                            }}
                            aria-label="Sexo permitido no pavilhão"
                            className="bg-[#0b192c] border border-blue-900/80 rounded-lg px-2 py-1 text-[11px] text-slate-200 cursor-pointer"
                          >
                            <option value="">Sexo: Misto</option>
                            <option value="M">Sexo: Masculino (M)</option>
                            <option value="F">Sexo: Feminino (F)</option>
                          </select>
                          <select
                            value={pav.faixaEtaria || ''}
                            onChange={(e) => {
                              const val = e.target.value as FaixaEtariaScope | '';
                              setPavilions((prev) =>
                                prev.map((p) =>
                                  p.pavilionId === pav.pavilionId
                                    ? {
                                        ...p,
                                        faixaEtaria: val || undefined,
                                        ageScope:
                                          val === 'JOVEM_ADULTO_16_21'
                                            ? 'JOVEM_16_21'
                                            : val === 'ADULTO_21_MAIS'
                                            ? 'ADULTO'
                                            : 'MISTO'
                                      }
                                    : p
                                )
                              );
                            }}
                            aria-label="Faixa etária do pavilhão"
                            className="bg-[#0b192c] border border-blue-900/80 rounded-lg px-2 py-1 text-[11px] text-slate-200 cursor-pointer"
                          >
                            <option value="">Idade: Geral</option>
                            <option value="JOVEM_ADULTO_16_21">Jovem Adulto (16–21)</option>
                            <option value="ADULTO_21_MAIS">Adulto (21+)</option>
                          </select>
                          <select
                            value={
                              pav.estatutoPermitido ||
                              (pav.allowedLegalStatus === 'PREVENTIVO' || pav.allowedLegalStatus === 'CONDENADO'
                                ? pav.allowedLegalStatus
                                : '')
                            }
                            onChange={(e) => {
                              const val = e.target.value as EstatutoPermitido | '';
                              setPavilions((prev) =>
                                prev.map((p) =>
                                  p.pavilionId === pav.pavilionId
                                    ? {
                                        ...p,
                                        estatutoPermitido: val || undefined,
                                        allowedLegalStatus: val || 'MISTO'
                                      }
                                    : p
                                )
                              );
                            }}
                            aria-label="Estatuto penal permitido no pavilhão"
                            className="bg-[#0b192c] border border-blue-900/80 rounded-lg px-2 py-1 text-[11px] text-slate-200 cursor-pointer"
                          >
                            <option value="">Estatuto: Definir por cela</option>
                            <option value="PREVENTIVO">Estatuto: Preventivos</option>
                            <option value="CONDENADO">Estatuto: Condenados</option>
                          </select>
                        </div>
                        {assignableOfficers.length > 0 && (
                          <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-1">
                            <span className="text-[11px] text-slate-400 shrink-0">
                              Confinar Responsável neste Pavilhão (Neto):
                            </span>
                            <select
                              value={pavilionOfficerMap[pav.pavilionId] || ''}
                              onChange={(e) =>
                                setPavilionOfficerMap((prev) => ({
                                  ...prev,
                                  [pav.pavilionId]: e.target.value
                                }))
                              }
                              className="flex-1 bg-[#0b192c] border border-blue-900/70 rounded-lg px-2 py-1 text-[11px] text-slate-200 cursor-pointer"
                            >
                              <option value="">Herdar acesso do estabelecimento</option>
                              {assignableOfficers.map((u) => (
                                <option key={u.uid} value={u.uid}>
                                  {u.profile.fullName} ({u.assignments.role})
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                      </div>

                      {/* Blocos dentro do Pavilhão */}
                      <div className="space-y-2 pl-2 sm:pl-3 border-l-2 border-blue-800/60">
                        {pav.blocks.map((blk) => {
                          const blkCap = getBlockCapacity(blk);

                          return (
                            <div
                              key={blk.blockId}
                              className="bg-[#0b192c] p-2.5 rounded-xl border border-slate-800 space-y-2"
                            >
                              {/* Select Bloco (A, B ou C) + Família Delitiva / Capacidade individual */}
                              <div className="flex flex-wrap items-center gap-2">
                                <select
                                  value={blk.name}
                                  onChange={(e) =>
                                    handleBlockNameChange(pav.pavilionId, blk.blockId, e.target.value)
                                  }
                                  aria-label="Bloco"
                                  className="min-w-[120px] flex-1 bg-[#10233f] border border-blue-800/80 rounded-lg px-2.5 py-1.5 text-xs text-white cursor-pointer focus:outline-none focus:border-blue-500"
                                >
                                  <option value="">Bloco (A, B ou C)</option>
                                  <option value="Bloco A">Bloco A</option>
                                  <option value="Bloco B">Bloco B</option>
                                  <option value="Bloco C">Bloco C</option>
                                </select>

                                <select
                                  value={blk.blocoFamiliaDelitiva || resolveBlockCrimeFamily(blk)}
                                  onChange={(e) =>
                                    handleBlockFamilyChange(
                                      pav.pavilionId,
                                      blk.blockId,
                                      e.target.value as BlocoFamiliaDelitiva
                                    )
                                  }
                                  aria-label="Família delitiva do bloco"
                                  className="min-w-[160px] flex-1 bg-[#10233f] border border-blue-800/80 rounded-lg px-2 py-1.5 text-[11px] text-slate-200 cursor-pointer"
                                >
                                  {(Object.keys(BLOCO_FAMILIA_LABELS) as BlocoFamiliaDelitiva[]).map(
                                    (fam) => (
                                      <option key={fam} value={fam}>
                                        {BLOCO_FAMILIA_LABELS[fam]}
                                      </option>
                                    )
                                  )}
                                </select>

                                <span className="text-xs font-mono font-bold text-amber-300 bg-[#10233f] border border-slate-800 px-2.5 py-1.5 rounded-lg shrink-0 tabular-nums">
                                  {blkCap} v
                                </span>

                                <button
                                  type="button"
                                  onClick={() => handleAddCell(pav.pavilionId, blk.blockId)}
                                  className="bg-[#132847] hover:bg-[#1a3863] text-blue-300 border border-blue-700/60 px-2 py-1.5 rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer shrink-0"
                                >
                                  <Plus className="w-3 h-3" />
                                  <span>Cela</span>
                                </button>

                                {pav.blocks.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveBlock(pav.pavilionId, blk.blockId)}
                                    aria-label="Remover bloco"
                                    className="p-1.5 rounded-lg bg-slate-800/70 hover:bg-rose-900/60 text-slate-400 hover:text-rose-300 cursor-pointer shrink-0"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                              {assignableOfficers.length > 0 && (
                                <div className="flex flex-col sm:flex-row sm:items-center gap-1.5">
                                  <span className="text-[10px] text-slate-400 shrink-0">
                                    Confinar no Bloco (Bisneto):
                                  </span>
                                  <select
                                    value={blockOfficerMap[blk.blockId] || ''}
                                    onChange={(e) =>
                                      setBlockOfficerMap((prev) => ({
                                        ...prev,
                                        [blk.blockId]: e.target.value
                                      }))
                                    }
                                    className="flex-1 bg-[#10233f] border border-slate-700 rounded px-2 py-0.5 text-[10px] text-slate-200 cursor-pointer"
                                  >
                                    <option value="">Sem confinamento específico de bloco</option>
                                    {assignableOfficers.map((u) => (
                                      <option key={u.uid} value={u.uid}>
                                        {u.profile.fullName} ({u.assignments.role})
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              )}

                              {/* Celas individuais (Código + Segurança + Estatuto/Sexo/Idade + Capacidade própria) */}
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                {blk.cells.map((cell) => (
                                  <div
                                    key={cell.cellId}
                                    className="bg-[#10233f]/70 p-1.5 rounded-lg border border-slate-800/80 space-y-1"
                                  >
                                    <div className="flex items-center gap-1.5">
                                      <input
                                        type="text"
                                        value={cell.code}
                                        onChange={(e) =>
                                          handleCellChange(
                                            pav.pavilionId,
                                            blk.blockId,
                                            cell.cellId,
                                            'code',
                                            e.target.value
                                          )
                                        }
                                        placeholder="Cela"
                                        aria-label="Código da cela"
                                        className="flex-1 min-w-0 bg-[#0b192c] border border-blue-900/70 rounded-md px-2 py-1 text-xs text-white placeholder:text-slate-500 font-mono focus:outline-none focus:border-blue-500"
                                      />
                                      <select
                                        value={cell.securityLevel}
                                        onChange={(e) =>
                                          handleCellChange(
                                            pav.pavilionId,
                                            blk.blockId,
                                            cell.cellId,
                                            'securityLevel',
                                            e.target.value
                                          )
                                        }
                                        aria-label="Segurança da cela"
                                        className="bg-[#0b192c] border border-blue-900/70 rounded-md px-1.5 py-1 text-[10px] text-slate-300 cursor-pointer"
                                      >
                                        <option value="MEDIA">Méd</option>
                                        <option value="MAXIMA">Máx</option>
                                        <option value="MINIMA">Mín</option>
                                        <option value="DISCIPLINAR">Disc</option>
                                      </select>
                                      <input
                                        type="number"
                                        min={1}
                                        value={cell.capacity > 0 ? cell.capacity : ''}
                                        onChange={(e) =>
                                          handleCellChange(
                                            pav.pavilionId,
                                            blk.blockId,
                                            cell.cellId,
                                            'capacity',
                                            e.target.value
                                          )
                                        }
                                        placeholder="Vagas"
                                        aria-label="Vagas da cela"
                                        className="w-14 bg-[#0b192c] border border-blue-900/70 rounded-md px-1.5 py-1 text-xs text-amber-300 placeholder:text-slate-500 font-mono text-center focus:outline-none focus:border-blue-500 tabular-nums"
                                      />
                                      {blk.cells.length > 1 && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleRemoveCell(pav.pavilionId, blk.blockId, cell.cellId)
                                          }
                                          aria-label="Remover cela"
                                          className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer shrink-0"
                                        >
                                          <X className="w-3.5 h-3.5" />
                                        </button>
                                      )}
                                    </div>
                                    <div className="grid grid-cols-3 gap-1">
                                      <select
                                        value={cell.sexoPermitido || ''}
                                        onChange={(e) =>
                                          handleCellChange(
                                            pav.pavilionId,
                                            blk.blockId,
                                            cell.cellId,
                                            'sexoPermitido',
                                            e.target.value
                                          )
                                        }
                                        aria-label="Sexo permitido na cela"
                                        className="bg-[#0b192c] border border-blue-900/60 rounded px-1 py-0.5 text-[10px] text-slate-300"
                                      >
                                        <option value="">Sexo: Pav.</option>
                                        <option value="M">M</option>
                                        <option value="F">F</option>
                                      </select>
                                      <select
                                        value={cell.faixaEtaria || ''}
                                        onChange={(e) =>
                                          handleCellChange(
                                            pav.pavilionId,
                                            blk.blockId,
                                            cell.cellId,
                                            'faixaEtaria',
                                            e.target.value
                                          )
                                        }
                                        aria-label="Faixa etária da cela"
                                        className="bg-[#0b192c] border border-blue-900/60 rounded px-1 py-0.5 text-[10px] text-slate-300"
                                      >
                                        <option value="">Idade: Pav.</option>
                                        <option value="JOVEM_ADULTO_16_21">16–21</option>
                                        <option value="ADULTO_21_MAIS">21+</option>
                                      </select>
                                      <select
                                        value={cell.estatutoPermitido || ''}
                                        onChange={(e) =>
                                          handleCellChange(
                                            pav.pavilionId,
                                            blk.blockId,
                                            cell.cellId,
                                            'estatutoPermitido',
                                            e.target.value
                                          )
                                        }
                                        aria-label="Estatuto permitido na cela"
                                        className="bg-[#0b192c] border border-blue-900/60 rounded px-1 py-0.5 text-[10px] text-slate-300"
                                      >
                                        <option value="">Est.: Pav.</option>
                                        <option value="PREVENTIVO">Prev.</option>
                                        <option value="CONDENADO">Cond.</option>
                                      </select>
                                    </div>
                                    {assignableOfficers.length > 0 && (
                                      <select
                                        value={cellOfficerMap[cell.cellId] || ''}
                                        onChange={(e) =>
                                          setCellOfficerMap((prev) => ({
                                            ...prev,
                                            [cell.cellId]: e.target.value
                                          }))
                                        }
                                        aria-label="Confinar responsável nesta cela (Trineto)"
                                        className="w-full bg-[#0b192c] border border-slate-800 rounded px-1.5 py-0.5 text-[10px] text-slate-300 cursor-pointer"
                                      >
                                        <option value="">Trineto · Sem confinamento de cela</option>
                                        {assignableOfficers.map((u) => (
                                          <option key={u.uid} value={u.uid}>
                                            {u.profile.fullName} ({u.assignments.role})
                                          </option>
                                        ))}
                                      </select>
                                    )}
                                  </div>
                                ))}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={handleAddPavilion}
                className="w-full py-2 rounded-xl border border-dashed border-blue-700/70 text-blue-300 hover:bg-[#10233f] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Pavilhão</span>
              </button>
            </>
          ) : (
            /* ABA LISTA COMPACTA */
            <div className="space-y-2">
              {!selectedProvince ? (
                <div className="p-6 text-center text-xs text-slate-400 bg-[#10233f] rounded-xl">
                  Selecione a província.
                </div>
              ) : existingEstablishments.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-400 bg-[#10233f] rounded-xl">
                  Sem registos.
                </div>
              ) : (
                existingEstablishments.map((est) => {
                  const isHomologated = est.provisioningStatus === 'HOMOLOGATED';
                  return (
                    <div
                      key={est.establishmentId}
                      className={`p-3 rounded-xl border flex items-center justify-between gap-2 ${
                        isHomologated
                          ? 'bg-[#10233f] border-emerald-500/40'
                          : 'bg-[#142338] border-amber-500/50'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs sm:text-sm font-bold text-white truncate">
                            {est.name || 'Rascunho'}
                          </span>
                          <span
                            className={`text-[10px] px-2 py-0.5 rounded-full font-bold inline-flex items-center gap-1 ${
                              isHomologated
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-amber-500/20 text-amber-300'
                            }`}
                          >
                            {isHomologated ? (
                              <>
                                <CheckCircle2 className="w-3 h-3" /> HOMOLOGADO
                              </>
                            ) : (
                              <>
                                <FileEdit className="w-3 h-3" /> RASCUNHO
                              </>
                            )}
                          </span>
                        </div>
                        <div className="text-[11px] font-mono text-amber-400 mt-0.5 flex flex-wrap gap-2">
                          <span>{est.totalCapacity} vagas</span>
                          <span className="text-slate-400">· {est.genderPolicy || 'MISTO'}</span>
                          <span className="text-blue-300">· {est.pavilions?.length || 0} pav.</span>
                        </div>
                      </div>

                      {!isHomologated && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleLoadDraft(est)}
                            className="bg-[#132847] hover:bg-[#1a3863] text-blue-300 text-xs px-2.5 py-1.5 rounded-lg font-semibold cursor-pointer"
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDecreeNumber('');
                              setTargetEstForHomologation(est);
                            }}
                            className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs px-2.5 py-1.5 rounded-lg font-bold cursor-pointer"
                          >
                            Homologar
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* RODAPÉ FIXO DE AÇÃO */}
        {activeTab === 'create' && (
          <div className="bg-[#0e2038] px-3 py-2.5 sm:px-4 border-t border-blue-900/60 flex items-center justify-end gap-2 shrink-0">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSaveDraft()}
              className="flex-1 sm:flex-none bg-[#132847] hover:bg-[#1a3863] disabled:opacity-50 text-blue-200 border border-blue-700/80 px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Rascunho</span>
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => void handleOpenHomologation()}
              className="flex-1 sm:flex-none bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold px-4 py-2 rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-lg"
            >
              <FileCheck2 className="w-3.5 h-3.5" />
              <span>Homologar</span>
            </button>
          </div>
        )}

        {/* MODAL DE DESPACHO HOMOLOGATÓRIO */}
        {targetEstForHomologation && (
          <div
            onClick={(e) => {
              if (e.target === e.currentTarget) setTargetEstForHomologation(null);
            }}
            className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/90 backdrop-blur-sm"
          >
            <div className="bg-[#0b192c] text-white w-full max-w-sm rounded-2xl border border-emerald-500 shadow-2xl p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-emerald-500/30 pb-2 gap-2">
                <span className="text-xs font-bold uppercase text-emerald-400">Homologação</span>
                <div className="flex items-center gap-1.5">
                  <ModalBackButton
                    onClick={() => setTargetEstForHomologation(null)}
                    label="Voltar"
                  />
                  <button
                    type="button"
                    onClick={() => setTargetEstForHomologation(null)}
                    aria-label="Fechar homologação"
                    className="text-slate-400 hover:text-white cursor-pointer px-1"
                  >
                    ✕
                  </button>
                </div>
              </div>

              <div className="text-xs space-y-1 bg-[#10233f] p-2.5 rounded-xl">
                <div className="font-bold text-white truncate">{targetEstForHomologation.name}</div>
                <div className="text-amber-400 font-mono font-bold">
                  {targetEstForHomologation.totalCapacity} vagas
                </div>
              </div>

              <input
                type="text"
                value={decreeNumber}
                onChange={(e) => setDecreeNumber(e.target.value)}
                placeholder="N.º do Despacho Homologatório"
                aria-label="Número do Despacho Homologatório"
                className="w-full bg-[#132847] border border-emerald-500/60 rounded-xl px-3 py-2 text-xs text-white placeholder:text-slate-500 font-mono focus:outline-none"
              />

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setTargetEstForHomologation(null)}
                  className="bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-300 px-3 py-2 rounded-xl text-xs cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleConfirmHomologation()}
                  className="bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold px-4 py-2 rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{busy ? 'A homologar...' : 'Confirmar'}</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
