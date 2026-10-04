import { useState, useEffect } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import {
  LayoutDashboard, ClipboardList, MapPin, ScrollText,
  LogOut, Search, Menu, Sun, Moon, Package,
} from 'lucide-react';

export function ManagerLayout() {
  const { profile, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSidebarOpen(false);
    };
    if (sidebarOpen) {
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [sidebarOpen]);

  const nav = [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/live-map', label: 'Live Map', icon: MapPin },
    { to: '/orders', label: 'Orders', icon: ClipboardList },
    { to: '/manager/stock', label: 'Stock', icon: Package },
    { to: '/audit-log', label: 'Audit Log', icon: ScrollText },
  ];

  return (
    <div className="h-screen flex bg-slate-50 dark:bg-slate-950 overflow-hidden transition-colors duration-200">
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-slate-950/40 backdrop-blur-sm z-40 lg:hidden transition-opacity"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        aria-label="Main Navigation"
        className={`no-print fixed inset-y-0 left-0 z-50 w-[240px] shrink-0 bg-slate-900 dark:bg-[#090f1d] border-r border-slate-800/80 dark:border-slate-900 text-slate-200 flex flex-col transform transition-transform duration-300 ease-in-out lg:static lg:translate-x-0 ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}
      >
        <div className="px-6 py-5 border-b border-slate-800/80 dark:border-slate-900 flex items-center justify-between">
          <div>
            <div className="fraunces text-[21px] text-white font-semibold tracking-tight">Vishal Brothers</div>
            <div className="text-[11px] text-slate-400 mt-0.5 font-medium tracking-wide">Manager Overview</div>
          </div>
        </div>
        <nav className="flex-1 px-4 py-6 space-y-1.5 overflow-y-auto">
          {nav.map(n => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.to === '/dashboard'}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) => `flex items-center gap-3.5 px-4 py-3 rounded-xl text-[13.5px] font-medium transition-all duration-200 ${isActive ? 'bg-primary text-white shadow-md shadow-primary/20' : 'text-slate-400 hover:bg-slate-800/50 dark:hover:bg-slate-900/50 hover:text-white'}`}
            >
              <n.icon size={18} className="shrink-0" />
              <span className="flex-1">{n.label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="px-4 py-4 border-t border-slate-800/80 dark:border-slate-900 space-y-1">
          <button
            onClick={() => { handleLogout(); setSidebarOpen(false); }}
            className="w-full flex items-center gap-3.5 px-4 py-3 rounded-xl text-[13.5px] font-medium text-slate-400 hover:bg-red-500/10 hover:text-red-400 transition-all duration-200 min-h-[44px]"
          >
            <LogOut size={18} /> Logout
          </button>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
        <header className="no-print flex-shrink-0 bg-white/80 dark:bg-[#0d1321]/80 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80 flex flex-col md:h-[64px] md:flex-row md:items-center px-4 py-3 md:py-0 md:px-6 gap-3 md:gap-4 justify-between transition-colors duration-200">
          <div className="flex items-center justify-between w-full md:w-auto">
            <button
              className="lg:hidden p-1.5 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 rounded-xl transition focus:outline-none min-h-[44px] min-w-[44px] flex items-center justify-center border border-slate-200 dark:border-slate-850"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={sidebarOpen}
            >
              <Menu size={20} />
            </button>

            <div className="flex items-center gap-3 md:hidden">
              <button
                onClick={toggleTheme}
                className="p-1.5 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 rounded-xl transition focus:outline-none min-h-[44px] min-w-[44px] flex items-center justify-center border border-slate-200 dark:border-slate-850"
                aria-label="Toggle Theme"
              >
                {isDark ? <Sun size={18} /> : <Moon size={18} />}
              </button>
              
              <div className="text-right shrink-0">
                <div className="text-[13px] text-slate-800 dark:text-[#f8fafc] font-semibold">{profile?.full_name || 'Manager'}</div>
                <div className="text-[10px] text-slate-400 font-medium">Manager</div>
              </div>
              <div className="w-9 h-9 rounded-full bg-primary text-white flex items-center justify-center text-[13.5px] font-bold shadow-md shadow-primary/25 shrink-0 uppercase">
                {profile?.full_name?.charAt(0) || 'M'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 text-[13px] text-slate-500 dark:text-slate-450 w-full md:w-auto md:flex-1 min-w-0 md:max-w-[280px] bg-slate-50 dark:bg-slate-900 px-3.5 py-2 rounded-xl border border-slate-200/60 dark:border-slate-800/80 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/15 focus-within:bg-white dark:focus-within:bg-slate-950 transition-all duration-200">
            <Search size={15} className="shrink-0 text-slate-400" />
            <input
              placeholder="Search orders…"
              className="bg-transparent outline-none w-full min-w-0 text-[16px] md:text-[13px] text-slate-700 dark:text-[#f8fafc] placeholder:text-slate-400 dark:placeholder:text-slate-500"
            />
          </div>

          <div className="hidden md:flex items-center gap-3 ml-auto">
            <button
              onClick={toggleTheme}
              className="p-1.5 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 rounded-xl transition focus:outline-none min-h-[44px] min-w-[44px] flex items-center justify-center border border-slate-200 dark:border-slate-800"
              aria-label="Toggle Theme"
            >
              {isDark ? <Sun size={18} /> : <Moon size={18} />}
            </button>

            <div className="text-right shrink-0">
              <div className="text-[13px] text-slate-800 dark:text-[#f8fafc] font-semibold">{profile?.full_name || 'Manager'}</div>
              <div className="text-[10px] text-slate-400 font-medium">Manager</div>
            </div>
            <div className="w-9 h-9 rounded-full bg-primary text-white flex items-center justify-center text-[13.5px] font-bold shadow-md shadow-primary/25 shrink-0 uppercase">
              {profile?.full_name?.charAt(0) || 'M'}
            </div>
          </div>
        </header>

        <main className="flex-1 min-h-0 overflow-y-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
