import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Box, IconButton } from '@mui/material';
import { Check, ContentCopy } from './iconos';
import { copiarTexto } from '../utils/portapapeles';

/**
 * A number people paste elsewhere all day, with its copy button. The text can also be selected
 * with the mouse: nothing happens on clicking it (Samuel, 2026-12-29, about the BL numbers).
 */
export default function CopiarTexto({ texto }: { texto: string }) {
  const { t } = useTranslation();
  const [copiado, setCopiado] = useState(false);
  useEffect(() => {
    if (!copiado) return;
    const reloj = setTimeout(() => setCopiado(false), 1800);
    return () => clearTimeout(reloj);
  }, [copiado]);

  if (!texto) return <>—</>;
  const titulo = copiado ? t('common.copiado') : t('common.copiar', { texto });
  return (
    <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.25, maxWidth: '100%' }}>
      <Box component="span" sx={{ overflow: 'hidden', textOverflow: 'ellipsis', userSelect: 'text', cursor: 'text' }}>{texto}</Box>
      <IconButton
        size="small" title={titulo} aria-label={titulo} color={copiado ? 'success' : 'default'}
        onClick={async (e) => { e.stopPropagation(); setCopiado(await copiarTexto(texto)); }}
      >
        {copiado ? <Check sx={{ fontSize: 16 }} /> : <ContentCopy sx={{ fontSize: 16 }} />}
      </IconButton>
    </Box>
  );
}
