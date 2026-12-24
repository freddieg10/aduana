import type { Expediente } from '../types';
import { aFecha, diasEntre } from './date';
import { ESTADOS_PRESENTADOS, computeProgress } from './estados';

/** Statuses at or past "Presentado" never get ETA highlighting. */
export const ADVANCED_STATUSES = ESTADOS_PRESENTADOS;

export const WARNING_DAYS = 7;

/**
 * DataGrid row class for the ETA rule: orange when the ETA has passed, yellow when it
 * is within WARNING_DAYS, nothing once the file has been filed with DGA.
 */
export function etaRowClass(exp: Pick<Expediente, 'status' | 'declaracion'>, now = Date.now()): '' | 'row-overdue' | 'row-warning' {
  const eta = exp.declaracion?.eta;
  if (!eta || ADVANCED_STATUSES.has(exp.status)) return '';
  const fecha = aFecha(eta);
  if (!fecha) return '';
  // Calendar days: on the ETA day itself the goods arrive today, they are not late yet.
  const daysUntil = diasEntre(new Date(now), fecha);
  if (daysUntil < 0) return 'row-overdue';
  if (daysUntil <= WARNING_DAYS) return 'row-warning';
  return '';
}

/** 0 = still to arrive (today included), 1 = its date has passed, 2 = pending or no date. */
function grupoEta(eta: string, hoy: Date): 0 | 1 | 2 {
  const fecha = aFecha(eta);
  if (!fecha) return 2;
  return diasEntre(hoy, fecha) >= 0 ? 0 : 1;
}

type ConEta = Pick<Expediente, 'status' | 'declaracion'>;

/**
 * Order of the expedientes list by arrival date. Pending ETAs go last in both directions, and
 * files that share a date go from the least to the most advanced. Ascending, the list's default,
 * starts with the next ones to arrive; the ones whose date has passed follow them.
 */
export function compararPorEta(a: ConEta, b: ConEta, direccion: 'asc' | 'desc', now = Date.now()): number {
  const hoy = new Date(now);
  const [etaA, etaB] = [a.declaracion.eta, b.declaracion.eta];
  const [grupoA, grupoB] = [grupoEta(etaA, hoy), grupoEta(etaB, hoy)];
  const avance = computeProgress(a.status) - computeProgress(b.status);
  if (grupoA === 2 || grupoB === 2) return grupoA === grupoB ? avance : grupoA === 2 ? 1 : -1;
  if (direccion === 'asc') return grupoA - grupoB || etaA.localeCompare(etaB) || avance;
  return etaB.localeCompare(etaA) || avance;
}
