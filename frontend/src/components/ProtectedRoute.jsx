import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { LogoMark } from './Icons';

export function FullScreenLoader({ label = 'Opening Eventide' }) {
  return (
    <div className="app-shell grid min-h-screen place-items-center">
      <div className="app-grid" aria-hidden="true" />
      <div className="relative flex flex-col items-center gap-4">
        <div className="absolute -inset-10 rounded-full bg-radial-lime opacity-60 blur-2xl" aria-hidden="true" />
        <LogoMark className="relative h-14 w-14 animate-float" />
        <p className="relative text-xs font-semibold uppercase tracking-[0.24em] text-mist-400">
          {label}
        </p>
      </div>
    </div>
  );
}

export function ProtectedRoute() {
  const { isAuthenticated, initializing } = useAuth();
  const location = useLocation();

  if (initializing) return <FullScreenLoader />;
  if (!isAuthenticated) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: `${location.pathname}${location.search}` }}
      />
    );
  }
  return <Outlet />;
}

export function AdminRoute() {
  const { isAdmin, initializing } = useAuth();

  if (initializing) return <FullScreenLoader />;
  if (!isAdmin) return <Navigate to="/events" replace />;
  return <Outlet />;
}

export function GuestRoute() {
  const { isAuthenticated, initializing } = useAuth();
  if (initializing) return <FullScreenLoader label="Checking your session" />;
  if (isAuthenticated) return <Navigate to="/events" replace />;
  return <Outlet />;
}
