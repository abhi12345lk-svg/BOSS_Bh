import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { X } from 'lucide-react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';

const LoginPage = () => {
  const { isAuthenticated, loading, login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotSubmitting, setForgotSubmitting] = useState(false);
  const [resetMessage, setResetMessage] = useState('');
  const [resetToken, setResetToken] = useState('');

  if (!loading && isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  const handleLogin = async (event) => {
    event.preventDefault();
    setSubmitting(true);

    try {
      await login(email, password);
      toast.success('Signed in');
      navigate('/dashboard', { replace: true });
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to sign in');
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotPassword = async (event) => {
    event.preventDefault();
    setForgotSubmitting(true);
    setResetMessage('');
    setResetToken('');

    try {
      const { data } = await api.post('/auth/forgot-password', { email: forgotEmail });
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

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-md border border-slate-200 bg-white p-8">
        <p className="text-sm font-medium text-slate-500">WorkDesk</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">Sign in</h1>
        <p className="mt-2 text-sm text-slate-500">Boss and Business Head access only.</p>

        <form className="mt-8 space-y-4" onSubmit={handleLogin}>
          <label className="block">
            <span className="mb-1.5 block text-sm text-slate-700">Email</span>
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="w-full border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900"
              autoComplete="email"
              required
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block text-sm text-slate-700">Password</span>
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="w-full border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900"
              autoComplete="current-password"
              required
            />
          </label>

          <div className="flex justify-end">
            <button
              type="button"
              className="text-sm text-slate-600 hover:text-slate-900"
              onClick={() => {
                setForgotEmail(email);
                setForgotOpen(true);
              }}
            >
              Forgot password
            </button>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
          >
            {submitting ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      </div>

      {forgotOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/30 px-4">
          <div className="w-full max-w-md border border-slate-200 bg-white p-6">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">Forgot password</h2>
                <p className="mt-1 text-sm text-slate-500">Enter your account email to generate a reset token.</p>
              </div>
              <button
                type="button"
                className="text-slate-500 hover:text-slate-900"
                onClick={() => setForgotOpen(false)}
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>

            <form className="mt-5 space-y-4" onSubmit={handleForgotPassword}>
              <label className="block">
                <span className="mb-1.5 block text-sm text-slate-700">Email</span>
                <input
                  type="email"
                  value={forgotEmail}
                  onChange={(event) => setForgotEmail(event.target.value)}
                  className="w-full border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900"
                  required
                />
              </label>
              <button
                type="submit"
                disabled={forgotSubmitting}
                className="w-full bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
              >
                {forgotSubmitting ? 'Sending…' : 'Send reset token'}
              </button>
            </form>

            {resetMessage && <p className="mt-4 text-sm text-slate-600">{resetMessage}</p>}
            {resetToken && (
              <p className="mt-2 break-all border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                Reset token: {resetToken}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default LoginPage;
