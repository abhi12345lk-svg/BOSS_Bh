import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import api from '../api/axios';
import { isoToIstLocal, istLocalToIso } from '../utils/dateUtils';

const emptyForm = {
  title: '',
  description: '',
  eventType: 'MEETING',
  startAt: '',
  endAt: '',
  location: '',
  isPrivate: false,
  reminderPreset: 'none',
  customRemindAt: '',
};

const fieldClass =
  'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-slate-900';

const ScheduleEventForm = ({ event, defaultDate, onSaved, onCancel, compact = false }) => {
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);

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
        reminderPreset: 'none',
        customRemindAt: '',
      });
      return;
    }

    setForm({
      ...emptyForm,
      startAt: defaultDate ? `${defaultDate}T09:30` : '',
      endAt: defaultDate ? `${defaultDate}T10:30` : '',
    });
  }, [event, defaultDate]);

  const updateField = (field) => (changeEvent) => {
    const value = changeEvent.target.type === 'checkbox' ? changeEvent.target.checked : changeEvent.target.value;
    setForm((current) => ({ ...current, [field]: value }));
  };

  const handleSubmit = async (submitEvent) => {
    submitEvent.preventDefault();
    setSaving(true);

    const payload = {
      title: form.title,
      description: form.description,
      eventType: form.eventType,
      startAt: istLocalToIso(form.startAt),
      endAt: istLocalToIso(form.endAt),
      location: form.location,
      isPrivate: form.isPrivate,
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
      onSaved?.();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to save schedule item');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className={compact ? 'space-y-3' : 'space-y-4'} onSubmit={handleSubmit}>
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium text-slate-700">Title</span>
        <input value={form.title} onChange={updateField('title')} className={fieldClass} required />
      </label>
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium text-slate-700">Description</span>
        <textarea value={form.description} onChange={updateField('description')} rows={3} className={fieldClass} />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-slate-700">Event type</span>
          <select value={form.eventType} onChange={updateField('eventType')} className={fieldClass}>
            <option value="TASK">Task</option>
            <option value="MEETING">Meeting</option>
            <option value="CALL">Call</option>
            <option value="FOLLOW_UP">Follow up</option>
            <option value="PERSONAL">Personal</option>
          </select>
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-slate-700">Location</span>
          <input value={form.location} onChange={updateField('location')} className={fieldClass} />
        </label>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-slate-700">Start (IST)</span>
          <input
            type="datetime-local"
            value={form.startAt}
            onChange={updateField('startAt')}
            className={fieldClass}
            required
          />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-slate-700">End (IST)</span>
          <input type="datetime-local" value={form.endAt} onChange={updateField('endAt')} className={fieldClass} required />
        </label>
      </div>
      <label className="flex items-center gap-2 text-sm text-slate-700">
        <input type="checkbox" checked={form.isPrivate} onChange={updateField('isPrivate')} />
        Private (hidden from shared calendar view)
      </label>
      {!event && (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-slate-700">Reminder</span>
            <select value={form.reminderPreset} onChange={updateField('reminderPreset')} className={fieldClass}>
              <option value="none">None</option>
              <option value="5m">5 minutes before</option>
              <option value="15m">15 minutes before</option>
              <option value="30m">30 minutes before</option>
              <option value="1h">1 hour before</option>
              <option value="custom">Custom</option>
            </select>
          </label>
          {form.reminderPreset === 'custom' && (
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-slate-700">Custom reminder (IST)</span>
              <input
                type="datetime-local"
                value={form.customRemindAt}
                onChange={updateField('customRemindAt')}
                className={fieldClass}
                required
              />
            </label>
          )}
        </div>
      )}
      <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
        {onCancel ? (
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
        ) : null}
        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
        >
          {saving ? 'Saving…' : event ? 'Save changes' : 'Add to schedule'}
        </button>
      </div>
    </form>
  );
};

export default ScheduleEventForm;