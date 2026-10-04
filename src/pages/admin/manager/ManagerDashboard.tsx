import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../../lib/supabase';
import {
  ClipboardList, Package, Truck, CheckCircle2,
  BarChart2, PieChart, RefreshCw, Loader2, AlertCircle,
} from 'lucide-react';
import dayjs from 'dayjs';

/* ── Types ─────────────────────────────────────────────────── */
type StatusCounts = {
  created: number;
  packed: number;
  dispatched: number;
  delivered: number;
};

type RecentOrder = {
  id: string;
  order_number: string;
  status: string;
  created_at: string;
  customers: { name: string } | null;
};

type DayPoint = { label: string; count: number };

/* ── Helpers ──────────────────────────────────────────────── */
const STATUS_COLORS: Record<string, string> = {
  created:    'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20',
  packed:     'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20',
  dispatched: 'bg-slate-500/10 text-slate-650 dark:text-slate-400 border border-slate-500/20',
  delivered:  'bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20',
};

const DONUT_COLORS: Record<string, string> = {
  created:    '#f59e0b',
  packed:     '#10b981',
  dispatched: '#64748b',
  delivered:  '#3b82f6',
};

/* ── Component ─────────────────────────────────────────────── */
export function ManagerDashboardPage() {
  const [timeRange, setTimeRange] = useState<'today' | 'weekly' | 'monthly'>('today');
  const [todayCounts, setTodayCounts] = useState<StatusCounts>({ created: 0, packed: 0, dispatched: 0, delivered: 0 });
  const [weekCounts, setWeekCounts]   = useState<StatusCounts>({ created: 0, packed: 0, dispatched: 0, delivered: 0 });
  const [monthCounts, setMonthCounts] = useState<StatusCounts>({ created: 0, packed: 0, dispatched: 0, delivered: 0 });
  const [recentOrders, setRecentOrders] = useState<RecentOrder[]>([]);
  const [trendData, setTrendData] = useState<DayPoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [hoveredDay, setHoveredDay] = useState<number | null>(null);

  const todayStr   = dayjs().format('YYYY-MM-DD');
  const weekStart  = dayjs().startOf('week').toISOString();
  const monthStart = dayjs().startOf('month').toISOString();

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setError('');

    const [todayRes, weekRes, monthRes, recentRes, trendRes] = await Promise.all([
      // Today's counts per status
      supabase
        .from('orders')
        .select('status')
        .gte('created_at', `${todayStr}T00:00:00`)
        .lte('created_at', `${todayStr}T23:59:59`),

      // This week's counts per status
      supabase
        .from('orders')
        .select('status')
        .gte('created_at', weekStart),

      // This month's counts per status
      supabase
        .from('orders')
        .select('status')
        .gte('created_at', monthStart),

      // Recent 15 orders (any status) with customer name
      supabase
        .from('orders')
        .select('id, order_number, status, created_at, customers(name)')
        .order('created_at', { ascending: false })
        .limit(15),

      // Last 7 days: one row per order to compute daily volume
      supabase
        .from('orders')
        .select('created_at')
        .gte('created_at', dayjs().subtract(6, 'day').startOf('day').toISOString()),
    ]);

    if (todayRes.error || weekRes.error || monthRes.error || recentRes.error || trendRes.error) {
      const msg =
        todayRes.error?.message ||
        weekRes.error?.message  ||
        monthRes.error?.message ||
        recentRes.error?.message ||
        trendRes.error?.message  || 'Failed to load dashboard data';
      setError(msg);
      setLoading(false);
      return;
    }

    // Helper: cumulative pipeline counts
    // An order that has reached a later stage also counts for all earlier stages.
    // Order of progression: created → packed → dispatched → delivered
    const ORDER_STAGES: (keyof StatusCounts)[] = ['created', 'packed', 'dispatched', 'delivered'];
    function toCumulative(rows: any[]): StatusCounts {
      const counts: StatusCounts = { created: 0, packed: 0, dispatched: 0, delivered: 0 };
      rows.forEach((r: any) => {
        const idx = ORDER_STAGES.indexOf(r.status as keyof StatusCounts);
        if (idx === -1) return;
        // Count this order for its stage and every earlier stage
        for (let i = 0; i <= idx; i++) {
          counts[ORDER_STAGES[i]]++;
        }
      });
      return counts;
    }

    setTodayCounts(toCumulative(todayRes.data ?? []));
    setWeekCounts(toCumulative(weekRes.data ?? []));
    setMonthCounts(toCumulative(monthRes.data ?? []));

    setRecentOrders((recentRes.data ?? []) as unknown as RecentOrder[]);

    // Build 7-day trend
    const days: DayPoint[] = Array.from({ length: 7 }).map((_, i) => {
      const d = dayjs().subtract(6 - i, 'day');
      const dStr = d.format('YYYY-MM-DD');
      const count = (trendRes.data ?? []).filter((r: any) =>
        dayjs(r.created_at).format('YYYY-MM-DD') === dStr
      ).length;
      return { label: d.format('D MMM'), count };
    });
    setTrendData(days);

    setLoading(false);
  }, [todayStr, weekStart, monthStart]);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  /* ── SVG chart params ─────────────────────────────────────── */
  const svgW = 500, svgH = 180;
  const pL = 40, pR = 20, pT = 20, pB = 30;
  const cW = svgW - pL - pR, cH = svgH - pT - pB;
  const maxVal = Math.max(...trendData.map(d => d.count), 5);

  const points = trendData.map((d, i) => ({
    x: pL + i * (cW / 6),
    y: pT + cH - (d.count / maxVal) * cH,
    ...d,
  }));

  const linePath  = points.map((p, i) => (i === 0 ? `M ${p.x} ${p.y}` : `L ${p.x} ${p.y}`)).join(' ');
  const areaPath  = points.length > 0
    ? `${linePath} L ${points[points.length - 1].x} ${pT + cH} L ${points[0].x} ${pT + cH} Z`
    : '';

  // Current selected counts for dashboard cards & donut
  const currentCounts = timeRange === 'today' ? todayCounts : timeRange === 'weekly' ? weekCounts : monthCounts;

  // Donut
  const STATUSES: (keyof StatusCounts)[] = ['created', 'packed', 'dispatched', 'delivered'];
  const totalCurrent = STATUSES.reduce((s, k) => s + currentCounts[k], 0) || 1;

  /* ── Stats cards ──────────────────────────────────────────── */
  const statCards = [
    { 
      label: timeRange === 'today' ? 'Created Today' : timeRange === 'weekly' ? 'Created This Week' : 'Created This Month',    
      value: currentCounts.created,    
      subtext: timeRange === 'today' ? `${weekCounts.created} this week` : timeRange === 'weekly' ? `${monthCounts.created} this month` : `${todayCounts.created} today`,    
      icon: ClipboardList, 
      color: 'bg-amber-50   text-amber-600  dark:bg-amber-900/30  dark:text-amber-400'  
    },
    { 
      label: timeRange === 'today' ? 'Packed Today' : timeRange === 'weekly' ? 'Packed This Week' : 'Packed This Month',     
      value: currentCounts.packed,     
      subtext: timeRange === 'today' ? `${weekCounts.packed} this week` : timeRange === 'weekly' ? `${monthCounts.packed} this month` : `${todayCounts.packed} today`,     
      icon: Package,       
      color: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-400' 
    },
    { 
      label: timeRange === 'today' ? 'Dispatched Today' : timeRange === 'weekly' ? 'Dispatched This Week' : 'Dispatched This Month', 
      value: currentCounts.dispatched, 
      subtext: timeRange === 'today' ? `${weekCounts.dispatched} this week` : timeRange === 'weekly' ? `${monthCounts.dispatched} this month` : `${todayCounts.dispatched} today`, 
      icon: Truck,         
      color: 'bg-slate-100  text-slate-600  dark:bg-slate-800/50  dark:text-slate-300'  
    },
    { 
      label: timeRange === 'today' ? 'Delivered Today' : timeRange === 'weekly' ? 'Delivered This Week' : 'Delivered This Month',  
      value: currentCounts.delivered,  
      subtext: timeRange === 'today' ? `${weekCounts.delivered} this week` : timeRange === 'weekly' ? `${monthCounts.delivered} this month` : `${todayCounts.delivered} today`,  
      icon: CheckCircle2,  
      color: 'bg-blue-50    text-blue-600   dark:bg-blue-900/30   dark:text-blue-400'   
    },
  ];

  /* ── Render ─────────────────────────────────────────────── */
  if (error) {
    return (
      <div className="p-6 flex flex-col items-center justify-center py-20 gap-3 text-red-500">
        <AlertCircle size={26} />
        <span className="text-[14px] font-medium">{error}</span>
        <button onClick={fetchAll} className="text-[12px] text-primary dark:text-blue-400 hover:underline font-semibold">
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-full overflow-x-hidden transition-colors duration-200">

      {/* ── Header ─────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-[21px] font-bold text-slate-850 dark:text-[#f8fafc] tracking-tight">Dashboard</h1>
          <p className="text-[12px] text-slate-500 dark:text-slate-400 mt-0.5 font-medium">
            Live pipeline overview — {dayjs().format('dddd, D MMMM YYYY')}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {/* Segmented controls to toggle ranges */}
          <div className="bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl flex items-center gap-1 border border-slate-200 dark:border-slate-800">
            {(['today', 'weekly', 'monthly'] as const).map(r => (
              <button
                key={r}
                onClick={() => setTimeRange(r)}
                className={`px-3 py-1.5 rounded-lg text-[12px] font-bold transition-all capitalize ${
                  timeRange === r
                    ? 'bg-white dark:bg-[#131d31] text-primary dark:text-blue-400 shadow-sm border border-slate-200/50 dark:border-slate-700/55'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-[#f8fafc]'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
          <button
            onClick={fetchAll}
            disabled={loading}
            className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all disabled:opacity-50"
            title="Refresh"
          >
            {loading ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />}
          </button>
        </div>
      </div>

      {/* ── Stat cards ─────────────────────────────────────────── */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4 w-full">
        {statCards.map(s => (
          <div
            key={s.label}
            className="bg-white dark:bg-[#131d31] rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-5 min-w-0"
          >
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center mb-3 ${s.color}`}>
              <s.icon size={19} />
            </div>
            {loading ? (
              <div className="h-8 bg-slate-100 dark:bg-slate-800 rounded animate-pulse mb-1" />
            ) : (
              <div className="text-[28px] font-bold text-slate-850 dark:text-[#f8fafc] tracking-tight">{s.value}</div>
            )}
            <div className="text-[12px] text-slate-500 dark:text-slate-400 font-medium mt-0.5">{s.label}</div>
            <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-1 font-medium">
              {s.subtext}
            </div>
          </div>
        ))}
      </div>

      {/* ── Charts ─────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* Line chart */}
        <div className="lg:col-span-2 bg-white dark:bg-[#131d31] rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-5">
          <div className="flex items-center gap-2 mb-4">
            <BarChart2 size={16} className="text-primary" />
            <h2 className="text-[15px] font-bold text-slate-800 dark:text-[#f8fafc] tracking-tight">Order Volume (Last 7 Days)</h2>
          </div>
          <div className="relative h-[200px] w-full">
            {loading ? (
              <div className="absolute inset-0 bg-slate-100 dark:bg-slate-800/50 rounded-xl animate-pulse" />
            ) : (
              <svg viewBox={`0 0 ${svgW} ${svgH}`} width="100%" height="100%" className="overflow-visible">
                <defs>
                  <linearGradient id="mgChartGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%"   stopColor="#2563eb" stopOpacity="0.18" />
                    <stop offset="100%" stopColor="#2563eb" stopOpacity="0.0"  />
                  </linearGradient>
                </defs>
                {[0, 0.25, 0.5, 0.75, 1].map((p, idx) => {
                  const y = pT + (1 - p) * cH;
                  return (
                    <g key={idx}>
                      <line x1={pL} y1={y} x2={svgW - pR} y2={y} stroke="currentColor" strokeWidth="1" className="text-slate-100 dark:text-slate-800/80" />
                      <text x={pL - 8} y={y + 4} textAnchor="end" fontSize="10" fill="#94a3b8">{Math.round(p * maxVal)}</text>
                    </g>
                  );
                })}
                {areaPath && <path d={areaPath} fill="url(#mgChartGrad)" />}
                {linePath  && <path d={linePath}  fill="none" stroke="#2563eb" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />}
                {points.map((p, i) => (
                  <g key={i}>
                    <circle cx={p.x} cy={p.y} r={hoveredDay === i ? 6 : 4} fill={hoveredDay === i ? '#2563eb' : '#fff'} stroke="#2563eb" strokeWidth="2.5" className="transition-all duration-150 cursor-pointer dark:fill-[#131d31]" />
                    <rect x={p.x - cW / 12} y={pT} width={cW / 6} height={cH} fill="transparent" className="cursor-pointer"
                      onMouseEnter={() => setHoveredDay(i)} onMouseLeave={() => setHoveredDay(null)} />
                  </g>
                ))}
                {points.map((p, i) => (
                  <text key={i} x={p.x} y={svgH - 10} textAnchor="middle" fontSize="10" fill="#94a3b8">{p.label}</text>
                ))}
              </svg>
            )}
            {hoveredDay !== null && points[hoveredDay] && (
              <div
                className="absolute backdrop-blur-md bg-slate-900/90 text-white rounded-xl p-3 text-[12px] shadow-lg pointer-events-none z-10 border border-slate-700/40"
                style={{ left: `${((points[hoveredDay].x - pL) / cW) * 90 + 5}%`, top: `${((points[hoveredDay].y - pT) / cH) * 60 + 10}%`, transform: 'translateX(-50%)' }}
              >
                <div className="font-bold">{points[hoveredDay].label}</div>
                <div className="mt-0.5 text-blue-200 font-medium">{points[hoveredDay].count} order{points[hoveredDay].count !== 1 ? 's' : ''}</div>
              </div>
            )}
          </div>
        </div>

        {/* Donut chart */}
        <div className="bg-white dark:bg-[#131d31] rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-5 flex flex-col">
          <div className="flex items-center gap-2 mb-4">
            <PieChart size={16} className="text-emerald-500" />
            <h2 className="text-[15px] font-bold text-slate-800 dark:text-[#f8fafc] tracking-tight">{timeRange === 'today' ? "Today's Pipeline" : timeRange === 'weekly' ? "This Week's Pipeline" : "This Month's Pipeline"}</h2>
          </div>
          <div className="flex items-center justify-center flex-1 py-2">
            <div className="relative w-32 h-32">
              {loading ? (
                <div className="w-full h-full rounded-full bg-slate-100 dark:bg-slate-800 animate-pulse" />
              ) : (
                <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
                  <circle cx="50" cy="50" r="40" stroke="currentColor" strokeWidth="10" fill="transparent" className="text-slate-100 dark:text-slate-800/40" />
                  {(() => {
                    let acc = 0;
                    return STATUSES.map((s) => {
                      const count = currentCounts[s];
                      if (count === 0) return null;
                      const pct = (count / totalCurrent) * 100;
                      const len = (pct / 100) * 251.2;
                      const offset = 251.2 - (acc / 100) * 251.2;
                      acc += pct;
                      return (
                        <circle key={s} cx="50" cy="50" r="40" stroke={DONUT_COLORS[s]} strokeWidth="10"
                          fill="transparent" strokeDasharray={`${len} 251.2`} strokeDashoffset={offset} strokeLinecap="round" />
                      );
                    });
                  })()}
                </svg>
              )}
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-[20px] font-extrabold text-slate-850 dark:text-[#f8fafc]">{STATUSES.reduce((s, k) => s + currentCounts[k], 0)}</span>
                <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400">{timeRange === 'today' ? 'Today' : timeRange === 'weekly' ? 'This Week' : 'This Month'}</span>
              </div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 text-[11.5px] text-slate-550 dark:text-slate-400 mt-2 font-medium">
            {STATUSES.map(s => (
              <div key={s} className="flex items-center gap-1.5">
                <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: DONUT_COLORS[s] }} />
                <span className="capitalize">{s}</span>
                <span className="text-slate-400 dark:text-slate-500">({currentCounts[s]})</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ── Recent Orders (read-only) ──────────────────────────── */}
      <div className="bg-white dark:bg-[#131d31] rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-5">
        <h2 className="text-[15px] font-bold text-slate-800 dark:text-[#f8fafc] tracking-tight mb-4">Recent Orders</h2>

        {loading ? (
          <div className="space-y-3">
            {[...Array(5)].map((_, i) => (
              <div key={i} className="h-10 bg-slate-100 dark:bg-slate-800 rounded-xl animate-pulse" />
            ))}
          </div>
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-[13px]">
                <thead>
                  <tr className="text-[11px] text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800/60">
                    <th className="text-left pb-3 font-semibold uppercase tracking-wider">Customer</th>
                    <th className="text-left pb-3 font-semibold uppercase tracking-wider">Order No.</th>
                    <th className="text-left pb-3 font-semibold uppercase tracking-wider">Status</th>
                    <th className="text-left pb-3 font-semibold uppercase tracking-wider">Created</th>
                    <th className="text-right pb-3 font-semibold uppercase tracking-wider">Detail</th>
                  </tr>
                </thead>
                <tbody>
                  {recentOrders.map(o => (
                    <tr key={o.id} className="border-b border-slate-100 dark:border-slate-800/40 hover:bg-slate-50/50 dark:hover:bg-slate-900/30 transition-colors">
                      <td className="py-3 text-slate-600 dark:text-slate-350 font-medium">{(o.customers as any)?.name || '—'}</td>
                      <td className="py-3 font-bold text-slate-855 dark:text-[#f8fafc]">{o.order_number}</td>
                      <td className="py-3">
                        <span className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold uppercase tracking-wider ${STATUS_COLORS[o.status] ?? ''}`}>
                          {o.status}
                        </span>
                      </td>
                      <td className="py-3 text-slate-450 dark:text-slate-550 font-medium">{dayjs(o.created_at).format('DD/MM/YY hh:mm A')}</td>
                      <td className="py-3 text-right">
                        <Link
                          to={`/manager/orders/${o.id}`}
                          className="text-primary dark:text-blue-400 hover:underline font-semibold text-[12px]"
                        >
                          View →
                        </Link>
                      </td>
                    </tr>
                  ))}
                  {recentOrders.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-slate-400 dark:text-slate-500 font-medium">No orders found</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Mobile cards */}
            <div className="block md:hidden space-y-3">
              {recentOrders.map(o => (
                <Link
                  key={o.id}
                  to={`/manager/orders/${o.id}`}
                  className="block bg-slate-50/50 dark:bg-slate-900/30 rounded-xl p-4 border border-slate-200/50 dark:border-slate-800/50"
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="font-bold text-slate-850 dark:text-[#f8fafc]">{(o.customers as any)?.name || '—'}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider ${STATUS_COLORS[o.status] ?? ''}`}>{o.status}</span>
                  </div>
                  <div className="text-[12px] text-slate-500 dark:text-slate-400 font-medium">
                    {o.order_number} · {dayjs(o.created_at).format('DD/MM/YY')}
                  </div>
                </Link>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
