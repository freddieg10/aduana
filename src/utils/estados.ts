import { ExpedienteStatus } from '../types';

/**
 * The expediente lifecycle. Its order is the order of `ExpedienteStatus`, and it drives three
 * rules: the progress percentage, which statuses need a No. Declaración, and which files count
 * as not yet filed (ETA highlighting, Art. 52, the dashboard's "pendientes").
 */
export const ORDEN_ESTADOS: ExpedienteStatus[] = Object.values(ExpedienteStatus);

/**
 * Each status as Freddie listed it (2026-12-17). The screen shows the i18n label; these are what
 * a spreadsheet may carry, so the importer accepts them too.
 */
export const NOMBRES_ESTADO: Record<ExpedienteStatus, string> = {
  [ExpedienteStatus.Registrado]: 'REGISTRADO',
  [ExpedienteStatus.Manifestado]: 'MANIFESTADO',
  [ExpedienteStatus.PendienteInfo]: 'PENDIENTE INFORMACIÓN',
  [ExpedienteStatus.EnEsperaAprobaciones]: 'EN ESPERA DE APROBACIONES',
  [ExpedienteStatus.PreLiquidado]: 'PRE-LIQUIDADO',
  [ExpedienteStatus.Presentado]: 'PRESENTADO',
  [ExpedienteStatus.EnVerificacion]: 'EN VERIFICACION',
  [ExpedienteStatus.Verificado]: 'VERIFICADO',
  [ExpedienteStatus.EnEsperaPagoImpuestos]: 'EN ESPERA DE PAGO DE IMPUESTOS',
  [ExpedienteStatus.Despacho]: 'DESPACHO',
  [ExpedienteStatus.Completo]: 'COMPLETO',
};

/** Position of a status in the lifecycle; -1 for a value that is not a status. */
export const indiceEstado = (s: string): number => ORDEN_ESTADOS.indexOf(s as ExpedienteStatus);

/**
 * Progress of a file, from its status alone: Registrado is 0% and Completo 100%, in equal
 * steps (ten statuses after the first, so 10% each). Replaces the old checklist count.
 */
export function computeProgress(status: string): number {
  const i = indiceEstado(status);
  if (i <= 0) return 0;
  return Math.round((i / (ORDEN_ESTADOS.length - 1)) * 100);
}

const PRESENTADO = indiceEstado(ExpedienteStatus.Presentado);

/** Presentado and every status after it: the declaration has been filed with the DGA. */
export const ESTADOS_PRESENTADOS = new Set<ExpedienteStatus>(ORDEN_ESTADOS.slice(PRESENTADO));

/** A file at this status must carry its No. Declaración (filled in Info. Adicional). */
export const requiereNoDeclaracion = (s: string): boolean => indiceEstado(s) >= PRESENTADO;

/** Statuses before Presentado: the file has not been filed yet. */
export const antesDePresentado = (s: string): boolean => {
  const i = indiceEstado(s);
  return i >= 0 && i < PRESENTADO;
};

/** The status a file may take given its declaration number: from Presentado on it needs one. */
export const estadoPermitido = (s: string, noDeclaracion: string): boolean =>
  !requiereNoDeclaracion(s) || noDeclaracion.trim() !== '';

/** Values used before the status list of 2026-12-17; `migrateExpediente` rewrites them. */
export const ESTADO_LEGACY: Record<string, ExpedienteStatus> = {
  proceso_verificacion: ExpedienteStatus.EnVerificacion,
};
