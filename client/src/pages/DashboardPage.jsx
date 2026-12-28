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
      <div className="page-card p-5">
        <p className="text-sm text-slate-500">Welcome back,</p>
        <p className="mt-1 text-xl font-semibold tracking-tight text-slate-900">{user?.name}</p>
        <p className="mt-2 text-sm text-slate-500">
          {isBoss ? 'Admin overview for today (IST).' : 'Your assigned work for today (IST).'}
        </p>
      </div>

      <section className="grid gap-4 lg:grid-cols-3">
        <article className="page-card p-5">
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

        <article className="page-card p-5">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">What is pending</p>
          <p className="mt-2 text-2xl font-semibold text-slate-900">{data.pendingTasksCount}</p>
          <p className="mt-4 text-sm text-slate-500">
            {isBoss ? 'Active tasks across the team.' : 'Open tasks assigned to you.'}
          </p>
          <Link
            to={isBoss ? '/tasks?view=assigned' : '/tasks'}
            className="mt-4 inline-block text-sm text-slate-900 underline"
          >
            {isBoss ? 'View team tasks' : 'View my tasks'}
          </Link>
        </article>

        <article className="page-card p-5">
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
        <article className="page-card p-4">
          <p className="text-xs text-slate-500">{isBoss ? 'Employee pending' : 'Pending tasks'}</p>
          <p className="mt-2 text-xl font-semibold">{data.pendingTasksCount}</p>
        </article>
        <article className="page-card p-4">
          <p className="text-xs text-slate-500">{isBoss ? 'Employee completed' : 'Completed tasks'}</p>
          <p className="mt-2 text-xl font-semibold">{data.completedTasksCount}</p>
        </article>
        <article className="page-card p-4">
          <p className="text-xs text-slate-500">{isBoss ? 'Employee overdue' : 'Overdue tasks'}</p>
          <p className="mt-2 text-xl font-semibold text-red-700">{data.overdueTasksCount ?? 0}</p>
        </article>
        <article className="page-card p-4">
          <p className="text-xs text-slate-500">{isBoss ? 'Employee daily logs' : 'My daily summary'}</p>
          {isBoss ? (
            <>
              <p className="mt-2 text-xl font-semibold">
                {(data.bossOverview?.employeeDaily || []).filter((row) => row.submitted).length}/
                {(data.bossOverview?.employeeDaily || []).length}
              </p>
              <Link to="/reports?tab=daily" className="mt-2 inline-block text-xs text-slate-600 underline">
                Open daily reports
              </Link>
            </>
          ) : (
            <p className="mt-2 text-xl font-semibold capitalize">{data.todayReportStatus}</p>
          )}
        </article>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <article className="page-card p-5">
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

        <article className="page-card p-5">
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
          <h2 className="text-lg font-semibold text-slate-900">Admin overview</h2>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {Object.entries(data.bossOverview.allTasksSummary || {})
              .filter(([key]) => key !== 'total')
              .map(([key, value]) => (
                <article key={key} className="page-card p-4">
                  <p className="text-xs text-slate-500">{statusLabel(key)}</p>
                  <p className="mt-2 text-xl font-semibold">{value}</p>
                </article>
              ))}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <article className="page-card p-5">
              <h3 className="text-sm font-semibold text-slate-900">Employee pending tasks</h3>
              <div className="mt-4 space-y-3">
                {(data.bossOverview.employeePendingTasks || []).length === 0 && (
                  <EmptyState text="Employees have no pending tasks." />
                )}
                {(data.bossOverview.employeePendingTasks || []).slice(0, 6).map((task) => (
                  <Link key={task._id} to={`/tasks/${task._id}`} className="block border border-slate-100 p-3 hover:bg-slate-50">
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-sm font-medium text-slate-900">{task.title}</p>
                      <span className={`border px-2 py-0.5 text-xs ${priorityClass(task.priority)}`}>{task.priority}</span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {task.assignedTo?.name} · Due {formatISTDateTime(task.dueAt)}
                    </p>
                  </Link>
                ))}
              </div>
              <Link to="/reports" className="mt-3 inline-block text-sm text-slate-900 underline">
                Open reports
              </Link>
            </article>

            <article className="page-card p-5">
              <h3 className="text-sm font-semibold text-slate-900">Employee daily submission (today)</h3>
              <div className="ins-table-scroll mt-4">
                <table className="min-w-[20rem] w-full text-left text-sm">
                  <thead className="text-xs text-slate-500">
                    <tr>
                      <th className="pb-2 pr-3 font-medium">Employee</th>
                      <th className="pb-2 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(data.bossOverview.employeeDaily || []).map((row) => (
                      <tr key={row.user?.id} className="border-t border-slate-100">
                        <td className="py-2 pr-3">{row.user?.name || '—'}</td>
                        <td className="py-2">
                          <span
                            className={`border px-2 py-0.5 text-xs ${
                              row.submitted
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                : 'border-amber-200 bg-amber-50 text-amber-700'
                            }`}
                          >
                            {row.submitted ? 'Submitted' : 'Pending'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-3 text-xs text-slate-500">
                Overdue assigned tasks: {data.bossOverview.overdueAssignedCount ?? 0}
              </p>
            </article>
          </div>

          <article className="page-card p-5">
            <h3 className="text-sm font-semibold text-slate-900">Awaiting approval</h3>
            <div className="mt-4 space-y-3">
              {(data.bossOverview.pendingReviews || []).length === 0 && (
                <EmptyState text="No tasks waiting for approval." />
              )}
              {(data.bossOverview.pendingReviews || []).map((task) => (
                <Link key={task._id} to={`/tasks/${task._id}`} className="block border border-slate-100 p-3 hover:bg-slate-50">
                  <p className="text-sm font-medium text-slate-900">{task.title}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    {task.assignedTo?.name} · submitted {formatISTDateTime(task.completedAt)}
                  </p>
                </Link>
              ))}
            </div>
          </article>

          <article className="page-card p-5">
            <h3 className="text-sm font-semibold text-slate-900">Revised deadlines</h3>
            <div className="mt-4 space-y-3">
              {(data.bossOverview.pendingRevisions || []).length === 0 && (
                <EmptyState text="No revised completion dates pending." />
              )}
              {(data.bossOverview.pendingRevisions || []).map((task) => (
                <Link key={task._id} to={`/tasks/${task._id}`} className="block border border-slate-100 p-3 hover:bg-slate-50">
                  <p className="text-sm font-medium text-slate-900">{task.title}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    {task.assignedTo?.name} · proposed {formatISTDateTime(task.revisedDueAt)}
                  </p>
                </Link>
              ))}
            </div>
          </article>

          <article className="page-card p-5">
            <h3 className="text-sm font-semibold text-slate-900">Pending task requests</h3>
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
                      From {task.assignedBy?.name || 'Employee'} · {formatISTDateTime(task.createdAt)}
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
