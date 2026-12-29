import type { Cliente, Contenedor, DocumentoFactura, EntidadAduanal, Partida, Suplidor, TipoDocumento } from '../types';
import type { NewExpediente } from '../store/expedientesStore';
import { ESTADO_PRODUCTO_DEFAULT, PAIS_RD, TIPOS_DESPACHO, TIPO_DESPACHO_DEFAULT, findAdministracion, findRegimen, tipoVehiculoSiga, unidadSiga } from '../data/catalogos';
import { tipoContenedor } from '../data/contenedores';
import { findCountryByCode } from '../data/countries';
import { findPuerto } from '../data/puertos';
import { clienteToEntidad, normalizeDocumento } from './documento';
import { conDerivados } from './derivados';
import { emptyFormData } from './expedienteDefaults';
import { emptyPartida, withDerived } from './partida';
import { redondear } from './preliquidacion';
import { remarkDe, type ExcepcionRemark } from './remarkSiga';
import { DOC_FACTURA_COMERCIAL } from './xml';

/**
 * SIGA DUA XML -> expedientes: the way back from `xml.ts`. Reads ImportDUA and ExportDUA files,
 * whether SIGA or this app wrote them, and undoes the conventions documented there: composed
 * party codes, unit prices in FOBValue, 1900-01-01 for "no date", NA for "no brand", and the
 * line number standing in for a product with no registered code.
 */

/** The file is XML but not a DUA, or not XML at all. */
export class XmlNoReconocido extends Error {}

export interface ResultadoXml {
  expediente: NewExpediente;
  /** TotalFOB as the file declares it; the app derives its own from the renglones. */
  fobDeclarado: number;
}

/* ---- DOM helpers: only what every DOM implementation has ---- */

const esElemento = (n: Node): n is Element => n.nodeType === 1;
const nombre = (e: Element) => e.localName ?? e.nodeName.replace(/^.*:/, '');
const hijos = (e: Element, tag: string): Element[] => Array.from(e.childNodes).filter((n): n is Element => esElemento(n) && nombre(n) === tag);
const texto = (e: Element, tag: string): string => (hijos(e, tag)[0]?.textContent ?? '').trim();
const numero = (e: Element, tag: string): number => Number(texto(e, tag)) || 0;
const siNo = (e: Element, tag: string): boolean => /^(true|1)$/i.test(texto(e, tag));
/** A date, or '' for the 1900-01-01 SIGA writes when there is none. */
const fecha = (e: Element, tag: string): string => {
  const ymd = /^\d{4}-\d{2}-\d{2}/.exec(texto(e, tag))?.[0] ?? '';
  return ymd.startsWith('1900-') || ymd.startsWith('0001-') ? '' : ymd;
};

/** Decodes the file in the encoding it declares (UTF-8 unless it says otherwise). */
export function decodificarXml(data: ArrayBuffer | Uint8Array): string {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
  const cabeza = new TextDecoder('latin1').decode(bytes.slice(0, 200));
  const declarada = /encoding=["']([\w-]+)["']/i.exec(cabeza)?.[1] ?? 'utf-8';
  // A file read as bytes that declares UTF-16 without a BOM is really single-byte text.
  const codificacion = /^utf-?16/i.test(declarada) ? 'utf-8' : declarada;
  try {
    return new TextDecoder(codificacion).decode(bytes);
  } catch {
    return new TextDecoder('utf-8').decode(bytes);
  }
}

/** "RNC214131256767" -> RNC, 214, 131256767; "CED00112345678" carries no country. */
export function leerCodigoParte(codigo: string): { tipoDocumento?: TipoDocumento; paisDocumento?: string; codigo: string } {
  const conPais = /^(RNC|PAS|TID)(\d{3})(.+)$/.exec(codigo);
  if (conPais) return { tipoDocumento: conPais[1] as TipoDocumento, paisDocumento: conPais[2], codigo: conPais[3] };
  const cedula = /^CED(\d+)$/.exec(codigo);
  if (cedula) return { tipoDocumento: 'CED', paisDocumento: PAIS_RD, codigo: cedula[1] };
  return { codigo };
}

/** A party; when it is a registered cliente, its record (with its own number format) is used. */
function parte(e: Element, prefijo: string, clientes: Cliente[] = []): EntidadAduanal {
  const leida = leerCodigoParte(texto(e, `${prefijo}Code`));
  const cliente = clientes.find((c) => c.tipoDocumento === leida.tipoDocumento && normalizeDocumento(c.documento) === normalizeDocumento(leida.codigo));
  return cliente ? clienteToEntidad(cliente) : { ...leida, nombre: texto(e, `${prefijo}Name`) };
}

const pais = (codigo: string) => findCountryByCode(codigo)?.nombre ?? codigo;
/** 48183000 -> 4818.30.00 */
const conPuntos = (hs: string) => (/^\d{8}$/.test(hs) ? `${hs.slice(0, 4)}.${hs.slice(4, 6)}.${hs.slice(6)}` : hs);
const sinNA = (v: string) => (v === 'NA' ? '' : v);

function renglon(p: Element, i: number): Partida {
  const cantidad = numero(p, 'Qty');
  const descripcion = texto(p, 'ProductName');
  const detallada = texto(p, 'ProductDescription');
  const codigo = texto(p, 'ProductCode');
  const temporal = siNo(p, 'TempProductYN');
  // A temporary product coded with its own line number is SIGA's way of saying "no code".
  const sinCodigo = temporal && codigo === String(i + 1);
  const anio = texto(p, 'ProductYear');
  const fobUnitario = numero(p, 'FOBValue');
  return withDerived({
    ...emptyPartida(),
    codigoPartida: conPuntos(texto(p, 'HSCode')),
    codigoProducto: sinCodigo ? '' : codigo,
    descripcion,
    organico: siNo(p, 'OrganicYN'),
    cantidad,
    unidad: unidadSiga(texto(p, 'UnitCode')),
    paisOrigen: pais(texto(p, 'OriginCountry')),
    valorFob: redondear(cantidad > 0 ? fobUnitario * cantidad : fobUnitario, 4),
    marca: sinNA(texto(p, 'BrandName')),
    modelo: sinNA(texto(p, 'ModelName')),
    estadoProducto: texto(p, 'ProductStatusCode') || ESTADO_PRODUCTO_DEFAULT,
    anio: anio === '0' ? '' : anio,
    pesoKg: numero(p, 'Weight'),
    especificacion: texto(p, 'ProductSpecification'),
    temporal: temporal && !sinCodigo,
    certificadoOrigen: siNo(p, 'CertificateOrignYN'),
    certificadoOrigenNo: texto(p, 'CertificateOriginNo'),
    gradoAlcohol: numero(p, 'GradeAlcohol'),
    precioVentaMenor: numero(p, 'CustomerSalesPrice'),
    serial: texto(p, 'ProductSerialNo'),
    descripcionAdicional: detallada === descripcion ? '' : detallada,
    vehiculo: {
      tipo: tipoVehiculoSiga(texto(p, 'VehicleType')),
      chasis: texto(p, 'VehicleChassis'),
      color: texto(p, 'VehicleColor'),
      motor: texto(p, 'VehicleMotor'),
      cc: numero(p, 'VehicleCC'),
    },
  });
}

const contenedor = (c: Element): Contenedor => ({
  id: crypto.randomUUID(),
  tipo: tipoContenedor(texto(c, 'ContainerType')),
  numero: texto(c, 'ContainerNo'),
  sello1: texto(c, 'SealNo1'),
  sello2: texto(c, 'SealNo2'),
});

function suplidor(s: Element): Suplidor {
  const { codigo, tipoDocumento, paisDocumento } = leerCodigoParte(texto(s, 'ForeignSupplierCode'));
  return { codigo, tipoDocumento, nombre: texto(s, 'ForeignSupplierName'), nacionalidad: pais(texto(s, 'ForeignSupplierNationality') || paisDocumento || '') };
}

/** The invoices among the required documents; the number the header already has is not repeated. */
function facturas(d: Element, suplidores: Suplidor[]): DocumentoFactura[] {
  // An export's go without a code, so there every numbered document is taken.
  return [...hijos(d, 'ImpDeclarationDocument').filter((x) => texto(x, 'RequiredDocumentCode') === DOC_FACTURA_COMERCIAL), ...hijos(d, 'ExpDeclarationRequiredDocument')]
    .filter((x) => texto(x, 'RequiredDocumentNo') && texto(x, 'RequiredDocumentNo') !== texto(d, 'CommercialInvoiceNo'))
    .map((x) => ({
      id: crypto.randomUUID(), numeroFactura: texto(x, 'RequiredDocumentNo'), fechaFactura: '', valorFactura: 0,
      codigoSuplidor: suplidores.find((s) => s.nombre === texto(x, 'BizDocIssuerName'))?.codigo ?? '',
    }));
}

export interface OpcionesXml {
  /** The DUA carries no exchange rate: the one in Configuración is used. */
  tasaCambio?: number;
  /** Observación SIGA for a declaration whose Remark is empty. */
  observacionSiga?: string;
  /** Clients whose DUAs carry another text than `observacionSiga`. */
  remarkExcepciones?: ExcepcionRemark[];
  clientes?: Cliente[];
  /** The tests run without a browser and pass their own. */
  parser?: { parseFromString: (texto: string, tipo: 'text/xml') => unknown };
}

function declaracionAExpediente(d: Element, impo: boolean, { tasaCambio, observacionSiga, remarkExcepciones = [], clientes }: OpcionesXml): ResultadoXml {
  const base = emptyFormData(impo ? 'importacion' : 'exportacion', tasaCambio, observacionSiga);
  const prefijo = impo ? 'Imp' : 'Exp';
  const despacho = texto(d, 'ClearanceType');
  const area = texto(d, 'AreaCode');
  const puerto = texto(d, impo ? 'EntryPort' : 'DeparturePort');
  const paisCodigo = texto(d, impo ? 'DepartureCountryCode' : 'DestinationCountry');
  const regimen = texto(d, 'RegimenCode');
  const noDeclaracion = texto(d, 'FormNo');
  const importador = parte(d, impo ? 'Importer' : 'Exporter', clientes);
  const docEmbarque = texto(d, 'BLNo');
  const comprador = impo ? undefined : parte(d, 'Buyer');
  // A block without name or code only holds the place of a supplier nobody typed.
  const suplidores = hijos(d, `${prefijo}DeclarationSupplier`).map(suplidor).filter((s) => s.codigo || s.nombre);

  const expediente: NewExpediente = conDerivados({
    ...base,
    reference: docEmbarque || noDeclaracion,
    declaracion: {
      ...base.declaracion,
      eta: impo ? fecha(d, 'EntryPlanDate') : '',
      tipoDespacho: TIPOS_DESPACHO.find((t) => t.codigo === despacho || t.nombre === despacho)?.nombre ?? (despacho || TIPO_DESPACHO_DEFAULT),
      administracionCodigo: area,
      administracionNombre: findAdministracion(area)?.nombre ?? '',
      noDeclaracion,
      docEmbarque,
      depositoDestino: texto(d, impo ? 'DestinationLocationCode' : 'BondedArea'),
      puertoEntrada: findPuerto(puerto)?.nombre ?? puerto,
      paisProcedenciaCodigo: paisCodigo,
      paisProcedenciaNombre: findCountryByCode(paisCodigo)?.nombre ?? '',
      facturaComercialNo: texto(d, 'CommercialInvoiceNo'),
      observacionSiga: texto(d, 'Remark') || remarkDe(importador, { remarkSiga: base.declaracion.observacionSiga, remarkExcepciones }),
    },
    importador,
    consignatario: impo ? parte(d, 'Consignee', clientes) : { ...importador },
    agenteAduanal: texto(d, 'DeclarantCode') ? parte(d, 'Declarant') : base.agenteAduanal,
    compradorExportacion: comprador?.codigo || comprador?.nombre ? comprador : base.compradorExportacion,
    suplidores,
    documentos: facturas(d, suplidores),
    contenedores: hijos(d, `${prefijo}DeclarationContainer`).map(contenedor),
    valores: { ...base.valores, seguro: numero(d, 'InsuranceValue'), flete: numero(d, 'FreightValue'), otros: numero(d, 'OtherValue') },
    regimenAduanero: regimen ? { codigo: regimen, nombre: findRegimen(regimen)?.nombre ?? '', acuerdo: texto(d, 'AgreementCode') } : base.regimenAduanero,
    pesoMercancia: { ...base.pesoMercancia, pesoBrutoKg: numero(d, 'TotalWeight'), pesoNetoDigitado: numero(d, 'NetWeight') },
    partidas: hijos(d, `${prefijo}DeclarationProduct`).map(renglon),
    informacionAdicional: {
      ...base.informacionAdicional,
      // Without a number the file was never declared, and its date is only when it was generated.
      fechaDeclaracion: noDeclaracion ? fecha(d, 'DeclarationDate') : '',
      transportistaCodigo: texto(d, impo ? 'TransportCompanyCode' : 'TransportCompany'),
      transporteNacionalidad: texto(d, impo ? 'TransportNationality' : 'TransportCompanynationality'),
      noViaje: texto(d, 'VoyageNo'),
      manifiestoNo: texto(d, 'ManifestNo'),
      cargoControlNo: texto(d, 'CargoControlNo'),
      fechaLlegadaReal: impo ? fecha(d, 'EntryDate') : '',
    },
    observaciones: [],
    assignedUserId: '2',
  });
  return { expediente, fobDeclarado: numero(d, 'TotalFOB') };
}

/** Every declaration of a DUA file as a new expediente (status Registrado). */
export function parseSigaXml(xml: string, opciones: OpcionesXml = {}): ResultadoXml[] {
  const parser = opciones.parser ?? new DOMParser();
  let raiz: Element | null;
  try {
    raiz = (parser.parseFromString(xml.replace(/^\uFEFF/, ''), 'text/xml') as Document).documentElement;
  } catch {
    raiz = null;
  }
  const dua = raiz ? nombre(raiz) : '';
  if (!raiz || (dua !== 'ImportDUA' && dua !== 'ExportDUA')) throw new XmlNoReconocido(dua);
  const impo = dua === 'ImportDUA';
  return hijos(raiz, impo ? 'ImpDeclaration' : 'ExpDeclaration').map((d) => declaracionAExpediente(d, impo, opciones));
}
