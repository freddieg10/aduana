import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { DOMParser } from '@xmldom/xmldom';
import type { Cliente, Expediente } from '../types';
import { useExpedientesStore, type NewExpediente } from '../store/expedientesStore';
import { buildSigaExportXml, buildSigaImportXml } from './xml';
import { XmlNoReconocido, decodificarXml, leerCodigoParte, parseSigaXml } from './xmlImport';

const opciones = { parser: new DOMParser({ onError: () => {} }), tasaCambio: 60.92 };
const guardado = (e: NewExpediente): Expediente => ({ ...e, id: 'x', createdAt: '', updatedAt: '' });
const muestra = decodificarXml(readFileSync('docs/siga-muestras/ImportDUA-WH26070084A.xml'));

describe('un DUA que SIGA aceptó', () => {
  const [{ expediente: e, fobDeclarado }] = parseSigaXml(muestra, opciones);

  it('se convierte en un expediente completo', () => {
    expect(e).toMatchObject({ reference: 'WH26070084A', tipoExpediente: 'importacion', status: 'registrado' });
    expect(e.declaracion).toMatchObject({
      docEmbarque: 'WH26070084A', noDeclaracion: '5866', tipoDespacho: 'GENERAL', eta: '',
      administracionCodigo: '10150', administracionNombre: 'ADMINISTRACION PUERTO MULTIMODAL CAUCEDO', paisProcedenciaNombre: 'CHINA',
    });
    expect(e.importador).toEqual({ codigo: '131256767', nombre: 'MARCHA EIRL', tipoDocumento: 'RNC', paisDocumento: '214' });
    expect(e.suplidores).toEqual([{ codigo: '15562111622016', tipoDocumento: 'TID', nombre: 'WISE GLOBAL MARKET CORP', nacionalidad: 'PANAMÁ' }]);
    expect(e.informacionAdicional).toMatchObject({ cargoControlNo: '26199501040800966-0257-001', fechaDeclaracion: '2026-09-03', fechaLlegadaReal: '' });
    expect(e.valores).toMatchObject({ tasaCambio: 60.92, seguro: 234.98, flete: 8380, valorFobTotal: 38081, valorCifTotal: 46695.98 });
    expect(fobDeclarado).toBe(38081);
  });

  it('lee los 18 renglones: total por línea, partida con puntos y producto sin código', () => {
    expect(e.partidas).toHaveLength(18);
    expect(e.partidas[0]).toMatchObject({
      codigoPartida: '8421.99.90', codigoProducto: '', temporal: false, marca: '', modelo: '', anio: '', unidad: '1', cantidad: 300,
      valorFob: 1800, unitario: 6, pesoKg: 676.73, pesoProrrateado: false, paisOrigen: 'CHINA', descripcionAdicional: '',
    });
    expect(e.partidas[2].valorFob).toBe(550);
    // The header says 0; the lines weigh 12,178.60.
    expect(e.pesoMercancia).toMatchObject({ pesoBrutoKg: 13185.6, pesoNetoKg: 12178.6 });
  });

  it('exportado de nuevo dice lo mismo, salvo el peso neto y el Remark que venían vacíos', () => {
    const lineas = (xml: string) => [...xml.matchAll(/<([A-Za-z]+)(?:\s*\/>|>([^<]*)<\/\1>)/g)]
      .map(([, tag, v = '']) => `${tag}=${v !== '' && !Number.isNaN(Number(v)) ? Number(v) : v}`);
    const [suyas, nuestras] = [lineas(muestra), lineas(buildSigaImportXml([guardado(e)]))];
    expect(nuestras).toHaveLength(suyas.length);
    expect(suyas.map((l, i) => (l === nuestras[i] ? '' : `${l} -> ${nuestras[i]}`)).filter(Boolean)).toEqual([
      'NetWeight=0 -> NetWeight=12178.6',
      'Remark= -> Remark=DECLARAMOS EN BASE A LA INFORMACIÓN PROPORCIONADA POR EL CLIENTE',
    ]);
  });
});

describe('ida y vuelta de los XML de la app', () => {
  const ahora = new Date(2026, 11, 23);
  const semillas = useExpedientesStore.getState().expedientes;

  it('importaciones: exportar, importar y exportar da el mismo archivo', () => {
    const xml = buildSigaImportXml(semillas, ahora);
    const leidos = parseSigaXml(xml, opciones);
    expect(leidos).toHaveLength(semillas.length);
    // Unit prices travel with four decimals: a line of 1,430.5 kg can come back cents away.
    const sinTotales = (x: string) => x.replace(/<Total(FOB|CIF)>[^<]*/g, '<Total$1>');
    expect(sinTotales(buildSigaImportXml(leidos.map((r) => guardado(r.expediente)), ahora))).toBe(sinTotales(xml));
    leidos.forEach((r, i) => {
      expect(r.fobDeclarado).toBe(semillas[i].valores.valorFobTotal);
      expect(Math.abs(r.expediente.valores.valorFobTotal - r.fobDeclarado)).toBeLessThan(0.2);
    });
  });

  it('exportaciones también', () => {
    const e: Expediente = { ...semillas[1], tipoExpediente: 'exportacion', compradorExportacion: { codigo: 'X1234567', nombre: 'Buyer & Co', tipoDocumento: 'PAS', paisDocumento: '356' } };
    const xml = buildSigaExportXml([e], ahora);
    const [{ expediente }] = parseSigaXml(xml, opciones);
    expect(expediente.tipoExpediente).toBe('exportacion');
    expect(expediente.compradorExportacion).toMatchObject({ codigo: 'X1234567', nombre: 'Buyer & Co', tipoDocumento: 'PAS' });
    expect(buildSigaExportXml([guardado(expediente)], ahora)).toBe(xml);
  });

  it('un cliente registrado entra con su ficha', () => {
    const cliente = { tipoDocumento: 'RNC', documento: '1-31-25676-7', nombre: 'MARCHA, E.I.R.L.', pais: '214' } as Cliente;
    const [{ expediente }] = parseSigaXml(muestra, { ...opciones, clientes: [cliente] });
    expect(expediente.importador).toMatchObject({ codigo: '1-31-25676-7', nombre: 'MARCHA, E.I.R.L.' });
  });
});

describe('códigos, codificación y archivos que no son un DUA', () => {
  it('descompone los códigos de parte de SIGA', () => {
    expect(leerCodigoParte('RNC214130339198')).toEqual({ tipoDocumento: 'RNC', paisDocumento: '214', codigo: '130339198' });
    expect(leerCodigoParte('CED00112345678')).toEqual({ tipoDocumento: 'CED', paisDocumento: '214', codigo: '00112345678' });
    expect(leerCodigoParte('1')).toEqual({ codigo: '1' });
  });

  it('respeta la codificación declarada', () => {
    const latin1 = Uint8Array.from('<?xml version="1.0" encoding="ISO-8859-1"?><a>ESPA\u00d1A</a>', (c) => c.charCodeAt(0));
    expect(decodificarXml(latin1)).toContain('ESPAÑA');
    expect(decodificarXml(new TextEncoder().encode('<a>ESPAÑA</a>'))).toContain('ESPAÑA');
  });

  it('rechaza otro XML y lo que no es XML', () => {
    expect(() => parseSigaXml('<Factura><a/></Factura>', opciones)).toThrow(XmlNoReconocido);
    expect(() => parseSigaXml('no soy xml', opciones)).toThrow(XmlNoReconocido);
  });
});
