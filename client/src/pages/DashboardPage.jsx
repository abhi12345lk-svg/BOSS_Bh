import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { formatISTDateTime, formatISTTime } from '../utils/dateUtils';
import { priorityClass, statusClass, statusLabel } from '../utils/taskUi';

const EmptyState = ({ text }) => <p className="text-sm text-slate-500">{text}</p>;

const DashboardPage = () => {
  const { user, isBoss } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadDashboard = async () => {
    try {
      const response = await api.get('/dashboard');
      setData(response.data);
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to load dashboard');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const handleRequestAction = async (taskId, action) => {
    try {
      await api.patch(`/tasks/${taskId}/request-action`, { action });
      toast.success(action === 'ACCEPT' ? 'Request accepted' : 'Request rejected');
      await loadDashboard();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to update request');
    }
  };

  if (loading) {
    return <p className="text-sm text-slate-500">Loading dashboard…</p>;
  }

  if (!data) {
    return <p className="text-sm text-slate-500">Dashboard data is unavailable.</p>;
  }

  const pendingToday = data.todayTasks || [];
  const nextEvent = data.nextScheduledEvent;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-slate-900">Dashboard</h1>
        <p className="mt-1 text-sm text-slate-500">Welcome back, {user?.name}.</p>
      </div>

      <section className="grid gap-4 lg:grid-cols-3">
        <article className="border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">What I have to do today</p>
          <p className="mt-2 text-2xl font-semibold text-slate-900">{pendingToday.length}</p>
          <div className="mt-4 space-y-3">
            {pendingToday.length === 0 && <EmptyState text="No tasks lined up for today." />}
            {pendingToday.slice(0, 4).map((task) => (
              <Link key={task._id} to={`/tasks/${task._id}`} className="block border border-slate-100 p-3 hover:bg-slate-50">
                <p className="text-sm font-medium text-slate-900">{task.title}</p>
                <p className="mt-1 text-xs text-slate-500">Due {formatISTDateTime(task.dueAt)}</p>
              </Link>
            ))}
          </div>
        </article>

        <article className="border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">What is pending</p>
          <p className="mt-2 text-2xl font-semibold text-slate-900">{data.pendingTasksCount}</p>
          <p className="mt-4 text-sm text-slate-500">Open tasks still assigned to you.</p>
          <Link to="/tasks?view=my" className="mt-4 inline-block text-sm text-slate-900 underline">
            View my tasks
          </Link>
        </article>

        <article className="border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">What is scheduled next</p>
          {nextEvent ? (
            <>
              <p className="mt-2 text-lg font-semibold text-slate-900">{nextEvent.title}</p>
              <p className="mt-2 text-sm text-slate-500">
                {nextEvent.eventType} · {formatISTDateTime(nextEvent.startAt)}
              </p>
            </>
          ) : (
            <p className="mt-4 text-sm text-slate-500">Nothing scheduled next.</p>
          )}
        </article>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <article className="border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Pending tasks</p>
          <p className="mt-2 text-xl font-semibold">{data.pendingTasksCount}</p>
        </article>
        <article className="border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Completed tasks</p>
          <p className="mt-2 text-xl font-semibold">{data.completedTasksCount}</p>
        </article>
        <article className="border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Today’s meetings</p>
          <p className="mt-2 text-xl font-semibold">{data.todayMeetings?.length || 0}</p>
        </article>
        <article className="border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Daily report</p>
          <p className="mt-2 text-xl font-semibold capitalize">{data.todayReportStatus}</p>
        </article>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <article className="border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-slate-900">Today’s Meetings</h2>
          <div className="mt-4 space-y-3">
            {(data.todayMeetings || []).length === 0 && <EmptyState text="No meetings today." />}
            {(data.todayMeetings || []).map((event) => (
              <div key={event._id} className="border border-slate-100 p-3">
                <p className="text-sm font-medium text-slate-900">{event.title}</p>
                <p className="mt-1 text-xs text-slate-500">
                  {formatISTTime(event.startAt)} – {formatISTTime(event.endAt)}
                  {event.location ? ` · ${event.location}` : ''}
                </p>
              </div>
            ))}
          </div>
        </article>

        <article className="border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-slate-900">Upcoming Reminders</h2>
          <div className="mt-4 space-y-3">
            {(data.upcomingReminders || []).length === 0 && <EmptyState text="No upcoming reminders." />}
            {(data.upcomingReminders || []).map((reminder) => (
              <div key={reminder._id} className="border border-slate-100 p-3">
                <p className="text-sm font-medium text-slate-900">{reminder.title}</p>
                <p className="mt-1 text-xs text-slate-500">{formatISTDateTime(reminder.remindAt)}</p>
              </div>
            ))}
          </div>
        </article>
      </section>

      {isBoss && data.bossOverview && (
        <section className="space-y-4">
          <h2 className="text-lg font-semibold text-slate-900">Boss Overview</h2>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {Object.entries(data.bossOverview.allTasksSummary || {})
              .filter(([key]) => key !== 'total')
              .map(([key, value]) => (
                <article key={key} className="border border-slate-200 bg-white p-4">
                  <p className="text-xs text-slate-500">{statusLabel(key)}</p>
                  <p className="mt-2 text-xl font-semibold">{value}</p>
                </article>
              ))}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <article className="border border-slate-200 bg-white p-5">
              <h3 className="text-sm font-semibold text-slate-900">Business Head Pending Tasks</h3>
              <div className="mt-4 space-y-3">
                {(data.bossOverview.bhPendingTasks || []).length === 0 && (
                  <EmptyState text="Business Head has no pending tasks." />
                )}
                {(data.bossOverview.bhPendingTasks || []).map((task) => (
                  <Link key={task._id} to={`/tasks/${task._id}`} className="block border border-slate-100 p-3 hover:bg-slate-50">
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-sm font-medium text-slate-900">{task.title}</p>
                      <span className={`border px-2 py-0.5 text-xs ${priorityClass(task.priority)}`}>{task.priority}</span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">Due {formatISTDateTime(task.dueAt)}</p>
                  </Link>
                ))}
              </div>
            </article>

            <article className="border border-slate-200 bg-white p-5">
              <h3 className="text-sm font-semibold text-slate-900">Business Head Daily Report</h3>
              <p className="mt-3 text-sm capitalize text-slate-700">{data.bossOverview.bhTodayReport?.status}</p>
              <p className="mt-2 text-sm text-slate-500">
                {data.bossOverview.bhTodayReport?.status === 'submitted'
                  ? 'Today’s report has been submitted.'
                  : 'Today’s report is still pending.'}
              </p>
            </article>
          </div>

          <article className="border border-slate-200 bg-white p-5">
            <h3 className="text-sm font-semibold text-slate-900">Pending Task Requests</h3>
            <div className="mt-4 space-y-3">
              {(data.bossOverview.pendingTaskRequests || []).length === 0 && (
                <EmptyState text="No pending task requests." />
              )}
              {(data.bossOverview.pendingTaskRequests || []).map((task) => (
                <div key={task._id} className="flex flex-col gap-3 border border-slate-100 p-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <Link to={`/tasks/${task._id}`} className="text-sm font-medium text-slate-900 hover:underline">
                      {task.title}
                    </Link>
                    <p className="mt-1 text-xs text-slate-500">
                      From {task.assignedBy?.name || 'Business Head'} · {formatISTDateTime(task.createdAt)}
                    </p>
                    <span className={`mt-2 inline-block border px-2 py-0.5 text-xs ${statusClass(task.status)}`}>
                      {statusLabel(task.status)}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      className="border border-slate-200 px-3 py-1.5 text-sm hover:bg-slate-50"
                      onClick={() => handleRequestAction(task._id, 'ACCEPT')}
                    >
                      Accept
                    </button>
                    <button
                      type="button"
                      className="border border-slate-200 px-3 py-1.5 text-sm hover:bg-slate-50"
                      onClick={() => handleRequestAction(task._id, 'REJECT')}
                    >
                      Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </article>
        </section>
      )}
    </div>
  );
};

export default DashboardPage;
