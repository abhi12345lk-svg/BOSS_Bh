import { useEffect, useMemo, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  CalendarDays,
  CheckSquare,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  Users,
  X,
} from 'lucide-react';
import api from '../api/axios';
import { useLiveSync } from '../hooks/useLiveSync';
import BrandMark from './BrandMark';
import MobileBottomNav from './MobileBottomNav';
import { useAuth } from '../context/AuthContext';
import { COMPANY } from '../config/company';
import { panelLabel, roleLabel, uploadsBaseUrl } from '../utils/taskUi';

const pageTitles = {
  '/dashboard': 'Dashboard',
  '/tasks': 'Tasks',
  '/schedule': 'Schedule',
  '/reminders': 'Reminders',
  '/business-heads': 'Business Heads',
  '/settings': 'Settings',
};

const userInitials = (name, email) => {
  const source = String(name || email || 'U').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
};

const AppLayout = () => {
  const { user, logout, isBoss } = useAuth();
  const navItems = useMemo(
    () => [
      { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { to: '/tasks', label: isBoss ? 'Tasks & assignments' : 'My tasks', icon: CheckSquare },
      { to: '/schedule', label: 'Schedule', icon: CalendarDays },
      { to: '/reminders', label: 'Reminders', icon: Bell },
      ...(isBoss ? [{ to: '/business-heads', label: 'Business Heads', icon: Users }] : []),
      { to: '/settings', label: 'Settings', icon: Settings },
    ],
    [isBoss]
  );
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  const pageTitle = useMemo(() => {
    const base = location.pathname.split('/').slice(0, 2).join('/') || '/dashboard';
    if (base.startsWith('/tasks/')) return 'Task details';
    return pageTitles[base] || pageTitles[location.pathname] || 'Workspace';
  }, [location.pathname]);

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  useEffect(() => {
    let cancelled = false;

    const loadUnread = async () => {
      try {
        const { data } = await api.get('/notifications/unread-count');
        if (!cancelled) setUnreadCount(data.count || 0);
      } catch {
        if (!cancelled) setUnreadCount(0);
      }
    };

    loadUnread();
    window.addEventListener('workdesk:notifications', loadUnread);
    return () => {
      cancelled = true;
      window.removeEventListener('workdesk:notifications', loadUnread);
    };
  }, [location.pathname]);

  useLiveSync(() => {
    api
      .get('/notifications/unread-count')
      .then(({ data }) => setUnreadCount(data.count || 0))
      .catch(() => {});
  }, 25000);

  useEffect(() => {
    document.body.classList.toggle('ins-scroll-lock', sidebarOpen);
    return () => document.body.classList.remove('ins-scroll-lock');
  }, [sidebarOpen]);

  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname]);

  const logoSrc = user?.companyLogo ? `${uploadsBaseUrl()}${user.companyLogo}` : '';
  const companyName = user?.companyName || COMPANY.name;

  const sidebar = (
    <div className="flex h-full flex-col text-slate-200">
      <div className="border-b border-white/10 px-5 py-5">
        <div className="flex items-center gap-3">
          {logoSrc ? (
            <img src={logoSrc} alt="" className="h-11 w-11 rounded-xl object-cover ring-1 ring-white/20" />
          ) : (
            <BrandMark />
          )}
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-white">{companyName}</p>
            <p className="mt-0.5 truncate text-xs text-slate-400">{COMPANY.tagline}</p>
          </div>
        </div>
      </div>

      <nav className="flex-1 space-y-1 px-3 py-5">
        <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500">
          {panelLabel(user?.role)}
        </p>
        {navItems.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            onClick={() => setSidebarOpen(false)}
            className={({ isActive }) => `ins-nav-link ${isActive ? 'ins-nav-link-active' : ''}`}
          >
            <Icon size={18} />
            {label}
          </NavLink>
        ))}
      </nav>

      <div className="border-t border-white/10 p-4">
        <div className="flex items-center gap-3 rounded-xl bg-white/5 px-3 py-3 ring-1 ring-white/10">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-600/90 text-sm font-semibold text-white">
            {userInitials(user?.name, user?.email)}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-white">{user?.name}</p>
            <p className="truncate text-xs text-slate-400">{roleLabel(user?.role)}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-sm text-slate-300 transition hover:bg-white/5 hover:text-white"
        >
          <LogOut size={16} />
          Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen app-shell-main">
      <aside className="ins-sidebar fixed inset-y-0 left-0 z-40 hidden w-[17.5rem] lg:block">{sidebar}</aside>

      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-slate-950/50 backdrop-blur-[1px]"
            aria-label="Close menu"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="ins-sidebar relative z-50 h-full w-[min(18rem,92vw)] max-w-sm shadow-2xl">
            <button
              type="button"
              className="absolute right-3 top-4 rounded-md p-1 text-slate-300 hover:bg-white/10"
              onClick={() => setSidebarOpen(false)}
              aria-label="Close sidebar"
            >
              <X size={18} />
            </button>
            {sidebar}
          </aside>
        </div>
      )}

      <div className="lg:pl-[17.5rem]">
        <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 px-4 py-3 backdrop-blur-md pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-6 sm:py-4">
          <div className="flex items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                className="ins-touch-btn rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 max-lg:inline-flex lg:hidden"
                onClick={() => setSidebarOpen(true)}
                aria-label="Open menu"
              >
                <Menu size={20} />
              </button>
              <div className="min-w-0">
                <p className="hidden truncate text-xs font-medium uppercase tracking-[0.12em] text-slate-500 sm:block">
                  {companyName}
                </p>
                <h1 className="truncate text-base font-semibold tracking-tight text-slate-900 sm:text-lg">{pageTitle}</h1>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3">
              <span className="hidden rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-800 sm:inline-flex">
                {roleLabel(user?.role)}
              </span>
              <button
                type="button"
                className="relative rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"
                aria-label="Notifications"
                onClick={() => navigate('/reminders?tab=notifications')}
              >
                <Bell size={18} />
                {unreadCount > 0 ? (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-semibold leading-none text-white ring-2 ring-white">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                ) : null}
              </button>
            </div>
          </div>
        </header>

        <main className="ins-main-with-bottom-nav px-4 py-4 sm:px-6 sm:py-6 lg:px-8">
          <div className="mx-auto max-w-7xl">
            <Outlet />
          </div>
        </main>

        <MobileBottomNav onOpenMenu={() => setSidebarOpen(true)} />
      </div>
    </div>
  );
};

export default AppLayout;