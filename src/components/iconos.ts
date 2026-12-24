import { createElement, forwardRef } from 'react';
import { SvgIcon, type SvgIconProps } from '@mui/material';
import {
  IconAdjustmentsHorizontal, IconAlertTriangle, IconArrowDown, IconArrowLeft, IconArrowRight, IconArrowUp, IconArrowsSort, IconBell, IconBuildingStore,
  IconCalculator, IconCheck, IconChevronDown, IconCircleCheck, IconColumns3, IconCopy, IconDeviceFloppy, IconDotsVertical, IconDownload, IconEye, IconEyeOff,
  IconFileDollar, IconFileText, IconFileTypePdf, IconFilter, IconGripVertical, IconHeadset, IconHistory, IconInfoCircle, IconLink, IconLogout, IconMenu2,
  IconMessage, IconMessagePlus, IconMinus, IconMoon, IconPackageExport, IconPackageImport, IconPencil, IconPlus, IconPrinter, IconRestore, IconSearch,
  IconSelectAll, IconShieldLock, IconSun, IconTableDown, IconTrash, IconTrashX, IconUpload, IconX, type TablerIcon,
} from '@tabler/icons-react';

/**
 * The app's icons: Tabler's outline set behind MUI's SvgIcon, so `fontSize`, `color` and `sx`
 * work as in any MUI icon. Every icon is imported from here, never from an icon package, which
 * keeps one stroke and one style across the app.
 */
const icono = (Dibujo: TablerIcon, nombre: string) => {
  const Icono = forwardRef<SVGSVGElement, SvgIconProps & { sortingOrder?: unknown }>(({ sx, ...props }, ref) => {
    // The data grid hands this to its sort icons; it must not reach the DOM.
    delete props.sortingOrder;
    return createElement(SvgIcon, {
      ref, inheritViewBox: true, component: Dibujo, strokeWidth: 1.75, ...props,
      // Outline icons are drawn with strokes: SvgIcon's solid fill would blot them out.
      sx: [{ fill: 'none' }, ...(Array.isArray(sx) ? sx : [sx])],
    } as SvgIconProps);
  });
  Icono.displayName = nombre;
  return Icono;
};

export const Add = icono(IconPlus, 'Add');
export const AddComment = icono(IconMessagePlus, 'AddComment');
export const AdminPanelSettings = icono(IconShieldLock, 'AdminPanelSettings');
export const ArrowBack = icono(IconArrowLeft, 'ArrowBack');
export const ArrowDown = icono(IconArrowDown, 'ArrowDown');
export const ArrowDropDown = icono(IconChevronDown, 'ArrowDropDown');
export const ArrowForward = icono(IconArrowRight, 'ArrowForward');
export const ArrowUp = icono(IconArrowUp, 'ArrowUp');
export const Article = icono(IconFileText, 'Article');
export const Calculate = icono(IconCalculator, 'Calculate');
export const Check = icono(IconCheck, 'Check');
export const CheckCircle = icono(IconCircleCheck, 'CheckCircle');
export const Close = icono(IconX, 'Close');
export const Columns = icono(IconColumns3, 'Columns');
export const Comment = icono(IconMessage, 'Comment');
export const ContentCopy = icono(IconCopy, 'ContentCopy');
export const DarkMode = icono(IconMoon, 'DarkMode');
export const Delete = icono(IconTrash, 'Delete');
export const DeleteSweep = icono(IconTrashX, 'DeleteSweep');
export const Download = icono(IconDownload, 'Download');
export const DragIndicator = icono(IconGripVertical, 'DragIndicator');
export const Edit = icono(IconPencil, 'Edit');
export const ExportPackage = icono(IconPackageExport, 'ExportPackage');
export const Filter = icono(IconFilter, 'Filter');
export const ImportPackage = icono(IconPackageImport, 'ImportPackage');
export const Info = icono(IconInfoCircle, 'Info');
export const LightMode = icono(IconSun, 'LightMode');
export const Link = icono(IconLink, 'Link');
export const Logout = icono(IconLogout, 'Logout');
export const Menu = icono(IconMenu2, 'Menu');
export const MoreVert = icono(IconDotsVertical, 'MoreVert');
export const Notifications = icono(IconBell, 'Notifications');
export const PictureAsPdf = icono(IconFileTypePdf, 'PictureAsPdf');
export const Print = icono(IconPrinter, 'Print');
export const Remove = icono(IconMinus, 'Remove');
export const RequestQuote = icono(IconFileDollar, 'RequestQuote');
export const RestartAlt = icono(IconRestore, 'RestartAlt');
export const Restore = icono(IconHistory, 'Restore');
export const Save = icono(IconDeviceFloppy, 'Save');
export const Search = icono(IconSearch, 'Search');
export const SelectAll = icono(IconSelectAll, 'SelectAll');
export const Storefront = icono(IconBuildingStore, 'Storefront');
export const SupportAgent = icono(IconHeadset, 'SupportAgent');
export const SwapVert = icono(IconArrowsSort, 'SwapVert');
export const TableView = icono(IconTableDown, 'TableView');
export const Tune = icono(IconAdjustmentsHorizontal, 'Tune');
export const Upload = icono(IconUpload, 'Upload');
export const Visibility = icono(IconEye, 'Visibility');
export const VisibilityOff = icono(IconEyeOff, 'VisibilityOff');
export const WarningAmber = icono(IconAlertTriangle, 'WarningAmber');
