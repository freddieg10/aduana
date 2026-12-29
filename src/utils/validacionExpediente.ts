import type { ExpedienteFormData } from '../types';
import { estadoPermitido } from './estados';

/**
 * What stops an expediente from being saved. The create and detail pages disable Guardar and
 * list these, so a rule is enforced the same way whichever page the user is on.
 *  - docEmbarque: required since 2026-11-06.
 *  - tipoDespacho: required since 2026-12-17 (GENERAL by default).
 *  - noDeclaracion: from Presentado on the file needs its declaration number.
 *  - blEnUso: a BL number belongs to one expediente only (2026-12-29); the page looks it up.
 */
export type ErrorExpediente = 'docEmbarque' | 'blEnUso' | 'tipoDespacho' | 'noDeclaracion';

export function validarExpediente(e: Pick<ExpedienteFormData, 'declaracion' | 'status'>, { blEnUso = false } = {}): ErrorExpediente[] {
  const out: ErrorExpediente[] = [];
  if (!e.declaracion.docEmbarque.trim()) out.push('docEmbarque');
  if (blEnUso) out.push('blEnUso');
  if (!e.declaracion.tipoDespacho.trim()) out.push('tipoDespacho');
  if (!estadoPermitido(e.status, e.declaracion.noDeclaracion)) out.push('noDeclaracion');
  return out;
}
