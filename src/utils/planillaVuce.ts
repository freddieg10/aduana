import * as XLSX from 'xlsx';
import type { Partida } from '../types';
import { UNIDADES, unidadSiga } from '../data/catalogos';
import { findCountryByName } from '../data/countries';
import { normalizarHs } from './preliquidacion';

/**
 * The workbook VUCE takes to load the products of a permit (Samuel sent the empty one and two
 * filled in, 2026-12-29): one sheet, Productos, with these headers in this order. Codes go as text
 * and without dots, the unit as SIGA's number and amounts as numbers.
 *
 * VUCE's own codes for brand and model are not known, and the registration and lot numbers belong
 * to each permit: those four stay blank, as in the examples.
 */
export const HOJA_VUCE = 'Productos';
export const COLUMNAS_VUCE: { titulo: string; ancho: number }[] = [
  { titulo: 'CODIGO ARANCELARIO', ancho: 21.4 },
  { titulo: 'CODIGO DE PRODUCTO', ancho: 21.4 },
  { titulo: 'CODIGO PAIS DE ORIGEN', ancho: 22.9 },
  { titulo: 'CODIGO MARCA', ancho: 15 },
  { titulo: 'CODIGO MODELO', ancho: 16 },
  { titulo: 'CODIGO UNIDAD', ancho: 15 },
  { titulo: 'CANTIDAD', ancho: 11 },
  { titulo: 'VALOR FOB', ancho: 12 },
  { titulo: 'PESO', ancho: 11 },
  { titulo: 'DESCRIPCION', ancho: 46 },
  { titulo: 'NO. DE REGISTRO', ancho: 17 },
  { titulo: 'NO. DE LOTE', ancho: 13 },
  { titulo: 'ESPECIFICACION', ancho: 46 },
];

/** One renglón as its row; blank cells are null, so the sheet has no cell there at all. */
export const filaVuce = (p: Partida): (string | number | null)[] => [
  normalizarHs(p.codigoPartida) || null,
  p.codigoProducto.trim() || null,
  findCountryByName(p.paisOrigen)?.codigo ?? null,
  null,
  null,
  Number(unidadSiga(p.unidad)) || null,
  p.cantidad,
  p.valorFob,
  p.pesoKg,
  p.descripcion.trim() || null,
  null,
  null,
  p.especificacion.trim() || p.descripcion.trim() || null,
];

/** What the examples always carry and this renglón lacks. */
export type FaltaVuce = 'partida' | 'codigoProducto' | 'pais' | 'unidad' | 'cantidad' | 'fob' | 'peso' | 'descripcion';

export function faltanEnVuce(p: Partida): FaltaVuce[] {
  const falta: [FaltaVuce, boolean][] = [
    ['partida', normalizarHs(p.codigoPartida).length !== 8],
    ['codigoProducto', !p.codigoProducto.trim()],
    ['pais', !findCountryByName(p.paisOrigen)],
    ['unidad', !UNIDADES.some((u) => u.codigo === unidadSiga(p.unidad))],
    ['cantidad', !(p.cantidad > 0)],
    ['fob', !(p.valorFob > 0)],
    ['peso', !(p.pesoKg > 0)],
    ['descripcion', !p.descripcion.trim()],
  ];
  return falta.filter(([, f]) => f).map(([clave]) => clave);
}

export function construirPlanillaVuce(partidas: Partida[]): XLSX.WorkBook {
  const hoja = XLSX.utils.aoa_to_sheet([COLUMNAS_VUCE.map((c) => c.titulo), ...partidas.map(filaVuce)]);
  hoja['!cols'] = COLUMNAS_VUCE.map((c) => ({ wch: c.ancho }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, hoja, HOJA_VUCE);
  return wb;
}

export const planillaVuce = (partidas: Partida[]): Blob =>
  new Blob([XLSX.write(construirPlanillaVuce(partidas), { type: 'array', bookType: 'xlsx', compression: true }) as ArrayBuffer]);
