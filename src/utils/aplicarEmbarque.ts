import type { Cliente, EntidadAduanal, ExpedienteFormData, Suplidor, SuplidorMaestro } from '../types';
import { PAIS_RD } from '../data/catalogos';
import { findCountryByCode, findCountryByName } from '../data/countries';
import type { ContenedorLeido, LecturaEmbarque, ParteLeida } from './lectorEmbarque';
import { conDerivados } from './derivados';
import { clienteToEntidad, nombreBase, normalizeDocumento, rncValido } from './documento';
import { maestroToSuplidor } from './suplidores';

/** What a shipping document would change on an expediente, for the user to accept or not. */
export type CampoPdf =
  | 'docEmbarque' | 'importador' | 'suplidor' | 'puertoEntrada' | 'paisProcedencia' | 'pesoBrutoKg' | 'eta' | 'fechaLlegadaReal'
  | 'transportistaNombre' | 'transporteNacionalidad' | 'medioTransporte' | 'noViaje' | 'manifiestoNo' | 'cargoControlNo';

/**
 * Why a proposal needs a look: day and month could be swapped, the line was read off the vessel's
 * name, the weight could be read two ways, or the party is not the registered one it looks like:
 * unknown to Relacionados, there under another RNC, or taken from the notify party's box.
 */
export type Duda = 'fecha' | 'buque' | 'peso' | 'noRegistrado' | 'otroDocumento' | 'notificado';

export interface Propuesta {
  campo: CampoPdf;
  /** As text; the parties also come whole, in `importador` and `suplidor`. */
  actual: string;
  nuevo: string;
  importador?: EntidadAduanal;
  suplidor?: Suplidor;
  duda?: Duda;
  /** With `otroDocumento`, the number Relacionados has. */
  documentoRegistrado?: string;
  /** Ticked from the start: it fills an empty field and there is no doubt about it. */
  marcada: boolean;
}

export interface Relacionados {
  clientes: Cliente[];
  suplidores: SuplidorMaestro[];
}

const igual = (a: string, b: string) => a.replace(/[^A-Z0-9]/gi, '').toUpperCase() === b.replace(/[^A-Z0-9]/gi, '').toUpperCase();
const mismoNombre = (a: string, b: string) => Boolean(nombreBase(a)) && nombreBase(a) === nombreBase(b);
const enTexto = (p: { nombre: string; codigo: string }) => [p.nombre, p.codigo].filter(Boolean).join(' · ');

/** The registered party with that name, unless two share it. */
function porNombre<T extends { nombre: string }>(nombre: string, lista: T[]): T | undefined {
  const mismos = lista.filter((x) => mismoNombre(x.nombre, nombre));
  return mismos.length === 1 ? mismos[0] : mismos.find((x) => igual(x.nombre, nombre));
}

type ClientePropuesto = Pick<Propuesta, 'duda' | 'documentoRegistrado'> & { entidad: EntidadAduanal; seguro: boolean };

/**
 * The brokerage's client on the document: the consignee of an import, the shipper of an export.
 * A registered one is used as Relacionados has it, matched by RNC or, when the document has no
 * (valid) RNC, by name. On a master BL the consignee may be a forwarder or a bank, and the client
 * the notify party: it is taken when it is the one registered, or the only one named.
 */
function clienteDe(f: ExpedienteFormData, l: LecturaEmbarque, clientes: Cliente[]): ClientePropuesto | undefined {
  const partes = (f.tipoExpediente === 'exportacion' ? [l.embarcador] : [l.consignatario, l.notificado]).filter((p) => p !== undefined);
  if (!partes.length) return undefined;
  const registrado = (p: ParteLeida) =>
    clientes.find((c) => p.documento && normalizeDocumento(c.documento) === normalizeDocumento(p.documento))
    ?? (rncValido(p.documento) ? undefined : porNombre(p.nombre, clientes));
  const parte = partes.find(registrado) ?? partes[0];
  const cliente = registrado(parte);
  const notificado = parte === l.notificado;
  if (cliente) return { entidad: clienteToEntidad(cliente), duda: notificado ? 'notificado' : undefined, seguro: true };

  const entidad = { codigo: parte.documento, nombre: parte.nombre, tipoDocumento: parte.tipoDocumento ?? 'RNC', paisDocumento: PAIS_RD } as const;
  const homonimo = porNombre(parte.nombre, clientes);
  // Both numbers could be real: only the user can say which. If the registered one is not an RNC at all, the document's stands.
  if (homonimo) return { entidad, duda: 'otroDocumento', documentoRegistrado: homonimo.documento, seguro: !rncValido(homonimo.documento) };
  return { entidad, duda: notificado ? 'notificado' : 'noRegistrado', seguro: !notificado };
}

/** The shipper, as Relacionados has it when it is there (by tax id, with or without the country's letters, or by name). */
function suplidorDe(p: ParteLeida, maestro: SuplidorMaestro[]): { suplidor: Suplidor; registrado: boolean } {
  const numero = (d: string) => normalizeDocumento(d).replace(/^[A-Z]{2}(?=\d)/, '');
  const hit = maestro.find((m) => p.documento && numero(m.documento) === numero(p.documento)) ?? porNombre(p.nombre, maestro);
  return hit
    ? { suplidor: maestroToSuplidor(hit), registrado: true }
    : { suplidor: { codigo: p.documento, nombre: p.nombre, nacionalidad: p.pais, tipoDocumento: 'TID' }, registrado: false };
}

/** Only what differs from the expediente; a field that already says something starts unticked. */
export function proponerCampos(f: ExpedienteFormData, l: LecturaEmbarque, { clientes, suplidores }: Relacionados): Propuesta[] {
  const { declaracion: d, informacionAdicional: ia } = f;
  const expo = f.tipoExpediente === 'exportacion';
  const out: Propuesta[] = [];
  const agregar = (campo: CampoPdf, actual: string, nuevo: string | undefined, duda?: Duda) => {
    if (nuevo && !igual(actual, nuevo)) out.push({ campo, actual, nuevo, duda, marcada: !actual && !duda });
  };
  agregar('docEmbarque', d.docEmbarque, l.docEmbarque);

  const cliente = clienteDe(f, l, clientes);
  if (cliente) {
    const { entidad, duda, documentoRegistrado, seguro } = cliente;
    const { codigo, nombre } = f.importador;
    const yaEsta = entidad.codigo ? normalizeDocumento(codigo) === normalizeDocumento(entidad.codigo) : mismoNombre(nombre, entidad.nombre);
    if (!yaEsta) {
      // The same name still without its number is a field to fill, not one to overwrite.
      const vacio = !codigo.trim() && (!nombre.trim() || mismoNombre(nombre, entidad.nombre));
      out.push({ campo: 'importador', actual: enTexto(f.importador), nuevo: enTexto(entidad), importador: entidad, duda, documentoRegistrado, marcada: vacio && seguro });
    }
  }
  if (!expo && l.embarcador) {
    const { suplidor, registrado } = suplidorDe(l.embarcador, suplidores);
    const yaEsta = f.suplidores.some((s) => mismoNombre(s.nombre, suplidor.nombre) || (s.codigo && normalizeDocumento(s.codigo) === normalizeDocumento(suplidor.codigo)));
    if (!yaEsta) {
      out.push({
        campo: 'suplidor', actual: f.suplidores.map((s) => s.nombre).join(', '), nuevo: [enTexto(suplidor), suplidor.nacionalidad].filter(Boolean).join(' · '),
        suplidor, duda: registrado ? undefined : 'noRegistrado', marcada: f.suplidores.length === 0,
      });
    }
  }
  agregar('puertoEntrada', d.puertoEntrada, expo ? l.puertoCarga : l.puertoDescarga);
  // Where an import was loaded, or where an export is going: the same field of the declaration.
  const pais = expo ? l.paisDescarga : l.paisCarga;
  if (pais && pais !== PAIS_RD && pais !== d.paisProcedenciaCodigo) agregar('paisProcedencia', d.paisProcedenciaNombre, findCountryByCode(pais)?.nombre);
  const { pesoBrutoKg } = f.pesoMercancia;
  if (l.pesoBruto && Math.abs(l.pesoBruto.kg - pesoBrutoKg) >= 0.005) {
    out.push({
      campo: 'pesoBrutoKg', actual: pesoBrutoKg ? String(pesoBrutoKg) : '', nuevo: String(l.pesoBruto.kg),
      duda: l.pesoBruto.dudoso ? 'peso' : undefined, marcada: !pesoBrutoKg && !l.pesoBruto.dudoso,
    });
  }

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

export function aplicarEmbarque(
  f: ExpedienteFormData, campos: Pick<Propuesta, 'campo' | 'nuevo' | 'importador' | 'suplidor'>[], contenedores: ContenedorLeido[],
): ExpedienteFormData {
  const declaracion = { ...f.declaracion };
  const informacionAdicional = { ...f.informacionAdicional };
  let { importador, consignatario, suplidores, pesoMercancia } = f;
  for (const { campo, nuevo, ...parte } of campos) {
    if (campo === 'importador') {
      if (!parte.importador) continue;
      // The consignatario follows the importador until somebody makes it a different party.
      if (consignatario.codigo === importador.codigo && consignatario.nombre === importador.nombre) consignatario = { ...parte.importador };
      importador = parte.importador;
    } else if (campo === 'suplidor') {
      if (parte.suplidor) suplidores = [...suplidores, parte.suplidor];
    } else if (campo === 'pesoBrutoKg') pesoMercancia = { ...pesoMercancia, pesoBrutoKg: Number(nuevo) };
    else if (campo === 'paisProcedencia') Object.assign(declaracion, { paisProcedenciaCodigo: findCountryByName(nuevo)?.codigo ?? '', paisProcedenciaNombre: nuevo });
    else if (campo === 'docEmbarque' || campo === 'puertoEntrada') declaracion[campo] = nuevo;
    else if (campo === 'eta') { declaracion.eta = nuevo; declaracion.etaPendiente = false; }
    else informacionAdicional[campo] = nuevo;
  }
  const completados = f.contenedores.map((c) => {
    const leido = contenedores.find((x) => igual(x.numero, c.numero));
    return leido ? { ...c, tipo: c.tipo || leido.tipo, sello1: c.sello1 || leido.sello1, sello2: c.sello2 || leido.sello2 } : c;
  });
  const nuevos = contenedores.filter((c) => !enExpediente(f, c.numero)).map((c) => ({ id: crypto.randomUUID(), ...c }));
  return conDerivados({
    ...f, declaracion, informacionAdicional, importador, consignatario, suplidores, pesoMercancia, contenedores: [...completados, ...nuevos],
  });
}
