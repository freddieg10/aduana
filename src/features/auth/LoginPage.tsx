import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { Alert, Box, Button, TextField, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import { AdminPanelSettings, SupportAgent, Storefront } from '../../components/iconos';
import { useAuthStore, homeForRole, DEMO_ACCOUNTS } from '../../store/authStore';
import type { UserRole } from '../../types';
import Marca from '../../components/Marca';
import MuroContenedores from '../../components/MuroContenedores';

const ROLE_ICON: Record<UserRole, React.ReactNode> = {
  admin: <AdminPanelSettings />,
  digitador: <SupportAgent />,
  cliente: <Storefront />,
};

export default function LoginPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const login = useAuthStore((s) => s.login);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(false);

  const doLogin = (em: string, pw: string) => {
    const ok = login(em, pw);
    if (!ok) { setError(true); return; }
    const user = useAuthStore.getState().user;
    navigate(user ? homeForRole(user.role) : '/dashboard');
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    doLogin(email, password);
  };

  return (
    <Box sx={{ minHeight: '100vh', display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 1fr) 480px' }, gridTemplateRows: { xs: '180px 1fr', md: '1fr' }, bgcolor: 'background.paper' }}>
      <Box sx={{ minWidth: 0, height: { md: '100vh' }, position: { md: 'sticky' }, top: 0, overflow: 'hidden' }}><MuroContenedores /></Box>

      <Box component="main" sx={{ display: 'flex', flexDirection: 'column', px: { xs: 3, sm: 7 }, py: 4 }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Marca tamano={1.375} />
          <ToggleButtonGroup size="small" exclusive value={i18n.language} onChange={(_, l) => l && i18n.changeLanguage(l)}>
            <ToggleButton value="es">ES</ToggleButton>
            <ToggleButton value="en">EN</ToggleButton>
          </ToggleButtonGroup>
        </Box>

        <Box sx={{ my: 'auto', py: 6 }}>
          <Typography variant="h4" component="h1" sx={{ mb: 3 }}>{t('auth.login')}</Typography>
          {error && <Alert severity="error" sx={{ mb: 2 }}>{t('auth.invalidCredentials')}</Alert>}
          <Box component="form" onSubmit={handleSubmit} sx={{ display: 'grid', gap: 2 }}>
            <TextField
              fullWidth label={t('auth.email')} type="email"
              value={email} onChange={(e) => { setEmail(e.target.value); setError(false); }}
              required autoFocus
            />
            <TextField
              fullWidth label={t('auth.password')} type="password"
              value={password} onChange={(e) => { setPassword(e.target.value); setError(false); }}
              required
            />
            <Button fullWidth variant="contained" type="submit" size="large" sx={{ mt: 1 }}>{t('auth.loginButton')}</Button>
          </Box>
        </Box>

        <Typography variant="caption" color="textSecondary" sx={{ mb: 1 }}>{t('auth.quickLogin')}</Typography>
        <Box sx={{ display: 'flex', gap: 1 }}>
          {DEMO_ACCOUNTS.map((acc) => (
            <Button
              key={acc.email} fullWidth variant="outlined" color="inherit" size="small" startIcon={ROLE_ICON[acc.role]}
              onClick={() => doLogin(acc.email, acc.password)} data-testid={`demo-login-${acc.role}`}
            >
              {t(`auth.role_${acc.role}`)}
            </Button>
          ))}
        </Box>
      </Box>
    </Box>
  );
}
