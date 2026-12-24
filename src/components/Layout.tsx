import { useState } from 'react';
import { Link as RouterLink, Outlet, useLocation, useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import {
  Badge, Box, Button, ButtonBase, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, Divider, Drawer, IconButton,
  ListItemIcon, Menu, MenuItem, ToggleButton, ToggleButtonGroup, Tooltip, Typography,
} from '@mui/material';
import { ArrowDropDown, DarkMode, LightMode, Logout, Menu as MenuIcon, Notifications } from './iconos';
import { BARRA } from '../theme';
import { useAuthStore } from '../store/authStore';
import { useNotificationStore } from '../store/notificationStore';
import { useExpedientesStore } from '../store/expedientesStore';
import { useThemeStore } from '../store/themeStore';
import type { UserRole } from '../types';
import Marca from './Marca';

const STAFF: UserRole[] = ['admin', 'digitador'];

const NAV_ITEMS: { key: string; path: string; roles: UserRole[] }[] = [
  { key: 'dashboard', path: '/dashboard', roles: STAFF },
  { key: 'expedientes', path: '/expedientes', roles: STAFF },
  { key: 'relacionados', path: '/relacionados', roles: STAFF },
  { key: 'reports', path: '/reports', roles: STAFF },
  { key: 'importExport', path: '/import-export', roles: STAFF },
  { key: 'settings', path: '/settings', roles: ['admin'] },
  { key: 'portal', path: '/portal', roles: ['cliente'] },
];

/**
 * The frame: one slim bar with the sections across it, so the page below keeps the whole width
 * for its tables. On a phone the sections move into a side sheet.
 */
export default function Layout() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const unreadCount = useNotificationStore((s) => s.unreadCount());
  const markAllRead = useNotificationStore((s) => s.markAllRead);
  const notifications = useNotificationStore((s) => s.notifications);
  const markRead = useNotificationStore((s) => s.markRead);
  const getExpById = useExpedientesStore((s) => s.getById);
  const themeMode = useThemeStore((s) => s.mode);
  const toggleThemeMode = useThemeStore((s) => s.toggleMode);

  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifAnchor, setNotifAnchor] = useState<null | HTMLElement>(null);
  const [userAnchor, setUserAnchor] = useState<null | HTMLElement>(null);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);

  const isClient = user?.role === 'cliente';
  const navItems = NAV_ITEMS.filter((n) => user && n.roles.includes(user.role));

  /** Logging out wipes the data persisted for the session, so it is confirmed first. */
  const handleLogout = () => {
    setLogoutConfirmOpen(false);
    logout();
    navigate('/login');
  };

  const enlace = (key: string, path: string, vertical = false) => {
    const activo = location.pathname.startsWith(path);
    return (
      <ButtonBase
        key={key} component={RouterLink} to={path} onClick={() => setMobileOpen(false)} aria-current={activo ? 'page' : undefined}
        sx={{
          px: 1.75, height: vertical ? 46 : BARRA.alto, justifyContent: 'flex-start', whiteSpace: 'nowrap',
          fontFamily: 'inherit', fontSize: '0.9375rem', fontWeight: activo ? 650 : 500, color: activo ? BARRA.texto : BARRA.tenue,
          // The current section carries the container's own orange.
          boxShadow: activo ? `inset ${vertical ? '3px 0' : '0 -3px'} 0 ${BARRA.marca}` : 'none',
          '&:hover': { color: BARRA.texto, bgcolor: 'rgba(255,255,255,.06)' },
          '&.Mui-focusVisible': { outlineColor: BARRA.texto, outlineOffset: -3 },
        }}
      >
        {t(`nav.${key}`)}
      </ButtonBase>
    );
  };

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: 'background.default' }}>
      <Box
        component="header"
        sx={{ position: 'sticky', top: 0, zIndex: 'appBar', bgcolor: 'barra', color: BARRA.texto, display: 'flex', alignItems: 'center', height: BARRA.alto, px: { xs: 1, md: 3 }, borderBottom: 1, borderColor: 'rgba(255,255,255,.08)' }}
      >
        <IconButton color="inherit" onClick={() => setMobileOpen(true)} aria-label={t('nav.menu')} sx={{ display: { md: 'none' }, mr: 0.5 }}><MenuIcon /></IconButton>
        <Box sx={{ mr: { xs: 'auto', md: 3 } }}><Marca /></Box>
        <Box component="nav" sx={{ display: { xs: 'none', md: 'flex' }, flexGrow: 1 }}>{navItems.map((n) => enlace(n.key, n.path))}</Box>

        {!isClient && (
          <>
            <Tooltip title={t('notifications.title')}>
              <IconButton color="inherit" onClick={(e) => setNotifAnchor(e.currentTarget)} aria-label={t('notifications.title')}>
                <Badge badgeContent={unreadCount} color="error"><Notifications /></Badge>
              </IconButton>
            </Tooltip>
            <Menu
              anchorEl={notifAnchor} open={Boolean(notifAnchor)} onClose={() => setNotifAnchor(null)}
              slotProps={{ paper: { sx: { width: 360, maxHeight: 440 } } }}
            >
              <Box component="li" sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', px: 1.5, py: 0.75 }}>
                <Typography variant="subtitle2">{t('notifications.title')}</Typography>
                {unreadCount > 0 && <Button size="small" onClick={() => { markAllRead(); setNotifAnchor(null); }}>{t('notifications.markAllRead')}</Button>}
              </Box>
              <Divider />
              {notifications.length === 0 && <MenuItem disabled>{t('notifications.noNotifications')}</MenuItem>}
              {notifications.slice(0, 8).map((n) => {
                const exp = getExpById(n.expedienteId);
                return (
                  <MenuItem
                    key={n.id} sx={{ whiteSpace: 'normal', alignItems: 'flex-start', gap: 1.25, py: 1 }}
                    onClick={() => { markRead(n.id); setNotifAnchor(null); if (exp) navigate(`/expedientes/${exp.id}`); }}
                  >
                    <Box sx={{ width: 7, height: 7, borderRadius: '1px', mt: 0.8, flexShrink: 0, bgcolor: n.read ? 'transparent' : BARRA.marca }} />
                    <Box>
                      <Typography variant="body2" sx={{ fontWeight: n.read ? 400 : 600 }}>{n.message}</Typography>
                      {exp && <Typography variant="caption" color="textSecondary">{exp.reference} — {exp.importador.nombre}</Typography>}
                    </Box>
                  </MenuItem>
                );
              })}
            </Menu>
          </>
        )}

        <Button color="inherit" onClick={(e) => setUserAnchor(e.currentTarget)} endIcon={<ArrowDropDown />} data-testid="user-menu" sx={{ ml: 0.5, fontWeight: 550, '&:hover': { bgcolor: 'rgba(255,255,255,.08)' } }}>
          {user?.name}
        </Button>
        <Menu
          anchorEl={userAnchor} open={Boolean(userAnchor)} onClose={() => setUserAnchor(null)}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }}
          slotProps={{ paper: { sx: { width: 250 } } }}
        >
          <Box component="li" sx={{ px: 1.5, py: 1 }}>
            <Typography variant="subtitle2">{user?.name}</Typography>
            <Typography variant="caption" color="textSecondary">{user && t(`auth.role_${user.role}`)}</Typography>
          </Box>
          <Divider sx={{ my: 0.5 }} />
          <Box component="li" sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', px: 1.5, py: 0.5 }}>
            <Typography variant="body2">{t('nav.idioma')}</Typography>
            <ToggleButtonGroup size="small" exclusive value={i18n.language} onChange={(_, lang) => lang && i18n.changeLanguage(lang)}>
              <ToggleButton value="es">ES</ToggleButton>
              <ToggleButton value="en">EN</ToggleButton>
            </ToggleButtonGroup>
          </Box>
          <MenuItem onClick={toggleThemeMode}>
            <ListItemIcon>{themeMode === 'dark' ? <LightMode fontSize="small" /> : <DarkMode fontSize="small" />}</ListItemIcon>
            {t(themeMode === 'dark' ? 'nav.modoClaro' : 'nav.modoOscuro')}
          </MenuItem>
          <MenuItem onClick={() => { setUserAnchor(null); setLogoutConfirmOpen(true); }} data-testid="logout">
            <ListItemIcon><Logout fontSize="small" /></ListItemIcon>
            {t('nav.logout')}
          </MenuItem>
        </Menu>
      </Box>

      <Drawer
        open={mobileOpen} onClose={() => setMobileOpen(false)} sx={{ display: { md: 'none' } }}
        slotProps={{ paper: { sx: { width: 270, bgcolor: 'barra', color: BARRA.texto, borderRadius: 0 } } }}
      >
        <Box sx={{ px: 1.75, py: 2 }}><Marca /></Box>
        {navItems.map((n) => enlace(n.key, n.path, true))}
      </Drawer>

      <Box component="main" sx={{ px: { xs: 2, md: 3 }, pt: { xs: 2.5, md: 3 }, pb: 6, maxWidth: 1800, mx: 'auto' }}>
        <Outlet />
      </Box>

      <Dialog open={logoutConfirmOpen} onClose={() => setLogoutConfirmOpen(false)}>
        <DialogTitle>{t('auth.logoutTitle')}</DialogTitle>
        <DialogContent><DialogContentText color="textPrimary">{t('auth.logoutWarning')}</DialogContentText></DialogContent>
        <DialogActions>
          <Button onClick={() => setLogoutConfirmOpen(false)}>{t('common.cancel')}</Button>
          <Button color="error" variant="contained" onClick={handleLogout} data-testid="logout-confirm">{t('nav.logout')}</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
