import type { Expediente, Partida, Suplidor } from '../types';
import { findCountryByName } from '../data/countries';
import { findPuerto } from '../data/puertos';
import { PAIS_RD, REMARK_ESTANDAR, tipoDespachoCodigo, unidadSiga } from '../data/catalogos';
import { normalizeDocumento, sigaPartyCode } from './documento';
import { nombreConBl } from './nombreArchivo';
import { normalizarHs } from './preliquidacion';

export function escapeXml(s: unknown): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/* Tiny element builder so the exporters stay readable. */
type Attrs = object;
const ind = (n: number) => '  '.repeat(n);

function el(name: string, attrs: Attrs = {}, children: string[] | string = [], depth = 0): string {
  const a = Object.entries(attrs as Record<string, unknown>)
    .filter(([, v]) => v !== undefined && v !== null)
    .map(([k, v]) => ` ${k}="${escapeXml(v)}"`)
    .join('');
  if (typeof children === 'string') {
    return `${ind(depth)}<${name}${a}>${escapeXml(children)}</${name}>\n`;
  }
  if (children.length === 0) return `${ind(depth)}<${name}${a} />\n`;
  return `${ind(depth)}<${name}${a}>\n${children.join('')}${ind(depth)}</${name}>\n`;
}

const num = (n: number) => (Number.isFinite(n) ? n.toFixed(2) : '0.00');

/* ------------------------------------------------------------------ */
/* DGA SIGA DUA XML.                                                 */
/*                                                                      */
/* Follows the official XSDs published by the DGA ("Archivos XSD        */
/* necesarios para trabajar en SIGA", aduanas.gob.do/de-interes/        */
/* descargas). Copies live in docs/siga-xsd/. Element order matters:    */
/* both schemas are xs:sequence, so keep the order below in sync with   */
/* ImportDUA.xsd / ExportDUA.xsd. Fields the app does not track are     */
/* emitted empty when the schema requires them, so SIGA prompts for     */
/* them on upload instead of rejecting the file for a missing element.  */
/* ------------------------------------------------------------------ */

export const SIGA_NS_IMPORT = 'http://aduanas.gob.do/XSD/ImportClearance/ImportDUA.xsd';
export const SIGA_NS_EXPORT = 'http://aduanas.gob.do/XSD/ExportClearance/ExportDUA.xsd';

/*
 * What SIGA actually accepts, taken from a DUA it loaded without errors
 * (docs/siga-muestras/ImportDUA-WH26070084A.xml) where it differs from a literal reading of
 * the XSD:
 *  - the schema has no elementFormDefault, so everything below the root is unqualified: the
 *    declaration carries xmlns="" or SIGA's DataSet finds no columns at all;
 *  - party codes (consignee, importer, declarant) are [type][country][number]: SIGA slices
 *    them, and a short one ("1") throws "Index and length must refer to a location within
 *    the string" before anything else is read;
 *  - FOBValue is the UNIT price (FOBValue × Qty adds up to TotalFOB), UnitCode is the numeric
 *    SIGA code, HSCode has no dots;
 *  - unknown dates are 1900-01-01T12:00:00, unknown brand/model codes 0 with name NA, and a
 *    product without a registered code is declared temporary with its line number as code;
 *  - each product repeats its description in a Remark the published XSD does not list;
 *  - SIGA loads the file into a .NET DataSet, which makes one table per kind of block, and takes
 *    them by position: supplier 1, product 2, container 3, document 4. See `documentos`.
 */
const SIN_FECHA = '1900-01-01T12:00:00';

/**
 * FormNo is what SIGA's field spec calls "ImDeclarationNo, número de la declaración". It used to
 * come from the ID secuencia, now obsolete; files that still carry one keep it as a fallback.
 */
const numeroFormulario = (d: Expediente['declaracion']) => d.noDeclaracion.trim() || d.idSecuencia || '';

/** xs:dateTime at midnight for a YYYY-MM-DD; empty means unknown. */
const fechaSiga = (ymd: string) => (/^\d{4}-\d{2}-\d{2}/.test(ymd) ? `${ymd.slice(0, 10)}T00:00:00` : SIN_FECHA);

/** Today's date (local, not UTC) at midnight, as SIGA dates its declarations. */
const hoySiga = (now: Date) => {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}T00:00:00`;
};

/** The Fecha de declaración recorded in Info. Adicional, or today when there is none. */
const fechaDeclaracionSiga = (e: Expediente, now: Date) =>
  /^\d{4}-\d{2}-\d{2}/.test(e.informacionAdicional.fechaDeclaracion ?? '') ? fechaSiga(e.informacionAdicional.fechaDeclaracion) : hoySiga(now);

const bool = (b: boolean) => (b ? 'true' : 'false');
const countryCode = (name: string) => findCountryByName(name)?.codigo ?? '';
const portCode = (value: string) => findPuerto(value)?.codigo ?? value;
/** SQL Server `money` columns take four decimals. */
const money = (n: number) => (Number.isFinite(n) ? n.toFixed(4) : '0.0000');
const entero = (v: string | number) => String(Math.round(Number(String(v).replace(/[^\d.-]/g, '')) || 0));

/** The declarant is the agente aduanal, read by SIGA as a party code like any other. */
const declarante = (e: Expediente) => ({
  codigo: sigaPartyCode({ codigo: e.agenteAduanal.codigo, tipoDocumento: e.agenteAduanal.tipoDocumento ?? 'RNC', paisDocumento: e.agenteAduanal.paisDocumento }),
  nacionalidad: e.agenteAduanal.paisDocumento || PAIS_RD,
});

/** The product block both DUAs share, element for element. */
function producto(p: Partida, i: number, D: number, impo: boolean): string[] {
  const codigo = p.codigoProducto.trim();
  return [
    el('HSCode', {}, normalizarHs(p.codigoPartida), D),
    el('ProductCode', {}, codigo || String(i + 1), D),
    el('ProductName', {}, p.descripcion, D),
    el('BrandCode', {}, '0', D),
    el('BrandName', {}, p.marca.trim() || 'NA', D),
    el('ModelCode', {}, '0', D),
    el('ModelName', {}, p.modelo.trim() || 'NA', D),
    el('ProductStatusCode', {}, p.estadoProducto, D),
    el('ProductYear', {}, entero(p.anio), D),
    el('FOBValue', {}, money(p.cantidad > 0 ? p.valorFob / p.cantidad : p.valorFob), D),
    el('UnitCode', {}, unidadSiga(p.unidad), D),
    el('Qty', {}, money(p.cantidad), D),
    el('Weight', {}, num(p.pesoKg), D),
    el('ProductSpecification', {}, p.especificacion, D),
    el('TempProductYN', {}, bool(p.temporal || !codigo), D),
    el('CertificateOrignYN', {}, bool(p.certificadoOrigen), D),
    el('CertificateOriginNo', {}, p.certificadoOrigenNo, D),
    el('OriginCountry', {}, countryCode(p.paisOrigen) || (impo ? '' : PAIS_RD), D),
    el('OrganicYN', {}, bool(p.organico), D),
    el('GradeAlcohol', {}, num(p.gradoAlcohol), D),
    el('CustomerSalesPrice', {}, money(p.precioVentaMenor), D),
    el('ProductSerialNo', {}, p.serial, D),
    el('VehicleType', {}, p.vehiculo.tipo, D),
    el('VehicleChassis', {}, p.vehiculo.chasis, D),
    el('VehicleColor', {}, p.vehiculo.color, D),
    el('VehicleMotor', {}, p.vehiculo.motor, D),
    el('VehicleCC', {}, entero(p.vehiculo.cc), D),
    el('ProductDescription', {}, p.descripcionAdicional || p.descripcion, D),
    el('Remark', {}, p.descripcion, D),
  ];
}

const contenedor = (c: Expediente['contenedores'][number], D: number) => [
  el('ContainerType', {}, c.tipo, D),
  el('ContainerNo', {}, c.numero, D),
  el('SealNo1', {}, c.sello1, D),
  el('SealNo2', {}, c.sello2, D),
  el('ContainerPlate', {}, '', D),
];

/**
 * "Factura comercial" in SIGA's table of required documents, and the placeholder for an unknown
 * issuer: both as the DGA's own sample writes them ("Especificaciones de modificación en DUA
 * Importación para Forma de Pago de Facturas", 1 October 2019, section 2.2).
 */
export const DOC_FACTURA_COMERCIAL = 'RDOC-001';
const NO_DISPONIBLE = 'N/D';

/** The invoices of the expediente, each once, with the supplier that issued it. */
export function facturasDe(e: Pick<Expediente, 'documentos' | 'partidas' | 'suplidores' | 'declaracion'>): { numero: string; emisor: string }[] {
  const primero = e.suplidores[0]?.nombre ?? '';
  const porCodigo = (codigo: string) => e.suplidores.find((s) => normalizeDocumento(codigo) && normalizeDocumento(s.codigo) === normalizeDocumento(codigo))?.nombre;
  const todas = [
    ...e.documentos.map((d) => ({ numero: d.numeroFactura.trim(), emisor: porCodigo(d.codigoSuplidor) ?? primero })),
    ...e.partidas.map((p) => ({ numero: p.facturaDva.trim(), emisor: p.suplidor || primero })),
    { numero: e.declaracion.facturaComercialNo.trim(), emisor: primero },
  ];
  const vistas = new Set<string>();
  return todas.filter(({ numero }) => {
    const clave = normalizeDocumento(numero);
    if (!clave || vistas.has(clave)) return false;
    vistas.add(clave);
    return true;
  });
}

/**
 * The required documents (the invoices). "Cannot find table 4" is SIGA asking for this block:
 * with containers in the file it always goes on to read the documents, so a DUA with containers
 * and no document fails to load. Without containers it must be left out, because it would
 * take the containers' place (the accepted sample has neither).
 *
 * With no invoice typed the block still goes, with its number blank for SIGA to ask. So does the
 * payment method, which a factura comercial needs and the app does not track.
 */
function documentos(e: Expediente, impo: boolean, D: number): string[] {
  if (e.contenedores.length === 0) return [];
  const facturas = facturasDe(e);
  return (facturas.length ? facturas : [{ numero: '', emisor: e.suplidores[0]?.nombre ?? '' }]).map((f) => el(impo ? 'ImpDeclarationDocument' : 'ExpDeclarationRequiredDocument', {}, [
    // The DGA documents the code for imports only: on an export SIGA asks which document it is.
    el('RequiredDocumentCode', {}, impo ? DOC_FACTURA_COMERCIAL : '', D + 1),
    el('OtherDocTypeDesc', {}, '', D + 1),
    el('RequiredDocumentNo', {}, f.numero, D + 1),
    // An export is invoiced by the exporter.
    el('BizDocIssuerName', {}, (impo ? f.emisor : e.importador.nombre) || NO_DISPONIBLE, D + 1),
    el('BizDocIssuerEmail', {}, '', D + 1),
    el('BizDocIssuerTel', {}, NO_DISPONIBLE, D + 1),
    ...(impo ? [el('PaymentMethodCode', {}, '', D + 1), el('PaymentMethodName', {}, '', D + 1)] : []),
  ], D));
}

/** Holds the supplier's place when there is none, or every block after it would be read as the one before. */
const SIN_SUPLIDOR: Suplidor = { codigo: '', nombre: '', nacionalidad: '' };

function impDeclaration(e: Expediente, now: Date): string {
  const d = e.declaracion;
  const ia = e.informacionAdicional;
  const D = 2;
  const decl = declarante(e);

  const suppliers = (e.suplidores.length ? e.suplidores : [SIN_SUPLIDOR]).map((s) => el('ImpDeclarationSupplier', {}, [
    el('ForeignSupplierName', {}, s.nombre, D + 2),
    el('ForeignSupplierCode', {}, sigaPartyCode({ codigo: s.codigo, tipoDocumento: s.tipoDocumento ?? 'TID', paisDocumento: countryCode(s.nacionalidad) }), D + 2),
    el('ForeignSupplierNationality', {}, countryCode(s.nacionalidad) || s.nacionalidad, D + 2),
  ], D + 1));
  const products = e.partidas.map((p, i) => el('ImpDeclarationProduct', {}, producto(p, i, D + 2, true), D + 1));
  const containers = e.contenedores.map((c) => el('ImpDeclarationContainer', {}, contenedor(c, D + 2), D + 1));

  return el('ImpDeclaration', { xmlns: '' }, [
    el('DeclarationDate', {}, fechaDeclaracionSiga(e, now), D),
    el('ClearanceType', {}, tipoDespachoCodigo(d.tipoDespacho), D),
    el('AreaCode', {}, d.administracionCodigo, D),
    el('FormNo', {}, numeroFormulario(d), D),
    el('BLNo', {}, d.docEmbarque, D),
    el('ManifestNo', {}, ia.manifiestoNo, D),
    el('ConsigneeCode', {}, sigaPartyCode(e.consignatario), D),
    el('ConsigneeName', {}, e.consignatario.nombre, D),
    el('ConsigneeNationality', {}, e.consignatario.paisDocumento || PAIS_RD, D),
    el('CargoControlNo', {}, ia.cargoControlNo, D),
    el('CommercialInvoiceNo', {}, d.facturaComercialNo, D),
    el('DestinationLocationCode', {}, d.depositoDestino, D),
    el('EntryPort', {}, portCode(d.puertoEntrada), D),
    el('DepartureCountryCode', {}, d.paisProcedenciaCodigo, D),
    el('TransportCompanyCode', {}, ia.transportistaCodigo, D),
    el('TransportNationality', {}, ia.transporteNacionalidad, D),
    // SIGA's transport-method codes are not published; the app's labels are not codes.
    el('TransportMethod', {}, '', D),
    el('EntryPlanDate', {}, fechaSiga(d.eta), D),
    el('EntryDate', {}, fechaSiga(ia.fechaLlegadaReal), D),
    el('ImporterCode', {}, sigaPartyCode(e.importador), D),
    el('ImporterName', {}, e.importador.nombre, D),
    el('ImporterNationality', {}, e.importador.paisDocumento || PAIS_RD, D),
    el('BrokerEmployeeCode', {}, '', D),
    el('BrokerCompanyCode', {}, '', D),
    el('DeclarantCode', {}, decl.codigo, D),
    el('DeclarantName', {}, e.agenteAduanal.nombre, D),
    el('DeclarantNationality', {}, decl.nacionalidad, D),
    el('RegimenCode', {}, e.regimenAduanero.codigo, D),
    el('AgreementCode', {}, e.regimenAduanero.acuerdo, D),
    el('TotalFOB', {}, money(e.valores.valorFobTotal), D),
    el('InsuranceValue', {}, money(e.valores.seguro), D),
    el('FreightValue', {}, money(e.valores.flete), D),
    el('OtherValue', {}, money(e.valores.otros), D),
    el('TotalCIF', {}, money(e.valores.valorCifTotal), D),
    el('TotalWeight', {}, num(e.pesoMercancia.pesoBrutoKg), D),
    el('NetWeight', {}, num(e.pesoMercancia.pesoNetoKg), D),
    el('Remark', {}, d.observacionSiga ?? REMARK_ESTANDAR, D),
    ...suppliers,
    ...products,
    ...containers,
    ...documentos(e, true, D + 1),
  ], 1);
}

function expDeclaration(e: Expediente, now: Date): string {
  const d = e.declaracion;
  const ia = e.informacionAdicional;
  const D = 2;
  const decl = declarante(e);
  const products = e.partidas.map((p, i) => el('ExpDeclarationProduct', {}, producto(p, i, D + 2, false), D + 1));
  const containers = e.contenedores.map((c) => el('ExpDeclarationContainer', {}, contenedor(c, D + 2), D + 1));

  return el('ExpDeclaration', { xmlns: '' }, [
    el('DeclarationDate', {}, fechaDeclaracionSiga(e, now), D),
    el('ClearanceType', {}, tipoDespachoCodigo(d.tipoDespacho), D),
    el('AreaCode', {}, d.administracionCodigo, D),
    el('FormNo', {}, numeroFormulario(d), D),
    el('BLNo', {}, d.docEmbarque, D),
    el('BondedArea', {}, d.depositoDestino, D),
    el('TransportCompany', {}, ia.transportistaCodigo, D),
    el('TransportCompanynationality', {}, ia.transporteNacionalidad, D),
    el('TransportMethod', {}, '', D),
    el('DeparturePort', {}, portCode(d.puertoEntrada), D),
    el('DestinationCountry', {}, d.paisProcedenciaCodigo, D),
    el('VoyageNo', {}, ia.noViaje, D),
    el('ExporterCode', {}, sigaPartyCode(e.importador), D),
    el('ExporterName', {}, e.importador.nombre, D),
    el('ExporterNationality', {}, e.importador.paisDocumento || PAIS_RD, D),
    el('BuyerCode', {}, sigaPartyCode(e.compradorExportacion), D),
    el('BuyerName', {}, e.compradorExportacion.nombre, D),
    el('BuyerNationality', {}, d.paisProcedenciaCodigo, D),
    el('BrokerCompanyCode', {}, '', D),
    el('BrokerEmployeeCode', {}, '', D),
    el('DeclarantCode', {}, decl.codigo, D),
    el('DeclarantName', {}, e.agenteAduanal.nombre, D),
    el('DeclarantNationality', {}, decl.nacionalidad, D),
    el('RegimenCode', {}, e.regimenAduanero.codigo, D),
    el('TotalFOB', {}, money(e.valores.valorFobTotal), D),
    el('InsuranceValue', {}, money(e.valores.seguro), D),
    el('FreightValue', {}, money(e.valores.flete), D),
    el('OtherValue', {}, money(e.valores.otros), D),
    el('TotalCIF', {}, money(e.valores.valorCifTotal), D),
    el('TotalWeight', {}, num(e.pesoMercancia.pesoBrutoKg), D),
    el('NetWeight', {}, num(e.pesoMercancia.pesoNetoKg), D),
    el('Remark', {}, d.observacionSiga ?? REMARK_ESTANDAR, D),
    ...products,
    ...containers,
    ...documentos(e, false, D + 1),
  ], 1);
}

/** The root as SIGA's own exports write it: XML Schema namespaces declared, target as default. */
const raiz = (ns: string) => ({ 'xmlns:xsd': 'http://www.w3.org/2001/XMLSchema', 'xmlns:xsi': 'http://www.w3.org/2001/XMLSchema-instance', xmlns: ns });

/** SIGA ImportDUA document for the given import expedientes. */
export function buildSigaImportXml(expedientes: Expediente[], now = new Date()): string {
  const decls = expedientes.map((e) => impDeclaration(e, now));
  return `<?xml version="1.0" encoding="UTF-8"?>\n${el('ImportDUA', raiz(SIGA_NS_IMPORT), decls, 0)}`;
}

/** SIGA ExportDUA document for the given export expedientes. */
export function buildSigaExportXml(expedientes: Expediente[], now = new Date()): string {
  const decls = expedientes.map((e) => expDeclaration(e, now));
  return `<?xml version="1.0" encoding="UTF-8"?>\n${el('ExportDUA', raiz(SIGA_NS_EXPORT), decls, 0)}`;
}

/**
 * The files to upload, one per expediente: SIGA registers one declaration at a time. Each is named
 * after its BL, IMPORTDUA_<BL>.xml or EXPORTDUA_<BL>.xml (Samuel, 2026-12-29).
 */
export function archivosSiga(expedientes: Expediente[], now = new Date()): { nombre: string; xml: string }[] {
  const usados = new Map<string, number>();
  return expedientes.filter((e) => e.tipoExpediente !== 'preliquidacion').map((e) => {
    const expo = e.tipoExpediente === 'exportacion';
    const nombre = nombreConBl(expo ? 'EXPORTDUA' : 'IMPORTDUA', e, 'xml');
    // Two files of the same shipment would overwrite each other in the folder.
    const repetido = usados.get(nombre) ?? 0;
    usados.set(nombre, repetido + 1);
    return {
      nombre: repetido ? nombre.replace(/\.xml$/, `_${repetido + 1}.xml`) : nombre,
      xml: expo ? buildSigaExportXml([e], now) : buildSigaImportXml([e], now),
    };
  });
}
