import React, { useState, useEffect, useMemo } from 'react';
import { EstablishmentProfile, ProvinceId } from '../types/pnap';
import { PROVINCES_DATA } from '../data/mockPnapData';
import { ANGOLA_PROJECTED_PROVINCES, ProjectedProvince } from '../data/angolaVectorMapData';
import { pnapStore } from '../services/pnapStore';
import {
  getEstablishmentMarkerPositions,
  getProvinceBounds
} from '../utils/provinceGeometry';
import {
  MapPin,
  Lock,
  ChevronDown,
  CheckCircle2,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  X,
  Building2,
  Globe
} from 'lucide-react';

interface AngolaMapProps {
  selectedProvinceId: ProvinceId;
  onSelectProvince: (provinceId: ProvinceId) => void;
  userRole: string;
  userAssignedProvince: string;
  selectedEstablishmentId?: string | null;
  onSelectEstablishment?: (establishment: EstablishmentProfile) => void;
}

export const AngolaMap: React.FC<AngolaMapProps> = ({
  selectedProvinceId,
  onSelectProvince,
  userRole,
  userAssignedProvince,
  selectedEstablishmentId,
  onSelectEstablishment
}) => {
  const [hoveredProvince, setHoveredProvince] = useState<ProjectedProvince | null>(null);
  const [hoveredEst, setHoveredEst] = useState<EstablishmentProfile | null>(null);
  const [showSelectorDropdown, setShowSelectorDropdown] = useState(false);
  const [zoomLevel, setZoomLevel] = useState<number>(1);
  const [showLabels, setShowLabels] = useState<boolean>(true);
  const [jurisdictionNotice, setJurisdictionNotice] = useState<string | null>(null);
  const [nationalOverviewActive, setNationalOverviewActive] = useState<boolean>(false);
  const [, setStoreVersion] = useState(0);

  useEffect(() => {
    return pnapStore.subscribe(() => setStoreVersion((v) => v + 1));
  }, []);

  const hasGlobalScope =
    userRole === 'CENTRAL_ADMIN' ||
    (userRole === 'AUDITOR_INSPECTOR' && userAssignedProvince === 'all');

  // Sempre que o utilizador muda para escopo provincial/unidade, garante foco isolado na província
  useEffect(() => {
    if (!hasGlobalScope) {
      setNationalOverviewActive(false);
    }
    setZoomLevel(1);
    setHoveredEst(null);
    setHoveredProvince(null);
    setShowSelectorDropdown(false);
  }, [hasGlobalScope, selectedProvinceId]);

  const isProvinceAllowed = (provId: string) => {
    if (hasGlobalScope) return true;
    return provId === userAssignedProvince;
  };

  const showBlockedProvinceNotice = (provName: string) => {
    const assignedName = PROVINCES_DATA[userAssignedProvince]?.name || userAssignedProvince;
    setJurisdictionNotice(
      `Jurisdição restrita a ${assignedName}: acesso direto a ${provName} negado. Utilize a barra universal de pesquisa acima do mapa.`
    );
  };

  const handleProvinceClick = (prov: ProjectedProvince) => {
    if (!isProvinceAllowed(prov.provinceId)) {
      showBlockedProvinceNotice(prov.name);
      return;
    }
    setJurisdictionNotice(null);
    onSelectProvince(prov.provinceId);
    if (hasGlobalScope && nationalOverviewActive) {
      setNationalOverviewActive(false);
    }
  };

  const isProvincialFocus = !hasGlobalScope || !nationalOverviewActive;
  const currentProvinceMeta = PROVINCES_DATA[selectedProvinceId];
  const currentStats = pnapStore.getProvinceStats(selectedProvinceId);
  const establishments = pnapStore.getEstablishments(selectedProvinceId);

  const selectedProjected = ANGOLA_PROJECTED_PROVINCES.find(
    (p) => p.provinceId === selectedProvinceId
  );

  const provinceBounds = useMemo(
    () => getProvinceBounds(selectedProvinceId),
    [selectedProvinceId]
  );

  const activeViewBox = isProvincialFocus ? provinceBounds.viewBox : '0 0 500 550';

  // Fator de escala para manter espessuras, pinos e fontes proporcionais ao recorte provincial
  const vbParts = activeViewBox.split(' ').map(Number);
  const vbWidth = vbParts[2] || 500;
  const scaleFactor = Math.max(0.18, Math.min(1, vbWidth / 500));

  const markerPositions = useMemo(
    () => getEstablishmentMarkerPositions(selectedProvinceId, establishments.length),
    [selectedProvinceId, establishments.length]
  );

  return (
    <div className="flex-1 min-h-0 w-full bg-[#0b192c] text-white rounded-2xl md:rounded-3xl p-2.5 md:p-3.5 shadow-2xl border border-blue-900/40 relative flex flex-col justify-between overflow-hidden">
      {/* Cabeçalho do Mapa */}
      <div className="flex items-center justify-between gap-2 mb-1.5 px-0.5 shrink-0">
        <div className="min-w-0">
          <h2 className="text-[11px] md:text-xs font-bold tracking-wider text-slate-300 uppercase truncate">
            {isProvincialFocus
              ? `Zona Operacional · ${currentProvinceMeta?.name || selectedProvinceId}`
              : 'RDPA 2024 · 21 Províncias'}
          </h2>
          {isProvincialFocus && currentProvinceMeta && (
            <p className="text-[10px] text-slate-400 truncate mt-0.5">
              Capital: {currentProvinceMeta.capital} · {establishments.length}{' '}
              {establishments.length === 1 ? 'unidade prisional' : 'unidades prisionais'}
            </p>
          )}
        </div>

        {/* Métricas essenciais inline sem cápsula pesada */}
        <div className="flex items-center gap-2 text-[10px] md:text-xs font-medium text-slate-300 shrink-0 tabular-nums">
          <span className="font-semibold text-white flex items-center gap-1">
            <MapPin className="w-3 h-3 text-blue-400" />
            {currentProvinceMeta?.shortCode || selectedProvinceId.toUpperCase()}
          </span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span>{currentStats.activeInmates.toLocaleString()} reclusos</span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span
            className={
              currentStats.occupancyRate > 90
                ? 'text-amber-400 font-bold'
                : 'text-emerald-400 font-bold'
            }
          >
            {currentStats.occupancyRate}%
          </span>
        </div>
      </div>

      {/* Aviso inline de isolamento de jurisdição */}
      {jurisdictionNotice && (
        <div className="mb-1.5 px-2.5 py-1.5 rounded-lg bg-amber-950/85 border border-amber-500/60 text-amber-200 text-[11px] flex items-center justify-between gap-2 shrink-0">
          <span className="flex items-center gap-1.5 min-w-0 truncate">
            <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="truncate">{jurisdictionNotice}</span>
          </span>
          <button
            type="button"
            onClick={() => setJurisdictionNotice(null)}
            aria-label="Fechar aviso"
            className="text-amber-300 hover:text-white shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Container Central do Mapa Vetorial */}
      <div className="relative flex-1 min-h-0 bg-[#cde4f0] rounded-xl overflow-hidden shadow-inner flex items-center justify-center border border-blue-950/20">
        <div className="relative w-full h-full flex items-center justify-center p-1">
          {/* Controlos discretos de visualização */}
          <div className="absolute top-2 left-2 z-10 flex items-center gap-1 bg-white/85 backdrop-blur rounded-lg p-0.5 shadow border border-slate-300 text-slate-700 text-[10px]">
            <button
              type="button"
              onClick={() => setZoomLevel((z) => Math.min(z + 0.2, 2.2))}
              className="w-6 h-6 flex items-center justify-center hover:bg-slate-200 rounded cursor-pointer"
              title="Ampliar"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoomLevel((z) => Math.max(z - 0.2, 0.8))}
              className="w-6 h-6 flex items-center justify-center hover:bg-slate-200 rounded cursor-pointer"
              title="Reduzir"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setZoomLevel(1);
                setShowLabels((l) => !l);
              }}
              className="w-6 h-6 flex items-center justify-center hover:bg-slate-200 rounded cursor-pointer"
              title="Repor enquadramento e rótulos"
            >
              <RotateCcw className="w-3 h-3" />
            </button>

            {hasGlobalScope && (
              <button
                type="button"
                onClick={() => {
                  setZoomLevel(1);
                  setNationalOverviewActive((prev) => !prev);
                }}
                className="h-6 px-2 flex items-center gap-1 bg-slate-800 text-white hover:bg-slate-900 rounded font-semibold cursor-pointer ml-0.5"
                title={
                  isProvincialFocus
                    ? 'Ver mapa completo de Angola (21 províncias)'
                    : 'Focar província selecionada'
                }
              >
                <Globe className="w-3 h-3" />
                <span>{isProvincialFocus ? 'Angola (21)' : 'Focar Província'}</span>
              </button>
            )}
          </div>

          {/* SVG Cartográfico RDPA 2024 */}
          <svg
            viewBox={activeViewBox}
            className="w-full h-full max-h-full filter drop-shadow-sm select-none transition-transform duration-200"
            style={{ transform: `scale(${zoomLevel})`, maxHeight: '100%' }}
          >
            <defs>
              <filter id="glow-selected" x="-20%" y="-20%" width="140%" height="140%">
                <feDropShadow
                  dx="0"
                  dy={2 * scaleFactor}
                  stdDeviation={3 * scaleFactor}
                  floodColor="#1e40af"
                  floodOpacity="0.45"
                />
              </filter>
              <pattern id="sea-waves" width="20" height="20" patternUnits="userSpaceOnUse">
                <path
                  d="M 0 10 Q 5 7 10 10 T 20 10"
                  fill="none"
                  stroke="#b6dcf0"
                  strokeWidth="0.8"
                  opacity="0.6"
                />
              </pattern>
            </defs>

            {/* Oceano Atlântico (visível na vista nacional ou províncias costeiras) */}
            <rect x="0" y="0" width="130" height="550" fill="url(#sea-waves)" opacity="0.5" />

            {!isProvincialFocus && (
              <g className="select-none pointer-events-none">
                <text
                  x="25"
                  y="240"
                  fill="#0284c7"
                  fontSize="11"
                  fontWeight="700"
                  letterSpacing="2"
                  fontStyle="italic"
                  opacity="0.75"
                  transform="rotate(-90 25 240)"
                >
                  ATLANTIC OCEAN
                </text>
                <text x="28" y="22" fill="#64748b" fontSize="8" fontWeight="600" letterSpacing="0.5" opacity="0.7">
                  REP. OF CONGO
                </text>
                <text x="270" y="75" fill="#64748b" fontSize="9.5" fontWeight="700" letterSpacing="1" opacity="0.7">
                  DEMOCRATIC REPUBLIC
                </text>
                <text x="290" y="90" fill="#64748b" fontSize="8.5" fontWeight="700" letterSpacing="1" opacity="0.7">
                  OF THE CONGO
                </text>
                <text x="440" y="475" fill="#64748b" fontSize="9" fontWeight="700" letterSpacing="1" opacity="0.7">
                  ZAMBIA
                </text>
                <text x="210" y="542" fill="#64748b" fontSize="9" fontWeight="700" letterSpacing="1" opacity="0.7">
                  NAMIBIA
                </text>
              </g>
            )}

            {/* Polígonos das Províncias */}
            {ANGOLA_PROJECTED_PROVINCES.map((prov) => {
              const isSelected = selectedProvinceId === prov.provinceId;
              const isHovered = hoveredProvince?.provinceId === prov.provinceId;
              const allowed = isProvinceAllowed(prov.provinceId);

              // No modo provincial isolado, vizinhas ficam apenas como contorno geográfico ténue
              if (isProvincialFocus && !isSelected) {
                return (
                  <g key={prov.code} className="pointer-events-none">
                    <path
                      d={prov.pathD}
                      fill="#e2e8f0"
                      stroke="#94a3b8"
                      strokeWidth={0.7 * scaleFactor}
                      strokeLinejoin="round"
                      strokeLinecap="round"
                      opacity={0.42}
                    />
                    {showLabels && (
                      <text
                        x={prov.center[0]}
                        y={prov.center[1]}
                        fill="#64748b"
                        fontSize={6.5 * scaleFactor}
                        fontWeight="600"
                        textAnchor="middle"
                        dominantBaseline="middle"
                        opacity={0.55}
                      >
                        {prov.name}
                      </text>
                    )}
                  </g>
                );
              }

              let fill = prov.fillColor;
              if (isSelected) {
                fill = isProvincialFocus ? '#1d4ed8' : '#2563eb';
              } else if (isHovered) {
                fill = '#60a5fa';
              } else if (!allowed && !hasGlobalScope) {
                fill = '#cbd5e1';
              }

              return (
                <g
                  key={prov.code}
                  className={isProvincialFocus ? 'cursor-default' : 'cursor-pointer transition-all duration-150'}
                  onMouseEnter={() => {
                    if (!isProvincialFocus) setHoveredProvince(prov);
                  }}
                  onMouseLeave={() => setHoveredProvince(null)}
                  onClick={() => {
                    if (!isProvincialFocus) handleProvinceClick(prov);
                  }}
                >
                  <path
                    d={prov.pathD}
                    fill={fill}
                    stroke={isSelected ? '#1e3a8a' : isHovered ? '#1d4ed8' : '#64748b'}
                    strokeWidth={(isSelected ? 2.4 : isHovered ? 1.8 : 0.8) * scaleFactor}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    filter={isSelected ? 'url(#glow-selected)' : undefined}
                    className="transition-colors duration-150"
                    opacity={!allowed && !hasGlobalScope && !isProvincialFocus ? 0.65 : 1}
                  />

                  {showLabels && !isProvincialFocus && (
                    <text
                      x={prov.center[0]}
                      y={prov.center[1]}
                      fill={isSelected ? '#ffffff' : '#1e293b'}
                      fontSize={
                        prov.code === 'LUA' || prov.code === 'ICB' || prov.code === 'CAB'
                          ? '7.5'
                          : '8.5'
                      }
                      fontWeight={isSelected ? '800' : '600'}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      className="pointer-events-none select-none drop-shadow-[0_1px_1px_rgba(255,255,255,0.7)]"
                    >
                      {prov.name}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Marcadores dos Estabelecimentos Prisionais no Mapa Provincial Isolado */}
            {isProvincialFocus && selectedProjected && (
              <g>
                {showLabels && (
                  <text
                    x={selectedProjected.center[0]}
                    y={provinceBounds.minY + Math.max(8 * scaleFactor, provinceBounds.height * 0.14)}
                    fill="#eff6ff"
                    fontSize={12 * scaleFactor}
                    fontWeight="800"
                    textAnchor="middle"
                    dominantBaseline="middle"
                    className="pointer-events-none select-none"
                    style={{ textShadow: '0 1px 2px rgba(15,23,42,0.8)' }}
                  >
                    {selectedProjected.name.toUpperCase()}
                  </text>
                )}

                {establishments.map((est, idx) => {
                  const pos = markerPositions[idx] || selectedProjected.center;
                  const isEstSelected = selectedEstablishmentId === est.establishmentId;
                  const isEstHovered = hoveredEst?.establishmentId === est.establishmentId;
                  const occPct = Math.round(
                    (est.activeInmatesCount / Math.max(1, est.totalCapacity)) * 100
                  );
                  const markerColor =
                    isEstSelected || isEstHovered
                      ? '#f59e0b'
                      : occPct >= 92
                      ? '#ef4444'
                      : '#10b981';
                  const r = (isEstSelected || isEstHovered ? 6.2 : 4.8) * scaleFactor;

                  return (
                    <g
                      key={est.establishmentId}
                      className="cursor-pointer"
                      onMouseEnter={() => setHoveredEst(est)}
                      onMouseLeave={() => setHoveredEst(null)}
                      onClick={() => onSelectEstablishment?.(est)}
                    >
                      <circle
                        cx={pos[0]}
                        cy={pos[1]}
                        r={r * 1.6}
                        fill={markerColor}
                        opacity={0.22}
                      />
                      <circle
                        cx={pos[0]}
                        cy={pos[1]}
                        r={r}
                        fill={markerColor}
                        stroke="#ffffff"
                        strokeWidth={1.6 * scaleFactor}
                      />
                      {showLabels && (
                        <g className="pointer-events-none select-none">
                          <text
                            x={pos[0]}
                            y={pos[1] + r + 7.5 * scaleFactor}
                            fill="#ffffff"
                            fontSize={7.2 * scaleFactor}
                            fontWeight="700"
                            textAnchor="middle"
                            style={{ textShadow: '0 1px 2px rgba(15,23,42,0.95)' }}
                          >
                            {est.code}
                          </text>
                        </g>
                      )}
                    </g>
                  );
                })}
              </g>
            )}

            {/* Marcador simples na vista nacional */}
            {!isProvincialFocus && selectedProjected && (
              <g className="pointer-events-none">
                <circle
                  cx={selectedProjected.center[0]}
                  cy={selectedProjected.center[1] - 8}
                  r="4"
                  fill="#ef4444"
                  stroke="#ffffff"
                  strokeWidth="1.5"
                />
              </g>
            )}
          </svg>

          {/* Tooltip do Estabelecimento no Mapa Provincial */}
          {isProvincialFocus && hoveredEst && (
            <div className="absolute top-2 right-2 bg-slate-900/95 text-white text-xs px-3 py-2.5 rounded-xl shadow-2xl pointer-events-none border border-slate-700 z-20 backdrop-blur max-w-[235px]">
              <div className="font-bold flex items-center justify-between gap-2 text-blue-300 pb-1 border-b border-slate-800">
                <span className="flex items-center gap-1.5 truncate">
                  <Building2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{hoveredEst.name}</span>
                </span>
                <span className="text-[10px] text-slate-400 font-mono shrink-0">
                  {hoveredEst.code}
                </span>
              </div>
              <div className="mt-1.5 space-y-1 text-[11px]">
                <div className="flex justify-between text-slate-300">
                  <span>População / Lotação:</span>
                  <strong className="text-white tabular-nums">
                    {hoveredEst.activeInmatesCount} / {hoveredEst.totalCapacity}
                  </strong>
                </div>
                <div className="flex justify-between text-slate-300">
                  <span>Segurança:</span>
                  <strong className="text-amber-300">{hoveredEst.securityLevel}</strong>
                </div>
                <div className="text-[10px] text-slate-400 truncate pt-0.5">
                  {hoveredEst.directorName}
                </div>
              </div>
            </div>
          )}

          {/* Tooltip Provincial na vista nacional */}
          {!isProvincialFocus && hoveredProvince && (
            <div className="absolute top-2 right-2 bg-slate-900/95 text-white text-xs px-3 py-2.5 rounded-xl shadow-2xl pointer-events-none border border-slate-700 z-20 backdrop-blur max-w-[210px]">
              <div className="font-bold flex items-center justify-between text-blue-400 pb-1 border-b border-slate-800">
                <span className="flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5" />
                  {hoveredProvince.name}
                </span>
                <span className="text-[10px] text-slate-400 font-mono">
                  ({hoveredProvince.code})
                </span>
              </div>
              <div className="mt-1.5 space-y-1 tabular-nums">
                <div className="text-[11px] text-slate-300 flex justify-between">
                  <span>Reclusos ativos:</span>
                  <strong className="text-white">
                    {pnapStore.getProvinceStats(hoveredProvince.provinceId).activeInmates.toLocaleString()}
                  </strong>
                </div>
                <div className="text-[11px] text-slate-300 flex justify-between">
                  <span>Ocupação:</span>
                  <strong className="text-emerald-400">
                    {pnapStore.getProvinceStats(hoveredProvince.provinceId).occupancyRate}%
                  </strong>
                </div>
                <div className="text-[10px] text-slate-400 flex justify-between">
                  <span>Estabelecimentos:</span>
                  <span className="text-slate-200">
                    {pnapStore.getProvinceStats(hoveredProvince.provinceId).establishmentsCount}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Rodapé do Mapa: Lista rápida de unidades no modo provincial OU selector nacional quando Global */}
      {isProvincialFocus ? (
        <div className="mt-2 pt-2 border-t border-blue-900/40 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300 shrink-0">
          <div className="flex items-center gap-2 min-w-0 truncate">
            <span className="font-semibold text-white truncate">
              {currentProvinceMeta?.delegadoProvincial || `Comando Provincial · ${currentProvinceMeta?.name}`}
            </span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span className="text-slate-400 truncate tabular-nums">
              Emergência: {currentProvinceMeta?.contactEmergency || 'N/D'}
            </span>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            {establishments.map((est) => {
              const active = selectedEstablishmentId === est.establishmentId;
              return (
                <button
                  key={est.establishmentId}
                  type="button"
                  onClick={() => onSelectEstablishment?.(est)}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border transition-colors cursor-pointer ${
                    active
                      ? 'bg-blue-600 text-white border-blue-400'
                      : 'bg-[#10233f] text-slate-300 border-blue-900/60 hover:bg-[#163055] hover:text-white'
                  }`}
                >
                  {est.code}
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="mt-2.5 relative shrink-0">
          <button
            type="button"
            onClick={() => setShowSelectorDropdown(!showSelectorDropdown)}
            className="w-full bg-[#0d1d33] hover:bg-[#132847] text-slate-300 hover:text-white text-xs md:text-sm py-2 px-4 rounded-xl flex items-center justify-center gap-2 border border-blue-900/50 transition-all cursor-pointer shadow-sm group"
          >
            <span className="font-medium text-slate-300 group-hover:text-white">
              Focar província
            </span>
            <span className="text-blue-400 font-bold">
              ({currentProvinceMeta?.name || 'Luanda'})
            </span>
            <ChevronDown
              className={`w-3.5 h-3.5 text-slate-400 group-hover:text-white transition-transform ${
                showSelectorDropdown ? 'rotate-180' : ''
              }`}
            />
          </button>

          {showSelectorDropdown && (
            <div className="absolute bottom-full mb-2 left-0 right-0 bg-[#0d1d33] border border-blue-700/60 rounded-2xl shadow-2xl p-2.5 z-30 max-h-72 overflow-y-auto">
              <div className="flex items-center justify-between px-3 py-1.5 border-b border-blue-900/60 mb-2">
                <span className="text-[11px] text-slate-300 font-bold uppercase tracking-wider">
                  Divisão Territorial RDPA 2024 (21 Províncias)
                </span>
                <span className="text-[10px] text-blue-400">Acesso Global</span>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-1.5">
                {ANGOLA_PROJECTED_PROVINCES.map((prov) => {
                  const isSelected = selectedProvinceId === prov.provinceId;
                  return (
                    <button
                      key={prov.code}
                      type="button"
                      onClick={() => {
                        onSelectProvince(prov.provinceId);
                        setNationalOverviewActive(false);
                        setShowSelectorDropdown(false);
                      }}
                      className={`px-3 py-2 rounded-xl text-left text-xs flex items-center justify-between transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-blue-600 text-white font-bold shadow-md'
                          : 'hover:bg-blue-950/70 text-slate-200 bg-slate-900/40'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 truncate">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0 border border-slate-600"
                          style={{ backgroundColor: prov.fillColor }}
                        />
                        <span className="truncate">{prov.name}</span>
                      </div>
                      {isSelected && <CheckCircle2 className="w-3.5 h-3.5 text-white shrink-0 ml-1" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
