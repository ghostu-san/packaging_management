import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { storage } from '../../lib/storage';
import { SEED_ITEMS, SEED_CATEGORIES } from '../../lib/seedData';
import { uid, nowISO } from '../../lib/helpers';

export function FirstRunSetupPage() {
  const nav = useNavigate();
  const [form, setForm] = useState({ name:'', email:'', password:'', confirm:'' });
  const [err, setErr] = useState('');
  useEffect(()=>{
    if ((storage.getUsers()||[]).length > 0) nav('/login', { replace: true });
  }, [nav]);
  const submit = (e:React.FormEvent)=>{
    e.preventDefault();
    if (!form.name || form.name.length<2){ setErr('Enter full name'); return; }
    if (!form.email.includes('@')){ setErr('Enter valid email'); return; }
    if (form.password.length < 8){ setErr('Password must be at least 8 characters'); return; }
    if (form.password !== form.confirm){ setErr('Passwords do not match'); return; }
    // create admin
    const user = { id: uid(), name: form.name, email: form.email, password: form.password, role:'admin', is_active:true, created_at: nowISO() };
    storage.saveUsers([user]);
    // seed items
    const items = SEED_ITEMS.map(si => ({
      id: uid(), name: si.name, category: si.category, gst_rate: si.gst_rate, unit: si.unit,
      current_stock: Math.floor(Math.random() * 900) + 100, low_stock_threshold: 50, is_active: true, notes:'', created_at: nowISO()
    }));
    storage.saveItems(items);
    storage.saveCategories(SEED_CATEGORIES);
    // seed settings already default
    const settings = storage.getSettings();
    storage.saveSettings(settings);
    // seed dc counter
    storage.saveDCCounter(settings.dc_start_number - 1);
    storage.saveCustomers([]);
    storage.saveOrders([]);
    storage.saveOrderItems([]);
    storage.saveStockMovements([]);
    storage.saveDispatchLog([]);
    storage.saveItemAuditLog(items.map(it=>({
      id: uid(), item_id: it.id, item_name_snapshot: it.name, action: 'imported',
      changed_by: user.id, changed_at: nowISO(), old_values: {}, new_values: it
    })));
    nav('/login');
  };
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 px-4 transition-colors duration-200">
      <div className="w-full max-w-md bg-white dark:bg-[#131d31] rounded-[24px] shadow-[0_20px_50px_rgba(37,99,235,0.05)] dark:shadow-[0_20px_50px_rgba(0,0,0,0.25)] border border-slate-200/80 dark:border-slate-800/80 p-8 md:p-10">
        <div className="fraunces text-[32px] font-bold text-slate-900 dark:text-white tracking-tight">Vishal Brothers</div>
        <div className="text-[13px] font-medium text-slate-400 dark:text-slate-450 mb-6 tracking-wide">Initial setup — create your admin account</div>
        <form onSubmit={submit} className="space-y-4.5">
          <div>
            <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1">Full Name *</label>
            <input value={form.name} onChange={e=>setForm({...form, name:e.target.value})} className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0d1321] text-slate-800 dark:text-slate-200 text-[14px] outline-none focus:border-primary focus:ring-2 focus:ring-primary/15" />
          </div>
          <div>
            <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1">Email Address *</label>
            <input type="email" value={form.email} onChange={e=>setForm({...form, email:e.target.value})} className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0d1321] text-slate-800 dark:text-slate-200 text-[14px] outline-none focus:border-primary focus:ring-2 focus:ring-primary/15" />
          </div>
          <div>
            <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1">Password *</label>
            <input type="password" value={form.password} onChange={e=>setForm({...form, password:e.target.value})} className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0d1321] text-slate-800 dark:text-slate-200 text-[14px] outline-none focus:border-primary focus:ring-2 focus:ring-primary/15" />
          </div>
          <div>
            <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1">Confirm Password *</label>
            <input type="password" value={form.confirm} onChange={e=>setForm({...form, confirm:e.target.value})} className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0d1321] text-slate-800 dark:text-slate-200 text-[14px] outline-none focus:border-primary focus:ring-2 focus:ring-primary/15" />
          </div>
          {err && <div className="text-[12px] font-medium text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/20 border border-red-200/50 dark:border-red-900/30 px-4 py-2 rounded-xl">{err}</div>}
          <button className="w-full py-3 rounded-xl bg-primary text-white font-semibold shadow-md shadow-primary/15 hover:bg-primary-hover active:scale-[0.98] transition-all">Create Admin & Seed Catalog</button>
          <div className="text-[11px] text-slate-450 dark:text-slate-500 text-center leading-relaxed">This will automatically seed {SEED_ITEMS.length} packaging items into your catalog.</div>
        </form>
      </div>
    </div>
  );
}
