import { useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { Alert, Box, Button } from '@mui/material';
import { Save } from '../../components/iconos';
import { useExpedientesStore } from '../../store/expedientesStore';
import { useAuthStore } from '../../store/authStore';
import type { ExpedienteFormData, Observacion, TipoExpediente } from '../../types';
import { makeObservacion } from '../../utils/observaciones';
import { emptyFormData } from '../../utils/expedienteDefaults';
import { validarExpediente } from '../../utils/validacionExpediente';
import { expedienteConBl } from '../../utils/blUnico';
import { useSettingsStore } from '../../store/settingsStore';
import ExpedienteForm from '../../components/ExpedienteForm';
import ObservationsTimeline from '../../components/ObservationsTimeline';
import TipoChip from '../../components/TipoChip';
import Encabezado from '../../components/Encabezado';
import Volver from '../../components/Volver';
import { Panel, Seccion } from '../../components/Panel';

export default function ExpedienteCreatePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const currentUser = useAuthStore((s) => s.user);
  const create = useExpedientesStore((s) => s.create);

  const tipoFromUrl = (searchParams.get('tipo') as TipoExpediente) || 'importacion';
  const tasaUsd = useSettingsStore((s) => s.tasaUsd);
  const remarkSiga = useSettingsStore((s) => s.remarkSiga);
  /* "Nuevo expediente desde BL" comes with the form filled in from the PDF, to review and save here. */
  const desdeBl = (useLocation().state as { desdeBl?: ExpedienteFormData } | null)?.desdeBl;
  const [form, setForm] = useState<ExpedienteFormData>(() => desdeBl ?? emptyFormData(tipoFromUrl, tasaUsd, remarkSiga));
  const [observaciones, setObservaciones] = useState<Observacion[]>([]);
  const [success, setSuccess] = useState(false);

  const usuario = currentUser?.name ?? 'Usuario';
  const enUso = useExpedientesStore((s) => (success ? undefined : expedienteConBl(form.declaracion.docEmbarque, s.expedientes)));
  const errores = validarExpediente(form, { blEnUso: Boolean(enUso) });

  const handleCreate = () => {
    if (errores.length || success) return;
    create({
      ...form,
      reference: form.reference || form.declaracion.noDeclaracion || form.declaracion.docEmbarque,
      observaciones,
      assignedUserId: currentUser?.id ?? '2',
    });
    setSuccess(true);
    setTimeout(() => navigate('/expedientes'), 1000);
  };

  return (
    <Box>
      <Encabezado
        antes={<Volver a="/expedientes">{t('expediente.title')}</Volver>}
        titulo={t('expediente.newExpediente')}
        detalle={<TipoChip tipo={form.tipoExpediente} />}
        acciones={<>
          <Button variant="outlined" color="inherit" onClick={() => navigate('/expedientes')}>{t('common.cancel')}</Button>
          <Button variant="contained" startIcon={<Save />} onClick={handleCreate} disabled={errores.length > 0}>{t('expediente.save')}</Button>
        </>}
      />

      {success && <Alert severity="success" sx={{ mb: 2 }}>{t('expediente.createSuccess')}</Alert>}

      {desdeBl && !success && <Alert severity="info" sx={{ mb: 2 }}>{t('lectorPdf.revisar')}</Alert>}

      <ExpedienteForm value={form} onChange={setForm} blEnUso={enUso} />

      <Panel sx={{ mt: 3 }}>
        <Seccion>
          <ObservationsTimeline
            items={observaciones}
            onAdd={(texto, publica) => setObservaciones((prev) => [...prev, makeObservacion(usuario, texto, publica)])}
            onTogglePublica={(id) => setObservaciones((prev) => prev.map((o) => (o.id === id ? { ...o, publica: !o.publica } : o)))}
            onEdit={(id, texto) => setObservaciones((prev) => prev.map((o) => (o.id === id ? { ...o, texto } : o)))}
            onDelete={(id) => setObservaciones((prev) => prev.filter((o) => o.id !== id))}
          />
        </Seccion>
      </Panel>

      {errores.length > 0 && (
        <Alert severity="warning" sx={{ mt: 3 }}>
          {t('validacion.titulo')} {errores.map((e) => t(`validacion.${e}`)).join(' · ')}
        </Alert>
      )}

      <Box sx={{ mt: 3, display: 'flex', gap: 2 }}>
        <Button variant="contained" startIcon={<Save />} onClick={handleCreate} disabled={errores.length > 0}>
          {t('expediente.save')}
        </Button>
        <Button variant="outlined" onClick={() => navigate('/expedientes')}>{t('common.cancel')}</Button>
      </Box>
    </Box>
  );
}
