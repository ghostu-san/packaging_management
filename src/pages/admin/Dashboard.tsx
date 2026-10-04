import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { formatDate, timeAgo } from '../../lib/helpers';
import { Package, Truck, ClipboardList, AlertTriangle, ArrowRight, Printer, RefreshCw, BarChart2, PieChart } from 'lucide-react';
import dayjs from 'dayjs';

const statusColors: any = {
  pending: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20',
  packing: 'bg-blue-500/10 text-blue-600 dark:text-blue-450 border border-blue-500/20',
  packed: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20',
  dispatched: 'bg-slate-500/10 text-slate-600 dark:text-slate-400 border border-slate-500/20',
  cancelled: 'bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20',
};

export function DashboardPage() {
  const { orders, orderItems, items, customers, refreshAll } = useApp();
  const [hoveredDay, setHoveredDay] = useState<number | null>(null);

  const today = dayjs().format('YYYY-MM-DD');
  const yesterday = dayjs().subtract(1, 'day').format('YYYY-MM-DD');

  const ordersToday = orders.filter((o: any) => o.order_date === today).length;
  const ordersYesterday = orders.filter((o: any) => o.order_date === yesterday).length;
  const pendingPacking = orders.filter((o: any) => ['pending', 'packing'].includes(o.status)).length;
  const dispatchedToday = orders.filter((o: any) => o.status === 'dispatched' && o.dispatched_at && dayjs(o.dispatched_at).format('YYYY-MM-DD') === today).length;
  const lowStock = items.filter((i: any) => i.is_active && i.current_stock < (i.low_stock_threshold || 50)).length;

  const activeOrders = orders
    .filter((o: any) => !['dispatched', 'cancelled'].includes(o.status))
    .sort((a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  const recentActivity = orders
    .filter((o: any) => o.updated_at)
    .sort((a: any, b: any) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())
    .slice(0, 20);

  const stats = [
    { label: 'Orders Today', value: ordersToday, prev: ordersYesterday, icon: ClipboardList, color: 'bg-blue-50 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400', link: '/orders' },
    { label: 'Pending Packing', value: pendingPacking, prev: null, icon: Package, color: 'bg-amber-50 text-amber-600 dark:bg-amber-900/30 dark:text-amber-400', link: '/orders' },
    { label: 'Dispatched Today', value: dispatchedToday, prev: null, icon: Truck, color: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-400', link: '/dispatch' },
    { label: 'Low Stock Items', value: lowStock, prev: null, icon: AlertTriangle, color: 'bg-red-50 text-red-600 dark:bg-red-900/30 dark:text-red-400', link: '/stock' },
  ];

  const getCust = (id: string) => customers.find((c: any) => c.id === id);
  const getItemCount = (orderId: string) => orderItems.filter((oi: any) => oi.order_id === orderId).length;

  // Chart data calculation
  const last7Days = Array.from({ length: 7 }).map((_, i) => {
    const d = dayjs().subtract(6 - i, 'day').format('YYYY-MM-DD');
    const count = orders.filter((o: any) => o.order_date === d).length;
    return { label: dayjs(d).format('D MMM'), count };
  });

  const maxVal = Math.max(...last7Days.map(d => d.count), 5);

  // Status Distribution Calculation
  const pendingCount = orders.filter((o: any) => o.status === 'pending').length;
  const packingCount = orders.filter((o: any) => o.status === 'packing').length;
  const packedCount = orders.filter((o: any) => o.status === 'packed').length;
  const dispatchedCount = orders.filter((o: any) => o.status === 'dispatched').length;
  const cancelledCount = orders.filter((o: any) => o.status === 'cancelled').length;
  const totalStatus = pendingCount + packingCount + packedCount + dispatchedCount + cancelledCount || 1;

  // Stock items overview (sorted by low stock ratio/current stock)
  const topLowStockItems = [...items]
    .filter((i: any) => i.is_active)
    .sort((a: any, b: any) => a.current_stock - b.current_stock)
    .slice(0, 5);

  // SVG Line Chart properties
  const svgWidth = 500;
  const svgHeight = 180;
  const paddingLeft = 40;
  const paddingRight = 20;
  const paddingTop = 20;
  const paddingBottom = 30;

  const chartWidth = svgWidth - paddingLeft - paddingRight;
  const chartHeight = svgHeight - paddingTop - paddingBottom;

  const points = last7Days.map((d, i) => {
    const x = paddingLeft + (i * (chartWidth / 6));
    const y = paddingTop + chartHeight - (d.count / maxVal) * chartHeight;
    return { x, y, ...d };
  });

  const linePath = points.map((p, i) => (i === 0 ? `M ${p.x} ${p.y}` : `L ${p.x} ${p.y}`)).join(' ');
  const areaPath = points.length > 0 ? `${linePath} L ${points[points.length - 1].x} ${paddingTop + chartHeight} L ${points[0].x} ${paddingTop + chartHeight} Z` : '';

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-full overflow-x-hidden transition-colors duration-200">
      {lowStock > 0 && (
        <Link to="/stock" className="block bg-amber-500/10 border border-amber-500/20 dark:border-amber-500/30 rounded-xl px-4 py-3.5 text-[13px] font-medium text-amber-700 dark:text-amber-400 hover:bg-amber-500/15 transition-all duration-200 w-full max-w-full">
          <AlertTriangle size={15} className="inline mr-2 shrink-0 animate-pulse text-amber-500" />{lowStock} item{lowStock > 1 ? 's' : ''} running low on stock <ArrowRight size={14} className="inline ml-1" />
        </Link>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 w-full max-w-full">
        {stats.map(s => (
          <Link key={s.label} to={s.link} className="bg-white dark:bg-[#131d31] rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-5 hover:shadow-[0_12px_30px_rgba(37,99,235,0.06)] dark:hover:shadow-black/40 hover:-translate-y-0.5 transition-all duration-200 min-w-0 w-full">
            <div className="flex items-center gap-3 mb-3">
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${s.color}`}><s.icon size={19} /></div>
            </div>
            <div className="text-[28px] font-bold text-slate-850 dark:text-[#f8fafc] truncate tracking-tight">{s.value}</div>
            <div className="text-[12.5px] text-slate-500 dark:text-slate-400 font-medium truncate mt-0.5">{s.label}</div>
            {s.prev !== null && (
              <div className="mt-1 text-[11px] text-slate-450 dark:text-slate-500 truncate flex items-center gap-1 font-medium">
                <span className={s.value >= s.prev ? 'text-emerald-500' : 'text-red-500'}>
                  {s.value > s.prev ? '↑' : s.value < s.prev ? '↓' : '→'}
                </span>
                <span>vs yesterday ({s.prev})</span>
              </div>
            )}
          </Link>
        ))}
      </div>

      {/* Visual Charts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 w-full max-w-full">
        {/* Order Trend Line Chart */}
        <div className="lg:col-span-2 bg-white dark:bg-[#131d31] rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-5">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <BarChart2 size={16} className="text-primary" />
              <h2 className="text-[15px] font-bold text-slate-800 dark:text-[#f8fafc] tracking-tight">Order Volume Trend (Last 7 Days)</h2>
            </div>
          </div>
          <div className="relative h-[200px] w-full mt-2">
            <svg viewBox={`0 0 ${svgWidth} ${svgHeight}`} width="100%" height="100%" className="overflow-visible">
              <defs>
                <linearGradient id="chartGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#2563eb" stopOpacity="0.18" />
                  <stop offset="100%" stopColor="#2563eb" stopOpacity="0.0" />
                </linearGradient>
              </defs>

              {/* Grid Lines */}
              {[0, 0.25, 0.5, 0.75, 1].map((p, idx) => {
                const y = paddingTop + (1 - p) * chartHeight;
                const val = Math.round(p * maxVal);
                return (
                  <g key={idx}>
                    <line x1={paddingLeft} y1={y} x2={svgWidth - paddingRight} y2={y} stroke="currentColor" strokeWidth="1" className="text-slate-100 dark:text-slate-800/80" />
                    <text x={paddingLeft - 8} y={y + 4} textAnchor="end" fontSize="10" fill="#94a3b8" className="font-semibold">{val}</text>
                  </g>
                );
              })}

              {/* Area path */}
              {areaPath && <path d={areaPath} fill="url(#chartGradient)" />}

              {/* Line path */}
              {linePath && <path d={linePath} fill="none" stroke="#2563eb" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />}

              {/* Data points & hover triggers */}
              {points.map((p, i) => (
                <g key={i}>
                  <circle cx={p.x} cy={p.y} r={hoveredDay === i ? 6 : 4} fill={hoveredDay === i ? '#2563eb' : '#fff'} stroke="#2563eb" strokeWidth="2.5" className="transition-all duration-150 cursor-pointer dark:stroke-primary dark:fill-[#131d31]" />
                  <rect x={p.x - (chartWidth / 12)} y={paddingTop} width={chartWidth / 6} height={chartHeight} fill="transparent" className="cursor-pointer"
                    onMouseEnter={() => setHoveredDay(i)}
                    onMouseLeave={() => setHoveredDay(null)}
                  />
                </g>
              ))}

              {/* X Axis Labels */}
              {points.map((p, i) => (
                <text key={i} x={p.x} y={svgHeight - 10} textAnchor="middle" fontSize="10" fill="#94a3b8" className="font-semibold">{p.label}</text>
              ))}
            </svg>

            {/* Interactive Tooltip */}
            {hoveredDay !== null && (
              <div className="absolute backdrop-blur-md bg-slate-900/90 dark:bg-slate-950/90 text-white rounded-xl p-3 text-[12px] shadow-lg pointer-events-none transition-all duration-150 z-10 border border-slate-700/40 dark:border-slate-800/60"
                style={{
                  left: `${((points[hoveredDay].x - paddingLeft) / chartWidth) * 90 + 5}%`,
                  top: `${((points[hoveredDay].y - paddingTop) / chartHeight) * 60 + 10}%`,
                  transform: 'translateX(-50%)',
                }}>
                <div className="font-bold">{points[hoveredDay].label}</div>
                <div className="mt-0.5 text-blue-200 font-medium">{points[hoveredDay].count} order{points[hoveredDay].count !== 1 ? 's' : ''}</div>
              </div>
            )}
          </div>
        </div>

        {/* Order Status Donut Chart & Legend */}
        <div className="bg-white dark:bg-[#131d31] rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-5 flex flex-col justify-between">
          <div className="flex items-center gap-2 mb-4">
            <PieChart size={16} className="text-emerald-500" />
            <h2 className="text-[15px] font-bold text-slate-800 dark:text-[#f8fafc] tracking-tight">Status Distribution</h2>
          </div>

          <div className="flex items-center justify-center py-2">
            <div className="relative w-32 h-32">
              <svg viewBox="0 0 100 100" className="w-full h-full transform -rotate-90">
                <circle cx="50" cy="50" r="40" stroke="currentColor" strokeWidth="10" fill="transparent" className="text-slate-100 dark:text-slate-800/40" />
                {(() => {
                  let accumulatedPercent = 0;
                  return [
                    { label: 'Pending', count: pendingCount, color: '#f59e0b' },
                    { label: 'Packing', count: packingCount, color: '#3b82f6' },
                    { label: 'Packed', count: packedCount, color: '#10b981' },
                    { label: 'Dispatched', count: dispatchedCount, color: '#64748b' },
                    { label: 'Cancelled', count: cancelledCount, color: '#ef4444' }
                  ].map((s, idx) => {
                    if (s.count === 0) return null;
                    const percent = (s.count / totalStatus) * 100;
                    const strokeLength = (percent / 100) * 251.2;
                    const strokeOffset = 251.2 - (accumulatedPercent / 100) * 251.2;
                    accumulatedPercent += percent;
                    return (
                      <circle key={idx} cx="50" cy="50" r="40" stroke={s.color} strokeWidth="10" fill="transparent"
                        strokeDasharray={`${strokeLength} 251.2`} strokeDashoffset={strokeOffset} strokeLinecap="round" />
                    );
                  });
                })()}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-[20px] font-extrabold text-slate-850 dark:text-[#f8fafc] tracking-tight">{orders.length}</span>
                <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Total</span>
              </div>
            </div>
          </div>

          {/* Donut Legend */}
          <div className="grid grid-cols-2 gap-2 text-[11.5px] text-slate-550 dark:text-slate-400 mt-2 font-medium">
            <div className="flex items-center gap-1.5"><div className="w-2.5 h-2.5 rounded-full bg-amber-500 shrink-0" /> Pending ({pendingCount})</div>
            <div className="flex items-center gap-1.5"><div className="w-2.5 h-2.5 rounded-full bg-blue-500 shrink-0" /> Packing ({packingCount})</div>
            <div className="flex items-center gap-1.5"><div className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0" /> Packed ({packedCount})</div>
            <div className="flex items-center gap-1.5"><div className="w-2.5 h-2.5 rounded-full bg-slate-450 shrink-0" /> Dispatched ({dispatchedCount})</div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 w-full max-w-full min-w-0">
        <div className="lg:col-span-2 bg-white dark:bg-[#131d31] rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-4 sm:p-5 min-w-0 w-full">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-4 gap-3">
            <h2 className="text-[15px] font-bold text-slate-800 dark:text-[#f8fafc] tracking-tight truncate">Active Orders</h2>
            <Link to="/orders/new" className="text-[12px] text-center px-4 py-2.5 rounded-xl bg-primary text-white hover:bg-primary-hover active:scale-[0.98] transition-all shrink-0 w-full sm:w-auto font-semibold min-h-[44px] sm:min-h-0 flex items-center justify-center shadow-md shadow-primary/10">+ New Order</Link>
          </div>
          {activeOrders.length === 0 ? (
            <div className="text-center py-12 text-slate-450 dark:text-slate-500 text-[13px] font-medium">No active orders right now.</div>
          ) : (
            <>
              {/* Desktop Table View */}
              <div className="hidden md:block overflow-x-auto w-full">
                <table className="w-full text-[13px]">
                  <thead>
                    <tr className="text-[11px] text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800/60">
                      <th className="text-left pb-3 font-semibold uppercase tracking-wider">DC No.</th>
                      <th className="text-left pb-3 font-semibold uppercase tracking-wider">Customer</th>
                      <th className="text-left pb-3 font-semibold uppercase tracking-wider">Items</th>
                      <th className="text-left pb-3 font-semibold uppercase tracking-wider">Status</th>
                      <th className="text-left pb-3 font-semibold uppercase tracking-wider">Created</th>
                      <th className="text-right pb-3 font-semibold uppercase tracking-wider">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeOrders.slice(0, 10).map((o: any) => {
                      const c = getCust(o.customer_id);
                      return (
                        <tr key={o.id} className="border-b border-slate-100 dark:border-slate-800/40 hover:bg-slate-50/50 dark:hover:bg-slate-900/30 transition-colors">
                          <td className="py-3 font-semibold text-slate-800 dark:text-[#f8fafc] whitespace-nowrap">{o.dc_number}</td>
                          <td className="py-3 text-slate-600 dark:text-slate-350 max-w-[150px] truncate font-medium">{c?.name || '—'}</td>
                          <td className="py-3 text-slate-550 dark:text-slate-400 whitespace-nowrap font-medium">{getItemCount(o.id)}</td>
                          <td className="py-3 whitespace-nowrap"><span className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold uppercase tracking-wider ${statusColors[o.status]}`}>{o.status}</span></td>
                          <td className="py-3 text-slate-450 dark:text-slate-550 whitespace-nowrap font-medium">{formatDate(o.created_at)}</td>
                          <td className="py-3 text-right space-x-3.5 whitespace-nowrap">
                            <Link to={`/orders/${o.id}`} className="text-primary dark:text-blue-400 hover:underline font-semibold">View</Link>
                            <Link to={`/orders/${o.id}/challan`} className="text-slate-450 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-300 transition-colors"><Printer size={14} className="inline" /></Link>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Card View */}
              <div className="block md:hidden space-y-3">
                {activeOrders.slice(0, 10).map((o: any) => {
                  const c = getCust(o.customer_id);
                  return (
                    <div key={o.id} className="bg-slate-50/30 dark:bg-slate-900/30 rounded-xl p-4 border border-slate-200/50 dark:border-slate-800/50 flex flex-col gap-2.5 shadow-sm">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-800 dark:text-[#f8fafc] text-[14px]">{o.dc_number}</span>
                        <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider ${statusColors[o.status]}`}>{o.status}</span>
                      </div>
                      <div className="text-[12.5px] text-slate-650 dark:text-slate-350 space-y-1.5 font-medium">
                        <div className="flex justify-between"><span className="text-slate-450 dark:text-slate-500">Customer:</span> <span className="font-bold text-slate-800 dark:text-[#f8fafc]">{c?.name || '—'}</span></div>
                        <div className="flex justify-between"><span className="text-slate-450 dark:text-slate-500">Items:</span> <span className="font-bold text-slate-850 dark:text-[#f8fafc]">{getItemCount(o.id)}</span></div>
                        <div className="flex justify-between"><span className="text-slate-450 dark:text-slate-500">Created:</span> <span className="text-slate-500 dark:text-slate-450">{formatDate(o.created_at)}</span></div>
                      </div>
                      <div className="flex justify-end gap-4 mt-1.5 pt-2.5 border-t border-slate-200/60 dark:border-slate-800/60 flex-wrap">
                        <Link to={`/orders/${o.id}/challan`} className="text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 flex items-center gap-1.5 text-[12px] min-h-[32px] font-semibold"><Printer size={13} /> Challan</Link>
                        <Link to={`/orders/${o.id}`} className="text-primary dark:text-blue-400 hover:underline font-bold text-[12px] min-h-[32px] flex items-center">View Details</Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
          {activeOrders.length > 10 && (
            <Link to="/orders" className="block text-center text-[12px] font-bold text-primary dark:text-blue-400 mt-4 hover:underline">View all orders →</Link>
          )}
        </div>

        <div className="bg-white dark:bg-[#131d31] rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-5 min-w-0 w-full flex flex-col">
          <div className="flex items-center justify-between mb-4 shrink-0">
            <h2 className="text-[15px] font-bold text-slate-800 dark:text-[#f8fafc] tracking-tight truncate">Recent Activity</h2>
            <button onClick={refreshAll} className="p-1 rounded-lg text-slate-400 hover:text-slate-750 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 transition-all active:rotate-185"><RefreshCw size={14} /></button>
          </div>
          {recentActivity.length === 0 ? (
            <div className="text-center py-8 text-slate-450 dark:text-slate-500 text-[13px] font-medium">No activity yet.</div>
          ) : (
            <div className="space-y-3 max-h-[400px] overflow-y-auto pr-1 flex-1">
              {recentActivity.map((o: any) => (
                <div key={o.id + o.updated_at} className="text-[12.5px] border-b border-slate-100 dark:border-slate-800/60 pb-2.5 font-medium last:border-b-0">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="font-bold text-slate-700 dark:text-slate-350">{o.dc_number}</span>
                    <div className="flex items-center gap-1.5">
                      <span className="text-slate-350 dark:text-slate-700">→</span>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider ${statusColors[o.status]}`}>{o.status}</span>
                    </div>
                  </div>
                  <div className="text-[11px] text-slate-450 dark:text-slate-505 mt-1">{timeAgo(o.updated_at)}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
