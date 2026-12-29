import { userIdOf } from '../utils/taskUi';

const TaskActions = ({
  task,
  user,
  isBoss,
  onStatusPrompt,
  onCancel,
  onRequestAction,
  compact = false,
  mobileGrid = false,
}) => {
  const currentUserId = userIdOf(user);
  const assignedToId = userIdOf(task.assignedTo);
  const assignedById = userIdOf(task.assignedBy);
  const isAssignee = assignedToId === currentUserId;
  const isSelfPersonal = assignedById === currentUserId && assignedToId === currentUserId;
  const pendingRequest = task.isRequest && task.requestStatus === 'PENDING';
  const isPendingOwnRequest = pendingRequest && assignedById === currentUserId && !isBoss;
  const bhAssignedWorkflow = !isBoss && !isSelfPersonal && isAssignee;

  const buttonClass = compact
    ? `inline-flex items-center justify-center rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 ${
        mobileGrid ? 'w-full lg:w-auto' : ''
      }`
    : 'ins-touch-btn inline-flex w-full items-center justify-center rounded-md border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 sm:w-auto';

  const primaryButtonClass = compact
    ? `inline-flex items-center justify-center rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 ${
        mobileGrid ? 'w-full lg:w-auto' : ''
      }`
    : 'ins-touch-btn inline-flex w-full items-center justify-center rounded-md bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800 sm:w-auto';

  if (task.status === 'CANCELLED' || task.isArchived) {
    return null;
  }

  return (
    <div
      className={
        mobileGrid
          ? 'grid grid-cols-2 gap-2 max-lg:grid lg:flex lg:flex-wrap'
          : 'flex flex-col gap-2 lg:flex-row lg:flex-wrap'
      }
    >
      {isBoss && pendingRequest && (
        <>
          <button type="button" className={primaryButtonClass} onClick={() => onRequestAction(task, 'ACCEPT')}>
            Accept
          </button>
          <button type="button" className={buttonClass} onClick={() => onRequestAction(task, 'REJECT')}>
            Reject
          </button>
        </>
      )}

      {isBoss && compact && task.status === 'COMPLETED' && !isSelfPersonal && (
        <>
          <button type="button" className={primaryButtonClass} onClick={() => onStatusPrompt(task, 'REVIEWED')}>
            Approve
          </button>
          <button type="button" className={buttonClass} onClick={() => onStatusPrompt(task, 'SEND_BACK')}>
            Send back
          </button>
        </>
      )}

      {!pendingRequest && isAssignee && ['PENDING', 'DELAYED'].includes(task.status) && (
        <button type="button" className={buttonClass} onClick={() => onStatusPrompt(task, 'IN_PROGRESS')}>
          {task.status === 'DELAYED' ? 'Resume' : 'Start'}
        </button>
      )}

      {!pendingRequest && isAssignee && ['IN_PROGRESS', 'DELAYED'].includes(task.status) && (
        <button type="button" className={buttonClass} onClick={() => onStatusPrompt(task, 'COMPLETED')}>
          {bhAssignedWorkflow ? 'Submit' : 'Complete'}
        </button>
      )}

      {!pendingRequest && isAssignee && task.status === 'PENDING' && !bhAssignedWorkflow && (
        <button type="button" className={buttonClass} onClick={() => onStatusPrompt(task, 'COMPLETED')}>
          Complete
        </button>
      )}

      {!pendingRequest && bhAssignedWorkflow && ['PENDING', 'IN_PROGRESS'].includes(task.status) && (
        <button type="button" className={buttonClass} onClick={() => onStatusPrompt(task, 'DELAYED')}>
          Unable / delayed
        </button>
      )}

      {((isBoss && !['COMPLETED', 'REVIEWED'].includes(task.status)) ||
        (isSelfPersonal && !['COMPLETED', 'REVIEWED'].includes(task.status)) ||
        isPendingOwnRequest) && (
        <button type="button" className={buttonClass} onClick={() => onCancel(task)}>
          Cancel
        </button>
      )}
    </div>
  );
};

export default TaskActions;
