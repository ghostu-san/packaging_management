import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { useToast } from '../../components/ui/Toaster';
import { useAuth } from '../../context/AuthContext';
import { Search, Loader2, AlertCircle, RefreshCw } from 'lucide-react';
import dayjs from 'dayjs';

type Order = {
  id: string;
  order_number: string;
  created_at: string;
  dispatched_at: string | null;
  customers: { name: string } | null;
  order_items: { id: string }[];
};

export function PackingQueuePage() {
  const nav = useNavigate();
  const toast = useToast();
  const { profile } = useAuth();

  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

  const isDelivery = profile?.role === 'delivery';
  const statusFilter = isDelivery ? 'dispatched' : 'created';
  const basePath = isDelivery ? '/delivery/queue' : '/packing';

  const fetchQueue = async () => {
    setLoading(true);
    setError('');
    const { data, error: err } = await supabase
      .from('orders')
      .select('id, order_number, created_at, dispatched_at, customers(name), order_items(id)')
      .eq('status', statusFilter)
      .order(isDelivery ? 'dispatched_at' : 'created_at', { ascending: true }); // oldest first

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
      fetchQueue();
    }
  }, [profile]);

  const filtered = orders.filter(o => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      o.order_number?.toLowerCase().includes(q) ||
      o.customers?.name?.toLowerCase().includes(q)
    );
  });

  return (
    <div className="p-4 md:p-6 transition-colors duration-200">
      <div className="flex items-center justify-between gap-3 mb-5">
        <div>
          <h1 className="text-[20px] font-bold text-slate-800 dark:text-[#f8fafc] tracking-tight">
            {isDelivery ? 'Delivery Queue' : 'Packing Queue'}
          </h1>
          <p className="text-[12px] text-slate-500 mt-1 font-semibold">
            {isDelivery
              ? 'Dispatched orders waiting for delivery confirmation (oldest first)'
              : 'Orders waiting to be packed (oldest first)'}
          </p>
        </div>
        <button
          onClick={fetchQueue}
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
            placeholder="Search by order no. or customer name…"
            className="flex-1 outline-none text-[16px] md:text-[13.5px] bg-transparent text-slate-800 dark:text-[#f8fafc] placeholder:text-slate-455 dark:placeholder:text-slate-500"
          />
        </div>
      </div>

      <div className="bg-white dark:bg-[#131d31] rounded-2xl border border-slate-200/80 dark:border-slate-800/80 overflow-hidden shadow-sm">
        {loading ? (
          <div className="flex items-center justify-center py-20 gap-3 text-slate-400">
            <Loader2 size={22} className="animate-spin" />
            <span className="text-[14px] font-medium">
              {isDelivery ? 'Loading delivery queue…' : 'Loading packing queue…'}
            </span>
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3 text-red-500">
            <AlertCircle size={24} />
            <span className="text-[14px] font-medium">{error}</span>
            <button onClick={fetchQueue} className="text-[12px] text-primary dark:text-blue-400 hover:underline font-semibold">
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
                    <th className="text-left px-4 py-3 font-semibold uppercase tracking-wider">
                      {isDelivery ? 'Dispatched At' : 'Waiting Since'}
                    </th>
                    <th className="text-left px-4 py-3 font-semibold uppercase tracking-wider">Items Count</th>
                    <th className="text-right px-4 py-3 font-semibold uppercase tracking-wider">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map(o => (
                    <tr
                      key={o.id}
                      onClick={() => nav(`${basePath}/${o.id}`)}
                      className="border-b border-slate-100 dark:border-slate-800/40 hover:bg-slate-50/50 dark:hover:bg-slate-900/30 transition-colors cursor-pointer"
                    >
                      <td className="px-4 py-3 text-slate-655 dark:text-slate-350 font-semibold">{o.customers?.name || '—'}</td>
                      <td className="px-4 py-3 font-bold text-slate-855 dark:text-[#f8fafc]">{o.order_number}</td>
                      <td className="px-4 py-3 text-slate-500 dark:text-slate-400 font-medium">
                        {isDelivery
                          ? (o.dispatched_at ? dayjs(o.dispatched_at).format('DD/MM/YYYY hh:mm A') : '—')
                          : dayjs(o.created_at).format('DD/MM/YYYY hh:mm A')}
                      </td>
                      <td className="px-4 py-3 text-slate-500 dark:text-slate-400 font-medium">{o.order_items?.length ?? 0}</td>
                      <td className="px-4 py-3 text-right">
                        <button
                          onClick={e => {
                            e.stopPropagation();
                            nav(`${basePath}/${o.id}`);
                          }}
                          className="bg-primary text-white hover:bg-primary-hover px-4 py-1.5 rounded-lg font-bold text-[12px] transition-all min-h-[44px]"
                        >
                          {isDelivery ? 'Confirm Delivery' : 'Pack Order'}
                        </button>
                      </td>
                    </tr>
                  ))}
                  {filtered.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-4 py-12 text-center text-slate-455 dark:text-slate-500 font-medium">
                        No orders waiting in queue
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Mobile Card View */}
            <div className="block md:hidden divide-y divide-slate-100 dark:divide-slate-800/60">
              {filtered.map(o => (
                <div
                  key={o.id}
                  onClick={() => nav(`${basePath}/${o.id}`)}
                  className="p-4 space-y-3 hover:bg-slate-50/40 dark:hover:bg-slate-900/20 transition-all cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-850 dark:text-[#f8fafc] text-[14.5px]">{o.customers?.name || '—'}</span>
                    <span className="text-[11.5px] font-semibold bg-primary/10 text-primary dark:bg-blue-400/10 dark:text-blue-400 px-2 py-0.5 rounded-full border border-primary/10 dark:border-blue-400/15">
                      {o.order_items?.length ?? 0} items
                    </span>
                  </div>
                  
                  <div className="text-[13px] text-slate-655 dark:text-slate-350 font-semibold mb-2">
                    {o.order_number}
                  </div>

                  <div className="flex items-center justify-between mt-2 pt-3 border-t border-slate-100 dark:border-slate-800/40">
                    <div>
                      <div className="text-slate-400 dark:text-slate-500 text-[11px] uppercase tracking-wider mb-0.5">
                        {isDelivery ? 'Dispatched At' : 'Waiting Since'}
                      </div>
                      <div className="text-slate-600 dark:text-slate-400 font-medium text-[12px]">
                        {isDelivery
                          ? (o.dispatched_at ? dayjs(o.dispatched_at).format('DD/MM/YY hh:mm A') : '—')
                          : dayjs(o.created_at).format('DD/MM/YY hh:mm A')}
                      </div>
                    </div>
                    
                    <button
                      onClick={e => {
                        e.stopPropagation();
                        nav(`${basePath}/${o.id}`);
                      }}
                      className="bg-primary text-white hover:bg-primary-hover px-4 py-2 rounded-xl font-bold text-[13px] min-h-[44px] transition-all"
                    >
                      {isDelivery ? 'Confirm Delivery' : 'Pack Order'}
                    </button>
                  </div>
                </div>
              ))}
              {filtered.length === 0 && (
                <div className="p-8 text-center text-slate-455 dark:text-slate-500 text-[13px] font-medium">
                  No orders waiting in queue
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
