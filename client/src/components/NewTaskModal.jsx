import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Clock, ListPlus, Plus, Trash2, X } from 'lucide-react';
import api from '../api/axios';
import { emitSync } from '../hooks/useLiveSync';
import { useAuth } from '../context/AuthContext';
import { isoToIstLocal, istLocalToIso, toISTDateKey } from '../utils/dateUtils';
import { roleLabel, userIdOf } from '../utils/taskUi';

const emptyWorkLog = (dateKey = '') => ({
  title: '',
  dateKey: dateKey || toISTDateKey(),
  startTime: '',
  endTime: '',
  status: 'DONE',
  remark: '',
});

const emptyForm = {
  title: '',
  description: '',
  remark: '',
  workLogs: [],
  assignedTo: '',
  assignedToIds: [],
  priority: 'MEDIUM',
  startAt: '',
  dueAt: '',
  reminderPreset: 'none',
  customRemindAt: '',
};

const NewTaskModal = ({
  open,
  onClose,
  onCreated,
  editTask = null,
  defaultAssigneeId = '',
  defaultToSelf = false,
}) => {
  const { user, isBoss } = useAuth();
  const [users, setUsers] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [submitting, setSubmitting] = useState(false);

  const isEditing = Boolean(editTask?._id);

  useEffect(() => {
    if (!open) return undefined;

    const loadUsers = async () => {
      try {
        const selfId = userIdOf(user);

        if (isEditing && editTask?._id) {
          if (isBoss) {
            const { data } = await api.get('/users');
            setUsers(data.users || []);
          }
          const assigneeId = userIdOf(editTask.assignedTo) || selfId;
          const mappedLogs = (editTask.workLogs || []).map((log) => ({
            _id: log._id,
            title: log.title || '',
            dateKey: log.dateKey || toISTDateKey(editTask.startAt || editTask.dueAt || new Date()),
            startTime: log.startTime || '',
            endTime: log.endTime || '',
            status: log.status || 'DONE',
            remark: log.remark || '',
            addedBy: log.addedBy,
          }));
          setForm({
            title: editTask.title || '',
            description: editTask.description || '',
            remark: '',
            workLogs: mappedLogs,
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

        if (isBoss) {
          const { data } = await api.get('/users');
          const loadedUsers = data.users || [];
          setUsers(loadedUsers);
          let initialIds = [];
          if (defaultAssigneeId && loadedUsers.some((item) => item.id === defaultAssigneeId)) {
            initialIds = [defaultAssigneeId];
          } else if (defaultToSelf && selfId) {
            initialIds = [selfId];
          }
          setForm({
            ...emptyForm,
            assignedTo: initialIds[0] || '',
            assignedToIds: initialIds,
          });
        } else {
          setUsers([]);
          setForm({ ...emptyForm, assignedTo: selfId, assignedToIds: selfId ? [selfId] : [] });
        }
      } catch (error) {
        toast.error(error.response?.data?.message || 'Unable to load users');
      }
    };

    loadUsers();
    return undefined;
  }, [open, user, editTask, isBoss, isEditing, defaultAssigneeId, defaultToSelf]);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (keyEvent) => {
      if (keyEvent.key === 'Escape' && !submitting) onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, submitting, onClose]);

  if (!open) return null;

  const selfId = userIdOf(user);
  const employeeUsers = users.filter((u) => u.role === 'BUSINESS_HEAD');
  const assigningToOtherEmployee = isBoss
    ? isEditing
      ? Boolean(form.assignedTo && form.assignedTo !== selfId)
      : form.assignedToIds.some((id) => id !== selfId)
    : false;
  const hasAnchorDate = Boolean(form.dueAt?.trim() || form.startAt?.trim());
  const minIstLocal = !isEditing && assigningToOtherEmployee ? isoToIstLocal(new Date()) : undefined;
  const defaultLogDate = (form.startAt || form.dueAt || '').slice(0, 10) || toISTDateKey();
  const descriptionLines = form.description
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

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

  const applyTodaySchedulePreset = () => {
    const todayKey = toISTDateKey();
    const now = new Date();
    const rounded = new Date(now);
    rounded.setMinutes(now.getMinutes() < 30 ? 30 : 60, 0, 0);
    const startLocal = isoToIstLocal(rounded.toISOString());
    const startVal = startLocal.slice(0, 10) === todayKey ? startLocal : `${todayKey}T10:00`;
    const endVal = `${todayKey}T18:30`;
    setForm((current) => ({
      ...current,
      startAt: current.startAt || startVal,
      dueAt: endVal > startVal ? endVal : `${todayKey}T23:59`,
    }));
  };

  const addWorkLogRow = () => {
    setForm((current) => ({
      ...current,
      workLogs: [...current.workLogs, emptyWorkLog(defaultLogDate)],
    }));
  };

  const splitDescriptionToWorkLogs = () => {
    if (!descriptionLines.length) return;
    const existingTitles = new Set(
      form.workLogs.map((w) => String(w.title || '').trim().toLowerCase())
    );
    const newRows = descriptionLines
      .filter((line) => !existingTitles.has(line.toLowerCase()))
      .map((line) => ({
        ...emptyWorkLog(defaultLogDate),
        title: line,
        status: 'DONE',
      }));
    if (!newRows.length) {
      toast('All lines are already listed in Day tasks & timings');
      return;
    }
    setForm((current) => ({
      ...current,
      workLogs: [...current.workLogs, ...newRows],
    }));
    toast.success(`Added ${newRows.length} day task row${newRows.length === 1 ? '' : 's'}`);
  };

  const updateWorkLogRow = (index, field, value) => {
    setForm((current) => ({
      ...current,
      workLogs: current.workLogs.map((row, idx) =>
        idx === index ? { ...row, [field]: value } : row
      ),
    }));
  };

  const removeWorkLogRow = (index) => {
    setForm((current) => ({
      ...current,
      workLogs: current.workLogs.filter((_, idx) => idx !== index),
    }));
  };

  const validateWorkLogs = () => {
    for (const row of form.workLogs) {
      const title = String(row.title || '').trim();
      const remark = String(row.remark || '').trim();
      const hasTimes = Boolean(row.startTime || row.endTime);
      if (!title && !remark && !hasTimes) continue;
      if (!title) {
        return 'Each day task entry needs a title (or remove the blank row)';
      }
      if (row.startTime && row.endTime && row.endTime <= row.startTime) {
        return `End time must be after start time for "${title}"`;
      }
    }
    return null;
  };

  const cleanedWorkLogsPayload = () =>
    form.workLogs.filter(
      (row) =>
        String(row.title || '').trim() ||
        String(row.remark || '').trim() ||
        row.startTime ||
        row.endTime
    );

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

      if (!isEditing && assigningToOtherEmployee && dueIso && new Date(dueIso) <= new Date()) {
        toast.error('Due date & time must be in the future (IST) when assigning to Employees');
        setSubmitting(false);
        return;
      }

      const workLogError = validateWorkLogs();
      if (workLogError) {
        toast.error(workLogError);
        setSubmitting(false);
        return;
      }

      const workLogsPayload = cleanedWorkLogsPayload();

      if (isEditing) {
        if (assigningToOtherEmployee && !dueIso) {
          toast.error('Set a due date & time when assigning tasks to Employees');
          setSubmitting(false);
          return;
        }

        await api.put(`/tasks/${editTask._id}`, {
          title: form.title,
          description: form.description,
          remark: form.remark.trim(),
          workLogs: workLogsPayload,
          priority: form.priority,
          startAt: startIso,
          dueAt: dueIso,
          ...(isBoss && form.assignedTo ? { assignedTo: form.assignedTo } : {}),
        });
        toast.success('Task updated');
        emitSync();
        onCreated?.();
        onClose();
        return;
      }

      const assignees = isBoss ? form.assignedToIds.filter(Boolean) : [selfId].filter(Boolean);

      if (!assignees.length) {
        toast.error('Select at least one assignee');
        setSubmitting(false);
        return;
      }

      if (assigningToOtherEmployee && !dueIso) {
        toast.error('Set a due date & time when assigning tasks to Employees');
        setSubmitting(false);
        return;
      }

      if (form.reminderPreset !== 'none') {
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
        remark: form.remark.trim(),
        workLogs: workLogsPayload,
        assignedToIds: assignees,
        priority: form.priority,
        startAt: startIso,
        dueAt: dueIso,
        reminderPreset: form.reminderPreset,
        customRemindAt:
          form.reminderPreset === 'custom' ? istLocalToIso(form.customRemindAt) : null,
      });

      toast.success(
        isBoss
          ? assignees.length > 1
            ? `Tasks assigned to ${assignees.length} people`
            : 'Task created'
          : 'Task created & synced with Admin'
      );
      emitSync();
      onCreated?.();
      onClose();
    } catch (error) {
      toast.error(
        error.response?.data?.message || (isEditing ? 'Unable to update task' : 'Unable to create task')
      );
    } finally {
      setSubmitting(false);
    }
  };

  const modalTitle = isEditing ? 'Edit task' : isBoss ? 'Create or assign task' : 'New task';

  return (
    <div
      className="ins-modal-overlay bg-slate-900/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={modalTitle}
      onClick={() => !submitting && onClose?.()}
    >
      <div
        className="ins-modal-panel flex max-h-[92dvh] max-w-2xl flex-col overflow-hidden bg-white p-0 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Pinned Header */}
        <div className="flex shrink-0 items-start justify-between border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">{modalTitle}</h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {isBoss
                ? 'Assign to Employees or create a personal task. Live synced (IST).'
                : 'Synced live with Admin immediately (other Employees cannot see your tasks).'}
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800"
            onClick={onClose}
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="block sm:col-span-2">
                <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Title <span className="text-rose-500">*</span>
                </span>
                <input
                  value={form.title}
                  onChange={updateField('title')}
                  className="ins-field min-h-[2.4rem] py-1.5"
                  placeholder="e.g. Task 30-Dec 2026 or deliverable name"
                  required
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Priority
                </span>
                <select
                  value={form.priority}
                  onChange={updateField('priority')}
                  className="ins-field min-h-[2.4rem] py-1.5"
                >
                  <option value="HIGH">High</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="LOW">Low</option>
                </select>
              </label>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <div className="mb-1 flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Description
                  </span>
                  {descriptionLines.length >= 2 ? (
                    <button
                      type="button"
                      onClick={splitDescriptionToWorkLogs}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 hover:underline dark:text-blue-400"
                    >
                      <ListPlus size={12} />
                      Split {descriptionLines.length} lines → day tasks
                    </button>
                  ) : null}
                </div>
                <textarea
                  value={form.description}
                  onChange={updateField('description')}
                  rows={2}
                  className="ins-field min-h-[3.5rem] resize-y py-1.5"
                  placeholder="Summary or work lines (paste lines to split into timed tasks)"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Remark <span className="font-normal text-slate-400">(optional)</span>
                </span>
                <textarea
                  value={form.remark}
                  onChange={updateField('remark')}
                  rows={2}
                  className="ins-field min-h-[3.5rem] resize-y py-1.5"
                  placeholder={
                    isEditing ? 'Add a new remark' : 'Note or instruction (visible to Admin & Employee)'
                  }
                />
              </label>
            </div>

            {/* Day tasks & timings breakdown */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Clock size={14} className="text-blue-600 dark:text-blue-400" />
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Day tasks &amp; timings
                  </span>
                  <span className="text-[11px] text-slate-400">
                    ({form.workLogs.length} item{form.workLogs.length === 1 ? '' : 's'})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={addWorkLogRow}
                  className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700 transition hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300"
                >
                  <Plus size={12} />
                  Add day task
                </button>
              </div>
              {form.workLogs.length === 0 ? (
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  Log multiple work items in 1 day with IST start–end times and individual remarks.
                </p>
              ) : (
                <div className="mt-2.5 space-y-2">
                  {form.workLogs.map((row, idx) => (
                    <div
                      key={row._id || `new-${idx}`}
                      className="space-y-1.5 rounded-lg border border-slate-200 bg-white p-2.5 dark:border-slate-700 dark:bg-slate-900"
                    >
                      <div className="flex items-center gap-2">
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          {idx + 1}
                        </span>
                        <input
                          value={row.title}
                          onChange={(e) => updateWorkLogRow(idx, 'title', e.target.value)}
                          placeholder="What task was done? (e.g. Recovery RAC)"
                          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                        />
                        <button
                          type="button"
                          onClick={() => removeWorkLogRow(idx)}
                          aria-label={`Remove item ${idx + 1}`}
                          className="rounded-md p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        <label className="block text-[10px] font-medium text-slate-500 dark:text-slate-400">
                          Date (IST)
                          <input
                            type="date"
                            value={row.dateKey}
                            onChange={(e) => updateWorkLogRow(idx, 'dateKey', e.target.value)}
                            className="mt-0.5 w-full rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                          />
                        </label>
                        <label className="block text-[10px] font-medium text-slate-500 dark:text-slate-400">
                          From (IST)
                          <input
                            type="time"
                            value={row.startTime}
                            onChange={(e) => updateWorkLogRow(idx, 'startTime', e.target.value)}
                            className="mt-0.5 w-full rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                          />
                        </label>
                        <label className="block text-[10px] font-medium text-slate-500 dark:text-slate-400">
                          To (IST)
                          <input
                            type="time"
                            value={row.endTime}
                            onChange={(e) => updateWorkLogRow(idx, 'endTime', e.target.value)}
                            className="mt-0.5 w-full rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                          />
                        </label>
                        <label className="block text-[10px] font-medium text-slate-500 dark:text-slate-400">
                          Status
                          <select
                            value={row.status}
                            onChange={(e) => updateWorkLogRow(idx, 'status', e.target.value)}
                            className="mt-0.5 w-full rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                          >
                            <option value="DONE">Done</option>
                            <option value="IN_PROGRESS">In progress</option>
                            <option value="PENDING">Pending</option>
                          </select>
                        </label>
                      </div>
                      <input
                        value={row.remark}
                        onChange={(e) => updateWorkLogRow(idx, 'remark', e.target.value)}
                        placeholder="Remark for this item (optional)"
                        className="w-full rounded-md border border-slate-200 bg-slate-50/60 px-2.5 py-1 text-xs text-slate-700 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>

            {isBoss && !isEditing ? (
              <fieldset className="block">
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                  <legend className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Assign to <span className="text-rose-500">*</span>{' '}
                    <span className="font-normal text-slate-400">
                      ({form.assignedToIds.length} selected)
                    </span>
                  </legend>
                  <div className="flex flex-wrap gap-1.5 text-[11px]">
                    {selfId ? (
                      <button
                        type="button"
                        onClick={() =>
                          setForm((c) => ({ ...c, assignedToIds: [selfId], assignedTo: selfId }))
                        }
                        className="rounded-md border border-slate-200 px-2 py-0.5 font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        Myself (Personal)
                      </button>
                    ) : null}
                    {employeeUsers.length > 0 ? (
                      <button
                        type="button"
                        onClick={() => {
                          const ids = employeeUsers.map((u) => u.id);
                          setForm((c) => ({ ...c, assignedToIds: ids, assignedTo: ids[0] || '' }));
                        }}
                        className="rounded-md border border-slate-200 px-2 py-0.5 font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        All Employees ({employeeUsers.length})
                      </button>
                    ) : null}
                    {form.assignedToIds.length > 0 ? (
                      <button
                        type="button"
                        onClick={() =>
                          setForm((c) => ({ ...c, assignedToIds: [], assignedTo: '' }))
                        }
                        className="rounded-md border border-slate-200 px-2 py-0.5 font-medium text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
                      >
                        Clear
                      </button>
                    ) : null}
                  </div>
                </div>
                <div className="grid max-h-28 gap-1.5 overflow-y-auto rounded-xl border border-slate-200 p-2 dark:border-slate-700 sm:grid-cols-2">
                  {users.map((item) => {
                    const checked = form.assignedToIds.includes(item.id);
                    return (
                      <label
                        key={item.id}
                        className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2 py-1 text-xs transition ${
                          checked
                            ? 'border-blue-300 bg-blue-50/70 text-slate-900 dark:border-blue-700 dark:bg-blue-950/40 dark:text-slate-100'
                            : 'border-transparent text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800/60'
                        }`}
                      >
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
                        <span className="min-w-0 flex-1 truncate font-medium">{item.name}</span>
                        <span className="shrink-0 text-[10px] text-slate-400">
                          {roleLabel(item.role)}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            ) : isBoss && isEditing ? (
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Assign to
                </span>
                <select
                  value={form.assignedTo}
                  onChange={updateField('assignedTo')}
                  className="ins-field min-h-[2.4rem] py-1.5"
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
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                <span className="font-semibold text-slate-800 dark:text-slate-100">
                  My personal task · {user?.name}
                </span>{' '}
                (synced live with Admin; other Employees cannot see it)
              </div>
            ) : null}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Schedule &amp; deadline (IST)
                </span>
                {!form.dueAt ? (
                  <button
                    type="button"
                    onClick={applyTodaySchedulePreset}
                    className="text-[11px] font-medium text-blue-600 hover:underline dark:text-blue-400"
                  >
                    Set today (until 6:30 PM)
                  </button>
                ) : null}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                    Start Date &amp; Time (IST)
                  </span>
                  <input
                    type="datetime-local"
                    min={minIstLocal}
                    value={form.startAt}
                    onChange={updateField('startAt')}
                    className="ins-field min-h-[2.4rem] py-1.5"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                    Due Date &amp; Time (IST){' '}
                    {assigningToOtherEmployee ? (
                      <span className="font-medium text-rose-600 dark:text-rose-400">
                        * Required
                      </span>
                    ) : null}
                  </span>
                  <input
                    type="datetime-local"
                    min={minIstLocal}
                    required={assigningToOtherEmployee}
                    value={form.dueAt}
                    onChange={updateField('dueAt')}
                    className="ins-field min-h-[2.4rem] py-1.5"
                  />
                </label>
              </div>
            </div>

            {!isEditing ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Reminder timing
                  </span>
                  <select
                    value={form.reminderPreset}
                    onChange={updateField('reminderPreset')}
                    className="ins-field min-h-[2.4rem] py-1.5"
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
                  {!hasAnchorDate ? (
                    <span className="mt-1 block text-[11px] text-slate-400">
                      Set start or due time to enable &ldquo;before&rdquo; reminders.
                    </span>
                  ) : null}
                </label>
                {form.reminderPreset === 'custom' ? (
                  <label className="block">
                    <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Custom reminder (IST)
                    </span>
                    <input
                      type="datetime-local"
                      min={isoToIstLocal(new Date())}
                      value={form.customRemindAt}
                      onChange={updateField('customRemindAt')}
                      className="ins-field min-h-[2.4rem] py-1.5"
                      required
                    />
                  </label>
                ) : null}
              </div>
            ) : null}
          </div>

          {/* Pinned Footer */}
          <div className="flex shrink-0 items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3 dark:border-slate-800 dark:bg-slate-900">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-slate-900 px-5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
            >
              {submitting ? 'Saving…' : isEditing ? 'Save changes' : 'Create task'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default NewTaskModal;
