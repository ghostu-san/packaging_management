import { useState } from 'react';
import { useApp } from '../../../context/AppContext';
import { useAuth } from '../../../context/AuthContext';
import { useToast } from '../../../components/ui/Toaster';
import { storage } from '../../../lib/storage';
import { uid, nowISO } from '../../../lib/helpers';
import { Link } from 'react-router-dom';
import { X, Download, Upload, Trash2, ArrowRight } from 'lucide-react';

export function SettingsPage() {
  const { settings, saveSettings, users, refreshAll } = useApp();
  const { user } = useAuth();
  const toast = useToast();
  const [companyForm, setCompanyForm] = useState({ ...settings });
  const [userModal, setUserModal] = useState(false);
  const [uf, setUf] = useState({ name: '', email: '', password: '', role: 'godown_worker', mobile: '' });
  const [resetPwModal, setResetPwModal] = useState<any>(null);
  const [resetPw, setResetPw] = useState('');
  const [nukeText, setNukeText] = useState('');
  const [nukeStep, setNukeStep] = useState(0);

  const saveCompany = () => {
    saveSettings(companyForm);
    toast('Settings saved');
  };

  const addUser = () => {
    if (!uf.name || !uf.email.includes('@') || uf.password.length < 8) {
      toast('Fill all required fields (password min 8 chars)', 'error');
      return;
    }
    const existing = storage.getUsers();
    if (existing.find((u: any) => u.email.toLowerCase() === uf.email.toLowerCase())) {
      toast('Email already in use', 'error');
      return;
    }
    storage.saveUsers([...existing, { id: uid(), name: uf.name, email: uf.email, password: uf.password, role: uf.role, mobile: uf.mobile, is_active: true, created_at: nowISO() }]);
    refreshAll();
    setUserModal(false);
    setUf({ name: '', email: '', password: '', role: 'godown_worker', mobile: '' });
    toast('User added');
  };

  const toggleUserActive = (u: any) => {
    if (u.id === user?.id) { toast('Cannot deactivate yourself', 'error'); return; }
    const all = storage.getUsers().map((x: any) => x.id === u.id ? { ...x, is_active: !x.is_active } : x);
    storage.saveUsers(all);
    refreshAll();
    toast(u.is_active ? 'User deactivated' : 'User activated');
  };

  const doResetPw = () => {
    if (resetPw.length < 8) { toast('Min 8 chars', 'error'); return; }
    const all = storage.getUsers().map((x: any) => x.id === resetPwModal.id ? { ...x, password: resetPw } : x);
    storage.saveUsers(all);
    refreshAll();
    setResetPwModal(null);
    setResetPw('');
    toast('Password reset');
  };

  const exportData = () => {
    const data = storage.exportAll();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'vb_backup_' + new Date().toISOString().split('T')[0] + '.json';
    a.click();
    toast('Data exported');
  };

  const importData = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = (e: any) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        try {
          const data = JSON.parse(ev.target?.result as string);
          if (confirm('This will overwrite all current data. Are you sure?')) {
            storage.importAll(data);
            refreshAll();
            toast('Data imported');
          }
        } catch {
          toast('Invalid file', 'error');
        }
      };
      reader.readAsText(file);
    };
    input.click();
  };

  const nukeAll = () => {
    if (nukeStep === 0) { setNukeStep(1); return; }
    if (nukeStep === 1) {
      if (nukeText !== 'DELETE') return;
      setNukeStep(2);
      return;
    }
    storage.nuke();
    window.location.href = '/setup';
  };

  return (
    <div className="p-4 md:p-6 max-w-4xl space-y-6 transition-colors duration-200">
      <h1 className="text-[20px] font-bold text-slate-800 dark:text-[#f8fafc] mb-1 tracking-tight">Settings</h1>

      {/* Company Settings */}
      <div className="bg-white dark:bg-[#131d31] rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-4 md:p-6 space-y-4 shadow-sm">
        <h2 className="text-[16px] font-bold text-slate-850 dark:text-[#f8fafc] tracking-tight">Company Settings</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="text-[12px] font-bold text-slate-500 dark:text-slate-450 uppercase tracking-wide block mb-1">Company Name</label>
            <input value={companyForm.company_name || ''} onChange={e => setCompanyForm({ ...companyForm, company_name: e.target.value })} className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0d1321] text-slate-800 dark:text-[#f8fafc] text-[14px] outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 transition-all" />
          </div>
          <div>
            <label className="text-[12px] font-bold text-slate-500 dark:text-slate-450 uppercase tracking-wide block mb-1">GST Number</label>
            <input value={companyForm.gst_number || ''} onChange={e => setCompanyForm({ ...companyForm, gst_number: e.target.value })} className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0d1321] text-slate-800 dark:text-[#f8fafc] text-[14px] outline-none font-mono focus:border-primary focus:ring-2 focus:ring-primary/15 transition-all" />
          </div>
          <div className="sm:col-span-2">
            <label className="text-[12px] font-bold text-slate-500 dark:text-slate-450 uppercase tracking-wide block mb-1">Address</label>
            <textarea value={companyForm.address || ''} onChange={e => setCompanyForm({ ...companyForm, address: e.target.value })} className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0d1321] text-slate-800 dark:text-[#f8fafc] text-[14px] outline-none h-20 resize-none focus:border-primary focus:ring-2 focus:ring-primary/15 transition-all" />
          </div>
          <div>
            <label className="text-[12px] font-bold text-slate-500 dark:text-slate-450 uppercase tracking-wide block mb-1">Mobile 1</label>
            <input value={companyForm.mobile_1 || ''} onChange={e => setCompanyForm({ ...companyForm, mobile_1: e.target.value })} className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0d1321] text-slate-800 dark:text-[#f8fafc] text-[14px] outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 transition-all" />
          </div>
          <div>
            <label className="text-[12px] font-bold text-slate-500 dark:text-slate-450 uppercase tracking-wide block mb-1">Mobile 2</label>
            <input value={companyForm.mobile_2 || ''} onChange={e => setCompanyForm({ ...companyForm, mobile_2: e.target.value })} className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0d1321] text-slate-800 dark:text-[#f8fafc] text-[14px] outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 transition-all" />
          </div>
          <div>
            <label className="text-[12px] font-bold text-slate-500 dark:text-slate-450 uppercase tracking-wide block mb-1">DC Number Prefix</label>
            <input value={companyForm.dc_prefix || ''} onChange={e => setCompanyForm({ ...companyForm, dc_prefix: e.target.value })} className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0d1321] text-slate-800 dark:text-[#f8fafc] text-[14px] outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 transition-all" />
          </div>
          <div>
            <label className="text-[12px] font-bold text-slate-500 dark:text-slate-450 uppercase tracking-wide block mb-1">DC Start Number</label>
            <input type="number" value={companyForm.dc_start_number || ''} onChange={e => setCompanyForm({ ...companyForm, dc_start_number: Number(e.target.value) })} className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0d1321] text-slate-800 dark:text-[#f8fafc] text-[14px] outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 transition-all" />
          </div>
        </div>
        <button onClick={saveCompany} className="w-full sm:w-auto px-5 py-2.5 bg-primary text-white rounded-xl text-[13px] font-bold hover:bg-primary-hover active:scale-[0.98] transition-all shadow-md shadow-primary/10">Save Company Settings</button>
      </div>

      {/* User Management */}
      <div className="bg-white dark:bg-[#131d31] rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-4 md:p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <h2 className="text-[16px] font-bold text-slate-850 dark:text-[#f8fafc] tracking-tight">User Management</h2>
          <button onClick={() => setUserModal(true)} className="w-full sm:w-auto px-4 py-2 bg-primary text-white text-[12.5px] font-bold rounded-xl hover:bg-primary-hover active:scale-[0.98] transition-all shadow-md shadow-primary/10">+ Add User</button>
        </div>
        
        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto w-full">
          <table className="w-full text-[13px]">
            <thead>
              <tr className="text-[11px] text-slate-500 dark:text-slate-400 border-b border-slate-200/85 dark:border-slate-800/80 bg-slate-50/60 dark:bg-slate-900/30">
                <th className="text-left px-4 py-2.5 font-bold uppercase tracking-wider">Name</th>
                <th className="text-left px-4 py-2.5 font-bold uppercase tracking-wider">Email</th>
                <th className="text-left px-4 py-2.5 font-bold uppercase tracking-wider">Role</th>
                <th className="text-left px-4 py-2.5 font-bold uppercase tracking-wider">Status</th>
                <th className="text-right px-4 py-2.5 font-bold uppercase tracking-wider">Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u: any) => (
                <tr key={u.id} className="border-b border-slate-100 dark:border-slate-800/40 hover:bg-slate-50/50 dark:hover:bg-slate-900/30 transition-colors font-medium">
                  <td className="px-4 py-3 text-slate-850 dark:text-[#f8fafc] font-bold">{u.name}</td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-350">{u.email}</td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${u.role === 'admin' ? 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400 border border-purple-200 dark:border-purple-800/50' : 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400 border border-blue-200 dark:border-blue-800/50'}`}>
                      {u.role === 'admin' ? 'Admin' : 'Godown Worker'}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${u.is_active !== false ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/50' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400 border border-slate-200 dark:border-slate-700'}`}>
                      {u.is_active !== false ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right space-x-3">
                    <button onClick={() => { setResetPwModal(u); setResetPw(''); }} className="text-primary dark:text-blue-400 hover:underline text-[12px] font-bold">Reset Password</button>
                    <button onClick={() => toggleUserActive(u)} className="text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 text-[12px] font-bold transition-colors">{u.is_active !== false ? 'Deactivate' : 'Activate'}</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Mobile Cards */}
        <div className="block md:hidden divide-y divide-slate-100 dark:divide-slate-800/60 mt-2">
          {users.map((u: any) => (
            <div key={u.id} className="py-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="font-bold text-slate-850 dark:text-[#f8fafc] text-[14px]">{u.name}</div>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${u.is_active !== false ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/50' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400 border border-slate-200 dark:border-slate-700'}`}>
                  {u.is_active !== false ? 'Active' : 'Inactive'}
                </span>
              </div>
              <div className="text-[12.5px] text-slate-600 dark:text-slate-400 font-medium">
                {u.email}
              </div>
              <div>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${u.role === 'admin' ? 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400 border border-purple-200 dark:border-purple-800/50' : 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400 border border-blue-200 dark:border-blue-800/50'}`}>
                  {u.role === 'admin' ? 'Admin' : 'Godown Worker'}
                </span>
              </div>
              <div className="flex justify-between pt-2 border-t border-slate-100 dark:border-slate-800/40">
                <button onClick={() => { setResetPwModal(u); setResetPw(''); }} className="text-primary dark:text-blue-400 hover:underline text-[12.5px] font-bold">Reset Password</button>
                <button onClick={() => toggleUserActive(u)} className="text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 text-[12.5px] font-bold transition-colors">{u.is_active !== false ? 'Deactivate' : 'Activate'}</button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Data Management */}
      <div className="bg-white dark:bg-[#131d31] rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-4 md:p-6 space-y-4 shadow-sm">
        <h2 className="text-[16px] font-bold text-slate-850 dark:text-[#f8fafc] tracking-tight">Data Management</h2>
        <div className="flex gap-3 flex-col sm:flex-row">
          <button onClick={exportData} className="w-full sm:w-auto flex items-center justify-center gap-2 px-4 py-2.5 border border-slate-200 dark:border-slate-700 rounded-xl text-[13px] font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"><Download size={15} /> Export All Data</button>
          <button onClick={importData} className="w-full sm:w-auto flex items-center justify-center gap-2 px-4 py-2.5 border border-slate-200 dark:border-slate-700 rounded-xl text-[13px] font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"><Upload size={15} /> Import Data</button>
        </div>
        <div className="border-t border-slate-100 dark:border-slate-800/60 pt-5 mt-5">
          {nukeStep === 0 && (
            <button onClick={nukeAll} className="w-full sm:w-auto flex items-center justify-center gap-2 px-4 py-2.5 border border-red-200 dark:border-red-900/50 text-red-600 dark:text-red-400 rounded-xl text-[13px] font-bold hover:bg-red-50 dark:hover:bg-red-950/20 transition-colors"><Trash2 size={15} /> Clear All Data</button>
          )}
          {nukeStep === 1 && (
            <div className="space-y-3 bg-red-50 dark:bg-red-950/20 p-4 rounded-xl border border-red-100 dark:border-red-900/30">
              <p className="text-[13px] text-red-700 dark:text-red-400 font-medium">This will delete ALL data. Type <strong className="font-bold">DELETE</strong> to confirm.</p>
              <input value={nukeText} onChange={e => setNukeText(e.target.value)} className="w-full sm:w-48 px-3 py-2.5 border border-red-300 dark:border-red-800/60 rounded-xl text-[14px] outline-none bg-white dark:bg-[#0d1321] text-slate-900 dark:text-slate-100 focus:border-red-500 focus:ring-2 focus:ring-red-500/20 transition-all" placeholder="Type DELETE" />
              <div className="flex gap-2">
                <button onClick={() => { setNukeStep(0); setNukeText(''); }} className="px-4 py-2.5 border border-slate-200 dark:border-slate-700 rounded-xl text-[13px] font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800">Cancel</button>
                <button onClick={nukeAll} disabled={nukeText !== 'DELETE'} className="px-4 py-2.5 bg-red-600 text-white rounded-xl text-[13px] font-bold disabled:opacity-50 hover:bg-red-700 transition-colors">Confirm</button>
              </div>
            </div>
          )}
          {nukeStep === 2 && (
            <div className="space-y-3 bg-red-50 dark:bg-red-950/20 p-4 rounded-xl border border-red-100 dark:border-red-900/30">
              <p className="text-[13px] text-red-700 dark:text-red-400 font-bold">Are you absolutely sure? This cannot be undone.</p>
              <div className="flex gap-2">
                <button onClick={() => { setNukeStep(0); setNukeText(''); }} className="px-4 py-2.5 border border-slate-200 dark:border-slate-700 rounded-xl text-[13px] font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800">Cancel</button>
                <button onClick={nukeAll} className="px-4 py-2.5 bg-red-700 text-white rounded-xl text-[13px] font-bold hover:bg-red-800 transition-colors">Yes, Delete Everything</button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Catalog shortcut */}
      <Link to="/catalog" className="block bg-white dark:bg-[#131d31] rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-5 hover:border-primary dark:hover:border-blue-500/50 transition-all shadow-sm">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-[15px] font-bold text-slate-850 dark:text-[#f8fafc] tracking-tight">Manage Item Catalog</h3>
            <p className="text-[13px] text-slate-500 dark:text-slate-400 mt-0.5 font-medium">Add, edit, or remove packaging items</p>
          </div>
          <ArrowRight size={18} className="text-slate-400 dark:text-slate-500" />
        </div>
      </Link>

      {/* Add User Modal */}
      {userModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm transition-opacity" onClick={() => setUserModal(false)} />
          <div className="relative bg-white dark:bg-[#131d31] rounded-2xl shadow-2xl w-full max-w-[400px] p-6 space-y-4 border border-slate-200/50 dark:border-slate-800 max-h-[90dvh] overflow-y-auto">
            <div className="flex justify-between items-center">
              <h3 className="text-[16px] font-bold text-slate-850 dark:text-[#f8fafc] tracking-tight">Add User</h3>
              <button onClick={() => setUserModal(false)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors"><X size={18} /></button>
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-450 uppercase tracking-wider block mb-1">Full Name *</label>
              <input value={uf.name} onChange={e => setUf({ ...uf, name: e.target.value })} className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0d1321] text-slate-800 dark:text-[#f8fafc] text-[14px] outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 transition-all" />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-450 uppercase tracking-wider block mb-1">Email *</label>
              <input type="email" value={uf.email} onChange={e => setUf({ ...uf, email: e.target.value })} className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0d1321] text-slate-800 dark:text-[#f8fafc] text-[14px] outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 transition-all" />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-450 uppercase tracking-wider block mb-1">Password * <span className="lowercase text-[10px]">(min 8 chars)</span></label>
              <input type="password" value={uf.password} onChange={e => setUf({ ...uf, password: e.target.value })} className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0d1321] text-slate-800 dark:text-[#f8fafc] text-[14px] outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 transition-all" />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-450 uppercase tracking-wider block mb-1">Role</label>
              <select value={uf.role} onChange={e => setUf({ ...uf, role: e.target.value })} className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0d1321] text-slate-800 dark:text-[#f8fafc] text-[14px] outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 transition-all appearance-none cursor-pointer">
                <option value="admin">Admin</option>
                <option value="godown_worker">Godown Worker</option>
              </select>
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-450 uppercase tracking-wider block mb-1">Mobile</label>
              <input value={uf.mobile} onChange={e => setUf({ ...uf, mobile: e.target.value })} className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0d1321] text-slate-800 dark:text-[#f8fafc] text-[14px] outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 transition-all" />
            </div>
            <button onClick={addUser} className="w-full py-3 bg-primary text-white rounded-xl font-bold hover:bg-primary-hover active:scale-[0.98] transition-all shadow-md shadow-primary/10 mt-2">Add User</button>
          </div>
        </div>
      )}

      {/* Reset Password Modal */}
      {resetPwModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm transition-opacity" onClick={() => setResetPwModal(null)} />
          <div className="relative bg-white dark:bg-[#131d31] rounded-2xl shadow-2xl w-full max-w-[360px] p-6 space-y-4 border border-slate-200/50 dark:border-slate-800 max-h-[90dvh] overflow-y-auto">
            <h3 className="text-[16px] font-bold text-slate-850 dark:text-[#f8fafc] tracking-tight">Reset Password</h3>
            <p className="text-[12.5px] text-slate-500 dark:text-slate-400 font-medium -mt-2 mb-2">For user <span className="font-bold text-slate-700 dark:text-slate-300">{resetPwModal.name}</span></p>
            <div>
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-450 uppercase tracking-wider block mb-1">New Password *</label>
              <input type="password" value={resetPw} onChange={e => setResetPw(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0d1321] text-slate-800 dark:text-[#f8fafc] text-[14px] outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 transition-all" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setResetPwModal(null)} className="px-4 py-2 border border-slate-200 dark:border-slate-700 rounded-xl text-[13px] font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors">Cancel</button>
              <button onClick={doResetPw} className="px-4 py-2 bg-primary text-white rounded-xl text-[13px] font-bold hover:bg-primary-hover transition-colors">Reset</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
