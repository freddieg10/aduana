import { Box } from '@mui/material';
import { colorEstado } from '../utils/estados';

/** The colour of a status' level, for menus. */
export default function PuntoEstado({ status }: { status: string }) {
  return <Box component="span" sx={{ width: 12, height: 12, borderRadius: '50%', bgcolor: colorEstado(status).fondo, border: 1, borderColor: 'divider', flexShrink: 0, mr: 1, display: 'inline-block' }} />;
}
