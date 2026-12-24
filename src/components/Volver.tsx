import { Link as RouterLink } from 'react-router';
import { Link } from '@mui/material';
import { ArrowBack } from './iconos';

/** The way back to a list, above a page's title. */
export default function Volver({ a, children }: { a: string; children: React.ReactNode }) {
  return (
    <Link component={RouterLink} to={a} underline="hover" color="textSecondary" variant="body2" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, mb: 0.75 }}>
      <ArrowBack sx={{ fontSize: 16 }} />{children}
    </Link>
  );
}
