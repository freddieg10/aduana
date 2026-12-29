import { describe, it, expect } from 'vitest';
import { emptyFormData } from './expedienteDefaults';
import { conRemarkDelCliente, remarkDe } from './remarkSiga';

const config = { remarkSiga: 'ESTANDAR', remarkExcepciones: [{ clienteKey: 'RNC:101000011', nombre: 'BRAVO', texto: 'BRAVO: LLAMAR ANTES' }] };
const bravo = { codigo: '101-00001-1', nombre: 'BRAVO S A', tipoDocumento: 'RNC' as const };
const otro = { codigo: '130-00002-2', nombre: 'OTRO', tipoDocumento: 'RNC' as const };
const form = (importador = otro, observacionSiga = 'ESTANDAR') => {
  const f = emptyFormData('importacion');
  return { ...f, importador, declaracion: { ...f.declaracion, observacionSiga } };
};

describe('Observación SIGA por cliente', () => {
  it('es la del cliente si tiene excepción, y si no la estándar', () => {
    expect(remarkDe(bravo, config)).toBe('BRAVO: LLAMAR ANTES');
    expect(remarkDe({ ...bravo, tipoDocumento: 'CED' }, config)).toBe('ESTANDAR');
    expect(remarkDe(otro, config)).toBe('ESTANDAR');
    expect(remarkDe(undefined, config)).toBe('ESTANDAR');
  });

  it('cambia con el importador, en los dos sentidos', () => {
    const conBravo = conRemarkDelCliente(form(), { ...form(), importador: bravo }, config);
    expect(conBravo.declaracion.observacionSiga).toBe('BRAVO: LLAMAR ANTES');
    expect(conRemarkDelCliente(conBravo, { ...conBravo, importador: otro }, config).declaracion.observacionSiga).toBe('ESTANDAR');
  });

  it('no pisa lo que alguien escribió en el expediente ni cambia sin cambiar de cliente', () => {
    expect(conRemarkDelCliente(form(otro, 'A MANO'), form(bravo, 'A MANO'), config).declaracion.observacionSiga).toBe('A MANO');
    expect(conRemarkDelCliente(form(bravo), form(bravo), config).declaracion.observacionSiga).toBe('ESTANDAR');
  });
});
