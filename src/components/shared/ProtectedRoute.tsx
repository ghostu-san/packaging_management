import React from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { AppRole, getDefaultRouteForRole, hasRequiredRole } from '../../utils/authHelpers';

interface ProtectedRouteProps {
  requiredRole?: AppRole;
  requiredRoles?: AppRole[];
  children?: React.ReactNode;
}

export function ProtectedRoute({ requiredRole, requiredRoles, children }: ProtectedRouteProps) {
  const { session, profile, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f5f6fb] dark:bg-[#0d1117] text-slate-500 text-sm">
        <div className="flex items-center gap-3">
          <div className="w-5 h-5 border-2 border-[#2457ff] border-t-transparent rounded-full animate-spin"></div>
          <span>Loading authentication…</span>
        </div>
      </div>
    );
  }

  if (!session || !profile) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  const targetRoles = requiredRoles || (requiredRole ? [requiredRole] : undefined);

  if (targetRoles && !hasRequiredRole(profile.role, targetRoles)) {
    const defaultRoute = getDefaultRouteForRole(profile.role);
    return <Navigate to={defaultRoute} replace />;
  }

  return children ? <>{children}</> : <Outlet />;
}
