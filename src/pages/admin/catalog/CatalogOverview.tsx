import { useState, useRef } from 'react';
import { useApp } from '../../../context/AppContext';
import { useAuth } from '../../../context/AuthContext';
import { useToast } from '../../../components/ui/Toaster';
import { uid, nowISO, exportToCSV, parseCSV } from '../../../lib/helpers';
import { storage } from '../../../lib/storage';
import { Plus, Search, X, Download, Upload, Layers } from 'lucide-react';
import dayjs from 'dayjs';

const UNITS = ['Bags','Meters','Yards','Kgs','Rolls','Pieces','Bundles','Sets'];

export function CatalogPage() {
  const { items, categories, orderItems, saveItems, saveCategories, stockMovements, saveStockMovements } = useApp();
  const { user } = useAuth();
  const toast = useToast();
  const [tab, setTab] = useState<'all'|'active'|'inactive'|'categories'>('all');
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('');
  const [gstFilter, setGstFilter] = useState('');
  // slide-over
  const [slideOpen, setSlideOpen] = useState(false);
  const [editItem, setEditItem] = useState<any>(null);
  const [form, setForm] = useState({ name:'', category:'', gst_rate: 5, unit:'Bags', initial_stock:0, low_stock_threshold:50, notes:'', is_active:true });
  const [newCat, setNewCat] = useState('');
  const [showNewCat, setShowNewCat] = useState(false);
  const [err, setErr] = useState('');
  // csv import
  const [importModal, setImportModal] = useState(false);
  const [importPreview, setImportPreview] = useState<any[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);
  // category management
  const [renameCat, setRenameCat] = useState<string|null>(null);
  const [renameVal, setRenameVal] = useState('');
  const [mergeCat, setMergeCat] = useState<string|null>(null);
  const [mergeTarget, setMergeTarget] = useState('');
  // audit
  const [auditItem, setAuditItem] = useState<any>(null);

  const allAudit = storage.getItemAuditLog();
  const itemAudit = auditItem ? allAudit.filter((a:any)=>a.item_id===auditItem.id).sort((a:any,b:any)=>new Date(b.changed_at).getTime()-new Date(a.changed_at).getTime()) : [];

  const filtered = items.filter((i:any) => {
    if (tab === 'active' && !i.is_active) return false;
    if (tab === 'inactive' && i.is_active) return false;
    if (search && !i.name.toLowerCase().includes(search.toLowerCase())) return false;
    if (catFilter && i.category !== catFilter) return false;
    if (gstFilter && String(i.gst_rate) !== gstFilter) return false;
    return true;
  });

  const catCounts = categories.map(c=>({ name:c, count: items.filter((i:any)=>i.category===c && i.is_active).length }));

  const openAdd = () => {
    setEditItem(null);
    setForm({ name:'', category: categories[0]||'', gst_rate:5, unit:'Bags', initial_stock:0, low_stock_threshold:50, notes:'', is_active:true });
    setErr(''); setSlideOpen(true);
  };
  const openEdit = (item:any) => {
    setEditItem(item);
    setForm({ name: item.name, category: item.category, gst_rate: item.gst_rate, unit: item.unit, initial_stock: 0, low_stock_threshold: item.low_stock_threshold, notes: item.notes||'', is_active: item.is_active });
    setErr(''); setSlideOpen(true);
  };

  const saveItem = () => {
    if (!form.name || form.name.length < 2) { setErr('Name must be at least 2 characters'); return; }
    if (!form.category) { setErr('Category is required'); return; }
    const audits = storage.getItemAuditLog();
    if (editItem) {
      const old = { name: editItem.name, category: editItem.category, gst_rate: editItem.gst_rate, unit: editItem.unit, low_stock_threshold: editItem.low_stock_threshold, is_active: editItem.is_active, notes: editItem.notes };
      const updated = items.map((i:any) => i.id === editItem.id ? { ...i, name: form.name, category: form.category, gst_rate: form.gst_rate, unit: form.unit, low_stock_threshold: form.low_stock_threshold, notes: form.notes, is_active: form.is_active } : i);
      saveItems(updated);
      storage.saveItemAuditLog([...audits, { id:uid(), item_id:editItem.id, item_name_snapshot: form.name, action:'updated', changed_by:user?.id, changed_at:nowISO(), old_values:old, new_values:form }]);
      toast('Item updated');
    } else {
      const newItem = { id:uid(), name:form.name, category:form.category, gst_rate:form.gst_rate, unit:form.unit, current_stock:form.initial_stock, low_stock_threshold:form.low_stock_threshold, is_active:form.is_active, notes:form.notes, created_at:nowISO() };
      saveItems([...items, newItem]);
      storage.saveItemAuditLog([...audits, { id:uid(), item_id:newItem.id, item_name_snapshot:newItem.name, action:'created', changed_by:user?.id, changed_at:nowISO(), old_values:{}, new_values:newItem }]);
      if (form.initial_stock > 0) {
        saveStockMovements([...stockMovements, { id:uid(), item_id:newItem.id, order_id:null, movement_type:'in', quantity:form.initial_stock, previous_stock:0, new_stock:form.initial_stock, reason:'Initial stock entry', created_by:user?.id, created_at:nowISO() }]);
      }
      // ensure category exists
      if (!categories.includes(form.category)) {
        saveCategories([...categories, form.category]);
      }
      toast('Item added to catalog');
    }
    setSlideOpen(false);
  };

  const toggleActive = (item:any) => {
    const act = item.is_active ? 'deactivated' : 'activated';
    const updated = items.map((i:any) => i.id === item.id ? { ...i, is_active: !item.is_active } : i);
    saveItems(updated);
    const audits = storage.getItemAuditLog();
    storage.saveItemAuditLog([...audits, { id:uid(), item_id:item.id, item_name_snapshot:item.name, action:act, changed_by:user?.id, changed_at:nowISO(), old_values:{ is_active:item.is_active }, new_values:{ is_active:!item.is_active } }]);
    toast(`Item ${act}`);
  };

  const canDelete = (item:any) => !orderItems.some((oi:any) => oi.item_id === item.id);

  const deleteItem = (item:any) => {
    if (!canDelete(item)) return;
    saveItems(items.filter((i:any) => i.id !== item.id));
    saveStockMovements(stockMovements.filter((m:any) => m.item_id !== item.id));
    const audits = storage.getItemAuditLog().filter((a:any) => a.item_id !== item.id);
    storage.saveItemAuditLog(audits);
    toast('Item permanently deleted');
    setSlideOpen(false);
  };

  const dupCheck = items.find((i:any) => i.name.toLowerCase() === form.name.toLowerCase() && i.id !== editItem?.id);

  // CSV Export
  const handleExport = () => {
    const data = items.map((i:any) => ({ name:i.name, category:i.category, gst_rate:i.gst_rate, unit:i.unit, current_stock:i.current_stock, low_stock_threshold:i.low_stock_threshold, notes:i.notes||'' }));
    exportToCSV(data, `VishalBrothers_Catalog_${dayjs().format('YYYY-MM-DD')}.csv`);
    toast('CSV exported');
  };

  // CSV Import
  const handleFileSelect = (e:any) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = ev.target?.result as string;
      const { rows } = parseCSV(text);
      const preview = rows.slice(0, 500).map((r, idx) => {
        const issues: string[] = [];
        if (!r.name || r.name.length < 2) issues.push('Name required');
        if (!r.category) issues.push('Category empty');
        const dup = items.find((i:any) => i.name.toLowerCase() === r.name?.toLowerCase());
        if (dup) issues.push('Duplicate name');
        return { ...r, _row: idx+1, _issues: issues };
      });
      setImportPreview(preview);
      setImportModal(true);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const doImport = () => {
    const valid = importPreview.filter(r => !r._issues.some((i:string) => i === 'Name required' || i === 'Category empty'));
    let newItems = [...items];
    let newMovements = [...stockMovements];
    const audits = storage.getItemAuditLog();
    const newAudits = [...audits];
    const newCats = [...categories];
    valid.forEach(r => {
      const it = { id:uid(), name:r.name, category:r.category, gst_rate: Number(r.gst_rate)||5, unit:r.unit||'Bags', current_stock: Number(r.initial_stock)||0, low_stock_threshold: Number(r.low_stock_threshold)||50, is_active:true, notes:r.notes||'', created_at:nowISO() };
      newItems.push(it);
      if (!newCats.includes(r.category)) newCats.push(r.category);
      if (it.current_stock > 0) {
        newMovements.push({ id:uid(), item_id:it.id, order_id:null, movement_type:'in', quantity:it.current_stock, previous_stock:0, new_stock:it.current_stock, reason:'CSV Import', created_by:user?.id, created_at:nowISO() });
      }
      newAudits.push({ id:uid(), item_id:it.id, item_name_snapshot:it.name, action:'imported', changed_by:user?.id, changed_at:nowISO(), old_values:{}, new_values:it });
    });
    saveItems(newItems);
    saveStockMovements(newMovements);
    saveCategories(newCats);
    storage.saveItemAuditLog(newAudits);
    toast(`${valid.length} items imported`);
    setImportModal(false);
    setImportPreview([]);
  };

  // Category management
  const renameCategory = () => {
    if (!renameVal || !renameCat) return;
    const updated = items.map((i:any) => i.category === renameCat ? { ...i, category: renameVal } : i);
    saveItems(updated);
    saveCategories(categories.map(c => c === renameCat ? renameVal : c));
    toast('Category renamed');
    setRenameCat(null);
  };

  const doMerge = () => {
    if (!mergeCat || !mergeTarget) return;
    const updated = items.map((i:any) => i.category === mergeCat ? { ...i, category: mergeTarget } : i);
    saveItems(updated);
    saveCategories(categories.filter(c => c !== mergeCat));
    toast('Categories merged');
    setMergeCat(null);
  };

  const addCategory = () => {
    if (!newCat) return;
    if (categories.includes(newCat)) { toast('Category already exists', 'error'); return; }
    saveCategories([...categories, newCat]);
    setNewCat('');
    setShowNewCat(false);
    toast('Category added');
  };

  const deleteCat = (c:string) => {
    const count = items.filter((i:any)=>i.category===c).length;
    if (count>0) { toast('Cannot delete — has items', 'error'); return; }
    saveCategories(categories.filter(x=>x!==c));
    toast('Category deleted');
  };

  const downloadTemplate = () => {
    const csv = 'name,category,gst_rate,unit,initial_stock,low_stock_threshold,notes\nExample Item,Leno Bags,18,Bags,100,50,';
    const blob = new Blob([csv], { type:'text/csv' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'catalog_template.csv'; a.click();
  };

  return (
    <div className="p-4 md:p-6 transition-colors duration-200">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
        <h1 className="text-[20px] font-bold text-slate-800 dark:text-[#f8fafc] tracking-tight">Item Catalog</h1>
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <input type="file" accept=".csv" ref={fileRef} className="hidden" onChange={handleFileSelect} />
          <button onClick={()=>fileRef.current?.click()} className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-4 py-2 border border-slate-200/80 dark:border-slate-800/80 rounded-xl text-[12.5px] font-semibold text-slate-600 dark:text-[#f8fafc] bg-white dark:bg-[#131d31] hover:bg-slate-50 dark:hover:bg-slate-800/60 active:scale-[0.98] transition-all min-h-[44px]"><Upload size={14}/> Import CSV</button>
          <button onClick={handleExport} className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-4 py-2 border border-slate-200/80 dark:border-slate-800/80 rounded-xl text-[12.5px] font-semibold text-slate-600 dark:text-[#f8fafc] bg-white dark:bg-[#131d31] hover:bg-slate-50 dark:hover:bg-slate-800/60 active:scale-[0.98] transition-all min-h-[44px]"><Download size={14}/> Export CSV</button>
          <button onClick={openAdd} className="w-full sm:w-auto flex items-center justify-center gap-2 px-5 py-2 bg-primary text-white text-[13px] rounded-xl hover:bg-primary-hover font-bold active:scale-[0.98] transition-all min-h-[44px] shadow-md shadow-primary/10"><Plus size={16}/> Add Item</button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-col md:flex-row gap-1 bg-slate-50 dark:bg-[#0d1321] rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-1.5 mb-5 w-full md:w-fit">
        {(['all','active','inactive','categories'] as const).map(t => (
          <button key={t} onClick={()=>setTab(t)} className={`px-4 py-2 rounded-xl text-[12.5px] font-bold capitalize transition-all text-center w-full md:w-auto min-h-[40px] md:min-h-0 flex items-center justify-center ${tab===t?'bg-primary text-white shadow-sm':'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'}`}>
            {t === 'categories' ? <span className="flex items-center gap-1.5"><Layers size={13}/> Categories</span> : t}
          </button>
        ))}
      </div>

      {tab !== 'categories' && (
        <>
          <div className="flex flex-col md:flex-row md:items-center gap-3 mb-5">
            <div className="flex items-center gap-2.5 bg-white dark:bg-[#131d31] rounded-xl px-3.5 py-2 border border-slate-200/80 dark:border-slate-800/80 w-full md:max-w-sm focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/15 transition-all">
              <Search size={15} className="text-slate-400" />
              <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search items…" className="flex-1 outline-none text-[13.5px] bg-transparent text-slate-800 dark:text-[#f8fafc] placeholder:text-slate-450 dark:placeholder:text-slate-500" />
            </div>
            <select value={catFilter} onChange={e=>setCatFilter(e.target.value)} className="px-3.5 py-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800/80 text-[13px] font-semibold bg-white dark:bg-[#131d31] text-slate-700 dark:text-[#f8fafc] outline-none w-full md:w-auto min-h-[44px] focus:border-primary transition-all">
              <option value="">All Categories</option>
              {categories.map(c=><option key={c} value={c}>{c}</option>)}
            </select>
            <select value={gstFilter} onChange={e=>setGstFilter(e.target.value)} className="px-3.5 py-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800/80 text-[13px] font-semibold bg-white dark:bg-[#131d31] text-slate-700 dark:text-[#f8fafc] outline-none w-full md:w-auto min-h-[44px] focus:border-primary transition-all">
              <option value="">All GST</option>
              <option value="5">5%</option>
              <option value="18">18%</option>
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
                  <th className="text-left px-4 py-3 font-bold uppercase tracking-wider">GST</th>
                  <th className="text-right px-4 py-3 font-bold uppercase tracking-wider">Stock</th>
                  <th className="text-left px-4 py-3 font-bold uppercase tracking-wider">Status</th>
                  <th className="text-right px-4 py-3 font-bold uppercase tracking-wider">Actions</th>
                </tr></thead>
                <tbody>
                  {filtered.map((i:any)=>(
                    <tr key={i.id} className={`border-b border-slate-100 dark:border-slate-800/40 hover:bg-slate-50/50 dark:hover:bg-slate-900/30 transition-colors ${!i.is_active?'opacity-50':''}`}>
                      <td className="px-4 py-3 font-bold text-slate-850 dark:text-[#f8fafc] cursor-pointer hover:text-primary dark:hover:text-blue-400" onClick={()=>openEdit(i)}>{i.name}</td>
                      <td className="px-4 py-3 font-medium text-slate-500 dark:text-slate-400">{i.category}</td>
                      <td className="px-4 py-3 font-medium text-slate-500 dark:text-slate-400">{i.unit}</td>
                      <td className="px-4 py-3 font-semibold text-slate-655 dark:text-slate-350">{i.gst_rate}%</td>
                      <td className="px-4 py-3 text-right font-bold text-slate-850 dark:text-[#f8fafc]">{i.current_stock}</td>
                      <td className="px-4 py-3"><span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${i.is_active?'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20':'bg-slate-500/10 text-slate-600 dark:text-slate-450 border border-slate-500/20'}`}>{i.is_active?'Active':'Inactive'}</span></td>
                      <td className="px-4 py-3 text-right space-x-3.5 whitespace-nowrap">
                        <button onClick={()=>openEdit(i)} className="text-primary dark:text-blue-400 hover:underline font-bold text-[12px]">Edit</button>
                        <button onClick={()=>toggleActive(i)} className="text-slate-450 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 font-semibold text-[12px] transition-colors">{i.is_active?'Deactivate':'Activate'}</button>
                      </td>
                    </tr>
                  ))}
                  {filtered.length===0 && <tr><td colSpan={7} className="px-4 py-10 text-center text-slate-455 dark:text-slate-500 font-medium">No items found</td></tr>}
                </tbody>
              </table>
            </div>

            {/* Mobile Card View */}
            <div className="block md:hidden divide-y divide-slate-100 dark:divide-slate-800/60">
              {filtered.map((i:any)=>(
                <div key={i.id} className={`p-4 space-y-3 hover:bg-slate-50/40 dark:hover:bg-slate-900/20 transition-all duration-150 ${!i.is_active?'opacity-65':''}`}>
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-850 dark:text-[#f8fafc] text-[14.5px] cursor-pointer hover:text-primary" onClick={()=>openEdit(i)}>{i.name}</span>
                    <span className={`px-2.5 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider ${i.is_active?'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20':'bg-slate-500/10 text-slate-600 dark:text-slate-450 border border-slate-500/20'}`}>{i.is_active?'Active':'Inactive'}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-y-2.5 text-[12.5px] font-medium text-slate-600 dark:text-slate-350">
                    <div>
                      <div className="text-slate-400 dark:text-slate-555 text-[11px] uppercase tracking-wider mb-0.5">Category</div>
                      <div className="font-semibold text-slate-850 dark:text-[#f8fafc]">{i.category}</div>
                    </div>
                    <div>
                      <div className="text-slate-400 dark:text-slate-555 text-[11px] uppercase tracking-wider mb-0.5">GST</div>
                      <div className="font-bold text-slate-850 dark:text-[#f8fafc]">{i.gst_rate}%</div>
                    </div>
                    <div>
                      <div className="text-slate-400 dark:text-slate-555 text-[11px] uppercase tracking-wider mb-0.5">Stock</div>
                      <div className="font-bold text-slate-850 dark:text-[#f8fafc]">{i.current_stock} {i.unit}</div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-3 pt-2.5 border-t border-slate-100 dark:border-slate-800/40 mt-1">
                    <button onClick={() => {
                      const audits = storage.getItemAuditLog().filter((a: any) => a.item_id === i.id);
                      setAuditItem(i);
                    }} className="text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-[#f8fafc] font-bold text-[12px] min-h-[40px] px-2 flex items-center transition-colors">Dispatch History</button>
                    <button onClick={()=>toggleActive(i)} className="text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-[#f8fafc] font-bold text-[12px] min-h-[40px] px-2 flex items-center transition-colors">{i.is_active?'Deactivate':'Activate'}</button>
                    <button onClick={()=>openEdit(i)} className="px-4 py-1.5 bg-primary text-white hover:bg-primary-hover rounded-xl font-bold text-[12px] min-h-[40px] flex items-center justify-center active:scale-[0.98] transition-all shadow-sm">Edit</button>
                  </div>
                </div>
              ))}
              {filtered.length===0 && <div className="p-8 text-center text-slate-455 dark:text-slate-500 font-medium">No items found</div>}
            </div>
          </div>
        </>
      )}

      {tab === 'categories' && (
        <div className="bg-white dark:bg-[#161b22] rounded-2xl border border-slate-100 dark:border-[#21262d] p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-4 gap-3">
            <h2 className="text-[15px] font-semibold text-slate-800 dark:text-[#e6edf3]">Categories</h2>
            <button onClick={()=>setShowNewCat(true)} className="flex items-center justify-center gap-1 px-3 py-2 bg-[#2457ff] text-white text-[12px] rounded-lg w-full sm:w-auto min-h-[40px]"><Plus size={14}/> Add Category</button>
          </div>
          {showNewCat && (
            <div className="flex flex-col sm:flex-row gap-2 mb-4">
              <input value={newCat} onChange={e=>setNewCat(e.target.value)} placeholder="Category name" className="px-3 py-2.5 rounded-lg border border-slate-200 dark:border-[#30363d] text-[13px] outline-none flex-1 min-h-[44px] bg-transparent text-slate-800 dark:text-[#e6edf3] placeholder:text-slate-400 dark:placeholder:text-[#484f58]" onKeyDown={e=>e.key==='Enter'&&addCategory()} />
              <div className="flex gap-2 w-full sm:w-auto">
                <button onClick={addCategory} className="flex-1 sm:flex-initial px-3 py-2 bg-[#2457ff] text-white rounded-lg text-[12px] min-h-[44px]">Add</button>
                <button onClick={()=>setShowNewCat(false)} className="flex-1 sm:flex-initial px-3 py-2 text-slate-400 dark:text-[#7d8590] text-[12px] min-h-[44px]">Cancel</button>
              </div>
            </div>
          )}
          <div className="overflow-x-auto w-full">
            <table className="w-full text-[13px] min-w-[320px]">
              <thead><tr className="text-[11px] text-slate-500 dark:text-[#7d8590] border-b border-slate-100 dark:border-[#21262d]">
                <th className="text-left py-2 font-medium">Category Name</th>
                <th className="text-left py-2 font-medium">Active Items</th>
                <th className="text-right py-2 font-medium">Actions</th>
              </tr></thead>
              <tbody>
                {catCounts.map(cc=>(
                  <tr key={cc.name} className="border-b border-slate-50 dark:border-[#21262d]/60">
                    <td className="py-3">
                      {renameCat===cc.name ? (
                        <div className="flex gap-2"><input value={renameVal} onChange={e=>setRenameVal(e.target.value)} className="px-2 py-1 border border-slate-300 dark:border-[#30363d] rounded text-[13px] bg-transparent text-slate-800 dark:text-[#e6edf3]" onKeyDown={e=>e.key==='Enter'&&renameCategory()}/><button onClick={renameCategory} className="text-[#2457ff] text-[12px]">✓</button><button onClick={()=>setRenameCat(null)} className="text-slate-400 dark:text-[#7d8590] text-[12px]">✕</button></div>
                      ) : <span className="font-medium text-slate-800 dark:text-[#e6edf3]">{cc.name}</span>}
                    </td>
                    <td className="py-3 text-slate-500 dark:text-[#7d8590]">{cc.count}</td>
                    <td className="py-3 text-right space-x-3">
                      <button onClick={()=>{setRenameCat(cc.name);setRenameVal(cc.name);}} className="text-[#2457ff] hover:underline text-[12px]">Rename</button>
                      <button onClick={()=>{setMergeCat(cc.name);setMergeTarget('');}} className="text-slate-500 dark:text-[#7d8590] hover:underline text-[12px]">Merge</button>
                      {cc.count===0 && <button onClick={()=>deleteCat(cc.name)} className="text-red-500 dark:text-red-400 hover:underline text-[12px]">Delete</button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add/Edit Slide-over */}
      {slideOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={()=>setSlideOpen(false)} />
          <div className="relative w-full sm:w-[440px] bg-white dark:bg-[#131d31] h-full shadow-2xl border-l border-slate-200/80 dark:border-slate-800/80 overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800/60 sticky top-0 bg-white dark:bg-[#131d31] z-10">
              <h2 className="text-[16px] font-bold text-slate-850 dark:text-[#f8fafc] tracking-tight">{editItem?'Edit Item':'Add New Item'}</h2>
              <button onClick={()=>setSlideOpen(false)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-450 transition-colors"><X size={18}/></button>
            </div>
            <div className="p-6 space-y-4">
              <div><label className="text-[11px] font-bold text-slate-500 dark:text-slate-450 uppercase tracking-wider block mb-1">Item Name *</label>
                <input value={form.name} onChange={e=>setForm({...form, name:e.target.value})} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-[14px] outline-none focus:border-primary bg-slate-50/50 dark:bg-[#0d1321] text-slate-805 dark:text-[#f8fafc]" />
                {dupCheck && <div className="text-[11px] text-amber-600 mt-1 font-semibold">⚠ An item with this name already exists.</div>}
              </div>
              <div><label className="text-[11px] font-bold text-slate-500 dark:text-slate-450 uppercase tracking-wider block mb-1">Category *</label>
                <select value={form.category} onChange={e=>{if(e.target.value==='__new__'){setShowNewCat(true);}else setForm({...form, category:e.target.value});}} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-[14px] outline-none bg-slate-50/50 dark:bg-[#0d1321] text-slate-805 dark:text-[#f8fafc] focus:border-primary min-h-[44px]">
                  {categories.map(c=><option key={c} value={c}>{c}</option>)}
                  <option value="__new__">+ Create New Category</option>
                </select>
              </div>
              <div><label className="text-[11px] font-bold text-slate-500 dark:text-slate-450 uppercase tracking-wider block mb-2">GST Rate *</label>
                <div className="flex gap-5 font-semibold">
                  <label className="flex items-center gap-2 text-[13px] text-slate-805 dark:text-[#f8fafc] cursor-pointer"><input type="radio" checked={form.gst_rate===5} onChange={()=>setForm({...form, gst_rate:5})} className="accent-primary"/> 5%</label>
                  <label className="flex items-center gap-2 text-[13px] text-slate-805 dark:text-[#f8fafc] cursor-pointer"><input type="radio" checked={form.gst_rate===18} onChange={()=>setForm({...form, gst_rate:18})} className="accent-primary"/> 18%</label>
                </div>
                {editItem && editItem.gst_rate !== form.gst_rate && <div className="text-[11px] text-amber-650 dark:text-amber-400 font-semibold mt-1.5">This only affects new orders — existing challans are not changed.</div>}
              </div>
              <div><label className="text-[11px] font-bold text-slate-500 dark:text-slate-450 uppercase tracking-wider block mb-1">Unit *</label>
                <select value={form.unit} onChange={e=>setForm({...form, unit:e.target.value})} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-[14px] outline-none bg-slate-50/50 dark:bg-[#0d1321] text-slate-805 dark:text-[#f8fafc] focus:border-primary min-h-[44px]">
                  {UNITS.map(u=><option key={u}>{u}</option>)}
                </select>
              </div>
              {!editItem && (
                <div><label className="text-[11px] font-bold text-slate-500 dark:text-slate-450 uppercase tracking-wider block mb-1">Initial Stock</label>
                  <input type="number" value={form.initial_stock||''} onChange={e=>setForm({...form, initial_stock:Number(e.target.value)})} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-[14px] outline-none bg-slate-50/50 dark:bg-[#0d1321] text-slate-805 dark:text-[#f8fafc] focus:border-primary" />
                </div>
              )}
              <div><label className="text-[11px] font-bold text-slate-500 dark:text-slate-450 uppercase tracking-wider block mb-1">Low Stock Alert Threshold</label>
                <input type="number" value={form.low_stock_threshold||''} onChange={e=>setForm({...form, low_stock_threshold:Number(e.target.value)})} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-[14px] outline-none bg-slate-50/50 dark:bg-[#0d1321] text-slate-805 dark:text-[#f8fafc] focus:border-primary" />
              </div>
              <div><label className="text-[11px] font-bold text-slate-500 dark:text-slate-450 uppercase tracking-wider block mb-1">Notes (Internal)</label>
                <textarea value={form.notes} onChange={e=>setForm({...form, notes:e.target.value.slice(0,300)})} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-[14px] outline-none h-20 resize-none bg-slate-50/50 dark:bg-[#0d1321] text-slate-805 dark:text-[#f8fafc] focus:border-primary"/>
                <div className="text-[10px] text-slate-400 dark:text-slate-500 mt-1 font-semibold">{form.notes.length}/300</div>
              </div>
              <div className="flex items-center gap-3">
                <label className="text-[11px] font-bold text-slate-500 dark:text-slate-450 uppercase tracking-wider">Status</label>
                <button onClick={()=>setForm({...form, is_active:!form.is_active})} className={`px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider min-h-[32px] ${form.is_active?'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20':'bg-slate-500/10 text-slate-600 dark:text-slate-450 border border-slate-500/20'}`}>
                  {form.is_active?'Active':'Inactive'}
                </button>
              </div>
              {err && <div className="text-[12px] text-red-600 bg-red-500/10 border border-red-500/20 px-3 py-2 rounded-xl font-semibold">{err}</div>}
              <button onClick={saveItem} className="w-full py-3 bg-primary text-white rounded-xl font-bold hover:bg-primary-hover active:scale-[0.98] transition-all min-h-[44px] shadow-md shadow-primary/10">{editItem?'Update Item':'Save Item'}</button>
              {editItem && (
                <div className="pt-3.5 border-t border-slate-100 dark:border-slate-800/60 space-y-2.5 font-bold text-[12.5px]">
                  <button onClick={()=>setAuditItem(editItem)} className="text-primary dark:text-blue-400 hover:underline block py-2">View Change History</button>
                  {canDelete(editItem) && <button onClick={()=>{if(confirm('Are you sure you want to permanently delete "'+editItem.name+'"?')) deleteItem(editItem);}} className="block text-red-500 dark:text-red-400 hover:underline py-2">Delete Permanently</button>}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Merge modal */}
      {mergeCat && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={()=>setMergeCat(null)}/>
          <div className="relative bg-white dark:bg-[#131d31] rounded-2xl shadow-2xl border border-slate-200/80 dark:border-slate-800/80 w-full max-w-sm p-6 space-y-4">
            <h3 className="text-[16px] font-bold text-slate-850 dark:text-[#f8fafc] tracking-tight">Merge "{mergeCat}" into:</h3>
            <select value={mergeTarget} onChange={e=>setMergeTarget(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-[14px] outline-none bg-[#0d1321] text-slate-805 dark:text-[#f8fafc] focus:border-primary min-h-[44px]">
              <option value="">Select category…</option>
              {categories.filter(c=>c!==mergeCat).map(c=><option key={c} value={c}>{c}</option>)}
            </select>
            <p className="text-[12.5px] font-semibold text-slate-500 dark:text-slate-400">All items in "{mergeCat}" will be moved to the selected category.</p>
            <div className="flex justify-end gap-2.5">
              <button onClick={()=>setMergeCat(null)} className="px-4 py-2 border border-slate-250 dark:border-slate-800 text-slate-600 dark:text-slate-400 rounded-xl text-[12.5px] font-bold min-h-[40px] hover:bg-slate-50 dark:hover:bg-slate-800/50">Cancel</button>
              <button onClick={doMerge} disabled={!mergeTarget} className="px-4 py-2 bg-primary text-white rounded-xl text-[12.5px] font-bold disabled:opacity-50 min-h-[40px] hover:bg-primary-hover active:scale-[0.98] transition-all">Merge Categories</button>
            </div>
          </div>
        </div>
      )}

      {/* Import Preview Modal */}
      {importModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={()=>setImportModal(false)}/>
          <div className="relative bg-white dark:bg-[#131d31] rounded-2xl shadow-2xl border border-slate-200/80 dark:border-slate-800/80 w-full max-w-3xl max-h-[85vh] overflow-y-auto p-4 sm:p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800/50">
              <h3 className="text-[16px] font-bold text-slate-855 dark:text-[#f8fafc] tracking-tight">Import Preview</h3>
              <button onClick={()=>setImportModal(false)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-450 transition-colors"><X size={18}/></button>
            </div>
            <button onClick={downloadTemplate} className="text-[12.5px] text-primary dark:text-blue-400 hover:underline font-bold py-2">Download Template CSV</button>
            <div className="overflow-x-auto w-full">
              <table className="w-full text-[12px] min-w-[600px]">
                <thead><tr className="text-[10.5px] text-slate-500 dark:text-slate-400 border-b border-slate-200/80 dark:border-slate-800/80 bg-slate-50/60 dark:bg-slate-900/30">
                  <th className="text-left px-2 py-2 font-bold uppercase tracking-wider">Row</th>
                  <th className="text-left px-2 py-2 font-bold uppercase tracking-wider">Name</th>
                  <th className="text-left px-2 py-2 font-bold uppercase tracking-wider">Category</th>
                  <th className="text-left px-2 py-2 font-bold uppercase tracking-wider">GST</th>
                  <th className="text-left px-2 py-2 font-bold uppercase tracking-wider">Unit</th>
                  <th className="text-left px-2 py-2 font-bold uppercase tracking-wider">Stock</th>
                  <th className="text-left px-2 py-2 font-bold uppercase tracking-wider">Issues</th>
                </tr></thead>
                <tbody>
                  {importPreview.map((r:any)=>(
                    <tr key={r._row} className="border-b border-slate-100 dark:border-slate-800/40 text-slate-800 dark:text-[#f8fafc] hover:bg-slate-50/20 dark:hover:bg-slate-900/10 transition-colors">
                      <td className="px-2 py-2.5 font-bold text-slate-450 dark:text-slate-500">{r._row}</td>
                      <td className="px-2 py-2.5 font-semibold">{r.name}</td>
                      <td className="px-2 py-2.5 font-medium text-slate-500 dark:text-slate-400">{r.category}</td>
                      <td className="px-2 py-2.5 font-bold text-slate-655 dark:text-slate-350">{r.gst_rate}%</td>
                      <td className="px-2 py-2.5 font-medium text-slate-500 dark:text-slate-400">{r.unit}</td>
                      <td className="px-2 py-2.5 font-bold">{r.initial_stock||0}</td>
                      <td className="px-2 py-2.5 font-semibold text-[11.5px]">{r._issues.length===0?<span className="text-emerald-600 dark:text-emerald-400">✅ OK</span>:r._issues.map((i:string,idx:number)=><span key={idx} className="text-amber-600 dark:text-amber-400">⚠ {i} </span>)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex justify-end gap-2.5 flex-wrap pt-3 border-t border-slate-100 dark:border-slate-800/50">
              <button onClick={()=>setImportModal(false)} className="px-4 py-2 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 rounded-xl text-[12.5px] font-bold min-h-[40px] flex-1 sm:flex-initial hover:bg-slate-50 dark:hover:bg-slate-800/50">Cancel</button>
              <button onClick={doImport} className="px-4 py-2 bg-emerald-600 text-white rounded-xl text-[12.5px] font-bold hover:bg-emerald-700 min-h-[40px] flex-1 sm:flex-initial active:scale-[0.98] transition-all">Import {importPreview.filter(r=>!r._issues.some((i:string)=>i==='Name required'||i==='Category empty')).length} Items</button>
            </div>
          </div>
        </div>
      )}

      {/* Audit modal */}
      {auditItem && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={()=>setAuditItem(null)}/>
          <div className="relative bg-white dark:bg-[#131d31] rounded-2xl shadow-2xl border border-slate-200/80 dark:border-slate-800/80 w-full max-w-lg max-h-[70vh] overflow-y-auto p-4 sm:p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800/50">
              <h3 className="text-[16px] font-bold text-slate-855 dark:text-[#f8fafc] tracking-tight">Change History — {auditItem.name}</h3>
              <button onClick={()=>setAuditItem(null)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-450 transition-colors"><X size={18}/></button>
            </div>
            {itemAudit.length===0?<div className="text-slate-455 dark:text-slate-500 text-[13px] py-6 text-center font-medium">No history recorded</div>:
            <div className="space-y-4 py-2">
              {itemAudit.map((a:any)=>(
                <div key={a.id} className="border-l-2 border-primary pl-4 py-1">
                  <div className="text-[13px] text-slate-800 dark:text-[#f8fafc] font-bold capitalize">{a.action}</div>
                  <div className="text-[11px] text-slate-450 dark:text-slate-500 font-medium">{dayjs(a.changed_at).format('MMM DD, YYYY, hh:mm A')}</div>
                  {a.action==='updated' && a.old_values && a.new_values && (
                    <div className="text-[11.5px] text-slate-550 dark:text-slate-400 mt-2 font-medium bg-slate-50/50 dark:bg-slate-900/40 p-2 rounded-lg border border-slate-100 dark:border-slate-800/40 space-y-1">
                      {Object.keys(a.new_values).filter(k=>JSON.stringify(a.old_values[k])!==JSON.stringify(a.new_values[k])).map(k=>(
                        <div key={k} className="truncate"><span className="font-bold text-slate-655 dark:text-slate-350">{k}:</span> {JSON.stringify(a.old_values[k])} → {JSON.stringify(a.new_values[k])}</div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>}
          </div>
        </div>
      )}
    </div>
  );
}
