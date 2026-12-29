import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { AlertTriangle, Bell } from 'lucide-react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import {
  formatISTDateTime,
  formatISTTime,
  isoToIstLocal,
  istLocalToIso,
  toISTDateKey,
} from '../utils/dateUtils';
import { roleLabel, userIdOf } from '../utils/taskUi';

const emptyForm = {
  title: '',
  description: '',
  eventType: 'MEETING',
  startAt: '',
  endAt: '',
  location: '',
  isPrivate: false,
  participants: [],
  reminderPreset: 'none',
  customRemindAt: '',
};

const fieldClass =
  'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100';

const buildDefaultWindow = (dateKey) => {
  if (!dateKey) return { startAt: '', endAt: '' };
  const todayKey = toISTDateKey();
  if (dateKey === todayKey) {
    const now = new Date();
    const rounded = new Date(now);
    rounded.setMinutes(now.getMinutes() < 30 ? 30 : 60, 0, 0);
    const end = new Date(rounded.getTime() + 60 * 60 * 1000);
    const startLocal = isoToIstLocal(rounded.toISOString());
    if (startLocal.slice(0, 10) === todayKey) {
      return {
        startAt: startLocal,
        endAt: isoToIstLocal(end.toISOString()),
      };
    }
  }
  return {
    startAt: `${dateKey}T10:00`,
    endAt: `${dateKey}T11:00`,
  };
};

const ScheduleEventForm = ({
  event,
  defaultDate,
  prefill = null,
  existingEvents = [],
  canTogglePrivate = true,
  onSaved,
  onCancel,
  compact = false,
}) => {
  const { user, isBoss } = useAuth();
  const [form, setForm] = useState(emptyForm);
  const [otherUsers, setOtherUsers] = useState([]);
  const [saving, setSaving] = useState(false);

  const currentUserId = userIdOf(user);
  const isOwner = !event || userIdOf(event.userId) === currentUserId;
  const activeReminder = event?.myReminder || null;

  useEffect(() => {
    api
      .get('/users')
      .then(({ data }) => {
        const list = (data.users || []).filter((item) => item.id !== currentUserId);
        setOtherUsers(list);
      })
      .catch(() => {});
  }, [currentUserId]);

  useEffect(() => {
    if (event) {
      setForm({
        title: event.title || '',
        description: event.description || '',
        eventType: event.eventType || 'MEETING',
        startAt: isoToIstLocal(event.startAt),
        endAt: isoToIstLocal(event.endAt),
        location: event.location || '',
        isPrivate: Boolean(event.isPrivate),
        participants: (event.participants || []).map((p) => userIdOf(p)).filter(Boolean),
        reminderPreset: activeReminder ? 'keep' : 'none',
        customRemindAt: activeReminder ? isoToIstLocal(activeReminder.remindAt) : '',
      });
      return;
    }

    const defaults = buildDefaultWindow(defaultDate);
    setForm({
      ...emptyForm,
      title: prefill?.title || '',
      description: prefill?.description || '',
      eventType: prefill?.eventType || 'MEETING',
      startAt: prefill?.startAt || defaults.startAt,
      endAt: prefill?.endAt || defaults.endAt,
    });
  }, [event, defaultDate, prefill, activeReminder?._id]);

  const conflicts = useMemo(() => {
    const startIso = istLocalToIso(form.startAt);
    const endIso = istLocalToIso(form.endAt);
    if (!startIso || !endIso) return [];
    const startMs = new Date(startIso).getTime();
    const endMs = new Date(endIso).getTime();
    if (endMs <= startMs) return [];

    return (existingEvents || []).filter((item) => {
      if (event?._id && String(item._id) === String(event._id)) return false;
      const itemStart = new Date(item.startAt).getTime();
      const itemEnd = new Date(item.endAt).getTime();
      return itemStart < endMs && itemEnd > startMs;
    });
  }, [existingEvents, event?._id, form.startAt, form.endAt]);

  const updateField = (field) => (changeEvent) => {
    const value = changeEvent.target.type === 'checkbox' ? changeEvent.target.checked : changeEvent.target.value;
    setForm((current) => {
      const next = { ...current, [field]: value };
      if (field === 'startAt' && value) {
        const startIso = istLocalToIso(value);
        const endIso = istLocalToIso(current.endAt);
        if (startIso && (!endIso || new Date(endIso) <= new Date(startIso))) {
          const shiftedEnd = new Date(new Date(startIso).getTime() + 60 * 60 * 1000);
          next.endAt = isoToIstLocal(shiftedEnd.toISOString());
        }
      }
      return next;
    });
  };

  const toggleParticipant = (id) => {
    setForm((current) => {
      const exists = current.participants.includes(id);
      const nextParticipants = exists
        ? current.participants.filter((item) => item !== id)
        : [...current.participants, id];
      return {
        ...current,
        participants: nextParticipants,
        isPrivate: nextParticipants.length ? false : current.isPrivate,
      };
    });
  };

  const selectAllParticipants = () => {
    setForm((current) => ({
      ...current,
      participants: otherUsers.map((item) => item.id),
      isPrivate: otherUsers.length ? false : current.isPrivate,
    }));
  };

  const clearParticipants = () => {
    setForm((current) => ({ ...current, participants: [] }));
  };

  const handleSubmit = async (submitEvent) => {
    submitEvent.preventDefault();
    const startIso = istLocalToIso(form.startAt);
    const endIso = istLocalToIso(form.endAt);

    if (!startIso || !endIso || new Date(endIso) <= new Date(startIso)) {
      toast.error('End time must be after start time');
      return;
    }

    if (form.reminderPreset !== 'none' && form.reminderPreset !== 'keep') {
      if (form.reminderPreset === 'custom') {
        const customIso = istLocalToIso(form.customRemindAt);
        if (!customIso || new Date(customIso) <= new Date()) {
          toast.error('Reminder time must be in the future (IST)');
          return;
        }
      } else {
        const offsets = { '5m': 5, '15m': 15, '30m': 30, '1h': 60 };
        const remindTime = new Date(new Date(startIso).getTime() - (offsets[form.reminderPreset] || 0) * 60000);
        if (remindTime <= new Date()) {
          toast.error('Reminder time has already passed. Pick a shorter offset or custom time.');
          return;
        }
      }
    }

    setSaving(true);

    const payload = {
      title: form.title,
      description: form.description,
      eventType: form.eventType,
      startAt: startIso,
      endAt: endIso,
      location: form.location,
      ...(isOwner ? { participants: form.participants } : {}),
      ...(isBoss && canTogglePrivate && !form.participants.length ? { isPrivate: form.isPrivate } : {}),
      ...(!isBoss && isOwner ? { isPrivate: false } : {}),
      reminderPreset: form.reminderPreset,
      customRemindAt: form.reminderPreset === 'custom' ? istLocalToIso(form.customRemindAt) : null,
    };

    try {
      if (event?._id) {
        await api.put(`/schedule/${event._id}`, payload);
        toast.success('Schedule item updated');
      } else {
        await api.post('/schedule', payload);
        toast.success('Schedule item added');
      }
      onSaved?.(toISTDateKey(startIso));
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to save schedule item');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className={compact ? 'space-y-3' : 'space-y-4'} onSubmit={handleSubmit}>
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Title *</span>
        <input
          value={form.title}
          onChange={updateField('title')}
          placeholder="e.g. Client review call"
          className={fieldClass}
          required
        />
      </label>

      <label className="block">
        <span className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Description</span>
        <textarea
          value={form.description}
          onChange={updateField('description')}
          placeholder="Agenda, notes, or meeting link"
          rows={2}
          className={fieldClass}
        />
      </label>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Event type</span>
          <select value={form.eventType} onChange={updateField('eventType')} className={fieldClass}>
            <option value="MEETING">Meeting</option>
            <option value="CALL">Call</option>
            <option value="FOLLOW_UP">Follow up</option>
            <option value="TASK">Task</option>
            <option value="PERSONAL">Personal</option>
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Location</span>
          <input
            value={form.location}
            onChange={updateField('location')}
            placeholder="Office / Meet / Phone"
            className={fieldClass}
          />
        </label>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Start (IST) *</span>
          <input
            type="datetime-local"
            value={form.startAt}
            onChange={updateField('startAt')}
            className={fieldClass}
            required
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">End (IST) *</span>
          <input
            type="datetime-local"
            value={form.endAt}
            onChange={updateField('endAt')}
            className={fieldClass}
            required
          />
        </label>
      </div>

      {conflicts.length > 0 ? (
        <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200">
          <AlertTriangle size={14} className="mt-0.5 shrink-0" />
          <div>
            <p className="font-medium">Time overlap on your calendar</p>
            <p className="mt-0.5 text-[11px]">
              Overlaps with{' '}
              {conflicts
                .slice(0, 2)
                .map((c) => `"${c.title}" (${formatISTTime(c.startAt)}–${formatISTTime(c.endAt)})`)
                .join(', ')}
              {conflicts.length > 2 ? ` +${conflicts.length - 2} more` : ''}.
            </p>
          </div>
        </div>
      ) : null}

      {isOwner && otherUsers.length > 0 ? (
        <fieldset className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <legend className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {isBoss
                ? 'Include & notify Employees (optional)'
                : 'Tag Admin as participant (optional · Admin already sees your schedule)'}
            </legend>
            {isBoss && otherUsers.length > 1 ? (
              <div className="flex items-center gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={selectAllParticipants}
                  className="font-medium text-blue-600 hover:underline dark:text-blue-400"
                >
                  All Employees
                </button>
                {form.participants.length > 0 ? (
                  <button
                    type="button"
                    onClick={clearParticipants}
                    className="text-slate-500 hover:underline dark:text-slate-400"
                  >
                    Clear ({form.participants.length})
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>
          <div className="mt-2 max-h-32 space-y-1.5 overflow-y-auto pr-1">
            {otherUsers.map((item) => {
              const checked = form.participants.includes(item.id);
              return (
                <label
                  key={item.id}
                  className="flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 text-xs text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800/60"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleParticipant(item.id)}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600"
                  />
                  <span className="truncate font-medium">{item.name}</span>
                  <span className="shrink-0 text-[11px] text-slate-500 dark:text-slate-400">
                    · {roleLabel(item.role)}
                  </span>
                </label>
              );
            })}
          </div>
          {form.participants.length > 0 ? (
            <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              Invited participants see this on their own calendar and receive an alert.
            </p>
          ) : null}
        </fieldset>
      ) : null}

      {isBoss && canTogglePrivate && !form.participants.length ? (
        <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
          <input
            type="checkbox"
            checked={form.isPrivate}
            onChange={updateField('isPrivate')}
            className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600"
          />
          Private (hidden from Employees&apos; shared calendar view)
        </label>
      ) : !isBoss && isOwner ? (
        <p className="rounded-lg border border-blue-100 bg-blue-50/70 px-3 py-2 text-[11px] text-blue-800 dark:border-blue-900/50 dark:bg-blue-950/35 dark:text-blue-200">
          Visible to you and Admin automatically (including personal items). Other Employees cannot see your schedule.
        </p>
      ) : !canTogglePrivate ? (
        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          Editing item owned by {event?.userId?.name || 'Employee'}. Invites can only be changed by its owner.
        </p>
      ) : null}

      <div className="space-y-2 rounded-lg border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-700/80 dark:bg-slate-800/40">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
            <Bell size={13} /> My reminder
          </span>
          {event ? (
            <Link
              to={`/reminders?tab=reminders&eventId=${event._id}`}
              className="text-[11px] font-medium text-blue-600 hover:underline dark:text-blue-400"
            >
              Open Reminders
            </Link>
          ) : null}
        </div>
        {event && activeReminder ? (
          <p className="text-[11px] text-slate-600 dark:text-slate-300">
            Active alert: <span className="font-medium">{formatISTDateTime(activeReminder.remindAt)}</span> IST
          </p>
        ) : null}
        <div className="grid gap-3 sm:grid-cols-2">
          <select
            aria-label="Reminder timing"
            value={form.reminderPreset}
            onChange={updateField('reminderPreset')}
            className={fieldClass}
          >
            {event && activeReminder ? <option value="keep">Keep current reminder</option> : null}
            <option value="none">{event && activeReminder ? 'Remove my reminder' : 'No reminder'}</option>
            <option value="5m">5 minutes before start</option>
            <option value="15m">15 minutes before start</option>
            <option value="30m">30 minutes before start</option>
            <option value="1h">1 hour before start</option>
            <option value="custom">Custom date &amp; time</option>
          </select>
          {form.reminderPreset === 'custom' ? (
            <input
              aria-label="Custom reminder time (IST)"
              type="datetime-local"
              value={form.customRemindAt}
              onChange={updateField('customRemindAt')}
              className={fieldClass}
              required
            />
          ) : null}
        </div>
      </div>

      <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
        {onCancel ? (
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
        ) : null}
        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800 disabled:opacity-60"
        >
          {saving ? 'Saving…' : event ? 'Save changes' : 'Add to schedule'}
        </button>
      </div>
    </form>
  );
};

export default ScheduleEventForm;
