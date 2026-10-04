import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../../../lib/supabase';
import { useAuth } from '../../../context/AuthContext';
import { useToast } from '../../../components/ui/Toaster';
import { Plus, Search, Loader2, AlertCircle, RefreshCw, XCircle, Trash2 } from 'lucide-react';
import dayjs from 'dayjs';

const STATUS_COLORS: Record<string, string> = {
  created:    'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20',
  packed:     'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20',
  dispatched: 'bg-slate-500/10 text-slate-650 dark:text-slate-450 border border-slate-500/20',
  delivered:  'bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20',
  cancelled:  'bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20',
};

const TABS = ['all', 'created', 'packed', 'dispatched', 'delivered', 'cancelled'] as const;

type Order = {
  id: string;
  order_number: string;
  status: string;
  created_at: string;
  customers: { name: string } | null;
  order_items: { id: string }[];
};

export function OrderListPage() {
  const { profile } = useAuth();
  const nav = useNavigate();
  const toast = useToast();

  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<string>('all');

  const [cancelModal, setCancelModal] = useState<{ orderId: string; orderNumber: string } | null>(null);
  const [deleteModal, setDeleteModal] = useState<{ orderId: string; orderNumber: string } | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [confirmText, setConfirmText]   = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError]   = useState('');

  const isManager = profile?.role === 'manager';

  const fetchOrders = async () => {
    setLoading(true);
    setError('');
    const { data, error: err } = await supabase
      .from('orders')
      .select('id, order_number, status, created_at, customers(name), order_items(id)')
      .order('created_at', { ascending: false });

    if (err) {
      setError(err.message);
      toast(err.message, 'error');
    } else {
      setOrders((data ?? []) as unknown as Order[]);
    }
    setLoading(false);
  };

  useEffect(() => { fetchOrders(); }, []);

  const handleCancel = async () => {
    if (!cancelModal) return;
    setActionLoading(true);
    setActionError('');
    const { error } = await supabase.rpc('cancel_order', {
      p_order_id: cancelModal.orderId,
      p_reason:   cancelReason || null,
    });
    if (error) {
      setActionError(error.message);
    } else {
      setCancelModal(null);
      setCancelReason('');
      toast('Order cancelled', 'success');
      fetchOrders();
    }
    setActionLoading(false);
  };

  const handleDelete = async () => {
    if (!deleteModal) return;
    setActionLoading(true);
    setActionError('');
    const { error } = await supabase.rpc('delete_order_permanently', {
      p_order_id: deleteModal.orderId,
    });
    if (error) {
      setActionError(error.message);
    } else {
      setOrders(prev => prev.filter(o => o.id !== deleteModal.orderId));
      setDeleteModal(null);
      setConfirmText('');
      toast('Order permanently deleted', 'success');
    }
    setActionLoading(false);
  };

  const filtered = orders.filter(o => {
    if (tab !== 'all' && o.status !== tab) return false;
    if (search) {
      const q = search.toLowerCase();
      return (
        o.order_number?.toLowerCase().includes(q) ||
        o.customers?.name?.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="p-4 md:p-6 transition-colors duration-200">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
        <h1 className="text-[20px] font-bold text-slate-800 dark:text-[#f8fafc] tracking-tight">Orders</h1>
        <div className="flex items-center gap-2">
          <button
            onClick={fetchOrders}
            className="p-2 rounded-xl border border-slate-200/80 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all"
            title="Refresh"
          >
            <RefreshCw size={15} />
          </button>
          {!isManager && (
            <Link
              to="/orders/new"
              className="flex items-center justify-center gap-2 px-4 py-2.5 bg-primary text-white text-[13px] rounded-xl hover:bg-primary-hover active:scale-[0.98] transition-all font-semibold min-h-[44px] shadow-md shadow-primary/10"
            >
              <Plus size={16} /> New Order
            </Link>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row md:items-center gap-3.5 mb-5">
        <div className="flex items-center gap-2.5 bg-white dark:bg-[#131d31] rounded-xl px-3.5 py-2 border border-slate-200/80 dark:border-slate-800/80 w-full md:max-w-md focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/15 transition-all duration-200">
          <Search size={15} className="text-slate-400" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search by order no. or customer…"
            className="flex-1 outline-none text-[16px] md:text-[14px] bg-transparent text-slate-800 dark:text-[#f8fafc] placeholder:text-slate-450 dark:placeholder:text-slate-500"
          />
        </div>
        <div className="flex flex-wrap gap-1 bg-white dark:bg-[#131d31] rounded-xl border border-slate-200/80 dark:border-slate-800/80 p-1">
          {TABS.map(t => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-3 py-1.5 rounded-lg text-[12px] font-bold capitalize transition-all duration-150 min-h-[44px] ${
                tab === t
                  ? 'bg-primary text-white shadow-sm shadow-primary/10'
                  : 'text-slate-450 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-900/40'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white dark:bg-[#131d31] rounded-2xl border border-slate-200/80 dark:border-slate-800/80 overflow-hidden shadow-sm">
        {loading ? (
          <div className="flex items-center justify-center py-20 gap-3 text-slate-400">
            <Loader2 size={22} className="animate-spin" />
            <span className="text-[14px] font-medium">Loading orders…</span>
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
            {/* Desktop */}
            <div className="hidden md:block overflow-x-auto w-full">
              <table className="w-full text-[13px]">
                <thead>
                  <tr className="text-[11px] text-slate-500 dark:text-slate-400 border-b border-slate-200/80 dark:border-slate-800/80 bg-slate-50/60 dark:bg-slate-900/30">
                    <th className="text-left px-4 py-3 font-semibold uppercase tracking-wider">Customer</th>
                    <th className="text-left px-4 py-3 font-semibold uppercase tracking-wider">Order No.</th>
                    <th className="text-left px-4 py-3 font-semibold uppercase tracking-wider">Created</th>
                    <th className="text-left px-4 py-3 font-semibold uppercase tracking-wider">Items</th>
                    <th className="text-left px-4 py-3 font-semibold uppercase tracking-wider">Status</th>
                    <th className="text-right px-4 py-3 font-semibold uppercase tracking-wider">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map(o => (
                    <tr
                      key={o.id}
                      onClick={() => nav(`/orders/${o.id}`)}
                      className="border-b border-slate-100 dark:border-slate-800/40 hover:bg-slate-50/50 dark:hover:bg-slate-900/30 transition-colors cursor-pointer"
                    >
                      <td className="px-4 py-3 text-slate-650 dark:text-slate-350 font-semibold">{o.customers?.name || '—'}</td>
                      <td className="px-4 py-3 font-bold text-slate-850 dark:text-[#f8fafc]">{o.order_number}</td>
                      <td className="px-4 py-3 text-slate-500 dark:text-slate-400 font-medium">{dayjs(o.created_at).format('DD/MM/YYYY')}</td>
                      <td className="px-4 py-3 text-slate-500 dark:text-slate-400 font-medium">{o.order_items?.length ?? 0}</td>
                      <td className="px-4 py-3">
                        <span className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold uppercase tracking-wider ${STATUS_COLORS[o.status] ?? ''}`}>
                          {o.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right" onClick={e => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-2">
                          <Link
                            to={`/orders/${o.id}`}
                            className="text-primary dark:text-blue-400 hover:underline font-bold text-[12px]"
                          >
                            View
                          </Link>
                          {isManager && o.status !== 'delivered' && o.status !== 'cancelled' && (
                            <button
                              onClick={() => { setCancelModal({ orderId: o.id, orderNumber: o.order_number }); setActionError(''); setCancelReason(''); }}
                              className="text-amber-600 dark:text-amber-400 hover:underline font-bold text-[12px]"
                            >
                              Cancel
                            </button>
                          )}
                          {isManager && (
                            <button
                              onClick={() => { setDeleteModal({ orderId: o.id, orderNumber: o.order_number }); setActionError(''); setConfirmText(''); }}
                              className="text-red-600 dark:text-red-400 hover:underline font-bold text-[12px]"
                            >
                              Delete
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filtered.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-12 text-center text-slate-455 dark:text-slate-500 font-medium">
                        No orders found
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Mobile */}
            <div className="block md:hidden divide-y divide-slate-100 dark:divide-slate-800/60">
              {filtered.map(o => (
                <div
                  key={o.id}
                  onClick={() => nav(`/orders/${o.id}`)}
                  className="p-4 space-y-3 hover:bg-slate-50/40 dark:hover:bg-slate-900/20 cursor-pointer transition-all duration-150"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-bold text-slate-850 dark:text-[#f8fafc] text-[14.5px] break-words line-clamp-2">{o.customers?.name || '—'}</span>
                    <span className={`px-2.5 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider ${STATUS_COLORS[o.status] ?? ''}`}>
                      {o.status}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-y-2.5 text-[12.5px] font-medium text-slate-655 dark:text-slate-350">
                    <div>
                      <div className="text-slate-405 dark:text-slate-500 text-[11px] uppercase tracking-wider">Order No.</div>
                      <div className="font-bold text-slate-800 dark:text-[#f8fafc] mt-0.5">{o.order_number}</div>
                    </div>
                    <div>
                      <div className="text-slate-405 dark:text-slate-500 text-[11px] uppercase tracking-wider">Created</div>
                      <div className="mt-0.5">{dayjs(o.created_at).format('DD/MM/YYYY')}</div>
                    </div>
                    <div>
                      <div className="text-slate-450 dark:text-slate-500 text-[11px] uppercase tracking-wider">Items</div>
                      <div className="mt-0.5">{o.order_items?.length ?? 0}</div>
                    </div>
                  </div>
                  {isManager && (
                    <div className="flex gap-2 pt-1" onClick={e => e.stopPropagation()}>
                      {o.status !== 'delivered' && o.status !== 'cancelled' && (
                        <button
                          onClick={() => { setCancelModal({ orderId: o.id, orderNumber: o.order_number }); setActionError(''); setCancelReason(''); }}
                          className="flex-1 py-1.5 rounded-lg border border-amber-500/30 text-amber-600 dark:text-amber-400 text-[12px] font-bold hover:bg-amber-500/5 transition-all min-h-[44px]"
                        >
                          Cancel
                        </button>
                      )}
                      <button
                        onClick={() => { setDeleteModal({ orderId: o.id, orderNumber: o.order_number }); setActionError(''); setConfirmText(''); }}
                        className="flex-1 py-1.5 rounded-lg border border-red-500/30 text-red-600 dark:text-red-400 text-[12px] font-bold hover:bg-red-500/5 transition-all min-h-[44px]"
                      >
                        Delete
                      </button>
                    </div>
                  )}
                </div>
              ))}
              {filtered.length === 0 && (
                <div className="p-8 text-center text-slate-455 dark:text-slate-500 font-medium">No orders found</div>
              )}
            </div>
          </>
        )}
      </div>

      {/* ── Cancel Modal ─────────────────────────────────────── */}
      {cancelModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-[#131d31] rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-md p-6">
            <div className="flex items-center gap-2 mb-1">
              <XCircle size={16} className="text-amber-500" />
              <h2 className="text-[16px] font-bold text-slate-850 dark:text-[#f8fafc]">Cancel Order</h2>
            </div>
            <p className="text-[13px] text-slate-500 dark:text-slate-400 mb-4">
              Cancel <span className="font-bold text-slate-700 dark:text-slate-300">{cancelModal.orderNumber}</span>? You may optionally provide a reason.
            </p>
            <textarea
              value={cancelReason}
              onChange={e => setCancelReason(e.target.value)}
              placeholder="Reason (optional)…"
              rows={3}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/40 px-3 py-2.5 text-[16px] md:text-[14px] text-slate-800 dark:text-[#f8fafc] placeholder:text-slate-400 outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/15 transition-all resize-none mb-3"
            />
            {actionError && (
              <p className="text-[12px] text-red-600 dark:text-red-400 mb-3 font-medium">{actionError}</p>
            )}
            <div className="flex gap-2 justify-end">
              <button
                onClick={() => { setCancelModal(null); setCancelReason(''); setActionError(''); }}
                disabled={actionLoading}
                className="px-4 py-2 rounded-xl text-[13px] font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all disabled:opacity-50 min-h-[44px]"
              >
                Dismiss
              </button>
              <button
                onClick={handleCancel}
                disabled={actionLoading}
                className="px-4 py-2 rounded-xl text-[13px] font-bold bg-amber-500 hover:bg-amber-600 text-white transition-all disabled:opacity-50 flex items-center gap-2 min-h-[44px]"
              >
                {actionLoading && <Loader2 size={13} className="animate-spin" />}
                Cancel Order
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Delete Modal ─────────────────────────────────────── */}
      {deleteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-[#131d31] rounded-2xl border border-red-200 dark:border-red-900/50 shadow-2xl w-full max-w-md p-6">
            <div className="flex items-center gap-2 mb-1">
              <Trash2 size={16} className="text-red-600 dark:text-red-400" />
              <h2 className="text-[16px] font-bold text-red-600 dark:text-red-400">Delete Permanently</h2>
            </div>
            <p className="text-[13px] text-slate-500 dark:text-slate-400 mb-4">
              This <span className="font-bold text-red-600 dark:text-red-400">cannot be undone</span>. Type the order number to confirm:
            </p>
            <input
              value={confirmText}
              onChange={e => setConfirmText(e.target.value)}
              placeholder={deleteModal.orderNumber}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/40 px-3 py-2.5 text-[16px] md:text-[14px] text-slate-800 dark:text-[#f8fafc] placeholder:text-slate-400 outline-none focus:border-red-500 focus:ring-2 focus:ring-red-500/15 transition-all mb-3"
            />
            {actionError && (
              <p className="text-[12px] text-red-600 dark:text-red-400 mb-3 font-medium">{actionError}</p>
            )}
            <div className="flex gap-2 justify-end">
              <button
                onClick={() => { setDeleteModal(null); setConfirmText(''); setActionError(''); }}
                disabled={actionLoading}
                className="px-4 py-2 rounded-xl text-[13px] font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all disabled:opacity-50 min-h-[44px]"
              >
                Dismiss
              </button>
              <button
                onClick={handleDelete}
                disabled={actionLoading || confirmText !== deleteModal.orderNumber}
                className="px-4 py-2 rounded-xl text-[13px] font-bold bg-red-600 hover:bg-red-700 text-white transition-all disabled:opacity-50 flex items-center gap-2 min-h-[44px]"
              >
                {actionLoading && <Loader2 size={13} className="animate-spin" />}
                Delete Permanently
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
