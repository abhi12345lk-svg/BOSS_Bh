import { useEffect, useMemo, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  CalendarDays,
  CheckSquare,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Search,
  Settings,
  Sun,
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
  '/employees': 'Employees',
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

const readStoredTheme = () => {
  try {
    return localStorage.getItem('workdesk_theme') === 'dark';
  } catch {
    return false;
  }
};

const AppLayout = () => {
  const { user, logout, isBoss } = useAuth();
  const navItems = useMemo(
    () => [
      { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, group: 'main' },
      { to: '/tasks', label: isBoss ? 'Tasks & assignments' : 'My tasks', icon: CheckSquare, group: 'main' },
      { to: '/schedule', label: 'Schedule', icon: CalendarDays, group: 'main' },
      { to: '/reminders', label: 'Reminders', icon: Bell, group: 'main' },
      ...(isBoss ? [{ to: '/employees', label: 'Employees', icon: Users, group: 'workspace' }] : []),
      { to: '/settings', label: 'Settings', icon: Settings, group: 'workspace' },
    ],
    [isBoss]
  );
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isDark, setIsDark] = useState(readStoredTheme);
  const [quickSearch, setQuickSearch] = useState('');

  const pageTitle = useMemo(() => {
    const base = location.pathname.split('/').slice(0, 2).join('/') || '/dashboard';
    if (base.startsWith('/tasks/')) return 'Task details';
    return pageTitles[base] || pageTitles[location.pathname] || 'Workspace';
  }, [location.pathname]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    try {
      localStorage.setItem('workdesk_theme', isDark ? 'dark' : 'light');
    } catch {
      // ignore storage failure
    }
  }, [isDark]);

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const handleQuickSearch = (event) => {
    event.preventDefault();
    const term = quickSearch.trim();
    navigate(term ? `/tasks?search=${encodeURIComponent(term)}` : '/tasks');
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
  const mainNav = navItems.filter((item) => item.group === 'main');
  const workspaceNav = navItems.filter((item) => item.group === 'workspace');

  const sidebar = (
    <div className="flex h-full flex-col text-slate-200">
      <div className="border-b border-white/10 px-5 py-5">
        <div className="flex items-center gap-3">
          {logoSrc ? (
            <img src={logoSrc} alt="" className="h-10 w-10 rounded-xl object-cover ring-1 ring-white/20" />
          ) : (
            <BrandMark />
          )}
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-white">{companyName}</p>
            <p className="mt-0.5 truncate text-[11px] text-slate-400">{COMPANY.tagline}</p>
          </div>
        </div>
      </div>

      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-5">
        <div>
          <p className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">
            {panelLabel(user?.role)}
          </p>
          <div className="space-y-1">
            {mainNav.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) => `ins-nav-link ${isActive ? 'ins-nav-link-active' : ''}`}
              >
                <Icon size={17} />
                {label}
              </NavLink>
            ))}
          </div>
        </div>

        <div>
          <p className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">
            Workspace
          </p>
          <div className="space-y-1">
            {workspaceNav.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) => `ins-nav-link ${isActive ? 'ins-nav-link-active' : ''}`}
              >
                <Icon size={17} />
                {label}
              </NavLink>
            ))}
          </div>
        </div>
      </nav>

      <div className="border-t border-white/10 p-4">
        <div className="flex items-center gap-3 rounded-xl bg-white/5 px-3 py-2.5 ring-1 ring-white/10">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-cyan-500 text-xs font-semibold text-white">
            {userInitials(user?.name, user?.email)}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-white">{user?.name}</p>
            <p className="truncate text-[11px] text-slate-400">{roleLabel(user?.role)}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-xs font-medium text-slate-300 transition hover:bg-white/5 hover:text-white"
        >
          <LogOut size={15} />
          Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen app-shell-main">
      <aside className="ins-sidebar fixed inset-y-0 left-0 z-40 hidden w-[17rem] lg:block">{sidebar}</aside>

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

      <div className="lg:pl-[17rem]">
        <header className="ins-topbar sticky top-0 z-30 px-4 py-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-6">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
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
                <p className="hidden truncate text-[11px] font-medium text-slate-500 sm:block">
                  {companyName} <span className="mx-1 text-slate-300">/</span> {pageTitle}
                </p>
                <h1 className="truncate text-base font-semibold tracking-tight text-slate-900 sm:text-lg">{pageTitle}</h1>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-2.5">
              <form onSubmit={handleQuickSearch} className="relative hidden md:block">
                <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={quickSearch}
                  onChange={(event) => setQuickSearch(event.target.value)}
                  placeholder="Search tasks…"
                  aria-label="Quick search tasks"
                  className="h-9 w-52 rounded-full border border-slate-200 bg-slate-50 pl-8 pr-3 text-xs text-slate-700 outline-none transition focus:w-64 focus:border-blue-500"
                />
              </form>

              <button
                type="button"
                onClick={() => setIsDark((current) => !current)}
                aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
                title={isDark ? 'Light mode' : 'Dark mode'}
                className="rounded-lg border border-slate-200 p-2 text-slate-600 transition hover:bg-slate-50"
              >
                {isDark ? <Sun size={17} /> : <Moon size={17} />}
              </button>

              <button
                type="button"
                className="relative rounded-lg border border-slate-200 p-2 text-slate-600 transition hover:bg-slate-50"
                aria-label="Notifications"
                onClick={() => navigate('/reminders?tab=notifications')}
              >
                <Bell size={17} />
                {unreadCount > 0 ? (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-semibold leading-none text-white ring-2 ring-white">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                ) : null}
              </button>

              <Link
                to="/settings"
                className="hidden items-center gap-2 rounded-full border border-slate-200 bg-slate-50 py-1 pl-1.5 pr-3 transition hover:bg-slate-100 sm:inline-flex"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-br from-blue-600 to-cyan-500 text-[10px] font-semibold text-white">
                  {userInitials(user?.name, user?.email)}
                </span>
                <span className="text-xs font-medium text-slate-700">{roleLabel(user?.role)}</span>
              </Link>
            </div>
          </div>
        </header>

        <main className="ins-main-with-bottom-nav px-4 py-5 sm:px-6 sm:py-6 lg:px-8">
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
