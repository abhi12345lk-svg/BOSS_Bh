import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { UserPlus, X } from 'lucide-react';
import api from '../api/axios';
import { emitSync, useLiveSync } from '../hooks/useLiveSync';
import DashboardDailySummary from '../components/DashboardDailySummary';
import { useAuth } from '../context/AuthContext';
import { formatISTDateTime, formatISTTime, toISTDateKey } from '../utils/dateUtils';
import { displayStatusClass, displayTaskStatus, priorityClass } from '../utils/taskUi';

const eventTypeLabel = (eventType) =>
  ({
    TASK: 'Task',
    MEETING: 'Meeting',
    CALL: 'Call',
    FOLLOW_UP: 'Follow up',
    PERSONAL: 'Personal',
  }[eventType] || eventType);

const DashboardPage = () => {
  const { user, isBoss } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedReportRow, setSelectedReportRow] = useState(null);
  const [feedbackDraft, setFeedbackDraft] = useState('');
  const [sendingFeedback, setSendingFeedback] = useState(false);

  const loadDashboard = async ({ silent = false } = {}) => {
    try {
      const response = await api.get('/dashboard');
      setData(response.data);
      setSelectedReportRow((current) => {
        if (!current?.user?.id) return current;
        const refreshedRow = (response.data.bossOverview?.employeeDaily || []).find(
          (row) => String(row.user?.id) === String(current.user.id)
        );
        return refreshedRow || current;
      });
    } catch (error) {
      if (!silent) {
        toast.error(error.response?.data?.message || 'Unable to load dashboard');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  useLiveSync(() => {
    loadDashboard({ silent: true });
  });

  const handleRequestAction = async (taskId, action) => {
    try {
      await api.patch(`/tasks/${taskId}/request-action`, { action });
      toast.success(action === 'ACCEPT' ? 'Request accepted' : 'Request rejected');
      emitSync();
      await loadDashboard({ silent: true });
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
      emitSync();
      await loadDashboard({ silent: true });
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
  const hasActionItems =
    pendingTaskRequests.length > 0 || pendingReviews.length > 0 || pendingRevisions.length > 0;
  const myStatus = data.myStatusCounts || {};

  return (
    <div className="space-y-5">
      <div className="page-card flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
            {isBoss ? 'Admin dashboard · IST' : 'Business Head dashboard · IST'}
          </p>
          <p className="mt-1 text-xl font-semibold tracking-tight text-slate-900">
            Welcome back, {user?.name}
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
          ) : (
            <Link
              to={`/schedule?date=${todayKey}`}
              className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Schedule
            </Link>
          )}
        </div>
      </div>

      {isBoss ? (
        <>
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Link to="/tasks?view=personal" className="page-card p-4 transition hover:border-slate-300">
              <p className="text-xs text-slate-500">My tasks today</p>
              <p className="mt-2 text-2xl font-semibold text-slate-900">{pendingToday.length}</p>
            </Link>
            <Link to="/tasks?view=assigned" className="page-card p-4 transition hover:border-slate-300">
              <p className="text-xs text-slate-500">BH active tasks</p>
              <p className="mt-2 text-2xl font-semibold text-blue-700">{data.pendingTasksCount}</p>
            </Link>
            <Link to="/tasks?view=awaiting_approval" className="page-card p-4 transition hover:border-slate-300">
              <p className="text-xs text-slate-500">Awaiting approval</p>
              <p className="mt-2 text-2xl font-semibold text-emerald-700">{pendingReviews.length}</p>
            </Link>
            <Link to="/tasks?view=overdue" className="page-card p-4 transition hover:border-slate-300">
              <p className="text-xs text-slate-500">BH overdue</p>
              <p className="mt-2 text-2xl font-semibold text-red-700">{data.overdueTasksCount ?? 0}</p>
            </Link>
          </section>

          <section className="grid gap-4 lg:grid-cols-2">
            <article className="page-card p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900">Needs your action</h2>
                <Link to="/tasks?view=requests" className="text-xs font-medium text-slate-600 underline">
                  Requests ({pendingTaskRequests.length})
                </Link>
              </div>

              {!hasActionItems ? (
                <p className="mt-4 rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">
                  All caught up — no approvals, revised deadlines, or BH requests pending.
                </p>
              ) : (
                <div className="mt-4 space-y-4">
                  {pendingTaskRequests.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-xs font-semibold uppercase tracking-wide text-amber-700">
                        Task requests from BH
                      </p>
                      {pendingTaskRequests.map((task) => (
                        <div key={task._id} className="space-y-2 rounded-lg border border-slate-100 p-3">
                          <div>
                            <Link to={`/tasks/${task._id}`} className="text-sm font-medium text-slate-900 hover:underline">
                              {task.title}
                            </Link>
                            <p className="mt-0.5 text-xs text-slate-500">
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
                  )}

                  {pendingReviews.length > 0 && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
                          Awaiting approval
                        </p>
                        {pendingReviews.length > 5 && (
                          <Link to="/tasks?view=awaiting_approval" className="text-xs text-slate-600 underline">
                            View all ({pendingReviews.length})
                          </Link>
                        )}
                      </div>
                      {pendingReviews.slice(0, 5).map((task) => (
                        <Link
                          key={task._id}
                          to={`/tasks/${task._id}`}
                          className="block rounded-lg border border-slate-100 p-3 hover:bg-slate-50"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="truncate text-sm font-medium text-slate-900">{task.title}</p>
                            <span className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] ${priorityClass(task.priority)}`}>
                              {task.priority}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {task.assignedTo?.name} · submitted {formatISTDateTime(task.completedAt)}
                          </p>
                        </Link>
                      ))}
                    </div>
                  )}

                  {pendingRevisions.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                        Revised deadline requests
                      </p>
                      {pendingRevisions.slice(0, 5).map((task) => (
                        <Link
                          key={task._id}
                          to={`/tasks/${task._id}`}
                          className="block rounded-lg border border-slate-100 p-3 hover:bg-slate-50"
                        >
                          <p className="text-sm font-medium text-slate-900">{task.title}</p>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {task.assignedTo?.name} · proposed {formatISTDateTime(task.revisedDueAt)}
                          </p>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </article>

            <article className="page-card space-y-4 p-5">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-slate-900">My day</h2>
                  <div className="flex items-center gap-3">
                    {pendingToday.length > 3 && (
                      <Link to="/tasks?view=personal" className="text-xs font-medium text-slate-600 underline">
                        My tasks ({pendingToday.length})
                      </Link>
                    )}
                    <Link to={`/schedule?date=${todayKey}`} className="text-xs font-medium text-slate-600 underline">
                      Schedule
                    </Link>
                  </div>
                </div>

                <div className="mt-3 space-y-2">
                  {pendingToday.length === 0 ? (
                    <p className="text-xs text-slate-500">No personal tasks lined up today.</p>
                  ) : (
                    pendingToday.slice(0, 3).map((task) => (
                      <Link
                        key={task._id}
                        to={`/tasks/${task._id}`}
                        className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 p-2.5 hover:bg-slate-50"
                      >
                        <span className="truncate text-sm font-medium text-slate-900">{task.title}</span>
                        <span className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-medium ${displayStatusClass(task)}`}>
                          {displayTaskStatus(task)}
                        </span>
                      </Link>
                    ))
                  )}
                </div>
              </div>

              <div className="border-t border-slate-100 pt-3">
                <p className="text-xs font-medium text-slate-500">
                  {todaySchedule.length > 0 ? 'Today’s schedule' : 'Next on schedule'}
                </p>
                {todaySchedule.length > 0 ? (
                  <div className="mt-2 space-y-2">
                    {todaySchedule.slice(0, 3).map((event) => (
                      <Link
                        key={event._id}
                        to={`/schedule?date=${todayKey}`}
                        className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 p-2.5 hover:bg-slate-50"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-slate-900">{event.title}</p>
                          <p className="text-xs text-slate-500">
                            {formatISTTime(event.startAt)} – {formatISTTime(event.endAt)}
                          </p>
                        </div>
                        <span className="shrink-0 rounded border border-slate-200 px-1.5 py-0.5 text-[10px] uppercase text-slate-600">
                          {eventTypeLabel(event.eventType)}
                        </span>
                      </Link>
                    ))}
                  </div>
                ) : nextEvent ? (
                  <Link
                    to={`/schedule?date=${toISTDateKey(nextEvent.startAt)}`}
                    className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-slate-100 p-2.5 hover:bg-slate-50"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">{nextEvent.title}</p>
                      <p className="text-xs text-slate-500">{formatISTDateTime(nextEvent.startAt)}</p>
                    </div>
                    <span className="shrink-0 rounded border border-slate-200 px-1.5 py-0.5 text-[10px] uppercase text-slate-600">
                      {eventTypeLabel(nextEvent.eventType)}
                    </span>
                  </Link>
                ) : (
                  <p className="mt-1.5 text-xs text-slate-500">No events scheduled.</p>
                )}
              </div>

              <div className="border-t border-slate-100 pt-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium text-slate-500">Upcoming reminders</p>
                  <Link to="/reminders?tab=reminders" className="text-xs text-slate-600 underline">
                    Manage
                  </Link>
                </div>
                {upcomingReminders.length === 0 ? (
                  <p className="mt-1.5 text-xs text-slate-500">No upcoming reminders.</p>
                ) : (
                  <div className="mt-2 space-y-2">
                    {upcomingReminders.slice(0, 3).map((reminder) => (
                      <Link
                        key={reminder._id}
                        to="/reminders?tab=reminders"
                        className="block rounded-lg border border-slate-100 p-2.5 hover:bg-slate-50"
                      >
                        <p className="truncate text-sm font-medium text-slate-900">{reminder.title}</p>
                        <p className="text-xs text-slate-500">
                          {formatISTDateTime(reminder.remindAt)}
                          {reminder.taskId?.title ? ` · Task: ${reminder.taskId.title}` : ''}
                          {reminder.eventId?.title ? ` · Event: ${reminder.eventId.title}` : ''}
                        </p>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </article>
          </section>

          <article id="daily-submissions" className="page-card p-5">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Business Heads</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Daily summaries submitted today: {submittedDailyCount}/{bhRows.length}
                </p>
              </div>
              <Link to="/business-heads" className="text-xs font-medium text-slate-700 underline">
                Manage Business Heads
              </Link>
            </div>

            <div className="ins-table-scroll mt-4">
              <table className="min-w-[38rem] w-full text-left text-sm">
                <thead className="text-xs text-slate-500">
                  <tr>
                    <th className="pb-2 pr-3 font-medium">Name</th>
                    <th className="pb-2 pr-3 font-medium">Active</th>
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
                      <td className={`py-2.5 pr-3 font-medium ${row.overdueTasks > 0 ? 'text-red-700' : 'text-slate-600'}`}>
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
                          <Link
                            to={`/tasks?view=assigned&assignedTo=${row.user?.id}`}
                            className="text-xs font-medium text-slate-600 underline"
                          >
                            View tasks
                          </Link>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </article>
        </>
      ) : (
        <>
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Link to="/tasks?view=today" className="page-card p-4 transition hover:border-slate-300">
              <p className="text-xs text-slate-500">Due today</p>
              <p className="mt-2 text-2xl font-semibold text-slate-900">{pendingToday.length}</p>
            </Link>
            <Link to="/tasks?view=my" className="page-card p-4 transition hover:border-slate-300">
              <p className="text-xs text-slate-500">Open tasks</p>
              <p className="mt-2 text-2xl font-semibold text-blue-700">{data.pendingTasksCount}</p>
              <p className="mt-1 text-[11px] text-slate-500">
                {myStatus.PENDING ?? 0} pending · {myStatus.IN_PROGRESS ?? 0} active · {myStatus.DELAYED ?? 0} delayed
              </p>
            </Link>
            <Link to="/tasks?view=overdue" className="page-card p-4 transition hover:border-slate-300">
              <p className="text-xs text-slate-500">Overdue</p>
              <p className="mt-2 text-2xl font-semibold text-red-700">{data.overdueTasksCount ?? 0}</p>
            </Link>
            <Link to="/tasks?view=awaiting_approval" className="page-card p-4 transition hover:border-slate-300">
              <p className="text-xs text-slate-500">Awaiting approval</p>
              <p className="mt-2 text-2xl font-semibold text-emerald-700">{data.awaitingApprovalCount ?? 0}</p>
              <p className="mt-1 text-[11px] text-slate-500">
                {data.completedTasksCount ?? 0} completed &amp; approved
              </p>
            </Link>
          </section>

          <section className="grid gap-4 lg:grid-cols-2">
            <article className="page-card p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900">My tasks today</h2>
                <div className="flex items-center gap-3">
                  <Link to="/tasks?view=my" className="text-xs font-medium text-slate-600 underline">
                    All tasks
                  </Link>
                  <Link to="/tasks?view=sent_requests" className="text-xs font-medium text-slate-600 underline">
                    Sent requests
                  </Link>
                </div>
              </div>
              <div className="mt-3 space-y-2.5">
                {pendingToday.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">
                    No tasks due today.
                  </p>
                ) : (
                  pendingToday.slice(0, 6).map((task) => (
                    <Link
                      key={task._id}
                      to={`/tasks/${task._id}`}
                      className="block rounded-lg border border-slate-100 p-3 hover:bg-slate-50"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-sm font-medium text-slate-900">{task.title}</p>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <span className={`rounded border px-1.5 py-0.5 text-[10px] ${priorityClass(task.priority)}`}>
                            {task.priority}
                          </span>
                          <span className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${displayStatusClass(task)}`}>
                            {displayTaskStatus(task)}
                          </span>
                        </div>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        {task.dueAt ? `Due ${formatISTDateTime(task.dueAt)}` : 'No due date'}
                      </p>
                    </Link>
                  ))
                )}
              </div>
            </article>

            <article className="page-card space-y-4 p-5">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-slate-900">
                    {todaySchedule.length > 0 ? 'Today’s schedule' : 'Next on schedule'}
                  </h2>
                  <Link to={`/schedule?date=${todayKey}`} className="text-xs font-medium text-slate-600 underline">
                    Open calendar
                  </Link>
                </div>
                {todaySchedule.length > 0 ? (
                  <div className="mt-2.5 space-y-2">
                    {todaySchedule.slice(0, 3).map((event) => (
                      <Link
                        key={event._id}
                        to={`/schedule?date=${todayKey}`}
                        className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 p-2.5 hover:bg-slate-50"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-slate-900">{event.title}</p>
                          <p className="text-xs text-slate-500">
                            {formatISTTime(event.startAt)} – {formatISTTime(event.endAt)}
                          </p>
                        </div>
                        <span className="shrink-0 rounded border border-slate-200 px-1.5 py-0.5 text-[10px] uppercase text-slate-600">
                          {eventTypeLabel(event.eventType)}
                        </span>
                      </Link>
                    ))}
                  </div>
                ) : nextEvent ? (
                  <Link
                    to={`/schedule?date=${toISTDateKey(nextEvent.startAt)}`}
                    className="mt-2.5 flex items-center justify-between gap-2 rounded-lg border border-slate-100 p-2.5 hover:bg-slate-50"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">{nextEvent.title}</p>
                      <p className="text-xs text-slate-500">{formatISTDateTime(nextEvent.startAt)}</p>
                    </div>
                    <span className="shrink-0 rounded border border-slate-200 px-1.5 py-0.5 text-[10px] uppercase text-slate-600">
                      {eventTypeLabel(nextEvent.eventType)}
                    </span>
                  </Link>
                ) : (
                  <p className="mt-2 text-xs text-slate-500">No events scheduled.</p>
                )}
              </div>

              <div className="border-t border-slate-100 pt-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium text-slate-500">Upcoming reminders</p>
                  <Link to="/reminders?tab=reminders" className="text-xs text-slate-600 underline">
                    Manage
                  </Link>
                </div>
                {upcomingReminders.length === 0 ? (
                  <p className="mt-1.5 text-xs text-slate-500">No upcoming reminders.</p>
                ) : (
                  <div className="mt-2 space-y-2">
                    {upcomingReminders.slice(0, 3).map((reminder) => (
                      <Link
                        key={reminder._id}
                        to="/reminders?tab=reminders"
                        className="block rounded-lg border border-slate-100 p-2.5 hover:bg-slate-50"
                      >
                        <p className="truncate text-sm font-medium text-slate-900">{reminder.title}</p>
                        <p className="text-xs text-slate-500">
                          {formatISTDateTime(reminder.remindAt)}
                          {reminder.taskId?.title ? ` · Task: ${reminder.taskId.title}` : ''}
                          {reminder.eventId?.title ? ` · Event: ${reminder.eventId.title}` : ''}
                        </p>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </article>
          </section>

          <DashboardDailySummary onSaved={loadDashboard} />
        </>
      )}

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
