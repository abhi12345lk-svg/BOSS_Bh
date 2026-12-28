import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { UserPlus, X } from 'lucide-react';
import api from '../api/axios';
import DashboardDailySummary from '../components/DashboardDailySummary';
import { useAuth } from '../context/AuthContext';
import { formatISTDateTime, formatISTTime, toISTDateKey } from '../utils/dateUtils';
import { displayStatusClass, displayTaskStatus, priorityClass, statusLabel } from '../utils/taskUi';

const EmptyState = ({ text }) => <p className="text-sm text-slate-500">{text}</p>;

const eventTypeLabel = (eventType) =>
  ({
    TASK: 'Task',
    MEETING: 'Meeting',
    CALL: 'Call',
    FOLLOW_UP: 'Follow up',
    PERSONAL: 'Personal',
  }[eventType] || eventType);

const statusRoute = (key) =>
  ({
    PENDING: '/tasks?view=pending',
    IN_PROGRESS: '/tasks?view=in_progress',
    DELAYED: '/tasks?view=delayed',
    COMPLETED: '/tasks?view=awaiting_approval',
    REVIEWED: '/tasks?view=completed',
  }[key] || '/tasks');

const DashboardPage = () => {
  const { user, isBoss } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedReportRow, setSelectedReportRow] = useState(null);
  const [feedbackDraft, setFeedbackDraft] = useState('');
  const [sendingFeedback, setSendingFeedback] = useState(false);

  const loadDashboard = async () => {
    try {
      const response = await api.get('/dashboard');
      setData(response.data);
      if (selectedReportRow?.user?.id) {
        const refreshedRow = (response.data.bossOverview?.employeeDaily || []).find(
          (row) => String(row.user?.id) === String(selectedReportRow.user.id)
        );
        if (refreshedRow) setSelectedReportRow(refreshedRow);
      }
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
      window.dispatchEvent(new Event('workdesk:notifications'));
      await loadDashboard();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to update request');
    }
  };

  const handleSendFeedback = async (event) => {
    event.preventDefault();
    const reportId = selectedReportRow?.report?._id;
    const comment = feedbackDraft.trim();
    if (!reportId || !comment) return;

    setSendingFeedback(true);
    try {
      await api.post(`/reports/${reportId}/comment`, { comment });
      setFeedbackDraft('');
      toast.success('Feedback sent to Business Head');
      await loadDashboard();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to send feedback');
    } finally {
      setSendingFeedback(false);
    }
  };

  if (loading) {
    return <p className="text-sm text-slate-500">Loading dashboard…</p>;
  }

  if (!data) {
    return <p className="text-sm text-slate-500">Dashboard data is unavailable.</p>;
  }

  const todayKey = data.todayKey || toISTDateKey();
  const pendingToday = data.todayTasks || [];
  const todaySchedule = data.todaySchedule || [];
  const nextEvent = data.nextScheduledEvent;
  const upcomingReminders = data.upcomingReminders || [];
  const bhRows = data.bossOverview?.employeeDaily || [];
  const submittedDailyCount = bhRows.filter((row) => row.submitted).length;
  const pendingReviews = data.bossOverview?.pendingReviews || [];
  const pendingRevisions = data.bossOverview?.pendingRevisions || [];
  const pendingTaskRequests = data.bossOverview?.pendingTaskRequests || [];
  const allTasksSummary = data.bossOverview?.allTasksSummary || {};

  return (
    <div className="space-y-6">
      <div className="page-card flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm text-slate-500">Welcome back,</p>
          <p className="mt-1 text-xl font-semibold tracking-tight text-slate-900">{user?.name}</p>
          <p className="mt-1.5 text-sm text-slate-500">
            {isBoss ? 'Admin overview across all workspace modules (IST).' : 'Your assigned work and daily schedule (IST).'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to={isBoss ? '/tasks?view=assigned' : '/tasks?view=my'}
            className="rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-slate-800"
          >
            {isBoss ? 'Tasks & assignments' : 'My tasks'}
          </Link>
          {isBoss ? (
            <Link
              to="/business-heads?add=1"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <UserPlus size={15} />
              Add BH
            </Link>
          ) : null}
          <Link
            to={`/schedule?date=${todayKey}`}
            className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Schedule
          </Link>
          <Link
            to="/reminders?tab=reminders"
            className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Reminders
          </Link>
        </div>
      </div>

      <section className="grid gap-4 lg:grid-cols-3">
        <article className="page-card p-5">
          <div className="flex items-start justify-between gap-2">
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
              {isBoss ? 'My tasks today' : 'What I have to do today'}
            </p>
            <Link
              to={isBoss ? '/tasks?view=personal' : '/tasks?view=today'}
              className="text-xs font-medium text-slate-700 underline"
            >
              View
            </Link>
          </div>
          <p className="mt-2 text-2xl font-semibold text-slate-900">{pendingToday.length}</p>
          <div className="mt-4 space-y-2.5">
            {pendingToday.length === 0 && <EmptyState text="No tasks lined up for today." />}
            {pendingToday.slice(0, 4).map((task) => (
              <Link
                key={task._id}
                to={`/tasks/${task._id}`}
                className="block rounded-lg border border-slate-100 p-3 transition hover:bg-slate-50"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-sm font-medium text-slate-900">{task.title}</p>
                  <span className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-medium ${displayStatusClass(task)}`}>
                    {displayTaskStatus(task)}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {task.dueAt ? `Due ${formatISTDateTime(task.dueAt)}` : 'No due date'}
                </p>
              </Link>
            ))}
          </div>
        </article>

        <article className="page-card p-5">
          <div className="flex items-start justify-between gap-2">
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
              {isBoss ? 'Business Head active tasks' : 'My open tasks'}
            </p>
            <Link
              to={isBoss ? '/tasks?view=assigned' : '/tasks?view=my'}
              className="text-xs font-medium text-slate-700 underline"
            >
              View
            </Link>
          </div>
          <p className="mt-2 text-2xl font-semibold text-slate-900">{data.pendingTasksCount}</p>
          <p className="mt-3 text-sm text-slate-500">
            {isBoss
              ? `Active tasks assigned to Business Head. My personal open: ${data.personalPendingCount ?? 0}.`
              : 'All active tasks currently assigned to you.'}
          </p>
          <Link
            to={isBoss ? '/tasks?view=assigned' : '/tasks?view=my'}
            className="mt-4 inline-block text-sm font-medium text-slate-900 underline"
          >
            {isBoss ? 'Open BH tasks' : 'Open my tasks'}
          </Link>
        </article>

        <article className="page-card p-5">
          <div className="flex items-start justify-between gap-2">
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Next on schedule</p>
            <Link
              to={`/schedule?date=${nextEvent ? toISTDateKey(nextEvent.startAt) : todayKey}`}
              className="text-xs font-medium text-slate-700 underline"
            >
              Calendar
            </Link>
          </div>
          {nextEvent ? (
            <Link
              to={`/schedule?date=${toISTDateKey(nextEvent.startAt)}`}
              className="mt-3 block rounded-lg border border-slate-100 p-3 transition hover:bg-slate-50"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="truncate text-base font-semibold text-slate-900">{nextEvent.title}</p>
                <span className="shrink-0 rounded border border-slate-200 px-1.5 py-0.5 text-[10px] font-medium uppercase text-slate-600">
                  {eventTypeLabel(nextEvent.eventType)}
                </span>
              </div>
              <p className="mt-1.5 text-sm text-slate-500">
                {formatISTDateTime(nextEvent.startAt)}
                {nextEvent.location ? ` · ${nextEvent.location}` : ''}
              </p>
            </Link>
          ) : (
            <div className="mt-4">
              <EmptyState text="Nothing scheduled next." />
              <Link to={`/schedule?date=${todayKey}`} className="mt-2 inline-block text-sm text-slate-900 underline">
                Open schedule
              </Link>
            </div>
          )}
        </article>
      </section>

      {isBoss ? (
        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Link to="/tasks?view=awaiting_approval" className="page-card p-4 transition hover:border-slate-300">
            <p className="text-xs text-slate-500">Awaiting approval</p>
            <p className="mt-2 text-2xl font-semibold text-emerald-700">{pendingReviews.length}</p>
          </Link>
          <Link to="/tasks?view=requests" className="page-card p-4 transition hover:border-slate-300">
            <p className="text-xs text-slate-500">Pending requests</p>
            <p className="mt-2 text-2xl font-semibold text-amber-700">{pendingTaskRequests.length}</p>
          </Link>
          <Link to="/tasks?view=overdue" className="page-card p-4 transition hover:border-slate-300">
            <p className="text-xs text-slate-500">BH overdue</p>
            <p className="mt-2 text-2xl font-semibold text-red-700">{data.overdueTasksCount ?? 0}</p>
          </Link>
          <Link to="/business-heads" className="page-card p-4 transition hover:border-slate-300">
            <p className="text-xs text-slate-500">Active Business Heads</p>
            <p className="mt-2 text-2xl font-semibold text-slate-900">{bhRows.length}</p>
          </Link>
        </section>
      ) : (
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <Link to="/tasks?view=pending" className="page-card p-4 transition hover:border-slate-300">
            <p className="text-xs text-slate-500">Pending</p>
            <p className="mt-2 text-2xl font-semibold text-slate-900">{data.myStatusCounts?.PENDING ?? 0}</p>
          </Link>
          <Link to="/tasks?view=in_progress" className="page-card p-4 transition hover:border-slate-300">
            <p className="text-xs text-slate-500">In progress</p>
            <p className="mt-2 text-2xl font-semibold text-blue-700">{data.myStatusCounts?.IN_PROGRESS ?? 0}</p>
          </Link>
          <Link to="/tasks?view=overdue" className="page-card p-4 transition hover:border-slate-300">
            <p className="text-xs text-slate-500">Overdue</p>
            <p className="mt-2 text-2xl font-semibold text-red-700">{data.overdueTasksCount ?? 0}</p>
          </Link>
          <Link to="/tasks?view=awaiting_approval" className="page-card p-4 transition hover:border-slate-300">
            <p className="text-xs text-slate-500">Awaiting approval</p>
            <p className="mt-2 text-2xl font-semibold text-emerald-700">{data.awaitingApprovalCount ?? 0}</p>
          </Link>
          <Link to="/tasks?view=completed" className="page-card p-4 transition hover:border-slate-300">
            <p className="text-xs text-slate-500">Completed</p>
            <p className="mt-2 text-2xl font-semibold text-slate-900">{data.completedTasksCount ?? 0}</p>
          </Link>
        </section>
      )}

      {isBoss && data.bossOverview && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Tasks &amp; assignments module</h2>
              <p className="text-xs text-slate-500">{allTasksSummary.total ?? 0} total tasks tracked</p>
            </div>
            <Link to="/tasks" className="text-xs font-medium text-slate-700 underline">
              Open Tasks &amp; assignments
            </Link>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {['PENDING', 'IN_PROGRESS', 'DELAYED', 'REVIEWED'].map((key) => (
              <Link
                key={key}
                to={statusRoute(key)}
                className="page-card p-4 transition hover:border-slate-300"
              >
                <p className="text-xs text-slate-500">{statusLabel(key)}</p>
                <p className="mt-1.5 text-xl font-semibold text-slate-900">{allTasksSummary[key] ?? 0}</p>
              </Link>
            ))}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <article className="page-card p-5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900">Business Head active tasks</h3>
                <Link to="/tasks?view=assigned" className="text-xs font-medium text-slate-700 underline">
                  View all
                </Link>
              </div>
              <div className="mt-4 space-y-2.5">
                {(data.bossOverview.employeePendingTasks || []).length === 0 && (
                  <EmptyState text="Business Head has no pending tasks." />
                )}
                {(data.bossOverview.employeePendingTasks || []).slice(0, 6).map((task) => (
                  <Link
                    key={task._id}
                    to={`/tasks/${task._id}`}
                    className="block rounded-lg border border-slate-100 p-3 transition hover:bg-slate-50"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <p className="truncate text-sm font-medium text-slate-900">{task.title}</p>
                      <span className={`shrink-0 rounded border px-2 py-0.5 text-xs ${priorityClass(task.priority)}`}>
                        {task.priority}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {task.assignedTo?.name} · {displayTaskStatus(task)} · Due {formatISTDateTime(task.dueAt)}
                    </p>
                  </Link>
                ))}
              </div>
            </article>

            <div className="space-y-4">
              <article className="page-card p-5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900">Awaiting approval</h3>
                  <Link to="/tasks?view=awaiting_approval" className="text-xs font-medium text-slate-700 underline">
                    View all
                  </Link>
                </div>
                <div className="mt-3 space-y-2">
                  {pendingReviews.length === 0 && <EmptyState text="No tasks waiting for approval." />}
                  {pendingReviews.slice(0, 4).map((task) => (
                    <Link
                      key={task._id}
                      to={`/tasks/${task._id}`}
                      className="block rounded-lg border border-slate-100 p-3 hover:bg-slate-50"
                    >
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
                <div className="mt-3 space-y-2">
                  {pendingRevisions.length === 0 && <EmptyState text="No revised deadlines pending." />}
                  {pendingRevisions.slice(0, 4).map((task) => (
                    <Link
                      key={task._id}
                      to={`/tasks/${task._id}`}
                      className="block rounded-lg border border-slate-100 p-3 hover:bg-slate-50"
                    >
                      <p className="text-sm font-medium text-slate-900">{task.title}</p>
                      <p className="mt-1 text-xs text-slate-500">
                        {task.assignedTo?.name} · proposed {formatISTDateTime(task.revisedDueAt)}
                      </p>
                      {task.revisedDueReason ? (
                        <p className="mt-1 line-clamp-2 text-xs text-slate-600">{task.revisedDueReason}</p>
                      ) : null}
                    </Link>
                  ))}
                </div>
              </article>

              <article className="page-card p-5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900">Pending task requests</h3>
                  <Link to="/tasks?view=requests" className="text-xs font-medium text-slate-700 underline">
                    View all
                  </Link>
                </div>
                <div className="mt-3 space-y-2.5">
                  {pendingTaskRequests.length === 0 && <EmptyState text="No pending task requests." />}
                  {pendingTaskRequests.map((task) => (
                    <div key={task._id} className="space-y-2 rounded-lg border border-slate-100 p-3">
                      <div>
                        <Link to={`/tasks/${task._id}`} className="text-sm font-medium text-slate-900 hover:underline">
                          {task.title}
                        </Link>
                        <p className="mt-1 text-xs text-slate-500">
                          From {task.assignedBy?.name || 'Business Head'} · {formatISTDateTime(task.createdAt)}
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
                          onClick={() => handleRequestAction(task._id, 'ACCEPT')}
                        >
                          Accept
                        </button>
                        <button
                          type="button"
                          className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          onClick={() => handleRequestAction(task._id, 'REJECT')}
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </article>
            </div>
          </div>

          <article id="daily-submissions" className="page-card p-5">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Business Heads &amp; daily summary</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {bhRows.length === 1
                    ? `Today’s summary: ${submittedDailyCount === 1 ? 'Submitted' : 'Pending'}`
                    : `${submittedDailyCount}/${bhRows.length} submitted today`}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link
                  to="/business-heads?add=1"
                  className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
                >
                  <UserPlus size={13} />
                  Add Business Head
                </Link>
                <Link
                  to="/business-heads"
                  className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Manage all
                </Link>
              </div>
            </div>

            <div className="ins-table-scroll mt-4">
              <table className="min-w-[40rem] w-full text-left text-sm">
                <thead className="text-xs text-slate-500">
                  <tr>
                    <th className="pb-2 pr-3 font-medium">Business Head</th>
                    <th className="pb-2 pr-3 font-medium">Active tasks</th>
                    <th className="pb-2 pr-3 font-medium">Overdue</th>
                    <th className="pb-2 pr-3 font-medium">Today’s summary</th>
                    <th className="pb-2 text-right font-medium">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {bhRows.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-3 text-sm text-slate-500">
                        No active Business Head account.
                      </td>
                    </tr>
                  )}
                  {bhRows.map((row) => (
                    <tr key={row.user?.id} className="border-t border-slate-100">
                      <td className="py-2.5 pr-3">
                        <p className="font-medium text-slate-900">{row.user?.name || '—'}</p>
                        <p className="text-xs text-slate-500">{row.user?.email}</p>
                      </td>
                      <td className="py-2.5 pr-3">
                        <Link
                          to={`/tasks?view=assigned&assignedTo=${row.user?.id}`}
                          className="font-medium text-slate-900 underline"
                        >
                          {row.activeTasks ?? 0}
                        </Link>
                      </td>
                      <td
                        className={`py-2.5 pr-3 font-medium ${
                          row.overdueTasks > 0 ? 'text-red-700' : 'text-slate-600'
                        }`}
                      >
                        {row.overdueTasks ?? 0}
                      </td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`rounded border px-2 py-0.5 text-xs ${
                            row.submitted
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                              : 'border-amber-200 bg-amber-50 text-amber-700'
                          }`}
                        >
                          {row.submitted ? 'Submitted' : 'Pending'}
                        </span>
                      </td>
                      <td className="py-2.5 text-right">
                        {row.submitted ? (
                          <button
                            type="button"
                            onClick={() => {
                              setFeedbackDraft('');
                              setSelectedReportRow(row);
                            }}
                            className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            View summary
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400">Not submitted</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </article>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-base font-semibold text-slate-900">Schedule &amp; Reminders module</h2>
        <div className="grid gap-4 lg:grid-cols-2">
          <article className="page-card p-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">Today’s schedule</h3>
              <Link to={`/schedule?date=${todayKey}`} className="text-xs font-medium text-slate-700 underline">
                Open calendar
              </Link>
            </div>
            <div className="mt-4 space-y-2.5">
              {todaySchedule.length === 0 && <EmptyState text="No events scheduled today." />}
              {todaySchedule.map((event) => (
                <Link
                  key={event._id}
                  to={`/schedule?date=${todayKey}`}
                  className="block rounded-lg border border-slate-100 p-3 transition hover:bg-slate-50"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-medium text-slate-900">{event.title}</p>
                    <span className="rounded border border-slate-200 px-1.5 py-0.5 text-[10px] font-medium uppercase text-slate-600">
                      {eventTypeLabel(event.eventType)}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {formatISTTime(event.startAt)} – {formatISTTime(event.endAt)}
                    {event.location ? ` · ${event.location}` : ''}
                  </p>
                </Link>
              ))}
            </div>
          </article>

          <article className="page-card p-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">Upcoming reminders</h3>
              <Link to="/reminders?tab=reminders" className="text-xs font-medium text-slate-700 underline">
                Manage reminders
              </Link>
            </div>
            <div className="mt-4 space-y-2.5">
              {upcomingReminders.length === 0 && <EmptyState text="No upcoming reminders." />}
              {upcomingReminders.map((reminder) => (
                <Link
                  key={reminder._id}
                  to="/reminders?tab=reminders"
                  className="block rounded-lg border border-slate-100 p-3 transition hover:bg-slate-50"
                >
                  <p className="text-sm font-medium text-slate-900">{reminder.title}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    {formatISTDateTime(reminder.remindAt)}
                    {reminder.taskId?.title ? ` · Task: ${reminder.taskId.title}` : ''}
                    {reminder.eventId?.title ? ` · Event: ${reminder.eventId.title}` : ''}
                  </p>
                </Link>
              ))}
            </div>
          </article>
        </div>
      </section>

      {!isBoss && <DashboardDailySummary onSaved={loadDashboard} />}

      {selectedReportRow?.report ? (
        <div className="ins-modal-overlay bg-slate-900/40">
          <div className="ins-modal-panel max-w-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Daily summary — {selectedReportRow.user?.name}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {selectedReportRow.report.reportDate} · updated {formatISTDateTime(selectedReportRow.report.updatedAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedReportRow(null)}
                aria-label="Close"
                className="text-slate-500 hover:text-slate-900"
              >
                <X size={18} />
              </button>
            </div>

            <dl className="mt-4 space-y-3 text-sm">
              {[
                ['Completed work', selectedReportRow.report.completedWork],
                ['Pending work', selectedReportRow.report.pendingWork],
                ['Blockers', selectedReportRow.report.blockers],
                ['Next working day plan', selectedReportRow.report.tomorrowPlan],
                ['Additional notes', selectedReportRow.report.additionalNotes],
              ]
                .filter(([, val]) => val)
                .map(([label, val]) => (
                  <div key={label} className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                    <dt className="text-xs font-medium text-slate-500">{label}</dt>
                    <dd className="mt-1 whitespace-pre-wrap text-slate-800">{val}</dd>
                  </div>
                ))}
            </dl>

            <div className="mt-5 space-y-2 border-t border-slate-100 pt-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Admin feedback</p>
              {(selectedReportRow.report.bossComments || []).length === 0 ? (
                <p className="text-sm text-slate-500">No feedback sent yet.</p>
              ) : (
                (selectedReportRow.report.bossComments || []).map((item) => (
                  <div key={item._id} className="rounded-lg border border-slate-100 p-3">
                    <p className="text-sm text-slate-700">{item.comment}</p>
                    <p className="mt-1 text-xs text-slate-500">
                      {item.userId?.name || 'Admin'} · {formatISTDateTime(item.createdAt)}
                    </p>
                  </div>
                ))
              )}

              <form onSubmit={handleSendFeedback} className="mt-3 space-y-2">
                <textarea
                  value={feedbackDraft}
                  onChange={(event) => setFeedbackDraft(event.target.value)}
                  rows={2}
                  required
                  placeholder="Write feedback or instructions for the Business Head"
                  className="ins-field min-h-[4rem] resize-y text-sm"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedReportRow(null)}
                    className="rounded-md border border-slate-200 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
                  >
                    Close
                  </button>
                  <button
                    type="submit"
                    disabled={sendingFeedback}
                    className="rounded-md bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
                  >
                    {sendingFeedback ? 'Sending…' : 'Send feedback'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};

export default DashboardPage;
