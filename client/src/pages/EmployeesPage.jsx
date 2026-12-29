import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  AlertTriangle,
  Bell,
  CalendarDays,
  Check,
  Eye,
  EyeOff,
  Pencil,
  RefreshCw,
  Search,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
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
  const [refreshing, setRefreshing] = useState(false);
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [form, setForm] = useState(emptyEmployeeForm);
  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const [remindingId, setRemindingId] = useState(null);
  const [deactivateTarget, setDeactivateTarget] = useState(null);
  const [togglingId, setTogglingId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  const loadUsers = async ({ silent = false } = {}) => {
    if (!silent) setRefreshing(true);
    try {
      const { data } = await api.get('/settings/users');
      setUsers(data.users || []);
      setTodayKey(data.todayKey || '');
    } catch (error) {
      if (!silent) {
        toast.error(error.response?.data?.message || 'Unable to load Employee accounts');
      }
    } finally {
      if (!silent) {
        setLoading(false);
        setRefreshing(false);
      }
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
      setShowPassword(false);
      setModalOpen(true);
      setSearchParams({}, { replace: true });
    }
  }, [isBoss, searchParams, setSearchParams]);

  useEffect(() => {
    if (!modalOpen && !deleteTarget && !deactivateTarget) return undefined;
    const onKeyDown = (keyEvent) => {
      if (keyEvent.key !== 'Escape') return;
      if (deleteTarget && !deletingId) setDeleteTarget(null);
      else if (deactivateTarget && !togglingId) setDeactivateTarget(null);
      else if (modalOpen && !saving) {
        setModalOpen(false);
        setEditingUser(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen, deleteTarget, deactivateTarget, deletingId, togglingId, saving]);

  const counts = useMemo(() => {
    let active = 0;
    let inactive = 0;
    let submittedToday = 0;
    let overdueTotal = 0;
    let awaitingTotal = 0;
    users.forEach((item) => {
      if (item.isActive) {
        active += 1;
        if (item.todaySummarySubmitted) submittedToday += 1;
      } else {
        inactive += 1;
      }
      overdueTotal += item.overdueTasks || 0;
      awaitingTotal += item.awaitingApprovalTasks || 0;
    });
    return {
      all: users.length,
      active,
      inactive,
      submittedToday,
      overdueTotal,
      awaitingTotal,
    };
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users
      .filter((item) => {
        if (statusFilter === 'active' && !item.isActive) return false;
        if (statusFilter === 'inactive' && item.isActive) return false;
        if (q) {
          return (
            String(item.name || '').toLowerCase().includes(q) ||
            String(item.email || '').toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => {
        if (Number(b.isActive) !== Number(a.isActive)) return Number(b.isActive) - Number(a.isActive);
        if ((b.overdueTasks || 0) !== (a.overdueTasks || 0)) {
          return (b.overdueTasks || 0) - (a.overdueTasks || 0);
        }
        if ((b.awaitingApprovalTasks || 0) !== (a.awaitingApprovalTasks || 0)) {
          return (b.awaitingApprovalTasks || 0) - (a.awaitingApprovalTasks || 0);
        }
        if ((b.activeTasks || 0) !== (a.activeTasks || 0)) {
          return (b.activeTasks || 0) - (a.activeTasks || 0);
        }
        return String(a.name).localeCompare(String(b.name));
      });
  }, [users, statusFilter, search]);

  if (!isBoss) {
    return <Navigate to="/dashboard" replace />;
  }

  const openCreateModal = () => {
    setEditingUser(null);
    setForm(emptyEmployeeForm);
    setShowPassword(false);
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
    setShowPassword(false);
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
          name: form.name.trim(),
          email: form.email.trim().toLowerCase(),
          ...(form.password ? { password: form.password } : {}),
        });
        toast.success('Employee account updated');
      } else {
        await api.post('/settings/users', {
          name: form.name.trim(),
          email: form.email.trim().toLowerCase(),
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

  const executeToggle = async (item) => {
    setTogglingId(item.id);
    try {
      const { data } = await api.patch(`/settings/users/${item.id}/toggle`);
      setUsers((current) =>
        current.map((row) => (row.id === item.id ? { ...row, isActive: data.user.isActive } : row))
      );
      setDeactivateTarget(null);
      setDeleteTarget(null);
      emitSync();
      toast.success(data.user.isActive ? 'Account activated' : 'Account deactivated');
    } catch (error) {
      toast.error(
        error.response?.data?.message ||
          `Unable to ${item.isActive ? 'deactivate' : 'activate'} account`
      );
    } finally {
      setTogglingId(null);
    }
  };

  const handleToggleClick = (item) => {
    if (item.isActive) {
      setDeactivateTarget(item);
      return;
    }
    executeToggle(item);
  };

  const handleRemindDailyReport = async (item) => {
    setRemindingId(item.id);
    try {
      const { data } = await api.post(`/reports/remind/${item.id}`);
      setUsers((current) =>
        current.map((row) => (row.id === item.id ? { ...row, remindedToday: true } : row))
      );
      emitSync();
      toast.success(data?.message || `Daily report reminder sent to ${item.name}`);
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to send daily report reminder');
    } finally {
      setRemindingId(null);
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

  const passwordMismatch =
    Boolean(form.confirmPassword) && form.password !== form.confirmPassword;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Employees
          </h1>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Manage accounts, live workload, schedules, and daily work reports
            {todayKey ? ` (${todayKey} IST)` : ''}.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="hidden items-center gap-1.5 text-xs text-emerald-600 sm:inline-flex dark:text-emerald-400">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            Live synced
          </span>
          <button
            type="button"
            onClick={() => loadUsers({ silent: false })}
            disabled={refreshing}
            aria-label="Refresh Employees"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <RefreshCw size={15} className={refreshing ? 'animate-spin' : ''} />
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-slate-800 sm:flex-initial sm:text-sm"
          >
            <UserPlus size={15} />
            Add Employee
          </button>
        </div>
      </div>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <article className="page-card p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Total accounts</p>
          <p className="mt-1.5 text-2xl font-semibold text-slate-900 dark:text-slate-100">
            {counts.all}
          </p>
        </article>
        <article className="page-card p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Active accounts</p>
          <p className="mt-1.5 text-2xl font-semibold text-emerald-700 dark:text-emerald-400">
            {counts.active}
          </p>
        </article>
        <article className="page-card p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Team overdue</p>
          <p
            className={`mt-1.5 text-2xl font-semibold ${
              counts.overdueTotal > 0
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-slate-900 dark:text-slate-100'
            }`}
          >
            {counts.overdueTotal}
          </p>
          {counts.awaitingTotal > 0 ? (
            <p className="mt-0.5 text-[11px] text-amber-600 dark:text-amber-400">
              {counts.awaitingTotal} awaiting approval
            </p>
          ) : null}
        </article>
        <article className="page-card p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Reports submitted today</p>
          <p className="mt-1.5 text-2xl font-semibold text-slate-900 dark:text-slate-100">
            {counts.active === 0
              ? '—'
              : counts.active === 1
                ? counts.submittedToday === 1
                  ? 'Submitted'
                  : 'Pending'
                : `${counts.submittedToday}/${counts.active}`}
          </p>
        </article>
      </section>

      <section className="page-card space-y-3 p-3.5 sm:p-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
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
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                {label}{' '}
                <span
                  className={
                    statusFilter === id ? 'text-slate-300 dark:text-blue-100' : 'text-slate-400'
                  }
                >
                  ({counts[id]})
                </span>
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search
              size={14}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search name or email…"
              className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-8 text-xs text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
            {search ? (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X size={14} />
              </button>
            ) : null}
          </div>
        </div>

        {loading ? (
          <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">
            Loading Employee accounts…
          </p>
        ) : filteredUsers.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
            {users.length === 0 ? 'No Employee accounts yet.' : 'No accounts match your filter.'}
          </p>
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-100 text-[11px] uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <tr>
                    <th className="pb-2.5 pr-4 font-medium">Employee</th>
                    <th className="pb-2.5 pr-3 font-medium">Status</th>
                    <th className="pb-2.5 pr-3 font-medium">Active</th>
                    <th className="pb-2.5 pr-3 font-medium">Done</th>
                    <th className="pb-2.5 pr-3 font-medium">Overdue</th>
                    <th className="pb-2.5 pr-3 font-medium">Events</th>
                    <th className="pb-2.5 pr-3 font-medium">Daily report</th>
                    <th className="pb-2.5 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.map((item) => (
                    <tr
                      key={item.id}
                      className="border-t border-slate-100 transition hover:bg-slate-50/70 dark:border-slate-800 dark:hover:bg-slate-800/40"
                    >
                      <td className="py-3 pr-4">
                        <p className="font-medium text-slate-900 dark:text-slate-100">{item.name}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">{item.email}</p>
                      </td>
                      <td className="py-3 pr-3">
                        <span
                          className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                            item.isActive
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : 'border-red-200 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/60 dark:text-red-300'
                          }`}
                        >
                          {item.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="py-3 pr-3">
                        <span className="font-medium text-slate-900 dark:text-slate-100">
                          {item.activeTasks ?? 0}
                        </span>
                        {item.awaitingApprovalTasks > 0 ? (
                          <span className="ml-1.5 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                            {item.awaitingApprovalTasks} review
                          </span>
                        ) : null}
                      </td>
                      <td className="py-3 pr-3 font-medium text-emerald-700 dark:text-emerald-400">
                        {item.completedTasks ?? 0}
                      </td>
                      <td
                        className={`py-3 pr-3 font-medium ${
                          item.overdueTasks > 0
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {item.overdueTasks ?? 0}
                      </td>
                      <td className="py-3 pr-3 text-xs font-medium text-slate-600 dark:text-slate-300">
                        {item.upcomingEventsCount ?? 0}
                      </td>
                      <td className="py-3 pr-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                              item.todaySummarySubmitted
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                            }`}
                          >
                            {item.todaySummarySubmitted ? 'Submitted' : 'Not submitted'}
                          </span>
                          {item.isActive && !item.todaySummarySubmitted ? (
                            item.remindedToday ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                <Check size={12} /> Reminded
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={remindingId === item.id}
                                onClick={() => handleRemindDailyReport(item)}
                                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                              >
                                <Bell size={11} />
                                {remindingId === item.id ? 'Sending…' : 'Remind'}
                              </button>
                            )
                          ) : null}
                        </div>
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex flex-nowrap items-center justify-end gap-1.5">
                          <Link
                            to={`/tasks?view=assigned&assignedTo=${item.id}`}
                            className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                          >
                            Tasks
                          </Link>
                          <Link
                            to={`/schedule?view=other&userId=${item.id}`}
                            title="View schedule"
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                          >
                            <CalendarDays size={12} />
                            Schedule
                          </Link>
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            aria-label={`Edit ${item.name}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                          >
                            <Pencil size={12} />
                            Edit
                          </button>
                          <button
                            type="button"
                            disabled={togglingId === item.id}
                            onClick={() => handleToggleClick(item)}
                            className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                          >
                            {item.isActive ? 'Deactivate' : 'Activate'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(item)}
                            aria-label={`Delete ${item.name}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2 py-1 text-xs font-medium text-rose-600 transition hover:bg-rose-50 dark:border-rose-900/70 dark:text-rose-400 dark:hover:bg-rose-950/50"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile cards */}
            <div className="space-y-2.5 lg:hidden">
              {filteredUsers.map((item) => (
                <article
                  key={item.id}
                  className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/60"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-900 dark:text-slate-100">
                        {item.name}
                      </p>
                      <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                        {item.email}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                        item.isActive
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : 'border-red-200 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/60 dark:text-red-300'
                      }`}
                    >
                      {item.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </div>

                  <div className="mt-3 grid grid-cols-4 gap-2 rounded-lg bg-slate-50 p-2 text-center text-xs dark:bg-slate-800/60">
                    <div>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400">Active</p>
                      <p className="font-semibold text-slate-900 dark:text-slate-100">
                        {item.activeTasks ?? 0}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400">Done</p>
                      <p className="font-semibold text-emerald-700 dark:text-emerald-400">
                        {item.completedTasks ?? 0}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400">Overdue</p>
                      <p
                        className={`font-semibold ${
                          item.overdueTasks > 0
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {item.overdueTasks ?? 0}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400">Events</p>
                      <p className="font-semibold text-slate-900 dark:text-slate-100">
                        {item.upcomingEventsCount ?? 0}
                      </p>
                    </div>
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                          item.todaySummarySubmitted
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                        }`}
                      >
                        Daily report: {item.todaySummarySubmitted ? 'Submitted' : 'Not submitted'}
                      </span>
                      {item.isActive && !item.todaySummarySubmitted ? (
                        item.remindedToday ? (
                          <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                            <Check size={12} /> Reminded
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={remindingId === item.id}
                            onClick={() => handleRemindDailyReport(item)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
                          >
                            <Bell size={11} /> Remind
                          </button>
                        )
                      ) : null}
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-1.5 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                    <Link
                      to={`/tasks?view=assigned&assignedTo=${item.id}`}
                      className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
                    >
                      Tasks
                    </Link>
                    <Link
                      to={`/schedule?view=other&userId=${item.id}`}
                      className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
                    >
                      Schedule
                    </Link>
                    <button
                      type="button"
                      onClick={() => openEditModal(item)}
                      className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      disabled={togglingId === item.id}
                      onClick={() => handleToggleClick(item)}
                      className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
                    >
                      {item.isActive ? 'Deactivate' : 'Activate'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(item)}
                      className="rounded-lg border border-rose-200 px-2.5 py-1.5 text-xs font-medium text-rose-600 dark:border-rose-900/70 dark:text-rose-400"
                    >
                      Delete
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </>
        )}
      </section>

      {/* Add / Edit Modal */}
      {modalOpen ? (
        <div
          className="ins-modal-overlay bg-slate-900/50 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label={editingUser ? 'Edit Employee' : 'Add Employee'}
          onClick={(clickEvent) => {
            if (clickEvent.target === clickEvent.currentTarget && !saving) {
              setModalOpen(false);
              setEditingUser(null);
            }
          }}
        >
          <div className="ins-modal-panel max-w-md bg-white dark:bg-slate-900">
            <div className="mb-4 flex items-start justify-between gap-3 border-b border-slate-100 pb-3 dark:border-slate-800">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  {editingUser ? 'Edit Employee' : 'Add Employee'}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {editingUser
                    ? 'Update account details or reset their password.'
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
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                <X size={18} />
              </button>
            </div>
            <form className="space-y-3" onSubmit={handleSave}>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Full name *
                <input
                  required
                  value={form.name}
                  onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
                  className="ins-field mt-1"
                  placeholder="e.g. Rahul Sharma"
                />
              </label>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Email *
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
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                {editingUser ? 'New password (optional)' : 'Password *'}
                <div className="relative">
                  <input
                    required={!editingUser}
                    type={showPassword ? 'text' : 'password'}
                    minLength={6}
                    autoComplete="new-password"
                    value={form.password}
                    onChange={(event) =>
                      setForm((current) => ({ ...current, password: event.target.value }))
                    }
                    className="ins-field mt-1 pr-10"
                    placeholder="Minimum 6 characters"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-[calc(50%+2px)] -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </label>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                {editingUser ? 'Confirm new password' : 'Confirm password *'}
                <input
                  required={!editingUser || Boolean(form.password)}
                  type={showPassword ? 'text' : 'password'}
                  minLength={6}
                  autoComplete="new-password"
                  value={form.confirmPassword}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, confirmPassword: event.target.value }))
                  }
                  className="ins-field mt-1"
                />
              </label>
              {passwordMismatch ? (
                <p className="text-xs text-rose-600 dark:text-rose-400">
                  Password and confirmation do not match.
                </p>
              ) : null}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setModalOpen(false);
                    setEditingUser(null);
                  }}
                  className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || passwordMismatch}
                  className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {saving ? 'Saving…' : editingUser ? 'Save changes' : 'Create Employee'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Deactivate Confirmation Modal */}
      {deactivateTarget ? (
        <div
          className="ins-modal-overlay bg-slate-900/50 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="Deactivate Employee"
          onClick={() => !togglingId && setDeactivateTarget(null)}
        >
          <div
            className="ins-modal-panel max-w-md bg-white dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Deactivate {deactivateTarget.name}?
            </h2>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              {deactivateTarget.email} will no longer be able to sign in. Their tasks, schedule
              items, and summaries stay intact and you can reactivate them anytime.
            </p>
            <div className="mt-5 flex justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
              <button
                type="button"
                disabled={Boolean(togglingId)}
                onClick={() => setDeactivateTarget(null)}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={togglingId === deactivateTarget.id}
                onClick={() => executeToggle(deactivateTarget)}
                className="rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
              >
                {togglingId === deactivateTarget.id ? 'Deactivating…' : 'Deactivate'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Delete Confirmation Modal */}
      {deleteTarget ? (
        <div
          className="ins-modal-overlay bg-slate-900/50 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="Delete Employee"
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
                  This permanently removes their account along with their tasks (
                  {deleteTarget.activeTasks ?? 0} active, {deleteTarget.completedTasks ?? 0} done),
                  schedule items ({deleteTarget.upcomingEventsCount ?? 0} upcoming), reminders, and
                  daily reports.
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
                  onClick={() => executeToggle(deleteTarget)}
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
