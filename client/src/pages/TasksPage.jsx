import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  AlertTriangle,
  BellPlus,
  CalendarPlus,
  Clock,
  MessageSquarePlus,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import api from '../api/axios';
import { emitSync, useLiveSync } from '../hooks/useLiveSync';
import NewTaskModal from '../components/NewTaskModal';
import StatusUpdateModal from '../components/StatusUpdateModal';
import TaskActions from '../components/TaskActions';
import { useAuth } from '../context/AuthContext';
import { formatISTDateTime, formatTimeHHMM } from '../utils/dateUtils';
import { displayStatusClass, displayTaskStatus, priorityClass, userIdOf } from '../utils/taskUi';

const adminTabs = [
  { id: 'all', label: 'All', short: 'All' },
  { id: 'assigned', label: 'Employee tasks', short: 'Employees' },
  { id: 'employee_personal', label: 'Employee personal', short: 'Emp personal' },
  { id: 'personal', label: 'My personal', short: 'Personal' },
  { id: 'today', label: 'Today', short: 'Today' },
  { id: 'upcoming', label: 'Upcoming', short: 'Upcoming' },
  { id: 'pending', label: 'Pending', short: 'Pending' },
  { id: 'in_progress', label: 'In progress', short: 'Active' },
  { id: 'delayed', label: 'Delayed', short: 'Delayed' },
  { id: 'overdue', label: 'Overdue', short: 'Overdue' },
  { id: 'awaiting_approval', label: 'Awaiting approval', short: 'Approval' },
  { id: 'completed', label: 'Completed', short: 'Done' },
];

const employeeTabs = [
  { id: 'my', label: 'My tasks', short: 'All mine' },
  { id: 'personal', label: 'My personal', short: 'Personal' },
  { id: 'assigned', label: 'Assigned by Admin', short: 'Assigned' },
  { id: 'today', label: 'Today', short: 'Today' },
  { id: 'upcoming', label: 'Upcoming', short: 'Soon' },
  { id: 'pending', label: 'Pending', short: 'Pending' },
  { id: 'in_progress', label: 'In progress', short: 'Active' },
  { id: 'delayed', label: 'Delayed', short: 'Delayed' },
  { id: 'overdue', label: 'Overdue', short: 'Overdue' },
  { id: 'awaiting_approval', label: 'Awaiting approval', short: 'Approval' },
  { id: 'completed', label: 'Completed', short: 'Done' },
];

const TasksPage = () => {
  const { user, isBoss } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [tasks, setTasks] = useState([]);
  const [tabCounts, setTabCounts] = useState({});
  const [bhUsers, setBhUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [search, setSearch] = useState(() => searchParams.get('search') || '');
  const [debouncedSearch, setDebouncedSearch] = useState(() =>
    (searchParams.get('search') || '').trim()
  );
  const [statusModal, setStatusModal] = useState({ open: false, task: null, status: '' });
  const [statusSubmitting, setStatusSubmitting] = useState(false);
  const [remarkModal, setRemarkModal] = useState({ open: false, task: null });
  const [remarkText, setRemarkText] = useState('');
  const [savingRemark, setSavingRemark] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelling, setCancelling] = useState(false);

  const tabs = isBoss ? adminTabs : employeeTabs;
  const defaultTab = isBoss ? 'all' : 'my';
  const allowedIds = useMemo(() => new Set(tabs.map((item) => item.id)), [tabs]);
  const rawView = searchParams.get('view');
  const rawPriority = (searchParams.get('priority') || '').toUpperCase();
  const priorityFilter = ['HIGH', 'MEDIUM', 'LOW'].includes(rawPriority) ? rawPriority : '';
  const assigneeFilter = isBoss ? searchParams.get('assignedTo') || '' : '';
  const paramSearch = searchParams.get('search') || '';
  const openNewParam = searchParams.get('new') === '1';
  const activeTab = rawView && allowedIds.has(rawView) ? rawView : defaultTab;

  useEffect(() => {
    setSearch(paramSearch);
    setDebouncedSearch(paramSearch.trim());
  }, [paramSearch]);

  useEffect(() => {
    if (!openNewParam) return;
    setEditingTask(null);
    setModalOpen(true);
    const next = new URLSearchParams(searchParams);
    next.delete('new');
    setSearchParams(next, { replace: true });
  }, [openNewParam, searchParams, setSearchParams]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  const updateParams = (nextView, nextPriority, nextAssignee = assigneeFilter) => {
    const params = {};
    if (nextView && nextView !== defaultTab) params.view = nextView;
    if (nextPriority) params.priority = nextPriority;
    if (isBoss && nextAssignee && nextView !== 'personal') {
      params.assignedTo = nextAssignee;
    }
    setSearchParams(params, { replace: true });
  };

  const query = useMemo(() => {
    const params = {};
    if (activeTab !== 'all') params.view = activeTab;
    if (priorityFilter) params.priority = priorityFilter;
    if (isBoss && assigneeFilter && activeTab !== 'personal') {
      params.assignedTo = assigneeFilter;
    }
    if (debouncedSearch) params.search = debouncedSearch;
    return params;
  }, [activeTab, priorityFilter, assigneeFilter, isBoss, debouncedSearch]);

  const loadBhUsers = () => {
    if (!isBoss) return;
    api
      .get('/users')
      .then(({ data }) => {
        setBhUsers((data.users || []).filter((item) => item.role === 'BUSINESS_HEAD'));
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadBhUsers();
  }, [isBoss]);

  const loadTasks = async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    else setRefreshing(true);

    try {
      const { data } = await api.get('/tasks', { params: query });
      setTasks(data.tasks || []);
      if (data.counts) setTabCounts(data.counts);
    } catch (error) {
      if (!silent) {
        toast.error(error.response?.data?.message || 'Unable to load tasks');
      }
    } finally {
      if (!silent) setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    if (rawView && !allowedIds.has(rawView)) {
      updateParams(defaultTab, priorityFilter);
    }
  }, [rawView, allowedIds, defaultTab, priorityFilter]);

  useEffect(() => {
    loadTasks();
  }, [query]);

  useLiveSync(() => {
    loadTasks({ silent: true });
    loadBhUsers();
  });

  const refresh = async () => {
    emitSync();
    await loadTasks({ silent: true });
  };

  const openStatusPrompt = (task, status) => {
    const currentUserId = userIdOf(user);
    const isSelfPersonal =
      userIdOf(task.assignedBy) === currentUserId &&
      userIdOf(task.assignedTo) === currentUserId;

    if (status === 'REVIEWED') {
      submitStatusUpdate(task, { status: 'REVIEWED' });
      return;
    }

    if ((isSelfPersonal || isBoss) && ['IN_PROGRESS', 'COMPLETED'].includes(status)) {
      submitStatusUpdate(task, { status });
      return;
    }

    setStatusModal({ open: true, task, status });
  };

  const submitStatusUpdate = async (task, payload) => {
    setStatusSubmitting(true);
    try {
      await api.patch(`/tasks/${task._id}/status`, payload);
      toast.success(payload.status === 'REVIEWED' ? 'Task approved' : 'Task updated');
      setStatusModal({ open: false, task: null, status: '' });
      await refresh();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to update status');
    } finally {
      setStatusSubmitting(false);
    }
  };

  const handleCancel = (task) => {
    setCancelTarget(task);
  };

  const handleCancelConfirm = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      await api.patch(`/tasks/${cancelTarget._id}/cancel`);
      toast.success('Task cancelled');
      setCancelTarget(null);
      await refresh();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to cancel task');
    } finally {
      setCancelling(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/tasks/${deleteTarget._id}`);
      setTasks((current) => current.filter((item) => item._id !== deleteTarget._id));
      setDeleteTarget(null);
      toast.success('Task deleted');
      await refresh();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to delete task');
    } finally {
      setDeleting(false);
    }
  };

  useEffect(() => {
    if (!remarkModal.open && !deleteTarget) return undefined;
    const onKeyDown = (keyEvent) => {
      if (keyEvent.key !== 'Escape') return;
      if (remarkModal.open && !savingRemark) {
        setRemarkModal({ open: false, task: null });
        setRemarkText('');
      } else if (deleteTarget && !deleting) {
        setDeleteTarget(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [remarkModal.open, savingRemark, deleteTarget, deleting]);

  const openRemarkModal = (task) => {
    setRemarkModal({ open: true, task });
    setRemarkText('');
  };

  const handleSaveRemark = async (event) => {
    event.preventDefault();
    const targetTask = remarkModal.task;
    const clean = remarkText.trim();
    if (!targetTask?._id || !clean) {
      toast.error('Enter a remark first');
      return;
    }
    setSavingRemark(true);
    try {
      await api.post(`/tasks/${targetTask._id}/comments`, { remark: clean, comment: clean });
      toast.success('Remark saved');
      setRemarkModal({ open: false, task: null });
      setRemarkText('');
      emitSync();
      await refresh();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to save remark');
    } finally {
      setSavingRemark(false);
    }
  };

  const hasFilters =
    activeTab !== defaultTab ||
    Boolean(priorityFilter) ||
    Boolean(assigneeFilter && activeTab !== 'personal') ||
    Boolean(search.trim());

  const currentUserId = userIdOf(user);

  const renderTaskOwnerCell = (task, isSelfPersonal, isEmployeeSelfTask) => {
    const byName = task.assignedBy?.name || '—';
    const toName = task.assignedTo?.name || '—';

    if (isSelfPersonal) {
      return (
        <div>
          <p className="font-medium text-slate-800 dark:text-slate-200">{toName}</p>
          <p className="text-[11px] text-slate-400">
            {isBoss ? 'My personal task' : 'My personal task (visible to Admin)'}
          </p>
        </div>
      );
    }

    if (isEmployeeSelfTask) {
      return (
        <div>
          <p className="font-medium text-slate-800 dark:text-slate-200">{toName}</p>
          <p className="text-[11px] text-sky-600 dark:text-sky-400">Employee personal task</p>
        </div>
      );
    }

    return (
      <div>
        <p className="font-medium text-slate-800 dark:text-slate-200">{toName}</p>
        <p className="text-[11px] text-slate-400">From {byName}</p>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            {isBoss ? 'Tasks & assignments' : 'My tasks'}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {isBoss
              ? 'Assign work to Employees, track Employee-created tasks, review remarks, and approve completions.'
              : 'Track assigned tasks, create tasks synced live with Admin, and update progress.'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => loadTasks({ silent: true })}
            title="Refresh tasks"
            aria-label="Refresh tasks"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <RefreshCw size={16} className={refreshing ? 'animate-spin' : ''} />
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingTask(null);
              setModalOpen(true);
            }}
            className="ins-touch-btn inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 sm:flex-initial"
          >
            <Plus size={16} />
            {isBoss ? 'New task / assignment' : 'New task'}
          </button>
        </div>
      </div>

      {/* Unified Filter & Tab Toolbar */}
      <section className="page-card space-y-3 p-3.5 sm:p-4">
        <div className="ins-tab-wrap">
          {tabs.map((tab) => {
            const count = tabCounts[tab.id];
            return (
              <button
                key={`${tab.id}-desktop`}
                type="button"
                onClick={() => updateParams(tab.id, priorityFilter)}
                className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                  activeTab === tab.id
                    ? 'border-slate-900 bg-slate-900 text-white dark:border-blue-600 dark:bg-blue-600'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                }`}
              >
                {tab.label}
                {typeof count === 'number' ? (
                  <span
                    className={`ml-1 text-[11px] ${
                      activeTab === tab.id ? 'text-slate-300 dark:text-blue-100' : 'text-slate-400'
                    }`}
                  >
                    ({count})
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        <div className="ins-tab-scroll -mx-1 px-1">
          {tabs.map((tab) => {
            const count = tabCounts[tab.id];
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => updateParams(tab.id, priorityFilter)}
                className={`ins-tab-pill ${activeTab === tab.id ? 'ins-tab-pill-active' : ''}`}
              >
                {tab.short}
                {typeof count === 'number' ? ` (${count})` : ''}
              </button>
            );
          })}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search tasks by title or description"
              className="ins-field pr-9"
            />
            {search ? (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X size={16} />
              </button>
            ) : null}
          </div>

          <select
            aria-label="Filter by priority"
            value={priorityFilter}
            onChange={(event) => updateParams(activeTab, event.target.value)}
            className="ins-field shrink-0 sm:w-44"
          >
            <option value="">All priorities</option>
            <option value="HIGH">High priority</option>
            <option value="MEDIUM">Medium priority</option>
            <option value="LOW">Low priority</option>
          </select>

          {isBoss && bhUsers.length > 0 && activeTab !== 'personal' ? (
            <select
              aria-label="Filter by Employee"
              value={assigneeFilter}
              onChange={(event) => updateParams(activeTab, priorityFilter, event.target.value)}
              className="ins-field shrink-0 sm:w-52"
            >
              <option value="">All Employees</option>
              {bhUsers.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          ) : null}

          {hasFilters ? (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setDebouncedSearch('');
                updateParams(defaultTab, '', '');
              }}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
            >
              Clear filters
            </button>
          ) : null}
        </div>
      </section>

      {/* Results Header */}
      {!loading && (
        <div className="flex items-center justify-between px-0.5 text-xs text-slate-500 dark:text-slate-400">
          <p>
            Showing <span className="font-semibold text-slate-700 dark:text-slate-200">{tasks.length}</span>{' '}
            {tasks.length === 1 ? 'task' : 'tasks'}
          </p>
          <span className="inline-flex items-center gap-1.5 text-[11px] text-emerald-600 dark:text-emerald-400">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            Live synced
          </span>
        </div>
      )}

      {/* Structured Tasks Table (Desktop lg+) + Mobile Cards */}
      {loading ? (
        <div className="page-card p-6 text-sm text-slate-500 dark:text-slate-400">Loading tasks…</div>
      ) : tasks.length === 0 ? (
        <div className="page-card p-8 text-center text-sm text-slate-500 dark:text-slate-400">
          No tasks match the current filter.
        </div>
      ) : (
        <>
          {/* Desktop Structured Table */}
          <section className="page-card hidden overflow-hidden lg:block">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1060px] text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50/80 text-[11px] uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Task</th>
                    <th className="px-4 py-3 font-semibold">{isBoss ? 'Assignee / Origin' : 'Owner / Source'}</th>
                    <th className="px-4 py-3 font-semibold">Priority</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold">Remark</th>
                    <th className="px-4 py-3 font-semibold">Schedule (IST)</th>
                    <th className="px-4 py-3 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {tasks.map((task) => {
                    const assignedById = userIdOf(task.assignedBy);
                    const assignedToId = userIdOf(task.assignedTo);
                    const isSelfPersonal =
                      assignedById === currentUserId && assignedToId === currentUserId;
                    const isEmployeeSelfTask =
                      isBoss && assignedById === assignedToId && assignedToId !== currentUserId;
                    const isFinished = ['COMPLETED', 'REVIEWED', 'CANCELLED'].includes(task.status);
                    const canEdit = !task.isArchived && !isFinished && (isBoss || isSelfPersonal);
                    const canLinkTools = !task.isArchived && !isFinished;

                    return (
                      <tr
                        key={task._id}
                        className="transition hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                      >
                        <td className="max-w-[260px] px-4 py-3.5 align-top">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Link
                              to={`/tasks/${task._id}`}
                              className="text-sm font-semibold text-slate-900 hover:text-blue-600 hover:underline dark:text-slate-100 dark:hover:text-blue-400"
                            >
                              {task.title}
                            </Link>
                            {isSelfPersonal ? (
                              <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                My personal
                              </span>
                            ) : null}
                            {isEmployeeSelfTask ? (
                              <span className="rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[10px] font-medium text-sky-700 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300">
                                Employee personal
                              </span>
                            ) : null}
                            {!isBoss && !isSelfPersonal ? (
                              <span className="rounded border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300">
                                Assigned by Admin
                              </span>
                            ) : null}
                            {task.revisedDueStatus === 'PENDING' ? (
                              <span className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                                Due revision
                              </span>
                            ) : null}
                          </div>
                          <p className="mt-1 line-clamp-3 whitespace-pre-line text-xs text-slate-500 dark:text-slate-400">
                            {task.description || 'No description'}
                          </p>
                          {(task.workLogs || []).length > 0 ? (
                            <div className="mt-1.5 space-y-1">
                              <Link
                                to={`/tasks/${task._id}`}
                                className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50/70 px-1.5 py-0.5 text-[10px] font-medium text-blue-700 hover:bg-blue-100 dark:border-blue-800/60 dark:bg-blue-950/50 dark:text-blue-300"
                              >
                                <Clock size={10} />
                                {task.workLogs.length} day task{task.workLogs.length === 1 ? '' : 's'} (
                                {task.workLogs.filter((w) => w.status === 'DONE').length} done)
                              </Link>
                              <div className="space-y-0.5 pl-0.5">
                                {task.workLogs.slice(0, 2).map((w) => {
                                  const s = formatTimeHHMM(w.startTime);
                                  const e = formatTimeHHMM(w.endTime);
                                  const t = s && e ? `${s}–${e}` : s || e;
                                  return (
                                    <p
                                      key={w._id || w.title}
                                      className="truncate text-[10px] text-slate-500 dark:text-slate-400"
                                    >
                                      {t ? <span className="font-medium text-blue-600 dark:text-blue-400">{t} · </span> : null}
                                      {w.title}
                                    </p>
                                  );
                                })}
                                {task.workLogs.length > 2 ? (
                                  <Link
                                    to={`/tasks/${task._id}`}
                                    className="inline-block text-[10px] font-medium text-blue-600 hover:underline dark:text-blue-400"
                                  >
                                    +{task.workLogs.length - 2} more
                                  </Link>
                                ) : null}
                              </div>
                            </div>
                          ) : null}
                        </td>

                        <td className="px-4 py-3.5 align-top">
                          {renderTaskOwnerCell(task, isSelfPersonal, isEmployeeSelfTask)}
                        </td>

                        <td className="px-4 py-3.5 align-top">
                          <span
                            className={`inline-block rounded border px-2 py-0.5 text-[11px] font-semibold ${priorityClass(
                              task.priority
                            )}`}
                          >
                            {task.priority}
                          </span>
                        </td>

                        <td className="px-4 py-3.5 align-top">
                          <span
                            className={`inline-block rounded border px-2 py-0.5 text-[11px] font-semibold ${displayStatusClass(
                              task
                            )}`}
                          >
                            {displayTaskStatus(task)}
                          </span>
                        </td>

                        <td className="max-w-[230px] px-4 py-3.5 align-top">
                          {task.latestRemark?.text ? (
                            <div className="space-y-1">
                              <p className="line-clamp-2 text-[11px] leading-snug text-slate-700 dark:text-slate-200">
                                {task.latestRemark.text}
                              </p>
                              <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-400">
                                {task.latestRemark.byName ? (
                                  <span>{task.latestRemark.byName}</span>
                                ) : null}
                                {task.remarkCount > 1 ? (
                                  <span className="rounded bg-slate-100 px-1 py-0.5 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                                    {task.remarkCount} notes
                                  </span>
                                ) : null}
                              </div>
                            </div>
                          ) : (
                            <p className="text-[11px] text-slate-400">No remark yet</p>
                          )}
                          {!task.isArchived && task.status !== 'CANCELLED' ? (
                            <button
                              type="button"
                              onClick={() => openRemarkModal(task)}
                              className="mt-1.5 inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                            >
                              <MessageSquarePlus size={11} />
                              Add remark
                            </button>
                          ) : null}
                        </td>

                        <td className="whitespace-nowrap px-4 py-3.5 align-top text-[11px] text-slate-600 dark:text-slate-300">
                          <p>
                            <span className="text-slate-400">Due:</span>{' '}
                            {task.dueAt ? formatISTDateTime(task.dueAt) : 'No deadline'}
                          </p>
                          {task.startAt ? (
                            <p className="mt-0.5 text-slate-400">
                              Start: {formatISTDateTime(task.startAt)}
                            </p>
                          ) : null}
                        </td>

                        <td className="px-4 py-3.5 text-right align-top">
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            <TaskActions
                              task={task}
                              user={user}
                              isBoss={isBoss}
                              onStatusPrompt={openStatusPrompt}
                              onCancel={handleCancel}
                              compact
                            />
                            {canLinkTools ? (
                              <>
                                <Link
                                  to={`/schedule?taskId=${task._id}`}
                                  title="Add to Schedule"
                                  aria-label="Add to Schedule"
                                  className="inline-flex items-center justify-center rounded-md border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                                >
                                  <CalendarPlus size={14} />
                                </Link>
                                <Link
                                  to={`/reminders?tab=reminders&taskId=${task._id}`}
                                  title="Set Reminder"
                                  aria-label="Set Reminder"
                                  className="inline-flex items-center justify-center rounded-md border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                                >
                                  <BellPlus size={14} />
                                </Link>
                              </>
                            ) : null}
                            {canEdit ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingTask(task);
                                  setModalOpen(true);
                                }}
                                className="inline-flex items-center justify-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                              >
                                <Pencil size={12} />
                                Edit
                              </button>
                            ) : null}
                            <Link
                              to={`/tasks/${task._id}`}
                              className="inline-flex items-center justify-center rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                            >
                              Details
                            </Link>
                            {isBoss ? (
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(task)}
                                title="Delete task"
                                aria-label="Delete task"
                                className="inline-flex items-center justify-center rounded-md border border-rose-200 bg-white p-1.5 text-rose-600 hover:bg-rose-50 dark:border-rose-900/70 dark:bg-slate-800 dark:text-rose-400 dark:hover:bg-rose-950/50"
                              >
                                <Trash2 size={14} />
                              </button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Mobile Structured Cards (< lg) */}
          <div className="space-y-3 lg:hidden">
            {tasks.map((task) => {
              const assignedById = userIdOf(task.assignedBy);
              const assignedToId = userIdOf(task.assignedTo);
              const isSelfPersonal =
                assignedById === currentUserId && assignedToId === currentUserId;
              const isEmployeeSelfTask =
                isBoss && assignedById === assignedToId && assignedToId !== currentUserId;
              const isFinished = ['COMPLETED', 'REVIEWED', 'CANCELLED'].includes(task.status);
              const canEdit = !task.isArchived && !isFinished && (isBoss || isSelfPersonal);
              const canLinkTools = !task.isArchived && !isFinished;

              return (
                <article key={task._id} className="page-card p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      to={`/tasks/${task._id}`}
                      className="text-sm font-semibold text-slate-900 hover:underline dark:text-slate-100"
                    >
                      {task.title}
                    </Link>
                    <span className={`rounded border px-2 py-0.5 text-xs ${priorityClass(task.priority)}`}>
                      {task.priority}
                    </span>
                    <span className={`rounded border px-2 py-0.5 text-xs ${displayStatusClass(task)}`}>
                      {displayTaskStatus(task)}
                    </span>
                    {isSelfPersonal ? (
                      <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        My personal
                      </span>
                    ) : null}
                    {isEmployeeSelfTask ? (
                      <span className="rounded border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] text-sky-700 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300">
                        Employee personal
                      </span>
                    ) : null}
                    {!isBoss && !isSelfPersonal ? (
                      <span className="rounded border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300">
                        Assigned by Admin
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1.5 line-clamp-3 whitespace-pre-line text-xs text-slate-500 dark:text-slate-400">
                    {task.description || 'No description'}
                  </p>
                  {(task.workLogs || []).length > 0 ? (
                    <Link
                      to={`/tasks/${task._id}`}
                      className="mt-2 inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50/70 px-2 py-0.5 text-[11px] font-medium text-blue-700 dark:border-blue-800/60 dark:bg-blue-950/50 dark:text-blue-300"
                    >
                      <Clock size={11} />
                      {task.workLogs.length} day task{task.workLogs.length === 1 ? '' : 's'} (
                      {task.workLogs.filter((w) => w.status === 'DONE').length} done)
                    </Link>
                  ) : null}
                  <div className="mt-3 grid grid-cols-2 gap-2 rounded-lg border border-slate-100 bg-slate-50/70 p-2.5 text-[11px] dark:border-slate-800 dark:bg-slate-900/50">
                    <div>
                      <span className="text-slate-400">Owner:</span>{' '}
                      <span className="font-medium text-slate-700 dark:text-slate-200">
                        {task.assignedTo?.name || '—'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400">Due:</span>{' '}
                      <span className="font-medium text-slate-700 dark:text-slate-200">
                        {task.dueAt ? formatISTDateTime(task.dueAt) : 'No deadline'}
                      </span>
                    </div>
                  </div>
                  <div className="mt-2 rounded-lg border border-slate-100 bg-slate-50/50 p-2.5 text-[11px] dark:border-slate-800 dark:bg-slate-900/40">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <span className="font-semibold text-slate-600 dark:text-slate-300">Remark:</span>{' '}
                        {task.latestRemark?.text ? (
                          <span className="text-slate-700 dark:text-slate-200">
                            {task.latestRemark.text}
                          </span>
                        ) : (
                          <span className="text-slate-400">No remark yet</span>
                        )}
                      </div>
                      {!task.isArchived && task.status !== 'CANCELLED' ? (
                        <button
                          type="button"
                          onClick={() => openRemarkModal(task)}
                          className="shrink-0 inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        >
                          <MessageSquarePlus size={11} />
                          Add
                        </button>
                      ) : null}
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                    <TaskActions
                      task={task}
                      user={user}
                      isBoss={isBoss}
                      onStatusPrompt={openStatusPrompt}
                      onCancel={handleCancel}
                      compact
                      mobileGrid
                    />
                    {canLinkTools ? (
                      <>
                        <Link
                          to={`/schedule?taskId=${task._id}`}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                        >
                          <CalendarPlus size={13} />
                          Schedule
                        </Link>
                        <Link
                          to={`/reminders?tab=reminders&taskId=${task._id}`}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                        >
                          <BellPlus size={13} />
                          Remind
                        </Link>
                      </>
                    ) : null}
                    {canEdit ? (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingTask(task);
                          setModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      >
                        <Pencil size={12} />
                        Edit
                      </button>
                    ) : null}
                    <Link
                      to={`/tasks/${task._id}`}
                      className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      Details
                    </Link>
                    {isBoss ? (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(task)}
                        className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-600 dark:border-rose-900/70 dark:bg-slate-800 dark:text-rose-400"
                      >
                        <Trash2 size={12} />
                        Delete
                      </button>
                    ) : null}
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}

      <NewTaskModal
        open={modalOpen}
        editTask={editingTask}
        defaultAssigneeId={assigneeFilter}
        defaultToSelf={activeTab === 'personal'}
        onClose={() => {
          setModalOpen(false);
          setEditingTask(null);
        }}
        onCreated={refresh}
      />
      <StatusUpdateModal
        open={statusModal.open}
        task={statusModal.task}
        targetStatus={statusModal.status}
        submitting={statusSubmitting}
        onClose={() => setStatusModal({ open: false, task: null, status: '' })}
        onSubmit={(payload) => submitStatusUpdate(statusModal.task, payload)}
      />

      {remarkModal.open && remarkModal.task ? (
        <div
          className="ins-modal-overlay bg-slate-900/50 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="Add remark"
          onClick={(clickEvent) => {
            if (clickEvent.target === clickEvent.currentTarget && !savingRemark) {
              setRemarkModal({ open: false, task: null });
              setRemarkText('');
            }
          }}
        >
          <div className="ins-modal-panel max-w-md bg-white dark:bg-slate-900">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3 dark:border-slate-800">
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Add remark
                </h2>
                <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                  {remarkModal.task.title}
                </p>
              </div>
              <button
                type="button"
                disabled={savingRemark}
                onClick={() => {
                  setRemarkModal({ open: false, task: null });
                  setRemarkText('');
                }}
                aria-label="Close"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleSaveRemark} className="mt-4 space-y-3">
              {remarkModal.task.latestRemark?.text ? (
                <div className="rounded-lg border border-slate-100 bg-slate-50 p-2.5 text-xs dark:border-slate-800 dark:bg-slate-800/60">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                    Latest remark
                    {remarkModal.task.latestRemark.byName
                      ? ` · ${remarkModal.task.latestRemark.byName}`
                      : ''}
                  </p>
                  <p className="mt-1 whitespace-pre-wrap text-slate-700 dark:text-slate-200">
                    {remarkModal.task.latestRemark.text}
                  </p>
                </div>
              ) : null}
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  New remark *
                </span>
                <textarea
                  required
                  autoFocus
                  rows={3}
                  value={remarkText}
                  onChange={(event) => setRemarkText(event.target.value)}
                  placeholder="Write an update, note, or instruction (synced live with Admin & Employee)"
                  className="ins-field resize-y"
                />
              </label>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={savingRemark}
                  onClick={() => {
                    setRemarkModal({ open: false, task: null });
                    setRemarkText('');
                  }}
                  className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingRemark || !remarkText.trim()}
                  className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {savingRemark ? 'Saving…' : 'Save remark'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {cancelTarget ? (
        <div
          className="ins-modal-overlay bg-slate-900/50 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="Cancel task"
          onClick={() => !cancelling && setCancelTarget(null)}
        >
          <div
            className="ins-modal-panel max-w-md bg-white dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Cancel this task?
            </h2>
            <p className="mt-1 truncate text-xs font-medium text-slate-700 dark:text-slate-300">
              {cancelTarget.title}
            </p>
            <p className="mt-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              This archives the task and removes any unsent reminders attached to it.
            </p>
            <div className="mt-5 flex justify-end gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
              <button
                type="button"
                disabled={cancelling}
                onClick={() => setCancelTarget(null)}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300"
              >
                Keep task
              </button>
              <button
                type="button"
                disabled={cancelling}
                onClick={handleCancelConfirm}
                className="rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
              >
                {cancelling ? 'Cancelling…' : 'Cancel task'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {deleteTarget ? (
        <div
          className="ins-modal-overlay bg-slate-900/50 backdrop-blur-[2px]"
          onClick={() => !deleting && setDeleteTarget(null)}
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
                  Delete task permanently?
                </h2>
                <p className="mt-1 truncate text-xs font-medium text-slate-700 dark:text-slate-300">
                  {deleteTarget.title}
                </p>
                <p className="mt-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  This removes the task, its remarks/comments, and linked reminders from both Admin and Employee panels.
                </p>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDeleteConfirm}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                <Trash2 size={13} />
                {deleting ? 'Deleting…' : 'Delete task'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};

export default TasksPage;
