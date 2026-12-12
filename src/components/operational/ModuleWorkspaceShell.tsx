import React from 'react';
import { Search, Lock } from 'lucide-react';
import { ModalBackButton } from '../shared/ModalBackButton';
import { OperationalAgendaPanel } from '../agenda/OperationalAgendaPanel';
import { DisciplinaryWorkspacePanel } from '../discipline/DisciplinaryWorkspacePanel';
import { HealthWorkspacePanel } from '../health/HealthWorkspacePanel';
import {
  RehabilitationWorkspacePanel,
  type RehabWorkspaceTab
} from '../rehabilitation/RehabilitationWorkspacePanel';
import {
  PenalControlWorkspacePanel,
  type PenalControlTab
} from '../penal/PenalControlWorkspacePanel';
import type { OperationalEvent, PnapUser, ProvinceId } from '../../types/pnap';
import {
  SECONDARY_GROUP_LABELS,
  SECONDARY_OPERATIONAL_MODULES,
  type SecondaryOperationalId
} from '../../navigation/pnapNavigation';

interface ModuleWorkspaceShellProps {
  moduleId: SecondaryOperationalId;
  currentUser: PnapUser;
  provinceId?: ProvinceId;
  apiActive?: boolean;
  initialDisciplinaryCaseId?: string;
  initialRehabContext?: {
    tab?: RehabWorkspaceTab;
    recordId?: string;
    furId?: string;
  };
  initialPenalContext?: {
    tab?: PenalControlTab;
    recordId?: string;
    furId?: string;
  };
  canAccessHome?: boolean;
  onBackHome: () => void;
  onOpenConsultar: () => void;
  onNavigateAgendaSource?: (event: OperationalEvent) => void;
  onOpenInmateDossierTab?: (
    inmateId: string,
    tab: 'profile' | 'legal' | 'health' | 'rehabilitation' | 'disciplinary'
  ) => void;
}

export const ModuleWorkspaceShell: React.FC<ModuleWorkspaceShellProps> = ({
  moduleId,
  currentUser,
  provinceId,
  apiActive = false,
  initialDisciplinaryCaseId,
  initialRehabContext,
  initialPenalContext,
  canAccessHome = true,
  onBackHome,
  onOpenConsultar,
  onNavigateAgendaSource,
  onOpenInmateDossierTab
}) => {
  const meta = SECONDARY_OPERATIONAL_MODULES.find((m) => m.id === moduleId);
  if (!meta) return null;

  const isHealthBlocked =
    meta.id === 'saude' && currentUser.assignments.role !== 'HEALTH_SPECIALIST';
  const isPenalClinicalBlocked =
    meta.id === 'controlo_penal' && currentUser.assignments.role === 'HEALTH_SPECIALIST';

  const operationalProvinceId: ProvinceId =
    currentUser.assignments.role === 'CENTRAL_ADMIN'
      ? provinceId || 'luanda'
      : currentUser.assignments.assignedProvinceId !== 'all'
      ? (currentUser.assignments.assignedProvinceId as ProvinceId)
      : provinceId || 'luanda';

  return (
    <div className="flex-1 min-h-0 bg-[#0b192c] border border-blue-900/50 rounded-2xl p-4 sm:p-5 flex flex-col overflow-y-auto">
      <div className="space-y-4">
        {/* Topo do Módulo */}
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-blue-900/60">
          <div className="min-w-0">
            <div className="text-[10px] font-bold uppercase tracking-wider text-blue-300">
              {SECONDARY_GROUP_LABELS[meta.group]}
            </div>
            <h2 className="text-base sm:text-lg font-bold text-white mt-0.5">{meta.label}</h2>
            <p className="text-xs text-slate-400 mt-0.5">{meta.subtitle}</p>
          </div>

          {canAccessHome && (
            <ModalBackButton
              onClick={onBackHome}
              label="Voltar ao Mapa"
              title="Regressar ao Mapa Operacional"
            />
          )}
        </div>

        {/* Restrição clínica objetiva */}
        {isHealthBlocked && (
          <div className="bg-rose-950/60 border border-rose-500/40 rounded-xl px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-rose-200">
            <Lock className="w-4 h-4 text-rose-400 shrink-0" />
            <span>Sigilo clínico ativo: acesso restrito ao perfil HEALTH_SPECIALIST.</span>
          </div>
        )}
        {isPenalClinicalBlocked && (
          <div className="bg-rose-950/60 border border-rose-500/40 rounded-xl px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-rose-200">
            <Lock className="w-4 h-4 text-rose-400 shrink-0" />
            <span>Segregação clínica: perfil HEALTH_SPECIALIST sem acesso ao Controlo Penal.</span>
          </div>
        )}

        {moduleId === 'agenda' ? (
          <OperationalAgendaPanel
            provinceId={operationalProvinceId}
            currentUser={currentUser}
            apiActive={apiActive}
            onNavigateToSource={(ev) => onNavigateAgendaSource?.(ev)}
          />
        ) : moduleId === 'disciplina' ? (
          <DisciplinaryWorkspacePanel
            provinceId={operationalProvinceId}
            currentUser={currentUser}
            apiActive={apiActive}
            initialCaseId={initialDisciplinaryCaseId}
            onOpenConsultar={onOpenConsultar}
            onOpenInmateDossierTab={onOpenInmateDossierTab}
          />
        ) : moduleId === 'saude' ? (
          <HealthWorkspacePanel
            provinceId={operationalProvinceId}
            currentUser={currentUser}
            apiActive={apiActive}
            onOpenConsultar={onOpenConsultar}
            onOpenInmateDossierTab={onOpenInmateDossierTab}
          />
        ) : moduleId === 'reabilitacao' ? (
          <RehabilitationWorkspacePanel
            provinceId={operationalProvinceId}
            currentUser={currentUser}
            apiActive={apiActive}
            initialTab={initialRehabContext?.tab}
            initialRecordId={initialRehabContext?.recordId}
            initialFurId={initialRehabContext?.furId}
            onOpenConsultar={onOpenConsultar}
            onOpenInmateDossierTab={onOpenInmateDossierTab}
          />
        ) : moduleId === 'controlo_penal' ? (
          <PenalControlWorkspacePanel
            provinceId={operationalProvinceId}
            currentUser={currentUser}
            apiActive={apiActive}
            initialTab={initialPenalContext?.tab}
            initialRecordId={initialPenalContext?.recordId}
            initialFurId={initialPenalContext?.furId}
            onOpenConsultar={onOpenConsultar}
            onOpenInmateDossierTab={onOpenInmateDossierTab}
          />
        ) : (
          /* Ações Operacionais Diretas */
          <div className="flex flex-wrap items-center gap-2.5">
            {meta.status !== 'PREPARATION' && (
              <button
                type="button"
                onClick={onOpenConsultar}
                className="flex items-center gap-2 bg-blue-600 hover:bg-blue-500 text-white font-bold px-4 py-2.5 rounded-xl text-xs cursor-pointer"
              >
                <Search className="w-4 h-4" />
                <span>Abrir FUR via Consulta</span>
              </button>
            )}

            {meta.status === 'PREPARATION' && (
              <div className="text-xs text-slate-400">
                Módulo em preparação — sem operações disponíveis nesta fase.
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
