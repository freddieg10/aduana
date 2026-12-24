import { createElement } from 'react';
import { alpha, createTheme, type PaletteMode, type Theme } from '@mui/material';
import type {} from '@mui/x-data-grid/themeAugmentation';
import { esES as gridEs, enUS as gridEn } from '@mui/x-data-grid/locales';
import { esES as materialEs, enUS as materialEn } from '@mui/material/locale';
import {
  Add, ArrowDown, ArrowDropDown, ArrowUp, Check, CheckCircle, Close, Columns, Delete, Download, Filter, Info, MoreVert, Remove, Search, SwapVert, Tune,
  VisibilityOff, WarningAmber,
} from './components/iconos';

/**
 * The look of the app: a customs form at a port office. White panels ruled with hairlines on a
 * stone ground, deep petrol for the frame and the actions, square corners, labels above their
 * fields. The status colours (`estados.ts`) are meant to be the only bright thing on screen, so
 * nothing here competes with them. MUI supplies the behaviour; everything that made it look
 * like Material (ripples, floating labels, shadows, pills) is turned off below.
 */
const COLORES = {
  light: {
    fondo: '#EFF0EB', panel: '#FFFFFF', realce: '#F6F7F3', linea: '#D8DBD3', lineaFuerte: '#A7AFA6', tinta: '#14201F', tinta2: '#55615E',
    primario: '#0F4A4C', primarioFuerte: '#0A3537', sobrePrimario: '#FFFFFF', barra: '#0E3B3D',
    error: '#B93220', aviso: '#8F5B00', info: '#1F6480', exito: '#2C7038', secundario: '#6B4A33',
  },
  dark: {
    fondo: '#0B1314', panel: '#121E1F', realce: '#182728', linea: '#273839', lineaFuerte: '#4C6162', tinta: '#E7ECE8', tinta2: '#9DAFAB',
    primario: '#86CDC6', primarioFuerte: '#A6DED8', sobrePrimario: '#06201F', barra: '#081011',
    error: '#F08A78', aviso: '#E5B55C', info: '#86BEDA', exito: '#8CCB95', secundario: '#D3AE92',
  },
} as const;

/** The dark strip at the top is the same in both modes; its text does not follow the palette. */
export const BARRA = { texto: '#E9F0EC', tenue: '#A9C2BE', marca: '#F05A3C', alto: 52 } as const;

const RADIO = 3;

const cuadro = (theme: Theme, marcado: boolean) => ({
  width: 17, height: 17, borderRadius: RADIO - 1, display: 'grid', placeItems: 'center',
  border: `1.5px solid ${marcado ? theme.palette.primary.main : theme.palette.lineaFuerte}`,
  backgroundColor: marcado ? theme.palette.primary.main : theme.palette.background.paper,
  color: theme.palette.primary.contrastText,
  '& svg': { fontSize: 14, strokeWidth: 3 },
});

export const createAppTheme = (mode: PaletteMode, idioma: string) => {
  const c = COLORES[mode];
  const base = createTheme({
    palette: {
      mode,
      primary: { main: c.primario, dark: c.primarioFuerte, light: c.primario, contrastText: c.sobrePrimario },
      secondary: { main: c.secundario },
      background: { default: c.fondo, paper: c.panel },
      error: { main: c.error }, warning: { main: c.aviso }, info: { main: c.info }, success: { main: c.exito },
      text: { primary: c.tinta, secondary: c.tinta2 },
      divider: c.linea,
      action: { hover: alpha(c.primario, 0.06), selected: alpha(c.primario, 0.1) },
      realce: c.realce, lineaFuerte: c.lineaFuerte, barra: c.barra,
    },
    shape: { borderRadius: RADIO },
    typography: {
      fontFamily: '"Archivo Variable", "Archivo", "Helvetica Neue", Arial, sans-serif',
      h4: { fontSize: '1.75rem', lineHeight: 1.15, fontWeight: 680, fontStretch: '88%', letterSpacing: '-0.005em' },
      h5: { fontSize: '1.375rem', lineHeight: 1.2, fontWeight: 660, fontStretch: '90%' },
      h6: { fontSize: '1.0625rem', lineHeight: 1.3, fontWeight: 650, fontStretch: '95%' },
      subtitle1: { fontSize: '0.9375rem', fontWeight: 600 },
      subtitle2: { fontSize: '0.875rem', fontWeight: 620 },
      body1: { fontSize: '0.9375rem' },
      body2: { fontSize: '0.875rem' },
      caption: { fontSize: '0.8125rem', lineHeight: 1.4 },
      button: { textTransform: 'none', fontWeight: 600, letterSpacing: 0 },
    },
    transitions: { duration: { enteringScreen: 120, leavingScreen: 90, short: 120, shorter: 100, standard: 140 } },
  });

  return createTheme(base, {
    components: {
      MuiCssBaseline: {
        styleOverrides: {
          body: { fontFeatureSettings: '"tnum" 1' },
          'input[type=number]::-webkit-inner-spin-button, input[type=number]::-webkit-outer-spin-button': { WebkitAppearance: 'none', margin: 0 },
          'input[type=number]': { MozAppearance: 'textfield' },
          '::selection': { backgroundColor: alpha(c.primario, 0.22) },
        },
      },

      /* ---- actions ---- */
      MuiButtonBase: {
        defaultProps: { disableRipple: true, disableTouchRipple: true },
        styleOverrides: { root: { fontFamily: 'inherit', '&.Mui-focusVisible': { outline: `2px solid ${c.primario}`, outlineOffset: 2 } } },
      },
      MuiButton: {
        defaultProps: { disableElevation: true },
        styleOverrides: {
          root: { minHeight: 36, padding: '6px 14px', borderRadius: RADIO, transition: 'background-color .12s, border-color .12s' },
          sizeSmall: { minHeight: 30, padding: '3px 10px', fontSize: '0.8125rem' },
          sizeLarge: { minHeight: 44, padding: '9px 18px', fontSize: '0.9375rem' },
          outlined: {
            borderColor: c.lineaFuerte, backgroundColor: c.panel,
            '&:hover': { borderColor: 'currentColor', backgroundColor: c.realce },
          },
          text: { '&:hover': { backgroundColor: alpha(c.primario, 0.07) } },
          startIcon: { marginRight: 6, '& > *:nth-of-type(1)': { fontSize: 18 } },
        },
      },
      MuiIconButton: { styleOverrides: { root: { borderRadius: RADIO, '&:hover': { backgroundColor: alpha(c.tinta, 0.07) } } } },
      MuiToggleButton: {
        styleOverrides: {
          root: {
            borderColor: c.lineaFuerte, padding: '3px 10px', fontWeight: 600, color: c.tinta2,
            '&.Mui-selected, &.Mui-selected:hover': { backgroundColor: c.primario, color: c.sobrePrimario, borderColor: c.primario },
          },
        },
      },
      MuiLink: { defaultProps: { underline: 'always' }, styleOverrides: { root: { textUnderlineOffset: 2, fontWeight: 600, verticalAlign: 'baseline' } } },

      /* ---- surfaces ---- */
      MuiPaper: { defaultProps: { elevation: 0 }, styleOverrides: { root: { backgroundImage: 'none' }, outlined: { borderColor: c.linea } } },
      MuiCard: { styleOverrides: { root: { border: `1px solid ${c.linea}`, borderRadius: RADIO, boxShadow: 'none', overflow: 'visible' } } },
      MuiCardContent: { styleOverrides: { root: { padding: 20, '&:last-child': { paddingBottom: 20 } } } },
      MuiMenu: { styleOverrides: { paper: { border: `1px solid ${c.lineaFuerte}`, boxShadow: '0 10px 28px rgba(8, 20, 20, .18)', marginTop: 4 }, list: { padding: 4 } } },
      MuiPopover: { styleOverrides: { paper: { border: `1px solid ${c.lineaFuerte}`, boxShadow: '0 10px 28px rgba(8, 20, 20, .18)' } } },
      MuiMenuItem: { styleOverrides: { root: { fontSize: '0.875rem', minHeight: 34, borderRadius: RADIO - 1, '&.Mui-selected': { fontWeight: 620 } } } },
      MuiDialog: { styleOverrides: { paper: { border: `1px solid ${c.lineaFuerte}`, borderRadius: RADIO + 1, boxShadow: '0 24px 64px rgba(8, 20, 20, .32)' } } },
      MuiBackdrop: { styleOverrides: { root: { '&:not(.MuiBackdrop-invisible)': { backgroundColor: 'rgba(9, 24, 25, .55)' } } } },
      MuiDialogTitle: { styleOverrides: { root: { fontSize: '1.1875rem', fontWeight: 660, fontStretch: '92%', padding: '16px 24px', borderBottom: `1px solid ${c.linea}` } } },
      MuiDialogContent: { styleOverrides: { root: { padding: '20px 24px', '.MuiDialogTitle-root + &': { paddingTop: 20 } } } },
      MuiDialogActions: { styleOverrides: { root: { padding: '12px 24px', borderTop: `1px solid ${c.linea}`, backgroundColor: c.realce } } },
      MuiTooltip: {
        defaultProps: { arrow: false },
        styleOverrides: { tooltip: { backgroundColor: mode === 'light' ? c.tinta : '#E7ECE8', color: mode === 'light' ? '#fff' : '#14201F', fontSize: '0.8125rem', fontWeight: 500, borderRadius: RADIO - 1, padding: '5px 9px' } },
      },
      MuiAlert: {
        defaultProps: {
          iconMapping: {
            error: createElement(WarningAmber, { fontSize: 'inherit' }), warning: createElement(WarningAmber, { fontSize: 'inherit' }),
            info: createElement(Info, { fontSize: 'inherit' }), success: createElement(CheckCircle, { fontSize: 'inherit' }),
          },
          components: { CloseIcon: Close },
        },
        styleOverrides: {
          root: ({ ownerState }: { ownerState: { severity?: 'error' | 'warning' | 'info' | 'success' } }) => {
            const tono = base.palette[ownerState.severity ?? 'success'].main;
            return {
              alignItems: 'center', padding: '4px 14px', borderRadius: RADIO, fontSize: '0.875rem', color: c.tinta,
              border: `1px solid ${alpha(tono, 0.4)}`, backgroundColor: alpha(tono, mode === 'light' ? 0.07 : 0.12),
              '& .MuiAlert-icon': { color: tono, fontSize: 20, marginRight: 10 },
            };
          },
        },
      },

      /* ---- fields: the label sits above a square box, as on a form ---- */
      MuiInputLabel: {
        defaultProps: { shrink: true },
        styleOverrides: {
          root: {
            fontSize: '0.8125rem', fontWeight: 600, lineHeight: 1.35, color: c.tinta2,
            '&.Mui-focused': { color: c.primario }, '&.Mui-error': { color: c.error },
          },
          outlined: { position: 'static', transform: 'none', maxWidth: '100%', marginBottom: 5, whiteSpace: 'normal', pointerEvents: 'auto' },
          asterisk: { color: c.error },
        },
      },
      MuiOutlinedInput: {
        defaultProps: { notched: false },
        styleOverrides: {
          root: {
            borderRadius: RADIO, backgroundColor: c.panel,
            '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: c.tinta2 },
            '&.Mui-focused .MuiOutlinedInput-notchedOutline': { borderWidth: 1, borderColor: c.primario, boxShadow: `0 0 0 3px ${alpha(c.primario, 0.18)}` },
            // Disabled, or filled in by the app: shaded, so it does not read as a box to type in.
            '&.Mui-disabled, &:has(> input[readonly])': { backgroundColor: c.realce },
            '&.Mui-disabled .MuiOutlinedInput-notchedOutline': { borderColor: c.linea },
            '&.MuiInputBase-multiline': { padding: '8px 11px' },
          },
          input: { padding: '8px 11px', '.MuiInputBase-multiline &': { padding: 0 } },
          notchedOutline: { top: 0, borderColor: c.lineaFuerte, transition: 'border-color .12s, box-shadow .12s', '& legend': { display: 'none' } },
        },
      },
      MuiInputBase: { styleOverrides: { root: { fontSize: '0.875rem', lineHeight: 1.45 }, input: { height: '1.45em', '&.MuiInputBase-inputMultiline': { height: 'auto' }, '&.Mui-disabled': { WebkitTextFillColor: c.tinta2 } } } },
      MuiInput: {
        styleOverrides: {
          root: {
            '&::before': { borderColor: 'transparent' },
            '&:hover:not(.Mui-disabled, .Mui-error)::before': { borderBottom: `1px solid ${c.lineaFuerte}` },
            '&::after': { borderBottomWidth: 1.5 },
          },
        },
      },
      MuiFormHelperText: { styleOverrides: { root: { margin: '5px 0 0', fontSize: '0.8125rem', lineHeight: 1.35 } } },
      MuiSelect: { defaultProps: { IconComponent: ArrowDropDown }, styleOverrides: { icon: { fontSize: 18, right: 9 }, select: { minHeight: '1.45em' } } },
      MuiAutocomplete: {
        defaultProps: { popupIcon: createElement(ArrowDropDown, { fontSize: 'small' }), clearIcon: createElement(Close, { fontSize: 'small' }) },
        styleOverrides: {
          root: { '& .MuiOutlinedInput-root': { padding: '0 36px 0 0' }, '& .MuiOutlinedInput-root .MuiAutocomplete-input': { padding: '8px 11px' } },
          paper: { border: `1px solid ${c.lineaFuerte}`, boxShadow: '0 10px 28px rgba(8, 20, 20, .18)', marginTop: 4 },
          option: { fontSize: '0.875rem' },
        },
      },
      MuiCheckbox: {
        defaultProps: {
          icon: createElement('span', { className: 'cuadro' }),
          checkedIcon: createElement('span', { className: 'cuadro marcado' }, createElement(Check, { fontSize: 'inherit' })),
          indeterminateIcon: createElement('span', { className: 'cuadro marcado' }, createElement(Remove, { fontSize: 'inherit' })),
        },
        styleOverrides: { root: ({ theme }: { theme: Theme }) => ({ padding: 7, borderRadius: RADIO, '& .cuadro': cuadro(theme, false), '& .cuadro.marcado': cuadro(theme, true), '&.Mui-disabled': { opacity: 0.45 } }) },
      },
      MuiSwitch: {
        styleOverrides: {
          root: { width: 38, height: 22, padding: 0, margin: '0 8px 0 11px' },
          sizeSmall: { width: 34, height: 20, padding: 0, '& .MuiSwitch-switchBase': { padding: 3 }, '& .MuiSwitch-thumb': { width: 14, height: 14 }, '& .MuiSwitch-switchBase.Mui-checked': { transform: 'translateX(14px)' } },
          switchBase: { padding: 3, '&.Mui-checked': { transform: 'translateX(16px)', color: c.panel, '& + .MuiSwitch-track': { opacity: 1, backgroundColor: c.primario } } },
          thumb: { width: 16, height: 16, borderRadius: RADIO - 1, boxShadow: 'none', backgroundColor: c.panel },
          track: { borderRadius: RADIO, opacity: 1, backgroundColor: c.lineaFuerte },
        },
      },
      MuiFormControlLabel: { styleOverrides: { label: { fontSize: '0.875rem' } } },

      /* ---- navigation inside a page ---- */
      MuiTabs: {
        styleOverrides: {
          root: { minHeight: 42, borderBottom: `1px solid ${c.linea}` },
          indicator: { height: 3, backgroundColor: c.primario },
        },
      },
      MuiTab: {
        styleOverrides: {
          root: { minHeight: 42, minWidth: 0, padding: '8px 2px', marginRight: 26, fontSize: '0.9375rem', fontWeight: 560, color: c.tinta2, '&:hover': { color: c.tinta }, '&.Mui-selected': { color: c.tinta, fontWeight: 660 } },
        },
      },

      /* ---- data ---- */
      MuiChip: {
        defaultProps: { deleteIcon: createElement(Close) },
        styleOverrides: {
          deleteIcon: { fontSize: 15, marginRight: 6, color: c.tinta2, '&:hover': { color: c.tinta } },
          deleteIconSmall: { fontSize: 15, marginRight: 5 },
          root: { borderRadius: RADIO, fontWeight: 600, fontSize: '0.8125rem', height: 28 },
          sizeSmall: { height: 23, fontSize: '0.78rem' },
          outlined: { borderColor: c.lineaFuerte },
          label: { paddingLeft: 9, paddingRight: 9 },
          labelSmall: { paddingLeft: 8, paddingRight: 8 },
        },
      },
      MuiTableCell: {
        styleOverrides: {
          root: { borderColor: c.linea, fontSize: '0.875rem' },
          head: { fontSize: '0.8125rem', fontWeight: 620, color: c.tinta2, backgroundColor: c.realce, lineHeight: 1.35 },
          footer: { borderTop: `2px solid ${c.lineaFuerte}` },
        },
      },
      MuiDataGrid: {
        defaultProps: {
          rowHeight: 42, columnHeaderHeight: 40,
          slots: {
            columnSortedAscendingIcon: ArrowUp, columnSortedDescendingIcon: ArrowDown, columnUnsortedIcon: SwapVert, columnFilteredIcon: Filter,
            columnMenuIcon: MoreVert, columnMenuFilterIcon: Filter, columnMenuHideIcon: VisibilityOff, columnMenuManageColumnsIcon: Columns,
            columnMenuSortAscendingIcon: ArrowUp, columnMenuSortDescendingIcon: ArrowDown, columnMenuUnsortIcon: SwapVert, columnMenuClearIcon: Close,
            columnSelectorIcon: Columns, openFilterButtonIcon: Tune, exportIcon: Download, quickFilterIcon: Search, quickFilterClearIcon: Close,
            filterPanelAddIcon: Add, filterPanelDeleteIcon: Delete, filterPanelRemoveAllIcon: Delete, booleanCellTrueIcon: Check, booleanCellFalseIcon: Remove,
            menuItemCheckIcon: Check, moreActionsIcon: MoreVert,
          },
        },
        styleOverrides: {
          root: {
            border: 0, fontSize: '0.875rem', borderRadius: 0,
            '--DataGrid-t-color-border-base': c.linea,
            '--DataGrid-t-header-background-base': c.realce,
            '--DataGrid-rowBorderColor': c.linea,
            '& .MuiDataGrid-columnSeparator': { opacity: 0 },
            '& .MuiDataGrid-columnHeaders:hover .MuiDataGrid-columnSeparator': { opacity: 1 },
            '& .MuiDataGrid-cell:focus, & .MuiDataGrid-cell:focus-within, & .MuiDataGrid-columnHeader:focus, & .MuiDataGrid-columnHeader:focus-within': { outlineColor: c.primario, outlineOffset: -1 },
          },
          columnHeaderTitle: { whiteSpace: 'normal', lineHeight: 1.2, fontWeight: 620, fontSize: '0.8125rem', color: c.tinta2 },
          row: { '&:hover': { backgroundColor: alpha(c.primario, 0.05) }, '&.Mui-selected, &.Mui-selected:hover': { backgroundColor: alpha(c.primario, 0.1) } },
          toolbar: { minHeight: 44, borderBottom: `1px solid ${c.linea}` },
          footerContainer: { minHeight: 44 },
        },
      },
      MuiTablePagination: { styleOverrides: { toolbar: { minHeight: 44 }, selectLabel: { fontSize: '0.8125rem' }, displayedRows: { fontSize: '0.8125rem' }, select: { fontSize: '0.8125rem', '&&': { paddingRight: 26 } }, selectIcon: { right: 4 } } },
      MuiBadge: { styleOverrides: { colorError: { backgroundColor: BARRA.marca, color: '#fff' }, badge: { fontSize: '0.7rem', fontWeight: 700, minWidth: 17, height: 17, padding: '0 4px' } } },
      MuiCircularProgress: { defaultProps: { thickness: 4 } },
    },
  }, ...(idioma.startsWith('en') ? [gridEn, materialEn] : [gridEs, materialEs]));
};

declare module '@mui/material/styles' {
  interface Palette { realce: string; lineaFuerte: string; barra: string }
  interface PaletteOptions { realce?: string; lineaFuerte?: string; barra?: string }
}
