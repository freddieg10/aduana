# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A proof-of-concept front-end for a Dominican Republic customs brokerage ("aduana"). It manages *expedientes* (customs case files) for imports/exports, tracks a per-file checklist and status, imports Excel, exports XML (a lossless app format and a DGA SIGA layout), keeps master data for clientes/suplidores, and exposes a read-only client portal. Everything is client-side: no backend, mock auth, `localStorage` persistence. The domain language of the UI and data model is Spanish.

Domain background, roadmap, and non-obvious decisions live in [KNOWLEDGE.md](KNOWLEDGE.md). The portal design is in [docs/CLIENT_PORTAL.md](docs/CLIENT_PORTAL.md). Read those before touching the data model, import/export, or anything named in the roadmap.

## Commands

```bash
npm run dev          # Vite dev server (HMR)
npm run build        # tsc -b (type-check, noEmit) then vite build -> dist/
npm run lint         # eslint . (flat config, TS + react-hooks + react-refresh)
npm test             # vitest run  (src/**/*.test.ts, node environment)
npm run test:watch
npx vitest run src/utils/excel.test.ts   # single file
```

Tests cover the pure utilities only (`src/utils/*`, store migration). There are no component tests. `tsconfig.app.json` has `noUnusedLocals` / `noUnusedParameters` on, and eslint does **not** exempt `_`-prefixed variables, so unused destructured fields fail lint. Fast-refresh lint rule: component files may only export components; put shared constants/functions in `src/utils/` or `src/data/`.

## Deployment

Pushing to `dev` triggers `.github/workflows/deploy.yml`, which builds and deploys `dist/` to GitHub Pages. Two things exist only because of this:

- `vite.config.ts` sets `base: '/aduana/'`.
- `App.tsx` uses `HashRouter`, not `BrowserRouter`, so deep links work on Pages. All in-app URLs are `#/...`.

`dev` is the only branch on the remote; there is currently no `main`.

## Architecture

**Stack:** React 19 + TypeScript 6 + Vite 5, MUI v9 (`@mui/material`, `@mui/x-data-grid`), Zustand 5 for state, react-router 7, react-i18next, `xlsx` for Excel, Recharts for charts, Vitest for tests.

**Routing** (`src/App.tsx`): `/login` is public. Two guarded route trees, each wrapped in `ProtectedRoute` (with a `roles` prop) and then `Layout`:

- staff (`admin`, `digitador`): `/dashboard`, `/expedientes`, `/expedientes/new`, `/expedientes/:id`, `/relacionados`, `/import-export`, `/reports`
- admin only: `/settings`
- cliente: `/portal`, `/portal/:id`
- public: `/login` and `/acceso/:token` (client access link)

A wrong-role user is redirected to `homeForRole()` from `authStore`. `Layout` filters `NAV_ITEMS` by role and hides the notification bell for clients. Adding a staff page: create it under `src/features/<feature>/`, add a `<Route>` in the staff tree, add to `NAV_ITEMS` in `Layout.tsx`, add `nav.<key>` to both locale files.

**State** is six Zustand stores in `src/store/`:

| Store | Persistence | Notes |
|---|---|---|
| `expedientesStore` | `localStorage` (`aduana-expedientes`, version 11) | Core domain store. Seeded on first load. Has a `migrate` that upgrades old persisted shapes (see below). Also owns observation CRUD. |
| `relacionadosStore` | `localStorage` (version 3) | Clientes, suplidores (both keyed by document type + number) and depósitos, seeded from the expediente seed. |
| `notificationStore` | `localStorage` | Notifications reference expedientes by id. |
| `authStore` | `sessionStorage` (`auth-user-v2`) | Three hard-coded `MOCK_USERS`. Client user carries `clienteKey`. Bump the storage key when the user shape changes. |
| `settingsStore` | `localStorage` (session-scoped) | Tasa USD, Art. 52 window, the ISC specific amounts (`iscMontos`), the standard Observación SIGA (`remarkSiga`, the default for new and imported expedientes), tarifario, and the digitador/gestor lists the form reads. Its `merge` keeps the defaults of fields added after a blob was saved. |
| `themeStore` | `localStorage` | light/dark. Deliberately outlives logout. |

**Persistence is session-scoped.** `src/store/persistence.ts` is the single place that knows which stores hold session data: expedientes, relacionados and notifications. They survive a refresh, and `clearPersistedData()` resets each one to its seed and then drops its localStorage key — in that order, because `resetToSeed` is a `set` and the persist middleware would otherwise write the seed straight back. `authStore.logout()` calls it, so logging out leaves the browser empty; `Layout` confirms first because that is destructive. The theme store is deliberately excluded: a display preference should outlive a session. A new persisted store must implement `resetToSeed` and be registered in `PERSISTED_STORES`.

To get back to seed data by hand, call `clearPersistedData()` or a single store's `resetToSeed()` from the console. **If you change the `Expediente` shape, bump `version` in `expedientesStore` and extend `migrateExpediente`**, otherwise existing browsers keep the old shape.

**FOB and CIF are derived, never typed in.** `valores.valorFobTotal` is the sum of the renglones and `valorCifTotal` is FOB + seguro + flete + otros (`src/utils/valores.ts`). The form's `patch`, the store's `create` / `update` / `bulkAdd`, the seeds and the migration all go through `conValoresCalculados`, so never set them by hand. The exchange rate is the other way round: a new expediente (form or Excel import) takes `tasaUsd` from Settings, and each expediente may change its own.

**Data model** (`src/types/index.ts`): `Expediente` is a large nested record mirroring the DGA declaration form: `declaracion`, parties (`importador`, `agenteAduanal`, `consignatario`, `compradorExportacion`, `suplidores`), `documentos`, `contenedores`, `valores` (FOB/CIF), `regimenAduanero`, `pesoMercancia`, `partidas` (tariff lines, "Renglones" in the UI), plus `digitador`, `gestor`, and `observaciones: Observacion[]`. There is no checklist any more (removed 2026-12-17, migration v11 drops it). `ExpedienteFormData` is the editable subset used by the form. `ExpedienteStatus` is a `const` object + derived union type, not an enum; iterate it with `Object.values(ExpedienteStatus)`.

**Catalogs** live in `src/data/`: `countries.ts` (ISO 3166-1 numeric codes, Spanish uppercase names; `findCountryByCode/Name`), `puertos.ts` (DGA port master table, UN/LOCODE; `findPuerto`), `catalogos.ts` (the SIGA area table as `ADMINISTRACIONES`, `TIPOS_DESPACHO` with IC38 codes, `REGIMENES_IMPORTACION` / `REGIMENES_EXPORTACION` with `regimenesFor(tipo)`, `ESTADOS_PRODUCTO` (IC04), `ACUERDOS`, `REMARK_ESTANDAR`, unidades, staff names, default checklist, brokerage defaults). These are the real SIGA values; do not invent new ones. See KNOWLEDGE.md §6. The tax data is also here: `arancel.json` (7,697 subpartidas with gravamen and ITBIS exemption, generated by `scripts/extraer-arancel.mjs` from the PDF in the repo — never hand-edit it) loaded lazily through `cargarArancel()` in `arancel.ts`, `isc.ts` (the ISC rules of Ley 11-92 art. 375) and `tasasServicio.ts`.

**The form is shared.** `src/components/ExpedienteForm.tsx` is the tabbed editor, in the order Freddie set: Declaración (declaración + partes; Doc. Embarque is the required field and the one the create page waits for; Observación SIGA lives here) / Renglones & Valores (the renglones grid, then valores, régimen and peso) / Docs & Contenedores / Info. Adicional (No. Declaración, fecha de declaración, fecha de recepción de documentos, transport) / VUCE / Preliquidación. It is fully controlled: `value: ExpedienteFormData`, `onChange(next)`. `ExpedienteCreatePage` and `ExpedienteDetailPage` are thin wrappers that own the state and call the store on save. The detail page remounts per id (`key={id}`): the bell, the dashboard and the reports link detail-to-detail, and a reused form would be saved over the wrong expediente. Country and administración selects auto-fill their code fields; importador/suplidor name fields are `freeSolo` autocompletes over the relacionados store; importador edits mirror into consignatario until consignatario is edited by hand.

**Observations** are `Observacion[]` on the expediente and are rendered by `src/components/ObservationsTimeline.tsx` (props: `items`, `onAdd/onEdit/onDelete`, `readOnly`). On the detail and list pages they write straight to the store, independent of the Save button. On the create page they are held locally until create. The legacy pipe-delimited `notes` string is only understood by `parseLegacyNotes` (store migration and Excel import).

**Parties are keyed by a document pair.** `Cliente` mirrors SIGA's importer form and its primary key is (`tipoDocumento`, `documento`) where the type is CED / PAS / RNC / TID — the same number under two types is two different parties. `src/utils/documento.ts` owns the rules: `clienteKey`, `entidadKey` (same key from an expediente party), `sigaPartyCode` (the `[RNC|PAS|TID][country][number]` / `[CED][number]` form the XSD documents) and `clienteToEntidad`. Never compare document numbers directly; they are matched with dashes and case stripped. The portal binds a client user through `User.clienteKey`.

**Renglones.** `Partida` carries far more than the grid shows: `src/utils/partida.ts` owns `emptyPartida`, `migratePartida` and `withDerived`. **`unitario` is always derived** (FOB / cantidad) — never write it directly, always route edits through `withDerived`. The fields behind the eye icon live in `PartidaDetailDialog`; they map one-to-one onto ImportDUA.xsd elements, so adding one means adding it to the XML builders **and** to `FIELD_ALIASES` / `rowToPartida` in `excel.ts`. The grid is `RenglonesGrid` (MUI X DataGrid: resizable and filterable columns, in-cell editing through `processRowUpdate`). Its actions column comes first so the eye stays in view. Columns can be dragged by their title or moved from their menu: the free DataGrid has no column reordering (it is a Pro feature), so the order and widths are kept by `src/utils/preferenciasColumnas.ts` in localStorage and applied to the column definitions — widths too, because the definitions are rebuilt on every edit and the grid would otherwise snap them back; a renglón whose subpartida is in `SUBPARTIDAS_NO_TEMPORALES` and has no `codigoProducto` is highlighted yellow with a warning triangle left of the eye. **`unidad` stores the SIGA unit code** (`'3'` = kilogramos): use `UNIDADES`, `unidadSiga()` and `nombreUnidad()` from `catalogos.ts`, never the names. Likewise **`vehiculo.tipo` stores the IC58 code** (`TIPOS_VEHICULO`, `tipoVehiculoSiga()`, `nombreTipoVehiculo()`); the eye dialog offers it as a dropdown and `validarSiga` flags anything else.

**Roles are capability-based.** `src/utils/permisos.ts` maps each role to capabilities; `Layout`'s nav, the Reportería tabs and the Relacionados tabs all filter on `can(role, cap)` rather than checking role names. Adding a page means adding a capability there too. A cliente can also arrive through `#/acceso/<token>`; `buildAccessToken` explains why that token is not a security boundary.

**Numeric inputs** use `src/components/NumberField.tsx`, not `<TextField type="number">`: a number-bound field snaps an emptied input back to 0, so the default 0 could not be deleted. `NumberField` keeps the typed text locally and shows 0 as empty unless `ceroVacio={false}` (rates, where 0% is an answer).

**Status drives progress.** `src/utils/estados.ts` owns the lifecycle: `ExpedienteStatus` is in order (11 statuses), progress is the status position (Registrado 0% … Completo 100%, 10% steps, `computeProgress(status)`), and from Presentado on a file needs its No. Declaración (`requiereNoDeclaracion`, `estadoPermitido`). The status is only ever set by hand: the form disables Presentado onwards while the number is blank, `validarExpediente` (`src/utils/validacionExpediente.ts`) blocks Guardar on both pages for that, a blank Doc. Embarque or a blank tipo de despacho (GENERAL is the default), and the Excel import falls back to Registrado. ETA highlighting, Art. 52 and the dashboard's pendientes all use `antesDePresentado` / `ESTADOS_PRESENTADOS`, so adding a status means editing `ExpedienteStatus`, `NOMBRES_ESTADO`, the colour maps (list, dashboard, reports) and both locales.

**Reporting and validation utilities** are pure and unit-tested, and the pages only render them: `reportes.ts` (the five reports plus the product-history dedup rule), `art52.ts` (late-presentation surcharge; only meaningful for files not yet presented), `vuce.ts` (permit rules by HS chapter, and the non-temporary check against the DGA's real subpartida list in `src/data/subpartidasNoTemporales.ts`), `preliquidacion.ts` (the duty/tax chain — gravamen, ISC including the alcohol/tobacco variant, ITBIS, and the 2023 tasas por servicio in `src/data/tasasServicio.ts`; rates are supplied by the caller, and the tests pin it to the four DGA course examples), `hojaRegistro.ts` (what the hoja de registro says, without renglones; `hojaRegistroPdf.ts` draws it as a PDF with jsPDF, previewed in the shared `PdfPreviewDialog`).

**Preliquidación** is three layers. `preliquidacion.ts` is the arithmetic (rates in, amounts out; a line with no rates adds nothing and is flagged `sinTasas`). `tasas.ts` turns an HS code into rates from the arancel and the ISC rules (`sugerirTasas`). `preliquidacionExpediente.ts` owns the stored state: `Expediente.preliquidacion` freezes the rates per partida id together with the code they were taken for, so a later change to the arancel or to Settings never moves a figure already given, and a line whose code changes is treated as unrated. Amounts are never stored. `PreliquidacionTab` renders it and is mounted only while open, which is what triggers the arancel fetch. Preliquidar never changes the status: moving to Pre-liquidado is manual (Freddie, 2026-12-17). **Rounding follows SIGA's own report** (reverse-engineered from a real one, see KNOWLEDGE.md §6): four-decimal intermediates, taxes rounded per line, totals = rounded sum of the unrounded lines; `tasas.test.ts` pins all 18 lines of that report to the cent. `preliquidacionReporte.ts` lays the result out like SIGA's report (header, renglones, furgones, RD$/US$ values, totals) and is what both the tab and the PDF render; `preliquidacionPdf.ts` draws it with jsPDF + jspdf-autotable, imported on demand so they stay out of the main bundle, and `PdfPreviewDialog` previews, prints and downloads it.

**Import/Export** (`src/utils/excel.ts`, `src/utils/xml.ts`, `ImportExportPage`):
- Excel: the standard format is the **planilla base** (`src/utils/planilla.ts`, downloadable from Import/Export and the renglones grid). `parseWorkbook` reads **only** the sheets named RENGLONES (one row per renglón) and EXPEDIENTE (CAMPO / VALOR pairs, `cabecera`), matched ignoring case and accents; other sheets are listed in `hojasIgnoradas`, and a CSV is read as RENGLONES. Headers and campos are normalised and matched against `FIELD_ALIASES`; unmatched ones are kept in `extra` and reported but not imported. `rowsToExpedientes(rows, { cabecera, tasaCambio, observacionSiga, clientes })` groups rows by DOC. EMBARQUE (one expediente per document), applies the EXPEDIENTE values to each, resolves IMPORTADOR against the Relacionados clientes (RNC or name), and fills catalog names from codes and vice versa. The planilla's FACTURA column is the line's `facturaDva`. **To support a new column name, add an alias to `FIELD_ALIASES`; do not special-case in the page.**
- SIGA XML (`buildSigaImportXml` / `buildSigaExportXml`, `buildSigaXmlFiles` for a mixed selection) — the only XML the app produces; Freddie had the lossless "XML completo" export removed: follows the official DGA `ImportDUA.xsd` / `ExportDUA.xsd` in `docs/siga-xsd/`. Both schemas are `xs:sequence`, so element order in the builders must match the XSD — `xml.test.ts` parses the XSDs and enforces this, so a reordered or misspelled element fails the suite. Untracked required fields are emitted empty on purpose. Where the DGA's field-spec spreadsheets disagree with the XSD, the XSD wins — **except where a DUA SIGA actually accepted says otherwise**: `docs/siga-muestras/ImportDUA-WH26070084A.xml` is the ground truth (unqualified declaration with `xmlns=""`, full party codes, unit-price `FOBValue`, numeric `UnitCode`, product `Remark`…, see KNOWLEDGE.md §6), and `xml.test.ts` rebuilds that declaration from app data and compares it element by element. `src/utils/sigaValidacion.ts` lists what would make SIGA reject a file (short party codes above all, which crash SIGA's import) and the export page shows it before download.

**i18n:** `src/i18n/config.ts` loads `es.json` and `en.json`; default and fallback is `es`. MUI and DataGrid built-in texts follow the language through the theme locale in `App.tsx`; do not pass a `localeText` prop to a DataGrid — props merge shallowly with the theme, so even one key replaces the whole Spanish locale with English. Status labels are looked up as `status.<value>` and expediente type as `expediente.tipo_<value>`, so keys must match values in `types/index.ts`. Both locale files must stay key-for-key in sync.

**Dates:** stored as ISO strings; displayed via `fmtDate` / `fmtDateTime` (`src/utils/date.ts`, dd/mm/yyyy). `declaracion.eta` is a bare `YYYY-MM-DD`: **parse stored dates with `aFecha()`, never `new Date(value)`** — JavaScript reads a bare date as UTC midnight, which in Santo Domingo (UTC-4) is the previous evening, and every ETA showed one day early. Count days with `diasEntre()` (calendar days, local). ETA row highlighting logic is `etaRowClass` in `src/utils/eta.ts`.

**Theme:** `createAppTheme(mode)` in `App.tsx` holds the entire MUI theme including per-component overrides. Prefer theme tokens (`background.paper`, `divider`, `text.secondary`) over hard-coded colors so dark mode keeps working.

## Gotchas

- MUI DataGrid `valueGetter` is the v7+ form `(value, row)`; row selection model is `{ type: 'include', ids: Set }`. Type columns as `GridColDef<Expediente>[]` to get `row` typed.
- MUI `Autocomplete` `renderOption` props include `key`; destructure it out before spreading (`const { key, ...rest } = props`).
- Country names from documents go through `findCountryByName` (`src/data/countries.ts`), which ignores accents, case and Unicode form and knows common English names and abbreviations. `parseWorkbook` decodes UTF-8 CSVs itself: SheetJS reads a CSV without BOM as Windows-1252 and mangled every accent.
- `declaracion.idSecuencia` is obsolete and has no field; it survives only as the `FormNo` fallback. `FormNo` comes from `noDeclaracion`, and the DUA `Remark` from `declaracion.observacionSiga`.
- `README.md` is a short project readme; the Vite template boilerplate and its CSS/asset files were removed. Don't reintroduce `src/index.css` / `App.css`.
- The dev server URL includes the base path: `http://localhost:5173/aduana/`.
