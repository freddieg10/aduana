import { useNavigate, useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import {
  Alert, Box, Button, Grid, Table, TableBody, TableCell, TableHead, TableRow, Typography,
} from '@mui/material';
import { ArrowBack } from '../../components/iconos';
import { useAuthStore } from '../../store/authStore';
import { useExpedientesStore } from '../../store/expedientesStore';
import { fmtDate } from '../../utils/date';
import { entidadKey } from '../../utils/documento';
import { nombreUnidad } from '../../data/catalogos';
import EstadoChip from '../../components/EstadoChip';
import Encabezado from '../../components/Encabezado';
import Volver from '../../components/Volver';
import { Panel, Seccion } from '../../components/Panel';
import Ruta from '../../components/Ruta';
import ObservationsTimeline from '../../components/ObservationsTimeline';


function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <Box>
      <Typography variant="caption" color="textSecondary" sx={{ display: 'block' }}>{label}</Typography>
      <Typography variant="body2" sx={{ fontWeight: 600 }}>{value || '—'}</Typography>
    </Box>
  );
}

/** Read-only view of one expediente for the client who owns it. */
export default function ClientPortalDetailPage() {
  const { t } = useTranslation();
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const expediente = useExpedientesStore((s) => s.expedientes.find((e) => e.id === id));

  if (!expediente || !user?.clienteKey || entidadKey(expediente.importador) !== user.clienteKey) {
    return (
      <Box>
        <Alert severity="error">{t('expediente.noResults')}</Alert>
        <Button sx={{ mt: 2 }} startIcon={<ArrowBack />} onClick={() => navigate('/portal')}>{t('portal.backToList')}</Button>
      </Box>
    );
  }

  const d = expediente.declaracion;

  return (
    <Box>
      <Encabezado antes={<Volver a="/portal">{t('portal.backToList')}</Volver>} titulo={expediente.reference} acciones={<EstadoChip status={expediente.status} size="medium" />} />

      <Panel sx={{ mb: 3 }}><Seccion ancha titulo={t('portal.statusTimeline')}><Ruta status={expediente.status} completa /></Seccion></Panel>

      <Grid container spacing={3}>
        <Grid size={{ xs: 12, md: 7 }}>
          <Panel sx={{ mb: 3 }}><Seccion ancha titulo={<>{t('detail.declaracion')}</>}>
              <Grid container spacing={2}>
                <Grid size={{ xs: 6, sm: 4 }}><Field label="ETA" value={d.etaPendiente ? t('detail.etaPendiente') : fmtDate(d.eta)} /></Grid>
                <Grid size={{ xs: 6, sm: 4 }}><Field label={t('detail.noDeclaracion')} value={d.noDeclaracion} /></Grid>
                <Grid size={{ xs: 6, sm: 4 }}><Field label={t('detail.docEmbarque')} value={d.docEmbarque} /></Grid>
                <Grid size={{ xs: 6, sm: 4 }}><Field label={t('detail.tipoDespacho')} value={d.tipoDespacho} /></Grid>
                <Grid size={{ xs: 6, sm: 4 }}><Field label={t('detail.administracionNombre')} value={d.administracionNombre} /></Grid>
                <Grid size={{ xs: 6, sm: 4 }}><Field label={t('detail.paisProcedenciaNombre')} value={d.paisProcedenciaNombre} /></Grid>
                <Grid size={{ xs: 6, sm: 4 }}><Field label={t('detail.puertoEntrada')} value={d.puertoEntrada} /></Grid>
                <Grid size={{ xs: 6, sm: 4 }}><Field label={t('detail.regimenAduanero')} value={expediente.regimenAduanero.nombre} /></Grid>
                <Grid size={{ xs: 6, sm: 4 }}><Field label={t('detail.valorCifTotal')} value={`$${expediente.valores.valorCifTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}`} /></Grid>
                <Grid size={{ xs: 6, sm: 4 }}><Field label={t('expediente.gestor')} value={expediente.gestor} /></Grid>
              </Grid>
            </Seccion></Panel>

          {expediente.contenedores.length > 0 && (
            <Panel sx={{ mb: 3 }}><Seccion ancha titulo={<>{t('detail.contenedores')}</>}>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>{t('detail.tipoContenedor')}</TableCell>
                      <TableCell>{t('detail.noContenedor')}</TableCell>
                      <TableCell>{t('detail.sello1')}</TableCell>
                      <TableCell>{t('detail.sello2')}</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {expediente.contenedores.map((c) => (
                      <TableRow key={c.id}>
                        <TableCell>{c.tipo}</TableCell><TableCell>{c.numero}</TableCell><TableCell>{c.sello1}</TableCell><TableCell>{c.sello2}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Seccion></Panel>
          )}

          <Panel sx={{ mb: 3 }}><Seccion ancha titulo={<>{t('detail.renglones')} ({expediente.partidas.length})</>}>
              <Box sx={{ overflowX: 'auto' }}>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>{t('detail.codigoPartida')}</TableCell>
                      <TableCell>{t('detail.descripcion')}</TableCell>
                      <TableCell align="right">{t('detail.cantidad')}</TableCell>
                      <TableCell>{t('detail.unidad')}</TableCell>
                      <TableCell>{t('detail.paisOrigen')}</TableCell>
                      <TableCell align="right">{t('detail.valorFob')}</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {expediente.partidas.map((p) => (
                      <TableRow key={p.id}>
                        <TableCell>{p.codigoPartida}</TableCell>
                        <TableCell>{p.descripcion}</TableCell>
                        <TableCell align="right">{p.cantidad}</TableCell>
                        <TableCell>{nombreUnidad(p.unidad)}</TableCell>
                        <TableCell>{p.paisOrigen}</TableCell>
                        <TableCell align="right">{p.valorFob.toLocaleString(undefined, { minimumFractionDigits: 2 })}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Box>
            </Seccion></Panel>
        </Grid>

        <Grid size={{ xs: 12, md: 5 }}>
          <Panel sx={{ mb: 3 }}><Seccion ancha>
              <ObservationsTimeline items={expediente.observaciones.filter((o) => o.publica)} readOnly />
            </Seccion></Panel>
        </Grid>
      </Grid>
    </Box>
  );
}
