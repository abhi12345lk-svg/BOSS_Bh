import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  ArrowLeft,
  BellPlus,
  CalendarPlus,
  Check,
  Clock,
  Download,
  Paperclip,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import api from '../api/axios';
import { emitSync, useLiveSync } from '../hooks/useLiveSync';
import NewTaskModal from '../components/NewTaskModal';
import StatusUpdateModal from '../components/StatusUpdateModal';
import TaskActions from '../components/TaskActions';
import { useAuth } from '../context/AuthContext';
import {
  formatISTDate,
  formatISTDateTime,
  formatTimeHHMM,
  toISTDateKey,
} from '../utils/dateUtils';
import {
  activityLabel,
  displayStatusClass,
  displayTaskStatus,
  openAuthenticatedUpload,
  priorityClass,
  remarkTypeLabel,
  userIdOf,
} from '../utils/taskUi';

const workLogStatusLabel = (status) =>
  ({ DONE: 'Done', IN_PROGRESS: 'In progress', PENDING: 'Pending' }[status] || status);

const workLogStatusClass = (status) =>
  ({
    DONE: 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
    IN_PROGRESS:
      'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300',
    PENDING:
      'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
  }[status] ||
    'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300');

const nextWorkLogStatus = (current) =>
  current === 'DONE' ? 'PENDING' : current === 'PENDING' ? 'IN_PROGRESS' : 'DONE';

const emptyLogDraft = (dateKey = '') => ({
  title: '',
  dateKey: dateKey || toISTDateKey(),
  startTime: '',
  endTime: '',
  status: 'DONE',
  remark: '',
});

const TaskDetailPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, isBoss } = useAuth();
  const [task, setTask] = useState(null);
  const [comments, setComments] = useState([]);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [comment, setComment] = useState('');
  const [postingComment, setPostingComment] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [adminFeedback, setAdminFeedback] = useState('');
  const [statusModal, setStatusModal] = useState({ open: false, status: '' });
  const [statusSubmitting, setStatusSubmitting] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [confirmAction, setConfirmAction] = useState(null);
  const [confirming, setConfirming] = useState(false);

  const [logFormOpen, setLogFormOpen] = useState(false);
  const [editingLogId, setEditingLogId] = useState(null);
  const [logDraft, setLogDraft] = useState(() => emptyLogDraft());
  const [savingLog, setSavingLog] = useState(false);
  const [busyLogId, setBusyLogId] = useState(null);

  const applyDetail = (data) => {
    setTask(data.task);
    setComments(data.comments || []);
    setHistory(data.history || []);
  };

  const loadTask = async ({ silent = false } = {}) => {
    try {
      const { data } = await api.get(`/tasks/${id}`);
      applyDetail(data);
    } catch (error) {
      if (!silent) {
        toast.error(error.response?.data?.message || 'Unable to load task');
        navigate('/tasks');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    loadTask();
  }, [id]);

  useLiveSync(() => {
    loadTask({ silent: true });
  });

  const currentUserId = userIdOf(user);
  const isSelfPersonal =
    userIdOf(task?.assignedBy) === currentUserId && userIdOf(task?.assignedTo) === currentUserId;
  const isClosed = !task || task.isArchived || task.status === 'CANCELLED';
  const canEditTask =
    task && !isClosed && task.status !== 'REVIEWED' && (isBoss || isSelfPersonal);

  const openStatusPrompt = (_targetTask, status) => {
    if ((isSelfPersonal || isBoss) && status !== 'DELAYED') {
      patchStatus({ status });
      return;
    }
    setStatusModal({ open: true, status });
  };

  const patchStatus = async (payload) => {
    setStatusSubmitting(true);
    try {
      await api.patch(`/tasks/${id}/status`, payload);
      await loadTask({ silent: true });
      emitSync();
      setStatusModal({ open: false, status: '' });
      toast.success('Task updated');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to update status');
    } finally {
      setStatusSubmitting(false);
    }
  };

  const handleApprove = async () => {
    await patchStatus({ status: 'REVIEWED', adminFeedback });
  };

  const handleSendBack = async () => {
    if (!adminFeedback.trim()) {
      toast.error('Add feedback before sending the task back');
      return;
    }
    await patchStatus({ sendBack: true, adminFeedback });
    setAdminFeedback('');
  };

  const handleRevisedDue = async (action) => {
    try {
      await api.patch(`/tasks/${id}/revised-due`, { action, adminFeedback });
      await loadTask({ silent: true });
      emitSync();
      setAdminFeedback('');
      toast.success(
        action === 'APPROVE' ? 'Revised deadline approved' : 'Revised deadline rejected'
      );
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to review revised deadline');
    }
  };

  const executeConfirmAction = async () => {
    if (!confirmAction) return;
    setConfirming(true);
    try {
      if (confirmAction === 'cancel') {
        await api.patch(`/tasks/${id}/cancel`);
        await loadTask({ silent: true });
        emitSync();
        toast.success('Task cancelled');
        setConfirmAction(null);
      } else if (confirmAction === 'delete') {
        await api.delete(`/tasks/${id}`);
        emitSync();
        toast.success('Task deleted');
        navigate('/tasks', { replace: true });
      }
    } catch (error) {
      toast.error(
        error.response?.data?.message ||
          (confirmAction === 'cancel' ? 'Unable to cancel task' : 'Unable to delete task')
      );
    } finally {
      setConfirming(false);
    }
  };

  const handleUpload = async (event) => {
    const files = Array.from(event.target.files || []);
    event.target.value = '';
    if (!files.length) return;

    const formData = new FormData();
    files.forEach((file) => formData.append('files', file));
    setUploading(true);

    try {
      const { data } = await api.post(`/tasks/${id}/attachments`, formData);
      applyDetail(data);
      emitSync();
      toast.success('Files uploaded');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to upload files');
    } finally {
      setUploading(false);
    }
  };

  const handleComment = async (event) => {
    event.preventDefault();
    const clean = comment.trim();
    if (!clean) return;
    setPostingComment(true);
    try {
      const { data } = await api.post(`/tasks/${id}/comments`, { comment: clean, remark: clean });
      applyDetail(data);
      emitSync();
      setComment('');
      toast.success('Remark added');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to add remark');
    } finally {
      setPostingComment(false);
    }
  };

  const openAddWorkLog = () => {
    const fallbackDate = toISTDateKey(task?.startAt || task?.dueAt || new Date());
    setEditingLogId(null);
    setLogDraft(emptyLogDraft(fallbackDate));
    setLogFormOpen(true);
  };

  const openEditWorkLog = (entry) => {
    setEditingLogId(entry._id);
    setLogDraft({
      title: entry.title || '',
      dateKey: entry.dateKey || toISTDateKey(task?.startAt || task?.dueAt || new Date()),
      startTime: entry.startTime || '',
      endTime: entry.endTime || '',
      status: entry.status || 'DONE',
      remark: entry.remark || '',
    });
    setLogFormOpen(true);
  };

  const saveWorkLog = async (event) => {
    event.preventDefault();
    const title = logDraft.title.trim();
    if (!title) {
      toast.error('Enter a task title');
      return;
    }
    if (logDraft.startTime && logDraft.endTime && logDraft.endTime <= logDraft.startTime) {
      toast.error('End time must be after start time');
      return;
    }

    setSavingLog(true);
    try {
      const payload = {
        title,
        dateKey: logDraft.dateKey || toISTDateKey(),
        startTime: logDraft.startTime,
        endTime: logDraft.endTime,
        status: logDraft.status,
        remark: logDraft.remark.trim(),
      };
      const { data } = editingLogId
        ? await api.patch(`/tasks/${id}/work-logs/${editingLogId}`, payload)
        : await api.post(`/tasks/${id}/work-logs`, payload);
      applyDetail(data);
      emitSync();
      setLogFormOpen(false);
      setEditingLogId(null);
      toast.success(editingLogId ? 'Day task updated' : 'Day task added');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to save day task');
    } finally {
      setSavingLog(false);
    }
  };

  const toggleWorkLogStatus = async (entry) => {
    setBusyLogId(entry._id);
    try {
      const { data } = await api.patch(`/tasks/${id}/work-logs/${entry._id}`, {
        status: nextWorkLogStatus(entry.status),
      });
      applyDetail(data);
      emitSync();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to update entry');
    } finally {
      setBusyLogId(null);
    }
  };

  const removeWorkLog = async (entry) => {
    setBusyLogId(entry._id);
    try {
      const { data } = await api.delete(`/tasks/${id}/work-logs/${entry._id}`);
      applyDetail(data);
      emitSync();
      toast.success('Day task removed');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to remove entry');
    } finally {
      setBusyLogId(null);
    }
  };

  if (loading) return <p className="text-sm text-slate-500 dark:text-slate-400">Loading task…</p>;
  if (!task) return null;

  const openAttachment = async (file) => {
    try {
      await openAuthenticatedUpload(api, file);
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to download file');
    }
  };

  const workLogs = task.workLogs || [];
  const doneLogsCount = workLogs.filter((w) => w.status === 'DONE').length;

  return (
    <div className="space-y-4">
      <Link
        to="/tasks"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
      >
        <ArrowLeft size={14} />
        Back to tasks
      </Link>

      <div className="flex flex-col gap-4 max-lg:flex-col-reverse lg:grid lg:grid-cols-[minmax(0,1.7fr)_minmax(280px,0.9fr)] lg:items-start">
        <section className="space-y-4">
          <article className="page-card p-4 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                  {task.title}
                </h1>
                <span className={`rounded-md border px-2 py-0.5 text-xs ${priorityClass(task.priority)}`}>
                  {task.priority}
                </span>
                <span className={`rounded-md border px-2 py-0.5 text-xs ${displayStatusClass(task)}`}>
                  {displayTaskStatus(task)}
                </span>
              </div>
              {canEditTask ? (
                <button
                  type="button"
                  onClick={() => setEditOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <Pencil size={13} />
                  Edit task
                </button>
              ) : null}
            </div>
            <p className="mt-3 whitespace-pre-wrap text-sm text-slate-600 dark:text-slate-300">
              {task.description || 'No description'}
            </p>
          </article>

          {/* Day tasks & timings breakdown */}
          <article className="page-card p-4 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Day tasks &amp; timings
                  </h2>
                  {workLogs.length > 0 ? (
                    <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      {doneLogsCount}/{workLogs.length} done
                    </span>
                  ) : null}
                </div>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Log individual tasks done in a day with exact IST timing and remarks.
                </p>
              </div>
              {!isClosed ? (
                <button
                  type="button"
                  onClick={() => (logFormOpen && !editingLogId ? setLogFormOpen(false) : openAddWorkLog())}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-slate-800"
                >
                  <Plus size={13} />
                  Add day task
                </button>
              ) : null}
            </div>

            {logFormOpen ? (
              <form
                onSubmit={saveWorkLog}
                className="mt-4 space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-700 dark:bg-slate-800/40"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    {editingLogId ? 'Edit day task entry' : 'New day task entry'}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setLogFormOpen(false);
                      setEditingLogId(null);
                    }}
                    className="text-xs text-slate-500 hover:text-slate-800 dark:text-slate-400"
                  >
                    Cancel
                  </button>
                </div>
                <input
                  required
                  value={logDraft.title}
                  onChange={(e) => setLogDraft((d) => ({ ...d, title: e.target.value }))}
                  placeholder="What task did you work on? (e.g. Client call & proposal update)"
                  className="ins-field"
                />
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    Date (IST)
                    <input
                      type="date"
                      value={logDraft.dateKey}
                      onChange={(e) => setLogDraft((d) => ({ ...d, dateKey: e.target.value }))}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                  </label>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    From (IST)
                    <input
                      type="time"
                      value={logDraft.startTime}
                      onChange={(e) => setLogDraft((d) => ({ ...d, startTime: e.target.value }))}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                  </label>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    To (IST)
                    <input
                      type="time"
                      value={logDraft.endTime}
                      onChange={(e) => setLogDraft((d) => ({ ...d, endTime: e.target.value }))}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                  </label>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    Status
                    <select
                      value={logDraft.status}
                      onChange={(e) => setLogDraft((d) => ({ ...d, status: e.target.value }))}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    >
                      <option value="DONE">Done</option>
                      <option value="IN_PROGRESS">In progress</option>
                      <option value="PENDING">Pending</option>
                    </select>
                  </label>
                </div>
                <textarea
                  rows={2}
                  value={logDraft.remark}
                  onChange={(e) => setLogDraft((d) => ({ ...d, remark: e.target.value }))}
                  placeholder="Remark / outcome for this task (optional)"
                  className="ins-field min-h-[3rem] resize-y text-xs"
                />
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingLog}
                    className="rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                  >
                    {savingLog ? 'Saving…' : editingLogId ? 'Save changes' : 'Add to task'}
                  </button>
                </div>
              </form>
            ) : null}

            <div className="mt-4 space-y-2.5">
              {workLogs.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No day task entries added yet. Click &ldquo;Add day task&rdquo; to log timed work and remarks.
                </p>
              ) : (
                workLogs.map((entry) => {
                  const startFormatted = formatTimeHHMM(entry.startTime);
                  const endFormatted = formatTimeHHMM(entry.endTime);
                  const timeLabel =
                    startFormatted && endFormatted
                      ? `${startFormatted} – ${endFormatted}`
                      : startFormatted || endFormatted || '';
                  const dateFormatted = entry.dateKey
                    ? formatISTDate(`${entry.dateKey}T12:00:00.000+05:30`)
                    : '';
                  const canDeleteEntry =
                    !isClosed &&
                    (isBoss ||
                      userIdOf(entry.addedBy) === currentUserId ||
                      userIdOf(task.assignedBy) === currentUserId);

                  return (
                    <div
                      key={entry._id}
                      className="rounded-xl border border-slate-200/80 bg-white p-3 dark:border-slate-800 dark:bg-slate-900/50"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            {!isClosed ? (
                              <button
                                type="button"
                                disabled={busyLogId === entry._id}
                                onClick={() => toggleWorkLogStatus(entry)}
                                title="Click to toggle status"
                                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-semibold transition ${workLogStatusClass(
                                  entry.status
                                )}`}
                              >
                                {entry.status === 'DONE' ? <Check size={10} /> : null}
                                {workLogStatusLabel(entry.status)}
                              </button>
                            ) : (
                              <span
                                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-semibold ${workLogStatusClass(
                                  entry.status
                                )}`}
                              >
                                {workLogStatusLabel(entry.status)}
                              </span>
                            )}
                            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                              {entry.title}
                            </p>
                          </div>

                          {(dateFormatted || timeLabel) ? (
                            <p className="inline-flex items-center gap-1.5 text-[11px] font-medium text-blue-600 dark:text-blue-400">
                              <Clock size={11} />
                              {[dateFormatted, timeLabel ? `${timeLabel} IST` : '']
                                .filter(Boolean)
                                .join(' · ')}
                            </p>
                          ) : null}

                          {entry.remark ? (
                            <p className="rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 dark:bg-slate-800/60 dark:text-slate-300">
                              <span className="font-medium text-slate-500 dark:text-slate-400">
                                Remark:{' '}
                              </span>
                              {entry.remark}
                            </p>
                          ) : null}

                          {entry.addedBy?.name ? (
                            <p className="text-[10px] text-slate-400">
                              Added by {entry.addedBy.name}
                            </p>
                          ) : null}
                        </div>

                        {!isClosed ? (
                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditWorkLog(entry)}
                              aria-label={`Edit ${entry.title}`}
                              className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                            >
                              <Pencil size={13} />
                            </button>
                            {canDeleteEntry ? (
                              <button
                                type="button"
                                disabled={busyLogId === entry._id}
                                onClick={() => removeWorkLog(entry)}
                                aria-label={`Delete ${entry.title}`}
                                className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                              >
                                <Trash2 size={13} />
                              </button>
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </article>

          {(task.latestProgressRemark || task.completionNotes || task.adminFeedback) && (
            <article className="page-card p-4 sm:p-6">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Latest remarks</h2>
              <dl className="mt-4 space-y-3 text-sm">
                {task.latestProgressRemark && (
                  <div>
                    <dt className="text-xs text-slate-500 dark:text-slate-400">Progress</dt>
                    <dd className="mt-1 text-slate-700 dark:text-slate-200">{task.latestProgressRemark}</dd>
                  </div>
                )}
                {task.completionNotes && (
                  <div>
                    <dt className="text-xs text-slate-500 dark:text-slate-400">Completion</dt>
                    <dd className="mt-1 text-slate-700 dark:text-slate-200">{task.completionNotes}</dd>
                  </div>
                )}
                {task.adminFeedback && (
                  <div>
                    <dt className="text-xs text-slate-500 dark:text-slate-400">Admin feedback</dt>
                    <dd className="mt-1 text-slate-700 dark:text-slate-200">{task.adminFeedback}</dd>
                  </div>
                )}
                {task.revisedDueStatus && task.revisedDueStatus !== 'NONE' && (
                  <div>
                    <dt className="text-xs text-slate-500 dark:text-slate-400">Deadline revision</dt>
                    <dd className="mt-1 capitalize text-slate-900 dark:text-slate-100">
                      {task.revisedDueStatus.toLowerCase()}
                    </dd>
                  </div>
                )}
              </dl>
            </article>
          )}

          <article className="page-card p-4 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Attachments</h2>
              {!isClosed && (
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">
                  <Paperclip size={14} />
                  {uploading ? 'Uploading…' : 'Upload file'}
                  <input
                    type="file"
                    className="hidden"
                    multiple
                    accept=".pdf,.png,.jpg,.jpeg,.gif,.webp,.doc,.docx,.txt,.xls,.xlsx,.csv"
                    onChange={handleUpload}
                    disabled={uploading}
                  />
                </label>
              )}
            </div>
            <div className="mt-4 space-y-2">
              {(task.attachments || []).length === 0 && (
                <p className="text-xs text-slate-500 dark:text-slate-400">No attachments yet.</p>
              )}
              {(task.attachments || []).map((file) => (
                <button
                  key={`${file.filename}-${file.uploadedAt}`}
                  type="button"
                  onClick={() => openAttachment(file)}
                  className="flex w-full items-center justify-between rounded-lg border border-slate-100 px-3 py-2 text-left text-xs text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-800/50"
                >
                  <span>{file.originalName}</span>
                  <span className="inline-flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    {formatISTDateTime(file.uploadedAt)}
                    <Download size={14} />
                  </span>
                </button>
              ))}
            </div>
          </article>

          <article className="page-card p-4 sm:p-6">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Remarks &amp; comments
            </h2>
            <div className="mt-4 space-y-3">
              {comments.length === 0 && (
                <p className="text-xs text-slate-500 dark:text-slate-400">No remarks yet.</p>
              )}
              {comments.map((item) => (
                <div
                  key={item._id}
                  className="rounded-xl border border-slate-100 bg-slate-50/50 p-3 dark:border-slate-800 dark:bg-slate-900/50"
                >
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {item.userId?.name || 'User'}
                      <span className="ml-2 text-[11px] font-normal text-slate-500 dark:text-slate-400">
                        {remarkTypeLabel(item.remarkType)}
                      </span>
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {formatISTDateTime(item.createdAt)}
                    </p>
                  </div>
                  <p className="mt-1.5 whitespace-pre-wrap text-xs text-slate-600 dark:text-slate-300">
                    {item.comment}
                  </p>
                </div>
              ))}
            </div>
            {!isClosed ? (
              <form className="mt-4 space-y-3" onSubmit={handleComment}>
                <textarea
                  value={comment}
                  onChange={(event) => setComment(event.target.value)}
                  rows={3}
                  className="ins-field resize-y"
                  placeholder="Add a note, instruction, or remark"
                  required
                />
                <button
                  type="submit"
                  disabled={postingComment}
                  className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {postingComment ? 'Posting…' : 'Add remark'}
                </button>
              </form>
            ) : (
              <p className="mt-4 text-xs text-slate-400">Remarks are closed on cancelled tasks.</p>
            )}
          </article>
        </section>

        <aside className="space-y-4">
          <article className="page-card p-4 sm:p-5">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Actions</h2>
            <div className="mt-4 space-y-4">
              <TaskActions
                task={task}
                user={user}
                isBoss={isBoss}
                onStatusPrompt={openStatusPrompt}
                onCancel={() => setConfirmAction('cancel')}
              />

              {isBoss ? (
                <button
                  type="button"
                  onClick={() => setConfirmAction('delete')}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300"
                >
                  <Trash2 size={13} />
                  Delete task
                </button>
              ) : null}

              {isBoss && task.status === 'COMPLETED' && !isSelfPersonal && (
                <div className="space-y-3 border-t border-slate-100 pt-4 dark:border-slate-800">
                  <label className="block">
                    <span className="mb-1.5 block text-xs text-slate-500 dark:text-slate-400">
                      Admin feedback (optional)
                    </span>
                    <textarea
                      value={adminFeedback}
                      onChange={(event) => setAdminFeedback(event.target.value)}
                      rows={3}
                      className="ins-field"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={handleApprove}
                    className="w-full rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800"
                  >
                    Approve completion
                  </button>
                  <button
                    type="button"
                    onClick={handleSendBack}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    Send back for more work
                  </button>
                </div>
              )}

              {isBoss && task.revisedDueStatus === 'PENDING' && (
                <div className="space-y-3 border-t border-slate-100 pt-4 dark:border-slate-800">
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                    Proposed deadline: {formatISTDateTime(task.revisedDueAt)}
                  </p>
                  {task.revisedDueReason ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">{task.revisedDueReason}</p>
                  ) : null}
                  {task.status !== 'COMPLETED' ? (
                    <label className="block">
                      <span className="mb-1.5 block text-xs text-slate-500 dark:text-slate-400">
                        Admin feedback (optional)
                      </span>
                      <textarea
                        value={adminFeedback}
                        onChange={(event) => setAdminFeedback(event.target.value)}
                        rows={2}
                        className="ins-field"
                      />
                    </label>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => handleRevisedDue('APPROVE')}
                    className="w-full rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800"
                  >
                    Approve new deadline
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRevisedDue('REJECT')}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    Reject revision
                  </button>
                </div>
              )}

              {task.status === 'REVIEWED' && (
                <p className="text-xs text-emerald-700 dark:text-emerald-400">
                  {isSelfPersonal ? 'Personal task completed.' : 'This task is completed and approved.'}
                </p>
              )}
              {task.status === 'CANCELLED' && (
                <p className="text-xs text-slate-500 dark:text-slate-400">This task has been cancelled.</p>
              )}

              {!isClosed && (
                <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                  <Link
                    to={`/schedule?date=${toISTDateKey(task.dueAt || task.startAt || new Date())}&taskId=${task._id}`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <CalendarPlus size={13} />
                    Schedule time
                  </Link>
                  {!['COMPLETED', 'REVIEWED'].includes(task.status) && (
                    <Link
                      to={`/reminders?tab=reminders&taskId=${task._id}`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <BellPlus size={13} />
                      Set reminder
                    </Link>
                  )}
                </div>
              )}
            </div>
          </article>

          <article className="page-card p-4 sm:p-5">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Task details</h2>
            <dl className="mt-4 space-y-3 text-sm">
              <div>
                <dt className="text-xs text-slate-500 dark:text-slate-400">Assigned by</dt>
                <dd className="mt-1 text-slate-900 dark:text-slate-100">{task.assignedBy?.name || '—'}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500 dark:text-slate-400">Assigned to</dt>
                <dd className="mt-1 text-slate-900 dark:text-slate-100">{task.assignedTo?.name || '—'}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500 dark:text-slate-400">Start (IST)</dt>
                <dd className="mt-1 text-slate-900 dark:text-slate-100">{formatISTDateTime(task.startAt)}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500 dark:text-slate-400">Due (IST)</dt>
                <dd className="mt-1 text-slate-900 dark:text-slate-100">{formatISTDateTime(task.dueAt)}</dd>
              </div>
              {task.expectedCompletionAt && (
                <div>
                  <dt className="text-xs text-slate-500 dark:text-slate-400">Expected completion</dt>
                  <dd className="mt-1 text-slate-900 dark:text-slate-100">
                    {formatISTDateTime(task.expectedCompletionAt)}
                  </dd>
                </div>
              )}
              {task.revisedDueStatus && task.revisedDueStatus !== 'NONE' && (
                <div>
                  <dt className="text-xs text-slate-500 dark:text-slate-400">Deadline revision</dt>
                  <dd className="mt-1 capitalize text-slate-900 dark:text-slate-100">
                    {task.revisedDueStatus.toLowerCase()}
                  </dd>
                </div>
              )}
            </dl>
          </article>

          <article className="page-card p-4 sm:p-5">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">History</h2>
            <ol className="mt-4 space-y-4 border-l border-slate-200 pl-4 dark:border-slate-700">
              {history.length === 0 && (
                <p className="text-xs text-slate-500 dark:text-slate-400">No activity yet.</p>
              )}
              {history.map((item) => (
                <li key={item._id} className="relative">
                  <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-slate-900 dark:bg-blue-500" />
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {activityLabel(item.action, item.userId?.role)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    {item.userId?.name || 'User'} · {formatISTDateTime(item.createdAt)}
                  </p>
                </li>
              ))}
            </ol>
          </article>
        </aside>
      </div>

      <StatusUpdateModal
        open={statusModal.open}
        status={statusModal.status}
        submitting={statusSubmitting}
        onClose={() => setStatusModal({ open: false, status: '' })}
        onSubmit={patchStatus}
      />
      <NewTaskModal
        open={editOpen}
        editTask={task}
        onClose={() => setEditOpen(false)}
        onCreated={() => {
          emitSync();
          loadTask({ silent: true });
        }}
      />

      {confirmAction ? (
        <div
          className="ins-modal-overlay bg-slate-900/50 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          onClick={() => !confirming && setConfirmAction(null)}
        >
          <div
            className="ins-modal-panel max-w-md bg-white dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {confirmAction === 'delete' ? 'Delete task permanently?' : 'Cancel this task?'}
            </h2>
            <p className="mt-1 truncate text-xs font-medium text-slate-700 dark:text-slate-300">
              {task.title}
            </p>
            <p className="mt-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              {confirmAction === 'delete'
                ? 'This removes the task, its remarks/comments, and linked reminders from both Admin and Employee panels.'
                : 'This archives the task and removes any unsent reminders attached to it.'}
            </p>
            <div className="mt-5 flex justify-end gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
              <button
                type="button"
                disabled={confirming}
                onClick={() => setConfirmAction(null)}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300"
              >
                Keep task
              </button>
              <button
                type="button"
                disabled={confirming}
                onClick={executeConfirmAction}
                className={`rounded-lg px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-60 ${
                  confirmAction === 'delete'
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-amber-600 hover:bg-amber-700'
                }`}
              >
                {confirming
                  ? 'Processing…'
                  : confirmAction === 'delete'
                    ? 'Delete task'
                    : 'Cancel task'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};

export default TaskDetailPage;
