import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { X } from 'lucide-react';
import api from '../api/axios';
import BrandMark from '../components/BrandMark';
import { useAuth } from '../context/AuthContext';
import { COMPANY, LOGIN_COPY, QUICK_LOGINS, normalizeLoginId } from '../config/company';

const LoginPage = () => {
  const { isAuthenticated, loading, login } = useAuth();
  const navigate = useNavigate();
  const [activeProfile, setActiveProfile] = useState(QUICK_LOGINS[0]);
  const [loginId, setLoginId] = useState(QUICK_LOGINS[0].loginId);
  const [password, setPassword] = useState(QUICK_LOGINS[0].password);
  const [submitting, setSubmitting] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotSubmitting, setForgotSubmitting] = useState(false);
  const [resetMessage, setResetMessage] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resettingPassword, setResettingPassword] = useState(false);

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
    <div className="min-h-dvh lg:grid lg:min-h-screen lg:grid-cols-2">
      <section className="ins-hero relative overflow-hidden px-5 py-6 text-white max-lg:block lg:hidden">
        <div className="ins-hero-grid absolute inset-0" aria-hidden />
        <div className="relative flex items-start gap-3">
          <BrandMark />
          <div className="min-w-0">
            <p className="text-base font-semibold">{COMPANY.name}</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-300">{LOGIN_COPY.heroTitle}</p>
          </div>
        </div>
      </section>

      <section className="ins-hero relative hidden overflow-hidden px-12 py-14 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="ins-hero-grid absolute inset-0" aria-hidden />

        <div className="relative">
          <div className="flex items-center gap-4">
            <BrandMark size="lg" />
            <div>
              <p className="text-xl font-semibold tracking-tight">{COMPANY.name}</p>
              <p className="mt-0.5 text-sm text-slate-300">{COMPANY.tagline}</p>
            </div>
          </div>

          <h1 className="mt-20 max-w-md text-3xl font-semibold leading-snug tracking-tight">
            {LOGIN_COPY.heroTitle}
          </h1>
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-slate-300">{LOGIN_COPY.heroText}</p>
        </div>

        <p className="relative text-sm text-slate-400">{COMPANY.locationLine}</p>
      </section>

      <section className="flex flex-1 items-center justify-center border-slate-200 bg-white px-4 py-8 ins-safe-bottom sm:px-6 sm:py-12 lg:min-h-screen lg:border-l">
        <div className="ins-login-panel w-full max-w-md">
          <div className="lg:mt-0">
            <p className="hidden text-sm font-medium text-slate-600 lg:block">{COMPANY.name}</p>
            <h2 className="mt-0 text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl lg:mt-1">
              {LOGIN_COPY.formTitle}
            </h2>
            <p className="mt-2 text-sm text-slate-500">{LOGIN_COPY.formSubtitle}</p>
          </div>

          <div className="mt-8">
            <p className="mb-2 text-sm font-medium text-slate-700">{LOGIN_COPY.roleLabel}</p>
            <div className="ins-role-switch" role="tablist" aria-label="Role">
              {QUICK_LOGINS.map((profile) => (
                <button
                  key={profile.key}
                  type="button"
                  role="tab"
                  aria-selected={activeProfile.key === profile.key}
                  disabled={submitting}
                  onClick={() => handleRoleSelect(profile)}
                >
                  {profile.roleLabel}
                </button>
              ))}
            </div>
          </div>

          <form className="mt-6 space-y-4" onSubmit={handleLogin}>
            <label className="block">
              <span className="mb-2 block text-sm font-medium text-slate-700">{LOGIN_COPY.userIdLabel}</span>
              <input
                type="text"
                value={loginId}
                onChange={(event) => setLoginId(event.target.value)}
                className="ins-field"
                autoComplete="username"
                required
              />
            </label>

            <label className="block">
              <span className="mb-2 block text-sm font-medium text-slate-700">{LOGIN_COPY.passwordLabel}</span>
              <input
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="ins-field"
                autoComplete="current-password"
                required
              />
            </label>

            <div className="flex justify-end">
              <button
                type="button"
                className="text-sm font-medium text-blue-700 hover:text-blue-800"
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

            <button type="submit" disabled={submitting} className="ins-btn-primary">
              {submitting ? 'Signing in…' : LOGIN_COPY.submitLabel}
            </button>
          </form>

          <p className="mt-8 text-center text-xs text-slate-400">
            © {new Date().getFullYear()} {COMPANY.name}. {LOGIN_COPY.footer}
          </p>
        </div>
      </section>

      {forgotOpen && (
        <div className="ins-modal-overlay bg-slate-900/55 backdrop-blur-[2px]">
          <div className="ins-modal-panel ins-card max-w-md border-0 p-5 text-slate-900 sm:border sm:p-6">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-lg font-semibold">Forgot password</h2>
                <p className="mt-1 text-sm text-slate-500">Enter your User ID or email to reset access.</p>
              </div>
              <button
                type="button"
                className="text-slate-400 hover:text-slate-700"
                onClick={() => setForgotOpen(false)}
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>

            <form className="mt-5 space-y-4" onSubmit={handleForgotPassword}>
              <label className="block">
                <span className="mb-2 block text-sm font-medium text-slate-700">User ID / Email</span>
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

            {resetMessage && <p className="mt-4 text-sm text-slate-600">{resetMessage}</p>}
            {resetToken && (
              <form className="mt-4 space-y-3 border-t border-slate-100 pt-4" onSubmit={handleResetPassword}>
                <p className="break-all rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-[11px] text-slate-600">
                  Token: {resetToken}
                </p>
                <label className="block">
                  <span className="mb-1.5 block text-sm font-medium text-slate-700">New password</span>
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