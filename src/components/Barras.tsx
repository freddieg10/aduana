import { Box, Typography } from '@mui/material';

export interface Barra {
  etiqueta: string;
  valor: number;
  /** Fill and outline; the app's own colour when omitted. */
  color?: string;
  borde?: string;
}

/**
 * Horizontal bars, one per row, with the name and the figure written beside each: nothing has to
 * be matched to a legend, and the colour only repeats what the label says.
 */
export default function Barras({ barras }: { barras: Barra[] }) {
  const maximo = Math.max(1, ...barras.map((b) => b.valor));
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(120px, max-content) minmax(0, 1fr) max-content', columnGap: 2, rowGap: 1, alignItems: 'center', maxWidth: 900 }}>
      {barras.map((b) => (
        <Box key={b.etiqueta} sx={{ display: 'contents' }}>
          <Typography variant="body2">{b.etiqueta}</Typography>
          <Box sx={{ height: 14 }}>
            {b.valor > 0 && (
              <Box sx={{ height: '100%', width: `${(b.valor / maximo) * 100}%`, bgcolor: b.color ?? 'primary.main', border: b.borde ? 1 : 0, borderColor: b.borde, borderRadius: '0 3px 3px 0' }} />
            )}
          </Box>
          <Typography variant="body2" sx={{ fontWeight: 650, textAlign: 'right', color: b.valor ? 'text.primary' : 'text.secondary' }}>{b.valor}</Typography>
        </Box>
      ))}
    </Box>
  );
}
