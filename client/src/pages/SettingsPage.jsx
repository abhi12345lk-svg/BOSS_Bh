import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { UserPlus, X } from 'lucide-react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { uploadsBaseUrl } from '../utils/taskUi';

const emptyBhForm = {
  name: '',
  email: '',
  password: '',
  confirmPassword: '',
};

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
  const [company, setCompany] = useState({ companyName: '', timezone: 'Asia/Kolkata' });
  const [logoFile, setLogoFile] = useState(null);
  const [removeLogo, setRemoveLogo] = useState(false);
  const [managedUsers, setManagedUsers] = useState([]);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [savingCompany, setSavingCompany] = useState(false);
  const [addBhOpen, setAddBhOpen] = useState(false);
  const [bhForm, setBhForm] = useState(emptyBhForm);
  const [creatingBh, setCreatingBh] = useState(false);

  const applyUser = (nextUser) => {
    refreshUser(nextUser);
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

  useEffect(() => {
    const load = async () => {
      try {
        const { data } = await api.get('/settings');
        applyUser(data.user);
        if (data.user.role === 'BOSS') {
          const usersRes = await api.get('/settings/users');
          setManagedUsers(usersRes.data.users || []);
        }
      } catch (error) {
        toast.error(error.response?.data?.message || 'Unable to load settings');
      } finally {
        setLoading(false);
      }
    };

    load();
  }, []);

  const saveProfile = async (event) => {
    event.preventDefault();
    setSavingProfile(true);
    try {
      const { data } = await api.put('/settings/profile', {
        name: profile.name,
        email: profile.email,
        notificationPrefs: prefs,
      });
      applyUser(data.user);
      toast.success('Profile updated');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to update profile');
    } finally {
      setSavingProfile(false);
    }
  };

  const savePassword = async (event) => {
    event.preventDefault();
    if (passwords.newPassword !== passwords.confirmPassword) {
      toast.error('New password and confirmation do not match');
      return;
    }

    setSavingPassword(true);
    try {
      await api.put('/settings/password', {
        currentPassword: passwords.currentPassword,
        newPassword: passwords.newPassword,
      });
      setPasswords({ currentPassword: '', newPassword: '', confirmPassword: '' });
      toast.success('Password updated');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to update password');
    } finally {
      setSavingPassword(false);
    }
  };

  const saveCompany = async (event) => {
    event.preventDefault();
    setSavingCompany(true);
    try {
      const formData = new FormData();
      formData.append('companyName', company.companyName);
      formData.append('timezone', company.timezone);
      if (logoFile) {
        formData.append('companyLogo', logoFile);
      } else if (removeLogo) {
        formData.append('removeLogo', 'true');
      }
      const { data } = await api.put('/settings/company', formData);
      applyUser(data.user);
      setLogoFile(null);
      setRemoveLogo(false);
      toast.success('Company settings updated');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to update company settings');
    } finally {
      setSavingCompany(false);
    }
  };

  const toggleUser = async (item) => {
    const actionLabel = item.isActive ? 'Deactivate' : 'Activate';
    if (item.isActive && !window.confirm(`Deactivate ${item.name} (${item.email})? They will not be able to sign in.`)) {
      return;
    }
    try {
      const { data } = await api.patch(`/settings/users/${item.id}/toggle`);
      setManagedUsers((current) => current.map((row) => (row.id === item.id ? data.user : row)));
      toast.success(data.user.isActive ? 'Account activated' : 'Account deactivated');
    } catch (error) {
      toast.error(error.response?.data?.message || `Unable to ${actionLabel.toLowerCase()} account`);
    }
  };

  const handleCreateBh = async (event) => {
    event.preventDefault();
    if (bhForm.password !== bhForm.confirmPassword) {
      toast.error('Password and confirmation do not match');
      return;
    }

    setCreatingBh(true);
    try {
      const { data } = await api.post('/settings/users', {
        name: bhForm.name,
        email: bhForm.email,
        password: bhForm.password,
      });
      setManagedUsers((current) => [...current, data.user]);
      setBhForm(emptyBhForm);
      setAddBhOpen(false);
      toast.success('Business Head account created');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to create Business Head account');
    } finally {
      setCreatingBh(false);
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  if (loading) return <p className="text-sm text-slate-500">Loading settings…</p>;

  const logoSrc = !removeLogo && user?.companyLogo ? `${uploadsBaseUrl()}${user.companyLogo}` : '';
  const notifOptions = [
    ['taskAlerts', 'Task alerts', 'Assignments, status changes, delays, comments, and overdue warnings'],
    ['meetingAlerts', 'Meeting & event alerts', 'Reminders linked to your scheduled meetings and calls'],
    isBoss
      ? ['dailyReportReminder', 'Business Head daily summary alerts', 'Notify when Business Head submits today’s summary']
      : ['dailyReportReminder', 'Daily summary reminder', 'Remind me at 5:00 PM IST if today’s summary is pending'],
  ];

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-slate-900">Settings</h1>
        <p className="mt-1 text-sm text-slate-500">
          {isBoss
            ? 'Profile, password, notifications, branding, and Business Head access.'
            : 'Profile, password, and notification preferences.'}
        </p>
      </div>

      <form onSubmit={saveProfile} className="space-y-4 rounded-lg border border-slate-200 bg-white p-5">
        <h2 className="text-sm font-semibold text-slate-900">Profile</h2>
        <label className="block text-sm text-slate-700">
          Name
          <input
            required
            value={profile.name}
            onChange={(event) => setProfile((current) => ({ ...current, name: event.target.value }))}
            className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
          />
        </label>
        <label className="block text-sm text-slate-700">
          Email
          <input
            required
            type="email"
            value={profile.email}
            onChange={(event) => setProfile((current) => ({ ...current, email: event.target.value }))}
            className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
          />
        </label>
        <div className="space-y-2.5 pt-1">
          <h3 className="text-sm font-semibold text-slate-900">Notification preferences</h3>
          {notifOptions.map(([key, label, hint]) => (
            <label key={key} className="flex items-start gap-2.5 text-sm text-slate-700">
              <input
                type="checkbox"
                className="mt-1"
                checked={prefs[key]}
                onChange={(event) => setPrefs((current) => ({ ...current, [key]: event.target.checked }))}
              />
              <span>
                <span className="font-medium text-slate-800">{label}</span>
                <span className="block text-xs text-slate-500">{hint}</span>
              </span>
            </label>
          ))}
        </div>
        <button
          type="submit"
          disabled={savingProfile}
          className="rounded-md bg-slate-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
        >
          {savingProfile ? 'Saving…' : 'Save profile'}
        </button>
      </form>

      <form onSubmit={savePassword} className="space-y-4 rounded-lg border border-slate-200 bg-white p-5">
        <h2 className="text-sm font-semibold text-slate-900">Change password</h2>
        <label className="block text-sm text-slate-700">
          Current password
          <input
            required
            type="password"
            autoComplete="current-password"
            value={passwords.currentPassword}
            onChange={(event) => setPasswords((current) => ({ ...current, currentPassword: event.target.value }))}
            className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
          />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm text-slate-700">
            New password
            <input
              required
              type="password"
              autoComplete="new-password"
              minLength={6}
              value={passwords.newPassword}
              onChange={(event) => setPasswords((current) => ({ ...current, newPassword: event.target.value }))}
              className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-sm text-slate-700">
            Confirm new password
            <input
              required
              type="password"
              autoComplete="new-password"
              minLength={6}
              value={passwords.confirmPassword}
              onChange={(event) => setPasswords((current) => ({ ...current, confirmPassword: event.target.value }))}
              className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
            />
          </label>
        </div>
        <button
          type="submit"
          disabled={savingPassword}
          className="rounded-md bg-slate-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
        >
          {savingPassword ? 'Saving…' : 'Update password'}
        </button>
      </form>

      {isBoss ? (
        <>
          <form onSubmit={saveCompany} className="space-y-4 rounded-lg border border-slate-200 bg-white p-5">
            <h2 className="text-sm font-semibold text-slate-900">Company branding</h2>
            {logoSrc ? (
              <div className="flex items-center gap-3">
                <img src={logoSrc} alt="Company logo" className="h-12 w-12 rounded object-cover ring-1 ring-slate-200" />
                <button
                  type="button"
                  onClick={() => {
                    setLogoFile(null);
                    setRemoveLogo(true);
                  }}
                  className="text-xs text-red-700 underline"
                >
                  Remove logo
                </button>
              </div>
            ) : null}
            <label className="block text-sm text-slate-700">
              Company name
              <input
                value={company.companyName}
                onChange={(event) => setCompany((current) => ({ ...current, companyName: event.target.value }))}
                className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-sm text-slate-700">
              Company logo
              <input
                type="file"
                accept="image/*"
                onChange={(event) => {
                  const file = event.target.files?.[0] || null;
                  setLogoFile(file);
                  if (file) setRemoveLogo(false);
                }}
                className="mt-1 block w-full text-sm text-slate-600 file:mr-3 file:rounded-md file:border file:border-slate-200 file:bg-slate-50 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-slate-700 hover:file:bg-slate-100"
              />
              {logoFile ? (
                <span className="mt-1 block text-xs text-slate-500">Selected: {logoFile.name}</span>
              ) : null}
            </label>
            <div className="rounded-md border border-slate-100 bg-slate-50 px-3 py-2 text-sm text-slate-600">
              Timezone: <span className="font-medium text-slate-800">Asia/Kolkata (IST)</span>
            </div>
            <button
              type="submit"
              disabled={savingCompany}
              className="rounded-md bg-slate-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {savingCompany ? 'Saving…' : 'Save company settings'}
            </button>
          </form>

          <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Business Head access control</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {managedUsers.filter((item) => item.isActive).length} active · {managedUsers.length} total
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setBhForm(emptyBhForm);
                  setAddBhOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800"
              >
                <UserPlus size={14} />
                Add Business Head
              </button>
            </div>
            {managedUsers.length === 0 ? (
              <p className="text-sm text-slate-500">No Business Head account found.</p>
            ) : (
              managedUsers.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col gap-3 rounded-md border border-slate-100 p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="text-sm font-medium text-slate-900">{item.name}</p>
                    <p className="text-xs text-slate-500">{item.email}</p>
                    <span
                      className={`mt-1 inline-block rounded border px-2 py-0.5 text-[11px] font-medium ${
                        item.isActive
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : 'border-red-200 bg-red-50 text-red-700'
                      }`}
                    >
                      {item.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleUser(item)}
                    className="rounded-md border border-slate-200 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50"
                  >
                    {item.isActive ? 'Deactivate' : 'Activate'}
                  </button>
                </div>
              ))
            )}
          </div>
        </>
      ) : null}

      <div className="rounded-lg border border-slate-200 bg-white p-5">
        <h2 className="text-sm font-semibold text-slate-900">Sign out</h2>
        <p className="mt-1 text-sm text-slate-500">Sign out of your account on this device.</p>
        <button
          type="button"
          onClick={handleLogout}
          className="mt-3 rounded-md border border-slate-200 px-3.5 py-2 text-sm text-slate-700 hover:bg-slate-50"
        >
          Sign out
        </button>
      </div>

      {addBhOpen ? (
        <div className="ins-modal-overlay bg-slate-900/40">
          <div className="ins-modal-panel max-w-md">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Add Business Head</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  They can sign in on the Login page using this email and password.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAddBhOpen(false)}
                aria-label="Close"
                className="text-slate-500 hover:text-slate-900"
              >
                <X size={18} />
              </button>
            </div>
            <form className="space-y-3" onSubmit={handleCreateBh}>
              <label className="block text-sm text-slate-700">
                Full name
                <input
                  required
                  value={bhForm.name}
                  onChange={(event) => setBhForm((current) => ({ ...current, name: event.target.value }))}
                  className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                  placeholder="e.g. Rahul Sharma"
                />
              </label>
              <label className="block text-sm text-slate-700">
                Email
                <input
                  required
                  type="email"
                  autoComplete="off"
                  value={bhForm.email}
                  onChange={(event) => setBhForm((current) => ({ ...current, email: event.target.value }))}
                  className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                  placeholder="e.g. rahul@inextsoftware.in"
                />
              </label>
              <label className="block text-sm text-slate-700">
                Password
                <input
                  required
                  type="password"
                  minLength={6}
                  autoComplete="new-password"
                  value={bhForm.password}
                  onChange={(event) => setBhForm((current) => ({ ...current, password: event.target.value }))}
                  className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                />
              </label>
              <label className="block text-sm text-slate-700">
                Confirm password
                <input
                  required
                  type="password"
                  minLength={6}
                  autoComplete="new-password"
                  value={bhForm.confirmPassword}
                  onChange={(event) => setBhForm((current) => ({ ...current, confirmPassword: event.target.value }))}
                  className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                />
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAddBhOpen(false)}
                  className="rounded-md border border-slate-200 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingBh}
                  className="rounded-md bg-slate-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {creatingBh ? 'Creating…' : 'Create Business Head'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
};

export default SettingsPage;
