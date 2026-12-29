# Aduana — Project Knowledge

Living document for everything that is *not* derivable from the code: domain background, product decisions, roadmap, open questions, and reference material. `CLAUDE.md` covers how the code is built; this file covers *why* and *what's next*. Fill in the `TODO` sections as answers become known.

---

## 1. What the product is

A case-management tool for a Dominican Republic customs brokerage (agente aduanal). The brokerage handles import/export clearances on behalf of clients (importadores) and files declarations with the DGA. Each clearance is an **expediente**.

- **Agente aduanal (the brokerage):** ARMESSAG, SRL, código `1`. Default agent on new expedientes and Excel imports (`AGENTE_ADUANAL_DEFAULT`).
- **Users:** internal staff (admin, agent) plus a read-only client portal (see `docs/CLIENT_PORTAL.md`).
- **Default currency assumptions:** values in USD; `tasaCambio` defaults to 65 (RD$ per USD).

`TODO`: confirm who the real end users are, how many concurrent users, and whether the brokerage is the sole tenant.

## 2. Domain glossary

| Term (ES) | Meaning | Where in code |
|---|---|---|
| Expediente | Customs case file for one shipment/declaration | `Expediente` type |
| DGA | Dirección General de Aduanas, the DR customs authority | `buildSigaXml` |
| SIGA | Sistema Integrado de Gestión Aduanera, DGA's filing system; target of the SIGA XML export | `src/utils/xml.ts` |
| DUA | Declaración Única Aduanera, the SIGA declaration whose sections the SIGA XML mirrors | `buildSigaXml` |
| Declaración | The customs declaration header (ETA, tipo de despacho, administración, no. declaración, doc. embarque, país procedencia, factura) | `Declaracion` |
| Administración | The DGA regional office / port administration (e.g. Haina Oriental, Caucedo, Puerto Plata); has a numeric code | `ADMINISTRACIONES` |
| Tipo de despacho | Clearance type (SIGA list): GENERAL, NO MANIFIESTO, VENTA AL MERCADO LOCAL, ENTREGA PROVISIONAL, CENTRO LOGISTICO, COMPRA LOCAL Z.F | `TIPOS_DESPACHO` |
| Régimen aduanero | Customs regime (SIGA code); separate import and export lists | `REGIMENES_IMPORTACION`, `REGIMENES_EXPORTACION` |
| Importador / Consignatario | Client and receiving party; consignatario auto-mirrors importador until edited | `ExpedienteForm` Partes tab |
| Suplidor | Foreign supplier. On an expediente: código, nombre, nacionalidad. In master data: + TID, dirección, teléfono, fax, país | `Suplidor`, `SuplidorMaestro` |
| Cliente | Master-data record for an importador, mirroring SIGA's importer form and keyed by (tipoDocumento, documento) | `Cliente` |
| Relacionados | The master-data module (clientes + suplidores) | `relacionadosStore`, `RelacionadosPage` |
| Doc. Embarque / BL | Bill of lading or shipping document number | `declaracion.docEmbarque` |
| Partida / Renglón | Tariff line item. The grid holds HS code, product code, description, qty, unit, origin and FOB; the detail dialog holds brand, condition, certificate, alcohol grade, retail price and vehicle data | `Partida` |
| Factura DVA | Invoice reference on a partida (DVA = Declaración de Valor en Aduana) | `Partida.facturaDva` |
| FOB / CIF | Free on board / Cost+insurance+freight totals | `Valores` |
| Acuerdo | Trade agreement claimed on the declaration (DR-CAFTA, EPA, SGP…) | `ACUERDOS` |
| Depósito | Bonded warehouse the goods move to | `Deposito` |
| ART 52 | Late-presentation surcharge: the declaration was filed too long after arrival | `src/utils/art52.ts` |
| VUCE / SIRE | Ventanilla Única de Comercio Exterior — the permits window a partida may need | `src/utils/vuce.ts` |
| Hoja de registro | Printable summary sheet filed with the declaration | `src/utils/hojaRegistro.ts` |
| Digitador | Data-entry staff assigned to the file | `Expediente.digitador` |
| Gestor | Case manager / dispatcher assigned to the file | `Expediente.gestor` |
| RNC / CED / PAS / TID | SIGA document types: tax ID, cédula, passport, foreign tax ID. Type + number identify a party | `TipoDocumento`, `Cliente.documento` |
| TID | Supplier tax ID in its own country | `SuplidorMaestro.tid` |

## 3. Expediente lifecycle

Statuses with their level (list and levels from Freddie, 2026-12-23). The level is the progress and the colour; statuses that share one are alternatives at the same point.

| Nivel | Estados | % | Color |
|---|---|---|---|
| 0 | `registrado`, `manifestado` | 0 | red #FDDBD4 |
| 1 | `pendiente_info`, `pre_liquidado_pend_info` | 13 | yellow #FFE07A |
| 2 | `pre_liquidado` | 25 | #bfe1f6 |
| 3 | `pre_liquidacion_aprobada`, `pend_aprobaciones` (VUCE/DGA) | 38 | #c6dbe1 |
| 4 | `presentado` — filed with the DGA | 50 | green #E0F4C8 |
| 5 | `en_verificacion` | 63 | #C4E8A0 |
| 6 | `verificado`, `en_espera_pago_impuestos` | 75 | #A0D478 |
| 7 | `despacho` | 88 | #4DB87A |
| 8 | `completo` | 100 | #1A5C38 |

**From Presentado on, the file needs its No. Declaración** (Info. Adicional). The form and the list disable those statuses while the number is blank, Guardar is blocked if a presented file loses its number, and the Excel import starts such a file as Registrado. The status is always set by hand: Preliquidar does not move it, and neither does importing a SIGA XML.

Dashboard: levels 0–3 "Pendientes", 4–7 "En Progreso", 8 "Completados". The client portal's stepper has one step per level.

**ETA highlighting (list view, `etaRowClass`):** below level 4 the row turns orange when the ETA has passed and yellow within 7 days.

## 4. Roadmap ("Episode 2")

Source: product notes from Freddie, Sept 2026. Status as of 2026-09-02.

### UI/UX
- [x] Less-bright light-mode palette
- [x] List columns: Fecha de llegada, Digitador, Gestor (now real fields on the expediente, editable in the Declaración tab, filterable in the list)
- [x] Country dropdown (full ISO list, `src/data/countries.ts`); selecting fills `paisProcedenciaCodigo`, shown read-only
- [x] "Código Administración" read-only field auto-filled from the Administración dropdown; dropdown lists the full SIGA area table with verified codes (see §6)
- [x] Tipo de despacho dropdown: the six real SIGA values (see §6); unknown stored values are still shown
- [x] Dynamic ETA cell styling

### Observations
- [x] "Agregar observación" replaces Notas
- [x] Chronological timeline with timestamp + user; edit/delete inline; Ctrl+Enter submits
- [x] Stored as `Observacion[]` (migrated from the pipe-delimited string via `migrateExpediente`)

### Expediente management
- [x] "Renglones" tab name
- [x] Clone renglón
- [x] Digitador and Gestor on the detail page (chips in the header, selects in the form)

### Data & interoperability
- [x] Excel parsing reads all sheets and all columns; unrecognised columns are surfaced in the preview and a warning. Alias table: `FIELD_ALIASES` in `src/utils/excel.ts`
- [x] Full XML export (every field, `buildFullXml`)
- [x] DGA SIGA XML export now follows the official `ImportDUA.xsd` / `ExportDUA.xsd` (copies in `docs/siga-xsd/`); one file per tipo. Still to confirm against a real SIGA upload: the codes SIGA expects for container type, unit of measure and required-document type.
- [ ] Re-import of the full XML (not requested; would make the full XML a backup format)

### Client-facing portal
- [x] v0 designed and implemented: `/portal` routes, role guard, client bound by importer code. Design doc: `docs/CLIENT_PORTAL.md`
- [ ] Real per-client auth, documents, notifications (needs backend)

### Relacionados (master data)
- [x] Sidebar module with Clientes/Importadores and Suplidores tabs, CRUD dialogs, country picker. The cliente form mirrors SIGA's importer form and is keyed by (tipo de documento, documento)
- [x] Partes tab picks importador / suplidor from master data (freeSolo, so unregistered names still work)
- [ ] Warn when an expediente's importador code has no matching cliente

## 4b. Roadmap ("Episode 3")

Source: product notes from Freddie, 2026-09-03 (SIGA screens + backlog). Done items are marked; the rest is the open backlog with what each one needs.

### Catálogos SIGA — done
- [x] Tipos de despacho with their IC38 codes; the XML emits the code (`tipoDespachoCodigo`)
- [x] Estado de producto IC04-001…011 (`ESTADOS_PRODUCTO`) → `ProductStatusCode`
- [x] Acuerdos comerciales with leyes referenciales (`ACUERDOS`) → `AgreementCode`, now a dropdown on Valores & Régimen
- [x] Remark estándar ("DECLARAMOS EN BASE A LA INFORMACIÓN PROPORCIONADA POR EL CLIENTE") emitted on every DUA
- [ ] **Medidas**: SIGA unit-of-measure codes. `UNIDADES` is still free-text labels; the XML sends the label as `UnitCode`. Needs the DGA table.
- [ ] Container-type and required-document-type codes (same situation)

### Renglones — done
- [x] Código de producto column (`ProductCode`)
- [x] Precio unitario calculated automatically (FOB / cantidad) and shown read-only
- [x] "Ojito" per renglón opening the detail dialog: marca, modelo, estado, año, peso, especificación, descripción adicional, serial, temporal, certificado de origen (+ número), grado alcohólico, precio de venta al detalle, and the vehicle block (tipo, chasis, color, motor, CC). The eye turns blue when a line carries detail.
- [x] All of the above now travel in the SIGA XML

### Relacionados — done
- [x] Suplidor form mirrors SIGA's "Buscar Información Proveedor" (tipo: Persona / Empresa Proveedora Exterior / Empresa Exportadora), keyed by (tipoDocumento, documento) like clientes
- [x] Depósitos tab; `declaracion.depositoDestino` is now a picker over it → `DestinationLocationCode`
- [x] Search box filtering the visible tab

### Expedientes — done
- [x] **Tab Información adicional** — transportista (código, nombre, nacionalidad), medio de transporte, no. viaje/vuelo, no. manifiesto, cargo control, fecha de llegada real, notas. These also fill the DUA elements that used to be exported empty (`TransportCompanyCode`, `TransportNationality`, `TransportMethod`, `ManifestNo`, `CargoControlNo`, `EntryDate`, `VoyageNo`).
- [x] **Tab VUCE** — flags the partidas whose HS chapter needs a permit and names the issuing body (`src/utils/vuce.ts`). This is a local rule table, not a SIRE integration: there is no public VUCE API, so a digitador still confirms in VUCE itself. Replace `REGLAS_VUCE` when an integration exists.
- [x] **Validación productos no temporal** — driven by the DGA's own list of the 1,719 subpartidas that do not admit temporary products (`src/data/subpartidasNoTemporales.ts`, generated from *subpartidas-que-no-admiten-productos-temporales*, version 12, 15/08/2022). On those codes SIGA demands the número de artículo de producto, so the VUCE tab flags a line that is marked temporary **or** has no `codigoProducto`. The régimen plays no part; the earlier régimen 2/3/5 rule was a guess and has been removed.
- [x] **Generación hoja de registro** — our own layout (`hojaRegistro.ts`), a PDF since 2026-12-17 and without renglones. Replace it when the brokerage's real template is available.
- [x] **Preliquidación** — tab on the expediente with a **Preliquidar** button. It loads the arancel, freezes gravamen / ISC / ITBIS per renglón on the expediente, lets the digitador correct any rate by hand, and shows the amounts and the total to pay (see §6, *Preliquidación*). The four worked examples of the DGA course reproduce to the cent, both in the tests and on screen. Exports show a note instead: they pay none of these taxes.

### Usuarios — done
- **ADMIN** — everything, including client reporting and Settings.
- **DIGITADOR** (replaces the old `agent`) — expedientes, XML, the product-history report, and only the Suplidores tab of Relacionados.
- **CLIENTE** — the portal only, and only observations marked public.

`src/utils/permisos.ts` holds the capability table; `Layout` and the report/relacionados tabs read from it. Observations carry `publica` (private by default) with a per-observation toggle for staff and a switch when adding one.

**Client access links.** An admin copies a link from the Relacionados clientes grid; `#/acceso/<token>` signs the visitor in as that cliente with no password. **The token is only base64 of the cliente key, so it is a POC convenience and not a security boundary** — anyone who guesses a client's RNC can build one. A real deployment needs a signed, expiring token from a backend.

### Reportería — done
- **Clientes**: date range, expedientes and contenedores (totals and per month), last 5 expedientes, total CIF, average renglones and contenedores per expediente.
- **Digitadores**: date range, expedientes, renglones, contenedores, Art. 52 count.
- **Gestores**: the same without the Art. 52 column.
- **Historial de productos**: general or per client, exported as ARC > COD PROD > REF > DESCRIPCIÓN > UNIDAD > PAÍS > SUPLIDOR > EXPEDIENTES, with each expediente's status. Built from what is keyed in.
  - Dedup rule (confirmed by Freddie): a product reappearing on another expediente does not create a second row, the expediente is added to the existing one; it duplicates only when the partida or the código de producto changes. When a line has no código de producto the normalised description stands in for it, otherwise unrelated products sharing a tariff heading would collapse together.
- **Estatus**: por llegar, llegados no presentados, con recargo Art. 52, plus the status pie.

**Art. 52** (confirmed by Freddie as a late-presentation surcharge) is computed in `src/utils/art52.ts`: it applies when a file has not reached Presentado and the arrival date (actual if recorded, else ETA) is more than `diasArt52` days ago. **A file already presented cannot be judged**, because the app records no filing date — those are reported as "no evaluable" rather than guessed. Adding a `fechaPresentacion` would close that gap. The window defaults to 30 days and is editable in Settings; confirm the real figure with the DGA.

### Settings — done
- Tasa USD (used for new expedientes) and the Art. 52 window.
- Tarifario: agency services with price, currency and notes.
- Digitadores and gestores are now managed here instead of being constants; the expediente form reads them from the settings store.
- **Automatic USD rate** is not implemented: the browser cannot read aduanas.gob.do directly (CORS), so it needs a backend or a proxy. The page says so.

## 4c. Cambios pedidos el 2026-10-23 — done

From Freddie's list (UI, Excel import, XML), with the files he attached
(`FORMATO PRELIQUIDACION WH26070084A.pdf`, `FORMATO XML WH26070084A_5866 2.xml`, the unit-code table
and the field specs):

- [x] Tabs merged and reordered: **Declaración** (declaración + partes) → **Renglones & Valores** →
  Docs & Contenedores → Info. Adicional → VUCE → Preliquidación → Lista de Verificación.
- [x] Renglones columns resizable and filterable (`RenglonesGrid`, a DataGrid, with a search bar).
- [x] A renglón whose subpartida does not admit temporary products and has no product code is
  highlighted yellow, with a warning triangle left of the eye.
- [x] Preliquidación printable and exportable as PDF, laid out like SIGA's report, and showing FOB,
  seguro, flete, otros, CIF in RD$ and US$, the furgones (with 20/40/45-foot counts), colecturía,
  régimen, BL, importer and agent documents.
- [x] Numeric fields can be emptied (`NumberField`; grid cells show 0 as empty).
- [x] Excel import fills the detail behind the eye (vehicle, chassis, colour, motor, cc, certificate
  of origin, temporal, alcohol grade, retail price, weight, additional description) and maps units
  to SIGA codes. It also fixed `Boolean("NO") === true` for yes/no columns.
- [x] SIGA XML fixed against the accepted DUA; the "Index and length must refer to a location within
  the string" crash was the declarant code (see §6, *SIGA XML*).

## 4d. Cambios pedidos el 2026-11-06 — done

- [x] **Tasa del dólar**: a new expediente takes the rate set in Configuración (also on Excel
  import, which used a fixed 65), and each expediente can change its own; the field shows when it
  differs and offers to go back to the Configuración rate.
- [x] **Valores**: FOB is the sum of the renglones and CIF is FOB + seguro + flete + otros, both
  read-only. Otros is included because SIGA's own preliquidación adds it into Valor CIF; it is 0
  unless filled. An expediente without renglones therefore has FOB 0 (store v10 recomputes them).
- [x] **Renglones**: columns can be moved (drag the title, or Mover a la izquierda / derecha in the
  column menu; Restablecer columnas undoes it). Order and widths are remembered in the browser.
- [x] **Países al importar**: names match with or without accents, in either Unicode form, in
  English or abbreviated ("Spain", "EE.UU."), and UTF-8 CSVs are no longer read as Windows-1252.
- [x] **Fecha de llegada un día menos**: bare dates were parsed as UTC midnight (the evening
  before, in Santo Domingo). Fixed for display, ETA highlighting and the Art. 52 day count, which
  now count calendar days.
- [x] **Declaración**: ID Secuencia removed; No. Declaración moved to Info. Adicional and no
  longer required; Doc. Embarque is the required field.
- [x] **Observación SIGA**: the remark sent in the DUA is a field per expediente under
  Declaración, defaulting to "DECLARAMOS EN BASE A LA INFORMACIÓN PROPORCIONADA POR EL CLIENTE",
  separate from the internal observaciones.
- [x] **One XML button**: "Exportar XML DGA SIGA" stays; "Exportar XML completo" and the lossless
  app XML behind it are gone.

## 4e. Cambios pedidos el 2026-12-17 — done

From Freddie's list, with *PLANILLA BASE.xlsx* attached:

- [x] **Planilla Excel estandarizada.** The importer reads only the sheets RENGLONES (one row per
  renglón; DOC. EMBARQUE groups rows into expedientes) and EXPEDIENTE (CAMPO / VALOR: IMPORTADOR,
  PAIS PROCEDENCIA, ADMINISTRACION, FLETE, SEGURO, OTROS, PESO BRUTO). Other sheets are listed as not
  read. The template is downloadable from Import/Export and from the renglones grid. The app builds
  it (`planilla.ts`) instead of shipping the supplied file, because that file came out of an Excel
  query table and carried the SQL Server connection string it was refreshed from (`User ID=sa`,
  internal server name) plus author names. Same sheets, columns, order, widths and hidden columns;
  the UNITARIO formula is not copied because the app derives the unit price anyway.
  IMPORTADOR may hold the RNC or the name: a registered cliente fills the whole party.
  FACTURA is the line's invoice (Factura_DVA in the source table), so it fills `facturaDva`; the
  declaration's CommercialInvoiceNo stays empty, as in the DUA SIGA accepted.
  *Decision taken without asking:* a CSV (one unnamed sheet) is read as RENGLONES, so the 2026-11-06
  UTF-8 CSV fix keeps working.
- [x] **Tipos de vehículo IC58** (table in §6): the renglón eye dialog offers a dropdown, renglones
  store the code, the XML sends it, imports map names/numbers to it, and the SIGA check flags
  anything else. Store v11 converts stored names.
- [x] **Remark estándar en Configuración**: new expedientes and Excel imports take it; each
  expediente keeps its own copy and can go back to the configured one with a link.
- [x] **Tipo de despacho obligatorio**, GENERAL by default (new, imported, and blank stored records).
- [x] **Filas por página** of the expedientes list saved per user in the browser; default 25.
- [x] **Hoja de registro** without renglones, as a PDF (preview, print, download).
- [x] **Info. Adicional**: fecha de recepción de documentos and fecha de declaración next to the
  No. Declaración. The fecha de declaración also becomes the DUA's DeclarationDate and the
  preliquidación report's "Fecha declaración" when set.
- [x] **No. Declaración required from Presentado on**; **Preliquidar does not change the status**.
- [x] **Lista de Verificación removed**; progress by status; **new status list** (§3).

Open: the fecha de declaración is effectively a filing date, which is what Art. 52 lacked to judge
files already presented (§4b). Not wired in: it needs Freddie to confirm the two dates mean the same.

## 4f. Cambios pedidos el 2026-12-23 — done

- [x] **Guardar PDF donde se elija**: Descargar opens the browser's save dialog (Chrome, Edge). Firefox and
  Safari have no such dialog and still use their downloads folder. The PDF viewer's own toolbar is hidden
  because its download button skipped both the folder and the file name.
- [x] **Importar XML de SIGA** (ImportDUA / ExportDUA) as expedientes, status Registrado. The DUA has no
  exchange rate (Configuración's is used), no supplier per product, and unit prices with only four
  decimals, so a line with a fractional quantity can come back cents away; the preview says so.
- [x] **Tipos de contenedor** as a dropdown, most used worldwide first (order from the world fleet: 40' HC,
  20' dry, 40' dry, 40' reefer HC…). Rows 14 and 15 of the list are both "FURGON CERRADO DE 53'": listed
  once. Old values ("20", "40RF") are converted at store v12. The DUA carries the name: SIGA's
  ContainerType codes are still unknown.
- [x] **Referencia del producto** (REF of the historial): first parenthesis of the description, else what
  follows "REF.", else empty.
- [x] **Llegada real → ETA**, locked while the actual arrival is set. **ETA pendiente** as a checkbox.
- [x] **Orden del listado**: arrival ascending by default. *Interpretation:* "próximos a llegar arriba"
  puts upcoming dates first and past ones after them (each ascending); pending always last; same date by
  least progress.
- [x] **Renglones**: select all, delete selected, delete all (with confirmation; final on Guardar).
- [x] **Peso neto** derived or prorated by FOB (`pesos.ts`), with a Peso column in the grid; prorated weights
  in italics. In the DUA SIGA accepted, the lines add up to the net weight while NetWeight is 0.
- [x] **PRELIQUIDACION_<BL>.pdf** as the default name.
- [x] **Estados con niveles** (§3) and **status change from the list**.
- [x] **Leer PDF**: proposes what a BL, air waybill or arrival notice says, for review before applying. Runs
  in the browser; nothing is uploaded. Text PDFs only. What the brokerage needs from a BL is **the number,
  the containers and the client** (Samuel, 2026-12-23); port of entry, gross weight, supplier and transport
  come along. The button is on Declaración, Docs & Contenedores and Info. Adicional.
  - *Client* = consignee ("to the order of" a company included), or the notify party when that one is the
    registered client or the box says "to order" / a bank. For an exportación, the shipper. Matched by RNC,
    then by name. Not registered: filled as printed, with a note. Same name under another valid RNC: unticked.
  - *Gross weight* = the sum of the containers' weights; unticked when "12,345" could be read two ways or the
    sum does not match the document's total. Net weight and tare are never taken for it.
  Checked against five real BLs from Samuel (COSCO, Maersk ×2, CMA CGM, GAVA house BL): every
  container, type, seal, BL and voyage they print is read. **The ETA is typed by hand**: BLs carry
  none, clients seldom send arrival notices, and the brokerage tracks shipments itself because it changes. On a house BL the shipping line may only appear in the vessel's name: it is
  proposed unticked.
- [x] **Suplidor por renglón**: planilla column SUPLIDOR (last, not in the original file) and a field in the
  eye dialog. The historial uses it, falls back to the first supplier, and lists every supplier of a
  product that came from several.
- [x] **Tipo Pre-liquidación**: out of the dashboard, reports and portal counters, and out of the SIGA
  export. Not asked for but added: a button to convert it into an importación.

Answers from Samuel Messina (ARMESSAG), 2026-12-23, through Freddie: the 53' container listed once is fine;
the list keeps upcoming dates on top in ascending order (as built; arrived ones follow, pending last); a
renglón measured in kilograms weighs its quantity (store v13), another weight can still be typed on it.

## 4g. Rediseño de la interfaz (2026-12-23) — done

Freddie asked to redo the whole UI ("its freaking terrible, looks very googleish"). It was Material UI
with its defaults showing; the declared typefaces were never loaded, so it fell back to Roboto/Arial,
and grey secondary text rendered black because MUI v9 ignores `color="text.secondary"`.

New direction, from the trade: a port and customs-form look. Container wall on the login, a slim top bar
instead of the side menu (the tables get the full width), ruled sheets instead of rounded cards, labels
above square fields, status levels drawn as a "ruta". The dashboard opens with how many files are at
each level, each tile linking to that list. The status pie (13 slices) became labelled bars. No feature
was removed; `@mui/icons-material` and `recharts` are gone. Rules for keeping it consistent: CLAUDE.md, *Look*.

## 4h. Cambios pedidos el 2026-12-29 — done

From Samuel Messina's list, through Freddie.

- [x] **Nuevo Expediente desde BL**, beside "Nuevo Expediente": reads the PDF, asks for the tipo, and does
  not go on without a BL number that is free. What was read goes to the new-expediente form to review; it
  is created on Guardar.
- [x] **País de procedencia** from the port of loading (discharge port for an exportación), through a table
  of foreign ports; ambiguous or unknown ports give nothing. Port of entry, client and gross weight in KG
  were read already.
- [x] **Listado**: the BL is text with a copy button and no longer opens the expediente; the pencil does, and
  its column moved to the front so it is always in view. New Administración column with its filter.
- [x] **Planilla base**: RECURSOS sheet and drop-downs for suplidor, cliente and administración, centred bold
  headers, FALSE / 0 / FOB÷CANTIDAD by default on every row. Suggestions while typing are Excel 365's own;
  older versions show the full list. The lists are a copy: download the planilla again after adding
  clients or suppliers.
- [x] **BL único**: an Excel whose BL already has an expediente adds its renglones there, after showing which
  and warning when they look repeated; a BL in use cannot be given to another expediente. *Interpretation:*
  "FALTA BL" is a placeholder and may repeat; a SIGA XML for a BL in use is refused instead of added.
- [x] **Tipo de expediente** chosen in the Excel preview.
- [x] **Exportar**: Doc. Embarque → Cliente → Descripción → Estado → Renglones; `IMPORTDUA_<BL>.xml` /
  `EXPORTDUA_<BL>.xml`, one per expediente, saved where the user says (a folder when there are several;
  Chrome does not accept Downloads or Desktop themselves as that folder).
- [x] **"Cannot find table 4" in SIGA**: see §6, *SIGA XML*.
- [x] **Historial de productos**: a row per distinct product; the código may repeat. Replaces the rule of
  2026-09-03 (a new row only when partida or código changed).
- [x] **Reporte de clientes**: rows as tall as their five expedientes, and a client search beside the dates.
- [x] **Planilla VUCE** in the VUCE tab: choose renglones (search in every column) and generate the workbook,
  filled the way Samuel's two examples are: HS code without dots, ISO country, SIGA unit code, brand
  and model blank, and the description repeated in ESPECIFICACION. Missing data is listed, not blocked.
- [x] **Excepciones de la Observación SIGA** by client, in Configuración, folded until asked for.

Samuel's team does not like the current look: five directions were drawn for them to choose from
(private artifact, 2026-12-29). Nothing in the app changes until they pick one.

## 5. Known technical debt

- Persistence is `localStorage` only, scoped to the login session: data survives a refresh and is wiped on logout (`clearPersistedData`). Fine for a single-user POC; a backend is required for multi-user use. Every store is `persist`-wrapped, so swapping storage for an API is the main job.
- Because the session lives in `sessionStorage` and the data in `localStorage`, closing the tab without logging out leaves the data in place until the next explicit logout. Acceptable for a POC on a trusted machine; a shared machine would want the data cleared on session end too.
- `ExpedienteForm` is one ~450-line component. Splitting per tab is straightforward when it grows.
- No component tests; only utilities are covered.
- `main` branch does not exist; everything deploys from `dev`.
- Bundle is a single ~1.9 MB chunk (MUI + DataGrid + xlsx + recharts). Route-level code splitting would help if load time matters.

## 6. Reference data

### Administraciones (SIGA `AreaCode`)

Official SIGA area table (supplied by Freddie on 2026-09-03 from the SIGA catalog; every entry in `ADMINISTRACIONES` is `verificado: true`). The area code is also the first segment of every declaration number (`10030-IC01-2310-0047D5` = area 10030, import declaration, Oct 2023) and liquidation number (`10030-CL11-…`).

| Código | Área |
|---|---|
| 10000 | DIRECCION GENERAL DE ADUANAS |
| 10010 | ADMINISTRACION SANTO DOMINGO |
| 10020 | ADMINISTRACION HAINA OCCIDENTAL |
| 10030 | ADMINISTRACION HAINA ORIENTAL |
| 10040 | ADMINISTRACION BOCA CHICA |
| 10050 | ADMINISTRACION SAN PEDRO DE MACORIS |
| 10060 | ADMINISTRACION LA ROMANA |
| 10070 | ADMINISTRACION PUERTO PLATA |
| 10080 | ADMINISTRACION AZUA |
| 10090 | ADMINISTRACION BARAHONA |
| 10100 | ADMINISTRACION CABO ROJO |
| 10110 | ADMINISTRACION MANZANILLO |
| 10120 | ADMINISTRACION SAMANA |
| 10130 | ADMINISTRACION SANCHEZ |
| 10140 | ADMINISTRACION PEDERNALES |
| 10150 | ADMINISTRACION PUERTO MULTIMODAL CAUCEDO |
| 10160 | ADMINISTRACION PUERTO LA CANA |
| 00406 | ADMINISTRACION ARROYO BARRIL |
| 20010 | AEROPUERTO INTERNACIONAL GREGORIO LUPERON PUERTO PLATA |
| 20020 | AEROPUERTO INTERNACIONAL LICEY (Cibao) |
| 20030 | AEROPUERTO DR. JOAQUIN BALAGUER (La Isabela) |
| 20040 | AEROPUERTO PUNTA CANA |
| 20050 | AEROPUERTO INTERNACIONAL JOSE FRANCISCO PEÑA GOMEZ (AILA carga) |
| 20051 | ADMINISTRACION AEROPORTUARIA AILA PASAJEROS |
| 20060 | AEROPUERTO MARIA MONTES (Barahona) |
| 20070 | AEROPUERTO INTERNACIONAL LA ROMANA |
| 20080 | AEROPUERTO JUAN BOSCH (EL CATEY) |
| 00428 | AEROPUERTO ARROYO BARRIL |
| 01197 | AEROPUERTO PUNTA CANA TERMINAL DE PASAJEROS |
| 30010 | ADMINISTRACION ELIAS PIÑA |
| 30020 | ADMINISTRACION DAJABON |
| 30030 | ADMINISTRACION JIMANI |
| 00447 | OFICINA SATELITE LA DESCUBIERTA |

The earlier web research had independently confirmed 10030, 10150 and 20050 from DGA rulings, which agree with this table. The seed data originally carried 10020 for Puerto Plata (really Haina Occidental) and 10040 for Caucedo (really Boca Chica); both are fixed, and `migrateExpediente` (store version 3) corrects persisted records by matching the stored administración name to the table.

### Regímenes (SIGA `RegimenCode`)

Also from the SIGA catalog. Import and export have different lists, so the form shows `regimenesFor(tipoExpediente)`.

| Importación | | Exportación | |
|---|---|---|---|
| 1 | DESPACHO A CONSUMO | 16 | EXPORTACION NACIONAL |
| 2 | ADMISION TEMPORAL | 2 | ADMISION TEMPORAL |
| 3 | ADMISIÓN TEMPORAL SIN TRANSFORMACIÓN | 4 | DEPOSITO LOGISTICO |
| 4 | DEPOSITO LOGISTICO | 5 | SALIDA TEMPORAL |
| 6 | DEPOSITO FISCAL | 11 | ZONAS FRANCAS INDUSTRIAL Y ESPECIALES |
| 7 | DEPOSITO DE REEXPORTACION | 17 | REEMBAQUE |
| 10 | ZONA FRANCA COMERCIAL | 20 | CONSUMO DE REEXPORTACION |
| 11 | ZONAS FRANCAS INDUSTRIAL Y ESPECIALES | | |
| 14 | REIMPORTACION | | |
| 15 | DEPOSITO PARTICULAR | | |

### Puertos (SIGA `EntryPort` / `DeparturePort`)

`src/data/puertos.ts` holds the Dominican entries of the DGA master port table (tabla-maestra-codigos-puertos-noviembre-2019-v2.xlsx, aduanas.gob.do). Codes are UN/LOCODE (DOHAI Río Haina, DOCAU Caucedo, DOSDQ Santo Domingo, DOPOP Puerto Plata, DOBCC Boca Chica, DOSPM San Pedro de Macorís...). The form stores the port name; `findPuerto` resolves it to the code for the SIGA XML.

### Tipos de despacho (SIGA `ClearanceType`)

The six values SIGA offers, in the order its dropdown shows them (screenshot from SIGA, 2026-09-03):

| Tipo de despacho | Note |
|---|---|
| GENERAL | Default; the ordinary manifested clearance |
| NO MANIFIESTO | Land borders, airports and advance (anticipada) declarations, per the DUA manual |
| VENTA AL MERCADO LOCAL | Free-zone goods sold into the local market |
| ENTREGA PROVISIONAL | Provisional release |
| CENTRO LOGISTICO | Logistics-centre movement |
| COMPRA LOCAL Z.F | Local purchase by a free-zone company |

SIGA shows labels only, so the XML carries the label. Earlier guesses (MANIFIESTO, ANTICIPADO, URGENTE, EXPRESO) are not SIGA values; `TIPO_DESPACHO_LEGACY` maps them (MANIFIESTO/URGENTE/EXPRESO → GENERAL, ANTICIPADO → NO MANIFIESTO) and `migrateExpediente` rewrites persisted records at store version 4.

### Preliquidación (impuestos de importación)

Each step feeds the next, so the order is not negotiable:

```
CIF USD  = FOB + seguro + flete + otros
CIF RD$  = CIF USD × tasa de cambio
Gravamen = CIF RD$ × % arancel                    (Ley 146-00)
ISC      = (CIF RD$ + Gravamen) × % ISC           (Ley 11-92, título IV)
ITBIS    = (CIF RD$ + Gravamen + ISC) × 18%       (Ley 11-92, título III)
```

Alcohol and tobacco are the exception. Their ISC is charged on the **retail** price, plus a
specific amount, and only the sum feeds ITBIS:

```
ISC ad-valorem = precio de venta al por menor × cantidad × %   (alcohol 10%, tabaco 20%)
ISC específico = monto × grado alcohólico × litros             (alcohol)
               = monto × cajetillas                            (tabaco)
```

The specific amounts are indexed by DGII every quarter and live in Settings (`iscMontos`), not
in a constant. Defaults come from the 2026 course: RD$764.29 per litre of absolute alcohol (the
course multiplies it by grado × litros) and RD$32.33 per pack of 10 cigarettes. The law tabulates
the pack of 20 at twice the pack of 10 (50.0 vs 25.0 in its base table), so the default for 20
is RD$64.66 — derived, not sourced.

Seguro, flete and otros are declared for the whole shipment but taxed per line, so
`preliquidar` prorates them by each line's share of FOB.

**Rounding, as SIGA does it.** Reverse-engineered from a real SIGA preliquidación (BL WH26070084A,
18 lines, tasa 60.92) and confirmed on every line: SIGA works in SQL Server `money` (four decimals).

```
gastos de la línea = round4((seguro + flete + otros) × FOB línea / FOB total)
CIF RD$ (interno)  = round4((FOB línea + gastos) × tasa)        → shown as round2
Gravamen           = round2(CIF interno × %)
ISC                = round2((CIF interno + Gravamen) × %)
ITBIS              = round2((CIF interno + Gravamen + ISC) × %)
Totales            = round2(Σ montos sin redondear)             → may differ by cents from Σ shown
Impuestos a pagar  = Total gravamen + Total ISC + Total ITBIS
```

Rounding the CIF to cents before the taxes, or summing the displayed lines, each miss SIGA by a few
cents (17/18 and 15/18 lines). The report's RD$ value block converts each declared value on its
own (CIF RD$ 2,844,719.10 there, against 2,844,719.11 as the sum of the lines).

**Tasas por servicio aduanero** (Norma General 01-2023, in `src/data/tasasServicio.ts`) are
charged on top of the taxes and supersede the Ley 226-06 figures still printed in training
material: RD$258.26 per import DUA, US$110.31 per 20' container, US$147.07 per 40'/45'
container and per vehicle, US$0.37/kg consolidated, US$0.74/TM bulk. Vehicles also pay primera
placa (17% of CIF RD$) and a CO2 levy of 0–3%, neither of which is implemented.

The arancel's ITBIS column marks **exemptions only**: an explicit `0` means exempt, a blank
means the standard 18%. Confirmed against `0106.14.00` (conejos, 8% gravamen / 0% ITBIS).

**Where the rates come from.**

- *Gravamen and ITBIS*: `src/data/arancel.json`, extracted from *Arancel Aduanas 7ma Enmienda.pdf*
  by `scripts/extraer-arancel.mjs`. The PDF has no table structure, and the naive reading
  (rates in reading order) misassigns lines on amended pages, where the rate column drifts up
  to ~6pt off the code column. The script aligns rates to lines per page with a monotone
  one-to-one alignment instead, and its header lists every trap it handles (doubled glyph
  runs, split codes like `0702` `.` `00.12`, codes with a space, 7pt superscripts, `500 micras`
  in the rate column). Result: 7,697 subpartidas, every one with a gravamen in the DR bands
  0/3/8/14/20/25/40, 721 ITBIS-exempt. `tasas.test.ts` checks those counts against the file.
- *ISC* (`src/data/isc.ts`, Ley 11-92 art. 375 as amended by Ley 253-12):
  - the art. 375 table — 76 entries, 15 of them whole partidas — charged on (CIF RD$ + gravamen);
    a subpartida entry wins over its partida (85.29 is 20% but 8529.10.10/20 antennas are 10%);
  - alcohol, partidas 22.03–22.08: 10% of the retail price + the per-litre amount;
  - cigarettes, 2402.20.10/20 and 2402.90.00 (pack of 20) and 2402.20.30/40 (pack of 10): 20% of
    the retail price + the per-pack amount. Cigars (2402.10) pay the 20% but have no tabulated
    amount and get a "verify" note.
  - Nine annex codes no longer exist in the 7ma enmienda. Four are mapped to their successors by
    description (jacuzzis 7418.20.11 and 7615.20.11, 8516.79.xx, yates 8903.3x.11), 8415.90.00 is
    covered by partida 84.15, and four have no clear successor — pocket cassette players, digital
    cameras, video cameras, cell antennas. Their ISC is **not** applied; lines in the subheadings
    they moved to get a "verify" note.

**Not modelled** (the tab warns where it can): preferential rates per acuerdo; regimes other than
despacho a consumo, which may suspend or exempt taxes; the per-kilo / per-tonne service fee for
loose cargo; vehicles' primera placa and CO2 levy; the ISC on fuels (Ley 112-00, not in the
annex); and 24.03 tobacco, which the art. 375 table puts at 130% ad valorem while párrafo VIII
also names "productos del tabaco" for the 20% retail rate — the table is applied.

**Seed data caveat**: apart from 4818.30.00, the seed expedientes use invented HS codes
(`8542.31.01`, `2005.99.01`…) that are not in the arancel, so those files preliquidate as
"sin tasas". That is the screen working as intended, not a bug.

### SIGA XML

The DGA publishes the XSDs SIGA accepts on upload ("Archivos XSD necesarios para trabajar en SIGA", aduanas.gob.do/de-interes/descargas). Copies are in `docs/siga-xsd/`. `buildSigaImportXml` / `buildSigaExportXml` follow `ImportDUA.xsd` / `ExportDUA.xsd` element by element. Fields the app does not track but the schema requires (`BrandCode`, `ModelCode`, `ContainerPlate`) are emitted empty so SIGA asks for them on upload. The DGA also publishes field specs as spreadsheets (*declaration-information* / *declaration-export-information*, 77 fields each, 39 and 41 required); where they disagree with the XSD the XSD wins, because that is what validates the upload — the spec sheets name the header field `ImDeclarationNo` and spell `CommercialInvoiceno`, while the schema elements are `FormNo` and `CommercialInvoiceNo`. The required-document blocks (`ImpDeclarationDocument` / `ExpDeclarationRequiredDocument`) are `minOccurs="0"` but not optional in practice when there are containers: see *Cannot find table 4* below. `xml.test.ts` parses the XSDs at test time and asserts that every element the builders emit exists in the schema and follows its `xs:sequence` order. Codes for ContainerType and RequiredDocumentCode are SIGA-internal and unknown; the app sends the container type's name. Declaration numbers follow `<AreaCode>-IC01-<YYMM>-<seq>` for imports and liquidations `<AreaCode>-CL11-<YYMM>-<seq>`.

**"Cannot find table 4"** (Samuel, 2026-12-29; stack `RegisterDUA.SetImpDeclarationDocument` →
`DataTableCollection.get_Item(4)`). SIGA loads the file with .NET's `DataSet.ReadXml`, which makes one
table per kind of block, and then takes them by position: declaration 0, supplier 1, product 2,
container 3, document 4. Reproduced with `ReadXml`: a file with containers and no document block has
four tables, so `Tables[4]` throws; one without containers does not get that far, which is why it only
happened sometimes and why the accepted sample (no containers) loads. The app now emits a document block,
the commercial invoice, whenever there are containers, and a blank supplier block when none is entered so
that the positions hold. Its contents follow the DGA's draft on invoice payment methods (1 Oct 2019,
<https://aduanas.gob.do/media/a3ehxx54/borrador-especificaciones-cambios-dua-importación-para-forma-de-pago-factura.pdf>):
`RequiredDocumentCode` `RDOC-001` for the invoice, `N/D` where there is no name or phone, and
`PaymentMethodCode` CL31-01 to CL31-07 (efectivo, cheque, tarjeta, transferencia, carta de crédito, dación
en pago, donación). The app does not know the payment method and leaves it blank: SIGA asks for it ("Debe elegir
una Forma de Pago"). *Inferred from the stack and the draft, not yet confirmed with a real upload.* For exports the
document code is unknown and stays blank.

**What SIGA really accepts** — from `docs/siga-muestras/ImportDUA-WH26070084A.xml`, a DUA that
loaded without errors, where it departs from a literal reading of the XSD or the spec sheets:

- **The cause of the upload crash** (`Index and length must refer to a location within the string`
  in `SetImpDeclaration`): `DeclarantCode` was the agent's internal code `1`. SIGA slices party
  codes by position, so `ConsigneeCode`, `ImporterCode` and `DeclarantCode` must all be
  `[RNC|PAS|TID][país][número]` — the declarant is the brokerage, `RNC214130339198`. Store v9
  gives ARMESSAG its RNC 130339198, and the export page flags any short party code.
- The XSD has no `elementFormDefault`, so everything below the root is unqualified: the
  declaration carries `xmlns=""`. The root also declares the `xsd`/`xsi` namespaces.
- `FOBValue` is the **unit** price (Σ FOBValue × Qty = TotalFOB). Money columns take four
  decimals, so with a fractional quantity FOBValue × Qty can miss the line FOB by cents (US$ 3,456
  for 1,430.5 kg → 2.4159 × 1,430.5 = 3,455.94). SIGA itself works from unit prices.
- `UnitCode` is the numeric SIGA code (table below); `HSCode` has no dots.
- A product without a registered code is declared temporary (`TempProductYN` true) with its line
  number as `ProductCode`. Unknown brand/model: code `0`, name `NA`. `ProductYear` and `VehicleCC`
  are smallint: `0`, never empty. Unknown dates: `1900-01-01T12:00:00`. `DeclarationDate` is the
  date at midnight: the Info. Adicional fecha de declaración when recorded, otherwise the day the
  XML is built.
- Each product ends with a `Remark` repeating its description; the published XSD does not list it.
- `FormNo` carries the **No. Declaración** (SIGA's field spec calls it "ImDeclarationNo — número de
  la declaración"). It used to carry the ID secuencia, which Freddie declared obsolete; files that
  still have one and no declaration number fall back to it. *Assumption — confirm with a SIGA
  upload.* The header `Remark` is the expediente's Observación SIGA.
- Left empty because the app has labels, not SIGA codes: `TransportMethod`, and
  `TransportCompanyCode` unless a carrier code was entered. `BrokerEmployeeCode` and
  `BrokerCompanyCode` are empty in the accepted DUA and stay empty.

**Vehicle types** (`VehicleType`, table IC58, supplied 2026-12-17). There is no IC58-006 or
IC58-007 in the list; they are not invented.

| Código | Tipo | Código | Tipo |
|---|---|---|---|
| IC58-001 | AMBULANCIA | IC58-018 | DEMÁS MAQUINARIAS AGRÍCOLAS |
| IC58-002 | AUTOBUS MAS DE 30 PASAJEROS | IC58-019 | FRIGORIFICOS |
| IC58-003 | AUTOBUS PRIVADO | IC58-020 | FUNEBRE |
| IC58-004 | AUTOBUS PUB. INTERURB. | IC58-021 | HORMIGONEROS |
| IC58-005 | AUTOBUS PUB. URBANO | IC58-022 | JEEP |
| IC58-008 | AUTOMOVIL PRIVADO | IC58-023 | MAQUINA PESADA |
| IC58-009 | AUTOMOVIL TURISTICO | IC58-024 | MICROBUS DE 16 A 30 PASAJEROS |
| IC58-010 | CAMION BOMBEROS | IC58-025 | MINIBUS DE 10 A 16 PASAJEROS |
| IC58-011 | CAMION CISTERNAS | IC58-026 | MOTOCARGA |
| IC58-012 | CAMION GRUA | IC58-027 | MOTOCICLETA |
| IC58-013 | CAMIONETA | IC58-028 | MOTOCULTORES |
| IC58-014 | CARGA | IC58-029 | REMOLQUE |
| IC58-015 | CARRITOS DE GOLF | IC58-030 | TRACTORES |
| IC58-016 | COMPACTADORES DE BASURA | IC58-031 | TRACTORES ORUGAS |
| IC58-017 | DEMAS CAMIONES | IC58-032 | VOLTEO |

**SIGA unit codes** (`tabla-codigos-unidades-marzo-2018.xlsx`): 1 Unidades, 2 Gramos, 3 Kilogramos,
4 Metros, 5 Par (32 also says Par), 6 Metros cúbicos, 7 Quintales, 8 Metros cuadrados, 9 Toneladas
métricas, 10 Litros, 11 Barriles, 12 Galones, 13 1000 kWh, 14 Kilate. The IG0xx codes in the same
file are package types (caja, bultos, furgón…), not units of measure. "Docenas" has no SIGA code.

**Country codes:** ISO 3166-1 numeric, zero-padded to 3 chars (724 España, 356 India, 156 China, 764 Tailandia, 276 Alemania, 756 Suiza, 214 República Dominicana). Names uppercase Spanish. The DGA port table uses the same numeric codes, which confirms the convention.

### Identificación de clientes (documento dinámico)

The Relacionados cliente form mirrors SIGA's **Buscar Información de Importador** field for field: Tipo\*, Documento\* (type + number), Nombre\*, E-Mail, Calle, Ciudad, Teléfono, Zona, Fax, País de Origen\* (\* = required in SIGA).

**The primary key is the pair (tipoDocumento, documento)**, not any single field. SIGA's document types are CED, PAS, RNC and TID, so the same number under two types is two different parties. `clienteKey` renders the pair as `RNC:101000011`, comparing numbers with dashes, spaces and case removed; `entidadKey` computes the same key from a party stored on an expediente, defaulting to RNC for records written before the type field existed.

SIGA "Tipo" values, in its own order: Persona, Empresa Importadora, Empresa de Admisión Temporal, Empresa Industrial, Empresa Comercial, Empresa de Tiendas Z.F., Organización Externa, Empresa de Especial a Z.F., ExpressCompany, Empresa Compradora, Empresa Logística.

**Party codes in the DUA.** ImportDUA.xsd documents ConsigneeCode / ImporterCode / DeclarantCode as `[RNC|PAS][Country Code][Identity Number]` or `[CED][Identity Number]`. `sigaPartyCode` composes exactly that: `RNC214101000011` for a Dominican company, `PAS724X1234567` for a Spanish passport holder, `CED00112345678` for a cédula (no country segment). TID follows the RNC shape. This is why an expediente stores the document type and issuing country alongside the number, in the optional `tipoDocumento` / `paisDocumento` fields of `EntidadAduanal`.

Suplidores were left on their own `codigo` + `tid`; only the importer side was switched.

**Mock logins:** admin@aduana.com / admin123, agente@aduana.com / agente123, cliente@aduana.com / cliente123 (client bound to importer 8115, BRAVO S A).

**Excel import:** only the planilla's RENGLONES and EXPEDIENTE sheets are read (§4e). Headers and campos are matched after normalisation (lowercase, accents/spaces/punctuation removed), so "País de Procedencia", "PAIS PROCEDENCIA" and `paisProcedencia` all work. Rows sharing a DOC. EMBARQUE become one expediente; each row is one renglón; the EXPEDIENTE values apply to every expediente of the file; suplidor/documento/contenedor columns are collected across the group and de-duplicated. A "Notas"/"Observaciones" column becomes observations.

`TODO`: attach a sample real input Excel to the repo (e.g. `docs/samples/`).

## 7. Links

- Repo: https://github.com/freddieg10/aduana
- Deployed (GitHub Pages): https://freddieg10.github.io/aduana/
- DGA administraciones directory (PDF): https://www.aduanas.gob.do/de-interes/administraciones-aduaneras-y-depositos/
- DGA downloads incl. SIGA XSD zip: https://www.aduanas.gob.do/de-interes/descargas/
- DGA port master table (xlsx): https://www.aduanas.gob.do/media/12xia04q/tabla-maestra-codigos-puertos-noviembre-2019-v2.xlsx
- SIGA DUA import manual (PDF): https://www.aduanas.gob.do/media/irwp5ta2/declaracion-importacion-uexterno-version2.pdf
- SIGA DUA export manual (PDF): https://www.aduanas.gob.do/media/naqhll4z/manual-declaracio-n-de-exportacio-n.pdf

## 8. Decision log

| Date | Decision | Why |
|---|---|---|
| 2026-04-10 | HashRouter + `base: '/aduana/'` | GitHub Pages has no server-side rewrite for SPA routes |
| 2026-04-10 | Zustand over Redux/Context | Small POC, minimal boilerplate |
| 2026-06-26 | Observations stored inside `notes` string | Avoided a type migration while prototyping the timeline UI |
| 2026-09-02 | Observations become `Observacion[]`; persisted state migrated (store version 2) | The string encoding was duplicated in three pages and impossible to export cleanly |
| 2026-09-02 | `localStorage` persistence for all stores | Data loss on refresh made the POC unusable for real trials; cheapest fix without a backend |
| 2026-09-02 | Shared `ExpedienteForm` for create and detail | The two pages had drifted apart; every field change needed two edits |
| 2026-09-02 | Client portal inside the same SPA, keyed by importer code | No backend yet; importer code is already on every declaration |
| 2026-09-02 | Provisional codes for administraciones beyond the six confirmed | Roadmap asked for the full list; codes flagged in code and here until DGA list is obtained |
| 2026-09-03 | Administraciones renamed to the official DGA directory; codes 10030/10150/20050 verified from DGA rulings; Caucedo corrected from 10040 to 10150; SIGA export rewritten against the official XSDs | Research on aduanas.gob.do; no public code table exists, but declaration numbers embed the area code |
| 2026-09-03 | Full SIGA area table and import/export regime tables loaded into `catalogos.ts`; store version 3 remaps stale codes by name | Freddie supplied the SIGA catalog tables |
| 2026-09-03 | Real tipo de despacho list loaded; invented values mapped away at store version 4 | Freddie supplied the SIGA dropdown |
| 2026-09-03 | RNC became the cliente primary key and the importer code; the separate `codigo` field was dropped (relacionados store v1, expedientes store v5 remap old codes) | Freddie: "the codigo should be the RNC field, this will be the PK and is required". SIGA builds `ImporterCode` from the RNC, so one field serves both |
| 2026-09-03 | Roles reworked to admin / digitador / cliente with a capability table, and observations gained a public flag | Freddie's user-type notes: a digitador sees less than an admin, and a cliente sees only public observations |
| 2026-09-03 | Client access by link rather than a password account | Freddie: "CLIENTES = acceso a través de un link generado por admin". Implemented unsigned for the POC and documented as insecure |
| 2026-09-03 | Art. 52 computed only for files not yet presented | The app stores no filing date, so lateness of an already-filed declaration is unknowable; reporting it as "no evaluable" beats guessing |
| 2026-09-03 | VUCE implemented as a local rule table, not an integration | No public SIRE API; the table names the likely permit and issuing body so the digitador knows what to check |
| 2026-09-03 | Renglones gained the full SIGA line detail behind a per-row dialog rather than more grid columns | The grid stays readable; vehicle/alcohol/certificate fields are rare but required by the XSD when present |
| 2026-09-03 | Unit price is derived, never entered | Freddie: "en renglones cálculo automático de precio unitario". A stored unitario is ignored on import and re-derived |
| 2026-09-03 | Suplidores switched to the SIGA proveedor form and keyed by document, matching clientes | Freddie supplied the SIGA screen; expediente suplidor codes migrated from SUP-0n to the TID |
| 2026-09-03 | Session-scoped persistence: logout clears the persisted stores and resets them to seed, with a confirmation dialog | Freddie: "add a persistor to state, so I can refresh without losing data - cleared when logged out". Theme excluded as it is a display preference |
| 2026-09-03 | Cliente form rebuilt to match SIGA's importer form; the key became the dynamic pair (tipoDocumento, documento) rather than the RNC alone; party codes in the SIGA XML are now composed per the XSD | Freddie supplied the SIGA screen: the document type dropdown (CED/PAS/RNC/TID) makes the identifier dynamic |
| 2026-09-02 | Excel import matches normalised header aliases rather than exact names | Client spreadsheets vary in capitalisation and accents |
| 2026-09-08 | Preliquidación built as a pure module with rates as an input, not a built-in tariff lookup | The arancel table is 7,675 subpartidas extracted from a 633-page PDF and is not yet in the repo; keeping rates out lets the formula be unit-tested against the four course examples today and fed a real table later |
| 2026-09-08 | ISC for alcohol and tobacco charged on the retail price plus a specific amount, not on CIF | Ley 11-92 párrafos V y VIII; the DGA course examples only reconcile this way (whisky 2208.30.20 and cigarrillos 2402.20.30 both match to the cent) |
| 2026-09-08 | "Productos no temporales" rekeyed from régimen to the DGA's subpartida list | Freddie supplied the official list; the régimen 2/3/5 rule was invented and wrong. The list also encodes which codes need the número de artículo de producto |
| 2026-09-08 | The XSD outranks the DGA field-spec spreadsheets where they disagree | The XSD is what SIGA validates the upload against; the spreadsheets carry SIGA's internal field labels (ImDeclarationNo, CommercialInvoiceno) that do not exist as elements |
| 2026-10-19 | Preliquidación wired to a tab on the expediente; the arancel ships as `src/data/arancel.json`, loaded as its own chunk the first time the tab opens | Freddie: "where is the button to preliquidar an expediente?". 460 KB (104 KB gzipped) is too much for the main bundle but fine on demand |
| 2026-10-19 | Rates are frozen on the expediente per renglón, with the HS code they were taken for; amounts are always recomputed | A rate edited by hand must survive a reload, and a figure given to a client must not move when the arancel or the Settings amounts change. Storing amounts would go stale the moment a value is corrected |
| 2026-10-19 | A renglón with no rates adds nothing and marks the total incomplete, instead of defaulting to 0% gravamen and 18% ITBIS | The default looked like a real figure; an unknown is now visibly unknown |
| 2026-10-19 | The arancel rates are matched to lines by geometry (monotone alignment per page), not reading order | Reading order misassigned rates on amended pages where the rate column is offset; the alignment also recovered six subpartidas the first pass dropped |
| 2026-10-19 | Expediente detail page keyed by id | Found while testing: going detail-to-detail (bell, dashboard, reports) kept the previous expediente's form, and Save would have written it over the new one |
| 2026-10-23 | A DUA that SIGA accepted outranks the XSD and the spec sheets, and is kept in `docs/siga-muestras` with a test that rebuilds it element by element | The XSD-faithful file crashed SIGA; the accepted one is the only evidence of what SIGA parses |
| 2026-10-23 | Preliquidación rounding copied from SIGA's own report, not chosen | Freddie's sample report reconciles only with four-decimal intermediates and once-rounded totals; matching SIGA to the cent avoids explaining differences to clients |
| 2026-10-23 | Renglón units stored as SIGA codes, migrated at store v9 | SIGA rejects names; storing the code removes a translation step that could drift. Unknown legacy values ("DOCENAS") stay visible rather than guessed |
| 2026-10-23 | PDF drawn with jsPDF + autotable, loaded on demand, previewed in the browser's viewer for printing | One renderer for paper and file; html-to-canvas would rasterize the text; the libraries stay out of the main bundle |
| 2026-10-23 | `NumberField` with local text for numeric inputs | A number-bound `type="number"` field cannot be emptied; Freddie could not delete the default 0 |
| 2026-11-06 | FOB and CIF derived from the renglones and enforced in the store, not only in the form | Freddie: they are not manually editable. Enforcing it where expedientes are written keeps the XML, the preliquidación and the form consistent whatever path the data took |
| 2026-11-06 | CIF includes Otros | SIGA's preliquidación report sums Otros into Valor CIF, and so does the tax base; leaving it out would make the screen disagree with both |
| 2026-11-06 | Column reordering built on the free DataGrid, with order and widths in localStorage | Reordering is a DataGrid Pro feature; the preference is per browser like the theme, not session data |
| 2026-11-06 | Bare dates parsed as local days (`aFecha`), day counts by calendar | `new Date('YYYY-MM-DD')` is UTC midnight: one day early in Santo Domingo, which Freddie reported on the ETA |
| 2026-11-06 | FormNo from No. Declaración | ID secuencia declared obsolete; the field spec names the element the declaration number. To confirm with a real upload |
| 2026-12-17 | Excel import reads only RENGLONES and EXPEDIENTE; the planilla base is generated by the app | Freddie standardised the format. The supplied workbook embedded an SQL Server connection string with the `sa` login, which must not be served from GitHub Pages |
| 2026-12-17 | Checklist removed; progress is the status position | Freddie: progress follows the selected status. Eleven statuses give exact 10% steps |
| 2026-12-17 | Status rules (number from Presentado on, required tipo de despacho) enforced in the form and the import, not in the store | The store silently rewriting a status would surprise the user; the pages show why Guardar is disabled |
| 2026-12-17 | Rows per page kept per user id in localStorage, outside the session-scoped stores | A display preference must survive logout, and Freddie asked for it per user |
| 2026-12-23 | Interface redesigned over MUI instead of replacing it | MUI's behaviour (grid, dialogs, accessibility) works; what looked like Google was its default styling. Overriding it in one theme file kept every feature and its tests |
| 2026-12-23 | Progress and colour hang from a status level instead of its position | Freddie: several statuses can share a level and percentage |
| 2026-12-23 | The typed net weight is stored apart from the derived one (`pesoNetoDigitado`) | Without it, correcting one line's weight would hand the difference to another line as if it had been prorated |
| 2026-12-23 | PDF reading in the browser with pdf.js and layout rules, no OCR or external service | Shipping documents are client data; nothing leaves the machine and there is no backend. Everything read is a proposal the user ticks |
| 2026-12-23 | A container number must pass its ISO 6346 check digit to be read from a PDF | It rejects misread or look-alike numbers outright |
| 2026-12-17 | One `PdfPreviewDialog` for the preliquidación and the hoja de registro | Same preview/print/download behaviour; the hoja moved from HTML to PDF |
| 2026-12-29 | Own OOXML writer (`libroXlsx.ts`, on fflate) for the planilla base | SheetJS's free version writes no styles, tables or data validation, and ExcelJS would add about 1 MB. Checked by opening the result in Excel 16 |
| 2026-12-29 | Drop-downs of the planilla warn instead of forbidding | A new client or supplier must still fit in the sheet; it is registered later |
| 2026-12-29 | Lines from a second Excel are added, never merged or replaced | Samuel asked for a sum; a line that looks repeated is only warned about, since two equal lines can be real |
| 2026-12-29 | An expediente from a BL is reviewed in the form before it exists | A misread number would create a wrong unique BL |
