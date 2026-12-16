import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, ChevronDown, Search, X } from 'lucide-react';
import {
  DEFINITIVE_BLOCK_SHORT_LABELS,
  filterCpaCrimesForBlock,
  resolveDefinitiveBlockFromBlockInput,
  resolveOperationalGroupFromBlock,
  type BlockReferenceInput,
  type CpaSelectableOption,
  type EstablishmentBlockPolicy,
} from '../../domain/blockAllocation';
import {
  OPERATIONAL_CRIME_GROUP_METADATA,
  findCpaEntryFromFreeText,
  isCpaPendingQuarantined,
} from '../../domain/penalClassification';

export interface CpaCrimeComboboxProps {
  value: string;
  articleValue?: string;
  selectedBlock?: BlockReferenceInput;
  policy?: EstablishmentBlockPolicy;
  selectedOption?: CpaSelectableOption | null;
  onChangeText: (text: string) => void;
  onSelectOption: (option: CpaSelectableOption) => void;
  onClearSelection?: () => void;
  placeholder?: string;
  ariaLabel?: string;
  required?: boolean;
  className?: string;
  inputClassName?: string;
}

export const CpaCrimeCombobox: React.FC<CpaCrimeComboboxProps> = ({
  value,
  articleValue,
  selectedBlock,
  policy,
  selectedOption,
  onChangeText,
  onSelectOption,
  onClearSelection,
  placeholder = 'Pesquisar crime ou artigo CPA (ex: hom, rou, 147)...',
  ariaLabel = 'Tipificação do Crime (CPA)',
  required = false,
  className = '',
  inputClassName = '',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const activeDefBlock = useMemo(
    () => resolveDefinitiveBlockFromBlockInput(selectedBlock, policy),
    [selectedBlock, policy]
  );
  const activeGroup = useMemo(
    () => resolveOperationalGroupFromBlock(selectedBlock, policy),
    [selectedBlock, policy]
  );

  const options = useMemo(
    () =>
      filterCpaCrimesForBlock(value, {
        block: selectedBlock,
        policy,
        limit: 40,
      }),
    [value, selectedBlock, policy]
  );

  const matchedEntryFromText = useMemo(
    () => selectedOption?.entry || findCpaEntryFromFreeText(value, articleValue),
    [selectedOption, value, articleValue]
  );

  const currentPendingQuarantined = useMemo(() => {
    if (selectedOption) return selectedOption.isPendingQuarantined;
    if (!matchedEntryFromText) return false;
    return isCpaPendingQuarantined(matchedEntryFromText);
  }, [selectedOption, matchedEntryFromText]);

  useEffect(() => {
    setHighlightedIndex(0);
  }, [options.length, value, selectedBlock]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, []);

  const handlePick = (option: CpaSelectableOption) => {
    onSelectOption(option);
    setIsOpen(false);
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      setIsOpen(true);
      return;
    }
    if (!isOpen) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (options.length > 0) {
        setHighlightedIndex((prev) => (prev + 1) % options.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (options.length > 0) {
        setHighlightedIndex((prev) => (prev - 1 + options.length) % options.length);
      }
    } else if (e.key === 'Enter' && options.length > 0 && isOpen) {
      const candidate = options[highlightedIndex];
      if (candidate) {
        e.preventDefault();
        handlePick(candidate);
      }
    } else if (e.key === 'Tab') {
      setIsOpen(false);
    }
  };

  const activeScopeText = activeDefBlock
    ? DEFINITIVE_BLOCK_SHORT_LABELS[activeDefBlock]
    : activeGroup
    ? OPERATIONAL_CRIME_GROUP_METADATA[activeGroup].shortLabel
    : 'Todos os Blocos (Catálogo CPA)';

  const isUnmatchedFreeText = Boolean(value.trim() && !matchedEntryFromText);

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <div className="relative flex items-center">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-expanded={isOpen}
          aria-autocomplete="list"
          aria-label={ariaLabel}
          value={value}
          required={required}
          onFocus={() => setIsOpen(true)}
          onChange={(e) => {
            onChangeText(e.target.value);
            if (!isOpen) setIsOpen(true);
          }}
          onKeyDown={handleInputKeyDown}
          placeholder={placeholder}
          className={
            inputClassName ||
            'w-full bg-[#10233f] border border-blue-800/60 rounded-xl pl-8 pr-14 py-2 text-white text-[11px] placeholder:text-slate-500 focus:outline-none focus:border-blue-400'
          }
        />
        <div className="absolute right-2 flex items-center gap-1">
          {value && (
            <button
              type="button"
              onClick={() => {
                onChangeText('');
                onClearSelection?.();
                inputRef.current?.focus();
                setIsOpen(true);
              }}
              title="Limpar crime"
              className="p-0.5 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsOpen((prev) => !prev)}
            title="Mostrar catálogo CPA"
            className="p-0.5 text-slate-400 hover:text-white cursor-pointer"
          >
            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
          </button>
        </div>
      </div>

      {currentPendingQuarantined && (
        <div className="mt-1 flex items-center gap-1.5 text-[10px] text-amber-300">
          <span className="px-1.5 py-0.5 rounded bg-amber-950/80 border border-amber-600/60 font-semibold">
            [Conferência Pendente]
          </span>
          <span className="text-slate-400">
            Art. {matchedEntryFromText?.articleNumber}.º em conferência literal — sem bloqueio automático.
          </span>
        </div>
      )}

      {!isOpen && isUnmatchedFreeText && (
        <div className="mt-1 text-[10px] text-slate-400">
          Texto livre retrocompatível (sem correspondência no catálogo CPA — mantido sem bloqueio nem qualificação automática).
        </div>
      )}

      {isOpen && (
        <div
          role="listbox"
          className="absolute left-0 right-0 z-50 mt-1 bg-[#0b192c] border border-blue-700/80 rounded-xl shadow-2xl overflow-hidden"
        >
          <div className="px-3 py-1.5 bg-[#0e2038] border-b border-blue-900/70 flex items-center justify-between gap-2 text-[10px] text-slate-300">
            <span className="flex items-center gap-1.5 truncate">
              <BookOpen className="w-3 h-3 text-blue-400 shrink-0" />
              <span>
                {activeDefBlock || activeGroup
                  ? `Sugestão operacional (${activeScopeText}) — sem exclusão jurídica`
                  : 'Catálogo CPA · Todos os Blocos (apoio descritivo)'}
              </span>
            </span>
            <span className="font-mono text-slate-400 tabular-nums shrink-0">
              {options.length} {options.length === 1 ? 'resultado' : 'resultados'}
            </span>
          </div>

          <div className="max-h-56 overflow-y-auto divide-y divide-blue-950/60">
            {options.length === 0 ? (
              <div className="px-3 py-2.5 text-[11px] text-slate-400">
                Nenhum crime encontrado no filtro {activeScopeText} para{' '}
                <span className="text-white font-semibold">"{value}"</span>. Pode manter texto livre
                retrocompatível ou desativar o filtro de sugestão por bloco.
              </div>
            ) : (
              options.map((opt, idx) => {
                const isActive = idx === highlightedIndex;
                const isSelected = selectedOption?.optionId === opt.optionId;
                const groupMeta = OPERATIONAL_CRIME_GROUP_METADATA[opt.operationalGroup];
                return (
                  <button
                    key={opt.optionId}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      handlePick(opt);
                    }}
                    className={`w-full text-left px-3 py-2 text-[11px] flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-blue-800/50 text-white'
                        : isSelected
                        ? 'bg-blue-900/30 text-blue-200'
                        : 'text-slate-200 hover:bg-[#10233f]'
                    }`}
                  >
                    <span className="truncate font-medium">{opt.displayLabel}</span>
                    <span className="shrink-0 flex items-center gap-1.5">
                      {groupMeta && (
                        <span className="px-1.5 py-0.5 rounded bg-slate-900/90 border border-slate-700/70 text-slate-300 text-[9px] font-mono">
                          {groupMeta.shortLabel}
                        </span>
                      )}
                      {opt.isPendingQuarantined && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-950/80 border border-amber-600/60 text-amber-300 text-[10px] font-semibold">
                          [Conferência Pendente]
                        </span>
                      )}
                    </span>
                  </button>
                );
              })
            )}
          </div>

          <div className="px-3 py-1.5 bg-[#091526] border-t border-blue-900/60 text-[10px] text-slate-400">
            Seleção descritiva para apoio operacional: não constitui decisão judicial nem determina alocação física automática.
          </div>
        </div>
      )}
    </div>
  );
};
