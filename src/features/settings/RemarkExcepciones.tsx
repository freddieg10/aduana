import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Autocomplete, Box, Button, Collapse, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, TextField, Typography } from '@mui/material';
import { Add, Delete, Save, Visibility, VisibilityOff } from '../../components/iconos';
import type { Cliente } from '../../types';
import { useRelacionadosStore } from '../../store/relacionadosStore';
import { useSettingsStore } from '../../store/settingsStore';
import { clienteKey } from '../../utils/documento';
import type { ExcepcionRemark } from '../../utils/remarkSiga';

const MAXIMO = 1000;

/** One client's own text. A draft until saved, like the standard one. */
function Excepcion({ excepcion, onEliminar }: { excepcion: ExcepcionRemark; onEliminar: () => void }) {
  const { t } = useTranslation();
  const guardar = useSettingsStore((s) => s.setRemarkExcepcion);
  const [texto, setTexto] = useState(excepcion.texto);
  const cambiado = texto.trim() !== excepcion.texto;
  return (
    <Box sx={{ py: 2, borderTop: 1, borderColor: 'divider' }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
        <Typography variant="subtitle2" sx={{ flexGrow: 1 }}>
          {excepcion.nombre} <Typography component="span" variant="caption" color="textSecondary">{excepcion.clienteKey.replace(':', ' ')}</Typography>
        </Typography>
        {cambiado && <Button size="small" startIcon={<Save />} disabled={!texto.trim()} onClick={() => { guardar({ ...excepcion, texto: texto.trim() }); setTexto(texto.trim()); }}>{t('expediente.save')}</Button>}
        <IconButton size="small" onClick={onEliminar} title={t('expediente.delete')} aria-label={`${t('expediente.delete')}: ${excepcion.nombre}`}><Delete fontSize="small" /></IconButton>
      </Box>
      <TextField
        fullWidth multiline minRows={2} value={texto} onChange={(e) => setTexto(e.target.value)} helperText={`${texto.length}/${MAXIMO}`}
        slotProps={{ htmlInput: { maxLength: MAXIMO, 'aria-label': `${t('detail.observacionSiga')}: ${excepcion.nombre}` } }}
      />
    </Box>
  );
}

/**
 * The clients whose DUAs carry another Observación SIGA than the standard one. The list is folded
 * until asked for, because it can grow long (Samuel, 2026-12-29).
 */
export default function RemarkExcepciones() {
  const { t } = useTranslation();
  const clientes = useRelacionadosStore((s) => s.clientes);
  const { remarkSiga, remarkExcepciones, setRemarkExcepcion, removeRemarkExcepcion } = useSettingsStore();
  const [abierto, setAbierto] = useState(false);
  const [nueva, setNueva] = useState<{ cliente: Cliente | null; texto: string } | null>(null);
  const [eliminar, setEliminar] = useState<ExcepcionRemark | null>(null);

  const sinExcepcion = clientes.filter((c) => !remarkExcepciones.some((x) => x.clienteKey === clienteKey(c)));
  const agregar = () => {
    if (!nueva?.cliente || !nueva.texto.trim()) return;
    setRemarkExcepcion({ clienteKey: clienteKey(nueva.cliente), nombre: nueva.cliente.nombre, texto: nueva.texto.trim() });
    setNueva(null);
    setAbierto(true);
  };

  return (
    <Box sx={{ mt: 3 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
        <Box sx={{ flexGrow: 1 }}>
          <Typography variant="subtitle1">{t('settings.excepciones')} ({remarkExcepciones.length})</Typography>
          <Typography variant="caption" color="textSecondary">{t('settings.excepcionesHint')}</Typography>
        </Box>
        {remarkExcepciones.length > 0 && (
          <Button size="small" startIcon={abierto ? <VisibilityOff /> : <Visibility />} onClick={() => setAbierto(!abierto)} aria-expanded={abierto}>
            {t(abierto ? 'settings.ocultarExcepciones' : 'settings.mostrarExcepciones')}
          </Button>
        )}
        <Button size="small" variant="outlined" startIcon={<Add />} disabled={Boolean(nueva) || !sinExcepcion.length} onClick={() => setNueva({ cliente: null, texto: remarkSiga })}>
          {t('settings.agregarExcepcion')}
        </Button>
      </Box>

      {nueva && (
        <Box sx={{ mt: 2, p: 2, border: 1, borderColor: 'lineaFuerte', borderRadius: 1, bgcolor: 'realce' }}>
          <Autocomplete
            options={sinExcepcion} getOptionLabel={(c) => c.nombre} getOptionKey={(c) => c.id} isOptionEqualToValue={(a, b) => a.id === b.id}
            value={nueva.cliente} onChange={(_, cliente) => setNueva({ ...nueva, cliente })}
            renderInput={(params) => <TextField {...params} autoFocus label={t('expediente.client')} />} sx={{ mb: 2, maxWidth: 480 }}
          />
          <TextField
            fullWidth multiline minRows={2} label={t('detail.observacionSiga')} value={nueva.texto} onChange={(e) => setNueva({ ...nueva, texto: e.target.value })}
            helperText={`${nueva.texto.length}/${MAXIMO}`} slotProps={{ htmlInput: { maxLength: MAXIMO } }}
          />
          <Box sx={{ display: 'flex', gap: 1, mt: 1 }}>
            <Button variant="contained" startIcon={<Save />} disabled={!nueva.cliente || !nueva.texto.trim()} onClick={agregar}>{t('expediente.save')}</Button>
            <Button onClick={() => setNueva(null)}>{t('common.cancel')}</Button>
          </Box>
        </Box>
      )}

      <Collapse in={abierto && remarkExcepciones.length > 0} unmountOnExit>
        <Box sx={{ mt: 2 }}>
          {remarkExcepciones.map((x) => <Excepcion key={x.clienteKey} excepcion={x} onEliminar={() => setEliminar(x)} />)}
        </Box>
      </Collapse>

      {eliminar && (
        <Dialog open onClose={() => setEliminar(null)}>
          <DialogTitle>{t('expediente.delete')}</DialogTitle>
          <DialogContent>{t('settings.confirmarEliminarExcepcion', { cliente: eliminar.nombre })}</DialogContent>
          <DialogActions>
            <Button onClick={() => setEliminar(null)}>{t('common.cancel')}</Button>
            <Button color="error" variant="contained" onClick={() => { removeRemarkExcepcion(eliminar.clienteKey); setEliminar(null); }}>{t('expediente.delete')}</Button>
          </DialogActions>
        </Dialog>
      )}
    </Box>
  );
}
