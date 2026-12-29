import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Box, Button, TextField, Typography } from '@mui/material';
import { DataGrid, type GridColDef, type GridRowSelectionModel } from '@mui/x-data-grid';
import { TableView } from './iconos';
import type { ExpedienteFormData, Partida } from '../types';
import { nombreUnidad } from '../data/catalogos';
import { guardarArchivo } from '../utils/guardarArchivo';
import { nombreConBl } from '../utils/nombreArchivo';
import { faltanEnVuce, planillaVuce } from '../utils/planillaVuce';
import { suplidorDePartida } from '../utils/suplidores';
import { validarVuce } from '../utils/vuce';

/** A renglón as the table shows it: what each filter looks into. */
interface Fila {
  id: string;
  n: number;
  codigoPartida: string;
  codigoProducto: string;
  descripcion: string;
  paisOrigen: string;
  unidad: string;
  cantidad: number;
  valorFob: number;
  pesoKg: number;
  suplidor: string;
  permiso: string;
}

type Campo = Exclude<keyof Fila, 'id'>;

const norm = (v: string | number) => String(v).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
/** Renglones named one by one in the warning; beyond these only the count. */
const MAX_AVISOS = 8;

/**
 * The renglones of the expediente, to choose which go into the workbook VUCE takes. Each column
 * has its search box under the title, and what is ticked stays ticked while filtering.
 */
export default function PlanillaVuce({ value }: { value: ExpedienteFormData }) {
  const { t } = useTranslation();
  const [filtros, setFiltros] = useState<Partial<Record<Campo, string>>>({});
  const [seleccion, setSeleccion] = useState<GridRowSelectionModel>({ type: 'include', ids: new Set() });
  const [aviso, setAviso] = useState<{ severidad: 'success' | 'error'; texto: string } | null>(null);
  const { partidas, suplidores } = value;

  const filas = useMemo<Fila[]>(() => {
    const permisos = new Map(validarVuce(partidas).map((h) => [h.partida.id, h.permiso]));
    return partidas.map((p, i) => ({
      id: p.id, n: i + 1, codigoPartida: p.codigoPartida, codigoProducto: p.codigoProducto, descripcion: p.descripcion, paisOrigen: p.paisOrigen,
      unidad: nombreUnidad(p.unidad), cantidad: p.cantidad, valorFob: p.valorFob, pesoKg: p.pesoKg, suplidor: suplidorDePartida(p, suplidores), permiso: permisos.get(p.id) ?? '',
    }));
  }, [partidas, suplidores]);
  const visibles = filas.filter((f) => (Object.entries(filtros) as [Campo, string][]).every(([campo, texto]) => norm(f[campo]).includes(norm(texto.trim()))));

  /* In the order of the expediente, whatever order they were ticked or sorted in. */
  const elegidas: Partida[] = partidas.filter((p) => seleccion.ids.has(p.id));
  const incompletas = elegidas.map((p) => ({ n: partidas.indexOf(p) + 1, falta: faltanEnVuce(p) })).filter((x) => x.falta.length > 0);
  const conPermiso = filas.filter((f) => f.permiso);
  const marcar = (ids: Iterable<string>) => setSeleccion({ type: 'include', ids: new Set(ids) });

  const generar = async () => {
    setAviso(null);
    try {
      const r = await guardarArchivo(planillaVuce(elegidas), nombreConBl('PLANILLA_VUCE', value, 'xlsx'));
      if (r !== 'cancelado') setAviso({ severidad: 'success', texto: t('vucePlanilla.guardada', { count: elegidas.length }) });
    } catch {
      setAviso({ severidad: 'error', texto: t('common.errorGuardar') });
    }
  };

  const columna = (field: Campo, titulo: string, resto: Partial<GridColDef<Fila>>): GridColDef<Fila> => ({
    field, headerName: titulo, disableColumnMenu: true, filterable: false, ...resto,
    renderHeader: () => (
      <Box sx={{ width: '100%', py: 0.75 }}>
        <Box sx={{ mb: 0.5, overflow: 'hidden', textOverflow: 'ellipsis', textAlign: resto.type === 'number' ? 'right' : 'left' }}>{titulo}</Box>
        {/* The grid listens on its headers for sorting and for the keyboard: neither is for the search box. */}
        <TextField
          size="small" fullWidth value={filtros[field] ?? ''} onChange={(e) => setFiltros((f) => ({ ...f, [field]: e.target.value }))}
          onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()} onMouseDown={(e) => e.stopPropagation()}
          placeholder={field === 'n' ? undefined : t('common.buscar')} slotProps={{ htmlInput: { 'aria-label': t('vucePlanilla.filtrar', { columna: titulo }) } }}
          sx={{ '& input': { py: 0.5, fontWeight: 400 } }}
        />
      </Box>
    ),
  });
  const cifra = (decimales: number) => (v: number) => v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: decimales });
  const columnas: GridColDef<Fila>[] = [
    columna('n', '#', { width: 60, type: 'number' }),
    columna('codigoPartida', t('detail.codigoPartida'), { width: 114 }),
    columna('codigoProducto', t('detail.codigoProducto'), { width: 120 }),
    columna('descripcion', t('detail.descripcion'), { flex: 1, minWidth: 200 }),
    columna('paisOrigen', t('detail.paisOrigen'), { width: 112 }),
    columna('unidad', t('detail.unidad'), { width: 116 }),
    columna('cantidad', t('detail.cantidad'), { width: 98, type: 'number', valueFormatter: cifra(4) }),
    columna('valorFob', t('detail.valorFob'), { width: 100, type: 'number', valueFormatter: cifra(2) }),
    columna('pesoKg', t('detail.pesoKg'), { width: 96, type: 'number', valueFormatter: cifra(2) }),
    columna('suplidor', t('detail.suplidor'), { width: 130 }),
    columna('permiso', t('detail.vucePermiso'), { width: 130 }),
  ];

  if (partidas.length === 0) return <Alert severity="info">{t('vucePlanilla.sinRenglones')}</Alert>;
  return (
    <Box>
      <Box sx={{ display: 'flex', gap: 1, mb: 1, flexWrap: 'wrap', alignItems: 'center' }}>
        <Button size="small" onClick={() => marcar([...seleccion.ids as Set<string>, ...visibles.map((f) => f.id)])} disabled={!visibles.length}>
          {t(visibles.length < filas.length ? 'vucePlanilla.marcarVisibles' : 'detail.seleccionarTodo', { count: visibles.length })}
        </Button>
        {conPermiso.length > 0 && <Button size="small" onClick={() => marcar(conPermiso.map((f) => f.id))}>{t('vucePlanilla.marcarConPermiso', { count: conPermiso.length })}</Button>}
        {elegidas.length > 0 && <Button size="small" onClick={() => marcar([])}>{t('detail.quitarSeleccion')}</Button>}
        {visibles.length < filas.length && <Button size="small" onClick={() => setFiltros({})}>{t('vucePlanilla.quitarFiltros')}</Button>}
        <Box sx={{ flexGrow: 1 }} />
        <Typography variant="body2" color="textSecondary">{t('vucePlanilla.elegidos', { n: elegidas.length, total: partidas.length })}</Typography>
        <Button variant="contained" startIcon={<TableView />} disabled={!elegidas.length} onClick={generar}>{t('vucePlanilla.generar')}</Button>
      </Box>
      {aviso && <Alert severity={aviso.severidad} onClose={() => setAviso(null)} sx={{ mb: 1.5 }}>{aviso.texto}</Alert>}
      {incompletas.length > 0 && (
        <Alert severity="warning" sx={{ mb: 1.5 }}>
          {t('vucePlanilla.incompletos', { count: incompletas.length })}
          <ul style={{ margin: '4px 0 0 16px', padding: 0 }}>
            {incompletas.slice(0, MAX_AVISOS).map(({ n, falta }) => (
              <li key={n}>{t('vucePlanilla.renglon', { n })}: {falta.map((f) => t(`vucePlanilla.falta_${f}`)).join(', ')}</li>
            ))}
            {incompletas.length > MAX_AVISOS && <li>{t('vucePlanilla.yMas', { count: incompletas.length - MAX_AVISOS })}</li>}
          </ul>
        </Alert>
      )}
      <DataGrid
        rows={visibles} columns={columnas} autoHeight density="compact" columnHeaderHeight={76}
        checkboxSelection disableRowSelectionExcludeModel keepNonExistentRowsSelected
        rowSelectionModel={seleccion} onRowSelectionModelChange={setSeleccion}
        pageSizeOptions={[25, 50, 100]} initialState={{ pagination: { paginationModel: { pageSize: 25 } } }}
        sx={{ border: 1, borderColor: 'divider', '& .MuiDataGrid-columnHeaderTitleContainerContent': { width: '100%' } }}
      />
    </Box>
  );
}
