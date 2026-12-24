import { Box, Typography } from '@mui/material';

/** The app's mark: a container seen from the side, with its door bars at the right end. */
export default function Marca({ color = 'inherit', tamano = 1.125 }: { color?: string; tamano?: number }) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, color }}>
      <Box component="svg" viewBox="0 0 30 18" aria-hidden sx={{ height: `${tamano}em`, width: 'auto', fontSize: '1rem', display: 'block' }}>
        <path fill="#F05A3C" d="M0 0h30v18H0z" />
        <path fill="#B8371C" d="M0 0h30v2.4H0zM0 15.6h30V18H0z" />
        <path stroke="#B8371C" strokeWidth="1.7" d="M4.5 2.4v13.2M8.5 2.4v13.2M12.5 2.4v13.2M16.5 2.4v13.2" />
        <path fill="#fff" d="M22 2.4h1.3v13.2H22zM26 2.4h1.3v13.2H26z" />
      </Box>
      <Typography component="span" sx={{ fontSize: `${tamano}rem`, fontWeight: 720, fontStretch: '88%', lineHeight: 1 }}>Aduana</Typography>
    </Box>
  );
}
