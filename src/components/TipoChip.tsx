import { useTranslation } from 'react-i18next';
import { Box, type BoxProps } from '@mui/material';
import { ExportPackage, ImportPackage, RequestQuote } from './iconos';
import type { TipoExpediente } from '../types';

const ICONO: Record<TipoExpediente, React.ReactElement> = {
  importacion: <ImportPackage fontSize="small" />,
  exportacion: <ExportPackage fontSize="small" />,
  preliquidacion: <RequestQuote fontSize="small" />,
};

/** Importación, exportación or pre-liquidación: an icon and its name, plain, so the status is what stands out. */
export default function TipoChip({ tipo, sx, ...rest }: Omit<BoxProps, 'children'> & { tipo: TipoExpediente }) {
  const { t } = useTranslation();
  return (
    <Box
      component="span"
      sx={[{ display: 'inline-flex', alignItems: 'center', gap: 0.75, whiteSpace: 'nowrap', '& svg': { color: tipo === 'preliquidacion' ? 'warning.main' : 'text.secondary' } }, ...(Array.isArray(sx) ? sx : [sx])]}
      {...rest}
    >
      {ICONO[tipo]}{t(`expediente.tipo_${tipo}`)}
    </Box>
  );
}
