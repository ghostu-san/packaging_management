import { useState, useEffect } from 'react';
import { supabase } from '../../lib/supabase';
import { useToast } from '../../components/ui/Toaster';
import { useAuth } from '../../context/AuthContext';
import { Search, Loader2, AlertCircle, RefreshCw, Truck, Check } from 'lucide-react';
import dayjs from 'dayjs';

type Order = {
  id: string;
  order_number: string;
  packed_at: string | null;
  delivered_at: string | null;
  customers: { name: string; address: string } | null;
  order_items: { id: string }[];
};

export function WorkerDonePage() {
  const toast = useToast();
  const { profile } = useAuth();

  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const isDelivery = profile?.role === 'delivery';
  const statusFilter = isDelivery ? 'delivered' : 'packed';

  const fetchOrders = async () => {
    setLoading(true);
    setError('');
    const { data, error: err } = await supabase
      .from('orders')
      .select('id, order_number, packed_at, delivered_at, customers(name, address), order_items(id)')
      .eq('status', statusFilter)
      .order(isDelivery ? 'delivered_at' : 'packed_at', { ascending: !isDelivery }); // oldest packed first, newest delivered first

    if (err) {
      setError(err.message);
      toast(err.message, 'error');
    } else {
      setOrders((data ?? []) as unknown as Order[]);
    }
    setLoading(false);
  };

  useEffect(() => {
    if (profile) {
      fetchOrders();
    }
  }, [profile]);

  const handleDispatch = async (orderId: string, orderNo: string) => {
    if (updatingId) return;
    setUpdatingId(orderId);

    const { error } = await supabase.rpc('mark_order_dispatched', {
      p_order_id: orderId,
    });

    if (error) {
      toast(error.message, 'error');
    } else {
      toast(`Order ${orderNo} dispatched for delivery`);
      setOrders(prev => prev.filter(o => o.id !== orderId));
      // Auto-set driver status to on_delivery (WorkerLayout listens for this
      // event and only updates if not already on_delivery — no duplicate writes)
      window.dispatchEvent(new Event('driver-set-on-delivery'));
    }
    setUpdatingId(null);
  };

  const filtered = orders.filter(o => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      o.order_number?.toLowerCase().includes(q) ||
      o.customers?.name?.toLowerCase().includes(q) ||
      o.customers?.address?.toLowerCase().includes(q)
    );
  });

  return (
    <div className="p-4 md:p-6 transition-colors duration-200">
      <div className="flex items-center justify-between gap-3 mb-5">
        <div>
          <h1 className="text-[20px] font-bold text-slate-800 dark:text-[#f8fafc] tracking-tight">
            {isDelivery ? 'Delivered Today' : 'Delivery Dispatch'}
          </h1>
          <p className="text-[12px] text-slate-500 mt-1 font-semibold">
            {isDelivery
              ? 'Orders successfully confirmed and delivered (newest first)'
              : 'Packed orders ready to be dispatched for delivery'}
          </p>
        </div>
        <button
          onClick={fetchOrders}
          className="p-2 rounded-xl border border-slate-200/80 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all"
          title="Refresh"
        >
          <RefreshCw size={15} />
        </button>
      </div>

      <div className="mb-5">
        <div className="flex items-center gap-2.5 bg-white dark:bg-[#131d31] rounded-xl px-3.5 py-2 border border-slate-200/80 dark:border-slate-800/80 w-full md:max-w-md focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/15 transition-all duration-200">
          <Search size={15} className="text-slate-400" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search by order no., customer, address…"
            className="flex-1 outline-none text-[16px] md:text-[13.5px] bg-transparent text-slate-800 dark:text-[#f8fafc] placeholder:text-slate-455 dark:placeholder:text-slate-500"
          />
        </div>
      </div>

      <div className="bg-white dark:bg-[#131d31] rounded-2xl border border-slate-200/80 dark:border-slate-800/80 overflow-hidden shadow-sm">
        {loading ? (
          <div className="flex items-center justify-center py-20 gap-3 text-slate-400">
            <Loader2 size={22} className="animate-spin" />
            <span className="text-[14px] font-medium">
              {isDelivery ? 'Loading delivered orders…' : 'Loading dispatch queue…'}
            </span>
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3 text-red-500">
            <AlertCircle size={24} />
            <span className="text-[14px] font-medium">{error}</span>
            <button onClick={fetchOrders} className="text-[12px] text-primary dark:text-blue-400 hover:underline font-semibold">
              Retry
            </button>
          </div>
        ) : (
          <>
            <div className="hidden md:block overflow-x-auto w-full">
              <table className="w-full text-[13px]">
                <thead>
                  <tr className="text-[11px] text-slate-500 dark:text-slate-400 border-b border-slate-200/80 dark:border-slate-800/80 bg-slate-50/60 dark:bg-slate-900/30">
                    <th className="text-left px-4 py-3 font-semibold uppercase tracking-wider">Customer</th>
                    <th className="text-left px-4 py-3 font-semibold uppercase tracking-wider">Order No.</th>
                    <th className="text-left px-4 py-3 font-semibold uppercase tracking-wider">Delivery Address</th>
                    <th className="text-left px-4 py-3 font-semibold uppercase tracking-wider">
                      {isDelivery ? 'Delivered At' : 'Packed At'}
                    </th>
                    <th className="text-right px-4 py-3 font-semibold uppercase tracking-wider">
                      {isDelivery ? 'Status' : 'Actions'}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map(o => (
                    <tr
                      key={o.id}
                      className="border-b border-slate-100 dark:border-slate-800/40 hover:bg-slate-50/50 dark:hover:bg-slate-900/30 transition-colors"
                    >
                      <td className="px-4 py-3 text-slate-655 dark:text-slate-350 font-semibold">{o.customers?.name || '—'}</td>
                      <td className="px-4 py-3 font-bold text-slate-855 dark:text-[#f8fafc]">{o.order_number}</td>
                      <td className="px-4 py-3 text-slate-500 dark:text-slate-450 font-medium max-w-[200px] truncate" title={o.customers?.address}>
                        {o.customers?.address || '—'}
                      </td>
                      <td className="px-4 py-3 text-slate-500 dark:text-slate-400 font-medium">
                        {isDelivery
                          ? (o.delivered_at ? dayjs(o.delivered_at).format('DD/MM/YYYY hh:mm A') : '—')
                          : (o.packed_at ? dayjs(o.packed_at).format('DD/MM/YYYY hh:mm A') : '—')}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {isDelivery ? (
                          <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-bold bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1 rounded-lg text-[11px] ml-auto">
                            <Check size={12} /> Delivered
                          </span>
                        ) : (
                          <button
                            onClick={() => handleDispatch(o.id, o.order_number)}
                            disabled={updatingId !== null}
                            className="bg-indigo-600 dark:bg-indigo-600 hover:bg-indigo-700 text-white px-3.5 py-1.5 rounded-lg font-bold text-[12px] transition-all flex items-center gap-1.5 ml-auto active:scale-[0.98] min-h-[44px]"
                          >
                            {updatingId === o.id ? (
                              <Loader2 size={13} className="animate-spin" />
                            ) : (
                              <Truck size={13} />
                            )}
                            Dispatch Delivery
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {filtered.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-4 py-12 text-center text-slate-455 dark:text-slate-500 font-medium">
                        {isDelivery ? 'No delivered orders today' : 'No orders ready for dispatch'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Mobile Card View */}
            <div className="block md:hidden divide-y divide-slate-100 dark:divide-slate-800/60">
              {filtered.map(o => (
                <div key={o.id} className="p-4 space-y-3 hover:bg-slate-50/40 dark:hover:bg-slate-900/20 transition-all">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-850 dark:text-[#f8fafc] text-[14.5px]">{o.customers?.name || '—'}</span>
                    {isDelivery && (
                      <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-bold bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1 rounded-lg text-[10px] ml-auto">
                        <Check size={12} /> Delivered
                      </span>
                    )}
                  </div>
                  
                  <div className="text-[13px] text-slate-655 dark:text-slate-350 font-semibold">
                    {o.order_number}
                  </div>
                  
                  {o.customers?.address && (
                    <div className="text-[12px] text-slate-500 dark:text-slate-450 line-clamp-2">
                      {o.customers.address}
                    </div>
                  )}

                  <div className="flex items-center justify-between mt-2 pt-3 border-t border-slate-100 dark:border-slate-800/40">
                    <div>
                      <div className="text-slate-400 dark:text-slate-500 text-[11px] uppercase tracking-wider mb-0.5">
                        {isDelivery ? 'Delivered At' : 'Packed At'}
                      </div>
                      <div className="text-slate-600 dark:text-slate-400 font-medium text-[12px]">
                        {isDelivery
                          ? (o.delivered_at ? dayjs(o.delivered_at).format('DD/MM/YY hh:mm A') : '—')
                          : (o.packed_at ? dayjs(o.packed_at).format('DD/MM/YY hh:mm A') : '—')}
                      </div>
                    </div>
                    
                    {!isDelivery && (
                      <button
                        onClick={() => handleDispatch(o.id, o.order_number)}
                        disabled={updatingId !== null}
                        className="bg-indigo-600 dark:bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-xl font-bold text-[13px] min-h-[44px] transition-all flex items-center gap-1.5 active:scale-[0.98]"
                      >
                        {updatingId === o.id ? (
                          <Loader2 size={13} className="animate-spin" />
                        ) : (
                          <Truck size={14} />
                        )}
                        Dispatch
                      </button>
                    )}
                  </div>
                </div>
              ))}
              {filtered.length === 0 && (
                <div className="p-8 text-center text-slate-455 dark:text-slate-500 text-[13px] font-medium">
                  {isDelivery ? 'No delivered orders today' : 'No orders ready for dispatch'}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
