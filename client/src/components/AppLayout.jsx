import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  CalendarDays,
  CheckSquare,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Settings,
  Sun,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axios';
import { useLiveSync } from '../hooks/useLiveSync';
import BrandMark from './BrandMark';
import MobileBottomNav from './MobileBottomNav';
import { useAuth } from '../context/AuthContext';
import { COMPANY } from '../config/company';
import {
  AUDIO_STATE_EVENT,
  SOUND_EVENT,
  initNotificationAudioUnlock,
  isAudioUnlocked,
  isNotificationSoundEnabled,
  playNotificationSound,
  setNotificationSoundEnabled,
  unlockNotificationAudio,
} from '../utils/notifySound';
import { panelLabel, roleLabel, uploadsBaseUrl, userIdOf } from '../utils/taskUi';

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

const readSidebarCollapsed = () => {
  try {
    return localStorage.getItem('workdesk_sidebar_collapsed') === '1';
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
      { to: '/schedule', label: isBoss ? 'Schedule' : 'My schedule', icon: CalendarDays, group: 'main' },
      { to: '/reminders', label: 'Reminders', icon: Bell, group: 'account', badge: true },
      ...(isBoss ? [{ to: '/employees', label: 'Employees', icon: Users, group: 'workspace' }] : []),
      { to: '/settings', label: 'Settings', icon: Settings, group: 'account' },
    ],
    [isBoss]
  );

  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(readSidebarCollapsed);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isDark, setIsDark] = useState(readStoredTheme);
  const [soundEnabled, setSoundEnabled] = useState(isNotificationSoundEnabled);
  const [audioUnlocked, setAudioUnlocked] = useState(isAudioUnlocked);
  const [quickSearch, setQuickSearch] = useState('');

  const pageTitle = useMemo(() => {
    const base = location.pathname.split('/').slice(0, 2).join('/') || '/dashboard';
    if (location.pathname.startsWith('/tasks/')) return 'Task details';
    if (base === '/tasks' && !isBoss) return 'My Tasks';
    if (base === '/schedule' && !isBoss) return 'My Schedule';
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

  useEffect(() => {
    const syncTheme = (event) => {
      if (event?.detail === 'dark' || event?.detail === 'light') {
        setIsDark(event.detail === 'dark');
      } else {
        setIsDark(readStoredTheme());
      }
    };
    window.addEventListener('workdesk:theme', syncTheme);
    return () => window.removeEventListener('workdesk:theme', syncTheme);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('workdesk_sidebar_collapsed', collapsed ? '1' : '0');
    } catch {
      // ignore storage failure
    }
  }, [collapsed]);

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const handleQuickSearch = (event) => {
    event.preventDefault();
    const term = quickSearch.trim();
    setMobileSearchOpen(false);
    navigate(term ? `/tasks?search=${encodeURIComponent(term)}` : '/tasks');
  };

  const currentUserId = userIdOf(user);
  const activeUserIdRef = useRef('');
  const prevCountRef = useRef(null);
  const prevLatestAtRef = useRef(0);
  const alertedIdsRef = useRef(new Set());

  useEffect(() => {
    initNotificationAudioUnlock();
    const syncSound = (event) => {
      if (typeof event?.detail === 'boolean') setSoundEnabled(event.detail);
      else setSoundEnabled(isNotificationSoundEnabled());
    };
    const syncAudioState = (event) => {
      setAudioUnlocked(Boolean(event?.detail));
    };
    window.addEventListener(SOUND_EVENT, syncSound);
    window.addEventListener(AUDIO_STATE_EVENT, syncAudioState);
    return () => {
      window.removeEventListener(SOUND_EVENT, syncSound);
      window.removeEventListener(AUDIO_STATE_EVENT, syncAudioState);
    };
  }, []);

  const handleSoundButtonClick = async () => {
    if (!soundEnabled) {
      setNotificationSoundEnabled(true);
      setSoundEnabled(true);
      await unlockNotificationAudio();
      playNotificationSound({ force: true });
      toast.success('Notification sound on');
      return;
    }
    if (!audioUnlocked) {
      const ok = await unlockNotificationAudio();
      if (ok) {
        playNotificationSound({ force: true });
        toast.success('Alert chime activated');
      }
      return;
    }
    setNotificationSoundEnabled(false);
    setSoundEnabled(false);
    toast('Notification sound muted');
  };

  useEffect(() => {
    if (activeUserIdRef.current !== currentUserId) {
      activeUserIdRef.current = currentUserId;
      prevCountRef.current = null;
      prevLatestAtRef.current = 0;
      alertedIdsRef.current = new Set();
    }
  }, [currentUserId]);

  const loadUnread = useCallback(
    async ({ announce = false } = {}) => {
      if (!currentUserId) return;
      try {
        const { data } = await api.get('/notifications/unread-count');
        const nextCount = Number(data?.count || 0);
        const latest = data?.latest || null;
        const latestId = latest?._id ? String(latest._id) : '';
        const latestAt = latest?.createdAt ? Date.parse(latest.createdAt) || 0 : 0;
        const prevCount = prevCountRef.current;

        const isNewerTimestamp = latestAt > 0 && latestAt > prevLatestAtRef.current;
        const hasNewUnread =
          prevCount !== null &&
          nextCount > 0 &&
          (nextCount > prevCount ||
            (latestId && !alertedIdsRef.current.has(latestId) && isNewerTimestamp));

        if (latestId) {
          alertedIdsRef.current.add(latestId);
          if (alertedIdsRef.current.size > 40) {
            const firstKey = alertedIdsRef.current.values().next().value;
            alertedIdsRef.current.delete(firstKey);
          }
        }
        if (latestAt > prevLatestAtRef.current) {
          prevLatestAtRef.current = latestAt;
        }
        prevCountRef.current = nextCount;
        setUnreadCount(nextCount);

        if (announce && hasNewUnread) {
          playNotificationSound();
          if (latest?.title) {
            toast.custom(
              (t) => (
                <button
                  type="button"
                  onClick={() => {
                    toast.dismiss(t.id);
                    unlockNotificationAudio().catch(() => {});
                    navigate('/reminders?tab=notifications');
                  }}
                  className="flex max-w-sm items-start gap-2.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-left shadow-lg transition hover:border-blue-300 dark:border-slate-700 dark:bg-slate-900"
                >
                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
                    <Bell size={14} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {latest.title}
                    </span>
                    {latest.message ? (
                      <span className="mt-0.5 line-clamp-2 block text-[11px] text-slate-500 dark:text-slate-400">
                        {latest.message}
                      </span>
                    ) : null}
                    {soundEnabled && !audioUnlocked ? (
                      <span className="mt-1 inline-block text-[10px] font-medium text-amber-600 dark:text-amber-400">
                        Tap to enable alert chime
                      </span>
                    ) : null}
                  </span>
                </button>
              ),
              { id: latestId ? `notif-${latestId}` : undefined, duration: 5500 }
            );
          }
        }
      } catch {
        // ignore transient polling failure
      }
    },
    [audioUnlocked, currentUserId, navigate, soundEnabled]
  );

  useEffect(() => {
    loadUnread({ announce: true });
    const handleLocalUpdate = () => loadUnread({ announce: false });
    window.addEventListener('workdesk:notifications', handleLocalUpdate);
    return () => {
      window.removeEventListener('workdesk:notifications', handleLocalUpdate);
    };
  }, [location.pathname, loadUnread]);

  useLiveSync(() => {
    loadUnread({ announce: true });
  });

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
  const accountNav = navItems.filter((item) => item.group === 'account');

  const renderNavGroup = (items, isRail) => (
    <div className="space-y-1">
      {items.map(({ to, label, icon: Icon, badge }) => (
        <NavLink
          key={to}
          to={to}
          title={isRail ? label : undefined}
          onClick={() => setSidebarOpen(false)}
          className={({ isActive }) =>
            `ins-nav-link ${isRail ? 'ins-nav-link-rail' : ''} ${isActive ? 'ins-nav-link-active' : ''}`
          }
        >
          <span className="relative flex shrink-0 items-center justify-center">
            <Icon size={17} strokeWidth={1.8} />
            {isRail && badge && unreadCount > 0 ? (
              <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-white dark:ring-[#121215]" />
            ) : null}
          </span>
          {!isRail ? <span className="flex-1 truncate">{label}</span> : null}
          {!isRail && badge && unreadCount > 0 ? (
            <span className="inline-flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-zinc-200 px-1.5 text-[10px] font-semibold leading-none text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          ) : null}
        </NavLink>
      ))}
    </div>
  );

  const renderSidebarContent = ({ isRail = false, showDesktopCollapse = true } = {}) => (
    <div className="flex h-full flex-col">
      {/* Header Lockup + Rail Toggle */}
      <div
        className={`flex items-center border-b border-zinc-200/80 px-4 py-4 dark:border-zinc-800 ${
          isRail ? 'justify-center px-2' : 'justify-between gap-2'
        }`}
      >
        <Link
          to="/dashboard"
          title={companyName}
          onClick={() => setSidebarOpen(false)}
          className={`flex min-w-0 items-center gap-2.5 ${isRail ? 'justify-center' : ''}`}
        >
          {logoSrc ? (
            <img
              src={logoSrc}
              alt=""
              className="h-8 w-8 shrink-0 rounded-lg object-cover ring-1 ring-zinc-200 dark:ring-zinc-700"
            />
          ) : (
            <BrandMark size="sm" />
          )}
          {!isRail ? (
            <span className="truncate text-[13.5px] font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
              {companyName}
            </span>
          ) : null}
        </Link>

        {showDesktopCollapse && !isRail ? (
          <button
            type="button"
            onClick={() => setCollapsed(true)}
            title="Collapse sidebar"
            aria-label="Collapse sidebar"
            className="hidden h-7 w-7 shrink-0 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-zinc-200/60 hover:text-zinc-800 dark:hover:bg-zinc-800 dark:hover:text-zinc-200 lg:inline-flex"
          >
            <PanelLeftClose size={15} />
          </button>
        ) : null}
      </div>

      {/* Minimalist Grouped Navigation */}
      <nav className={`flex-1 overflow-y-auto py-4 ${isRail ? 'space-y-4 px-2' : 'space-y-4 px-3'}`}>
        <div>
          {!isRail ? (
            <p className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-400 dark:text-zinc-500">
              {panelLabel(user?.role)}
            </p>
          ) : null}
          {renderNavGroup(mainNav, isRail)}
        </div>

        {workspaceNav.length > 0 ? (
          <div className="ins-sidebar-divider pt-4">
            {!isRail ? (
              <p className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-400 dark:text-zinc-500">
                Team
              </p>
            ) : null}
            {renderNavGroup(workspaceNav, isRail)}
          </div>
        ) : null}

        <div className="ins-sidebar-divider pt-4">
          {!isRail ? (
            <p className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-400 dark:text-zinc-500">
              Account
            </p>
          ) : null}
          {renderNavGroup(accountNav, isRail)}
        </div>
      </nav>

      {/* Bottom Profile Pill */}
      <div className={`border-t border-zinc-200/80 p-3 dark:border-zinc-800 ${isRail ? 'px-2' : ''}`}>
        {isRail ? (
          <div className="flex flex-col items-center gap-2">
            {showDesktopCollapse ? (
              <button
                type="button"
                onClick={() => setCollapsed(false)}
                title="Expand sidebar"
                aria-label="Expand sidebar"
                className="flex h-8 w-8 items-center justify-center rounded-full text-zinc-400 transition hover:bg-zinc-200/60 hover:text-zinc-800 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
              >
                <PanelLeftOpen size={15} />
              </button>
            ) : null}
            <Link
              to="/settings"
              title={`${user?.name || 'Profile'} (${roleLabel(user?.role)})`}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-zinc-900 text-xs font-semibold text-white ring-1 ring-zinc-300 dark:bg-zinc-100 dark:text-zinc-900 dark:ring-zinc-700"
            >
              {userInitials(user?.name, user?.email)}
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              title="Sign out"
              aria-label="Sign out"
              className="flex h-8 w-8 items-center justify-center rounded-full text-zinc-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-300"
            >
              <LogOut size={15} />
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2.5 rounded-2xl border border-zinc-200/90 bg-white px-2.5 py-2 shadow-[0_1px_2px_rgba(0,0,0,0.03)] dark:border-zinc-800 dark:bg-zinc-900/90">
            <Link
              to="/settings"
              onClick={() => setSidebarOpen(false)}
              className="flex min-w-0 flex-1 items-center gap-2.5"
            >
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-zinc-900 text-[11px] font-semibold text-white dark:bg-zinc-100 dark:text-zinc-900">
                {userInitials(user?.name, user?.email)}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  {user?.name}
                </p>
                <p className="truncate text-[10.5px] text-zinc-500 dark:text-zinc-400">
                  {roleLabel(user?.role)}
                </p>
              </div>
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              title="Sign out"
              aria-label="Sign out"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-300"
            >
              <LogOut size={14} />
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen app-shell-main">
      {/* Desktop Sidebar (Collapsible Rail <-> Expanded) */}
      <aside
        className={`ins-sidebar fixed inset-y-0 left-0 z-40 hidden transition-[width] duration-200 lg:block ${
          collapsed ? 'w-[4.5rem]' : 'w-[15.75rem]'
        }`}
      >
        {renderSidebarContent({ isRail: collapsed, showDesktopCollapse: true })}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-zinc-950/50 backdrop-blur-[2px]"
            aria-label="Close menu"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="ins-sidebar relative z-50 h-full w-[min(17.5rem,88vw)] shadow-2xl">
            <button
              type="button"
              className="absolute right-3 top-3.5 rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
              onClick={() => setSidebarOpen(false)}
              aria-label="Close sidebar"
            >
              <X size={18} />
            </button>
            {renderSidebarContent({ isRail: false, showDesktopCollapse: false })}
          </aside>
        </div>
      )}

      <div className={`transition-[padding] duration-200 ${collapsed ? 'lg:pl-[4.5rem]' : 'lg:pl-[15.75rem]'}`}>
        {/* Clean Minimal Sticky Header */}
        <header className="ins-topbar sticky top-0 z-30 pt-[env(safe-area-inset-top)]">
          <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4 sm:h-16 sm:px-6">
            <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
              <button
                type="button"
                className="ins-touch-btn inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 lg:hidden"
                onClick={() => setSidebarOpen(true)}
                aria-label="Open menu"
              >
                <Menu size={18} />
              </button>

              <div className="min-w-0">
                <div className="hidden items-center gap-1.5 text-[11px] font-medium text-zinc-400 dark:text-zinc-500 sm:flex">
                  <span className="truncate">{companyName}</span>
                  <span>/</span>
                  <span className="text-zinc-600 dark:text-zinc-300">{pageTitle}</span>
                </div>
                <h1 className="truncate text-[15px] font-bold tracking-tight text-zinc-900 dark:text-zinc-100 sm:text-[17px]">
                  {pageTitle}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2">
              <form onSubmit={handleQuickSearch} className="relative hidden md:block">
                <Search
                  size={14}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400"
                />
                <input
                  type="search"
                  value={quickSearch}
                  onChange={(event) => setQuickSearch(event.target.value)}
                  placeholder="Search tasks…"
                  aria-label="Quick search tasks"
                  className="h-9 w-52 rounded-full border border-zinc-200/90 bg-zinc-100/70 pl-8.5 pr-3.5 text-xs text-zinc-800 outline-none transition placeholder:text-zinc-400 focus:w-64 focus:border-zinc-400 focus:bg-white dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:focus:border-zinc-600 dark:focus:bg-zinc-950"
                />
              </form>

              <button
                type="button"
                onClick={() => setMobileSearchOpen((v) => !v)}
                aria-label="Toggle task search"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-600 transition hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 md:hidden"
              >
                <Search size={15} />
              </button>

              <Link
                to="/tasks?new=1"
                className="hidden h-9 items-center gap-1.5 rounded-full bg-zinc-900 px-3.5 text-xs font-semibold text-white transition hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white sm:inline-flex"
              >
                <Plus size={14} />
                New Task
              </Link>

              <button
                type="button"
                onClick={() => setIsDark((current) => !current)}
                aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
                title={isDark ? 'Light mode' : 'Dark mode'}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-600 transition hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                {isDark ? <Sun size={15} /> : <Moon size={15} />}
              </button>

              <button
                type="button"
                onClick={handleSoundButtonClick}
                aria-label={
                  !soundEnabled
                    ? 'Turn on notification sound'
                    : !audioUnlocked
                      ? 'Activate notification chime'
                      : 'Mute notification sound'
                }
                title={
                  !soundEnabled
                    ? 'Notification sound muted — click to enable'
                    : !audioUnlocked
                      ? 'Click once to activate browser chime'
                      : 'Notification sound on — click to mute'
                }
                className="relative flex h-9 w-9 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-600 transition hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                {soundEnabled ? <Volume2 size={15} /> : <VolumeX size={15} className="text-zinc-400" />}
                {soundEnabled && !audioUnlocked ? (
                  <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-amber-500 ring-2 ring-white dark:ring-zinc-950" />
                ) : null}
              </button>

              <button
                type="button"
                className="relative flex h-9 w-9 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-600 transition hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
                aria-label="Notifications"
                onClick={() => navigate('/reminders?tab=notifications')}
              >
                <Bell size={15} />
                {unreadCount > 0 ? (
                  <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-rose-500 px-1 text-[9.5px] font-bold leading-none text-white ring-2 ring-white dark:ring-zinc-950">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                ) : null}
              </button>

              <Link
                to="/settings"
                title="Account settings"
                className="hidden items-center gap-2 rounded-full border border-zinc-200 bg-white py-1 pl-1 pr-3 transition hover:border-zinc-300 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-zinc-700 lg:inline-flex"
              >
                <span className="flex h-6.5 w-6.5 items-center justify-center rounded-full bg-zinc-900 text-[10px] font-bold text-white dark:bg-zinc-100 dark:text-zinc-900">
                  {userInitials(user?.name, user?.email)}
                </span>
                <span className="max-w-[7rem] truncate text-xs font-semibold text-zinc-700 dark:text-zinc-200">
                  {user?.name || roleLabel(user?.role)}
                </span>
              </Link>
            </div>
          </div>

          {mobileSearchOpen && (
            <form
              onSubmit={handleQuickSearch}
              className="border-t border-zinc-200/80 px-4 py-2.5 dark:border-zinc-800 md:hidden"
            >
              <div className="relative">
                <Search
                  size={14}
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400"
                />
                <input
                  type="search"
                  autoFocus
                  value={quickSearch}
                  onChange={(event) => setQuickSearch(event.target.value)}
                  placeholder="Search tasks by title or description…"
                  className="h-10 w-full rounded-full border border-zinc-200 bg-zinc-50 pl-9 pr-4 text-sm text-zinc-900 outline-none focus:border-zinc-400 focus:bg-white dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
                />
              </div>
            </form>
          )}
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
