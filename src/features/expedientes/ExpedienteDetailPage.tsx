import { useState } from 'react';
import { Link as RouterLink, useNavigate, useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import {
  Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, Typography,
} from '@mui/material';
import { ArrowBack, Article, Delete, Save } from '../../components/iconos';
import { useExpedientesStore } from '../../store/expedientesStore';
import { useAuthStore } from '../../store/authStore';
import type { ExpedienteFormData } from '../../types';
import { fmtDate } from '../../utils/date';
import { toFormData } from '../../utils/expedienteDefaults';
import { validarExpediente } from '../../utils/validacionExpediente';
import { claveBl, expedienteConBl } from '../../utils/blUnico';
import CopiarTexto from '../../components/CopiarTexto';
import ExpedienteForm from '../../components/ExpedienteForm';
import ObservationsTimeline from '../../components/ObservationsTimeline';
import HojaRegistroDialog from '../../components/HojaRegistroDialog';
import Ruta from '../../components/Ruta';
import { Panel, Seccion } from '../../components/Panel';
import { BARRA } from '../../theme';
import TipoChip from '../../components/TipoChip';

/*
 * Keyed by id: links from the notification bell, the dashboard or the reports go from one
 * detail page straight to another without leaving the route, and the form state would
 * otherwise keep the previous expediente — which Save would then write over the new one.
 */
export default function ExpedienteDetailPage() {
  const { id } = useParams<{ id: string }>();
  return <ExpedienteDetalle key={id} id={id} />;
}

function ExpedienteDetalle({ id }: { id: string | undefined }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const expediente = useExpedientesStore((s) => s.expedientes.find((e) => e.id === id));
  const currentUser = useAuthStore((s) => s.user);
  const update = useExpedientesStore((s) => s.update);
  const remove = useExpedientesStore((s) => s.remove);
  const addObservacion = useExpedientesStore((s) => s.addObservacion);
  const updateObservacion = useExpedientesStore((s) => s.updateObservacion);
  const removeObservacion = useExpedientesStore((s) => s.removeObservacion);
  const toggleObservacionPublica = useExpedientesStore((s) => s.toggleObservacionPublica);

  const [form, setForm] = useState<ExpedienteFormData | null>(() => (expediente ? toFormData(expediente) : null));
  const enUso = useExpedientesStore((s) => expedienteConBl(form?.declaracion.docEmbarque ?? '', s.expedientes, id));
  const [saved, setSaved] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [hojaOpen, setHojaOpen] = useState(false);

  if (!expediente || !form) {
    return (
      <Box>
        <Alert severity="error">{t('expediente.noResults')}</Alert>
        <Button sx={{ mt: 2 }} onClick={() => navigate('/expedientes')}>{t('common.cancel')}</Button>
      </Box>
    );
  }

  const usuario = currentUser?.name ?? 'Usuario';
  /* Two files that shared a BL from before can still be saved; what is not allowed is taking a number in use. */
  const blCambiado = claveBl(form.declaracion.docEmbarque) !== claveBl(expediente.declaracion.docEmbarque);
  const errores = validarExpediente(form, { blEnUso: Boolean(enUso) && blCambiado });

  const handleSave = () => {
    if (errores.length) return;
    update(expediente.id, form);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const handleDelete = () => { remove(expediente.id); navigate('/expedientes'); };

  const dato = (etiqueta: string, valor: React.ReactNode) => (
    <Box>
      <Typography variant="caption" color="textSecondary" sx={{ display: 'block' }}>{etiqueta}</Typography>
      <Typography variant="body2" component="div" sx={{ fontWeight: 600 }}>{valor || '—'}</Typography>
    </Box>
  );

  return (
    <Box>
      {/* The name of the file and Guardar stay in view; the rest of its cover scrolls away. */}
      <Panel
        sx={{
          position: { md: 'sticky' }, top: BARRA.alto, zIndex: 5, mt: { md: -3 }, borderTop: { md: 0 }, borderBottomLeftRadius: 0, borderBottomRightRadius: 0, borderTopLeftRadius: { md: 0 }, borderTopRightRadius: { md: 0 },
          display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap', px: { xs: 2, md: 3 }, py: 1.25,
        }}
      >
        <IconButton component={RouterLink} to="/expedientes" edge="start" title={t('expediente.volver')} aria-label={t('expediente.volver')}><ArrowBack /></IconButton>
        <Typography variant="h5" component="h1" sx={{ flexGrow: 1, minWidth: 0, overflowWrap: 'anywhere' }}>{expediente.reference}</Typography>
        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
          <Button color="error" startIcon={<Delete />} onClick={() => setDeleteConfirmOpen(true)}>{t('expediente.delete')}</Button>
          <Button variant="outlined" color="inherit" startIcon={<Article />} onClick={() => setHojaOpen(true)}>{t('detail.hojaRegistro')}</Button>
          <Button variant="contained" startIcon={<Save />} onClick={handleSave} disabled={errores.length > 0}>{t('expediente.save')}</Button>
        </Box>
      </Panel>
      <Panel sx={{ mb: 2.5, borderTop: 0, borderTopLeftRadius: 0, borderTopRightRadius: 0, px: { xs: 2, md: 3 }, py: 2 }}>
        <Box sx={{ display: 'flex', columnGap: 5, rowGap: 1.5, flexWrap: 'wrap', mb: 2.25 }}>
          {dato(t('expediente.tipo'), <TipoChip tipo={form.tipoExpediente} />)}
          {dato(t('expediente.client'), form.importador.nombre)}
          {dato(t('detail.docEmbarque'), <CopiarTexto texto={form.declaracion.docEmbarque} />)}
          {dato(t('detail.eta'), form.declaracion.etaPendiente ? t('detail.etaPendiente') : fmtDate(form.declaracion.eta))}
          {dato(t('expediente.digitador'), form.digitador)}
          {dato(t('expediente.gestor'), form.gestor)}
        </Box>
        <Ruta status={form.status} completa />
      </Panel>

      {form.tipoExpediente === 'preliquidacion' && (
        <Alert
          severity="info" sx={{ mb: 2 }}
          action={<Button color="inherit" size="small" onClick={() => setForm({ ...form, tipoExpediente: 'importacion' })}>{t('expediente.convertirImportacion')}</Button>}
        >
          {t('expediente.preliquidacionNota')}
        </Alert>
      )}
      {saved && <Alert severity="success" sx={{ mb: 2 }}>{t('expediente.saveSuccess')}</Alert>}

      <ExpedienteForm value={form} onChange={setForm} blEnUso={enUso} />

      {errores.length > 0 && (
        <Alert severity="warning" sx={{ mt: 2 }}>
          {t('validacion.titulo')} {errores.map((e) => t(`validacion.${e}`)).join(' · ')}
        </Alert>
      )}

      {/* Observations persist immediately; they are not part of the Save button. */}
      <Panel sx={{ mt: 3 }}>
        <Seccion>
          <ObservationsTimeline
            items={expediente.observaciones}
            onAdd={(texto, publica) => addObservacion(expediente.id, usuario, texto, publica)}
            onEdit={(obsId, texto) => updateObservacion(expediente.id, obsId, texto)}
            onDelete={(obsId) => removeObservacion(expediente.id, obsId)}
            onTogglePublica={(obsId) => toggleObservacionPublica(expediente.id, obsId)}
          />
        </Seccion>
      </Panel>

      {hojaOpen && <HojaRegistroDialog expediente={expediente} onClose={() => setHojaOpen(false)} />}

      <Dialog open={deleteConfirmOpen} onClose={() => setDeleteConfirmOpen(false)}>
        <DialogTitle>{t('expediente.delete')}</DialogTitle>
        <DialogContent>{t('expediente.confirmDelete')}</DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteConfirmOpen(false)}>{t('common.cancel')}</Button>
          <Button color="error" variant="contained" onClick={handleDelete}>{t('expediente.delete')}</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
