import { useState } from 'react';
import { useApp } from '../../../context/AppContext';
import { useAuth } from '../../../context/AuthContext';
import { useToast } from '../../../components/ui/Toaster';
import { uid, nowISO, formatDate } from '../../../lib/helpers';
import { Search, X, AlertTriangle } from 'lucide-react';

export function StockPage() {
  const { items, categories, stockMovements, saveItems, saveStockMovements } = useApp();
  const { user } = useAuth();
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [adjustModal, setAdjustModal] = useState<any>(null);
  const [adjType, setAdjType] = useState('in');
  const [adjQty, setAdjQty] = useState(0);
  const [adjReason, setAdjReason] = useState('');
  const [historyPanel, setHistoryPanel] = useState<any>(null);

  const filtered = items.filter((i: any) => {
    if (search && !i.name.toLowerCase().includes(search.toLowerCase())) return false;
    if (catFilter && i.category !== catFilter) return false;
    if (statusFilter === 'low' && (i.current_stock >= (i.low_stock_threshold || 50) || !i.is_active)) return false;
    if (statusFilter === 'out' && (i.current_stock > 0 || !i.is_active)) return false;
    if (statusFilter === 'ok' && (i.current_stock < (i.low_stock_threshold || 50) || !i.is_active)) return false;
    return true;
  });

  const getStatus = (i: any) => {
    if (i.current_stock <= 0) return { label: 'Out', cls: 'bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20' };
    if (i.current_stock < (i.low_stock_threshold || 50)) return { label: 'Low', cls: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20' };
    return { label: 'OK', cls: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20' };
  };

  const openAdjust = (item: any) => {
    setAdjustModal(item);
    setAdjType('in');
    setAdjQty(0);
    setAdjReason('');
  };

  const saveAdjust = () => {
    if (!adjQty || adjQty <= 0) return;
    if (adjReason.length < 5) { toast('Reason must be at least 5 characters', 'error'); return; }
    const prev = adjustModal.current_stock;
    const computedStock = adjType === 'in' ? prev + adjQty : adjQty;
    const updatedItems = items.map((i: any) => i.id === adjustModal.id ? { ...i, current_stock: computedStock } : i);
    saveItems(updatedItems);
    saveStockMovements([...stockMovements, {
      id: uid(), item_id: adjustModal.id, order_id: null,
      movement_type: adjType === 'in' ? 'in' : 'adjustment',
      quantity: adjType === 'in' ? adjQty : adjQty - prev,
      previous_stock: prev, new_stock: adjType === 'in' ? prev + adjQty : adjQty,
      reason: adjReason, created_by: user?.id, created_at: nowISO()
    }]);
    toast('Stock adjusted');
    setAdjustModal(null);
  };

  const itemHistory = historyPanel ? stockMovements.filter((m: any) => m.item_id === historyPanel.id).sort((a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()) : [];

  const lowCount = items.filter((i: any) => i.is_active && i.current_stock < (i.low_stock_threshold || 50)).length;

  return (
    <div className="p-4 md:p-6 transition-colors duration-200">
      <h1 className="text-[20px] font-bold text-slate-800 dark:text-[#f8fafc] tracking-tight mb-1">Stock Management</h1>

      {lowCount > 0 && (
        <div className="mb-5 bg-amber-500/8 border border-amber-500/20 rounded-xl px-4 py-3 text-[13px] font-bold text-amber-700 dark:text-amber-400 flex items-center gap-2">
          <AlertTriangle size={15} className="shrink-0" /> {lowCount} item{lowCount > 1 ? 's are' : ' is'} running low on stock
        </div>
      )}

      <div className="flex flex-col md:flex-row md:items-center gap-3 mb-5">
        <div className="flex items-center gap-2.5 bg-white dark:bg-[#131d31] rounded-xl px-3.5 py-2 border border-slate-200/80 dark:border-slate-800/80 w-full md:max-w-sm focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/15 transition-all">
          <Search size={15} className="text-slate-400" />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search items…" className="flex-1 outline-none text-[13.5px] bg-transparent text-slate-800 dark:text-[#f8fafc] placeholder:text-slate-450 dark:placeholder:text-slate-500" />
        </div>
        <select value={catFilter} onChange={e => setCatFilter(e.target.value)} className="px-3.5 py-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800/80 text-[13px] font-semibold bg-white dark:bg-[#131d31] text-slate-700 dark:text-[#f8fafc] outline-none w-full md:w-auto min-h-[44px] focus:border-primary transition-all">
          <option value="">All Categories</option>
          {categories.map(c => <option key={c} value={c}>{c}</option>)}
        </select>
        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className="px-3.5 py-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800/80 text-[13px] font-semibold bg-white dark:bg-[#131d31] text-slate-700 dark:text-[#f8fafc] outline-none w-full md:w-auto min-h-[44px] focus:border-primary transition-all">
          <option value="">All Status</option>
          <option value="ok">OK</option>
          <option value="low">Low</option>
          <option value="out">Out</option>
        </select>
      </div>

      <div className="bg-white dark:bg-[#131d31] rounded-2xl border border-slate-200/80 dark:border-slate-800/80 overflow-hidden shadow-sm">
        {/* Desktop View */}
        <div className="hidden md:block overflow-x-auto w-full">
          <table className="w-full text-[13px]">
            <thead><tr className="text-[11px] text-slate-500 dark:text-slate-400 border-b border-slate-200/80 dark:border-slate-800/80 bg-slate-50/60 dark:bg-slate-900/30">
              <th className="text-left px-4 py-3 font-bold uppercase tracking-wider">Item Name</th>
              <th className="text-left px-4 py-3 font-bold uppercase tracking-wider">Category</th>
              <th className="text-left px-4 py-3 font-bold uppercase tracking-wider">Unit</th>
              <th className="text-right px-4 py-3 font-bold uppercase tracking-wider">Current Stock</th>
              <th className="text-right px-4 py-3 font-bold uppercase tracking-wider">Alert Threshold</th>
              <th className="text-left px-4 py-3 font-bold uppercase tracking-wider">Status</th>
              <th className="text-right px-4 py-3 font-bold uppercase tracking-wider">Actions</th>
            </tr></thead>
            <tbody>
              {filtered.map((i: any) => {
                const s = getStatus(i);
                return (
                  <tr key={i.id} className="border-b border-slate-100 dark:border-slate-800/40 hover:bg-slate-50/50 dark:hover:bg-slate-900/30 transition-colors">
                    <td className="px-4 py-3 font-bold text-slate-850 dark:text-[#f8fafc]">{i.name}</td>
                    <td className="px-4 py-3 font-medium text-slate-500 dark:text-slate-400">{i.category}</td>
                    <td className="px-4 py-3 font-medium text-slate-500 dark:text-slate-400">{i.unit}</td>
                    <td className="px-4 py-3 text-right font-bold text-slate-850 dark:text-[#f8fafc]">{i.current_stock}</td>
                    <td className="px-4 py-3 text-right font-medium text-slate-450 dark:text-slate-500">{i.low_stock_threshold}</td>
                    <td className="px-4 py-3"><span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${s.cls}`}>{s.label}</span></td>
                    <td className="px-4 py-3 text-right space-x-3.5 whitespace-nowrap">
                      <button onClick={() => openAdjust(i)} className="text-primary dark:text-blue-400 hover:underline font-bold text-[12px]">Adjust</button>
                      <button onClick={() => setHistoryPanel(i)} className="text-slate-450 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 font-semibold text-[12px] transition-colors">History</button>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && <tr><td colSpan={7} className="px-4 py-10 text-center text-slate-455 dark:text-slate-500 font-medium">No items found</td></tr>}
            </tbody>
          </table>
        </div>

        {/* Mobile Card View */}
        <div className="block md:hidden divide-y divide-slate-100 dark:divide-slate-800/60">
          {filtered.map((i: any) => {
            const s = getStatus(i);
            return (
              <div key={i.id} className="p-4 space-y-3 hover:bg-slate-50/40 dark:hover:bg-slate-900/20 transition-all duration-150">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-850 dark:text-[#f8fafc] text-[14.5px]">{i.name}</span>
                  <span className={`px-2.5 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider ${s.cls}`}>{s.label}</span>
                </div>
                <div className="grid grid-cols-2 gap-y-2.5 text-[12.5px] font-medium text-slate-600 dark:text-slate-350">
                  <div>
                    <div className="text-slate-400 dark:text-slate-500 text-[11px] uppercase tracking-wider mb-0.5">Current Stock</div>
                    <div className="font-bold text-slate-800 dark:text-[#f8fafc]">{i.current_stock} {i.unit}</div>
                  </div>
                  <div>
                    <div className="text-slate-400 dark:text-slate-500 text-[11px] uppercase tracking-wider mb-0.5">Threshold</div>
                    <div className="font-semibold text-slate-700 dark:text-slate-300">{i.low_stock_threshold} {i.unit}</div>
                  </div>
                  <div className="col-span-2">
                    <div className="text-slate-400 dark:text-slate-500 text-[11px] uppercase tracking-wider mb-0.5">Category</div>
                    <div className="font-semibold text-slate-700 dark:text-slate-300">{i.category}</div>
                  </div>
                </div>
                <div className="flex justify-end gap-3 pt-2.5 border-t border-slate-100 dark:border-slate-800/40 mt-1">
                  <button onClick={() => setHistoryPanel(i)} className="text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-[#f8fafc] font-bold text-[12px] min-h-[40px] px-2 flex items-center transition-colors">History</button>
                  <button onClick={() => openAdjust(i)} className="px-4 py-1.5 bg-primary text-white hover:bg-primary-hover rounded-xl font-bold text-[12px] min-h-[40px] flex items-center justify-center active:scale-[0.98] transition-all shadow-sm">Adjust Stock</button>
                </div>
              </div>
            );
          })}
          {filtered.length === 0 && <div className="p-8 text-center text-slate-455 dark:text-slate-500 font-medium">No items found</div>}
        </div>
      </div>

      {/* Adjust modal */}
      {adjustModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setAdjustModal(null)} />
          <div className="relative bg-white dark:bg-[#131d31] rounded-2xl shadow-2xl border border-slate-200/80 dark:border-slate-800/80 w-full max-w-md p-6 space-y-4">
            <div className="flex justify-between items-center pb-3 border-b border-slate-100 dark:border-slate-800/50">
              <h3 className="text-[16px] font-bold text-slate-850 dark:text-[#f8fafc]">Adjust Stock</h3>
              <button onClick={() => setAdjustModal(null)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-450 transition-colors"><X size={18} /></button>
            </div>
            <div className="text-[13.5px] font-bold text-slate-800 dark:text-[#f8fafc]">{adjustModal.name}</div>
            <div className="text-[13px] font-semibold text-slate-550 dark:text-slate-400">Current Stock: <span className="text-slate-800 dark:text-[#f8fafc] font-bold">{adjustModal.current_stock} {adjustModal.unit}</span></div>
            <div>
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-450 uppercase tracking-wider block mb-2">Adjustment Type</label>
              <div className="flex gap-5 font-medium text-slate-700 dark:text-[#f8fafc]">
                <label className="flex items-center gap-2 text-[13px] cursor-pointer"><input type="radio" checked={adjType === 'in'} onChange={() => setAdjType('in')} className="accent-primary" /> Add Stock</label>
                <label className="flex items-center gap-2 text-[13px] cursor-pointer"><input type="radio" checked={adjType === 'correction'} onChange={() => setAdjType('correction')} className="accent-primary" /> Manual Correction</label>
              </div>
            </div>
            <div><label className="text-[11px] font-bold text-slate-500 dark:text-slate-450 uppercase tracking-wider block mb-1">Quantity</label>
              <input type="number" value={adjQty || ''} onChange={e => setAdjQty(Number(e.target.value))} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0d1321] text-slate-805 dark:text-[#f8fafc] text-[14px] outline-none focus:border-primary" />
            </div>
            <div><label className="text-[11px] font-bold text-slate-500 dark:text-slate-450 uppercase tracking-wider block mb-1">Reason *</label>
              <input value={adjReason} onChange={e => setAdjReason(e.target.value)} placeholder="Min 5 characters" className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0d1321] text-slate-805 dark:text-[#f8fafc] text-[14px] outline-none focus:border-primary" />
            </div>
            <button onClick={saveAdjust} className="w-full py-3 bg-primary text-white rounded-xl text-[13px] font-bold hover:bg-primary-hover active:scale-[0.98] transition-all min-h-[44px] shadow-md shadow-primary/10">Save Adjustment</button>
          </div>
        </div>
      )}

      {/* History slide-over */}
      {historyPanel && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setHistoryPanel(null)} />
          <div className="relative w-full sm:w-[480px] bg-white dark:bg-[#131d31] h-full shadow-2xl border-l border-slate-200/80 dark:border-slate-800/80 overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800/60 sticky top-0 bg-white dark:bg-[#131d31] z-10">
              <h2 className="text-[16px] font-bold text-slate-850 dark:text-[#f8fafc] tracking-tight">Stock History — {historyPanel.name}</h2>
              <button onClick={() => setHistoryPanel(null)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-450 transition-colors"><X size={18} /></button>
            </div>
            <div className="p-6">
              {itemHistory.length === 0 ? (
                <div className="text-center py-10 text-slate-455 dark:text-slate-500 font-medium">No movements recorded</div>
              ) : (
                <div className="overflow-x-auto w-full">
                  <table className="w-full text-[12px] min-w-[320px]">
                    <thead><tr className="text-[10.5px] text-slate-500 dark:text-slate-400 border-b border-slate-200/80 dark:border-slate-800/80 bg-slate-50/60 dark:bg-slate-900/30">
                      <th className="text-left px-2 py-2.5 font-bold uppercase tracking-wider">Date</th>
                      <th className="text-left px-2 py-2.5 font-bold uppercase tracking-wider">Type</th>
                      <th className="text-right px-2 py-2.5 font-bold uppercase tracking-wider">Qty</th>
                      <th className="text-right px-2 py-2.5 font-bold uppercase tracking-wider">Before</th>
                      <th className="text-right px-2 py-2.5 font-bold uppercase tracking-wider">After</th>
                      <th className="text-left px-2 py-2.5 font-bold uppercase tracking-wider">Reason</th>
                    </tr></thead>
                    <tbody>
                      {itemHistory.map((m: any) => (
                        <tr key={m.id} className="border-b border-slate-100 dark:border-slate-800/40 hover:bg-slate-50/30 dark:hover:bg-slate-900/15 transition-colors">
                          <td className="px-2 py-2.5 font-medium text-slate-500 dark:text-slate-400">{formatDate(m.created_at)}</td>
                          <td className="px-2 py-2.5"><span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider ${m.movement_type === 'in' ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/15' : m.movement_type === 'out' ? 'bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/15' : 'bg-slate-500/10 text-slate-600 dark:text-slate-400 border border-slate-500/15'}`}>{m.movement_type}</span></td>
                          <td className="px-2 py-2.5 text-right font-bold text-slate-805 dark:text-[#f8fafc]">{m.quantity}</td>
                          <td className="px-2 py-2.5 text-right font-medium text-slate-450 dark:text-slate-500">{m.previous_stock}</td>
                          <td className="px-2 py-2.5 text-right font-semibold text-slate-655 dark:text-slate-350">{m.new_stock}</td>
                          <td className="px-2 py-2.5 font-medium text-slate-505 dark:text-slate-400 max-w-[120px] truncate">{m.reason}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
