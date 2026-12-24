/** Chrome and Edge only; TypeScript's DOM library does not declare it. */
interface VentanaConSelector {
  showSaveFilePicker?: (o: {
    id?: string;
    suggestedName?: string;
    types?: { description: string; accept: Record<string, string[]> }[];
  }) => Promise<{ createWritable: () => Promise<{ write: (b: Blob) => Promise<void>; close: () => Promise<void> }> }>;
}

export type ResultadoGuardar =
  | 'guardado'
  /** The user closed the dialog: nothing was saved, and that is not an error. */
  | 'cancelado'
  /** The browser has no save dialog (Firefox, Safari): the file went to its downloads folder. */
  | 'descargado';

function descargarBlob(blob: Blob, nombre: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  a.click();
  // Revoking right away cancels the download in some browsers.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * Saves a PDF where the user chooses; the browser remembers the last folder used. Throws when
 * the chosen file cannot be written (it is open in another program, say).
 */
export async function guardarPdf(
  blob: Blob,
  nombre: string,
  ventana: VentanaConSelector = window as VentanaConSelector,
  descargar: (b: Blob, n: string) => void = descargarBlob,
): Promise<ResultadoGuardar> {
  if (ventana.showSaveFilePicker) {
    let archivo;
    try {
      archivo = await ventana.showSaveFilePicker({ id: 'aduana-pdf', suggestedName: nombre, types: [{ description: 'PDF', accept: { 'application/pdf': ['.pdf'] } }] });
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelado';
      // The dialog itself is not allowed here (an embedded page, a policy): download as before.
    }
    if (archivo) {
      const escritura = await archivo.createWritable();
      await escritura.write(blob);
      await escritura.close();
      return 'guardado';
    }
  }
  descargar(blob, nombre);
  return 'descargado';
}
