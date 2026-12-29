import { useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { useTranslation } from "react-i18next";
import {
  Box,
  Button,
  IconButton,
  TextField,
  Typography,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
} from "@mui/material";
import {
  Add,
  Comment,
  Delete,
  Edit,
  Close,
  Download,
  ExportPackage,
  ImportPackage,
  RequestQuote,
} from "../../components/iconos";
import { DataGrid, useGridApiRef, type GridColDef, type GridPaginationModel, type GridRowClassNameParams } from "@mui/x-data-grid";
import { alpha } from "@mui/material/styles";
import { useExpedientesStore, computeProgress } from "../../store/expedientesStore";
import { useAuthStore } from "../../store/authStore";
import type { Expediente, ExpedienteFormData, TipoExpediente } from "../../types";
import { fmtDate } from "../../utils/date";
import { compararPorEta, etaRowClass } from "../../utils/eta";
import { guardarFilasPorPagina, leerFilasPorPagina, OPCIONES_FILAS_POR_PAGINA } from "../../utils/preferenciasUsuario";
import ObservationsTimeline from "../../components/ObservationsTimeline";
import EstadoEditable from "../../components/EstadoEditable";
import TipoChip from "../../components/TipoChip";
import EstadoChip from "../../components/EstadoChip";
import Encabezado from "../../components/Encabezado";
import { Panel } from "../../components/Panel";
import Ruta from "../../components/Ruta";
import CopiarTexto from "../../components/CopiarTexto";
import LeerPdfDialog from "../../components/LeerPdfDialog";
import { emptyFormData } from "../../utils/expedienteDefaults";
import { useSettingsStore } from "../../store/settingsStore";
import { ESTADOS_POR_NIVEL } from "../../utils/estados";

/** "ADMINISTRACION HAINA ORIENTAL" is long for a column whose title already says it. */
const administracionCorta = (e: Expediente) => (e.declaracion.administracionNombre || e.declaracion.administracionCodigo).replace(/^ADMINISTRACION\s+/i, "");

export default function ExpedienteListPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const expedientes = useExpedientesStore((s) => s.expedientes);
  const remove = useExpedientesStore((s) => s.remove);
  const update = useExpedientesStore((s) => s.update);
  const addObservacion = useExpedientesStore((s) => s.addObservacion);
  const updateObservacion = useExpedientesStore((s) => s.updateObservacion);
  const removeObservacion = useExpedientesStore((s) => s.removeObservacion);
  const toggleObservacionPublica = useExpedientesStore((s) => s.toggleObservacionPublica);
  const currentUser = useAuthStore((s) => s.user);

  /* Column-level filters */
  const [refFilter, setRefFilter] = useState("");
  const [clientFilter, setClientFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [tipoFilter, setTipoFilter] = useState("");
  const [staffFilter, setStaffFilter] = useState("");
  const [adminFilter, setAdminFilter] = useState("");

  /* The dashboard links here with a status level: ?nivel=3 */
  const [params, setParams] = useSearchParams();
  const estadosNivel = params.has("nivel") ? ESTADOS_POR_NIVEL[Number(params.get("nivel"))] : undefined;

  /* Dialogs */
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [typeDialogOpen, setTypeDialogOpen] = useState(false);
  /* The blank form a BL will fill in, while its dialog is open. */
  const [desdeBl, setDesdeBl] = useState<ExpedienteFormData | null>(null);
  const tasaUsd = useSettingsStore((s) => s.tasaUsd);
  const remarkSiga = useSettingsStore((s) => s.remarkSiga);
  const enBlanco = (tipo: TipoExpediente) => emptyFormData(tipo, tasaUsd, remarkSiga);
  const [obsRowId, setObsRowId] = useState<string | null>(null);
  const apiRef = useGridApiRef();

  /* Rows per page: each user's own choice, 25 until they pick another. */
  const [paginationModel, setPaginationModel] = useState<GridPaginationModel>(() => ({ page: 0, pageSize: leerFilasPorPagina(currentUser?.id) }));
  const cambiarPagina = (model: GridPaginationModel) => {
    if (model.pageSize !== paginationModel.pageSize) guardarFilasPorPagina(currentUser?.id, model.pageSize);
    setPaginationModel(model);
  };

  const obsExpediente = useMemo(() => expedientes.find((e) => e.id === obsRowId), [expedientes, obsRowId]);
  const usuario = currentUser?.name ?? 'Usuario';

  const filtered = useMemo(() => {
    const has = (hay: string, needle: string) => !needle || hay.toLowerCase().includes(needle.toLowerCase());
    return expedientes.filter((e) =>
      (has(e.reference, refFilter) || has(e.declaracion.docEmbarque, refFilter)) &&
      has(e.declaracion.administracionNombre, adminFilter) &&
      has(e.importador.nombre, clientFilter) &&
      has(t(`status.${e.status}`), statusFilter) &&
      has(t(`expediente.tipo_${e.tipoExpediente}`), tipoFilter) &&
      (has(e.digitador, staffFilter) || has(e.gestor, staffFilter)) &&
      (!estadosNivel || estadosNivel.includes(e.status)),
    );
  }, [expedientes, refFilter, clientFilter, statusFilter, tipoFilter, staffFilter, adminFilter, estadosNivel, t]);

  const getRowClassName = (params: GridRowClassNameParams<Expediente>) => etaRowClass(params.row);

  const handleSelectType = (tipo: TipoExpediente) => {
    setTypeDialogOpen(false);
    navigate(`/expedientes/new?tipo=${tipo}`);
  };

  const columns: GridColDef<Expediente>[] = [
    // First, so that the pencil, the only way into the expediente, never needs scrolling to.
    {
      field: "actions",
      headerName: t("common.actions"),
      width: 112,
      sortable: false,
      filterable: false,
      headerAlign: "center",
      align: "center",
      renderCell: (params) => (
        <Box sx={{ display: "flex", width: "100%", height: "100%", alignItems: "center", justifyContent: "center" }}>
          <IconButton size="small" onClick={() => navigate(`/expedientes/${params.row.id}`)} title={t("expediente.edit")}><Edit fontSize="small" /></IconButton>
          <IconButton size="small" onClick={() => setObsRowId(params.row.id)} title={t("expediente.observations")}><Comment fontSize="small" /></IconButton>
          <IconButton size="small" onClick={() => setDeleteId(params.row.id)} title={t("expediente.delete")}><Delete fontSize="small" /></IconButton>
        </Box>
      ),
    },
    {
      field: "fechaLlegada",
      headerName: t("expediente.fechaLlegada"),
      width: 112,
      valueGetter: (_value, row) => row.declaracion.eta,
      valueFormatter: (value: string, row) => (row?.declaracion.etaPendiente ? t("detail.etaPendiente") : fmtDate(value)),
      // Per direction, because pending ETAs stay last whichever way it is sorted.
      getSortComparator: (direccion) => (_a, _b, a, b) =>
        compararPorEta(a.api.getRow(a.id) as Expediente, b.api.getRow(b.id) as Expediente, direccion ?? "asc"),
    },
    {
      field: "docEmbarque",
      headerName: t("detail.docEmbarque"),
      width: 196,
      renderCell: ({ row }) => <CopiarTexto texto={row.declaracion.docEmbarque} />,
      valueGetter: (_value, row) => row.declaracion.docEmbarque,
    },
    {
      field: "reference",
      headerName: t("expediente.descripcion"),
      flex: 1,
      minWidth: 130,
    },
    {
      field: "tipoExpediente",
      headerName: t("expediente.tipo"),
      width: 124,
      renderCell: (params) => <TipoChip tipo={params.row.tipoExpediente} />,
    },
    {
      field: "importadorNombre",
      headerName: t("expediente.client"),
      flex: 1.4,
      minWidth: 140,
      valueGetter: (_value, row) => row.importador.nombre,
    },
    {
      field: "administracion",
      headerName: t("detail.administracionNombre"),
      width: 156,
      valueGetter: (_value, row) => administracionCorta(row),
      valueFormatter: (value: string) => value || "—",
    },
    {
      field: "status",
      headerName: t("expediente.status"),
      width: 240,
      renderCell: ({ row }) => <EstadoEditable expediente={row} onChange={(status) => update(row.id, { status })} />,
    },
    {
      field: "progress",
      headerName: t("expediente.progress"),
      width: 140,
      valueGetter: (_value, row) => computeProgress(row.status),
      renderCell: ({ row }) => <Box sx={{ display: "flex", alignItems: "center", height: "100%" }}><Ruta status={row.status} /></Box>,
    },
    {
      field: "digitador",
      headerName: t("expediente.digitador"),
      width: 108,
      valueFormatter: (value: string) => value || "—",
    },
    {
      field: "gestor",
      headerName: t("expediente.gestor"),
      width: 116,
      valueFormatter: (value: string) => value || "—",
    },
    {
      field: "createdAt",
      headerName: t("expediente.createdAt"),
      width: 112,
      valueFormatter: (value: string) => fmtDate(value),
    },
  ];

  const filterField = (placeholder: string, value: string, set: (v: string) => void) => (
    <TextField size="small" fullWidth placeholder={placeholder} value={value} onChange={(e) => set(e.target.value)} slotProps={{ htmlInput: { "aria-label": placeholder } }} />
  );

  return (
    <Box>
      <Encabezado
        titulo={t("expediente.title")}
        acciones={
          <>
            <Button variant="outlined" color="inherit" startIcon={<Download />} onClick={() => apiRef.current?.exportDataAsCsv({ fileName: "expedientes" })}>{t("common.exportCsv")}</Button>
            <Button variant="outlined" startIcon={<Add />} onClick={() => setDesdeBl(enBlanco("importacion"))}>{t("expediente.nuevoDesdeBl")}</Button>
            <Button variant="contained" startIcon={<Add />} onClick={() => setTypeDialogOpen(true)}>{t("expediente.newExpediente")}</Button>
          </>
        }
      />

      <Panel sx={{ overflow: "hidden" }}>
        {/* Column-level filters */}
        <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr 1fr", md: "repeat(6, minmax(0, 1fr))" }, gap: 1, p: 1.5, borderBottom: 1, borderColor: "divider" }}>
          {filterField(`${t("detail.docEmbarque")} / ${t("expediente.descripcion")}`, refFilter, setRefFilter)}
          {filterField(t("expediente.client"), clientFilter, setClientFilter)}
          {filterField(t("detail.administracionNombre"), adminFilter, setAdminFilter)}
          {filterField(t("expediente.status"), statusFilter, setStatusFilter)}
          {filterField(t("expediente.tipo"), tipoFilter, setTipoFilter)}
          {filterField(`${t("expediente.digitador")} / ${t("expediente.gestor")}`, staffFilter, setStaffFilter)}
        </Box>
        {estadosNivel && (
          <Box sx={{ display: "flex", alignItems: "center", gap: 1, px: 1.5, py: 1, borderBottom: 1, borderColor: "divider" }}>
            {estadosNivel.map((s) => <EstadoChip key={s} status={s} />)}
            <Button size="small" startIcon={<Close />} onClick={() => setParams({}, { replace: true })}>{t("expediente.quitarFiltro")}</Button>
          </Box>
        )}
        <DataGrid
          rows={filtered}
          columns={columns}
          autoHeight
          pageSizeOptions={OPCIONES_FILAS_POR_PAGINA}
          paginationModel={paginationModel}
          onPaginationModelChange={cambiarPagina}
          initialState={{ sorting: { sortModel: [{ field: "fechaLlegada", sort: "asc" }] } }}
          apiRef={apiRef}
          disableRowSelectionOnClick
          getRowClassName={getRowClassName}
          sx={{
            "& .row-overdue": { backgroundColor: (tema) => alpha(tema.palette.mode === "dark" ? "#F08A3C" : "#F07A1E", 0.16) },
            "& .row-overdue:hover": { backgroundColor: (tema) => alpha(tema.palette.mode === "dark" ? "#F08A3C" : "#F07A1E", 0.25) },
            "& .row-warning": { backgroundColor: "rgba(234, 190, 20, 0.14)" },
            "& .row-warning:hover": { backgroundColor: "rgba(234, 190, 20, 0.23)" },
          }}
        />
      </Panel>

      {desdeBl && (
        <LeerPdfDialog
          value={desdeBl} nuevo={{ onTipo: (tipo) => setDesdeBl(enBlanco(tipo)) }} onClose={() => setDesdeBl(null)}
          onAplicar={(form) => navigate(`/expedientes/new?tipo=${form.tipoExpediente}`, { state: { desdeBl: form } })}
        />
      )}

      {/* Type selection dialog */}
      <Dialog open={typeDialogOpen} onClose={() => setTypeDialogOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>{t("expediente.selectTipo")}</DialogTitle>
        <DialogContent>
          <List>
            <ListItemButton onClick={() => handleSelectType("importacion")}>
              <ListItemIcon><ImportPackage /></ListItemIcon>
              <ListItemText primary={t("expediente.tipo_importacion")} secondary={t("expediente.tipo_importacion_desc")} />
            </ListItemButton>
            <ListItemButton onClick={() => handleSelectType("exportacion")}>
              <ListItemIcon><ExportPackage /></ListItemIcon>
              <ListItemText primary={t("expediente.tipo_exportacion")} secondary={t("expediente.tipo_exportacion_desc")} />
            </ListItemButton>
            <ListItemButton onClick={() => handleSelectType("preliquidacion")}>
              <ListItemIcon><RequestQuote /></ListItemIcon>
              <ListItemText primary={t("expediente.tipo_preliquidacion")} secondary={t("expediente.tipo_preliquidacion_desc")} />
            </ListItemButton>
          </List>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setTypeDialogOpen(false)}>{t("common.cancel")}</Button>
        </DialogActions>
      </Dialog>

      {/* Observations dialog */}
      <Dialog
        open={Boolean(obsRowId)}
        onClose={() => setObsRowId(null)}
        maxWidth="sm"
        fullWidth
        slotProps={{ paper: { sx: { height: '80vh', display: 'flex', flexDirection: 'column' } } }}
      >
        <DialogTitle sx={{ pb: 1 }}>
          {t('expediente.observations')}
          {obsExpediente && (
            <Typography component="span" variant="caption" color="textSecondary" sx={{ display: 'block' }}>
              {obsExpediente.reference}
            </Typography>
          )}
        </DialogTitle>
        <DialogContent sx={{ flex: 1, overflowY: 'auto' }}>
          {obsExpediente && (
            <ObservationsTimeline
              hideTitle
              items={obsExpediente.observaciones}
              onAdd={(texto, publica) => addObservacion(obsExpediente.id, usuario, texto, publica)}
              onEdit={(obsId, texto) => updateObservacion(obsExpediente.id, obsId, texto)}
              onDelete={(obsId) => removeObservacion(obsExpediente.id, obsId)}
              onTogglePublica={(obsId) => toggleObservacionPublica(obsExpediente.id, obsId)}
            />
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setObsRowId(null)}>{t('common.close')}</Button>
        </DialogActions>
      </Dialog>

      {/* Delete confirmation */}
      <Dialog open={Boolean(deleteId)} onClose={() => setDeleteId(null)}>
        <DialogTitle>{t("expediente.delete")}</DialogTitle>
        <DialogContent>{t("expediente.confirmDelete")}</DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteId(null)}>{t("common.cancel")}</Button>
          <Button color="error" variant="contained" onClick={() => { if (deleteId) remove(deleteId); setDeleteId(null); }}>
            {t("expediente.delete")}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
