import React, { useEffect, useRef, useState } from 'react';
import type {
  EstablishmentProfile,
  NationalInmateIndexItem,
  PnapUser,
  ProvinceId
} from '../../types/pnap';
import { pnapStore } from '../../services/pnapStore';
import { PROVINCES_DATA } from '../../data/mockPnapData';
import { AngolaMap } from '../AngolaMap';
import { ProvincialSummaryCard } from '../ProvincialSummaryCard';
import { InmateSmartFinder } from '../shared/InmateSmartFinder';
import type { PrimaryOperationalId } from '../../navigation/pnapNavigation';
import { ArrowLeftRight, Users, AlertTriangle } from 'lucide-react';

interface OperationalHomeProps {
  currentUser: PnapUser;
  selectedProvinceId: ProvinceId;
  onSelectProvince: (provinceId: ProvinceId) => void;
  userRole: string;
  userAssignedProvince: string;
  userAssignedEstablishmentId?: string;
  apiActive?: boolean;
  onSelectPrimary: (id: PrimaryOperationalId) => void;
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
  onSelectPrimary,
  onOpenInmateDossier,
  onRequestTransfer,
  onOpenFullSearch
}) => {
  const [selectedEst, setSelectedEst] = useState<EstablishmentProfile | null>(null);
  const universalSearchInputRef = useRef<HTMLInputElement | null>(null);
  const stats = pnapStore.getProvinceStats(selectedProvinceId);
  const establishments = pnapStore.getEstablishments(selectedProvinceId);
  const provinceMeta = PROVINCES_DATA[selectedProvinceId];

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
    const canOpenDirect =
      currentUser.assignments.role === 'CENTRAL_ADMIN' ||
      (currentUser.assignments.role === 'AUDITOR_INSPECTOR' &&
        currentUser.assignments.assignedProvinceId === 'all') ||
      item.provinceId === currentUser.assignments.assignedProvinceId;

    if (canOpenDirect) {
      onOpenInmateDossier(item.inmateId);
      return;
    }
    onOpenFullSearch(item.matricula || item.fullName);
  };

  return (
    <div className="flex-1 min-h-0 w-full flex flex-col lg:grid lg:grid-cols-[1fr_340px] xl:grid-cols-[1fr_380px] gap-2.5 lg:gap-4 overflow-hidden">
      {/* Centro: Barra Universal de Pesquisa Nacional + Mapa Operacional (Mobile e Desktop unificados) */}
      <div className="flex-1 min-h-0 flex flex-col gap-2 relative">
        <div className="shrink-0 relative z-30">
          <InmateSmartFinder
            currentUser={currentUser}
            provinceId={selectedProvinceId}
            apiActive={apiActive}
            floatingDropdown={true}
            showJurisdictionStatus={true}
            inputRef={universalSearchInputRef}
            onSelect={handleSelectUniversalResult}
            onRequestTransfer={onRequestTransfer}
            onExpandFullSearch={(q) => onOpenFullSearch(q)}
            placeholder="Pesquisa Universal FUR (nome, matrícula, BI, processo, visitante, cela ou província)..."
            maxResults={14}
          />
        </div>

        <AngolaMap
          selectedProvinceId={selectedProvinceId}
          onSelectProvince={onSelectProvince}
          userRole={userRole}
          userAssignedProvince={userAssignedProvince}
          selectedEstablishmentId={selectedEst?.establishmentId || null}
          onSelectEstablishment={(est) => setSelectedEst(est)}
        />

        {/* Faixa resumida compacta apenas no Mobile (ecrã único sem scroll) */}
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
                {establishments.length || stats.establishmentsCount}
              </div>
              <div className="text-[9px] text-slate-400">Cadeias</div>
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
          {selectedEst && (
            <div className="pt-1 border-t border-blue-900/40 flex items-center justify-between text-[10px] text-slate-300 gap-2 tabular-nums">
              <span className="truncate font-medium text-white">
                {provinceMeta?.name}: {selectedEst.name} ({selectedEst.code})
              </span>
              <span className="shrink-0 text-emerald-300 font-semibold">
                {selectedEst.activeInmatesCount}/{selectedEst.totalCapacity}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Coluna Direita Desktop: Descrição Provincial, Cadeias e Operações da Zona */}
      <div className="hidden lg:flex flex-col gap-3 min-h-0 overflow-y-auto pr-0.5">
        <ProvincialSummaryCard
          provinceId={selectedProvinceId}
          assignedEstablishmentId={userAssignedEstablishmentId}
          selectedEstablishmentId={selectedEst?.establishmentId || null}
          onSelectEstablishment={(est) => setSelectedEst(est)}
          onOpenConsultar={() => {
            setTimeout(() => universalSearchInputRef.current?.focus(), 40);
          }}
        />

        <div className="bg-[#0b192c] border border-blue-900/40 rounded-2xl p-3.5 space-y-2.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Operações em {provinceMeta?.name || selectedProvinceId}
          </div>
          <div className="grid grid-cols-1 gap-2">
            <button
              type="button"
              onClick={() => onSelectPrimary('movimentacao')}
              className="p-2.5 rounded-xl bg-[#10233f] hover:bg-[#163055] border border-emerald-700/50 text-left transition-all cursor-pointer flex items-center gap-3"
            >
              <ArrowLeftRight className="w-4 h-4 text-emerald-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-bold text-white">Movimentação</div>
                <div className="text-[10px] text-slate-400 truncate">
                  Entradas, saídas, transferências e deslocações
                </div>
              </div>
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onSelectPrimary('visitas')}
                className="p-2.5 rounded-xl bg-[#10233f] hover:bg-[#163055] border border-blue-900/60 text-left transition-all cursor-pointer"
              >
                <Users className="w-4 h-4 text-emerald-400 mb-1.5" />
                <div className="text-xs font-bold text-white">Visitas</div>
                <div className="text-[10px] text-slate-400">Visitantes e portaria</div>
              </button>

              <button
                type="button"
                onClick={() => onSelectPrimary('ocorrencias')}
                className="p-2.5 rounded-xl bg-[#10233f] hover:bg-[#163055] border border-blue-900/60 text-left transition-all cursor-pointer"
              >
                <AlertTriangle className="w-4 h-4 text-amber-400 mb-1.5" />
                <div className="text-xs font-bold text-white">Ocorrências</div>
                <div className="text-[10px] text-slate-400">Incidentes e disciplina</div>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
