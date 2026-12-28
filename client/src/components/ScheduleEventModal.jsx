import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { X } from 'lucide-react';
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

const ScheduleEventModal = ({ open, event, defaultDate, onClose, onSaved }) => {
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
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
  }, [open, event, defaultDate]);

  if (!open) return null;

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
      onClose();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to save schedule item');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/30 px-4 py-6">
      <div className="max-h-full w-full max-w-xl overflow-y-auto border border-slate-200 bg-white p-6">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">{event ? 'Edit Schedule Item' : 'Add Schedule Item'}</h2>
            <p className="mt-1 text-sm text-slate-500">Times are entered in IST.</p>
          </div>
          <button type="button" className="text-slate-500 hover:text-slate-900" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <form className="mt-5 space-y-4" onSubmit={handleSubmit}>
          <label className="block">
            <span className="mb-1.5 block text-sm text-slate-700">Title</span>
            <input
              value={form.title}
              onChange={updateField('title')}
              className="w-full border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900"
              required
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm text-slate-700">Description</span>
            <textarea
              value={form.description}
              onChange={updateField('description')}
              rows={3}
              className="w-full border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900"
            />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block text-sm text-slate-700">Event type</span>
              <select
                value={form.eventType}
                onChange={updateField('eventType')}
                className="w-full border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900"
              >
                <option value="TASK">Task</option>
                <option value="MEETING">Meeting</option>
                <option value="CALL">Call</option>
                <option value="FOLLOW_UP">Follow up</option>
                <option value="PERSONAL">Personal</option>
              </select>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm text-slate-700">Location</span>
              <input
                value={form.location}
                onChange={updateField('location')}
                className="w-full border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900"
              />
            </label>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block text-sm text-slate-700">Start (IST)</span>
              <input
                type="datetime-local"
                value={form.startAt}
                onChange={updateField('startAt')}
                className="w-full border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900"
                required
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm text-slate-700">End (IST)</span>
              <input
                type="datetime-local"
                value={form.endAt}
                onChange={updateField('endAt')}
                className="w-full border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900"
                required
              />
            </label>
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={form.isPrivate} onChange={updateField('isPrivate')} />
            Private event
          </label>
          {!event && (
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1.5 block text-sm text-slate-700">Reminder</span>
                <select
                  value={form.reminderPreset}
                  onChange={updateField('reminderPreset')}
                  className="w-full border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900"
                >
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
                  <span className="mb-1.5 block text-sm text-slate-700">Custom reminder (IST)</span>
                  <input
                    type="datetime-local"
                    value={form.customRemindAt}
                    onChange={updateField('customRemindAt')}
                    className="w-full border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900"
                    required
                  />
                </label>
              )}
            </div>
          )}
          <button
            type="submit"
            disabled={saving}
            className="w-full bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
          >
            {saving ? 'Saving…' : event ? 'Save changes' : 'Add item'}
          </button>
        </form>
      </div>
    </div>
  );
};

export default ScheduleEventModal;
