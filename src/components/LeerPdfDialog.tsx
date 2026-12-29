import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Alert, Box, Button, Checkbox, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Table, TableBody,
  TableCell, TableHead, TableRow, Typography,
} from '@mui/material';
import { PictureAsPdf } from './iconos';
import type { ExpedienteFormData } from '../types';
import { findCountryByCode } from '../data/countries';
import { useRelacionadosStore } from '../store/relacionadosStore';
import { fmtDate } from '../utils/date';
import { readFileAsArrayBuffer } from '../utils/excel';
import { leerEmbarque, type LecturaEmbarque } from '../utils/lectorEmbarque';
import { PdfSinTexto, extraerTexto } from '../utils/pdfTexto';
import { aplicarEmbarque, esOtroEmbarque, proponerCampos, proponerContenedores, type CampoPdf, type Propuesta } from '../utils/aplicarEmbarque';

interface Props {
  value: ExpedienteFormData;
  onAplicar: (next: ExpedienteFormData) => void;
  onClose: () => void;
}

/** pdf.js is over half a megabyte: it is fetched the first time somebody reads a PDF. */
async function cargarPdfjs() {
  const [pdfjs, { default: workerUrl }] = await Promise.all([
    import('pdfjs-dist/legacy/build/pdf.mjs'),
    import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  return pdfjs;
}

/** Label of each field, the same one the form uses. */
const ETIQUETA: Record<CampoPdf, string> = {
  docEmbarque: 'detail.docEmbarque', importador: 'detail.importador', suplidor: 'detail.suplidor', puertoEntrada: 'detail.puertoEntrada',
  pesoBrutoKg: 'detail.pesoBrutoKg', eta: 'detail.eta', fechaLlegadaReal: 'detail.fechaLlegadaReal', transportistaNombre: 'detail.transportistaNombre',
  transporteNacionalidad: 'detail.transporteNacionalidad', medioTransporte: 'detail.medioTransporte', noViaje: 'detail.noViaje',
  manifiestoNo: 'detail.manifiestoNo', cargoControlNo: 'detail.cargoControlNo',
};

/**
 * Reads a BL or another shipping document and shows what it found beside what the expediente has. Nothing is
 * written until the user presses Aplicar, and the PDF is read in the browser, not uploaded.
 */
export default function LeerPdfDialog({ value, onAplicar, onClose }: Props) {
  const { t } = useTranslation();
  const clientes = useRelacionadosStore((s) => s.clientes);
  const suplidores = useRelacionadosStore((s) => s.suplidores);
  const fileRef = useRef<HTMLInputElement>(null);
  const [archivo, setArchivo] = useState('');
  const [leyendo, setLeyendo] = useState(false);
  const [error, setError] = useState('');
  const [lectura, setLectura] = useState<LecturaEmbarque | null>(null);
  const [quitados, setQuitados] = useState<Set<string>>(new Set());

  const campos = lectura ? proponerCampos(value, lectura, { clientes, suplidores }) : [];
  const contenedores = lectura ? proponerContenedores(value, lectura) : [];
  const hay = campos.length + contenedores.length > 0;
  const camposElegidos = campos.filter((p) => !quitados.has(p.campo));
  const contenedoresElegidos = contenedores.filter((c) => !quitados.has(c.numero));
  const alternar = (clave: string) => setQuitados((s) => { const n = new Set(s); if (!n.delete(clave)) n.add(clave); return n; });

  const leer = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setArchivo(file.name);
    setError('');
    setLectura(null);
    setLeyendo(true);
    try {
      const [pdfjs, data] = await Promise.all([cargarPdfjs(), readFileAsArrayBuffer(file)]);
      const leida = leerEmbarque(await extraerTexto(pdfjs, new Uint8Array(data)));
      // A document about another shipment starts with nothing ticked, containers included.
      const otro = esOtroEmbarque(value, leida);
      setQuitados(new Set([
        ...proponerCampos(value, leida, { clientes, suplidores }).filter((p) => otro || !p.marcada).map((p) => p.campo),
        ...(otro ? leida.contenedores.map((c) => c.numero) : []),
      ]));
      setLectura(leida);
    } catch (err) {
      setError(t(err instanceof PdfSinTexto ? 'lectorPdf.sinTexto' : 'lectorPdf.error'));
    } finally {
      setLeyendo(false);
    }
  };

  const mostrar = (p: Propuesta, v: string) => {
    if (!v) return '—';
    if (p.campo === 'eta' || p.campo === 'fechaLlegadaReal') return fmtDate(v);
    if (p.campo === 'pesoBrutoKg') return Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 3 });
    return p.campo === 'transporteNacionalidad' ? findCountryByCode(v)?.nombre ?? v : v;
  };

  return (
    <Dialog open onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>{t('lectorPdf.titulo')}</DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="textSecondary" sx={{ mb: 2 }}>{t('lectorPdf.ayuda')}</Typography>
        <input ref={fileRef} type="file" accept="application/pdf,.pdf" hidden onChange={leer} />
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 2 }}>
          <Button variant={lectura ? 'outlined' : 'contained'} startIcon={<PictureAsPdf />} disabled={leyendo} onClick={() => fileRef.current?.click()}>{t('lectorPdf.elegir')}</Button>
          {leyendo && <CircularProgress size={22} />}
          <Typography variant="body2">{archivo}</Typography>
        </Box>
        {error && <Alert severity="error">{error}</Alert>}
        {lectura && esOtroEmbarque(value, lectura) && (
          <Alert severity="warning" sx={{ mb: 2 }}>{t('lectorPdf.otroEmbarque', { pdf: lectura.docEmbarque, actual: value.declaracion.docEmbarque })}</Alert>
        )}
        {lectura && !hay && <Alert severity="info">{t('lectorPdf.nada')}</Alert>}

        {campos.length > 0 && (
          <Table size="small" sx={{ mb: 3 }}>
            <TableHead>
              <TableRow>
                <TableCell padding="checkbox" />
                <TableCell>{t('lectorPdf.campo')}</TableCell>
                <TableCell>{t('lectorPdf.enPdf')}</TableCell>
                <TableCell>{t('lectorPdf.enExpediente')}</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {campos.map((p) => (
                <TableRow key={p.campo} hover>
                  <TableCell padding="checkbox"><Checkbox size="small" checked={!quitados.has(p.campo)} onChange={() => alternar(p.campo)} slotProps={{ input: { 'aria-label': t(ETIQUETA[p.campo]) } }} /></TableCell>
                  <TableCell>{t(ETIQUETA[p.campo])}</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>
                    {mostrar(p, p.nuevo)}
                    {p.duda && (
                      <Typography variant="caption" color={p.marcada ? 'textSecondary' : 'warning'} sx={{ display: 'block' }}>
                        {t(`lectorPdf.duda_${p.duda}`, { documento: p.documentoRegistrado })}
                      </Typography>
                    )}
                  </TableCell>
                  <TableCell>{mostrar(p, p.actual)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}

        {contenedores.length > 0 && (
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell padding="checkbox" />
                <TableCell>{t('detail.noContenedor')}</TableCell>
                <TableCell>{t('detail.tipoContenedor')}</TableCell>
                <TableCell>{t('detail.sello1')}</TableCell>
                <TableCell>{t('detail.sello2')}</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {contenedores.map((c) => (
                <TableRow key={c.numero} hover>
                  <TableCell padding="checkbox"><Checkbox size="small" checked={!quitados.has(c.numero)} onChange={() => alternar(c.numero)} slotProps={{ input: { 'aria-label': c.numero } }} /></TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>{c.numero}</TableCell>
                  <TableCell>{c.tipo || '—'}</TableCell>
                  <TableCell>{c.sello1 || '—'}</TableCell>
                  <TableCell>{c.sello2 || '—'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>{t('common.cancel')}</Button>
        <Button
          variant="contained" disabled={camposElegidos.length + contenedoresElegidos.length === 0}
          onClick={() => { onAplicar(aplicarEmbarque(value, camposElegidos, contenedoresElegidos)); onClose(); }}
        >
          {t('lectorPdf.aplicar')}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
