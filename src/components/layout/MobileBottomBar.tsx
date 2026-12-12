import React from 'react';
import { Map, ArrowLeftRight, Users, AlertTriangle, Plus } from 'lucide-react';
import {
  getVisibleSecondaryModules,
  type PrimaryOperationalId
} from '../../navigation/pnapNavigation';
import type { PnapUser } from '../../types/pnap';
import {
  getRoleWorkspacePolicy,
  isRoleAllowedInPrimaryArea,
  isRoleAllowedInSecondaryModule
} from '../../utils/scopePolicy';

interface MobileBottomBarProps {
  currentUser: PnapUser;
  activePrimary: PrimaryOperationalId | 'mais' | null;
  onSelectHome: () => void;
  onSelectPrimary: (id: PrimaryOperationalId) => void;
  onOpenMais: () => void;
}

export const MobileBottomBar: React.FC<MobileBottomBarProps> = ({
  currentUser,
  activePrimary,
  onSelectHome,
  onSelectPrimary,
  onOpenMais
}) => {
  const role = currentUser.assignments.role;
  const policy = getRoleWorkspacePolicy(role);
  const hasSecondaryAccess = getVisibleSecondaryModules().some((m) =>
    isRoleAllowedInSecondaryModule(role, m.id)
  );

  return (
    <nav
      aria-label="Navegação operacional mobile"
      className="lg:hidden shrink-0 bg-[#0b192c] rounded-2xl border border-blue-900/60 p-1.5 shadow-2xl flex items-center justify-around z-30"
    >
      {policy.canAccessOperationalHome && (
        <button
          type="button"
          onClick={onSelectHome}
          className={`flex flex-col items-center gap-0.5 py-1.5 px-2 rounded-xl transition-all cursor-pointer ${
            activePrimary === null
              ? 'text-blue-300 bg-blue-950/60 border border-blue-700/50 scale-105'
              : 'text-slate-400 hover:text-slate-200 border border-transparent'
          }`}
        >
          <Map className="w-4 h-4 md:w-5 md:h-5" />
          <span className="text-[9px] md:text-[10px] font-semibold leading-none">Mapa</span>
        </button>
      )}

      {isRoleAllowedInPrimaryArea(role, 'movimentacao') && (
        <button
          type="button"
          onClick={() => onSelectPrimary('movimentacao')}
          className={`flex flex-col items-center gap-0.5 py-1.5 px-2 rounded-xl transition-all cursor-pointer ${
            activePrimary === 'movimentacao'
              ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-700/60 scale-105'
              : 'text-slate-400 hover:text-slate-200 border border-transparent'
          }`}
        >
          <ArrowLeftRight className="w-4 h-4 md:w-5 md:h-5" />
          <span className="text-[9px] md:text-[10px] font-semibold leading-none">Movimentação</span>
        </button>
      )}

      {isRoleAllowedInPrimaryArea(role, 'visitas') && (
        <button
          type="button"
          onClick={() => onSelectPrimary('visitas')}
          className={`flex flex-col items-center gap-0.5 py-1.5 px-2 rounded-xl transition-all cursor-pointer ${
            activePrimary === 'visitas'
              ? 'text-emerald-400 scale-105'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Users className="w-4 h-4 md:w-5 md:h-5" />
          <span className="text-[9px] md:text-[10px] font-medium leading-none">Visitas</span>
        </button>
      )}

      {isRoleAllowedInPrimaryArea(role, 'ocorrencias') && (
        <button
          type="button"
          onClick={() => onSelectPrimary('ocorrencias')}
          className={`flex flex-col items-center gap-0.5 py-1.5 px-2 rounded-xl transition-all cursor-pointer ${
            activePrimary === 'ocorrencias'
              ? 'text-amber-400 scale-105'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <AlertTriangle className="w-4 h-4 md:w-5 md:h-5" />
          <span className="text-[9px] md:text-[10px] font-medium leading-none">Ocorrências</span>
        </button>
      )}

      {hasSecondaryAccess && (
        <button
          type="button"
          onClick={onOpenMais}
          className="flex flex-col items-center gap-0.5 transition-all cursor-pointer group py-0.5 px-1.5"
        >
          <div
            className={`w-7 h-7 md:w-8 md:h-8 rounded-full flex items-center justify-center shadow transition-all ${
              activePrimary === 'mais'
                ? 'bg-blue-500 text-white scale-105'
                : 'bg-blue-600 hover:bg-blue-500 text-white group-hover:scale-105'
            }`}
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
          </div>
          <span className="text-[9px] md:text-[10px] text-slate-400 group-hover:text-white font-medium leading-none">
            Mais
          </span>
        </button>
      )}
    </nav>
  );
};
