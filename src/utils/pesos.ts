import type { Partida, PesoMercancia } from '../types';

/**
 * Net weight of the shipment and of its renglones (Freddie, 2026-12-23):
 *
 *  - every renglón has its own weight  -> the net weight is their sum, not typed;
 *  - none has                          -> the net weight typed is prorated over them by FOB;
 *  - some have                         -> those keep theirs and the difference is prorated by FOB
 *                                         over the others.
 *
 * A renglón measured in kilograms weighs its quantity, unless another weight is typed on it.
 * Weights that were worked out are marked `pesoCalculado`, so they are recomputed whenever the
 * total, the values, the quantities or the lines change; typing one makes it the line's own.
 */
const UNIDAD_KILOGRAMOS = '3';
const enKilos = (p: Partida) => p.unidad === UNIDAD_KILOGRAMOS && p.cantidad > 0;

/** A line in kilograms with no other weight typed takes its quantity. */
function conPesoDeCantidad(p: Partida): Partida {
  if (!enKilos(p) || !(p.pesoCalculado || !(p.pesoKg > 0) || p.pesoKg === p.cantidad)) return p;
  return p.pesoKg === p.cantidad && p.pesoCalculado ? p : { ...p, pesoKg: p.cantidad, pesoCalculado: true };
}

/** The line's own weight: typed, imported or its quantity in kilograms; not a share of the total. */
export const pesoPropio = (p: Partida): number => (!p.pesoCalculado && p.pesoKg > 0 ? p.pesoKg : enKilos(p) ? p.cantidad : 0);

/** Splits an amount in cents by weights, so the parts are never negative and add up exactly. */
function repartir(total: number, pesos: number[]): number[] {
  const suma = pesos.reduce((s, x) => s + x, 0);
  if (suma <= 0) return pesos.map(() => 0);
  const centesimas = Math.round(total * 100);
  const exactas = pesos.map((x) => (centesimas * x) / suma);
  const partes = exactas.map(Math.floor);
  const restantes = centesimas - partes.reduce((s, x) => s + x, 0);
  exactas
    .map((x, i) => ({ i, resto: x - partes[i] }))
    .sort((a, b) => b.resto - a.resto || a.i - b.i)
    .slice(0, restantes)
    .forEach(({ i }) => { partes[i] += 1; });
  return partes.map((x) => x / 100);
}

export interface ResumenPeso {
  /** Sum of the lines' own weights. */
  propios: number;
  /** Lines with no weight of their own. */
  sinPeso: number;
  /** What is left of the typed total for those lines. */
  porProrratear: number;
  /** The typed total is less than what the lines already weigh, so there is nothing to prorate. */
  insuficiente: boolean;
}

export function resumenPeso(partidas: Partida[], peso: PesoMercancia): ResumenPeso {
  const propios = Math.round(partidas.reduce((s, p) => s + pesoPropio(p), 0) * 100) / 100;
  const sinPeso = partidas.filter((p) => !(pesoPropio(p) > 0)).length;
  const digitado = peso.pesoNetoDigitado;
  return {
    propios, sinPeso,
    porProrratear: sinPeso ? Math.max(0, Math.round((digitado - propios) * 100) / 100) : 0,
    insuficiente: sinPeso > 0 && digitado > 0 && digitado < propios,
  };
}

export function conPesoNeto<T extends { partidas: Partida[]; pesoMercancia: PesoMercancia }>(e: T): T {
  const { pesoMercancia: peso } = e;
  const partidas = e.partidas.map(conPesoDeCantidad);
  if (partidas.length === 0) return { ...e, pesoMercancia: { ...peso, pesoNetoKg: peso.pesoNetoDigitado } };

  const { propios, sinPeso, porProrratear } = resumenPeso(partidas, peso);
  // Every line weighs on its own: a total typed earlier no longer means anything.
  if (sinPeso === 0) return { ...e, partidas, pesoMercancia: { ...peso, pesoNetoKg: propios, pesoNetoDigitado: 0 } };

  const partes = repartir(porProrratear, partidas.map((p) => (pesoPropio(p) > 0 ? 0 : Math.max(0, p.valorFob))));
  return {
    ...e,
    partidas: partidas.map((p, i) => {
      if (pesoPropio(p) > 0) return p;
      const pesoKg = partes[i];
      const pesoCalculado = pesoKg > 0;
      return p.pesoKg === pesoKg && p.pesoCalculado === pesoCalculado ? p : { ...p, pesoKg, pesoCalculado };
    }),
    pesoMercancia: { ...peso, pesoNetoKg: Math.max(propios, peso.pesoNetoDigitado) },
  };
}
