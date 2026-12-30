import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  Bell,
  Building2,
  Eye,
  EyeOff,
  Lock,
  LogOut,
  Moon,
  Sun,
  User as UserIcon,
  Users,
  Volume2,
} from 'lucide-react';
import api from '../api/axios';
import { emitSync, useLiveSync } from '../hooks/useLiveSync';
import { useAuth } from '../context/AuthContext';
import { formatISTDate } from '../utils/dateUtils';
import {
  SOUND_EVENT,
  isNotificationSoundEnabled,
  playNotificationSound,
  setNotificationSoundEnabled,
  unlockNotificationAudio,
} from '../utils/notifySound';
import { roleLabel, uploadsBaseUrl } from '../utils/taskUi';

const readIsDark = () => {
  try {
    return localStorage.getItem('workdesk_theme') === 'dark';
  } catch {
    return document.documentElement.classList.contains('dark');
  }
};

const userInitials = (name, email) => {
  const source = String(name || email || 'U').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return source.slice(0, 2).toUpperCase();
};

const fieldClass =
  'mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100';

const SettingsPage = () => {
  const { user, isBoss, logout, refreshUser } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState({ name: '', email: '' });
  const [prefs, setPrefs] = useState({
    taskAlerts: true,
    meetingAlerts: true,
    dailyReportReminder: true,
  });
  const [passwords, setPasswords] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [company, setCompany] = useState({ companyName: '', timezone: 'Asia/Kolkata' });
  const [logoFile, setLogoFile] = useState(null);
  const [logoPreviewUrl, setLogoPreviewUrl] = useState('');
  const [removeLogo, setRemoveLogo] = useState(false);
  const [bhSummary, setBhSummary] = useState({ active: 0, total: 0 });
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [savingCompany, setSavingCompany] = useState(false);
  const [isDark, setIsDark] = useState(readIsDark);
  const [soundEnabled, setSoundEnabled] = useState(isNotificationSoundEnabled);

  const applyUser = (nextUser, { syncForms = true } = {}) => {
    refreshUser(nextUser);
    if (!syncForms) return;
    setProfile({ name: nextUser.name || '', email: nextUser.email || '' });
    setPrefs({
      taskAlerts: nextUser.notificationPrefs?.taskAlerts !== false,
      meetingAlerts: nextUser.notificationPrefs?.meetingAlerts !== false,
      dailyReportReminder: nextUser.notificationPrefs?.dailyReportReminder !== false,
    });
    setCompany({
      companyName: nextUser.companyName || 'Inext Software Solutions',
      timezone: nextUser.timezone || 'Asia/Kolkata',
    });
  };

  const loadBhSummary = async () => {
    try {
      const usersRes = await api.get('/settings/users');
      const list = usersRes.data.users || [];
      setBhSummary({
        active: list.filter((item) => item.isActive).length,
        total: list.length,
      });
    } catch {
      // keep existing summary
    }
  };

  useEffect(() => {
    const load = async () => {
      try {
        const { data } = await api.get('/settings');
        applyUser(data.user);
        if (data.user.role === 'BOSS') {
          await loadBhSummary();
        }
      } catch (error) {
        toast.error(error.response?.data?.message || 'Unable to load settings');
      } finally {
        setLoading(false);
      }
    };

    load();
  }, []);

  useEffect(() => {
    const syncTheme = (event) => {
      if (event?.detail === 'dark' || event?.detail === 'light') {
        setIsDark(event.detail === 'dark');
      } else {
        setIsDark(readIsDark());
      }
    };
    window.addEventListener('workdesk:theme', syncTheme);
    return () => window.removeEventListener('workdesk:theme', syncTheme);
  }, []);

  useEffect(() => {
    const syncSound = (event) => {
      if (typeof event?.detail === 'boolean') {
        setSoundEnabled(event.detail);
      } else {
        setSoundEnabled(isNotificationSoundEnabled());
      }
    };
    window.addEventListener(SOUND_EVENT, syncSound);
    return () => window.removeEventListener(SOUND_EVENT, syncSound);
  }, []);

  useEffect(() => {
    if (!logoFile) {
      setLogoPreviewUrl('');
      return undefined;
    }
    const nextUrl = URL.createObjectURL(logoFile);
    setLogoPreviewUrl(nextUrl);
    return () => URL.revokeObjectURL(nextUrl);
  }, [logoFile]);

  // Keep company branding / role account info live-synced without clobbering form edits.
  useLiveSync(() => {
    api
      .get('/settings')
      .then(({ data }) => {
        if (data?.user) applyUser(data.user, { syncForms: false });
      })
      .catch(() => {});
    if (isBoss) loadBhSummary();
  });

  const handleSetTheme = (nextTheme) => {
    const nextDark = nextTheme === 'dark';
    setIsDark(nextDark);
    document.documentElement.classList.toggle('dark', nextDark);
    try {
      localStorage.setItem('workdesk_theme', nextTheme);
    } catch {
      // ignore storage failure
    }
    window.dispatchEvent(new CustomEvent('workdesk:theme', { detail: nextTheme }));
  };

  const saveProfile = async (event) => {
    event.preventDefault();
    const trimmedName = profile.name.trim();
    const trimmedEmail = profile.email.trim().toLowerCase();

    if (!trimmedName) {
      toast.error('Name is required');
      return;
    }
    const valid = isBoss
      ? /^[^\s@]+@[^\s@]+$/.test(trimmedEmail)
      : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail);
    if (!valid) {
      toast.error(isBoss ? 'Enter a valid email or login ID containing @' : 'Enter a valid email address');
      return;
    }

    setSavingProfile(true);
    try {
      const { data } = await api.put('/settings/profile', {
        name: trimmedName,
        email: trimmedEmail,
      });
      applyUser(data.user);
      emitSync();
      toast.success('Profile updated');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to update profile');
    } finally {
      setSavingProfile(false);
    }
  };

  const savePrefs = async (event) => {
    event.preventDefault();
    setSavingPrefs(true);
    try {
      const { data } = await api.put('/settings/profile', {
        notificationPrefs: prefs,
      });
      applyUser(data.user);
      emitSync();
      toast.success('Notification preferences saved');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to update notification preferences');
    } finally {
      setSavingPrefs(false);
    }
  };

  const savePassword = async (event) => {
    event.preventDefault();
    if (passwords.newPassword.length < 6) {
      toast.error('New password must be at least 6 characters');
      return;
    }
    if (passwords.newPassword !== passwords.confirmPassword) {
      toast.error('New password and confirmation do not match');
      return;
    }
    if (passwords.newPassword === passwords.currentPassword) {
      toast.error('New password must be different from your current password');
      return;
    }

    setSavingPassword(true);
    try {
      await api.put('/settings/password', {
        currentPassword: passwords.currentPassword,
        newPassword: passwords.newPassword,
      });
      setPasswords({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setShowCurrentPw(false);
      setShowNewPw(false);
      toast.success('Password updated');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to update password');
    } finally {
      setSavingPassword(false);
    }
  };

  const handleLogoChange = (event) => {
    const file = event.target.files?.[0] || null;
    if (!file) {
      setLogoFile(null);
      return;
    }
    if (!file.type.startsWith('image/')) {
      toast.error('Please select a valid image file (PNG, JPG, WebP, GIF)');
      event.target.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Company logo must be 5MB or smaller');
      event.target.value = '';
      return;
    }
    setLogoFile(file);
    setRemoveLogo(false);
  };

  const saveCompany = async (event) => {
    event.preventDefault();
    if (!company.companyName.trim()) {
      toast.error('Company name is required');
      return;
    }
    setSavingCompany(true);
    try {
      const formData = new FormData();
      formData.append('companyName', company.companyName.trim());
      formData.append('timezone', company.timezone || 'Asia/Kolkata');
      if (logoFile) {
        formData.append('companyLogo', logoFile);
      } else if (removeLogo) {
        formData.append('removeLogo', 'true');
      }
      const { data } = await api.put('/settings/company', formData);
      applyUser(data.user);
      setLogoFile(null);
      setRemoveLogo(false);
      emitSync();
      toast.success('Company branding updated');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to update company settings');
    } finally {
      setSavingCompany(false);
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  if (loading) return <p className="text-sm text-slate-500 dark:text-slate-400">Loading settings…</p>;

  const savedLogoSrc = !removeLogo && user?.companyLogo ? `${uploadsBaseUrl()}${user.companyLogo}` : '';
  const logoSrc = logoPreviewUrl || savedLogoSrc;
  const passwordMismatch =
    Boolean(passwords.confirmPassword) && passwords.newPassword !== passwords.confirmPassword;
  const sameAsCurrent =
    Boolean(passwords.currentPassword) &&
    Boolean(passwords.newPassword) &&
    passwords.newPassword === passwords.currentPassword;

  const notifOptions = [
    [
      'taskAlerts',
      'Task alerts',
      isBoss
        ? 'Employee-created tasks, updates, delays, approvals, comments, and overdue warnings'
        : 'Assignments, status updates, approvals, feedback, comments, and overdue warnings',
    ],
    [
      'meetingAlerts',
      'Schedule & meeting alerts',
      isBoss
        ? 'Meeting reminders and Employee schedule additions, updates, or removals'
        : 'Meeting reminders and schedule invites or updates from Admin',
    ],
    isBoss
      ? [
          'dailyReportReminder',
          'Employee daily report alerts',
          'Notify when an Employee submits today’s daily report or comments on it',
        ]
      : [
          'dailyReportReminder',
          'Daily report reminder',
          'Remind me at 5:00 PM IST if today’s daily report is still pending',
        ],
  ];

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">Settings</h1>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {isBoss
              ? 'Manage your Admin account, alerts, password, appearance, and company branding.'
              : 'Manage your Employee account, alerts, password, and appearance.'}
          </p>
        </div>
        <span className="hidden items-center gap-1.5 text-xs text-emerald-600 sm:inline-flex dark:text-emerald-400">
          <span className="h-2 w-2 rounded-full bg-emerald-500" />
          Live synced
        </span>
      </div>

      {/* Account overview strip */}
      <section className="page-card flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="flex min-w-0 items-center gap-3.5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-slate-900 text-sm font-semibold text-white dark:bg-blue-600">
            {userInitials(user?.name, user?.email)}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="truncate text-base font-semibold text-slate-900 dark:text-slate-100">
                {user?.name}
              </p>
              <span className="rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-blue-700 dark:border-blue-800/70 dark:bg-blue-950/60 dark:text-blue-300">
                {roleLabel(user?.role)}
              </span>
            </div>
            <p className="truncate text-xs text-slate-500 dark:text-slate-400">
              {user?.email} · {user?.companyName || 'Inext Software Solutions'}
            </p>
            {user?.createdAt ? (
              <p className="mt-0.5 text-[11px] text-slate-400 dark:text-slate-500">
                Active since {formatISTDate(user.createdAt)} · Timezone: IST
              </p>
            ) : null}
          </div>
        </div>
      </section>

      {/* Profile */}
      <form onSubmit={saveProfile} className="page-card space-y-4 p-5">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
          <UserIcon size={16} className="text-slate-500 dark:text-slate-400" />
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Profile</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Updates your display name and login ID immediately across the workspace.
            </p>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
            Display name *
            <input
              required
              value={profile.name}
              onChange={(event) => setProfile((current) => ({ ...current, name: event.target.value }))}
              className={fieldClass}
            />
          </label>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
            {isBoss ? 'Email / Login ID *' : 'Email *'}
            <input
              required
              type="text"
              autoComplete="username"
              value={profile.email}
              onChange={(event) => setProfile((current) => ({ ...current, email: event.target.value }))}
              className={fieldClass}
            />
          </label>
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingProfile}
            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white transition hover:bg-slate-800 disabled:opacity-60 sm:text-sm"
          >
            {savingProfile ? 'Saving…' : 'Save profile'}
          </button>
        </div>
      </form>

      {/* Notification preferences */}
      <form onSubmit={savePrefs} className="page-card space-y-4 p-5">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
          <Bell size={16} className="text-slate-500 dark:text-slate-400" />
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Notification preferences
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Choose which alerts appear in your Reminders &amp; Notifications feed.
            </p>
          </div>
        </div>
        <div className="space-y-3">
          {notifOptions.map(([key, label, hint]) => (
            <label
              key={key}
              className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-100 bg-slate-50/60 p-3 transition hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900/50 dark:hover:bg-slate-800/60"
            >
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600"
                checked={prefs[key]}
                onChange={(event) =>
                  setPrefs((current) => ({ ...current, [key]: event.target.checked }))
                }
              />
              <span>
                <span className="block text-sm font-medium text-slate-900 dark:text-slate-100">
                  {label}
                </span>
                <span className="block text-xs text-slate-500 dark:text-slate-400">{hint}</span>
              </span>
            </label>
          ))}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/60 p-3 dark:border-slate-800 dark:bg-slate-900/50">
            <label className="flex cursor-pointer items-start gap-3">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600"
                checked={soundEnabled}
                onChange={async (event) => {
                  const next = setNotificationSoundEnabled(event.target.checked);
                  setSoundEnabled(next);
                  if (next) {
                    await unlockNotificationAudio();
                    playNotificationSound({ force: true });
                  }
                }}
              />
              <span>
                <span className="block text-sm font-medium text-slate-900 dark:text-slate-100">
                  Notification sound alert
                </span>
                <span className="block text-xs text-slate-500 dark:text-slate-400">
                  Play an audio chime in this browser when new notifications arrive
                </span>
              </span>
            </label>
            <button
              type="button"
              onClick={async () => {
                await unlockNotificationAudio();
                const played = playNotificationSound({ force: true });
                if (played) {
                  toast.success('Test sound played');
                } else {
                  toast.error('Audio output unavailable in this browser');
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Volume2 size={14} />
              Test sound
            </button>
          </div>
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingPrefs}
            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white transition hover:bg-slate-800 disabled:opacity-60 sm:text-sm"
          >
            {savingPrefs ? 'Saving…' : 'Save preferences'}
          </button>
        </div>
      </form>

      {/* Appearance */}
      <section className="page-card flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Appearance</h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Synced with the theme toggle in the top bar on this device.
          </p>
        </div>
        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-slate-800 dark:bg-slate-900/70">
          <button
            type="button"
            onClick={() => handleSetTheme('light')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              !isDark
                ? 'bg-slate-900 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            <Sun size={14} /> Light
          </button>
          <button
            type="button"
            onClick={() => handleSetTheme('dark')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              isDark
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            <Moon size={14} /> Dark
          </button>
        </div>
      </section>

      {/* Change password */}
      <form onSubmit={savePassword} className="page-card space-y-4 p-5">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
          <Lock size={16} className="text-slate-500 dark:text-slate-400" />
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Change password</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Minimum 6 characters. Use a strong password you don&apos;t reuse elsewhere.
            </p>
          </div>
        </div>
        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
          Current password *
          <div className="relative">
            <input
              required
              type={showCurrentPw ? 'text' : 'password'}
              autoComplete="current-password"
              value={passwords.currentPassword}
              onChange={(event) =>
                setPasswords((current) => ({ ...current, currentPassword: event.target.value }))
              }
              className={`${fieldClass} pr-10`}
            />
            <button
              type="button"
              onClick={() => setShowCurrentPw((v) => !v)}
              aria-label={showCurrentPw ? 'Hide current password' : 'Show current password'}
              className="absolute right-2.5 top-[calc(50%+3px)] -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              {showCurrentPw ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
            New password *
            <div className="relative">
              <input
                required
                type={showNewPw ? 'text' : 'password'}
                autoComplete="new-password"
                minLength={6}
                value={passwords.newPassword}
                onChange={(event) =>
                  setPasswords((current) => ({ ...current, newPassword: event.target.value }))
                }
                className={`${fieldClass} pr-10`}
              />
              <button
                type="button"
                onClick={() => setShowNewPw((v) => !v)}
                aria-label={showNewPw ? 'Hide new password' : 'Show new password'}
                className="absolute right-2.5 top-[calc(50%+3px)] -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                {showNewPw ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </label>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
            Confirm new password *
            <input
              required
              type={showNewPw ? 'text' : 'password'}
              autoComplete="new-password"
              minLength={6}
              value={passwords.confirmPassword}
              onChange={(event) =>
                setPasswords((current) => ({ ...current, confirmPassword: event.target.value }))
              }
              className={fieldClass}
            />
          </label>
        </div>
        {passwordMismatch ? (
          <p className="text-xs text-red-600 dark:text-red-400">
            New password and confirmation do not match.
          </p>
        ) : sameAsCurrent ? (
          <p className="text-xs text-amber-600 dark:text-amber-400">
            New password must be different from your current password.
          </p>
        ) : null}
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingPassword || passwordMismatch || sameAsCurrent}
            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white transition hover:bg-slate-800 disabled:opacity-60 sm:text-sm"
          >
            {savingPassword ? 'Saving…' : 'Update password'}
          </button>
        </div>
      </form>

      {isBoss ? (
        <>
          <form onSubmit={saveCompany} className="page-card space-y-4 p-5">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
              <Building2 size={16} className="text-slate-500 dark:text-slate-400" />
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Company branding
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Applies live to both Admin and Employee panels.
                </p>
              </div>
            </div>
            {logoSrc ? (
              <div className="flex items-center gap-3">
                <img
                  src={logoSrc}
                  alt="Company logo"
                  className="h-12 w-12 rounded-xl object-cover ring-1 ring-slate-200 dark:ring-slate-700"
                />
                <div className="text-xs">
                  <p className="font-medium text-slate-700 dark:text-slate-200">
                    {logoPreviewUrl ? 'New logo preview (save to apply)' : 'Current company logo'}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setLogoFile(null);
                      setRemoveLogo(true);
                    }}
                    className="mt-0.5 font-medium text-red-600 hover:underline dark:text-red-400"
                  >
                    Remove logo
                  </button>
                </div>
              </div>
            ) : null}
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Company name *
              <input
                required
                value={company.companyName}
                onChange={(event) =>
                  setCompany((current) => ({ ...current, companyName: event.target.value }))
                }
                className={fieldClass}
              />
            </label>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Company logo (PNG / JPG / WebP · max 5 MB)
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                onChange={handleLogoChange}
                className="mt-1.5 block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border file:border-slate-200 file:bg-slate-50 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-slate-700 hover:file:bg-slate-100 dark:text-slate-300 dark:file:border-slate-700 dark:file:bg-slate-800 dark:file:text-slate-200"
              />
              {logoFile ? (
                <span className="mt-1 block text-[11px] font-normal text-slate-500 dark:text-slate-400">
                  Selected: {logoFile.name}
                </span>
              ) : null}
            </label>
            <div className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-300">
              Workspace timezone: <span className="font-semibold text-slate-800 dark:text-slate-100">Asia/Kolkata (IST)</span>
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingCompany}
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white transition hover:bg-slate-800 disabled:opacity-60 sm:text-sm"
              >
                {savingCompany ? 'Saving…' : 'Save company settings'}
              </button>
            </div>
          </form>

          <section className="page-card flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="rounded-xl bg-slate-100 p-2.5 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                <Users size={18} />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Employee management
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {bhSummary.active} active · {bhSummary.total} total. Add, edit, disable, or delete Employee accounts.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                to="/employees?add=1"
                className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-slate-800"
              >
                Add Employee
              </Link>
              <Link
                to="/employees"
                className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Manage all
              </Link>
            </div>
          </section>
        </>
      ) : null}

      <section className="page-card flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Sign out</h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            End your session on this device.
          </p>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-200 px-3.5 py-2 text-xs font-medium text-red-700 transition hover:bg-red-50 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/40 sm:text-sm"
        >
          <LogOut size={14} />
          Sign out
        </button>
      </section>
    </div>
  );
};

export default SettingsPage;
