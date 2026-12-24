import { Box, Typography, type BoxProps } from '@mui/material';

/** A white sheet ruled with hairlines. Its sections (`Seccion`) stack one under the other. */
export function Panel({ children, sx, ...rest }: BoxProps) {
  return (
    <Box sx={[{ bgcolor: 'background.paper', border: 1, borderColor: 'divider', borderRadius: 1, '& > * + .seccion': { borderTop: 1, borderColor: 'divider' } }, ...(Array.isArray(sx) ? sx : [sx])]} {...rest}>
      {children}
    </Box>
  );
}

interface SeccionProps {
  titulo?: React.ReactNode;
  ayuda?: React.ReactNode;
  acciones?: React.ReactNode;
  children: React.ReactNode;
  /** Title on top instead of in the margin: for tables, which need the width. */
  ancha?: boolean;
}

/**
 * One section of a form: its name and what it is for in the margin, its fields beside them. On
 * a narrow screen the margin goes on top.
 */
export function Seccion({ titulo, ayuda, acciones, children, ancha = false }: SeccionProps) {
  const cabecera = (titulo || ayuda || acciones) && (
    <Box sx={{ display: 'flex', flexDirection: ancha ? 'row' : 'column', alignItems: ancha ? 'center' : 'flex-start', gap: ancha ? 2 : 1.25, mb: ancha ? 1.75 : 0 }}>
      <Box sx={{ flexGrow: ancha ? 1 : 0 }}>
        {titulo && <Typography variant="h6" component="h2">{titulo}</Typography>}
        {ayuda && <Typography variant="caption" color="textSecondary" sx={{ display: 'block', mt: 0.5 }}>{ayuda}</Typography>}
      </Box>
      {acciones}
    </Box>
  );
  return (
    <Box
      component="section" className="seccion"
      sx={{
        p: { xs: 2, md: 3 },
        ...(!ancha && cabecera && { display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: '210px minmax(0, 1fr)' }, gap: { xs: 2, md: 4 } }),
      }}
    >
      {cabecera}
      <Box sx={{ minWidth: 0 }}>{children}</Box>
    </Box>
  );
}
