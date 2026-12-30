import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  AlertTriangle,
  ArrowUpRight,
  Bell,
  CheckCheck,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import api from '../api/axios';
import { emitSync, useLiveSync } from '../hooks/useLiveSync';
import { useAuth } from '../context/AuthContext';
import { formatISTDateTime, isoToIstLocal, istLocalToIso, toISTDateKey } from '../utils/dateUtils';
import {
  AUDIO_STATE_EVENT,
  SOUND_EVENT,
  isAudioUnlocked,
  isNotificationSoundEnabled,
  playNotificationSound,
  setNotificationSoundEnabled,
  unlockNotificationAudio,
} from '../utils/notifySound';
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
  if (type === 'SCHEDULE_UPDATED') return 'schedule';
  if (type === 'REMINDER' || type === 'MEETING_REMINDER' || type === 'SCHEDULE_REMINDER') {
    return 'reminder';
  }
  if (type === 'ACCOUNT_WELCOME') return 'account';
  return 'task';
};

const notificationCategoryLabel = (type = '') =>
  ({
    daily: 'Daily report',
    schedule: 'Schedule',
    reminder: 'Reminder',
    account: 'Workspace',
    task: 'Task',
  }[notificationCategory(type)] || 'Alert');

const notificationBadgeClass = (type = '') =>
  ({
    daily:
      'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300',
    schedule:
      'border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-800/60 dark:bg-violet-950/50 dark:text-violet-300',
    reminder:
      'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800/60 dark:bg-amber-950/50 dark:text-amber-300',
    account:
      'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200',
    task:
      'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-800/60 dark:bg-blue-950/50 dark:text-blue-300',
  }[notificationCategory(type)] ||
    'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300');

const notificationTarget = (type = '') => {
  const cat = notificationCategory(type);
  if (type === 'MEETING_REMINDER' || cat === 'schedule') {
    return { kind: 'link', to: '/schedule', label: 'Open Schedule' };
  }
  if (cat === 'daily' || cat === 'account') {
    return { kind: 'link', to: '/dashboard', label: 'Open Dashboard' };
  }
  if (cat === 'reminder') {
    return { kind: 'tab', tab: 'reminders', label: 'View Reminders' };
  }
  return { kind: 'link', to: '/tasks', label: 'Open Tasks' };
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
  const [refreshing, setRefreshing] = useState(false);

  const [notifFilter, setNotifFilter] = useState('all');
  const [reminderFilter, setReminderFilter] = useState('upcoming');
  const [ownerFilter, setOwnerFilter] = useState('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingReminder, setEditingReminder] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(isNotificationSoundEnabled);
  const [audioUnlocked, setAudioUnlocked] = useState(isAudioUnlocked);

  const currentUserId = userIdOf(user);

  const setTab = (nextTab) => {
    setSearchParams(nextTab === 'notifications' ? {} : { tab: nextTab }, { replace: true });
  };

  useEffect(() => {
    const syncSound = (event) => {
      if (typeof event?.detail === 'boolean') {
        setSoundEnabled(event.detail);
      } else {
        setSoundEnabled(isNotificationSoundEnabled());
      }
    };
    const syncAudioState = (event) => {
      setAudioUnlocked(Boolean(event?.detail));
    };
    window.addEventListener(SOUND_EVENT, syncSound);
    window.addEventListener(AUDIO_STATE_EVENT, syncAudioState);
    return () => {
      window.removeEventListener(SOUND_EVENT, syncSound);
      window.removeEventListener(AUDIO_STATE_EVENT, syncAudioState);
    };
  }, []);

  const toggleSound = async () => {
    const next = setNotificationSoundEnabled(!soundEnabled);
    setSoundEnabled(next);
    if (next) {
      await unlockNotificationAudio();
      playNotificationSound({ force: true });
      toast.success('Notification sound on');
    } else {
      toast('Notification sound muted');
    }
  };

  const handleTestSound = async () => {
    await unlockNotificationAudio();
    const played = playNotificationSound({ force: true });
    if (played) {
      toast.success(
        soundEnabled
          ? 'Chime played — new alerts will ring automatically'
          : 'Test chime played (auto alerts are currently muted)'
      );
    } else {
      toast.error('Audio output unavailable in this browser');
    }
  };

  useEffect(() => {
    if (!modalOpen && !deleteTarget) return undefined;
    const onKeyDown = (keyEvent) => {
      if (keyEvent.key === 'Escape') {
        if (deleteTarget && !deleting) setDeleteTarget(null);
        else if (modalOpen && !saving) {
          setModalOpen(false);
          setEditingReminder(null);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen, deleteTarget, deleting, saving]);

  const unreadCount = useMemo(
    () => notifications.filter((item) => !item.isRead).length,
    [notifications]
  );

  const readCount = useMemo(
    () => notifications.filter((item) => item.isRead).length,
    [notifications]
  );

  const notifCounts = useMemo(() => {
    const counts = { all: notifications.length, unread: 0, task: 0, schedule: 0, reminder: 0, daily: 0 };
    notifications.forEach((item) => {
      if (!item.isRead) counts.unread += 1;
      const cat = notificationCategory(item.type);
      if (counts[cat] !== undefined) counts[cat] += 1;
    });
    return counts;
  }, [notifications]);

  const filteredNotifications = useMemo(() => {
    return notifications.filter((item) => {
      if (notifFilter === 'unread') return !item.isRead;
      if (['task', 'schedule', 'reminder', 'daily'].includes(notifFilter)) {
        return notificationCategory(item.type) === notifFilter;
      }
      return true;
    });
  }, [notifications, notifFilter]);

  const scopedReminders = useMemo(() => {
    if (!isBoss || ownerFilter === 'all') return reminders;
    return reminders.filter((item) => userIdOf(item.userId) === ownerFilter);
  }, [reminders, ownerFilter, isBoss]);

  const reminderCounts = useMemo(() => {
    let upcoming = 0;
    let sent = 0;
    scopedReminders.forEach((item) => {
      if (item.isSent) sent += 1;
      else upcoming += 1;
    });
    return { upcoming, sent, all: scopedReminders.length };
  }, [scopedReminders]);

  const filteredReminders = useMemo(() => {
    return scopedReminders.filter((item) => {
      if (reminderFilter === 'upcoming' && item.isSent) return false;
      if (reminderFilter === 'sent' && !item.isSent) return false;
      return true;
    });
  }, [scopedReminders, reminderFilter]);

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

  const refreshAll = async () => {
    setRefreshing(true);
    try {
      await loadCore();
      if (isBoss) {
        const userRes = await api.get('/users');
        setUsers(userRes.data.users || []);
      }
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to refresh reminders');
    } finally {
      setRefreshing(false);
    }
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
        const anchor = picked?.dueAt || picked?.startAt;
        const canPreset15m = anchor && new Date(anchor).getTime() - 15 * 60 * 1000 > Date.now();
        setForm({
          ...emptyForm,
          title: picked ? `Follow up: ${picked.title}` : '',
          userId:
            isBoss && picked?.assignedTo
              ? userIdOf(picked.assignedTo) || currentUserId
              : currentUserId,
          linkType: 'task',
          taskId: paramTaskId,
          reminderPreset: canPreset15m ? '15m' : 'custom',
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
      userId: isBoss && ownerFilter !== 'all' ? ownerFilter : currentUserId,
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
      customRemindAt:
        new Date(reminder.remindAt).getTime() > Date.now()
          ? isoToIstLocal(reminder.remindAt)
          : defaultFutureLocal(),
    });
    setModalOpen(true);
    try {
      await loadReferenceData();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to load form data');
    }
  };

  const availableTasks = useMemo(() => {
    const filtered =
      !isBoss || !form.userId || form.userId === currentUserId
        ? tasks
        : tasks.filter((task) => userIdOf(task.assignedTo) === form.userId);
    const editingLinkedTask = editingReminder?.taskId;
    if (
      editingLinkedTask?._id &&
      !filtered.some((task) => String(task._id) === String(editingLinkedTask._id))
    ) {
      return [editingLinkedTask, ...filtered];
    }
    return filtered;
  }, [tasks, isBoss, form.userId, currentUserId, editingReminder]);

  const availableEvents = useMemo(() => {
    const filtered =
      !isBoss || !form.userId
        ? events
        : events.filter(
            (item) =>
              userIdOf(item.userId) === form.userId ||
              (item.participants || []).some((p) => userIdOf(p) === form.userId)
          );
    const editingLinkedEvent = editingReminder?.eventId;
    if (
      editingLinkedEvent?._id &&
      !filtered.some((ev) => String(ev._id) === String(editingLinkedEvent._id))
    ) {
      return [editingLinkedEvent, ...filtered];
    }
    return filtered;
  }, [events, isBoss, form.userId, editingReminder]);

  const selectedTask = useMemo(
    () => availableTasks.find((task) => String(task._id) === String(form.taskId)) || null,
    [availableTasks, form.taskId]
  );

  const selectedEvent = useMemo(
    () => availableEvents.find((item) => String(item._id) === String(form.eventId)) || null,
    [availableEvents, form.eventId]
  );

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

    if (!form.title.trim()) {
      toast.error('Title is required');
      return;
    }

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

  const confirmDeleteReminder = async () => {
    if (!deleteTarget?._id) return;
    setDeleting(true);
    try {
      await api.delete(`/reminders/${deleteTarget._id}`);
      toast.success('Reminder deleted');
      setDeleteTarget(null);
      emitSync();
      await loadCore();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to delete reminder');
    } finally {
      setDeleting(false);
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

  const deleteNotification = async (id) => {
    try {
      await api.delete(`/notifications/${id}`);
      setNotifications((current) => current.filter((item) => item._id !== id));
      emitSync();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to delete notification');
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

  const clearRead = async () => {
    if (readCount === 0) return;
    try {
      const { data } = await api.delete('/notifications/clear-read');
      setNotifications((current) => current.filter((item) => !item.isRead));
      emitSync();
      toast.success(
        data?.deletedCount
          ? `Cleared ${data.deletedCount} read notification${data.deletedCount === 1 ? '' : 's'}`
          : 'Read notifications cleared'
      );
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to clear read notifications');
    }
  };

  if (loading) return <p className="text-sm text-slate-500 dark:text-slate-400">Loading reminders…</p>;

  const nowMs = Date.now();
  const minIstLocal = isoToIstLocal(new Date());

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Reminders &amp; Notifications
          </h1>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {isBoss
              ? 'Live alerts from Employees & tasks, plus custom reminders across your team (IST).'
              : 'Live alerts for your tasks, schedule, and daily report, plus custom reminders (IST).'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="hidden items-center gap-1.5 text-xs text-emerald-600 sm:inline-flex dark:text-emerald-400">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            Live synced
          </span>
          <button
            type="button"
            onClick={refreshAll}
            disabled={refreshing}
            aria-label="Refresh reminders"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <RefreshCw size={15} className={refreshing ? 'animate-spin' : ''} />
          </button>
          {tab === 'reminders' ? (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-slate-800 sm:text-sm"
            >
              <Plus size={15} />
              Add reminder
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={toggleSound}
                title={soundEnabled ? 'Mute incoming notification sound' : 'Turn on notification sound'}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition ${
                  soundEnabled
                    ? 'border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100/70 dark:border-blue-900/60 dark:bg-blue-950/50 dark:text-blue-300 dark:hover:bg-blue-950'
                    : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800'
                }`}
              >
                {soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
                {soundEnabled ? 'Sound On' : 'Muted'}
              </button>
              <button
                type="button"
                onClick={handleTestSound}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Test sound
              </button>
              {soundEnabled && !audioUnlocked ? (
                <button
                  type="button"
                  onClick={handleTestSound}
                  className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-xs font-medium text-amber-700 transition hover:bg-amber-100 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300"
                >
                  Tap to enable chime
                </button>
              ) : null}
              <button
                type="button"
                onClick={markAllRead}
                disabled={unreadCount === 0}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <CheckCheck size={14} />
                {unreadCount > 0 ? `Mark all read (${unreadCount})` : 'All caught up'}
              </button>
              {readCount > 0 ? (
                <button
                  type="button"
                  onClick={clearRead}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <Trash2 size={13} />
                  Clear read ({readCount})
                </button>
              ) : null}
            </>
          )}
        </div>
      </div>

      <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-slate-800 dark:bg-slate-900/70">
        <button
          type="button"
          onClick={() => setTab('notifications')}
          className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-medium transition sm:text-sm ${
            tab === 'notifications'
              ? 'bg-slate-900 text-white shadow-sm'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
          }`}
        >
          Notifications
          {unreadCount > 0 ? (
            <span className="inline-flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-semibold text-white">
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          ) : null}
        </button>
        <button
          type="button"
          onClick={() => setTab('reminders')}
          className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-medium transition sm:text-sm ${
            tab === 'reminders'
              ? 'bg-slate-900 text-white shadow-sm'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
          }`}
        >
          <Bell size={14} />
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
              ['schedule', 'Schedule'],
              ['reminder', 'Reminders'],
              ['daily', 'Daily report'],
            ].map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setNotifFilter(id)}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                  notifFilter === id
                    ? 'border-slate-900 bg-slate-900 text-white dark:border-blue-600 dark:bg-blue-600'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                {label}{' '}
                <span
                  className={
                    notifFilter === id ? 'text-slate-300 dark:text-blue-100' : 'text-slate-400'
                  }
                >
                  ({notifCounts[id] ?? 0})
                </span>
              </button>
            ))}
          </div>

          {filteredNotifications.length === 0 ? (
            <div className="page-card px-4 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
              {notifFilter === 'all' ? 'No notifications yet.' : 'No notifications match this filter.'}
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredNotifications.map((item) => {
                const target = notificationTarget(item.type);
                return (
                  <article
                    key={item._id}
                    className={`page-card p-4 transition ${
                      item.isRead
                        ? 'opacity-90'
                        : 'border-l-4 border-l-blue-600 dark:border-l-blue-400'
                    }`}
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          {!item.isRead ? (
                            <span className="h-2 w-2 shrink-0 rounded-full bg-blue-600 dark:bg-blue-400" />
                          ) : null}
                          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {item.title}
                          </p>
                          <span
                            className={`rounded-md border px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide ${notificationBadgeClass(
                              item.type
                            )}`}
                          >
                            {notificationCategoryLabel(item.type)}
                          </span>
                        </div>
                        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                          {item.message}
                        </p>
                        <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-400 dark:text-slate-500">
                          <span>{formatISTDateTime(item.createdAt)} IST</span>
                          {target.kind === 'link' ? (
                            <Link
                              to={target.to}
                              onClick={() => {
                                if (!item.isRead) markRead(item._id);
                              }}
                              className="inline-flex items-center gap-0.5 font-medium text-blue-600 hover:underline dark:text-blue-400"
                            >
                              {target.label}
                              <ArrowUpRight size={12} />
                            </Link>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                if (!item.isRead) markRead(item._id);
                                setTab(target.tab);
                              }}
                              className="inline-flex items-center gap-0.5 font-medium text-blue-600 hover:underline dark:text-blue-400"
                            >
                              {target.label}
                              <ArrowUpRight size={12} />
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        {!item.isRead ? (
                          <button
                            type="button"
                            onClick={() => markRead(item._id)}
                            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                          >
                            Mark read
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => deleteNotification(item._id)}
                          aria-label={`Delete notification ${item.title}`}
                          title="Delete notification"
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-400 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600 dark:border-slate-700 dark:hover:border-red-900/60 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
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
                      ? 'border-slate-900 bg-slate-900 text-white dark:border-blue-600 dark:bg-blue-600'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  {label}{' '}
                  <span
                    className={
                      reminderFilter === id ? 'text-slate-300 dark:text-blue-100' : 'text-slate-400'
                    }
                  >
                    ({reminderCounts[id] ?? 0})
                  </span>
                </button>
              ))}
            </div>

            {isBoss && users.length > 0 ? (
              <select
                aria-label="Filter reminders by owner"
                value={ownerFilter}
                onChange={(event) => setOwnerFilter(event.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <option value="all">All users</option>
                {users.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.id === currentUserId
                      ? 'My reminders'
                      : `${item.name} (${roleLabel(item.role)})`}
                  </option>
                ))}
              </select>
            ) : null}
          </div>

          {filteredReminders.length === 0 ? (
            <div className="page-card px-4 py-10 text-center">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {reminderFilter === 'upcoming'
                  ? 'No upcoming reminders.'
                  : reminderFilter === 'sent'
                    ? 'No sent reminders yet.'
                    : 'No reminders found.'}
              </p>
              {reminderFilter === 'upcoming' ? (
                <button
                  type="button"
                  onClick={openCreateModal}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800"
                >
                  <Plus size={14} />
                  Add reminder
                </button>
              ) : null}
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredReminders.map((item) => {
                const isDueNow = !item.isSent && new Date(item.remindAt).getTime() <= nowMs;
                const badgeClass = item.isSent
                  ? 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  : isDueNow
                    ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/50 dark:text-amber-300'
                    : 'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-800/60 dark:bg-blue-950/50 dark:text-blue-300';
                const badgeLabel = item.isSent ? 'Sent' : isDueNow ? 'Due now' : 'Scheduled';
                const isMine = userIdOf(item.userId) === currentUserId;

                return (
                  <article key={item._id} className="page-card p-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {item.title}
                          </p>
                          <span
                            className={`rounded-md border px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide ${badgeClass}`}
                          >
                            {badgeLabel}
                          </span>
                          {!isMine ? (
                            <span className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                              For {item.userId?.name || 'User'}
                            </span>
                          ) : null}
                        </div>
                        <p className="text-sm text-slate-600 dark:text-slate-300">
                          {formatISTDateTime(item.remindAt)} IST
                        </p>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                          <span>
                            {isMine
                              ? 'Your reminder'
                              : `${item.userId?.name || 'User'} (${roleLabel(item.userId?.role)})`}
                          </span>
                          {item.taskId?._id ? (
                            <Link
                              to={`/tasks/${item.taskId._id}`}
                              className="text-blue-600 hover:underline dark:text-blue-400"
                            >
                              Task: {item.taskId.title}
                            </Link>
                          ) : null}
                          {item.eventId?._id ? (
                            <Link
                              to={`/schedule?date=${toISTDateKey(item.eventId.startAt)}`}
                              className="text-blue-600 hover:underline dark:text-blue-400"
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
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          <Pencil size={12} />
                          {item.isSent ? 'Reschedule' : 'Edit'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(item)}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-700 transition hover:bg-red-50 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/40"
                        >
                          <Trash2 size={12} />
                          Delete
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {modalOpen ? (
        <div
          className="ins-modal-overlay bg-slate-900/50 p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={editingReminder ? 'Edit reminder' : 'Add reminder'}
          onClick={(clickEvent) => {
            if (clickEvent.target === clickEvent.currentTarget && !saving) {
              setModalOpen(false);
              setEditingReminder(null);
            }
          }}
        >
          <div className="ins-modal-panel max-h-[92dvh] sm:max-w-lg">
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {editingReminder ? 'Edit reminder' : 'Add reminder'}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setModalOpen(false);
                  setEditingReminder(null);
                }}
                aria-label="Close"
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                <X size={18} />
              </button>
            </div>
            <form className="space-y-3" onSubmit={handleSave}>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Title *
                <input
                  required
                  value={form.title}
                  onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  placeholder="e.g. Follow up on client proposal"
                />
              </label>

              {isBoss ? (
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  For
                  <select
                    value={form.userId}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        userId: event.target.value,
                        taskId: current.linkType === 'task' ? '' : current.taskId,
                        eventId: current.linkType === 'event' ? '' : current.eventId,
                        reminderPreset:
                          current.linkType !== 'none' ? 'custom' : current.reminderPreset,
                      }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  >
                    {users.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name} · {roleLabel(item.role)} ({item.email})
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}

              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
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
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  <option value="none">No linked item</option>
                  <option value="task">Active task</option>
                  <option value="event">Upcoming schedule event</option>
                </select>
              </label>

              {form.linkType === 'task' ? (
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Task
                  <select
                    required
                    value={form.taskId}
                    onChange={(event) => {
                      const nextTaskId = event.target.value;
                      const picked = availableTasks.find((task) => String(task._id) === nextTaskId);
                      const hasDate = Boolean(picked?.dueAt || picked?.startAt);
                      setForm((current) => ({
                        ...current,
                        taskId: nextTaskId,
                        title:
                          !current.title.trim() && picked ? `Follow up: ${picked.title}` : current.title,
                        reminderPreset: !hasDate ? 'custom' : current.reminderPreset,
                      }));
                    }}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  >
                    <option value="">Select an active task</option>
                    {availableTasks.map((task) => {
                      const anchor = task.dueAt || task.startAt;
                      const ownerTag =
                        isBoss && task.assignedTo?.name ? ` · ${task.assignedTo.name}` : '';
                      return (
                        <option key={task._id} value={task._id}>
                          {task.title}
                          {ownerTag} ({anchor ? `Due ${formatISTDateTime(anchor)}` : 'No date — use custom'})
                        </option>
                      );
                    })}
                  </select>
                  {availableTasks.length === 0 ? (
                    <span className="mt-1 block text-[11px] font-normal text-slate-400">
                      No active tasks available for the selected user.
                    </span>
                  ) : null}
                </label>
              ) : null}

              {form.linkType === 'event' ? (
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Event
                  <select
                    required
                    value={form.eventId}
                    onChange={(event) => {
                      const nextEventId = event.target.value;
                      const picked = availableEvents.find((ev) => String(ev._id) === nextEventId);
                      setForm((current) => ({
                        ...current,
                        eventId: nextEventId,
                        title:
                          !current.title.trim() && picked
                            ? `Reminder: ${picked.title}`
                            : current.title,
                      }));
                    }}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  >
                    <option value="">Select an upcoming event</option>
                    {availableEvents.map((item) => (
                      <option key={item._id} value={item._id}>
                        {item.title} ({formatISTDateTime(item.startAt)})
                      </option>
                    ))}
                  </select>
                  {availableEvents.length === 0 ? (
                    <span className="mt-1 block text-[11px] font-normal text-slate-400">
                      No upcoming events scheduled for the selected user.
                    </span>
                  ) : null}
                </label>
              ) : null}

              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                When
                <select
                  value={form.reminderPreset}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, reminderPreset: event.target.value }))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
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
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Date and time (IST) *
                  <input
                    required
                    type="datetime-local"
                    min={minIstLocal}
                    value={form.customRemindAt}
                    onChange={(event) =>
                      setForm((current) => ({ ...current, customRemindAt: event.target.value }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </label>
              ) : null}

              {computedPreviewIso ? (
                <p
                  className={`text-xs ${
                    new Date(computedPreviewIso) <= new Date()
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {new Date(computedPreviewIso) <= new Date()
                    ? `Selected time (${formatISTDateTime(computedPreviewIso)} IST) is in the past.`
                    : `Will notify at ${formatISTDateTime(computedPreviewIso)} IST.`}
                </p>
              ) : null}

              <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setModalOpen(false);
                    setEditingReminder(null);
                  }}
                  className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {saving ? 'Saving…' : editingReminder ? 'Save changes' : 'Save reminder'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {deleteTarget ? (
        <div
          className="ins-modal-overlay bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Delete reminder"
          onClick={(clickEvent) => {
            if (clickEvent.target === clickEvent.currentTarget && !deleting) setDeleteTarget(null);
          }}
        >
          <div className="ins-modal-panel max-w-md rounded-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-red-100 text-red-600 dark:bg-red-950/60 dark:text-red-400">
                  <AlertTriangle size={18} />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    Delete reminder?
                  </h3>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                    <span className="font-medium">&ldquo;{deleteTarget.title}&rdquo;</span> will be permanently removed.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                aria-label="Close"
                className="rounded-lg p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X size={16} />
              </button>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={confirmDeleteReminder}
                className="rounded-lg bg-red-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-60"
              >
                {deleting ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};

export default RemindersPage;
