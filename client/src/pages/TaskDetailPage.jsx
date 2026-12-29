import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { BellPlus, CalendarPlus, Download, Paperclip, Pencil, Trash2 } from 'lucide-react';
import api from '../api/axios';
import { emitSync, useLiveSync } from '../hooks/useLiveSync';
import NewTaskModal from '../components/NewTaskModal';
import StatusUpdateModal from '../components/StatusUpdateModal';
import TaskActions from '../components/TaskActions';
import { useAuth } from '../context/AuthContext';
import { formatISTDateTime, toISTDateKey } from '../utils/dateUtils';
import {
  activityLabel,
  displayStatusClass,
  displayTaskStatus,
  priorityClass,
  remarkTypeLabel,
  openAuthenticatedUpload,
  userIdOf,
} from '../utils/taskUi';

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
  const canEditTask =
    task &&
    !task.isArchived &&
    !['CANCELLED', 'REVIEWED'].includes(task.status) &&
    (isBoss || isSelfPersonal);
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
      toast.success(action === 'APPROVE' ? 'Revised deadline approved' : 'Revised deadline rejected');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to review revised deadline');
    }
  };

  const handleCancel = () => {
    setConfirmAction('cancel');
  };

  const handleDeleteTask = () => {
    setConfirmAction('delete');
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
    setPostingComment(true);
    try {
      const { data } = await api.post(`/tasks/${id}/comments`, { comment });
      applyDetail(data);
      emitSync();
      setComment('');
      toast.success('Comment added');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to add comment');
    } finally {
      setPostingComment(false);
    }
  };

  if (loading) return <p className="text-sm text-slate-500">Loading task…</p>;
  if (!task) return null;

  const openAttachment = async (file) => {
    try {
      await openAuthenticatedUpload(api, file);
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to download file');
    }
  };

  return (
    <div className="space-y-5">
      <Link to="/tasks" className="text-sm text-slate-600 hover:text-slate-900">
        Back to tasks
      </Link>

      <div className="flex flex-col gap-5 max-lg:flex-col-reverse lg:grid lg:grid-cols-[minmax(0,1.7fr)_minmax(280px,0.9fr)]">
        <section className="space-y-5">
          <article className="border border-slate-200 bg-white p-4 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-semibold tracking-tight text-slate-900">{task.title}</h1>
                <span className={`rounded border px-2 py-0.5 text-xs ${priorityClass(task.priority)}`}>
                  {task.priority}
                </span>
                <span className={`rounded border px-2 py-0.5 text-xs ${displayStatusClass(task)}`}>
                  {displayTaskStatus(task)}
                </span>
              </div>
              {canEditTask ? (
                <button
                  type="button"
                  onClick={() => setEditOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Pencil size={13} />
                  Edit task
                </button>
              ) : null}
            </div>
            <p className="mt-4 whitespace-pre-wrap text-sm text-slate-600">{task.description || 'No description'}</p>
          </article>

          {(task.latestProgressRemark || task.completionNotes || task.adminFeedback) && (
            <article className="border border-slate-200 bg-white p-4 sm:p-6">
              <h2 className="text-sm font-semibold text-slate-900">Latest remarks</h2>
              <dl className="mt-4 space-y-3 text-sm">
                {task.latestProgressRemark && (
                  <div>
                    <dt className="text-xs text-slate-500">Progress</dt>
                    <dd className="mt-1 text-slate-700">{task.latestProgressRemark}</dd>
                  </div>
                )}
                {task.completionNotes && (
                  <div>
                    <dt className="text-xs text-slate-500">Completion</dt>
                    <dd className="mt-1 text-slate-700">{task.completionNotes}</dd>
                  </div>
                )}
                {task.adminFeedback && (
                  <div>
                    <dt className="text-xs text-slate-500">Admin feedback</dt>
                    <dd className="mt-1 text-slate-700">{task.adminFeedback}</dd>
                  </div>
                )}
                {task.revisedDueStatus && task.revisedDueStatus !== 'NONE' && (
                <div>
                  <dt className="text-xs text-slate-500">Deadline revision</dt>
                  <dd className="mt-1 text-slate-900 capitalize">{task.revisedDueStatus.toLowerCase()}</dd>
                </div>
              )}
            </dl>
            </article>
          )}

          <article className="border border-slate-200 bg-white p-4 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-slate-900">Attachments</h2>
              {task.status !== 'CANCELLED' && !task.isArchived && (
                <label className="inline-flex cursor-pointer items-center gap-2 border border-slate-200 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50">
                  <Paperclip size={16} />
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
                <p className="text-sm text-slate-500">No attachments yet.</p>
              )}
              {(task.attachments || []).map((file) => (
                <button
                  key={`${file.filename}-${file.uploadedAt}`}
                  type="button"
                  onClick={() => openAttachment(file)}
                  className="flex w-full items-center justify-between border border-slate-100 px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50"
                >
                  <span>{file.originalName}</span>
                  <span className="inline-flex items-center gap-2 text-xs text-slate-500">
                    {formatISTDateTime(file.uploadedAt)}
                    <Download size={14} />
                  </span>
                </button>
              ))}
            </div>
          </article>

          <article className="border border-slate-200 bg-white p-4 sm:p-6">
            <h2 className="text-sm font-semibold text-slate-900">Remarks & comments</h2>
            <div className="mt-4 space-y-3">
              {comments.length === 0 && <p className="text-sm text-slate-500">No remarks yet.</p>}
              {comments.map((item) => (
                <div key={item._id} className="border border-slate-100 p-3">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-sm font-medium text-slate-900">
                      {item.userId?.name || 'User'}
                      <span className="ml-2 text-xs font-normal text-slate-500">
                        {remarkTypeLabel(item.remarkType)}
                      </span>
                    </p>
                    <p className="text-xs text-slate-500">{formatISTDateTime(item.createdAt)}</p>
                  </div>
                  <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">{item.comment}</p>
                </div>
              ))}
            </div>
            {task.status !== 'CANCELLED' && !task.isArchived ? (
              <form className="mt-4 space-y-3" onSubmit={handleComment}>
                <textarea
                  value={comment}
                  onChange={(event) => setComment(event.target.value)}
                  rows={3}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900"
                  placeholder="Add a note or instruction"
                  required
                />
                <button
                  type="submit"
                  disabled={postingComment}
                  className="rounded-md bg-slate-900 px-3 py-1.5 text-sm text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {postingComment ? 'Posting…' : 'Add comment'}
                </button>
              </form>
            ) : (
              <p className="mt-4 text-xs text-slate-400">Comments are closed on cancelled tasks.</p>
            )}
          </article>
        </section>

        <aside className="space-y-5">
          <article className="border border-slate-200 bg-white p-4 sm:p-5">
            <h2 className="text-sm font-semibold text-slate-900">Actions</h2>
            <div className="mt-4 space-y-4">
              <TaskActions
                task={task}
                user={user}
                isBoss={isBoss}
                onStatusPrompt={openStatusPrompt}
                onCancel={handleCancel}
              />

              {isBoss ? (
                <button
                  type="button"
                  onClick={handleDeleteTask}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300"
                >
                  <Trash2 size={13} />
                  Delete task
                </button>
              ) : null}

              {isBoss && task.status === 'COMPLETED' && !isSelfPersonal && (
                <div className="space-y-3 border-t border-slate-100 pt-4">
                  <label className="block">
                    <span className="mb-1.5 block text-xs text-slate-500">Admin feedback (optional)</span>
                    <textarea
                      value={adminFeedback}
                      onChange={(event) => setAdminFeedback(event.target.value)}
                      rows={3}
                      className="w-full border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={handleApprove}
                    className="w-full bg-slate-900 px-3 py-2 text-sm text-white hover:bg-slate-800"
                  >
                    Approve completion
                  </button>
                  <button
                    type="button"
                    onClick={handleSendBack}
                    className="w-full border border-slate-200 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
                  >
                    Send back for more work
                  </button>
                </div>
              )}

              {isBoss && task.revisedDueStatus === 'PENDING' && (
                <div className="space-y-3 border-t border-slate-100 pt-4">
                  <p className="text-sm font-medium text-slate-800">
                    Proposed deadline: {formatISTDateTime(task.revisedDueAt)}
                  </p>
                  {task.revisedDueReason ? (
                    <p className="text-xs text-slate-500">{task.revisedDueReason}</p>
                  ) : null}
                  {task.status !== 'COMPLETED' ? (
                    <label className="block">
                      <span className="mb-1.5 block text-xs text-slate-500">Admin feedback (optional)</span>
                      <textarea
                        value={adminFeedback}
                        onChange={(event) => setAdminFeedback(event.target.value)}
                        rows={2}
                        className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900"
                      />
                    </label>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => handleRevisedDue('APPROVE')}
                    className="w-full rounded-md bg-slate-900 px-3 py-2 text-sm text-white hover:bg-slate-800"
                  >
                    Approve new deadline
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRevisedDue('REJECT')}
                    className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
                  >
                    Reject revision
                  </button>
                </div>
              )}

              {task.status === 'REVIEWED' && (
                <p className="text-xs text-emerald-700">This task is completed and approved.</p>
              )}
              {task.status === 'CANCELLED' && (
                <p className="text-xs text-slate-500">This task has been cancelled.</p>
              )}

              {task.status !== 'CANCELLED' && !task.isArchived && (
                <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                  <Link
                    to={`/schedule?date=${toISTDateKey(task.dueAt || task.startAt || new Date())}&taskId=${task._id}`}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <CalendarPlus size={13} />
                    Schedule time
                  </Link>
                  {!['COMPLETED', 'REVIEWED'].includes(task.status) && (
                    <Link
                      to={`/reminders?tab=reminders&taskId=${task._id}`}
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <BellPlus size={13} />
                      Set reminder
                    </Link>
                  )}
                </div>
              )}

            </div>
          </article>

          <article className="border border-slate-200 bg-white p-4 sm:p-5">
            <h2 className="text-sm font-semibold text-slate-900">Task details</h2>
            <dl className="mt-4 space-y-3 text-sm">
              <div>
                <dt className="text-xs text-slate-500">Assigned by</dt>
                <dd className="mt-1 text-slate-900">{task.assignedBy?.name || '—'}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Assigned to</dt>
                <dd className="mt-1 text-slate-900">{task.assignedTo?.name || '—'}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Start (IST)</dt>
                <dd className="mt-1 text-slate-900">{formatISTDateTime(task.startAt)}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Due (IST)</dt>
                <dd className="mt-1 text-slate-900">{formatISTDateTime(task.dueAt)}</dd>
              </div>
              {task.expectedCompletionAt && (
                <div>
                  <dt className="text-xs text-slate-500">Expected completion</dt>
                  <dd className="mt-1 text-slate-900">{formatISTDateTime(task.expectedCompletionAt)}</dd>
                </div>
              )}
              {task.revisedDueStatus && task.revisedDueStatus !== 'NONE' && (
                <div>
                  <dt className="text-xs text-slate-500">Deadline revision</dt>
                  <dd className="mt-1 text-slate-900 capitalize">{task.revisedDueStatus.toLowerCase()}</dd>
                </div>
              )}
            </dl>
          </article>

          <article className="border border-slate-200 bg-white p-4 sm:p-5">
            <h2 className="text-sm font-semibold text-slate-900">History</h2>
            <ol className="mt-4 space-y-4 border-l border-slate-200 pl-4">
              {history.length === 0 && <p className="text-sm text-slate-500">No activity yet.</p>}
              {history.map((item) => (
                <li key={item._id} className="relative">
                  <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-slate-900" />
                  <p className="text-sm font-medium text-slate-900">{activityLabel(item.action)}</p>
                  <p className="mt-1 text-xs text-slate-500">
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