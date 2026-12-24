import { useMemo } from 'react';
import { useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { Alert, Box, ButtonBase, Typography } from '@mui/material';
import { useAuthStore } from '../../store/authStore';
import { useExpedientesStore } from '../../store/expedientesStore';
import { useRelacionadosStore } from '../../store/relacionadosStore';
import { ExpedienteStatus } from '../../types';
import { fmtDate } from '../../utils/date';
import { clienteKey, entidadKey } from '../../utils/documento';
import { paraEstadisticas } from '../../utils/reportes';
import EstadoChip from '../../components/EstadoChip';
import TipoChip from '../../components/TipoChip';
import Cifras from '../../components/Cifras';
import Encabezado from '../../components/Encabezado';
import { Panel } from '../../components/Panel';
import Ruta from '../../components/Ruta';

/**
 * Client portal landing: read-only list of the expedientes whose importador matches the
 * logged-in client's document key. See docs/CLIENT_PORTAL.md for the design.
 */
export default function ClientPortalPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const expedientes = useExpedientesStore((s) => s.expedientes);
  const cliente = useRelacionadosStore((s) => s.clientes.find((c) => clienteKey(c) === user?.clienteKey));

  const mine = useMemo(
    () => expedientes
      .filter((e) => user?.clienteKey && entidadKey(e.importador) === user.clienteKey)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [expedientes, user],
  );

  if (!user?.clienteKey) {
    return <Alert severity="warning">{t('portal.notLinked')}</Alert>;
  }

  /* Pre-liquidaciones are listed but, as everywhere, they do not count. */
  const contables = paraEstadisticas(mine);
  const active = contables.filter((e) => e.status !== ExpedienteStatus.Completo);
  const done = contables.filter((e) => e.status === ExpedienteStatus.Completo);

  return (
    <Box>
      <Encabezado titulo={t('portal.welcome', { nombre: cliente?.nombre ?? user.name })} detalle={t('portal.intro')} />

      <Cifras
        cifras={[
          { etiqueta: t('portal.active'), valor: active.length },
          { etiqueta: t('dashboard.completed'), valor: done.length },
          { etiqueta: t('dashboard.totalExpedientes'), valor: contables.length },
        ]}
      />

      <Typography variant="h6" component="h2" sx={{ mt: 4, mb: 1.5 }}>{t('portal.myExpedientes')}</Typography>
      {mine.length === 0 && <Typography color="textSecondary">{t('portal.noExpedientes')}</Typography>}
      {mine.length > 0 && (
        <Panel>
          {mine.map((e, i) => (
            <ButtonBase
              key={e.id} onClick={() => navigate(`/portal/${e.id}`)}
              sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 2.2fr) minmax(0, 1.2fr) 230px' }, gap: { xs: 1.25, md: 3 }, alignItems: 'center', justifyItems: 'start', width: '100%', textAlign: 'left', px: { xs: 2, md: 3 }, py: 2, borderTop: i ? 1 : 0, borderColor: 'divider', '&:hover': { bgcolor: 'action.hover' } }}
            >
              <Box>
                <Typography variant="subtitle1" sx={{ fontWeight: 660 }}>{e.reference}</Typography>
                <Typography variant="body2" color="textSecondary">
                  {t('detail.docEmbarque')}: {e.declaracion.docEmbarque || '—'} · ETA: {e.declaracion.etaPendiente ? t('detail.etaPendiente') : fmtDate(e.declaracion.eta)}
                </Typography>
              </Box>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap', fontSize: '0.875rem' }}>
                <EstadoChip status={e.status} />
                <TipoChip tipo={e.tipoExpediente} />
              </Box>
              <Box sx={{ width: '100%' }}><Ruta status={e.status} /></Box>
            </ButtonBase>
          ))}
        </Panel>
      )}
    </Box>
  );
}
