import { Box, Button, ButtonBase, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from '@mui/material';
import { alpha } from '@mui/material/styles';
import { useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useExpedientesStore } from '../../store/expedientesStore';
import { useNotificationStore } from '../../store/notificationStore';
import { ExpedienteStatus } from '../../types';
import type { Expediente } from '../../types';
import { fmtDate, fmtDateTime } from '../../utils/date';
import { ESTADOS_POR_NIVEL, NIVEL_ESTADO, colorEstado, nivelEstado } from '../../utils/estados';
import { compararPorEta } from '../../utils/eta';
import { paraEstadisticas } from '../../utils/reportes';
import Encabezado from '../../components/Encabezado';
import EstadoChip from '../../components/EstadoChip';
import { Panel, Seccion } from '../../components/Panel';
import Ruta from '../../components/Ruta';

const PRESENTADO = NIVEL_ESTADO[ExpedienteStatus.Presentado];
const COMPLETO = NIVEL_ESTADO[ExpedienteStatus.Completo];

/** Pendientes: not filed yet. En progreso: filed and not finished. */
const TRAMOS = [
  { clave: 'pending', desde: 0, hasta: PRESENTADO - 1 },
  { clave: 'inProgress', desde: PRESENTADO, hasta: COMPLETO - 1 },
  { clave: 'completed', desde: COMPLETO, hasta: COMPLETO },
] as const;

const FILAS = 12;

/** Where every file stands: how many are at each level, in the order they move through them. */
function Recorrido({ expedientes }: { expedientes: Expediente[] }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const porNivel = ESTADOS_POR_NIVEL.map((_, n) => expedientes.filter((e) => nivelEstado(e.status) === n).length);
  return (
    <Panel sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '4fr 4fr 1.15fr' }, mb: 3 }}>
      {TRAMOS.map((tramo, i) => {
        const niveles = porNivel.map((cuantos, nivel) => ({ cuantos, nivel })).slice(tramo.desde, tramo.hasta + 1);
        return (
          <Box key={tramo.clave} sx={{ borderLeft: { lg: i ? 1 : 0 }, borderTop: { xs: i ? 1 : 0, lg: 0 }, borderColor: { xs: 'divider', lg: 'lineaFuerte' }, display: 'flex', flexDirection: 'column' }}>
            <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 1.25, px: 2, pt: 1.75, pb: 1.25 }}>
              <Typography sx={{ fontSize: '2.5rem', lineHeight: 1, fontWeight: 690, fontStretch: '84%' }}>{niveles.reduce((s, n) => s + n.cuantos, 0)}</Typography>
              <Typography variant="subtitle1">{t(`dashboard.${tramo.clave}`)}</Typography>
            </Box>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: `repeat(${Math.min(2, niveles.length)}, minmax(0, 1fr))`, sm: `repeat(${niveles.length}, minmax(0, 1fr))` }, flexGrow: 1 }}>
              {niveles.map(({ cuantos, nivel }) => {
                const { fondo, texto } = colorEstado(ESTADOS_POR_NIVEL[nivel][0]);
                return (
                  <ButtonBase
                    key={nivel} onClick={() => navigate(`/expedientes?nivel=${nivel}`)} title={t('dashboard.verNivel')}
                    sx={{ flexDirection: 'column', alignItems: 'stretch', justifyContent: 'flex-start', textAlign: 'left', bgcolor: fondo, color: texto, px: 1.5, py: 1.25, minHeight: 104, opacity: cuantos ? 1 : 0.55, '&:hover': { opacity: 1, boxShadow: `inset 0 0 0 2px ${alpha(texto, 0.7)}` } }}
                  >
                    <Box component="span" sx={{ fontSize: '1.625rem', fontWeight: 690, fontStretch: '84%', lineHeight: 1.1 }}>{cuantos}</Box>
                    {ESTADOS_POR_NIVEL[nivel].map((s) => <Box component="span" key={s} sx={{ fontSize: '0.8125rem', lineHeight: 1.3, mt: 0.5, fontWeight: 550, fontStretch: '88%' }}>{t(`status.${s}`)}</Box>)}
                  </ButtonBase>
                );
              })}
            </Box>
          </Box>
        );
      })}
    </Panel>
  );
}

export default function DashboardPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const todos = useExpedientesStore((s) => s.expedientes);
  const notifications = useNotificationStore((s) => s.notifications);
  const markRead = useNotificationStore((s) => s.markRead);

  const expedientes = paraEstadisticas(todos);
  const activos = expedientes.filter((e) => e.status !== ExpedienteStatus.Completo).sort((a, b) => compararPorEta(a, b, 'asc'));

  return (
    <Box>
      <Encabezado titulo={t('dashboard.title')} detalle={t('dashboard.resumen', { count: expedientes.length })} />
      <Recorrido expedientes={expedientes} />

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'minmax(0, 2.4fr) minmax(280px, 1fr)' }, gap: 3, alignItems: 'start' }}>
        <Panel>
          <Seccion
            ancha titulo={t('dashboard.progressOverview')}
            acciones={activos.length > FILAS && <Button size="small" onClick={() => navigate('/expedientes')}>{t('dashboard.verTodos', { count: activos.length })}</Button>}
          >
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>{t('expediente.fechaLlegada')}</TableCell>
                    <TableCell>{t('expediente.descripcion')}</TableCell>
                    <TableCell>{t('expediente.client')}</TableCell>
                    <TableCell>{t('expediente.status')}</TableCell>
                    <TableCell sx={{ width: 210 }}>{t('expediente.progress')}</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {activos.slice(0, FILAS).map((e) => (
                    <TableRow key={e.id} hover onClick={() => navigate(`/expedientes/${e.id}`)} sx={{ cursor: 'pointer', '& td': { py: 1.1 } }}>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>{e.declaracion.etaPendiente ? t('detail.etaPendiente') : fmtDate(e.declaracion.eta)}</TableCell>
                      <TableCell sx={{ fontWeight: 620 }}>{e.reference}</TableCell>
                      <TableCell>{e.importador.nombre}</TableCell>
                      <TableCell><EstadoChip status={e.status} /></TableCell>
                      <TableCell><Ruta status={e.status} /></TableCell>
                    </TableRow>
                  ))}
                  {activos.length === 0 && <TableRow><TableCell colSpan={5} sx={{ color: 'text.secondary' }}>{t('expediente.noResults')}</TableCell></TableRow>}
                </TableBody>
              </Table>
            </TableContainer>
          </Seccion>
        </Panel>

        <Panel>
          <Seccion ancha titulo={t('notifications.title')}>
            {notifications.length === 0 && <Typography variant="body2" color="textSecondary">{t('notifications.noNotifications')}</Typography>}
            {notifications.map((n, i) => {
              const exp = todos.find((e) => e.id === n.expedienteId);
              return (
                <ButtonBase
                  key={n.id} disabled={!exp} onClick={() => { markRead(n.id); navigate(`/expedientes/${n.expedienteId}`); }}
                  sx={{ display: 'grid', gridTemplateColumns: '10px 1fr', alignItems: 'start', gap: 1.25, width: '100%', textAlign: 'left', py: 1.25, borderTop: i ? 1 : 0, borderColor: 'divider', '&:hover .mensaje': { textDecoration: 'underline' } }}
                >
                  <Box sx={{ width: 9, height: 9, mt: 0.75, bgcolor: `${n.type}.main`, opacity: n.read ? 0.35 : 1 }} />
                  <Box>
                    <Typography className="mensaje" variant="body2" sx={{ fontWeight: n.read ? 400 : 620 }}>{n.message}</Typography>
                    <Typography variant="caption" color="textSecondary">{exp ? `${exp.reference} · ${exp.importador.nombre} · ` : ''}{fmtDateTime(n.createdAt)}</Typography>
                  </Box>
                </ButtonBase>
              );
            })}
          </Seccion>
        </Panel>
      </Box>
    </Box>
  );
}
