import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Alert, Box, Button, Card, CardContent, Chip, Grid, IconButton, InputAdornment, MenuItem,
  Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography, Paper,
} from '@mui/material';
import { Add, Delete, RestartAlt, Save } from '@mui/icons-material';
import { useSettingsStore, type TarifaServicio } from '../../store/settingsStore';
import { fmtDateTime } from '../../utils/date';
import { REMARK_ESTANDAR } from '../../data/catalogos';
import NumberField from '../../components/NumberField';

/**
 * The standard Observación SIGA: what a new expediente (or an imported one) carries as the DUA's
 * Remark. Held as a draft until saved, so a half-typed sentence never reaches a new file.
 */
function RemarkSiga() {
  const { t } = useTranslation();
  const remarkSiga = useSettingsStore((s) => s.remarkSiga);
  const setRemarkSiga = useSettingsStore((s) => s.setRemarkSiga);
  const [draft, setDraft] = useState(remarkSiga);
  const [guardado, setGuardado] = useState(false);
  const guardar = () => {
    setRemarkSiga(draft.trim());
    setDraft(draft.trim());
    setGuardado(true);
    setTimeout(() => setGuardado(false), 2500);
  };
  return (
    <Card sx={{ mb: 3 }}>
      <CardContent>
        <Typography variant="h6" gutterBottom>{t('settings.remarkSiga')}</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{t('settings.remarkSigaHint')}</Typography>
        {guardado && <Alert severity="success" sx={{ mb: 2 }}>{t('expediente.saveSuccess')}</Alert>}
        <TextField
          fullWidth multiline minRows={2} label={t('detail.observacionSiga')}
          value={draft} onChange={(e) => setDraft(e.target.value)}
          helperText={`${draft.length}/1000`}
          slotProps={{ htmlInput: { maxLength: 1000 } }}
        />
        <Box sx={{ display: 'flex', gap: 1, mt: 1 }}>
          <Button variant="contained" startIcon={<Save />} onClick={guardar} disabled={draft.trim() === remarkSiga}>
            {t('expediente.save')}
          </Button>
          <Button startIcon={<RestartAlt />} onClick={() => setDraft(REMARK_ESTANDAR)} disabled={draft === REMARK_ESTANDAR}>
            {t('settings.remarkSigaOriginal')}
          </Button>
        </Box>
      </CardContent>
    </Card>
  );
}

/** Editable list of names (digitadores / gestores). */
function ListaNombres({ titulo, nombres, onChange }: { titulo: string; nombres: string[]; onChange: (n: string[]) => void }) {
  const { t } = useTranslation();
  const [nuevo, setNuevo] = useState('');
  const agregar = () => {
    const v = nuevo.trim();
    if (!v || nombres.includes(v)) return;
    onChange([...nombres, v]);
    setNuevo('');
  };
  return (
    <Card>
      <CardContent>
        <Typography variant="h6" gutterBottom>{titulo}</Typography>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mb: 2 }}>
          {nombres.map((n) => (
            <Chip key={n} label={n} onDelete={() => onChange(nombres.filter((x) => x !== n))} />
          ))}
          {nombres.length === 0 && <Typography variant="body2" color="text.secondary">{t('settings.sinNombres')}</Typography>}
        </Box>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <TextField
            size="small" fullWidth placeholder={t('settings.nuevoNombre')}
            value={nuevo} onChange={(e) => setNuevo(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') agregar(); }}
          />
          <Button variant="outlined" startIcon={<Add />} onClick={agregar} disabled={!nuevo.trim()}>{t('common.confirm')}</Button>
        </Box>
      </CardContent>
    </Card>
  );
}

export default function SettingsPage() {
  const { t } = useTranslation();
  const {
    tasaUsd, tasaUsdActualizada, diasArt52, tarifario, iscMontos, digitadores, gestores,
    setTasaUsd, setDiasArt52, setIscMontos, addTarifa, updateTarifa, removeTarifa, setDigitadores, setGestores,
  } = useSettingsStore();

  const [tasaDraft, setTasaDraft] = useState(String(tasaUsd));
  const [diasDraft, setDiasDraft] = useState(String(diasArt52));
  const [guardado, setGuardado] = useState(false);

  const guardarGenerales = () => {
    const tasa = Number(tasaDraft);
    const dias = Number(diasDraft);
    if (tasa > 0) setTasaUsd(tasa);
    if (dias > 0) setDiasArt52(Math.round(dias));
    setGuardado(true);
    setTimeout(() => setGuardado(false), 2500);
  };

  const upd = (id: string, patch: Partial<TarifaServicio>) => updateTarifa(id, patch);

  return (
    <Box>
      <Typography variant="h4" sx={{ fontWeight: 800 }} gutterBottom>{t('settings.title')}</Typography>

      {guardado && <Alert severity="success" sx={{ mb: 2 }}>{t('expediente.saveSuccess')}</Alert>}

      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Typography variant="h6" gutterBottom>{t('settings.generales')}</Typography>
          <Grid container spacing={2} sx={{ alignItems: 'flex-start' }}>
            <Grid size={{ xs: 12, sm: 4 }}>
              <TextField
                fullWidth type="number" label={t('settings.tasaUsd')}
                value={tasaDraft} onChange={(e) => setTasaDraft(e.target.value)}
                slotProps={{ input: { startAdornment: <InputAdornment position="start">RD$</InputAdornment> } }}
                helperText={tasaUsdActualizada ? t('settings.tasaActualizada', { fecha: fmtDateTime(tasaUsdActualizada) }) : t('settings.tasaNunca')}
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 4 }}>
              <TextField
                fullWidth type="number" label={t('settings.diasArt52')}
                value={diasDraft} onChange={(e) => setDiasDraft(e.target.value)}
                helperText={t('settings.diasArt52Hint')}
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 4 }}>
              <Button variant="contained" startIcon={<Save />} onClick={guardarGenerales} sx={{ mt: 1 }}>
                {t('expediente.save')}
              </Button>
            </Grid>
          </Grid>
          <Alert severity="info" sx={{ mt: 2 }}>{t('settings.tasaAutoNota')}</Alert>
        </CardContent>
      </Card>

      <RemarkSiga />

      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Typography variant="h6" gutterBottom>{t('settings.isc')}</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{t('settings.iscHint')}</Typography>
          <Grid container spacing={2}>
            {(['alcoholPorLitro', 'cajetilla20', 'cajetilla10'] as const).map((k) => (
              <Grid size={{ xs: 12, sm: 4 }} key={k}>
                <NumberField
                  fullWidth label={t(`settings.isc_${k}`)}
                  value={iscMontos[k]} onChange={(n) => setIscMontos({ [k]: n })}
                  slotProps={{ input: { startAdornment: <InputAdornment position="start">RD$</InputAdornment> }, htmlInput: { step: 0.01, min: 0 } }}
                />
              </Grid>
            ))}
          </Grid>
        </CardContent>
      </Card>

      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Typography variant="h6" gutterBottom>{t('settings.tarifario')}</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{t('settings.tarifarioHint')}</Typography>
          <TableContainer component={Paper} variant="outlined">
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>{t('settings.servicio')}</TableCell>
                  <TableCell align="right">{t('settings.precio')}</TableCell>
                  <TableCell>{t('settings.moneda')}</TableCell>
                  <TableCell>{t('settings.notas')}</TableCell>
                  <TableCell width={50} />
                </TableRow>
              </TableHead>
              <TableBody>
                {tarifario.map((tf) => (
                  <TableRow key={tf.id}>
                    <TableCell><TextField size="small" variant="standard" fullWidth value={tf.servicio} onChange={(e) => upd(tf.id, { servicio: e.target.value })} /></TableCell>
                    <TableCell align="right"><NumberField size="small" variant="standard" value={tf.precio} onChange={(n) => upd(tf.id, { precio: n })} sx={{ width: 110 }} /></TableCell>
                    <TableCell>
                      <TextField select size="small" variant="standard" value={tf.moneda} onChange={(e) => upd(tf.id, { moneda: e.target.value as TarifaServicio['moneda'] })} sx={{ width: 90 }}>
                        <MenuItem value="DOP">DOP</MenuItem>
                        <MenuItem value="USD">USD</MenuItem>
                      </TextField>
                    </TableCell>
                    <TableCell><TextField size="small" variant="standard" fullWidth value={tf.notas} onChange={(e) => upd(tf.id, { notas: e.target.value })} /></TableCell>
                    <TableCell>
                      <IconButton size="small" color="error" onClick={() => removeTarifa(tf.id)}><Delete fontSize="small" /></IconButton>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
          <Button size="small" startIcon={<Add />} sx={{ mt: 1 }} onClick={() => addTarifa({ servicio: '', precio: 0, moneda: 'DOP', notas: '' })}>
            {t('settings.addTarifa')}
          </Button>
        </CardContent>
      </Card>

      <Grid container spacing={3}>
        <Grid size={{ xs: 12, md: 6 }}><ListaNombres titulo={t('expediente.digitador')} nombres={digitadores} onChange={setDigitadores} /></Grid>
        <Grid size={{ xs: 12, md: 6 }}><ListaNombres titulo={t('expediente.gestor')} nombres={gestores} onChange={setGestores} /></Grid>
      </Grid>
    </Box>
  );
}
