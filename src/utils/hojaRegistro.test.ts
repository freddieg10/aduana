import { describe, it, expect } from 'vitest';
import type { Expediente } from '../types';
import { emptyFormData } from './expedienteDefaults';
import { emptyPartida, withDerived } from './partida';
import { hojaRegistro } from './hojaRegistro';
import { construirPdfHojaRegistro } from './hojaRegistroPdf';

const base = emptyFormData('importacion');
const exp: Expediente = {
  ...base,
  id: 'h1', reference: 'SERVILLETAS SUAO', observaciones: [], assignedUserId: '', createdAt: '', updatedAt: '',
  declaracion: { ...base.declaracion, noDeclaracion: '10030-IC01-2612-0001', docEmbarque: 'WH26070084A', administracionCodigo: '10030', administracionNombre: 'ADMINISTRACION HAINA ORIENTAL', observacionSiga: 'TEXTO SIGA' },
  importador: { codigo: '131256767', nombre: 'MARCHA EIRL', tipoDocumento: 'RNC', paisDocumento: '214' },
  informacionAdicional: { ...base.informacionAdicional, fechaDeclaracion: '2026-12-15', fechaRecepcionDocumentos: '2026-12-10' },
  partidas: [withDerived({ ...emptyPartida(), codigoPartida: '4818.30.00', descripcion: 'SERVILLETA BLANCA', cantidad: 10, valorFob: 100 })],
};

const campos = (h: ReturnType<typeof hojaRegistro>) =>
  new Map(h.secciones.flatMap((s) => (s.tipo === 'campos' ? s.columnas.flat() : [])));

describe('hojaRegistro', () => {
  it('no lleva renglones', () => {
    const h = hojaRegistro(exp);
    expect(h.secciones.map((s) => s.titulo)).toEqual(['Declaración', 'Partes', 'Suplidores', 'Contenedores', 'Valores']);
    expect(JSON.stringify(h)).not.toContain('SERVILLETA BLANCA');
    expect(JSON.stringify(h)).not.toContain('4818.30.00');
  });

  it('lleva el número y las fechas de Info. Adicional', () => {
    const c = campos(hojaRegistro(exp));
    expect(c.get('No. Declaración')).toBe('10030-IC01-2612-0001');
    expect(c.get('Fecha de declaración')).toBe('15/12/2026');
    expect(c.get('Recepción de documentos')).toBe('10/12/2026');
  });

  it('se descarga como PDF, con la observación SIGA del expediente al pie', () => {
    const h = hojaRegistro(exp);
    expect(h.nombreArchivo).toBe('HojaRegistro_10030-IC01-2612-0001.pdf');
    expect(h.pie).toBe('TEXTO SIGA');
  });

  it('las notas sólo aparecen si las hay', () => {
    const conNotas = hojaRegistro({ ...exp, informacionAdicional: { ...exp.informacionAdicional, notasHojaRegistro: 'Entregar a Pedro' } });
    expect(conNotas.secciones.at(-1)).toEqual({ tipo: 'texto', titulo: 'Notas', texto: 'Entregar a Pedro' });
  });
});

describe('construirPdfHojaRegistro', () => {
  it('dibuja un PDF de una página con el contenido de la hoja', async () => {
    const doc = await construirPdfHojaRegistro(hojaRegistro(exp));
    const pdf = doc.output();
    expect(pdf.startsWith('%PDF-')).toBe(true);
    expect(doc.getNumberOfPages()).toBe(1);
    expect(pdf).toContain('WH26070084A');
    expect(pdf).toContain('10030-IC01-2612-0001');
    expect(pdf).not.toContain('SERVILLETA BLANCA');
  });
});
