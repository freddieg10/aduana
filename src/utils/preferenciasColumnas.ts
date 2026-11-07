/**
 * Column order and widths of a grid, as the user arranged them. MUI's free DataGrid has
 * resizing but no column reordering (that is a Pro feature), so the order is kept here and
 * applied to the column definitions. Stored per browser like the theme: a display
 * preference, not session data, so it outlives logout.
 */
export interface PreferenciasColumnas {
  orden: string[];
  anchos: Record<string, number>;
}

const VACIAS: PreferenciasColumnas = { orden: [], anchos: {} };
const clave = (grid: string) => `aduana-columnas-${grid}`;

export function cargarPreferencias(grid: string): PreferenciasColumnas {
  try {
    const raw = JSON.parse(localStorage.getItem(clave(grid)) ?? 'null') as Partial<PreferenciasColumnas> | null;
    if (!raw) return VACIAS;
    return {
      orden: Array.isArray(raw.orden) ? raw.orden.filter((f): f is string => typeof f === 'string') : [],
      anchos: raw.anchos && typeof raw.anchos === 'object' ? raw.anchos : {},
    };
  } catch {
    return VACIAS;
  }
}

export function guardarPreferencias(grid: string, prefs: PreferenciasColumnas): void {
  try {
    if (prefs.orden.length === 0 && Object.keys(prefs.anchos).length === 0) localStorage.removeItem(clave(grid));
    else localStorage.setItem(clave(grid), JSON.stringify(prefs));
  } catch {
    // storage unavailable (private mode, quota): the arrangement just does not persist
  }
}

/**
 * The columns in the saved order. Columns the saved order does not know (added in a later
 * version) keep their default position relative to their neighbours; saved fields that no
 * longer exist are ignored. `fijas` stay where they are defined.
 */
export function ordenarColumnas<T extends { field: string }>(columnas: T[], orden: string[], fijas: string[] = []): T[] {
  const movibles = columnas.filter((c) => !fijas.includes(c.field));
  const conocidas = orden.filter((f) => movibles.some((c) => c.field === f));
  const resultado = conocidas.map((f) => movibles.find((c) => c.field === f)!);
  movibles.forEach((c, i) => {
    if (conocidas.includes(c.field)) return;
    // after the closest preceding column that is already placed
    const anterior = movibles.slice(0, i).reverse().find((x) => resultado.includes(x));
    resultado.splice(anterior ? resultado.indexOf(anterior) + 1 : 0, 0, c);
  });
  return columnas.map((c) => (fijas.includes(c.field) ? c : resultado.shift()!));
}

/** The order after moving `campo` onto `destino`'s place (drag and drop). */
export function moverAntesDe(orden: string[], campo: string, destino: string): string[] {
  if (campo === destino || !orden.includes(campo) || !orden.includes(destino)) return orden;
  const sin = orden.filter((f) => f !== campo);
  const desde = orden.indexOf(campo);
  const hasta = orden.indexOf(destino);
  // Dragging right drops after the target, dragging left drops before it, as users expect.
  sin.splice(sin.indexOf(destino) + (desde < hasta ? 1 : 0), 0, campo);
  return sin;
}

/** The order after moving `campo` one place left (-1) or right (+1). */
export function moverUnPaso(orden: string[], campo: string, paso: -1 | 1): string[] {
  const i = orden.indexOf(campo);
  const j = i + paso;
  if (i < 0 || j < 0 || j >= orden.length) return orden;
  const nuevo = [...orden];
  [nuevo[i], nuevo[j]] = [nuevo[j], nuevo[i]];
  return nuevo;
}
