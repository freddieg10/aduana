import type { Partida, Suplidor, SuplidorMaestro } from '../types';
import { findCountryByCode } from '../data/countries';
import { normalizeDocumento } from './documento';

const clave = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '');

/** The supplier fields an expediente stores for one registered in Relacionados. */
export const maestroToSuplidor = (m: SuplidorMaestro): Suplidor => ({
  codigo: m.documento, nombre: m.nombre, nacionalidad: findCountryByCode(m.pais)?.nombre ?? '', tipoDocumento: m.tipoDocumento,
});

/**
 * A supplier as a spreadsheet gives it: a name, its tax id, or both. When Relacionados has it,
 * the registered record is used; otherwise it stays as typed.
 */
export function resolverSuplidor(s: Suplidor, maestro: SuplidorMaestro[]): Suplidor {
  const documento = normalizeDocumento(s.codigo);
  const nombre = clave(s.nombre);
  const hit = maestro.find((m) => (documento ? normalizeDocumento(m.documento) === documento
    : Boolean(nombre) && (clave(m.nombre) === nombre || normalizeDocumento(m.documento) === nombre)));
  return hit ? maestroToSuplidor(hit) : s;
}

/**
 * Lines up the renglones' suppliers with the expediente's: a line naming one by its tax id or
 * another spelling gets the registered name, and suppliers the list still lacks are added to it,
 * so a supplier chosen on a line also reaches the declaration.
 */
export function conSuplidoresDeRenglones(
  suplidores: Suplidor[], partidas: Partida[], maestro: SuplidorMaestro[],
): { suplidores: Suplidor[]; partidas: Partida[] } {
  const lista = [...suplidores];
  const enLista = (nombre: string) => lista.find((x) => clave(x.nombre) === clave(nombre));
  const alineadas = partidas.map((p) => {
    if (!p.suplidor) return p;
    let s = enLista(p.suplidor);
    if (!s) {
      const resuelto = resolverSuplidor({ codigo: '', nombre: p.suplidor, nacionalidad: '' }, maestro);
      s = enLista(resuelto.nombre);
      if (!s) { s = resuelto; lista.push(resuelto); }
    }
    return s.nombre === p.suplidor ? p : { ...p, suplidor: s.nombre };
  });
  return { suplidores: lista.length === suplidores.length ? suplidores : lista, partidas: alineadas };
}

/**
 * Who supplied a product: the supplier on its renglón or, when the line names none, the first of
 * the expediente.
 */
export const suplidorDePartida = (p: Partida, suplidores: Suplidor[]): string => p.suplidor || (suplidores[0]?.nombre ?? '');
