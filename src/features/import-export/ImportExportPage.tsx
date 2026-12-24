import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Alert, Box, Button, Chip, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, Typography, Paper, Stack,
} from '@mui/material';
import { Upload, Article, Download, TableView } from '../../components/iconos';
import { DataGrid, type GridColDef, type GridRowSelectionModel } from '@mui/x-data-grid';
import { useExpedientesStore } from '../../store/expedientesStore';
import type { Expediente } from '../../types';
import { parseWorkbook, rowsToExpedientes, readFileAsArrayBuffer, type ParsedWorkbook } from '../../utils/excel';
import { buildSigaXmlFiles, downloadTextFile } from '../../utils/xml';
import { descargarPlanillaBase, HOJA_EXPEDIENTE, HOJA_RENGLONES } from '../../utils/planilla';
import { XmlNoReconocido, decodificarXml, parseSigaXml, type ResultadoXml } from '../../utils/xmlImport';
import Encabezado from '../../components/Encabezado';
import EstadoChip from '../../components/EstadoChip';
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
  const fileRef = useRef<HTMLInputElement>(null);

  const [parsed, setParsed] = useState<ParsedWorkbook | null>(null);
  /** Declarations read from a SIGA XML; a file is either this or a spreadsheet. */
  const [xmlLeido, setXmlLeido] = useState<ResultadoXml[] | null>(null);
  const [fileName, setFileName] = useState('');
  const [importError, setImportError] = useState('');
  const [importSuccess, setImportSuccess] = useState<number | null>(null);
  const [exportSuccess, setExportSuccess] = useState('');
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
        const leidas = parseSigaXml(decodificarXml(await readFileAsArrayBuffer(file)), { tasaCambio: tasaUsd, observacionSiga: remarkSiga, clientes });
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
  const clientes = useRelacionadosStore((s) => s.clientes);
  const suplidores = useRelacionadosStore((s) => s.suplidores);
  /* What the sheet leaves out comes from Configuración (tasa, Observación SIGA) and Relacionados (the importador). */
  const pendingExpedientes = useMemo(
    () => (parsed ? rowsToExpedientes(parsed.rows, { cabecera: parsed.cabecera, tasaCambio: tasaUsd, observacionSiga: remarkSiga, clientes, suplidores }) : xmlLeido?.map((x) => x.expediente) ?? []),
    [parsed, xmlLeido, tasaUsd, remarkSiga, clientes, suplidores],
  );
  const sinDocEmbarque = pendingExpedientes.filter((e) => !e.declaracion.docEmbarque.trim()).length;

  const confirmImport = () => {
    if (pendingExpedientes.length === 0) return;
    bulkAdd(pendingExpedientes);
    setImportSuccess(pendingExpedientes.length);
    descartar();
  };
  const descartar = () => { setParsed(null); setXmlLeido(null); setFileName(''); };
  const botonesImportar = (
    <Box sx={{ display: 'flex', gap: 2 }}>
      <Button variant="contained" onClick={confirmImport} disabled={pendingExpedientes.length === 0}>
        {t('importExport.confirmImport')} ({pendingExpedientes.length})
      </Button>
      <Button variant="text" onClick={descartar}>{t('common.cancel')}</Button>
    </Box>
  );

  /* A pre-liquidación is a quote: it is not declared to SIGA until it is converted. */
  const exportables = expedientes.filter((e) => e.tipoExpediente !== 'preliquidacion');

  const selectedExpedientes = () => exportables.filter((e) => selectedIds.ids.has(e.id));
  const stamp = () => new Date().toISOString().slice(0, 10);

  const handleExportSiga = () => {
    const toExport = selectedExpedientes();
    if (toExport.length === 0) return;
    // SIGA has separate ImportDUA / ExportDUA schemas, so a mixed selection yields one file per tipo.
    for (const file of buildSigaXmlFiles(toExport)) {
      const root = file.tipo === 'importacion' ? 'ImportDUA' : 'ExportDUA';
      const single = toExport.filter((e) => e.tipoExpediente === file.tipo);
      const name = file.count === 1
        ? `${root}_${(single[0].declaracion.noDeclaracion || single[0].reference).replace(/[^\w-]+/g, '_')}.xml`
        : `${root}_${stamp()}.xml`;
      downloadTextFile(file.xml, name);
    }
    flashExport(t('importExport.exportSigaSuccess'));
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

  const flashExport = (msg: string) => {
    setExportSuccess(msg);
    setTimeout(() => setExportSuccess(''), 3000);
  };

  const exportColumns: GridColDef<Expediente>[] = [
    { field: 'reference', headerName: t('expediente.reference'), flex: 1 },
    { field: 'importadorNombre', headerName: t('expediente.client'), flex: 1.5, valueGetter: (_v, row) => row.importador.nombre },
    { field: 'noDeclaracion', headerName: t('detail.noDeclaracion'), width: 170, valueGetter: (_v, row) => row.declaracion.noDeclaracion },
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
          {importSuccess !== null && <Alert severity="success" sx={{ mb: 2 }}>{t('importExport.importSuccessCount', { count: importSuccess })}</Alert>}

          <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv,.xml" hidden onChange={handleFileUpload} />
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
            <Button variant="outlined" startIcon={<Upload />} onClick={() => fileRef.current?.click()}>
              {t('importExport.uploadFile')}
            </Button>
            <Button startIcon={<TableView />} onClick={descargarPlanillaBase}>
              {t('importExport.descargarPlanilla')}
            </Button>
          </Box>
          {fileName && <Chip icon={<Article />} label={fileName} sx={{ ml: 2 }} />}

          {parsed && (
            <Box sx={{ mt: 3 }}>
              <Stack direction="row" spacing={3} sx={{ mb: 2, flexWrap: 'wrap' }}>
                <Typography variant="body2"><b>{t('importExport.sheets')}:</b> {parsed.sheets.join(', ')}</Typography>
                <Typography variant="body2"><b>{t('importExport.rowsFound')}:</b> {parsed.rows.length}</Typography>
                <Typography variant="body2"><b>{t('importExport.expedientesToCreate')}:</b> {pendingExpedientes.length}</Typography>
              </Stack>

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

          {exportSuccess && <Alert severity="success" sx={{ mb: 2 }}>{exportSuccess}</Alert>}

          <DataGrid
            rows={exportables}
            columns={exportColumns}
            autoHeight
            checkboxSelection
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
                    <strong>{e.declaracion.noDeclaracion || e.reference}</strong>: {problemas.map(textoProblema).join('; ')}
                  </li>
                ))}
              </ul>
            </Alert>
          )}

          <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center' }}>
            <Button variant="contained" startIcon={<Download />} onClick={handleExportSiga} disabled={selectedIds.ids.size === 0}>
              {t('importExport.exportSigaXml')} ({selectedIds.ids.size})
            </Button>
          </Box>
          <Typography variant="caption" color="textSecondary" sx={{ display: 'block', mt: 2 }}>{t('importExport.sigaNote')}</Typography>
        </Seccion>
      </Panel>
    </Box>
  );
}
