import { useParams, Link } from 'react-router-dom';
import { useApp } from '../../../context/AppContext';
import { formatDate } from '../../../lib/helpers';
import { ArrowLeft } from 'lucide-react';

const statusColors: any = {
  pending: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20',
  packing: 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20',
  packed: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20',
  dispatched: 'bg-slate-500/10 text-slate-650 dark:text-slate-400 border border-slate-500/20',
  cancelled: 'bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20',
};

export function CustomerDetailPage() {
  const { id } = useParams();
  const { customers, orders, orderItems } = useApp();
  const c = customers.find((c: any) => c.id === id);
  const custOrders = orders.filter((o: any) => o.customer_id === id).sort((a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  if (!c) return <div className="p-6 text-slate-450 font-medium">Customer not found</div>;

  return (
    <div className="p-4 md:p-6 transition-colors duration-200">
      <Link to="/customers" className="flex items-center gap-1.5 text-[13px] font-semibold text-slate-500 hover:text-primary dark:text-slate-400 dark:hover:text-blue-400 mb-4 transition-colors"><ArrowLeft size={16} /> Back to Customers</Link>
      
      <div className="bg-white dark:bg-[#131d31] rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-6 mb-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5 pb-5 border-b border-slate-100 dark:border-slate-800/50">
          <h1 className="text-[22px] font-bold text-slate-850 dark:text-[#f8fafc] tracking-tight">{c.name}</h1>
          <Link to={`/orders/new?customer=${c.id}`} className="px-4 py-2.5 bg-primary text-white text-[13px] rounded-xl hover:bg-primary-hover active:scale-[0.98] transition-all font-semibold text-center shadow-md shadow-primary/10">New Order for This Customer</Link>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 text-[13px] font-medium text-slate-650 dark:text-slate-350">
          <div><span className="text-slate-400 dark:text-slate-500 text-[11px] uppercase tracking-wider block mb-0.5">Mobile</span><div className="font-bold text-slate-850 dark:text-[#f8fafc] mt-0.5">{c.mobile}</div></div>
          <div><span className="text-slate-400 dark:text-slate-500 text-[11px] uppercase tracking-wider block mb-0.5">City</span><div className="font-bold text-slate-850 dark:text-[#f8fafc] mt-0.5">{c.city || '—'}</div></div>
          <div><span className="text-slate-400 dark:text-slate-500 text-[11px] uppercase tracking-wider block mb-0.5">GST No.</span><div className="font-bold font-mono text-slate-800 dark:text-[#f8fafc] mt-0.5">{c.gst_number || '—'}</div></div>
          <div><span className="text-slate-400 dark:text-slate-500 text-[11px] uppercase tracking-wider block mb-0.5">Address</span><div className="font-semibold text-slate-700 dark:text-slate-300 mt-0.5">{c.address || '—'}</div></div>
        </div>
        {c.notes && <div className="mt-5 text-[12.5px] font-medium text-slate-550 dark:text-slate-400 bg-slate-50 dark:bg-[#0d1321] rounded-xl px-4 py-3 border border-slate-100 dark:border-slate-800/40">{c.notes}</div>}
      </div>

      <h2 className="text-[16px] font-bold text-slate-800 dark:text-[#f8fafc] tracking-tight mb-3">Order History ({custOrders.length})</h2>
      <div className="bg-white dark:bg-[#131d31] rounded-2xl border border-slate-200/80 dark:border-slate-800/80 overflow-hidden shadow-sm">
        <div className="overflow-x-auto w-full">
          <table className="w-full text-[13px]">
            <thead><tr className="text-[11px] text-slate-500 dark:text-slate-400 border-b border-slate-200/80 dark:border-slate-800/80 bg-slate-50/60 dark:bg-slate-900/30">
              <th className="text-left px-4 py-3 font-semibold uppercase tracking-wider">DC No.</th>
              <th className="text-left px-4 py-3 font-semibold uppercase tracking-wider">Date</th>
              <th className="text-left px-4 py-3 font-semibold uppercase tracking-wider">Status</th>
              <th className="text-left px-4 py-3 font-semibold uppercase tracking-wider">Items</th>
              <th className="text-right px-4 py-3 font-semibold uppercase tracking-wider">Actions</th>
            </tr></thead>
            <tbody>
              {custOrders.map((o: any) => (
                <tr key={o.id} className="border-b border-slate-100 dark:border-slate-800/40 hover:bg-slate-50/50 dark:hover:bg-slate-900/30 transition-colors">
                  <td className="px-4 py-3 font-bold text-slate-850 dark:text-[#f8fafc]">{o.dc_number}</td>
                  <td className="px-4 py-3 text-slate-500 dark:text-slate-400 font-medium">{formatDate(o.order_date)}</td>
                  <td className="px-4 py-3"><span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${statusColors[o.status]}`}>{o.status}</span></td>
                  <td className="px-4 py-3 text-slate-500 dark:text-slate-400 font-medium">{orderItems.filter((oi: any) => oi.order_id === o.id).length}</td>
                  <td className="px-4 py-3 text-right"><Link to={`/orders/${o.id}`} className="text-primary dark:text-blue-400 hover:underline font-bold">View</Link></td>
                </tr>
              ))}
              {custOrders.length === 0 && <tr><td colSpan={5} className="px-4 py-10 text-center text-slate-450 dark:text-slate-500 font-medium">No orders yet</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
