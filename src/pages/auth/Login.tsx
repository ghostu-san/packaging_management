import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { getDefaultRouteForRole } from '../../utils/authHelpers';

export function LoginPage() {
  const navigate = useNavigate();
  const { session, profile, loading, login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!loading && session && profile) {
      const defaultRoute = getDefaultRouteForRole(profile.role);
      navigate(defaultRoute, { replace: true });
    }
  }, [session, profile, loading, navigate]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    setErr('');
    setSubmitting(true);

    const res = await login(email, password);

    setSubmitting(false);

    if (!res.ok) {
      setErr(res.error || 'Login failed.');
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 px-4 transition-colors duration-200">
      <div className="w-full max-w-md bg-white dark:bg-[#131d31] rounded-[24px] shadow-[0_20px_50px_rgba(37,99,235,0.05)] dark:shadow-[0_20px_50px_rgba(0,0,0,0.25)] border border-slate-200/80 dark:border-slate-800/80 p-8 md:p-10">
        <div className="fraunces text-[32px] font-bold text-slate-900 dark:text-white tracking-tight">Vishal Brothers</div>
        <div className="text-[13px] font-medium text-slate-400 dark:text-slate-400 mb-8 tracking-wide">Packaging Management System</div>
        <form onSubmit={submit} className="space-y-5">
          <div>
            <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1.5">Email Address</label>
            <input
              type="email"
              required
              placeholder="name@vishalbrothers.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={submitting}
              className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0d1321] text-slate-800 dark:text-slate-200 text-[14px] outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
            />
          </div>
          <div>
            <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1.5">Password</label>
            <input
              type="password"
              required
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={submitting}
              className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0d1321] text-slate-800 dark:text-slate-200 text-[14px] outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
            />
          </div>
          {err && <div className="text-[12px] font-medium text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/20 border border-red-200/50 dark:border-red-900/30 px-4 py-2.5 rounded-xl">{err}</div>}
          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3.5 rounded-xl bg-primary text-white font-semibold shadow-md shadow-primary/15 hover:bg-primary-hover active:scale-[0.98] transition-all disabled:opacity-50 disabled:scale-100 disabled:shadow-none"
          >
            {submitting ? 'Signing in…' : 'Sign In'}
          </button>
        </form>
      </div>
    </div>
  );
}
