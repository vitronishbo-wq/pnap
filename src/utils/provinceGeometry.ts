import { ANGOLA_PROJECTED_PROVINCES } from '../data/angolaVectorMapData';
import type { ProvinceId } from '../types/pnap';

export interface ProvinceBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
  viewBox: string;
}

function parsePathBounds(pathD: string, fallbackCenter: [number, number]): ProvinceBounds {
  const tokens = pathD.match(/-?\d+(?:\.\d+)?/g);
  if (!tokens || tokens.length < 4) {
    const [cx, cy] = fallbackCenter;
    const minX = Math.max(0, cx - 50);
    const minY = Math.max(0, cy - 50);
    return {
      minX,
      minY,
      maxX: minX + 100,
      maxY: minY + 100,
      width: 100,
      height: 100,
      viewBox: `${minX.toFixed(1)} ${minY.toFixed(1)} 100 100`
    };
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (let i = 0; i < tokens.length - 1; i += 2) {
    const x = Number(tokens[i]);
    const y = Number(tokens[i + 1]);
    if (Number.isFinite(x) && Number.isFinite(y)) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }

  const rawW = Math.max(12, maxX - minX);
  const rawH = Math.max(12, maxY - minY);

  // Garante um enquadramento equilibrado mesmo para províncias compactas (ex.: Luanda, Cabinda)
  const padX = Math.max(rawW * 0.24, 16);
  const padY = Math.max(rawH * 0.24, 16);

  let vbW = rawW + padX * 2;
  let vbH = rawH + padY * 2;

  const minSide = 88;
  if (vbW < minSide) vbW = minSide;
  if (vbH < minSide) vbH = minSide;

  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;

  const vbX = Math.max(-10, Math.min(510 - vbW, cx - vbW / 2));
  const vbY = Math.max(-10, Math.min(560 - vbH, cy - vbH / 2));

  return {
    minX,
    minY,
    maxX,
    maxY,
    width: rawW,
    height: rawH,
    viewBox: `${vbX.toFixed(1)} ${vbY.toFixed(1)} ${vbW.toFixed(1)} ${vbH.toFixed(1)}`
  };
}

const BOUNDS_CACHE: Record<string, ProvinceBounds> = {};
for (const prov of ANGOLA_PROJECTED_PROVINCES) {
  BOUNDS_CACHE[prov.provinceId] = parsePathBounds(prov.pathD, prov.center);
}

export function getProvinceBounds(provinceId: ProvinceId): ProvinceBounds {
  return (
    BOUNDS_CACHE[provinceId] || {
      minX: 0,
      minY: 0,
      maxX: 500,
      maxY: 550,
      width: 500,
      height: 550,
      viewBox: '0 0 500 550'
    }
  );
}

export function getProvinceZoomViewBox(provinceId: ProvinceId): string {
  return getProvinceBounds(provinceId).viewBox;
}

/**
 * Calcula posições determinísticas e equilibradas para os marcadores das cadeias
 * dentro da área visível da província selecionada.
 */
export function getEstablishmentMarkerPositions(
  provinceId: ProvinceId,
  count: number
): Array<[number, number]> {
  const projected = ANGOLA_PROJECTED_PROVINCES.find((p) => p.provinceId === provinceId);
  if (!projected || count <= 0) return [];

  const bounds = getProvinceBounds(provinceId);
  const [cx, cy] = projected.center;

  if (count === 1) {
    return [[cx, cy]];
  }

  const spreadX = Math.min(Math.max(bounds.width * 0.22, 6), 24);
  const spreadY = Math.min(Math.max(bounds.height * 0.2, 5), 20);

  const offsets: Array<[number, number]> = [
    [0, -spreadY * 0.35],
    [-spreadX * 0.75, spreadY * 0.45],
    [spreadX * 0.75, spreadY * 0.45],
    [0, spreadY * 0.85],
    [-spreadX * 0.8, -spreadY * 0.6],
    [spreadX * 0.8, -spreadY * 0.6]
  ];

  return Array.from({ length: count }, (_, idx) => {
    const [dx, dy] = offsets[idx % offsets.length];
    return [Number((cx + dx).toFixed(1)), Number((cy + dy).toFixed(1))];
  });
}
