import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { X } from 'lucide-react';
import api from '../api/axios';
import { emitSync } from '../hooks/useLiveSync';
import { useAuth } from '../context/AuthContext';
import { isoToIstLocal, istLocalToIso } from '../utils/dateUtils';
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

const NewTaskModal = ({ open, onClose, onCreated, editTask = null, defaultAssigneeId = '' }) => {
  const { user, isBoss } = useAuth();
  const [users, setUsers] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [submitting, setSubmitting] = useState(false);

  const isEditing = Boolean(editTask?._id);

  useEffect(() => {
    if (!open) return undefined;

    const loadUsers = async () => {
      try {
        const { data } = await api.get('/users');
        const loadedUsers = data.users || [];
        setUsers(loadedUsers);

        if (editTask?._id) {
          const assigneeId = userIdOf(editTask.assignedTo);
          setForm({
            title: editTask.title || '',
            description: editTask.description || '',
            assignedTo: assigneeId,
            assignedToIds: assigneeId ? [assigneeId] : [],
            priority: editTask.priority || 'MEDIUM',
            startAt: isoToIstLocal(editTask.startAt),
            dueAt: isoToIstLocal(editTask.dueAt),
            reminderPreset: 'none',
            customRemindAt: '',
          });
          return;
        }

        const selfId = userIdOf(user);
        const initialId =
          isBoss && defaultAssigneeId && loadedUsers.some((item) => item.id === defaultAssigneeId)
            ? defaultAssigneeId
            : selfId;
        setForm({ ...emptyForm, assignedTo: initialId, assignedToIds: initialId ? [initialId] : [] });
      } catch (error) {
        toast.error(error.response?.data?.message || 'Unable to load users');
      }
    };

    loadUsers();
    return undefined;
  }, [open, user, editTask, isBoss, defaultAssigneeId]);

  if (!open) return null;

  const selectedSingleUser = users.find((item) => item.id === form.assignedTo);
  const isEmployeeRequest = !isBoss && !isEditing && selectedSingleUser?.role === 'BOSS';
  const hasAnchorDate = Boolean(form.dueAt?.trim() || form.startAt?.trim());

  const updateField = (field) => (event) => {
    const value = event.target.value;
    setForm((current) => {
      const next = { ...current, [field]: value };
      const nextHasAnchor = Boolean(next.dueAt?.trim() || next.startAt?.trim());
      if (
        (field === 'startAt' || field === 'dueAt') &&
        !nextHasAnchor &&
        ['5m', '15m', '30m', '1h'].includes(next.reminderPreset)
      ) {
        next.reminderPreset = 'none';
      }
      return next;
    });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSubmitting(true);

    try {
      const startIso = istLocalToIso(form.startAt);
      const dueIso = istLocalToIso(form.dueAt);

      if (startIso && dueIso && new Date(dueIso) < new Date(startIso)) {
        toast.error('Due date & time cannot be earlier than start date & time');
        setSubmitting(false);
        return;
      }

      if (isEditing) {
        const assigningOther = isBoss && form.assignedTo && form.assignedTo !== userIdOf(user);
        if (assigningOther && !dueIso) {
          toast.error('Set a due date & time when assigning tasks to Business Head');
          setSubmitting(false);
          return;
        }

        await api.put(`/tasks/${editTask._id}`, {
          title: form.title,
          description: form.description,
          priority: form.priority,
          startAt: startIso,
          dueAt: dueIso,
          ...(isBoss && form.assignedTo ? { assignedTo: form.assignedTo } : {}),
        });
        toast.success('Task updated');
        onCreated?.();
        onClose();
        return;
      }

      const assignees = isBoss
        ? form.assignedToIds.filter(Boolean)
        : [form.assignedTo].filter(Boolean);

      if (!assignees.length) {
        toast.error('Select at least one assignee');
        setSubmitting(false);
        return;
      }

      const selfId = userIdOf(user);
      const assigningOthers = isBoss && assignees.some((id) => id !== selfId);
      if (assigningOthers && !dueIso) {
        toast.error('Set a due date & time when assigning tasks to Business Head');
        setSubmitting(false);
        return;
      }

      if (!isEmployeeRequest && form.reminderPreset !== 'none') {
        if (form.reminderPreset === 'custom') {
          const customIso = istLocalToIso(form.customRemindAt);
          if (!customIso || new Date(customIso) <= new Date()) {
            toast.error('Custom reminder time must be in the future (IST)');
            setSubmitting(false);
            return;
          }
        } else if (!hasAnchorDate) {
          toast.error('Set a start or due date/time to use a relative reminder');
          setSubmitting(false);
          return;
        }
      }

      await api.post('/tasks', {
        title: form.title,
        description: form.description,
        assignedToIds: assignees,
        priority: form.priority,
        startAt: startIso,
        dueAt: dueIso,
        reminderPreset: isEmployeeRequest ? 'none' : form.reminderPreset,
        customRemindAt:
          !isEmployeeRequest && form.reminderPreset === 'custom'
            ? istLocalToIso(form.customRemindAt)
            : null,
      });

      toast.success(
        isEmployeeRequest
          ? 'Request sent to Admin'
          : isBoss
            ? assignees.length > 1
              ? 'Tasks assigned'
              : 'Task created'
            : 'Task saved'
      );
      emitSync();
      onCreated?.();
      onClose();
    } catch (error) {
      toast.error(error.response?.data?.message || (isEditing ? 'Unable to update task' : 'Unable to create task'));
    } finally {
      setSubmitting(false);
    }
  };

  const modalTitle = isEditing
    ? 'Edit task'
    : isBoss
      ? 'Create or assign task'
      : isEmployeeRequest
        ? 'Request task from Admin'
        : 'New task / request';

  return (
    <div className="ins-modal-overlay bg-slate-900/40">
      <div className="ins-modal-panel max-w-xl">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">{modalTitle}</h2>
            <p className="mt-1 text-sm text-slate-500">
              {isEmployeeRequest
                ? 'Sent to Admin for approval before work begins. Times are in IST.'
                : 'Schedule for today or a future date. Dates and times are in IST.'}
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
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900"
              required
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block text-sm text-slate-700">Description</span>
            <textarea
              value={form.description}
              onChange={updateField('description')}
              rows={3}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900"
            />
          </label>

          {isBoss && !isEditing ? (
            <fieldset className="block">
              <legend className="mb-2 text-sm font-medium text-slate-700">Assign to</legend>
              <p className="mb-2 text-xs text-slate-500">
                Select Admin (personal), Business Head, or both. Each assignee gets their own task.
              </p>
              <div className="max-h-36 space-y-2 overflow-y-auto rounded-md border border-slate-200 p-3">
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
                      <span>
                        {item.name} · {roleLabel(item.role)}
                      </span>
                      <span className="text-xs text-slate-400">({item.email})</span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          ) : isBoss && isEditing ? (
            <label className="block">
              <span className="mb-1.5 block text-sm text-slate-700">Assign to</span>
              <select
                value={form.assignedTo}
                onChange={updateField('assignedTo')}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900"
                required
              >
                {users.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} · {roleLabel(item.role)} ({item.email})
                  </option>
                ))}
              </select>
            </label>
          ) : !isEditing ? (
            <label className="block">
              <span className="mb-1.5 block text-sm text-slate-700">Assign to</span>
              <select
                value={form.assignedTo}
                onChange={updateField('assignedTo')}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900"
                required
              >
                {users.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} · {roleLabel(item.role)}
                    {item.role === 'BOSS' ? ' (send as request)' : ' (personal task)'}
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          <label className="block">
            <span className="mb-1.5 block text-sm text-slate-700">Priority</span>
            <select
              value={form.priority}
              onChange={updateField('priority')}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900"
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
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm text-slate-700">Due Date & Time (IST)</span>
              <input
                type="datetime-local"
                value={form.dueAt}
                onChange={updateField('dueAt')}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900"
              />
            </label>
          </div>

          {!isEditing && !isEmployeeRequest ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1.5 block text-sm text-slate-700">Reminder timing</span>
                <select
                  value={form.reminderPreset}
                  onChange={updateField('reminderPreset')}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900"
                >
                  <option value="none">None</option>
                  <option value="5m" disabled={!hasAnchorDate}>
                    5 minutes before
                  </option>
                  <option value="15m" disabled={!hasAnchorDate}>
                    15 minutes before
                  </option>
                  <option value="30m" disabled={!hasAnchorDate}>
                    30 minutes before
                  </option>
                  <option value="1h" disabled={!hasAnchorDate}>
                    1 hour before
                  </option>
                  <option value="custom">Custom</option>
                </select>
                {!hasAnchorDate && (
                  <span className="mt-1 block text-xs text-slate-400">
                    Set a start or due date to enable “before” reminders.
                  </span>
                )}
              </label>
              {form.reminderPreset === 'custom' && (
                <label className="block">
                  <span className="mb-1.5 block text-sm text-slate-700">Custom reminder (IST)</span>
                  <input
                    type="datetime-local"
                    value={form.customRemindAt}
                    onChange={updateField('customRemindAt')}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900"
                    required
                  />
                </label>
              )}
            </div>
          ) : null}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-md bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
          >
            {submitting
              ? 'Saving…'
              : isEditing
                ? 'Save changes'
                : isEmployeeRequest
                  ? 'Send request'
                  : 'Create task'}
          </button>
        </form>
      </div>
    </div>
  );
};

export default NewTaskModal;
