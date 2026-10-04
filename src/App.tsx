import { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AppProvider } from './context/AppContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToasterProvider } from './components/ui/Toaster';
import { ProtectedRoute } from './components/shared/ProtectedRoute';
import { ManagerLayout } from './components/layout/ManagerLayout';
import { WorkerLayout } from './components/layout/WorkerLayout';
import { OrderCreatorLayout } from './components/layout/OrderCreatorLayout';

import { LoginPage } from './pages/auth/Login';
import { OrderListPage } from './pages/admin/orders/OrderList';
import { NewOrderPage } from './pages/admin/orders/NewOrder';
import { OrderDetailPage } from './pages/admin/orders/OrderDetail';
import { ChallanPrintPage } from './pages/admin/orders/ChallanPrint';
import { ManagerDashboardPage } from './pages/admin/manager/ManagerDashboard';
import { ManagerOrderDetailPage } from './pages/admin/manager/ManagerOrderDetail';
import { LiveMapPage } from './pages/admin/manager/LiveMap';
import { AuditLogPage } from './pages/admin/manager/AuditLog';
import { ManagerStockPage } from './pages/admin/manager/ManagerStock';
import { PackagerStockPage } from './pages/admin/stock/PackagerStock';
import { PackingQueuePage } from './pages/worker/PackingQueue';
import { PackingOrderPage } from './pages/worker/PackingOrder';
import { WorkerDonePage } from './pages/worker/WorkerDone';
import { getDefaultRouteForRole } from './utils/authHelpers';

function Gate() {
  const { session, profile, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f6f6fb] text-slate-500 text-sm">
        <div className="flex items-center gap-3">
          <div className="w-5 h-5 border-2 border-[#2457ff] border-t-transparent rounded-full animate-spin"></div>
          <span>Loading session…</span>
        </div>
      </div>
    );
  }

  if (!session || !profile) {
    return <Navigate to="/login" replace />;
  }

  const defaultRoute = getDefaultRouteForRole(profile.role);
  return <Navigate to={defaultRoute} replace />;
}

/** Shared /orders shell — manager sidebar vs order-creator header */
function OfficeLayout() {
  const { profile } = useAuth();
  if (profile?.role === 'order_creator') return <OrderCreatorLayout />;
  return <ManagerLayout />;
}

/** Managers get the read-only detail (timeline + audit); creators get the standard detail */
function OrderDetailByRole() {
  const { profile } = useAuth();
  if (profile?.role === 'manager') return <ManagerOrderDetailPage />;
  return <OrderDetailPage />;
}

export default function App() {
  useEffect(() => {
    const ping = () => {
      fetch('https://kmxpxpyjlnadejhcwkpd.supabase.co/functions/v1/keep-alive')
        .catch(() => {}); // fire-and-forget, don't surface errors to the user
    };

    ping(); // once on load
    const interval = setInterval(ping, 30 * 60 * 1000); // every 30 min = 2x/hour

    return () => clearInterval(interval);
  }, []);

  return (
    <ThemeProvider>
      <ToasterProvider>
        <AuthProvider>
          <AppProvider>
            <BrowserRouter>
              <Routes>
                {/* Public & Gate */}
                <Route path="/login" element={<LoginPage />} />
                <Route path="/gate" element={<Gate />} />
                <Route path="/" element={<Gate />} />

                {/* Manager-only: dashboard, live map, audit, stock */}
                <Route element={<ProtectedRoute requiredRole="manager"><ManagerLayout /></ProtectedRoute>}>
                  <Route path="/dashboard" element={<ManagerDashboardPage />} />
                  <Route path="/live-map" element={<LiveMapPage />} />
                  <Route path="/audit-log" element={<AuditLogPage />} />
                  <Route path="/manager/orders/:id" element={<ManagerOrderDetailPage />} />
                  <Route path="/manager/stock" element={<ManagerStockPage />} />
                </Route>

                {/* Shared orders list/detail — layout + detail variant by role */}
                <Route element={<ProtectedRoute requiredRoles={['manager', 'order_creator']}><OfficeLayout /></ProtectedRoute>}>
                  <Route path="/orders" element={<OrderListPage />} />
                  <Route path="/orders/:id" element={<OrderDetailByRole />} />
                </Route>

                {/* Order creator write surfaces */}
                <Route element={<ProtectedRoute requiredRole="order_creator"><OrderCreatorLayout /></ProtectedRoute>}>
                  <Route path="/orders/new" element={<NewOrderPage />} />
                </Route>

                <Route
                  path="/orders/:id/challan"
                  element={
                    <ProtectedRoute requiredRole="order_creator">
                      <ChallanPrintPage />
                    </ProtectedRoute>
                  }
                />

                {/* Packager Routes */}
                <Route element={<ProtectedRoute requiredRole="packager"><WorkerLayout /></ProtectedRoute>}>
                  <Route path="/packing" element={<PackingQueuePage />} />
                  <Route path="/packing/:id" element={<PackingOrderPage />} />
                  <Route path="/packing/dispatch" element={<WorkerDonePage />} />
                  <Route path="/stock" element={<PackagerStockPage />} />
                </Route>

                {/* Delivery Routes */}
                <Route element={<ProtectedRoute requiredRole="delivery"><WorkerLayout /></ProtectedRoute>}>
                  <Route path="/delivery/queue" element={<PackingQueuePage />} />
                  <Route path="/delivery/queue/:id" element={<PackingOrderPage />} />
                  <Route path="/delivery/done" element={<WorkerDonePage />} />
                </Route>

                {/* Fallback Catch-all */}
                <Route path="*" element={<Gate />} />
              </Routes>
            </BrowserRouter>
          </AppProvider>
        </AuthProvider>
      </ToasterProvider>
    </ThemeProvider>
  );
}
