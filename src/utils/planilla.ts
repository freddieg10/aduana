import * as XLSX from 'xlsx';

/**
 * The standard import workbook ("PLANILLA BASE", supplied by Freddie on 2026-12-17). The importer
 * reads only these two sheets:
 *
 *  - RENGLONES: one row per renglón, one column per field. DOC. EMBARQUE says which expediente
 *    the row belongs to, so one workbook may carry several (normally it carries one).
 *  - EXPEDIENTE: the header values as CAMPO / VALOR pairs, applied to every expediente of the
 *    workbook.
 *
 * The app builds the template itself rather than shipping the original file, which came out of
 * an Excel query table and carried the SQL Server connection string it was refreshed from.
 * Columns and their order are those of the original; EspecificacionProducto and ProductoTemporal
 * are hidden there and here.
 */
export const HOJA_RENGLONES = 'RENGLONES';
export const HOJA_EXPEDIENTE = 'EXPEDIENTE';
export const NOMBRE_PLANILLA = 'PLANILLA BASE.xlsx';

interface Columna {
  titulo: string;
  ancho: number;
  oculta?: boolean;
}

export const COLUMNAS_RENGLONES: Columna[] = [
  { titulo: 'DOC. EMBARQUE', ancho: 22 },
  { titulo: 'Partida', ancho: 14 },
  { titulo: 'CodigoProducto', ancho: 22 },
  { titulo: 'CodigoEstatusProducto', ancho: 26 },
  { titulo: 'ProductoAno', ancho: 14 },
  { titulo: 'FOB', ancho: 15 },
  { titulo: 'UNIDAD', ancho: 16 },
  { titulo: 'CANTIDAD', ancho: 12 },
  { titulo: 'Peso', ancho: 11 },
  { titulo: 'EspecificacionProducto', ancho: 25, oculta: true },
  { titulo: 'ProductoTemporal', ancho: 20, oculta: true },
  { titulo: 'CertificadoOrigen', ancho: 19 },
  { titulo: 'NumeroCertificadoOrigen', ancho: 28 },
  { titulo: 'PAISORIGEN', ancho: 23 },
  { titulo: 'Organico', ancho: 10 },
  { titulo: 'GradoAlcohol', ancho: 15 },
  { titulo: 'PrecioVentaCliente', ancho: 21 },
  { titulo: 'NumeroSerialProducto', ancho: 21 },
  { titulo: 'TipoVehiculo', ancho: 14 },
  { titulo: 'Chasis', ancho: 19 },
  { titulo: 'ColorVehiculo', ancho: 18 },
  { titulo: 'Motor', ancho: 16 },
  { titulo: 'CC', ancho: 6 },
  { titulo: 'DESCRIPCION', ancho: 61 },
  { titulo: 'UNITARIO', ancho: 11 },
  { titulo: 'FACTURA', ancho: 15 },
  // Not in the original: added on 2026-12-23 so a shipment with several suppliers says whose each product is.
  { titulo: 'SUPLIDOR', ancho: 30 },
];

/** The CAMPO column of the EXPEDIENTE sheet, in the template's order. */
export const CAMPOS_EXPEDIENTE = ['IMPORTADOR', 'PAIS PROCEDENCIA', 'ADMINISTRACION', 'FLETE', 'SEGURO', 'OTROS', 'PESO BRUTO'];

/** The empty template: both sheets with their headers, widths and hidden columns. */
export function construirPlanillaBase(): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();

  const renglones = XLSX.utils.aoa_to_sheet([COLUMNAS_RENGLONES.map((c) => c.titulo)]);
  renglones['!cols'] = COLUMNAS_RENGLONES.map((c) => ({ wch: c.ancho, hidden: c.oculta }));
  renglones['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: 0, c: COLUMNAS_RENGLONES.length - 1 } }) };
  XLSX.utils.book_append_sheet(wb, renglones, HOJA_RENGLONES);

  const expediente = XLSX.utils.aoa_to_sheet([['CAMPO', 'VALOR'], ...CAMPOS_EXPEDIENTE.map((c) => [c, ''])]);
  expediente['!cols'] = [{ wch: 18 }, { wch: 30 }];
  XLSX.utils.book_append_sheet(wb, expediente, HOJA_EXPEDIENTE);

  return wb;
}

/** Saves the template in the browser. */
export function descargarPlanillaBase(): void {
  XLSX.writeFile(construirPlanillaBase(), NOMBRE_PLANILLA);
}
