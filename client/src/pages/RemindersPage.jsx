import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { X } from 'lucide-react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { formatISTDateTime, istLocalToIso, toISTDateKey } from '../utils/dateUtils';
import { roleLabel, userIdOf } from '../utils/taskUi';

const emptyForm = {
  title: '',
  userId: '',
  linkType: 'none',
  taskId: '',
  eventId: '',
  reminderPreset: 'custom',
  customRemindAt: '',
};

const RemindersPage = () => {
  const { user, isBoss } = useAuth();
  const [tab, setTab] = useState('notifications');
  const [notifications, setNotifications] = useState([]);
  const [reminders, setReminders] = useState([]);
  const [users, setUsers] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);

  const unreadCount = useMemo(
    () => notifications.filter((item) => !item.isRead).length,
    [notifications]
  );

  const upcomingReminders = useMemo(
    () => reminders.filter((item) => !item.isSent),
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
    const [userRes, taskRes, scheduleRes] = await Promise.all([
      isBoss ? api.get('/users') : Promise.resolve({ data: { users: [] } }),
      api.get('/tasks', { params: { view: 'my' } }),
      api.get('/schedule', { params: { date: toISTDateKey(), view: 'own' } }),
    ]);
    setUsers(userRes.data.users || []);
    setTasks(taskRes.data.tasks || []);
    setEvents(scheduleRes.data.events || []);
  };

  useEffect(() => {
    const load = async () => {
      try {
        await loadCore();
      } catch (error) {
        toast.error(error.response?.data?.message || 'Unable to load reminders');
      } finally {
        setLoading(false);
      }
    };

    load();
  }, []);

  const openModal = async () => {
    setForm({ ...emptyForm, userId: userIdOf(user) });
    setModalOpen(true);
    try {
      await loadReferenceData();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to load form data');
    }
  };

  const handleCreate = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      const payload = {
        title: form.title,
        userId: isBoss ? form.userId : userIdOf(user),
        taskId: form.linkType === 'task' ? form.taskId || null : null,
        eventId: form.linkType === 'event' ? form.eventId || null : null,
      };

      if (form.reminderPreset === 'custom') {
        payload.remindAt = istLocalToIso(form.customRemindAt);
      } else {
        payload.reminderPreset = form.reminderPreset;
      }

      await api.post('/reminders', payload);
      toast.success('Reminder created');
      setModalOpen(false);
      await loadCore();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to create reminder');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    try {
      await api.delete(`/reminders/${id}`);
      toast.success('Reminder deleted');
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
      window.dispatchEvent(new Event('workdesk:notifications'));
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to mark notification as read');
    }
  };

  const markAllRead = async () => {
    try {
      await api.patch('/notifications/read-all');
      setNotifications((current) => current.map((item) => ({ ...item, isRead: true })));
      window.dispatchEvent(new Event('workdesk:notifications'));
      toast.success('All notifications marked as read');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to mark notifications as read');
    }
  };

  if (loading) return <p className="text-sm text-slate-500">Loading reminders…</p>;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">Reminders & Notifications</h1>
          <p className="mt-1 text-sm text-slate-500">Times are shown in IST.</p>
        </div>
        {tab === 'reminders' ? (
          <button
            type="button"
            onClick={openModal}
            className="ins-touch-btn w-full rounded-lg bg-slate-900 px-3 py-2.5 text-sm font-medium text-white hover:bg-slate-800 sm:w-auto"
          >
            Add custom reminder
          </button>
        ) : (
          <button
            type="button"
            onClick={markAllRead}
            className="rounded-md border border-slate-200 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
          >
            Mark all read
          </button>
        )}
      </div>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setTab('notifications')}
          className={`rounded-md px-3 py-1.5 text-sm ${
            tab === 'notifications' ? 'bg-slate-900 text-white' : 'border border-slate-200 text-slate-600'
          }`}
        >
          Notifications
          {unreadCount > 0 ? <span className="ml-2 inline-block h-2 w-2 rounded-full bg-red-500" /> : null}
        </button>
        <button
          type="button"
          onClick={() => setTab('reminders')}
          className={`rounded-md px-3 py-1.5 text-sm ${
            tab === 'reminders' ? 'bg-slate-900 text-white' : 'border border-slate-200 text-slate-600'
          }`}
        >
          Upcoming Reminders
        </button>
      </div>

      {tab === 'notifications' ? (
        <div className="space-y-3">
          {notifications.length === 0 ? (
            <p className="rounded-lg border border-slate-200 bg-white px-4 py-8 text-center text-sm text-slate-500">
              No notifications yet.
            </p>
          ) : (
            notifications.map((item) => (
              <div
                key={item._id}
                className={`rounded-lg border bg-white p-4 ${
                  item.isRead ? 'border-slate-200' : 'border-slate-300'
                }`}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      {!item.isRead ? <span className="h-2 w-2 rounded-full bg-red-500" /> : null}
                      <p className="text-sm font-medium text-slate-900">{item.title}</p>
                    </div>
                    <p className="mt-1 text-sm text-slate-600">{item.message}</p>
                    <p className="mt-2 text-xs text-slate-400">{formatISTDateTime(item.createdAt)}</p>
                  </div>
                  {!item.isRead ? (
                    <button
                      type="button"
                      onClick={() => markRead(item._id)}
                      className="rounded-md border border-slate-200 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50"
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
          {upcomingReminders.length === 0 ? (
            <p className="rounded-lg border border-slate-200 bg-white px-4 py-8 text-center text-sm text-slate-500">
              No upcoming reminders.
            </p>
          ) : (
            upcomingReminders.map((item) => (
              <div key={item._id} className="rounded-lg border border-slate-200 bg-white p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <p className="text-sm font-medium text-slate-900">{item.title}</p>
                    <p className="mt-1 text-sm text-slate-600">{formatISTDateTime(item.remindAt)}</p>
                    <p className="mt-1 text-xs text-slate-400">
                      {item.userId?.name || 'You'}
                      {item.taskId?.title ? ` · Task: ${item.taskId.title}` : ''}
                      {item.eventId?.title ? ` · Event: ${item.eventId.title}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDelete(item._id)}
                    className="rounded-md border border-slate-200 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {modalOpen ? (
        <div className="ins-modal-overlay bg-slate-900/40">
          <div className="ins-modal-panel max-w-lg">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">Add custom reminder</h2>
              <button type="button" onClick={() => setModalOpen(false)} aria-label="Close">
                <X size={18} className="text-slate-500" />
              </button>
            </div>
            <form className="space-y-3" onSubmit={handleCreate}>
              <label className="block text-sm text-slate-700">
                Title
                <input
                  required
                  value={form.title}
                  onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))}
                  className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                />
              </label>
              {isBoss ? (
                <label className="block text-sm text-slate-700">
                  For
                  <select
                    value={form.userId}
                    onChange={(event) => setForm((current) => ({ ...current, userId: event.target.value }))}
                    className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                  >
                    {users.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name} · {roleLabel(item.role)}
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
                      reminderPreset: event.target.value === 'none' ? 'custom' : current.reminderPreset,
                    }))
                  }
                  className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                >
                  <option value="none">No linked item</option>
                  <option value="task">Task</option>
                  <option value="event">Today’s event</option>
                </select>
              </label>
              {form.linkType === 'task' ? (
                <label className="block text-sm text-slate-700">
                  Task
                  <select
                    required
                    value={form.taskId}
                    onChange={(event) => setForm((current) => ({ ...current, taskId: event.target.value }))}
                    className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                  >
                    <option value="">Select a task</option>
                    {tasks.map((task) => (
                      <option key={task._id} value={task._id}>
                        {task.title}
                      </option>
                    ))}
                  </select>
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
                    <option value="">Select an event</option>
                    {events.map((item) => (
                      <option key={item._id} value={item._id}>
                        {item.title}
                      </option>
                    ))}
                  </select>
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
                      <option value="5m">5 minutes before</option>
                      <option value="15m">15 minutes before</option>
                      <option value="30m">30 minutes before</option>
                      <option value="1h">1 hour before</option>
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
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-md border border-slate-200 px-3 py-2 text-sm text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-md bg-slate-900 px-3 py-2 text-sm font-medium text-white disabled:opacity-60"
                >
                  {saving ? 'Saving…' : 'Save reminder'}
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
