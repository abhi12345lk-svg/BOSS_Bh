import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { AlertTriangle, BellPlus, CalendarPlus, Pencil, Plus, RefreshCw, Trash2, X } from 'lucide-react';
import api from '../api/axios';
import { emitSync, useLiveSync } from '../hooks/useLiveSync';
import NewTaskModal from '../components/NewTaskModal';
import StatusUpdateModal from '../components/StatusUpdateModal';
import TaskActions from '../components/TaskActions';
import { useAuth } from '../context/AuthContext';
import { formatISTDateTime } from '../utils/dateUtils';
import { displayStatusClass, displayTaskStatus, priorityClass, userIdOf } from '../utils/taskUi';

const adminTabs = [
  { id: 'all', label: 'All', short: 'All' },
  { id: 'assigned', label: 'Employee tasks', short: 'Employees' },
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
  { id: 'my', label: 'My tasks', short: 'Mine' },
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
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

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

  const handleCancel = async (task) => {
    if (!window.confirm(`Cancel "${task.title}"?`)) return;
    try {
      await api.patch(`/tasks/${task._id}/cancel`);
      toast.success('Task cancelled');
      await refresh();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to cancel task');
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

  const hasFilters =
    activeTab !== defaultTab ||
    Boolean(priorityFilter) ||
    Boolean(assigneeFilter && activeTab !== 'personal') ||
    Boolean(search.trim());

  const currentUserId = userIdOf(user);

  return (
    <div className="space-y-5">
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
                <span className={`ml-1 text-[11px] ${activeTab === tab.id ? 'text-slate-300 dark:text-blue-100' : 'text-slate-400'}`}>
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
        <div className="relative flex-1 sm:max-w-sm">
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

      <div className="space-y-3">
        {!loading && (
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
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
        {loading && <p className="text-sm text-slate-500 dark:text-slate-400">Loading tasks…</p>}
        {!loading && tasks.length === 0 && (
          <div className="page-card p-6 text-sm text-slate-500 dark:text-slate-400">
            No tasks match the current filter.
          </div>
        )}
        {!loading &&
          tasks.map((task) => {
            const assignedById = userIdOf(task.assignedBy);
            const assignedToId = userIdOf(task.assignedTo);
            const isSelfPersonal = assignedById === currentUserId && assignedToId === currentUserId;
            const isEmployeeSelfTask =
              isBoss && assignedById === assignedToId && assignedToId !== currentUserId;
            const isFinished = ['COMPLETED', 'REVIEWED', 'CANCELLED'].includes(task.status);
            const canEdit = !task.isArchived && !isFinished && (isBoss || isSelfPersonal);
            const canLinkTools = !task.isArchived && !isFinished;

            return (
              <article key={task._id} className="page-card p-4">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link to={`/tasks/${task._id}`} className="text-sm font-semibold text-slate-900 hover:underline dark:text-slate-100">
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
                          {isBoss ? 'Personal' : 'My task'}
                        </span>
                      ) : null}
                      {isEmployeeSelfTask ? (
                        <span className="rounded border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] text-sky-700 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300">
                          Employee created
                        </span>
                      ) : null}
                      {task.revisedDueStatus === 'PENDING' && (
                        <span className="rounded border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                          Revised due pending
                        </span>
                      )}
                    </div>
                    <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">{task.description || 'No description'}</p>
                    <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                      Assigned by {task.assignedBy?.name || '—'} · Assigned to {task.assignedTo?.name || '—'}
                      {task.startAt ? ` · Start ${formatISTDateTime(task.startAt)}` : ''}
                      {task.dueAt ? ` · Due ${formatISTDateTime(task.dueAt)}` : ''}
                    </p>
                  </div>

                  <div className="flex w-full shrink-0 flex-wrap items-center gap-2 border-t border-slate-100 pt-3 dark:border-slate-800 lg:w-auto lg:justify-end lg:border-0 lg:pt-0">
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
                        className="inline-flex items-center justify-center gap-1 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                      >
                        <Pencil size={12} />
                        Edit
                      </button>
                    ) : null}
                    <Link
                      to={`/tasks/${task._id}`}
                      className="inline-flex items-center justify-center rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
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
                </div>
              </article>
            );
          })}
      </div>

      <NewTaskModal
        open={modalOpen}
        editTask={editingTask}
        defaultAssigneeId={assigneeFilter}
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
