import { useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  ArrowRight,
  Briefcase,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Eye,
  EyeOff,
  Lock,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  User,
  X,
} from 'lucide-react';
import api from '../api/axios';
import BrandMark from '../components/BrandMark';
import { useAuth } from '../context/AuthContext';
import { COMPANY, LOGIN_COPY, QUICK_LOGINS, normalizeLoginId } from '../config/company';

const readStoredTheme = () => {
  try {
    return localStorage.getItem('workdesk_theme') === 'dark';
  } catch {
    return false;
  }
};

const LoginPage = () => {
  const { isAuthenticated, loading, login } = useAuth();
  const navigate = useNavigate();
  const [activeProfile, setActiveProfile] = useState(QUICK_LOGINS[0]);
  const [loginId, setLoginId] = useState(QUICK_LOGINS[0].loginId);
  const [password, setPassword] = useState(QUICK_LOGINS[0].password);
  const [showPassword, setShowPassword] = useState(false);
  const [isDark, setIsDark] = useState(readStoredTheme);
  const [submitting, setSubmitting] = useState(false);

  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotSubmitting, setForgotSubmitting] = useState(false);
  const [resetMessage, setResetMessage] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resettingPassword, setResettingPassword] = useState(false);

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

  const signIn = async (id, pass, roleKey) => {
    setSubmitting(true);

    try {
      const expectedRole = roleKey === 'boss' ? 'BOSS' : 'BUSINESS_HEAD';
      await login(normalizeLoginId(id), pass, expectedRole);
      toast.success('Signed in successfully');
      navigate('/dashboard', { replace: true });
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to sign in');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogin = async (event) => {
    event.preventDefault();
    await signIn(loginId, password, activeProfile.key);
  };

  const handleRoleSelect = (profile) => {
    const isUsingDemoCreds = QUICK_LOGINS.some(
      (item) =>
        item.loginId === loginId.trim().toLowerCase() &&
        item.password === password
    );
    setActiveProfile(profile);
    if (isUsingDemoCreds || (!loginId.trim() && !password)) {
      setLoginId(profile.loginId);
      setPassword(profile.password);
    }
  };

  const handleForgotPassword = async (event) => {
    event.preventDefault();
    setForgotSubmitting(true);
    setResetMessage('');
    setResetToken('');

    try {
      const { data } = await api.post('/auth/forgot-password', {
        email: normalizeLoginId(forgotEmail),
      });
      setResetMessage(data.message);
      if (data.resetToken) {
        setResetToken(data.resetToken);
      }
      toast.success('Reset request submitted');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to start password reset');
    } finally {
      setForgotSubmitting(false);
    }
  };

  const handleResetPassword = async (event) => {
    event.preventDefault();
    setResettingPassword(true);
    try {
      const { data } = await api.post('/auth/reset-password', {
        token: resetToken,
        newPassword: resetNewPassword,
      });
      toast.success(data.message || 'Password reset successfully');
      setPassword(resetNewPassword);
      setLoginId(forgotEmail);
      setResetToken('');
      setResetNewPassword('');
      setResetMessage('');
      setForgotOpen(false);
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to reset password');
    } finally {
      setResettingPassword(false);
    }
  };

  return (
    <div className="min-h-dvh bg-slate-50 dark:bg-[#090d16] lg:grid lg:min-h-screen lg:grid-cols-12">
      {/* Mobile Compact Aurora Banner */}
      <section className="ins-hero relative overflow-hidden px-5 py-6 text-white lg:hidden">
        <div className="ins-hero-grid absolute inset-0" aria-hidden />
        <div className="relative flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <BrandMark />
            <div className="min-w-0">
              <p className="truncate text-base font-bold tracking-tight">{COMPANY.name}</p>
              <p className="mt-0.5 truncate text-xs text-slate-300">Admin & Employee Portal</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIsDark((current) => !current)}
            aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-white backdrop-blur transition hover:bg-white/20"
          >
            {isDark ? <Sun size={16} /> : <Moon size={16} />}
          </button>
        </div>
      </section>

      {/* Desktop Left Showcase Panel */}
      <section className="ins-hero relative hidden overflow-hidden px-12 py-12 text-white lg:col-span-6 lg:flex lg:flex-col lg:justify-between xl:col-span-7">
        <div className="ins-hero-grid absolute inset-0" aria-hidden />

        <div className="relative flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <BrandMark size="lg" />
            <div>
              <p className="text-lg font-bold tracking-tight text-white">{COMPANY.name}</p>
              <p className="mt-0.5 text-xs text-slate-300">{COMPANY.tagline}</p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-semibold text-sky-200 backdrop-blur">
            <Sparkles size={12} />
            IST Live Sync
          </span>
        </div>

        <div className="relative my-10 max-w-xl">
          <h1 className="text-3xl font-bold leading-tight tracking-tight text-white xl:text-4xl">
            Streamlined work ops for{' '}
            <span className="bg-gradient-to-r from-sky-300 via-blue-300 to-cyan-200 bg-clip-text text-transparent">
              Admin &amp; Employee teams.
            </span>
          </h1>
          <p className="mt-4 max-w-lg text-sm leading-relaxed text-slate-300">
            {LOGIN_COPY.heroText}
          </p>

          {/* Frosted Glass Feature Bento Cards */}
          <div className="mt-8 grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-4 backdrop-blur-md">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-blue-500/20 text-sky-300">
                <CheckCircle2 size={16} />
              </span>
              <p className="mt-3 text-xs font-semibold text-white">Tasks &amp; Sign-off</p>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
                Assign work, track progress, and approve completions.
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-4 backdrop-blur-md">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-cyan-500/20 text-cyan-300">
                <CalendarClock size={16} />
              </span>
              <p className="mt-3 text-xs font-semibold text-white">IST Schedule</p>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
                Coordinate calendar blocks, meetings, and reminders.
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-4 backdrop-blur-md">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-500/20 text-indigo-300">
                <ClipboardCheck size={16} />
              </span>
              <p className="mt-3 text-xs font-semibold text-white">Daily EOD Logs</p>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
                Submit daily summaries with direct Admin feedback.
              </p>
            </div>
          </div>
        </div>

        <div className="relative flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-5 text-xs text-slate-400">
          <span>{COMPANY.locationLine}</span>
          <span>{COMPANY.hoursNote}</span>
        </div>
      </section>

      {/* Right Sign-in Studio Panel */}
      <section className="relative flex flex-1 items-center justify-center px-4 py-8 ins-safe-bottom sm:px-8 sm:py-12 lg:col-span-6 lg:min-h-screen xl:col-span-5">
        <button
          type="button"
          onClick={() => setIsDark((current) => !current)}
          aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
          title={isDark ? 'Light mode' : 'Dark mode'}
          className="absolute right-6 top-6 hidden h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-xs transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 lg:inline-flex"
        >
          {isDark ? <Sun size={16} /> : <Moon size={16} />}
        </button>

        <div className="w-full max-w-[27rem]">
          <div className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-xl shadow-slate-900/[0.05] dark:border-slate-800 dark:bg-slate-900 dark:shadow-black/40 sm:p-8">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                <ShieldCheck size={12} />
                Workspace Access
              </span>
              <h2 className="mt-3 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                {LOGIN_COPY.formTitle}
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                {LOGIN_COPY.formSubtitle}
              </p>
            </div>

            <div className="mt-6">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {LOGIN_COPY.roleLabel}
              </p>
              <div className="ins-role-switch" role="tablist" aria-label="Role">
                {QUICK_LOGINS.map((profile) => {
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

            <form className="mt-6 space-y-4" onSubmit={handleLogin}>
              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {LOGIN_COPY.userIdLabel}
                </span>
                <div className="relative">
                  <User
                    size={16}
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    type="text"
                    value={loginId}
                    onChange={(event) => setLoginId(event.target.value)}
                    className="ins-field !pl-10"
                    autoComplete="username"
                    placeholder="Enter user ID or email"
                    required
                  />
                </div>
              </label>

              <label className="block">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {LOGIN_COPY.passwordLabel}
                  </span>
                  <button
                    type="button"
                    className="text-xs font-semibold text-blue-600 transition hover:text-blue-700 dark:text-blue-400"
                    onClick={() => {
                      setForgotEmail(loginId);
                      setResetMessage('');
                      setResetToken('');
                      setResetNewPassword('');
                      setForgotOpen(true);
                    }}
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <Lock
                    size={16}
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    className="ins-field !pl-10 !pr-10"
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 transition hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </label>

              <button
                type="submit"
                disabled={submitting}
                className="ins-btn-primary mt-2 inline-flex items-center justify-center gap-2"
              >
                <span>{submitting ? 'Signing in…' : LOGIN_COPY.submitLabel}</span>
                {!submitting ? <ArrowRight size={16} /> : null}
              </button>
            </form>
          </div>

          <p className="mt-6 text-center text-xs text-slate-400 dark:text-slate-500">
            © {new Date().getFullYear()} {COMPANY.name}. {LOGIN_COPY.footer}
          </p>
        </div>
      </section>

      {forgotOpen && (
        <div className="ins-modal-overlay bg-slate-900/55 backdrop-blur-[2px]">
          <div className="ins-modal-panel ins-card max-w-md border border-slate-200 p-5 text-slate-900 dark:border-slate-800 dark:text-slate-100 sm:p-6">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-lg font-semibold">Forgot password</h2>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  Enter your User ID or email to reset access.
                </p>
              </div>
              <button
                type="button"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                onClick={() => setForgotOpen(false)}
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>

            <form className="mt-5 space-y-4" onSubmit={handleForgotPassword}>
              <label className="block">
                <span className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
                  User ID / Email
                </span>
                <input
                  type="text"
                  value={forgotEmail}
                  onChange={(event) => setForgotEmail(event.target.value)}
                  className="ins-field"
                  required
                />
              </label>
              <button type="submit" disabled={forgotSubmitting} className="ins-btn-primary">
                {forgotSubmitting ? 'Sending…' : 'Send reset link'}
              </button>
            </form>

            {resetMessage && (
              <p className="mt-4 text-sm text-slate-600 dark:text-slate-300">{resetMessage}</p>
            )}
            {resetToken && (
              <form
                className="mt-4 space-y-3 border-t border-slate-100 pt-4 dark:border-slate-800"
                onSubmit={handleResetPassword}
              >
                <p className="break-all rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-[11px] text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  Token: {resetToken}
                </p>
                <label className="block">
                  <span className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                    New password
                  </span>
                  <input
                    type="password"
                    minLength={6}
                    value={resetNewPassword}
                    onChange={(event) => setResetNewPassword(event.target.value)}
                    className="ins-field"
                    required
                  />
                </label>
                <button type="submit" disabled={resettingPassword} className="ins-btn-primary">
                  {resettingPassword ? 'Resetting…' : 'Set new password'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default LoginPage;
