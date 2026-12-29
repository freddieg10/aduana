import { createContext, useContext, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, ListItemIcon, ListItemText, MenuItem, Tooltip, Typography } from '@mui/material';
import { alpha } from '@mui/material/styles';
import { Add, ArrowBack, ArrowForward, ContentCopy, Delete, DeleteSweep, DragIndicator, RestartAlt, SelectAll, TableView, Upload, Visibility, WarningAmber } from './iconos';
import {
  DataGrid, GridColumnMenu, gridFilteredSortedRowIdsSelector, useGridApiRef,
  type GridColDef, type GridColumnMenuItemProps, type GridColumnMenuProps, type GridRowSelectionModel,
} from '@mui/x-data-grid';
import type { Partida } from '../types';
import { UNIDADES } from '../data/catalogos';
import { COUNTRIES } from '../data/countries';
import { exigeArticuloRegistrado } from '../data/subpartidasNoTemporales';
import { emptyPartida, tieneDetalle, withDerived } from '../utils/partida';
import { parsePartidas, readFileAsArrayBuffer } from '../utils/excel';
import { descargarPlanillaBase } from '../utils/descargarPlanilla';
import PartidaDetailDialog from './PartidaDetailDialog';
import { cargarPreferencias, guardarPreferencias, moverAntesDe, moverUnPaso, ordenarColumnas, type PreferenciasColumnas } from '../utils/preferenciasColumnas';

interface Props {
  partidas: Partida[];
  /** Supplier names the detail dialog offers. */
  suplidores: string[];
  onChange: (partidas: Partida[]) => void;
}

/** The subpartida does not admit temporary products and the line has no registered code yet. */
const faltaCodigoProducto = (p: Partida) => exigeArticuloRegistrado(p.codigoPartida) && !p.codigoProducto.trim();

/** Editable numbers show 0 as an empty cell, so there is no default 0 to delete before typing. */
const numeroEditable = (campo: 'cantidad' | 'valorFob' | 'pesoKg'): Partial<GridColDef<Partida>> => ({
  type: 'number',
  editable: true,
  valueGetter: (v: number) => v || null,
  valueSetter: (v: number | null, row: Partida) => ({ ...row, [campo]: Number(v) || 0 }),
});

const GRID = 'renglones';
const FIJAS = ['acciones'];

/** What the header and the column menu need to move columns; provided by the grid below. */
const MoverColumnas = createContext<{
  soltar: (campo: string, destino: string) => void;
  paso: (campo: string, paso: -1 | 1) => void;
  restablecer: () => void;
} | null>(null);

/**
 * A header that can be dragged onto another one. The free DataGrid has no column reordering,
 * so this is it: native drag and drop on the title, which leaves the grid's own click-to-sort,
 * menu and resize handle alone.
 */
function EncabezadoMovible({ campo, titulo }: { campo: string; titulo: string }) {
  const { t } = useTranslation();
  const mover = useContext(MoverColumnas);
  const [encima, setEncima] = useState(false);
  const TIPO = 'application/x-aduana-columna';
  return (
    <Box
      draggable
      title={t('detail.arrastrarColumna')}
      onDragStart={(e) => { e.dataTransfer.setData(TIPO, campo); e.dataTransfer.effectAllowed = 'move'; }}
      onDragOver={(e) => { if (e.dataTransfer.types.includes(TIPO)) { e.preventDefault(); setEncima(true); } }}
      onDragLeave={() => setEncima(false)}
      onDrop={(e) => {
        e.preventDefault();
        setEncima(false);
        const origen = e.dataTransfer.getData(TIPO);
        if (origen && origen !== campo) mover?.soltar(origen, campo);
      }}
      sx={{
        display: 'flex', alignItems: 'center', gap: 0.25, width: '100%', cursor: 'grab', fontWeight: 500,
        overflow: 'hidden', whiteSpace: 'nowrap', borderRadius: 0.5,
        outline: encima ? 2 : 0, outlineStyle: 'dashed', outlineColor: 'primary.main',
      }}
    >
      <DragIndicator sx={{ fontSize: 14, opacity: 0.45, flexShrink: 0 }} />
      <Box component="span" sx={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{titulo}</Box>
    </Box>
  );
}

/** Column-menu entries to move a column without dragging, and to undo the arrangement. */
function ItemMoverColumna({ colDef, onClick }: GridColumnMenuItemProps) {
  const { t } = useTranslation();
  const mover = useContext(MoverColumnas);
  if (!mover || FIJAS.includes(colDef.field)) return null;
  const hacer = (accion: () => void) => (e: React.MouseEvent<HTMLElement>) => { accion(); onClick(e); };
  return (
    <>
      <MenuItem onClick={hacer(() => mover.paso(colDef.field, -1))}>
        <ListItemIcon><ArrowBack fontSize="small" /></ListItemIcon>
        <ListItemText>{t('detail.moverIzquierda')}</ListItemText>
      </MenuItem>
      <MenuItem onClick={hacer(() => mover.paso(colDef.field, 1))}>
        <ListItemIcon><ArrowForward fontSize="small" /></ListItemIcon>
        <ListItemText>{t('detail.moverDerecha')}</ListItemText>
      </MenuItem>
      <MenuItem onClick={hacer(mover.restablecer)}>
        <ListItemIcon><RestartAlt fontSize="small" /></ListItemIcon>
        <ListItemText>{t('detail.restablecerColumnas')}</ListItemText>
      </MenuItem>
    </>
  );
}

function MenuColumna(props: GridColumnMenuProps) {
  return <GridColumnMenu {...props} slots={{ columnMenuMoverItem: ItemMoverColumna }} slotProps={{ columnMenuMoverItem: { displayOrder: 5 } }} />;
}

/**
 * The renglones of an expediente as a data grid: columns can be resized and filtered, cells
 * are edited in place (double click or Enter), and the per-line detail opens from the eye.
 */
export default function RenglonesGrid({ partidas, suplidores, onChange }: Props) {
  const { t } = useTranslation();
  const fileRef = useRef<HTMLInputElement>(null);
  const [detalleId, setDetalleId] = useState<string | null>(null);
  const [seleccion, setSeleccion] = useState<GridRowSelectionModel>({ type: 'include', ids: new Set() });
  const [borrado, setBorrado] = useState<'seleccionados' | 'todos' | null>(null);
  const apiRef = useGridApiRef();
  const [importError, setImportError] = useState('');
  const [importWarning, setImportWarning] = useState('');
  const [prefs, setPrefsState] = useState<PreferenciasColumnas>(() => cargarPreferencias(GRID));
  /*
   * Always a functional update: the grid keeps the width callback from an earlier render, and
   * building on that render's prefs would save stale widths over a newer column order.
   */
  const actualizarPrefs = (cambio: (p: PreferenciasColumnas) => PreferenciasColumnas) =>
    setPrefsState((anterior) => { const nuevas = cambio(anterior); guardarPreferencias(GRID, nuevas); return nuevas; });

  const reemplazar = (p: Partida) => onChange(partidas.map((x) => (x.id === p.id ? withDerived(p) : x)));
  const clonar = (id: string) => {
    const i = partidas.findIndex((x) => x.id === id);
    const next = [...partidas];
    next.splice(i + 1, 0, { ...partidas[i], id: crypto.randomUUID() });
    onChange(next);
  };
  const borrar = (id: string) => onChange(partidas.filter((x) => x.id !== id));

  const importar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportError('');
    setImportWarning('');
    try {
      const { partidas: nuevas, unmappedHeaders, sinHojaRenglones } = parsePartidas(await readFileAsArrayBuffer(file));
      if (sinHojaRenglones) { setImportError(t('detail.sinHojaRenglones')); return; }
      onChange([...partidas, ...nuevas]);
      if (unmappedHeaders.length) setImportWarning(t('detail.unmappedColumns', { cols: unmappedHeaders.join(', ') }));
    } catch {
      setImportError(t('importExport.parseError'));
    }
  };

  const definiciones = useMemo<GridColDef<Partida>[]>(() => [
    // First, so the warning and the eye stay in view however wide the other columns get.
    {
      field: 'acciones', headerName: '', width: 140, sortable: false, filterable: false, disableColumnMenu: true, resizable: false,
      renderCell: ({ row }) => (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.25, height: '100%' }}>
          {/* The slot is kept on every row so the eye lines up whether or not the warning shows. */}
          {faltaCodigoProducto(row) ? (
            <Tooltip title={t('detail.renglonRequiereCodigo')}>
              <WarningAmber fontSize="small" color="warning" aria-label={t('detail.renglonRequiereCodigo')} sx={{ mx: 0.5 }} />
            </Tooltip>
          ) : <Box sx={{ width: 20, mx: 0.5, flexShrink: 0 }} />}
          <IconButton size="small" color={tieneDetalle(row) ? 'primary' : 'default'} onClick={() => setDetalleId(row.id)} title={t('detail.detalleRenglon')}>
            <Visibility fontSize="small" />
          </IconButton>
          <IconButton size="small" onClick={() => clonar(row.id)} title={t('detail.cloneRenglon')}><ContentCopy fontSize="small" /></IconButton>
          <IconButton size="small" color="error" onClick={() => borrar(row.id)} title={t('expediente.delete')}><Delete fontSize="small" /></IconButton>
        </Box>
      ),
    },
    { field: 'codigoPartida', headerName: t('detail.codigoPartida'), width: 120, editable: true },
    { field: 'codigoProducto', headerName: t('detail.codigoProducto'), width: 130, editable: true },
    { field: 'descripcion', headerName: t('detail.descripcion'), flex: 1, minWidth: 220, editable: true },
    { field: 'organico', headerName: t('detail.organico'), type: 'boolean', width: 105, editable: true },
    { field: 'cantidad', headerName: t('detail.cantidad'), width: 110, ...numeroEditable('cantidad') },
    {
      field: 'unidad', headerName: t('detail.unidad'), width: 160, editable: true, type: 'singleSelect',
      valueOptions: UNIDADES.map((u) => ({ value: u.codigo, label: `${u.nombre} (${u.codigo})` })),
    },
    {
      field: 'paisOrigen', headerName: t('detail.paisOrigen'), width: 150, editable: true, type: 'singleSelect',
      valueOptions: COUNTRIES.map((c) => c.nombre),
    },
    { field: 'valorFob', headerName: t('detail.valorFob'), width: 120, ...numeroEditable('valorFob') },
    {
      field: 'unitario', headerName: t('detail.unitario'), type: 'number', width: 110, description: t('detail.unitarioAuto'),
      valueFormatter: (v: number) => (v ? v.toLocaleString(undefined, { minimumFractionDigits: 4, maximumFractionDigits: 4 }) : ''),
    },
    {
      field: 'pesoKg', headerName: t('detail.pesoKg'), width: 110, description: t('detail.pesoColumna'), ...numeroEditable('pesoKg'),
      // Typing a weight makes it the line's own; emptying it gives the line back its share.
      valueSetter: (v: number | null, row) => ({ ...row, pesoKg: Number(v) || 0, pesoCalculado: false }),
      cellClassName: ({ row }) => (row.pesoCalculado ? 'peso-prorrateado' : ''),
    },
    { field: 'facturaDva', headerName: t('detail.facturaDva'), width: 110, editable: true },
    // clonar/borrar close over the current partidas, so the columns follow them.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  ], [t, partidas]);

  /*
   * The user's order and widths are applied on top of the definitions. Widths live in state, not
   * only inside the grid, because the definitions are rebuilt on every edit and a rebuilt column
   * would otherwise snap back to its default width.
   */
  const ordenDe = (p: PreferenciasColumnas) => ordenarColumnas(definiciones, p.orden, FIJAS).filter((c) => !FIJAS.includes(c.field)).map((c) => c.field);
  const columnas = ordenarColumnas(definiciones, prefs.orden, FIJAS).map((c): GridColDef<Partida> => {
    const ancho = prefs.anchos[c.field];
    const conAncho = ancho ? { ...c, width: ancho, flex: undefined } : c;
    return FIJAS.includes(c.field) ? conAncho : { ...conAncho, renderHeader: () => <EncabezadoMovible campo={c.field} titulo={c.headerName ?? c.field} /> };
  });
  const mover = {
    soltar: (campo: string, destino: string) => actualizarPrefs((p) => ({ ...p, orden: moverAntesDe(ordenDe(p), campo, destino) })),
    paso: (campo: string, paso: -1 | 1) => actualizarPrefs((p) => ({ ...p, orden: moverUnPaso(ordenDe(p), campo, paso) })),
    restablecer: () => actualizarPrefs(() => ({ orden: [], anchos: {} })),
  };

  /* Lines selected and still there: deleting or importing does not leave stale ids behind. */
  const elegidos = partidas.filter((p) => seleccion.ids.has(p.id));
  /* As the header's checkbox does, a filter in force limits it to what is on screen. */
  const seleccionarTodo = () => setSeleccion({ type: 'include', ids: new Set(gridFilteredSortedRowIdsSelector(apiRef)) });
  const limpiarSeleccion = () => setSeleccion({ type: 'include', ids: new Set() });
  const confirmarBorrado = () => {
    onChange(borrado === 'todos' ? [] : partidas.filter((p) => !seleccion.ids.has(p.id)));
    limpiarSeleccion();
    setBorrado(null);
  };

  const detalle = partidas.find((p) => p.id === detalleId);
  const sinCodigo = partidas.filter(faltaCodigoProducto).length;

  return (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 1, flexWrap: 'wrap' }}>
        <Typography variant="h6" component="h2">{t('detail.renglones')} ({partidas.length})</Typography>
        <Box sx={{ flexGrow: 1 }} />
        <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" hidden onChange={importar} />
        <Button variant="outlined" size="small" startIcon={<Upload />} onClick={() => fileRef.current?.click()}>{t('detail.importRenglonesXlsx')}</Button>
        <Button size="small" startIcon={<TableView />} onClick={() => { descargarPlanillaBase().catch(() => setImportError(t('common.errorGuardar'))); }}>{t('importExport.descargarPlanilla')}</Button>
      </Box>
      <Typography variant="caption" color="textSecondary" sx={{ display: 'block', mb: 1 }}>{t('detail.renglonesHint')}</Typography>
      {importError && <Alert severity="error" sx={{ mb: 2 }}>{importError}</Alert>}
      {importWarning && <Alert severity="warning" sx={{ mb: 2 }} onClose={() => setImportWarning('')}>{importWarning}</Alert>}
      {sinCodigo > 0 && <Alert severity="warning" icon={<WarningAmber />} sx={{ mb: 2 }}>{t('detail.renglonesSinCodigo', { count: sinCodigo })}</Alert>}

      {partidas.length > 0 && (
        <Box sx={{ display: 'flex', gap: 1, mb: 1, flexWrap: 'wrap', alignItems: 'center' }}>
          {elegidos.length < partidas.length && <Button size="small" startIcon={<SelectAll />} onClick={seleccionarTodo}>{t('detail.seleccionarTodo')}</Button>}
          {elegidos.length > 0 && (
            <>
              <Button size="small" onClick={limpiarSeleccion}>{t('detail.quitarSeleccion')}</Button>
              <Button size="small" color="error" variant="outlined" startIcon={<Delete />} onClick={() => setBorrado('seleccionados')}>
                {t('detail.eliminarSeleccionados', { count: elegidos.length })}
              </Button>
            </>
          )}
          <Button size="small" color="error" startIcon={<DeleteSweep />} onClick={() => setBorrado('todos')}>{t('detail.eliminarTodos')}</Button>
        </Box>
      )}

      <MoverColumnas.Provider value={mover}>
      <DataGrid
        apiRef={apiRef}
        rows={partidas}
        columns={columnas}
        slots={{ columnMenu: MenuColumna }}
        onColumnWidthChange={({ colDef, width }) => actualizarPrefs((p) => ({ ...p, anchos: { ...p.anchos, [colDef.field]: Math.round(width) } }))}
        autoHeight
        density="compact"
        showToolbar
        checkboxSelection
        disableRowSelectionOnClick
        disableRowSelectionExcludeModel
        rowSelectionModel={seleccion}
        onRowSelectionModelChange={setSeleccion}
        processRowUpdate={(nuevo) => { const p = withDerived(nuevo); reemplazar(p); return p; }}
        getRowClassName={({ row }) => (faltaCodigoProducto(row) ? 'renglon-sin-codigo' : '')}
        pageSizeOptions={[25, 50, 100]}
        initialState={{ pagination: { paginationModel: { pageSize: 100 } } }}
        sx={{
          mb: 2, border: 1, borderColor: 'divider',
          '& .peso-prorrateado': { fontStyle: 'italic', color: 'text.secondary' },
          '& .renglon-sin-codigo, & .renglon-sin-codigo:hover': { bgcolor: (theme) => alpha(theme.palette.warning.main, 0.2) },
          '& .renglon-sin-codigo.Mui-selected': { bgcolor: (theme) => alpha(theme.palette.warning.main, 0.3) },
        }}
      />
      </MoverColumnas.Provider>

      <Box sx={{ display: 'flex', gap: 2, alignItems: 'center' }}>
        <Button size="small" startIcon={<Add />} onClick={() => onChange([...partidas, emptyPartida()])}>{t('detail.addRenglon')}</Button>
        <Box sx={{ flexGrow: 1 }} />
        <Typography variant="body1" sx={{ fontWeight: 600 }}>
          FOB Total: ${partidas.reduce((s, p) => s + p.valorFob, 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
        </Typography>
      </Box>

      {borrado && <Dialog open onClose={() => setBorrado(null)}>
        <DialogTitle>{t(borrado === 'todos' ? 'detail.eliminarTodos' : 'detail.eliminarSeleccionadosTitulo')}</DialogTitle>
        <DialogContent>{t('detail.confirmarBorrarRenglones', { count: borrado === 'todos' ? partidas.length : elegidos.length })}</DialogContent>
        <DialogActions>
          <Button onClick={() => setBorrado(null)}>{t('common.cancel')}</Button>
          <Button color="error" variant="contained" onClick={confirmarBorrado}>{t('expediente.delete')}</Button>
        </DialogActions>
      </Dialog>}

      {detalle && (
        <PartidaDetailDialog
          key={detalle.id}
          partida={detalle}
          suplidores={suplidores}
          onClose={() => setDetalleId(null)}
          onSave={(p) => { reemplazar(p); setDetalleId(null); }}
        />
      )}
    </Box>
  );
}
