export const userIdOf = (value) => String(value?.id || value?._id || value || '');

export const roleLabel = (role) => (role === 'BOSS' ? 'Boss' : 'Business Head');

export const statusLabel = (status) =>
  ({
    PENDING: 'Pending',
    IN_PROGRESS: 'In progress',
    COMPLETED: 'Completed',
    REVIEWED: 'Reviewed',
    CANCELLED: 'Cancelled',
  }[status] || status);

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
  }[status] || 'border-slate-200 bg-slate-50 text-slate-700');

export const activityLabel = (action) =>
  ({
    TASK_CREATED: 'Task created',
    TASK_REQUEST_CREATED: 'Task request created',
    TASK_UPDATED: 'Task updated',
    TASK_STATUS_IN_PROGRESS: 'Marked in progress',
    TASK_STATUS_COMPLETED: 'Marked completed',
    TASK_STATUS_REVIEWED: 'Approved by Boss',
    TASK_REQUEST_ACCEPTED: 'Request accepted',
    TASK_REQUEST_REJECTED: 'Request rejected',
    TASK_CANCELLED: 'Task cancelled',
    TASK_ATTACHMENT_UPLOADED: 'Attachment uploaded',
    TASK_COMMENT_ADDED: 'Comment added',
    TASK_COMPLETION_NOTES_UPDATED: 'Completion notes updated',
  }[action] || action);

export const uploadsBaseUrl = () => {
  const apiUrl =
    import.meta.env.VITE_API_URL ||
    (import.meta.env.PROD ? '/api' : 'http://localhost:5000/api');
  return apiUrl.replace(/\/api\/?$/, '');
};
