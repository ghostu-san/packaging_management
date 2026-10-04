import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../../lib/supabase';
import { Search, Loader2, AlertCircle, RefreshCw, ChevronLeft, ChevronRight } from 'lucide-react';
import dayjs from 'dayjs';

/* ── Types ─────────────────────────────────────────────────── */
type AuditRow = {
  id: string;
  action: string;
  table_name: string | null;
  row_id: string | null;
  actor_id: string | null;
  details: any | null;
  at: string;
  profiles: { full_name: string } | null;
};

const ACTION_COLORS: Record<string, string> = {
  INSERT: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20',
  UPDATE: 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20',
  DELETE: 'bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20',
};

const PAGE_SIZE = 50;

/* ── Component ─────────────────────────────────────────────── */
export function AuditLogPage() {
  const [rows, setRows]             = useState<AuditRow[]>([]);
  const [orderCustomers, setOrderCustomers] = useState<Record<string, string>>({});
  const [loading, setLoading]       = useState(true);
  const [error, setError]           = useState('');
  const [search, setSearch]         = useState('');
  const [page, setPage]             = useState(0);

  const fetchAudit = useCallback(async () => {
    setLoading(true);
    setError('');

    const { data, error: err } = await supabase
      .from('audit_log')
      .select('*, profiles!actor_id(full_name)')
      .order('at', { ascending: false })
      .limit(500);

    if (err) {
      setError(err.message);
      setLoading(false);
      return;
    }

    const logs = (data ?? []) as unknown as AuditRow[];
    setRows(logs);

    // Fetch order customers
    const orderIds = logs
      .filter(r => r.table_name === 'orders' && r.row_id)
      .map(r => r.row_id as string);

    if (orderIds.length > 0) {
      const { data: orders } = await supabase
        .from('orders')
        .select('id, customers(name)')
        .in('id', orderIds);

      if (orders) {
        const map: Record<string, string> = {};
        orders.forEach((o: any) => {
          if (o.customers?.name) {
            map[o.id] = o.customers.name;
          }
        });
        setOrderCustomers(map);
      }
    }

    setLoading(false);
  }, []);

  useEffect(() => { fetchAudit(); }, [fetchAudit]);

  /* ── Filtering ─────────────────────────────────────────────── */
  const q = search.trim().toLowerCase();
  const filtered = rows.filter(r => {
    if (!q) return true;
    return (
      r.row_id?.toLowerCase().includes(q)            ||
      r.profiles?.full_name?.toLowerCase().includes(q) ||
      r.actor_id?.toLowerCase().includes(q)          ||
      r.action?.toLowerCase().includes(q)            ||
      r.table_name?.toLowerCase().includes(q)
    );
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage   = Math.min(page, totalPages - 1);
  const pageRows   = filtered.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

  /* ── Render ─────────────────────────────────────────────── */
  return (
    <div className="p-4 md:p-6 transition-colors duration-200">
      <div className="flex items-center justify-between mb-5 gap-3">
        <div>
          <h1 className="text-[20px] font-bold text-slate-800 dark:text-[#f8fafc] tracking-tight">Audit Log</h1>
          <p className="text-[12px] text-slate-500 dark:text-slate-400 mt-0.5 font-medium">
            Full event history — {rows.length} entries loaded
          </p>
        </div>
        <button
          onClick={fetchAudit}
          disabled={loading}
          className="p-2 rounded-xl border border-slate-200/80 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all disabled:opacity-50 min-h-[44px] min-w-[44px] flex items-center justify-center"
          title="Refresh"
        >
          {loading ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />}
        </button>
      </div>

      {/* ── Search ─────────────────────────────────────────────── */}
      <div className="mb-5">
        <div className="flex items-center gap-2.5 bg-white dark:bg-[#131d31] rounded-xl px-3.5 py-2 border border-slate-200/80 dark:border-slate-800/80 w-full md:max-w-md focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/15 transition-all duration-200">
          <Search size={15} className="text-slate-400 flex-shrink-0" />
          <input
            value={search}
            onChange={e => { setSearch(e.target.value); setPage(0); }}
            placeholder="Filter by order, actor, action, or table…"
            className="flex-1 outline-none text-[16px] md:text-[13.5px] bg-transparent text-slate-800 dark:text-[#f8fafc] placeholder:text-slate-450 dark:placeholder:text-slate-500"
          />
        </div>
      </div>

      {/* ── Table ─────────────────────────────────────────────── */}
      <div className="bg-white dark:bg-[#131d31] rounded-2xl border border-slate-200/80 dark:border-slate-800/80 overflow-hidden shadow-sm">
        {loading ? (
          <div className="flex items-center justify-center py-20 gap-3 text-slate-400">
            <Loader2 size={22} className="animate-spin" />
            <span className="text-[14px] font-medium">Loading audit log…</span>
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3 text-red-500">
            <AlertCircle size={24} />
            <span className="text-[14px] font-medium">{error}</span>
            <button onClick={fetchAudit} className="text-[12px] text-primary dark:text-blue-400 hover:underline font-semibold">Retry</button>
          </div>
        ) : (
          <>
            <div className="hidden md:block overflow-x-auto w-full">
              <table className="w-full text-[13px]">
                <thead>
                  <tr className="text-[11px] text-slate-500 dark:text-slate-400 border-b border-slate-200/80 dark:border-slate-800/80 bg-slate-50/60 dark:bg-slate-900/30">
                    <th className="text-left px-4 py-3 font-semibold uppercase tracking-wider">Timestamp</th>
                    <th className="text-left px-4 py-3 font-semibold uppercase tracking-wider">Action</th>
                    <th className="text-left px-4 py-3 font-semibold uppercase tracking-wider">Table</th>
                    <th className="text-left px-4 py-3 font-semibold uppercase tracking-wider">Order</th>
                    <th className="text-left px-4 py-3 font-semibold uppercase tracking-wider">Customer</th>
                    <th className="text-left px-4 py-3 font-semibold uppercase tracking-wider">Actor</th>
                  </tr>
                </thead>
                <tbody>
                  {pageRows.map((r, idx) => (
                    <tr
                      key={r.id ?? idx}
                      className="border-b border-slate-100 dark:border-slate-800/40 hover:bg-slate-50/50 dark:hover:bg-slate-900/30 transition-colors"
                    >
                      <td className="px-4 py-3 text-slate-500 dark:text-slate-400 font-medium whitespace-nowrap">
                        {dayjs(r.at).format('DD/MM/YY hh:mm:ss A')}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${ACTION_COLORS[r.action?.toUpperCase()] ?? 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'}`}>
                          {r.action}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-500 dark:text-slate-400 font-mono text-[11.5px]">
                        {r.table_name || '—'}
                      </td>
                      <td className="px-4 py-3">
                        {r.row_id ? (
                          r.table_name === 'orders' ? (
                            <Link
                              to={`/manager/orders/${r.row_id}`}
                              className="font-bold text-primary dark:text-blue-400 hover:underline font-mono text-[11.5px]"
                            >
                              {r.row_id.slice(0, 8)}…
                            </Link>
                          ) : (
                            <span className="font-mono text-[11.5px] text-slate-400">{r.row_id.slice(0, 8)}…</span>
                          )
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {r.row_id && r.table_name === 'orders' && orderCustomers[r.row_id] ? (
                          <Link
                            to={`/manager/orders/${r.row_id}`}
                            className="font-bold text-primary dark:text-blue-400 hover:underline"
                          >
                            {orderCustomers[r.row_id]}
                          </Link>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-700 dark:text-slate-300">
                        {r.profiles?.full_name ?? (r.actor_id ? <span className="font-mono text-[11px] text-slate-400">{r.actor_id.slice(0, 8)}…</span> : '—')}
                      </td>
                    </tr>
                  ))}
                  {pageRows.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-12 text-center text-slate-455 dark:text-slate-500 font-medium">
                        {q ? 'No entries match your filter' : 'No audit entries found'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Mobile Card View */}
            <div className="block md:hidden divide-y divide-slate-100 dark:divide-slate-800/60">
              {pageRows.map((r, idx) => (
                <div key={r.id ?? idx} className="p-4 space-y-3 hover:bg-slate-50/40 dark:hover:bg-slate-900/20 transition-all">
                  <div className="flex items-center justify-between">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${ACTION_COLORS[r.action?.toUpperCase()] ?? 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'}`}>
                      {r.action}
                    </span>
                    <span className="text-slate-500 dark:text-slate-400 font-medium whitespace-nowrap text-[11px]">
                        {dayjs(r.at).format('DD/MM/YY hh:mm A')}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-y-2.5 text-[12.5px] font-medium text-slate-650 dark:text-slate-350">
                    <div>
                      <div className="text-slate-400 dark:text-slate-500 text-[11px] uppercase tracking-wider">Table</div>
                      <div className="text-slate-800 dark:text-[#f8fafc] mt-0.5 font-mono text-[11.5px]">{r.table_name || '—'}</div>
                    </div>
                    <div>
                      <div className="text-slate-400 dark:text-slate-500 text-[11px] uppercase tracking-wider">Order</div>
                      <div className="text-slate-850 dark:text-[#f8fafc] mt-0.5">
                        {r.row_id ? (
                          r.table_name === 'orders' ? (
                            <Link
                              to={`/manager/orders/${r.row_id}`}
                              className="font-bold text-primary dark:text-blue-400 hover:underline font-mono text-[11.5px]"
                            >
                              {r.row_id.slice(0, 8)}…
                            </Link>
                          ) : (
                            <span className="font-mono text-[11.5px] text-slate-400">{r.row_id.slice(0, 8)}…</span>
                          )
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-400 dark:text-slate-500 text-[11px] uppercase tracking-wider">Customer</div>
                      <div className="text-slate-850 dark:text-[#f8fafc] mt-0.5">
                        {r.row_id && r.table_name === 'orders' && orderCustomers[r.row_id] ? (
                          <Link
                            to={`/manager/orders/${r.row_id}`}
                            className="font-bold text-primary dark:text-blue-400 hover:underline"
                          >
                            {orderCustomers[r.row_id]}
                          </Link>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </div>
                    </div>
                    <div className="col-span-2">
                      <div className="text-slate-400 dark:text-slate-500 text-[11px] uppercase tracking-wider">Actor</div>
                      <div className="text-slate-800 dark:text-[#f8fafc] mt-0.5 font-semibold">
                        {r.profiles?.full_name ?? (r.actor_id ? <span className="font-mono text-[11px] text-slate-400">{r.actor_id.slice(0, 8)}…</span> : '—')}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
              {pageRows.length === 0 && (
                <div className="p-8 text-center text-slate-450 dark:text-slate-500 text-[13px] font-medium">
                  {q ? 'No entries match your filter' : 'No audit entries found'}
                </div>
              )}
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between px-4 py-3 border-t border-slate-100 dark:border-slate-800/60">
                <span className="text-[12px] text-slate-500 dark:text-slate-400 font-medium">
                  {safePage * PAGE_SIZE + 1}–{Math.min((safePage + 1) * PAGE_SIZE, filtered.length)} of {filtered.length}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setPage(p => Math.max(0, p - 1))}
                    disabled={safePage === 0}
                    className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition-all min-h-[44px] min-w-[44px] flex items-center justify-center"
                  >
                    <ChevronLeft size={15} />
                  </button>
                  <span className="text-[12px] font-semibold text-slate-600 dark:text-slate-400 px-2">
                    {safePage + 1} / {totalPages}
                  </span>
                  <button
                    onClick={() => setPage(p => Math.min(totalPages - 1, p + 1))}
                    disabled={safePage >= totalPages - 1}
                    className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition-all min-h-[44px] min-w-[44px] flex items-center justify-center"
                  >
                    <ChevronRight size={15} />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
