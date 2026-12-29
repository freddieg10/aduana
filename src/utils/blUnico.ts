import type { Expediente, Partida } from '../types';
import type { NewExpediente } from '../store/expedientesStore';
import { nombreBase, normalizeDocumento } from './documento';

/**
 * A BL number identifies one shipment, so two expedientes never share it (Samuel, 2026-12-29).
 * Compared without spaces, dashes or case: "wh 26070084-a" is WH26070084A.
 */
export const claveBl = (bl: string) => bl.replace(/[^A-Z0-9]/gi, '').toUpperCase();

/** What people type while the number has not arrived ("FALTA BL") is no number: any count of expedientes may carry it. */
export const esNumeroDeBl = (bl: string) => /\d/.test(bl);

/** The expediente that already uses this BL, other than the one being edited. */
export function expedienteConBl<T extends Pick<Expediente, 'id' | 'declaracion'>>(bl: string, expedientes: T[], exceptoId?: string): T | undefined {
  const clave = claveBl(bl);
  return esNumeroDeBl(clave) ? expedientes.find((e) => e.id !== exceptoId && claveBl(e.declaracion.docEmbarque) === clave) : undefined;
}

const huella = (p: Partida) =>
  [p.codigoPartida, p.codigoProducto, p.descripcion, p.cantidad, p.valorFob.toFixed(2), p.facturaDva].map((v) => String(v).toUpperCase().replace(/\s+/g, ' ').trim()).join('|');

/** How many of the new renglones look already entered: importing the same sheet twice doubles them. */
export function renglonesRepetidos(actuales: Partida[], nuevos: Partida[]): number {
  const quedan = new Map<string, number>();
  for (const p of actuales) quedan.set(huella(p), (quedan.get(huella(p)) ?? 0) + 1);
  return nuevos.filter((p) => {
    const n = quedan.get(huella(p)) ?? 0;
    if (n) quedan.set(huella(p), n - 1);
    return n > 0;
  }).length;
}

/** What an imported sheet adds to an expediente that exists: its renglones and what they bring; the header stays as it is. */
export function sumarAExpediente(actual: Expediente, nuevo: NewExpediente): Pick<Expediente, 'partidas' | 'suplidores' | 'contenedores' | 'documentos'> {
  const mismoSuplidor = (a: { codigo: string; nombre: string }, b: { codigo: string; nombre: string }) =>
    (Boolean(normalizeDocumento(a.codigo)) && normalizeDocumento(a.codigo) === normalizeDocumento(b.codigo)) || nombreBase(a.nombre) === nombreBase(b.nombre);
  return {
    partidas: [...actual.partidas, ...nuevo.partidas],
    suplidores: [...actual.suplidores, ...nuevo.suplidores.filter((s) => !actual.suplidores.some((x) => mismoSuplidor(x, s)))],
    contenedores: [...actual.contenedores, ...nuevo.contenedores.filter((c) => !actual.contenedores.some((x) => claveBl(x.numero) === claveBl(c.numero)))],
    documentos: [...actual.documentos, ...nuevo.documentos.filter((d) => !actual.documentos.some((x) => claveBl(x.numeroFactura) === claveBl(d.numeroFactura)))],
  };
}

export interface PlanImportacion {
  crear: NewExpediente[];
  /** Their BL is on an expediente already: the renglones are added to it. */
  sumar: { expediente: Expediente; nuevo: NewExpediente; repetidos: number }[];
}

export function planImportacion(pendientes: NewExpediente[], expedientes: Expediente[]): PlanImportacion {
  const plan: PlanImportacion = { crear: [], sumar: [] };
  for (const nuevo of pendientes) {
    const expediente = expedienteConBl(nuevo.declaracion.docEmbarque, expedientes);
    if (expediente) plan.sumar.push({ expediente, nuevo, repetidos: renglonesRepetidos(expediente.partidas, nuevo.partidas) });
    else plan.crear.push(nuevo);
  }
  return plan;
}
