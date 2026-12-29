import { useRelacionadosStore } from '../store/relacionadosStore';
import { guardarArchivo } from './guardarArchivo';
import { NOMBRE_PLANILLA, construirPlanillaBase } from './planilla';

/** Saves the planilla base with today's suplidores and clientes in its lists. */
export function descargarPlanillaBase() {
  const { clientes, suplidores } = useRelacionadosStore.getState();
  return guardarArchivo(new Blob([construirPlanillaBase({ clientes, suplidores })]), NOMBRE_PLANILLA);
}
