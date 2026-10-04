import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { useToast } from '../../components/ui/Toaster';
import { useAuth } from '../../context/AuthContext';
import { 
  ArrowLeft, 
  Check, 
  Loader2, 
  AlertCircle, 
  RefreshCw, 
  ShieldAlert, 
  Mail, 
  Lock, 
  Clock, 
  Send 
} from 'lucide-react';
import dayjs from 'dayjs';

type OrderItem = { id: string; item_name: string; quantity: number; unit: string | null };
type Order = {
  id: string;
  order_number: string;
  status: string;
  delivered_at: string | null;
  customers: { name: string; mobile: string; address: string; email?: string } | null;
  order_items: OrderItem[];
};

type OtpStatus = {
  exists: boolean;
  expires_at?: string;
  expired?: boolean;
  attempts_remaining?: number;
  locked?: boolean;
  verified?: boolean;
  resends_left?: number;
  resend_available_at?: string;
};

export function PackingOrderPage() {
  const { id } = useParams<{ id: string }>();
  const nav = useNavigate();
  const toast = useToast();
  const { profile } = useAuth();

  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Packager configuration state
  const [packConfig, setPackConfig] = useState<Record<string, { boxSize: string; quantity: number }>>({});
  const [packing, setPacking] = useState(false);
  const [boxSizes, setBoxSizes] = useState<{ id: string; label: string }[]>([]);

  // Delivery OTP confirmation state
  const [otpStatus, setOtpStatus] = useState<OtpStatus | null>(null);
  const [otpLoading, setOtpLoading] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpError, setOtpError] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendCountdown, setResendCountdown] = useState(0);

  const [otpRequired, setOtpRequired] = useState(true);
  const [confirmingWithoutOtp, setConfirmingWithoutOtp] = useState(false);

  const isDelivery = profile?.role === 'delivery';
  const queuePath = isDelivery ? '/delivery/queue' : '/packing';
  const queueLabel = isDelivery ? 'Back to Delivery Queue' : 'Back to Packing Queue';

  const fetchOrder = async () => {
    if (!id) return;
    setLoading(true);
    setError('');

    // Fetch feature flag status
    const { data: flagData } = await supabase
      .from('feature_flags')
      .select('enabled')
      .eq('key', 'otp_delivery_required')
      .single();
    
    setOtpRequired(flagData?.enabled ?? true);

    // Fetch box sizes dynamically
    const { data: sizesData } = await supabase
      .from('box_sizes')
      .select('id, label')
      .eq('is_active', true)
      .order('sort_order');

    const sizes = sizesData || [];
    setBoxSizes(sizes);
    const defaultBoxSizeId = sizes.find(s => s.label.toLowerCase().includes('standard'))?.id || sizes[0]?.id || '';

    const { data, error: err } = await supabase
      .from('orders')
      .select('*, customers(*), order_items(*)')
      .eq('id', id)
      .single();

    if (err) {
      setError(err.message);
    } else {
      const o = data as unknown as Order;
      setOrder(o);
      
      // Initialize default box assignment for packager
      const initConfig: Record<string, { boxSize: string; quantity: number }> = {};
      o.order_items.forEach(item => {
        initConfig[item.id] = { boxSize: defaultBoxSizeId, quantity: 1 };
      });
      setPackConfig(initConfig);
    }
    setLoading(false);
  };

  const fetchOtpStatus = async (showLoading = false) => {
    if (!id) return;
    if (showLoading) setOtpLoading(true);
    const { data, error: err } = await supabase.rpc('get_otp_status', {
      p_order_id: id
    });
    if (err) {
      console.error('Error fetching OTP status:', err);
    } else {
      setOtpStatus(data as OtpStatus);
    }
    if (showLoading) setOtpLoading(false);
  };

  // Initial load of order
  useEffect(() => {
    if (profile) {
      fetchOrder();
    }
  }, [id, profile]);

  // Handle OTP polling for delivery when OTP doesn't exist
  useEffect(() => {
    let interval: any = null;
    if (id && order && order.status === 'dispatched' && isDelivery) {
      fetchOtpStatus(true);

      interval = setInterval(() => {
        setOtpStatus(prev => {
          if (!prev || !prev.exists) {
            fetchOtpStatus(false);
          }
          return prev;
        });
      }, 4000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [id, order?.status, isDelivery]);

  // Client-side countdown for OTP resend available time
  useEffect(() => {
    if (!otpStatus || !otpStatus.resend_available_at) {
      setResendCountdown(0);
      return;
    }

    const updateCountdown = () => {
      const availableAt = new Date(otpStatus.resend_available_at!).getTime();
      const now = new Date().getTime();
      const diffSeconds = Math.max(0, Math.ceil((availableAt - now) / 1000));
      setResendCountdown(diffSeconds);
    };

    updateCountdown();
    const timer = setInterval(updateCountdown, 1000);
    return () => clearInterval(timer);
  }, [otpStatus?.resend_available_at]);

  const updateConfig = (itemId: string, field: 'boxSize' | 'quantity', value: any) => {
    setPackConfig(prev => ({
      ...prev,
      [itemId]: {
        ...prev[itemId],
        [field]: value,
      },
    }));
  };

  const handlePackComplete = async () => {
    if (!order || packing) return;
    setPacking(true);

    const itemsPayload = order.order_items.map(item => ({
      order_item_id: item.id,
      box_size_id: packConfig[item.id]?.boxSize || '',
      box_quantity: Number(packConfig[item.id]?.quantity || 1),
    }));

    const { error: err } = await supabase.rpc('mark_order_packed', {
      p_order_id: order.id,
      p_items: itemsPayload,
    });

    if (err) {
      toast(err.message, 'error');
      setPacking(false);
    } else {
      toast(`Order ${order.order_number} marked as packed`);
      nav('/packing');
    }
  };

  const getLocation = (): Promise<{ lat: number; lng: number; accuracy: number } | null> => {
    return new Promise((resolve) => {
      if (!navigator.geolocation) return resolve(null);
      navigator.geolocation.getCurrentPosition(
        (pos) => resolve({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy
        }),
        () => resolve(null),   // permission denied / failed -- don't block delivery
        { timeout: 5000 }
      );
    });
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (verifying || otpCode.length !== 6 || !id) return;
    setVerifying(true);
    setOtpError('');

    const loc = await getLocation();
    const { data, error: err } = await supabase.rpc('verify_order_otp', {
      p_order_id: id,
      p_code: otpCode,
      p_lat: loc?.lat ?? null,
      p_lng: loc?.lng ?? null,
      p_accuracy: loc?.accuracy ?? null
    });

    if (err) {
      setOtpError(err.message);
      setVerifying(false);
    } else {
      const res = data as { success: boolean; reason?: string; attempts_remaining?: number };
      if (res.success) {
        toast('Delivery confirmed successfully!', 'success');
        setOrder(prev => prev ? {
          ...prev,
          status: 'delivered',
          delivered_at: new Date().toISOString()
        } : null);
      } else {
        setOtpCode('');
        if (res.reason === 'mismatch') {
          setOtpError(`Incorrect code. ${res.attempts_remaining ?? 0} attempts remaining.`);
        } else if (res.reason === 'expired') {
          setOtpError('Code expired — resend to get a new one.');
        } else if (res.reason === 'locked') {
          setOtpError('Too many incorrect attempts. Contact your manager or resend a new code.');
        } else if (res.reason === 'not_dispatched' || res.reason === 'no_otp') {
          setOtpError('Something changed with this order, refreshing status...');
          await fetchOrder();
        } else {
          setOtpError(`Verification failed: ${res.reason || 'unknown'}`);
        }
        await fetchOtpStatus(false);
      }
      setVerifying(false);
    }
  };

  const handleConfirmWithoutOtp = async () => {
    if (confirmingWithoutOtp || !id) return;
    setConfirmingWithoutOtp(true);
    setOtpError('');

    const loc = await getLocation();
    const { error: err } = await supabase.rpc('confirm_delivery_without_otp', {
      p_order_id: id,
      p_lat: loc?.lat ?? null,
      p_lng: loc?.lng ?? null,
      p_accuracy: loc?.accuracy ?? null
    });

    if (err) {
      setOtpError(err.message);
      toast(err.message, 'error');
    } else {
      toast('Delivery confirmed successfully!', 'success');
      setOrder(prev => prev ? {
        ...prev,
        status: 'delivered',
        delivered_at: new Date().toISOString()
      } : null);
    }
    setConfirmingWithoutOtp(false);
  };

  const handleResendOtp = async () => {
    if (resending || !id) return;
    setResending(true);
    setOtpError('');
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/otp-dispatch`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session?.access_token}`,
        },
        body: JSON.stringify({ mode: 'resend', order_id: id }),
      });

      const result = await response.json();

      if (!response.ok || result.error) {
        const errorMsg = result.error || 'Failed to resend code';
        if (errorMsg === 'customer_email_missing') {
          setOtpError("This customer has no email on file — contact your manager to add one before delivery can be confirmed.");
        } else if (errorMsg === 'resend_cooldown') {
          setOtpError(`Resend cooling down. Please wait ${result.retry_after_seconds || 60} seconds.`);
        } else if (errorMsg === 'resend_limit_reached') {
          setOtpError("Resend limit reached. No more resends are allowed.");
        } else {
          setOtpError(errorMsg);
        }
      } else {
        toast('New code sent successfully.');
        setOtpCode('');
        setOtpError('');
        await fetchOtpStatus(false);
      }
    } catch (err: any) {
      setOtpError(err.message || 'Network error occurred while resending code.');
    } finally {
      setResending(false);
    }
  };

  if (loading) {
    return (
      <div className="p-6 flex items-center justify-center py-20 gap-3 text-slate-400">
        <Loader2 size={22} className="animate-spin" />
        <span className="text-[14px] font-medium">Loading order details…</span>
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

  // --- Entry condition checks for different statuses and roles ---
  if (isDelivery) {
    if (order.status !== 'dispatched' && order.status !== 'delivered') {
      return (
        <div className="p-4 md:p-6 max-w-3xl mx-auto transition-colors duration-200">
          <button
            onClick={() => nav(queuePath)}
            className="flex items-center gap-1.5 text-[13px] font-semibold text-slate-555 dark:text-slate-400 hover:text-primary dark:hover:text-blue-400 mb-4 transition-colors min-h-[44px]"
          >
            <ArrowLeft size={16} /> {queueLabel}
          </button>
          <div className="bg-white dark:bg-[#131d31] rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-6 text-center py-16 flex flex-col items-center justify-center gap-3">
            <AlertCircle size={32} className="text-amber-500" />
            <span className="text-[15px] font-semibold text-slate-800 dark:text-[#f8fafc]">
              This order is not ready for delivery (Current Status: <strong className="uppercase text-amber-550 dark:text-amber-400">{order.status}</strong>)
            </span>
            <Link to={queuePath} className="text-[13px] bg-primary text-white px-4 py-2 rounded-xl font-bold mt-2 hover:bg-primary-hover transition-all">
              {queueLabel}
            </Link>
          </div>
        </div>
      );
    }
  } else {
    // Packager role
    if (order.status !== 'created') {
      return (
        <div className="p-4 md:p-6 max-w-3xl mx-auto transition-colors duration-200">
          <button
            onClick={() => nav(queuePath)}
            className="flex items-center gap-1.5 text-[13px] font-semibold text-slate-555 dark:text-slate-400 hover:text-primary dark:hover:text-blue-400 mb-4 transition-colors min-h-[44px]"
          >
            <ArrowLeft size={16} /> {queueLabel}
          </button>
          <div className="bg-white dark:bg-[#131d31] rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-6 text-center py-16 flex flex-col items-center justify-center gap-3">
            <AlertCircle size={32} className="text-amber-500" />
            <span className="text-[15px] font-semibold text-slate-800 dark:text-[#f8fafc]">This order is already packed or processed</span>
            <Link to={queuePath} className="text-[13px] bg-primary text-white px-4 py-2 rounded-xl font-bold mt-2 hover:bg-primary-hover transition-all">
              {queueLabel}
            </Link>
          </div>
        </div>
      );
    }
  }

  // --- Render delivery OTP flows ---
  if (isDelivery) {
    const isOrderDelivered = order.status === 'delivered';

    return (
      <div className="p-4 md:p-6 max-w-3xl mx-auto transition-colors duration-200">
        <button
          onClick={() => nav(queuePath)}
          className="flex items-center gap-1.5 text-[13px] font-semibold text-slate-555 dark:text-slate-400 hover:text-primary dark:hover:text-blue-400 mb-4 transition-colors min-h-[44px]"
        >
          <ArrowLeft size={16} /> {queueLabel}
        </button>

        <div className="bg-white dark:bg-[#131d31] rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-6 mb-5 shadow-sm">
          <div className="flex items-center justify-between gap-3 mb-4 pb-4 border-b border-slate-100 dark:border-slate-800/50">
            <div>
              <h1 className="text-[20px] font-bold text-slate-855 dark:text-[#f8fafc] tracking-tight">{order.customers?.name || '—'}</h1>
              <p className="text-[13px] text-slate-500 mt-1 font-semibold">Order No.: {order.order_number}</p>
            </div>
            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
              isOrderDelivered 
                ? 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20' 
                : 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20'
            }`}>
              {order.status}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6 text-[13px]">
            <div className="bg-slate-50/50 dark:bg-[#0d1321]/40 rounded-xl p-4 border border-slate-200/60 dark:border-slate-800/50">
              <span className="text-slate-400 dark:text-slate-500 text-[10px] uppercase tracking-wider block mb-1 font-bold">Delivery Address</span>
              <div className="font-semibold text-slate-700 dark:text-[#f8fafc]">{order.customers?.address || '—'}</div>
              {order.customers?.mobile && (
                <div className="text-slate-500 dark:text-slate-400 mt-1">Mobile: {order.customers.mobile}</div>
              )}
            </div>
            <div className="bg-slate-50/50 dark:bg-[#0d1321]/40 rounded-xl p-4 border border-slate-200/60 dark:border-slate-800/50">
              <span className="text-slate-400 dark:text-slate-500 text-[10px] uppercase tracking-wider block mb-1 font-bold">Order Details</span>
              <div className="font-semibold text-slate-700 dark:text-[#f8fafc]">{order.order_items.length} items to deliver</div>
              <div className="text-slate-500 dark:text-slate-400 mt-1">Status: {isOrderDelivered ? 'Completed' : 'Pending delivery confirmation'}</div>
            </div>
          </div>

          {/* Delivered Confirmation State */}
          {isOrderDelivered ? (
            <div className="bg-emerald-500/5 dark:bg-emerald-500/10 border border-emerald-500/20 rounded-2xl p-6 text-center flex flex-col items-center justify-center gap-3">
              <div className="w-12 h-12 bg-emerald-500 rounded-full flex items-center justify-center text-white shadow-md shadow-emerald-500/20">
                <Check size={24} />
              </div>
              <h2 className="text-[17px] font-bold text-emerald-700 dark:text-emerald-400">Delivered Successfully</h2>
              <p className="text-[13px] text-slate-600 dark:text-slate-400 max-w-md">
                Delivery was confirmed.
              </p>
              {order.delivered_at && (
                <div className="text-[12px] font-bold text-slate-500 mt-2 bg-slate-100 dark:bg-slate-800 px-3 py-1.5 rounded-lg">
                  Delivered at {dayjs(order.delivered_at).format('DD/MM/YYYY hh:mm A')}
                </div>
              )}
            </div>
          ) : !otpRequired ? (
            /* Confirm without OTP Flow */
            <div className="space-y-4">
              {otpError && (
                <div className="text-red-500 text-[12.5px] font-bold flex items-start gap-2 bg-red-500/5 dark:bg-red-500/10 border border-red-500/20 px-4 py-3 rounded-xl">
                  <ShieldAlert size={15} className="flex-shrink-0 mt-0.5" />
                  <span>{otpError}</span>
                </div>
              )}
              <button
                onClick={handleConfirmWithoutOtp}
                disabled={confirmingWithoutOtp}
                className="w-full flex items-center justify-center gap-2 px-6 py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-[13px] font-bold transition-all disabled:opacity-50 disabled:hover:bg-emerald-600 active:scale-[0.98] min-h-[44px]"
              >
                {confirmingWithoutOtp ? (
                  <><Loader2 size={15} className="animate-spin" /> Confirming Delivery…</>
                ) : (
                  <><Check size={15} /> Confirm Delivery</>
                )}
              </button>
            </div>
          ) : (
            /* OTP Verification Flow */
            <div className="space-y-6">
              {otpLoading && !otpStatus ? (
                <div className="flex items-center justify-center py-8 gap-3 text-slate-400">
                  <Loader2 size={18} className="animate-spin" />
                  <span className="text-[13.5px] font-semibold">Reading status…</span>
                </div>
              ) : !otpStatus?.exists ? (
                /* Waiting State / Code is being generated */
                <div className="bg-slate-50 dark:bg-[#0d1321]/30 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-6 text-center flex flex-col items-center justify-center gap-4">
                  <div className="w-10 h-10 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
                  <div className="space-y-1">
                    <h3 className="text-[14px] font-bold text-slate-755 dark:text-slate-300">Code is being generated…</h3>
                    <p className="text-[12px] text-slate-500">
                      The dispatch trigger is running. Waiting for generation to complete.
                    </p>
                  </div>
                  <button
                    onClick={handleResendOtp}
                    disabled={resending}
                    className="flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-[12px] font-bold transition-all disabled:opacity-50 min-h-[44px]"
                  >
                    {resending ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
                    Generate code fallback
                  </button>
                  {otpError && (
                    <div className="text-red-500 text-[12px] font-semibold flex items-center gap-1.5 mt-2 bg-red-500/5 dark:bg-red-500/10 border border-red-500/20 px-3.5 py-2 rounded-xl">
                      <ShieldAlert size={14} className="flex-shrink-0" />
                      <span>{otpError}</span>
                    </div>
                  )}
                </div>
              ) : (
                /* Main OTP Entry Form */
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 text-[12.5px] bg-slate-50/50 dark:bg-[#0d1321]/30 border border-slate-200/60 dark:border-slate-800/50 p-3.5 rounded-xl">
                    <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
                      <Clock size={14} />
                      <span>Expires: <strong>{dayjs(otpStatus.expires_at).format('hh:mm A')}</strong></span>
                      {otpStatus.expired && <span className="text-red-500 font-bold ml-1 uppercase text-[10px] tracking-wide bg-red-500/10 border border-red-500/20 px-1.5 py-0.5 rounded">Expired</span>}
                    </div>
                    <div className="text-slate-600 dark:text-slate-400">
                      Attempts remaining: <strong className="text-slate-800 dark:text-white">{otpStatus.attempts_remaining}</strong>
                    </div>
                  </div>

                  {otpError && (
                    <div className="text-red-500 text-[12.5px] font-bold flex items-start gap-2 bg-red-500/5 dark:bg-red-500/10 border border-red-500/20 px-4 py-3 rounded-xl">
                      <ShieldAlert size={15} className="flex-shrink-0 mt-0.5" />
                      <span>{otpError}</span>
                    </div>
                  )}

                  {otpStatus.locked ? (
                    <div className="bg-red-500/5 dark:bg-red-500/10 border border-red-500/20 rounded-2xl p-5 text-center flex flex-col items-center justify-center gap-2.5">
                      <Lock className="text-red-500" size={26} />
                      <h3 className="text-[14px] font-bold text-red-700 dark:text-red-400">Code Locked</h3>
                      <p className="text-[12.5px] text-slate-600 dark:text-slate-400 max-w-md">
                        Too many incorrect attempts. Contact your manager or resend a new code.
                      </p>
                    </div>
                  ) : otpStatus.expired ? (
                    <div className="bg-amber-500/5 dark:bg-amber-500/10 border border-amber-500/20 rounded-2xl p-5 text-center flex flex-col items-center justify-center gap-2.5">
                      <Clock className="text-amber-550 dark:text-amber-400" size={26} />
                      <h3 className="text-[14px] font-bold text-amber-700 dark:text-amber-400">Code Expired</h3>
                      <p className="text-[12.5px] text-slate-600 dark:text-slate-400 max-w-md">
                        This delivery confirmation code has expired. Please request a resend to generate a new one.
                      </p>
                    </div>
                  ) : (
                    <form onSubmit={handleVerifyOtp} className="space-y-4">
                      <div>
                        <label className="text-[11px] font-bold text-slate-405 dark:text-slate-500 uppercase tracking-wide block mb-1.5">
                          Enter 6-Digit Delivery Code *
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          maxLength={6}
                          value={otpCode}
                          onChange={e => setOtpCode(e.target.value.replace(/\D/g, ''))}
                          placeholder="000000"
                          disabled={verifying}
                          className="w-full text-center text-[22px] tracking-[8px] font-extrabold px-3 py-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#161b22] text-slate-800 dark:text-[#f8fafc] outline-none focus:border-primary focus:ring-2 focus:ring-primary/10 transition-all placeholder:tracking-normal placeholder:text-[14px] placeholder:font-medium"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={verifying || otpCode.length !== 6}
                        className="w-full flex items-center justify-center gap-2 px-6 py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-[13px] font-bold transition-all disabled:opacity-50 disabled:hover:bg-emerald-600 active:scale-[0.98] min-h-[44px]"
                      >
                        {verifying ? (
                          <><Loader2 size={15} className="animate-spin" /> Verifying Code…</>
                        ) : (
                          <><Check size={15} /> Confirm Delivery</>
                        )}
                      </button>
                    </form>
                  )}

                  {/* Resend actions block */}
                  <div className="pt-4 border-t border-slate-100 dark:border-slate-800/50 flex flex-col gap-2">
                    <div className="flex items-center justify-between text-[12px] text-slate-500">
                      <span>Resends left: <strong>{otpStatus.resends_left ?? 0}</strong></span>
                      {resendCountdown > 0 && (
                        <span>Available in: <strong>{resendCountdown}s</strong></span>
                      )}
                    </div>

                    {otpStatus.resends_left === 0 ? (
                      <div className="text-[12px] text-amber-600 dark:text-amber-400 font-semibold bg-amber-500/5 border border-amber-500/10 rounded-xl px-4 py-2.5 text-center">
                        No more resends allowed (limit reached). Contact your dispatcher/manager to assist.
                      </div>
                    ) : (
                      <button
                        onClick={handleResendOtp}
                        disabled={resending || resendCountdown > 0}
                        className="flex items-center justify-center gap-2 px-4 py-2.5 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900/40 text-slate-655 dark:text-slate-300 rounded-xl text-[12.5px] font-semibold transition-all disabled:opacity-50 disabled:hover:bg-transparent min-h-[44px]"
                      >
                        {resending ? (
                          <Loader2 size={14} className="animate-spin" />
                        ) : (
                          <RefreshCw size={13} />
                        )}
                        Resend Delivery Code
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  // --- Render packager configuration flows ---
  return (
    <div className="p-4 md:p-6 max-w-3xl mx-auto transition-colors duration-200">
      <button
        onClick={() => nav(queuePath)}
        className="flex items-center gap-1.5 text-[13px] font-semibold text-slate-555 dark:text-slate-400 hover:text-primary dark:hover:text-blue-400 mb-4 transition-colors min-h-[44px]"
      >
        <ArrowLeft size={16} /> Back to Queue
      </button>

      <div className="bg-white dark:bg-[#131d31] rounded-2xl border border-slate-200/80 dark:border-slate-800/80 p-6 mb-5 shadow-sm">
        <div className="flex items-center justify-between gap-3 mb-4 pb-4 border-b border-slate-100 dark:border-slate-800/50">
          <div>
            <h1 className="text-[20px] font-bold text-slate-855 dark:text-[#f8fafc] tracking-tight">{order.customers?.name || '—'}</h1>
            <p className="text-[13px] text-slate-500 mt-1 font-semibold">Order No.: {order.order_number}</p>
          </div>
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
            Waiting
          </span>
        </div>

        <div className="space-y-4">
          <h2 className="text-[14px] font-bold text-slate-700 dark:text-[#f8fafc] uppercase tracking-wider">Configure Packaging</h2>

          {order.order_items.map((item) => {
            const config = packConfig[item.id] || { boxSize: 'Standard', quantity: 1 };
            return (
              <div key={item.id} className="bg-slate-50/50 dark:bg-[#0d1321]/40 rounded-xl p-4 border border-slate-200/60 dark:border-slate-800/50">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-[13px] font-bold text-slate-800 dark:text-[#f8fafc]">{item.item_name}</span>
                  <span className="text-[12px] font-semibold text-slate-555 dark:text-slate-400">
                    Order Qty: <strong className="text-slate-750 dark:text-white">{item.quantity} {item.unit || ''}</strong>
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-bold text-slate-405 dark:text-slate-500 uppercase tracking-wide block mb-1">
                      Box Size
                    </label>
                    <select
                      value={config.boxSize}
                      onChange={e => updateConfig(item.id, 'boxSize', e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#161b22] text-slate-800 dark:text-[#f8fafc] text-[16px] md:text-[14px] outline-none focus:border-primary"
                    >
                      {boxSizes.map(size => (
                        <option key={size.id} value={size.id}>
                          {size.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-slate-405 dark:text-slate-500 uppercase tracking-wide block mb-1">
                      Box Quantity *
                    </label>
                    <input
                      type="number"
                      inputMode="numeric"
                      min="1"
                      value={config.quantity}
                      onChange={e => updateConfig(item.id, 'quantity', Math.max(1, Number(e.target.value)))}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#161b22] text-slate-800 dark:text-[#f8fafc] text-[16px] md:text-[14px] font-bold outline-none focus:border-primary"
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex justify-end mt-6 pt-4 border-t border-slate-100 dark:border-slate-800/50">
          <button
            onClick={handlePackComplete}
            disabled={packing}
            className="flex items-center gap-2 px-6 py-2.5 bg-emerald-600 text-white rounded-xl text-[13px] font-bold hover:bg-emerald-700 active:scale-[0.98] transition-all shadow-md shadow-emerald-500/10 min-h-[44px]"
          >
            {packing ? (
              <><Loader2 size={15} className="animate-spin" /> Packaging…</>
            ) : (
              <><Check size={15} /> Complete Packing</>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
