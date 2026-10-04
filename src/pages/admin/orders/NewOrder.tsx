import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../../../lib/supabase';
import { useToast } from '../../../components/ui/Toaster';
import {
  ArrowLeft, ArrowRight, Plus, Trash2, Search, Check, Loader2,
} from 'lucide-react';

type Customer    = { id: string; name: string; mobile: string; email?: string | null; address: string };
type CatalogItem = { id: string; item_name: string; gst_rate: number | null };
type LineItem    = { tempId: string; item_name: string; quantity: string; unit: string; gst_rate?: number | null };

export function NewOrderPage() {
  const nav = useNavigate();
  const toast = useToast();

  const [step, setStep] = useState(1);

  /* ── Customer step ────────────────────────────────────────── */
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [custLoading, setCustLoading] = useState(false);
  const [custSearch, setCustSearch] = useState('');
  const [custDropOpen, setCustDropOpen] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);

  const [showNewCust, setShowNewCust] = useState(false);
  const [newCustName, setNewCustName] = useState('');
  const [newCustEmail, setNewCustEmail] = useState('');
  const [newCustMobile, setNewCustMobile] = useState('');
  const [newCustAddress, setNewCustAddress] = useState('');

  const [editEmail, setEditEmail] = useState('');
  const [savingEmail, setSavingEmail] = useState(false);
  const [saveEmailError, setSaveEmailError] = useState('');

  /* ── Catalog (for item-name autocomplete) ─────────────────── */
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);

  useEffect(() => {
    supabase
      .from('item_catalog')
      .select('id, item_name, gst_rate')
      .eq('is_active', true)
      .order('item_name')
      .then(({ data }) => { if (data) setCatalog(data as CatalogItem[]); });
  }, []);

  /* ── Items step ───────────────────────────────────────────── */
  const [lineItems, setLineItems] = useState<LineItem[]>([
    { tempId: crypto.randomUUID(), item_name: '', quantity: '', unit: '', gst_rate: null },
  ]);
  // which row's suggestion dropdown is open
  const [openComboId, setOpenComboId] = useState<string | null>(null);
  const comboRefs = useRef<Record<string, HTMLDivElement | null>>({});

  /* ── Submit ───────────────────────────────────────────────── */
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  /* load customers once */
  useEffect(() => {
    const load = async () => {
      setCustLoading(true);
      const { data } = await supabase
        .from('customers')
        .select('id, name, mobile, email, address')
        .order('name');
      if (data) setCustomers(data as Customer[]);
      setCustLoading(false);
    };
    load();
  }, []);

  useEffect(() => {
    if (selectedCustomer) {
      setEditEmail(selectedCustomer.email || '');
      setSaveEmailError('');
    }
  }, [selectedCustomer]);

  const handleSaveEmail = async () => {
    if (!selectedCustomer || savingEmail) return;
    setSavingEmail(true);
    setSaveEmailError('');
    const trimmedEmail = editEmail.trim();
    const { error } = await supabase.rpc('update_customer_email', {
      p_customer_id: selectedCustomer.id,
      p_email: trimmedEmail,
    });
    if (error) {
      setSaveEmailError(error.message);
      setSavingEmail(false);
      return;
    }
    setCustomers(prev =>
      prev.map(c => (c.id === selectedCustomer.id ? { ...c, email: trimmedEmail } : c))
    );
    setSelectedCustomer(prev => (prev ? { ...prev, email: trimmedEmail } : null));
    setSavingEmail(false);
    toast('Customer email updated');
  };

  const filteredCustomers = useMemo(() => {
    if (!custSearch) return customers.slice(0, 20);
    const q = custSearch.toLowerCase();
    return customers
      .filter(c => c.name.toLowerCase().includes(q) || c.mobile.includes(q))
      .slice(0, 20);
  }, [custSearch, customers]);

  /* helpers */
  const addLine = () =>
    setLineItems(prev => [
      ...prev,
      { tempId: crypto.randomUUID(), item_name: '', quantity: '', unit: '', gst_rate: null },
    ]);

  const updateLine = (id: string, field: keyof LineItem, val: string) =>
    setLineItems(prev => prev.map(l => (l.tempId === id ? { ...l, [field]: val } : l)));

  const removeLine = (id: string) => {
    if (lineItems.length === 1) return;
    setLineItems(prev => prev.filter(l => l.tempId !== id));
  };

  /* catalog combobox helpers */
  const pickCatalogItem = useCallback((lineId: string, item: CatalogItem) => {
    setLineItems(prev =>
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
      // Split query by spaces to match multiple search terms client-side (e.g. "leno 20")
      const queryParts = q.split(/\s+/);
      return catalog.filter(c => {
        const itemName = c.item_name.toLowerCase();
        return queryParts.every(part => itemName.includes(part));
      });
    },
    [catalog]
  );

  /* validation */
  const hasCustomer = !!(
    (selectedCustomer && selectedCustomer.email) ||
    (showNewCust &&
      newCustName.trim() &&
      newCustEmail.trim() &&
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newCustEmail.trim()) &&
      (!newCustMobile || newCustMobile.length === 10))
  );
  const validLines = lineItems.filter(l => l.item_name.trim() && Number(l.quantity) > 0);
  const canSubmit = hasCustomer && validLines.length > 0;

  /* submit */
  const handleSubmit = async () => {
    if (!canSubmit || submitting) return;
    setSubmitting(true);
    setSubmitError('');

    const { data, error } = await supabase.rpc('create_order', {
      p_customer_id: selectedCustomer?.id ?? null,
      p_new_customer_name: !selectedCustomer ? newCustName.trim() : null,
      p_new_customer_mobile: !selectedCustomer ? (newCustMobile.trim() || null) : null,
      p_new_customer_email: !selectedCustomer ? newCustEmail.trim() : null,
      p_new_customer_address: !selectedCustomer ? (newCustAddress.trim() || null) : null,
      p_items: validLines.map(l => ({
        item_name: l.item_name.trim(),
        quantity: Number(l.quantity),
        unit: l.unit.trim() || null,
      })),
    });

    if (error) {
      setSubmitError(error.message);
      setSubmitting(false);
      return;
    }

    toast(`Order ${(data as any).order_number} created`);
    nav(`/orders/${(data as any).id}`);
  };

  /* ── Render ─────────────────────────────────────────────── */
  return (
    <div className="p-4 md:p-6 max-w-3xl mx-auto transition-colors duration-200">
      <button
        onClick={() => nav('/orders')}
        className="flex items-center gap-1.5 text-[13px] font-semibold text-slate-550 dark:text-slate-400 hover:text-primary dark:hover:text-blue-400 mb-4 transition-colors"
      >
        <ArrowLeft size={16} /> Back to Orders
      </button>

      {/* Step indicator */}
      <div className="flex items-center justify-between sm:justify-start gap-2 sm:gap-3 mb-6 bg-white dark:bg-[#131d31] px-4 sm:px-5 py-4 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl shadow-sm overflow-x-auto no-scrollbar">
        {[1, 2, 3].map(s => (
          <div key={s} className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div
              className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center text-[12px] sm:text-[13px] font-bold transition-all ${
                step >= s
                  ? 'bg-primary text-white shadow-md shadow-primary/15'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500'
              }`}
            >
              {step > s ? <Check size={14} /> : s}
            </div>
            <span
              className={`text-[12px] sm:text-[13px] font-semibold whitespace-nowrap ${
                step >= s ? 'text-slate-800 dark:text-[#f8fafc]' : 'text-slate-400 dark:text-slate-500'
              }`}
            >
              {s === 1 ? 'Customer' : s === 2 ? 'Items' : 'Review'}
            </span>
            {s < 3 && <div className="w-4 sm:w-10 h-[2px] bg-slate-200 dark:bg-slate-800 mx-1 sm:mx-0 shrink-0" />}
          </div>
        ))}
      </div>

      {/* ─── Step 1: Customer ─────────────────────────────────── */}
      {step === 1 && (
        <div className="bg-white dark:bg-[#131d31] rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-6 space-y-5 shadow-sm">
          <h2 className="text-[17px] font-bold text-slate-850 dark:text-[#f8fafc] tracking-tight">Select Customer</h2>

          {selectedCustomer ? (
            <div className="space-y-3">
              <div className="flex items-center gap-2 px-4 py-3 rounded-xl border border-blue-500/20 bg-blue-500/5 dark:bg-blue-500/5">
                <span className="flex-1 text-[13.5px] font-semibold text-slate-800 dark:text-blue-300">
                  {selectedCustomer.name} — {selectedCustomer.mobile} {selectedCustomer.email ? `(${selectedCustomer.email})` : ''}
                </span>
                <button
                  onClick={() => { setSelectedCustomer(null); setCustDropOpen(true); }}
                  className="text-[12.5px] text-primary dark:text-blue-400 hover:underline font-bold"
                >
                  Change
                </button>
              </div>

              {!selectedCustomer.email && (
                <div className="bg-amber-500/5 border border-amber-500/20 dark:border-amber-500/30 rounded-xl p-4 space-y-3">
                  <div className="text-[13px] font-bold text-amber-800 dark:text-amber-400">
                    Email Required (delivery confirmation is sent by email)
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="email"
                      placeholder="Customer Email *"
                      value={editEmail}
                      onChange={e => setEditEmail(e.target.value)}
                      className={`flex-1 px-3.5 py-2 rounded-lg border text-[16px] md:text-[14px] outline-none bg-white dark:bg-[#0d1321] text-slate-800 dark:text-[#f8fafc] ${
                        editEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(editEmail.trim())
                          ? 'border-red-500 focus:border-red-500 focus:ring-1 focus:ring-red-500/20'
                          : 'border-slate-200 dark:border-slate-800 focus:border-amber-500'
                      }`}
                    />
                    <button
                      onClick={handleSaveEmail}
                      disabled={savingEmail || !editEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(editEmail.trim())}
                      className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-[13px] font-bold disabled:opacity-50 transition-colors flex items-center gap-1.5 min-h-[44px]"
                    >
                      {savingEmail && <Loader2 size={13} className="animate-spin" />}
                      Save Email
                    </button>
                  </div>
                  {editEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(editEmail.trim()) && (
                    <span className="text-red-500 text-[11px] block font-semibold">
                      Please enter a valid email address
                    </span>
                  )}
                  {saveEmailError && (
                    <div className="text-red-600 dark:text-red-400 text-[12px] font-medium mt-1">
                      {saveEmailError}
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : !showNewCust ? (
            <div className="relative">
              <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0d1321] focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/15 transition-all">
                <Search size={15} className="text-slate-400" />
                <input
                  value={custSearch}
                  onChange={e => { setCustSearch(e.target.value); setCustDropOpen(true); }}
                  onFocus={() => setCustDropOpen(true)}
                  placeholder="Search customer by name or mobile…"
                  className="flex-1 outline-none text-[16px] md:text-[14px] bg-transparent text-slate-800 dark:text-[#f8fafc] placeholder:text-slate-400 dark:placeholder:text-slate-500"
                />
                {custLoading && <Loader2 size={15} className="animate-spin text-slate-400" />}
              </div>

              {custDropOpen && (
                <div className="absolute z-20 mt-1.5 w-full bg-white dark:bg-[#131d31] rounded-xl border border-slate-200 dark:border-slate-800 shadow-xl max-h-[260px] overflow-y-auto overflow-x-hidden">
                  {filteredCustomers.map(c => (
                    <button
                      key={c.id}
                      onClick={() => { setSelectedCustomer(c); setCustDropOpen(false); setCustSearch(''); }}
                      className="w-full text-left px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-900/50 border-b border-slate-100 dark:border-slate-800/40 last:border-b-0 transition-colors"
                    >
                      <div className="font-bold text-slate-800 dark:text-[#f8fafc] text-[13px]">{c.name}</div>
                      <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">{c.mobile} {c.email ? `• ${c.email}` : '• No email'}</div>
                    </button>
                  ))}
                  {filteredCustomers.length === 0 && !custLoading && (
                    <div className="px-4 py-3 text-[12px] text-slate-400 dark:text-slate-500 font-medium">No customers found</div>
                  )}
                  <button
                    onClick={() => { setShowNewCust(true); setCustDropOpen(false); }}
                    className="w-full text-left px-4 py-3 hover:bg-emerald-50 dark:hover:bg-emerald-950/20 text-emerald-600 dark:text-[#10b981] font-bold border-t border-slate-100 dark:border-slate-800/50 flex items-center gap-1.5 text-[13px] min-h-[44px]"
                  >
                    <Plus size={15} /> Add New Customer
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="bg-emerald-500/5 rounded-xl p-4 border border-emerald-500/20 dark:border-emerald-500/30 space-y-3">
              <div className="text-[13px] font-bold text-emerald-800 dark:text-[#10b981]">New Customer</div>
              <input
                placeholder="Name *"
                value={newCustName}
                onChange={e => setNewCustName(e.target.value)}
                className="w-full px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 text-[16px] md:text-[14px] outline-none bg-white dark:bg-[#0d1321] text-slate-800 dark:text-[#f8fafc] focus:border-emerald-500"
              />
              <div>
                <input
                  placeholder="Email *"
                  type="email"
                  value={newCustEmail}
                  onChange={e => setNewCustEmail(e.target.value)}
                  className={`w-full px-3.5 py-2 rounded-lg border text-[16px] md:text-[14px] outline-none bg-white dark:bg-[#0d1321] text-slate-800 dark:text-[#f8fafc] ${
                    newCustEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newCustEmail.trim())
                      ? 'border-red-500 focus:border-red-500 focus:ring-1 focus:ring-red-500/20'
                      : 'border-slate-200 dark:border-slate-800 focus:border-emerald-500'
                  }`}
                />
                {newCustEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newCustEmail.trim()) && (
                  <span className="text-red-500 text-[11px] mt-1 block font-semibold">
                    Please enter a valid email address
                  </span>
                )}
              </div>
              <div>
                <input
                  placeholder="Mobile (10 digits)"
                  inputMode="numeric"
                  value={newCustMobile}
                  onChange={e => setNewCustMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  className={`w-full px-3.5 py-2 rounded-lg border text-[16px] md:text-[14px] outline-none bg-white dark:bg-[#0d1321] text-slate-800 dark:text-[#f8fafc] ${
                    newCustMobile && newCustMobile.length !== 10
                      ? 'border-red-500 focus:border-red-500 focus:ring-1 focus:ring-red-500/20'
                      : 'border-slate-200 dark:border-slate-800 focus:border-emerald-500'
                  }`}
                />
                {newCustMobile && newCustMobile.length !== 10 && (
                  <span className="text-red-500 text-[11px] mt-1 block font-semibold">
                    Mobile number must be exactly 10 digits
                  </span>
                )}
              </div>
              <input
                placeholder="Address"
                value={newCustAddress}
                onChange={e => setNewCustAddress(e.target.value)}
                className="w-full px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 text-[16px] md:text-[14px] outline-none bg-white dark:bg-[#0d1321] text-slate-800 dark:text-[#f8fafc] focus:border-emerald-500"
              />
              <div className="flex gap-2 justify-end pt-1">
                <button
                  onClick={() => setShowNewCust(false)}
                  className="px-3 py-1.5 text-slate-500 dark:text-slate-400 text-[12px] font-semibold min-h-[44px]"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          <div className="flex justify-end pt-2">
            <button
              onClick={() => hasCustomer && setStep(2)}
              disabled={!hasCustomer}
              className={`flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl text-[13px] font-bold transition-all duration-200 ${
                hasCustomer
                  ? 'bg-primary text-white hover:bg-primary-hover shadow-md shadow-primary/10 active:scale-[0.98]'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed'
              }`}
            >
              Next: Add Items <ArrowRight size={15} />
            </button>
          </div>
        </div>
      )}

      {/* ─── Step 2: Items ─────────────────────────────────────── */}
      {step === 2 && (
        <div className="bg-white dark:bg-[#131d31] rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-6 space-y-5 shadow-sm">
          <h2 className="text-[17px] font-bold text-slate-850 dark:text-[#f8fafc] tracking-tight">Add Items</h2>

          <div className="space-y-3">
            {lineItems.map((l, idx) => (
              <div
                key={l.tempId}
                className="bg-slate-50/50 dark:bg-[#0d1321]/40 rounded-xl p-4 border border-slate-200/60 dark:border-slate-800/50"
              >
                <div className="flex items-center justify-between mb-3">
                  <span className="text-[11px] font-bold text-slate-450 dark:text-slate-500 uppercase tracking-wider">
                    Item {idx + 1}
                  </span>
                  {lineItems.length > 1 && (
                    <button
                      onClick={() => removeLine(l.tempId)}
                      className="p-1 min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/20 rounded-lg transition-colors"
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
                        updateLine(l.tempId, 'item_name', e.target.value);
                        // clear any previously matched gst_rate when user types freely
                        setLineItems(prev =>
                          prev.map(li =>
                            li.tempId === l.tempId ? { ...li, gst_rate: null } : li
                          )
                        );
                        setOpenComboId(l.tempId);
                      }}
                      onFocus={() => setOpenComboId(l.tempId)}
                      onBlur={() =>
                        // slight delay so click on suggestion fires first
                        setTimeout(() => setOpenComboId(id => (id === l.tempId ? null : id)), 150)
                      }
                      placeholder="e.g. Cardboard Box"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#161b22] text-slate-800 dark:text-[#f8fafc] text-[16px] md:text-[14px] outline-none focus:border-primary transition-colors"
                      autoComplete="off"
                    />

                    {/* GST hint pill — shown when a catalog item was matched */}
                    {l.gst_rate != null && (
                      <span className="mt-1 inline-flex items-center gap-1 text-[10.5px] font-semibold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800/50 rounded-full px-2 py-0.5">
                        {l.gst_rate}% GST
                      </span>
                    )}

                    {/* Suggestion dropdown */}
                    {openComboId === l.tempId && catalogSuggestions(l.item_name).length > 0 && (
                      <div className="absolute z-30 mt-1 left-0 right-0 sm:right-auto w-full sm:min-w-[350px] bg-white dark:bg-[#131d31] rounded-xl border border-slate-200 dark:border-slate-700 shadow-2xl max-h-72 overflow-y-auto overflow-x-hidden">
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
                      inputMode="numeric"
                      min="1"
                      value={l.quantity}
                      onChange={e => updateLine(l.tempId, 'quantity', e.target.value)}
                      placeholder="0"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#161b22] text-slate-800 dark:text-[#f8fafc] text-[16px] md:text-[14px] font-bold outline-none focus:border-primary"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-slate-450 dark:text-slate-500 uppercase tracking-wide block mb-1">
                      Unit
                    </label>
                    <input
                      value={l.unit}
                      onChange={e => updateLine(l.tempId, 'unit', e.target.value)}
                      placeholder="boxes, kg, pcs…"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#161b22] text-slate-800 dark:text-[#f8fafc] text-[16px] md:text-[14px] outline-none focus:border-primary"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>

          <button
            onClick={addLine}
            className="flex items-center gap-2 text-[13px] py-2 min-h-[44px] font-semibold text-primary dark:text-blue-400 hover:underline mt-1"
          >
            <Plus size={15} /> Add another item
          </button>

          <div className="flex justify-between pt-2">
            <button
              onClick={() => setStep(1)}
              className="flex items-center gap-1.5 px-5 py-2.5 min-h-[44px] border border-slate-200 dark:border-slate-800 rounded-xl text-[13px] font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-900/40 transition-all"
            >
              <ArrowLeft size={15} /> Back
            </button>
            <button
              onClick={() => validLines.length > 0 && setStep(3)}
              disabled={validLines.length === 0}
              className={`flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl text-[13px] font-bold transition-all duration-200 ${
                validLines.length > 0
                  ? 'bg-primary text-white hover:bg-primary-hover shadow-md shadow-primary/10 active:scale-[0.98]'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed'
              }`}
            >
              Review Order <ArrowRight size={15} />
            </button>
          </div>
        </div>
      )}

      {/* ─── Step 3: Review ────────────────────────────────────── */}
      {step === 3 && (
        <div className="bg-white dark:bg-[#131d31] rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-6 space-y-5 shadow-sm">
          <h2 className="text-[17px] font-bold text-slate-850 dark:text-[#f8fafc] tracking-tight">Review & Confirm</h2>

          {/* Customer summary */}
          <div className="bg-slate-50 dark:bg-[#0d1321] rounded-xl p-4 border border-slate-200/50 dark:border-slate-800/40 text-[13px] space-y-1">
            <div>
              <span className="text-slate-400 dark:text-slate-500 font-semibold">Customer: </span>
              <span className="font-bold text-slate-800 dark:text-[#f8fafc]">
                {selectedCustomer?.name || newCustName}
                {(selectedCustomer?.mobile || newCustMobile) &&
                  ` — ${selectedCustomer?.mobile || newCustMobile}`}
                {(selectedCustomer?.email || newCustEmail) &&
                  ` (${selectedCustomer?.email || newCustEmail})`}
              </span>
            </div>
            {!selectedCustomer && (
              <div className="text-[12px] text-emerald-600 dark:text-emerald-400 font-semibold">
                New customer (will be created automatically)
              </div>
            )}
          </div>

          {/* Items table */}
          <div className="overflow-x-auto border border-slate-100 dark:border-slate-800/60 rounded-xl">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="text-[11px] text-slate-500 dark:text-slate-400 border-b border-slate-200/80 dark:border-slate-800/80 bg-slate-50/60 dark:bg-slate-900/30">
                  <th className="text-left px-4 py-2.5 font-bold uppercase tracking-wider">Item</th>
                  <th className="text-left px-4 py-2.5 font-bold uppercase tracking-wider">Qty</th>
                  <th className="text-left px-4 py-2.5 font-bold uppercase tracking-wider">Unit</th>
                </tr>
              </thead>
              <tbody>
                {validLines.map(l => (
                  <tr key={l.tempId} className="border-b border-slate-100 dark:border-slate-800/40 font-medium">
                    <td className="px-4 py-3 text-slate-800 dark:text-[#f8fafc] font-bold">{l.item_name}</td>
                    <td className="px-4 py-3 font-bold text-slate-700 dark:text-slate-300">{l.quantity}</td>
                    <td className="px-4 py-3 text-slate-500 dark:text-slate-400">{l.unit || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="text-[12.5px] font-bold text-slate-500 dark:text-slate-400">
            Total: {validLines.length} item{validLines.length !== 1 ? 's' : ''},{' '}
            {validLines.reduce((s, l) => s + Number(l.quantity), 0)} units
          </div>

          {/* Error */}
          {submitError && (
            <div className="bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-800/40 rounded-xl px-4 py-3 text-[13px] text-red-600 dark:text-red-400 font-medium">
              {submitError}
            </div>
          )}

          <div className="flex justify-between pt-2">
            <button
              onClick={() => setStep(2)}
              className="flex items-center gap-1.5 px-5 py-2.5 min-h-[44px] border border-slate-200 dark:border-slate-800 rounded-xl text-[13px] font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-900/40 transition-all"
            >
              <ArrowLeft size={15} /> Back
            </button>
            <button
              onClick={handleSubmit}
              disabled={submitting || !canSubmit}
              className={`flex items-center gap-2 px-6 py-2.5 min-h-[44px] rounded-xl text-[13px] font-bold transition-all duration-200 ${
                !submitting && canSubmit
                  ? 'bg-primary text-white hover:bg-primary-hover shadow-md shadow-primary/10 active:scale-[0.98]'
                  : 'bg-slate-200 dark:bg-slate-700 text-slate-400 dark:text-slate-500 cursor-not-allowed'
              }`}
            >
              {submitting ? (
                <><Loader2 size={15} className="animate-spin" /> Creating…</>
              ) : (
                '✓ Confirm Order'
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
