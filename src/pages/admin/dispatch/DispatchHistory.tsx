import { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../../../context/AppContext';
import { formatDateTime, exportToCSV } from '../../../lib/helpers';
import { Search, Download } from 'lucide-react';
import dayjs from 'dayjs';

export function DispatchHistoryPage() {
  const { dispatchLog, orders, customers } = useApp();
  const [search, setSearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [custFilter, setCustFilter] = useState('');

  const enriched = useMemo(() =>
    dispatchLog
      .map((d: any) => {
        const order = orders.find((o: any) => o.id === d.order_id);
        const customer = order ? customers.find((c: any) => c.id === order.customer_id) : null;
        return { ...d, dc_number: order?.dc_number || '—', customer_name: customer?.name || '—', customer_id: order?.customer_id };
      })
      .sort((a: any, b: any) => new Date(b.dispatched_at).getTime() - new Date(a.dispatched_at).getTime()),
    [dispatchLog, orders, customers]
  );

  const filtered = enriched.filter((d: any) => {
    if (search && !d.dc_number.toLowerCase().includes(search.toLowerCase())) return false;
    if (custFilter && d.customer_id !== custFilter) return false;
    if (dateFrom && dayjs(d.dispatched_at).isBefore(dayjs(dateFrom), 'day')) return false;
    if (dateTo && dayjs(d.dispatched_at).isAfter(dayjs(dateTo), 'day')) return false;
    return true;
  });

  const handleExport = () => {
    const data = filtered.map((d: any) => ({
      dc_number: d.dc_number, customer: d.customer_name, dispatched_at: formatDateTime(d.dispatched_at),
      vehicle_number: d.vehicle_number, driver_name: d.driver_name || '', receiver_name: d.receiver_name || '', notes: d.notes || ''
    }));
    exportToCSV(data, `DispatchHistory_${dayjs().format('YYYY-MM-DD')}.csv`);
  };

  const uniqCustomers = Array.from(new Set(enriched.map((d: any) => d.customer_id).filter(Boolean)))
    .map(id => customers.find((c: any) => c.id === id)).filter(Boolean);

  return (
    <div className="p-4 md:p-6 transition-colors duration-200">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
        <h1 className="text-[20px] font-bold text-slate-800 dark:text-[#f8fafc] tracking-tight">Dispatch History</h1>
        <button onClick={handleExport} className="flex items-center justify-center gap-2 px-4 py-2.5 bg-white dark:bg-[#131d31] border border-slate-200/80 dark:border-slate-800/80 text-slate-650 dark:text-slate-350 text-[13px] rounded-xl hover:bg-slate-50 dark:hover:bg-slate-900/40 w-full sm:w-auto font-semibold min-h-[44px] transition-all shadow-sm"><Download size={14} /> Export CSV</button>
      </div>

      <div className="flex flex-col md:flex-row md:items-center gap-3 mb-5">
        <div className="flex items-center gap-2.5 bg-white dark:bg-[#131d31] rounded-xl px-3.5 py-2 border border-slate-200/80 dark:border-slate-800/80 w-full md:max-w-sm focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/15 transition-all">
          <Search size={15} className="text-slate-400" />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search by DC no.…" className="flex-1 outline-none text-[13.5px] bg-transparent text-slate-800 dark:text-[#f8fafc] placeholder:text-slate-450 dark:placeholder:text-slate-500" />
        </div>
        
        <select value={custFilter} onChange={e => setCustFilter(e.target.value)} className="px-3.5 py-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800/80 text-[13px] font-semibold bg-white dark:bg-[#131d31] text-slate-700 dark:text-[#f8fafc] outline-none w-full md:w-auto min-h-[44px] focus:border-primary transition-all">
          <option value="">All Customers</option>
          {uniqCustomers.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        
        <div className="flex items-center gap-2 w-full md:w-auto">
          <input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} className="px-3 py-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800/80 text-[13px] font-medium bg-white dark:bg-[#131d31] text-slate-700 dark:text-[#f8fafc] outline-none flex-1 md:flex-initial min-h-[44px] focus:border-primary transition-all" />
          <span className="text-[13px] font-semibold text-slate-400 dark:text-slate-500 shrink-0">to</span>
          <input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} className="px-3 py-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800/80 text-[13px] font-medium bg-white dark:bg-[#131d31] text-slate-700 dark:text-[#f8fafc] outline-none flex-1 md:flex-initial min-h-[44px] focus:border-primary transition-all" />
        </div>
      </div>

      <div className="bg-white dark:bg-[#131d31] rounded-2xl border border-slate-200/80 dark:border-slate-800/80 overflow-hidden shadow-sm">
        <div className="hidden md:block overflow-x-auto w-full">
          <table className="w-full text-[13px]">
            <thead><tr className="text-[11px] text-slate-500 dark:text-slate-400 border-b border-slate-200/80 dark:border-slate-800/80 bg-slate-50/60 dark:bg-slate-900/30">
              <th className="text-left px-4 py-3 font-bold uppercase tracking-wider">DC No.</th>
              <th className="text-left px-4 py-3 font-bold uppercase tracking-wider">Customer</th>
              <th className="text-left px-4 py-3 font-bold uppercase tracking-wider">Dispatched At</th>
              <th className="text-left px-4 py-3 font-bold uppercase tracking-wider">Vehicle</th>
              <th className="text-left px-4 py-3 font-bold uppercase tracking-wider">Driver</th>
              <th className="text-right px-4 py-3 font-bold uppercase tracking-wider">Actions</th>
            </tr></thead>
            <tbody>
              {filtered.map((d: any) => (
                <tr key={d.id} className="border-b border-slate-100 dark:border-slate-800/40 hover:bg-slate-50/50 dark:hover:bg-slate-900/30 transition-colors">
                  <td className="px-4 py-3 font-bold text-slate-850 dark:text-[#f8fafc]">{d.dc_number}</td>
                  <td className="px-4 py-3 font-semibold text-slate-650 dark:text-slate-350">{d.customer_name}</td>
                  <td className="px-4 py-3 font-medium text-slate-500 dark:text-slate-400">{formatDateTime(d.dispatched_at)}</td>
                  <td className="px-4 py-3 font-medium text-slate-500 dark:text-slate-400">{d.vehicle_number || '—'}</td>
                  <td className="px-4 py-3 font-medium text-slate-500 dark:text-slate-400">{d.driver_name || '—'}</td>
                  <td className="px-4 py-3 text-right space-x-4 whitespace-nowrap">
                    <Link to={`/orders/${d.order_id}`} className="text-primary dark:text-blue-400 hover:underline font-bold text-[12px]">View Order</Link>
                    <Link to={`/orders/${d.order_id}/challan`} className="text-slate-450 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 font-semibold text-[12px] transition-colors">Reprint</Link>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && <tr><td colSpan={6} className="px-4 py-10 text-center text-slate-455 dark:text-slate-500 font-medium">No dispatch records found</td></tr>}
            </tbody>
          </table>
        </div>

        <div className="block md:hidden divide-y divide-slate-100 dark:divide-slate-800/60">
          {filtered.map((d: any) => (
            <div key={d.id} className="p-4 space-y-3 hover:bg-slate-50/40 dark:hover:bg-slate-900/20 transition-all duration-150">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-850 dark:text-[#f8fafc] text-[14.5px]">{d.dc_number}</span>
                <span className="text-[11.5px] font-semibold text-slate-400 dark:text-slate-500">{dayjs(d.dispatched_at).format('MMM DD, YYYY')}</span>
              </div>
              <div className="grid grid-cols-2 gap-y-2.5 text-[12.5px] font-medium text-slate-600 dark:text-slate-350">
                <div>
                  <div className="text-slate-400 dark:text-slate-500 text-[11px] uppercase tracking-wider mb-0.5">Customer</div>
                  <div className="font-bold text-slate-800 dark:text-[#f8fafc]">{d.customer_name}</div>
                </div>
                <div>
                  <div className="text-slate-400 dark:text-slate-500 text-[11px] uppercase tracking-wider mb-0.5">Vehicle</div>
                  <div className="font-semibold text-slate-700 dark:text-slate-300">{d.vehicle_number || '—'}</div>
                </div>
                <div className="col-span-2">
                  <div className="text-slate-400 dark:text-slate-500 text-[11px] uppercase tracking-wider mb-0.5">Driver</div>
                  <div className="font-semibold text-slate-700 dark:text-slate-300">{d.driver_name || '—'}</div>
                </div>
              </div>
              <div className="flex items-center justify-between pt-2.5 border-t border-slate-100 dark:border-slate-800/40 mt-1">
                <Link to={`/orders/${d.order_id}/challan`} className="text-primary dark:text-blue-400 hover:underline text-[12px] font-bold min-h-[40px] flex items-center">Reprint Challan</Link>
                <Link to={`/orders/${d.order_id}`} className="px-4 py-1.5 bg-slate-100 dark:bg-slate-900/60 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-[#f8fafc] rounded-xl font-bold text-[12px] min-h-[40px] flex items-center justify-center transition-all">View Order</Link>
              </div>
            </div>
          ))}
          {filtered.length === 0 && <div className="p-8 text-center text-slate-455 dark:text-slate-500 font-medium">No dispatch records found</div>}
        </div>
      </div>
    </div>
  );
}
