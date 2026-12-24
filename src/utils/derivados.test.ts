import { describe, it, expect } from 'vitest';
import type { Partida } from '../types';
import { emptyFormData } from './expedienteDefaults';
import { emptyPartida, withDerived } from './partida';
import { conDerivados } from './derivados';
import { resumenPeso } from './pesos';

const linea = (id: string, valorFob: number, pesoKg = 0): Partida => withDerived({ ...emptyPartida(), id, unidad: '1', cantidad: 1, valorFob, pesoKg });
const form = (partidas: Partida[], pesoNetoDigitado = 0) => {
  const base = emptyFormData('importacion');
  return conDerivados({ ...base, partidas, pesoMercancia: { ...base.pesoMercancia, pesoNetoDigitado } });
};
const pesos = (f: ReturnType<typeof form>) => f.partidas.map((p) => p.pesoKg);
const suma = (xs: number[]) => Math.round(xs.reduce((a, b) => a + b, 0) * 100) / 100;

describe('peso neto', () => {
  it('con peso en todos los renglones es la suma, aunque se hubiera digitado otro', () => {
    const f = form([linea('a', 100, 10.5), linea('b', 300, 20)], 999);
    expect(f.pesoMercancia).toMatchObject({ pesoNetoKg: 30.5, pesoNetoDigitado: 0 });
  });

  it('sin peso en ninguno, el digitado se prorratea por valor', () => {
    const f = form([linea('a', 100), linea('b', 300)], 1000);
    expect(pesos(f)).toEqual([250, 750]);
    expect(f.pesoMercancia.pesoNetoKg).toBe(1000);
    expect(f.partidas.every((p) => p.pesoCalculado)).toBe(true);
  });

  it('los renglones con peso propio lo mantienen y la diferencia va a los demás', () => {
    const f = form([linea('a', 100, 400), linea('b', 100), linea('c', 200)], 1000);
    expect(pesos(f)).toEqual([400, 200, 400]);
    expect(f.partidas.map((p) => p.pesoCalculado)).toEqual([false, true, true]);
  });

  it('las partes suman exactamente el total', () => {
    const f = form([linea('a', 1), linea('b', 1), linea('c', 1)], 100);
    expect(pesos(f)).toEqual([33.34, 33.33, 33.33]);
    const muchas = form(Array.from({ length: 37 }, (_, i) => linea(`x${i}`, 13.37 * (i + 1))), 12178.6);
    expect(suma(pesos(muchas))).toBe(12178.6);
  });

  it('se vuelve a prorratear al cambiar un valor, un renglón o el total, sin acumular', () => {
    const f = form([linea('a', 100), linea('b', 300)], 1000);
    expect(conDerivados(f)).toEqual(f);
    const sinB = conDerivados({ ...f, partidas: f.partidas.slice(0, 1) });
    expect(pesos(sinB)).toEqual([1000]);
    // Typing a weight on a prorated line makes it its own.
    const conPropio = conDerivados({ ...f, partidas: [{ ...f.partidas[0], pesoKg: 900, pesoCalculado: false }, f.partidas[1]] });
    expect(pesos(conPropio)).toEqual([900, 100]);
  });

  it('un total menor que los pesos propios no resta: se avisa y vale la suma', () => {
    const f = form([linea('a', 100, 50), linea('b', 100)], 40);
    expect(pesos(f)).toEqual([50, 0]);
    expect(f.pesoMercancia).toMatchObject({ pesoNetoKg: 50, pesoNetoDigitado: 40 });
    expect(resumenPeso(f.partidas, f.pesoMercancia).insuficiente).toBe(true);
  });

  it('sin total digitado es la suma de los que tienen peso, y corregir uno no se lo pasa a otro', () => {
    const f = form([linea('a', 100, 10), linea('b', 100)]);
    expect(f.pesoMercancia.pesoNetoKg).toBe(10);
    const corregido = conDerivados({ ...f, partidas: [{ ...f.partidas[0], pesoKg: 8 }, f.partidas[1]] });
    expect(pesos(corregido)).toEqual([8, 0]);
    expect(corregido.pesoMercancia.pesoNetoKg).toBe(8);
  });

  it('sin renglones, o con renglones sin valor, el total digitado se conserva', () => {
    expect(form([], 500).pesoMercancia.pesoNetoKg).toBe(500);
    const f = form([linea('a', 0)], 500);
    expect(pesos(f)).toEqual([0]);
    expect(f.pesoMercancia.pesoNetoKg).toBe(500);
  });
});

describe('renglones medidos en kilogramos', () => {
  const enKg = (id: string, cantidad: number, valorFob: number, pesoKg = 0) => ({ ...linea(id, valorFob, pesoKg), unidad: '3', cantidad });

  it('su cantidad es su peso', () => {
    const f = form([enKg('a', 1430.5, 3456), enKg('b', 966.5, 2592)], 9999);
    expect(pesos(f)).toEqual([1430.5, 966.5]);
    expect(f.pesoMercancia.pesoNetoKg).toBe(2397);
  });

  it('cuenta como peso propio al prorratear, y sigue a la cantidad si cambia', () => {
    const f = form([enKg('a', 400, 100), linea('b', 100), linea('c', 200)], 1000);
    expect(pesos(f)).toEqual([400, 200, 400]);
    const cambiado = conDerivados({ ...f, partidas: [{ ...f.partidas[0], cantidad: 700 }, f.partidas[1], f.partidas[2]] });
    expect(pesos(cambiado)).toEqual([700, 100, 200]);
    // Out of kilograms it no longer weighs by itself.
    const enUnidades = conDerivados({ ...f, partidas: [{ ...f.partidas[0], unidad: '1' }, f.partidas[1], f.partidas[2]] });
    expect(pesos(enUnidades)).toEqual([250, 250, 500]);
  });

  it('un peso digitado distinto se respeta; al borrarlo vuelve la cantidad', () => {
    const f = form([enKg('a', 400, 100, 390)]);
    expect(pesos(f)).toEqual([390]);
    const borrado = conDerivados({ ...f, partidas: [{ ...f.partidas[0], pesoKg: 0, pesoCalculado: false }] });
    expect(pesos(borrado)).toEqual([400]);
  });
});

describe('ETA y fecha de llegada real', () => {
  const con = (eta: string, etaPendiente: boolean, fechaLlegadaReal: string) => {
    const base = emptyFormData('importacion');
    return conDerivados({ ...base, declaracion: { ...base.declaracion, eta, etaPendiente }, informacionAdicional: { ...base.informacionAdicional, fechaLlegadaReal } });
  };

  it('la llegada real se copia a la ETA y quita el pendiente', () => {
    expect(con('2026-12-20', false, '2026-12-22').declaracion).toMatchObject({ eta: '2026-12-22', etaPendiente: false });
    expect(con('', true, '2026-12-22').declaracion).toMatchObject({ eta: '2026-12-22', etaPendiente: false });
  });

  it('al borrar la llegada real la ETA conserva la fecha, ya editable', () => {
    const f = con('2026-12-20', false, '2026-12-22');
    const libre = conDerivados({ ...f, informacionAdicional: { ...f.informacionAdicional, fechaLlegadaReal: '' } });
    expect(libre.declaracion.eta).toBe('2026-12-22');
    expect(conDerivados({ ...libre, declaracion: { ...libre.declaracion, eta: '2026-12-30' } }).declaracion.eta).toBe('2026-12-30');
  });

  it('una ETA pendiente no lleva fecha', () => {
    expect(con('2026-12-20', true, '').declaracion).toMatchObject({ eta: '', etaPendiente: true });
  });
});
