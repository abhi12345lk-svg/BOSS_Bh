import { useEffect, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { AlertTriangle, Pencil, Trash2, UserPlus, X } from 'lucide-react';
import api from '../api/axios';
import { emitSync, useLiveSync } from '../hooks/useLiveSync';
import { useAuth } from '../context/AuthContext';

const emptyEmployeeForm = {
  name: '',
  email: '',
  password: '',
  confirmPassword: '',
};

const EmployeesPage = () => {
  const { isBoss } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [users, setUsers] = useState([]);
  const [todayKey, setTodayKey] = useState('');
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [form, setForm] = useState(emptyEmployeeForm);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  const loadUsers = async ({ silent = false } = {}) => {
    try {
      const { data } = await api.get('/settings/users');
      setUsers(data.users || []);
      setTodayKey(data.todayKey || '');
    } catch (error) {
      if (!silent) {
        toast.error(error.response?.data?.message || 'Unable to load Employee accounts');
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
      setForm(emptyEmployeeForm);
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
    setForm(emptyEmployeeForm);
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
        toast.success('Employee account updated');
      } else {
        await api.post('/settings/users', {
          name: form.name,
          email: form.email,
          password: form.password,
        });
        toast.success('Employee account created');
      }
      setForm(emptyEmployeeForm);
      setEditingUser(null);
      setModalOpen(false);
      emitSync();
      await loadUsers({ silent: true });
    } catch (error) {
      toast.error(
        error.response?.data?.message ||
          (editingUser ? 'Unable to update Employee account' : 'Unable to create Employee account')
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (item, { skipConfirm = false } = {}) => {
    const actionLabel = item.isActive ? 'Deactivate' : 'Activate';
    if (
      !skipConfirm &&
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
      setDeleteTarget(null);
      emitSync();
      toast.success(data.user.isActive ? 'Account activated' : 'Account deactivated');
    } catch (error) {
      toast.error(error.response?.data?.message || `Unable to ${actionLabel.toLowerCase()} account`);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setDeletingId(deleteTarget.id);
    try {
      await api.delete(`/settings/users/${deleteTarget.id}`);
      setUsers((current) => current.filter((row) => row.id !== deleteTarget.id));
      setDeleteTarget(null);
      emitSync();
      window.dispatchEvent(new Event('workdesk:notifications'));
      toast.success('Employee account and related records deleted');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to delete Employee account');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Employees
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Add Employee accounts, control login access, and manage accounts{todayKey ? ` (${todayKey} IST)` : ''}.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="ins-touch-btn inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 sm:w-auto"
        >
          <UserPlus size={16} />
          Add Employee
        </button>
      </div>

      <section className="grid gap-4 sm:grid-cols-3">
        <article className="page-card p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Total accounts</p>
          <p className="mt-2 text-2xl font-semibold text-slate-900 dark:text-slate-100">{users.length}</p>
        </article>
        <article className="page-card p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Active accounts</p>
          <p className="mt-2 text-2xl font-semibold text-emerald-700 dark:text-emerald-400">{activeCount}</p>
        </article>
        <article className="page-card p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Daily summary submitted today</p>
          <p className="mt-2 text-2xl font-semibold text-slate-900 dark:text-slate-100">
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
                ? 'border-slate-900 bg-slate-900 text-white dark:border-blue-600 dark:bg-blue-600'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <section className="page-card p-4 sm:p-5">
        {loading ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">Loading Employee accounts…</p>
        ) : filteredUsers.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">
            {statusFilter === 'all' ? 'No Employee accounts yet.' : 'No accounts match this filter.'}
          </p>
        ) : (
          <div className="ins-table-scroll">
            <table className="min-w-[46rem] w-full text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="pb-3 pr-4 font-medium">Employee</th>
                  <th className="pb-3 pr-4 font-medium">Status</th>
                  <th className="pb-3 pr-4 font-medium">Active tasks</th>
                  <th className="pb-3 pr-4 font-medium">Overdue</th>
                  <th className="pb-3 pr-4 font-medium">Daily summary</th>
                  <th className="pb-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredUsers.map((item) => (
                  <tr key={item.id} className="border-t border-slate-100 dark:border-slate-800">
                    <td className="py-3 pr-4">
                      <p className="font-medium text-slate-900 dark:text-slate-100">{item.name}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{item.email}</p>
                    </td>
                    <td className="py-3 pr-4">
                      <span
                        className={`rounded border px-2 py-0.5 text-xs font-medium ${
                          item.isActive
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'border-red-200 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/60 dark:text-red-300'
                        }`}
                      >
                        {item.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="py-3 pr-4 font-medium text-slate-900 dark:text-slate-100">
                      {item.activeTasks ?? 0}
                    </td>
                    <td
                      className={`py-3 pr-4 font-medium ${
                        item.overdueTasks > 0 ? 'text-red-700 dark:text-rose-400' : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {item.overdueTasks ?? 0}
                    </td>
                    <td className="py-3 pr-4">
                      <span
                        className={`rounded border px-2 py-0.5 text-xs ${
                          item.todaySummarySubmitted
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                        }`}
                      >
                        {item.todaySummarySubmitted ? 'Submitted' : 'Not submitted'}
                      </span>
                    </td>
                    <td className="py-3 text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-2">
                        <Link
                          to={`/tasks?view=assigned&assignedTo=${item.id}`}
                          className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          View tasks
                        </Link>
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          <Pencil size={12} />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggle(item)}
                          className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          {item.isActive ? 'Deactivate' : 'Activate'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(item)}
                          className="inline-flex items-center gap-1 rounded-md border border-rose-200 px-2.5 py-1.5 text-xs font-medium text-rose-600 transition hover:bg-rose-50 dark:border-rose-900/70 dark:text-rose-400 dark:hover:bg-rose-950/50"
                        >
                          <Trash2 size={12} />
                          Delete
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
          <div className="ins-modal-panel max-w-md bg-white dark:bg-slate-900">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  {editingUser ? 'Edit Employee' : 'Add Employee'}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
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
                className="text-slate-500 hover:text-slate-900 dark:text-slate-400"
              >
                <X size={18} />
              </button>
            </div>
            <form className="space-y-3" onSubmit={handleSave}>
              <label className="block text-sm text-slate-700 dark:text-slate-300">
                Full name
                <input
                  required
                  value={form.name}
                  onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
                  className="ins-field mt-1"
                  placeholder="e.g. Rahul Sharma"
                />
              </label>
              <label className="block text-sm text-slate-700 dark:text-slate-300">
                Email
                <input
                  required
                  type="email"
                  autoComplete="off"
                  value={form.email}
                  onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))}
                  className="ins-field mt-1"
                  placeholder="e.g. rahul@inextsoftware.in"
                />
              </label>
              <label className="block text-sm text-slate-700 dark:text-slate-300">
                {editingUser ? 'New password (optional)' : 'Password'}
                <input
                  required={!editingUser}
                  type="password"
                  minLength={6}
                  autoComplete="new-password"
                  value={form.password}
                  onChange={(event) => setForm((current) => ({ ...current, password: event.target.value }))}
                  className="ins-field mt-1"
                />
              </label>
              <label className="block text-sm text-slate-700 dark:text-slate-300">
                {editingUser ? 'Confirm new password' : 'Confirm password'}
                <input
                  required={!editingUser || Boolean(form.password)}
                  type="password"
                  minLength={6}
                  autoComplete="new-password"
                  value={form.confirmPassword}
                  onChange={(event) => setForm((current) => ({ ...current, confirmPassword: event.target.value }))}
                  className="ins-field mt-1"
                />
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setModalOpen(false);
                    setEditingUser(null);
                  }}
                  className="rounded-md border border-slate-200 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-md bg-slate-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {saving ? 'Saving…' : editingUser ? 'Save changes' : 'Create Employee'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {deleteTarget ? (
        <div
          className="ins-modal-overlay bg-slate-900/50 backdrop-blur-[2px]"
          onClick={() => !deletingId && setDeleteTarget(null)}
        >
          <div
            className="ins-modal-panel max-w-md bg-white dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
                <AlertTriangle size={20} />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Delete Employee permanently?
                </h2>
                <p className="mt-1 text-xs font-medium text-slate-700 dark:text-slate-300">
                  {deleteTarget.name} · {deleteTarget.email}
                </p>
                <p className="mt-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  This permanently deletes their account along with their assigned/requested tasks (
                  {deleteTarget.activeTasks ?? 0} active), schedule items, reminders, and daily work
                  summaries.
                </p>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
              <button
                type="button"
                disabled={Boolean(deletingId)}
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              {deleteTarget.isActive ? (
                <button
                  type="button"
                  disabled={Boolean(deletingId)}
                  onClick={() => handleToggle(deleteTarget, { skipConfirm: true })}
                  className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-50 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300"
                >
                  Deactivate instead
                </button>
              ) : null}
              <button
                type="button"
                disabled={deletingId === deleteTarget.id}
                onClick={handleDeleteConfirm}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                <Trash2 size={13} />
                {deletingId === deleteTarget.id ? 'Deleting…' : 'Delete permanently'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};

export default EmployeesPage;
