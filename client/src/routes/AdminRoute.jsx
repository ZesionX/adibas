import { Navigate, Outlet, useLocation } from 'react-router';
import { useAuth } from '../features/auth/authContext.js';
import { PageLoader } from '../components/states.jsx';

// UX only. Every /api/admin route checks the admin role on the server, so a
// user who bypasses this redirect still gets 403 from the API.
export default function AdminRoute() {
  const { user, status, isAdmin } = useAuth();
  const location = useLocation();
  if (status === 'loading') return <PageLoader />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (!isAdmin) return <Navigate to="/" replace />;
  return <Outlet />;
}
