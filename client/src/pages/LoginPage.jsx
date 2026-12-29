import { useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  ArrowRight,
  Briefcase,
  Eye,
  EyeOff,
  Lock,
  Moon,
  ShieldCheck,
  Sun,
  User,
  X,
} from 'lucide-react';
import api from '../api/axios';
import BrandMark from '../components/BrandMark';
import { useAuth } from '../context/AuthContext';
import { COMPANY, LOGIN_COPY, ROLE_OPTIONS, normalizeLoginId } from '../config/company';

const readStoredTheme = () => {
  try {
    return localStorage.getItem('workdesk_theme') === 'dark';
  } catch {
    return false;
  }
};

const WORKFLOW_ITEMS = [
  {
    step: '01',
    title: 'Task Assignment & Sign-off',
    detail: 'Assign tasks, track progress remarks, and approve finished deliverables.',
  },
  {
    step: '02',
    title: 'IST Schedule & Reminders',
    detail: 'Coordinate daily blocks, meetings, and deadline follow-ups cleanly.',
  },
  {
    step: '03',
    title: 'Daily Work Summaries',
    detail: 'Record end-of-day updates with direct Admin feedback in one place.',
  },
];

const LoginPage = () => {
  const { isAuthenticated, loading, login } = useAuth();
  const navigate = useNavigate();
  const [activeProfile, setActiveProfile] = useState(ROLE_OPTIONS[0]);
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldsEditable, setFieldsEditable] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [isDark, setIsDark] = useState(readStoredTheme);
  const [submitting, setSubmitting] = useState(false);

  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotSubmitting, setForgotSubmitting] = useState(false);
  const [resetMessage, setResetMessage] = useState('');

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    try {
      localStorage.setItem('workdesk_theme', isDark ? 'dark' : 'light');
    } catch {
      // ignore storage failure
    }
  }, [isDark]);

  if (!loading && isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  const signIn = async (id, pass, role) => {
    const email = normalizeLoginId(id);
    if (!email || !email.includes('@')) {
      const msg = 'Please enter a valid registered email address.';
      setLoginError(msg);
      toast.error(msg);
      return;
    }
    if (!pass) {
      const msg = 'Please enter your password.';
      setLoginError(msg);
      toast.error(msg);
      return;
    }

    setLoginError('');
    setSubmitting(true);

    try {
      await login(email, pass, role);
      toast.success('Signed in successfully');
      navigate('/dashboard', { replace: true });
    } catch (error) {
      const msg = error.response?.data?.message || 'Invalid email or password';
      setLoginError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogin = async (event) => {
    event.preventDefault();
    await signIn(loginId, password, activeProfile.role);
  };

  const handleRoleSelect = (profile) => {
    setActiveProfile(profile);
    setLoginError('');
  };

  const handleForgotPassword = async (event) => {
    event.preventDefault();
    setForgotSubmitting(true);
    setResetMessage('');

    try {
      const { data } = await api.post('/auth/forgot-password', {
        email: normalizeLoginId(forgotEmail),
      });
      setResetMessage(data.message);
      toast.success('Reset request recorded');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to start password reset');
    } finally {
      setForgotSubmitting(false);
    }
  };

  return (
    <div className="min-h-dvh bg-white text-zinc-900 dark:bg-[#0c0d10] dark:text-zinc-100 lg:grid lg:min-h-screen lg:grid-cols-12">
      {/* Mobile Compact Header */}
      <header className="flex items-center justify-between border-b border-zinc-200 px-5 py-3.5 dark:border-zinc-800 lg:hidden">
        <div className="flex min-w-0 items-center gap-3">
          <BrandMark size="sm" />
          <div className="min-w-0">
            <p className="truncate text-sm font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
              {COMPANY.name}
            </p>
            <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
              Admin &amp; Employee Portal
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setIsDark((current) => !current)}
          aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-zinc-200 bg-zinc-50 text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
        >
          {isDark ? <Sun size={15} /> : <Moon size={15} />}
        </button>
      </header>

      {/* Desktop Editorial Left Panel */}
      <aside className="hidden border-r border-zinc-200 bg-[#111216] px-12 py-12 text-zinc-100 dark:border-zinc-800 lg:col-span-5 lg:flex lg:flex-col lg:justify-between xl:col-span-6">
        <div className="flex items-center gap-3.5">
          <BrandMark size="md" />
          <div>
            <p className="text-base font-bold tracking-tight text-white">{COMPANY.name}</p>
            <p className="text-xs text-zinc-400">{COMPANY.tagline}</p>
          </div>
        </div>

        <div className="my-10 max-w-lg">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-zinc-400">
            Operations Workspace
          </p>
          <h1 className="mt-3 text-3xl font-semibold leading-snug tracking-tight text-white xl:text-[2.15rem]">
            {LOGIN_COPY.heroTitle}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-zinc-400">
            {LOGIN_COPY.heroText}
          </p>

          <div className="mt-9 divide-y divide-zinc-800 border-y border-zinc-800">
            {WORKFLOW_ITEMS.map((item) => (
              <div key={item.step} className="flex items-start gap-4 py-4">
                <span className="pt-0.5 font-mono text-xs font-semibold text-zinc-500">
                  {item.step}
                </span>
                <div>
                  <p className="text-sm font-medium text-zinc-100">{item.title}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-zinc-400">{item.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
          <span>{COMPANY.locationLine}</span>
          <span>{COMPANY.hoursNote}</span>
        </div>
      </aside>

      {/* Sign-In Form Canvas */}
      <main className="relative flex flex-1 items-center justify-center px-5 py-10 ins-safe-bottom sm:px-8 lg:col-span-7 xl:col-span-6">
        <button
          type="button"
          onClick={() => setIsDark((current) => !current)}
          aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
          title={isDark ? 'Light mode' : 'Dark mode'}
          className="absolute right-6 top-6 hidden h-9 w-9 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-600 transition hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800 lg:inline-flex"
        >
          {isDark ? <Sun size={15} /> : <Moon size={15} />}
        </button>

        <div className="w-full max-w-[23.5rem]">
          <div>
            <p className="hidden text-xs font-semibold uppercase tracking-[0.14em] text-zinc-400 dark:text-zinc-500 lg:block">
              {COMPANY.shortName} Portal
            </p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight text-zinc-950 dark:text-white">
              {LOGIN_COPY.formTitle}
            </h2>
            <p className="mt-1.5 text-sm text-zinc-500 dark:text-zinc-400">
              {LOGIN_COPY.formSubtitle}
            </p>
          </div>

          <div className="mt-7">
            <p className="mb-2 text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              {LOGIN_COPY.roleLabel}
            </p>
            <div className="ins-role-switch" role="tablist" aria-label="Role">
              {ROLE_OPTIONS.map((profile) => {
                const Icon = profile.key === 'boss' ? ShieldCheck : Briefcase;
                return (
                  <button
                    key={profile.key}
                    type="button"
                    role="tab"
                    aria-selected={activeProfile.key === profile.key}
                    disabled={submitting}
                    onClick={() => handleRoleSelect(profile)}
                  >
                    <Icon size={15} className="shrink-0" />
                    {profile.roleLabel}
                  </button>
                );
              })}
            </div>
          </div>

          <form className="mt-6 space-y-4" autoComplete="off" onSubmit={handleLogin}>
            {loginError ? (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-900/70 dark:bg-rose-950/50 dark:text-rose-300"
              >
                {loginError}
              </div>
            ) : null}

            <div>
              <label
                htmlFor="login-user-id"
                className="mb-1.5 block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
              >
                {LOGIN_COPY.userIdLabel}
              </label>
              <div className="relative">
                <User
                  size={16}
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400"
                />
                <input
                  id="login-user-id"
                  name="ins-portal-account"
                  type="email"
                  value={loginId}
                  onChange={(event) => setLoginId(event.target.value)}
                  onFocus={() => setFieldsEditable(true)}
                  onPointerDown={() => setFieldsEditable(true)}
                  readOnly={!fieldsEditable}
                  className="ins-field cursor-text !pl-10"
                  autoComplete="off"
                  placeholder="name@company.com"
                  required
                />
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label
                  htmlFor="login-password"
                  className="text-xs font-semibold text-zinc-700 dark:text-zinc-300"
                >
                  {LOGIN_COPY.passwordLabel}
                </label>
                <button
                  type="button"
                  className="text-xs font-medium text-blue-600 transition hover:text-blue-700 dark:text-blue-400"
                  onClick={() => {
                    setForgotEmail(loginId);
                    setResetMessage('');
                    setForgotOpen(true);
                  }}
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <Lock
                  size={16}
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400"
                />
                <input
                  id="login-password"
                  name="ins-portal-secret"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  onFocus={() => setFieldsEditable(true)}
                  onPointerDown={() => setFieldsEditable(true)}
                  readOnly={!fieldsEditable}
                  className="ins-field cursor-text !pl-10 !pr-10"
                  autoComplete="new-password"
                  placeholder="Enter your password"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-zinc-400 transition hover:text-zinc-700 dark:hover:text-zinc-200"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="mt-2 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-zinc-950 px-4 text-sm font-semibold text-white transition hover:bg-zinc-800 disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white"
            >
              <span>{submitting ? 'Signing in…' : LOGIN_COPY.submitLabel}</span>
              {!submitting ? <ArrowRight size={15} /> : null}
            </button>
          </form>

          <p className="mt-8 text-center text-xs text-zinc-400 dark:text-zinc-500">
            © {new Date().getFullYear()} {COMPANY.name}. {LOGIN_COPY.footer}
          </p>
        </div>
      </main>

      {forgotOpen && (
        <div className="ins-modal-overlay bg-zinc-950/55 backdrop-blur-[2px]">
          <div className="ins-modal-panel ins-card max-w-md border border-zinc-200 p-5 text-zinc-900 dark:border-zinc-800 dark:text-zinc-100 sm:p-6">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-lg font-semibold">Forgot password</h2>
                <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                  Enter your User ID or email to reset access.
                </p>
              </div>
              <button
                type="button"
                className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800"
                onClick={() => setForgotOpen(false)}
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>

            <form className="mt-5 space-y-4" onSubmit={handleForgotPassword}>
              <label className="block">
                <span className="mb-2 block text-sm font-medium text-zinc-700 dark:text-zinc-300">
                  Registered Email
                </span>
                <input
                  type="email"
                  value={forgotEmail}
                  onChange={(event) => setForgotEmail(event.target.value)}
                  className="ins-field"
                  placeholder="name@company.com"
                  required
                />
              </label>
              <button
                type="submit"
                disabled={forgotSubmitting}
                className="inline-flex h-11 w-full items-center justify-center rounded-xl bg-zinc-950 px-4 text-sm font-semibold text-white transition hover:bg-zinc-800 disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white"
              >
                {forgotSubmitting ? 'Submitting…' : 'Request password reset'}
              </button>
            </form>

            {resetMessage && (
              <p className="mt-4 text-sm text-zinc-600 dark:text-zinc-300">{resetMessage}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default LoginPage;
