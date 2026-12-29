import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { NationalInmateIndexItem, PnapUser, ProvinceId } from '../../types/pnap';
import { NATIONAL_INMATE_INDEX, PROVINCES_DATA } from '../../data/mockPnapData';
import { pnapStore } from '../../services/pnapStore';
import { fetchNationalIndexViaApi } from '../../services/apiClient';
import {
  filterAndRankNationalIndex,
  inmateToNationalIndexItem,
  isPassOverdue,
  resolveIndexCustodyState,
  type SearchCategory,
  type SearchCustodyScope
} from '../../utils/inmateSearch';
import { getFurStatusMetadata } from '../../utils/furStateMachine';
import { getRoleWorkspacePolicy, isIndexItemInUserScope } from '../../utils/scopePolicy';
import { isDevLabEnvironment, isEvaluationModeEnabled } from '../../utils/envGuard';
import {
  Search,
  UserCheck,
  AlertCircle,
  X,
  MapPin,
  Phone,
  Users,
  Lock,
  CheckCircle,
  Maximize2,
  Send
} from 'lucide-react';

interface InmateSmartFinderProps {
  currentUser: PnapUser;
  provinceId?: ProvinceId;
  apiActive?: boolean;
  custodyScope?: SearchCustodyScope;
  restrictToOperableJurisdiction?: boolean;
  selectedItem?: NationalInmateIndexItem | null;
  onSelect: (item: NationalInmateIndexItem) => void;
  onClear?: () => void;
  placeholder?: string;
  emptyHint?: string;
  showFilters?: boolean;
  maxResults?: number;
  floatingDropdown?: boolean;
  showJurisdictionStatus?: boolean;
  inputRef?: React.RefObject<HTMLInputElement | null>;
  onRequestTransfer?: (item: NationalInmateIndexItem) => void;
  onExpandFullSearch?: (currentQuery: string) => void;
  onQueryChange?: (query: string) => void;
}

const FILTER_CHIPS: Array<{ id: SearchCategory; label: string }> = [
  { id: 'all', label: 'Tudo' },
  { id: 'matricula', label: 'Matrícula' },
  { id: 'name', label: 'Nome' },
  { id: 'bi', label: 'BI' },
  { id: 'pavilion', label: 'Cela/Unid' },
  { id: 'parent', label: 'Parente' },
  { id: 'phone', label: 'Tel' },
  { id: 'process', label: 'Processo' },
  { id: 'visitor', label: 'Visitante' }
];

function getCustodyLabel(state: string): string {
  if (state === 'PRE_ADMISSAO') return 'Pré-Admissão';
  return getFurStatusMetadata(state as Parameters<typeof getFurStatusMetadata>[0]).label;
}

function getCustodyBadgeClass(state: string): string {
  switch (state) {
    case 'ATIVO_NA_UNIDADE':
    case 'ATIVO':
      return 'bg-emerald-950 text-emerald-300 border-emerald-700';
    case 'LIBERTADO':
      return 'bg-blue-950 text-blue-300 border-blue-700';
    case 'EVADIDO':
      return 'bg-rose-950 text-rose-300 border-rose-700';
    case 'EM_PASSE_EXTRAPENAL':
      return 'bg-amber-950 text-amber-300 border-amber-700';
    case 'NAO_RETORNADO_PASSE':
      return 'bg-orange-950 text-orange-300 border-orange-600';
    case 'FALECIDO':
      return 'bg-slate-900 text-slate-300 border-slate-700';
    case 'EM_TRANSITO_TRANSFERENCIA':
      return 'bg-purple-950 text-purple-300 border-purple-700';
    default:
      return 'bg-amber-950 text-amber-300 border-amber-700';
  }
}

export const InmateSmartFinder: React.FC<InmateSmartFinderProps> = ({
  currentUser,
  provinceId,
  apiActive = false,
  custodyScope = 'ALL',
  restrictToOperableJurisdiction = false,
  selectedItem = null,
  onSelect,
  onClear,
  placeholder = 'Procurar por matrícula, nome, BI, parente, tel, cela, processo ou visitante...',
  emptyHint = 'Nenhum recluso encontrado para este critério.',
  showFilters = true,
  maxResults = 12,
  floatingDropdown = false,
  showJurisdictionStatus = false,
  inputRef,
  onRequestTransfer,
  onExpandFullSearch,
  onQueryChange
}) => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<SearchCategory>('all');
  const [storeTick, setStoreTick] = useState(0);
  const [apiResults, setApiResults] = useState<NationalInmateIndexItem[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [isFocused, setIsFocused] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return pnapStore.subscribe(() => setStoreTick((t) => t + 1));
  }, []);

  useEffect(() => {
    if (!floatingDropdown) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsFocused(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsFocused(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [floatingDropdown]);

  useEffect(() => {
    if (!apiActive) {
      setApiResults(null);
      setApiError(null);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(() => {
      setSearching(true);
      setApiError(null);
      fetchNationalIndexViaApi({
        q: query,
        category,
        custodyScope,
        limit: Math.max(maxResults, 25)
      })
        .then((res) => {
          if (!cancelled) {
            setApiResults(res.results);
          }
        })
        .catch((err) => {
          if (!cancelled) {
            setApiResults(null);
            setApiError(
              err instanceof Error ? err.message : 'Falha na pesquisa ao servidor nacional.'
            );
          }
        })
        .finally(() => {
          if (!cancelled) setSearching(false);
        });
    }, 200);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [apiActive, query, category, custodyScope, maxResults]);

  const localResults = useMemo(() => {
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
    const rolePolicy = getRoleWorkspacePolicy(currentUser.assignments.role);
    const enforceStrictScope =
      restrictToOperableJurisdiction || !rolePolicy.canAccessNationalIndexCrossProvince;
    if (enforceStrictScope) {
      candidates = candidates.filter((item) => isIndexItemInUserScope(currentUser, item));
    }

    return filterAndRankNationalIndex(candidates, {
      q: query,
      category,
      custodyScope,
      preferredProvinceId: provinceId,
      limit: maxResults
    }).results;
  }, [
    apiActive,
    storeTick,
    query,
    category,
    custodyScope,
    provinceId,
    maxResults,
    restrictToOperableJurisdiction,
    currentUser
  ]);

  const visibleResults = useMemo(() => {
    const base = apiActive && apiResults !== null ? apiResults : localResults;
    const rolePolicy = getRoleWorkspacePolicy(currentUser.assignments.role);
    const enforceStrictScope =
      restrictToOperableJurisdiction || !rolePolicy.canAccessNationalIndexCrossProvince;
    const scoped = enforceStrictScope
      ? base.filter((item) => isIndexItemInUserScope(currentUser, item))
      : base;
    return scoped.slice(0, maxResults);
  }, [apiActive, apiResults, localResults, restrictToOperableJurisdiction, currentUser, maxResults]);

  if (selectedItem) {
    const custodyState = resolveIndexCustodyState(selectedItem);
    return (
      <div className="bg-[#0b192c] border border-blue-600/70 rounded-xl p-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          {selectedItem.photoUrl ? (
            <img
              src={selectedItem.photoUrl}
              alt={selectedItem.fullName}
              className="w-10 h-10 rounded-lg object-cover border border-blue-500/60 shrink-0"
            />
          ) : (
            <div className="w-10 h-10 rounded-lg bg-blue-950 border border-blue-700 flex items-center justify-center shrink-0">
              <UserCheck className="w-4 h-4 text-blue-300" />
            </div>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <strong className="text-white text-xs sm:text-sm truncate">
                {selectedItem.fullName}
              </strong>
              <span className="text-[10px] font-mono bg-blue-950 text-blue-300 border border-blue-800 px-1.5 py-0.5 rounded">
                {selectedItem.matricula}
              </span>
              <span
                className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${getCustodyBadgeClass(
                  custodyState
                )}`}
              >
                {getCustodyLabel(custodyState)}
              </span>
            </div>
            <div className="text-[11px] text-slate-400 truncate mt-0.5">
              {selectedItem.establishmentName} · {selectedItem.provinceName} · Cela{' '}
              {selectedItem.cellCode || 'N/D'}
              {selectedItem.biNumber ? ` · BI ${selectedItem.biNumber}` : ''}
            </div>
          </div>
        </div>
        {onClear && (
          <button
            type="button"
            onClick={() => {
              onQueryChange?.('');
              onClear();
            }}
            className="text-[11px] bg-slate-800 hover:bg-slate-700 text-slate-200 px-2.5 py-1.5 rounded-lg cursor-pointer shrink-0 flex items-center gap-1"
          >
            <X className="w-3 h-3" />
            <span>Trocar</span>
          </button>
        )}
      </div>
    );
  }

  const hasDirectJurisdiction = (item: NationalInmateIndexItem) =>
    isIndexItemInUserScope(currentUser, item);

  const showFloatingPanel =
    !floatingDropdown || isFocused || query.trim().length > 0 || category !== 'all';

  const resultsSection = (
    <>
      {showFilters && (
        <div className="flex items-center gap-1 overflow-x-auto pb-1 scrollbar-none">
          {FILTER_CHIPS.map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={() => setCategory(chip.id)}
              className={`px-2 py-0.5 rounded-lg text-[10px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
                category === chip.id
                  ? 'bg-blue-600 text-white'
                  : 'bg-[#0b192c] text-slate-400 hover:text-white border border-blue-900/50'
              }`}
            >
              {chip.label}
            </button>
          ))}
          {searching && (
            <span className="text-[10px] text-blue-300 ml-auto whitespace-nowrap">
              A consultar...
            </span>
          )}
        </div>
      )}

      {!showFilters && searching && (
        <div className="text-[10px] text-blue-300 px-1">A consultar servidor nacional...</div>
      )}

      {apiError && (
        <div className="text-[11px] text-amber-300 bg-amber-950/60 border border-amber-700/50 rounded-lg px-2.5 py-1.5 flex items-center gap-1.5">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{apiError} (a usar índice em cache local)</span>
        </div>
      )}

      {visibleResults.length === 0 ? (
        <div className="p-3 text-center text-slate-400 bg-[#0b192c] rounded-xl border border-blue-900/40 text-[11px]">
          {searching ? 'A pesquisar...' : emptyHint}
        </div>
      ) : (
        <div
          className={`space-y-1.5 overflow-y-auto pr-0.5 ${
            floatingDropdown ? 'max-h-72' : 'max-h-56'
          }`}
        >
          {visibleResults.map((item) => {
            const custodyState = resolveIndexCustodyState(item);
            const custodyLabel = getCustodyLabel(custodyState);
            const directAccess = hasDirectJurisdiction(item);
            return (
              <div
                key={item.inmateId}
                className="w-full text-left bg-[#0b192c] hover:bg-[#132847] border border-blue-900/60 hover:border-blue-500/70 p-2.5 rounded-xl flex items-center justify-between gap-2 transition-all"
              >
                <button
                  type="button"
                  onClick={() => {
                    setIsFocused(false);
                    onSelect(item);
                  }}
                  className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                >
                  {item.photoUrl ? (
                    <img
                      src={item.photoUrl}
                      alt={item.fullName}
                      className="w-9 h-9 rounded-lg object-cover border border-slate-700 shrink-0"
                    />
                  ) : (
                    <div className="w-9 h-9 rounded-lg bg-slate-800 border border-slate-700 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-bold text-white text-xs truncate">{item.fullName}</span>
                      {!floatingDropdown && item.alias && (
                        <span className="text-[10px] text-amber-300 truncate">
                          &quot;{item.alias}&quot;
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-400 font-mono truncate">
                      {item.matricula}
                      {!floatingDropdown && item.biNumber ? ` · BI ${item.biNumber}` : ''}
                      {!floatingDropdown && item.processNumber ? ` · Proc. ${item.processNumber}` : ''}
                    </div>
                    <div className="text-[10px] text-slate-400 flex items-center gap-2 truncate mt-0.5">
                      <span className="flex items-center gap-0.5 truncate">
                        <MapPin className="w-2.5 h-2.5 text-blue-400 shrink-0" />
                        {item.provinceName} · {item.cellCode || item.establishmentName}
                      </span>
                      {!floatingDropdown && item.parentName && (
                        <span className="hidden sm:flex items-center gap-0.5 truncate">
                          <Users className="w-2.5 h-2.5 text-slate-500 shrink-0" />
                          {item.parentName}
                        </span>
                      )}
                      {!floatingDropdown && item.emergencyPhone && (
                        <span className="hidden md:flex items-center gap-0.5 truncate">
                          <Phone className="w-2.5 h-2.5 text-slate-500 shrink-0" />
                          {item.emergencyPhone}
                        </span>
                      )}
                    </div>
                    {!floatingDropdown && item.visitorKeywords && (
                      <div className="text-[10px] text-emerald-300/80 truncate">
                        Visitantes: {item.visitorKeywords}
                      </div>
                    )}
                  </div>
                </button>

                <div className="flex flex-col items-end gap-1 shrink-0">
                  {showJurisdictionStatus &&
                    (directAccess ? (
                      <span className="text-[9px] text-blue-300 font-semibold flex items-center gap-0.5">
                        <CheckCircle className="w-2.5 h-2.5 text-emerald-400" />
                        {item.provinceName}
                      </span>
                    ) : (
                      <span className="text-[9px] text-purple-300 font-semibold flex items-center gap-0.5">
                        <Lock className="w-2.5 h-2.5 text-purple-400" />
                        {item.provinceName}
                      </span>
                    ))}
                  <span
                    className={`text-[9px] font-bold px-2 py-0.5 rounded-full border ${getCustodyBadgeClass(
                      custodyState
                    )}`}
                  >
                    {custodyLabel}
                  </span>
                  {(custodyState === 'EM_PASSE_EXTRAPENAL' || custodyState === 'NAO_RETORNADO_PASSE') &&
                    item.passDueAt && (
                      <span
                        className={`text-[9px] font-bold px-1.5 py-0.5 rounded border ${
                          isPassOverdue(item.passDueAt)
                            ? 'bg-orange-950 text-orange-300 border-orange-600'
                            : 'bg-amber-950/70 text-amber-200 border-amber-800'
                        }`}
                      >
                        {isPassOverdue(item.passDueAt) ? 'PASSE VENCIDO' : `Até ${item.passDueAt.split('T')[0]}`}
                      </span>
                    )}
                  {!floatingDropdown && (item.reentryCount || 0) > 0 && (
                    <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-slate-900 text-blue-300 border border-blue-800">
                      Ciclo #{(item.reentryCount || 0) + 1}
                    </span>
                  )}
                  {showJurisdictionStatus && !directAccess && custodyState !== 'FALECIDO' && onRequestTransfer ? (
                    <button
                      type="button"
                      onClick={() => {
                        setIsFocused(false);
                        onRequestTransfer(item);
                      }}
                      className="text-[9px] font-semibold bg-purple-700 hover:bg-purple-600 text-white px-2 py-0.5 rounded flex items-center gap-1 cursor-pointer"
                    >
                      <Send className="w-2.5 h-2.5" />
                      Transferência
                    </button>
                  ) : (
                    !floatingDropdown && (
                      <span className="text-[9px] text-amber-300 font-semibold">
                        {item.legalStatus}
                      </span>
                    )
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {floatingDropdown && onExpandFullSearch && (
        <div className="pt-1 border-t border-blue-900/60 flex items-center justify-between text-[10px]">
          <span className="text-slate-400">
            {visibleResults.length} resultado(s) rápidos · Índice federado 21 províncias
          </span>
          <button
            type="button"
            onClick={() => {
              setIsFocused(false);
              onExpandFullSearch(query);
            }}
            className="text-blue-300 hover:text-white font-semibold flex items-center gap-1 cursor-pointer"
          >
            <Maximize2 className="w-3 h-3" />
            <span>Vista Completa</span>
          </button>
        </div>
      )}
    </>
  );

  return (
    <div ref={containerRef} className={floatingDropdown ? 'relative w-full z-30' : 'space-y-2'}>
      <div className="relative flex items-center gap-1.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-blue-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onFocus={() => setIsFocused(true)}
            onChange={(e) => {
              const next = e.target.value;
              setQuery(next);
              onQueryChange?.(next);
              if (floatingDropdown) setIsFocused(true);
            }}
            placeholder={placeholder}
            aria-label="Pesquisar Ficha Única"
            className={`w-full bg-[#0b192c] border border-blue-800/80 pl-9 ${
              query ? 'pr-16' : 'pr-3'
            } ${
              floatingDropdown ? 'py-2.5 rounded-2xl shadow-lg' : 'py-2 rounded-xl'
            } text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/30`}
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                onQueryChange?.('');
              }}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] text-slate-400 hover:text-white cursor-pointer"
            >
              Limpar
            </button>
          )}
        </div>

        {floatingDropdown && onExpandFullSearch && (
          <button
            type="button"
            onClick={() => {
              setIsFocused(false);
              onExpandFullSearch(query);
            }}
            title="Abrir Índice Nacional Completo"
            className="shrink-0 bg-[#0b192c] hover:bg-[#132847] border border-blue-800/80 text-blue-300 hover:text-white rounded-2xl px-3 py-2.5 text-xs font-semibold flex items-center gap-1.5 shadow-lg cursor-pointer transition-colors"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Índice</span>
          </button>
        )}
      </div>

      {floatingDropdown ? (
        showFloatingPanel && (
          <div className="absolute left-0 right-0 top-full mt-1.5 bg-[#081526]/95 backdrop-blur-md border border-blue-700/80 rounded-2xl shadow-2xl p-2.5 space-y-2 z-40">
            {resultsSection}
          </div>
        )
      ) : (
        resultsSection
      )}
    </div>
  );
};
