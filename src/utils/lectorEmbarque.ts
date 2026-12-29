import { esTipoContenedor, tipoContenedor } from '../data/contenedores';
import { findCountryByName } from '../data/countries';
import { findPuerto } from '../data/puertos';
import { paisDePuerto } from '../data/puertosExtranjeros';
import type { TipoDocumento } from '../types';
import { nombreBase, rncValido } from './documento';

/**
 * Reads what a shipping document (bill of lading, arrival notice, air waybill) says about the
 * parties, the transport and the containers. It works on text with positions, because these documents are
 * forms: the value of a box is under its label, not after it. Everything found is a proposal —
 * the user reviews it before it reaches the expediente.
 */
export interface FragmentoPdf {
  texto: string;
  x: number;
  /** Right edge. */
  x2: number;
  /** Distance from the top of the page. */
  y: number;
  alto: number;
  pagina: number;
}

export interface ContenedorLeido {
  numero: string;
  /** One of `TIPOS_CONTENEDOR`, or '' when the document does not say. */
  tipo: string;
  sello1: string;
  sello2: string;
}

export interface FechaLeida {
  fecha: string;
  /** Day and month could be either way round ("05/12/2026"); read as day first. */
  ambigua: boolean;
}

/** A party as its box prints it. */
export interface ParteLeida {
  nombre: string;
  /** RNC, cédula or foreign tax id; '' when the box has none. */
  documento: string;
  tipoDocumento?: TipoDocumento;
  /** Spanish catalog name; '' when the address does not end in a country. */
  pais: string;
}

export interface PesoLeido {
  kg: number;
  /** "12,345" could be twelve kilos, or the document's figures do not add up. */
  dudoso: boolean;
}

export interface LecturaEmbarque {
  docEmbarque?: string;
  /** Shipper, consignee ("to the order of" included) and notify party. */
  embarcador?: ParteLeida;
  consignatario?: ParteLeida;
  notificado?: ParteLeida;
  /** Dominican ports only, by their name in the DGA table. */
  puertoDescarga?: string;
  puertoCarga?: string;
  /** Country of each port, ISO 3166-1 numeric; only when the document leaves no doubt. */
  paisCarga?: string;
  paisDescarga?: string;
  pesoBruto?: PesoLeido;
  transportistaNombre?: string;
  /** The shipping line is only named in the vessel's name ("CMA CGM BOLDNESS"), as on a house BL. */
  transportistaPorBuque?: boolean;
  /** ISO 3166-1 numeric. */
  transporteNacionalidad?: string;
  medioTransporte?: string;
  noViaje?: string;
  manifiestoNo?: string;
  cargoControlNo?: string;
  eta?: FechaLeida;
  fechaLlegadaReal?: FechaLeida;
  contenedores: ContenedorLeido[];
}

const limpiar = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();

/* ---- layout: fragments -> rows of cells ---- */

/** `texto` is upper case without accents, to search in; `crudo` keeps them (and the Ñ), for names. */
interface Celda extends FragmentoPdf {
  crudo: string;
}
type Fila = Celda[];

/** Fragments on one baseline make a row; the ones that nearly touch make one cell. */
export function enFilas(fragmentos: FragmentoPdf[]): Fila[] {
  const filas: FragmentoPdf[][] = [];
  const orden = fragmentos.filter((f) => f.texto.trim()).sort((a, b) => a.pagina - b.pagina || a.y - b.y || a.x - b.x);
  for (const f of orden) {
    const fila = filas.at(-1);
    if (fila && fila[0].pagina === f.pagina && Math.abs(fila[0].y - f.y) <= Math.max(2, f.alto * 0.4)) fila.push(f);
    else filas.push([f]);
  }
  return filas.map((fila) => {
    const celdas: FragmentoPdf[] = [];
    for (const f of [...fila].sort((a, b) => a.x - b.x)) {
      const previa = celdas.at(-1);
      const hueco = previa ? f.x - previa.x2 : Infinity;
      if (previa && hueco <= f.alto * 1.2) {
        previa.texto += (hueco > f.alto * 0.15 ? ' ' : '') + f.texto;
        previa.x2 = Math.max(previa.x2, f.x2);
      } else celdas.push({ ...f });
    }
    return celdas.map((c) => ({ ...c, texto: limpiar(c.texto), crudo: c.texto.normalize('NFC').toUpperCase().replace(/\s+/g, ' ').trim() }));
  });
}

/** Two spaces between cells, so a pattern can tell a gap in the row from a space in the text. */
const textoFila = (f: Fila) => f.map((c) => c.texto).join('  ');

const NUM = String.raw`(?:\s*(?:(?:NOS?|NRO|NUM|NUMBER|NUMERO)\b|N[°º]|#)\.?)?`;
const ETIQUETAS = {
  docEmbarque: new RegExp(String.raw`(?:BILL OF LADING|B ?\/ ?L|\bBL\b|SEA ?WAYBILL|AIR ?WAYBILL|\bM?AWB\b|WAYBILL|CONOCIMIENTO(?: DE)? EMBARQUE|DOC(?:UMENTO|\.)?(?: DE)? EMBARQUE|GUIA AEREA)` + NUM),
  noViaje: new RegExp(String.raw`(?:(?:OCEAN )?(?:VESSEL|BUQUE|NAVE|BARCO)[^:]{0,12})?(?:\bVOYAGE|\bVOY\b|\bVIAJE|\bFLIGHT|\bVUELO)` + NUM),
  manifiestoNo: new RegExp(String.raw`\b(?:MANIFIESTO|MANIFEST)\b` + NUM),
  eta: /\bE\.?T\.?A\b\.?|ESTIMATED (?:(?:TIME|DATE) )?(?:OF )?ARRIVAL|EXPECTED ARRIVAL|(?:FECHA )?(?:DE )?(?:LLEGADA|ARRIBO) ESTIMAD[AO]|FECHA ESTIMADA(?: DE)? (?:LLEGADA|ARRIBO)/,
  fechaLlegadaReal: /FECHA(?: REAL)?(?: DE)? (?:LLEGADA|ARRIBO)(?: REAL)?|(?:ACTUAL )?DATE OF ARRIVAL|(?:ACTUAL )?ARRIVAL DATE|ACTUAL ARRIVAL|\bA\.?T\.?A\b\.?/,
  bandera: /\b(?:BANDERA|FLAG|NACIONALIDAD(?: DEL?)? (?:BUQUE|TRANSPORTE|NAVE))\b/,
};
/** Labels of other boxes: a value is never one of these. */
const OTRAS = /^(?:SHIPPER|CONSIGNEE|NOTIFY|PORT|PLACE|VESSEL|BUQUE|DATE|FECHA|SEAL|SELLO|CONTAINER|CONTENEDOR|GROSS|WEIGHT|PESO|BOOKING|EXPORT|FREIGHT|PAGE|PAGINA|CARRIER|DESCRIPTION|PUERTO|EMBARCADOR|CONSIGNATARIO)\b/;
/** Some forms number their boxes: "8. PORT OF DISCHARGE". */
const sinNumero = (t: string) => t.replace(/^\(?\d{1,2}[.)]\s*/, '');
const esEtiqueta = (t: string) => OTRAS.test(sinNumero(t)) || Object.values(ETIQUETAS).some((e) => (e.exec(t)?.index ?? Infinity) <= 2);

/**
 * The value of a labelled box: after the label, in the next cell, or under it. `holgura` is how
 * far to the left of the label the value under it may end; with `soloLaPrimera`, the first text
 * under the label is the box's value whether `leer` accepts it or not.
 */
function valorDe<T>(
  filas: Fila[], etiqueta: RegExp, leer: (texto: string) => T | undefined, { holgura = 4, soloLaPrimera = false } = {},
): T | undefined {
  for (let i = 0; i < filas.length; i++) {
    for (let j = 0; j < filas[i].length; j++) {
      const celda = filas[i][j];
      const m = etiqueta.exec(celda.texto);
      if (!m) continue;
      const aqui = leer(celda.texto.slice(m.index + m[0].length).replace(/^[\s:.#–-]+/, ''));
      if (aqui !== undefined) return aqui;
      const derecha = filas[i][j + 1];
      if (derecha && !esEtiqueta(derecha.texto)) {
        const v = leer(derecha.texto);
        if (v !== undefined) return v;
      }
      for (const fila of filas.slice(i + 1, i + 4)) {
        if (fila[0].pagina !== celda.pagina || fila[0].y - celda.y > celda.alto * 5) break;
        const debajo = fila.find((c) => c.x < celda.x2 && c.x2 > celda.x - holgura);
        if (!debajo) continue;
        if (esEtiqueta(debajo.texto)) break;
        const v = leer(debajo.texto);
        if (v !== undefined) return v;
        if (soloLaPrimera) break;
      }
    }
  }
  return undefined;
}

/* ---- values ---- */

const digitos = (s: string) => s.replace(/\D/g, '').length;

function leerDocumento(t: string): string | undefined {
  const v = /^[A-Z0-9][A-Z0-9/-]{5,24}(?![A-Z0-9])/.exec(t)?.[0].replace(/[/-]+$/, '');
  return v && digitos(v) >= 4 && !leerFecha(v) ? v : undefined;
}

/** "MSC ANNA / 234W" and "234W" are both voyage 234W. */
function leerViaje(t: string): string | undefined {
  const vuelo = /^([A-Z][A-Z0-9]|[0-9][A-Z]) ?(\d{2,4})$/.exec(t);
  if (vuelo) return `${vuelo[1]}${vuelo[2]}`;
  const partes = t.split(/[\s/]+/).filter(Boolean);
  if (partes.length > 7) return undefined;
  const v = partes.at(-1) ?? '';
  return /^(?=.*\d)[A-Z0-9][A-Z0-9-]{1,10}$/.test(v) && !leerFecha(v) ? v : undefined;
}

function leerNumero(t: string): string | undefined {
  const v = /^[A-Z0-9][A-Z0-9/-]{2,24}(?![A-Z0-9])/.exec(t)?.[0];
  return v && digitos(v) >= 3 && !leerFecha(v) ? v : undefined;
}

const MESES: Record<string, number> = {
  JAN: 1, ENE: 1, FEB: 2, MAR: 3, APR: 4, ABR: 4, MAY: 5, JUN: 6, JUL: 7, AUG: 8, AGO: 8, SEP: 9, SET: 9, OCT: 10, NOV: 11, DEC: 12, DIC: 12,
};

export function leerFecha(texto: string): FechaLeida | undefined {
  const t = limpiar(texto);
  const armar = (a: number, m: number, d: number, ambigua = false): FechaLeida | undefined => {
    const anio = a < 100 ? 2000 + a : a;
    const f = new Date(anio, m - 1, d);
    if (anio < 2000 || anio > 2100 || f.getMonth() !== m - 1 || f.getDate() !== d) return undefined;
    const p = (n: number) => String(n).padStart(2, '0');
    return { fecha: `${anio}-${p(m)}-${p(d)}`, ambigua };
  };
  const iso = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/.exec(t);
  if (iso) return armar(+iso[1], +iso[2], +iso[3]);
  const diaMes = /^(\d{1,2})[\s/.-]*(?:DE )?([A-Z]{3})[A-Z]*\.?,?[\s/.-]*(?:DEL? )?(\d{4}|\d{2})(?!\d)/.exec(t);
  if (diaMes && MESES[diaMes[2]]) return armar(+diaMes[3], MESES[diaMes[2]], +diaMes[1]);
  const mesDia = /^([A-Z]{3})[A-Z]*\.?[\s/.-]*(\d{1,2}),?[\s/.-]+(\d{4})(?!\d)/.exec(t);
  if (mesDia && MESES[mesDia[1]]) return armar(+mesDia[3], MESES[mesDia[1]], +mesDia[2]);
  const numerica = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?!\d)/.exec(t);
  if (!numerica) return undefined;
  const [a, b, anio] = [+numerica[1], +numerica[2], +numerica[3]];
  if (b > 12) return armar(anio, a, b);
  return armar(anio, b, a, a <= 12 && a !== b);
}

const TRANSPORTISTAS: [RegExp, string][] = [
  [/\bMAERSK\b/g, 'MAERSK LINE'],
  [/\bMEDITERRANEAN SHIPPING CO|\bMSC\b/g, 'MSC'],
  [/\bCMA[ -]?CGM\b/g, 'CMA CGM'],
  [/\bHAPAG[ -]?LLOYD\b/g, 'HAPAG-LLOYD'],
  [/\bEVERGREEN\b/g, 'EVERGREEN'],
  [/\bCOSCO\b/g, 'COSCO SHIPPING'],
  [/\bOOCL\b|\bORIENT OVERSEAS\b/g, 'OOCL'],
  [/\bOCEAN NETWORK EXPRESS\b/g, 'ONE'],
  [/\bZIM (?:INTEGRATED|LINE|SHIPPING|AMERICAN)\b/g, 'ZIM'],
  [/\bYANG MING\b/g, 'YANG MING'],
  [/\bHMM\b|\bHYUNDAI MERCHANT\b/g, 'HMM'],
  [/\bSEABOARD MARINE\b/g, 'SEABOARD MARINE'],
  [/\bCROWLEY\b/g, 'CROWLEY'],
  [/\bKING OCEAN\b/g, 'KING OCEAN'],
  [/\bTROPICAL SHIPPING\b/g, 'TROPICAL SHIPPING'],
  [/\bHAMBURG SUD\b/g, 'HAMBURG SUD'],
  [/\bWAN HAI\b/g, 'WAN HAI'],
];

const BUQUE = /\b(?:VESSEL|BUQUE|NAVE|BARCO)\b/;
/** The cell holds the vessel's name: it says so itself or sits under a box labelled as such. */
function esNombreDeBuque(filas: Fila[], i: number, celda: Celda): boolean {
  if (BUQUE.test(celda.texto)) return true;
  return filas.slice(Math.max(0, i - 2), i).some((f) => f[0].pagina === celda.pagina && celda.y - f[0].y < celda.alto * 4
    && f.some((c) => BUQUE.test(c.texto) && c.x < celda.x2 && c.x2 > celda.x - 4));
}

/** The shipping line the document names most often, vessels' names aside unless nothing else names one. */
function transportista(filas: Fila[]): { nombre: string; porBuque: boolean } | undefined {
  const conteo = TRANSPORTISTAS.map(([patron, nombre]) => {
    let [propias, delBuque] = [0, 0];
    filas.forEach((fila, i) => fila.forEach((c) => {
      const veces = c.texto.match(patron)?.length ?? 0;
      if (veces) { if (esNombreDeBuque(filas, i, c)) delBuque += veces; else propias += veces; }
    }));
    return { nombre, propias, delBuque };
  });
  const mejor = conteo.reduce((a, b) => (b.propias - a.propias || b.delBuque - a.delBuque) > 0 ? b : a);
  return mejor.propias + mejor.delBuque > 0 ? { nombre: mejor.nombre, porBuque: mejor.propias === 0 } : undefined;
}

/**
 * House BLs print "No." alone in a corner, with the title "BILL OF LADING" near it instead of in
 * the label. The whole neighbouring cell is the number, spaces included ("20304050-A 001").
 */
function numeroJuntoAlTitulo(filas: Fila[]): string | undefined {
  const titulos = filas.flat().filter((c) => /^(?:ORIGINAL |COPY )?(?:HOUSE )?BILL OF LADING$/.test(c.texto));
  for (const fila of filas) {
    const k = fila.findIndex((c) => /^N(?:O|RO|UM|°|º)?\.?:?$/.test(c.texto));
    const valor = k >= 0 ? fila[k + 1]?.texto ?? '' : '';
    const cerca = titulos.some((t) => t.pagina === fila[0].pagina && Math.abs(t.y - fila[0].y) < 45);
    if (cerca && /^[A-Z0-9][A-Z0-9/ -]{4,22}$/.test(valor) && digitos(valor) >= 4) return valor;
  }
  return undefined;
}

/* ---- containers ---- */

/** ISO 6346: the eleventh character checks the other ten, so a misread number does not pass. */
export function contenedorValido(numero: string): boolean {
  if (!/^[A-Z]{3}[UJZ]\d{7}$/.test(numero)) return false;
  // Letters count from 10, skipping the multiples of 11.
  const valor = (c: string) => {
    if (/\d/.test(c)) return Number(c);
    const n = c.charCodeAt(0) - 55;
    return n + Math.floor((n - 1) / 10);
  };
  const suma = [...numero.slice(0, 10)].reduce((s, c, i) => s + valor(c) * 2 ** i, 0);
  return (suma % 11) % 10 === Number(numero[10]);
}

const NUMERO_CONTENEDOR = /\b([A-Z]{3}[UJZ])[ -]?(\d{6})[ -]?(\d)\b/;
const TIPO_EN_TEXTO = [
  /\b[24L][0-9A-Z][GVRHUPT][0-9]\b/,
  /\b(?:10|20|40|45|53) ?(?:'|FT\b|PIES\b|FEET\b|FOOT\b)? ?(?:HIGH CUBE|REEFER|REEF|REFRIGERAD[OA]|REFRIGERATED|OPEN TOP|FLAT ?RACK|STANDARD|DRY|TANK|TANQUE|HC|HQ|DV|DC|GP|ST|SD|RF|RH|RE|RQ|HR|OT|FR|FL|TK|PL)\b(?: ?(?:HIGH CUBE|HC|HQ|REEFER|[89]'6)\b)?/,
  /\b(?:10|20|40|45|53) ?(?:'|FT\b|PIES\b|FEET\b)/,
];

/** The first container type in a text and where it starts. "1X40RH" counts containers: the 1X is not part of the type. */
function hallarTipo(texto: string): { tipo: string; indice: number } | undefined {
  const t = texto.replace(/[’´`]/g, "'").replace(/\b\d{1,3} ?X ?(?=\d{2})/g, (x) => ' '.repeat(x.length));
  for (const patron of TIPO_EN_TEXTO) {
    const m = patron.exec(t);
    const tipo = m ? tipoContenedor(m[0]) : '';
    if (m && esTipoContenedor(tipo)) return { tipo, indice: m.index };
  }
  return undefined;
}

function tipoEn(texto: string): string {
  return hallarTipo(texto)?.tipo ?? '';
}

const SELLO = /^(?=(?:.*\d){3})[A-Z0-9][A-Z0-9-]{3,14}$/;
/** "12000 KGS", "320 CARTONS": numbers beside a container that are not its seal. */
const CANTIDADES = /\b\d[\d.,]*\s?(?:KGS?|KILOS?|LBS?|CBM|M3|MTS?|TONS?|CTNS?|CARTONS?|CAJAS?|PCS|PIEZAS|PIECES|PKGS?|PACKAGES?|BULTOS?|PALLETS?|UNITS?|UNIDADES)\b/g;
const partirSellos = (t: string) => t.replace(CANTIDADES, ' ').split(/[\s,;/|]+/).filter((x) => SELLO.test(x) && !tipoEn(x) && !contenedorValido(x));
const PALABRA_SELLO = /\b(?:SEALS?|SELLOS?|PRECINTOS?)\b/;
const ETIQUETA_SELLO = new RegExp(PALABRA_SELLO.source + String.raw`(?:\s*(?:NOS?|NUMBERS?|NUM|#))?[\s.:#]*`);

/** Seals written after the word "seal" in a piece of text, up to the next gap in the row. */
function sellosEtiquetados(texto: string): string[] {
  const m = ETIQUETA_SELLO.exec(texto);
  return m ? partirSellos(texto.slice(m.index + m[0].length).split('  ')[0]) : [];
}

/**
 * Seals of a container, from every place a document puts them, in this order: right after the
 * number ("MSKU1234565 ML-IN0123456 40 DRY 9'6"), labelled in the same row, in the column headed
 * "Seal", and labelled in the rows under it (Maersk lists the shipper's and customs' seals there).
 */
function sellosDe(filas: Fila[], i: number, celda: Celda, resto: string): string[] {
  const out: string[] = [];
  const tipo = hallarTipo(resto);
  const pegados = partirSellos(resto.slice(0, tipo?.indice));
  // With no type to mark the end, only the first token can be trusted to be a seal.
  out.push(...(tipo ? pegados : pegados.slice(0, 1)));
  out.push(...sellosEtiquetados([resto, ...filas[i].filter((c) => c.x > celda.x).map((c) => c.texto)].join('  ')));

  // The column's heading, in the nearest row above that has one.
  for (let k = i - 1; k >= 0 && filas[k][0].pagina === celda.pagina; k--) {
    const cabecera = filas[k].find((c) => PALABRA_SELLO.test(c.texto));
    if (!cabecera) continue;
    out.push(...filas[i].filter((c) => c !== celda && c.x < cabecera.x2 + 6 && c.x2 > cabecera.x - 6).flatMap((c) => partirSellos(c.texto)));
    break;
  }
  // The rows under it, until the next container.
  for (const fila of filas.slice(i + 1, i + 3)) {
    const t = textoFila(fila);
    if (fila[0].pagina !== celda.pagina || NUMERO_CONTENEDOR.test(t)) break;
    out.push(...sellosEtiquetados(t));
  }
  return [...new Set(out)].slice(0, 2);
}

function leerContenedores(filas: Fila[]): ContenedorLeido[] {
  const vistos = new Map<string, ContenedorLeido>();
  /* A neighbouring row speaks for this container only if it is not another container's. */
  const vecina = (i: number, pagina: number) => {
    const f = filas[i];
    const t = f && f[0].pagina === pagina ? textoFila(f) : '';
    return NUMERO_CONTENEDOR.test(t) ? '' : t;
  };
  filas.forEach((fila, i) => fila.forEach((celda) => {
    for (const m of celda.texto.matchAll(new RegExp(NUMERO_CONTENEDOR.source, 'g'))) {
      const numero = m[1] + m[2] + m[3];
      if (!contenedorValido(numero)) continue;
      const cola = celda.texto.slice((m.index ?? 0) + m[0].length);
      const resto = cola.slice(0, NUMERO_CONTENEDOR.exec(cola)?.index ?? undefined);
      const otras = fila.filter((c) => c !== celda).map((c) => c.texto).join('  ');
      const tipo = tipoEn(resto) || tipoEn(otras) || tipoEn(vecina(i + 1, celda.pagina)) || tipoEn(vecina(i - 1, celda.pagina));
      const [sello1 = '', sello2 = ''] = sellosDe(filas, i, celda, resto);
      const previo = vistos.get(numero);
      // The same container is often repeated in a summary: keep whatever each mention adds.
      if (previo) {
        previo.tipo ||= tipo;
        if (!previo.sello1) Object.assign(previo, { sello1, sello2 });
      } else vistos.set(numero, { numero, tipo, sello1, sello2 });
    }
  }));
  return [...vistos.values()];
}

/* ---- parties ---- */

const PARTES = {
  embarcador: /^(?:SHIPPER(?: ?\/ ?EXPORTER)?|EMBARCADOR|EXPORTADOR)/,
  consignatario: /^(?:CONSIGNEE|CONSIGNATARIO|DESTINATARIO|CONSIGNED TO(?: THE)? ORDER OF(?= ?:?$))/,
  notificado: /^(?:(?:ALSO )?NOTIFY(?: PARTY| ADDRESS)?|NOTIFICAR(?: A)?|PARTE A NOTIFICAR)/,
};
/** What may follow the label of a party's box, so "SHIPPER'S LOAD AND COUNT" is not one. */
const TRAS_ETIQUETA = /^(?:$|\s*[:(,/]|\s+(?:INSERT|NAME|COMPLETE|FULL|NOMBRE)\b)/;
const FIN_DE_PARTE = /^(?:SHIPPER|CONSIGNEE|(?:ALSO )?NOTIFY|EMBARCADOR|EXPORTADOR|CONSIGNATARIO|DESTINATARIO|NOTIFICAR|PRE-?CARRIAGE|PLACE OF|PORT OF|(?:OCEAN )?VESSEL|COMBINED TRANSPORT|BUQUE|PUERTO DE (?:CARGA|DESCARGA|EMBARQUE))\b/;
/** The small print carriers put inside the box, before the name. */
const LETRA_CHICA = /^\(|CONSIGNED TO|"TO ORDER|AS PRINCIPAL|CARE OF|VARIANTS USED|INSERT NAME|NAME,? (?:AND |& ?)?ADDRESS|SEE CLAUSE|RESPONSIB|NEGOTIABLE|BEARER/;
const A_LA_ORDEN = /^(?:TO (?:THE )?ORDER(?: OF)?|A LA ORDEN(?: DE)?)\b[\s:]*/;
/** "ACME FOOD COMPANY" / "LIMITED": a long name spills its last word onto the next line. */
const SIGUE_EL_NOMBRE = /^(?:(?:CO|PVT|PRIVATE)\.?,? ?)?(?:LIMITED|LTDA?|LLC|INC|CORP|CORPORATION|GMBH|S\. ?A\.?(?: ?S\.?)?|S\. ?R\. ?L\.?|SRL|SAS|SPA|S\. ?P\. ?A\.?)\.?$/;

const DOCUMENTO_RD = /\b(?:R\.? ?N\.? ?C|CEDULA|TAX ?(?:ID|NO)|ID)\b\.?(?: ?(?:NO|NUMBER|#)\.?)?[\s:#-]*(\d[\d-]{7,14}\d)(?!\d)/g;
const DOCUMENTO_EXTERIOR = /\b(?:VAT|TAX ?(?:ID|NO)|N\.?I\.?[FT]|C\.?I\.?F|EIN|GSTIN?|USCI|R\.?F\.?C)\b\.?(?: ?(?:NO|NUMBER|CODE|#)\.?)?[\s:#-]*([A-Z]{0,3}[A-Z0-9-]*\d[A-Z0-9-]*)/g;

/** The Dominican number in a party's box: a labelled one, or a bare one whose check digit is right. */
function documentoLocal(texto: string): Pick<ParteLeida, 'documento' | 'tipoDocumento'> | undefined {
  const rotulados = [...texto.matchAll(DOCUMENTO_RD)].map((m) => m[1].replace(/-/g, ''));
  const sueltos = [...texto.matchAll(/(?<![\d-])\d[\d-]{7,11}\d(?![\d-])/g)].map((m) => m[0].replace(/-/g, '')).filter(rncValido);
  const documento = rotulados.find(rncValido) ?? rotulados.find((n) => n.length === 9 || n.length === 11) ?? sueltos[0];
  return documento ? { documento, tipoDocumento: documento.length === 11 ? 'CED' : 'RNC' } : undefined;
}

function documentoExterior(texto: string): Pick<ParteLeida, 'documento' | 'tipoDocumento'> | undefined {
  const documento = [...texto.matchAll(DOCUMENTO_EXTERIOR)].map((m) => m[1]).find((n) => n.length >= 8 && n.length <= 20 && digitos(n) >= 6);
  return documento ? { documento, tipoDocumento: 'TID' } : undefined;
}

/** The country an address ends in, looking from the last line up. */
function paisDe(lineas: string[]): string {
  for (const linea of [...lineas].reverse()) {
    const ultimo = linea.split(',').map((t) => t.replace(/[^A-Z ]/g, ' ').trim()).filter(Boolean).at(-1) ?? '';
    const pais = ultimo.length > 2 ? findCountryByName(ultimo) : undefined;
    if (pais) return pais.nombre;
  }
  return '';
}

/**
 * The box of a party: the lines under its label, up to the next box. The tax id may be in those
 * lines or beside them ("Shipper    VAT IT01234567890").
 */
function leerParte(filas: Fila[], rol: keyof typeof PARTES): ParteLeida | undefined {
  const local = rol !== 'embarcador';
  for (let i = 0; i < filas.length; i++) {
    for (const etiqueta of filas[i]) {
      const rotulo = sinNumero(etiqueta.texto);
      const m = PARTES[rol].exec(rotulo);
      const resto = m ? rotulo.slice(m[0].length) : '';
      if (!m || !TRAS_ETIQUETA.test(resto)) continue;

      const lineas: { texto: string; crudo: string }[] = [];
      const alLado: string[] = [];
      const vecinas = (fila: Fila, x: number) => fila.filter((c) => c.x > x && c.x - etiqueta.x < 200);
      // "CONSIGNEE: ACME SRL", in one cell or in two.
      const enLinea = /^\s*:\s*(.*)$/.exec(resto);
      if (enLinea?.[1]) lineas.push({ texto: enLinea[1], crudo: etiqueta.crudo.slice(-enLinea[1].length) });
      else if (enLinea) lineas.push(...vecinas(filas[i], etiqueta.x).slice(0, 1).filter((c) => !esEtiqueta(c.texto)));
      else alLado.push(...vecinas(filas[i], etiqueta.x).map((c) => c.texto));

      for (const fila of filas.slice(i + 1, i + 18)) {
        if (fila[0].pagina !== etiqueta.pagina || fila[0].y - etiqueta.y > 130) break;
        const celda = fila.find((c) => c.x < etiqueta.x2 && c.x2 > etiqueta.x - 8);
        if (celda && FIN_DE_PARTE.test(sinNumero(celda.texto))) break;
        if (celda && !LETRA_CHICA.test(celda.texto)) lineas.push(celda);
        alLado.push(...vecinas(fila, celda?.x ?? etiqueta.x).map((c) => c.texto));
      }

      const orden = lineas.length ? A_LA_ORDEN.exec(lineas[0].texto) : null;
      if (orden) {
        const deQuien = lineas[0].texto.slice(orden[0].length);
        if (deQuien) lineas[0] = { texto: deQuien, crudo: lineas[0].crudo.slice(-deQuien.length) };
        else if (/\b(?:OF|DE)\b[\s:]*$/.test(orden[0])) lineas.shift();
        else continue;
        // To the order of the shipper or of a bank: the box does not say who receives the goods.
        if (!lineas.length || /^(?:THE )?SHIPPER\b|\b(?:BANK|BANCO|BANQUE)\b/.test(lineas[0].texto)) continue;
      }
      if (!lineas.length || !/[A-Z].*[A-Z]/.test(lineas[0].texto)) continue;
      let nombre = lineas[0].crudo;
      if (lineas[1] && SIGUE_EL_NOMBRE.test(lineas[1].texto)) nombre += ` ${lineas[1].crudo}`;
      const direccion = lineas.slice(1).map((l) => l.texto);
      const texto = [...lineas.map((l) => l.texto), ...alLado].join(' ');
      return {
        nombre: nombre.replace(/[\s,;:]+$/, ''), documento: '', pais: paisDe(direccion),
        ...(local ? documentoLocal(texto) : documentoExterior(texto)),
      };
    }
  }
  return undefined;
}

/* ---- port and weight ---- */

const PUERTO = {
  descarga: /\bPORT OF (?:DISCHARGE|UNLOADING)|\bDISCHARGE PORT|\bPOD\b|\bPUERTO DE (?:DESCARGA|DESTINO)|\bAIRPORT OF DESTINATION|\bAEROPUERTO DE DESTINO/,
  carga: /\bPORT OF LOADING|\bLOADING PORT|\bPOL\b|\bPUERTO DE (?:CARGA|EMBARQUE)|\bAIRPORT OF DEPARTURE|\bAEROPUERTO DE (?:SALIDA|ORIGEN)/,
};
/** CMA CGM prints the port to the left of its label. A foreign port is an answer too: do not look past it. */
const CASILLA_PUERTO = { holgura: 12, soloLaPrimera: true };
const palabras = (s: string) => limpiar(s).split(/[^A-Z0-9]+/).filter(Boolean);
const GENERICAS = new Set(['PORT', 'PUERTO', 'SAN', 'SANTO', 'LA', 'LOS', 'EL', 'DE', 'DEL', 'APT', 'AEROP', 'AEROPUERTO']);

/** A Dominican port, matched on whole words: "CAUCEDO, DOMINICAN REPUBLIC", "HAINA", "DOCAU". */
function leerPuerto(t: string): string | undefined {
  for (const trozo of t.replace(/\([^)]*\)|\*+/g, ' ').split(/[,;/]| - /)) {
    const p = trozo.trim() ? findPuerto(trozo) : undefined;
    if (!p) continue;
    const [leidas, propias] = [palabras(trozo), palabras(p.nombre)];
    const contiene = (a: string[], b: string[]) => b.every((x) => a.includes(x));
    if (p.codigo === trozo.trim() || (leidas.some((x) => !GENERICAS.has(x)) && (contiene(leidas, propias) || contiene(propias, leidas)))) return p.nombre;
  }
  return undefined;
}

const CABECERA_BRUTO = /\bGROSS (?:CARGO )?W(?:EIGHT|EIGTH|GT|T)\b|\bPESO BRUTO\b/;
const SOLO_LIBRAS = (t: string) => /\b(?:LBS?|POUNDS|LIBRAS)\b/.test(t) && !/\bK(?:GS?|ILOS?|GM)\b/.test(t);
const EN_KILOS = /(\d[\d.,]*)\s*(?:KGS?|KGM|KILOS?|KILOGRAMOS?)\b/g;
/** What comes right before a weight that is not the gross one. */
const OTRO_PESO = /\b(?:NET|NETO|TARE|TARA|VGM)\b[\s.:]*(?:(?:WEIGHT|WT|W|PESO)\b[\s.:]*)?$/;
/** No container weighs this much, so "980.500" on one is 980.5 kg and not 980 tonnes. */
const MAX_POR_CONTENEDOR = 60_000;

/** "26218.500", "1231,700" and "13,185.60" say which mark is the decimal one; "12,345" does not. */
function leerKilos(texto: string): PesoLeido | undefined {
  const t = texto.replace(/[.,]+$/, '');
  const marcas = t.match(/[.,]/g) ?? [];
  const decimal = marcas.at(-1);
  const [entero, fraccion] = decimal ? [t.slice(0, t.lastIndexOf(decimal)), t.slice(t.lastIndexOf(decimal) + 1)] : [t, ''];
  const miles = Number(t.replace(/[.,]/g, ''));
  const conDecimales = Number(`${entero.replace(/[.,]/g, '')}.${fraccion || 0}`);
  let [kg, dudoso] = [conDecimales, false];
  if (marcas.length > 1 && new Set(marcas).size === 1) kg = miles;
  else if (marcas.length === 1 && fraccion.length === 3 && entero.length <= 3 && Number(entero) > 0 && miles <= MAX_POR_CONTENEDOR) [kg, dudoso] = [miles, true];
  return kg > 0 && Number.isFinite(kg) ? { kg, dudoso } : undefined;
}

/** The gross weight written with its unit in a row. */
function kilosEnFila(fila: Fila): PesoLeido | undefined {
  const texto = textoFila(fila);
  for (const m of texto.matchAll(EN_KILOS)) {
    if (!OTRO_PESO.test(texto.slice(0, m.index))) return leerKilos(m[1]);
  }
  return undefined;
}

/**
 * The gross weight of the shipment: each container's, added up. It is in the container's row
 * ("18618.600 KGS") or in the column headed "Gross weight", there or a few rows below.
 */
function leerPesoBruto(filas: Fila[]): PesoLeido | undefined {
  const numeros = filas.map((f) => [...new Set([...textoFila(f).matchAll(new RegExp(NUMERO_CONTENEDOR.source, 'g'))].map((m) => m[1] + m[2] + m[3]).filter(contenedorValido))]);
  const cabeceras = filas.map((f) => f.find((c) => CABECERA_BRUTO.test(c.texto) && !SOLO_LIBRAS(c.texto)));
  const enColumna = (i: number): PesoLeido | undefined => {
    const pagina = filas[i][0].pagina;
    const cabecera = cabeceras.slice(0, i).findLast((c) => c?.pagina === pagina);
    const celda = cabecera && filas[i].find((c) => c.x < cabecera.x2 + 4 && c.x2 > cabecera.x - 4 && /^\d[\d.,]*(?: ?KGS?)?$/.test(c.texto));
    return celda ? leerKilos(celda.texto.replace(/[^\d.,]/g, '')) : undefined;
  };

  const porContenedor = new Map<string, PesoLeido>();
  filas.forEach((fila, i) => {
    const [numero] = numeros[i];
    if (numeros[i].length !== 1 || porContenedor.has(numero)) return;
    let peso = enColumna(i) ?? kilosEnFila(fila);
    for (let k = i + 1; !peso && k < filas.length; k++) {
      const otra = filas[k][0];
      if (otra.pagina !== fila[0].pagina || otra.y - fila[0].y > 150 || numeros[k].some((n) => n !== numero) || /^(?:GRAND )?TOTAL\b/.test(otra.texto)) break;
      peso = enColumna(k);
    }
    if (peso) porContenedor.set(numero, peso);
  });

  const total = filas.filter((f) => /^(?:GRAND )?TOTAL\b/.test(f[0].texto)).map(kilosEnFila).find(Boolean);
  const contenedores = new Set(numeros.flat()).size;
  if (contenedores && porContenedor.size === contenedores) {
    const pesos = [...porContenedor.values()];
    const kg = Math.round(pesos.reduce((s, p) => s + p.kg, 0) * 1000) / 1000;
    return { kg, dudoso: pesos.some((p) => p.dudoso) || (total !== undefined && Math.abs(total.kg - kg) > 1) };
  }
  if (total) return total;
  const suelto = valorDe(filas, CABECERA_BRUTO, (t) => {
    const n = /^(?:\(?KGS?\)?[\s:.]*)?(\d[\d.,]*)(?!\s*(?:LBS?|POUNDS|[\d/-]))/.exec(t);
    return n ? leerKilos(n[1]) : undefined;
  });
  return suelto && { ...suelto, dudoso: suelto.dudoso || contenedores > 1 };
}

/* ------------------------------------------------------------------ */

export function leerEmbarque(fragmentos: FragmentoPdf[]): LecturaEmbarque {
  const filas = enFilas(fragmentos);
  const texto = filas.map(textoFila).join('\n');
  const contenedores = leerContenedores(filas);
  const naviera = transportista(filas);
  const aereo = /\bAIR ?WAYBILL\b|\bM?AWB\b|\bGUIA AEREA\b/.test(texto);
  const maritimo = contenedores.length > 0 || /\bBILL OF LADING\b|\bVESSEL\b|\bBUQUE\b|\bB ?\/ ?L\b/.test(texto);
  const consignatario = leerParte(filas, 'consignatario');
  const notificado = leerParte(filas, 'notificado');
  // Often the same company in both boxes, with its RNC only in one.
  if (consignatario && notificado && !consignatario.documento && nombreBase(consignatario.nombre) === nombreBase(notificado.nombre)) {
    Object.assign(consignatario, { documento: notificado.documento, tipoDocumento: notificado.tipoDocumento });
  }
  // "ARRIVAL DATE" in a box that says "ESTIMATED" is an ETA, not an arrival.
  const sinEstimadas = filas.map((f) => f.filter((c) => !/ESTIMA|EXPECTED|\bE\.?T\.?A\b/.test(c.texto))).filter((f) => f.length);
  return {
    docEmbarque: valorDe(filas, ETIQUETAS.docEmbarque, leerDocumento) ?? numeroJuntoAlTitulo(filas),
    embarcador: leerParte(filas, 'embarcador'),
    consignatario,
    notificado,
    puertoDescarga: valorDe(filas, PUERTO.descarga, leerPuerto, CASILLA_PUERTO),
    puertoCarga: valorDe(filas, PUERTO.carga, leerPuerto, CASILLA_PUERTO),
    paisCarga: valorDe(filas, PUERTO.carga, paisDePuerto, CASILLA_PUERTO),
    paisDescarga: valorDe(filas, PUERTO.descarga, paisDePuerto, CASILLA_PUERTO),
    pesoBruto: leerPesoBruto(filas),
    transportistaNombre: naviera?.nombre,
    transportistaPorBuque: naviera?.porBuque || undefined,
    transporteNacionalidad: valorDe(filas, ETIQUETAS.bandera, (t) => findCountryByName(t)?.codigo),
    medioTransporte: aereo && !contenedores.length ? 'AEREO' : maritimo ? 'MARITIMO' : undefined,
    noViaje: valorDe(filas, ETIQUETAS.noViaje, leerViaje),
    manifiestoNo: valorDe(filas, ETIQUETAS.manifiestoNo, leerNumero),
    // SIGA's own format: 26199501040800966-0257-001.
    cargoControlNo: /\b\d{14,20}-\d{4}-\d{3}\b/.exec(texto)?.[0],
    eta: valorDe(filas, ETIQUETAS.eta, leerFecha),
    fechaLlegadaReal: valorDe(sinEstimadas, ETIQUETAS.fechaLlegadaReal, leerFecha),
    contenedores,
  };
}
