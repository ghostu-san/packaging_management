import { Outlet, useNavigate, NavLink } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { LogOut, Sun, Moon } from 'lucide-react';

export function OrderCreatorLayout() {
  const { profile, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col transition-colors duration-200">
      <header className="bg-slate-900 dark:bg-[#070b13] border-b border-slate-800 text-white px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between sm:justify-start gap-4 sm:gap-6 w-full sm:w-auto">
          <div>
            <div className="fraunces text-[21px] font-semibold tracking-tight">Vishal Brothers</div>
            <div className="text-[11px] text-slate-400 mt-0.5 tracking-wide">Order Creator Portal</div>
          </div>
          <nav className="flex items-center gap-4 sm:border-l border-slate-700 sm:pl-6 h-8 w-full sm:w-auto overflow-x-auto no-scrollbar">
            <NavLink
              to="/orders"
              end
              className={({ isActive }) =>
                `text-[13px] font-semibold transition-colors whitespace-nowrap ${
                  isActive ? 'text-blue-400' : 'text-slate-400 hover:text-slate-200'
                }`
              }
            >
              My Orders
            </NavLink>
            <NavLink
              to="/orders/new"
              className={({ isActive }) =>
                `text-[13px] font-semibold transition-colors whitespace-nowrap ${
                  isActive ? 'text-blue-400' : 'text-slate-400 hover:text-slate-200'
                }`
              }
            >
              New Order
            </NavLink>
          </nav>
        </div>
        <div className="flex items-center justify-between sm:justify-end gap-4">
          <button
            onClick={toggleTheme}
            className="p-1.5 text-slate-400 hover:text-white hover:bg-white/10 rounded-xl transition focus:outline-none min-h-[36px] min-w-[36px] flex items-center justify-center border border-slate-700"
            aria-label="Toggle Theme"
          >
            {isDark ? <Sun size={15} /> : <Moon size={15} />}
          </button>
          <div className="text-right shrink-0">
            <div className="text-[13px] font-semibold">{profile?.full_name}</div>
            <div className="text-[10px] text-slate-400 font-medium mt-0.5">Order Creator</div>
          </div>
          <button
            onClick={handleLogout}
            className="flex items-center gap-2 text-[13px] font-medium px-4 py-2 rounded-xl bg-white/10 hover:bg-red-500/20 hover:text-red-400 transition-all duration-200"
          >
            <LogOut size={15} /> Logout
          </button>
        </div>
      </header>
      <main className="flex-1 p-4 md:p-6 overflow-y-auto">
        <Outlet />
      </main>
    </div>
  );
}
