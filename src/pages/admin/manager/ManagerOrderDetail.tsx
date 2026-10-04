import { useState, useEffect, useCallback } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { supabase } from '../../../lib/supabase';
import { useToast } from '../../../components/ui/Toaster';
import { ArrowLeft, CheckCircle2, Clock, Loader2, AlertCircle, FileText, XCircle, Trash2 } from 'lucide-react';
import dayjs from 'dayjs';

/* ── Types ─────────────────────────────────────────────────── */
const STATUS_COLORS: Record<string, string> = {
  created:    'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20',
  packed:     'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20',
  dispatched: 'bg-slate-500/10 text-slate-650 dark:text-slate-400 border border-slate-500/20',
  delivered:  'bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20',
  cancelled:  'bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20',
};

const TIMELINE_STEPS = [
  { key: 'created',    label: 'Created',    tsField: 'created_at',    actionHints: ['created', 'insert', 'create'] },
  { key: 'packed',     label: 'Packed',     tsField: 'packed_at',     actionHints: ['packed', 'pack'] },
  { key: 'dispatched', label: 'Dispatched', tsField: 'dispatched_at', actionHints: ['dispatched', 'dispatch'] },
  { key: 'delivered',  label: 'Delivered',  tsField: 'delivered_at',  actionHints: ['delivered', 'deliver'] },
] as const;

const STATUS_ORDER = ['created', 'packed', 'dispatched', 'delivered'];

type AuditEntry = {
  id: string;
  action: string;
  at: string;
  changed_by: string | null;
  actor_name?: string | null;
};

type OrderItem = { id: string; item_name: string; quantity: number; unit: string | null };
type Customer  = { name: string; mobile: string; address: string };
type Order = {
  id: string;
  order_number: string;
  status: string;
  created_at: string;
  packed_at: string | null;
  dispatched_at: string | null;
  delivered_at: string | null;
  customers: Customer | null;
  order_items: OrderItem[];
};

/* ── Component ─────────────────────────────────────────────── */
export function ManagerOrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const nav = useNavigate();
  const toast = useToast();

  const [order, setOrder]     = useState<Order | null>(null);
  const [audit, setAudit]     = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState('');

  const [cancelModal, setCancelModal] = useState<{ orderId: string; orderNumber: string } | null>(null);
  const [deleteModal, setDeleteModal] = useState<{ orderId: string; orderNumber: string } | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [confirmText, setConfirmText]   = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError]   = useState('');

  const fetchData = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError('');

    const [orderRes, auditRes] = await Promise.all([
      supabase
        .from('orders')
        .select('*, customers(*), order_items(id, item_name, quantity, unit)')
        .eq('id', id)
        .single(),

      supabase
        .from('audit_log')
        .select('id, action, at, changed_by')
        .eq('order_id', id)
        .order('at', { ascending: true }),
    ]);

    if (orderRes.error) {
      setError(orderRes.error.message);
    } else {
      setOrder(orderRes.data as unknown as Order);
    }

    // Audit is best-effort — missing table or columns won't block the page
    if (!auditRes.error && auditRes.data) {
      // Try to join actor name from profiles
      const entries = auditRes.data as AuditEntry[];
      const actorIds = [...new Set(entries.map(e => e.changed_by).filter(Boolean))] as string[];

      let nameMap: Record<string, string> = {};
      if (actorIds.length > 0) {
        const { data: profiles } = await supabase
          .from('profiles')
          .select('id, full_name')
          .in('id', actorIds);
        (profiles ?? []).forEach((p: any) => { nameMap[p.id] = p.full_name; });
      }

      setAudit(entries.map(e => ({ ...e, actor_name: e.changed_by ? nameMap[e.changed_by] ?? null : null })));
    }

    setLoading(false);
  }, [id]);

  useEffect(() => { fetchData(); }, [fetchData]);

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
      fetchData();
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
      setDeleteModal(null);
      setConfirmText('');
      toast('Order permanently deleted', 'success');
      nav('/orders');
    }
    setActionLoading(false);
  };

  /* ── Loading / Error ────────────────────────────────────── */
  if (loading) {
    return (
      <div className="p-6 flex items-center justify-center py-20 gap-3 text-slate-400">
        <Loader2 size={22} className="animate-spin" />
        <span className="text-[14px] font-medium">Loading order…</span>
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="p-6 flex flex-col items-center justify-center py-16 gap-3 text-red-500">
        <AlertCircle size={24} />
        <span className="text-[14px] font-medium">{error || 'Order not found'}</span>
        <button onClick={fetchData} className="text-[12px] text-primary dark:text-blue-400 hover:underline font-semibold">Retry</button>
      </div>
    );
  }

  const currentStatusIdx = STATUS_ORDER.indexOf(order.status);

  /** Match audit actors to timeline steps by action text (best-effort) */
  const actorForStep = (stepKey: string, hints: readonly string[]): string | null => {
    const match = audit.find(e => {
      const a = (e.action || '').toLowerCase();
      return hints.some(h => a.includes(h)) || a.includes(stepKey);
    });
    return match?.actor_name ?? null;
  };

  /* ── Render ─────────────────────────────────────────────── */
  return (
    <div className="p-4 md:p-6 transition-colors duration-200">
      <Link
        to="/orders"
        className="flex items-center gap-1.5 text-[13px] font-semibold text-slate-555 dark:text-slate-400 hover:text-primary dark:hover:text-blue-400 mb-4 transition-colors"
      >
        <ArrowLeft size={16} /> Back to Orders
      </Link>

      {/* ── Header card ─────────────────────────────────────── */}
      <div className="bg-white dark:bg-[#131d31] rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-6 mb-5 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-5 pb-5 border-b border-slate-100 dark:border-slate-800/50">
          <div>
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="text-[24px] font-bold text-slate-850 dark:text-[#f8fafc] tracking-tight">
                {order.customers?.name || '—'}
              </h1>
              <span className={`px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider ${STATUS_COLORS[order.status] ?? ''}`}>
                {order.status}
              </span>
            </div>
            <div className="text-[14px] font-semibold text-slate-555 dark:text-slate-400 mt-1">
              Order No.: {order.order_number}
              {order.customers?.mobile ? ` · ${order.customers.mobile}` : ''}
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {order.status !== 'delivered' && order.status !== 'cancelled' && (
              <button
                onClick={() => { setCancelModal({ orderId: order.id, orderNumber: order.order_number }); setActionError(''); setCancelReason(''); }}
                className="flex items-center gap-1.5 px-4 py-2 border border-amber-500/30 dark:border-amber-500/20 rounded-xl text-[12px] font-bold text-amber-600 dark:text-amber-400 hover:bg-amber-500/5 transition-all whitespace-nowrap min-h-[44px]"
              >
                <XCircle size={14} /> Cancel Order
              </button>
            )}
            <button
              onClick={() => { setDeleteModal({ orderId: order.id, orderNumber: order.order_number }); setActionError(''); setConfirmText(''); }}
              className="flex items-center gap-1.5 px-4 py-2 bg-red-600 hover:bg-red-750 text-white rounded-xl text-[12px] font-bold transition-all whitespace-nowrap shadow-sm min-h-[44px]"
            >
              <Trash2 size={14} /> Delete Permanently
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 text-[13px]">
          <div>
            <span className="text-slate-400 dark:text-slate-500 text-[11px] uppercase tracking-wider block mb-0.5 font-semibold">Customer</span>
            <div className="font-bold text-slate-850 dark:text-[#f8fafc]">{order.customers?.name || '—'}</div>
            {order.customers?.address && (
              <div className="text-slate-500 dark:text-slate-400 text-[12px] mt-0.5">{order.customers.address}</div>
            )}
          </div>
          <div>
            <span className="text-slate-400 dark:text-slate-500 text-[11px] uppercase tracking-wider block mb-0.5 font-semibold">Created</span>
            <div className="font-bold text-slate-850 dark:text-[#f8fafc]">{dayjs(order.created_at).format('DD/MM/YYYY hh:mm A')}</div>
          </div>
          <div>
            <span className="text-slate-400 dark:text-slate-500 text-[11px] uppercase tracking-wider block mb-0.5 font-semibold">Items</span>
            <div className="font-bold text-slate-850 dark:text-[#f8fafc]">{order.order_items.length}</div>
          </div>
        </div>
      </div>

      {/* ── Timeline ─────────────────────────────────────────── */}
      <div className="bg-white dark:bg-[#131d31] rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-6 mb-5 shadow-sm">
        <h2 className="text-[16px] font-bold text-slate-850 dark:text-[#f8fafc] tracking-tight mb-6">Order Timeline</h2>
        <div className="relative flex items-start">
          <div className="absolute top-4 left-4 right-4 h-[2px] bg-slate-200 dark:bg-slate-800" />
          <div
            className="absolute top-4 left-4 h-[2px] bg-emerald-500 transition-all duration-500"
            style={{ width: currentStatusIdx > 0 ? `${(currentStatusIdx / (TIMELINE_STEPS.length - 1)) * 100}%` : '0%' }}
          />
          {TIMELINE_STEPS.map((step, idx) => {
            const ts = order[step.tsField as keyof Order] as string | null;
            const isDone = ts !== null || (order.status !== 'cancelled' && currentStatusIdx > idx);
            const actor = actorForStep(step.key, step.actionHints);
            return (
              <div key={step.key} className="flex-1 flex flex-col items-center relative z-10">
                <div className={`w-8 h-8 rounded-full flex items-center justify-center border-2 transition-all duration-300 ${
                  isDone
                    ? 'bg-emerald-500 border-emerald-500 text-white shadow-md shadow-emerald-500/20'
                    : order.status === step.key
                    ? 'bg-primary border-primary text-white shadow-md shadow-primary/20'
                    : 'bg-white dark:bg-[#131d31] border-slate-200 dark:border-slate-700 text-slate-400'
                }`}>
                  {isDone ? <CheckCircle2 size={14} /> : <Clock size={13} />}
                </div>
                <div className="mt-2.5 text-center px-1">
                  <div className={`text-[11px] font-bold uppercase tracking-wide ${isDone || order.status === step.key ? 'text-slate-800 dark:text-[#f8fafc]' : 'text-slate-400 dark:text-slate-500'}`}>
                    {step.label}
                  </div>
                  {ts ? (
                    <div className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">{dayjs(ts).format('DD/MM hh:mm A')}</div>
                  ) : (
                    <div className="text-[10px] text-slate-300 dark:text-slate-600 mt-0.5">—</div>
                  )}
                  {actor && (
                    <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 font-medium truncate max-w-[90px]" title={actor}>
                      {actor}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ── Items table ───────────────────────────────────────── */}
      <div className="bg-white dark:bg-[#131d31] rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-6 mb-5 shadow-sm">
        <h2 className="text-[16px] font-bold text-slate-850 dark:text-[#f8fafc] tracking-tight mb-4">
          Items <span className="text-slate-400 dark:text-slate-500 font-medium text-[14px] ml-1">({order.order_items.length})</span>
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead>
              <tr className="text-[11px] text-slate-500 dark:text-slate-400 border-b border-slate-200/80 dark:border-slate-800/80 bg-slate-50/60 dark:bg-slate-900/30">
                <th className="text-left px-4 py-2.5 font-bold uppercase tracking-wider">Item</th>
                <th className="text-left px-4 py-2.5 font-bold uppercase tracking-wider">Qty</th>
                <th className="text-left px-4 py-2.5 font-bold uppercase tracking-wider">Unit</th>
              </tr>
            </thead>
            <tbody>
              {order.order_items.map(oi => (
                <tr key={oi.id} className="border-b border-slate-100 dark:border-slate-800/40 hover:bg-slate-50/30 dark:hover:bg-slate-900/10 transition-colors font-medium">
                  <td className="px-4 py-3 font-bold text-slate-850 dark:text-[#f8fafc]">{oi.item_name}</td>
                  <td className="px-4 py-3 font-semibold text-slate-600 dark:text-slate-350">{oi.quantity}</td>
                  <td className="px-4 py-3 text-slate-500 dark:text-slate-400">{oi.unit || '—'}</td>
                </tr>
              ))}
              {order.order_items.length === 0 && (
                <tr><td colSpan={3} className="px-4 py-8 text-center text-slate-400 font-medium">No items</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── Audit trail for this order ─────────────────────────── */}
      {audit.length > 0 && (
        <div className="bg-white dark:bg-[#131d31] rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-6 shadow-sm">
          <h2 className="text-[16px] font-bold text-slate-850 dark:text-[#f8fafc] tracking-tight mb-4">Activity Log</h2>
          <div className="space-y-3">
            {audit.map((e, idx) => (
              <div key={e.id ?? idx} className="flex items-start gap-3 text-[12.5px]">
                <div className="w-2 h-2 rounded-full bg-primary mt-1.5 flex-shrink-0" />
                <div className="flex-1 min-w-0">
                  <span className="font-semibold text-slate-700 dark:text-slate-300 capitalize">{e.action}</span>
                  {e.actor_name && (
                    <span className="text-slate-500 dark:text-slate-400"> by <span className="font-bold text-slate-700 dark:text-slate-300">{e.actor_name}</span></span>
                  )}
                </div>
                <div className="text-[11px] text-slate-400 dark:text-slate-500 whitespace-nowrap font-medium flex-shrink-0">
                  {dayjs(e.at).format('DD/MM hh:mm A')}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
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
