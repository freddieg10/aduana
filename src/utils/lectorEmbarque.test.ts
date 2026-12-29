import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { jsPDF } from 'jspdf';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { contenedorValido, leerEmbarque, leerFecha } from './lectorEmbarque';
import { PdfSinTexto, extraerTexto } from './pdfTexto';

/** A one-page PDF with each text at its x, y (points), read back as the app would. */
async function leer(textos: [x: number, y: number, texto: string][]) {
  const doc = new jsPDF({ unit: 'pt', format: 'letter' });
  doc.setFontSize(9);
  textos.forEach(([x, y, t]) => doc.text(t, x, y));
  return leerEmbarque(await extraerTexto(pdfjs, new Uint8Array(doc.output('arraybuffer'))));
}

describe('contenedorValido (ISO 6346)', () => {
  it('acepta números reales y rechaza un dígito cambiado', () => {
    for (const n of ['CSQU3054383', 'MSKU1234565', 'TCLU4455665', 'MEDU7771234', 'HLXU8000122', 'TEMU9012348']) expect(contenedorValido(n)).toBe(true);
    expect(contenedorValido('CSQU3054384')).toBe(false);
    expect(contenedorValido('HLCU4567890')).toBe(false);
    expect(contenedorValido('ABCD1234567')).toBe(false);
  });
});

describe('leerFecha', () => {
  it.each([
    ['2026-12-25', '2026-12-25', false], ['25/12/2026', '2026-12-25', false], ['12/25/2026', '2026-12-25', false], ['05/12/2026', '2026-12-05', true],
    ['05/05/2026', '2026-05-05', false], ['25-DIC-2026', '2026-12-25', false], ['25 Dec 26', '2026-12-25', false], ['December 25, 2026', '2026-12-25', false],
    ['25 de diciembre de 2026', '2026-12-25', false], ['25 de diciembre del 2026', '2026-12-25', false],
  ])('%s', (texto, fecha, ambigua) => expect(leerFecha(texto)).toEqual({ fecha, ambigua }));

  it('no inventa fechas', () => {
    expect(leerFecha('31/02/2026')).toBeUndefined();
    expect(leerFecha('1234567')).toBeUndefined();
  });
});

describe('leerEmbarque', () => {
  it('BL en casillas: el valor está debajo de su etiqueta, y los contenedores en tabla con columna de sello', async () => {
    const r = await leer([
      [40, 40, 'MEDITERRANEAN SHIPPING COMPANY S.A.'], [330, 40, 'BILL OF LADING No.'], [330, 52, 'MEDUXA123456'],
      [40, 80, 'SHIPPER:'], [40, 92, 'WISE GLOBAL MARKET CORP'],
      [40, 140, 'VESSEL AND VOYAGE NO'], [40, 152, 'MSC ANNA - FX251A'], [200, 140, 'PORT OF LOADING'], [200, 152, 'NINGBO, CHINA'], [360, 140, 'PORT OF DISCHARGE'], [360, 152, 'CAUCEDO'],
      [40, 200, 'CONTAINER NO.'], [160, 200, 'SEAL NO.'], [260, 200, 'TYPE'], [340, 200, 'GROSS WEIGHT'],
      [40, 214, 'MSKU 123456-5'], [160, 214, 'FX12345678'], [260, 214, "40' HIGH CUBE"], [340, 214, '13185.600 KGS'],
      [40, 228, 'TCLU4455665'], [160, 228, 'FX12345679'], [260, 228, "20' DV"], [340, 228, '8120.000 KGS'],
    ]);
    expect(r).toMatchObject({ docEmbarque: 'MEDUXA123456', transportistaNombre: 'MSC', medioTransporte: 'MARITIMO', noViaje: 'FX251A' });
    expect(r.contenedores).toEqual([
      { numero: 'MSKU1234565', tipo: 'CONTENEDOR 40 PIES HIGH CUBE', sello1: 'FX12345678', sello2: '' },
      { numero: 'TCLU4455665', tipo: "FURGON CERRADO DE 20'", sello1: 'FX12345679', sello2: '' },
    ]);
  });

  it('contenedores en una línea separada por barras, repetidos al pie', async () => {
    const r = await leer([
      [40, 40, 'MAERSK'], [40, 60, 'B/L No: MAEU247891234'], [40, 80, 'Vessel: MAERSK SEMBAWANG'], [300, 80, 'Voyage No. 245W'],
      [40, 200, 'MSKU1234565 / ML-DK0123456 / 40HC / 320 CARTONS / 9800.50 KGS'],
      [40, 214, 'TEMU9012348 / ML-DK0123457 / 45R1 / 100 CARTONS / 12000 KGS'],
      [40, 300, 'TOTAL: MSKU1234565, TEMU9012348'],
    ]);
    expect(r).toMatchObject({ docEmbarque: 'MAEU247891234', transportistaNombre: 'MAERSK LINE', noViaje: '245W' });
    expect(r.contenedores).toEqual([
      { numero: 'MSKU1234565', tipo: 'CONTENEDOR 40 PIES HIGH CUBE', sello1: 'ML-DK0123456', sello2: '' },
      { numero: 'TEMU9012348', tipo: 'CONTENEDOR 40 PIES REFRIGERADO HIGH CUBE', sello1: 'ML-DK0123457', sello2: '' },
    ]);
  });

  it('aviso de llegada en español: ETA, manifiesto, cargo control, bandera y sellos bajo el contenedor', async () => {
    const r = await leer([
      [40, 40, 'AVISO DE LLEGADA'], [40, 60, 'Conocimiento de Embarque: HLCUSHA2611ABCD9'], [40, 74, 'Transportista: HAPAG-LLOYD AG'],
      [40, 88, 'Buque / Viaje: CARTAGENA EXPRESS / 2645S'], [40, 102, 'Bandera: Alemania'], [40, 116, 'ETA: 28-DIC-2026'], [40, 130, 'Manifiesto No. 2026-10150-4471'],
      [40, 144, 'Cargo Control: 26199501040800966-0257-001'],
      [40, 180, 'HLXU8000122 (40 PIES)'], [40, 192, 'Sellos: HLA998877, DGA445566'],
    ]);
    expect(r).toEqual({
      docEmbarque: 'HLCUSHA2611ABCD9', transportistaNombre: 'HAPAG-LLOYD', transporteNacionalidad: '276', medioTransporte: 'MARITIMO', noViaje: '2645S',
      manifiestoNo: '2026-10150-4471', cargoControlNo: '26199501040800966-0257-001', eta: { fecha: '2026-12-28', ambigua: false }, fechaLlegadaReal: undefined,
      contenedores: [{ numero: 'HLXU8000122', tipo: "FURGON CERRADO DE 40'", sello1: 'HLA998877', sello2: 'DGA445566' }],
    });
  });

  /* The layouts of five real BLs (COSCO, Maersk ×2, CMA CGM, a house BL), with invented parties and numbers. */
  it('Maersk: sello pegado al número, altura 9\'6 y los sellos de abajo', async () => {
    const r = await leer([
      [303, 41, 'BILL OF LADING FOR OCEAN TRANSPORT'], [494, 41, 'SCAC MAEU'], [303, 51, 'OR MULTIMODAL TRANSPORT'], [494, 60, 'B/L No. 247891234'],
      [35, 72, 'Shipper (As principal)'], [303, 72, 'Booking No.'], [303, 80, '247891234'],
      [36, 212, 'Vessel (see clause 1 + 19)'], [168, 212, 'Voyage No.'], [36, 222, 'NAVE UNO'], [168, 222, '635W'], [36, 239, 'Port of Loading'], [168, 239, 'Port of Discharge'], [168, 249, 'CAUCEDO'],
      [34, 272, 'Kind of Packages; Description of goods; Marks and Numbers; Container No./Seal No.'], [413, 272, 'Weight'], [415, 282, '20007.200 KGS'],
      [38, 414, "MSKU1234565 ML-IN0123456 40 DRY 9'6 3560 CARTONS 20007.200 KGS 40.000 CBM"], [38, 424, 'SHIPPER SEAL : ESST01230001'], [38, 434, 'CUSTOMS SEAL : ESST01230001'],
      [415, 714, 'Signed for the Carrier Maersk A/S'],
    ]);
    expect(r).toMatchObject({ docEmbarque: '247891234', transportistaNombre: 'MAERSK LINE', transportistaPorBuque: undefined, noViaje: '635W' });
    expect(r.contenedores).toEqual([{ numero: 'MSKU1234565', tipo: 'CONTENEDOR 40 PIES HIGH CUBE', sello1: 'ML-IN0123456', sello2: 'ESST01230001' }]);
  });

  it('COSCO: contenedor y sello en una celda, tipo al final de otra', async () => {
    const r = await leer([
      [409, 54, 'e-business: elines.coscoshipping.com'], [338, 73, 'Booking No.'], [458, 73, 'Bill of Lading No.'], [339, 82, '6400000001'], [475, 82, 'COSU6400000002'],
      [24, 286, '6. Ocean Vessel Voy. No.'], [199, 286, '7. Port of Loading'], [24, 294, 'NAVE DOS 014E'], [199, 294, 'HO CHI MINH,VIETNAM'],
      [58, 323, 'Marks & Nos.'], [51, 331, 'Container / Seal No.'], [140, 323, 'No. of Container'], [426, 323, 'Gross Weight'],
      [22, 342, 'TCLU4455665 /34200111'], [208, 342, '1911 CARTONS'], [322, 342, '/FCL/FCL /40HQ/26218.500KGS;50.0000CBM'],
      [22, 482, "SHIPPER'S LOAD STOW COUNT AND SEAL"], [359, 750, 'Signed for the Carrier, COSCO SHIPPING LINES CO.,LTD.'],
    ]);
    expect(r).toMatchObject({ docEmbarque: 'COSU6400000002', transportistaNombre: 'COSCO SHIPPING', noViaje: '014E' });
    expect(r.contenedores).toEqual([{ numero: 'TCLU4455665', tipo: 'CONTENEDOR 40 PIES HIGH CUBE', sello1: '34200111', sello2: '' }]);
  });

  it('CMA CGM: "1X40RH" es un refrigerado high cube, y "SEAL MISSING" no es un sello', async () => {
    const r = await leer([
      [511, 17, 'VOYAGE NUMBER'], [511, 31, '0DVAAA1MA'], [495, 50, 'BILL OF LADING NUMBER'], [331, 63, 'BILL OF LADING'], [518, 63, 'IBC1000001'],
      [298, 186, 'CARRIER: CMA CGM Societe Anonyme au Capital de 234 988 330 Euros'], [55, 265, 'VESSEL'], [179, 265, 'PORT OF LOADING'], [325, 265, 'PORT OF DISCHARGE'],
      [2, 275, 'CMA CGM NAVE TRES'], [179, 275, 'VALENCIA'], [325, 275, 'CAUCEDO'], [9, 303, 'CONTAINER AND SEALS'], [103, 303, 'OF PACKAGES'],
      [3, 327, 'TEMU9012348'], [128, 327, '1X40RH'], [167, 327, '23 PALLETS'], [426, 327, '10160.150'], [493, 327, '4580'], [3, 337, 'SEAL MISSING'],
    ]);
    expect(r).toMatchObject({ docEmbarque: 'IBC1000001', transportistaNombre: 'CMA CGM', transportistaPorBuque: undefined, noViaje: '0DVAAA1MA' });
    expect(r.contenedores).toEqual([{ numero: 'TEMU9012348', tipo: 'CONTENEDOR 40 PIES REFRIGERADO HIGH CUBE', sello1: '', sello2: '' }]);
  });

  it('BL hijo: número junto a un "No." suelto, y la naviera sólo en el nombre del buque', async () => {
    const r = await leer([
      [12, 26, 'Shipper'], [294, 26, 'ORIGINAL'], [414, 38, 'No.'], [443, 38, '26600001-C 001'], [294, 50, 'BILL OF LADING'], [312, 62, 'CARRIER / MULTIMODAL TRANSPORT OPERATOR'],
      [12, 302, 'Ocean vessel'], [144, 302, 'Port of loading'], [12, 316, 'CMA CGM NAVE CUATRO'], [150, 316, 'GENOVA'],
      [12, 362, 'CSQU3054383'], [222, 362, "1 CNTR 20'BOX:"], [12, 375, 'SEAL:L2500001'], [149, 375, '8 PACKAGES'], [428, 375, '1231,700'],
      [222, 411, 'FRAME NUMBER ZDM1E00AAVB000001'], [460, 565, 'TRANSITARIO I.F.C. S.P.A.'], [474, 577, 'AS CARRIER'],
    ]);
    expect(r).toMatchObject({ docEmbarque: '26600001-C 001', transportistaNombre: 'CMA CGM', transportistaPorBuque: true, noViaje: undefined });
    expect(r.contenedores).toEqual([{ numero: 'CSQU3054383', tipo: "FURGON CERRADO DE 20'", sello1: 'L2500001', sello2: '' }]);
  });

  it('distingue la llegada real de la estimada', async () => {
    expect(await leer([[40, 40, 'B/L 12345678'], [40, 60, 'Fecha de llegada: 22/12/2026']])).toMatchObject({ fechaLlegadaReal: { fecha: '2026-12-22' }, eta: undefined });
    expect(await leer([[40, 40, 'B/L 12345678'], [40, 60, 'Estimated Arrival Date: 12/22/2026']])).toMatchObject({ fechaLlegadaReal: undefined });
  });

  it('guía aérea: vuelo, sin contenedores', async () => {
    const r = await leer([[40, 40, 'AIR WAYBILL No. 001-12345675'], [40, 60, 'Flight: AA 2415'], [300, 60, 'Date: 20 DEC 2026']]);
    expect(r).toMatchObject({ docEmbarque: '001-12345675', medioTransporte: 'AEREO', noViaje: 'AA2415', contenedores: [] });
  });

  it('un documento que no es de embarque no llena nada', async () => {
    const r = await leer([[40, 40, 'FACTURA COMERCIAL No. 5002'], [40, 60, 'Cliente: BRAVO S A'], [40, 80, 'Total: US$ 6,000.00']]);
    expect(r.contenedores).toEqual([]);
    expect(Object.values(r).filter((v) => v !== undefined && !Array.isArray(v))).toEqual([]);
  });

  it('una preliquidación real de SIGA: lee el BL y nada que no esté', async () => {
    const r = leerEmbarque(await extraerTexto(pdfjs, new Uint8Array(readFileSync('FORMATO PRELIQUIDACION WH26070084A.pdf'))));
    expect(r.docEmbarque).toBe('WH26070084A');
    expect(r).toMatchObject({ contenedores: [], noViaje: undefined, manifiestoNo: undefined, eta: undefined, fechaLlegadaReal: undefined });
  });

  it('un PDF escaneado (sin texto) se reconoce como tal', async () => {
    await expect(leer([])).rejects.toThrow(PdfSinTexto);
  });
});

/* The boxes of the five real BLs, with invented companies and numbers. */
describe('leerEmbarque: partes, puerto y peso', () => {
  it('COSCO: casillas numeradas, nombre en dos líneas y RNC dentro de la dirección', async () => {
    const r = await leer([
      [24, 73, '1. Shipper'], [90, 73, 'Insert Name Address and Phone/Fax'], [24, 82, 'LOTO FOOD AND BEVERAGE COMPANY'], [24, 91, 'LIMITED'], [24, 100, 'ADD: SHOPHOUSE A1, ROAD N8,'],
      [24, 136, '2. Consignee'], [90, 136, 'Insert Name Address and Phone/Fax'], [24, 149, 'PRUEBA, S.A'], [24, 158, 'ADD: RNC 999-00001-2, AV. UNO'], [24, 167, 'NO.1452, SANTO DOMINGO,'], [24, 176, 'REPUBLICA DOMINICANA, APARTADO'],
      [24, 202, '3. Notify Party'], [192, 207, 'to the Carrier or his agents for failure to notify)'], [24, 216, 'PROYECTOS INC'], [24, 232, '1810, MIAMI FL. 33130, USA'],
      [199, 286, '7. Port of Loading'], [199, 296, 'HO CHI MINH,VIETNAM'], [24, 306, '8. Port of Discharge'], [199, 306, 'Place of Delivery'], [24, 315, 'CAUCEDO DISTRITO (***)'], [199, 315, 'CAUCEDO DISTRITO (***)'],
      [426, 326, 'Gross Weight'], [515, 326, 'Measurement'], [22, 340, 'TCLU4455665 /34200111'], [322, 340, '/FCL/FCL /40HQ/26218.500KGS;50.0000CBM'], [22, 454, 'TOTAL:'], [412, 454, '26218.500KGS'],
    ]);
    expect(r).toMatchObject({
      embarcador: { nombre: 'LOTO FOOD AND BEVERAGE COMPANY LIMITED', documento: '', pais: '' },
      consignatario: { nombre: 'PRUEBA, S.A', documento: '999000012', tipoDocumento: 'RNC' },
      notificado: { nombre: 'PROYECTOS INC', documento: '', pais: 'ESTADOS UNIDOS' },
      puertoDescarga: 'CAUCEDO', pesoBruto: { kg: 26218.5, dudoso: false },
    });
    expect(r.puertoCarga).toBeUndefined();
  });

  it('Maersk: letra chica antes del nombre, y el RNC sólo en la parte a notificar', async () => {
    const r = await leer([
      [49, 60, 'Shipper (As principal, where "care of", "c/o", or other variants used.)'], [49, 70, 'AUSTRAL FOODS PVT LTD'], [49, 79, 'SURVEY NO.: 143, PETLAD ROAD,'], [49, 88, 'DIST: ANAND, GUJARAT, INDIA'],
      [49, 161, 'Consignee (Negotiable only if'], [49, 170, 'As principal, where "care of" used.)'], [49, 180, 'Prueba S.A,'], [49, 190, 'Avenida Uno 1452, Santo Domingo'],
      [303, 161, 'Notify Party (see clause 22)'], [303, 180, 'Prueba S.A,'], [303, 190, 'Republica Dominicana RNC'], [303, 200, '999000012.'], [303, 210, 'Tel.809-555-1010'],
      [46, 254, 'Port of Loading'], [168, 254, 'Port of Discharge'], [47, 263, 'Mundra Port'], [168, 263, 'CAUCEDO,DOMINICAN REPUBLIC'],
      [48, 418, 'NET WEIGHT: 16360.344 KGS'], [46, 478, 'MSKU1234565 ML-IN0000001 40 DRY 9\'6 3003 CARTONS 18618.600 KGS'],
    ]);
    expect(r).toMatchObject({
      embarcador: { nombre: 'AUSTRAL FOODS PVT LTD', pais: 'INDIA' }, consignatario: { nombre: 'PRUEBA S.A', documento: '999000012', tipoDocumento: 'RNC' },
      puertoDescarga: 'CAUCEDO', pesoBruto: { kg: 18618.6, dudoso: false },
    });
  });

  it('BL hijo: "Consigned to order of", documentos al lado de la etiqueta y coma decimal', async () => {
    const r = await leer([
      [12, 26, 'Shipper'], [126, 26, 'VAT IT00000000017'], [12, 38, 'FÁBRICA MUÑOZ HOLDING'], [12, 50, 'VIA UNO, 3'], [12, 74, 'ITALIA'],
      [12, 110, 'Consigned to order of'], [126, 110, 'RNC:99900002-2'], [12, 122, 'MOTORES DE PRUEBA SRL'], [12, 146, 'SANTO DOMINGO'], [12, 158, 'REPUBLICA DOMINICANA'],
      [12, 194, 'Notify address'], [126, 194, 'RNC:99900002-2'], [12, 206, 'MOTORES DE PRUEBA SRL'], [12, 326, 'Port of discharge'], [144, 326, 'Place of delivery'], [12, 339, 'CAUCEDO'],
      [390, 351, 'Gross weight (Kgs)'], [484, 351, 'Measurment (Cbm)'], [12, 362, 'CSQU3054383'], [149, 375, '8 PACKAGES'], [428, 375, '1231,700'], [521, 375, '25,000'],
    ]);
    expect(r).toMatchObject({
      embarcador: { nombre: 'FÁBRICA MUÑOZ HOLDING', documento: 'IT00000000017', tipoDocumento: 'TID', pais: 'ITALIA' },
      consignatario: { nombre: 'MOTORES DE PRUEBA SRL', documento: '999000022', tipoDocumento: 'RNC' }, puertoDescarga: 'CAUCEDO', pesoBruto: { kg: 1231.7, dudoso: false },
    });
  });

  it('CMA CGM: el puerto queda a la izquierda de su etiqueta, y la tara no es el peso bruto', async () => {
    const r = await leer([
      [5, 20, 'SHIPPER'], [3, 31, 'MIRA PRUEBA SA'], [3, 41, 'POLIGONO UNO SN'], [3, 69, 'SPAIN'], [6, 90, 'CONSIGNEE'], [288, 92, 'EXPORT REFERENCES'], [3, 103, 'PRUEBA SA'], [3, 131, 'DOMINICAN REPUBLIC'], [3, 142, 'TAX ID : 999000012'],
      [6, 164, 'NOTIFY PARTY, Carrier not to be responsible for failure to notify'], [3, 176, 'PRUEBA SA'], [179, 265, 'PORT OF LOADING'], [325, 265, 'PORT OF DISCHARGE'], [133, 274, 'VALENCIA'], [283, 274, 'CAUCEDO'],
      [429, 295, 'GROSS WEIGHT'], [515, 295, 'TARE'], [196, 304, "SHIPPER'S LOAD STOW AND COUNT"], [447, 318, 'KGS'], [505, 318, 'KGS'], [3, 327, 'TEMU9012348'], [128, 327, '1X40RH'], [426, 327, '10160.150'], [515, 327, '4580'],
    ]);
    expect(r).toMatchObject({
      embarcador: { nombre: 'MIRA PRUEBA SA', pais: 'ESPAÑA' }, consignatario: { nombre: 'PRUEBA SA', documento: '999000012' },
      puertoDescarga: 'CAUCEDO', pesoBruto: { kg: 10160.15, dudoso: false },
    });
  });

  it('a la orden: de una empresa es ella; del embarcador, de un banco o de nadie, no hay consignatario', async () => {
    const con = async (...lineas: string[]) => (await leer([[40, 40, 'BILL OF LADING'], [40, 60, 'CONSIGNEE'], ...lineas.map((l, i): [number, number, string] => [40, 72 + i * 11, l]), [40, 150, 'NOTIFY PARTY'], [40, 162, 'PRUEBA SRL']]));
    expect((await con('TO THE ORDER OF PRUEBA SRL', 'RNC 999000012')).consignatario).toMatchObject({ nombre: 'PRUEBA SRL', documento: '999000012' });
    expect((await con('TO ORDER OF:', 'PRUEBA SRL')).consignatario).toMatchObject({ nombre: 'PRUEBA SRL' });
    for (const lineas of [['TO ORDER'], ['TO THE ORDER OF SHIPPER'], ['TO THE ORDER OF', 'BANCO DE PRUEBA'], ['A LA ORDEN DE BANCO DE PRUEBA']]) {
      const r = await con(...lineas);
      expect(r.consignatario).toBeUndefined();
      expect(r.notificado).toMatchObject({ nombre: 'PRUEBA SRL' });
    }
  });

  it('en una línea, y sin tomar un teléfono por RNC', async () => {
    const r = await leer([[40, 40, 'GUIA AEREA No. 001-12345675'], [40, 60, 'Consignatario: Peña Prueba SRL'], [40, 72, 'Tel 809-555-1010'], [40, 100, 'Aeropuerto de destino: Santo Domingo'], [40, 120, 'Peso bruto: 7.5 KG']]);
    expect(r).toMatchObject({ consignatario: { nombre: 'PEÑA PRUEBA SRL', documento: '' }, puertoDescarga: 'SANTO DOMINGO', pesoBruto: { kg: 7.5, dudoso: false } });
  });

  it('varios contenedores: suma los pesos, y avisa si no cuadran con el total o se pueden leer de dos formas', async () => {
    const con = (a: string, b: string, total = '') => leer([
      [340, 200, 'GROSS WEIGHT'], [40, 214, 'MSKU1234565'], [340, 214, a], [40, 228, 'TCLU4455665'], [340, 228, b], ...(total ? [[40, 260, 'TOTAL'], [340, 260, total]] as [number, number, string][] : []),
      [40, 300, 'CONTAINERS: MSKU1234565, TCLU4455665'],
    ]);
    expect((await con('13185.600 KGS', '980.500 KGS', '14166.100 KGS')).pesoBruto).toEqual({ kg: 14166.1, dudoso: false });
    expect((await con('13,185.60', '8,120.00')).pesoBruto).toEqual({ kg: 21305.6, dudoso: false });
    expect((await con('13185.600 KGS', '8120.000 KGS', '22000.000 KGS')).pesoBruto).toEqual({ kg: 21305.6, dudoso: true });
    expect((await con('13,185 KGS', '8,120 KGS')).pesoBruto).toEqual({ kg: 21305, dudoso: true });
  });

  it('un puerto extranjero no se toma por uno dominicano, ni se busca más abajo', async () => {
    const r = await leer([[40, 40, 'PORT OF DISCHARGE'], [40, 52, 'KINGSTON, JAMAICA'], [40, 64, 'CAUCEDO']]);
    expect(r.puertoDescarga).toBeUndefined();
    expect((await leer([[40, 40, 'Port of discharge: HAINA TERMINAL']])).puertoDescarga).toBeUndefined();
    expect((await leer([[40, 40, 'Port of discharge: Rio Haina, Dominican Republic']])).puertoDescarga).toBe('RIO HAINA');
    expect((await leer([[40, 40, 'Port of discharge: HAINA']])).puertoDescarga).toBe('RIO HAINA');
  });
});
