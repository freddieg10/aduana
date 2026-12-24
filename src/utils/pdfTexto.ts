import type { FragmentoPdf } from './lectorEmbarque';

/** The PDF has pages but no text: a scan or a photo, which would need OCR. */
export class PdfSinTexto extends Error {}

/** More pages than a BL or an arrival notice has; the rest of a longer file is not read. */
const MAX_PAGINAS = 20;

type Pdfjs = Pick<typeof import('pdfjs-dist'), 'getDocument'>;

/**
 * The text of a PDF with its position on the page. The caller passes pdf.js already loaded and
 * with its worker set, because the browser and the tests load it differently. The file never
 * leaves the browser.
 */
export async function extraerTexto(pdfjs: Pdfjs, data: Uint8Array): Promise<FragmentoPdf[]> {
  const carga = pdfjs.getDocument({ data, verbosity: 0 });
  try {
    const doc = await carga.promise;
    const out: FragmentoPdf[] = [];
    for (let pagina = 1; pagina <= Math.min(doc.numPages, MAX_PAGINAS); pagina++) {
      const p = await doc.getPage(pagina);
      const altoPagina = p.getViewport({ scale: 1 }).height;
      for (const i of (await p.getTextContent()).items) {
        if (!('str' in i) || !i.str.trim()) continue;
        const x = Number(i.transform[4]);
        const alto = i.height || Math.abs(Number(i.transform[3])) || 8;
        out.push({ texto: i.str, x, x2: x + i.width, y: altoPagina - Number(i.transform[5]), alto, pagina });
      }
    }
    if (out.reduce((s, f) => s + f.texto.trim().length, 0) < 20) throw new PdfSinTexto();
    return out;
  } finally {
    await carga.destroy();
  }
}
