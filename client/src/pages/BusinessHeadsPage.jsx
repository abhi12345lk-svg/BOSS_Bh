import { useEffect, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Pencil, UserPlus, X } from 'lucide-react';
import api from '../api/axios';
import { emitSync, useLiveSync } from '../hooks/useLiveSync';
import { useAuth } from '../context/AuthContext';

const emptyBhForm = {
  name: '',
  email: '',
  password: '',
  confirmPassword: '',
};

const BusinessHeadsPage = () => {
  const { isBoss } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [users, setUsers] = useState([]);
  const [todayKey, setTodayKey] = useState('');
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [form, setForm] = useState(emptyBhForm);
  const [saving, setSaving] = useState(false);

  const loadUsers = async ({ silent = false } = {}) => {
    try {
      const { data } = await api.get('/settings/users');
      setUsers(data.users || []);
      setTodayKey(data.todayKey || '');
    } catch (error) {
      if (!silent) {
        toast.error(error.response?.data?.message || 'Unable to load Business Head accounts');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    if (!isBoss) return;
    loadUsers();
  }, [isBoss]);

  useLiveSync(() => {
    if (!isBoss) return;
    loadUsers({ silent: true });
  });

  useEffect(() => {
    if (isBoss && searchParams.get('add') === '1') {
      setEditingUser(null);
      setForm(emptyBhForm);
      setModalOpen(true);
      setSearchParams({}, { replace: true });
    }
  }, [isBoss, searchParams, setSearchParams]);

  if (!isBoss) {
    return <Navigate to="/dashboard" replace />;
  }

  const activeCount = users.filter((item) => item.isActive).length;
  const submittedTodayCount = users.filter((item) => item.isActive && item.todaySummarySubmitted).length;

  const filteredUsers = users.filter((item) => {
    if (statusFilter === 'active') return item.isActive;
    if (statusFilter === 'inactive') return !item.isActive;
    return true;
  });

  const openCreateModal = () => {
    setEditingUser(null);
    setForm(emptyBhForm);
    setModalOpen(true);
  };

  const openEditModal = (item) => {
    setEditingUser(item);
    setForm({
      name: item.name || '',
      email: item.email || '',
      password: '',
      confirmPassword: '',
    });
    setModalOpen(true);
  };

  const handleSave = async (event) => {
    event.preventDefault();
    if (form.password !== form.confirmPassword) {
      toast.error('Password and confirmation do not match');
      return;
    }

    setSaving(true);
    try {
      if (editingUser?.id) {
        await api.put(`/settings/users/${editingUser.id}`, {
          name: form.name,
          email: form.email,
          ...(form.password ? { password: form.password } : {}),
        });
        toast.success('Business Head account updated');
      } else {
        await api.post('/settings/users', {
          name: form.name,
          email: form.email,
          password: form.password,
        });
        toast.success('Business Head account created');
      }
      setForm(emptyBhForm);
      setEditingUser(null);
      setModalOpen(false);
      emitSync();
      await loadUsers({ silent: true });
    } catch (error) {
      toast.error(
        error.response?.data?.message ||
          (editingUser ? 'Unable to update Business Head account' : 'Unable to create Business Head account')
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (item) => {
    const actionLabel = item.isActive ? 'Deactivate' : 'Activate';
    if (
      item.isActive &&
      !window.confirm(`Deactivate ${item.name} (${item.email})? They will not be able to sign in.`)
    ) {
      return;
    }

    try {
      const { data } = await api.patch(`/settings/users/${item.id}/toggle`);
      setUsers((current) =>
        current.map((row) => (row.id === item.id ? { ...row, isActive: data.user.isActive } : row))
      );
      emitSync();
      toast.success(data.user.isActive ? 'Account activated' : 'Account deactivated');
    } catch (error) {
      toast.error(error.response?.data?.message || `Unable to ${actionLabel.toLowerCase()} account`);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">Business Heads</h1>
          <p className="mt-1 text-sm text-slate-500">
            Add Business Head accounts, control login access, and review workload{todayKey ? ` (${todayKey} IST)` : ''}.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="ins-touch-btn inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 sm:w-auto"
        >
          <UserPlus size={16} />
          Add Business Head
        </button>
      </div>

      <section className="grid gap-4 sm:grid-cols-3">
        <article className="page-card p-4">
          <p className="text-xs text-slate-500">Total accounts</p>
          <p className="mt-2 text-2xl font-semibold text-slate-900">{users.length}</p>
        </article>
        <article className="page-card p-4">
          <p className="text-xs text-slate-500">Active accounts</p>
          <p className="mt-2 text-2xl font-semibold text-emerald-700">{activeCount}</p>
        </article>
        <article className="page-card p-4">
          <p className="text-xs text-slate-500">Daily summary submitted today</p>
          <p className="mt-2 text-2xl font-semibold text-slate-900">
            {activeCount === 1
              ? submittedTodayCount === 1
                ? 'Submitted'
                : 'Pending'
              : `${submittedTodayCount}/${activeCount}`}
          </p>
        </article>
      </section>

      <div className="flex flex-wrap gap-2">
        {[
          ['all', 'All'],
          ['active', 'Active'],
          ['inactive', 'Inactive'],
        ].map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setStatusFilter(id)}
            className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
              statusFilter === id
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <section className="page-card p-4 sm:p-5">
        {loading ? (
          <p className="text-sm text-slate-500">Loading Business Head accounts…</p>
        ) : filteredUsers.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500">
            {statusFilter === 'all' ? 'No Business Head accounts yet.' : 'No accounts match this filter.'}
          </p>
        ) : (
          <div className="ins-table-scroll">
            <table className="min-w-[44rem] w-full text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="pb-3 pr-4 font-medium">Business Head</th>
                  <th className="pb-3 pr-4 font-medium">Status</th>
                  <th className="pb-3 pr-4 font-medium">Active tasks</th>
                  <th className="pb-3 pr-4 font-medium">Overdue</th>
                  <th className="pb-3 pr-4 font-medium">Daily summary</th>
                  <th className="pb-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredUsers.map((item) => (
                  <tr key={item.id} className="border-t border-slate-100">
                    <td className="py-3 pr-4">
                      <p className="font-medium text-slate-900">{item.name}</p>
                      <p className="text-xs text-slate-500">{item.email}</p>
                    </td>
                    <td className="py-3 pr-4">
                      <span
                        className={`rounded border px-2 py-0.5 text-xs font-medium ${
                          item.isActive
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            : 'border-red-200 bg-red-50 text-red-700'
                        }`}
                      >
                        {item.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="py-3 pr-4 font-medium text-slate-900">{item.activeTasks ?? 0}</td>
                    <td className={`py-3 pr-4 font-medium ${item.overdueTasks > 0 ? 'text-red-700' : 'text-slate-600'}`}>
                      {item.overdueTasks ?? 0}
                    </td>
                    <td className="py-3 pr-4">
                      <span
                        className={`rounded border px-2 py-0.5 text-xs ${
                          item.todaySummarySubmitted
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            : 'border-amber-200 bg-amber-50 text-amber-700'
                        }`}
                      >
                        {item.todaySummarySubmitted ? 'Submitted' : 'Pending'}
                      </span>
                    </td>
                    <td className="py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        <Link
                          to={`/tasks?view=assigned&assignedTo=${item.id}`}
                          className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          View tasks
                        </Link>
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Pencil size={12} />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggle(item)}
                          className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          {item.isActive ? 'Deactivate' : 'Activate'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {modalOpen ? (
        <div className="ins-modal-overlay bg-slate-900/40">
          <div className="ins-modal-panel max-w-md">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  {editingUser ? 'Edit Business Head' : 'Add Business Head'}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {editingUser
                    ? 'Update account details or set a new password.'
                    : 'They can sign in on the Login page using this email and password.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setModalOpen(false);
                  setEditingUser(null);
                }}
                aria-label="Close"
                className="text-slate-500 hover:text-slate-900"
              >
                <X size={18} />
              </button>
            </div>
            <form className="space-y-3" onSubmit={handleSave}>
              <label className="block text-sm text-slate-700">
                Full name
                <input
                  required
                  value={form.name}
                  onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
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
                  value={form.email}
                  onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))}
                  className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                  placeholder="e.g. rahul@inextsoftware.in"
                />
              </label>
              <label className="block text-sm text-slate-700">
                {editingUser ? 'New password (optional)' : 'Password'}
                <input
                  required={!editingUser}
                  type="password"
                  minLength={6}
                  autoComplete="new-password"
                  value={form.password}
                  onChange={(event) => setForm((current) => ({ ...current, password: event.target.value }))}
                  className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                />
              </label>
              <label className="block text-sm text-slate-700">
                {editingUser ? 'Confirm new password' : 'Confirm password'}
                <input
                  required={!editingUser || Boolean(form.password)}
                  type="password"
                  minLength={6}
                  autoComplete="new-password"
                  value={form.confirmPassword}
                  onChange={(event) => setForm((current) => ({ ...current, confirmPassword: event.target.value }))}
                  className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                />
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setModalOpen(false);
                    setEditingUser(null);
                  }}
                  className="rounded-md border border-slate-200 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-md bg-slate-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {saving ? 'Saving…' : editingUser ? 'Save changes' : 'Create Business Head'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
};

export default BusinessHeadsPage;
