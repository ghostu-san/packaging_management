import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../../../context/AppContext';
import { useToast } from '../../../components/ui/Toaster';
import { uid, nowISO, validateGST } from '../../../lib/helpers';
import { Plus, Search, X } from 'lucide-react';

export function CustomerListPage() {
  const { customers, orders, saveCustomers } = useApp();
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [slideOpen, setSlideOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState({ name: '', mobile: '', address: '', city: '', gst_number: '', notes: '' });
  const [err, setErr] = useState('');

  const filtered = customers.filter((c: any) =>
    c.name.toLowerCase().includes(search.toLowerCase()) ||
    c.mobile.includes(search)
  );

  const orderCount = (id: string) => orders.filter((o: any) => o.customer_id === id).length;

  const openAdd = () => { setEditId(null); setForm({ name: '', mobile: '', address: '', city: '', gst_number: '', notes: '' }); setErr(''); setSlideOpen(true); };
  const openEdit = (c: any) => { setEditId(c.id); setForm({ name: c.name, mobile: c.mobile, address: c.address || '', city: c.city || '', gst_number: c.gst_number || '', notes: c.notes || '' }); setErr(''); setSlideOpen(true); };

  const save = () => {
    if (!form.name || form.name.length < 2) { setErr('Name must be at least 2 characters'); return; }
    if (!/^\d{10}$/.test(form.mobile)) { setErr('Mobile must be exactly 10 digits'); return; }
    if (form.gst_number && !validateGST(form.gst_number)) { setErr('Invalid GST format'); return; }

    if (editId) {
      const updated = customers.map((c: any) => c.id === editId ? { ...c, ...form } : c);
      saveCustomers(updated);
      toast('Customer updated');
    } else {
      const newC = { id: uid(), ...form, created_at: nowISO() };
      saveCustomers([...customers, newC]);
      toast('Customer added');
    }
    setSlideOpen(false);
  };

  return (
    <div className="p-4 md:p-6 transition-colors duration-200">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
        <h1 className="text-[20px] font-bold text-slate-800 dark:text-[#f8fafc] tracking-tight">Customers</h1>
        <button onClick={openAdd} className="flex items-center justify-center gap-2 px-4 py-2.5 bg-primary text-white text-[13px] rounded-xl hover:bg-primary-hover active:scale-[0.98] transition-all w-full sm:w-auto font-semibold min-h-[44px] shadow-md shadow-primary/10"><Plus size={16} /> Add Customer</button>
      </div>

      <div className="flex items-center gap-2.5 mb-4 bg-white dark:bg-[#131d31] rounded-xl px-3.5 py-2 border border-slate-200/80 dark:border-slate-800/80 w-full md:max-w-md focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/15 focus-within:bg-white dark:focus-within:bg-slate-950 transition-all duration-200">
        <Search size={15} className="text-slate-400" />
        <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search by name or mobile…" className="flex-1 outline-none text-[13.5px] bg-transparent text-slate-800 dark:text-[#f8fafc] placeholder:text-slate-450 dark:placeholder:text-slate-500" />
      </div>

      <div className="bg-white dark:bg-[#131d31] rounded-2xl border border-slate-200/80 dark:border-slate-800/80 overflow-hidden shadow-sm">
        {/* Desktop View */}
        <div className="hidden md:block overflow-x-auto w-full">
          <table className="w-full text-[13px]">
            <thead><tr className="text-[11px] text-slate-500 dark:text-slate-400 border-b border-slate-200/85 dark:border-slate-800/80 bg-slate-50/60 dark:bg-slate-900/30">
              <th className="text-left px-4 py-3 font-semibold uppercase tracking-wider">Name</th>
              <th className="text-left px-4 py-3 font-semibold uppercase tracking-wider">Mobile</th>
              <th className="text-left px-4 py-3 font-semibold uppercase tracking-wider">City</th>
              <th className="text-left px-4 py-3 font-semibold uppercase tracking-wider">GST No.</th>
              <th className="text-left px-4 py-3 font-semibold uppercase tracking-wider">Orders</th>
              <th className="text-right px-4 py-3 font-semibold uppercase tracking-wider">Actions</th>
            </tr></thead>
            <tbody>
              {filtered.map((c: any) => (
                <tr key={c.id} className="border-b border-slate-100 dark:border-slate-800/40 hover:bg-slate-50/50 dark:hover:bg-slate-900/30 transition-colors">
                  <td className="px-4 py-3 font-bold text-slate-800 dark:text-[#f8fafc]"><Link to={`/customers/${c.id}`} className="text-primary dark:text-blue-400 hover:underline">{c.name}</Link></td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-350 font-medium">{c.mobile}</td>
                  <td className="px-4 py-3 text-slate-500 dark:text-slate-400 font-medium">{c.city || '—'}</td>
                  <td className="px-4 py-3 text-slate-500 dark:text-slate-400 font-mono text-[12px]">{c.gst_number || '—'}</td>
                  <td className="px-4 py-3 text-slate-500 dark:text-slate-400 font-medium">{orderCount(c.id)}</td>
                  <td className="px-4 py-3 text-right">
                    <button onClick={() => openEdit(c)} className="text-primary dark:text-blue-400 hover:underline font-bold text-[12px]">Edit</button>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && <tr><td colSpan={6} className="px-4 py-10 text-center text-slate-450 dark:text-slate-500 font-medium">No customers found</td></tr>}
            </tbody>
          </table>
        </div>

        {/* Mobile Card View */}
        <div className="block md:hidden divide-y divide-slate-100 dark:divide-slate-800/60">
          {filtered.map((c: any) => (
            <div key={c.id} className="p-4 space-y-3 hover:bg-slate-50/40 dark:hover:bg-slate-900/20 transition-all duration-150">
              <div className="flex items-center justify-between">
                <Link to={`/customers/${c.id}`} className="font-bold text-slate-800 dark:text-[#f8fafc] text-[14.5px] hover:text-primary dark:hover:text-blue-400 transition-colors">{c.name}</Link>
                <span className="text-[11.5px] font-semibold bg-primary/10 text-primary dark:bg-blue-400/10 dark:text-blue-400 px-2 py-0.5 rounded-full border border-primary/10 dark:border-blue-400/15">{orderCount(c.id)} orders</span>
              </div>
              <div className="grid grid-cols-2 gap-y-2.5 text-[12.5px] font-medium text-slate-650 dark:text-slate-350">
                <div>
                  <div className="text-slate-400 dark:text-slate-500 text-[11px] uppercase tracking-wider">Mobile</div>
                  <div className="text-slate-800 dark:text-[#f8fafc] mt-0.5 font-semibold">{c.mobile}</div>
                </div>
                <div>
                  <div className="text-slate-400 dark:text-slate-500 text-[11px] uppercase tracking-wider">City</div>
                  <div className="text-slate-850 dark:text-[#f8fafc] mt-0.5">{c.city || '—'}</div>
                </div>
                <div className="col-span-2">
                  <div className="text-slate-400 dark:text-slate-500 text-[11px] uppercase tracking-wider">GST No.</div>
                  <div className="text-slate-800 dark:text-[#f8fafc] mt-0.5 font-mono text-[12px]">{c.gst_number || '—'}</div>
                </div>
              </div>
              <div className="flex justify-end pt-2.5 border-t border-slate-100 dark:border-slate-800/40 mt-1">
                <button onClick={() => openEdit(c)} className="px-4 py-1.5 bg-primary/10 text-primary hover:bg-primary/20 dark:bg-blue-400/10 dark:text-blue-450 dark:hover:bg-blue-400/20 rounded-xl font-bold text-[12px] min-h-[40px] flex items-center justify-center transition-all duration-200">Edit Customer</button>
              </div>
            </div>
          ))}
          {filtered.length === 0 && <div className="p-8 text-center text-slate-450 dark:text-slate-500 text-[13px] font-medium">No customers found</div>}
        </div>
      </div>

      {slideOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="absolute inset-0 bg-slate-950/40 backdrop-blur-sm transition-opacity" onClick={() => setSlideOpen(false)} />
          <div className="relative w-full sm:w-[440px] bg-white dark:bg-[#131d31] h-full shadow-2xl overflow-y-auto border-l border-slate-200/80 dark:border-slate-800/80 flex flex-col transition-transform duration-300">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-850 shrink-0">
              <h2 className="text-[16px] font-bold text-slate-850 dark:text-[#f8fafc] tracking-tight">{editId ? 'Edit Customer' : 'Add Customer'}</h2>
              <button onClick={() => setSlideOpen(false)} className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"><X size={18} /></button>
            </div>
            <div className="p-6 space-y-4 flex-1">
              <div><label className="text-[11px] font-semibold text-slate-500 dark:text-slate-450 uppercase tracking-wider block mb-1">Full Name *</label>
                <input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0d1321] text-slate-800 dark:text-[#f8fafc] text-[14px] outline-none focus:border-primary focus:ring-2 focus:ring-primary/15" />
              </div>
              <div><label className="text-[11px] font-semibold text-slate-500 dark:text-slate-450 uppercase tracking-wider block mb-1">Mobile *</label>
                <input value={form.mobile} onChange={e => setForm({ ...form, mobile: e.target.value.replace(/\D/g, '').slice(0, 10) })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0d1321] text-slate-800 dark:text-[#f8fafc] text-[14px] outline-none focus:border-primary focus:ring-2 focus:ring-primary/15" />
              </div>
              <div><label className="text-[11px] font-semibold text-slate-500 dark:text-slate-450 uppercase tracking-wider block mb-1">Address</label>
                <textarea value={form.address} onChange={e => setForm({ ...form, address: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0d1321] text-slate-800 dark:text-[#f8fafc] text-[14px] outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 h-20 resize-none" />
              </div>
              <div><label className="text-[11px] font-semibold text-slate-500 dark:text-slate-450 uppercase tracking-wider block mb-1">City</label>
                <input value={form.city} onChange={e => setForm({ ...form, city: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0d1321] text-slate-800 dark:text-[#f8fafc] text-[14px] outline-none focus:border-primary focus:ring-2 focus:ring-primary/15" />
              </div>
              <div><label className="text-[11px] font-semibold text-slate-500 dark:text-slate-450 uppercase tracking-wider block mb-1">GST Number</label>
                <input value={form.gst_number} onChange={e => setForm({ ...form, gst_number: e.target.value.toUpperCase() })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0d1321] text-slate-800 dark:text-[#f8fafc] text-[14px] outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 font-mono" />
              </div>
              <div><label className="text-[11px] font-semibold text-slate-500 dark:text-slate-450 uppercase tracking-wider block mb-1">Notes</label>
                <textarea value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value.slice(0, 300) })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0d1321] text-slate-800 dark:text-[#f8fafc] text-[14px] outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 h-20 resize-none" />
                <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-1.5 font-medium">{form.notes.length}/300</div>
              </div>
              {err && <div className="text-[12px] font-medium text-red-650 dark:text-red-400 bg-red-50 dark:bg-red-950/20 border border-red-200/50 dark:border-red-900/30 px-3.5 py-2.5 rounded-xl">{err}</div>}
              <button onClick={save} className="w-full py-3.5 bg-primary text-white rounded-xl font-bold hover:bg-primary-hover active:scale-[0.98] transition-all min-h-[44px] shadow-md shadow-primary/10"> {editId ? 'Update Customer' : 'Save Customer'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
