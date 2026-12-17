import type { jsPDF } from 'jspdf';
import type { Campo, HojaRegistro } from './hojaRegistro';

/**
 * The hoja de registro as a PDF, portrait letter. jsPDF and its table plugin are imported on
 * demand, as for the preliquidación, so they stay out of the main bundle until someone opens it.
 */
const M = 40;              // page margin, pt
const ARRIBA = 96;         // content starts below the header drawn on every page
const ABAJO = 48;          // room kept for the footer
const SEPARACION = 18;     // between side-by-side columns

type ConTabla = jsPDF & { lastAutoTable: { finalY: number } };

export async function construirPdfHojaRegistro(h: HojaRegistro): Promise<jsPDF> {
  const [{ jsPDF: JsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const doc = new JsPDF({ orientation: 'portrait', unit: 'pt', format: 'letter' }) as ConTabla;
  const ancho = doc.internal.pageSize.getWidth();
  const alto = doc.internal.pageSize.getHeight();
  const util = ancho - 2 * M;
  let y = ARRIBA;

  /** Starts a new page when the next block would not fit. */
  const espacio = (necesario: number) => {
    if (y + necesario > alto - ABAJO) { doc.addPage(); y = ARRIBA; }
  };

  const tituloSeccion = (titulo: string) => {
    espacio(40);
    doc.setFont('helvetica', 'bold').setFontSize(9.5).setTextColor(0).text(titulo.toUpperCase(), M, y);
    doc.setLineWidth(0.5).setDrawColor(150).line(M, y + 3, ancho - M, y + 3);
    y += 9;
  };

  const columnaCampos = (campos: Campo[], x: number, anchoColumna: number, anchoEtiqueta: number, desde: number) => {
    autoTable(doc, {
      startY: desde,
      margin: { top: ARRIBA, bottom: ABAJO, left: x, right: ancho - x - anchoColumna },
      tableWidth: anchoColumna,
      theme: 'plain',
      styles: { fontSize: 8.5, cellPadding: { top: 2, bottom: 2, left: 0, right: 4 }, overflow: 'linebreak', valign: 'top' },
      columnStyles: { 0: { cellWidth: anchoEtiqueta, fontStyle: 'bold', textColor: 60 }, 1: { cellWidth: anchoColumna - anchoEtiqueta } },
      body: campos.map(([etiqueta, valor]) => [etiqueta, valor || '—']),
    });
    return doc.lastAutoTable.finalY;
  };

  for (const s of h.secciones) {
    tituloSeccion(s.titulo);
    if (s.tipo === 'campos') {
      const n = s.columnas.length;
      const anchoColumna = (util - SEPARACION * (n - 1)) / n;
      const anchoEtiqueta = n >= 3 ? 82 : 112;
      // Columns of one section start on the same page, side by side.
      espacio(Math.max(...s.columnas.map((c) => c.length)) * 13 + 6);
      const desde = y;
      const pagina = doc.getCurrentPageInfo().pageNumber;
      // Each column starts where the section starts; the next section follows the longest one.
      const finales = s.columnas.map((campos, i) => {
        doc.setPage(pagina);
        const finY = columnaCampos(campos, M + i * (anchoColumna + SEPARACION), anchoColumna, anchoEtiqueta, desde);
        return { pagina: doc.getCurrentPageInfo().pageNumber, finY };
      });
      const ultimo = finales.reduce((a, b) => (b.pagina > a.pagina || (b.pagina === a.pagina && b.finY > a.finY) ? b : a));
      doc.setPage(ultimo.pagina);
      y = ultimo.finY + 14;
    } else if (s.tipo === 'tabla') {
      if (s.filas.length === 0) {
        doc.setFont('helvetica', 'normal').setFontSize(8.5).setTextColor(110).text(s.vacia, M, y + 8);
        doc.setTextColor(0);
        y += 24;
      } else {
        autoTable(doc, {
          startY: y,
          margin: { top: ARRIBA, bottom: ABAJO, left: M, right: M },
          theme: 'grid',
          styles: { fontSize: 8.5, cellPadding: 3, lineColor: 180, lineWidth: 0.4, textColor: 20 },
          headStyles: { fillColor: [235, 235, 235], textColor: 40, fontStyle: 'bold', fontSize: 8 },
          head: [s.encabezados],
          body: s.filas,
        });
        y = doc.lastAutoTable.finalY + 16;
      }
    } else {
      doc.setFont('helvetica', 'normal').setFontSize(8.5).setTextColor(0);
      const lineas = doc.splitTextToSize(s.texto, util) as string[];
      for (const linea of lineas) {
        espacio(12);
        doc.text(linea, M, y + 8);
        y += 11;
      }
      y += 12;
    }
  }

  /* ---- firmas ---- */
  espacio(70);
  y += 40;
  const anchoFirma = (util - 2 * 30) / h.firmas.length;
  h.firmas.forEach((firma, i) => {
    const x = M + i * (anchoFirma + 30);
    doc.setLineWidth(0.7).setDrawColor(20).line(x, y, x + anchoFirma, y);
    doc.setFont('helvetica', 'normal').setFontSize(8.5).setTextColor(0).text(firma, x + anchoFirma / 2, y + 11, { align: 'center' });
  });

  /* ---- header and footer on every page ---- */
  const paginas = doc.getNumberOfPages();
  for (let i = 1; i <= paginas; i++) {
    doc.setPage(i);
    doc.setTextColor(0);
    doc.setFont('helvetica', 'bold').setFontSize(16).text(h.titulo, M, 46);
    doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(90).text(doc.splitTextToSize(h.subtitulo, util * 0.55) as string[], M, 62);
    doc.setFont('helvetica', 'bold').setFontSize(9.5).setTextColor(0).text(h.agente, ancho - M, 44, { align: 'right' });
    doc.setFont('helvetica', 'normal').setFontSize(8.5).setTextColor(90)
      .text(h.agenteDocumento, ancho - M, 57, { align: 'right' })
      .text(h.generada, ancho - M, 69, { align: 'right' });
    doc.setLineWidth(1.2).setDrawColor(20).line(M, 78, ancho - M, 78);
    doc.setFontSize(7.5).setTextColor(110);
    if (h.pie) doc.text(doc.splitTextToSize(h.pie, util - 70) as string[], M, alto - 26);
    doc.text(`Página ${i} de ${paginas}`, ancho - M, alto - 26, { align: 'right' });
    doc.setTextColor(0);
  }
  return doc;
}

export async function generarPdfHojaRegistro(h: HojaRegistro): Promise<Blob> {
  return (await construirPdfHojaRegistro(h)).output('blob');
}
