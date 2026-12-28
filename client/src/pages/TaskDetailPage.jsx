import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Download, Paperclip } from 'lucide-react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { formatISTDateTime } from '../utils/dateUtils';
import {
  activityLabel,
  priorityClass,
  statusClass,
  statusLabel,
  uploadsBaseUrl,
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
  const [notes, setNotes] = useState('');
  const [comment, setComment] = useState('');
  const [savingNotes, setSavingNotes] = useState(false);
  const [postingComment, setPostingComment] = useState(false);
  const [uploading, setUploading] = useState(false);

  const applyDetail = (data) => {
    setTask(data.task);
    setComments(data.comments || []);
    setHistory(data.history || []);
    setNotes(data.task?.completionNotes || '');
  };

  const loadTask = async () => {
    try {
      const { data } = await api.get(`/tasks/${id}`);
      applyDetail(data);
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to load task');
      navigate('/tasks');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTask();
  }, [id]);

  const currentUserId = userIdOf(user);
  const isAssignee = userIdOf(task?.assignedTo) === currentUserId;
  const canEditNotes = Boolean(task) && (isBoss || isAssignee) && task.status !== 'CANCELLED' && !task.isArchived;
  const pendingRequest = Boolean(task?.isRequest && task?.requestStatus === 'PENDING');
  const canChangeStatus = Boolean(task) && !pendingRequest && task.status !== 'CANCELLED' && !task.isArchived && (isBoss || isAssignee);

  const statusOptions = useMemo(() => {
    if (!task) return [];
    const options = [{ value: task.status, label: statusLabel(task.status) }];

    if (canChangeStatus && task.status === 'PENDING') {
      options.push({ value: 'IN_PROGRESS', label: 'In progress' });
      if (isBoss && isAssignee) {
        options.push({ value: 'COMPLETED', label: 'Completed' });
      }
    }

    if (canChangeStatus && task.status === 'IN_PROGRESS') {
      options.push({ value: 'COMPLETED', label: 'Completed' });
    }

    return options;
  }, [task, canChangeStatus, isBoss, isAssignee]);

  const handleStatus = async (status) => {
    if (!status || status === task.status) return;
    try {
      await api.patch(`/tasks/${id}/status`, { status });
      await loadTask();
      toast.success('Task updated');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to update status');
    }
  };

  const handleApprove = async () => {
    try {
      await api.patch(`/tasks/${id}/status`, { status: 'REVIEWED' });
      await loadTask();
      toast.success('Task approved');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to approve task');
    }
  };

  const handleCancel = async () => {
    try {
      await api.patch(`/tasks/${id}/cancel`);
      await loadTask();
      toast.success('Task cancelled');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to cancel task');
    }
  };

  const handleRequestAction = async (action) => {
    try {
      await api.patch(`/tasks/${id}/request-action`, { action });
      await loadTask();
      toast.success(action === 'ACCEPT' ? 'Request accepted' : 'Request rejected');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to update request');
    }
  };

  const handleSaveNotes = async (event) => {
    event.preventDefault();
    setSavingNotes(true);
    try {
      const { data } = await api.patch(`/tasks/${id}/completion-notes`, { completionNotes: notes });
      applyDetail(data);
      toast.success('Completion notes saved');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to save completion notes');
    } finally {
      setSavingNotes(false);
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

  const fileBase = uploadsBaseUrl();
  const isSelfPersonal =
    userIdOf(task.assignedBy) === currentUserId && userIdOf(task.assignedTo) === currentUserId;
  const canCancel = (isBoss || isSelfPersonal) && task.status !== 'CANCELLED' && !task.isArchived;

  return (
    <div className="space-y-5">
      <Link to="/tasks" className="text-sm text-slate-600 hover:text-slate-900">
        Back to tasks
      </Link>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.7fr)_minmax(280px,0.9fr)]">
        <section className="space-y-5">
          <article className="border border-slate-200 bg-white p-6">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold tracking-tight text-slate-900">{task.title}</h1>
              <span className={`border px-2 py-0.5 text-xs ${priorityClass(task.priority)}`}>{task.priority}</span>
              <span className={`border px-2 py-0.5 text-xs ${statusClass(task.status)}`}>{statusLabel(task.status)}</span>
              {task.isOverdue && (
                <span className="border border-red-200 bg-red-50 px-2 py-0.5 text-xs text-red-700">Overdue</span>
              )}
            </div>
            <p className="mt-4 whitespace-pre-wrap text-sm text-slate-600">{task.description || 'No description'}</p>
          </article>

          <article className="border border-slate-200 bg-white p-6">
            <h2 className="text-sm font-semibold text-slate-900">Completion Notes</h2>
            {canEditNotes ? (
              <form className="mt-3 space-y-3" onSubmit={handleSaveNotes}>
                <textarea
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  rows={4}
                  className="w-full border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900"
                  placeholder="Add completion notes"
                />
                <button
                  type="submit"
                  disabled={savingNotes}
                  className="bg-slate-900 px-3 py-1.5 text-sm text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {savingNotes ? 'Saving…' : 'Save notes'}
                </button>
              </form>
            ) : (
              <p className="mt-3 text-sm text-slate-600">{task.completionNotes || 'No completion notes yet.'}</p>
            )}
          </article>

          <article className="border border-slate-200 bg-white p-6">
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
                <a
                  key={`${file.filename}-${file.uploadedAt}`}
                  href={`${fileBase}${file.path}`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-between border border-slate-100 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
                >
                  <span>{file.originalName}</span>
                  <span className="inline-flex items-center gap-2 text-xs text-slate-500">
                    {formatISTDateTime(file.uploadedAt)}
                    <Download size={14} />
                  </span>
                </a>
              ))}
            </div>
          </article>

          <article className="border border-slate-200 bg-white p-6">
            <h2 className="text-sm font-semibold text-slate-900">Comments</h2>
            <div className="mt-4 space-y-3">
              {comments.length === 0 && <p className="text-sm text-slate-500">No comments yet.</p>}
              {comments.map((item) => (
                <div key={item._id} className="border border-slate-100 p-3">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-sm font-medium text-slate-900">{item.userId?.name || 'User'}</p>
                    <p className="text-xs text-slate-500">{formatISTDateTime(item.createdAt)}</p>
                  </div>
                  <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">{item.comment}</p>
                </div>
              ))}
            </div>
            <form className="mt-4 space-y-3" onSubmit={handleComment}>
              <textarea
                value={comment}
                onChange={(event) => setComment(event.target.value)}
                rows={3}
                className="w-full border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900"
                placeholder="Add a comment"
                required
              />
              <button
                type="submit"
                disabled={postingComment}
                className="bg-slate-900 px-3 py-1.5 text-sm text-white hover:bg-slate-800 disabled:opacity-60"
              >
                {postingComment ? 'Posting…' : 'Add comment'}
              </button>
            </form>
          </article>
        </section>

        <aside className="space-y-5">
          <article className="border border-slate-200 bg-white p-5">
            <h2 className="text-sm font-semibold text-slate-900">Task details</h2>
            <div className="mt-4 space-y-4">
              <label className="block">
                <span className="mb-1.5 block text-xs text-slate-500">Status</span>
                <select
                  value={task.status}
                  onChange={(event) => handleStatus(event.target.value)}
                  disabled={!canChangeStatus || statusOptions.length < 2}
                  className="w-full border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900 disabled:bg-slate-50"
                >
                  {statusOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>

              {isBoss && task.status === 'COMPLETED' && (
                <button
                  type="button"
                  onClick={handleApprove}
                  className="w-full bg-slate-900 px-3 py-2 text-sm text-white hover:bg-slate-800"
                >
                  Boss Approve
                </button>
              )}

              {isBoss && pendingRequest && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleRequestAction('ACCEPT')}
                    className="flex-1 border border-slate-200 px-3 py-1.5 text-sm hover:bg-slate-50"
                  >
                    Accept
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRequestAction('REJECT')}
                    className="flex-1 border border-slate-200 px-3 py-1.5 text-sm hover:bg-slate-50"
                  >
                    Reject
                  </button>
                </div>
              )}

              {canCancel && (
                <button
                  type="button"
                  onClick={handleCancel}
                  className="w-full border border-slate-200 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50"
                >
                  Soft Cancel
                </button>
              )}

              <div className="flex flex-wrap gap-2">
                <span className={`border px-2 py-0.5 text-xs ${priorityClass(task.priority)}`}>{task.priority}</span>
                {task.isOverdue && (
                  <span className="border border-red-200 bg-red-50 px-2 py-0.5 text-xs text-red-700">Overdue</span>
                )}
              </div>

              <dl className="space-y-3 text-sm">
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
              </dl>
            </div>
          </article>

          <article className="border border-slate-200 bg-white p-5">
            <h2 className="text-sm font-semibold text-slate-900">Status / Activity History</h2>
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
    </div>
  );
};

export default TaskDetailPage;
