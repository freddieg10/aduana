import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { DIGITADORES, GESTORES, REMARK_ESTANDAR, TASA_CAMBIO_DEFAULT } from '../data/catalogos';
import { ISC_MONTOS_DEFAULT } from '../data/isc';
import type { MontosIsc } from '../utils/tasas';
import type { ExcepcionRemark } from '../utils/remarkSiga';

export interface TarifaServicio {
  id: string;
  servicio: string;
  precio: number;
  moneda: 'DOP' | 'USD';
  notas: string;
}

export interface SettingsState {
  /** RD$ per USD used for new expedientes. */
  tasaUsd: number;
  tasaUsdActualizada: string;
  /**
   * Days after arrival before the Art. 52 surcharge applies. The DGA gives importers a
   * window to file after the goods arrive; past it the declaration carries a recargo.
   * Confirm the exact figure with the DGA before relying on the reports.
   */
  diasArt52: number;
  tarifario: TarifaServicio[];
  /**
   * ISC specific amounts for alcohol and cigarettes. DGII re-indexes them every quarter, so
   * the admin keeps them current; a preliquidación freezes the values it was run with.
   */
  iscMontos: MontosIsc;
  digitadores: string[];
  gestores: string[];
  /**
   * The standard Observación SIGA (the DUA's Remark). New expedientes and Excel imports start
   * with it; each expediente keeps its own copy, so changing it here does not rewrite old files.
   */
  remarkSiga: string;
  /** Clients whose expedientes start with another text, one entry per client. */
  remarkExcepciones: ExcepcionRemark[];

  setTasaUsd: (tasa: number) => void;
  setDiasArt52: (dias: number) => void;
  setIscMontos: (m: Partial<MontosIsc>) => void;
  addTarifa: (t: Omit<TarifaServicio, 'id'>) => void;
  updateTarifa: (id: string, t: Partial<TarifaServicio>) => void;
  removeTarifa: (id: string) => void;
  setDigitadores: (nombres: string[]) => void;
  setGestores: (nombres: string[]) => void;
  setRemarkSiga: (texto: string) => void;
  /** Adds the client's exception, or replaces the one it has. */
  setRemarkExcepcion: (x: ExcepcionRemark) => void;
  removeRemarkExcepcion: (clienteKey: string) => void;
  resetToSeed: () => void;
}

const SEED_TARIFARIO: TarifaServicio[] = [
  { id: 'tf-1', servicio: 'Gestión de despacho a consumo', precio: 8500, moneda: 'DOP', notas: 'Por expediente' },
  { id: 'tf-2', servicio: 'Renglón adicional', precio: 150, moneda: 'DOP', notas: 'A partir del renglón 11' },
  { id: 'tf-3', servicio: 'Manejo de contenedor', precio: 3500, moneda: 'DOP', notas: 'Por contenedor' },
  { id: 'tf-4', servicio: 'Trámite VUCE / permisos', precio: 2500, moneda: 'DOP', notas: 'Por permiso' },
  { id: 'tf-5', servicio: 'Despacho urgente', precio: 100, moneda: 'USD', notas: 'Fuera de horario' },
];

const SEED: Pick<SettingsState, 'tasaUsd' | 'tasaUsdActualizada' | 'diasArt52' | 'tarifario' | 'iscMontos' | 'digitadores' | 'gestores' | 'remarkSiga' | 'remarkExcepciones'> = {
  tasaUsd: TASA_CAMBIO_DEFAULT,
  tasaUsdActualizada: '',
  diasArt52: 30,
  tarifario: SEED_TARIFARIO,
  iscMontos: { ...ISC_MONTOS_DEFAULT },
  digitadores: DIGITADORES,
  gestores: GESTORES,
  remarkSiga: REMARK_ESTANDAR,
  remarkExcepciones: [],
};

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      ...SEED,

      setTasaUsd: (tasa) => set({ tasaUsd: tasa, tasaUsdActualizada: new Date().toISOString() }),
      setDiasArt52: (dias) => set({ diasArt52: dias }),
      setIscMontos: (m) => set((s) => ({ iscMontos: { ...s.iscMontos, ...m } })),

      addTarifa: (t) => set((s) => ({ tarifario: [...s.tarifario, { ...t, id: crypto.randomUUID() }] })),
      updateTarifa: (id, t) => set((s) => ({ tarifario: s.tarifario.map((x) => (x.id === id ? { ...x, ...t } : x)) })),
      removeTarifa: (id) => set((s) => ({ tarifario: s.tarifario.filter((x) => x.id !== id) })),

      setDigitadores: (nombres) => set({ digitadores: nombres }),
      setGestores: (nombres) => set({ gestores: nombres }),
      setRemarkSiga: (texto) => set({ remarkSiga: texto }),
      setRemarkExcepcion: (x) => set((s) => ({
        remarkExcepciones: s.remarkExcepciones.some((y) => y.clienteKey === x.clienteKey)
          ? s.remarkExcepciones.map((y) => (y.clienteKey === x.clienteKey ? x : y))
          : [...s.remarkExcepciones, x],
      })),
      removeRemarkExcepcion: (clave) => set((s) => ({ remarkExcepciones: s.remarkExcepciones.filter((x) => x.clienteKey !== clave) })),

      resetToSeed: () => set({ ...SEED }),
    }),
    {
      name: 'aduana-settings',
      version: 1,
      partialize: (s) => ({
        tasaUsd: s.tasaUsd, tasaUsdActualizada: s.tasaUsdActualizada, diasArt52: s.diasArt52,
        tarifario: s.tarifario, iscMontos: s.iscMontos, digitadores: s.digitadores, gestores: s.gestores,
        remarkSiga: s.remarkSiga, remarkExcepciones: s.remarkExcepciones,
      }),
      // A settings blob saved before a field existed keeps that field's default.
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<SettingsState>;
        return { ...current, ...p, iscMontos: { ...current.iscMontos, ...(p.iscMontos ?? {}) } };
      },
    },
  ),
);
