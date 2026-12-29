import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  BookOpen,
  Building2,
  CheckCircle2,
  FileEdit,
  Globe,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  Server,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UserCheck,
  UserX
} from 'lucide-react';
import type {
  AuditLogEvent,
  PnapCatalog,
  PnapUser,
  ProvinceId,
  ScopeInheritanceMode,
  UserRole
} from '../../types/pnap';
import {
  formatScopeBreadcrumb,
  resolveScopeEnvelope,
  resolveScopeInheritanceMode
} from '../../utils/scopePolicy';
import { PNAP_SYSTEM_DATA, PROVINCES_DATA } from '../../data/mockPnapData';
import firebaseConfig from '../../../firebase-applet-config.json';
import {
  checkApiHealth,
  checkFirestoreHealthViaApi,
  fetchAuditLogsViaApi,
  fetchCatalogsViaApi,
  getApiBaseUrl,
  revokeUserSessionsViaApi,
  updateAdminUserStatusViaApi,
  upsertAdminUserViaApi,
  upsertCatalogViaApi,
  type AdminOverviewResponse
} from '../../services/apiClient';
import { ADMIN_SECTIONS, type AdminSectionId } from '../../navigation/pnapNavigation';
import type { VerifiedAdminSession } from './AdminAuthGateModal';

interface AdminSectionViewProps {
  sectionId: AdminSectionId;
  currentUser: PnapUser;
  selectedProvinceId: ProvinceId;
  apiActive: boolean;
  verifiedSession: VerifiedAdminSession;
  overview: AdminOverviewResponse | null;
  overviewLoading: boolean;
  overviewError: string | null;
  onRefreshOverview: () => void;
  onSelectProvince: (provinceId: ProvinceId) => void;
  onOpenProvisionamento: () => void;
}

const RBAC_ROLES_INFO: Array<{
  role: UserRole;
  scope: string;
  description: string;
  accent: string;
}> = [
  {
    role: 'CENTRAL_ADMIN',
    scope: 'Nacional (21 Províncias)',
    description: 'Painel Administrativo, provisionamento, homologações, utilizadores e catálogos.',
    accent: 'text-amber-300'
  },
  {
    role: 'PROVINCIAL_COMMAND',
    scope: 'Província atribuída',
    description: 'Supervisão provincial, aprovações e auditoria da respetiva província.',
    accent: 'text-blue-300'
  },
  {
    role: 'ESTABLISHMENT_DIRECTOR',
    scope: 'Estabelecimento atribuído',
    description: 'Direção de estabelecimento e dupla aprovação de soltura.',
    accent: 'text-cyan-300'
  },
  {
    role: 'PENAL_CONTROL',
    scope: 'Estabelecimento atribuído',
    description: 'Admissões, processos judiciais, transições penais e extinções.',
    accent: 'text-emerald-300'
  },
  {
    role: 'REHABILITATION',
    scope: 'Estabelecimento atribuído',
    description: 'Avaliação psicossocial, conduta, risco e compatibilidade de alojamento.',
    accent: 'text-teal-300'
  },
  {
    role: 'HEALTH_SPECIALIST',
    scope: 'Isolado (Sigilo Clínico)',
    description: 'Acesso exclusivo a prontuários clínicos (health_records) e triagem sanitária.',
    accent: 'text-rose-300'
  },
  {
    role: 'GATE_SECURITY',
    scope: 'Estabelecimento atribuído',
    description: 'Portaria, visitantes, check-in/out e movimentações com escolta.',
    accent: 'text-indigo-300'
  },
  {
    role: 'OPERATIONAL_OFFICER',
    scope: 'Estabelecimento atribuído',
    description: 'Operação diária de unidade e registos operacionais autorizados.',
    accent: 'text-slate-200'
  },
  {
    role: 'AUDITOR_INSPECTOR',
    scope: 'Global ou Provincial (Leitura)',
    description: 'Inspeção e leitura de auditoria sem mutação operacional ou acesso clínico.',
    accent: 'text-purple-300'
  }
];

export const AdminSectionView: React.FC<AdminSectionViewProps> = ({
  sectionId,
  currentUser,
  selectedProvinceId,
  apiActive,
  verifiedSession,
  overview,
  overviewLoading,
  overviewError,
  onRefreshOverview,
  onSelectProvince,
  onOpenProvisionamento
}) => {
  const [catalogs, setCatalogs] = useState<PnapCatalog[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEvent[]>([]);
  const [auditFilter, setAuditFilter] = useState<'ALL' | AuditLogEvent['jurisdictionStatus']>('ALL');
  const [actionNotice, setActionNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busyAction, setBusyAction] = useState(false);

  // Estado do formulário de Utilizadores
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserUid, setNewUserUid] = useState('');
  const [newUserName, setNewUserName] = useState('');
  const [newUserRank, setNewUserRank] = useState('Oficial Prisional');
  const [newUserBadge, setNewUserBadge] = useState('');
  const [newUserRole, setNewUserRole] = useState<UserRole>('OPERATIONAL_OFFICER');
  const [newUserProvince, setNewUserProvince] = useState<string>(selectedProvinceId);
  const [newUserEstId, setNewUserEstId] = useState('');
  const [newUserPavilionIds, setNewUserPavilionIds] = useState<string[]>([]);
  const [newUserBlockIds, setNewUserBlockIds] = useState<string[]>([]);
  const [newUserCellIds, setNewUserCellIds] = useState<string[]>([]);
  const [newUserInheritanceMode, setNewUserInheritanceMode] =
    useState<ScopeInheritanceMode>('INHERIT_NEW_CHILDREN');

  // Estado do formulário de Catálogos
  const [newCatalogId, setNewCatalogId] = useState('CRIMES_DEFAULT');
  const [newCatalogCategory, setNewCatalogCategory] = useState<PnapCatalog['category']>('CRIMES');
  const [newItemCode, setNewItemCode] = useState('');
  const [newItemLabel, setNewItemLabel] = useState('');

  // Estado de Integrações / Diagnóstico
  const [apiHealth, setApiHealth] = useState<{
    checked: boolean;
    ok: boolean;
    firebaseAdmin?: boolean;
    gemini?: boolean;
    timestamp?: string;
    error?: string;
  }>({ checked: false, ok: false });
  const [firestoreProbe, setFirestoreProbe] = useState<{
    checked: boolean;
    connected: boolean;
    collectionsCount?: number;
    error?: string;
  }>({ checked: false, connected: false });

  useEffect(() => {
    setActionNotice(null);
    if (!apiActive) return;
    let cancelled = false;
    if (sectionId === 'auditoria_historico' || sectionId === 'seguranca_sessoes') {
      fetchAuditLogsViaApi()
        .then((res) => {
          if (!cancelled) setAuditLogs(res.logs);
        })
        .catch((err) => {
          if (cancelled) return;
          setAuditLogs([]);
          setActionNotice({
            type: 'err',
            text:
              err instanceof Error ? err.message : 'Falha ao carregar registos de auditoria.'
          });
        });
    } else if (sectionId === 'catalogos_institucionais') {
      fetchCatalogsViaApi()
        .then((res) => {
          if (!cancelled) setCatalogs(res.catalogs);
        })
        .catch((err) => {
          if (cancelled) return;
          setCatalogs([]);
          setActionNotice({
            type: 'err',
            text:
              err instanceof Error ? err.message : 'Falha ao carregar catálogos institucionais.'
          });
        });
    } else if (sectionId === 'integracoes') {
      checkApiHealth()
        .then((res) => {
          if (cancelled) return;
          setApiHealth({
            checked: true,
            ok: res.status === 'ok',
            firebaseAdmin: res.configured?.firebaseAdmin,
            gemini: res.configured?.gemini,
            timestamp: res.timestamp
          });
        })
        .catch((err) => {
          if (cancelled) return;
          setApiHealth({
            checked: true,
            ok: false,
            error: err instanceof Error ? err.message : 'API inacessível'
          });
        });
    }
    return () => {
      cancelled = true;
    };
  }, [apiActive, sectionId]);

  const meta = ADMIN_SECTIONS.find((s) => s.id === sectionId);
  const allProvinces = Object.values(PROVINCES_DATA);
  const realEstablishments = overview?.establishments ?? [];
  const provinceEstablishments = realEstablishments.filter((e) => e.provinceId === selectedProvinceId);
  const realAuditLogs = auditLogs.length > 0 ? auditLogs : overview?.recentAuditLogs ?? [];

  const renderSectionHeader = () => (
    <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-blue-900/60">
      <div>
        <div className="text-[10px] font-bold uppercase tracking-wider text-amber-400">
          Painel Administrativo · Governação Nacional
        </div>
        <h2 className="text-base sm:text-lg font-bold text-white mt-0.5">{meta?.label}</h2>
        <p className="text-xs text-slate-400 mt-0.5">{meta?.subtitle}</p>
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onRefreshOverview}
          disabled={overviewLoading}
          className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-[#10233f] hover:bg-[#173056] text-slate-200 border border-blue-800/70 cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3 h-3 ${overviewLoading ? 'animate-spin' : ''}`} />
          <span>Atualizar</span>
        </button>
      </div>
    </div>
  );

  const renderFeedbackBanner = () => (
    <>
      {overviewError && (
        <div className="bg-amber-950/60 border border-amber-600/50 text-amber-200 rounded-xl px-3 py-2 text-xs flex items-start gap-2">
          <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <span>{overviewError}</span>
        </div>
      )}
      {actionNotice && (
        <div
          className={`rounded-xl px-3 py-2 text-xs flex items-start gap-2 border ${
            actionNotice.type === 'ok'
              ? 'bg-emerald-950/60 border-emerald-700/60 text-emerald-200'
              : 'bg-rose-950/70 border-rose-700/70 text-rose-200'
          }`}
        >
          {actionNotice.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          )}
          <span>{actionNotice.text}</span>
        </div>
      )}
    </>
  );

  // 1. VISÃO NACIONAL (Indicadores Reais ou "—", Zero valores de demonstração)
  if (sectionId === 'visao_nacional') {
    const m = overview?.metrics;
    const provDisplay = m ? `${m.provincesConfigured} / ${m.totalProvinces}` : '—';
    const estDisplay = m ? m.establishmentsCount.toLocaleString() : '—';
    const inmatesDisplay = m ? m.activeInmates.toLocaleString() : '—';
    const occupancyDisplay =
      m && m.occupancyRate !== null ? `${m.occupancyRate}%` : '—';

    return (
      <div className="space-y-4">
        {renderSectionHeader()}
        {renderFeedbackBanner()}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="bg-[#10233f] p-3.5 rounded-xl border border-blue-900/50">
            <span className="text-[10px] text-slate-400 block uppercase tracking-wider">
              Províncias
            </span>
            <strong className="text-lg sm:text-xl font-black text-white mt-0.5 block">
              {provDisplay}
            </strong>
          </div>
          <div className="bg-[#10233f] p-3.5 rounded-xl border border-blue-900/50">
            <span className="text-[10px] text-slate-400 block uppercase tracking-wider">
              Estabelecimentos
            </span>
            <strong className="text-lg sm:text-xl font-black text-blue-300 mt-0.5 block">
              {estDisplay}
            </strong>
          </div>
          <div className="bg-[#10233f] p-3.5 rounded-xl border border-blue-900/50">
            <span className="text-[10px] text-slate-400 block uppercase tracking-wider">
              Reclusos
            </span>
            <strong className="text-lg sm:text-xl font-black text-white mt-0.5 block">
              {inmatesDisplay}
            </strong>
          </div>
          <div className="bg-[#10233f] p-3.5 rounded-xl border border-blue-900/50">
            <span className="text-[10px] text-slate-400 block uppercase tracking-wider">
              Ocupação
            </span>
            <strong className="text-lg sm:text-xl font-black text-emerald-400 mt-0.5 block">
              {occupancyDisplay}
            </strong>
          </div>
        </div>

        <div className="bg-[#10233f] p-3.5 rounded-xl border border-blue-900/50 space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="text-xs font-bold text-white flex items-center gap-2">
              <Activity className="w-3.5 h-3.5 text-amber-400" />
              <span>Actividade recente</span>
            </div>
            <span className="text-[10px] text-slate-400">
              Registos e alterações institucionais reais
            </span>
          </div>

          {!overview || overview.recentAuditLogs.length === 0 ? (
            <div className="p-3 rounded-lg bg-[#081220] border border-slate-800 text-xs text-slate-400">
              Sem registos institucionais carregados nesta sessão. Os indicadores são alimentados
              exclusivamente por dados reais da API/Firestore.
            </div>
          ) : (
            <div className="space-y-1.5">
              {overview.recentAuditLogs.slice(0, 6).map((log) => (
                <div
                  key={log.eventId}
                  className="bg-[#081220] border border-slate-800/80 rounded-lg px-3 py-2 text-xs flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <span className="font-mono text-[11px] text-blue-300 font-semibold">
                      {log.action}
                    </span>
                    <div className="text-slate-300 truncate">{log.details}</div>
                  </div>
                  <span className="text-[10px] text-slate-500 shrink-0">{log.timestamp}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-[#10233f] p-3 rounded-xl border border-blue-900/40 text-xs text-slate-300 flex items-center gap-2">
          <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span>
            Segregação institucional: o perfil <strong>CENTRAL_ADMIN</strong> gere estruturas,
            contas e governação, sem acesso ao prontuário clínico (exclusivo a{' '}
            <strong>HEALTH_SPECIALIST</strong>).
          </span>
        </div>
      </div>
    );
  }

  // 2. ESTRUTURA PRISIONAL
  if (sectionId === 'estrutura_prisional') {
    return (
      <div className="space-y-4">
        {renderSectionHeader()}
        {renderFeedbackBanner()}

        <div className="bg-[#10233f] p-3.5 rounded-xl border border-blue-700/50 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="text-xs font-bold text-white flex items-center gap-2">
              <Building2 className="w-4 h-4 text-amber-400" />
              <span>
                Estrutura Prisional ·{' '}
                {PROVINCES_DATA[selectedProvinceId]?.name || selectedProvinceId.toUpperCase()}
              </span>
            </div>
            <div className="text-[11px] text-slate-400">
              Províncias, estabelecimentos, pavilhões, blocos, celas e capacidades instaladas
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenProvisionamento}
            className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold px-3.5 py-2 rounded-xl text-xs flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Gerir & Provisionar Estrutura</span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-1.5">
          {allProvinces.map((prov) => {
            const isSelected = prov.id === selectedProvinceId;
            return (
              <button
                key={prov.id}
                type="button"
                onClick={() => onSelectProvince(prov.id)}
                className={`px-2 py-1.5 rounded-lg border text-left text-[11px] transition-all cursor-pointer truncate ${
                  isSelected
                    ? 'bg-amber-500/20 border-amber-500/60 text-amber-200 font-bold'
                    : 'bg-[#10233f] border-blue-900/40 text-slate-300 hover:text-white'
                }`}
              >
                {prov.name}
              </button>
            );
          })}
        </div>

        <div className="space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Estabelecimentos reais em {PROVINCES_DATA[selectedProvinceId]?.name} ({provinceEstablishments.length})
          </div>
          {provinceEstablishments.length === 0 ? (
            <div className="p-4 rounded-xl bg-[#081220] border border-blue-950 text-xs text-slate-400">
              Nenhum estabelecimento registado no Firestore para esta província ou aguardando ligação à API.
            </div>
          ) : (
            provinceEstablishments.map((est) => {
              const isHomologated = est.provisioningStatus === 'HOMOLOGATED';
              return (
                <div
                  key={est.establishmentId}
                  className="bg-[#10233f] p-3 rounded-xl border border-blue-900/50 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-white truncate">{est.name}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      {est.activeInmatesCount} / {est.totalCapacity} vagas · {est.type} ·{' '}
                      {(est.pavilions || []).length} pavilhões
                    </div>
                  </div>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full inline-flex items-center gap-1 shrink-0 ${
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
              );
            })
          )}
        </div>
      </div>
    );
  }

  // 3. UTILIZADORES
  if (sectionId === 'utilizadores') {
    const usersList = overview?.users ?? [];
    const provinceEstOptions = realEstablishments.filter(
      (e) => e.provinceId === newUserProvince
    );
    const selectedEstObj = provinceEstOptions.find(
      (e) => e.establishmentId === newUserEstId
    );
    const availablePavilions = selectedEstObj?.pavilions ?? [];
    const availableBlocks = availablePavilions
      .filter(
        (pav) =>
          newUserPavilionIds.length === 0 || newUserPavilionIds.includes(pav.pavilionId)
      )
      .flatMap((pav) =>
        (pav.blocks || []).map((blk) => ({
          ...blk,
          pavilionName: pav.name,
          pavilionId: pav.pavilionId
        }))
      );
    const availableCells = availableBlocks
      .filter(
        (blk) =>
          newUserBlockIds.length === 0 || newUserBlockIds.includes(blk.blockId)
      )
      .flatMap((blk) =>
        (blk.cells || []).map((cel) => ({
          ...cel,
          blockName: blk.name,
          pavilionName: blk.pavilionName
        }))
      );

    const toggleIdInList = (
      current: string[],
      id: string,
      setter: React.Dispatch<React.SetStateAction<string[]>>
    ) => {
      setter(current.includes(id) ? current.filter((x) => x !== id) : [...current, id]);
    };

    const resetUserForm = () => {
      setNewUserName('');
      setNewUserEmail('');
      setNewUserUid('');
      setNewUserBadge('');
      setNewUserEstId('');
      setNewUserPavilionIds([]);
      setNewUserBlockIds([]);
      setNewUserCellIds([]);
      setNewUserInheritanceMode('INHERIT_NEW_CHILDREN');
    };

    const handleEditExistingUser = (target: PnapUser) => {
      setNewUserUid(target.uid);
      setNewUserName(target.profile.fullName);
      setNewUserEmail(target.profile.email);
      setNewUserRank(target.profile.rank || 'Oficial Prisional');
      setNewUserBadge(target.profile.badgeNumber || 'PNAP-CIP');
      setNewUserRole(target.assignments.role);
      setNewUserProvince(target.assignments.assignedProvinceId);
      setNewUserEstId(target.assignments.assignedEstablishmentId || '');
      setNewUserPavilionIds(target.assignments.assignedPavilionIds || []);
      setNewUserBlockIds(target.assignments.assignedBlockIds || []);
      setNewUserCellIds(target.assignments.assignedCellIds || []);
      setNewUserInheritanceMode(resolveScopeInheritanceMode(target.assignments));
      setActionNotice({
        type: 'ok',
        text: `Modo edição ativo para ${target.profile.fullName}. Ajuste a hierarquia e guarde.`
      });
    };

    const handleCreateUser = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!apiActive) {
        setActionNotice({
          type: 'err',
          text: 'Ligue a API oficial do PNAP para criar ou associar contas em pnap_users.'
        });
        return;
      }
      setBusyAction(true);
      setActionNotice(null);
      const hasSubNodes =
        newUserPavilionIds.length > 0 ||
        newUserBlockIds.length > 0 ||
        newUserCellIds.length > 0;
      const effectiveInheritance: ScopeInheritanceMode = hasSubNodes
        ? newUserInheritanceMode
        : 'INHERIT_NEW_CHILDREN';
      try {
        const res = await upsertAdminUserViaApi({
          uid: newUserUid.trim() || undefined,
          fullName: newUserName.trim(),
          email: newUserEmail.trim(),
          rank: newUserRank.trim(),
          badgeNumber: newUserBadge.trim() || 'PNAP-CIP',
          role: newUserRole,
          assignedProvinceId: newUserProvince,
          assignedEstablishmentId:
            newUserProvince === 'all' ? undefined : newUserEstId.trim() || undefined,
          assignedPavilionIds:
            newUserProvince !== 'all' && newUserEstId.trim() ? newUserPavilionIds : [],
          assignedBlockIds:
            newUserProvince !== 'all' && newUserEstId.trim() ? newUserBlockIds : [],
          assignedCellIds:
            newUserProvince !== 'all' && newUserEstId.trim() ? newUserCellIds : [],
          scopeInheritanceMode: effectiveInheritance
        });
        setActionNotice({
          type: 'ok',
          text: `Conta ${res.user.profile.fullName} (${res.user.assignments.role}) gravada com isolamento hierárquico.`
        });
        resetUserForm();
        onRefreshOverview();
      } catch (err) {
        setActionNotice({
          type: 'err',
          text: err instanceof Error ? err.message : 'Falha ao gravar utilizador.'
        });
      } finally {
        setBusyAction(false);
      }
    };

    const handleToggleUserStatus = async (target: PnapUser) => {
      if (!apiActive) return;
      const nextStatus = target.profile.status === 'active' ? 'suspended' : 'active';
      setBusyAction(true);
      setActionNotice(null);
      try {
        await updateAdminUserStatusViaApi(target.uid, nextStatus);
        setActionNotice({
          type: 'ok',
          text: `Conta ${target.profile.email} alterada para ${nextStatus}.`
        });
        onRefreshOverview();
      } catch (err) {
        setActionNotice({
          type: 'err',
          text: err instanceof Error ? err.message : 'Erro ao atualizar estado da conta.'
        });
      } finally {
        setBusyAction(false);
      }
    };

    return (
      <div className="space-y-4">
        {renderSectionHeader()}
        {renderFeedbackBanner()}

        <form
          onSubmit={handleCreateUser}
          className="bg-[#10233f] p-3.5 rounded-xl border border-blue-900/60 space-y-3 text-xs"
        >
          <div className="font-bold text-white flex items-center gap-1.5">
            <Plus className="w-3.5 h-3.5 text-amber-400" />
            <span>Associar / Provisionar Utilizador Oficial</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            <input
              type="text"
              required
              value={newUserName}
              onChange={(e) => setNewUserName(e.target.value)}
              placeholder="Nome completo do funcionário"
              className="bg-[#081220] border border-slate-700 rounded-lg px-2.5 py-2 text-white placeholder:text-slate-500"
            />
            <input
              type="email"
              required
              value={newUserEmail}
              onChange={(e) => setNewUserEmail(e.target.value)}
              placeholder="E-mail Google institucional"
              className="bg-[#081220] border border-slate-700 rounded-lg px-2.5 py-2 text-white placeholder:text-slate-500"
            />
            <input
              type="text"
              value={newUserUid}
              onChange={(e) => setNewUserUid(e.target.value)}
              placeholder="UID Firebase (opcional se já existir)"
              className="bg-[#081220] border border-slate-700 rounded-lg px-2.5 py-2 text-white placeholder:text-slate-500 font-mono"
            />
            <select
              value={newUserRole}
              onChange={(e) => setNewUserRole(e.target.value as UserRole)}
              className="bg-[#081220] border border-slate-700 rounded-lg px-2.5 py-2 text-white"
            >
              {RBAC_ROLES_INFO.map((r) => (
                <option key={r.role} value={r.role}>
                  {r.role}
                </option>
              ))}
            </select>
            <select
              value={newUserProvince}
              onChange={(e) => {
                setNewUserProvince(e.target.value);
                setNewUserEstId('');
                setNewUserPavilionIds([]);
                setNewUserBlockIds([]);
                setNewUserCellIds([]);
              }}
              className="bg-[#081220] border border-slate-700 rounded-lg px-2.5 py-2 text-white"
            >
              <option value="all">Avô · Nacional (CENTRAL_ADMIN / AUDITOR)</option>
              {allProvinces.map((p) => (
                <option key={p.id} value={p.id}>
                  Pai · {p.name}
                </option>
              ))}
            </select>
            {newUserProvince !== 'all' ? (
              <select
                value={newUserEstId}
                onChange={(e) => {
                  setNewUserEstId(e.target.value);
                  setNewUserPavilionIds([]);
                  setNewUserBlockIds([]);
                  setNewUserCellIds([]);
                }}
                className="bg-[#081220] border border-slate-700 rounded-lg px-2.5 py-2 text-white"
              >
                <option value="">Filho · Toda a Província (Comando / Geral)</option>
                {provinceEstOptions.map((est) => (
                  <option key={est.establishmentId} value={est.establishmentId}>
                    Filho · {est.name}
                  </option>
                ))}
              </select>
            ) : (
              <div className="bg-[#081220] border border-slate-800 rounded-lg px-2.5 py-2 text-slate-400">
                Jurisdição Nacional (21 Províncias)
              </div>
            )}
          </div>

          {newUserProvince !== 'all' && newUserEstId && (
            <div className="p-3 rounded-lg bg-[#081220] border border-blue-900/50 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-200">
                  Confinamento Sub-Estabelecimento (Neto → Bisneto → Trineto)
                </span>
                <select
                  value={newUserInheritanceMode}
                  onChange={(e) =>
                    setNewUserInheritanceMode(e.target.value as ScopeInheritanceMode)
                  }
                  className="bg-[#10233f] border border-slate-700 rounded-md px-2 py-1 text-[11px] text-slate-200"
                >
                  <option value="EXPLICIT_ONLY">
                    Estruturas futuras isoladas (só vê o selecionado)
                  </option>
                  <option value="INHERIT_NEW_CHILDREN">
                    Herdar novos filhos criados dentro do nível selecionado
                  </option>
                </select>
              </div>

              {availablePavilions.length > 0 && (
                <div className="space-y-1">
                  <div className="text-[11px] text-slate-400">
                    Neto · Pavilhões específicos (deixe vazio para ver todo o estabelecimento):
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {availablePavilions.map((pav) => {
                      const active = newUserPavilionIds.includes(pav.pavilionId);
                      return (
                        <button
                          key={pav.pavilionId}
                          type="button"
                          onClick={() => {
                            toggleIdInList(newUserPavilionIds, pav.pavilionId, setNewUserPavilionIds);
                            setNewUserBlockIds([]);
                            setNewUserCellIds([]);
                          }}
                          className={`px-2 py-1 rounded text-[11px] border cursor-pointer transition-colors ${
                            active
                              ? 'bg-amber-500/20 border-amber-500/70 text-amber-200 font-semibold'
                              : 'bg-[#10233f] border-slate-700 text-slate-300 hover:border-slate-500'
                          }`}
                        >
                          {pav.name || pav.pavilionId}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {availableBlocks.length > 0 && (
                <div className="space-y-1">
                  <div className="text-[11px] text-slate-400">
                    Bisneto · Blocos específicos (opcional):
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {availableBlocks.map((blk) => {
                      const active = newUserBlockIds.includes(blk.blockId);
                      return (
                        <button
                          key={blk.blockId}
                          type="button"
                          onClick={() => {
                            toggleIdInList(newUserBlockIds, blk.blockId, setNewUserBlockIds);
                            setNewUserCellIds([]);
                          }}
                          className={`px-2 py-1 rounded text-[11px] border cursor-pointer transition-colors ${
                            active
                              ? 'bg-blue-500/20 border-blue-500/70 text-blue-200 font-semibold'
                              : 'bg-[#10233f] border-slate-700 text-slate-300 hover:border-slate-500'
                          }`}
                        >
                          {blk.pavilionName ? `${blk.pavilionName} · ` : ''}
                          {blk.name || blk.blockId}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {availableCells.length > 0 && (
                <div className="space-y-1">
                  <div className="text-[11px] text-slate-400">
                    Trineto · Celas específicas (opcional):
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {availableCells.map((cel) => {
                      const active = newUserCellIds.includes(cel.cellId);
                      return (
                        <button
                          key={cel.cellId}
                          type="button"
                          onClick={() =>
                            toggleIdInList(newUserCellIds, cel.cellId, setNewUserCellIds)
                          }
                          className={`px-2 py-1 rounded text-[11px] border font-mono cursor-pointer transition-colors ${
                            active
                              ? 'bg-emerald-500/20 border-emerald-500/70 text-emerald-200 font-semibold'
                              : 'bg-[#10233f] border-slate-700 text-slate-300 hover:border-slate-500'
                          }`}
                        >
                          {cel.code || cel.cellId}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-2">
              <input
                type="text"
                value={newUserRank}
                onChange={(e) => setNewUserRank(e.target.value)}
                placeholder="Patente / Cargo"
                className="bg-[#081220] border border-slate-700 rounded-lg px-2.5 py-1.5 text-white w-44"
              />
              <input
                type="text"
                value={newUserBadge}
                onChange={(e) => setNewUserBadge(e.target.value)}
                placeholder="CIP / Cédula"
                className="bg-[#081220] border border-slate-700 rounded-lg px-2.5 py-1.5 text-white w-32"
              />
            </div>
            <div className="flex items-center gap-2">
              {newUserUid && (
                <button
                  type="button"
                  onClick={resetUserForm}
                  className="bg-slate-800 hover:bg-slate-700 text-slate-300 px-3 py-1.5 rounded-lg cursor-pointer"
                >
                  Limpar
                </button>
              )}
              <button
                type="submit"
                disabled={busyAction}
                className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold px-4 py-1.5 rounded-lg cursor-pointer disabled:opacity-50"
              >
                {busyAction ? 'A gravar...' : 'Guardar Conta PNAP'}
              </button>
            </div>
          </div>
        </form>

        <div className="space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Contas registadas em pnap_users ({usersList.length})
          </div>
          {usersList.length === 0 ? (
            <div className="p-4 rounded-xl bg-[#081220] border border-blue-950 text-xs text-slate-400">
              Nenhuma conta carregada da API/Firestore.
            </div>
          ) : (
            usersList.map((u) => {
              const active = u.profile?.status === 'active';
              const env = resolveScopeEnvelope(u);
              const matchedEst = realEstablishments.find(
                (e) => e.establishmentId === u.assignments.assignedEstablishmentId
              );
              const provLabel =
                u.assignments.assignedProvinceId === 'all'
                  ? 'Angola'
                  : PROVINCES_DATA[u.assignments.assignedProvinceId as ProvinceId]?.name ||
                    u.assignments.assignedProvinceId;
              const breadcrumb = formatScopeBreadcrumb(u, provLabel, matchedEst);
              return (
                <div
                  key={u.uid}
                  className="bg-[#10233f] p-3 rounded-xl border border-blue-900/50 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="font-bold text-white truncate">
                      {u.profile?.fullName || u.uid}{' '}
                      <span className="text-[11px] font-mono text-amber-300 ml-1">
                        {u.assignments.role}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">
                      {u.profile?.email} · {env.levelLabel} · {breadcrumb}
                    </div>
                    <div className="text-[11px] text-slate-500 tabular-nums">
                      {u.pinStatus?.hasPinConfigured
                        ? `PIN operacional ativo (${u.pinStatus.pinLength || 6} dígitos)`
                        : 'Aguarda 1.º login Google + definição de PIN'}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-[11px] font-semibold ${
                        active ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {active ? 'Ativo' : 'Suspenso'}
                    </span>
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => handleEditExistingUser(u)}
                      className="px-2.5 py-1 rounded-lg bg-[#081220] hover:bg-slate-800 text-blue-300 border border-blue-900/60 text-[11px] cursor-pointer"
                    >
                      Editar Escopo
                    </button>
                    {u.uid !== currentUser.uid && (
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() => handleToggleUserStatus(u)}
                        className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-[11px] flex items-center gap-1 cursor-pointer disabled:opacity-40"
                      >
                        {active ? (
                          <>
                            <UserX className="w-3 h-3 text-rose-400" />
                            <span>Suspender</span>
                          </>
                        ) : (
                          <>
                            <UserCheck className="w-3 h-3 text-emerald-400" />
                            <span>Reactivar</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    );
  }

  // 4. FUNÇÕES E PERMISSÕES
  if (sectionId === 'funcoes_permissoes') {
    return (
      <div className="space-y-3">
        {renderSectionHeader()}
        <div className="space-y-2 text-xs">
          {RBAC_ROLES_INFO.map((item) => (
            <div
              key={item.role}
              className="bg-[#10233f] p-3 rounded-xl border border-blue-900/40 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5"
            >
              <div>
                <strong className={item.accent}>{item.role}</strong>
                <div className="text-[11px] text-slate-400">{item.scope}</div>
              </div>
              <span className="text-slate-300 sm:text-right max-w-md">{item.description}</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // 5. HOMOLOGAÇÕES
  if (sectionId === 'homologacoes') {
    const drafts = realEstablishments.filter((e) => e.provisioningStatus !== 'HOMOLOGATED');
    const homologated = realEstablishments.filter((e) => e.provisioningStatus === 'HOMOLOGATED');

    return (
      <div className="space-y-4">
        {renderSectionHeader()}
        {renderFeedbackBanner()}

        <div className="bg-[#10233f] p-3.5 rounded-xl border border-amber-500/35 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs">
            <div className="font-bold text-white">Despachos Centrais de Homologação</div>
            <div className="text-[11px] text-slate-400">
              Pendentes: {overview ? drafts.length : '—'} · Homologados:{' '}
              {overview ? homologated.length : '—'}
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenProvisionamento}
            className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold px-3.5 py-2 rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Homologar Estruturas</span>
          </button>
        </div>

        <div className="space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Rascunhos pendentes de despacho ({drafts.length})
          </div>
          {drafts.length === 0 ? (
            <div className="p-4 rounded-xl bg-[#081220] border border-blue-950 text-xs text-slate-400">
              Nenhuma estrutura pendente de homologação carregada.
            </div>
          ) : (
            drafts.map((est) => (
              <div
                key={est.establishmentId}
                className="bg-[#10233f] p-3 rounded-xl border border-amber-500/40 flex items-center justify-between gap-2 text-xs"
              >
                <div>
                  <div className="font-bold text-white">{est.name}</div>
                  <div className="text-[11px] text-slate-400">
                    {est.provinceId.toUpperCase()} · {est.totalCapacity} vagas declaradas
                  </div>
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300">
                  DRAFT
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  // 6. CATÁLOGOS INSTITUCIONAIS
  if (sectionId === 'catalogos_institucionais') {
    const handleAddCatalogItem = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!apiActive || !newItemCode.trim() || !newItemLabel.trim()) return;
      setBusyAction(true);
      setActionNotice(null);
      try {
        const existingCat = catalogs.find((c) => c.catalogId === newCatalogId.trim());
        const nextItems = [
          ...(existingCat?.items || []),
          { code: newItemCode.trim().toUpperCase(), label: newItemLabel.trim(), active: true }
        ];
        const res = await upsertCatalogViaApi(newCatalogId.trim(), {
          category: newCatalogCategory,
          items: nextItems
        });
        setCatalogs((prev) => {
          const rest = prev.filter((c) => c.catalogId !== res.catalog.catalogId);
          return [res.catalog, ...rest];
        });
        setNewItemCode('');
        setNewItemLabel('');
        setActionNotice({ type: 'ok', text: `Catálogo ${res.catalog.catalogId} atualizado.` });
      } catch (err) {
        setActionNotice({
          type: 'err',
          text: err instanceof Error ? err.message : 'Erro ao atualizar catálogo.'
        });
      } finally {
        setBusyAction(false);
      }
    };

    return (
      <div className="space-y-4">
        {renderSectionHeader()}
        {renderFeedbackBanner()}

        <form
          onSubmit={handleAddCatalogItem}
          className="bg-[#10233f] p-3.5 rounded-xl border border-blue-900/50 space-y-2.5 text-xs"
        >
          <div className="font-bold text-white flex items-center gap-1.5">
            <BookOpen className="w-3.5 h-3.5 text-amber-400" />
            <span>Adicionar Parâmetro ao Catálogo</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input
              type="text"
              value={newCatalogId}
              onChange={(e) => setNewCatalogId(e.target.value)}
              placeholder="ID do Catálogo"
              className="bg-[#081220] border border-slate-700 rounded-lg px-2.5 py-2 text-white font-mono"
            />
            <select
              value={newCatalogCategory}
              onChange={(e) => setNewCatalogCategory(e.target.value as PnapCatalog['category'])}
              className="bg-[#081220] border border-slate-700 rounded-lg px-2.5 py-2 text-white"
            >
              <option value="CRIMES">CRIMES</option>
              <option value="INCIDENTS">INCIDENTS</option>
              <option value="EXIT_REASONS">EXIT_REASONS</option>
              <option value="ESCORT_PROTOCOLS">ESCORT_PROTOCOLS</option>
              <option value="REHAB_PROGRAMS">REHAB_PROGRAMS</option>
            </select>
            <input
              type="text"
              value={newItemCode}
              onChange={(e) => setNewItemCode(e.target.value)}
              placeholder="Código (ex: ART_401)"
              className="bg-[#081220] border border-slate-700 rounded-lg px-2.5 py-2 text-white font-mono"
            />
            <input
              type="text"
              value={newItemLabel}
              onChange={(e) => setNewItemLabel(e.target.value)}
              placeholder="Designação oficial"
              className="bg-[#081220] border border-slate-700 rounded-lg px-2.5 py-2 text-white"
            />
          </div>
          <button
            type="submit"
            disabled={busyAction || !apiActive}
            className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold px-3.5 py-1.5 rounded-lg cursor-pointer disabled:opacity-40"
          >
            Gravar Item no Catálogo
          </button>
        </form>

        {catalogs.length === 0 ? (
          <div className="p-4 rounded-xl bg-[#081220] border border-blue-950 text-xs text-slate-400">
            Nenhum catálogo dinâmico carregado do Firestore neste momento.
          </div>
        ) : (
          <div className="space-y-2">
            {catalogs.map((cat) => (
              <div
                key={cat.catalogId}
                className="bg-[#10233f] p-3 rounded-xl border border-blue-900/50 text-xs space-y-1.5"
              >
                <div className="flex items-center justify-between">
                  <strong className="text-white">
                    {cat.category} · <span className="font-mono text-amber-300">{cat.catalogId}</span>
                  </strong>
                  <span className="text-blue-300 font-mono">{cat.items.length} itens</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {cat.items.slice(0, 12).map((it) => (
                    <span
                      key={it.code}
                      className="px-2 py-0.5 rounded bg-[#081220] border border-slate-800 text-[10px] text-slate-300"
                    >
                      {it.code}: {it.label}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // 7. AUDITORIA E HISTÓRICO
  if (sectionId === 'auditoria_historico') {
    const filteredLogs =
      auditFilter === 'ALL'
        ? realAuditLogs
        : realAuditLogs.filter((l) => l.jurisdictionStatus === auditFilter);

    return (
      <div className="space-y-3">
        {renderSectionHeader()}

        <div className="flex flex-wrap gap-1.5 text-[11px]">
          {(['ALL', 'AUTHORIZED', 'CROSS_PROVINCE_QUERY', 'BLOCKED_ATTEMPT'] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setAuditFilter(f)}
              className={`px-2.5 py-1 rounded-lg border font-semibold cursor-pointer ${
                auditFilter === f
                  ? 'bg-amber-500/20 text-amber-200 border-amber-500/50'
                  : 'bg-[#10233f] text-slate-300 border-blue-900/40'
              }`}
            >
              {f}
            </button>
          ))}
        </div>

        <div className="space-y-2">
          {filteredLogs.length === 0 ? (
            <div className="p-4 rounded-xl bg-[#081220] border border-blue-950 text-xs text-slate-400">
              Nenhum evento de auditoria carregado para este filtro.
            </div>
          ) : (
            filteredLogs.map((log) => (
              <div
                key={log.eventId}
                className="bg-[#10233f] p-3 rounded-xl border border-blue-900/40 text-xs"
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="font-mono text-blue-300 font-semibold truncate">{log.action}</span>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded shrink-0 ${
                      log.jurisdictionStatus === 'BLOCKED_ATTEMPT'
                        ? 'bg-rose-950 text-rose-300 border border-rose-800'
                        : log.jurisdictionStatus === 'CROSS_PROVINCE_QUERY'
                        ? 'bg-purple-950 text-purple-300 border border-purple-800'
                        : 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                    }`}
                  >
                    {log.jurisdictionStatus}
                  </span>
                </div>
                <div className="text-white font-medium">{log.details}</div>
                <div className="text-[10px] text-slate-400 mt-1 flex flex-wrap items-center justify-between gap-1">
                  <span>
                    {log.userName} ({log.userRole}) · IP: {log.ipAddress}
                  </span>
                  <span>{log.timestamp}</span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  // 8. SEGURANÇA E SESSÕES
  if (sectionId === 'seguranca_sessoes') {
    const blockedAttempts = realAuditLogs.filter((l) => l.jurisdictionStatus === 'BLOCKED_ATTEMPT');
    const adminsList = overview?.admins ?? [];

    const handleRevoke = async (uid: string) => {
      if (!apiActive) return;
      setBusyAction(true);
      setActionNotice(null);
      try {
        await revokeUserSessionsViaApi(uid);
        setActionNotice({
          type: 'ok',
          text: `Tokens de sessão Firebase revogados para ${uid}.`
        });
      } catch (err) {
        setActionNotice({
          type: 'err',
          text: err instanceof Error ? err.message : 'Erro ao revogar sessões.'
        });
      } finally {
        setBusyAction(false);
      }
    };

    return (
      <div className="space-y-4">
        {renderSectionHeader()}
        {renderFeedbackBanner()}

        <div className="bg-[#10233f] p-3.5 rounded-xl border border-amber-500/40 text-xs space-y-1.5">
          <div className="font-bold text-amber-300 flex items-center gap-1.5">
            <KeyRound className="w-4 h-4" />
            <span>Sessão Administrativa Verificada</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-slate-300">
            <div>
              E-mail: <strong className="text-white">{verifiedSession.email}</strong>
            </div>
            <div>
              Método 2.º Factor:{' '}
              <strong className="text-emerald-300">{verifiedSession.verificationMethod}</strong>
            </div>
            <div>
              Verificado em: <span className="font-mono">{verifiedSession.verifiedAt}</span>
            </div>
            <div>
              Expira em: <span className="font-mono">{verifiedSession.expiresAt}</span>
            </div>
          </div>
        </div>

        <div className="bg-[#10233f] p-3.5 rounded-xl border border-blue-900/50 space-y-2 text-xs">
          <div className="font-bold text-white flex items-center justify-between">
            <span>Administradores Registados (pnap_admins)</span>
            <span className="font-mono text-amber-300">
              {overview ? adminsList.length : '—'}
            </span>
          </div>
          {adminsList.length === 0 ? (
            <div className="text-slate-400">
              Sem registos adicionais carregados de pnap_admins.
            </div>
          ) : (
            adminsList.map((adm, idx) => (
              <div
                key={String(adm.uid || idx)}
                className="bg-[#081220] px-3 py-2 rounded-lg flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="font-mono text-white truncate">{String(adm.email || adm.uid)}</div>
                  <div className="text-[10px] text-slate-400">UID: {String(adm.uid || '—')}</div>
                </div>
                {adm.uid && String(adm.uid) !== verifiedSession.uid && (
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => handleRevoke(String(adm.uid))}
                    className="px-2.5 py-1 rounded-lg bg-rose-950/70 hover:bg-rose-900 text-rose-200 border border-rose-700/60 text-[10px] font-semibold cursor-pointer"
                  >
                    Revogar Sessões
                  </button>
                )}
              </div>
            ))
          )}
        </div>

        <div className="space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wider text-rose-300 flex items-center gap-1.5">
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>Tentativas Bloqueadas ({blockedAttempts.length})</span>
          </div>
          {blockedAttempts.length === 0 ? (
            <div className="p-3 rounded-xl bg-[#081220] border border-blue-950 text-xs text-slate-400">
              Nenhuma tentativa bloqueada registada nos logs carregados.
            </div>
          ) : (
            blockedAttempts.slice(0, 8).map((ev) => (
              <div
                key={ev.eventId}
                className="bg-rose-950/30 border border-rose-800/60 rounded-xl p-2.5 text-xs"
              >
                <div className="font-mono text-rose-300 font-semibold">{ev.action}</div>
                <div className="text-slate-200">{ev.details}</div>
                <div className="text-[10px] text-slate-400 mt-0.5">
                  {ev.userName} · {ev.ipAddress} · {ev.timestamp}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  // 9. INTEGRAÇÕES
  if (sectionId === 'integracoes') {
    const apiBase = getApiBaseUrl();
    return (
      <div className="space-y-3">
        {renderSectionHeader()}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          <div className="bg-[#10233f] p-3.5 rounded-xl border border-blue-900/40 space-y-1">
            <div className="flex items-center gap-1.5 font-bold text-white">
              <Globe className="w-3.5 h-3.5 text-blue-400" />
              <span>Firebase Project & Hosting</span>
            </div>
            <div className="text-slate-300 font-mono text-[11px]">
              Projeto: {firebaseConfig.projectId}
            </div>
            <div className="text-slate-400 font-mono text-[11px] truncate">
              Firestore DB: {firebaseConfig.firestoreDatabaseId}
            </div>
          </div>

          <div className="bg-[#10233f] p-3.5 rounded-xl border border-blue-900/40 space-y-1">
            <div className="flex items-center gap-1.5 font-bold text-white">
              <Server className="w-3.5 h-3.5 text-emerald-400" />
              <span>Backend API PNAP</span>
            </div>
            <div className="text-slate-300 font-mono text-[11px] truncate">
              {apiBase || 'VITE_API_BASE_URL não configurado neste terminal'}
            </div>
            <div className="text-[11px] text-slate-400">
              Estado /health:{' '}
              <strong className={apiHealth.ok ? 'text-emerald-400' : 'text-amber-300'}>
                {!apiHealth.checked ? '—' : apiHealth.ok ? 'Operacional' : apiHealth.error || 'Indisponível'}
              </strong>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 10. SISTEMA E MANUTENÇÃO
  const handleProbeFirestore = async () => {
    if (!apiActive) {
      setFirestoreProbe({
        checked: true,
        connected: false,
        error: 'Ligue a API oficial do PNAP para executar o diagnóstico servidor.'
      });
      return;
    }
    try {
      const res = await checkFirestoreHealthViaApi();
      setFirestoreProbe({
        checked: true,
        connected: res.connected,
        collectionsCount: res.collectionsCount,
        error: res.error
      });
    } catch (err) {
      setFirestoreProbe({
        checked: true,
        connected: false,
        error: err instanceof Error ? err.message : 'Falha no diagnóstico'
      });
    }
  };

  return (
    <div className="space-y-4">
      {renderSectionHeader()}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
        <div className="bg-[#10233f] p-3 rounded-xl border border-blue-900/40">
          <span className="text-slate-400 block text-[10px]">Divisão Territorial</span>
          <div className="text-sm font-bold text-white mt-0.5">
            {overview?.systemInfo.dpaVersion || PNAP_SYSTEM_DATA.configuration.dpaVersion}
          </div>
        </div>
        <div className="bg-[#10233f] p-3 rounded-xl border border-blue-900/40">
          <span className="text-slate-400 block text-[10px]">Esquema FUR</span>
          <div className="text-sm font-bold text-white mt-0.5">
            {PNAP_SYSTEM_DATA.schemaVersions.current}
          </div>
        </div>
        <div className="bg-[#10233f] p-3 rounded-xl border border-blue-900/40">
          <span className="text-slate-400 block text-[10px]">Base Firestore</span>
          <div className="text-xs font-mono text-amber-300 mt-1 truncate">
            {overview?.systemInfo.databaseId || firebaseConfig.firestoreDatabaseId}
          </div>
        </div>
      </div>

      <div className="bg-[#10233f] p-3.5 rounded-xl border border-blue-900/50 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div>
          <div className="font-bold text-white flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>Diagnóstico de Conectividade Firestore Admin</span>
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            {firestoreProbe.checked
              ? firestoreProbe.connected
                ? `Conectado · ${firestoreProbe.collectionsCount ?? 0} coleções detetadas.`
                : `Erro: ${firestoreProbe.error || 'Desconectado'}`
              : 'Execute o diagnóstico para confirmar a integridade do acesso ao Cloud Firestore.'}
          </div>
        </div>
        <button
          type="button"
          onClick={handleProbeFirestore}
          className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 font-semibold cursor-pointer"
        >
          Testar Firestore
        </button>
      </div>
    </div>
  );
};
