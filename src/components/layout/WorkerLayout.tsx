import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { supabase } from '../../lib/supabase';
import { useState, useEffect, useRef, useCallback } from 'react';
import {
  ListChecks,
  CheckCircle2,
  Wifi,
  WifiOff,
  MapPin,
  MapPinOff,
  Truck,
  AlertTriangle,
  Loader2,
  Sun,
  Moon,
  Package,
} from 'lucide-react';

type DriverStatus = 'available' | 'on_delivery' | 'offline';

const STATUS_CONFIG: Record<DriverStatus, { label: string; color: string; dot: string }> = {
  available: {
    label: 'Available',
    color: 'text-emerald-400',
    dot: 'bg-emerald-400',
  },
  on_delivery: {
    label: 'On Delivery',
    color: 'text-amber-400',
    dot: 'bg-amber-400 animate-pulse',
  },
  offline: {
    label: 'Offline',
    color: 'text-slate-500',
    dot: 'bg-slate-500',
  },
};

const LOCATION_THROTTLE_MS = 12_000; // 12 seconds between inserts

export function WorkerLayout() {
  const { profile, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const isPackager = profile?.role === 'packager';
  const isDelivery = profile?.role === 'delivery';

  const queuePath = isPackager ? '/packing' : '/delivery/queue';
  const donePath = isPackager ? '/packing/dispatch' : '/delivery/done';
  const roleLabel = isPackager ? 'Packager Floor' : 'Delivery Desk';

  // Driver status state
  const [driverStatus, setDriverStatus] = useState<DriverStatus>('offline');
  const [statusLoading, setStatusLoading] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [geoPermission, setGeoPermission] = useState<'granted' | 'denied' | 'prompt' | 'unknown'>('unknown');
  const [isTrackingActive, setIsTrackingActive] = useState(false);

  // Refs for watch ID and last-insert timestamp (avoid stale closures)
  const watchIdRef = useRef<number | null>(null);
  const lastInsertRef = useRef<number>(0);
  const profileRef = useRef(profile);
  profileRef.current = profile;

  // ─── Fetch current driver status on mount ────────────────────────────────
  useEffect(() => {
    if (!profile?.id || !isDelivery) return;

    const loadStatus = async () => {
      const { data, error } = await supabase
        .from('drivers')
        .select('status')
        .eq('user_id', profile.id)
        .maybeSingle();

      if (!error && data?.status) {
        setDriverStatus(data.status as DriverStatus);
      }
    };

    loadStatus();
  }, [profile?.id, isDelivery]);

  // ─── Check geolocation permission state ──────────────────────────────────
  useEffect(() => {
    if (!isDelivery) return;
    if (!navigator.geolocation) {
      setGeoPermission('denied');
      setGeoError('Geolocation is not supported by this browser.');
      return;
    }
    if (navigator.permissions) {
      navigator.permissions.query({ name: 'geolocation' }).then((result) => {
        setGeoPermission(result.state as 'granted' | 'denied' | 'prompt');
        result.onchange = () => {
          setGeoPermission(result.state as 'granted' | 'denied' | 'prompt');
          if (result.state === 'granted') setGeoError(null);
        };
      });
    }
  }, [isDelivery]);

  // ─── Insert location row ──────────────────────────────────────────────────
  const insertLocation = useCallback(async (lat: number, lng: number, accuracy: number) => {
    const userId = profileRef.current?.id;
    if (!userId) return;
    const now = Date.now();
    if (now - lastInsertRef.current < LOCATION_THROTTLE_MS) return;
    lastInsertRef.current = now;

    const { error } = await supabase
      .from('driver_locations')
      .insert({
        driver_id: userId,
        lat,
        lng,
        accuracy,
        recorded_at: new Date().toISOString()
      });

    if (error) {
      console.error('Location insert failed:', error.message);
    }
  }, []);

  // ─── Start/stop geolocation watch based on driverStatus ──────────────────
  useEffect(() => {
    if (!isDelivery) return;

    if (driverStatus !== 'offline') {
      if (!navigator.geolocation) {
        setGeoError('Geolocation is not supported by this browser. Location tracking is unavailable.');
        return;
      }

      // Clear any stale watch first
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }

      const id = navigator.geolocation.watchPosition(
        (pos) => {
          setGeoError(null);
          setIsTrackingActive(true);
          insertLocation(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy);
        },
        (err) => {
          setIsTrackingActive(false);
          if (err.code === err.PERMISSION_DENIED) {
            setGeoPermission('denied');
            setGeoError(
              'Location access was denied. Please enable location permission in your browser or device settings to enable live tracking.'
            );
          } else if (err.code === err.POSITION_UNAVAILABLE) {
            setGeoError('Your location is currently unavailable. Make sure GPS or Wi-Fi is enabled.');
          } else {
            setGeoError(`Location error: ${err.message}`);
          }
        },
        {
          enableHighAccuracy: true,
          timeout: 20_000,
          maximumAge: 10000,
        }
      );

      watchIdRef.current = id;
    } else {
      // Stop tracking when offline
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      setIsTrackingActive(false);
      lastInsertRef.current = 0;
    }

    return () => {
      // Cleanup on unmount
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, [driverStatus, isDelivery, insertLocation]);

  // ─── Listen for auto-set to on_delivery dispatched from WorkerDone ────────
  useEffect(() => {
    if (!isDelivery) return;

    const handleAutoStatus = () => {
      setDriverStatus((prev) => {
        if (prev !== 'on_delivery') {
          // Will trigger the upsert via the status change handler
          return 'on_delivery';
        }
        return prev;
      });
    };

    window.addEventListener('driver-set-on-delivery', handleAutoStatus);
    return () => window.removeEventListener('driver-set-on-delivery', handleAutoStatus);
  }, [isDelivery]);

  // ─── Upsert driver status whenever it changes ────────────────────────────
  const handleStatusChange = async (newStatus: DriverStatus) => {
    if (!profile?.id || statusLoading) return;
    setStatusLoading(true);
    setDriverStatus(newStatus);

    const { error } = await supabase
      .from('drivers')
      .upsert({ user_id: profile.id, status: newStatus }, { onConflict: 'user_id' });

    if (error) {
      console.error('Failed to update driver status:', error.message);
    }
    setStatusLoading(false);
  };

  const handleLogout = async () => {
    // Clear geolocation watch before logout
    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    // Set offline before logout
    if (profile?.id && isDelivery) {
      await supabase
        .from('drivers')
        .upsert({ user_id: profile.id, status: 'offline' }, { onConflict: 'user_id' });
    }
    await logout();
    navigate('/login', { replace: true });
  };

  const cfg = STATUS_CONFIG[driverStatus];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col transition-colors duration-200">
      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <header className="bg-slate-900 dark:bg-[#070b13] border-b border-slate-800/60 text-white px-5 py-4 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[11px] text-slate-400 tracking-wide font-medium">{roleLabel}</div>
          <div className="text-[17px] font-bold mt-0.5 truncate">{profile?.full_name || 'Worker'}</div>
        </div>

        <div className="flex items-center gap-2 flex-shrink-0">
          {/* Driver status selector — only for delivery role */}
          {isDelivery && (
            <div className="relative">
              <div className="flex items-center gap-2 bg-white/8 rounded-xl px-3 py-1.5 border border-white/10 min-h-[44px]">
                <span className={`w-2 h-2 rounded-full flex-shrink-0 ${cfg.dot}`} />
                <select
                  value={driverStatus}
                  onChange={(e) => handleStatusChange(e.target.value as DriverStatus)}
                  disabled={statusLoading}
                  className="bg-transparent text-white text-[12px] font-semibold outline-none cursor-pointer appearance-none pr-1 disabled:opacity-60"
                  aria-label="Driver status"
                >
                  <option value="available" className="bg-slate-900 text-white">Available</option>
                  <option value="on_delivery" className="bg-slate-900 text-white">On Delivery</option>
                  <option value="offline" className="bg-slate-900 text-white">Offline</option>
                </select>
                {statusLoading && <Loader2 size={12} className="animate-spin text-slate-400" />}
              </div>

              {/* Live tracking indicator */}
              {driverStatus === 'on_delivery' && isTrackingActive && !geoError && (
                <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 translate-y-full mt-1 flex items-center gap-1 bg-emerald-500/90 text-white text-[9px] font-bold px-1.5 py-0.5 rounded-full whitespace-nowrap">
                  <MapPin size={8} /> LIVE
                </div>
              )}
            </div>
          )}

          <button
            onClick={toggleTheme}
            className="p-1.5 text-slate-400 hover:text-white hover:bg-white/10 rounded-xl transition focus:outline-none min-h-[44px] min-w-[44px] flex items-center justify-center border border-slate-700"
            aria-label="Toggle Theme"
          >
            {isDark ? <Sun size={16} /> : <Moon size={16} />}
          </button>

          <button
            onClick={handleLogout}
            className="text-[13px] font-medium px-4 py-2 rounded-xl bg-white/10 hover:bg-red-500/20 hover:text-red-400 transition-all duration-200 min-h-[44px]"
          >
            Logout
          </button>
        </div>
      </header>

      {/* ── Geo-error banner ────────────────────────────────────────────────── */}
      {isDelivery && geoError && (
        <div className="bg-red-600/95 text-white px-4 py-3 flex items-start gap-3 text-[12.5px] font-medium leading-snug">
          <MapPinOff size={16} className="flex-shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <span className="font-bold">Location tracking unavailable. </span>
            {geoError}
          </div>
          {geoPermission === 'denied' && (
            <span className="flex-shrink-0 bg-white/20 border border-white/30 rounded-lg px-2 py-1 text-[11px] font-bold whitespace-nowrap">
              Check Settings
            </span>
          )}
        </div>
      )}

      {/* ── On-delivery warning if geo not yet available ─────────────────────── */}
      {isDelivery && driverStatus === 'on_delivery' && !isTrackingActive && !geoError && geoPermission !== 'denied' && (
        <div className="bg-amber-500/10 border-b border-amber-500/20 text-amber-700 dark:text-amber-400 px-4 py-2.5 flex items-center gap-2 text-[12px] font-semibold">
          <Loader2 size={13} className="animate-spin flex-shrink-0" />
          Acquiring GPS signal… Your location will be tracked once a signal is established.
        </div>
      )}

      {/* ── Geo permission warning banner ───────────────────────────────────── */}
      {isDelivery && geoPermission === 'denied' && driverStatus === 'on_delivery' && (
        <div className="bg-amber-500/10 border-b border-amber-500/20 px-4 py-2.5 flex items-center gap-2 text-[12px] font-semibold text-amber-700 dark:text-amber-400">
          <AlertTriangle size={13} className="flex-shrink-0" />
          Status set to "On Delivery" but <strong>location tracking is off</strong> — no GPS data is being recorded. Enable browser location permission to activate tracking.
        </div>
      )}

      {/* ── Main content ────────────────────────────────────────────────────── */}
      <main className="flex-1 pb-24 overflow-y-auto">
        <Outlet />
      </main>

      {/* ── Bottom nav ──────────────────────────────────────────────────────── */}
      <nav className="fixed bottom-0 left-0 right-0 bg-white/90 dark:bg-[#0d1321]/90 backdrop-blur-md border-t border-slate-200/80 dark:border-slate-800/80 flex shadow-[0_-4px_24px_rgba(0,0,0,0.04)] z-50 transition-all duration-200">
        <NavLink
          to={queuePath}
          end
          className={({ isActive }) =>
            `flex-1 text-center py-4 text-[13px] font-medium transition-all duration-200 ${
              isActive ? 'text-primary dark:text-blue-400' : 'text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-350'
            }`
          }
        >
          <div className="flex flex-col items-center justify-center gap-1">
            <ListChecks size={20} />
            <span>Queue</span>
          </div>
        </NavLink>
        {isPackager && (
          <NavLink
            to="/stock"
            className={({ isActive }) =>
              `flex-1 text-center py-4 text-[13px] font-medium transition-all duration-200 ${
                isActive ? 'text-primary dark:text-blue-400' : 'text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-350'
              }`
            }
          >
            <div className="flex flex-col items-center justify-center gap-1">
              <Package size={20} />
              <span>Stock</span>
            </div>
          </NavLink>
        )}
        <NavLink
          to={donePath}
          className={({ isActive }) =>
            `flex-1 text-center py-4 text-[13px] font-medium transition-all duration-200 ${
              isActive ? 'text-primary dark:text-blue-400' : 'text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-355'
            }`
          }
        >
          <div className="flex flex-col items-center justify-center gap-1">
            <CheckCircle2 size={20} />
            <span>Done Today</span>
          </div>
        </NavLink>
      </nav>
    </div>
  );
}
