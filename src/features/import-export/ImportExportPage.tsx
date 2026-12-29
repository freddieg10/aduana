import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Alert, Box, Button, Chip, Link, MenuItem, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, TextField, Typography, Paper, Stack,
} from '@mui/material';
import { Link as RouterLink } from 'react-router';
import { Upload, Article, Download, TableView } from '../../components/iconos';
import { DataGrid, type GridColDef, type GridRowSelectionModel } from '@mui/x-data-grid';
import { useExpedientesStore } from '../../store/expedientesStore';
import type { Expediente, TipoExpediente } from '../../types';
import { parseWorkbook, rowsToExpedientes, readFileAsArrayBuffer, type ParsedWorkbook } from '../../utils/excel';
import { archivosSiga } from '../../utils/xml';
import { guardarArchivos } from '../../utils/guardarArchivo';
import { descargarPlanillaBase } from '../../utils/descargarPlanilla';
import { HOJA_EXPEDIENTE, HOJA_RENGLONES } from '../../utils/planilla';
import { planImportacion, sumarAExpediente } from '../../utils/blUnico';
import { XmlNoReconocido, decodificarXml, parseSigaXml, type ResultadoXml } from '../../utils/xmlImport';
import Encabezado from '../../components/Encabezado';
import EstadoChip from '../../components/EstadoChip';
import BlEnUso from '../../components/BlEnUso';
import { Panel, Seccion } from '../../components/Panel';
import { useSettingsStore } from '../../store/settingsStore';
import { useRelacionadosStore } from '../../store/relacionadosStore';
import { validarSiga, type ProblemaSiga } from '../../utils/sigaValidacion';

const PREVIEW_ROWS = 20;
const dinero = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function ImportExportPage() {
  const { t } = useTranslation();
  const expedientes = useExpedientesStore((s) => s.expedientes);
  const bulkAdd = useExpedientesStore((s) => s.bulkAdd);
  const update = useExpedientesStore((s) => s.update);
  const fileRef = useRef<HTMLInputElement>(null);

  const [parsed, setParsed] = useState<ParsedWorkbook | null>(null);
  /** Declarations read from a SIGA XML; a file is either this or a spreadsheet. */
  const [xmlLeido, setXmlLeido] = useState<ResultadoXml[] | null>(null);
  const [fileName, setFileName] = useState('');
  const [importError, setImportError] = useState('');
  const [importSuccess, setImportSuccess] = useState<{ creados: number; sumados: number } | null>(null);
  const [exportAviso, setExportAviso] = useState<{ severidad: 'success' | 'error'; texto: string } | null>(null);
  /** What the sheet's expedientes will be; a XML says it itself. */
  const [tipo, setTipo] = useState<TipoExpediente>('importacion');
  const [selectedIds, setSelectedIds] = useState<GridRowSelectionModel>({ type: 'include', ids: new Set() });

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportError('');
    setImportSuccess(null);
    setFileName(file.name);
    setParsed(null);
    setXmlLeido(null);
    if (/\.xml$/i.test(file.name)) {
      try {
        const leidas = parseSigaXml(decodificarXml(await readFileAsArrayBuffer(file)), { tasaCambio: tasaUsd, observacionSiga: remarkSiga, remarkExcepciones, clientes });
        if (leidas.length) setXmlLeido(leidas); else setImportError(t('importExport.xmlSinDeclaraciones'));
      } catch (err) {
        setImportError(t(err instanceof XmlNoReconocido ? 'importExport.xmlNoReconocido' : 'importExport.parseError'));
      }
      return;
    }
    try {
      const buf = await readFileAsArrayBuffer(file);
      const result = parseWorkbook(buf);
      // Only the planilla's RENGLONES and EXPEDIENTE sheets are read; without RENGLONES there is nothing to import.
      if (result.hojasFaltantes.includes(HOJA_RENGLONES)) {
        setImportError(t('importExport.sinHojaRenglones', { hojas: result.hojasIgnoradas.join(', ') || '—' }));
        setParsed(null);
        return;
      }
      if (result.rows.length === 0) {
        setImportError(t('importExport.noRows'));
        setParsed(null);
        return;
      }
      setParsed(result);
    } catch {
      setImportError(t('importExport.parseError'));
      setParsed(null);
    }
  };

  const tasaUsd = useSettingsStore((s) => s.tasaUsd);
  const remarkSiga = useSettingsStore((s) => s.remarkSiga);
  const remarkExcepciones = useSettingsStore((s) => s.remarkExcepciones);
  const clientes = useRelacionadosStore((s) => s.clientes);
  const suplidores = useRelacionadosStore((s) => s.suplidores);
  /* What the sheet leaves out comes from Configuración (tasa, Observación SIGA) and Relacionados (the importador). */
  const pendingExpedientes = useMemo(
    () => (parsed ? rowsToExpedientes(parsed.rows, { cabecera: parsed.cabecera, tasaCambio: tasaUsd, observacionSiga: remarkSiga, remarkExcepciones, tipoExpediente: tipo, clientes, suplidores }) : xmlLeido?.map((x) => x.expediente) ?? []),
    [parsed, xmlLeido, tasaUsd, remarkSiga, remarkExcepciones, tipo, clientes, suplidores],
  );
  /* A BL number is used once: a sheet about one already entered adds its renglones there, and a XML is not imported again. */
  const plan = useMemo(() => planImportacion(pendingExpedientes, expedientes), [pendingExpedientes, expedientes]);
  const sumar = parsed ? plan.sumar : [];
  const porImportar = plan.crear.length + sumar.length;
  const sinDocEmbarque = plan.crear.filter((e) => !e.declaracion.docEmbarque.trim()).length;

  const confirmImport = () => {
    if (porImportar === 0) return;
    if (plan.crear.length) bulkAdd(plan.crear);
    sumar.forEach(({ expediente, nuevo }) => update(expediente.id, sumarAExpediente(expediente, nuevo)));
    setImportSuccess({ creados: plan.crear.length, sumados: sumar.length });
    descartar();
  };
  const descartar = () => { setParsed(null); setXmlLeido(null); setFileName(''); };
  const botonesImportar = (
    <Box sx={{ display: 'flex', gap: 2 }}>
      <Button variant="contained" onClick={confirmImport} disabled={porImportar === 0}>
        {t('importExport.confirmImport')} ({porImportar})
      </Button>
      <Button variant="text" onClick={descartar}>{t('common.cancel')}</Button>
    </Box>
  );

  /* A pre-liquidación is a quote: it is not declared to SIGA until it is converted. */
  const exportables = expedientes.filter((e) => e.tipoExpediente !== 'preliquidacion');

  const selectedExpedientes = () => exportables.filter((e) => selectedIds.ids.has(e.id));
  /* One file per expediente, saved where the user says: a file dialog for one, a folder for several. */
  const handleExportSiga = async () => {
    const archivos = archivosSiga(selectedExpedientes()).map(({ nombre, xml }) => ({ nombre, blob: new Blob([xml], { type: 'application/xml' }) }));
    if (archivos.length === 0) return;
    setExportAviso(null);
    try {
      const resultado = await guardarArchivos(archivos);
      if (resultado !== 'cancelado') setExportAviso({ severidad: 'success', texto: `${t(`importExport.exportSiga_${resultado}`, { count: archivos.length })} ${archivos.map((a) => a.nombre).join(', ')}` });
    } catch {
      setExportAviso({ severidad: 'error', texto: t('common.errorGuardar') });
    }
  };

  /* Checked live on the selection, so the digitador sees why SIGA would refuse a file before downloading it. */
  const problemasSiga = selectedExpedientes()
    .map((e) => ({ e, problemas: validarSiga(e) }))
    .filter((x) => x.problemas.length > 0);
  const textoProblema = (p: ProblemaSiga) => {
    switch (p.tipo) {
      case 'documento': return t('importExport.siga_documento', { parte: t(`importExport.siga_parte_${p.parte}`), valor: p.valor });
      case 'partida': return t('importExport.siga_partida', { renglon: p.renglon, valor: p.valor });
      case 'unidad': return t('importExport.siga_unidad', { renglon: p.renglon, valor: p.valor });
      case 'cantidad': return t('importExport.siga_cantidad', { renglon: p.renglon });
      case 'vehiculo': return t('importExport.siga_vehiculo', { renglon: p.renglon, valor: p.valor });
      default: return t(`importExport.siga_${p.tipo}`);
    }
  };

  const exportColumns: GridColDef<Expediente>[] = [
    { field: 'docEmbarque', headerName: t('detail.docEmbarque'), width: 190, valueGetter: (_v, row) => row.declaracion.docEmbarque || '—' },
    { field: 'importadorNombre', headerName: t('expediente.client'), flex: 1.2, minWidth: 160, valueGetter: (_v, row) => row.importador.nombre },
    { field: 'reference', headerName: t('expediente.descripcion'), flex: 1.4, minWidth: 160 },
    { field: 'status', headerName: t('expediente.status'), width: 240, valueFormatter: (v: string) => t(`status.${v}`), renderCell: (p) => <EstadoChip status={p.row.status} /> },
    { field: 'partidas', headerName: t('detail.renglones'), width: 110, valueGetter: (_v, row) => row.partidas.length },
  ];

  return (
    <Box>
      <Encabezado titulo={t('importExport.title')} />

      <Panel>
      {/* IMPORT SECTION */}
        <Seccion ancha titulo={t('importExport.importXlsx')} ayuda={t('importExport.importHint')}>

          {importError && <Alert severity="error" sx={{ mb: 2 }}>{importError}</Alert>}
          {importSuccess !== null && <Alert severity="success" sx={{ mb: 2 }}>
            {[importSuccess.creados && t('importExport.importSuccessCount', { count: importSuccess.creados }), importSuccess.sumados && t('importExport.importSumadosCount', { count: importSuccess.sumados })].filter(Boolean).join(' ')}
          </Alert>}

          <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv,.xml" hidden onChange={handleFileUpload} />
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
            <Button variant="outlined" startIcon={<Upload />} onClick={() => fileRef.current?.click()}>
              {t('importExport.uploadFile')}
            </Button>
            <Button startIcon={<TableView />} onClick={() => { descargarPlanillaBase().catch(() => setImportError(t('common.errorGuardar'))); }}>
              {t('importExport.descargarPlanilla')}
            </Button>
            {fileName && <Chip icon={<Article />} label={fileName} />}
          </Box>

          {parsed && (
            <Box sx={{ mt: 3 }}>
              <Stack direction="row" spacing={3} sx={{ mb: 2, flexWrap: 'wrap' }}>
                <Typography variant="body2"><b>{t('importExport.sheets')}:</b> {parsed.sheets.join(', ')}</Typography>
                <Typography variant="body2"><b>{t('importExport.rowsFound')}:</b> {parsed.rows.length}</Typography>
                <Typography variant="body2"><b>{t('importExport.expedientesToCreate')}:</b> {plan.crear.length}</Typography>
                {sumar.length > 0 && <Typography variant="body2"><b>{t('importExport.expedientesASumar')}:</b> {sumar.length}</Typography>}
              </Stack>

              {plan.crear.length > 0 && (
                <TextField
                  select label={t('importExport.tipoDeExpediente')} value={tipo} onChange={(e) => setTipo(e.target.value as TipoExpediente)}
                  helperText={t('importExport.tipoDeExpedienteHint')} sx={{ mb: 2, width: 280 }}
                >
                  {(['importacion', 'exportacion', 'preliquidacion'] as const).map((x) => <MenuItem key={x} value={x}>{t(`expediente.tipo_${x}`)}</MenuItem>)}
                </TextField>
              )}
              {sumar.length > 0 && (
                <Alert severity="info" sx={{ mb: 2 }}>
                  {t('importExport.sumarExplicacion')}
                  <ul style={{ margin: '4px 0 0 16px', padding: 0 }}>
                    {sumar.map(({ expediente: e, nuevo }) => (
                      <li key={e.id}>
                        <Link component={RouterLink} to={`/expedientes/${e.id}`} color="inherit" sx={{ fontWeight: 600 }}>{e.declaracion.docEmbarque}</Link>
                        {' · '}{e.importador.nombre || '—'} · {t(`status.${e.status}`)}: {t('importExport.renglonesASumar', { count: nuevo.partidas.length, actuales: e.partidas.length })}
                      </li>
                    ))}
                  </ul>
                </Alert>
              )}
              {sumar.filter((x) => x.repetidos > 0).map(({ expediente: e, nuevo, repetidos }) => (
                <Alert key={e.id} severity="warning" sx={{ mb: 2 }}>
                  {t('importExport.renglonesRepetidos', { bl: e.declaracion.docEmbarque, repetidos, total: nuevo.partidas.length })}
                </Alert>
              ))}

              <Typography variant="subtitle2" gutterBottom>{t('importExport.recognizedColumns')}</Typography>
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mb: 2 }}>
                {parsed.headers.map((h) => {
                  const key = parsed.mapping[h];
                  return (
                    <Chip
                      key={h}
                      size="small"
                      variant="outlined"
                      color={key ? 'default' : 'warning'}
                      label={key ? `${h} → ${key}` : `${h} → ?`}
                    />
                  );
                })}
              </Box>
              <Typography variant="subtitle2" gutterBottom>{t('importExport.valoresExpediente')}</Typography>
              {parsed.hojasFaltantes.includes(HOJA_EXPEDIENTE) ? (
                <Alert severity="info" sx={{ mb: 2 }}>{t('importExport.sinHojaExpediente')}</Alert>
              ) : (
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mb: 2 }}>
                  {Object.entries(parsed.cabecera.mapping).map(([campo, key]) => {
                    const v = parsed.cabecera.fields[key];
                    return <Chip key={campo} size="small" variant="outlined" label={`${campo}: ${v === undefined ? '—' : String(v)}`} />;
                  })}
                </Box>
              )}
              {parsed.hojasIgnoradas.length > 0 && (
                <Alert severity="info" sx={{ mb: 2 }}>{t('importExport.hojasIgnoradas', { hojas: parsed.hojasIgnoradas.join(', ') })}</Alert>
              )}
              {parsed.unmappedHeaders.length > 0 && (
                <Alert severity="warning" sx={{ mb: 2 }}>
                  {t('importExport.unmappedColumns', { cols: parsed.unmappedHeaders.join(', ') })}
                </Alert>
              )}
              {sinDocEmbarque > 0 && (
                <Alert severity="warning" sx={{ mb: 2 }}>{t('importExport.sinDocEmbarque', { count: sinDocEmbarque })}</Alert>
              )}

              <Typography variant="subtitle1" gutterBottom>
                {t('importExport.preview')} ({Math.min(parsed.rows.length, PREVIEW_ROWS)} / {parsed.rows.length})
              </Typography>
              <TableContainer component={Paper} variant="outlined" sx={{ mb: 2, maxHeight: 420 }}>
                <Table size="small" stickyHeader>
                  <TableHead>
                    <TableRow>
                      <TableCell>#</TableCell>
                      {parsed.headers.map((h) => (
                        <TableCell key={h} sx={{ whiteSpace: 'nowrap', fontWeight: 700, color: parsed.mapping[h] ? 'text.primary' : 'text.disabled' }}>{h}</TableCell>
                      ))}
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {parsed.rows.slice(0, PREVIEW_ROWS).map((row, i) => (
                      <TableRow key={i}>
                        <TableCell sx={{ color: 'text.secondary' }}>{row.sheet !== parsed.sheets[0] ? `${row.sheet}:` : ''}{row.rowNumber}</TableCell>
                        {parsed.headers.map((h) => {
                          const key = parsed.mapping[h];
                          const v = key ? row.fields[key] : row.extra[h];
                          return <TableCell key={h} sx={{ whiteSpace: 'nowrap' }}>{v === undefined || v === null ? '' : String(v)}</TableCell>;
                        })}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
              {botonesImportar}
            </Box>
          )}

          {xmlLeido && (
            <Box sx={{ mt: 3 }}>
              <Typography variant="subtitle1" gutterBottom>{t('importExport.preview')} ({xmlLeido.length})</Typography>
              <TableContainer component={Paper} variant="outlined" sx={{ mb: 2, maxHeight: 420 }}>
                <Table size="small" stickyHeader>
                  <TableHead>
                    <TableRow>
                      <TableCell>{t('detail.docEmbarque')}</TableCell>
                      <TableCell>{t('expediente.tipo')}</TableCell>
                      <TableCell>{t('expediente.client')}</TableCell>
                      <TableCell>{t('detail.noDeclaracion')}</TableCell>
                      <TableCell>{t('detail.suplidores')}</TableCell>
                      <TableCell align="right">{t('detail.renglones')}</TableCell>
                      <TableCell align="right">{t('detail.contenedores')}</TableCell>
                      <TableCell align="right">FOB US$</TableCell>
                      <TableCell align="right">CIF US$</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {xmlLeido.map(({ expediente: e }, i) => (
                      <TableRow key={i}>
                        <TableCell sx={{ fontWeight: 600 }}>{e.declaracion.docEmbarque || '—'}</TableCell>
                        <TableCell>{t(`expediente.tipo_${e.tipoExpediente}`)}</TableCell>
                        <TableCell>{e.importador.nombre || e.importador.codigo || '—'}</TableCell>
                        <TableCell>{e.declaracion.noDeclaracion || '—'}</TableCell>
                        <TableCell>{e.suplidores.map((s) => s.nombre).join(', ') || '—'}</TableCell>
                        <TableCell align="right">{e.partidas.length}</TableCell>
                        <TableCell align="right">{e.contenedores.length}</TableCell>
                        <TableCell align="right">{dinero(e.valores.valorFobTotal)}</TableCell>
                        <TableCell align="right">{dinero(e.valores.valorCifTotal)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
              {plan.sumar.map(({ expediente: e }) => (
                <Alert key={e.id} severity="warning" sx={{ mb: 2 }}><BlEnUso expediente={e} /> {t('importExport.xmlNoSeImporta')}</Alert>
              ))}
              {/* A DUA carries unit prices with four decimals, so a line can come back cents away from its total. */}
              {xmlLeido.filter((x) => Math.abs(x.expediente.valores.valorFobTotal - x.fobDeclarado) >= 0.01).map((x, i) => (
                <Alert key={i} severity="info" sx={{ mb: 2 }}>
                  {t('importExport.xmlFobDistinto', { doc: x.expediente.declaracion.docEmbarque, declarado: dinero(x.fobDeclarado), calculado: dinero(x.expediente.valores.valorFobTotal) })}
                </Alert>
              ))}
              {botonesImportar}
            </Box>
          )}
        </Seccion>

      {/* EXPORT SECTION */}
        <Seccion ancha titulo={t('importExport.exportXml')} ayuda={t('importExport.selectExpedientes')}>

          {exportAviso && <Alert severity={exportAviso.severidad} sx={{ mb: 2, overflowWrap: 'anywhere' }} onClose={() => setExportAviso(null)}>{exportAviso.texto}</Alert>}

          <DataGrid
            rows={exportables}
            columns={exportColumns}
            autoHeight
            checkboxSelection
            disableRowSelectionExcludeModel
            onRowSelectionModelChange={(model) => setSelectedIds(model)}
            rowSelectionModel={selectedIds}
            pageSizeOptions={[10, 25]}
            initialState={{ pagination: { paginationModel: { pageSize: 10 } } }}
            sx={{ mb: 2, border: 1, borderColor: 'divider' }}
          />

          {problemasSiga.length > 0 && (
            <Alert severity="warning" sx={{ mb: 2 }}>
              {t('importExport.sigaProblemas')}
              <ul style={{ margin: '4px 0 0 16px', padding: 0 }}>
                {problemasSiga.map(({ e, problemas }) => (
                  <li key={e.id}>
                    <strong>{e.declaracion.docEmbarque || e.reference}</strong>: {problemas.map(textoProblema).join('; ')}
                  </li>
                ))}
              </ul>
            </Alert>
          )}

          <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center' }}>
            <Button variant="contained" startIcon={<Download />} onClick={handleExportSiga} disabled={selectedIds.ids.size === 0}>
              {t('importExport.exportSigaXml')} ({selectedIds.ids.size})
            </Button>
            {selectedIds.ids.size > 1 && <Typography variant="caption" color="textSecondary">{t('importExport.exportCarpeta')}</Typography>}
          </Box>
          <Typography variant="caption" color="textSecondary" sx={{ display: 'block', mt: 2 }}>{t('importExport.sigaNote')}</Typography>
        </Seccion>
      </Panel>
    </Box>
  );
}
