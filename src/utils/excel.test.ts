import { describe, it, expect } from 'vitest';
import * as XLSX from 'xlsx';
import type { Cliente, SuplidorMaestro } from '../types';
import { normalizeHeader, resolveHeader, parseWorkbook, rowsToExpedientes, parsePartidas, findAdministracionByName } from './excel';
import { ADMINISTRACIONES } from '../data/catalogos';
import { COLUMNAS_RENGLONES, CAMPOS_EXPEDIENTE, construirPlanillaBase } from './planilla';

function workbook(sheets: Record<string, unknown[][]>): Uint8Array {
  const wb = XLSX.utils.book_new();
  for (const [name, rows] of Object.entries(sheets)) {
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), name);
  }
  return new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer);
}

const importar = (buf: Uint8Array, opts: Parameters<typeof rowsToExpedientes>[1] = {}) => {
  const parsed = parseWorkbook(buf);
  return rowsToExpedientes(parsed.rows, { cabecera: parsed.cabecera, ...opts });
};

const BRAVO: Cliente = {
  id: 'c1', tipo: 'Empresa Importadora', tipoDocumento: 'RNC', documento: '101-00001-1', nombre: 'BRAVO S A',
  email: '', calle: '', ciudad: '', telefono: '', zona: '', fax: '', pais: '214',
};

describe('normalizeHeader / resolveHeader', () => {
  it('strips accents, spaces and punctuation', () => {
    expect(normalizeHeader('País de Procedencia')).toBe('paisdeprocedencia');
    expect(normalizeHeader(' Valor  FOB ')).toBe('valorfob');
    expect(normalizeHeader('Doc. Embarque')).toBe('docembarque');
  });

  it('maps common Spanish and camelCase headers to fields', () => {
    expect(resolveHeader('Referencia')).toBe('reference');
    expect(resolveHeader('Código Importador')).toBe('importadorCodigo');
    expect(resolveHeader('Importador')).toBe('importadorNombre');
    expect(resolveHeader('País Origen')).toBe('paisOrigen');
    expect(resolveHeader('Valor FOB')).toBe('valorFob');
    expect(resolveHeader('Fecha de llegada')).toBe('eta');
    expect(resolveHeader('Tipo de despacho')).toBe('tipoDespacho');
    expect(resolveHeader('Fecha de declaración')).toBe('fechaDeclaracion');
    expect(resolveHeader('Columna Rara')).toBeUndefined();
  });

  it('recognises every column of the planilla base', () => {
    const esperado: Record<string, string> = {
      'DOC. EMBARQUE': 'docEmbarque', Partida: 'codigoPartida', CodigoProducto: 'codigoProducto',
      CodigoEstatusProducto: 'estadoProducto', ProductoAno: 'anio', FOB: 'valorFob', UNIDAD: 'unidad', CANTIDAD: 'cantidad',
      Peso: 'pesoKg', EspecificacionProducto: 'especificacion', ProductoTemporal: 'temporal', CertificadoOrigen: 'certificadoOrigen',
      NumeroCertificadoOrigen: 'certificadoOrigenNo', PAISORIGEN: 'paisOrigen', Organico: 'organico', GradoAlcohol: 'gradoAlcohol',
      PrecioVentaCliente: 'precioVentaMenor', NumeroSerialProducto: 'serial', TipoVehiculo: 'vehiculoTipo', Chasis: 'vehiculoChasis',
      ColorVehiculo: 'vehiculoColor', Motor: 'vehiculoMotor', CC: 'vehiculoCc', DESCRIPCION: 'descripcion', UNITARIO: 'unitario',
      // FACTURA on a renglón is the line's invoice (Factura_DVA), not the declaration's.
      FACTURA: 'facturaDva', SUPLIDOR: 'suplidorNombre',
    };
    expect(Object.fromEntries(COLUMNAS_RENGLONES.map((c) => [c.titulo, resolveHeader(c.titulo)]))).toEqual(esperado);
    expect(CAMPOS_EXPEDIENTE.map(resolveHeader)).toEqual([
      'importadorNombre', 'paisProcedenciaNombre', 'administracionNombre', 'flete', 'seguro', 'otros', 'pesoBrutoKg',
    ]);
  });
});

describe('findAdministracionByName', () => {
  it('resolves full and short names', () => {
    expect(findAdministracionByName('ADMINISTRACION HAINA ORIENTAL')).toBe('10030');
    expect(findAdministracionByName('Haina Oriental')).toBe('10030');
    expect(findAdministracionByName('Adm. Puerto Multimodal Caucedo')).toBe('10150');
    expect(findAdministracionByName('')).toBeUndefined();
  });
});

describe('parseWorkbook: only the RENGLONES and EXPEDIENTE sheets', () => {
  it('reads RENGLONES row by row and EXPEDIENTE as CAMPO / VALOR, and ignores every other sheet', () => {
    const buf = workbook({
      Notas: [['Referencia', 'Partida'], ['NO-LEER', '9999.99.99']],
      Renglones: [
        ['DOC. EMBARQUE', 'Partida', 'DESCRIPCION', 'CANTIDAD', 'FOB', 'Nota Interna'],
        ['BL-1', '4818.30.00', 'Servilletas', 10, 100, 'x'],
        ['BL-1', '4818.30.00', 'Servilletas rojas', 5, 60, 'y'],
      ],
      EXPEDIENTE: [['CAMPO', 'VALOR'], ['IMPORTADOR', 'BRAVO S A'], ['FLETE', 50], ['SEGURO', ''], ['CAMPO RARO', 'z']],
    });
    const parsed = parseWorkbook(buf);
    expect(parsed.sheets).toEqual(['Renglones', 'EXPEDIENTE']);
    expect(parsed.hojasIgnoradas).toEqual(['Notas']);
    expect(parsed.hojasFaltantes).toEqual([]);
    expect(parsed.rows).toHaveLength(2);
    expect(parsed.rows[0].fields).toMatchObject({ docEmbarque: 'BL-1', cantidad: 10, valorFob: 100 });
    expect(parsed.rows[0].extra['Nota Interna']).toBe('x');
    expect(parsed.cabecera.fields).toEqual({ importadorNombre: 'BRAVO S A', flete: 50 });
    expect(parsed.cabecera.mapping.SEGURO).toBe('seguro');
    expect(parsed.unmappedHeaders).toEqual(['Nota Interna', 'CAMPO RARO']);
  });

  it('a workbook without RENGLONES imports nothing and says which sheet is missing', () => {
    const parsed = parseWorkbook(workbook({ Hoja1: [['Partida', 'Descripción'], ['4818.30.00', 'x']] }));
    expect(parsed.hojasFaltantes).toEqual(['RENGLONES', 'EXPEDIENTE']);
    expect(parsed.hojasIgnoradas).toEqual(['Hoja1']);
    expect(parsed.rows).toEqual([]);
  });

  it('coerces dates, numbers with symbols and booleans', () => {
    const buf = workbook({
      RENGLONES: [
        ['DOC. EMBARQUE', 'Fecha de llegada', 'FOB', 'Organico', 'Partida'],
        ['R1', new Date(Date.UTC(2026, 3, 25, 12)), '$1,234.50', 'Sí', '01'],
      ],
    });
    const [row] = parseWorkbook(buf).rows;
    expect(row.fields.eta).toBe('2026-04-25');
    expect(row.fields.valorFob).toBe(1234.5);
    expect(row.fields.organico).toBe(true);
  });

  it('skips fully empty rows', () => {
    const buf = workbook({ RENGLONES: [['DOC. EMBARQUE', 'Partida'], ['R1', '1'], ['', ''], ['R2', '2']] });
    expect(parseWorkbook(buf).rows).toHaveLength(2);
  });
});

describe('planilla base', () => {
  const abrirPlanilla = () => XLSX.read(construirPlanillaBase({ clientes: [BRAVO], suplidores: [{ nombre: 'WISE & CO', documento: 'PA-1' }, { nombre: 'ACME', documento: '' }] }), { type: 'array', cellFormula: true, cellStyles: true });

  it('the template the app hands out imports column for column', () => {
    const wb = abrirPlanilla();
    expect(wb.SheetNames).toEqual(['RENGLONES', 'EXPEDIENTE', 'RECURSOS']);
    // The original hides EspecificacionProducto and ProductoTemporal.
    expect(wb.Sheets.RENGLONES['!cols']?.filter((c) => c?.hidden).length).toBe(2);
    XLSX.utils.sheet_add_aoa(wb.Sheets.RENGLONES, [[
      'WH26070084A', '8703.23.91', 'P-1', 'IC04-002', 2024, 28500, 1, 1, 2100, 'SUV 4X4', 'NO', 'SI', 'CO-77', 'ESTADOS UNIDOS', 'NO', 0, 0, 'SN-9',
      'Jeep', '1C4RJFAG5FC123456', 'NEGRO', 'V6', 3600, 'JEEP GRAND CHEROKEE', 28500, 'F-100', 'WISE GLOBAL',
    ]], { origin: 'A2' });
    XLSX.utils.sheet_add_aoa(wb.Sheets.EXPEDIENTE, [['BRAVO S A'], ['724'], ['10030'], [800], [50], [10], [2500]], { origin: 'B2' });
    const parsed = parseWorkbook(new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer));
    expect(parsed.hojasFaltantes).toEqual([]);
    // RECURSOS is the template's own: nothing to warn about.
    expect(parsed.hojasIgnoradas).toEqual([]);
    expect(parsed.unmappedHeaders).toEqual([]);

    const [e] = rowsToExpedientes(parsed.rows, { cabecera: parsed.cabecera, clientes: [BRAVO], tasaCambio: 60.92 });
    expect(e.declaracion).toMatchObject({
      docEmbarque: 'WH26070084A', tipoDespacho: 'GENERAL', noDeclaracion: '',
      paisProcedenciaCodigo: '724', paisProcedenciaNombre: 'ESPAÑA',
      administracionCodigo: '10030', administracionNombre: 'ADMINISTRACION HAINA ORIENTAL',
    });
    expect(e.reference).toBe('WH26070084A');
    expect(e.importador).toEqual({ codigo: '101-00001-1', nombre: 'BRAVO S A', tipoDocumento: 'RNC', paisDocumento: '214' });
    expect(e.valores).toMatchObject({ tasaCambio: 60.92, flete: 800, seguro: 50, otros: 10, valorFobTotal: 28500, valorCifTotal: 29360 });
    expect(e.pesoMercancia.pesoBrutoKg).toBe(2500);
    expect(e.partidas[0]).toMatchObject({
      codigoPartida: '8703.23.91', codigoProducto: 'P-1', estadoProducto: 'IC04-002', anio: '2024', unidad: '1', pesoKg: 2100,
      especificacion: 'SUV 4X4', temporal: false, certificadoOrigen: true, certificadoOrigenNo: 'CO-77', paisOrigen: 'ESTADOS UNIDOS',
      serial: 'SN-9', facturaDva: 'F-100', suplidor: 'WISE GLOBAL', descripcion: 'JEEP GRAND CHEROKEE',
      vehiculo: { tipo: 'IC58-022', chasis: '1C4RJFAG5FC123456', color: 'NEGRO', motor: 'V6', cc: 3600 },
    });
  });
});

describe('planilla base: valores iniciales y RECURSOS', () => {
  const RECURSOS = { clientes: [BRAVO], suplidores: [{ nombre: 'WISE & CO', documento: 'PA-1' }, { nombre: 'ACME', documento: '' }] };
  const libro = XLSX.read(construirPlanillaBase(RECURSOS), { type: 'array', cellFormula: true });

  it('la fila 2 trae FALSE, FALSE, 0 y la fórmula del unitario', () => {
    const { RENGLONES } = libro.Sheets;
    const celda = (titulo: string) => RENGLONES[XLSX.utils.encode_cell({ r: 1, c: COLUMNAS_RENGLONES.findIndex((c) => c.titulo === titulo) })];
    expect(celda('CertificadoOrigen')).toMatchObject({ t: 'b', v: false });
    expect(celda('Organico')).toMatchObject({ t: 'b', v: false });
    expect(celda('GradoAlcohol')).toMatchObject({ t: 'n', v: 0 });
    expect(celda('UNITARIO').f).toBe('IFERROR(Renglones[[#This Row],[FOB]]/Renglones[[#This Row],[CANTIDAD]],"")');
  });

  it('una fila que solo tiene los valores iniciales no es un renglón', () => {
    expect(parseWorkbook(construirPlanillaBase(RECURSOS)).rows).toEqual([]);
    const buf = workbook({ RENGLONES: [['Partida', 'CertificadoOrigen', 'Organico', 'GradoAlcohol', 'UNITARIO'], ['', false, false, 0, ''], ['4818.30.00', false, false, 0, 2.5], ['', true, 'FALSO', 0, 0]] });
    expect(parseWorkbook(buf).rows.map((r) => r.rowNumber)).toEqual([3]);
  });

  it('RECURSOS lista suplidores, clientes y administraciones en orden, con su documento', () => {
    const filas = XLSX.utils.sheet_to_json<string[]>(libro.Sheets.RECURSOS, { header: 1 });
    expect(filas[0]).toEqual(['SUPLIDOR', 'DOCUMENTO SUPLIDOR', undefined, 'CLIENTE', 'DOCUMENTO CLIENTE', undefined, 'ADMINISTRACION', 'CODIGO']);
    expect(filas[1].slice(0, 5)).toEqual(['ACME', '', undefined, 'BRAVO S A', '101-00001-1']);
    expect(filas[2].slice(0, 2)).toEqual(['WISE & CO', 'PA-1']);
    // Every administración of the catalog, and picking one from the list imports it with its code.
    const nombres = filas.slice(1).map((f) => f[6]).filter(Boolean);
    expect(nombres).toHaveLength(ADMINISTRACIONES.length);
    for (const nombre of nombres) {
      const [e] = importar(workbook({ RENGLONES: [['DOC. EMBARQUE', 'Partida'], ['B', '1']], EXPEDIENTE: [['CAMPO', 'VALOR'], ['ADMINISTRACION', nombre], ['IMPORTADOR', 'BRAVO S A']] }), { clientes: [BRAVO] });
      expect(e.declaracion.administracionNombre).toBe(nombre);
      expect(e.importador.codigo).toBe('101-00001-1');
    }
  });
});

describe('rowsToExpedientes', () => {
  it('el tipo elegido vale para la hoja que no trae uno', () => {
    const buf = workbook({ RENGLONES: [['DOC. EMBARQUE', 'Partida'], ['BL-1', '1']] });
    expect(importar(buf)[0].tipoExpediente).toBe('importacion');
    expect(importar(buf, { tipoExpediente: 'preliquidacion' })[0].tipoExpediente).toBe('preliquidacion');
    expect(importar(workbook({ RENGLONES: [['DOC. EMBARQUE', 'Partida', 'Tipo expediente'], ['BL-1', '1', 'Exportación']] }), { tipoExpediente: 'preliquidacion' })[0].tipoExpediente).toBe('exportacion');
  });

  it('el mismo BL escrito de dos formas es un solo expediente', () => {
    const buf = workbook({ RENGLONES: [['DOC. EMBARQUE', 'Partida'], ['WH-2607 84a', '1'], ['WH260784A', '2'], ['WH260784B', '3']] });
    expect(importar(buf).map((e) => e.partidas.length)).toEqual([2, 1]);
  });

  it('el cliente con observación propia la lleva en vez de la estándar', () => {
    const buf = workbook({ RENGLONES: [['DOC. EMBARQUE', 'Partida'], ['BL-1', '1']], EXPEDIENTE: [['CAMPO', 'VALOR'], ['IMPORTADOR', 'BRAVO S A']] });
    const opciones = { clientes: [BRAVO], observacionSiga: 'ESTANDAR', remarkExcepciones: [{ clienteKey: 'RNC:101000011', nombre: 'BRAVO S A', texto: 'SOLO BRAVO' }] };
    expect(importar(buf, opciones)[0].declaracion.observacionSiga).toBe('SOLO BRAVO');
    expect(importar(buf, { ...opciones, clientes: [], remarkExcepciones: [] })[0].declaracion.observacionSiga).toBe('ESTANDAR');
  });

  it('groups renglones by DOC. EMBARQUE and applies the EXPEDIENTE sheet to each', () => {
    const buf = workbook({
      RENGLONES: [
        ['DOC. EMBARQUE', 'Partida', 'DESCRIPCION', 'CANTIDAD', 'FOB', 'FACTURA'],
        ['BL-1', '4818.30.00', 'A', 10, 100, 'F-1'],
        ['BL-1', '4818.30.00', 'B', 5, 60, 'F-1'],
        ['BL-2', '5208.11.10', 'C', 1, 12, 'F-2'],
      ],
      EXPEDIENTE: [['CAMPO', 'VALOR'], ['PAIS PROCEDENCIA', 'España'], ['ADMINISTRACION', 'Haina Oriental'], ['FLETE', 50]],
    });
    const [a, b] = importar(buf);
    expect(a.declaracion.docEmbarque).toBe('BL-1');
    expect(a.partidas).toHaveLength(2);
    expect(a.partidas[0]).toMatchObject({ unitario: 10, facturaDva: 'F-1' });
    // The accepted DUA leaves CommercialInvoiceNo empty: the line invoices are not copied up.
    expect(a.declaracion.facturaComercialNo).toBe('');
    expect(a.declaracion.paisProcedenciaCodigo).toBe('724');
    expect(a.declaracion.administracionCodigo).toBe('10030');
    expect(a.valores).toMatchObject({ valorFobTotal: 160, flete: 50, valorCifTotal: 210 });
    expect(a.consignatario).toEqual(a.importador);
    expect(a.agenteAduanal.nombre).toBe('ARMESSAG, SRL');
    expect(a.regimenAduanero.codigo).toBe('1');
    expect(b.declaracion.docEmbarque).toBe('BL-2');
    expect(b.valores.flete).toBe(50);
  });

  it('rows without DOC. EMBARQUE make one expediente together', () => {
    const buf = workbook({ RENGLONES: [['DOC. EMBARQUE', 'Partida', 'DESCRIPCION'], ['', '4818.30.00', 'A'], ['', '4818.30.00', 'B']] });
    const exps = importar(buf);
    expect(exps).toHaveLength(1);
    expect(exps[0].partidas).toHaveLength(2);
  });

  it('takes the importador from Relacionados by RNC or by name, and keeps an unknown one as typed', () => {
    const hoja = (importador: string) => workbook({ RENGLONES: [['DOC. EMBARQUE', 'Partida'], ['BL', '1']], EXPEDIENTE: [['CAMPO', 'VALOR'], ['IMPORTADOR', importador]] });
    expect(importar(hoja('101000011'), { clientes: [BRAVO] })[0].importador.nombre).toBe('BRAVO S A');
    expect(importar(hoja('Bravo S.A.'), { clientes: [BRAVO] })[0].importador.codigo).toBe('101-00001-1');
    expect(importar(hoja('130-99999-9'), { clientes: [BRAVO] })[0].importador).toMatchObject({ codigo: '130-99999-9', nombre: '' });
    expect(importar(hoja('NUEVO CLIENTE'), { clientes: [BRAVO] })[0].importador).toMatchObject({ codigo: '', nombre: 'NUEVO CLIENTE' });
  });

  it('accepts the administración as a code, including one Excel stored as a number', () => {
    const hoja = (admin: unknown) => workbook({ RENGLONES: [['DOC. EMBARQUE', 'Partida'], ['BL', '1']], EXPEDIENTE: [['CAMPO', 'VALOR'], ['ADMINISTRACION', admin]] });
    expect(importar(hoja('10150'))[0].declaracion.administracionNombre).toBe('ADMINISTRACION PUERTO MULTIMODAL CAUCEDO');
    expect(importar(hoja(406))[0].declaracion.administracionCodigo).toBe('00406');
    expect(importar(hoja('ADMINISTRACION HAINA ORIENTAL (10030)'))[0].declaracion.administracionCodigo).toBe('10030');
  });

  it('defaults: tipo de despacho GENERAL, the Settings remark and rate, no declaration number', () => {
    const buf = workbook({ RENGLONES: [['DOC. EMBARQUE', 'Partida'], ['BL', '0101.21.00']] });
    const [e] = importar(buf, { tasaCambio: 60.92, observacionSiga: 'REMARK DE CONFIGURACION' });
    expect(e.declaracion.tipoDespacho).toBe('GENERAL');
    expect(e.declaracion.observacionSiga).toBe('REMARK DE CONFIGURACION');
    expect(e.declaracion.noDeclaracion).toBe('');
    expect(e.valores.tasaCambio).toBe(60.92);
    expect(e.status).toBe('registrado');
    const [sinOpciones] = importar(buf);
    expect(sinOpciones.declaracion.observacionSiga).toBe('DECLARAMOS EN BASE A LA INFORMACIÓN PROPORCIONADA POR EL CLIENTE');
  });

  it('a status from Presentado on needs the declaration number, otherwise the file starts as Registrado', () => {
    const hoja = (estado: string, numero: string) => workbook({
      RENGLONES: [['DOC. EMBARQUE', 'Partida'], ['BL', '1']],
      EXPEDIENTE: [['CAMPO', 'VALOR'], ['ESTATUS', estado], ['NO. DECLARACION', numero]],
    });
    expect(importar(hoja('Presentado', ''))[0].status).toBe('registrado');
    expect(importar(hoja('Presentado', '10030-IC01-2612-0001'))[0].status).toBe('presentado');
    expect(importar(hoja('EN VERIFICACION', 'X-1'))[0].status).toBe('en_verificacion');
    expect(importar(hoja('proceso_verificacion', 'X-1'))[0].status).toBe('en_verificacion');
    expect(importar(hoja('PEND. APROBACIONES VUCE/DGA', ''))[0].status).toBe('pend_aprobaciones');
    expect(importar(hoja('Pre-liquidado pend. info.', ''))[0].status).toBe('pre_liquidado_pend_info');
  });

  it('reads the document-reception and declaration dates when the EXPEDIENTE sheet carries them', () => {
    const buf = workbook({
      RENGLONES: [['DOC. EMBARQUE', 'Partida'], ['BL', '1']],
      EXPEDIENTE: [['CAMPO', 'VALOR'], ['FECHA DE DECLARACION', '2026-12-15'], ['FECHA RECEPCION DOCUMENTOS', '2026-12-10']],
    });
    expect(importar(buf)[0].informacionAdicional).toMatchObject({ fechaDeclaracion: '2026-12-15', fechaRecepcionDocumentos: '2026-12-10' });
  });

  it('each renglón keeps its own suplidor, resolved in Relacionados, and the expediente gets them all', () => {
    const mumbai = { tipoDocumento: 'TID', documento: 'IN-AAACM1234A', nombre: 'Mumbai Textiles Co.', pais: '356' } as SuplidorMaestro;
    const buf = workbook({ RENGLONES: [
      ['DOC. EMBARQUE', 'Partida', 'DESCRIPCION', 'SUPLIDOR'],
      ['BL', '1', 'A', 'MUMBAI TEXTILES CO'], ['BL', '1', 'B', 'IN-AAACM1234A'], ['BL', '1', 'C', 'Otro Proveedor'], ['BL', '1', 'D', ''],
    ] });
    const [e] = importar(buf, { suplidores: [mumbai] });
    expect(e.partidas.map((p) => p.suplidor)).toEqual(['Mumbai Textiles Co.', 'Mumbai Textiles Co.', 'Otro Proveedor', '']);
    expect(e.suplidores).toEqual([
      { codigo: 'IN-AAACM1234A', nombre: 'Mumbai Textiles Co.', nacionalidad: 'INDIA', tipoDocumento: 'TID' },
      { codigo: '', nombre: 'Otro Proveedor', nacionalidad: '' },
    ]);
  });

  it('an ETA may say PENDIENTE, and the tipo may be a pre-liquidación', () => {
    const buf = workbook({
      RENGLONES: [['DOC. EMBARQUE', 'Partida'], ['BL', '1']],
      EXPEDIENTE: [['CAMPO', 'VALOR'], ['ETA', 'Pendiente'], ['TIPO', 'Pre-liquidación'], ['PESO NETO', 80]],
    });
    const [e] = importar(buf);
    expect(e.declaracion).toMatchObject({ eta: '', etaPendiente: true });
    expect(e.tipoExpediente).toBe('preliquidacion');
    expect(e.pesoMercancia.pesoNetoDigitado).toBe(80);
  });

  it('turns a notes column into observations and recognises tipo', () => {
    const buf = workbook({ RENGLONES: [['DOC. EMBARQUE', 'Tipo', 'Observaciones', 'Partida'], ['R', 'Exportación', 'falta permiso', '1']] });
    const [e] = importar(buf);
    expect(e.tipoExpediente).toBe('exportacion');
    expect(e.observaciones.map((o) => o.texto)).toEqual(['falta permiso']);
  });
});

describe('parsePartidas', () => {
  it('reads the RENGLONES sheet and only rows that look like line items', () => {
    const buf = workbook({ RENGLONES: [['Partida', 'DESCRIPCION', 'CANTIDAD', 'FOB', 'Extra'], ['1', 'x', 2, 10, 'e'], ['', '', '', '', '']] });
    const { partidas, unmappedHeaders, sinHojaRenglones } = parsePartidas(buf);
    expect(sinHojaRenglones).toBe(false);
    expect(partidas).toHaveLength(1);
    expect(partidas[0].unitario).toBe(5);
    expect(unmappedHeaders).toEqual(['Extra']);
  });

  it('a workbook without RENGLONES brings no renglones', () => {
    const r = parsePartidas(workbook({ Hoja1: [['Partida', 'Descripción'], ['1', 'x']] }));
    expect(r).toMatchObject({ partidas: [], sinHojaRenglones: true });
  });

  /* Everything behind the renglón's eye icon, as a client sheet would title it. */
  it('imports the detail fields, not just the grid columns', () => {
    const buf = workbook({ RENGLONES: [
      ['Partida', 'Descripción', 'Cantidad', 'Unidad', 'Valor FOB', 'Marca', 'Modelo', 'Año', 'Peso', 'Serial',
        'Tipo de Vehículo', 'Chasis', 'Color', 'Motor', 'Cilindraje',
        'Certificado de Origen', 'No. Certificado Origen', 'Temporal', 'Orgánico', 'Grado Alcohólico', 'Precio Venta', 'Descripción Adicional'],
      ['8703.23.91', 'JEEP GRAND CHEROKEE', 1, 'UND', '28,500.00', 'JEEP', 'GRAND CHEROKEE', 2024, 2100, 'SN-1',
        'JEEPETA', '1C4RJFAG5FC123456', 'NEGRO', 'V6-3.6', 3600,
        'Sí', 'CO-2026-77', 'NO', 'NO', '', '', 'Usado, en buen estado'],
      ['2208.30.20', 'WHISKY', 120, 'Litros', 480, '', '', '', '', '',
        'IC58-013', '', '', '', '',
        'CO-99', '', 'X', 'no', '40%', 'RD$ 1,250.50', ''],
    ] });
    const { partidas, unmappedHeaders } = parsePartidas(buf);
    expect(unmappedHeaders).toEqual([]);
    expect(partidas[0]).toMatchObject({
      unidad: '1', valorFob: 28_500, marca: 'JEEP', modelo: 'GRAND CHEROKEE', anio: '2024', pesoKg: 2100, serial: 'SN-1',
      // Not an IC58 type: kept as typed, and the SIGA export check flags it.
      vehiculo: { tipo: 'JEEPETA', chasis: '1C4RJFAG5FC123456', color: 'NEGRO', motor: 'V6-3.6', cc: 3600 },
      certificadoOrigen: true, certificadoOrigenNo: 'CO-2026-77', temporal: false, organico: false,
      descripcionAdicional: 'Usado, en buen estado',
    });
    // A certificate number under "Certificado de Origen" means yes, with that number.
    expect(partidas[1]).toMatchObject({
      unidad: '10', certificadoOrigen: true, certificadoOrigenNo: 'CO-99', temporal: true, organico: false,
      gradoAlcohol: 40, precioVentaMenor: 1250.5, vehiculo: { tipo: 'IC58-013' },
    });
  });

  it('the estado de producto may come as code, number or name', () => {
    const buf = workbook({ RENGLONES: [['Partida', 'DESCRIPCION', 'CodigoEstatusProducto'], ['1', 'a', 'IC04-002'], ['1', 'b', 2], ['1', 'c', 'usado'], ['1', 'd', '']] });
    expect(parsePartidas(buf).partidas.map((p) => p.estadoProducto)).toEqual(['IC04-002', 'IC04-002', 'IC04-002', 'IC04-001']);
  });

  it('a "NO" in a yes/no column is no', () => {
    const buf = workbook({ RENGLONES: [['Partida', 'Descripción', 'Orgánico'], ['0101.21.00', 'caballo', 'NO'], ['0101.21.00', 'caballo', 'SI']] });
    expect(parsePartidas(buf).partidas.map((p) => p.organico)).toEqual([false, true]);
  });
});

describe('CSV', () => {
  it('a CSV has one unnamed sheet and is read as RENGLONES', () => {
    const csv = new TextEncoder().encode('DOC. EMBARQUE,Partida,DESCRIPCION\nBL-9,4818.30.00,Servilletas\n');
    const parsed = parseWorkbook(csv);
    expect(parsed.hojasFaltantes).toEqual(['EXPEDIENTE']);
    expect(parsed.rows[0].fields).toMatchObject({ docEmbarque: 'BL-9', descripcion: 'Servilletas' });
  });
});
