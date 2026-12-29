import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import {
  Alert, Autocomplete, Box, Button, Chip, Tab, Tabs, TextField, Typography,
} from '@mui/material';
import { Download } from '../../components/iconos';
import { DataGrid, type GridColDef } from '@mui/x-data-grid';
import { useExpedientesStore } from '../../store/expedientesStore';
import { useSettingsStore } from '../../store/settingsStore';
import { useAuthStore } from '../../store/authStore';
import { ExpedienteStatus } from '../../types';
import type { Expediente } from '../../types';
import { fmtDate } from '../../utils/date';
import { can, type Capacidad } from '../../utils/permisos';
import { colorEstado } from '../../utils/estados';
import { alpha } from '@mui/material/styles';
import Barras from '../../components/Barras';
import Cifras from '../../components/Cifras';
import Encabezado from '../../components/Encabezado';
import EstadoChip from '../../components/EstadoChip';
import { Panel, Seccion } from '../../components/Panel';
import { entidadKey } from '../../utils/documento';
import { evaluarArt52, llegadosNoPresentados, porLlegar } from '../../utils/art52';
import {
  reporteClientes, reporteDigitadores, reporteGestores, historialProductos, historialToCsv, paraEstadisticas,
  type FilaCliente, type FilaStaff, type FilaHistorial,
} from '../../utils/reportes';
import { guardarArchivo } from '../../utils/guardarArchivo';

/** A product bought every month is on dozens of expedientes: the latest ones, and the rest on request. */
const EXPEDIENTES_POR_PRODUCTO = 3;

/** Rows as tall as their chips need, with the other cells centred beside them. */
const ALTO_LIBRE = {
  getRowHeight: () => 'auto' as const,
  sx: {
    '& .MuiDataGrid-cell': { display: 'flex', alignItems: 'center', py: 1, minHeight: 48, whiteSpace: 'normal', lineHeight: 1.4 },
    '& .MuiDataGrid-cell--textRight': { justifyContent: 'flex-end' },
  },
};

const money = (n: number) => `$${n.toLocaleString(undefined, { maximumFractionDigits: 0 })}`;

export default function ReportsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const todos = useExpedientesStore((s) => s.expedientes);
  const expedientes = useMemo(() => paraEstadisticas(todos), [todos]);
  const diasArt52 = useSettingsStore((s) => s.diasArt52);
  const role = useAuthStore((s) => s.user?.role);

  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  /** `entidadKey` of the client chosen, for the clientes report and the product history. */
  const [clienteFiltro, setClienteFiltro] = useState<string | null>(null);
  const [error, setError] = useState('');
  /** Rows of the product history showing all their expedientes. */
  const [completos, setCompletos] = useState<Set<string>>(new Set());
  const alternarCompleto = (id: string) => setCompletos((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; });

  /* Only the tabs this role may see. */
  const tabsDisponibles = useMemo(() => ([
    { key: 'clientes', cap: 'reportes:clientes' as Capacidad, label: t('reports.tabClientes') },
    { key: 'digitador', cap: 'reportes:staff' as Capacidad, label: t('reports.tabDigitador') },
    { key: 'gestor', cap: 'reportes:staff' as Capacidad, label: t('reports.tabGestor') },
    { key: 'productos', cap: 'reportes:productos' as Capacidad, label: t('reports.tabProductos') },
    { key: 'estatus', cap: 'reportes:estatus' as Capacidad, label: t('reports.tabEstatus') },
  ].filter((x) => can(role, x.cap))), [role, t]);

  const [tab, setTab] = useState(0);
  const activa = tabsDisponibles[Math.min(tab, tabsDisponibles.length - 1)]?.key;

  const rango = useMemo(() => ({ desde: desde || undefined, hasta: hasta || undefined }), [desde, hasta]);
  const clientes = useMemo(
    () => reporteClientes(expedientes, rango).filter((c) => !clienteFiltro || c.id === clienteFiltro),
    [expedientes, rango, clienteFiltro],
  );
  const digitadores = useMemo(() => reporteDigitadores(expedientes, diasArt52, rango), [expedientes, diasArt52, rango]);
  const gestores = useMemo(() => reporteGestores(expedientes, diasArt52, rango), [expedientes, diasArt52, rango]);
  const historial = useMemo(
    () => historialProductos(expedientes, clienteFiltro ?? undefined),
    [expedientes, clienteFiltro],
  );

  const listaClientes = useMemo(() => {
    const m = new Map<string, string>();
    expedientes.forEach((e) => m.set(entidadKey(e.importador), e.importador.nombre));
    return [...m.entries()].map(([key, nombre]) => ({ key, nombre })).sort((a, b) => a.nombre.localeCompare(b.nombre));
  }, [expedientes]);

  const irAExpediente = (id: string) => navigate(`/expedientes/${id}`);

  /* ---------------- columns ---------------- */
  const colsClientes: GridColDef<FilaCliente>[] = [
    { field: 'cliente', headerName: t('expediente.client'), flex: 1.4, minWidth: 170 },
    { field: 'documento', headerName: t('relacionados.documento'), width: 116 },
    { field: 'expedientes', headerName: t('reports.expedientes'), width: 104, type: 'number' },
    { field: 'expedientesPorMes', headerName: t('reports.expedientesMes'), width: 104, type: 'number' },
    { field: 'contenedores', headerName: t('detail.contenedores'), width: 112, type: 'number' },
    { field: 'contenedoresPorMes', headerName: t('reports.contenedoresMes'), width: 112, type: 'number' },
    { field: 'promedioRenglones', headerName: t('reports.promRenglones'), width: 96, type: 'number' },
    { field: 'promedioContenedores', headerName: t('reports.promContenedores'), width: 112, type: 'number' },
    { field: 'totalCif', headerName: t('reports.totalAmount'), width: 104, type: 'number', valueFormatter: (v: number) => money(v) },
    {
      field: 'ultimos5', headerName: t('reports.ultimos5'), flex: 1.6, minWidth: 260, sortable: false,
      renderCell: (p) => (
        <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap', alignItems: 'center' }}>
          {p.row.ultimos5.map((x) => (
            <Chip key={x.id} size="small" variant="outlined" label={x.reference} onClick={() => irAExpediente(x.id)} sx={{ maxWidth: 150 }} />
          ))}
        </Box>
      ),
    },
  ];

  const colsStaff: GridColDef<FilaStaff>[] = [
    { field: 'nombre', headerName: t('relacionados.nombre'), flex: 1, minWidth: 180 },
    { field: 'expedientes', headerName: t('reports.expedientes'), width: 130, type: 'number' },
    { field: 'renglones', headerName: t('detail.renglones'), width: 130, type: 'number' },
    { field: 'contenedores', headerName: t('detail.contenedores'), width: 140, type: 'number' },
    { field: 'art52', headerName: t('reports.art52'), width: 130, type: 'number' },
  ];

  const colsHistorial: GridColDef<FilaHistorial>[] = [
    { field: 'arancel', headerName: 'ARC', width: 120 },
    { field: 'codigoProducto', headerName: 'COD PROD', width: 120 },
    { field: 'referencia', headerName: 'REF', flex: 1, minWidth: 160 },
    { field: 'descripcion', headerName: t('detail.descripcion'), flex: 1.6, minWidth: 220 },
    { field: 'unidad', headerName: t('detail.unidad'), width: 130 },
    { field: 'pais', headerName: t('detail.paisOrigen'), width: 120 },
    { field: 'suplidor', headerName: t('detail.suplidores'), width: 170 },
    {
      field: 'expedientes', headerName: t('reports.expedientes'), flex: 1.4, minWidth: 240, sortable: false,
      renderCell: (p) => (
        <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap', alignItems: 'center' }}>
          {(completos.has(p.row.id) ? p.row.expedientes : p.row.expedientes.slice(0, EXPEDIENTES_POR_PRODUCTO)).map((x) => (
            <Chip
              key={x.id} size="small" variant="outlined" label={`${x.reference} · ${t(`status.${x.status}`)}`} title={`${x.reference} · ${t(`status.${x.status}`)}`}
              onClick={() => irAExpediente(x.id)} sx={{ maxWidth: 220 }}
            />
          ))}
          {p.row.expedientes.length > EXPEDIENTES_POR_PRODUCTO && (
            <Button size="small" sx={{ py: 0 }} onClick={() => alternarCompleto(p.row.id)}>
              {completos.has(p.row.id) ? t('reports.verMenos') : t('reports.verMas', { count: p.row.expedientes.length - EXPEDIENTES_POR_PRODUCTO })}
            </Button>
          )}
        </Box>
      ),
    },
  ];

  const colsExpediente: GridColDef<Expediente>[] = [
    { field: 'reference', headerName: t('expediente.reference'), flex: 1.2, minWidth: 170 },
    { field: 'importador', headerName: t('expediente.client'), flex: 1.2, minWidth: 170, valueGetter: (_v, row) => row.importador.nombre },
    { field: 'eta', headerName: t('expediente.fechaLlegada'), width: 140, valueGetter: (_v, row) => row.informacionAdicional?.fechaLlegadaReal || row.declaracion.eta, valueFormatter: (v: string) => fmtDate(v) },
    { field: 'status', headerName: t('expediente.status'), width: 240, valueFormatter: (v: string) => t(`status.${v}`), renderCell: (p) => <EstadoChip status={p.row.status} /> },
    { field: 'digitador', headerName: t('expediente.digitador'), width: 150 },
  ];

  /* ---------------- status report data ---------------- */
  const porLlegarList = useMemo(() => porLlegar(expedientes), [expedientes]);
  const llegadosList = useMemo(() => llegadosNoPresentados(expedientes), [expedientes]);
  const conRecargo = useMemo(
    () => llegadosList.filter((e) => evaluarArt52(e, diasArt52).aplica),
    [llegadosList, diasArt52],
  );

  const statusData = useMemo(() => Object.values(ExpedienteStatus).map((s) => ({
    etiqueta: t(`status.${s}`), valor: expedientes.filter((e) => e.status === s).length, color: colorEstado(s).fondo,
    // The lighter levels need an outline to stand off the page.
    borde: alpha(colorEstado(s).texto === '#ffffff' ? colorEstado(s).fondo : colorEstado(s).texto, 0.45),
  })), [expedientes, t]);

  if (tabsDisponibles.length === 0) return <Alert severity="warning">{t('reports.sinAcceso')}</Alert>;

  const selectorCliente = (
    <Autocomplete
      size="small" options={listaClientes} getOptionLabel={(c) => c.nombre} getOptionKey={(c) => c.key} isOptionEqualToValue={(a, b) => a.key === b.key}
      value={listaClientes.find((c) => c.key === clienteFiltro) ?? null} onChange={(_, c) => setClienteFiltro(c?.key ?? null)}
      renderInput={(params) => <TextField {...params} label={t('reports.filterByClient')} placeholder={t('reports.todosLosClientes')} />}
      sx={{ width: 320, maxWidth: '100%' }}
    />
  );
  const rangoFields = (
    <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'flex-end', mb: 3 }}>
      <TextField size="small" type="date" label={t('reports.from')} value={desde} onChange={(e) => setDesde(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
      <TextField size="small" type="date" label={t('reports.to')} value={hasta} onChange={(e) => setHasta(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
      {(desde || hasta) && <Button size="small" onClick={() => { setDesde(''); setHasta(''); }}>{t('common.all')}</Button>}
      {activa === 'clientes' && selectorCliente}
    </Box>
  );

  return (
    <Box>
      <Encabezado titulo={t('reports.title')} />

      <Box sx={{ mb: 2.5 }}>
        <Tabs value={Math.min(tab, tabsDisponibles.length - 1)} onChange={(_, v) => setTab(v)} variant="scrollable" scrollButtons={false}>
          {tabsDisponibles.map((x) => <Tab key={x.key} label={x.label} />)}
        </Tabs>
      </Box>

      {activa === 'clientes' && (
        <Panel><Seccion ancha>
          {rangoFields}
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 1fr) minmax(0, 1fr)' }, gap: 3, mb: 3, alignItems: 'start' }}>
            <Cifras cifras={[{ etiqueta: t('reports.clientesActivos'), valor: clientes.length }, { etiqueta: t('reports.totalAmount'), valor: money(clientes.reduce((acc, c) => acc + c.totalCif, 0)) }]} />
            <Box>
              <Typography variant="subtitle2" sx={{ mb: 1 }}>{t('reports.byClient')}</Typography>
              <Barras barras={clientes.slice(0, 6).map((c) => ({ etiqueta: c.cliente, valor: c.expedientes }))} />
            </Box>
          </Box>
          <DataGrid {...ALTO_LIBRE} rows={clientes} columns={colsClientes} autoHeight disableRowSelectionOnClick pageSizeOptions={[10, 25]} initialState={{ pagination: { paginationModel: { pageSize: 10 } } }} />
        </Seccion></Panel>
      )}

      {(activa === 'digitador' || activa === 'gestor') && (
        <Panel><Seccion ancha>
          {rangoFields}
          {activa === 'digitador' && <Alert severity="info" sx={{ mb: 2 }}>{t('reports.art52Nota', { dias: diasArt52 })}</Alert>}
          <DataGrid
            rows={activa === 'digitador' ? digitadores : gestores}
            columns={activa === 'digitador' ? colsStaff : colsStaff.filter((c) => c.field !== 'art52')}
            autoHeight disableRowSelectionOnClick pageSizeOptions={[10, 25]}
            initialState={{ pagination: { paginationModel: { pageSize: 10 } } }}
          />
        </Seccion></Panel>
      )}

      {activa === 'productos' && (
        <Panel><Seccion ancha>
          <Box sx={{ display: 'flex', gap: 2, mb: 2, flexWrap: 'wrap', alignItems: 'flex-end' }}>
            {selectorCliente}
            <Box sx={{ flexGrow: 1 }} />
            <Button
              variant="outlined" startIcon={<Download />}
              onClick={() => {
                setError('');
                // The mark at the start is what makes Excel read the accents right.
                const csv = new Blob([`\uFEFF${historialToCsv(historial)}`], { type: 'text/csv' });
                guardarArchivo(csv, `historial_productos_${new Date().toISOString().slice(0, 10)}.csv`).catch(() => setError(t('common.errorGuardar')));
              }}
            >
              {t('common.exportCsv')}
            </Button>
          </Box>
          {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
          <Alert severity="info" sx={{ mb: 2 }}>{t('reports.historialNota')}</Alert>
          <DataGrid {...ALTO_LIBRE} rows={historial} columns={colsHistorial} autoHeight disableRowSelectionOnClick pageSizeOptions={[10, 25, 50]} initialState={{ pagination: { paginationModel: { pageSize: 10 } } }} />
        </Seccion></Panel>
      )}

      {activa === 'estatus' && (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          <Cifras
            cifras={[
              { etiqueta: t('reports.porLlegar'), valor: porLlegarList.length },
              { etiqueta: t('reports.llegadosNoPresentados'), valor: llegadosList.length },
              { etiqueta: t('reports.conRecargo'), valor: conRecargo.length, alerta: conRecargo.length > 0 },
            ]}
          />
          <Panel><Seccion ancha titulo={t('reports.byStatus')}><Barras barras={statusData} /></Seccion></Panel>

          <Panel><Seccion ancha titulo={t('reports.porLlegar')}>
            <DataGrid rows={porLlegarList} columns={colsExpediente} autoHeight disableRowSelectionOnClick pageSizeOptions={[5, 10]} initialState={{ pagination: { paginationModel: { pageSize: 5 } } }} onRowClick={(p) => irAExpediente(String(p.id))} />
          </Seccion></Panel>

          <Panel><Seccion ancha titulo={t('reports.llegadosNoPresentados')}>
            <DataGrid rows={llegadosList} columns={colsExpediente} autoHeight disableRowSelectionOnClick pageSizeOptions={[5, 10]} initialState={{ pagination: { paginationModel: { pageSize: 5 } } }} onRowClick={(p) => irAExpediente(String(p.id))} />
          </Seccion></Panel>

          <Panel><Seccion ancha titulo={t('reports.conRecargo')}>
            <Alert severity="warning" sx={{ mb: 2 }}>{t('reports.art52Nota', { dias: diasArt52 })}</Alert>
            <DataGrid rows={conRecargo} columns={colsExpediente} autoHeight disableRowSelectionOnClick pageSizeOptions={[5, 10]} initialState={{ pagination: { paginationModel: { pageSize: 5 } } }} onRowClick={(p) => irAExpediente(String(p.id))} />
          </Seccion></Panel>
        </Box>
      )}
    </Box>
  );
}
