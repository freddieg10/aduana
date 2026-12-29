import { describe, it, expect } from 'vitest';
import type { Cliente, SuplidorMaestro } from '../types';
import type { LecturaEmbarque } from './lectorEmbarque';
import { emptyFormData } from './expedienteDefaults';
import { aplicarEmbarque, esOtroEmbarque, proponerCampos, proponerContenedores, type Relacionados } from './aplicarEmbarque';

const lectura: LecturaEmbarque = {
  docEmbarque: 'MAEU247891234', transportistaNombre: 'MAERSK LINE', medioTransporte: 'MARITIMO', noViaje: '245W',
  eta: { fecha: '2026-12-05', ambigua: true }, contenedores: [
    { numero: 'MSKU1234565', tipo: 'CONTENEDOR 40 PIES HIGH CUBE', sello1: 'ML1234', sello2: '' },
    { numero: 'TEMU9012348', tipo: "FURGON CERRADO DE 20'", sello1: '', sello2: '' },
  ],
};
const nadie: Relacionados = { clientes: [], suplidores: [] };
const base = emptyFormData('importacion');
const form = {
  ...base,
  declaracion: { ...base.declaracion, docEmbarque: 'maeu-247891234', etaPendiente: true },
  informacionAdicional: { ...base.informacionAdicional, noViaje: '999X' },
  contenedores: [{ id: 'c', tipo: '', numero: 'MSKU-1234565', sello1: '', sello2: 'S-2' }],
};

describe('propuestas de un PDF de embarque', () => {
  it('sólo lo que cambia; no marca lo que pisaría un dato ni una fecha dudosa', () => {
    expect(proponerCampos(form, lectura, nadie).map((p) => [p.campo, p.actual, p.nuevo, p.marcada])).toEqual([
      ['eta', '', '2026-12-05', false], ['transportistaNombre', '', 'MAERSK LINE', true], ['medioTransporte', '', 'MARITIMO', true], ['noViaje', '999X', '245W', false],
    ]);
  });

  it('un transportista leído del nombre del buque se propone sin marcar', () => {
    const [p] = proponerCampos(form, { ...lectura, transportistaPorBuque: true }, nadie).filter((x) => x.campo === 'transportistaNombre');
    expect(p).toMatchObject({ nuevo: 'MAERSK LINE', duda: 'buque', marcada: false });
  });

  it('con llegada real la ETA está bloqueada y no se propone', () => {
    const llego = { ...form, informacionAdicional: { ...form.informacionAdicional, fechaLlegadaReal: '2026-12-06' } };
    expect(proponerCampos(llego, lectura, nadie).some((p) => p.campo === 'eta')).toBe(false);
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

describe('cliente, suplidor, puerto y peso de un PDF', () => {
  const contacto = { email: '', calle: '', ciudad: '', telefono: '', zona: '', fax: '' };
  const cliente = (documento: string, nombre: string): Cliente => ({ id: documento, tipo: 'Empresa Importadora', tipoDocumento: 'RNC', documento, nombre, pais: '214', ...contacto });
  const maestro: SuplidorMaestro = { id: 's', tipo: 'Empresa Proveedora Exterior', tipoDocumento: 'TID', documento: 'IT00000000017', nombre: 'Fabrica Uno SpA', pais: '380', ...contacto };
  const prueba = cliente('999-00001-2', 'PRUEBA IMPORTADORA SRL');
  const rel = (...clientes: Cliente[]): Relacionados => ({ clientes, suplidores: [maestro] });
  const parte = (nombre: string, documento = '', pais = '') => ({ nombre, documento, pais, ...(documento ? { tipoDocumento: 'RNC' as const } : {}) });
  const importador = (l: Partial<LecturaEmbarque>, r: Relacionados, f = base) => proponerCampos(f, { contenedores: [], ...l }, r).find((p) => p.campo === 'importador');
  const enRelacionados = { codigo: '999-00001-2', nombre: 'PRUEBA IMPORTADORA SRL', tipoDocumento: 'RNC', paisDocumento: '214' };

  it('el consignatario se busca en Relacionados por RNC y, si el BL no lo trae, por nombre', () => {
    expect(importador({ consignatario: parte('PRUEBA', '999000012') }, rel(prueba))).toMatchObject({ importador: enRelacionados, duda: undefined, marcada: true });
    expect(importador({ consignatario: parte('Prueba Importadora, S.R.L.') }, rel(prueba))).toMatchObject({ importador: enRelacionados, marcada: true });
    // An RNC whose check digit is wrong was misprinted: the name decides.
    expect(importador({ consignatario: parte('PRUEBA IMPORTADORA SRL', '999000013') }, rel(prueba))).toMatchObject({ importador: enRelacionados });
  });

  it('uno que no está registrado se llena con lo que dice el PDF, y se avisa', () => {
    expect(importador({ consignatario: parte('NUEVO CLIENTE SRL', '999000022') }, rel(prueba))).toMatchObject({
      importador: { codigo: '999000022', nombre: 'NUEVO CLIENTE SRL', tipoDocumento: 'RNC', paisDocumento: '214' }, duda: 'noRegistrado', marcada: true,
    });
  });

  it('mismo nombre con otro RNC: no elige entre dos números válidos', () => {
    const l = { consignatario: parte('PRUEBA IMPORTADORA SRL', '999000022') };
    expect(importador(l, rel(prueba))).toMatchObject({ importador: { codigo: '999000022' }, duda: 'otroDocumento', documentoRegistrado: '999-00001-2', marcada: false });
    expect(importador(l, rel(cliente('999-00001-1', 'PRUEBA IMPORTADORA SRL')))).toMatchObject({ importador: { codigo: '999000022' }, duda: 'otroDocumento', marcada: true });
  });

  it('BL máster: el cliente es la parte a notificar cuando es el registrado o el único que aparece', () => {
    const notificado = parte('PRUEBA IMPORTADORA SRL', '999000012');
    expect(importador({ consignatario: parte('CARGA CONSOLIDADA SRL', '999000039'), notificado }, rel(prueba))).toMatchObject({ importador: enRelacionados, duda: 'notificado', marcada: true });
    expect(importador({ notificado }, rel())).toMatchObject({ importador: { codigo: '999000012' }, duda: 'notificado', marcada: false });
  });

  it('no propone el cliente que ya está, completa el que no tenía RNC y no marca el que pisaría a otro', () => {
    const l = { consignatario: parte('PRUEBA IMPORTADORA SRL', '999000012') };
    expect(importador(l, rel(prueba), { ...base, importador: { codigo: '999000012', nombre: 'Prueba' } })).toBeUndefined();
    expect(importador(l, rel(prueba), { ...base, importador: { codigo: '', nombre: 'Prueba Importadora' } })).toMatchObject({ marcada: true });
    expect(importador(l, rel(prueba), { ...base, importador: { codigo: '999000039', nombre: 'OTRO SRL' } })).toMatchObject({ actual: 'OTRO SRL · 999000039', marcada: false });
  });

  it('aplica cliente, suplidor, puerto y peso; el consignatario sigue al importador mientras sean el mismo', () => {
    const l: LecturaEmbarque = {
      contenedores: [], consignatario: parte('X', '999000012'), embarcador: { nombre: 'FABRICA UNO S.P.A.', documento: '00000000017', pais: 'ITALIA' }, puertoDescarga: 'CAUCEDO', pesoBruto: { kg: 1231.7, dudoso: false },
    };
    const campos = proponerCampos(base, l, rel(prueba));
    expect(campos.map((p) => [p.campo, p.marcada])).toEqual([['importador', true], ['suplidor', true], ['puertoEntrada', true], ['pesoBrutoKg', true]]);
    const out = aplicarEmbarque(base, campos, []);
    expect(out).toMatchObject({
      importador: enRelacionados, consignatario: enRelacionados, declaracion: { puertoEntrada: 'CAUCEDO' }, pesoMercancia: { pesoBrutoKg: 1231.7 },
      suplidores: [{ codigo: 'IT00000000017', nombre: 'Fabrica Uno SpA', nacionalidad: 'ITALIA', tipoDocumento: 'TID' }],
    });
    expect(proponerCampos(out, l, rel(prueba))).toEqual([]);
    const aparte = { ...base, consignatario: { codigo: '999000039', nombre: 'OTRO SRL' } };
    expect(aplicarEmbarque(aparte, campos, []).consignatario).toEqual(aparte.consignatario);
  });

  it('un suplidor más, o un peso dudoso, se proponen sin marcar', () => {
    const f = { ...base, suplidores: [{ codigo: '', nombre: 'OTRO LTD', nacionalidad: 'CHINA' }] };
    const campos = proponerCampos(f, { contenedores: [], embarcador: { nombre: 'NUEVO LTD', documento: '', pais: 'INDIA' }, pesoBruto: { kg: 12345, dudoso: true } }, rel());
    expect(campos).toMatchObject([
      { campo: 'suplidor', actual: 'OTRO LTD', nuevo: 'NUEVO LTD · INDIA', duda: 'noRegistrado', marcada: false }, { campo: 'pesoBrutoKg', actual: '', nuevo: '12345', duda: 'peso', marcada: false },
    ]);
    expect(aplicarEmbarque(f, campos.slice(0, 1), []).suplidores).toHaveLength(2);
  });

  it('en una exportación el cliente es el embarcador, el puerto es el de carga y no hay suplidor', () => {
    const l: LecturaEmbarque = { contenedores: [], embarcador: parte('PRUEBA IMPORTADORA SRL', '999000012'), consignatario: parte('COMPRADOR INC'), puertoCarga: 'CAUCEDO', puertoDescarga: 'RIO HAINA' };
    expect(proponerCampos(emptyFormData('exportacion'), l, rel(prueba))).toMatchObject([{ campo: 'importador', importador: enRelacionados }, { campo: 'puertoEntrada', nuevo: 'CAUCEDO' }]);
  });
});
