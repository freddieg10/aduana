import { ExpedienteStatus } from '../types';

/** Every status, in the order the dropdowns and the portal list them. */
export const ORDEN_ESTADOS: ExpedienteStatus[] = Object.values(ExpedienteStatus);

/**
 * The level of each status (Freddie, 2026-12-23). The level is what drives everything else: the
 * progress percentage, the colour, and which files count as filed. Statuses that share a level
 * are alternatives at the same point of the process, so they share the percentage and colour.
 */
export const NIVEL_ESTADO: Record<ExpedienteStatus, number> = {
  [ExpedienteStatus.Registrado]: 0,
  [ExpedienteStatus.Manifestado]: 0,
  [ExpedienteStatus.PendienteInfo]: 1,
  [ExpedienteStatus.PreLiquidadoPendInfo]: 1,
  [ExpedienteStatus.PreLiquidado]: 2,
  [ExpedienteStatus.PreLiquidacionAprobada]: 3,
  [ExpedienteStatus.PendAprobaciones]: 3,
  [ExpedienteStatus.Presentado]: 4,
  [ExpedienteStatus.EnVerificacion]: 5,
  [ExpedienteStatus.Verificado]: 6,
  [ExpedienteStatus.EnEsperaPagoImpuestos]: 6,
  [ExpedienteStatus.Despacho]: 7,
  [ExpedienteStatus.Completo]: 8,
};

const NIVEL_MAXIMO = Math.max(...Object.values(NIVEL_ESTADO));

/** Background and text colour of each level; levels 2 and 3 are the exact values Freddie gave. */
const COLORES_NIVEL: { fondo: string; texto: string }[] = [
  { fondo: '#FDDBD4', texto: '#8B3020' },
  { fondo: '#FFE07A', texto: '#7A5400' },
  { fondo: '#bfe1f6', texto: '#0B3C5D' },
  { fondo: '#c6dbe1', texto: '#1F3D47' },
  { fondo: '#E0F4C8', texto: '#205000' },
  { fondo: '#C4E8A0', texto: '#205000' },
  { fondo: '#A0D478', texto: '#205000' },
  { fondo: '#4DB87A', texto: '#00280A' },
  { fondo: '#1A5C38', texto: '#ffffff' },
];

/** Level of a status; -1 for a value that is not a status. */
export const nivelEstado = (s: string): number => NIVEL_ESTADO[s as ExpedienteStatus] ?? -1;

/** The one colour map of the app: list, dashboard, detail, portal and reports all use it. */
export const colorEstado = (s: string) => COLORES_NIVEL[Math.max(0, nivelEstado(s))];

/** Statuses grouped by level, for the portal's stepper: one step per level. */
export const ESTADOS_POR_NIVEL: ExpedienteStatus[][] = Array.from({ length: NIVEL_MAXIMO + 1 }, (_, nivel) =>
  ORDEN_ESTADOS.filter((s) => NIVEL_ESTADO[s] === nivel));

/**
 * Each status as Freddie listed it. The screen shows the i18n label; these are what a
 * spreadsheet may carry, so the importer accepts them too.
 */
export const NOMBRES_ESTADO: Record<ExpedienteStatus, string> = {
  [ExpedienteStatus.Registrado]: 'REGISTRADO',
  [ExpedienteStatus.Manifestado]: 'MANIFESTADO',
  [ExpedienteStatus.PendienteInfo]: 'PENDIENTE INFORMACIÓN',
  [ExpedienteStatus.PreLiquidadoPendInfo]: 'PRE-LIQUIDADO PEND. INFO.',
  [ExpedienteStatus.PreLiquidado]: 'PRE-LIQUIDADO',
  [ExpedienteStatus.PreLiquidacionAprobada]: 'PRE-LIQUIDACIÓN APROBADA',
  [ExpedienteStatus.PendAprobaciones]: 'PEND. APROBACIONES VUCE/DGA',
  [ExpedienteStatus.Presentado]: 'PRESENTADO',
  [ExpedienteStatus.EnVerificacion]: 'EN VERIFICACION',
  [ExpedienteStatus.Verificado]: 'VERIFICADO',
  [ExpedienteStatus.EnEsperaPagoImpuestos]: 'EN ESPERA DE PAGO DE IMPUESTOS',
  [ExpedienteStatus.Despacho]: 'DESPACHO',
  [ExpedienteStatus.Completo]: 'COMPLETO',
};

/** Progress of a file, from its status alone: level 0 is 0% and the last level 100%. */
export const computeProgress = (status: string): number =>
  Math.round((Math.max(0, nivelEstado(status)) / NIVEL_MAXIMO) * 100);

const NIVEL_PRESENTADO = NIVEL_ESTADO[ExpedienteStatus.Presentado];

/** A file at this status must carry its No. Declaración (filled in Info. Adicional). */
export const requiereNoDeclaracion = (s: string): boolean => nivelEstado(s) >= NIVEL_PRESENTADO;

/** Presentado and every status after it: the declaration has been filed with the DGA. */
export const ESTADOS_PRESENTADOS = new Set<ExpedienteStatus>(ORDEN_ESTADOS.filter(requiereNoDeclaracion));

/** Statuses before Presentado: the file has not been filed yet. */
export const antesDePresentado = (s: string): boolean => nivelEstado(s) >= 0 && !requiereNoDeclaracion(s);

/** The status a file may take given its declaration number: from Presentado on it needs one. */
export const estadoPermitido = (s: string, noDeclaracion: string): boolean =>
  !requiereNoDeclaracion(s) || noDeclaracion.trim() !== '';

/** Values used by earlier status lists; `migrateExpediente` rewrites them. */
export const ESTADO_LEGACY: Record<string, ExpedienteStatus> = {
  proceso_verificacion: ExpedienteStatus.EnVerificacion,
  // "En espera de aprobaciones" (2026-12-17) became "Pend. aprobaciones VUCE/DGA".
  en_espera_aprobaciones: ExpedienteStatus.PendAprobaciones,
};
