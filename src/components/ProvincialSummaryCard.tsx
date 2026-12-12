import React, { useEffect, useState } from 'react';
import { ProvinceId, EstablishmentProfile, PnapUser } from '../types/pnap';
import { PROVINCES_DATA } from '../data/mockPnapData';
import { pnapStore } from '../services/pnapStore';
import { ChevronRight, X, ArrowRight, Building2 } from 'lucide-react';
import { ModalBackButton } from './shared/ModalBackButton';
import { isTemporarilyAbsentInExternalConduction } from '../utils/externalConductionEngine';
import { isInmateInUserScope } from '../utils/scopePolicy';

interface ProvincialSummaryCardProps {
  currentUser?: PnapUser;
  provinceId: ProvinceId;
  assignedEstablishmentId?: string;
  selectedEstablishmentId?: string | null;
  onSelectEstablishment?: (establishment: EstablishmentProfile) => void;
  onOpenConsultar?: () => void;
}

export const ProvincialSummaryCard: React.FC<ProvincialSummaryCardProps> = ({
  currentUser,
  provinceId,
  assignedEstablishmentId,
  selectedEstablishmentId,
  onSelectEstablishment,
  onOpenConsultar
}) => {
  const [showDetailsModal, setShowDetailsModal] = useState(false);

  useEffect(() => {
    if (!showDetailsModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopImmediatePropagation();
        setShowDetailsModal(false);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [showDetailsModal]);

  const province = PROVINCES_DATA[provinceId] || {
    id: provinceId,
    name: provinceId.toUpperCase(),
    capital: 'Capital',
    delegadoProvincial: 'Delegado Provincial',
    contactEmergency: '+244 222 000 000'
  };

  const stats = pnapStore.getProvinceStats(provinceId);
  const establishments: EstablishmentProfile[] = currentUser
    ? pnapStore.getScopedEstablishments(currentUser, provinceId)
    : pnapStore.getEstablishments(provinceId);
  const preventivePct =
    stats.activeInmates > 0
      ? Math.round((stats.preventiveCount / stats.activeInmates) * 100)
      : 0;
  const convictedPct = stats.activeInmates > 0 ? Math.max(0, 100 - preventivePct) : 0;
  const externalConductionOutCount = pnapStore
    .getInmates()
    .filter(
      (i) =>
        i.provinceId === provinceId &&
        (!currentUser || isInmateInUserScope(currentUser, i)) &&
        isTemporarilyAbsentInExternalConduction(i.custodyState)
    ).length;

  return (
    <>
      {/* Painel Resumo da Zona Operacional Provincial */}
      <div className="bg-[#0b192c] text-white rounded-2xl p-4 shadow-xl border border-blue-900/40 space-y-3.5">
        <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-blue-900/40">
          <div className="min-w-0">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-blue-300">
              Zona Operacional Provincial
            </div>
            <h3 className="text-lg font-extrabold tracking-tight text-white truncate">
              {province.name}
            </h3>
            <p className="text-[11px] text-slate-400 truncate mt-0.5">
              Capital: {province.capital} · {province.delegadoProvincial}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowDetailsModal(true)}
            className="text-[11px] text-blue-300 hover:text-white flex items-center gap-0.5 shrink-0 cursor-pointer pt-1"
          >
            <span>Detalhes</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Grid de 4 Métricas Tabulares */}
        <div className="grid grid-cols-2 gap-3 tabular-nums">
          <div>
            <div className="text-xl font-extrabold text-white leading-tight">
              {stats.activeInmates.toLocaleString()}
            </div>
            <div className="text-[11px] text-slate-400">Reclusos ativos</div>
            {externalConductionOutCount > 0 && (
              <div className="text-[10px] text-sky-300 mt-0.5">
                {externalConductionOutCount} em condução externa · Ausente Temporariamente, vaga preservada
              </div>
            )}
          </div>

          <div>
            <div className="text-xl font-extrabold text-white leading-tight">
              {establishments.length > 0 ? establishments.length : stats.establishmentsCount}
            </div>
            <div className="text-[11px] text-slate-400">Estabelecimentos</div>
          </div>

          <div>
            <div
              className={`text-xl font-extrabold leading-tight ${
                stats.occupancyRate > 90 ? 'text-amber-400' : 'text-emerald-400'
              }`}
            >
              {stats.occupancyRate}%
            </div>
            <div className="text-[11px] text-slate-400">Ocupação provincial</div>
          </div>

          <div>
            <div className="text-xl font-extrabold text-sky-300 leading-tight">
              {stats.availableSpots.toLocaleString()}
            </div>
            <div className="text-[11px] text-slate-400">Vagas disponíveis</div>
          </div>
        </div>

        {/* Barra Processual: Preventivos vs Condenados */}
        <div className="pt-2 border-t border-blue-900/40">
          <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1.5 tabular-nums">
            <span>Preventivos: <strong className="text-amber-300">{stats.preventiveCount}</strong> ({preventivePct}%)</span>
            <span>Condenados: <strong className="text-emerald-300">{stats.convictedCount}</strong> ({convictedPct}%)</span>
          </div>
          <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden flex">
            <div className="bg-amber-400 h-full" style={{ width: `${preventivePct}%` }} />
            <div className="bg-emerald-500 h-full" style={{ width: `${convictedPct}%` }} />
          </div>
        </div>

        {/* Lista Direta das Cadeias / Estabelecimentos desta Província */}
        <div className="pt-2 border-t border-blue-900/40 space-y-2">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-blue-400" />
              Estabelecimentos em {province.name}
            </span>
            <span className="text-slate-500 tabular-nums">{establishments.length}</span>
          </div>

          {establishments.length === 0 ? (
            <div className="text-[11px] text-slate-400 py-2">
              Nenhuma unidade homologada registada nesta província.
            </div>
          ) : (
            <div className="space-y-1.5 max-h-48 overflow-y-auto pr-0.5">
              {establishments.map((est) => {
                const occPct = Math.round(
                  (est.activeInmatesCount / Math.max(1, est.totalCapacity)) * 100
                );
                const isSelected = selectedEstablishmentId === est.establishmentId;
                const isAssignedUnit = assignedEstablishmentId === est.establishmentId;

                return (
                  <button
                    key={est.establishmentId}
                    type="button"
                    onClick={() => {
                      onSelectEstablishment?.(est);
                      setShowDetailsModal(true);
                    }}
                    className={`w-full text-left px-3 py-2 rounded-xl border transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-blue-950/70 border-blue-500/70'
                        : 'bg-[#10233f] border-blue-900/40 hover:border-blue-700/70'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-white truncate">
                        {est.name}
                      </span>
                      <span className="text-[10px] font-mono text-blue-300 shrink-0">
                        {est.code}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-1 text-[10px] text-slate-400 tabular-nums">
                      <span className="truncate">
                        {est.type} · Segurança {est.securityLevel}
                        {isAssignedUnit ? ' · Sua unidade' : ''}
                      </span>
                      <span className={occPct >= 92 ? 'text-amber-300 font-semibold shrink-0' : 'text-emerald-300 font-semibold shrink-0'}>
                        {est.activeInmatesCount}/{est.totalCapacity} ({occPct}%)
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Modal de Detalhes da Província e Cadeias */}
      {showDetailsModal && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowDetailsModal(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
        >
          <div className="bg-[#0b192c] text-white w-full max-w-lg rounded-2xl border border-blue-800/60 shadow-2xl p-5 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-blue-900/60 mb-4 gap-2">
              <div className="min-w-0">
                <h3 className="text-lg font-bold text-white truncate">
                  {province.name} <span className="text-xs font-normal text-blue-300">· {province.capital}</span>
                </h3>
                <p className="text-xs text-slate-400 mt-0.5 truncate">
                  {province.delegadoProvincial} · Emergência: {province.contactEmergency}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <ModalBackButton onClick={() => setShowDetailsModal(false)} label="Voltar" />
                <button
                  type="button"
                  onClick={() => setShowDetailsModal(false)}
                  aria-label="Fechar detalhes da província"
                  className="w-8 h-8 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="bg-[#10233f] p-3.5 rounded-xl border border-blue-900/40 mb-4 tabular-nums">
              <div className="flex items-center justify-between text-xs text-slate-300 mb-2">
                <span className="font-semibold">Distribuição Processual em {province.name}</span>
                <span className="text-[11px] text-slate-400">
                  Preventivos: <strong className="text-amber-300">{stats.preventiveCount}</strong> · Condenados: <strong className="text-emerald-300">{stats.convictedCount}</strong>
                </span>
              </div>
              <div className="w-full bg-slate-800 h-2.5 rounded-full overflow-hidden flex">
                <div className="bg-amber-400 h-full" style={{ width: `${preventivePct}%` }} />
                <div className="bg-emerald-500 h-full" style={{ width: `${convictedPct}%` }} />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                  Estabelecimentos da Província ({establishments.length})
                </span>
                {onOpenConsultar && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowDetailsModal(false);
                      onOpenConsultar();
                    }}
                    className="text-xs text-blue-400 hover:text-blue-300 flex items-center gap-1 font-medium cursor-pointer"
                  >
                    Consultar Reclusos <ArrowRight className="w-3 h-3" />
                  </button>
                )}
              </div>

              <div className="space-y-2.5">
                {establishments.map((est) => (
                  <div
                    key={est.establishmentId}
                    className="bg-[#10233f] p-3 rounded-xl border border-blue-900/40 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white flex items-center gap-1.5">
                        <span className="truncate">{est.name}</span>
                        <span className="text-[10px] font-mono text-blue-300 shrink-0">
                          {est.code}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                        {est.directorName} · {est.address}
                      </div>
                    </div>

                    <div className="text-right shrink-0 tabular-nums">
                      <div className="text-xs font-bold text-slate-200">
                        {est.activeInmatesCount} <span className="text-slate-500 font-normal">/ {est.totalCapacity}</span>
                      </div>
                      <div className="text-[10px] text-emerald-400 font-medium">
                        {Math.round((est.activeInmatesCount / Math.max(1, est.totalCapacity)) * 100)}% ocupação
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
