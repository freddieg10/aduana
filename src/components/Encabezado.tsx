import { Box, Typography } from '@mui/material';

interface Props {
  titulo: React.ReactNode;
  /** One line under the title. */
  detalle?: React.ReactNode;
  acciones?: React.ReactNode;
  /** What goes above the title: a way back, usually. */
  antes?: React.ReactNode;
}

/** Top of every page: title at the left, what can be done with it at the right. */
export default function Encabezado({ titulo, detalle, acciones, antes }: Props) {
  return (
    <Box component="header" sx={{ display: 'flex', alignItems: 'flex-end', gap: 2, flexWrap: 'wrap', mb: 2.5 }}>
      <Box sx={{ flexGrow: 1, minWidth: 0 }}>
        {antes}
        <Typography variant="h4" component="h1" sx={{ overflowWrap: 'anywhere' }}>{titulo}</Typography>
        {detalle && <Typography variant="body2" color="textSecondary" component="div" sx={{ mt: 0.75 }}>{detalle}</Typography>}
      </Box>
      {acciones && <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>{acciones}</Box>}
    </Box>
  );
}
