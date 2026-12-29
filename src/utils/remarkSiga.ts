import type { EntidadAduanal, ExpedienteFormData } from '../types';
import { entidadKey, normalizeDocumento } from './documento';

/** A client whose DUAs carry their own Observación SIGA instead of the standard one. */
export interface ExcepcionRemark {
  /** `clienteKey` of the client. */
  clienteKey: string;
  /** For the list in Configuración, in case the client leaves Relacionados. */
  nombre: string;
  texto: string;
}

export interface RemarkConfig {
  remarkSiga: string;
  remarkExcepciones: ExcepcionRemark[];
}

/** The Observación SIGA an expediente of this importador starts with. */
export function remarkDe(importador: Pick<EntidadAduanal, 'codigo' | 'tipoDocumento'> | undefined, { remarkSiga, remarkExcepciones }: RemarkConfig): string {
  if (!importador || !normalizeDocumento(importador.codigo)) return remarkSiga;
  const clave = entidadKey(importador);
  return remarkExcepciones.find((x) => x.clienteKey === clave)?.texto ?? remarkSiga;
}

/**
 * Choosing another importador brings that client's remark, unless somebody wrote one on the
 * expediente: only a text that is still the previous client's default is replaced.
 */
export function conRemarkDelCliente<T extends Pick<ExpedienteFormData, 'importador' | 'declaracion'>>(antes: T, despues: T, config: RemarkConfig): T {
  if (antes.importador === despues.importador || entidadKey(antes.importador) === entidadKey(despues.importador)) return despues;
  const actual = despues.declaracion.observacionSiga;
  const nuevo = remarkDe(despues.importador, config);
  const sinTocar = !actual.trim() || actual === remarkDe(antes.importador, config) || actual === config.remarkSiga;
  return sinTocar && actual !== nuevo ? { ...despues, declaracion: { ...despues.declaracion, observacionSiga: nuevo } } : despues;
}
