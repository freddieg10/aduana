import { useTranslation } from 'react-i18next';
import { Chip, type ChipProps } from '@mui/material';
import { colorEstado } from '../utils/estados';

type Props = Omit<ChipProps, 'label' | 'color'> & { status: string };

/** A status in the colour of its level, the same everywhere in the app. */
export default function EstadoChip({ status, sx, ...rest }: Props) {
  const { t } = useTranslation();
  const { fondo, texto } = colorEstado(status);
  return (
    <Chip
      size="small"
      label={t(`status.${status}`)}
      {...rest}
      sx={{
        bgcolor: fondo, color: texto, fontWeight: 600,
        '& .MuiChip-icon, & .MuiChip-deleteIcon, & .MuiChip-deleteIcon:hover': { color: 'inherit' },
        '&.MuiChip-clickable:hover, &.MuiChip-clickable.Mui-focusVisible': { bgcolor: fondo, filter: 'brightness(0.95)' },
        ...sx,
      }}
    />
  );
}
