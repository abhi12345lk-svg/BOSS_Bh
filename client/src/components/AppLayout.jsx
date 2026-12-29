import { useEffect, useMemo, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  CalendarDays,
  CheckSquare,
  ChevronRight,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Plus,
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
  '/tasks': 'Tasks & Assignments',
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
      { to: '/reminders', label: 'Reminders', icon: Bell, group: 'main', badge: true },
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
    if (location.pathname.startsWith('/tasks/')) return 'Task details';
    if (base === '/tasks' && !isBoss) return 'My Tasks';
    return pageTitles[base] || pageTitles[location.pathname] || 'Workspace';
  }, [location.pathname, isBoss]);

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

  const renderNavGroup = (items) => (
    <div className="space-y-1">
      {items.map(({ to, label, icon: Icon, badge }) => (
        <NavLink
          key={to}
          to={to}
          onClick={() => setSidebarOpen(false)}
          className={({ isActive }) => `ins-nav-link group ${isActive ? 'ins-nav-link-active' : ''}`}
        >
          {({ isActive }) => (
            <>
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition ${
                  isActive
                    ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/30'
                    : 'bg-slate-100 text-slate-500 group-hover:bg-white group-hover:text-slate-800 dark:bg-white/5 dark:text-slate-400 dark:group-hover:bg-white/10 dark:group-hover:text-white'
                }`}
              >
                <Icon size={16} />
              </span>
              <span className="flex-1 truncate">{label}</span>
              {badge && unreadCount > 0 ? (
                <span className="rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              ) : isActive ? (
                <span className="h-1.5 w-1.5 rounded-full bg-blue-600 dark:bg-sky-400" />
              ) : null}
            </>
          )}
        </NavLink>
      ))}
    </div>
  );

  const sidebar = (
    <div className="flex h-full flex-col">
      {/* Brand Block */}
      <div className="border-b border-slate-200/80 px-4 py-4 dark:border-white/10">
        <Link
          to="/dashboard"
          onClick={() => setSidebarOpen(false)}
          className="flex items-center gap-3 rounded-2xl p-1.5 transition hover:bg-slate-50 dark:hover:bg-white/5"
        >
          {logoSrc ? (
            <img
              src={logoSrc}
              alt=""
              className="h-10 w-10 rounded-xl object-cover ring-1 ring-slate-200 dark:ring-white/20"
            />
          ) : (
            <BrandMark />
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold tracking-tight text-slate-900 dark:text-white">
              {companyName}
            </p>
            <div className="mt-0.5 flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              <p className="truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {roleLabel(user?.role)} Portal
              </p>
            </div>
          </div>
        </Link>
      </div>

      {/* Grouped Navigation */}
      <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-5">
        <div>
          <p className="px-3 pb-2 text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
            {panelLabel(user?.role)}
          </p>
          {renderNavGroup(mainNav)}
        </div>

        <div>
          <p className="px-3 pb-2 text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
            Workspace
          </p>
          {renderNavGroup(workspaceNav)}
        </div>
      </nav>

      {/* Bottom Profile Card + Sign Out */}
      <div className="border-t border-slate-200/80 p-3.5 dark:border-white/10">
        <Link
          to="/settings"
          onClick={() => setSidebarOpen(false)}
          className="flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/80 p-2.5 transition hover:border-blue-300 hover:bg-white dark:border-white/10 dark:bg-white/5 dark:hover:border-blue-500/40 dark:hover:bg-white/10"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-cyan-500 text-xs font-bold text-white shadow-sm">
            {userInitials(user?.name, user?.email)}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
              {user?.name}
            </p>
            <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
              {roleLabel(user?.role)}
            </p>
          </div>
          <ChevronRight size={14} className="shrink-0 text-slate-400" />
        </Link>

        <button
          type="button"
          onClick={handleLogout}
          className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:border-rose-500/30 dark:hover:bg-rose-950/40 dark:hover:text-rose-300"
        >
          <LogOut size={14} />
          Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen app-shell-main">
      <aside className="ins-sidebar fixed inset-y-0 left-0 z-40 hidden w-[17rem] lg:block">
        {sidebar}
      </aside>

      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-slate-950/55 backdrop-blur-[2px]"
            aria-label="Close menu"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="ins-sidebar relative z-50 h-full w-[min(18rem,92vw)] max-w-sm shadow-2xl">
            <button
              type="button"
              className="absolute right-3 top-4 rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10"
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
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 sm:gap-4">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                className="ins-touch-btn rounded-xl border border-slate-200 bg-white p-2 text-slate-600 shadow-xs hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 max-lg:inline-flex lg:hidden"
                onClick={() => setSidebarOpen(true)}
                aria-label="Open menu"
              >
                <Menu size={20} />
              </button>
              <div className="min-w-0">
                <div className="hidden items-center gap-1.5 text-[11px] font-medium text-slate-400 dark:text-slate-500 sm:flex">
                  <span className="truncate">{companyName}</span>
                  <span>/</span>
                  <span className="text-slate-600 dark:text-slate-300">{pageTitle}</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <h1 className="truncate text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 sm:text-lg">
                    {pageTitle}
                  </h1>
                  <span className="hidden items-center gap-1.5 rounded-full border border-emerald-200/80 bg-emerald-50/80 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300 xl:inline-flex">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    IST Sync
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-2.5">
              <form onSubmit={handleQuickSearch} className="relative hidden md:block">
                <Search
                  size={14}
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  type="search"
                  value={quickSearch}
                  onChange={(event) => setQuickSearch(event.target.value)}
                  placeholder="Search tasks…"
                  aria-label="Quick search tasks"
                  className="h-9 w-56 rounded-full border border-slate-200 bg-slate-50/90 pl-9 pr-3.5 text-xs text-slate-700 outline-none transition placeholder:text-slate-400 focus:w-68 focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-500/15 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:focus:bg-slate-900"
                />
              </form>

              <Link
                to={isBoss ? '/tasks' : '/tasks?view=my'}
                className="hidden items-center gap-1.5 rounded-full bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm shadow-blue-600/25 transition hover:bg-blue-700 xl:inline-flex"
              >
                <Plus size={14} />
                {isBoss ? 'New Task' : 'Tasks'}
              </Link>

              <button
                type="button"
                onClick={() => setIsDark((current) => !current)}
                aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
                title={isDark ? 'Light mode' : 'Dark mode'}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-xs transition hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                {isDark ? <Sun size={16} /> : <Moon size={16} />}
              </button>

              <button
                type="button"
                className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-xs transition hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                aria-label="Notifications"
                onClick={() => navigate('/reminders?tab=notifications')}
              >
                <Bell size={16} />
                {unreadCount > 0 ? (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-white dark:ring-slate-900">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                ) : null}
              </button>

              <Link
                to="/settings"
                className="hidden items-center gap-2 rounded-full border border-slate-200 bg-white py-1 pl-1.5 pr-3 shadow-xs transition hover:border-blue-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 sm:inline-flex"
              >
                <span className="flex h-6.5 w-6.5 items-center justify-center rounded-full bg-gradient-to-br from-blue-600 to-cyan-500 text-[10px] font-bold text-white">
                  {userInitials(user?.name, user?.email)}
                </span>
                <span className="max-w-[7.5rem] truncate text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {user?.name || roleLabel(user?.role)}
                </span>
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
