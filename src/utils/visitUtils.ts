import type { InmateVisit, VisitRecord } from '../types/pnap';

export const ANGOLA_TIMEZONE = 'Africa/Luanda';

export function normalizeVisitorBi(raw?: string): string {
  return (raw || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function isVisitInsideUnit(
  visit: Pick<InmateVisit | VisitRecord, 'inspectionPassed' | 'exitAt' | 'status'>
): boolean {
  if (!visit.inspectionPassed) return false;
  if (visit.exitAt && visit.exitAt.trim() !== '') return false;
  if (visit.status === 'CANCELADA' || visit.status === 'CONCLUIDA') return false;
  return true;
}

export function getLuandaDateIso(dateInput: string | number | Date = Date.now()): string {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: ANGOLA_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(new Date());
  }
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: ANGOLA_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(d);
}

export function formatLuandaTime(enteredAt?: string, fallbackDate?: string): string {
  const raw = (enteredAt || '').trim();
  if (raw) {
    const ms = Date.parse(raw);
    if (!Number.isNaN(ms)) {
      return new Intl.DateTimeFormat('en-GB', {
        timeZone: ANGOLA_TIMEZONE,
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
      }).format(new Date(ms));
    }
  }
  return fallbackDate ? `${fallbackDate}` : '—';
}

export function getVisitEntryMs(visit: Pick<InmateVisit | VisitRecord, 'enteredAt' | 'date'>): number | null {
  const raw = (visit.enteredAt || '').trim();
  if (raw) {
    const ms = Date.parse(raw);
    if (!Number.isNaN(ms)) return ms;
  }
  const dateOnly = (visit.date || '').trim().slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateOnly)) {
    const ms = Date.parse(`${dateOnly}T09:00:00+01:00`);
    if (!Number.isNaN(ms)) return ms;
  }
  return null;
}

export function formatVisitElapsed(
  enteredAt?: string,
  fallbackDate?: string,
  nowMs: number = Date.now()
): string {
  const entryMs = getVisitEntryMs({ enteredAt, date: fallbackDate || '' });
  if (entryMs === null) return '—';
  const totalMinutes = Math.max(0, Math.floor((nowMs - entryMs) / 60_000));
  if (totalMinutes < 60) {
    return `${totalMinutes} min`;
  }
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return mins === 0 ? `${hours} h` : `${hours} h ${mins} min`;
}

export function isVisitCompletedTodayLuanda(
  visit: Pick<InmateVisit | VisitRecord, 'exitAt' | 'status'>,
  nowMs: number = Date.now()
): boolean {
  if (!visit.exitAt || !visit.exitAt.trim() || visit.status === 'CANCELADA') {
    return false;
  }
  return getLuandaDateIso(visit.exitAt) === getLuandaDateIso(nowMs);
}

export function doesVisitMatchVisitor(
  visit: Pick<InmateVisit | VisitRecord, 'visitorId' | 'visitorBi'>,
  visitor: { visitorId: string; biNumber?: string },
  knownVisitorBiById?: Map<string, string>
): boolean {
  if (visit.visitorId && visitor.visitorId && visit.visitorId === visitor.visitorId) {
    return true;
  }
  const visitBi = normalizeVisitorBi(visit.visitorBi || knownVisitorBiById?.get(visit.visitorId));
  const targetBi = normalizeVisitorBi(visitor.biNumber);
  return Boolean(visitBi && targetBi && visitBi === targetBi);
}
