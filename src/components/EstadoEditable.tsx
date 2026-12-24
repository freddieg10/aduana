import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ListSubheader, Menu, MenuItem } from '@mui/material';
import { ArrowDropDown } from './iconos';
import type { Expediente, ExpedienteStatus } from '../types';
import { ORDEN_ESTADOS, estadoPermitido } from '../utils/estados';
import EstadoChip from './EstadoChip';
import PuntoEstado from './PuntoEstado';

interface Props {
  expediente: Pick<Expediente, 'status' | 'declaracion'>;
  onChange: (status: ExpedienteStatus) => void;
}

/**
 * The status chip of the expedientes list: click it to change the status without opening the
 * file. The rule is the form's: from Presentado on the file needs its No. Declaración.
 */
export default function EstadoEditable({ expediente, onChange }: Props) {
  const { t } = useTranslation();
  const [ancla, setAncla] = useState<HTMLElement | null>(null);
  const { status, declaracion } = expediente;
  const abrir = (e: React.MouseEvent<HTMLElement>) => setAncla(e.currentTarget.closest<HTMLElement>('.MuiChip-root') ?? e.currentTarget);
  return (
    <>
      <EstadoChip
        status={status} onClick={abrir} onDelete={abrir} deleteIcon={<ArrowDropDown />}
        title={t('expediente.cambiarEstado')} aria-haspopup="menu" sx={{ maxWidth: '100%' }}
      />
      <Menu open={Boolean(ancla)} anchorEl={ancla} onClose={() => setAncla(null)}>
        {ORDEN_ESTADOS.map((s) => (
          <MenuItem
            key={s} dense selected={s === status} disabled={s !== status && !estadoPermitido(s, declaracion.noDeclaracion)}
            onClick={() => { setAncla(null); if (s !== status) onChange(s); }}
          >
            <PuntoEstado status={s} />{t(`status.${s}`)}
          </MenuItem>
        ))}
        {!declaracion.noDeclaracion.trim() && (
          <ListSubheader sx={{ lineHeight: 1.4, py: 1, maxWidth: 280 }}>{t('detail.estadoRequiereNoDeclaracion')}</ListSubheader>
        )}
      </Menu>
    </>
  );
}
