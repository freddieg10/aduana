import * as XLSX from 'xlsx';
import { ExpedienteStatus } from '../types';
import type { Cliente, EntidadAduanal, Partida, Suplidor, SuplidorMaestro, TipoDocumento, TipoExpediente } from '../types';
import { emptyInformacionAdicional, type NewExpediente } from '../store/expedientesStore';
import {
  ADMINISTRACIONES, AGENTE_ADUANAL_DEFAULT, ESTADOS_PRODUCTO, PAIS_RD, TASA_CAMBIO_DEFAULT, TIPOS_DESPACHO, TIPOS_DOCUMENTO,
  TIPO_DESPACHO_DEFAULT, findAdministracion, findRegimen, tipoVehiculoSiga, unidadSiga, REMARK_ESTANDAR,
} from '../data/catalogos';
import { TIPO_DOCUMENTO_DEFAULT, clienteToEntidad, normalizeDocumento } from './documento';
import { emptyPartida, withDerived } from './partida';
import { findCountryByName } from '../data/countries';
import { parseLegacyNotes } from './observaciones';
import { ESTADO_LEGACY, NOMBRES_ESTADO, estadoPermitido } from './estados';
import { HOJA_EXPEDIENTE, HOJA_RECURSOS, HOJA_RENGLONES } from './planilla';
import { claveBl } from './blUnico';
import { remarkDe, type ExcepcionRemark } from './remarkSiga';
import { resolverSuplidor } from './suplidores';
import { tipoContenedor } from '../data/contenedores';

/* ------------------------------------------------------------------ */
/* Header normalisation                                                */
/* ------------------------------------------------------------------ */

/** "País de Procedencia" -> "paisdeprocedencia"; "Valor FOB" -> "valorfob". */
export function normalizeHeader(h: unknown): string {
  return String(h ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

/**
 * Every field an Excel row can populate, keyed by a canonical name. Each entry lists
 * the header aliases (already normalised) that map to it. Add aliases here when a
 * client sends a new spreadsheet layout.
 */
export type FieldKey =
  | 'reference' | 'tipoExpediente' | 'status' | 'digitador' | 'gestor' | 'notes'
  | 'observacionSiga' | 'eta' | 'tipoDespacho' | 'administracionCodigo' | 'administracionNombre'
  | 'noDeclaracion' | 'fechaDeclaracion' | 'fechaRecepcionDocumentos' | 'docEmbarque' | 'depositoDestino' | 'puertoEntrada'
  | 'paisProcedenciaCodigo' | 'paisProcedenciaNombre' | 'facturaComercialNo'
  | 'importadorCodigo' | 'importadorNombre' | 'importadorTipoDoc' | 'agenteCodigo' | 'agenteNombre'
  | 'consignatarioCodigo' | 'consignatarioNombre' | 'compradorCodigo' | 'compradorNombre'
  | 'suplidorCodigo' | 'suplidorNombre' | 'suplidorNacionalidad'
  | 'numeroFactura' | 'fechaFactura' | 'valorFactura'
  | 'contenedorTipo' | 'contenedorNumero' | 'sello1' | 'sello2' | 'tipoCarga'
  | 'tasaCambio' | 'valorFobTotal' | 'seguro' | 'flete' | 'otros' | 'valorCifTotal'
  | 'regimenCodigo' | 'regimenNombre' | 'acuerdo'
  | 'codigoMercancia' | 'pesoBrutoKg' | 'pesoNetoKg'
  | 'codigoPartida' | 'codigoProducto' | 'descripcion' | 'organico' | 'cantidad' | 'unidad' | 'paisOrigen'
  | 'valorFob' | 'unitario' | 'facturaDva'
  | 'marca' | 'modelo' | 'estadoProducto' | 'anio' | 'serial' | 'especificacion'
  // detail behind the renglón's eye icon
  | 'pesoKg' | 'descripcionAdicional' | 'temporal' | 'certificadoOrigen' | 'certificadoOrigenNo'
  | 'gradoAlcohol' | 'precioVentaMenor'
  | 'vehiculoTipo' | 'vehiculoChasis' | 'vehiculoColor' | 'vehiculoMotor' | 'vehiculoCc';

const FIELD_ALIASES: Record<FieldKey, string[]> = {
  reference: ['reference', 'referencia', 'expediente', 'ref'],
  tipoExpediente: ['tipoexpediente', 'tipo', 'operacion'],
  status: ['status', 'estado', 'estatus'],
  digitador: ['digitador'],
  gestor: ['gestor'],
  notes: ['notes', 'notas', 'observaciones', 'observacion', 'comentarios'],

  observacionSiga: ['observacionsiga', 'observaciondga', 'remarksiga', 'remark'],
  eta: ['eta', 'fechallegada', 'fechadellegada', 'llegada', 'arribo'],
  tipoDespacho: ['tipodespacho', 'tipodedespacho', 'despacho'],
  administracionCodigo: ['administracioncodigo', 'codigoadministracion', 'codadministracion', 'codadmin', 'administracioncod'],
  administracionNombre: ['administracionnombre', 'administracion', 'nombreadministracion', 'aduana'],
  noDeclaracion: ['nodeclaracion', 'numerodeclaracion', 'declaracion', 'numdeclaracion', 'nodedeclaracion', 'numerodedeclaracion'],
  fechaDeclaracion: ['fechadeclaracion', 'fechadedeclaracion', 'fechadeladeclaracion', 'declarationdate'],
  fechaRecepcionDocumentos: ['fecharecepciondocumentos', 'fechaderecepciondocumentos', 'fechaderecepciondedocumentos', 'fecharecepcion', 'recepciondocumentos', 'fecharecepciondocs'],
  docEmbarque: ['docembarque', 'documentoembarque', 'documentodeembarque', 'bl', 'billoflading', 'conocimientodeembarque', 'guia'],
  depositoDestino: ['depositodestino', 'deposito', 'depositodedestino', 'almacen'],
  puertoEntrada: ['puertoentrada', 'puertodeentrada', 'puerto'],
  paisProcedenciaCodigo: ['paisprocedenciacodigo', 'codigopaisprocedencia', 'codpaisprocedencia', 'codpais', 'codigopais'],
  paisProcedenciaNombre: ['paisprocedencianombre', 'paisprocedencia', 'paisdeprocedencia', 'procedencia', 'pais'],
  facturaComercialNo: ['facturacomercialno', 'facturacomercial', 'nofacturacomercial'],

  importadorCodigo: ['importadorcodigo', 'codigoimportador', 'codimportador', 'clientecodigo', 'codigocliente', 'codcliente', 'rnc', 'rncimportador', 'documentoimportador'],
  importadorNombre: ['importadornombre', 'importador', 'nombreimportador', 'cliente', 'nombrecliente'],
  importadorTipoDoc: ['importadortipodoc', 'tipodocumento', 'tipodoc', 'tipodocumentoimportador', 'tipodocimportador'],
  agenteCodigo: ['agentecodigo', 'codigoagente', 'agenteaduanalcodigo', 'codagente'],
  agenteNombre: ['agentenombre', 'agente', 'agenteaduanal', 'nombreagente'],
  consignatarioCodigo: ['consignatariocodigo', 'codigoconsignatario', 'codconsignatario'],
  consignatarioNombre: ['consignatarionombre', 'consignatario', 'nombreconsignatario'],
  compradorCodigo: ['compradorcodigo', 'codigocomprador', 'codcomprador'],
  compradorNombre: ['compradornombre', 'comprador', 'compradorexportacion', 'nombrecomprador'],
  suplidorCodigo: ['suplidorcodigo', 'codigosuplidor', 'codsuplidor', 'proveedorcodigo', 'codigoproveedor'],
  suplidorNombre: ['suplidornombre', 'suplidor', 'nombresuplidor', 'proveedor', 'nombreproveedor', 'supplier'],
  suplidorNacionalidad: ['suplidornacionalidad', 'nacionalidad', 'nacionalidadsuplidor', 'paissuplidor'],

  numeroFactura: ['numerofactura', 'nofactura', 'numfactura', 'invoice', 'invoiceno', 'invoicenumber'],
  fechaFactura: ['fechafactura', 'fechadefactura', 'invoicedate'],
  valorFactura: ['valorfactura', 'montofactura', 'invoicevalue', 'totalfactura'],

  contenedorTipo: ['contenedortipo', 'tipocontenedor', 'tipodecontenedor'],
  contenedorNumero: ['contenedornumero', 'nocontenedor', 'numerocontenedor', 'contenedor', 'container', 'containerno'],
  sello1: ['sello1', 'sello', 'seal', 'seal1', 'precinto', 'precinto1'],
  sello2: ['sello2', 'seal2', 'precinto2'],
  tipoCarga: ['tipocarga', 'tipodecarga', 'carga'],

  tasaCambio: ['tasacambio', 'tasadecambio', 'tasa', 'exchangerate'],
  valorFobTotal: ['valorfobtotal', 'fobtotal', 'totalfob'],
  seguro: ['seguro', 'insurance'],
  flete: ['flete', 'freight'],
  otros: ['otros', 'otrosgastos', 'other'],
  valorCifTotal: ['valorciftotal', 'ciftotal', 'totalcif', 'cif'],

  regimenCodigo: ['regimencodigo', 'codigoregimen', 'codregimen'],
  regimenNombre: ['regimennombre', 'regimen', 'regimenaduanero', 'nombreregimen'],
  acuerdo: ['acuerdo', 'acuerdocomercial', 'tratado'],

  codigoMercancia: ['codigomercancia', 'codmercancia', 'mercancia'],
  pesoBrutoKg: ['pesobrutokg', 'pesobruto', 'bruto', 'grossweight'],
  pesoNetoKg: ['pesonetokg', 'pesoneto', 'neto', 'netweight'],

  codigoPartida: ['codigopartida', 'partida', 'partidaarancelaria', 'codigo', 'arancel', 'codigoarancelario', 'hscode', 'renglon', 'tariff'],
  descripcion: ['descripcion', 'description', 'producto', 'mercaderia', 'articulo'],
  organico: ['organico', 'organic'],
  cantidad: ['cantidad', 'qty', 'quantity', 'cant'],
  unidad: ['unidad', 'unidadmedida', 'unit', 'um'],
  paisOrigen: ['paisorigen', 'paisdeorigen', 'origen', 'origin', 'countryoforigin'],
  valorFob: ['valorfob', 'fob', 'valor', 'fobvalue', 'total'],
  unitario: ['unitario', 'preciounitario', 'valorunitario', 'unitprice', 'precio'],
  // The planilla's FACTURA column is per renglón (Factura_DVA in the table it came from).
  facturaDva: ['facturadva', 'factura', 'dva', 'facturarenglon'],
  codigoProducto: ['codigoproducto', 'codproducto', 'codprod', 'productcode', 'sku'],
  marca: ['marca', 'brand', 'brandname'],
  modelo: ['modelo', 'model', 'modelname'],
  estadoProducto: ['estadoproducto', 'codigoestatusproducto', 'estatusproducto', 'estado', 'condicion', 'productstatus'],
  anio: ['anio', 'ano', 'productoano', 'year', 'productyear'],
  serial: ['serial', 'numeroserialproducto', 'serialproducto', 'numeroserie', 'serialno', 'noserie'],
  especificacion: ['especificacion', 'especificacionproducto', 'specification', 'especificaciones'],
  pesoKg: ['pesokg', 'peso', 'pesorenglon', 'pesoproducto', 'pesolinea', 'weight'],
  descripcionAdicional: ['descripcionadicional', 'descripcionproducto', 'productdescription', 'descripciondetallada', 'descripcion2'],
  temporal: ['temporal', 'productotemporal', 'tempproductyn', 'tempproduct'],
  certificadoOrigen: ['certificadoorigen', 'certificadodeorigen', 'certorigen', 'tienecertificadoorigen', 'certificateorignyn', 'certificateoriginyn'],
  certificadoOrigenNo: ['certificadoorigenno', 'nocertificadoorigen', 'numerocertificadoorigen', 'nocertificadodeorigen', 'numerocertificadodeorigen', 'certificateoriginno', 'nocertificado', 'numerocertificado'],
  gradoAlcohol: ['gradoalcohol', 'gradoalcoholico', 'gradodealcohol', 'grado', 'alcohol', 'gradealcohol'],
  precioVentaMenor: ['precioventamenor', 'precioventacliente', 'precioventaalpormenor', 'preciodeventaalpormenor', 'precioalpormenor', 'precioventa', 'preciodeventa', 'pvp', 'customersalesprice', 'preciominorista'],
  vehiculoTipo: ['vehiculotipo', 'tipovehiculo', 'tipodevehiculo', 'vehicletype'],
  vehiculoChasis: ['vehiculochasis', 'chasis', 'chassis', 'nochasis', 'numerochasis', 'numerodechasis', 'vin', 'vehiclechassis'],
  vehiculoColor: ['vehiculocolor', 'color', 'colorvehiculo', 'vehiclecolor'],
  vehiculoMotor: ['vehiculomotor', 'motor', 'nomotor', 'numeromotor', 'numerodemotor', 'vehiclemotor'],
  vehiculoCc: ['vehiculocc', 'cc', 'cilindraje', 'cilindrada', 'centimetroscubicos', 'vehiclecc'],
};

const ALIAS_LOOKUP: Map<string, FieldKey> = new Map();
for (const [key, aliases] of Object.entries(FIELD_ALIASES) as [FieldKey, string[]][]) {
  for (const a of aliases) if (!ALIAS_LOOKUP.has(a)) ALIAS_LOOKUP.set(a, key);
}

/** Resolve an original spreadsheet header to a field key, or undefined if unknown. */
export function resolveHeader(header: string): FieldKey | undefined {
  return ALIAS_LOOKUP.get(normalizeHeader(header));
}

/* ------------------------------------------------------------------ */
/* Row parsing                                                          */
/* ------------------------------------------------------------------ */

export interface ParsedRow {
  /** Values for recognised columns. */
  fields: Partial<Record<FieldKey, string | number | boolean>>;
  /** Values for columns nobody recognised, keyed by the original header. */
  extra: Record<string, unknown>;
  sheet: string;
  rowNumber: number;
}

/** The EXPEDIENTE sheet: header values given as CAMPO / VALOR pairs. */
export interface CabeceraPlanilla {
  fields: Partial<Record<FieldKey, string | number | boolean>>;
  /** CAMPO -> field key, for the campos that were recognised. */
  mapping: Record<string, FieldKey>;
  /** Campos nobody recognised, with their values. */
  extra: Record<string, unknown>;
}

export interface ParsedWorkbook {
  /** One per non-empty row of the RENGLONES sheet. */
  rows: ParsedRow[];
  /** RENGLONES headers in order. */
  headers: string[];
  /** RENGLONES headers and EXPEDIENTE campos that no alias matched. */
  unmappedHeaders: string[];
  /** Original header -> field key, for the columns that were recognised. */
  mapping: Record<string, FieldKey>;
  /** The sheets that were read, as the workbook names them. */
  sheets: string[];
  cabecera: CabeceraPlanilla;
  /** Of RENGLONES and EXPEDIENTE, the ones the workbook lacks. Without RENGLONES nothing imports. */
  hojasFaltantes: string[];
  /** Sheets present in the workbook but not read. */
  hojasIgnoradas: string[];
}

function cellToDate(v: unknown): string {
  if (v instanceof Date) return isNaN(v.getTime()) ? '' : v.toISOString().slice(0, 10);
  if (typeof v === 'number') {
    // Excel serial date
    const parsed = XLSX.SSF.parse_date_code(v);
    if (!parsed) return '';
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${parsed.y}-${pad(parsed.m)}-${pad(parsed.d)}`;
  }
  const s = String(v ?? '').trim();
  if (!s) return '';
  const d = new Date(s);
  return isNaN(d.getTime()) ? s : d.toISOString().slice(0, 10);
}

const DATE_FIELDS = new Set<FieldKey>(['eta', 'fechaFactura', 'fechaDeclaracion', 'fechaRecepcionDocumentos']);
const NUMBER_FIELDS = new Set<FieldKey>([
  'valorFactura', 'tasaCambio', 'valorFobTotal', 'seguro', 'flete', 'otros', 'valorCifTotal',
  'pesoBrutoKg', 'pesoNetoKg', 'cantidad', 'valorFob', 'unitario',
]);
const BOOL_FIELDS = new Set<FieldKey>(['organico']);

function coerce(key: FieldKey, v: unknown): string | number | boolean {
  if (DATE_FIELDS.has(key)) return cellToDate(v);
  if (NUMBER_FIELDS.has(key)) {
    const n = typeof v === 'number' ? v : Number(String(v ?? '').replace(/[^0-9.-]/g, ''));
    return isNaN(n) ? 0 : n;
  }
  if (BOOL_FIELDS.has(key)) {
    if (typeof v === 'boolean') return v;
    const s = String(v ?? '').trim().toLowerCase();
    return ['1', 'si', 'sí', 'yes', 'true', 'x'].includes(s);
  }
  return String(v ?? '').trim();
}

/**
 * A CSV saved as UTF-8 without a byte-order mark is read by SheetJS as Windows-1252, so
 * "ESPAÑA" arrived as "ESPAÃ…A" and matched no country. Text files that are valid UTF-8 are
 * decoded as such first; xlsx/xls (zip and OLE containers) and real Latin-1 files are untouched.
 */
function leerLibro(data: ArrayBuffer | Uint8Array): { wb: XLSX.WorkBook; texto: boolean } {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  const binario = (bytes[0] === 0x50 && bytes[1] === 0x4b) || (bytes[0] === 0xd0 && bytes[1] === 0xcf);
  if (!binario) {
    try {
      const texto = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      return { wb: XLSX.read(texto.replace(/^\uFEFF/, ''), { type: 'string', cellDates: true }), texto: true };
    } catch {
      // not UTF-8: let SheetJS apply its own code page
    }
  }
  return { wb: XLSX.read(bytes, { type: 'array', cellDates: true }), texto: !binario };
}

const esHoja = (nombre: string, hoja: string) => normalizeHeader(nombre) === normalizeHeader(hoja);

/** The planilla's new rows start with these filled in, so on their own they do not make a renglón. */
const CON_VALOR_INICIAL = new Set<FieldKey | undefined>(['certificadoOrigen', 'organico', 'gradoAlcohol', 'unitario']);

/** RENGLONES: one renglón per row, one field per column. */
function leerRenglones(ws: XLSX.WorkSheet, sheet: string, out: Pick<ParsedWorkbook, 'rows' | 'headers' | 'mapping'>, unmapped: Set<string>) {
  const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });
  json.forEach((raw, i) => {
    const row: ParsedRow = { fields: {}, extra: {}, sheet, rowNumber: i + 2 };
    let hasValue = false;
    for (const [header, value] of Object.entries(raw)) {
      if (header.startsWith('__EMPTY')) continue;
      if (!out.headers.includes(header)) out.headers.push(header);
      const key = resolveHeader(header);
      if (value !== '' && value !== null && value !== undefined && !CON_VALOR_INICIAL.has(key)) hasValue = true;
      if (key) {
        out.mapping[header] = key;
        // First alias wins if two columns map to the same field.
        if (row.fields[key] === undefined || row.fields[key] === '') row.fields[key] = coerce(key, value);
      } else {
        unmapped.add(header);
        row.extra[header] = value;
      }
    }
    if (hasValue) out.rows.push(row);
  });
}

/** EXPEDIENTE: a CAMPO / VALOR list, read down the first two columns. */
function leerCabecera(ws: XLSX.WorkSheet, unmapped: Set<string>): CabeceraPlanilla {
  const cabecera: CabeceraPlanilla = { fields: {}, mapping: {}, extra: {} };
  const filas = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' });
  filas.forEach((fila, i) => {
    const campo = String(fila[0] ?? '').trim();
    const valor = fila[1];
    if (!campo || (i === 0 && normalizeHeader(campo) === 'campo')) return;
    const key = resolveHeader(campo);
    if (!key) {
      unmapped.add(campo);
      cabecera.extra[campo] = valor;
      return;
    }
    cabecera.mapping[campo] = key;
    if (valor !== '' && valor !== null && valor !== undefined && cabecera.fields[key] === undefined) cabecera.fields[key] = coerce(key, valor);
  });
  return cabecera;
}

/**
 * Reads the standard planilla (see `planilla.ts`): only the sheets named RENGLONES and
 * EXPEDIENTE, matched without regard to case or accents. Every other sheet is listed in
 * `hojasIgnoradas` and not read. A CSV has a single unnamed sheet and is read as RENGLONES.
 * Recognised columns land in `fields`; anything else is kept in `extra` and reported, so
 * nothing is silently dropped.
 */
export function parseWorkbook(data: ArrayBuffer | Uint8Array): ParsedWorkbook {
  const { wb, texto } = leerLibro(data);
  const hojaRenglones = texto ? wb.SheetNames[0] : wb.SheetNames.find((n) => esHoja(n, HOJA_RENGLONES));
  const hojaExpediente = wb.SheetNames.find((n) => esHoja(n, HOJA_EXPEDIENTE));
  const out: ParsedWorkbook = {
    rows: [], headers: [], unmappedHeaders: [], mapping: {},
    sheets: [hojaRenglones, hojaExpediente].filter((n): n is string => Boolean(n)),
    cabecera: { fields: {}, mapping: {}, extra: {} },
    hojasFaltantes: [!hojaRenglones && HOJA_RENGLONES, !hojaExpediente && HOJA_EXPEDIENTE].filter((n): n is string => Boolean(n)),
    hojasIgnoradas: wb.SheetNames.filter((n) => n !== hojaRenglones && n !== hojaExpediente && !esHoja(n, HOJA_RECURSOS)),
  };
  const unmapped = new Set<string>();
  if (hojaRenglones) leerRenglones(wb.Sheets[hojaRenglones], hojaRenglones, out, unmapped);
  if (hojaExpediente) out.cabecera = leerCabecera(wb.Sheets[hojaExpediente], unmapped);
  out.unmappedHeaders = [...unmapped];
  return out;
}

/* ------------------------------------------------------------------ */
/* Rows -> Expedientes                                                  */
/* ------------------------------------------------------------------ */

const str = (v: unknown) => (v === undefined || v === null ? '' : String(v));

/** The catalog's name for a country however the sheet spelled it; unknown values stay as they are. */
const paisCanonico = (v: string) => findCountryByName(v)?.nombre ?? v.trim();
const num = (v: unknown) => (typeof v === 'number' ? v : Number(v) || 0);

/** A number from a cell that may carry %, a currency sign or thousands commas ("1,250.50", "40%"). */
export function numero(v: unknown): number {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  const s = str(v).replace(/[^\d.,-]/g, '');
  if (!s) return 0;
  // With both separators the last one is the decimal point; a lone comma is a decimal comma.
  const normal = s.includes('.') && s.includes(',')
    ? (s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, ''))
    : s.replace(',', '.');
  return Number(normal) || 0;
}

const SI = new Set(['SI', 'S', 'YES', 'Y', 'TRUE', 'VERDADERO', 'V', '1', 'X']);
const NO = new Set(['NO', 'N', 'FALSE', 'FALSO', 'F', '0', '']);

/** Yes/no cells: "Sí", "S", "X", 1, TRUE… are yes. `Boolean("NO")` would have said yes. */
export function siNo(v: unknown): boolean {
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v !== 0;
  return SI.has(normalizeHeader(v).toUpperCase());
}

const esSiNo = (v: unknown) => typeof v === 'boolean' || typeof v === 'number' || SI.has(normalizeHeader(v).toUpperCase()) || NO.has(normalizeHeader(v).toUpperCase());

export function rowToPartida(row: ParsedRow): Partida {
  const f = row.fields;
  const base = emptyPartida();
  // The estado may come as its code (IC04-002), its number (2) or its name (USADO).
  const estadoRaw = str(f.estadoProducto).trim().toUpperCase();
  const estadoCodigo = /^\d{1,3}$/.test(estadoRaw) ? `IC04-${estadoRaw.padStart(3, '0')}` : estadoRaw;
  const estado = ESTADOS_PRODUCTO.find((e) => e.codigo === estadoCodigo || e.nombre === estadoRaw);
  // A "certificado de origen" column may hold Sí/No or the certificate number itself.
  const cert = f.certificadoOrigen;
  const certNo = str(f.certificadoOrigenNo).trim() || (cert !== undefined && !esSiNo(cert) ? str(cert).trim() : '');
  // `unitario` is always derived from FOB / quantity, so a unit-price column is ignored.
  return withDerived({
    ...base,
    codigoPartida: str(f.codigoPartida),
    codigoProducto: str(f.codigoProducto),
    descripcion: str(f.descripcion),
    organico: siNo(f.organico),
    cantidad: numero(f.cantidad),
    unidad: unidadSiga(str(f.unidad)) || base.unidad,
    paisOrigen: paisCanonico(str(f.paisOrigen)),
    valorFob: numero(f.valorFob),
    facturaDva: str(f.facturaDva),
    marca: str(f.marca),
    modelo: str(f.modelo),
    estadoProducto: estado?.codigo ?? base.estadoProducto,
    anio: str(f.anio),
    serial: str(f.serial),
    especificacion: str(f.especificacion),
    pesoKg: numero(f.pesoKg),
    descripcionAdicional: str(f.descripcionAdicional),
    suplidor: str(f.suplidorNombre) || str(f.suplidorCodigo),
    temporal: siNo(f.temporal),
    certificadoOrigen: siNo(cert) || Boolean(certNo),
    certificadoOrigenNo: certNo,
    gradoAlcohol: numero(f.gradoAlcohol),
    precioVentaMenor: numero(f.precioVentaMenor),
    vehiculo: {
      tipo: tipoVehiculoSiga(str(f.vehiculoTipo)),
      chasis: str(f.vehiculoChasis),
      color: str(f.vehiculoColor),
      motor: str(f.vehiculoMotor),
      cc: numero(f.vehiculoCc),
    },
  });
}

/** A status given as its value ("pendiente_info"), its name ("EN VERIFICACION") or an old value. */
function normalizeStatus(v: unknown): ExpedienteStatus {
  const s = normalizeHeader(v);
  if (!s) return ExpedienteStatus.Registrado;
  const found = Object.values(ExpedienteStatus).find((st) => normalizeHeader(st) === s || normalizeHeader(NOMBRES_ESTADO[st]) === s);
  const legacy = Object.entries(ESTADO_LEGACY).find(([viejo]) => normalizeHeader(viejo) === s)?.[1];
  return found ?? legacy ?? ExpedienteStatus.Registrado;
}

/** A tipo de despacho given as its name or its IC38 code; blank is the default, GENERAL. */
function normalizeTipoDespacho(v: unknown): string {
  const s = str(v).trim();
  if (!s) return TIPO_DESPACHO_DEFAULT;
  const hit = TIPOS_DESPACHO.find((t) => (t.codigo && t.codigo === s.toUpperCase()) || normalizeHeader(t.nombre) === normalizeHeader(s));
  return hit?.nombre ?? s.toUpperCase();
}

/**
 * The administración from a code (10030, or 406 for 00406), a name ("Haina Oriental") or both
 * ("ADMINISTRACION HAINA ORIENTAL (10030)").
 */
function resolverAdministracion(codigoRaw: string, nombreRaw: string): { codigo: string; nombre: string } {
  const codigoConocido = (v: string) => {
    const d = v.trim();
    return /^\d{1,5}$/.test(d) && findAdministracion(d.padStart(5, '0')) ? d.padStart(5, '0') : undefined;
  };
  const enTexto = nombreRaw.match(/\b\d{3,5}\b/g)?.map(codigoConocido).find(Boolean);
  const codigo = codigoConocido(codigoRaw) ?? codigoRaw.trim();
  const desdeNombre = codigo ? undefined : codigoConocido(nombreRaw) ?? enTexto ?? findAdministracionByName(nombreRaw);
  const final = codigo || desdeNombre || '';
  return { codigo: final, nombre: findAdministracion(final)?.nombre ?? nombreRaw.trim().toUpperCase() };
}

/**
 * The importador from the sheet. The planilla's IMPORTADOR may hold the RNC or the name: a
 * registered cliente matching either fills the whole party (type, number, name, country); an
 * unregistered number is taken as the document and anything else as the name.
 */
function resolverImportador(f: ParsedRow['fields'], clientes: Cliente[]): EntidadAduanal {
  const codigo = str(f.importadorCodigo).trim();
  const nombre = str(f.importadorNombre).trim();
  const tipoDocRaw = str(f.importadorTipoDoc).toUpperCase().trim();
  const tipoDocumento = (TIPOS_DOCUMENTO as string[]).includes(tipoDocRaw) ? (tipoDocRaw as TipoDocumento) : TIPO_DOCUMENTO_DEFAULT;
  const porDocumento = (v: string) => (normalizeDocumento(v) ? clientes.find((c) => normalizeDocumento(c.documento) === normalizeDocumento(v)) : undefined);
  const cliente = porDocumento(codigo)
    ?? (codigo ? undefined : porDocumento(nombre))
    ?? (nombre ? clientes.find((c) => normalizeHeader(c.nombre) === normalizeHeader(nombre)) : undefined);
  if (cliente) return clienteToEntidad(cliente);
  if (!codigo && /^[\d\s-]+$/.test(nombre)) return { codigo: nombre, nombre: '', tipoDocumento, paisDocumento: PAIS_RD };
  return { codigo, nombre, tipoDocumento, paisDocumento: PAIS_RD };
}

const conValor = (fields: ParsedRow['fields']) =>
  Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== '' && v !== undefined)) as ParsedRow['fields'];

export interface OpcionesImportacion {
  /** The EXPEDIENTE sheet, applied to every expediente of the workbook. */
  cabecera?: CabeceraPlanilla;
  /** Exchange rate for sheets that carry none (Configuración's Tasa USD). */
  tasaCambio?: number;
  /** Observación SIGA for sheets that carry none (Configuración's standard remark). */
  observacionSiga?: string;
  /** Clients whose expedientes carry another text than `observacionSiga`. */
  remarkExcepciones?: ExcepcionRemark[];
  /** Tipo of the expedientes for sheets that do not say: importación unless the user chose another. */
  tipoExpediente?: TipoExpediente;
  /** Registered clientes, so an RNC or a name in IMPORTADOR fills the whole party. */
  clientes?: Cliente[];
  /** Registered suplidores, so a TID or a name in SUPLIDOR fills the whole supplier. */
  suplidores?: SuplidorMaestro[];
}

function normalizeTipo(v: unknown): TipoExpediente {
  const s = normalizeHeader(v);
  if (s.startsWith('preliq')) return 'preliquidacion';
  return s.startsWith('export') ? 'exportacion' : 'importacion';
}

/**
 * Groups the RENGLONES rows into expedientes by DOC. EMBARQUE (one expediente per document; each
 * row is one renglón; rows with none form one expediente together) and builds complete
 * NewExpediente records. Header values come from the EXPEDIENTE sheet, overridden by a value the
 * group's first row carries; suplidores, documentos and contenedores are collected across rows.
 */
export function rowsToExpedientes(
  rows: ParsedRow[],
  {
    cabecera, tasaCambio = TASA_CAMBIO_DEFAULT, observacionSiga = REMARK_ESTANDAR, remarkExcepciones = [], tipoExpediente = 'importacion', clientes = [], suplidores: maestro = [],
  }: OpcionesImportacion = {},
): NewExpediente[] {
  const grouped = new Map<string, ParsedRow[]>();
  rows.forEach((r) => {
    // The same BL typed with or without spaces and dashes is the same shipment.
    const key = claveBl(str(r.fields.docEmbarque)) || str(r.fields.reference).trim() || str(r.fields.noDeclaracion).trim();
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key)!.push(r);
  });
  // A workbook with an EXPEDIENTE sheet and no renglones still describes one expediente.
  if (grouped.size === 0 && cabecera && Object.keys(cabecera.fields).length) grouped.set('', []);

  return Array.from(grouped.values()).map((group) => {
    const f: ParsedRow['fields'] = { ...(cabecera?.fields ?? {}), ...conValor(group[0]?.fields ?? {}) };

    // Country: accept a code, a name, or both. The catalog entry wins, so "España", "ESPANA"
    // or "Spain" all become ESPAÑA / 724; an unknown value is kept as typed rather than dropped.
    const rawPais = str(f.paisProcedenciaCodigo).trim();
    const rawNombre = str(f.paisProcedenciaNombre).trim();
    const pais = findCountryByName(rawPais) ?? findCountryByName(rawNombre);
    const paisCodigo = pais?.codigo ?? (/^\d+$/.test(rawPais) ? rawPais.padStart(3, '0') : rawPais);
    const paisNombre = pais?.nombre ?? rawNombre.toUpperCase();

    const admin = resolverAdministracion(str(f.administracionCodigo), str(f.administracionNombre));

    let regimenCodigo = str(f.regimenCodigo);
    let regimenNombre = str(f.regimenNombre).toUpperCase();
    if (regimenCodigo && !regimenNombre) regimenNombre = findRegimen(regimenCodigo)?.nombre ?? '';
    if (!regimenCodigo && !regimenNombre) { regimenCodigo = '1'; regimenNombre = 'DESPACHO A CONSUMO'; }

    const importador = resolverImportador(f, clientes);
    const consignatario = f.consignatarioCodigo || f.consignatarioNombre
      ? { codigo: str(f.consignatarioCodigo), nombre: str(f.consignatarioNombre) }
      : { ...importador };

    const suplidorDe = (campos: ParsedRow['fields']): Suplidor | undefined => (campos.suplidorCodigo || campos.suplidorNombre
      ? resolverSuplidor({ codigo: str(campos.suplidorCodigo), nombre: str(campos.suplidorNombre), nacionalidad: paisCanonico(str(campos.suplidorNacionalidad)) }, maestro)
      : undefined);
    const suplidores = dedupe(
      [...(cabecera ? [cabecera.fields] : []), ...group.map((r) => r.fields)].map(suplidorDe).filter((s): s is Suplidor => Boolean(s)),
      (s) => `${s.codigo}|${normalizeHeader(s.nombre)}`,
    );

    const documentos = dedupe(
      group
        .filter((r) => r.fields.numeroFactura)
        .map((r) => ({ id: crypto.randomUUID(), numeroFactura: str(r.fields.numeroFactura), fechaFactura: str(r.fields.fechaFactura), codigoSuplidor: str(r.fields.suplidorCodigo), valorFactura: num(r.fields.valorFactura) })),
      (d) => d.numeroFactura,
    );

    const contenedores = dedupe(
      group
        .filter((r) => r.fields.contenedorNumero)
        .map((r) => ({ id: crypto.randomUUID(), tipo: tipoContenedor(str(r.fields.contenedorTipo)), numero: str(r.fields.contenedorNumero), sello1: str(r.fields.sello1), sello2: str(r.fields.sello2) })),
      (c) => c.numero,
    );

    const partidas = group
      .filter((r) => r.fields.codigoPartida || r.fields.descripcion)
      .map((r) => ({ ...rowToPartida(r), suplidor: suplidorDe(r.fields)?.nombre || str(r.fields.suplidorCodigo) }));
    const fobFromPartidas = partidas.reduce((s, p) => s + p.valorFob, 0);
    const valorFobTotal = num(f.valorFobTotal) || fobFromPartidas;
    const seguro = numero(f.seguro);
    const flete = numero(f.flete);
    const otros = numero(f.otros);
    const valorCifTotal = num(f.valorCifTotal) || valorFobTotal + seguro + flete + otros;

    const observaciones = group.flatMap((r) => parseLegacyNotes(str(r.fields.notes)));

    const etaPendiente = normalizeHeader(f.eta).startsWith('pend');

    const noDeclaracion = str(f.noDeclaracion).trim();
    // From Presentado on a file needs its declaration number; without one it starts over.
    const statusLeido = normalizeStatus(f.status);
    const status = estadoPermitido(statusLeido, noDeclaracion) ? statusLeido : ExpedienteStatus.Registrado;

    return {
      reference: str(f.reference) || str(f.docEmbarque) || noDeclaracion,
      tipoExpediente: str(f.tipoExpediente).trim() ? normalizeTipo(f.tipoExpediente) : tipoExpediente,
      status,
      declaracion: {
        idSecuencia: '',
        observacionSiga: str(f.observacionSiga) || remarkDe(importador, { remarkSiga: observacionSiga, remarkExcepciones }),
        eta: etaPendiente ? '' : str(f.eta),
        etaPendiente,
        tipoDespacho: normalizeTipoDespacho(f.tipoDespacho),
        administracionCodigo: admin.codigo,
        administracionNombre: admin.nombre,
        noDeclaracion,
        docEmbarque: str(f.docEmbarque),
        depositoDestino: str(f.depositoDestino),
        puertoEntrada: str(f.puertoEntrada),
        paisProcedenciaCodigo: paisCodigo,
        paisProcedenciaNombre: paisNombre,
        facturaComercialNo: str(f.facturaComercialNo),
      },
      importador,
      agenteAduanal: f.agenteCodigo || f.agenteNombre
        ? { codigo: str(f.agenteCodigo), nombre: str(f.agenteNombre) }
        : { ...AGENTE_ADUANAL_DEFAULT },
      consignatario,
      compradorExportacion: { codigo: str(f.compradorCodigo) || '0', nombre: str(f.compradorNombre) },
      suplidores,
      documentos,
      contenedores,
      tipoCarga: normalizeHeader(f.tipoCarga).includes('suelta') ? 'carga_suelta' : 'contenedores',
      valores: {
        tasaCambio: num(f.tasaCambio) || tasaCambio,
        valorFobTotal, seguro, flete, otros, valorCifTotal,
      },
      regimenAduanero: { codigo: regimenCodigo, nombre: regimenNombre, acuerdo: str(f.acuerdo) },
      pesoMercancia: { codigoMercancia: str(f.codigoMercancia), pesoBrutoKg: numero(f.pesoBrutoKg), pesoNetoKg: numero(f.pesoNetoKg), pesoNetoDigitado: numero(f.pesoNetoKg) },
      partidas,
      informacionAdicional: {
        ...emptyInformacionAdicional(),
        fechaDeclaracion: str(f.fechaDeclaracion),
        fechaRecepcionDocumentos: str(f.fechaRecepcionDocumentos),
      },
      preliquidacion: null,
      digitador: str(f.digitador),
      gestor: str(f.gestor),
      observaciones,
      assignedUserId: '2',
    };
  });
}

const ADMIN_INDEX = ADMINISTRACIONES.map((a) => ({
  codigo: a.codigo,
  norm: normalizeHeader(a.nombre),
  short: normalizeHeader(a.nombre.replace(/^ADMINISTRACION\s*/i, '')),
}));

/** "Haina Oriental", "ADMINISTRACION HAINA ORIENTAL" and "Adm. Haina Oriental" all resolve. */
export function findAdministracionByName(nombre: string): string | undefined {
  const n = normalizeHeader(nombre);
  if (!n) return undefined;
  // The full name first: AEROPUERTO ARROYO BARRIL also ends in the short name of ADMINISTRACION ARROYO BARRIL.
  const hit = ADMIN_INDEX.find((a) => a.norm === n) ?? ADMIN_INDEX.find((a) => a.short === n) ?? ADMIN_INDEX.find((a) => n.endsWith(a.short));
  return hit?.codigo;
}

function dedupe<T>(items: T[], key: (t: T) => string): T[] {
  const seen = new Set<string>();
  return items.filter((i) => {
    const k = key(i);
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/**
 * The renglones importer inside the expediente form: the RENGLONES sheet of a planilla. The
 * EXPEDIENTE sheet is not applied there (the form already has its header), so its campos are
 * not reported either. `sinHojaRenglones` is true when the workbook has no RENGLONES sheet.
 */
export function parsePartidas(data: ArrayBuffer | Uint8Array): { partidas: Partida[]; unmappedHeaders: string[]; sinHojaRenglones: boolean } {
  const parsed = parseWorkbook(data);
  const partidas = parsed.rows
    .filter((r) => r.fields.codigoPartida || r.fields.descripcion)
    .map(rowToPartida);
  return {
    partidas,
    unmappedHeaders: parsed.unmappedHeaders.filter((h) => parsed.headers.includes(h)),
    sinHojaRenglones: parsed.hojasFaltantes.includes(HOJA_RENGLONES),
  };
}

/** Read a File from an <input type="file"> into an ArrayBuffer. */
export function readFileAsArrayBuffer(file: File): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(file);
  });
}
