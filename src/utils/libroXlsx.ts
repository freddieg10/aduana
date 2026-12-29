import { strToU8, zipSync } from 'fflate';

/**
 * A small writer of .xlsx files with what SheetJS's free version leaves out and the planilla base
 * needs: cell styles, Excel tables with calculated columns, and drop-down lists. Reading stays
 * with SheetJS.
 */

/** Text, number or yes/no; a formula carries the value it has when the file is opened. */
export type Celda = string | number | boolean | null | { formula: string; valor: string | number | boolean };

export interface ColumnaHoja {
  ancho: number;
  oculta?: boolean;
  /** Style of the cells below the header, also for the rows still to be written. */
  estilo?: string;
}

export interface TablaHoja {
  /** Unique in the workbook; formulas and lists name the table by it. */
  nombre: string;
  /** Left column (0-based) and headers; the table starts in row 1. */
  columna: number;
  titulos: string[];
  /** Rows under the header; Excel wants at least one. */
  filas: number;
  /** Title -> formula Excel puts in that column of every new row. */
  calculadas?: Record<string, string>;
}

export interface ListaHoja {
  /** Cells that offer the list, "B2" or "AA2:AA2000". */
  celdas: string;
  /** Defined name of the options. */
  opciones: string;
  titulo: string;
  mensaje: string;
}

export interface HojaXlsx {
  nombre: string;
  columnas: ColumnaHoja[];
  /** Rows from the first; `estilos` goes cell by cell and wins over the column's. */
  filas: { celdas: Celda[]; estilos?: (string | undefined)[]; alto?: number }[];
  tablas?: TablaHoja[];
  listas?: ListaHoja[];
  /** Colour of the tab, RRGGBB. */
  color?: string;
}

export interface EstiloCelda {
  negrita?: boolean;
  tamano?: number;
  /** RRGGBB. */
  color?: string;
  fondo?: string;
  horizontal?: 'center' | 'left' | 'right';
  /** Number format: "#,##0.00", "@"… */
  formato?: string;
  /** RRGGBB of a thin border all around. */
  borde?: string;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** 0 -> A, 26 -> AA. */
export const letraColumna = (i: number): string => (i >= 26 ? letraColumna(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26));

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const NS_R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const NS_P = 'http://schemas.openxmlformats.org/package/2006/relationships';
const TIPO = 'application/vnd.openxmlformats-officedocument.spreadsheetml';

function estilosXml(estilos: Record<string, EstiloCelda>): { xml: string; indice: Map<string, number> } {
  const fuentes = ['<font><sz val="11"/><name val="Calibri"/><family val="2"/></font>'];
  const fondos = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'];
  const bordes = ['<border><left/><right/><top/><bottom/><diagonal/></border>'];
  const formatos: string[] = [];
  const xfs = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'];
  const poner = (lista: string[], v: string) => { const i = lista.indexOf(v); return i >= 0 ? i : lista.push(v) - 1; };
  const indice = new Map<string, number>();
  for (const [nombre, e] of Object.entries(estilos)) {
    const fuente = poner(fuentes, `<font>${e.negrita ? '<b/>' : ''}<sz val="${e.tamano ?? 11}"/>${e.color ? `<color rgb="FF${e.color}"/>` : ''}<name val="Calibri"/><family val="2"/></font>`);
    const fondo = e.fondo ? poner(fondos, `<fill><patternFill patternType="solid"><fgColor rgb="FF${e.fondo}"/><bgColor indexed="64"/></patternFill></fill>`) : 0;
    const lado = (l: string) => `<${l} style="thin"><color rgb="FF${e.borde}"/></${l}>`;
    const borde = e.borde ? poner(bordes, `<border>${['left', 'right', 'top', 'bottom'].map(lado).join('')}<diagonal/></border>`) : 0;
    // 49 is Excel's own number for "@"; ours start at 164.
    const formato = !e.formato ? 0 : e.formato === '@' ? 49 : 164 + poner(formatos, e.formato);
    const alineacion = e.horizontal ? `<alignment horizontal="${e.horizontal}" vertical="center"/>` : '<alignment vertical="center"/>';
    indice.set(nombre, xfs.push(`<xf numFmtId="${formato}" fontId="${fuente}" fillId="${fondo}" borderId="${borde}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">${alineacion}</xf>`) - 1);
  }
  const lista = (tag: string, items: string[]) => `<${tag} count="${items.length}">${items.join('')}</${tag}>`;
  return {
    indice,
    xml: `${XML}<styleSheet xmlns="${NS}">${formatos.length ? lista('numFmts', formatos.map((f, i) => `<numFmt numFmtId="${164 + i}" formatCode="${esc(f)}"/>`)) : ''}`
      + `${lista('fonts', fuentes)}${lista('fills', fondos)}${lista('borders', bordes)}<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>`
      + `${lista('cellXfs', xfs)}<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
  };
}

function celdaXml(ref: string, v: Celda, s: number): string {
  const formula = v !== null && typeof v === 'object' ? `<f>${esc(v.formula)}</f>` : '';
  const valor = v !== null && typeof v === 'object' ? v.valor : v;
  const estilo = s ? ` s="${s}"` : '';
  if (valor === null) return s ? `<c r="${ref}"${estilo}/>` : '';
  if (typeof valor === 'number') return `<c r="${ref}"${estilo}>${formula}<v>${valor}</v></c>`;
  if (typeof valor === 'boolean') return `<c r="${ref}"${estilo} t="b">${formula}<v>${valor ? 1 : 0}</v></c>`;
  if (formula) return `<c r="${ref}"${estilo} t="str">${formula}<v>${esc(valor)}</v></c>`;
  return `<c r="${ref}"${estilo} t="inlineStr"><is><t xml:space="preserve">${esc(valor)}</t></is></c>`;
}

function hojaXml(h: HojaXlsx, indice: Map<string, number>, primera: boolean): string {
  const estilo = (n?: string) => (n ? indice.get(n) ?? 0 : 0);
  const filas = h.filas.map(({ celdas, estilos = [], alto }, r) => {
    const contenido = celdas.map((v, c) => celdaXml(`${letraColumna(c)}${r + 1}`, v, estilo(estilos[c] ?? (r > 0 ? h.columnas[c]?.estilo : undefined)))).join('');
    return `<row r="${r + 1}"${alto ? ` ht="${alto}" customHeight="1"` : ''}>${contenido}</row>`;
  }).join('');
  const ultima = `${letraColumna(Math.max(...h.filas.map((f) => f.celdas.length)) - 1)}${h.filas.length}`;
  const listas = (h.listas ?? []).map((l) =>
    // "warning" asks before taking something that is not on the list: a new supplier can still be typed.
    `<dataValidation type="list" errorStyle="warning" allowBlank="1" showInputMessage="1" showErrorMessage="1" errorTitle="${esc(l.titulo)}" error="${esc(l.mensaje)}" sqref="${l.celdas}"><formula1>${l.opciones}</formula1></dataValidation>`);
  const tablas = h.tablas ?? [];
  return `${XML}<worksheet xmlns="${NS}" xmlns:r="${NS_R}"><sheetPr>${h.color ? `<tabColor rgb="FF${h.color}"/>` : ''}</sheetPr><dimension ref="A1:${ultima}"/>`
    + `<sheetViews><sheetView showGridLines="${tablas.length ? 1 : 0}"${primera ? ' tabSelected="1"' : ''} workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A2" sqref="A2"/></sheetView></sheetViews>`
    + '<sheetFormatPr defaultRowHeight="15"/>'
    + `<cols>${h.columnas.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.ancho}" customWidth="1"${c.oculta ? ' hidden="1"' : ''}${estilo(c.estilo) ? ` style="${estilo(c.estilo)}"` : ''}/>`).join('')}</cols>`
    + `<sheetData>${filas}</sheetData>`
    + (listas.length ? `<dataValidations count="${listas.length}">${listas.join('')}</dataValidations>` : '')
    + '<pageMargins left="0.5" right="0.5" top="0.5" bottom="0.5" header="0.3" footer="0.3"/>'
    // Codes are kept as text on purpose, and a value typed over a calculated column is fine: no green corners.
    + (tablas.length ? `<ignoredErrors><ignoredError sqref="A1:${letraColumna(h.columnas.length - 1)}5000" numberStoredAsText="1" calculatedColumn="1"/></ignoredErrors>` : '')
    + (tablas.length ? `<tableParts count="${tablas.length}">${tablas.map((_, i) => `<tablePart r:id="rId${i + 1}"/>`).join('')}</tableParts>` : '')
    + '</worksheet>';
}

const refTabla = (t: TablaHoja) => `${letraColumna(t.columna)}1:${letraColumna(t.columna + t.titulos.length - 1)}${1 + Math.max(1, t.filas)}`;

const tablaXml = (t: TablaHoja, id: number) =>
  `${XML}<table xmlns="${NS}" id="${id}" name="${t.nombre}" displayName="${t.nombre}" ref="${refTabla(t)}" totalsRowShown="0"><autoFilter ref="${refTabla(t)}"/>`
  + `<tableColumns count="${t.titulos.length}">${t.titulos.map((titulo, i) => {
    const formula = t.calculadas?.[titulo];
    return `<tableColumn id="${i + 1}" name="${esc(titulo)}"${formula ? `><calculatedColumnFormula>${esc(formula)}</calculatedColumnFormula></tableColumn>` : '/>'}`;
  }).join('')}</tableColumns><tableStyleInfo name="TableStyleLight1" showFirstColumn="0" showLastColumn="0" showRowStripes="1" showColumnStripes="0"/></table>`;

const relaciones = (rels: { tipo: string; destino: string }[]) =>
  `${XML}<Relationships xmlns="${NS_P}">${rels.map((r, i) => `<Relationship Id="rId${i + 1}" Type="${NS_R}/${r.tipo}" Target="${r.destino}"/>`).join('')}</Relationships>`;

/** The workbook's bytes. `nombres` are its defined names: what the drop-down lists point to. */
export function escribirLibro(hojas: HojaXlsx[], estilos: Record<string, EstiloCelda>, nombres: Record<string, string> = {}): Uint8Array<ArrayBuffer> {
  const { xml: estilosTexto, indice } = estilosXml(estilos);
  const partes: Record<string, string> = {};
  const tipos: string[] = [];
  let tabla = 0;
  hojas.forEach((h, i) => {
    partes[`xl/worksheets/sheet${i + 1}.xml`] = hojaXml(h, indice, i === 0);
    tipos.push(`<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${TIPO}.worksheet+xml"/>`);
    if (!h.tablas?.length) return;
    partes[`xl/worksheets/_rels/sheet${i + 1}.xml.rels`] = relaciones(h.tablas.map((t) => {
      tabla += 1;
      partes[`xl/tables/table${tabla}.xml`] = tablaXml(t, tabla);
      tipos.push(`<Override PartName="/xl/tables/table${tabla}.xml" ContentType="${TIPO}.table+xml"/>`);
      return { tipo: 'table', destino: `../tables/table${tabla}.xml` };
    }));
  });
  partes['xl/styles.xml'] = estilosTexto;
  partes['xl/workbook.xml'] = `${XML}<workbook xmlns="${NS}" xmlns:r="${NS_R}"><bookViews><workbookView activeTab="0"/></bookViews><sheets>${hojas.map((h, i) => `<sheet name="${esc(h.nombre)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>`
    + `${Object.keys(nombres).length ? `<definedNames>${Object.entries(nombres).map(([n, v]) => `<definedName name="${n}">${esc(v)}</definedName>`).join('')}</definedNames>` : ''}</workbook>`;
  partes['xl/_rels/workbook.xml.rels'] = relaciones([...hojas.map((_, i) => ({ tipo: 'worksheet', destino: `worksheets/sheet${i + 1}.xml` })), { tipo: 'styles', destino: 'styles.xml' }]);
  partes['_rels/.rels'] = relaciones([{ tipo: 'officeDocument', destino: 'xl/workbook.xml' }]);
  partes['[Content_Types].xml'] = `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>`
    + `<Override PartName="/xl/workbook.xml" ContentType="${TIPO}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${TIPO}.styles+xml"/>${tipos.join('')}</Types>`;
  // Content types first, as Excel writes them.
  const orden = ['[Content_Types].xml', '_rels/.rels', ...Object.keys(partes).filter((p) => !p.startsWith('[') && !p.startsWith('_rels'))];
  return zipSync(Object.fromEntries(orden.map((p) => [p, strToU8(partes[p])])));
}
