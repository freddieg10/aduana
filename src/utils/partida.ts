import type { Partida } from '../types';
import { ESTADO_PRODUCTO_DEFAULT, UNIDAD_DEFAULT, tipoVehiculoSiga, unidadSiga } from '../data/catalogos';

/** Unit price is always derived; the grid shows it read-only. */
export const calcUnitario = (valorFob: number, cantidad: number) =>
  cantidad > 0 ? valorFob / cantidad : 0;

/** Re-derives the fields that are computed from others. */
export const withDerived = (p: Partida): Partida => ({ ...p, unitario: calcUnitario(p.valorFob, p.cantidad) });

export const emptyVehiculo = () => ({ tipo: '', chasis: '', color: '', motor: '', cc: 0 });

export const emptyPartida = (): Partida => ({
  id: crypto.randomUUID(),
  codigoPartida: '',
  codigoProducto: '',
  descripcion: '',
  organico: false,
  cantidad: 0,
  unidad: UNIDAD_DEFAULT,
  paisOrigen: '',
  valorFob: 0,
  unitario: 0,
  facturaDva: '',
  marca: '',
  modelo: '',
  estadoProducto: ESTADO_PRODUCTO_DEFAULT,
  anio: '',
  pesoKg: 0,
  pesoCalculado: false,
  especificacion: '',
  temporal: false,
  certificadoOrigen: false,
  certificadoOrigenNo: '',
  gradoAlcohol: 0,
  precioVentaMenor: 0,
  serial: '',
  descripcionAdicional: '',
  suplidor: '',
  vehiculo: emptyVehiculo(),
});

/**
 * The product's reference: what is inside the first parenthesis of its description, or what
 * follows "REF." when there is none ("BOMBA REF. 12-A34 P/TOYOTA" -> "12-A34"). Empty when the
 * description has neither.
 */
export function referenciaProducto(descripcion: string): string {
  const parentesis = /\(([^()]*)\)/.exec(descripcion)?.[1].trim();
  if (parentesis) return parentesis;
  const ref = /(?:^|[^A-Z0-9])REF(?:\.\s*:?|\s*:)\s*([^\s,;()]+)/i.exec(descripcion)?.[1] ?? '';
  return ref.replace(/[.:]+$/, '');
}

/** Fills the SIGA detail fields on a tariff line stored before they existed. */
export function migratePartida(raw: Record<string, unknown>): Partida {
  const p = raw as unknown as Partial<Partida>;
  const base = emptyPartida();
  const vehiculo = { ...base.vehiculo, ...(p.vehiculo ?? {}) };
  return withDerived({
    ...base,
    ...p,
    id: p.id ?? base.id,
    estadoProducto: p.estadoProducto || ESTADO_PRODUCTO_DEFAULT,
    // Units were stored by name ("KILOGRAMOS") before they followed SIGA's codes.
    unidad: unidadSiga(p.unidad ?? '') || base.unidad,
    // Vehicle types were free text before the IC58 table: a name SIGA knows becomes its code.
    vehiculo: { ...vehiculo, tipo: tipoVehiculoSiga(vehiculo.tipo) },
    // Called pesoProrrateado in v12, when prorating was the only way a weight was worked out.
    pesoCalculado: p.pesoCalculado ?? raw.pesoProrrateado === true,
  } as Partida);
}

/** True when the line carries anything worth opening the detail dialog for. */
export function tieneDetalle(p: Partida): boolean {
  return Boolean(
    p.marca || p.modelo || p.anio || p.especificacion || p.serial || p.descripcionAdicional || p.suplidor ||
    p.temporal || p.certificadoOrigen || p.gradoAlcohol || p.precioVentaMenor || (p.pesoKg && !p.pesoCalculado) ||
    p.vehiculo.chasis || p.vehiculo.tipo || p.vehiculo.motor || p.vehiculo.color || p.vehiculo.cc,
  );
}
