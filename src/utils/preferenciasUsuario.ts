/**
 * Display preferences kept per user (by user id) in this browser. Like the column layout and the
 * theme they are not session data, so they survive logout; unlike those they follow the user,
 * because two people sharing a machine want their own.
 */

/** Rows per page of the expedientes list. */
export const FILAS_POR_PAGINA_DEFAULT = 25;
export const OPCIONES_FILAS_POR_PAGINA = [10, 25, 50, 100];

const CLAVE = 'aduana-filas-por-pagina';

type Almacen = Pick<Storage, 'getItem' | 'setItem'>;

function leer(almacen: Almacen): Record<string, number> {
  try {
    const raw = JSON.parse(almacen.getItem(CLAVE) ?? 'null') as unknown;
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, number>) : {};
  } catch {
    return {};
  }
}

export function leerFilasPorPagina(userId: string | undefined, almacen: Almacen = localStorage): number {
  const n = userId ? leer(almacen)[userId] : undefined;
  return typeof n === 'number' && OPCIONES_FILAS_POR_PAGINA.includes(n) ? n : FILAS_POR_PAGINA_DEFAULT;
}

export function guardarFilasPorPagina(userId: string | undefined, filas: number, almacen: Almacen = localStorage): void {
  if (!userId) return;
  try {
    almacen.setItem(CLAVE, JSON.stringify({ ...leer(almacen), [userId]: filas }));
  } catch {
    // storage unavailable (private mode, quota): the choice just does not persist
  }
}
