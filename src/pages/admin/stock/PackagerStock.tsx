import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../../../lib/supabase';
import { useToast } from '../../../components/ui/Toaster';
import {
  Plus, Search, X, Package, RefreshCw, Pencil,
  ChevronUp, ChevronDown, AlertTriangle,
  MinusCircle, Loader2, CheckCircle2,
} from 'lucide-react';

interface CatalogItem {
  id: string;
  item_name: string;
  gst_rate: number | null;
  unit: string | null;
  stock_quantity: number;
  is_active: boolean;
}

type Modal =
  | { type: 'add' }
  | { type: 'adjust'; item: CatalogItem }
  | { type: 'edit'; item: CatalogItem }
  | null;

export function PackagerStockPage() {
  const toast = useToast();
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [modal, setModal] = useState<Modal>(null);

  // ── Add form state ────────────────────────────────────────────────────────
  const [addName, setAddName] = useState('');
  const [addGst, setAddGst] = useState('');
  const [addUnit, setAddUnit] = useState('');
  const [addStock, setAddStock] = useState('');
  const [addSaving, setAddSaving] = useState(false);

  // ── Adjust form state ─────────────────────────────────────────────────────
  const [adjDelta, setAdjDelta] = useState('');
  const [adjReason, setAdjReason] = useState('');
  const [adjSaving, setAdjSaving] = useState(false);

  // ── Edit form state ───────────────────────────────────────────────────────
  const [editName, setEditName] = useState('');
  const [editGst, setEditGst] = useState('');
  const [editUnit, setEditUnit] = useState('');
  const [editActive, setEditActive] = useState(true);
  const [editSaving, setEditSaving] = useState(false);

  // ── Fetch catalog ─────────────────────────────────────────────────────────
  const fetchCatalog = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('item_catalog')
      .select('id, item_name, gst_rate, unit, stock_quantity, is_active')
      .order('item_name');
    if (error) {
      toast(error.message, 'error');
    } else {
      setCatalog(data ?? []);
    }
    setLoading(false);
  }, [toast]);

  useEffect(() => { fetchCatalog(); }, [fetchCatalog]);

  // ── Filtered list ─────────────────────────────────────────────────────────
  const filtered = catalog.filter(i =>
    !search || i.item_name.toLowerCase().includes(search.toLowerCase())
  );

  // ── Stock status badge ────────────────────────────────────────────────────
  const stockBadge = (qty: number, active: boolean) => {
    if (!active)
      return { label: 'Inactive', cls: 'bg-slate-500/10 text-slate-500 border border-slate-500/20' };
    if (qty <= 0)
      return { label: 'Out of Stock', cls: 'bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20' };
    if (qty <= 10)
      return { label: 'Low Stock', cls: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20' };
    return { label: 'In Stock', cls: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20' };
  };

  // ── Open modal helpers ────────────────────────────────────────────────────
  const openAdd = () => {
    setAddName(''); setAddGst(''); setAddUnit(''); setAddStock('');
    setModal({ type: 'add' });
  };

  const openAdjust = (item: CatalogItem) => {
    setAdjDelta(''); setAdjReason('');
    setModal({ type: 'adjust', item });
  };

  const openEdit = (item: CatalogItem) => {
    setEditName(item.item_name);
    setEditGst(item.gst_rate != null ? String(item.gst_rate) : '');
    setEditUnit(item.unit ?? '');
    setEditActive(item.is_active);
    setModal({ type: 'edit', item });
  };

  const closeModal = () => setModal(null);

  // ── Save Add ──────────────────────────────────────────────────────────────
  const saveAdd = async () => {
    if (!addName.trim()) { toast('Item name is required', 'error'); return; }
    setAddSaving(true);
    const { error } = await supabase.rpc('add_catalog_item', {
      p_item_name: addName.trim(),
      p_gst_rate: addGst ? parseFloat(addGst) : null,
      p_unit: addUnit.trim() || null,
      p_initial_stock: addStock ? parseInt(addStock, 10) : 0,
    });
    if (error) {
      toast(error.message, 'error');
    } else {
      toast('Item added to catalog');
      setModal(null);
      fetchCatalog();
    }
    setAddSaving(false);
  };

  // ── Save Adjust ───────────────────────────────────────────────────────────
  const saveAdjust = async () => {
    if (modal?.type !== 'adjust') return;
    const delta = parseInt(adjDelta, 10);
    if (!adjDelta || isNaN(delta) || delta === 0) {
      toast('Enter a non-zero quantity (positive to add, negative to remove)', 'error');
      return;
    }
    setAdjSaving(true);
    const { error } = await supabase.rpc('adjust_stock', {
      p_item_id: modal.item.id,
      p_delta: delta,
      p_reason: adjReason.trim() || null,
    });
    if (error) {
      toast(error.message, 'error');
    } else {
      toast(`Stock ${delta > 0 ? 'added' : 'removed'} successfully`);
      setModal(null);
      fetchCatalog();
    }
    setAdjSaving(false);
  };

  // ── Save Edit ─────────────────────────────────────────────────────────────
  const saveEdit = async () => {
    if (modal?.type !== 'edit') return;
    if (!editName.trim()) { toast('Item name is required', 'error'); return; }
    setEditSaving(true);
    const { error } = await supabase.rpc('update_catalog_item', {
      p_item_id: modal.item.id,
      p_item_name: editName.trim() || null,
      p_gst_rate: editGst ? parseFloat(editGst) : null,
      p_unit: editUnit.trim() || null,
      p_is_active: editActive,
    });
    if (error) {
      toast(error.message, 'error');
    } else {
      toast('Item updated');
      setModal(null);
      fetchCatalog();
    }
    setEditSaving(false);
  };

  const lowCount = catalog.filter(i => i.is_active && i.stock_quantity <= 10 && i.stock_quantity > 0).length;
  const outCount = catalog.filter(i => i.is_active && i.stock_quantity <= 0).length;

  return (
    <div className="p-4 md:p-6 transition-colors duration-200">
      {/* ── Header ──────────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between gap-3 mb-4">
        <div>
          <h1 className="text-[20px] font-bold text-slate-800 dark:text-[#f8fafc] tracking-tight">Stock Management</h1>
          <p className="text-[12px] text-slate-500 dark:text-slate-400 mt-0.5">Add items, adjust quantities, and edit catalog details</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={fetchCatalog}
            disabled={loading}
            className="p-2 rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#131d31] text-slate-500 hover:text-slate-700 dark:hover:text-[#f8fafc] transition-all disabled:opacity-50 min-h-[40px] min-w-[40px] flex items-center justify-center"
            title="Refresh"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
          </button>
          <button
            onClick={openAdd}
            className="flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-xl text-[13px] font-bold hover:bg-primary-hover active:scale-[0.98] transition-all shadow-md shadow-primary/15 min-h-[40px]"
          >
            <Plus size={15} />
            <span className="hidden sm:inline">Add New Item</span>
            <span className="sm:hidden">Add</span>
          </button>
        </div>
      </div>

      {/* ── Alert banners ────────────────────────────────────────────────────── */}
      {(lowCount > 0 || outCount > 0) && (
        <div className="mb-4 space-y-2">
          {outCount > 0 && (
            <div className="bg-red-500/8 border border-red-500/20 rounded-xl px-4 py-3 text-[13px] font-bold text-red-700 dark:text-red-400 flex items-center gap-2">
              <MinusCircle size={15} className="shrink-0" />
              {outCount} item{outCount > 1 ? 's are' : ' is'} out of stock
            </div>
          )}
          {lowCount > 0 && (
            <div className="bg-amber-500/8 border border-amber-500/20 rounded-xl px-4 py-3 text-[13px] font-bold text-amber-700 dark:text-amber-400 flex items-center gap-2">
              <AlertTriangle size={15} className="shrink-0" />
              {lowCount} item{lowCount > 1 ? 's are' : ' is'} running low (≤10 units)
            </div>
          )}
        </div>
      )}

      {/* ── Search ──────────────────────────────────────────────────────────── */}
      <div className="flex items-center gap-2.5 bg-white dark:bg-[#131d31] rounded-xl px-3.5 py-2 border border-slate-200/80 dark:border-slate-800/80 w-full md:max-w-sm focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/15 transition-all mb-5">
        <Search size={15} className="text-slate-400" />
        <input
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Search catalog…"
          className="flex-1 outline-none text-[16px] md:text-[13.5px] bg-transparent text-slate-800 dark:text-[#f8fafc] placeholder:text-slate-400 dark:placeholder:text-slate-500"
        />
        {search && (
          <button onClick={() => setSearch('')} className="text-slate-400 hover:text-slate-600">
            <X size={13} />
          </button>
        )}
      </div>

      {/* ── Table ───────────────────────────────────────────────────────────── */}
      <div className="bg-white dark:bg-[#131d31] rounded-2xl border border-slate-200/80 dark:border-slate-800/80 overflow-hidden shadow-sm">
        {/* Desktop */}
        <div className="hidden md:block overflow-x-auto w-full">
          <table className="w-full text-[13px]">
            <thead>
              <tr className="text-[11px] text-slate-500 dark:text-slate-400 border-b border-slate-200/80 dark:border-slate-800/80 bg-slate-50/60 dark:bg-slate-900/30">
                <th className="text-left px-5 py-3.5 font-bold uppercase tracking-wider">Item Name</th>
                <th className="text-left px-4 py-3.5 font-bold uppercase tracking-wider">Unit</th>
                <th className="text-right px-4 py-3.5 font-bold uppercase tracking-wider">GST %</th>
                <th className="text-right px-4 py-3.5 font-bold uppercase tracking-wider">Stock Qty</th>
                <th className="text-left px-4 py-3.5 font-bold uppercase tracking-wider">Status</th>
                <th className="text-right px-5 py-3.5 font-bold uppercase tracking-wider">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td colSpan={6} className="px-5 py-12 text-center">
                    <div className="flex items-center justify-center gap-2 text-slate-400 text-[13px]">
                      <Loader2 size={16} className="animate-spin" /> Loading catalog…
                    </div>
                  </td>
                </tr>
              )}
              {!loading && filtered.map(item => {
                const badge = stockBadge(item.stock_quantity, item.is_active);
                return (
                  <tr
                    key={item.id}
                    className="border-b border-slate-100 dark:border-slate-800/40 hover:bg-slate-50/50 dark:hover:bg-slate-900/30 transition-colors"
                  >
                    <td className="px-5 py-3.5 font-bold text-slate-850 dark:text-[#f8fafc]">
                      <div className="flex items-center gap-2">
                        <Package size={13} className="text-slate-400 shrink-0" />
                        {item.item_name}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 font-medium text-slate-500 dark:text-slate-400">
                      {item.unit || <span className="text-slate-300 dark:text-slate-600 italic">—</span>}
                    </td>
                    <td className="px-4 py-3.5 text-right font-medium text-slate-500 dark:text-slate-400">
                      {item.gst_rate != null ? `${item.gst_rate}%` : <span className="text-slate-300 dark:text-slate-600 italic">—</span>}
                    </td>
                    <td className="px-4 py-3.5 text-right font-bold text-slate-850 dark:text-[#f8fafc]">
                      {item.stock_quantity.toLocaleString()}
                    </td>
                    <td className="px-4 py-3.5">
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${badge.cls}`}>
                        {badge.label}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap space-x-3">
                      <button
                        onClick={() => openAdjust(item)}
                        className="text-primary dark:text-blue-400 hover:underline font-bold text-[12px] transition-colors"
                      >
                        Adjust Stock
                      </button>
                      <button
                        onClick={() => openEdit(item)}
                        className="text-slate-450 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 font-semibold text-[12px] transition-colors"
                      >
                        Edit
                      </button>
                    </td>
                  </tr>
                );
              })}
              {!loading && filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-5 py-12 text-center text-slate-400 dark:text-slate-500 font-medium">
                    {catalog.length === 0 ? 'No items in catalog yet — add your first item above.' : 'No items match your search.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile cards */}
        <div className="block md:hidden divide-y divide-slate-100 dark:divide-slate-800/60">
          {loading && (
            <div className="p-8 flex items-center justify-center gap-2 text-slate-400 text-[13px]">
              <Loader2 size={16} className="animate-spin" /> Loading catalog…
            </div>
          )}
          {!loading && filtered.map(item => {
            const badge = stockBadge(item.stock_quantity, item.is_active);
            return (
              <div key={item.id} className="p-4 space-y-3 hover:bg-slate-50/40 dark:hover:bg-slate-900/20 transition-all duration-150">
                <div className="flex items-start justify-between gap-2">
                  <div className="font-bold text-slate-850 dark:text-[#f8fafc] text-[14.5px] leading-snug">{item.item_name}</div>
                  <span className={`px-2.5 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider shrink-0 ${badge.cls}`}>
                    {badge.label}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-[12px]">
                  <div>
                    <div className="text-slate-400 dark:text-slate-500 text-[10px] uppercase tracking-wider mb-0.5">Stock</div>
                    <div className="font-bold text-slate-800 dark:text-[#f8fafc]">{item.stock_quantity.toLocaleString()}</div>
                  </div>
                  <div>
                    <div className="text-slate-400 dark:text-slate-500 text-[10px] uppercase tracking-wider mb-0.5">Unit</div>
                    <div className="font-medium text-slate-600 dark:text-slate-300">{item.unit || '—'}</div>
                  </div>
                  <div>
                    <div className="text-slate-400 dark:text-slate-500 text-[10px] uppercase tracking-wider mb-0.5">GST</div>
                    <div className="font-medium text-slate-600 dark:text-slate-300">{item.gst_rate != null ? `${item.gst_rate}%` : '—'}</div>
                  </div>
                </div>
                <div className="flex gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/40">
                  <button
                    onClick={() => openEdit(item)}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 font-semibold text-[12px] hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-all flex-1 justify-center min-h-[44px]"
                  >
                    <Pencil size={12} /> Edit
                  </button>
                  <button
                    onClick={() => openAdjust(item)}
                    className="flex items-center gap-1.5 px-3 py-2 bg-primary text-white rounded-xl font-bold text-[12px] hover:bg-primary-hover active:scale-[0.98] transition-all shadow-sm flex-[2] justify-center min-h-[44px]"
                  >
                    Adjust Stock
                  </button>
                </div>
              </div>
            );
          })}
          {!loading && filtered.length === 0 && (
            <div className="p-8 text-center text-slate-400 dark:text-slate-500 font-medium">
              {catalog.length === 0 ? 'No items yet. Add your first item.' : 'No items match your search.'}
            </div>
          )}
        </div>
      </div>

      {/* ══════════════════════════════════════════════════════════════════════
          MODAL: ADD NEW ITEM
      ══════════════════════════════════════════════════════════════════════ */}
      {modal?.type === 'add' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={closeModal} />
          <div className="relative bg-white dark:bg-[#131d31] rounded-2xl shadow-2xl border border-slate-200/80 dark:border-slate-800/80 w-full max-w-md p-6 space-y-4">
            <div className="flex justify-between items-center pb-3 border-b border-slate-100 dark:border-slate-800/50">
              <h3 className="text-[16px] font-bold text-slate-850 dark:text-[#f8fafc]">Add New Item</h3>
              <button onClick={closeModal} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-450 transition-colors">
                <X size={18} />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-[11px] font-bold text-slate-500 dark:text-slate-450 uppercase tracking-wider block mb-1">
                  Item Name <span className="text-red-500">*</span>
                </label>
                <input
                  autoFocus
                  value={addName}
                  onChange={e => setAddName(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && saveAdd()}
                  placeholder="e.g. Bubble Wrap 500m"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0d1321] text-slate-805 dark:text-[#f8fafc] text-[16px] md:text-[14px] outline-none focus:border-primary transition-colors"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-slate-500 dark:text-slate-450 uppercase tracking-wider block mb-1">GST Rate (%)</label>
                  <input
                    type="number"
                    inputMode="numeric"
                    value={addGst}
                    onChange={e => setAddGst(e.target.value)}
                    placeholder="e.g. 18"
                    min="0"
                    max="100"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0d1321] text-slate-805 dark:text-[#f8fafc] text-[16px] md:text-[14px] outline-none focus:border-primary transition-colors"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-500 dark:text-slate-450 uppercase tracking-wider block mb-1">Unit</label>
                  <input
                    value={addUnit}
                    onChange={e => setAddUnit(e.target.value)}
                    placeholder="e.g. kg, pcs, roll"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0d1321] text-slate-805 dark:text-[#f8fafc] text-[16px] md:text-[14px] outline-none focus:border-primary transition-colors"
                  />
                </div>
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-500 dark:text-slate-450 uppercase tracking-wider block mb-1">Initial Stock Quantity</label>
                <input
                  type="number"
                  inputMode="numeric"
                  value={addStock}
                  onChange={e => setAddStock(e.target.value)}
                  placeholder="0"
                  min="0"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0d1321] text-slate-805 dark:text-[#f8fafc] text-[16px] md:text-[14px] outline-none focus:border-primary transition-colors"
                />
              </div>
            </div>

            <div className="flex gap-3 pt-1">
              <button
                onClick={closeModal}
                className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 font-semibold text-[13px] hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-all min-h-[44px]"
              >
                Cancel
              </button>
              <button
                onClick={saveAdd}
                disabled={addSaving}
                className="flex-[2] py-2.5 bg-primary text-white rounded-xl text-[13px] font-bold hover:bg-primary-hover active:scale-[0.98] transition-all min-h-[44px] shadow-md shadow-primary/10 disabled:opacity-60 flex items-center justify-center gap-2"
              >
                {addSaving ? <><Loader2 size={14} className="animate-spin" /> Adding…</> : 'Add to Catalog'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          MODAL: ADJUST STOCK
      ══════════════════════════════════════════════════════════════════════ */}
      {modal?.type === 'adjust' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={closeModal} />
          <div className="relative bg-white dark:bg-[#131d31] rounded-2xl shadow-2xl border border-slate-200/80 dark:border-slate-800/80 w-full max-w-md p-6 space-y-4">
            <div className="flex justify-between items-center pb-3 border-b border-slate-100 dark:border-slate-800/50">
              <h3 className="text-[16px] font-bold text-slate-850 dark:text-[#f8fafc]">Adjust Stock</h3>
              <button onClick={closeModal} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-450 transition-colors">
                <X size={18} />
              </button>
            </div>

            <div className="bg-slate-50 dark:bg-slate-900/40 rounded-xl px-4 py-3">
              <div className="text-[14px] font-bold text-slate-800 dark:text-[#f8fafc]">{modal.item.item_name}</div>
              <div className="text-[12px] text-slate-500 dark:text-slate-400 mt-0.5">
                Current stock: <span className="font-bold text-slate-700 dark:text-slate-200">{modal.item.stock_quantity.toLocaleString()}</span>
                {modal.item.unit && ` ${modal.item.unit}`}
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-[11px] font-bold text-slate-500 dark:text-slate-450 uppercase tracking-wider block mb-1">
                  Quantity Change <span className="text-red-500">*</span>
                </label>
                <p className="text-[11.5px] text-slate-400 dark:text-slate-500 mb-2">
                  <strong className="text-emerald-500">Positive</strong> = add stock &nbsp;·&nbsp; <strong className="text-red-500">Negative</strong> = remove stock
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const v = parseInt(adjDelta || '0', 10);
                      setAdjDelta(String(-Math.abs(v) || -1));
                    }}
                    className="px-3 py-2.5 rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-900/10 text-red-600 dark:text-red-400 font-bold text-[12px] flex items-center gap-1 hover:bg-red-100 dark:hover:bg-red-900/20 transition-all min-h-[44px]"
                  >
                    <ChevronDown size={14} /> Remove
                  </button>
                  <input
                    autoFocus
                    type="number"
                    inputMode="numeric"
                    value={adjDelta}
                    onChange={e => setAdjDelta(e.target.value)}
                    placeholder="e.g. +50 or -20"
                    className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0d1321] text-slate-805 dark:text-[#f8fafc] text-[16px] md:text-[14px] outline-none focus:border-primary transition-colors text-center font-bold"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const v = parseInt(adjDelta || '0', 10);
                      setAdjDelta(String(Math.abs(v) || 1));
                    }}
                    className="px-3 py-2.5 rounded-xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50 dark:bg-emerald-900/10 text-emerald-600 dark:text-emerald-400 font-bold text-[12px] flex items-center gap-1 hover:bg-emerald-100 dark:hover:bg-emerald-900/20 transition-all min-h-[44px]"
                  >
                    <ChevronUp size={14} /> Add
                  </button>
                </div>
                {adjDelta && !isNaN(parseInt(adjDelta, 10)) && parseInt(adjDelta, 10) !== 0 && (() => {
                  const newQty = modal.item.stock_quantity + parseInt(adjDelta, 10);
                  return (
                    <div className="mt-2 text-[12px] font-semibold text-slate-600 dark:text-slate-400">
                      New stock will be:{' '}
                      <span className={`font-bold ${newQty < 0 ? 'text-red-500' : newQty <= 10 ? 'text-amber-500' : 'text-emerald-600 dark:text-emerald-400'}`}>
                        {newQty.toLocaleString()}
                      </span>
                      {modal.item.unit && ` ${modal.item.unit}`}
                    </div>
                  );
                })()}
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-500 dark:text-slate-450 uppercase tracking-wider block mb-1">Reason (optional)</label>
                <input
                  value={adjReason}
                  onChange={e => setAdjReason(e.target.value)}
                  placeholder="e.g. new shipment received, damaged goods written off"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0d1321] text-slate-805 dark:text-[#f8fafc] text-[16px] md:text-[14px] outline-none focus:border-primary transition-colors"
                />
              </div>
            </div>

            <div className="flex gap-3 pt-1">
              <button
                onClick={closeModal}
                className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 font-semibold text-[13px] hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-all min-h-[44px]"
              >
                Cancel
              </button>
              <button
                onClick={saveAdjust}
                disabled={adjSaving}
                className="flex-[2] py-2.5 bg-primary text-white rounded-xl text-[13px] font-bold hover:bg-primary-hover active:scale-[0.98] transition-all min-h-[44px] shadow-md shadow-primary/10 disabled:opacity-60 flex items-center justify-center gap-2"
              >
                {adjSaving ? <><Loader2 size={14} className="animate-spin" /> Saving…</> : 'Save Adjustment'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          MODAL: EDIT ITEM
      ══════════════════════════════════════════════════════════════════════ */}
      {modal?.type === 'edit' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={closeModal} />
          <div className="relative bg-white dark:bg-[#131d31] rounded-2xl shadow-2xl border border-slate-200/80 dark:border-slate-800/80 w-full max-w-md p-6 space-y-4">
            <div className="flex justify-between items-center pb-3 border-b border-slate-100 dark:border-slate-800/50">
              <h3 className="text-[16px] font-bold text-slate-850 dark:text-[#f8fafc]">Edit Item</h3>
              <button onClick={closeModal} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-450 transition-colors">
                <X size={18} />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-[11px] font-bold text-slate-500 dark:text-slate-450 uppercase tracking-wider block mb-1">
                  Item Name <span className="text-red-500">*</span>
                </label>
                <input
                  autoFocus
                  value={editName}
                  onChange={e => setEditName(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && saveEdit()}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0d1321] text-slate-805 dark:text-[#f8fafc] text-[16px] md:text-[14px] outline-none focus:border-primary transition-colors"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-slate-500 dark:text-slate-450 uppercase tracking-wider block mb-1">GST Rate (%)</label>
                  <input
                    type="number"
                    inputMode="numeric"
                    value={editGst}
                    onChange={e => setEditGst(e.target.value)}
                    placeholder="e.g. 18"
                    min="0"
                    max="100"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0d1321] text-slate-805 dark:text-[#f8fafc] text-[16px] md:text-[14px] outline-none focus:border-primary transition-colors"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-500 dark:text-slate-450 uppercase tracking-wider block mb-1">Unit</label>
                  <input
                    value={editUnit}
                    onChange={e => setEditUnit(e.target.value)}
                    placeholder="e.g. kg, pcs"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0d1321] text-slate-805 dark:text-[#f8fafc] text-[16px] md:text-[14px] outline-none focus:border-primary transition-colors"
                  />
                </div>
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-500 dark:text-slate-450 uppercase tracking-wider block mb-2">Active Status</label>
                <button
                  type="button"
                  onClick={() => setEditActive(v => !v)}
                  className={`flex items-center gap-3 w-full px-4 py-3 rounded-xl border transition-all font-semibold text-[13px] ${
                    editActive
                      ? 'border-emerald-300 dark:border-emerald-800/50 bg-emerald-50 dark:bg-emerald-900/10 text-emerald-700 dark:text-emerald-400'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0d1321] text-slate-500'
                  }`}
                >
                  <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center flex-shrink-0 transition-all ${
                    editActive ? 'border-emerald-500 bg-emerald-500' : 'border-slate-300 dark:border-slate-600'
                  }`}>
                    {editActive && <CheckCircle2 size={10} className="text-white" />}
                  </div>
                  {editActive ? 'Active — visible to order creators' : 'Inactive — hidden from orders'}
                </button>
              </div>
            </div>

            <div className="flex gap-3 pt-1">
              <button
                onClick={closeModal}
                className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 font-semibold text-[13px] hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-all min-h-[44px]"
              >
                Cancel
              </button>
              <button
                onClick={saveEdit}
                disabled={editSaving}
                className="flex-[2] py-2.5 bg-primary text-white rounded-xl text-[13px] font-bold hover:bg-primary-hover active:scale-[0.98] transition-all min-h-[44px] shadow-md shadow-primary/10 disabled:opacity-60 flex items-center justify-center gap-2"
              >
                {editSaving ? <><Loader2 size={14} className="animate-spin" /> Saving…</> : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
