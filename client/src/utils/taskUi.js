export const userIdOf = (value) => String(value?.id || value?._id || value || '');

export const roleLabel = (role) => (role === 'BOSS' ? 'Admin' : 'Employee');

export const panelLabel = (role) => (role === 'BOSS' ? 'Admin panel' : 'Employee panel');

export const statusLabel = (status) =>
  ({
    PENDING: 'Pending',
    IN_PROGRESS: 'In progress',
    COMPLETED: 'Awaiting approval',
    REVIEWED: 'Completed',
    CANCELLED: 'Cancelled',
    DELAYED: 'Delayed / unable to complete',
  }[status] || status);

export const displayTaskStatus = (task) => {
  if (task?.isUpcoming && task?.status === 'PENDING') return 'Upcoming';
  if (task?.isOverdue && !['COMPLETED', 'REVIEWED', 'CANCELLED'].includes(task.status)) return 'Overdue';
  return statusLabel(task?.status);
};

export const priorityClass = (priority) =>
  ({
    HIGH: 'border-red-200 bg-red-50 text-red-700',
    MEDIUM: 'border-amber-200 bg-amber-50 text-amber-700',
    LOW: 'border-slate-200 bg-slate-50 text-slate-600',
  }[priority] || 'border-slate-200 bg-slate-50 text-slate-600');

export const statusClass = (status) =>
  ({
    PENDING: 'border-slate-200 bg-slate-50 text-slate-700',
    IN_PROGRESS: 'border-blue-200 bg-blue-50 text-blue-700',
    COMPLETED: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    REVIEWED: 'border-slate-900 bg-slate-900 text-white',
    CANCELLED: 'border-slate-200 bg-white text-slate-400',
    DELAYED: 'border-orange-200 bg-orange-50 text-orange-800',
  }[status] || 'border-slate-200 bg-slate-50 text-slate-700');

export const displayStatusClass = (task) => {
  if (task?.isRequest && task?.requestStatus === 'PENDING') {
    return 'border-amber-200 bg-amber-50 text-amber-800';
  }
  if (task?.isUpcoming && task?.status === 'PENDING') {
    return 'border-violet-200 bg-violet-50 text-violet-800';
  }
  if (task?.isOverdue && !['COMPLETED', 'REVIEWED', 'CANCELLED'].includes(task?.status)) {
    return 'border-red-200 bg-red-50 text-red-700';
  }
  return statusClass(task?.status);
};

export const activityLabel = (action, actorRole) => {
  if (action === 'TASK_STATUS_REVIEWED' && actorRole !== 'BOSS') {
    return 'Completed (personal task)';
  }
  return (
    {
      TASK_CREATED: 'Task created',
      TASK_UPDATED: 'Task updated',
      TASK_STATUS_IN_PROGRESS: 'Marked in progress',
      TASK_STATUS_COMPLETED: 'Marked completed',
      TASK_STATUS_REVIEWED: 'Approved by Admin',
      TASK_CANCELLED: 'Task cancelled',
      TASK_ATTACHMENT_UPLOADED: 'Attachment uploaded',
      TASK_COMMENT_ADDED: 'Remark added',
      TASK_WORKLOG_ADDED: 'Day task entry added',
      TASK_WORKLOG_UPDATED: 'Day task entry updated',
      TASK_COMPLETION_NOTES_UPDATED: 'Completion notes updated',
      TASK_STATUS_DELAYED: 'Marked delayed',
      TASK_SENT_BACK: 'Sent back for more work',
      TASK_REASSIGNED: 'Reassigned',
      TASK_REVISED_DUE_APPROVED: 'Revised deadline approved',
      TASK_REVISED_DUE_REJECTED: 'Revised deadline rejected',
    }[action] || action
  );
};

export const remarkTypeLabel = (type) =>
  ({
    GENERAL: 'Comment',
    PROGRESS: 'Progress',
    COMPLETION: 'Completion',
    DELAY: 'Delay',
    ADMIN_FEEDBACK: 'Admin feedback',
    REVISION: 'Timeline review',
  }[type] || 'Comment');

export const uploadsBaseUrl = () => {
  const apiUrl =
    import.meta.env.VITE_API_URL ||
    (import.meta.env.PROD ? '/api' : 'http://localhost:5000/api');
  return apiUrl.replace(/\/api\/?$/, '');
};

export const openAuthenticatedUpload = async (apiClient, file) => {
  const response = await apiClient.get(file.path, {
    baseURL: uploadsBaseUrl(),
    responseType: 'blob',
  });
  const blobUrl = URL.createObjectURL(response.data);
  const anchor = document.createElement('a');
  anchor.href = blobUrl;
  anchor.download = file.originalName || 'download';
  anchor.target = '_blank';
  anchor.rel = 'noreferrer';
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
};
