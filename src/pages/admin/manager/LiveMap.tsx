import { useEffect, useRef, useState, useCallback } from 'react';
import { supabase } from '../../../lib/supabase';
import { Loader2, AlertCircle, RefreshCw, MapPin, Wifi, WifiOff, ChevronDown, ChevronUp } from 'lucide-react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import dayjs from 'dayjs';

/* ── Fix Leaflet's default icon path issue with bundlers ─────── */
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';

// @ts-expect-error Leaflet mutates Default prototype for bundler asset URLs
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
});

/* ── Types ─────────────────────────────────────────────────── */
type DriverStatus = 'available' | 'on_delivery' | 'offline';

type Driver = {
  user_id: string;
  status: DriverStatus;
  name: string;
  lat: number | null;
  lng: number | null;
  updated_at: string | null;
  current_order: string | null;
};

const MARKER_COLORS: Record<Exclude<DriverStatus, 'offline'>, string> = {
  on_delivery: '#f59e0b',
  available: '#10b981',
};

function makeIcon(status: Exclude<DriverStatus, 'offline'>) {
  const color = MARKER_COLORS[status];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 40" width="32" height="40">
    <path d="M16 0C9.4 0 4 5.4 4 12c0 9 12 28 12 28s12-19 12-28C28 5.4 22.6 0 16 0z"
      fill="${color}" stroke="white" stroke-width="2"/>
    <circle cx="16" cy="12" r="5" fill="white"/>
  </svg>`;
  return L.divIcon({
    html: svg,
    className: '',
    iconSize: [32, 40],
    iconAnchor: [16, 40],
    popupAnchor: [0, -38],
  });
}

/**
 * Resolve which dispatched order each on_delivery driver is carrying.
 */
async function resolveDriverOrders(
  onDeliveryIds: string[]
): Promise<Record<string, string>> {
  const map: Record<string, string> = {};
  if (onDeliveryIds.length === 0) return map;

  // 1) orders.assigned_driver_id
  {
    const { data, error } = await supabase
      .from('orders')
      .select('order_number, assigned_driver_id')
      .eq('status', 'dispatched')
      .in('assigned_driver_id', onDeliveryIds);

    if (!error && data) {
      data.forEach((row: { order_number: string; assigned_driver_id: string }) => {
        if (row.assigned_driver_id && row.order_number) {
          map[row.assigned_driver_id] = row.order_number;
        }
      });
      if (Object.keys(map).length > 0) return map;
    }
  }

  // 2) orders.driver_id
  {
    const { data, error } = await supabase
      .from('orders')
      .select('order_number, driver_id')
      .eq('status', 'dispatched')
      .in('driver_id', onDeliveryIds);

    if (!error && data) {
      data.forEach((row: { order_number: string; driver_id: string }) => {
        if (row.driver_id && row.order_number) {
          map[row.driver_id] = row.order_number;
        }
      });
      if (Object.keys(map).length > 0) return map;
    }
  }

  // 3) drivers.current_order_id → order_number
  {
    const { data, error } = await supabase
      .from('drivers')
      .select('user_id, current_order_id')
      .in('user_id', onDeliveryIds)
      .not('current_order_id', 'is', null);

    if (!error && data && data.length > 0) {
      const orderIds = data
        .map((d: { current_order_id: string | null }) => d.current_order_id)
        .filter(Boolean) as string[];

      if (orderIds.length > 0) {
        const { data: orders } = await supabase
          .from('orders')
          .select('id, order_number')
          .in('id', orderIds);

        const orderMap: Record<string, string> = {};
        (orders ?? []).forEach((o: { id: string; order_number: string }) => {
          orderMap[o.id] = o.order_number;
        });

        data.forEach((d: { user_id: string; current_order_id: string | null }) => {
          if (d.current_order_id && orderMap[d.current_order_id]) {
            map[d.user_id] = orderMap[d.current_order_id];
          }
        });
        if (Object.keys(map).length > 0) return map;
      }
    }
  }

  // 4) audit_log fallback
  {
    const { data: audits, error } = await supabase
      .from('audit_log')
      .select('order_id, changed_by, at')
      .in('changed_by', onDeliveryIds)
      .not('order_id', 'is', null)
      .order('at', { ascending: false })
      .limit(100);

    if (!error && audits && audits.length > 0) {
      const orderIds = [...new Set(
        audits.map((a: { order_id: string | null }) => a.order_id).filter(Boolean)
      )] as string[];

      const { data: orders } = await supabase
        .from('orders')
        .select('id, order_number, status')
        .in('id', orderIds)
        .eq('status', 'dispatched');

      const dispatched: Record<string, string> = {};
      (orders ?? []).forEach((o: { id: string; order_number: string }) => {
        dispatched[o.id] = o.order_number;
      });

      for (const a of audits as { order_id: string; changed_by: string }[]) {
        if (map[a.changed_by]) continue;
        if (a.order_id && dispatched[a.order_id]) {
          map[a.changed_by] = dispatched[a.order_id];
        }
      }
    }
  }

  return map;
}

/* ── Component ─────────────────────────────────────────────── */
export function LiveMapPage() {
  const mapRef = useRef<L.Map | null>(null);
  const mapDivRef = useRef<HTMLDivElement>(null);
  const markersRef = useRef<Record<string, L.Marker>>({});
  const driversRef = useRef<Record<string, Driver>>({});

  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [realtimeOk, setRealtimeOk] = useState<boolean | null>(null);
  const [lastUpdate, setLastUpdate] = useState<string | null>(null);

  // Mobile panel state
  const [mobilePanelOpen, setMobilePanelOpen] = useState(false);

  const buildPopup = (d: Driver) => {
    const statusLabel =
      d.status === 'on_delivery' ? 'On Delivery' :
      d.status === 'available' ? 'Available' : 'Offline';
    return `
      <div style="font-family:system-ui,sans-serif;min-width:160px">
        <div style="font-size:14px;font-weight:700;margin-bottom:4px">${d.name}</div>
        <div style="font-size:12px;font-weight:600;margin-bottom:2px;color:#475569">${statusLabel}</div>
        ${d.current_order ? `<div style="font-size:11px;color:#475569">Order: <strong>${d.current_order}</strong></div>` : '<div style="font-size:11px;color:#94a3b8">No active order</div>'}
        ${d.updated_at ? `<div style="font-size:10px;color:#94a3b8;margin-top:4px">${dayjs(d.updated_at).format('hh:mm:ss A')}</div>` : ''}
      </div>
    `;
  };

  const removeMarker = useCallback((userId: string) => {
    const existing = markersRef.current[userId];
    if (existing) {
      existing.remove();
      delete markersRef.current[userId];
    }
  }, []);

  const upsertMarker = useCallback((d: Driver) => {
    if (!mapRef.current) return;

    // Hide offline — don't clutter the map
    if (d.status === 'offline' || d.lat == null || d.lng == null) {
      removeMarker(d.user_id);
      return;
    }

    const existing = markersRef.current[d.user_id];
    if (existing) {
      existing.setLatLng([d.lat, d.lng]);
      existing.setIcon(makeIcon(d.status));
      existing.getPopup()?.setContent(buildPopup(d));
    } else {
      const marker = L.marker([d.lat, d.lng], { icon: makeIcon(d.status) })
        .addTo(mapRef.current)
        .bindPopup(buildPopup(d));
      markersRef.current[d.user_id] = marker;
      console.log(`[LiveMap] Marker added for ${d.name} at [${d.lat}, ${d.lng}]`);
    }
  }, [removeMarker]);

  const loadDrivers = useCallback(async () => {
    setLoading(true);
    setError('');

    // ── FIXED: fetch BOTH available AND on_delivery drivers ──
    const { data: driverRows, error: dErr } = await supabase
      .from('drivers')
      .select('user_id, status')
      .in('status', ['available', 'on_delivery']);

    if (dErr) { setError(dErr.message); setLoading(false); return; }

    const dRows = (driverRows ?? []) as { user_id: string; status: DriverStatus }[];
    console.log(`[LiveMap] API returned ${dRows.length} active drivers (available + on_delivery)`);

    if (dRows.length === 0) {
      setDrivers([]);
      setLoading(false);
      return;
    }

    const userIds = dRows.map(d => d.user_id);

    const [profilesRes, locationsRes] = await Promise.all([
      supabase.from('profiles').select('id, full_name').in('id', userIds),
      supabase
        .from('driver_locations')
        .select('driver_id, lat, lng, accuracy, recorded_at')
        .in('driver_id', userIds)
        .order('recorded_at', { ascending: false })
    ]);

    const nameMap: Record<string, string> = {};
    const latestLoc: Record<string, { lat: number; lng: number; ts: string }> = {};

    (profilesRes.data ?? []).forEach((p: { id: string; full_name: string }) => {
      nameMap[p.id] = p.full_name;
    });

    (locationsRes.data ?? []).forEach((l: { driver_id: string; lat: number; lng: number; recorded_at: string }) => {
      if (!latestLoc[l.driver_id]) {
        latestLoc[l.driver_id] = { lat: l.lat, lng: l.lng, ts: l.recorded_at };
      }
    });

    // Resolve orders for on_delivery drivers
    const onDeliveryIds = dRows.filter(d => d.status === 'on_delivery').map(d => d.user_id);
    const orderMap = await resolveDriverOrders(onDeliveryIds);

    const built: Driver[] = dRows.map(d => ({
      user_id: d.user_id,
      status: d.status,
      name: nameMap[d.user_id] ?? 'Driver',
      lat: latestLoc[d.user_id]?.lat ?? null,
      lng: latestLoc[d.user_id]?.lng ?? null,
      updated_at: latestLoc[d.user_id]?.ts ?? null,
      current_order: orderMap[d.user_id] ?? null,
    })).filter(d => d.lat !== null && d.lng !== null);

    console.log(`[LiveMap] ${built.length} drivers have GPS coordinates`);
    built.forEach(d => {
      console.log(`[LiveMap]   ${d.name} (${d.status}) → [${d.lat}, ${d.lng}]`);
    });

    // Clear markers for drivers no longer in the active set
    const activeIds = new Set(built.map(d => d.user_id));
    Object.keys(markersRef.current).forEach(id => {
      if (!activeIds.has(id)) removeMarker(id);
    });

    driversRef.current = Object.fromEntries(built.map(d => [d.user_id, d]));
    setDrivers(built);
    built.forEach(upsertMarker);
    setLoading(false);
    setLastUpdate(new Date().toISOString());
    console.log(`[LiveMap] Rendered ${Object.keys(markersRef.current).length} markers`);
  }, [upsertMarker, removeMarker]);

  // ── Initialize Leaflet map ──────────────────────────────────
  useEffect(() => {
    if (!mapDivRef.current || mapRef.current) return;

    const map = L.map(mapDivRef.current, {
      center: [20.5937, 78.9629],
      zoom: 6,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 19,
    }).addTo(map);

    mapRef.current = map;

    // ── Attach ResizeObserver so Leaflet always knows actual container size ──
    const resizeObserver = new ResizeObserver(() => {
      if (mapRef.current) {
        mapRef.current.invalidateSize();
      }
    });

    if (mapDivRef.current) {
      resizeObserver.observe(mapDivRef.current);
    }

    // ── Also handle window resize & orientation change ──
    const handleResize = () => {
      if (mapRef.current) {
        setTimeout(() => mapRef.current?.invalidateSize(), 100);
      }
    };
    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);

    return () => {
      resizeObserver.disconnect();
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    loadDrivers();
  }, [loadDrivers]);

  // ── Realtime subscriptions ──────────────────────────────────
  useEffect(() => {
    const channel = supabase
      .channel('live-driver-locations')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'driver_locations' },
        (payload) => {
          const loc = payload.new as { driver_id: string; lat: number; lng: number; recorded_at: string };
          setRealtimeOk(true);
          setLastUpdate(loc.recorded_at ?? new Date().toISOString());

          const existing = driversRef.current[loc.driver_id];
          if (existing) {
            const updated: Driver = {
              ...existing,
              lat: loc.lat,
              lng: loc.lng,
              updated_at: loc.recorded_at,
            };
            driversRef.current[loc.driver_id] = updated;
            upsertMarker(updated);
            setDrivers(Object.values(driversRef.current));
          }
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'drivers' },
        async (payload) => {
          const updatedDriver = payload.new as { user_id: string; status: DriverStatus };
          if (updatedDriver.status === 'available' || updatedDriver.status === 'on_delivery') {
            await loadDrivers();
          } else {
            removeMarker(updatedDriver.user_id);
            const copy = { ...driversRef.current };
            delete copy[updatedDriver.user_id];
            driversRef.current = copy;
            setDrivers(Object.values(copy));
          }
        }
      )
      .subscribe((status) => {
        setRealtimeOk(status === 'SUBSCRIBED');
      });

    return () => { supabase.removeChannel(channel); };
  }, [upsertMarker, loadDrivers, removeMarker]);

  const visibleDrivers = drivers.filter(d => d.status !== 'offline');
  const offlineCount = drivers.length - visibleDrivers.length;

  const flyTo = (d: Driver) => {
    if (!mapRef.current || d.lat == null || d.lng == null) return;
    mapRef.current.flyTo([d.lat, d.lng], 14, { duration: 1 });
    markersRef.current[d.user_id]?.openPopup();
    setMobilePanelOpen(false);
  };

  const DriverList = () => (
    <>
      {loading ? (
        <div className="flex items-center justify-center py-8 gap-2 text-slate-400">
          <Loader2 size={16} className="animate-spin" />
          <span className="text-[12px]">Loading…</span>
        </div>
      ) : visibleDrivers.length === 0 ? (
        <p className="text-[12px] text-slate-400 dark:text-slate-500 text-center py-6 font-medium px-4">
          No active drivers right now
        </p>
      ) : (
        <>
          {visibleDrivers.map(d => (
            <button
              key={d.user_id}
              onClick={() => flyTo(d)}
              className="w-full text-left px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors border-b border-slate-100/60 dark:border-slate-800/40 last:border-0 min-h-[44px]"
            >
              <div className="flex items-center gap-2.5">
                <span
                  className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                  style={{ background: MARKER_COLORS[d.status as Exclude<DriverStatus, 'offline'>] }}
                />
                <div className="min-w-0">
                  <div className="text-[13px] font-bold text-slate-800 dark:text-[#f8fafc] truncate">{d.name}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium capitalize">
                    {d.status.replace('_', ' ')}
                  </div>
                  {d.current_order && (
                    <div className="text-[10px] text-amber-600 dark:text-amber-400 font-semibold mt-0.5">
                      {d.current_order}
                    </div>
                  )}
                </div>
                {d.lat == null && (
                  <span className="ml-auto text-[9px] font-bold text-slate-400 uppercase tracking-wider">No GPS</span>
                )}
              </div>
            </button>
          ))}
          {offlineCount > 0 && (
            <p className="text-center text-[11px] text-slate-400 dark:text-slate-600 py-3 font-medium">
              +{offlineCount} offline (hidden)
            </p>
          )}
        </>
      )}
    </>
  );

  return (
    <div className="flex flex-col h-full min-h-0 overflow-hidden">
      {/* ── Top bar ── */}
      <div className="px-4 md:px-5 py-3 md:py-3.5 bg-white dark:bg-[#0d1321] border-b border-slate-200/80 dark:border-slate-800/80 flex items-center justify-between flex-shrink-0 gap-3">
        <div className="min-w-0">
          <h1 className="text-[16px] md:text-[17px] font-bold text-slate-850 dark:text-[#f8fafc] tracking-tight flex items-center gap-2">
            <MapPin size={16} className="text-primary shrink-0" /> Live Driver Map
          </h1>
          {lastUpdate && (
            <p className="text-[11px] text-slate-500 mt-0.5 font-medium">
              Updated {dayjs(lastUpdate).format('hh:mm:ss A')}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          {realtimeOk === true && (
            <span className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1 rounded-full">
              <Wifi size={11} /> Live
            </span>
          )}
          {realtimeOk === false && (
            <span className="flex items-center gap-1.5 text-[11px] font-bold text-red-500 bg-red-500/10 border border-red-500/20 px-2.5 py-1 rounded-full">
              <WifiOff size={11} /> Disconnected
            </span>
          )}
          <button
            onClick={loadDrivers}
            disabled={loading}
            className="p-2 rounded-xl border border-slate-200/80 dark:border-slate-800 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all disabled:opacity-50 min-h-[44px] min-w-[44px] flex items-center justify-center"
            title="Refresh"
          >
            {loading ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />}
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-3 bg-red-50 dark:bg-red-900/20 border-b border-red-200 dark:border-red-800/50 px-4 md:px-5 py-3 text-red-600 dark:text-red-400 text-[13px] font-medium flex-shrink-0">
          <AlertCircle size={16} />
          <span className="flex-1 min-w-0">{error}</span>
          <button onClick={loadDrivers} className="text-[12px] text-primary dark:text-blue-400 hover:underline font-bold flex-shrink-0">Retry</button>
        </div>
      )}

      {/* ── Body: sidebar + map ── */}
      <div className="flex flex-1 min-h-0 relative">

        {/* Desktop sidebar (lg+) */}
        <div className="w-[240px] flex-shrink-0 bg-white dark:bg-[#0d1321] border-r border-slate-200/80 dark:border-slate-800/80 flex-col overflow-hidden hidden lg:flex">
          <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800/60">
            <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              Active Drivers ({visibleDrivers.length})
            </p>
          </div>
          <div className="flex-1 overflow-y-auto py-2">
            <DriverList />
          </div>
        </div>

        {/* Map area */}
        <div className="flex-1 relative min-w-0">
          <div ref={mapDivRef} className="absolute inset-0" />
          {loading && (
            <div className="absolute inset-0 bg-slate-100/80 dark:bg-slate-900/80 backdrop-blur-sm flex items-center justify-center z-[1000] gap-3 text-slate-500">
              <Loader2 size={22} className="animate-spin" />
              <span className="text-[14px] font-medium">Loading driver data…</span>
            </div>
          )}

          {/* Mobile floating driver count pill */}
          <button
            className="lg:hidden absolute bottom-4 left-1/2 -translate-x-1/2 z-[1000] flex items-center gap-2 bg-white dark:bg-[#0d1321] border border-slate-200 dark:border-slate-700 rounded-full px-4 py-2 shadow-lg text-[13px] font-bold text-slate-700 dark:text-slate-200 transition-all min-h-[44px]"
            onClick={() => setMobilePanelOpen(prev => !prev)}
          >
            <MapPin size={14} className="text-primary" />
            {visibleDrivers.length} Active Driver{visibleDrivers.length !== 1 ? 's' : ''}
            {mobilePanelOpen ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
          </button>
        </div>
      </div>

      {/* Mobile bottom sheet driver list */}
      {mobilePanelOpen && (
        <div className="lg:hidden flex-shrink-0 bg-white dark:bg-[#0d1321] border-t border-slate-200 dark:border-slate-800 max-h-[40vh] overflow-y-auto z-[900]">
          <div className="px-4 py-2.5 border-b border-slate-100 dark:border-slate-800/60 flex items-center justify-between">
            <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              Active Drivers ({visibleDrivers.length})
            </p>
            <button
              onClick={() => setMobilePanelOpen(false)}
              className="text-[11px] font-bold text-primary dark:text-blue-400 min-h-[44px] px-2"
            >
              Close
            </button>
          </div>
          <DriverList />
        </div>
      )}
    </div>
  );
}
