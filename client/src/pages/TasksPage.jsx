import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import api from '../api/axios';
import NewTaskModal from '../components/NewTaskModal';
import TaskActions from '../components/TaskActions';
import { useAuth } from '../context/AuthContext';
import { formatISTDateTime } from '../utils/dateUtils';
import { priorityClass, statusClass, statusLabel } from '../utils/taskUi';

const tabs = [
  { id: 'all', label: 'All Tasks' },
  { id: 'my', label: 'My Tasks' },
  { id: 'pending', label: 'Pending' },
  { id: 'overdue', label: 'Overdue' },
  { id: 'requests', label: 'Task Requests' },
];

const TasksPage = () => {
  const { user, isBoss } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [search, setSearch] = useState('');
  const activeTab = searchParams.get('view') || 'all';

  const query = useMemo(() => {
    const params = {};
    if (activeTab === 'my') params.view = 'my';
    if (activeTab === 'overdue') params.view = 'overdue';
    if (activeTab === 'requests') params.view = 'requests';
    if (activeTab === 'pending') params.status = 'PENDING';
    if (activeTab === 'all') params.view = 'all';
    if (search.trim()) params.search = search.trim();
    return params;
  }, [activeTab, search]);

  const loadTasks = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/tasks', { params: query });
      setTasks(data.tasks || []);
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to load tasks');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTasks();
  }, [query]);

  const refresh = async () => {
    await loadTasks();
  };

  const handleStatus = async (task, status) => {
    try {
      await api.patch(`/tasks/${task._id}/status`, { status });
      toast.success('Task updated');
      await refresh();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to update status');
    }
  };

  const handleCancel = async (task) => {
    try {
      await api.patch(`/tasks/${task._id}/cancel`);
      toast.success('Task cancelled');
      await refresh();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to cancel task');
    }
  };

  const handleRequestAction = async (task, action) => {
    try {
      await api.patch(`/tasks/${task._id}/request-action`, { action });
      toast.success(action === 'ACCEPT' ? 'Request accepted' : 'Request rejected');
      await refresh();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to update request');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">Tasks</h1>
          <p className="mt-1 text-sm text-slate-500">Assign, track, and review work in IST.</p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
        >
          New Task
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSearchParams(tab.id === 'all' ? {} : { view: tab.id })}
            className={`border px-3 py-1.5 text-sm ${
              activeTab === tab.id ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-700'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <input
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        placeholder="Search tasks"
        className="w-full border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-slate-900 sm:max-w-sm"
      />

      <div className="space-y-3">
        {loading && <p className="text-sm text-slate-500">Loading tasks…</p>}
        {!loading && tasks.length === 0 && (
          <div className="border border-slate-200 bg-white p-6 text-sm text-slate-500">No tasks found.</div>
        )}
        {!loading &&
          tasks.map((task) => (
            <article key={task._id} className="border border-slate-200 bg-white p-4">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Link to={`/tasks/${task._id}`} className="text-sm font-semibold text-slate-900 hover:underline">
                      {task.title}
                    </Link>
                    <span className={`border px-2 py-0.5 text-xs ${priorityClass(task.priority)}`}>{task.priority}</span>
                    <span className={`border px-2 py-0.5 text-xs ${statusClass(task.status)}`}>{statusLabel(task.status)}</span>
                    {task.isOverdue && (
                      <span className="border border-red-200 bg-red-50 px-2 py-0.5 text-xs text-red-700">Overdue</span>
                    )}
                    {task.isRequest && task.requestStatus === 'PENDING' && (
                      <span className="border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs text-amber-700">Request</span>
                    )}
                  </div>
                  <p className="mt-2 text-sm text-slate-500">{task.description || 'No description'}</p>
                  <p className="mt-2 text-xs text-slate-500">
                    Assigned by {task.assignedBy?.name || '—'} · Assigned to {task.assignedTo?.name || '—'} · Due{' '}
                    {formatISTDateTime(task.dueAt)}
                  </p>
                </div>
                <TaskActions
                  task={task}
                  user={user}
                  isBoss={isBoss}
                  onStatus={handleStatus}
                  onCancel={handleCancel}
                  onRequestAction={handleRequestAction}
                  compact
                />
              </div>
            </article>
          ))}
      </div>

      <NewTaskModal open={modalOpen} onClose={() => setModalOpen(false)} onCreated={refresh} />
    </div>
  );
};

export default TasksPage;
