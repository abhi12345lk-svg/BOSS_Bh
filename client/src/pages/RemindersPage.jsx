import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Pencil, Trash2, X } from 'lucide-react';
import api from '../api/axios';
import { emitSync, useLiveSync } from '../hooks/useLiveSync';
import { useAuth } from '../context/AuthContext';
import { formatISTDateTime, isoToIstLocal, istLocalToIso, toISTDateKey } from '../utils/dateUtils';
import { roleLabel, userIdOf } from '../utils/taskUi';

const PRESET_MS = {
  '5m': 5 * 60 * 1000,
  '15m': 15 * 60 * 1000,
  '30m': 30 * 60 * 1000,
  '1h': 60 * 60 * 1000,
};

const emptyForm = {
  title: '',
  userId: '',
  linkType: 'none',
  taskId: '',
  eventId: '',
  reminderPreset: 'custom',
  customRemindAt: '',
};

const notificationCategory = (type = '') => {
  if (type.startsWith('DAILY_REPORT') || type === 'REPORT_COMMENT') return 'daily';
  if (type === 'REMINDER' || type === 'MEETING_REMINDER' || type === 'SCHEDULE_REMINDER' || type === 'SCHEDULE_UPDATED') {
    return 'reminder';
  }
  return 'task';
};

const notificationCategoryLabel = (type = '') => {
  if (type === 'SCHEDULE_UPDATED') return 'Schedule';
  return (
    {
      daily: 'Daily summary',
      reminder: 'Reminder',
      task: 'Task',
    }[notificationCategory(type)] || 'Alert'
  );
};

const defaultFutureLocal = () => {
  const date = new Date(Date.now() + 60 * 60 * 1000);
  date.setSeconds(0, 0);
  return isoToIstLocal(date.toISOString());
};

const RemindersPage = () => {
  const { user, isBoss } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab');
  const paramTaskId = searchParams.get('taskId');
  const paramEventId = searchParams.get('eventId');
  const tab = rawTab === 'reminders' ? 'reminders' : 'notifications';

  const [notifications, setNotifications] = useState([]);
  const [reminders, setReminders] = useState([]);
  const [users, setUsers] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);

  const [notifFilter, setNotifFilter] = useState('all');
  const [reminderFilter, setReminderFilter] = useState('upcoming');
  const [ownerFilter, setOwnerFilter] = useState('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingReminder, setEditingReminder] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);

  const currentUserId = userIdOf(user);

  const setTab = (nextTab) => {
    setSearchParams(nextTab === 'notifications' ? {} : { tab: nextTab }, { replace: true });
  };

  const unreadCount = useMemo(
    () => notifications.filter((item) => !item.isRead).length,
    [notifications]
  );

  const filteredNotifications = useMemo(() => {
    return notifications.filter((item) => {
      if (notifFilter === 'unread') return !item.isRead;
      if (notifFilter === 'task') return notificationCategory(item.type) === 'task';
      if (notifFilter === 'reminder') return notificationCategory(item.type) === 'reminder';
      if (notifFilter === 'daily') return notificationCategory(item.type) === 'daily';
      return true;
    });
  }, [notifications, notifFilter]);

  const filteredReminders = useMemo(() => {
    return reminders.filter((item) => {
      if (reminderFilter === 'upcoming' && item.isSent) return false;
      if (reminderFilter === 'sent' && !item.isSent) return false;
      if (isBoss && ownerFilter !== 'all' && userIdOf(item.userId) !== ownerFilter) return false;
      return true;
    });
  }, [reminders, reminderFilter, ownerFilter, isBoss]);

  const upcomingCount = useMemo(
    () => reminders.filter((item) => !item.isSent).length,
    [reminders]
  );

  const loadCore = async () => {
    const [notificationRes, reminderRes] = await Promise.all([
      api.get('/notifications'),
      api.get('/reminders'),
    ]);
    setNotifications(notificationRes.data.notifications || []);
    setReminders(reminderRes.data.reminders || []);
  };

  const loadReferenceData = async () => {
    const [userRes, taskRes, ownEventsRes, sharedEventsRes] = await Promise.all([
      isBoss ? api.get('/users') : Promise.resolve({ data: { users: [] } }),
      api.get('/tasks', { params: { view: isBoss ? 'active' : 'my' } }),
      api.get('/schedule', { params: { upcoming: 'true', view: 'own' } }),
      isBoss
        ? api.get('/schedule', { params: { upcoming: 'true', view: 'other' } })
        : Promise.resolve({ data: { events: [] } }),
    ]);

    const activeTasks = (taskRes.data.tasks || []).filter(
      (task) => !['COMPLETED', 'REVIEWED', 'CANCELLED'].includes(task.status)
    );
    const eventMap = new Map();
    [...(ownEventsRes.data.events || []), ...(sharedEventsRes.data.events || [])].forEach((ev) => {
      if (ev?._id && !eventMap.has(String(ev._id))) {
        eventMap.set(String(ev._id), ev);
      }
    });
    const mergedEvents = [...eventMap.values()];

    setUsers(userRes.data.users || []);
    setTasks(activeTasks);
    setEvents(mergedEvents);
    return { activeTasks, mergedEvents };
  };

  useEffect(() => {
    const load = async () => {
      try {
        await loadCore();
        if (isBoss) {
          const userRes = await api.get('/users');
          setUsers(userRes.data.users || []);
        }
      } catch (error) {
        toast.error(error.response?.data?.message || 'Unable to load reminders');
      } finally {
        setLoading(false);
      }
    };

    load();
  }, [isBoss]);

  useEffect(() => {
    if (!paramTaskId || loading) return;
    setEditingReminder(null);
    setModalOpen(true);
    loadReferenceData()
      .then(({ activeTasks }) => {
        const picked = (activeTasks || []).find((item) => item._id === paramTaskId);
        setForm({
          ...emptyForm,
          title: picked ? `Follow up: ${picked.title}` : '',
          userId: currentUserId,
          linkType: 'task',
          taskId: paramTaskId,
          reminderPreset: 'custom',
          customRemindAt: defaultFutureLocal(),
        });
      })
      .catch(() => {});
    setSearchParams({ tab: 'reminders' }, { replace: true });
  }, [paramTaskId, loading]);

  useEffect(() => {
    if (!paramEventId || loading) return;
    setEditingReminder(null);
    setModalOpen(true);
    loadReferenceData()
      .then(({ mergedEvents }) => {
        const picked = (mergedEvents || []).find((item) => item._id === paramEventId);
        const canPreset15m =
          picked?.startAt && new Date(picked.startAt).getTime() - 15 * 60 * 1000 > Date.now();
        setForm({
          ...emptyForm,
          title: picked ? `Reminder: ${picked.title}` : '',
          userId: currentUserId,
          linkType: 'event',
          eventId: paramEventId,
          reminderPreset: canPreset15m ? '15m' : 'custom',
          customRemindAt: defaultFutureLocal(),
        });
      })
      .catch(() => {});
    setSearchParams({ tab: 'reminders' }, { replace: true });
  }, [paramEventId, loading]);

  useLiveSync(() => {
    loadCore().catch(() => {});
    if (isBoss) {
      api
        .get('/users')
        .then((res) => setUsers(res.data.users || []))
        .catch(() => {});
    }
  });

  const openCreateModal = async () => {
    setEditingReminder(null);
    setForm({
      ...emptyForm,
      userId: currentUserId,
      customRemindAt: defaultFutureLocal(),
    });
    setModalOpen(true);
    try {
      await loadReferenceData();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to load form data');
    }
  };

  const openEditModal = async (reminder) => {
    setEditingReminder(reminder);
    const linkType = reminder.taskId ? 'task' : reminder.eventId ? 'event' : 'none';
    setForm({
      title: reminder.title || '',
      userId: userIdOf(reminder.userId) || currentUserId,
      linkType,
      taskId: reminder.taskId?._id || reminder.taskId || '',
      eventId: reminder.eventId?._id || reminder.eventId || '',
      reminderPreset: 'custom',
      customRemindAt: isoToIstLocal(reminder.remindAt) || defaultFutureLocal(),
    });
    setModalOpen(true);
    try {
      await loadReferenceData();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to load form data');
    }
  };

  const availableTasks = useMemo(() => {
    if (!isBoss || !form.userId || form.userId === currentUserId) return tasks;
    return tasks.filter((task) => userIdOf(task.assignedTo) === form.userId);
  }, [tasks, isBoss, form.userId, currentUserId]);

  const selectedTask = useMemo(
    () => availableTasks.find((task) => task._id === form.taskId) || null,
    [availableTasks, form.taskId]
  );

  const selectedEvent = useMemo(
    () => events.find((item) => item._id === form.eventId) || null,
    [events, form.eventId]
  );

  const availableEvents = useMemo(() => {
    if (!isBoss || !form.userId) return events;
    return events.filter(
      (item) =>
        userIdOf(item.userId) === form.userId ||
        (item.participants || []).some((p) => userIdOf(p) === form.userId)
    );
  }, [events, isBoss, form.userId]);

  const canUseRelativePreset = useMemo(() => {
    if (form.linkType === 'task') {
      return Boolean(selectedTask?.dueAt || selectedTask?.startAt);
    }
    if (form.linkType === 'event') {
      return Boolean(selectedEvent?.startAt);
    }
    return false;
  }, [form.linkType, selectedTask, selectedEvent]);

  const computedPreviewIso = useMemo(() => {
    if (form.reminderPreset === 'custom') {
      return istLocalToIso(form.customRemindAt);
    }
    const offset = PRESET_MS[form.reminderPreset];
    if (!offset) return null;
    const anchor =
      form.linkType === 'task'
        ? selectedTask?.dueAt || selectedTask?.startAt
        : form.linkType === 'event'
          ? selectedEvent?.startAt
          : null;
    if (!anchor) return null;
    return new Date(new Date(anchor).getTime() - offset).toISOString();
  }, [form.reminderPreset, form.customRemindAt, form.linkType, selectedTask, selectedEvent]);

  const handleSave = async (event) => {
    event.preventDefault();

    if (!computedPreviewIso) {
      toast.error('Select a valid reminder date and time');
      return;
    }

    if (new Date(computedPreviewIso) <= new Date()) {
      toast.error('Reminder time must be in the future (IST)');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        title: form.title.trim(),
        userId: isBoss ? form.userId : currentUserId,
        taskId: form.linkType === 'task' ? form.taskId || null : null,
        eventId: form.linkType === 'event' ? form.eventId || null : null,
      };

      if (form.reminderPreset === 'custom') {
        payload.remindAt = istLocalToIso(form.customRemindAt);
      } else {
        payload.reminderPreset = form.reminderPreset;
      }

      if (editingReminder?._id) {
        await api.put(`/reminders/${editingReminder._id}`, payload);
        toast.success('Reminder updated');
      } else {
        await api.post('/reminders', payload);
        toast.success('Reminder created');
      }
      setModalOpen(false);
      setEditingReminder(null);
      emitSync();
      await loadCore();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to save reminder');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (reminder) => {
    if (!window.confirm(`Delete reminder "${reminder.title}"?`)) return;
    try {
      await api.delete(`/reminders/${reminder._id}`);
      toast.success('Reminder deleted');
      emitSync();
      await loadCore();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to delete reminder');
    }
  };

  const markRead = async (id) => {
    try {
      await api.patch(`/notifications/${id}/read`);
      setNotifications((current) =>
        current.map((item) => (item._id === id ? { ...item, isRead: true } : item))
      );
      emitSync();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to mark notification as read');
    }
  };

  const markAllRead = async () => {
    if (unreadCount === 0) return;
    try {
      await api.patch('/notifications/read-all');
      setNotifications((current) => current.map((item) => ({ ...item, isRead: true })));
      emitSync();
      toast.success('All notifications marked as read');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to mark notifications as read');
    }
  };

  if (loading) return <p className="text-sm text-slate-500">Loading reminders…</p>;

  const nowMs = Date.now();

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">Reminders & Notifications</h1>
          <p className="mt-1 text-sm text-slate-500">
            Track live alerts and schedule custom reminders in IST.
          </p>
        </div>
        {tab === 'reminders' ? (
          <button
            type="button"
            onClick={openCreateModal}
            className="ins-touch-btn w-full rounded-lg bg-slate-900 px-3.5 py-2.5 text-sm font-medium text-white hover:bg-slate-800 sm:w-auto"
          >
            Add reminder
          </button>
        ) : (
          <button
            type="button"
            onClick={markAllRead}
            disabled={unreadCount === 0}
            className="rounded-md border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {unreadCount > 0 ? `Mark all read (${unreadCount})` : 'All caught up'}
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setTab('notifications')}
          className={`rounded-md px-3 py-1.5 text-sm font-medium transition ${
            tab === 'notifications'
              ? 'bg-slate-900 text-white'
              : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
          }`}
        >
          Notifications
          {unreadCount > 0 ? (
            <span className="ml-2 inline-flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-semibold text-white">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          ) : null}
        </button>
        <button
          type="button"
          onClick={() => setTab('reminders')}
          className={`rounded-md px-3 py-1.5 text-sm font-medium transition ${
            tab === 'reminders'
              ? 'bg-slate-900 text-white'
              : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
          }`}
        >
          Reminders ({upcomingCount})
        </button>
      </div>

      {tab === 'notifications' ? (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {[
              ['all', 'All'],
              ['unread', 'Unread'],
              ['task', 'Tasks'],
              ['reminder', 'Reminders'],
              ['daily', 'Daily summary'],
            ].map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setNotifFilter(id)}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                  notifFilter === id
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {filteredNotifications.length === 0 ? (
            <p className="rounded-lg border border-slate-200 bg-white px-4 py-8 text-center text-sm text-slate-500">
              {notifFilter === 'all' ? 'No notifications yet.' : 'No notifications match this filter.'}
            </p>
          ) : (
            filteredNotifications.map((item) => (
              <div
                key={item._id}
                className={`rounded-lg border bg-white p-4 ${
                  item.isRead ? 'border-slate-200' : 'border-slate-400'
                }`}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      {!item.isRead ? <span className="h-2 w-2 rounded-full bg-red-500" /> : null}
                      <p className="text-sm font-medium text-slate-900">{item.title}</p>
                      <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium uppercase text-slate-600">
                        {notificationCategoryLabel(item.type)}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-slate-600">{item.message}</p>
                    <p className="mt-2 text-xs text-slate-400">{formatISTDateTime(item.createdAt)}</p>
                  </div>
                  {!item.isRead ? (
                    <button
                      type="button"
                      onClick={() => markRead(item._id)}
                      className="shrink-0 rounded-md border border-slate-200 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50"
                    >
                      Mark read
                    </button>
                  ) : null}
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              {[
                ['upcoming', 'Upcoming'],
                ['sent', 'Sent'],
                ['all', 'All'],
              ].map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setReminderFilter(id)}
                  className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                    reminderFilter === id
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {isBoss && users.length > 0 ? (
              <select
                aria-label="Filter reminders by owner"
                value={ownerFilter}
                onChange={(event) => setOwnerFilter(event.target.value)}
                className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:border-slate-900"
              >
                <option value="all">All users</option>
                {users.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.id === currentUserId ? 'My reminders' : `${item.name} (${roleLabel(item.role)})`}
                  </option>
                ))}
              </select>
            ) : null}
          </div>

          {filteredReminders.length === 0 ? (
            <p className="rounded-lg border border-slate-200 bg-white px-4 py-8 text-center text-sm text-slate-500">
              {reminderFilter === 'upcoming'
                ? 'No upcoming reminders.'
                : reminderFilter === 'sent'
                  ? 'No sent reminders yet.'
                  : 'No reminders found.'}
            </p>
          ) : (
            filteredReminders.map((item) => {
              const isDueNow = !item.isSent && new Date(item.remindAt).getTime() <= nowMs;
              const badgeClass = item.isSent
                ? 'border-slate-200 bg-slate-50 text-slate-600'
                : isDueNow
                  ? 'border-amber-200 bg-amber-50 text-amber-800'
                  : 'border-blue-200 bg-blue-50 text-blue-700';
              const badgeLabel = item.isSent ? 'Sent' : isDueNow ? 'Due now' : 'Scheduled';
              const isMine = userIdOf(item.userId) === currentUserId;

              return (
                <div key={item._id} className="rounded-lg border border-slate-200 bg-white p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-medium text-slate-900">{item.title}</p>
                        <span className={`rounded border px-1.5 py-0.5 text-[10px] font-medium uppercase ${badgeClass}`}>
                          {badgeLabel}
                        </span>
                      </div>
                      <p className="text-sm text-slate-600">{formatISTDateTime(item.remindAt)} IST</p>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span>{isMine ? 'You' : `${item.userId?.name || 'User'} (${roleLabel(item.userId?.role)})`}</span>
                        {item.taskId?._id ? (
                          <Link to={`/tasks/${item.taskId._id}`} className="underline hover:text-slate-800">
                            Task: {item.taskId.title}
                          </Link>
                        ) : null}
                        {item.eventId?._id ? (
                          <Link
                            to={`/schedule?date=${toISTDateKey(item.eventId.startAt)}`}
                            className="underline hover:text-slate-800"
                          >
                            Event: {item.eventId.title}
                          </Link>
                        ) : null}
                      </div>
                    </div>
                    <div className="flex shrink-0 gap-2">
                      <button
                        type="button"
                        onClick={() => openEditModal(item)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Pencil size={12} />
                        {item.isSent ? 'Reschedule' : 'Edit'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(item)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
                      >
                        <Trash2 size={12} />
                        Delete
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {modalOpen ? (
        <div className="ins-modal-overlay bg-slate-900/40">
          <div className="ins-modal-panel max-w-lg">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                {editingReminder ? 'Edit reminder' : 'Add reminder'}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setModalOpen(false);
                  setEditingReminder(null);
                }}
                aria-label="Close"
              >
                <X size={18} className="text-slate-500" />
              </button>
            </div>
            <form className="space-y-3" onSubmit={handleSave}>
              <label className="block text-sm text-slate-700">
                Title
                <input
                  required
                  value={form.title}
                  onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))}
                  className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                  placeholder="e.g. Follow up on client proposal"
                />
              </label>

              {isBoss ? (
                <label className="block text-sm text-slate-700">
                  For
                  <select
                    value={form.userId}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        userId: event.target.value,
                        taskId: current.linkType === 'task' ? '' : current.taskId,
                        eventId: current.linkType === 'event' ? '' : current.eventId,
                      }))
                    }
                    className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                  >
                    {users.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name} · {roleLabel(item.role)} ({item.email})
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}

              <label className="block text-sm text-slate-700">
                Link to
                <select
                  value={form.linkType}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      linkType: event.target.value,
                      taskId: '',
                      eventId: '',
                      reminderPreset: 'custom',
                    }))
                  }
                  className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                >
                  <option value="none">No linked item</option>
                  <option value="task">Active task</option>
                  <option value="event">Upcoming schedule event</option>
                </select>
              </label>

              {form.linkType === 'task' ? (
                <label className="block text-sm text-slate-700">
                  Task
                  <select
                    required
                    value={form.taskId}
                    onChange={(event) => {
                      const nextTaskId = event.target.value;
                      const picked = tasks.find((task) => task._id === nextTaskId);
                      const hasDate = Boolean(picked?.dueAt || picked?.startAt);
                      setForm((current) => ({
                        ...current,
                        taskId: nextTaskId,
                        reminderPreset: !hasDate ? 'custom' : current.reminderPreset,
                      }));
                    }}
                    className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                  >
                    <option value="">Select an active task</option>
                    {availableTasks.map((task) => {
                      const anchor = task.dueAt || task.startAt;
                      const ownerTag = isBoss && task.assignedTo?.name ? ` · ${task.assignedTo.name}` : '';
                      return (
                        <option key={task._id} value={task._id}>
                          {task.title}
                          {ownerTag} ({anchor ? `Due ${formatISTDateTime(anchor)}` : 'No date — use custom'})
                        </option>
                      );
                    })}
                  </select>
                  {availableTasks.length === 0 ? (
                    <span className="mt-1 block text-xs text-slate-400">
                      No active tasks available for the selected user.
                    </span>
                  ) : null}
                </label>
              ) : null}

              {form.linkType === 'event' ? (
                <label className="block text-sm text-slate-700">
                  Event
                  <select
                    required
                    value={form.eventId}
                    onChange={(event) => setForm((current) => ({ ...current, eventId: event.target.value }))}
                    className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                  >
                    <option value="">Select an upcoming event</option>
                    {availableEvents.map((item) => (
                      <option key={item._id} value={item._id}>
                        {item.title} ({formatISTDateTime(item.startAt)})
                      </option>
                    ))}
                  </select>
                  {availableEvents.length === 0 ? (
                    <span className="mt-1 block text-xs text-slate-400">
                      No upcoming events scheduled for the selected user.
                    </span>
                  ) : null}
                </label>
              ) : null}

              <label className="block text-sm text-slate-700">
                When
                <select
                  value={form.reminderPreset}
                  onChange={(event) => setForm((current) => ({ ...current, reminderPreset: event.target.value }))}
                  className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                >
                  <option value="custom">Custom date and time</option>
                  {form.linkType !== 'none' ? (
                    <>
                      <option value="5m" disabled={!canUseRelativePreset}>
                        5 minutes before
                      </option>
                      <option value="15m" disabled={!canUseRelativePreset}>
                        15 minutes before
                      </option>
                      <option value="30m" disabled={!canUseRelativePreset}>
                        30 minutes before
                      </option>
                      <option value="1h" disabled={!canUseRelativePreset}>
                        1 hour before
                      </option>
                    </>
                  ) : null}
                </select>
              </label>

              {form.reminderPreset === 'custom' ? (
                <label className="block text-sm text-slate-700">
                  Date and time (IST)
                  <input
                    required
                    type="datetime-local"
                    value={form.customRemindAt}
                    onChange={(event) => setForm((current) => ({ ...current, customRemindAt: event.target.value }))}
                    className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                  />
                </label>
              ) : null}

              {computedPreviewIso ? (
                <p
                  className={`text-xs ${
                    new Date(computedPreviewIso) <= new Date() ? 'text-red-600' : 'text-slate-500'
                  }`}
                >
                  {new Date(computedPreviewIso) <= new Date()
                    ? `Selected time (${formatISTDateTime(computedPreviewIso)} IST) is in the past.`
                    : `Will notify at ${formatISTDateTime(computedPreviewIso)} IST.`}
                </p>
              ) : null}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setModalOpen(false);
                    setEditingReminder(null);
                  }}
                  className="rounded-md border border-slate-200 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-md bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {saving ? 'Saving…' : editingReminder ? 'Save changes' : 'Save reminder'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
};

export default RemindersPage;
