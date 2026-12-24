import { Box, Typography } from '@mui/material';

interface Cifra { etiqueta: string; valor: React.ReactNode; alerta?: boolean }

/** Key figures side by side on one sheet, ruled apart. */
export default function Cifras({ cifras }: { cifras: Cifra[] }) {
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: `repeat(${cifras.length}, minmax(0, 1fr))` }, bgcolor: 'background.paper', border: 1, borderColor: 'divider', borderRadius: 1 }}>
      {cifras.map((c, i) => (
        <Box key={c.etiqueta} sx={(tema) => ({ px: 2.5, py: 1.75, ...(i > 0 && { borderTop: { xs: `1px solid ${tema.palette.divider}`, sm: 0 }, borderLeft: { sm: `1px solid ${tema.palette.divider}` } }) })}>
          <Typography variant="body2" color="textSecondary">{c.etiqueta}</Typography>
          <Typography sx={{ fontSize: '2rem', lineHeight: 1.15, fontWeight: 680, fontStretch: '88%', color: c.alerta ? 'error.main' : 'text.primary' }}>{c.valor}</Typography>
        </Box>
      ))}
    </Box>
  );
}
