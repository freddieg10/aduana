import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle } from '@mui/material';
import { Download, Print } from '@mui/icons-material';

interface Props {
  titulo: string;
  nombreArchivo: string;
  /** Builds the PDF. Called once when the dialog opens: what it shows is what was asked for then. */
  generar: () => Promise<Blob>;
  onClose: () => void;
}

/**
 * Shows a generated PDF in the browser's own viewer. Imprimir prints that same PDF, so paper and
 * file are identical; Descargar saves it. Used by the preliquidación and the hoja de registro.
 */
export default function PdfPreviewDialog({ titulo, nombreArchivo, generar, onClose }: Props) {
  const { t } = useTranslation();
  const frameRef = useRef<HTMLIFrameElement>(null);
  const generarAlAbrir = useRef(generar);
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let vivo = true;
    let creado: string | null = null;
    generarAlAbrir.current()
      .then((blob) => {
        creado = URL.createObjectURL(blob);
        if (vivo) setUrl(creado); else URL.revokeObjectURL(creado);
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
      if (url) window.open(url, '_blank');
    }
  };

  return (
    <Dialog open onClose={onClose} maxWidth="lg" fullWidth>
      <DialogTitle>{titulo}</DialogTitle>
      <DialogContent sx={{ height: '75vh', p: 0 }}>
        {error && <Alert severity="error" sx={{ m: 2 }}>{t('common.errorPdf')}</Alert>}
        {!url && !error && (
          <Box sx={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 2 }}>
            <CircularProgress size={24} /> {t('common.generandoPdf')}
          </Box>
        )}
        {url && <iframe ref={frameRef} src={url} title={titulo} style={{ border: 0, width: '100%', height: '100%' }} />}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>{t('common.close')}</Button>
        {url
          ? <Button startIcon={<Download />} href={url} download={nombreArchivo}>{t('common.descargarPdf')}</Button>
          : <Button startIcon={<Download />} disabled>{t('common.descargarPdf')}</Button>}
        <Button variant="contained" startIcon={<Print />} disabled={!url} onClick={imprimir}>{t('common.imprimir')}</Button>
      </DialogActions>
    </Dialog>
  );
}
