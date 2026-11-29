import React from 'react';
import {
  Shield,
  SlidersHorizontal,
  ArrowLeft,
  MapPin,
  Lock,
  ShieldCheck,
  UserCheck
} from 'lucide-react';
import type { PnapUser, ProvinceId } from '../../types/pnap';
import { PROVINCES_DATA } from '../../data/mockPnapData';

export type WorkspaceArea = 'operational' | 'admin';

interface PnapHeaderProps {
  currentUser: PnapUser;
  selectedProvinceId: ProvinceId;
  activeArea: WorkspaceArea;
  adminVerified: boolean;
  isOfficialSession: boolean;
  onRequestAdminAccess: () => void;
  onExitAdmin: () => void;
  onLockAdminSession: () => void;
  onToggleRoleSwitcher: () => void;
}

function getOperationalRoleLabel(user: PnapUser, provinceName: string): string {
  switch (user.assignments.role) {
    case 'PROVINCIAL_COMMAND':
      return `${provinceName} · Comando`;
    case 'ESTABLISHMENT_DIRECTOR':
      return `${provinceName} · Diretor`;
    case 'PENAL_CONTROL':
      return `${provinceName} · Controlo Penal`;
    case 'REHABILITATION':
      return `${provinceName} · Reabilitação`;
    case 'HEALTH_SPECIALIST':
      return `${provinceName} · Saúde`;
    case 'GATE_SECURITY':
      return `${provinceName} · Portaria`;
    case 'AUDITOR_INSPECTOR':
      return user.assignments.assignedProvinceId === 'all'
        ? 'Auditoria Nacional'
        : `${provinceName} · Auditoria`;
    case 'CENTRAL_ADMIN':
      return 'Direcção Geral';
    default:
      return `${provinceName} · Operação`;
  }
}

export const PnapHeader: React.FC<PnapHeaderProps> = ({
  currentUser,
  selectedProvinceId,
  activeArea,
  adminVerified,
  isOfficialSession,
  onRequestAdminAccess,
  onExitAdmin,
  onLockAdminSession,
  onToggleRoleSwitcher
}) => {
  const provinceName =
    PROVINCES_DATA[selectedProvinceId]?.name || selectedProvinceId.toUpperCase();
  const scopeLabel =
    currentUser.assignments.assignedProvinceId === 'all'
      ? `Nacional · ${provinceName}`
      : provinceName;

  const operationalButtonLabel = isOfficialSession
    ? `${currentUser.profile.fullName.split(' ')[0]} · ${provinceName}`
    : getOperationalRoleLabel(currentUser, provinceName);

  return (
    <header className="flex items-center justify-between gap-2 pb-2 border-b border-slate-800/80 shrink-0 px-1">
      <div className="flex items-center gap-2.5 min-w-0">
        <div
          className={`w-8 h-8 rounded-xl border flex items-center justify-center shadow-sm shrink-0 ${
            activeArea === 'admin'
              ? 'bg-amber-500/15 border-amber-500/40 text-amber-400'
              : 'bg-blue-600/10 border-blue-500/30 text-blue-400'
          }`}
        >
          <Shield className="w-4 h-4 stroke-[2.2]" />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="text-sm sm:text-base font-black tracking-tight text-white leading-none truncate">
              {activeArea === 'admin'
                ? 'PNAP | Administração'
                : `PNAP — ${scopeLabel}`}
            </h1>
            {activeArea === 'admin' && (
              <span className="hidden sm:inline text-[10px] text-amber-300 font-semibold uppercase tracking-wider truncate">
                Nacional
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5 text-[10px] text-slate-400 mt-0.5 truncate">
            <MapPin className="w-2.5 h-2.5 text-blue-400 shrink-0" />
            <span className="truncate font-medium text-slate-300">
              {activeArea === 'admin'
                ? 'RDPA 2024 · 21 Províncias'
                : `Zona Operacional: ${provinceName}`}
            </span>
            {currentUser.assignments.assignedEstablishmentId && activeArea === 'operational' && (
              <span className="hidden md:inline text-slate-500 truncate">
                · {currentUser.assignments.assignedEstablishmentId}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Área de Sessão Operacional e Entrada Administrativa Discreta */}
      <div className="flex items-center gap-1.5 shrink-0">
        {activeArea === 'operational' ? (
          <>
            <button
              type="button"
              onClick={onToggleRoleSwitcher}
              title="Sessão e Nível de Responsabilidade Operacional"
              aria-label="Sessão e Nível de Responsabilidade"
              className="h-8 px-2.5 rounded-lg bg-slate-800/90 hover:bg-slate-700 text-slate-200 hover:text-white border border-slate-700/80 flex items-center gap-1.5 transition-colors cursor-pointer text-[11px]"
            >
              {isOfficialSession ? (
                <UserCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              ) : (
                <SlidersHorizontal className="w-3.5 h-3.5 text-blue-400 shrink-0" />
              )}
              <span className="hidden sm:inline font-medium truncate max-w-[165px]">
                {operationalButtonLabel}
              </span>
            </button>

            <button
              type="button"
              onClick={onRequestAdminAccess}
              title="Entrada Restrita · Painel Administrativo Central (Direcção Geral)"
              aria-label="Admin"
              className={`h-8 px-2 rounded-lg border text-[11px] font-medium flex items-center gap-1 transition-colors cursor-pointer ${
                adminVerified
                  ? 'bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border-amber-500/35'
                  : 'bg-transparent hover:bg-slate-800/70 text-slate-500 hover:text-slate-300 border-slate-800'
              }`}
            >
              {adminVerified ? (
                <ShieldCheck className="w-3 h-3 text-amber-400 shrink-0" />
              ) : (
                <Lock className="w-3 h-3 shrink-0" />
              )}
              <span className="hidden sm:inline">Admin</span>
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={onExitAdmin}
              title="Regressar à Interface Operacional"
              className="h-8 flex items-center gap-1.5 bg-blue-600/20 hover:bg-blue-600/30 text-blue-200 border border-blue-500/40 px-2.5 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-blue-400 shrink-0" />
              <span>Operação</span>
            </button>

            <button
              type="button"
              onClick={onLockAdminSession}
              title="Bloquear Sessão Administrativa"
              className="h-8 flex items-center gap-1.5 bg-slate-800 hover:bg-rose-950/70 text-slate-300 hover:text-rose-200 border border-slate-700 hover:border-rose-700/60 px-2.5 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors"
            >
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Bloquear</span>
            </button>
          </>
        )}
      </div>
    </header>
  );
};
