import React, { useState, useMemo, useEffect } from 'react';
import { NationalInmateIndexItem, PnapUser, UserRole } from '../types/pnap';
import { NATIONAL_INMATE_INDEX, PROVINCES_DATA } from '../data/mockPnapData';
import { pnapStore } from '../services/pnapStore';
import { fetchNationalIndexViaApi } from '../services/apiClient';
import {
  filterAndRankNationalIndex,
  inmateToNationalIndexItem,
  isPassOverdue,
  resolveIndexCustodyState,
  type SearchCategory
} from '../utils/inmateSearch';
import { getFurStatusMetadata } from '../utils/furStateMachine';
import { getRoleWorkspacePolicy, isIndexItemInUserScope } from '../utils/scopePolicy';
import { isDevLabEnvironment, isEvaluationModeEnabled } from '../utils/envGuard';
import { ModalBackButton } from './shared/ModalBackButton';
import {
  Search,
  MapPin,
  User,
  Phone,
  Home,
  AlertCircle,
  FileText,
  Lock,
  CheckCircle,
  Filter,
  Send
} from 'lucide-react';

interface NationalInmateSearchProps {
  currentUser?: PnapUser;
  currentUserRole: UserRole;
  currentUserProvince: string;
  apiActive?: boolean;
  initialSearchTerm?: string;
  onOpenInmateDossier: (inmateId: string) => void;
  onRequestTransfer: (inmate: NationalInmateIndexItem) => void;
  onClose?: () => void;
}

const SEARCH_CHIPS: Array<{ id: SearchCategory; label: string }> = [
  { id: 'all', label: 'Tudo' },
  { id: 'name', label: 'Nome' },
  { id: 'matricula', label: 'Matrícula' },
  { id: 'bi', label: 'ID / BI' },
  { id: 'process', label: 'Processo' },
  { id: 'visitor', label: 'Visitante' },
  { id: 'parent', label: 'Parente' },
  { id: 'phone', label: 'Telefone' },
  { id: 'neighborhood', label: 'Bairro' },
  { id: 'province', label: 'Província' },
  { id: 'crime', label: 'Crime' },
  { id: 'pavilion', label: 'Pavilhão / Cela' }
];

export const NationalInmateSearch: React.FC<NationalInmateSearchProps> = ({
  currentUser,
  currentUserRole,
  currentUserProvince,
  apiActive = false,
  initialSearchTerm = '',
  onOpenInmateDossier,
  onRequestTransfer,
  onClose
}) => {
  const [searchTerm, setSearchTerm] = useState(initialSearchTerm);
  const [selectedFilterCategory, setSelectedFilterCategory] = useState<SearchCategory>('all');
  const [liveResults, setLiveResults] = useState<NationalInmateIndexItem[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [storeTick, setStoreTick] = useState(0);

  useEffect(() => {
    return pnapStore.subscribe(() => setStoreTick((t) => t + 1));
  }, []);

  useEffect(() => {
    if (!apiActive) {
      setLiveResults(null);
      setSearchError(null);
      setSearching(false);
      return;
    }
    let mounted = true;
    const timer = setTimeout(() => {
      setSearching(true);
      setSearchError(null);
      fetchNationalIndexViaApi({
        q: searchTerm,
        category: selectedFilterCategory,
        limit: 50
      })
        .then((res) => {
          if (mounted) setLiveResults(res.results);
        })
        .catch((err) => {
          if (mounted) {
            setLiveResults(null);
            setSearchError(
              err instanceof Error ? err.message : 'Erro ao consultar o índice nacional no servidor.'
            );
          }
        })
        .finally(() => {
          if (mounted) setSearching(false);
        });
    }, 200);
    return () => {
      mounted = false;
      clearTimeout(timer);
    };
  }, [apiActive, searchTerm, selectedFilterCategory]);

  const effectiveRole = currentUser?.assignments.role || currentUserRole;
  const rolePolicy = getRoleWorkspacePolicy(effectiveRole);

  // Motor de busca federado multi-critério (combina FURs em memória + Índice Nacional apenas em modo demo/dev)
  const localFiltered = useMemo(() => {
    const mergedById = new Map<string, NationalInmateIndexItem>();
    if (!apiActive && (isDevLabEnvironment() || isEvaluationModeEnabled())) {
      NATIONAL_INMATE_INDEX.forEach((item) => {
        mergedById.set(item.inmateId, item);
      });
    }
    pnapStore.getInmates().forEach((inm) => {
      const estList = pnapStore.getEstablishments(inm.provinceId);
      const estName =
        estList.find((e) => e.establishmentId === inm.establishmentId)?.name ||
        inm.establishmentId;
      const provName = PROVINCES_DATA[inm.provinceId]?.name || inm.provinceId;
      mergedById.set(inm.inmateId, inmateToNationalIndexItem(inm, estName, provName));
    });

    let candidates = Array.from(mergedById.values());
    if (currentUser && !rolePolicy.canAccessNationalIndexCrossProvince) {
      candidates = candidates.filter((item) => isIndexItemInUserScope(currentUser, item));
    }

    return filterAndRankNationalIndex(candidates, {
      q: searchTerm,
      category: selectedFilterCategory,
      custodyScope: 'ALL',
      limit: 60
    }).results;
  }, [apiActive, storeTick, searchTerm, selectedFilterCategory, currentUser, rolePolicy.canAccessNationalIndexCrossProvince]);

  const filteredInmates = useMemo(() => {
    const base = apiActive && liveResults !== null ? liveResults : localFiltered;
    if (currentUser && !rolePolicy.canAccessNationalIndexCrossProvince) {
      return base.filter((item) => isIndexItemInUserScope(currentUser, item));
    }
    return base;
  }, [apiActive, liveResults, localFiltered, currentUser, rolePolicy.canAccessNationalIndexCrossProvince]);

  // Checar se o utilizador tem jurisdição direta ou é consulta transversal
  const isDirectJurisdiction = (inmate: NationalInmateIndexItem) => {
    if (currentUser) {
      return isIndexItemInUserScope(currentUser, inmate);
    }
    if (currentUserRole === 'CENTRAL_ADMIN') return true;
    if (currentUserRole === 'AUDITOR_INSPECTOR' && currentUserProvince === 'all') return true;
    return inmate.provinceId === currentUserProvince;
  };

  return (
    <div className="bg-[#0b192c] text-white rounded-3xl shadow-2xl border border-blue-900/50 max-w-4xl mx-auto w-full h-[92dvh] max-h-[92dvh] flex flex-col overflow-hidden">
      {/* Cabeçalho Sticky Fixo no Topo */}
      <div className="sticky top-0 z-20 bg-[#0b192c] border-b border-blue-900/60 px-4 pt-4 pb-3 md:px-6 md:pt-5 md:pb-3 shrink-0 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {onClose && <ModalBackButton onClick={onClose} label="Voltar" />}
            <div className="bg-blue-600 text-white p-2 rounded-xl shrink-0 hidden sm:flex">
              <Search className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base md:text-lg font-bold tracking-tight text-white truncate">
                Arquivo Nacional FUR
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                Consulta transversal federada · 21 Províncias (RDPA 2024)
              </p>
            </div>
          </div>

          <div className="text-[11px] text-slate-300 bg-[#10233f] border border-blue-900/60 px-2.5 py-1 rounded-xl shrink-0 tabular-nums">
            {searching ? 'A consultar...' : `${filteredInmates.length} registo(s)`}
          </div>
        </div>

        {/* Caixa de Filtro Rápido */}
        <div className="relative">
          <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
            <Search className="w-4 h-4 text-blue-400" />
          </div>
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Filtro rápido: Nome, Matrícula, BI, Processo, Visitante, Parente, Telefone, Bairro, Cela..."
            className="w-full bg-[#10233f] border border-blue-800/60 rounded-2xl pl-10 pr-16 py-2.5 text-sm text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              className="absolute inset-y-0 right-0 pr-3 flex items-center text-xs text-slate-400 hover:text-white cursor-pointer"
            >
              Limpar
            </button>
          )}
        </div>

        {/* Filtros Rápidos por Critério */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 text-xs scrollbar-none">
          <span className="text-slate-400 flex items-center gap-1 pr-1 font-medium shrink-0">
            <Filter className="w-3 h-3 text-blue-400" /> Filtro:
          </span>
          {SEARCH_CHIPS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSelectedFilterCategory(item.id)}
              className={`px-2.5 py-1 rounded-xl whitespace-nowrap transition-all font-medium cursor-pointer shrink-0 ${
                selectedFilterCategory === item.id
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'bg-[#132847] text-slate-300 hover:bg-[#1a355d] border border-blue-900/50'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {searchError && (
          <div className="bg-amber-950/70 border border-amber-700/60 text-amber-200 px-3 py-2 rounded-xl text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{searchError} (a apresentar índice local em cache)</span>
          </div>
        )}
      </div>

      {/* Container Exclusivo de Scroll dos Cards Abaixo do Header */}
      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 md:px-6 md:pb-6 space-y-3">
        {searchTerm && (
          <div className="flex items-center justify-between text-xs text-slate-400 px-1">
            <span>{filteredInmates.length} recluso(s) localizado(s) no índice nacional</span>
            <span className="text-blue-400">Termo ativo: &quot;{searchTerm}&quot;</span>
          </div>
        )}

        {filteredInmates.length === 0 ? (
          <div className="text-center py-10 bg-[#10233f] rounded-2xl border border-blue-900/40 p-6">
            <AlertCircle className="w-8 h-8 text-amber-400 mx-auto mb-2" />
            <h4 className="text-sm font-bold text-white">Nenhum registo encontrado</h4>
            <p className="text-xs text-slate-400 max-w-sm mx-auto mt-1">
              Verifique a grafia ou combine termos como nome, matrícula, cela, processo ou visitante.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredInmates.map((inmate) => {
              const hasDirectAccess = isDirectJurisdiction(inmate);
              const custodyState = resolveIndexCustodyState(inmate);

              return (
                <div
                  key={inmate.inmateId}
                  className={`bg-[#10233f] p-4 rounded-2xl border transition-all relative flex flex-col justify-between ${
                    hasDirectAccess
                      ? 'border-blue-800/60 hover:border-blue-500'
                      : 'border-purple-900/60 hover:border-purple-500/80 bg-gradient-to-br from-[#10233f] to-[#151528]'
                  }`}
                >
                  {/* Topo do Card */}
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img
                          src={inmate.photoUrl}
                          alt={inmate.fullName}
                          className="w-11 h-11 rounded-xl object-cover border border-slate-700 shrink-0"
                        />
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold text-white leading-tight truncate">
                            {inmate.fullName}
                          </h3>
                          {inmate.alias && (
                            <span className="text-[11px] text-amber-400 font-medium">
                              Alcunha: &quot;{inmate.alias}&quot;
                            </span>
                          )}
                          <div className="text-[11px] text-slate-400 font-mono truncate">
                            {inmate.matricula} · BI: {inmate.biNumber || 'N/D'}
                          </div>
                        </div>
                      </div>

                      {/* Badges de Jurisdição + Custódia */}
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        {hasDirectAccess ? (
                          <span className="text-[10px] bg-blue-950 text-blue-300 border border-blue-700 px-2 py-0.5 rounded-full font-semibold flex items-center gap-1">
                            <CheckCircle className="w-3 h-3 text-emerald-400" />
                            {inmate.provinceName}
                          </span>
                        ) : (
                          <span className="text-[10px] bg-purple-950 text-purple-300 border border-purple-700 px-2 py-0.5 rounded-full font-semibold flex items-center gap-1">
                            <Lock className="w-3 h-3 text-purple-400" />
                            {inmate.provinceName} (Externa)
                          </span>
                        )}
                        <span
                          className={`text-[9px] border px-2 py-0.5 rounded-full font-bold ${
                            custodyState === 'ATIVO_NA_UNIDADE'
                              ? 'bg-emerald-950 text-emerald-300 border-emerald-700'
                              : custodyState === 'EVADIDO'
                              ? 'bg-rose-950 text-rose-300 border-rose-700'
                              : custodyState === 'EM_PASSE_EXTRAPENAL'
                              ? 'bg-amber-950 text-amber-300 border-amber-700'
                              : custodyState === 'NAO_RETORNADO_PASSE'
                              ? 'bg-orange-950 text-orange-300 border-orange-600'
                              : custodyState === 'LIBERTADO'
                              ? 'bg-blue-950 text-blue-300 border-blue-700'
                              : custodyState === 'FALECIDO'
                              ? 'bg-slate-900 text-slate-300 border-slate-600'
                              : 'bg-purple-950 text-purple-300 border-purple-700'
                          }`}
                        >
                          {custodyState === 'PRE_ADMISSAO'
                            ? 'Pré-Admissão'
                            : getFurStatusMetadata(custodyState).label}
                        </span>
                        {(custodyState === 'EM_PASSE_EXTRAPENAL' ||
                          custodyState === 'NAO_RETORNADO_PASSE') &&
                          inmate.passDueAt && (
                            <span
                              className={`text-[9px] font-bold px-2 py-0.5 rounded border ${
                                isPassOverdue(inmate.passDueAt)
                                  ? 'bg-orange-950 text-orange-300 border-orange-600'
                                  : 'bg-amber-950/70 text-amber-200 border-amber-800'
                              }`}
                            >
                              {isPassOverdue(inmate.passDueAt)
                                ? 'PASSE VENCIDO'
                                : `Passe até ${inmate.passDueAt.split('T')[0]}`}
                            </span>
                          )}
                        {(inmate.reentryCount || 0) > 0 && (
                          <span className="text-[9px] bg-blue-950 text-blue-300 border border-blue-800 px-2 py-0.5 rounded font-semibold">
                            Ciclo #{(inmate.reentryCount || 0) + 1}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Dados de Localização e Identificação Cruzada */}
                    <div className="bg-[#0b192c] p-2.5 rounded-xl border border-blue-900/40 text-xs space-y-1 my-2">
                      <div className="flex items-center gap-1.5 text-slate-300">
                        <MapPin className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                        <span className="truncate">
                          <strong className="text-white">{inmate.establishmentName}</strong>
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 text-slate-400 text-[11px]">
                        <span className="text-slate-200">{inmate.pavilionName}</span> ·{' '}
                        <span className="text-emerald-400 font-semibold">{inmate.cellCode}</span>
                        {inmate.processNumber && (
                          <span className="text-slate-400 font-mono"> · Proc. {inmate.processNumber}</span>
                        )}
                      </div>
                      {hasDirectAccess ? (
                        <>
                          <div className="flex items-center gap-1.5 text-slate-400 text-[11px]">
                            <Home className="w-3 h-3 text-amber-400 shrink-0" />
                            <span>Bairro: {inmate.neighborhood}</span>
                          </div>
                          <div className="flex items-center gap-1.5 text-slate-400 text-[11px]">
                            <User className="w-3 h-3 text-slate-400 shrink-0" />
                            <span>Parente: <strong className="text-slate-300">{inmate.parentName || 'N/D'}</strong></span>
                          </div>
                          <div className="flex items-center gap-1.5 text-slate-400 text-[11px]">
                            <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                            <span>Contacto: {inmate.emergencyPhone || 'N/D'}</span>
                          </div>
                          {inmate.visitorKeywords && (
                            <div className="text-[10px] text-emerald-300/80 truncate">
                              Visitantes na FUR: {inmate.visitorKeywords}
                            </div>
                          )}
                        </>
                      ) : (
                        <>
                          <div className="flex items-center gap-1.5 text-slate-500 text-[11px]">
                            <Home className="w-3 h-3 text-slate-500 shrink-0" />
                            <span>Bairro: Oculto (jurisdição externa)</span>
                          </div>
                          <div className="flex items-center gap-1.5 text-slate-500 text-[11px]">
                            <Phone className="w-3 h-3 text-slate-500 shrink-0" />
                            <span>Contacto familiar: Protegido</span>
                          </div>
                        </>
                      )}
                    </div>

                    {/* Crime e Status */}
                    <div className="text-[11px] text-slate-300 mb-2">
                      <div className="text-slate-400">Tipologia de Crime ({inmate.legalStatus}):</div>
                      <div className="font-medium text-amber-300 line-clamp-1">
                        {inmate.crimeCategory} ({inmate.penalCodeArticle})
                      </div>
                    </div>
                  </div>

                  {/* Ações e Regra de Isolamento */}
                  <div className="pt-2 border-t border-blue-900/50 mt-1">
                    {hasDirectAccess ? (
                      <button
                        type="button"
                        onClick={() => onOpenInmateDossier(inmate.inmateId)}
                        className="w-full bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold py-2 px-3 rounded-xl flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        Abrir Dossier Completo
                      </button>
                    ) : (
                      <div className="space-y-1.5">
                        <div className="text-[10px] text-purple-300/80 flex items-center gap-1 bg-purple-950/40 p-1.5 rounded-lg border border-purple-800/30">
                          <Lock className="w-3 h-3 text-purple-400 shrink-0" />
                          <span>
                            Dossier clínico/disciplinar, morada e contacto familiar restritos à Província de {inmate.provinceName}.
                          </span>
                        </div>
                        {custodyState === 'FALECIDO' ? (
                          <div className="text-[10px] text-slate-300 bg-slate-900/90 border border-slate-700 px-3 py-2 rounded-xl text-center font-semibold">
                            Arquivo Encerrado · Óbito Confirmado
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onRequestTransfer(inmate)}
                            className="w-full bg-purple-700 hover:bg-purple-600 text-white text-xs font-semibold py-2 px-3 rounded-xl flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <Send className="w-3.5 h-3.5" />
                            Solicitar Guia de Transferência
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
