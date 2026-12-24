import { describe, it, expect } from 'vitest';
import type { LecturaEmbarque } from './lectorEmbarque';
import { emptyFormData } from './expedienteDefaults';
import { aplicarEmbarque, esOtroEmbarque, proponerCampos, proponerContenedores } from './aplicarEmbarque';

const lectura: LecturaEmbarque = {
  docEmbarque: 'MAEU247891234', transportistaNombre: 'MAERSK LINE', medioTransporte: 'MARITIMO', noViaje: '245W',
  eta: { fecha: '2026-12-05', ambigua: true }, contenedores: [
    { numero: 'MSKU1234565', tipo: 'CONTENEDOR 40 PIES HIGH CUBE', sello1: 'ML1234', sello2: '' },
    { numero: 'TEMU9012348', tipo: "FURGON CERRADO DE 20'", sello1: '', sello2: '' },
  ],
};
const base = emptyFormData('importacion');
const form = {
  ...base,
  declaracion: { ...base.declaracion, docEmbarque: 'maeu-247891234', etaPendiente: true },
  informacionAdicional: { ...base.informacionAdicional, noViaje: '999X' },
  contenedores: [{ id: 'c', tipo: '', numero: 'MSKU-1234565', sello1: '', sello2: 'S-2' }],
};

describe('propuestas de un PDF de embarque', () => {
  it('sólo lo que cambia; no marca lo que pisaría un dato ni una fecha dudosa', () => {
    expect(proponerCampos(form, lectura).map((p) => [p.campo, p.actual, p.nuevo, p.marcada])).toEqual([
      ['eta', '', '2026-12-05', false], ['transportistaNombre', '', 'MAERSK LINE', true], ['medioTransporte', '', 'MARITIMO', true], ['noViaje', '999X', '245W', false],
    ]);
  });

  it('un transportista leído del nombre del buque se propone sin marcar', () => {
    const [p] = proponerCampos(form, { ...lectura, transportistaPorBuque: true }).filter((x) => x.campo === 'transportistaNombre');
    expect(p).toMatchObject({ nuevo: 'MAERSK LINE', duda: 'buque', marcada: false });
  });

  it('con llegada real la ETA está bloqueada y no se propone', () => {
    const llego = { ...form, informacionAdicional: { ...form.informacionAdicional, fechaLlegadaReal: '2026-12-06' } };
    expect(proponerCampos(llego, lectura).some((p) => p.campo === 'eta')).toBe(false);
  });

  it('completa el contenedor que ya estaba y agrega el que falta', () => {
    expect(proponerContenedores(form, lectura)).toHaveLength(2);
    const out = aplicarEmbarque(form, [{ campo: 'eta', nuevo: '2026-12-05' }, { campo: 'noViaje', nuevo: '245W' }], lectura.contenedores);
    expect(out.contenedores).toMatchObject([
      { id: 'c', numero: 'MSKU-1234565', tipo: 'CONTENEDOR 40 PIES HIGH CUBE', sello1: 'ML1234', sello2: 'S-2' },
      { numero: 'TEMU9012348', tipo: "FURGON CERRADO DE 20'" },
    ]);
    expect(out.declaracion).toMatchObject({ eta: '2026-12-05', etaPendiente: false, docEmbarque: 'maeu-247891234' });
    expect(out.informacionAdicional).toMatchObject({ noViaje: '245W', transportistaNombre: '' });
    expect(proponerContenedores(out, lectura)).toEqual([]);
  });

  it('avisa si el PDF es de otro embarque', () => {
    expect(esOtroEmbarque(form, lectura)).toBe(false);
    expect(esOtroEmbarque({ ...form, declaracion: { ...form.declaracion, docEmbarque: 'OTRO-1' } }, lectura)).toBe(true);
  });
});
