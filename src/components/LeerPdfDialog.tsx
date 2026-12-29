import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Alert, Box, Button, Checkbox, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Table, TableBody,
  TableCell, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import { PictureAsPdf } from './iconos';
import type { ExpedienteFormData, TipoExpediente } from '../types';
import { findCountryByCode } from '../data/countries';
import { useExpedientesStore } from '../store/expedientesStore';
import { useRelacionadosStore } from '../store/relacionadosStore';
import { useSettingsStore } from '../store/settingsStore';
import { esNumeroDeBl, expedienteConBl } from '../utils/blUnico';
import { conRemarkDelCliente } from '../utils/remarkSiga';
import BlEnUso from './BlEnUso';
import { fmtDate } from '../utils/date';
import { readFileAsArrayBuffer } from '../utils/excel';
import { leerEmbarque, type LecturaEmbarque } from '../utils/lectorEmbarque';
import { PdfSinTexto, extraerTexto } from '../utils/pdfTexto';
import { aplicarEmbarque, esOtroEmbarque, proponerCampos, proponerContenedores, type CampoPdf, type Propuesta } from '../utils/aplicarEmbarque';

interface Props {
  value: ExpedienteFormData;
  onAplicar: (next: ExpedienteFormData) => void;
  onClose: () => void;
  /**
   * Starting an expediente from the BL instead of filling one in: `value` is a blank form, the
   * number of the BL is required and must be free, and the user says which tipo it is.
   */
  nuevo?: { onTipo: (tipo: TipoExpediente) => void };
}

const TIPOS: TipoExpediente[] = ['importacion', 'exportacion', 'preliquidacion'];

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
  paisProcedencia: 'detail.paisProcedenciaNombre',
  pesoBrutoKg: 'detail.pesoBrutoKg', eta: 'detail.eta', fechaLlegadaReal: 'detail.fechaLlegadaReal', transportistaNombre: 'detail.transportistaNombre',
  transporteNacionalidad: 'detail.transporteNacionalidad', medioTransporte: 'detail.medioTransporte', noViaje: 'detail.noViaje',
  manifiestoNo: 'detail.manifiestoNo', cargoControlNo: 'detail.cargoControlNo',
};

/**
 * Reads a BL or another shipping document and shows what it found beside what the expediente has. Nothing is
 * written until the user presses Aplicar, and the PDF is read in the browser, not uploaded.
 */
export default function LeerPdfDialog({ value, onAplicar, onClose, nuevo }: Props) {
  const { t } = useTranslation();
  const clientes = useRelacionadosStore((s) => s.clientes);
  const suplidores = useRelacionadosStore((s) => s.suplidores);
  const fileRef = useRef<HTMLInputElement>(null);
  const [archivo, setArchivo] = useState('');
  const [leyendo, setLeyendo] = useState(false);
  const [error, setError] = useState('');
  const [lectura, setLectura] = useState<LecturaEmbarque | null>(null);
  /** What the user ticked or unticked, over what each proposal starts with. */
  const [cambiados, setCambiados] = useState<Map<string, boolean>>(new Map());
  const [bl, setBl] = useState('');
  const expedientes = useExpedientesStore((s) => s.expedientes);
  const remarkSiga = useSettingsStore((s) => s.remarkSiga);
  const remarkExcepciones = useSettingsStore((s) => s.remarkExcepciones);

  // The number of a new expediente has its own field, above the table.
  const campos = lectura ? proponerCampos(value, lectura, { clientes, suplidores }).filter((p) => !nuevo || p.campo !== 'docEmbarque') : [];
  const contenedores = lectura ? proponerContenedores(value, lectura) : [];
  const hay = campos.length + contenedores.length > 0;
  // A document about another shipment starts with nothing ticked, containers included.
  const otro = lectura !== null && esOtroEmbarque(value, lectura);
  const marcado = (clave: string, deEntrada: boolean) => cambiados.get(clave) ?? (deEntrada && !otro);
  const camposElegidos = campos.filter((p) => marcado(p.campo, p.marcada));
  const contenedoresElegidos = contenedores.filter((c) => marcado(c.numero, true));
  const casilla = (clave: string, deEntrada: boolean, etiqueta: string) => {
    const puesto = marcado(clave, deEntrada);
    return <Checkbox size="small" checked={puesto} onChange={() => setCambiados((m) => new Map(m).set(clave, !puesto))} slotProps={{ input: { 'aria-label': etiqueta } }} />;
  };
  const enUso = nuevo && expedienteConBl(bl, expedientes);

  const leer = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setArchivo(file.name);
    setError('');
    setLectura(null);
    setCambiados(new Map());
    setLeyendo(true);
    try {
      const [pdfjs, data] = await Promise.all([cargarPdfjs(), readFileAsArrayBuffer(file)]);
      const leida = leerEmbarque(await extraerTexto(pdfjs, new Uint8Array(data)));
      setBl(leida.docEmbarque ?? '');
      setLectura(leida);
    } catch (err) {
      setError(t(err instanceof PdfSinTexto ? 'lectorPdf.sinTexto' : 'lectorPdf.error'));
    } finally {
      setLeyendo(false);
    }
  };

  const aplicar = () => {
    const elegidos: Pick<Propuesta, 'campo' | 'nuevo' | 'importador' | 'suplidor'>[] = nuevo ? [{ campo: 'docEmbarque', nuevo: bl.trim() }, ...camposElegidos] : camposElegidos;
    onAplicar(conRemarkDelCliente(value, aplicarEmbarque(value, elegidos, contenedoresElegidos), { remarkSiga, remarkExcepciones }));
    onClose();
  };

  const mostrar = (p: Propuesta, v: string) => {
    if (!v) return '—';
    if (p.campo === 'eta' || p.campo === 'fechaLlegadaReal') return fmtDate(v);
    if (p.campo === 'pesoBrutoKg') return Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 3 });
    return p.campo === 'transporteNacionalidad' ? findCountryByCode(v)?.nombre ?? v : v;
  };

  return (
    <Dialog open onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>{t(nuevo ? 'expediente.nuevoDesdeBl' : 'lectorPdf.titulo')}</DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="textSecondary" sx={{ mb: 2 }}>{t(nuevo ? 'lectorPdf.ayudaNuevo' : 'lectorPdf.ayuda')}</Typography>
        {nuevo && (
          <TextField select label={t('expediente.tipo')} value={value.tipoExpediente} onChange={(e) => nuevo.onTipo(e.target.value as TipoExpediente)} sx={{ mb: 2, width: 260 }}>
            {TIPOS.map((x) => <MenuItem key={x} value={x}>{t(`expediente.tipo_${x}`)}</MenuItem>)}
          </TextField>
        )}
        <input ref={fileRef} type="file" accept="application/pdf,.pdf" hidden onChange={leer} />
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 2 }}>
          <Button variant={lectura ? 'outlined' : 'contained'} startIcon={<PictureAsPdf />} disabled={leyendo} onClick={() => fileRef.current?.click()}>{t('lectorPdf.elegir')}</Button>
          {leyendo && <CircularProgress size={22} />}
          <Typography variant="body2">{archivo}</Typography>
        </Box>
        {error && <Alert severity="error">{error}</Alert>}
        {nuevo && lectura && (
          <TextField
            fullWidth required label={t('detail.docEmbarque')} value={bl} onChange={(e) => setBl(e.target.value)} error={!esNumeroDeBl(bl) || Boolean(enUso)} sx={{ mb: 3 }}
            helperText={enUso ? <BlEnUso expediente={enUso} /> : !esNumeroDeBl(bl) ? t(lectura.docEmbarque ? 'lectorPdf.blRequerido' : 'lectorPdf.blNoEncontrado') : t('lectorPdf.blVerifique')}
          />
        )}
        {lectura && otro && (
          <Alert severity="warning" sx={{ mb: 2 }}>{t('lectorPdf.otroEmbarque', { pdf: lectura.docEmbarque, actual: value.declaracion.docEmbarque })}</Alert>
        )}
        {lectura && !hay && <Alert severity="info">{t(nuevo ? 'lectorPdf.soloNumero' : 'lectorPdf.nada')}</Alert>}

        {campos.length > 0 && (
          <Table size="small" sx={{ mb: 3 }}>
            <TableHead>
              <TableRow>
                <TableCell padding="checkbox" />
                <TableCell>{t('lectorPdf.campo')}</TableCell>
                <TableCell>{t('lectorPdf.enPdf')}</TableCell>
                {!nuevo && <TableCell>{t('lectorPdf.enExpediente')}</TableCell>}
              </TableRow>
            </TableHead>
            <TableBody>
              {campos.map((p) => (
                <TableRow key={p.campo} hover>
                  <TableCell padding="checkbox">{casilla(p.campo, p.marcada, t(ETIQUETA[p.campo]))}</TableCell>
                  <TableCell>{t(ETIQUETA[p.campo])}</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>
                    {mostrar(p, p.nuevo)}
                    {p.duda && (
                      <Typography variant="caption" color={p.marcada ? 'textSecondary' : 'warning'} sx={{ display: 'block' }}>
                        {t(`lectorPdf.duda_${p.duda}`, { documento: p.documentoRegistrado })}
                      </Typography>
                    )}
                  </TableCell>
                  {!nuevo && <TableCell>{mostrar(p, p.actual)}</TableCell>}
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
                  <TableCell padding="checkbox">{casilla(c.numero, true, c.numero)}</TableCell>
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
          variant="contained" onClick={aplicar}
          disabled={nuevo ? !lectura || !esNumeroDeBl(bl) || Boolean(enUso) : camposElegidos.length + contenedoresElegidos.length === 0}
        >
          {t(nuevo ? 'lectorPdf.crear' : 'lectorPdf.aplicar')}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
