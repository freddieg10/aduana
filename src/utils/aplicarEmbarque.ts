import type { ExpedienteFormData } from '../types';
import type { ContenedorLeido, LecturaEmbarque } from './lectorEmbarque';
import { conDerivados } from './derivados';

/** What a shipping document would change on an expediente, for the user to accept or not. */
export type CampoPdf =
  | 'docEmbarque' | 'eta' | 'fechaLlegadaReal' | 'transportistaNombre' | 'transporteNacionalidad'
  | 'medioTransporte' | 'noViaje' | 'manifiestoNo' | 'cargoControlNo';

export interface Propuesta {
  campo: CampoPdf;
  actual: string;
  nuevo: string;
  /** Why it needs a look: day and month could be swapped, or the line was read off the vessel's name. */
  duda?: 'fecha' | 'buque';
  /** Ticked from the start: it fills an empty field and there is no doubt about it. */
  marcada: boolean;
}

const igual = (a: string, b: string) => a.replace(/[^A-Z0-9]/gi, '').toUpperCase() === b.replace(/[^A-Z0-9]/gi, '').toUpperCase();

/** Only what differs from the expediente; a field that already says something starts unticked. */
export function proponerCampos(f: ExpedienteFormData, l: LecturaEmbarque): Propuesta[] {
  const { declaracion: d, informacionAdicional: ia } = f;
  const out: Propuesta[] = [];
  const agregar = (campo: CampoPdf, actual: string, nuevo: string | undefined, duda?: Propuesta['duda']) => {
    if (nuevo && !igual(actual, nuevo)) out.push({ campo, actual, nuevo, duda, marcada: !actual && !duda });
  };
  agregar('docEmbarque', d.docEmbarque, l.docEmbarque);
  // With an actual arrival the ETA is a copy of it and cannot be changed on its own.
  if (!ia.fechaLlegadaReal) agregar('eta', d.eta, l.eta?.fecha, l.eta?.ambigua ? 'fecha' : undefined);
  agregar('fechaLlegadaReal', ia.fechaLlegadaReal, l.fechaLlegadaReal?.fecha, l.fechaLlegadaReal?.ambigua ? 'fecha' : undefined);
  agregar('transportistaNombre', ia.transportistaNombre, l.transportistaNombre, l.transportistaPorBuque ? 'buque' : undefined);
  for (const campo of ['transporteNacionalidad', 'medioTransporte', 'noViaje', 'manifiestoNo', 'cargoControlNo'] as const) {
    agregar(campo, ia[campo], l[campo]);
  }
  return out;
}

const enExpediente = (f: ExpedienteFormData, numero: string) => f.contenedores.find((c) => igual(c.numero, numero));

/** Containers the expediente lacks, or has without a type or seals the document gives. */
export const proponerContenedores = (f: ExpedienteFormData, l: LecturaEmbarque): ContenedorLeido[] =>
  l.contenedores.filter((c) => {
    const ya = enExpediente(f, c.numero);
    return !ya || (!ya.tipo && c.tipo) || (!ya.sello1 && c.sello1) || (!ya.sello2 && c.sello2);
  });

/** The document is about another shipment than the one on the expediente. */
export const esOtroEmbarque = (f: ExpedienteFormData, l: LecturaEmbarque): boolean =>
  Boolean(l.docEmbarque && f.declaracion.docEmbarque.trim() && !igual(l.docEmbarque, f.declaracion.docEmbarque));

export function aplicarEmbarque(f: ExpedienteFormData, campos: Pick<Propuesta, 'campo' | 'nuevo'>[], contenedores: ContenedorLeido[]): ExpedienteFormData {
  const declaracion = { ...f.declaracion };
  const informacionAdicional = { ...f.informacionAdicional };
  for (const { campo, nuevo } of campos) {
    if (campo === 'docEmbarque') declaracion.docEmbarque = nuevo;
    else if (campo === 'eta') { declaracion.eta = nuevo; declaracion.etaPendiente = false; }
    else informacionAdicional[campo] = nuevo;
  }
  const completados = f.contenedores.map((c) => {
    const leido = contenedores.find((x) => igual(x.numero, c.numero));
    return leido ? { ...c, tipo: c.tipo || leido.tipo, sello1: c.sello1 || leido.sello1, sello2: c.sello2 || leido.sello2 } : c;
  });
  const nuevos = contenedores.filter((c) => !enExpediente(f, c.numero)).map((c) => ({ id: crypto.randomUUID(), ...c }));
  return conDerivados({ ...f, declaracion, informacionAdicional, contenedores: [...completados, ...nuevos] });
}
