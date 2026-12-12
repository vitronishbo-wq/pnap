import React from 'react';
import {
  Map,
  ArrowLeftRight,
  Users,
  AlertTriangle,
  Package,
  Stethoscope,
  GraduationCap,
  Scale,
  Gavel,
  FileBarChart2,
  Bell,
  Calendar,
  FolderOpen,
  FlaskConical
} from 'lucide-react';
import {
  PRIMARY_OPERATIONAL_MODULES,
  SECONDARY_GROUP_LABELS,
  getVisibleSecondaryModules,
  type OperationalViewId,
  type PrimaryOperationalId,
  type SecondaryGroupId,
  type SecondaryOperationalId
} from '../../navigation/pnapNavigation';

import type { PnapUser } from '../../types/pnap';
import {
  getRoleWorkspacePolicy,
  isRoleAllowedInPrimaryArea,
  isRoleAllowedInSecondaryModule
} from '../../utils/scopePolicy';

interface DesktopSidebarProps {
  currentUser: PnapUser;
  activeView: OperationalViewId;
  onSelectHome: () => void;
  onSelectPrimary: (id: PrimaryOperationalId) => void;
  onSelectSecondary: (id: SecondaryOperationalId) => void;
}

const PRIMARY_ICONS: Record<PrimaryOperationalId, React.ReactNode> = {
  movimentacao: <ArrowLeftRight className="w-4 h-4 shrink-0" />,
  visitas: <Users className="w-4 h-4 shrink-0" />,
  ocorrencias: <AlertTriangle className="w-4 h-4 shrink-0" />
};

const SECONDARY_ICONS: Record<SecondaryOperationalId, React.ReactNode> = {
  espolio: <Package className="w-4 h-4 shrink-0" />,
  saude: <Stethoscope className="w-4 h-4 shrink-0" />,
  reabilitacao: <GraduationCap className="w-4 h-4 shrink-0" />,
  controlo_penal: <Scale className="w-4 h-4 shrink-0" />,
  disciplina: <Gavel className="w-4 h-4 shrink-0" />,
  relatorios: <FileBarChart2 className="w-4 h-4 shrink-0" />,
  alertas: <Bell className="w-4 h-4 shrink-0" />,
  agenda: <Calendar className="w-4 h-4 shrink-0" />,
  documentos: <FolderOpen className="w-4 h-4 shrink-0" />,
  laboratorio_arquivos: <FlaskConical className="w-4 h-4 shrink-0 text-amber-400" />
};

const GROUP_ORDER: SecondaryGroupId[] = [
  'operacoes_complementares',
  'gestao_especializada',
  'informacao_acompanhamento'
];

export const DesktopSidebar: React.FC<DesktopSidebarProps> = ({
  currentUser,
  activeView,
  onSelectHome,
  onSelectPrimary,
  onSelectSecondary
}) => {
  const role = currentUser.assignments.role;
  const policy = getRoleWorkspacePolicy(role);
  const visiblePrimary = PRIMARY_OPERATIONAL_MODULES.filter((mod) =>
    isRoleAllowedInPrimaryArea(role, mod.id)
  );
  const allVisibleSecondary = getVisibleSecondaryModules().filter((mod) =>
    isRoleAllowedInSecondaryModule(role, mod.id)
  );

  return (
    <aside
      aria-label="Sidebar operacional"
      className="hidden lg:flex flex-col w-64 xl:w-72 shrink-0 bg-[#081220] border border-blue-950/70 rounded-2xl overflow-hidden"
    >
      <div className="px-3 py-2.5 border-b border-blue-950/80 flex items-center justify-between">
        <span className="text-[10px] font-bold uppercase tracking-widest text-blue-300">
          Área 01 · Operacional
        </span>
        <span className="text-[10px] text-slate-500 font-mono">RDPA 2024</span>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-4">
        {/* Início / Mapa */}
        {policy.canAccessOperationalHome && (
          <div>
            <button
              type="button"
              onClick={onSelectHome}
              className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                activeView === 'home'
                  ? 'bg-blue-600/20 text-blue-200 border border-blue-500/40'
                  : 'text-slate-300 hover:bg-slate-800/70 hover:text-white border border-transparent'
              }`}
            >
              <Map className="w-4 h-4 text-blue-400 shrink-0" />
              <span>Mapa Operacional</span>
            </button>
          </div>
        )}

        {/* Operações Principais */}
        {visiblePrimary.length > 0 && (
          <div>
            <div className="px-2.5 mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
              OPERAÇÕES
            </div>
            <div className="space-y-1">
              {visiblePrimary.map((mod) => {
                const isActive = activeView === mod.id;
                return (
                  <button
                    key={mod.id}
                    type="button"
                    onClick={() => onSelectPrimary(mod.id)}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                      isActive
                        ? 'bg-blue-600 text-white shadow'
                        : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                    }`}
                  >
                    {PRIMARY_ICONS[mod.id]}
                    <span className="truncate">{mod.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Módulos Complementares & Especializados (Menu Mais) */}
        {GROUP_ORDER.map((groupId) => {
          const items = allVisibleSecondary.filter((m) => m.group === groupId);
          if (items.length === 0) return null;
          return (
            <div key={groupId}>
              <div className="px-2.5 mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                {SECONDARY_GROUP_LABELS[groupId]}
              </div>
              <div className="space-y-0.5">
                {items.map((mod) => {
                  const isActive = activeView === mod.id;
                  const isPrep = mod.status === 'PREPARATION';
                  return (
                    <button
                      key={mod.id}
                      type="button"
                      disabled={isPrep}
                      title={isPrep ? 'Módulo em preparação' : mod.label}
                      onClick={() => {
                        if (!isPrep) onSelectSecondary(mod.id);
                      }}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs transition-all ${
                        isPrep
                          ? 'opacity-45 pointer-events-none text-slate-400 border border-transparent'
                          : isActive
                          ? 'bg-blue-600/25 text-blue-200 border border-blue-500/40 font-semibold cursor-pointer'
                          : 'text-slate-300 hover:bg-slate-800/60 hover:text-white border border-transparent cursor-pointer'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        {SECONDARY_ICONS[mod.id]}
                        <span className="truncate">{mod.label}</span>
                      </span>
                      {isPrep && (
                        <span className="text-[9px] text-slate-500 font-medium shrink-0">
                          Prep.
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </aside>
  );
};
