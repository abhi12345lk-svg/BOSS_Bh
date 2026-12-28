import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { uploadsBaseUrl } from '../utils/taskUi';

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
  const [passwords, setPasswords] = useState({ currentPassword: '', newPassword: '' });
  const [company, setCompany] = useState({ companyName: '', timezone: 'Asia/Kolkata' });
  const [logoFile, setLogoFile] = useState(null);
  const [managedUsers, setManagedUsers] = useState([]);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [savingCompany, setSavingCompany] = useState(false);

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
    setSavingPassword(true);
    try {
      await api.put('/settings/password', passwords);
      setPasswords({ currentPassword: '', newPassword: '' });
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
      if (logoFile) formData.append('companyLogo', logoFile);
      const { data } = await api.put('/settings/company', formData);
      applyUser(data.user);
      setLogoFile(null);
      toast.success('Company settings updated');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to update company settings');
    } finally {
      setSavingCompany(false);
    }
  };

  const toggleUser = async (id) => {
    try {
      const { data } = await api.patch(`/settings/users/${id}/toggle`);
      setManagedUsers((current) => current.map((item) => (item.id === id ? data.user : item)));
      toast.success(data.user.isActive ? 'Account activated' : 'Account deactivated');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to update user access');
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  if (loading) return <p className="text-sm text-slate-500">Loading settings…</p>;

  const logoSrc = user?.companyLogo ? `${uploadsBaseUrl()}${user.companyLogo}` : '';

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-slate-900">Settings</h1>
        <p className="mt-1 text-sm text-slate-500">Profile, password, notifications, and workspace access.</p>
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
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-slate-900">Notification preferences</h3>
          {[
            ['taskAlerts', 'Task alerts'],
            ['meetingAlerts', 'Meeting alerts'],
            ['dailyReportReminder', 'Daily report reminder'],
          ].map(([key, label]) => (
            <label key={key} className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={prefs[key]}
                onChange={(event) => setPrefs((current) => ({ ...current, [key]: event.target.checked }))}
              />
              {label}
            </label>
          ))}
        </div>
        <button
          type="submit"
          disabled={savingProfile}
          className="rounded-md bg-slate-900 px-3 py-2 text-sm font-medium text-white disabled:opacity-60"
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
            value={passwords.currentPassword}
            onChange={(event) => setPasswords((current) => ({ ...current, currentPassword: event.target.value }))}
            className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
          />
        </label>
        <label className="block text-sm text-slate-700">
          New password
          <input
            required
            type="password"
            minLength={6}
            value={passwords.newPassword}
            onChange={(event) => setPasswords((current) => ({ ...current, newPassword: event.target.value }))}
            className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
          />
        </label>
        <button
          type="submit"
          disabled={savingPassword}
          className="rounded-md bg-slate-900 px-3 py-2 text-sm font-medium text-white disabled:opacity-60"
        >
          {savingPassword ? 'Saving…' : 'Update password'}
        </button>
      </form>

      {isBoss ? (
        <>
          <form onSubmit={saveCompany} className="space-y-4 rounded-lg border border-slate-200 bg-white p-5">
            <h2 className="text-sm font-semibold text-slate-900">Company branding</h2>
            {logoSrc ? <img src={logoSrc} alt="Company logo" className="h-12 w-12 rounded object-cover" /> : null}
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
                onChange={(event) => setLogoFile(event.target.files?.[0] || null)}
                className="mt-1 w-full text-sm"
              />
            </label>
            <label className="block text-sm text-slate-700">
              Timezone
              <select
                value={company.timezone}
                onChange={(event) => setCompany((current) => ({ ...current, timezone: event.target.value }))}
                className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
              </select>
            </label>
            <button
              type="submit"
              disabled={savingCompany}
              className="rounded-md bg-slate-900 px-3 py-2 text-sm font-medium text-white disabled:opacity-60"
            >
              {savingCompany ? 'Saving…' : 'Save company settings'}
            </button>
          </form>

          <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-5">
            <h2 className="text-sm font-semibold text-slate-900">User access control</h2>
            {managedUsers.length === 0 ? (
              <p className="text-sm text-slate-500">No Business Head account found.</p>
            ) : (
              managedUsers.map((item) => (
                <div key={item.id} className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-sm font-medium text-slate-900">{item.name}</p>
                    <p className="text-xs text-slate-500">{item.email}</p>
                    <p className="mt-1 text-xs text-slate-500">{item.isActive ? 'Active' : 'Inactive'}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleUser(item.id)}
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
        <h2 className="text-sm font-semibold text-slate-900">Logout</h2>
        <p className="mt-1 text-sm text-slate-500">Sign out of your account on this device.</p>
        <button
          type="button"
          onClick={handleLogout}
          className="mt-3 rounded-md border border-slate-200 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
        >
          Logout
        </button>
      </div>
    </div>
  );
};

export default SettingsPage;
