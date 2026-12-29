import type { ExpedienteFormData } from '../types';

/**
 * Name of a file about an expediente: what it is and the BL number, "IMPORTDUA_WH26070084A.xml".
 * Without a BL the reference stands in. Characters Windows does not accept become "_".
 */
export function nombreConBl(prefijo: string, f: Pick<ExpedienteFormData, 'declaracion' | 'reference'>, extension: string): string {
  const bl = (f.declaracion.docEmbarque.trim() || f.reference.trim()).replace(/[\\/:*?"<>|\s]+/g, '_');
  return `${prefijo}${bl ? `_${bl}` : ''}.${extension}`;
}

/** "X.xml" -> "X (1).xml", "X (2).xml"… until `ocupado` says the name is free. */
export async function nombreLibre(nombre: string, ocupado: (n: string) => boolean | Promise<boolean>): Promise<string> {
  const punto = nombre.lastIndexOf('.');
  const [base, ext] = punto > 0 ? [nombre.slice(0, punto), nombre.slice(punto)] : [nombre, ''];
  let libre = nombre;
  for (let i = 1; await ocupado(libre); i++) libre = `${base} (${i})${ext}`;
  return libre;
}
