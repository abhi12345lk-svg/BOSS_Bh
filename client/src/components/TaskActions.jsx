import { userIdOf } from '../utils/taskUi';

const TaskActions = ({ task, user, isBoss, onStatus, onCancel, onRequestAction, compact = false }) => {
  const currentUserId = userIdOf(user);
  const assignedToId = userIdOf(task.assignedTo);
  const assignedById = userIdOf(task.assignedBy);
  const isAssignee = assignedToId === currentUserId;
  const isSelfPersonal = assignedById === currentUserId && assignedToId === currentUserId;
  const pendingRequest = task.isRequest && task.requestStatus === 'PENDING';
  const buttonClass = compact
    ? 'border border-slate-200 px-2 py-1 text-xs text-slate-700 hover:bg-slate-50'
    : 'border border-slate-200 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50';

  if (task.status === 'CANCELLED' || task.isArchived) {
    return null;
  }

  return (
    <div className="flex flex-wrap gap-2">
      {isBoss && pendingRequest && (
        <>
          <button type="button" className={buttonClass} onClick={() => onRequestAction(task, 'ACCEPT')}>
            Accept
          </button>
          <button type="button" className={buttonClass} onClick={() => onRequestAction(task, 'REJECT')}>
            Reject
          </button>
        </>
      )}

      {!pendingRequest && (isBoss || isAssignee) && task.status === 'PENDING' && (
        <button type="button" className={buttonClass} onClick={() => onStatus(task, 'IN_PROGRESS')}>
          Start
        </button>
      )}

      {!pendingRequest && (isBoss || isAssignee) && task.status === 'IN_PROGRESS' && (
        <button type="button" className={buttonClass} onClick={() => onStatus(task, 'COMPLETED')}>
          Complete
        </button>
      )}

      {!pendingRequest && isBoss && isAssignee && task.status === 'PENDING' && (
        <button type="button" className={buttonClass} onClick={() => onStatus(task, 'COMPLETED')}>
          Complete
        </button>
      )}

      {isBoss && task.status === 'COMPLETED' && (
        <button type="button" className={buttonClass} onClick={() => onStatus(task, 'REVIEWED')}>
          Approve
        </button>
      )}

      {(isBoss || isSelfPersonal) && (
        <button type="button" className={buttonClass} onClick={() => onCancel(task)}>
          Cancel
        </button>
      )}
    </div>
  );
};

export default TaskActions;
