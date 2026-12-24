import { useTranslation } from 'react-i18next';
import { Box, Typography } from '@mui/material';
import { alpha } from '@mui/material/styles';
import { ESTADOS_POR_NIVEL, colorEstado, computeProgress, nivelEstado } from '../utils/estados';

interface Props {
  status: string;
  /** The nine stops named, for the header of a file; otherwise a small bar for tables. */
  completa?: boolean;
}

/**
 * How far a file has travelled: one stretch per status level, filled up to where it is, in the
 * colour of that level. The same drawing stands for progress everywhere in the app.
 */
export default function Ruta({ status, completa = false }: Props) {
  const { t } = useTranslation();
  const nivel = nivelEstado(status);
  const pct = computeProgress(status);
  const { fondo, texto } = colorEstado(status);
  const terminado = nivel === ESTADOS_POR_NIVEL.length - 1;

  if (!completa) {
    return (
      <Box role="progressbar" aria-valuenow={pct} aria-label={t(`status.${status}`)} sx={{ display: 'flex', alignItems: 'center', gap: 1.25, width: '100%' }}>
        <Box sx={{ display: 'flex', gap: '2px', flexGrow: 1, minWidth: 72, maxWidth: 150 }}>
          {ESTADOS_POR_NIVEL.map((_, i) => (
            <Box
              key={i}
              sx={{ flex: 1, height: 9, borderRadius: '1px', border: 1, borderColor: i <= nivel ? alpha(texto === '#ffffff' ? fondo : texto, 0.45) : 'divider', bgcolor: i <= nivel ? fondo : 'transparent' }}
            />
          ))}
        </Box>
        <Typography variant="caption" sx={{ width: 36, textAlign: 'right', fontWeight: 600 }}>{pct}%</Typography>
      </Box>
    );
  }

  const actualTexto = `${t(`status.${status}`)} · ${pct}%`;
  return (
    <Box>
      <Box component="ol" sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gridTemplateColumns: `repeat(${ESTADOS_POR_NIVEL.length}, minmax(0, 1fr))`, gap: '3px' }}>
        {ESTADOS_POR_NIVEL.map((estados, i) => {
          const actual = i === nivel;
          return (
            <Box component="li" key={estados[0]} aria-current={actual ? 'step' : undefined}>
              <Box sx={{ height: 10, bgcolor: actual ? fondo : i < nivel ? 'primary.main' : 'divider', border: actual ? 1 : 0, borderColor: alpha(terminado ? fondo : texto, 0.6) }} />
              <Typography
                variant="caption"
                sx={{ display: { xs: 'none', md: 'block' }, mt: 0.75, pr: 1, lineHeight: 1.3, fontStretch: '88%', color: i <= nivel ? 'text.primary' : 'text.secondary', fontWeight: actual ? 700 : 450 }}
              >
                {actual ? actualTexto : estados.map((s) => t(`status.${s}`)).join(' / ')}
              </Typography>
            </Box>
          );
        })}
      </Box>
      {/* No room for nine names on a phone: only where it is. */}
      <Typography variant="body2" sx={{ display: { md: 'none' }, mt: 1, fontWeight: 650 }}>{actualTexto}</Typography>
    </Box>
  );
}
