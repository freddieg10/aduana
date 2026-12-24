import type { Expediente, TipoExpediente } from '../types';
import { fmtDate } from './date';
import { findCountryByCode } from '../data/countries';
import { AGENTE_ADUANAL_DEFAULT, findAcuerdo } from '../data/catalogos';

/**
 * The hoja de registro: the summary sheet the brokerage files with the declaration. Our own
 * layout, until the brokerage's real template arrives. It carries no renglones (Freddie,
 * 2026-12-17) and is delivered as a PDF (`hojaRegistroPdf.ts`); this module only decides what
 * the sheet says, so the content is testable without drawing anything.
 */
export type Campo = [etiqueta: string, valor: string];

export type SeccionHoja =
  /** Label/value pairs laid out in side-by-side columns. */
  | { tipo: 'campos'; titulo: string; columnas: Campo[][] }
  | { tipo: 'tabla'; titulo: string; encabezados: string[]; filas: string[][]; vacia: string }
  | { tipo: 'texto'; titulo: string; texto: string };

export interface HojaRegistro {
  titulo: string;
  subtitulo: string;
  agente: string;
  agenteDocumento: string;
  generada: string;
  secciones: SeccionHoja[];
  firmas: string[];
  /** The expediente's Observación SIGA, printed at the foot of every page. */
  pie: string;
  nombreArchivo: string;
}

const NOMBRE_TIPO: Record<TipoExpediente, string> = { importacion: 'Importación', exportacion: 'Exportación', preliquidacion: 'Pre-liquidación' };
const money = (n: number) => n.toLocaleString('es-DO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fecha = (v: string) => (v ? fmtDate(v) : '');

export function hojaRegistro(e: Expediente, now = new Date()): HojaRegistro {
  const d = e.declaracion;
  const ia = e.informacionAdicional;
  const pais = (codigo: string) => findCountryByCode(codigo)?.nombre ?? codigo;
  const acuerdo = findAcuerdo(e.regimenAduanero.acuerdo);
  const parte = (p: { tipoDocumento?: string; codigo: string; nombre: string }) =>
    p.codigo || p.nombre ? `${p.tipoDocumento ?? 'RNC'} ${p.codigo} — ${p.nombre}` : '';

  const secciones: SeccionHoja[] = [
    {
      tipo: 'campos', titulo: 'Declaración', columnas: [
        [
          ['No. Declaración', d.noDeclaracion],
          ['Fecha de declaración', fecha(ia.fechaDeclaracion)],
          ['Recepción de documentos', fecha(ia.fechaRecepcionDocumentos)],
          ['Tipo de despacho', d.tipoDespacho],
          ['Administración', d.administracionNombre ? `${d.administracionNombre} (${d.administracionCodigo})` : d.administracionCodigo],
          ['Régimen', e.regimenAduanero.codigo ? `${e.regimenAduanero.codigo} — ${e.regimenAduanero.nombre}` : ''],
          ['Acuerdo', acuerdo ? `${acuerdo.codigo} — ${acuerdo.nombre}` : ''],
        ],
        [
          ['Doc. de embarque', d.docEmbarque],
          ['Manifiesto', ia.manifiestoNo],
          ['Puerto de entrada', d.puertoEntrada],
          ['País de procedencia', d.paisProcedenciaNombre ? `${d.paisProcedenciaNombre} (${d.paisProcedenciaCodigo})` : d.paisProcedenciaCodigo],
          ['ETA', d.etaPendiente ? 'Pendiente' : fecha(d.eta)],
          ['Llegada real', fecha(ia.fechaLlegadaReal)],
          ['Factura comercial', d.facturaComercialNo],
        ],
      ],
    },
    {
      tipo: 'campos', titulo: 'Partes', columnas: [
        [
          ['Importador', parte(e.importador)],
          ['Consignatario', parte(e.consignatario)],
          ...(e.compradorExportacion.nombre ? [['Comprador', `${e.compradorExportacion.codigo} — ${e.compradorExportacion.nombre}`] as Campo] : []),
        ],
        [
          ['Transportista', ia.transportistaNombre || ia.transportistaCodigo],
          ['Nacionalidad transporte', pais(ia.transporteNacionalidad)],
          ['Medio de transporte', ia.medioTransporte],
          ['No. viaje / vuelo', ia.noViaje],
          ['Cargo control', ia.cargoControlNo],
          ['Depósito destino', d.depositoDestino],
        ],
      ],
    },
    {
      tipo: 'tabla', titulo: 'Suplidores', encabezados: ['Documento', 'Nombre', 'Nacionalidad'],
      filas: e.suplidores.map((s) => [`${s.tipoDocumento ?? 'TID'} ${s.codigo}`, s.nombre, s.nacionalidad]),
      vacia: 'Sin suplidores registrados.',
    },
    {
      tipo: 'tabla', titulo: 'Contenedores', encabezados: ['Tipo', 'No. Contenedor', 'Sello 1', 'Sello 2'],
      filas: e.contenedores.map((c) => [c.tipo, c.numero, c.sello1, c.sello2]),
      vacia: 'Sin contenedores registrados.',
    },
    {
      tipo: 'campos', titulo: 'Valores', columnas: [
        [['Tasa de cambio', money(e.valores.tasaCambio)], ['Valor FOB total', money(e.valores.valorFobTotal)], ['Seguro', money(e.valores.seguro)]],
        [['Flete', money(e.valores.flete)], ['Otros', money(e.valores.otros)], ['Valor CIF total', money(e.valores.valorCifTotal)]],
        [['Peso bruto (KG)', money(e.pesoMercancia.pesoBrutoKg)], ['Peso neto (KG)', money(e.pesoMercancia.pesoNetoKg)], ['Digitador / Gestor', `${e.digitador || '—'} / ${e.gestor || '—'}`]],
      ],
    },
  ];
  if (ia.notasHojaRegistro.trim()) secciones.push({ tipo: 'texto', titulo: 'Notas', texto: ia.notasHojaRegistro.trim() });

  return {
    titulo: 'Hoja de Registro',
    subtitulo: `${NOMBRE_TIPO[e.tipoExpediente]} · ${e.reference}`,
    agente: e.agenteAduanal.nombre || AGENTE_ADUANAL_DEFAULT.nombre,
    agenteDocumento: `Agente aduanal ${e.agenteAduanal.tipoDocumento ?? 'RNC'} ${e.agenteAduanal.codigo}`,
    generada: `Generada ${fmtDate(now)}`,
    secciones,
    firmas: ['Preparado por', 'Revisado por', 'Recibido por'],
    pie: d.observacionSiga,
    nombreArchivo: `HojaRegistro_${(d.noDeclaracion || d.docEmbarque || e.reference).replace(/[^\w-]+/g, '_')}.pdf`,
  };
}
