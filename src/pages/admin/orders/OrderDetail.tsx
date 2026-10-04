import { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import { supabase } from '../../../lib/supabase';
import { useAuth } from '../../../context/AuthContext';
import { useToast } from '../../../components/ui/Toaster';
import { ArrowLeft, Printer, CheckCircle2, Clock, Loader2, AlertCircle, Plus, Trash2, Edit2, Save, X } from 'lucide-react';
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
  { key: 'created',    label: 'Created',    tsField: 'created_at'    },
  { key: 'packed',     label: 'Packed',     tsField: 'packed_at'     },
  { key: 'dispatched', label: 'Dispatched', tsField: 'dispatched_at' },
  { key: 'delivered',  label: 'Delivered',  tsField: 'delivered_at'  },
] as const;

const STATUS_ORDER = ['created', 'packed', 'dispatched', 'delivered'];

type OrderItem = { id: string; item_name: string; quantity: number; unit: string | null };
type CatalogItem = { id: string; item_name: string; gst_rate: number | null };
type EditLineItem = { tempId: string; item_name: string; quantity: string; unit: string; gst_rate?: number | null };
type Customer  = { id: string; name: string; mobile: string; address: string };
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
export function OrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { profile } = useAuth();

  const toast = useToast();

  const [order, setOrder]   = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError]   = useState('');

  const isManager = profile?.role === 'manager';

  /* ── Catalog (for autocomplete) ─────────────────────────── */
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  useEffect(() => {
    supabase
      .from('item_catalog')
      .select('id, item_name, gst_rate')
      .eq('is_active', true)
      .order('item_name')
      .then(({ data }) => { if (data) setCatalog(data as CatalogItem[]); });
  }, []);

  /* ── Edit State ───────────────────────────────────────────── */
  const [isEditing, setIsEditing] = useState(false);
  const [editItems, setEditItems] = useState<EditLineItem[]>([]);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [openComboId, setOpenComboId] = useState<string | null>(null);
  const comboRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const fetchOrder = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError('');
    const { data, error: err } = await supabase
      .from('orders')
      .select('*, customers(*), order_items(id, item_name, quantity, unit)')
      .eq('id', id)
      .single();

    if (err) {
      setError(err.message);
    } else {
      setOrder(data as unknown as Order);
    }
    setLoading(false);
  }, [id]);

  useEffect(() => { fetchOrder(); }, [fetchOrder]);

  const startEditing = () => {
    if (!order) return;
    setEditItems(
      order.order_items.map(oi => ({
        tempId: crypto.randomUUID(),
        item_name: oi.item_name,
        quantity: String(oi.quantity),
        unit: oi.unit || '',
        gst_rate: null
      }))
    );
    setSaveError('');
    setIsEditing(true);
  };

  const cancelEditing = () => {
    setIsEditing(false);
    setSaveError('');
  };

  const addEditLine = () => {
    setEditItems(prev => [
      ...prev,
      { tempId: crypto.randomUUID(), item_name: '', quantity: '', unit: '', gst_rate: null }
    ]);
  };

  const updateEditLine = (tempId: string, field: keyof EditLineItem, val: string) => {
    setEditItems(prev => prev.map(l => (l.tempId === tempId ? { ...l, [field]: val } : l)));
  };

  const removeEditLine = (tempId: string) => {
    setEditItems(prev => prev.filter(l => l.tempId !== tempId));
  };

  const pickCatalogItem = useCallback((lineId: string, item: CatalogItem) => {
    setEditItems(prev =>
      prev.map(l =>
        l.tempId === lineId
          ? { ...l, item_name: item.item_name, gst_rate: item.gst_rate ?? null }
          : l
      )
    );
    setOpenComboId(null);
  }, []);

  const catalogSuggestions = useCallback(
    (query: string) => {
      const q = query.trim().toLowerCase();
      if (q.length === 0) {
        return catalog;
      }
      const queryParts = q.split(/\s+/);
      return catalog.filter(c => {
        const itemName = c.item_name.toLowerCase();
        return queryParts.every(part => itemName.includes(part));
      });
    },
    [catalog]
  );

  const saveOrderChanges = async () => {
    if (!order || saving) return;
    
    // validate
    const validLines = editItems.filter(l => l.item_name.trim() && Number(l.quantity) > 0);
    if (validLines.length === 0) {
      setSaveError('Please add at least one valid item with quantity greater than 0.');
      return;
    }

    setSaving(true);
    setSaveError('');

    try {
      const { error: rpcError } = await supabase.rpc('update_order_items', {
        p_order_id: order.id,
        p_items: validLines.map(l => ({
          item_name: l.item_name.trim(),
          quantity: Number(l.quantity),
          unit: l.unit.trim() || null
        }))
      });

      if (rpcError) throw rpcError;

      // success!
      toast('Order updated successfully');
      setIsEditing(false);
      await fetchOrder();
    } catch (err: any) {
      setSaveError(err.message || 'Failed to update order');
    } finally {
      setSaving(false);
    }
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
        <button onClick={fetchOrder} className="text-[12px] text-primary dark:text-blue-400 hover:underline font-semibold">
          Retry
        </button>
      </div>
    );
  }

  const currentStatusIdx = STATUS_ORDER.indexOf(order.status);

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
          <Link
            to={`/orders/${id}/challan`}
            className="flex items-center gap-1.5 px-4 py-2 border border-slate-200/80 dark:border-slate-800 rounded-xl text-[12px] font-bold text-slate-650 dark:text-slate-350 hover:bg-slate-50 dark:hover:bg-slate-900/40 transition-all whitespace-nowrap"
          >
            <Printer size={14} /> Print Challan
          </Link>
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
          {/* connector line */}
          <div className="absolute top-4 left-4 right-4 h-[2px] bg-slate-200 dark:bg-slate-800" />
          <div
            className="absolute top-4 left-4 h-[2px] bg-emerald-500 transition-all duration-500"
            style={{ width: currentStatusIdx > 0 ? `${(currentStatusIdx / (TIMELINE_STEPS.length - 1)) * 100}%` : '0%' }}
          />

          {TIMELINE_STEPS.map((step, idx) => {
            const ts = order[step.tsField as keyof Order] as string | null;
            const isDone = ts !== null || (order.status !== 'cancelled' && currentStatusIdx > idx);
            const isCurrent = order.status === step.key;
            return (
              <div key={step.key} className="flex-1 flex flex-col items-center relative z-10">
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center border-2 transition-all duration-300 ${
                    isDone
                      ? 'bg-emerald-500 border-emerald-500 text-white shadow-md shadow-emerald-500/20'
                      : isCurrent
                      ? 'bg-primary border-primary text-white shadow-md shadow-primary/20'
                      : 'bg-white dark:bg-[#131d31] border-slate-200 dark:border-slate-700 text-slate-400'
                  }`}
                >
                  {isDone ? <CheckCircle2 size={14} /> : <Clock size={13} />}
                </div>
                <div className="mt-2.5 text-center px-1">
                  <div
                    className={`text-[11px] font-bold uppercase tracking-wide ${
                      isDone || isCurrent ? 'text-slate-800 dark:text-[#f8fafc]' : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {step.label}
                  </div>
                  {ts ? (
                    <div className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">
                      {dayjs(ts).format('DD/MM hh:mm A')}
                    </div>
                  ) : (
                    <div className="text-[10px] text-slate-300 dark:text-slate-600 mt-0.5">—</div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ── Items ─────────────────────────────────────────────── */}
      <div className="bg-white dark:bg-[#131d31] rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-100 dark:border-slate-800/40">
          <h2 className="text-[16px] font-bold text-slate-850 dark:text-[#f8fafc] tracking-tight">
            Items
            <span className="text-slate-400 dark:text-slate-500 font-medium text-[14px] ml-2">
              ({isEditing ? editItems.length : order.order_items.length})
            </span>
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            {!isManager && order.status === 'created' && !isEditing && (
              <button
                onClick={startEditing}
                className="flex items-center justify-center gap-1.5 px-3 py-1.5 bg-primary/10 hover:bg-primary/20 text-primary dark:text-blue-400 rounded-lg text-[12px] font-bold transition-all w-full sm:w-auto"
              >
                <Edit2 size={13} /> Edit Items
              </button>
            )}
            {isEditing && (
              <>
                <button
                  onClick={cancelEditing}
                  disabled={saving}
                  className="flex items-center justify-center gap-1 px-3 py-1.5 border border-slate-200 dark:border-slate-800 rounded-lg text-[12px] font-semibold text-slate-650 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-900/40 transition-all disabled:opacity-50 flex-1 sm:flex-none"
                >
                  <X size={13} /> Cancel
                </button>
                <button
                  onClick={saveOrderChanges}
                  disabled={saving}
                  className="flex items-center justify-center gap-1 px-3 py-1.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-lg text-[12px] font-bold transition-all disabled:opacity-50 shadow-sm flex-1 sm:flex-none"
                >
                  {saving ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />} Save Changes
                </button>
              </>
            )}
            {order.status !== 'created' && (
              <span className="text-[11px] bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 rounded-lg px-2.5 py-1 font-semibold">
                Locked
              </span>
            )}
          </div>
        </div>

        {saveError && (
          <div className="mb-4 bg-red-50 dark:bg-red-950/20 border border-red-205 dark:border-red-800/40 rounded-xl px-4 py-2.5 text-[12.5px] text-red-600 dark:text-red-400 font-medium">
            {saveError}
          </div>
        )}

        {isEditing ? (
          <div className="space-y-4">
            <div className="space-y-3">
              {editItems.map((l, idx) => (
                <div
                  key={l.tempId}
                  className="bg-slate-50/50 dark:bg-[#0d1321]/40 rounded-xl p-4 border border-slate-200/60 dark:border-slate-800/50"
                >
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-[11px] font-bold text-slate-450 dark:text-slate-500 uppercase tracking-wider">
                      Item {idx + 1}
                    </span>
                    {editItems.length > 1 && (
                      <button
                        onClick={() => removeEditLine(l.tempId)}
                        className="p-1 text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/20 rounded-lg transition-colors"
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {/* ── Item Name combobox ───────────────────────── */}
                    <div
                      className="sm:col-span-1 relative"
                      ref={el => { comboRefs.current[l.tempId] = el; }}
                    >
                      <label className="text-[11px] font-bold text-slate-450 dark:text-slate-500 uppercase tracking-wide block mb-1">
                        Item Name *
                      </label>
                      <input
                        value={l.item_name}
                        onChange={e => {
                          updateEditLine(l.tempId, 'item_name', e.target.value);
                          setEditItems(prev =>
                            prev.map(li =>
                              li.tempId === l.tempId ? { ...li, gst_rate: null } : li
                            )
                          );
                          setOpenComboId(l.tempId);
                        }}
                        onFocus={() => setOpenComboId(l.tempId)}
                        onBlur={() =>
                          setTimeout(() => setOpenComboId(id => (id === l.tempId ? null : id)), 150)
                        }
                        placeholder="e.g. Leno Bag"
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#161b22] text-slate-800 dark:text-[#f8fafc] text-[13px] outline-none focus:border-primary transition-colors"
                        autoComplete="off"
                      />

                      {l.gst_rate != null && (
                        <span className="mt-1 inline-flex items-center gap-1 text-[10.5px] font-semibold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800/50 rounded-full px-2 py-0.5">
                          {l.gst_rate}% GST
                        </span>
                      )}

                      {openComboId === l.tempId && catalogSuggestions(l.item_name).length > 0 && (
                        <div className="absolute z-30 mt-1 left-0 right-0 sm:right-auto w-full sm:min-w-[350px] bg-white dark:bg-[#131d31] rounded-xl border border-slate-200 dark:border-slate-700 shadow-2xl max-h-72 overflow-y-auto">
                          {catalogSuggestions(l.item_name).map(ci => (
                            <button
                              key={ci.id}
                              type="button"
                              onMouseDown={e => { e.preventDefault(); pickCatalogItem(l.tempId, ci); }}
                              className="w-full text-left px-3.5 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/60 border-b border-slate-100 dark:border-slate-800/40 last:border-b-0 transition-colors flex items-center justify-between gap-3"
                            >
                              <span className="text-[13px] text-slate-800 dark:text-[#f8fafc] font-medium whitespace-normal break-words">
                                {ci.item_name}
                              </span>
                              {ci.gst_rate != null && (
                                <span className="flex-shrink-0 text-[10px] font-bold text-indigo-500 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800/40 rounded-full px-1.5 py-0.5">
                                  {ci.gst_rate}% GST
                                </span>
                              )}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-slate-450 dark:text-slate-500 uppercase tracking-wide block mb-1">
                        Quantity *
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={l.quantity}
                        onChange={e => updateEditLine(l.tempId, 'quantity', e.target.value)}
                        placeholder="0"
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#161b22] text-slate-800 dark:text-[#f8fafc] text-[13px] font-bold outline-none focus:border-primary"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-slate-450 dark:text-slate-500 uppercase tracking-wide block mb-1">
                        Unit
                      </label>
                      <input
                        value={l.unit}
                        onChange={e => updateEditLine(l.tempId, 'unit', e.target.value)}
                        placeholder="boxes, kg, pcs…"
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#161b22] text-slate-800 dark:text-[#f8fafc] text-[13px] outline-none focus:border-primary"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <button
              onClick={addEditLine}
              className="flex items-center gap-2 text-[13px] font-semibold text-primary dark:text-blue-400 hover:underline mt-1"
            >
              <Plus size={15} /> Add another item
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="text-[11px] text-slate-500 dark:text-slate-400 border-b border-slate-200/80 dark:border-slate-800/80 bg-slate-50/60 dark:bg-slate-900/30">
                  <th className="text-left px-4 py-2.5 font-bold uppercase tracking-wider">Item</th>
                  <th className="text-left px-4 py-2.5 font-bold uppercase tracking-wider">Quantity</th>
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
                  <tr>
                    <td colSpan={3} className="px-4 py-8 text-center text-slate-400 dark:text-slate-500 font-medium">
                      No items found
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
