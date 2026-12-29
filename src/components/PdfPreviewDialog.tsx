import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle } from '@mui/material';
import { Download, Print } from './iconos';
import { guardarArchivo } from '../utils/guardarArchivo';

interface Props {
  titulo: string;
  nombreArchivo: string;
  /** Builds the PDF. Called once when the dialog opens: what it shows is what was asked for then. */
  generar: () => Promise<Blob>;
  onClose: () => void;
}

/**
 * Shows a generated PDF in the browser's own viewer. Imprimir prints that same PDF, so paper and
 * file are identical; Descargar saves it where the user chooses. Used by the preliquidación and the hoja de registro.
 */
export default function PdfPreviewDialog({ titulo, nombreArchivo, generar, onClose }: Props) {
  const { t } = useTranslation();
  const frameRef = useRef<HTMLIFrameElement>(null);
  const generarAlAbrir = useRef(generar);
  const [pdf, setPdf] = useState<{ blob: Blob; url: string } | null>(null);
  const [aviso, setAviso] = useState<{ severidad: 'success' | 'error'; texto: string } | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let vivo = true;
    let creado: string | null = null;
    generarAlAbrir.current()
      .then((blob) => {
        if (!vivo) return;
        creado = URL.createObjectURL(blob);
        setPdf({ blob, url: creado });
      })
      .catch(() => { if (vivo) setError(true); });
    return () => {
      vivo = false;
      if (creado) URL.revokeObjectURL(creado);
    };
  }, []);

  const imprimir = () => {
    try {
      frameRef.current?.contentWindow?.focus();
      frameRef.current?.contentWindow?.print();
    } catch {
      // Some viewers refuse scripted printing; their own toolbar still prints.
      if (pdf) window.open(pdf.url, '_blank');
    }
  };

  const guardar = async () => {
    if (!pdf) return;
    setAviso(null);
    try {
      if (await guardarArchivo(pdf.blob, nombreArchivo) === 'guardado') setAviso({ severidad: 'success', texto: t('common.pdfGuardado') });
    } catch {
      setAviso({ severidad: 'error', texto: t('common.errorGuardar') });
    }
  };

  return (
    <Dialog open onClose={onClose} maxWidth="lg" fullWidth>
      <DialogTitle>{titulo}</DialogTitle>
      <DialogContent sx={{ height: '75vh', p: 0 }}>
        {error && <Alert severity="error" sx={{ m: 2 }}>{t('common.errorPdf')}</Alert>}
        {!pdf && !error && (
          <Box sx={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 2 }}>
            <CircularProgress size={24} /> {t('common.generandoPdf')}
          </Box>
        )}
        {/* Without the viewer's own toolbar: its download button would skip the folder and the file name. */}
        {pdf && <iframe ref={frameRef} src={`${pdf.url}#toolbar=0`} title={titulo} style={{ border: 0, width: '100%', height: '100%' }} />}
      </DialogContent>
      <DialogActions>
        {aviso && <Alert severity={aviso.severidad} sx={{ mr: 'auto', py: 0 }}>{aviso.texto}</Alert>}
        <Button onClick={onClose}>{t('common.close')}</Button>
        <Button startIcon={<Download />} disabled={!pdf} onClick={guardar}>{t('common.descargarPdf')}</Button>
        <Button variant="contained" startIcon={<Print />} disabled={!pdf} onClick={imprimir}>{t('common.imprimir')}</Button>
      </DialogActions>
    </Dialog>
  );
}
