import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../../../lib/supabase';
import { useToast } from '../../../components/ui/Toaster';
import { Search, X, Package, RefreshCw, Loader2, AlertTriangle, MinusCircle } from 'lucide-react';

interface CatalogItem {
  id: string;
  item_name: string;
  gst_rate: number | null;
  unit: string | null;
  stock_quantity: number;
  is_active: boolean;
}

export function ManagerStockPage() {
  const toast = useToast();
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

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

  const filtered = catalog.filter(i =>
    !search || i.item_name.toLowerCase().includes(search.toLowerCase())
  );

  const stockBadge = (qty: number, active: boolean) => {
    if (!active)
      return { label: 'Inactive', cls: 'bg-slate-500/10 text-slate-500 border border-slate-500/20' };
    if (qty <= 0)
      return { label: 'Out of Stock', cls: 'bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20' };
    if (qty <= 10)
      return { label: 'Low Stock', cls: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20' };
    return { label: 'In Stock', cls: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20' };
  };

  const lowCount = catalog.filter(i => i.is_active && i.stock_quantity <= 10 && i.stock_quantity > 0).length;
  const outCount = catalog.filter(i => i.is_active && i.stock_quantity <= 0).length;

  return (
    <div className="p-4 md:p-6 transition-colors duration-200">
      {/* ── Header ──────────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between gap-3 mb-4">
        <div>
          <h1 className="text-[20px] font-bold text-slate-800 dark:text-[#f8fafc] tracking-tight">Stock Overview</h1>
          <p className="text-[12px] text-slate-500 dark:text-slate-400 mt-0.5">Read-only view of current catalog and stock levels</p>
        </div>
        <button
          onClick={fetchCatalog}
          disabled={loading}
          className="p-2 rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#131d31] text-slate-500 hover:text-slate-700 dark:hover:text-[#f8fafc] transition-all disabled:opacity-50 min-h-[40px] min-w-[40px] flex items-center justify-center"
          title="Refresh"
        >
          <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
        </button>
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
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td colSpan={5} className="px-5 py-12 text-center">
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
                    className="border-b border-slate-100 dark:border-slate-800/40 hover:bg-slate-50/40 dark:hover:bg-slate-900/20 transition-colors"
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
                  </tr>
                );
              })}
              {!loading && filtered.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-5 py-12 text-center text-slate-400 dark:text-slate-500 font-medium">
                    {catalog.length === 0 ? 'No items in catalog yet.' : 'No items match your search.'}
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
              </div>
            );
          })}
          {!loading && filtered.length === 0 && (
            <div className="p-8 text-center text-slate-400 dark:text-slate-500 font-medium">
              {catalog.length === 0 ? 'No items in catalog yet.' : 'No items match your search.'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
