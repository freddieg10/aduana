import { nombreLibre } from './nombreArchivo';

interface Escribible {
  createWritable: () => Promise<{ write: (b: Blob) => Promise<void>; close: () => Promise<void> }>;
}

interface Carpeta {
  getFileHandle: (nombre: string, o?: { create?: boolean }) => Promise<Escribible>;
}

/** Chrome and Edge only; TypeScript's DOM library does not declare them. */
export interface VentanaConSelector {
  showSaveFilePicker?: (o: {
    id?: string;
    suggestedName?: string;
    types?: { description: string; accept: Record<string, string[]> }[];
  }) => Promise<Escribible>;
  showDirectoryPicker?: (o: { id?: string; mode?: 'readwrite' }) => Promise<Carpeta>;
}

export type ResultadoGuardar =
  | 'guardado'
  /** The user closed the dialog: nothing was saved, and that is not an error. */
  | 'cancelado'
  /** The browser has no save dialog (Firefox, Safari): the file went to its downloads folder. */
  | 'descargado';

export interface Archivo {
  blob: Blob;
  nombre: string;
}

const TIPOS: Record<string, { descripcion: string; mime: string }> = {
  pdf: { descripcion: 'PDF', mime: 'application/pdf' },
  xml: { descripcion: 'XML', mime: 'application/xml' },
  csv: { descripcion: 'CSV', mime: 'text/csv' },
  xlsx: { descripcion: 'Excel', mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
};

function descargarBlob(blob: Blob, nombre: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  a.click();
  // Revoking right away cancels the download in some browsers.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

async function escribir(archivo: Escribible, blob: Blob) {
  const escritura = await archivo.createWritable();
  await escritura.write(blob);
  await escritura.close();
}

/** What the user picked, 'cancelado', or undefined when the dialog is not available or not allowed here (an embedded page, a policy). */
async function elegir<T>(abrir: (() => Promise<T>) | undefined): Promise<T | 'cancelado' | undefined> {
  try {
    return await abrir?.();
  } catch (e) {
    return (e as Error).name === 'AbortError' ? 'cancelado' : undefined;
  }
}

/**
 * Saves a file where the user chooses; the browser remembers the last folder used for each kind
 * of file, told by the extension of its name. Throws when the chosen file cannot be written (it
 * is open in another program, say).
 */
export async function guardarArchivo(
  blob: Blob,
  nombre: string,
  ventana: VentanaConSelector = window as VentanaConSelector,
  descargar: (b: Blob, n: string) => void = descargarBlob,
): Promise<ResultadoGuardar> {
  const extension = nombre.split('.').pop() ?? '';
  const tipo = TIPOS[extension];
  const archivo = await elegir(ventana.showSaveFilePicker && (() => ventana.showSaveFilePicker!({
    id: `aduana-${extension}`, suggestedName: nombre, types: tipo && [{ description: tipo.descripcion, accept: { [tipo.mime]: [`.${extension}`] } }],
  })));
  if (archivo === 'cancelado') return archivo;
  if (archivo) {
    await escribir(archivo, blob);
    return 'guardado';
  }
  descargar(blob, nombre);
  return 'descargado';
}

/**
 * Saves several files: one goes through the save dialog, more ask for a folder once and all go
 * there. A file already in the folder is never overwritten; the new one gets "(1)" in its name.
 */
export async function guardarArchivos(
  archivos: Archivo[],
  ventana: VentanaConSelector = window as VentanaConSelector,
  descargar: (b: Blob, n: string) => void = descargarBlob,
): Promise<ResultadoGuardar> {
  if (archivos.length === 1) return guardarArchivo(archivos[0].blob, archivos[0].nombre, ventana, descargar);
  const carpeta = await elegir(ventana.showDirectoryPicker && (() => ventana.showDirectoryPicker!({ id: 'aduana-carpeta', mode: 'readwrite' })));
  if (carpeta === 'cancelado') return carpeta;
  if (!carpeta) {
    archivos.forEach((a) => descargar(a.blob, a.nombre));
    return 'descargado';
  }
  const existe = (nombre: string) => carpeta.getFileHandle(nombre).then(() => true, (e: Error) => {
    if (e.name === 'NotFoundError') return false;
    throw e;
  });
  for (const { blob, nombre } of archivos) await escribir(await carpeta.getFileHandle(await nombreLibre(nombre, existe), { create: true }), blob);
  return 'guardado';
}
