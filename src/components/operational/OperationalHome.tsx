import React, { useEffect, useRef, useState } from 'react';
import type {
  EstablishmentProfile,
  NationalInmateIndexItem,
  PnapUser,
  ProvinceId
} from '../../types/pnap';
import { pnapStore } from '../../services/pnapStore';
import { getRoleWorkspacePolicy, isIndexItemInUserScope } from '../../utils/scopePolicy';
import { AngolaMap } from '../AngolaMap';
import { ProvincialSummaryCard } from '../ProvincialSummaryCard';
import { InmateSmartFinder } from '../shared/InmateSmartFinder';

interface OperationalHomeProps {
  currentUser: PnapUser;
  selectedProvinceId: ProvinceId;
  onSelectProvince: (provinceId: ProvinceId) => void;
  userRole: string;
  userAssignedProvince: string;
  userAssignedEstablishmentId?: string;
  apiActive?: boolean;
  onOpenInmateDossier: (inmateId: string) => void;
  onRequestTransfer: (inmate: NationalInmateIndexItem) => void;
  onOpenFullSearch: (initialQuery?: string) => void;
}

export const OperationalHome: React.FC<OperationalHomeProps> = ({
  currentUser,
  selectedProvinceId,
  onSelectProvince,
  userRole,
  userAssignedProvince,
  userAssignedEstablishmentId,
  apiActive = false,
  onOpenInmateDossier,
  onRequestTransfer,
  onOpenFullSearch
}) => {
  const [selectedEst, setSelectedEst] = useState<EstablishmentProfile | null>(null);
  const universalSearchInputRef = useRef<HTMLInputElement | null>(null);
  const stats = pnapStore.getProvinceStats(selectedProvinceId);
  const establishments = pnapStore.getScopedEstablishments(currentUser, selectedProvinceId);
  const rolePolicy = getRoleWorkspacePolicy(currentUser.assignments.role);

  useEffect(() => {
    if (userAssignedEstablishmentId) {
      const assigned = establishments.find(
        (e) => e.establishmentId === userAssignedEstablishmentId
      );
      setSelectedEst(assigned || establishments[0] || null);
    } else {
      setSelectedEst(establishments[0] || null);
    }
  }, [selectedProvinceId, userAssignedEstablishmentId, establishments.length]);

  const handleSelectUniversalResult = (item: NationalInmateIndexItem) => {
    if (isIndexItemInUserScope(currentUser, item)) {
      onOpenInmateDossier(item.inmateId);
      return;
    }
    if (rolePolicy.canAccessNationalIndexCrossProvince) {
      onOpenFullSearch(item.matricula || item.fullName);
    }
  };

  return (
    <div className="flex-1 min-h-0 w-full flex flex-col lg:grid lg:grid-cols-[1fr_340px] xl:grid-cols-[1fr_380px] gap-2.5 lg:gap-4 overflow-y-auto lg:overflow-hidden">
      {/* Centro: Barra Universal de Pesquisa Nacional + Mapa Operacional (Mobile e Desktop unificados) */}
      <div className="flex-1 min-h-[340px] lg:min-h-0 flex flex-col gap-2 relative">
        <div className="shrink-0 relative z-30">
          <InmateSmartFinder
            currentUser={currentUser}
            provinceId={selectedProvinceId}
            apiActive={apiActive}
            floatingDropdown={true}
            showJurisdictionStatus={true}
            restrictToOperableJurisdiction={!rolePolicy.canAccessNationalIndexCrossProvince}
            inputRef={universalSearchInputRef}
            onSelect={handleSelectUniversalResult}
            onRequestTransfer={rolePolicy.canAccessNationalIndexCrossProvince ? onRequestTransfer : undefined}
            onExpandFullSearch={
              rolePolicy.canAccessNationalIndexCrossProvince
                ? (q) => onOpenFullSearch(q)
                : undefined
            }
            placeholder={
              rolePolicy.canAccessNationalIndexCrossProvince
                ? 'Pesquisa Universal FUR (nome, matrícula, BI, processo, visitante, cela ou província)...'
                : 'Pesquisar FUR dentro da sua área atribuída (nome, matrícula, cela)...'
            }
            maxResults={14}
          />
        </div>

        <AngolaMap
          currentUser={currentUser}
          selectedProvinceId={selectedProvinceId}
          onSelectProvince={onSelectProvince}
          userRole={userRole}
          userAssignedProvince={userAssignedProvince}
          selectedEstablishmentId={selectedEst?.establishmentId || null}
          onSelectEstablishment={(est) => setSelectedEst(est)}
        />

        {/* Faixa resumida compacta apenas no Mobile */}
        <div className="lg:hidden shrink-0 bg-[#0b192c] border border-blue-900/50 rounded-xl px-2.5 py-2 space-y-1.5">
          <div className="grid grid-cols-4 gap-1.5 text-center tabular-nums">
            <div>
              <div className="text-xs font-extrabold text-white leading-tight">
                {stats.activeInmates.toLocaleString()}
              </div>
              <div className="text-[9px] text-slate-400">Reclusos</div>
            </div>
            <div>
              <div className="text-xs font-extrabold text-white leading-tight">
                {establishments.length > 0 ? establishments.length : stats.establishmentsCount}
              </div>
              <div className="text-[9px] text-slate-400">Estabelec.</div>
            </div>
            <div>
              <div
                className={`text-xs font-extrabold leading-tight ${
                  stats.occupancyRate > 90 ? 'text-amber-400' : 'text-emerald-400'
                }`}
              >
                {stats.occupancyRate}%
              </div>
              <div className="text-[9px] text-slate-400">Ocupação</div>
            </div>
            <div>
              <div className="text-xs font-extrabold text-blue-300 leading-tight">
                {stats.availableSpots}
              </div>
              <div className="text-[9px] text-slate-400">Vagas</div>
            </div>
          </div>
          <div className="pt-1 border-t border-blue-900/40 flex items-center justify-between text-[10px] text-slate-400 gap-2 tabular-nums">
            <span className="truncate">
              Prev.: <strong className="text-amber-300">{stats.preventiveCount}</strong> · Cond.:{' '}
              <strong className="text-emerald-300">{stats.convictedCount}</strong>
            </span>
            {selectedEst && (
              <span className="truncate font-medium text-white shrink-0">
                {selectedEst.code}:{' '}
                <strong className="text-emerald-300">
                  {selectedEst.activeInmatesCount}/{selectedEst.totalCapacity}
                </strong>
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Coluna Direita Desktop: Resumo e Estabelecimentos da Zona (Sidebar esquerda já mantém os acessos operacionais) */}
      <div className="hidden lg:flex flex-col gap-3 min-h-0 overflow-y-auto pr-0.5">
        <ProvincialSummaryCard
          currentUser={currentUser}
          provinceId={selectedProvinceId}
          assignedEstablishmentId={userAssignedEstablishmentId}
          selectedEstablishmentId={selectedEst?.establishmentId || null}
          onSelectEstablishment={(est) => setSelectedEst(est)}
          onOpenConsultar={() => {
            setTimeout(() => universalSearchInputRef.current?.focus(), 40);
          }}
        />
      </div>
    </div>
  );
};
