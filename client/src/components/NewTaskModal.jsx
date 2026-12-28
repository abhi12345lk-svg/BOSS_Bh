import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { X } from 'lucide-react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { istLocalToIso } from '../utils/dateUtils';
import { roleLabel, userIdOf } from '../utils/taskUi';

const emptyForm = {
  title: '',
  description: '',
  assignedTo: '',
  priority: 'MEDIUM',
  startAt: '',
  dueAt: '',
  reminderPreset: 'none',
  customRemindAt: '',
};

const NewTaskModal = ({ open, onClose, onCreated }) => {
  const { user, isBoss } = useAuth();
  const [users, setUsers] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return undefined;

    const loadUsers = async () => {
      try {
        const { data } = await api.get('/users');
        setUsers(data.users || []);
        const selfId = userIdOf(user);
        setForm({ ...emptyForm, assignedTo: selfId });
      } catch (error) {
        toast.error(error.response?.data?.message || 'Unable to load users');
      }
    };

    loadUsers();
    return undefined;
  }, [open, user]);

  if (!open) return null;

  const updateField = (field) => (event) => {
    setForm((current) => ({ ...current, [field]: event.target.value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSubmitting(true);

    try {
      await api.post('/tasks', {
        title: form.title,
        description: form.description,
        assignedTo: form.assignedTo,
        priority: form.priority,
        startAt: istLocalToIso(form.startAt),
        dueAt: istLocalToIso(form.dueAt),
        reminderPreset: form.reminderPreset,
        customRemindAt: form.reminderPreset === 'custom' ? istLocalToIso(form.customRemindAt) : null,
      });
      toast.success(isBoss ? 'Task created' : 'Task saved');
      onCreated?.();
      onClose();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to create task');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/30 px-4 py-6">
      <div className="max-h-full w-full max-w-xl overflow-y-auto border border-slate-200 bg-white p-6">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">New Task</h2>
            <p className="mt-1 text-sm text-slate-500">Dates and times are entered in IST.</p>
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
              <span className="mb-1.5 block text-sm text-slate-700">Assign To</span>
              <select
                value={form.assignedTo}
                onChange={updateField('assignedTo')}
                className="w-full border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900"
                required
              >
                {users.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} · {roleLabel(item.role)}
                    {!isBoss && item.role === 'BOSS' ? ' (request)' : ''}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="mb-1.5 block text-sm text-slate-700">Priority</span>
              <select
                value={form.priority}
                onChange={updateField('priority')}
                className="w-full border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900"
              >
                <option value="HIGH">High</option>
                <option value="MEDIUM">Medium</option>
                <option value="LOW">Low</option>
              </select>
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block text-sm text-slate-700">Start Date & Time (IST)</span>
              <input
                type="datetime-local"
                value={form.startAt}
                onChange={updateField('startAt')}
                className="w-full border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm text-slate-700">Due Date & Time (IST)</span>
              <input
                type="datetime-local"
                value={form.dueAt}
                onChange={updateField('dueAt')}
                className="w-full border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900"
              />
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block text-sm text-slate-700">Reminder timing</span>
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

          <button
            type="submit"
            disabled={submitting}
            className="w-full bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
          >
            {submitting ? 'Saving…' : 'Create task'}
          </button>
        </form>
      </div>
    </div>
  );
};

export default NewTaskModal;
