import type { Cliente, SuplidorMaestro } from '../types';
import { ADMINISTRACIONES } from '../data/catalogos';
import { escribirLibro, letraColumna, type Celda, type EstiloCelda, type HojaXlsx } from './libroXlsx';

/**
 * The standard import workbook ("PLANILLA BASE", supplied by Freddie on 2026-12-17). The importer
 * reads only these two sheets:
 *
 *  - RENGLONES: one row per renglón, one column per field. DOC. EMBARQUE says which expediente
 *    the row belongs to, so one workbook may carry several (normally it carries one).
 *  - EXPEDIENTE: the header values as CAMPO / VALOR pairs, applied to every expediente of the
 *    workbook.
 *
 * A third sheet, RECURSOS, is not read back: it lists the suplidores, clientes and administraciones
 * of the system so that the cells which name one offer it as a drop-down (Samuel, 2026-12-29).
 *
 * The app builds the template itself rather than shipping the original file, which came out of
 * an Excel query table and carried the SQL Server connection string it was refreshed from.
 * Columns and their order are those of the original; EspecificacionProducto and ProductoTemporal
 * are hidden there and here.
 */
export const HOJA_RENGLONES = 'RENGLONES';
export const HOJA_EXPEDIENTE = 'EXPEDIENTE';
export const HOJA_RECURSOS = 'RECURSOS';
export const NOMBRE_PLANILLA = 'PLANILLA BASE.xlsx';

interface Columna {
  titulo: string;
  ancho: number;
  oculta?: boolean;
  /** Look of its cells; codes are text, so Excel does not eat their leading zeros. */
  estilo?: 'texto' | 'dinero' | 'cantidad' | 'unitario' | 'centro';
  /** What a new row starts with, as a formula: Excel then copies it to every row of the table. */
  inicial?: { formula: string; valor: string | number | boolean };
}

export const COLUMNAS_RENGLONES: Columna[] = [
  { titulo: 'DOC. EMBARQUE', ancho: 22, estilo: 'texto' },
  { titulo: 'Partida', ancho: 14, estilo: 'texto' },
  { titulo: 'CodigoProducto', ancho: 22, estilo: 'texto' },
  { titulo: 'CodigoEstatusProducto', ancho: 26, estilo: 'centro' },
  { titulo: 'ProductoAno', ancho: 16, estilo: 'centro' },
  { titulo: 'FOB', ancho: 15, estilo: 'dinero' },
  { titulo: 'UNIDAD', ancho: 16, estilo: 'centro' },
  { titulo: 'CANTIDAD', ancho: 14, estilo: 'cantidad' },
  { titulo: 'Peso', ancho: 13, estilo: 'cantidad' },
  { titulo: 'EspecificacionProducto', ancho: 25, oculta: true },
  { titulo: 'ProductoTemporal', ancho: 20, oculta: true },
  { titulo: 'CertificadoOrigen', ancho: 21, estilo: 'centro', inicial: { formula: 'FALSE', valor: false } },
  { titulo: 'NumeroCertificadoOrigen', ancho: 28, estilo: 'texto' },
  { titulo: 'PAISORIGEN', ancho: 23, estilo: 'texto' },
  { titulo: 'Organico', ancho: 13, estilo: 'centro', inicial: { formula: 'FALSE', valor: false } },
  { titulo: 'GradoAlcohol', ancho: 17, estilo: 'centro', inicial: { formula: '0', valor: 0 } },
  { titulo: 'PrecioVentaCliente', ancho: 22, estilo: 'dinero' },
  { titulo: 'NumeroSerialProducto', ancho: 25, estilo: 'texto' },
  { titulo: 'TipoVehiculo', ancho: 16, estilo: 'texto' },
  { titulo: 'Chasis', ancho: 21, estilo: 'texto' },
  { titulo: 'ColorVehiculo', ancho: 18 },
  { titulo: 'Motor', ancho: 16, estilo: 'texto' },
  { titulo: 'CC', ancho: 9, estilo: 'centro' },
  { titulo: 'DESCRIPCION', ancho: 61 },
  { titulo: 'UNITARIO', ancho: 14, estilo: 'unitario', inicial: { formula: 'IFERROR(Renglones[[#This Row],[FOB]]/Renglones[[#This Row],[CANTIDAD]],"")', valor: '' } },
  { titulo: 'FACTURA', ancho: 17, estilo: 'texto' },
  // Not in the original: added on 2026-12-23 so a shipment with several suppliers says whose each product is.
  { titulo: 'SUPLIDOR', ancho: 38 },
];

/** The CAMPO column of the EXPEDIENTE sheet, in the template's order. */
export const CAMPOS_EXPEDIENTE = ['IMPORTADOR', 'PAIS PROCEDENCIA', 'ADMINISTRACION', 'FLETE', 'SEGURO', 'OTROS', 'PESO BRUTO'];

/** Help beside each campo, and whether it is one of the lists. */
const AYUDA_CAMPO: Record<string, string> = {
  IMPORTADOR: 'Elija el cliente de la lista, o escriba su RNC',
  'PAIS PROCEDENCIA': 'Nombre o código del país de donde viene la carga',
  ADMINISTRACION: 'Elija la administración de la lista, o escriba su código',
  FLETE: 'US$',
  SEGURO: 'US$',
  OTROS: 'US$',
  'PESO BRUTO': 'Kilogramos',
};

const PETROLEO = '0F4A4C';
const PIZARRA = '55615E';
const LINEA = 'D8DBD3';
const ESTILOS: Record<string, EstiloCelda> = {
  cabecera: { negrita: true, color: 'FFFFFF', fondo: PETROLEO, horizontal: 'center', borde: 'FFFFFF' },
  // The vehicle columns, which most shipments leave empty.
  cabeceraVehiculo: { negrita: true, color: 'FFFFFF', fondo: PIZARRA, horizontal: 'center', borde: 'FFFFFF' },
  texto: { formato: '@' },
  dinero: { formato: '#,##0.00' },
  cantidad: { formato: '#,##0.00##' },
  unitario: { formato: '#,##0.0000', color: PIZARRA },
  centro: { horizontal: 'center' },
  campo: { negrita: true, fondo: 'EFF0EB', borde: LINEA },
  valor: { formato: '@', horizontal: 'left', borde: LINEA },
  valorNumero: { formato: '#,##0.00', horizontal: 'left', borde: LINEA },
  ayuda: { color: PIZARRA },
};
const DE_VEHICULO = new Set(['TipoVehiculo', 'Chasis', 'ColorVehiculo', 'Motor', 'CC']);
/** Rows of RENGLONES that offer the suppliers, more than any shipment has. */
const FILAS_CON_LISTA = 5000;

export interface RecursosPlanilla {
  clientes?: Pick<Cliente, 'nombre' | 'documento'>[];
  suplidores?: Pick<SuplidorMaestro, 'nombre' | 'documento'>[];
}

function hojaRenglones(): HojaXlsx {
  const titulos = COLUMNAS_RENGLONES.map((c) => c.titulo);
  const suplidor = letraColumna(titulos.indexOf('SUPLIDOR'));
  return {
    nombre: HOJA_RENGLONES,
    color: PETROLEO,
    columnas: COLUMNAS_RENGLONES,
    filas: [
      { celdas: titulos, estilos: titulos.map((t) => (DE_VEHICULO.has(t) ? 'cabeceraVehiculo' : 'cabecera')), alto: 30 },
      { celdas: COLUMNAS_RENGLONES.map((c): Celda => c.inicial ?? null) },
    ],
    tablas: [{
      nombre: 'Renglones', columna: 0, titulos, filas: 1,
      calculadas: Object.fromEntries(COLUMNAS_RENGLONES.flatMap((c) => (c.inicial ? [[c.titulo, c.inicial.formula]] : []))),
    }],
    listas: [{
      celdas: `${suplidor}2:${suplidor}${FILAS_CON_LISTA}`, opciones: 'ListaSuplidores', titulo: 'Suplidor nuevo',
      mensaje: 'Ese suplidor no está registrado en el sistema. ¿Es nuevo?',
    }],
  };
}

function hojaExpediente(): HojaXlsx {
  const esTexto = (campo: string) => ['IMPORTADOR', 'PAIS PROCEDENCIA', 'ADMINISTRACION'].includes(campo);
  const celda = (campo: string) => `B${CAMPOS_EXPEDIENTE.indexOf(campo) + 2}`;
  return {
    nombre: HOJA_EXPEDIENTE,
    color: PETROLEO,
    columnas: [{ ancho: 24 }, { ancho: 52 }, { ancho: 56 }],
    filas: [
      { celdas: ['CAMPO', 'VALOR'], estilos: ['cabecera', 'cabecera'], alto: 30 },
      ...CAMPOS_EXPEDIENTE.map((c) => ({ celdas: [c, null, AYUDA_CAMPO[c] ?? null], estilos: ['campo', esTexto(c) ? 'valor' : 'valorNumero', 'ayuda'], alto: 22 })),
    ],
    listas: [
      { celdas: celda('IMPORTADOR'), opciones: 'ListaClientes', titulo: 'Cliente no registrado', mensaje: 'Ese cliente no está registrado en el sistema. ¿Dejarlo así?' },
      { celdas: celda('ADMINISTRACION'), opciones: 'ListaAdministraciones', titulo: 'Administración', mensaje: 'Esa administración no está en la lista de SIGA. Si escribió su código, continúe.' },
    ],
  };
}

const TABLAS_RECURSOS = [
  { nombre: 'Suplidores', titulos: ['SUPLIDOR', 'DOCUMENTO SUPLIDOR'], lista: 'ListaSuplidores' },
  { nombre: 'Clientes', titulos: ['CLIENTE', 'DOCUMENTO CLIENTE'], lista: 'ListaClientes' },
  { nombre: 'Administraciones', titulos: ['ADMINISTRACION', 'CODIGO'], lista: 'ListaAdministraciones' },
];

function hojaRecursos({ clientes = [], suplidores = [] }: RecursosPlanilla): HojaXlsx {
  const pares = (lista: { nombre: string; documento: string }[]) =>
    lista.filter((x) => x.nombre.trim()).map((x) => [x.nombre.trim(), x.documento]).sort((a, b) => a[0].localeCompare(b[0], 'es'));
  const datos = [pares(suplidores), pares(clientes), pares(ADMINISTRACIONES.map((a) => ({ nombre: a.nombre, documento: a.codigo })))];
  const alto = Math.max(1, ...datos.map((d) => d.length));
  // Each table takes two columns and leaves a narrow one after it.
  const enFila = <T,>(de: (tabla: number) => T[], hueco: T) => TABLAS_RECURSOS.flatMap((_, i) => (i ? [hueco, ...de(i)] : de(i)));
  return {
    nombre: HOJA_RECURSOS,
    color: PIZARRA,
    columnas: enFila((i) => [{ ancho: i === 2 ? 58 : 46 }, { ancho: i === 2 ? 12 : 26, estilo: 'texto' }], { ancho: 4 }),
    filas: [
      { celdas: enFila<Celda>((i) => TABLAS_RECURSOS[i].titulos, null), estilos: enFila<string | undefined>(() => ['cabecera', 'cabecera'], undefined), alto: 30 },
      ...Array.from({ length: alto }, (_, f) => ({ celdas: enFila<Celda>((i) => datos[i][f] ?? [null, null], null) })),
    ],
    tablas: TABLAS_RECURSOS.map(({ nombre, titulos }, i) => ({ nombre, titulos, columna: i * 3, filas: datos[i].length })),
  };
}

/** The template: the two sheets the importer reads, with their lists, and the data behind the lists. */
export const construirPlanillaBase = (recursos: RecursosPlanilla = {}): Uint8Array<ArrayBuffer> =>
  escribirLibro(
    [hojaRenglones(), hojaExpediente(), hojaRecursos(recursos)], ESTILOS,
    Object.fromEntries(TABLAS_RECURSOS.map((t) => [t.lista, `${t.nombre}[${t.titulos[0]}]`])),
  );
