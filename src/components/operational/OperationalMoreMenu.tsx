import React from 'react';
import {
  X,
  Package,
  Stethoscope,
  GraduationCap,
  Scale,
  Gavel,
  FileBarChart2,
  Bell,
  Calendar,
  FolderOpen,
  FlaskConical,
  ChevronRight
} from 'lucide-react';
import {
  SECONDARY_GROUP_LABELS,
  getVisibleSecondaryModules,
  type SecondaryGroupId,
  type SecondaryOperationalId
} from '../../navigation/pnapNavigation';
import { ModalBackButton } from '../shared/ModalBackButton';
import type { PnapUser } from '../../types/pnap';
import { isRoleAllowedInSecondaryModule } from '../../utils/scopePolicy';

interface OperationalMoreMenuProps {
  currentUser: PnapUser;
  onSelectModule: (id: SecondaryOperationalId) => void;
  onClose: () => void;
}

const MODULE_ICONS: Record<SecondaryOperationalId, React.ReactNode> = {
  espolio: <Package className="w-4 h-4 text-slate-300" />,
  saude: <Stethoscope className="w-4 h-4 text-rose-400" />,
  reabilitacao: <GraduationCap className="w-4 h-4 text-emerald-400" />,
  controlo_penal: <Scale className="w-4 h-4 text-purple-400" />,
  disciplina: <Gavel className="w-4 h-4 text-amber-300" />,
  relatorios: <FileBarChart2 className="w-4 h-4 text-blue-300" />,
  alertas: <Bell className="w-4 h-4 text-rose-300" />,
  agenda: <Calendar className="w-4 h-4 text-teal-300" />,
  documentos: <FolderOpen className="w-4 h-4 text-indigo-300" />,
  laboratorio_arquivos: <FlaskConical className="w-4 h-4 text-amber-400" />
};

const GROUP_ORDER: SecondaryGroupId[] = [
  'operacoes_complementares',
  'gestao_especializada',
  'informacao_acompanhamento'
];

export const OperationalMoreMenu: React.FC<OperationalMoreMenuProps> = ({
  currentUser,
  onSelectModule,
  onClose
}) => {
  const role = currentUser.assignments.role;
  const visibleModules = getVisibleSecondaryModules().filter((m) =>
    isRoleAllowedInSecondaryModule(role, m.id)
  );

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/80 backdrop-blur-sm"
    >
      <div className="bg-[#0b192c] text-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl shadow-2xl border border-blue-900/60 overflow-hidden flex flex-col max-h-[86dvh]">
        <div className="bg-[#10233f] px-4 py-3 border-b border-blue-800/60 flex items-center justify-between shrink-0 gap-2">
          <div>
            <h2 className="text-sm font-bold text-white">Mais Módulos Operacionais</h2>
            <p className="text-[11px] text-slate-400">
              Continuidade da operação diária por especialidade
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <ModalBackButton onClick={onClose} label="Voltar" />
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar menu"
              className="text-slate-400 hover:text-white bg-slate-800/70 p-1.5 rounded-xl cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-3.5 overflow-y-auto space-y-4">
          {GROUP_ORDER.map((groupId) => {
            const items = visibleModules.filter((m) => m.group === groupId);
            if (items.length === 0) return null;
            return (
              <div key={groupId} className="space-y-1.5">
                <div className="px-1 text-[10px] font-bold uppercase tracking-wider text-blue-300">
                  {SECONDARY_GROUP_LABELS[groupId]}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {items.map((mod) => {
                    const isPrep = mod.status === 'PREPARATION';
                    return (
                      <button
                        key={mod.id}
                        type="button"
                        disabled={isPrep}
                        title={isPrep ? 'Módulo em preparação' : mod.label}
                        onClick={() => {
                          if (!isPrep) onSelectModule(mod.id);
                        }}
                        className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border text-left transition-all ${
                          isPrep
                            ? 'bg-[#0e1e36] border-blue-900/35 opacity-45 pointer-events-none'
                            : 'bg-[#10233f] hover:bg-[#163055] border-blue-900/50 cursor-pointer'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-8 h-8 rounded-lg bg-[#0b192c] border border-blue-900/60 flex items-center justify-center shrink-0">
                            {MODULE_ICONS[mod.id]}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-bold text-white truncate">
                                {mod.label}
                              </span>
                              {isPrep && (
                                <span className="text-[9px] uppercase tracking-wider font-semibold text-slate-400 bg-slate-900/80 border border-slate-700/70 px-1.5 py-0.2 rounded shrink-0">
                                  Prep.
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-slate-400 truncate">{mod.subtitle}</div>
                          </div>
                        </div>
                        <ChevronRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
