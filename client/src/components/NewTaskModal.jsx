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
  assignedToIds: [],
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
        setForm({ ...emptyForm, assignedTo: selfId, assignedToIds: [selfId] });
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
      const assignees = isBoss && form.assignedToIds.length ? form.assignedToIds : [form.assignedTo];
      if (isBoss && !assignees.length) {
        toast.error('Select at least one assignee');
        setSubmitting(false);
        return;
      }

      const assigningOthers =
        isBoss &&
        assignees.some(
          (id) => String(id) !== String(user?.id || user?._id)
        );
      if (assigningOthers && !form.dueAt?.trim()) {
        toast.error('Set a due date when assigning tasks to employees');
        setSubmitting(false);
        return;
      }

      await api.post('/tasks', {
        title: form.title,
        description: form.description,
        assignedToIds: assignees,
        priority: form.priority,
        startAt: istLocalToIso(form.startAt),
        dueAt: istLocalToIso(form.dueAt),
        reminderPreset: form.reminderPreset,
        customRemindAt: form.reminderPreset === 'custom' ? istLocalToIso(form.customRemindAt) : null,
      });
      toast.success(isBoss ? (assignees.length > 1 ? 'Tasks assigned' : 'Task created') : 'Task saved');
      onCreated?.();
      onClose();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to create task');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="ins-modal-overlay bg-slate-900/40">
      <div className="ins-modal-panel max-w-xl">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              {isBoss ? 'Create or assign task' : 'New personal task'}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Schedule for today or a future date. Dates and times are in IST.
            </p>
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

          {isBoss ? (
            <fieldset className="block">
              <legend className="mb-2 text-sm font-medium text-slate-700">Assign to</legend>
              <p className="mb-2 text-xs text-slate-500">Select one or more people. Each assignee gets their own task.</p>
              <div className="max-h-36 space-y-2 overflow-y-auto border border-slate-200 p-3">
                {users.map((item) => {
                  const checked = form.assignedToIds.includes(item.id);
                  return (
                    <label key={item.id} className="flex items-center gap-2 text-sm text-slate-700">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => {
                          setForm((current) => {
                            const next = checked
                              ? current.assignedToIds.filter((id) => id !== item.id)
                              : [...current.assignedToIds, item.id];
                            return { ...current, assignedToIds: next, assignedTo: next[0] || '' };
                          });
                        }}
                      />
                      {item.name} · {roleLabel(item.role)}
                    </label>
                  );
                })}
              </div>
            </fieldset>
          ) : (
            <label className="block">
              <span className="mb-1.5 block text-sm text-slate-700">Assign to</span>
              <select
                value={form.assignedTo}
                onChange={updateField('assignedTo')}
                className="w-full border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900"
                required
              >
                {users.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} · {roleLabel(item.role)}
                    {item.role === 'BOSS' ? ' (request to Admin)' : ''}
                  </option>
                ))}
              </select>
            </label>
          )}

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
