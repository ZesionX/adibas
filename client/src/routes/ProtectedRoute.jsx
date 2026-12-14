import { Navigate, Outlet, useLocation } from 'react-router';
import { useAuth } from '../features/auth/authContext.js';
import { PageLoader } from '../components/states.jsx';

// UX only: hides pages from signed-out users. The API enforces access itself.
export default function ProtectedRoute() {
  const { user, status } = useAuth();
  const location = useLocation();
  if (status === 'loading') return <PageLoader />;
  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }
  return <Outlet />;
}
